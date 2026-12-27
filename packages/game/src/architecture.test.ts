// The rules CLAUDE.md states about the code's shape, checked: who may import whom, where randomness, genomes and the page
// may be touched, how big a file may get, and that the docs still point at things that exist. A failure names the file
// and the rule. Change a list here only together with the rule it stands for.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ROUTES, stepsFor } from "../probe/routes.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const GAME = "packages/game/src/";
const read = (p: string): string => readFileSync(join(ROOT, p), "utf8");
const walk = (dir: string, ext: RegExp): string[] => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
  if (["node_modules", "dist", "out", "shots", ".build", ".build-playtest", "playtest-out"].includes(e.name)) return [];
  const p = join(dir, e.name);
  return e.isDirectory() ? walk(p, ext) : ext.test(e.name) ? [p] : [];
});

/** Source files, without the frozen prototypes in stylelab/. */
const SRC = ["packages/genetics/src", "packages/inference/src", "packages/game/src"].flatMap((d) => walk(d, /\.ts$/)).filter((p) => !p.includes("/stylelab/"));
const isTest = (p: string): boolean => /\.test\.ts$|\/testkit\.ts$/.test(p);
const CODE = SRC.filter((p) => !isTest(p));
/** The code without its comments (a comment may name what the code must not use). */
const bare = (p: string): string => read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

/** Which layer a repo path is in. */
const layer = (p: string): string => /^packages\/(genetics|inference)\//.exec(p)?.[1] ?? /^packages\/game\/src\/(core|ui|world3d|audio)\//.exec(p)?.[1] ?? "app";
/** What each layer may import, besides itself. */
const MAY: Record<string, string[]> = {
  genetics: [],
  inference: ["genetics"],
  core: ["genetics", "inference"],
  ui: ["core", "genetics", "inference"],
  world3d: ["three"],
  audio: [],
};
const IMPORT = /(?:from|import)\s*\(?\s*"([\w@./-]+)"/g;
/** Pure strings the world may borrow for its own felt chrome (CONTRACTS §4). */
const ICONS = `${GAME}ui/felt/icons.js`;

const imports = (p: string): { spec: string; to: string }[] => [...bare(p).matchAll(IMPORT)].map((m) => {
  const spec = m[1]!;
  if (spec.startsWith(".")) {
    const file = relative(ROOT, resolve(ROOT, dirname(p), spec));
    return { spec: file, to: layer(file) };
  }
  return { spec, to: spec.replace(/^@blue-sheep\//, "").split("/")[0]! };
});

const users = (re: RegExp, files = CODE): string[] => files.filter((p) => re.test(bare(p))).sort();

describe("layers", () => {
  it("each layer imports only the ones below it", () => {
    const bad = CODE.flatMap((p) => {
      const from = layer(p);
      if (from === "app") return [];
      return imports(p).filter((i) => i.to !== from && !MAY[from]!.includes(i.to) && !(from === "world3d" && i.spec === ICONS) && !i.spec.endsWith(".css"))
        .map((i) => `${p} (${from}) imports ${i.spec}`);
    });
    expect(bad).toEqual([]);
  });

  it("genetics, inference and core never touch the page, the clock or Three.js", () => {
    const pure = CODE.filter((p) => ["genetics", "inference", "core"].includes(layer(p)));
    expect(users(/\b(document|window|localStorage|requestAnimationFrame|performance)\s*[.(]|\bDate\.now\b|\bnew Date\b/, pure)).toEqual([]);
  });
});

describe("invariants", () => {
  it("Math.random is only for cosmetic animation: world3d, the voices, and the controller", () => {
    expect(users(/\bMath\.random\b/).filter((p) => layer(p) !== "world3d" && layer(p) !== "audio" && p !== `${GAME}app.ts`)).toEqual([]);
  });

  it("only the files that make or test real sheep read a genome; forecasts and panels never do", () => {
    expect(users(/\.genome\b/).filter((p) => p.startsWith(GAME))).toEqual(["rare", "state", "visitor"].map((f) => `${GAME}core/${f}.ts`));
  });

  it("only the controller, the dev pages and the fleece's debug switches read the page's address", () => {
    expect(users(/\blocation\b\s*[.?)]/).filter((p) => layer(p) !== "app")).toEqual([`${GAME}ui/dev.ts`, `${GAME}world3d/dev.ts`, `${GAME}world3d/fleece.ts`]);
  });
});

describe("file size", () => {
  /** New files stay under this, so an agent can read one whole. */
  const MAX = 800;
  /** The files already over it, and the lines each may have. Lower a number when a file shrinks; don't raise one: split the file. */
  const BIG: Record<string, number> = {
    "world3d/index.ts": 1800,
    "world3d/farm.ts": 1480,
    "app.ts": 1350,
    "world3d/fleece.ts": 1200,
    "world3d/sheepMesh.ts": 920,
  };
  it(`source files stay under ${MAX} lines, and the big ones don't grow`, () => {
    const lines = (p: string): number => read(p).split("\n").length;
    const over = CODE.filter((p) => lines(p) > (BIG[p.replace(GAME, "")] ?? MAX)).map((p) => `${p}: ${lines(p)} lines`);
    expect(over).toEqual([]);
  });
});

describe("probes", () => {
  const steps = (name: string): string[] => new RegExp(`const ${name} = \\{([^}]*)\\}`).exec(read("packages/game/probe/run.mjs"))![1]!.split(",").map((s) => s.trim());
  const ALL = steps("ALL");

  it("every step is described in probe/README.md", () => {
    const readme = read("packages/game/probe/README.md");
    expect(ALL.filter((s) => !readme.includes(`**${s}.mjs**`))).toEqual([]);
  });

  it("every source file has a route to its probes, and routes name real steps", () => {
    expect(CODE.filter((p) => !ROUTES.some(([re]) => re.test(p)))).toEqual([]);
    expect(ROUTES.flatMap(([, s]) => s).filter((s) => !ALL.includes(s))).toEqual([]);
  });

  it("changed files map to steps, smoke always among them", () => {
    expect(stepsFor(["docs/DESIGN.md"], ALL)).toEqual(["smoke"]);
    expect(stepsFor([`${GAME}core/birds.ts`, "packages/game/probe/voices.mjs"], ALL)).toEqual(["smoke", "play", "birds", "voices"]);
  });
});

describe("docs", () => {
  const sections = walk("docs/contracts", /\.md$/);
  const numbers = sections.map((p) => Number(/^## (\d+)\. /.exec(read(p))?.[1] ?? NaN));

  it("every contract file opens with its number and has a row in the index", () => {
    const index = read("docs/CONTRACTS.md");
    sections.forEach((p, i) => {
      const file = p.replace("docs/contracts/", "");
      expect(file.startsWith(`${String(numbers[i]).padStart(2, "0")}-`), `${p} opens with "## ${numbers[i]}."`).toBe(true);
      expect(index, `${file} needs a row in docs/CONTRACTS.md`).toMatch(new RegExp(`\\| §${numbers[i]} \\| \\[[^\\]]+\\]\\(contracts/${file}\\)`));
    });
  });

  const DOCS = ["CLAUDE.md", "STATE.md", "packages/game/probe/README.md", ...walk("docs", /\.md$/)];

  it('every "CONTRACTS §N" points at a section that exists', () => {
    const cites = [...DOCS, ...SRC, ...walk("packages/game/probe", /\.mjs$/)].flatMap((p) =>
      [...read(p).matchAll(/CONTRACTS(?:\.md)?`?,? §(\d+)/g)].map((m) => ({ p, n: Number(m[1]) })));
    expect(cites.length).toBeGreaterThan(10);
    expect(cites.filter((c) => !numbers.includes(c.n))).toEqual([]);
  });

  it("links between docs resolve", () => {
    const dead = DOCS.flatMap((p) => [...read(p).matchAll(/\]\((?!https?:|#)([^)#\s]+)/g)].filter((m) => !existsSync(join(ROOT, dirname(p), m[1]!))).map((m) => `${p} → ${m[1]}`));
    expect(dead).toEqual([]);
  });

  it("files and npm scripts named in CLAUDE.md exist", () => {
    const text = read("CLAUDE.md");
    const scripts = Object.keys((JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts);
    expect([...text.matchAll(/npm run ([a-z:]+)/g)].map((m) => m[1]!).filter((s) => !scripts.includes(s))).toEqual([]);
    const paths = [...text.matchAll(/`((?:docs|packages)\/[\w./-]+)`/g)].map((m) => m[1]!);
    expect(paths.filter((p) => !existsSync(join(ROOT, p)) && !/\/(out|dist)\b/.test(p))).toEqual([]);
  });
});
