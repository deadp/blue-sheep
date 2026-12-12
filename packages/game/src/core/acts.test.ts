import { describe, expect, it } from "vitest";
import {
  ACTS, advanceSeason, CALENDAR, checkActAdvance, checkPacing, currentAct, enterAct, enterGolden, enterShowItem, flockSheep, forecastGoldenFleece, giveItem,
  goldenFleeceStatus, goldenOpen, isEnding, judgeGolden, markEndingShown, newGame, nextUnlock, patternHint, RARE_CLASS_ACT, setColour, showClassesFor,
} from "./index.js";
import { fastForward } from "../debug.js";
import { GENOTYPE_RE, planAll } from "./testkit.js";

const colourLamb = (g: ReturnType<typeof newGame>) => {
  const lamb = Object.values(g.sheep).find((s) => s.dam !== null) ?? Object.values(g.sheep)[0]!;
  lamb.dam ??= "s0";
  setColour(lamb.phenotype, { red: 4, depth: 1 });
  return lamb;
};

describe("acts", () => {
  it("act 0 → 1 when the first lambs are born; only the codex arrives with it (one concept at a time)", () => {
    const g = newGame(11);
    expect(currentAct(g).act).toBe(0);
    expect(g.unlocks).toEqual([]);
    planAll(g);
    const r = advanceSeason(g);
    expect(r.actAdvanced?.act).toBe(1);
    expect(r.actAdvanced?.line).toBe(ACTS[1]!.line);
    expect(g.unlocks).toEqual(["cards"]);
    expect(r.unlocked).toBe("cards");
  });

  // Chapter goals (DESIGN-v3 §10.1): each met and not met, then the two stand-ins.

  it("ch0: first lambs", () => {
    const g = newGame(21);
    expect(checkActAdvance(g)).toBeNull();
    g.stats.lambsBorn = 1;
    expect(checkActAdvance(g)?.act).toBe(1);
  });

  it("ch1: a visible colour lamb and three clips sold, both needed", () => {
    const g = newGame(22);
    enterAct(g, 1);
    g.stats.shearingsSold = 3;
    expect(checkActAdvance(g)).toBeNull(); // clips but no colour lamb
    expect(currentAct(g).progressText).toBe("No coloured lamb yet · Three of three shearings sold.");
    colourLamb(g);
    g.stats.shearingsSold = 2;
    expect(checkActAdvance(g)).toBeNull(); // colour but only two clips
    expect(currentAct(g).progress).toBeCloseTo((1 + 2 / 3) / 2);
    g.stats.shearingsSold = 3;
    g.unlocks.push("craft");
    expect(checkActAdvance(g)?.act).toBe(2);
  });

  it("ch1: the next chapter waits for the workbench, says when it opens, and begins the season it opens", () => {
    const g = newGame(27);
    enterAct(g, 1);
    colourLamb(g);
    g.stats.shearingsSold = 3;
    expect(g.unlocks).not.toContain("craft");
    expect(checkActAdvance(g)).toBeNull(); // both done, but no workbench yet
    expect(currentAct(g).progressText).toBe("A coloured lamb · Three of three shearings sold. The next chapter begins when the woolshed's workbench opens, in Year 2, Winter.");
    // the season the calendar opens the workbench: the chapter begins with it, in the same report
    g.season = CALENDAR.craft!;
    for (const id of ["vet", "farm"] as const) if (!g.unlocks.includes(id)) g.unlocks.push(id); // the earlier dated concepts
    g.paced = {};
    expect(nextUnlock(g)).toBe("craft");
    expect(checkActAdvance(g)?.act).toBe(2);
    expect(checkPacing(g)).toBe("craft");
    expect(currentAct(g).progressText).not.toMatch(/workbench/);
  });

  it("ch1: a pale colour or a founder does not count as the colour lamb", () => {
    const g = newGame(23);
    enterAct(g, 1);
    g.stats.shearingsSold = 3;
    const lamb = colourLamb(g);
    setColour(lamb.phenotype, { red: 1, pale: true, depth: 0 });
    expect(checkActAdvance(g)).toBeNull();
    setColour(lamb.phenotype, { red: 4, depth: 1 });
    lamb.dam = null;
    for (const s of Object.values(g.sheep)) if (s.dam !== null) s.dam = null;
    expect(checkActAdvance(g)).toBeNull();
  });

  it("ch2: three item types sold and two orders filled, both needed", () => {
    const g = newGame(24);
    enterAct(g, 2);
    g.stats.itemTypesSold = ["a", "b"];
    g.stats.ordersFilled += 2;
    expect(checkActAdvance(g)).toBeNull(); // two kinds
    expect(currentAct(g).progressText).toBe("Two of three kinds sold · Two of two orders filled. Items are made at the woolshed's workbench, which opens in Year 2, Winter.");
    g.unlocks.push("craft");
    expect(currentAct(g).progressText).toBe("Two of three kinds sold · Two of two orders filled."); // once the bench is open, no pointer
    g.stats.itemTypesSold.push("c");
    g.stats.ordersFilled = g.actStart.ordersFilled + 1;
    expect(checkActAdvance(g)).toBeNull(); // one order is short
    g.stats.ordersFilled += 1;
    expect(checkActAdvance(g)?.act).toBe(3);
    expect(g.flockCap).toBe(ACTS[3]!.flockCap);
  });

  it("ch2: orders filled before the chapter carry over (at most two), and the HUD shows them at once", () => {
    const g = newGame(25);
    enterAct(g, 1);
    g.stats.ordersFilled = 5;
    enterAct(g, 2);
    expect(currentAct(g).progressText).toMatch(/Two of two orders filled\./);
  });

  it("ch3: a true blue and a ribbon, both needed", () => {
    const g = newGame(26);
    enterAct(g, 3);
    g.stats.bluesBorn = 1;
    expect(checkActAdvance(g)).toBeNull(); // no ribbon
    g.stats.showPlaced = 1; // a ribbon (1st to 3rd) at the A&P show, either class
    g.stats.bluesBorn = 0;
    expect(checkActAdvance(g)).toBeNull(); // ribbon but no blue
    expect(currentAct(g).progress).toBe(0.5);
    g.stats.bluesBorn = 1;
    expect(checkActAdvance(g)?.act).toBe(4);
    expect(g.flockCap).toBe(ACTS[4]!.flockCap);
  });

  it("ch4: a first fantasy fleece and a 1st, both needed; a 1st before the chapter doesn't count", () => {
    const g = newGame(28);
    g.stats.fairsWon = 1;
    enterAct(g, 4);
    g.stats.firstFantasyFleeceSeason = 7;
    expect(checkActAdvance(g)).toBeNull(); // fleece, but the 1st was before the chapter
    g.stats.fairsWon = 2;
    g.stats.firstFantasyFleeceSeason = null;
    expect(checkActAdvance(g)).toBeNull(); // 1st, no fleece
    expect(currentAct(g).progressText).toBe("No fantasy fleece yet · a first place!");
    g.stats.firstFantasyFleeceSeason = 7;
    expect(checkActAdvance(g)?.act).toBe(5);
    expect(g.flockCap).toBe(ACTS[5]!.flockCap);
  });

  it("a rosette won in the season a chapter begins counts toward that chapter", () => {
    const g = newGame(13);
    enterAct(g, 3);
    g.stats.bluesBorn = 1;
    g.stats.firstFantasyFleeceSeason = 3;
    g.stats.showPlaced = 1;
    const baseline = { ordersFilled: g.stats.ordersFilled, fairsWon: g.stats.fairsWon };
    g.stats.fairsWon += 1;
    expect(checkActAdvance(g, baseline)?.act).toBe(4);
    expect(currentAct(g).progress).toBe(1); // fleece already shorn and the rosette counted
    expect(checkActAdvance(g)?.act).toBe(5);
  });

  it("the Golden Fleece class opens with ch5; the Rare wool class with ch4; the Signature knit with ch5", () => {
    const c4 = fastForward(7, 4, "steel").state;
    expect(RARE_CLASS_ACT).toBe(4);
    expect([0, 1, 2, 3, 4, 5].some((y) => showClassesFor(c4, 2 + 4 * y)[0]!.id === "rare")).toBe(true);
    expect(goldenOpen(c4)).toBe(false);
    expect(() => enterGolden(c4, true)).toThrow();
    expect(patternHint(c4, "signatureKnit")).toMatch(/later/);
    expect(goldenOpen(fastForward(7, 5).state)).toBe(true);
  });

  it("no ending before ch5", () => {
    const g = newGame(16);
    enterAct(g, 4);
    advanceSeason(g);
    expect(g.ending).toBeNull();
    expect(checkActAdvance(g)).toBeNull();
  });

  it("act texts carry no genotype strings", () => {
    const g = newGame(15);
    for (const a of [0, 1, 2, 3, 4, 5] as const) {
      enterAct(g, a);
      const info = currentAct(g);
      for (const t of [info.title, info.line, info.goalText, info.progressText]) expect(t).not.toMatch(GENOTYPE_RE);
    }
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
