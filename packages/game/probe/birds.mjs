// Native birds probe (DESIGN-v3 §8, Phase 9). Rules checked:
//  - with `?bird=all` every native bird on the farm is drawn (`debug.world().birds`), and each comes into view after `debug.focus`;
//  - a real click on a bird in the world opens its card (`body[data-panel=animal]`, `[data-bird=<id>]` here) and greets it
//    (fondness up by the greeting, once a season);
//  - a bird that isn't on the farm shows its checklist on the card;
//  - the kea's card offers a strong item with its wreck odds; a real click on Offer resolves it: the item is gone (wrecked) or
//    Kea-proof, and the kea has tested this season;
//  - six birds cost at most six draw calls over the same view without them.
// Screenshots: bird-<id>.png (each bird's card over the world), birds-kea-offer.png.
import { isMain, runSteps } from "./lib/harness.mjs";
import { ProbeError } from "./lib/browser.mjs";

const BIRDS = ["piwakawaka", "tui", "kaka", "ruru", "kiwi", "kea"];

/** @param {import("./lib/browser.mjs").GamePage} g */
const W = (g) => g.page.evaluate(() => /** @type {any} */ (window).__game.debug.world());

/** @type {import("./lib/harness.mjs").Step} */
export const birds = {
  name: "birds",
  async run(ctx) {
    // ---- the draw-call cost: the same view without and with the six birds
    const calls = /** @type {number[]} */ ([]);
    for (const q of ["", "&bird=all"]) {
      const p = await ctx.newPage();
      await p.boot(`?seed=7&fresh=1&nomotion=1&act=5&detail=full${q}`);
      await p.act({ type: "close" });
      await p.page.evaluate(() => /** @type {any} */ (window).__game.debug.camera(20, 0, 34));
      await p.settle();
      calls.push((await W(p)).calls);
      await p.close();
    }
    if (calls[1] - calls[0] > 6) throw new ProbeError(`six birds should cost at most six draw calls: ${calls[0]} -> ${calls[1]}`);
    ctx.note(`draw calls, wide view: ${calls[0]} without birds, ${calls[1]} with all six`);

    // ---- each bird: drawn, in view after focus, a click opens its card and greets it
    const g = await ctx.newPage();
    await g.boot("?seed=7&fresh=1&nomotion=1&act=5&detail=full&bird=all");
    await g.act({ type: "close" });
    const shown = (await W(g)).birds;
    for (const id of BIRDS) if (!shown.includes(id)) throw new ProbeError(`${id} should be drawn with ?bird=all, drawn: ${shown}`);
    for (const id of BIRDS) {
      await g.page.evaluate((b) => /** @type {any} */ (window).__game.debug.focus(b), id);
      await g.page.waitForTimeout(400);
      await g.settle();
      const pt = await g.page.evaluate((b) => /** @type {any} */ (window).__game.debug.screenPoint(b), id);
      if (!pt?.inView) throw new ProbeError(`${id} should be in view after focus: ${JSON.stringify(pt)}`);
      const before = await g.page.evaluate((b) => /** @type {any} */ (window).__game.debug.fondness(b), id);
      await g.page.mouse.click(pt.x, pt.y + 4);
      await g.waitPanel("animal", 10_000).catch(() => {});
      const card = await g.page.evaluate(() => ({ panel: document.body.dataset.panel, bird: document.querySelector("#overlay [data-bird]")?.getAttribute("data-bird"), here: document.querySelector("#overlay [data-bird]")?.getAttribute("data-here") }));
      if (card.panel !== "animal" || card.bird !== id || card.here !== "1") throw new ProbeError(`clicking ${id} should open its card: ${JSON.stringify(card)}`);
      const after = await g.page.evaluate((b) => /** @type {any} */ (window).__game.debug.fondness(b), id);
      if (after !== before + 8) throw new ProbeError(`opening ${id}'s card should greet it (+8): ${before} -> ${after}`);
      ctx.artifact(await g.screenshot(`bird-${id}`));
      await g.act({ type: "close" });
    }
    ctx.note(`all six birds drawn, in view after focus, a click opens each card and greets it`);

    // ---- the kea: offer a strong item by a real click on its card
    await g.page.evaluate(() => {
      const G = /** @type {any} */ (window).__game, s = G.state();
      s.care.kea.level = 80;
      const id = G.debug.giveItem("socks", 70);
      s.items.find((/** @type {any} */ x) => x.id === id).type = "strong";
    });
    await g.act({ type: "open", panel: "animal", id: "kea" });
    await g.waitPanel("animal");
    const offer = g.page.locator("#overlay [data-keaoffer]").first();
    if (!(await offer.count())) throw new ProbeError("the kea's card should offer the strong item");
    const item = Number(await offer.getAttribute("data-keaoffer"));
    ctx.artifact(await g.screenshot("birds-kea-offer"));
    await offer.click();
    await g.page.waitForTimeout(300);
    const res = await g.page.evaluate((i) => { const s = /** @type {any} */ (window).__game.state(); const it = (s.items ?? []).find((/** @type {any} */ x) => x.id === i); return { gone: !it, proof: !!it?.keaProof, tested: s.birds.kea.tested, season: s.season }; }, item);
    if (!(res.gone || res.proof) || res.tested !== res.season) throw new ProbeError(`offering to the kea should wreck or Kea-proof the item, once a season: ${JSON.stringify(res)}`);
    ctx.note(`kea: the item was ${res.gone ? "wrecked" : "Kea-proof"}`);

    // ---- a bird not on the farm shows what would bring it
    const a = await ctx.newPage();
    await a.boot("?seed=7&fresh=1&nomotion=1&act=3&detail=full");
    await a.act({ type: "open", panel: "animal", id: "kiwi" });
    await a.waitPanel("animal");
    const needs = await a.page.evaluate(() => document.querySelectorAll("#overlay [data-bird-needs] li").length);
    if (needs < 3) throw new ProbeError(`the kiwi's card should list what would bring it, got ${needs} lines`);
    g.assertNoErrors("in the birds probe");
    a.assertNoErrors("in the birds probe (away)");
    await g.close();
    await a.close();
  },
};

if (isMain(import.meta.url)) runSteps([birds]);
