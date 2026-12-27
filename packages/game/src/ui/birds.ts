/** The native birds' card (Phase 9): heart meter, kai, its gift and how strong it is, the checklist that brings it, a leaving warning. */
import {
  BIRD_IDS, BIRD_KIND, BIRD_KAI, BIRD_POWER_FROM, BIRD_POWER_FULL, birdConditions, birdHere, birdLeavesIn, birdName, birdPower,
  fondnessOf, fondnessWord, birdForecastText, chanceWords, itemName, keaBlocked, keaCandidates, keaWreckChance, type BirdId, type GameState,
} from "../core/index.js";
import { careHtml, treatButton } from "./sheep.js";
import { esc, heartMeter, numbersOn } from "./util.js";
import { btn, icon } from "./felt/index.js";

const BIRD_LINE: Record<BirdId, string> = {
  piwakawaka: "A cheeky fantail that follows you about, snapping up the sandflies you stir from the grass.",
  tui: "Glossy, with a white tuft at the throat; it chimes, clicks and wheezes from the kōwhai.",
  kaka: "A big, noisy forest parrot that flies off to the village and comes back with news.",
  ruru: "A small brown owl that calls \"more-pork\" from the old macrocarpa as the light goes.",
  kiwi: "Shy and night-time, snuffling through the leaf litter with that long beak.",
  kea: "A clever, cheeky mountain parrot from the high country. It wants to see what everything is made of.",
};

/** What the bird does for the farm (DESIGN-v3 §8), in plain words. */
const BIRD_GIFT: Record<BirdId, string> = {
  piwakawaka: "Catches the flies that cause flystrike in summer, and makes every sheep you greet a little fonder of you. Rests in winter.",
  tui: "Sings over the paddock: when you greet a sheep, its paddock-mates feel it too, once a season.",
  kaka: "Scouts the village: shows next season's demand, and tips one kind of item that sells for more next season.",
  ruru: "Keeps the night watch: scares off some of the foxes that come for the lambs, and catches mice alongside the cat.",
  kiwi: "Forages at night: once a year it turns up which sheep might carry a rare wool gene, for free.",
  kea: "Tests a strong or steel item you offer it: if it can't wreck it, the item is Kea-proof and sells for more.",
};

export const isBirdView = (id: string | null | undefined): id is BirdId => !!id && (BIRD_IDS as string[]).includes(id);

function strengthLine(state: GameState, id: BirdId): string {
  const p = birdPower(state, id), f = fondnessOf(state, id);
  if (p === 0 && f >= BIRD_POWER_FROM) return id === "piwakawaka" ? "Resting this season." : "Keeping out of sight this season: an untrained dog is about.";
  const at = (n: number) => `${fondnessWord(n).toLowerCase()}${numbersOn(state) ? `, ${n} fondness` : ""}`; // numbers only once they're unlocked
  if (p === 0) return `Not yet: it needs to trust you more (${at(BIRD_POWER_FROM)}).`;
  if (p < 1) return `Half strength. It does its best for you once it's ${at(BIRD_POWER_FULL)}.`;
  return "Full strength.";
}

/** The bird's forecast (Decide → Forecast): what its gift is worth now, in words. */
function birdForecast(state: GameState, id: BirdId): string {
  const t = birdForecastText(state, id);
  return t ? `<p class="bird-fore" data-bird-forecast="${id}">${esc(t)}</p>` : "";
}

/** The kea's offers: each steel or strong item with its wreck odds and an Offer button (Decide → Forecast → Commit). */
function keaOffers(state: GameState): string {
  const c = keaCandidates(state);
  if (!c.length) return "";
  return `<ul class="plain kea-offers">${c.slice(0, 4).map((it) => {
    const why = keaBlocked(state, it.id);
    return `<li data-kea-item="${it.id}"><b>${esc(itemName(it.kind))}</b> <span class="meta">${esc(chanceWords(keaWreckChance(it)))} to be wrecked</span> ${btn("Offer to the kea", { kind: "secondary", icon: "bird", cls: "small", data: { keaoffer: String(it.id) }, disabled: !!why, ...(why ? { title: why } : {}) })}</li>`;
  }).join("")}</ul>`;
}

/** A native bird's card: here (care, gift, kai) or not yet (its checklist). */
export function birdCardHtml(state: GameState, id: BirdId): string {
  const here = birdHere(state, id);
  const leaves = birdLeavesIn(state, id);
  const list = birdConditions(state, id);
  const checklist = `<ul class="plain bird-needs" data-bird-needs="${id}">${list.map((c) => `<li data-met="${c.met ? 1 : 0}">${icon(c.met ? "check" : "lock", "inl")} ${esc(c.label)}</li>`).join("")}</ul>`;
  return `<div class="sheep-card animal-card bird-card" data-bird="${id}" data-here="${here ? 1 : 0}">
    <div class="sc-stage pet-stage" style="--bg:#dcebd6"><span class="bird-art">${icon("bird", "xl")}</span></div>
    <div class="sc-name"><h2 class="nm">${esc(birdName(id, true))}</h2></div>
    <div class="sc-persona"><span class="persona calm">${icon("bird")}${esc(BIRD_KIND[id])}</span></div>
    ${here ? careHtml(state, id) : `<p class="meta">Not on the farm. It comes when all of these hold:</p>${checklist}`}
    <p class="sc-line">${esc(BIRD_LINE[id])}</p>
    <div class="pet-job bird-gift"><b>Its gift:</b> ${esc(BIRD_GIFT[id])}${here ? `<p class="meta" data-bird-power="${birdPower(state, id)}">${esc(strengthLine(state, id))}</p>` : ""}${birdForecast(state, id)}</div>
    ${leaves !== null ? `<p class="bird-warn" data-bird-leaves="${leaves}">${icon("warn", "inl")} It feels ignored: it leaves ${leaves === 1 ? "after this season" : `in ${leaves} seasons`} unless you say hello${BIRD_KAI[id] ? " or bring kai" : ""}.</p>` : ""}
    ${here && BIRD_KAI[id] ? `<div class="card-acts">${treatButton(state, id)}</div>` : ""}
    ${id === "kea" && here ? keaOffers(state) : ""}
  </div>`;
}

/** Birds on the farm as chips with hearts, and the ones whose chapter has come but not yet themselves (board). */
export function birdChipsHtml(state: GameState): string {
  const chip = (id: BirdId) => birdHere(state, id)
    ? `<button class="chip" data-open="animal" data-sheep-id="${id}" title="Visit ${esc(birdName(id))}">${icon("bird", "inl")}<span class="nm">${esc(birdName(id, true))}</span> ${heartMeter(state, fondnessOf(state, id), { compact: true })}</button>`
    : `<button class="chip faint" data-open="animal" data-sheep-id="${id}" title="What would bring ${esc(birdName(id))}">${icon("bird", "inl")}<span class="nm">${esc(birdName(id, true))}?</span></button>`;
  const shown = BIRD_IDS.filter((id) => birdHere(state, id) || birdConditions(state, id)[0]!.met);
  return shown.length ? `<div class="my-animals my-birds">${shown.map(chip).join("")}</div>` : "";
}
