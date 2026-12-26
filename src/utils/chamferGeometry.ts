import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Ensures every vertex normal is finite and unit-length (guarding LatheGeometry pole rings
 * and micro-chamfered sub-parts against degenerate normals in WebGPU/PBR shading).
 */
export function sanitizeCadNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  let norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!norm) {
    geo.computeVertexNormals();
    norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  }
  if (norm) {
    for (let i = 0; i < norm.count; i++) {
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(len) || len < 1e-4) {
        norm.setXYZ(i, 0, 1, 0);
      } else if (Math.abs(len - 1) > 1e-3) {
        norm.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }
    norm.needsUpdate = true;
  }
  return geo;
}

/**
 * Creates a crisp 45° CNC-chamfered (segments=1) or smoothly filleted (segments>=2) box geometry
 * with exact 1:1 outer bounds (`[-w/2, +w/2] x [-h/2, +h/2] x [-d/2, +d/2]`) and safe bevel clamping
 * so tiny sub-parts never self-intersect or create NaN normals.
 * - For `segments === 1`: recomputes crisp flat-faceted 45° machined bevel normals.
 * - For `segments >= 2`: preserves `RoundedBoxGeometry`'s analytical continuous CAD fillet normals
 *   so planar faces stay optically flat while round-over edges roll smoothly into studio softboxes.
 */
export function createChamferedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  bevel?: number,
  segments = 1,
): THREE.BufferGeometry {
  const w = Math.max(0.0004, Math.abs(width));
  const h = Math.max(0.0004, Math.abs(height));
  const d = Math.max(0.0004, Math.abs(depth));
  const minDim = Math.min(w, h, d);
  if (minDim < 0.0012) {
    return new THREE.BoxGeometry(w, h, d);
  }
  const rawBevel = bevel !== undefined ? bevel : Math.min(minDim * 0.09, 0.012);
  const radius = Math.max(0.00025, Math.min(rawBevel, minDim * 0.34));
  const segs = Math.max(1, Math.min(3, Math.round(segments)));
  const geo = new RoundedBoxGeometry(w, h, d, segs, radius);
  if (segs === 1) {
    geo.computeVertexNormals();
  }
  return sanitizeCadNormals(geo);
}

/**
 * Creates a smooth multi-segment round-over edge-beveled box (`segments = 2` default) preserving
 * exact analytical planar-face + circular quarter-round fillet normals for hyper-realistic
 * molded/enamel/stainless home appliances, housings, bezels, and consumer industrial enclosures.
 */
export function createRoundOverBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius?: number,
  segments = 2,
): THREE.BufferGeometry {
  const w = Math.max(0.0004, Math.abs(width));
  const h = Math.max(0.0004, Math.abs(height));
  const d = Math.max(0.0004, Math.abs(depth));
  const minDim = Math.min(w, h, d);
  if (minDim < 0.0016) {
    return new THREE.BoxGeometry(w, h, d);
  }
  const rawRadius = radius !== undefined ? radius : Math.min(minDim * 0.11, 0.015);
  const r = Math.max(0.0003, Math.min(rawRadius, minDim * 0.36));
  const segs = Math.max(2, Math.min(3, Math.round(segments)));
  const geo = new RoundedBoxGeometry(w, h, d, segs, r);
  return sanitizeCadNormals(geo);
}

/**
 * Creates a machined lathe-turned cylinder with 45° chamfered top and bottom rims
 * and optical flat-cap guard rings so metallic barrels, shafts, pulleys, optics, valves,
 * and mechanical collars catch razor-crisp CAD specular edge highlights without cap pillowing.
 */
export function createChamferedCylinderGeometry(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 20,
  chamfer?: number,
): THREE.BufferGeometry {
  const rT = Math.max(0.0005, Math.abs(radiusTop));
  const rB = Math.max(0.0005, Math.abs(radiusBottom));
  const h = Math.max(0.0008, Math.abs(height));
  const minR = Math.min(rT, rB);
  const c = Math.max(
    0.0002,
    Math.min(chamfer ?? Math.min(minR * 0.12, h * 0.12, 0.01), minR * 0.3, h * 0.28),
  );
  const halfH = h * 0.5;
  const segs = Math.max(8, Math.min(48, Math.round(radialSegments)));

  const rBotInner = Math.max(0.0002, rB - c);
  const rTopInner = Math.max(0.0002, rT - c);
  const rBotGuard = Math.max(0.00015, rBotInner * 0.94);
  const rTopGuard = Math.max(0.00015, rTopInner * 0.94);

  const pts = [
    new THREE.Vector2(0.0001, -halfH),
    new THREE.Vector2(rBotGuard, -halfH),
    new THREE.Vector2(rBotInner, -halfH),
    new THREE.Vector2(rB, -halfH + c),
    new THREE.Vector2(rT, halfH - c),
    new THREE.Vector2(rTopInner, halfH),
    new THREE.Vector2(rTopGuard, halfH),
    new THREE.Vector2(0.0001, halfH),
  ];
  const geo = new THREE.LatheGeometry(pts, segs);
  geo.computeVertexNormals();
  return sanitizeCadNormals(geo);
}

/**
 * Creates a smooth quarter-round edge-filleted cylinder (`LatheGeometry` with 3-step circular arc
 * bevels on both top and bottom rims + flat-cap guard rings) for appliance dials, knobs, canisters,
 * portafilters, thermostat bezels, drums, and turned stainless hardware.
 */
export function createRoundOverCylinderGeometry(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 20,
  radius?: number,
): THREE.BufferGeometry {
  const rT = Math.max(0.0005, Math.abs(radiusTop));
  const rB = Math.max(0.0005, Math.abs(radiusBottom));
  const h = Math.max(0.0008, Math.abs(height));
  const minR = Math.min(rT, rB);
  const rc = Math.max(
    0.00025,
    Math.min(radius ?? Math.min(minR * 0.15, h * 0.15, 0.012), minR * 0.34, h * 0.32),
  );
  const halfH = h * 0.5;
  const segs = Math.max(10, Math.min(48, Math.round(radialSegments)));

  const pts: THREE.Vector2[] = [];
  const rBotInner = Math.max(0.0002, rB - rc);
  const rTopInner = Math.max(0.0002, rT - rc);

  // Bottom flat cap + guard ring
  pts.push(new THREE.Vector2(0.0001, -halfH));
  if (rBotInner > 0.0004) {
    pts.push(new THREE.Vector2(Math.max(0.00015, rBotInner * 0.92), -halfH));
  }
  // Bottom quarter-round arc (0° -> 90°)
  const arcSteps = 3;
  for (let k = 0; k <= arcSteps; k++) {
    const a = (k / arcSteps) * (Math.PI * 0.5);
    const rr = Math.max(0.0002, rB - rc + Math.sin(a) * rc);
    const yy = -halfH + rc - Math.cos(a) * rc;
    pts.push(new THREE.Vector2(rr, yy));
  }
  // Top quarter-round arc (0° -> 90°)
  for (let k = 0; k <= arcSteps; k++) {
    const a = (k / arcSteps) * (Math.PI * 0.5);
    const rr = Math.max(0.0002, rT - rc + Math.cos(a) * rc);
    const yy = halfH - rc + Math.sin(a) * rc;
    pts.push(new THREE.Vector2(rr, yy));
  }
  // Top guard ring + center pole
  if (rTopInner > 0.0004) {
    pts.push(new THREE.Vector2(Math.max(0.00015, rTopInner * 0.92), halfH));
  }
  pts.push(new THREE.Vector2(0.0001, halfH));

  const geo = new THREE.LatheGeometry(pts, segs);
  geo.computeVertexNormals();
  return sanitizeCadNormals(geo);
}

/**
 * Builds a rounded-corner chamfered plate/housing extruded along +Z (centered in Z).
 */
export function createRoundedPlateGeometry(
  width: number,
  height: number,
  depth: number,
  cornerRadius?: number,
  bevel?: number,
): THREE.BufferGeometry {
  const w = Math.max(0.002, width);
  const h = Math.max(0.002, height);
  const d = Math.max(0.001, depth);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const r = Math.min(cornerRadius ?? Math.min(w, h) * 0.16, hw * 0.48, hh * 0.48);
  const b = Math.min(bevel ?? Math.min(d * 0.2, r * 0.35), d * 0.35, r * 0.5);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const coreDepth = Math.max(0.0004, d - b * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: b > 0.0002,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -coreDepth * 0.5);
  geo.computeVertexNormals();
  return sanitizeCadNormals(geo);
}

/**
 * Builds a molded crowned/cambered fiberglass roof shell (parabolic arch across X + rounded
 * chamfered side eaves + optional aft central companionway hatch cutout) so yacht coachroofs
 * have authentic smooth marine curvature instead of sharp flat boxes.
 */
export function createCrownedYachtRoofGeometry(
  width: number,
  aftZ: number,
  fwdZ: number,
  thickness: number,
  crownHeight: number,
  eaveDrop: number,
  hatchCutout?: { halfW: number; zEnd: number },
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const xSegs = 20;
  const zSegs = 16;

  // Helper to evaluate the smooth crowned fiberglass roof top height at normalized u in [-1, 1] and v in [0, 1]
  const crownAt = (x: number, z: number): number => {
    const u = Math.max(-1, Math.min(1, x / Math.max(0.001, hw)));
    const v = Math.max(0, Math.min(1, (z - aftZ) / Math.max(0.001, fwdZ - aftZ)));
    // Parabolic transverse deck camber + smooth rolled shoulder edge near |u| > 0.82
    const arch = (1 - u * u) * crownHeight;
    const edgeT = Math.max(0, (Math.abs(u) - 0.82) / 0.18);
    const rolledEave = -(edgeT * edgeT) * eaveDrop;
    // Gentle forward sheer crown taper matching a real cruising yacht coachroof
    const fwdTaper = -Math.pow(Math.max(0, v - 0.62) / 0.38, 1.8) * (crownHeight * 0.55);
    return arch + rolledEave + fwdTaper;
  };

  // Build clean 3-panel crowned roof when an aft hatch cutout is requested:
  // (1) Forward full-width crowned roof ahead of hatchCutout.zEnd
  // (2) Port crowned side cheek alongside the open hatch
  // (3) Starboard crowned side cheek alongside the open hatch
  const makeCrownedPatch = (
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    nx: number,
    nz: number,
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const cols = nx + 1;
    const rows = nz + 1;
    const topCount = cols * rows;

    // Top crowned surface (vertices 0 .. topCount - 1)
    for (let iz = 0; iz <= nz; iz++) {
      const tz = iz / nz;
      const z = zMin + (zMax - zMin) * tz;
      for (let ix = 0; ix <= nx; ix++) {
        const tx = ix / nx;
        const x = xMin + (xMax - xMin) * tx;
        const y = crownAt(x, z);
        positions.push(x, y, z);
        uvs.push((x + hw) / Math.max(0.01, width), (z - aftZ) / Math.max(0.01, fwdZ - aftZ));
      }
    }
    // Bottom interior headliner surface (vertices topCount .. 2*topCount - 1)
    for (let iz = 0; iz <= nz; iz++) {
      const tz = iz / nz;
      const z = zMin + (zMax - zMin) * tz;
      for (let ix = 0; ix <= nx; ix++) {
        const tx = ix / nx;
        const x = xMin + (xMax - xMin) * tx;
        const y = crownAt(x, z) - thickness;
        positions.push(x, y, z);
        uvs.push((x + hw) / Math.max(0.01, width), (z - aftZ) / Math.max(0.01, fwdZ - aftZ));
      }
    }

    // Top surface outward (+Y) winding
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iz * cols + ix;
        const b = a + 1;
        const c = (iz + 1) * cols + ix;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    // Bottom surface outward (-Y) winding
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = topCount + iz * cols + ix;
        const b = a + 1;
        const c = topCount + (iz + 1) * cols + ix;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    // Perimeter skirt walls (exact outward normals on all 4 sides)
    // Aft edge (iz = 0, normal -Z)
    for (let ix = 0; ix < nx; ix++) {
      const t0 = ix;
      const t1 = ix + 1;
      const b0 = topCount + t0;
      const b1 = topCount + t1;
      indices.push(t0, t1, b0, t1, b1, b0);
    }
    // Forward edge (iz = nz, normal +Z)
    for (let ix = 0; ix < nx; ix++) {
      const t0 = nz * cols + ix;
      const t1 = t0 + 1;
      const b0 = topCount + t0;
      const b1 = topCount + t1;
      indices.push(t0, b0, t1, t1, b0, b1);
    }
    // Port edge (ix = 0, normal -X)
    for (let iz = 0; iz < nz; iz++) {
      const t0 = iz * cols;
      const t1 = (iz + 1) * cols;
      const b0 = topCount + t0;
      const b1 = topCount + t1;
      indices.push(t0, b0, t1, t1, b0, b1);
    }
    // Starboard edge (ix = nx, normal +X)
    for (let iz = 0; iz < nz; iz++) {
      const t0 = iz * cols + nx;
      const t1 = (iz + 1) * cols + nx;
      const b0 = topCount + t0;
      const b1 = topCount + t1;
      indices.push(t0, t1, b0, t1, b1, b0);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  };

  if (!hatchCutout || hatchCutout.zEnd <= aftZ + 0.02 || hatchCutout.zEnd >= fwdZ - 0.02) {
    return makeCrownedPatch(-hw, hw, aftZ, fwdZ, xSegs, zSegs);
  }

  const patches = [
    // Forward full-width crowned coachroof
    makeCrownedPatch(-hw, hw, hatchCutout.zEnd, fwdZ, xSegs, Math.max(8, Math.round(zSegs * 0.65))),
    // Port crowned deck beside hatch
    makeCrownedPatch(-hw, -hatchCutout.halfW, aftZ, hatchCutout.zEnd, 6, 8),
    // Starboard crowned deck beside hatch
    makeCrownedPatch(hatchCutout.halfW, hw, aftZ, hatchCutout.zEnd, 6, 8),
  ];

  // Merge the 3 patches cleanly into a single non-indexed BufferGeometry
  let totalVerts = 0;
  const expanded = patches.map((p) => {
    const ni = p.index ? p.toNonIndexed() : p;
    totalVerts += ni.getAttribute('position').count;
    if (ni !== p) p.dispose();
    return ni;
  });
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  let vOff = 0;
  for (const g of expanded) {
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    const u = g.getAttribute('uv') as THREE.BufferAttribute;
    posArr.set(p.array as Float32Array, vOff * 3);
    normArr.set(n.array as Float32Array, vOff * 3);
    uvArr.set(u.array as Float32Array, vOff * 2);
    vOff += p.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return merged;
}
