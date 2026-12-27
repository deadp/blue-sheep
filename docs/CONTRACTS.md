# Blue Sheep contracts: index

The mechanics every part of the game agrees on. One section per file: read the one or two your change touches, not all of them.
"CONTRACTS §N" anywhere in the repo means the file for section N below. `docs/DESIGN.md` and `docs/DESIGN-v3.md` hold the intent;
where DESIGN-v3 and a contract disagree about something not built yet, DESIGN-v3 is the target.

| § | File | Read it when you touch |
|---|---|---|
| §0 | [invariants](contracts/00-invariants.md) | always |
| §1 | [game-rules](contracts/01-game-rules.md) | rules of play, chapters, pacing, tutorial, prices: `core/` |
| §2 | [paths](contracts/02-paths.md) | which folder owns what |
| §3 | [core-api](contracts/03-core-api.md) | `core/index.ts`, GameState |
| §4 | [world](contracts/04-world.md) | `world3d/` |
| §5 | [ui](contracts/05-ui.md) | `ui/`, `ui/felt/`, panel names |
| §6 | [controller](contracts/06-controller.md) | `app.ts`, deep links, `window.__game`, settings |
| §7 | [probe-spec](contracts/07-probe-spec.md) | `probe/`: what each step must assert |
| §8 | [settled-details](contracts/08-settled-details.md) | fixtures and `__game` details settled while building the probes |
| §9 | [genetics](contracts/09-genetics.md) | `packages/genetics`, `packages/inference` |
| §10 | [pigment-colours](contracts/10-pigment-colours.md) | colour in the game: `core/colour.ts`, swatches, vet pigment tests |
| §11 | [breeds](contracts/11-breeds.md) | `core/breeds.ts`, wool types, market stock |
| §12 | [wool-store](contracts/12-wool-store.md) | `core/woolstore.ts`, `core/demand.ts`, shearing |
| §13 | [woolshed](contracts/13-woolshed.md) | `core/craft.ts`, `ui/woolshed.ts`, items and patterns |
| §14 | [rare-wools](contracts/14-rare-wools.md) | `core/rare.ts`, fantasy wools, `?rare=` |
| §15 | [show](contracts/15-show.md) | `core/show.ts`, item orders, Signature knit, Golden Fleece checklist |
| §16 | [golden-ending](contracts/16-golden-ending.md) | `core/golden.ts`, `core/acts.ts`, the ending |
| §17 | [birds](contracts/17-birds.md) | `core/birds.ts`, `core/birdpowers.ts`, `core/fly.ts`, `core/mice.ts` |
| §18 | [rainbow-year](contracts/18-rainbow-year.md) | `noteRainbow`, the rainbow judged over the year |

Rules for this folder:

- Change behaviour described here and you change the contract in the same commit.
- A new section takes the next number, a file `contracts/NN-name.md` starting with `## NN. Title`, and a row above. Numbers are never reused.
- `src/architecture.test.ts` (in `npm test`) checks that every file has a row and every "CONTRACTS §N" points at a section that exists.
