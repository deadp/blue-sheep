## 1. The finished game (scope of v1)

Turn-based cozy breeding game. One season per "sleep". Story arc of six chapters (DESIGN-v3 §10.1), ending when the
Golden Fleece is won at the A&P show (§16), then endless free play. `state.act` is the chapter index 0–5 (the field kept its v1
name "act"; "act N" in this file means chapter index N). Players read it 1-based: index 3 is "Chapter 4 · True blue". Goals are in
`config.ts` `ACTS` (text, line, speaker, flock cap) and `core/acts.ts` (the tests); the unlock list is what the debug fast-forward grants,
since in play concepts open on the pacing calendar below.

| Index | Chapter · villager line | Goal to advance | Concepts that open during it (one at a time, see Pacing) |
|-------|-------------------------|-----------------|------------------|
| 0 | The old farm · Old Tom: "The farm's yours, love. Let's see what the flock gives us." | First lambs born (any planned mating produces a lamb; in the tutorial, after the third lambing) | Forecast panel (icons only), notebook facts; flock cap 10 |
| 1 | Hidden colours · Old Tom: "White on top, colour underneath!" | A bred lamb (not a founder or bought-in sheep) whose wool shows colour at intensity ≥ 0.3, and 3 shearings sold (`stats.shearingsSold`) | `cards`, `orders`, `vet`, `farm`, `dogs`, `cat`; flock cap 10 |
| 2 | The woolshed · Aunty Mere: "Wool's worth more with a bit of mahi in it." | 3 kinds of item sold (`stats.itemTypesSold`, `ITEM_TYPES_FOR_CH2`) and 2 orders filled (`ORDERS_FOR_CH2`); up to 2 filled before the chapter count (`ORDERS_CARRIED` 2, equal to the goal, so the order half can already be met on entry; the 3 item kinds need the woolshed) | `craft` (the woolshed); flock cap 12 |
| 3 | True blue · Old Tom: "Now, a blue one. That'd turn heads at the show." | A true blue lamb born (`stats.bluesBorn` ≥ 1) and a ribbon (1st–3rd in either show class, `stats.showPlaced` ≥ 1) at the A&P show (§15) | `numbers` (percentages, range bars), `fair` (the A&P show), `visitor`; flock cap 16 |
| 4 | Fresh blood and rare wool · Barry: "Reckon you'll never beat my Romneys." | A first fantasy (rare) fleece shorn (`stats.firstFantasyFleeceSeason` set) and a 1st place in any show class since the chapter began (`fairsWon` against `actStart`) | `tree`; flock cap 24; the Rare wool show class, Icelandic stock |
| 5 | The Golden Fleece · the show committee: "A letter from the show committee: the Golden Fleece is open." | Win the Golden Fleece at the A&P show (`state.ending` set, §16): a rainbow, a rare wool and a Signature knit | none; flock cap 24; after the win "Endless pastures" (free play) |

A goal is checked at the end of each season (`checkActAdvance`, at most one chapter per season). The registry ending of the v1/v2
ladder (six blue sheep) is gone.

**Start (every farm, tutorial or not; `newGame(seed)`, `addStarterPair`):** one white adult ewe and one
white adult ram, `START_MONEY` (50) coins, an empty act-0 `unlocks`, and a first-year market of one ewe and
one ram (`MARKET_SIZE_YEAR1`; `MARKET_SIZE` 3 from year 2). The pair (v3, `setStarterColour`): both `w/W` (white, carry hidden
colour); red that passes one dose to every lamb (ewe `R1 +/+ R2 -/-`, ram `R1 -/- R2 +/+`, so a coloured lamb
has two red doses but single copies); no yellow; one blue copy on each blue gene (`U1 -/+`, `U2 -/+`; no lamb of
the pair can be true blue, its red always muddies the blue); the ewe `d/D` and the ram `D/D` (no pale lamb), both
polled horn carriers `p/P`, and both (and their mothers) solid `S/S`, so no spotting fact surprises the
tutorial's first lamb. Their mothers (white, horned `p/p`, origin founder, never in the flock) are on
record as the pair's dams, so the farm proves from day one that each carries one horns copy
(`state.known[id].P` is pre-set; no discovery card for it) and the first forecast shows about one horned
lamb in four. The skip-tutorial start and `?seed=N` are exactly this farm (the old four-ewe-one-ram start
and the neighbour's handover are gone); the smoke probe's `?seed=7&fresh=1` has one adult ewe and one
adult ram. The 50 coins buy the tutorial's market ewe without Old Tom's gift for seeds 1–30 (tested; the
gift remains as a safety net).

**Pacing (`core/pacing.ts`), a calendar (DESIGN-v3 §15.13):** concepts open one at a time, at the start of
a season (`checkPacing` at the end of `advanceSeason`; `SeasonReport.unlocked`, a "New on the farm" banner
with Old Tom's one-line introduction), each with its mini-lesson (below). Dated concepts (`CALENDAR`, season
0 = Year 1 Spring): `vet` Year 2 Spring (4), `farm` Year 2 Autumn (6; improvements at the market, winter
weather: hard winters and wool booms), `craft` Year 2 Winter (7; the woolshed), `dogs` Year 3 Spring (8; dogs at the market, foxes), `cat` Year 3
Autumn (10; Mog, mice). The calendar does not wait for the chapter (the chapter goals are reached through these). Undated: `cards` with the first discovery card (in the tutorial, the horned lamb);
`orders` the moment the tutorial ends or is skipped (`tutorialOver(state)`, called by the controller: the
concept, the first letter (it asks for horns) and the orders lesson arrive mid-season, in Year 1), with the
first season of a game without a tutorial, or by `ORDERS_BY` (Year 2 Summer) if a tutorial is never
finished; `numbers`, `fair` (index 3; first show the autumn after it opens), `visitor` (index 3), `tree` (index 4). Rules:
at most one concept a season; a dated concept always takes its own season (the earliest due first); an
undated one arrives in the first free season once ready, never in a dated season, in the order `cards`,
`orders`, `numbers`, `fair`, `tree`, `visitor`. Nothing waits for the previous concept to be used any more
(`PACE_WAIT` is gone). Foxes and wolves need `dogs` (so no fox before dogs are on sale), mice need `cat`.
`nextDated(state)` gives the next dated concept for the board ("🗓 Old Tom says the vet's hut opens in …",
shown two seasons ahead). `state.paced` records the season each arrived (optional; older saves treat
existing unlocks as long since arrived). `enterAct(state,
act, baseline, { grant: true })` opens everything up to that act at once and is used only by the debug
fast-forward (`?act=N`) and test fixtures. Improvements carry `UpgradeDef.unlock`; `upgradeOffered(state,
id)`; the market lists only offered ones. `eventPool(state)`: none before `farm`, fox only with `dogs`,
wolf with `dogs` from `WOLF_MIN_ACT`. Mice only with `cat`. Orders: the board shows at most
`ORDER_BOARD_RAMP[ordersFilled]` letters (1, 2, 2, then 3; `orderBoardLimit`), and the very first letter asks
for a horned or polled lamb when the flock can plausibly fill it (the Punnet square, put to work).

**Mini-lessons (`core/lessons.ts`):** each concept but `cards` arrives "the tutorial way": a short skippable
Old Tom lesson of 2–4 steps, data in `LESSONS` (each step: `id`, `title`, `ack?` button text, `done?(state,
view)`, `enter?(state)`, `say(state, view)` lines, `point(state, view)`: `{hud, spot?}` a HUD button and
world hotspot, `{sel}` panel selectors, `{sheep}`). State: `state.lesson: { id, step } | null` (1-based) and
`state.lessonsDone: string[]` (both optional; older saves load with none). `startLesson` (from
`checkPacing`/`tutorialOver`; an unfinished lesson ends quietly first, counted done), `lessonStepMet`,
`advanceLesson(state, stepId)`, `ackLesson`, `skipLesson`, `lessonInfo` (null while the tutorial runs),
`lessonSpeech`. A lesson never blocks sleeping; after a sleep it resumes at its step (steps re-point at the
opener when their panel is closed). The lessons: orders (open the mailbox → accept the horns letter (the
dots are your chance) → "Promised orders sit on the board"), vet (the vet's hut → Test the ringed, most
informative trait (Old Tom pays if coins are short) → "a full dot"), farm (the market → the barn's forecast,
ack), dogs (the market → the fox odds, ack → "Maybe later" or buy), cat (the market → what mice cost, ack →
"Maybe later" or buy), numbers (Find a mate → percentages), fair (the fair → the banner and pips), tree (a
sheep's Family tree → kin), visitor (the market → the visiting ram). The debug fast-forward drops lessons.

Other systems (all pure TS in `packages/game/src/core`, all tested):

- **Orders**: villagers post orders (max 3 open, max 2 accepted). Kinds:
  `colour` (a lamb/sheep of colour X, optional sex), `wool` (deliver N kg under
  M µm this shearing), `horns` (a horned/polled sheep). Deadline in seasons.
  Reward coins + reputation. Failing costs reputation. Accepting is a decision
  with a forecast: probability of fulfilling from the current flock + planned
  matings (Monte Carlo over knowledge-limited forecasts, seeded).
- **A&P show** (replaced the fair; see §15): every autumn (season % 4 === 2) once the `fair` concept has arrived (chapter index 3), two classes
  (one sheep, one craft; from index 4 the sheep class rotation can include a Rare wool class). Forecast: entry vs expected field (field quality
  grows with year). Placings 1–3 pay coins; a ribbon (1st–3rd) is part of the index 3 goal and a 1st in any class (since that chapter began)
  of the index 4 goal; a winning sheep gets a rosette, a placed item a ribbon. From index 5 the Golden Fleece can be entered (§15, §16).
- **Visiting ram**: each spring once the `visitor` concept has arrived (chapter index 3) a ram is offered for hire for that
  season only. No pedigree, nothing known → forecast bands wide. Hire fee.
- **Vet**: pay to test one sheep for one locus (A, B, D, S, P). Sets
  `sheep.tested[locus]`. Forecast for the decision: how much the test would
  narrow what you know (entropy of that marginal, shown as words/dots).
- **Events**: one per winter from chapter index 1: `hardWinter` (feed cost ×2 that
  season; a random low-size sheep falls ill and misses breeding), `fox`
  (one lamb lost unless the flock has an adult with boldness ≥ 7 or a dog sees
  it off; the `barn` improvement stops hard-winter illness), `woolBoom`
  (one colour's wool price ×2 next season, announced in advance so it is a
  decision), and from chapter index 2 (`WOLF_MIN_ACT`) `wolf` (like the fox,
  but a bold sheep doesn't help and only a strong dog does). Predators
  (`core/events.ts`): every owned dog keeps watch, strongest first; each sees the
  predator off with its `DOG_GUARD` chance × `petEffort` (0.9 → 1 with fondness);
  `predatorRisk(state, kind, dogs?)` = the chance a lamb is taken if it comes
  (0 for a fox with a bold adult; otherwise Π(1 − each dog's chance)).
  `EventRecord.dog` names the dog that saved the lambs.
- **Mice** (`core/mice.ts`): from chapter index 1 (with the `cat` concept), each new season has a `MICE_CHANCE`
  (25 %) chance that mice are announced for the season after (`state.mice` =
  that season; one at a time). When they come they spoil `MICE_WOOL` (20 %) of
  the clip and eat `MICE_FEED` coin of hay a head, both × (1 − the cat's catch:
  `CAT_CATCH_FLOOR` 0.75 → 1 with the cat's fondness). `SeasonReport.mice`
  reports it; `SeasonReport.miceComing` the announcement.
- **Fondness** (`core/care.ts`): one player-facing measure, "Fondness", 0–100 per
  animal (flock sheep and owned dogs/cat) in `state.care: Record<id, {level,
  greeted, treated, cared}>` (optional; missing records use a default by origin:
  founder 30, market/visitor 10, farm-born lamb 40 + 0.3 × its dam's, a new dog or
  cat 20). Opening an own animal's card greets it: +8 once per animal per season
  (`greetAnimal`). A treat (`giveTreat`, data-treat) costs 1 coin, +15, once per
  animal per season, with `forecastTreat` shown before the button. Brushing
  (`brushAnimal`, `FOND_BRUSH` +6, once per animal per season, `CareRecord.brushed?`
  = the season, absent = never; `forecastBrush` in the care box): press and hold on a
  sheep's live portrait (mouse, pen or touch) for `HOLD_MS` (1.2 s): a ring fills above the
  finger while tufts and hearts rise, and letting go early cancels with no effect; a dog or the
  cat gets a pat the same way by holding its picture on the animal card. The care box says "🪮 Brushed this season ✓" / "✋ Patted this
  season ✓" (`[data-brushed="1"]`, else `"0"` with the forecast). Ignored for 2+
  seasons: −4 a season (`seasonCare`, end of each season; records of sheep that
  left are dropped). Effects: wool price × `fondWoolMultiplier` (1 from 20 to 40,
  up to ×1.15 at 100, down to ×0.92 at 0), reported as `SeasonReport.fondBonus`
  ("Happy sheep: +N coins this shearing"); dogs guard and the cat catches a little
  better. Words by 20s: Skittish, Wary, Friendly, Fond of you, Devoted; five hearts;
  the number /100 only with `numbers`.
- **Economy**: wool income per adult each season (existing formula), feed cost
  per sheep per season (`feedPerHead(season)`: 2 coins in years 1–2, then
  dearer each year up to `FEED_MAX`), buy/sell at the market (the trader pays
  a shrinking share of a sheep's worth each year: `sellFactor(season)`),
  order rewards, fair prizes, vet fees, hire fees, farm improvements. Money
  may not go below 0: if feed cannot be paid, the sim auto-sells the
  lowest-value sheep and reports it.
- **Farm improvements** (`core/upgrades.ts`, defs in `config.ts` `UPGRADES`):
  one-time purchases in the market panel's "Farm improvements" section, each
  shown with `forecastUpgrade(state, id).text` (what it would change for this
  farm) before the Buy button. `paddock` (+4 flock cap), `barn` (nobody falls
  ill in a hard winter), `shearing` (wool ×1.25; the report shows
  `SeasonReport.shedBonus`), `meadow` (+6 cap, chapter index 3+, needs `paddock`), `hill` ("Lease the terraces", 300c, +6,
  index 4+, needs `meadow`), `high` ("Take up the high country", 400c, +8, index 5+, needs `hill`; Phase 8), and the
  animals (`PetId`, shown first as "Dogs and a cat"):

  | id | name | price | from (chapter index; the concept's calendar date also applies) | fox | wolf | eats/season |
  |----|------|-------|------|-----|------|-------------|
  | `terrier` | Pip, a yappy terrier | 40 | 0 | 0.5 | 0 | 1 |
  | `collie` | Bess, a border collie | 90 | 0 | 0.9 | 0.3 | 2 |
  | `maremma` | Samson, a Maremma guardian dog | 180 | 2 | 0.95 | 0.9 | 3 |
  | `cat` | Mog, a farm cat | 45 | 1 | — | — | 1 |

  Dogs join (each one bought keeps watch with the others). Their market cards show
  `forecastUpgrade(state, id).risk` = the odds a fox / a wolf gets a lamb, now and
  with that dog (risk meters, words; % only with numbers); the cat's shows `.mice`
  (coins a mouse season costs now and with the cat). Pet food (`PET_FEED`) is on
  the feed bill. Stored in `state.upgrades: UpgradeId[]`
  (optional; saves without it load as `[]`; an old save's `"dog"` loads as `"collie"`). Cap bonuses stack on top of each
  chapter's cap (`ACTS[n].flockCap`: 10, 10, 12, 16, 24, 24). `buyUpgrade(state, id)` throws a player-readable message when
  already owned, too early, missing its prerequisite, or unaffordable.
- **Discovery cards**: everything learned about one sheep in one update is a
  single card (`Discovery.loci` lists every locus on it; `locus` is the first).
- **Ageing**: adults at 2 seasons, ewes breed until age 20, death at 24.
- **Litter rule**: a valid planned mating always produces ≥1 lamb unless the
  ewe is ill; twins possible. (The "no lamb" bug must not return.)
- **Tutorial** (`core/tutorial.ts`, `ui/tutorial.ts`), current rules (the paragraph after this one is the
  superseded v1 text, kept for history): `newTutorialGame(seed)` is exactly `newGame(seed)` (the starter pair
  above) plus `state.tutorial = { step, done, ewe, ram, gift, ver: 3 }`. Three lambings of the same pair,
  one idea each, seventeen short steps (user, 2026-09-27): season 1 `ewe` → `ram` → `forecast` (Find a mate)
  → `plan` (one sentence on the ten-lamb forecast) → `sleep` → `lamb1` (a white, polled lamb; no card, no
  codex; lambs take two seasons to grow) · season 2 `again` (plan the pair again) → `sleep2` → `horns` (a
  white, horned lamb and the first discovery card, `tutorialHornsCard`; `cards` arrives) → `punnet` (ack:
  the 2×2 square for horns, 3 polled : 1 horned, "about one lamb in four, just as the forecast showed") ·
  season 3 `again2` → `sleep3` → `colour` (a coloured lamb: a clear red, two red doses, polled, no blue, never
  true blue; Old Tom names its real colour; hidden-colour cards for both parents; chapter index 1 begins
  now: in the tutorial the index 0 goal waits for the third lamb) → `why` (ack: the colour square) → `market`
  (buy a ewe, "nothing known"; `gift` tops up coins only if needed) → `goal` (ack) → `done` (ack, "Let's
  farm!"; no handover). While the tutorial runs the pair's first three matings give one lamb each
  (`tutorialLambIndex`), meiosis rerolled with the game RNG until it has its look (white polled; white horned;
  black, polled if possible). `skipTutorial` just ends it (no sheep arrive); either way `tutorialOver` then
  brings the letters. Saves with an unfinished tutorial from before the three-lamb version (no `ver`) end it on load
  (the farm stays as it is). step id. The Punnet model is `core/punnet.ts` (`punnetSquare(gene, damCopies, sireCopies)`, `PUNNET_GENES`
  horns/colour, `knownPunnet(state, gene, dam, sire)` from farm knowledge only); the reusable view is
  `ui/punnet.ts` `punnetHtml({ square, damName, sireName, letters, lambColour?, size?, id? })`: copies as
  small pictures with words ("no-horns copy", "horns copy") on the edges, four lamb cells ("polled",
  "carries horns"), a "3 in 4 / 1 in 4" summary; hovering a cell lights its two copies and clicking a copy
  lights its cells (CSS `:has()`, hidden radios; markers `data-gene`, `data-dom`, `data-rec`, `data-pick`,
  `data-r`, `data-c`, `data-look`). Allele letters (`.p-let`) render only with `numbers`. The codex keeps a
  "Punnet square" concept card (`data-concept="punnet"`) with the square.
- *(Superseded v1 text.)* **Tutorial**: new games from the title start in it unless the
  player skips. `newTutorialGame(seed)` is `newGame(seed)` with its starter flock held back
  (`state.tutorial.held`) and one white ewe and one white ram instead. Both carry hidden colour and are
  black underneath; the ewe also carries one dilute copy and the ram none, so no tutorial lamb is blue. Their
  genomes come from a separate RNG (`seed ^ 0x7a11`), so the main RNG, market and money equal
  `newGame(seed)`'s. Only while the tutorial runs, the pair's first mating gives a single lamb, and meiosis
  is rerolled with the game RNG until that lamb is coloured (not white, not blue). That makes the first
  reveal a sure surprise, and it proves both parents carry hidden colour (two discovery cards). Ten steps, one idea each:
  ewe → ram → forecast → plan → sleep → reveal → grow → market → goal → done. Each advances on the real
  action (`tutorialStepMet(state, view)` after every controller render), except `goal` and `done`, which
  have a "Got it" button. Entering `market` tops up coins if the cheapest ewe is unaffordable
  (`tutorial.gift`). Entering `done` hands over the held flock: the very sheep of `newGame(seed)`, same ids,
  genomes and ages (birth seasons shift by the seasons the tutorial took). **Acts are not held.** The
  tutorial *is* act 0: its mating produces the first lamb, so the sleep in step 5 enters act 1 ("Hidden
  colours") exactly as a normal game does, and the handover then happens in act 1. From there acts,
  balance and oracle numbers follow the normal rules (the farm just has four extra sheep). `skipTutorial`
  hands over at once. `state.tutorial` is `null` for games without it (skipped at the title, `?seed=`,
  `?act=`, old saves).
