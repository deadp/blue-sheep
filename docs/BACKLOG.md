# Blue Sheep backlog

What is open, most useful first. Each item is short; the measurements and reasons behind it are in
`docs/history/BACKLOG-2026.md` (search for the words in bold there). When an item is finished, delete it here: the commit and the
contract section are its record. `?` marks a decision for the owner.

## Next

- **Retune on held-out seeds.** The blind farmer wins the Golden Fleece on 44 % of seeds 31-60 (target 80 %), and the last chapter
  starts at season 33 against 27, because chapter 5 takes about 14 seasons against 9. Diagnose on seeds 1-30, measure only on 31-60.
  The sampler has changed since ("Sim speed"), so measure the baseline again first; treat 2-3 wins in 30 as noise.
- ? If tuning stalls: offer missing colours at full strength in the last chapter, or let the run go to 80 seasons, or accept a
  lower blind rate for the long goal.
- **Agent playtest run 1**: the stuck and wrong findings are fixed (#42 to #47, 5d3f45a, 9cbf9d9). Not confirmed fixed: clicks near
  the stall's label open the market; "Short lambing: off" and "room for 5" unexplained; the empty-mailbox line stays after a letter
  arrives; orders fill themselves without a choice. A second playtest run would settle them.

## Balance and rules

- ? Money piles up late (blind median end money 12 000 to 20 000): a sink or a dearer late game.
- **Phase 8 follow-ups**: a farmer who also buys the terraces and the high country wins less often; find out why a bigger flock breeds worse.
- Bird income against DESIGN-v3 §13's 15 % cap was never measured on its own.
- **Follow-ups from Phase 7** (step A and step B): ten open `?` choices about show classes, ribbons, the entry's forecast and the rare
  piece. The game plays with the choice noted there; none blocks work.
- The colour genes still use the Gibbs chain, which can stick on a carrier with many plain lambs; moving them to the exact sampler
  sharpens their facts and changes the seeded numbers, so it needs its own balance check.

## Features left out so far

- The forecast's paint triangle and the rainbow ring (DESIGN-v3 §12).
- From DESIGN-v3 §4 and §6: the steel "ting", pot scrubber and gaiters, glow-worm's night items, a second recipe per rare wool.
- From DESIGN-v3 §8: the ruru hearing events a season early; birds flying between perches and to the visited sheep.
- From DESIGN-v3 §10.2: the valley's own ending scene and the show's dressing. The rushy corner is still "Coming later".
- Keyboard shortcuts for Next season and the bag; the farmer walking home at night; portraits of real pets on the market cards.

## World and speed

- Look 2 has never been seen on a real graphics card: smoothness, and whether the light reads well on a normal screen.
- Look 2 starts about 1.7 times slower than the first look (26-12-2026, crowded box, four paired boots: 101 s against 58 s). Building the
  farm takes about 7 s more CPU there, for 38 M vertex numbers against 6 M; time per frame was the same. Sharing the crown balls did not help: it needs fewer
  leaves, or locked land's plants built when the land opens.
- With eight signposts the pan row wraps onto two lines at 1280 px.
- **Follow-ups from the world dressing pass**: rebuild the flock's wool at lite detail when auto detail switches; tile the locked
  lands' plants; fewer fleece triangles at play zoom.
- Ponga read palm-like from above; the collie overlaps sheep.

## Code and tooling

- `buildFarm` in `world3d/farm.ts` is one very long function; split it by area (creek, woodland, woolshed, fields) the way `index.ts` was.
- `src/stylelab/` (52 frozen prototype files) could move out of `src/` or be deleted; nothing in the game imports it.
- CI runs typecheck and unit tests only; `npm run probe:quick` there would catch a build that doesn't boot.
- ? vitest 2 and what it pulls in are flagged by `npm audit` (dev-only). The fix is a major bump that may retire `vite-node`, which the
  sims run on. Three.js 0.187 and TypeScript 7 also wait.
