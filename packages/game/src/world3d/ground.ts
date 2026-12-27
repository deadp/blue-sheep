// Flat marks on the ground: the soft contact shadows under everyone, and the felt ring where you tapped to walk.
import * as THREE from "three";
import { groundY } from "./valley.js";

/** Soft contact shadows under the sheep, dogs and the farmer (one instanced draw; they ground everyone in lite too). */
export class ContactShadows {
  private readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private n = 0;

  constructor(scene: THREE.Scene) {
    const g = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
    const n = g.getAttribute("position").count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const r = Math.hypot(g.getAttribute("position").getX(i), g.getAttribute("position").getZ(i)); const k = 1 - 0.3 * (1 - r) ** 0.8; col[i * 3] = k; col[i * 3 + 1] = k * 1.005; col[i * 3 + 2] = Math.min(1, k * 1.03); }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    this.mesh = new THREE.InstancedMesh(g, m, 96);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.userData.kind = "blobs";
    scene.add(this.mesh);
  }

  /** Each frame: `begin`, a `put` per body, `end`. */
  begin(): void { this.n = 0; }

  put(x: number, z: number, r: number): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.m.makeScale(r, 1, r);
    this.m.setPosition(x, groundY(x, -z) + 0.05, z);
    this.mesh.setMatrixAt(this.n++, this.m);
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** A felt ring where you tapped to walk; it pulses, then fades once the farmer is there. */
export class TapMarker {
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private t = -1;

  constructor(scene: THREE.Scene) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    if (g) {
      g.lineCap = "round";
      g.strokeStyle = "rgba(251,246,236,.95)"; g.lineWidth = 12; g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "rgba(200,110,95,1)"; g.lineWidth = 4; g.setLineDash([9, 7]); g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }

  get visible(): boolean { return this.mesh.visible; }

  show(x: number, z: number): void {
    this.mesh.position.set(x, groundY(x, -z) + 0.08, z);
    this.mesh.visible = true;
    this.t = 0;
  }

  step(dt: number, walking: boolean): void {
    if (!this.mesh.visible) return;
    this.t += dt;
    const s = 1 + Math.sin(this.t * 6) * 0.08;
    this.mesh.scale.set(s, 1, s);
    this.mesh.material.opacity = Math.max(0, 1 - Math.max(0, this.t - 0.8) * 2);
    if (!walking && this.t > 0.4) this.mesh.visible = this.t < 1.3;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
  }
}
