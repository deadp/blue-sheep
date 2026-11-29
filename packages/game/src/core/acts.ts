/**
 * The story's six chapters (DESIGN-v3 §10.1): goals, progress, what each opens, and the ending. The field is still `state.act`
 * (core index 0-5, the design's ch0-ch5); everything the player reads says "Chapter N+1".
 *
 *   0 The old farm            first lambs (in the tutorial: the third lambing, the coloured lamb)
 *   1 Hidden colours          a farm-bred lamb showing a colour at I >= CH1_COLOUR_I, and wool sold from CH1_SHEARINGS shearings
 *   2 The woolshed            CH2_ITEM_KINDS different items sold, and CH2_ORDERS orders filled since the chapter began
 *   3 True blue               a true-blue sheep (bred, or in the flock), and a ribbon (1st-3rd) at the A&P show
 *   4 Fresh blood, rare wool  a rare-wool fleece shorn, and a first place in any show class since the chapter began
 *   5 The Golden Fleece       win the Supreme: Golden Fleece (core/golden.ts): the ending, then free play
 */
import { CH1_COLOUR_I, CH1_SHEARINGS, CH2_ITEM_KINDS, CH2_ORDERS, CHAPTERS, LAST_CHAPTER } from "./config.js";
import { addLog, flockSheep } from "./state.js";
import { isTrueBlue, woolOf } from "./colour.js";
import { grantUnlock } from "./pacing.js";
import { TUTORIAL_LAMBS, tutorialActive, tutorialLambs } from "./tutorial.js";
import { upgradeCapBonus } from "./upgrades.js";
import { shearingsSold } from "./woolstore.js";
import type { ActInfo, ActNumber, GameState, Sheep } from "./types.js";
import { numberWord } from "./words.js";

const cap = (t: string) => t.replace(/^./, (c) => c.toUpperCase());

/** Chapter 1: a farm-bred lamb (alive or not) that shows a colour at CH1_COLOUR_I or more. */
export function colourLamb(state: GameState): Sheep | null {
  for (const s of Object.values(state.sheep)) {
    if (s.origin !== "bred") continue;
    const w = woolOf(s);
    if (w.family !== "white" && w.intensity >= CH1_COLOUR_I) return s;
  }
  return null;
}

/** Different items sold from the woolshed so far. */
export function itemKindsSold(state: GameState): number {
  return Object.keys(state.stats.itemsSold ?? {}).length;
}

/** Orders filled since the current chapter began (the season it began in counts). */
export function chapterOrders(state: GameState): number {
  return state.stats.ordersFilled - state.actStart.ordersFilled;
}

/** First places at the show since the current chapter began. */
export function chapterFirsts(state: GameState): number {
  return state.stats.fairsWon - state.actStart.fairsWon;
}

/** A true-blue sheep: one has been bred on the farm, or one is in the flock (bought in counts). */
export function hasTrueBlue(state: GameState): boolean {
  return state.stats.bluesBorn > 0 || flockSheep(state).some(isTrueBlue);
}

interface Part { done: boolean; frac: number; text: string }

function parts(state: GameState, act: ActNumber): Part[] {
  switch (act) {
    case 0: {
      // In the tutorial the story's first chapter waits for the coloured lamb (hidden colours!), the third lambing.
      const done = state.stats.lambsBorn >= 1 && !(tutorialActive(state) && tutorialLambs(state).length < TUTORIAL_LAMBS.length);
      return [{ done, frac: done ? 1 : 0, text: state.stats.lambsBorn ? "Lambs born!" : "No lambs yet." }];
    }
    case 1: {
      const lamb = colourLamb(state), n = Math.min(CH1_SHEARINGS, shearingsSold(state));
      return [
        { done: !!lamb, frac: lamb ? 1 : 0, text: lamb ? `${lamb.name} shows ${woolOf(lamb).word}.` : "No coloured lamb yet." },
        { done: n >= CH1_SHEARINGS, frac: n / CH1_SHEARINGS, text: `wool from ${numberWord(n)} of ${numberWord(CH1_SHEARINGS)} shearings sold.` },
      ];
    }
    case 2: {
      const k = Math.min(CH2_ITEM_KINDS, itemKindsSold(state)), o = Math.min(CH2_ORDERS, chapterOrders(state));
      return [
        { done: k >= CH2_ITEM_KINDS, frac: k / CH2_ITEM_KINDS, text: `${numberWord(k)} of ${numberWord(CH2_ITEM_KINDS)} kinds of item sold.` },
        { done: o >= CH2_ORDERS, frac: o / CH2_ORDERS, text: `${numberWord(o)} of ${numberWord(CH2_ORDERS)} orders filled.` },
      ];
    }
    case 3: {
      const blue = hasTrueBlue(state), ribbon = (state.stats.showPlaced ?? 0) > 0;
      return [
        { done: blue, frac: blue ? 1 : 0, text: blue ? "A true blue sheep!" : "No true blue sheep yet." },
        { done: ribbon, frac: ribbon ? 1 : 0, text: ribbon ? "a ribbon from the show." : "no ribbon yet." },
      ];
    }
    case 4: {
      const fleece = (state.stats.firstFantasyFleece ?? null) !== null, first = chapterFirsts(state) > 0;
      return [
        { done: fleece, frac: fleece ? 1 : 0, text: fleece ? "A rare fleece shorn!" : "No rare fleece shorn yet." },
        { done: first, frac: first ? 1 : 0, text: first ? "a first place at the show." : "no first place yet." },
      ];
    }
    case 5: {
      const won = state.ending !== null;
      return [{ done: won, frac: won ? 1 : 0, text: won ? "The Golden Fleece is yours!" : "Not won yet." }];
    }
  }
}

function goalMet(state: GameState, act: ActNumber): boolean {
  return parts(state, act).every((p) => p.done);
}

export function actInfo(state: GameState, act: ActNumber): ActInfo {
  const def = CHAPTERS[act]!;
  const endless = act === LAST_CHAPTER && state.ending !== null;
  const ps = parts(state, act);
  const text = endless ? "The Golden Fleece is yours. Keep farming for the joy of it." : cap(ps.map((p) => p.text).join(" · "));
  const progress = endless ? 1 : ps.reduce((t, p) => t + p.frac, 0) / ps.length;
  return {
    act, title: endless ? "Endless pastures" : def.title, line: def.line, who: def.who,
    goalText: endless ? "Keep your rainbow flock happy — and see what else turns up." : def.goalText,
    progressText: text, progress, unlocks: def.unlocks, flockCap: def.flockCap, endless,
  };
}

export function currentAct(state: GameState): ActInfo {
  return actInfo(state, state.act);
}
export const currentChapter = currentAct;

/** Counters a chapter's progress is measured from. */
export type ActBaseline = Pick<GameState["stats"], "ordersFilled" | "fairsWon">;

/**
 * Enter the next chapter if the current goal is met (at most one per season). Returns the new chapter's info.
 * `baseline` is the stats at the start of the season just played: orders filled and first places won during the
 * season in which the new chapter begins count toward its goal (the report shows them next to the new goal).
 */
export function checkActAdvance(state: GameState, baseline?: ActBaseline): ActInfo | null {
  if (state.act >= LAST_CHAPTER || !goalMet(state, state.act)) return null;
  const next = (state.act + 1) as ActNumber;
  enterAct(state, next, baseline);
  return currentAct(state);
}

/**
 * Set the chapter (also used by the debug fast-forward). Progress counts from `baseline` (default: now). In play the
 * chapter's concepts arrive later, one at a time (core/pacing.ts); `grant` (debug fast-forward only) opens every
 * concept up to this chapter at once.
 */
export function enterAct(state: GameState, act: ActNumber, baseline?: ActBaseline, opts: { grant?: boolean } = {}): void {
  state.act = act;
  const b = baseline ?? state.stats;
  state.actStart = { season: state.season, ordersFilled: b.ordersFilled, fairsWon: b.fairsWon };
  const def = CHAPTERS[act]!;
  if (opts.grant) {
    // The woolshed's arrival turns auto-sell off in play; a fast-forward fixture keeps the setting it had.
    const auto = state.autoSell;
    for (const a of CHAPTERS) if (a.act <= act) for (const u of a.unlocks) grantUnlock(state, u, { fixture: true });
    if (auto === undefined) delete state.autoSell; else state.autoSell = auto;
  }
  state.flockCap = Math.max(state.flockCap, def.flockCap + upgradeCapBonus(state));
  addLog(state, `${cap(def.who)}: “${def.line}”`);
}
export const enterChapter = enterAct;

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
