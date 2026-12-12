// Panels probe (CONTRACTS.md §7 step 5): deep-link every panel from CONTRACTS.md §5 and screenshot it.
import { isMain, runSteps } from "./lib/harness.mjs";
import { ProbeError } from "./lib/browser.mjs";

/**
 * Panel name (the value of ?panel= and of body[data-panel]) and the chapter (core index 0-5) to fast-forward to so the
 * panel has content (?act=N). Keep in sync with CONTRACTS.md §5.
 * `shot` + `scrollTo` (a CSS selector) take an extra screenshot of a lower part of the panel.
 * `noUi` keeps an entry out of ui.mjs's layout sweep (the same panel is already swept; keeps that step short).
 * `rare` adds `&rare=<wool>` (the fixture's rare sheep, see rare.mjs); `golden` adds `&golden=1` (a full rainbow and a Signature knit, see show.mjs).
 * `bird` adds `&bird=<id>` (that native bird on the farm, Phase 9).
 * @type {{ name: string, act?: number, rare?: string, golden?: boolean, bird?: string, shot?: string, scrollTo?: string, click?: string, noUi?: boolean }[]}
 */
export const PANELS = [
  { name: "title" },
  { name: "flock", act: 2 },
  { name: "help" },
  { name: "sheep" },
  { name: "forecast" },
  { name: "forecast", act: 3, shot: "forecast-colour", noUi: true },
  { name: "sheep", act: 3, shot: "sheep-colour", noUi: true },
  { name: "board" },
  { name: "market" },
  { name: "market", act: 3, shot: "market-upgrades", scrollTo: "#overlay .mcard.upgrade" },
  { name: "market", act: 3, shot: "market-improvements", scrollTo: '#overlay [data-upgrade-card="paddock"]' },
  { name: "animal" },
  { name: "board", act: 3, bird: "tui", shot: "bird-card", click: '#overlay .my-birds [data-sheep-id="tui"]', noUi: true },
  { name: "woolshed", act: 3 },
  { name: "woolshed", act: 3, shot: "woolshed-items", click: "#overlay [data-tab=\"items\"]" },
  { name: "woolshed", act: 3, shot: "woolshed-store", click: "#overlay [data-tab=\"store\"]" },
  { name: "settings" },
  { name: "report" },
  { name: "orders", act: 1 },
  { name: "vet", act: 1 },
  { name: "codex", act: 1 },
  { name: "codex", act: 4, rare: "steel", shot: "codex-rare", noUi: true, click: '#overlay [data-tab="rare"]' },
  { name: "vet", act: 4, rare: "steel", shot: "vet-screen", scrollTo: '#overlay [data-test-row="rare"]' },
  { name: "show", act: 3 },
  { name: "show", act: 5, rare: "steel", golden: true, shot: "show-golden", scrollTo: "#overlay [data-golden]", noUi: true },
  { name: "tree", act: 4 },
  { name: "ending", act: 5 },
];

/** @type {import("./lib/harness.mjs").Step} */
export const panels = {
  name: "panels",
  async run(ctx) {
    /** @type {string[]} */
    const failures = [];
    for (const p of PANELS) {
      const g = await ctx.newPage();
      const query = `?seed=7&fresh=1&nomotion=1${p.act !== undefined ? `&act=${p.act}` : ""}${p.rare ? `&rare=${p.rare}` : ""}${p.golden ? "&golden=1" : ""}${p.bird ? `&bird=${p.bird}` : ""}&panel=${p.name}`;
      try {
        await g.boot(query);
        await g.waitPanel(p.name);
        await g.page.waitForTimeout(150); // let panel images (portraits) decode
        if (p.scrollTo) {
          const sel = p.scrollTo;
          const found = await g.page.evaluate((q) => { const el = document.querySelector(q); el?.scrollIntoView({ block: "start" }); return !!el; }, sel);
          if (!found) throw new ProbeError(`${sel} not found`);
          await g.page.waitForTimeout(100);
        }
        if (p.click) { await g.page.click(p.click); await g.page.waitForTimeout(150); }
        if (p.name === "forecast") await assertSwatches(g, query);
        await assertActionsInView(g, query);
        ctx.artifact(await g.screenshot(`panel-${p.shot ?? p.name}`));
        g.assertNoErrors(`on ${query}`);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/controller not ready/.test(msg)) throw e;
        failures.push(`${p.shot ?? p.name}: ${msg.split("\n")[0]}`);
        ctx.artifact(await g.screenshot(`panel-${p.shot ?? p.name}-FAILED`).catch(() => ""));
      } finally {
        await g.close();
      }
    }
    // Rule: the mate list flags close kin before a mating is chosen: a ewe's grown son is listed as "her son" with a warning.
    {
      const g = await ctx.newPage();
      await g.boot("?seed=7&fresh=1&nomotion=1&act=1");
      const ewe = await g.page.evaluate(() => {
        const s = /** @type {any} */ (window).__game.state();
        const sh = Object.values(s.sheep);
        const e = sh.find((/** @type {any} */ x) => s.flock.includes(x.id) && x.sex === "ewe"), r = sh.find((/** @type {any} */ x) => s.flock.includes(x.id) && x.sex === "ram");
        const son = JSON.parse(JSON.stringify(r));
        Object.assign(son, { id: "s900", name: "Sonny", dam: e.id, sire: null, born: s.season - 8 });
        s.sheep[son.id] = son; s.flock.push(son.id);
        return e.id;
      });
      await g.act({ type: "open", panel: "forecast", id: ewe });
      await g.waitPanel("forecast");
      const kin = await g.page.evaluate(() => document.querySelector('#overlay [data-kin="s900"]')?.textContent?.trim() ?? null);
      if (!kin || !/her son/.test(kin)) failures.push(`forecast-kin: the mate list should flag her son as close kin, got ${JSON.stringify(kin)}`);
      else ctx.note(`mate list kin line: "${kin}"`);
      ctx.artifact(await g.screenshot("panel-forecast-kin"));
      await g.close();
    }
    // Rule: the flock list, by real clicks: the HUD's button beside the sheep counter opens it with one row per flock sheep,
    // and a row opens that sheep's card.
    {
      const g = await ctx.newPage();
      await g.boot("?seed=7&fresh=1&nomotion=1&act=2");
      await g.page.click('[data-hud-piece="flock-list"]');
      await g.waitPanel("flock");
      const ids = await g.page.evaluate(() => [...document.querySelectorAll("#overlay [data-flock-row]")].map((r) => r.getAttribute("data-flock-row")));
      const flock = (await g.state()).flock;
      if (ids.length !== flock.length || flock.some((/** @type {string} */ id) => !ids.includes(id))) failures.push(`flock: the list should have one row per flock sheep (${ids.length} rows, ${flock.length} sheep)`);
      ctx.artifact(await g.screenshot("panel-flock-list"));
      const pick = ids[ids.length - 1];
      await g.page.click(`#overlay [data-flock-row="${pick}"] [data-sheep]`);
      await g.waitPanel("sheep");
      const shown = await g.page.evaluate(() => document.querySelector("#overlay [data-live-portrait-slot]")?.getAttribute("data-live-portrait-slot"));
      if (shown !== pick) failures.push(`flock: clicking ${pick}'s row should open its card, opened ${shown}`);
      else ctx.note(`flock list: ${ids.length} rows by a click on the HUD button; a row opened its sheep's card`);
      g.assertNoErrors("in the flock list");
      await g.close();
    }
    // Rule: before the calendar opens the workbench, the woolshed says when it opens, and has no button that reopens itself.
    {
      const g = await ctx.newPage();
      await g.boot("?seed=7&fresh=1&nomotion=1&act=2");
      await g.page.evaluate(() => { const s = /** @type {any} */ (window).__game.state(); s.unlocks = s.unlocks.filter((/** @type {string} */ u) => u !== "craft"); });
      await g.act({ type: "open", panel: "woolshed" });
      await g.waitPanel("woolshed");
      const seen = await g.page.evaluate(() => ({
        bench: document.querySelector("#overlay [data-bench-opens]")?.textContent?.trim() ?? null,
        self: !!document.querySelector('#overlay [data-open="woolshed"]'),
      }));
      if (!seen.bench || !/The workbench opens in Year \d+, (Spring|Summer|Autumn|Winter)/.test(seen.bench)) failures.push(`woolshed-precraft: the woolshed should say when the workbench opens, got ${JSON.stringify(seen.bench)}`);
      else ctx.note(`woolshed before the workbench: "${seen.bench}"`);
      if (seen.self) failures.push("woolshed-precraft: the woolshed should not have a button that opens the woolshed");
      ctx.artifact(await g.screenshot("panel-woolshed-precraft"));
      g.assertNoErrors("in the woolshed before the workbench");
      await g.close();
    }
    // Rule (DESIGN-v3 §10.1): chapter 2 done before the workbench opens: the board says the next chapter waits for it, and when.
    {
      const g = await ctx.newPage();
      await g.boot("?seed=7&fresh=1&nomotion=1&act=1");
      await g.page.evaluate(() => {
        const s = /** @type {any} */ (window).__game.state();
        s.unlocks = s.unlocks.filter((/** @type {string} */ u) => u !== "craft");
        s.stats.shearingsSold = 3;
      });
      await g.act({ type: "open", panel: "board" });
      await g.waitPanel("board");
      const wait = await g.page.evaluate(() => document.querySelector("#overlay [data-chapter-wait]")?.textContent?.trim() ?? null);
      const st = await g.state();
      if (st.act !== 1) failures.push(`chapter-wait: expected chapter index 1, got ${st.act}`);
      else if (!wait || !/The next chapter begins when the woolshed's workbench opens, in Year \d+, (Spring|Summer|Autumn|Winter)/.test(wait)) failures.push(`chapter-wait: the board should say the next chapter waits for the workbench, got ${JSON.stringify(wait)}`);
      else ctx.note(`board while chapter 2 waits: "${wait}"`);
      ctx.artifact(await g.screenshot("panel-board-chapter-wait"));
      g.assertNoErrors("on the board while chapter 2 waits");
      await g.close();
    }
    if (failures.length) throw new ProbeError(`${failures.length}/${PANELS.length} panels failed:\n    ${failures.join("\n    ")}`);
  },
};

/**
 * A card's actions (`.card-acts`, `.card-tools`; the sheep card pins them in a sticky foot) are on screen and clickable however tall the card is: each button's
 * centre is inside the viewport and hit-tests to that button (a tall card used to push "Find a mate" below the screen).
 * @param {import("./lib/browser.mjs").GamePage} g @param {string} where
 */
export async function assertActionsInView(g, where) {
  const bad = await g.page.evaluate(() => {
    const out = [];
    for (const b of document.querySelectorAll("#overlay .card-acts button, #overlay .card-tools button")) {
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (y < 0 || y > innerHeight || !hit || !(hit === b || b.contains(hit))) out.push(`${(/** @type {HTMLElement} */ (b).innerText || "").trim()} @${Math.round(y)}`);
    }
    return out;
  });
  if (bad.length) throw new ProbeError(`card actions should be on screen and clickable ${where}: ${bad.join(", ")}`);
}

/**
 * Rule (DESIGN-v3 §2.3): the forecast shows exactly ten lamb swatches, each tinted with a valid wool hex, and
 * they are the forecast's own classes: the ten are the core's largest-remainder litter of the pair's colour
 * classes (compared by class key and count), so the picture matches the numbers behind it.
 * @param {import("./lib/browser.mjs").GamePage} g @param {string} where
 */
export async function assertSwatches(g, where) {
  const bad = await g.page.evaluate(() => {
    const tiles = [...document.querySelectorAll("#overlay .forecast .litter .lamb-tile")].map((t) => /** @type {HTMLElement} */ (t).dataset);
    const out = [];
    if (tiles.length !== 10) out.push(`${tiles.length} swatches, not 10`);
    const badHex = tiles.filter((d) => !/^#[0-9A-F]{6}$/i.test(d.wool ?? ""));
    if (badHex.length) out.push(`${badHex.length} swatch(es) without a valid hex`);
    const plan = document.querySelector("#overlay [data-plan]")?.getAttribute("data-plan") ?? "";
    const [ewe, ram] = plan.split(":");
    if (ewe && ram) {
      const f = /** @type {any} */ (window).__game.forecast.cross(ewe, ram);
      const all = [...f.swatches].filter((w) => w.p > 0);
      // long shots (under 8%) are not among the ten; the rest share the ten by largest remainder, as core litterOf
      const sw = all.some((w) => w.p >= 0.08) ? all.filter((w) => w.p >= 0.08) : all;
      const swTot = sw.reduce((a, w) => a + w.p, 0) || 1;
      const counts = sw.map((w) => { const x = (w.p / swTot) * 10; return { w, n: Math.floor(x + 1e-9), frac: x - Math.floor(x + 1e-9) }; });
      let left = 10 - counts.reduce((a, b) => a + b.n, 0);
      for (const e of [...counts].sort((a, b) => b.frac - a.frac || b.w.p - a.w.p)) { if (left <= 0) break; e.n++; left--; }
      const want = counts.filter((c) => c.n > 0).map((c) => `${c.w.key}×${c.n}`).sort().join(",");
      const got = new Map();
      for (const d of tiles) got.set(d.key, (got.get(d.key) ?? 0) + 1);
      const have = [...got].map(([k, n]) => `${k}×${n}`).sort().join(",");
      if (want !== have) out.push(`swatches ${have} don't match the forecast's litter ${want}`);
      const sum = all.reduce((a, w) => a + w.p, 0);
      if (Math.abs(sum - 1) > 1e-4) out.push(`class chances sum to ${sum}`);
    }
    return out.join("; ");
  });
  if (bad) throw new ProbeError(`${where}: ${bad}`);
}

if (isMain(import.meta.url)) runSteps([panels]);
