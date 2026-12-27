// Fleece rendering (debug URL param `?fleece=e|a|b|c|d|0`). The default is "e" (soft lumpy felted shell + per-pixel curl / lock shader);
// `?fleece=0` (or `old`) is the previous lock-bubble fleece that sheepMesh.ts builds itself; a-d are the comparison experiments:
//  a  felted shell: one continuous mesh, a lumpy quilted surface (soft lumps with shaded creases), breeds and rare wools shaped in the field
//  b  staple locks: fewer, bigger tapered staples with crimp waves, shingled down the body over a dense under-coat, tips sun-bleached
//  c  needle felt: a near-smooth plush shell with a velvet sheen and a fine fibre texture in the shader (a felted toy)
//  d  bump-mapped wool: a gently lumpy shell whose curls are drawn by the shader (cellular bumps lit per pixel), so the
//     silhouette stays soft while the surface reads as dense curly fleece
//  e  (default) a's moderate lumpy outline carrying d's curl shader, plus: fine wavy narrow staple locks in the shader for the long
//     wools (Romney, the Icelandic outer coat, Drysdale hair, blended by breed), deeper Merino neck folds, a soft felted rim
// Geometry is deterministic per sheep (the caller's seeded rng). Cosmetic only; nothing here touches game rules.
import * as THREE from "three";
import { GeoBatch, type V3 } from "./builder.js";
import { mulberry32, type Rng } from "./rng.js";

export type FleeceStyle = "0" | "a" | "b" | "c" | "d" | "e";
const STYLES: readonly FleeceStyle[] = ["0", "a", "b", "c", "d", "e"];
function fromUrl(): FleeceStyle {
  try {
    const v = new URLSearchParams((globalThis as { location?: { search?: string } }).location?.search ?? "").get("fleece");
    if (v === "old") return "0";
    return v && (STYLES as readonly string[]).includes(v) ? (v as FleeceStyle) : "e";
  } catch {
    return "e";
  }
}
let STYLE: FleeceStyle = fromUrl();
export const fleeceStyle = (): FleeceStyle => STYLE;
/** For scripts (triangle counts): pick a style without a URL. Rigs already built keep their fleece. */
export function setFleeceStyle(s: FleeceStyle): void { STYLE = s; }

/**
 * Steel wool on the shell styles (a, c, d, e): `&steelv=N` picks the coil pattern the steel shader draws.
 *  1 spiral ringlets: a hairspring wound out from a dark core, seen end-on
 *  2 concentric ringlets: a raised ring with a dark core, like a small coiled washer (default; the user's pick)
 *  3 side-on helix: slanted wire bands on an elongated coil, lying along the fleece
 *  0 the old look: raised spring geometry on a plain metal shell, no steel shader
 */
function steelvFromUrl(): number {
  try {
    const v = new URLSearchParams((globalThis as { location?: { search?: string } }).location?.search ?? "").get("steelv");
    const n = v === null ? 2 : Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 3 ? n : 2;
  } catch {
    return 2;
  }
}
let STEELV = steelvFromUrl();
export const steelVariant = (): number => STEELV;
/** The steel shader draws the coils on the shell styles; style 0 and the staple style b keep their geometry springs. */
export const steelShaderOn = (style: FleeceStyle): boolean => STEELV > 0 && (style === "a" || style === "c" || style === "d" || style === "e");

/**
 * Cloud wool on the shell styles: `&cloudv=N` picks the cumulus look (default 1).
 *  1 billows: big rounded heaps on a flat base, sunlit tops over blue-grey undersides, soft puffy cell shading and a pale fuzzy rim
 *  2 as 1 plus a slow breathing billow in the vertex shader, drifting wisps, a translucent rim glow and a silver lining at night
 *  3 as 2 with a noise-eroded dissolving edge
 *  0 the old look: small lumps and curls on a white shell, no cloud shader
 * The default is 1 (the user's pick, 08-12-2026).
 */
const CLOUDV_DEFAULT = 1;
function cloudvFromUrl(): number {
  try {
    const v = new URLSearchParams((globalThis as { location?: { search?: string } }).location?.search ?? "").get("cloudv");
    const n = v === null ? CLOUDV_DEFAULT : Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 3 ? n : CLOUDV_DEFAULT;
  } catch {
    return CLOUDV_DEFAULT;
  }
}
const CLOUDV = cloudvFromUrl();
export const cloudVariant = (): number => CLOUDV;
export const cloudShaderOn = (style: FleeceStyle): boolean => CLOUDV > 0 && (style === "a" || style === "c" || style === "d" || style === "e");
/** Shared cloud uniforms: time (billow animation) and night (silver lining). Written once a frame by SheepMaterials. */
export const CLOUD_T = { value: 0 };
export const CLOUD_N = { value: 0 };

/** The breed look numbers the fleece reads (a subset of sheepMesh's BreedLook). */
/**
 * `?wool=0..3`: softer takes on style e (1 is the default; `?look=1` draws 0 unless told otherwise).
 *  0 plain   style e as first built
 *  1 velvet  the same curls drawn faintly under soft light and a wide pale rim
 *  2 fluffy  velvet's light, and small tufts all over that break the outline
 *  3 curly   fewer, bigger, deeper curls on a lumpier coat
 */
const WOOLV: number = (() => {
  try {
    const q = new URLSearchParams((globalThis as { location?: { search?: string } }).location?.search ?? "");
    const v = Number(q.get("wool") ?? (q.get("look") === "1" ? 0 : 1));
    return Math.max(0, Math.min(3, Math.floor(v) || 0));
  } catch { return 0; }
})();

export interface FleeceLook { locks: number; lockR: number; stretch: number; tail: number; wrinkle: number; hang: number; hairy: number; under: number }

export interface FleeceCtx {
  rng: Rng;
  L: number; H: number; W: number;
  /** body unit (L / 0.62) */
  u: number;
  wool: THREE.Color; under: THREE.Color; tip: THREE.Color; spotHex: string;
  /** spotted pattern test on a direction from the body centre */
  isSpot: (x: number, y: number, z: number) => boolean;
  look: FleeceLook;
  /** 0..1 from crimp */
  curl: number;
  /** the current style's lock radius and lock count (detail-scaled) */
  lockR: number; locks: number;
  lite: boolean;
  steel: boolean; cloud: boolean; glow: boolean; paua: boolean; poh: boolean; swept: boolean;
  /** pōhutukawa: 0 winter .. 1 high summer */
  bloom: number;
  pauaStreak: (x: number, y: number, z: number) => THREE.Color;
}

export interface FleeceOut {
  /** unsmoothed, unshaded body geometry (position, color, and aWool for the shader styles) */
  body: THREE.BufferGeometry;
  glow?: { a: THREE.BufferGeometry; b: THREE.BufferGeometry } | undefined;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const _up = new THREE.Vector3(0, 1, 0);
const _z = new THREE.Vector3(0, 0, 1);
const DOWN = new THREE.Vector3(0, -1, 0);
const WIND = new THREE.Vector3(-1, -0.22, 0).normalize();
const qm = (p: THREE.Vector3, q: THREE.Quaternion, s: V3 | number = 1) =>
  new THREE.Matrix4().compose(p, q, typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(s[0], s[1], s[2]));
function fib(i: number, n: number): [number, number, number] {
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const a = i * 2.399963229728653;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
}

// ------------------------------------------------------------------ shared rare-wool pieces

/** A round spring: 2.2 turns of constant radius 1 rising 1.5 along +z (one steel ringlet, scaled per coil). */
class SpringCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private turns = 2.2, private rise = 1.5) { super(); }
  override getPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    const a = t * Math.PI * 2 * this.turns;
    const r = 1 - 0.25 * t;
    return out.set(Math.cos(a) * r, Math.sin(a) * r, t * this.rise);
  }
}
export function springGeo(lite: boolean): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new SpringCurve(), lite ? 10 : 14, 0.3, lite ? 4 : 5, false);
}

/** A pāua chip: a small flat lens of nacre lying flush on the fleece (not a bead standing off it). */
export function pauaChip(bb: GeoBatch, p: THREE.Vector3, n: THREE.Vector3, size: number, col: THREE.ColorRepresentation, rng: Rng): void {
  const q = new THREE.Quaternion().setFromUnitVectors(_up, n).multiply(new THREE.Quaternion().setFromAxisAngle(_up, rng() * 6.28));
  bb.add(new THREE.IcosahedronGeometry(1, 0), col, qm(p, q, [size * 1.5, size * 0.18, size * 0.8]));
}
export const PAUA_NACRE = ["#9ef0dc", "#b9a6ff", "#8fdcff", "#c8ffb0"];
/** Glow-worm by day: a cave-water teal-green, paler on the back. */
export const GLOW_DAY = new THREE.Color("#8fd8c6");
export const GLOW_BELLY = new THREE.Color("#4f9fb0");

type Surf = (x: number, y: number, z: number) => { p: THREE.Vector3; n: THREE.Vector3 };

/** Rare-wool additions over any fleece surface, and the glow-worm night lights. */
function rareExtras(bb: GeoBatch, c: FleeceCtx, surf: Surf, opts: { springs: number; billows: boolean; wisps?: boolean }): FleeceOut["glow"] {
  const { rng, L, H, W, lockR, u, lite } = c;
  if (c.steel && opts.springs > 0) {
    const spring = springGeo(lite);
    const n = opts.springs;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = fib(i, n);
      if (y < -0.6) continue;
      const s = surf(x, y, z);
      const ax = s.n.clone().add(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.5)).add(DOWN.clone().multiplyScalar(0.25)).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(_z, ax).multiply(new THREE.Quaternion().setFromAxisAngle(_z, rng() * 6.28));
      const r = lockR * (0.7 + rng() * 0.25);
      const col = new THREE.Color(rng() < 0.3 ? "#a8b3c2" : "#6a7480").multiplyScalar((0.85 + rng() * 0.3) * (0.8 + 0.3 * smooth((y + 0.7) / 1.5)));
      bb.add(spring.clone(), col, qm(s.p.clone().addScaledVector(s.n, -r * 0.5), q, [r, r, r * 1.1]));
    }
    spring.dispose();
  }
  if (c.cloud && opts.wisps) {
    // loose wisps drifting off the cloud: a tail of shrinking puffs behind, streaks along the flanks and underside, two stray puffs above
    const w = (r: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, g: number) =>
      bb.ico(new THREE.Color(0.93 + g * 0.07, 0.96 + g * 0.04, 1).getHex(), lockR * r, 1, [x, y, z], [sx, sy, sz], [rng() * 3, rng() * 3, rng() * 3]);
    for (let i = 0; i < 4; i++) w(1.7 - i * 0.32, -L * (1.12 + i * 0.3), H * (0.22 - i * 0.2) + (rng() - 0.5) * 0.02, (rng() - 0.5) * W * 0.5, 1.5, 0.75, 1, 1 - i * 0.2);
    for (const sd of [-1, 1]) {
      w(0.8, -L * 0.7, H * 0.2, sd * W * 1.15, 1.3, 0.8, 0.9, 0.7);
    }
    w(0.62, L * 0.15, H * 1.42, W * 0.35, 1, 0.8, 1, 1);
    w(0.45, -L * 0.45, H * 1.58, -W * 0.25, 1, 0.8, 1, 1);
  } else if (c.cloud) {
    if (opts.billows) {
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        bb.ico(new THREE.Color("#ffffff").multiplyScalar(0.97 + rng() * 0.04).getHex(), lockR * (1.15 + rng() * 0.35), 1,
          [L * (-0.55 + t * 1.0 + (rng() - 0.5) * 0.15), H * (0.92 + rng() * 0.12), (rng() - 0.5) * W * 0.8], [1.2, 0.9, 1.1], [rng() * 3, rng() * 3, rng() * 3]);
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng() * 0.5, side = Math.sin(a) > 0 ? 1 : -1;
      bb.ico(new THREE.Color("#dbe6f8").lerp(new THREE.Color("#a9bbd8"), rng() * 0.6).getHex(), lockR * 0.7, 1,
        [Math.cos(a) * L * 0.9 - (rng() * 0.2) * L, -H * (0.55 + rng() * 0.2), side * W * (0.5 + rng() * 0.4)], [1.7, 0.45, 1], [0, rng() * 0.6 - 0.3, rng() * 0.4 - 0.2]);
    }
  }
  if (c.swept) {
    // streamers whipping off the rump and the back of the neck: tapered, lying back on the wind
    for (let i = 0; i < 9; i++) {
      const t = i / 8, side = (i % 2 ? 1 : -1) * (0.15 + rng() * 0.5);
      const len = (0.28 - t * 0.08) * u * (0.8 + rng() * 0.4);
      const p = new THREE.Vector3(-L * (0.95 + t * 0.3) - len * 0.4, H * (0.35 - t * 0.2 + (rng() - 0.5) * 0.35), side * W);
      const dir = WIND.clone().add(new THREE.Vector3(0, (rng() - 0.5) * 0.3, side * 0.3)).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(_up, dir);
      bb.add(new THREE.ConeGeometry(lockR * 0.45, len, 5, 1), new THREE.Color(c.wool).lerp(new THREE.Color("#ffffff"), 0.35).getHex(), qm(p, q, [1, 1, 0.45]));
    }
  }
  if (c.glow) {
    for (let i = 0; i < 22; i++) {
      const [x, y, z] = fib(i * 3 + 1, 70);
      if (y < -0.5) continue;
      const s = surf(x, y, z);
      bb.add(new THREE.OctahedronGeometry(lockR * (0.13 + rng() * 0.08), 0), i % 3 ? "#2fb59c" : "#eafff8", qm(s.p.clone().addScaledVector(s.n, lockR * 0.05), new THREE.Quaternion(), 1));
    }
  }
  if (c.paua) {
    for (let i = 0; i < 16; i++) {
      const [x, y, z] = fib(i * 4 + 1, 64);
      if (y < -0.35) continue;
      const s = surf(x, y, z);
      pauaChip(bb, s.p.clone().addScaledVector(s.n, -lockR * 0.02), s.n, lockR * (0.22 + rng() * 0.12), PAUA_NACRE[i % PAUA_NACRE.length]!, rng);
    }
  }
  if (c.poh) {
    const bloom = c.bloom;
    const tufts = Math.round((lite ? 0.7 : 1) * (4 + 20 * bloom));
    const len0 = (0.1 + 0.1 * bloom) * u;
    for (let i = 0; i < tufts; i++) {
      const [x, y, z] = fib(i * 2 + 1, tufts * 2 + 2);
      if (y < -0.35) continue;
      const s = surf(x, y, z), nv = s.n, base = s.p.clone().addScaledVector(nv, -lockR * 0.2);
      const blossom = bloom > 0.3;
      const arms = lite ? 3 : 4;
      for (let k = 0; k < arms; k++) {
        const a = (k / arms) * Math.PI * 2 + rng(), spread = 0.55 + rng() * 0.25;
        const side = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).cross(nv).normalize();
        const dirV = nv.clone().multiplyScalar(Math.cos(spread)).addScaledVector(side, Math.sin(spread)).normalize();
        const len = len0 * (0.8 + rng() * 0.5);
        const q = new THREE.Quaternion().setFromUnitVectors(_up, dirV);
        bb.add(new THREE.ConeGeometry(len * 0.1, len, 3, 1, true), new THREE.Color(blossom ? "#d4163c" : "#7a1f2c").multiplyScalar(0.85 + rng() * 0.35).getHex(), qm(base.clone().addScaledVector(dirV, len * 0.5), q));
        if (blossom) bb.add(new THREE.OctahedronGeometry(len * 0.11, 0), "#ffd36a", qm(base.clone().addScaledVector(dirV, len), new THREE.Quaternion()));
      }
    }
  }
  if (!c.glow) return undefined;
  const ga = new GeoBatch(0, rng), gb = new GeoBatch(0, rng);
  const dot = (b: GeoBatch, p: THREE.Vector3, r: number) => b.add(new THREE.OctahedronGeometry(r, 0), "#ffffff", qm(p, new THREE.Quaternion()));
  const cnt = lite ? 56 : 104;
  for (let i = 0; i < cnt; i++) {
    const [x, y, z] = fib(i, cnt);
    if (y < -0.55) continue;
    const s = surf(x, y, z);
    dot(i % 2 ? ga : gb, s.p.clone().addScaledVector(s.n, lockR * 0.12), lockR * (0.2 + rng() * 0.12));
  }
  for (let t = 0; t < 4; t++) {
    const bx = L * (-0.5 + t * 0.34), bz = (t % 2 ? 1 : -1) * W * (0.45 + rng() * 0.25), by = -H * 0.88;
    for (let k = 0; k < 4; k++) dot(k % 2 ? ga : gb, new THREE.Vector3(bx, by - k * lockR * 1.3, bz), lockR * (0.24 - k * 0.02));
  }
  return { a: ga.build()!, b: gb.build()! };
}

/**
 * Drysdale guard hair: spiky cones standing out of the fleece, and a mane along the neck. `combed` (style e) lays the hair
 * down the coat instead: on that smooth shell, cones standing out look like thorns.
 */
function hairyExtras(bb: GeoBatch, c: FleeceCtx, surf: Surf, k0: number, combed = false): void {
  const { rng, L, H, wool, u, look } = c;
  const k = Math.round(k0 * look.hairy);
  for (let i = 0; i < k; i++) {
    const [x, y, z] = fib(i * 3 + 1, k * 3);
    if (y < -0.45) continue;
    const s = surf(x, y, z);
    const dir = combed
      ? new THREE.Vector3(-0.35, -1, 0).addScaledVector(s.n, 0.35 * s.n.x + s.n.y).normalize().addScaledVector(s.n, 0.22).normalize()
      : s.n.clone().add(new THREE.Vector3(0, 0.25, 0)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(_up, dir);
    const len = (combed ? 0.2 + rng() * 0.12 : 0.13 + rng() * 0.1) * u;
    bb.add(new THREE.ConeGeometry((combed ? 0.042 : 0.03) * u, len, combed ? 5 : 4), new THREE.Color(wool).multiplyScalar(0.8 + rng() * 0.35), qm(s.p.clone().addScaledVector(dir, len * 0.3), q));
  }
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    bb.ico(new THREE.Color(wool).multiplyScalar(0.85 + rng() * 0.2).getHex(), 0.07 * u, 0, [L * (0.35 + t * 0.7), H * (1.0 + t * 0.12), 0], [0.9, 1.9, 0.9], [0, 0, combed ? 1.25 - t * 0.35 : 0.5 - t * 0.9]);
  }
}

// ------------------------------------------------------------------ the shell (styles a, c, d)

/** cheap seeded 3D value noise, -1..1 */
function makeNoise(seed: number): (x: number, y: number, z: number) => number {
  const h = (i: number, j: number, k: number) => {
    let n = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 144269) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) & 0xffff) / 0x7fff - 1;
  };
  return (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const fx = smooth(x - i), fy = smooth(y - j), fz = smooth(z - k);
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    return l(
      l(l(h(i, j, k), h(i + 1, j, k), fx), l(h(i, j + 1, k), h(i + 1, j + 1, k), fx), fy),
      l(l(h(i, j, k + 1), h(i + 1, j, k + 1), fx), l(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), fx), fy),
      fz,
    );
  };
}

interface Ell { c: V3; r: V3 }
function ellSdf(x: number, y: number, z: number, e: Ell): number {
  const qx = (x - e.c[0]) / e.r[0], qy = (y - e.c[1]) / e.r[1], qz = (z - e.c[2]) / e.r[2];
  const k0 = Math.hypot(qx, qy, qz), k1 = Math.hypot(qx / e.r[0], qy / e.r[1], qz / e.r[2]);
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(e.r[0], e.r[1], e.r[2]);
}
function smin(a: number, b: number, k: number): number {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b * (1 - h) + a * h - k * h * (1 - h);
}

interface Bump { c: THREE.Vector3; r: number; a: number; axis: THREE.Vector3 | null; s: number; spike: boolean; tint: number; tip: boolean }

export interface ShellOpts {
  /** lump height and radius (in lockR) and how many lumps (× ctx.locks) */
  amp: number; rad: number; count: number;
  /** crease darkening 0..1 */
  crease: number;
  /** low-frequency wobble (in lockR) */
  wobble: number;
  /** sphere resolution (full detail) */
  seg: [number, number];
  /** style e: scale on the hanging hem drop (default 1) and on the Merino neck folds (default 1) */
  hangK?: number; foldK?: number;
  /** cloud wool: big billows, flat base */
  cloudy?: boolean;
}

class Shell {
  readonly ells: Ell[] = [];
  readonly bumps: Bump[] = [];
  private k: number;
  private R0: number;
  private noise: (x: number, y: number, z: number) => number;
  constructor(private c: FleeceCtx, private o: ShellOpts) {
    const { L, H, W, u, look } = c;
    this.k = 0.07 * u;
    this.noise = makeNoise(Math.floor(c.rng() * 1e6));
    this.ells.push({ c: [0, 0, 0], r: [L, H, W] });
    this.ells.push({ c: [-L * 0.6, H * 0.1, 0], r: [0.3 * u, 0.3 * u * 1.02, 0.3 * u * 1.08] });
    this.ells.push({ c: [L * 0.68, H * 0.28, 0], r: [0.26 * u, 0.26 * u * 1.1, 0.26 * u * 0.95] });
    this.ells.push({ c: [L * 0.98, H * 0.72, 0], r: [0.2 * u * 1.15, 0.2 * u * 1.1, 0.2 * u * 0.82] });
    this.ells.push({ c: [-L * 1.04, H * 0.18, 0], r: [0.1 * u * look.tail * 0.9, 0.1 * u * look.tail * 1.3, 0.1 * u * look.tail * 0.9] });
    this.R0 = 1.25 * Math.max(L * 1.25, H, W) + 0.5 * u;
    this.makeBumps();
  }

  field(x: number, y: number, z: number): number {
    let d = ellSdf(x, y, z, this.ells[0]!);
    for (let i = 1; i < this.ells.length; i++) d = smin(d, ellSdf(x, y, z, this.ells[i]!), this.k);
    return d;
  }

  /** The base surface along a direction from the centre (outermost hit), and its normal. */
  base(dx: number, dy: number, dz: number): { p: THREE.Vector3; n: THREE.Vector3 } {
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    let t = this.R0;
    for (let i = 0; i < 80; i++) {
      const d = this.field(dx * t, dy * t, dz * t);
      if (d < 2e-4) break;
      t -= Math.max(d * 0.9, 1e-3);
      if (t <= 0) { t = 0; break; }
    }
    const p = new THREE.Vector3(dx * t, dy * t, dz * t);
    const e = 0.004 * this.c.u;
    const n = new THREE.Vector3(
      this.field(p.x + e, p.y, p.z) - this.field(p.x - e, p.y, p.z),
      this.field(p.x, p.y + e, p.z) - this.field(p.x, p.y - e, p.z),
      this.field(p.x, p.y, p.z + e) - this.field(p.x, p.y, p.z - e),
    ).normalize();
    return { p, n };
  }

  private makeBumps(): void {
    const { c, o } = this;
    const { look, rng, lockR, L, H, W } = c;
    if (o.cloudy) {
      // cumulus: a few big round billows heaped on the back and shoulders, a ring of mid billows round the flanks, a little fine fluff between
      const push = (b: { p: THREE.Vector3 }, r: number, a: number, tint: number) => {
        // the neck end stays low so the head still shows
        const fr = smooth((b.p.x / L - 0.45) / 0.4);
        this.bumps.push({ c: b.p, r: lockR * r * (1 - 0.3 * fr), a: lockR * a * (1 - 0.6 * fr), axis: null, s: 1, spike: false, tint, tip: false });
      };
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        push(this.base(-0.65 + t * 0.9 + (rng() - 0.5) * 0.4, 1, (i % 2 ? 1 : -1) * (0.15 + rng() * 0.45)), 2.6 + rng() * 0.8, 2.1 + rng() * 0.6, 1.03);
      }
      for (let i = 0; i < 16; i++) {
        const [x, y, z] = fib(i, 28);
        if (y < -0.25) continue;
        push(this.base(x * L + (rng() - 0.5) * 0.1, y * H, z * W), 2.3 + rng() * 1.0, 1.9 + rng() * 0.8, 1.0);
      }
      for (let i = 0; i < 12; i++) {
        const [x, y, z] = fib(i * 2 + 1, 30);
        if (y < -0.5) continue;
        push(this.base(x * L, y * H, z * W), 1.7 + rng() * 0.6, 0.9 + rng() * 0.5, 0.98);
      }
      return;
    }
    const n = Math.max(8, Math.round(c.locks * o.count));
    for (let i = 0; i < n; i++) {
      let [x, y, z] = fib(i, n);
      x += (rng() - 0.5) * 0.12; y += (rng() - 0.5) * 0.12; z += (rng() - 0.5) * 0.12;
      const b = this.base(x * L, y * H, z * W);
      let axis: THREE.Vector3 | null = null, s = 1;
      if (c.swept) { axis = WIND.clone().addScaledVector(b.n, -WIND.dot(b.n)).normalize(); s = 3.2; }
      else if (look.hang > 0.05) { axis = DOWN.clone().addScaledVector(b.n, -DOWN.dot(b.n)).normalize(); s = 1 + 1.6 * look.hang * Math.min(1, Math.abs(b.n.z) * 1.4); }
      else if (look.stretch > 1.05) { axis = DOWN.clone().addScaledVector(b.n, -DOWN.dot(b.n)).normalize(); s = look.stretch; }
      this.bumps.push({
        c: b.p, r: lockR * o.rad * (0.8 + rng() * 0.4) * (c.cloud ? 1.25 : c.swept ? 0.6 : 1), a: lockR * o.amp * (0.7 + rng() * 0.6) * (look.hairy > 0.5 ? 1.25 : 1),
        axis, s, spike: look.hairy > 0.5, tint: 0.95 + rng() * 0.1, tip: false,
      });
    }
    if (c.cloud) {
      // big billows heaped on the back
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const b = this.base(-0.6 + t * 1.15 + (rng() - 0.5) * 0.15, 1, (rng() - 0.5) * 0.9);
        this.bumps.push({ c: b.p, r: lockR * o.rad * 2.2, a: lockR * o.amp * 2.1, axis: null, s: 1, spike: false, tint: 1.02, tip: false });
      }
    }
  }

  /** Lump height at a base-surface point; returns the height and the index of the tallest lump. */
  bump(p: THREE.Vector3): [number, number] {
    let sum = 0, best = -1, bestH = 0;
    for (let i = 0; i < this.bumps.length; i++) {
      const b = this.bumps[i]!;
      const qx = p.x - b.c.x, qy = p.y - b.c.y, qz = p.z - b.c.z;
      let d2 = qx * qx + qy * qy + qz * qz;
      if (d2 > b.r * b.r * b.s * b.s) continue;
      if (b.axis) {
        const al = qx * b.axis.x + qy * b.axis.y + qz * b.axis.z;
        d2 = d2 - al * al + (al * al) / (b.s * b.s);
      }
      d2 /= b.r * b.r;
      if (d2 >= 1) continue;
      const t = 1 - d2;
      const h = b.a * (this.o.cloudy ? Math.pow(t, 0.75) * smooth(t / 0.4) : b.spike ? t * t * t : t * t * (1.5 - 0.5 * t));
      sum += h * h * h * h;
      if (h > bestH) { bestH = h; best = i; }
    }
    let h = Math.pow(sum, 0.25);
    const { c } = this;
    // low-frequency wobble so the outline isn't a perfect barrel
    const f = 3.2 / c.u;
    h += this.o.wobble * c.lockR * this.noise(p.x * f, p.y * f, p.z * f);
    // southerly: long streaks combed along the wind
    if (c.swept) {
      const al = (p.x * WIND.x + p.y * WIND.y) / c.u;
      const r = this.noise(al * 1.3, p.y * 11 / c.u, p.z * 11 / c.u);
      h += c.lockR * 0.5 * Math.pow(1 - Math.abs(r), 2) * (this.o.amp / 0.6) * (this.o.rad / 1.6);
    }
    // Merino: soft folds ringing the neck just behind the head
    if (c.look.wrinkle > 0.05 && p.x > c.L * 0.72 && p.y > -c.H * 0.4) {
      const w = smooth((p.x - c.L * 0.72) / (c.L * 0.12)) * c.look.wrinkle;
      h += w * c.lockR * 0.45 * (this.o.foldK ?? 1) * Math.max(0, Math.cos(((p.x - c.L * 0.8) / (c.L * 0.085)) * Math.PI * 2 + p.y * 3));
    }
    return [h, best];
  }

  /**
   * Where the base point ends up: lifted by the lumps along the normal, then long wool (Romney, Icelandic) hangs down off the
   * flanks in a scalloped hem of locks, and a southerly fleece is combed back toward the tail. Returns the drop (0..1) too.
   */
  place(p0: THREE.Vector3, n: THREE.Vector3, h: number): [THREE.Vector3, number] {
    const { c } = this;
    const p = p0.clone().addScaledVector(n, h + c.lockR * 0.25);
    const dx = p0.x / c.L, dy = p0.y / c.H, dz = p0.z / c.W;
    let drop = 0;
    if (c.look.hang > 0.05) {
      const a = Math.atan2(dz, dx * 1.3);
      const side = smooth(Math.abs(dz) / 0.55);
      const lock = Math.pow(0.5 + 0.5 * Math.cos(a * 9 + this.noise(dx * 2, 0.5, dz * 2) * 1.2), 1.4);
      drop = smooth((-dy - 0.1) / 0.75) * (0.25 + 0.75 * (0.5 * (1 - side) + side * (0.1 + 0.9 * lock)));
      p.y -= drop * 0.18 * c.u * c.look.hang * (this.o.hangK ?? 1);
      p.addScaledVector(n, drop * 0.02 * c.u);
    }
    if (this.o.cloudy) {
      // a flat, slightly puffy base: squash whatever hangs below the belly line
      const floor = -c.H * 0.8;
      if (p.y < floor) p.y = floor + (p.y - floor) * 0.3;
    }
    if (c.swept) {
      const back = smooth((0.35 - dx) / 1.2) * (0.6 + 0.4 * smooth((dy + 0.6) / 1.4));
      p.x -= back * 0.2 * c.u;
      p.y -= back * 0.03 * c.u;
    }
    return [p, drop];
  }

  /** A point on the finished fleece surface (for rare pieces, hair and glow dots). */
  surf: Surf = (x, y, z) => {
    const b = this.base(x * this.c.L, y * this.c.H, z * this.c.W);
    const [h] = this.bump(b.p);
    return { p: this.place(b.p, b.n, h)[0], n: b.n };
  };

  /** Build the shell mesh: position, colour, and the shader's aWool (strength, cell scale, stretch, and lock mix 0 curls .. 1 staple locks). */
  geometry(colour: (p: THREE.Vector3, n: THREE.Vector3, h: number, bump: Bump | null, drop: number, out: THREE.Color) => void, wool: V3, lock?: (p: THREE.Vector3, n: THREE.Vector3, h: number, drop: number) => number): THREE.BufferGeometry {
    const [sw, sh] = this.o.seg;
    const k = this.c.lite ? 0.62 : 1;
    const sph = new THREE.SphereGeometry(1, Math.round(sw * k), Math.round(sh * k));
    const pos = sph.getAttribute("position");
    const n = pos.count;
    const P = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n * 4);
    const col = new THREE.Color();
    const cols = Math.round(sw * k) + 1, rows = Math.round(sh * k);
    for (let i = 0; i < n; i++) {
      if (this.o.cloudy) {
        // steep billow edges can pull the seam column and the pole rings a hair apart, which welds badly and shows as a crease: copy them
        const row = Math.floor(i / cols), cc = i % cols;
        if (cc === cols - 1 || row === 0 || row === rows) {
          const si = row * cols;
          if (si !== i) {
            P.copyWithin(i * 3, si * 3, si * 3 + 3); C.copyWithin(i * 3, si * 3, si * 3 + 3); A.copyWithin(i * 4, si * 4, si * 4 + 4);
            continue;
          }
        }
      }
      const b = this.base(pos.getX(i) * this.c.L, pos.getY(i) * this.c.H, pos.getZ(i) * this.c.W);
      const [h, bi] = this.bump(b.p);
      const [p, drop] = this.place(b.p, b.n, h);
      P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z;
      colour(b.p, b.n, h, bi >= 0 ? this.bumps[bi]! : null, drop, col);
      C[i * 3] = col.r; C[i * 3 + 1] = col.g; C[i * 3 + 2] = col.b;
      A[i * 4] = wool[0]; A[i * 4 + 1] = wool[1]; A[i * 4 + 2] = wool[2]; A[i * 4 + 3] = lock ? lock(p, b.n, h, drop) : 0;
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(sph.getIndex());
    g.setAttribute("position", new THREE.BufferAttribute(P, 3));
    g.setAttribute("color", new THREE.BufferAttribute(C, 3));
    g.setAttribute("aWool", new THREE.BufferAttribute(A, 4));
    sph.dispose();
    return g.toNonIndexed();
  }
}

/** Small tufts lying over the shell like shingles with their tips lifted, coloured and shaded as the wool they grow from (`?wool=2`). */
function tufts(shell: THREE.BufferGeometry, count: number, len: number, wide: number): THREE.BufferGeometry {
  const rng = mulberry32(0x3001), P = shell.getAttribute("position"), at = ["position", "color", "aWool"].map((n) => shell.getAttribute(n));
  const faces = P.count / 3, out: number[][] = at.map((a) => [...(a.array as Float32Array)]);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3();
  const area: number[] = [];
  let sum = 0;
  for (let f = 0; f < faces; f++) {
    a.fromBufferAttribute(P, f * 3); b.fromBufferAttribute(P, f * 3 + 1).sub(a); c.fromBufferAttribute(P, f * 3 + 2).sub(a);
    area.push((sum += b.cross(c).length()));
  }
  for (let i = 0, f = 0; i < count; i++) {
    // spread evenly by area
    while (f < faces - 1 && area[f]! < ((i + rng()) / count) * sum) f++;
    const v = f * 3;
    a.fromBufferAttribute(P, v); b.fromBufferAttribute(P, v + 1); c.fromBufferAttribute(P, v + 2);
    n.copy(b).sub(a).cross(side.copy(c).sub(a)).normalize();
    a.add(b).add(c).divideScalar(3);
    if (n.dot(a) < 0) n.negate();
    d.set(rng() - 0.5, rng() - 0.9, rng() - 0.5).addScaledVector(n, -d.dot(n)).normalize().addScaledVector(n, 0.35 + rng() * 0.35).normalize();
    side.copy(n).cross(d).normalize();
    const l = len * (0.7 + rng() * 0.6), w = wide * (0.8 + rng() * 0.4);
    a.addScaledVector(n, -0.12 * l);
    // (wound so it faces out)
    for (const p of [b.copy(a).addScaledVector(side, -w / 2), c.copy(a).addScaledVector(d, l), side.multiplyScalar(w / 2).add(a)]) out[0]!.push(p.x, p.y, p.z);
    for (const k of [1, 2]) { const s = at[k]!, z = s.itemSize; for (let q = 0; q < 3; q++) for (let e = 0; e < z; e++) out[k]!.push(s.array[v * z + e]!); }
  }
  const g = new THREE.BufferGeometry();
  ["position", "color", "aWool"].forEach((name, k) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(out[k]!), at[k]!.itemSize)));
  shell.dispose();
  return g;
}

/** Merge the shell (with aWool) and a batch of extra pieces (aWool zero: no shader wool on them). */
function withExtras(shell: THREE.BufferGeometry, extras: THREE.BufferGeometry | null, flag = 0): THREE.BufferGeometry {
  if (!extras) return shell;
  const e = extras.index ? extras.toNonIndexed() : extras;
  e.deleteAttribute("normal");
  const ew = new Float32Array(e.getAttribute("position").count * 4);
  if (flag) for (let i = 3; i < ew.length; i += 4) ew[i] = flag; // cloud shader: loose wisps sway more
  e.setAttribute("aWool", new THREE.BufferAttribute(ew, 4));
  const parts = [shell, e];
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "color", "aWool"]) {
    const total = parts.reduce((a, g) => a + g.getAttribute(name).array.length, 0);
    const arr = new Float32Array(total);
    let o = 0;
    for (const g of parts) { arr.set(g.getAttribute(name).array as Float32Array, o); o += g.getAttribute(name).array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, name === "aWool" ? 4 : 3));
  }
  shell.dispose(); e.dispose(); if (e !== extras) extras.dispose();
  return out;
}

/** Colour of the shell: the wool, spots, crease shading, a little patchwork per lump, and the rare tints. */
function shellColour(c: FleeceCtx, aMax: number, crease: number) {
  const white = new THREE.Color("#ffffff"), cloudLo = new THREE.Color("#a9bbd8"), steelA = new THREE.Color("#5b6470"), steelB = new THREE.Color("#8d98a6");
  return (p: THREE.Vector3, _n: THREE.Vector3, h: number, b: Bump | null, drop: number, out: THREE.Color) => {
    const dx = p.x / c.L, dy = p.y / c.H, dz = p.z / c.W;
    out.set(c.isSpot(dx, dy, dz) ? c.spotHex : c.look.under > 0 ? c.under : c.wool);
    // the long outer coat hanging below the belly line is lighter at the tips
    if (c.look.under > 0) out.lerp(c.tip, smooth(drop * 1.6 + (dy - 0.2) * 0.6));
    else if (drop > 0) out.lerp(white, 0.08 * drop);
    if (c.cloud) out.copy(cloudLo).lerp(white, smooth((dy + 0.6) / 1.2));
    if (c.steel) out.copy(steelA).lerp(steelB, smooth(h / aMax));
    if (c.glow) out.copy(GLOW_BELLY).lerp(GLOW_DAY, smooth((dy + 0.7) / 1.3));
    if (c.paua) out.lerp(c.pauaStreak(dx, dy, dz), 0.9);
    if (b) out.multiplyScalar(b.tint);
    const cr = smooth(h / aMax);
    out.multiplyScalar(1 - crease * (1 - cr));
  };
}

function shellStyle(c: FleeceCtx, style: "a" | "c" | "d" | "e"): FleeceOut {
  const o: ShellOpts =
    style === "a" ? { amp: 0.62, rad: 1.6, count: 0.85, crease: 0.24, wobble: 0.25, seg: [64, 40] }
    : style === "c" ? { amp: 0.42, rad: 2.1, count: 0.5, crease: 0.12, wobble: 0.35, seg: [48, 30] }
    : style === "e" ? { amp: 0.46, rad: 1.55, count: 0.72, crease: 0.15, wobble: 0.28, seg: [56, 36], hangK: 0.8, foldK: 2.2 }
    : { amp: 0.34, rad: 2.2, count: 0.5, crease: 0.08, wobble: 0.25, seg: [48, 30] };
  const steelSh = c.steel && steelShaderOn(style);
  if (steelSh) {
    // A+D for steel: a's soft lumpy outline carrying the coil shader (the shader draws the ringlets, the lumps just break the silhouette)
    if (style === "d") { o.amp = 0.5; o.rad = 1.5; o.count = 0.75; o.crease = 0.12; o.seg = [64, 40]; }
    o.amp *= 0.8; o.rad *= 0.85; o.count *= 1.2;
  } else if (c.steel) { o.amp *= 0.6; o.rad *= 0.7; o.count *= 1.6; }
  const cloudSh = c.cloud && cloudShaderOn(style);
  if (cloudSh) { o.amp = 2; o.rad = 1.5; o.count = 0.2; o.crease = 0.6; o.wobble = 0.3; o.seg = c.lite ? [56, 36] : [72, 44]; o.cloudy = true; }
  else if (c.cloud) { o.amp *= 1.6; o.count *= 0.7; o.crease *= 0.6; }
  if (c.look.hairy > 0.5) { o.amp *= 1.15; o.rad *= 0.8; }
  if (c.look.wrinkle > 0.5 && style === "a") { o.rad *= 0.8; o.count *= 1.3; }
  if (style === "e") {
    // a long coat hangs in the shader's locks, so the lumps under it are broader and softer; coarse hair keeps a firmer lump
    const lk = c.look, longK = clamp(lk.hang * 1.1 - 0.15, 0, 1);
    o.amp *= 1 - 0.3 * longK; o.rad *= 1 + 0.25 * longK;
    if (lk.under > 0.5) o.amp *= 0.8;
  }
  const soft = style === "e" && !c.steel && !c.cloud ? WOOLV : 0;
  if (soft === 1) { o.amp *= 0.8; o.rad *= 1.15; }
  if (soft === 3) { o.amp *= 1.45; o.rad *= 1.05; o.crease *= 1.2; }
  const shell = new Shell(c, o);
  const aMax = c.lockR * o.amp * 1.1;
  // shader wool (c, d): strength, cells per unit and vertical stretch, by breed
  const L = c.look;
  const fine = 1 + 0.6 * L.wrinkle + 0.4 * c.curl - 0.3 * L.hairy;
  // style e: how much of the surface is long staple locks (Romney, the Icelandic outer coat, Drysdale hair) rather than round curls
  const longK = style === "e" ? clamp(Math.max(L.hang * 1.1 - 0.15, L.hairy * 0.75), 0, 1) : 0;
  const cells = (style === "d" ? 11.5 : style === "e" ? 12.5 * (soft === 3 ? 0.6 : 1) * (1 + 0.15 * longK + 0.25 * L.under) : 48) * fine / c.u;
  let stretch = c.swept ? -3 : 1 + 1.4 * L.hang + 2 * L.hairy + 0.3 * Math.max(0, L.stretch - 1);
  if (style === "e" && !c.swept) stretch = 1 + 0.25 * L.hang + 0.3 * Math.max(0, L.stretch - 1) + longK * (3.2 + 1.2 * L.hang + 1.5 * L.hairy - 0.9 * L.under);
  const strength = steelSh ? 1 : c.steel ? 0.35 : cloudSh ? 0 : c.cloud ? 0.6 : 1;
  // lock mix per vertex: the lower flanks and hem take the long locks first, the back keeps shorter wool (Icelandic: all over)
  const lockMix = style === "e" && longK > 0.02 && !c.steel && !c.cloud && !c.swept
    ? (p: THREE.Vector3, _n: THREE.Vector3, _h: number, drop: number) => clamp(longK * (L.under > 0.5 ? 0.78 + 0.22 * smooth((0.5 - p.y / c.H) / 0.9) : 0.55 + 0.45 * smooth((0.55 - p.y / c.H) / 1.0) + 0.3 * drop), 0, 1)
    : undefined;
  const base = shell.geometry(shellColour(c, aMax, o.crease), [style === "a" && !steelSh ? 0 : strength, steelSh ? 7 * fine / c.u : cells, stretch], lockMix);
  const geo = soft === 2 ? tufts(base, c.lite ? 400 : 1100, 0.105 * c.u, 0.085 * c.u) : base;
  const bb = new GeoBatch(0, c.rng);
  if (L.hairy > 0.05) hairyExtras(bb, c, shell.surf, style === "a" ? (c.lite ? 18 : 30) : style === "e" ? (c.lite ? 50 : 110) : (c.lite ? 22 : 36), style === "e");
  const glow = rareExtras(bb, c, shell.surf, { springs: c.steel && !steelSh ? Math.round(c.locks * 0.45) : 0, billows: false, wisps: cloudSh });
  return { body: withExtras(geo, bb.empty ? null : bb.build(), cloudSh ? 1 : 0), glow };
}

// ------------------------------------------------------------------ staples (style b)

/**
 * One wool lock growing from its root along local +y: fat near the root and tapering to a tip (pointed, or rounded for fine crimpy wool),
 * flattened along local z (the fleece normal), waved by crimp, and drooping toward `g` (gravity in the lock's own frame) as it grows,
 * so long locks drape over the body instead of sticking out. Colour runs from a shaded root to a bleached tip.
 */
function stapleGeo(len: number, rad: number, opts: { wave: number; waves: number; blunt: number; segR: number; segL: number; root: THREE.Color; tip: THREE.Color; flat: number; g: THREE.Vector3; droop: number }): THREE.BufferGeometry {
  const { segR, segL } = opts;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const cc = new THREE.Color();
  const p = new THREE.Vector3(), d = new THREE.Vector3(0, 1, 0), zf = new THREE.Vector3(), xf = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i <= segL; i++) {
    const t = i / segL;
    const tt = 0.04 + 0.96 * t;
    const pointy = Math.pow(Math.sin(Math.PI * Math.pow(tt, 0.7)), 0.8);
    const round = Math.pow(Math.sin(Math.PI * tt), 0.45);
    const r = rad * (pointy + (round - pointy) * opts.blunt);
    zf.set(0, 0, 1).addScaledVector(d, -d.z);
    if (zf.lengthSq() < 1e-6) zf.set(1, 0, 0);
    zf.normalize();
    xf.crossVectors(d, zf);
    const cx = opts.wave * rad * Math.sin(t * opts.waves * Math.PI * 2) * smooth(t * 2.5);
    cc.copy(opts.root).lerp(opts.tip, smooth(t * 1.3));
    for (let j = 0; j < segR; j++) {
      const a = (j / segR) * Math.PI * 2;
      q.copy(p).addScaledVector(xf, cx + Math.cos(a) * r).addScaledVector(zf, Math.sin(a) * r * opts.flat);
      pos.push(q.x, q.y, q.z);
      col.push(cc.r, cc.g, cc.b);
    }
    p.addScaledVector(d, len / segL);
    d.addScaledVector(opts.g, (opts.droop * 1.6) / segL).normalize();
  }
  for (let i = 0; i < segL; i++) for (let j = 0; j < segR; j++) {
    const a = i * segR + j, b = i * segR + ((j + 1) % segR), c2 = a + segR, e = b + segR;
    idx.push(a, c2, b, b, c2, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function stapleStyle(c: FleeceCtx): FleeceOut {
  const { rng, L, H, W, u, look, lockR, lite } = c;
  const bb = new GeoBatch(0, rng);
  const ground = c.cloud ? new THREE.Color("#b4c4e0") : c.paua ? new THREE.Color("#0b1238") : c.steel ? new THREE.Color("#4a525d") : c.glow ? GLOW_BELLY.clone().lerp(GLOW_DAY, 0.4) : new THREE.Color(c.look.under > 0 ? c.under : c.wool).multiplyScalar(0.8);
  // a dense under-coat: the barrel, rump, breast and neck
  bb.ico(ground, 1, 2, [0, 0, 0], [L, H, W]);
  bb.ico(ground, 0.29 * u, 2, [-L * 0.6, H * 0.12, 0], [1, 1.02, 1.08]);
  bb.ico(ground, 0.25 * u, 2, [L * 0.68, H * 0.3, 0], [1, 1.1, 0.95]);
  bb.ico(new THREE.Color(c.wool), 0.2 * u, 2, [L * 0.98, H * 0.72, 0], [1.15, 1.1, 0.82]);
  bb.ico(new THREE.Color(c.wool), 0.1 * u * look.tail, 1, [-L * 1.05, H * 0.18, 0], [0.9, 1.3, 0.9]);
  const nrm = (x: number, y: number, z: number) => new THREE.Vector3(x / L, y / H, z / W).normalize();
  const surf: Surf = (x, y, z) => { const n = nrm(x, y, z); return { p: new THREE.Vector3(x * L, y * H, z * W).addScaledVector(n, lockR * 0.55), n }; };
  const segR = lite ? 5 : 6, segL = lite ? 5 : 6;
  const crimpWaves = 0.8 + c.curl * 1.6;
  const white = new THREE.Color("#ffffff");
  const layer = (count: number, p: { len: number; rad: number; out: number; down: number; back: number; wave: number; waves: number; blunt: number; minY: number; tone: THREE.Color | null; flat: number; jitter: number; droop: number }) => {
    const order: [number, number, number][] = [];
    for (let i = 0; i < count; i++) order.push(fib(i, count));
    // root the lower rows first so the upper staples lie over them like shingles
    order.sort((a, b) => a[1] - b[1]);
    for (const [x0, y0, z0] of order) {
      const x = x0 + (rng() - 0.5) * p.jitter, y = y0 + (rng() - 0.5) * p.jitter, z = z0 + (rng() - 0.5) * p.jitter;
      if (y < p.minY) continue;
      const nv = nrm(x, y, z);
      let dir: THREE.Vector3;
      if (c.swept) dir = WIND.clone().addScaledVector(nv, -WIND.dot(nv) * 0.75).normalize();
      else {
        // lie down the body like shingles: along the surface toward the ground (or back off the spine), tilted out a little
        const td = DOWN.clone().addScaledVector(nv, -DOWN.dot(nv));
        if (td.lengthSq() < 0.05) td.add(new THREE.Vector3(-0.1, 0, z >= 0 ? 0.3 : -0.3)); // the fleece parts along the spine
        dir = td.normalize().multiplyScalar(p.down).addScaledVector(nv, p.out).add(new THREE.Vector3(-p.back, 0, 0)).normalize();
      }
      const len = lockR * p.len * (0.8 + rng() * 0.4) * (c.swept ? 1.6 : 1);
      const rad = lockR * p.rad * (0.85 + rng() * 0.3);
      const base = c.isSpot(x, y, z) ? new THREE.Color(c.spotHex) : p.tone ? p.tone.clone() : new THREE.Color(c.wool);
      if (c.paua) base.lerp(c.pauaStreak(x, y, z), 0.92).multiplyScalar(0.85 + rng() * 0.35);
      if (c.glow) base.copy(GLOW_BELLY).lerp(GLOW_DAY, smooth((y + 0.6) / 1.2));
      if (c.cloud) base.set("#a9bbd8").lerp(white, smooth((y + 0.5) / 1.1));
      base.multiplyScalar(0.96 + rng() * 0.08);
      const root = base.clone().multiplyScalar(0.72);
      const tip = base.clone().lerp(white, c.paua || c.glow ? 0.08 : 0.16 + 0.1 * look.hang);
      // the lock lies flat against the fleece (its thin side along the normal), so neighbours overlap like shingles
      const zAx = nv.clone().addScaledVector(dir, -nv.dot(dir));
      if (zAx.lengthSq() < 1e-4) zAx.set(0, 0, 1);
      zAx.normalize();
      const xAx = new THREE.Vector3().crossVectors(dir, zAx);
      const gw = c.swept ? WIND : DOWN;
      const gl = new THREE.Vector3(gw.dot(xAx), gw.dot(dir), gw.dot(zAx));
      const g = stapleGeo(len, rad, { wave: p.wave * (rng() < 0.5 ? -1 : 1), waves: p.waves, blunt: p.blunt, segR, segL, root, tip, flat: p.flat, g: gl, droop: c.swept ? 0.8 : p.droop });
      const at = new THREE.Vector3(x * L, y * H, z * W).addScaledVector(nv, rad * p.flat * 0.35);
      bb.addColored(g, new THREE.Matrix4().makeBasis(xAx, dir, zAx).setPosition(at));
    }
  };
  // lock counts are set per breed below, so undo the breed's lock-count factor
  const n = c.locks / Math.max(0.3, look.locks);
  if (c.steel) {
    // springy ringlets hanging out of a gunmetal under-coat
    const spring = springGeo(lite);
    const k = Math.round(n * 0.7);
    for (let i = 0; i < k; i++) {
      const [x, y, z] = fib(i, k);
      if (y < -0.62) continue;
      const nv = nrm(x, y, z);
      const ax = nv.clone().add(DOWN.clone().multiplyScalar(0.5 * Math.abs(nv.z))).add(new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.3)).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(_z, ax).multiply(new THREE.Quaternion().setFromAxisAngle(_z, rng() * 6.28));
      const r = lockR * (0.62 + rng() * 0.2);
      const col = new THREE.Color(rng() < 0.3 ? "#a8b3c2" : "#6a7480").multiplyScalar((0.85 + rng() * 0.3) * (0.8 + 0.3 * smooth((y + 0.7) / 1.5)));
      bb.add(spring.clone(), col, qm(new THREE.Vector3(x * L, y * H, z * W).addScaledVector(nv, -r * 0.2), q, [r, r, r * 1.15]));
    }
    spring.dispose();
  } else if (c.cloud) {
    // cloud wool billows: round puffs, bright on top and blue-grey beneath
    const k = Math.round(n * 0.55);
    for (let i = 0; i < k; i++) {
      const [x, y, z] = fib(i, k);
      const col = new THREE.Color("#a9bbd8").lerp(white, smooth((y + 0.6) / 1.2)).multiplyScalar(0.97 + rng() * 0.05);
      bb.ico(col.getHex(), lockR * 1.9 * (0.85 + rng() * 0.4), 1, [x * L, y * H, z * W], [1.15, 0.92, 1.05], [rng() * 3, rng() * 3, rng() * 3]);
    }
  } else {
    const hairy = look.hairy, hang = look.hang;
    if (look.under > 0.05) {
      // Icelandic: a short dense under-coat, then long pointed outer locks hanging over it
      layer(Math.round(n * 1.1), { len: 1.8, rad: 0.85, out: 0.6, down: 1, back: 0.1, wave: 0.12, waves: crimpWaves, blunt: 0.8, minY: -0.7, tone: c.under, flat: 0.7, jitter: 0.1, droop: 0.4 });
      layer(Math.round(n * 0.7), { len: 3.2 + 1.0 * hang, rad: 0.6, out: 0.3, down: 1, back: 0.1, wave: 0.2, waves: 1.2, blunt: 0.1, minY: -0.4, tone: c.tip, flat: 0.6, jitter: 0.12, droop: 1.1 });
    } else if (hairy > 0.5) {
      // Drysdale: coarse hair, long, thin and spiky, standing out
      layer(Math.round(n * 1.1), { len: 2.4, rad: 0.75, out: 0.45, down: 1, back: 0.15, wave: 0.1, waves: 1, blunt: 0.5, minY: -0.68, tone: null, flat: 0.6, jitter: 0.1, droop: 0.4 });
      layer(Math.round(n * 0.45), { len: 2.6, rad: 0.42, out: 1.6, down: 0.6, back: 0.2, wave: 0.05, waves: 0.8, blunt: 0, minY: -0.5, tone: null, flat: 1, jitter: 0.15, droop: 0 });
    } else {
      const st = look.stretch;
      layer(Math.round(n * (1.5 + 0.5 * look.wrinkle) * (1 - 0.15 * hang)), {
        len: 2.5 * Math.pow(st, 0.75) * (1 - 0.3 * look.wrinkle), rad: 0.7 + 0.45 * look.wrinkle - 0.1 * hang, out: 0.45 - 0.15 * hang + 0.5 * look.wrinkle, down: 1, back: 0.1,
        wave: 0.12 + 0.18 * hang + 0.05 * c.curl, waves: crimpWaves * (1 + 0.6 * look.wrinkle) * (hang > 0.5 ? 0.6 : 1), blunt: 0.7 + 0.3 * look.wrinkle - 0.45 * hang,
        minY: -0.68, tone: null, flat: 0.6, jitter: 0.1, droop: 0.5 + 0.9 * hang - 0.4 * look.wrinkle,
      });
    }
    if (look.wrinkle > 0.05) {
      const ridge = Math.max(2, Math.round(3 * look.wrinkle)), crease = new THREE.Color(c.wool).multiplyScalar(0.72).getHex();
      for (let i = 0; i < ridge; i++) {
        const xi = L * (0.9 + i * 0.075), yi = H * (0.62 - i * 0.045), rr = 0.045 * u, half = W * 0.55;
        bb.ico(crease, rr, 1, [xi - 0.05 * u, yi - 0.015 * u, 0], [0.45, 0.8, half / rr * 0.9], [0, 0, -0.35]);
        bb.ico(c.wool, rr * 1.15, 1, [xi, yi + 0.012 * u, 0], [0.6, 0.85, half / (rr * 1.1)], [0, 0, -0.35]);
      }
    }
    if (hairy > 0.05) {
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        bb.ico(new THREE.Color(c.wool).multiplyScalar(0.85 + rng() * 0.2).getHex(), 0.07 * u, 0, [L * (0.35 + t * 0.7), H * (1.05 + t * 0.12), 0], [0.9, 1.9, 0.9], [0, 0, 0.5 - t * 0.9]);
      }
    }
  }
  const glow = rareExtras(bb, c, surf, { springs: 0, billows: c.cloud });
  return { body: bb.build()!, glow };
}

export function buildFleece(c: FleeceCtx, style: FleeceStyle): FleeceOut {
  return style === "b" ? stapleStyle(c) : shellStyle(c, style === "c" ? "c" : style === "d" ? "d" : style === "e" ? "e" : "a");
}

// ------------------------------------------------------------------ shader wool (styles c, d)

const NOISE_GLSL = /* glsl */ `
varying vec3 vObj;
varying vec4 vWool;
varying vec3 vAx;
varying vec3 vAy;
varying vec3 vAz;
vec3 fl_hash33(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float fl_hash13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float fl_vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fl_hash13(i), fl_hash13(i + vec3(1,0,0)), f.x), mix(fl_hash13(i + vec3(0,1,0)), fl_hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fl_hash13(i + vec3(0,0,1)), fl_hash13(i + vec3(1,0,1)), f.x), mix(fl_hash13(i + vec3(0,1,1)), fl_hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec2 fl_worley(vec3 p) {
  vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z)); vec3 r = g + fl_hash33(i + g) * 0.85 - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(vec2(d1, d2));
}
// curly wool height: a round soft dome on every curl, with a little shadowed gap where curls meet
float fl_curl(vec3 q) {
  vec2 w = fl_worley(q);
  float dome = 1.0 - smoothstep(0.0, 0.95, w.x);
  return dome * dome * (3.0 - 2.0 * dome) * (0.55 + 0.45 * smoothstep(0.0, 0.3, w.y - w.x));
}
// staple locks: narrow wavy columns (q is already stretched along the fibre), rounded at the root and pointed in the gaps
float fl_lock(vec3 q) {
  q.x += 0.32 * sin(q.y * 2.1 + q.z * 0.8);
  q.z += 0.18 * sin(q.y * 1.3 + q.x * 0.7 + 1.7);
  vec2 w = fl_worley(q);
  float dome = 1.0 - smoothstep(0.0, 0.78, w.x);
  return dome * dome * (3.0 - 2.0 * dome) * (0.4 + 0.6 * smoothstep(0.0, 0.22, w.y - w.x));
}
// style e: round curls, staple locks, or the blend the vertex asks for (m: 0 curls .. 1 locks)
float fl_wool(vec3 q, float m) {
  if (m < 0.03) return fl_curl(q);
  if (m > 0.97) return fl_lock(q);
  return mix(fl_curl(q), fl_lock(q), m);
}
// The same heights at q and at three points nudged off it (for the normal's slope), in one pass over the cells: the four
// samples share the 27 cell hashes, so this costs little more than one fl_wool instead of four. Point k is p + s_k; its
// offset to a cell's feature point is that of p minus s_k (relative to p's cell, which holds the same neighbours).
void fl_cells4(vec3 p, vec3 s1, vec3 s2, vec3 s3, out vec4 w1, out vec4 w2) {
  vec3 i = floor(p), f = fract(p); vec4 d1 = vec4(8.0), d2 = vec4(8.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z)); vec3 r = g + fl_hash33(i + g) * 0.85 - f;
    vec3 r1 = r - s1, r2 = r - s2, r3 = r - s3;
    vec4 d = vec4(dot(r, r), dot(r1, r1), dot(r2, r2), dot(r3, r3));
    d2 = min(d2, max(d1, d)); d1 = min(d1, d);
  }
  w1 = sqrt(d1); w2 = sqrt(d2);
}
vec4 fl_curl4(vec3 q, float e) {
  vec4 w1, w2; fl_cells4(q, vec3(e, 0.0, 0.0), vec3(0.0, e, 0.0), vec3(0.0, 0.0, e), w1, w2);
  vec4 dome = 1.0 - smoothstep(0.0, 0.95, w1);
  return dome * dome * (3.0 - 2.0 * dome) * (0.55 + 0.45 * smoothstep(0.0, 0.3, w2 - w1));
}
vec3 fl_warp(vec3 q) { q.x += 0.32 * sin(q.y * 2.1 + q.z * 0.8); q.z += 0.18 * sin(q.y * 1.3 + q.x * 0.7 + 1.7); return q; }
vec4 fl_lock4(vec3 q, float e) {
  vec3 q0 = fl_warp(q);
  vec4 w1, w2; fl_cells4(q0, fl_warp(q + vec3(e, 0.0, 0.0)) - q0, fl_warp(q + vec3(0.0, e, 0.0)) - q0, fl_warp(q + vec3(0.0, 0.0, e)) - q0, w1, w2);
  vec4 dome = 1.0 - smoothstep(0.0, 0.78, w1);
  return dome * dome * (3.0 - 2.0 * dome) * (0.4 + 0.6 * smoothstep(0.0, 0.22, w2 - w1));
}
// fl_wool at q, q + (e,0,0), q + (0,e,0), q + (0,0,e)
vec4 fl_wool4(vec3 q, float m, float e) {
  if (m < 0.03) return fl_curl4(q, e);
  if (m > 0.97) return fl_lock4(q, e);
  return mix(fl_curl4(q, e), fl_lock4(q, e), m);
}
float fl_felt(vec3 q) { return fl_vnoise(q) * 0.6 + fl_vnoise(q * 2.7 + 3.1) * 0.4; }
// tilt the view-space normal by an object-space height gradient (smooth per pixel, unlike screen-space derivatives)
vec3 fl_tilt(vec3 n, vec3 g, float k) {
  vec3 gv = g.x * vAx + g.y * vAy + g.z * vAz;
  return normalize(n - k * (gv - dot(gv, n) * n));
}
`;

/** Patch a shared wool material for the shader styles (c: felt fibre and sheen, d: per-pixel curls). */
export function patchWoolMaterial(m: THREE.MeshStandardMaterial, style: FleeceStyle, lite = false): void {
  if (style !== "c" && style !== "d" && style !== "e") return;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    if (WOOLV) sh.uniforms.uCloudN = CLOUD_N; // night
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aWool;\nvarying vec3 vObj;\nvarying vec4 vWool;\nvarying vec3 vAx;\nvarying vec3 vAy;\nvarying vec3 vAz;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position; vWool = aWool; vAx = normalize(normalMatrix * vec3(1.0, 0.0, 0.0)); vAy = normalize(normalMatrix * vec3(0.0, 1.0, 0.0)); vAz = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));");
    const body = style === "e" ? /* glsl */ `
      if (vWool.x > 0.0) {
        vec3 sc = vWool.z > 0.0 ? vec3(1.0, 1.0 / vWool.z, 1.0) : vec3(-1.0 / vWool.z, 1.0, 1.0);
        vec3 q = vObj * sc * vWool.y;
        // fade the curls out where a cell is smaller than a couple of pixels (no shimmer when zoomed out)
        float near = 1.0 - smoothstep(0.2, 0.55, length(fwidth(q)));
        float lm = vWool.w;
        #ifndef FLEECE_LITE
        float h;
        if (near > 0.0) {
          const float e = 0.08;
          vec4 hs = fl_wool4(q, lm, e);
          h = hs.x;
          vec3 g = (hs.yzw - h) / e;
          normal = fl_tilt(normal, g * sc, ${["0.4", "0.16", "0.2", "0.5"][WOOLV]} * vWool.x * near);
        } else h = fl_wool(q, lm);
        #else
        float h = fl_wool(q, lm);
        #endif
        float ao = mix(0.9, ${["0.72 + 0.3 * h", "0.84 + 0.13 * h", "0.82 + 0.16 * h", "0.64 + 0.4 * h"][WOOLV]}, near);
        diffuseColor.rgb *= mix(1.0, ao / 0.9, vWool.x);
        // felted toy: a soft pale fuzz at the silhouette
        float fres = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.06 + vec3(0.05), fres * 0.5 * vWool.x);
${WOOLV === 1 || WOOLV === 2 ? `        // light soaks into deep wool: a little of its own colour in the shade, and a wider pale edge
        float edge = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 1.6);
        totalEmissiveRadiance += diffuseColor.rgb * (0.07 + 0.16 * edge) * vWool.x * (1.0 - 0.85 * uCloudN);` : ""}
      }` : style === "d" ? /* glsl */ `
      if (vWool.x > 0.0) {
        vec3 sc = vWool.z > 0.0 ? vec3(1.0, 1.0 / vWool.z, 1.0) : vec3(-1.0 / vWool.z, 1.0, 1.0);
        vec3 q = vObj * sc * vWool.y;
        // fade the curls out where a cell is smaller than a couple of pixels (no shimmer when zoomed out)
        float near = 1.0 - smoothstep(0.2, 0.6, length(fwidth(q)));
        float h = fl_curl(q);
        if (near > 0.0) {
          const float e = 0.08;
          vec3 g = vec3(fl_curl(q + vec3(e, 0.0, 0.0)) - h, fl_curl(q + vec3(0.0, e, 0.0)) - h, fl_curl(q + vec3(0.0, 0.0, e)) - h) / e;
          normal = fl_tilt(normal, g * sc, 0.4 * vWool.x * near);
        }
        float ao = mix(0.88, 0.74 + 0.28 * h, near);
        diffuseColor.rgb *= mix(1.0, ao / 0.88, vWool.x);
      }` : /* glsl */ `
      if (vWool.x > 0.0) {
        // felt: a fine fibre mottle, felted micro-bumps and a soft fuzzy rim
        vec3 sc = vWool.z > 0.0 ? vec3(1.0, 1.0 / vWool.z, 1.0) : vec3(-1.0 / vWool.z, 1.0, 1.0);
        vec3 q = vObj * sc * vWool.y;
        float near = 1.0 - smoothstep(0.3, 1.0, length(fwidth(q)));
        float f = fl_felt(q);
        if (near > 0.0) {
          const float e = 0.1;
          vec3 g = vec3(fl_felt(q + vec3(e, 0.0, 0.0)) - f, fl_felt(q + vec3(0.0, e, 0.0)) - f, fl_felt(q + vec3(0.0, 0.0, e)) - f) / e;
          normal = fl_tilt(normal, g * sc, 0.3 * vWool.x * near);
        }
        diffuseColor.rgb *= mix(1.0, 0.84 + 0.26 * f, vWool.x * mix(0.5, 1.0, near));
        float fres = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.08 + vec3(0.07), fres * 0.75 * vWool.x);
      }`;
    sh.fragmentShader = (lite ? "#define FLEECE_LITE\n" : "") + sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + (WOOLV ? "uniform float uCloudN;\n" : "") + NOISE_GLSL)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + body);
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}|fleece-${style}${WOOLV}${lite ? "-lite" : ""}`;
  m.needsUpdate = true;
}

// ------------------------------------------------------------------ steel wool shader (styles a, c, d)

const STEEL_GLSL = /* glsl */ `
varying vec3 vON;
// nearest feature point of a cell grid: xyz = vector from the pixel to it, w = distance; second distance and cell id out
vec4 st_cell(vec3 p, out float d2, out float id) {
  vec3 i = floor(p), f = fract(p); float d1 = 8.0; d2 = 8.0; vec3 best = vec3(0.0); id = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z)); vec3 r = g + fl_hash33(i + g) * 0.8 - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; best = r; id = fl_hash13(i + g + 7.7); } else if (d < d2) { d2 = d; }
  }
  d2 = sqrt(d2);
  return vec4(best, sqrt(d1));
}
// one ringlet's height at tangent-plane offset p (cell units); variant picks the coil pattern; pr = per-cell phase / handedness
float st_h(vec2 p, vec3 pr) {
  float rad = length(p);
#if STEELV == 1
  // hairspring: a wire wound outward from a dark core, about two turns
  float ang = atan(p.y, p.x) * 0.15915494;
  float t = rad * 3.9 - pr.y * ang + pr.x;
  float wire = smoothstep(0.1, 0.8, 0.5 + 0.5 * cos(t * 6.2831853));
  float env = 1.0 - smoothstep(0.46, 0.68, rad);
  return env * (0.12 + 0.88 * wire) * smoothstep(0.03, 0.17, rad);
#elif STEELV == 2
  // washer ringlet: one fat ring with a dark centre and a faint inner turn
  float ring = exp(-pow((rad - 0.34) / 0.1, 2.0));
  float inner = 0.35 * exp(-pow((rad - 0.16) / 0.06, 2.0));
  return min(1.0, ring + inner) * (1.0 - smoothstep(0.5, 0.62, rad));
#else
  // side-on coil: slanted wire bands along a cell-random axis, inside an elongated envelope
  float a = pr.x * 6.2831853;
  vec2 ax = vec2(cos(a), sin(a)), pe = vec2(-ax.y, ax.x);
  float s = dot(p, ax), w = dot(p, pe);
  float t = s * 5.0 + w * 2.2 * pr.y;
  float wire = smoothstep(0.1, 0.8, 0.5 + 0.5 * cos(t * 6.2831853));
  float env = (1.0 - smoothstep(0.3, 0.62, abs(s))) * (1.0 - smoothstep(0.14, 0.3, abs(w)));
  return env * (0.15 + 0.85 * wire);
#endif
}
`;

const STEEL_BODY = /* glsl */ `
float stH = 0.0; vec3 stT = vec3(0.0); float stGlint = 0.0; float stStr = vWool.x;
if (vWool.x > 0.0) {
  vec3 sc = vWool.z > 0.0 ? vec3(1.0, 1.0 / vWool.z, 1.0) : vec3(-1.0 / vWool.z, 1.0, 1.0);
  vec3 q = vObj * sc * vWool.y;
  float near = 1.0 - smoothstep(0.25, 0.7, length(fwidth(q)));
  float d2, cid;
  vec4 cell = st_cell(q, d2, cid);
  vec3 no = normalize(vON);
  vec3 ref = normalize(fl_hash33(vec3(cid * 91.7, cid * 13.1, 3.3)) - 0.5);
  vec3 t1 = normalize(ref - no * dot(ref, no)), t2 = cross(no, t1);
  vec2 p = vec2(dot(cell.xyz, t1), dot(cell.xyz, t2));
  vec3 pr = vec3(fract(cid * 7.13), cid > 0.5 ? 1.0 : -1.0, 0.0);
  stH = st_h(p, pr) * (0.55 + 0.45 * smoothstep(0.0, 0.25, d2 - cell.w));
  vec2 gt = vec2(0.0);
  if (near > 0.0) {
    const float e = 0.05;
    float hu = st_h(p - vec2(e, 0.0), pr), hv = st_h(p - vec2(0.0, e), pr);
    gt = vec2(hu - st_h(p, pr), hv - st_h(p, pr)) / e;
    vec3 g = (gt.x * t1 + gt.y * t2) * sc;
    normal = fl_tilt(normal, g, 0.5 * vWool.x * near);
  }
  stH = mix(0.5, stH, near);
  // gunmetal: wire catches the light, the gaps and cores go dark blue-black
  diffuseColor.rgb *= mix(1.0, 0.42 + 0.48 * stH, vWool.x);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 0.97, 1.08), 0.5 * vWool.x);
  roughnessFactor = mix(roughnessFactor, mix(0.62, 0.3, stH), vWool.x);
  // wire direction (tangential round the ringlet, or along the helix) for the brushed highlight
  vec2 tv = vec2(-p.y, p.x);
  #if STEELV == 3
    float a3 = pr.x * 6.2831853; vec2 ax3 = vec2(cos(a3), sin(a3));
    tv = vec2(-(5.0 * ax3.y + 2.2 * pr.y * ax3.x), 5.0 * ax3.x - 2.2 * pr.y * ax3.y);
  #endif
  tv = normalize(tv + 1e-4);
  vec3 To = tv.x * t1 + tv.y * t2;
  stT = normalize(To.x * vAx + To.y * vAy + To.z * vAz);
  #ifndef STEEL_LITE
    // sparse glints: the odd ringlet catches the sky
    float gs = step(0.94, fract(cid * 37.3));
    stGlint = gs * pow(max(dot(normal, normalize(vec3(-0.35, 0.8, 0.5))), 0.0), 18.0) * smoothstep(0.2, 0.8, stH);
  #endif
}
`;

const STEEL_AFTER_LIGHTS = /* glsl */ `
#if defined(STEEL_ANISO) && NUM_DIR_LIGHTS > 0
if (stStr > 0.0) {
  vec3 V = normalize(vViewPosition);
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    vec3 L = directionalLights[i].direction; vec3 Hh = normalize(L + V);
    float th = dot(stT, Hh); float sp = pow(sqrt(max(0.0, 1.0 - th * th)), 70.0);
    reflectedLight.directSpecular += directionalLights[i].color * sp * stH * max(dot(normal, L), 0.0) * 0.12 * stStr;
  }
}
#endif
`;

/** Patch the shared steel material: coil texture (ringlets) and brushed gunmetal highlights drawn per pixel on the A / D shell. */
export function patchSteelMaterial(m: THREE.MeshStandardMaterial, style: FleeceStyle, lite: boolean): void {
  if (!steelShaderOn(style)) return;
  const v = STEELV;
  m.onBeforeCompile = (sh) => {
    const def = `#define STEELV ${v}\n${lite ? "#define STEEL_LITE\n" : "#define STEEL_ANISO\n"}`;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aWool;\nvarying vec3 vObj;\nvarying vec4 vWool;\nvarying vec3 vAx;\nvarying vec3 vAy;\nvarying vec3 vAz;\nvarying vec3 vON;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position; vON = objectNormal; vWool = aWool; vAx = normalize(normalMatrix * vec3(1.0, 0.0, 0.0)); vAy = normalize(normalMatrix * vec3(0.0, 1.0, 0.0)); vAz = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));");
    sh.fragmentShader = def + sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + NOISE_GLSL + STEEL_GLSL)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + STEEL_BODY)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.85, 0.92, 1.0) * stGlint * 0.6;")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n" + STEEL_AFTER_LIGHTS);
  };
  m.customProgramCacheKey = () => `steel-${style}-${v}-${lite ? "lite" : "full"}`;
  m.needsUpdate = true;
}

// ------------------------------------------------------------------ cloud wool shader (shell styles)

const CLOUD_BODY = /* glsl */ `
float clFres = 0.0;
{
  vec3 no = normalize(vON);
  // large soft cells: the puffy domes of a cumulus, drifting slowly (the vertex colour already carries the blue-grey underside and the creases)
  vec3 q = vObj * 3.4 + vec3(0.0, uCloudT * 0.03, uCloudT * 0.02);
  #ifndef CLOUD_LITE
    vec2 w = fl_worley(q);
    float dome = 1.0 - smoothstep(0.0, 0.95, w.x);
    dome = dome * dome * (3.0 - 2.0 * dome);
    dome *= 0.6 + 0.4 * smoothstep(0.0, 0.25, w.y - w.x);
  #else
    float dome = fl_vnoise(q * 0.8);
  #endif
  float lit = smoothstep(-0.15, 0.75, no.y);
  float k = clamp(lit * 0.72 + dome * 0.42 - 0.2, 0.0, 1.0);
  float vl = dot(diffuseColor.rgb, vec3(0.3333));
  vec3 tinted = mix(vec3(0.42, 0.53, 0.76), vec3(0.97, 0.98, 1.0), k);
  diffuseColor.rgb = tinted * mix(0.72, 1.0, smoothstep(0.55, 1.0, vl));
  clFres = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.4);
  #if CLOUDV >= 2
    // pale scattering at the edge, like light through thin vapour
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.98, 1.0), clFres * 0.55);
  #else
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.98, 1.0), clFres * 0.35);
  #endif
  #if CLOUDV >= 3
    float er = fl_vnoise(vObj * 26.0 + vec3(0.0, uCloudT * 0.15, 0.0));
    if (clFres > 0.5 && er < (clFres - 0.5) * 2.4) discard;
  #endif
}
`;

/** Patch the cloud material: soft cumulus shading, a fuzzy pale rim, a slow billow (vertex) and a silver lining at night. */
export function patchCloudMaterial(m: THREE.MeshStandardMaterial, style: FleeceStyle, lite: boolean): void {
  if (!cloudShaderOn(style)) return;
  const v = CLOUDV;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCloudT = CLOUD_T;
    sh.uniforms.uCloudN = CLOUD_N;
    const def = `#define CLOUDV ${v}\n${lite ? "#define CLOUD_LITE\n" : ""}`;
    sh.vertexShader = ("uniform float uCloudT;\n" + sh.vertexShader)
      .replace("#include <common>", "#include <common>\nattribute vec4 aWool;\nvarying vec3 vObj;\nvarying vec4 vWool;\nvarying vec3 vAx;\nvarying vec3 vAy;\nvarying vec3 vAz;\nvarying vec3 vON;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vObj = position; vON = objectNormal; vWool = aWool; vAx = normalize(normalMatrix * vec3(1.0, 0.0, 0.0)); vAy = normalize(normalMatrix * vec3(0.0, 1.0, 0.0)); vAz = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
#if ${v} >= 2
  {
    float ph = dot(position, vec3(9.1, 7.3, 8.2));
    float br = sin(uCloudT * 0.8 + ph) + 0.6 * sin(uCloudT * 1.3 + ph * 1.7 + 2.0);
    transformed += objectNormal * br * 0.007;
    if (aWool.w > 0.5) {
      transformed.x += sin(uCloudT * 0.6 + position.y * 5.0 + position.z * 3.0) * 0.025;
      transformed.y += sin(uCloudT * 0.9 + position.x * 6.0) * 0.02;
    }
  }
#endif`);
    sh.fragmentShader = (def + "uniform float uCloudT;\nuniform float uCloudN;\n" + sh.fragmentShader)
      .replace("#include <common>", "#include <common>\nvarying vec3 vON;\n" + NOISE_GLSL)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + CLOUD_BODY)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
#if CLOUDV >= 2
  totalEmissiveRadiance += vec3(0.86, 0.93, 1.0) * clFres * 0.1;
  // silver lining after dark: a thin bright edge
  totalEmissiveRadiance += vec3(0.72, 0.84, 1.0) * pow(clFres, 1.6) * 0.6 * uCloudN;
#endif`);
  };
  m.customProgramCacheKey = () => `cloud-${style}-${v}-${lite ? "lite" : "full"}`;
  m.needsUpdate = true;
}
