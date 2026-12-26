# Blue Sheep

Blue Sheep is a cozy, turn-based sheep-breeding game built on realistic genetics. The player predicts what a mating will produce, breeds, and uncovers hidden alleles, working toward a blue sheep and then a breed of their own. It is a TypeScript monorepo (npm workspaces, Vite, vitest, Three.js).

## Before you edit

1. Read `STATE.md`: where the work stands, and what was decided.
2. Find your path below, and read that contract section only (`docs/CONTRACTS.md` is the index; each section is one short file).
3. After the edit, `npm run probe:changed` picks and runs the probe steps for the files you changed.

| You are changing | Read first |
|---|---|
| `packages/genetics/`, `packages/inference/` | contracts/09, and 10 for colour |
| `core/` | contracts/03, plus the feature's own: 01 chapters and pacing, 11 breeds, 12 wool store, 13 woolshed, 14 rare wools, 15 show, 16 ending, 17 birds |
| `ui/` | contracts/05; `docs/DESIGN.md` for the forecast panel |
| `world3d/` | contracts/04, which lists what each file holds |
| `app.ts`, `debug.ts`, deep links, `window.__game` | contracts/06 and 08 |
| `probe/` | `packages/game/probe/README.md` |
| gameplay, or something not built yet | `docs/DESIGN.md`, then the section of `docs/DESIGN-v3.md` it belongs to (it is 78 KB: search it, don't load it) |

DESIGN-v3 is the target where it and a contract disagree. `docs/BACKLOG.md` is the open queue; `docs/history/` is only for looking up why.
`docs/AGENT-WORKFLOW.md` explains why verification works the way it does here.

## Git

The base branch is `complete-game`, on GitHub and for pull requests. Local `main` is far behind: don't branch from it or compare with it.

## Commands (repo root)

- `npm test`: vitest, covering genetics statistics, inference, sim determinism and the architecture rules. Six to seven minutes on this box.
- `npx vitest run packages/game/src/architecture.test.ts`: the architecture rules alone, in seconds.
- `npm run typecheck`: `tsc -b` across all packages.
- `npm run build`: production build into `packages/game/dist`.
- `npm run probe:changed`: builds, then runs smoke and the steps that cover your uncommitted changes. `-- origin/complete-game` compares with a branch, `-- --plan` only lists the steps.
- `npm run probe:quick`: builds, then runs smoke only.
- `npm run probe`: every step, over two hours on this box (no GPU). Run it before a merge that touches many areas, in the background.
- `npm run probe:shot -- "?seed=7&panel=vet" vet`: builds and screenshots one deep link to `probe/out/vet.png`.
- `npm run serve`: builds and serves the production game on `0.0.0.0:4173` for a human.
- `npm run dev -- --host`: Vite dev server for a human.
- `npx vite-node packages/game/scripts/<name>.ts`: oracle and balance sims, e.g. `blind.ts` (knowledge-limited farmer: seasons per act and ending rate over 30 seeds) or `oracle.ts`.
- `npx vite-node packages/genetics/scripts/palette.ts --png`: the v3 colour palette sheet, breed table and a selective-breeding sim, written to `packages/genetics/out/` (gitignored). Open `palette.png` with Read after any colour-model change.

What each probe step checks is in `packages/game/probe/README.md`; artifacts go to `packages/game/probe/out/`, which every run clears first.

The user works on a different machine. When you start a server for them, bind to all interfaces (`--host` / `0.0.0.0`). Report `http://<first IP from hostname -I>:<port>`, not `localhost`, and leave the server running in the background.

## Layers

```
genetics → inference → game/src/core → game/src/ui → game/src/app.ts
                       game/src/world3d, game/src/audio ──↗   (leaves: they import nothing from core or ui)
```

The world gets `WorldSnapshot` data only. Full map: `docs/contracts/02-paths.md`. During parallel work, edit only the folders you were given. If you need something across a boundary, change the contract and don't reach into the other folder. `src/stylelab/` holds frozen prototypes: ignore it.

`packages/game/src/architecture.test.ts` checks the import directions, the purity rules, file sizes (800 lines for a new file; the listed big ones may only shrink), probe routes and doc links. When it fails, fix the code, not the list, unless the rule itself has changed.

## Invariants

- **All randomness goes through `createRng`** from `@blue-sheep/genetics`, and the RNG state is stored in GameState. The same serialized state must produce the same `advanceSeason` result. `Math.random` is allowed only for cosmetic animation in world3d.
- **genetics and inference stay pure and UI-free**, with no DOM, no game state and no Three.js.
- **Player-facing text uses plain sentences with confidence dots.** Genotype strings (`B/b`, `D/d`) stay internal: they belong in tests, debug output and the notebook model, never in rendered UI.
- **Forecasts are knowledge-limited.** Compute them from posteriors and farm records (pedigree, phenotypes, vet tests), never from `sheep.genome`.
- **Percentages, h² and distribution curves** appear only when `state.unlocks` includes `"numbers"`. Before that, show icons, range bars and words.
- **Every player choice runs Decide → Forecast → Commit → Reveal → Learn.** Show a forecast before the commit, then show the reveal next to the forecast the player saw.
- **A valid planned mating yields at least one lamb** unless the ewe is reported ill. The play probe asserts this.

## Definition of done

Passing `npm test` and `npm run typecheck` is necessary but not sufficient. A change is done when:

1. `npm run probe:changed` exits 0.
2. You have opened the relevant PNGs in `packages/game/probe/out/` with the Read tool and confirmed they show what you intended. For animation work, check `idle.webm` too.
3. For any UI change, you report the screenshot paths you looked at and what they show.

Probes always build fresh and serve on a new port. Take screenshots through the probe (`probe:shot` for one-offs), never from a long-lived dev or preview server, because those serve stale builds.

For new behaviour, add a probe assertion derived from a game rule, e.g. "a hired ram appears in the flock for exactly one season". Pixel checks don't count. See `probe/README.md`.

## Deep links and the probe hook (details: contracts/06)

- URL params: `?look=1` (the first look, for comparing), `?seed=N` (new game with that seed), `?tutorial=1` (new game in the tutorial), `?fresh=1` (clear the save), `?nomotion=1`, `?act=N` (fast-forward to act N with a fixture flock), `?panel=<name>` (open a panel on boot).
- `window.__game = { state(), act(action), snapshot(), tutorial(), version }`. Actions look like `{type:"plan",ewe,ram}`, `{type:"sleep"}`, `{type:"open",panel}` and so on.
- `body[data-ready="1"]` is set after the first frame. `body[data-panel]` holds the open panel name, or `""` when none is open.
- When you add a panel or an action, update the contract (05 or 06), the controller and `probe/panels.mjs` (`PANELS`) together.

## Working style

- Balance tuning happens in `packages/game/scripts/` as a separate pass with oracle sims. Keep it out of feature commits.
- The human playtests for fun, feel and layout. Report what you verified, and flag anything you only inferred.
