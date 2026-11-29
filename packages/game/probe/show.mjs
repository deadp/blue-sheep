// A&P show probe (DESIGN-v3 Phase 7, step A: §10.2 Golden Fleece checklist, §10.3 the show, §10.4 item orders).
// Rules asserted, all from the game's rules (no pixel checks):
//  1. `?panel=fair` (the old name) opens the show panel; it offers exactly two classes, one sheep and one craft.
//  2. Entering a sheep and an item by real clicks, then sleeping to the show, gives a report with one result card per class
//     that quotes the forecast the player saw for each entry, word for word.
//  3. An item placed 1st to 3rd wears a ribbon and its price is 1.2x its unribboned twin's (to the coin).
//  4. An accepted item order fills from stock at the next turn (the item leaves the shed, the reward is paid).
//  5. With `?act=5&rare=steel&golden=1` (the last chapter) (a steel sheep with its fleece, a full rainbow, a Signature knit) the Golden Fleece checklist
//     shows three ticks; selling the one sheep of a colour shows two.
// Shots: show-sheep, show-craft, show-craft-1024, show-report, show-ribbon, order-item-letters, order-item-board, show-golden,
// show-golden-1024, show-golden-two.
import { ProbeError } from "./lib/browser.mjs";
import { isMain, runSteps } from "./lib/harness.mjs";

/** @param {any} g @param {string} sel */
async function scrollTo(g, sel) {
  const ok = await g.page.evaluate((q) => { const el = document.querySelector(q); el?.scrollIntoView({ block: "start" }); return !!el; }, sel);
  if (!ok) throw new ProbeError(`${sel} not found`);
  await g.page.waitForTimeout(120);
}

/** @param {any} g @param {string} expr @param {...any} args */
const hook = (g, expr, ...args) => g.page.evaluate(([e, a]) => {
  const w = /** @type {any} */ (window).__game;
  return JSON.parse(JSON.stringify(new Function("w", "a", `return (${e})`)(w, a)));
}, [expr, args]);

/** @param {any} ctx */
async function showAndRibbon(ctx) {
  const g = await ctx.newPage();
  try {
    await g.boot("?seed=7&fresh=1&nomotion=1&act=3&panel=fair");
    await g.waitPanel("show", 40_000);
    let st = await g.state();
    if (!st.unlocks.includes("fair")) throw new ProbeError("the act 3 fixture should have the show open");
    // Rule 1: exactly two classes, one sheep and one craft (state and panel agree).
    const classes = await hook(g, "w.forecast.show()");
    if (classes.length !== 2 || classes[0].kind !== "sheep" || classes[1].kind !== "craft") throw new ProbeError(`classes: ${JSON.stringify(classes)}`);
    const dom = await g.page.evaluate(() => [...document.querySelectorAll("#overlay [data-show-class]")].map((e) => /** @type {HTMLElement} */ (e).dataset.showClass));
    if (dom.join(",") !== "sheep,craft") throw new ProbeError(`the panel shows classes ${dom.join(",")}`);
    ctx.note(`show classes: ${classes.map((/** @type {any} */ c) => c.id + (c.family ? `:${c.family}` : c.breed ? `:${c.breed}` : "")).join(", ")}`);

    // Two twin items for the craft class (the probe's fixture hook), the best possible quality so one places.
    const kinds = { socks: "socks", felt: "teaCosy", lopapeysa: "lopapeysa", rug: "rug" };
    const kind = /** @type {any} */ (kinds)[classes[1].id];
    const shown = await hook(g, "w.debug.giveItem(a[0], 100)", kind);
    const twin = await hook(g, "w.debug.giveItem(a[0], 100)", kind);
    await g.act({ type: "open", panel: "show" });
    await g.waitPanel("show", 40_000);
    await g.page.waitForTimeout(150);

    // Enter the sheep class by a real click (the first Enter button: the best entrant).
    const sheepBtn = "#overlay [data-show-class=sheep] [data-enter]:not([data-enter=none])";
    if (!(await g.page.$(sheepBtn))) throw new ProbeError("no sheep can be entered in this year's sheep class");
    await g.page.click(sheepBtn);
    await g.page.waitForTimeout(150);
    st = await g.state();
    if (!st.fair.entry) throw new ProbeError("clicking Enter did not enter a sheep");
    ctx.artifact(await g.screenshot("show-sheep"));
    // The craft class: enter the first twin by a real click.
    await g.page.click(`#overlay [data-enteritem="${shown}"]`);
    await g.page.waitForTimeout(150);
    st = await g.state();
    if (st.fair.item !== shown) throw new ProbeError(`clicking Enter on the item entered ${st.fair.item}, not ${shown}`);
    await scrollTo(g, "#overlay [data-show-class=craft]");
    ctx.artifact(await g.screenshot("show-craft"));
    await g.page.setViewportSize({ width: 1024, height: 768 });
    await g.page.waitForTimeout(200);
    await scrollTo(g, "#overlay [data-show-class=craft]");
    ctx.artifact(await g.screenshot("show-craft-1024"));
    await g.page.setViewportSize({ width: 1280, height: 800 });
    const seenSheep = (await hook(g, "w.forecast.show(a[0])", st.fair.entry)).text;
    const seenItem = (await hook(g, "w.forecast.show(a[0])", shown)).text;
    await g.act({ type: "close" });

    // Rule 2: sleep to the show; the report has one card per class quoting the forecast seen.
    const showSeason = st.fair.nextSeason;
    let found = null;
    for (let i = 0; i < 5 && !found; i++) {
      const before = (await g.state()).season;
      const r = await g.act({ type: "sleep" });
      if (!r.ok) throw new ProbeError(`sleep failed: ${r.error}`);
      await g.waitPanel("report", 60_000);
      if (before === showSeason) {
        await g.page.waitForTimeout(200);
        const cards = await g.page.evaluate(() => [...document.querySelectorAll("#overlay [data-show-result]")].map((e) => ({
          kind: /** @type {HTMLElement} */ (e).dataset.showResult, seen: e.querySelector("[data-show-seen]")?.textContent ?? "", place: Number(/** @type {HTMLElement} */ (e).dataset.place) })));
        if (cards.length !== 2) throw new ProbeError(`the show's report has ${cards.length} result cards, not 2`);
        const want = { sheep: seenSheep, craft: seenItem };
        for (const c of cards) if (!c.seen.includes(/** @type {any} */ (want)[c.kind])) throw new ProbeError(`the ${c.kind} card says "${c.seen}", not the forecast seen "${/** @type {any} */ (want)[c.kind]}"`);
        await scrollTo(g, "#overlay [data-show-result]");
        ctx.artifact(await g.screenshot("show-report"));
        found = cards;
      }
      await g.act({ type: "close" });
    }
    if (!found) throw new ProbeError(`no show was judged by season ${showSeason + 4}`);
    ctx.note(`show results: ${found.map((c) => `${c.kind} place ${c.place || "-"}`).join(", ")}`);

    // Rule 3: the placed item has a ribbon and sells for 1.2x its twin.
    st = await g.state();
    const it = st.items.find((/** @type {any} */ x) => x.id === shown), tw = st.items.find((/** @type {any} */ x) => x.id === twin);
    if (!it || !tw) throw new ProbeError("the shown item or its twin left the shed");
    const craftPlace = found.find((c) => c.kind === "craft")?.place ?? 0;
    if (craftPlace >= 1 && craftPlace <= 3) {
      if (it.ribbon !== craftPlace) throw new ProbeError(`placed ${craftPlace} but the item's ribbon is ${it.ribbon}`);
      await g.act({ type: "open", panel: "woolshed", tab: "items" });
      await g.waitPanel("woolshed", 40_000);
      await g.page.waitForTimeout(150);
      const price = (/** @type {number} */ id) => g.page.evaluate((i) => Number((document.querySelector(`#overlay [data-sellitem="${i}"]`)?.textContent ?? "").replace(/\D+/g, " ").trim().split(" ").pop()), id);
      const pr = await price(shown), pt = await price(twin);
      if (!(pt > 0) || Math.abs(pr - pt * 1.2) > 1) throw new ProbeError(`ribbon item sells for ${pr}, its twin for ${pt}: not 1.2x`);
      ctx.note(`ribbon price ${pr} vs twin ${pt}`);
      await scrollTo(g, `#overlay [data-item="${shown}"]`);
      ctx.artifact(await g.screenshot("show-ribbon"));
      await g.act({ type: "close" });
    } else {
      ctx.note(`the craft entry was not placed (place ${craftPlace}): ribbon price not checked this run`);
    }

    // Rule 4: an accepted item order fills from stock at the next turn.
    const oid = await hook(g, "w.debug.itemOrder(a[0], 1, 3)", kind);
    await g.act({ type: "open", panel: "orders" });
    await g.waitPanel("orders", 40_000);
    await g.page.waitForTimeout(150);
    ctx.artifact(await g.screenshot("order-item-letters"));
    await g.page.click(`#overlay [data-accept="${oid}"]`);
    await g.page.waitForTimeout(150);
    st = await g.state();
    if (!st.acceptedOrders.includes(oid)) throw new ProbeError("clicking Accept did not take the item order");
    await g.act({ type: "open", panel: "board" });
    await g.waitPanel("board", 40_000);
    await g.page.waitForTimeout(150);
    const boardHas = await g.page.evaluate(() => !!document.querySelector("#overlay .o-forecast [role=meter]") && !!document.querySelector("#overlay [data-order-item]"));
    if (!boardHas) throw new ProbeError("the board does not show the item order with its forecast");
    ctx.artifact(await g.screenshot("order-item-board"));
    await g.act({ type: "close" });
    const items0 = st.items.length, money0 = st.money;
    await g.act({ type: "sleep" });
    await g.waitPanel("report", 60_000);
    await g.act({ type: "close" });
    st = await g.state();
    const done = st.orderHistory.find((/** @type {any} */ o) => o.id === oid);
    if (!done || done.status !== "filled") throw new ProbeError(`the item order was not filled from stock (status ${done?.status ?? st.orders.find((/** @type {any} */ o) => o.id === oid)?.status})`);
    if (!(st.items.length <= items0 - 1)) throw new ProbeError("the item order filled but no item left the shed");
    if (!done.filledBy.every((/** @type {string} */ f) => f.startsWith("item:"))) throw new ProbeError(`filled by ${done.filledBy.join(",")}`);
    ctx.note(`item order ${oid} filled by ${done.filledBy.join(", ")} for ${done.reward} coins (money ${money0} -> ${st.money}, net of feed)`);
    g.assertNoErrors("in the show probe");
  } finally {
    await g.close();
  }
}

/** @param {any} ctx */
async function golden(ctx) {
  const g = await ctx.newPage();
  try {
    await g.boot("?seed=7&fresh=1&nomotion=1&act=5&rare=steel&golden=1&panel=show");
    await g.waitPanel("show", 40_000);
    await g.page.waitForTimeout(150);
    const ticks = () => g.page.evaluate(() => document.querySelectorAll('#overlay [data-golden] [data-golden-piece][data-met="1"]').length);
    if ((await ticks()) !== 3) throw new ProbeError(`the Golden Fleece checklist shows ${await ticks()} ticks with the golden fixture, not 3`);
    const sw = await g.page.evaluate(() => document.querySelectorAll('#overlay [data-golden] .gf-sw[data-has="1"]').length);
    if (sw !== 6) throw new ProbeError(`${sw} rainbow swatches filled, not 6`);
    await scrollTo(g, "#overlay [data-golden]");
    ctx.artifact(await g.screenshot("show-golden"));
    await g.page.setViewportSize({ width: 1024, height: 768 });
    await g.page.waitForTimeout(200);
    await scrollTo(g, "#overlay [data-golden]");
    ctx.artifact(await g.screenshot("show-golden-1024"));
    await g.page.setViewportSize({ width: 1280, height: 800 });
    // Sell the sheep standing for each colour in turn until the rainbow breaks (a second sheep of a colour stands in).
    let broke = false;
    for (let k = 0; k < 6 && !broke; k++) {
      const gs = await hook(g, "w.forecast.golden()");
      const r = gs.status.rainbow[k];
      const res = await g.act({ type: "sell", id: r.sheep });
      if (!res.ok) { ctx.note(`could not sell ${r.sheep}: ${res.error}`); continue; }
      const after = await hook(g, "w.forecast.golden()");
      if (!after.status.rainbowMet) broke = true;
    }
    if (!broke) throw new ProbeError("selling a rainbow sheep never broke the rainbow");
    await g.act({ type: "open", panel: "show" });
    await g.waitPanel("show", 40_000);
    await g.page.waitForTimeout(150);
    if ((await ticks()) !== 2) throw new ProbeError(`with one colour gone the checklist shows ${await ticks()} ticks, not 2`);
    await scrollTo(g, "#overlay [data-golden]");
    ctx.artifact(await g.screenshot("show-golden-two"));
    g.assertNoErrors("on the golden fixture");
  } finally {
    await g.close();
  }
}

/** @type {import("./lib/harness.mjs").Step} */
export const show = {
  name: "show",
  async run(ctx) {
    await showAndRibbon(ctx);
    await golden(ctx);
  },
};

if (isMain(import.meta.url)) runSteps([show]);
