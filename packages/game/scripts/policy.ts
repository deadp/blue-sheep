/**
 * A greedy farmer that plays the whole game through the public core API.
 * The "brain" decides how the farmer knows things: the oracle reads true genomes,
 * the blind brain uses only knowledge-limited forecasts.
 */
/*
 * Goal behaviour (chapter goals, DESIGN-v3 §10.1; only what the chapter card and forecasts show a player):
 * ch3 (no true blue lamb yet): mating, keeps and market buys chase a true blue lamb as in ch1; the best sheep goes to the fair when it is held (ribbon).
 * ch4 (no fantasy fleece yet): rare chance in matings weighs double, rare-wool sheep and likely carriers are kept harder; sheep that
 * score well in the coming fair's category are kept until a 1st is won; visiting rams are screened before the hire (blind.ts rareScreens).
 */
/*
 * Diagnostics (env vars): PROF=1 phase timings, MONEY=1 coin sources per season,
 * ORDERS=1 order outcomes per seed, PLANS=1 matings per season, FLOCK=1 final flock with true genotypes,
 * LEDGER=1 median coins by source over the run, CHAPLOG=1 the chapter's progress line each season, GOLDLOG=1 the Golden Fleece pieces at each show of the last chapter, PERSEED=1 one line per seed, UPACT=N buy farm improvements
 * only from act N, NOCARE=1 never greet or treat, NODOGS=1 never buy dogs or the cat, NORARE=1 never chase rare wools
 * (no rare-gene screens, no rare weighting in matings or keeps: the pre-Phase-6 farmer), CONTINUE=1 play on after the Golden Fleece
 * ending (to time the first rare fleece beyond it). blind.ts/oracle.ts also take SEEDS=n and FROM=first seed.
 *
 * The last chapter (ch5, the Golden Fleece): keep the last sheep of each rainbow colour, mate and buy for the missing colours, keep a
 * rare fleece in the store, queue a Signature knit and enter the collection. Not tuned (Phase 7 step C).
 */
import {
  acceptOrder, advanceSeason, buyPrice, buySheep, canBreed, currentAct, enterFair, enterGolden, forecastGoldenFleece, goldenFleeceStatus, goldenOpen,
  rainbowFamilies, RAINBOW, GOLDEN_MIN_I, enterShowItem, showSheepScore, sheepClass, showSheepEntrants, showItemEntrants, flockSheep,
  forecastOrder, isAdult, isEnding, lambRoom, markEndingShown, newGame, pedigreeOf, planMating, ramAvailable, RAM_CAPACITY,
  sellSheep, sheepValue, MAX_AGE, MARKET_RAINBOW_ACT, hireVisitingRam, ageOf, buyUpgrade, upgradeBlocked, upgradeDef, greetAnimal, giveTreat, treatBlocked,
  ownedPets, birdsHere, keaCandidates, keaBlocked, keaWreckChance, offerToKea, fondnessOf, hasUpgrade, brushAnimal, woolOf, FINE_REF, feedPerHead, isShearingSeason, rareWoolOf,
  allSources, craftOn, demandLevel, forecastJob, itemKey, itemPrice, itemsOf, jobsOf, lotPrice, patternsOf, queueJob, rawKey, sellItem, sellLot, storeCap, storeOf,
  RARE_SCREEN_FEE, screenOpen, vetScreen, wasScreened, ITEM_TYPES_FOR_CH2,
  type GameState, type Order, type Sheep, type UpgradeId,
} from "../src/core/index.js";

import { kindsStillNeeded } from "../src/simstats.js";

/** Coins to keep back in a non-shearing season: feed is due every season but wool only pays in shearing seasons. */
export function feedReserve(g: GameState): number {
  return isShearingSeason(g.season) ? 0 : Math.ceil(feedPerHead(g.season) * g.flock.length);
}

export interface CrossDist {
  /** Chance a lamb is true blue, and full (not pale) blue of any strength (the registry's blue). */
  trueBlue: number;
  blue: number;
  /** Chance a lamb fits a colour order's colour. */
  pOrder(o: Order): number;
  horns: Record<string, number>;
  learnBits?: number;
  /** Chance a lamb shows a visible colour (not white on top, I >= 0.3): chapter index 1's goal (absent: unknown to this brain). */
  visible?: number;
  /** Chance a lamb shows any rare wool (the blind brain's forecast; the oracle leaves it out). */
  rare?: number;
  /** Chance a lamb stands for each rainbow family at the Golden Fleece's strength (absent: unknown to this brain). */
  rainbow?: Record<string, number>;
  /** Chance a lamb shows each rainbow family at any strength: a step toward that colour (absent: unknown to this brain). */
  near?: Record<string, number>;
}
/** Expected copies (as the brain knows them): blue "+" (0..4), colour "w" (0..2), red + yellow "+" (0..8). */
export interface Doses { blue: number; w: number; ry: number }

export interface Brain {
  name: string;
  cross(g: GameState, ewe: string, ram: string): CrossDist;
  /** Expected copies of blue paint, hidden colour and red/yellow paint. */
  doses(g: GameState, s: Sheep): Doses;
  /** Optional: spend on vet tests. */
  vet?(g: GameState): void;
  /** Optional: how likely a sheep carries (or shows) a rare wool gene, summed over the six genes, as the brain knows it. */
  carrier?(g: GameState, s: Sheep): number;
}

/** Revenue by source in year 3 (seasons 8 to 11): "raw", "orders", "fair" and one entry per item kind. */
export type Revenue = Record<string, number>;
export interface RunResult { y3?: Revenue; y34?: Revenue; ledger: Record<string, number>; seed: number; /** Season each chapter (core index) began, -1 never. */ actSeason: number[]; endSeason: number | null; finalAct: number; money: number[]; stuck: string; firstTrueBlue: number | null;
  /** The season (cumulative) of the first shearing that took a rare-wool fleece, and of the first lamb born showing one. */
  firstFantasy: number | null; firstRareLamb: number | null }

const fin = (s: Sheep) => Number(s.phenotype["fineness"]);

/** A sheep that shows a colour as chapter index 1 reads it: not white on top, at I >= 0.3. */
const showsColour = (s: Sheep): boolean => s.phenotype["white"] !== "white" && woolOf(s).family !== "white" && woolOf(s).intensity >= 0.3;
/** Chapter index 1 still wants a farm-bred lamb that shows a colour (the chapter card's progress line says so). */
const wantsColour = (g: GameState): boolean => g.act === 1 && !Object.values(g.sheep).some((s) => s.dam !== null && showsColour(s));

/** Ch4's fineness pull: only wool coarser than this costs anything, finer is no use. */
const FINE_ENOUGH = 24;
const coarse = (x: number) => Math.max(0, x - FINE_ENOUGH);

/** When the farmer starts building the Golden Fleece's rainbow: when the market starts offering missing colours (RAINBOW_FROM=n). */
const RAINBOW_FROM = Number(process.env["RAINBOW_FROM"] ?? MARKET_RAINBOW_ACT);

/** How many flock sheep stand for a rainbow family at the Golden Fleece's strength. */
function rainbowCount(g: GameState, fam: string): number {
  return flockSheep(g).filter((x) => rainbowFamilies(x).includes(fam)).length;
}

/** Rainbow families no flock sheep stands for yet, and those only one sheep stands for (never sell that one). */
function rainbowGaps(g: GameState): { missing: Set<string>; only: Map<string, string>; weak: Set<string>; youngest: Set<string> } {
  const by = new Map<string, string[]>();
  for (const s of flockSheep(g)) for (const f of rainbowFamilies(s)) by.set(f, [...(by.get(f) ?? []), s.id]);
  const missing = new Set(RAINBOW.filter((f) => !by.has(f)));
  const only = new Map<string, string>();
  for (const [f, ids] of by) if (ids.length === 1) only.set(ids[0]!, f);
  // A colour is secure with two sheep, one of them young enough to see out the next few shows; otherwise breed its replacement
  // now (the rainbow is judged on the living flock on show day). The youngest of each colour is the one to keep.
  const weak = new Set<string>(), youngest = new Set<string>();
  for (const [f, ids] of by) {
    const ages = ids.map((id) => ageOf(g.sheep[id]!, g.season));
    if (ids.length < 2 || Math.min(...ages) >= MAX_AGE - 8) weak.add(f);
    youngest.add(ids[ages.indexOf(Math.min(...ages))]!);
  }
  return { missing, only, weak, youngest };
}

/** The paints that mix into each rainbow colour (a sheep of one of them can parent the colour). */
const MIX: Record<string, string[]> = { red: ["red"], orange: ["orange", "red", "yellow"], yellow: ["yellow", "orange", "green"], green: ["green", "yellow", "blue"], blue: ["blue"], purple: ["purple", "red", "blue"] };

/**
 * How useful a sheep's wool is as a parent for a missing rainbow colour: 1 for a strong sheep of that colour, less when pale or weak
 * or only one of the paints that mix into it.
 */
function rainbowParent(s: Sheep, missing: Set<string>): number {
  const w = woolOf(s);
  let best = 0;
  for (const f of missing) {
    if (!(MIX[f] ?? []).includes(w.family)) continue;
    const own = w.family === f ? 1 : 0.5;
    best = Math.max(best, own * Math.min(1, w.intensity / GOLDEN_MIN_I) * (w.dilute ? 0.5 : 1));
  }
  return best;
}

/** How much a sheep's genes help towards true blue: blue paint and hidden colour help; red and yellow paint muddy it. */
function blueValue(d: Doses): number {
  return d.blue * 2 + d.w * 1.2 - d.ry * 1.2;
}

/** Chapter goals the farmer pursues (as the chapter card shows them): no true blue lamb yet (ch1 to 3), no fantasy fleece yet (ch4 on). */
const wantsTrueBlue = (g: GameState): boolean => g.act <= 1 || (g.act <= 3 && g.stats.bluesBorn < 1);
const wantsFantasy = (g: GameState): boolean => g.act >= 4 && g.stats.firstFantasyFleeceSeason === null && !process.env["NORARE"];
/** A rare fleece is still wanted: chapter index 4's first one, or the Golden Fleece's rare piece once no sheep shows one. */
const wantsRare = (g: GameState): boolean => (g.act === 4 && g.stats.firstFantasyFleeceSeason === null) || (g.act >= 5 && !flockSheep(g).some((x) => rareWoolOf(x)));
/** Ch4 still needs a first place at the fair: the show score counts for the upcoming category. */
const wantsFirst = (g: GameState): boolean => g.act === 4 && g.stats.fairsWon - g.actStart.fairsWon < 1;

/** True when no sheep in the flock carries blue paint, as far as the farmer knows: bring a blue carrier in. */
function flockLacksBlue(g: GameState, b: Brain): boolean {
  return wantsTrueBlue(g) && flockSheep(g).every((x) => b.doses(g, x).blue < 0.3);
}

/** How much the farmer wants to keep a sheep. */
function keepValue(g: GameState, b: Brain, s: Sheep): number {
  const act = g.act;
  const w = woolOf(s);
  const d = b.doses(g, s);
  let v = act <= 4 ? blueValue(d) : blueValue(d) * 0.3;
  if (d.blue >= 0.3 && act <= 4 && flockLacksBlue(g, b)) v += 6;
  if (w.name === "blue") v += act >= 5 ? 0 : 6; // the last chapter wants one blue among six colours, not a blue flock
  if (w.trueBlue) v += act >= 5 ? 0 : 4;
  if (wantsColour(g)) v += (showsColour(s) ? 6 : 0) + d.w * 2; // a coloured sheep or a hidden-colour carrier can give the chapter's lamb
  if (act >= 2) v += act >= 4 ? -coarse(fin(s)) * 1.2 : (FINE_REF - fin(s)) * 0.6;
  if (act === 4 && w.name === "blue") v += 8; // blue sheep win colour classes: never trade them for finer non-blues
  if (act >= 4) v -= s.inbreeding * 30;
  if ((act === 3 || wantsFirst(g)) && g.unlocks.includes("fair") && sheepClass(g).id !== "rare") { const sc = showSheepScore(g, s, sheepClass(g)); if (sc !== null) v += sc * 1.5; }
  // The Golden Fleece (ch4 on, to prepare): every rainbow colour, never the last of one, and parents for the missing ones.
  if (act >= 4) {
    const gaps = rainbowGaps(g);
    // A strong colour counts, but only the first two of a family (a spare); a twentieth blue is no help to the rainbow.
    const fams = rainbowFamilies(s);
    if (fams.length) v += act >= 5 ? (fams.some((f) => rainbowCount(g, f) <= 2) ? 8 : -2) : 3;
    if (act >= RAINBOW_FROM && gaps.only.has(s.id)) v += 40;
    if (act >= 5 && gaps.youngest.has(s.id)) v += 12; // the youngest of a colour carries it past the old one
    if (act >= RAINBOW_FROM) v += rainbowParent(s, gaps.missing) * 8;
    if (act >= RAINBOW_FROM && gaps.missing.has(w.family) && !w.dilute) v += 6; // a soft or bright step toward a missing colour
  }
  if (s.rosettes.length) v += 1;
  // Rare wools (act 3 on, when the screen is open): a sheep showing one is worth keeping, and so is a likely carrier.
  if (act >= 3 && !process.env["NORARE"]) v += (rareWoolOf(s) ? (wantsFantasy(g) ? 10 : 6) : 0) + Math.min(1, b.carrier?.(g, s) ?? 0) * (wantsFantasy(g) ? 6 : 4);
  // The Golden Fleece's rare piece: a living sheep showing a rare wool. Never let the last one go; carriers are the next one.
  if (act >= 5 && !process.env["NORARE"]) {
    const shown = flockSheep(g).filter((x) => rareWoolOf(x));
    if (rareWoolOf(s)) v += shown.length <= 2 ? 40 : 8;
    else if (shown.length <= 1) v += Math.min(1, b.carrier?.(g, s) ?? 0) * 12;
  }
  const age = ageOf(s, g.season);
  if (age >= 18) v -= (age - 17) * 1.5;
  if (!isAdult(s, g.season)) v += 0.5;
  return v;
}

/** A mating's worth to the farmer. While hunting a true blue lamb the fineness terms are dropped: only blue counts. */
export function matingScore(g: GameState, b: Brain, ewe: Sheep, ram: Sheep, cache: Map<string, CrossDist>): number {
  const key = `${ewe.id}|${ram.id}`;
  let c = cache.get(key);
  if (!c) { c = b.cross(g, ewe.id, ram.id); cache.set(key, c); }
  const act = g.act;
  const F = pedigreeOf(g).offspringInbreeding(ewe.id, ram.id);
  // The last chapter wants one blue among six colours: blue lambs are worth little there.
  let v = (wantsTrueBlue(g) ? c.trueBlue * 10 : (c.blue * 6 + c.trueBlue * 4) * (act >= 5 ? 0.15 : 1)) + (blueValue(b.doses(g, ewe)) + blueValue(b.doses(g, ram))) / 2 * (act >= 5 ? 0.1 : 0.5);
  if (wantsTrueBlue(g) && c.learnBits) v += Math.min(2, c.learnBits);
  if (wantsColour(g)) v += (c.visible ?? 0) * 20; // any visible colour finishes the chapter: worth more than a long shot at true blue
  if (act >= 2 && !wantsTrueBlue(g)) v += act >= 4 ? -coarse((fin(ewe) + fin(ram)) / 2) * 1.5 : (FINE_REF - (fin(ewe) + fin(ram)) / 2) * 0.6;
  if (act >= 3) v -= F * (act >= 4 ? 60 : 20);
  if (act >= 3 && !process.env["NORARE"]) v += (c.rare ?? 0) * (wantsFantasy(g) || (act >= 5 && flockSheep(g).filter((x) => rareWoolOf(x)).length <= 1) ? 30 : 15);
  // The Golden Fleece: lambs of the rainbow colours still missing (and some for the ones held by a single sheep).
  if (act >= RAINBOW_FROM && c.rainbow) {
    const gaps = rainbowGaps(g), single = new Set(gaps.only.values());
    for (const f of RAINBOW) v += (c.rainbow[f] ?? 0) * (gaps.missing.has(f) ? 40 : single.has(f) || gaps.weak.has(f) ? 15 : 1);
    // Parents of a missing colour: the stronger the pair's paint for it, the closer the next generation gets.
    v += (rainbowParent(ewe, gaps.missing) + rainbowParent(ram, gaps.missing)) * 3;
    // A missing colour at any strength is a generation closer (red x yellow gives a soft orange; two soft oranges can give a strong one).
    if (c.near) for (const f of gaps.missing) v += (c.near[f] ?? 0) * 12;
  }
  for (const id of g.acceptedOrders) {
    const o = g.orders.find((x) => x.id === id);
    if (!o || o.kind === "wool" || o.kind === "item") continue;
    let p = 1;
    if (o.colour) p *= c.pOrder(o);
    if (o.horns) p *= c.horns[o.horns] ?? 0;
    if (o.sex) p *= 0.5;
    v += p * 12;
  }
  return v;
}

function manageOrders(g: GameState): void {
  if (!g.unlocks.includes("orders")) return;
  for (const o of [...g.orders]) {
    if (o.status !== "open" || g.acceptedOrders.length >= 2) continue;
    if (forecastOrder(g, o.id).pFill >= 0.5) acceptOrder(g, o.id);
  }
}

/**
 * The A&P show: the best sheep for the sheep class and the best matching item, if any, for the craft class; in the last chapter the
 * Golden Fleece collection whenever its forecast gives it a chance.
 */
function manageFair(g: GameState): void {
  if (!g.unlocks.includes("fair") || g.fair.nextSeason !== g.season) return;
  const best = showSheepEntrants(g)[0];
  if (best) enterFair(g, best.sheep.id);
  const item = showItemEntrants(g)[0];
  if (item) enterShowItem(g, item.item.id);
  if (goldenOpen(g) && !g.fair.golden && forecastGoldenFleece(g).p > 0) enterGolden(g, true);
}

const showPrize = (r: { showResults: { prize: number }[] }): number => r.showResults.reduce((t, x) => t + x.prize, 0);

function breedingEwes(g: GameState): Sheep[] {
  return flockSheep(g).filter((s) => s.sex === "ewe" && canBreed(s, g.season));
}

/** Sheep whose fleece an accepted wool order is counting on. */
function reservedForOrders(g: GameState): Set<string> {
  const out = new Set<string>();
  for (const id of g.acceptedOrders) {
    const o = g.orders.find((x) => x.id === id);
    if (o?.kind !== "wool") continue;
    for (const s of flockSheep(g)) if (fin(s) <= (o.microns ?? 0)) out.add(s.id);
  }
  return out;
}

/** What the farmer is breeding for while hunting: a visible colour in chapter index 1 (if the brain forecasts it), else true blue. */
const hunted = (g: GameState) => (c: CrossDist): number => (wantsColour(g) && c.visible !== undefined ? c.visible : c.trueBlue);

/** Best chance of the hunted lamb from crossing `x` with an opposite-sex breeder we own, as the farmer's forecast sees it. */
function bestTrueBlue(g: GameState, b: Brain, x: Sheep): number {
  let best = 0;
  for (const o of flockSheep(g)) {
    if (o.sex === x.sex || !canBreed(o, g.season)) continue;
    const [e, r] = x.sex === "ewe" ? [x, o] : [o, x];
    best = Math.max(best, hunted(g)(b.cross(g, e.id, r.id)));
  }
  return best;
}

/** How much better a market sheep's best cross is than the flock's own best (0 when it isn't worth buying). */
function complementGain(g: GameState, b: Brain, m: Sheep): number {
  const own = flockSheep(g).filter((x) => x.sex === "ewe" && canBreed(x, g.season)).flatMap((e) => flockSheep(g).filter((r) => r.sex === "ram" && canBreed(r, g.season)).map((r) => hunted(g)(b.cross(g, e.id, r.id))));
  const base = own.length ? Math.max(...own) : 0;
  const cand = bestTrueBlue(g, b, m);
  return cand > base * 1.5 + 0.03 ? cand - base : 0;
}

function manageFlock(g: GameState, b: Brain): void {
  const reserve = reservedForOrders(g);
  let boughtToScreen = false;
  const rams = () => flockSheep(g).filter((s) => s.sex === "ram");
  // Make room: every breeding ewe should be able to lamb.
  let guard = 0;
  while (g.flock.length + Math.min(breedingEwes(g).length, g.flockCap) > g.flockCap && guard++ < 30) {
    const pool = flockSheep(g).filter((s) => !reserve.has(s.id) && !(s.sex === "ram" && rams().length <= 1));
    const worst = pool.sort((x, y) => keepValue(g, b, x) - keepValue(g, b, y))[0];
    if (!worst) break;
    sellSheep(g, worst.id);
  }
  // Too many rams eat without lambing: keep at most two adult rams plus young ones.
  const adultRams = rams().filter((s) => isAdult(s, g.season)).sort((x, y) => keepValue(g, b, y) - keepValue(g, b, x));
  for (const r of adultRams.slice(3)) if (!reserve.has(r.id)) sellSheep(g, r.id);
  // Buy something better than our worst if we can afford it comfortably.
  for (const id of [...g.market]) {
    const m = g.sheep[id]!;
    const price = buyPrice(m);
    const noRam = m.sex === "ram" && rams().filter((r) => canBreed(r, g.season)).length === 0;
    if (noRam && g.money >= price) {
      if (g.flock.length >= g.flockCap) { const w = flockSheep(g).filter((s) => s.sex === "ewe" && !reserve.has(s.id)).sort((x, y) => keepValue(g, b, x) - keepValue(g, b, y))[0]; if (w) sellSheep(g, w.id); }
      if (g.flock.length < g.flockCap) { buySheep(g, id); continue; }
    }
    // The Golden Fleece: a market sheep that shows a missing rainbow colour (or a paint that mixes into one) is worth a lot.
    if (g.act >= RAINBOW_FROM && g.money >= price + 100 + feedReserve(g) && (rainbowFamilies(m).some((f) => rainbowGaps(g).missing.has(f)) || rainbowParent(m, rainbowGaps(g).missing) >= 0.25)) {
      const w = flockSheep(g).filter((s) => !reserve.has(s.id) && !rainbowGaps(g).only.has(s.id)).sort((x, y) => keepValue(g, b, x) - keepValue(g, b, y))[0];
      if (g.flock.length >= g.flockCap && w) sellSheep(g, w.id);
      if (g.flock.length < g.flockCap) { buySheep(g, id); continue; }
    }
    // A rare fleece is still wanted and no sheep on the farm is a likely carrier (all screened clean): buy one market sheep a season
    // to screen (the brain's screen comes next season); a carrier is kept, a clean one goes when room is short.
    if (b.carrier && !process.env["NORARE"] && screenOpen(g) && wantsRare(g) && !boughtToScreen && g.money >= price + 400 + feedReserve(g)
      && Math.max(0, ...flockSheep(g).map((x) => b.carrier!(g, x))) < 0.1) {
      const w = flockSheep(g).filter((s) => !reserve.has(s.id) && s.sex === m.sex).sort((x, y) => keepValue(g, b, x) - keepValue(g, b, y))[0];
      if (g.flock.length >= g.flockCap && w) sellSheep(g, w.id);
      if (g.flock.length < g.flockCap) { buySheep(g, id); boughtToScreen = true; continue; }
    }
    // Chapter index 1: no sheep on the farm shows a colour to pass on. A coloured market sheep (crossed with a hidden-colour
    // carrier) is the quickest way to a coloured lamb.
    // Short of coins, a player sells a white sheep of the same sex to make the swap.
    if (wantsColour(g) && m.dam === null && showsColour(m) && !flockSheep(g).some(showsColour)) {
      const w = flockSheep(g).filter((s) => !reserve.has(s.id) && s.sex === m.sex && !showsColour(s)).sort((x, y) => keepValue(g, b, x) - keepValue(g, b, y))[0];
      const swap = w && (g.flock.length >= g.flockCap || g.money < price + feedReserve(g));
      if (g.money + (swap ? sheepValue(w, g.season) : 0) >= price + feedReserve(g)) {
        if (swap) sellSheep(g, w.id);
        if (g.flock.length < g.flockCap) { buySheep(g, id); continue; }
      }
    }
    // Blue-hunt dead end: a flock fixed on red or short of blue can't make a true blue lamb however it mates. Bring in
    // a sheep that, crossed with someone we own, forecasts a clearly better chance of one.
    if ((wantsTrueBlue(g) || wantsColour(g)) && g.money >= price + 15 + feedReserve(g) && complementGain(g, b, m) > 0) {
      const w = flockSheep(g).filter((s) => !reserve.has(s.id) && s.sex === m.sex).sort((x, y) => keepValue(g, b, x) - keepValue(g, b, y))[0];
      if (g.flock.length >= g.flockCap && w) sellSheep(g, w.id);
      if (g.flock.length < g.flockCap) { buySheep(g, id); continue; }
    }
    if (g.money < price + 30 + feedReserve(g)) continue;
    const worst = flockSheep(g).filter((s) => !reserve.has(s.id)).sort((x, y) => keepValue(g, b, x) - keepValue(g, b, y))[0];
    const needRam = m.sex === "ram" && rams().filter((r) => canBreed(r, g.season)).length === 0;
    const needEwe = m.sex === "ewe" && flockSheep(g).filter((s) => s.sex === "ewe" && ageOf(s, g.season) < 16).length < 5;
    if (needEwe && g.flock.length < g.flockCap) { buySheep(g, id); continue; }
    const better = worst && keepValue(g, b, m) > keepValue(g, b, worst) + 2;
    if (!needRam && !better) continue;
    if (g.flock.length >= g.flockCap) { if (worst && better) sellSheep(g, worst.id); else continue; }
    buySheep(g, id);
  }
}

/**
 * Buy farm improvements in a sensible order once they're affordable with a little to spare. Dogs: the cheap
 * terrier as a stop-gap when a fox is announced early on; from act 2 the collie, then the Maremma (wolves
 * roam from act 2; bought at once when one is announced). The cat from act 2, once there is wool worth guarding.
 */
function manageUpgrades(g: GameState): void {
  if (g.act < Number(process.env["UPACT"] ?? 0)) return;
  const buy = (id: UpgradeId, spare = 40) => { if (!upgradeBlocked(g, id) && g.money >= upgradeDef(id).price + spare + feedReserve(g)) buyUpgrade(g, id); };
  const ev = g.pendingEvent?.kind;
  const dogs = () => ["terrier", "collie", "maremma"].filter((d) => hasUpgrade(g, d as UpgradeId)).length;
  if (process.env["NODOGS"]) {
    for (const id of ["paddock", "barn", "shearing", "meadow"] as const) buy(id);
    return;
  }
  // Early on, coins go to breeding and the vet: only a cheap terrier as a stop-gap when a fox is announced.
  if (ev === "fox" && !dogs()) buy("terrier", 20);
  if (ev === "wolf") buy("maremma", 10);
  if (g.act < 2) { for (const id of ["paddock", "barn"] as const) buy(id); return; }
  for (const id of ["paddock", "collie", "cat", "barn", "maremma", "shearing", "meadow"] as const) buy(id); // not the terraces or high country: see BACKLOG (Phase 8 balance)
  // The native birds (Phase 9; NOBIRDS=1 leaves them out): plantings, the nest box, the dogs' training, the bell, the traps.
  if (!process.env["NOBIRDS"]) for (const id of ["bushI", "nestBox", "bushII", "kiwiTraining", "bell", "traps"] as const) buy(id);
}


/** Bench upgrades in order of what they unlock per coin: the wheel and circle first (the spinning wheel is the bottleneck). */
const BENCH_BUY: UpgradeId[] = ["wheel", "circle", "drumCarder", "feltTable", "knitHall", "wheel2", "tableLoom", "millShare", "floorLoom", "feltSink"];

/**
 * Crafting policy (DESIGN-v3 Phase 5): auto-sell is off once crafting arrives, wool goes through the benches, finished items
 * are sold while their meter is healthy (or when cash is short), spare fleece goes raw, bench upgrades are bought with spare coins.
 * `sale(cat, coins)` books revenue by source.
 */
function manageCraft(g: GameState, sale: (cat: string, coins: number) => void): void {
  if (!craftOn(g)) return;
  const reserve = feedReserve(g);
  // The cheap knitting circle at once; the rest with a cushion (more of one while the blue hunt in act 1 needs coins).
  for (const id of BENCH_BUY) {
    const spare = id === "circle" ? 60 : g.act <= 1 ? 100 : 40;
    if (!upgradeBlocked(g, id) && g.money >= upgradeDef(id).price + spare + reserve) { buyUpgrade(g, id); break; }
  }
  // Chapter 2 wants ITEM_TYPES_FOR_CH2 kinds sold: a kind not sold yet goes to market at once, and the queue below is spread over kinds.
  // The Signature knit stays for the Golden Fleece.
  const sold = g.stats.itemTypesSold;
  const chasing = g.act <= 2;
  // Sell finished items: while the meter is healthy, when cash is short, or when they have sat for three seasons.
  for (const it of [...itemsOf(g)].sort((a, b) => b.q - a.q)) {
    if (it.kind === "signatureKnit" && g.act >= 5) continue;
    const d = demandLevel(g, itemKey(it.kind));
    const stale = g.season - it.season >= 3;
    if (d >= 0.2 || stale || g.money < reserve + 20 || (chasing && !sold.includes(it.kind))) sale(it.kind, sellItem(g, it.id));
  }
  // The Golden Fleece: one Signature knit at four stars or better, from the wool that forecasts the best quality.
  if (g.act >= 5 && patternsOf(g).includes("signatureKnit") && !goldenFleeceStatus(g).knit.met && !jobsOf(g).some((j) => j.item === "signatureKnit")) {
    let best: { key: string; q: number } | null = null;
    for (const src of allSources(g)) {
      const f = forecastJob(g, { item: "signatureKnit", source: src.key });
      if (f.ok && !f.stock && (!best || f.q0 > best.q)) best = { key: src.key, q: f.q0 };
    }
    if (best) queueJob(g, { item: "signatureKnit", source: best.key });
  }
  // Queue the best-paying jobs while the benches aren't backed up.
  for (let guard = 0; guard < 12; guard++) {
    if (jobsOf(g).length >= 14) break;
    let best: { key: string; item: string; v: number } | null = null;
    const inFlight = [...jobsOf(g).map((j) => j.item), ...itemsOf(g).map((i) => i.kind)];
    // Two jobs keep the benches busy; after that, while kinds are still missing, only a kind not sold or in the shed is queued.
    const spread = chasing && jobsOf(g).length >= 2 && kindsStillNeeded(sold, inFlight, ITEM_TYPES_FOR_CH2) > 0;
    for (const item of patternsOf(g)) {
      if (spread && (sold.includes(item) || inFlight.includes(item))) continue;
      for (const src of allSources(g)) {
        const f = forecastJob(g, { item, source: src.key });
        if (!f.ok || f.stock || f.seasons > 5) continue;
        if (item === "signatureKnit") continue; // queued on purpose above
        const v = (f.coinsLo + f.coinsHi) / 2;
        if (v >= 7 && (!best || v > best.v)) best = { key: src.key, item, v };
      }
    }
    if (!best) break;
    queueJob(g, { item: best.item, source: best.key });
  }
  // Spare fleece goes raw: keep a few lots for the benches, sell the rest while their meters are decent. From index 4 one fleece of
  // each rare wool stays in the store (the Golden Fleece's rare piece).
  const keep = 2;
  const keepRare = new Set<string>();
  const lots = [...storeOf(g)].filter((l) => { if (g.act >= 4 && l.fantasy && !keepRare.has(l.fantasy)) { keepRare.add(l.fantasy); return false; } return true; }).sort((a, b) => lotPrice(g, b, demandLevel(g, rawKey(b.type))).coins - lotPrice(g, a, demandLevel(g, rawKey(a.type))).coins);
  for (const lot of lots.slice(0, Math.max(0, lots.length - keep))) sale("raw", sellLot(g, lot.id));
  if (process.env["CRAFTLOG"]) console.log(g.season, "money", g.money, "jobs", jobsOf(g).map((j) => j.item + ":" + j.route.join(">")).join(","), "items", itemsOf(g).length, "lots", storeOf(g).length, "pat", patternsOf(g).join(","), "hands", JSON.stringify(g.hands), "ups", (g.upgrades ?? []).join(","));
  if (storeOf(g).length >= storeCap(g) - 1) { const l = [...storeOf(g)].find((x) => !keepRare.has(x.fantasy ?? "") || !x.fantasy); if (l) sale("raw", sellLot(g, l.id)); }
}

/** The kea (Phase 9): offer it the best-odds item it would test, when the odds of losing it are no worse than one in five. */
function manageKea(g: GameState): void {
  if (process.env["NOBIRDS"]) return;
  const c = keaCandidates(g).filter((it) => !keaBlocked(g, it.id) && keaWreckChance(it) <= 0.2).sort((a, b) => keaWreckChance(a) - keaWreckChance(b));
  if (c[0]) offerToKea(g, c[0].id);
}

/** Say hello to and brush (pat) every animal each season (free); give treats when coins are plentiful. */
function manageCare(g: GameState): void {
  if (process.env["NOCARE"]) return;
  const ids = [...g.flock, ...ownedPets(g), ...(process.env["NOBIRDS"] ? [] : birdsHere(g))];
  for (const id of ids) { greetAnimal(g, id); brushAnimal(g, id); }
  if (g.money < 150 + feedReserve(g)) return;
  for (const id of ids) if (fondnessOf(g, id) < 100 && !treatBlocked(g, id)) giveTreat(g, id);
}

function manageVisitor(g: GameState, b: Brain, cache: Map<string, CrossDist>): void {
  const v = g.visitingRam;
  if (!v || v.season !== g.season || g.hiredRam || g.money < v.fee + 20 + feedReserve(g)) return;
  const vis = g.sheep[v.id]!;
  // The drover's "down south" ram is public and the screen works before the hire: a rare-chasing farmer (the blind brain) screens him first.
  if (b.carrier && v.rare && !process.env["NORARE"] && screenOpen(g) && !wasScreened(vis) && g.money >= v.fee + RARE_SCREEN_FEE + 20 + feedReserve(g)) vetScreen(g, vis.id);
  if (g.money < v.fee + 20 + feedReserve(g)) return;
  const ewes = breedingEwes(g);
  let gain = 0;
  for (const e of ewes) {
    const own = flockSheep(g).filter((r) => r.sex === "ram" && ramAvailable(g, r.id)).map((r) => matingScore(g, b, e, r, cache));
    const best = own.length ? Math.max(...own) : -99;
    gain += Math.max(0, matingScore(g, b, e, vis, cache) - best);
  }
  if (gain > 1) hireVisitingRam(g);
}

function planAll(g: GameState, b: Brain, cache: Map<string, CrossDist>): void {
  const rams = flockSheep(g).filter((r) => r.sex === "ram" && ramAvailable(g, r.id));
  if (g.hiredRam && ramAvailable(g, g.hiredRam)) rams.push(g.sheep[g.hiredRam]!);
  const opts: { e: Sheep; r: Sheep; v: number }[] = [];
  for (const e of breedingEwes(g)) for (const r of rams) opts.push({ e, r, v: matingScore(g, b, e, r, cache) });
  opts.sort((x, y) => y.v - x.v);
  const used = new Set<string>(), load = new Map<string, number>();
  // Experimental (LINES=1; 11-12-2026 it did no better on seeds 1-12: 5 of 12 against 7): in the last chapter every rainbow colour
  // still missing, then every one held by a single or ageing sheep, gets its own mating first, the pair whose lambs most likely show it.
  if (g.act >= RAINBOW_FROM && process.env["LINES"]) {
    const gaps = rainbowGaps(g);
    const want = [...gaps.missing, ...RAINBOW.filter((f) => !gaps.missing.has(f) && gaps.weak.has(f))];
    for (const fam of want) {
      let best: { e: Sheep; r: Sheep; v: number } | null = null;
      for (const o of opts) {
        if (used.has(o.e.id) || (load.get(o.r.id) ?? 0) >= RAM_CAPACITY) continue;
        const c = cache.get(`${o.e.id}|${o.r.id}`);
        if (!c?.rainbow) continue;
        const v = (c.rainbow[fam] ?? 0) + 0.25 * (c.near?.[fam] ?? 0);
        if (v > 0.02 && (!best || v > best.v)) best = { e: o.e, r: o.r, v };
      }
      if (!best || lambRoom(g) < 1) continue;
      planMating(g, best.e.id, best.r.id);
      used.add(best.e.id); load.set(best.r.id, (load.get(best.r.id) ?? 0) + 1);
    }
  }
  for (const o of opts) {
    if (used.has(o.e.id) || (load.get(o.r.id) ?? 0) >= RAM_CAPACITY || lambRoom(g) < 1) continue;
    planMating(g, o.e.id, o.r.id);
    if (process.env["PLANS"]) console.log("  plan", o.e.name, "x", o.r.name, "score", o.v.toFixed(2), "trueBlue", cache.get(`${o.e.id}|${o.r.id}`)!.trueBlue.toFixed(3), "F", pedigreeOf(g).offspringInbreeding(o.e.id, o.r.id).toFixed(2));
    used.add(o.e.id); load.set(o.r.id, (load.get(o.r.id) ?? 0) + 1);
  }
}

export async function play(seed: number, b: Brain, maxSeasons = 60): Promise<RunResult> {
  const g = newGame(seed);
  const actSeason = [0, -1, -1, -1, -1, -1];
  const money: number[] = [];
  let endSeason: number | null = null;
  let firstTrueBlue: number | null = null;
  let firstFantasy: number | null = null, firstRareLamb: number | null = null;
  const ledger: Record<string, number> = {};
  const rev: Revenue = {};
  const rev2: Revenue = {};
  for (let t = 0; t < maxSeasons; t++) {
    const cache = new Map<string, CrossDist>();
    const T = (label: string, f: () => void) => { const t0 = Date.now(), m0 = g.money; f(); ledger[label] = (ledger[label] ?? 0) + g.money - m0; if (process.env["PROF"]) console.error(g.season, label, Date.now() - t0); };
    T("orders", () => manageOrders(g));
    T("fair", () => manageFair(g));
    T("vet", () => b.vet?.(g));
    const y3 = g.season >= 8 && g.season <= 11;
    const sale = (cat: string, coins: number) => { if (y3) rev[cat] = (rev[cat] ?? 0) + coins; if (g.season >= 8 && g.season <= 15) rev2[cat] = (rev2[cat] ?? 0) + coins; };
    T("upgrades", () => manageUpgrades(g));
    T("craft", () => manageCraft(g, sale));
    T("care", () => manageCare(g));
    T("kea", () => manageKea(g));
    T("flock", () => manageFlock(g, b));
    T("visitor", () => manageVisitor(g, b, cache));
    T("plan", () => planAll(g, b, cache));
    // the first rare-wool fleece: an adult showing one is shorn this season (spring and autumn)
    if (firstFantasy === null && isShearingSeason(g.season) && flockSheep(g).some((x) => isAdult(x, g.season) && rareWoolOf(x))) firstFantasy = g.season;
    let r!: ReturnType<typeof advanceSeason>;
    if (process.env["PLANS"]) console.log(g.season, "act", g.act, "flock", g.flock.length, "plans", Object.entries(g.plans).map(([e, ra]) => `${g.sheep[e]!.name}x${g.sheep[ra]!.name}`).join(","), "orders", g.acceptedOrders.length);
    if (process.env["GOLDLOG"] && goldenOpen(g) && g.fair.nextSeason === g.season) {
      const gs = goldenFleeceStatus(g);
      console.log(`seed ${seed} season ${g.season}: golden pieces ${gs.pieces}, rainbow ${gs.rainbow.map((x) => `${x.family}:${x.sheep ? "y" : "-"}`).join(" ")}, rare ${gs.rare.wool ?? "-"}${gs.rare.fleece ? "+fleece" : ""}, knit ${gs.knit.q ?? "-"}, entered ${!!g.fair.golden}, flock ${g.flock.length}/${g.flockCap}, money ${g.money}, pattern ${patternsOf(g).includes("signatureKnit")}`);
    }
    if (process.env["GOLDLOG"] && g.act >= 5) {
      const fam = (x: Sheep) => { const w = woolOf(x); return `${w.family}${w.dilute ? "~" : ""}${w.intensity.toFixed(1)}`; };
      console.log(`  s${g.season} market ${g.market.map((id) => fam(g.sheep[id]!)).join(" ")} | flock ${flockSheep(g).map((x) => fam(x)).sort().join(" ")}`);
    }
    T("advance", () => { r = advanceSeason(g); });
    const add = (k: string, v: number) => { ledger[k] = (ledger[k] ?? 0) + v; };
    add("wool", r.income);
    if (g.season - 1 >= 8 && g.season - 1 <= 15) rev2["raw"] = (rev2["raw"] ?? 0) + r.income;
    if (g.season - 1 >= 8 && g.season - 1 <= 11) { rev["raw"] = (rev["raw"] ?? 0) + r.income; rev["orders"] = (rev["orders"] ?? 0) + r.orderResults.reduce((t, o) => t + o.reward, 0); rev["fair"] = (rev["fair"] ?? 0) + showPrize(r); } add("feed", -r.feed); add("fondWool", r.fondBonus); add("miceLoss", -((r.mice?.wool ?? 0) + (r.mice?.feed ?? 0)));
    add("foxWolfLambs", r.event && (r.event.kind === "fox" || r.event.kind === "wolf") && !r.event.saved && r.event.sheep ? -1 : 0); add("orderPay", r.orderResults.reduce((t, o) => t + o.reward, 0));
    add("fairPay", showPrize(r)); add("autoSold", r.autoSold.reduce((t, a) => t + a.price, 0));
    money.push(g.money);
    if (process.env["MONEY"]) console.log(g.season, g.act, "money", g.money, "wool", r.income, "feed", r.feed, "orders", r.orderResults.reduce((t, o) => t + o.reward, 0), "fair", showPrize(r), "auto", r.autoSold.reduce((t, a) => t + a.price, 0), "flock", g.flock.length, "log", g.log.filter((l) => l.season === g.season - 1 && l.text.startsWith("Sold")).map((l) => l.text.match(/(\d+) coins/)?.[1]).join(","));
    if (r.actAdvanced) actSeason[r.actAdvanced.act] = g.season;
    if (process.env["MKTLOG"] && g.act <= 1) console.log(`  market: ${g.market.map((id) => `${g.sheep[id]!.sex[0]}:${woolOf(g.sheep[id]!).word}`).join(", ")} | flock shows colour: ${flockSheep(g).filter(showsColour).length}, hidden-colour copies ${flockSheep(g).reduce((t, x) => t + b.doses(g, x).w, 0).toFixed(1)}, money ${g.money}`);
    if (process.env["MKTLOG"] && g.act <= 1) { const cs = flockSheep(g).filter((e) => e.sex === "ewe" && canBreed(e, g.season)).flatMap((e) => flockSheep(g).filter((r) => r.sex === "ram" && canBreed(r, g.season)).map((r) => b.cross(g, e.id, r.id))); console.log(`  wantsColour ${wantsColour(g)}, best flock visible ${Math.max(0, ...cs.map((c) => c.visible ?? -1)).toFixed(3)}, market gains ${g.market.map((id) => complementGain(g, b, g.sheep[id]!).toFixed(3)).join(",")}, market best ${g.market.map((id) => bestTrueBlue(g, b, g.sheep[id]!).toFixed(3)).join(",")}`); }
    if (process.env["RARELOG"] && g.act >= 4) {
      const carriers = flockSheep(g).map((x) => b.carrier?.(g, x) ?? 0).sort((p, q) => q - p);
      const breeders = flockSheep(g).filter((x) => canBreed(x, g.season));
      let bestRare = 0;
      for (const e of breeders) if (e.sex === "ewe") for (const r of breeders) if (r.sex === "ram") bestRare = Math.max(bestRare, b.cross(g, e.id, r.id).rare ?? 0);
      console.log(`  rare s${g.season}: screened ${flockSheep(g).filter((x) => wasScreened(x)).length}/${g.flock.length}, top carriers ${carriers.slice(0, 4).map((p) => p.toFixed(2)).join(",")}, best cross rare ${bestRare.toFixed(3)}, visitor ${g.visitingRam ? (g.visitingRam.rare ? "south" : "plain") : "-"}, hired ${g.hiredRam ?? "-"}, money ${g.money}`);
    }
    if (process.env["CHAPLOG"]) console.log(`seed ${seed} season ${g.season} ch${g.act}: ${currentAct(g).progressText} · flock ${g.flock.length}/${g.flockCap}, money ${g.money}`);
    if (firstTrueBlue === null && r.lambs.some((l) => woolOf(l).trueBlue)) firstTrueBlue = g.season;
    if (firstRareLamb === null && r.lambs.some((l) => rareWoolOf(l))) firstRareLamb = g.season;
    // CONTINUE=1 plays on after the Golden Fleece ending (free play) so the rare-wool timings can be measured beyond it
    if (isEnding(g)) { endSeason ??= g.season; markEndingShown(g); if (!process.env["CONTINUE"]) break; }
  }
  const a = currentAct(g);
  if (process.env["FLOCK"]) {
    const { genotypeString } = await import("@blue-sheep/genetics");
    const { genomeOf, species } = await import("../src/core/index.js");
    const LOCI = ["W", "U1", "U2", "R1", "R2", "Y1", "Y2", "Dl"];
    for (const s of flockSheep(g)) console.log(s.name, s.sex, g.season - s.born, woolOf(s).word, LOCI.map((l) => genotypeString(genomeOf(s), species.map, l)).join(" "), JSON.stringify(b.doses(g, s)), "F", s.inbreeding.toFixed(2));
    console.log("market", g.market.map((id) => g.sheep[id]!).map((s) => `${s.sex} ${woolOf(s).word} ${LOCI.map((l) => genotypeString(genomeOf(s), species.map, l)).join(" ")}`).join(" | "), "money", g.money);
  }
  if (process.env["ORDERS"]) {
    const h = g.orderHistory;
    const by = (st: string) => h.filter((o) => o.status === st);
    console.log(`seed ${seed}: posted ${g.nextOrderId - 1}, filled ${by("filled").length} [${by("filled").map((o) => o.kind + ":" + (o.colour ?? o.horns ?? o.kg)).join(" ")}], failed ${by("failed").length} [${by("failed").map((o) => o.kind + ":" + (o.colour ?? o.horns ?? o.kg + "kg<" + o.microns)).join(" ")}], expired ${by("expired").length} [${by("expired").map((o) => o.kind + ":" + (o.colour ?? o.horns ?? o.kg)).join(" ")}]`);
  }
  return { y3: rev, y34: rev2, ledger, seed, actSeason, endSeason, finalAct: g.act, money, stuck: endSeason ? "" : `chapter ${g.act + 1}: ${a.progressText}`, firstTrueBlue, firstFantasy, firstRareLamb };
}

export function summarise(label: string, results: RunResult[], maxSeasons: number): void {
  const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)]! : NaN; };
  console.log(`\n== ${label}: ${results.length} seeds, max ${maxSeasons} seasons ==`);
  // Chapters as the player reads them (1-6); DESIGN-v3 §10.1 targets (blind median, cumulative seasons) for leaving each: 1, 7, 11, 18, 27, 36.
  const TARGET = [1, 7, 11, 18, 27, 36];
  for (let act = 1; act <= 5; act++) {
    const reached = results.filter((r) => r.actSeason[act]! >= 0);
    const inAct = reached.map((r) => r.actSeason[act]! - r.actSeason[act - 1]!);
    console.log(`chapter ${act}→${act + 1}: reached ${reached.length}/${results.length}, median arrival season ${med(reached.map((r) => r.actSeason[act]!))} (target ${TARGET[act - 1]}), median seasons spent in chapter ${act}: ${med(inAct)}`);
  }
  const tb = results.filter((r) => r.firstTrueBlue !== null).map((r) => r.firstTrueBlue!);
  console.log(`first true blue lamb: ${tb.length}/${results.length} seeds, median season ${med(tb)} (p25 ${[...tb].sort((a, b) => a - b)[Math.floor(tb.length / 4)]}, p75 ${[...tb].sort((a, b) => a - b)[Math.floor((3 * tb.length) / 4)]})`);
  const rare = results.filter((r) => r.firstFantasy !== null).map((r) => r.firstFantasy!).sort((a, b) => a - b);
  const rl = results.filter((r) => r.firstRareLamb !== null).map((r) => r.firstRareLamb!).sort((a, b) => a - b);
  const everyone = results.map((r) => r.firstFantasy ?? Infinity).sort((a, b) => a - b);
  const allMed = everyone[Math.floor(everyone.length / 2)]!;
  console.log(`first rare-wool fleece shorn (DESIGN-v3 Phase 6 target: median <= 27): ${rare.length}/${results.length} seeds got one${rare.length ? `, median season ${med(rare)} among them (p25 ${rare[Math.floor(rare.length / 4)]}, p75 ${rare[Math.floor((3 * rare.length) / 4)]}), ${rare.filter((x) => x <= 27).length} by season 27` : ""}; median over all seeds (never = infinity): ${Number.isFinite(allMed) ? allMed : "never"}; first rare lamb born: ${rl.length}/${results.length}${rl.length ? `, median ${med(rl)}` : ""}`);
  const done = results.filter((r) => r.endSeason !== null);
  const last = results.filter((r) => r.endSeason !== null).map((r) => r.endSeason! - r.actSeason[5]!);
  console.log(`ending (the Golden Fleece): ${done.length}/${results.length} (${Math.round((100 * done.length) / results.length)}%), median season ${med(done.map((r) => r.endSeason!))} (target 36), median seasons in chapter 6: ${med(last)}`);
  const ends = results.map((r) => r.money[r.money.length - 1] ?? 0).sort((x, y) => x - y);
  const pct = (q: number) => ends[Math.min(ends.length - 1, Math.floor(q * ends.length))]!;
  console.log(`median money at end: ${med(ends)} (min ${ends[0]}, p10 ${pct(0.1)}, p90 ${pct(0.9)}), max money seen: ${Math.max(...results.flatMap((r) => r.money))}, min money seen: ${Math.min(...results.flatMap((r) => r.money))}`);
  const at = (t: number) => med(results.filter((r) => r.money.length > t).map((r) => r.money[t]!));
  console.log(`median money after season 8: ${at(7)}, 20 (year 5): ${at(19)}, 40: ${at(39)} (seeds still playing)`);
  if (process.env["PERSEED"]) for (const r of results) console.log(`  seed ${r.seed}: first true blue ${r.firstTrueBlue ?? "-"}, end season ${r.endSeason ?? "-"}, money ${r.money[r.money.length - 1]}, chapters at ${r.actSeason.join(",")}`);
  if (process.env["LEDGER"]) {
    const keys = [...new Set(results.flatMap((r) => Object.keys(r.ledger)))];
    console.log("ledger (median over seeds, whole run):", keys.map((k) => `${k} ${med(results.map((r) => r.ledger[k] ?? 0))}`).join(", "));
  }
  const y3 = results.filter((r) => r.y3 && Object.keys(r.y3).length);
  if (y3.length) {
    const tot = (r: RunResult) => Object.values(r.y3!).reduce((a, b) => a + b, 0);
    const craftSum = (r: RunResult) => Object.entries(r.y3!).filter(([k]) => !["raw", "orders", "fair"].includes(k)).reduce((a, [, v]) => a + v, 0);
    const hhiOf = (keys: (k: string) => boolean) => (r: RunResult) => { const parts = Object.entries(r.y34 ?? r.y3!).filter(([k]) => keys(k)); const s2 = parts.reduce((a, [, v]) => a + v, 0) || 1; return parts.reduce((a, [, v]) => a + (v / s2) ** 2, 0); };
    const hhi = hhiOf((k) => k !== "orders" && k !== "fair"), hhiItems = hhiOf((k) => !["raw", "orders", "fair"].includes(k));
    console.log(`year 3 (seasons 8-11): crafted share of income median ${med(y3.map((r) => craftSum(r) / (tot(r) || 1))).toFixed(2)}, wool+item sales HHI (years 3-4) median ${med(y3.map(hhi)).toFixed(2)}, item-only HHI (years 3-4) ${med(y3.map(hhiItems)).toFixed(2)}, median income ${med(y3.map(tot))}, median crafted ${med(y3.map(craftSum))}`);
  }
  for (const r of results.filter((x) => x.endSeason === null)) console.log(`  seed ${r.seed} unfinished — ${r.stuck} (chapters at ${r.actSeason.join(",")})`);
}
