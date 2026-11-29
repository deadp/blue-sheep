# State: Blue Sheep

## Goal
A cozy, turn-based sheep-breeding game built on realistic genetics (TypeScript, Vite, Three.js).
Done: the v3 design is fully built, from pigment colours and breeds to the Golden Fleece ending.

## Now
- Branch complete-game is the default and the only branch. No open issues or PRs, no CI workflows.
- v3 phases 1 to 6 are done: genetics library, pigment colours, breeds and wool types,
  wool store and demand meters, woolshed crafting queue, fantasy wools (15-10-2026).
- Fleece looks: style e (felted shell + curl shader) is the default; steel has its ringlet shader.
  Cloud wool has three cumulus variants behind `?cloudv=1|2|3` (old look is the default) awaiting the user's pick.
- In progress: Phase 7 in three steps. A (29-11-2026): A&P show, item and wool orders, Signature knit,
  Golden Fleece checklist. B (30-11-2026): six chapters and the Golden Fleece ending, done. C: sim balance to the §10.1 targets, next.
- Phases 7 to 10 are still to do: chapters and the Golden Fleece, river valley map, native birds,
  optional Blender model refresh.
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
- 30-11-2026: six chapters replace the five acts (field still `state.act`); winning the Golden Fleece at the show ends the story, free play after.

## Next action
`Merge this local line of work into origin/complete-game. 30-11-2026: this clone was 26 commits behind origin (which already has the six chapters, PRs #2 to #33) when the work below was done, so it sits on branch phase7-local-30-11, not complete-game. Keep from it: step A (A&P show, item and wool-type orders, Signature knit, Golden Fleece checklist; verified by full probe), the render speed pass (draw on demand, probe Chrome on 4 CPUs; verified by full probe) and the Golden Fleece entry and ending from step B. Drop step B's own chapter ladder in favour of origin's. Step B's final full probe was not finished. A trial merge shows 20 conflicts.`

Last updated: 30-11-2026
