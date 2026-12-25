# State: Blue Sheep

## Goal
A cozy, turn-based sheep-breeding game built on realistic genetics (TypeScript, Vite, Three.js).
Done: the v3 design is fully built, from pigment colours and breeds to the Golden Fleece ending.

## Now
- Default branch complete-game. CI (typecheck and unit tests, homelab runner) runs on PRs since 22-10-2026 (#14).
- v3 phases 1 to 6 are done: genetics library, pigment colours, breeds and wool types,
  wool store and demand meters, woolshed crafting queue, fantasy wools (15-10-2026).
- Fleece looks: style e (felted shell with curl shader) is the default; steel wool has ringlets. Cloud wool uses cumulus
  variant 1 (billows) by default since 08-12-2026; `?cloudv=0|2|3` keep the old look and the other variants.
- Phase 7 steps A and B are built on branch phase7-port (07-12-2026): the A&P show, item and wool-type orders, Signature knit,
  Golden Fleece checklist, pōhutukawa summer red (A), and the Golden Fleece as the ending (B), on origin's six-chapter ladder.
  They were first built on a stale clone (branch phase7-local-30-11, now superseded) and ported; the render speed pass came with them.
- Lambing ceremony steps 1 and 2 of 3 are built (#23). Preview workflow: a push to `queue/q<id>` deploys `preview/q<id>` (#25).
- Lambing ceremony step 3 (probe and screenshots, first-of-kind glow fix) is built on phase7-port (08-12-2026).
- Phase 7 is done (08-12-2026); step C: the sim farmer plays each chapter's goal; the market offers a coloured ewe in Hidden
  colours and, softly, one of a missing rainbow colour in the last chapter (kept by the user, 08-12-2026).
  Blind seeds 1-30: chapter arrivals 1, 3, 14, 19, 29 against targets 1, 5, 11, 18, 27; Golden Fleece 83 %, median season 43 (target 80 %, 36).
- Phase 8 (river valley) merged (#36, 08-12-2026): the terraces and the high country (cap max 48), bush edge I/II, pan to every place.
- Phase 9 (native birds) built on branch phase9-birds (09-12-2026): six birds, plantings and traps, flystrike, the powers, the bird
  card, birds in the world, calls. Phase 10 (Blender refresh) is dropped for now (docs/PLAN-v3.md).
- Balance: measured on held-out seeds 31-60 only (the farmer is tuned on 1-30). Baseline 33 %; with the rainbow judged over the
  year (11-12-2026) the blind farmer wins the Golden Fleece 44 % (target 80 %). BACKLOG "Retune on held-out seeds".
- Look 2 (branch look2, opt-in with `?look=2`): new light, plants, buildings, water and fleece, unopened land and night. The
  `look2` probe covers four seasons by day and night, Pan and each land opening. Smoothness is not measured (no GPU on this box).
- Known follow-ups, not started: forecast paint triangle and rainbow ring, and flock rendering cost at play zoom.
- Done check is npm test, npm run typecheck and npm run probe (screenshots must be opened and checked).

## Decisions
- 26-09-2026: complete game built: 3D farm, five-act story, orders, fair, vet, visiting rams.
- 27-09-2026: v3 direction written down; no save migration, tutorial spread over three lambings.
- 27-09-2026: look and feel picked: felt and fibre UI, natural friendly sheep, close iso camera.
- 28-09-2026: walk the farmer by default, with pan as an option; UI rebuilt as a felted-wool system.
- 30-09-2026: pigment colours replace the v2 colour model; the game runs on the sheep3 species.
- 04-10-2026: market stock by breed and act; Icelandic only from act 4.
- 05-10-2026: wool sells raw or through a woolshed crafting queue with 12 kiwiana recipes.
- 15-10-2026: Phase 6 built; first-fantasy-fleece sim target and pōhutukawa summer-red rule move to Phase 7.
- 15-10-2026: fleece direction: D (shader curls) best so far, aim for an A+D mix; B staples only if much finer.
- 15-10-2026: style e (A's shell + D's curl shader) made the default fleece look.
- 18-10-2026: Phase 7 step 1 built: six chapters (DESIGN-v3 10.1), save key v4.
- 19-10-2026: chapter ladder steps 2+3 built: goal checks, rare gate at chapter 3, unlocks remapped.
- 22-10-2026: CI added (#14); blind sim stats block and seed split (#8, #16); rare alleles x2 and ram screening (#13); board wool letters say 'fine fleece' until numbers unlock (#15).
- 27-10-2026: lambing ceremony 2/3 (#23); chapter 2 goal is 3 item kinds, constants in config.ts (#20); blind sim in chunks blind8a-d (#24); preview workflow (#25).
- 28-10-2026: sim farmer spreads woolshed jobs over item kinds while chapter 2 needs them (#26).
- 07-12-2026: local Phase 7 work ported onto origin, not merged: origin's chapter ladder kept, local steps A, B (Golden Fleece ending) and the render speed pass carried over.
- 08-12-2026: market offers a coloured ewe in Hidden colours and a soft missing-rainbow ewe in the last chapter (67ce3fb; user kept it).
- 08-12-2026: cloud wool variant 1 (billows) is the default look; forecast litter keeps long shots out of the ten pictures (marker and hint carry them).
- 08-12-2026: Phase 7 done (Golden Fleece 83 % of 30 blind seeds, median season 43 vs 36 accepted). Phase 8: pan camera for all saves; high country built empty; money sink waits for Phase 9's plantings.
- 11-12-2026: the Golden Fleece's rainbow is judged over the year (a colour counts if a sheep of it was on the farm since spring).
- 09-12-2026: Phase 8 merged (#36). Phase 9: the kea ships with the other five birds; the kiwi berry dye is out (colour stays genetic).
- 25-12-2026: look 2 defaults to afternoon light and velvet fleece; it stays opt-in until the user has seen it on their own machine.

## Next action
`User plays ?look=2 on their own graphics card and decides whether it becomes the default (branch look2, pushed 25-12-2026).`

Then: `Retune continues on held-out seeds (44 % now, target 80 %): the last chapter starts late (chapter 5 takes ~14 seasons against 9) and 13 of 27 held-out farms never finish the Golden Fleece; diagnose on seeds 1-30, measure on 31-60.`

Last updated: 25-12-2026
