// The dressing pass's ground rules (DESIGN-v3 §15 item 27): the farm floor rolls only gently, stays flat under
// buildings and pens (props there were built at y = 0), and the paddock's obstacles leave the gate and the flock
// room to move.
import { describe, expect, it } from "vitest";
import { AREAS, FLAT_RECTS, HIGH_SHELF, HOTSPOT_DEF, OBSTACLES, SOLIDS, ZONES, groundY, softRect, swell, toRect, type Rect } from "./valley.js";

describe("the rolling farm floor", () => {
  it("is flat (within 2 cm) inside every flat rectangle", () => {
    for (const r of FLAT_RECTS) {
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
        // 1.6 units in from the edges (the swell blends back in over 3.2 units round each)
        const u = r[0] + 1.6 + ((r[1] - r[0] - 3.2) * i) / 8, v = r[2] + 1.6 + ((r[3] - r[2] - 3.2) * j) / 8;
        expect(Math.abs(swell(u, v)), `swell at ${u.toFixed(1)}, ${v.toFixed(1)}`).toBeLessThan(0.02);
      }
    }
  });
  it("rolls gently in the home paddock: under 0.8 high and slopes under 0.25", () => {
    const [u0, u1, v0, v1] = AREAS.home.rect;
    let lo = Infinity, hi = -Infinity, steep = 0;
    for (let u = u0; u <= u1; u += 0.5) for (let v = v0; v <= v1; v += 0.5) {
      const h = groundY(u, v);
      lo = Math.min(lo, h); hi = Math.max(hi, h);
      steep = Math.max(steep, Math.abs(groundY(u + 0.25, v) - h) / 0.25, Math.abs(groundY(u, v + 0.25) - h) / 0.25);
    }
    expect(hi).toBeLessThan(0.8);
    expect(lo).toBeGreaterThan(-0.8);
    expect(hi - lo, "it does roll").toBeGreaterThan(0.15);
    expect(steep).toBeLessThan(0.25);
  });
});

describe("paddock obstacles", () => {
  it("sit inside the home paddock, clear of its gate and of each other", () => {
    const [u0, u1, v0, v1] = AREAS.home.rect;
    const gate: [number, number] = [u1, AREAS.home.gate.at];
    for (const [u, v, r] of OBSTACLES) {
      expect(u - r > u0 && u + r < u1 && v - r > v0 && v + r < v1, `obstacle at ${u}, ${v} inside the paddock`).toBe(true);
      expect(Math.hypot(u - gate[0], v - gate[1]), `obstacle at ${u}, ${v} clear of the gate`).toBeGreaterThan(r + 2.5);
    }
    // together they take a small share of the paddock
    const area = OBSTACLES.reduce((a, [, , r]) => a + Math.PI * r * r, 0);
    expect(area / ((u1 - u0) * (v1 - v0))).toBeLessThan(0.06);
  });
  it("new props' solids stay out of the paddocks", () => {
    for (const s of SOLIDS) for (const id of ["home", "flats"] as const) {
      const cu = (s[0] + s[1]) / 2, cv = (s[2] + s[3]) / 2;
      expect(softRect(cu, cv, AREAS[id].rect, 0.01), `solid ${s.join(",")} not in ${id}`).toBeLessThan(0.5);
    }
  });
});

describe("zones and hotspots (DESIGN-v3 Phase 8)", () => {
  const ZONE_AREA = { paddock: "home", paddock2: "flats", meadow: "farbank", hill: "terraces", high: "high" } as const;
  const inside = (a: Rect, b: Rect) => a.x0 >= b.x0 - 1e-9 && a.x1 <= b.x1 + 1e-9 && a.z0 >= b.z0 - 1e-9 && a.z1 <= b.z1 + 1e-9;
  const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
  it("each land zone lies inside its area, and no two zones overlap", () => {
    for (const [z, area] of Object.entries(ZONE_AREA)) expect(inside(ZONES[z as keyof typeof ZONE_AREA], toRect(AREAS[area].rect)), z).toBe(true);
    const ids = Object.keys(ZONES) as (keyof typeof ZONES)[];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) expect(overlap(ZONES[ids[i]!], ZONES[ids[j]!]), `${ids[i]} / ${ids[j]}`).toBe(false);
  });
  it("the land zones hold their flocks with room to move (at least 4 square units a sheep)", () => {
    // The controller fills the home paddock first (all of a flock of up to 24, the largest chapter cap, while no other land is
    // open; PADDOCK_ROOM 10 once the flats are), then the flats (FLATS_ROOM 8), then the far bank (the rest of a cap of 34 = 16,
    // or FARBANK_ROOM 12 once the terraces are open), the terraces (the rest of 40 = 10, or HILL_ROOM 8), the high country (48 - 38).
    const room = (r: Rect) => (r.x1 - r.x0) * (r.z1 - r.z0);
    expect(room(ZONES.paddock) / 24).toBeGreaterThanOrEqual(4);
    expect(room(ZONES.paddock2) / 8).toBeGreaterThanOrEqual(4);
    expect(room(ZONES.meadow) / 16).toBeGreaterThanOrEqual(4);
    expect(room(ZONES.hill) / 10).toBeGreaterThanOrEqual(4);
    expect(room(ZONES.high) / 10).toBeGreaterThanOrEqual(4);
  });
  it("no two hotspots' pick boxes overlap on the ground", () => {
    const box = (h: keyof typeof HOTSPOT_DEF): Rect => { const d = HOTSPOT_DEF[h]; return { x0: d.pickPos[0] - d.pickSize[0] / 2, x1: d.pickPos[0] + d.pickSize[0] / 2, z0: d.pickPos[2] - d.pickSize[2] / 2, z1: d.pickPos[2] + d.pickSize[2] / 2 }; };
    const ids = Object.keys(HOTSPOT_DEF) as (keyof typeof HOTSPOT_DEF)[];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) expect(overlap(box(ids[i]!), box(ids[j]!)), `${ids[i]} / ${ids[j]}`).toBe(false);
  });
});

describe("the high country (Phase 8)", () => {
  it("is a gentle shelf: slopes under 0.25 and within a metre of its height, inside its fence", () => {
    const [u0, u1, v0, v1] = AREAS.high.rect;
    let steep = 0, off = 0;
    for (let u = u0 + 2; u <= u1 - 2; u += 0.5) for (let v = v0 + 2; v <= v1 - 2; v += 0.5) {
      const h = groundY(u, v);
      off = Math.max(off, Math.abs(h - HIGH_SHELF));
      steep = Math.max(steep, Math.abs(groundY(u + 0.25, v) - h) / 0.25, Math.abs(groundY(u, v + 0.25) - h) / 0.25);
    }
    expect(steep).toBeLessThan(0.25);
    expect(off).toBeLessThan(1);
  });
});
