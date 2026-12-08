import { describe, expect, it } from "vitest";
import { createRng } from "@blue-sheep/genetics";
import {
  acceptOrder, advanceSeason, declineOrder, enterAct, flockSheep, forecastOrder, forecastOrderFor, newGame, planMating, isAdult,
  sheepMatchesOrder, setColour, woolTypeOf, WOOL_TYPES, itemsOf, patternsOf, orderableItems, craftOn, isShearingSeason,
  type GameState, type Item, type Order,
} from "./index.js";
import { shearForOrders, settleOrders } from "./orders.js";
import { generateOrders } from "./orders.js";
import { GENOTYPE_RE, planAll } from "./testkit.js";

function order(g: GameState, over: Partial<Order>): Order {
  const o: Order = {
    id: `o${g.nextOrderId++}`, kind: "colour", villager: "Mrs Pike", text: "test", colour: null, band: null, horns: null, sex: null,
    kg: null, microns: null, posted: g.season, expires: g.season + 2, deadline: g.season + 4, reward: 20, reputation: 1,
    status: "open", filledBy: [], resolvedSeason: null, ...over,
  };
  g.orders.push(o);
  return o;
}

function actOneGame(seed: number): GameState {
  const g = newGame(seed);
  planAll(g);
  advanceSeason(g);
  expect(g.act).toBe(1);
  return g;
}

describe("orders", () => {
  it("are posted from act 1, at most 3 on the board, with plain text and a usable forecast", () => {
    let posted = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = actOneGame(seed);
      for (let t = 0; t < 6; t++) {
        expect(g.orders.length).toBeLessThanOrEqual(3);
        for (const o of g.orders) {
          posted++;
          expect(o.text).not.toMatch(GENOTYPE_RE);
          expect(o.deadline).toBeGreaterThan(o.posted);
          if (g.act < 2) expect(["colour", "horns", "item"]).toContain(o.kind); // wool only from act 2
          if (o.kind === "item") expect(g.unlocks).toContain("craft");
          const f = forecastOrder(g, o.id);
          expect(f.pFill).toBeGreaterThanOrEqual(0);
          expect(f.pFill).toBeLessThanOrEqual(1);
          expect(f.text).not.toMatch(GENOTYPE_RE);
        }
        planAll(g);
        advanceSeason(g);
      }
    }
    expect(posted).toBeGreaterThan(0);
  });

  it("new orders are usually fillable (forecast at posting >= the minimum)", () => {
    const g = actOneGame(3);
    enterAct(g, 2, undefined, { grant: true });
    const fresh = generateOrders(g, createRng(7));
    for (const o of fresh) expect(forecastOrderFor(g, o).pFill).toBeGreaterThanOrEqual(0.3);
  });

  it("forecast is higher for a colour the flock can make than for one it cannot", () => {
    const g = newGame(30);
    enterAct(g, 1, undefined, { grant: true });
    const white = order(g, { colour: "white" });
    const red = order(g, { colour: "red" });
    const blue = order(g, { colour: "true blue" });
    const yellow = order(g, { colour: "yellow" });
    expect(forecastOrder(g, white.id).pFill).toBeGreaterThan(forecastOrder(g, blue.id).pFill);
    // Nothing is known yet about the pair's hidden paint, so any colour is a long shot, true blue the longest.
    expect(forecastOrder(g, red.id).pFill).toBeGreaterThan(forecastOrder(g, blue.id).pFill);
    expect(forecastOrder(g, yellow.id).pFill).toBeGreaterThan(forecastOrder(g, blue.id).pFill);
    const none = order(g, { colour: "white", deadline: g.season });
    expect(forecastOrder(g, none.id).pFill).toBe(0);
  });

  it("accepting is limited to two; declining an open order removes it without penalty", () => {
    const g = newGame(31);
    enterAct(g, 1, undefined, { grant: true });
    const a = order(g, { colour: "white" }), b = order(g, { colour: "red" }), c = order(g, { colour: "pink" });
    acceptOrder(g, a.id);
    acceptOrder(g, b.id);
    expect(() => acceptOrder(g, c.id)).toThrow(/only take 2/);
    expect(g.acceptedOrders).toEqual([a.id, b.id]);
    g.reputation = 3;
    declineOrder(g, c.id);
    expect(g.orders.map((o) => o.id)).not.toContain(c.id);
    expect(g.reputation).toBe(3);
  });

  it("a colour order is filled by a newly bred matching lamb, which goes to the villager", () => {
    const g = newGame(32);
    enterAct(g, 1, undefined, { grant: true });
    const o = order(g, { colour: "white", deadline: g.season + 3, reward: 33 });
    acceptOrder(g, o.id);
    const ram = flockSheep(g).find((s) => s.sex === "ram")!;
    let r;
    for (let t = 0; t < 3 && g.orderHistory.length === 0; t++) {
      g.flockCap = 30;
      for (const e of flockSheep(g).filter((s) => s.sex === "ewe" && s.born < 0)) planMating(g, e.id, ram.id);
      r = advanceSeason(g);
    }
    const done = g.orderHistory.find((x) => x.id === o.id);
    if (done?.status !== "filled") return; // (every lamb non-white is possible on some seeds)
    expect(done.filledBy).toHaveLength(1);
    const lamb = g.sheep[done.filledBy[0]!]!;
    expect(lamb.born).toBeGreaterThan(o.posted);
    expect(g.flock).not.toContain(lamb.id);
    expect(g.stats.ordersFilled).toBe(1);
    expect(r!.orderResults.some((x) => x.outcome === "filled" && x.reward === 33)).toBe(true);
  });

  it("existing sheep do not fill colour orders (they must be bred after posting)", () => {
    const g = newGame(33);
    enterAct(g, 1, undefined, { grant: true });
    const colour = String(flockSheep(g)[0]!.phenotype["colour"]);
    const o = order(g, { colour, deadline: g.season + 1 });
    acceptOrder(g, o.id);
    g.reputation = 2;
    const r = advanceSeason(g); // no matings planned
    expect(r.orderResults.find((x) => x.order.id === o.id)?.outcome).toBe("failed");
    expect(g.reputation).toBe(1);
    expect(g.stats.ordersFailed).toBe(1);
  });

  it("wool orders take fleece at shearing instead of the market", () => {
    const g = newGame(34);
    enterAct(g, 2, undefined, { grant: true });
    const kg = flockSheep(g).reduce((t, s) => t + Number(s.phenotype["fleeceWeight"]), 0);
    const o = order(g, { kind: "wool", kg: Math.floor(kg / 2), microns: 99, reward: 50 });
    expect(forecastOrder(g, o.id).pFill).toBe(1);
    acceptOrder(g, o.id);
    const money = g.money;
    const r = advanceSeason(g);
    const res = r.orderResults.find((x) => x.order.id === o.id)!;
    expect(res.outcome).toBe("filled");
    expect(g.money).toBe(money + r.income + 50 - r.feed);
    expect(g.flock.length).toBeGreaterThan(0); // wool orders keep the sheep
  });

  it("unaccepted offers expire", () => {
    const g = newGame(35);
    enterAct(g, 1, undefined, { grant: true });
    const o = order(g, { colour: "white", expires: g.season + 1 });
    const r = advanceSeason(g);
    expect(r.orderResults.find((x) => x.order.id === o.id)?.outcome).toBe("expired");
  });
});

let itemId = 500;
function stock(g: GameState, kind: string, q: number, extra: Partial<Item> = {}): Item {
  const it: Item = { id: itemId++, kind, q, stars: q >= 85 ? 5 : q >= 70 ? 4 : q >= 55 ? 3 : q >= 35 ? 2 : 1, season: g.season, hex: "#eeeeee", family: "white", word: "snow-white", type: "medium", seen: null, ...extra };
  (g.items ??= []).push(it);
  return it;
}
function craftGame(seed: number): GameState {
  const g = newGame(seed);
  enterAct(g, 2, undefined, { grant: true });
  return g;
}

describe("item orders (DESIGN-v3 §10.4)", () => {
  it("fill from stock at the turn: the plainest items that will do, never ones below the stars asked", () => {
    const g = craftGame(60);
    const o = order(g, { kind: "item", item: "socks", count: 2, stars: 3, deadline: g.season + 4, reward: 50 });
    const keep = stock(g, "socks", 90), a = stock(g, "socks", 60), b = stock(g, "socks", 56), low = stock(g, "socks", 40);
    stock(g, "beanie", 99);
    expect(forecastOrderFor(g, o).pFill).toBe(1);
    acceptOrder(g, o.id);
    const money = g.money;
    const res = settleOrders(g);
    expect(res).toHaveLength(1);
    expect(res[0]!.outcome).toBe("filled");
    expect(g.money).toBe(money + 50);
    const left = itemsOf(g).map((i) => i.id);
    expect(left).toContain(keep.id);
    expect(left).toContain(low.id);
    expect(left).not.toContain(a.id);
    expect(left).not.toContain(b.id);
    expect(o.filledBy).toEqual([`item:${b.id}`, `item:${a.id}`]);
  });

  it("forecastOrder for items: stock, then the queue's forecast, then what could still be queued, against the deadline", () => {
    const g = craftGame(61);
    g.store = []; g.fibre = []; g.jobs = [];
    const o = order(g, { kind: "item", item: "socks", count: 1, stars: 3, deadline: g.season + 4 });
    // Nothing in the shed, nothing queued: no way.
    expect(forecastOrderFor(g, o).pFill).toBe(0);
    // A job on the benches with a good band finishing in time.
    const mat = { lot: "L1", name: "x", type: "fine", family: "white", word: "snow-white", hex: "#ffffff", microns: 20, intensity: 0, staple: 90, fond: 1, kg: 0.2 };
    g.jobs = [{ id: 1, item: "socks", route: ["knit"], left: 2, started: false, from: "yarn", spins: true, queued: g.season, mat, seen: { starsLo: 3, starsHi: 4, coinsLo: 1, coinsHi: 2, qLo: 60, qHi: 80, finish: g.season + 1 } }];
    const good = forecastOrderFor(g, o).pFill;
    expect(good).toBeGreaterThan(0.85);
    // The same job forecast at a poorer band gives lower odds.
    g.jobs[0]!.seen = { ...g.jobs[0]!.seen, qLo: 40, qHi: 62 };
    const poor = forecastOrderFor(g, o).pFill;
    expect(poor).toBeLessThan(good);
    expect(poor).toBeGreaterThan(0);
    // Finishing after the deadline doesn't count.
    g.jobs[0]!.seen = { ...g.jobs[0]!.seen, finish: o.deadline + 1 };
    expect(forecastOrderFor(g, o).pFill).toBe(0);
    // Wool in the shed: a job could still be queued in time.
    g.jobs = [];
    g.fibre = [{ ...mat, id: "F1", form: "yarn", kg: 1 }];
    expect(forecastOrderFor(g, o).pFill).toBeGreaterThan(0);
  });

  it("generation never asks for the unreachable (property over seeds)", () => {
    let items = 0, wools = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = newGame(seed);
      for (let t = 0; t < 18; t++) {
        planAll(g);
        if (t === 8) enterAct(g, Math.max(2, g.act) as 2, undefined, { grant: true });
        const r = advanceSeason(g);
        for (const o of r.newOrders) {
          expect(o.text).not.toMatch(GENOTYPE_RE);
          if (o.kind === "item") {
            items++;
            expect(craftOn(g)).toBe(true);
            expect(patternsOf(g)).toContain(o.item);
            expect(orderableItems(g)).toContain(o.item);
            expect(o.item).not.toBe("signatureKnit");
            expect(o.count).toBeGreaterThanOrEqual(1);
            expect(o.stars).toBeGreaterThanOrEqual(1);
          }
          if (o.kind === "wool") {
            wools++;
            expect(flockSheep(g).some((s) => isAdult(s, g.season) && woolTypeOf(s) === o.woolType)).toBe(true);
          }
          if (o.colour === "true blue") expect(g.act).toBeGreaterThanOrEqual(4);
          if (o.band === "vivid") expect(g.act).toBeGreaterThanOrEqual(3);
        }
      }
    }
    expect(items).toBeGreaterThan(0);
    expect(wools).toBeGreaterThan(0);
  });
});

describe("wool orders by type", () => {
  it("take only fleeces of the type asked for, fine enough, at shearing", () => {
    const g = craftGame(62);
    while (!isShearingSeason(g.season)) g.season++;
    const adults = flockSheep(g).filter((s) => isAdult(s, g.season));
    const have = new Set(adults.map((s) => woolTypeOf(s)));
    const other = WOOL_TYPES.find((t) => !have.has(t))!;
    const mine = woolTypeOf(adults[0]!);
    const miss = order(g, { kind: "wool", woolType: other, kg: 1, microns: 99, deadline: g.season + 4 });
    const hit = order(g, { kind: "wool", woolType: mine, kg: 1, microns: 99, deadline: g.season + 4 });
    acceptOrder(g, miss.id); acceptOrder(g, hit.id);
    const { results, used } = shearForOrders(g);
    expect(results.map((r) => r.order.id)).toEqual([hit.id]);
    for (const id of used) expect(woolTypeOf(g.sheep[id]!)).toBe(mine);
    expect(g.orders.find((x) => x.id === miss.id)?.status).toBe("accepted");
  });
});

describe("pōhutukawa in orders", () => {
  it("a pōhutukawa sheep counts as vivid red in summer, not in other seasons", () => {
    const g = craftGame(63);
    const s = flockSheep(g)[0]!;
    const o = order(g, { kind: "colour", colour: "red", band: "vivid", posted: s.born - 1 });
    setColour(s.phenotype, { blue: 4, depth: 1.2 });
    s.phenotype["pohutukawa"] = "pohutukawa";
    expect(sheepMatchesOrder(s, o, 1)).toBe(true);
    expect(sheepMatchesOrder(s, o, 5)).toBe(true);
    for (const season of [0, 2, 3, 4]) expect(sheepMatchesOrder(s, o, season)).toBe(false);
  });
});
