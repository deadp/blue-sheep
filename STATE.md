# State: Blue Sheep

## Goal
A cozy, turn-based sheep-breeding game built on realistic genetics (TypeScript, Vite, Three.js).
Done: the v3 design is fully built, from pigment colours and breeds to the Golden Fleece ending.

## Now
- Default branch complete-game. CI (typecheck and unit tests, homelab runner) runs on PRs since 22-10-2026 (#14).
- v3 phases 1 to 6 are done: genetics library, pigment colours, breeds and wool types,
  wool store and demand meters, woolshed crafting queue, fantasy wools (15-10-2026).
- Fleece looks: style e (felted shell with curl shader) is the default; steel wool has ringlets. Cloud wool has three cumulus
  variants behind `?cloudv=1|2|3` (old look is the default), awaiting the user's pick.
- Phase 7 steps A and B are built on branch phase7-port (07-12-2026): the A&P show, item and wool-type orders, Signature knit,
  Golden Fleece checklist, pōhutukawa summer red (A), and the Golden Fleece as the ending (B), on origin's six-chapter ladder.
  They were first built on a stale clone (branch phase7-local-30-11, now superseded) and ported; the render speed pass came with them.
- Lambing ceremony steps 1 and 2 of 3 are built (#23). Preview workflow: a push to `queue/q<id>` deploys `preview/q<id>` (#25).
- Next in Phase 7: step C, sim balance to the §10.1 targets (docs/BACKLOG.md has the ported baseline: Golden Fleece 0/4 seeds).
- Phases 8 to 10 are still to do (docs/PLAN-v3.md): river valley map, native birds, optional Blender model refresh (dropped for now).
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

## Next action
`Review and merge branch phase7-port into complete-game (PR), then Phase 7 step C: run blind8a-d for the 30-seed baseline and tune the sim to the §10.1 targets (docs/BACKLOG.md).`

Last updated: 07-12-2026
