// The sky behind the farm (a gradient, with stars at night) and what falls through the air: petals, leaves, snow.
import * as THREE from "three";
import { mulberry32 } from "./rng.js";

export class Sky {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas = document.createElement("canvas");
  private readonly stars: [number, number, number][] = [];

  constructor(seed: number) {
    this.canvas.width = 1024;
    this.canvas.height = 512;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const rng = mulberry32(seed ^ 0x51a7);
    for (let i = 0; i < 160; i++) this.stars.push([rng() * 1024, rng() * 330, 0.6 + rng() * 0.9]);
  }

  /** `n` is how far into the night it is (0..1). */
  draw(top: THREE.Color, bottom: THREE.Color, n: number): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, `#${top.getHexString(THREE.SRGBColorSpace)}`);
    g.addColorStop(1, `#${bottom.getHexString(THREE.SRGBColorSpace)}`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 512);
    if (n > 0.02) {
      ctx.fillStyle = `rgba(255, 250, 225, ${(n * 0.9).toFixed(3)})`;
      for (const [x, y, r] of this.stars) ctx.fillRect(x, y, r, r * 1.6);
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void { this.texture.dispose(); }
}

export class Falling {
  private mesh: THREE.InstancedMesh | null = null;
  /** per particle: x, y, z, fall speed, sway phase, spin */
  private data = new Float32Array(0);
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3(1, 1, 1);

  constructor(private readonly scene: THREE.Scene, private readonly seed: number) {}

  /** This season's colours (none = clear air), placed round (cx, cz) at once. */
  set(cols: string[], season: number, time: number, cx: number, cz: number): void {
    this.dispose();
    if (!cols.length) return;
    const snow = season === 3;
    const n = snow ? 160 : season === 2 ? 60 : 44;
    const geo = snow ? new THREE.OctahedronGeometry(0.09, 0) : new THREE.PlaneGeometry(0.28, 0.19);
    const mat = snow
      ? new THREE.MeshBasicMaterial({ color: "#ffffff" })
      : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false;
    const rng = mulberry32(this.seed * 31 + season);
    const c = new THREE.Color();
    const D = (this.data = new Float32Array(n * 6));
    for (let i = 0; i < n; i++) {
      c.set(cols[i % cols.length]!);
      mesh.setColorAt(i, c);
      const o = i * 6;
      D[o] = (rng() - 0.5) * 70;
      D[o + 1] = rng() * 9;
      D[o + 2] = (rng() - 0.5) * 60;
      D[o + 3] = snow ? 0.7 + rng() * 0.5 : 0.35 + rng() * 0.35;
      D[o + 4] = rng() * 10;
      D[o + 5] = 0.5 + rng() * 2;
    }
    this.mesh = mesh;
    this.scene.add(mesh);
    this.step(0, time, cx, cz);
  }

  step(dt: number, time: number, cx: number, cz: number): void {
    const mesh = this.mesh;
    if (!mesh) return;
    const D = this.data;
    for (let i = 0; i < mesh.count; i++) {
      const o = i * 6;
      D[o + 1]! -= D[o + 3]! * dt;
      if (D[o + 1]! < 0) D[o + 1] = 9;
      const ph = D[o + 4]! + time * 0.9;
      this.p.set(cx + D[o]! + Math.sin(ph) * 0.6, D[o + 1]!, cz + D[o + 2]! + Math.cos(ph * 0.7) * 0.4);
      this.e.set(ph * D[o + 5]!, ph * 0.5, ph * 0.3);
      this.q.setFromEuler(this.e);
      this.m.compose(this.p, this.q, this.s);
      mesh.setMatrixAt(i, this.m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    if (!this.mesh) return;
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh = null;
  }
}
