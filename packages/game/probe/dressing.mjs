// Dressing probe (DESIGN-v3 §15 item 27): six fixed play views of the valley at 1280×800 for the world
// dressing before/after sheet, with draw calls and triangles for each (normal and lite), and the auto-lite rule.
// Views: boot walk view, home paddock with the flock, woolshed area, creek/bush edge, winter, pan overview.
// Detail is pinned through the URL (`detail=full` / `detail=lite`) so software GL never flips a shot to lite.
// Rules checked:
//  - `?detail=lite` (and `?lite=1`) render with no shadows and fewer triangles than full, in every view;
//  - full detail does not draw ambient life in lite; lite has no ambient life;
//  - look 2 is the default, `?look=1` keeps the first look, and the look only changes the drawing: same state, same sheep positions, at most 150 draw calls;
//    so is each other `?wool=`; with `nomotion=1` the breeze and creek stand still, and with motion they run;
//  - auto-lite: with every frame slowed to ~55 ms, `detail=auto` measures ~5 s (median > 40 ms), switches to lite and
//    toasts once;
//    frames of over a second switch it too;
//    the Detail setting stays "Auto"; a reload does not toast again; `detail=full` never switches.
// Screenshots: out/dressing/<view>.png (+ <view>-lite.png), perf in out/dressing/perf.json.
import fs from "node:fs";
import path from "node:path";
import { isMain, runSteps } from "./lib/harness.mjs";
import { ProbeError } from "./lib/browser.mjs";
import { OUT_DIR } from "./lib/paths.mjs";

const DIR = path.join(OUT_DIR, "dressing");

/** name, boot query, camera (world x, z, halfW) or null for the boot view, winter? */
export const VIEWS = /** @type {const} */ ([
  ["1-boot-walk", "?seed=7&fresh=1", null, false],
  ["2-home-flock", "?seed=7&fresh=1&act=3", [-19, 1.5, 11], false],
  ["3-woolshed", "?seed=7&fresh=1&act=3", [5, 4.5, 11], false],
  ["4-creek-bush", "?seed=7&fresh=1&act=3", [24, -9.5, 11], false],
  ["5-winter", "?seed=7&fresh=1&act=3", [-24, 2, 11], true],
  ["6-pan-overview", "?seed=7&fresh=1&act=3&move=pan", [-6, 0, 30], false],
]);

/** Init script: every toast shown goes into window.__toasts (the #toast element is reused and fades). */
const TOAST_LOG = `window.__toasts = []; window.installToastLog = () => {
  new MutationObserver((recs) => {
    const el = document.querySelector("#toast");
    if (el && recs.some((r) => r.type === "childList" && r.target === el)) window.__toasts.push(el.textContent || "");
  }).observe(document, { subtree: true, childList: true });
};`;

/** @param {import("./lib/browser.mjs").GamePage} g */
const W = (g) => g.page.evaluate(() => /** @type {any} */ (window).__game.debug.world());

/** @param {import("./lib/browser.mjs").GamePage} g @param {string} q @param {any} cam @param {boolean} winter */
async function frameView(g, q, cam, winter) {
  await g.boot(q);
  if (winter) {
    await g.page.evaluate(() => { const s = /** @type {any} */ (window).__game.state(); s.season += (3 - (s.season % 4) + 4) % 4; });
    await g.act({ type: "close" });
  }
  if (cam) await g.page.evaluate((c) => /** @type {any} */ (window).__game.debug.camera(c[0], c[1], c[2]), cam);
  await g.page.waitForTimeout(1500);
  return W(g);
}

/** @type {import("./lib/harness.mjs").Step} */
export const dressing = {
  name: "dressing",
  async run(ctx) {
    fs.mkdirSync(DIR, { recursive: true });
    /** @type {Record<string, any>} */
    const perf = {};
    for (const [name, q, cam, winter] of VIEWS) {
      for (const lite of [false, true]) {
        const g = await ctx.newPage();
        // (the pre-dressing build only knows ?lite=1)
        const w = await frameView(g, `${q}&${lite ? (process.env.DRESS_BEFORE === "1" ? "lite=1" : "detail=lite") : "detail=full"}`, cam, winter);
        const file = path.join(DIR, `${name}${lite ? "-lite" : ""}.png`);
        await g.settle();
        await g.page.screenshot({ path: file });
        if (!lite) ctx.artifact(file);
        const breakdown = await g.page.evaluate(() => /** @type {any} */ (window).__game.debug.breakdown?.() ?? null);
        perf[`${name}${lite ? "-lite" : ""}`] = { calls: w.calls, tris: w.triangles, shadows: w.shadows, lite: w.lite, ambient: w.ambient ?? null, breakdown };
        g.assertNoErrors(`on ${name}`);
        await g.close();
      }
      const n = perf[name], l = perf[`${name}-lite`];
      if (l.shadows || !l.lite || !(l.tris < n.tris)) throw new ProbeError(`${name}: lite should have no shadows and fewer triangles than full: ${JSON.stringify({ n, l })}`);
      if (n.lite) throw new ProbeError(`${name}: detail=full must not be lite (a pinned probe view flipped)`);
      if (l.ambient && l.ambient.on) throw new ProbeError(`${name}: lite should drop the ambient life: ${JSON.stringify(l.ambient)}`);
    }
    fs.writeFileSync(path.join(DIR, "perf.json"), JSON.stringify(perf, null, 2));
    const sum = (k) => Object.entries(perf).filter(([n]) => (k === "lite") === n.endsWith("-lite")).map(([n, p]) => `${n.replace(/-lite$/, "")} ${p.calls}/${Math.round(p.tris / 1000)}k`).join(", ");
    ctx.note(`full (calls/tris): ${sum("full")}`);
    ctx.note(`lite (calls/tris): ${sum("lite")}`);
    if (process.env.DRESS_BEFORE === "1") return; // the old build has no auto-lite

    // the look (`?look=1` against the default) changes how the farm is drawn, never the game: the same farm, the same places on screen, within the draw budget
    {
      const seen = [];
      for (const [name, q] of [["look1", "&look=1"], ["look2-morning", "&light=morning"], ["look2-afternoon", ""], ["wool0", "&wool=0"], ["wool2", "&wool=2"], ["wool3", "&wool=3"]]) {
        const g = await ctx.newPage();
        const w = await frameView(g, `?seed=7&fresh=1&nomotion=1&act=3&detail=full${q}`, [-19, 1.5, 11], false);
        const file = path.join(DIR, `${name}.png`);
        await g.settle();
        await g.page.screenshot({ path: file });
        ctx.artifact(file);
        const state = await g.page.evaluate(() => JSON.stringify(/** @type {any} */ (window).__game.state()));
        seen.push({ name, look: w.look, calls: w.calls, tris: w.triangles, state, sheep: JSON.stringify(w.sheepAt), wind: w.wind });
        g.assertNoErrors(`on ${name}`);
        await g.close();
      }
      const [first, am, pm, ...wools] = seen;
      if (first.look !== null || am.look !== "morning" || pm.look !== "afternoon") throw new ProbeError(`look 2 should be the default, with its sun from &light=, and ?look=1 the first look: ${seen.map((s) => `${s.name} ${s.look}`).join(", ")}`);
      for (const s of [am, pm, ...wools]) {
        if (s.state !== first.state) throw new ProbeError(`${s.name}: the look changed the game state`);
        if (s.sheep !== first.sheep) throw new ProbeError(`${s.name}: the look moved the sheep`);
        if (s.calls > 150) throw new ProbeError(`${s.name}: ${s.calls} draw calls in the flock view (budget 150)`);
        if (s.wind !== 0) throw new ProbeError(`${s.name}: the breeze should stand still with motion reduced, its clock reads ${s.wind}`);
      }
      const g = await ctx.newPage();
      const before = (await frameView(g, "?seed=7&fresh=1&act=3&detail=full", [-19, 1.5, 11], false)).wind;
      await g.page.waitForFunction((t) => /** @type {any} */ (window).__game.debug.world().wind > t, before, { timeout: 60000 });
      g.assertNoErrors("on look 2 with motion");
      await g.close();
      ctx.note(`looks (calls/tris): ${seen.map((s) => `${s.name} ${s.calls}/${Math.round(s.tris / 1000)}k`).join(", ")}`);
    }

    // ---- auto-lite: slow every frame past 40 ms; auto switches to lite once and toasts once; full never switches
    for (const [mode, expect] of [["auto", true], ["full", false]]) {
      const g = await ctx.newPage();
      await g.page.addInitScript(TOAST_LOG);
      await g.page.addInitScript(() => {
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => raf((t) => { const end = performance.now() + 55; while (performance.now() < end) { /* a slow machine */ } cb(t); });
        /** @type {any} */ (window).installToastLog();
      });
      await g.boot(`?seed=7&fresh=1&detail=${mode}`);
      await g.page.waitForTimeout(8000);
      // auto decides once it has measured five frames (the window stretches on a slow or busy machine): wait for that
      if (mode === "auto") await g.page.waitForFunction(() => /** @type {any} */ (window).__game.debug.world().autoLite?.done, null, { timeout: 60000, polling: 500 });
      const w = await W(g);
      if (w.detail !== mode) throw new ProbeError(`the world should run with detail=${mode}, runs ${w.detail}`);
      if (mode === "auto" && !(w.autoLite?.done && w.autoLite.samples >= 5)) throw new ProbeError(`auto detail should have measured the first seconds: ${JSON.stringify(w.autoLite)}`);
      const toasts = await g.page.evaluate(() => /** @type {any} */ (window).__toasts ?? []);
      const lighter = toasts.filter((/** @type {string} */ t) => /lighter look/i.test(t)).length;
      if (!!w.lite !== expect) throw new ProbeError(`detail=${mode} with ~55 ms frames should ${expect ? "" : "not "}switch to lite: ${JSON.stringify(w.autoLite)}`);
      if (expect && lighter !== 1) throw new ProbeError(`auto-lite should toast exactly once, toasted ${lighter} times: ${JSON.stringify(toasts)}`);
      if (!expect && lighter) throw new ProbeError(`detail=full should never toast about a lighter look`);
      if (expect) {
        if (w.shadows || w.ambient?.on) throw new ProbeError(`after auto-lite: no shadows, no ambient life: ${JSON.stringify({ shadows: w.shadows, ambient: w.ambient })}`);
        ctx.note(`auto-lite: median frame ${w.autoLite?.median} ms over ${w.autoLite?.samples} frames → lite, one toast`);
        const pref = await g.page.evaluate(() => localStorage.getItem("blue-sheep-detail"));
        if (pref && pref !== "auto") throw new ProbeError(`auto-lite must not change the Detail setting (is ${pref})`);
        await g.act({ type: "open", panel: "settings" });
        const label = await g.page.evaluate(() => document.querySelector('#overlay [data-detail].on')?.getAttribute("data-detail") ?? null);
        if (label !== "auto") throw new ProbeError(`Settings should still show Detail: Auto after the switch, shows ${label}`);
        ctx.artifact(await g.screenshot("dressing-settings-detail"));
        // a reload measures again but does not toast a second time
        await g.boot(`?seed=7&detail=auto`);
        await g.page.waitForTimeout(8000);
        await g.page.waitForFunction(() => { const w = /** @type {any} */ (window).__game.debug.world(); return w.lite || w.autoLite?.done; }, null, { timeout: 60000, polling: 500 });
        const again = await g.page.evaluate(() => (/** @type {any} */ (window).__toasts ?? []).filter((/** @type {string} */ t) => /lighter look/i.test(t)).length);
        const w2 = await W(g);
        if (!w2.lite || again) throw new ProbeError(`after a reload auto-lite should switch again, silently: ${JSON.stringify({ lite: w2.lite, again })}`);
      }
      g.assertNoErrors(`auto-lite ${mode}`);
      await g.close();
    }
    // a machine that takes over a second a frame needs lite most of all: those frames count too
    {
      const g = await ctx.newPage();
      await g.page.addInitScript(() => {
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => raf((t) => { const end = performance.now() + 1100; while (performance.now() < end) { /* a very slow machine */ } cb(t); });
      });
      await g.boot("?seed=7&fresh=1&detail=auto");
      await g.page.waitForFunction(() => /** @type {any} */ (window).__game.debug.world().autoLite?.done, null, { timeout: 120000, polling: 1000 });
      const w = await W(g);
      if (!w.lite || !(w.autoLite.median > 1000)) throw new ProbeError(`frames of over a second should switch auto detail to lite: ${JSON.stringify(w.autoLite)}`);
      ctx.note(`auto-lite on a very slow machine: median frame ${w.autoLite.median} ms over ${w.autoLite.samples} frames → lite`);
      g.assertNoErrors("auto-lite at over a second a frame");
      await g.close();
    }
  },
};

if (isMain(import.meta.url)) runSteps([dressing]);
