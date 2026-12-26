## 4. World API (Stream B) — `packages/game/src/world3d/index.ts`

Zero imports from `core/`. Pure presentation driven by snapshots. (world3d may import the pure icon strings in
`ui/felt/icons.ts` for its own felt chrome; nothing else from `ui/`.)

Where things live in `world3d/`:

| File | What it holds |
|---|---|
| `index.ts` | `WorldView`: the scene, the frame loop, camera, clicks, sheep and pets as entities, `debug*` |
| `types.ts` | the public types below |
| `valley.ts`, `grid.ts`, `placement.ts` | layout as data; the walk grid and paths; where sheep stand and keep apart |
| `farm.ts`, `buildings.ts`, `dress.ts`, `builder.ts` | the farm's meshes: terrain and land; look 2's buildings; plants and props; mesh merging |
| `look.ts`, `palette.ts`, `sky.ts` | look 2's light, seasons, water and leaves; colours; the sky, falling snow and leaves |
| `land.ts`, `ground.ts`, `fx.ts`, `markers.ts` | opening a piece of land; contact shadows and the tap ring; puffs, hearts, sparkles; markers over sheep |
| `sheepMesh.ts`, `parts.ts`, `fleece.ts`, `portrait.ts`, `stills.ts` | the sheep; the flock's instanced legs, ears and eyes; the fleece shader; the live portrait; still portraits for panels |
| `farmer.ts`, `dog.ts`, `cat.ts`, `bird.ts`, `behave.ts`, `hold.ts`, `ambient.ts` | the farmer, pets and birds; what sheep do; press and hold; ambient life |
| `chrome.ts` | the felt signposts, tags and minimap over the world |
| `breakdown.ts`, `dev.ts` | draw-call counts for probes; the standalone `world-dev.html` page |

```ts
export type Zone = "paddock" | "paddock2" | "meadow" | "hill" | "high" | "barn" | "market" | "visitor";
  // paddock = home paddock, paddock2 = creek flats, meadow = the far bank over the bridge, hill = the terraces, high = the high country
export type Hotspot = "house" | "shed" | "market" | "vet" | "fairground" | "mailbox";
  // homestead (sleep, board), woolshed (notice board), trader's stall, vet's hut, showground, mailbox
export type AreaId = "home" | "flats" | "rushy" | "farbank" | "terraces" | "high";
export type MoveMode = "walk" | "pan";
export interface LandInfo {
  id: AreaId;
  state: "open" | "locked" | "later";  // later = a "Coming later" felt tag
  price?: number;                      // locked land's felt price tag
  can?: boolean;                       // the tag shows "Open this land" (the improvement is on offer)
  note?: string;                       // a short line on the tag when it can't be opened yet
}
export interface WorldSheep {
  id: string; name: string; sex: "ewe" | "ram"; adult: boolean;
  wool: string;     // wool hex from the colour model (core/colour.ts), e.g. "#FAFAF7" snow-white
  family: string;   // colour family: white oatmeal taupe charcoal brown red orange yellow green blue purple
  pattern: "solid" | "spotted"; horns: "polled" | "horned";
  size: number; fleeceWeight: number; fineness: number; crimp: number;
  breed?: string;       // dominant look: farm merino corriedale perendale romney drysdale icelandic (default farm)
  breedMix?: { breed: string; share: number }[]; // crossbreds only: top three breeds, shares sum to 1, biggest first
  zone: Zone;
  marker?: "planned" | "new" | "ill" | "rosette" | "selected" | null;
  personality?: "shy" | "calm" | "curious" | "bold";
  dam?: string | null;
  fondness?: number;    // 0–100 (default 30): 60+ follow the walking farmer in their paddock; <20 step away
}
export interface WorldSnapshot {
  season: 0 | 1 | 2 | 3;      // spring..winter: tint, blossom (kōwhai spring, pōhutukawa summer), leaves, snow
  year: number;
  sheep: WorldSheep[];
  selected: string | null;
  paddock2: boolean;          // (legacy) creek flats open; used only when `land` is absent
  visitorPresent: boolean;    // visiting ram's pen (the woolshed yards) flag
  fairToday: boolean;         // bunting on the showground
  upgrades?: string[];        // "terrier" | "collie" | "maremma" (old "dog" = collie), "cat", "barn", "shearing", "meadow", "hill", "high"
  pets?: { id: PetKind; name: string; fondness?: number }[];
  land?: LandInfo[];          // the land; a change locked → open after the first snapshot plays the reveal
                              // (Phase 8: the open ids are the world's zones; flats = paddock, far bank = meadow, terraces = hill)
  bushLevel?: 0 | 1 | 2;      // the native bush edge: 0 bare, 1 bush edge I (from chapter index 2), 2 bush edge II (from 3);
                              // by chapter until Phase 9's plantings drive it
}
export interface WorldHandlers {
  onSheep(id: string): void;
  onHotspot(h: Hotspot): void;
  onHover?(target): void;
  onPortraitClick?(id: string): void;
  onPet?(id: PetKind): void;
  onBrush?(id: string, phase: "stroke" | "done"): void; // the live portrait's hold, or F held beside a sheep
  onArea?(id: AreaId): void;          // a price tag's "Open this land"
  onMoveMode?(mode: MoveMode): void;  // the felt walk/pan switch or Tab; the controller persists it
  onAutoLite?(info: { median: number; samples: number }): void; // auto detail went lite (at most once per view)
}
export type Detail = "auto" | "full" | "lite";
export interface WorldOptions { seed?: number; reducedMotion?: boolean; move?: MoveMode; lite?: boolean; detail?: Detail; look?: LookLight }
export type LookLight = "morning" | "afternoon"; // set = look 2, the default (world3d/look.ts); absent = the first look (`?look=1`)
export class WorldView {
  constructor(container: HTMLElement, handlers: WorldHandlers, opts?: WorldOptions);
  setSnapshot(s: WorldSnapshot): void;
  setMoveMode(m: MoveMode): void;      // walk (the farmer) or pan (drag, signposts, minimap)
  setKeys(on: boolean): void;          // WASD / E / F / Tab on (the controller turns them off while a panel is open)
  setDetail(d: Detail): void;          // at run time: lite = no shadows, pixel ratio 1, fewer tufts, no ambient life
  portrait(sheep: WorldSheep, px?: number): string;
  celebrate(id: string): void;
  focus(id: string | Hotspot): void;   // glide the camera there (in walk mode it returns to the farmer when he moves)
  screenPoint(id: string | Hotspot): { x: number; y: number; inView: boolean } | null;
  attend(id: string | null, opts?: { offsetPx?: number; say?: string }): void;
  mountPortrait(el: HTMLElement, sheep: WorldSheep): () => void;
  love(id: string, n?: number): void;
  portraitCheer(): void;
  say(id: PetKind, text: string): void;
  petPortrait(id: PetKind, px?: number): string;
  sleepTransition(): Promise<void>;
  dawn(): Promise<void>;
  resize(): void;
  dispose(): void;
}
```

**The valley (DESIGN-v3 §9, §15 items 20–24; `world3d/valley.ts` layout, `farm.ts` meshes).** Farm coordinates
(u, v) with world x = u, z = −v; the farm floor is flat at y = 0. Along the valley from west to east: the
homestead (hotspot `house`), the barn lean-to (zone `barn`, the cat's roof), the home paddock (zone `paddock`,
gate on the east side), the trader's stall with the pen of sheep for sale (`market`), the mailbox by the road,
the woolshed with its verandah of three empty station benches and a notice board (`shed`; birds come in a later
phase), its yards (zone `visitor`, flag when a ram visits), the vet's hut and ute by the road (`vet`), the
showground south of the road (`fairground`), the creek flats (zone `paddock2`), the rushy corner and the native
bush edge (never cleared). Over the creek: the far bank (zone `meadow`, reached by the bridge) and the terraces
above it. Locked land reads through scrub, rank grass, broken fences and a sign, with a felt price tag; never
mist. Opening land plays the reveal (~5 s): the camera frames it, scrub clears in a sweep from the gate with
dust, rank grass gives way to lawn and the ground greens, the broken fence goes and new posts stand up round
the paddock, the gate, a trough and bales arrive (the far bank's bridge is built first). `#world[data-reveal]`
is `running` then `done`. Reduced motion opens land at once.

Mapping to the game (controller): the creek flats open with `paddock2Open()` (the "Open the far paddock"
improvement, chapter index 3 or a cap of 16, as before); the far bank opens with "Rent the long meadow"; the terraces with
"Lease the terraces" and the high country with "Take up the high country" (Phase 8); the rushy corner is "Coming later". Flock caps are unchanged. Sheep fill the home paddock (10), then the flats
(8), then the far bank (all the rest, or 12 once the terraces are open), the terraces (the rest, or 8 once the high country is
open) and the high country; ill sheep and winter lambs go to the barn. The high country is a shelf (`HIGH_SHELF`) above the
terraces; pan bounds, the walk grid and the minimap reach it, and pan mode has signposts for the terraces and the high country.

**Getting about.** Walk (default): the farmer (gumboots, check shirt, hat, crook; drawn bigger than the
prototype) with a close camera (half-width 11 world units; wheel 7.5–16) that follows him with a little
look-ahead. Tap the ground to walk (A* on a 0.5-unit grid round fences, buildings, trees, the creek and locked
land; the bridge once the far bank is open); WASD / arrows walk, Shift runs. Clicking a sheep within 9 units
opens its card at once while he strolls over; further away he walks there first, then the card opens.
Clicking a building walks him to its door and opens it. Walk-up prompts: beside a sheep "E Say hello" (opens
its card: the greeting) and "F Brush · hold" (1.2 s, `onBrush` strokes then done); at a place "E" and its verb.
Fond sheep (60+, not shy) trail after the farmer inside their own paddock only (they line up at the fence,
never out through a gate); shy or skittish sheep step away from him. Pan: no farmer; drag (with a little
coast), wheel zoom 7.5–32, arrows nudge; felt signposts (Home paddock, Woolshed, Creek flats, Far bank, The
road) and a felt minimap (sheep dots in their wool colours, the view window; click to glide). Signposts and
the minimap walk the farmer there in walk mode. Tab or the felt switch (top right) toggles; the controller
keeps the choice in `localStorage["blue-sheep-move-mode"]` and in Settings ("Getting about").
Reduced motion: walking is instant (the farmer is simply there), the camera jumps, poses are static.

**Look.** Soft pastoral light from round 3 (hemisphere + a warm late-morning sun, soft shadows, neutral tone
mapping), no mist. Seasons tint the ground and foliage (golden summer, russet autumn), bring kōwhai bloom in
spring, pōhutukawa red in summer, leaves in autumn, and snow on everything facing up in winter (a shader
uniform) plus falling particles; night for the sleep transition (sky, stars, lit windows). Static scenery is cut
into tiles (24 units; 72 for the thin layers; the terrain shares one vertex set across ~65-unit tiles) so the
close camera culls most of the valley.

**Dressing (DESIGN-v3 §15 item 27; `world3d/dress.ts` builders, places in `valley.ts`).** The farm floor rolls
gently (`swell`, under ~0.6, flat under buildings, pens, yards and the showground: `FLAT_RECTS`); `groundY(u, v)`
(= `height`) is the one ground sampler, and sheep, the farmer, dogs, dust puffs, hearts, bubbles, the tap ring and
every prop stand on it (`groundAt` steps the pick ray onto it). Worn tracks (gate → woolshed verandah, gate →
mailbox → road, homestead → barn → road, woolshed → road, the drive) and hoof-churned mud at the gate, the trough
and the shade tree are baked into the terrain colours, with soft multiply-blended wheel ruts and sheep tracks on
top (hidden under snow); clover drifts and sunny/lush mottling vary the pasture. The home paddock has a big old
kōwhai shade tree, cabbage trees, rocks, the trough (with a ball-cock box), a bale with hay fed out, a latched
gate with a puddle, and thistles and long grass along the fence lines; the flock walks round them (`OBSTACLES`,
also in the walk grid). Round about: toetoe, harakeke, ponga and river stones along the creek, a pōhutukawa on
the rise, dry-stone walls by the road and clipped hedgerows across it, a rotary clothesline with the washing out,
a woodpile and the kids' tyre swing at the homestead, a little grey tractor by the barn, a red quad bike and
woolpacks at the woolshed, the letterbox with its flag up, a tidier vet's ute. Flower drifts (daisies,
buttercups, clover heads, self-heal) gather in patches in spring and summer. Soft contact shadows (a multiply
batch) sit under trees, props, walls and hedges, and an instanced blob under every sheep, dog and the farmer.
Ambient life (`world3d/ambient.ts`, cosmetic, seeded): birds flit between tree crowns near the view (tūī,
pīwakawaka, tauhou colours), butterflies over the paddocks in spring and summer, sparkle on the creek, a few
chickens pecking by the homestead, softer chimney smoke; autumn leaves and snow are the season particles.

**Detail: auto / full / lite.** `opts.detail` (default "full"; the controller passes the player's setting, default
"auto"). "auto" starts full and measures frame times for 5 s after boot (skipping the first 0.6 s) and again for
5 s after a window resize; if the median frame is over 40 ms it switches itself to lite once (`onAutoLite`).
One frame uses up at most 1 s of that window, so a long pause can't spend it and a very slow machine still gets five frames.
Lite at run time (`setDetail("lite")`, auto-lite): shadows off, pixel ratio 1, the dense third of the grass tufts
and the ambient life dropped (flowers stay). Lite built from the start (`?lite=1`, `detail: "lite"`): also no
antialias, fewer tufts and wool locks, fewer flowers, a single coarser terrain mesh and coarser tiles. Reduced
motion also turns the ambient life off.

`debugStats()` (not contract) adds `mode`, `farmer {x,z,moving,path,visible}`, `camera {x,z,halfW,gliding,held}`,
`land`, `reveal {area,t,done}`, `prompt`, `keys`, `lite`, `shadows`, `detail`, `autoLite {median,samples,done,
switched}`, `ambient {on,birds,butterflies,sparkles,chickens}` and `sheepAt` (id → x, z, zone).
`debugCamera(x, z, halfW)` (not contract) points the camera for probe sheets; `debugBreakdown()` (not contract)
lists what the camera and the shadow camera would draw, by `userData.kind` (meshes, triangles, shadow meshes).

Personality greetings (`BLEATS`, first line is the greeting): shy "…", calm "Mehh.", curious "Baa!",
bold "BAA!". In the field shy sheep keep to the fence and hop back from a fuss, bold ones roam wide and
come to the front, curious ones walk over to the sheep being visited. Everyone grazes, looks about,
nuzzles, lambs skip after their dam, and the flock lies down at night. Legs, ears and eyes are
instanced flock-wide (three draw calls). Reduced motion: static poses, instant camera, static bubble.
Farm animals (`dog.ts`, `cat.ts`): Pip the terrier (small, scruffy white with tan patches, a beard, upright
ears) darts about; Bess the collie (black and white) trots round the flock and sits to watch; Samson the
Maremma (big, cream-white, droopy ears, plumed tail) lies among the flock and patrols slowly. All three watch
the visited sheep from their own side and sleep by the gate at night. Mog the cat (orange tabby) naps and
grooms on the barn roof, jumps down via the hay bales, stalks and pounces on the barn floor, naps in the sun,
and curls up on the roof at night. Each has an invisible pick box (`userData.pet`), so it can be hovered
(label) and clicked (`onPet`). `screenPoint`/`focus` accept a PetKind. Fondness in the field: 60+ trot to the
front and come over to the visited sheep; under 20 keep to the fence and hop back when visited (or when a
neighbour is); 80+ add "♥" to their greeting.
`debugStats()` (not contract) reports draw calls, the dogs (`dog`, `dogs[]`), `cat`, live `hearts`, the visited sheep, the bubble and the portrait.

Sheep look (`sheepMesh.ts`): the natural sheep with the friendlier round-3 face (DESIGN-v3 §15 items 20–22): a
woolly barrel covered in small locks (crimp → more, smaller locks; fleece weight → a fuller barrel; size →
scale; spots colour whole locks), rump, breast and a woolly neck carrying a natural head forward; a rounder
skull, a short soft muzzle, a pale patch round each big soft eye (dark eye, warm iris, two catch-lights; one
instanced geometry in the world, a movable iris in the live portrait), ears held out to the side, slim legs
with darker hooves, a short docked tail; horns curl from the poll (bigger on rams). Wool colour is the
sheep's own hex (`WorldSheep.wool`, `palette.ts woolHex`); faces stay cream on white and oatmeal sheep;
portrait backgrounds (`PORTRAIT_BG`) and minimap dots use the family and the hex. Legs, ears and eyes stay instanced flock-wide.
