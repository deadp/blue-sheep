// The agent playtester's browser: one game page that stays open, driven from the command line (cli.mjs) through a small
// control server on 127.0.0.1. It shows the player's view only: a screenshot, the text on screen and the numbered controls a
// player could click. It never reads or exposes `window.__game` state (it only uses `__game.settled()` to wait for a frame).
//
//   node packages/game/probe/playtest/server.mjs [--query "?seed=11&fresh=1"] [--port 47231] [--no-build]
//
// Writes screenshots and a session log (every command and what came back) to packages/game/probe/playtest-out/<session>/.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { build, serve } from "../lib/server.mjs";
import { launchBrowser, GamePage } from "../lib/browser.mjs";
import { GAME_DIR, PROBE_DIR } from "../lib/paths.mjs";
import { cleanupAll } from "../lib/cleanup.mjs";

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const QUERY = opt("--query", "?fresh=1&seed=11");
const PORT = Number(opt("--port", "47231"));
const BUILD = path.join(GAME_DIR, "probe", ".build-playtest");
const SESSION = opt("--session", new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-"));
const OUT = path.join(PROBE_DIR, "playtest-out", SESSION);
fs.mkdirSync(OUT, { recursive: true });
const LOG = path.join(OUT, "session.log");
const note = (line) => fs.appendFileSync(LOG, `${new Date().toISOString().slice(11, 19)} ${line}\n`);

if (!args.includes("--no-build") || !fs.existsSync(path.join(BUILD, "index.html"))) await build(BUILD);
const site = await serve(BUILD);
const browser = await launchBrowser();
const g = await GamePage.open(browser, site.url);
let shotN = 0;
let seenErrors = 0;

/** The player's view: screenshot, the open panel, the text on screen and the visible controls (numbered). */
async function look(label = "look") {
  await g.settle(8000);
  await g.page.waitForTimeout(250);
  const file = path.join(OUT, `${String(++shotN).padStart(3, "0")}-${label.replace(/[^a-z0-9-]+/gi, "_").slice(0, 30)}.png`);
  await g.page.screenshot({ path: file });
  const view = await g.page.evaluate(() => {
    const SEL = "button, a[href], [data-act], [role=button], input, select, textarea, summary, [onclick], label[for]";
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return null;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.05 || cs.pointerEvents === "none") return null;
      const x = Math.round(Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1)), y = Math.round(Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1));
      const top = document.elementFromPoint(x, y);
      if (!top || !(el === top || el.contains(top) || top.contains(el))) return null; // covered by something else
      return { x, y };
    };
    const els = [...document.querySelectorAll(SEL)].filter((el) => !el.parentElement?.closest(SEL)); // outermost control only
    const controls = [];
    for (const el of els) {
      const at = vis(el);
      if (!at) continue;
      const tag = el.tagName.toLowerCase();
      let text = (el.getAttribute("aria-label") || /** @type {HTMLElement} */ (el).innerText || el.getAttribute("title") || /** @type {HTMLInputElement} */ (el).value || el.getAttribute("placeholder") || "").replace(/\s+/g, " ").trim();
      if (!text) text = `(${tag}${el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : ""}, no label)`;
      const kind = tag === "input" ? `input:${/** @type {HTMLInputElement} */ (el).type}` : tag;
      const dis = /** @type {HTMLButtonElement} */ (el).disabled || el.getAttribute("aria-disabled") === "true";
      controls.push({ text: text.slice(0, 90), kind, ...at, ...(dis ? { disabled: true } : {}) });
      el.setAttribute("data-pt-i", String(controls.length));
    }
    const text = document.body.innerText.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
    return { panel: document.body.dataset.panel ?? "", text: text.slice(0, 5000), controls };
  });
  const errs = g.errors.slice(seenErrors);
  seenErrors = g.errors.length;
  return { shot: path.relative(process.cwd(), file), ...view, errors: errs };
}

/** Run one command; every command answers with a fresh look. */
async function run(cmd, q) {
  const num = (k, d) => (q.get(k) === null ? d : Number(q.get(k)));
  switch (cmd) {
    case "look": break;
    case "boot": await bootRetry(q.get("q") || QUERY); break;
    case "click": {
      const i = num("i", NaN);
      const el = g.page.locator(`[data-pt-i="${i}"]`).first();
      if (!(await el.count())) throw new Error(`no control ${i} on the last look: look again`);
      const box = await el.boundingBox();
      if (!box) throw new Error(`control ${i} is no longer on screen`);
      await g.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      break;
    }
    case "xy": await g.page.mouse.click(num("x", 0), num("y", 0)); break;
    case "move": await g.page.mouse.move(num("x", 0), num("y", 0)); await g.page.waitForTimeout(400); break;
    case "drag": {
      await g.page.mouse.move(num("x1", 0), num("y1", 0)); await g.page.mouse.down();
      await g.page.mouse.move(num("x2", 0), num("y2", 0), { steps: 12 }); await g.page.mouse.up(); break;
    }
    case "wheel": await g.page.mouse.move(num("x", 640), num("y", 400)); await g.page.mouse.wheel(0, num("dy", 300)); break;
    case "key": {
      const k = q.get("k") ?? "";
      const ms = num("ms", 0);
      if (ms > 0) { await g.page.keyboard.down(k); await g.page.waitForTimeout(ms); await g.page.keyboard.up(k); }
      else await g.page.keyboard.press(k);
      break;
    }
    case "type": await g.page.keyboard.type(q.get("t") ?? ""); break;
    case "wait": await g.page.waitForTimeout(Math.min(num("ms", 1000), 15000)); break;
    default: throw new Error(`unknown command ${cmd}`);
  }
  if (cmd !== "look" && cmd !== "wait") await g.page.waitForTimeout(500);
  return look(cmd === "click" ? `click${q.get("i")}` : cmd);
}

/** Boot, retrying: on a busy host the first page load can take longer than Playwright's 30 s. */
async function bootRetry(query) {
  g.page.setDefaultNavigationTimeout(90_000);
  for (let i = 1; ; i++) {
    try { await g.boot(query); return; } catch (e) { if (i >= 3) throw e; note(`boot attempt ${i} failed: ${e?.message?.split("\n")[0]}`); }
  }
}

await bootRetry(QUERY);
note(`boot ${site.url}/${QUERY}`);

let busy = Promise.resolve();
const ctl = http.createServer((req, res) => {
  const u = new URL(req.url ?? "/", "http://x");
  const cmd = u.pathname.slice(1);
  if (cmd === "stop") {
    res.end(JSON.stringify({ ok: true, out: path.relative(process.cwd(), OUT) }));
    note("stop");
    setTimeout(async () => { await cleanupAll(); process.exit(0); }, 100);
    return;
  }
  busy = busy.then(async () => {
    try {
      const v = await run(cmd, u.searchParams);
      note(`${cmd} ${u.searchParams} -> ${v.shot} [${v.panel}]${v.errors.length ? ` ERRORS ${v.errors.join(" | ")}` : ""}`);
      res.end(JSON.stringify({ ok: true, ...v }));
    } catch (e) {
      note(`${cmd} ${u.searchParams} FAILED ${e?.message ?? e}`);
      res.end(JSON.stringify({ ok: false, error: String(e?.message ?? e) }));
    }
  });
});
ctl.listen(PORT, "127.0.0.1", () => console.log(`playtest ready: control on 127.0.0.1:${PORT}, game ${site.url}, out ${path.relative(process.cwd(), OUT)}`));
process.on("SIGINT", async () => { await cleanupAll(); process.exit(0); });
process.on("SIGTERM", async () => { await cleanupAll(); process.exit(0); });
