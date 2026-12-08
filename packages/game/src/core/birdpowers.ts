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
import { itemName, itemValue, itemsOf, patternsOf, recipeOf } from "./craft.js";
import { createRng } from "@blue-sheep/genetics";
import { fondnessOf } from "./care.js";
import { addLog } from "./state.js";
import { BIRD_POWER_FROM, KEA_PINCH } from "./config.js";
import { demandLevel, demandTarget, itemKey } from "./demand.js";
import { TUI_SONG } from "./config.js";
import { numberWord } from "./words.js";
import { RARE_LOCI } from "./rare.js";
import { rareCarrierChance } from "./knowledge.js";
import { forecastScreen, screenOpen, vetScreen, wasScreened } from "./vet.js";
import { flockSheep, seasonOfYear, yearOf } from "./state.js";
import type { BirdId, GameState, Item } from "./types.js";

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

/** Does the kiwi forage this year (a spring turn): every year at full power, every other year at half. */
function kiwiForagesIn(state: GameState, season: number): boolean {
  const p = birdPower(state, "kiwi");
  return p > 0 && seasonOfYear(season) === 0 && (p >= 1 || yearOf(season) % 2 === 0) && state.birds?.kiwi?.foraged !== season;
}

/** The sheep the kiwi would turn over: the flock sheep whose rare genes the records leave most open (not yet screened). */
export function kiwiPick(state: GameState): string | null {
  let best: { id: string; h: number } | null = null;
  for (const s of flockSheep(state)) {
    if (wasScreened(s)) continue;
    const h = forecastScreen(state, s.id).entropyBits;
    if (h > 0 && (!best || h > best.h)) best = { id: s.id, h };
  }
  return best?.id ?? null;
}

/** The chance (from the farm's records, never a genome) that a sheep carries at least one rare wool gene. */
export function carrierChance(state: GameState, id: string): number {
  return 1 - RARE_LOCI.reduce((miss, l) => miss * (1 - rareCarrierChance(state, id, l)), 1);
}

/** The spring turn: the kiwi forages and screens one sheep for free (Phase 9). Returns the sheep, or null. */
export function kiwiForage(state: GameState): string | null {
  if (!kiwiForagesIn(state, state.season) || !screenOpen(state)) return null;
  const id = kiwiPick(state);
  if (!id) return null;
  vetScreen(state, id, { free: true });
  state.birds!.kiwi!.foraged = state.season;
  return id;
}

/** The kiwi's forecast: who it would turn over and the odds it finds a carrier there. */
export function forecastKiwi(state: GameState): string {
  const p = birdPower(state, "kiwi");
  if (p <= 0) return "Once it trusts you (and no untrained dog is about), the kiwi will turn up a rare gene now and then.";
  const id = kiwiPick(state);
  if (!id) return "Every sheep on the farm has been screened: the kiwi has nothing left to find.";
  const when = p >= 1 ? "this spring" : "every other spring";
  return `The kiwi forages ${when}: it would turn over ${state.sheep[id]!.name}, ${chanceWords(carrierChance(state, id))} to carry a rare wool gene.`;
}

// ---- The kea (Phase 9): offer it a steel or strong item; if it can't wreck it, the item is Kea-proof ----------------------------

/** Items the kea will test: steel, or strong wool; not already Kea-proof. */
export function keaCandidates(state: GameState): Item[] {
  return itemsOf(state).filter((it) => !it.keaProof && (it.fantasy === "steel" || it.type === "strong"));
}

/** The chance the kea wrecks an item: worse made, likelier (half for steel), from 2 % to 50 %. */
export function keaWreckChance(it: Pick<Item, "q" | "fantasy">): number {
  const p = Math.max(0.02, Math.min(0.5, (100 - it.q) / 200));
  return it.fantasy === "steel" ? p / 2 : p;
}

/** Why the kea can't test an item now (null when it can). */
export function keaBlocked(state: GameState, id: number): string | null {
  if (!birdHere(state, "kea")) return "The kea isn't on the farm.";
  if (birdPower(state, "kea") <= 0) return "The kea doesn't trust you enough to take an item yet.";
  if (state.birds?.kea?.tested === state.season) return "The kea has tested something this season already.";
  if (!keaCandidates(state).some((x) => x.id === id)) return "The kea only tests steel or strong-wool items it hasn't tested.";
  return null;
}

function hash(...xs: number[]): number {
  let h = 2166136261;
  for (const x of xs) { h ^= x >>> 0; h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

/** Offer an item to the kea (Decide → Forecast → Commit → Reveal): it is wrecked (lost), or survives as Kea-proof. Own stream. */
export function offerToKea(state: GameState, id: number): { item: Item; wrecked: boolean; chance: number; text: string } {
  const why = keaBlocked(state, id);
  if (why) throw new Error(why);
  const it = itemsOf(state).find((x) => x.id === id)!;
  const chance = keaWreckChance(it);
  const wrecked = createRng(hash(state.seed, state.season, id, 0x4b4541)).next() < chance; // "KEA"
  state.birds!.kea!.tested = state.season;
  const name = itemName(it.kind).toLowerCase();
  let text: string;
  if (wrecked) {
    state.items = itemsOf(state).filter((x) => x.id !== id);
    if (state.fair.item === id) state.fair.item = null;
    text = `The kea pulled your ${name} to bits. It looked very pleased with itself.`;
  } else {
    it.keaProof = true;
    text = `The kea worried at your ${name} all afternoon and gave up: it's Kea-proof now, and sells for more.`;
  }
  addLog(state, text);
  return { item: it, wrecked, chance, text };
}

/** The season turn: a wary kea (under BIRD_POWER_FROM fondness) may pinch the cheapest small item (own stream). Returns it, or null. */
export function keaPinch(state: GameState): Item | null {
  if (!birdHere(state, "kea") || fondnessOf(state, "kea") >= BIRD_POWER_FROM) return null;
  const items = itemsOf(state).filter((x) => !x.keaProof && x.id !== state.fair.item);
  if (!items.length || createRng(hash(state.seed, state.season, 0x50494e)).next() >= KEA_PINCH) return null; // "PIN"
  const it = items.reduce((a, b) => (itemValue(state, b) < itemValue(state, a) ? b : a));
  state.items = itemsOf(state).filter((x) => x.id !== it.id);
  addLog(state, `The kea made off with your ${itemName(it.kind).toLowerCase()}. A hello now and then might settle it.`);
  return it;
}

/** The kea's forecast: what it would make of each item on offer. */
export function forecastKea(state: GameState): string {
  if (birdPower(state, "kea") <= 0) return `It doesn't trust you yet${fondnessOf(state, "kea") < BIRD_POWER_FROM ? ", and a wary kea pinches small things now and then" : ""}.`;
  const c = keaCandidates(state);
  if (!c.length) return "Make something in steel or strong wool and the kea will test it.";
  return c.slice(0, 3).map((it) => `Your ${itemName(it.kind).toLowerCase()}: ${chanceWords(keaWreckChance(it))} to be wrecked.`).join(" ");
}

/** The card's forecast line for a bird on the farm ("" when it has none yet). */
export function birdForecastText(state: GameState, id: BirdId): string {
  if (!birdHere(state, id)) return "";
  switch (id) {
    case "piwakawaka": return forecastFly(state).text;
    case "ruru": return forecastRuru(state).text;
    case "tui": return forecastTui(state);
    case "kaka": return forecastKaka(state);
    case "kiwi": return forecastKiwi(state);
    case "kea": return forecastKea(state);
    default: return "";
  }
}
