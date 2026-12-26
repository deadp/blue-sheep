// Look 2's buildings (the default look; `?look=1` draws the first ones): corrugated-iron roofs, weatherboard walls, framed windows and deeper colours, on
// look 1's footprints, so hotspots, the walk grid and everything standing round them still fit. The camera never turns,
// so only the sides it sees (+x, +z and up) are dressed.
import * as THREE from "three";
import { GeoBatch, mat, type V3 } from "./builder.js";

const V = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
const COL = { cream: "#f6ecd8", boards: "#f4ead6", iron: "#aab6bd", red: "#a65f54", redWall: "#b97464", teal: "#5fa99e", white: "#f7f4ee", glass: "#ffffff", dark: "#5b4a40", timber: "#b08a66", oldTimber: "#a37a57", stone: "#a99f92" };

/** A steady −1…1 per board or sheet, so none match exactly and nothing shimmers between builds. */
const vary = (i: number): number => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

/** Collects flat faces with a colour each. */
class Faces {
  private pos: number[] = [];
  private col: number[] = [];
  private c = new THREE.Color();
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, colour: THREE.ColorRepresentation, k = 1): void {
    this.c.set(colour).multiplyScalar(k);
    for (const p of [a, b, c, a, c, d]) { this.pos.push(p.x, p.y, p.z); this.col.push(this.c.r, this.c.g, this.c.b); }
  }
  into(b: GeoBatch, m: THREE.Matrix4 | null = null): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    b.addColored(g, m);
  }
}

/** One roof face: the eave from `a` to `b` (left to right, seen from outside), `up` from eave to ridge, and how far each end leans in (hips). */
interface Face { a: V3; b: V3; up: V3; inL?: number; inR?: number }
const reach = (f: Face, s: number, len: number): number => Math.max(0, Math.min(1, f.inL ? s / f.inL : 1, f.inR ? (len - s) / f.inR : 1));

/** Corrugated iron: ribs from eave to ridge, laid in sheets of slightly different age. */
function iron(b: GeoBatch, colour: string, f: Face, pitch = 0.26): void {
  const a = V(f.a), e = V(f.b).sub(a), len = e.length(), up = V(f.up), out = new Faces();
  e.normalize();
  const n = e.clone().cross(up).normalize(), ribs = Math.max(2, Math.round(len / pitch)), w = len / ribs;
  const at = (s: number, t: number, h: number) => a.clone().addScaledVector(e, s).addScaledVector(up, t).addScaledVector(n, h);
  for (let i = 0; i < ribs; i++) {
    const sheet = 1 + vary(Math.floor(i / 4) + len * 3) * 0.045;
    // pan, rise, crest, fall
    for (const [x0, x1, h0, h1, k] of [[0, 0.42, 0, 0, 0.93], [0.42, 0.56, 0, 0.036, 0.99], [0.56, 0.86, 0.036, 0.036, 1.03], [0.86, 1, 0.036, 0, 0.94]] as const) {
      const s0 = (i + x0) * w, s1 = (i + x1) * w, t0 = reach(f, s0, len), t1 = reach(f, s1, len);
      // the sheet's edge along the eave
      out.quad(at(s0, 0, -0.07), at(s1, 0, -0.07), at(s1, 0, h1), at(s0, 0, h0), colour, 0.75);
      // two rows of sheets, the upper lapping the lower (it starts a little below the join, so no gap shows)
      const m0 = Math.min(0.48, t0), m1 = Math.min(0.48, t1);
      out.quad(at(s0, 0, h0), at(s1, 0, h1), at(s1, m1, h1), at(s0, m0, h0), colour, k * sheet * 0.97);
      if (t0 > 0.48 || t1 > 0.48) out.quad(at(s0, m0 - 0.015, h0 + 0.012), at(s1, m1 - 0.015, h1 + 0.012), at(s1, t1, h1 + 0.012), at(s0, t0, h0 + 0.012), colour, k * sheet * 1.02);
    }
  }
  out.into(b);
}

/** Snow lying on a roof face: a thick soft-edged blanket that has slipped a little from the eave. */
function snowOn(b: GeoBatch, f: Face): void {
  const a = V(f.a), e = V(f.b).sub(a), len = e.length(), up = V(f.up), out = new Faces();
  e.normalize();
  const n = e.clone().cross(up).normalize(), N = Math.max(4, Math.round(len / 0.45));
  const at = (s: number, t: number, h: number) => a.clone().addScaledVector(e, s).addScaledVector(up, t).addScaledVector(n, h);
  const low = (s: number) => 0.05 + 0.05 * Math.sin(s * 1.9 + len) + 0.035 * Math.sin(s * 4.3);
  for (let i = 0; i < N; i++) {
    const s0 = (i / N) * len, s1 = ((i + 1) / N) * len, t0 = reach(f, s0, len), t1 = reach(f, s1, len), l0 = Math.min(low(s0), t0), l1 = Math.min(low(s1), t1);
    const r0 = Math.min(t0, l0 + 0.07), r1 = Math.min(t1, l1 + 0.07);
    out.quad(at(s0, l0, 0.05), at(s1, l1, 0.05), at(s1, r1, 0.17), at(s0, r0, 0.17), "#eef3f8");
    out.quad(at(s0, r0, 0.17), at(s1, r1, 0.17), at(s1, t1, 0.15), at(s0, t0, 0.15), "#ffffff");
  }
  out.into(b);
}

/** Weatherboards on a wall facing +z in the local frame of `m` (its bottom left corner at the origin): each board laps the one below. */
function boards(b: GeoBatch, colour: string, w: number, h: number, m: THREE.Matrix4, board = 0.24): void {
  const n = Math.max(1, Math.round(h / board)), k = h / n, out = new Faces(), p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (let i = 0; i < n; i++) {
    const y = i * k, tone = 1 + vary(i + w * 7) * 0.025;
    out.quad(p(0, y, 0.05), p(w, y, 0.05), p(w, y + k, 0.012), p(0, y + k, 0.012), colour, tone);
    // the shadow line under each lap
    out.quad(p(0, y - 0.028, 0.016), p(w, y - 0.028, 0.016), p(w, y, 0.052), p(0, y, 0.052), colour, 0.66);
  }
  out.into(b, m);
}
/** Upright boards (sheds and barns): the same laps, turned on their side. */
function upright(b: GeoBatch, colour: string, w: number, h: number, m: THREE.Matrix4, board = 0.42): void {
  boards(b, colour, h, w, m.clone().multiply(mat([w, 0, 0], [0, 0, Math.PI / 2])), board);
}
/** The wall frames: facing the camera's left (+z) and right (+x). */
const front = (x: number, y: number, z: number) => mat([x, y, z]);
const side = (x: number, y: number, z: number) => mat([x, y, z], [0, Math.PI / 2, 0]);

/** A sash window on the wall of `m`, centred at (x, y): frame, sill, glazing bars and curtains; the pane goes to `win`, which lights up at night. */
function sash(b: GeoBatch, win: GeoBatch, m: THREE.Matrix4, x: number, y: number, w: number, h: number, trim = COL.white): void {
  const g = new GeoBatch(), t = 0.1;
  for (const s of [-1, 1]) g.box(trim, [t, h + t, 0.13], [x + s * (w / 2), y, 0.09]);
  g.box(trim, [w + t * 2.4, t * 1.2, 0.17], [x, y + h / 2 + t * 0.4, 0.1]);
  g.box(trim, [w + t * 3, t * 0.9, 0.24], [x, y - h / 2 - t * 0.3, 0.13]);
  g.box(trim, [w, 0.06, 0.08], [x, y, 0.09]);
  g.box(trim, [0.045, h, 0.07], [x, y, 0.08]);
  for (const s of [-1, 1]) g.box("#efdcc0", [w * 0.17, h * 0.92, 0.02], [x + s * w * 0.37, y, 0.065]);
  b.addColored(g.build()!, m);
  const p = new GeoBatch().box(COL.glass, [w, h, 0.03], [x, y, 0.045]);
  win.addColored(p.build()!, m);
}

/** A boarded door with its frame and a knob, on the wall of `m`; (x, y) is the middle of its foot. */
function door(b: GeoBatch, m: THREE.Matrix4, x: number, y: number, w: number, h: number, colour: string, trim = COL.white): void {
  const g = new GeoBatch(), n = Math.max(3, Math.round(w / 0.22));
  for (let i = 0; i < n; i++) g.box(new THREE.Color(colour).multiplyScalar(i % 2 ? 0.93 : 1.03), [(w / n) * 0.94, h, 0.05], [x - w / 2 + ((i + 0.5) * w) / n, y + h / 2, 0.06]);
  for (const s of [-1, 1]) g.box(trim, [0.1, h + 0.1, 0.12], [x + s * (w / 2 + 0.04), y + h / 2, 0.08]);
  g.box(trim, [w + 0.3, 0.12, 0.15], [x, y + h + 0.05, 0.09]);
  g.ico("#e0b449", 0.05, 1, [x + w * 0.34, y + h * 0.48, 0.12]);
  b.addColored(g.build()!, m);
}

/** A gable roof with its ridge along x, centred on `c` at eave height: iron, ridge cap, barge boards and boarded gable ends. */
function gableRoof(b: GeoBatch, snow: GeoBatch, colour: string, wall: string, len: number, span: number, h: number, m: THREE.Matrix4, trim = COL.cream, inset = 0.4): void {
  const g = new GeoBatch(), s = new GeoBatch(), L = len / 2, S = span / 2, slope = Math.hypot(S, h), tilt = Math.atan2(h, S);
  const faces: Face[] = [{ a: [-L, 0, S], b: [L, 0, S], up: [0, h, -S] }, { a: [L, 0, -S], b: [-L, 0, -S], up: [0, h, S] }];
  for (const f of faces) { iron(g, colour, f); snowOn(s, f); }
  // the boarded ends, stepping in as they rise
  const ends = new Faces(), rows = Math.max(3, Math.round(h / 0.24));
  for (const x of [L - inset, -L + inset]) for (let i = 0; i < rows; i++) {
    const y0 = (i / rows) * h, y1 = ((i + 1) / rows) * h, z0 = S * (1 - i / rows), z1 = S * (1 - (i + 1) / rows), o = Math.sign(x);
    const p = (y: number, z: number, d: number) => new THREE.Vector3(x + o * d, y - 0.03, z * o);
    ends.quad(p(y0, z0, 0.05), p(y0, -z0, 0.05), p(y1, -z1, 0.012), p(y1, z1, 0.012), wall, 1 + vary(i) * 0.025);
    ends.quad(p(y0 - 0.028, z0, 0.012), p(y0 - 0.028, -z0, 0.012), p(y0, -z0, 0.05), p(y0, z0, 0.05), wall, 0.66);
  }
  ends.into(g);
  for (const x of [L, -L]) for (const k of [-1, 1]) g.box(trim, [0.09, 0.22, slope + 0.06], [x, h / 2 - 0.05, (k * S) / 2], [k * tilt, 0, 0]);
  g.cyl(new THREE.Color(colour).multiplyScalar(1.05), 0.13, 0.13, len + 0.08, 10, [0, h + 0.02, 0], [0, 0, Math.PI / 2]);
  b.addColored(g.build()!, m);
  snow.addColored(s.build()!, m);
}

/** A lean-to or verandah roof, falling towards +z from `y1` at `z1` to `y0` at `z0`, between x0 and x1. */
function skillion(b: GeoBatch, snow: GeoBatch, colour: string, x0: number, x1: number, y0: number, z0: number, y1: number, z1: number, trim = COL.cream): void {
  const f: Face = { a: [x0, y0, z0], b: [x1, y0, z0], up: [0, y1 - y0, z1 - z0] };
  iron(b, colour, f);
  snowOn(snow, f);
  b.box(trim, [x1 - x0, 0.16, 0.07], [(x0 + x1) / 2, y0 - 0.1, z0 - 0.03]);
  const tilt = Math.atan2(y1 - y0, z0 - z1), l = Math.hypot(y1 - y0, z1 - z0);
  for (const x of [x0, x1]) b.box(trim, [0.07, 0.16, l], [x, (y0 + y1) / 2 - 0.08, (z0 + z1) / 2], [tilt, 0, 0]);
}

/** A brick chimney with its pots. */
function chimney(b: GeoBatch, x: number, y: number, z: number, h: number): void {
  const rows = Math.round(h / 0.16);
  for (let i = 0; i < rows; i++) b.box(new THREE.Color("#b5604c").multiplyScalar(1 + vary(i) * 0.08), [i > rows - 3 ? 0.62 : 0.5, 0.145, i > rows - 3 ? 0.62 : 0.5], [x, y + (i + 0.5) * 0.16, z]);
  for (const dx of [-0.13, 0.13]) b.cyl("#d08a68", 0.08, 0.1, 0.26, 8, [x + dx, y + rows * 0.16 + 0.13, z]);
}

/** The homestead (look 1's local frame): a villa with a hipped iron roof, a front gable and a posted verandah. */
export function homestead(b: GeoBatch, win: GeoBatch, snow: GeoBatch): void {
  b.box(COL.boards, [4.94, 2.2, 3.54], [0, 1.3, 0]);
  b.box(COL.stone, [5.1, 0.3, 3.7], [0, 0.15, 0]);
  boards(b, COL.boards, 5, 2.1, front(-2.5, 0.3, 1.77));
  boards(b, COL.boards, 3.6, 2.1, side(2.47, 0.3, 1.8));
  for (const [x, z] of [[2.5, 1.8], [-2.5, 1.8], [2.5, -1.8]] as const) b.box(COL.white, [0.14, 2.15, 0.14], [x, 1.37, z]);
  // the hipped roof
  const X = 2.9, Z = 2.2, Y = 2.35, H = 1.65;
  const faces: Face[] = [
    { a: [-X, Y, Z], b: [X, Y, Z], up: [0, H, -Z], inL: 1.9, inR: 1.9 }, { a: [X, Y, -Z], b: [-X, Y, -Z], up: [0, H, Z], inL: 1.9, inR: 1.9 },
    { a: [X, Y, Z], b: [X, Y, -Z], up: [-1.9, H, 0], inL: Z, inR: Z }, { a: [-X, Y, -Z], b: [-X, Y, Z], up: [1.9, H, 0], inL: Z, inR: Z },
  ];
  for (const f of faces) { iron(b, COL.iron, f, 0.24); snowOn(snow, f); }
  const cap = new THREE.Color(COL.iron).multiplyScalar(1.1), hip = (p: V3, q: V3): void => {
    const d = V(q).sub(V(p)), l = d.length();
    b.add(new THREE.CylinderGeometry(0.1, 0.1, l, 8), cap, new THREE.Matrix4().compose(V(p).add(V(q)).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
  };
  hip([-1, Y + H + 0.03, 0], [1, Y + H + 0.03, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) hip([sx * X, Y + 0.03, sz * Z], [sx, Y + H + 0.03, 0]);
  b.box(COL.white, [X * 2, 0.14, 0.08], [0, Y - 0.1, Z - 0.05]); b.box(COL.white, [0.08, 0.14, Z * 2], [X - 0.05, Y - 0.1, 0]);
  // the front room and its gable
  b.box(COL.boards, [2.14, 2.0, 1.6], [1.4, 1.25, 2.27]);
  boards(b, COL.boards, 2.2, 1.95, front(0.3, 0.3, 3.07));
  boards(b, COL.boards, 1.3, 1.95, side(2.47, 0.3, 3.1));
  for (const x of [0.3, 2.5]) b.box(COL.white, [0.14, 1.98, 0.14], [x, 1.28, 3.1]);
  gableRoof(b, snow, COL.iron, COL.boards, 3.4, 2.75, 1.2, mat([1.4, 2.2, 1.75], [0, -Math.PI / 2, 0]), COL.white, 0.32);
  b.box(COL.white, [0.08, 0.5, 0.08], [1.4, 3.5, 3.42]);
  // the verandah: deck, turned posts, a rail and brackets
  skillion(b, snow, COL.iron, -2.7, 0.35, 2.02, 3.1, 2.42, 1.75, COL.white);
  for (let i = 0; i < 6; i++) b.box(new THREE.Color(COL.timber).multiplyScalar(1 + vary(i) * 0.06), [2.9, 0.1, 0.21], [-1.15, 0.33, 1.9 + i * 0.22]);
  b.box(COL.stone, [2.8, 0.26, 1.1], [-1.15, 0.14, 2.4]);
  for (const x of [-2.5, -1.35, 0.1]) {
    b.cyl(COL.white, 0.055, 0.07, 1.75, 8, [x, 1.2, 2.98]);
    for (const k of [-1, 1]) if (x + k * 0.3 > -2.6 && x + k * 0.3 < 0.3) b.box(COL.white, [0.34, 0.05, 0.05], [x + k * 0.14, 1.87, 2.98], [0, 0, k * 0.75]);
  }
  b.box(COL.white, [1.15, 0.06, 0.06], [-1.93, 0.95, 2.98]);
  for (let i = 0; i < 6; i++) b.box(COL.white, [0.04, 0.55, 0.04], [-2.4 + i * 0.18, 0.67, 2.98]);
  b.box(COL.stone, [0.9, 0.16, 0.4], [-0.6, 0.12, 3.25]);
  door(b, front(0, 0.38, 1.79), -0.55, 0, 0.62, 1.5, COL.red);
  sash(b, win, front(0, 0, 1.79), -1.75, 1.35, 0.72, 0.95);
  sash(b, win, front(0, 0, 3.09), 1.4, 1.35, 0.95, 1.0);
  sash(b, win, side(2.49, 0, 0), 0.55, 1.4, 0.7, 0.95);
  chimney(b, -1.6, 2.9, -0.6, 1.6);
  // the rainwater tank
  b.cyl(COL.iron, 0.8, 0.8, 1.7, 20, [3.65, 0.95, -0.8]);
  for (let i = 0; i < 6; i++) b.cyl(i % 2 ? "#b9c4ca" : "#9eabb3", 0.835, 0.835, 0.11, 20, [3.65, 0.28 + i * 0.27, -0.8]);
  b.cone("#b9c4ca", 0.88, 0.32, 20, [3.65, 1.96, -0.8]);
}

/** The woolshed's shell (look 1's local frame, W × D): red boards on piles, a red iron roof, a lean-to, a sliding door and a loft window. */
export function woolshed(b: GeoBatch, win: GeoBatch, snow: GeoBatch, W: number, D: number): void {
  const wall = COL.redWall, z = D / 2, x = W / 2;
  b.box(wall, [W - 0.06, 4.2, D - 0.06], [0, 2.9, 0]);
  b.box(COL.dark, [W - 0.5, 0.75, D - 0.9], [0, 0.45, 0]);
  boards(b, wall, W, 4.2, front(-x, 0.8, z - 0.03), 0.3);
  boards(b, wall, D, 4.2, side(x - 0.03, 0.8, z), 0.3);
  for (const [px, pz] of [[-x, z], [x, z], [x, -z]] as const) b.box(COL.cream, [0.2, 4.25, 0.2], [px, 2.9, pz]);
  b.box(COL.cream, [W + 0.1, 0.16, 0.12], [0, 0.82, z + 0.02]); b.box(COL.cream, [0.12, 0.16, D + 0.1], [x + 0.02, 0.82, 0]);
  gableRoof(b, snow, COL.red, wall, W + 0.9, D + 1.3, 2.6, mat([0, 5.0, 0]), COL.cream, 0.42);
  // two ridge vents
  for (const vx of [-W * 0.22, W * 0.22]) { b.cyl("#c4ccd0", 0.24, 0.24, 0.5, 10, [vx, 7.75, 0]); b.cone("#d3dade", 0.38, 0.28, 10, [vx, 8.12, 0]); }
  // the lean-to
  const lx = -x - 2.1;
  b.box(wall, [4.2, 3.0, 4.14], [lx, 2.3, -0.6]);
  boards(b, wall, 4.2, 3.0, front(lx - 2.1, 0.8, 1.47), 0.3);
  b.box(COL.cream, [0.18, 3.05, 0.18], [lx - 2.1, 2.3, 1.5]);
  const f: Face = { a: [lx - 2.45, 3.92, -3.0], b: [lx - 2.45, 3.92, 1.85], up: [4.62, 0.86, 0] };
  iron(b, COL.red, f); snowOn(snow, f);
  b.box(COL.cream, [4.7, 0.18, 0.08], [lx - 0.14, 4.27, 1.86], [0, 0, Math.atan2(0.86, 4.62)]);
  sash(b, win, front(lx, 0, 1.5), -0.1, 2.5, 1.0, 1.0, COL.cream);
  // the wool door on its rail, half open on the dark inside
  const dx = W * 0.3;
  b.box("#4a342c", [2.5, 2.75, 0.05], [dx, 2.2, z + 0.03]);
  for (let i = 0; i < 6; i++) b.box(new THREE.Color(COL.cream).multiplyScalar(1 + vary(i) * 0.03), [0.29, 2.75, 0.07], [dx - 0.35 + i * 0.3, 2.2, z + 0.1]);
  b.box("#d9c6a4", [2.35, 0.17, 0.06], [dx + 0.4, 2.2, z + 0.16], [0, 0, 0.93]);
  for (const y of [0.98, 3.42]) b.box("#d9c6a4", [1.8, 0.17, 0.07], [dx + 0.4, y, z + 0.16]);
  b.box("#6d6f70", [4.0, 0.1, 0.12], [dx + 0.55, 3.68, z + 0.12]);
  // the loft window in the east gable, and one below it
  sash(b, win, side(x, 0, 0), 0, 3.0, 1.1, 1.2, COL.cream);
  sash(b, win, side(x + 0.03, 0, 0), 0, 5.95, 0.8, 0.8, COL.cream);
  // the verandah roof over the stations
  const v0 = -W * 0.13 - W * 0.36, v1 = -W * 0.13 + W * 0.36;
  skillion(b, snow, COL.red, v0, v1, 3.98, z + 1.62, 4.6, z);
  for (let i = 0; i <= 3; i++) b.box(COL.cream, [0.13, 3.4, 0.13], [v0 + 0.1 + (i * (v1 - v0 - 0.2)) / 3, 2.25, z + 1.5]);
  // the deck's planks
  for (let i = 0; i < 11; i++) b.box(new THREE.Color(COL.timber).multiplyScalar(1 + vary(i) * 0.07), [W * 0.74, 0.16, 0.38], [-W * 0.13, 0.55, z + 0.1 + i * 0.4]);
}

/** The barn's back and side walls and its roof (the open side faces the camera). */
export function barn(b: GeoBatch, snow: GeoBatch): void {
  b.box(COL.oldTimber, [11.2, 2.9, 0.24], [-17.5, 1.45, -5.22]);
  upright(b, COL.timber, 11.2, 2.9, front(-23.1, 0, -5.1), 0.4);
  b.box(COL.oldTimber, [0.24, 2.9, 2.8], [-23.03, 1.45, -3.85]);
  upright(b, COL.oldTimber, 2.8, 2.9, side(-22.91, 0, -2.45), 0.4);
  for (const x of [-22.8, -17.5, -12.2]) { b.box("#8a6248", [0.24, 2.5, 0.24], [x, 1.25, -2.6]); if (x > -22) b.box("#8a6248", [0.9, 0.12, 0.12], [x - 0.35, 2.1, -2.6], [0, 0, -0.8]); if (x < -13) b.box("#8a6248", [0.9, 0.12, 0.12], [x + 0.35, 2.1, -2.6], [0, 0, 0.8]); }
  b.box("#8a6248", [11.2, 0.18, 0.18], [-17.5, 2.45, -2.6]);
  skillion(b, snow, COL.red, -23.45, -11.55, 2.5, -2.2, 3.22, -5.65);
  // loose straw over the floor, thinning past its edges
  const straw = new Faces();
  for (let i = 0; i < 620; i++) {
    const x = -17.5 + vary(i * 3) * 5.55, z = -1.55 + vary(i * 3 + 1) * 3.75, t = vary(i * 3 + 2) * Math.PI, l = 0.16 + 0.09 * vary(i + 0.5), y = 0.06 + (i % 5) * 0.003;
    const ax = Math.cos(t) * l, az = Math.sin(t) * l, nx = -Math.sin(t) * 0.022, nz = Math.cos(t) * 0.022, p = (sx: number, sz: number) => new THREE.Vector3(x + ax * sx + nx * sz, y, z + az * sx + nz * sz);
    straw.quad(p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), i % 3 ? "#d9bd74" : i % 2 ? "#f4e6b4" : "#b9975a");
  }
  straw.into(b);
}

/** The vet's hut: white boards under a teal iron roof. */
export function vetHut(b: GeoBatch, win: GeoBatch, snow: GeoBatch): void {
  b.box(COL.white, [3.34, 2.3, 2.94], [0, 1.15, 0]);
  boards(b, COL.white, 3.4, 2.25, front(-1.7, 0.08, 1.47));
  boards(b, COL.white, 3.0, 2.25, side(1.67, 0.08, 1.5));
  for (const [x, z] of [[1.7, 1.5], [-1.7, 1.5], [1.7, -1.5]] as const) b.box("#e3ebe6", [0.14, 2.3, 0.14], [x, 1.15, z]);
  b.box(COL.stone, [3.5, 0.16, 3.1], [0, 0.06, 0]);
  gableRoof(b, snow, COL.teal, COL.white, 3.95, 3.65, 1.3, mat([0, 2.3, 0]), COL.white, 0.3);
  door(b, front(0, 0.1, 1.5), 0.75, 0, 0.8, 1.6, "#5f93b8");
  b.box(COL.stone, [1.2, 0.12, 0.45], [0.75, 0.06, 1.8]);
  // the sign
  b.box("#e3ebe6", [1.16, 1.16, 0.08], [-0.7, 1.35, 1.58]); b.box(COL.white, [1.04, 1.04, 0.1], [-0.7, 1.35, 1.6]);
  b.box("#d94a43", [0.76, 0.24, 0.06], [-0.7, 1.35, 1.67]); b.box("#d94a43", [0.24, 0.76, 0.06], [-0.7, 1.35, 1.67]);
  sash(b, win, side(1.69, 0, 0), 0, 1.35, 0.9, 0.85);
}
