## 16. The Golden Fleece ending (DESIGN-v3 Phase 7, step B)

- **Chapters.** Origin's ladder (§1, `config.ts` `ACTS`, `core/acts.ts`): `state.act` is the chapter index 0–5 (DESIGN-v3 ch0–ch5),
  players read "Chapter N+1". `ActDef` and `ActInfo` gain `who` (the speaker of the chapter's line); `chapterLabel(info)` gives
  "Chapter N · title" ("Endless pastures" after the ending) for the board, the HUD goal pill and the report banner. Chapter 4's ribbon
  (index 3) counts `stats.showPlaced` (1st–3rd in either show class). The last chapter's goal is `state.ending !== null`.
- **Gates (core index):** Rare wool show class 4 (`RARE_CLASS_ACT`); Signature knit 5 (`SIGNATURE_ACT`); Golden Fleece class 5
  (`GOLDEN_ACT`). The rest stay as origin set them. Upgrades say "Available from Chapter N".
- **The Golden Fleece entry (`core/golden.ts`).** `enterGolden(state, on)` (action `{type:"enterGolden", on}`, click `[data-entergolden=1|0]`)
  needs `goldenOpen` (index ≥ 5 and the show open); it stores `state.fair.golden = { season, seen: {p, text} }`, the forecast shown at
  that moment. `scheduleShow` clears it (one show). On show day the sim takes the entry before `judgeShow` and calls
  `judgeGolden(state, entry)` right after it: `SeasonReport.golden: GoldenResult { season, met, pieces, rainbow, rare, knit, seen
  {p, text, season}, text }` (null when nothing was entered). No rng. The first win sets `state.ending = { shown: false, season, golden }`
  and `SeasonReport.endingReached`; later wins only report. The show panel: `[data-golden][data-entered]`, the entry control
  `[data-golden-entry]`, and once entered `[data-golden-entered]` quoting the forecast seen. The report's show block adds
  `.golden-result[data-golden-result][data-met]` with `[data-golden-seen]` and `[data-golden-piece-result]` per piece, and the
  `[data-ending]` banner. Closing that report opens the `ending` panel (`[data-ending-golden]`, the same quote). "Keep farming": free
  play, `currentAct().endless`, title "Endless pastures", the chapter stays 5, no second ending.
- **Removed:** `registryStatus`, `checkEnding`, `REGISTRY_*` (the v2 registry stood in for the ending).
- **Fixtures.** `fastForward(seed, act, rare?, golden?)` (`src/debug.ts`) reaches index 5; a show entry at index 3, a visiting ram hired at
  index 4; `golden` plants a steel sheep and its fleece unless `rare` names others, so `?act=5&golden=1` is one show away from winning.
  The UI fixture `act5` holds a won Golden Fleece (`ending.golden`).
- **Sim farmer (`scripts/policy.ts`).** Origin's behaviour for ch0–ch4; in ch5 it keeps the last sheep of each rainbow colour, mates and
  buys for missing ones, keeps one rare fleece in the store from ch4, queues a Signature knit and enters the collection whenever its
  forecast is above zero. Untuned (step C). The blind summary prints each chapter against the §10.1 targets.
- **Probe** `chapters.mjs` (in `npm run probe`, after `show`): six stops in the HUD and on the board ("Chapter 6 · The Golden Fleece");
  at `?act=4` no Golden Fleece class and the entry refused; at `?act=2` no rare-gene screen, at `?act=3` one; on `?act=5&golden=1` the
  collection entered by a real click keeps the forecast shown; Next season never ends the game before show day; on show day the
  report's Golden Fleece card quotes the forecast seen, `state.ending` is set that season, closing the report opens the ending panel
  with the same quote; "Keep farming" gives the endless HUD goal and a further season sleeps with no second ending. `panels.mjs`: show
  at `act=3`, show-golden at `act=5`, tree at `act=4`, ending at `act=5`. `breeds.mjs` and `breedlooks.mjs` sell a grown sheep to make
  room or coins, as a player would.
