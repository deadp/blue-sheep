## 3. Core API (Stream A) — `packages/game/src/core/index.ts`

Must export at least:

```ts
// state
export interface GameState { /* version: 2, plus fields below */ }
export function newGame(seed: number): GameState;
export function serialize(s: GameState): string;
export function deserialize(json: string): GameState;   // migrates v1 → v2 or throws
export function seasonLabel(season: number): string;    // "Year 1, Spring"
export function isAdult(s: Sheep, season: number): boolean;

// one-season turn. Uses state.plans, state.orders, state.fairEntry, state.hiredRam.
export function advanceSeason(state: GameState): SeasonReport;

// player actions (each validates, mutates, logs; throws Error with a player-readable message)
export function planMating(state, eweId, ramId): void;      // toggles
export function unplanMating(state, eweId): void;
export function buySheep(state, id): void;
export function sellSheep(state, id): number;
export function vetTest(state, sheepId, locus): void;
export function acceptOrder(state, orderId): void;
export function declineOrder(state, orderId): void;
export function enterFair(state, sheepId | null): void;
export function hireVisitingRam(state): void;
export function renameSheep(state, id, name): void;
export function buyUpgrade(state, id): void;                // farm improvement or animal (see §1)
export function greetAnimal(state, id): number;             // fondness gained (0 if already greeted this season / not yours)
export function brushAnimal(state, id): number;             // +FOND_BRUSH (6) once a season (a sheep's brushing, a pet's pat)
export function forecastBrush(state, id): { before; after; text } | null;
// pacing (see §1)
export function checkPacing(state): Unlock | null;          // end of advanceSeason: at most one concept arrives (+ its lesson)
export function nextUnlock(state): Unlock | null; export function grantUnlock(state, id): void; // grant: no lesson
export function tutorialOver(state): Unlock | null;         // the tutorial just ended: the letters arrive now
export function nextDated(state): { id: Unlock; season: number } | null;
export const CALENDAR: Partial<Record<Unlock, number>>;    // { vet: 4, farm: 6, dogs: 8, cat: 10 }
// mini-lessons (see §1)
export const LESSONS: LessonDef[];
export function lessonInfo(state): { id; title; step; count; stepId; stepTitle; ack } | null;
export function lessonStepMet(state, view): boolean; export function advanceLesson(state, stepId): boolean;
export function ackLesson(state): boolean; export function skipLesson(state): boolean;
export function lessonSpeech(state, view): { lines: string[]; point: LessonPoint } | null;
// Punnet square (see §1 Tutorial)
export function punnetSquare(gene, dam: [a, b], sire: [a, b]): PunnetSquare;
export function knownPunnet(state, gene, damId, sireId): PunnetSquare | null; // from state.known only
export function giveTreat(state, id): number;               // 1 coin, once per animal per season; throws otherwise

// tutorial (see §1)
export function newTutorialGame(seed: number): GameState;
export function advanceTutorial(state, stepId): boolean;     // no-op unless stepId is the current step
export function skipTutorial(state): void;
export function tutorialInfo(state): { step: number; id: TutorialStepId; done: boolean } | null;
export const TUTORIAL_STEPS: { id; title; ack }[];            // 17 steps, 1-based in state
export function tutorialLambs(state): Sheep[];                // the pair's lambs so far

// forecasts (knowledge-limited; all pure)
export function forecastCross(state, eweId, ramId): CrossForecast;   // existing shape + keep
export function candidates(state, forId): Sheep[];
export function forecastOrder(state, orderId): { pFill: number; text: string };
export function forecastFair(state, sheepId): { pWin: number; pPlace: number; text: string };
export function forecastVet(state, sheepId, locus): { gainBits: number; text: string };
export function forecastUpgrade(state, id): { text; risk?: { fox: {now, with}; wolf: {now, with} }; mice?: { now, with } };
export function forecastTreat(state, id): { before; after; woolBefore; woolAfter; text };
export function predatorRisk(state, "fox" | "wolf", dogs?): number;  // chance a lamb is taken if it comes
export function fondnessOf(state, id): number;              // 0–100, sheep id or PetId
export function factsFor(state, sheepId): Fact[];
export function familyTree(state, sheepId): { ancestors: ..., descendants: ... };

// progression
export function currentAct(state): ActInfo;    // { act, title, line, who, goalText, progressText, progress: 0..1, unlocks, flockCap, endless }
export function isEnding(state): boolean;      // the Golden Fleece won (state.ending set) and the ending panel not yet shown
export interface SeasonReport {
  season: number; lambs: Sheep[]; income: number; feed: number; deaths: Sheep[];
  discoveries: Discovery[]; orderResults: {...}[]; showResults: FairResult[];
  event: {...} | null; actAdvanced: ActInfo | null; messages: string[];
  forecastsSeen: Record<eweId, CrossForecast>;   // what the player saw, so the report can show reveal vs forecast
}
```

State fields added in v2 (names are fixed so UI and probes can rely on them):
`act`, `reputation`, `orders: Order[]`, `acceptedOrders: string[]`,
`fair: { nextSeason, classes, entry: string|null, item: number|null, history: FairResult[] }` (the A&P show, §15),
`visitingRam: { id, fee, season } | null`, `hiredRam: string|null`,
`events: EventRecord[]`, `pendingEvent: ...|null`, `unlocks: string[]`
(values: `"numbers" | "vet" | "orders" | "fair" | "tree" | "visitor" | "cards"`),
`unlocks` also takes `"farm" | "dogs" | "cat"` (pacing), `paced?: Partial<Record<Unlock, number>>`,
`tutorial: { step, done, ewe, ram, gift, ver? } | null` (absent in older saves → `null`; an old `held` is dropped),
`lesson?: { id, step } | null`, `lessonsDone?: string[]` (absent in older saves → none),
`ending: { shown: boolean; season: number; golden?: GoldenResult } | null` (set by the Golden Fleece win, §16), `stats` (lambs born,
blues born, coins earned, discoveries, fairs won; and for the chapter goals `shearingsSold`, `itemTypesSold`, `firstFantasyFleeceSeason`, and the
optional `showFirsts`, `showPlaced`, `signatureBest`, §15).
