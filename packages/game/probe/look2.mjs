// Look 2 probe: the new look (`?look=2`) through a farm's whole year and life. Six pages at 1280×800, full detail.
//  - the four seasons, day and night, over the home flock and over the whole valley in Pan;
//  - the four pieces of land opened in turn through their improvements, a shot halfway through each reveal and one after.
// Rules checked:
//  - at most 150 draw calls over the flock, in every season, by day and night;
//  - Pan draws at most `PAN_TRIS` triangles in every season;
//  - each piece of land is locked before its improvement is bought and open after it, its reveal played once, in order;
//  - the draw calls don't pile up as land opens;
//  - no console errors anywhere.
// Screenshots: out/look2/<season>[-night].png, <season>-pan.png, land-<area>-{before,during,after}.png; numbers in perf.json.
import fs from "node:fs";
import path from "node:path";
import { isMain, runSteps } from "./lib/harness.mjs";
import { ProbeError } from "./lib/browser.mjs";
import { OUT_DIR } from "./lib/paths.mjs";

const DIR = path.join(OUT_DIR, "look2");
const SEASONS = ["spring", "summer", "autumn", "winter"];
const FLOCK_CALLS = 150, PAN_TRIS = 850_000;
/** area, the improvement that opens it, camera (world x, z, halfW) */
const LANDS = /** @type {const} */ ([
  ["flats", "paddock", [37, 0, 16]],
  ["farbank", "meadow", [-8, -28, 17]],
  ["terraces", "hill", [-4, -43, 17]],
  ["high", "high", [-4, -65, 18]],
]);

/** @param {import("./lib/browser.mjs").GamePage} g */
const W = (g) => g.page.evaluate(() => /** @type {any} */ (window).__game.debug.world());

/** @type {import("./lib/harness.mjs").Step} */
export const look2 = {
  name: "look2",
  async run(ctx) {
    fs.mkdirSync(DIR, { recursive: true });
    /** @type {Record<string, { calls: number; tris: number }>} */
    const perf = {};
    /** @param {import("./lib/browser.mjs").GamePage} g @param {string} name @param {readonly number[]} cam */
    const shot = async (g, name, cam) => {
      await g.page.evaluate((c) => /** @type {any} */ (window).__game.debug.camera(c[0], c[1], c[2]), cam);
      await g.page.waitForTimeout(800);
      await g.settle();
      const w = await W(g), file = path.join(DIR, `${name}.png`);
      await g.page.screenshot({ path: file });
      ctx.artifact(file);
      g.assertNoErrors(`on look 2, ${name}`);
      return (perf[name] = { calls: w.calls, tris: w.triangles });
    };

    // ---- the year, over the flock (day and night) and in Pan
    for (const pan of [false, true]) {
      const g = await ctx.newPage();
      await g.boot(`?seed=7&fresh=1&nomotion=1&act=5&golden=1&detail=full&look=2${pan ? "&move=pan" : ""}`);
      for (const [i, season] of SEASONS.entries()) {
        await g.page.evaluate((k) => { const s = /** @type {any} */ (window).__game.state(); s.season += (k - (s.season % 4) + 4) % 4; }, i);
        await g.act({ type: "close" });
        if (pan) {
          const p = await shot(g, `${season}-pan`, [-6, 0, 30]);
          if (p.tris > PAN_TRIS) throw new ProbeError(`${season}: Pan draws ${p.tris} triangles (budget ${PAN_TRIS})`);
          continue;
        }
        for (const night of [0, 1]) {
          await g.page.evaluate((n) => /** @type {any} */ (window).__game.debug.night(n), night);
          const p = await shot(g, night ? `${season}-night` : season, [-19, 1.5, 11]);
          if (p.calls > FLOCK_CALLS) throw new ProbeError(`${season}${night ? " night" : ""}: ${p.calls} draw calls over the flock (budget ${FLOCK_CALLS})`);
        }
        await g.page.evaluate(() => /** @type {any} */ (window).__game.debug.night(0));
      }
      await g.close();
    }

    // ---- the land: act 2, where all four pieces are locked, opened in turn (the flats are always open from act 4)
    const g = await ctx.newPage();
    await g.boot("?seed=7&fresh=1&act=1&detail=full&look=2&move=pan");
    await g.page.evaluate(() => { /** @type {any} */ (window).__game.state().money = 5000; });
    await g.act({ type: "close" });
    for (const [area, upgrade, cam] of LANDS) {
      let w = await W(g);
      if (w.land[area] === "open") throw new ProbeError(`${area} should be locked before "${upgrade}" is bought: ${JSON.stringify(w.land)}`);
      const before = await shot(g, `land-${area}-before`, cam);
      // the later pieces are on offer from later acts
      if (area !== "flats") await g.page.evaluate(() => { /** @type {any} */ (window).__game.state().act = 5; });
      await g.act({ type: "upgrade", id: upgrade });
      const running = await g.page.waitForFunction((a) => { const r = /** @type {any} */ (window).__game.debug.world().reveal; return r.area === a && r.t > 1.7; }, area, { timeout: 120_000 }).catch(() => null);
      if (!running) throw new ProbeError(`buying "${upgrade}" should play the reveal of ${area}: ${JSON.stringify((await W(g)).reveal)}`);
      const file = path.join(DIR, `land-${area}-during.png`);
      await g.page.screenshot({ path: file });
      ctx.artifact(file);
      await g.page.waitForFunction((a) => /** @type {any} */ (window).__game.debug.world().reveal.done.includes(a), area, { timeout: 240_000 });
      const after = await shot(g, `land-${area}-after`, cam);
      w = await W(g);
      if (w.land[area] !== "open") throw new ProbeError(`${area} should be open after "${upgrade}": ${JSON.stringify(w.land)}`);
      if (after.calls > before.calls + 12) throw new ProbeError(`opening ${area} took the draw calls from ${before.calls} to ${after.calls}`);
    }
    const done = (await W(g)).reveal.done;
    if (done.join() !== LANDS.map((l) => l[0]).join()) throw new ProbeError(`each reveal should play once, in order: ${done.join(", ")}`);
    g.assertNoErrors("on look 2, opening land");
    await g.close();

    fs.writeFileSync(path.join(DIR, "perf.json"), JSON.stringify(perf, null, 2));
    ctx.note(`look 2 (calls/tris): ${Object.entries(perf).map(([k, v]) => `${k} ${v.calls}/${Math.round(v.tris / 1000)}k`).join(", ")}`);
  },
};

if (isMain(import.meta.url)) await runSteps([look2]);
