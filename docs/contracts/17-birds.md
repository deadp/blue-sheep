## 17. Native birds (DESIGN-v3 §8, Phase 9)

- **Core (`core/birds.ts`, `config.ts`).** `BirdId` = piwakawaka, tui, kaka, ruru, kiwi, kea. A bird can't be bought: `birdConditions(state,
  id)` is its checklist (chapter, plantings, nest box, trained dogs, a belled cat, traps, the high country); `seasonBirds` (the season
  turn, after `seasonCare`, no rng) brings it at `BIRD_START` (15) when the list holds, counts seasons under `BIRD_LEAVE_BELOW` (10)
  and sends it away after `BIRD_LEAVE_SEASONS` (2), back `BIRD_AWAY` (2) seasons later if its list still holds; `SeasonReport.birdNews`.
  `state.birds?: Partial<Record<BirdId, { here, low, left? }>>` (absent: no birds). Fondness lives in `state.care` like a pet's:
  `greetAnimal` (+8), `giveTreat` is kai (+15) at `BIRD_KAI[id]` coins (0: no kai, only a hello), `treatCost(id)`. `birdPower(state,
  id)` = `powerCurve(fondness)` (0 under 40, 0.5 at 40, 1 from 80); 0 when away, for the fantail in winter, and for the kiwi in a
  season with an untrained dog. `birdLeavesIn(state, id)` for the card's warning.
- **Upgrades (group "bush", at the market):** `bushI` "Plant the bush edge" (40c, index 2), `bushII` "Plant native fruiting trees"
  (90c, index 3, needs `bushI`), `nestBox` (35c, index 3), `kiwiTraining` (30c, index 4), `bell` (5c, index 4, needs the cat), `traps`
  "A trapping line" (150c, index 4, needs `bushII`; `TRAP_UPKEEP` 6c a season, charged with the pets' food). `WorldSnapshot.bushLevel`
  follows `bushI`/`bushII`; the `?act=N` fixture plants what its chapter brings (index 2: `bushI`, 3: `bushII`).
- **UI (`ui/birds.ts`).** The `animal` panel takes a bird id too (`{type:"open", panel:"animal", id:"tui"}`; opening greets a bird
  that is here): `[data-bird][data-here=1|0]`; here: the heart meter, "Its gift" with `[data-bird-power]` and a strength line,
  `[data-bird-leaves=n]` when neglected, "Bring kai · n" (`data-treat`, only for birds that take kai); not here: the checklist
  `[data-bird-needs] li[data-met]`. The board's animals note lists birds (`.my-birds`: here with hearts; a faint "?" chip once its
  chapter has come). Birds can't be brushed. `?bird=<id>|all` (with `?act`) puts birds on the farm (probe fixture).
- **Flystrike and the fantail (`core/fly.ts`).** From chapter index 1, each summer turn rolls `flyChance` = `FLY_CHANCE` (0.35) ×
  (1 − `FLY_FANTAIL_CUT` (0.85) × the fantail's power) on its own stream (seeded from `state.seed` and the season, so the main rng
  is untouched); a hit marks one grown sheep (`state.flystruck`, `SeasonReport.flystrike`), and at the autumn shearing it gives no
  lot. `forecastFly(state)` is the fantail card's line (`[data-bird-forecast]`). The fantail also adds `FANTAIL_GREET` (2) × its power
  to each sheep greeting.
- **The ruru.** `predatorRisk(state, kind, dogs?, ruru?)`: a fox's odds × (1 − `RURU_FOX_CUT` (0.2) × the ruru's power); wolves
  unchanged. `catCatch(state, withCat?, ruru?)` = 1 − (1 − the cat's catch) × (1 − `RURU_MICE` (0.5) × power). `forecastRuru` is its
  card line; `birdForecastText(state, id)` (core/birdpowers.ts) gives each bird's line. (DESIGN's "hears events a season early" is not
  built.)
- **The tūī and the paddocks.** `core/paddocks.ts` holds the paddock rule (`paddocks(state)`, `paddockMates`, `landZoneFor`,
  `flatsOpen`; `PADDOCK_ROOM` and the rest in config); the controller draws sheep by it. `greetAnimal` on a sheep calls `tuiSong`:
  once a season (`state.birds.tui.sung`), each paddock-mate gains `TUI_SONG` (4) × the tūī's power. `forecastTui` is its card line.
- **The kākā.** At the start of each season (`kakaTip`, after the meters refill) a kākā with some power tips the known item kind
  whose meter stands highest: `state.kakaTip = { kind, season }`, `SeasonReport.kakaTip`; that kind sells for `KAKA_TIP` (×1.1) that
  season (`kakaTipMult`, in `itemValue`, `sellItem`, `sellItems` and the woolshed's Sell button). `forecastKaka`: the tip and the
  village's keenest kinds next season.
- **The kiwi.** Each spring turn (every spring at full power, every other at half; never in a season with an untrained dog) a kiwi
  forages: `kiwiForage` runs `vetScreen(state, kiwiPick(state), { free: true })` on the unscreened flock sheep with the most rare-gene
  entropy (`state.birds.kiwi.foraged`). `forecastKiwi`: who it would turn over and `carrierChance` (from `rareCarrierChance`, the
  records' posteriors) in words.
- **The kea.** `keaCandidates` (steel or strong-wool items not yet tested), `keaWreckChance(item)` ((100 − q)/200, 2–50 %, half for
  steel), `keaBlocked`, `offerToKea(state, itemId)` (action `{type:"kea", item}`, click `[data-keaoffer=id]` on the kea's card, once a
  season, own stream): wrecked (the item is gone) or `Item.keaProof` (sells for `KEA_PROOF` ×1.2: `birdPriceMult` with the kākā's tip,
  and a "Kea-proof" tag in the woolshed). A kea under 40 fondness pinches the cheapest unentered item with `KEA_PINCH` (0.2) chance
  each season (`keaPinch`, own stream). `forecastKea`: each candidate's wreck odds in words.
- **World (`world3d/bird.ts`).** `WorldSnapshot.birds?: { id: BirdKind; name; fondness? }[]`: each bird on the farm is one small
  merged mesh at its own spot (fantail on the home paddock's north fence, tūī and kākā in the bush edge, ruru in the homestead's
  macrocarpa, kiwi in the leaf litter, kea on a high-country rock) with a bob and a look about; an invisible pick sphere;
  `WorldHandlers.onBird(id)` opens its card; `focus` and `screenPoint` take bird ids (`focus` now centres a raised target by the
  ground point under it along the view); a bird beats a building's pick box behind it. `debug.world().birds` lists those drawn.
- **Probe `birds.mjs`** (after `life`): six birds cost at most six draw calls over the same view; with `?bird=all` each is drawn, in
  view after focus, and a real click opens its card and greets it (+8); the kea's Offer button wrecks or Kea-proofs the strong item
  once a season; a bird not on the farm lists what would bring it. Shots: `bird-<id>`, `birds-kea-offer`.
