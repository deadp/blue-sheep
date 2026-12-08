/**
 * The A&P show (DESIGN-v3 §10.3): it replaced the village fair. Every autumn, once the show concept has arrived (the `fair`
 * unlock: internal names keep "fair" so saves, the pacing calendar and the world's `fairground` hotspot stay as they were),
 * there are two classes: one sheep class and one craft class.
 *
 * - Sheep classes rotate by year over the ones the farm can enter: Best coloured sheep (a named colour family), Finest fleece,
 *   Best longwool (staple and lustre), Best of breed (a named breed, purebred 75 % or more) and Rare wool (from chapter index
 *   RARE_CLASS_ACT, "Fresh blood and rare wool").
 * - Craft classes rotate by year over socks, felt, lopapeysa and rug. The class must be within reach: the first class in the
 *   rotation, starting at this year's, for which the farm knows a pattern or holds a finished item (socks are the woolshed's
 *   first pattern, so once the woolshed is open there always is one). With the woolshed shut the year's own class stands
 *   (nobody can enter it).
 * - The classes are chosen when the show's date is set (after the last show, or when the show first arrives) and stay put for
 *   the year, so the player can plan for them.
 * - Judging: the fair's field strength curve (FAIR_FIELD_*) and judge roll (FAIR_JUDGE_SD); prizes FAIR_PRIZES per class. A
 *   winning sheep gets a rosette; an item placed 1st to 3rd gets a ribbon and sells for RIBBON_PRICE more. The forecast (your
 *   entry against the expected field) is shown before the commit and kept on the result as `seen` for the reveal.
 * - Scores use only what the judge can see (phenotype, the breed mix on record, an item's quality), never a genome.
 */
import { BREEDS, BREED_IDS, HUE_FAMILIES, type BreedId, type Rng } from "@blue-sheep/genetics";
import {
  DEMAND_MAX, FAIR_FIELD_BASE, FAIR_FIELD_GROWTH, FAIR_FIELD_MAX, FAIR_FIELD_SD, FAIR_JUDGE_SD, FAIR_LABEL, FAIR_PRIZES, FAIR_RIVALS,
  FINE_REF, PAUA_SHOW_Q, RARE_CLASS_ACT, SHOW_DEMAND_BUMP, SHOW_Q_SCALE, SHOW_Q_ZERO,
} from "./config.js";
import { colourShowScore, woolInSeason } from "./colour.js";
import { breedFractions } from "./breeds.js";
import { craftOn, itemName, itemsOf, patternsOf } from "./craft.js";
import { demandLevel, itemKey } from "./demand.js";
import { RIVAL_SHEEP, VILLAGERS } from "./names.js";
import { rareWoolsOf } from "./rare.js";
import { addLog, flockSheep, isAdult, nextFairSeason, yearOf } from "./state.js";
import { fractionWords } from "./words.js";
import type { CraftClassId, FairCategory, FairResult, FairRival, GameState, Item, SheepClassId, ShowClass, ShowSeen, Sheep } from "./types.js";

export const SHEEP_CLASSES: SheepClassId[] = ["colour", "fine", "longwool", "breed", "rare"];
export const CRAFT_CLASSES: CraftClassId[] = ["socks", "felt", "lopapeysa", "rug"];
/** The items each craft class takes. */
export const CRAFT_CLASS_ITEMS: Record<CraftClassId, string[]> = {
  socks: ["socks", "gumbootSocks", "cloudSocks"], felt: ["dryerBalls", "teaCosy", "slippers"], lopapeysa: ["lopapeysa"], rug: ["rug"],
};
/** Breed class: the share of one breed a sheep needs (on the farm's records). */
export const PUREBRED = 0.75;

// ---- Dates and classes --------------------------------------------------------------------------------------------

/** First autumn at or after `season`. */
export const nextShowSeason = nextFairSeason;

const isHue = (f: string) => (HUE_FAMILIES as string[]).includes(f);

/** The colour families the flock shows in `season` (hue colours only; pōhutukawa is red only in summer), in rainbow order. */
function flockFamilies(state: GameState, season: number): string[] {
  const have = new Set(flockSheep(state).map((s) => woolInSeason(s, season)).filter((w) => isHue(w.family)).map((w) => w.family));
  return HUE_FAMILIES.filter((f) => have.has(f));
}

/** The breed with the most purebred (75 %+) sheep in the flock, or null when there are none (ties: breed table order). */
function flockBreed(state: GameState): BreedId | null {
  const n = new Map<BreedId, number>();
  for (const s of flockSheep(state)) {
    const f = breedFractions(state, s.id);
    for (const b of BREED_IDS) if ((f[b] ?? 0) >= PUREBRED) n.set(b, (n.get(b) ?? 0) + 1);
  }
  let best: BreedId | null = null;
  for (const b of BREED_IDS) if ((n.get(b) ?? 0) > (best ? n.get(best)! : 0)) best = b;
  return best;
}

/** Can the farm enter this craft class: a pattern for it known, or an item of it in the shed. */
export function craftClassReachable(state: GameState, id: CraftClassId): boolean {
  if (!craftOn(state)) return false;
  const kinds = CRAFT_CLASS_ITEMS[id];
  return kinds.some((k) => patternsOf(state).includes(k)) || itemsOf(state).some((i) => kinds.includes(i.kind));
}

/**
 * The two classes of the show in `season` (an autumn), as the farm stands now. Deterministic: sheep class = the classes the farm
 * can take part in (colour always, naming a family the flock shows if any, else the year's family; fine and longwool always;
 * breed when a breed has purebred sheep in the flock; rare from chapter index RARE_CLASS_ACT) indexed by the year. Craft class = the first
 * reachable class going round the rotation from the year's own (or the year's own when none is).
 */
export function showClassesFor(state: GameState, season: number): ShowClass[] {
  const y = yearOf(season);
  const sheepOpts: ShowClass[] = [];
  const fams = flockFamilies(state, season);
  sheepOpts.push({ kind: "sheep", id: "colour", family: fams.length ? fams[y % fams.length]! : HUE_FAMILIES[y % HUE_FAMILIES.length]! });
  sheepOpts.push({ kind: "sheep", id: "fine" }, { kind: "sheep", id: "longwool" });
  const breed = flockBreed(state);
  if (breed) sheepOpts.push({ kind: "sheep", id: "breed", breed });
  if (state.act >= RARE_CLASS_ACT) sheepOpts.push({ kind: "sheep", id: "rare" });
  const sheep = sheepOpts[y % sheepOpts.length]!;
  let craft: CraftClassId = CRAFT_CLASSES[y % CRAFT_CLASSES.length]!;
  for (let k = 0; k < CRAFT_CLASSES.length; k++) {
    const c = CRAFT_CLASSES[(y + k) % CRAFT_CLASSES.length]!;
    if (craftClassReachable(state, c)) { craft = c; break; }
  }
  return [sheep, { kind: "craft", id: craft }];
}

/** Set the next show's date (the first autumn at or after `from`) and its classes; entries are cleared. */
export function scheduleShow(state: GameState, from: number): void {
  const next = nextShowSeason(from);
  state.fair = { nextSeason: next, classes: showClassesFor(state, next), entry: null, item: null, golden: null, history: state.fair?.history ?? [] };
}

/** This year's classes. Pure: an older save without them gets them worked out from the farm as it stands (the season turn then stores them). */
export function showClasses(state: GameState): ShowClass[] {
  const c = state.fair.classes;
  return c && c.length >= 2 ? c : showClassesFor(state, state.fair.nextSeason);
}
export const sheepClass = (state: GameState): ShowClass => showClasses(state)[0]!;
export const craftClass = (state: GameState): ShowClass => showClasses(state)[1]!;

const FAMILY_WORD: Record<string, string> = { red: "red", orange: "orange", yellow: "yellow", green: "green", blue: "blue", purple: "purple" };

/** The class in words: "Best coloured sheep: red", "Finest fleece", "Best of breed: Romney", "Best socks". */
export function classLabel(c: ShowClass): string {
  switch (c.id) {
    case "colour": return `Best coloured sheep: ${FAMILY_WORD[c.family ?? ""] ?? c.family}`;
    case "fine": return "Finest fleece";
    case "longwool": return "Best longwool";
    case "breed": return `Best of breed: ${BREEDS[c.breed ?? "farm"].name}`;
    case "rare": return "Rare wool";
    case "socks": return "Best socks";
    case "felt": return "Best felt";
    case "lopapeysa": return "Best lopapeysa";
    case "rug": return "Best rug";
  }
}

/** The class's label inside a sentence: only the first letter lowered, so breed names keep their capital ("best of breed: Romney"). */
export function classInSentence(c: ShowClass): string {
  const l = classLabel(c);
  return l.charAt(0).toLowerCase() + l.slice(1);
}

/** What the judges look for, in one plain line. */
export function classBlurb(c: ShowClass): string {
  switch (c.id) {
    case "colour": return `The strongest ${FAMILY_WORD[c.family ?? ""] ?? c.family} wins.`;
    case "fine": return "The softest, finest wool wins.";
    case "longwool": return "Long locks with a shine win.";
    case "breed": return `A true ${BREEDS[c.breed ?? "farm"].name} in good condition wins.`;
    case "rare": return "A rare wool, the rarer the better.";
    case "socks": return "Socks of any kind, judged on the knitting.";
    case "felt": return "Dryer balls, tea cosies or slippers, judged on the felting.";
    case "lopapeysa": return "The yoke jersey, judged on the knitting.";
    case "rug": return "A woven rug, judged on the weaving.";
  }
}

/** Old rosettes (the fair's category ids) and new ones (class labels), in words. */
export function rosetteLabel(r: string): string {
  return FAIR_LABEL[r as FairCategory] ?? r;
}
/** A result's class in words (older results have only the fair's category). */
export function resultLabel(r: FairResult): string {
  return r.label ?? (r.cls ? classLabel(r.cls) : FAIR_LABEL[r.category ?? "fine"]);
}

// ---- Scores -------------------------------------------------------------------------------------------------------

const PAUA_BONUS = PAUA_SHOW_Q / SHOW_Q_SCALE;

/**
 * A sheep's score in a sheep class on the show's common scale (roughly: a Farm founder 0, one founder spread = 1), or null when
 * it can't be entered in that class. Uses only what the judge can see. A pāua sheep gets pāua's show bonus in every class.
 */
export function showSheepScore(state: GameState, s: Sheep, c: ShowClass, season = state.fair.nextSeason): number | null {
  const ph = s.phenotype;
  const rare = rareWoolsOf(s);
  const bonus = rare.includes("paua") ? PAUA_BONUS : 0;
  switch (c.id) {
    case "colour": {
      const w = woolInSeason(s, season);
      if (w.family !== c.family) return null;
      return colourShowScore(w) + bonus;
    }
    case "fine": return (FINE_REF - Number(ph["fineness"])) / 2.5 + bonus;
    case "longwool": return ((Number(ph["staple"] ?? 90) - 90) / 30 + (Number(ph["lustre"] ?? 4) - 4) / 1.5) / 2 + bonus;
    case "breed": {
      const b = c.breed ?? "farm", share = breedFractions(state, s.id)[b] ?? 0;
      if (share < PUREBRED) return null;
      const t = BREEDS[b].targets;
      return 0.6 + 2.4 * (share - PUREBRED) + 0.4 * (Number(ph["fleeceWeight"]) - t.fleeceWeight) / 0.8 + 0.4 * (Number(ph["size"]) - t.size) / 7 + bonus;
    }
    case "rare": {
      if (!rare.length) return null;
      return 1.4 + 0.6 * (rare.length - 1) + 0.25 * colourShowScore(woolInSeason(s, season)) + bonus;
    }
    default: return null;
  }
}

/** An item's quality as the craft judge sees it: its Q, plus pāua's shimmer. */
export function showItemQ(it: Item): number {
  return it.q + (it.fantasy === "paua" ? PAUA_SHOW_Q : 0);
}

/** An item's score in a craft class, or null when it doesn't belong there. */
export function showItemScore(it: Item, c: ShowClass): number | null {
  if (c.kind !== "craft" || !CRAFT_CLASS_ITEMS[c.id as CraftClassId].includes(it.kind)) return null;
  return (showItemQ(it) - SHOW_Q_ZERO) / SHOW_Q_SCALE;
}

/** Expected quality of the rival field in a given season's show. */
export function fieldMean(season: number): number {
  return Math.min(FAIR_FIELD_MAX, FAIR_FIELD_BASE + FAIR_FIELD_GROWTH * yearOf(season));
}

// Standard normal helpers (deterministic numeric integration; no randomness).
function erf(x: number): number {
  const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}
function Phi(z: number): number { return 0.5 * (1 + erf(z / Math.SQRT2)); }

/** P(1st) and P(top 3) for an entry of known score against the expected field. */
export function fairOdds(score: number, season: number): { pWin: number; pPlace: number } {
  const mu = fieldMean(season);
  const sr = Math.sqrt(FAIR_FIELD_SD ** 2 + FAIR_JUDGE_SD ** 2);
  const K = FAIR_RIVALS;
  const steps = 240, lo = score - 6 * FAIR_JUDGE_SD, hi = score + 6 * FAIR_JUDGE_SD, dx = (hi - lo) / steps;
  let pWin = 0, pPlace = 0, mass = 0;
  for (let i = 0; i <= steps; i++) {
    const x = lo + i * dx;
    const w = Math.exp(-0.5 * ((x - score) / FAIR_JUDGE_SD) ** 2) * (i === 0 || i === steps ? 0.5 : 1);
    const F = Phi((x - mu) / sr);
    // Top 3 = at most two rivals beat you.
    const q = 1 - F;
    const top3 = F ** K + K * q * F ** (K - 1) + (K * (K - 1) / 2) * q * q * F ** (K - 2);
    pWin += w * F ** K; pPlace += w * top3; mass += w;
  }
  return { pWin: pWin / mass, pPlace: pPlace / mass };
}

export function fairText(pWin: number, pPlace: number): string {
  if (pWin >= 0.6) return `A real contender, ${fractionWords(pWin)} to take first.`;
  if (pWin >= 0.3) return "A fair shot at first place, and likely to be placed.";
  if (pPlace >= 0.5) return "Probably placed, though first would take some luck.";
  if (pPlace >= 0.2) return "A long shot for a ribbon, but it's a nice day out.";
  return "The field looks too strong this year.";
}

export interface ShowForecast extends ShowSeen { score: number }

function forecastScore(state: GameState, score: number): ShowForecast {
  const { pWin, pPlace } = fairOdds(score, state.fair.nextSeason);
  return { pWin, pPlace, text: fairText(pWin, pPlace), score };
}

/** The forecast for a sheep in this year's sheep class (throws when it can't be entered). */
export function forecastShowSheep(state: GameState, sheepId: string): ShowForecast {
  const s = state.sheep[sheepId];
  if (!s) throw new Error("I can't find that sheep.");
  const score = showSheepScore(state, s, sheepClass(state));
  if (score === null) throw new Error(`${s.name} can't be entered in ${classInSentence(sheepClass(state))}.`);
  return forecastScore(state, score);
}
/** The village fair's name for it (the probe hook and the sim farmer still call it this). */
export const forecastFair = forecastShowSheep;

/** The forecast for an item in this year's craft class (throws when it doesn't belong there). */
export function forecastShowItem(state: GameState, itemId: number): ShowForecast {
  const it = itemsOf(state).find((x) => x.id === itemId);
  if (!it) throw new Error("That item isn't in the shed.");
  const score = showItemScore(it, craftClass(state));
  if (score === null) throw new Error(`${itemName(it.kind)} can't go in ${classInSentence(craftClass(state))}.`);
  return forecastScore(state, score);
}

/** Sheep that can go in this year's sheep class (grown up by show day and eligible), best first. */
export function showSheepEntrants(state: GameState): { sheep: Sheep; f: ShowForecast }[] {
  const out: { sheep: Sheep; f: ShowForecast }[] = [];
  for (const s of flockSheep(state)) {
    if (!isAdult(s, state.fair.nextSeason)) continue;
    const sc = showSheepScore(state, s, sheepClass(state));
    if (sc !== null) out.push({ sheep: s, f: forecastScore(state, sc) });
  }
  return out.sort((a, b) => b.f.score - a.f.score || Number(a.sheep.id.slice(1)) - Number(b.sheep.id.slice(1)));
}

/** Finished items that can go in this year's craft class, best first. */
export function showItemEntrants(state: GameState): { item: Item; f: ShowForecast }[] {
  const out: { item: Item; f: ShowForecast }[] = [];
  for (const it of itemsOf(state)) {
    const sc = showItemScore(it, craftClass(state));
    if (sc !== null) out.push({ item: it, f: forecastScore(state, sc) });
  }
  return out.sort((a, b) => b.f.score - a.f.score || a.item.id - b.item.id);
}

// ---- Entering -------------------------------------------------------------------------------------------------------

function open(state: GameState): void {
  if (!state.unlocks.includes("fair")) throw new Error("The A&P show isn't open to you yet.");
}

/** Choose (or clear, with null) the sheep going in this year's sheep class. */
export function enterFair(state: GameState, sheepId: string | null): void {
  open(state);
  if (sheepId === null) { state.fair.entry = null; return; }
  const s = state.sheep[sheepId];
  if (!s || !state.flock.includes(sheepId)) throw new Error("Only sheep from your flock can be shown.");
  if (!isAdult(s, state.fair.nextSeason)) throw new Error(`${s.name} will be too young for the show.`);
  const c = sheepClass(state);
  if (showSheepScore(state, s, c) === null) throw new Error(`${s.name} can't be entered in ${classInSentence(c)}.`);
  state.fair.entry = sheepId;
  addLog(state, `${s.name} is entered for ${classInSentence(c)} at the A&P show.`);
}
export const enterShowSheep = enterFair;

/** Choose (or clear, with null) the finished item going in this year's craft class. It stays in the shed until sold. */
export function enterShowItem(state: GameState, itemId: number | null): void {
  open(state);
  if (itemId === null) { state.fair.item = null; return; }
  const it = itemsOf(state).find((x) => x.id === itemId);
  if (!it) throw new Error("That item isn't in the shed.");
  const c = craftClass(state);
  if (showItemScore(it, c) === null) throw new Error(`${itemName(it.kind)} can't go in ${classInSentence(c)}.`);
  state.fair.item = itemId;
  addLog(state, `Your ${itemName(it.kind).toLowerCase()} is entered for ${classInSentence(c)} at the A&P show.`);
}

// ---- Judging ----------------------------------------------------------------------------------------------------------

const ORDINAL = ["first", "second", "third"];

function judgeClass(state: GameState, rng: Rng, c: ShowClass, owners: string[], names: string[]): FairResult {
  const season = state.season, label = classLabel(c), lower = classInSentence(c);
  const mu = fieldMean(season);
  const field: FairRival[] = [];
  for (let i = 0; i < FAIR_RIVALS; i++) {
    const owner = owners.splice(rng.int(owners.length), 1)[0]!;
    const name = c.kind === "craft" ? `${itemName(CRAFT_CLASS_ITEMS[c.id as CraftClassId][0]!).toLowerCase()}` : names.splice(rng.int(names.length), 1)[0]!;
    field.push({ name, owner, score: mu + rng.normal() * FAIR_FIELD_SD + rng.normal() * FAIR_JUDGE_SD });
  }
  // The entry, if it is still there and still fits the class.
  let entry: string | null = null, entryName: string | null = null, score: number | null = null, sheep: Sheep | null = null, item: Item | null = null;
  if (c.kind === "sheep" && state.fair.entry && state.flock.includes(state.fair.entry)) {
    const s = state.sheep[state.fair.entry]!;
    const sc = showSheepScore(state, s, c, season);
    if (sc !== null) { sheep = s; entry = s.id; entryName = s.name; score = sc; }
  } else if (c.kind === "craft" && state.fair.item != null) {
    const it = itemsOf(state).find((x) => x.id === state.fair.item);
    const sc = it ? showItemScore(it, c) : null;
    if (it && sc !== null) { item = it; entry = `item:${it.id}`; entryName = `your ${itemName(it.kind).toLowerCase()}`; score = sc; }
  }
  // What the forecast said just before the show: the reveal sits next to it.
  const seen: ShowSeen | null = score === null ? null : (() => { const o = fairOdds(score, season); return { ...o, text: fairText(o.pWin, o.pPlace) }; })();
  let place: number | null = null, prize = 0, entryScore: number | null = null, text: string;
  field.sort((a, b) => b.score - a.score);
  if (score !== null) {
    entryScore = score + rng.normal() * FAIR_JUDGE_SD;
    place = 1 + field.filter((r) => r.score > entryScore!).length;
    prize = FAIR_PRIZES[place - 1] ?? 0;
    const who = sheep ? sheep.name : `Your ${itemName(item!.kind).toLowerCase()}`;
    if (place <= 3) {
      state.stats.showPlaced = (state.stats.showPlaced ?? 0) + 1;
      state.reputation += place === 1 ? 2 : 1;
      if (item) item.ribbon = Math.min(item.ribbon ?? 9, place);
    }
    if (place === 1) {
      sheep?.rosettes.push(label);
      state.stats.fairsWon += 1;
      state.stats.showFirsts = (state.stats.showFirsts ?? 0) + 1;
      text = sheep ? `${who} won first place for ${lower}! A rosette and ${prize} coins.` : `${who} won first place for ${lower}! A ribbon and ${prize} coins.`;
    } else if (prize > 0) {
      text = `${who} came ${ORDINAL[place - 1]} for ${lower}${item ? ", with a ribbon," : ""} and won ${prize} coins.`;
    } else {
      text = `${who} wasn't placed for ${lower} this year. The judge was kind about it.`;
    }
    state.money += prize;
    state.stats.coinsEarned += prize;
  } else {
    text = `${field[0]!.owner}'s ${field[0]!.name} took ${lower}.`;
  }
  return { season, cls: c, label, entry, entryName, place, prize, entryScore, field, text, seen };
}

/** Judge both classes (called by the sim in the show season). Uses the game rng: the sheep class's field first, then the craft class's. */
export function judgeShow(state: GameState, rng: Rng): FairResult[] {
  const owners = [...VILLAGERS], names = [...RIVAL_SHEEP];
  const results: FairResult[] = [];
  for (const c of showClasses(state)) {
    // Each class has its own field of villagers (the same owners can show in both).
    results.push(judgeClass(state, rng, c, [...owners], names));
  }
  // The featured craft class's items are what everyone wants for a while (DESIGN-v3 §7).
  const craft = showClasses(state).find((c) => c.kind === "craft");
  if (craft) for (const k of CRAFT_CLASS_ITEMS[craft.id as CraftClassId]) {
    const key = itemKey(k);
    (state.demand ??= {})[key] = Math.min(DEMAND_MAX, demandLevel(state, key) + SHOW_DEMAND_BUMP);
  }
  state.fair.history.push(...results);
  scheduleShow(state, state.season + 4);
  return results;
}
