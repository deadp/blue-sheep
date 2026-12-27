// Headless Chrome with software WebGL, plus a GamePage wrapper around the window.__game contract.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, errors as pwErrors } from "playwright";
import { CHROME, OUT_DIR } from "./paths.mjs";
import { onCleanup } from "./cleanup.mjs";
import { log, logFileOnly } from "./log.mjs";

export const CHROME_ARGS = [
  "--no-sandbox",
  "--use-gl=swiftshader",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  // Chrome >= 137 refuses the automatic SwiftShader WebGL fallback without this.
  "--enable-unsafe-swiftshader",
];
export const VIEWPORT = { width: 1280, height: 800 };
/** `PROBE_SLOW=<n>`: wait n times longer before giving up, for a box that other work keeps busy. It changes only the waits, never a rule. */
export const SLOW = Math.max(1, Number(process.env.PROBE_SLOW) || 1);
export const READY_TIMEOUT_MS = 20_000 * SLOW;

/**
 * SwiftShader splits every draw across one worker thread per CPU and waits for all of them. When the box has
 * other work too (a test run, another agent, a busy hypervisor), one descheduled worker stalls the whole frame:
 * on this 6-CPU box a frame took 4-5x longer with 6 workers than with 4 (and spun 7 CPU-seconds per frame). So the
 * probe's Chrome runs on at most 4 CPUs, leaving two for the rest of the box. `PROBE_CPUS=all` (or a count) overrides.
 * Linux only (taskset); elsewhere Chrome starts as before.
 * @returns {string}
 */
function chromeExecutable() {
  const want = process.env.PROBE_CPUS ?? "";
  if (want === "all" || process.platform !== "linux") return CHROME;
  const n = os.availableParallelism?.() ?? os.cpus().length;
  const k = want ? Math.max(1, Math.min(n, Number(want) || n)) : Math.max(2, Math.min(4, n - 2));
  if (k >= n) return CHROME;
  try { execFileSync("taskset", ["-c", "0", "true"], { stdio: "ignore" }); } catch { return CHROME; }
  const wrapper = path.join(os.tmpdir(), `blue-sheep-probe-chrome-${k}.sh`);
  fs.writeFileSync(wrapper, `#!/bin/sh\nexec taskset -c 0-${k - 1} ${JSON.stringify(CHROME)} "$@"\n`, { mode: 0o755 });
  return wrapper;
}

/** @returns {Promise<import("playwright").Browser>} */
export async function launchBrowser() {
  const exe = chromeExecutable();
  const browser = await chromium.launch({
    executablePath: exe, headless: true, args: CHROME_ARGS,
    // Our cleanup handler owns signals, so the run reports "interrupted" instead of bogus step failures.
    handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
  });
  onCleanup(() => browser.close());
  log("browser", `launched ${CHROME} ${browser.version()}${exe !== CHROME ? ` (${path.basename(exe)}: pinned to fewer CPUs, see chromeExecutable)` : ""}`);
  return browser;
}

export class ProbeError extends Error {}

/**
 * Probes pin the world's detail through the URL (`detail=full` unless the query already says `detail=` or
 * `lite=`): the game's default is "auto", which measures frame times and would flip slow software GL to lite
 * mid-run, making screenshots unstable.
 * @param {string} query
 */
export function pinDetail(query) {
  if (/[?&](detail|lite)=/.test(query)) return query;
  const [path, hash = ""] = query.split("#");
  const q = path.includes("?") ? `${path}&detail=full` : `${path}?detail=full`;
  return hash ? `${q}#${hash}` : q;
}

/**
 * One page (in its own context, so no localStorage leaks between probes) pointed at the served build.
 * Collects console errors and page errors; every console line also goes to log.txt.
 */
export class GamePage {
  /**
   * @param {import("playwright").Browser} browser
   * @param {string} baseUrl
   * @param {{ recordVideoDir?: string }} [opts]
   */
  static async open(browser, baseUrl, opts = {}) {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      ...(opts.recordVideoDir ? { recordVideo: { dir: opts.recordVideoDir, size: VIEWPORT } } : {}),
    });
    const page = await context.newPage();
    return new GamePage(context, page, baseUrl);
  }

  /** @param {import("playwright").BrowserContext} context @param {import("playwright").Page} page @param {string} baseUrl */
  constructor(context, page, baseUrl) {
    this.context = context;
    this.page = page;
    this.baseUrl = baseUrl;
    /** @type {string[]} */
    this.errors = [];
    if (SLOW > 1) {
      page.setDefaultTimeout(30_000 * SLOW);
      const wait = page.waitForFunction.bind(page);
      /** @type {any} */ (page).waitForFunction = (/** @type {any} */ fn, /** @type {any} */ arg, /** @type {any} */ o) => wait(fn, arg, o?.timeout ? { ...o, timeout: o.timeout * SLOW } : o);
    }
    page.on("console", (msg) => {
      logFileOnly(`  [console.${msg.type()}] ${msg.text()}`);
      if (msg.type() === "error") this.errors.push(`console.error: ${msg.text()}`);
    });
    page.on("pageerror", (err) => {
      logFileOnly(`  [pageerror] ${err.stack ?? err.message}`);
      this.errors.push(`pageerror: ${err.message}`);
    });
    page.on("requestfailed", (req) => {
      logFileOnly(`  [requestfailed] ${req.url()} ${req.failure()?.errorText ?? ""}`);
    });
  }

  /**
   * Navigate to `query` (e.g. "?seed=7&fresh=1&nomotion=1") and wait for body[data-ready="1"].
   * @param {string} query
   */
  async boot(query) {
    const url = this.baseUrl + "/" + pinDetail(query);
    log("boot", url);
    await this.page.goto(url, { waitUntil: "load" });
    try {
      await this.page.waitForSelector('body[data-ready="1"]', { state: "attached", timeout: READY_TIMEOUT_MS });
    } catch (e) {
      if (!(e instanceof pwErrors.TimeoutError)) throw e;
      const hasGame = await this.page.evaluate(() => typeof (/** @type {any} */ (window).__game) === "object").catch(() => false);
      const errs = this.errors.length ? `\n  console errors so far:\n    ${this.errors.join("\n    ")}` : "";
      throw new ProbeError(
        `controller not ready — is window.__game implemented? ` +
        `(body[data-ready="1"] did not appear within ${READY_TIMEOUT_MS / 1000} s at ${url}; ` +
        `window.__game ${hasGame ? "exists" : "is missing"})${errs}`,
      );
    }
  }

  /**
   * Wait until the world has drawn the current state and put it on screen (`__game.settled()`; with reduced
   * motion the world draws only when something changes). Bounded, so a page without the hook or a hung
   * world can't stall a probe: the screenshot then shows whatever is on screen.
   */
  async settle(timeout = 15_000) {
    await this.page.evaluate((ms) => {
      const g = /** @type {any} */ (window).__game;
      if (typeof g?.settled !== "function") return;
      return Promise.race([g.settled(), new Promise((r) => setTimeout(r, ms))]);
    }, timeout * SLOW).catch(() => {});
  }

  /** Save a full-viewport PNG to probe/out/<name>.png (after the world has settled) and return its path. @param {string} name */
  async screenshot(name) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const file = path.join(OUT_DIR, `${name}.png`);
    await this.settle();
    await this.page.screenshot({ path: file });
    log("shot", path.relative(process.cwd(), file));
    return file;
  }

  async hasGame() {
    return this.page.evaluate(() => typeof (/** @type {any} */ (window).__game) === "object");
  }

  /**
   * Dispatch a controller action. Core actions throw player-readable errors for invalid moves;
   * those are returned (not thrown) so a policy can skip an illegal move.
   * @param {Record<string, unknown>} action
   * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
   */
  async act(action) {
    return this.page.evaluate(async (a) => {
      const g = /** @type {any} */ (window).__game;
      if (!g) throw new Error("window.__game is missing");
      try { await g.act(a); return { ok: true }; } catch (e) { return { ok: false, error: String(e?.message ?? e) }; }
    }, action);
  }

  /** Deep copy of __game.state(). @returns {Promise<any>} */
  async state() {
    return this.page.evaluate(() => JSON.parse(JSON.stringify(/** @type {any} */ (window).__game.state())));
  }

  /** Current body[data-panel] ("" when no panel is open, null if the attribute is absent). */
  async panel() {
    return this.page.evaluate(() => document.body.dataset.panel ?? null);
  }

  /** @param {string} name @param {number} [timeout] */
  async waitPanel(name, timeout = 5_000) {
    try {
      await this.page.waitForFunction((n) => document.body.dataset.panel === n, name, { timeout });
    } catch {
      throw new ProbeError(`expected body[data-panel="${name}"] within ${timeout} ms, got ${JSON.stringify(await this.panel())}`);
    }
  }

  /** Poll until fn(state) is truthy. @param {(s: any) => boolean} fn @param {string} what @param {number} [timeout] */
  async waitState(fn, what, timeout = 15_000) {
    timeout *= SLOW;
    const end = Date.now() + timeout;
    let s;
    while (Date.now() < end) {
      s = await this.state();
      if (fn(s)) return s;
      await this.page.waitForTimeout(100);
    }
    throw new ProbeError(`timed out after ${timeout} ms waiting for ${what}`);
  }

  /** Throw if any console error or page error has been seen. @param {string} where */
  assertNoErrors(where) {
    if (this.errors.length) {
      throw new ProbeError(`${this.errors.length} console/page error(s) ${where}:\n    ${this.errors.slice(0, 8).join("\n    ")}`);
    }
  }

  async close() {
    await this.context.close();
  }
}
