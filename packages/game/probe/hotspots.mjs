// Hotspots and the crowd (DESIGN-v3 Phase 8). Rules checked:
//  - every hotspot (house, shed, market, vet, fairground, mailbox) is on screen after the camera is sent to it (`debug.focus`,
//    as a signpost or a walk-up does), in walk mode and in pan mode;
//  - the perf crowd: `debug.crowd(n)` brings the drawn flock to 40 sheep, placed by the paddock rule (every stand-in stands in a
//    land zone); draw calls, triangles and frame rate are written to out/hotspots-perf.json (the Phase 8 budget: at most 150
//    draw calls at play zoom, and at most +20 % median frame against this baseline).
//  - the new land: with the meadow, terraces and high country bought (cap 48), a full farm grazes every open zone, each sheep
//    inside its zone (`debug.world().zones`), and the signposts glide to the terraces and the high country.
//  - pan mode's Showground signpost pans from the homestead to the showground (the Phase 8 demo);
//  - the bush edge level follows the plantings (bushI, bushII; the ?act fixtures plant what their chapter brings).
// Screenshots: hotspot-<id>.png (walk), hotspots-crowd.png, season-<name>.png (the four seasons), land-high.png, land-terraces.png, pan-showground.png, bush-edge-II.png.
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

    // ---- the new land (Phase 8): with the long meadow, the terraces and the high country bought, a full farm of 48 spreads over
    // every open zone, each sheep standing inside its zone; the high country comes into view from its signpost
    const h = await ctx.newPage();
    await h.boot("?seed=7&fresh=1&nomotion=1&act=5&detail=full");
    await h.act({ type: "close" });
    await h.page.evaluate(() => { const s = /** @type {any} */ (window).__game.state(); s.money = 5000; });
    for (const id of ["paddock", "meadow", "hill", "high"]) await h.act({ type: "upgrade", id });
    await h.act({ type: "close" });
    const hs = await h.state();
    for (const id of ["paddock", "meadow", "hill", "high"]) if (!(hs.upgrades ?? []).includes(id)) throw new ProbeError(`the ${id} improvement should be bought, upgrades: ${hs.upgrades}`);
    if (hs.flockCap !== 48) throw new ProbeError(`every land on the last chapter's cap should make 48, got ${hs.flockCap}`);
    await h.page.evaluate((n) => /** @type {any} */ (window).__game.debug.crowd(n), Math.max(0, 48 - hs.flock.length));
    await h.page.waitForTimeout(800);
    const land = await h.page.evaluate(() => /** @type {any} */ (window).__game.snapshot().land);
    for (const id of ["flats", "farbank", "terraces", "high"]) if (land.find((/** @type {any} */ l) => l.id === id)?.state !== "open") throw new ProbeError(`the ${id} should be open land: ${JSON.stringify(land)}`);
    const hw = await W(h);
    const zones = hw.zones ?? null;
    const byZone = /** @type {Record<string, number>} */ ({});
    for (const p of Object.values(hw.sheepAt)) byZone[/** @type {any} */ (p).zone] = (byZone[/** @type {any} */ (p).zone] ?? 0) + 1;
    if (!byZone.hill || !byZone.high) throw new ProbeError(`a full farm should graze the terraces and the high country: ${JSON.stringify(byZone)}`);
    if (zones) for (const [id, p] of Object.entries(hw.sheepAt)) {
      const z = zones[/** @type {any} */ (p).zone]; const q = /** @type {any} */ (p);
      if (z && !(q.x >= z.x0 - 0.01 && q.x <= z.x1 + 0.01 && q.z >= z.z0 - 0.01 && q.z <= z.z1 + 0.01)) throw new ProbeError(`${id} should stand inside its zone ${q.zone}: ${JSON.stringify(q)}`);
    }
    ctx.note(`a full farm of 48: ${JSON.stringify(byZone)}`);
    await h.page.locator(".w3d-switch [data-move=pan]").click();
    await h.page.waitForTimeout(400);
    await h.page.locator('.w3d-signs .sign[data-sign="high"]').click();
    await h.page.waitForTimeout(1200);
    await h.settle();
    ctx.artifact(await h.screenshot("land-high"));
    await h.page.locator('.w3d-signs .sign[data-sign="terraces"]').click();
    await h.page.waitForTimeout(1200);
    await h.settle();
    ctx.artifact(await h.screenshot("land-terraces"));
    const hp = await W(h);
    ctx.note(`full farm, pan view of the terraces: ${hp.calls} draw calls, ${hp.triangles} tris`);
    // the pan from the homestead to the showground (the Phase 8 demo), by signposts
    await h.page.locator('.w3d-signs .sign[data-sign="home"]').click();
    await h.page.waitForTimeout(1200);
    const c0 = (await W(h)).camera;
    await h.page.locator('.w3d-signs .sign[data-sign="show"]').click();
    await h.page.waitForTimeout(1500);
    await h.settle();
    const c1 = (await W(h)).camera, fp = await h.page.evaluate(() => /** @type {any} */ (window).__game.debug.screenPoint("fairground"));
    if (Math.hypot(c1.x - 36, c1.z - 24.5) > 8 || !fp?.inView || Math.hypot(c1.x - c0.x, c1.z - c0.z) < 40) throw new ProbeError(`the Showground signpost should pan from the homestead to the showground: ${JSON.stringify({ c0, c1, fp })}`);
    ctx.artifact(await h.screenshot("pan-showground"));
    ctx.note(`pan demo: camera (${c0.x}, ${c0.z}) at the home paddock to (${c1.x}, ${c1.z}) at the showground`);
    h.assertNoErrors("in the hotspots probe (new land)");
    await h.close();

    // ---- the four seasons over the valley (the snapshot's season follows the game's season of the year)
    const sv = await ctx.newPage();
    await sv.boot("?seed=7&fresh=1&nomotion=1&act=4&detail=full");
    await sv.act({ type: "close" });
    const base = (await sv.state()).season;
    for (let k = 0; k < 4; k++) {
      const want = (base + k) % 4;
      await sv.page.evaluate((t) => { const g = /** @type {any} */ (window).__game; g.state().season = t; g.act({ type: "close" }); }, base + k);
      await sv.page.evaluate(() => /** @type {any} */ (window).__game.debug.camera(-12, 4, 30));
      await sv.settle();
      const got = await sv.page.evaluate(() => /** @type {any} */ (window).__game.snapshot().season);
      if (got !== want) throw new ProbeError(`the snapshot's season should follow the game's (${want}), got ${got}`);
      ctx.artifact(await sv.screenshot(`season-${["spring", "summer", "autumn", "winter"][want]}`));
    }
    sv.assertNoErrors("in the season shots");
    await sv.close();
    ctx.note("four seasons over the valley: season-spring/summer/autumn/winter.png");

    // ---- the bush edge grows with the plantings (Phase 9): none, I with "Plant the bush edge", II with the fruiting trees
    // (the fixture plays a few seasons, so read the chapter it reached)
    const seen = new Set();
    for (const act of [0, 2, 3]) {
      const b = await ctx.newPage();
      await b.boot(`?seed=7&fresh=1&nomotion=1&act=${act}&detail=full`);
      const bs = await b.state(), up = bs.upgrades ?? [], want = up.includes("bushII") ? 2 : up.includes("bushI") ? 1 : 0;
      const lvl = (await W(b)).bushLevel;
      if (lvl !== want) throw new ProbeError(`with plantings ${JSON.stringify(up.filter((/** @type {string} */ u) => u.startsWith("bush")))} the bush edge should be level ${want}, is ${lvl}`);
      seen.add(lvl);
      if (act === 3) { await b.act({ type: "close" }); await b.page.evaluate(() => /** @type {any} */ (window).__game.debug.camera(40, 2, 22)); await b.settle(); ctx.artifact(await b.screenshot("bush-edge-II")); }
      await b.close();
    }
    if (seen.size < 3) throw new ProbeError(`the fixtures should show all three bush levels, saw ${[...seen]}`);
    ctx.note("bush edge: level 0, 1, 2 with no planting, the bush edge, the fruiting trees");
  },
};

if (isMain(import.meta.url)) runSteps([hotspots]);
