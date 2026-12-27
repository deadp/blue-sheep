## 8. Settled details (from the probe stream)

- `open` action accepts an optional `id`: `{type:"open", panel:"forecast", id?: sheepId}`;
  without `id`, forecast opens for the first adult ewe, `sheep` opens the first
  flock sheep. `?panel=sheep` and `?panel=report` must render without extra params.
- `Order.deadline` is an **absolute season index**.
- Flock cap field is `state.flockCap` (kept from v1).
- Illness is flagged as `sheep.ill: boolean` (true → misses breeding this season);
  the event record also names the sheep.
- `state().stats.lambsBorn` must exist and increase when lambs are born; lambs
  have `born === state.season` after the sleep that produced them.
- `window.__game.forecast = { cross(ewe, ram), order(id), fair(id) }` is required (`fair(id)` is the A&P show's sheep-class forecast;
  extras: `show()` (this year's classes), `show(sheepId | itemId)`, `golden()`)
  (thin wrappers over core forecast functions) so the play probe can act.
- Readiness: `document.body.dataset.ready = "1"` after the first rendered frame;
  `document.body.dataset.panel` mirrors the open panel name or `""`.
- Panel names the probe deep-links: title, help, sheep, animal, forecast, board, market,
  settings, report (any act); orders, vet, codex (chapter index ≥ 1); show (index ≥ 3, the `fair` concept; `?panel=fair` still works);
  tree (index ≥ 4); ending (index 5, `?act=5&golden=1` plants a won-next-show farm; the ui fixture `act5` holds a won one). `?act=N` grants every concept up to act N at once
  (`enterAct(…, { grant: true })`); a normal game opens them one at a time (Pacing, §1).
- Chrome needs `--enable-unsafe-swiftshader` (already in the probe harness).
- Chapter numbering: `state.act` and `?act=N` use the core index 0–5. Every player-facing
  label (HUD goal pill, board goal card, report chapter banner; `chapterLabel`) shows it 1-based, so core
  index 1 reads "Chapter 2 · Hidden colours". `?act=N` plays a few greedy seasons from
  `newGame(seed)` and enters each act on the way (`src/debug.ts`), so the panels have
  lambs, pedigree, orders and show history to show.
- The farmhouse and the shed hotspots both open the board (planned matings + Sleep);
  the HUD Sleep button sleeps directly. Mailbox → orders, fairground → show, vet → vet,
  market → market. Locked buildings show a toast instead of an empty panel.
