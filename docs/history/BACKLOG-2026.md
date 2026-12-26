<!-- The backlog as it stood on 26-12-2026, kept whole for its measurements and reasons. The live queue is ../BACKLOG.md. -->

# Blue Sheep backlog

Ordered queue of work requested by the user and playtesters. Subagents run one at a
time or in parallel, depending on the user's capacity. Items move to "Done" with the commit hash.

## In progress / next

v3 Phase 7 runs in three steps. Steps A and B are done (see Done; CONTRACTS §15 and §16). Both were built on a stale clone and
ported onto origin's chapter ladder (#2, #5, #20, #28) on branch phase7-port (07-12-2026). Next: step C (sim policy and balance to
the §10.1 chapter targets and >= 80 % of blind seeds winning the Golden Fleece within 60 seasons, including the rare-fleece target
<= 27 carried over from Phase 6). The ported baseline is below.

Retune on held-out seeds (11-12-2026, in progress):
- Held-out baseline (seeds 31-60, birds on; 27 of 30 finished in the time limit): chapter arrivals 1, 3, 12, 19, 33 (targets 1, 5,
  11, 18, 27); Golden Fleece 9 of 27 (33 %), median season 39. 16 of the 18 failures are stuck in the last chapter.
- Tried on training seeds 1-12 (current code: 7 of 12): dedicated matings per missing rainbow colour (5 of 12; kept as LINES=1);
  the soft rainbow ewe and the farmer's rainbow work from chapter index 4 (5 of 12, and chapter 5 stalls on two seeds); the rainbow's
  strength 0.6 -> 0.5 (3 of 12). None beat the noise: a 12-seed comparison swings by about 2 seeds on any change. All reverted.
- What fails (GOLDLOG): the three pieces rarely line up on one show day. A late farm reaches the last chapter around season 40+;
  warm colours (red, orange, yellow) are thin because the true-blue hunt sold them off; colours held by one sheep come and go.
- (a) chosen by the owner and built (11-12-2026, CONTRACTS §18): held-out seeds 31-60 (27 of 30 in the time limit) Golden Fleece
  12 of 27 (44 %, was 9 of 27), median season 43; arrivals 1, 3, 12, 19, 33. Still 13 stuck in the last chapter, which starts late
  (median 33 against 27: chapter 5's rare fleece and first place take about 14 seasons against 9).
- ? Options were: (a) judge the rainbow over the year, not only on show day; (b) offer the missing colours at full strength in the last
  chapter (a bought rainbow); (c) let the run go to 80 seasons or accept a lower blind rate for the "long goal" (a real player plans
  better than the blind farmer); (d) more farmer work, measured with 30 held-out seeds per arm (about 1.5 h a run on this host).

Agent playtest run 1 (12-12-2026, docs/playtests/12-12-2026-run1.md; findings 1, 3, 4 checked against the screenshots):
- STUCK: an adult sheep's card is taller than 800 px; "Find a mate", treat and sell fall below the screen, and the wheel pans the
  world, not the card (a crossbred ram with the paint dots lost all its buttons).
- STUCK: no flock list; planning means catching a wandering sheep, and clicks near the stall's label open the market.
- WRONG: "Mates, best first" lists a ram's own mother at "a lot", with no kin warning until the folded "kinship" line.
- CONFUSED: chapter 3's "sell three different kinds of item" while the woolshed (auto-sell on) shows only wool; its "Open the
  woolshed" button seemed to do nothing.
- WORDS: Old Tom's letter uses "polled", "carriers" and "the square" before they are taught; "Short lambing: off" and "room for 5"
  unexplained; the empty-mailbox line stays after a letter arrives.
- ? A surprise purple lamb when the long shot named orange and yellow; feed costs only show after the season; orders fill
  themselves without a choice; chapter 2 ended without the player noticing.

Sim speed (12-12-2026): the blind sim spent 86 % of its time remaking posteriors. Now each trait is cached on its own (a vet test
remakes only that gene; the key is the sheep on the records, not `nextId`), lamb outcomes are memoised per posterior, and the exact
sampler's tables run over each sheep's own candidates (a plain sheep can't hold two recessive copies; a screened one has one), not
3^k. Seeds 31-36 over 60 seasons: 2 357 -> 1 279 CPU-seconds (the slowest seed 658 -> 265). Seeds 32, 35, 36 play out identically;
31, 33, 34 match until seasons 28-39, then float rounding in the rescaled messages flips a draw and the late game goes its own way
(seed 31's Golden Fleece moves from season 43 to 59, seed 33's from 55 to none). Same exact distribution, different draws: re-measure
the held-out baseline on this code, and treat a 30-seed difference of 2-3 wins as noise.
- ? Further speed: a min-fill elimination order, and the farmer's up-to-four screens a season each remake the six rare traits.

Balance after Phase 9 (09-12-2026; decisions the owner may want a say in are marked ?):
- ? Step C's 83 % was overfitted: the sim farmer was tuned on seeds 1-30. On fresh seeds 31-42 it wins the Golden Fleece 6 of 12
  (birds and flystrike on; 4 of 12 with flystrike off), so the true blind rate is nearer 40-50 % against DESIGN's 80 %. Any change
  (flystrike, birds) moved seeds 1-19 from 16 to 11 wins, which is the same overfitting. Re-tune and measure on held-out seeds.
- Birds A/B on seeds 1-19 (both arms with flystrike): Golden Fleece 10 of 19 with birds, 11 of 19 without (neutral), median end
  money 20 371 against 14 784 (birds and the kākā's tip add coins; the trapping line is the only steady cost). DESIGN §13's 15 %
  cap on bird income was not measured separately.
- Not built from DESIGN §8: the ruru hearing events a season early; birds flying between perches and to the visited sheep; the
  felt kiwi toy (dropped); bird portraits on the card (a felt icon stands in). Birds are small at play zoom (one figure each).

Phase 8 follow-ups (08-12-2026):
- Balance: a blind farmer that also buys the terraces and the high country wins the Golden Fleece less often (18 of 29 seeds
  against 25 of 29 without them; median season 47 against 43; end money doubles to ~24 500). The land is optional, so the sim
  farmer leaves it for now (scripts/policy.ts); find out why a bigger flock breeds worse before Phase 9's money sinks.
- An opened high country reads as lowland pasture; tussock gold would suit it (done in look 2 only, 25-12-2026). The rushy corner stays "Coming later".
- With eight signposts the pan row wraps onto two lines (6 + 2) at 1280 px; a shorter set or a scroll might read better.

Step C in progress (08-12-2026, overnight; decisions the owner may want a say in are marked ?):
- (Kept by the user, 08-12-2026) Balance (commit 67ce3fb): in Hidden colours (index 1), until the farm has bred a coloured lamb, the
  market's first ewe shows a colour (I >= 0.3); in the last chapter, while the rainbow lacks a colour, the first ewe shows a missing
  one softly (I 0.3 to under 0.6), so the pigment is there but still has to be bred up. Without the first, seeds whose founders carry
  no pigment sat in Hidden colours for 20+ seasons (the market rarely offers a coloured sheep); without the second, the blind farmer
  never completed a rainbow in 60 seasons on seeds 1-6.
- (Decided 08-12-2026: keep the rule; the long-shot marker and the hint carry the rest.) Forecast litter: long shots are not among the ten pictures (8b68579), so a pair that is 83 % white with every colour a long shot
  shows ten white lambs and the long-shot marker. The old test bound (no class more than one lamb above p x 10) was stale and is
  now of the named classes' share. If ten white pictures for an 83 % white pair reads too sure, the rule needs a design call.
- The sim farmer now chases any coloured lamb in Hidden colours (and buys a coloured ewe, selling a white one if short), builds the
  rainbow a generation at a time (a missing colour at any strength is a step) and stops hoarding blue in the last chapter.
- Blind farmer, seeds 1-20 (19 finished in the hour; one process per seed, `PERSEED=1 FROM=s SEEDS=1`), median arrival season
  against §10.1: Chapter 2 1 (1), Chapter 3 3 (5), Chapter 4 13 (11), Chapter 5 19 (18), Chapter 6 29 (27; 17 of 19 reach it).
  Golden Fleece 9 of 19 within 60 seasons (47 %; target 80 %), median season 43 (target 36). First true blue median 13. Median
  end money 18 329. Before tonight (ported baseline, seeds 1-4): 1, 11, 15, 29, 47 and no Golden Fleece.
- Then (commit after 777a1fe): in the last chapter blue lambs count for little, only two sheep of a colour get the rainbow keep bonus,
  and the rare-wool piece is protected (the last two rare-wool sheep are kept, carriers and rare chances weigh more when one or none
  shows it; seed 2 had lost it). Seeds 1-22 (22 of 30 done in the hour): arrivals 1, 3, 13, 19, 29 (unchanged); Golden Fleece
  12 of 22 (54 %), median season 47. On the 19 seeds both runs finished: 10 wins (was 9) but the median win later (55, was 43),
  so this is a small, noisy gain. Full 30 seeds (the last 8 run after): arrivals 1, 3, 14, 19, 29 (25 of 30 reach the last
  chapter); Golden Fleece 16 of 30 (53 %), median season 43 (target 80 %, 36); first true blue median 13; end money median 23 810.
- Then (branch step-c-rainbow, 08-12-2026): each rainbow colour wants a young backup (two sheep, one under MAX_AGE - 8 seasons;
  its youngest is kept), and the rare fleece is chased properly: up to four rare-gene screens a season while one is still wanted,
  and when every sheep has screened clean, one market sheep a season is bought to screen (rare genes otherwise only come with the
  occasional southern visitor; seeds 17 and 29 had a clean flock for 30 seasons). 30 seeds: arrivals 1, 3, 14, 19, 29 (29 of 30
  reach the last chapter); **Golden Fleece 25 of 30 (83 %, target 80 %)**, median season 43 (target 36); median end money 12 244.
  Left: the median win is 7 seasons late (the rainbow takes about 14 seasons after the last chapter opens; target 9), seed 29 never
  shears a rare fleece in 60 seasons, and True blue arrives 3 seasons late (14, target 11).
- Walls left (before the above): the last chapter (rainbow) on half the seeds, True blue on a few (seed 1: no cross forecasts over 1 % true blue for
  20 seasons, coins piling up with nothing to buy). Money piles up: a sink or a dearer late game is a design call.
- World: auto detail now keeps measuring (up to four windows) until it has five frames, so a machine too slow to fit five frames in
  the window gets the lighter look instead of never switching (found by the dressing probe on a busy host).

Follow-ups from Phase 7 step B (not started; decisions the owner may want a say in are marked ?):
- ? The Golden Fleece entry keeps the forecast shown when the player entered (the reveal quotes that, with its season), not a show-day
  forecast; an entry lasts one show; after the win the player can enter again (reported, no second ending). The ending is a panel; the
  valley scene of §10.2 (bunting, pavlova tent, Barry, birds on the rail) waits for the world phases.
- ? Chapter 4's ribbon is any placing 1st-3rd at the A&P show in either class (`stats.showPlaced`); chapter 5's first place any class.
- ? Gates: the Rare wool show class from ch4 (§10.3), the Signature knit and the Golden Fleece class from ch5. Origin's ladder keeps
  visiting rams and the rare-gene screen at ch3, wolves from ch2.
- ? The codex's last concept is "A rainbow flock" (it was "Your own breed", about the registry); the registry ending is gone.
- ? Each chapter's line names its speaker (Old Tom, Aunty Mere, Barry, the show committee).
- `?golden=1` plants a steel sheep and its fleece when no `rare=` is given, tops coins up to 600 and un-accepts colour orders, so
  `?act=5&golden=1` is one show away from winning. `?act=N` now reaches index 5 (it stopped at 4).
- The sim farmer only learned enough for the last chapter (step C tunes it): it keeps the last sheep of each rainbow colour, mates for
  missing colours (and the paints that mix into them), buys market sheep with those paints, keeps one rare fleece in the store from
  ch4, queues one Signature knit, and enters the collection whenever its forecast is above zero. `GOLDLOG=1` prints the pieces at each
  show of the last chapter. Its ch4 fineness pull (`coarse`, from the registry days) is still on and may now be pointless.
- Ported baseline for step C (seeds 1-4, 60 seasons, `npx vite-node packages/game/scripts/blind.ts --seeds 4`), median arrival season
  of each chapter against §10.1's target: Chapter 2 1 (1), Chapter 3 11 (5), Chapter 4 15 (11), Chapter 5 29 (18), Chapter 6 47 (27).
  Golden Fleece 0/4 (target 80 % by 60, median 36). First rare fleece median 46, 1 of 4 by 27. Money piles up (median 31 031 at the
  end). Run blind8a-d for the 30-seed numbers before tuning.

Follow-ups from Phase 7 step A (not started; decisions the owner may want a say in are marked ?):
- ? Pōhutukawa counts as vivid red only in summer, and the show is in autumn, so in practice the rule only reaches colour orders settled
  in summer; it never counts toward the rainbow (judged on show day). If the owner meant the show too, the show (or a summer show
  class) would need to move.
- ? The show's classes are fixed when the show's date is set (a year ahead) so the player can plan; a class that names a colour picks
  one the flock shows at that moment. Best of breed only joins the rotation when a breed has a purebred (75 %) sheep in the flock.
- ? Craft class rule: the first of socks, felt, lopapeysa, rug (going round from the year's own) for which a pattern is known or an
  item is held. Socks are known from the woolshed's start, so socks come up often early.
- ? 1st place in a craft class counts for chapter 5's first-place goal, so it is easier than with one sheep class.
- ? Rosette for a sheep only for 1st (as the fair); ribbons for an item 1st to 3rd (DESIGN-v3 §10.1 ch3 says "a ribbon (1st-3rd)",
  `stats.showPlaced` counts both). Prizes 30/15/8 in each class (so a show can pay 60).
- ? Signature knit: body any wool (not carpet), the rare "band" is 0.1 kg taken from a rare-wool lot or stock in the shed; the "three
  bred colours at I >= 0.5" is the pattern's gate (living farm-bred sheep), not a quality factor; the knit must be in the shed on show day
  for the Golden Fleece (not just "made once": `stats.signatureBest` keeps the best ever for B if that reading is wanted).
- ? Golden Fleece rare piece: "a fleece of it used this year" counts stock fibre, a job on the benches (or a knit's band) and an item
  finished this year; sold fleeces don't count.
- The Golden Fleece forecast counts this season's planned lambs only (not matings in later seasons before the show), so it is
  pessimistic when the show is several seasons away. It treats the pieces as independent.
- Item-order forecast: "could still be queued" uses the shed's best wool for that item now and stacks extra jobs on the item's bench;
  it ignores wool from shearings still to come.
- The sim farmer (scripts/policy.ts) now accepts item orders and enters both show classes; it was not retuned (step C). In blind runs
  seeds 1 and 5 now stall in act 1 with a flock fixed at two blue doses and inbreeding near 0.5 while holding thousands of coins: the
  existing "flock fixed on the wrong alleles" weakness, reached because the item orders shift the random draws (with item orders
  switched off the seed replays the old run exactly). Step C: make `flockLacksBlue` notice a flock fixed below true blue.
- Probe environment (found 29-11-2026; fixed 30-11-2026, see Done "Software GL performance"): the full probe timed out on the
  act-3 world in SwiftShader. `show.mjs` and `rare.mjs` still wait 40 s for their panels; they no longer need to.
- Probe robustness (changed in step A, because the show shifts the random draws): `rare.mjs` sells a spare sheep when the farm is full
  and plans both the carrier pair and the steel ewe with the carrier ram (the old single-pair loop hit "no room" and then a 1-in-13 dry run);
  `breedlooks.mjs` sells a grown sheep when it can't afford the market sheep it buys.
- Not done: steel gaiters and the pot scrubber, the second recipe per rare wool, the show's own world dressing (`showToday`), birds on
  the grandstand rail (later phases).

Measure PR 20 (27-10-2026): PR 20 (chapter 2 goal: sell 3 item kinds) merged 27-10. Baseline: chapter 3 median season 16-17, rare fleece 2 of 30 by season 27.
Target: chapter 3 about season 11, rare fleece 15 of 30. Run seeds 1-30 as four chunks (each under the 90 minute LONGRUN limit):
`npx vitest run packages/game/scripts/blind8a.test.ts` (seeds 1-8), `blind8b` (9-16), `blind8c` (17-24), `blind8d` (25-30); each prints one summary block.
If the 30-seed numbers show no gain, revert PR 20.

Chapter 3 earlier (28-10-2026, proposal 8 follow-up; not yet measured, run the four chunks above after it merges): the sim farmer (`manageCraft`, scripts/policy.ts) queued
the best-paying job each time, so the bench filled with socks and the 2nd and 3rd item kinds waited behind them. While kinds are missing (chapter 2 or earlier),
after two jobs only a kind not sold or in the shed is queued, and a new kind is sold the season it is finished. Goals and config untouched. Expect chapter 3
median a few seasons under 16; if it is still late, next suspects are the 2 orders and the bench-upgrade order (`BENCH_BUY`).

Fleece look (15-10-2026): the default is now style `e` (A's moderate lumpy shell + D's curl shader, with fine wavy staple locks in
the shader for Romney / Icelandic / Drysdale by breed mix); the old look is `?fleece=0` (or `old`). History: four base-fleece styles behind
`?fleece=a|b|c|d` (world3d/fleece.ts; probe `run.mjs fleece` writes fleece-<s>.png, -world, -night, -lite). The
default stays the lock-bubble look. User verdict: D (shader curls) looks best now; aim for a mix of A (felted
shell, soft lumpy outline) and D (curl shader); B's staple locks only if made much finer (Icelandic, Romney).
The wool types need work one by one, possibly with per-type shader options. Steel springs still read as hex nuts.

Phase 6 ending-rate check (15-10-2026): the blind ending fell 97% to 87% on seeds 1-30. Mostly seed noise:
seeds 31-60 are 100% before and after, and seeds 1-60 combined are 93% (above the 90% target). A small real cost
comes from the sim farmer's rare-gene screening (seeds 3 and 8 finish with NORARE=1). If it matters later, raise the
money floor in blind.ts `rareScreens`, or skip screens near the inbreeding limit or once act 4 has 5+ blue sheep.
Not changed.

Follow-ups from Phase 6, fantasy wools (not started; decisions the user may want a say in are marked ?):
- Known miss, moved to Phase 7 (user decision 15-10-2026, DESIGN-v3 §15 item 33; Phase 7 is not done until the median is <= 27): the sim's first rare fleece misses the
  target (DESIGN-v3 §13: median <= 27; needs 15 of 30 seeds by season 27, the code gets 6). The cause is the ladder, not the numbers: the rare content rides on
  the v2 act ladder (screen and visiting rams from act 3, which the blind farmer reaches at a median of season 15), where DESIGN-v3 §10.1 puts chapter 3 at
  about season 11. Eleven blind runs over 30 seeds, the main ones (seeds that got one / by season 27, first true blue median, ending): rare alleles x3 and southern chance 0.6:
  12 / 8 (13, 90 %); the farmer screening more (0.2 bits, 4 a season): 8 / 5; the screen open from the vet (season 4) with the old numbers: 8 / 6; x3 alleles,
  southern 0.6 and the screen open from season 4 with 3 screens a season: 21 / 17 (median 24, so the target is met, but first true blue slips to 17 against
  the 8 to 16 target and the economy changes: rare spending competes with blue early); x3 with 1 screen a season and a 200-coin floor: 16 / 11 (blue 12, ending
  90 %); x2 with 2 screens: 14 / 12 (blue 14, ending 93 %); x3 with 2 screens: 18 / 11 (ending 83 %); alleles x4 with southern 0.7: 19 / 14 (median 30, ending
  93 %). So no lever set inside Phase 6 meets it without making the rare alleles common (steel 9 to 12 %, against the spec's 3 %) or costing blue pace.
  Plan: Phase 7 puts chapter 3 at about season 11; then open the screen and the southern visitors with it, re-run `blind.ts` (`CONTINUE=1` for the tail), and if
  it is still short raise the alleles to x2 first. The sim also never screens a visiting ram before hiring him (the screen works before the hire):
  worth fixing in `rareScreens` with the Phase 7 re-run. The numbers above are not comparable seed by seed (every change shifts the random draws).
- (Done on origin's ladder: the rare-gene screen opens with ch3, "True blue", as DESIGN-v3 says.)
- Not done (Phase 7 and later; DESIGN-v3 §4 items Phase 6 left out): the steel "ting" in the bleat, the steel pot scrubber (sells to Sheryl for 1 coin) and
  steel gaiters (a second steel item), steel's Kea-proof durability star (needs the Kea, Phase 9), glow-worm's night items (the lantern cosy and the
  night-lambing beanie), and the second recipe for each wool (cloud beanie, pāua shimmer band, Christmas variants, storm hat; Phase 6 has one each).
  (Done in Phase 7 step A: pōhutukawa as summer red for orders and the show, pāua's +10 show quality, the Signature knit's band.)
- The inference package has a new exact sampler for single-gene traits (`posteriorDiscrete(..., { exact: true })`). The colour genes (W, Dl, S, P)
  still use the Gibbs chain, which can stick on a carrier with many plain lambs; moving them over would sharpen their facts (and change the
  seeded numbers, so it needs its own balance check).

Follow-ups from Phase 2, pigment colours (not started):
- The act ladder is still v2 (true blue replaces blue in act 1; the registry wants six full-blue sheep at
  ≤ 28 µm). Once blue is bred, act 4 comes quickly (blind median 4 seasons in act 4); chapters (Phase 7) replace it.
- The fleece and fantasy traits (coat, hair, the six rare wools) are in the phenotype but not yet in knowledge,
  forecasts or the UI (Phases 3 and 6). Mutations (`SPORTS`) are not switched on yet.
- The forecast's paint triangle and the rainbow ring (DESIGN-v3 §12) aren't built; the swatch litter, colour
  words and pigment dots are.
- A white sheep's colour strength is recorded but can't be seen; forecasts use the flock's coloured mean for it.
- Oracle money runs high late (median end 1088, p90 ~7800 when the ending is late); revisit with the wool store
  and two clips a year (Phase 4, §15 item 3).

Follow-ups from the world dressing pass (perf items measured 30-11-2026; SwiftShader on 4 CPUs, act 3, 1280×800, full detail,
one frame 360 ms: flock ~135 ms (its fleece shader ~60, its ~66k triangles + shadow pass the rest), terrain ~75 (fill), shadows ~70
(receiving ~50, the shadow map ~20), grass ~50 (triangles), props ~20, sky/clear ~30):
- Not done: a cheaper shadow proxy per sheep (the sheep's shadow pass is only ~13 ms, and a proxy changes the self-shadow on the
  fleece); merging each sheep's meshes; fewer fleece triangles (at play zoom an ortho camera draws every sheep the same size, so
  "distance" detail would be a zoom-level detail, and fewer shell segments change the outline).
- Runtime auto-lite keeps what was built (terrain resolution, tuft count, wool-lock detail, antialias); only a
  fresh world (the Detail setting, `?lite=1`) gets the full lite build. Rebuilding the flock's wool at lite
  detail on the switch would help slow machines further.
- The locked lands draw as whole-area instanced meshes (their bounding spheres span the land), so rank grass
  and scrub on the flats and far bank are often drawn off screen; tile them like the pasture tufts (~10-35 ms at act 3).
- Motion on is still slow in software GL on a busy box (act 3 ~1.5 s a frame with all 6 CPUs, 0.39 s on 4); the probe pins
  Chrome to 4 CPUs. Real GPUs are not affected.
- Ambient life is cosmetic only: birds don't land on the woolshed benches or react to the farmer; the bird
  helpers phase (§8/§15 item 7) can reuse the perches (`FarmBuild.perches`).

Follow-ups from the world pass (not started):
- Performance in software GL: see the dressing follow-ups above (terrain tiles done in the dressing pass; the 30-11-2026 pass in Done).
- Birds at the woolshed stations (the three benches stand empty), the bush-edge perches and the rushy corner /
  terraces as real expansions arrive with their phases (§9, §15 item 7).
- The farmer stays put at night; he could walk home to the homestead for the sleep transition.
- Pet dogs and the cat stay in the home paddock and the barn; they could follow the farmer too.

Follow-ups from the UI foundation (not started):
- The HUD tray and panels are mouse-first; keyboard users can reach everything with Tab, but there is no
  shortcut for Next season or the bag yet.
- Some core strings are still long in panels (fair results, upgrade blurbs, the act-5 goal); trim them in
  core when those systems are reworked in v3.
- Market dogs/cat cards now use embroidered icons; portraits of the real pets would be nicer (see Later).


Nothing in progress. The v3 design pass is written: **`docs/DESIGN-v3.md`** (pigment genetics,
breeds and wool types, fantasy wools, woolshed pipeline, items, demand meters, birds, river
valley, chapters and the Golden Fleece, save migration, ten implementation phases, open
questions). Next: the user answers its §14 open questions, then Phase 1.

Follow-ups noticed during the care pass (not started):
- The blind farmer's blue hunt (act 1) now takes a median of 10 seasons, up from 8.
  Early lamb losses to foxes, mice and the RNG shift play a part. Worth a look in the
  next balance pass.

## After that: v3 direction (user, 2026-09-27)

User's words, lightly edited:

- **Theme:** "fantasy mixed with kiwiana (New Zealand farming)". Unique look and
  tone. Light magic, "think NZ native birds like kākā and kiwi".
- **Colour genetics:** "Colours of sheep should be quantitative and allow all
  sorts of colours to be generated, red, blue etc." Breeding a blue sheep is
  *one* goal, not *the* end goal.
- **Fibre processing:** raw wool is not sold automatically. Stages such as
  carding → spinning → knitting. New patterns unlock with progress (e.g.
  owning a coloured sheep of a given intensity), letting you make socks,
  beanies, red lopapeysa (Icelandic sweaters), etc.
- **Fantasy wool types:** e.g. "steel wool", "cloud wool" for agility pieces;
  to be fleshed out for depth.
- **Economy:** focused on producing specific outputs. Selling a lot of one item
  type lowers its price, encouraging a mix of products.
- **Map:** not a square. Organic island/valley shape.
- **3D models:** refresh later, possibly via Blender (MCP or scripted).

Decisions (user, 2026-09-27, round 1):

- **Colour genetics:** pigment genes. A few loci each add a dose of red,
  yellow or blue pigment; plus a white-masking locus and a dilution locus.
  Colours blend like paint; hidden white still teaches carriers; intensity is
  continuous.
- **Magic:** befriended native bird helpers via the trust system, each with one
  gentle power (e.g. kākā scouts the market, ruru guards at night, tūī makes
  sheep happier, kiwi finds rare plants).
- **Crafting:** seasonal workshop queue in the woolshed (card → spin → knit
  over seasons), each job showing a forecast of quality and price.
- **Tone:** warm kiwiana humour (gumboots, woolsheds, A&P show, pavlova,
  chatty neighbours). Māori words used respectfully for birds and places; no
  retelling of sacred stories.

Decisions (user, 2026-09-27, round 2):

- **Fantasy wools:** rare recessive/mutation genes, detected via the vet or
  surprise lambs, then bred into lines (like blue).
- **Market:** per-item demand meter; selling lowers it, it refills each
  season; villager orders and the fair spike demand.
- **Map:** river valley — rolling hills, a creek, a native-bush edge where the
  birds live, paddocks expanding up the slopes.
- **Long-term goal:** win the Golden Fleece at the A&P show by completing a
  collection (a rainbow of sheep colours, a fantasy wool, a signature knitted
  piece). Blue is one milestone.

Decisions (user, 2026-09-27, round 3):

- **Base wool types / breeds:** breeds are founder lines with different fleece
  genes; wool type is classified from measured fleece traits (fineness,
  staple length, crimp, lustre, double coat for Icelandic). Crossbreds give
  in-between wools. Breeds: Merino, Romney, Corriedale, Perendale, Drysdale,
  Icelandic (plus a plain 'farm' type for the starter flock).
- **Wool suits items:** each wool type suits some items (Merino → socks and
  next-to-skin knits, Icelandic → lopapeysa, Romney → hardy outer knits,
  Drysdale → rugs). Right wool for the pattern gives better quality and price.

Design written: `docs/DESIGN-v3.md` (2026-09-27). v3 includes an early **UI foundation** phase (DESIGN-v3 §15 item 16).

Decisions round 4 and later: see docs/DESIGN-v3.md §15 (binding).

Planned approach: a design pass first (docs/DESIGN-v3.md: genetics model for
continuous colour, fibre pipeline, item/recipe/pattern tree, market saturation,
magic + native birds, act structure without blue as the sole goal, migration of
existing saves), then implementation in phases, each probe-verified.

## Later

- **Ponga (tree ferns)** read palm-like from above: fix in the Blender model pass.
- **Pet model polish** (coordinator, 2026-09-27): collie overlaps sheep and its bubble picks up the nearby sheep's name label; lying Maremma reads as a tan lump; market dog/cat cards use emoji instead of portraits. Fold into the model refresh.
- **Sheep redesign** (user, 2026-09-27): revisit sheep models after v3; the cute pass was "a good improvement".

## Done

- v3 Phase 9, native birds (09-12-2026; PLAN-v3 "Phase 9 build plan", CONTRACTS §17, DESIGN-v3 Phase 9 notes): the six birds with
  their checklists, care (greet, kai), power curve, leaving and coming back; plantings, nest box, kiwi training, bell, trapping line;
  flystrike and the fantail, the ruru (foxes, mice), the tūī (paddock-mates), the kākā's +10 % tip, the kiwi's free spring screen,
  the kea's test (Kea-proof +20 % or wrecked) and pinching; the bird card and board chips; birds in the world (clicks open cards);
  calls; `probe/birds.mjs`, voices WAVs; the sim farmer cares for birds (`NOBIRDS=1` for A/B).
- v3 Phase 8, the river valley's last pieces (08-12-2026; PLAN-v3 "Phase 8 build plan", CONTRACTS §4, §6): zones and hotspots
  as tested data; the terraces ("Lease the terraces", index 4, 300c, +6) and the high country ("Take up the high country", index 5,
  400c, +8, a tussock shelf) as sheep land with placement, walk grid, pan bounds, minimap and signposts; bush edge I and II by
  chapter; a Showground signpost; `debug.focus`, `screenPoint`, `crowd`; `probe/hotspots.mjs` (hotspots in view in walk and pan, a
  full farm of 48 in its zones, the homestead-to-showground pan, bush levels, four seasons) and `crowd.webm`. Perf: 125 draw calls
  with 40 sheep at play zoom (budget 150).
- v3 Phase 7 step B on origin's ladder, the Golden Fleece ending (DESIGN-v3 §10.2; CONTRACTS §16; branch phase7-port, 07-12-2026):
  the collection entered from the show panel with its forecast kept, judged after the two classes, the first win ends the story
  (report card, ending panel, free play); ch5's goal; the registry stand-in removed; chapter labels with speakers; `?act=5&golden=1`;
  tutorial and codex text; the sim farmer plays the last chapter (untuned); `chapters.mjs` probe. Step A (CONTRACTS §15) and the
  software GL performance pass were ported with it.
- Software GL performance (30-11-2026; the full `npm run probe` passes again). Where a frame went was measured per subsystem
  (hide one kind, time `render` + a pixel read-back, on 4 CPUs) and the fixes keep the look: (1) with reduced motion the world draws
  only when something changes, and `__game.settled()` (CONTRACTS §6) lets probes wait for a drawn frame before a screenshot;
  (2) the fleece shader's four slope samples share one pass over the Worley cells (same pixels within one level; the fleece's cost
  halves); (3) under reduced motion the flock settles round the farmer at once instead of redrawing for 8 frames at boot;
  (4) `weldVertices` replaces three's string-keyed `mergeVertices` (same meshes, unit test) and the farm tiler reads raw arrays;
  (5) the probe runs Chrome on at most 4 CPUs: SwiftShader waits for one worker per CPU per draw, and with anything else on the box
  a frame took 4-5x longer on all 6 (`PROBE_CPUS=all` to compare). Act 3, full, 1280×800, 4 CPUs: a frame 426 -> 360 ms, boot to
  `data-ready` 7.8 -> 4.5 s (nomotion; 17 s -> 5.5 s on all 6 CPUs); season 0: 284 -> 256 ms, 5.7 -> 3.4 s; lite act 3 169 -> 133 ms.
  Full `npm run probe`: all 18 steps pass in 26.5 min.

- v3 Phase 7 step A, the A&P show, item orders, the Signature knit and the Golden Fleece checklist (DESIGN-v3 §10.2-10.4, §15 item 33;
  CONTRACTS §15; see git log): `core/show.ts` (replaces `core/fair.ts`: a sheep class and a craft class each autumn, classes fixed a year
  ahead, reachable craft class, item quality judged with pāua's +10, ribbons x1.2, forecast seen kept for the report), `core/golden.ts`
  (status with a proper rainbow matching, Monte Carlo forecast with its own seeded rng, fixtures), item and wool-type orders with a
  queue-based forecast, the Signature knit recipe with a rare-wool band, pōhutukawa as summer red (`woolInSeason`), stats for the
  chapters, the `show` panel (`fair` alias) with the Golden Fleece checklist, report cards, `show.mjs` probe, `?golden=1` fixture. The
  act ladder is unchanged. Blind sim (seeds 1-20, before -> after): ending 17/20 -> 18/20, seeds stalling in act 1 move from 11 to 1 and 5
  (draw noise on the known "fixed on the wrong alleles" weakness), median end season 36 -> 38 (1-10) and 23 -> 28 (11-20).

- v3 Phase 6, fantasy wools (DESIGN-v3 §4, §13; CONTRACTS §14; see git log): the six rare wools in play. Sports (mu 0.001 per lamb per gene) in lambing;
  sport detection in `core/knowledge.ts` (the records' contradiction finds the sheep, `knownSports`, "X is a sport, a brand-new mutation!" card, the sheep
  counts as a founder for that gene, never throws); rare facts and carrier cards; visiting rams "from down south" (40 %, a one-in-four chance he carries one
  gene, wide forecast band); the forecast's rare-wool line; the vet's rare-gene screen (20 coins, act 3; forecast bits = the entropy a screen removes); the surprise-lamb banner
  with Old Tom's line; the codex's Rare wools tab (six silhouettes, kiwiana lore); fantasy looks in world3d from `WorldSheep.fantasy` (metallic steel, cloud lift,
  glow-worm at night, iridescent pāua, crimson pōhutukawa by season, swept southerly); six fantasy recipes, raw fleece x3, +40 sheep value; the
  `?act=4&rare=steel|all` fixture; `rare.mjs` probe. Inference: exact sampling for single-gene traits (`exact: true`, variable elimination with backward
  sampling to elimination degree 12, falls back to the Gibbs chain when the pedigree is wider, with `maxTable` to force it in tests) and `isConsistent`; the Gibbs chain had a real bug for rare alleles (a carrier
  parent with ten plain lambs stuck as a "certain carrier"), found by the probe's vet screen. Sim (blind, 30 seeds, `scripts/blind.ts`, now with a rare-wool farmer: screens, mating and keep weights; `NORARE=1` is the old farmer, `CONTINUE=1` plays on past the ending): first rare fleece shorn before the ending in 10/30 seeds after the fix pass (11/30 before it; median season 26 among them, 6 by season 27, so the median over all seeds is "never": target <= 27 missed and deferred, see the follow-ups), against 4/30 for the old farmer; ending 87 % after the fix pass (93 % before; seeds 3, 8, 11 and 25 do not finish, 3 and 25 on "bloodlines too close" near season 60: two seeds flip on any change to the random draws), year-5 money 517. Fix pass: the screen's forecast bits are tested as the entropy a real screen removes (not a tautology), rare lines under 1 % are not listed (an ordinary cross has none), the exact sampler's table limit is 3^13 (late-game pedigrees reached elimination degree 11), the reveal banner says "You expected steel wool", and the codex text no longer promises steel gaiters or a ting in the bleat.

- v3 Phase 5 balance pass (separate commit): sim policy crafts (`manageCraft` in `scripts/policy.ts`: circle once money allows, bench upgrades by order, best forecast job per source, items sold while the meter is at least 0.2 or after three seasons, spare fleece raw); item bases roughly x2.3 for early items (socks 38, beanie 32, mittens 32, scarf 42; late items x1.5), `MAX_JOBS` 12 to 16, Old Tom's gift fleece 1 to 3 kg; breed prices Perendale 1.1, Romney 1.2, Merino 1.6, Drysdale 1.4, Icelandic 2.0 (`scripts/breedvalue.ts` table). Blind 30 seeds: ending 100% to 97%, year-3 crafted share 51%, wool+item HHI 0.28, money after season 8 58, year 5 444. Oracle: 100%, share 54%. Open: money after year 5 is about 6x the pre-craft figure.
- v3 Phase 5, woolshed queue, items and patterns (DESIGN-v3 §13; CONTRACTS §13; see git log): `core/craft.ts`, 12 kiwiana recipes, five benches with upgrades, one stage a season, quality with noise band and forecast, item sales through demand meters, patterns gated by made-count, wool press, craft lesson and calendar slot (season 7), report flip of forecast and made. `craft.mjs` probe, `craft.test.ts`. Carry-overs: balance pass (policy crafts, breed prices), Phase 9 birds via `benchBonus`, lots are not blended in a job.
- v3 Phase 4b, blind sim retune and woolshed wording (DESIGN-v3 §15 item 32; see git log): sim policy only (act 4 ignores fineness under 24 um and keeps blue sheep; act 1 weighs red/yellow paint 1.2 and buys a sheep that crosses well with a flock fixed on the wrong alleles); blind ending 70% to 97%, first true blue median 13, oracle 100%. No act 4 goal change was needed. Fleece lot lines drop a fineness word that repeats the wool type ("Strong, a heavy clip"), with a unit test over all types. Full probe re-run green. New sim helpers: `OUT=file.json` shards plus `scripts/merge.ts`, `MAXS=` season cap.

- v3 Phase 4, wool store, raw sales and demand meters (see git log): `core/woolstore.ts` (spring/autumn shearing to fleece lots, washing, store cap, overflow, auto-sell), `core/demand.ts` (meters, refill, seasonal targets, boom as live x2), `woolshed` panel and market wool buyer with an after-you-sell forecast and Reveal, `sellLot`/`sellLots`/`autoSell` actions, `woolstore.mjs` probe. Carry-overs: visiting rams drawn from breed stock, Merino folds at the neck only, long-shot names from one source (`longShotNames`). Open: item meters exist (`item:` keys) but nothing sells items until Phase 5; wool press (store 40) with the woolshed.

- v3 Phase 3 follow-up, breed looks and long shots (DESIGN-v3 §15 item 30; see git log): stronger procedural breed looks (Merino neck folds and dense small locks, Romney hanging long locks, Drysdale spiky hair, mane and bigger horns, Icelandic short under-wool beneath hanging outer locks on shorter legs), crossbred look blended from `breedFractions` via `WorldSheep.breedMix`, forecast outcomes under 8% as one faded sparkle marker swatch plus legend entry, one `LONG_SHOT` threshold for headline, hint and words (unit tests), portrait canvas size bug fixed. New `breedlooks.mjs` probe and before/after sheet, `scripts/sheeptris.ts` cost per breed. Open: visiting rams stay Farm (their genetics are Farm), breed prices (Phase 4).
- v3 Phase 3, breeds and wool types (16c879e): market stock by breed and act (>= 3 breeds at acts 1-3, Icelandic only from act 4), `core/wool.ts` wool-type classification on the measured fleece, breed line from the pedigree, breed + wool-type tag + fleece words on the sheep and market cards (numbers behind the unlock), colour strength word, breed looks in `sheepMesh`, wool-item suitability data; forecast swatch/hint now share one distribution (largest remainder, `NAMED_MIN` 8%). New `breeds.mjs` probe. Open: breed prices untuned, crossbred looks, faded long-shot swatches.
- v3 Phase 2, pigment colours in the game (see git log): the game runs on `sheep3`; fresh v3 save key (old saves
  ignored, "A new season at Kōwhai Creek" once); colour facts in words with confidence dots (hidden colour,
  pigment classes "passes one red dose to every lamb", pale, spots, horns); forecast swatch litter (5 × 2
  lambs tinted with forecast wool, white "?"), goal tabs True blue / Colour (chips: any vivid or a colour) /
  Learn / Fine wool / Heavy fleece, colour hint line; card colour words + pigment dots; vet pigment tests per
  colour; colour-aware orders (names incl. slate/olive, lowest band) and the "Most vivid colour" fair class;
  tutorial lamb 3 is a clear red from the two white carriers; world wool hex + family (mesh, portraits,
  minimap); auto-lite remembers (10 boots / 7 days). Balance (blind, 30 seeds): first true blue median season
  14, ending 97 %, median end money 535; oracle: true blue 11, ending 100 %, money 1088. New `probe/colour.mjs`.

- v3 world dressing pass (d6f249d, DESIGN-v3 §15 item 27): the valley reads as a lived-in Kiwi farm at play zoom
  without mist — a gently rolling farm floor that everything stands on, worn tracks with wheel ruts, gateway
  mud and a puddle, clover and sunny/lush mottling, flower drifts, a kōwhai shade tree, cabbage trees, rocks,
  thistles and long grass along the fences in the home paddock (the flock walks round them); toetoe, ponga,
  harakeke and river stones along the creek; dry-stone walls and clipped hedgerows by the road; a rotary
  clothesline, woodpile and tyre swing at the homestead, a grey tractor by the barn, a quad bike and woolpacks
  at the woolshed, the letterbox flag, a tidier vet's ute; soft contact shadows under everything; warmer spring
  light. Ambient life: birds between the trees, butterflies, creek sparkle, chickens, softer smoke. Detail:
  Auto / Full / Lite in Settings (auto measures the first 5 s and after a resize, goes lite over a 40 ms median
  and says so once); `?detail=` pins it and every probe pins `detail=full`. Perf at 1280×800 is at or below the
  world pass (terrain tiles, tiled seasonal layers, fewer shadow casters). New `probe/dressing.mjs`,
  `probe/dressing-sheet.mjs`; fixed bush kōwhai blossom being built at the world origin and paddock daisies
  showing in winter.

- v3 world pass (f0f1f73): the square diorama is replaced by the close-iso Kōwhai Creek valley at play scale
  (`world3d/valley.ts`, `farm.ts`): homestead, barn, home paddock, trader's stall and pen, mailbox, woolshed with
  its verandah stations (empty benches) and yards, vet's hut and ute, showground, creek and bridge, native bush
  edge; the creek flats, far bank, rushy corner and terraces as locked land (scrub, rank grass, broken fences, a
  sign, felt price tags). "Open the far paddock" opens the creek flats and "Rent the long meadow" builds the
  bridge to the far bank, each with the reveal; the rest is "Coming later". Walking farmer by default
  (click-to-walk with A* pathing, WASD, walk-up prompts E/F, far sheep walked to before their card opens), pan
  mode with drag, signposts and a felt minimap (Tab or the felt switch, kept in Settings); fond sheep follow in
  their own paddock, shy ones step away. The natural sheep with the friendlier face; soft round-3 light, no
  mist, seasonal tints, kōwhai/pōhutukawa bloom, snow shader; `?lite=1`. Sheep card shows a one-line "what you
  know"; the forecast litter is 5 × 2 with bigger lambs. New `probe/world.mjs`.

- v3 UI foundation, felted wool (78ca7af): `ui/felt/` design system (tokens, procedural felt and blanket
  stitch, embroidered SVG icon set replacing every emoji, pom-pom badges, felt buttons with a springy press,
  tags, tabs, one meter style for odds/learning/hearts/dots, "more" folds, fact tiles, toast, mentor card;
  Patrick Hand for headings and names, Nunito for the rest). Minimal HUD (season/coins/flock poms, goal tag,
  a bag with a tray of places, Next season); every panel restyled with about 55% fewer visible words and
  details behind "more"; the sheep card docked as in the style lab; the forecast with parents on the left.
  New `probe/ui.mjs` (both sizes, hit targets ≥ 36 px, no HUD overlap). The 1024×768 HUD overlap is fixed.

- v3 Phase 1, genetics v3 library (7f2ee12): `sheep3` species (W mask, 2 pigment loci per colour, dilution, spotting, horns, double coat, hairy fibre, six fantasy loci with sports at μ 0.001, fleece QTLs incl. staple, lustre, colour strength); `woolColour` paint-mix model with families, intensity, true blue; seven breeds with calibrated founder frequencies and `woolType`; inference honours masking, has breed priors and a locus-swap move, and runs ~3× faster (15 traits × 200 sheep ≈ 0.2–0.3 s). Palette sheet: `packages/genetics/scripts/palette.ts`. The game is unchanged; next is Phase 2.

- Pacing calendar + mini-lessons + three-lamb tutorial + hold-to-brush (6ecfcf6): vet Y2 Spring, improvements Y2 Autumn, dogs/foxes Y3 Spring, cat/mice Y3 Autumn, letters as the tutorial ends; data-driven Old Tom lessons (core/lessons.ts) for every concept; tutorial spread over three lambings (white, horned + Punnet, black); press-and-hold brushing and pats; forecast litter one row, long names ellipsised. Blind 30 seeds: 90% ending, median 26, money 475 (seeds 31–60: 97%, 28, 426).

- Tutorial + pacing + brushing (0af0576): Punnet square with horns in the tutorial (2×2, pictures and
  words, 3 polled : 1 horned, hover/click interactive, letters only with numbers) and again for the surprise
  colour; codex "Punnet square" card; reusable `ui/punnet.ts`. No handover: every farm (tutorial, skip,
  `?seed`) starts with the same two sheep; concepts open one a season via `core/pacing.ts` (cards → orders →
  vet → farm → dogs → cat, then numbers/fair, tree/visitor with their acts); quieter first-year market and a
  one-letter order board to start. Brushing on the live portrait (+6 once a season; a pat for dogs and the
  cat). Balance rerun for the small start (blind 97 % ending, median season 29, median end money 582).

- Care mechanics (abffc28): fondness hearts per sheep, dog and cat (greet once a
  season, 1-coin treats, slow fade; up to +15% wool); three dogs (terrier,
  collie, Maremma) against foxes and the new wolf; Mog the cat against mice;
  animal card; predator and mice forecasts; save migration (dog becomes collie).

- Cute sheep + unique procedural voices (dce5d99).
- Tutorial with two sheep and Old Tom (ad84ef4).
- Presentation pass: personalities, live portraits, infographics (f2942ca).
- Balance pass: farm improvements, economy sinks (dc0d9c2).
- Complete game v1 (45dab0f).

- v3 Phase 4 balance pass (separate commit): `RAW_STEP` 0.005 to 0.002; sim policy keeps a feed reserve in non-shearing seasons (wool now pays only in spring and autumn). Oracle 30 seeds: ending 97% (before Phase 4: 93%), median end money 1399 (462). Blind 30 seeds: ending 70% (90%), first true blue 26/30 median season 14 (27/30, 13), median end money 1130 (413), money after season 8 / year 5 78 / 85 (90 / 143). Blind ending dips are act-4 fineness and inbreeding stalls, not money; breed prices untouched. Open: tune blind-brain keep rules for the new market.

## Dependency audit

- 12-12-2026 (branch deps-audit): patch and minor updates (vite 6.4.6, playwright 1.66, source-map-js 1.3 via `npm audit fix`);
  460 tests, typecheck and probes pass. Still flagged: vitest 2.1.9 and what it pulls in (its own vite 5, vite-node, esbuild,
  tinypool; two critical, one high), all dev-only test tooling, not shipped. The fix is vitest 5, a major bump that may also
  retire `vite-node` (the sims run on it). ? Owner's call. Three.js 0.187 and TypeScript 7 also left for later.

Older notes:

- 2026-10-30: `npm audit`, `npm outdated` and `npm run probe` could not run in the queue worker (refused as needing approval), so no audit results exist, no probe screenshots were checked, and no dependencies were updated. `package.json` and the lockfile are unchanged.
- To do: run `npm audit` and `npm outdated`, apply safe patch and minor updates in small separate commits (no Vite or Three.js major bump, no added or removed dependencies), then run `npm test`, `npm run typecheck` and `npm run probe` and check the probe screenshots.
- State at this point: `npm test` 392 passed, `npm run typecheck` clean. `complete-game` matches `origin/complete-game` (9b84498), so no unpushed work on the default branch.
