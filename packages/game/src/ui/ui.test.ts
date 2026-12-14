import { beforeAll, describe, expect, it } from "vitest";
import { GOALS, acceptOrder, canBreed, setColour, factsFor, forecastOrder, giveTreat, greetAnimal, isAdult, seasonLabel, type GameState } from "../core/index.js";
import { CONCEPTS, ODDS_SCALE, PANEL_NAMES, hudHtml, lessonMentorHtml, lessonTarget, mentorHtml, renderPanel, forecastPanelHtml, tutorialStepMet, tutorialTarget, type View, type PanelName } from "./index.js";
import { TUTORIAL_STEPS, advanceSeason, advanceTutorial, buySheep, cheapestMarketEwe, newTutorialGame, planMating, tutorialStep } from "../core/index.js";
import { personalityLine } from "../core/index.js";
import { fixtures, type Fixture } from "./fixtures.js";

const PORTRAIT = "data:image/png;base64,AAAA";
const GENOTYPE = /[A-Za-z]\/[A-Za-z]/;
const VOCAB = new Set([
  "close", "open", "sheep", "findmate", "mate", "goal", "plan", "buy", "sell", "hire", "test", "accept", "decline",
  "enter", "sheep-id", "sleep", "rename", "newgame", "tab", "toggle", "export", "import", "upgrade", "tutorial", "treat", "lesson",
  // the HUD's bag: opens and closes the tray of farm places
  "tray",
  // the wool store: sell a lot, sell a type (or all), the auto-sell toggle; markers
  "selllot", "selltype", "autosell", "lot", "wool-type", "after", "sale",
  // Settings: the world's Detail (auto / full / lite)
  "detail",
  // not actions: HUD pieces (for the overlap probe) and "more" folds (kept open across re-renders)
  "hud-piece", "more",
  // the A&P show: an item entry (action), markers on classes, rows, results, the Golden Fleece checklist, item orders, ribbons
  "enteritem", "show-class", "class-id", "show-sheep", "show-item", "show-result", "place", "show-seen", "golden", "pieces",
  "golden-piece", "met", "family", "has", "golden-forecast", "order-item", "ribbon",
  // the sheep card's compact "what you know" line
  "know",
  // not actions: markers on the care box, the animal card and improvement cards (for probes and styles)
  "care", "pet", "upgrade-card", "bird", "here", "bird-needs", "met", "bird-power", "bird-leaves", "bird-forecast", "kea-item", "keaoffer",
  // not actions: the mentor card's step markers for probes and styles
  "step", "step-id",
  // settings' volume slider (an input, handled on input/change)
  "volume",
  // not actions: the controller's mount point for the sheep card's live portrait
  "live-portrait-slot",
  // not actions: the care box's brushing marker, the report's new-concept banner, codex concept ids
  "brushed", "unlocked", "concept",
  // not actions: the Punnet square's markers (gene, counts, copy picks, cell row/column/look) for CSS and probes
  "gene", "dom", "rec", "pick", "r", "c", "look",
  // not actions: colour markers (card colour row, lamb tiles, reveals, order icons, vet rows, title) for CSS and probes
  "colour", "hex", "family", "wool", "key", "order-colour", "test-row", "new-season",
  // not actions: breed and wool-type markers on the card and market (CSS and probes)
  "breed", "wool-type",
  // woolshed: actions (queue a pattern, cancel a job, sell items, pick the wool) and markers for probes and styles
  "queue", "cancel", "sellitem", "sellitems", "src",
  "shed-tab", "job", "bench", "pattern", "locked", "cf", "item", "kind", "item-kind", "crafted", "new-pattern",
  // rare wools: the vet's screen (an action) and markers for probes and styles (codex cards, forecast lines, report banners, vet rows)
  "screen", "screened", "screen-forecast", "screen-expected", "rare", "rare-chance", "rare-fact", "rare-wool", "rare-lamb", "rare-expected", "found",
  // chapters and the Golden Fleece: the report's chapter banner and ending, the entry (an action) and its markers
  "chapter", "ending", "entergolden", "golden-entry", "entered", "golden-entered", "golden-result", "golden-seen", "golden-piece-result", "ending-golden",
  // the sheep card's actions, pinned at the foot of the panel while the card scrolls
  "card-foot",
  // the mate list's close-kin warning (the candidate's id)
  "kin",
  // the flock list's rows (sheep id)
  "flock-row",
  // the woolshed before the workbench arrives: when it opens
  "bench-opens",
  // the goal card when chapter 2's goals are met but the workbench (and chapter 3) hasn't come yet
  "chapter-wait",
  // the board's feed bill for this season, before Next season
  "feed-due",
]);
/** A pigment genotype (never shown): "-/+", "+/+". */
const PIGMENT_GENOTYPE = /[-+]\/[-+]/;

function view(p: Partial<View> = {}): View {
  return { panel: null, sheepId: null, mateId: null, goal: "trueblue", tab: null, report: null, portraits: () => PORTRAIT, ...p };
}

/** Player-visible markup: drop image sources (data URLs contain "image/png"). */
function visible(html: string): string {
  return html.replace(/src="[^"]*"/g, "");
}

function checkCommon(html: string, s: GameState, where: string): void {
  expect(html.trim().length, where).toBeGreaterThan(20);
  const v = visible(html);
  const m = v.match(GENOTYPE) ?? v.match(PIGMENT_GENOTYPE);
  expect(m, `${where}: genotype-like text ${m?.[0]} near ${m ? v.slice(Math.max(0, m.index! - 40), m.index! + 40) : ""}`).toBeNull();
  if (!s.unlocks.includes("numbers")) {
    expect(v.includes("%"), `${where}: % before numbers unlock`).toBe(false);
    expect(/\d\s?µm/.test(v), `${where}: µm before numbers unlock`).toBe(false);
  }
  for (const [, name] of v.matchAll(/\sdata-([a-z-]+)/g)) expect(VOCAB.has(name!), `${where}: unknown data-${name}`).toBe(true);
  expect(v.includes("undefined"), `${where}: "undefined" in output`).toBe(false);
  expect(v.includes("NaN"), `${where}: NaN in output`).toBe(false);
  expect(v.includes("[object"), `${where}: [object in output`).toBe(false);
}

let FX: Fixture[] = [];
beforeAll(() => { FX = fixtures(7); }, 120_000);

const fx = (name: string) => FX.find((f) => f.name === name)!;

describe("every panel renders in every fixture", () => {
  it("renders all panels without throwing and within the rules", () => {
    expect(FX.map((f) => f.name)).toEqual(["fresh", "afterFirst", "midAct1", "act2", "act3", "act4", "act5"]);
    for (const f of FX) {
      for (const panel of PANEL_NAMES) {
        const variants: Partial<View>[] = [{ report: f.report }, { report: null }];
        for (const v of variants) {
          const html = renderPanel(f.state, view({ panel, ...v }));
          checkCommon(html, f.state, `${f.name}/${panel}`);
        }
      }
      checkCommon(hudHtml(f.state, view()), f.state, `${f.name}/hud`);
    }
  }, 120_000);

  it("shows a compact one-line \"what you know\" with confidence dots on the sheep card, outside the \"more\" fold", () => {
    const f = fx("afterFirst");
    const id = f.state.flock[0]!;
    const html = renderPanel(f.state, view({ panel: "sheep", sheepId: id }));
    const know = html.match(/<div class="sc-know" data-know[^>]*>([\s\S]*?)<\/div>/);
    expect(know, "the card has the know line").toBeTruthy();
    expect((know![1]!.match(/class="dot c\d"/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(html.indexOf("data-know")).toBeLessThan(html.indexOf('data-more="sheep-more"'));
    expect(/[A-Za-z]\/[a-z]/.test(know![1]!.replace(/<[^>]+>/g, "")), "no genotype strings").toBe(false);
  });

  it("renders the sheep card, forecast (every goal) and tree for every flock sheep", () => {
    for (const f of [fx("afterFirst"), fx("act3")]) {
      for (const id of f.state.flock) {
        for (const panel of ["sheep", "tree", "vet"] as PanelName[]) {
          checkCommon(renderPanel(f.state, view({ panel, sheepId: id, tab: id })), f.state, `${f.name}/${panel}/${id}`);
        }
      }
      const ewes = f.state.flock.filter((id) => f.state.sheep[id]!.sex === "ewe").slice(0, 3);
      const rams = f.state.flock.filter((id) => f.state.sheep[id]!.sex === "ram").slice(0, 2);
      for (const id of [...ewes, ...rams]) for (const g of GOALS) {
        checkCommon(forecastPanelHtml(f.state, view({ panel: "forecast", sheepId: id, goal: g.id })), f.state, `${f.name}/forecast/${id}/${g.id}`);
      }
    }
  }, 120_000);
});

describe("panel content", () => {
  it("title offers a new game and a way in", () => {
    const h = renderPanel(fx("fresh").state, view({ panel: "title" }));
    expect(h).toContain("data-newgame");
    expect(h).toContain("data-close");
    expect(h).toContain('name="seed"');
  });

  it("forecast shows goal tabs, candidates, ten lambs and a commit button", () => {
    const s = fx("fresh").state;
    const h = renderPanel(s, view({ panel: "forecast" }));
    for (const g of GOALS) expect(h).toContain(`data-goal="${g.id}"`);
    expect(h).toContain("data-mate=");
    expect(h).toContain("data-plan=");
    expect(h.replace(/<div class="litter-long">.*?<\/span><\/div>/s, "").match(/class="lamb-tile /g)?.length).toBe(10);
    // Act 0: words, no range bars.
    expect(h).not.toContain('class="range"');
    expect(h).toContain("wool-hint");
  });

  it("forecast shows range bars and percentages once numbers are unlocked", () => {
    const s = fx("act3").state;
    expect(s.unlocks).toContain("numbers");
    const h = renderPanel(s, view({ panel: "forecast" }));
    expect(h).toContain('class="range"');
    expect(h).toContain("%");
    expect(h).toMatch(/\d µm/);
  });

  it("the mate list flags close kin before the mating is chosen, naming the relation", () => {
    const s = structuredClone(fx("fresh").state) as GameState;
    const ram = Object.values(s.sheep).find((x) => s.flock.includes(x.id) && x.sex === "ram")!;
    const ewe = Object.values(s.sheep).find((x) => s.flock.includes(x.id) && x.sex === "ewe")!;
    // a grown son of this ewe: her mates list should show him as "her son"
    const son = structuredClone(ram);
    son.id = "s900"; son.name = "Sonny"; son.dam = ewe.id; son.sire = null; son.born = s.season - 8;
    s.sheep[son.id] = son; s.flock.push(son.id);
    const h = renderPanel(s, view({ panel: "forecast", sheepId: ewe.id }));
    expect(h).toMatch(/data-kin="s900"[^>]*>.*her son: weak lambs/s);
    // an unrelated ram gets no kin line
    expect(h).not.toContain(`data-kin="${ram.id}"`);
  });

  it("the flock list names every sheep, opens its card, and offers Find a mate only to a sheep that can breed", () => {
    const s = fx("act3").state;
    const h = renderPanel(s, view({ panel: "flock" }));
    for (const id of s.flock) {
      expect(h).toContain(`data-flock-row="${id}"`);
      expect(h).toContain(`data-sheep="${id}"`);
      expect(h.includes(`data-findmate="${id}"`), id).toBe(canBreed(s.sheep[id]!, s.season));
    }
    expect(hudHtml(s, view({ panel: null }))).toContain('data-open="flock"');
  });

  it("the board shows this season's feed bill before Next season, and what happens when the coins fall short", () => {
    const s = structuredClone(fx("midAct1").state) as GameState;
    s.money = 1000;
    const h = renderPanel(s, view({ panel: "board" }));
    expect(h).toMatch(/data-feed-due[^>]*>.*Feed this season: \d+ coins\./s);
    expect(h).not.toContain("will be sold to cover it");
    s.money = 0;
    expect(renderPanel(s, view({ panel: "board" }))).toContain("You have 0: stored fleeces, then a sheep, will be sold to cover it.");
  });

  it("the board's goal card says when chapter 2 is done but waits for the workbench, and not otherwise", () => {
    const s = structuredClone(fx("midAct1").state) as GameState;
    s.act = 1;
    s.unlocks = s.unlocks.filter((u) => u !== "craft");
    const board = () => renderPanel(s, view({ panel: "board" }));
    s.stats.shearingsSold = 2;
    expect(board()).not.toContain("data-chapter-wait"); // a shearing short
    s.stats.shearingsSold = 3;
    const lamb = Object.values(s.sheep).find((x) => x.dam !== null) ?? Object.values(s.sheep)[0]!;
    lamb.dam ??= "s0";
    setColour(lamb.phenotype, { red: 4, depth: 1 });
    expect(board()).toMatch(/data-chapter-wait[^>]*>.*The next chapter begins when the woolshed's workbench opens, in Year \d+, (Spring|Summer|Autumn|Winter)/s);
    s.unlocks.push("craft");
    expect(board()).not.toContain("data-chapter-wait");
  });

  it("inside the woolshed, the wool buyer has no button that reopens the woolshed; before the workbench, it says when it opens", () => {
    const s = structuredClone(fx("act2").state) as GameState;
    s.unlocks = s.unlocks.filter((u) => u !== "craft");
    const h = renderPanel(s, view({ panel: "woolshed" }));
    expect(h).not.toContain('data-open="woolshed"');
    expect(h).toMatch(/data-bench-opens[^>]*>.*The workbench opens in Year \d+, (Spring|Summer|Autumn|Winter)/s);
    // the market's wool buyer still links to the woolshed
    expect(renderPanel(s, view({ panel: "market" }))).toContain('data-open="woolshed"');
  });

  it("the forecast shows the planned star and the planned count", () => {
    const s = fx("fresh").state;
    const html0 = renderPanel(s, view({ panel: "forecast" }));
    const plan = html0.match(/data-plan="([^"]+)"/)![1]!;
    const [e, r] = plan.split(":");
    const t = structuredClone(s) as GameState;
    t.plans[e!] = r!;
    const h = renderPanel(t, view({ panel: "forecast", sheepId: e!, mateId: r! }));
    expect(h).toMatch(/class="tag [^"]*planned[^"]*"[^>]*><svg class="ic ic-star/); // the planned star tag
    expect(h).toContain("1 mating planned");
    expect(h).toContain("Cancel this mating");
  });

  it("the visiting ram is labelled and must be hired before planning", () => {
    const s = structuredClone(fx("act4").state) as GameState;
    expect(s.visitingRam).not.toBeNull();
    s.hiredRam = null;
    const ewe = s.flock.find((id) => s.sheep[id]!.sex === "ewe" && canBreed(s.sheep[id]!, s.season))!;
    expect(ewe).toBeTruthy();
    const h = renderPanel(s, view({ panel: "forecast", sheepId: ewe, mateId: s.visitingRam!.id }));
    expect(h).toContain("visiting — nothing known");
    expect(h).toContain('data-hire="1"');
    const m = renderPanel(s, view({ panel: "market" }));
    expect(m).toContain('data-hire="1"');
  });

  it("sheep card lists facts with dots and the right buttons", () => {
    const s = fx("afterFirst").state;
    const ewe = s.flock.find((id) => s.sheep[id]!.sex === "ewe" && s.sheep[id]!.origin === "founder")!;
    const h = renderPanel(s, view({ panel: "sheep", sheepId: ewe }));
    expect(h).toContain(`data-findmate="${ewe}"`);
    expect(h).toContain(`data-sell="${ewe}"`);
    expect(h).toContain(`data-rename="${ewe}"`);
    expect(h).toContain('class="dot');
    expect(h).not.toContain(`data-open="vet"`); // the vet arrives later (pacing)
    expect(h).not.toContain(`data-open="tree"`);
    expect(h).toContain('data-brushed="0"');
    const s2 = fx("act2").state;
    const e2 = s2.flock.find((id) => s2.sheep[id]!.sex === "ewe")!;
    expect(renderPanel(s2, view({ panel: "sheep", sheepId: e2 }))).toContain(`data-open="vet"`);
    expect(factsFor(s, ewe).length).toBeGreaterThan(0);
    const lamb = s.flock.find((id) => s.sheep[id]!.dam)!;
    const lh = renderPanel(s, view({ panel: "sheep", sheepId: lamb }));
    expect(lh).toContain(`data-sheep="${s.sheep[lamb]!.dam}"`);
  });

  it("board has goal, plans with cancel, diary and sleep", () => {
    const s = structuredClone(fx("fresh").state) as GameState;
    s.plans["s1"] = "s5";
    const h = renderPanel(s, view({ panel: "board" }));
    expect(h).toContain("goal-card");
    expect(h).toContain('data-plan="s1:s5"');
    expect(h).toContain("data-sleep");
    expect(h).toContain("diary");
  });

  it("orders show a pip forecast before accept, and accepted ones with deadlines", () => {
    const withOpen = FX.find((f) => f.state.orders.some((o) => o.status === "open") && f.state.acceptedOrders.length < 2)!;
    expect(withOpen).toBeTruthy();
    const s = structuredClone(withOpen.state) as GameState;
    const open = s.orders.filter((o) => o.status === "open");
    expect(open.length).toBeGreaterThan(0);
    const h = renderPanel(s, view({ panel: "orders" }));
    expect(h).toContain(`data-accept="${open[0]!.id}"`);
    expect(h).toContain(`data-decline="${open[0]!.id}"`);
    expect(h).toContain('class="meter2 odds');
    expect(h.indexOf('class="meter2 odds')).toBeLessThan(h.indexOf("data-accept"));
    const f = forecastOrder(s, open[0]!.id);
    expect(h).toContain(f.text.replace(/'/g, "&#39;"));
    acceptOrder(s, open[0]!.id);
    const h2 = renderPanel(s, view({ panel: "orders" }));
    expect(h2).toContain("Give up");
    expect(renderPanel(s, view({ panel: "board" }))).toMatch(/due by Year \d, \w+/);
  });

  it("market sells and buys, with prices and a forecast line", () => {
    const s = fx("afterFirst").state;
    const h = renderPanel(s, view({ panel: "market" }));
    expect(h).toContain("data-buy=");
    expect(h).toContain("data-sell=");
    expect(h).toContain("What we know");
    expect(h).toContain("Best pairing");
  });

  it("vet lists friendly locus names with forecasts and tests", () => {
    const s = fx("act2").state;
    const h = renderPanel(s, view({ panel: "vet", tab: s.flock[1]! }));
    for (const w of ["red paint", "yellow paint", "blue paint", "pale", "spots", "horns"]) expect(h).toContain(w);
    expect(h).toContain(`data-test="${s.flock[1]}:blue"`);
    expect(h).toContain('class="pig');
    expect(h).toContain(`data-tab="${s.flock[0]}"`);
    expect(h).not.toMatch(/>\s*(W|Dl|S|P|R1|R2|U1|U2|Y1|Y2)\s*</);
  });

  it("the A&P show lists eligible sheep with forecasts and an enter button", () => {
    const s = fx("act3").state;
    const h = renderPanel(s, view({ panel: "show" }));
    expect(h).toContain("data-enter=");
    expect(h).toContain('class="meter2 odds');
    expect(renderPanel(fx("fresh").state, view({ panel: "show" }))).not.toContain("data-enter");
  });

  it("codex concepts are short, unlock by act and never use notation", () => {
    for (const c of CONCEPTS) expect(c.text.split(/\s+/).length, c.id).toBeLessThanOrEqual(60);
    const early = renderPanel(fx("fresh").state, view({ panel: "codex" }));
    expect(early.match(/concept locked/g)?.length).toBe(CONCEPTS.length);
    const late = renderPanel(fx("act5").state, view({ panel: "codex" }));
    expect(late).not.toContain("concept locked");
    expect(late).toContain("dcard");
  });

  it("tree shows ancestors and descendants as clickable chips", () => {
    // Any sheep on record (sold ones too) with a grandparent, in the latest fixture that has one.
    const gp = (st: GameState) => Object.keys(st.sheep).find((id) => { const x = st.sheep[id]!; return x.dam && (st.sheep[x.dam]?.dam || st.sheep[x.sire ?? ""]?.dam); });
    const f = [...FX].reverse().find((x) => x.state.unlocks.includes("tree") && gp(x.state))!;
    expect(f, "a fixture with three generations").toBeTruthy();
    const s = f.state;
    const lamb = gp(s)!;
    const h = renderPanel(s, view({ panel: "tree", sheepId: lamb }));
    expect(h).toContain(`data-sheep="${s.sheep[lamb]!.dam}"`);
    expect(h).toContain("Grandparents");
    expect(h).toMatch(/>Lambs<|No lambs yet/);
    // a connected tree: SVG lines and portraits in the nodes
    expect(h).toContain('<svg class="ftree-lines"');
    expect(h).toMatch(/<path class="(dam|sire)/);
    expect(h).toContain('class="t-face"><img');
  });

  it("report shows each mating's forecast next to the lambs born", () => {
    const f = fx("afterFirst");
    const h = renderPanel(f.state, view({ panel: "report", report: f.report }));
    expect(Object.keys(f.report!.matings).length).toBeGreaterThan(0);
    expect(h.match(/class="reveal"/g)?.length).toBe(Object.keys(f.report!.matings).length);
    for (const l of f.report!.lambs) expect(h).toContain(`data-sheep="${l.id}"`);
    expect(h).toContain("You expected");
    expect(h).toContain("act-banner");
    expect(h).toContain("data-close");
  });

  it("ending celebrates the Golden Fleece with stats, quotes the forecast seen, and lets you keep farming", () => {
    const s = fx("act5").state;
    const h = renderPanel(s, view({ panel: "ending" }));
    expect(h).toContain("data-close");
    expect(h).toContain("data-newgame");
    expect(h).toContain("lambs born");
    expect(h).toContain("The Golden Fleece");
    expect(h).toContain("data-ending-golden");
    expect(h).toContain(s.ending!.golden!.seen.text);
    expect(h).not.toMatch(/registry|breed of your own/i);
  });

  it("the show panel's Golden Fleece has a real entry with the forecast, and the report's card quotes the forecast seen", async () => {
    const core = await import("../core/index.js");
    const { fastForward } = await import("../debug.js");
    const s = fastForward(7, 5, undefined, true).state;
    const before = renderPanel(s, view({ panel: "show" }));
    expect(before).toContain('data-entergolden="1"');
    expect(before).not.toContain("Entries open soon");
    checkCommon(before, s, "show/golden");
    const e = core.enterGolden(s, true)!;
    const after = renderPanel(s, view({ panel: "show" }));
    expect(after).toContain('data-entergolden="0"');
    expect(after).toContain(e.seen.text);
    const show = s.fair.nextSeason;
    let r = core.advanceSeason(s);
    while (r.endedSeason < show) r = core.advanceSeason(s);
    const rep = renderPanel(s, view({ panel: "report", report: r }));
    expect(rep).toContain('data-golden-result data-met="1"');
    expect(rep).toContain(e.seen.text);
    expect(rep).toContain("data-ending");
    checkCommon(rep, s, "report/golden");
    // Before the last chapter there is no Golden Fleece section at all.
    const c5 = fastForward(7, 4).state;
    expect(renderPanel(c5, view({ panel: "show" }))).not.toContain("data-golden");
  });

  it("settings has motion, sound, export, import and a confirmed new game", () => {
    const s = fx("fresh").state;
    const h = renderPanel(s, view({ panel: "settings" }));
    expect(h).toContain('data-toggle="motion"');
    expect(h).toContain('data-toggle="sound"');
    expect(h).toMatch(/<input type="range"[^>]*data-volume/);
    const off = renderPanel(s, view({ panel: "settings", sound: { on: false, volume: 0.4 } }));
    expect(off).toContain('aria-checked="false"');
    expect(off).toMatch(/value="40" data-volume[^>]*disabled/);
    expect(h).toContain("data-export");
    expect(h).toContain("data-import");
    expect(h).not.toContain("data-newgame");
    expect(renderPanel(s, view({ panel: "settings", tab: "confirm-new" }))).toContain("data-newgame");
  });

  it("hud has the season, coins, flock, goal and sleep with planned count", () => {
    const s = structuredClone(fx("midAct1").state) as GameState;
    const h = hudHtml(s, view());
    expect(h).toContain("data-sleep");
    expect(h).toContain('data-open="board"');
    expect(h).toContain('data-open="market"');
    expect(h).toContain('data-open="orders"');
    expect(h).toContain(`${s.flock.length}<span class="dim">/${s.flockCap}`);
    expect(hudHtml(fx("fresh").state, view())).not.toContain('data-open="orders"');
  });

  it("explains growing lambs when they block planning, with a market link", () => {
    const s = structuredClone(fx("afterFirst").state) as GameState;
    const lamb = s.flock.map((id) => s.sheep[id]!).find((x) => !isAdult(x, s.season))!;
    expect(lamb).toBeDefined();
    s.plans = {};
    s.season = Math.max(s.season, 1); // not the first-season hint
    // No grown sheep of the lamb's sex: planning is blocked until it grows up.
    s.flock = s.flock.filter((id) => s.sheep[id]!.sex !== lamb.sex || !isAdult(s.sheep[id]!, s.season));
    s.hiredRam = null;
    s.lesson = null; // (a lesson card takes the hint's place)
    const h = hudHtml(s, view());
    expect(h).toContain(`No ${lamb.sex} is ready to breed`);
    expect(h).toMatch(/still growing — (she|he|the first) can breed from Year \d+, (Spring|Summer|Autumn|Winter)\./);
    expect(h).toContain('class="link" data-open="market"');
    const f = forecastPanelHtml(s, view({ panel: "forecast", sheepId: lamb.id }));
    expect(f).toContain(`can breed from ${seasonLabel(lamb.born + 2)}`);
    expect(f).toContain('data-open="market"');
  });

  it("market lists farm improvements with a forecast and a Buy button", () => {
    const s = structuredClone(fx("act3").state) as GameState;
    s.money = 1000;
    const h = renderPanel(s, view({ panel: "market" }));
    expect(h).toContain("Farm improvements");
    for (const id of ["paddock", "terrier", "collie", "maremma", "cat", "barn", "shearing"]) expect(h).toContain(`data-upgrade="${id}"`);
    expect(h).toContain("pays for itself");
    // dogs show the odds a fox / a wolf gets a lamb, now and with that dog; the cat shows the mice cost
    // (rows where nothing would change are left out: the act-3 flock may have a bold sheep keeping foxes off)
    const noBold = structuredClone(s) as GameState;
    for (const id of noBold.flock) noBold.sheep[id]!.phenotype["boldness"] = 2;
    const nb = renderPanel(noBold, view({ panel: "market" }));
    expect(nb).toMatch(/A fox gets a lamb[\s\S]*with Pip/);
    expect(nb).toMatch(/A wolf gets a lamb[\s\S]*with Samson/);
    expect(nb).toMatch(/Pip is no help against a wolf/);
    expect(h).toMatch(/mouse season costs[\s\S]*with Mog/);
    s.upgrades = ["collie"];
    const owned = renderPanel(s, view({ panel: "market" }));
    expect(owned).not.toContain('data-upgrade="collie"');
    expect(owned).toContain('data-open="animal" data-sheep-id="collie"');
  });

  it("the sheep card shows fondness hearts, whether you've said hello, the wool effect and a treat with its forecast", () => {
    const s = structuredClone(fx("afterFirst").state) as GameState;
    const id = s.flock.find((x) => isAdult(s.sheep[x]!, s.season))!;
    let h = renderPanel(s, view({ panel: "sheep", sheepId: id }));
    expect(h).toContain('class="hearts');
    expect(h).toContain(`data-treat="${id}"`);
    expect(h).toContain("Give a treat");
    expect(h).toMatch(/would go from/);
    expect(h).not.toContain("said hello this season");
    greetAnimal(s, id);
    giveTreat(s, id);
    h = renderPanel(s, view({ panel: "sheep", sheepId: id }));
    expect(h).toContain("said hello this season");
    expect(h).toContain("Treat given");
    expect(h).not.toContain(`data-treat="${id}"`);
    // market sheep are not yours: no care box
    expect(renderPanel(s, view({ panel: "sheep", sheepId: s.market[0]! }))).not.toContain("data-treat");
    // the number out of 100 only with numbers
    expect(h).not.toMatch(/\d+\/100/);
    const n = structuredClone(fx("act3").state) as GameState;
    const nid = n.flock[0]!;
    expect(renderPanel(n, view({ panel: "sheep", sheepId: nid }))).toMatch(/\d+\/100/);
  });

  it("the animal card shows a dog's job, its fondness and a treat; without animals it points to the market", () => {
    const s = structuredClone(fx("act3").state) as GameState;
    expect(renderPanel(s, view({ panel: "animal" }))).toContain('data-open="market"');
    s.upgrades = [...(s.upgrades ?? []), "maremma", "cat"];
    const h = renderPanel(s, view({ panel: "animal", sheepId: "maremma" }));
    expect(h).toContain("Samson");
    expect(h).toMatch(/A wolf gets a lamb/);
    expect(h).toContain('data-treat="maremma"');
    expect(h).toContain('data-sheep-id="cat"'); // the other animals
    const c = renderPanel(s, view({ panel: "animal", sheepId: "cat" }));
    expect(c).toMatch(/mice/);
  });

  it("a native bird's card: here (hearts, kai, its gift, a leaving warning) or not yet (its checklist); the board lists birds", () => {
    const s = structuredClone(fx("act3").state) as GameState;
    const away = renderPanel(s, view({ panel: "animal", sheepId: "kiwi" }));
    expect(away).toContain('data-bird="kiwi"');
    expect(away).toContain('data-here="0"');
    expect(away).toMatch(/data-bird-needs="kiwi"/);
    expect(away).toMatch(/trapping line/);
    s.birds = { tui: { here: true, low: 0 } };
    s.care = { ...(s.care ?? {}), tui: { level: 5, greeted: -1, treated: -1, cared: s.season } };
    const tui = renderPanel(s, view({ panel: "animal", sheepId: "tui" }));
    expect(tui).toContain('data-here="1"');
    expect(tui).toContain('data-treat="tui"');
    expect(tui).toMatch(/Bring kai · 1/);
    expect(tui).toMatch(/data-bird-leaves="2"/);
    expect(tui).toMatch(/Not yet: it needs to trust you more/);
    expect(tui).not.toMatch(/brush/i);
    checkCommon(tui, s, "animal/tui");
    s.birds.ruru = { here: true, low: 0 };
    expect(renderPanel(s, view({ panel: "animal", sheepId: "ruru" }))).not.toContain("data-treat"); // a hello is all it wants
    const board = renderPanel(s, view({ panel: "board" }));
    expect(board).toContain('data-sheep-id="tui"');
    expect(board).toMatch(/The kākā\?/); // chapter come, bird not yet: a "?" chip
  });

    it("the report shows what happy sheep added, mice, and a wolf seen off by a dog", () => {
    const s = structuredClone(fx("act3").state) as GameState;
    const r = { ...fx("act3").report! };
    r.fondBonus = 7;
    r.mice = { wool: 3, feed: 2, without: 12, cat: true, text: "Mice got into the barn. Mog caught most of them." };
    r.event = { kind: "wolf", season: s.season - 1, colour: null, sheep: null, saved: true, text: "The wolf came by night, but Samson the Maremma stood over the flock.", dog: "maremma" };
    const h = renderPanel(s, view({ panel: "report", report: r }));
    expect(h).toContain("Happy sheep: <b>+7</b>");
    expect(h).toMatch(/<li class="[^"]*ev-mice[^"]*"><svg class="ic ic-mouse/);
    expect(h).toMatch(/<li class="[^"]*ev-wolf[^"]*"><svg class="ic ic-wolf/);
    expect(h).toContain("Good dog, Samson!");
  });

  it("escapes names", () => {
    const s = structuredClone(fx("afterFirst").state) as GameState;
    s.sheep[s.flock[0]!]!.name = `<img onerror=x>"Bo`;
    for (const panel of ["sheep", "market", "forecast", "vet", "board"] as PanelName[]) {
      const h = renderPanel(s, view({ panel, sheepId: s.flock[0]! }));
      expect(h, panel).not.toContain("<img onerror");
    }
  });
});

describe("presentation", () => {
  it("the sheep card has a live-portrait slot and a personality line; boldness numbers only with numbers", () => {
    const early = fx("afterFirst").state;
    const id = early.flock[0]!;
    const h = renderPanel(early, view({ panel: "sheep", sheepId: id }));
    expect(h).toContain(`data-live-portrait-slot="${id}"`);
    expect(h).toContain(personalityLine(early.sheep[id]!).replace(/'/g, "&#39;"));
    expect(h).toMatch(/class="persona (shy|calm|curious|bold)"/);
    expect(h).toContain("click to say hello");
    expect(visible(h)).not.toContain("boldness");
    const late = fx("act3").state;
    const lid = late.flock[0]!;
    expect(renderPanel(late, view({ panel: "sheep", sheepId: lid }))).toMatch(/boldness \d+\.\d/);
  });

  it("forecast litters use rendered lamb portraits when the view can draw them, one per chance in ten", () => {
    const s = fx("fresh").state;
    const looks: string[] = [];
    const h = renderPanel(s, view({ panel: "forecast", lambArt: (l) => { looks.push(`${l.wool}/${l.pattern}/${l.horns}`); return PORTRAIT; } }));
    const ten = h.replace(/<div class="litter-long">.*?<\/span><\/div>/s, "");
    expect(ten.match(/class="lamb-tile art/g)?.length).toBe(10);
    // Each lamb is drawn in its forecast colour (a valid wool hex), and white lambs wear a "?".
    for (const l of looks) expect(l).toMatch(/^#[0-9A-F]{6}\//);
    expect(ten.match(/data-wool="#[0-9A-F]{6}"/g)?.length).toBe(10);
    expect(h).toContain("Each lamb = one chance in ten");
    expect(looks.length).toBeGreaterThanOrEqual(10);
    expect(visible(h)).not.toContain("%");
  });

  it("odds meters share one labelled style with scale words", () => {
    const s = fx("act3").state;
    const f = renderPanel(s, view({ panel: "show" }));
    for (const w of ODDS_SCALE) expect(f).toContain(`>${w}<`);
    expect(f).toContain('role="meter"');
    const vet = renderPanel(fx("act3").state, view({ panel: "vet" }));
    expect(vet).toContain('class="meter2 learn');
    expect(vet).toContain(">loads<");
    const fore = renderPanel(fx("afterFirst").state, view({ panel: "forecast" }));
    expect(fore).toContain('class="meter2 learn');
  });

  it("range bars have an axis in words and labelled markers for both parents, the flock and the lamb", () => {
    const s = fx("act3").state;
    const h = renderPanel(s, view({ panel: "forecast" }));
    expect(h).toContain("← finer");
    expect(h).toContain("coarser →");
    expect(h).toContain("heavier →");
    expect(h.match(/class="pin ewe/g)?.length).toBe(2);
    expect(h.match(/class="pin ram/g)?.length).toBe(2);
    expect(h).toContain("where most lambs from this pair would land");
    expect(h).toMatch(/class="b-lbl"><svg class="ic ic-sheep inl"[\s\S]*?<\/svg> lamb/); // the expected lamb, with a sheep icon
  });

  it("the season report flips each born lamb and rings the forecast lamb it matched", () => {
    const f = fx("afterFirst");
    const h = renderPanel(f.state, view({ panel: "report", report: f.report }));
    expect(h.match(/class="born flip/g)?.length).toBe(f.report!.lambs.filter((l) => f.report!.matings[l.dam ?? ""]).length);
    expect(h).toContain('class="f-back"');
    expect(h).toMatch(/lamb-tile[a-z ]* hit/);
  });

  it("the story track shows six chapter milestones in the board and a mini track in the HUD", () => {
    for (const name of ["fresh", "act3"]) {
      const s = fx(name).state;
      const b = renderPanel(s, view({ panel: "board" }));
      const track = b.slice(b.indexOf('class="act-track'));
      expect(track.match(/<li class="(done|now|later)"/g)?.length, name).toBe(6);
      expect(track.match(/<li class="done"/g)?.length ?? 0, name).toBe(s.act);
      expect(b).toContain(`Story progress: chapter ${s.act + 1} of 6`);
      expect(b).toContain(`Chapter ${s.act + 1} · `);
      expect(hudHtml(s, view())).toContain('class="act-track mini"');
    }
  });
});

describe("tutorial", () => {
  it("the title offers the tutorial first, and a skip", () => {
    const f = fx("fresh");
    const h = renderPanel(f.state, view({ panel: "title", hasSave: false }));
    expect(h.indexOf('data-tutorial="start"')).toBeGreaterThan(-1);
    expect(h.indexOf('data-tutorial="start"')).toBeLessThan(h.indexOf("Skip tutorial"));
    expect(h).toMatch(/class="primary big" data-tutorial="start"/);
  });

  it("settings can replay the tutorial after a confirm", () => {
    const s = fx("act2").state;
    expect(renderPanel(s, view({ panel: "settings" }))).toContain('data-tab="confirm-tutorial"');
    expect(renderPanel(s, view({ panel: "settings", tab: "confirm-tutorial" }))).toContain('data-tutorial="start"');
  });

  it("the mentor speaks at every step within the rules, points at something and completes on the real action", () => {
    const g = newTutorialGame(7);
    const t = g.tutorial!;
    const seen: string[] = [];
    const check = (v: View) => {
      const h = mentorHtml(g, v);
      checkCommon(h, g, `mentor/${tutorialStep(g)}`);
      checkCommon(hudHtml(g, v), g, `hud/${tutorialStep(g)}`);
      seen.push(tutorialStep(g)!);
      // One idea a step: short (at most four sentences outside a figure).
      const words = h.replace(/<div class="m-figure">[\s\S]*?<\/div><div class="m-after">/, "").replace(/<[^>]+>/g, " ");
      expect((words.match(/[.!?](\s|$)/g) ?? []).length, `mentor/${tutorialStep(g)} is too long`).toBeLessThanOrEqual(6);
      return h;
    };
    /** Plan the pair again from the field: the ewe, Find a mate, Plan. */
    const again = () => {
      let v = view();
      expect(tutorialTarget(g, v)).toEqual({ kind: "sheep", id: t.ewe });
      v = view({ panel: "sheep", sheepId: t.ewe });
      expect(tutorialTarget(g, v)).toEqual({ kind: "html", selectors: ["#overlay [data-findmate]"] });
      v = view({ panel: "forecast", sheepId: t.ewe });
      expect(check(v)).toContain("Plan this mating");
      expect(tutorialStepMet(g, v)).toBe(false);
      planMating(g, t.ewe, t.ram);
      expect(tutorialStepMet(g, v)).toBe(true);
      return v;
    };
    /** Sleep: the step ends on the report with the new lamb. */
    const sleep = (id: "sleep" | "sleep2" | "sleep3") => {
      check(view());
      expect(tutorialTarget(g, view())).toEqual({ kind: "html", selectors: ["#hud [data-sleep]"] });
      const r = advanceSeason(g);
      const v = view({ panel: "report", report: r });
      expect(tutorialStepMet(g, v)).toBe(true);
      advanceTutorial(g, id);
      return { r, v };
    };
    // 1: the ewe in the field
    let v = view();
    check(v);
    expect(tutorialTarget(g, v)).toEqual({ kind: "sheep", id: t.ewe });
    expect(tutorialStepMet(g, v)).toBe(false);
    v = view({ panel: "sheep", sheepId: t.ewe });
    expect(tutorialStepMet(g, v)).toBe(true);
    advanceTutorial(g, "ewe");
    // 2: the ram, with the ewe's card explained in a sentence
    expect(check(v)).toContain("what you know about her");
    expect(tutorialTarget(g, v)).toEqual({ kind: "sheep", id: t.ram });
    v = view({ panel: "sheep", sheepId: t.ram });
    advanceTutorial(g, "ram");
    // 3: find a mate
    check(v);
    expect(tutorialTarget(g, v)).toEqual({ kind: "html", selectors: ["#overlay [data-findmate]"] });
    v = view({ panel: "forecast", sheepId: t.ram });
    advanceTutorial(g, "forecast");
    // 4: plan — one sentence on the ten-lamb forecast, no Punnet square yet
    const pl = check(v);
    expect(pl).toContain("one chance in ten");
    expect(pl).not.toContain('class="punnet');
    expect(renderPanel(g, v)).toContain(`data-plan="${t.ewe}:${t.ram}"`);
    planMating(g, t.ewe, t.ram);
    advanceTutorial(g, "plan");
    // 5–6: sleep; the first lamb is plain white and polled, with no card and no codex
    let { r, v: rv } = sleep("sleep");
    const l1 = r.lambs[0]!;
    expect([l1.phenotype["family"], l1.phenotype["horns"]]).toEqual(["white", "polled"]);
    const r1 = check(rv);
    expect(r1).toContain(`${l1.name}</b>, white`);
    expect(r1).toContain("two seasons");
    expect(renderPanel(g, rv)).not.toContain('data-unlocked="cards"');
    expect(tutorialTarget(g, rv)).toEqual({ kind: "html", selectors: ["#overlay .row [data-close].primary"] });
    expect(tutorialStepMet(g, view())).toBe(true);
    advanceTutorial(g, "lamb1");
    // 7–8: the same pair again; the horned lamb, its card and the codex
    expect(check(view())).toContain("what else these two can give us");
    again();
    advanceTutorial(g, "again");
    ({ r, v: rv } = sleep("sleep2"));
    const l2 = r.lambs[0]!;
    expect([l2.phenotype["family"], l2.phenotype["horns"]]).toEqual(["white", "horned"]);
    expect(check(rv)).toContain("<b>horns</b>");
    const rep2 = renderPanel(g, rv);
    expect(rep2).toContain('class="dcard');
    expect(rep2).toContain('data-unlocked="cards"');
    advanceTutorial(g, "horns");
    // 10: the Punnet square after the surprise — two copies, 3 polled : 1 horned, tied to "one in four"
    v = view();
    const pq = check(v);
    expect(pq).toContain('class="punnet');
    expect(pq).toContain('data-dom="3" data-rec="1"');
    expect(pq).toContain("about one lamb in four");
    expect(pq).toContain("no-horns copy");
    expect(pq).not.toContain('class="p-let"');
    expect(pq).toContain('data-tutorial="ack"');
    expect(tutorialTarget(g, v)).toEqual({ kind: "sheep", id: l2.id });
    const withNums = structuredClone(g) as GameState;
    withNums.unlocks.push("numbers");
    expect(mentorHtml(withNums, v)).toContain('<span class="p-let">P</span>');
    advanceTutorial(g, "punnet");
    // 11–13: once more; the coloured (red) lamb
    again();
    advanceTutorial(g, "again2");
    ({ r, v: rv } = sleep("sleep3"));
    const l3 = r.lambs[0]!;
    expect(l3.phenotype["family"]).toBe("red");
    expect(check(rv)).toContain("<b>red</b>");
    expect(check(rv)).not.toContain("black");
    advanceTutorial(g, "colour");
    // 14: where did the colour come from — the same square with the hidden colour copy, and the red paint
    const why = check(view());
    expect(why).toContain('data-gene="colour"');
    expect(why).toContain('data-dom="3" data-rec="1"');
    expect(why).toContain("colour copy");
    expect(why).toContain("red paint");
    advanceTutorial(g, "why");
    // 15: the market
    v = view({ panel: "market" });
    expect(check(v)).toContain("nothing known");
    buySheep(g, cheapestMarketEwe(g)!.id);
    expect(tutorialStepMet(g, v)).toBe(true);
    advanceTutorial(g, "market");
    // 16: the goal, in plain words
    const goal = check(v);
    expect(goal).toContain("blue doses");
    expect(goal).toContain("true blue");
    advanceTutorial(g, "goal");
    // 17: your flock — no neighbour, no extra sheep
    const done = check(v);
    expect(done).not.toContain("Granny Moss");
    for (const id of g.flock) expect(done).toContain(g.sheep[id]!.name);
    expect(g.flock).toHaveLength(6);
    advanceTutorial(g, "done");
    expect(mentorHtml(g, v)).toBe("");
    expect([...new Set(seen)]).toEqual(TUTORIAL_STEPS.map((d) => d.id));
  });
});

describe("mini-lesson card", () => {
  it("shows Old Tom's step with Skip, a button only on informational steps, and waits behind the report", async () => {
    const { newGame, advanceSeason: adv, advanceLesson } = await import("../core/index.js");
    const g = newGame(14);
    while (g.season < 4) { g.money = 80; adv(g); }
    expect(g.lesson).toEqual({ id: "vet", step: 1 });
    const h = lessonMentorHtml(g, view());
    expect(h).toContain('data-lesson="vet"');
    expect(h).toContain('data-lesson="skip"');
    expect(h).not.toContain('data-lesson="ack"');
    expect(h).toContain("Old Tom");
    expect(h).not.toMatch(GENOTYPE);
    expect(lessonTarget(g, view())).toEqual({ kind: "spot", id: "vet", rings: ["#hud [data-open=vet]"] });
    expect(lessonMentorHtml(g, view({ panel: "report" }))).toBe("");
    expect(lessonTarget(g, view({ panel: "report" }))).toBeNull();
    // The HUD hint makes room for the lesson card.
    expect(hudHtml(g, view())).not.toContain("hud-hint");
    advanceLesson(g, "vet");
    g.sheep[g.flock[0]!]!.tested["D"] = "tested";
    advanceLesson(g, "test");
    expect(lessonMentorHtml(g, view({ panel: "vet" }))).toContain('data-lesson="ack"');
  });
});

describe("settings: Detail", () => {
  it("offers Auto / Full / Lite with the saved choice pressed, and says when auto has gone lite", () => {
    const f = FX[0]!;
    const base = { ...f.view, panel: "settings" as PanelName };
    const html = (d: View["detail"]) => renderPanel(f.state, { ...base, detail: d });
    const auto = html({ pref: "auto", now: "full" });
    expect([...auto.matchAll(/data-detail="(auto|full|lite)"/g)].map((m) => m[1])).toEqual(["auto", "full", "lite"]);
    expect(auto).toMatch(/class="seg-b on" data-detail="auto"/);
    expect(html({ pref: "lite", now: "lite" })).toMatch(/class="seg-b on" data-detail="lite"/);
    expect(html({ pref: "auto", now: "lite" })).toContain("Auto · lite");
    expect(auto).not.toContain("Auto · lite");
  });
});


describe("forecast hint agrees with the headline", () => {
  it("the true-blue hint chip says 'long shot' exactly when the headline does", async () => {
    const { newGame, forecastCross, blueText, LONG_SHOT } = await import("../core/index.js");
    const { hintFor, longShotLook } = await import("./forecast.js");
    const g = newGame(7);
    const ewe = g.flock.find((id) => g.sheep[id]!.sex === "ewe")!, ram = g.flock.find((id) => g.sheep[id]!.sex === "ram")!;
    const f = forecastCross(g, ewe, ram);
    for (const p of [0.02, 0.06, 0.079, 0.08, 0.1, 0.14, 0.2, 0.5]) {
      const ff = { ...f, trueBlue: p, swatches: [{ ...f.swatches[0]!, p: 1 - p }, { ...f.swatches[0]!, key: "blue:vivid", word: "vivid blue", p, trueBlue: true, hidden: false }] };
      ff.blueText = blueText(p);
      const hint = hintFor(g, ff, "trueblue");
      expect(/long shot/.test(hint), `${p}: hint "${hint}" vs headline "${ff.blueText}"`).toBe(/long shot/i.test(ff.blueText));
      expect(/long shot/.test(hint)).toBe(p < LONG_SHOT);
      // and the marker swatch is there exactly for those
      expect(longShotLook(ff) !== null).toBe(p < LONG_SHOT && p > 0.005);
    }
  });
});

describe("long shots read the same everywhere", () => {
  it("the marker, the legend and the hint line name the same long shots", async () => {
    const { litterRow, litterKey, litterWords } = await import("./forecast.js");
    const { colourText, longShotNames } = await import("../core/index.js");
    const sw = (key: string, word: string, p: number, extra: Record<string, unknown> = {}) =>
      ({ key, word, name: word, family: "red", hex: "#C8322F", p, hidden: false, trueBlue: false, band: "bright", intensity: 0.5, ...extra });
    const swatches = [
      sw("snow-white", "snow-white", 0.72, { hidden: true, family: "white" }), sw("orange:bright", "bright orange", 0.15),
      sw("blue:vivid", "vivid blue", 0.05, { trueBlue: true }), sw("purple:soft", "soft purple", 0.04), sw("purple:vivid", "vivid purple", 0.03),
    ];
    const f = { swatches, trueBlue: 0.05, horns: {}, pattern: {} } as never;
    const state = fixtures()[0]!.state;
    const names = longShotNames(swatches);
    expect(names).toEqual(["true blue", "soft purple", "vivid purple"]);
    const row = litterRow(state, f, false, null), key = litterKey(state, f, null);
    for (const n of names) { expect(row).toContain(n); expect(key).toContain(n); }
    expect(row).not.toContain("vivid blue");
    expect(key).not.toContain("vivid blue");
    expect(colourText(f)).toContain("true blue, soft purple or vivid purple");
    expect(litterWords(state, f)).toContain("true blue, soft purple or vivid purple");
  });
});

describe("fleece lot description", () => {
  it("never repeats a word, across every wool type, fineness band and clip size", async () => {
    const { lotDescription } = await import("./woolshed.js");
    const { WOOL_TYPES } = await import("../core/index.js");
    for (const t of WOOL_TYPES) for (const um of [14, 19, 22, 26, 30, 35, 40]) for (const kg of [2, 8, 14]) {
      const line = lotDescription(t, um, kg);
      const words = line.toLowerCase().split(/[^a-z]+/).filter(Boolean);
      expect(new Set(words).size, line).toBe(words.length);
    }
    expect(lotDescription("strong", 30, 14)).toBe("Strong, a heavy clip");
  });
});

describe("rare wools in the panels", () => {
  /** The act-3 fixture with every rare wool planted (a grown sheep each, its carrier parents on record). */
  async function rareFarm(): Promise<{ s: GameState; steel: string; dam: string; sire: string }> {
    const core = await import("../core/index.js");
    const s = core.deserialize(core.serialize(fx("act3").state));
    s.money = 400;
    let steel = "";
    for (const id of core.RARE_IDS) { const x = core.plantRareSheep(s, id); if (id === "steel") steel = x.id; }
    core.updateDiscoveries(s);
    const dam = s.sheep[steel]!.dam!, sire = s.sheep[steel]!.sire!;
    s.sheep[dam]!.ill = false; s.sheep[sire]!.ill = false; // a hard winter may have left them poorly in the fixture
    return { s, steel, dam, sire };
  }

  it("the codex's Rare wools page fills in as wools are seen, six silhouettes in all, with no genotype letters", async () => {
    const core = await import("../core/index.js");
    const plain = core.deserialize(core.serialize(fx("act3").state));
    plain.rareSeen = {};
    const none = renderPanel(plain, view({ panel: "codex", tab: "rare" }));
    expect((none.match(/class="rare-card[" ]/g) ?? []).length).toBe(6);
    expect((none.match(/data-found="1"/g) ?? []).length).toBe(0);
    const { s } = await rareFarm();
    const all = renderPanel(s, view({ panel: "codex", tab: "rare" }));
    expect((all.match(/data-found="1"/g) ?? []).length).toBe(6);
    expect((all.match(/<svg class="rare-sil/g) ?? []).length).toBe(6);
    checkCommon(all, s, "codex/rare"); checkCommon(none, plain, "codex/rare/empty");
    s.rareSeen = { steel: s.season };
    expect((renderPanel(s, view({ panel: "codex", tab: "rare" })).match(/data-found="1"/g) ?? []).length).toBe(1);
    expect(renderPanel(s, view({ panel: "codex" }))).toContain('data-tab="rare"');
  });

  it("the sheep card names the wool, and carriers show in the know line", async () => {
    const { s, steel, dam } = await rareFarm();
    const h = renderPanel(s, view({ panel: "sheep", sheepId: steel }));
    expect(h).toContain("Steel wool");
    expect(h).toContain('data-rare-wool="steel"');
    checkCommon(h, s, "sheep/steel");
    const hd = renderPanel(s, view({ panel: "sheep", sheepId: dam }));
    expect(hd).toMatch(/carries a hidden steel wool copy/);
    checkCommon(hd, s, "sheep/carrier");
  });

  it("the vet offers the screen, and lists the six genes once it is done", async () => {
    const { s, dam } = await rareFarm();
    const before = renderPanel(s, view({ panel: "vet", tab: dam }));
    expect(before).toContain(`data-screen="${dam}"`);
    expect(before).toContain("Six rare wool genes at once");
    checkCommon(before, s, "vet/before");
    const { vetScreen } = await import("../core/index.js");
    vetScreen(s, dam);
    const after = renderPanel(s, view({ panel: "vet", tab: dam }));
    expect((after.match(/data-rare-fact=/g) ?? []).length).toBe(6);
    expect(after).toContain('data-screened="1"');
    expect(after).not.toContain("data-screen-expected");
    const kept = renderPanel(s, view({ panel: "vet", tab: dam, screened: { [dam]: "A screen would show what is hiding." } }));
    expect(kept).toContain("Before the screen: A screen would show what is hiding.");
    expect(kept).not.toMatch(/has no [a-zé -]+ copy/);
    checkCommon(after, s, "vet/after");
    // The screen opens with chapter index 3 ("True blue"): not a chapter earlier.
    const early = structuredClone(fx("act2").state) as GameState;
    early.act = 2;
    expect(renderPanel(early, view({ panel: "vet" }))).not.toContain("data-screen=");
  });

  it("a carrier pair's forecast says the rare wool in words, with a band; the lamb that shows it gets the banner and sparkle", async () => {
    const { s, dam, sire } = await rareFarm();
    const h = renderPanel(s, view({ panel: "forecast", sheepId: dam, mateId: sire }));
    expect(h).toContain('data-rare-chance="steel"');
    expect(h).toMatch(/could have steel wool/);
    checkCommon(h, s, "forecast/rare");
    // a report with a steel lamb in it
    const core = await import("../core/index.js");
    const lamb = core.plantRareSheep(s, "steel");
    s.sheep[lamb.id]!.born = s.season;
    const report = { ...fx("act3").report!, lambs: [s.sheep[lamb.id]!], matings: { [dam]: sire }, forecastsSeen: {}, rareLambs: [{ id: lamb.id, wool: "steel", first: true, expected: 0.25 }] };
    const r = renderPanel(s, view({ panel: "report", report }));
    expect(r).toContain('data-rare-lamb="steel"');
    expect(r).toContain("Well, I&#39;ll be. Never seen a fleece do that.");
    expect(r).toContain("born flip surprise rare");
    expect(r).toMatch(/You expected steel wool: about one lamb in four/);
    checkCommon(r, s, "report/rare");
  });

  it("a sport's card reads \"is a sport, a brand-new mutation\"", async () => {
    const core = await import("../core/index.js");
    const { s } = await rareFarm();
    const po = core.plantRareSheep(s, "pohutukawa");
    core.updateDiscoveries(s);
    const card = s.discoveries.find((d) => d.kind === "sport" && d.sheep === po.id)!;
    expect(card).toBeDefined();
    const h = renderPanel(s, view({ panel: "codex" }));
    expect(h).toContain("is a sport, a brand-new mutation!");
    expect(h).toContain("A sport!");
  });
});

describe("forecast wording edges", () => {
  it("blueText: none only at 0, faint under 0.5%, odds at 0.85 and 0.08", async () => {
    const { blueText } = await import("../core/index.js");
    expect(blueText(0.004)).toMatch(/^A faint chance/);
    expect(blueText(0)).toMatch(/^No true blue/);
    expect(blueText(0.005)).not.toMatch(/^No true blue/);
    expect(blueText(0.85)).toBe("Very likely — about four lambs in five would be true blue.");
    expect(blueText(0.08)).toBe("Unlikely, but it happens — about one lamb in ten would be true blue.");
  });
  it("the horn key matches the ten tiles", async () => {
    const { hornKey } = await import("../core/index.js");
    expect(hornKey(0.96)).toBe("almost all horned");
    expect(hornKey(0.996)).toBe("all horned");
    expect(hornKey(0.5)).toBe("about one in two horned");
  });
  it("goalLine at 0.995 says every lamb, and thin data is flagged", async () => {
    const { newGame, forecastCross, flockStats } = await import("../core/index.js");
    const { goalLine, woolHint, rangeBar } = await import("./forecast.js");
    const g = newGame(7);
    const ewe = g.flock.find((id) => g.sheep[id]!.sex === "ewe")!, ram = g.flock.find((id) => g.sheep[id]!.sex === "ram")!;
    const f = forecastCross(g, ewe, ram);
    expect(goalLine({ ...f, vivid: 0.995 }, "colour:vivid")).toMatch(/^Every lamb should be a vivid colour/);
    const fin = flockStats(g, "fineness");
    const avg = { ...f, fineness: { ...f.fineness, mean: fin.mean + 0.1 * fin.sd } };
    expect(woolHint(g, avg)).toContain("about average");
    const near = { ...f, fineness: { ...f.fineness, mean: fin.mean + 0.35 * fin.sd } };
    expect(woolHint(g, near)).toContain("likely about average");
    const lean = { ...f, fineness: { ...f.fineness, mean: fin.mean + 0.6 * fin.sd } };
    expect(woolHint(g, lean)).toContain("may be coarser than most");
    expect(woolHint(g, { ...f, fineness: { ...f.fineness, mean: fin.mean - 0.6 * fin.sd } })).toContain("may be finer than most");
    const q = { ...f.fineness, h2: { ...f.fineness.h2, pairs: 3 } };
    const marks = { ewe: { value: 1, art: "", name: "A" }, ram: { value: 2, art: "", name: "B" }, flock: 1.5 };
    expect(rangeBar(g, "Fineness", "µm", q, 0, 3, marks, ["finer", "coarser"])).toContain("Only a rough guess");
  });
});
