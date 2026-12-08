// Lambing ceremony probe (steps 1-2 of the ceremony: arrival, swatch stamps, forecast marks, first-of-kind tier, Skip, Short lambing, chimes).
// Rules asserted, all from the game's rules (no pixel checks; the screenshots are for a human):
//  1. An ordinary lambing (a planned mating made by real clicks, then the HUD's Next season): every lamb born in the report has one stamped swatch
//     in its own wool and exactly one forecast mark, "hit" or "miss". The mark follows the rule "a lamb is a hit when its wool class is one of the ten the
//     player saw, each of the ten used once": a hit lamb's wool key is among the swatches of the forecast the player saw (`forecast.cross` taken before
//     planning) and among the ten tiles the report quotes; a miss is not. The tiles ringed as hits number the hits. Two more lambings are checked the same way.
//  2. A first of its kind: a steel lamb born while the farm has not yet seen steel (the carrier pair of `?act=4&rare=steel`, with `rareSeen.steel` cleared in
//     the page, "this farm has not met steel") wears the first tier (card and stamp) and its card has the glow; an ordinary lamb in the same report does not;
//     exactly one lamb per unseen rare wool is "first"; once steel has been seen, a later steel lamb is a rare lamb but not "first".
//  3. Skip and Short lambing (motion on): Skip stops every running animation of the report at once, hides itself, leaves every card and stamp in place, silences the
//     chimes still waiting, and is a one-off (nothing is remembered). Turning Short lambing on writes `localStorage["blue-sheep-short-lambing"]`, which survives a reload
//     (the next report opens already short: no Skip, rows quick, ordinary lambs silent) while the save gains no field.
//  4. Chimes: before the first tap on the page no chime is sounded (asked for, none played), whatever the lambs; muting from the report plays none in the next lambing.
// Shots: ceremony-ordinary, ceremony-first, ceremony-short.
import { ProbeError } from "./lib/browser.mjs";
import { isMain, runSteps } from "./lib/harness.mjs";
import { adultEwes, adultRams, flock } from "./lib/game.mjs";

const SHORT_KEY = "blue-sheep-short-lambing";
const SAVE_KEY = "blue-sheep-save-v4";

/** @param {boolean} ok @param {string} msg */
function need(ok, msg) { if (!ok) throw new ProbeError(msg); }

/** @param {any} g @param {string} sel @param {string} what */
async function click(g, sel, what) {
  const el = g.page.locator(sel).first();
  if (!(await el.count())) throw new ProbeError(`${what}: nothing matches ${sel}`);
  await el.scrollIntoViewIfNeeded();
  await el.click();
}

/** @param {any} g @param {string} sel */
async function scrollTo(g, sel) {
  await g.page.evaluate((q) => document.querySelector(q)?.scrollIntoView({ block: "center" }), sel);
  await g.page.waitForTimeout(150);
}

/** The ewe -> ram plans and, for each, the colour classes of the forecast the player sees now (`forecast.cross`). @param {any} g */
const forecastsNow = (g) => g.page.evaluate(() => {
  const w = /** @type {any} */ (window).__game;
  /** @type {Record<string, string[]>} */
  const out = {};
  for (const [ewe, ram] of Object.entries(w.state().plans ?? {})) out[ewe] = w.forecast.cross(ewe, ram).swatches.map((/** @type {any} */ s) => s.key);
  return out;
});

/** Plan any valid mating through the action hook, selling a lamb when the farm is full (as a player would). @param {any} g @param {string[]} [only] ewe ids to try first */
async function planAny(g, only = []) {
  let lastErr = "no adult ewe and ram";
  for (let attempt = 0; attempt < 4; attempt++) {
    const st = await g.state();
    const ewes = [...adultEwes(st)].sort((a, b) => Number(only.includes(b.id)) - Number(only.includes(a.id)));
    const rams = adultRams(st);
    for (const e of ewes) for (const r of rams) {
      const p = await g.act({ type: "plan", ewe: e.id, ram: r.id });
      if (p.ok) return { ewe: e.id, ram: r.id };
      lastErr = p.error;
    }
    if (!/room/i.test(lastErr)) break;
    const parents = new Set([...ewes, ...rams].map((s) => s.id));
    const spare = flock(st).filter((s) => !parents.has(s.id)).sort((a, b) => b.born - a.born)[0];
    if (!spare) break;
    await g.act({ type: "sell", id: spare.id });
  }
  throw new ProbeError(`could not plan a mating: ${lastErr}`);
}

/** Close the report by its button, as a player would, and wait until no panel is open. @param {any} g */
async function closeReport(g) {
  await click(g, "#overlay .row [data-close].primary", "back to the farm");
  await g.page.waitForFunction(() => document.body.dataset.panel === "", null, { timeout: 5_000 });
}

/** Wait until every chime the report scheduled has either played or been dropped. @param {any} g */
async function chimesDone(g) {
  await g.page.waitForFunction(() => /** @type {any} */ (window).__game.debug.chimes().pending === 0, null, { timeout: 10_000 });
}

const chimes = (/** @type {any} */ g) => g.page.evaluate(() => /** @type {any} */ (window).__game.debug.chimes());

/** What the open report shows for each mating row. @param {any} g */
const readRows = (g) => g.page.evaluate(() => [...document.querySelectorAll("#overlay .reveal")].map((r) => {
  const q = (/** @type {Element} */ e, /** @type {string} */ s) => [...e.querySelectorAll(s)];
  return {
    quick: r.classList.contains("quick"),
    tiles: q(r, ".r-fore .lamb-tile").map((t) => ({ key: /** @type {HTMLElement} */ (t).dataset.key ?? "", hit: t.classList.contains("hit") })),
    born: q(r, ".r-born .born").map((b) => ({
      id: /** @type {HTMLElement} */ (b).dataset.sheep ?? "", key: /** @type {HTMLElement} */ (b).dataset.key ?? "", wool: (/** @type {HTMLElement} */ (b).dataset.wool ?? "").toLowerCase(),
      first: b.classList.contains("first"), rare: b.classList.contains("rare"), blue: b.classList.contains("blue"), rareWool: /** @type {HTMLElement} */ (b).dataset.rareWool ?? "",
      shadow: getComputedStyle(b.querySelector(".f-front") ?? b).boxShadow,
    })),
    stamps: q(r, ".r-stamps .stamp-cell").map((c) => ({
      id: /** @type {HTMLElement} */ (c).dataset.sheep ?? "", first: c.classList.contains("first"),
      swatches: c.querySelectorAll(".lamb-stamp").length,
      wool: (/** @type {HTMLElement} */ (c.querySelector(".lamb-stamp") ?? c).style.getPropertyValue("--wool") ?? "").trim().toLowerCase(),
      marks: q(c, ".fc-mark").map((m) => ({ kind: m.classList.contains("hit") ? "hit" : m.classList.contains("miss") ? "miss" : "?", text: (m.textContent ?? "").replace(/\s+/g, " ").trim() })),
    })),
  };
}));

/**
 * The rules of rows 1: for every mating row, stamps and marks match the lambs, and each mark is what the forecast the player saw says.
 * @param {any} rows readRows() @param {any} st state() after the sleep @param {Record<string, string[]>} seen forecast classes by ewe, taken before sleeping
 * @returns {{ lambs: number, hits: number, misses: number }}
 */
function checkRows(rows, st, seen) {
  let lambs = 0, hits = 0, misses = 0;
  for (const row of rows) {
    if (!row.born.length) continue; // an ill ewe: "too poorly to lamb", nothing to stamp
    need(row.stamps.length === row.born.length, `each lamb should have a stamp: ${row.born.length} cards, ${row.stamps.length} stamps`);
    const free = row.tiles.map((/** @type {any} */ t) => t.key);
    let ringed = 0;
    row.born.forEach((/** @type {any} */ b, /** @type {number} */ k) => {
      const lamb = st.sheep[b.id];
      need(!!lamb && lamb.born === st.season, `${b.id} on the report should be a lamb born this season (${st.season})`);
      const sv = row.stamps[k];
      need(sv.id === b.id, `stamp ${k} should belong to ${b.id}, not ${sv.id}`);
      need(sv.swatches === 1, `${lamb.name}: exactly one stamped swatch, found ${sv.swatches}`);
      need(sv.wool === b.wool && /^#[0-9a-f]{6}$/.test(sv.wool), `${lamb.name}: the stamp should be in the lamb's wool (${b.wool}), got "${sv.wool}"`);
      need(sv.marks.length === 1 && sv.marks[0].kind !== "?", `${lamb.name}: exactly one forecast mark (hit or miss), got ${JSON.stringify(sv.marks)}`);
      // the rule the report uses: a lamb is a hit when its colour class is still unused among the ten the player saw
      const at = free.indexOf(b.key);
      const hit = at >= 0;
      if (hit) free.splice(at, 1);
      need(sv.marks[0].kind === (hit ? "hit" : "miss"), `${lamb.name} (${b.key}): the mark is ${sv.marks[0].kind}, but ${hit ? "its class is" : "no unused tile is"} among the ten shown (${row.tiles.map((/** @type {any} */ t) => t.key).join(", ")})`);
      // a hit's class is one of the forecast's classes (the ten are drawn from them)
      const seenKeys = seen[lamb.dam];
      need(!!seenKeys, `no forecast was captured for ${lamb.dam}`);
      if (hit) need(seenKeys.includes(b.key), `${lamb.name}: a hit's class ${b.key} must be among the forecast the player saw (${seenKeys.join(", ")})`);
      if (hit) { hits += 1; ringed += 1; }
      else misses += 1;
      lambs += 1;
    });
    const rowSeen = seen[st.sheep[row.born[0].id].dam] ?? [];
    for (const t of row.tiles) need(rowSeen.includes(t.key), `the report quotes a class (${t.key}) the player's forecast did not show`);
    need(row.tiles.filter((/** @type {any} */ t) => t.hit).length === ringed, `the ten should ring one tile per hit (${ringed}), ringed ${row.tiles.filter((/** @type {any} */ t) => t.hit).length}`);
    for (const sv of row.stamps) need(!/\d|%/.test(sv.marks[0].text) || st.unlocks.includes("numbers"), `the mark "${sv.marks[0].text}" should have no numbers before they are unlocked`);
  }
  return { lambs, hits, misses };
}

// ---------------------------------------------------------------------------------------------------------------------------------
/** @param {any} ctx */
async function ordinary(ctx) {
  const g = await ctx.newPage();
  try {
    await g.boot("?seed=7&fresh=1&nomotion=1");
    let st = await g.state();
    const ewe = adultEwes(st)[0], ram = adultRams(st)[0];
    need(!!ewe && !!ram, "seed 7 starts with an adult ewe and an adult ram");
    // plan by clicks: open the ewe's forecast, pick the ram, press "Plan this mating"
    await g.act({ type: "open", panel: "forecast", id: ewe.id });
    await g.waitPanel("forecast", 40_000);
    const cand = g.page.locator(`#overlay .cand[data-mate="${ram.id}"]`);
    if (await cand.count()) { await cand.first().click(); await g.page.waitForTimeout(150); }
    await click(g, `#overlay [data-plan="${ewe.id}:${ram.id}"]`, "plan this mating");
    await g.page.waitForTimeout(150);
    st = await g.state();
    need(st.plans?.[ewe.id] === ram.id, `after the click, plans[${ewe.id}] should be ${ram.id}, got ${st.plans?.[ewe.id]}`);
    let seen = await forecastsNow(g);
    await g.act({ type: "close" });

    let totals = { lambs: 0, hits: 0, misses: 0 };
    for (let n = 0; n < 3; n++) {
      const before = (await g.state()).season;
      await click(g, "#hud [data-sleep]", "next season");
      await g.waitPanel("report", 60_000);
      await g.page.waitForTimeout(200);
      st = await g.state();
      need(st.season === before + 1, `the season should advance (${before} -> ${st.season})`);
      const rows = await readRows(g);
      need(rows.length >= 1, "the report should have a mating row");
      const r = checkRows(rows, st, seen);
      if (n === 0) {
        need(r.lambs >= 1, "a valid planned mating yields at least one lamb, with its stamp and mark");
        await scrollTo(g, "#overlay .reveal");
        ctx.artifact(await g.screenshot("ceremony-ordinary"));
      }
      totals = { lambs: totals.lambs + r.lambs, hits: totals.hits + r.hits, misses: totals.misses + r.misses };
      if (n < 2) {
        await closeReport(g);
        await planAny(g);
        seen = await forecastsNow(g);
      }
    }
    ctx.note(`ordinary: ${totals.lambs} lambs over 3 lambings, each with one stamp and one mark (${totals.hits} as forecast, ${totals.misses} not on the forecast)`);
    g.assertNoErrors("in the ordinary lambing");
  } finally { await g.close(); }
}

// ---------------------------------------------------------------------------------------------------------------------------------
/** @param {any} ctx */
async function firstKind(ctx) {
  const g = await ctx.newPage();
  try {
    await g.boot("?seed=7&fresh=1&nomotion=1&act=4&rare=steel");
    let st = await g.state();
    const steel = flock(st).find((s) => s.phenotype.steel === "steel");
    need(!!steel, "the ?rare=steel fixture should put a steel sheep in the flock");
    const dam = st.sheep[steel.dam], sire = st.sheep[steel.sire];
    need(!!dam && !!sire, "the steel sheep should have its carrier parents on record");

    /** Make the matings (the carrier pair, and the steel ewe with the carrier ram) and sleep. @param {boolean} unseen clear "steel seen" first */
    const lambing = async (unseen) => {
      st = await g.state();
      for (const ewe of [dam.id, steel.id]) {
        let p = await g.act({ type: "plan", ewe, ram: sire.id });
        for (let k = 0; k < 3 && !p.ok && /room/i.test(p.error); k++) {
          const s2 = await g.state();
          const spare = s2.flock.find((/** @type {string} */ id) => id !== dam.id && id !== sire.id && id !== steel.id && s2.sheep[id].phenotype.steel !== "steel" && s2.sheep[id].dam !== dam.id && s2.sheep[id].dam !== steel.id);
          if (!spare) break;
          await g.act({ type: "sell", id: spare });
          p = await g.act({ type: "plan", ewe, ram: sire.id });
        }
      }
      // one more mating, with a different ram where there is one, so the report is likely to hold an ordinary lamb too
      const s3 = await g.state();
      const others = adultEwes(s3).filter((e) => e.id !== dam.id && e.id !== steel.id);
      for (const e of others) { const p = await g.act({ type: "plan", ewe: e.id, ram: (adultRams(s3).find((r) => r.id !== sire.id) ?? sire).id }); if (p.ok) break; }
      // "This farm has not met steel": a fixture tweak of the live state, so the next steel lamb is the first of its kind.
      if (unseen) await g.page.evaluate(() => { const s = /** @type {any} */ (window).__game.state(); if (s.rareSeen) delete s.rareSeen.steel; });
      await g.act({ type: "sleep" });
      await g.waitPanel("report", 60_000);
      await g.page.waitForTimeout(200);
      st = await g.state();
      return readRows(g);
    };

    let shown = null;
    /** @type {string[]} */
    const tried = [];
    for (let i = 0; i < 14 && !shown; i++) {
      const rows = await lambing(true);
      const born = rows.flatMap((r) => r.born);
      const firsts = born.filter((b) => b.first), plain = born.filter((b) => !b.first);
      tried.push(`${st.season}: ${born.length} lambs, ${firsts.length} first`);
      if (firsts.some((b) => b.rareWool === "steel") && plain.length) { shown = { rows, born, firsts, plain }; break; }
      await g.act({ type: "close" });
    }
    need(!!shown, `a steel lamb with an ordinary lamb beside it should be born within 14 seasons (${tried.join("; ")})`);
    const { rows, born, firsts, plain } = shown;
    // the first tier is only for the first of a kind: a rare wool or the first true blue
    for (const b of firsts) need(b.rare || b.blue, `${b.id} is first-tier but is neither rare nor true blue`);
    const rareFirst = firsts.filter((b) => b.rare);
    const rareWools = new Set(born.filter((b) => b.rare).map((b) => b.rareWool));
    need(rareFirst.length === rareWools.size, `exactly one lamb per unseen rare wool is the first (${rareWools.size} wools: ${[...rareWools]}), found ${rareFirst.length} first-tier rare lambs`);
    need(rareFirst.some((b) => b.rareWool === "steel"), "the steel lamb should be first-tier: the farm had not seen steel");
    need(st.rareSeen?.steel === st.season, `steel should now be seen from this season (${st.season}), rareSeen.steel = ${st.rareSeen?.steel}`);
    for (const b of plain) need(!b.first, `ordinary lamb ${b.id} must not be first-tier`);
    // each lamb's stamp wears the same tier as its card
    for (const row of rows) for (const b of row.born) need(row.stamps.find((/** @type {any} */ s) => s.id === b.id)?.first === b.first, `the stamp of ${b.id} should wear the same tier as its card`);
    // the tier is something you can see: the glow ring, which the surprise and blue rings must not hide
    for (const b of firsts) need(/22px/.test(b.shadow), `a first-tier card should glow (box-shadow with a 22px halo), got "${b.shadow}"`);
    for (const b of plain) need(!/22px/.test(b.shadow), `an ordinary card should not glow, got "${b.shadow}"`);
    // stamps and marks hold for these lambs too
    for (const row of rows) for (const sv of row.stamps) need(sv.swatches === 1 && sv.marks.length === 1, `${sv.id}: one stamp and one mark`);
    await scrollTo(g, "#overlay .born.first");
    ctx.artifact(await g.screenshot("ceremony-first"));
    ctx.note(`first kind: ${firsts.length} first-tier of ${born.length} lambs (${firsts.map((b) => b.rareWool || (b.blue ? "true blue" : "?")).join(", ")}); ordinary ones neither tiered nor glowing`);

    // Once steel is seen, a later steel lamb is still a rare lamb, but no longer a first (no clearing of rareSeen now).
    let later = null;
    for (let i = 0; i < 10 && !later; i++) {
      await g.act({ type: "close" });
      const rs = await lambing(false);
      const cards = rs.flatMap((r) => r.born);
      const steelLamb = cards.filter((b) => b.rareWool === "steel");
      if (steelLamb.length) later = steelLamb;
    }
    if (later) {
      need(later.every((b) => b.rare && !b.first), `a steel lamb after steel was seen should be rare but not first-tier, got ${JSON.stringify(later.map((b) => ({ rare: b.rare, first: b.first })))}`);
      ctx.note("a later steel lamb is a rare card but not first-tier");
    } else {
      ctx.note("no second steel lamb in 10 seasons (the not-first rule is covered by the unit test, not by this run)");
    }
    g.assertNoErrors("in the first-of-kind lambing");
  } finally { await g.close(); }
}

// ---------------------------------------------------------------------------------------------------------------------------------
/** @param {any} ctx */
async function skipAndShort(ctx) {
  const g = await ctx.newPage();
  try {
    // motion on, so the cards really are mid-animation when Skip is pressed
    await g.boot("?seed=7&fresh=1");
    await planAny(g);
    await g.act({ type: "sleep" });
    await g.waitPanel("report", 60_000);
    const live = () => g.page.evaluate(() => {
      const rows = [...document.querySelectorAll("#overlay .reveal")];
      return {
        anims: rows.reduce((n, r) => n + r.getAnimations({ subtree: true }).length, 0),
        rows: rows.length, quick: rows.filter((r) => r.classList.contains("quick")).length,
        born: document.querySelectorAll("#overlay .reveal .born").length,
        stamps: document.querySelectorAll("#overlay .reveal .lamb-stamp").length,
        skipShown: !!document.querySelector("#overlay [data-toggle=lamb-skip]:not([hidden])"),
        shortOn: document.querySelector("#overlay [data-toggle=lamb-short]")?.getAttribute("aria-pressed") === "true",
      };
    });
    const before = await live();
    need(before.rows >= 1 && before.born >= 1, "the report should have a mating row with a lamb");
    need(!before.shortOn && before.quick === 0, "a first-time report plays the whole ceremony (Short lambing off)");
    need(before.skipShown, "a ceremony in progress offers Skip");
    need(before.anims > 0, `the ceremony should be mid-animation when Skip is pressed (found ${before.anims} running animations; the machine may be too slow, the cards and stamps settle in about 2 s)`);
    const chimeBefore = await chimes(g);
    await click(g, "#overlay [data-toggle=lamb-skip]", "Skip");
    await g.page.waitForTimeout(100);
    const after = await live();
    need(after.anims === 0, `Skip should stop every animation of the report, ${after.anims} still running`);
    need(after.quick === after.rows, `Skip should mark every mating row quick (${after.quick} of ${after.rows})`);
    need(!after.skipShown, "Skip hides itself once pressed");
    need(after.born === before.born && after.stamps === before.stamps, `every lamb card and stamp stays (${before.born} cards, ${before.stamps} stamps -> ${after.born}, ${after.stamps})`);
    const c1 = await chimes(g);
    need(c1.pending === 0, `Skip silences the chimes still waiting (${chimeBefore.pending} -> ${c1.pending})`);
    await g.page.waitForTimeout(2_500);
    const c2 = await chimes(g);
    need(c2.asked === c1.asked, `no chime should be asked for after Skip (${c1.asked} -> ${c2.asked})`);
    need((await g.page.evaluate((k) => localStorage.getItem(k), SHORT_KEY)) !== "1", "Skip is one-off: it must not turn Short lambing on");
    ctx.note(`skip: ${before.anims} running animations -> ${after.anims}; ${before.born} cards and ${before.stamps} stamps stay; ${chimeBefore.pending} waiting chimes -> ${c1.pending}`);

    // Short lambing is remembered in the browser (not in the save).
    const save0 = await g.page.evaluate((k) => localStorage.getItem(k), SAVE_KEY);
    need(!!save0, "sleeping should have saved the game");
    const keys0 = Object.keys(JSON.parse(save0)).sort();
    await click(g, "#overlay [data-toggle=lamb-short]", "Short lambing");
    await g.page.waitForTimeout(100);
    const pressed = await g.page.evaluate(() => ({ on: document.querySelector("#overlay [data-toggle=lamb-short]")?.getAttribute("aria-pressed"), text: document.querySelector("#overlay [data-toggle=lamb-short]")?.textContent?.trim() }));
    need(pressed.on === "true" && /on/.test(pressed.text ?? ""), `the Short lambing button should read on, got ${JSON.stringify(pressed)}`);
    need((await g.page.evaluate((k) => localStorage.getItem(k), SHORT_KEY)) === "1", `Short lambing should be remembered in localStorage["${SHORT_KEY}"]`);
    const save1 = await g.page.evaluate((k) => localStorage.getItem(k), SAVE_KEY);
    need(JSON.stringify(Object.keys(JSON.parse(save1 ?? "{}")).sort()) === JSON.stringify(keys0), "the save's fields must not change with Short lambing");
    need(!/short.?lambing|quick.?lambing|ceremony/i.test(save1 ?? ""), "the save must have no field for the ceremony or Short lambing");
    need(!Object.keys(await g.state()).some((k) => /short|quick|ceremony/i.test(k)), "the game state must have no field for the ceremony or Short lambing");
    await g.page.waitForTimeout(200);

    // a reload: the setting is still on, and the next report opens already short
    await g.boot("?seed=7&nomotion=1");
    need((await g.page.evaluate((k) => localStorage.getItem(k), SHORT_KEY)) === "1", "Short lambing should survive a reload");
    await planAny(g);
    await g.act({ type: "sleep" });
    await g.waitPanel("report", 60_000);
    await g.page.waitForTimeout(300);
    const s = await live();
    need(s.shortOn, "after a reload the Short lambing button should read on");
    need(s.rows >= 1 && s.quick === s.rows, `a short report has every row quick (${s.quick} of ${s.rows})`);
    need(!s.skipShown, "a short report has no Skip to press");
    need(s.born >= 1 && s.stamps === s.born, `a short report still shows every lamb and its stamp (${s.born} cards, ${s.stamps} stamps)`);
    await chimesDone(g);
    const rows = await readRows(g);
    const firsts = rows.flatMap((r) => r.born).filter((b) => b.first).length;
    const cs = await chimes(g);
    need(firsts > 0 ? cs.asked > 0 : cs.asked === 0, `short lambing sounds only first-of-kind lambs: ${firsts} first, ${cs.asked} chimes asked for`);
    await scrollTo(g, "#overlay .reveal");
    ctx.artifact(await g.screenshot("ceremony-short"));
    ctx.note(`short: setting remembered over a reload, save keys unchanged (${keys0.length}), ${s.born} lambs shown at once, ${cs.asked} chimes`);
    g.assertNoErrors("in the skip and short lambing checks");
  } finally { await g.close(); }
}

// ---------------------------------------------------------------------------------------------------------------------------------
/** @param {any} ctx */
async function sound(ctx) {
  const g = await ctx.newPage();
  try {
    await g.boot("?seed=7&fresh=1&nomotion=1");
    // No pointer or key event has reached the page yet: it has had no first tap. (Only action hooks are used until the tap.)
    const zero = await chimes(g);
    need(zero.asked === 0 && zero.played === 0, `a fresh page has sounded no chime: ${JSON.stringify(zero)}`);
    await planAny(g);
    await g.act({ type: "sleep" });
    await g.waitPanel("report", 60_000);
    await chimesDone(g);
    const lambs = (await readRows(g)).flatMap((r) => r.born).length;
    const c0 = await chimes(g);
    need(lambs >= 1 && c0.asked >= 2 * lambs, `each lamb should ask for its chimes (${lambs} lambs, ${c0.asked} asked for)`);
    need(c0.played === 0, `no chime may sound before the first tap on the page, but ${c0.played} did`);
    need(c0.reason === "locked" || c0.reason === "no-audio", `before the first tap the chimes are held back (locked), got "${c0.reason}"`);

    // The first tap (on something harmless in the report) unlocks sound; the next lambing may chime.
    await g.page.locator("#overlay .reveal .r-pair").first().click();
    await g.act({ type: "close" });
    await planAny(g);
    await g.act({ type: "sleep" });
    await g.waitPanel("report", 60_000);
    await chimesDone(g);
    const c1 = await chimes(g);
    need(c1.asked > c0.asked, "the second lambing should ask for chimes too");
    ctx.note(`chimes: ${c0.asked} asked and ${c0.played} played before the first tap; after it ${c1.asked - c0.asked} asked, ${c1.played - c0.played} played${c1.played === c0.played ? ` (the headless audio context stayed ${c1.reason}; not asserted)` : ""}`);

    // Mute from the report: the next lambing plays nothing, because the setting wins.
    await click(g, "#overlay [data-toggle=lamb-sound]", "Mute lamb sounds");
    await g.page.waitForTimeout(100);
    need((await g.page.evaluate(() => document.querySelector("#overlay [data-toggle=lamb-sound]")?.getAttribute("aria-pressed"))) === "true", "the mute button should read pressed");
    await g.act({ type: "close" });
    await planAny(g);
    await g.act({ type: "sleep" });
    await g.waitPanel("report", 60_000);
    await chimesDone(g);
    const c2 = await chimes(g);
    need(c2.asked > c1.asked, "a muted lambing still asks for its chimes (the mute decides)");
    need(c2.played === c1.played, `muted: no chime should sound (${c1.played} -> ${c2.played})`);
    need(c2.reason === "muted", `muted chimes should say why, got "${c2.reason}"`);
    ctx.note(`mute: ${c2.asked - c1.asked} chimes asked for, none played`);
    g.assertNoErrors("in the chime checks");
  } finally { await g.close(); }
}

/** @type {import("./lib/harness.mjs").Step} */
export const ceremony = {
  name: "ceremony",
  async run(ctx) {
    await ordinary(ctx);
    await firstKind(ctx);
    await skipAndShort(ctx);
    await sound(ctx);
  },
};

if (isMain(import.meta.url)) runSteps([ceremony]);
