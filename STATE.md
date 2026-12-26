# State: Blue Sheep

## Goal
A cozy, turn-based sheep-breeding game built on realistic genetics (TypeScript, Vite, Three.js).
Done: the v3 design is fully built, from pigment colours and breeds to the Golden Fleece ending.

## Now
- Default branch `complete-game`. CI (typecheck and unit tests, homelab runner) runs on PRs.
- The v3 design is built: phases 1 to 9 (pigment colours, breeds, wool store, woolshed, rare wools, the show and the Golden Fleece
  ending, river valley, native birds) and the lambing ceremony. Phase 10 (Blender refresh) is dropped for now.
- Look 2 is the default look on branch `look2`; `?look=1` draws the first one. Never seen on a real graphics card.
- Agent-friendly structure (branch `look2`, 26-12-2026): contracts split by section, `probe:changed`, architecture
  rules in `npm test`, `world3d/index.ts` split into modules.
- Balance: on held-out seeds 31-60 the blind farmer wins the Golden Fleece 44 % (target 80 %).
- Open work is in `docs/BACKLOG.md`; past measurements and reasons in `docs/history/BACKLOG-2026.md`.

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
- 26-12-2026: look 2 becomes the default without waiting for the user's own playtest ("assume it's fine"); `?look=1` keeps the first look.
- 26-12-2026: contracts live one section per file, "CONTRACTS §N" keeps working through the index; the architecture rules are a test.

## Next action
`Finish the probe steps on look2 (life fails on timing a short press), then the user says whether to open a pull request into complete-game.`

Then: `Retune on held-out seeds (44 % now, target 80 %): measure the baseline again on the current sampler, then look at why chapter 5 takes ~14 seasons against 9.`

Last updated: 27-12-2026
