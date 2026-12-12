/**
 * The flock list (the HUD's button beside the sheep counter): every sheep on the farm in one place, so planning a mating doesn't
 * mean catching a wandering sheep (agent playtest run 1). Grown ewes, then grown rams, then lambs; each row opens the sheep's card,
 * and a sheep that can breed this season has its "Find a mate" right on the row.
 */
import { canBreed, isAdult, isIll, woolOf, type GameState, type Sheep } from "../core/index.js";
import { ageWords, esc, sexMark, woolSwatch } from "./util.js";
import { btn, head, icon, tag } from "./felt/index.js";
import type { View } from "./view.js";

function row(state: GameState, s: Sheep): string {
  const planned = s.sex === "ewe"
    ? (state.plans[s.id] ? [state.plans[s.id]!] : [])
    : Object.entries(state.plans).filter(([, r]) => r === s.id).map(([e]) => e);
  const status = [
    planned.length ? tag(`with ${planned.map((id) => esc(state.sheep[id]?.name ?? "?")).join(", ")}`, { icon: "rings", tone: "sage", title: "Mating planned" }) : "",
    isIll(s, state.season) ? tag("poorly", { icon: "warn", tone: "rose" }) : "",
  ].join("");
  const breed = canBreed(s, state.season);
  return `<li class="fl-row" data-flock-row="${esc(s.id)}">
    <button class="fl-who" data-sheep="${esc(s.id)}" title="Open ${esc(s.name)}'s card">
      ${woolSwatch(s)}
      <span class="fl-name"><span class="nm">${esc(s.name)}</span>${sexMark(s)}</span>
      <span class="fl-meta meta">${esc(woolOf(s).word)} · ${esc(ageWords(state, s))}</span>
    </button>
    <span class="fl-tags">${status}</span>
    ${breed ? btn("Find a mate", { kind: "ghost", cls: "small", icon: "rings", data: { findmate: s.id } }) : ""}
  </li>`;
}

export function flockHtml(state: GameState, _view: View): string {
  const flock = state.flock.map((id) => state.sheep[id]).filter((s): s is Sheep => !!s);
  const grown = (sex: "ewe" | "ram") => flock.filter((s) => s.sex === sex && isAdult(s, state.season));
  const lambs = flock.filter((s) => !isAdult(s, state.season));
  const group = (title: string, ic: "sheep" | "ram" | "sprout", xs: Sheep[]) =>
    xs.length ? `<h3 class="fl-h">${icon(ic, "inl")} ${esc(title)} <span class="meta">${xs.length}</span></h3><ul class="plain fl-list">${xs.map((s) => row(state, s)).join("")}</ul>` : "";
  const room = Math.max(0, state.flockCap - flock.length);
  return `${head("sheep", "Your flock", 2)}
    <p class="meta">${flock.length} sheep, room for ${room === 0 ? "no more" : room === 1 ? "one more" : `${room} more`}. Pick one to open its card.</p>
    ${flock.length ? "" : `<p>Your fields are empty. The market has sheep for sale.</p>`}
    ${group("Ewes", "sheep", grown("ewe"))}
    ${group("Rams", "ram", grown("ram"))}
    ${group("Lambs", "sprout", lambs)}`;
}
