// Still portraits: a sheep, dog or cat drawn once into a square PNG (cards, lists, reports). The live one in the open
// card is portrait.ts. Shares the world's renderer and sheep materials; owns its own little scene and a cache.
import * as THREE from "three";
import { Cat } from "./cat.js";
import { Dog } from "./dog.js";
import { PORTRAIT_BG } from "./palette.js";
import { buildFullRig, buildSheepGeos, disposeGeos, restPose, sheepKey, type SheepMaterials } from "./sheepMesh.js";
import type { PetKind, WorldSheep } from "./types.js";

type Geos = ReturnType<typeof buildSheepGeos>;

export class StillPortraits {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  private readonly ground: THREE.Mesh;
  private readonly targets = new Map<number, THREE.WebGLRenderTarget>();
  private readonly cache = new Map<string, string>();
  private readonly canvas = document.createElement("canvas");

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly mats: SheepMaterials) {
    this.scene.add(new THREE.HemisphereLight("#fffaf0", "#b8a890", 1.6));
    const l = new THREE.DirectionalLight("#fff4e4", 2.2);
    l.position.set(3, 6, 5);
    this.scene.add(l);
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.08, depthWrite: false }));
    this.ground.position.y = 0.01;
    this.scene.add(this.ground);
  }

  /** PNG data URL of a sheep (cached). `drawn` is the flock's own copy of it, whose geometry is reused when it still fits. */
  sheep(sheep: WorldSheep, px: number, drawn?: { key: string; geos: Geos }): string {
    px = clampPx(px);
    const key = `${sheepKey(sheep)}|${sheep.fineness < 21 ? 0 : sheep.fineness < 28 ? 1 : 2}|${px}`;
    const hit = this.cache.get(key);
    if (hit) return hit;

    const reuse = drawn && drawn.key === sheepKey(sheep) ? drawn.geos : null;
    const geos = reuse ?? buildSheepGeos(sheep);
    const faceMat = new THREE.MeshStandardMaterial({ color: geos.parts.face, vertexColors: true, roughness: 0.9, metalness: 0 });
    const full = buildFullRig(geos, sheep, this.mats, faceMat);
    const root = full.rig.root;
    const pose = restPose();
    pose.headYaw = -0.85;
    pose.headPitch = 0.05;
    pose.headRoll = 0.1;
    full.pose(pose);
    root.rotation.y = 0.42;
    this.scene.add(root);
    root.updateMatrixWorld(true);
    const url = this.shoot(root, new THREE.Box3().setFromObject(root), 0.47, PORTRAIT_BG[sheep.family] ?? "#dde8f0", px);
    faceMat.dispose();
    if (!reuse) disposeGeos(geos);
    if (this.cache.size > 300) this.cache.clear();
    this.cache.set(key, url);
    return url;
  }

  /** PNG data URL of one of the farm's dogs or the cat, sitting, on a pastel background (cached). */
  pet(id: PetKind, px: number): string {
    px = clampPx(px);
    const key = `pet:${id}|${px}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const holder = new THREE.Group();
    const pet = id === "cat" ? new Cat(holder, false) : new Dog(holder, false, id);
    pet.posePortrait();
    this.scene.add(holder);
    holder.updateMatrixWorld(true);
    // (measured without its invisible pick box)
    const box = new THREE.Box3();
    holder.traverse((o) => { if ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material).visible !== false) box.expandByObject(o); });
    const url = this.shoot(holder, box, 0.62, id === "cat" ? "#f2e1c8" : id === "maremma" ? "#d6e6d0" : "#cfe0ee", px);
    pet.dispose();
    this.cache.set(key, url);
    return url;
  }

  /** Frame `box`, draw the scene off screen, take `root` out again and return the picture. `fit` is half the view per unit of size. */
  private shoot(root: THREE.Object3D, box: THREE.Box3, fit: number, bg: string, px: number): string {
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const half = Math.max(size.x, size.y * 1.1, size.z) * fit;
    const cam = this.cam;
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half;
    cam.updateProjectionMatrix();
    cam.position.copy(center).add(new THREE.Vector3(0.25, 0.42, 1).normalize().multiplyScalar(20));
    cam.lookAt(center);
    this.ground.scale.set(size.x * 0.6, 1, size.z * 0.7);
    this.ground.position.x = center.x;
    this.ground.position.z = center.z;
    let rt = this.targets.get(px);
    if (!rt) {
      rt = new THREE.WebGLRenderTarget(px, px, { samples: 4 });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      this.targets.set(px, rt);
    }
    this.scene.background = new THREE.Color(bg);
    const r = this.renderer, prev = r.getRenderTarget(), prevShadow = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(rt);
    r.render(this.scene, cam);
    const buf = new Uint8Array(px * px * 4);
    r.readRenderTargetPixels(rt, 0, 0, px, px, buf);
    r.setRenderTarget(prev);
    r.shadowMap.autoUpdate = prevShadow;
    this.scene.remove(root);
    const c = this.canvas;
    if (c.width !== px || c.height !== px) { c.width = px; c.height = px; }
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(px, px);
    const row = px * 4;
    for (let y = 0; y < px; y++) img.data.set(buf.subarray((px - 1 - y) * row, (px - y) * row), y * row);
    ctx.putImageData(img, 0, 0);
    return c.toDataURL("image/png");
  }

  dispose(): void {
    for (const rt of this.targets.values()) rt.dispose();
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
  }
}

const clampPx = (px: number) => Math.max(16, Math.min(512, Math.round(px)));
