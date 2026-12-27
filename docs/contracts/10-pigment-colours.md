## 10. Pigment colours in the game (DESIGN-v3 Phase 2)

- **Species and saves.** `core/state.ts species = sheep3.sheep3`; `GameState.version: 3`; `deserialize`
  accepts v3 only and throws `OldSaveError` for v1/v2 (the controller then starts fresh). `migrateV1` is gone.
- **Phenotype.** `computePhenotype` = `observePhenotypes` (masked traits left out: a white sheep has no
  `red`/`yellow`/`blue`/`dilute`/`pattern`) plus derived fields `colour` (the colour name: family, pastel
  name, `slate`, `olive`, `gold` or `snow-white`), `family`, `wool` (hex), `intensity`.
- **`core/colour.ts`.** `woolOf(sheep) → Wool` (woolColour + `band` soft/bright/vivid, `word` "soft pink",
  `key` "pink:soft"), `isTrueBlue`, `ColourTarget {colour, min}` + `woolMatches` (names match the display
  name; `"true blue"`, `"vivid"`, `"white"` special), `targetWords`, `woolPricePerKg`, `colourValue`,
  `colourShowScore`, `setColour` (tests/fixtures), `HUE_NAMES`. genetics `colour.ts` adds `mutedName`:
  muted cool hues (min ≥ 0.25, C ≤ 0.5) are named `slate` (blue) and `olive` (green).
- **Knowledge.** `DISCRETE_TRAITS` = white, red, yellow, blue, dilute, pattern, horns. Facts are per gene id
  `W | red | yellow | blue | Dl | S | P`; a pigment channel's fact reads its two genes as a class ("passes one
  red dose to every lamb", "passes up to two…", "hides red paint under the white", "two red doses; how they
  pass on is unknown"). `geneDist(state, id, gene)`, `lambOutcomesBySample`. `state.known[id][gene]` holds
  genotype strings or channel classes (internal). No digits or genotype strings in fact text.
- **Forecast.** `CrossForecast` gains `swatches: LambSwatch[]` (classes by name + band, white "hidden"),
  `families`, `white`, `trueBlue`, `vivid`, `depth`, `colourText`; `colour` is keyed by class key.
  `colourClasses` (product of per-trait lamb outcomes, colour strength at mean ± sd), `litterOf` (ten by
  largest remainder), `pColour(f, colour, min)`. Goals: `trueblue | colour:<name|vivid> | learn | fine |
  heavy`; the Colour tab shows chips (any vivid, then colours on the farm) and scores P(colour, bright or
  better). Colour strength forecasts use only sheep that show colour.
- **Vet.** `TEST_LOCI = W, red, yellow, blue, Dl, S, P`; a pigment test sets `tested` for both loci (R1+R2 …);
  `wasTested`; `forecastVet` gain = entropy of the gene's class distribution, text names the question
  ("what blue paint X hides under the white, and how it passes on").
- **Orders, fair, economy, events.** Colour orders carry `colour` (a name) + `band` (lowest band, or null),
  asked from `COLOUR_ASKS` by act (naturals and pastels early, slate/olive from chapter index 2, vivid from 3, true
  blue from 4); P(fill) from per-sample colour chances. Fair "rare" is "Most vivid colour"
  (`colourShowScore`). Wool price and market value by intensity (true blue ×1.25). Wool boom by family.
  `FINE_REF` 30 µm (Farm average) replaces the v2 26 µm reference (the v3 registry needed flock ≤ 28 µm and six
  full blue sheep; it is gone, §16). Market Farm sheep use blue "+" frequency `MARKET_BLUE_FREQ` 0.15 (breed
  0.10) and are never true blue; visiting rams show colour and carry blue.
- **UI.** Swatch litter (tiles carry `data-wool`, `data-key`; white lambs a "?"; true blue a heart); sheep card
  colour words and pigment dots (`pigmentDots`: dose dots, pale/full chip, strength bar; hidden on white
  sheep); vet pigment rows; report cards carry `data-wool`/`data-family`; surprises judged by family chance.
  `View.lambArt({wool, pattern, horns})`, `View.oldSave`.
- **Probes.** `panels.mjs assertSwatches` (ten swatches, valid hexes, equal to the core litter of the
  forecast's classes); play asserts every born lamb has a family and a valid hex and hides doses when white;
  new `colour.mjs` (world snapshot wool = phenotype, pigment dots = doses, pigment test pins both genes,
  report card wool = lamb wool; shots `colour-*`).
