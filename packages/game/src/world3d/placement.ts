// Where sheep stand: a free spot in a zone, and keeping the flock from overlapping. No drawing and no state of its own.
import type { Ent } from "./behave.js";
import { ZONES, type Rect } from "./farm.js";
import { hashString, mulberry32 } from "./rng.js";
import { OBSTACLES } from "./valley.js";
import type { Zone } from "./types.js";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** A zone shrunk by `r` on every side (never past its middle). */
export function insetRect(zone: Zone, r: number): Rect {
  const z = ZONES[zone];
  const cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2;
  return {
    x0: Math.min(cx, z.x0 + r), x1: Math.max(cx, z.x1 - r),
    z0: Math.min(cz, z.z0 + r), z1: Math.max(cz, z.z1 - r),
  };
}

/** Best-candidate spot in a zone: far from the sheep already there. Deterministic per id. */
export function findSpot(zone: Zone, id: string, self: Ent, flock: Iterable<Ent>, seed: number): [number, number] {
  const r = insetRect(zone, self.radius);
  const rng = mulberry32(hashString(id) ^ (seed * 7919) ^ hashString(zone));
  const others: Ent[] = [];
  for (const e of flock) if (e !== self && e.zone === zone && e.removing < 0) others.push(e);
  let best: [number, number] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
  let bestD = -Infinity;
  for (let i = 0; i < 24; i++) {
    const x = r.x0 + (r.x1 - r.x0) * rng();
    const z = r.z0 + (r.z1 - r.z0) * rng();
    let d = Infinity;
    for (const o of others) d = Math.min(d, Math.hypot(o.x - x, o.z - z) - o.radius - self.radius);
    if (zone === "paddock") for (const [ou, ov, orad] of OBSTACLES) d = Math.min(d, Math.hypot(ou - x, -ov - z) - orad - self.radius);
    if (d > bestD) { bestD = d; best = [x, z]; }
  }
  return best;
}

/** One step of pushing apart: sheep from each other, from the farmer (null = he isn't walking) and from what stands in the paddock. */
export function separate(list: Ent[], farmer: { x: number; z: number } | null): void {
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j]!;
      if (a.zone !== b.zone) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const min = (a.radius + b.radius) * (a.nuzzle === b ? 0.8 : 1);
      if (d >= min) continue;
      const push = (min - d) * 0.5 * 0.5;
      const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
      a.x -= nx * push; a.z -= nz * push;
      b.x += nx * push; b.z += nz * push;
    }
  }
  const F = farmer;
  for (const e of list) {
    if (F) {
      const dx = e.x - F.x, dz = e.z - F.z, d = Math.hypot(dx, dz), min = e.radius + 0.55;
      if (d < min && d > 1e-4) { e.x = F.x + (dx / d) * min; e.z = F.z + (dz / d) * min; }
    }
    // the flock walks round the shade tree, the trough, the rocks and the bale in the home paddock
    if (e.zone === "paddock") for (const [ou, ov, orad] of OBSTACLES) {
      const dx = e.x - ou, dz = e.z + ov, d = Math.hypot(dx, dz), min = orad + e.radius * 0.8;
      if (d < min) { const k = d > 1e-4 ? min / d : 0; e.x = d > 1e-4 ? ou + dx * k : ou + min; e.z = d > 1e-4 ? -ov + dz * k : -ov; }
    }
    const r = insetRect(e.zone, e.radius);
    e.x = clamp(e.x, r.x0, r.x1);
    e.z = clamp(e.z, r.z0, r.z1);
  }
}
