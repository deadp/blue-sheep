/** Debug fast-forward for `?act=N`: a real game played with a greedy policy, then nudged into chapter N (core index 0-5). */
import {
  ACTS, LESSONS, RARE_IDS, giftFleece, enterAct, grantUnlock, hireVisitingRam, enterFair, makeLot, newGame, plantRareSheep, seasonOfYear,
  plantGoldenFixture, showSheepEntrants,
  updateDiscoveries, updatePatterns, type RareId,
  BIRD_IDS, BIRD_START, type BirdId,
  type ActNumber, type GameState, type SeasonReport,
} from "./core/index.js";
import { greedySeason } from "./ui/fixtures.js";

export interface FastForward { state: GameState; report: SeasonReport | null }

/**
 * Deterministic for a seed. Plays a few greedy seasons so the flock has lambs, pedigree, orders and
 * (from chapter index 3) A&P show history, entering each chapter on the way so its panels have something to show.
 * `act` is the core index (the design's ch0-ch5, "Chapter N+1" to the player); larger values mean the last chapter.
 * `golden`: the Golden Fleece fixture, one show away from winning (a rainbow, a Signature knit, and a rare-wool sheep with its
 * fleece in the store: steel unless `rare` names others).
 */
export function fastForward(seed: number, act: number, rare?: string, golden = false): FastForward {
  const target = Math.max(0, Math.min(ACTS.length - 1, Math.floor(Number.isFinite(act) ? act : 0))) as ActNumber;
  const s = newGame(seed);
  if (target === 0) return { state: s, report: null };
  let r: SeasonReport = greedySeason(s);
  for (let i = 0; i < 4; i++) r = greedySeason(s);
  if (s.act < 1) enterAct(s, 1, undefined, { grant: true });
  else for (const u of ACTS[1]!.unlocks) grantUnlock(s, u, { fixture: true });
  for (let a = 2; a <= target; a++) {
    if (s.act < a) enterAct(s, a as ActNumber, undefined, { grant: true });
    else for (const u of ACTS[a]!.unlocks) grantUnlock(s, u, { fixture: true });
    r = greedySeason(s);
    if (a === 3) {
      r = greedySeason(s);
      const eligible = showSheepEntrants(s)[0]?.sheep.id;
      if (eligible && !s.fair.entry) { try { enterFair(s, eligible); } catch { /* not open */ } }
    }
    if (a === 4) {
      for (let i = 0; i < 4 && seasonOfYear(s.season) !== 0; i++) r = greedySeason(s);
      if (s.visitingRam && s.money >= s.visitingRam.fee) { try { hireVisitingRam(s); } catch { /* ignore */ } }
    }
  }
  // The woolshed has Old Tom's spare fleece to start with (fixtures keep the store's auto-sell as it was).
  if (s.unlocks.includes("craft") && !(s.store ?? []).length) giftFleece(s);
  // `?rare=steel` (or "steel,cloud"; "all"): a grown sheep showing that rare wool, its carrier parents on record, and one
  // of its fleeces in the store (so a job in that wool can be queued).
  const wanted = (rare === "all" ? RARE_IDS : (rare ?? (golden ? "steel" : "")).split(",")).filter((x): x is RareId => (RARE_IDS as string[]).includes(x));
  for (const id of wanted) {
    const sheep = plantRareSheep(s, id);
    if (s.unlocks.includes("craft")) (s.store ??= []).push(makeLot(s, sheep, s.season));
  }
  if (wanted.length) { updatePatterns(s); updateDiscoveries(s); }
  // Planted sheep never push the fixture over its cap (the trader would take one at the next sleep).
  s.flockCap = Math.max(s.flockCap, s.flock.length);
  // `?golden=1`: a full rainbow (one grown sheep per colour) and a Signature knit, for the Golden Fleece checklist.
  // With the rare sheep's fleece in the store, that is all three pieces; coins for the feed so no stored fleece is sold for it, and no
  // accepted colour order that could take a rainbow sheep away before the show.
  if (golden) {
    plantGoldenFixture(s); updatePatterns(s); updateDiscoveries(s);
    s.money = Math.max(s.money, 600);
    for (const id of [...s.acceptedOrders]) { const o = s.orders.find((x) => x.id === id); if (o && o.kind !== "item") { o.status = "open"; s.acceptedOrders = s.acceptedOrders.filter((x) => x !== id); } }
  }
  // The bush edge's plantings that belong to the chapter (Phase 9: they bring the tūī and the kākā), so fixtures keep their bush.
  for (const [u, at] of [["bushI", 2], ["bushII", 3]] as const) if (s.act >= at && !(s.upgrades ?? []).includes(u)) (s.upgrades ??= []).push(u);
  // Everything up to chapter N at once, without lessons (a lesson started on the way is dropped).
  s.lesson = null;
  s.lessonsDone = LESSONS.filter((l) => s.unlocks.includes(l.id)).map((l) => l.id);
  return { state: s, report: r };
}

/** The `?bird=` fixture: these native birds on the farm ("all" for every one), at their start fondness, conditions or not. */
export function plantBirds(s: GameState, which: string): void {
  const ids = (which === "all" ? BIRD_IDS : which.split(",")).filter((x): x is BirdId => (BIRD_IDS as string[]).includes(x));
  for (const id of ids) {
    (s.birds ??= {})[id] = { here: true, low: 0 };
    (s.care ??= {})[id] ??= { level: BIRD_START, greeted: -1, treated: -1, cared: s.season };
  }
}
