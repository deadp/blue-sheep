// The second look (`?look=2`, docs/DESIGN-v3.md §12 "golden hour"), a sample beside the current one: a lower, warmer
// sun with cool shadows, textured pasture, clumped grass and leafy plants. Look 1 is untouched by anything here.
import * as THREE from "three";
import type { GeoBatch } from "./builder.js";
import type { Rng } from "./rng.js";
import type { LookLight } from "./types.js";
import { NIGHT, SEASONS, type SeasonLook } from "./palette.js";

type Light = Pick<SeasonLook, "sun" | "sunI" | "hemiSky" | "hemiGround" | "hemiI">;

/** Towards the sun (world axes; it stands to the left of the view). */
export const LOOK_SUN: Record<LookLight, readonly [number, number, number]> = {
  morning: [-0.72, 1.25, 0.6],
  afternoon: [-0.9, 0.58, 0.4],
};

/** Spring, summer, autumn, winter. The sky fill is cooler and weaker than look 1's, so shadows read cool and shapes read round. */
const LIGHT: Record<LookLight, readonly Light[]> = {
  morning: [
    { sun: "#fff5e4", sunI: 2.55, hemiSky: "#dfe9ff", hemiGround: "#d3d8b4", hemiI: 1.5 },
    { sun: "#fff4dc", sunI: 2.65, hemiSky: "#e4ebfb", hemiGround: "#d5d4ac", hemiI: 1.48 },
    { sun: "#ffecd2", sunI: 2.5, hemiSky: "#e2e7f6", hemiGround: "#d0c2a0", hemiI: 1.48 },
    { sun: "#f3f1ff", sunI: 2.2, hemiSky: "#d9e5fb", hemiGround: "#c9d3e0", hemiI: 1.45 },
  ],
  afternoon: [
    { sun: "#ffdcaa", sunI: 3.4, hemiSky: "#d9e3ff", hemiGround: "#d3d6b0", hemiI: 1.6 },
    { sun: "#ffdaa2", sunI: 3.5, hemiSky: "#dfe6fb", hemiGround: "#d6d2a8", hemiI: 1.56 },
    { sun: "#ffd29c", sunI: 3.3, hemiSky: "#dce2f6", hemiGround: "#d0bc98", hemiI: 1.56 },
    { sun: "#ffe9d2", sunI: 2.6, hemiSky: "#d2dffb", hemiGround: "#c3d0e2", hemiI: 1.5 },
  ],
};

export const lookSeasons = (light: LookLight): readonly SeasonLook[] => SEASONS.map((s, i) => ({
  ...s, ...LIGHT[light][i]!,
  // spring's petals fall from the kōwhai
  ...(i === 0 ? { particles: ["#f7ca3e", "#ffdc62", "#fff3c4"] } : {}),
}));

/** Look 2's night: a bright moon, so the darkest fleece still shows against the grass. */
export const LOOK_NIGHT: typeof NIGHT = { ...NIGHT, sun: "#b4c4f0", sunI: 1.15, hemiSky: "#93a6dc", hemiGround: "#5c6a94", hemiI: 1.15 };

/** An extra shader patch for a seasonal material (farm.ts `seasonal`), with its own program cache key. */
export interface Patch {
  key: string;
  apply(sh: THREE.WebGLProgramParametersWithUniforms): void;
  /** How much snow lies here (GLSL, 0…1), and its colour, in place of the even cover. */
  snow?: { amount: string; colour: string };
}

/** The wind's and the creek's clock, in seconds. It stands still with reduced motion. */
export const WIND_U = { uTime: { value: 0 } };

const NOISE = `
float gHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

/** A breeze from the left that comes and goes: how far something of sway 1 leans at a spot (world x, z). */
const WIND = `
uniform float uTime;
vec3 breeze(vec2 p) {
  float gust = 0.6 + 0.4 * sin(uTime * 0.31 + p.x * 0.045 - p.y * 0.03);
  float w = 0.35 + 0.45 * sin(uTime * 1.15 - p.x * 0.22 + p.y * 0.13) + 0.2 * sin(uTime * 2.3 - p.x * 0.5);
  return vec3(w * gust, 0.0, w * gust * 0.35);
}`;

/**
 * Pasture texture on the terrain, by world position: broad warm and cool drifts, clumps, and fine blades drawn long
 * up the screen. Only green ground gets blades; tracks and soil get a faint grain. Detail finer than a pixel fades out.
 */
export const PASTURE: Patch = {
  key: "pasture",
  // snow lies in drifts with cold grass between, a shade bluer than a white fleece, so white sheep still show on it
  snow: {
    amount: "uSnow * smoothstep(0.45, 0.8, vUp) * smoothstep(0.4, 0.54, gNoise(vGround * 0.21) * 0.5 + gNoise(vGround * 0.63 + 5.0) * 0.32 + gNoise(vGround * 2.3) * 0.18)",
    colour: "mix(vec3(0.56, 0.68, 0.84), vec3(0.76, 0.84, 0.93), gNoise(vGround * 0.9 + 2.0))",
  },
  apply(sh) {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGround;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec2 vGround;${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{
  float green = smoothstep(0.02, 0.14, diffuseColor.g - diffuseColor.r);
  // ground axes as the fixed camera sees them: x across the screen, y up it
  vec2 g = vec2(vGround.x * 0.913 - vGround.y * 0.408, vGround.x * 0.408 + vGround.y * 0.913);
  float px = max(length(dFdx(g)), length(dFdy(g)));
  float broad = gNoise(g * 0.17) * 0.6 + gNoise(g * 0.43 + 7.0) * 0.4;
  float clump = gNoise(g * 1.5 + 3.0) * 0.6 + gNoise(g * 3.3) * 0.4;
  float bend = gNoise(g * 0.9) * 0.5;
  float blade = gNoise(vec2(g.x * 15.0 + bend * 9.0, g.y * 4.2)) * 0.55 + gNoise(vec2(g.x * 27.0 - bend * 14.0, g.y * 7.5 + 11.0)) * 0.45;
  float fine = 1.0 - smoothstep(0.03, 0.09, px);
  vec3 turf = diffuseColor.rgb;
  turf *= mix(vec3(0.84, 0.95, 0.86), vec3(1.12, 1.04, 0.88), smoothstep(0.25, 0.75, broad));
  turf *= 0.93 + 0.26 * clump;
  turf *= 1.0 + fine * (blade - 0.5) * 0.62;
  vec3 dirt = diffuseColor.rgb * (0.95 + 0.1 * clump) * (1.0 + fine * (gNoise(g * 13.0) - 0.5) * 0.12);
  diffuseColor.rgb = mix(dirt, turf, green);
}`);
  },
};

/** Leaves and grass blades are lit by the normals they are given (the crown's, the ground's), whichever way they face. */
const softNormals = (sh: THREE.WebGLProgramParametersWithUniforms): void => {
  sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);\nnonPerturbedNormal = normal;");
};

/** Leaves lean and flutter by their `sway` (LeafBatch.root). */
export const LEAVES: Patch = {
  key: "leaves",
  snow: { amount: "uSnow * 0.85 * smoothstep(0.5, 0.95, vUp)", colour: "vec3(0.8, 0.87, 0.95)" },
  apply(sh) {
    softNormals(sh);
    sh.uniforms.uTime = WIND_U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float sway;${WIND}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  // (scrub: the lean is in world axes, and the clumps are turned)
  mat3 im = mat3(instanceMatrix);
  transformed += sway * (breeze(instanceMatrix[3].xz) * im) / max(dot(im[0], im[0]), 1e-6);
}
#else
transformed += sway * breeze(position.xz);
#endif
transformed.y += min(sway, 0.08) * 0.35 * sin(uTime * 3.7 + dot(position, vec3(5.0, 3.0, 4.0)));`);
  },
};

/** Grass tufts bend from the root. */
export const GRASS: Patch = {
  key: "grass",
  apply(sh) {
    softNormals(sh);
    sh.uniforms.uTime = WIND_U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>${WIND}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  // the lean is in world axes, and tufts are turned every way
  mat3 im = mat3(instanceMatrix);
  transformed += (breeze(instanceMatrix[3].xz) * im) / max(dot(im[0], im[0]), 1e-6) * position.y * 0.3;
}
#endif`);
  },
};

/** The creek: ripples and light streaks drifting downstream, and foam where it runs thin along the banks. */
export const WATER: Patch = {
  key: "creek",
  apply(sh) {
    sh.uniforms.uTime = WIND_U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 flow;\nvarying vec3 vFlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlow = flow;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\nvarying vec3 vFlow;${NOISE}
float ripple(vec2 p) { return gNoise(vec2(p.x * 0.9 - uTime * 0.55, p.y * 2.6)) * 0.6 + gNoise(vec2(p.x * 2.1 - uTime * 1.05, p.y * 5.2 + 9.0)) * 0.4; }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{
  float rip = ripple(vFlow.xy);
  diffuseColor.rgb *= 0.86 + 0.28 * rip;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.93, 0.95), 0.6 * smoothstep(0.66, 0.78, rip));
  float lap = 0.03 * sin(uTime * 1.3 + vFlow.x * 1.1);
  float foam = 1.0 - smoothstep(0.05, 0.17, vFlow.z + lap + (gNoise(vec2(vFlow.x * 2.4 - uTime * 0.3, vFlow.y * 3.0)) - 0.5) * 0.2);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.95, 0.94), foam * 0.8);
}`)
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
{
  float r0 = ripple(vFlow.xy), e = 0.12;
  normal = normalize(normal - (viewMatrix * vec4(ripple(vFlow.xy + vec2(e, 0.0)) - r0, 0.0, ripple(vFlow.xy + vec2(0.0, e)) - r0, 0.0)).xyz * 0.9);
}`);
  },
};

// ---------------------------------------------------------------- leaves

/** Triangles with their own normals (GeoBatch recomputes them), split into square tiles for culling. */
/** Set while the camera is drawn back (Pan): crowns then drop the leaves nobody can pick out, and cast plainer shadows. */
export const DRAWN_BACK = { on: false, from: 21 };
/** How much of itself a part of a plant draws: everywhere; a crown leaf that casts (up close only); seen but casting nothing; the same, up close only. */
type Part = "solid" | "caster" | "seen" | "fine";
/** The runs of a LeafBatch geometry, in vertices: only casts, always drawn and casting, casts up close only, casts nothing, seen up close only (and casts nothing). */
export interface LeafRuns { seen: number; far: number; farCasters: number; casters: number }
/** Have the shadow pass and the view each draw their own run of a LeafBatch geometry. */
export function drawRuns(m: THREE.Mesh, g: THREE.BufferGeometry): void {
  const r = g.userData as LeafRuns;
  m.onBeforeShadow = () => g.setDrawRange(0, DRAWN_BACK.on ? r.farCasters : r.casters);
  m.onBeforeRender = () => g.setDrawRange(r.seen, DRAWN_BACK.on ? r.far - r.seen : Infinity);
}

export class LeafBatch {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private sway: number[] = [];
  /** Triangles (by index) that cast no shadow. */
  private light = new Set<number>();
  /** Crown leaves that cast up close, and those seen only up close. */
  private caster = new Set<number>();
  private fine = new Set<number>();
  /** Triangles that only cast: a coarse stand-in for a crown's core. */
  private hull = new Set<number>();
  private foot = 0;
  private flex = 0;

  /** What follows grows from height `y` and leans in the wind by `flex` per unit of height above it. */
  root(y: number, flex: number): void { this.foot = y; this.flex = flex; }
  private lean(y: number): number { return Math.max(0, y - this.foot) * this.flex; }

  /** A pointed leaf: base `p`, along `dir` for `len`, `wide` across `side`. `part`: how much of it is drawn (most crown leaves are too small to be worth a shadow). */
  leaf(p: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, len: number, wide: number, n: THREE.Vector3, base: THREE.Color, tip: THREE.Color, part: Part = "solid"): void {
    if (part !== "solid") { const t = this.pos.length / 9; (part === "caster" ? this.caster : part === "fine" ? this.fine : this.light).add(t).add(t + 1); }
    const at = (l: number, w: number, c: THREE.Color): void => {
      this.pos.push(p.x + dir.x * l + side.x * w, p.y + dir.y * l + side.y * w, p.z + dir.z * l + side.z * w);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(c.r, c.g, c.b);
      this.sway.push(this.lean(p.y + dir.y * l));
    };
    const m = len * 0.45, w = wide / 2;
    at(0, 0, base); at(m, w, base); at(len, 0, tip);
    at(0, 0, base); at(len, 0, tip); at(m, -w, base);
  }

  private vert(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color): void {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.sway.push(this.lean(p.y));
  }

  /** A flat quad (or a triangle, when d = a). */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, colour: THREE.Color): void {
    for (const p of d === a ? [a, b, c] : [a, b, c, a, c, d]) this.vert(p, n, colour);
  }

  /** A ribbon through `pts`, `widths` across `side`, narrowing to a point where the last width is 0. */
  strip(pts: THREE.Vector3[], side: THREE.Vector3, widths: number[], n: THREE.Vector3, cols: THREE.Color[], part: "solid" | "caster" = "solid"): void {
    const from = this.pos.length / 9;
    const e = (i: number, k: number): THREE.Vector3 => pts[i]!.clone().addScaledVector(side, (widths[i]! / 2) * k);
    for (let i = 0; i < pts.length - 1; i++) {
      const c0 = cols[i]!, c1 = cols[i + 1]!, r1 = e(i + 1, 1);
      this.vert(e(i, -1), n, c0); this.vert(e(i, 1), n, c0); this.vert(r1, n, c1);
      if (widths[i + 1]) { this.vert(e(i, -1), n, c0); this.vert(r1, n, c1); this.vert(e(i + 1, -1), n, c1); }
    }
    if (part === "caster") for (let t = from; t < this.pos.length / 9; t++) this.caster.add(t);
  }

  /** Take in a shaded geometry (rocks and walls ride with the leaves, to save draw calls). Disposes it. */
  take(geo: THREE.BufferGeometry): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const [name, to] of [["position", this.pos], ["normal", this.nor], ["color", this.col]] as const) {
      const src = g.getAttribute(name).array;
      for (let i = 0; i < src.length; i++) to.push(src[i]!);
    }
    for (let i = g.getAttribute("position").count; i > 0; i--) this.sway.push(0);
    if (g !== geo) g.dispose();
    geo.dispose();
  }

  /** A lumpy core behind the leaves, dappled like them and dark at the foot, so a crown has no holes. */
  core(c: THREE.Vector3, r: THREE.Vector3, g: Greens, rng: Rng, detail = 2): void {
    if (detail > 1) {
      // (a quarter of the triangles, and closed: the sun sees the side the camera doesn't)
      const h = new THREE.IcosahedronGeometry(1, 1), b = h.getAttribute("position"), v = new THREE.Vector3();
      for (let i = 0; i < b.count; i++) {
        if (i % 3 === 0) this.hull.add(this.pos.length / 9);
        v.fromBufferAttribute(b, i);
        this.vert(v.clone().multiply(r).add(c), v, g.core);
      }
      h.dispose();
    }
    const q = new THREE.IcosahedronGeometry(1, detail), a = q.getAttribute("position"), k = new THREE.Color();
    for (let i = 0; i < a.count; i += 3) {
      const x = (a.getX(i) + a.getX(i + 1) + a.getX(i + 2)) / 3, y = (a.getY(i) + a.getY(i + 1) + a.getY(i + 2)) / 3, z = (a.getZ(i) + a.getZ(i + 1) + a.getZ(i + 2)) / 3;
      if (x * VIEW.x + y * VIEW.y + z * VIEW.z < -0.3) continue;
      const up = THREE.MathUtils.clamp(0.42 + y * 0.45 + (rng() - 0.5) * 0.5, 0, 1);
      k.copy(g.core).lerp(g.mid, up);
      if (detail > 1) this.light.add(this.pos.length / 9);
      for (let v = i; v < i + 3; v++) {
        const X = a.getX(v), Y = a.getY(v), Z = a.getZ(v), m = 1 + 0.09 * Math.sin(X * 6.1 + c.x) * Math.sin(Y * 5.3 + c.y) + 0.07 * Math.sin(Z * 7.7 + c.z);
        this.pos.push(c.x + X * r.x * m, c.y + Y * r.y * m, c.z + Z * r.z * m);
        this.nor.push(X, Y, Z);
        this.col.push(k.r, k.g, k.b);
        this.sway.push(this.lean(c.y + Y * r.y));
      }
    }
    q.dispose();
  }

  /** One geometry a tile, its triangles in runs (`userData`: LeafRuns) so each pass draws only what it needs (`drawRuns`). */
  build(tile: number): THREE.BufferGeometry[] {
    const buckets = new Map<string, number[]>();
    for (let o = 0; o < this.pos.length; o += 9) {
      const k = `${Math.floor(this.pos[o]! / tile)},${Math.floor(this.pos[o + 2]! / tile)}`;
      const list = buckets.get(k);
      if (list) list.push(o); else buckets.set(k, [o]);
    }
    return [...buckets.values()].map((all) => {
      const runs: number[][] = [[], [], [], [], []];
      for (const o of all) { const t = o / 9; runs[this.hull.has(t) ? 0 : this.caster.has(t) ? 2 : this.light.has(t) ? 3 : this.fine.has(t) ? 4 : 1]!.push(o); }
      const list = runs.flat(), [hull, solid, caster, seen] = runs.map((r) => r.length * 3) as [number, number, number, number];
      const g = new THREE.BufferGeometry();
      for (const [name, src] of [["position", this.pos], ["normal", this.nor], ["color", this.col]] as const) {
        const out = new Float32Array(list.length * 9);
        list.forEach((o, i) => { for (let k = 0; k < 9; k++) out[i * 9 + k] = src[o + k]!; });
        g.setAttribute(name, new THREE.BufferAttribute(out, 3));
      }
      const lean = new Float32Array(list.length * 3);
      list.forEach((o, i) => { for (let k = 0; k < 3; k++) lean[i * 3 + k] = this.sway[o / 3 + k]!; });
      g.setAttribute("sway", new THREE.BufferAttribute(lean, 1));
      Object.assign(g.userData, { seen: hull, farCasters: hull + solid, casters: hull + solid + caster, far: hull + solid + caster + seen } satisfies LeafRuns);
      g.setDrawRange(hull, Infinity);
      g.computeBoundingSphere();
      return g;
    });
  }
}

const UP = new THREE.Vector3(0, 1, 0);
/** Towards the camera, which never turns: leaves it can't see are not made. */
const VIEW = new THREE.Vector3(0.326, 0.602, 0.729);

/** A plant's greens: leaf bases run dark → mid and tips mid → light, from the foot of a bough to its top. */
interface Greens { dark: THREE.Color; mid: THREE.Color; light: THREE.Color; core: THREE.Color }
const greens = (dark: string, mid: string, light: string, core: string): Greens => ({ dark: new THREE.Color(dark), mid: new THREE.Color(mid), light: new THREE.Color(light), core: new THREE.Color(core) });
const KOWHAI = greens("#6a9456", "#93b968", "#c6da84", "#6f9a5a");
const POHUTUKAWA = greens("#4f7b5b", "#729c74", "#b3c8a0", "#567f5d");
const HEDGE = greens("#5f8d52", "#86b263", "#b9d47f", "#66934f");
const CABBAGE = greens("#668f4f", "#8db560", "#cfdc8e", "#668f4f");
const FLAX = greens("#4d7d59", "#74a267", "#bccd8b", "#4d7d59");
const TOETOE = greens("#8d9f63", "#b0b878", "#dcd6a0", "#8d9f63");
const PONGA = greens("#4b8557", "#6fab66", "#b1d584", "#4b8557");
/** The bush is a mix of trees: deep green, blue-green, olive and a fresh light one. */
const BUSH = [greens("#4c7e55", "#6b9c66", "#9dbd80", "#507f56"), greens("#4b7b66", "#6a9b7e", "#a2c09c", "#4f7d67"), greens("#6b8650", "#8ea564", "#c0c987", "#6d8752"), greens("#5a8d54", "#80b064", "#b9d480", "#5e8e56")];

const BARK = "#8b7360";
const GOLD = ["#f0b92c", "#f7ca3e", "#ffdc62"].map((c) => new THREE.Color(c)), CALYX = new THREE.Color("#b98a2e");
const CREAM = ["#d9c594", "#f0e2bb", "#fdf5dc"].map((c) => new THREE.Color(c));
const CRIMSON = ["#c02c38", "#d63f45", "#e8605c"].map((c) => new THREE.Color(c));

/** A tapering limb from a to b. */
function limb(st: GeoBatch, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, bark = BARK): void {
  const d = b.clone().sub(a), len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  st.add(new THREE.CylinderGeometry(r1, r0, len * 1.04, 9), bark, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}

interface Bough { c: THREE.Vector3; r: number }
interface CrownOpts {
  greens: Greens;
  /** Height of a bough over its width. */
  squash: number;
  /** Leaves per bough (before the hidden ones are skipped), and their size. */
  per: number; len: number; wide: number;
  /** How far leaf tips stand off the bough (1 = ragged, 0 = flat), and the core's size within it. */
  lift?: number; fill?: number;
  /** The core's roundness (default 2; 1 on the far slopes). */
  detail?: number;
  /** Called for each leaf made, with its spot, the way out of the bough, its shading normal and its height on the bough (−1…1). */
  each?(p: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, h: number): void;
}

/** A crown of leafy boughs, shaded as one round shape about `heart`. A coarse core and one leaf in three cast its shadow (on the far slopes, the core alone). */
function crown(leaves: LeafBatch, rng: Rng, boughs: Bough[], heart: THREE.Vector3, o: CrownOpts): void {
  const d = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), r = new THREE.Vector3();
  const base = new THREE.Color(), tip = new THREE.Color(), g = o.greens;
  const lift = o.lift ?? 1;
  for (const b of boughs) {
    r.set(b.r, b.r * o.squash, b.r);
    leaves.core(b.c, r.clone().multiplyScalar(o.fill ?? 0.76), g, rng, o.detail);
    for (let i = 0; i < o.per; i++) {
      // spread evenly over the bough, with a ragged edge
      const h = 1 - (2 * (i + 0.5)) / o.per, a = i * 2.39996 + rng() * 0.8, q = Math.sqrt(1 - h * h);
      d.set(Math.cos(a) * q, h, Math.sin(a) * q);
      if (d.dot(VIEW) < -0.4) continue;
      p.copy(d).multiply(r).multiplyScalar(0.94 + (rng() - 0.5) * 0.32 * lift).add(b.c);
      n.copy(p).sub(heart).normalize().multiplyScalar(0.6).add(d).normalize();
      // (a leaf inside a neighbouring bough would never be seen)
      if (boughs.some((x) => x !== b && Math.hypot((p.x - x.c.x) / x.r, (p.y - x.c.y) / (x.r * o.squash), (p.z - x.c.z) / x.r) < 0.72)) continue;
      // leaves lie over the bough like shingles, drooping, so it is covered from every side
      dir.set(rng() - 0.5, rng() - 0.75, rng() - 0.5).normalize().addScaledVector(d, -dir.dot(d)).addScaledVector(d, (0.1 + rng() * 0.35) * lift).normalize();
      side.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.8).add(d).cross(dir).normalize();
      const up = THREE.MathUtils.clamp(0.5 + h * 0.4 + (p.y - b.c.y) / (b.r * 4) + (rng() - 0.5) * 0.35, 0, 1);
      base.copy(g.dark).lerp(g.mid, up);
      tip.copy(g.mid).lerp(g.light, up);
      leaves.leaf(p, dir, side, o.len * (0.8 + rng() * 0.4), o.wide * (0.85 + rng() * 0.3), n, base, tip, i % 3 === 1 ? "fine" : i % 3 === 0 && o.detail !== 1 ? "caster" : "seen");
      o.each?.(p, d, n, h);
    }
  }
}

/**
 * A kōwhai: stems that fork low and spread, an open crown of separate leafy boughs, and golden flowers hanging
 * from them in spring. Same height and spread as look 1's, so perches and clicks still fit. `far` trees get fewer, larger leaves.
 */
export function leafyKowhai(leaves: LeafBatch, bloom: LeafBatch, st: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number, far: boolean): void {
  leaves.root(y, 0.022); bloom.root(y, 0.03);
  const V = (a: number, b: number, c: number) => new THREE.Vector3(x + a * s, y + b * s, z + c * s);
  const fork = V(0.04, 0.55, 0.02);
  limb(st, V(-0.03, -0.05, 0), fork, 0.17 * s, 0.13 * s);
  st.add(new THREE.IcosahedronGeometry(0.135 * s, 1), BARK, new THREE.Matrix4().setPosition(fork));
  const boughs: Bough[] = [];
  const turn = rng() * 6.28;
  for (let i = 0; i < 6; i++) {
    const a = turn + (i / 6) * Math.PI * 2 + (rng() - 0.5) * 0.5, out = 0.72 + rng() * 0.3;
    boughs.push({ c: V(Math.cos(a) * out, 1.75 + rng() * 0.5, Math.sin(a) * out), r: (0.46 + rng() * 0.16) * s });
  }
  for (let i = 0; i < 3; i++) {
    const a = turn + 0.6 + (i / 3) * Math.PI * 2;
    boughs.push({ c: V(Math.cos(a) * 0.32, 2.45 + rng() * 0.3, Math.sin(a) * 0.32), r: (0.46 + rng() * 0.1) * s });
  }
  // three stems leave the fork; each bough hangs off the nearest
  const stems = [0, 1, 2].map((i) => { const a = turn + (i / 3) * Math.PI * 2 + 0.3; return V(Math.cos(a) * 0.36, 1.35, Math.sin(a) * 0.36); });
  for (const e of stems) limb(st, fork, e, 0.1 * s, 0.07 * s);
  if (!far) for (const b of boughs) {
    const from = stems.reduce((p, q) => (q.distanceTo(b.c) < p.distanceTo(b.c) ? q : p));
    limb(st, from, b.c, 0.06 * s, 0.025 * s);
  }
  const dir = new THREE.Vector3(), side = new THREE.Vector3(), base = new THREE.Color(), k1 = far ? 1.7 : 1;
  crown(leaves, rng, boughs, V(0, 1.7, 0), {
    greens: KOWHAI, squash: 0.74, per: far ? 80 : 230, len: 0.175 * s * k1, wide: 0.083 * s * k1,
    each(p, d, n, h) {
      // flowers hang in small bunches, thickest on the outside of the bough
      if (h < -0.55 || rng() > 0.42) return;
      const c = GOLD[Math.floor(rng() * 3)]!;
      for (let k = 0; k < (far ? 2 : 3); k++) {
        dir.set((rng() - 0.5) * 0.9, -1, (rng() - 0.5) * 0.9).normalize();
        side.set(Math.cos(k * 1.05), 0, Math.sin(k * 1.05));
        const at = p.clone().addScaledVector(d, 0.07 * s).add(new THREE.Vector3((rng() - 0.5) * 0.08 * s, 0.05 * s, (rng() - 0.5) * 0.08 * s));
        bloom.leaf(at, dir, side, (0.15 + rng() * 0.05) * s * k1, 0.085 * s * k1, n, k ? c : base.copy(c).lerp(CALYX, 0.25), c);
      }
    },
  });
}

/** A pōhutukawa: several leaning stems under a broad, low dome of grey-green, with crimson brushes over the top in summer. */
export function leafyPohutukawa(leaves: LeafBatch, bloom: LeafBatch, st: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number, lite: boolean): void {
  leaves.root(y, 0.018); bloom.root(y, 0.02);
  const V = (a: number, b: number, c: number) => new THREE.Vector3(x + a * s, y + b * s, z + c * s);
  const turn = rng() * 6.28, boughs: Bough[] = [];
  const ring = (n: number, out: number, h: number, r: number, off: number): void => {
    for (let i = 0; i < n; i++) {
      const a = turn + off + (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.35, o = out * (0.88 + rng() * 0.24);
      boughs.push({ c: V(Math.cos(a) * o, h + rng() * 0.28, Math.sin(a) * o), r: r * (0.88 + rng() * 0.24) * s });
    }
  };
  ring(8, 1.55, 1.75, 0.74, 0);
  ring(5, 0.8, 2.4, 0.78, 0.4);
  ring(1, 0.05, 2.75, 0.8, 0);
  for (let i = 0; i < 4; i++) {
    const a = turn + (i / 4) * Math.PI * 2 + 0.3, out = 0.95 + rng() * 0.2;
    const knee = V(Math.cos(a) * 0.42, 0.75 + rng() * 0.2, Math.sin(a) * 0.42);
    limb(st, V(Math.cos(a) * 0.1, -0.05, Math.sin(a) * 0.1), knee, 0.2 * s, 0.15 * s, "#8a7a6c");
    limb(st, knee, V(Math.cos(a) * out, 1.75, Math.sin(a) * out), 0.145 * s, 0.07 * s, "#8a7a6c");
  }
  const dir = new THREE.Vector3(), side = new THREE.Vector3();
  crown(leaves, rng, boughs, V(0, 1.2, 0), {
    greens: POHUTUKAWA, squash: 0.68, per: lite ? 80 : 210, len: 0.2 * s, wide: 0.12 * s,
    each(p, d, n, h) {
      // a brush of stamens, standing out from the leaves
      if (h < 0 || rng() > 0.4) return;
      const c = CRIMSON[Math.floor(rng() * 3)]!;
      for (let k = 0; k < 4; k++) {
        dir.set(rng() - 0.5, rng() - 0.3, rng() - 0.5).multiplyScalar(1.5).add(d).normalize();
        side.crossVectors(dir, VIEW).normalize();
        bloom.leaf(p, dir, side, (0.17 + rng() * 0.06) * s, 0.085 * s, n, c, CRIMSON[2]!);
      }
    },
  });
}

/** An arching blade from `p` towards heading `a`, starting at `pitch` and falling by `droop` along its length. */
function blade(leaves: LeafBatch, p: THREE.Vector3, a: number, pitch: number, droop: number, len: number, wide: number, segs: number, g: Greens, light: number, part: "solid" | "caster" = "solid"): void {
  const pts = [p.clone()], widths = [wide * 0.55], cols = [g.dark], n = new THREE.Vector3(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55).normalize();
  const tip = g.mid.clone().lerp(g.light, light);
  for (let i = 1; i <= segs; i++) {
    const t = i / segs, e = pitch - droop * ((i - 0.5) / segs) ** 1.5;
    const q = pts[i - 1]!.clone();
    q.x += Math.cos(a) * Math.cos(e) * (len / segs); q.y += Math.sin(e) * (len / segs); q.z += Math.sin(a) * Math.cos(e) * (len / segs);
    pts.push(q); widths.push(i === segs ? 0 : wide * (1 - t * t * 0.5));
    cols.push(g.dark.clone().lerp(tip, Math.min(1, t * 1.1)));
  }
  // flat side to the camera, so no blade vanishes edge-on
  const side = pts[segs]!.clone().sub(pts[0]!).cross(VIEW).normalize();
  leaves.strip(pts, side, widths, n, cols, part);
}

/** A cabbage tree (tī kōuka): a bare forking trunk, each fork ending in a round head of sword leaves with a drooping skirt. */
export function leafyCabbage(leaves: LeafBatch, st: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number, far: boolean): void {
  leaves.root(y + 1.4 * s, 0.045);
  const V = (a: number, b: number, c: number) => new THREE.Vector3(x + a * s, y + b * s, z + c * s);
  const fork = V(0.03, 1.9, 0), bark = "#a08c76", turn = rng() * 6.28;
  limb(st, V(0, -0.05, 0), fork, 0.17 * s, 0.11 * s, bark);
  for (let i = 0; i < 3; i++) {
    const a = turn + (i / 3) * Math.PI * 2, out = i ? 0.55 : 0.3, head = V(Math.cos(a) * out, 2.75 + (i ? rng() * 0.25 : 0.5), Math.sin(a) * out);
    limb(st, fork, head, 0.085 * s, 0.06 * s, bark);
    const N = far ? 20 : 44;
    for (let k = 0; k < N; k++) {
      const h = 1 - 1.55 * ((k + 0.5) / N), az = k * 2.39996 + rng() * 0.4;
      blade(leaves, head, az, Math.asin(Math.max(-1, h)), 0.45 + rng() * 0.6, (0.72 + rng() * 0.2) * s, (far ? 0.12 : 0.075) * s, far ? 2 : 3, CABBAGE, 0.25 + 0.75 * Math.max(0, h) + (rng() - 0.5) * 0.3, !far && k % 2 ? "caster" : "solid");
    }
  }
}

/** Harakeke (flax): a fan of broad arching blades, and on some clumps a dark flower stalk. */
export function leafyFlax(leaves: LeafBatch, st: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number): void {
  leaves.root(y, 0.075);
  const N = 26, p = new THREE.Vector3();
  for (let k = 0; k < N; k++) {
    const t = k / N, a = k * 2.39996 + rng() * 0.5;
    p.set(x + Math.cos(a) * 0.14 * s, y - 0.03, z + Math.sin(a) * 0.14 * s);
    blade(leaves, p, a, 1.45 - t * 0.6, 0.5 + t * 1.3 + rng() * 0.4, (1.5 - t * 0.25 + rng() * 0.25) * s, 0.115 * s, 4, FLAX, rng());
  }
  if (rng() < 0.5) {
    const a = rng() * 6.28, top = new THREE.Vector3(x + Math.cos(a) * 0.3 * s, y + 2.1 * s, z + Math.sin(a) * 0.3 * s);
    limb(st, p.set(x, y, z), top, 0.03 * s, 0.018 * s, "#6d4a42");
    for (let k = 0; k < 6; k++) {
      const at = new THREE.Vector3(x, y, z).lerp(top, 0.68 + k * 0.062), b = a + (k % 2 ? 1.6 : -1.6);
      limb(st, at, at.clone().add(new THREE.Vector3(Math.cos(b) * 0.14 * s, 0.14 * s, Math.sin(b) * 0.14 * s)), 0.03 * s, 0.045 * s, k % 3 ? "#a8483c" : "#c4693f");
    }
  }
}

/** Toetoe: a fountain of fine leaves with tall cream plumes nodding out of it, all downwind. */
export function leafyToetoe(leaves: LeafBatch, rng: Rng, x: number, y: number, z: number, s: number): void {
  leaves.root(y, 0.07);
  const N = 34, p = new THREE.Vector3();
  for (let k = 0; k < N; k++) {
    const t = k / N, a = k * 2.39996 + rng() * 0.5;
    p.set(x + Math.cos(a) * 0.12 * s, y - 0.03, z + Math.sin(a) * 0.12 * s);
    blade(leaves, p, a, 1.4 - t * 0.5, 1.5 + t * 0.9 + rng() * 0.5, (1.35 + rng() * 0.35) * s, 0.055 * s, 4, TOETOE, rng(), k % 2 ? "caster" : "solid");
  }
  const stalk = greens("#a9a56c", "#c9bd84", "#ddd0a0", "#a9a56c"), n = new THREE.Vector3(0.1, 1, 0.3).normalize(), dir = new THREE.Vector3(), side = new THREE.Vector3(), base = new THREE.Color(), tip = new THREE.Color();
  for (let k = 0; k < 6; k++) {
    const a = k * 2.39996 + rng(), h = (1.75 + rng() * 0.55) * s, foot = new THREE.Vector3(x, y, z);
    const neck = new THREE.Vector3(x + (Math.cos(a) * 0.42 + 0.08) * s, y + h, z + Math.sin(a) * 0.42 * s);
    leaves.strip([foot, neck], side.copy(neck).sub(foot).cross(VIEW).normalize().clone(), [0.035 * s, 0.028 * s], n, [stalk.dark, stalk.light]);
    // the plume: soft tufts up a stem that bends over at the tip
    for (let i = 0; i < 30; i++) {
      const t = i / 29, w = (0.06 + 0.13 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.85))) * s;
      p.set(neck.x + 0.22 * t * t * s, neck.y + (t * 0.78 - t * t * 0.16) * s, neck.z + 0.08 * t * t * s);
      dir.set((rng() - 0.5) * 1.5 + 0.25 + t * 0.4, 0.75 - t * 0.5, (rng() - 0.5) * 1.5).normalize();
      side.crossVectors(dir, VIEW).normalize();
      base.copy(CREAM[0]!).lerp(CREAM[1]!, t); tip.copy(CREAM[1]!).lerp(CREAM[2]!, rng());
      leaves.leaf(p, dir, side, w * 1.7, w * 0.62, n, base, tip, i % 2 ? "caster" : "solid");
    }
  }
}

/** Ponga (silver tree fern): a slim dark trunk, a skirt of dead fronds, and a crown of long arching fronds made of leaflets. */
export function leafyPonga(leaves: LeafBatch, st: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number, far: boolean): void {
  leaves.root(y + 0.9 * s, 0.05);
  const top = new THREE.Vector3(x + (rng() - 0.5) * 0.2 * s, y + 1.85 * s, z + (rng() - 0.5) * 0.2 * s);
  limb(st, new THREE.Vector3(x, y - 0.05, z), top, 0.17 * s, 0.11 * s, "#6b5647");
  const N = far ? 9 : 13, S = far ? 5 : 10;
  const p = new THREE.Vector3(), step = new THREE.Vector3(), out = new THREE.Vector3(), dir = new THREE.Vector3(), n = new THREE.Vector3(), base = new THREE.Color(), tip = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + rng() * 0.3, lift = (i % 2 ? 0.45 : 0.85) + rng() * 0.2, len = (1.45 + rng() * 0.25) * s, tone = 0.3 + rng() * 0.5;
    p.copy(top);
    out.set(-Math.sin(a), 0, Math.cos(a));
    n.set(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize();
    for (let k = 0; k < S; k++) {
      const t = (k + 0.5) / S, e = lift - 1.75 * t;
      step.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      p.addScaledVector(step, len / S);
      // leaflets are longest a third of the way out and sweep towards the tip
      const w = 0.42 * s * Math.min(1, 0.45 + t * 1.8) * (1.08 - t);
      base.copy(PONGA.dark).lerp(PONGA.mid, 0.3 + t * 0.6);
      tip.copy(PONGA.mid).lerp(PONGA.light, tone * (0.5 + t * 0.6));
      for (const sd of [-1, 1]) {
        dir.copy(out).multiplyScalar(sd).addScaledVector(step, 0.45); dir.y -= 0.22; dir.normalize();
        leaves.leaf(p, dir, step, w, (len / S) * 1.15, n, base, tip);
      }
    }
    dir.copy(step);
    leaves.leaf(p, dir, out, 0.2 * s, 0.1 * s, n, PONGA.mid, tip);
  }
  // the skirt of old fronds
  const dead = greens("#7a6047", "#957657", "#b39468", "#7a6047");
  for (let i = 0; i < (far ? 6 : 12); i++) blade(leaves, top, i * 2.39996 + rng(), -0.35 - rng() * 0.4, 0.95, (0.75 + rng() * 0.3) * s, 0.13 * s, 2, dead, rng());
}

/** Native bush: a few broad crowns of one kind of tree. The far slopes get fewer, larger leaves, and lite detail fewer again. */
export function leafyBush(leaves: LeafBatch, rng: Rng, x: number, y: number, z: number, s: number, far: boolean, lite = false): void {
  const len = lite ? 0.4 : far ? 0.34 : 0.25;
  leaves.root(y, 0.016);
  const n = 3 + Math.floor(rng() * 3), boughs: Bough[] = [], turn = rng() * 6.28;
  for (let i = 0; i < n; i++) {
    const r = (0.8 + rng() * 0.45) * s, a = turn + (i / n) * Math.PI * 2, out = (i ? 0.75 + rng() * 0.45 : 0.15) * s;
    boughs.push({ c: new THREE.Vector3(x + Math.cos(a) * out, y + r * 0.8 + (i ? rng() * 0.5 : 0.9 + rng() * 0.7) * s, z + Math.sin(a) * out), r });
  }
  crown(leaves, rng, boughs, new THREE.Vector3(x, y + 0.8 * s, z), { greens: BUSH[Math.floor(rng() * BUSH.length)]!, squash: 0.92, per: lite ? 58 : far ? 130 : 190, len: len * s, wide: len * 0.67 * s, lift: 0.5, fill: 0.84, detail: far || lite ? 1 : 2 });
}

/** One of the shelter belt's tall dark macrocarpas. */
export function leafyShelter(leaves: LeafBatch, rng: Rng, x: number, y: number, z: number, lite: boolean): void {
  leaves.root(y, 0.012);
  const boughs: Bough[] = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6, a = i * 2.39996 + rng(), out = 0.75 * (1 - t);
    boughs.push({ c: new THREE.Vector3(x + Math.cos(a) * out, y + 1.5 + t * 4.2, z + Math.sin(a) * out), r: (1.45 - t * 0.75) * (0.9 + rng() * 0.2) });
  }
  crown(leaves, rng, boughs, new THREE.Vector3(x, y + 2, z), { greens: BUSH[0]!, squash: 0.95, per: lite ? 40 : 130, len: lite ? 0.7 : 0.42, wide: lite ? 0.42 : 0.25, lift: 0.7, fill: 0.82 });
}

const GORSE = greens("#51683c", "#6d8748", "#9aac60", "#4f663b"), BRACKEN = greens("#7d5f3c", "#ab8450", "#d3b176", "#76603f"), NEW_FERN = greens("#6f7440", "#98994f", "#c4ba6c", "#76603f");
const GORSE_FLOWER = ["#e0ac2c", "#f3c93f", "#ffe071"].map((c) => new THREE.Color(c));
/**
 * The two kinds of scrub on unopened land, about the origin: prickly gorse thick with flowers, and bracken. Gorse has
 * no leaves behind, so its instances may turn only a little (`SCRUB_TURN`).
 */
export const SCRUB_TURN = 0.5;
export function leafyScrub(rng: Rng, gorse: boolean, lite: boolean): THREE.BufferGeometry {
  const b = new LeafBatch();
  b.root(0, 0.03);
  if (gorse) {
    const boughs = [[-0.5, 0.42, 0.22, 0.5], [0.12, 0.62, -0.2, 0.62], [0.62, 0.38, 0.2, 0.46], [0.05, 0.3, 0.55, 0.4]].map(([x, y, z, r]) => ({ c: new THREE.Vector3(x, y, z), r: r! }));
    const side = new THREE.Vector3(), up = new THREE.Vector3();
    crown(b, rng, boughs, new THREE.Vector3(0, 0, 0), {
      greens: GORSE, squash: 0.95, per: lite ? 34 : 78, len: lite ? 0.36 : 0.27, wide: lite ? 0.17 : 0.1, lift: 1.5, fill: 0.84, detail: 1,
      each(p, d, n, h) {
        // flowers crowd the tips on the sunny upper side
        if (h < 0.05 || rng() > (lite ? 0.35 : 0.55)) return;
        side.crossVectors(d, VIEW).normalize(); up.crossVectors(side, VIEW).normalize();
        const r = (lite ? 0.15 : 0.1) * (0.8 + rng() * 0.5), c = GORSE_FLOWER[Math.floor(rng() * 2)]!;
        b.leaf(p.clone().addScaledVector(d, 0.07).addScaledVector(up, -r / 2), up, side, r, r * 0.9, n, c, GORSE_FLOWER[2]!, "seen");
      },
    });
  } else {
    const N = lite ? 10 : 20, S = lite ? 4 : 6;
    const p = new THREE.Vector3(), step = new THREE.Vector3(), out = new THREE.Vector3(), dir = new THREE.Vector3(), n = new THREE.Vector3(), base = new THREE.Color(), tip = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = i * 2.39996 + rng() * 0.4, t0 = i / N, g = rng() < 0.22 ? NEW_FERN : BRACKEN, rise = 1.35 - t0 * 0.95, len = 1.05 + rng() * 0.35, tone = 0.3 + rng() * 0.6;
      p.set(Math.cos(a) * 0.35 * t0, 0.05, Math.sin(a) * 0.35 * t0);
      out.set(-Math.sin(a), 0, Math.cos(a));
      n.set(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize();
      for (let k = 0; k < S; k++) {
        const t = (k + 0.5) / S, e = rise - 1.7 * t * t;
        step.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
        p.addScaledVector(step, len / S);
        const w = 0.42 * Math.min(1, 0.35 + t * 2) * (1.1 - t);
        base.copy(g.dark).lerp(g.mid, 0.2 + t * 0.7);
        tip.copy(g.mid).lerp(g.light, tone * (0.4 + t * 0.7));
        for (const sd of [-1, 1]) {
          dir.copy(out).multiplyScalar(sd).addScaledVector(step, 0.5); dir.y -= 0.2; dir.normalize();
          b.leaf(p, dir, step, w, (len / S) * 1.05, n, base, tip, k % 2 ? "seen" : "solid");
        }
      }
    }
  }
  return b.build(Infinity)[0]!;
}

const TUSSOCK = greens("#a08449", "#cba862", "#ecd79c", "#a08449"), RUSH = greens("#66733f", "#8b9654", "#bdb878", "#66733f");
/** A snow-tussock: a fountain of fine straw blades. */
export function leafyTussock(leaves: LeafBatch, rng: Rng, x: number, y: number, z: number, s: number, lite: boolean): void {
  leaves.root(y, 0.08);
  const N = lite ? 16 : 24, p = new THREE.Vector3();
  for (let k = 0; k < N; k++) {
    const t = k / N, a = k * 2.39996 + rng() * 0.5;
    p.set(x + Math.cos(a) * 0.1 * s, y - 0.03, z + Math.sin(a) * 0.1 * s);
    blade(leaves, p, a, 1.45 - t * 0.55, 0.7 + t * 1.1 + rng() * 0.4, (1.05 - t * 0.2 + rng() * 0.2) * s, (lite ? 0.085 : 0.07) * s, 2, TUSSOCK, 0.3 + rng() * 0.7);
  }
}
/** A stand of rushes in wet ground: stiff and upright. */
export function leafyRushes(leaves: LeafBatch, rng: Rng, x: number, y: number, z: number, lite: boolean): void {
  leaves.root(y, 0.05);
  const N = lite ? 12 : 22, p = new THREE.Vector3();
  for (let k = 0; k < N; k++) {
    const a = k * 2.39996 + rng() * 0.5, o = 0.28 * Math.sqrt(k / N);
    p.set(x + Math.cos(a) * o, y - 0.03, z + Math.sin(a) * o);
    blade(leaves, p, a, 1.5 - (k / N) * 0.3, 0.15 + rng() * 0.3, 0.95 + rng() * 0.45, lite ? 0.09 : 0.065, 2, RUSH, rng());
  }
}

const BLOOMS = ["#e8697a", "#f6cf5a", "#b98fd6", "#fbf1e4", "#e98f5f"].map((c) => new THREE.Color(c));
/** A garden shrub in flower; `kind` picks the colour. */
export function leafyShrub(leaves: LeafBatch, rng: Rng, x: number, y: number, z: number, s: number, kind: number): void {
  leaves.root(y, 0.03);
  const boughs = [0, 1, 2].map((i) => ({ c: new THREE.Vector3(x + (i - 1) * 0.3 * s, y + (0.32 + rng() * 0.16) * s, z + (rng() - 0.5) * 0.25 * s), r: (0.36 + rng() * 0.1) * s }));
  const c = BLOOMS[kind % BLOOMS.length]!, light = c.clone().lerp(new THREE.Color("#ffffff"), 0.35), side = new THREE.Vector3(), up = new THREE.Vector3();
  crown(leaves, rng, boughs, new THREE.Vector3(x, y, z), {
    greens: HEDGE, squash: 0.9, per: 60, len: 0.2 * s, wide: 0.1 * s,
    each(p, d, n, h) {
      if (h < -0.1 || rng() > 0.3) return;
      // a round flower facing out: two crossed pairs of petals
      side.crossVectors(d, VIEW).normalize(); up.crossVectors(side, VIEW).normalize();
      const at = p.clone().addScaledVector(d, 0.05 * s), r = 0.15 * s;
      for (const v of [side, up]) leaves.leaf(at.clone().addScaledVector(v, -r / 2), v, v === side ? up : side, r, r * 0.8, n, c, light);
    },
  });
}

/** A clipped hedge along `pts` (x, z), standing on `ground`: a soft-shouldered bank of small leaves. */
export function leafyHedge(leaves: LeafBatch, rng: Rng, pts: readonly (readonly [number, number])[], ground: (x: number, z: number) => number, lite: boolean, h = 1.25): void {
  const at = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3(), d = new THREE.Vector3(), p = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), base = new THREE.Color(), tip = new THREE.Color();
  // the cross-section, foot to foot over the top, as a rounded box
  const section = (f: number, k: number): void => {
    const c = Math.cos(f), s = Math.sin(f);
    d.copy(across).multiplyScalar(c).addScaledVector(UP, Math.max(0, s)).normalize();
    p.copy(at).addScaledVector(across, Math.sign(c) * Math.abs(c) ** 0.45 * 0.56 * k);
    p.y += Math.max(0, s) ** 0.45 * h * k;
  };
  // length round the section, from one foot to the other
  const STEPS = 60, around = [0], last = new THREE.Vector3();
  across.set(1, 0, 0);
  for (let i = 0; i <= STEPS; i++) { section((i / STEPS) * Math.PI, 1); if (i) around.push(around[i - 1]! + p.distanceTo(last)); last.copy(p); }
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i]!, [bx, bz] = pts[i + 1]!, len = Math.hypot(bx - ax, bz - az);
    along.set((bx - ax) / len, 0, (bz - az) / len); across.set(-along.z, 0, along.x);
    const move = (t: number): void => { at.set(ax + along.x * t, 0, az + along.z * t); at.y = ground(at.x, at.z); leaves.root(at.y, 0.012); };
    const n = Math.max(1, Math.round(len / 1.5));
    for (let k = 0; k < n; k++) {
      const row = (t: number): { p: THREE.Vector3; d: THREE.Vector3 }[] => { move(t); return [0, 0.3, 0.7, 1.1, 1.57, 2.04, 2.44, 2.84, Math.PI].map((f) => { section(f, 0.93); return { p: p.clone(), d: d.clone() }; }); };
      const r0 = row((k / n) * len), r1 = row(((k + 1) / n) * len);
      for (let j = 0; j < 8; j++) leaves.quad(r0[j]!.p, r1[j]!.p, r1[j + 1]!.p, r0[j + 1]!.p, r0[j]!.d.clone().add(r0[j + 1]!.d).normalize(), HEDGE.core);
      // the ends are closed by a fan
      for (const [end, r, sg] of [[k === 0, r0, -1], [k === n - 1, r1, 1]] as const) if (end) for (let j = 1; j < 8; j++) leaves.quad(r[0]!.p, r[j]!.p, r[j + 1]!.p, r[0]!.p, along.clone().multiplyScalar(sg), HEDGE.core);
    }
    // as many leaves to the foot and the ends as to the top: the section is walked by length, not by angle
    const per = lite ? 20 : 52, area = around[STEPS]! * len, close = 1.12 * h, count = Math.round((area + 2 * close) * per);
    for (let k = 0; k < count; k++) {
      const t = rng() * len;
      move(t);
      const pick = rng() * (area + 2 * close), end = pick < area ? 0 : pick < area + close ? 1 : -1;
      if (end) {
        move(end > 0 ? len : 0);
        d.copy(along).multiplyScalar(end);
        p.copy(at).addScaledVector(across, (rng() - 0.5) * 1.02).addScaledVector(d, rng() * 0.06); p.y += rng() * h * 0.95;
      } else {
        const want = rng() * around[STEPS]!;
        let q = 1;
        while (q < STEPS && around[q]! < want) q++;
        section(((q - (around[q]! - want) / (around[q]! - around[q - 1]!)) / STEPS) * Math.PI, 0.95 + rng() * 0.1 + Math.sin(t * 2.1) * 0.03);
      }
      if (d.dot(VIEW) < -0.25) continue;
      dir.set(rng() - 0.5, rng() - 0.6, rng() - 0.5).normalize().addScaledVector(d, -dir.dot(d)).addScaledVector(d, 0.15 + rng() * 0.3).normalize();
      side.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(0.7).add(d).cross(dir).normalize();
      const up = THREE.MathUtils.clamp((p.y - at.y) / h * 0.75 + (rng() - 0.35) * 0.45, 0, 1), k1 = lite ? 1.6 : 1;
      base.copy(HEDGE.dark).lerp(HEDGE.mid, up); tip.copy(HEDGE.mid).lerp(HEDGE.light, up);
      leaves.leaf(p, dir, side, (0.19 + rng() * 0.08) * k1, (0.11 + rng() * 0.03) * k1, d, base, tip, k % 3 === 0 ? "caster" : "seen");
    }
  }
}

// ---------------------------------------------------------------- grass and flowers

/** A tuft of tapering blades fanning out from one root, dark at the foot and light at the tip, lit like the ground. */
export function bladeTuft(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (i % 3) * 0.35, lean = 0.1 + ((i * 5) % 7) * 0.028, h = 0.26 + ((i * 4) % 9) * 0.024;
    const x = Math.cos(a) * 0.05, z = Math.sin(a) * 0.05, w = 0.026;
    // blades turn their flat side to the camera's yaw, so none vanish edge-on
    pos.push(x - w * 0.91, 0, z + w * 0.41, x + w * 0.91, 0, z - w * 0.41, x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
    for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
    col.push(0.72, 0.76, 0.7, 0.72, 0.76, 0.7, 1.2, 1.18, 0.98);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** An open daisy or buttercup face, tipped a little towards the sun. */
export function flowerFace(b: GeoBatch, x: number, y: number, z: number, r: number, petal: string, eye: string, rng: Rng): void {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.3) * 0.6, rng() * 6, (rng() - 0.3) * 0.6)), new THREE.Vector3(r, r, r));
  b.add(new THREE.CircleGeometry(1, 6).rotateX(-Math.PI / 2), petal, m);
  b.add(new THREE.CircleGeometry(0.4, 4).rotateX(-Math.PI / 2).translate(0, 0.12, 0), eye, m);
}
