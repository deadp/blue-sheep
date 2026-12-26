## 15. The A&P show, item orders, the Signature knit, the Golden Fleece (DESIGN-v3 Phase 7, step A)

Step A of three: new systems, first built on the old five-act ladder. Step B (§16) swapped the ladder for the six chapters (§10.1,
§1) and made the Golden Fleece the ending; step C tunes the sim farmer and balance. Where a bullet below names a gate, the value is the
chapter index in force now (`config.ts`).

- **Names.** The village fair is the **A&P show** everywhere the player reads (panels, lessons, Old Tom, logs, HUD "Show"). Internal
  names kept where renaming was not cheap or safe: the unlock id `"fair"` (pacing calendar, lessons, saves), `state.fair` (`FairState`),
  `FairResult`, `stats.fairsWon`, `enterFair` / `forecastFair` (aliases `enterShowSheep`, `forecastShowSheep`), the world hotspot
  `fairground` and `WorldSnapshot.fairToday`. The panel is renamed `show`; `fair` stays an alias in `?panel=` and `open`
  (`ui/view.ts` `PANEL_ALIASES`, `panelNamed`). `core/fair.ts` is now `core/show.ts`.
- **Show (`core/show.ts`).** `state.fair = { nextSeason, classes: [sheep, craft], entry (sheep id), item (item id), history }`.
  `scheduleShow(state, from)` sets the date (the first autumn at or after `from`) and chooses the classes with `showClassesFor(state,
  season)`; it runs when the show arrives (`grantUnlock("fair")`), after each show, and when a show date has passed. The classes stay
  fixed for the year. `showClasses(state)` is pure (an older save without classes gets them worked out; the next turn stores them).
  - Sheep class = `[colour, fine, longwool, breed?, rare?][year % n]`: colour names a family the flock shows (else the year's family);
    breed is in the list only when a breed has a purebred (≥ `PUREBRED` 0.75 on the records) sheep in the flock, and names the breed
    with most; rare from `RARE_CLASS_ACT` (chapter index 4, "Fresh blood and rare wool"; built at 3, the rare-gene screen's chapter, before the chapters re-gated it).
  - Craft class = the first of `CRAFT_CLASSES` (socks, felt, lopapeysa, rug), going round from `year % 4`, that `craftClassReachable`
    (a pattern of the class known, or an item of it in the shed); the year's own when none is (woolshed shut). Items per class:
    `CRAFT_CLASS_ITEMS` (socks: socks, gumboot socks, cloud socks; felt: dryer balls, tea cosy, slippers; lopapeysa; rug).
  - Scores (judge's common scale, `showSheepScore(state, s, cls, season)` / `showItemScore(item, cls)`, null when not eligible): colour =
    `colourShowScore` of `woolInSeason(s, season)` if its family is the named one; fine = `(30 − µm)/2.5`; longwool = mean of
    `(staple − 90)/30` and `(lustre − 4)/1.5`; breed = `0.6 + 2.4(share − 0.75) + 0.4·Δfleece/0.8 + 0.4·Δsize/7` against the breed's
    targets; rare = `1.4 + 0.6(n − 1) + 0.25·colour`. Craft = `(Q + pāua − SHOW_Q_ZERO 55) / SHOW_Q_SCALE 12`. Pāua: +`PAUA_SHOW_Q` 10
    quality on items made of it, and the same (10/12) on a pāua sheep's score.
  - Odds `fairOdds(score, season)` and field (`FAIR_FIELD_*`, `FAIR_JUDGE_SD`, 4 rivals per class) unchanged. `forecastShowSheep(state,
    id)` / `forecastShowItem(state, itemId)` → `{pWin, pPlace, text, score}`; `showSheepEntrants` / `showItemEntrants` list the eligible,
    best first. `enterFair(state, id|null)`, `enterShowItem(state, id|null)` (throw a player-readable error for an ineligible entry).
    Actions `{type:"enter", id}` and `{type:"enterItem", id}`. Selling an entered item or sheep withdraws it.
  - Judging (`judgeShow`, step 4 of the turn, sheep class field first, then craft): `SeasonReport.showResults: FairResult[]` (replaces
    `fairResult`), each with `cls`, `label`, `entry` (sheep id or `item:<id>`), `place`, `prize` (`FAIR_PRIZES` 30/15/8 per class) and
    `seen` (the forecast for that entry just before the roll: the reveal). 1st: `stats.fairsWon`/`showFirsts` +1, a sheep gets the class
    label in `rosettes`; 1st–3rd: `stats.showPlaced` +1, an item gets `ribbon = place`. Ribbon items sell at `RIBBON_PRICE` ×1.2
    (`itemPrice(kind, q, d, ribbon)`, `itemValue(state, item)`). The featured craft class's item meters jump `SHOW_DEMAND_BUMP` 0.5.
  - Report: a "The A&P show" block with one `.dcard[data-show-result=sheep|craft][data-place]` per class, the forecast seen in
    `[data-show-seen]` ("You expected: …"), then the result.
- **Orders (`core/orders.ts`).** Kinds `colour` (name + lowest band, unchanged), `item` (`item`, `count`, `stars`: N items of a kind at k
  stars or better by the deadline; the main kind once the woolshed is open), `wool` (now with `woolType`: kg of that type finer than
  M µm from one shearing; null type = any, older saves), `horns`. Still ≤ 3 on the board, ≤ 2 accepted; the first letter asks for horns.
  Generation asks only for the reachable: item orders only with the woolshed open and for a known pattern (`orderableItems`, never the
  Signature knit), stars from what the shed's best wool would make now (or one less); wool orders for a type an adult in the flock grows;
  colour asks gated by act as before. Posting an item order lifts that item's meter +0.2. Item orders fill at the turn (after the woolshed)
  from stock: the plainest fitting items (`itemsForOrder`: not the show entry or a ribbon item unless needed), `filledBy: ["item:<id>"]`.
  `forecastOrder` for items: 1 with stock in hand, else P(at least the rest) over the queue's jobs of that item finishing by the deadline
  (each at `pQualityAtLeast(seen.qLo, seen.qHi, starQ)`) plus jobs that could still be queued from the shed's best wool, one after another
  on the item's bench. `itemCountWords` ("a pair of socks", "two beanies"). Fixture: `postItemOrder(state, item, count, stars)`.
- **Pōhutukawa (`core/colour.ts` `woolInSeason(s, season)`).** In summer (`POHUTUKAWA_SEASON` 1) a pōhutukawa sheep counts as vivid red
  for colour orders (`sheepMatchesOrder(s, o, season)`, settled in the season that begins) and the show's colour class (judged in
  autumn, so in practice never there). Not for the Golden Fleece rainbow: the rainbow is judged on show day on the sheep's own wool.
- **Signature knit** (`RECIPES` `signatureKnit`: 0.9 kg, knit 10, 28 µm, base 250, step 0.5, `band: true`). Pattern (`patternHint`):
  from `SIGNATURE_ACT` (chapter index 5, "The Golden Fleece"; built at 4 as a stand-in), with `SIGNATURE_COLOURS` 3 colour families shown at I ≥ 0.5 by living farm-bred
  sheep (`bredColours`) and a rare wool in the shed or on a grown sheep. Body: any fleece, batt or yarn (suits jersey wools; not carpet).
  Band: `SIGNATURE_BAND_KG` 0.1 kg taken at queue time from the rare-wool source with most wool (`bandSource`), kept on `job.band` and given
  back on cancel; the item's `fantasy` is the band's wool (a pāua band shimmers at the show). Hidden on the workbench before chapter index 5 (`SIGNATURE_ACT`) unless its pattern is already known.
- **Golden Fleece (`core/golden.ts`).** `goldenFleeceStatus(state)` → `{open, rainbow: {family, sheep}[6], rainbowMet, rare: {met, sheep,
  wool, fleece}, knit: {met, item, q}, pieces, met}`: rainbow = six living flock sheep, one per red/orange/yellow/green/blue/purple at
  I ≥ `GOLDEN_MIN_I` 0.6 and not pale, assigned by maximum matching (`assignRainbow`); rare = a living sheep showing a fantasy wool with a
  fleece of it in the store, stock fibre, a job, or an item finished this year (`rareFleecesThisYear`); knit = a Signature knit in the shed
  at Q ≥ `GOLDEN_KNIT_Q` 70. `forecastGoldenFleece(state)` → `{p, rainbow, rare, knit, season, text}`: odds all three hold at the next show,
  from current sheep plus this season's planned lambs (400 draws from the knowledge-limited cross forecasts' swatches, twins at `twinChance`),
  the rare fleece in hand or due at a shearing before the show (auto-sell off, room in the store), and Signature knits on the benches
  finishing by the show. Its own `createRng` seeded from the state: deterministic, never moves the game rng. The show panel shows the
  checklist (`[data-golden][data-pieces]`, `[data-golden-piece=rainbow|rare|knit][data-met]`, `.gf-sw[data-family][data-has]`) and the
  forecast in words (`[data-golden-forecast]`, a percentage only with numbers) from `GOLDEN_ACT` (chapter index 5, with the show open); entering it and winning it is §16. Fixtures: `plantRainbowSheep(state, family)`, `giveSignatureKnit(state, q)`, `plantGoldenFixture`;
  deep link `?act=N&golden=1` (with `rare=steel`: all three pieces).
- **Stats for the chapters** (`Stats` in `core/types.ts`): `shearingsSold` (fleece lots sold, by auto-sell or `sellLot`), `itemTypesSold: string[]` (distinct item kinds sold), `firstFantasyFleeceSeason: number | null` (season of the first rare-wool
  fleece shorn), and, optional and defaulted on load, `showFirsts` (1st places), `showPlaced` (1st–3rd, ribbons and rosettes) and
  `signatureBest` (best Signature knit quality, or null). The goals in `core/acts.ts` read these (§1).
- **Probe hooks** (not contract): `__game.debug.giveItem(kind, q)` and `__game.debug.itemOrder(kind, count, stars)`.
- **Probe** `show.mjs`: `?panel=fair` opens the show; exactly two classes (sheep, craft) in state and panel; a sheep and an item entered
  by real clicks; sleeping to the show gives two result cards quoting the forecasts seen; a placed item's price is 1.2× its twin's (±1
  coin); an accepted item order fills from stock at the next turn; `?act=5&rare=steel&golden=1` shows three ticks and six swatches,
  selling a rainbow colour's only sheep two. `play.mjs` asserts a show season judges exactly two classes with `seen` on entries, and
  ≤ 3/2 orders; `panels.mjs` has `show` and `show-golden`. Tests: `show.test.ts`, `golden.test.ts`, `orders.test.ts`, `craft.test.ts`.
