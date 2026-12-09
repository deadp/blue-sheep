import { describe, expect, it } from "vitest";
import {
  BIRD_IDS, BIRD_KAI, BIRD_LEAVE_SEASONS, BIRD_START, TRAP_UPKEEP, advanceSeason, birdConditions, birdConditionsMet, birdHere,
  birdLeavesIn, birdPower, buyUpgrade, deserialize, enterAct, fondnessOf, giveTreat, greetAnimal, newGame, powerCurve, seasonBirds,
  serialize, treatBlocked, FLY_CHANCE, FLY_FANTAIL_CUT, flyChance, forecastFly, rollFlystrike, flystruckAtShearing,
  RURU_FOX_CUT, RURU_MICE, catCatch, forecastRuru, predatorRisk,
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

describe("flystrike and the fantail (Phase 9)", () => {
  it("strikes only in summer from Hidden colours on; the fantail at full power cuts the chance; the card says so in words", () => {
    expect(flyChance(farm(0))).toBe(0);
    const g = farm(1);
    expect(flyChance(g)).toBeCloseTo(FLY_CHANCE, 9);
    g.stats.shearingsSold = 1;
    seasonBirds(g, g.season);
    g.care!["piwakawaka"]!.level = 80;
    g.season = 5; // a summer, the fantail at full power
    expect(flyChance(g)).toBeCloseTo(FLY_CHANCE * (1 - FLY_FANTAIL_CUT), 9);
    expect(forecastFly(g).text).toMatch(/without the fantail.*with it/);
    expect(forecastFly(g).text).not.toMatch(/\d+ ?%/);
  });

  it("a struck sheep (always grown) gives no fleece at the autumn shearing; the roll is the same for the same farm and season", () => {
    let hit: GameState | null = null, at = -1;
    for (let seed = 1; seed < 60 && !hit; seed++) {
      const g = newGame(seed); enterAct(g, 1, undefined, { grant: true });
      for (const s of [1, 5, 9]) { const id = rollFlystrike(g, s); if (id) { hit = g; at = s; break; } }
    }
    expect(hit).not.toBeNull();
    const id = hit!.flystruck!.sheep;
    expect(hit!.season - hit!.sheep[id]!.born >= 2 || at - hit!.sheep[id]!.born >= 2).toBe(true);
    const twin = deserialize(serialize(hit!));
    twin.flystruck = null;
    expect(rollFlystrike(twin, at)).toBe(id);
    expect(rollFlystrike(hit!, at + 1)).toBeNull(); // autumn: no roll
    expect(flystruckAtShearing(hit!, at + 1)).toBe(id);
    expect(hit!.flystruck).toBeNull();
  });

  it("the fantail at full power adds 2 to a sheep greeting (not to a dog's)", () => {
    const g = farm(1);
    g.stats.shearingsSold = 1;
    seasonBirds(g, g.season);
    g.care!["piwakawaka"]!.level = 80;
    if (g.season % 4 === 3) g.season += 1;
    expect(greetAnimal(g, g.flock[0]!)).toBe(10);
    buyUpgrade(g, "collie");
    expect(greetAnimal(g, "collie")).toBe(8);
  });
});

describe("the ruru (Phase 9)", () => {
  it("at full power cuts a fox's odds by RURU_FOX_CUT (not a wolf's) and catches mice with the cat; its card says so", () => {
    const g = farm(3, ["nestBox"]);
    seasonBirds(g, g.season);
    const fox0 = predatorRisk(g, "fox"), wolf0 = predatorRisk(g, "wolf"), mice0 = catCatch(g);
    g.care!["ruru"]!.level = 80;
    if (fox0 > 0) expect(predatorRisk(g, "fox")).toBeCloseTo(fox0 * (1 - RURU_FOX_CUT), 9);
    expect(predatorRisk(g, "wolf")).toBeCloseTo(wolf0, 9);
    expect(catCatch(g)).toBeCloseTo(1 - (1 - mice0) * (1 - RURU_MICE), 9);
    const f = forecastRuru(g);
    expect(f.foxWith).toBeLessThanOrEqual(f.foxWithout);
    expect(f.text).not.toMatch(/\d+ ?%/);
  });
});

describe("the tūī (Phase 9)", () => {
  it("at full power, greeting a sheep warms its paddock-mates by TUI_SONG once a season; other paddocks and the second greeting don't", async () => {
    const { TUI_SONG, paddocks } = await import("./index.js");
    const g = farm(2, ["bushI"]);
    seasonBirds(g, g.season);
    g.care!["tui"]!.level = 80;
    const of = paddocks(g).of;
    const [a, b] = g.flock.filter((x) => of.get(x) === "paddock");
    expect(a && b).toBeTruthy();
    const before = fondnessOf(g, b!);
    greetAnimal(g, a!);
    expect(fondnessOf(g, b!)).toBe(Math.min(100, before + TUI_SONG));
    const again = fondnessOf(g, b!);
    const c = g.flock.find((x) => x !== a && of.get(x) === "paddock" && x !== b) ?? b!;
    greetAnimal(g, c);
    if (c !== b) expect(fondnessOf(g, b!)).toBe(again); // the song is once a season
  });
});

describe("the kākā (Phase 9)", () => {
  it("with some trust it tips the known item kind with the keenest meter; that kind sells for KAKA_TIP more this season only", async () => {
    const { KAKA_TIP, kakaTip, giveItem, sellItem, itemValue, patternsOf } = await import("./index.js");
    const g = farm(3, ["bushI", "bushII"]);
    g.patterns = [...new Set([...(g.patterns ?? []), "socks"])];
    seasonBirds(g, g.season);
    expect(kakaTip(g)).toBeNull(); // 15: too wary
    g.care!["kaka"]!.level = 80;
    const tip = kakaTip(g)!;
    expect(patternsOf(g)).toContain(tip);
    const a = giveItem(g, tip, 60), b = structuredClone(a);
    const tipped = itemValue(g, a);
    g.kakaTip = null;
    const plain = itemValue(g, b);
    expect(tipped).toBe(Math.round(plain * KAKA_TIP));
    g.kakaTip = { kind: tip, season: g.season - 1 }; // last season's tip: no longer
    expect(itemValue(g, a)).toBe(plain);
    g.kakaTip = { kind: tip, season: g.season };
    const coins = g.money;
    expect(sellItem(g, a.id)).toBe(tipped);
    expect(g.money - coins).toBe(tipped);
  });
});

describe("the kiwi (Phase 9)", () => {
  it("at full power forages once each spring: a free rare-gene screen on the sheep the records know least about; not with an untrained dog", async () => {
    const { kiwiForage, kiwiPick, forecastKiwi } = await import("./index.js");
    const g = farm(4, ["bushI", "bushII", "traps"]);
    seasonBirds(g, g.season);
    g.care!["kiwi"]!.level = 80;
    while (g.season % 4 !== 0) g.season++;
    const pick = kiwiPick(g)!;
    expect(pick).toBeTruthy();
    expect(forecastKiwi(g)).toMatch(new RegExp(g.sheep[pick]!.name));
    const coins = g.money;
    expect(kiwiForage(g)).toBe(pick);
    expect(g.money).toBe(coins); // free
    expect(Object.keys(g.sheep[pick]!.tested).length).toBeGreaterThanOrEqual(6);
    expect(kiwiForage(g)).toBeNull(); // once a season
    g.season += 1;
    expect(kiwiForage(g)).toBeNull(); // summer
    g.season += 3;
    buyUpgrade(g, "terrier");
    expect(kiwiForage(g)).toBeNull(); // an untrained dog: it keeps out of sight
  });
});

describe("the kea (Phase 9)", () => {
  it("tests one steel or strong item a season: wrecked (lost) or Kea-proof (+20 %); the same farm and season give the same result", async () => {
    const { KEA_PROOF, giveItem, itemValue, keaBlocked, keaCandidates, keaWreckChance, offerToKea } = await import("./index.js");
    const g = farm(5, ["paddock", "meadow", "hill", "high"]);
    seasonBirds(g, g.season);
    const it = giveItem(g, "socks", 70);
    it.type = "strong";
    expect(keaBlocked(g, it.id)).toMatch(/trust/); // 15: too wary to test
    g.care!["kea"]!.level = 80;
    expect(keaCandidates(g).map((x) => x.id)).toContain(it.id);
    expect(keaWreckChance(it)).toBeCloseTo(0.15, 9);
    expect(keaWreckChance({ q: 70, fantasy: "steel" })).toBeCloseTo(0.075, 9);
    const twin = deserialize(serialize(g));
    const plain = itemValue(g, it);
    const r = offerToKea(g, it.id);
    expect(offerToKea(twin, it.id).wrecked).toBe(r.wrecked); // deterministic
    if (r.wrecked) expect(g.items?.some((x) => x.id === it.id)).toBe(false);
    else expect(itemValue(g, it)).toBe(Math.round(plain * KEA_PROOF));
    const other = giveItem(g, "socks", 70); other.type = "strong";
    expect(keaBlocked(g, other.id)).toMatch(/this season/);
  });

  it("a wary kea sometimes pinches the cheapest small item; a trusted one never does", async () => {
    const { giveItem, keaPinch } = await import("./index.js");
    let pinched = 0, trusted = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const g = newGame(seed); enterAct(g, 5, undefined, { grant: true }); g.money = 5000;
      for (const u of ["paddock", "meadow", "hill", "high"] as const) buyUpgrade(g, u);
      seasonBirds(g, g.season);
      giveItem(g, "socks", 40); giveItem(g, "socks", 90);
      if (keaPinch(g)) pinched++;
      g.care!["kea"]!.level = 80;
      g.season += 1;
      if (keaPinch(g)) trusted++;
    }
    expect(pinched).toBeGreaterThan(0);
    expect(pinched).toBeLessThan(20);
    expect(trusted).toBe(0);
  });
});

