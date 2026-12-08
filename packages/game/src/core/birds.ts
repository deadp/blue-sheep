/**
 * Native birds (DESIGN-v3 §8, Phase 9). A bird can't be bought: it comes once its conditions hold (a chapter, a planting, a nest box,
 * trained dogs, a belled cat, a trapping line), as a plain checklist on its card. Its fondness lives in `state.care` like a dog's:
 * greeting it (+8, once a season) and kai (+15, once a season, at the bird's own cost) raise it; ignoring it lets it fade. Being
 * wild, its gentle power is off below BIRD_POWER_FROM, half there and full from BIRD_POWER_FULL. Under BIRD_LEAVE_BELOW for
 * BIRD_LEAVE_SEASONS seasons in a row, it leaves; BIRD_AWAY seasons later it comes back if its conditions still hold.
 * Deterministic: no randomness here (powers that roll do so in their own hooks, with the game's rng).
 */
import {
  BIRD_AWAY, BIRD_IDS, BIRD_LEAVE_BELOW, BIRD_LEAVE_SEASONS, BIRD_NAME, BIRD_POWER_FROM, BIRD_POWER_FULL, BIRD_START,
} from "./config.js";
import { birdHere, fondnessOf, ownedPets } from "./care.js";
import { addLog, seasonOfYear } from "./state.js";
import type { BirdId, GameState, UpgradeId } from "./types.js";

/** Owns this improvement (inline, so birds don't import upgrades.ts: events and upgrades import birds). */
const hasUpgrade = (state: GameState, id: UpgradeId): boolean => (state.upgrades ?? []).includes(id);

export { isBirdId, birdHere } from "./care.js";

const cap = (t: string) => t.replace(/^./, (c) => c.toUpperCase());
export const birdName = (id: BirdId, capital = false): string => (capital ? cap(BIRD_NAME[id]) : BIRD_NAME[id]);

export interface BirdCondition { label: string; met: boolean }

/** What a bird needs before it comes, as the card's checklist (plain words). */
export function birdConditions(state: GameState, id: BirdId): BirdCondition[] {
  const ch = (n: number): BirdCondition => ({ label: `Chapter ${n + 1} or later`, met: state.act >= n });
  const up = (u: Parameters<typeof hasUpgrade>[1], label: string): BirdCondition => ({ label, met: hasUpgrade(state, u) });
  switch (id) {
    case "piwakawaka": return [ch(1), { label: "A fleece sold from a shearing", met: state.stats.shearingsSold >= 1 }];
    case "tui": return [ch(2), up("bushI", "The bush edge planted")];
    case "kaka": return [ch(3), up("bushII", "Native fruiting trees planted")];
    case "ruru": return [ch(3), up("nestBox", "A nest box in the old macrocarpa")];
    case "kiwi": {
      const pets = ownedPets(state);
      const dogs = pets.some((p) => p !== "cat");
      return [
        ch(4), up("bushII", "Native fruiting trees planted"), up("traps", "A trapping line along the bush edge"),
        { label: dogs ? "Your dogs trained to leave kiwi alone" : "No untrained dogs", met: !dogs || hasUpgrade(state, "kiwiTraining") },
        { label: pets.includes("cat") ? "A bell collar on Mog" : "No cat without a bell", met: !pets.includes("cat") || hasUpgrade(state, "bell") },
      ];
    }
    case "kea": return [ch(5), up("high", "The high country taken up")];
  }
}

export const birdConditionsMet = (state: GameState, id: BirdId): boolean => birdConditions(state, id).every((c) => c.met);

/** How strong a fondness makes a bird's power: 0 below BIRD_POWER_FROM, 0.5 there, rising to 1 at BIRD_POWER_FULL. */
export function powerCurve(level: number): number {
  if (level < BIRD_POWER_FROM) return 0;
  return 0.5 + 0.5 * Math.min(1, (level - BIRD_POWER_FROM) / (BIRD_POWER_FULL - BIRD_POWER_FROM));
}

/**
 * A bird's power now (0 to 1): 0 when it isn't here; the fantail rests in winter; the kiwi stays hidden in a season when an
 * untrained dog is on the farm (a dog bought after it came).
 */
export function birdPower(state: GameState, id: BirdId): number {
  if (!birdHere(state, id)) return 0;
  if (id === "piwakawaka" && seasonOfYear(state.season) === 3) return 0;
  if (id === "kiwi" && ownedPets(state).some((p) => p !== "cat") && !hasUpgrade(state, "kiwiTraining")) return 0;
  return powerCurve(fondnessOf(state, id));
}

/** The birds on the farm now, in BIRD_IDS order. */
export function birdsHere(state: GameState): BirdId[] {
  return BIRD_IDS.filter((id) => birdHere(state, id));
}

/** Seasons until a neglected bird leaves (null while it is content). */
export function birdLeavesIn(state: GameState, id: BirdId): number | null {
  const b = state.birds?.[id];
  if (!b?.here || fondnessOf(state, id) >= BIRD_LEAVE_BELOW) return null;
  return Math.max(1, BIRD_LEAVE_SEASONS - b.low);
}

/**
 * End of a season (after fondness has faded): birds whose conditions hold arrive (or come back BIRD_AWAY seasons after leaving);
 * a bird under BIRD_LEAVE_BELOW for BIRD_LEAVE_SEASONS seasons leaves. Returns what happened, for the report.
 */
export function seasonBirds(state: GameState, season: number): NonNullable<import("./types.js").SeasonReport["birdNews"]> {
  const news: NonNullable<import("./types.js").SeasonReport["birdNews"]> = [];
  for (const id of BIRD_IDS) {
    const b = state.birds?.[id];
    if (!b?.here) {
      if (!birdConditionsMet(state, id) || (b?.left !== undefined && season - b.left < BIRD_AWAY)) continue;
      const back = b?.left !== undefined;
      (state.birds ??= {})[id] = { here: true, low: 0 };
      const care = (state.care ??= {});
      const r = care[id];
      if (r) r.level = Math.max(r.level, BIRD_START); else care[id] = { level: BIRD_START, greeted: -1, treated: -1, cared: season };
      const text = back ? `${birdName(id, true)} is back on the farm. Say hello so it stays.` : `${birdName(id, true)} has come to the farm.`;
      news.push({ id, kind: back ? "back" : "arrived", text });
      addLog(state, text);
      continue;
    }
    b.low = fondnessOf(state, id) < BIRD_LEAVE_BELOW ? b.low + 1 : 0;
    if (b.low >= BIRD_LEAVE_SEASONS) {
      state.birds![id] = { here: false, low: 0, left: season };
      const text = `${birdName(id, true)} has left: it was ignored too long. It may come back if you look after the farm.`;
      news.push({ id, kind: "left", text });
      addLog(state, text);
    }
  }
  return news;
}
