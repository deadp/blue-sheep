/** Shared data shapes for the game core. Everything here is plain JSON-serialisable data. */
import type { BreedId } from "@blue-sheep/genetics";
import type { QuantForecast } from "@blue-sheep/inference";

export type Sex = "ewe" | "ram";
export type Phenotype = Record<string, string | number>;
export type SheepOrigin = "founder" | "bred" | "market" | "visitor";

/** One sheep's clip, skirted and washed: what the wool store holds (core/woolstore.ts). */
export interface FleeceLot {
  id: string;
  /** The sheep it came from, and its name then. */
  sheep: string;
  name: string;
  /** The season it was shorn. */
  season: number;
  /** Greasy kg as shorn, and clean kg after washing. */
  greasy: number;
  clean: number;
  /** Wool type (core/wool.ts) and the fleece in words. */
  type: string;
  family: string;
  /** "soft pink", "snow-white". */
  word: string;
  hex: string;
  /** Fibre diameter (µm). */
  microns: number;
  /** Colour strength 0-1. */
  intensity: number;
  /** Coins per greasy kg at rest demand: colour, fineness and wool type, before fondness. */
  rate: number;
  /** The donor's fondness multiplier at shearing. */
  fond: number;
  /** Staple length (mm) of the fleece; absent in older saves (treated as medium). */
  staple?: number;
  /** The fantasy wool this fleece is (core/rare.ts RareId: "steel", "cloud"…), if it is one. */
  fantasy?: string;
}

export interface Sheep {
  id: string;
  name: string;
  sex: Sex;
  /** Absolute season index at birth. Founders get negative values (already adult). */
  born: number;
  dam: string | null;
  sire: string | null;
  genome: number[][][];
  inbreeding: number;
  phenotype: Phenotype;
  /** Loci whose genotype has been revealed by a vet test. locus -> genotype string. Never show these strings to the player. */
  tested: Record<string, string>;
  /** Ill: misses breeding. Set by a hard winter; clears after the following season. */
  ill: boolean;
  /**
   * Rosettes: one entry per 1st place at the A&P show, the class's label ("Finest fleece"). Older saves hold the
   * village fair's category ids ("fine", "heavy", "rare", "big"); `rosetteLabel` (core/show.ts) reads both.
   */
  rosettes: string[];
  origin: SheepOrigin;
  /** Founder breed of a bought-in sheep (core/breeds.ts). Absent: the Farm breed (starter flock, visitors, bred lambs take their parents' mix). */
  breed?: BreedId;
  /**
   * A visiting ram "from down south, with something special" (core/visitor.ts): the fantasy locus he might carry.
   * The drover's word is public (the farmer's prior for him at that gene is a 1-in-4 carrier chance), so this is
   * knowledge, not the genome. Absent: nothing was said.
   */
  southern?: string;
}

export interface Pairing { ewe: string; ram: string }

export interface LogEntry { season: number; text: string }

/** Farm improvements (definitions and prices in config.ts). The three dogs and the cat are animals too (PetId). */
export type UpgradeId = "terrier" | "collie" | "maremma" | "cat" | "barn" | "paddock" | "shearing" | "meadow" | "hill" | "high"
  | "bushI" | "bushII" | "nestBox" | "kiwiTraining" | "bell" | "traps"
  | "drumCarder" | "millShare" | "wheel" | "wheel2" | "circle" | "knitHall" | "tableLoom" | "floorLoom" | "feltTable" | "feltSink" | "press";

/** The native birds (DESIGN-v3 §8, Phase 9): they come when their conditions hold, can't be bought, and leave if neglected. */
export type BirdId = "piwakawaka" | "tui" | "kaka" | "ruru" | "kiwi" | "kea";
/** A bird's presence: on the farm or not, seasons in a row it has been under BIRD_LEAVE_BELOW fondness, and when it left. */
export interface BirdState { here: boolean; low: number; left?: number; /** The tūī: the season it last sang over a paddock. */ sung?: number; /** The kiwi: the season it last foraged. */ foraged?: number; /** The kea: the season it last tested an item. */ tested?: number }

/** Farm animals that are not sheep: bought as improvements, each with its own fondness. */
export type PetId = "terrier" | "collie" | "maremma" | "cat";
export type DogId = "terrier" | "collie" | "maremma";

/**
 * Fondness: how fond an animal is of you, 0–100. Grows when you greet it (once a season) or give it a treat
 * (once a season, 1 coin); fades slowly when it is ignored for a while. Keyed by sheep id or PetId.
 */
export interface CareRecord {
  level: number;
  /** Season it was last greeted (-1: never). */
  greeted: number;
  /** Season it last had a treat (-1: never). */
  treated: number;
  /** Season of the last greeting, treat or brushing (decay starts a while after this). */
  cared: number;
  /** Season it was last brushed (a dog or the cat: patted). Absent: never. */
  brushed?: number;
}

/**
 * Concepts that open up over the game, one at a time (core/pacing.ts): `farm` = farm improvements and winter
 * weather, `dogs` = dogs at the market and foxes, `cat` = the cat and mice.
 */
export type Unlock = "numbers" | "vet" | "orders" | "fair" | "tree" | "visitor" | "cards" | "farm" | "dogs" | "cat" | "craft";

/** Genes the vet can test and facts can be about: W (hidden colour), a pigment channel, Dl (pale), S, P. */
export type Locus = "W" | "red" | "yellow" | "blue" | "Dl" | "S" | "P";

export interface Discovery {
  id: string;
  season: number;
  sheep: string;
  locus: string;
  /** Every locus on this card (one card batches all that was learned about a sheep in one go). Absent in old saves. */
  loci?: string[];
  /** Plain sentence, e.g. "Clover passes one red dose to every lamb." */
  text: string;
  /** "sport": a brand-new mutation was found in this sheep (core/knowledge.ts); absent: an ordinary fact card. */
  kind?: "sport";
}

// ---- Orders ---------------------------------------------------------------

/**
 * colour: a lamb of a colour (name + lowest band) bred after posting; item: N items of a kind at k stars or better (from the
 * woolshed, by the deadline); wool: kg of one wool type finer than M µm from one shearing; horns: a horned or polled lamb.
 */
export type OrderKind = "colour" | "item" | "wool" | "horns";
export type OrderStatus = "open" | "accepted" | "filled" | "failed" | "expired";

export interface Order {
  id: string;
  kind: OrderKind;
  villager: string;
  /** Plain sentence shown on the board. */
  text: string;
  /** colour orders: the wanted colour name ("red", "pink", "slate", "true blue"; core/colour.ts `woolMatches`). */
  colour: string | null;
  /** colour orders: the lowest intensity band accepted ("soft" | "bright" | "vivid"), or null for any. */
  band: "soft" | "bright" | "vivid" | null;
  /** horns orders: "horned" | "polled". */
  horns: string | null;
  /** Optional sex requirement (colour/horns orders). */
  sex: Sex | null;
  /** wool orders: kg wanted in one shearing, and the coarsest fibre accepted (µm). */
  kg: number | null;
  microns: number | null;
  /** wool orders: the wool type wanted (core/wool.ts WoolType); null or absent (older saves): any type. */
  woolType?: string | null;
  /** item orders: the item kind (a recipe id), how many, and the fewest stars accepted. Absent on other kinds. */
  item?: string | null;
  count?: number | null;
  stars?: number | null;
  posted: number;
  /** An open (not accepted) order disappears when the season reaches this. */
  expires: number;
  /** Must be filled before the season reaches this (lambs born into this season still count). */
  deadline: number;
  reward: number;
  reputation: number;
  status: OrderStatus;
  /** Sheep handed over (colour/horns), whose fleece was sent (wool), or the items handed over (item: "item:<id>"). */
  filledBy: string[];
  resolvedSeason: number | null;
}

export interface OrderResult {
  order: Order;
  outcome: "filled" | "failed" | "expired";
  reward: number;
  reputation: number;
  text: string;
}

// ---- The A&P show (core/show.ts; it replaced the village fair, so the state keeps the name `fair`) ------------

/** The village fair's old categories: kept only to read rosettes and history in older saves. */
export type FairCategory = "fine" | "heavy" | "rare" | "big";

/** Sheep classes: a named colour family, finest fleece, longwool (staple and lustre), a named breed, rare wool. */
export type SheepClassId = "colour" | "fine" | "longwool" | "breed" | "rare";
/** Craft classes: judged on the item's quality (plus pāua's shimmer) and the judge's roll. */
export type CraftClassId = "socks" | "lopapeysa" | "rug" | "felt";

export interface ShowClass {
  kind: "sheep" | "craft";
  id: SheepClassId | CraftClassId;
  /** The colour class's named family ("red"). */
  family?: string;
  /** The breed class's named breed. */
  breed?: BreedId;
}

export interface FairRival { name: string; owner: string; score: number }

/** The forecast the player saw for an entry, kept for the reveal (Decide → Forecast → Commit → Reveal). */
export interface ShowSeen { pWin: number; pPlace: number; text: string }

/** One class's result at one show. */
export interface FairResult {
  season: number;
  /** The class (absent in older saves, which have `category`). */
  cls?: ShowClass;
  /** The class in words: "Best coloured sheep: red", "Best socks". */
  label?: string;
  /** Older saves: the village fair's category. */
  category?: FairCategory;
  /** The sheep id, or "item:<id>" for an item. */
  entry: string | null;
  entryName: string | null;
  /** 1-based placing, null if no entry. */
  place: number | null;
  prize: number;
  entryScore: number | null;
  field: FairRival[];
  text: string;
  /** What the show forecast said for this entry just before the show (null with no entry; absent in older saves). */
  seen?: ShowSeen | null;
}

export interface FairState {
  /** Absolute season of the next show (always an autumn). */
  nextSeason: number;
  /** This year's classes, set when the show's date is: [sheep class, craft class]. Absent in older saves (filled on load). */
  classes?: ShowClass[];
  /** Older saves: the village fair's single category (unused now). */
  category?: FairCategory;
  /** The sheep entered in the sheep class. */
  entry: string | null;
  /** The item (id) entered in the craft class. */
  item?: number | null;
  /**
   * The collection entered for the Supreme: Golden Fleece (chapter 6, core/golden.ts), with the forecast the player saw when they
   * entered it ("Will your collection be complete by autumn?"). Null or absent: not entered this year.
   */
  golden?: GoldenEntry | null;
  history: FairResult[];
}

/** The Golden Fleece entry: when it was made and the forecast seen at that moment. */
export interface GoldenEntry { season: number; seen: { p: number; text: string } }

/** The Supreme: Golden Fleece judged on show day (deterministic: all three pieces, or not). */
export interface GoldenResult {
  season: number;
  met: boolean;
  /** Pieces in hand on show day (0 to 3), and which. */
  pieces: number;
  rainbow: boolean;
  rare: boolean;
  knit: boolean;
  /** The forecast the player saw when they entered (the reveal sits next to it). */
  seen: { p: number; text: string; season: number };
  text: string;
}

// ---- Events ---------------------------------------------------------------

export type EventKind = "hardWinter" | "fox" | "woolBoom" | "wolf";

export interface PendingEvent {
  kind: EventKind;
  /** The season in which it happens. */
  season: number;
  /** woolBoom: which colour family's wool doubles in price. */
  colour: string | null;
  /** Announcement sentence. */
  text: string;
}

export interface EventRecord {
  kind: EventKind;
  season: number;
  colour: string | null;
  /** Sheep affected (ill sheep for hardWinter, lost lamb for fox/wolf). */
  sheep: string | null;
  /** fox/wolf: true when a guardian sheep or a dog saw it off; hardWinter: true when the barn kept everyone well. */
  saved: boolean;
  text: string;
  /** fox/wolf: the dog that saw it off, if one did (absent in older saves). */
  dog?: DogId | null;
}

/** Mice in the barn: announced a season ahead, they spoil some wool and eat some hay. The cat catches most. */
export interface MiceReport {
  /** Coins of wool spoiled. */
  wool: number;
  /** Extra coins of hay eaten. */
  feed: number;
  /** What it would have cost without the cat (equal to wool + feed when there is no cat). */
  without: number;
  cat: boolean;
  text: string;
}

export interface VisitingRam {
  id: string;
  fee: number;
  season: number;
  /** "From down south, says he's got something special": the fantasy locus he might carry (25 % carrier chance). */
  rare?: string;
}

// ---- Progression ----------------------------------------------------------

/** The chapter (DESIGN-v3 §10.1): 0 Old farm, 1 Hidden colours, 2 Woolshed, 3 True blue, 4 Rare wool, 5 Golden Fleece. */
export type ActNumber = 0 | 1 | 2 | 3 | 4 | 5;

export interface ActInfo {
  act: ActNumber;
  title: string;
  /** Villager hook line spoken on entry, and who says it. */
  line: string;
  who: string;
  goalText: string;
  progressText: string;
  /** 0..1 */
  progress: number;
  /** Concepts that open during this chapter (one at a time, core/pacing.ts). */
  unlocks: Unlock[];
  flockCap: number;
  /** True once the story is over (endless mode). */
  endless: boolean;
}

export interface Stats {
  lambsBorn: number;
  /** True blue lambs born (family blue, vivid, not pale). */
  bluesBorn: number;
  coinsEarned: number;
  discoveries: number;
  /** First places at the A&P show, in any class (sheep or craft). Chapter 5's goal counts these from its start. */
  fairsWon: number;
  ordersFilled: number;
  ordersFailed: number;
  /** Shearings (fleece lots) sold, for the ch1 goal. */
  shearingsSold: number;
  /** Distinct woolshed item kinds sold, for the ch2 goal. */
  itemTypesSold: string[];
  /** Season the first fantasy fleece was shorn (ch4 goal); null until then. */
  firstFantasyFleeceSeason: number | null;
  // The counters below arrived with the A&P show (DESIGN-v3 Phase 7); absent in older saves (read them with `?? 0`).
  /** First places at the show in any class (same as fairsWon, kept separately for the chapters). */
  showFirsts?: number;
  /** Placings 1st to 3rd at the show in any class (a rosette or ribbon each). */
  showPlaced?: number;
  /** Best quality of a Signature knit finished so far (null: none). */
  signatureBest?: number | null;
}

export interface ActStart { season: number; ordersFilled: number; fairsWon: number }

/**
 * The tutorial (core/tutorial.ts). `null` for games started without it (skipped, deep links, old saves).
 * Steps are 1-based (TUTORIAL_STEPS); `done` once the player has finished or skipped it.
 */
export interface TutorialState {
  step: number;
  done: boolean;
  /** The tutorial's white ewe and ram (both carry hidden colour and horns). */
  ewe: string;
  ram: string;
  /** Coins the mentor chipped in at the market step (0 if none were needed). */
  gift: number;
  /** The tutorial's version (3: three lambs). Absent in older saves: an unfinished old tutorial ends on load. */
  ver?: number;
}

export interface GameState {
  version: 3;
  seed: number;
  rng: number;
  season: number;
  money: number;
  act: ActNumber;
  actStart: ActStart;
  flockCap: number;
  reputation: number;
  sheep: Record<string, Sheep>;
  /** Display order. Dead/sold sheep are removed from here but kept in `sheep` for pedigree. */
  flock: string[];
  /** Sheep for sale this season. */
  market: string[];
  log: LogEntry[];
  nextId: number;
  /** Where each sheep lives on the farm (free-form, owned by the UI/controller). */
  zone: Record<string, string>;
  /** Planned matings for this season: ewe id -> ram id. Cleared when the season resolves. */
  plans: Record<string, string>;
  /** Facts the player has proven: sheep id -> gene (W, red, yellow, blue, Dl, S, P) -> genotype string or pigment class (internal; never display). */
  known: Record<string, Record<string, string>>;
  discoveries: Discovery[];
  unlocks: Unlock[];
  orders: Order[];
  acceptedOrders: string[];
  orderHistory: Order[];
  nextOrderId: number;
  fair: FairState;
  visitingRam: VisitingRam | null;
  hiredRam: string | null;
  events: EventRecord[];
  pendingEvent: PendingEvent | null;
  /** The Golden Fleece won (the story's end; free play after). `golden`: the winning result, for the ending panel. */
  ending: { shown: boolean; season: number; golden?: GoldenResult } | null;
  stats: Stats;
  /** Farm improvements bought (absent in older saves: treat as none). */
  upgrades?: UpgradeId[];
  /** Fondness per animal (sheep id or PetId). Missing records use a default by origin (core/care.ts). */
  care?: Record<string, CareRecord>;
  /** The native birds that have come to the farm (absent in older saves: none yet). Fondness lives in `care`. */
  birds?: Partial<Record<BirdId, BirdState>>;
  /** The season mice are expected in the barn, announced a season ahead (null: none coming). */
  mice?: number | null;
  /** Flystrike (Phase 9): the sheep struck this summer, whose fleece is spoiled at the autumn shearing (absent/null: none). */
  flystruck?: { sheep: string; season: number } | null;
  /** The Golden Fleece's rainbow over the year (11-12-2026): sheep that stood for a rainbow colour on the farm this year, spring on. */
  rainbowYear?: { year: number; ids: string[] } | null;
  /** The kākā's tip for a season (Phase 9): that item kind sells for KAKA_TIP more then (absent/null: none). */
  kakaTip?: { kind: string; season: number } | null;
  /** The wool store: fleece lots from shearing, waiting to be sold (core/woolstore.ts). Absent: empty. */
  store?: FleeceLot[];
  /** Sell each clip to the wool buyer at shearing (default true; core/woolstore.ts). */
  autoSell?: boolean;
  /** Woolshed: jobs in the queue, finished items, stock fibre, hands per bench, counters, patterns known (core/craft.ts). */
  jobs?: Job[];
  items?: Item[];
  fibre?: Fibre[];
  hands?: Partial<Record<BenchId, number>>;
  craft?: CraftStats;
  patterns?: string[];
  nextJob?: number;
  nextItem?: number;
  nextFibre?: number;
  /** Next fleece lot number. */
  nextLot?: number;
  /** Sheep the farm's records show to be sports (brand-new mutations): sheep id -> fantasy loci. They count as founders for that gene. */
  knownSports?: Record<string, string[]>;
  /** The season each rare wool (trait id: "steel", "cloud"…) was first seen, on the farm or at the market. Fills the codex's Rare wools page. */
  rareSeen?: Record<string, number>;
  /** Demand meters by key ("raw:fine", "item:socks"); a key not here sits at its seasonal target (core/demand.ts). */
  demand?: Record<string, number>;
  /** Legacy v1 notebook/achievements, kept for old saves. */
  achievements: string[];
  /**
   * The season each paced concept arrived (core/pacing.ts). Absent in older saves: whatever is already in
   * `unlocks` counts as long since arrived.
   */
  paced?: Partial<Record<Unlock, number>>;
  /** Tutorial progress; null when there is no tutorial (absent in older saves: loaded as null). */
  tutorial: TutorialState | null;
  /**
   * The mini-lesson running for a newly arrived concept (core/lessons.ts): its id and 1-based step, or null.
   * Absent in older saves: no lesson running.
   */
  lesson?: { id: Unlock; step: number } | null;
  /** Lessons finished or skipped (absent in older saves: none). */
  lessonsDone?: string[];
}

// ---- Forecasts ------------------------------------------------------------

/** One colour class of a lamb forecast (core/forecast.ts): a colour name at an intensity band, or white. */
export interface LambSwatch {
  /** Class key: "snow-white", "pink:soft", "oatmeal". */
  key: string;
  /** Display words: "soft pink", "snow-white". */
  word: string;
  /** Colour name (family, pastel name, slate, olive, gold or snow-white). */
  name: string;
  family: string;
  /** The class's shade, from its most likely member. */
  hex: string;
  /** Chance one lamb is in this class. */
  p: number;
  /** White on top: the colour underneath is unknown. */
  hidden: boolean;
  trueBlue: boolean;
  /** "soft" | "bright" | "vivid" | "none". */
  band: string;
  intensity: number;
}

export interface CrossForecast {
  /** Chance per colour class key (see `swatches`). */
  colour: Record<string, number>;
  /** Colour classes, most likely first (the swatch litter is `litterOf(swatches)`). */
  swatches: LambSwatch[];
  /** Chance per colour family ("white", "red", "blue", "oatmeal"…). */
  families: Record<string, number>;
  /** Chance a lamb is white (colour hidden underneath). */
  white: number;
  /** Chance a lamb is true blue (family blue, vivid, not pale). */
  trueBlue: number;
  /** Chance a lamb is any vivid colour. */
  vivid: number;
  /** Colour strength forecast (from sheep that show colour). */
  depth: QuantForecast;
  horns: Record<string, number>;
  /** Spots show only on coloured lambs: `spotted` is the chance a lamb shows spots. */
  pattern: Record<string, number>;
  learnBits: number;
  fineness: QuantForecast;
  fleeceWeight: QuantForecast;
  relatedness: number;
  inbreeding: number;
  /** Short warm sentence about the chance of a true blue lamb. */
  blueText: string;
  /** The litter's colours in words ("Most lambs snow-white, about one in five bright red."). */
  colourText: string;
  /** Short sentence about what the cross would teach. */
  learnText: string;
  /** Rare wools a lamb might show (core/rare.ts `forecastRare`): only the ones with a real chance, widest band first. Empty for most crosses. */
  rare: RareChance[];
}

/** One rare wool's chance in a cross: the chance one lamb shows it, and the band the farm's records leave it in (10th to 90th percentile). */
export interface RareChance {
  /** Trait id: "steel", "cloud", "glow", "paua", "pohutukawa", "southerly". */
  id: string;
  name: string;
  p: number;
  lo: number;
  hi: number;
}

/** What a shearing did (core/woolstore.ts `shearFlock`). */
export interface ShearingReport {
  /** Fleece lots made (one per adult whose wool didn't go to an order). */
  lots: number;
  /** Greasy kg shorn. */
  kg: number;
  /** Lots sold at once (auto-sell), the coins they fetched and their kg. */
  autoSold: number;
  autoCoins: number;
  /** Lots the store had no room for: sold to the wool buyer, the coins they fetched and the sheep they came from. */
  overflow: number;
  overflowCoins: number;
  overflowNames: string[];
  /** Of the coins from this shearing: the share the shearing shed added, and the share fond sheep added. */
  shedBonus: number;
  fondBonus: number;
  /** Lots now in the store. */
  held: number;
  /** Was auto-sell on. */
  auto: boolean;
}

// ---- The woolshed queue (core/craft.ts) ------------------------------------

export type BenchId = "card" | "spin" | "knit" | "weave" | "felt";
/** What a job makes: a finished item (core/wool.ts ItemId), or stock for later (a batt or a ball of yarn). */
export type CraftKind = string;
export type CraftStage = "card" | "spin" | "knit" | "weave" | "felt";

/** A forecast the player saw when queueing: star band and coin band (what the report flips against the result). */
export interface SeenForecast {
  starsLo: number;
  starsHi: number;
  coinsLo: number;
  coinsHi: number;
  /** Q band, shown with the numbers unlock. */
  qLo: number;
  qHi: number;
  finish: number;
}

/** The wool in a job or a stock of fibre: the lot's look and measures, snapshotted at queue time. */
export interface Material {
  lot: string;
  name: string;
  type: string;
  family: string;
  word: string;
  hex: string;
  microns: number;
  intensity: number;
  staple: number;
  fond: number;
  /** Kg of clean fibre. */
  kg: number;
  /** The fantasy wool it is, if any. */
  fantasy?: string;
  /** Coins per greasy kg the lot was worth (kept so a cancelled job's wool goes back to the store at its own price). */
  rate?: number;
}

export interface Fibre extends Material {
  id: string;
  /** "batt" (carded) or "yarn" (spun). */
  form: "batt" | "yarn";
}

export interface Job {
  id: number;
  item: CraftKind;
  /** The stages still to do, first is current. */
  route: CraftStage[];
  /** Units left in the current stage (kg for card and spin, points for knit, weave, felt). */
  left: number;
  /** Has any stage begun (cancel refunds only before). */
  started: boolean;
  /** What it was made from, and whether the wool goes through the wheel (a lot or batt, or already yarn). */
  from: "lot" | "batt" | "yarn";
  spins: boolean;
  queued: number;
  mat: Material;
  /** The Signature knit's band of rare wool (taken from the shed when queued; given back if cancelled). */
  band?: Material & { from: "lot" | "batt" | "yarn" };
  seen: SeenForecast;
}

export interface Item {
  id: number;
  kind: string;
  q: number;
  stars: number;
  season: number;
  hex: string;
  family: string;
  word: string;
  type: string;
  seen: SeenForecast | null;
  /** The fantasy wool it was made from, if any (a Signature knit: its band's wool). */
  fantasy?: string;
  /** Its best placing at the A&P show (1 to 3: a ribbon; ribbon items sell for RIBBON_PRICE more). Absent: none. */
  ribbon?: number;
  /** The kea tested it and couldn't wreck it (Phase 9): sells for KEA_PROOF more. */
  keaProof?: boolean;
}

export interface CraftStats { made: number; spun: number }

export interface CraftReport {
  /** Items finished this turn, each with the forecast the player saw. */
  done: { item: Item; name: string }[];
  /** Stock made (batts, yarn). */
  stock: { form: "batt" | "yarn"; kg: number; word: string }[];
  /** Jobs that moved on a stage this turn. */
  advanced: { job: number; name: string; stage: CraftStage }[];
  /** Patterns learned this turn, with the reason. */
  newPatterns: { item: string; why: string }[];
}

export interface SeasonReport {
  /** The season that has just begun (state.season after the advance). */
  season: number;
  /** The season that was lived through. */
  endedSeason: number;
  lambs: Sheep[];
  income: number;
  /** Part of `income` that came from the shearing shed. */
  shedBonus: number;
  /** Part of `income` that came from happy (or was lost to skittish) sheep: fondness. Can be negative. */
  fondBonus: number;
  /** Mice in the barn this season (null when none came). */
  mice: MiceReport | null;
  feed: number;
  /** The shearing this season (null in a season without one; absent in old reports). */
  shearing?: ShearingReport | null;
  /** The woolshed this turn (absent: nothing happened there; absent in old reports). */
  crafted?: CraftReport | null;
  deaths: Sheep[];
  /** Sheep the trader took because feed could not be paid or the flock was over its cap. */
  autoSold: { id: string; name: string; price: number; reason: "feed" | "room" }[];
  discoveries: Discovery[];
  orderResults: OrderResult[];
  newOrders: Order[];
  /** The A&P show's results this season, one per class (empty in other seasons). */
  showResults: FairResult[];
  event: EventRecord | null;
  /** Newly announced event for the coming season, if any. */
  announced: PendingEvent | null;
  /** True when mice were announced for the coming season. */
  miceComing: boolean;
  actAdvanced: ActInfo | null;
  /** The concept that opened up this season (at most one; core/pacing.ts), or null. Absent in old reports. */
  unlocked?: Unlock | null;
  /** Lambs born this turn that show a rare wool (surprise lambs): `first` when it is the first of that wool the farm has seen. */
  rareLambs?: { id: string; wool: string; first: boolean; /** The chance the forecast the player saw gave this wool for the lamb's pair (0 when it wasn't on the forecast). */ expected: number }[];
  /** The Supreme: Golden Fleece judged this season, when a collection was entered (absent or null otherwise). */
  golden?: GoldenResult | null;
  /** True if the Golden Fleece was won this season for the first time: the story ends (free play after). */
  endingReached: boolean;
  messages: string[];
  /** What the player saw before sleeping, keyed by ewe id. */
  forecastsSeen: Record<string, CrossForecast>;
  /** Mating actually resolved, keyed by ewe id -> ram id. */
  matings: Record<string, string>;
  /** Birds that arrived, left or came back this season (Phase 9). */
  birdNews?: { id: BirdId; kind: "arrived" | "left" | "back"; text: string }[];
  /** Flystrike struck this sheep this summer (Phase 9); its fleece is spoiled at the autumn shearing. */
  flystrike?: string | null;
  /** The kākā's tip for the season that begins (Phase 9). */
  kakaTip?: string | null;
}
