## 7. Probe (Stream P) — `npm run probe`

Builds the game, serves `dist` on a fresh port, runs Playwright against
headless Chrome (`/usr/bin/google-chrome`, `--use-gl=swiftshader`), and:

1. Boots `?seed=7&fresh=1&nomotion=1`, waits for `body[data-ready]`, asserts no
   console errors, screenshot `probe/out/01-boot.png`.
2. Opens forecast for the first ewe via `__game.act({type:"open",panel:"forecast"})`
   or clicking, screenshot.
3. Plans a mating, sleeps, asserts `state().stats.lambsBorn >= 1` and a lamb
   with `born === season` exists, screenshot the report.
4. Plays 12 seasons with a simple greedy policy through `__game.act`, asserting
   after each: no console errors, money ≥ 0, flock ≤ cap, every accepted
   order resolves by its deadline, act only increases.
5. Deep-links every panel and screenshots each for visual review.
5a. UI (`ui.mjs`): the HUD (fresh and act 3, bag tray closed and open) and every panel at 1280×800 and
   1024×768 (`out/ui/<panel>-<width>.png`). Asserts that HUD pieces (`[data-hud-piece]`) never overlap,
   every visible button/summary is at least 36 px both ways, each panel frame is on screen, and no
   genotype-like or (before numbers) "%" text is visible. Writes visible word counts (`out/ui/words.json`;
   text inside closed `more` folds does not count).
6. Life (`life.mjs`): the sheep card mounts exactly one live portrait canvas and the world visits that
   sheep; switching cards moves it; close/Escape unmount it; the forecast never has one. With motion
   on (all four animals bought) it saves frame sequences
   (`life-world-*`, `life-close-*`, `life-sheep-*`, `life-report-*`, `life-night`) and notes fps and
   draw calls. Voices: a lamb, a ewe and a ram (card open, then a real click on the portrait) have three
   different voices with pitch lamb > ewe > ram and stay stable; a shy sheep is softer, smoother and
   shorter than a bold one; with the settings toggle off a click plays nothing (`reason: "muted"`).
6a. Care (in `life.mjs`): at act 3 the dogs/cat in the world match the owned ones; buying the collie lowers
   the Maremma card's "a wolf gets a lamb now" forecast and meter; the cat's card forecasts cheaper mouse
   seasons; after buying all four they are in `snapshot().upgrades`/`pets` and the world (`dogs`, `cat`); each
   animal card greets it and it speaks (barks terrier > collie > Maremma in pitch). Greeting a sheep raises
   fondness once per season (a second greeting the same season does not; next season it does) and floats
   hearts; a treat costs exactly 1 coin, gives more than a greeting and is refused the second time. Brushing
   (press and hold): a short press shows the ring and then removes it with no fondness change; a real 1.6 s
   hold raises fondness by exactly 6 once, the care box then says "Brushed this season", the ring was
   part-filled mid-hold, tufts of wool and hearts appear (`debug.world().portrait.hold/ring/holding/fluff/
   hearts/brushDone`), a touch hold works too, a second hold the same season adds nothing and next season it
   counts again (reduced motion as well); a short press on the collie's picture does nothing, a hold pats her
   (+6). Screenshots `brush-hold-1`, `brush-ring` (the ring half way), `brush-done`, `brush-fluff` (a frame
   read back from the portrait mid-hold), `brush-pat-hold`, `brush-pat`. A staged
   season shows "Happy sheep: +N", a wolf and mice in the report. Screenshots `care-*` (sheep card, treat,
   market pets, each animal card, report, and motion close-ups `care-close-<pet>-*`).
6a2. World (`world.mjs`, DESIGN-v3 §15 items 22–24): boots `?seed=7&fresh=1&act=1` with motion. Walk is the
   default with the farmer showing and the creek flats locked; clicking a home-paddock sheep ≥ 9 units away
   (after a WASD walk if needed) does not open the card at once, the farmer walks over (moves ≥ 3, stops within
   3.4 of it) and then the card opens and the world visits it. The felt switch turns on pan (no farmer, the
   minimap and ≥ 4 signposts showing, `localStorage` says pan), a drag moves the camera, the Woolshed signpost
   glides it there, a reload keeps pan, Tab returns to walk. The creek flats' price tag's "Open this land" opens
   the market with "Open the far paddock" in view; buying it closes the market, `#world[data-reveal]` goes
   `running` then `done`, the flats are open and the flock cap rises by exactly 4 (money is topped up first
   when the act-2 fixture is short); walking from the Creek flats signpost puts the farmer inside the flats.
   Notes frame rate, draw calls and triangles for `?act=3` normal and `&lite=1` and asserts lite has no
   shadows and fewer triangles. Screenshots `world-walk-*`, `world-pan-*`, `world-reveal-0…6`, `world-lite`,
   `world-1024`.
6a3. Dressing (`dressing.mjs`, DESIGN-v3 §15 item 27): six fixed 1280×800 views (boot walk view, home paddock
   with the flock, woolshed, creek/bush edge, winter, pan overview at half-width 30), each at `detail=full` and
   `detail=lite`, into `out/dressing/` with `perf.json` (draw calls, triangles and the world's breakdown). Asserts
   lite has no shadows, no ambient life and fewer triangles in every view, and full never flips to lite. Auto-lite:
   with every animation frame slowed to ~55 ms (an init script), `detail=auto` measures the first seconds, goes
   lite (no shadows, no ambient life) and toasts "lighter look" exactly once; the Detail setting still says Auto
   (`dressing-settings-detail.png`); a reload goes lite again without a second toast; `detail=full` never
   switches or toasts. **Every probe pins the detail**: `GamePage.boot` (and `shot.mjs`) add `detail=full` unless
   the query already has `detail=` or `lite=`, so software GL never flips a screenshot to lite mid-run.
6a4. The new look (`look2.mjs`, the default): four seasons over the home flock by day and night (at most 150
   draw calls), four seasons in Pan at half-width 30 (at most `PAN_TRIS` triangles), and the four pieces of land
   opened in turn from the act 2 fixture: each is locked before its improvement is bought and open after, its reveal
   plays once and in order, and draw calls don't pile up. No console errors. From half-width 21 out, look 2's crowns
   drop their finest leaves and cast plainer shadows (`DRAWN_BACK` in `look.ts`). Output `out/look2/`, `perf.json`.
6b. Voices (`voices.mjs`): renders lamb/ewe/ram × shy/calm/curious/bold offline in the real build,
   measures length, peak/RMS level and pitch (YIN), asserts measured pitch lamb > ewe > ram per temperament
   and near the designed pitch, lambs shorter than rams, shy ≥ 3 dB quieter than bold, and writes
   `out/voices/*.wav` plus `stats.txt` for a human to listen to.
7. Tutorial (`tutorial.mjs`): boots `?tutorial=1&fresh=1&nomotion=1` and plays all seventeen steps with
   real clicks (world sheep are clicked where the arrow points; `open` is only a fallback). It asserts that
   each step advances on its action and the mentor card never covers a ringed target, the arrow's tip or the
   panel's primary button; lamb 1 is white and polled with no card, no codex and act 0 still; lamb 2 is
   white and horned with the first card and only `cards`; the Punnet square appears only after lamb 2 (3
   polled : 1 horned, no letters, "about one lamb in four"; hover/pick; fits at 1280×800 and 1024×768); lamb
   3 is a clear red (two red doses, no blue, bright or better; Old Tom and the report card use its real colour),
   both parents get hidden-colour cards and act 1 begins; the colour square follows; the market
   step buys a ewe; the end flock is the pair, their three lambs and the bought ewe; "Let's farm!" brings the
   letters (a horns letter) with their lesson at once in Year 1; the codex has the Punnet card; the next
   season (Year 2 Spring) brings only the vet; skipping keeps two sheep and brings the letters; `?seed` alone
   has no tutorial. Screenshots `tut-01`…`tut-17`, `tut-10-hover`, `tut-10-pick`, `tut-10-1024`, `tut-end`,
   `tut-codex`, `tut-after`.
7b. Lessons (`lessons.mjs`): from `?seed=11` (no tutorial) plays to Year 4: every concept arrives alone in
   its season (vet 4, farm 6, dogs 8, cat 10 exactly; letters in year 1; act concepts staged by setting the
   act, never in a calendar season), each with its lesson (hidden behind the report, shown after); no fox or
   mice before dogs/cat; the orders, vet, farm, dogs and cat lessons are completed by real clicks where the
   arrow points (the world hotspot, else the HUD button; Accept; the ringed Test; Got it; Maybe later; buying
   Mog); the farm lesson resumes after a sleep; the forecast shows ten lambs as a 5 × 2 grid, all visible without scrolling, and long names clear
   of their hints at 1280×800, 1024×768 and beside a lesson card. Screenshots `lesson-<id>-1`, `lesson-vet-2/3`,
   `lesson-dogs-2`, `lesson-cat-2`, `lesson-farm-resumed`, `forecast-1280`, `forecast-1024`, `forecast-lesson-1280`.
8. Records a 10 s webm of the idle world.

Exit code non-zero on any failure; prints a one-screen summary. Artifacts in
`packages/game/probe/out/` (gitignored).
