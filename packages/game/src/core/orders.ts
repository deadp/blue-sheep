/** Villager orders: generation, knowledge-limited fulfilment forecasts, accepting and resolution. */
import { createRng, sheep3 as sheepDefs, type Rng } from "@blue-sheep/genetics";
import { forecastQuantitative } from "@blue-sheep/inference";
import { plannedPairings, ramAvailable } from "./breeding.js";
import {
  MAX_ACCEPTED_ORDERS, MAX_OPEN_ORDERS, MAX_AGE, ORDER_BOARD_RAMP, ORDER_FAIL_REPUTATION, ORDER_MIN_PFILL, ORDER_REP_BONUS_CAP, ORDER_OFFER_SEASONS, RAM_CAPACITY,
  CLIP_KG,
} from "./config.js";
import { removeFromFlock } from "./economy.js";
import { flockStats, traitRecords } from "./forecast.js";
import { lambChanceBySample, lambOutcomesBySample, posteriors } from "./knowledge.js";
import { dressWool, targetWords, woolInSeason, woolMatches, type Band, type ColourTarget } from "./colour.js";
import { allSources, benchCapacity, craftOn, forecastJob, itemName, itemsOf, jobsOf, patternsOf, pQualityAtLeast, recipeOf, starsWord, type JobForecast } from "./craft.js";
import { demandLevel, itemKey } from "./demand.js";
import { woolTypeOf, WOOL_TYPE_LABEL, type WoolType } from "./wool.js";
import { DEMAND_MAX } from "./config.js";
import { woolColour } from "@blue-sheep/genetics";
import { clipKg, isShearingSeason } from "./woolstore.js";
import { rareWoolOf } from "./rare.js";
import { VILLAGERS } from "./names.js";
import { addLog, ageOf, canBreed, flockSheep, isAdult, seasonLabel } from "./state.js";
import { numberWord, oddsText } from "./words.js";
import type { GameState, Item, Order, OrderResult, Pairing, Sheep } from "./types.js";

const TWIN_P = 0.2;

/**
 * Does this sheep fill a colour or horns order in `season` (default 0, a spring)? A pōhutukawa sheep counts
 * as vivid red in summer (core/colour.ts `woolInSeason`).
 */
export function sheepMatchesOrder(s: Sheep, o: Order, season = 0): boolean {
  if (o.kind === "wool" || o.kind === "item") return false;
  // Colour and horns orders are "breed me one": only lambs born after the order was posted count.
  if (s.born <= o.posted) return false;
  if (o.sex && s.sex !== o.sex) return false;
  if (o.colour && !woolMatches(woolInSeason(s, season), orderTarget(o))) return false;
  if (o.horns && s.phenotype["horns"] !== o.horns) return false;
  return true;
}

/** The colour a colour order asks for. */
export function orderTarget(o: Pick<Order, "colour" | "band">): ColourTarget {
  return { colour: o.colour ?? "", min: o.band ?? null };
}

function findOrder(state: GameState, orderId: string): Order {
  const o = state.orders.find((x) => x.id === orderId);
  if (!o) throw new Error("That order is no longer on the board.");
  return o;
}

// ---- Forecasting ------------------------------------------------------------

/** Rams usable this season, as the player sees them. */
function availableRams(state: GameState): string[] {
  const rams = state.flock.filter((id) => state.sheep[id]!.sex === "ram" && ramAvailable(state, id));
  if (state.hiredRam && ramAvailable(state, state.hiredRam)) rams.push(state.hiredRam);
  return rams;
}

function breedableEwes(state: GameState): string[] {
  return state.flock.filter((id) => { const s = state.sheep[id]!; return s.sex === "ewe" && canBreed(s, state.season); });
}

/** Greedy best mating set for a per-mating score (each ewe once, rams capped). */
function bestSet(state: GameState, score: (ewe: string, ram: string) => number): Pairing[] {
  const rams = availableRams(state);
  const options: { ewe: string; ram: string; s: number }[] = [];
  for (const ewe of breedableEwes(state)) for (const ram of rams) options.push({ ewe, ram, s: score(ewe, ram) });
  options.sort((a, b) => b.s - a.s || a.ewe.localeCompare(b.ewe) || a.ram.localeCompare(b.ram));
  const usedEwe = new Set<string>(), load = new Map<string, number>(), out: Pairing[] = [];
  const room = Math.max(0, state.flockCap - state.flock.length);
  for (const o of options) {
    if (out.length >= room) break;
    if (o.s <= 0 || usedEwe.has(o.ewe) || (load.get(o.ram) ?? 0) >= RAM_CAPACITY) continue;
    usedEwe.add(o.ewe); load.set(o.ram, (load.get(o.ram) ?? 0) + 1); out.push({ ewe: o.ewe, ram: o.ram });
  }
  return out;
}

function mean(xs: Float64Array): number {
  let t = 0; for (const x of xs) t += x; return xs.length ? t / xs.length : 0;
}

/**
 * Per posterior sample, the chance one lamb of this pair shows a colour that fits `target`: coloured (not
 * white) × the pigment doses and pale that make a matching colour at the pair's likely colour strength.
 */
export function colourChanceBySample(state: GameState, target: ColourTarget, ewe: string, ram: string): Float64Array {
  const n = posteriors(state).byTrait.get("white")!.samples.length;
  if (target.colour === "white" || target.colour === "snow-white") return lambChanceBySample(state, "white", ewe, ram, "white");
  const out = new Float64Array(n);
  const coloured = lambChanceBySample(state, "white", ewe, ram, "coloured");
  const R = lambOutcomesBySample(state, "red", ewe, ram), Y = lambOutcomesBySample(state, "yellow", ewe, ram);
  const B = lambOutcomesBySample(state, "blue", ewe, ram), D = lambOutcomesBySample(state, "dilute", ewe, ram);
  const depth = pairDepth(state, ewe, ram);
  const combos: { r: Float64Array; y: Float64Array; b: Float64Array; d: Float64Array }[] = [];
  for (const [r, pr] of Object.entries(R)) for (const [y, py] of Object.entries(Y)) for (const [b, pb] of Object.entries(B)) for (const [d, pd] of Object.entries(D)) {
    const w = dressWool(woolColour({ white: false, red: Number(r), yellow: Number(y), blue: Number(b), dilute: d === "pale", depth }));
    if (woolMatches(w, target)) combos.push({ r: pr, y: py, b: pb, d: pd });
  }
  if (!combos.length) return out;
  for (let k = 0; k < n; k++) {
    let p = 0;
    for (const c of combos) p += c.r[k]! * c.y[k]! * c.b[k]! * c.d[k]!;
    out[k] = coloured[k]! * p;
  }
  return out;
}

/** The pair's likely colour strength: the mean of what's measured on the parents that show colour. */
function pairDepth(state: GameState, ewe: string, ram: string): number {
  const vals = [state.sheep[ewe], state.sheep[ram]].filter((s) => s && s.phenotype["white"] !== "white").map((s) => Number(s!.phenotype["depth"]));
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 1;
}

/** Per-sample chance one lamb of this pair fits a colour/horns order. */
function matchChance(state: GameState, o: Order, ewe: string, ram: string): Float64Array {
  let out: Float64Array | null = null;
  const mul = (a: Float64Array) => { if (!out) out = Float64Array.from(a); else for (let i = 0; i < out.length; i++) out[i]! *= a[i]!; };
  if (o.colour) mul(colourChanceBySample(state, orderTarget(o), ewe, ram));
  if (o.horns) mul(lambChanceBySample(state, "horns", ewe, ram, o.horns));
  const n = posteriors(state).byTrait.get("white")!.samples.length;
  const res: Float64Array = out ?? new Float64Array(n).fill(1);
  if (o.sex) for (let i = 0; i < res.length; i++) res[i]! *= 0.5;
  return res;
}

function pFillBreed(state: GameState, o: Order): number {
  if (flockSheep(state).some((s) => sheepMatchesOrder(s, o, state.season))) return 1;
  const seasons = o.deadline - state.season;
  if (seasons <= 0) return 0;
  const memo = new Map<string, Float64Array>();
  const chance = (e: string, r: string) => {
    const k = `${e}|${r}`; let v = memo.get(k);
    if (!v) { v = matchChance(state, o, e, r); memo.set(k, v); }
    return v;
  };
  const best = bestSet(state, (e, r) => mean(chance(e, r)));
  const planned = plannedPairings(state);
  const first = planned.length ? planned : best;
  const n = posteriors(state).byTrait.get("white")!.samples.length;
  let total = 0;
  for (let k = 0; k < n; k++) {
    let none = 1;
    for (let t = 0; t < seasons; t++) {
      // Breeding only helps if the lamb is born before the deadline passes.
      for (const p of t === 0 ? first : best) {
        const q = chance(p.ewe, p.ram)[k]!;
        none *= (1 - TWIN_P) * (1 - q) + TWIN_P * (1 - q) * (1 - q);
      }
    }
    total += 1 - none;
  }
  return total / n;
}

function hashSeed(...xs: number[]): number {
  let h = 2166136261;
  for (const x of xs) { h ^= x >>> 0; h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

/** Does a sheep's fleece fit a wool order: the wool type asked for (any when none) and fine enough. */
function fleeceFits(s: Sheep, o: Order): boolean {
  return (!o.woolType || woolTypeOf(s) === o.woolType) && Number(s.phenotype["fineness"]) <= (o.microns ?? 0);
}

/** kg of qualifying fleece the current flock would give at the shearing in season t. */
function woolAt(state: GameState, o: Order, t: number, anySeason = false): number {
  if (!anySeason && !isShearingSeason(t)) return 0;
  let kg = 0;
  for (const s of flockSheep(state)) {
    if (t - s.born < 2 || ageOf(s, t) >= MAX_AGE) continue;
    if (fleeceFits(s, o)) kg += clipKg(s);
  }
  return kg;
}

function pFillWool(state: GameState, o: Order): number {
  const need = o.kg ?? 0;
  for (let t = state.season; t < o.deadline; t++) if (woolAt(state, o, t) >= need) return 1;
  // Otherwise lambs from matings now must grow up (adult after 2 seasons) and be shorn before the deadline.
  const lastShear = o.deadline - 1;
  const matingSeasons = lastShear - (state.season + 3) + 1;
  if (matingSeasons <= 0) return 0;
  const fin = flockStats(state, "fineness"), fw = flockStats(state, "fleeceWeight");
  const finRec = traitRecords(state, "fineness"), fwRec = traitRecords(state, "fleeceWeight");
  const fc = new Map<string, { fin: ReturnType<typeof forecastQuantitative>; fw: ReturnType<typeof forecastQuantitative> }>();
  const cross = (e: string, r: string) => {
    const k = `${e}|${r}`; let v = fc.get(k);
    if (!v) {
      const ewe = state.sheep[e]!, ram = state.sheep[r]!;
      v = {
        fin: forecastQuantitative(sheepDefs.fineness, Number(ewe.phenotype["fineness"]), Number(ram.phenotype["fineness"]), finRec, fin.mean, fin.sd),
        fw: forecastQuantitative(sheepDefs.fleeceWeight, Number(ewe.phenotype["fleeceWeight"]), Number(ram.phenotype["fleeceWeight"]), fwRec, fw.mean, fw.sd),
      };
      fc.set(k, v);
    }
    return v;
  };
  // A lamb's wool type is only counted on when both parents have the type asked for.
  const typed = (e: string, r: string) => !o.woolType || (woolTypeOf(state.sheep[e]!) === o.woolType && woolTypeOf(state.sheep[r]!) === o.woolType);
  const best = bestSet(state, (e, r) => (typed(e, r) ? 50 - cross(e, r).fin.mean : 0));
  const planned = plannedPairings(state);
  const first = planned.length ? planned : best;
  const rng = createRng(hashSeed(state.seed, state.season, Number(o.id.slice(1))));
  const trials = 200;
  let ok = 0;
  for (let i = 0; i < trials; i++) {
    const extra = new Map<number, number>(); // shearing season -> extra kg
    for (let t = 0; t < matingSeasons; t++) {
      for (const p of t === 0 ? first : best) {
        if (!typed(p.ewe, p.ram)) continue;
        const c = cross(p.ewe, p.ram);
        const litter = rng.chance(TWIN_P) ? 2 : 1;
        for (let l = 0; l < litter; l++) {
          const micr = c.fin.mean + rng.normal() * c.fin.sd;
          const kg = Math.max(0.5, c.fw.mean + rng.normal() * c.fw.sd) * CLIP_KG;
          if (micr > (o.microns ?? 0)) continue;
          for (let s = state.season + t + 3; s <= lastShear; s++) if (isShearingSeason(s)) extra.set(s, (extra.get(s) ?? 0) + kg);
        }
      }
    }
    let filled = false;
    for (let s = state.season; s <= lastShear && !filled; s++) if (woolAt(state, o, s) + (extra.get(s) ?? 0) >= need) filled = true;
    if (filled) ok++;
  }
  return ok / trials;
}

// ---- Item orders ---------------------------------------------------------------------------------------------------

/** The lowest quality of each star count (core/craft.ts `starsOf`). */
const STAR_Q = [0, 0, 35, 55, 70, 85];

/** Finished items in the shed that fit an item order, the plainest first (those are the ones handed over). */
export function itemsForOrder(state: GameState, o: Order): Item[] {
  return itemsOf(state).filter((i) => i.kind === o.item && i.stars >= (o.stars ?? 1))
    .sort((a, b) => Number(state.fair.item === a.id) - Number(state.fair.item === b.id) || (a.ribbon ? 1 : 0) - (b.ribbon ? 1 : 0) || a.q - b.q || a.id - b.id);
}

/** P(at least k of these independent chances come off). */
function atLeast(ps: number[], k: number): number {
  if (k <= 0) return 1;
  let dist = [1];
  for (const p of ps) {
    const next = new Array(dist.length + 1).fill(0);
    dist.forEach((v, i) => { next[i] += v * (1 - p); next[i + 1] += v * p; });
    dist = next;
  }
  return dist.slice(k).reduce((a, b) => a + b, 0);
}

/**
 * P(fill) for an item order from the woolshed: items in the shed, plus each job of that item on the benches that finishes by
 * the deadline (at the quality band the player was shown), plus more the player could still queue from the best wool in the shed
 * now (one after another on that item's bench).
 */
function pFillItem(state: GameState, o: Order): number {
  const need = (o.count ?? 1) - itemsForOrder(state, o).length;
  if (need <= 0) return 1;
  const r = o.item ? recipeOf(o.item) : undefined;
  if (!r) return 0;
  const thr = STAR_Q[o.stars ?? 1] ?? 0;
  const ps: number[] = [];
  for (const j of jobsOf(state)) if (j.item === o.item && j.seen.finish <= o.deadline) ps.push(pQualityAtLeast(j.seen.qLo, j.seen.qHi, thr));
  let best: JobForecast | null = null, units = 0;
  for (const src of allSources(state)) {
    const f = forecastJob(state, { item: r.id, source: src.key });
    if (!f.ok) continue;
    units += Math.floor(src.mat.kg / r.kg + 1e-9);
    if (!best || f.q0 > best.q0) best = f;
  }
  if (best) {
    const per = r.work / Math.max(0.01, benchCapacity(state, r.bench));
    for (let i = 0; i < Math.min(need, units); i++) if (best.finish + Math.floor(i * per) <= o.deadline) ps.push(pQualityAtLeast(best.qLo, best.qHi, thr));
  }
  return atLeast(ps, need);
}

/** Items a villager might ask for: patterns the farm knows (not the Signature knit, the show piece). Empty before the woolshed. */
export function orderableItems(state: GameState): string[] {
  if (!craftOn(state)) return [];
  return patternsOf(state).filter((k) => k !== "signatureKnit" && recipeOf(k));
}

/** Probability of filling the order in time (knowledge-limited), plus a short sentence. */
export function forecastOrderFor(state: GameState, o: Order): { pFill: number; text: string } {
  if (o.status === "filled") return { pFill: 1, text: "Done — nicely handled." };
  if (o.status === "failed" || o.status === "expired") return { pFill: 0, text: "This one has passed." };
  if (o.kind === "item") {
    const have = itemsForOrder(state, o).length, need = o.count ?? 1;
    if (have >= need) return { pFill: 1, text: "You've the goods in the shed already." };
    const pFill = pFillItem(state, o);
    return { pFill, text: pFill <= 0 ? "Nothing in the woolshed could make it in time." : oddsText(pFill) };
  }
  if (o.kind === "wool") {
    const pFill = pFillWool(state, o);
    const now = woolAt(state, o, state.season, true) >= (o.kg ?? 0);
    return { pFill, text: now ? "Your flock could fill this at the next shearing." : pFill >= 0.999 ? "Your flock will manage this as it grows up." : oddsText(pFill) };
  }
  const have = flockSheep(state).some((s) => sheepMatchesOrder(s, o, state.season));
  if (have) return { pFill: 1, text: "You've already bred one that would do." };
  const pFill = pFillBreed(state, o);
  return { pFill, text: oddsText(pFill) };
}

export function forecastOrder(state: GameState, orderId: string): { pFill: number; text: string } {
  return forecastOrderFor(state, findOrder(state, orderId));
}

// ---- Generation ---------------------------------------------------------------

/** Base reward for a colour order, by the band asked for (true blue is the prize). */
const COLOUR_REWARD: Record<string, number> = { any: 20, soft: 20, bright: 28, vivid: 40, trueblue: 60 };

/** Colours villagers ask for, by act: pastels and naturals early, vivid colours later. */
const COLOUR_ASKS: { colour: string; band: Band | null; minAct: number }[] = [
  { colour: "oatmeal", band: null, minAct: 1 }, { colour: "red", band: null, minAct: 1 }, { colour: "pink", band: null, minAct: 1 },
  { colour: "purple", band: null, minAct: 1 }, { colour: "orange", band: null, minAct: 1 }, { colour: "yellow", band: null, minAct: 1 },
  { colour: "lemon", band: null, minAct: 1 }, { colour: "peach", band: null, minAct: 1 }, { colour: "brown", band: null, minAct: 1 },
  { colour: "taupe", band: null, minAct: 1 }, { colour: "slate", band: null, minAct: 2 }, { colour: "olive", band: null, minAct: 2 },
  { colour: "green", band: null, minAct: 1 }, { colour: "blue", band: null, minAct: 1 }, { colour: "sky", band: null, minAct: 1 },
  { colour: "lilac", band: null, minAct: 1 }, { colour: "mint", band: null, minAct: 1 },
  { colour: "red", band: "bright", minAct: 2 }, { colour: "purple", band: "bright", minAct: 2 }, { colour: "orange", band: "bright", minAct: 2 },
  { colour: "red", band: "vivid", minAct: 3 }, { colour: "blue", band: "bright", minAct: 3 }, { colour: "true blue", band: null, minAct: 4 },
];

function article(w: string): string {
  return /^[aeiou]/.test(w) ? `an ${w}` : `a ${w}`;
}

function deadlineWords(deadline: number): string {
  return `by ${seasonLabel(deadline)}`;
}

const PAIRS = ["socks", "gumbootSocks", "cloudSocks", "mittens", "slippers", "steelGloves"];
const SETS = ["dryerBalls"];

/** "a pair of socks", "two beanies", "a set of dryer balls". */
export function itemCountWords(kind: string, n: number): string {
  const name = itemName(kind).toLowerCase();
  const num = n === 1 ? "a" : numberWord(n);
  if (PAIRS.includes(kind)) return `${num} pair${n === 1 ? "" : "s"} of ${name.replace(/^felted /, "felted ")}`;
  if (SETS.includes(kind)) return `${num} set${n === 1 ? "" : "s"} of ${name}`;
  if (n === 1) return `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;
  const plural = name.endsWith("y") && !name.endsWith("ey") ? `${name.slice(0, -1)}ies` : name.endsWith("f") ? `${name.slice(0, -1)}ves` : `${name}s`;
  return `${num} ${plural}`;
}

function orderText(o: Order): string {
  const who = o.villager.charAt(0).toUpperCase() + o.villager.slice(1);
  if (o.kind === "item") return `${who} would like ${itemCountWords(o.item ?? "", o.count ?? 1)}, ${starsWord(o.stars ?? 1)} or better, ${deadlineWords(o.deadline)}.`;
  if (o.kind === "wool") {
    const type = o.woolType ? `${WOOL_TYPE_LABEL[o.woolType as WoolType].toLowerCase()} fleece` : "fleece";
    return `${who} wants ${o.kg} kg of ${type} finer than ${o.microns} µm from one shearing, ${deadlineWords(o.deadline)}.`;
  }
  const lamb = o.sex ? `${o.sex} lamb` : "lamb";
  if (o.kind === "horns") return `${who} needs a ${o.horns === "polled" ? "hornless" : o.horns} ${lamb} for the hill flock, ${deadlineWords(o.deadline)}.`;
  return `${who} would love ${article(targetWords(orderTarget(o)))} ${lamb} bred on your farm, ${deadlineWords(o.deadline)}.`;
}

function blankOrder(state: GameState, rng: Rng): Order {
  return {
    id: `o${state.nextOrderId}`, kind: "colour", villager: VILLAGERS[rng.int(VILLAGERS.length)]!, text: "",
    colour: null, band: null, horns: null, sex: null, kg: null, microns: null, woolType: null, item: null, count: null, stars: null,
    posted: state.season, expires: state.season + ORDER_OFFER_SEASONS, deadline: state.season + 4,
    reward: 0, reputation: 1, status: "open", filledBy: [], resolvedSeason: null,
  };
}

function proposeOrder(state: GameState, rng: Rng, first = false): Order | null {
  const o = blankOrder(state, rng);
  // The very first letter asks for horns: the Punnet square from the tutorial, put to work.
  // Once the woolshed is open, items are the main kind (only patterns the farm knows).
  const items = orderableItems(state);
  const kinds: Order["kind"][] = first ? ["horns"]
    : [...(state.act >= 2 ? ["colour", "colour", "wool", "wool", "horns"] as const : ["colour", "colour", "horns"] as const), ...(items.length ? ["item", "item", "item"] as const : [])];
  o.kind = kinds[rng.int(kinds.length)]!;
  if (o.kind === "item") {
    const kind = items[rng.int(items.length)]!;
    const r = recipeOf(kind)!;
    // Ask for what the shed's best wool could make now, or a star less.
    let bestStars = 2;
    for (const src of allSources(state)) { const f = forecastJob(state, { item: kind, source: src.key }); if (f.ok) bestStars = Math.max(bestStars, f.starsLo); }
    o.item = kind;
    o.stars = Math.max(1, Math.min(5, bestStars - rng.int(2)));
    o.count = r.base < 30 ? 2 + rng.int(2) : r.base < 80 ? 1 + rng.int(2) : 1;
    o.deadline = state.season + 4 + rng.int(3);
  } else if (o.kind === "wool") {
    const adults = flockSheep(state).filter((s) => isAdult(s, state.season));
    if (adults.length < 2) return null;
    // A wool type the flock grows now (types sorted, so the pick is deterministic).
    const types = [...new Set(adults.map((s) => woolTypeOf(s)))].sort();
    o.woolType = types[rng.int(types.length)]!;
    const fins = adults.filter((s) => woolTypeOf(s) === o.woolType).map((s) => Number(s.phenotype["fineness"])).sort((a, b) => a - b);
    const target = fins[Math.floor(fins.length * (0.3 + rng.next() * 0.3))]!;
    o.microns = Math.round(target * 2) / 2;
    const have = woolAt(state, { ...o }, state.season, true);
    o.kg = Math.max(3, Math.min(16, Math.round(have + 3 + rng.next() * 5)));
    o.deadline = state.season + 5 + rng.int(3);
  } else if (o.kind === "horns") {
    o.horns = rng.chance(0.75) ? "horned" : "polled";
    o.sex = rng.chance(0.5) ? "ram" : "ewe";
    o.deadline = state.season + 3 + rng.int(3);
  } else {
    const asks = COLOUR_ASKS.filter((a) => a.minAct <= Math.max(1, state.act));
    const ask = asks[rng.int(asks.length)]!;
    o.colour = ask.colour;
    o.band = ask.band;
    o.sex = rng.chance(0.4) ? (rng.chance(0.5) ? "ewe" : "ram") : null;
    o.deadline = state.season + 3 + rng.int(3);
  }
  if (state.orders.some((x) => x.kind === o.kind && x.colour === o.colour && x.band === o.band && x.horns === o.horns && x.sex === o.sex
    && (x.item ?? null) === o.item && (x.woolType ?? null) === o.woolType)) return null;
  const { pFill } = forecastOrderFor(state, o);
  if (pFill < ORDER_MIN_PFILL) return null;
  const difficulty = 0.8 + 0.8 * (1 - pFill);
  const repBonus = 1 + 0.05 * Math.min(ORDER_REP_BONUS_CAP, Math.max(0, state.reputation));
  // An item order pays a little over what the goods would sell for at rest demand: the villager wants them made to order.
  const base = o.kind === "item" ? (o.count ?? 1) * recipeOf(o.item ?? "")!.base * (0.5 + (STAR_Q[o.stars ?? 1] ?? 0) / 100) * 1.25
    : o.kind === "wool" ? 10 + 4 * (o.kg ?? 0) : o.kind === "horns" ? 18 : COLOUR_REWARD[o.colour === "true blue" ? "trueblue" : o.band ?? "any"] ?? 20;
  o.reward = Math.round(base * difficulty * repBonus);
  o.reputation = pFill < 0.5 ? 2 : 1;
  o.text = orderText(o);
  return o;
}

/** Letters the board shows at most right now: a gentle ramp as orders are filled (ORDER_BOARD_RAMP). */
export function orderBoardLimit(state: GameState): number {
  const ramp = ORDER_BOARD_RAMP;
  return Math.min(MAX_OPEN_ORDERS, ramp[Math.min(ramp.length - 1, state.stats.ordersFilled)]!);
}

/** Post new orders up to the board limit. Uses the game rng; forecasts stay knowledge-limited. */
export function generateOrders(state: GameState, rng: Rng): Order[] {
  if (!state.unlocks.includes("orders")) return [];
  const fresh: Order[] = [];
  let tries = 0;
  while (state.orders.length < orderBoardLimit(state) && tries++ < 8) {
    if (fresh.length >= 1) break;
    const o = proposeOrder(state, rng, state.nextOrderId === 1 && tries <= 4);
    if (!o) continue;
    state.nextOrderId++;
    state.orders.push(o);
    fresh.push(o);
    // Word gets round: posting an item order lifts that item's demand (DESIGN-v3 §7).
    if (o.kind === "item" && o.item) { const key = itemKey(o.item); (state.demand ??= {})[key] = Math.min(DEMAND_MAX, demandLevel(state, key) + 0.2); }
    addLog(state, o.text);
  }
  return fresh;
}

/** Post an item order now (fixtures and the probe's debug hook): the usual text and reward, from the given villager. */
export function postItemOrder(state: GameState, item: string, count: number, stars: number, deadline = state.season + 4): Order {
  if (!recipeOf(item)) throw new Error(`no such item: ${item}`);
  const o = blankOrder(state, createRng(state.nextOrderId));
  Object.assign(o, { kind: "item", item, count, stars, deadline, reputation: 1 });
  o.reward = Math.round(count * recipeOf(item)!.base * (0.5 + (STAR_Q[stars] ?? 0) / 100) * 1.25);
  o.text = orderText(o);
  state.nextOrderId++;
  state.orders.push(o);
  addLog(state, o.text);
  return o;
}

// ---- Player actions -------------------------------------------------------------

export function acceptOrder(state: GameState, orderId: string): void {
  if (!state.unlocks.includes("orders")) throw new Error("No one has posted orders yet.");
  const o = findOrder(state, orderId);
  if (o.status !== "open") throw new Error("You've already taken this order.");
  if (state.acceptedOrders.length >= MAX_ACCEPTED_ORDERS) throw new Error(`You can only take ${MAX_ACCEPTED_ORDERS} orders at a time.`);
  if (o.deadline <= state.season) throw new Error("It's too late for this one.");
  o.status = "accepted";
  state.acceptedOrders.push(o.id);
  addLog(state, `You promised ${o.villager}: ${o.text}`);
}

/** Decline an open order, or give up on an accepted one (costs reputation). */
export function declineOrder(state: GameState, orderId: string): void {
  const o = findOrder(state, orderId);
  if (o.status === "accepted") {
    resolve(state, o, "failed");
    state.reputation = Math.max(0, state.reputation - ORDER_FAIL_REPUTATION);
    state.stats.ordersFailed += 1;
    addLog(state, `You let ${o.villager} know you can't manage it after all.`);
    return;
  }
  resolve(state, o, "expired");
  addLog(state, `You passed on ${o.villager}'s order.`);
}

function resolve(state: GameState, o: Order, status: "filled" | "failed" | "expired"): void {
  o.status = status;
  o.resolvedSeason = state.season;
  state.orders = state.orders.filter((x) => x.id !== o.id);
  state.acceptedOrders = state.acceptedOrders.filter((x) => x !== o.id);
  state.orderHistory.push(o);
}

function payOrder(state: GameState, o: Order): OrderResult {
  resolve(state, o, "filled");
  state.money += o.reward;
  state.stats.coinsEarned += o.reward;
  state.stats.ordersFilled += 1;
  state.reputation += o.reputation;
  const names = o.filledBy.filter((id) => !id.startsWith("item:")).map((id) => state.sheep[id]?.name ?? "?").join(" and ");
  const text = o.kind === "wool"
    ? `${o.villager} took the fine fleece from ${names} and paid ${o.reward} coins.`
    : o.kind === "item" ? `${o.villager} took ${itemCountWords(o.item ?? "", o.count ?? 1)} from the woolshed and paid ${o.reward} coins. Thank you!`
    : `${names} went to ${o.villager}, who paid ${o.reward} coins. Thank you!`;
  return { order: o, outcome: "filled", reward: o.reward, reputation: o.reputation, text };
}

/**
 * At shearing time: accepted wool orders take qualifying fleeces instead of the market.
 * Returns the order results and the set of sheep whose wool went to an order.
 */
export function shearForOrders(state: GameState): { results: OrderResult[]; used: Set<string> } {
  const used = new Set<string>();
  const results: OrderResult[] = [];
  if (!isShearingSeason(state.season)) return { results, used };
  for (const id of [...state.acceptedOrders]) {
    const o = state.orders.find((x) => x.id === id);
    if (!o || o.kind !== "wool") continue;
    const pool = flockSheep(state)
      .filter((s) => isAdult(s, state.season) && !used.has(s.id) && fleeceFits(s, o))
      .sort((a, b) => clipKg(b) - clipKg(a));
    const total = pool.reduce((t, s) => t + clipKg(s), 0);
    if (total < (o.kg ?? 0)) continue;
    let kg = 0;
    for (const s of pool) {
      if (kg >= (o.kg ?? 0)) break;
      used.add(s.id); o.filledBy.push(s.id); kg += clipKg(s);
      if (rareWoolOf(s)) state.stats.firstFantasyFleeceSeason ??= state.season; // shorn, though it never reaches the store
    }
    results.push(payOrder(state, o));
  }
  return { results, used };
}

/** After lambing: hand over matching sheep, fail overdue orders, expire stale offers. */
export function settleOrders(state: GameState): OrderResult[] {
  const results: OrderResult[] = [];
  for (const id of [...state.acceptedOrders]) {
    const o = state.orders.find((x) => x.id === id);
    if (!o) continue;
    if (o.kind === "item") {
      // Finished goods from the shed (the plainest that will do; an item entered for the show only if nothing else will).
      const fit = itemsForOrder(state, o);
      if (fit.length >= (o.count ?? 1)) {
        const take = fit.slice(0, o.count ?? 1);
        const ids = new Set(take.map((i) => i.id));
        state.items = itemsOf(state).filter((i) => !ids.has(i.id));
        if (state.fair.item != null && ids.has(state.fair.item)) state.fair.item = null;
        o.filledBy.push(...take.map((i) => `item:${i.id}`));
        results.push(payOrder(state, o));
        continue;
      }
    } else if (o.kind !== "wool") {
      const match = flockSheep(state).filter((s) => sheepMatchesOrder(s, o, state.season))
        .sort((a, b) => b.born - a.born || Number(b.id.slice(1)) - Number(a.id.slice(1)))[0];
      if (match) {
        o.filledBy.push(match.id);
        removeFromFlock(state, match.id);
        results.push(payOrder(state, o));
        continue;
      }
    }
    if (state.season >= o.deadline) {
      resolve(state, o, "failed");
      state.reputation = Math.max(0, state.reputation - ORDER_FAIL_REPUTATION);
      state.stats.ordersFailed += 1;
      results.push({ order: o, outcome: "failed", reward: 0, reputation: -ORDER_FAIL_REPUTATION, text: `${o.villager} gave up waiting. Maybe next time.` });
    }
  }
  for (const o of [...state.orders]) {
    if (o.status === "open" && state.season >= o.expires) {
      resolve(state, o, "expired");
      results.push({ order: o, outcome: "expired", reward: 0, reputation: 0, text: `${o.villager} found what they needed elsewhere.` });
    }
  }
  return results;
}
