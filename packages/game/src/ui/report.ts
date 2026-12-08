/** The season report: lambs next to the forecast the player saw, money, orders, the A&P show (and the Golden Fleece), event, discoveries, a new chapter. */
import {
  LONG_SHOT, chapterLabel, resultLabel, rosetteLabel, MICE_ANNOUNCE, fractionWords, itemName, PET_NAME, paceStep, rareDef, rareWoolOf, seasonLabel, woolOf, type CrossForecast, type GameState, type SeasonReport, type Sheep,
} from "../core/index.js";
import { lambTile, litterLooks } from "./forecast.js";
import { forecastMark, lambTier } from "./ceremony.js";
import { flipLine } from "./craft.js";
import { ACT_ICONS } from "./track.js";
import { cap, discoveryText, discoveryTitle, esc, letterText, portrait, UNLOCK_ICON, UNLOCK_WORDS } from "./util.js";
import { btn, head, icon, iconize, nm, type IconName } from "./felt/index.js";
import type { View } from "./view.js";

const SURPRISE = 0.15;
const MAX_CARDS = 4;

function lambReveal(state: GameState, view: View, l: Sheep, f: CrossForecast | undefined, k: number, inTen: boolean, first = false): string {
  const w = woolOf(l);
  // A surprise is a colour the forecast gave little chance to: judged on the colour family (white, red, blue…),
  // not the exact shade, so a lamb a shade off what was expected isn't called a long shot.
  const p = f ? (w.family === "white" ? f.white : f.families[w.family] ?? 0) : 1;
  // A lamb with a rare wool is always a surprise: sparkle, and the line in the banner above.
  const rare = rareDef(rareWoolOf(l) ?? "");
  const surprise = !!rare || (!!f && p < SURPRISE);
  const blue = w.trueBlue;
  const words = `${w.word}${blue ? " (true blue)" : ""}${rare ? `, ${rare.name.toLowerCase()}` : ""}${l.phenotype["pattern"] === "spotted" ? ", spotted" : ""}${l.phenotype["horns"] === "horned" ? ", horned" : ""}`;
  const why = rare ? "A rare fleece!" : surprise ? (inTen ? "A long shot!" : "Not one of your ten!") : "";
  return `<button class="born flip ${surprise ? "surprise" : ""} ${rare ? "rare" : ""} ${blue ? "blue" : ""} ${first ? "first" : ""}" ${rare ? `data-rare-wool="${esc(rare.id)}" ` : ""}data-sheep="${esc(l.id)}" data-key="${esc(w.key)}" data-family="${esc(w.family)}" data-wool="${esc(w.hex)}" style="--d:${k};--wool:${esc(w.hex)}" aria-label="${esc(`${l.name}, ${words}`)}">
    <span class="flip-inner">
      <span class="f-back" aria-hidden="true">${icon("sheep", "lg")}</span>
      <span class="f-front">
        ${portrait(view, l, "sm")}
        <span class="b-txt"><span class="nm">${esc(l.name)}</span> <span class="meta">${l.sex === "ewe" ? "♀" : "♂"}</span><br>
        <span class="swatch" style="--wool:${esc(w.hex)}"></span>${esc(words)}${blue ? "!" : ""}
        ${surprise ? `<br><span class="surprise-tag">${icon("sparkle", "inl")} ${esc(why)}</span>` : ""}${l.inbreeding >= 0.125 ? `<br><span class="meta">small: close kin</span>` : ""}</span>
      </span>
    </span>
    ${surprise ? `<span class="burst" aria-hidden="true">${icon("sparkle")}${icon("star")}${icon("sparkle")}${icon("star")}${icon("sparkle")}${icon("star")}</span>` : ""}
  </button>`;
}

/** The ten lambs the player saw, with the ones that came true ringed (after their card flips). */
function expectedRow(state: GameState, view: View, f: CrossForecast, lambs: Sheep[]): { html: string; inTen: boolean[] } {
  const looks = litterLooks(f);
  const used = new Set<number>();
  const hit = new Map<number, number>();
  const inTen = lambs.map((l, k) => {
    const c = woolOf(l).key;
    const idx = looks.findIndex((x, i) => !used.has(i) && x.key === c);
    if (idx < 0) return false;
    used.add(idx);
    hit.set(idx, k);
    return true;
  });
  const html = looks.map((l, i) => {
    const k = hit.get(i);
    return k === undefined ? lambTile(view, l, i) : lambTile(view, l, i, "hit", k);
  }).join("");
  return { html: `<div class="litter small">${html}</div>`, inTen };
}

function matingRows(state: GameState, view: View, r: SeasonReport): string {
  const tierOf = (l: Sheep) => lambTier(r, state.stats.bluesBorn, l);
  const ewes = Object.keys(r.matings);
  if (!ewes.length) return "";
  return ewes.map((e, row) => {
    const ewe = state.sheep[e], ram = state.sheep[r.matings[e]!];
    const f = r.forecastsSeen[e];
    const lambs = r.lambs.filter((l) => l.dam === e);
    const ex = f ? expectedRow(state, view, f, lambs) : { html: "", inTen: lambs.map(() => true) };
    return `<div class="reveal${view.quickLambing ? " quick" : ""}" style="--row:${row}">
      <div class="r-pair">${nm(esc(ewe?.name ?? "?"))} ${icon("heart", "sm")} ${nm(esc(ram?.name ?? "?"))}</div>
      <div class="r-fore"><div class="lbl">You expected</div>${ex.html}</div>
      <div class="r-arrow" aria-hidden="true">${icon("arrow")}</div>
      <div class="r-born"><div class="lbl">Born</div>${lambs.length ? lambs.map((l, k) => lambReveal(state, view, l, f, k, ex.inTen[k] ?? true, tierOf(l) === "first")).join("") : `<span class="meta">${esc(ewe?.name ?? "She")} was too poorly to lamb.</span>`}</div>
      ${lambs.length ? `<div class="r-stamps">${lambs.map((l, k) => {
        const hit = ex.inTen[k] ?? true;
        const fm = f ? forecastMark(hit) : null;
        return `<span class="stamp-cell ${tierOf(l) === "first" ? "first" : ""}" data-sheep="${esc(l.id)}" style="--d:${k}"><span class="lamb-stamp" aria-hidden="true" style="--wool:${esc(woolOf(l).hex)}"></span>${fm ? `<span class="fc-mark ${hit ? "hit" : "miss"}"><span aria-hidden="true">${fm.mark}</span> ${esc(fm.words)}</span>` : ""}</span>`;
      }).join("")}</div>` : ""}
    </div>`;
  }).join("");
}

function latestSummary(state: GameState): string {
  const last = state.log.filter((l) => l.season === state.season).slice(-8);
  return `${head("calendar", esc(seasonLabel(state.season)), 2)}
    ${last.length ? `<ul class="plain">${last.map((l) => `<li>${iconize(esc(letterText(state, l.text)))}</li>`).join("")}</ul>` : `<p>Nothing yet this season. Plan some matings, then press Next season.</p>`}
    <div class="row">${btn("Carry on", { kind: "primary", icon: "check", data: { close: "" } })}</div>`;
}

/** The Supreme: Golden Fleece on show day, next to the forecast the player saw when they entered the collection. */
export function goldenCard(r: Pick<SeasonReport, "golden">): string {
  const g = r.golden;
  if (!g) return "";
  const piece = (ok: boolean, label: string) => `<li data-golden-piece-result data-met="${ok ? 1 : 0}">${icon(ok ? "check" : "minus", "inl")} ${label}</li>`;
  return `<div class="dcard show-result golden-result ${g.met ? "sparkle" : ""}" data-golden-result data-met="${g.met ? 1 : 0}">
    <div class="d-top">${icon("sparkle", "inl")} Supreme: Golden Fleece${g.met ? " <b>Won!</b>" : ""}</div>
    <div class="meta" data-golden-seen>${icon("dice", "inl")} When you entered (${esc(seasonLabel(g.seen.season))}) the forecast said: ${esc(g.seen.text)}</div>
    <ul class="plain">${piece(g.rainbow, "A rainbow")}${piece(g.rare, "Rare wool")}${piece(g.knit, "Signature knit")}</ul>
    <div>${esc(g.text)}</div></div>`;
}

export function reportHtml(state: GameState, view: View): string {
  const r = view.report;
  if (!r) return latestSummary(state);
  const blocks: string[] = [];
  if (r.actAdvanced) {
    const a = r.actAdvanced;
    blocks.push(`<div class="act-banner" data-chapter="${a.act}">${icon(ACT_ICONS[a.act] ?? "rosette", "xl")}<div><div class="act">${esc(chapterLabel(a))}</div><blockquote>“${esc(a.line)}” <span class="meta">— ${esc(a.who)}</span></blockquote>
      <div><b>New goal:</b> ${esc(a.goalText)}</div></div></div>`);
  }
  // At most one new concept a season (core/pacing.ts): named, with Old Tom's one-line introduction.
  if (r.unlocked) {
    const u = r.unlocked;
    blocks.push(`<div class="act-banner new-thing" data-unlocked="${esc(u)}">${icon(UNLOCK_ICON[u], "xl")}<div><div class="act">New: ${esc(UNLOCK_WORDS[u])}</div>
      <div class="tom-says">${icon("tom", "inl")} “${iconize(esc(paceStep(u)?.intro ?? ""))}”</div></div></div>`);
  }
  const blues = r.lambs.filter((l) => woolOf(l).trueBlue);
  if (blues.length && state.stats.bluesBorn === blues.length) {
    blocks.push(`<div class="act-banner blue">${icon("heart", "xl t-blue")}<div><div class="act">Your first true blue lamb!</div><div>${esc(blues.map((b) => b.name).join(" and "))} ${blues.length > 1 ? "are" : "is"} true blue.</div></div></div>`);
  }
  // A surprise lamb: two hidden carriers met. Old Tom has never seen the like (the first of each wool), then a nod.
  if (r.rareLambs?.length) {
    const defs = r.rareLambs.map((x) => ({ lamb: state.sheep[x.id], def: rareDef(x.wool), first: x.first, expected: x.expected ?? 0 })).filter((x) => x.lamb && x.def);
    const lead = defs.find((x) => x.first) ?? defs[0];
    if (lead) {
      const names = defs.map((x) => `${x.lamb!.name} (${x.def!.name.toLowerCase()})`);
      const line = lead.first ? "Well, I'll be. Never seen a fleece do that." : "There she goes again. That's another rare fleece.";
      // The reveal next to the forecast the player saw: what the forecast said about this wool for this pair.
      const named = (x: (typeof defs)[number]) => x.def!.name.toLowerCase();
      const seenOn = defs.filter((x) => x.expected > 0).map((x) => `${named(x)}: ${x.expected >= LONG_SHOT ? fractionWords(x.expected, "lamb") : "a long shot"}`);
      const missed = defs.filter((x) => x.expected <= 0).map(named);
      const said = [seenOn.length ? `You expected ${seenOn.join("; ")}.` : "", missed.length ? `The forecast had no word of ${missed.join(" or ")}.` : ""].filter(Boolean).join(" ");
      blocks.push(`<div class="act-banner rare-lamb" data-rare-lamb="${esc(lead.def!.id)}">${icon("sparkle", "xl")}<div><div class="act">A rare fleece!</div>
        <div>${esc(names.join(" and "))} ${defs.length > 1 ? "have" : "has"} a wool nobody ordered.</div>
        <div class="meta" data-rare-expected>${esc(said)}</div>
        <div class="tom-says">${icon("tom", "inl")} “${esc(line)}”</div>
        ${lead.first ? `<div class="meta">It's in the ${btn("codex", { kind: "ghost", icon: "book", cls: "inline", data: { open: "codex", tab: "rare" } })} now.</div>` : ""}</div></div>`);
    }
  }
  if (r.endingReached) blocks.push(`<div class="act-banner gold" data-ending>${icon("sparkle", "xl")}<div><div class="act">The Golden Fleece is yours!</div><div>The whole valley is at the showground to see.</div></div></div>`);
  const matings = matingRows(state, view, r);
  const soundOn = view.sound?.on ?? true;
  const mute = r.lambs.length ? `<button class="ghost lamb-mute" data-toggle="lamb-sound" aria-pressed="${soundOn ? "false" : "true"}">${icon("sound", "inl")}<span class="b-t">${soundOn ? "Mute lamb sounds" : "Unmute lamb sounds"}</span></button>` : "";
  const ceremonyControls = r.lambs.length ? `<span class="lamb-ctl"><button class="ghost lamb-mute" data-toggle="lamb-skip"${view.quickLambing ? " hidden" : ""}>Skip</button><button class="ghost lamb-mute" data-toggle="lamb-short" aria-pressed="${view.shortLambing ? "true" : "false"}">${view.shortLambing ? "Short lambing: on" : "Short lambing: off"}</button></span>` : "";
  blocks.push(`${head("sheep", "Lambing")}${mute}${ceremonyControls}${matings || `<p class="meta">No matings were planned, so no lambs this time.</p>`}`);
  if (r.discoveries.length) {
    // A big season can turn up a dozen facts; show the first few and send the rest to the codex.
    const shown = r.discoveries.slice(0, MAX_CARDS);
    const more = r.discoveries.length - shown.length;
    blocks.push(`${head("sparkle", "Discoveries")}<div class="dcards">${shown.map((d) =>
      `<div class="dcard sparkle"><div class="d-top">${icon("sparkle", "inl")} ${esc(discoveryTitle(d))}</div><div>${esc(discoveryText(state, d))}</div></div>`).join("")}</div>
      ${more > 0 ? `<p class="meta">…and ${more} more in the ${btn("codex", { kind: "ghost", icon: "book", cls: "inline", data: { open: "codex" } })}</p>` : ""}`);
  }
  const cr = r.crafted;
  if (cr && (cr.done.length || cr.stock.length || cr.advanced.length || cr.newPatterns.length)) {
    const done = cr.done.map((d) => `<div class="dcard sparkle craft-done" data-crafted="${esc(d.item.kind)}" style="--wool:${esc(d.item.hex)}"><div class="d-top">${icon("yarn", "inl")} ${esc(d.name)} finished</div>
      <div>${flipLine(d.item, d.item.seen)}</div><div class="meta">${esc(d.item.word)} wool · now in the ${btn("woolshed", { kind: "ghost", cls: "inline", data: { open: "woolshed", tab: "items" } })}</div></div>`).join("");
    const steps = [
      ...cr.advanced.map((a) => `${esc(a.name)}: ${{ card: "carded", spin: "spun", knit: "knitted", weave: "woven", felt: "felted" }[a.stage]}, on to the next step.`),
      ...cr.stock.map((x) => `${x.form === "batt" ? "A batt of " : "Yarn from "}${esc(x.word)} wool is ready to keep.`),
    ];
    const pats = cr.newPatterns.map((p) => `<div class="dcard sparkle new-pattern" data-new-pattern="${esc(p.item)}"><div class="d-top">${icon("sparkle", "inl")} New pattern: ${esc(itemName(p.item))}!</div><div class="meta">${esc(p.why)}</div></div>`).join("");
    blocks.push(`${head("yarn", "The woolshed")}${done ? `<div class="dcards">${done}</div>` : ""}${steps.length ? `<ul class="plain">${steps.map((t) => `<li>${t}</li>`).join("")}</ul>` : ""}${pats ? `<div class="dcards">${pats}</div>` : ""}`);
  }
  // The A&P show: each class's result next to the forecast the player saw for the entry.
  const shows = r.showResults ?? [];
  if (shows.length) {
    const cards = shows.map((fr) => {
      return `<div class="dcard show-result ${fr.place === 1 ? "sparkle" : ""}" data-show-result="${esc(fr.cls?.kind ?? "sheep")}" data-place="${fr.place ?? 0}">
        <div class="d-top">${icon("rosette", "inl")} ${esc(resultLabel(fr))}${fr.prize ? ` <b>+${fr.prize}</b>` : ""}</div>
        ${fr.seen ? `<div class="meta" data-show-seen>${icon("dice", "inl")} You expected: ${esc(fr.seen.text)}</div>` : `<div class="meta">No entry this year.</div>`}
        <div>${esc(fr.text)}</div></div>`;
    }).join("");
    blocks.push(`${head("rosette", "The A&P show")}<div class="dcards">${cards}${goldenCard(r)}</div>`);
  }
  const money = (i: IconName, v: string, label: string, cls = "") => `<div class="money ${cls}">${icon(i)}<b>${v}</b><span>${label}</span></div>`;
  const lines: string[] = [];
  const li = (cls: string, i: IconName, html: string) => lines.push(`<li class="${cls}">${icon(i, "inl")}<span>${html}</span></li>`);
  // Fondness: what happy (or skittish) sheep did to this shearing.
  const fond = r.fondBonus ?? 0;
  if (fond > 0) li("good fond", "heart", `Happy sheep: <b>+${fond}</b> coin${fond === 1 ? "" : "s"} of wool.`);
  else if (fond < 0) li("bad fond", "heartBroken", `Skittish sheep: <b>−${-fond}</b> coin${fond === -1 ? "" : "s"}. Say hello, or bring a treat.`);
  const sh = r.shearing;
  if (sh && sh.lots) {
    if (sh.auto) li("good shear", "yarn", `Shearing: ${sh.lots} fleece${sh.lots === 1 ? "" : "s"} sold at once.`);
    else li("shear", "yarn", `Shearing: ${sh.lots} fleece${sh.lots === 1 ? "" : "s"} washed and stored (${sh.held} in the ${btn("woolshed", { kind: "ghost", cls: "inline", data: { open: "woolshed" } })}).${sh.overflow ? ` The store was full: ${sh.overflow} sold at once for ${sh.overflowCoins} coins.` : ""}`);
  }
  if (r.mice) li(`${r.mice.cat ? "good" : "bad"} ev-mice`, "mouse", `${esc(r.mice.text)}${r.mice.wool + r.mice.feed ? ` <b>−${r.mice.wool + r.mice.feed}</b>` : ""}`);
  for (const o of r.orderResults) li(o.outcome === "filled" ? "good" : "bad", o.outcome === "filled" ? "mail" : "heartBroken", `${esc(cap(o.text))}${o.reward ? ` <b>+${o.reward}</b>` : ""}`);

  if (r.event) {
    const k = r.event.kind;
    const i: IconName = k === "fox" ? "fox" : k === "wolf" ? "wolf" : k === "hardWinter" ? "snow" : "coin";
    const pred = k === "fox" || k === "wolf";
    const cls = pred ? (r.event.saved ? "good" : r.event.sheep ? "bad" : "") : "";
    li(`${cls} ev-${k}`, i, `${esc(r.event.text)}${pred && r.event.dog ? ` <span class="tag tone-sage ok">${icon("dog", "inl")}Good dog, ${esc(PET_NAME[r.event.dog])}!</span>` : ""}`);
  }
  for (const d of r.deaths) li("", "dove", `${esc(d.name)} is gone.`);
  for (const a of r.autoSold) li("bad", "store", `The trader took ${esc(a.name)} for ${a.price} coins (${a.reason === "feed" ? "feed money ran short" : "no room"}).`);
  if (r.announced) li("", "megaphone", esc(r.announced.text));
  if (r.miceComing) li("ev-mice", "mouse", esc(MICE_ANNOUNCE));
  if (r.newOrders.length) li("", "mail", `${r.newOrders.length} new letter${r.newOrders.length === 1 ? "" : "s"} in the mailbox.`);
  blocks.push(`${head("coin", "The farm")}<div class="money-row">${money("yarn", `+${r.income}`, r.shedBonus ? `wool sold (shed +${r.shedBonus})` : "wool sold", "good")}${money("hay", `−${r.feed}`, "feed", "bad")}${money("coin", String(state.money), "coins now")}</div>
    ${lines.length ? `<ul class="plain events">${lines.join("")}</ul>` : ""}`);
  return `${head("calendar", `${esc(seasonLabel(r.season))}`, 2)}
    ${blocks.join("")}
    <div class="row">${btn("Back to the farm", { kind: "primary", icon: "house", data: { close: "" } })}${r.newOrders.length ? btn("Read the letters", { icon: "mail", data: { open: "orders" } }) : ""}</div>`;
}
