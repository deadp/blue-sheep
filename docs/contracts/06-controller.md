## 6. Controller (Stream D) — `packages/game/src/app.ts`

- Boots: reads URL params, loads save (localStorage `blue-sheep-save-v4` since the six chapters; the v3 key is not migrated; v1/v2 keys are never loaded
  or touched — DESIGN-v3 §15 item 5 — and a returning player's title says "A new season at Kōwhai Creek"
  once, `view.oldSave`, remembered by `blue-sheep-v3-hello`) or shows title. Auto detail remembers a lite
  decision (`autolite.ts`, key `blue-sheep-autolite`): the next boots start lite, and it re-checks on the
  10th remembered boot or after 7 days (choosing Auto in Settings forgets it; URL-pinned detail ignores it). Builds `WorldView`, renders HUD, subscribes clicks.
- **Deep links** (needed by probes and screenshots):
  `?seed=N` new game with seed (ignores save, does not overwrite it until the
  player acts), `?tutorial=1` a new tutorial game (with `?seed=N` if given; not saved until the player
  acts; `?tutorial=0` or no param keeps the normal start), `?panel=<name>` open a panel on boot, `?act=N` new game
  fast-forwarded to act N with a fixture flock (debug), `&rare=<id>[,<id>…]|all` (with `?act=N`, debug: a grown sheep that
  shows that rare wool — `steel` `cloud` `glow` `paua` `pohutukawa` `southerly` — its carrier parents on record, and one of
  its fleeces in the store; §14), `?nomotion=1` disable
  animation (the world then draws a frame only when something changes, see `settled()` below), `?fresh=1` clear save, `?lite=1` the cheaper world (no shadows, fewer tufts and wool locks, pixel
  ratio 1; same as `?detail=lite`), `?detail=auto|full|lite` pin the world's detail for this page (overrides the
  setting), `?move=walk|pan` override the saved walk/pan setting (`localStorage["blue-sheep-move-mode"]`).
  `?fleece=e|0|old|a|b|c|d` (debug, world3d/fleece.ts) picks the base fleece look: the default is `e` (soft lumpy felted shell with a per-pixel curl / staple-lock shader); `0` or `old` is the previous lock-bubble fleece; `a`-`d` are the comparison experiments; `&steelv=0..3` picks the steel coil pattern (default 2).
  The default look is look 2 (world3d/look.ts and buildings.ts); `?look=1` draws the first one, kept to compare. Look 2 has low warm sun, textured pasture, clumped grass,
  leafy plants and hedges, iron-roofed weatherboard buildings, a flowing creek with foam at its banks, a breeze through the
  leaves and grass, and patchy winter snow; `&light=afternoon|morning` places its sun (default afternoon). It never changes
  the game, the walk grid or where sheep stand. The garden's front hedge replaces its fence, with two gate posts. With
  motion reduced the breeze and the creek stand still (`debug.world().wind` is their clock).
  `?wool=0|1|2|3` (opt-in, world3d/fleece.ts) picks the fleece: 0 the plain one (the default with `?look=1`), 1 velvet (the
  default), 2 fluffy, 3 curly. Like the look, it changes only the drawing.
  `__game.debug.dye(hexes)` (not contract) lays those wool colours over the flock in turn, for colour sheets.
  `__game.debug.camera(x, z, halfW)` (not contract) points the world camera for probe sheets;
  `__game.debug.breakdown()` (not contract) is the world's draw breakdown.
- **Detail setting** (DESIGN-v3 §15 item 27): Settings → "Detail: Auto / Full / Lite" (`data-detail`, saved in
  `localStorage["blue-sheep-detail"]`, default auto; not game state). Changing it builds a fresh world with that
  detail (like Calm motion). On auto, when the world reports `onAutoLite`, the Auto button reads "Auto · lite" and
  the player is told once, ever: toast "Switched to a lighter look for smoother play — change in Settings"
  (`localStorage["blue-sheep-autolite-told"]`); later boots may switch again, silently.
- **Probe hook**: `window.__game = { state(): GameState, act(action: Action): void, snapshot(): WorldSnapshot, settled(): Promise<void>, version: string }`
  where `Action` mirrors the core actions:
  `{type:"plan", ewe, ram} | {type:"sleep"} | {type:"buy", id} | {type:"sell", id} | {type:"sellLot", id} | {type:"sellLots", wool} | {type:"autoSell", on} | {type:"test", id, locus} | {type:"screen", id} | {type:"accept", id} | {type:"enter", id} | {type:"hire"} | {type:"upgrade", id} | {type:"treat", id} | {type:"brush", id} | {type:"newGame", seed} | {type:"open", panel, id?, tab?} | {type:"close"} | {type:"tutorial", op:"start"|"ack"|"skip", seed?} | {type:"lesson", op:"ack"|"skip"}`.
  Opening an own sheep's card (`open` sheep) or an animal's card (`open` animal with a PetId) greets it
  (fondness, once per season; hearts in the field; saved). The animal card also glides the camera to the
  animal, which speaks (bubble + bark/mew).
  `window.__game.tutorial()` returns `{ step, id, done }` or `null` (no tutorial). `body[data-tutorial]`
  holds the running step number, or `""`. `window.__game.lesson()` returns `{ current: { id, title, step,
  count, stepId, stepTitle, ack, shown } | null, done: string[], all: { id, steps }[] }`; `body[data-lesson]`
  holds `"<id>:<step>"` while a lesson is shown, or `""`.
  Also sets `document.body.dataset.ready = "1"` when the first frame has
  rendered and `document.body.dataset.panel = <open panel name or "">`.
  `settled()` resolves once the world has drawn a frame showing the current state and the browser has had the
  next animation frame to put it on screen. With reduced motion (`?nomotion=1` or the Calm motion setting) the
  world draws only when something changes (a snapshot, the camera, hover, a resize, an animation still playing
  out such as hearts or a night fade, or auto detail still measuring), so a probe awaits `settled()` before a
  screenshot (`GamePage.screenshot` does) instead of relying on a frame every tick. `data-ready` is set after the
  first `settled()`. `WorldView.invalidate()` asks for a frame; `debug.world().frames` counts main-view frames drawn,
  and its `calls`/`triangles` are the last main-view frame's (portraits use the same renderer).
  `window.__game.debug.world()` (not contract) returns `WorldView.debugStats()` for probes.
  Also (not contract): `debug.lastSound()` (the last bleat's voice params, `steps`, `played`, `reason`
  = `muted | locked | no-audio | busy`), `debug.voiceOf(id)` and `async debug.renderVoice(id | VoiceInput,
  "one" | "random")` (offline render: `{ voice, steps, sampleRate, samples }`).
  Lambing ceremony (not contract): `debug.chimes()` returns `{ asked, played, reason, pending }`, read-only: the report's chimes asked for,
  the ones that really sounded (none before the page's first tap, none while muted: `reason` is then `locked` or `muted`), and how many are
  still waiting to play (Skip and closing the report drop them). The report's lamb cards carry `data-key` (the wool class key, the
  forecast's swatch key) and each stamp cell `data-sheep`; `.born.first` / `.stamp-cell.first` mark the first-of-kind tier. The "Short lambing"
  setting is `localStorage["blue-sheep-short-lambing"]` (not in the save); Skip is one-off. `probe/ceremony.mjs` checks them.
- Fondness in voices: `voiceFor({..., fondness})` warms a flock sheep's delivery (smoother, less breathy, a
  little rising, and sometimes an extra happy bleat) without changing pitch, vowel or length.
  `petVoiceFor(kind, fondness)`: terrier yap-yap(-yap) ~560 Hz, collie woof(-woof) ~340 Hz, Maremma one deep
  WOOF ~175 Hz, cat "mrrp? mew" ~540 Hz; `Voice.species` is "dog" | "cat".
  Hook extras (not contract): `debug.fondness(id)`, `debug.petPoint(id)`, `forecast.upgrade(id)`. Phase 8: `debug.screenPoint(id)`
  (a sheep, pet or hotspot on screen, with `inView`), `debug.focus(id)` (glide the camera there, as a signpost does) and
  `debug.crowd(n)` (n stand-in sheep added to the snapshot by the paddock rule, ids `crowd<k>`; 0 removes them; the perf crowd).
  Hotspot ids `shed` and `fairground` are the woolshed and the showground (DESIGN-v3 names; the ids stay).
- Voices (`src/audio/`): `voiceFor({id, sex, adult, ageSeasons, size, personality})` is pure and stable per
  sheep (lamb > ewe > ram in pitch, bigger = a little lower, per-id variation; shy soft/breathy/falling
  "meh", calm steady "baaa", curious rising and often double, bold loud/rough/long, sometimes "BAA-A-A").
  The controller plays a sheep's voice when its card opens (world click, list, tutorial meetings), when
  the live portrait or the already-visited sheep is clicked, and a soft chorus of up to four new lambs
  when the season report opens. The AudioContext is created only inside a user gesture; at most four
  bleats overlap and one sheep can't repeat within 350 ms. Settings has **Sheep voices** on/off and a
  volume slider (`localStorage` `blue-sheep-sound`, `blue-sheep-volume`; not game state).
- Sheep card life: after every render, if the sheep card is open the controller mounts the live
  portrait into `[data-live-portrait-slot]` and calls `world.attend(id, {offsetPx})`; otherwise it
  stops the portrait and calls `world.attend(null)`.
- Sleep flow: world.sleepTransition() → core.advanceSeason → world.setSnapshot
  → world.dawn() → report panel; celebrate() for blue lambs and discoveries.
