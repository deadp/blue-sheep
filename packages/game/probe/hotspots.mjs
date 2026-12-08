// Hotspots and the crowd (DESIGN-v3 Phase 8). Rules checked:
//  - every hotspot (house, shed, market, vet, fairground, mailbox) is on screen after the camera is sent to it (`debug.focus`,
//    as a signpost or a walk-up does), in walk mode and in pan mode;
//  - the perf crowd: `debug.crowd(n)` brings the drawn flock to 40 sheep, placed by the paddock rule (every stand-in stands in a
//    land zone); draw calls, triangles and frame rate are written to out/hotspots-perf.json (the Phase 8 budget: at most 150
//    draw calls at play zoom, and at most +20 % median frame against this baseline).
// Screenshots: hotspot-<id>.png (walk), hotspots-crowd.png.
import fs from "node:fs";
import path from "node:path";
import { isMain, runSteps } from "./lib/harness.mjs";
import { ProbeError } from "./lib/browser.mjs";
import { OUT_DIR } from "./lib/paths.mjs";

const HOTSPOTS = ["house", "shed", "market", "vet", "fairground", "mailbox"];

/** @param {import("./lib/browser.mjs").GamePage} g */
const W = (g) => g.page.evaluate(() => /** @type {any} */ (window).__game.debug.world());

/** @param {import("./lib/browser.mjs").GamePage} g */
async function fps(g, ms = 2500) {
  return g.page.evaluate((dur) => new Promise((res) => {
    let n = 0;
    const t0 = performance.now();
    const tick = () => { n++; if (performance.now() - t0 < dur) requestAnimationFrame(tick); else res((n / (performance.now() - t0)) * 1000); };
    requestAnimationFrame(tick);
  }), ms);
}

/** @type {import("./lib/harness.mjs").Step} */
export const hotspots = {
  name: "hotspots",
  async run(ctx) {
    // ---- every hotspot comes into view when the camera is sent to it, in both camera modes
    for (const mode of ["walk", "pan"]) {
      const g = await ctx.newPage();
      await g.boot("?seed=7&fresh=1&nomotion=1&act=4&detail=full");
      await g.act({ type: "close" });
      if (mode === "pan") {
        await g.page.locator(".w3d-switch [data-move=pan]").click();
        await g.page.waitForTimeout(400);
        if ((await W(g)).mode !== "pan") throw new ProbeError("the felt switch should turn on pan mode");
      }
      for (const id of HOTSPOTS) {
        await g.page.evaluate((h) => /** @type {any} */ (window).__game.debug.focus(h), id);
        await g.page.waitForTimeout(mode === "walk" ? 900 : 1200); // the glide
        await g.settle();
        const p = await g.page.evaluate((h) => /** @type {any} */ (window).__game.debug.screenPoint(h), id);
        if (!p || !p.inView) throw new ProbeError(`${mode}: after focus the ${id} hotspot should be in view, got ${JSON.stringify(p)}`);
        if (mode === "walk") ctx.artifact(await g.screenshot(`hotspot-${id}`));
      }
      ctx.note(`${mode}: all ${HOTSPOTS.length} hotspots in view after focus`);
      g.assertNoErrors(`in the hotspots probe (${mode})`);
      await g.close();
    }

    // ---- the perf crowd: 40 sheep drawn, each in a land zone; the baseline for the Phase 8 budget
    const c = await ctx.newPage();
    await c.boot("?seed=7&fresh=1&act=4&detail=full");
    await c.act({ type: "close" });
    const st = await c.state();
    const extra = Math.max(0, 40 - st.flock.length);
    await c.page.evaluate((n) => /** @type {any} */ (window).__game.debug.crowd(n), extra);
    await c.page.waitForTimeout(1500);
    const snap = await c.page.evaluate(() => /** @type {any} */ (window).__game.snapshot());
    const drawn = snap.sheep.filter((/** @type {any} */ s) => s.zone !== "market" && s.zone !== "visitor");
    if (drawn.length < 40) throw new ProbeError(`the crowd should bring the flock drawn to 40, got ${drawn.length}`);
    const bad = drawn.filter((/** @type {any} */ s) => !["paddock", "paddock2", "meadow", "barn"].includes(s.zone));
    if (bad.length) throw new ProbeError(`every sheep should stand in a land zone or the barn: ${bad.map((/** @type {any} */ s) => `${s.id}:${s.zone}`).join(", ")}`);
    const f = await fps(c);
    const w = await W(c);
    const perf = { sheep: w.sheep, drawn: drawn.length, fps: +f.toFixed(1), calls: w.calls, tris: w.triangles, shadows: w.shadows, medianMs: w.autoLite?.median ?? null };
    fs.writeFileSync(path.join(OUT_DIR, "hotspots-perf.json"), JSON.stringify(perf, null, 2));
    ctx.artifact(await c.screenshot("hotspots-crowd"));
    ctx.note(`crowd of ${perf.drawn}: ${perf.fps} fps, ${perf.calls} draw calls, ${perf.tris} tris (swiftshader, walk view, act 4)`);
    await c.page.evaluate(() => /** @type {any} */ (window).__game.debug.crowd(0));
    c.assertNoErrors("in the hotspots probe (crowd)");
    await c.close();
  },
};

if (isMain(import.meta.url)) runSteps([hotspots]);
