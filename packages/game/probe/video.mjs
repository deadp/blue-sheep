// Video probe (CONTRACTS.md §7 step 6): 10 s webm of the idle world with motion on, for temporal bugs
// (flicker, jitter, animation glitches) that screenshots miss. Watch it; the probe only checks errors. Phase 8 adds crowd.webm:
// 40 sheep at chapter index 4 and a pan by signpost from the home paddock to the showground.
import fs from "node:fs";
import path from "node:path";
import { isMain, runSteps } from "./lib/harness.mjs";
import { OUT_DIR } from "./lib/paths.mjs";

const SECONDS = 10;

/** @type {import("./lib/harness.mjs").Step} */
export const video = {
  name: "video",
  async run(ctx) {
    const tmp = path.join(OUT_DIR, "video-tmp");
    const g = await ctx.newPage({ recordVideoDir: tmp });
    let error;
    try {
      await g.boot("?seed=7&fresh=1");
      await g.act({ type: "close" });
      await g.page.waitForTimeout(SECONDS * 1000);
      g.assertNoErrors(`during ${SECONDS} s idle`);
    } catch (e) {
      error = e;
    }
    // The webm is only finalised when the context closes.
    const vid = g.page.video();
    await g.close();
    if (vid) {
      const dest = path.join(OUT_DIR, "idle.webm");
      await vid.saveAs(dest);
      fs.rmSync(tmp, { recursive: true, force: true });
      ctx.artifact(dest);
    }
    if (error) throw error;

    // Phase 8: the valley with a crowd of 40 and a pan from the home paddock to the showground (crowd.webm)
    const tmp2 = path.join(OUT_DIR, "video-tmp2");
    const c = await ctx.newPage({ recordVideoDir: tmp2 });
    let error2;
    try {
      await c.boot("?seed=7&fresh=1&act=4");
      await c.act({ type: "close" });
      const st = await c.state();
      await c.page.evaluate((n) => /** @type {any} */ (window).__game.debug.crowd(n), Math.max(0, 40 - st.flock.length));
      await c.page.locator(".w3d-switch [data-move=pan]").click();
      await c.page.waitForTimeout(3000);
      await c.page.locator('.w3d-signs .sign[data-sign="show"]').click();
      await c.page.waitForTimeout(6000);
      c.assertNoErrors("during the crowd video");
    } catch (e) {
      error2 = e;
    }
    const vid2 = c.page.video();
    await c.close();
    if (vid2) {
      const dest = path.join(OUT_DIR, "crowd.webm");
      await vid2.saveAs(dest);
      fs.rmSync(tmp2, { recursive: true, force: true });
      ctx.artifact(dest);
    }
    if (error2) throw error2;
  },
};

if (isMain(import.meta.url)) runSteps([video]);
