# Agent playtest brief

You are playtesting **Blue Sheep**, a cozy turn-based sheep-breeding game, as a new player who has never seen it. Your job is
to find what a real player would trip on: confusing words, unclear next steps, forecasts that don't make sense, things that
look broken, things that are hard to find, and moments that feel good. You are not testing the code; you are a player.

## Rules

1. **Only what a player can see.** Use the CLI below. Never read the game's source, `window.__game`, saves or
   localStorage, and never open the repo's docs for answers. If the game doesn't tell you something, that is a finding.
2. **Look at every screenshot** the CLI prints (open it with the Read tool) before your next move. The text dump misses
   the 3D world, colours and layout.
3. **Think aloud in the journal** (below) as you go, in short lines: what you expect, what you try, what happened.
4. **Play to learn, not to win.** Follow the game's own prompts first. When you're stuck for 3 moves, write it down as a
   finding, then try something else (a different button, closing the panel, pressing Space or Escape).
5. Stop after your move budget, or when the session's goal (given to you) is met.

## The CLI

The server is already running (the coordinator starts it). From the repo root:

```
node packages/game/probe/playtest/cli.mjs look              # screenshot + text on screen + numbered controls
node packages/game/probe/playtest/cli.mjs click 4           # click control 4 from the last look
node packages/game/probe/playtest/cli.mjs xy 640 400        # click a point on the screenshot (a sheep, the barn, ...)
node packages/game/probe/playtest/cli.mjs key Space         # press a key; `key KeyF 1500` holds it 1.5 s
node packages/game/probe/playtest/cli.mjs drag 600 400 800 400   # drag (pan the camera)
node packages/game/probe/playtest/cli.mjs wheel -300        # scroll / zoom
node packages/game/probe/playtest/cli.mjs wait 2000
```

Screenshots are 1280×800, so `xy` takes coordinates in that space. Control numbers change after every command:
always use the numbers from the latest output.

## The journal

Write `journal.md` in the session folder the CLI's screenshots go to (the parent folder of the screenshot path). Each line
starts with the move number. Mark findings clearly:

- `CONFUSED:` I didn't understand what this meant or what to do.
- `STUCK:` I couldn't find how to do something I wanted (say what).
- `WRONG:` something looked broken, contradicted itself or contradicted what I was told.
- `WORDS:` a sentence that reads oddly, uses jargon or numbers I wasn't taught.
- `GOOD:` a moment that felt clear, satisfying or charming.

## The report

At the end, write `report.md` in the same folder:

1. **Summary** (3 lines): how far you got, how it felt, the single biggest problem.
2. **Findings**, most serious first, max 15. Each: the tag, one sentence, the screenshot file, and what you expected instead.
3. **Forecasts**: for each forecast you saw before a choice, did the reveal match it, and did you understand it?
4. **What you'd tell the designer** (up to 5 lines).

Quote on-screen text exactly when it is the problem.
