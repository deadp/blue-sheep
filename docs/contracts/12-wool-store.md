## 12. The wool store and demand meters (DESIGN-v3 Phase 4)

- **Shearing (`core/woolstore.ts`).** Spring and autumn only (`SHEAR_SEASONS`, `isShearingSeason`). `advanceSeason`
  step 2: wool orders take their fleeces first (`shearForOrders`, shearing seasons only, clip-sized), then
  `shearFlock` makes one `FleeceLot` per remaining adult: `{id, sheep, name, season, greasy, clean, type, family, word, hex,
  microns, intensity, rate, fond}`. `greasy = fleeceWeight x CLIP_KG` (2: a clip is two seasons' growth, so a year's
  kilos match v2), `clean = greasy x WASH_YIELD[type]`, `rate = fleeceRate(s)` (coins per greasy kg at rest demand:
  colour price x fineness multiplier x `RAW_TYPE_FACTOR[type]`). v2's `woolIncome(s, boom, bonus)` is kept only as a
  forecast helper (coins from one clip at rest demand); `sim.ts` no longer uses it.
- **Store.** `state.store?: FleeceLot[]` (absent = empty), `storeCap` = `STORE_CAP` 12, `STORE_CAP_SHED` 24 with the
  shearing shed. `state.autoSell?` (absent = on): on, each lot is sold at shearing; off, lots wait, and lots past
  capacity are sold at once ("overflow"). `SeasonReport.shearing?: ShearingReport | null` (lots, kg, autoSold,
  autoCoins, overflow, overflowCoins, held, auto, shedBonus, fondBonus; null in a season without a shearing).
  `report.income` is the coins paid by those sales (minus mice). If feed is due and coins run short, the dearest stored
  lots are sold first (`sellStoreForCash`), then sheep as before. Mice spoil `MICE_WOOL` of the clip's value plus the
  stored lots' value at rest.
- **Selling.** `lotPrice(state, lot, D)` = `greasy x rate x fond x shed(1.25) x boom(2) x m(avg D over the lot)`. `sellLot(state,
  id)` pays it and lowers the lot's type meter by `greasy x RAW_STEP`. `forecastSale(state, ids)` prices the lots in order
  with the meter falling between them: exactly what the sales then pay (tested). Actions: `sellLot`, `sellLots {wool:
  type|"all"}` (every stored lot of that type, forecast order), `autoSell {on}`. The controller sets `view.sale = {forecast,
  paid, text}` for the Reveal beside the forecast.
- **Demand (`core/demand.ts`).** `state.demand?: Record<string, number>`: keys `raw:<woolType>` (and `item:<id>` for the
  crafting phases), absent = at the seasonal target. `demandMult(D) = 0.4 + 0.6 D`, D in [0, 1.5]. `demandTarget`: 1,
  +/- `SEASON_SWING` (0.1) for raw wool (warm types up in autumn, fine up in spring). Raw sales lower by `RAW_STEP` (0.005)
  per greasy kg; each season turn a meter moves `RAW_REFILL` (0.5) toward its next target (items: up 0.3, down 0.25).
  `sellRun(D, units, step)` pays on the straight-line average. `demandWord`: glutted / slow / steady / keen / begging for it.
  The wool boom is a live x2 on one colour family while it is announced and running (`boomColourNow`: announced in
  autumn for winter), applied at sale time, so stored lots catch it.
- **UI.** New panel `woolshed` (`ui/woolshed.ts`, wide; in the bag's tray; `?panel=woolshed`): the store's lots (swatch, fleece
  in words, `Sell . coins`), the auto-sell toggle, and the buyer. `woolBuyerHtml` (also in the market panel): per wool type a
  `.buyer-row[data-wool-type]` with a demand meter (ten dots + word; the price multiplier only with the numbers unlock), an
  "After you sell" meter, and `Sell n . coins`; `Sell all`; `.sale-reveal[data-sale]` after a sale. kg and micron figures on
  lots only with numbers. The report lists the shearing line. `ui.test` VOCAB gains `selllot`, `selltype`, `autosell`, `lot`, `after`, `sale`.
- **Probe.** New `woolstore.mjs`: after a sleep in a shearing season the store gains one lot per adult (none with auto-sell on);
  three lots sold by real clicks each pay the price on their button and lower their meter; selling a whole type pays the
  forecast and shows the Reveal. Shots `woolshed`, `market-wool-before`, `market-wool-after`, `panel-woolshed`. Tests:
  `demand.test.ts`, `woolstore.test.ts` (shearing seasons, lots, auto-sell, overflow, forecast = paid, determinism, old saves,
  year-1 income within 15% of v2 on seeds 1-20, money >= 0 over 12 seasons).
