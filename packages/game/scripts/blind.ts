/**
 * Knowledge-limited farmer: plays through the whole game using only what the player can know — forecasts,
 * posteriors ("facts") and visible traits. Never reads a genome. Targets: first true blue lamb at a median of 8–16 seasons
 * (DESIGN-v3 Phase 2); the chapters against DESIGN-v3 §10.1 and ≥ 80 % of seeds reaching the Golden Fleece within 60 seasons
 * (Phase 7; tuned in step C), median end money 300–900. Run: npx vite-node packages/game/scripts/blind.ts
 */
import {
  GOLDEN_MIN_I, RAINBOW, RARE_LOCI, RARE_SCREEN_FEE, VET_FEE, canBreed, flockSheep, forecastCross, forecastScreen, forecastVet, geneDist, marginal, orderTarget, pColour,
  rareCarrierChance, rareWoolOf, screenOpen, vetScreen, vetTest, wasScreened,
  type GameState, type Sheep,
} from "../src/core/index.js";
import { statsBlock } from "../src/simstats.js";
import { feedReserve, play, summarise, type Brain } from "./policy.js";

/** Expected "+" copies of a pigment channel (0..4) from its class distribution ("hk": h double, k single). */
const paint = (g: GameState, s: Sheep, gene: "red" | "yellow" | "blue"): number => {
  let e = 0;
  for (const [k, p] of Object.entries(geneDist(g, s.id, gene))) e += p * (2 * Number(k[0]) + Number(k[1]));
  return e;
};
/** Expected copies of the colour (non-white) allele w. */
const wCopies = (g: GameState, s: Sheep): number => {
  let e = 0;
  for (const [k, p] of Object.entries(marginal(g, s.id, "W"))) e += p * k.split("/").filter((x) => x === "w").length;
  return e;
};

/**
 * Rare wools (act 3 on, when the screen opens): with spare coins, screen the sheep whose rare genes the records leave the most open, the
 * visiting ram "from down south" first (a one-in-four chance he carries one). Never screens a sheep it can't breed from.
 */
function rareScreens(g: GameState): void {
  if (process.env["NORARE"] || !screenOpen(g) || g.money < RARE_SCREEN_FEE + (g.act >= 4 && g.stats.firstFantasyFleeceSeason === null ? 30 : 60) + feedReserve(g)) return;
  const pool = flockSheep(g).filter((s) => canBreed(s, g.season) && !wasScreened(s));
  // The screen works on a visiting ram before the hire: that is how the farmer decides whether he is worth the fee.
  const v = g.visitingRam?.season === g.season ? g.sheep[g.visitingRam.id] : undefined;
  if (v && !wasScreened(v)) pool.push(v);
  // While the farm still needs a rare fleece (chapter index 4's goal, or the Golden Fleece's rare piece) and coins allow, screen up
  // to four sheep a season, most open first; otherwise one.
  const chasing = (g.act >= 4 && g.stats.firstFantasyFleeceSeason === null) || (g.act >= 5 && !flockSheep(g).some((x) => rareWoolOf(x)));
  const scored = pool.map((s) => ({ id: s.id, v: forecastScreen(g, s.id).gainBits + (s.southern ? 1 : 0) })).sort((a, b) => b.v - a.v);
  const max = chasing ? 4 : 1;
  for (const c of scored.slice(0, max)) {
    if (c.v < (chasing ? 0.3 : 0.5) || g.money < RARE_SCREEN_FEE + 60 + feedReserve(g)) break;
    vetScreen(g, c.id);
  }
}

export const blind: Brain = {
  name: "blind",
  cross(g, ewe, ram) {
    const f = forecastCross(g, ewe, ram);
    return {
      trueBlue: f.trueBlue, blue: pColour(f, "blue"), horns: f.horns, learnBits: f.learnBits,
      pOrder: (o) => { const t = orderTarget(o); return pColour(f, t.colour, t.min); },
      rare: f.rare.reduce((a, r) => a + r.p, 0),
      near: Object.fromEntries(RAINBOW.map((fam) => [fam, f.swatches.filter((w) => !w.hidden && w.family === fam).reduce((t, w) => t + w.p, 0)])),
      visible: f.swatches.filter((w) => !w.hidden && w.family !== "white" && w.intensity >= 0.3).reduce((t, w) => t + w.p, 0),
      // The Golden Fleece's rainbow: a lamb at full strength in each family (as forecastGoldenFleece reads the swatches).
      rainbow: Object.fromEntries(RAINBOW.map((fam) => [fam, f.swatches.filter((w) => w.family === fam && w.band === "vivid" && w.intensity >= GOLDEN_MIN_I).reduce((t, w) => t + w.p, 0)])),
    };
  },
  carrier: (g, s) => RARE_LOCI.reduce((a, l) => a + rareCarrierChance(g, s.id, l), 0),
  doses(g, s) {
    return { blue: paint(g, s, "blue"), w: wCopies(g, s), ry: paint(g, s, "red") + paint(g, s, "yellow") };
  },
  vet(g) {
    rareScreens(g);
    if (!g.unlocks.includes("vet") || g.money < VET_FEE + 40 + feedReserve(g)) return;
    const pool = flockSheep(g).filter((s) => canBreed(s, g.season));
    if (g.visitingRam?.season === g.season) pool.push(g.sheep[g.visitingRam.id]!);
    let best: { id: string; locus: string; v: number } | null = null;
    for (const s of pool) for (const [locus, w] of [["blue", 1.5], ["W", 1], ["red", 0.4], ["yellow", 0.4]] as const) {
      const v = forecastVet(g, s.id, locus).gainBits * w;
      if (!best || v > best.v) best = { id: s.id, locus, v };
    }
    if (best && best.v >= 0.6) vetTest(g, best.id, best.locus);
  },
};

const MAX = Number(process.env["MAXS"] ?? 60);
const argSeeds = process.argv.indexOf("--seeds"); // --seeds n works as SEEDS=n
const N = Number((argSeeds >= 0 ? process.argv[argSeeds + 1] : undefined) ?? process.env["SEEDS"] ?? 30);
const FROM = Number(process.env["FROM"] ?? 1); // first seed
const results = [];
for (let i = 0; i < N; i++) results.push(await play(FROM + i, blind, MAX));
if (process.env["OUT"]) (await import("node:fs")).writeFileSync(process.env["OUT"], JSON.stringify(results));
summarise("blind (knowledge-limited)", results, MAX);
for (const line of statsBlock(results, MAX)) console.log(line); // the last lines of stdout: a long run returns only the tail
