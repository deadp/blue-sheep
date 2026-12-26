## 18. The Golden Fleece's rainbow over the year (11-12-2026)

- `noteRainbow(state)` (the season turn, after lambing and at the start of each season) adds every flock sheep that stands for a
  rainbow colour to `state.rainbowYear = { year, ids }`; a new year (spring) starts it afresh. `goldenFleeceStatus` matches the
  rainbow over the flock and this year's noted sheep (`rainbow[i].gone`: no longer on the farm); `forecastGoldenFleece` counts this
  year's sheep only when the show is this year. The show panel marks a colour held earlier this year ("this year").
- Why: on held-out seeds the blind farmer held all three pieces on one show day only about a third of the time; colours held by a
  single sheep came and went between shows (BACKLOG "Retune on held-out seeds").
