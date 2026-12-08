/**
 * What each native bird's gift is worth now, as the card's forecast (Decide → Forecast): plain words from the farm's own odds,
 * never a genome. Kept apart from core/birds.ts so the hooks (events, mice, fly, craft, vet) can import birds without a cycle.
 */
import { birdHere, birdPower } from "./birds.js";
import { forecastFly } from "./fly.js";
import { catCatch, hasCat } from "./mice.js";
import { predatorRisk } from "./events.js";
import { chanceWords } from "./upgrades.js";
import type { BirdId, GameState } from "./types.js";

/** The ruru's forecast: a fox's odds and the mice caught, without the owl and with it as it stands. */
export function forecastRuru(state: GameState): { foxWithout: number; foxWith: number; miceWithout: number; miceWith: number; text: string } {
  const p = birdPower(state, "ruru");
  const foxWithout = predatorRisk(state, "fox", undefined, 0), foxWith = predatorRisk(state, "fox", undefined, p);
  const cat = hasCat(state);
  const miceWithout = catCatch(state, cat, 0), miceWith = catCatch(state, cat, p);
  const fox = foxWithout <= 0.001 ? "Foxes can't get the lambs as things stand." : p > 0
    ? `If a fox comes, it gets a lamb ${chanceWords(foxWithout)} without the ruru, ${chanceWords(foxWith)} with it.`
    : `If a fox comes, it gets a lamb ${chanceWords(foxWithout)}; the ruru would scare some off once it trusts you.`;
  const mice = p > 0 ? ` It catches mice too: ${chanceWords(1 - miceWith)} of a mouse season's damage gets through, instead of ${chanceWords(1 - miceWithout)}.` : "";
  return { foxWithout, foxWith, miceWithout, miceWith, text: fox + mice };
}

/** The card's forecast line for a bird on the farm ("" when it has none yet). */
export function birdForecastText(state: GameState, id: BirdId): string {
  if (!birdHere(state, id)) return "";
  switch (id) {
    case "piwakawaka": return forecastFly(state).text;
    case "ruru": return forecastRuru(state).text;
    default: return "";
  }
}
