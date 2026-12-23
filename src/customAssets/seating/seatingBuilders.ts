import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tagInteractivePart } from '../../export/elysiumSchema';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import { VrmAnchor } from '../../types/recipe';
import {
  buildSeatingVrmAnchors,
  SeatingArticulationKind,
  solveFutonPose,
  solveOfficeChairPose,
  solveReclinerPose,
} from './seatingKinematics';
import { createSeatingSurfaceTextures, SeatingSurfacePattern } from './seatingTextures';

export type SeatingArchetypeId =
  | 'sofa_3seat'
  | 'loveseat'
  | 'sectional_l'
  | 'futon_sleeper'
  | 'recliner'
  | 'wingback_armchair'
  | 'midcentury_lounge'
  | 'egg_papasan'
  | 'beanbag'
  | 'office_ergo'
  | 'executive_leather'
  | 'gaming_chair'
  | 'dining_chair'
  | 'bar_stool'
  | 'rocking_chair'
  | 'park_bench';

export interface SeatingBuildSpec {
  archetype: SeatingArchetypeId;
  seed: number;
  upholsteryPattern: SeatingSurfacePattern;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  woodHex: string;
  metalHex: string;
  sizeScale: number;
  plushness: number; // 0.65 .. 1.35
  recline01: number; // 0 .. 1
  height01: number; // 0 .. 1
  swivelDeg: number; // 0 .. 360
  bedMode01: number; // 0 .. 1
  rockDeg: number; // -14 .. 14
  tufted: boolean;
}

export interface SeatingBuildOutput {
  root: THREE.Group;
  baseFrameTier: THREE.Group;
  upholsteryTier: THREE.Group;
  accentDetailTier: THREE.Group;
  vrmAnchors: VrmAnchor[];
  seatCount: number;
  articulation: SeatingArticulationKind;
  disposables: Array<{ dispose: () => void }>;
}

function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  if (!g.getAttribute('uv')) {
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) * 1.4 + 0.5;
      uv[i * 2 + 1] = pos.getY(i) * 1.4 + pos.getZ(i) * 0.7;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const cleaned = geos.map(normalizeGeo);
  const merged = mergeGeometries(cleaned, false);
  cleaned.forEach((g) => g.dispose());
  geos.forEach((g) => g.dispose());
  return merged;
}

function boxGeo(w: number, h: number, d: number, cx = 0, cy = 0, cz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(Math.max(0.004, w), Math.max(0.004, h), Math.max(0.004, d), 2, 2, 2);
  g.translate(cx, cy, cz);
  return g;
}

/**
 * Builds an organically sculpted, plump upholstered cushion with smoothly rounded edges,
 * soft top/bottom loft crown, subtle ergonomic seat contour, optional diamond tuft dimples,
 * and clean outward unit normals (never raw sharp boxes!).
 */
function buildPlumpedCushionGeo(
  w: number,
  h: number,
  d: number,
  options?: {
    crownPuff?: number;
    edgeRound?: number;
    tuftCols?: number;
    tuftRows?: number;
    seatScoop?: number;
    pipingOut?: THREE.BufferGeometry[];
    buttonsOut?: THREE.BufferGeometry[];
    cx?: number;
    cy?: number;
    cz?: number;
    rotX?: number;
    rotY?: number;
    rotZ?: number;
  },
): THREE.BufferGeometry {
  const segX = options?.tuftCols ? 16 : 12;
  const segY = 5;
  const segZ = options?.tuftRows ? 14 : 10;
  const g = new THREE.BoxGeometry(w, h, d, segX, segY, segZ);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const halfW = w * 0.5;
  const halfH = h * 0.5;
  const halfD = d * 0.5;
  const crownPuff = options?.crownPuff ?? 0.24;
  const edgeRound = THREE.MathUtils.clamp(options?.edgeRound ?? 0.28, 0.08, 0.55);
  const seatScoop = options?.seatScoop ?? 0;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / Math.max(1e-4, halfW);
    const ny = y / Math.max(1e-4, halfH);
    const nz = z / Math.max(1e-4, halfD);

    // Superellipsoid-like soft edge rounding without collapsing corners
    const rEdge = Math.hypot(nx, ny, nz);
    const maxN = Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz));
    const roundScale = rEdge > 1e-4 ? THREE.MathUtils.lerp(1, maxN / rEdge, edgeRound) : 1;

    let px = x * roundScale;
    let py = y * roundScale;
    let pz = z * roundScale;

    // Organic center loft puff on top/bottom faces
    const bellyXZ = Math.max(0, 1 - (nx * nx * 0.72 + nz * nz * 0.72));
    const bellyXY = Math.max(0, 1 - (nx * nx * 0.75 + ny * ny * 0.75));
    py += Math.sign(ny) * bellyXZ * halfH * crownPuff;
    pz += Math.sign(nz) * bellyXY * halfD * (crownPuff * 0.35);
    px += Math.sign(nx) * Math.max(0, 1 - (ny * ny + nz * nz) * 0.5) * halfW * (crownPuff * 0.22);

    // Subtle ergonomic scoop on top face
    if (seatScoop > 0 && ny > 0.2) {
      py -= bellyXZ * seatScoop * halfH;
    }

    // Diamond button tuft dimples on front/top faces
    if (options?.tuftCols && options?.tuftRows && ny > 0.25) {
      const tc = options.tuftCols;
      const tr = options.tuftRows;
      let dimple = 0;
      for (let c = 0; c < tc; c++) {
        const tx = ((c + 0.5) / tc - 0.5) * 1.5;
        for (let r = 0; r < tr; r++) {
          const tz = ((r + 0.5) / tr - 0.5) * 1.35;
          const dist2 = (nx - tx) * (nx - tx) * 4.2 + (nz - tz) * (nz - tz) * 4.2;
          dimple += Math.exp(-dist2 * 5.2);
        }
      }
      py -= Math.min(0.45, dimple * 0.36) * halfH;
    }

    pos.setXYZ(i, px, py, pz);
  }
  g.computeVertexNormals();

  const xform = new THREE.Matrix4().makeTranslation(options?.cx ?? 0, options?.cy ?? 0, options?.cz ?? 0);
  if (options?.rotY) xform.multiply(new THREE.Matrix4().makeRotationY(options.rotY));
  if (options?.rotX) xform.multiply(new THREE.Matrix4().makeRotationX(options.rotX));
  if (options?.rotZ) xform.multiply(new THREE.Matrix4().makeRotationZ(options.rotZ));

  g.applyMatrix4(xform);

  // Optional covered tuft buttons embedded inside dimples
  if (options?.buttonsOut && options?.tuftCols && options?.tuftRows) {
    const tc = options.tuftCols;
    const tr = options.tuftRows;
    const btnR = Math.min(w, d) * 0.022;
    for (let c = 0; c < tc; c++) {
      const bx = ((c + 0.5) / tc - 0.5) * w * 0.72;
      for (let r = 0; r < tr; r++) {
        const bz = ((r + 0.5) / tr - 0.5) * d * 0.64;
        const btn = new THREE.SphereGeometry(Math.max(0.008, btnR), 8, 6);
        btn.scale(1, 0.45, 1);
        btn.translate(bx, halfH * 0.86, bz);
        btn.applyMatrix4(xform);
        options.buttonsOut.push(btn);
      }
    }
  }

  // Optional tailored welt piping cord along top cushion edge
  if (options?.pipingOut) {
    const rx = halfW * 0.94;
    const rz = halfD * 0.94;
    const py = halfH * 0.76;
    const pts = [
      new THREE.Vector3(-rx, py, -rz),
      new THREE.Vector3(0, py + halfH * 0.06, -rz * 1.02),
      new THREE.Vector3(rx, py, -rz),
      new THREE.Vector3(rx * 1.02, py + halfH * 0.06, 0),
      new THREE.Vector3(rx, py, rz),
      new THREE.Vector3(0, py + halfH * 0.06, rz * 1.02),
      new THREE.Vector3(-rx, py, rz),
      new THREE.Vector3(-rx * 1.02, py + halfH * 0.06, 0),
    ];
    const pipe = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(pts, true), 28, 6, () => 0.0065);
    pipe.applyMatrix4(xform);
    options.pipingOut.push(pipe);
  }

  return g;
}

/**
 * Builds a soft, pinched-corner designer throw pillow with subtle seam crease & plump center.
 */
function buildThrowPillowGeo(
  w: number,
  h: number,
  thick: number,
  cx: number,
  cy: number,
  cz: number,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, thick, 12, 12, 4);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const hw = w * 0.5;
  const hh = h * 0.5;
  const ht = thick * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / Math.max(1e-4, hw);
    const ny = y / Math.max(1e-4, hh);
    const nz = z / Math.max(1e-4, ht);

    const edgePinch = Math.max(0.14, 1 - 0.84 * Math.pow(Math.max(Math.abs(nx), Math.abs(ny)), 1.9));
    const earFlare = 1 + 0.08 * Math.abs(nx * ny);
    const pz = z * edgePinch + Math.sign(nz) * Math.max(0, 1 - (nx * nx + ny * ny) * 0.65) * ht * 0.42;
    pos.setXYZ(i, x * earFlare, y * earFlare, pz);
  }
  g.computeVertexNormals();
  const m = new THREE.Matrix4()
    .makeTranslation(cx, cy, cz)
    .multiply(new THREE.Matrix4().makeRotationY(rotY))
    .multiply(new THREE.Matrix4().makeRotationX(rotX))
    .multiply(new THREE.Matrix4().makeRotationZ(rotZ));
  g.applyMatrix4(m);
  return g;
}

/**
 * Builds a tapered mid-century / classic turned furniture leg with optional brushed brass foot ferrule.
 */
function addFurnitureLeg(
  woodParts: THREE.BufferGeometry[],
  metalParts: THREE.BufferGeometry[],
  topX: number,
  topY: number,
  topZ: number,
  botX: number,
  botZ: number,
  topR: number,
  botR: number,
  withFerrule = true,
): void {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(topX, topY, topZ),
    new THREE.Vector3(THREE.MathUtils.lerp(topX, botX, 0.5), topY * 0.5, THREE.MathUtils.lerp(topZ, botZ, 0.5)),
    new THREE.Vector3(botX, 0.002, botZ),
  ]);
  if (withFerrule) {
    const splitPt = curve.getPoint(0.78);
    const upper = new THREE.CatmullRomCurve3([new THREE.Vector3(topX, topY, topZ), splitPt]);
    const lower = new THREE.CatmullRomCurve3([splitPt, new THREE.Vector3(botX, 0.001, botZ)]);
    woodParts.push(
      buildBishopTubeGeometry(upper, 6, 10, (u) => THREE.MathUtils.lerp(topR, THREE.MathUtils.lerp(topR, botR, 0.78), u)),
    );
    metalParts.push(
      buildBishopTubeGeometry(lower, 4, 10, (u) => THREE.MathUtils.lerp(THREE.MathUtils.lerp(topR, botR, 0.78) * 1.03, botR, u)),
    );
  } else {
    woodParts.push(buildBishopTubeGeometry(curve, 8, 10, (u) => THREE.MathUtils.lerp(topR, botR, u)));
  }
}

/**
 * Builds an authentic 5-star rolling office/gaming/executive swivel caster base
 * with 5 dual-wheel hooded casters touching y = 0, die-cast 5-arm spider, telescopic
 * gas-lift shroud, and gleaming pneumatic chrome piston!
 */
function addFiveStarCasterBase(
  metalParts: THREE.BufferGeometry[],
  darkParts: THREE.BufferGeometry[],
  radius: number,
  pistonExtendM: number,
  chromeSpider: boolean,
  accentRingParts?: THREE.BufferGeometry[],
): { pistonTopY: number } {
  const wheelR = 0.028;
  const casterSocketY = wheelR * 2 + 0.018;
  const hubY = casterSocketY + 0.042;
  const spiderTarget = chromeSpider ? metalParts : darkParts;

  // Central tapered cast hub
  const hub = new THREE.CylinderGeometry(0.036, 0.042, 0.068, 18);
  hub.translate(0, hubY, 0);
  spiderTarget.push(hub);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI * 0.1;
    const cx = Math.cos(a) * radius;
    const cz = Math.sin(a) * radius;

    // Tapered arching spider leg blade
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.028, hubY + 0.014, Math.sin(a) * 0.028),
      new THREE.Vector3(cx * 0.55, hubY + 0.002, cz * 0.55),
      new THREE.Vector3(cx, casterSocketY + 0.01, cz),
    ]);
    const leg = buildBishopTubeGeometry(legCurve, 8, 8, (u) => THREE.MathUtils.lerp(0.022, 0.014, u));
    spiderTarget.push(leg);

    // Caster stem + hood + twin wheels resting flush on y = 0
    const stem = new THREE.CylinderGeometry(0.008, 0.008, 0.026, 8);
    stem.translate(cx, casterSocketY - 0.008, cz);
    metalParts.push(stem);

    const hood = new THREE.CylinderGeometry(0.024, 0.028, 0.022, 12);
    hood.translate(cx, wheelR * 1.48, cz);
    darkParts.push(hood);

    const perpX = -Math.sin(a);
    const perpZ = Math.cos(a);
    for (const side of [-1, 1]) {
      const wheel = new THREE.CylinderGeometry(wheelR, wheelR, 0.013, 14);
      wheel.rotateZ(Math.PI / 2);
      wheel.rotateY(-a + Math.PI / 2);
      wheel.translate(cx + perpX * side * 0.015, wheelR, cz + perpZ * side * 0.015);
      darkParts.push(wheel);
      if (accentRingParts) {
        const ring = new THREE.TorusGeometry(wheelR * 0.62, 0.0032, 6, 12);
        ring.rotateY(a);
        ring.translate(cx + perpX * side * 0.022, wheelR, cz + perpZ * side * 0.022);
        accentRingParts.push(ring);
      }
    }
  }

  // Outer pneumatic cylinder sleeve + inner chrome gas piston
  const sleeveH = 0.165;
  const sleeve = new THREE.CylinderGeometry(0.027, 0.028, sleeveH, 16);
  sleeve.translate(0, hubY + sleeveH * 0.5, 0);
  darkParts.push(sleeve);

  const pistonH = 0.08 + pistonExtendM;
  const piston = new THREE.CylinderGeometry(0.016, 0.016, pistonH, 16);
  const pistonTopY = hubY + sleeveH + pistonH - 0.02;
  piston.translate(0, hubY + sleeveH + pistonH * 0.5 - 0.02, 0);
  metalParts.push(piston);

  return { pistonTopY };
}

/**
 * Builds a curved sculpted plywood or molded fiberglass shell with real wall thickness.
 */
function buildCurvedShellGeo(
  width: number,
  height: number,
  thickness: number,
  wrapDepth: number,
  cupCurve: number,
  cx: number,
  cy: number,
  cz: number,
  rotX = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(width, height, thickness, 14, 10, 2);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const hw = width * 0.5;
  const hh = height * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / Math.max(1e-4, hw);
    const ny = y / Math.max(1e-4, hh);
    // Lateral cradle wrap (+Z toward sitter) + vertical lumbar curve
    const zWrap = nx * nx * wrapDepth + (1 - ny * ny) * cupCurve;
    // Softly round top/bottom corners
    const cornerTaper = 1 - 0.08 * Math.pow(Math.abs(nx * ny), 2.2);
    pos.setXYZ(i, x * cornerTaper, y * cornerTaper, z + zWrap);
  }
  g.computeVertexNormals();
  const m = new THREE.Matrix4()
    .makeTranslation(cx, cy, cz)
    .multiply(new THREE.Matrix4().makeRotationX(rotX));
  g.applyMatrix4(m);
  return g;
}

/**
 * Builds a single continuous, thick, double-walled Arne Jacobsen-style Egg Cocoon Shell
 * with smooth curved bowl floor, sweeping side armrest wings, waist taper, and flared
 * upper headrest ears — zero intersecting flat plates and verified outward normals.
 */
function buildSculptedEggCocoonGeo(options: {
  scale: number;
  seatY: number;
  wallThick: number;
  normalOffset?: number;
  uTrim?: number;
  vMin?: number;
  vMax?: number;
  uSegs?: number;
  vSegs?: number;
}): THREE.BufferGeometry {
  const S = options.scale;
  const uSegs = options.uSegs ?? 32;
  const vSegs = options.vSegs ?? 24;
  const thick = options.wallThick;
  const normalOffset = options.normalOffset ?? 0;
  const uTrim = options.uTrim ?? 0;
  const vMin = options.vMin ?? 0;
  const vMax = options.vMax ?? 1;

  // Evaluate a point on the canonical mid-surface of the egg shell for u in [0,1] (left->back->right)
  // and v in [0,1] (front seat lip -> curved bowl -> backrest -> flared top headrest).
  const evalMid = (u: number, v: number): THREE.Vector3 => {
    const s = u * 2 - 1; // -1 (left) .. 0 (center back) .. +1 (right)
    const absS = Math.abs(s);

    // Height profile from seat floor (v=0) up to curved crown (v=1)
    const seatBaseY = options.seatY - 0.11 * S;
    const crownH = 0.78 * S;
    // Front sides dip smoothly at armrests, center back rises tall to headrest without tangent fold
    const edgeDrop = absS * absS * (0.14 * S * v);
    const py = seatBaseY + v * crownH - edgeDrop;

    // Iconic Egg silhouette width envelope: wide armrest cradle tapering smoothly into sculpted upper ears
    const widthProfile =
      0.35 +
      0.075 * Math.sin(v * Math.PI) +
      0.025 * Math.sin(v * Math.PI * 2 - 1.1);

    // Gentle angular wrap around the sitter (zero normal inversion across upper shoulders)
    const maxAngle = THREE.MathUtils.lerp(Math.PI * 0.58, Math.PI * 0.47, v);
    const theta = s * maxAngle;

    const rx = widthProfile * S;
    // Depth profile: generous forward cradle at lower bowl, gentle recline backward as v rises
    const rz = (0.30 + 0.04 * Math.sin(v * Math.PI)) * S;
    const backReclineZ = -0.02 * S - v * 0.15 * S;

    const px = Math.sin(theta) * rx;
    // cos(theta) = 1 at rear center (theta=0), negative when wrapping forward past 90°!
    const pz = backReclineZ - Math.cos(theta) * rz + 0.13 * S;

    return new THREE.Vector3(px, py, pz);
  };

  // Sample grid of mid-surface points + analytically continuous unit outward normals (pv x pu)
  // At back center (u=0.5), pu is +X and pv is +Y, so pv x pu points in -Z (strictly outward everywhere!)
  const outerPts: THREE.Vector3[][] = [];
  const innerPts: THREE.Vector3[][] = [];
  const outNorms: THREE.Vector3[][] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = THREE.MathUtils.lerp(vMin, vMax, iv / vSegs);
    outerPts[iv] = [];
    innerPts[iv] = [];
    outNorms[iv] = [];
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = THREE.MathUtils.lerp(uTrim, 1 - uTrim, iu / uSegs);
      const p = evalMid(u, v);
      const eps = 0.012;
      const pu = evalMid(Math.min(1, u + eps), v).sub(evalMid(Math.max(0, u - eps), v));
      const pv = evalMid(u, Math.min(1, v + eps)).sub(evalMid(u, Math.max(0, v - eps)));
      const n = new THREE.Vector3().crossVectors(pv, pu);
      if (n.lengthSq() < 1e-8) {
        n.set(0, 0, -1);
      }
      n.normalize();

      outNorms[iv][iu] = n;
      outerPts[iv][iu] = p.clone().addScaledVector(n, normalOffset + thick * 0.5);
      innerPts[iv][iu] = p.clone().addScaledVector(n, normalOffset - thick * 0.5);
    }
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ua: [number, number], ub: [number, number], uc: [number, number], outwardHint: THREE.Vector3) => {
    const ab = b.clone().sub(a);
    const ac = c.clone().sub(a);
    const triN = ab.cross(ac);
    if (triN.dot(outwardHint) >= 0) {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    } else {
      positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      uvs.push(ua[0], ua[1], uc[0], uc[1], ub[0], ub[1]);
    }
  };

  // Outer surface & inner surface quads oriented by the exact analytical outward/inward normal
  for (let iv = 0; iv < vSegs; iv++) {
    const v0 = iv / vSegs;
    const v1 = (iv + 1) / vSegs;
    for (let iu = 0; iu < uSegs; iu++) {
      const u0 = iu / uSegs;
      const u1 = (iu + 1) / uSegs;

      const o00 = outerPts[iv][iu];
      const o10 = outerPts[iv][iu + 1];
      const o11 = outerPts[iv + 1][iu + 1];
      const o01 = outerPts[iv + 1][iu];
      const outDir = outNorms[iv][iu]
        .clone()
        .add(outNorms[iv][iu + 1])
        .add(outNorms[iv + 1][iu + 1])
        .add(outNorms[iv + 1][iu])
        .normalize();
      pushTri(o00, o10, o11, [u0, v0], [u1, v0], [u1, v1], outDir);
      pushTri(o00, o11, o01, [u0, v0], [u1, v1], [u0, v1], outDir);

      const i00 = innerPts[iv][iu];
      const i10 = innerPts[iv][iu + 1];
      const i11 = innerPts[iv + 1][iu + 1];
      const i01 = innerPts[iv + 1][iu];
      const inDir = outDir.clone().negate();
      pushTri(i00, i11, i10, [u0, v0], [u1, v1], [u1, v0], inDir);
      pushTri(i00, i01, i11, [u0, v0], [u0, v1], [u1, v1], inDir);
    }
  }

  // Seal perimeter rim smoothly around top (v=1), bottom (v=0), left (u=0), and right (u=1)
  for (let iu = 0; iu < uSegs; iu++) {
    const u0 = iu / uSegs;
    const u1 = (iu + 1) / uSegs;
    // Top rim
    const to0 = outerPts[vSegs][iu];
    const to1 = outerPts[vSegs][iu + 1];
    const ti1 = innerPts[vSegs][iu + 1];
    const ti0 = innerPts[vSegs][iu];
    pushTri(to0, to1, ti1, [u0, 1], [u1, 1], [u1, 0.98], new THREE.Vector3(0, 1, 0));
    pushTri(to0, ti1, ti0, [u0, 1], [u1, 0.98], [u0, 0.98], new THREE.Vector3(0, 1, 0));

    // Bottom rim
    const bo0 = outerPts[0][iu];
    const bo1 = outerPts[0][iu + 1];
    const bi1 = innerPts[0][iu + 1];
    const bi0 = innerPts[0][iu];
    pushTri(bo0, bi1, bo1, [u0, 0], [u1, 0.02], [u1, 0], new THREE.Vector3(0, -1, 0));
    pushTri(bo0, bi0, bi1, [u0, 0], [u0, 0.02], [u1, 0.02], new THREE.Vector3(0, -1, 0));
  }
  for (let iv = 0; iv < vSegs; iv++) {
    const v0 = iv / vSegs;
    const v1 = (iv + 1) / vSegs;
    // Left edge (u=0, facing +Z/-X outward)
    const lo0 = outerPts[iv][0];
    const lo1 = outerPts[iv + 1][0];
    const li1 = innerPts[iv + 1][0];
    const li0 = innerPts[iv][0];
    pushTri(lo0, lo1, li1, [0, v0], [0, v1], [0.02, v1], new THREE.Vector3(-0.3, 0, 1));
    pushTri(lo0, li1, li0, [0, v0], [0.02, v1], [0.02, v0], new THREE.Vector3(-0.3, 0, 1));

    // Right edge (u=1, facing +Z/+X outward)
    const ro0 = outerPts[iv][uSegs];
    const ro1 = outerPts[iv + 1][uSegs];
    const ri1 = innerPts[iv + 1][uSegs];
    const ri0 = innerPts[iv][uSegs];
    pushTri(ro0, ri1, ro1, [1, v0], [0.98, v1], [1, v1], new THREE.Vector3(0.3, 0, 1));
    pushTri(ro0, ri0, ri1, [1, v0], [0.98, v0], [0.98, v1], new THREE.Vector3(0.3, 0, 1));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Master Procedural Seating & Furniture Builder supporting ALL 16 distinct architectural
 * chairs, couches, loveseats, sectionals, recliners, office chairs, barstools & benches.
 */
export function buildProceduralSeating(spec: SeatingBuildSpec): SeatingBuildOutput {
  const disposables: Array<{ dispose: () => void }> = [];
  const S = THREE.MathUtils.clamp(spec.sizeScale, 0.72, 1.35);
  const P = THREE.MathUtils.clamp(spec.plushness, 0.7, 1.35);
  const seed = spec.seed;

  const isLeather =
    spec.upholsteryPattern === 'leather_grain' ||
    spec.upholsteryPattern === 'leather_ribbed';
  const isMesh = spec.upholsteryPattern === 'ergo_mesh';
  const isWoodPrimary = spec.upholsteryPattern === 'wood_grain';
  const isRattan = spec.upholsteryPattern === 'rattan_weave';

  const uphTex = createSeatingSurfaceTextures({
    pattern: spec.upholsteryPattern,
    primaryHex: spec.primaryHex,
    secondaryHex: spec.secondaryHex,
    seed,
    repeatU: spec.archetype.startsWith('sofa') || spec.archetype === 'sectional_l' ? 3 : 2,
    repeatV: 2,
    disposables,
  });

  const accentTex = createSeatingSurfaceTextures({
    pattern: isLeather ? 'velvet_plush' : 'linen_weave',
    primaryHex: spec.accentHex,
    secondaryHex: new THREE.Color(spec.accentHex).multiplyScalar(0.72).getStyle(),
    seed: seed + 193,
    repeatU: 2,
    repeatV: 2,
    disposables,
  });

  const woodTex = createSeatingSurfaceTextures({
    pattern: 'wood_grain',
    primaryHex: spec.woodHex,
    secondaryHex: new THREE.Color(spec.woodHex).multiplyScalar(0.62).getStyle(),
    seed: seed + 409,
    repeatU: 2,
    repeatV: 2,
    disposables,
  });

  const upholsteryMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: uphTex.albedoMap,
    normalMap: uphTex.normalMap,
    normalScale: new THREE.Vector2(isLeather ? 0.65 : 0.75, isLeather ? 0.65 : 0.75),
    roughnessMap: uphTex.roughnessMap,
    roughness: isLeather ? 0.42 : isWoodPrimary ? 0.42 : isMesh ? 0.68 : isRattan ? 0.76 : 0.88,
    metalness: 0.0,
    sheen: isLeather || isWoodPrimary || isMesh ? 0.0 : 0.62,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(spec.primaryHex).lerp(new THREE.Color('#ffffff'), 0.25),
    clearcoat: isLeather ? 0.34 : isWoodPrimary ? 0.28 : 0.0,
    clearcoatRoughness: 0.32,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: accentTex.albedoMap,
    normalMap: accentTex.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.58,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(spec.accentHex).lerp(new THREE.Color('#ffffff'), 0.22),
  });

  const woodMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: woodTex.albedoMap,
    normalMap: woodTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.44,
    metalness: 0.0,
    clearcoat: 0.28,
    clearcoatRoughness: 0.28,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.metalHex),
    roughness: 0.22,
    metalness: 0.90,
  });

  const darkMechMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1d2129'),
    roughness: 0.46,
    metalness: 0.28,
  });

  disposables.push(upholsteryMat, accentMat, woodMat, metalMat, darkMechMat);

  const root = new THREE.Group();
  root.name = `seating_${spec.archetype}_root`;
  const baseFrameTier = new THREE.Group();
  baseFrameTier.name = 'seating_base_frame_tier';
  const upholsteryTier = new THREE.Group();
  upholsteryTier.name = 'seating_upholstery_tier';
  const accentDetailTier = new THREE.Group();
  accentDetailTier.name = 'seating_accent_detail_tier';

  const uphParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];
  const woodParts: THREE.BufferGeometry[] = [];
  const metalParts: THREE.BufferGeometry[] = [];
  const darkParts: THREE.BufferGeometry[] = [];

  // Optional swivel wrapper for rotating chairs/stools
  let swivelRad = 0;
  let seatCount = 1;
  let articulation: SeatingArticulationKind = 'static';
  let vrmAnchors: VrmAnchor[] = [];

  const applyTransformToArray = (arr: THREE.BufferGeometry[], m: THREE.Matrix4) => {
    for (const g of arr) g.applyMatrix4(m);
  };

  // =========================================================================
  // 1. 3-SEAT LIVING ROOM COUCH (`sofa_3seat`)
  // =========================================================================
  if (spec.archetype === 'sofa_3seat') {
    seatCount = 3;
    const W = 2.16 * S;
    const D = 0.92 * S;
    const legH = 0.16 * S;
    const deckH = 0.13 * S;
    const seatCushH = 0.17 * S * P;
    const seatTopY = legH + deckH + seatCushH;
    const armW = 0.18 * S;
    const innerW = W - armW * 2;
    const armTopY = legH + deckH + 0.34 * S;

    // 4 Tapered walnut legs with brass tips + hidden center support leg
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addFurnitureLeg(
          woodParts,
          metalParts,
          sx * (W * 0.44),
          legH + 0.02 * S,
          sz * (D * 0.39),
          sx * (W * 0.46),
          sz * (D * 0.42),
          0.028 * S,
          0.016 * S,
          true,
        );
      }
    }
    // Exposed sculpted walnut plinth rail
    woodParts.push(boxGeo(W * 0.97, 0.048 * S, D * 0.92, 0, legH + 0.024 * S, 0));

    // Upholstered lower base deck + back panel
    uphParts.push(
      buildPlumpedCushionGeo(W * 0.98, deckH, D * 0.93, {
        crownPuff: 0.08,
        edgeRound: 0.18,
        cx: 0,
        cy: legH + deckH * 0.5 + 0.02 * S,
        cz: 0,
      }),
    );
    // Solid upholstered rear back shell (tucked cleanly behind plush back cushions)
    const backShellH = 0.48 * S;
    uphParts.push(
      buildPlumpedCushionGeo(W * 0.94, backShellH, 0.17 * S, {
        crownPuff: 0.14,
        edgeRound: 0.24,
        cx: 0,
        cy: legH + deckH + backShellH * 0.46,
        cz: -D * 0.38,
      }),
    );

    // Sculpted wide padded arms with rolled upper bolsters
    for (const sx of [-1, 1]) {
      const ax = sx * (W * 0.5 - armW * 0.5);
      uphParts.push(
        buildPlumpedCushionGeo(armW, armTopY - legH, D * 0.92, {
          crownPuff: 0.18,
          edgeRound: 0.34,
          cx: ax,
          cy: legH + (armTopY - legH) * 0.5,
          cz: 0.01 * S,
        }),
      );
      // Soft armrest scroll crest
      const roll = new THREE.CylinderGeometry(armW * 0.48, armW * 0.48, D * 0.89, 16);
      roll.rotateX(Math.PI / 2);
      roll.translate(ax, armTopY, 0.01 * S);
      uphParts.push(roll);
    }

    // 3 Individual deep plumped seat cushions + 3 plush tufted back cushions
    const cW = innerW / 3 - 0.014 * S;
    const seatCenters: Array<{ label: string; x: number; y: number; z: number }> = [];
    for (let i = 0; i < 3; i++) {
      const cx = (i - 1) * (innerW / 3);
      uphParts.push(
        buildPlumpedCushionGeo(cW, seatCushH, D * 0.72, {
          crownPuff: 0.26 * P,
          edgeRound: 0.32,
          seatScoop: 0.12,
          pipingOut: accentParts,
          cx,
          cy: legH + deckH + seatCushH * 0.54,
          cz: 0.09 * S,
        }),
      );
      uphParts.push(
        buildPlumpedCushionGeo(cW * 0.98, 0.42 * S * P, 0.19 * S * P, {
          crownPuff: 0.28 * P,
          edgeRound: 0.36,
          tuftCols: spec.tufted ? 2 : undefined,
          tuftRows: spec.tufted ? 2 : undefined,
          buttonsOut: spec.tufted ? accentParts : undefined,
          cx,
          cy: seatTopY + 0.20 * S,
          cz: -D * 0.24,
          rotX: -0.18,
        }),
      );
      seatCenters.push({
        label: i === 0 ? 'Center-Left Sofa Seat' : i === 1 ? 'Center Sofa Seat' : 'Right Sofa Seat',
        x: i === 0 ? 0 : i === 1 ? -innerW / 3 : innerW / 3,
        y: seatTopY + 0.01 * S,
        z: 0.09 * S,
      });
    }

    // 2 Angled designer contrast throw pillows nested in left & right corners
    accentParts.push(
      buildThrowPillowGeo(0.42 * S, 0.40 * S, 0.14 * S, -innerW * 0.41, seatTopY + 0.19 * S, -0.08 * S, -0.18, 0.42, 0.14),
      buildThrowPillowGeo(0.42 * S, 0.40 * S, 0.14 * S, innerW * 0.41, seatTopY + 0.19 * S, -0.08 * S, -0.18, -0.42, -0.14),
    );

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters,
      armY: armTopY + 0.05 * S,
      armHalfSpanX: 0.34 * S,
      armZ: 0.12 * S,
      footY: 0.04 * S,
      footZ: 0.56 * S,
    });
  }

  // =========================================================================
  // 2. 2-SEAT PLUSH LOVESEAT (`loveseat`)
  // =========================================================================
  else if (spec.archetype === 'loveseat') {
    seatCount = 2;
    const W = 1.56 * S;
    const D = 0.88 * S;
    const legH = 0.17 * S;
    const deckH = 0.12 * S;
    const seatCushH = 0.17 * S * P;
    const seatTopY = legH + deckH + seatCushH;
    const armW = 0.17 * S;
    const innerW = W - armW * 2;
    const armTopY = legH + deckH + 0.32 * S;

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addFurnitureLeg(
          woodParts,
          metalParts,
          sx * (W * 0.42),
          legH + 0.02 * S,
          sz * (D * 0.38),
          sx * (W * 0.45),
          sz * (D * 0.42),
          0.026 * S,
          0.015 * S,
          true,
        );
      }
    }
    woodParts.push(boxGeo(W * 0.94, 0.045 * S, D * 0.88, 0, legH + 0.022 * S, 0));

    // Base deck + gently curved back wrap
    uphParts.push(
      buildPlumpedCushionGeo(W * 0.95, deckH, D * 0.90, {
        crownPuff: 0.1,
        edgeRound: 0.22,
        cx: 0,
        cy: legH + deckH * 0.5 + 0.02 * S,
        cz: 0,
      }),
      buildCurvedShellGeo(W * 0.94, 0.54 * S, 0.15 * S, 0.10 * S, 0.03 * S, 0, legH + deckH + 0.28 * S, -D * 0.36, -0.06),
    );

    // Sweeping rolled side arms
    for (const sx of [-1, 1]) {
      const ax = sx * (W * 0.5 - armW * 0.5);
      uphParts.push(
        buildPlumpedCushionGeo(armW, armTopY - legH, D * 0.88, {
          crownPuff: 0.22,
          edgeRound: 0.38,
          cx: ax,
          cy: legH + (armTopY - legH) * 0.5,
          cz: 0.02 * S,
        }),
      );
      // Cylindrical accent bolster cushion nestled along each arm
      const bolster = new THREE.CylinderGeometry(0.085 * S, 0.085 * S, 0.46 * S, 16);
      bolster.rotateX(Math.PI / 2);
      bolster.translate(sx * (innerW * 0.42), seatTopY + 0.09 * S, 0.06 * S);
      accentParts.push(bolster);
    }

    // 2 Plush seat cushions + 2 tufted back cushions
    const cW = innerW * 0.5 - 0.012 * S;
    const seatCenters: Array<{ label: string; x: number; y: number; z: number }> = [];
    for (let i = 0; i < 2; i++) {
      const sx = i === 0 ? -1 : 1;
      const cx = sx * (innerW * 0.25);
      uphParts.push(
        buildPlumpedCushionGeo(cW, seatCushH, D * 0.72, {
          crownPuff: 0.28 * P,
          edgeRound: 0.34,
          seatScoop: 0.12,
          pipingOut: accentParts,
          cx,
          cy: legH + deckH + seatCushH * 0.54,
          cz: 0.08 * S,
        }),
        buildPlumpedCushionGeo(cW * 0.96, 0.40 * S * P, 0.18 * S * P, {
          crownPuff: 0.30 * P,
          edgeRound: 0.38,
          tuftCols: spec.tufted ? 2 : undefined,
          tuftRows: spec.tufted ? 2 : undefined,
          buttonsOut: spec.tufted ? accentParts : undefined,
          cx,
          cy: seatTopY + 0.19 * S,
          cz: -D * 0.22,
          rotX: -0.18,
        }),
      );
      seatCenters.push({
        label: i === 0 ? 'Left Loveseat Cushion' : 'Right Loveseat Cushion',
        x: cx,
        y: seatTopY + 0.01 * S,
        z: 0.08 * S,
      });
    }

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters,
      armY: armTopY + 0.04 * S,
      armHalfSpanX: 0.32 * S,
      armZ: 0.12 * S,
      footY: 0.04 * S,
      footZ: 0.54 * S,
    });
  }

  // =========================================================================
  // 3. L-SHAPED CORNER SECTIONAL SOFA (`sectional_l`)
  // =========================================================================
  else if (spec.archetype === 'sectional_l') {
    seatCount = 4;
    const W = 2.46 * S;
    const D = 0.92 * S;
    const chaiseD = 1.62 * S;
    const chaiseW = 0.88 * S;
    const legH = 0.14 * S;
    const deckH = 0.13 * S;
    const seatCushH = 0.17 * S * P;
    const seatTopY = legH + deckH + seatCushH;
    const armW = 0.17 * S;
    const armTopY = legH + deckH + 0.32 * S;
    const zBackOffset = -0.34 * S;

    // Legs supporting main L-frame and forward chaise extension
    const legCoords: Array<[number, number]> = [
      [-W * 0.46, zBackOffset - D * 0.40],
      [0, zBackOffset - D * 0.40],
      [W * 0.46, zBackOffset - D * 0.40],
      [-W * 0.46, zBackOffset + D * 0.40],
      [W * 0.46 - chaiseW, zBackOffset + D * 0.40],
      [W * 0.46 - chaiseW + 0.08 * S, zBackOffset + chaiseD - D * 0.5],
      [W * 0.46, zBackOffset + chaiseD - D * 0.5],
    ];
    for (const [lx, lz] of legCoords) {
      addFurnitureLeg(woodParts, metalParts, lx, legH + 0.02 * S, lz, lx, lz, 0.025 * S, 0.017 * S, true);
    }

    // Perimeter walnut deck frame (main run + chaise L-run)
    woodParts.push(
      boxGeo(W * 0.98, 0.045 * S, D * 0.92, 0, legH + 0.022 * S, zBackOffset),
      boxGeo(chaiseW * 0.96, 0.045 * S, chaiseD - D * 0.4, W * 0.5 - chaiseW * 0.5, legH + 0.022 * S, zBackOffset + chaiseD * 0.35),
    );

    // Upholstered L-shaped base + back wall + left/right track arms
    uphParts.push(
      buildPlumpedCushionGeo(W * 0.98, deckH, D * 0.93, {
        crownPuff: 0.06,
        edgeRound: 0.16,
        cx: 0,
        cy: legH + deckH * 0.5 + 0.02 * S,
        cz: zBackOffset,
      }),
      buildPlumpedCushionGeo(chaiseW * 0.97, deckH, chaiseD - D * 0.32, {
        crownPuff: 0.06,
        edgeRound: 0.16,
        cx: W * 0.5 - chaiseW * 0.5,
        cy: legH + deckH * 0.5 + 0.02 * S,
        cz: zBackOffset + chaiseD * 0.36,
      }),
      buildPlumpedCushionGeo(W * 0.98, 0.54 * S, 0.16 * S, {
        crownPuff: 0.12,
        edgeRound: 0.22,
        cx: 0,
        cy: legH + deckH + 0.26 * S,
        cz: zBackOffset - D * 0.39,
      }),
    );
    // Left arm & right arm
    for (const sx of [-1, 1]) {
      uphParts.push(
        buildPlumpedCushionGeo(armW, armTopY - legH, D * 0.92, {
          crownPuff: 0.14,
          edgeRound: 0.28,
          cx: sx * (W * 0.5 - armW * 0.5),
          cy: legH + (armTopY - legH) * 0.5,
          cz: zBackOffset + 0.01 * S,
        }),
      );
    }

    // 2 Main sofa cushions + 1 long extended Chaise Lounger cushion
    const mainInnerW = W - armW * 2 - (chaiseW - armW);
    const cW = mainInnerW * 0.5 - 0.012 * S;
    for (let i = 0; i < 2; i++) {
      const cx = -W * 0.5 + armW + mainInnerW * (i === 0 ? 0.25 : 0.75);
      uphParts.push(
        buildPlumpedCushionGeo(cW, seatCushH, D * 0.74, {
          crownPuff: 0.26 * P,
          edgeRound: 0.30,
          seatScoop: 0.1,
          pipingOut: accentParts,
          cx,
          cy: legH + deckH + seatCushH * 0.54,
          cz: zBackOffset + 0.08 * S,
        }),
        buildPlumpedCushionGeo(cW * 0.96, 0.40 * S * P, 0.18 * S * P, {
          crownPuff: 0.28 * P,
          edgeRound: 0.36,
          tuftCols: spec.tufted ? 2 : undefined,
          tuftRows: spec.tufted ? 2 : undefined,
          buttonsOut: spec.tufted ? accentParts : undefined,
          cx,
          cy: seatTopY + 0.19 * S,
          cz: zBackOffset - D * 0.24,
          rotX: -0.18,
        }),
      );
    }

    // Extended Chaise Cushion + Back Cushion
    const chaiseCx = W * 0.5 - armW - (chaiseW - armW) * 0.5;
    uphParts.push(
      buildPlumpedCushionGeo(chaiseW - armW - 0.016 * S, seatCushH, chaiseD - 0.18 * S, {
        crownPuff: 0.24 * P,
        edgeRound: 0.28,
        pipingOut: accentParts,
        cx: chaiseCx,
        cy: legH + deckH + seatCushH * 0.54,
        cz: zBackOffset + (chaiseD - D) * 0.5 + 0.06 * S,
      }),
      buildPlumpedCushionGeo((chaiseW - armW) * 0.95, 0.40 * S * P, 0.18 * S * P, {
        crownPuff: 0.28 * P,
        edgeRound: 0.36,
        cx: chaiseCx,
        cy: seatTopY + 0.19 * S,
        cz: zBackOffset - D * 0.24,
        rotX: -0.18,
      }),
    );

    // 3 Contrast Accent Throw Pillows
    accentParts.push(
      buildThrowPillowGeo(0.42 * S, 0.40 * S, 0.14 * S, -W * 0.5 + armW + 0.18 * S, seatTopY + 0.18 * S, zBackOffset - 0.08 * S, -0.18, 0.44, 0.12),
      buildThrowPillowGeo(0.42 * S, 0.40 * S, 0.14 * S, chaiseCx + 0.14 * S, seatTopY + 0.18 * S, zBackOffset - 0.08 * S, -0.18, -0.38, -0.12),
      buildThrowPillowGeo(0.36 * S, 0.36 * S, 0.13 * S, 0.05 * S, seatTopY + 0.17 * S, zBackOffset - 0.12 * S, -0.22, 0.15, 0.08),
    );

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [
        { label: 'Primary Sectional Seat', x: -W * 0.5 + armW + mainInnerW * 0.25, y: seatTopY + 0.01 * S, z: zBackOffset + 0.08 * S },
        { label: 'Center Sectional Seat', x: -W * 0.5 + armW + mainInnerW * 0.75, y: seatTopY + 0.01 * S, z: zBackOffset + 0.08 * S },
        { label: 'Chaise Corner Lounger', x: chaiseCx, y: seatTopY + 0.01 * S, z: zBackOffset + 0.14 * S },
        { label: 'Chaise Ottoman Perch', x: chaiseCx, y: seatTopY + 0.01 * S, z: zBackOffset + 0.78 * S },
      ],
      armY: armTopY + 0.04 * S,
      armHalfSpanX: 0.34 * S,
      armZ: zBackOffset + 0.14 * S,
      footY: 0.04 * S,
      footZ: zBackOffset + 0.58 * S,
    });
  }

  // =========================================================================
  // 4. CONVERTIBLE FUTON / SLEEPER SOFA (`futon_sleeper`)
  // =========================================================================
  else if (spec.archetype === 'futon_sleeper') {
    seatCount = 3;
    articulation = 'futon';
    const pose = solveFutonPose(spec.bedMode01);
    const W = 1.96 * S;
    const legH = 0.21 * S;
    const mattThick = 0.16 * S * P;
    const seatD = 0.56 * S;
    const backH = 0.52 * S;
    const deckY = legH + 0.06 * S;
    const seatTopY = deckY + mattThick;

    // Scandi solid hardwood slatted sleeper frame + angled A-frame wood armrests
    for (const sx of [-1, 1]) {
      addFurnitureLeg(woodParts, metalParts, sx * (W * 0.47), legH + 0.04 * S, 0.30 * S, sx * (W * 0.49), 0.34 * S, 0.026 * S, 0.018 * S, false);
      addFurnitureLeg(woodParts, metalParts, sx * (W * 0.47), legH + 0.04 * S, -0.34 * S, sx * (W * 0.49), -0.38 * S, 0.026 * S, 0.018 * S, false);
      // Side armrest rail frame
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * (W * 0.48), legH + 0.04 * S, 0.31 * S),
        new THREE.Vector3(sx * (W * 0.48), legH + 0.36 * S, 0.28 * S),
        new THREE.Vector3(sx * (W * 0.48), legH + 0.36 * S, -0.30 * S),
        new THREE.Vector3(sx * (W * 0.48), legH + 0.04 * S, -0.34 * S),
      ]);
      woodParts.push(buildBishopTubeGeometry(armCurve, 18, 8, () => 0.024 * S));
      // Steel click-clack fold hinge mechanism
      const hinge = new THREE.CylinderGeometry(0.024 * S, 0.024 * S, 0.03 * S, 12);
      hinge.rotateZ(Math.PI / 2);
      hinge.translate(sx * (W * 0.45), deckY + 0.02 * S, -0.22 * S + pose.seatSlideZ * S);
      metalParts.push(hinge);
    }
    woodParts.push(
      boxGeo(W * 0.94, 0.055 * S, 0.055 * S, 0, legH + 0.03 * S, 0.28 * S),
      boxGeo(W * 0.94, 0.055 * S, 0.055 * S, 0, legH + 0.03 * S, -0.32 * S),
    );
    // Horizontal timber bed slats
    for (let sl = 0; sl < 5; sl++) {
      const sz = -0.24 * S + (sl / 4) * 0.46 * S;
      woodParts.push(boxGeo(W * 0.90, 0.022 * S, 0.065 * S, 0, deckY - 0.01 * S, sz));
    }

    // Seat mattress deck (slides forward smoothly when unfolding into flat sleeper bed!)
    const slideZ = pose.seatSlideZ * S;
    uphParts.push(
      buildPlumpedCushionGeo(W * 0.90, mattThick, seatD, {
        crownPuff: 0.20 * P,
        edgeRound: 0.32,
        tuftCols: 5,
        tuftRows: 2,
        buttonsOut: accentParts,
        cx: 0,
        cy: deckY + mattThick * 0.5,
        cz: 0.06 * S + slideZ,
      }),
    );

    // Folding backrest mattress pivoting smoothly from 14° Sofa -> 90° Flat Bed on preserved hinge pivot!
    const pivotY = deckY + mattThick * 0.5;
    const pivotZ = -seatD * 0.5 + 0.06 * S + slideZ;
    const backMatt = buildPlumpedCushionGeo(W * 0.90, backH, mattThick, {
      crownPuff: 0.20 * P,
      edgeRound: 0.32,
      tuftCols: 5,
      tuftRows: 2,
      buttonsOut: accentParts,
      cx: 0,
      cy: backH * 0.5,
      cz: 0,
    });
    disposables.push(backMatt);
    const futonBackPivot = new THREE.Group();
    futonBackPivot.name = 'FutonBackrestPivot';
    futonBackPivot.position.set(0, pivotY, pivotZ);
    futonBackPivot.rotation.x = -pose.backTiltRad;
    const futonBackMesh = new THREE.Mesh(backMatt, upholsteryMat);
    futonBackMesh.name = 'FutonBackrestMattress';
    futonBackMesh.castShadow = true;
    futonBackMesh.receiveShadow = true;
    futonBackPivot.add(futonBackMesh);
    tagInteractivePart(futonBackPivot, {
      partId: 'futon_click_clack_backrest_pivot',
      label: 'Click-Clack Convertible Backrest Hinge Deck',
      roleSummary: 'Multi-detent steel ratchet hinge folding smoothly from 14° upright sofa to 180° flat guest bed.',
      materialSpec: '3-stage stamped steel click-clack ratchet + high-resilience tufted foam mattress + kiln-dried slats',
      loadOrRatingSpec: '270 kg distributed sleeper load · 14° Sofa -> 90° Flat Bed rotation',
      proceduralGeometryNote: 'Mounted on a dedicated FutonBackrestPivot THREE.Group rather than baked into static upholstery so ELYSIUM Multi-LOD GLB exports preserve the real hinge node.',
      realWorldMechanismNote: 'Pulling the backrest slightly forward releases the spring-loaded pawl detents, allowing the frame to drop flat coplanar with the forward-sliding seat deck.',
      joint: {
        jointId: 'futon_click_clack_hinge',
        kind: 'hinge',
        axis: [-1, 0, 0],
        pivotLocal: [0, Number(pivotY.toFixed(4)), Number(pivotZ.toFixed(4))],
        minLimit: 0.24,
        maxLimit: 1.5708,
        currentValue: Number(pose.backTiltRad.toFixed(4)),
        recipeParamKey: 'bedMode01',
        dispatchActionId: 'seat_toggle_bed_mode',
        actionLabel: 'Fold Sofa / Flat Sleeper Bed',
      },
    });
    upholsteryTier.add(futonBackPivot);

    // 2 Bolster pillows
    for (const sx of [-1, 1]) {
      const bp = new THREE.CylinderGeometry(0.08 * S, 0.08 * S, 0.44 * S, 14);
      bp.rotateX(Math.PI / 2);
      bp.translate(sx * (W * 0.38), seatTopY + 0.08 * S, 0.06 * S + slideZ);
      accentParts.push(bp);
    }

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [
        { label: 'Center Futon Seat', x: 0, y: seatTopY + 0.01 * S, z: 0.06 * S + slideZ },
        { label: 'Left Futon Seat', x: -0.56 * S, y: seatTopY + 0.01 * S, z: 0.06 * S + slideZ },
        { label: 'Right Futon Seat', x: 0.56 * S, y: seatTopY + 0.01 * S, z: 0.06 * S + slideZ },
      ],
      armY: legH + 0.39 * S,
      armHalfSpanX: 0.36 * S,
      armZ: 0.12 * S + slideZ,
      footY: 0.04 * S,
      footZ: 0.56 * S + slideZ,
    });
  }

  // =========================================================================
  // 5. MECHANICAL LOUNGE RECLINER (`recliner`)
  // =========================================================================
  else if (spec.archetype === 'recliner') {
    seatCount = 1;
    articulation = 'recliner';
    const pose = solveReclinerPose(spec.recline01);
    const W = 0.92 * S;
    const D = 0.88 * S;
    const baseH = 0.18 * S;
    const seatH = 0.18 * S * P;
    const seatTopY = baseH + 0.10 * S + seatH;
    const armW = 0.18 * S;
    const innerW = W - armW * 2;
    const armTopY = baseH + 0.45 * S;

    // Heavy powder-coated steel recliner rocker/glider base rails + low bun feet
    darkParts.push(
      boxGeo(W * 0.78, 0.036 * S, D * 0.76, 0, 0.045 * S, 0),
    );
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.CylinderGeometry(0.032 * S, 0.024 * S, 0.045 * S, 12);
        foot.translate(sx * W * 0.36, 0.0225 * S, sz * D * 0.35);
        woodParts.push(foot);
      }
    }

    // Upholstered lower chassis box & overscaled plush pillow-top armrests
    uphParts.push(
      buildPlumpedCushionGeo(W * 0.92, baseH, D * 0.86, {
        crownPuff: 0.1,
        edgeRound: 0.2,
        cx: 0,
        cy: 0.05 * S + baseH * 0.5,
        cz: -0.02 * S,
      }),
    );
    for (const sx of [-1, 1]) {
      const ax = sx * (W * 0.5 - armW * 0.5);
      uphParts.push(
        buildPlumpedCushionGeo(armW, armTopY - 0.08 * S, D * 0.86, {
          crownPuff: 0.22,
          edgeRound: 0.34,
          cx: ax,
          cy: 0.08 * S + (armTopY - 0.08 * S) * 0.5,
          cz: 0.0,
        }),
        // Plush pillow-top arm pad
        buildPlumpedCushionGeo(armW * 1.14, 0.11 * S * P, D * 0.84, {
          crownPuff: 0.34 * P,
          edgeRound: 0.44,
          cx: ax + sx * 0.01 * S,
          cy: armTopY + 0.04 * S,
          cz: 0.02 * S,
        }),
      );
    }

    // Side solid wood & chrome recline lever handle on right side (-X in facing +Z)
    const leverBase = new THREE.Vector3(-W * 0.5 - 0.01 * S, baseH + 0.20 * S, 0.14 * S);
    const leverLen = 0.14 * S;
    const leverTip = leverBase.clone().add(
      new THREE.Vector3(-0.02 * S, Math.sin(pose.leverAngleRad) * leverLen, Math.cos(pose.leverAngleRad) * leverLen),
    );
    metalParts.push(buildBishopTubeGeometry(new THREE.CatmullRomCurve3([leverBase, leverTip]), 4, 8, () => 0.008 * S));
    const handlePaddle = boxGeo(0.024 * S, 0.042 * S, 0.095 * S, leverTip.x - 0.01 * S, leverTip.y, leverTip.z + 0.02 * S);
    woodParts.push(handlePaddle);

    // Seat pitch transform (tilts gently backward in zero-gravity recline!)
    const seatPivotY = baseH + 0.12 * S;
    const seatGeo = buildPlumpedCushionGeo(innerW + 0.03 * S, seatH, 0.56 * S, {
      crownPuff: 0.28 * P,
      edgeRound: 0.36,
      seatScoop: 0.14,
      pipingOut: accentParts,
      cx: 0,
      cy: seatH * 0.5,
      cz: 0.06 * S,
    });
    const seatM = new THREE.Matrix4()
      .makeTranslation(0, seatPivotY, 0)
      .multiply(new THREE.Matrix4().makeRotationX(-pose.seatPitchRad));
    seatGeo.applyMatrix4(seatM);
    uphParts.push(seatGeo);

    // Split-bustle tufted high-back + headrest cushion articulating smoothly on backTiltRad!
    const backPivot = new THREE.Vector3(0, seatTopY - 0.04 * S, -0.22 * S);
    const backM = new THREE.Matrix4()
      .makeTranslation(backPivot.x, backPivot.y, backPivot.z)
      .multiply(new THREE.Matrix4().makeRotationX(-pose.backTiltRad));

    const lowerLumbar = buildPlumpedCushionGeo(innerW + 0.04 * S, 0.32 * S, 0.20 * S * P, {
      crownPuff: 0.36 * P,
      edgeRound: 0.42,
      cx: 0,
      cy: 0.16 * S,
      cz: -0.02 * S,
    });
    const upperHeadrest = buildPlumpedCushionGeo(innerW + 0.06 * S, 0.34 * S, 0.22 * S * P, {
      crownPuff: 0.38 * P,
      edgeRound: 0.44,
      cx: 0,
      cy: 0.44 * S,
      cz: 0.01 * S,
    });
    const backBacking = buildPlumpedCushionGeo(innerW + 0.02 * S, 0.60 * S, 0.11 * S, {
      crownPuff: 0.12,
      edgeRound: 0.22,
      cx: 0,
      cy: 0.30 * S,
      cz: -0.10 * S,
    });
    [lowerLumbar, upperHeadrest, backBacking].forEach((g) => {
      g.applyMatrix4(backM);
      uphParts.push(g);
    });

    // Articulating Padded Footrest + Twin Steel Scissor Pantograph Linkage!
    const footPivot = new THREE.Vector3(
      0,
      seatTopY - 0.10 * S + pose.recline01 * 0.05 * S,
      0.34 * S + pose.footrestExtendM * S,
    );
    const footM = new THREE.Matrix4()
      .makeTranslation(footPivot.x, footPivot.y, footPivot.z)
      .multiply(new THREE.Matrix4().makeRotationX(-pose.footrestAngleRad));
    const footPad = buildPlumpedCushionGeo(innerW + 0.02 * S, 0.10 * S * P, 0.36 * S, {
      crownPuff: 0.26 * P,
      edgeRound: 0.34,
      cx: 0,
      cy: 0,
      cz: 0.18 * S,
    });
    footPad.applyMatrix4(footM);
    uphParts.push(footPad);

    // Visible steel pantograph scissor arms when footrest extends!
    if (pose.recline01 > 0.08) {
      for (const sx of [-1, 1]) {
        const pStart = new THREE.Vector3(sx * 0.21 * S, baseH + 0.04 * S, 0.16 * S);
        const pMid = new THREE.Vector3(sx * 0.21 * S, footPivot.y - 0.04 * S, (0.16 * S + footPivot.z) * 0.5);
        const pEnd = new THREE.Vector3(sx * 0.21 * S, footPivot.y - 0.01 * S, footPivot.z + 0.12 * S);
        metalParts.push(
          buildBishopTubeGeometry(new THREE.CatmullRomCurve3([pStart, pMid, pEnd]), 8, 6, () => 0.0085 * S),
        );
      }
    }

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [
        {
          label: 'Recliner Seat',
          x: 0,
          y: seatTopY + pose.sitOffsetY * S,
          z: 0.04 * S + pose.sitOffsetZ * S,
        },
      ],
      armY: armTopY + 0.09 * S,
      armHalfSpanX: 0.36 * S,
      armZ: 0.12 * S,
      footY: pose.recline01 > 0.35 ? footPivot.y + 0.06 * S : 0.04 * S,
      footZ: pose.recline01 > 0.35 ? footPivot.z + 0.24 * S : 0.54 * S,
    });
  }

  // =========================================================================
  // 6. TUFTED WINGBACK CLUB ARMCHAIR (`wingback_armchair`)
  // =========================================================================
  else if (spec.archetype === 'wingback_armchair') {
    seatCount = 1;
    const W = 0.84 * S;
    const D = 0.84 * S;
    const legH = 0.21 * S;
    const deckH = 0.11 * S;
    const seatCushH = 0.15 * S * P;
    const seatTopY = legH + deckH + seatCushH;
    const armTopY = legH + deckH + 0.28 * S;

    // 4 Tapered heirloom legs with brass caps
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addFurnitureLeg(
          woodParts,
          metalParts,
          sx * (W * 0.38),
          legH + 0.02 * S,
          sz * (D * 0.36),
          sx * (W * 0.42),
          sz * (D * 0.40),
          0.028 * S,
          0.015 * S,
          true,
        );
      }
    }

    // Seat apron + deep welted cushion
    uphParts.push(
      buildPlumpedCushionGeo(W * 0.86, deckH, D * 0.84, {
        crownPuff: 0.1,
        edgeRound: 0.22,
        cx: 0,
        cy: legH + deckH * 0.5,
        cz: 0.02 * S,
      }),
      buildPlumpedCushionGeo(W * 0.72, seatCushH, D * 0.68, {
        crownPuff: 0.28 * P,
        edgeRound: 0.36,
        seatScoop: 0.12,
        pipingOut: accentParts,
        cx: 0,
        cy: legH + deckH + seatCushH * 0.52,
        cz: 0.08 * S,
      }),
    );

    // Tall diamond-tufted wingback backrest with dramatic flared side wings
    uphParts.push(
      buildPlumpedCushionGeo(W * 0.78, 0.64 * S, 0.16 * S, {
        crownPuff: 0.22 * P,
        edgeRound: 0.34,
        tuftCols: 3,
        tuftRows: 3,
        buttonsOut: accentParts,
        cx: 0,
        cy: seatTopY + 0.28 * S,
        cz: -D * 0.28,
        rotX: -0.16,
      }),
    );

    // Sculpted flared wing cheeks + rolled club arms
    for (const sx of [-1, 1]) {
      const wing = buildPlumpedCushionGeo(0.09 * S, 0.44 * S, 0.26 * S, {
        crownPuff: 0.22,
        edgeRound: 0.42,
        cx: sx * (W * 0.39),
        cy: seatTopY + 0.34 * S,
        cz: -D * 0.16,
        rotY: -sx * 0.24,
        rotX: -0.14,
      });
      uphParts.push(wing);

      const arm = buildPlumpedCushionGeo(0.14 * S, armTopY - legH, D * 0.76, {
        crownPuff: 0.24,
        edgeRound: 0.40,
        cx: sx * (W * 0.40),
        cy: legH + (armTopY - legH) * 0.5,
        cz: 0.04 * S,
      });
      uphParts.push(arm);

      const scroll = new THREE.CylinderGeometry(0.072 * S, 0.072 * S, D * 0.72, 14);
      scroll.rotateX(Math.PI / 2);
      scroll.translate(sx * (W * 0.41), armTopY + 0.01 * S, 0.05 * S);
      uphParts.push(scroll);
    }

    // Contrast lumbar accent pillow
    accentParts.push(
      buildThrowPillowGeo(0.42 * S, 0.26 * S, 0.12 * S, 0, seatTopY + 0.13 * S, -0.14 * S, -0.18, 0, 0),
    );

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Wingback Club Seat', x: 0, y: seatTopY + 0.01 * S, z: 0.08 * S }],
      armY: armTopY + 0.08 * S,
      armHalfSpanX: 0.34 * S,
      armZ: 0.12 * S,
      footY: 0.04 * S,
      footZ: 0.54 * S,
    });
  }

  // =========================================================================
  // 7. MID-CENTURY PLYWOOD LOUNGE CHAIR & OTTOMAN (`midcentury_lounge`)
  // =========================================================================
  else if (spec.archetype === 'midcentury_lounge') {
    seatCount = 1;
    articulation = 'swivel_stool';
    swivelRad = THREE.MathUtils.degToRad(spec.swivelDeg);
    const W = 0.82 * S;
    const chairZ = -0.26 * S;
    const ottomanZ = 0.48 * S;
    const seatY = 0.39 * S;

    // 5-Star die-cast aluminum angled swivel base for Lounge Chair (static base, upper swivels)
    const hub = new THREE.CylinderGeometry(0.036 * S, 0.04 * S, 0.14 * S, 16);
    hub.translate(0, 0.17 * S, chairZ);
    metalParts.push(hub);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.14 * S, chairZ),
        new THREE.Vector3(Math.cos(a) * 0.22 * S, 0.09 * S, chairZ + Math.sin(a) * 0.22 * S),
        new THREE.Vector3(Math.cos(a) * 0.34 * S, 0.025 * S, chairZ + Math.sin(a) * 0.34 * S),
      ]);
      metalParts.push(buildBishopTubeGeometry(c, 8, 8, (u) => THREE.MathUtils.lerp(0.020 * S, 0.011 * S, u)));
      const glide = new THREE.CylinderGeometry(0.018 * S, 0.02 * S, 0.024 * S, 10);
      glide.translate(Math.cos(a) * 0.34 * S, 0.012 * S, chairZ + Math.sin(a) * 0.34 * S);
      darkParts.push(glide);
    }

    // Matching 4-Star aluminum swivel base for the angled Ottoman!
    const oHub = new THREE.CylinderGeometry(0.032 * S, 0.036 * S, 0.14 * S, 16);
    oHub.translate(0, 0.18 * S, ottomanZ);
    metalParts.push(oHub);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.14 * S, ottomanZ),
        new THREE.Vector3(Math.cos(a) * 0.26 * S, 0.025 * S, ottomanZ + Math.sin(a) * 0.26 * S),
      ]);
      metalParts.push(buildBishopTubeGeometry(c, 6, 8, (u) => THREE.MathUtils.lerp(0.018 * S, 0.011 * S, u)));
      const glide = new THREE.CylinderGeometry(0.016 * S, 0.018 * S, 0.024 * S, 10);
      glide.translate(Math.cos(a) * 0.26 * S, 0.012 * S, ottomanZ + Math.sin(a) * 0.26 * S);
      darkParts.push(glide);
    }

    // 3 Iconic Curved Molded Walnut Veneer Shells (Seat, Lower Back, Headrest) + Tufted Leather Cushions!
    const chairUpperWood: THREE.BufferGeometry[] = [];
    const chairUpperUph: THREE.BufferGeometry[] = [];
    const chairUpperAcc: THREE.BufferGeometry[] = [];
    const chairUpperDark: THREE.BufferGeometry[] = [];

    // Seat shell + tufted leather seat cushion
    const seatShell = buildCurvedShellGeo(W * 0.94, 0.56 * S, 0.026 * S, 0.11 * S, 0.02 * S, 0, 0, 0, -Math.PI / 2 + 0.24);
    seatShell.translate(0, seatY - 0.08 * S, 0.02 * S);
    chairUpperWood.push(seatShell);

    chairUpperUph.push(
      buildPlumpedCushionGeo(W * 0.78, 0.13 * S * P, 0.52 * S, {
        crownPuff: 0.30 * P,
        edgeRound: 0.38,
        tuftCols: 2,
        tuftRows: 2,
        buttonsOut: chairUpperAcc,
        cx: 0,
        cy: seatY - 0.01 * S,
        cz: 0.02 * S,
        rotX: -0.22,
      }),
    );

    // Lower back plywood shell + cushion
    chairUpperWood.push(
      buildCurvedShellGeo(W * 0.96, 0.32 * S, 0.026 * S, 0.13 * S, 0.03 * S, 0, seatY + 0.16 * S, -0.26 * S, -0.34),
    );
    chairUpperUph.push(
      buildPlumpedCushionGeo(W * 0.76, 0.28 * S, 0.13 * S * P, {
        crownPuff: 0.30 * P,
        edgeRound: 0.38,
        tuftCols: 2,
        tuftRows: 1,
        buttonsOut: chairUpperAcc,
        cx: 0,
        cy: seatY + 0.18 * S,
        cz: -0.20 * S,
        rotX: -0.34,
      }),
    );

    // Upper headrest plywood shell + cushion + rear die-cast aluminum spine brackets
    chairUpperWood.push(
      buildCurvedShellGeo(W * 0.88, 0.28 * S, 0.026 * S, 0.10 * S, 0.02 * S, 0, seatY + 0.43 * S, -0.36 * S, -0.34),
    );
    chairUpperUph.push(
      buildPlumpedCushionGeo(W * 0.72, 0.25 * S, 0.12 * S * P, {
        crownPuff: 0.28 * P,
        edgeRound: 0.38,
        tuftCols: 2,
        tuftRows: 1,
        buttonsOut: chairUpperAcc,
        cx: 0,
        cy: seatY + 0.44 * S,
        cz: -0.30 * S,
        rotX: -0.34,
      }),
    );
    for (const sx of [-1, 1]) {
      chairUpperDark.push(boxGeo(0.038 * S, 0.34 * S, 0.024 * S, sx * 0.22 * S, seatY + 0.28 * S, -0.34 * S));
      // Padded leather armrests curving off the lower shell wings
      chairUpperUph.push(
        buildPlumpedCushionGeo(0.11 * S, 0.09 * S, 0.34 * S, {
          crownPuff: 0.32,
          edgeRound: 0.46,
          cx: sx * (W * 0.42),
          cy: seatY + 0.13 * S,
          cz: -0.02 * S,
        }),
      );
    }

    const chairSwivelM = new THREE.Matrix4()
      .makeTranslation(0, 0, chairZ)
      .multiply(new THREE.Matrix4().makeRotationY(swivelRad));
    applyTransformToArray(chairUpperWood, chairSwivelM);
    applyTransformToArray(chairUpperUph, chairSwivelM);
    applyTransformToArray(chairUpperAcc, chairSwivelM);
    applyTransformToArray(chairUpperDark, chairSwivelM);
    woodParts.push(...chairUpperWood);
    uphParts.push(...chairUpperUph);
    accentParts.push(...chairUpperAcc);
    darkParts.push(...chairUpperDark);

    // Matching Molded Plywood Ottoman Shell + Tufted Leather Cushion
    const ottoShell = buildCurvedShellGeo(0.64 * S, 0.50 * S, 0.024 * S, 0.07 * S, 0.015 * S, 0, 0, 0, -Math.PI / 2 - 0.08);
    ottoShell.translate(0, 0.29 * S, ottomanZ);
    woodParts.push(ottoShell);
    uphParts.push(
      buildPlumpedCushionGeo(0.60 * S, 0.12 * S * P, 0.46 * S, {
        crownPuff: 0.30 * P,
        edgeRound: 0.38,
        tuftCols: 2,
        tuftRows: 2,
        buttonsOut: accentParts,
        cx: 0,
        cy: 0.36 * S,
        cz: ottomanZ,
        rotX: 0.08,
      }),
    );

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Lounge Chair Seat', x: 0, y: seatY + 0.05 * S, z: chairZ + 0.02 * S }],
      armY: seatY + 0.18 * S,
      armHalfSpanX: 0.35 * S,
      armZ: chairZ + 0.02 * S,
      footY: 0.44 * S,
      footZ: ottomanZ,
    });
  }

  // =========================================================================
  // 8. SCULPTED EGG / PAPASAN SWIVEL LOUNGE CHAIR (`egg_papasan`)
  // =========================================================================
  else if (spec.archetype === 'egg_papasan') {
    seatCount = 1;
    articulation = 'swivel_stool';
    swivelRad = THREE.MathUtils.degToRad(spec.swivelDeg);
    const seatY = 0.43 * S;

    // Sculpted 4-star satin aluminum tulip swivel pedestal resting flush on y = 0
    const stem = new THREE.CylinderGeometry(0.036 * S, 0.044 * S, 0.25 * S, 18);
    stem.translate(0, 0.185 * S, 0);
    metalParts.push(stem);
    const hubCollar = new THREE.CylinderGeometry(0.068 * S, 0.048 * S, 0.045 * S, 18);
    hubCollar.translate(0, 0.30 * S, 0);
    metalParts.push(hubCollar);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.085 * S, 0),
        new THREE.Vector3(Math.cos(a) * 0.23 * S, 0.042 * S, Math.sin(a) * 0.23 * S),
        new THREE.Vector3(Math.cos(a) * 0.36 * S, 0.015 * S, Math.sin(a) * 0.36 * S),
      ]);
      metalParts.push(buildBishopTubeGeometry(c, 8, 8, (u) => THREE.MathUtils.lerp(0.023 * S, 0.013 * S, u)));
    }

    const upperUph: THREE.BufferGeometry[] = [];
    const upperAcc: THREE.BufferGeometry[] = [];
    const upperShell: THREE.BufferGeometry[] = [];

    // Single continuous monolithic molded Egg Cocoon Shell occupying [0, +0.030*S] along outward normal
    upperShell.push(
      buildSculptedEggCocoonGeo({
        scale: S,
        seatY,
        wallThick: 0.030 * S,
        normalOffset: 0.015 * S,
      }),
    );

    // Compact under-seat structural shell hub tucked cleanly beneath egg bowl into pedestal collar
    const underBowl = new THREE.CylinderGeometry(0.24 * S, 0.12 * S, 0.055 * S, 24);
    underBowl.translate(0, seatY - 0.105 * S, 0);
    upperShell.push(underBowl);

    // Tailored upholstered inner cocoon liner strictly occupying [-0.024*S, -0.002*S] on the exact same
    // canonical surface (trimmed inside the outer fiberglass bevel so intersection is mathematically impossible!)
    upperUph.push(
      buildSculptedEggCocoonGeo({
        scale: S,
        seatY,
        wallThick: 0.022 * S,
        normalOffset: -0.013 * S,
        uTrim: 0.028,
        vMin: 0.025,
        vMax: 0.965,
      }),
    );

    // Tailored contoured rounded oval seat cushion resting snugly INSIDE the egg bowl (zero bleed!)
    upperUph.push(
      buildPlumpedCushionGeo(0.56 * S, 0.125 * S * P, 0.46 * S, {
        crownPuff: 0.30 * P,
        edgeRound: 0.46,
        seatScoop: 0.14,
        cx: 0,
        cy: seatY - 0.035 * S,
        cz: 0.065 * S,
      }),
    );

    // Soft contrast lumbar pillow nested gently inside the lower curved back
    upperAcc.push(
      buildThrowPillowGeo(0.32 * S, 0.22 * S, 0.095 * S, 0, seatY + 0.13 * S, -0.075 * S, -0.22, 0, 0),
    );

    const rotM = new THREE.Matrix4().makeRotationY(swivelRad);
    applyTransformToArray(upperShell, rotM);
    applyTransformToArray(upperUph, rotM);
    applyTransformToArray(upperAcc, rotM);
    woodParts.push(...upperShell);
    uphParts.push(...upperUph);
    accentParts.push(...upperAcc);

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Egg Swivel Seat', x: 0, y: seatY + 0.045 * S, z: 0.065 * S }],
      armY: seatY + 0.18 * S,
      armHalfSpanX: 0.33 * S,
      armZ: 0.07 * S,
      footY: 0.04 * S,
      footZ: 0.48 * S,
      swivelRad,
    });
  }

  // =========================================================================
  // 9. SCULPTED PLUMP BEANBAG LOUNGER (`beanbag`)
  // =========================================================================
  else if (spec.archetype === 'beanbag') {
    seatCount = 1;
    const R = 0.48 * S;
    const H = 0.78 * S * (0.85 + 0.15 * P);

    // Organic teardrop pear beanbag sculpted from a high-resolution sphere with grounded flat base,
    // plush lounging backrest peak, ergonomic seated dimple, and subtle panel seam ridges!
    const bag = new THREE.SphereGeometry(1, 28, 22);
    const pos = bag.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i);
      const uy = pos.getY(i);
      const uz = pos.getZ(i);
      const y01 = (uy + 1) * 0.5; // 0 = bottom, 1 = top peak
      const ang = Math.atan2(uz, ux);

      // Wide grounded bottom tapering organically toward rear-leaning teardrop peak
      const radialEnv = 0.62 + 0.48 * Math.sin(Math.pow(y01, 0.72) * Math.PI);
      const seamFlute = 1 + 0.025 * Math.abs(Math.sin(ang * 3));
      let px = ux * R * radialEnv * seamFlute;
      let pz = uz * R * radialEnv * seamFlute - Math.pow(y01, 1.45) * 0.22 * S;
      let py = y01 * H;

      // Ground flat base cleanly on y = 0
      if (y01 < 0.14) {
        py *= y01 / 0.14;
      }

      // Ergonomic seated hollow on the front-upper slope (+Z)
      if (uz > -0.15 && y01 > 0.22 && y01 < 0.86) {
        const seatDist = Math.hypot(ux * 1.15, (uz - 0.48) * 1.25, (y01 - 0.52) * 1.9);
        const hollow = Math.exp(-seatDist * seatDist * 2.8) * 0.16 * S;
        py -= hollow * 0.85;
        pz -= hollow * 0.35;
      }

      pos.setXYZ(i, px, Math.max(0.002, py), pz);
    }
    bag.computeVertexNormals();
    uphParts.push(bag);

    // Heavy-duty stitched top grab handle loop + anti-slip bottom base pad
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.045 * S, H * 0.94, -0.22 * S),
      new THREE.Vector3(0, H * 1.04, -0.24 * S),
      new THREE.Vector3(0.045 * S, H * 0.94, -0.22 * S),
    ]);
    accentParts.push(buildBishopTubeGeometry(handleCurve, 10, 6, () => 0.011 * S));

    const bottomPad = new THREE.CylinderGeometry(R * 0.62, R * 0.66, 0.014 * S, 20);
    bottomPad.translate(0, 0.007 * S, 0);
    darkParts.push(bottomPad);

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Beanbag Lounge Pocket', x: 0, y: 0.34 * S, z: 0.14 * S }],
      armY: 0.40 * S,
      armHalfSpanX: 0.34 * S,
      armZ: 0.16 * S,
      footY: 0.04 * S,
      footZ: 0.60 * S,
    });
  }

  // =========================================================================
  // 10. ERGONOMIC MESH TASK OFFICE CHAIR (`office_ergo`)
  // =========================================================================
  else if (spec.archetype === 'office_ergo') {
    seatCount = 1;
    articulation = 'office_ergo';
    const pose = solveOfficeChairPose(spec.height01, spec.recline01, spec.swivelDeg, 30);
    swivelRad = pose.swivelRad;

    const { pistonTopY } = addFiveStarCasterBase(metalParts, darkParts, 0.33 * S, pose.pistonExtendM * S, true);
    const seatTopY = pistonTopY + 0.11 * S;

    const upperUph: THREE.BufferGeometry[] = [];
    const upperAcc: THREE.BufferGeometry[] = [];
    const upperDark: THREE.BufferGeometry[] = [];
    const upperMetal: THREE.BufferGeometry[] = [];

    // Under-seat synchro-tilt mechanism housing + height-adjust paddle + tension knob
    upperDark.push(boxGeo(0.20 * S, 0.068 * S, 0.24 * S, 0, pistonTopY + 0.025 * S, 0.0));
    const tensionKnob = new THREE.CylinderGeometry(0.026 * S, 0.022 * S, 0.065 * S, 12);
    tensionKnob.translate(0, pistonTopY - 0.02 * S, 0.08 * S);
    upperDark.push(tensionKnob);
    // Pneumatic lift paddle
    upperMetal.push(
      buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.08 * S, pistonTopY + 0.02 * S, 0.02 * S),
          new THREE.Vector3(-0.22 * S, pistonTopY + 0.02 * S, 0.04 * S),
        ]),
        4,
        6,
        () => 0.005 * S,
      ),
    );
    upperDark.push(boxGeo(0.045 * S, 0.012 * S, 0.065 * S, -0.23 * S, pistonTopY + 0.02 * S, 0.04 * S));

    // Contoured waterfall ergonomic seat pan + breathable cushion
    upperDark.push(boxGeo(0.49 * S, 0.028 * S, 0.46 * S, 0, seatTopY - 0.055 * S, 0.02 * S));
    upperUph.push(
      buildPlumpedCushionGeo(0.51 * S, 0.085 * S * P, 0.49 * S, {
        crownPuff: 0.22,
        edgeRound: 0.42,
        seatScoop: 0.22,
        cx: 0,
        cy: seatTopY - 0.015 * S,
        cz: 0.03 * S,
      }),
    );

    // 3D Sculpted T-Armrests with soft PU elbow pads
    const armY = seatTopY + 0.21 * S;
    for (const sx of [-1, 1]) {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.14 * S, pistonTopY + 0.03 * S, 0.0),
        new THREE.Vector3(sx * 0.30 * S, pistonTopY + 0.05 * S, 0.0),
        new THREE.Vector3(sx * 0.31 * S, armY - 0.015 * S, 0.02 * S),
      ]);
      upperDark.push(buildBishopTubeGeometry(armCurve, 10, 8, () => 0.016 * S));
      upperDark.push(
        buildPlumpedCushionGeo(0.088 * S, 0.028 * S, 0.26 * S, {
          crownPuff: 0.18,
          edgeRound: 0.42,
          cx: sx * 0.31 * S,
          cy: armY,
          cz: 0.04 * S,
        }),
      );
    }

    // Articulating Spine + Perimeter Mesh Backrest Frame + Adjustable Lumbar Bar + Headrest!
    const backPivot = new THREE.Vector3(0, pistonTopY + 0.03 * S, -0.14 * S);
    const backM = new THREE.Matrix4()
      .makeTranslation(backPivot.x, backPivot.y, backPivot.z)
      .multiply(new THREE.Matrix4().makeRotationX(-pose.backTiltRad));

    const spineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.05 * S, -0.11 * S),
      new THREE.Vector3(0, 0.28 * S, -0.13 * S),
      new THREE.Vector3(0, 0.56 * S, -0.12 * S),
    ]);
    const spine = buildBishopTubeGeometry(spineCurve, 12, 8, (u) => THREE.MathUtils.lerp(0.024 * S, 0.015 * S, u));
    spine.applyMatrix4(backM);
    upperMetal.push(spine);

    // Perimeter sculpted polymer backrest frame loop (seated tightly around tensioned mesh)
    const framePts = [
      new THREE.Vector3(-0.215 * S, 0.14 * S, -0.092 * S),
      new THREE.Vector3(-0.24 * S, 0.36 * S, -0.082 * S),
      new THREE.Vector3(-0.20 * S, 0.575 * S, -0.092 * S),
      new THREE.Vector3(0, 0.60 * S, -0.108 * S),
      new THREE.Vector3(0.20 * S, 0.575 * S, -0.092 * S),
      new THREE.Vector3(0.24 * S, 0.36 * S, -0.082 * S),
      new THREE.Vector3(0.215 * S, 0.14 * S, -0.092 * S),
      new THREE.Vector3(0, 0.12 * S, -0.108 * S),
    ];
    const backFrame = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(framePts, true), 32, 8, () => 0.017 * S);
    backFrame.applyMatrix4(backM);
    upperDark.push(backFrame);

    // Tensioned breathable perforated mesh panel seated flush inside perimeter frame
    const meshBack = buildCurvedShellGeo(0.475 * S, 0.475 * S, 0.016 * S, 0.024 * S, 0.024 * S, 0, 0.36 * S, -0.102 * S, 0);
    meshBack.applyMatrix4(backM);
    upperUph.push(meshBack);

    // Curved ergonomic lumbar support bar
    const lumbar = buildCurvedShellGeo(0.36 * S, 0.078 * S, 0.026 * S, 0.032 * S, 0.015 * S, 0, 0.25 * S, -0.118 * S, 0);
    lumbar.applyMatrix4(backM);
    upperAcc.push(lumbar);

    // Articulated ergonomic mesh headrest atop stem
    const hrStem = buildBishopTubeGeometry(
      new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.57 * S, -0.115 * S), new THREE.Vector3(0, 0.68 * S, -0.088 * S)]),
      6,
      6,
      () => 0.013 * S,
    );
    hrStem.applyMatrix4(backM);
    upperDark.push(hrStem);

    const headrest = buildPlumpedCushionGeo(0.28 * S, 0.125 * S, 0.062 * S, {
      crownPuff: 0.24,
      edgeRound: 0.44,
      cx: 0,
      cy: 0.69 * S,
      cz: -0.07 * S,
    });
    headrest.applyMatrix4(backM);
    upperUph.push(headrest);

    const rotM = new THREE.Matrix4().makeRotationY(swivelRad);
    applyTransformToArray(upperUph, rotM);
    applyTransformToArray(upperAcc, rotM);
    applyTransformToArray(upperDark, rotM);
    applyTransformToArray(upperMetal, rotM);
    uphParts.push(...upperUph);
    accentParts.push(...upperAcc);
    darkParts.push(...upperDark);
    metalParts.push(...upperMetal);

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Ergonomic Task Seat', x: 0, y: seatTopY + 0.02 * S, z: 0.03 * S }],
      armY: armY + 0.02 * S,
      armHalfSpanX: 0.31 * S,
      armZ: 0.04 * S,
      footY: 0.04 * S,
      footZ: 0.46 * S,
      swivelRad,
    });
  }

  // =========================================================================
  // 11. EXECUTIVE LEATHER BOARDROOM CHAIR (`executive_leather`)
  // =========================================================================
  else if (spec.archetype === 'executive_leather') {
    seatCount = 1;
    articulation = 'office_ergo';
    const pose = solveOfficeChairPose(spec.height01, spec.recline01, spec.swivelDeg, 26);
    swivelRad = pose.swivelRad;

    const { pistonTopY } = addFiveStarCasterBase(metalParts, darkParts, 0.35 * S, pose.pistonExtendM * S, true);
    const seatTopY = pistonTopY + 0.12 * S;

    const upperUph: THREE.BufferGeometry[] = [];
    const upperAcc: THREE.BufferGeometry[] = [];
    const upperMetal: THREE.BufferGeometry[] = [];
    const upperDark: THREE.BufferGeometry[] = [];

    upperDark.push(boxGeo(0.22 * S, 0.07 * S, 0.24 * S, 0, pistonTopY + 0.025 * S, 0));

    // Ribbed-channel leather seat + high executive backrest tilting as a unified knee-tilt cradle!
    const tiltM = new THREE.Matrix4()
      .makeTranslation(0, pistonTopY + 0.04 * S, 0)
      .multiply(new THREE.Matrix4().makeRotationX(-pose.backTiltRad * 0.72));

    const seatPad = buildPlumpedCushionGeo(0.54 * S, 0.11 * S * P, 0.50 * S, {
      crownPuff: 0.24,
      edgeRound: 0.34,
      pipingOut: upperAcc,
      cx: 0,
      cy: 0.06 * S,
      cz: 0.04 * S,
    });
    const highBack = buildPlumpedCushionGeo(0.53 * S, 0.70 * S, 0.12 * S * P, {
      crownPuff: 0.22,
      edgeRound: 0.34,
      pipingOut: upperAcc,
      cx: 0,
      cy: 0.44 * S,
      cz: -0.22 * S,
      rotX: -0.14,
    });
    // Polished chrome side-rail ribs framing the leather backrest (iconic modernist boardroom look!)
    for (const sx of [-1, 1]) {
      const railCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.275 * S, 0.06 * S, 0.24 * S),
        new THREE.Vector3(sx * 0.275 * S, 0.06 * S, -0.19 * S),
        new THREE.Vector3(sx * 0.275 * S, 0.76 * S, -0.29 * S),
      ]);
      upperMetal.push(buildBishopTubeGeometry(railCurve, 16, 8, () => 0.013 * S));

      // Sweeping polished chrome loop armrests with stitched leather arm sleeves
      const loopCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.275 * S, 0.06 * S, 0.16 * S),
        new THREE.Vector3(sx * 0.315 * S, 0.28 * S, 0.15 * S),
        new THREE.Vector3(sx * 0.315 * S, 0.28 * S, -0.19 * S),
        new THREE.Vector3(sx * 0.275 * S, 0.24 * S, -0.22 * S),
      ]);
      upperMetal.push(buildBishopTubeGeometry(loopCurve, 16, 8, () => 0.013 * S));
      upperUph.push(
        buildPlumpedCushionGeo(0.062 * S, 0.036 * S, 0.26 * S, {
          crownPuff: 0.2,
          edgeRound: 0.44,
          cx: sx * 0.315 * S,
          cy: 0.295 * S,
          cz: -0.02 * S,
        }),
      );
    }

    upperUph.push(seatPad, highBack);
    applyTransformToArray(upperUph, tiltM);
    applyTransformToArray(upperAcc, tiltM);
    applyTransformToArray(upperMetal, tiltM);

    const rotM = new THREE.Matrix4().makeRotationY(swivelRad);
    applyTransformToArray(upperUph, rotM);
    applyTransformToArray(upperAcc, rotM);
    applyTransformToArray(upperMetal, rotM);
    applyTransformToArray(upperDark, rotM);
    uphParts.push(...upperUph);
    accentParts.push(...upperAcc);
    metalParts.push(...upperMetal);
    darkParts.push(...upperDark);

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Executive Boardroom Seat', x: 0, y: seatTopY + 0.02 * S, z: 0.04 * S }],
      armY: seatTopY + 0.23 * S,
      armHalfSpanX: 0.32 * S,
      armZ: 0.02 * S,
      footY: 0.04 * S,
      footZ: 0.48 * S,
      swivelRad,
    });
  }

  // =========================================================================
  // 12. PRO ESPORTS RACING GAMING CHAIR (`gaming_chair`)
  // =========================================================================
  else if (spec.archetype === 'gaming_chair') {
    seatCount = 1;
    articulation = 'office_ergo';
    const pose = solveOfficeChairPose(spec.height01, spec.recline01, spec.swivelDeg, 62);
    swivelRad = pose.swivelRad;

    const { pistonTopY } = addFiveStarCasterBase(metalParts, darkParts, 0.36 * S, pose.pistonExtendM * S, false, accentParts);
    const seatTopY = pistonTopY + 0.13 * S;

    const upperUph: THREE.BufferGeometry[] = [];
    const upperAcc: THREE.BufferGeometry[] = [];
    const upperDark: THREE.BufferGeometry[] = [];
    const upperMetal: THREE.BufferGeometry[] = [];

    upperDark.push(boxGeo(0.22 * S, 0.075 * S, 0.24 * S, 0, pistonTopY + 0.025 * S, 0));

    // Bucket seat cushion + angled racing thigh side bolsters!
    upperUph.push(
      buildPlumpedCushionGeo(0.42 * S, 0.10 * S * P, 0.50 * S, {
        crownPuff: 0.18,
        edgeRound: 0.30,
        cx: 0,
        cy: seatTopY - 0.02 * S,
        cz: 0.04 * S,
      }),
    );
    for (const sx of [-1, 1]) {
      upperAcc.push(
        buildPlumpedCushionGeo(0.095 * S, 0.13 * S, 0.48 * S, {
          crownPuff: 0.24,
          edgeRound: 0.38,
          cx: sx * 0.245 * S,
          cy: seatTopY + 0.01 * S,
          cz: 0.04 * S,
          rotZ: -sx * 0.26,
        }),
      );
      // 4D Gaming armrests
      const armY = seatTopY + 0.22 * S;
      upperDark.push(
        boxGeo(0.045 * S, 0.22 * S, 0.065 * S, sx * 0.31 * S, seatTopY + 0.10 * S, 0.02 * S),
        buildPlumpedCushionGeo(0.095 * S, 0.03 * S, 0.27 * S, {
          crownPuff: 0.14,
          edgeRound: 0.38,
          cx: sx * 0.31 * S,
          cy: armY,
          cz: 0.04 * S,
        }),
      );
      // Side racing recline hinge cover + automotive lever
      upperDark.push(boxGeo(0.032 * S, 0.14 * S, 0.12 * S, sx * 0.27 * S, seatTopY + 0.04 * S, -0.18 * S));
    }

    // Articulating Tall Racing Bucket Backrest (reclines up to 68°!)
    const backPivot = new THREE.Vector3(0, seatTopY + 0.02 * S, -0.20 * S);
    const backM = new THREE.Matrix4()
      .makeTranslation(backPivot.x, backPivot.y, backPivot.z)
      .multiply(new THREE.Matrix4().makeRotationX(-pose.backTiltRad));

    const backCore = buildPlumpedCushionGeo(0.40 * S, 0.80 * S, 0.10 * S, {
      crownPuff: 0.16,
      edgeRound: 0.28,
      cx: 0,
      cy: 0.40 * S,
      cz: -0.02 * S,
    });
    backCore.applyMatrix4(backM);
    upperUph.push(backCore);

    // Sculpted automotive shoulder wings & torso side bolsters
    for (const sx of [-1, 1]) {
      const wing = buildPlumpedCushionGeo(0.11 * S, 0.68 * S, 0.13 * S, {
        crownPuff: 0.26,
        edgeRound: 0.40,
        cx: sx * 0.23 * S,
        cy: 0.38 * S,
        cz: 0.03 * S,
        rotY: -sx * 0.34,
      });
      wing.applyMatrix4(backM);
      upperAcc.push(wing);

      // Harness pass-through bezel eyelets
      const eyelet = new THREE.TorusGeometry(0.032 * S, 0.008 * S, 8, 16);
      eyelet.scale(1.3, 0.72, 1);
      eyelet.translate(sx * 0.095 * S, 0.62 * S, 0.03 * S);
      eyelet.applyMatrix4(backM);
      upperDark.push(eyelet);
    }

    // Detachable contoured Lumbar Pillow + Headrest Neck Pillow!
    const lumbarPillow = buildPlumpedCushionGeo(0.32 * S, 0.17 * S, 0.095 * S, {
      crownPuff: 0.34,
      edgeRound: 0.44,
      cx: 0,
      cy: 0.17 * S,
      cz: 0.07 * S,
    });
    const neckPillow = buildPlumpedCushionGeo(0.28 * S, 0.15 * S, 0.09 * S, {
      crownPuff: 0.34,
      edgeRound: 0.46,
      cx: 0,
      cy: 0.68 * S,
      cz: 0.07 * S,
    });
    lumbarPillow.applyMatrix4(backM);
    neckPillow.applyMatrix4(backM);
    upperAcc.push(lumbarPillow, neckPillow);

    const rotM = new THREE.Matrix4().makeRotationY(swivelRad);
    applyTransformToArray(upperUph, rotM);
    applyTransformToArray(upperAcc, rotM);
    applyTransformToArray(upperDark, rotM);
    applyTransformToArray(upperMetal, rotM);
    uphParts.push(...upperUph);
    accentParts.push(...upperAcc);
    darkParts.push(...upperDark);
    metalParts.push(...upperMetal);

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Pro Gaming Bucket Seat', x: 0, y: seatTopY + 0.03 * S, z: 0.04 * S }],
      armY: seatTopY + 0.24 * S,
      armHalfSpanX: 0.31 * S,
      armZ: 0.04 * S,
      footY: 0.04 * S,
      footZ: 0.48 * S,
      swivelRad,
    });
  }

  // =========================================================================
  // 13. SCULPTED MID-CENTURY WISHBONE DINING CHAIR (`dining_chair`)
  // =========================================================================
  else if (spec.archetype === 'dining_chair') {
    seatCount = 1;
    const seatY = 0.45 * S;
    const W = 0.54 * S;
    const D = 0.50 * S;

    // 1. Define continuous steam-bent horseshoe top rail FIRST so every leg & Y-splat
    //    mortises into exact curve-sampled 3D joint coordinates (zero disconnected posts!).
    const crestPts = [
      new THREE.Vector3(0.245 * S, seatY + 0.225 * S, 0.175 * S),
      new THREE.Vector3(0.26 * S, seatY + 0.26 * S, 0.02 * S),
      new THREE.Vector3(0.228 * S, seatY + 0.305 * S, -0.13 * S),
      new THREE.Vector3(0.135 * S, seatY + 0.345 * S, -0.22 * S),
      new THREE.Vector3(0.0, seatY + 0.36 * S, -0.242 * S),
      new THREE.Vector3(-0.135 * S, seatY + 0.345 * S, -0.22 * S),
      new THREE.Vector3(-0.228 * S, seatY + 0.305 * S, -0.13 * S),
      new THREE.Vector3(-0.26 * S, seatY + 0.26 * S, 0.02 * S),
      new THREE.Vector3(-0.245 * S, seatY + 0.225 * S, 0.175 * S),
    ];
    const crestCurve = new THREE.CatmullRomCurve3(crestPts);
    woodParts.push(
      buildBishopTubeGeometry(crestCurve, 34, 12, (u) => 0.0165 * S * (0.88 + 0.24 * Math.sin(u * Math.PI))),
    );
    // Smooth rounded hardwood end-caps on the left & right horseshoe armrest tips
    for (const tipU of [0, 1]) {
      const tip = crestCurve.getPoint(tipU);
      const cap = new THREE.SphereGeometry(0.015 * S, 10, 8);
      cap.translate(tip.x, tip.y, tip.z);
      woodParts.push(cap);
    }

    // Exact shared joint points sampled directly on the horseshoe top rail!
    const frontArmJointR = crestCurve.getPoint(0.03);
    const frontArmJointL = crestCurve.getPoint(0.97);
    const rearPostJointR = crestCurve.getPoint(0.25);
    const rearPostJointL = crestCurve.getPoint(0.75);
    const splatTopR = crestCurve.getPoint(0.41);
    const splatTopL = crestCurve.getPoint(0.59);

    // Exact seat-height rail corners
    const seatFL = new THREE.Vector3(-0.23 * S, seatY - 0.018 * S, 0.185 * S);
    const seatFR = new THREE.Vector3(0.23 * S, seatY - 0.018 * S, 0.185 * S);
    const seatBL = new THREE.Vector3(-0.21 * S, seatY - 0.018 * S, -0.175 * S);
    const seatBR = new THREE.Vector3(0.21 * S, seatY - 0.018 * S, -0.175 * S);

    // 2. Continuous bent/turned hardwood legs rising from y = 0 through seat corners directly INTO the horseshoe rail!
    const buildJoinedLeg = (foot: THREE.Vector3, knee: THREE.Vector3, topJoint: THREE.Vector3) => {
      const c = new THREE.CatmullRomCurve3([foot, knee, topJoint]);
      woodParts.push(buildBishopTubeGeometry(c, 16, 10, (u) => THREE.MathUtils.lerp(0.013 * S, 0.0165 * S, Math.sin(u * Math.PI * 0.72))));
    };
    buildJoinedLeg(new THREE.Vector3(-0.25 * S, 0.002, 0.22 * S), seatFL, frontArmJointL);
    buildJoinedLeg(new THREE.Vector3(0.25 * S, 0.002, 0.22 * S), seatFR, frontArmJointR);
    buildJoinedLeg(new THREE.Vector3(-0.235 * S, 0.002, -0.24 * S), seatBL, rearPostJointL);
    buildJoinedLeg(new THREE.Vector3(0.235 * S, 0.002, -0.24 * S), seatBR, rearPostJointR);

    // 3. Perimeter seat frame rails & lower side/rear stretchers welded cleanly between the 4 legs
    const flStretch = new THREE.Vector3(-0.243 * S, 0.16 * S, 0.207 * S);
    const frStretch = new THREE.Vector3(0.243 * S, 0.16 * S, 0.207 * S);
    const blStretch = new THREE.Vector3(-0.226 * S, 0.16 * S, -0.217 * S);
    const brStretch = new THREE.Vector3(0.226 * S, 0.16 * S, -0.217 * S);
    const rails: Array<[THREE.Vector3, THREE.Vector3, number]> = [
      [seatFL, seatFR, 0.0155 * S],
      [seatBL, seatBR, 0.0155 * S],
      [seatFL, seatBL, 0.015 * S],
      [seatFR, seatBR, 0.015 * S],
      [flStretch, blStretch, 0.010 * S],
      [frStretch, brStretch, 0.010 * S],
      [blStretch, brStretch, 0.010 * S],
    ];
    for (const [p0, p1, rad] of rails) {
      woodParts.push(buildBishopTubeGeometry(new THREE.CatmullRomCurve3([p0, p1]), 6, 8, () => rad));
    }

    // 4. Iconic Sculpted Y-shaped Wishbone Central Splat welded cleanly from rear apron to horseshoe crest!
    const splatBase = new THREE.Vector3(0, seatY - 0.018 * S, -0.175 * S);
    const splatFork = new THREE.Vector3(0, seatY + 0.175 * S, -0.212 * S);
    woodParts.push(
      buildBishopTubeGeometry(new THREE.CatmullRomCurve3([splatBase, splatFork]), 8, 10, (u) => THREE.MathUtils.lerp(0.019 * S, 0.015 * S, u)),
      buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([splatFork, new THREE.Vector3(-0.045 * S, seatY + 0.265 * S, -0.224 * S), splatTopL]),
        8,
        10,
        () => 0.0135 * S,
      ),
      buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([splatFork, new THREE.Vector3(0.045 * S, seatY + 0.265 * S, -0.224 * S), splatTopR]),
        8,
        10,
        () => 0.0135 * S,
      ),
    );

    // 5. Woven Danish paper-cord / plump upholstered seat cushion framed flush inside the 4 rails
    uphParts.push(
      buildPlumpedCushionGeo(W * 0.80, 0.052 * S * P, D * 0.72, {
        crownPuff: 0.20,
        edgeRound: 0.34,
        seatScoop: 0.10,
        cx: 0,
        cy: seatY + 0.008 * S,
        cz: 0.005 * S,
      }),
    );

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Wishbone Dining Seat', x: 0, y: seatY + 0.04 * S, z: 0.01 * S }],
      armY: seatY + 0.26 * S,
      armHalfSpanX: 0.25 * S,
      armZ: 0.05 * S,
      footY: 0.04 * S,
      footZ: 0.38 * S,
    });
  }

  // =========================================================================
  // 14. SWIVEL COUNTER & BAR STOOL (`bar_stool`)
  // =========================================================================
  else if (spec.archetype === 'bar_stool') {
    seatCount = 1;
    articulation = 'swivel_stool';
    swivelRad = THREE.MathUtils.degToRad(spec.swivelDeg);
    const seatY = (0.64 + spec.height01 * 0.14) * S;

    // Weighted brushed-chrome circular trumpet pedestal resting flat on y = 0
    const basePts = [
      new THREE.Vector2(0.004, 0.0),
      new THREE.Vector2(0.22 * S, 0.0),
      new THREE.Vector2(0.22 * S, 0.018 * S),
      new THREE.Vector2(0.16 * S, 0.042 * S),
      new THREE.Vector2(0.042 * S, 0.085 * S),
      new THREE.Vector2(0.036 * S, 0.38 * S),
      new THREE.Vector2(0.004, 0.38 * S),
    ];
    metalParts.push(new THREE.LatheGeometry(basePts, 28));
    // Anti-slip rubber floor ring under pedestal
    const floorRing = new THREE.TorusGeometry(0.215 * S, 0.007 * S, 6, 24);
    floorRing.rotateX(Math.PI / 2);
    floorRing.translate(0, 0.007 * S, 0);
    darkParts.push(floorRing);

    // Telescopic hydraulic chrome lift shaft
    const shaftH = Math.max(0.18 * S, seatY - 0.34 * S);
    const shaft = new THREE.CylinderGeometry(0.024 * S, 0.026 * S, shaftH, 16);
    shaft.translate(0, 0.34 * S + shaftH * 0.5, 0);
    metalParts.push(shaft);

    const upperUph: THREE.BufferGeometry[] = [];
    const upperWood: THREE.BufferGeometry[] = [];
    const upperMetal: THREE.BufferGeometry[] = [];
    const upperDark: THREE.BufferGeometry[] = [];

    // Full 360° ergonomic tubular chrome footrest ring mounted to the upper shaft!
    const footRingY = seatY - 0.38 * S;
    const footRing = new THREE.TorusGeometry(0.19 * S, 0.011 * S, 10, 28);
    footRing.rotateX(Math.PI / 2);
    footRing.translate(0, footRingY, 0);
    upperMetal.push(footRing);
    for (let s = 0; s < 3; s++) {
      const sa = (s / 3) * Math.PI * 2;
      upperMetal.push(
        buildBishopTubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, footRingY, 0),
            new THREE.Vector3(Math.cos(sa) * 0.19 * S, footRingY, Math.sin(sa) * 0.19 * S),
          ]),
          4,
          6,
          () => 0.009 * S,
        ),
      );
    }

    // Under-seat mounting flange + hydraulic height-adjust lever
    const mountFlange = new THREE.CylinderGeometry(0.085 * S, 0.065 * S, 0.028 * S, 16);
    mountFlange.translate(0, seatY - 0.072 * S, 0);
    upperDark.push(mountFlange);
    upperMetal.push(
      buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.04 * S, seatY - 0.08 * S, 0),
          new THREE.Vector3(-0.18 * S, seatY - 0.09 * S, 0.02 * S),
        ]),
        4,
        6,
        () => 0.005 * S,
      ),
    );
    upperDark.push(boxGeo(0.036 * S, 0.014 * S, 0.055 * S, -0.19 * S, seatY - 0.09 * S, 0.02 * S));

    // Gently dished bent-walnut seat shell strictly UNDER the seat cushion (zero edge clipping!)
    const shellPan = buildCurvedShellGeo(0.45 * S, 0.40 * S, 0.018 * S, 0.022 * S, 0.008 * S, 0, 0, 0, -Math.PI / 2);
    shellPan.translate(0, seatY - 0.056 * S, 0.01 * S);
    upperWood.push(shellPan);

    // Matching-curvature bent-walnut lumbar backrest shell (outer rear) + twin structural steel/walnut brackets!
    const backShellZ = -0.215 * S;
    const backShellY = seatY + 0.145 * S;
    upperWood.push(
      buildCurvedShellGeo(0.46 * S, 0.21 * S, 0.018 * S, 0.115 * S, 0.016 * S, 0, backShellY, backShellZ, -0.10),
    );
    for (const sx of [-1, 1]) {
      const strutCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.135 * S, seatY - 0.055 * S, -0.06 * S),
        new THREE.Vector3(sx * 0.145 * S, seatY - 0.045 * S, -0.175 * S),
        new THREE.Vector3(sx * 0.145 * S, backShellY - 0.02 * S, -0.185 * S),
      ]);
      upperMetal.push(buildBishopTubeGeometry(strutCurve, 10, 8, () => 0.010 * S));
    }

    // Plump tailored leather seat cushion seated cleanly ABOVE the walnut dish
    upperUph.push(
      buildPlumpedCushionGeo(0.41 * S, 0.072 * S * P, 0.37 * S, {
        crownPuff: 0.24 * P,
        edgeRound: 0.44,
        seatScoop: 0.08,
        cx: 0,
        cy: seatY - 0.002 * S,
        cz: 0.015 * S,
      }),
    );

    // Matching-curvature curved leather backrest pad seated strictly on the INNER (+Z) face of the walnut shell!
    upperUph.push(
      buildCurvedShellGeo(
        0.415 * S,
        0.168 * S,
        0.032 * S * P,
        0.105 * S,
        0.014 * S,
        0,
        backShellY,
        backShellZ + 0.032 * S,
        -0.10,
      ),
    );

    const rotM = new THREE.Matrix4().makeRotationY(swivelRad);
    applyTransformToArray(upperUph, rotM);
    applyTransformToArray(upperWood, rotM);
    applyTransformToArray(upperMetal, rotM);
    applyTransformToArray(upperDark, rotM);
    uphParts.push(...upperUph);
    woodParts.push(...upperWood);
    metalParts.push(...upperMetal);
    darkParts.push(...upperDark);

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Bar Stool Seat', x: 0, y: seatY + 0.038 * S, z: 0.02 * S }],
      armY: seatY + 0.10 * S,
      armHalfSpanX: 0.22 * S,
      armZ: 0.04 * S,
      footY: footRingY + 0.015 * S,
      footZ: 0.20 * S,
      swivelRad,
    });
  }

  // =========================================================================
  // 15. CLASSIC TIMBER ROCKING CHAIR (`rocking_chair`)
  // =========================================================================
  else if (spec.archetype === 'rocking_chair') {
    seatCount = 1;
    articulation = 'rocker';
    const rockRad = THREE.MathUtils.degToRad(spec.rockDeg);
    const seatY = 0.43 * S;
    const W = 0.66 * S;
    const rockerR = 1.15 * S;

    const rWood: THREE.BufferGeometry[] = [];
    const rUph: THREE.BufferGeometry[] = [];
    const rAcc: THREE.BufferGeometry[] = [];

    // 2 Wide sweeping Bishop-swept curved timber rocker runners grounded smoothly at bottom apex!
    for (const sx of [-1, 1]) {
      const rx = sx * 0.27 * S;
      const runnerPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const z = THREE.MathUtils.lerp(-0.44 * S, 0.44 * S, i / 16);
        const y = 0.022 * S + (z * z) / (2 * rockerR);
        runnerPts.push(new THREE.Vector3(rx, y, z));
      }
      rWood.push(buildBishopTubeGeometry(new THREE.CatmullRomCurve3(runnerPts), 24, 10, () => 0.021 * S));

      // Front & rear turned legs rising straight out of the curved rocker runner
      const fBaseY = 0.022 * S + (0.21 * S) * (0.21 * S) / (2 * rockerR);
      const bBaseY = 0.022 * S + (0.22 * S) * (0.22 * S) / (2 * rockerR);
      rWood.push(
        buildBishopTubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(rx, fBaseY, 0.21 * S),
            new THREE.Vector3(rx, seatY + 0.21 * S, 0.19 * S),
          ]),
          8,
          10,
          (u) => THREE.MathUtils.lerp(0.019 * S, 0.015 * S, u),
        ),
        buildBishopTubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(rx, bBaseY, -0.22 * S),
            new THREE.Vector3(rx, seatY, -0.20 * S),
            new THREE.Vector3(rx, seatY + 0.60 * S, -0.32 * S),
          ]),
          14,
          10,
          (u) => THREE.MathUtils.lerp(0.020 * S, 0.016 * S, u),
        ),
      );

      // Sculpted paddle armrest
      rWood.push(
        buildPlumpedCushionGeo(0.068 * S, 0.026 * S, 0.48 * S, {
          crownPuff: 0.16,
          edgeRound: 0.36,
          cx: rx,
          cy: seatY + 0.22 * S,
          cz: -0.02 * S,
        }),
      );
    }

    // Box stretchers + slatted steam-bent tall backrest!
    rWood.push(
      boxGeo(0.54 * S, 0.028 * S, 0.028 * S, 0, 0.18 * S, 0.20 * S),
      boxGeo(0.54 * S, 0.028 * S, 0.028 * S, 0, 0.18 * S, -0.21 * S),
      // Carved timber seat pan
      buildPlumpedCushionGeo(W * 0.84, 0.042 * S, 0.48 * S, {
        crownPuff: 0.1,
        edgeRound: 0.24,
        cx: 0,
        cy: seatY - 0.01 * S,
        cz: 0.0,
      }),
      // Top arched crown crest rail
      buildCurvedShellGeo(0.58 * S, 0.10 * S, 0.026 * S, 0.05 * S, 0.01 * S, 0, seatY + 0.56 * S, -0.30 * S, -0.20),
    );
    // 5 Vertical turned spindles connecting seat back to crest rail
    for (let sp = 0; sp < 5; sp++) {
      const spX = (-0.18 + (sp / 4) * 0.36) * S;
      rWood.push(
        buildBishopTubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(spX, seatY, -0.20 * S),
            new THREE.Vector3(spX, seatY + 0.55 * S, -0.30 * S),
          ]),
          8,
          8,
          () => 0.010 * S,
        ),
      );
    }

    // Tied tufted seat cushion + plush back cushion!
    rUph.push(
      buildPlumpedCushionGeo(0.50 * S, 0.075 * S * P, 0.45 * S, {
        crownPuff: 0.28 * P,
        edgeRound: 0.38,
        tuftCols: 2,
        tuftRows: 2,
        buttonsOut: rAcc,
        cx: 0,
        cy: seatY + 0.045 * S,
        cz: 0.01 * S,
      }),
      buildPlumpedCushionGeo(0.46 * S, 0.42 * S, 0.075 * S * P, {
        crownPuff: 0.26 * P,
        edgeRound: 0.38,
        tuftCols: 2,
        tuftRows: 2,
        buttonsOut: rAcc,
        cx: 0,
        cy: seatY + 0.28 * S,
        cz: -0.21 * S,
        rotX: -0.20,
      }),
    );

    // Apply physical rolling contact pitch around the rocker's instant center of curvature!
    const rockM = new THREE.Matrix4()
      .makeTranslation(0, rockerR, 0)
      .multiply(new THREE.Matrix4().makeRotationX(rockRad))
      .multiply(new THREE.Matrix4().makeTranslation(0, -rockerR, 0));
    applyTransformToArray(rWood, rockM);
    applyTransformToArray(rUph, rockM);
    applyTransformToArray(rAcc, rockM);
    woodParts.push(...rWood);
    uphParts.push(...rUph);
    accentParts.push(...rAcc);

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [{ label: 'Rocking Chair Seat', x: 0, y: seatY + 0.08 * S, z: 0.01 * S }],
      armY: seatY + 0.24 * S,
      armHalfSpanX: 0.27 * S,
      armZ: 0.04 * S,
      footY: 0.04 * S,
      footZ: 0.46 * S,
    });
  }

  // =========================================================================
  // 16. CLASSIC ARCHITECTURAL PARK & ENTRYWAY BENCH (`park_bench`)
  // =========================================================================
  else {
    seatCount = 3;
    const W = 1.66 * S;
    const seatY = 0.44 * S;

    // 2 Ornate cast-iron / powder-coated dark steel side end frames + center support rib!
    for (const sx of [-1, 1]) {
      const fx = sx * (W * 0.44);
      // Front leg curving seamlessly up into graceful scrolled armrest
      const frontArmCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fx, 0.01 * S, 0.28 * S),
        new THREE.Vector3(fx, seatY * 0.65, 0.26 * S),
        new THREE.Vector3(fx, seatY + 0.21 * S, 0.22 * S),
        new THREE.Vector3(fx, seatY + 0.22 * S, -0.02 * S),
        new THREE.Vector3(fx, seatY + 0.20 * S, -0.22 * S),
      ]);
      darkParts.push(buildBishopTubeGeometry(frontArmCurve, 18, 8, () => 0.018 * S));

      // Rear leg sweeping into angled backrest spine
      const rearBackCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fx, 0.01 * S, -0.26 * S),
        new THREE.Vector3(fx, seatY, -0.20 * S),
        new THREE.Vector3(fx, seatY + 0.40 * S, -0.30 * S),
      ]);
      darkParts.push(buildBishopTubeGeometry(rearBackCurve, 14, 8, () => 0.018 * S));

      // Contoured under-seat iron bridge + decorative Victorian scroll ring!
      const bridgeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fx, seatY - 0.01 * S, 0.26 * S),
        new THREE.Vector3(fx, seatY - 0.03 * S, 0.02 * S),
        new THREE.Vector3(fx, seatY - 0.01 * S, -0.20 * S),
      ]);
      darkParts.push(buildBishopTubeGeometry(bridgeCurve, 10, 8, () => 0.016 * S));
      const scroll = new THREE.TorusGeometry(0.082 * S, 0.010 * S, 8, 18);
      scroll.rotateY(Math.PI / 2);
      scroll.translate(fx, seatY - 0.13 * S, 0.02 * S);
      darkParts.push(scroll);

      // Floor anchor foot pads
      darkParts.push(
        boxGeo(0.048 * S, 0.014 * S, 0.065 * S, fx, 0.007 * S, 0.28 * S),
        boxGeo(0.048 * S, 0.014 * S, 0.065 * S, fx, 0.007 * S, -0.26 * S),
      );
    }

    // Center diagonal iron brace preventing slat sag
    darkParts.push(
      buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, seatY - 0.02 * S, 0.22 * S),
          new THREE.Vector3(0, seatY - 0.04 * S, -0.18 * S),
          new THREE.Vector3(0, seatY + 0.36 * S, -0.29 * S),
        ]),
        12,
        6,
        () => 0.012 * S,
      ),
    );

    // 5 Ergonomic contoured cedar/teak seat slats + 4 backrest slats + domed brass carriage bolts!
    for (let s = 0; s < 5; s++) {
      const t = s / 4;
      const sz = THREE.MathUtils.lerp(0.24 * S, -0.17 * S, t);
      const sy = seatY + (s === 0 ? -0.01 * S : Math.sin(t * Math.PI) * -0.015 * S);
      woodParts.push(
        buildPlumpedCushionGeo(W, 0.030 * S, 0.072 * S, {
          crownPuff: 0.08,
          edgeRound: 0.22,
          cx: 0,
          cy: sy,
          cz: sz,
          rotX: s === 0 ? 0.18 : 0.03,
        }),
      );
      for (const bx of [-W * 0.44, 0, W * 0.44]) {
        const bolt = new THREE.SphereGeometry(0.0065 * S, 6, 5);
        bolt.translate(bx, sy + 0.015 * S, sz);
        metalParts.push(bolt);
      }
    }

    for (let b = 0; b < 4; b++) {
      const t = b / 3;
      const by = seatY + (0.12 + t * 0.26) * S;
      const bz = -0.22 * S - t * 0.07 * S;
      woodParts.push(
        buildPlumpedCushionGeo(W, 0.068 * S, 0.028 * S, {
          crownPuff: 0.08,
          edgeRound: 0.22,
          cx: 0,
          cy: by,
          cz: bz,
          rotX: -0.22,
        }),
      );
      for (const bx of [-W * 0.44, 0, W * 0.44]) {
        const bolt = new THREE.SphereGeometry(0.0065 * S, 6, 5);
        bolt.translate(bx, by, bz + 0.014 * S);
        metalParts.push(bolt);
      }
    }

    // Optional plush outdoor bench cushion pad when plushness > 1.05
    if (P > 1.04) {
      uphParts.push(
        buildPlumpedCushionGeo(W * 0.86, 0.062 * S, 0.42 * S, {
          crownPuff: 0.24,
          edgeRound: 0.36,
          tuftCols: 4,
          tuftRows: 1,
          buttonsOut: accentParts,
          cx: 0,
          cy: seatY + 0.045 * S,
          cz: 0.03 * S,
        }),
      );
    }

    vrmAnchors = buildSeatingVrmAnchors({
      seatCenters: [
        { label: 'Center Park Bench Seat', x: 0, y: seatY + 0.03 * S, z: 0.03 * S },
        { label: 'Left Park Bench Seat', x: -0.50 * S, y: seatY + 0.03 * S, z: 0.03 * S },
        { label: 'Right Park Bench Seat', x: 0.50 * S, y: seatY + 0.03 * S, z: 0.03 * S },
      ],
      armY: seatY + 0.22 * S,
      armHalfSpanX: 0.72 * S,
      armZ: 0.04 * S,
      footY: 0.04 * S,
      footZ: 0.46 * S,
    });
  }

  // Merge each material bucket into crisp, low-draw-call studio meshes!
  const addMerged = (
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    parent: THREE.Group,
    name: string,
  ) => {
    const merged = mergeSafe(geos);
    if (!merged) return;
    disposables.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  };

  addMerged(woodParts, woodMat, baseFrameTier, 'seat_wood_frame_mesh');
  addMerged(metalParts, metalMat, baseFrameTier, 'seat_metal_hardware_mesh');
  addMerged(darkParts, darkMechMat, baseFrameTier, 'seat_mechanism_base_mesh');
  addMerged(uphParts, upholsteryMat, upholsteryTier, 'seat_upholstery_mesh');
  addMerged(accentParts, accentMat, accentDetailTier, 'seat_accent_details_mesh');

  root.add(baseFrameTier, upholsteryTier, accentDetailTier);

  return {
    root,
    baseFrameTier,
    upholsteryTier,
    accentDetailTier,
    vrmAnchors,
    seatCount,
    articulation,
    disposables,
  };
}
