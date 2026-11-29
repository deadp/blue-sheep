// Cloud wool comparison (`?cloudv=0..3`, style e). For each variant (CLOUD_CASES, default "0,1,2,3"): a row of portraits (plain, cloud, Merino
// cloud, Corriedale cloud), the cloud sheep in the home paddock at play zoom, close up and at night, and its sheep card. A second page without
// `nomotion` checks the billow animation really moves the fleece (two frames differ) when motion is on.
// Shots: cloud-row-v<n>.png, cloud-world-v<n>.png, cloud-close-v<n>.png, cloud-night-v<n>.png, cloud-card-v<n>.png, cloud-sheet.png (all rows).
// Run: node probe/run.mjs cloud (not part of `npm run probe`; CLOUD_SHOTS=0 skips the in-world shots).
import fs from "node:fs";
import path from "node:path";
import { isMain, runSteps } from "./lib/harness.mjs";
import { ProbeError } from "./lib/browser.mjs";
import { flock } from "./lib/game.mjs";
import { OUT_DIR } from "./lib/paths.mjs";

const CASES = (process.env.CLOUD_CASES ?? "0,1,2,3").split(",").map((s) => s.trim());
const SHOTS = process.env.CLOUD_SHOTS !== "0";
const LOOKS = [
  ["plain", {}],
  ["cloud", { fantasy: "cloud", crimp: 6 }],
  ["cloud merino", { fantasy: "cloud", breed: "merino", fineness: 18, crimp: 7, id: "look-cloud2" }],
  ["cloud corriedale", { fantasy: "cloud", breed: "corriedale", fineness: 26, crimp: 5, id: "look-cloud3" }],
];

/** @type {import("./lib/harness.mjs").Step} */
export const cloud = {
  name: "cloud",
  async run(ctx) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const rows = [];
    for (const v of CASES) {
      const tag = `v${v}`;
      const g = await ctx.newPage();
      await g.boot(`?seed=7&fresh=1&nomotion=1&act=4&rare=cloud&cloudv=${v}`);
      await g.act({ type: "close" });
      const url = await g.page.evaluate(async (looks) => {
        const G = /** @type {any} */ (window).__game;
        const urls = looks.map(([label, w]) => G.debug.portrait({ id: `look-${label}`, ...w }, 300));
        const imgs = await Promise.all(urls.map((u) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = u; })));
        const c = document.createElement("canvas"); c.width = 300 * imgs.length; c.height = 300;
        const x2 = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
        x2.fillStyle = "#f4efe4"; x2.fillRect(0, 0, c.width, c.height);
        imgs.forEach((im, i) => x2.drawImage(/** @type {CanvasImageSource} */ (im), i * 300, 0, 300, 300));
        return c.toDataURL("image/png");
      }, LOOKS);
      const rowFile = path.join(OUT_DIR, `cloud-row-${tag}.png`);
      fs.writeFileSync(rowFile, Buffer.from(url.split(",")[1], "base64"));
      rows.push([tag, rowFile]);
      ctx.artifact(rowFile);
      if (SHOTS) {
        const st0 = await g.state();
        const sheep = flock(st0).find((s) => s.phenotype.cloud === "cloud");
        if (!sheep) throw new ProbeError("no cloud sheep in the fixture");
        const w = await g.page.evaluate(() => /** @type {any} */ (window).__game.debug.world());
        const at = w.sheepAt[sheep.id];
        for (const [name, half] of [["world", 9], ["close", 3.2]]) {
          await g.page.evaluate(([x, z, h]) => /** @type {any} */ (window).__game.debug.camera(x, z, h), [at.x, at.z, half]);
          await g.page.waitForTimeout(600);
          ctx.artifact(await g.screenshot(`cloud-${name}-${tag}`));
        }
        await g.page.evaluate(() => /** @type {any} */ (window).__game.debug.night(1));
        await g.page.waitForTimeout(600);
        ctx.artifact(await g.screenshot(`cloud-night-${tag}`));
        await g.page.evaluate(() => /** @type {any} */ (window).__game.debug.night(0));
        const s = await g.page.evaluate(() => /** @type {any} */ (window).__game.debug.world());
        ctx.note(`${tag}: frame ${s.calls} calls / ${s.triangles} tris`);
        await g.act({ type: "open", panel: "sheep", id: sheep.id });
        await g.waitPanel("sheep", 40_000);
        await g.page.waitForTimeout(1500);
        ctx.artifact(await g.screenshot(`cloud-card-${tag}`));
      }
      g.assertNoErrors(`cloud ${tag}`);
      await g.close();
    }
    // with motion on, the billow animation moves the fleece between two frames of the same camera
    if (SHOTS && CASES.includes("2")) {
      const g = await ctx.newPage();
      await g.boot("?seed=7&fresh=1&act=4&rare=cloud&cloudv=2");
      await g.act({ type: "close" });
      const sheep = flock(await g.state()).find((s) => s.phenotype.cloud === "cloud");
      if (!sheep) throw new ProbeError("no cloud sheep in the fixture");
      const at = (await g.page.evaluate(() => /** @type {any} */ (window).__game.debug.world())).sheepAt[sheep.id];
      await g.page.evaluate(([x, z]) => /** @type {any} */ (window).__game.debug.camera(x, z, 3.2), [at.x, at.z]);
      await g.page.waitForTimeout(800);
      ctx.artifact(await g.screenshot("cloud-motion-a"));
      await g.page.waitForTimeout(2500);
      ctx.artifact(await g.screenshot("cloud-motion-b"));
      g.assertNoErrors("cloud motion");
      await g.close();
    }
    // all rows on one sheet
    const g = await ctx.newPage();
    await g.boot("?seed=7&fresh=1&nomotion=1");
    const data = rows.map(([t, f]) => [t, fs.readFileSync(/** @type {string} */ (f)).toString("base64")]);
    const sheet = await g.page.evaluate(async (rs) => {
      const imgs = await Promise.all(rs.map(([, b]) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = "data:image/png;base64," + b; })));
      const c = document.createElement("canvas"); c.width = 1200 + 110; c.height = 300 * rs.length;
      const x2 = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
      x2.fillStyle = "#f4efe4"; x2.fillRect(0, 0, c.width, c.height);
      x2.font = "600 22px sans-serif"; x2.fillStyle = "#4a3f3d";
      imgs.forEach((im, i) => { x2.drawImage(/** @type {CanvasImageSource} */ (im), 110, i * 300); x2.fillText(rs[i][0], 8, i * 300 + 150); });
      return c.toDataURL("image/png");
    }, data);
    const f = path.join(OUT_DIR, "cloud-sheet.png");
    fs.writeFileSync(f, Buffer.from(sheet.split(",")[1], "base64"));
    ctx.artifact(f);
    await g.close();
  },
};

if (isMain(import.meta.url)) runSteps([cloud]);
