/**
 * What each native bird's gift is worth now, as the card's forecast (Decide → Forecast): plain words from the farm's own odds,
 * never a genome. Kept apart from core/birds.ts so the hooks (events, mice, fly, craft, vet) can import birds without a cycle.
 */
import { birdHere, birdPower } from "./birds.js";
import { forecastFly } from "./fly.js";
import { catCatch, hasCat } from "./mice.js";
import { predatorRisk } from "./events.js";
import { chanceWords } from "./upgrades.js";
import { paddocks } from "./paddocks.js";
import { itemName, patternsOf, recipeOf } from "./craft.js";
import { demandLevel, demandTarget, itemKey } from "./demand.js";
import { TUI_SONG } from "./config.js";
import { numberWord } from "./words.js";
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

/** The tūī's forecast: how many sheep its song would reach from the home paddock, and by how much. */
export function forecastTui(state: GameState): string {
  const p = birdPower(state, "tui");
  const home = [...paddocks(state).of.values()].filter((z) => z === "paddock").length;
  if (state.birds?.tui?.sung === state.season) return "The tūī has sung over a paddock this season.";
  if (p <= 0) return `Once it trusts you, greeting a sheep would warm its paddock-mates too (${home - 1 > 0 ? `${numberWord(home - 1)} in the home paddock` : "none in the home paddock yet"}).`;
  const gain = Math.round(TUI_SONG * p);
  return `Greet a sheep this season and the tūī's song warms each of its paddock-mates a little (${gain === 1 ? "a touch" : `${numberWord(gain)} points`} each; ${numberWord(Math.max(0, home - 1))} in the home paddock).`;
}

/**
 * The kākā's tip for the season that begins (the season turn calls it after the meters refill): of the item kinds the farm knows,
 * the one whose meter stands highest; that kind sells for KAKA_TIP more all season. Needs the kākā at some power.
 */
export function kakaTip(state: GameState): string | null {
  if (birdPower(state, "kaka") <= 0) { state.kakaTip = null; return null; }
  const kinds = patternsOf(state).filter((k) => recipeOf(k));
  if (!kinds.length) { state.kakaTip = null; return null; }
  const best = [...kinds].sort((a, b) => demandLevel(state, itemKey(b)) - demandLevel(state, itemKey(a)) || a.localeCompare(b))[0]!;
  state.kakaTip = { kind: best, season: state.season };
  return best;
}

/** The kākā's forecast: next season's meters, with a band that narrows as it trusts you, and this season's tip. */
export function forecastKaka(state: GameState): string {
  const p = birdPower(state, "kaka");
  const tip = state.kakaTip?.season === state.season ? state.kakaTip.kind : null;
  if (p <= 0) return "Once it trusts you, the kākā will bring news from the village: which item sells best next season.";
  const next = state.season + 1, band = 0.3 * (1 - p);
  const kinds = patternsOf(state).filter((k) => recipeOf(k));
  const rows = kinds.map((k) => ({ k, d: demandTarget(itemKey(k), next) })).sort((a, b) => b.d - a.d).slice(0, 2);
  const keen = rows.length ? ` Next season the village wants ${rows.map((r) => itemName(r.k).toLowerCase()).join(" and ")} most${band > 0.05 ? " (as far as it can tell)" : ""}.` : "";
  return `${tip ? `Its tip this season: ${itemName(tip).toLowerCase()} sells for a little more.` : "No tip this season."}${keen}`;
}

/** The card's forecast line for a bird on the farm ("" when it has none yet). */
export function birdForecastText(state: GameState, id: BirdId): string {
  if (!birdHere(state, id)) return "";
  switch (id) {
    case "piwakawaka": return forecastFly(state).text;
    case "ruru": return forecastRuru(state).text;
    case "tui": return forecastTui(state);
    case "kaka": return forecastKaka(state);
    default: return "";
  }
}
