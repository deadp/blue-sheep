/**
 * Which paddock each sheep grazes (the world draws them there; the tūī's song reaches a greeted sheep's paddock-mates). Ill sheep and,
 * in winter, lambs are in the barn; the rest fill the home paddock, then the creek flats, the far bank, the terraces and the high
 * country, each only once it is open (DESIGN-v3 §9, Phase 8). Pure and deterministic: flock order decides.
 */
import { FARBANK_ROOM, FLATS_ROOM, HILL_ROOM, PADDOCK_ROOM } from "./config.js";
import { isAdult, seasonOfYear } from "./state.js";
import type { GameState } from "./types.js";

export type PaddockId = "paddock" | "paddock2" | "meadow" | "hill" | "high" | "barn";

const has = (s: GameState, id: string) => (s.upgrades ?? []).includes(id as never);

/** The creek flats are open with the bigger flock (cap 16, chapter index 3 on) or once the far paddock's fence is mended. */
export function flatsOpen(state: GameState): boolean {
  return state.flockCap >= 16 || state.act >= 3 || has(state, "paddock");
}

/** The next land zone for a sheep, given how many are already in each (counters advance). */
export function landZoneFor(state: GameState, n: { paddock: number; flats: number; farbank: number; hill: number }): PaddockId {
  if (!flatsOpen(state) || n.paddock < PADDOCK_ROOM) { n.paddock++; return "paddock"; }
  if (!has(state, "meadow") || n.flats < FLATS_ROOM) { n.flats++; return "paddock2"; }
  if (!has(state, "hill") || n.farbank < FARBANK_ROOM) { n.farbank++; return "meadow"; }
  if (!has(state, "high") || n.hill < HILL_ROOM) { n.hill++; return "hill"; }
  return "high";
}

/** Every flock sheep's paddock this season, and the counters (the controller places stand-ins after them). */
export function paddocks(state: GameState): { of: Map<string, PaddockId>; n: { paddock: number; flats: number; farbank: number; hill: number } } {
  const winter = seasonOfYear(state.season) === 3;
  const n = { paddock: 0, flats: 0, farbank: 0, hill: 0 };
  const of = new Map<string, PaddockId>();
  for (const id of state.flock) {
    const x = state.sheep[id];
    if (!x) continue;
    of.set(id, x.ill || (winter && !isAdult(x, state.season)) ? "barn" : landZoneFor(state, n));
  }
  return { of, n };
}

/** The sheep sharing a paddock with this one (not the barn), in flock order. */
export function paddockMates(state: GameState, id: string): string[] {
  const { of } = paddocks(state);
  const z = of.get(id);
  if (!z || z === "barn") return [];
  return state.flock.filter((x) => x !== id && of.get(x) === z);
}
