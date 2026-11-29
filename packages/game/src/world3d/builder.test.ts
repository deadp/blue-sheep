// weldVertices must give exactly what three's mergeVertices gives (it replaces it in smoothGeo for speed).
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { describe, expect, it } from "vitest";
import { GeoBatch, weldVertices } from "./builder.js";
import { mulberry32 } from "./rng.js";

function same(a: THREE.BufferGeometry, b: THREE.BufferGeometry): void {
  expect(Object.keys(a.attributes)).toEqual(Object.keys(b.attributes));
  for (const n of Object.keys(a.attributes)) {
    const x = a.getAttribute(n) as THREE.BufferAttribute, y = b.getAttribute(n) as THREE.BufferAttribute;
    expect(x.itemSize).toBe(y.itemSize);
    expect(x.array.constructor).toBe(y.array.constructor);
    expect(Array.from(x.array)).toEqual(Array.from(y.array));
  }
  expect(Array.from(a.getIndex()!.array)).toEqual(Array.from(b.getIndex()!.array));
}

describe("weldVertices", () => {
  it("matches mergeVertices on merged primitives, extra attributes and values near the tolerance", () => {
    const rng = mulberry32(7);
    const b = new GeoBatch(0.1, rng);
    for (let i = 0; i < 40; i++) {
      const p = [rng() * 20 - 10, rng() * 3, rng() * 20 - 10] as const;
      if (i % 3 === 0) b.ico("#ffffff", 0.3 + rng(), 1 + (i % 2), p, 1, [rng(), rng(), rng()]);
      else if (i % 3 === 1) b.box("#a08070", [1, 0.5, 2], p, [0, rng(), 0]);
      else b.cyl("#557744", 0.2, 0.3, 1.2, 7, p);
    }
    const g = b.build()!;
    g.deleteAttribute("normal");
    // a four-wide extra attribute (like the fleece's aWool) with repeated values
    const n = g.getAttribute("position").count;
    const w = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) w[i] = Math.round(rng() * 3) / 3;
    g.setAttribute("aWool", new THREE.BufferAttribute(w, 4));
    // nudge some positions to sit right at a quantisation edge
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < n; i += 17) pos.setX(i, Math.round(pos.getX(i) * 1e4) / 1e4 + 0.5e-4);
    same(weldVertices(g, 1e-4), mergeVertices(g, 1e-4));
    same(weldVertices(g, 1e-2), mergeVertices(g, 1e-2));
  });

  it("matches mergeVertices on an indexed geometry", () => {
    const g = new THREE.IcosahedronGeometry(1, 3).toNonIndexed();
    const m = mergeVertices(g, 1e-4);
    same(weldVertices(m, 1e-4), mergeVertices(m, 1e-4));
  });
});
