/**
 * Flystrike (Phase 9, DESIGN-v3 §8): blowflies in summer can strike one grown sheep, whose fleece is spoiled at the autumn shearing.
 * The pīwakawaka (fantail) catches the flies: the chance falls with its power. Announced as a risk on the fantail's card (Decide →
 * Forecast), resolved in the summer turn (Reveal). The roll uses its own stream, seeded from the farm's seed and the season, so the
 * game's main random stream (lambs, orders, the market) is drawn exactly as before.
 */
import { createRng } from "@blue-sheep/genetics";
import { FLY_CHANCE, FLY_FANTAIL_CUT } from "./config.js";
import { birdPower } from "./birds.js";
import { flockSheep, isAdult, seasonOfYear } from "./state.js";
import { chanceWords } from "./upgrades.js";
import type { GameState } from "./types.js";

/** The chance flystrike strikes this summer (from Hidden colours on, with grown sheep), with the fantail's power as it stands. */
export function flyChance(state: GameState, fantail = birdPower(state, "piwakawaka")): number {
  if (state.act < 1) return 0;
  return FLY_CHANCE * (1 - FLY_FANTAIL_CUT * fantail);
}

/** The fantail card's forecast: the risk without the fantail, and with it now. */
export function forecastFly(state: GameState): { without: number; with: number; text: string } {
  const without = flyChance(state, 0), now = flyChance(state);
  const text = now < without - 1e-9
    ? `Flystrike this summer: ${chanceWords(without)} without the fantail, ${chanceWords(now)} with it.`
    : `Flystrike this summer: ${chanceWords(without)}. The fantail would catch the flies once it trusts you.`;
  return { without, with: now, text };
}

function hash(...xs: number[]): number {
  let h = 2166136261;
  for (const x of xs) { h ^= x >>> 0; h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

/** The summer turn: maybe strike one grown sheep (its fleece is spoiled at the autumn shearing). Returns its id, or null. */
export function rollFlystrike(state: GameState, t: number): string | null {
  if (seasonOfYear(t) !== 1) return null;
  const p = flyChance(state);
  if (p <= 0) return null;
  const grown = flockSheep(state).filter((s) => isAdult(s, t));
  if (!grown.length) return null;
  const rng = createRng(hash(state.seed, t, 0x464c59)); // "FLY": its own stream
  if (rng.next() >= p) return null;
  const s = grown[rng.int(grown.length)]!;
  state.flystruck = { sheep: s.id, season: t };
  return s.id;
}

/** At the autumn shearing: the struck sheep (still on the farm) gives no fleece; the mark is cleared. */
export function flystruckAtShearing(state: GameState, t: number): string | null {
  const f = state.flystruck;
  if (!f || seasonOfYear(t) !== 2) return null;
  state.flystruck = null;
  return state.flock.includes(f.sheep) ? f.sheep : null;
}
