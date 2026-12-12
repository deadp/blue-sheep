/**
 * Bridges the inference package and game state: cached posteriors, facts in words, and discovery cards when
 * evidence pins a genotype. Never reads true genomes.
 *
 * v3 colour (DESIGN-v3 §2.3): one small trait per channel. `white` (the W mask), `red`/`yellow`/`blue`
 * (two pigment genes each, 0–4 doses, hidden on white sheep), `dilute` (pale), `pattern` (spots, hidden on
 * white sheep) and `horns`. A fact is about a *gene* (GeneId): a single locus (W, Dl, S, P) or a whole
 * pigment channel (red, yellow, blue), whose two genes are told about together ("passes one red dose to
 * every lamb").
 */
import { breedFreqs, sheep3, type DiscreteTrait } from "@blue-sheep/genetics";
import {
  isConsistent, jointPhenotype, jointTransmission, posteriorDiscrete, type DiscretePosterior, type Individual,
} from "@blue-sheep/inference";
import { RARE, RARE_LOCI, rareOfLocus, type RareDef } from "./rare.js";
import { addLog, species } from "./state.js";
import type { Discovery, GameState, Phenotype, Sheep } from "./types.js";

/** The six rare-wool traits (fantasy genes, one locus each; DESIGN-v3 §4). */
export const RARE_TRAITS: DiscreteTrait[] = [sheep3.steel, sheep3.cloud, sheep3.glow, sheep3.paua, sheep3.pohutukawa, sheep3.southerly];

/** The discrete traits the game reasons about: colour, horns and the six rare wools (the fleece traits are quantitative). */
export const DISCRETE_TRAITS: DiscreteTrait[] = [
  sheep3.white, sheep3.red, sheep3.yellow, sheep3.blue, sheep3.dilute, sheep3.pattern, sheep3.horns, ...RARE_TRAITS,
];

export type Channel = "red" | "yellow" | "blue";
export const CHANNELS: Channel[] = ["red", "yellow", "blue"];
/** A rare-wool gene (locus id): ST steel, CL cloud, GW glow-worm, PA pāua, PO pōhutukawa, SO southerly. */
export type RareLocus = "ST" | "CL" | "GW" | "PA" | "PO" | "SO";
/** What a fact (and a vet test) is about: one gene, a pigment channel's two genes, or a rare-wool gene. */
export type GeneId = "W" | Channel | "Dl" | "S" | "P" | RareLocus;
/** The colour and horns genes (a fact each, the vet tests them one at a time). The rare genes are `RARE_LOCI`. */
export const GENES: GeneId[] = ["W", "red", "yellow", "blue", "Dl", "S", "P"];

export function isRareGene(g: string): g is RareLocus {
  return (RARE_LOCI as readonly string[]).includes(g);
}

export function isChannel(g: string): g is Channel {
  return g === "red" || g === "yellow" || g === "blue";
}

/** The loci behind a gene id (a channel has two). */
export function geneLoci(g: GeneId): string[] {
  return isChannel(g) ? [...sheep3.PIGMENT_LOCI[g]] : [g];
}

/** The trait whose posterior holds a gene. */
export function geneTrait(g: GeneId): string {
  if (isRareGene(g)) return rareOfLocus(g)!.id;
  return isChannel(g) ? g : g === "W" ? "white" : g === "Dl" ? "dilute" : g === "S" ? "pattern" : "horns";
}

export interface Posteriors {
  /** One trait's posterior, made on first read (each trait is cached apart, keyed by only what it depends on). */
  byTrait: { get(traitId: string): DiscretePosterior | undefined };
  key: string;
  /** Sports the records' contradictions revealed while these were made (sheep id -> rare loci), not yet on `state.knownSports`; `updateDiscoveries` records them. Reading it makes every rare trait's posterior. */
  readonly sports: Record<string, string[]>;
}

interface TraitEntry { key: string; post: DiscretePosterior; sports: Record<string, string[]> }
/** Per game state, each trait's last posterior and the key it was made under. */
const cache = new WeakMap<GameState, Map<string, TraitEntry>>();
const TRAIT_BY_ID = new Map(DISCRETE_TRAITS.map((t) => [t.id, t]));

/** The prior for a visiting ram "from down south": one fantasy gene he may carry (1 in 4 of the unseen ones do). */
export const SOUTHERN_CARRIER_FREQ = 1 / 7; // 2q/(1+q) = 0.25: a carrier chance of one in four, given he shows nothing

function individuals(state: GameState, rare?: DiscreteTrait, found?: Record<string, string[]>): Individual[] {
  const locus = rare?.loci[0];
  return Object.values(state.sheep).map((s) => {
    // A bought-in sheep's breed is on its tag, so the farmer knows the allele frequencies its breed runs on.
    const priorFreq: Record<string, number[]> = s.breed && s.breed !== "farm" ? { ...breedFreqs(s.breed) } : {};
    // A ram "from down south": the drover said he might carry one fantasy gene.
    if (s.southern) priorFreq[s.southern] = [1 - SOUTHERN_CARRIER_FREQ, SOUTHERN_CARRIER_FREQ];
    // A known sport counts as a founder for its gene: whatever its parents' records say, it is where the gene started.
    const sport = locus !== undefined && (!!state.knownSports?.[s.id]?.includes(locus) || !!found?.[s.id]?.includes(locus));
    return {
      id: s.id, dam: sport ? null : s.dam, sire: sport ? null : s.sire, phenotype: s.phenotype, tested: s.tested,
      ...(Object.keys(priorFreq).length ? { priorFreq } : {}),
    };
  });
}

/**
 * What every trait's posterior depends on (the pedigree: seed, season, which sheep are on the records), and the vet tests per locus.
 * One pass, no allocation per sheep: this runs on every marginal read. (Not `nextId`: market stock takes ids without joining the records.)
 */
function knowledgeBase(state: GameState): { base: string; tests: Record<string, number> } {
  let n = 0, h = 2166136261;
  const tests: Record<string, number> = {};
  for (const id in state.sheep) {
    n++;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    h = Math.imul(h ^ 44, 16777619);
    const t = state.sheep[id]!.tested;
    for (const l in t) tests[l] = (tests[l] ?? 0) + 1;
  }
  return { base: `${state.seed}:${state.season}:${n}:${h >>> 0}`, tests };
}

/** A trait's key: the pedigree, its own loci's tests, and for a rare gene the sheep known to be sports for it. */
function traitKey(state: GameState, t: DiscreteTrait, kb: { base: string; tests: Record<string, number> }): string {
  let k = kb.base;
  for (const l of t.loci) k += `:${kb.tests[l] ?? 0}`;
  if (RARE_TRAITS.includes(t)) {
    const l = t.loci[0]!;
    for (const id in state.knownSports ?? {}) if (state.knownSports![id]!.includes(l)) k += `:${id}`;
  }
  return k;
}

/**
 * The records contradict each other at a rare gene: some lamb has a gene its parents' records say neither can pass on
 * (a brand-new mutation, a sport). Find the oldest sheep the records first fail at, one at a time (the first prefix of
 * the pedigree, in birth order, that is inconsistent ends in a lamb whose parents' evidence conflicts), and call it a
 * sport for this gene. Pure: returns the sports it found (sheep id -> loci), on top of `state.knownSports`. Gives up
 * (leaving the rest to the caller's fallback) when the first failure is a founder, or after a dozen sports.
 */
function findSports(state: GameState, trait: DiscreteTrait): Record<string, string[]> {
  const locus = trait.loci[0]!;
  const found: Record<string, string[]> = {};
  const sorted = (): Individual[] => individuals(state, trait, found).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  for (let round = 0; round < 12; round++) {
    const inds = sorted();
    if (isConsistent(species.map, trait, inds)) break;
    // Smallest prefix that is inconsistent (inconsistency only grows with more sheep): binary search.
    let lo = 1, hi = inds.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (isConsistent(species.map, trait, inds.slice(0, mid))) lo = mid + 1; else hi = mid;
    }
    const culprit = inds[lo - 1]!;
    if (culprit.dam === null && culprit.sire === null) break; // a founder can't be a sport: give up, the caller falls back
    found[culprit.id] = [...(found[culprit.id] ?? []), locus];
  }
  return found;
}

/** Is this the inference engine's "the records can't all be true" error (as opposed to a bug)? */
const isContradiction = (e: unknown): boolean => e instanceof Error && /no consistent genotype assignment/.test(e.message);

const SAMPLE_OPTS = { samples: 300, burnIn: 50 };

/** One trait's posterior from the records. Pure: sports found on the way (rare genes) come back in `sports`. */
function makeTrait(state: GameState, t: DiscreteTrait): { post: DiscretePosterior; sports: Record<string, string[]> } {
  const opts = { ...SAMPLE_OPTS, seed: state.seed * 31 + state.season };
  const sports: Record<string, string[]> = {};
  if (!RARE_TRAITS.includes(t)) return { post: posteriorDiscrete(species.map, t, individuals(state), opts), sports };
  // A rare allele can't be sampled by the Gibbs chain (a carrier parent with many plain lambs traps it): draw exact samples
  // (`exact`; more of them, since the forecast reads small chances from them), and where the pedigree is too wide for that, start
  // the chain at the typical state (`initByPrior`).
  const rareOpts = { ...opts, samples: 1000, initByPrior: true, exact: true };
  // A rare gene can contradict the records (a sport): never throw on that, find the sports and treat them as founders.
  // (Any other error is a bug and is not swallowed.)
  try {
    return { post: posteriorDiscrete(species.map, t, individuals(state, t), rareOpts), sports };
  } catch (e) {
    if (!isContradiction(e)) throw e;
    const found = findSports(state, t);
    for (const [id, loci] of Object.entries(found)) sports[id] = [...new Set([...(sports[id] ?? []), ...loci])];
    try {
      if (!Object.keys(found).length) throw e; // nothing found to change: go straight to the fallback
      return { post: posteriorDiscrete(species.map, t, individuals(state, t, found), rareOpts), sports };
    } catch (e2) {
      if (!isContradiction(e2)) throw e2;
      // Last resort: the pedigree can't be trusted for this gene at all, so every sheep stands alone (and if even that
      // contradicts a sheep's own tests, only what it looks like is kept).
      const lone = individuals(state, t, found).map((i) => ({ ...i, dam: null, sire: null }));
      try { return { post: posteriorDiscrete(species.map, t, lone, rareOpts), sports }; }
      catch (e3) {
        if (!isContradiction(e3)) throw e3;
        return { post: posteriorDiscrete(species.map, t, lone.map((i) => ({ ...i, tested: {} })), rareOpts), sports };
      }
    }
  }
}

/**
 * Posteriors for the discrete traits. Each trait is made when first read and kept until the pedigree, its own loci's tests or (a
 * rare gene) its known sports change, so a vet test of one gene leaves the others alone. Every trait's sampler is seeded from the
 * season, so a trait made later reads the same as one made with the rest. `force` remakes every trait.
 */
export function posteriors(state: GameState, force = false): Posteriors {
  const kb = knowledgeBase(state);
  let traits = cache.get(state);
  if (!traits) cache.set(state, (traits = new Map()));
  const entry = (t: DiscreteTrait): TraitEntry => {
    const key = traitKey(state, t, kb);
    const hit = traits!.get(t.id);
    if (hit && hit.key === key) return hit;
    const made = { key, ...makeTrait(state, t) };
    traits!.set(t.id, made);
    return made;
  };
  if (force) for (const t of DISCRETE_TRAITS) { traits.delete(t.id); entry(t); }
  return {
    key: kb.base,
    byTrait: { get: (id) => { const t = TRAIT_BY_ID.get(id); return t ? entry(t).post : undefined; } },
    get sports() {
      const out: Record<string, string[]> = {};
      for (const t of RARE_TRAITS) for (const [id, loci] of Object.entries(entry(t).sports)) out[id] = [...new Set([...(out[id] ?? []), ...loci])];
      return out;
    },
  };
}

/** Marginal genotype distribution at one locus (genotype string -> p). Internal: never display the keys. */
export function marginal(state: GameState, sheepId: string, locus: string): Record<string, number> {
  const trait = DISCRETE_TRAITS.find((t) => t.loci.includes(locus));
  if (!trait) throw new Error(`unknown locus ${locus}`);
  return posteriors(state).byTrait.get(trait.id)!.marginals[sheepId]?.[locus] ?? {};
}

/**
 * A pigment channel's genotype class for a sheep: "hk" = h genes with two "+" copies and k genes with one.
 * Dose = 2h + k; a lamb gets h + (0..k) doses from this parent. Internal keys: "00" "01" "02" "10" "11" "20".
 */
export type ChannelClass = "00" | "01" | "02" | "10" | "11" | "20";

/** Distribution over a gene's classes: channel classes, or genotype strings for a single locus. Internal. */
export function geneDist(state: GameState, sheepId: string, gene: GeneId): Record<string, number> {
  if (!isChannel(gene)) return marginal(state, sheepId, gene);
  const post = posteriors(state).byTrait.get(gene)!;
  const jm = post.jointMarginals[sheepId];
  const out: Record<string, number> = {};
  if (!jm) return out;
  for (const [j, p] of jm) {
    const joint = post.support.all[j]!;
    let h = 0, k = 0;
    for (const [a, b] of joint) { if (a === 1 && b === 1) h++; else if (a !== b) k++; }
    const key = `${h}${k}`;
    out[key] = (out[key] ?? 0) + p;
  }
  return out;
}

export function entropyBits(ps: Iterable<number>): number {
  let h = 0;
  for (const p of ps) if (p > 1e-12) h -= p * Math.log2(p);
  return Math.max(0, h);
}

/**
 * Per posterior sample, the chance that one lamb of dam × sire shows each phenotype of `traitId`
 * (phenotype -> per-sample probabilities). Sample-aligned, so traits can be combined sample by sample.
 */
export function lambOutcomesBySample(state: GameState, traitId: string, damId: string, sireId: string): Record<string, Float64Array> {
  const post = posteriors(state).byTrait.get(traitId)!;
  // A pure function of the posterior and the pair: kept per posterior (the farmer weighs the same pairs many times a season).
  // Callers only read the arrays.
  let memo = bySampleMemo.get(post);
  if (!memo) bySampleMemo.set(post, (memo = new Map()));
  const mk = `${damId}|${sireId}`;
  const hit = memo.get(mk);
  if (hit) return hit;
  const res = outcomesBySample(post, damId, sireId);
  memo.set(mk, res);
  return res;
}

const bySampleMemo = new WeakMap<DiscretePosterior, Map<string, Record<string, Float64Array>>>();

function outcomesBySample(post: DiscretePosterior, damId: string, sireId: string): Record<string, Float64Array> {
  const { all, loci } = post.support;
  const di = post.ids.indexOf(damId), si = post.ids.indexOf(sireId);
  const n = post.samples.length;
  const out: Record<string, Float64Array> = {};
  if (di < 0 || si < 0) return out;
  const phen = all.map((j) => jointPhenotype(post.trait, loci, j));
  const memo = new Map<number, Record<string, number>>();
  post.samples.forEach((s, k) => {
    const key = s[di]! * all.length + s[si]!;
    let dist = memo.get(key);
    if (!dist) {
      dist = {};
      const d = all[s[di]!]!, m = all[s[si]!]!;
      for (let c = 0; c < all.length; c++) { const p = jointTransmission(all[c]!, d, m); if (p > 0) dist[phen[c]!] = (dist[phen[c]!] ?? 0) + p; }
      memo.set(key, dist);
    }
    for (const [ph, p] of Object.entries(dist)) (out[ph] ??= new Float64Array(n))[k] = p;
  });
  return out;
}

/** Per posterior sample, the probability that one lamb of dam × sire shows `phenotype` for `traitId`. */
export function lambChanceBySample(state: GameState, traitId: string, damId: string, sireId: string, phenotype: string): Float64Array {
  const n = posteriors(state).byTrait.get(traitId)!.samples.length;
  return lambOutcomesBySample(state, traitId, damId, sireId)[phenotype] ?? new Float64Array(n);
}

export interface Fact {
  /** The gene id (W, red, yellow, blue, Dl, S, P). Kept as `locus` for older callers. */
  locus: GeneId;
  /** Short human label for the hidden thing, e.g. "hidden colour", "red". */
  label: string;
  /** Plain sentence. */
  text: string;
  /** 0..1 confidence in the statement. */
  confidence: number;
  /** True when the genotype is pinned with certainty. */
  certain: boolean;
  /** Internal genotype string (or channel class) when certain. Never display. */
  genotype: string | null;
}

/** How to talk about each single-locus gene: its hidden (recessive) allele and the three cases. */
export const LOCUS_WORDS: Record<"W" | "Dl" | "S" | "P", { label: string; recessive: string; carrier: string; none: string; homo: string }> = {
  W: { label: "hidden colour", recessive: "w", carrier: "hides colour under the white", none: "pure white, no hidden colour", homo: "shows its colour" },
  Dl: { label: "pale", recessive: "d", carrier: "carries a pale copy", none: "no pale copy", homo: "pale (pastel)" },
  S: { label: "spots", recessive: "s", carrier: "carries spots", none: "no spotting copy", homo: "spotted" },
  P: { label: "horns", recessive: "p", carrier: "carries horns", none: "no horn copy", homo: "horned" },
};

/** Short labels per gene (the card's one-line "what you know", discovery headings, vet tests). */
export const GENE_LABEL: Record<GeneId, string> = {
  W: "hidden colour", red: "red", yellow: "yellow", blue: "blue", Dl: "pale", S: "spots", P: "horns",
  ST: "steel wool", CL: "cloud wool", GW: "glow-worm wool", PA: "pāua wool", PO: "pōhutukawa wool", SO: "southerly wool",
};

const DOSE_WORD = ["no", "one", "two", "three", "four"];

/** What a pigment class means for the lambs, in words (no numbers beyond "one"/"two"). */
export function channelClassWords(c: Channel, cls: string): string {
  switch (cls) {
    case "00": return `no ${c} paint`;
    case "01": return `passes a ${c} dose to about half its lambs`;
    case "02": return `passes up to two ${c} doses (none, one or two)`;
    case "10": return `passes one ${c} dose to every lamb`;
    case "11": return `passes one or two ${c} doses to every lamb`;
    case "20": return `passes two ${c} doses to every lamb`;
    default: return `${c}: unknown`;
  }
}

function qualifier(p: number, certain: boolean): string {
  return certain ? "" : p > 0.85 ? "almost certainly " : p > 0.6 ? "probably " : "";
}

function channelFact(ph: Phenotype, gene: Channel, dist: Record<string, number>): Fact {
  const best = Object.entries(dist).sort((a, b) => b[1] - a[1])[0] ?? ["00", 0];
  const [cls, p] = best;
  const certain = p > 0.999;
  const label = GENE_LABEL[gene];
  const base = { locus: gene, label, certain, genotype: certain ? cls : null };
  if (p >= 0.6) return { ...base, text: `${qualifier(p, certain)}${channelClassWords(gene, cls)}`, confidence: p };
  const seen = ph[gene];
  if (seen !== undefined) {
    // A coloured sheep: the dose shows, but not how it will pass on (two doses: one each, or both on one gene).
    const d = Number(seen);
    return { ...base, text: `${DOSE_WORD[d] ?? d} ${gene} dose${d === 1 ? "" : "s"}; how they pass on is unknown`, confidence: p };
  }
  const pAny = 1 - (dist["00"] ?? 0);
  if (pAny > 0.85) return { ...base, text: `${qualifier(pAny, false)}hides ${gene} paint under the white`, confidence: pAny };
  return { ...base, text: `${label}: unknown`, confidence: p };
}

function locusFact(gene: "W" | "Dl" | "S" | "P", dist: Record<string, number>): Fact {
  const words = LOCUS_WORDS[gene];
  const l = species.map.loci.get(gene)!;
  const rec = words.recessive;
  const dom = l.alleles.find((a) => a !== rec)!;
  // Genotype strings list the allele with the lower index first (index 0 is the hidden one for all four).
  const het = `${rec}/${dom}`;
  const cases: ["homo" | "carrier" | "none", number, string][] = [
    ["homo", dist[`${rec}/${rec}`] ?? 0, `${rec}/${rec}`], ["carrier", dist[het] ?? dist[`${dom}/${rec}`] ?? 0, het], ["none", dist[`${dom}/${dom}`] ?? 0, `${dom}/${dom}`],
  ];
  const best = cases.sort((a, b) => b[1] - a[1])[0]!;
  const certain = best[1] > 0.999;
  const text = best[1] < 0.6 && !certain ? `${words.label}: unknown` : `${qualifier(best[1], certain)}${words[best[0]]}`;
  return { locus: gene, label: words.label, text, confidence: best[1], certain, genotype: certain ? best[2] : null };
}

/** The three cases of a rare gene's genotype for a sheep: its distribution as none / one copy / two copies of the rare allele. */
export function rareCases(def: RareDef, dist: Record<string, number>): { none: number; one: number; two: number; keys: [string, string, string] } {
  const [c, m] = species.map.loci.get(def.locus)!.alleles as [string, string];
  const keys: [string, string, string] = [`${c}/${c}`, `${c}/${m}`, `${m}/${m}`];
  return { none: dist[keys[0]] ?? 0, one: dist[keys[1]] ?? 0, two: dist[keys[2]] ?? 0, keys };
}

/** Chance a sheep carries (or shows) a rare gene: at least one copy of the rare allele. */
export function rareCarrierChance(state: GameState, sheepId: string, locus: string): number {
  const def = rareOfLocus(locus);
  if (!def) return 0;
  const c = rareCases(def, marginal(state, sheepId, locus));
  return c.one + c.two;
}

/**
 * What the farm's records say about one rare gene of a sheep, in words; null when the sheep has no posterior. `kind`:
 * "shows" (the wool is on the sheep, or a dominant gene it has), "carrier" (a hidden copy), "clear" (no copy), "maybe" (can't tell).
 */
export type RareFact = Fact & { kind: "shows" | "carrier" | "clear" | "maybe" };

export function rareFact(state: GameState, s: Sheep, def: RareDef): RareFact | null {
  const dist = marginal(state, s.id, def.locus);
  if (!Object.keys(dist).length) return null;
  const c = rareCases(def, dist);
  const wool = def.name.toLowerCase(), copy = `${def.short} wool`;
  const mk = (kind: "shows" | "carrier" | "clear" | "maybe", text: string, p: number, certain: boolean, genotype: string | null) =>
    ({ locus: def.locus as GeneId, label: GENE_LABEL[def.locus as GeneId], text, confidence: p, certain, genotype: certain ? genotype : null, kind });
  const carry = c.one + c.two;
  const cases: [number, string][] = [[c.none, c.keys[0]], [c.one, c.keys[1]], [c.two, c.keys[2]]];
  const [bp, bg] = cases.sort((a, b) => b[0] - a[0])[0]!;
  const certain = bp > 0.999;
  const q = qualifier(bp, certain);
  // "Clear" needs real confidence (four in five or better): a one in four chance of a hidden copy is a "maybe", not "no copy".
  const clear = c.none >= 0.8;
  if (def.dominant) {
    if (carry >= 0.6) return mk("shows", `${q}has ${wool}`, carry, certain, bg);
    if (clear) return mk("clear", `${q}has no ${def.short} copy`, c.none, certain, bg);
    return mk("maybe", `may have ${wool}`, carry, false, null);
  }
  if (bg === c.keys[2] && bp >= 0.6) {
    const hidden = s.phenotype[def.id] === undefined; // pāua under a dull fleece
    return mk("shows", `${q}has ${wool}${hidden ? ", hidden by a dull fleece" : ""}`, bp, certain, bg);
  }
  if (bg === c.keys[1] && bp >= 0.6) return mk("carrier", `${q}carries a hidden ${copy} copy`, bp, certain, bg);
  if (clear) return mk("clear", `${q}has no ${copy} copy`, c.none, certain, bg);
  return mk("maybe", `may carry a hidden ${copy} copy`, carry, false, null);
}

/**
 * Rare-wool facts for a sheep. By default only the interesting ones: a wool it shows, a carrier the records prove
 * or make likely (a one in five chance or better). With `all`, every gene (the vet's screen result lists them all).
 */
export function rareFactsFor(state: GameState, sheepId: string, all = false): RareFact[] {
  const s = state.sheep[sheepId];
  if (!s) return [];
  const out: RareFact[] = [];
  for (const def of RARE) {
    const f = rareFact(state, s, def);
    if (!f) continue;
    if (!all && (f.kind === "clear" || (f.kind === "maybe" ? f.confidence < 0.2 : false))) continue;
    out.push(f);
  }
  return out;
}

export function factsFor(state: GameState, sheepId: string): Fact[] {
  const s = state.sheep[sheepId];
  if (!s) return [];
  const facts: Fact[] = [];
  for (const gene of GENES) {
    const dist = geneDist(state, sheepId, gene);
    if (!Object.keys(dist).length) continue;
    facts.push(isChannel(gene) ? channelFact(s.phenotype, gene, dist) : locusFact(gene as "W" | "Dl" | "S" | "P", dist));
  }
  return [...facts, ...rareFactsFor(state, sheepId)];
}

/** Compare current certainties with what the player already knew; mint discovery cards for new ones. */
export function updateDiscoveries(state: GameState): Discovery[] {
  const fresh: Discovery[] = [];
  // Sports are found while the posteriors are made (a pure read); this is where the farm records them.
  for (const [id, loci] of Object.entries(posteriors(state).sports)) {
    const known = (state.knownSports ??= {});
    known[id] = [...new Set([...(known[id] ?? []), ...loci])];
  }
  const ids = Object.keys(state.sheep).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  for (const id of ids) {
    const s = state.sheep[id]!;
    // Everything learned about one sheep at once goes on a single card, so a big season reads as a few
    // cards rather than a dozen.
    const learned: Fact[] = [];
    for (const f of factsFor(state, id)) {
      if (!f.certain || !f.genotype) continue;
      const prev = state.known[id]?.[f.locus];
      if (prev === f.genotype) continue;
      state.known[id] = { ...(state.known[id] ?? {}), [f.locus]: f.genotype };
      // Only celebrate facts that are not obvious from the sheep's own look (i.e. came from relatives or tests).
      if (isObvious(s.phenotype, f.locus, f.genotype)) continue;
      if (state.market.includes(id) && !state.flock.includes(id)) continue;
      learned.push(f);
    }
    if (!learned.length) continue;
    // Lead with the most exciting fact (blue = the road to true blue), so the card's heading fits.
    learned.sort((a, b) => GENE_ORDER.indexOf(a.locus) - GENE_ORDER.indexOf(b.locus));
    const card: Discovery = {
      id: `d${state.discoveries.length + 1}`, season: state.season, sheep: id, locus: learned[0]!.locus,
      loci: learned.map((f) => f.locus),
      text: `${s.name} ${joinAnd(learned.map((f) => withVerb(f.text)))}.`,
    };
    state.discoveries.push(card);
    state.stats.discoveries += 1;
    fresh.push(card);
  }
  fresh.push(...sportCards(state));
  return fresh;
}

/** A card for every sport the records have found and that has no card yet: "Clover is a sport, a brand-new mutation!" */
function sportCards(state: GameState): Discovery[] {
  const out: Discovery[] = [];
  for (const [id, loci] of Object.entries(state.knownSports ?? {})) {
    const s = state.sheep[id];
    if (!s) continue;
    for (const locus of loci) {
      if (state.discoveries.some((d) => d.kind === "sport" && d.sheep === id && d.locus === locus)) continue;
      const def = rareOfLocus(locus);
      const card: Discovery = {
        id: `d${state.discoveries.length + 1}`, season: state.season, sheep: id, locus, loci: [locus], kind: "sport",
        text: `${s.name} is a sport, a brand-new mutation! Nobody in the family had a ${def?.short ?? "rare"} wool gene before.`,
      };
      state.discoveries.push(card);
      state.stats.discoveries += 1;
      addLog(state, `${s.name} is a sport, a brand-new mutation!`);
      out.push(card);
    }
  }
  return out;
}

const GENE_ORDER: GeneId[] = ["blue", "W", "red", "yellow", "Dl", "S", "P", "ST", "CL", "GW", "PA", "PO", "SO"];

/** "no spotting copy" → "has no spotting copy", "horned" → "is horned"; "carries …" stays. */
function withVerb(t: string): string {
  const v = /^(no |two |one |three |four )/.test(t) ? `has ${t}` : /^(pure |horned|spotted|pale)/.test(t) ? `is ${t}` : t;
  return v.replace(", no hidden colour", " with no hidden colour"); // no stray comma inside a joined list
}

function joinAnd(xs: string[]): string {
  return xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** A fact anyone could read off the sheep itself (no discovery card for it). */
function isObvious(ph: Record<string, string | number>, gene: GeneId, genotype: string): boolean {
  const coloured = ph["white"] !== "white";
  if (isRareGene(gene)) {
    // A rare wool on the sheep itself is plain to see, and "no copy" isn't worth a card; only hidden carriers are news.
    const def = rareOfLocus(gene)!;
    const [c, m] = species.map.loci.get(gene)!.alleles as [string, string];
    return genotype === `${c}/${c}` || (genotype === `${m}/${m}` && ph[def.id] === def.id) || (def.dominant && ph[def.id] === def.id);
  }
  switch (gene) {
    case "P": return genotype === "p/p";
    case "S": return coloured && genotype === "s/s";
    case "W": return coloured && genotype === "w/w";
    case "Dl": return coloured && genotype === "d/d";
    // A coloured sheep shows its dose; only two doses leave the split (one each, or both on one gene) open.
    case "red": case "yellow": case "blue": return coloured && Number(ph[gene]) !== 2;
    default: return false;
  }
}
