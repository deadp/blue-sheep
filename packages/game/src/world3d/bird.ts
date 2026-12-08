// The native birds on the farm (DESIGN-v3 §8, Phase 9): one small felted figure each, at its own spot (the fantail on the home
// paddock fence, the tūī and kākā in the bush edge, the ruru by the homestead's macrocarpa, the kiwi in the leaf litter, the kea on
// a rock in the high country). Each is one merged, vertex-coloured mesh (one draw call), shown only while the snapshot has it,
// with a little idle life (a bob and a look about). Cosmetic: imports nothing from core.
import * as THREE from "three";
import { GeoBatch, type V3 } from "./builder.js";
import { groundY } from "./valley.js";
import type { BirdKind } from "./types.js";

interface Look { body: string; belly: string; beak: string; size: number; tall?: boolean; ground?: boolean; tuft?: string; fan?: boolean; at: [number, number, number] }

/** Colours, size and where each bird sits (u, v, height above the ground). */
const LOOK: Record<BirdKind, Look> = {
  piwakawaka: { body: "#7a5a44", belly: "#e8c99a", beak: "#2b2622", size: 0.54, fan: true, at: [-20, 9.2, 1.25] },
  tui: { body: "#2c3a3a", belly: "#3d5354", beak: "#1d2222", size: 0.67, tuft: "#ffffff", at: [79.5, -14.5, 3.4] },
  kaka: { body: "#6d5a3c", belly: "#b5643f", beak: "#4a3e36", size: 0.93, at: [84, -9, 4.1] },
  ruru: { body: "#6b5440", belly: "#c9ac80", beak: "#d9c27a", size: 0.74, tall: true, at: [-44, 9.5, 4.2] },
  kiwi: { body: "#7b6650", belly: "#6c5946", beak: "#d6c39a", size: 0.96, ground: true, at: [78.5, -19.5, 0] },
  kea: { body: "#5e7a4a", belly: "#c0563a", beak: "#3e3a34", size: 0.96, at: [-4, 66, 0.9] },
};

function buildBird(k: Look): THREE.BufferGeometry {
  const b = new GeoBatch();
  const s = k.size;
  if (k.ground) {
    // the kiwi: a round body low to the ground, a long thin beak, sturdy legs
    b.ico(k.body, s * 0.55, 1, [0, s * 0.55, 0], [1.25, 0.95, 1]);
    b.ico(k.body, s * 0.22, 1, [s * 0.62, s * 0.78, 0]);
    b.cone(k.beak, s * 0.04, s * 0.75, 5, [s * 1.12, s * 0.62, 0], [0, 0, -Math.PI / 2 - 0.35]);
    for (const z of [-0.12, 0.12]) b.cyl("#c9b68a", s * 0.05, s * 0.05, s * 0.3, 4, [0, s * 0.12, z * s]);
  } else {
    b.ico(k.body, s * 0.42, 1, [0, 0, 0], k.tall ? [0.95, 1.25, 0.95] : [1.3, 0.95, 0.95]);
    b.ico(k.belly, s * 0.3, 1, [s * 0.12, -s * 0.06, 0], k.tall ? [0.9, 1.1, 1] : [1.1, 0.8, 1.02]);
    b.ico(k.body, s * 0.27, 1, [s * (k.tall ? 0.05 : 0.38), s * (k.tall ? 0.5 : 0.28), 0]);
    b.cone(k.beak, s * 0.07, s * 0.2, 4, [s * (k.tall ? 0.28 : 0.68), s * (k.tall ? 0.46 : 0.26), 0], [0, 0, -Math.PI / 2]);
    if (k.tuft) b.ico(k.tuft, s * 0.07, 0, [s * 0.5, s * 0.08, 0]);
    if (k.tall) for (const z of [-0.12, 0.12]) b.ico("#f3d24a", s * 0.06, 0, [s * 0.24, s * 0.56, z * s]); // the ruru's yellow eyes
    // the tail: a fan for the fantail, a wedge for the rest
    if (k.fan) for (let i = -2; i <= 2; i++) b.cone(k.body, s * 0.05, s * 0.55, 3, [-s * 0.55, s * 0.12, i * s * 0.08], [i * 0.25, 0, Math.PI / 2 + 0.5]);
    else b.cone(k.body, s * 0.12, s * 0.42, 4, [-s * 0.5, -s * 0.02, 0], [0, 0, Math.PI / 2 + 0.2]);
  }
  return b.build()!;
}

export interface BirdStats { shown: string[] }

export class NativeBirds {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<BirdKind, THREE.Mesh>();
  private readonly picks = new Map<BirdKind, THREE.Mesh>();
  private readonly mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  private readonly pickGeo = new THREE.SphereGeometry(1, 8, 6);
  private readonly pickMat = new THREE.MeshBasicMaterial({ visible: false });
  private t = 0;

  constructor() {
    this.group.name = "native-birds";
    for (const [id, k] of Object.entries(LOOK) as [BirdKind, Look][]) {
      const m = new THREE.Mesh(buildBird(k), this.mat);
      const [u, v, up] = k.at;
      m.position.set(u, groundY(u, v) + up, -v);
      m.rotation.y = Math.PI * 0.6;
      m.visible = false;
      m.userData = { kind: "bird", id };
      m.castShadow = false;
      // an invisible, roomier pick target (a small bird is hard to hit)
      const pick = new THREE.Mesh(this.pickGeo, this.pickMat);
      pick.scale.setScalar(Math.max(0.7, k.size * 1.4));
      pick.position.y = k.size * 0.3;
      pick.userData = { kind: "bird", id };
      m.add(pick);
      this.group.add(m);
      this.meshes.set(id, m);
      this.picks.set(id, pick);
    }
  }

  /** Show the birds on the farm (the snapshot's list). */
  set(ids: readonly string[]): void {
    for (const [id, m] of this.meshes) m.visible = ids.includes(id);
  }

  /** A bob and a look about; still under reduced motion. Returns whether anything moved. */
  update(dt: number): boolean {
    if (dt <= 0) return false;
    this.t += dt;
    let moved = false;
    for (const [id, m] of this.meshes) {
      if (!m.visible) continue;
      const k = LOOK[id], [u, v, up] = k.at, ph = id.length * 1.7;
      m.position.y = groundY(u, v) + up + Math.max(0, Math.sin(this.t * 2.2 + ph)) * 0.04 * (k.ground ? 0.5 : 1);
      m.rotation.y = Math.PI * 0.6 + Math.sin(this.t * 0.7 + ph) * 0.6;
      moved = true;
    }
    return moved;
  }

  /** A bird's pick target, or null when it isn't shown. */
  pick(id: string): THREE.Mesh | null {
    return this.mesh(id) ? this.picks.get(id as BirdKind) ?? null : null;
  }

  /** A bird's mesh (for focus and screen points), or null. */
  mesh(id: string): THREE.Mesh | null {
    const m = this.meshes.get(id as BirdKind);
    return m && m.visible ? m : null;
  }

  /** Where a bird sits (world), for focus and screen points. */
  top(id: string): THREE.Vector3 | null {
    const m = this.mesh(id);
    return m ? m.position.clone().add(new THREE.Vector3(0, LOOK[id as BirdKind].size * 0.8, 0)) : null;
  }

  stats(): BirdStats { return { shown: [...this.meshes].filter(([, m]) => m.visible).map(([id]) => id) }; }

  dispose(): void {
    for (const m of this.meshes.values()) m.geometry.dispose();
    this.mat.dispose();
    this.pickGeo.dispose();
    this.pickMat.dispose();
  }
}

/** For the type checker: V3 stays imported for the builder's tuples. */
export type { V3 };
