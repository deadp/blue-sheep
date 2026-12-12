// Play probe (CONTRACTS.md §7 step 4): 12 seasons of a simple greedy policy through __game.act only,
// asserting game invariants after every sleep.
import { isMain, runSteps } from "./lib/harness.mjs";
import { ProbeError } from "./lib/browser.mjs";
import { HEX_RE, adultEwes, adultRams, capOf, flock, isAdult, roughValue } from "./lib/game.mjs";
import { BOOT_QUERY } from "./smoke.mjs";

const SEASONS = 12;

/**
 * Optional forecast hook. If the controller exposes `__game.forecast = { cross(ewe, ram), order(id), fair(id) }`
 * (returning the core forecastCross / forecastOrder / forecastFair results), the policy uses it.
 * Otherwise it falls back to naive choices and says so in the summary.
 * @param {import("./lib/browser.mjs").GamePage} g @param {"cross"|"order"|"fair"} kind @param {...string} args
 * @returns {Promise<any | undefined>}
 */
async function forecast(g, kind, ...args) {
  return g.page.evaluate(([k, a]) => {
    const f = /** @type {any} */ (window).__game.forecast;
    if (!f || typeof f[k] !== "function") return undefined;
    return JSON.parse(JSON.stringify(f[k](...a)));
  }, /** @type {const} */ ([kind, args]));
}

/** @type {import("./lib/harness.mjs").Step} */
export const play = {
  name: "play",
  async run(ctx) {
    const g = await ctx.newPage();
    await g.boot(BOOT_QUERY);
    g.assertNoErrors("during boot");
    let st = await g.state();
    let prevAct = st.act;
    const tally = { plans: 0, accepted: 0, fairs: 0, shows: 0, sold: 0, lambs: 0, rejected: 0, families: /** @type {Set<string>} */ (new Set()) };
    let usedForecast = false;
    let fallbackNoted = false;
    /** Farm improvement bought through the market UI: checked to persist across every later sleep. */
    let upgraded = /** @type {string | null} */ (null);

    for (let i = 0; i < SEASONS; i++) {
      st = await g.state();
      const season = st.season;
      await g.act({ type: "close" });

      // Keep headroom: sell the lowest-value lambs (then any non-planned sheep) while near the cap.
      const cap = capOf(st);
      while (st.flock.length > cap - 2) {
        const pool = flock(st).filter((s) => !isAdult(s, st.season)).sort((a, b) => roughValue(a) - roughValue(b));
        const victim = pool[0] ?? flock(st).sort((a, b) => roughValue(a) - roughValue(b))[0];
        if (!victim) break;
        const r = await g.act({ type: "sell", id: victim.id });
        if (!r.ok) { ctx.note(`S${season}: sell ${victim.id} refused: ${r.error}`); break; }
        tally.sold++;
        st = await g.state();
      }

      // Orders: accept any whose forecast pFill >= 0.5 (max 2 accepted).
      for (const o of st.orders ?? []) {
        if ((st.acceptedOrders ?? []).includes(o.id) || (st.acceptedOrders ?? []).length >= 2) continue;
        const f = await forecast(g, "order", o.id);
        if (f === undefined) continue;
        usedForecast = true;
        if (f.pFill >= 0.5) {
          const r = await g.act({ type: "accept", id: o.id });
          if (r.ok) tally.accepted++; else tally.rejected++;
          st = await g.state();
        }
      }

      // The A&P show: enter the best sheep for this year's sheep class and the best item for its craft class (the forecast hook
      // refuses sheep and items that don't fit the class).
      if (st.fair && st.fair.nextSeason === st.season && !st.fair.entry && (st.unlocks ?? []).includes("fair")) {
        const pick = await g.page.evaluate(() => {
          const w = /** @type {any} */ (window).__game, s = w.state();
          const best = (/** @type {any[]} */ ids, /** @type {(x: any) => any} */ f) => {
            let b = null, bp = -1;
            for (const id of ids) { try { const r = f(id); if (r.pWin > bp) { bp = r.pWin; b = id; } } catch { /* not in this class */ } }
            return b;
          };
          return {
            sheep: best(s.flock, (id) => w.forecast.show(id)),
            item: best((s.items ?? []).map((/** @type {any} */ i) => i.id), (id) => w.forecast.show(id)),
          };
        });
        if (pick.sheep) {
          const r = await g.act({ type: "enter", id: pick.sheep });
          if (r.ok) tally.fairs++; else ctx.note(`S${season}: show entry refused: ${r.error}`);
        }
        if (pick.item !== null) {
          const r = await g.act({ type: "enterItem", id: pick.item });
          if (!r.ok) ctx.note(`S${season}: show item entry refused: ${r.error}`);
        }
        st = await g.state();
      }

      // Farm improvement: once one is affordable, buy it by clicking Buy in the market panel.
      if (!upgraded) {
        upgraded = await buyUpgradeViaMarket(g, st, season);
        if (upgraded) { ctx.note(`S${season}: bought upgrade "${upgraded}" via the market panel`); st = await g.state(); }
      }

      // Matings: each adult ewe with the ram maximising P(true blue), or round-robin rams without the hook.
      const rams = adultRams(st);
      let budget = Math.max(1, Math.floor((cap - st.flock.length) / 2));
      let rr = 0;
      for (const ewe of adultEwes(st)) {
        if (budget <= 0 || rams.length === 0) break;
        if (st.plans?.[ewe.id]) { budget--; continue; }
        let ram = rams[rr++ % rams.length];
        let bestP = -1;
        for (const cand of rams) {
          const f = await forecast(g, "cross", ewe.id, cand.id);
          if (f === undefined) break;
          usedForecast = true;
          const p = (f.trueBlue ?? 0) + (f.vivid ?? 0) * 0.1;
          if (p > bestP) { bestP = p; ram = cand; }
        }
        const r = await g.act({ type: "plan", ewe: ewe.id, ram: ram.id });
        if (r.ok) { tally.plans++; budget--; } else tally.rejected++;
        st = await g.state();
      }
      if (!usedForecast && !fallbackNoted) { ctx.note("no __game.forecast hook: naive ram choice, no orders accepted"); fallbackNoted = true; }

      // Rule: the feed the board shows before Next season is the feed the season report charges (when no sheep leaves and no
      // mice come). Checked once, in the fourth season.
      let feedShown = null;
      if (i === 3) {
        await g.act({ type: "open", panel: "board" });
        await g.waitPanel("board");
        feedShown = await g.page.evaluate(() => { const m = /Feed this season: (\d+) coins/.exec(document.querySelector("#overlay [data-feed-due]")?.textContent ?? ""); return m ? Number(m[1]) : null; });
        await g.act({ type: "close" });
        if (feedShown === null) throw new ProbeError(`S${season}: the board should show this season's feed before Next season`);
      }

      // Sleep.
      const before = await g.state();
      const plannedEwes = Object.keys(before.plans ?? {});
      const lambsBefore = before.stats?.lambsBorn ?? 0;
      const slept = await g.act({ type: "sleep" });
      if (!slept.ok) throw new ProbeError(`S${season}: act sleep failed: ${slept.error}`);
      st = await g.waitState((s) => s.season === season + 1, `season ${season} -> ${season + 1}`);
      await g.waitPanel("report", 10_000);
      if (feedShown !== null) {
        const seen = await g.page.evaluate(() => ({
          charged: Number(/−\s*(\d+)\s*feed/.exec(/** @type {HTMLElement} */ (document.querySelector("#overlay .money-row"))?.innerText ?? "")?.[1] ?? NaN),
          mice: !!document.querySelector("#overlay .ev-mice"),
        }));
        const after = await g.state();
        const left = before.flock.filter((/** @type {string} */ id) => !after.flock.includes(id)).length;
        if (left || seen.mice) ctx.note(`feed forecast ${feedShown}, charged ${seen.charged} (${left} sheep left, mice ${seen.mice}: not compared)`);
        else if (seen.charged !== feedShown) throw new ProbeError(`S${season}: the board said feed would cost ${feedShown}, the report charged ${seen.charged}`);
        else ctx.note(`feed: the board said ${feedShown} before Next season, the report charged ${seen.charged}`);
      }
      await g.act({ type: "close" });
      st = await g.state();

      // Invariants.
      const where = `after sleep ${i + 1} (season ${season} -> ${st.season})`;
      g.assertNoErrors(where);
      if (!(st.money >= 0)) throw new ProbeError(`${where}: money is ${st.money}`);
      if (st.flock.length > capOf(st)) throw new ProbeError(`${where}: flock ${st.flock.length} > cap ${capOf(st)}`);
      if (st.act < prevAct) throw new ProbeError(`${where}: act went backwards ${prevAct} -> ${st.act}`);
      // Rule (DESIGN-v3 §10.1): the woolshed chapter (index 2) never begins before the workbench has opened.
      if (st.act >= 2 && !st.unlocks.includes("craft")) throw new ProbeError(`${where}: chapter index ${st.act} began without the workbench`);
      prevAct = st.act;
      for (const id of st.acceptedOrders ?? []) {
        const o = (st.orders ?? []).find((x) => x.id === id);
        if (o && typeof o.deadline === "number" && o.deadline < st.season) {
          throw new ProbeError(`${where}: accepted order ${id} still open past its deadline (season ${o.deadline})`);
        }
      }
      if (upgraded && !(st.upgrades ?? []).includes(upgraded)) throw new ProbeError(`${where}: upgrade "${upgraded}" was lost`);
      // Rule (DESIGN-v3 §10.4): at most 3 letters on the board and 2 promised.
      if ((st.orders ?? []).length > 3 || (st.acceptedOrders ?? []).length > 2) throw new ProbeError(`${where}: ${(st.orders ?? []).length} orders on the board, ${(st.acceptedOrders ?? []).length} accepted`);
      // Rule (DESIGN-v3 §10.3): a show season judges exactly two classes, one sheep and one craft; an entry keeps the forecast seen.
      if ((before.unlocks ?? []).includes("fair") && before.fair.nextSeason === season) {
        const res = st.fair.history.slice(before.fair.history.length);
        if (res.length !== 2 || res[0].cls?.kind !== "sheep" || res[1].cls?.kind !== "craft") throw new ProbeError(`${where}: the show judged ${res.length} classes (${res.map((/** @type {any} */ r) => r.cls?.kind).join(",")})`);
        for (const r of res) if (r.entry && !r.seen) throw new ProbeError(`${where}: ${r.label} has an entry but no forecast seen`);
        tally.shows++;
      }
      const born = (st.stats?.lambsBorn ?? 0) - lambsBefore;
      tally.lambs += born;
      // Rule (DESIGN-v3 §2.2): every lamb shows a colour from the colour model — a family, a valid wool hex, and
      // pigment doses only when it isn't white (the white mask hides them).
      for (const l of Object.values(st.sheep).filter((/** @type {any} */ x) => x.born === st.season && x.origin === "bred")) {
        const p = /** @type {any} */ (l).phenotype;
        if (typeof p.family !== "string" || !p.family) throw new ProbeError(`${where}: lamb ${/** @type {any} */ (l).name} has no colour family`);
        if (!HEX_RE.test(String(p.wool))) throw new ProbeError(`${where}: lamb ${/** @type {any} */ (l).name} has no valid wool hex (${p.wool})`);
        if ((p.white === "white") !== (p.family === "white")) throw new ProbeError(`${where}: lamb ${/** @type {any} */ (l).name}: white mask ${p.white} but family ${p.family}`);
        if (p.white === "white" && (p.red !== undefined || p.blue !== undefined)) throw new ProbeError(`${where}: a white lamb's hidden doses are visible in its phenotype`);
        tally.families.add(p.family);
      }
      if (plannedEwes.length > 0 && born < 1 && !illnessReported(st, season, plannedEwes)) {
        throw new ProbeError(`${where}: ${plannedEwes.length} mating(s) planned, no illness reported, but stats.lambsBorn did not increase ("no lamb" bug)`);
      }
    }

    if (!upgraded) ctx.note("no farm improvement became affordable in 12 seasons (upgrade purchase not exercised)");
    ctx.artifact(await g.screenshot("04-play-end"));
    ctx.note(`12 seasons: act ${st.act}, money ${st.money}, flock ${st.flock.length}/${capOf(st)}, lambs ${tally.lambs} (families: ${[...tally.families].join(", ")}), plans ${tally.plans}, sold ${tally.sold}, orders accepted ${tally.accepted}, show entries ${tally.fairs}, shows judged ${tally.shows}, refused actions ${tally.rejected}`);
  },
};

/**
 * Rule: a farm improvement costs exactly its listed price, is recorded in state and in the save, and can't be
 * bought twice. Opens the market, clicks the first affordable improvement's Buy button and checks all that.
 * Returns the id bought, or null when none is affordable yet.
 * @param {import("./lib/browser.mjs").GamePage} g @param {any} st @param {number} season
 */
async function buyUpgradeViaMarket(g, st, season) {
  await g.act({ type: "open", panel: "market" });
  await g.waitPanel("market");
  const pick = await g.page.evaluate(() => {
    for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll("#overlay [data-upgrade]"))) {
      if (b.disabled) continue;
      const price = Number((b.closest(".mcard")?.querySelector(".price")?.textContent ?? "").replace(/[^0-9]/g, ""));
      return { id: b.dataset.upgrade ?? "", price };
    }
    return null;
  });
  if (!pick) { await g.act({ type: "close" }); return null; }
  const before = st.money;
  await g.page.click(`#overlay [data-upgrade="${pick.id}"]`);
  const after = await g.state();
  const where = `S${season}: upgrade "${pick.id}"`;
  if (!(after.upgrades ?? []).includes(pick.id)) throw new ProbeError(`${where}: clicking Buy did not record it in state.upgrades`);
  if (before - after.money !== pick.price) throw new ProbeError(`${where}: money went ${before} -> ${after.money}, expected -${pick.price}`);
  const saved = await g.page.evaluate(() => JSON.parse(localStorage.getItem("blue-sheep-save-v4") ?? "{}").upgrades ?? []);
  if (!saved.includes(pick.id)) throw new ProbeError(`${where}: not in the saved game`);
  const again = await g.act({ type: "upgrade", id: pick.id });
  if (again.ok) throw new ProbeError(`${where}: could be bought twice`);
  if ((await g.state()).money !== after.money) throw new ProbeError(`${where}: refused re-buy still changed money`);
  await g.act({ type: "close" });
  return pick.id;
}

/**
 * Did the season that just ran report an illness or loss that excuses a missing lamb?
 * Looks at: an `ill`/`sick` flag on a planned ewe, a planned ewe no longer in the flock,
 * a hardWinter/illness event record for that season, or a log line mentioning illness.
 * @param {any} st @param {number} season @param {string[]} plannedEwes
 */
function illnessReported(st, season, plannedEwes) {
  for (const id of plannedEwes) {
    const s = st.sheep[id];
    if (!s || !st.flock.includes(id) || s.ill || s.sick) return true;
  }
  const ev = (st.events ?? []).filter((e) => (e.season ?? -1) >= season);
  if (ev.some((e) => /hardWinter|ill|sick/i.test(JSON.stringify(e)))) return true;
  return (st.log ?? []).some((l) => l.season >= season && /\bill\b|sick/i.test(l.text));
}

if (isMain(import.meta.url)) runSteps([play]);
