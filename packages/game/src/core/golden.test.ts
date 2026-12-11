import { describe, expect, it } from "vitest";
import {
  assignRainbow, deserialize, forecastGoldenFleece, giveSignatureKnit, goldenFleeceStatus, plannedPairings, planMating, rainbowFamilies,
  serialize, setColour, flockSheep, canBreed,
} from "./index.js";
import { fastForward } from "../debug.js";

const golden = () => fastForward(7, 5, "steel", true).state;

describe("the Golden Fleece", () => {
  it("the fixture (a steel sheep with its fleece, a full rainbow, a Signature knit) has all three pieces", () => {
    const g = golden();
    const st = goldenFleeceStatus(g);
    expect(st.open).toBe(true);
    expect(st.rainbowMet).toBe(true);
    expect(st.rare.met).toBe(true);
    expect(st.rare.wool).toBe("steel");
    expect(st.knit.met).toBe(true);
    expect(st.pieces).toBe(3);
    expect(st.met).toBe(true);
    expect(new Set(st.rainbow.map((r) => r.sheep)).size).toBe(6);
    expect(forecastGoldenFleece(g).p).toBe(1);
  });

  it("each missing piece blocks it", () => {
    // A rainbow sheep gone.
    const a = golden();
    const red = goldenFleeceStatus(a).rainbow.find((r) => r.family === "red")!.sheep!;
    // Remove every red sheep so nobody else can stand in.
    a.flock = a.flock.filter((id) => !rainbowFamilies(a.sheep[id]!).includes("red"));
    expect(a.flock).not.toContain(red);
    let st = goldenFleeceStatus(a);
    expect(st.rainbowMet).toBe(false);
    expect(st.pieces).toBe(2);
    expect(st.met).toBe(false);
    // The rare fleece gone (sold) and nothing of it used this year.
    const b = golden();
    b.store = (b.store ?? []).filter((l) => !l.fantasy);
    b.fibre = (b.fibre ?? []).filter((f) => !f.fantasy);
    b.jobs = [];
    b.items = (b.items ?? []).filter((i) => !i.fantasy);
    st = goldenFleeceStatus(b);
    expect(st.rare.met).toBe(false);
    expect(st.rare.sheep).not.toBeNull();
    expect(st.met).toBe(false);
    // The rare sheep gone, fleece still in the store.
    const c = golden();
    c.flock = c.flock.filter((id) => c.sheep[id]!.phenotype["steel"] !== "steel");
    expect(goldenFleeceStatus(c).rare.met).toBe(false);
    // The knit below four stars.
    const d = golden();
    d.items = (d.items ?? []).filter((i) => i.kind !== "signatureKnit");
    giveSignatureKnit(d, 69);
    st = goldenFleeceStatus(d);
    expect(st.knit.met).toBe(false);
    expect(st.knit.q).toBe(69);
    expect(st.met).toBe(false);
  });

  it("the same sheep can't count twice: a proper matching, not greedy", () => {
    // Greedy would give red to x and leave y with nothing.
    const m = assignRainbow([{ id: "x", fams: ["red", "orange"] }, { id: "y", fams: ["red"] }]);
    expect(m["red"]).toBe("y");
    expect(m["orange"]).toBe("x");
    // One sheep that could stand for two colours fills only one.
    const one = assignRainbow([{ id: "x", fams: ["red", "orange"] }]);
    expect([one["red"], one["orange"]].filter(Boolean)).toHaveLength(1);
  });

  it("pale and weak colours don't count", () => {
    const g = golden();
    const s = flockSheep(g).find((x) => rainbowFamilies(x).length)!;
    setColour(s.phenotype, { red: 4, pale: true });
    expect(rainbowFamilies(s)).toEqual([]);
    setColour(s.phenotype, { red: 2, depth: 0.7 });
    expect(Number(s.phenotype["intensity"])).toBeLessThan(0.6);
    expect(rainbowFamilies(s)).toEqual([]);
    setColour(s.phenotype, { red: 4, depth: 1.2 });
    expect(rainbowFamilies(s)).toEqual(["red"]);
    // A pōhutukawa sheep is its own wool for the rainbow, even in summer.
    setColour(s.phenotype, { blue: 4, depth: 1.2 });
    s.phenotype["pohutukawa"] = "pohutukawa";
    g.season = g.season - (g.season % 4) + 1;
    expect(rainbowFamilies(s)).toEqual(["blue"]);
  });

  it("a Signature knit on the benches, finishing by the show at a good band, gives good odds; one finishing after the show none", () => {
    const g = golden();
    g.items = (g.items ?? []).filter((i) => i.kind !== "signatureKnit");
    expect(forecastGoldenFleece(g).p).toBe(0);
    const mat = { lot: "L1", name: "x", type: "medium", family: "white", word: "snow-white", hex: "#ffffff", microns: 24, intensity: 0, staple: 90, fond: 1, kg: 0.9 };
    const seen = { starsLo: 4, starsHi: 5, coinsLo: 1, coinsHi: 2, qLo: 74, qHi: 92, finish: g.fair.nextSeason };
    g.jobs = [{ id: 99, item: "signatureKnit", route: ["knit"], left: 10, started: false, from: "yarn", spins: true, queued: g.season, mat, seen }];
    const f = forecastGoldenFleece(g);
    expect(f.knit).toBeGreaterThan(0.8);
    expect(f.p).toBeGreaterThan(0.8);
    g.jobs[0]!.seen = { ...seen, finish: g.fair.nextSeason + 1 };
    expect(forecastGoldenFleece(g).p).toBe(0);
  });

  it("the forecast is deterministic, knowledge-limited and leaves the game's rng alone; planned lambs can complete it", () => {
    const g = golden();
    // Take out the purple sheep (and this year's record of it): now only a lamb could bring purple back.
    g.flock = g.flock.filter((id) => !rainbowFamilies(g.sheep[id]!).includes("purple"));
    g.rainbowYear = null;
    expect(goldenFleeceStatus(g).rainbowMet).toBe(false);
    expect(forecastGoldenFleece(g).p).toBe(0);
    // Plan every ewe with the first ram that can serve her.
    const rams = flockSheep(g).filter((s) => s.sex === "ram" && canBreed(s, g.season));
    for (const e of flockSheep(g).filter((s) => s.sex === "ewe" && canBreed(s, g.season))) {
      for (const r of rams) { try { planMating(g, e.id, r.id); break; } catch { /* busy */ } }
    }
    expect(plannedPairings(g).length).toBeGreaterThan(0);
    const rng = g.rng;
    const before = serialize(g);
    const f1 = forecastGoldenFleece(g), f2 = forecastGoldenFleece(deserialize(before));
    expect(f1.p).toBe(f2.p);
    expect(f1.rainbow).toBe(f2.rainbow);
    expect(g.rng).toBe(rng);
    expect(serialize(g)).toBe(before);
    expect(f1.p).toBeGreaterThanOrEqual(0);
    expect(f1.p).toBeLessThanOrEqual(1);
    expect(f1.text).not.toMatch(/\d/);
  });

  it("the rainbow is judged over the year: a sheep that stood for a colour this year still counts once sold; next spring it doesn't", async () => {
    const { noteRainbow, sellSheep, yearOf } = await import("./index.js");
    const g = golden();
    noteRainbow(g);
    expect(goldenFleeceStatus(g).rainbowMet).toBe(true);
    const purples = g.flock.filter((id) => rainbowFamilies(g.sheep[id]!).includes("purple"));
    for (const id of purples) sellSheep(g, id);
    const st = goldenFleeceStatus(g);
    expect(st.rainbowMet).toBe(true);
    const p = st.rainbow.find((r) => r.family === "purple")!;
    expect(purples).toContain(p.sheep);
    expect(p.gone).toBe(true);
    const y = yearOf(g.season);
    while (yearOf(g.season) === y) g.season++;
    noteRainbow(g);
    expect(goldenFleeceStatus(g).rainbowMet).toBe(false);
  });
});
