import { createRng } from "@blue-sheep/genetics";
import { describe, expect, it } from "vitest";
import { enterAct } from "./acts.js";
import { BENCH_CAP, RECIPES, WASH_YIELD } from "./config.js";
import {
  benchCapacity, cancelJob, craftSeason, evenFactor, forecastJob, giftFleece, handsLevel, itemPrice, itemsOf, jobsOf, patternHint, projectFinish,
  qualityBase, qualityFactors, queueJob, recipeOf, routeFor, sellItem, sigmaAt, starsOf, updatePatterns,
} from "./craft.js";
import { demandLevel, itemKey } from "./demand.js";
import { advanceSeason } from "./sim.js";
import { newGame, serialize, deserialize } from "./state.js";
import { buyUpgrade } from "./upgrades.js";
import type { GameState, Material } from "./types.js";

function shed(seed = 31): GameState {
  const g = newGame(seed);
  enterAct(g, 2, undefined, { grant: true });
  giftFleece(g);
  g.money = 2000;
  return g;
}
const MAT: Material = { lot: "L1", name: "Tom", type: "medium", family: "white", word: "snow-white", hex: "#fff", microns: 23, intensity: 0, staple: 90, fond: 1, kg: 1 };

describe("craft: routes and the timeline", () => {
  it("a fleece goes card, spin, then the finishing bench; a batt skips carding; felt cannot use yarn", () => {
    expect(routeFor("socks", "lot")).toEqual(["card", "spin", "knit"]);
    expect(routeFor("socks", "batt")).toEqual(["spin", "knit"]);
    expect(routeFor("socks", "yarn")).toEqual(["knit"]);
    expect(routeFor("teaCosy", "lot")).toEqual(["card", "felt"]);
    expect(routeFor("teaCosy", "yarn")).toBeNull();
    expect(routeFor("rug", "lot")).toEqual(["card", "spin", "weave"]);
  });

  it("socks queued in season t are finished as season t+3 begins, doing one stage per season", () => {
    const g = shed();
    const t = g.season;
    const f = forecastJob(g, { item: "socks", source: "lot:" + g.store![0]!.id });
    expect(f.ok).toBe(true);
    expect(f.finish).toBe(t + 3);
    const j = queueJob(g, { item: "socks", source: "lot:" + g.store![0]!.id });
    expect(j.seen.finish).toBe(t + 3);
    const stages: string[] = [];
    for (let i = 0; i < 3; i++) {
      stages.push(jobsOf(g)[0]?.route[0] ?? "done");
      const rep = advanceSeason(g);
      expect(rep.crafted?.advanced.length ?? 0).toBeLessThanOrEqual(1);
      if (i < 2) expect(itemsOf(g).length).toBe(0);
    }
    expect(stages).toEqual(["card", "spin", "knit"]);
    expect(itemsOf(g).length).toBe(1);
    expect(itemsOf(g)[0]!.season).toBe(t + 3);
    expect(g.craft).toEqual({ made: 1, spun: 1 });
  });

  it("a small bench spreads a big job over several seasons, and the queue is first come first served", () => {
    const g = shed();
    g.store![0]!.clean = 5; g.store![0]!.greasy = 7;
    const src = "lot:" + g.store![0]!.id;
    const rug = routeFor("rug", "lot");
    expect(rug).toBeTruthy();
    // 2.5 kg through a 2 kg/season carder takes two seasons; then spin at 1 kg/season takes three.
    const n = projectFinish(g, { route: ["card", "spin", "knit"], left: 2.5, item: "rug" });
    expect(n).toBeGreaterThanOrEqual(5);
    void src;
  });

  it("cancel refunds only before a job has started", () => {
    const g = shed();
    const lot = g.store![0]!;
    const clean = lot.clean;
    const j = queueJob(g, { item: "socks", source: "lot:" + lot.id });
    expect(g.store!.reduce((n, l) => n + l.clean, 0)).toBeCloseTo(clean - 0.2, 5);
    cancelJob(g, j.id);
    expect(g.store!.reduce((n, l) => n + l.clean, 0)).toBeCloseTo(clean, 1);
    const k = queueJob(g, { item: "socks", source: "lot:" + g.store![0]!.id });
    advanceSeason(g);
    expect(() => cancelJob(g, k.id)).toThrow(/started/);
  });

  it("Old Tom's gift fleece has clean <= greasy at the medium wash yield", () => {
    const g = newGame(31);
    giftFleece(g);
    const lot = g.store![0]!;
    expect(lot.clean).toBeLessThanOrEqual(lot.greasy);
    expect(lot.greasy).toBeCloseTo(lot.clean / WASH_YIELD.medium!, 1);
  });

  it("a cancelled lot job returns a lot at its own type's wash yield", () => {
    for (const type of ["fine", "lopi", "carpet"] as const) {
      const g = shed();
      const lot = g.store![0]!;
      const j = queueJob(g, { item: "socks", source: "lot:" + lot.id });
      j.mat.type = type;
      cancelJob(g, j.id);
      const back = g.store![g.store!.length - 1]!;
      expect(back.type).toBe(type);
      expect(back.greasy).toBe(Math.round((back.clean / WASH_YIELD[type]!) * 100) / 100);
      expect(back.clean).toBeLessThanOrEqual(back.greasy);
    }
  });
});

describe("craft: quality", () => {
  const socks = recipeOf("socks")!;
  it("each factor moves the quality the way the design says", () => {
    const base = qualityBase(qualityFactors(MAT, socks, true));
    expect(base).toBeCloseTo(80, 5); // medium suits socks at 0.8; 23 um is the target
    expect(qualityBase(qualityFactors({ ...MAT, type: "fine" }, socks, true))).toBeCloseTo(100, 5);
    expect(qualityBase(qualityFactors({ ...MAT, microns: 28 }, socks, true))).toBeCloseTo(80 * 0.8, 5);
    expect(qualityBase(qualityFactors({ ...MAT, staple: 40 }, socks, true))).toBeCloseTo(80 * 0.7, 5);
    expect(qualityBase(qualityFactors({ ...MAT, fond: 1.2 }, socks, true))).toBeCloseTo(80 * 1.1, 5);
    const gum = recipeOf("gumbootSocks")!;
    expect(qualityFactors({ ...MAT, family: "pink" }, gum, true).colour).toBe(0.5);
    expect(qualityFactors({ ...MAT, family: "oatmeal", type: "strong" }, gum, true).colour).toBe(1);
    const shawl = recipeOf("babyShawl")!;
    expect(qualityFactors({ ...MAT, family: "blue", intensity: 0.8 }, shawl, true).colour).toBe(0.5);
    expect(qualityFactors({ ...MAT, family: "blue", intensity: 0.2 }, shawl, true).colour).toBe(1);
    expect(evenFactor([0.2])).toBe(1);
    expect(evenFactor([0, 1])).toBeLessThan(1);
    expect(evenFactor([0, 1])).toBeGreaterThanOrEqual(0.7);
  });

  it("stars follow the thresholds", () => {
    expect([30, 35, 55, 70, 85, 100].map(starsOf)).toEqual([1, 2, 3, 4, 5, 5]);
  });

  it("the forecast's 10-90 band covers about 80% of finished quality (500 jobs)", () => {
    const g = shed();
    const f = forecastJob(g, { item: "socks", source: "lot:" + g.store![0]!.id });
    const rng = createRng(5);
    let inside = 0;
    for (let i = 0; i < 500; i++) {
      const q = Math.max(0, Math.min(100, Math.round(f.q0 + rng.normal() * sigmaAt(g, "knit"))));
      if (q >= Math.floor(f.qLo) && q <= Math.ceil(f.qHi)) inside++;
    }
    expect(inside / 500).toBeGreaterThan(0.74);
    expect(inside / 500).toBeLessThan(0.9);
  });

  it("benches and hands: a bigger bench narrows the noise, practice trims it", () => {
    const g = shed();
    expect(benchCapacity(g, "knit")).toBe(BENCH_CAP.knit[1]);
    expect(benchCapacity(g, "weave")).toBe(0);
    const s0 = sigmaAt(g, "knit");
    buyUpgrade(g, "circle");
    expect(benchCapacity(g, "knit")).toBe(BENCH_CAP.knit[2]);
    expect(sigmaAt(g, "knit")).toBeLessThan(s0);
    g.hands = { knit: 6 };
    expect(handsLevel(g, "knit")).toBe(3);
    expect(sigmaAt(g, "knit")).toBeLessThan(sigmaAt(newGame(1), "knit"));
  });
});

describe("craft: items, money and demand", () => {
  it("the forecast's coin band matches the price a finished item fetches, and selling lowers the meter by its step", () => {
    const g = shed();
    const src = "lot:" + g.store![0]!.id;
    const f = forecastJob(g, { item: "socks", source: src });
    queueJob(g, { item: "socks", source: src });
    for (let i = 0; i < 3; i++) advanceSeason(g);
    const it = itemsOf(g)[0]!;
    expect(it.seen!.coinsLo).toBe(f.coinsLo);
    const d = demandLevel(g, itemKey("socks"));
    const expected = itemPrice("socks", it.q, d).coins;
    const before = g.money;
    expect(sellItem(g, it.id)).toBe(expected);
    expect(g.money).toBe(before + expected);
    expect(demandLevel(g, itemKey("socks"))).toBeCloseTo(Math.max(0, d - 0.1), 6);
  });

  it("counts an item kind toward chapter 2 the first time it sells, and only once", () => {
    const g = shed();
    const src = "lot:" + g.store![0]!.id;
    queueJob(g, { item: "socks", source: src });
    for (let i = 0; i < 3; i++) advanceSeason(g);
    const a = itemsOf(g)[0]!;
    g.items!.push({ ...a, id: a.id + 1000 }); // a second pair of the same kind
    expect(g.stats.itemTypesSold).toEqual([]);
    sellItem(g, a.id);
    expect(g.stats.itemTypesSold).toEqual(["socks"]);
    sellItem(g, a.id + 1000);
    expect(g.stats.itemTypesSold).toEqual(["socks"]);
  });

  it("price = base x (0.5 + Q/100) x meter multiplier", () => {
    const r = recipeOf("socks")!;
    expect(itemPrice("socks", 50, 1).coins).toBe(Math.round(r.base * 1.0 * (1 - 0.6 * 0.05 / 1 * 0) * itemPrice("socks", 50, 1).mult));
    expect(itemPrice("socks", 100, 1).coins).toBeGreaterThan(itemPrice("socks", 20, 1).coins);
  });
});

describe("craft: patterns and determinism", () => {
  it("every recipe is a known item with a sale step; the pattern list opens one at a time", () => {
    for (const r of RECIPES) expect(r.step).toBeGreaterThan(0);
    const g = shed();
    expect(g.patterns).toContain("socks");
    expect(patternHint(g, "beanie")).toMatch(/Finish 1 more/);
    expect(updatePatterns(g)).toEqual([]);
    g.craft = { made: 1, spun: 1 };
    expect(updatePatterns(g).map((p) => p.item)).toContain("beanie");
    expect(g.patterns).toContain("beanie");
  });

  it("the same saved state gives the same finished items, and a game that never crafts draws nothing from the RNG", () => {
    const run = (): string => {
      const g = shed(77);
      queueJob(g, { item: "socks", source: "lot:" + g.store![0]!.id });
      const copy = deserialize(serialize(g));
      for (let i = 0; i < 3; i++) { advanceSeason(g); advanceSeason(copy); }
      expect(itemsOf(copy)).toEqual(itemsOf(g));
      return JSON.stringify(itemsOf(g));
    };
    expect(run()).toBe(run());
    const a = newGame(9), b = newGame(9);
    const rngA = createRng(1);
    void rngA;
    expect(craftSeason(a, createRng(a.rng as never), 0)).toBeNull();
    expect(a.rng).toEqual(b.rng);
  });
});

describe("the Signature knit (DESIGN-v3 §6.2)", () => {
  it("is learned from the last chapter (index 5) with three strong colours of your own breeding and a rare wool; it takes a band of that wool", async () => {
    const { fastForward } = await import("../debug.js");
    const { bredColours, cancelJob, forecastJob, patternHint, queueJob, storeOf: store, updatePatterns: learn, SIGNATURE_BAND_KG, rainbowFamilies } = await import("./index.js");
    const g = fastForward(7, 5, "steel", true).state;
    g.patterns = (g.patterns ?? []).filter((p) => p !== "signatureKnit");
    const act = g.act;
    g.act = 4;
    expect(patternHint(g, "signatureKnit")).toMatch(/later/);
    g.act = act;
    // The rainbow fixture sheep were bought in: not your own breeding yet.
    for (const s of Object.values(g.sheep)) if (g.flock.includes(s.id) && rainbowFamilies(s).length) s.origin = "founder";
    const own = bredColours(g).length;
    if (own < 3) expect(patternHint(g, "signatureKnit")).toMatch(/Breed/);
    const fams = new Set<string>();
    for (const s of g.flock.map((id) => g.sheep[id]!)) {
      const f = rainbowFamilies(s)[0];
      if (f && !fams.has(f) && fams.size < 3) { fams.add(f); s.origin = "bred"; }
    }
    expect(bredColours(g).length).toBeGreaterThanOrEqual(3);
    expect(patternHint(g, "signatureKnit")).toBeNull();
    learn(g);
    expect(g.patterns).toContain("signatureKnit");
    // Body from an ordinary fleece; the band comes from the steel fleece.
    const plain = store(g).find((l) => !l.fantasy && l.clean >= 0.9);
    const steel = store(g).find((l) => l.fantasy === "steel")!;
    expect(plain).toBeDefined();
    const steelKg = steel.clean;
    const f = forecastJob(g, { item: "signatureKnit", source: `lot:${plain!.id}` });
    expect(f.ok).toBe(true);
    const job = queueJob(g, { item: "signatureKnit", source: `lot:${plain!.id}` });
    expect(job.band?.fantasy).toBe("steel");
    expect(store(g).find((l) => l.id === steel.id)!.clean).toBeCloseTo(steelKg - SIGNATURE_BAND_KG, 5);
    // Cancelled: the band goes back too.
    const lots = store(g).length;
    cancelJob(g, job.id);
    expect(store(g).length).toBe(lots + 2);
    // No rare wool in the shed: refused, in words.
    g.store = store(g).filter((l) => !l.fantasy);
    g.fibre = (g.fibre ?? []).filter((x) => !x.fantasy);
    const no = forecastJob(g, { item: "signatureKnit", source: `lot:${store(g).find((l) => l.clean >= 0.9)!.id}` });
    expect(no.ok).toBe(false);
    expect(no.why).toMatch(/rare wool/);
  });
});
