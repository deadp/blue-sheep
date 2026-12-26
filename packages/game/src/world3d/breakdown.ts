// What a view draws, by kind, for the perf budget (probes and the dev harness; no part of the game calls it).
import * as THREE from "three";
import { DRAWN_BACK, type LeafRuns } from "./look.js";

export type Breakdown = Record<string, { calls: number; tris: number; shadowCalls: number; shadowTris: number }>;

/** Meshes and triangles the camera (and the sun's shadow camera) would draw, per `userData.kind` (or material/geometry type). */
export function drawBreakdown(scene: THREE.Scene, camera: THREE.Camera, sun: THREE.DirectionalLight, shadows: boolean): Breakdown {
  const out: Breakdown = {};
  const fr = new THREE.Frustum(), sfr = new THREE.Frustum();
  camera.updateMatrixWorld();
  fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const sc = sun.shadow.camera;
  sc.updateMatrixWorld();
  sfr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse));
  const seen = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false; return true; };
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !seen(m)) return;
    const mat = m.material as THREE.Material;
    if (!mat.visible) return;
    const g = m.geometry;
    const tri = (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    const inst = (m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1;
    if (!inst) return;
    const im = m as unknown as THREE.InstancedMesh;
    if (im.isInstancedMesh && !im.boundingSphere) im.computeBoundingSphere();
    if (!g.boundingSphere) g.computeBoundingSphere();
    const cull = m.frustumCulled;
    const sph = (im.isInstancedMesh ? im.boundingSphere! : g.boundingSphere!).clone().applyMatrix4(m.matrixWorld);
    const inMain = !cull || fr.intersectsSphere(sph);
    const inShadow = shadows && m.castShadow && (!cull || sfr.intersectsSphere(sph));
    if (!inMain && !inShadow) return;
    let k = (m.userData.kind as string | undefined) ?? "";
    for (let p: THREE.Object3D | null = m.parent; !k && p; p = p.parent) k = (p.userData.kind as string | undefined) ?? "";
    if (!k) k = m.name || `${mat.type}`;
    const r = (out[k] ??= { calls: 0, tris: 0, shadowCalls: 0, shadowTris: 0 });
    if (inMain) { r.calls++; const s = g.userData as Partial<LeafRuns>; r.tris += ((DRAWN_BACK.on ? s.far : undefined) ?? tri * 3) / 3 * inst - (s.seen ?? 0) / 3 * inst; }
    if (inShadow) { r.shadowCalls++; r.shadowTris += ((g.userData as Partial<LeafRuns>)[DRAWN_BACK.on ? "farCasters" : "casters"] ?? tri * 3) / 3 * inst; }
  });
  return out;
}
