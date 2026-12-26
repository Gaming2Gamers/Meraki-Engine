import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { foleySynth } from '../../audio/foleySynth';
import { tagInteractivePart } from '../../export/elysiumSchema';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  LivestockHorseOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  applyTaubinRingGridSmoothing,
  computeNeckPoseTargets,
  computeSeamWeldedRingGridNormals,
  createNeckPhysicsState,
  evaluateNeckMuscleDeformation,
  evaluateNeckSpineFrame,
  HORSE_ANATOMY_METRICS,
  HORSE_BREED_ORDER,
  HORSE_BREEDS,
  HORSE_GAIT_LABELS,
  HORSE_GAIT_ORDER,
  HorseBreedId,
  HorseBreedSpec,
  HorseGaitId,
  NeckPhysicsState,
  sampleHorseGaitPose,
  smootherstep01,
  solveHorseLegIk,
  stepNeckPhysics,
} from './horseMath';

function ensureUnitNormals(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const nAttr = g.getAttribute('normal');
  const pAttr = g.getAttribute('position');
  if (nAttr && pAttr) {
    for (let i = 0; i < nAttr.count; i++) {
      const nx = nAttr.getX(i);
      const ny = nAttr.getY(i);
      const nz = nAttr.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (Number.isFinite(len) && len > 1e-4) {
        nAttr.setXYZ(i, nx / len, ny / len, nz / len);
      } else {
        const px = pAttr.getX(i);
        const py = pAttr.getY(i);
        const pz = pAttr.getZ(i);
        const plen = Math.hypot(px, py, pz);
        if (plen > 1e-4) {
          nAttr.setXYZ(i, px / plen, py / plen, pz / plen);
        } else {
          nAttr.setXYZ(i, 0, 1, 0);
        }
      }
    }
    nAttr.needsUpdate = true;
  }
  return g;
}

function paintGeoColor(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const count = g.getAttribute('position').count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/**
 * Merges organic & hard-surface parts while PRESERVING smooth vertex normals.
 * Computes smooth normals on each indexed geometry BEFORE `.toNonIndexed()`,
 * and never calls `computeVertexNormals()` on the merged non-indexed output.
 */
function mergeSmoothParts(
  geos: THREE.BufferGeometry[],
  disposables: Array<{ dispose: () => void }>,
  keepColors = false,
): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    ensureUnitNormals(g);
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    ensureUnitNormals(nonIdx);
    const count = nonIdx.getAttribute('position').count;
    if (!nonIdx.getAttribute('uv')) {
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (keepColors && !nonIdx.getAttribute('color')) {
      const ones = new Float32Array(count * 3).fill(1);
      nonIdx.setAttribute('color', new THREE.BufferAttribute(ones, 3));
    }
    for (const key of Object.keys(nonIdx.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv' && !(keepColors && key === 'color')) {
        nonIdx.deleteAttribute(key);
      }
    }
    g.dispose();
    return nonIdx;
  });

  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    const fb = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    if (keepColors) paintGeoColor(fb, '#ffffff');
    disposables.push(fb);
    return fb;
  }
  disposables.push(merged);
  return merged;
}

/**
 * Builds a twist-free Parallel-Transport (Bishop) tapered ribbon/strand along a 3D spline.
 * Used for flowing equine mane, forelock, tail locks, bridle straps, and reins.
 */
function buildBishopStrand(
  curve: THREE.CatmullRomCurve3,
  radiusStart: number,
  radiusEnd: number,
  tubularSegs: number,
  radialSegs: number,
  widthScaleX = 1.0,
  taperPow = 0.72,
): THREE.BufferGeometry {
  const points = curve.getPoints(tubularSegs);
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i <= tubularSegs; i++) {
    tangents.push(curve.getTangent(i / tubularSegs).normalize());
  }

  const upRef = Math.abs(tangents[0].y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3().crossVectors(tangents[0], upRef).normalize();
  const binormal = new THREE.Vector3().crossVectors(tangents[0], normal).normalize();

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const q = new THREE.Quaternion();
  const tmpVec = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    if (i > 0) {
      q.setFromUnitVectors(tangents[i - 1], tangents[i]);
      normal.applyQuaternion(q).normalize();
      tmpVec.copy(tangents[i]).multiplyScalar(normal.dot(tangents[i]));
      normal.sub(tmpVec).normalize();
      binormal.crossVectors(tangents[i], normal).normalize();
    }
    const t = i / tubularSegs;
    const taper = Math.pow(Math.max(0, 1 - t), taperPow);
    const r = Math.max(0.0025, radiusStart * taper + radiusEnd * (1 - taper));
    const p = points[i];

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a) * r * widthScaleX;
      const sa = Math.sin(a) * r;
      positions.push(
        p.x + normal.x * ca + binormal.x * sa,
        p.y + normal.y * ca + binormal.y * sa,
        p.z + normal.z * ca + binormal.z * sa,
      );
      uvs.push(j / radialSegs, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to push a triangle whose geometric normal strictly aligns with `outwardDir`
 * so end-cap fans NEVER invert or show back-face holes.
 */
function pushOrientedTri(
  positions: number[],
  indices: number[],
  i0: number,
  i1: number,
  i2: number,
  outwardDir: THREE.Vector3,
): void {
  const ax = positions[i0 * 3];
  const ay = positions[i0 * 3 + 1];
  const az = positions[i0 * 3 + 2];
  const e1x = positions[i1 * 3] - ax;
  const e1y = positions[i1 * 3 + 1] - ay;
  const e1z = positions[i1 * 3 + 2] - az;
  const e2x = positions[i2 * 3] - ax;
  const e2y = positions[i2 * 3 + 1] - ay;
  const e2z = positions[i2 * 3 + 2] - az;
  const nx = e1y * e2z - e1z * e2y;
  const ny = e1z * e2x - e1x * e2z;
  const nz = e1x * e2y - e1y * e2x;
  if (nx * outwardDir.x + ny * outwardDir.y + nz * outwardDir.z >= 0) {
    indices.push(i0, i1, i2);
  } else {
    indices.push(i0, i2, i1);
  }
}

/** Verifies outward radial winding on the side walls of a lofted mesh and flips side triangles if inverted. */
function enforceOutwardSideWinding(
  geo: THREE.BufferGeometry,
  ringCenters: Array<{ cx: number; cy: number; cz: number }>,
  stride: number,
  sideIndexCount: number,
): void {
  geo.computeVertexNormals();
  const nAttr = geo.getAttribute('normal');
  const pAttr = geo.getAttribute('position');
  let avgDot = 0;
  const nRings = ringCenters.length;
  const sampleCount = Math.min(nRings * stride, pAttr.count);
  for (let i = 0; i < sampleCount; i++) {
    const rIdx = Math.min(nRings - 1, Math.floor(i / stride));
    const r = ringCenters[rIdx];
    const dx = pAttr.getX(i) - r.cx;
    const dy = pAttr.getY(i) - r.cy;
    const dz = pAttr.getZ(i) - r.cz;
    avgDot += dx * nAttr.getX(i) + dy * nAttr.getY(i) + dz * nAttr.getZ(i);
  }
  if (avgDot < 0) {
    const idx = geo.getIndex();
    if (idx) {
      const arr = idx.array as Uint16Array | Uint32Array;
      for (let i = 0; i < sideIndexCount; i += 3) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
      idx.needsUpdate = true;
      geo.computeVertexNormals();
    }
  }
}

interface SpineLoftRing {
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  ryTop: number;
  ryBot: number;
  pitchRad?: number;
  sculpt?: (theta: number, lx: number, ly: number) => { x: number; y: number };
}

/** Catmull-Rom 1D scalar interpolation for silky-smooth subdivided loft profiles. */
function catmull1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/** Blends two SpineLoftRing stations linearly at fraction `t` in [0, 1]. */
function lerpSpineRing(a: SpineLoftRing, b: SpineLoftRing, t: number): SpineLoftRing {
  const sc1 = a.sculpt;
  const sc2 = b.sculpt;
  return {
    cx: a.cx + (b.cx - a.cx) * t,
    cy: a.cy + (b.cy - a.cy) * t,
    cz: a.cz + (b.cz - a.cz) * t,
    rx: Math.max(0.008, a.rx + (b.rx - a.rx) * t),
    ryTop: Math.max(0.008, a.ryTop + (b.ryTop - a.ryTop) * t),
    ryBot: Math.max(0.008, a.ryBot + (b.ryBot - a.ryBot) * t),
    pitchRad: (a.pitchRad ?? 0) + ((b.pitchRad ?? 0) - (a.pitchRad ?? 0)) * t,
    sculpt:
      sc1 || sc2
        ? (theta, lx, ly) => {
            const sa = sc1 ? sc1(theta, lx, ly) : { x: lx, y: ly };
            const sb = sc2 ? sc2(theta, lx, ly) : { x: lx, y: ly };
            return { x: sa.x + (sb.x - sa.x) * t, y: sa.y + (sb.y - sa.y) * t };
          }
        : undefined,
  };
}

/**
 * Procedural Chaikin corner-chamfering on longitudinal loft control rings.
 * Replaces sharp joint transitions (chest-to-neck collar, throatlatch, mandibular jaw angle)
 * with double-beveled G2-smooth chamfer stations while preserving exact endpoints.
 */
function chamferSpineRings(rings: SpineLoftRing[], passes = 1): SpineLoftRing[] {
  let cur = rings;
  for (let p = 0; p < passes; p++) {
    if (cur.length < 3) break;
    const next: SpineLoftRing[] = [cur[0]];
    for (let i = 0; i < cur.length - 1; i++) {
      const a = cur[i];
      const b = cur[i + 1];
      if (i > 0) next.push(lerpSpineRing(a, b, 0.25));
      if (i < cur.length - 2) next.push(lerpSpineRing(a, b, 0.75));
    }
    next.push(cur[cur.length - 1]);
    cur = next;
  }
  return cur;
}

/** Subdivides spine loft rings via Catmull-Rom spline so torso/neck/head have zero polygonal bands. */
function subdivideSpineRings(rings: SpineLoftRing[], subdivs = 2): SpineLoftRing[] {
  if (subdivs <= 1 || rings.length < 3) return rings;
  const out: SpineLoftRing[] = [];
  const n = rings.length;
  for (let i = 0; i < n - 1; i++) {
    const r0 = rings[Math.max(0, i - 1)];
    const r1 = rings[i];
    const r2 = rings[i + 1];
    const r3 = rings[Math.min(n - 1, i + 2)];
    for (let s = 0; s < subdivs; s++) {
      const t = s / subdivs;
      if (s === 0) {
        out.push(r1);
      } else {
        const sc1 = r1.sculpt;
        const sc2 = r2.sculpt;
        out.push({
          cx: catmull1D(r0.cx, r1.cx, r2.cx, r3.cx, t),
          cy: catmull1D(r0.cy, r1.cy, r2.cy, r3.cy, t),
          cz: catmull1D(r0.cz, r1.cz, r2.cz, r3.cz, t),
          rx: Math.max(0.008, catmull1D(r0.rx, r1.rx, r2.rx, r3.rx, t)),
          ryTop: Math.max(0.008, catmull1D(r0.ryTop, r1.ryTop, r2.ryTop, r3.ryTop, t)),
          ryBot: Math.max(0.008, catmull1D(r0.ryBot, r1.ryBot, r2.ryBot, r3.ryBot, t)),
          pitchRad: catmull1D(r0.pitchRad ?? 0, r1.pitchRad ?? 0, r2.pitchRad ?? 0, r3.pitchRad ?? 0, t),
          sculpt:
            sc1 || sc2
              ? (theta, lx, ly) => {
                  const a = sc1 ? sc1(theta, lx, ly) : { x: lx, y: ly };
                  const b = sc2 ? sc2(theta, lx, ly) : { x: lx, y: ly };
                  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
                }
              : undefined,
        });
      }
    }
  }
  out.push(rings[n - 1]);
  return out;
}

interface SpineLoftOptions {
  chamferPasses?: number;
  taubinPasses?: number;
  taubinLambda?: number;
  taubinMu?: number;
}

/**
 * Generates a high-resolution sculpted anatomical spine loft with procedural Chaikin chamfering,
 * Catmull-Rom subdivision, optional volume-preserving Taubin surface smoothing, periodic seam-welded
 * area-weighted vertex normals, and smooth rounded hemispherical pole closures.
 */
function buildSculptedSpineLoft(
  controlRings: SpineLoftRing[],
  radialSegs = 28,
  subdivs = 2,
  opts?: SpineLoftOptions,
): THREE.BufferGeometry {
  const chamfered = opts?.chamferPasses ? chamferSpineRings(controlRings, opts.chamferPasses) : controlRings;
  const rings = subdivideSpineRings(chamfered, subdivs);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const nRings = rings.length;

  for (let i = 0; i < nRings; i++) {
    const ring = rings[i];
    const pitch = ring.pitchRad ?? 0;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const v = i / Math.max(1, nRings - 1);

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      let lx = Math.cos(theta) * ring.rx;
      const s = Math.sin(theta);
      let ly = s >= 0 ? s * ring.ryTop : s * ring.ryBot;
      if (ring.sculpt) {
        const sculpted = ring.sculpt(theta, lx, ly);
        lx = sculpted.x;
        ly = sculpted.y;
      }
      const wy = ring.cy + ly * cp;
      const wz = ring.cz + ly * sp;
      positions.push(ring.cx + lx, wy, wz);
      uvs.push(j / radialSegs, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < nRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, c, b);
      indices.push(a, d, c);
    }
  }
  const sideIndexCount = indices.length;

  // Strictly outward-oriented hemispherical start cap
  const r0 = rings[0];
  const r1 = rings[Math.min(1, nRings - 1)];
  const startOut = new THREE.Vector3(r0.cx - r1.cx, r0.cy - r1.cy, r0.cz - r1.cz);
  if (startOut.lengthSq() < 1e-6) startOut.set(0, 0, -1);
  startOut.normalize();
  const startPolePush = Math.min(0.032, Math.max(r0.rx, r0.ryTop) * 0.55);
  const startCenterIdx = positions.length / 3;
  positions.push(
    r0.cx + startOut.x * startPolePush,
    r0.cy + startOut.y * startPolePush,
    r0.cz + startOut.z * startPolePush,
  );
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) {
    pushOrientedTri(positions, indices, startCenterIdx, j, j + 1, startOut);
  }

  // Strictly outward-oriented hemispherical end cap
  const rn = rings[nRings - 1];
  const rPrev = rings[Math.max(0, nRings - 2)];
  const endOut = new THREE.Vector3(rn.cx - rPrev.cx, rn.cy - rPrev.cy, rn.cz - rPrev.cz);
  if (endOut.lengthSq() < 1e-6) endOut.set(0, 0, 1);
  endOut.normalize();
  const endPolePush = Math.min(0.032, Math.max(rn.rx, rn.ryTop) * 0.55);
  const endCenterIdx = positions.length / 3;
  positions.push(
    rn.cx + endOut.x * endPolePush,
    rn.cy + endOut.y * endPolePush,
    rn.cz + endOut.z * endPolePush,
  );
  uvs.push(0.5, 1);
  const lastOffset = (nRings - 1) * stride;
  for (let j = 0; j < radialSegs; j++) {
    pushOrientedTri(positions, indices, endCenterIdx, lastOffset + j, lastOffset + j + 1, endOut);
  }

  const posArray = new Float32Array(positions);
  if (opts?.taubinPasses && opts.taubinPasses > 0) {
    applyTaubinRingGridSmoothing(
      posArray,
      nRings,
      radialSegs,
      opts.taubinPasses,
      opts.taubinLambda ?? 0.36,
      opts.taubinMu ?? -0.38,
      1,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  enforceOutwardSideWinding(geo, rings, stride, sideIndexCount);

  // Weld periodic UV seam (j = 0 === radialSegs) with area-weighted smooth normals
  const idxAttr = geo.getIndex();
  const normArr = new Float32Array(posArray.length);
  if (idxAttr) {
    computeSeamWeldedRingGridNormals(
      posArray,
      idxAttr.array as Uint16Array | Uint32Array,
      normArr,
      nRings,
      radialSegs,
    );
    geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  }

  geo.userData.loftRings = rings;
  geo.userData.nRings = nRings;
  geo.userData.radialSegs = radialSegs;
  return geo;
}

interface LimbLoftRing {
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  rzFront: number;
  rzBack: number;
  sculpt?: (theta: number, lx: number, lz: number) => { x: number; z: number };
}

interface LimbLoftOptions {
  chamferPasses?: number;
  taubinPasses?: number;
  taubinLambda?: number;
  taubinMu?: number;
  endPinRings?: number;
}

function lerpLimbRing(a: LimbLoftRing, b: LimbLoftRing, t: number): LimbLoftRing {
  const sc1 = a.sculpt;
  const sc2 = b.sculpt;
  return {
    cx: a.cx + (b.cx - a.cx) * t,
    cy: a.cy + (b.cy - a.cy) * t,
    cz: a.cz + (b.cz - a.cz) * t,
    rx: Math.max(0.004, a.rx + (b.rx - a.rx) * t),
    rzFront: Math.max(0.004, a.rzFront + (b.rzFront - a.rzFront) * t),
    rzBack: Math.max(0.004, a.rzBack + (b.rzBack - a.rzBack) * t),
    sculpt:
      sc1 || sc2
        ? (theta, lx, lz) => {
            const sa = sc1 ? sc1(theta, lx, lz) : { x: lx, z: lz };
            const sb = sc2 ? sc2(theta, lx, lz) : { x: lx, z: lz };
            return { x: sa.x + (sb.x - sa.x) * t, z: sa.z + (sb.z - sa.z) * t };
          }
        : undefined,
  };
}

function chamferLimbRings(rings: LimbLoftRing[], passes = 1): LimbLoftRing[] {
  let cur = rings;
  for (let p = 0; p < passes; p++) {
    if (cur.length < 3) break;
    const next: LimbLoftRing[] = [cur[0]];
    for (let i = 0; i < cur.length - 1; i++) {
      const a = cur[i];
      const b = cur[i + 1];
      if (i > 0) next.push(lerpLimbRing(a, b, 0.25));
      if (i < cur.length - 2) next.push(lerpLimbRing(a, b, 0.75));
    }
    next.push(cur[cur.length - 1]);
    cur = next;
  }
  return cur;
}

function subdivideLimbRings(rings: LimbLoftRing[], subdivs = 2): LimbLoftRing[] {
  if (subdivs <= 1 || rings.length < 3) return rings;
  const out: LimbLoftRing[] = [];
  const n = rings.length;
  for (let i = 0; i < n - 1; i++) {
    const r0 = rings[Math.max(0, i - 1)];
    const r1 = rings[i];
    const r2 = rings[i + 1];
    const r3 = rings[Math.min(n - 1, i + 2)];
    for (let s = 0; s < subdivs; s++) {
      const t = s / subdivs;
      if (s === 0) {
        out.push(r1);
      } else {
        const sc1 = r1.sculpt;
        const sc2 = r2.sculpt;
        out.push({
          cx: catmull1D(r0.cx, r1.cx, r2.cx, r3.cx, t),
          cy: r1.cy + (r2.cy - r1.cy) * t,
          cz: catmull1D(r0.cz, r1.cz, r2.cz, r3.cz, t),
          rx: Math.max(0.004, catmull1D(r0.rx, r1.rx, r2.rx, r3.rx, t)),
          rzFront: Math.max(0.004, catmull1D(r0.rzFront, r1.rzFront, r2.rzFront, r3.rzFront, t)),
          rzBack: Math.max(0.004, catmull1D(r0.rzBack, r1.rzBack, r2.rzBack, r3.rzBack, t)),
          sculpt:
            sc1 || sc2
              ? (theta, lx, lz) => {
                  const a = sc1 ? sc1(theta, lx, lz) : { x: lx, z: lz };
                  const b = sc2 ? sc2(theta, lx, lz) : { x: lx, z: lz };
                  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
                }
              : undefined,
        });
      }
    }
  }
  out.push(rings[n - 1]);
  return out;
}

/**
 * Generates a high-resolution vertical sculpted anatomical limb/hoof/ear loft with
 * procedural Chaikin chamfering, Catmull-Rom vertical subdivision, volume-preserving
 * Taubin smoothing, strictly outward-oriented end-cap fans, and periodic seam-welded normals.
 */
function buildSculptedLimbLoft(
  controlRings: LimbLoftRing[],
  radialSegs = 24,
  flatBottomCap = false,
  subdivs = 2,
  opts?: LimbLoftOptions,
): THREE.BufferGeometry {
  const chamfered = opts?.chamferPasses ? chamferLimbRings(controlRings, opts.chamferPasses) : controlRings;
  const rings = subdivideLimbRings(chamfered, subdivs);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const nRings = rings.length;

  for (let i = 0; i < nRings; i++) {
    const ring = rings[i];
    const v = i / Math.max(1, nRings - 1);
    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      let lx = Math.cos(theta) * ring.rx;
      const s = Math.sin(theta);
      let lz = s >= 0 ? s * ring.rzFront : s * ring.rzBack;
      if (ring.sculpt) {
        const sc = ring.sculpt(theta, lx, lz);
        lx = sc.x;
        lz = sc.z;
      }
      positions.push(ring.cx + lx, ring.cy, ring.cz + lz);
      uvs.push(j / radialSegs, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < nRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }
  const sideIndexCount = indices.length;

  // Strictly outward-oriented top cap (+Y or -Y depending on ring direction)
  const rTop = rings[0];
  const rNext = rings[Math.min(1, nRings - 1)];
  const topDir = new THREE.Vector3(0, rTop.cy >= rNext.cy ? 1 : -1, 0);
  const topPush = topDir.y * Math.min(0.024, rTop.rx * 0.45);
  const topCenterIdx = positions.length / 3;
  positions.push(rTop.cx, rTop.cy + topPush, rTop.cz);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) {
    pushOrientedTri(positions, indices, topCenterIdx, j, j + 1, topDir);
  }

  // Strictly outward-oriented bottom cap
  const rBot = rings[nRings - 1];
  const rPrev = rings[Math.max(0, nRings - 2)];
  const botDir = new THREE.Vector3(0, rBot.cy <= rPrev.cy ? -1 : 1, 0);
  const botPush = flatBottomCap ? 0 : botDir.y * Math.min(0.024, rBot.rx * 0.48);
  const botCenterIdx = positions.length / 3;
  positions.push(rBot.cx, rBot.cy + botPush, rBot.cz);
  uvs.push(0.5, 1);
  const lastOffset = (nRings - 1) * stride;
  for (let j = 0; j < radialSegs; j++) {
    pushOrientedTri(positions, indices, botCenterIdx, lastOffset + j, lastOffset + j + 1, botDir);
  }

  const posArray = new Float32Array(positions);
  if (opts?.taubinPasses && opts.taubinPasses > 0) {
    applyTaubinRingGridSmoothing(
      posArray,
      nRings,
      radialSegs,
      opts.taubinPasses,
      opts.taubinLambda ?? 0.34,
      opts.taubinMu ?? -0.36,
      opts.endPinRings ?? 1,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  enforceOutwardSideWinding(geo, rings, stride, sideIndexCount);

  // Weld periodic UV seam (j = 0 === radialSegs) with area-weighted smooth normals so limbs have zero vertical facet seam!
  const idxAttr = geo.getIndex();
  if (idxAttr) {
    const normArr = new Float32Array(posArray.length);
    computeSeamWeldedRingGridNormals(
      posArray,
      idxAttr.array as Uint16Array | Uint32Array,
      normArr,
      nRings,
      radialSegs,
    );
    geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  }
  return geo;
}

/** Evaluates a point sitting snugly on the outer equine barrel/saddle-pad surface. */
function sampleHorseBarrelSurface(
  sideSign: number,
  arcFromTopRad: number,
  z: number,
  bx: number,
  bodyCenterY: number,
  radialOffset: number,
): [number, number, number] {
  // Smooth anatomical spine profile matching the torso loft at z in [-0.30..+0.30]
  const spineY = 1.438 + Math.max(0, z - 0.04) * 0.34 + Math.max(0, -z - 0.14) * 0.11 - bodyCenterY;
  const barrelCenterY = 1.192 - bodyCenterY;
  const rx = (0.264 - Math.abs(z - 0.04) * 0.075) * bx + radialOffset;
  const ry = spineY - barrelCenterY + radialOffset;
  const ang = Math.PI * 0.5 - sideSign * arcFromTopRad;
  return [Math.cos(ang) * rx, barrelCenterY + Math.sin(ang) * ry, z];
}

/**
 * Builds a contoured curved saddle pad shell hugging the exact equine barrel curvature.
 */
function buildContouredSaddlePad(
  bx: number,
  bodyCenterY: number,
  seatZ: number,
  thickness: number,
  halfLenZ: number,
  halfArcRad: number,
  radialSegs = 24,
  lengthSegs = 12,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const samplePadPoint = (uFrac: number, vFrac: number, outer: boolean): [number, number, number] => {
    const z = seatZ - halfLenZ + vFrac * (halfLenZ * 2);
    const arcSigned = (uFrac * 2 - 1) * halfArcRad;
    const [x, y, pz] = sampleHorseBarrelSurface(
      arcSigned >= 0 ? 1 : -1,
      Math.abs(arcSigned),
      z,
      bx,
      bodyCenterY,
      outer ? thickness + 0.005 : 0.005,
    );
    return [x, y, pz];
  };

  const stride = radialSegs + 1;
  for (let i = 0; i <= lengthSegs; i++) {
    const v = i / lengthSegs;
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const [x, y, z] = samplePadPoint(u, v, true);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }
  const innerBase = positions.length / 3;
  for (let i = 0; i <= lengthSegs; i++) {
    const v = i / lengthSegs;
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const [x, y, z] = samplePadPoint(u, v, false);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, c);
      indices.push(a, c, b);

      const ia = innerBase + a;
      const ib = innerBase + b;
      const ic = innerBase + c;
      const id = innerBase + d;
      indices.push(ia, ic, id);
      indices.push(ia, ib, ic);
    }
  }
  for (let j = 0; j < radialSegs; j++) {
    indices.push(j, innerBase + j, innerBase + j + 1);
    indices.push(j, innerBase + j + 1, j + 1);
    const f = lengthSegs * stride + j;
    indices.push(f, f + 1, innerBase + f + 1);
    indices.push(f, innerBase + f + 1, innerBase + f);
  }
  for (let i = 0; i < lengthSegs; i++) {
    const s0 = i * stride;
    const s1 = (i + 1) * stride;
    indices.push(s0, s1, innerBase + s1);
    indices.push(s0, innerBase + s1, innerBase + s0);
    const e0 = i * stride + radialSegs;
    const e1 = (i + 1) * stride + radialSegs;
    indices.push(e0, innerBase + e1, e1);
    indices.push(e0, innerBase + e0, innerBase + e1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek contoured leather saddle flap wrapped DIRECTLY onto the outer curved saddle pad
 * surface (tucked cleanly beneath the saddle seat with zero floating gap or giant shield protrusion!).
 */
function buildFittedSaddleFlap(
  side: 1 | -1,
  bx: number,
  bodyCenterY: number,
  seatZ: number,
): THREE.BufferGeometry {
  const segArc = 12;
  const segZ = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalFlapPt = (uArc: number, vLen: number, outer: boolean): [number, number, number] => {
    // uArc: 0 = tucked cleanly under saddle seat waist (0.34 rad), 1 = lower curved teardrop tip (1.30 rad)
    const arc = 0.34 + uArc * 0.94;
    // Teardrop contour narrows smoothly toward the bottom tip and sweeps slightly forward for the knee roll
    const zSpread = (0.145 * Math.sin(Math.pow(1 - uArc * 0.65, 0.7) * Math.PI * 0.5) + 0.032) * (1 - 0.36 * uArc * uArc);
    const zCenter = seatZ + 0.025 + Math.sin(uArc * Math.PI) * 0.032;
    const z = zCenter + (vLen * 2 - 1) * zSpread;
    // Subtle padded leather knee-roll cushion near the upper-front edge
    const kneeRoll =
      outer
        ? Math.exp(-Math.pow((vLen - 0.80) / 0.16, 2) - Math.pow((uArc - 0.42) / 0.28, 2)) * 0.015
        : 0;
    const radialOff = (outer ? 0.034 : 0.021) + kneeRoll;
    return sampleHorseBarrelSurface(side, arc, z, bx, bodyCenterY, radialOff);
  };

  const stride = segZ + 1;
  for (let i = 0; i <= segArc; i++) {
    const u = i / segArc;
    for (let j = 0; j <= segZ; j++) {
      const v = j / segZ;
      const [x, y, z] = evalFlapPt(u, v, true);
      positions.push(x, y, z);
      uvs.push(v, u);
    }
  }
  const innerBase = positions.length / 3;
  for (let i = 0; i <= segArc; i++) {
    const u = i / segArc;
    for (let j = 0; j <= segZ; j++) {
      const v = j / segZ;
      const [x, y, z] = evalFlapPt(u, v, false);
      positions.push(x, y, z);
      uvs.push(v, u);
    }
  }

  const outDir = new THREE.Vector3(side, 0.15, 0).normalize();
  const inDir = outDir.clone().negate();
  for (let i = 0; i < segArc; i++) {
    for (let j = 0; j < segZ; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      pushOrientedTri(positions, indices, a, b, c, outDir);
      pushOrientedTri(positions, indices, a, c, d, outDir);

      const ia = innerBase + a;
      const ib = innerBase + b;
      const ic = innerBase + c;
      const id = innerBase + d;
      pushOrientedTri(positions, indices, ia, ib, ic, inDir);
      pushOrientedTri(positions, indices, ia, ic, id, inDir);
    }
  }
  // Stitch solid leather perimeter rim
  for (let j = 0; j < segZ; j++) {
    const t0 = j;
    const t1 = j + 1;
    indices.push(t0, t1, innerBase + t1, t0, innerBase + t1, innerBase + t0);
    const b0 = segArc * stride + j;
    const b1 = b0 + 1;
    indices.push(b0, innerBase + b1, b1, b0, innerBase + b0, innerBase + b1);
  }
  for (let i = 0; i < segArc; i++) {
    const l0 = i * stride;
    const l1 = (i + 1) * stride;
    indices.push(l0, innerBase + l1, l1, l0, innerBase + l0, innerBase + l1);
    const r0 = i * stride + segZ;
    const r1 = (i + 1) * stride + segZ;
    indices.push(r0, r1, innerBase + r1, r0, innerBase + r1, innerBase + r0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Deterministic procedural anatomical equine coat CanvasTexture (seamless wrap, guarded for headless Node). */
function createHorseCoatTexture(
  seed: number,
  breed: HorseBreedId,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const spec = HORSE_BREEDS[breed];
  ctx.fillStyle = breed === 'dapple_gray' ? '#959ea9' : spec.coatHex;
  ctx.fillRect(0, 0, size, size);

  // Anatomical counter-shading across circumference u (u=0.25 dorsal spine, u=0.75 shadowed belly, u=0/0.5 flanks)
  const circumGrad = ctx.createLinearGradient(0, 0, size, 0);
  const baseMid = breed === 'dapple_gray' ? '#a8b1bc' : spec.coatHex;
  const shadeMid = breed === 'dapple_gray' ? '#666f7b' : spec.shadeHex;
  circumGrad.addColorStop(0.0, baseMid);
  circumGrad.addColorStop(0.25, shadeMid);
  circumGrad.addColorStop(0.5, baseMid);
  circumGrad.addColorStop(0.75, shadeMid);
  circumGrad.addColorStop(1.0, baseMid);
  ctx.globalAlpha = breed === 'black_arabian' ? 0.56 : breed === 'dapple_gray' ? 0.52 : 0.42;
  ctx.fillStyle = circumGrad;
  ctx.fillRect(0, 0, size, size);

  // Longitudinal regional coat gradient (v=0 posterior/base darker steel or rich mahogany, v=1 anterior shoulder/upper neck luminous)
  if (breed === 'dapple_gray') {
    const axialGrad = ctx.createLinearGradient(0, 0, 0, size);
    axialGrad.addColorStop(0.0, '#6c7582');
    axialGrad.addColorStop(0.45, '#98a1ad');
    axialGrad.addColorStop(0.82, '#cfd6df');
    axialGrad.addColorStop(1.0, '#8d96a3');
    ctx.globalAlpha = 0.44;
    ctx.fillStyle = axialGrad;
    ctx.fillRect(0, 0, size, size);
  }

  // Subtle dorsal eel-stripe & ventral soft shadow for realistic equine depth
  const dorsalGrad = ctx.createLinearGradient(0, 0, size, 0);
  dorsalGrad.addColorStop(0.18, 'rgba(0,0,0,0)');
  dorsalGrad.addColorStop(0.25, shadeMid);
  dorsalGrad.addColorStop(0.32, 'rgba(0,0,0,0)');
  dorsalGrad.addColorStop(0.66, 'rgba(0,0,0,0)');
  dorsalGrad.addColorStop(0.75, shadeMid);
  dorsalGrad.addColorStop(0.84, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.26;
  ctx.fillStyle = dorsalGrad;
  ctx.fillRect(0, 0, size, size);

  // Warm satin flank & shoulder sheen glow bands (seamless at u = 0 === 1)
  const flankGrad = ctx.createLinearGradient(0, 0, size, 0);
  flankGrad.addColorStop(0.0, spec.dappleHex);
  flankGrad.addColorStop(0.17, 'rgba(0,0,0,0)');
  flankGrad.addColorStop(0.33, 'rgba(0,0,0,0)');
  flankGrad.addColorStop(0.5, spec.dappleHex);
  flankGrad.addColorStop(0.67, 'rgba(0,0,0,0)');
  flankGrad.addColorStop(0.83, 'rgba(0,0,0,0)');
  flankGrad.addColorStop(1.0, spec.dappleHex);
  ctx.globalAlpha = breed === 'palomino_quarter' ? 0.38 : breed === 'black_arabian' ? 0.28 : 0.24;
  ctx.fillStyle = flankGrad;
  ctx.fillRect(0, 0, size, size);

  if (breed === 'dapple_gray') {
    // Pass 1: Soft macro steel-slate cloud wash so reticulated webbing varies naturally across hindquarters & barrel
    for (let c = 0; c < 65; c++) {
      const cx = hash01(c * 3, seed + 13) * size;
      const cy = hash01(c * 3 + 1, seed + 17) * size;
      const r = 55 + hash01(c * 3 + 2, seed + 23) * 85;
      const isDarkCloud = hash01(c * 5, seed + 31) > 0.42;
      const tone = isDarkCloud ? '#5c6470' : '#d6dde5';
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const dx = cx + ox;
          const dy = cy + oy;
          if (dx + r < 0 || dx - r > size || dy + r < 0 || dy - r > size) continue;
          const g = ctx.createRadialGradient(dx, dy, r * 0.1, dx, dy, r);
          g.addColorStop(0, tone);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = isDarkCloud ? 0.16 : 0.14;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(dx, dy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Pass 2: Authentic Andalusian irregular multi-lobed star-rosette dapple lace (ZERO stamped bullseye circles!)
    const rosetteCount = 340;
    for (let i = 0; i < rosetteCount; i++) {
      const cx = hash01(i * 4, seed + 41) * size;
      const cy = hash01(i * 4 + 1, seed + 47) * size;
      const baseR = 9 + hash01(i * 4 + 2, seed + 53) * 14;
      const lobeCount = 3 + Math.floor(hash01(i * 4 + 3, seed + 59) * 3); // 3..5 irregular petals
      const baseAng = hash01(i * 7, seed + 61) * Math.PI * 2;
      const bright = hash01(i * 7 + 1, seed + 67) > 0.25 ? '#eef2f7' : '#dce2ea';
      const alpha = 0.14 + hash01(i * 7 + 2, seed + 71) * 0.13;

      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const dx = cx + ox;
          const dy = cy + oy;
          if (dx + baseR * 2.2 < 0 || dx - baseR * 2.2 > size || dy + baseR * 2.2 < 0 || dy - baseR * 2.2 > size) {
            continue;
          }
          for (let l = 0; l < lobeCount; l++) {
            const lAng = baseAng + (l / lobeCount) * Math.PI * 2 + (hash01(i * 11 + l, seed + 73) - 0.5) * 0.7;
            const offDist = baseR * (0.28 + hash01(i * 13 + l, seed + 79) * 0.36);
            const lx = dx + Math.cos(lAng) * offDist;
            const ly = dy + Math.sin(lAng) * offDist * 0.85;
            const lrx = baseR * (0.55 + hash01(i * 17 + l, seed + 83) * 0.45);
            const lry = lrx * (0.58 + hash01(i * 19 + l, seed + 89) * 0.38);
            const g = ctx.createRadialGradient(lx, ly, lrx * 0.08, lx, ly, lrx);
            g.addColorStop(0, bright);
            g.addColorStop(0.52, bright);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.globalAlpha = alpha;
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(lx, ly, lrx, lry, lAng * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  } else {
    // Subtle satin bloom mottling for Bay, Palomino, Black Arabian, and Chestnut Clydesdale
    const bloomCount = 95;
    for (let i = 0; i < bloomCount; i++) {
      const cx = hash01(i * 3, seed + 19) * size;
      const cy = hash01(i * 3 + 1, seed + 29) * size;
      const rx = 26 + hash01(i * 3 + 2, seed + 41) * 38;
      const ry = rx * (0.72 + hash01(i * 5 + 1, seed + 47) * 0.44);
      for (const ox of [-size, 0, size]) {
        const dx = cx + ox;
        if (dx + rx * 1.4 < 0 || dx - rx * 1.4 > size) continue;
        const radGrad = ctx.createRadialGradient(dx, cy, rx * 0.08, dx, cy, rx);
        radGrad.addColorStop(0, spec.dappleHex);
        radGrad.addColorStop(0.52, spec.dappleHex);
        radGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.082;
        ctx.fillStyle = radGrad;
        ctx.beginPath();
        ctx.ellipse(dx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Ultra-fine directional glossy equine coat hair fibers blending dapple & muscle transitions into living fur
  const hairCount = breed === 'dapple_gray' ? 5400 : 3800;
  ctx.lineWidth = 1.05;
  for (let i = 0; i < hairCount; i++) {
    const x = hash01(i * 2, seed + 101) * size;
    const y = hash01(i * 2 + 1, seed + 107) * size;
    const len = 10 + hash01(i * 5, seed + 113) * 20;
    const isHighlight = hash01(i * 9, seed + 137) > (breed === 'dapple_gray' ? 0.48 : 0.60);
    ctx.globalAlpha =
      breed === 'dapple_gray'
        ? isHighlight
          ? 0.14
          : 0.13
        : isHighlight
          ? 0.072
          : breed === 'black_arabian'
            ? 0.14
            : 0.088;
    ctx.strokeStyle = isHighlight
      ? breed === 'dapple_gray'
        ? '#f3f6fa'
        : spec.dappleHex
      : breed === 'dapple_gray'
        ? '#5b6370'
        : spec.shadeHex;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (hash01(i * 7, seed + 131) - 0.5) * 4.2, y + len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  disposables.push(tex);
  return tex;
}

/** Shared grayscale short-hair micro-relief bump texture for equine coat. */
function createCoatBumpTexture(
  seed: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2400; i++) {
    const x = hash01(i * 2, seed + 307) * size;
    const y = hash01(i * 2 + 1, seed + 311) * size;
    const len = 10 + hash01(i * 3, seed + 313) * 18;
    const bright = hash01(i * 4, seed + 317) > 0.5;
    ctx.strokeStyle = bright ? 'rgba(225,225,225,0.20)' : 'rgba(40,40,40,0.20)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 1.1, y + len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  disposables.push(tex);
  return tex;
}

/** Neutral silky directional horsehair strand texture (tinted cleanly by hairMat.color). */
function createHorseHairTexture(
  seed: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 950; i++) {
    const x = hash01(i * 3, seed + 401) * size;
    const w = 0.8 + hash01(i * 3 + 1, seed + 409) * 2.2;
    const tone = Math.round(115 + hash01(i * 3 + 2, seed + 419) * 135);
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
    ctx.fillRect(x, 0, w, size);
  }
  const sheen = ctx.createLinearGradient(0, 0, 0, size);
  sheen.addColorStop(0, 'rgba(0,0,0,0.32)');
  sheen.addColorStop(0.28, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(0.65, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  disposables.push(tex);
  return tex;
}

/** Soulful 256px equine eye texture with warm amber-chestnut iris fibers, horizontal pupil, corpora nigra, and studio catchlights. */
function createHorseEyeTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size * 0.5;
  const cy = size * 0.5;

  // Subtle warm taupe-ivory outer sclera margin (only barely glimpsed at extreme eye corners, natural equine look)
  ctx.fillStyle = '#261b15';
  ctx.fillRect(0, 0, size, size);
  const scleraGrad = ctx.createRadialGradient(cx, cy, 92, cx, cy, 126);
  scleraGrad.addColorStop(0.0, '#1a110c');
  scleraGrad.addColorStop(0.65, '#47382f');
  scleraGrad.addColorStop(1.0, '#2a201b');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Deep limbal ring + rich warm amber-chestnut equine iris
  const irisGrad = ctx.createRadialGradient(cx, cy, 16, cx, cy, 102);
  irisGrad.addColorStop(0.0, '#0d0806');
  irisGrad.addColorStop(0.36, '#482714');
  irisGrad.addColorStop(0.68, '#734121');
  irisGrad.addColorStop(0.86, '#381e10');
  irisGrad.addColorStop(0.96, '#140b07');
  irisGrad.addColorStop(1.0, '#0e0806');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris stroma fibers for close-up portrait realism
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r0 = 28 + (i % 3) * 5;
    const r1 = 88 - (i % 4) * 4;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(156,96,52,0.22)' : 'rgba(22,11,6,0.24)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Horizontal oval equine pupil + subtle upper corpora nigra granulation
  ctx.fillStyle = '#050404';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 52, 23, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx - 8, cy - 17, 14, 7, 0.12, 0, Math.PI * 2);
  ctx.ellipse(cx + 10, cy - 16, 12, 6, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Dual softbox studio corneal catchlights
  ctx.fillStyle = 'rgba(255,252,246,0.74)';
  ctx.beginPath();
  ctx.ellipse(cx - 24, cy - 22, 13, 8, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(235,244,255,0.36)';
  ctx.beginPath();
  ctx.ellipse(cx + 28, cy + 20, 7, 4.5, -0.3, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  return tex;
}

/** Procedural grained saddle-leather texture (neutral warm tone tinted cleanly by leatherMat.color). */
function createSaddleLeatherTexture(
  seed: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#dad4cc';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i++) {
    const x = hash01(i * 3, seed + 503) * size;
    const y = hash01(i * 3 + 1, seed + 509) * size;
    const r = 1.4 + hash01(i * 3 + 2, seed + 521) * 3.2;
    const shade = hash01(i * 5, seed + 523) > 0.5 ? 'rgba(255,250,242,0.14)' : 'rgba(40,28,20,0.16)';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  disposables.push(tex);
  return tex;
}

/** Procedural diamond-quilted equestrian saddle pad texture with contrast border piping. */
function createQuiltedPadTexture(
  blanketHex: string,
  trimHex: string,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = blanketHex;
  ctx.fillRect(0, 0, size, size);

  const step = 28;
  ctx.strokeStyle = 'rgba(0,0,0,0.34)';
  ctx.lineWidth = 1.8;
  for (let k = -size; k <= size * 2; k += step) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k + size, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(k, size);
    ctx.lineTo(k + size, 0);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.0;
  for (let k = -size; k <= size * 2; k += step) {
    ctx.beginPath();
    ctx.moveTo(k + 2, 0);
    ctx.lineTo(k + size + 2, size);
    ctx.stroke();
  }

  ctx.strokeStyle = trimHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, size - 20, size - 20);
  ctx.strokeStyle = 'rgba(15,12,10,0.55)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, size - 5, size - 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  disposables.push(tex);
  return tex;
}

export function buildHorseAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;

  const initialBreedIdx = Math.max(0, Math.min(HORSE_BREED_ORDER.length - 1, Math.round(gp.horseBreed ?? 0)));
  const initialGaitIdx = Math.max(0, Math.min(HORSE_GAIT_ORDER.length - 1, Math.round(gp.horseGait ?? 0)));
  let breedId: HorseBreedId = HORSE_BREED_ORDER[initialBreedIdx];
  let gaitId: HorseGaitId = HORSE_GAIT_ORDER[initialGaitIdx];
  let saddleMounted = (gp.saddleMounted ?? 1) >= 0.5;
  const maneStyleIdx = Math.max(0, Math.min(2, Math.round(gp.maneStyle ?? 0)));
  let userNeckFlexion = Math.max(-1, Math.min(1, gp.neckFlexion ?? 0));
  let userNeckBend = Math.max(-1, Math.min(1, gp.neckBend ?? 0));
  const neckPhys: NeckPhysicsState = createNeckPhysicsState(userNeckFlexion, userNeckBend);

  let happiness01 = 0.86;
  let petsGiven = 0;
  let treatsFed = 0;
  let joyTimer = 0;
  let whinnyTimer = 0;
  let lastEvent = `Ready — ${HORSE_BREEDS[breedId].label} standing square at 1:1 human scale.`;

  const spec = HORSE_BREEDS[breedId];
  const m = HORSE_ANATOMY_METRICS;
  const seed = recipe.seed || 7401;

  const root = new THREE.Group();
  root.name = 'LivestockHorseRoot';

  const coatTexCache = new Map<HorseBreedId, THREE.CanvasTexture | null>();
  const padTexCache = new Map<HorseBreedId, THREE.CanvasTexture | null>();
  const getCoatTex = (id: HorseBreedId): THREE.CanvasTexture | null => {
    if (!coatTexCache.has(id)) {
      coatTexCache.set(id, createHorseCoatTexture(seed, id, disposables));
    }
    return coatTexCache.get(id) ?? null;
  };
  const getPadTex = (id: HorseBreedId): THREE.CanvasTexture | null => {
    if (!padTexCache.has(id)) {
      const bSpec = HORSE_BREEDS[id];
      padTexCache.set(id, createQuiltedPadTexture(bSpec.blanketHex, bSpec.padTrimHex, disposables));
    }
    return padTexCache.get(id) ?? null;
  };

  const coatTex = getCoatTex(breedId);
  const coatBumpTex = createCoatBumpTexture(seed, disposables);
  const hairTex = createHorseHairTexture(seed, disposables);
  const eyeTex = createHorseEyeTexture(disposables);
  const leatherTex = createSaddleLeatherTexture(seed, disposables);
  const padTex = getPadTex(breedId);

  const coatMat = new THREE.MeshStandardMaterial({
    color: coatTex ? 0xffffff : spec.coatHex,
    ...(coatTex ? { map: coatTex } : {}),
    ...(coatBumpTex ? { bumpMap: coatBumpTex, bumpScale: 0.0024 } : {}),
    roughness: breedId === 'black_arabian' ? 0.36 : 0.50,
    metalness: 0.03,
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    ...(coatBumpTex ? { bumpMap: coatBumpTex, bumpScale: 0.0022 } : {}),
    roughness: 0.50,
    metalness: 0.03,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    ...(coatBumpTex ? { bumpMap: coatBumpTex, bumpScale: 0.0018 } : {}),
    roughness: 0.50,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: spec.maneHex,
    ...(hairTex ? { map: hairTex, bumpMap: hairTex, bumpScale: 0.0055 } : {}),
    roughness: 0.58,
    metalness: 0.03,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: eyeTex ? 0xffffff : 0x160f0c,
    ...(eyeTex ? { map: eyeTex } : {}),
    roughness: 0.04,
    metalness: 0.14,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: spec.saddleHex,
    ...(leatherTex ? { map: leatherTex, bumpMap: leatherTex, bumpScale: 0.005 } : {}),
    roughness: 0.40,
    metalness: 0.06,
  });
  const padFabricMat = new THREE.MeshStandardMaterial({
    color: padTex ? 0xffffff : spec.blanketHex,
    ...(padTex ? { map: padTex } : {}),
    roughness: 0.88,
    metalness: 0.0,
  });
  const tackMetalMat = new THREE.MeshStandardMaterial({
    color: spec.metalHex,
    roughness: 0.20,
    metalness: 0.90,
  });
  const bridleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    ...(leatherTex ? { bumpMap: leatherTex, bumpScale: 0.003 } : {}),
    roughness: 0.36,
    metalness: 0.24,
  });
  disposables.push(
    coatMat,
    legMat,
    headMat,
    hairMat,
    eyeMat,
    leatherMat,
    padFabricMat,
    tackMetalMat,
    bridleMat,
  );

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'HorseBodyPivot';
  bodyPivot.position.set(0, m.bodyCenterY, 0);
  tagInteractivePart(bodyPivot, {
    partId: 'horse_body',
    label: 'Equine Torso & Barrel',
    roleSummary: 'Sculpted muscular torso with anatomical withers, croup cleft, deep heart-girth, and athletic flank.',
    materialSpec: spec.label,
    loadOrRatingSpec: `${spec.weightKg} kg live mass`,
    proceduralGeometryNote: 'Catmull-Rom subdivided polar-sculpted spine loft with rounded hemispherical chest & croup domes.',
    realWorldMechanismNote: 'Suspends four 2-bone analytical IK limbs and contoured saddle tack mount.',
  });
  root.add(bodyPivot);

  const bx = spec.bulkX;
  const cp = spec.croupPower;
  const ls = spec.legSlenderness;
  const bodyLocalY = (y: number) => y - m.bodyCenterY;

  // --- 1. Continuous Sculpted Equine Barrel / Torso (C2-continuous anatomical envelopes, zero creases!) ---
  const makeTorsoSculpt = (
    withersW: number,
    croupW: number,
    pectoralW: number,
    shoulderW: number,
    keelPinch: number,
  ) => (theta: number, lx: number, ly: number) => {
    const s = Math.sin(theta);
    const absC = Math.abs(Math.cos(theta));
    let x = lx;
    let y = ly;

    // Smooth ventral keel / sternum taper (-ly = belly)
    const keelW = smootherstep01(-0.22, -0.96, s);
    x *= 1 - keelPinch * keelW;

    // Refined equine withers crest (+ly = dorsal topline)
    if (withersW > 0) {
      const wEnv = smootherstep01(0.18, 0.96, s);
      x *= 1 - 0.38 * withersW * wEnv;
      y += 0.020 * withersW * wEnv * wEnv;
    }

    // Muscular twin gluteal croup & rounded haunch fullness
    if (croupW > 0) {
      const cleftW = smootherstep01(0.50, 0.98, s) * smootherstep01(0.55, 0.05, absC);
      y -= 0.015 * croupW * cleftW;
      const haunchW = Math.exp(-Math.pow((s - 0.18) / 0.44, 2)) * Math.pow(absC, 1.15);
      x *= 1 + 0.115 * croupW * haunchW;
    }

    // Sloping scapula / deltoid shoulder musculature wrapping smoothly into upper forelegs
    if (shoulderW > 0) {
      const shW = Math.exp(-Math.pow((s + 0.08) / 0.42, 2)) * Math.pow(absC, 1.15);
      x *= 1 + 0.092 * shoulderW * shW;
    }

    // Twin superficial pectoral breast swell + central sternal groove (eliminates round cannonball chest!)
    if (pectoralW > 0) {
      const pecLat = Math.exp(-Math.pow((s + 0.26) / 0.44, 2)) * smootherstep01(0.14, 0.78, absC);
      const pecMidCleft = Math.exp(-Math.pow((s + 0.22) / 0.42, 2)) * smootherstep01(0.36, 0.0, absC);
      y -= 0.018 * pectoralW * pecLat;
      x *= 1 + 0.086 * pectoralW * pecLat;
      y += 0.014 * pectoralW * pecMidCleft;
    }
    return { x, y };
  };

  const torsoGeo = buildSculptedSpineLoft(
    [
      // High-set sloped sacral croup & tailhead dock (underside tucks cleanly up into buttock fold — zero overhang behind hind legs!)
      { cx: 0, cy: bodyLocalY(1.336), cz: -0.668, rx: 0.042 * bx, ryTop: 0.036, ryBot: 0.036 },
      { cx: 0, cy: bodyLocalY(1.326), cz: -0.640, rx: 0.124 * bx * cp, ryTop: 0.098, ryBot: 0.092, sculpt: makeTorsoSculpt(0, 0.55, 0, 0, 0.08) },
      { cx: 0, cy: bodyLocalY(1.304), cz: -0.582, rx: 0.208 * bx * cp, ryTop: 0.172, ryBot: 0.148, sculpt: makeTorsoSculpt(0, 0.92, 0, 0, 0.12) },
      { cx: 0, cy: bodyLocalY(1.280), cz: -0.495, rx: 0.260 * bx * cp, ryTop: 0.226, ryBot: 0.222, sculpt: makeTorsoSculpt(0, 1.0, 0, 0, 0.15) },
      // Athletic loin & subtle flank tuck-up ahead of the stifle
      { cx: 0, cy: bodyLocalY(1.262), cz: -0.385, rx: 0.244 * bx * cp, ryTop: 0.214, ryBot: 0.226, sculpt: makeTorsoSculpt(0, 0.48, 0, 0, 0.18) },
      { cx: 0, cy: bodyLocalY(1.238), cz: -0.240, rx: 0.230 * bx, ryTop: 0.210, ryBot: 0.228, sculpt: makeTorsoSculpt(0, 0.14, 0, 0, 0.19) },
      // Deep athletic ribcage & heart-girth barrel
      { cx: 0, cy: bodyLocalY(1.196), cz: -0.095, rx: 0.248 * bx, ryTop: 0.240, ryBot: 0.278, sculpt: makeTorsoSculpt(0.12, 0, 0, 0, 0.15) },
      { cx: 0, cy: bodyLocalY(1.184), cz: 0.055, rx: 0.264 * bx, ryTop: 0.268, ryBot: 0.312, sculpt: makeTorsoSculpt(0.32, 0, 0, 0.18, 0.14) },
      { cx: 0, cy: bodyLocalY(1.196), cz: 0.195, rx: 0.260 * bx, ryTop: 0.322, ryBot: 0.314, sculpt: makeTorsoSculpt(0.86, 0, 0, 0.52, 0.15) },
      { cx: 0, cy: bodyLocalY(1.202), cz: 0.305, rx: 0.252 * bx, ryTop: 0.342, ryBot: 0.300, sculpt: makeTorsoSculpt(1.0, 0, 0.22, 0.92, 0.14) },
      // Sloping shoulder & lower twin-pectoral brisket tucked coaxially beneath the rising cervico-pectoral neck collar
      { cx: 0, cy: bodyLocalY(1.136), cz: 0.410, rx: 0.226 * bx, ryTop: 0.244, ryBot: 0.216, sculpt: makeTorsoSculpt(0.38, 0, 0.78, 0.96, 0.11) },
      { cx: 0, cy: bodyLocalY(1.080), cz: 0.488, rx: 0.182 * bx, ryTop: 0.156, ryBot: 0.144, sculpt: makeTorsoSculpt(0.08, 0, 1.0, 0.52, 0.08) },
      { cx: 0, cy: bodyLocalY(1.056), cz: 0.534, rx: 0.122 * bx, ryTop: 0.098, ryBot: 0.094, sculpt: makeTorsoSculpt(0, 0, 0.85, 0.16, 0.05) },
      { cx: 0, cy: bodyLocalY(1.048), cz: 0.556, rx: 0.044 * bx, ryTop: 0.038, ryBot: 0.038 },
    ],
    36,
    2,
    { chamferPasses: 1, taubinPasses: 4, taubinLambda: 0.36, taubinMu: -0.38 },
  );
  const bodyGeo = mergeSmoothParts([torsoGeo], disposables, false);
  const bodyMesh = new THREE.Mesh(bodyGeo, coatMat);
  bodyMesh.name = 'HorseTorsoMesh';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyPivot.add(bodyMesh);

  // --- 2. Muscular S-Arched Equine Neck (Chamfered + Taubin Subdivided + Live Muscle/Skin Physics) ---
  const neckPivot = new THREE.Group();
  neckPivot.name = 'HorseNeckHeadPivot';
  neckPivot.position.set(0, bodyLocalY(m.neckBaseY), m.neckBaseZ);
  tagInteractivePart(neckPivot, {
    partId: 'horse_neck',
    label: 'Arched Equine Neck & Mane',
    roleSummary: 'Chaikin-chamfered, Taubin-smoothed muscular S-arched neck with live splenius/brachiocephalicus muscle bulge and skin tension physics.',
    materialSpec: spec.label,
    loadOrRatingSpec: `${spec.heightHands} hh withers height`,
    proceduralGeometryNote: 'Chamfered Catmull-Rom subdivided crest loft with volume-preserving Taubin smoothing, seam-welded normals, and live C1-C7 spine deformation.',
    realWorldMechanismNote: 'Dynamically flexes, bends laterally, bulges splenius/brachiocephalicus muscles, and tensions jugular skin during gait and pose adjustments.',
  });
  bodyPivot.add(neckPivot);

  const arch = spec.neckArch;
  const crest = spec.crestFullness;
  const archZ = 0.94 + (arch - 1.0) * 0.26;
  const archY = 1.0 + (arch - 1.0) * 0.12;

  // C2-continuous anatomical neck cross-section sculpting (broad pectoral base tapering smoothly into sculpted trachea!)
  const makeNeckSculpt = (
    crestSharpness: number,
    jugularDepth: number,
    brachFullness = 0.04,
    tracheaPinch = 0.20,
    pectoralBlend = 0.0,
  ) => (
    theta: number,
    lx: number,
    ly: number,
  ) => {
    const s = Math.sin(theta);
    const absC = Math.abs(Math.cos(theta));
    let x = lx;
    let y = ly;

    // Refined dorsal crest ridge (+ly = dorsal mane edge) via smooth quintic envelope
    const crestW = smootherstep01(0.06, 0.94, s);
    x *= 1 - 0.44 * crestSharpness * crestW;
    y += 0.013 * crestSharpness * crestW * crestW;

    // Subtle lateral brachiocephalicus fullness along mid-lower flanks
    const brachW = Math.exp(-Math.pow((s + 0.12) / 0.34, 2)) * Math.pow(absC, 1.35);
    x *= 1 + brachFullness * brachW;

    // Smooth lower-lateral jugular groove & rounded windpipe throat edge (-ly = ventral front)
    const jg = Math.exp(-Math.pow((s + 0.44) / 0.19, 2)) * Math.pow(absC, 1.2);
    x *= 1 - jugularDepth * jg;

    if (tracheaPinch > 0) {
      const tracheaW = smootherstep01(-0.52, -0.98, s);
      x *= 1 - tracheaPinch * tracheaW;
    }

    // Broad cervico-pectoral collar flare at base of neck so ventral chest flows continuously with zero ledge
    if (pectoralBlend > 0) {
      const pecLat = Math.exp(-Math.pow((s + 0.55) / 0.42, 2)) * smootherstep01(0.14, 0.82, absC);
      const pecCleft = smootherstep01(-0.58, -0.99, s) * smootherstep01(0.34, 0.0, absC);
      x *= 1 + 0.11 * pectoralBlend * pecLat;
      y += 0.014 * pectoralBlend * pecCleft;
    }
    return { x, y };
  };

  // True perpendicular cross-sections with coaxial cervico-pectoral collar and parotid-throatlatch stations
  const neckRings: SpineLoftRing[] = [
    // Deep shoulder/chest collar flared flush into withers & lower pectoral breast (zero shelf!)
    { cx: 0, cy: -0.126, cz: -0.118, rx: 0.236 * bx, ryTop: 0.258, ryBot: 0.238, pitchRad: -0.68, sculpt: makeNeckSculpt(0.16, 0.0, 0.04, 0.0, 0.95) },
    // Coaxial withers-to-pectoral blend collar matching torso brisket contour seamlessly
    { cx: 0, cy: -0.032, cz: -0.052, rx: 0.212 * bx, ryTop: 0.246 * crest, ryBot: 0.238, pitchRad: -0.78, sculpt: makeNeckSculpt(0.42, 0.018, 0.055, 0.04, 0.65) },
    // Thoracic inlet sweeping gracefully up out of the breast
    { cx: 0, cy: 0.072, cz: 0.022, rx: 0.180 * bx, ryTop: 0.236 * crest, ryBot: 0.204, pitchRad: -0.88, sculpt: makeNeckSculpt(0.68, 0.038, 0.060, 0.11, 0.25) },
    // Deep muscular lower neck
    { cx: 0, cy: 0.205 * archY, cz: 0.112 * archZ, rx: 0.148 * bx, ryTop: 0.210 * crest, ryBot: 0.172, pitchRad: -0.96, sculpt: makeNeckSculpt(0.86, 0.056, 0.055, 0.18, 0.0) },
    // Powerful athletic mid-neck (peak splenius & brachiocephalicus belly)
    { cx: 0, cy: 0.342 * archY, cz: 0.202 * archZ, rx: 0.122 * bx, ryTop: 0.178 * crest, ryBot: 0.138, pitchRad: -0.99, sculpt: makeNeckSculpt(0.94, 0.064, 0.045, 0.22, 0.0) },
    // Upper-mid crest curving proudly forward
    { cx: 0, cy: 0.460 * archY, cz: 0.286 * archZ, rx: 0.102 * bx, ryTop: 0.145 * crest, ryBot: 0.108, pitchRad: -0.87, sculpt: makeNeckSculpt(0.90, 0.052, 0.030, 0.22, 0.0) },
    // Upper crest arch sweeping into the poll
    { cx: 0, cy: 0.548 * archY, cz: 0.362 * archZ, rx: 0.089 * bx, ryTop: 0.115 * crest, ryBot: 0.089, pitchRad: -0.68, sculpt: makeNeckSculpt(0.72, 0.034, 0.018, 0.18, 0.0) },
    // Chamfered parotid throatlatch fillet transitioning cleanly into rear jaw/jowls
    { cx: 0, cy: 0.584 * archY, cz: 0.415 * archZ, rx: 0.085, ryTop: 0.098, ryBot: 0.086, pitchRad: -0.50, sculpt: makeNeckSculpt(0.46, 0.020, 0.010, 0.14, 0.0) },
    // Smooth poll-to-jaw socket collar tucked seamlessly behind mandibular jowls
    { cx: 0, cy: 0.592 * archY, cz: 0.448 * archZ, rx: 0.082, ryTop: 0.088, ryBot: 0.084, pitchRad: -0.34, sculpt: makeNeckSculpt(0.24, 0.010, 0.0, 0.08, 0.0) },
    // Cranium socket root embedded inside headPivot
    { cx: 0, cy: 0.585 * archY, cz: 0.476 * archZ, rx: 0.072, ryTop: 0.072, ryBot: 0.076, pitchRad: -0.18 },
  ];

  // Keep neckGeo indexed directly (zero vertex duplication!) with Chaikin chamfering + Taubin smoothing + seam-welded normals
  const neckGeo = buildSculptedSpineLoft(neckRings, 36, 2, {
    chamferPasses: 1,
    taubinPasses: 4,
    taubinLambda: 0.38,
    taubinMu: -0.40,
  });
  disposables.push(neckGeo);
  const neckMesh = new THREE.Mesh(neckGeo, coatMat);
  neckMesh.name = 'HorseNeckMesh';
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckPivot.add(neckMesh);

  // Precompute zero-GC rest-pose cervical spine decomposition buffers for live muscle bulge & skin tension physics
  const neckSubRings = (neckGeo.userData.loftRings as SpineLoftRing[]) ?? neckRings;
  const neckNRings = (neckGeo.userData.nRings as number) ?? neckSubRings.length;
  const neckRadialSegs = (neckGeo.userData.radialSegs as number) ?? 36;
  const neckStride = neckRadialSegs + 1;
  const neckGridVerts = neckNRings * neckStride;
  const neckPosAttr = neckGeo.getAttribute('position') as THREE.BufferAttribute;
  const neckNormAttr = neckGeo.getAttribute('normal') as THREE.BufferAttribute;
  const neckIdxArr = (neckGeo.getIndex()?.array ?? new Uint16Array(0)) as Uint16Array | Uint32Array;
  const neckRestPos = new Float32Array(neckPosAttr.array as Float32Array);
  const neckLocalX = new Float32Array(neckGridVerts);
  const neckLocalY = new Float32Array(neckGridVerts);
  const neckLocalZ = new Float32Array(neckGridVerts);
  const neckTheta = new Float32Array(neckRadialSegs + 1);
  const neckCosTheta = new Float32Array(neckRadialSegs + 1);
  for (let j = 0; j <= neckRadialSegs; j++) {
    const th = (j / neckRadialSegs) * Math.PI * 2;
    neckTheta[j] = th;
    neckCosTheta[j] = Math.cos(th);
  }
  for (let i = 0; i < neckNRings; i++) {
    const ring = neckSubRings[i];
    const pitch = ring.pitchRad ?? 0;
    const cpR = Math.cos(pitch);
    const spR = Math.sin(pitch);
    const row = i * neckStride;
    for (let j = 0; j <= neckRadialSegs; j++) {
      const vIdx = row + j;
      const o = vIdx * 3;
      const dx = neckRestPos[o] - ring.cx;
      const dy = neckRestPos[o + 1] - ring.cy;
      const dz = neckRestPos[o + 2] - ring.cz;
      neckLocalX[vIdx] = dx;
      neckLocalY[vIdx] = dy * cpR + dz * spR;
      neckLocalZ[vIdx] = -dy * spR + dz * cpR;
    }
  }
  const neckStartPoleIdx = neckGridVerts;
  const neckEndPoleIdx = neckGridVerts + 1;

  // Sample exact dorsal crest ridge (+ryTop rotated by negative pitchRad -> UP and BACK along the real mane line!)
  const sampleCrestPoint = (t: number): THREE.Vector3 => {
    const scaled = 2 + t * 5.8;
    const i0 = Math.min(neckRings.length - 2, Math.floor(scaled));
    const frac = scaled - i0;
    const a = neckRings[i0];
    const b = neckRings[i0 + 1];
    const cy = a.cy + (b.cy - a.cy) * frac;
    const cz = a.cz + (b.cz - a.cz) * frac;
    const ryTop = a.ryTop + (b.ryTop - a.ryTop) * frac;
    const pitch = (a.pitchRad ?? 0) + ((b.pitchRad ?? 0) - (a.pitchRad ?? 0)) * frac;
    const ly = ryTop * 0.96;
    return new THREE.Vector3(0, cy + ly * Math.cos(pitch), cz + ly * Math.sin(pitch));
  };

  const maneParts: THREE.BufferGeometry[] = [];
  if (maneStyleIdx === 1) {
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const p = sampleCrestPoint(t);
      const b = new THREE.SphereGeometry(0.036, 12, 10);
      b.scale(1.05, 1.38, 0.88);
      b.translate(-0.012, p.y + 0.008, p.z - 0.006);
      maneParts.push(b);
    }
  } else {
    const isShort = maneStyleIdx === 2;
    const primaryCount = isShort ? 18 : 28;
    const lenFactor = isShort ? 0.44 : 1.02;
    for (let i = 0; i < primaryCount; i++) {
      const t = i / (primaryCount - 1);
      const rootPt = sampleCrestPoint(t);
      const jx = (hash01(i * 7, seed + 53) - 0.5) * 0.018;
      const jz = (hash01(i * 7 + 1, seed + 59) - 0.5) * 0.022;
      const wave = (hash01(i * 7 + 2, seed + 67) - 0.5) * 0.026;
      const lenJitter = 0.78 + hash01(i * 7 + 3, seed + 73) * 0.38;
      // Mostly natural right-drape with delicate lighter wisps falling softly on the opposite side
      const sideSign = i % 4 === 2 ? 1 : -1;
      const drapeLen = (0.21 + Math.sin(t * Math.PI) * 0.14) * lenFactor * lenJitter;
      const neckClearX = (0.098 + (1 - t) * 0.090) * bx;
      const lockRadius = 0.020 + hash01(i * 7 + 4, seed + 79) * 0.008;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, rootPt.y + 0.010, rootPt.z - 0.006),
        new THREE.Vector3(sideSign * (neckClearX * 0.78), rootPt.y - drapeLen * 0.14, rootPt.z + 0.004 + jz),
        new THREE.Vector3(sideSign * (neckClearX + 0.018 + Math.abs(jx)), rootPt.y - drapeLen * 0.56, rootPt.z - 0.010 + jz + wave),
        new THREE.Vector3(sideSign * (neckClearX + 0.012 + jx), rootPt.y - drapeLen, rootPt.z - 0.036 + jz - wave * 0.7),
      ]);
      maneParts.push(buildBishopStrand(curve, lockRadius, 0.0028, 10, 6, 1.72, 0.84));
    }
    const crestCurve = new THREE.CatmullRomCurve3([
      sampleCrestPoint(0.0).add(new THREE.Vector3(0, 0.008, -0.004)),
      sampleCrestPoint(0.35).add(new THREE.Vector3(0, 0.015, -0.008)),
      sampleCrestPoint(0.68).add(new THREE.Vector3(0, 0.015, -0.008)),
      sampleCrestPoint(0.98).add(new THREE.Vector3(0, 0.010, -0.004)),
    ]);
    maneParts.push(buildBishopStrand(crestCurve, 0.034, 0.024, 12, 8, 0.85, 0.5));
  }

  let forelockVertStart = 0;
  for (const mp of maneParts) {
    forelockVertStart += mp.index ? mp.index.count : mp.getAttribute('position').count;
  }

  // Pre-build Taubin-smoothed skull loft + exact surface sampler so forelock, eyelids, eyes & bridle hug the skull with ZERO clipping!
  const dish = spec.headDish;
  const makeHeadSculpt = (
    jowlW: number,
    browW: number,
    bridgeFlatW: number,
    nostrilFlareW: number,
    lipCleftW: number,
  ) => (theta: number, lx: number, ly: number) => {
    const s = Math.sin(theta);
    const absC = Math.abs(Math.cos(theta));
    let x = lx;
    let y = ly;

    if (browW > 0) {
      const foreFlat = smootherstep01(0.28, 0.86, s) * smootherstep01(0.72, 0.18, absC);
      y *= 1 - 0.105 * browW * foreFlat;
      const browArch = Math.exp(-Math.pow((s - 0.32) / 0.24, 2)) * smootherstep01(0.36, 0.86, absC);
      x *= 1 + 0.098 * browW * browArch;
      y += 0.0092 * browW * browArch;
    }
    if (jowlW > 0) {
      const jawLower = smootherstep01(0.18, -0.82, s);
      const cheekRound = Math.exp(-Math.pow((s + 0.26) / 0.36, 2)) * Math.pow(absC, 1.15);
      const underHollow = smootherstep01(-0.62, -0.98, s) * smootherstep01(0.55, 0.08, absC);
      x *= 1 + 0.162 * jowlW * cheekRound - 0.125 * jowlW * underHollow;
      y -= 0.023 * jowlW * jawLower;
      y += 0.011 * jowlW * underHollow;
    }
    if (bridgeFlatW > 0) {
      const bridgeTop = smootherstep01(0.18, 0.82, s) * smootherstep01(0.76, 0.22, absC);
      y *= 1 - 0.075 * bridgeFlatW * bridgeTop;
      const zygoCrest = Math.exp(-Math.pow((s + 0.05) / 0.18, 2)) * smootherstep01(0.58, 0.96, absC);
      x *= 1 + 0.058 * bridgeFlatW * zygoCrest;
      const chinTaper = smootherstep01(-0.42, -0.96, s);
      x *= 1 - 0.18 * bridgeFlatW * chinTaper;
    }
    if (nostrilFlareW > 0) {
      const flare = Math.exp(-Math.pow((s - 0.08) / 0.32, 2)) * smootherstep01(0.32, 0.82, absC);
      x *= 1 + 0.162 * nostrilFlareW * flare;
    }
    if (lipCleftW > 0) {
      const cleft = Math.exp(-Math.pow((s + 0.30) / 0.14, 2)) * smootherstep01(0.22, 0.88, absC);
      const chinGroove = smootherstep01(-0.70, -0.98, s) * smootherstep01(0.45, 0.05, absC);
      x *= 1 - 0.092 * lipCleftW * cleft;
      y += 0.006 * lipCleftW * chinGroove;
    }
    return { x, y };
  };

  const skullGeo = buildSculptedSpineLoft(
    [
      { cx: 0, cy: 0.070, cz: -0.074, rx: 0.048, ryTop: 0.044, ryBot: 0.048, pitchRad: 0.56 },
      { cx: 0, cy: 0.068, cz: -0.044, rx: 0.076, ryTop: 0.064, ryBot: 0.078, pitchRad: 0.61, sculpt: makeHeadSculpt(0.38, 0.15, 0, 0, 0) },
      { cx: 0, cy: 0.046, cz: -0.002, rx: 0.094, ryTop: 0.080, ryBot: 0.114, pitchRad: 0.65, sculpt: makeHeadSculpt(0.78, 0.45, 0, 0, 0) },
      { cx: 0, cy: 0.006, cz: 0.052, rx: 0.100, ryTop: 0.090, ryBot: 0.140, pitchRad: 0.68, sculpt: makeHeadSculpt(1.0, 0.95, 0, 0, 0) },
      { cx: 0, cy: -0.042, cz: 0.108, rx: 0.090, ryTop: 0.082, ryBot: 0.120, pitchRad: 0.70, sculpt: makeHeadSculpt(0.78, 0.72, 0.34, 0, 0) },
      { cx: 0, cy: -0.095 + dish * 0.65, cz: 0.168 + dish * 0.65, rx: 0.071, ryTop: 0.066, ryBot: 0.082, pitchRad: 0.72, sculpt: makeHeadSculpt(0.22, 0.1, 0.92, 0, 0) },
      { cx: 0, cy: -0.150 + dish, cz: 0.226 + dish, rx: 0.062, ryTop: 0.058, ryBot: 0.066, pitchRad: 0.74, sculpt: makeHeadSculpt(0, 0, 1.0, 0, 0) },
      { cx: 0, cy: -0.198 + dish * 0.5, cz: 0.275 + dish * 0.5, rx: 0.060, ryTop: 0.054, ryBot: 0.058, pitchRad: 0.76, sculpt: makeHeadSculpt(0, 0, 0.6, 0.55, 0) },
      { cx: 0, cy: -0.236, cz: 0.312, rx: 0.065, ryTop: 0.058, ryBot: 0.056, pitchRad: 0.78, sculpt: makeHeadSculpt(0, 0, 0, 1.0, 0.55) },
      { cx: 0, cy: -0.264, cz: 0.338, rx: 0.051, ryTop: 0.045, ryBot: 0.044, pitchRad: 0.80, sculpt: makeHeadSculpt(0, 0, 0, 0.35, 1.0) },
      { cx: 0, cy: -0.276, cz: 0.350, rx: 0.026, ryTop: 0.022, ryBot: 0.022, pitchRad: 0.82 },
    ],
    36,
    2,
    { chamferPasses: 1, taubinPasses: 4, taubinLambda: 0.38, taubinMu: -0.40 },
  );
  const skullNRings = (skullGeo.userData.nRings as number) ?? 40;
  const skullRadialSegs = (skullGeo.userData.radialSegs as number) ?? 36;
  const skullStride = skullRadialSegs + 1;
  const skullPosSnap = new Float32Array((skullGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array);
  const skullNormSnap = new Float32Array((skullGeo.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array);

  const sideSkullTheta = (side: 1 | -1, elevRad: number) => (side === 1 ? elevRad : Math.PI - elevRad);
  const sampleSkullSurface = (ringFrac: number, thetaRad: number, clearanceM = 0): THREE.Vector3 => {
    const rFloat = Math.max(0, Math.min(skullNRings - 1, ringFrac * (skullNRings - 1)));
    const r0 = Math.floor(rFloat);
    const r1 = Math.min(skullNRings - 1, r0 + 1);
    const rt = rFloat - r0;
    const twoPi = Math.PI * 2;
    const u = (((thetaRad % twoPi) + twoPi) % twoPi) / twoPi;
    const cFloat = u * skullRadialSegs;
    const c0 = Math.floor(cFloat);
    const c1 = Math.min(skullRadialSegs, c0 + 1);
    const ct = cFloat - c0;

    const i00 = (r0 * skullStride + c0) * 3;
    const i01 = (r0 * skullStride + c1) * 3;
    const i10 = (r1 * skullStride + c0) * 3;
    const i11 = (r1 * skullStride + c1) * 3;
    const w00 = (1 - rt) * (1 - ct);
    const w01 = (1 - rt) * ct;
    const w10 = rt * (1 - ct);
    const w11 = rt * ct;

    const px = skullPosSnap[i00] * w00 + skullPosSnap[i01] * w01 + skullPosSnap[i10] * w10 + skullPosSnap[i11] * w11;
    const py = skullPosSnap[i00 + 1] * w00 + skullPosSnap[i01 + 1] * w01 + skullPosSnap[i10 + 1] * w10 + skullPosSnap[i11 + 1] * w11;
    const pz = skullPosSnap[i00 + 2] * w00 + skullPosSnap[i01 + 2] * w01 + skullPosSnap[i10 + 2] * w10 + skullPosSnap[i11 + 2] * w11;
    let nx = skullNormSnap[i00] * w00 + skullNormSnap[i01] * w01 + skullNormSnap[i10] * w10 + skullNormSnap[i11] * w11;
    let ny = skullNormSnap[i00 + 1] * w00 + skullNormSnap[i01 + 1] * w01 + skullNormSnap[i10 + 1] * w10 + skullNormSnap[i11 + 1] * w11;
    let nz = skullNormSnap[i00 + 2] * w00 + skullNormSnap[i01 + 2] * w01 + skullNormSnap[i10 + 2] * w10 + skullNormSnap[i11 + 2] * w11;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
    return new THREE.Vector3(px + nx * clearanceM, py + ny * clearanceM, pz + nz * clearanceM);
  };

  // Graceful 6-strand parted forelock sampled directly off skullGeo in headPivot local coordinates:
  // emerges between the ears, arches CLEANLY above the browband (+22mm clearance), and drapes proud of the forehead blaze!
  const pollPos = new THREE.Vector3(0, m.pollOffsetY * archY, m.pollOffsetZ * archZ);
  for (let fIdx = 0; fIdx < 6; fIdx++) {
    const fFrac = (fIdx / 5) * 2 - 1; // -1 .. +1
    const fLen = 1.0 - Math.abs(fFrac) * 0.22;
    const sweepAng = fFrac * 0.24 + 0.07;
    const fCurve = new THREE.CatmullRomCurve3([
      sampleSkullSurface(0.13, Math.PI * 0.5 - fFrac * 0.14, 0.008),
      sampleSkullSurface(0.21, Math.PI * 0.5 - fFrac * 0.18, 0.017),
      sampleSkullSurface(0.30, Math.PI * 0.5 - sweepAng, 0.022),
      sampleSkullSurface(0.39 + 0.04 * fLen, Math.PI * 0.5 - sweepAng * 1.15, 0.014),
      sampleSkullSurface(0.47 + 0.05 * fLen, Math.PI * 0.5 - sweepAng * 1.05, 0.009),
    ]);
    maneParts.push(buildBishopStrand(fCurve, 0.0115, 0.0018, 10, 6, 1.55, 0.85));
  }
  const maneGeo = mergeSmoothParts(maneParts, disposables, false);
  const maneMesh = new THREE.Mesh(maneGeo, hairMat);
  maneMesh.name = 'HorseManeMesh';
  maneMesh.castShadow = true;
  neckPivot.add(maneMesh);

  // Precompute per-vertex cervical spine parameter `s` for neck-crest mane locks [0, forelockVertStart)
  const manePosAttr = maneGeo.getAttribute('position') as THREE.BufferAttribute;
  const maneNormAttr = maneGeo.getAttribute('normal') as THREE.BufferAttribute;
  const maneRestPos = new Float32Array(manePosAttr.array as Float32Array);
  const maneRestNorm = new Float32Array(maneNormAttr.array as Float32Array);
  const maneVertCount = manePosAttr.count;
  const maneVertS = new Float32Array(forelockVertStart);
  const maneVertAnchorY = new Float32Array(forelockVertStart);
  const maneVertAnchorZ = new Float32Array(forelockVertStart);
  const rFirst = neckSubRings[0];
  const rLast = neckSubRings[neckNRings - 1];
  const spineAxisY = rLast.cy - rFirst.cy;
  const spineAxisZ = rLast.cz - rFirst.cz;
  const spineAxisLenSq = Math.max(1e-5, spineAxisY * spineAxisY + spineAxisZ * spineAxisZ);
  for (let i = 0; i < forelockVertStart; i++) {
    const o = i * 3;
    const py = maneRestPos[o + 1];
    const pz = maneRestPos[o + 2];
    const proj = ((py - rFirst.cy) * spineAxisY + (pz - rFirst.cz) * spineAxisZ) / spineAxisLenSq;
    const s = Math.max(0.06, Math.min(1, proj));
    maneVertS[i] = s;
    const ringIdx = Math.min(neckNRings - 1, Math.max(0, Math.round(s * (neckNRings - 1))));
    maneVertAnchorY[i] = neckSubRings[ringIdx].cy;
    maneVertAnchorZ[i] = neckSubRings[ringIdx].cz;
  }

  // Rigidly binds forelock vertices [forelockVertStart, maneVertCount) to headPivot in neckPivot space (0 extra draw calls!)
  const deformForelockToHead = (
    headPitch: number,
    headYaw: number,
    headRoll: number,
    headX: number,
    headY: number,
    headZ: number,
  ) => {
    const posArr = manePosAttr.array as Float32Array;
    const normArr = maneNormAttr.array as Float32Array;
    const cP = Math.cos(headPitch);
    const sP = Math.sin(headPitch);
    const cY = Math.cos(headYaw);
    const sY = Math.sin(headYaw);
    const cR = Math.cos(headRoll);
    const sR = Math.sin(headRoll);

    for (let i = forelockVertStart; i < maneVertCount; i++) {
      const o = i * 3;
      const hx = maneRestPos[o];
      const hy = maneRestPos[o + 1];
      const hz = maneRestPos[o + 2];
      // Three.js Euler 'XYZ' forward rotation: R = Rx(pitch) * Ry(yaw) * Rz(roll)
      const x1 = hx * cR - hy * sR;
      const y1 = hx * sR + hy * cR;
      const x2 = x1 * cY + hz * sY;
      const z2 = -x1 * sY + hz * cY;
      const y3 = y1 * cP - z2 * sP;
      const z3 = y1 * sP + z2 * cP;
      posArr[o] = headX + x2;
      posArr[o + 1] = headY + y3;
      posArr[o + 2] = headZ + z3;

      const nx = maneRestNorm[o];
      const ny = maneRestNorm[o + 1];
      const nz = maneRestNorm[o + 2];
      const nx1 = nx * cR - ny * sR;
      const ny1 = nx * sR + ny * cR;
      const nx2 = nx1 * cY + nz * sY;
      const nz2 = -nx1 * sY + nz * cY;
      const ny3 = ny1 * cP - nz2 * sP;
      const nz3 = ny1 * sP + nz2 * cP;
      normArr[o] = nx2;
      normArr[o + 1] = ny3;
      normArr[o + 2] = nz3;
    }
    manePosAttr.needsUpdate = true;
    maneNormAttr.needsUpdate = true;
  };

  // Zero-GC per-frame cervical spine curve, splenius/brachiocephalicus muscle bulge & skin tension solver
  const deformNeckAndMane = (phys: NeckPhysicsState) => {
    const posArr = neckPosAttr.array as Float32Array;
    const normArr = neckNormAttr.array as Float32Array;
    const maxRing = Math.max(1, neckNRings - 1);

    for (let i = 0; i < neckNRings; i++) {
      const s = i / maxRing;
      const ring = neckSubRings[i];
      const frame = evaluateNeckSpineFrame(s, phys);
      const cx = ring.cx + frame.dx;
      const cy = ring.cy + frame.dy;
      const cz = ring.cz + frame.dz;
      const pitch = (ring.pitchRad ?? 0) + frame.dPitch;
      const cpP = Math.cos(pitch);
      const spP = Math.sin(pitch);
      const cyaw = Math.cos(frame.dYaw);
      const syaw = Math.sin(frame.dYaw);
      const croll = Math.cos(frame.dRoll);
      const sroll = Math.sin(frame.dRoll);

      const row = i * neckStride;
      for (let j = 0; j < neckRadialSegs; j++) {
        const vIdx = row + j;
        const mDef = evaluateNeckMuscleDeformation(s, neckTheta[j], phys, crest);
        const signX = neckCosTheta[j] >= 0 ? 1 : -1;
        const lx = neckLocalX[vIdx] + signX * mDef.deltaRx;
        const ly = neckLocalY[vIdx] + mDef.deltaRy;
        const lz = neckLocalZ[vIdx] + mDef.foldRipple;

        const rx1 = lx * croll - ly * sroll;
        const ry1 = lx * sroll + ly * croll;
        const py1 = ry1 * cpP - lz * spP;
        const pz1 = ry1 * spP + lz * cpP;
        const px2 = rx1 * cyaw + pz1 * syaw;
        const pz2 = -rx1 * syaw + pz1 * cyaw;

        const o = vIdx * 3;
        posArr[o] = cx + px2;
        posArr[o + 1] = cy + py1;
        posArr[o + 2] = cz + pz2;
      }

      // Mirror periodic seam vertex (j = radialSegs) bit-identical to j = 0
      const seamA = row * 3;
      const seamB = (row + neckRadialSegs) * 3;
      posArr[seamB] = posArr[seamA];
      posArr[seamB + 1] = posArr[seamA + 1];
      posArr[seamB + 2] = posArr[seamA + 2];
    }

    // Update start & end hemispherical pole vertices along end ring frames
    const startFrame = evaluateNeckSpineFrame(0, phys);
    const spOff = neckStartPoleIdx * 3;
    posArr[spOff] = neckRestPos[spOff] + startFrame.dx;
    posArr[spOff + 1] = neckRestPos[spOff + 1] + startFrame.dy;
    posArr[spOff + 2] = neckRestPos[spOff + 2] + startFrame.dz;

    const endFrame = evaluateNeckSpineFrame(1, phys);
    const epOff = neckEndPoleIdx * 3;
    posArr[epOff] = neckRestPos[epOff] + endFrame.dx;
    posArr[epOff + 1] = neckRestPos[epOff + 1] + endFrame.dy;
    posArr[epOff + 2] = neckRestPos[epOff + 2] + endFrame.dz;

    computeSeamWeldedRingGridNormals(posArr, neckIdxArr, normArr, neckNRings, neckRadialSegs);
    neckPosAttr.needsUpdate = true;
    neckNormAttr.needsUpdate = true;

    // Deform neck-crest mane locks along the exact same cervical spine curve + dorsal crest muscle lift
    const maneArr = manePosAttr.array as Float32Array;
    const dorsalBulgeBoost = Math.max(0, phys.flexion * 0.72 + phys.exertion * 0.42) * 0.018 * crest;
    for (let i = 0; i < forelockVertStart; i++) {
      const s = maneVertS[i];
      const frame = evaluateNeckSpineFrame(s, phys);
      const o = i * 3;
      const rx = maneRestPos[o];
      const ry = maneRestPos[o + 1] - maneVertAnchorY[i];
      const rz = maneRestPos[o + 2] - maneVertAnchorZ[i];

      const cyaw = Math.cos(frame.dYaw);
      const syaw = Math.sin(frame.dYaw);
      const cpP = Math.cos(frame.dPitch * 0.72);
      const spP = Math.sin(frame.dPitch * 0.72);

      // Subtle lateral muscle bulge clearance so mane cascades outside flexed/bulging neck wall
      const latClear = rx !== 0 ? Math.sign(rx) * (phys.muscleBulge01 * 0.010 * Math.sin(s * Math.PI)) : 0;
      const crestLift = dorsalBulgeBoost * Math.sin(s * Math.PI);
      const lx = rx + latClear;
      const ly = ry + crestLift;

      const py1 = ly * cpP - rz * spP;
      const pz1 = ly * spP + rz * cpP;
      const px2 = lx * cyaw + pz1 * syaw;
      const pz2 = -lx * syaw + pz1 * cyaw;

      maneArr[o] = px2 + frame.dx;
      maneArr[o + 1] = maneVertAnchorY[i] + py1 + frame.dy;
      maneArr[o + 2] = maneVertAnchorZ[i] + pz2 + frame.dz;
    }
    manePosAttr.needsUpdate = true;
  };

  // --- 3. Sculpted Noble Equine Head (Chamfered Jaw/Throatlatch Fillet, Zygomatic Facial Crest & Expressive Eyes) ---
  const headPivot = new THREE.Group();
  headPivot.name = 'HorseHeadPivot';
  headPivot.position.set(pollPos.x, pollPos.y, pollPos.z);
  neckPivot.add(headPivot);

  const headParts: THREE.BufferGeometry[] = [skullGeo];
  const headRoleTags: Array<'skull' | 'nostril' | 'nostril_rim' | 'eyelid' | 'ear_outer' | 'ear_inner'> = ['skull'];

  for (const s of [-1, 1] as const) {
    // Sculpted flared outer alar nostril rim (velvet muzzle tone) surrounding recessed dark inner nostril cavity
    const nostrilRim = new THREE.TorusGeometry(0.0145, 0.0050, 8, 18);
    nostrilRim.scale(0.85, 1.26, 0.74);
    nostrilRim.rotateY(s * 0.68);
    nostrilRim.rotateX(0.55);
    nostrilRim.translate(s * 0.052, -0.223, 0.309);
    headParts.push(nostrilRim);
    headRoleTags.push('nostril_rim');

    const nostril = new THREE.SphereGeometry(0.0135, 12, 10);
    nostril.scale(0.45, 0.85, 1.25);
    nostril.rotateX(0.58);
    nostril.rotateY(s * 0.44);
    nostril.translate(s * 0.050, -0.224, 0.307);
    headParts.push(nostril);
    headRoleTags.push('nostril');

    // Expressive dark-pigmented almond upper lash hood & lower eyelid rim sampled directly off the orbital socket
    const upperLidCurve = new THREE.CatmullRomCurve3([
      sampleSkullSurface(0.320, sideSkullTheta(s, 0.18), 0.0022),
      sampleSkullSurface(0.352, sideSkullTheta(s, 0.40), 0.0054),
      sampleSkullSurface(0.386, sideSkullTheta(s, 0.38), 0.0052),
      sampleSkullSurface(0.416, sideSkullTheta(s, 0.15), 0.0022),
    ]);
    headParts.push(buildBishopStrand(upperLidCurve, 0.0058, 0.0044, 10, 7, 1.35, 0.2));
    headRoleTags.push('eyelid');

    const lowerLidCurve = new THREE.CatmullRomCurve3([
      sampleSkullSurface(0.322, sideSkullTheta(s, 0.16), 0.0020),
      sampleSkullSurface(0.354, sideSkullTheta(s, 0.07), 0.0040),
      sampleSkullSurface(0.388, sideSkullTheta(s, 0.06), 0.0040),
      sampleSkullSurface(0.414, sideSkullTheta(s, 0.13), 0.0020),
    ]);
    headParts.push(buildBishopStrand(lowerLidCurve, 0.0042, 0.0038, 10, 6, 1.15, 0.1));
    headRoleTags.push('eyelid');

    // High-resolution Chaikin-chamfered, Taubin-smoothed graceful curved equine ears
    const earOuter = buildSculptedLimbLoft(
      [
        { cx: 0, cy: 0.0, cz: 0.0, rx: 0.029, rzFront: 0.025, rzBack: 0.028 },
        {
          cx: s * 0.007,
          cy: 0.036,
          cz: 0.006,
          rx: 0.033,
          rzFront: 0.015,
          rzBack: 0.027,
          sculpt: (th, lx, lz) => {
            const scoop = smootherstep01(0.1, 0.92, Math.sin(th));
            return { x: lx, z: lz * (1 - 0.68 * scoop) - 0.005 * scoop };
          },
        },
        {
          cx: s * 0.005,
          cy: 0.078,
          cz: 0.009,
          rx: 0.027,
          rzFront: 0.011,
          rzBack: 0.022,
          sculpt: (th, lx, lz) => {
            const scoop = smootherstep01(0.1, 0.92, Math.sin(th));
            return { x: lx, z: lz * (1 - 0.72 * scoop) - 0.004 * scoop };
          },
        },
        { cx: -s * 0.005, cy: 0.118, cz: 0.007, rx: 0.016, rzFront: 0.008, rzBack: 0.013 },
        { cx: -s * 0.014, cy: 0.146, cz: 0.002, rx: 0.005, rzFront: 0.004, rzBack: 0.005 },
      ],
      22,
      false,
      2,
      { chamferPasses: 1, taubinPasses: 2 },
    );
    earOuter.rotateX(0.24);
    earOuter.rotateZ(-s * 0.16);
    earOuter.rotateY(s * 0.28);
    earOuter.translate(s * 0.058, 0.078, -0.012);
    headParts.push(earOuter);
    headRoleTags.push('ear_outer');

    const earInner = new THREE.SphereGeometry(0.016, 12, 10);
    earInner.scale(0.62, 2.55, 0.22);
    earInner.rotateX(0.24);
    earInner.rotateZ(-s * 0.16);
    earInner.rotateY(s * 0.28);
    earInner.translate(s * 0.060, 0.132, 0.005);
    headParts.push(earInner);
    headRoleTags.push('ear_inner');
  }

  const headVertRanges: Array<{ role: typeof headRoleTags[number]; start: number; count: number }> = [];
  let runningHeadVert = 0;
  for (let idx = 0; idx < headParts.length; idx++) {
    const g = headParts[idx];
    const count = g.index ? g.index.count : g.getAttribute('position').count;
    headVertRanges.push({ role: headRoleTags[idx], start: runningHeadVert, count });
    runningHeadVert += count;
    paintGeoColor(g, '#ffffff');
  }
  const headMergedGeo = mergeSmoothParts(headParts, disposables, true);

  const headPosAttr = headMergedGeo.getAttribute('position');
  const headMuzzleBlend = new Float32Array(headPosAttr.count);
  const headBlazeMask = new Float32Array(headPosAttr.count);
  const skullRange = headVertRanges[0];
  for (let i = skullRange.start; i < skullRange.start + skullRange.count; i++) {
    const px = headPosAttr.getX(i);
    const py = headPosAttr.getY(i);
    const pz = headPosAttr.getZ(i);
    headMuzzleBlend[i] = smootherstep01(0.225, 0.308, pz);
    // Organic equine forehead diamond star tapering smoothly into a delicate nasal strip
    const onDorsalFace = py > -0.215 && pz > 0.045 && pz < 0.295;
    const expectedDorsalY = 0.088 - 0.94 * pz;
    const isTopHalf = py > expectedDorsalY - 0.028;
    if (onDorsalFace && isTopHalf) {
      const starProfile =
        pz < 0.135
          ? 0.032 * Math.sin(((pz - 0.045) / 0.09) * Math.PI) + 0.011
          : Math.max(0.008, 0.015 - (pz - 0.135) * 0.04);
      const dist = Math.abs(px);
      if (dist < starProfile) {
        headBlazeMask[i] = smootherstep01(starProfile, starProfile * 0.45, dist);
      }
    }
  }

  const eyeRefPos = sampleSkullSurface(0.368, sideSkullTheta(1, 0.23), 0);
  const paintHeadForBreed = (bSpec: HorseBreedSpec) => {
    const col = headMergedGeo.getAttribute('color');
    if (!col) return;
    const isDapple = bSpec.id === 'dapple_gray';
    const cCoat = new THREE.Color(isDapple ? '#a2abb7' : bSpec.coatHex);
    const cShade = new THREE.Color(isDapple ? '#666f7b' : bSpec.shadeHex);
    const cHighlight = new THREE.Color(isDapple ? '#e3e8ef' : bSpec.dappleHex);
    const cMuzzle = new THREE.Color(bSpec.muzzleHex);
    const cPeriorbital = new THREE.Color('#231d1b').lerp(cMuzzle, 0.35);
    const cBlaze = new THREE.Color('#f4efe7');
    const cNostril = new THREE.Color('#100c0b');
    const cNostrilRim = cMuzzle.clone().lerp(cNostril, 0.22);
    const cEarOuter = new THREE.Color(
      isDapple ? '#838c98' : bSpec.pointsHex === '#f1ede6' ? bSpec.coatHex : bSpec.pointsHex,
    ).lerp(cCoat, 0.36);
    const cEarInner = new THREE.Color(bSpec.muzzleHex).lerp(new THREE.Color('#3b2e2a'), 0.45);
    const tmp = new THREE.Color();

    for (const seg of headVertRanges) {
      if (seg.role === 'skull') {
        for (let i = seg.start; i < seg.start + seg.count; i++) {
          const px = headPosAttr.getX(i);
          const py = headPosAttr.getY(i);
          const pz = headPosAttr.getZ(i);
          const underShade = py < -0.03 ? Math.min(0.32, (-py - 0.03) * 0.85) * smootherstep01(0.24, 0.04, pz) : 0;
          const eyeDistSq =
            Math.pow((Math.abs(px) - eyeRefPos.x) / 0.025, 2) +
            Math.pow((py - eyeRefPos.y) / 0.027, 2) +
            Math.pow((pz - eyeRefPos.z) / 0.032, 2);
          const eyeSocketShade = Math.exp(-eyeDistSq) * 0.55;
          tmp.copy(cCoat).lerp(cShade, Math.min(0.45, underShade));

          const bridgeLight = smootherstep01(0.05, 0.24, pz) * smootherstep01(0.075, 0.015, Math.abs(px));
          if (isDapple) {
            const jowlMask = smootherstep01(0.21, 0.02, pz);
            const rosette =
              0.5 +
              0.5 *
                Math.sin(px * 64 + Math.cos(py * 52) * 1.4) *
                Math.cos(py * 58 + pz * 54 + Math.sin(px * 46));
            tmp.lerp(cHighlight, bridgeLight * 0.58 + jowlMask * Math.pow(rosette, 2.2) * 0.34);
          } else if (bridgeLight > 0.01) {
            tmp.lerp(cHighlight, bridgeLight * 0.16);
          }

          if (eyeSocketShade > 0.01) {
            tmp.lerp(cPeriorbital, eyeSocketShade);
          }

          const mw = headMuzzleBlend[i];
          if (mw > 0.001) {
            tmp.lerp(cMuzzle, mw);
          }
          if (bSpec.blaze && headBlazeMask[i] > 0.01) {
            tmp.lerp(cBlaze, headBlazeMask[i]);
          }
          col.setXYZ(i, tmp.r, tmp.g, tmp.b);
        }
      } else if (seg.role === 'nostril') {
        for (let i = seg.start; i < seg.start + seg.count; i++) col.setXYZ(i, cNostril.r, cNostril.g, cNostril.b);
      } else if (seg.role === 'nostril_rim') {
        for (let i = seg.start; i < seg.start + seg.count; i++) col.setXYZ(i, cNostrilRim.r, cNostrilRim.g, cNostrilRim.b);
      } else if (seg.role === 'eyelid') {
        tmp.set('#1d1816');
        for (let i = seg.start; i < seg.start + seg.count; i++) col.setXYZ(i, tmp.r, tmp.g, tmp.b);
      } else if (seg.role === 'ear_outer') {
        for (let i = seg.start; i < seg.start + seg.count; i++) col.setXYZ(i, cEarOuter.r, cEarOuter.g, cEarOuter.b);
      } else {
        for (let i = seg.start; i < seg.start + seg.count; i++) col.setXYZ(i, cEarInner.r, cEarInner.g, cEarInner.b);
      }
    }
    col.needsUpdate = true;
  };
  paintHeadForBreed(spec);

  const headMesh = new THREE.Mesh(headMergedGeo, headMat);
  headMesh.name = 'HorseHeadMesh';
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  // Deeply seated soulful glossy dark equine eyes (25.0mm) nestled inside the orbital socket & dark eyelids (zero button pop!)
  const eyeParts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1] as const) {
    const eyePt = sampleSkullSurface(0.368, sideSkullTheta(s, 0.23), -0.0102);
    const e = new THREE.SphereGeometry(0.0250, 20, 16);
    e.scale(0.76, 0.94, 1.06);
    e.rotateX(0.32);
    e.rotateY(s * Math.PI * 0.40);
    e.translate(eyePt.x, eyePt.y, eyePt.z);
    eyeParts.push(e);
  }
  const eyesMesh = new THREE.Mesh(mergeSmoothParts(eyeParts, disposables, false), eyeMat);
  eyesMesh.name = 'HorseEyesMesh';
  headPivot.add(eyesMesh);

  // --- 4. High-Set Sculpted Dock + Lush 20-Strand Layered Cascading Bishop-Frame Tail ---
  const tailPivot = new THREE.Group();
  tailPivot.name = 'HorseTailPivot';
  tailPivot.position.set(0, bodyLocalY(1.348), -0.656);
  tagInteractivePart(tailPivot, {
    partId: 'horse_tail',
    label: 'Flowing Arched Tail',
    roleSummary: 'High-set expressive tail assembly with sculpted dock and cascading multi-layer hair skirt.',
    materialSpec: 'Glossy Horsehair',
    loadOrRatingSpec: 'Dynamic secondary motion',
    proceduralGeometryNote: '20 Parallel-Transport (Bishop) tapered ribbon locks with zero Frenet twist.',
    realWorldMechanismNote: 'Flags upward during energetic canter, gallop, and rearing poses.',
  });
  bodyPivot.add(tailPivot);

  const tailParts: THREE.BufferGeometry[] = [];
  const dockCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.015, 0.04),
    new THREE.Vector3(0, 0.005, -0.075),
    new THREE.Vector3(0, -0.10, -0.165),
    new THREE.Vector3(0, -0.26, -0.205),
  ]);
  tailParts.push(buildBishopStrand(dockCurve, 0.044, 0.024, 10, 8, 1.05, 0.55));

  const tailCount = 20;
  for (let i = 0; i < tailCount; i++) {
    const ringFrac = i / (tailCount - 1);
    const angle = (ringFrac * 2 - 1) * 1.18;
    const spreadX = Math.sin(angle) * (0.042 + hash01(i * 4, seed + 211) * 0.042);
    const spreadZ = (hash01(i * 4 + 1, seed + 223) - 0.5) * 0.068;
    const lenVar = 0.70 + hash01(i * 4 + 2, seed + 229) * 0.24;
    const waveX = (hash01(i * 4 + 3, seed + 233) - 0.5) * 0.042;
    const lockR = 0.024 + hash01(i * 5 + 2, seed + 241) * 0.008;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(spreadX * 0.16, 0.01, 0.01),
      new THREE.Vector3(spreadX * 0.52, -0.04, -0.145 + spreadZ * 0.35),
      new THREE.Vector3(spreadX * 1.02 + waveX, -0.34, -0.235 + spreadZ),
      new THREE.Vector3(spreadX * 1.22 - waveX * 0.7, -lenVar * 0.76, -0.205 + spreadZ * 1.15),
      new THREE.Vector3(spreadX * 0.90 + waveX * 0.4, -lenVar, -0.155 + spreadZ * 1.2),
    ]);
    tailParts.push(buildBishopStrand(curve, lockR, 0.0028, 12, 6, 1.45, 0.82));
  }
  const tailMesh = new THREE.Mesh(mergeSmoothParts(tailParts, disposables, false), hairMat);
  tailMesh.name = 'HorseTailMesh';
  tailMesh.castShadow = true;
  tailPivot.add(tailMesh);

  // --- 5. Four Sculpted Anatomical 2-Bone Analytical IK Legs (Seamless Coaxial Knee/Hock Joint Overlap!) ---
  interface LegRig {
    name: string;
    isFore: boolean;
    side: 1 | -1;
    hipPivot: THREE.Group;
    kneePivot: THREE.Group;
    lowerMesh: THREE.Mesh;
    paintLowerForBreed: (bSpec: HorseBreedSpec) => void;
    upperLen: number;
    lowerLen: number;
    bendDir: 1 | -1;
  }

  const legConfigs: Array<{
    name: string;
    isFore: boolean;
    side: 1 | -1;
    x: number;
    y: number;
    z: number;
    upperLen: number;
    lowerLen: number;
    bendDir: 1 | -1;
  }> = [
    { name: 'FL', isFore: true, side: 1, x: m.foreHipX * bx, y: m.foreHipY, z: m.foreHipZ, upperLen: m.foreUpperLen, lowerLen: m.foreLowerLen, bendDir: 1 },
    { name: 'FR', isFore: true, side: -1, x: -m.foreHipX * bx, y: m.foreHipY, z: m.foreHipZ, upperLen: m.foreUpperLen, lowerLen: m.foreLowerLen, bendDir: 1 },
    { name: 'RL', isFore: false, side: 1, x: m.hindHipX * bx, y: m.hindHipY, z: m.hindHipZ, upperLen: m.hindUpperLen, lowerLen: m.hindLowerLen, bendDir: -1 },
    { name: 'RR', isFore: false, side: -1, x: -m.hindHipX * bx, y: m.hindHipY, z: m.hindHipZ, upperLen: m.hindUpperLen, lowerLen: m.hindLowerLen, bendDir: -1 },
  ];

  const legRigs: LegRig[] = [];

  for (const cfg of legConfigs) {
    const hipPivot = new THREE.Group();
    hipPivot.name = `HorseLeg${cfg.name}HipPivot`;
    hipPivot.position.set(cfg.x, bodyLocalY(cfg.y), cfg.z);
    tagInteractivePart(hipPivot, {
      partId: `horse_leg_${cfg.name.toLowerCase()}`,
      label: `Articulated Leg ${cfg.name}`,
      roleSummary: '2-bone analytical law-of-cosines IK limb sculpted with anatomical forearm/gaskin, seamless joint overlap, tendons, fetlock, and shod hoof.',
      materialSpec: spec.label,
      loadOrRatingSpec: `Top speed ${spec.topSpeedKmh} km/h`,
      proceduralGeometryNote: 'Subdivided sculpted limb loft with coaxial ball-and-socket knee/hock cap, flexor tendon flute, sloped pastern, 52° hoof wall, and steel horseshoe.',
      realWorldMechanismNote: 'Analytically solves shoulder/hip and knee/hock pitch relative to ground plane.',
      joint: {
        jointId: `horse_leg_${cfg.name.toLowerCase()}_hip`,
        kind: 'hinge',
        axis: [1, 0, 0],
        pivotLocal: [cfg.x, bodyLocalY(cfg.y), cfg.z],
        minLimit: -1.15,
        maxLimit: 1.15,
        currentValue: 0,
      },
    });
    bodyPivot.add(hipPivot);

    // Sculpted upper limb loft with deep muscular shoulder/haunch torso blend, Chaikin chamfering,
    // Taubin smoothing, seam-welded normals, olecranon/calcaneus point-of-hock anatomy & coaxial joint overlap
    const achillesPinch = (th: number, lx: number, lz: number) => {
      const s = Math.sin(th);
      const pinch = Math.exp(-Math.pow((s + 0.22) / 0.34, 2));
      return { x: lx * (1 - 0.22 * pinch), z: lz };
    };
    const upperGeo = cfg.isFore
      ? buildSculptedLimbLoft(
          [
            // Deep deltoid/scapula shoulder skirt nested seamlessly into the lateral chest/withers wall
            { cx: -cfg.side * 0.086 * bx, cy: 0.205, cz: -0.012, rx: 0.058 * bx, rzFront: 0.088, rzBack: 0.096 },
            { cx: -cfg.side * 0.048 * bx, cy: 0.092, cz: 0.008, rx: 0.082 * bx, rzFront: 0.104, rzBack: 0.112 },
            // Broad triceps & posterior point-of-elbow (olecranon) blending out of the brisket
            { cx: -cfg.side * 0.018 * bx, cy: -0.038, cz: -0.014, rx: 0.074 * bx, rzFront: 0.086, rzBack: 0.116 },
            // Athletic extensor carpi radialis forearm belly
            { cx: -cfg.side * 0.006 * bx, cy: -0.155, cz: -0.006, rx: 0.061 * bx, rzFront: 0.072, rzBack: 0.082 },
            { cx: 0, cy: -0.285, cz: -0.002, rx: 0.047 * ls, rzFront: 0.054, rzBack: 0.056 },
            { cx: 0, cy: -0.395, cz: 0.0, rx: 0.040 * ls, rzFront: 0.044, rzBack: 0.044 },
            // Broad flat-fronted equine carpus (knee)
            { cx: 0, cy: -cfg.upperLen, cz: 0.002, rx: 0.044 * ls, rzFront: 0.048, rzBack: 0.046 },
            { cx: 0, cy: -cfg.upperLen - 0.026, cz: 0.0, rx: 0.028 * ls, rzFront: 0.030, rzBack: 0.030 },
          ],
          26,
          false,
          2,
          { chamferPasses: 1, taubinPasses: 3, taubinLambda: 0.36, taubinMu: -0.38 },
        )
      : buildSculptedLimbLoft(
          [
            // Full muscular gluteal/biceps-femoris haunch forming the true equine buttock contour up to the croup!
            { cx: -cfg.side * 0.106 * bx, cy: 0.276, cz: -0.020, rx: 0.078 * bx * cp, rzFront: 0.128, rzBack: 0.166 * cp },
            { cx: -cfg.side * 0.048 * bx, cy: 0.088, cz: 0.008, rx: 0.096 * bx * cp, rzFront: 0.150, rzBack: 0.168 * cp },
            // Forward-sweeping muscular stifle & upper thigh
            { cx: -cfg.side * 0.016 * bx, cy: -0.092, cz: 0.044, rx: 0.078 * bx * cp, rzFront: 0.124, rzBack: 0.122 },
            // Muscular gastrocnemius gaskin belly
            { cx: -cfg.side * 0.005 * bx, cy: -0.245, cz: 0.024, rx: 0.058 * ls, rzFront: 0.070, rzBack: 0.094 },
            // Taut pinched Achilles tendon hollow above the hock
            { cx: 0, cy: -0.395, cz: -0.002, rx: 0.038 * ls, rzFront: 0.043, rzBack: 0.068, sculpt: achillesPinch },
            // Crisp angular equine point-of-hock (calcaneus tuber)
            { cx: 0, cy: -cfg.upperLen + 0.008, cz: -0.004, rx: 0.042 * ls, rzFront: 0.044, rzBack: 0.078, sculpt: achillesPinch },
            { cx: 0, cy: -cfg.upperLen - 0.026, cz: 0.0, rx: 0.028 * ls, rzFront: 0.030, rzBack: 0.038 },
          ],
          26,
          false,
          2,
          { chamferPasses: 1, taubinPasses: 3, taubinLambda: 0.36, taubinMu: -0.38 },
        );

    const upperMesh = new THREE.Mesh(mergeSmoothParts([upperGeo], disposables, false), coatMat);
    upperMesh.name = `HorseLeg${cfg.name}Upper`;
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    hipPivot.add(upperMesh);

    const kneePivot = new THREE.Group();
    kneePivot.name = `HorseLeg${cfg.name}KneePivot`;
    kneePivot.position.set(0, -cfg.upperLen, 0);
    hipPivot.add(kneePivot);

    const cannonLen = cfg.lowerLen - 0.075;
    const tendonFlute = (th: number, lx: number, lz: number) => {
      const s = Math.sin(th);
      const flute = Math.exp(-Math.pow((s + 0.35) / 0.28, 2));
      return { x: lx * (1 - 0.17 * flute), z: lz };
    };

    // High-resolution Chaikin-chamfered, Taubin-smoothed, seam-welded lower limb, fetlock, pastern & 52° hoof
    const lowerLimbGeo = buildSculptedLimbLoft(
      [
        { cx: 0, cy: 0.028, cz: 0.0, rx: 0.030 * ls, rzFront: 0.032 * ls, rzBack: cfg.isFore ? 0.034 * ls : 0.044 * ls },
        { cx: 0, cy: 0.0, cz: 0.0, rx: 0.041 * ls, rzFront: 0.044 * ls, rzBack: cfg.isFore ? 0.044 * ls : 0.068 * ls },
        { cx: 0, cy: -0.052, cz: 0.0, rx: 0.033 * ls, rzFront: 0.037 * ls, rzBack: cfg.isFore ? 0.046 * ls : 0.052 * ls, sculpt: tendonFlute },
        { cx: 0, cy: -cannonLen * 0.52, cz: 0.0, rx: 0.027 * ls, rzFront: 0.032 * ls, rzBack: 0.042 * ls, sculpt: tendonFlute },
        { cx: 0, cy: -cannonLen + 0.038, cz: 0.0, rx: 0.029 * ls, rzFront: 0.034 * ls, rzBack: 0.042 * ls, sculpt: tendonFlute },
        // Rounded fetlock joint ball with subtle ergot prominence behind
        { cx: 0, cy: -cannonLen, cz: -0.005, rx: 0.037 * ls, rzFront: 0.038 * ls, rzBack: 0.049 * ls },
        // Slender 48° sloped pastern
        { cx: 0, cy: -cannonLen - 0.046, cz: 0.020, rx: 0.031 * ls, rzFront: 0.034 * ls, rzBack: 0.034 * ls },
        // Raised coronet band transitioning into 52° flared keratin hoof wall
        { cx: 0, cy: -cannonLen - 0.078, cz: 0.035, rx: 0.040 * ls, rzFront: 0.043 * ls, rzBack: 0.041 * ls },
        { cx: 0, cy: -cannonLen - 0.120, cz: 0.047, rx: 0.048 * ls, rzFront: 0.055 * ls, rzBack: 0.045 * ls },
        { cx: 0, cy: -cannonLen - 0.153, cz: 0.055, rx: 0.054 * ls, rzFront: 0.064 * ls, rzBack: 0.047 * ls },
        // Crisp 5mm beveled sole perimeter resting flat at ground contact
        { cx: 0, cy: -cannonLen - 0.158, cz: 0.055, rx: 0.052 * ls, rzFront: 0.062 * ls, rzBack: 0.045 * ls },
      ],
      26,
      true,
      2,
      { chamferPasses: 1, taubinPasses: 2, taubinLambda: 0.32, taubinMu: -0.34, endPinRings: 2 },
    );

    // Forged dark-steel horseshoe tucked cleanly inside the hoof wall footprint (zero bright halo outline!)
    const shoeY = -cannonLen - 0.1575;
    const shoeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.037 * ls, shoeY, 0.018),
      new THREE.Vector3(-0.047 * ls, shoeY, 0.062),
      new THREE.Vector3(0.0, shoeY, 0.106 * ls + 0.004),
      new THREE.Vector3(0.047 * ls, shoeY, 0.062),
      new THREE.Vector3(0.037 * ls, shoeY, 0.018),
    ]);
    const shoeGeo = buildBishopStrand(shoeCurve, 0.0044, 0.0044, 14, 6, 1.15, 0.0);

    const lowerParts: THREE.BufferGeometry[] = [lowerLimbGeo, shoeGeo];
    const lowerPartRoles: Array<'limb' | 'shoe' | 'feather'> = ['limb', 'shoe'];

    if (spec.feathering) {
      for (let f = 0; f < 6; f++) {
        const ang = ((f / 5) * 1.65 - 0.825) * Math.PI;
        const sx = Math.sin(ang) * 0.042;
        const sz = -Math.cos(ang) * 0.042 - 0.005;
        const fCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.7, -cannonLen + 0.07, sz * 0.7),
          new THREE.Vector3(sx * 1.25, -cannonLen - 0.02, sz * 1.25),
          new THREE.Vector3(sx * 1.65, -cannonLen - 0.145, sz * 1.5 + 0.01),
        ]);
        lowerParts.push(buildBishopStrand(fCurve, 0.024, 0.008, 7, 6, 1.35, 0.55));
        lowerPartRoles.push('feather');
      }
    }

    const lowerRanges: Array<{ role: typeof lowerPartRoles[number]; start: number; count: number }> = [];
    let runningLowerVert = 0;
    for (let idx = 0; idx < lowerParts.length; idx++) {
      const g = lowerParts[idx];
      const count = g.index ? g.index.count : g.getAttribute('position').count;
      lowerRanges.push({ role: lowerPartRoles[idx], start: runningLowerVert, count });
      runningLowerVert += count;
      paintGeoColor(g, '#ffffff');
    }

    const lowerMergedGeo = mergeSmoothParts(lowerParts, disposables, true);
    const lowerPosAttr = lowerMergedGeo.getAttribute('position');

    const paintLowerForBreed = (bSpec: HorseBreedSpec) => {
      const col = lowerMergedGeo.getAttribute('color');
      if (!col) return;
      const isDapple = bSpec.id === 'dapple_gray';
      // Match upper limb's shaded coat tone at the knee/hock junction so there is ZERO tonal jump!
      const cUpperMatch = new THREE.Color(isDapple ? '#87909c' : bSpec.coatHex).lerp(
        new THREE.Color(isDapple ? '#626b77' : bSpec.shadeHex),
        0.26,
      );
      const cDappleLight = new THREE.Color('#dfe5ed');
      const cPoints = new THREE.Color(bSpec.stockings ? '#f1ede5' : isDapple ? '#59616c' : bSpec.pointsHex);
      const cTendonShade = cPoints.clone().multiplyScalar(0.76);
      const cHoof = new THREE.Color(bSpec.hoofHex);
      const cCoronet = cHoof.clone().lerp(cPoints, 0.45);
      const cShoe = new THREE.Color('#3b4048');
      const cFeather = new THREE.Color('#f4f0e8');
      const tmp = new THREE.Color();

      const hoofTopY = -cannonLen - 0.082;
      const coronetTopY = -cannonLen - 0.065;
      const sockTopY = bSpec.stockings ? -cannonLen * 0.18 : -0.055;
      const sockFade = bSpec.stockings ? 0.075 : 0.095;

      for (const seg of lowerRanges) {
        if (seg.role === 'limb') {
          for (let i = seg.start; i < seg.start + seg.count; i++) {
            const px = lowerPosAttr.getX(i);
            const py = lowerPosAttr.getY(i);
            const pz = lowerPosAttr.getZ(i);
            if (py <= hoofTopY) {
              const hf = Math.max(0, Math.min(1, (hoofTopY - py) / 0.078));
              // Subtle vertical keratin horn tubules + sole bevel darkening
              const striation = 0.96 + 0.04 * Math.sin(Math.atan2(px, pz - 0.048) * 22);
              tmp.copy(cHoof).multiplyScalar((1.08 - hf * 0.25) * striation);
            } else if (py <= coronetTopY) {
              const t = (py - hoofTopY) / (coronetTopY - hoofTopY);
              tmp.copy(cCoronet).lerp(cPoints, t);
            } else {
              if (py < sockTopY) {
                tmp.copy(cPoints);
              } else {
                const blend = smootherstep01(sockTopY, sockTopY + sockFade, py);
                tmp.copy(cPoints).lerp(cUpperMatch, blend);
                if (isDapple && blend > 0.05) {
                  const mott =
                    0.5 + 0.5 * Math.sin(px * 68 + cfg.side * 1.3) * Math.cos(py * 52 + pz * 62);
                  tmp.lerp(cDappleLight, blend * Math.pow(mott, 2.2) * 0.26);
                }
              }
              // Subtle flexor tendon flute contour shadow along the cannon bone
              if (!bSpec.stockings && py > -cannonLen + 0.02 && py < -0.02) {
                const groove =
                  Math.exp(-Math.pow((pz + 0.012) / 0.014, 2)) * smootherstep01(0.012, 0.026, Math.abs(px));
                tmp.lerp(cTendonShade, groove * 0.28);
              }
            }
            col.setXYZ(i, tmp.r, tmp.g, tmp.b);
          }
        } else if (seg.role === 'shoe') {
          for (let i = seg.start; i < seg.start + seg.count; i++) col.setXYZ(i, cShoe.r, cShoe.g, cShoe.b);
        } else {
          for (let i = seg.start; i < seg.start + seg.count; i++) col.setXYZ(i, cFeather.r, cFeather.g, cFeather.b);
        }
      }
      col.needsUpdate = true;
    };
    paintLowerForBreed(spec);

    const lowerMesh = new THREE.Mesh(lowerMergedGeo, legMat);
    lowerMesh.name = `HorseLeg${cfg.name}Lower`;
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;
    kneePivot.add(lowerMesh);

    legRigs.push({
      name: cfg.name,
      isFore: cfg.isFore,
      side: cfg.side,
      hipPivot,
      kneePivot,
      lowerMesh,
      paintLowerForBreed,
      upperLen: cfg.upperLen,
      lowerLen: cfg.lowerLen,
      bendDir: cfg.bendDir,
    });
  }

  // --- 6. Removable AAA Sculpted Saddle & Fitted Bridle Tack (Flush Barrel-Hugging Flaps + 3 PBR Materials!) ---
  const saddleGroup = new THREE.Group();
  saddleGroup.name = 'HorseSaddleGroup';
  saddleGroup.visible = saddleMounted;
  bodyPivot.add(saddleGroup);

  const seatTopLocalY = bodyLocalY(m.saddleSeatY - 0.052);

  // 6A. Contoured Quilted Fabric Saddle Pad (roughness 0.88, contrast piping!)
  const padGeo = buildContouredSaddlePad(bx, m.bodyCenterY, m.saddleSeatZ - 0.005, 0.015, 0.29, 1.05, 24, 12);
  const saddlePadMesh = new THREE.Mesh(mergeSmoothParts([padGeo], disposables, false), padFabricMat);
  saddlePadMesh.name = 'HorseSaddlePadMesh';
  saddlePadMesh.castShadow = true;
  saddlePadMesh.receiveShadow = true;
  saddleGroup.add(saddlePadMesh);

  // 6B. Grained Leather Saddle Tree seated FLUSH onto the saddle pad + Fitted Barrel-Hugging Teardrop Flaps
  const leatherParts: THREE.BufferGeometry[] = [];

  const saddleTreeGeo = buildSculptedSpineLoft(
    [
      { cx: 0, cy: seatTopLocalY + 0.044, cz: m.saddleSeatZ - 0.215, rx: 0.132 * bx, ryTop: 0.028, ryBot: 0.042 },
      { cx: 0, cy: seatTopLocalY + 0.014, cz: m.saddleSeatZ - 0.155, rx: 0.172 * bx, ryTop: 0.024, ryBot: 0.052 },
      { cx: 0, cy: seatTopLocalY - 0.016, cz: m.saddleSeatZ - 0.045, rx: 0.176 * bx, ryTop: 0.020, ryBot: 0.062 },
      { cx: 0, cy: seatTopLocalY - 0.008, cz: m.saddleSeatZ + 0.065, rx: 0.158 * bx, ryTop: 0.022, ryBot: 0.066 },
      { cx: 0, cy: seatTopLocalY + 0.024, cz: m.saddleSeatZ + 0.160, rx: 0.142 * bx, ryTop: 0.028, ryBot: 0.064 },
      { cx: 0, cy: seatTopLocalY + 0.044, cz: m.saddleSeatZ + 0.208, rx: 0.095 * bx, ryTop: 0.024, ryBot: 0.046 },
    ],
    20,
    2,
  );
  leatherParts.push(saddleTreeGeo);

  // Always embed Western ranch horn vertices in saddleLeatherMesh so live breed-switching (e.g. Palomino) toggles it cleanly with 0 extra draw calls!
  const hornVertStart = saddleTreeGeo.index ? saddleTreeGeo.index.count : saddleTreeGeo.getAttribute('position').count;
  const hornPost = new THREE.CylinderGeometry(0.018, 0.025, 0.088, 12);
  hornPost.rotateX(-0.14);
  hornPost.translate(0, seatTopLocalY + 0.088, m.saddleSeatZ + 0.190);
  leatherParts.push(hornPost);
  const hornCap = new THREE.CylinderGeometry(0.036, 0.023, 0.019, 14);
  hornCap.rotateX(-0.14);
  hornCap.translate(0, seatTopLocalY + 0.133, m.saddleSeatZ + 0.183);
  leatherParts.push(hornCap);
  const hornVertEnd =
    hornVertStart +
    (hornPost.index ? hornPost.index.count : hornPost.getAttribute('position').count) +
    (hornCap.index ? hornCap.index.count : hornCap.getAttribute('position').count);

  // Contoured anatomical leather girth strap wrapping visibly & snugly under the heart-girth barrel
  const girthCurvePts: THREE.Vector3[] = [];
  const girthZ = m.saddleSeatZ + 0.092;
  const girthRx = 0.278 * bx;
  const girthRy = 0.324;
  const girthCenterY = bodyLocalY(1.186);
  for (let i = 0; i <= 22; i++) {
    const t = i / 22;
    const ang = -Math.PI * 0.08 - t * Math.PI * 0.84;
    const gx = Math.cos(ang) * girthRx;
    const gy = girthCenterY + Math.sin(ang) * girthRy;
    girthCurvePts.push(new THREE.Vector3(gx, gy, girthZ));
  }
  leatherParts.push(buildBishopStrand(new THREE.CatmullRomCurve3(girthCurvePts), 0.017, 0.017, 22, 8, 1.75, 0.0));

  for (const s of [-1, 1] as const) {
    // Sleek barrel-hugging contoured teardrop saddle flap (ZERO floating gap!)
    leatherParts.push(buildFittedSaddleFlap(s, bx, m.bodyCenterY, m.saddleSeatZ));

    const [topX, topY] = sampleHorseBarrelSurface(s, 0.48, m.saddleSeatZ + 0.048, bx, m.bodyCenterY, 0.036);
    const [midX, midY] = sampleHorseBarrelSurface(s, 1.10, m.saddleSeatZ + 0.044, bx, m.bodyCenterY, 0.038);
    const stirrupLeatherCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(topX, topY, m.saddleSeatZ + 0.048),
      new THREE.Vector3(midX, midY, m.saddleSeatZ + 0.044),
      new THREE.Vector3(s * (0.288 * bx), seatTopLocalY - 0.435, m.saddleSeatZ + 0.040),
    ]);
    leatherParts.push(buildBishopStrand(stirrupLeatherCurve, 0.0095, 0.0095, 10, 6, 1.55, 0.0));
  }

  const saddleLeatherGeo = mergeSmoothParts(leatherParts, disposables, false);
  const saddleLeatherPosAttr = saddleLeatherGeo.getAttribute('position') as THREE.BufferAttribute;
  const hornRestPos = new Float32Array((hornVertEnd - hornVertStart) * 3);
  for (let i = hornVertStart; i < hornVertEnd; i++) {
    const src = i * 3;
    const dst = (i - hornVertStart) * 3;
    hornRestPos[dst] = saddleLeatherPosAttr.array[src];
    hornRestPos[dst + 1] = saddleLeatherPosAttr.array[src + 1];
    hornRestPos[dst + 2] = saddleLeatherPosAttr.array[src + 2];
  }
  const syncWesternHornForBreed = (bSpec: HorseBreedSpec) => {
    const arr = saddleLeatherPosAttr.array as Float32Array;
    const hideCy = seatTopLocalY + 0.022;
    const hideCz = m.saddleSeatZ + 0.175;
    for (let i = hornVertStart; i < hornVertEnd; i++) {
      const o = i * 3;
      const d = (i - hornVertStart) * 3;
      if (bSpec.westernHorn) {
        arr[o] = hornRestPos[d];
        arr[o + 1] = hornRestPos[d + 1];
        arr[o + 2] = hornRestPos[d + 2];
      } else {
        // Tuck scaled non-degenerate geometry cleanly inside the solid leather pommel arch
        arr[o] = hornRestPos[d] * 0.15;
        arr[o + 1] = hideCy + (hornRestPos[d + 1] - hideCy) * 0.12;
        arr[o + 2] = hideCz + (hornRestPos[d + 2] - hideCz) * 0.15;
      }
    }
    saddleLeatherPosAttr.needsUpdate = true;
    saddleLeatherGeo.computeBoundingBox();
    saddleLeatherGeo.computeBoundingSphere();
  };
  syncWesternHornForBreed(spec);

  const saddleLeatherMesh = new THREE.Mesh(saddleLeatherGeo, leatherMat);
  saddleLeatherMesh.name = 'HorseSaddleLeatherMesh';
  saddleLeatherMesh.castShadow = true;
  saddleLeatherMesh.receiveShadow = true;
  saddleGroup.add(saddleLeatherMesh);

  // 6C. Polished Brass / Steel Hardware (Fillis Stirrup Irons, Girth Roller Buckles & Saddle Conchos)
  const metalParts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1] as const) {
    const sx = s * (0.288 * bx);
    const ironY = seatTopLocalY - 0.485;
    const ironZ = m.saddleSeatZ + 0.040;
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, ironY - 0.042, ironZ - 0.052),
      new THREE.Vector3(sx, ironY + 0.012, ironZ - 0.048),
      new THREE.Vector3(sx, ironY + 0.056, ironZ),
      new THREE.Vector3(sx, ironY + 0.012, ironZ + 0.048),
      new THREE.Vector3(sx, ironY - 0.042, ironZ + 0.052),
    ]);
    metalParts.push(buildBishopStrand(archCurve, 0.0068, 0.0068, 14, 7, 1.15, 0.0));
    const tread = new THREE.BoxGeometry(0.035, 0.010, 0.106);
    tread.translate(sx, ironY - 0.044, ironZ);
    metalParts.push(tread);

    // Girth roller buckle seated directly ON the anatomical leather girth strap below the saddle flap
    const bAng = -Math.PI * 0.16;
    const buckle = new THREE.TorusGeometry(0.015, 0.0038, 7, 14);
    buckle.rotateY(Math.PI / 2);
    buckle.translate(s * Math.cos(bAng) * (girthRx + 0.006), girthCenterY + Math.sin(bAng) * girthRy, girthZ);
    metalParts.push(buckle);

    const [cx, cy, cz] = sampleHorseBarrelSurface(s, 0.56, m.saddleSeatZ - 0.07, bx, m.bodyCenterY, 0.038);
    const concho = new THREE.CylinderGeometry(spec.westernHorn ? 0.015 : 0.0085, spec.westernHorn ? 0.015 : 0.0085, 0.006, 12);
    concho.rotateZ(Math.PI / 2);
    concho.translate(cx, cy, cz);
    metalParts.push(concho);
  }
  const saddleMetalMesh = new THREE.Mesh(mergeSmoothParts(metalParts, disposables, false), tackMetalMat);
  saddleMetalMesh.name = 'HorseSaddleMetalMesh';
  saddleMetalMesh.castShadow = true;
  saddleGroup.add(saddleMetalMesh);

  // 6D. Complete Fitted Equestrian Headstall Bridle & Draped Reins (contoured cavesson noseband, flush buckles & snaffle bit!)
  const bridleGroup = new THREE.Group();
  bridleGroup.name = 'HorseBridleGroup';
  bridleGroup.visible = saddleMounted;
  headPivot.add(bridleGroup);

  const bridleParts: THREE.BufferGeometry[] = [];
  const bridleRoles: Array<'leather' | 'metal' | 'rein'> = [];

  // Contoured anatomical cavesson noseband sampled directly around the Taubin-smoothed skull mesh (ZERO pinching or floating!)
  const nosePts: THREE.Vector3[] = [];
  for (let k = 0; k <= 16; k++) {
    const th = -Math.PI * 0.5 + (k / 16) * Math.PI * 2;
    nosePts.push(sampleSkullSurface(0.675, th, 0.0052));
  }
  bridleParts.push(buildBishopStrand(new THREE.CatmullRomCurve3(nosePts), 0.0070, 0.0070, 20, 6, 1.35, 0.0));
  bridleRoles.push('leather');

  const crownCurve = new THREE.CatmullRomCurve3([
    sampleSkullSurface(0.205, sideSkullTheta(-1, 0.08), 0.0058),
    sampleSkullSurface(0.165, sideSkullTheta(-1, 0.72), 0.0062),
    sampleSkullSurface(0.145, Math.PI * 0.5, 0.0064),
    sampleSkullSurface(0.165, sideSkullTheta(1, 0.72), 0.0062),
    sampleSkullSurface(0.205, sideSkullTheta(1, 0.08), 0.0058),
  ]);
  bridleParts.push(buildBishopStrand(crownCurve, 0.0074, 0.0074, 14, 6, 1.45, 0.0));
  bridleRoles.push('leather');

  // Swept leather browband sampled directly ON the exterior forehead contour (+6.4mm proud) cleanly beneath the arched forelock (+22mm)
  const browCurve = new THREE.CatmullRomCurve3([
    sampleSkullSurface(0.208, sideSkullTheta(-1, 0.10), 0.0060),
    sampleSkullSurface(0.272, sideSkullTheta(-1, 0.78), 0.0064),
    sampleSkullSurface(0.302, Math.PI * 0.5, 0.0066),
    sampleSkullSurface(0.272, sideSkullTheta(1, 0.78), 0.0064),
    sampleSkullSurface(0.208, sideSkullTheta(1, 0.10), 0.0060),
  ]);
  bridleParts.push(buildBishopStrand(browCurve, 0.0070, 0.0070, 16, 6, 1.5, 0.0));
  bridleRoles.push('leather');

  for (let b = -2; b <= 2; b++) {
    const th = Math.PI * 0.5 - b * 0.28;
    const rf = 0.302 - Math.abs(b) * 0.014;
    const pt = sampleSkullSurface(rf, th, 0.0102);
    const stud = new THREE.SphereGeometry(0.0038, 8, 6);
    stud.translate(pt.x, pt.y, pt.z);
    bridleParts.push(stud);
    bridleRoles.push('metal');
  }

  const throatCurve = new THREE.CatmullRomCurve3([
    sampleSkullSurface(0.205, sideSkullTheta(-1, 0.04), 0.0058),
    sampleSkullSurface(0.195, sideSkullTheta(-1, -0.78), 0.0065),
    sampleSkullSurface(0.185, -Math.PI * 0.5, 0.0075),
    sampleSkullSurface(0.195, sideSkullTheta(1, -0.78), 0.0065),
    sampleSkullSurface(0.205, sideSkullTheta(1, 0.04), 0.0058),
  ]);
  bridleParts.push(buildBishopStrand(throatCurve, 0.0062, 0.0062, 14, 6, 1.3, 0.0));
  bridleRoles.push('leather');

  // Snaffle bit mouthpiece bar bridging cleanly across the lip commissures into both bit rings
  const bitL = sampleSkullSurface(0.79, sideSkullTheta(1, -0.14), 0.0075);
  const bitR = sampleSkullSurface(0.79, sideSkullTheta(-1, -0.14), 0.0075);
  const bitSpan = Math.max(0.10, Math.abs(bitL.x - bitR.x));
  const bitMouthBar = new THREE.CylinderGeometry(0.0042, 0.0042, bitSpan, 10);
  bitMouthBar.rotateZ(Math.PI / 2);
  bitMouthBar.translate(0, bitL.y, bitL.z);
  bridleParts.push(bitMouthBar);
  bridleRoles.push('metal');

  for (const s of [-1, 1] as const) {
    const bitPt = s === 1 ? bitL : bitR;
    const bitRing = new THREE.TorusGeometry(0.020, 0.0042, 8, 16);
    bitRing.rotateY(Math.PI / 2);
    bitRing.translate(bitPt.x, bitPt.y, bitPt.z);
    bridleParts.push(bitRing);
    bridleRoles.push('metal');

    // Cheekpiece strap sampled proud of the supraorbital & zygomatic cheek contour (ZERO dotted cheek clipping!)
    const cheekCurve = new THREE.CatmullRomCurve3([
      sampleSkullSurface(0.208, sideSkullTheta(s, 0.08), 0.0060),
      sampleSkullSurface(0.385, sideSkullTheta(s, -0.02), 0.0062),
      sampleSkullSurface(0.585, sideSkullTheta(s, -0.10), 0.0060),
      new THREE.Vector3(bitPt.x, bitPt.y + 0.004, bitPt.z - 0.004),
    ]);
    bridleParts.push(buildBishopStrand(cheekCurve, 0.0068, 0.0066, 14, 6, 1.45, 0.0));
    bridleRoles.push('leather');

    // Low-profile cheekpiece keeper buckle seated FLUSH on cheekCurve.getPoint(0.38) & aligned to strap tangent!
    const bPt = cheekCurve.getPoint(0.38);
    const bTan = cheekCurve.getTangent(0.38).normalize();
    const cheekBuckle = new THREE.BoxGeometry(0.0056, 0.014, 0.012);
    const bQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), bTan);
    cheekBuckle.applyQuaternion(bQuat);
    cheekBuckle.translate(bPt.x, bPt.y, bPt.z);
    bridleParts.push(cheekBuckle);
    bridleRoles.push('metal');

    const reinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.068, -0.238, 0.282),
      new THREE.Vector3(s * 0.145, -0.365, 0.065),
      new THREE.Vector3(s * 0.172, -0.385, -0.215),
      new THREE.Vector3(s * 0.115, -0.285, -0.495),
    ]);
    bridleParts.push(buildBishopStrand(reinCurve, 0.0072, 0.0072, 14, 6, 1.5, 0.0));
    bridleRoles.push('rein');
  }

  const bridleRanges: Array<{ role: 'leather' | 'metal' | 'rein'; isRein: boolean; start: number; count: number }> = [];
  let runningBridleVert = 0;
  for (let idx = 0; idx < bridleParts.length; idx++) {
    const g = bridleParts[idx];
    const count = g.index ? g.index.count : g.getAttribute('position').count;
    const isRein = bridleRoles[idx] === 'rein';
    bridleRanges.push({ role: bridleRoles[idx], isRein, start: runningBridleVert, count });
    runningBridleVert += count;
    paintGeoColor(g, '#ffffff');
  }
  const bridleMergedGeo = mergeSmoothParts(bridleParts, disposables, true);
  const bridlePosAttr = bridleMergedGeo.getAttribute('position') as THREE.BufferAttribute;
  const bridleUvAttr = bridleMergedGeo.getAttribute('uv') as THREE.BufferAttribute;
  const bridleRestPos = new Float32Array(bridlePosAttr.array as Float32Array);
  const reinRanges = bridleRanges.filter((r) => r.isRein);

  const deformReinsToWithers = (
    headPitch: number,
    headYaw: number,
    headRoll: number,
    pollDx: number,
    pollDy: number,
    pollDz: number,
  ) => {
    const posArr = bridlePosAttr.array as Float32Array;
    const cP = Math.cos(-headPitch);
    const sP = Math.sin(-headPitch);
    const cY = Math.cos(-headYaw);
    const sY = Math.sin(-headYaw);
    const cR = Math.cos(-headRoll);
    const sR = Math.sin(-headRoll);

    for (const seg of reinRanges) {
      for (let i = seg.start; i < seg.start + seg.count; i++) {
        const t = bridleUvAttr.getY(i); // 0 = bit ring on head, 1 = rear rein anchor near withers/pommel
        const w = smootherstep01(0.06, 0.94, t);
        const o = i * 3;
        const rx = bridleRestPos[o];
        const ry = bridleRestPos[o + 1];
        const rz = bridleRestPos[o + 2];

        // Target anchor stays planted in neckPivot space near the withers/pommel, then transforms back into headPivot local space
        const tx0 = rx - pollDx;
        const ty0 = ry - pollDy;
        const tz0 = rz - pollDz;
        // Inverse Y (yaw) -> Inverse X (pitch) -> Inverse Z (roll) matching Three.js XYZ Euler inverse
        const tx1 = tx0 * cY + tz0 * sY;
        const tz1 = -tx0 * sY + tz0 * cY;
        const ty2 = ty0 * cP - tz1 * sP;
        const tz2 = ty0 * sP + tz1 * cP;
        const tx3 = tx1 * cR - ty2 * sR;
        const ty3 = tx1 * sR + ty2 * cR;

        posArr[o] = rx + (tx3 - rx) * w;
        posArr[o + 1] = ry + (ty3 - ry) * w;
        posArr[o + 2] = rz + (tz2 - rz) * w;
      }
    }
    bridlePosAttr.needsUpdate = true;
  };

  const paintBridleForBreed = (bSpec: HorseBreedSpec) => {
    const col = bridleMergedGeo.getAttribute('color');
    if (!col) return;
    const cLeather = new THREE.Color(bSpec.saddleHex);
    const cMetal = new THREE.Color(bSpec.metalHex);
    for (const seg of bridleRanges) {
      const c = seg.role === 'metal' ? cMetal : cLeather;
      for (let i = seg.start; i < seg.start + seg.count; i++) {
        col.setXYZ(i, c.r, c.g, c.b);
      }
    }
    col.needsUpdate = true;
  };
  paintBridleForBreed(spec);

  const bridleMesh = new THREE.Mesh(bridleMergedGeo, bridleMat);
  bridleMesh.name = 'HorseBridleMesh';
  bridleMesh.castShadow = true;
  bridleGroup.add(bridleMesh);

  // Apply gait pose + live cervical spine muscle bulge & skin tension deformation
  const applyGaitPose = (tSec: number, dt = 0.016, snapPhysics = false) => {
    const pose = sampleHorseGaitPose(gaitId, tSec);
    const curSpec = HORSE_BREEDS[breedId];
    const whinny01 = Math.min(1, whinnyTimer / 1.1);
    const joy01 = Math.min(1, joyTimer / 1.6);

    const neckTargets = computeNeckPoseTargets(
      gaitId,
      pose,
      tSec,
      userNeckFlexion,
      userNeckBend,
      curSpec.neckArch,
      whinny01,
      joy01,
    );
    if (snapPhysics) {
      neckPhys.flexion = neckTargets.flexion;
      neckPhys.flexionVel = 0;
      neckPhys.lateralBend = neckTargets.lateralBend;
      neckPhys.lateralBendVel = 0;
      neckPhys.exertion = neckTargets.exertion;
      neckPhys.exertionVel = 0;
      neckPhys.foreDriveL = neckTargets.foreDriveL;
      neckPhys.foreDriveR = neckTargets.foreDriveR;
      neckPhys.breathPulse = neckTargets.breathPulse;
      stepNeckPhysics(neckPhys, neckTargets, 0.001);
    } else {
      stepNeckPhysics(neckPhys, neckTargets, dt);
    }
    deformNeckAndMane(neckPhys);

    const pollFrame = evaluateNeckSpineFrame(0.95, neckPhys);
    bodyPivot.position.y = m.bodyCenterY + pose.bodyBobY;
    bodyPivot.rotation.x = pose.bodyPitchRad;
    neckPivot.rotation.x = pose.neckPitchRad * 0.55;
    const headPosX = pollPos.x + pollFrame.dx;
    const headPosY = pollPos.y + pollFrame.dy;
    const headPosZ = pollPos.z + pollFrame.dz;
    headPivot.position.set(headPosX, headPosY, headPosZ);
    const headPitch =
      pose.headPitchRad +
      pollFrame.dPitch * 0.62 +
      (whinnyTimer > 0 ? Math.sin(whinnyTimer * 18) * 0.085 : 0);
    const headYaw =
      pollFrame.dYaw + (joyTimer > 0 ? Math.sin(tSec * 5.2) * 0.12 : Math.sin(tSec * 0.58) * 0.028);
    const headRoll = pollFrame.dRoll * 0.55;
    headPivot.rotation.x = headPitch;
    headPivot.rotation.y = headYaw;
    headPivot.rotation.z = headRoll;
    deformForelockToHead(headPitch, headYaw, headRoll, headPosX, headPosY, headPosZ);
    deformReinsToWithers(headPitch, headYaw, headRoll, pollFrame.dx, pollFrame.dy, pollFrame.dz);
    tailPivot.rotation.x = curSpec.tailCarriage + pose.tailLiftRad;
    tailPivot.rotation.z = Math.sin(tSec * (gaitId === 'idle' ? 1.8 : 4.6)) * 0.085;

    for (let i = 0; i < legRigs.length; i++) {
      const rig = legRigs[i];
      const tgt = pose.legTargets[i];
      const ik = solveHorseLegIk(tgt.y, tgt.z, rig.upperLen, rig.lowerLen, rig.bendDir);
      rig.hipPivot.rotation.x = ik.upperPitchRad;
      rig.kneePivot.rotation.x = ik.lowerPitchRad;
    }
    return pose;
  };
  const initPose = applyGaitPose(0, 0.016, true);
  neckGeo.computeBoundingBox();
  neckGeo.computeBoundingSphere();
  maneGeo.computeBoundingBox();
  maneGeo.computeBoundingSphere();
  bridleMergedGeo.computeBoundingBox();
  bridleMergedGeo.computeBoundingSphere();

  // Grounding & centering safeguard
  root.updateMatrixWorld(true);
  const restBox = new THREE.Box3().setFromObject(root);
  const groundShiftY = Number.isFinite(restBox.min.y) ? -restBox.min.y : 0;
  const centerShiftX = Number.isFinite(restBox.min.x) ? -(restBox.min.x + restBox.max.x) * 0.5 : 0;
  const centerShiftZ = Number.isFinite(restBox.min.z) ? -(restBox.min.z + restBox.max.z) * 0.5 : 0;
  const baseBodyCenterY = m.bodyCenterY + groundShiftY;
  bodyPivot.position.set(centerShiftX, baseBodyCenterY + initPose.bodyBobY, centerShiftZ);

  // Canonical VRM 1.0 Rider Mount Sockets
  const seatWorldY = Number((m.saddleSeatY + groundShiftY).toFixed(3));
  const seatWorldZ = Number((m.saddleSeatZ + centerShiftZ).toFixed(3));
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'horse_saddle_sit',
      role: 'sit_bone',
      vrmBone: 'hips',
      label: 'Rider Saddle Seat',
      gripPose: 'seated',
      position: [centerShiftX, seatWorldY, seatWorldZ],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'horse_rein_hand_l',
      role: 'hand_grip_l',
      vrmBone: 'leftHand',
      label: 'Left Rein Grip',
      gripPose: 'power_grip',
      position: [centerShiftX + 0.16, seatWorldY + 0.16, Number((seatWorldZ + 0.34).toFixed(3))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'horse_rein_hand_r',
      role: 'hand_grip_r',
      vrmBone: 'rightHand',
      label: 'Right Rein Grip',
      gripPose: 'power_grip',
      position: [centerShiftX - 0.16, seatWorldY + 0.16, Number((seatWorldZ + 0.34).toFixed(3))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'horse_stirrup_foot_l',
      role: 'foot_rest_l',
      vrmBone: 'leftFoot',
      label: 'Left Stirrup Iron',
      gripPose: 'seated',
      position: [centerShiftX + 0.30 * bx, Number((seatWorldY - 0.54).toFixed(3)), Number((seatWorldZ + 0.040).toFixed(3))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'horse_stirrup_foot_r',
      role: 'foot_rest_r',
      vrmBone: 'rightFoot',
      label: 'Right Stirrup Iron',
      gripPose: 'seated',
      position: [centerShiftX - 0.30 * bx, Number((seatWorldY - 0.54).toFixed(3)), Number((seatWorldZ + 0.040).toFixed(3))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'horse_look_forward',
      role: 'look_target',
      vrmBone: 'head',
      label: 'Trail Horizon Focus',
      gripPose: 'open_palm',
      position: [centerShiftX, Number((seatWorldY + 0.52).toFixed(3)), Number((2.2 + centerShiftZ).toFixed(3))],
      rotationEuler: [0, 0, 0],
    },
  ];

  const syncVisualToggles = () => {
    saddleGroup.visible = saddleMounted;
    bridleGroup.visible = saddleMounted;
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): LivestockHorseOverlaySnapshot => {
      const curSpec = HORSE_BREEDS[breedId];
      const gaitSpec = HORSE_GAIT_LABELS[gaitId];
      return {
        kind: 'livestock_horse',
        horseName: curSpec.label,
        breedId,
        breedNote: curSpec.originNote,
        weightKg: curSpec.weightKg,
        heightHands: curSpec.heightHands,
        topSpeedKmh: curSpec.topSpeedKmh,
        gaitId,
        gaitLabel: gaitSpec.label,
        currentSpeedKmh: gaitSpec.speedKmh,
        saddleMounted,
        maneStyleIdx,
        neckFlexion: Number(userNeckFlexion.toFixed(2)),
        neckBend: Number(userNeckBend.toFixed(2)),
        neckMuscleBulge01: Number(neckPhys.muscleBulge01.toFixed(2)),
        neckSkinTension01: Number(neckPhys.skinTension01.toFixed(2)),
        happiness01: Number(happiness01.toFixed(2)),
        petsGiven,
        treatsFed,
        breeds: HORSE_BREED_ORDER.map((id) => ({ id, shortLabel: HORSE_BREEDS[id].shortLabel })),
        gaits: HORSE_GAIT_ORDER.map((id) => ({ id, label: HORSE_GAIT_LABELS[id].label })),
        lastEvent,
      };
    },
    dispatchAction: (action: string, payload?: string) => {
      if (action === 'horse_set_gait' && payload && HORSE_GAIT_ORDER.includes(payload as HorseGaitId)) {
        gaitId = payload as HorseGaitId;
        const gSpec = HORSE_GAIT_LABELS[gaitId];
        foleySynth.triggerImpact(
          gaitId === 'gallop' || gaitId === 'rear' ? 2.1 : 1.2,
          0.3,
          { profile: 'hollow_wood', baseFreqHz: gaitId === 'rear' ? 260 : 145, resonance: 0.25, decaySec: 0.1 },
        );
        lastEvent =
          gaitId === 'rear'
            ? `${HORSE_BREEDS[breedId].label} rears majestically!`
            : `Gait shifted to ${gSpec.label} (${gSpec.speedKmh.toFixed(1)} km/h).`;
        return { toast: lastEvent };
      }
      if (action === 'horse_set_neck_flexion' && payload !== undefined) {
        const val = Number(payload);
        if (Number.isFinite(val)) {
          userNeckFlexion = Math.max(-1, Math.min(1, val));
          lastEvent =
            userNeckFlexion > 0.25
              ? 'Neck collected into dressage arch — splenius crest engaged.'
              : userNeckFlexion < -0.25
                ? 'Neck extended long & low — nuchal ligament taut.'
                : 'Neck carriage balanced in athletic neutral frame.';
          return;
        }
      }
      if (action === 'horse_set_neck_bend' && payload !== undefined) {
        const val = Number(payload);
        if (Number.isFinite(val)) {
          userNeckBend = Math.max(-1, Math.min(1, val));
          lastEvent =
            Math.abs(userNeckBend) > 0.15
              ? `Lateral cervical bend ${userNeckBend < 0 ? 'left' : 'right'} — asymmetric muscle tension active.`
              : 'Cervical spine aligned straight.';
          return;
        }
      }
      if (action === 'horse_reset_neck_pose') {
        userNeckFlexion = 0;
        userNeckBend = 0;
        lastEvent = 'Neck pose reset to natural athletic carriage.';
        return { toast: lastEvent };
      }
      if (action === 'horse_set_breed' && payload && HORSE_BREED_ORDER.includes(payload as HorseBreedId)) {
        breedId = payload as HorseBreedId;
        const nextSpec = HORSE_BREEDS[breedId];
        const nextCoatTex = getCoatTex(breedId);
        coatMat.map = nextCoatTex;
        coatMat.color.set(nextCoatTex ? '#ffffff' : nextSpec.coatHex);
        coatMat.roughness = breedId === 'black_arabian' ? 0.36 : 0.50;
        coatMat.needsUpdate = true;

        hairMat.color.set(nextSpec.maneHex);
        leatherMat.color.set(nextSpec.saddleHex);
        tackMetalMat.color.set(nextSpec.metalHex);

        const nextPadTex = getPadTex(breedId);
        padFabricMat.map = nextPadTex;
        padFabricMat.color.set(nextPadTex ? '#ffffff' : nextSpec.blanketHex);
        padFabricMat.needsUpdate = true;

        paintHeadForBreed(nextSpec);
        paintBridleForBreed(nextSpec);
        syncWesternHornForBreed(nextSpec);
        for (const rig of legRigs) {
          rig.paintLowerForBreed(nextSpec);
        }
        lastEvent = `Coat switched to ${nextSpec.label} (${nextSpec.weightKg} kg, ${nextSpec.heightHands} hh).`;
        return { toast: lastEvent };
      }
      if (action === 'horse_toggle_saddle') {
        saddleMounted = !saddleMounted;
        syncVisualToggles();
        foleySynth.triggerImpact(1.4, 0.35, { profile: 'hollow_wood', baseFreqHz: 240, resonance: 0.2, decaySec: 0.12 });
        lastEvent = saddleMounted
          ? `${HORSE_BREEDS[breedId].westernHorn ? 'Western ranch' : 'English'} saddle & bridle mounted.`
          : 'Saddle & bridle removed — riding bareback.';
        return { toast: lastEvent };
      }
      if (action === 'horse_pet') {
        petsGiven += 1;
        happiness01 = Math.min(1, happiness01 + 0.05);
        joyTimer = 1.6;
        foleySynth.triggerImpact(0.9, 0.28, { profile: 'hollow_wood', baseFreqHz: 210, resonance: 0.3, decaySec: 0.12 });
        lastEvent = `Gentle nicker! ${HORSE_BREEDS[breedId].label} loves neck pats (${petsGiven} pets).`;
        return { toast: lastEvent };
      }
      if (action === 'horse_feed_apple') {
        treatsFed += 1;
        happiness01 = Math.min(1, happiness01 + 0.08);
        joyTimer = 2.0;
        foleySynth.triggerImpact(1.3, 0.35, { profile: 'hollow_wood', baseFreqHz: 460, resonance: 0.18, decaySec: 0.1 });
        lastEvent = `Crunch! Fed crisp Honeycrisp apple (${treatsFed} treats).`;
        return { toast: lastEvent };
      }
      if (action === 'horse_whinny') {
        whinnyTimer = 1.1;
        joyTimer = 1.2;
        foleySynth.triggerImpact(1.6, 0.4, { profile: 'metal_clang', baseFreqHz: 540, resonance: 0.48, decaySec: 0.28 });
        lastEvent = `Neigh! ${HORSE_BREEDS[breedId].label} lets out a ringing whinny!`;
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, elapsed: number, explodeM: number) => {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      joyTimer = Math.max(0, joyTimer - safeDt);
      whinnyTimer = Math.max(0, whinnyTimer - safeDt);

      const pose = applyGaitPose(elapsed, safeDt, false);
      bodyPivot.position.y = baseBodyCenterY + pose.bodyBobY;

      saddleGroup.position.y = explodeM * 0.42;
      tailPivot.position.z = m.tailDockZ - explodeM * 0.22;
      neckPivot.position.z = m.neckBaseZ + explodeM * 0.20;
      const springActive =
        Math.abs(neckPhys.flexionVel) > 0.003 ||
        Math.abs(neckPhys.lateralBendVel) > 0.003 ||
        Math.abs(neckPhys.exertionVel) > 0.003;
      root.userData.isAnimating =
        gaitId !== 'idle' || joyTimer > 0.01 || whinnyTimer > 0.01 || springActive;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
