import { describe, expect, it } from "vitest";
import { createRng } from "@blue-sheep/genetics";
import {
  advanceSeason, classLabel, craftClassReachable, demandLevel, enterAct, enterFair, enterShowItem, fairOdds, flockSheep, forecastShowItem,
  forecastShowSheep, itemKey, itemPrice, itemValue, judgeShow, newGame, RIBBON_PRICE, scheduleShow, sellItem, setColour, showClassesFor,
  showItemEntrants, showItemScore, showSheepEntrants, showSheepScore, woolInSeason, woolOf, deserialize, serialize, CRAFT_CLASS_ITEMS,
  SHOW_DEMAND_BUMP, PAUA_SHOW_Q,
  type GameState, type Item, type ShowClass,
} from "./index.js";
import { GENOTYPE_RE } from "./testkit.js";

function showGame(seed: number): GameState {
  const g = newGame(seed);
  enterAct(g, 3, undefined, { grant: true }); // the show opens with chapter index 3
  return g;
}

let nextItem = 900;
function addItem(g: GameState, kind: string, q: number, extra: Partial<Item> = {}): Item {
  const it: Item = { id: nextItem++, kind, q, stars: q >= 85 ? 5 : q >= 70 ? 4 : q >= 55 ? 3 : q >= 35 ? 2 : 1, season: g.season, hex: "#eeeeee", family: "white", word: "snow-white", type: "medium", seen: null, ...extra };
  (g.items ??= []).push(it);
  return it;
}

const sheepCls = (id: ShowClass["id"], extra: Partial<ShowClass> = {}): ShowClass => ({ kind: "sheep", id, ...extra });

describe("the A&P show", () => {
  it("odds are monotone in entry quality and the field gets tougher each year", () => {
    let prev = { pWin: -1, pPlace: -1 };
    for (let s = -1; s <= 4; s += 0.25) {
      const o = fairOdds(s, 10);
      expect(o.pWin).toBeGreaterThanOrEqual(prev.pWin);
      expect(o.pPlace).toBeGreaterThanOrEqual(prev.pPlace);
      expect(o.pPlace).toBeGreaterThanOrEqual(o.pWin);
      prev = o;
    }
    expect(fairOdds(2, 2).pWin).toBeGreaterThan(fairOdds(2, 30).pWin);
  });

  it("offers exactly two classes a year, one sheep and one craft, the same for the same farm, rotating by year", () => {
    const g = showGame(40);
    expect(g.fair.classes).toHaveLength(2);
    expect(g.fair.classes![0]!.kind).toBe("sheep");
    expect(g.fair.classes![1]!.kind).toBe("craft");
    expect(showClassesFor(g, 6)).toEqual(showClassesFor(deserialize(serialize(g)), 6));
    const ids = new Set<string>();
    for (let y = 0; y < 6; y++) ids.add(String(showClassesFor(g, 2 + 4 * y)[0]!.id));
    expect(ids.size).toBeGreaterThanOrEqual(3);
    for (const c of g.fair.classes!) expect(classLabel(c)).not.toMatch(GENOTYPE_RE);
  });

  it("picks a craft class the farm can enter: socks are known from the woolshed's start, the rug only with its pattern or a rug", () => {
    const g = showGame(41);
    expect(craftClassReachable(g, "socks")).toBe(true);
    expect(craftClassReachable(g, "rug")).toBe(false);
    for (let y = 0; y < 8; y++) {
      const c = showClassesFor(g, 2 + 4 * y)[1]!;
      expect(craftClassReachable(g, c.id as "socks")).toBe(true);
    }
    addItem(g, "rug", 60);
    expect(craftClassReachable(g, "rug")).toBe(true);
    // With the woolshed shut no class is reachable: the year's own class stands.
    const shut = showGame(41);
    shut.unlocks = shut.unlocks.filter((u) => u !== "craft");
    expect(["socks", "felt", "lopapeysa", "rug"]).toContain(showClassesFor(shut, 6)[1]!.id);
  });

  it("scores each sheep class on what the judge can see", () => {
    const g = showGame(42);
    const [a, b] = flockSheep(g);
    // Finest fleece: finer wool scores higher.
    a!.phenotype["fineness"] = 19; b!.phenotype["fineness"] = 27;
    expect(showSheepScore(g, a!, sheepCls("fine"))!).toBeGreaterThan(showSheepScore(g, b!, sheepCls("fine"))!);
    // Best longwool: longer, shinier staples score higher.
    a!.phenotype["staple"] = 160; a!.phenotype["lustre"] = 7; b!.phenotype["staple"] = 80; b!.phenotype["lustre"] = 3;
    expect(showSheepScore(g, a!, sheepCls("longwool"))!).toBeGreaterThan(showSheepScore(g, b!, sheepCls("longwool"))!);
    // Best coloured sheep: only the named family, and a stronger colour scores higher.
    setColour(a!.phenotype, { red: 4, depth: 1.3 });
    setColour(b!.phenotype, { red: 3, depth: 0.7 });
    expect(woolOf(a!).family).toBe("red");
    const red = sheepCls("colour", { family: "red" });
    expect(showSheepScore(g, a!, red)!).toBeGreaterThan(showSheepScore(g, b!, red)!);
    expect(showSheepScore(g, a!, sheepCls("colour", { family: "blue" }))).toBeNull();
    // Best of breed: a Farm-bred sheep is 100 % Farm; another breed's class won't take it.
    expect(showSheepScore(g, a!, sheepCls("breed", { breed: "farm" }))).not.toBeNull();
    expect(showSheepScore(g, a!, sheepCls("breed", { breed: "romney" }))).toBeNull();
    // Rare wool: only a sheep that shows one; pāua adds its show bonus.
    expect(showSheepScore(g, a!, sheepCls("rare"))).toBeNull();
    a!.phenotype["steel"] = "steel";
    const steel = showSheepScore(g, a!, sheepCls("rare"))!;
    a!.phenotype["paua"] = "paua";
    expect(showSheepScore(g, a!, sheepCls("rare"))!).toBeGreaterThan(steel + 0.5);
  });

  it("a craft class is judged on the item's quality, and pāua adds its shimmer", () => {
    const g = showGame(43);
    g.fair.classes = [g.fair.classes![0]!, { kind: "craft", id: "socks" }];
    const good = addItem(g, "socks", 82), plain = addItem(g, "socks", 50), hat = addItem(g, "beanie", 95);
    expect(forecastShowItem(g, good.id).pWin).toBeGreaterThan(forecastShowItem(g, plain.id).pWin);
    expect(showItemScore(hat, { kind: "craft", id: "socks" })).toBeNull();
    expect(() => enterShowItem(g, hat.id)).toThrow(/can't go in/);
    expect(showItemEntrants(g).map((x) => x.item.id)).toEqual([good.id, plain.id]);
    const shiny = addItem(g, "socks", 50, { fantasy: "paua" });
    expect(showItemScore(shiny, { kind: "craft", id: "socks" })! - showItemScore(plain, { kind: "craft", id: "socks" })!).toBeCloseTo(PAUA_SHOW_Q / 12, 5);
    for (const c of Object.values(CRAFT_CLASS_ITEMS)) expect(c.length).toBeGreaterThan(0);
  });

  it("is only open with the show concept, refuses an ineligible sheep, and judges in autumn: prizes, rosette, ribbon, the forecast seen", () => {
    const g0 = newGame(44);
    expect(() => enterFair(g0, g0.flock[0]!)).toThrow(/isn't open/);
    const g = showGame(44);
    expect(g.fair.nextSeason).toBe(2);
    g.fair.classes = [{ kind: "sheep", id: "fine" }, { kind: "craft", id: "socks" }];
    const star = flockSheep(g)[0]!;
    star.phenotype["fineness"] = 5;
    enterFair(g, star.id);
    const socks = addItem(g, "socks", 100);
    enterShowItem(g, socks.id);
    const seenSheep = forecastShowSheep(g, star.id);
    const before = demandLevel(g, itemKey("socks"));
    let res = advanceSeason(g).showResults;
    while (!res.length) res = advanceSeason(g).showResults;
    expect(res).toHaveLength(2);
    const [rs, rc] = res;
    expect(rs!.season).toBe(2);
    expect(rs!.place).toBe(1);
    expect(rs!.seen!.pWin).toBeCloseTo(seenSheep.pWin, 6);
    expect(rs!.seen!.text).toBe(seenSheep.text);
    expect(star.rosettes).toEqual(["Finest fleece"]);
    expect(rc!.cls!.kind).toBe("craft");
    expect(rc!.entry).toBe(`item:${socks.id}`);
    expect(rc!.place).toBeLessThanOrEqual(3);
    expect(socks.ribbon).toBe(rc!.place);
    expect(g.stats.fairsWon).toBeGreaterThanOrEqual(1);
    expect(g.stats.showPlaced).toBe(2);
    expect(g.money).toBeGreaterThan(0);
    // Next year's show is scheduled with fresh classes and no entries; the socks meter got the show's bump (then refilled a little).
    expect(g.fair.nextSeason).toBe(6);
    expect(g.fair.entry).toBeNull();
    expect(g.fair.item).toBeNull();
    expect(demandLevel(g, itemKey("socks"))).toBeGreaterThan(before + SHOW_DEMAND_BUMP / 2);
    expect(rs!.field.length).toBe(4);
  });

  it("an ineligible or missing entry is not judged; no entries still records both classes", () => {
    const g = showGame(45);
    g.season = 2;
    const res = judgeShow(g, createRng(1));
    expect(res).toHaveLength(2);
    expect(res.every((r) => r.entry === null && r.place === null && r.seen === null)).toBe(true);
    expect(g.fair.history).toHaveLength(2);
  });

  it("a ribbon item sells for RIBBON_PRICE times its twin", () => {
    const g = showGame(46);
    const a = addItem(g, "socks", 70), b = addItem(g, "socks", 70, { ribbon: 2 });
    const d = demandLevel(g, itemKey("socks"));
    const p0 = itemPrice("socks", 70, d), p1 = itemPrice("socks", 70, d, true);
    expect(p1.coins).toBe(Math.round(38 * (0.5 + 0.7) * p0.mult * RIBBON_PRICE));
    expect(p0.coins).toBe(Math.round(38 * (0.5 + 0.7) * p0.mult));
    expect(itemValue(g, b) / itemValue(g, a)).toBeCloseTo(RIBBON_PRICE, 1);
    // Selling an entered item withdraws it from the show.
    g.fair.classes = [g.fair.classes![0]!, { kind: "craft", id: "socks" }];
    enterShowItem(g, a.id);
    sellItem(g, a.id);
    expect(g.fair.item).toBeNull();
    expect(g.stats.itemTypesSold).toContain("socks");
  });

  it("entrants are grown sheep that fit the class, best first; texts are plain", () => {
    const g = showGame(47);
    scheduleShow(g, g.season);
    const list = showSheepEntrants(g);
    for (let i = 1; i < list.length; i++) expect(list[i - 1]!.f.score).toBeGreaterThanOrEqual(list[i]!.f.score);
    for (const x of list) expect(x.f.text).not.toMatch(GENOTYPE_RE);
  });
});

describe("pōhutukawa wool", () => {
  it("counts as vivid red in summer only (orders and the show), its own wool otherwise", () => {
    const g = showGame(48);
    const s = flockSheep(g)[0]!;
    setColour(s.phenotype, { blue: 4, depth: 1.2 });
    s.phenotype["pohutukawa"] = "pohutukawa";
    for (const season of [0, 2, 3, 4, 6]) expect(woolInSeason(s, season).family).toBe("blue");
    for (const season of [1, 5]) {
      const w = woolInSeason(s, season);
      expect(w.family).toBe("red");
      expect(w.band).toBe("vivid");
    }
    // The colour class reads the season it is judged in (autumn): no summer red.
    expect(showSheepScore(g, s, sheepCls("colour", { family: "red" }), 2)).toBeNull();
    expect(showSheepScore(g, s, sheepCls("colour", { family: "red" }), 1)).not.toBeNull();
    s.phenotype["pohutukawa"] = "none";
    expect(woolInSeason(s, 1).family).toBe("blue");
  });
});
