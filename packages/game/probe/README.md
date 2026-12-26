# Probes

Behavioural checks that build the real game, serve it, drive it in headless
Chrome and leave evidence (PNG, webm, log) in `probe/out/`. They exist because
passing unit tests do not prove the game runs. Spec: `docs/CONTRACTS.md` §7.

## Commands (repo root)

| Command | What it does |
|---|---|
| `npm run probe` | build, then every step in `ALL` (`run.mjs`), in that order; summary table; exit 1 on any failure. Over two hours without a GPU |
| `npm run probe:changed` | build, then smoke and the steps `routes.mjs` gives for your uncommitted changes. `-- origin/complete-game` compares with a branch; `-- --plan` only prints the steps |
| `npm run probe:quick` | build, then smoke only |
| `node packages/game/probe/run.mjs play panels` | build, then just the named steps |
| `node packages/game/probe/<step>.mjs` | one step standalone (any step) |
| `npm run probe:shot -- "?seed=7&panel=vet" vet` | build and screenshot any deep link to `out/vet.png` (`--no-ready` for builds without the controller) |
| `npm run serve` | build and serve on `0.0.0.0:4173` for a human; prints the LAN URL |

`PROBE_NO_BUILD=1` reuses the previous probe build (`probe/.build/`). Use it
only when nothing under `src/` changed since that build.

Every run builds into `probe/.build/` (never `packages/game/dist`), serves on
a fresh port, and kills the server and browser on exit, Ctrl+C or crash.
Don't point a probe at a long-lived dev server. Stale builds give you
screenshots of old code.

The game's world detail defaults to "auto" (it measures frame times and may drop
to lite on a slow machine, which headless software GL always is). `GamePage.boot`
therefore adds `detail=full` to every query that doesn't already say `detail=` or
`lite=`, so screenshots are stable. Pass `detail=lite` / `lite=1` / `detail=auto`
explicitly to test the other modes.

With `nomotion=1` the world draws a frame only when something changes. `GamePage.screenshot`
awaits `__game.settled()` first (the current state drawn and on screen); call `g.settle()` before
any `g.page.screenshot(...)` you take yourself.

Software GL (SwiftShader) splits each draw over one thread per CPU and waits for all of them, so a
busy box stalls it badly (a frame took 4-5x longer with 6 threads than with 4 here). The harness
therefore starts Chrome through `taskset` on at most 4 CPUs (two fewer than the box has);
`PROBE_CPUS=all` or `PROBE_CPUS=<n>` overrides. `PROBE_SLOW=<n>` waits n times longer before a
step gives up, for a box that other work keeps busy; it never relaxes a rule.

## Steps

- **smoke.mjs**: boots `?seed=7&fresh=1&nomotion=1` (`01-boot.png`). Opens the
  forecast for the first adult ewe (`02-forecast.png`). Plans that ewe with the
  first adult ram, sleeps, and asserts `stats.lambsBorn >= 1` and a flock sheep
  with `born === state().season` (`03-report.png`).
- **play.mjs**: plays 12 seasons with a greedy policy using only `__game.act`
  and `__game.state`. After every sleep it asserts: no console errors;
  `money >= 0`; `flock.length <= flockCap`; `act` never goes down; no accepted
  order is still open past its `deadline`; and if any mating was planned, a lamb
  was born unless illness or loss was reported.
- **breedlooks.mjs**: one portrait per breed plus a crossbred lamb (`out/breedlooks/`); a bred lamb's snapshot carries its blend
  (shares sum to 1, the parents' breeds); a forecast with a long shot shows one marker swatch outside the ten.
- **woolstore.mjs**: a shearing adds one lot per adult (none with auto-sell on); three lots sold by real clicks pay the price on
  each button and lower that wool type's meter. Shots `woolshed`, `market-wool-before`, `market-wool-after`.
- **craft.mjs**: socks queued by real clicks are finished after three seasons, never two stages in one, at a quality inside the
  band the forecast showed; selling them pays the item price and lowers the socks meter by 0.10. Shots `craft-*`.
- **world.mjs**: walk mode (the farmer follows a path to a clicked sheep, then its card opens), pan mode (minimap, signposts,
  kept after a reload), and buying the creek flats: the reveal plays, the cap rises by four, the farmer can walk in. Slow (20
  minutes or more without a GPU). Shots `world-walk-*`, `world-pan-*`, `world-reveal-*`, `world-lite`, `world-1024`.
- **panels.mjs**: deep-links each panel in `PANELS` (`?panel=<name>`, plus
  `&act=N` for gated panels), waits for `body[data-panel=<name>]`, and
  screenshots `panel-<name>.png`. Fails on console errors.
- **ui.mjs**: the felt UI rules at 1280×800 and 1024×768: the HUD (fresh and act 3, with the
  bag's tray closed and open) and every panel in `PANELS` plus a mid-game forecast, sheep card and
  report. Asserts no overlapping HUD pieces (`[data-hud-piece]`), hit targets of at least 36 px, panels on
  screen, and no genotype or early "%" text. Screenshots `out/ui/<name>-<width>.png`; visible word counts
  in `out/ui/words.json`. `UI_PROBE_LENIENT=1` reports instead of failing (for before/after audits).
- **life.mjs**: the sheep card's live portrait and the world's visit. Asserts one
  `canvas[data-live-portrait]` in the open sheep card, that switching cards moves
  it, that closing (button, `close` action, Escape) removes it and releases the
  sheep, and that the sheepdog is drawn exactly when the dog improvement is owned
  (`__game.debug.world()`). With motion on it saves 6-frame sequences 300 ms
  apart (`life-world-*`, `life-close-*` zoomed in, `life-sheep-*`,
  `life-sheep-bleat`, `life-night`, `life-report-*`) and notes fps and draw calls.
  Voices: opening a card and clicking the portrait of a lamb, a ewe and a ram gives three different
  voices (`__game.debug.lastSound()`), pitch lamb > ewe > ram, stable per sheep; shy is softer, smoother
  and shorter than bold; the settings toggle mutes. Brushing (press and hold): a short press does nothing
  and its ring goes away; a full hold (~1.2 s) raises fondness by 6 once a season ("Brushed this season"),
  with a filling ring, tufts and hearts (`brush-hold-1`, `brush-ring`, `brush-fluff.png` read back from the
  canvas mid-hold); holding the collie's picture pats her, a short press does not.
- **colour.mjs**: pigment colours in the live game (DESIGN-v3 Phase 2) on the `?act=3` farm: world sheep are
  drawn in their phenotype's wool hex and family; a coloured sheep's card lights one dot per dose; the vet
  offers a pigment test per colour and a test pins both genes; the forecast's ten swatches match the core
  litter (`panels.mjs assertSwatches`); report cards wear the lamb's wool. Shots `colour-*`.
- **breeds.mjs**: breeds and wool types (DESIGN-v3 Phase 3): at `?act=3` the market offers >= 3 breeds and no
  Icelandic; at `?act=4` an Icelandic ewe is on offer; a bought sheep's card shows its breed and a known wool
  type; the world snapshot carries >= 3 breeds. Shots `breeds-*`.
- **rare.mjs**: rare wools (DESIGN-v3 Phase 6) from the `?seed=7&act=4&rare=steel` fixture (a grown steel sheep, its carrier parents on record, a
  steel fleece in the store). Asserts from game rules: the world draws the steel sheep with a metallic material (`debug.world().fantasy`, metalness
  >= 0.5) and its card wears the "Steel wool" tag; the codex's Rare wools page has six silhouettes with exactly one filled (and a fresh farm shows
  none); a steel-glove job is queued by a real click from the steel fleece and refused for an ordinary one; the vet's rare-gene screen forecasts
  in words (and the forecast is positive; the unit test checks it equals the entropy a real screen removes), costs 20 coins, tests all six genes and lists each with its confidence dot, the carrier
  parent being told it carries steel; the carrier pair's forecast says "about one lamb in four could have steel wool"; a steel lamb arrives
  within 14 seasons (the carrier pair and the steel ewe with the carrier ram are both planned each season, selling a spare sheep when the farm is full) and the report names it with Old Tom's line and a sparkling card. Then `?rare=all`: every fantasy sheep is in the snapshot
  with its wool id, steel is metallic, pāua is a `MeshPhysicalMaterial` with iridescence, only cloud sheep lift off the grass, the glow-worm
  fleece's emissive rises at night (`debug.night(1)`), pōhutukawa is crimson-tinged except in winter, and a contact sheet of the six portraits is
  written. Shots: `rare-steel-card`, `rare-codex`, `rare-codex-empty`, `rare-gloves`, `rare-vet-before`, `rare-vet-after`, `rare-forecast`,
  `rare-report`, `rare-glow-night`, `rare-looks`. `panels.mjs` also has `codex-rare` and `vet-screen` (both `rare=steel`).
- **show.mjs**: the A&P show (DESIGN-v3 Phase 7, step A). `?seed=7&act=3&panel=fair` (the old panel name is an alias) opens the show
  panel with exactly two classes, one sheep and one craft (state and `[data-show-class]` agree). Two twin items of the craft class at
  quality 100 come from `__game.debug.giveItem`; the best sheep and one twin are entered by real clicks; sleeping to the show gives two
  `[data-show-result]` cards whose `[data-show-seen]` quotes the forecast the player saw for each entry; a placed item wears a ribbon
  and its Sell price is 1.2× its twin's (±1 coin). An item order (`__game.debug.itemOrder`) is accepted by a click, shows on the board
  with its forecast, and fills from stock at the next turn. Then `?act=5&rare=steel&golden=1`: the Golden Fleece checklist shows three
  ticks and six filled swatches; selling the sheep that stands for a colour (until no other can) leaves two. Shots: `show-sheep`,
  `show-craft`, `show-craft-1024`, `show-report`, `show-ribbon`, `order-item-letters`, `order-item-board`, `show-golden`,
  `show-golden-1024`, `show-golden-two`. `panels.mjs` has `show` and `show-golden`.
- **chapters.mjs**: the six chapters and the Golden Fleece ending (DESIGN-v3 Phase 7, step B; CONTRACTS §16). `?act=N` is the chapter's
  core index (0–5; the player reads "Chapter N+1"). Rules: six stops in the HUD and on the board; at `?act=4` no Golden Fleece class and
  the entry is refused; the vet's rare-gene screen is absent at `?act=2` and offered at `?act=3`; on `?act=5&golden=1` the collection is
  entered by a real click (the entry keeps the forecast shown), Next season never ends the game before show day, the show-day report's
  Golden Fleece card and then the ending panel quote that forecast, `state.ending` is set on show day, and after "Keep farming" the HUD
  goal is the endless one and a further season brings no second ending. Shots: `chapters-board`, `golden-entry`, `golden-entered`,
  `golden-report`, `ending`, `endless-hud`, `gate-show-ch5`, `gate-vet-ch3`.
- **dressing.mjs**: the world dressing pass (DESIGN-v3 §15 item 27). Six fixed views at 1280×800 (boot walk
  view, home paddock with the flock, woolshed, creek/bush edge, winter, pan overview), full and lite, into
  `out/dressing/` with `perf.json` (draw calls, triangles, the world's `__game.debug.breakdown()`). Asserts lite
  drops shadows, ambient life and triangles; auto detail with every frame slowed to ~55 ms goes lite and toasts
  once (not again after a reload); `detail=full` never switches. Before/after sheets:
  `node probe/dressing-sheet.mjs <beforeDir>`.
- **look2.mjs**: the default look (look 2), into `out/look2/` with `perf.json`. Four seasons over the flock by
  day and night (≤ 150 draw calls), four seasons in Pan (≤ `PAN_TRIS` triangles), and the four pieces of land bought
  in turn: locked before, open after, revealed once and in order, draw calls not piling up, no console errors. Shots:
  `<season>[-night]`, `<season>-pan`, `land-<area>-{before,during,after}`.
- **voices.mjs**: we can't listen headless, so it renders lamb/ewe/ram × shy/calm/curious/bold bleats
  offline (`__game.debug.renderVoice`), measures length, peak/RMS and pitch (YIN), asserts the ordering,
  and writes `out/voices/*.wav` (plus `series-*.wav`, the 1–3 bleat series as played) and `stats.txt`.
- **tutorial.mjs**: boots `?tutorial=1&fresh=1&nomotion=1` and plays all seventeen
  tutorial steps (three lambings of the same pair) with real clicks. World sheep are
  clicked where the tutorial's arrow points, with `open` as a fallback that the
  summary reports. It asserts that each step advances on its action and that the
  mentor card never covers a ringed target, the arrow's tip or the panel's primary
  button; lamb 1 is white and polled (no card, no codex), lamb 2 is white and
  horned (the first card, the codex), lamb 3 is black (colour cards, act 1); the
  Punnet square appears only after lamb 2, shows 3 polled : 1 horned with no
  letters, lights copies/cells on hover and click and fits at 1280×800 and
  1024×768; a ewe is bought; no handover; "Let's farm!" brings the horns letter and
  its lesson at once; the next season (Year 2 Spring) brings only the vet. Skipping
  is checked too. Screenshots: `tut-01..tut-17.png`, `tut-10-hover`, `tut-10-pick`,
  `tut-10-1024`, `tut-end`, `tut-codex`, `tut-after`.
- **lessons.mjs**: the pacing calendar and Old Tom's mini-lessons from `?seed=11`
  to Year 4: each concept arrives alone on schedule (vet Y2 Spring, improvements Y2
  Autumn, dogs Y3 Spring, cat Y3 Autumn) with its lesson; no fox before dogs; the
  orders, vet, farm, dogs and cat lessons are completed by real clicks; a lesson
  resumes after a sleep; the forecast keeps ten lambs on one row and long names
  clear of the hint at 1280×800 and 1024×768. Screenshots `lesson-*`, `forecast-*`.
- **birds.mjs** (Phase 9): with `?bird=all` the six native birds are drawn (at most six draw calls), each in view after `debug.focus`;
  a real click opens its card and greets it (+8); the kea's Offer resolves the strong item (wrecked or Kea-proof) once a season; a bird
  not on the farm lists its checklist. Shots `bird-<id>`, `birds-kea-offer`.
- **hotspots.mjs** (Phase 8): every hotspot (house, shed, market, vet, fairground, mailbox) is in view after `debug.focus`, in walk and
  in pan mode (`hotspot-<id>.png`); `debug.crowd` brings the drawn flock to 40, every sheep in a land zone or the barn, and the draw
  calls, triangles and frame rate go to `out/hotspots-perf.json` (`hotspots-crowd.png`): the Phase 8 perf baseline.
- **ceremony.mjs**: the lambing ceremony (stamps, forecast marks, first-of-kind tier, Skip, Short lambing, chimes). From `?seed=7&fresh=1&nomotion=1`
  a mating is planned by real clicks and the HUD's Next season pressed: every lamb in the report has one stamped swatch in its wool and exactly one
  fc-mark, and the mark is the rule's (a hit when the lamb's wool class is an unused one of the ten tiles the report quotes; a hit's class is among the
  classes of `forecast.cross` taken before planning); three lambings are checked. On `?act=4&rare=steel` (with `rareSeen.steel` cleared in the page: this farm
  has not met steel) the carrier pair's steel lamb is first-tier (card and stamp, glowing) and an ordinary lamb in the same report is not; exactly one
  first per unseen rare wool; a later steel lamb is rare but not first. With motion on: Skip stops every running animation, hides itself, keeps all cards and
  stamps, silences waiting chimes and is not remembered; Short lambing writes `localStorage["blue-sheep-short-lambing"]`, survives a reload (the next report is
  quick, no Skip, ordinary lambs silent) and the save gains no field. Chimes (`__game.debug.chimes()`): none sound before the first tap on the page, and none
  after Mute. Shots: `ceremony-ordinary`, `ceremony-first`, `ceremony-short`.
- **video.mjs**: records 10 s of the idle world with motion on to `idle.webm`.
  Watch it for flicker and jitter.

When a step fails, the harness saves `<step>-FAILED.png`. The full browser
console is in `out/log.txt`.

## Agent playtests (not part of `npm run probe`)

`probe/playtest/` lets an agent play the game the way a person does: it sees screenshots, the text on screen and the
numbered controls, and never reads `window.__game` state. Probes check rules; a playtest finds what confuses a player.

1. Start the browser: `node packages/game/probe/playtest/server.mjs --session <name> [--query "?seed=11&fresh=1"]`
   (builds into `probe/.build-playtest`, control server on 127.0.0.1:47231; leave it running).
2. Give the playing agent `probe/playtest/BRIEF.md` plus a goal and a move budget. It drives the game with
   `node packages/game/probe/playtest/cli.mjs look | click N | xy X Y | key K | drag | wheel | wait` and writes `journal.md`
   and `report.md` next to its screenshots in `probe/playtest-out/<name>/` (gitignored; `session.log` lists every command).
3. Stop: `node packages/game/probe/playtest/cli.mjs stop`. Move findings worth keeping into `docs/BACKLOG.md`.

## Contract the game must meet

Defined in `docs/CONTRACTS.md` §6. In short:

- `document.body.dataset.ready = "1"` once the first frame has rendered, within 20 s.
- `document.body.dataset.panel` = the open panel name, or `""` when none is open.
- `window.__game.state()` returns the GameState; `window.__game.act(action)`
  dispatches an action and throws a player-readable Error when the move is
  illegal. The probe treats a thrown Error as a refused move, not a failure. Any
  `console.error` or uncaught exception is a failure.
- Optional: `window.__game.forecast = { cross(ewe, ram), order(id), fair(id) }`.
  When it exists, play.mjs picks rams by P(blue) and accepts orders with
  `pFill >= 0.5`.

## Adding a probe

1. Create `probe/<name>.mjs` that exports a `Step`, i.e. `{ name, run(ctx) }`.
   `ctx.newPage()` returns a `GamePage` (`boot`, `act`, `state`, `waitPanel`,
   `waitState`, `settle`, `screenshot`, `assertNoErrors`). Use `ctx.artifact(path)` and
   `ctx.note(text)` to add lines to the summary. Throw `ProbeError` to fail.
2. End the file with `if (isMain(import.meta.url)) runSteps([step]);`.
3. Register it in `ALL` in `run.mjs`, add it to the files it covers in `routes.mjs`, and describe it under Steps above
   (`src/architecture.test.ts` checks all three).
4. Derive expectations from game rules, such as "a planned mating yields a
   lamb". Don't assert pixel values. Screenshots are for a human, or an agent
   using the Read tool, to look at.
