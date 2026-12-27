## 2. Paths and ownership

```
packages/genetics/           pure: genome, meiosis, traits, pedigree, createRng, colour, breeds, wool types (§9)
packages/inference/          pure: posteriors, lamb outcomes, information gain (§9)
packages/game/src/core/      the rules: state, season turn, chapters, orders, show, crafting, birds. No DOM, no Three.js
packages/game/src/world3d/   the Three.js valley (WorldView), fed by WorldSnapshot. No imports from core/
packages/game/src/ui/        HTML panels as pure functions of state, plus CSS; ui/felt/ is the design system
packages/game/src/audio/     sheep voices: pure voice mapping and the WebAudio synth. No imports from core/
packages/game/src/app.ts     the controller: wires core, world, ui and audio; deep links; window.__game
packages/game/src/debug.ts   fixtures behind `?act=`, `?rare=`, `?golden=`, `?bird=`
packages/game/probe/         Playwright probes; `routes.mjs` maps source files to the steps that cover them
packages/game/scripts/       oracle and balance sims
packages/game/src/stylelab/  frozen prototypes from the look-and-feel choice. Nothing imports them; don't edit or copy from them
```

Imports go one way: genetics → inference → core → ui → app; world3d and audio are leaves that only app uses.
`packages/game/src/architecture.test.ts` enforces this, the purity rules and the file-size limits.

"Stream A" to "Stream P" in other sections are the parallel work streams that built v1; read them as the folder named beside them.
When agents work in parallel, give each one a folder from this list. If one needs something across a boundary, change the contract
first and tell the other; don't reach into its folder.
