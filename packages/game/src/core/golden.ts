/**
 * The Golden Fleece (DESIGN-v3 §10.2): the "Supreme: Golden Fleece" class of the A&P show. A collection wins when all three hold
 * on show day:
 *
 *   1. Rainbow: six living flock sheep, one each of red, orange, yellow, green, blue and purple, each at intensity
 *      GOLDEN_MIN_I (0.6) or more and not dilute. The same sheep can't count twice (a proper matching, see `assignRainbow`).
 *      A pōhutukawa sheep counts as its own wool here, never as summer red: the rainbow is judged in autumn (core/colour.ts
 *      `woolInSeason`), and pastel dyes (later) never count.
 *   2. Rare wool: a living flock sheep showing a fantasy wool, with a fleece of that wool in the store, or used this year (as
 *      stock fibre, in a job on the benches, or in an item finished this year).
 *   3. Signature knit: a Signature knit in the shed made at GOLDEN_KNIT_Q (70, four stars) or better.
 *
 * No judge roll: it is deterministic. `forecastGoldenFleece` gives the odds the collection is complete by the next show from the
 * current sheep plus this season's planned lambs (Monte Carlo over the knowledge-limited cross forecasts, never a genome) and the
 * woolshed queue's quality forecasts. Its randomness is its own `createRng` seeded from the state, so it is deterministic and
 * never moves the game's rng.
 *
 * The class opens with the last chapter (GOLDEN_ACT, "The Golden Fleece"). Decide -> Forecast -> Commit -> Reveal: the show panel shows
 * the checklist and the forecast; the player enters the collection (`enterGolden`, which keeps the forecast seen at that moment); on
 * show day the sim judges it (`judgeGolden`, right after the two classes) and the report shows the result next to that forecast. The
 * first win ends the story (`state.ending`, the ending panel); the farm plays on after it (free play), and may enter again.
 */
import { createRng, HUE_FAMILIES, sampleFounder } from "@blue-sheep/genetics";
import { ADULT_AGE, GOLDEN_ACT, GOLDEN_KNIT_Q, GOLDEN_MIN_I } from "./config.js";
import { woolOf } from "./colour.js";
import { fibreOf, itemsOf, jobsOf, pQualityAtLeast } from "./craft.js";
import { forecastCross } from "./forecast.js";
import { plannedPairings } from "./breeding.js";
import { rareWoolsOf } from "./rare.js";
import { addLog, addSheep, computePhenotype, flockSheep, isAdult, pedigreeOf, rngOf, saveRng, setLocus, species, yearOf } from "./state.js";
import { RARE, noteRareWools } from "./rare.js";
import { giveItem } from "./craft.js";
import { autoSellOn, isShearingSeason, storeCap, storeOf } from "./woolstore.js";
import { twinChance } from "./sim.js";
import { oddsText } from "./words.js";
import type { GameState, GoldenEntry, GoldenResult, Item, Sheep } from "./types.js";

/** The rainbow, in order. */
export const RAINBOW: readonly string[] = HUE_FAMILIES;

/** Is the Golden Fleece class open: the show has come, and the story has reached its last chapter. */
export const goldenOpen = (state: GameState): boolean => state.act >= GOLDEN_ACT && state.unlocks.includes("fair");

/** The rainbow families a sheep can stand for: its wool's family when that is a rainbow colour at full strength and not pale. */
export function rainbowFamilies(s: Pick<Sheep, "phenotype">): string[] {
  const w = woolOf(s);
  return RAINBOW.includes(w.family) && w.intensity >= GOLDEN_MIN_I && !w.dilute ? [w.family] : [];
}

/**
 * Give each rainbow family at most one sheep, as many families as possible, no sheep twice: a maximum bipartite matching
 * (augmenting paths), so a sheep that could stand for two families never blocks a full rainbow the greedy way would.
 * Candidates are tried in the order given. Returns family -> sheep id (or null).
 */
export function assignRainbow(cands: { id: string; fams: string[] }[]): Record<string, string | null> {
  const owner = new Map<string, number>(); // family -> candidate index
  const tryAssign = (i: number, seen: Set<string>): boolean => {
    for (const f of cands[i]!.fams) {
      if (seen.has(f)) continue;
      seen.add(f);
      const j = owner.get(f);
      if (j === undefined || tryAssign(j, seen)) { owner.set(f, i); return true; }
    }
    return false;
  };
  for (let i = 0; i < cands.length; i++) if (cands[i]!.fams.length) tryAssign(i, new Set());
  const out: Record<string, string | null> = {};
  for (const f of RAINBOW) { const j = owner.get(f); out[f] = j === undefined ? null : cands[j]!.id; }
  return out;
}

export interface GoldenStatus {
  /** Is the class shown yet. */
  open: boolean;
  /** One entry per rainbow family, in order, with the sheep that stands for it (null: none yet); `gone`: it was here this year. */
  rainbow: { family: string; sheep: string | null; gone?: boolean }[];
  rainbowMet: boolean;
  /** The rare wool piece: a sheep showing it, its wool, whether a fleece of it is in the store or used this year. */
  rare: { met: boolean; sheep: string | null; wool: string | null; fleece: boolean };
  /** The Signature knit: the best one in the shed and its quality. */
  knit: { met: boolean; item: number | null; q: number | null };
  /** Pieces in hand (0 to 3). */
  pieces: number;
  met: boolean;
}

/** Rare wools with a fleece in the store or used this year (stock fibre, the benches, an item finished this year). */
export function rareFleecesThisYear(state: GameState): Set<string> {
  const out = new Set<string>(), y = yearOf(state.season);
  for (const l of storeOf(state)) if (l.fantasy) out.add(l.fantasy);
  for (const f of fibreOf(state)) if (f.fantasy) out.add(f.fantasy);
  for (const j of jobsOf(state)) { if (j.mat.fantasy) out.add(j.mat.fantasy); if (j.band?.fantasy) out.add(j.band.fantasy); }
  for (const it of itemsOf(state)) if (it.fantasy && yearOf(it.season) === y) out.add(it.fantasy);
  return out;
}

function sortById(a: Sheep, b: Sheep): number { return Number(a.id.slice(1)) - Number(b.id.slice(1)); }

/**
 * The rainbow is judged over the year (11-12-2026): every sheep that stood for a rainbow colour on the farm since spring counts,
 * even one sold or lost since, so the collection is a year's work rather than one show day's luck. The season turn notes the flock
 * (`noteRainbow`); a new year starts afresh in spring.
 */
export function noteRainbow(state: GameState): void {
  const y = yearOf(state.season);
  if (!state.rainbowYear || state.rainbowYear.year !== y) state.rainbowYear = { year: y, ids: [] };
  const ids = state.rainbowYear.ids;
  for (const s of flockSheep(state)) if (rainbowFamilies(s).length && !ids.includes(s.id)) ids.push(s.id);
}

/** The sheep the rainbow is judged on: the flock now and every sheep noted this year (each once, in id order). */
function rainbowCandidates(state: GameState): Sheep[] {
  const y = yearOf(state.season), seen = new Set<string>(), out: Sheep[] = [];
  const add = (s: Sheep | undefined) => { if (s && !seen.has(s.id)) { seen.add(s.id); out.push(s); } };
  for (const s of flockSheep(state)) add(s);
  if (state.rainbowYear?.year === y) for (const id of state.rainbowYear.ids) add(state.sheep[id]);
  return out.sort(sortById);
}

/** Where the farm stands on the three pieces right now. */
export function goldenFleeceStatus(state: GameState): GoldenStatus {
  const flock = flockSheep(state).sort(sortById);
  const map = assignRainbow(rainbowCandidates(state).map((s) => ({ id: s.id, fams: rainbowFamilies(s) })));
  const rainbow = RAINBOW.map((family) => ({ family, sheep: map[family] ?? null, gone: !!map[family] && !state.flock.includes(map[family]!) }));
  const rainbowMet = rainbow.every((r) => r.sheep !== null);
  const fleeces = rareFleecesThisYear(state);
  let rare: GoldenStatus["rare"] = { met: false, sheep: null, wool: null, fleece: false };
  for (const s of flock) {
    for (const w of rareWoolsOf(s)) {
      const fleece = fleeces.has(w);
      if (fleece) { rare = { met: true, sheep: s.id, wool: w, fleece }; break; }
      if (!rare.sheep) rare = { met: false, sheep: s.id, wool: w, fleece: false };
    }
    if (rare.met) break;
  }
  const knits = itemsOf(state).filter((i) => i.kind === "signatureKnit").sort((a, b) => b.q - a.q || a.id - b.id);
  const best = knits[0];
  const knit = { met: !!best && best.q >= GOLDEN_KNIT_Q, item: best?.id ?? null, q: best?.q ?? null };
  const pieces = (rainbowMet ? 1 : 0) + (rare.met ? 1 : 0) + (knit.met ? 1 : 0);
  return { open: goldenOpen(state), rainbow, rainbowMet, rare, knit, pieces, met: pieces === 3 };
}

export interface GoldenForecast {
  /** Chance the collection is complete on the next show day. */
  p: number;
  /** Per piece. */
  rainbow: number;
  rare: number;
  knit: number;
  /** The show it is judged at. */
  season: number;
  text: string;
}

const TRIALS = 400;

function hashSeed(...xs: number[]): number {
  let h = 2166136261;
  for (const x of xs) { h ^= x >>> 0; h = Math.imul(h, 16777619) >>> 0; }
  return h;
}


/**
 * "Will your collection be complete by autumn?": the odds the three pieces hold at the next show, from the sheep on the farm now
 * plus this season's planned lambs (their colours drawn from the cross forecasts the player sees), the rare fleeces in hand or due
 * at a shearing before the show (with auto-sell off and room in the store), and the Signature knits on the benches (finishing by
 * the show, at the quality band the player was shown). Knowledge-limited and deterministic for a state.
 */
export function forecastGoldenFleece(state: GameState): GoldenForecast {
  const show = state.fair.nextSeason;
  const now = goldenFleeceStatus(state);
  const flock = flockSheep(state).sort(sortById);
  // This year's sheep count only if the show is this year (spring starts the rainbow afresh).
  const sameYear = yearOf(show) === yearOf(state.season);
  const base = (sameYear ? rainbowCandidates(state) : flock).map((s) => ({ id: s.id, fams: rainbowFamilies(s) }));
  // Lambs of this season's plans are born before the show if the show is no earlier than this season.
  const pairs = show >= state.season ? plannedPairings(state) : [];
  const ped = pedigreeOf(state);
  const litters = pairs.map((p) => {
    const f = forecastCross(state, p.ewe, p.ram);
    const cls = f.swatches.map((w) => ({ p: w.p, fam: RAINBOW.includes(w.family) && w.band === "vivid" && w.intensity >= GOLDEN_MIN_I ? w.family : null }));
    return { cls, twin: twinChance(ped.offspringInbreeding(p.ewe, p.ram)) };
  });
  // The rare piece: in hand now, or a fleece of a wool on a grown sheep due at a shearing before the show.
  let rare = now.rare.met;
  if (!rare && !autoSellOn(state) && storeOf(state).length < storeCap(state)) {
    for (let t = state.season; t <= show && !rare; t++) {
      if (!isShearingSeason(t)) continue;
      rare = flock.some((s) => rareWoolsOf(s).length > 0 && isAdult(s, t));
    }
  }
  // The knit: in hand, or a chance from each Signature knit on the benches finishing by show day.
  const pKnitNone = now.knit.met ? 0 : jobsOf(state).filter((j) => j.item === "signatureKnit" && j.seen.finish <= show)
    .reduce((none, j) => none * (1 - pQualityAtLeast(j.seen.qLo, j.seen.qHi, GOLDEN_KNIT_Q)), 1);
  const pKnit = 1 - pKnitNone;
  const rng = createRng(hashSeed(state.seed, state.season, show, pairs.length, ...pairs.flatMap((p) => [Number(p.ewe.slice(1)), Number(p.ram.slice(1))])));
  let hitRainbow = 0;
  const metNow = now.rainbowMet && (sameYear || RAINBOW.every((f) => base.some((b) => b.fams.includes(f))));
  for (let k = 0; k < (metNow || !litters.length ? 1 : TRIALS); k++) {
    if (metNow) { hitRainbow = 1; break; }
    const cands = [...base];
    litters.forEach((l, i) => {
      const n = rng.chance(l.twin) ? 2 : 1;
      for (let j = 0; j < n; j++) {
        let u = rng.next(), fam: string | null = null;
        for (const c of l.cls) { u -= c.p; if (u <= 0) { fam = c.fam; break; } }
        cands.push({ id: `lamb${i}.${j}`, fams: fam ? [fam] : [] });
      }
    });
    const map = assignRainbow(cands);
    if (RAINBOW.every((f) => map[f])) hitRainbow++;
  }
  const pRainbow = now.rainbowMet ? 1 : litters.length ? hitRainbow / TRIALS : 0;
  const pRare = rare ? 1 : 0;
  // The pieces are independent here (the knit and the rainbow come from different places).
  const p = pRainbow * pRare * pKnit;
  const missing = 3 - now.pieces;
  const text = now.met ? "Your collection is complete. Bring it on show day."
    : p <= 0 ? `Not by this autumn: ${missing === 1 ? "one piece" : missing === 2 ? "two pieces" : "all three pieces"} still to find.`
    : oddsText(p);
  return { p, rainbow: pRainbow, rare: pRare, knit: pKnit, season: show, text };
}

// ---- Entering and judging ---------------------------------------------------------------------------------------------

/** Enter (true) or withdraw (false) the collection for this year's Supreme: Golden Fleece. Keeps the forecast seen now. */
export function enterGolden(state: GameState, on: boolean): GoldenEntry | null {
  if (!goldenOpen(state)) throw new Error("The Golden Fleece class isn't open to you yet.");
  if (!on) { state.fair.golden = null; return null; }
  const f = forecastGoldenFleece(state);
  const entry: GoldenEntry = { season: state.season, seen: { p: f.p, text: f.text } };
  state.fair.golden = entry;
  addLog(state, "Your collection is entered for the Supreme: Golden Fleece at the A&P show.");
  return entry;
}

/**
 * Judge the Supreme: Golden Fleece on show day (the sim calls it right after the two classes, with the entry as it stood before
 * judging cleared it). Deterministic, no rng. The first win sets `state.ending` (the story's end). Returns null when nothing was
 * entered.
 */
export function judgeGolden(state: GameState, entry: GoldenEntry | null | undefined): GoldenResult | null {
  if (!entry) return null;
  const g = goldenFleeceStatus(state);
  const missing = [!g.rainbowMet ? "the rainbow" : "", !g.rare.met ? "the rare wool" : "", !g.knit.met ? "the Signature knit" : ""].filter(Boolean);
  const text = g.met
    ? "Supreme: Golden Fleece! Your rainbow, your rare wool and your Signature knit took the top prize."
    : `The Golden Fleece wasn't awarded this year: ${missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}` : missing[0]} ${missing.length > 1 ? "were" : "was"} missing.`;
  const res: GoldenResult = {
    season: state.season, met: g.met, pieces: g.pieces, rainbow: g.rainbowMet, rare: g.rare.met, knit: g.knit.met,
    seen: { ...entry.seen, season: entry.season }, text,
  };
  if (g.met && !state.ending) {
    state.ending = { shown: false, season: state.season, golden: res };
    addLog(state, "The Golden Fleece is yours. The whole valley comes to the showground to see.");
  }
  return res;
}

// ---- Debug fixture (?golden=1) ----------------------------------------------------------------------------------------

/** Pigment doses (red, yellow, blue; 0-4) that give each rainbow family at full strength (checked against woolColour). */
const RAINBOW_DOSES: Record<string, [number, number, number]> = {
  red: [4, 0, 0], orange: [4, 4, 0], yellow: [0, 4, 0], green: [0, 4, 4], blue: [0, 0, 4], purple: [4, 0, 4],
};

/**
 * A grown ewe (a founder bought in, so no parents on record) showing `family` at full strength, not pale, with no rare wool.
 * For fixtures and tests only: it writes a genome, like `plantRareSheep`.
 */
export function plantRainbowSheep(state: GameState, family: string): Sheep {
  const doses = RAINBOW_DOSES[family];
  if (!doses) throw new Error(`not a rainbow colour: ${family}`);
  const rng = rngOf(state);
  const pair = (n: number): [string, string] => (n >= 2 ? ["+", "+"] : n === 1 ? ["+", "-"] : ["-", "-"]);
  for (let tries = 0; tries < 400; tries++) {
    const g = sampleFounder(species.map, rng);
    setLocus(g, "W", ["w", "w"]); setLocus(g, "Dl", ["D", "D"]); setLocus(g, "S", ["S", "S"]);
    const [r, y, b] = doses;
    setLocus(g, "R1", pair(Math.min(2, r))); setLocus(g, "R2", pair(r - Math.min(2, r)));
    setLocus(g, "Y1", pair(Math.min(2, y))); setLocus(g, "Y2", pair(y - Math.min(2, y)));
    setLocus(g, "U1", pair(Math.min(2, b))); setLocus(g, "U2", pair(b - Math.min(2, b)));
    for (const def of RARE) { const a = species.map.loci.get(def.locus)!.alleles[0]!; setLocus(g, def.locus, [a, a]); }
    const ph = computePhenotype(g, 0, rng);
    if (!rainbowFamilies({ phenotype: ph }).includes(family)) continue;
    const s = addSheep(state, rng, { sex: "ewe", born: state.season - ADULT_AGE - 2, dam: null, sire: null, genome: g, inbreeding: 0, origin: "founder" });
    s.phenotype = ph;
    state.flock.push(s.id);
    saveRng(state, rng);
    return s;
  }
  throw new Error(`could not plant a ${family} sheep`);
}

/** A finished Signature knit in the shed at quality q (fixtures and tests). */
export function giveSignatureKnit(state: GameState, q = 78, fantasy?: string): Item {
  const it = giveItem(state, "signatureKnit", q, { hex: "#7a4aa0", family: "purple", word: "vivid purple", ...(fantasy ? { fantasy } : {}) });
  state.stats.signatureBest = Math.max(state.stats.signatureBest ?? 0, q);
  return it;
}

/**
 * The `?golden=1` fixture: one sheep of each rainbow colour (adding to the flock cap as needed) and a Signature knit. With the
 * rare-wool piece (planted by the caller, `?rare=`), the farm is one show away from the Golden Fleece.
 */
export function plantGoldenFixture(state: GameState): void {
  const have = goldenFleeceStatus(state).rainbow;
  for (const r of have) if (!r.sheep) plantRainbowSheep(state, r.family);
  state.flockCap = Math.max(state.flockCap, state.flock.length + 4);
  if (!goldenFleeceStatus(state).knit.met) giveSignatureKnit(state, 78);
  noteRareWools(state);
}
