/**
 * Story chapters: goals, progress, unlocks and the ending. The last chapter's goal is the Supreme: Golden Fleece at the
 * A&P show (core/golden.ts): the sim judges it on show day and the first win sets `state.ending`; free play after.
 */
import { ACTS, ITEM_TYPES_FOR_CH2, ORDERS_CARRIED, ORDERS_FOR_CH2 } from "./config.js";
import { addLog, seasonLabel } from "./state.js";
import { woolOf } from "./colour.js";
import { arrivesIn, grantUnlock, nextUnlock } from "./pacing.js";
import { TUTORIAL_LAMBS, tutorialActive, tutorialLambs } from "./tutorial.js";
import { upgradeCapBonus } from "./upgrades.js";
import type { ActInfo, ActNumber, GameState } from "./types.js";
import { numberWord } from "./words.js";

/**
 * Orders counted toward chapter index 2: up to ORDERS_CARRIED filled before it began (so earlier orders aren't wasted),
 * plus every order filled since. ORDERS_CARRIED equals ORDERS_FOR_CH2, so two orders filled earlier meet that half on entry.
 */
export function act2Orders(state: GameState): number {
  const before = Math.min(ORDERS_CARRIED, state.actStart.ordersFilled);
  return before + state.stats.ordersFilled - state.actStart.ordersFilled;
}

/** Shearings that must be sold for chapter 1. */
const SHEARINGS_FOR_CH1 = 3;
/** Intensity at which a lamb's colour counts as visible (DESIGN-v3 §10.1 ch1). */
const VISIBLE_COLOUR_INTENSITY = 0.3;
/** A bred lamb (not a founder or a bought-in sheep) whose wool shows colour at I >= 0.3. */
function colourLambBred(state: GameState): boolean {
  return Object.values(state.sheep).some((s) => s.dam !== null && s.phenotype["white"] !== "white" && woolOf(s).intensity >= VISIBLE_COLOUR_INTENSITY);
}

/** A ribbon (1st to 3rd) at the A&P show, in either class. */
function ribbonWon(state: GameState): boolean {
  return (state.stats.showPlaced ?? 0) > 0;
}

function firstWon(state: GameState): boolean {
  return state.stats.fairsWon - state.actStart.fairsWon >= 1;
}

function fantasyFleeceShorn(state: GameState): boolean {
  return state.stats.firstFantasyFleeceSeason !== null;
}

/**
 * Chapter index 2 is the woolshed, and its goal needs the workbench, which the calendar opens (core/pacing.ts). So chapter
 * index 1 ends only once the workbench is open, or opens as this season begins: the chapter and the bench arrive together.
 */
function benchReady(state: GameState): boolean {
  return state.unlocks.includes("craft") || nextUnlock(state) === "craft";
}

/** Chapter index 1's goals are met but the workbench isn't open yet: the season it opens (the next chapter with it), else null. */
export function chapterWaitsUntil(state: GameState): number | null {
  if (state.act !== 1 || !colourLambBred(state) || state.stats.shearingsSold < SHEARINGS_FOR_CH1 || benchReady(state)) return null;
  return arrivesIn(state, "craft");
}

function goalMet(state: GameState, act: ActNumber): boolean {
  switch (act) {
    // In the tutorial the story's first act waits for the coloured lamb (hidden colours!), the third lambing.
    case 0: return state.stats.lambsBorn >= 1 && !(tutorialActive(state) && tutorialLambs(state).length < TUTORIAL_LAMBS.length);
    case 1: return colourLambBred(state) && state.stats.shearingsSold >= SHEARINGS_FOR_CH1 && benchReady(state);
    case 2: return state.stats.itemTypesSold.length >= ITEM_TYPES_FOR_CH2 && act2Orders(state) >= ORDERS_FOR_CH2;
    case 3: return state.stats.bluesBorn >= 1 && ribbonWon(state);
    case 4: return fantasyFleeceShorn(state) && firstWon(state);
    // The Golden Fleece is judged at the show (core/golden.ts), which sets the ending.
    case 5: return state.ending !== null;
  }
}

/** "Two of three <what>" with a capitalised number word ("None of three …" for zero). */
function ofText(n: number, of: number, what: string): string {
  return `${n === 0 ? "none" : numberWord(n)} of ${numberWord(of)} ${what}`.replace(/^./, (c) => c.toUpperCase());
}

function progressOf(state: GameState, act: ActNumber): { text: string; progress: number } {
  switch (act) {
    case 0: return state.stats.lambsBorn ? { text: "Lambs born!", progress: 1 } : { text: "No lambs yet.", progress: 0 };
    case 1: {
      const colour = colourLambBred(state), clips = Math.min(SHEARINGS_FOR_CH1, state.stats.shearingsSold);
      // Both done but the workbench not yet open: say what the next chapter waits for.
      const due = chapterWaitsUntil(state);
      const text = `${colour ? "A coloured lamb" : "No coloured lamb yet"} · ${ofText(clips, SHEARINGS_FOR_CH1, "shearings sold.")}${due !== null ? ` The next chapter begins when the woolshed's workbench opens, in ${seasonLabel(due)}.` : ""}`;
      return { text, progress: ((colour ? 1 : 0) + clips / SHEARINGS_FOR_CH1) / 2 };
    }
    case 2: {
      const kinds = Math.min(ITEM_TYPES_FOR_CH2, state.stats.itemTypesSold.length), orders = Math.min(ORDERS_FOR_CH2, act2Orders(state));
      // Items come from the woolshed's workbench. The chapter begins with it open (benchReady), but a save from before
      // that rule can be here without it: say when it opens.
      const due = arrivesIn(state, "craft");
      const text = `${ofText(kinds, ITEM_TYPES_FOR_CH2, "kinds sold")} · ${ofText(orders, ORDERS_FOR_CH2, "orders filled.")}${due !== null ? ` Items are made at the woolshed's workbench, which opens in ${seasonLabel(due)}.` : ""}`;
      return { text, progress: (kinds / ITEM_TYPES_FOR_CH2 + orders / ORDERS_FOR_CH2) / 2 };
    }
    case 3: {
      const blue = state.stats.bluesBorn > 0, ribbon = ribbonWon(state);
      const text = `${blue ? "A true blue sheep" : "No true blue sheep yet"} · ${ribbon ? "a ribbon!" : "no ribbon yet."}`;
      return { text, progress: ((blue ? 1 : 0) + (ribbon ? 1 : 0)) / 2 };
    }
    case 4: {
      const fleece = fantasyFleeceShorn(state), first = firstWon(state);
      const text = `${fleece ? "A fantasy fleece" : "No fantasy fleece yet"} · ${first ? "a first place!" : "no first place yet."}`;
      return { text, progress: ((fleece ? 1 : 0) + (first ? 1 : 0)) / 2 };
    }
    case 5: {
      const won = state.ending !== null;
      return { text: won ? "The Golden Fleece is yours!" : "Not won yet: the show panel has the checklist.", progress: won ? 1 : 0 };
    }
  }
}

export function actInfo(state: GameState, act: ActNumber): ActInfo {
  const def = ACTS[act]!;
  const endless = act === 5 && state.ending !== null;
  const p = endless ? { text: "The Golden Fleece is yours. Keep farming for the joy of it.", progress: 1 } : progressOf(state, act);
  return {
    act, title: endless ? "Endless pastures" : def.title, line: def.line, who: def.who,
    goalText: endless ? "Keep your rainbow flock happy — and see what else turns up." : def.goalText,
    progressText: p.text, progress: p.progress, unlocks: def.unlocks, flockCap: def.flockCap, endless,
  };
}

export function currentAct(state: GameState): ActInfo {
  return actInfo(state, state.act);
}

/** Counters an act's progress is measured from. */
export type ActBaseline = Pick<GameState["stats"], "ordersFilled" | "fairsWon">;

/**
 * Enter the next act if the current goal is met (at most one per season). Returns the new act's info.
 * `baseline` is the stats at the start of the season just played: orders filled and fairs won during the
 * season in which the new act begins count toward its goal (the report shows them next to the new goal).
 */
export function checkActAdvance(state: GameState, baseline?: ActBaseline): ActInfo | null {
  if (state.act >= 5 || !goalMet(state, state.act)) return null;
  const next = (state.act + 1) as ActNumber;
  enterAct(state, next, baseline);
  return currentAct(state);
}

/**
 * Set the act (also used by debug fast-forward). Progress counts from `baseline` (default: now). In play the
 * act's concepts arrive later, one at a time (core/pacing.ts); `grant` (debug fast-forward only) opens every
 * concept up to this act at once.
 */
export function enterAct(state: GameState, act: ActNumber, baseline?: ActBaseline, opts: { grant?: boolean } = {}): void {
  state.act = act;
  const b = baseline ?? state.stats;
  state.actStart = { season: state.season, ordersFilled: b.ordersFilled, fairsWon: b.fairsWon };
  const def = ACTS[act]!;
  if (opts.grant) {
    // The woolshed's arrival turns auto-sell off in play; a fast-forward fixture keeps the setting it had.
    const auto = state.autoSell;
    for (const a of ACTS) if (a.act <= act) for (const u of a.unlocks) grantUnlock(state, u, { fixture: true });
    if (auto === undefined) delete state.autoSell; else state.autoSell = auto;
  }
  state.flockCap = Math.max(state.flockCap, def.flockCap + upgradeCapBonus(state));
  addLog(state, `“${def.line}”`);
}

/** The Golden Fleece has been won and the ending screen not yet shown. */
export function isEnding(state: GameState): boolean {
  return state.ending !== null && !state.ending.shown;
}

export function markEndingShown(state: GameState): void {
  if (state.ending) state.ending.shown = true;
}

/** The chapter as the player reads it: "Chapter 3 · The woolshed" (or "Endless pastures" after the ending). */
export function chapterLabel(a: Pick<ActInfo, "act" | "title" | "endless">): string {
  return a.endless ? a.title : `Chapter ${a.act + 1} · ${a.title}`;
}
