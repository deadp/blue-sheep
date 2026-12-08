import { describe, expect, it } from "vitest";
import {
  BIRD_IDS, BIRD_KAI, BIRD_LEAVE_SEASONS, BIRD_START, TRAP_UPKEEP, advanceSeason, birdConditions, birdConditionsMet, birdHere,
  birdLeavesIn, birdPower, buyUpgrade, deserialize, enterAct, fondnessOf, giveTreat, greetAnimal, newGame, powerCurve, seasonBirds,
  serialize, treatBlocked,
} from "./index.js";
import { petFeed } from "./care.js";
import type { GameState, UpgradeId } from "./types.js";

function farm(act: 0 | 1 | 2 | 3 | 4 | 5, ups: UpgradeId[] = []): GameState {
  const g = newGame(301);
  enterAct(g, act, undefined, { grant: true });
  g.money = 5000;
  for (const u of ups) buyUpgrade(g, u);
  return g;
}

describe("native birds (Phase 9)", () => {
  it("the power curve: off below 40, half at 40, full from 80", () => {
    expect(powerCurve(39)).toBe(0);
    expect(powerCurve(40)).toBe(0.5);
    expect(powerCurve(60)).toBeCloseTo(0.75, 9);
    expect(powerCurve(80)).toBe(1);
    expect(powerCurve(100)).toBe(1);
  });

  it("each bird comes once its checklist holds, at BIRD_START fondness; none before", () => {
    const g = farm(1);
    expect(birdConditionsMet(g, "piwakawaka")).toBe(false); // no fleece sold yet
    g.stats.shearingsSold = 1;
    const news = seasonBirds(g, g.season);
    expect(news.map((n) => n.id)).toEqual(["piwakawaka"]);
    expect(birdHere(g, "piwakawaka")).toBe(true);
    expect(fondnessOf(g, "piwakawaka")).toBe(BIRD_START);
    expect(birdHere(g, "tui")).toBe(false);
    const t = farm(2, ["bushI"]);
    expect(birdConditionsMet(t, "tui")).toBe(true);
    const k = farm(3, ["bushI", "bushII", "nestBox"]);
    expect(birdConditionsMet(k, "kaka")).toBe(true);
    expect(birdConditionsMet(k, "ruru")).toBe(true);
    const e = farm(5, ["paddock", "meadow", "hill", "high"]);
    expect(birdConditionsMet(e, "kea")).toBe(true);
    expect(birdConditionsMet(farm(4, ["paddock", "meadow", "hill"]), "kea")).toBe(false);
  });

  it("the kiwi needs fruiting trees and traps, and stays away from untrained dogs and an unbelled cat", () => {
    const g = farm(4, ["bushI", "bushII", "traps"]);
    expect(birdConditionsMet(g, "kiwi")).toBe(true);
    buyUpgrade(g, "collie");
    expect(birdConditionsMet(g, "kiwi")).toBe(false);
    expect(birdConditions(g, "kiwi").find((c) => !c.met)?.label).toMatch(/trained/);
    buyUpgrade(g, "kiwiTraining");
    expect(birdConditionsMet(g, "kiwi")).toBe(true);
    buyUpgrade(g, "cat");
    expect(birdConditionsMet(g, "kiwi")).toBe(false);
    buyUpgrade(g, "bell");
    expect(birdConditionsMet(g, "kiwi")).toBe(true);
  });

  it("greeting (+8) and kai (+15, the bird's own cost) once a season; birds without kai only take a hello", () => {
    const g = farm(2, ["bushI"]);
    seasonBirds(g, g.season);
    expect(greetAnimal(g, "tui")).toBe(8);
    expect(greetAnimal(g, "tui")).toBe(0);
    const coins = g.money;
    expect(giveTreat(g, "tui")).toBe(15);
    expect(g.money).toBe(coins - BIRD_KAI.tui);
    expect(treatBlocked(g, "tui")).toMatch(/kai this season/);
    g.stats.shearingsSold = 1;
    seasonBirds(g, g.season);
    expect(treatBlocked(g, "piwakawaka")).toMatch(/hello/);
    expect(greetAnimal(g, "kea")).toBe(0); // not here
  });

  it("power follows fondness; the fantail rests in winter; the kiwi hides from a dog bought after it came", () => {
    const g = farm(4, ["bushI", "bushII", "traps"]);
    g.stats.shearingsSold = 1;
    seasonBirds(g, g.season);
    expect(birdPower(g, "kiwi")).toBe(0); // 15: too wary
    g.care!["kiwi"]!.level = 80;
    expect(birdPower(g, "kiwi")).toBe(1);
    buyUpgrade(g, "terrier");
    expect(birdPower(g, "kiwi")).toBe(0);
    g.care!["piwakawaka"]!.level = 80;
    g.season = 3; // winter
    expect(birdPower(g, "piwakawaka")).toBe(0);
    g.season = 4;
    expect(birdPower(g, "piwakawaka")).toBe(1);
  });

  it("a bird under 10 fondness for two seasons leaves, warns before, and comes back two seasons later if its conditions hold", () => {
    const g = farm(2, ["bushI"]);
    seasonBirds(g, g.season);
    g.care!["tui"]!.level = 5;
    expect(birdLeavesIn(g, "tui")).toBe(BIRD_LEAVE_SEASONS);
    seasonBirds(g, g.season + 1);
    expect(birdLeavesIn(g, "tui")).toBe(1);
    const left = seasonBirds(g, g.season + 2);
    expect(left.map((n) => n.kind)).toEqual(["left"]);
    expect(birdHere(g, "tui")).toBe(false);
    expect(seasonBirds(g, g.season + 3)).toEqual([]);
    const back = seasonBirds(g, g.season + 4);
    expect(back.map((n) => `${n.id}:${n.kind}`)).toEqual(["tui:back"]);
    expect(fondnessOf(g, "tui")).toBeGreaterThanOrEqual(BIRD_START);
  });

  it("the season turn brings birds; the trapping line costs its upkeep; saves keep birds, old saves have none", () => {
    const g = farm(2, ["bushI"]);
    const r = advanceSeason(g);
    expect(r.birdNews?.some((n) => n.id === "tui" && n.kind === "arrived")).toBe(true);
    const back = deserialize(serialize(g));
    expect(back.birds?.tui?.here).toBe(true);
    const raw = JSON.parse(serialize(newGame(5))) as Record<string, unknown>;
    delete raw["birds"];
    const old = deserialize(JSON.stringify(raw));
    for (const id of BIRD_IDS) expect(birdHere(old, id)).toBe(false);
    const t = farm(4, ["bushI", "bushII"]);
    const before = petFeed(t);
    buyUpgrade(t, "traps");
    expect(petFeed(t)).toBe(before + TRAP_UPKEEP);
  });
});
