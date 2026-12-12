// Drive the playtest browser (server.mjs) and print what a player would see, compactly:
//   node packages/game/probe/playtest/cli.mjs look
//   node packages/game/probe/playtest/cli.mjs click 4          (a numbered control from the last look)
//   node packages/game/probe/playtest/cli.mjs xy 640 400       (click a point in the screenshot, e.g. a sheep)
//   node packages/game/probe/playtest/cli.mjs key Space [ms]   (press, or hold for ms)
//   node packages/game/probe/playtest/cli.mjs drag x1 y1 x2 y2 | wheel dy [x y] | move x y | type "text" | wait ms
//   node packages/game/probe/playtest/cli.mjs boot "?seed=11&fresh=1" | stop
// Every command prints: the screenshot path (open it), the open panel, the text on screen and the numbered controls.
const PORT = Number(process.env.PLAYTEST_PORT ?? 47231);
const [cmd = "look", ...rest] = process.argv.slice(2);
const q = new URLSearchParams();
const put = (...names) => names.forEach((n, i) => rest[i] !== undefined && q.set(n, rest[i]));
switch (cmd) {
  case "click": put("i"); break;
  case "xy": case "move": put("x", "y"); break;
  case "drag": put("x1", "y1", "x2", "y2"); break;
  case "wheel": put("dy", "x", "y"); break;
  case "key": put("k", "ms"); break;
  case "type": put("t"); break;
  case "wait": put("ms"); break;
  case "boot": put("q"); break;
}
let r;
try {
  r = await (await fetch(`http://127.0.0.1:${PORT}/${cmd}?${q}`)).json();
} catch (e) {
  console.log(`No playtest server on port ${PORT}. Start it: node packages/game/probe/playtest/server.mjs (${e.message})`);
  process.exit(2);
}
if (!r.ok) { console.log(`FAILED: ${r.error}`); process.exit(1); }
if (cmd === "stop") { console.log(`stopped; screenshots and log in ${r.out}`); process.exit(0); }
console.log(`screenshot: ${r.shot}`);
console.log(`panel: ${r.panel || "(none)"}`);
if (r.errors?.length) console.log(`GAME ERRORS: ${r.errors.join(" | ")}`);
console.log(`--- text on screen ---\n${r.text}`);
console.log(`--- controls (click N) ---`);
for (const [i, c] of r.controls.entries()) console.log(`${i + 1}. ${c.text}${c.kind !== "button" ? ` [${c.kind}]` : ""}${c.disabled ? " (disabled)" : ""} @${c.x},${c.y}`);
