// Probe entry point. `node probe/run.mjs [step...]`: no args = every step in ALL below, in that order (the one list of steps;
// what each checks is in README.md). `--changed [base]` = the steps routes.mjs gives for the files changed since `base`
// (default HEAD, so uncommitted work); add `--plan` to print them and stop.
// Builds once (unless PROBE_NO_BUILD=1), serves on a fresh port, prints a summary, exits non-zero on failure.
import { execFileSync } from "node:child_process";
import { runSteps } from "./lib/harness.mjs";
import { REPO_DIR } from "./lib/paths.mjs";
import { stepsFor } from "./routes.mjs";
import { smoke } from "./smoke.mjs";
import { play } from "./play.mjs";
import { panels } from "./panels.mjs";
import { video } from "./video.mjs";
import { life } from "./life.mjs";
import { tutorial } from "./tutorial.mjs";
import { lessons } from "./lessons.mjs";
import { ceremony } from "./ceremony.mjs";
import { voices } from "./voices.mjs";
import { ui } from "./ui.mjs";
import { world } from "./world.mjs";
import { hotspots } from "./hotspots.mjs";
import { birds } from "./birds.mjs";
import { dressing } from "./dressing.mjs";
import { look2 } from "./look2.mjs";
import { colour } from "./colour.mjs";
import { breeds } from "./breeds.mjs";
import { breedlooks } from "./breedlooks.mjs";
import { woolstore } from "./woolstore.mjs";
import { craft } from "./craft.mjs";
import { rare } from "./rare.mjs";
import { show } from "./show.mjs";
import { chapters } from "./chapters.mjs";
import { fleece } from "./fleece.mjs";
import { steel } from "./steel.mjs";
import { cloud } from "./cloud.mjs";

const ALL = { smoke, play, panels, colour, breeds, breedlooks, woolstore, craft, rare, show, chapters, ui, life, birds, world, hotspots, dressing, look2, voices, tutorial, lessons, ceremony, video };
/** Steps run only by name (not part of `npm run probe`): the fleece style comparison sheets (experimental `?fleece=`). */
const OPTIONAL = { fleece, steel, cloud };
let names = process.argv.slice(2);
if (names[0] === "--changed") {
  const base = names.slice(1).find((n) => !n.startsWith("--")) ?? "HEAD";
  const git = (/** @type {string[]} */ ...args) => execFileSync("git", args, { cwd: REPO_DIR, encoding: "utf8" }).split("\n").filter(Boolean);
  const files = [...git("diff", "--name-only", base), ...git("ls-files", "--others", "--exclude-standard")];
  const plan = names.includes("--plan");
  names = stepsFor(files, Object.keys(ALL));
  console.log(`${files.length} file(s) changed since ${base}: ${names.join(", ")}`);
  if (plan) process.exit(0);
}
const unknown = names.filter((n) => !(n in ALL) && !(n in OPTIONAL));
if (unknown.length) {
  console.error(`unknown step(s): ${unknown.join(", ")}. Known: ${[...Object.keys(ALL), ...Object.keys(OPTIONAL)].join(", ")}`);
  process.exit(2);
}
const BY = /** @type {Record<string, import("./lib/harness.mjs").Step>} */ ({ ...ALL, ...OPTIONAL });
await runSteps((names.length ? names : Object.keys(ALL)).map((n) => /** @type {import("./lib/harness.mjs").Step} */ (BY[n])));
