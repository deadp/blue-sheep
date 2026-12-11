/** The season turn: events, shearing, lambing, the A&P show (and the Golden Fleece), feed, ageing, orders, discoveries, chapters. */
import { mate, sheep3 } from "@blue-sheep/genetics";
import { checkActAdvance } from "./acts.js";
import { judgeGolden, noteRainbow } from "./golden.js";
import { isTrueBlue, woolOf } from "./colour.js";
import { plannedPairings } from "./breeding.js";
import { MAX_AGE, SHEARING_BONUS } from "./config.js";
import { cheapestSheep, removeFromFlock, sheepValue } from "./economy.js";
import { fondWoolMultiplier, fondnessOf, petFeed, seasonCare, welcomeLamb } from "./care.js";
import { seasonBirds } from "./birds.js";
import { flystruckAtShearing, rollFlystrike } from "./fly.js";
import { kakaTip, keaPinch, kiwiForage } from "./birdpowers.js";
import { itemName } from "./craft.js";
import { announceEvent, applyEvent } from "./events.js";
import { refillDemand } from "./demand.js";
import { lotPrice, sellStoreForCash, shearFlock, storeOf } from "./woolstore.js";
import { announceMice, applyMice } from "./mice.js";
import { judgeShow, scheduleShow, showClassesFor } from "./show.js";
import { forecastCross } from "./forecast.js";
import { updateDiscoveries } from "./knowledge.js";
import { generateOrders, settleOrders, shearForOrders } from "./orders.js";
import {
  addLog, addSheep, ageOf, flockSheep, genomeOf, isAdult, isIll, pedigreeOf,
  restockMarket, rngOf, saveRng, seasonLabel, seasonOfYear, species,
} from "./state.js";
import type { CrossForecast, GameState, SeasonReport, Sheep } from "./types.js";
import { feedPerHead, hasUpgrade } from "./upgrades.js";
import { departVisitingRam, offerVisitingRam } from "./visitor.js";
import { tutorialHornsCard, tutorialLambGenome, tutorialLambIndex } from "./tutorial.js";
import { checkPacing } from "./pacing.js";
import { craftPatterns, craftSeason } from "./craft.js";
import { noteRareWools, rareWoolOf } from "./rare.js";

/** Chance of twins for a mating whose lambs would have inbreeding f. */
export function twinChance(f: number): number {
  return Math.max(0.05, 0.25 - f * 0.5);
}

/**
 * Advance one season. Mutates state; deterministic for a given serialized state. `opts.sports: false` switches the lambing's
 * mutations off (the debug fixtures `?act=N` and the UI fixtures play without them, so their states stay what the probes and tests expect).
 */
export function advanceSeason(state: GameState, opts: { sports?: boolean } = {}): SeasonReport {
  const t = state.season;
  const rng = rngOf(state);
  const pairings = plannedPairings(state);
  const forecastsSeen: Record<string, CrossForecast> = {};
  const matings: Record<string, string> = {};
  for (const p of pairings) { forecastsSeen[p.ewe] = forecastCross(state, p.ewe, p.ram); matings[p.ewe] = p.ram; }
  const report: SeasonReport = {
    season: t, endedSeason: t, lambs: [], income: 0, shedBonus: 0, fondBonus: 0, mice: null, miceComing: false, feed: 0, deaths: [], autoSold: [], discoveries: [], orderResults: [],
    newOrders: [], showResults: [], event: null, announced: null, actAdvanced: null, unlocked: null, endingReached: false, messages: [],
    forecastsSeen, matings, rareLambs: [],
  };
  const say = (m: string) => { report.messages.push(m); };
  const wasIll = flockSheep(state).filter((s) => s.ill);
  const baseline = { ordersFilled: state.stats.ordersFilled, fairsWon: state.stats.fairsWon };
  // An older save has no show classes yet: they are worked out now, from the farm as it stands (the show panel showed the same).
  if (state.unlocks.includes("fair") && !state.fair.classes) state.fair.classes = showClassesFor(state, state.fair.nextSeason);

  // 1. Winter event (announced last season).
  const ev = applyEvent(state, rng);
  if (ev) { report.event = ev.record; say(ev.record.text); if (ev.lost) report.deaths.push(state.sheep[ev.lost]!); }

  // 1b. Flystrike (summer): one grown sheep may be struck; the fantail keeps the flies down (core/fly.ts, its own stream).
  report.flystrike = rollFlystrike(state, t);
  if (report.flystrike) say(`Flystrike! Blowflies struck ${state.sheep[report.flystrike]!.name}: its fleece will be spoiled at the autumn shearing.`);

  // 2. Shearing: accepted wool orders first, the rest goes to market.
  const shorn = shearForOrders(state);
  const struck = flystruckAtShearing(state, t);
  if (struck) { shorn.used.add(struck); say(`${state.sheep[struck]!.name}'s fleece was spoiled by flystrike and went to the compost.`); }
  report.orderResults.push(...shorn.results);
  for (const r of shorn.results) say(r.text);
  // The rest of the clip goes through the wool store (spring and autumn only): lots, auto-sold or held.
  const shearing = shearFlock(state, t, shorn.used);
  report.shearing = shearing;
  if (shearing) {
    report.income = shearing.autoCoins + shearing.overflowCoins;
    report.shedBonus = shearing.shedBonus;
    report.fondBonus = shearing.fondBonus;
    if (shearing.lots) say(shearing.auto
      ? `Shearing: ${shearing.lots} fleece${shearing.lots === 1 ? "" : "s"} sold to the wool buyer for ${shearing.autoCoins} coins.`
      : `Shearing: ${shearing.lots} fleece${shearing.lots === 1 ? "" : "s"} washed and put in the store.`);
    if (shearing.overflow) say(`The store was full, so ${shearing.overflow} fleece${shearing.overflow === 1 ? "" : "s"} went straight to the wool buyer for ${shearing.overflowCoins} coins.`);
  }
  // Mice (announced last season) spoil some of the clip and the stored wool; the cat catches most of them.
  const eatersNow = state.flock.length;
  const stored = storeOf(state).reduce((n, l) => n + lotPrice(state, l, 1).coins, 0);
  report.mice = applyMice(state, report.income + stored, eatersNow);
  if (report.mice) {
    report.income -= report.mice.wool; say(report.mice.text);
    state.money -= report.mice.wool; state.stats.coinsEarned -= report.mice.wool;
  }

  // 3. Lambing. A valid planned mating always gives at least one lamb unless the ewe is ill.
  const tutorialCards: Sheep[] = [];
  const ped = pedigreeOf(state);
  for (const p of pairings) {
    const ewe = state.sheep[p.ewe]!, ram = state.sheep[p.ram]!;
    if (!state.flock.includes(ewe.id)) continue;
    if (isIll(ewe, t)) { say(`${ewe.name} was too poorly to lamb this season.`); continue; }
    const f = ped.offspringInbreeding(ewe.id, ram.id);
    // The tutorial pair's first three matings give one lamb each, with a set look (see core/tutorial.ts).
    const tutIndex = tutorialLambIndex(state, ewe.id, ram.id);
    const tutorialLamb = tutIndex >= 0;
    const litter = tutorialLamb ? 1 : rng.chance(twinChance(f)) ? 2 : 1;
    const born: Sheep[] = [];
    for (let i = 0; i < litter; i++) {
      // Sports (DESIGN-v3 §4): each fantasy gene can mutate in a gamete, mu = 0.001 per lamb. Not in the tutorial's set lambs.
      const draw = () => mate(genomeOf(ewe), genomeOf(ram), species.map, rng, tutorialLamb || opts.sports === false ? {} : sheep3.SPORTS);
      const genome = tutorialLamb ? tutorialLambGenome(draw, tutIndex) : draw();
      const lamb = addSheep(state, rng, {
        sex: rng.chance(0.5) ? "ewe" : "ram", born: t + 1, dam: ewe.id, sire: ram.id, genome, inbreeding: f, origin: "bred",
      });
      state.flock.push(lamb.id);
      welcomeLamb(state, lamb, ewe.id, t + 1);
      report.lambs.push(lamb);
      // A surprise lamb: it shows a rare wool (the first of its kind gets Old Tom's line in the report).
      const rare = rareWoolOf(lamb);
      if (rare) {
        const seen = (state.rareSeen ??= {});
        report.rareLambs!.push({ id: lamb.id, wool: rare, first: seen[rare] === undefined, expected: forecastsSeen[ewe.id]?.rare.find((x) => x.id === rare)?.p ?? 0 });
        seen[rare] ??= t + 1;
      }
      born.push(lamb);
      if (tutIndex === 1) tutorialCards.push(lamb);
      state.stats.lambsBorn += 1;
      if (isTrueBlue(lamb)) {
        state.stats.bluesBorn += 1;
        if (!state.achievements.includes("blue")) {
          state.achievements.push("blue");
          say(`${lamb.name} is TRUE BLUE! The first true blue lamb on the farm.`);
        }
      }
    }
    say(litter === 2
      ? `${ewe.name} had twins by ${ram.name}: ${born.map((b) => b.name).join(" and ")}.`
      : `${ewe.name} had a ${woolOf(born[0]!).word} ${born[0]!.sex} lamb by ${ram.name}: ${born[0]!.name}.`);
    if (f >= 0.125) say(`${born.map((b) => b.name).join(" and ")} ${born.length > 1 ? "are" : "is"} a little small — the parents are close kin.`);
  }

  // 3b. The rainbow over the year: note every sheep standing for a rainbow colour (lambs just born included).
  noteRainbow(state);

  // 4. The A&P show: both classes judged (lambs born this season are on the farm, the woolshed hasn't run yet).
  if (state.unlocks.includes("fair")) {
    if (t === state.fair.nextSeason) {
      const golden = state.fair.golden; // judging the classes sets next year's show, which clears the entry
      const hadEnding = state.ending !== null;
      report.showResults = judgeShow(state, rng);
      for (const r of report.showResults) say(r.text);
      // The Supreme: Golden Fleece (core/golden.ts): deterministic, judged on the farm as it stands on show day. The first win ends the story.
      report.golden = judgeGolden(state, golden);
      if (report.golden) say(report.golden.text);
      report.endingReached = !hadEnding && state.ending !== null;
    } else if (t > state.fair.nextSeason) {
      scheduleShow(state, t + 1);
    }
  }

  // 5. Feed. Coins never go below zero: the trader takes the cheapest sheep instead.
  const perHead = feedPerHead(t) * (ev?.feedMultiplier ?? 1);
  const newborn = new Set(report.lambs.map((l) => l.id));
  const eaters = () => state.flock.filter((id) => !newborn.has(id)).length;
  // The dogs and the cat eat too; mice (if any came) eat into the hay.
  const extraFeed = (report.mice?.feed ?? 0) + petFeed(state);
  const due = () => eaters() * perHead + extraFeed;
  if (state.money < due()) {
    const lots = sellStoreForCash(state, due());
    if (lots.sold) { report.income += lots.coins; say(`Feed was due, so ${lots.sold} stored fleece${lots.sold === 1 ? " was" : "s were"} sold to the wool buyer for ${lots.coins} coins.`); }
  }
  while (state.money < due()) {
    const s = cheapestSheep(state, newborn) ?? cheapestSheep(state);
    if (!s) break;
    const price = sheepValue(s, state.season);
    removeFromFlock(state, s.id);
    state.money += price;
    report.autoSold.push({ id: s.id, name: s.name, price, reason: "feed" });
    say(`There wasn't enough for feed, so the trader took ${s.name} for ${price} coins.`);
  }
  report.feed = Math.min(state.money, eaters() * perHead + extraFeed);
  state.money -= report.feed;

  // 5b. The woolshed: each job does a stage's work (draws from the RNG only when a job finishes).
  let crafted = craftSeason(state, rng, t);

  // 6. Ageing. The wool meters refill toward next season's targets.
  refillDemand(state, t + 1);
  state.season = t + 1;
  noteRainbow(state); // the new season's flock (a new year starts the rainbow afresh)
  // The kiwi (Phase 9) forages in spring: a free rare-gene screen on the sheep the records know least about.
  const kiwiFound = kiwiForage(state);
  if (kiwiFound) say(`The kiwi foraged under ${state.sheep[kiwiFound]!.name} in the night: the vet has its rare genes on record now.`);
  // A wary kea (Phase 9) may pinch a small item.
  const pinched = keaPinch(state);
  if (pinched) say(`The kea made off with your ${itemName(pinched.kind).toLowerCase()}.`);
  // The kākā (Phase 9) brings its tip for the season that begins.
  report.kakaTip = kakaTip(state);
  if (report.kakaTip) say(`The kākā is back from the village: ${itemName(report.kakaTip).toLowerCase()} will sell for a little more this season.`);
  report.season = state.season;
  for (const s of flockSheep(state)) {
    if (ageOf(s, state.season) >= MAX_AGE) {
      removeFromFlock(state, s.id);
      report.deaths.push(s);
      say(`${s.name} passed away peacefully of old age.`);
    }
  }

  // 7. Room: the flock may not stay over its cap.
  while (state.flock.length > state.flockCap) {
    const s = cheapestSheep(state)!;
    const price = sheepValue(s, state.season);
    removeFromFlock(state, s.id);
    state.money += price;
    report.autoSold.push({ id: s.id, name: s.name, price, reason: "room" });
    say(`There wasn't room for everyone, so the trader took ${s.name} for ${price} coins.`);
  }

  // 7b. Fondness fades for animals left alone for a while; then native birds come, leave or come back (no rng).
  seasonCare(state, t);
  report.birdNews = seasonBirds(state, t);
  for (const b of report.birdNews) say(b.text);

  // 8. Plans resolve; last season's invalids are well again.
  state.plans = {};
  for (const s of wasIll) { s.ill = false; if (state.flock.includes(s.id)) say(`${s.name} is feeling better.`); }

  // 9. Orders: hand over matching sheep, fail overdue ones.
  const settled = settleOrders(state);
  report.orderResults.push(...settled);
  for (const r of settled) say(r.text);

  // 10. What did we learn?
  report.discoveries = updateDiscoveries(state);
  for (const l of tutorialCards) { const c = tutorialHornsCard(state, l); if (c) report.discoveries.unshift(c); }

  // 11. Chapters (the ending was judged at the show).
  report.actAdvanced = checkActAdvance(state, baseline);
  if (report.actAdvanced) say(`“${report.actAdvanced.line}”`);

  // 11b. At most one new concept arrives with the new season (core/pacing.ts).
  report.unlocked = checkPacing(state);
  crafted = craftPatterns(state, crafted);
  report.crafted = crafted;

  // 12. Visitors, events, market, new orders for the new season.
  departVisitingRam(state);
  if (state.unlocks.includes("visitor") && seasonOfYear(state.season) === 0) offerVisitingRam(state, rng);
  report.announced = announceEvent(state, rng);
  if (report.announced) say(report.announced.text);
  report.miceComing = announceMice(state, rng);
  restockMarket(state, rng);
  noteRareWools(state); // the market and the visitor count as seen too
  report.newOrders = generateOrders(state, rng);

  saveRng(state, rng);
  addLog(state, `${seasonLabel(state.season)}: ${report.lambs.length} lamb(s), +${report.income} coins from wool, ${report.feed} on feed.`);
  for (const m of report.messages) addLog(state, m);
  return report;
}

export function renameSheep(state: GameState, id: string, name: string): void {
  const s = state.sheep[id];
  if (!s || (!state.flock.includes(id) && !state.market.includes(id))) throw new Error("I can't find that sheep.");
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 24);
  if (!clean) throw new Error("A sheep needs a name.");
  const old = s.name;
  s.name = clean;
  addLog(state, `${old} is now called ${clean}.`);
}
