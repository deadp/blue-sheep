// Which probe steps cover which files. `npm run probe:changed` reads this; the first matching route wins, so put
// narrow patterns above wide ones. `src/architecture.test.ts` checks that every source file has a route and every
// step named here exists.

/** @type {[RegExp, string[]][]} path from the repo root → steps to run besides smoke, which always runs */
export const ROUTES = [
  // nothing the game draws or plays
  [/\.test\.ts$|\/(ui|world3d)\/dev\.ts$|\/stylelab\/|^packages\/[^/]+\/scripts\/|\.md$/, []],

  // core: every rule change replays twelve seasons, plus the feature's own probe
  [/\/core\/(colour|knowledge|forecast|state|types|config|index|sim|breeding|testkit)\.ts$|\/debug\.ts$/, ["play", "panels", "colour", "tutorial", "chapters"]],
  [/\/core\/(rare|visitor)\.ts$/, ["play", "rare"]],
  [/\/core\/(birds|birdpowers|fly|mice)\.ts$/, ["play", "birds"]],
  [/\/core\/(show|golden|acts|orders)\.ts$/, ["play", "show", "chapters"]],
  [/\/core\/(craft|woolstore|demand|wool|economy)\.ts$/, ["play", "woolstore", "craft"]],
  [/\/core\/(breeds)\.ts$/, ["play", "breeds", "breedlooks"]],
  [/\/core\/(tutorial|punnet)\.ts$/, ["tutorial"]],
  [/\/core\/(lessons|pacing)\.ts$/, ["lessons", "tutorial"]],
  [/\/core\//, ["play", "panels"]],

  // ui: the layout rules for every panel, plus the panel's own probe
  [/\/ui\/(ceremony|report)\.ts$/, ["panels", "ui", "ceremony"]],
  [/\/ui\/(craft|woolshed)\.ts$/, ["panels", "ui", "woolstore", "craft"]],
  [/\/ui\/(show|board|track)\.ts$/, ["panels", "ui", "show", "chapters"]],
  [/\/ui\/(birds|pets)\.ts$/, ["panels", "ui", "life", "birds"]],
  [/\/ui\/(sheep|flock)\.ts$/, ["panels", "ui", "life", "colour"]],
  [/\/ui\/(tutorial|punnet)\.ts$/, ["panels", "ui", "tutorial"]],
  [/\/ui\/(forecast)\.ts$/, ["panels", "ui", "colour", "lessons"]],
  [/\/ui\//, ["panels", "ui"]],

  // world: only the probe can see it, so open its screenshots
  [/\/world3d\/(sheepMesh|fleece|portrait|stills)\.ts$/, ["life", "breedlooks", "rare", "hotspots", "look2"]],
  [/\/world3d\/(dog|cat|bird|behave|hold)\.ts$/, ["life", "birds", "video"]],
  [/\/world3d\/(land|grid|valley|farmer|chrome|placement)\.(ts|css)$/, ["world", "hotspots", "look2"]],
  [/\/world3d\//, ["world", "hotspots", "dressing", "look2", "video"]],

  [/\/audio\//, ["life", "voices"]],
  [/\/(app|main|autolite)\.ts$|^packages\/game\/index\.html$|vite\.config/, ["play", "panels", "life", "world", "tutorial"]],
  [/\/simstats\.ts$/, []],
  [/^packages\/(genetics|inference)\/src\//, ["play", "colour", "breeds", "rare", "lessons"]],
];

const PROBE_FILE = /^packages\/game\/probe\/([a-z0-9]+)\.mjs$/;

/**
 * The steps for a set of changed files, in the order of `known`.
 * @param {string[]} files paths from the repo root
 * @param {string[]} known step names `npm run probe` runs
 */
export function stepsFor(files, known) {
  const want = new Set(["smoke"]);
  for (const f of files) {
    const own = PROBE_FILE.exec(f)?.[1];
    if (own && known.includes(own)) want.add(own);
    for (const s of ROUTES.find(([re]) => re.test(f))?.[1] ?? []) want.add(s);
  }
  return known.filter((s) => want.has(s));
}
