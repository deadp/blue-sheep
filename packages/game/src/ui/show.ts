/**
 * The A&P show panel (DESIGN-v3 §10.3; it replaced the village fair): this year's two classes, each with your best entrants
 * and their odds against the expected field (Decide → Forecast → Commit), the Supreme: Golden Fleece (§10.2, the last chapter:
 * checklist, forecast and the entry for the collection) and past shows. Words and meters; percentages only with the "numbers" unlock.
 */
import {
  CRAFT_CLASS_ITEMS, FAIR_PRIZES, GOLDEN_KNIT_Q, classBlurb, classLabel, craftClass, craftOn, forecastGoldenFleece, goldenFleeceStatus, itemName, oddsLabel,
  qualityWord, rareDef, starsOf, rareWoolsOf, resultLabel, seasonLabel, sheepClass, showItemEntrants, showSheepEntrants, breedFractions, breedLine, fleeceWords, woolOf,
  type CraftClassId, type GameState, type ShowClass, type Sheep,
} from "../core/index.js";
import { starsHtml } from "./craft.js";
import { chip, esc, has, hex, numbersOn, oddsMeter, oddsScale, pips, portrait, rareTagFor, swatch, traitWords } from "./util.js";
import { btn, head, icon, more, nm, tag } from "./felt/index.js";
import type { View } from "./view.js";

const FAMILY_HEX: Record<string, string> = { red: "red", orange: "orange", yellow: "yellow", green: "green", blue: "blue", purple: "purple" };

function oddsCell(state: GameState, pWin: number, pPlace: number): string {
  return `<div class="f-odds"><div class="f-odd"><span class="f-lbl">${icon("rosette", "inl")} Win</span> ${pips(state, pWin, `First place: ${oddsLabel(pWin)}`, true)}</div><div class="f-odd"><span class="f-lbl">${icon("star", "inl")} Top 3</span> ${pips(state, pPlace, `Top three: ${oddsLabel(pPlace)}`, true)}</div></div>`;
}

function classHead(c: ShowClass, entry: string): string {
  const sw = c.id === "colour" ? swatch(hex(FAMILY_HEX[c.family ?? ""] ?? "white"), "big") : icon(c.kind === "sheep" ? "sheep" : "yarn", "lg");
  return `<div class="sc-head">${sw}<div class="sc-title"><b class="big">${esc(classLabel(c))}</b><div class="meta">${esc(classBlurb(c))}</div></div>
    <div class="f-entry"><span class="lbl">Entry</span> ${entry}</div></div>`;
}

/** The trait the judge looks at, in words, for a sheep row. */
function sheepTrait(state: GameState, c: ShowClass, s: Sheep): string {
  const t = traitWords(state, s);
  const pick = (label: string) => t.find((x) => x.label === label)?.text;
  if (c.id === "fine") return pick("Wool") ?? "";
  if (c.id === "longwool") return fleeceWords(s, numbersOn(state)).short;
  if (c.id === "rare") return rareWoolsOf(s).map((w) => rareDef(w)?.name ?? w).join(", ");
  if (c.id === "breed") return breedLine(breedFractions(state, s.id));
  return woolOf(s).word;
}

function sheepSection(state: GameState, view: View): string {
  const c = sheepClass(state);
  const list = showSheepEntrants(state);
  const entry = state.fair.entry ? state.sheep[state.fair.entry] : undefined;
  const row = ({ sheep: s, f }: (typeof list)[number], i: number) => {
    const on = entry?.id === s.id;
    return `<div class="fair-row ${on ? "on" : ""}" data-show-sheep="${esc(s.id)}" title="${esc(f.text)}">
      ${portrait(view, s, "sm")}
      <div class="f-name">${chip(state, s)}<div class="meta">${esc(sheepTrait(state, c, s))}</div></div>
      ${oddsCell(state, f.pWin, f.pPlace)}
      <div class="f-act">${on ? btn("Withdraw", { kind: "ghost", data: { enter: "none" } }) : btn("Enter", { kind: i === 0 && !entry ? "primary" : "secondary", data: { enter: s.id }, title: f.text })}</div>
    </div>`;
  };
  const top = list.filter((x, i) => i < 3 || x.sheep.id === entry?.id);
  const rest = list.filter((x) => !top.includes(x));
  const rows = top.map(row).join("") + (rest.length ? more("fair-rest", `Other sheep (${rest.length})`, `<div class="fair-rows">${rest.map((x, i) => row(x, i + 3)).join("")}</div>`) : "");
  const none = c.id === "colour" ? `No grown ${esc(c.family ?? "")} sheep in the flock for this one.` : c.id === "breed" ? "No grown sheep of that breed for this one." : c.id === "rare" ? "No grown sheep with a rare wool yet." : "No sheep will be grown up in time.";
  return `<section class="show-class" data-show-class="sheep" data-class-id="${esc(c.id)}">
    ${classHead(c, entry ? chip(state, entry) : `<span class="meta">none yet</span>`)}
    ${rows ? `<div class="fair-rows">${rows}</div>` : `<p class="meta">${none}</p>`}
  </section>`;
}

function craftSection(state: GameState, _view: View): string {
  const c = craftClass(state);
  const list = showItemEntrants(state);
  const entry = state.fair.item != null ? list.find((x) => x.item.id === state.fair.item)?.item : undefined;
  const row = ({ item: it, f }: (typeof list)[number], i: number) => {
    const on = entry?.id === it.id;
    return `<div class="fair-row item-row ${on ? "on" : ""}" data-show-item="${it.id}" title="${esc(f.text)}">
      ${swatch(it.hex, "big")}
      <div class="f-name"><b>${esc(itemName(it.kind))}</b> ${starsHtml(it.stars)}<div class="meta">${esc(qualityWord(it.stars))}${numbersOn(state) ? ` · quality ${it.q}` : ""} · ${esc(it.word)} wool${it.ribbon ? " · ribbon" : ""}</div>${rareTagFor(it.fantasy)}</div>
      ${oddsCell(state, f.pWin, f.pPlace)}
      <div class="f-act">${on ? btn("Withdraw", { kind: "ghost", data: { enteritem: "none" } }) : btn("Enter", { kind: i === 0 && !entry ? "primary" : "secondary", data: { enteritem: String(it.id) }, title: f.text })}</div>
    </div>`;
  };
  const top = list.filter((x, i) => i < 3 || x.item.id === entry?.id);
  const rest = list.filter((x) => !top.includes(x));
  const rows = top.map(row).join("") + (rest.length ? more("show-items-rest", `Other pieces (${rest.length})`, `<div class="fair-rows">${rest.map((x, i) => row(x, i + 3)).join("")}</div>`) : "");
  const kinds = CRAFT_CLASS_ITEMS[c.id as CraftClassId].map((k) => itemName(k).toLowerCase());
  const none = craftOn(state)
    ? `<p class="meta">No ${esc(kinds.length > 1 ? kinds.slice(0, -1).join(", ") + " or " + kinds[kinds.length - 1] : kinds[0]!)} in the shed yet. Make some before the show. ${btn("Woolshed", { kind: "ghost", icon: "yarn", cls: "inline", data: { open: "woolshed" } })}</p>`
    : `<p class="meta">The woolshed isn't open yet, so there's nothing to enter.</p>`;
  const entryHtml = entry ? `<span class="chip">${swatch(entry.hex, "chip-sw")}<span class="nm">${esc(itemName(entry.kind))}</span></span>` : `<span class="meta">none yet</span>`;
  return `<section class="show-class" data-show-class="craft" data-class-id="${esc(c.id)}">
    ${classHead(c, entryHtml)}
    ${rows ? `<div class="fair-rows">${rows}</div>` : none}
  </section>`;
}

/** The Supreme: Golden Fleece checklist with swatches, and the odds the collection is complete by the show. */
export function goldenHtml(state: GameState): string {
  const g = goldenFleeceStatus(state);
  if (!g.open) return "";
  const tick = (ok: boolean) => `<span class="gf-tick ${ok ? "ok" : ""}">${icon(ok ? "check" : "minus", "inl")}</span>`;
  const sws = g.rainbow.map((r) => {
    const s = r.sheep ? state.sheep[r.sheep] : undefined;
    // a sheep that stood for the colour earlier this year still counts (the rainbow is judged over the year)
    const was = s && r.gone ? " (earlier this year)" : "";
    return `<span class="gf-sw ${s ? "on" : ""}${r.gone ? " gone" : ""}" data-family="${esc(r.family)}" data-has="${s ? 1 : 0}" title="${esc(s ? `${r.family}: ${s.name}${was}` : `${r.family}: not yet`)}">${swatch(hex(FAMILY_HEX[r.family]!), `big ${s ? "" : "missing"}`)}<span class="gf-nm">${s ? nm(esc(s.name)) : "?"}${r.gone ? `<small class="meta"> this year</small>` : ""}</span></span>`;
  }).join("");
  const have = g.rainbow.filter((r) => r.sheep).length;
  const rs = g.rare.sheep ? state.sheep[g.rare.sheep] : undefined;
  const rd = g.rare.wool ? rareDef(g.rare.wool) : undefined;
  const rareLine = g.rare.met ? `${esc(rs?.name ?? "")} shows ${esc(rd?.name.toLowerCase() ?? "")}, with a fleece of it this year.`
    : rs ? `${esc(rs.name)} shows ${esc(rd?.name.toLowerCase() ?? "")}. Keep a fleece of it in the store.` : "A sheep showing a rare wool, and a fleece of it.";
  const need = starsOf(GOLDEN_KNIT_Q);
  const knitLine = g.knit.met ? `Made ${starsHtml(starsOf(g.knit.q!))}. Ka pai!` : g.knit.q !== null ? `Yours is ${starsHtml(starsOf(g.knit.q))}: it needs ${starsHtml(need)} or better.` : `Not made yet: it needs ${starsHtml(need)} or better.`;
  const f = forecastGoldenFleece(state);
  // Decide → Forecast → Commit: the entry keeps the forecast seen at that moment, and the report quotes it next to the result.
  const entry = state.fair.golden;
  const won = !!state.ending;
  const ctl = entry
    ? `<div class="f-entry" data-golden-entry="1">${tag("Entered", { icon: "check", tone: "sage" })} ${btn("Withdraw", { kind: "ghost", cls: "small", data: { entergolden: "0" } })}</div>`
    : `<div class="f-entry" data-golden-entry="0">${btn(won ? "Enter again" : "Enter the collection", { kind: g.met ? "primary" : "secondary", icon: "sparkle", data: { entergolden: "1" }, title: f.text })}</div>`;
  const seen = entry ? `<div class="meta" data-golden-entered>When you entered (${esc(seasonLabel(entry.season))}) the forecast said: ${esc(entry.seen.text)}</div>` : "";
  return `<section class="golden" data-golden data-pieces="${g.pieces}" data-entered="${entry ? 1 : 0}">
    <div class="sc-head">${icon("sparkle", "lg")}<div class="sc-title"><b class="big">Supreme: Golden Fleece</b><div class="meta">Bring all three on show day. No judge's roll for this one.${won ? " You've won it once already." : ""}</div></div>
      ${ctl}</div>
    <ul class="plain golden-list">
      <li data-golden-piece="rainbow" data-met="${g.rainbowMet ? 1 : 0}">${tick(g.rainbowMet)}<div><b>A rainbow</b> <span class="meta">${have} of 6 strong colours this year, one sheep each</span><div class="gf-rainbow">${sws}</div></div></li>
      <li data-golden-piece="rare" data-met="${g.rare.met ? 1 : 0}">${tick(g.rare.met)}<div><b>Rare wool</b> <span class="meta">${rareLine}</span></div></li>
      <li data-golden-piece="knit" data-met="${g.knit.met ? 1 : 0}">${tick(g.knit.met)}<div><b>Signature knit</b> <span class="meta">${knitLine}</span></div></li>
    </ul>
    <div class="gf-forecast" data-golden-forecast><span class="lbl">Will your collection be complete by ${esc(seasonLabel(f.season))}?</span>${oddsMeter(state, f.p, { label: f.text, compact: true })}<div class="meta">${esc(f.text)}</div>${seen}</div>
  </section>`;
}

export function showHtml(state: GameState, view: View): string {
  if (!has(state, "fair")) return `${head("rosette", "A&P show", 2)}<p>The showground is quiet. The A&P show will invite you once your wool is known.</p>`;
  const when = state.fair.nextSeason - state.season;
  const hist = state.fair.history.slice(-6).reverse().map((h) =>
    `<li><span class="when">${esc(seasonLabel(h.season))}</span> ${esc(resultLabel(h))}: ${h.place ? `${esc(h.entryName ?? "")} came ${h.place === 1 ? `first ${icon("rosette", "inl")}` : h.place === 2 ? "second" : h.place === 3 ? "third" : `${h.place}th`}${h.prize ? ` (+${h.prize} coins)` : ""}` : "no entry"}</li>`).join("");
  return `${head("rosette", "A&P show", 2)}
    <div class="fair-banner show-banner">${icon("rosette", "xl")}<div><div class="big">The autumn show</div>
      <div class="tags">${tag(when <= 0 ? "judging this season" : `${esc(seasonLabel(state.fair.nextSeason))}`, { icon: "calendar", tone: "sky" })}${tag(FAIR_PRIZES.join(" · "), { icon: "coin", tone: "butter", title: "Prizes for first to third, in each class" })}</div></div>
      <div class="meta sb-note">Two classes: a sheep and a piece from the woolshed.</div></div>
    <div class="fair-scale meta">${icon("dice", "inl")} Chances: ${oddsScale()}</div>
    ${sheepSection(state, view)}
    ${craftSection(state, view)}
    ${goldenHtml(state)}
    ${hist ? more("fair-past", "Past shows", `<ul class="plain">${hist}</ul>`) : ""}`;
}
