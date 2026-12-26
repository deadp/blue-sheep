## 0. Non-negotiable invariants (from DESIGN.md and AGENT-WORKFLOW.md)

- All randomness in game logic flows through `createRng` from
  `@blue-sheep/genetics`; `advanceSeason`-style functions are deterministic for
  a given serialized state. `Math.random` is allowed only in cosmetic world
  animation.
- `packages/genetics` and `packages/inference` stay pure and UI-free.
- **No genotype strings in player-facing UI, ever.** Plain sentences with
  confidence dots. Percentages/h²/curves only when `unlocks` includes
  `"numbers"`.
- Forecasts are knowledge-limited: computed from posteriors and farm records,
  never from the true genome.
- Every player choice follows **Decide → Forecast → Commit → Reveal → Learn**.
- Nothing is "done" until `npm run probe` has booted the built game and
  observed the outcome.
