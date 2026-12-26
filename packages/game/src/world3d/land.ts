// Land on the farm: how each piece looks locked or open, and the reveal when one opens (scrub clears, grass greens, the
// fence mends). It moves no camera and no farmer: WorldView does that round it.
import * as THREE from "three";
import type { FarmBuild, Land } from "./farm.js";
import type { Puffs } from "./fx.js";
import { smoothstep as ss } from "./valley.js";
import type { AreaId } from "./types.js";

interface Tuft { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; /** when the sweep from the gate reaches it */ sw: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class LandReveal {
  /** The reveal playing now. */
  running: { id: AreaId; t: number; land: Land } | null = null;
  /** Reveals played, in order (probes). */
  readonly done: AreaId[] = [];

  private readonly zeroM = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001);

  /** `onWalkable`: the new land's fences and gate stand, so the walk grid can take it in. */
  constructor(private readonly farm: FarmBuild, private readonly puffs: Puffs, private readonly container: HTMLElement, private readonly onWalkable: () => void) {}

  /** Grow a piece of land's fittings out of its own ground (their coordinates are the farm's, and the tops lie well above 0). */
  private raise(o: THREE.Mesh, k: number): void {
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    o.scale.set(1, k, 1);
    o.position.y = o.geometry.boundingBox!.min.y * (1 - k);
  }

  /** Show a piece of land fully open or fully locked, at once. */
  show(id: AreaId, open: boolean): void {
    const L = this.farm.lands[id];
    if (!L) return;
    L.scrub.forEach((im, k) => { im.visible = !open; L.scrubM[k]!.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; });
    if (L.tall) { L.tall.visible = !open; L.tallM.forEach((m, i) => L.tall!.setMatrixAt(i, m)); L.tall.instanceMatrix.needsUpdate = true; }
    if (L.short) { L.short.visible = open; L.shortM.forEach((m, i) => L.short!.setMatrixAt(i, m)); L.short.instanceMatrix.needsUpdate = true; }
    if (L.broken) { L.broken.visible = !open; L.broken.scale.y = 1; }
    for (const [im, list] of [[L.posts, L.postsM], [L.rails, L.railsM]] as const) {
      if (!im) continue;
      im.visible = open;
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
    }
    if (L.open) { L.open.visible = open; this.raise(L.open, 1); }
    const arr = this.farm.terrainAttr.array as Float32Array;
    const src = open ? L.to : L.from;
    for (let i = 0; i < L.idx.length; i++) { const j = L.idx[i]!; arr[j] = src[i * 3]!; arr[j + 1] = src[i * 3 + 1]!; arr[j + 2] = src[i * 3 + 2]!; }
    this.farm.terrainAttr.needsUpdate = true;
    if (id === "farbank") {
      this.farm.layers.bridge.visible = open;
      this.farm.layers.bridge.scale.y = 1;
      this.farm.layers.bridgeStumps.visible = !open;
    }
  }

  private cache: { scrub: Tuft[][]; tall: Tuft[]; short: Tuft[] } | null = null;

  /** Opening land: scrub clears in a sweep from the gate, rank grass gives way to lawn, the ground greens, the fence mends. */
  start(id: AreaId): void {
    const L = this.farm.lands[id];
    this.show(id, false);
    const dec = (m: THREE.Matrix4) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); return { p, q, s, sw: L.sweep(p.x, -p.z) }; };
    this.cache = { scrub: L.scrubM.map((list) => list.map(dec)), tall: L.tallM.map(dec), short: L.shortM.map(dec) };
    if (L.short) { L.short.visible = true; for (let i = 0; i < L.shortM.length; i++) L.short.setMatrixAt(i, this.zeroM); L.short.instanceMatrix.needsUpdate = true; }
    for (const im of [L.posts, L.rails]) if (im) { im.visible = true; for (let i = 0; i < im.count; i++) im.setMatrixAt(i, this.zeroM); im.instanceMatrix.needsUpdate = true; }
    if (id === "farbank") { this.farm.layers.bridge.visible = true; this.farm.layers.bridge.scale.y = 0.001; }
    this.running = { id, t: 0, land: L };
    this.container.dataset.reveal = "running";
  }

  /** One step of the reveal; true on the step that finishes it. */
  step(dt: number): boolean {
    const R = this.running;
    if (!R || !this.cache) return false;
    const L = R.land, C = this.cache;
    const t0 = R.t;
    R.t += dt;
    const t = R.t;
    const m = new THREE.Matrix4(), v = new THREE.Vector3();
    const grow = (x: number) => { const c = 1.9, k = clamp(x, 0, 1); return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
    // scrub clears in a sweep away from the gate, with a puff of dust as each clump goes
    L.scrub.forEach((im, k) => {
      C.scrub[k]!.forEach((g, i) => {
        const d = 0.9 + g.sw * 1.5, q = ss(d, d + 0.45, t);
        im.setMatrixAt(i, m.compose(g.p, g.q, v.set(g.s.x * (1 - 0.5 * q), Math.max(0.0001, g.s.y * (1 - q)), g.s.z * (1 - 0.5 * q))));
        if (t0 < d + 0.05 && t >= d + 0.05 && i % 2 === 0) this.puffs.spawn(g.p.x, g.p.z, 3, 1.2);
      });
      im.instanceMatrix.needsUpdate = true;
      if (t > 3) im.visible = false;
    });
    // rank grass shrinks, lawn grows in, and the ground greens behind the sweep
    if (t < 4.6) {
      if (L.tall) { C.tall.forEach((g, i) => { const d = 1.0 + g.sw * 1.5, k = 1 - ss(d, d + 0.5, t); L.tall!.setMatrixAt(i, m.compose(g.p, g.q, v.copy(g.s).multiplyScalar(Math.max(0.0001, k)))); }); L.tall.instanceMatrix.needsUpdate = true; }
      if (L.short) { C.short.forEach((g, i) => { const d = 1.3 + g.sw * 1.5, k = ss(d, d + 0.6, t); L.short!.setMatrixAt(i, m.compose(g.p, g.q, v.copy(g.s).multiplyScalar(Math.max(0.0001, k)))); }); L.short.instanceMatrix.needsUpdate = true; }
      const arr = this.farm.terrainAttr.array as Float32Array;
      for (let i = 0; i < L.idx.length; i++) {
        const d = 1.0 + L.sweep(L.uv[i * 2]!, L.uv[i * 2 + 1]!) * 1.5, k = ss(d, d + 0.7, t), j = L.idx[i]!;
        arr[j] = L.from[i * 3]! + (L.to[i * 3]! - L.from[i * 3]!) * k;
        arr[j + 1] = L.from[i * 3 + 1]! + (L.to[i * 3 + 1]! - L.from[i * 3 + 1]!) * k;
        arr[j + 2] = L.from[i * 3 + 2]! + (L.to[i * 3 + 2]! - L.from[i * 3 + 2]!) * k;
      }
      this.farm.terrainAttr.needsUpdate = true;
    }
    // the old sign and broken fence go; new posts stand up one after another round the paddock
    if (L.broken) { const k = ss(1.1, 1.7, t); L.broken.scale.y = Math.max(0.0001, 1 - k); L.broken.visible = k < 1; }
    const n = L.postsM.length;
    L.postsM.forEach((pm, i) => {
      const d = 1.6 + (i / Math.max(1, n)) * 1.8, k = (t - d) / 0.35;
      const s = Math.max(0.0001, k <= 0 ? 0 : grow(k));
      L.posts?.setMatrixAt(i, m.copy(pm).multiply(new THREE.Matrix4().makeScale(1, s, 1)));
      if (i < L.railsM.length) L.rails?.setMatrixAt(i, m.copy(L.railsM[i]!).multiply(new THREE.Matrix4().makeScale(1, Math.max(0.0001, k <= 0.4 ? 0 : grow((k - 0.4) / 0.8)), 1)));
      if (t0 < d && t >= d && i % 2 === 0) { const p = new THREE.Vector3().setFromMatrixPosition(pm); this.puffs.spawn(p.x, p.z, 2, 0.8); }
    });
    if (L.posts) L.posts.instanceMatrix.needsUpdate = true;
    if (L.rails) L.rails.instanceMatrix.needsUpdate = true;
    if (R.id === "farbank") this.farm.layers.bridge.scale.y = Math.max(0.001, grow((t - 0.5) / 0.8));
    if (R.id === "farbank" && t > 0.6) this.farm.layers.bridgeStumps.visible = false;
    if (L.open) { const k = (t - 3.4) / 0.4; L.open.visible = k > 0; this.raise(L.open, Math.max(0.0001, grow(k))); }
    if (t0 < 3.9 && t >= 3.9) this.onWalkable();
    if (t >= 5.2) {
      this.show(R.id, true);
      this.done.push(R.id);
      this.running = null;
      this.cache = null;
      this.container.dataset.reveal = "done";
      this.onWalkable();
      return true;
    }
    return false;
  }
}
