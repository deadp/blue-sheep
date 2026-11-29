import { describe, expect, it } from "vitest";
import {
  CHAPTERS, LAST_CHAPTER, advanceSeason, chapterLabel, checkActAdvance, currentAct, deserialize, enterAct, enterGolden, enterShowItem,
  flockSheep, forecastGoldenFleece, giveItem, goldenFleeceStatus, goldenOpen, isEnding, markEndingShown, newGame, nextUnlock, paceStep,
  screenOpen, serialize, setColour, marketBreeds, upgradeBlocked, RARE_CLASS_ACT, showClassesFor, patternHint, judgeGolden,
} from "./index.js";
import { fastForward } from "../debug.js";
import { GENOTYPE_RE, planAll } from "./testkit.js";
import type { GameState } from "./types.js";

/** A farm-bred lamb of the flock painted to a visible colour (a test shortcut, like the old act tests' `setColour`). */
function colourALamb(g: GameState, intensity = 0.5): void {
  const s = flockSheep(g)[0]!;
  s.origin = "bred";
  setColour(s.phenotype, { red: 4, depth: intensity > 0.45 ? 1 : 0.6 });
}

describe("chapters", () => {
  it("there are six, each with a title, a speaker, a line and a goal; players read them 1-based", () => {
    expect(CHAPTERS.map((c) => c.title)).toEqual(["The old farm", "Hidden colours", "The woolshed", "True blue", "Fresh blood and rare wool", "The Golden Fleece"]);
    expect(LAST_CHAPTER).toBe(5);
    const g = newGame(1);
    expect(chapterLabel(currentAct(g))).toBe("Chapter 1 · The old farm");
    for (const a of [0, 1, 2, 3, 4, 5] as const) {
      enterAct(g, a);
      const info = currentAct(g);
      for (const t of [info.title, info.line, info.who, info.goalText, info.progressText]) {
        expect(t.length).toBeGreaterThan(0);
        expect(t).not.toMatch(GENOTYPE_RE);
        expect(t).not.toMatch(/%|\bact\b/i);
      }
    }
  });

  it("chapter 0 → 1 when the first lambs are born; only the codex arrives with it (one concept at a time)", () => {
    const g = newGame(11);
    expect(currentAct(g).act).toBe(0);
    planAll(g);
    const r = advanceSeason(g);
    expect(r.actAdvanced?.act).toBe(1);
    expect(r.actAdvanced?.line).toBe(CHAPTERS[1]!.line);
    expect(r.actAdvanced?.who).toBe("Old Tom");
    expect(g.unlocks).toEqual(["cards"]);
  });

  it("chapter 1 needs a coloured farm-bred lamb (I ≥ 0.3) and wool from three shearings", () => {
    const g = newGame(12);
    enterAct(g, 1);
    g.stats.clipsSold = [0, 2];
    expect(checkActAdvance(g)).toBeNull();
    colourALamb(g);
    expect(currentAct(g).progress).toBeCloseTo(0.5 + 0.5 * (2 / 3));
    expect(checkActAdvance(g)).toBeNull(); // two shearings
    g.stats.clipsSold = [0, 2, 4];
    expect(checkActAdvance(g)?.act).toBe(2);
    expect(g.flockCap).toBe(12);
    // A pale wash doesn't count: intensity under 0.3.
    const h = newGame(12);
    enterAct(h, 1);
    h.stats.clipsSold = [0, 2, 4];
    const s = flockSheep(h)[0]!;
    s.origin = "bred";
    setColour(s.phenotype, { red: 1, depth: 0.4 });
    expect(checkActAdvance(h)).toBeNull();
  });

  it("chapter 2 needs five kinds of item sold and two orders filled since it began (the season it began counts)", () => {
    const g = newGame(13);
    enterAct(g, 1);
    g.stats.ordersFilled = 4; // filled in chapter 1: they don't count
    enterAct(g, 2);
    g.stats.itemsSold = { socks: 3, beanie: 1, mittens: 1, teaCosy: 2 };
    g.stats.ordersFilled = 6;
    expect(checkActAdvance(g)).toBeNull(); // four kinds
    g.stats.itemsSold["dryerBalls"] = 1;
    const baseline = { ordersFilled: 5, fairsWon: g.stats.fairsWon };
    // Entering chapter 3 measures from the baseline: an order filled in the season chapter 3 begins counts there.
    expect(checkActAdvance(g, baseline)?.act).toBe(3);
    expect(g.actStart.ordersFilled).toBe(5);
  });

  it("chapter 3 needs a true blue sheep and a ribbon; chapter 4 a rare fleece and a first place since it began", () => {
    const g = newGame(14);
    enterAct(g, 3);
    g.stats.showPlaced = 1;
    expect(checkActAdvance(g)).toBeNull();
    g.stats.bluesBorn = 1;
    expect(checkActAdvance(g)?.act).toBe(4);
    expect(g.flockCap).toBe(18);
    g.stats.fairsWon += 1; // before chapter 4 began? No: since enterAct the counter moved, so it counts
    expect(checkActAdvance(g)).toBeNull(); // no rare fleece yet
    g.stats.firstFantasyFleece = 20;
    expect(checkActAdvance(g)?.act).toBe(5);
    expect(g.flockCap).toBe(24);
    expect(checkActAdvance(g)).toBeNull(); // the last chapter ends only with the Golden Fleece
    // A first place won before chapter 4 does not count.
    const h = newGame(14);
    h.stats.fairsWon = 3;
    enterAct(h, 4);
    h.stats.firstFantasyFleece = 2;
    expect(checkActAdvance(h)).toBeNull();
  });

  it("a bought true blue sheep counts for chapter 3", () => {
    const g = newGame(15);
    enterAct(g, 3);
    g.stats.showPlaced = 1;
    setColour(flockSheep(g)[0]!.phenotype, { blue: 4, depth: 1 });
    expect(checkActAdvance(g)?.act).toBe(4);
  });

  it("the fast-forward grants each chapter's concepts", () => {
    const ff = (n: number) => fastForward(7, n).state;
    expect(ff(1).unlocks).toEqual(expect.arrayContaining(["cards", "orders", "vet", "farm", "dogs", "cat"]));
    expect(ff(1).unlocks).not.toContain("craft");
    expect(ff(2).unlocks).toContain("craft");
    expect(ff(2).unlocks).not.toContain("fair");
    const c3 = ff(3);
    expect(c3.unlocks).toEqual(expect.arrayContaining(["craft", "numbers", "fair"]));
    expect(c3.unlocks).not.toContain("tree");
    expect(ff(4).unlocks).toEqual(expect.arrayContaining(["tree", "visitor"]));
    expect(ff(5).act).toBe(5);
    expect(ff(9).act).toBe(5); // past the last: the last
  });
});

describe("chapter gates", () => {
  it("the woolshed is a chapter-3 concept (index 2), numbers and the show chapter 4, tree and visitors chapter 5", () => {
    expect(paceStep("craft")?.act).toBe(2);
    expect(paceStep("craft")?.at).toBeUndefined();
    expect(paceStep("numbers")?.act).toBe(3);
    expect(paceStep("fair")?.act).toBe(3);
    expect(paceStep("tree")?.act).toBe(4);
    expect(paceStep("visitor")?.act).toBe(4);
    // Season 7 (Year 2 Winter, where the old calendar put it) brings no woolshed in chapter 2 (index 1)…
    const g = newGame(16);
    g.unlocks = ["cards", "orders", "vet", "farm"];
    g.paced = { cards: 0, orders: 0, vet: 4, farm: 6 };
    g.season = 7;
    enterAct(g, 1);
    expect(nextUnlock(g)).toBeNull();
    // …but the first free season of index 2 does.
    enterAct(g, 2);
    expect(nextUnlock(g)).toBe("craft");
  });

  it("the rare-gene screen opens with index 3; the Rare wool show class with index 4; Golden Fleece and Signature knit with index 5", () => {
    expect(screenOpen(fastForward(7, 2).state)).toBe(false);
    expect(screenOpen(fastForward(7, 3).state)).toBe(true);
    expect(RARE_CLASS_ACT).toBe(4);
    const c3 = fastForward(7, 3, "steel").state;
    for (let y = 0; y < 6; y++) expect(showClassesFor(c3, 2 + 4 * y)[0]!.id).not.toBe("rare");
    const c4 = fastForward(7, 4, "steel").state;
    expect([0, 1, 2, 3, 4, 5].some((y) => showClassesFor(c4, 2 + 4 * y)[0]!.id === "rare")).toBe(true);
    expect(goldenOpen(c4)).toBe(false);
    expect(() => enterGolden(c4, true)).toThrow();
    expect(patternHint(c4, "signatureKnit")).toMatch(/later/);
    expect(goldenOpen(fastForward(7, 5).state)).toBe(true);
  });

  it("Icelandic sheep at the market from index 4, Merino and Drysdale from index 3; the floor loom from index 4", () => {
    const at = (n: 0 | 1 | 2 | 3 | 4 | 5) => { const g = newGame(3); enterAct(g, n); return g; };
    expect(marketBreeds(at(2))).not.toContain("merino");
    expect(marketBreeds(at(3))).toEqual(expect.arrayContaining(["merino", "drysdale"]));
    expect(marketBreeds(at(3))).not.toContain("icelandic");
    expect(marketBreeds(at(4))).toContain("icelandic");
    const g = at(3);
    g.unlocks.push("craft");
    (g.upgrades ??= []).push("tableLoom");
    expect(upgradeBlocked(g, "floorLoom")).toMatch(/Chapter 5/);
  });
});

describe("the Golden Fleece ending", () => {
  const golden = () => fastForward(7, 5, undefined, true).state;

  it("?act=5&golden=1 is one show away: all three pieces, the class open", () => {
    const g = golden();
    expect(g.act).toBe(5);
    expect(goldenFleeceStatus(g).met).toBe(true);
    expect(forecastGoldenFleece(g).p).toBe(1);
  });

  it("winning it at the show (entered) ends the story once; the report shows it next to the forecast seen; free play after", () => {
    const g = golden();
    const entry = enterGolden(g, true)!;
    expect(g.fair.golden?.seen.text).toBe(entry.seen.text);
    const show = g.fair.nextSeason;
    let r = advanceSeason(g);
    for (let i = 0; i < 4 && r.endedSeason !== show; i++) {
      expect(r.endingReached).toBe(false);
      expect(g.ending).toBeNull();
      r = advanceSeason(g);
    }
    expect(r.endedSeason).toBe(show);
    expect(r.golden?.met).toBe(true);
    expect(r.golden?.seen.text).toBe(entry.seen.text);
    expect(r.golden?.seen.season).toBe(entry.season);
    expect(r.endingReached).toBe(true);
    expect(isEnding(g)).toBe(true);
    expect(g.ending?.golden?.met).toBe(true);
    expect(g.fair.golden).toBeNull(); // the entry is for one show
    markEndingShown(g);
    expect(currentAct(g).endless).toBe(true);
    expect(currentAct(g).progress).toBe(1);
    // Free play: the seasons go on, no second ending, the chapter stays the last.
    for (let i = 0; i < 5; i++) { const x = advanceSeason(g); expect(x.endingReached).toBe(false); }
    expect(g.act).toBe(5);
    expect(isEnding(g)).toBe(false);
  });

  it("not entered, a complete collection wins nothing; entered but a piece short, it is not awarded", () => {
    const g = golden();
    const show = g.fair.nextSeason;
    for (let r = advanceSeason(g); r.endedSeason < show; r = advanceSeason(g)) { /* to show day */ }
    expect(g.ending).toBeNull();
    const h = golden();
    enterGolden(h, true);
    h.items = (h.items ?? []).filter((i) => i.kind !== "signatureKnit");
    const res = judgeGolden(h, h.fair.golden);
    expect(res?.met).toBe(false);
    expect(res?.knit).toBe(false);
    expect(res?.text).toMatch(/Signature knit/);
    expect(h.ending).toBeNull();
    expect(judgeGolden(h, null)).toBeNull();
  });

  it("withdrawing clears the entry; entering again keeps the newer forecast", () => {
    const g = golden();
    enterGolden(g, true);
    enterGolden(g, false);
    expect(g.fair.golden).toBeNull();
    giveItem(g, "socks", 60);
    expect(() => enterShowItem(g, null)).not.toThrow();
    const e = enterGolden(g, true)!;
    expect(e.season).toBe(g.season);
  });
});

describe("old saves (the five-act ladder)", () => {
  const old = (act: number, extra: Record<string, unknown> = {}) => {
    const g = newGame(21) as unknown as Record<string, unknown>;
    delete g["story"];
    g["act"] = act;
    Object.assign(g, extra);
    return JSON.stringify(g);
  };

  it("each old act becomes the chapter at the same place, and loads without a crash", () => {
    for (const a of [0, 1, 2, 3, 4]) {
      const g = deserialize(old(a));
      expect(g.act).toBe(a);
      expect(g.story).toBe(2);
      expect(() => currentAct(g)).not.toThrow();
      expect(g.flockCap).toBeGreaterThanOrEqual(CHAPTERS[a]!.flockCap);
    }
  });

  it("the old registry ending is cleared: the story goes on to the Golden Fleece", () => {
    const g = deserialize(old(4, { ending: { shown: true, season: 30 } }));
    expect(g.ending).toBeNull();
    expect(currentAct(g).endless).toBe(false);
    expect(g.log.some((l) => /Golden Fleece/.test(l.text))).toBe(true);
  });

  it("nonsense act values never crash: clamped", () => {
    expect(deserialize(old(9)).act).toBe(4);
    expect(deserialize(old(Number.NaN)).act).toBe(0);
    expect(deserialize(old(-3)).act).toBe(0);
    const g = deserialize(old(2, { actStart: null }));
    expect(g.actStart.ordersFilled).toBe(g.stats.ordersFilled);
  });

  it("a new save round-trips its chapter unchanged", () => {
    const g = newGame(22);
    enterAct(g, 5);
    const back = deserialize(serialize(g));
    expect(back.act).toBe(5);
    expect(back.story).toBe(2);
  });
});
