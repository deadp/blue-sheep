// Chapters probe (DESIGN-v3 Phase 7 step B: §10.1 the six chapters, §10.2 the Golden Fleece as the ending).
// Rules asserted, all from the game's rules (no pixel checks):
//  1. The story track has six stops, in the HUD and on the board, and the board names the chapter ("Chapter 6 · The Golden Fleece").
//  2. A chapter-gated feature is absent one chapter earlier: at `?act=4` (chapter 5) the show panel has no Golden Fleece class and the
//     Golden Fleece entry is refused; at `?act=2` (chapter 3) the vet has no rare-gene screen, which `?act=3` (chapter 4) offers.
//  3. On `?act=5&golden=1` (a rainbow, a steel sheep with its fleece in the store, a Signature knit: one show away from winning) the
//     collection is entered by a real click on the show panel, which keeps the forecast shown at that moment. Sleeping (the HUD's
//     Next season button) never ends the game before show day; on show day the report's Golden Fleece card says it was won and quotes
//     the forecast seen, word for word; closing the report opens the ending panel, which quotes it too; `state.ending` is set that season.
//  4. After the ending the farm plays on (free play): "Keep farming" closes the panel, the HUD goal is the endless one, a further season
//     sleeps without a second ending, and the chapter stays the last.
// Shots: chapters-board, golden-entry, golden-entered, golden-report, ending, endless-hud, gate-show-ch5, gate-vet-ch3.
import { ProbeError } from "./lib/browser.mjs";
import { isMain, runSteps } from "./lib/harness.mjs";

/** @param {any} g @param {string} expr @param {...any} args */
const hook = (g, expr, ...args) => g.page.evaluate(([e, a]) => {
  const w = /** @type {any} */ (window).__game;
  return JSON.parse(JSON.stringify(new Function("w", "a", `return (${e})`)(w, a)));
}, [expr, args]);

/** @param {any} g @param {string} sel */
async function scrollTo(g, sel) {
  const ok = await g.page.evaluate((q) => { const el = document.querySelector(q); el?.scrollIntoView({ block: "start" }); return !!el; }, sel);
  if (!ok) throw new ProbeError(`${sel} not found`);
  await g.page.waitForTimeout(120);
}

/** @param {any} g @param {string} sel @param {string} what */
async function click(g, sel, what) {
  const el = g.page.locator(sel).first();
  if (!(await el.count())) throw new ProbeError(`${what}: nothing matches ${sel}`);
  await el.scrollIntoViewIfNeeded();
  await el.click();
}

const text = (/** @type {any} */ g, /** @type {string} */ sel) => g.page.evaluate((q) => (document.querySelector(q)?.textContent ?? "").replace(/\s+/g, " ").trim(), sel);

/** @param {any} ctx */
async function gates(ctx) {
  // The Golden Fleece class opens with the last chapter: absent one chapter earlier.
  const a = await ctx.newPage();
  try {
    await a.boot("?seed=7&fresh=1&nomotion=1&act=4&rare=steel&panel=show");
    await a.waitPanel("show", 40_000);
    await a.page.waitForTimeout(150);
    const st = await a.state();
    if (st.act !== 4) throw new ProbeError(`?act=4 should be chapter index 4, is ${st.act}`);
    if (await a.page.$("#overlay [data-golden]")) throw new ProbeError("the Golden Fleece class shows in chapter 5, a chapter before it opens");
    const r = await a.act({ type: "enterGolden", on: true });
    if (r.ok) throw new ProbeError("entering the Golden Fleece in chapter 5 should be refused");
    if ((await a.state()).fair.golden) throw new ProbeError("a refused Golden Fleece entry was recorded");
    ctx.artifact(await a.screenshot("gate-show-ch5"));
    a.assertNoErrors("on the chapter 5 show");
  } finally { await a.close(); }
  // The vet's rare-gene screen opens with "True blue" (index 3): absent at index 2, offered at index 3.
  for (const [act, want] of /** @type {[number, boolean][]} */ ([[2, false], [3, true]])) {
    const v = await ctx.newPage();
    try {
      await v.boot(`?seed=7&fresh=1&nomotion=1&act=${act}&panel=vet`);
      await v.waitPanel("vet", 40_000);
      await v.page.waitForTimeout(150);
      const has = !!(await v.page.$('#overlay [data-test-row="rare"]'));
      if (has !== want) throw new ProbeError(`at ?act=${act} the vet's rare-gene screen should be ${want ? "offered" : "absent"}`);
      if (act === 3) { await scrollTo(v, '#overlay [data-test-row="rare"]'); ctx.artifact(await v.screenshot("gate-vet-ch3")); }
      v.assertNoErrors(`on the vet at ?act=${act}`);
    } finally { await v.close(); }
  }
  ctx.note("gates: no Golden Fleece class (and the entry refused) in chapter 5; the rare-gene screen absent in chapter 3, offered in chapter 4");
}

/** @param {any} ctx */
async function ending(ctx) {
  const g = await ctx.newPage();
  try {
    await g.boot("?seed=7&fresh=1&nomotion=1&act=5&golden=1&panel=board");
    await g.waitPanel("board", 40_000);
    await g.page.waitForTimeout(150);
    let st = await g.state();
    if (st.act !== 5) throw new ProbeError(`?act=5 should be the last chapter (index 5), is ${st.act}`);
    // Rule 1: six stops on the board and in the HUD; the board names the chapter.
    const stops = await g.page.evaluate(() => ({
      board: document.querySelectorAll("#overlay .goal-card .act-track li").length,
      hud: document.querySelectorAll("#hud .act-track.mini li").length,
      label: document.querySelector("#overlay .goal-card .act")?.textContent ?? "",
    }));
    if (stops.board !== 6 || stops.hud !== 6) throw new ProbeError(`the story track should have six stops: board ${stops.board}, HUD ${stops.hud}`);
    if (!/Chapter 6 · The Golden Fleece/.test(stops.label)) throw new ProbeError(`the board should name "Chapter 6 · The Golden Fleece", says "${stops.label}"`);
    ctx.artifact(await g.screenshot("chapters-board"));
    await g.act({ type: "close" });

    // Rule 3: the collection is complete; enter it by a real click, keeping the forecast shown.
    const gs = await hook(g, "w.forecast.golden()");
    if (!gs.status.met) throw new ProbeError(`the golden fixture should hold all three pieces (has ${gs.status.pieces})`);
    await g.act({ type: "open", panel: "show" });
    await g.waitPanel("show", 40_000);
    await g.page.waitForTimeout(150);
    if (!(await g.page.$('#overlay [data-golden] [data-golden-entry="0"] [data-entergolden="1"]'))) throw new ProbeError("the Golden Fleece class has no entry button");
    const shown = await text(g, "#overlay [data-golden-forecast] .meta");
    if (!shown) throw new ProbeError("the Golden Fleece forecast is empty");
    await scrollTo(g, "#overlay [data-golden]");
    ctx.artifact(await g.screenshot("golden-entry"));
    await click(g, '#overlay [data-entergolden="1"]', "enter the collection");
    await g.page.waitForFunction(() => !!(/** @type {any} */ (window).__game.state().fair.golden), null, { timeout: 5_000 });
    st = await g.state();
    const seen = st.fair.golden.seen.text;
    if (seen !== shown) throw new ProbeError(`the entry kept the forecast "${seen}", the panel showed "${shown}"`);
    await g.page.waitForTimeout(150);
    if (!(await g.page.$('#overlay [data-golden][data-entered="1"] [data-golden-entered]'))) throw new ProbeError("the show panel should show the collection as entered, with the forecast seen");
    await scrollTo(g, "#overlay [data-golden]");
    ctx.artifact(await g.screenshot("golden-entered"));
    await g.act({ type: "close" });

    // Sleep (the HUD button) to show day. No ending before it; on it, the report and then the ending panel quote the forecast seen.
    const showSeason = st.fair.nextSeason;
    let won = false;
    for (let i = 0; i < 5 && !won; i++) {
      const before = (await g.state()).season;
      await click(g, "#hud [data-sleep]", "next season");
      await g.waitPanel("report", 60_000);
      await g.page.waitForTimeout(200);
      st = await g.state();
      if (before < showSeason) {
        if (st.ending) throw new ProbeError(`the game ended in ${before}, before show day (${showSeason})`);
        if (await g.page.$("#overlay [data-golden-result]")) throw new ProbeError("a Golden Fleece result before show day");
        await click(g, "#overlay .row [data-close].primary", "back to the farm");
        await g.page.waitForFunction(() => document.body.dataset.panel === "", null, { timeout: 5_000 });
        continue;
      }
      const card = await g.page.evaluate(() => {
        const c = document.querySelector("#overlay [data-golden-result]");
        return c ? { met: /** @type {HTMLElement} */ (c).dataset.met, seen: c.querySelector("[data-golden-seen]")?.textContent ?? "" } : null;
      });
      if (!card) throw new ProbeError("the show-day report has no Golden Fleece card");
      if (card.met !== "1") throw new ProbeError("the complete collection did not win the Golden Fleece");
      if (!card.seen.includes(seen)) throw new ProbeError(`the report's Golden Fleece card says "${card.seen}", not the forecast seen "${seen}"`);
      if (!st.ending || st.ending.season !== showSeason) throw new ProbeError(`state.ending should be set on show day: ${JSON.stringify(st.ending)}`);
      if (!(await g.page.$("#overlay [data-ending]"))) throw new ProbeError("the report should carry the ending banner");
      await scrollTo(g, "#overlay [data-golden-result]");
      ctx.artifact(await g.screenshot("golden-report"));
      await click(g, "#overlay .row [data-close].primary", "close the report");
      await g.waitPanel("ending", 10_000);
      await g.page.waitForTimeout(200);
      const end = await text(g, "#overlay [data-ending-golden] [data-golden-seen]");
      if (!end.includes(seen)) throw new ProbeError(`the ending panel says "${end}", not the forecast seen "${seen}"`);
      ctx.artifact(await g.screenshot("ending"));
      won = true;
    }
    if (!won) throw new ProbeError(`the Golden Fleece was not judged by ${showSeason + 4}`);
    ctx.note(`Golden Fleece won on show day (season ${showSeason}); forecast seen at entry: "${seen}"`);

    // Rule 4: free play after the ending.
    await click(g, "#overlay [data-close].primary", "keep farming");
    await g.page.waitForFunction(() => document.body.dataset.panel === "", null, { timeout: 5_000 });
    const goal = await text(g, "#hud .pill.goal");
    if (!/Keep your rainbow flock/.test(goal)) throw new ProbeError(`after the ending the HUD goal should be the endless one, says "${goal}"`);
    await click(g, "#hud [data-sleep]", "next season (free play)");
    await g.waitPanel("report", 60_000);
    if (await g.page.$("#overlay [data-ending]")) throw new ProbeError("a second ending in free play");
    await click(g, "#overlay .row [data-close].primary", "back to the farm");
    await g.page.waitForFunction(() => document.body.dataset.panel === "", null, { timeout: 5_000 });
    st = await g.state();
    if (st.act !== 5 || !st.ending?.shown) throw new ProbeError(`free play: chapter ${st.act}, ending ${JSON.stringify(st.ending)}`);
    await g.page.waitForTimeout(150);
    ctx.artifact(await g.screenshot("endless-hud"));
    g.assertNoErrors("in the chapters probe");
  } finally {
    await g.close();
  }
}

/** @type {import("./lib/harness.mjs").Step} */
export const chapters = {
  name: "chapters",
  async run(ctx) {
    await gates(ctx);
    await ending(ctx);
  },
};

if (isMain(import.meta.url)) runSteps([chapters]);
