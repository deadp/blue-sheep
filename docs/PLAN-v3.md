# Plan: v3 Phases 8 to 10

Sources: DESIGN-v3 §8, §9, §10.1, §13 and docs/BACKLOG.md. Plan only, no game code. Q = open question.
Already in the repo: `world3d/valley.ts` (areas as typed data) and `ambient.ts` (cosmetic birds). Phase 8 grows these.

## Order: 8, then 9, then 10

- Phase 8 first: birds need bush-edge perches, and chapter unlocks need zones to exist.
- Phase 9 second: it needs Phase 7 chapters (tūī ch2, kākā and ruru ch3, kiwi ch4, kea ch5) and `benchBonus`.
- Phase 10 last and optional: models swap into a stable map and bird set.
- Gate: the Phase 7 median check (BACKLOG, PR 20 measure) passes first, or the chapter targets move. (08-12-2026: Phase 7 called
  done at Golden Fleece 83 % of 30 blind seeds, median season 43 against 36; the user moved on to Phase 8.)

## Phase 8: River valley map

- Format: typed TS data in `valley.ts` (`Area` rects, creek spline points, hotspot list). No JSON, no loader, no save change.
- Size: farm floor flat at y = 0, strip about 140 x 60 units (u -30 to 110), plus the village and showground.
- Draw budget: at most 150 draw calls at play zoom with 40 sheep (60 fps laptop, 30 fps swiftshader).
  Terrain, creek, fences and plantings stay instanced and tiled (BACKLOG: tile the locked-land meshes).
- Chapter link: `WorldSnapshot.zones` comes from chapter unlocks: flats and bush edge I ch2, bush edge II and
  showground ch3, terraces ch4, high country ch5.
- Risk: pan camera plus 40 sheep may miss the fps budget; measure with the idle probe before adding dressing.
- Q1 (answered 08-12-2026): the pan camera applies to all saves, old and new.
- Q2 (answered 08-12-2026): the high country is built, empty, in Phase 8; Phase 9 adds the kea.

### Phase 8 build plan (08-12-2026; gap analysis against the world pass f0f1f73 and dressing pass d6f249d)

Built already: heightfield, creek, bridge, road, showground, static bush edge, flats (`paddock`), far bank (`meadow`), pan mode,
minimap, signposts, `focus()`. Pan is a localStorage setting, so "pan for all saves" needs no migration.

User answers (08-12-2026): two new upgrades, `hill` (the terraces; chapter index 4, 300c, +6, needs `meadow`) and `high` (the high
country; index 5, 400c, +8, needs `hill`); the flats and far bank keep today's gates; the cap max rises 34 to 48, checked with the
blind sim in a separate balance commit. Engineering calls: hotspot ids `shed` and `fairground` stay (aliases for woolshed and
showground in CONTRACTS); the perf budget is at most 150 draw calls at play zoom and at most +20 % median frame against the step-1
baseline (30 fps in SwiftShader is not reachable: about 360 ms a frame at full detail); 60 fps on a laptop is a human check.

1. Tests and hooks: `ZONES`, `insetRect` and the hotspot pick boxes move into pure `valley.ts`; unit tests (zone rects disjoint and
   inside their areas, caps fit, no hotspot boxes overlap); `__game.debug.focus(id)` and `debug.crowd(n)`; `probe/hotspots.mjs`
   (each hotspot in view after focus); perf baseline at 40 sheep.
2. Core unlocks: `hill` and `high` upgrades, land info for the terraces and the high country, `bushLevel` (0/1/2 by chapter until
   Phase 9's plantings), CONTRACTS §4 (`zones` = the open ids in `land`, `bushLevel`), core tests.
3. (perf risk) The terraces and the high country as sheep land: `AreaId "high"`, a shelf in `height()`, zones, walk grid to v~80,
   `PAN_BOUNDS` from the areas, minimap and signposts. Tile the locked-land meshes first. Measure against step 1.
4. Bush levels I and II (toggle layers) and a Showground signpost.
5. Probes: four-season shots, 40-sheep perf, `idle.webm` at 40 sheep with a pan, the homestead-to-showground pan demo; then the
   balance commit (blind sim with the new caps).

## Phase 9: Native birds

- Flock size: 6 species (pīwakawaka, tūī, kākā, ruru, kiwi, kea), one care record each, 1 on screen per species, plus 4 to 6 ambient extras.
- Behaviours: arrive on chapter plus planting conditions; perch on `FarmBuild.perches`; fly to the visited sheep or the woolshed;
  call (short `audio/` clips); leave after 2 seasons at fondness < 10; return when conditions hold again.
- Genetics link: the kiwi runs a free yearly rare-gene screen on the sheep with the most fantasy-gene uncertainty (posteriors).
- Fleece link: the tūī adds quality through `benchBonus` in `core/craft.ts`; the kea tests steel fleece items for "Kea-proof"; the kākā shows next-season demand.
- Cap: bird power at most 15% of income (DESIGN-v3 §13 sim check).
- Risk: kiwi screens and kākā tips shift the economy and the blind ending rate; rerun the four blind chunks.
- Q3 (answered 09-12-2026): the kea ships in Phase 9, in the high country (built empty in Phase 8).
- Q4 (answered 09-12-2026): the kiwi berry dye is out for now; colour stays purely genetic. The kiwi keeps its rare-gene screen.

### Phase 9 build plan (09-12-2026; gap analysis against the pets system, the cosmetic birds in ambient.ts and Phase 8's bush layers)

User answers: the kea ships (high country); the kiwi berry dye is out; flystrike is a new summer event (at most one fleece lot,
announced like the mice), the fantail's power; a trapping line (150c, then 6c a season while it runs) is the late money sink and a
kiwi condition; the kea test is the player's pick after seeing the wreck odds (Decide → Forecast → Commit → Reveal: a wrecked
item is lost, a survivor is Kea-proof, +20 %); the kākā's tip also adds +10 % to one tipped item kind that season.
Engineering calls: the tūī follows DESIGN §8 (a greeting also greets its paddock-mates), not the old `benchBonus` note; the ruru
can be greeted any time; the fantail stays perched in winter but has no power; a bird's card warns "leaves in N seasons" once
neglected; the felt kiwi toy is dropped; birds start at fondness 15.

Model: `BirdId` (piwakawaka, tui, kaka, ruru, kiwi, kea); care reuses `state.care[birdId]` (kai = treat); `state.birds?` holds
presence and neglect; plantings and the rest are upgrades (`bushI` 40c index 2, `bushII` 90c index 3, `nestBox` 35c index 3,
`kiwiTraining` 30c index 4, `bell` 5c with the cat, `traps` 150c + 6c a season); `bushLevel` follows the plantings; power curve
0 below 40, half at 40, full at 80; leave after two seasons under 10, back when its conditions hold and it is greeted. The bird
tick runs last in the season turn so earlier draws keep their order. No save-key bump (missing fields = no birds).

1. Core birds (`core/birds.ts`): arrival, presence, care, power curve, leave and return; tests.
2. Upgrades and plantings: the six upgrades, `bushLevel` from plantings, `?act=N` grants plantings; CONTRACTS.
3. UI and controller: the animal card for birds (heart meter, kai, power box with forecast), the board's animals list, `?bird=`.
4. Powers (economy risk): flystrike + fantail, ruru, tūī, kākā (+10 % tip), kiwi (free yearly screen), kea (offer an item);
   the blind sim with `NOBIRDS=1` A/B, bird income at most 15 % (DESIGN §13), Golden Fleece still at least 80 %.
5. World (perf risk): `world3d/bird.ts`, `WorldSnapshot.birds`, perches; at most ~8 more draw calls (125 of 150 used).
6. Calls (`audio/voice.ts`), `probe/birds.mjs`, `voices.mjs`, panels; docs.

## Phase 10: Blender model refresh

- Call: DROP for now, stay on procedural meshes.
- Reason: Blender is not on the box and the procedural builders already ship every model without it.
- If reopened: scripts in `art/blender/`, `.glb` under 150 KB each, procedural fallback kept, draw calls within +20% of Phase 8.
- Risk: if kept, committed binaries and a loader add cost and review load for no gameplay gain.
- Q5: should the ponga (tree fern) look fix go into the procedural builder now instead?

## Checks per phase

- npm test, npm run typecheck, npm run probe with every screenshot opened.
- Phase 9 also runs the blind sim (seeds 1-30, four chunks).
