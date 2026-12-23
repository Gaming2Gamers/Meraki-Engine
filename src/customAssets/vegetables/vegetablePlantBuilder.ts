import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash01 } from '../../utils/hash';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import { buildSculptedLeafGeo } from '../planterBotany';
import {
  buildProceduralVegetable,
  VegArchetypeId,
  VegSculptSpec,
} from './vegetableSculptors';
import {
  evaluateGrowthCurves,
  getVegetableHabitatProfile,
  GrowthCurveValues,
  VegHabitatProfile,
} from './vegetableGrowthEngine';
import { createVegetableSkinTextures, VegSkinPattern } from './vegetableTextures';

export interface PlantedVegSpec extends VegSculptSpec {
  /** 0.00 = freshly sprouted seedling, 0.40 = vegetative, 0.70 = flowering/fruit set, 1.00 = harvest ready */
  growthStage: number;
  /** For underground crops: 0 = full 360° soil mound, >= 0.4 = botanical cutaway cross-section revealing buried roots/tubers */
  soilCutaway: number;
  /** For above-ground fruiting/leafy plants: 0.4..1.4 crop density multiplier */
  cropYield: number;
}

export interface PlantedVegBuildOutput {
  root: THREE.Group;
  habitatTier: THREE.Group;
  plantTier: THREE.Group;
  cropTier: THREE.Group;
  habitat: VegHabitatProfile;
  curves: GrowthCurveValues;
  disposables: Array<{ dispose: () => void }>;
}

const UP = new THREE.Vector3(0, 1, 0);

function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  if (!g.getAttribute('uv')) {
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) * 2.5 + 0.5;
      uv[i * 2 + 1] = pos.getY(i) * 2.5;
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

function safeLathe(
  pts: Array<[number, number]>,
  segments = 24,
  phiStart = 0,
  phiLength = Math.PI * 2,
): THREE.BufferGeometry {
  const v2 = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  return new THREE.LatheGeometry(v2, segments, phiStart, phiLength);
}

function placeLeaf(
  proto: THREE.BufferGeometry,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  rollRad: number,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.BufferGeometry {
  const g = proto.clone();
  const zAxis = dir.clone().normalize();
  const refUp = Math.abs(zAxis.y) > 0.94 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3().crossVectors(refUp, zAxis).normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  if (Math.abs(rollRad) > 1e-4) {
    basis.multiply(new THREE.Matrix4().makeRotationZ(rollRad));
  }
  const m = new THREE.Matrix4()
    .makeTranslation(origin.x, origin.y, origin.z)
    .multiply(basis)
    .multiply(new THREE.Matrix4().makeScale(sx, sy, sz));
  g.applyMatrix4(m);
  return g;
}

/**
 * Samples the exact top crown centroid `(x, y, z)` of a translated vegetable body geometry
 * so seedling sprouts, rosettes, and tubular allium tops always fuse directly into the
 * vegetable's physical top shoulder at EVERY growth stage (seedling -> harvest)!
 */
function getTopCrownPoint(geo: THREE.BufferGeometry): THREE.Vector3 {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const bodyH = Math.max(0.004, bb.max.y - bb.min.y);
  const yThresh = bb.max.y - Math.max(0.004, bodyH * 0.14);
  let sx = 0;
  let sz = 0;
  let count = 0;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    if (py >= yThresh) {
      sx += pos.getX(i);
      sz += pos.getZ(i);
      count++;
    }
  }
  if (count === 0) {
    return new THREE.Vector3((bb.min.x + bb.max.x) * 0.5, bb.max.y, (bb.min.z + bb.max.z) * 0.5);
  }
  return new THREE.Vector3(sx / count, bb.max.y, sz / count);
}

function buildFlowerBlossom(center: THREE.Vector3, dir: THREE.Vector3, radius: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const petalProto = buildSculptedLeafGeo(radius, radius * 0.58, radius * 0.14, radius * 0.06, false, 2, 3);
  const d = dir.clone().normalize();
  const ref = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3().crossVectors(ref, d).normalize();
  const bitangent = new THREE.Vector3().crossVectors(d, tangent).normalize();

  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    const pDir = tangent
      .clone()
      .multiplyScalar(Math.cos(a) * 0.85)
      .addScaledVector(bitangent, Math.sin(a) * 0.85)
      .addScaledVector(d, 0.42)
      .normalize();
    parts.push(placeLeaf(petalProto, center, pDir, 0, 1, 1, 1));
  }
  petalProto.dispose();
  const core = new THREE.SphereGeometry(radius * 0.26, 8, 6);
  core.translate(center.x, center.y, center.z);
  parts.push(core);
  return mergeSafe(parts) ?? new THREE.SphereGeometry(radius * 0.3, 8, 6);
}

/**
 * Builds a rich, organically sculpted garden soil mound resting flush on y = 0.
 * When `isCutaway` is true, slices the front half (+Z) cleanly open with a solid vertical
 * cross-section dirt face at z = 0 so underground carrots, potatoes, beets, radishes,
 * onions, garlic, and ginger are dramatically visible growing inside the earth!
 */
function buildGardenSoilMound(
  radius: number,
  height: number,
  seed: number,
  isCutaway: boolean,
): { moundGeo: THREE.BufferGeometry; surfaceYAtCenter: number } {
  const pts: Array<[number, number]> = [
    [0.002, 0.0],
    [radius * 0.98, 0.0],
    [radius * 1.0, height * 0.16],
    [radius * 0.92, height * 0.48],
    [radius * 0.72, height * 0.82],
    [radius * 0.38, height * 0.97],
    [0.002, height],
  ];

  const parts: THREE.BufferGeometry[] = [];
  if (isCutaway) {
    // Back half dome (z <= 0 in Three.js LatheGeometry: phi in [PI/2, 3*PI/2])
    const backDome = safeLathe(pts, 28, Math.PI * 0.5, Math.PI);
    const pos = backDome.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // Keep bottom flat (y === 0) and front cutaway plane flat (|z| < 0.004)
      if (y > 0.004 && z < -0.006) {
        const clod = 0.008 * Math.sin(x * 28 + seed) * Math.cos(z * 26 + seed * 1.3);
        pos.setY(i, Math.max(0.003, y + clod));
      }
    }
    backDome.computeVertexNormals();
    parts.push(backDome);

    // Solid vertical cross-section dirt wall at z = 0 facing +Z (CCW in XY -> +Z normal)
    const faceShape = new THREE.Shape();
    faceShape.moveTo(-radius * 0.98, 0);
    faceShape.lineTo(radius * 0.98, 0);
    faceShape.lineTo(radius * 1.0, height * 0.16);
    faceShape.lineTo(radius * 0.92, height * 0.48);
    faceShape.lineTo(radius * 0.72, height * 0.82);
    faceShape.lineTo(radius * 0.38, height * 0.97);
    faceShape.lineTo(0, height);
    faceShape.lineTo(-radius * 0.38, height * 0.97);
    faceShape.lineTo(-radius * 0.72, height * 0.82);
    faceShape.lineTo(-radius * 0.92, height * 0.48);
    faceShape.lineTo(-radius * 1.0, height * 0.16);
    faceShape.closePath();
    const faceGeo = new THREE.ShapeGeometry(faceShape, 1);
    // Normalize cross-section dirt wall UVs so soil texture matches crisp mound scale (zero stretching!)
    const fPos = faceGeo.getAttribute('position') as THREE.BufferAttribute;
    const fUv = faceGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < fPos.count; i++) {
      fUv.setXY(i, (fPos.getX(i) / (radius * 2)) * 2.4 + 0.5, (fPos.getY(i) / Math.max(0.05, height)) * 1.1);
    }
    parts.push(faceGeo);
  } else {
    const fullDome = safeLathe(pts, 32, 0, Math.PI * 2);
    const pos = fullDome.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y > 0.004) {
        const clod =
          0.009 * Math.sin(x * 26 + seed) * Math.cos(z * 24 + seed * 1.4) +
          0.005 * Math.sin((x + z) * 42);
        pos.setY(i, Math.max(0.003, y + clod));
      }
    }
    fullDome.computeVertexNormals();
    parts.push(fullDome);
  }

  // Scatter subtle organic soil clods & garden pebbles resting on top of the bed
  const clodCount = isCutaway ? 7 : 12;
  for (let c = 0; c < clodCount; c++) {
    const a = isCutaway
      ? Math.PI + 0.25 + (c / clodCount) * (Math.PI - 0.5)
      : (c / clodCount) * Math.PI * 2 + hash01(`cl_a_${c}`, seed) * 0.4;
    const dist = radius * (0.45 + hash01(`cl_d_${c}`, seed) * 0.36);
    const cr = 0.011 + hash01(`cl_r_${c}`, seed) * 0.012;
    const clod = new THREE.DodecahedronGeometry(cr, 0);
    clod.scale(1.2, 0.55, 1.0);
    const py = height * (1 - Math.pow(dist / radius, 1.8) * 0.55);
    clod.translate(Math.cos(a) * dist, Math.max(cr * 0.4, py), Math.sin(a) * dist);
    parts.push(clod);
  }

  return {
    moundGeo: mergeSafe(parts) ?? new THREE.CylinderGeometry(radius * 0.85, radius, height, 20),
    surfaceYAtCenter: height,
  };
}

/**
 * Builds a mossy fallen hardwood oak log resting stably on y = 0 for Shiitake & Oyster mushrooms.
 */
function buildMossyOakLog(radius: number, length: number, seed: number): {
  logGeo: THREE.BufferGeometry;
  topSurfaceY: number;
} {
  const parts: THREE.BufferGeometry[] = [];
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-length * 0.5, radius * 0.96, 0.01),
    new THREE.Vector3(-length * 0.16, radius * 1.02, -0.012),
    new THREE.Vector3(length * 0.18, radius * 0.98, 0.014),
    new THREE.Vector3(length * 0.5, radius * 0.94, -0.008),
  ]);
  const mainLog = buildBishopTubeGeometry(curve, 22, 18, (u, theta) => {
    const barkFlute = 1 + 0.06 * Math.sin(theta * 9 + u * 5 + seed);
    const taper = 0.94 + 0.1 * Math.sin(u * Math.PI);
    return radius * taper * barkFlute;
  });
  parts.push(mainLog);

  // Small sawn knot stub for organic woodland authenticity
  const stubCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-length * 0.14, radius * 1.1, 0.01),
    new THREE.Vector3(-length * 0.24, radius * 1.48, 0.045),
  ]);
  parts.push(buildBishopTubeGeometry(stubCurve, 6, 10, (u) => THREE.MathUtils.lerp(radius * 0.34, radius * 0.22, u)));

  return {
    logGeo: mergeSafe(parts) ?? new THREE.CylinderGeometry(radius, radius, length, 16),
    topSurfaceY: radius * 1.94,
  };
}

/**
 * Builds a tender freshly sprouted seedling (dicot twin cotyledons OR monocot grassy blade)
 * emerging cleanly from the soil center at early growth stages!
 */
function buildSeedlingSprout(
  origin: THREE.Vector3,
  scale: number,
  isMonocot: boolean,
  leafParts: THREE.BufferGeometry[],
  stemParts: THREE.BufferGeometry[],
): void {
  if (scale <= 0.04) return;
  const h = 0.055 * scale;
  const stemCurve = new THREE.CatmullRomCurve3([
    origin.clone().add(new THREE.Vector3(0, -0.008, 0)),
    origin.clone().add(new THREE.Vector3(0.004 * scale, h * 0.55, 0)),
    origin.clone().add(new THREE.Vector3(0, h, 0)),
  ]);
  stemParts.push(
    buildBishopTubeGeometry(stemCurve, 6, 6, (u) => Math.max(0.0018, THREE.MathUtils.lerp(0.0034, 0.0022, u) * scale)),
  );

  const tip = origin.clone().add(new THREE.Vector3(0, h, 0));
  if (isMonocot) {
    const blade = buildSculptedLeafGeo(0.075 * scale, 0.012 * scale, 0.016 * scale, 0.002 * scale, false, 2, 4);
    leafParts.push(placeLeaf(blade, tip, new THREE.Vector3(0.18, 0.96, 0.12), 0, 1, 1, 1));
    leafParts.push(placeLeaf(blade, tip, new THREE.Vector3(-0.32, 0.92, -0.15), 0.3, 0.72, 0.72, 0.72));
    blade.dispose();
  } else {
    // Classic twin rounded dicot cotyledons + tiny emerging first plumule bud
    const coty = buildSculptedLeafGeo(0.036 * scale, 0.024 * scale, 0.008 * scale, 0.003 * scale, false, 2, 3);
    leafParts.push(placeLeaf(coty, tip, new THREE.Vector3(0.82, 0.56, 0.1), 0, 1, 1, 1));
    leafParts.push(placeLeaf(coty, tip, new THREE.Vector3(-0.82, 0.56, -0.1), 0, 1, 1, 1));
    coty.dispose();
  }
}

/**
 * Builds delicate underground white/cream fibrous feeder roots spreading beneath the soil surface.
 */
function buildUndergroundRootlets(
  origin: THREE.Vector3,
  depth: number,
  spread: number,
  seed: number,
  rootParts: THREE.BufferGeometry[],
): void {
  const strandCount = 6;
  for (let i = 0; i < strandCount; i++) {
    const a = (i / strandCount) * Math.PI * 2 + hash01(`rt_${i}`, seed) * 0.5;
    const len = spread * (0.65 + hash01(`rtl_${i}`, seed) * 0.55);
    const drop = depth * (0.45 + hash01(`rtd_${i}`, seed) * 0.5);
    const p0 = origin.clone();
    const p1 = new THREE.Vector3(
      origin.x + Math.cos(a) * len * 0.5,
      Math.max(0.006, origin.y - drop * 0.5),
      origin.z + Math.sin(a) * len * 0.5,
    );
    const p2 = new THREE.Vector3(
      origin.x + Math.cos(a + 0.35) * len,
      Math.max(0.004, origin.y - drop),
      origin.z + Math.sin(a + 0.35) * len,
    );
    const rc = new THREE.CatmullRomCurve3([p0, p1, p2]);
    rootParts.push(
      buildBishopTubeGeometry(rc, 5, 4, (u) => Math.max(0.0014, THREE.MathUtils.lerp(0.0032, 0.0014, u))),
    );
  }
}

/**
 * Builds a single sculptural hanging fruit/pod for staked bushes, sprawling vines, or bamboo trellises!
 */
function buildHangingFruitGeo(
  archetype: VegArchetypeId,
  subType: string,
  R: number,
  L: number,
  lobeCount?: number,
  lobeDepth?: number,
): THREE.BufferGeometry {
  if (archetype === 'pepper') {
    const isBell = subType === 'bell_pepper';
    const isHabanero = subType === 'habanero';
    const pts: Array<[number, number]> = isBell
      ? [
          [0.003, 0],
          [R * 0.72, L * 0.12],
          [R * 0.96, L * 0.42],
          [R * 0.98, L * 0.78],
          [R * 0.62, L * 0.96],
          [0.003, L],
        ]
      : isHabanero
        ? [
            [0.003, 0],
            [R * 0.55, L * 0.22],
            [R * 1.0, L * 0.56],
            [R * 0.88, L * 0.86],
            [0.003, L],
          ]
        : [
            [0.002, 0],
            [R * 0.38, L * 0.25],
            [R * 0.76, L * 0.58],
            [R * 0.95, L * 0.86],
            [0.003, L],
          ];
    const g = safeLathe(pts, isBell ? 22 : 14);
    if (isBell || isHabanero) {
      const lobes = Math.round(lobeCount ?? 4);
      const depth = lobeDepth ?? 0.12;
      const pos = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const ang = Math.atan2(z, x);
        const env = Math.sin(THREE.MathUtils.clamp(y / L, 0, 1) * Math.PI);
        const mul = 1 + depth * Math.cos(ang * lobes) * env;
        pos.setX(i, x * mul);
        pos.setZ(i, z * mul);
      }
      g.computeVertexNormals();
    }
    // Hang downward from top stem point (y = 0 at attachment, extending down to -L)
    g.translate(0, -L, 0);
    return g;
  }

  if (subType === 'tomato' || subType === 'tomatillo') {
    const g = new THREE.SphereGeometry(R, 18, 14);
    g.scale(1.06, 0.88, 1.06);
    g.translate(0, -R * 0.88, 0);
    return g;
  }

  if (subType === 'eggplant') {
    const g = safeLathe(
      [
        [0.003, 0],
        [R * 0.76, L * 0.14],
        [R * 1.04, L * 0.38],
        [R * 0.76, L * 0.72],
        [R * 0.42, L * 0.94],
        [0.003, L],
      ],
      18,
    );
    g.translate(0, -L, 0);
    return g;
  }

  if (subType === 'okra') {
    const g = safeLathe(
      [
        [0.002, 0],
        [R * 0.42, L * 0.24],
        [R * 0.86, L * 0.62],
        [R * 0.95, L * 0.90],
        [0.003, L],
      ],
      8,
    );
    return g; // Okra pods grow proudly upright!
  }

  if (subType === 'cucumber' || subType === 'zucchini' || subType === 'yellow_squash') {
    const isCrook = subType === 'yellow_squash';
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(isCrook ? R * 0.4 : R * 0.12, -L * 0.45, 0),
      new THREE.Vector3(isCrook ? -R * 0.2 : R * 0.25, -L, 0),
    ]);
    return buildBishopTubeGeometry(curve, 14, 14, (u) => {
      const end = Math.sin(Math.max(0.05, Math.min(0.95, u)) * Math.PI);
      const belly = isCrook ? 0.55 + 0.58 * u : 0.92;
      return Math.max(0.0025, R * belly * (0.38 + 0.62 * Math.pow(end, 0.45)));
    });
  }

  if (archetype === 'pod') {
    const isFlat = subType === 'peas';
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(R * 1.4, -L * 0.48, 0),
      new THREE.Vector3(R * 0.4, -L, 0),
    ]);
    const pod = buildBishopTubeGeometry(curve, 12, 8, (u) => {
      const end = Math.sin(Math.max(0.05, Math.min(0.95, u)) * Math.PI);
      const peaBump = 1 + 0.16 * Math.sin(u * Math.PI * 5);
      return Math.max(0.002, R * end * peaBump);
    });
    if (isFlat) pod.scale(1.0, 1.0, 0.52);
    return pod;
  }

  // Winter squash (pumpkin, butternut, acorn) resting on ground
  const isButternut = subType === 'butternut_squash';
  const isAcorn = subType === 'acorn_squash';
  const pts: Array<[number, number]> = isButternut
    ? [
        [0.003, 0],
        [R * 0.72, L * 0.08],
        [R * 1.04, L * 0.26],
        [R * 0.92, L * 0.44],
        [R * 0.58, L * 0.62],
        [R * 0.54, L * 0.92],
        [0.003, L],
      ]
    : isAcorn
      ? [
          [0.003, 0],
          [R * 0.44, L * 0.16],
          [R * 0.96, L * 0.52],
          [R * 0.88, L * 0.86],
          [0.003, L],
        ]
      : [
          [0.003, L * 0.04],
          [R * 0.64, 0],
          [R * 1.04, L * 0.48],
          [R * 0.92, L * 0.84],
          [R * 0.32, L * 0.96],
          [0.003, L * 0.90],
        ];
  const g = safeLathe(pts, 28);
  if (!isButternut) {
    const ribs = Math.round(lobeCount ?? 10);
    const depth = lobeDepth ?? 0.09;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (Math.hypot(x, z) > R * 0.18) {
        const ang = Math.atan2(z, x);
        const env = Math.sin(THREE.MathUtils.clamp(y / L, 0, 1) * Math.PI);
        const mul = 1 + depth * Math.abs(Math.cos(ang * ribs * 0.5)) * (0.4 + 0.6 * env);
        pos.setX(i, x * mul);
        pos.setZ(i, z * mul);
      }
    }
    g.computeVertexNormals();
  }
  return g;
}

/**
 * Extracts merged geometries by material role from our standalone `buildProceduralVegetable`
 * so root/head/mushroom produce can be authentically planted right inside soil beds or mossy logs!
 */
function extractVegetableMeshGeos(
  built: ReturnType<typeof buildProceduralVegetable>,
): { body: THREE.BufferGeometry | null; leaves: THREE.BufferGeometry | null; stems: THREE.BufferGeometry | null } {
  let body: THREE.BufferGeometry | null = null;
  let leaves: THREE.BufferGeometry | null = null;
  let stems: THREE.BufferGeometry | null = null;

  built.root.updateMatrixWorld(true);
  built.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const cloned = obj.geometry.clone();
      if (obj.name === 'veg_primary_body_mesh' || obj.name === 'veg_body_mesh') body = cloned;
      else if (obj.name === 'veg_foliage_crown_mesh' || obj.name === 'veg_leaves_mesh') leaves = cloned;
      else if (obj.name === 'veg_stem_calyx_mesh' || obj.name === 'veg_stems_mesh') stems = cloned;
    }
  });
  built.disposables.forEach((d) => d.dispose());
  return { body, leaves, stems };
}

/**
 * Master Planted Vegetable Builder — plants ALL 47 culinary vegetables authentically
 * where they were born (tilled soil mound / cutaway root bed / bamboo trellis / staked bush /
 * sprawling squash hill / living corn stalk / mossy oak mushroom log) with continuous
 * procedural growth from Seedling Sprout (0.00) -> Vegetative -> Flowering -> Harvest Ready (1.00)!
 */
export function buildPlantedVegetable(spec: PlantedVegSpec): PlantedVegBuildOutput {
  const disposables: Array<{ dispose: () => void }> = [];
  const habitat = getVegetableHabitatProfile(spec.archetype, spec.subType);
  const curves = evaluateGrowthCurves(spec.growthStage, habitat.isUnderground, habitat.isFungi);
  const S = THREE.MathUtils.clamp(spec.sizeScale, 0.7, 1.45);
  const seed = spec.seed;
  const yieldMul = THREE.MathUtils.clamp(spec.cropYield, 0.5, 1.4);

  // Ripeness color interpolation: young unripe fruits start fresh green and ripen to full cultivar color!
  const cRipePrim = new THREE.Color(spec.primaryHex);
  const cRipeSec = new THREE.Color(spec.secondaryHex);
  const cUnripe = new THREE.Color(habitat.isUnderground || habitat.isFungi ? '#d9ccb2' : '#5f9a38');
  const cBodyPrim = cUnripe.clone().lerp(cRipePrim, curves.cropRipeness01);
  const cBodySec = cUnripe.clone().multiplyScalar(0.82).lerp(cRipeSec, curves.cropRipeness01);

  const skinTex = createVegetableSkinTextures({
    pattern: spec.skinPattern,
    primaryHex: `#${cBodyPrim.getHexString()}`,
    secondaryHex: `#${cBodySec.getHexString()}`,
    crownHex: spec.crownHex,
    seed,
    disposables,
  });

  const leafTex = createVegetableSkinTextures({
    pattern: 'leaf_veined',
    primaryHex: spec.leafHex,
    secondaryHex: spec.leafSecondaryHex ?? '#7ea852',
    seed: seed + 503,
    disposables,
  });

  const soilTex = createVegetableSkinTextures({
    pattern: habitat.kind === 'woodland_log' ? 'mossy_oak_log' : 'garden_soil',
    primaryHex: habitat.kind === 'woodland_log' ? '#463222' : spec.subType === 'watercress' ? '#434a48' : '#2f1f14',
    secondaryHex: habitat.kind === 'woodland_log' ? '#281a10' : spec.subType === 'watercress' ? '#2c3230' : '#1c120b',
    crownHex: habitat.kind === 'woodland_log' ? '#4a7a30' : '#655444',
    seed: seed + 701,
    disposables,
  });

  const bambooTex = habitat.hasStakeOrTrellis
    ? createVegetableSkinTextures({
        pattern: 'bamboo_stake',
        primaryHex: '#b89b62',
        secondaryHex: '#7d6338',
        seed: seed + 811,
        disposables,
      })
    : { albedoMap: null, normalMap: null };

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: skinTex.albedoMap ? 0xffffff : cBodyPrim,
    map: skinTex.albedoMap,
    normalMap: skinTex.normalMap,
    normalScale: new THREE.Vector2(0.68, 0.68),
    roughness: spec.roughness,
    metalness: 0.0,
    clearcoat: spec.clearcoat * (0.4 + 0.6 * curves.cropRipeness01),
    clearcoatRoughness: Math.max(0.14, spec.roughness * 0.55),
  });

  const leafMat = new THREE.MeshPhysicalMaterial({
    color: !habitat.isFungi && leafTex.albedoMap ? 0xffffff : new THREE.Color(spec.leafHex),
    map: habitat.isFungi ? null : leafTex.albedoMap,
    normalMap: habitat.isFungi ? null : leafTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: habitat.isFungi ? 0.82 : 0.48,
    metalness: 0.0,
    clearcoat: habitat.isFungi ? 0.04 : 0.16,
    side: THREE.DoubleSide,
  });

  // Living corn stalks use vibrant emerald green culm stems rather than dry tan corn silk!
  const livingStemHex =
    habitat.kind === 'corn_stalk'
      ? '#4a8c32'
      : spec.stemHex ?? '#4f7d32';
  const stemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livingStemHex),
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    color: soilTex.albedoMap ? 0xffffff : new THREE.Color(habitat.kind === 'woodland_log' ? '#463222' : '#2f1f14'),
    map: soilTex.albedoMap,
    normalMap: soilTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.92,
    metalness: 0.0,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: bambooTex.albedoMap ? 0xffffff : new THREE.Color('#b0935c'),
    map: bambooTex.albedoMap,
    normalMap: bambooTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.78,
    metalness: 0.0,
  });

  const flowerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(habitat.blossomHex),
    roughness: 0.48,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const rootletMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d8cdb4'),
    roughness: 0.84,
    metalness: 0.0,
  });

  disposables.push(bodyMat, leafMat, stemMat, soilMat, woodMat, flowerMat, rootletMat);

  const root = new THREE.Group();
  root.name = `planted_veg_${spec.subType}_root`;
  const habitatTier = new THREE.Group();
  habitatTier.name = 'veg_habitat_bed_tier';
  const plantTier = new THREE.Group();
  plantTier.name = 'veg_living_plant_tier';
  const cropTier = new THREE.Group();
  cropTier.name = 'veg_harvest_crop_tier';

  const habitatParts: THREE.BufferGeometry[] = [];
  const woodParts: THREE.BufferGeometry[] = [];
  const bodyParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const stemParts: THREE.BufferGeometry[] = [];
  const flowerParts: THREE.BufferGeometry[] = [];
  const rootletParts: THREE.BufferGeometry[] = [];

  const bedR = habitat.bedRadiusM * S;
  const isCutaway = habitat.isUnderground && spec.soilCutaway >= 0.35;
  const soilH = (habitat.isUnderground ? 0.17 : 0.095) * S;

  let surfaceY = soilH;
  if (habitat.kind === 'woodland_log') {
    const log = buildMossyOakLog(0.088 * S, 0.44 * S, seed);
    habitatParts.push(log.logGeo);
    surfaceY = log.topSurfaceY;
  } else {
    const mound = buildGardenSoilMound(bedR, soilH, seed, isCutaway);
    habitatParts.push(mound.moundGeo);
    surfaceY = mound.surfaceYAtCenter;
  }

  const centerSoil = new THREE.Vector3(0, surfaceY, 0);
  const isMonocot =
    spec.archetype === 'corn' ||
    spec.archetype === 'bulb' ||
    spec.subType === 'asparagus' ||
    spec.subType === 'ginger';

  // Sprout anchor starts at soil center, then locks directly to the young vegetable's physical crown!
  let sproutAnchor = centerSoil.clone();

  // ============================================================================
  // HABITAT A: UNDERGROUND ROOTS, TUBERS & ALLIUM BULBS (Planted inside Soil Mound!)
  // ============================================================================
  if (
    habitat.kind === 'underground_root' ||
    habitat.kind === 'underground_tuber' ||
    habitat.kind === 'underground_bulb' ||
    habitat.kind === 'sheathed_allium'
  ) {
    // Nestle underground produce cleanly right across the cutaway plane (+Z) so roots/tubers pop dramatically!
    const zReveal = isCutaway ? Math.max(0.022, spec.radiusM * 0.85) * S : 0;

    if (habitat.kind === 'underground_root') {
      // Carrot, Parsnip, Daikon, Beetroot, Radish, Turnip, Rutabaga growing DOWN into soil!
      const produce = extractVegetableMeshGeos(
        buildProceduralVegetable({
          ...spec,
          sizeScale: S * Math.max(0.22, curves.cropScale),
          foliageAmount: 0, // We grow custom stage-driven living tops above soil!
        }),
      );
      let crownPoint = new THREE.Vector3(0, surfaceY + 0.006 * S, zReveal);
      if (produce.body) {
        const isGlobeRoot =
          spec.subType === 'beetroot' ||
          spec.subType === 'radish' ||
          spec.subType === 'turnip' ||
          spec.subType === 'rutabaga';
        // Counter-tilt single planted conical taproots (carrot/parsnip/daikon) so they grow cleanly vertical in soil
        if (!isGlobeRoot && spec.detailVar <= 0.72) {
          produce.body.rotateZ(-0.12);
        }
        produce.body.computeBoundingBox();
        const bb = produce.body.boundingBox!;
        const bodyH = Math.max(0.01, bb.max.y - bb.min.y);
        const centerX = (bb.min.x + bb.max.x) * 0.5;
        // Root shoulder emerges naturally out of the soil crust as it matures!
        const shoulderPeek = bodyH * (0.10 + 0.14 * curves.cropScale);
        const targetTopY = surfaceY + shoulderPeek;
        const shiftY = Math.max(0.014 - bb.min.y, targetTopY - bb.max.y);
        produce.body.translate(-centerX, shiftY, zReveal);

        // Lock foliage & young seedling sprout directly into the exact top shoulder of the root!
        const topCrown = getTopCrownPoint(produce.body);
        crownPoint = new THREE.Vector3(topCrown.x, topCrown.y - 0.005 * S, topCrown.z);
        sproutAnchor = crownPoint.clone();
        bodyParts.push(produce.body);

        // Underground delicate feeder rootlets radiating from taproot tip
        buildUndergroundRootlets(
          new THREE.Vector3(topCrown.x, Math.max(0.016, bb.min.y + shiftY + bodyH * 0.18), topCrown.z + (isCutaway ? 0.008 : 0)),
          0.038 * S * curves.rootNetworkScale,
          0.085 * S * curves.rootNetworkScale,
          seed,
          rootletParts,
        );
      }
      if (produce.stems) produce.stems.dispose();
      if (produce.leaves) produce.leaves.dispose();

      // Living foliage rosette rising straight out of the root crown above soil!
      if (curves.foliageScale > 0.05) {
        const isFeathery = spec.subType === 'carrot' || spec.subType === 'parsnip';
        const frondCount = Math.max(3, Math.round((isFeathery ? 10 : 7) * spec.foliageAmount * (0.35 + 0.65 * curves.foliageScale)));
        const leafLen = (isFeathery ? 0.12 : 0.145) * S * (0.28 + 0.72 * curves.foliageScale);
        const leafWid = (isFeathery ? 0.024 : 0.062) * S * (0.32 + 0.68 * curves.foliageScale);
        const leafProto = buildSculptedLeafGeo(leafLen, leafWid, leafLen * 0.28, leafLen * 0.05, false, 3, 5);
        const crownBase = crownPoint.clone();

        for (let f = 0; f < frondCount; f++) {
          const fa = (f / frondCount) * Math.PI * 2 + hash01(`ur_f_${f}`, seed) * 0.35;
          const tilt = 0.35 + hash01(`ur_t_${f}`, seed) * 0.58;
          const dir = new THREE.Vector3(Math.cos(fa) * Math.sin(tilt), Math.cos(tilt), Math.sin(fa) * Math.sin(tilt)).normalize();
          const stemLen = 0.065 * S * (0.3 + 0.7 * curves.stemScale);
          const tip = crownBase.clone().addScaledVector(dir, stemLen);
          const sc = new THREE.CatmullRomCurve3([
            crownBase.clone().add(new THREE.Vector3(0, -0.008, 0)),
            crownBase.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, 0.012 * S, 0)),
            tip,
          ]);
          stemParts.push(buildBishopTubeGeometry(sc, 6, 5, (u) => THREE.MathUtils.lerp(0.004 * S, 0.0016 * S, u)));
          leafParts.push(placeLeaf(leafProto, crownBase.clone().lerp(tip, 0.86), dir, 0, 1, 1, 1));
          if (isFeathery) {
            for (const side of [-1, 1]) {
              const pDir = dir
                .clone()
                .add(new THREE.Vector3(-Math.sin(fa) * side * 0.62, 0.08, Math.cos(fa) * side * 0.62))
                .normalize();
              leafParts.push(placeLeaf(leafProto, crownBase.clone().lerp(tip, 0.56), pDir, side * 0.3, 0.62, 0.62, 0.62));
            }
          }
        }
        leafProto.dispose();
      }
    } else if (habitat.kind === 'underground_tuber') {
      // Potato, Sweet Potato, Ginger, Taro: tubers/rhizomes swelling underground + lush bush/vines/reeds above!
      const produce = extractVegetableMeshGeos(
        buildProceduralVegetable({
          ...spec,
          sizeScale: S * Math.max(0.22, curves.cropScale),
          foliageAmount: 0,
        }),
      );
      let tuberTop = new THREE.Vector3(0, surfaceY * 0.56, zReveal);
      if (produce.body) {
        produce.body.computeBoundingBox();
        const bb = produce.body.boundingBox!;
        const targetMidY = surfaceY * 0.44;
        const currMidY = (bb.min.y + bb.max.y) * 0.5;
        const shiftY = Math.max(0.015 - bb.min.y, targetMidY - currMidY);
        produce.body.translate(0, shiftY, zReveal);
        tuberTop = getTopCrownPoint(produce.body);
        bodyParts.push(produce.body);
      }
      if (produce.stems) produce.stems.dispose();
      if (produce.leaves) produce.leaves.dispose();

      // Continuous living subterranean hypocotyl stem physically joining the buried tuber up to the surface sprout!
      const surfaceCrown = new THREE.Vector3(tuberTop.x * 0.35, surfaceY + 0.004 * S, zReveal);
      const hypoCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tuberTop.x, tuberTop.y - 0.008 * S, tuberTop.z),
        new THREE.Vector3(tuberTop.x * 0.65, (tuberTop.y + surfaceY) * 0.5, zReveal),
        surfaceCrown,
      ]);
      stemParts.push(
        buildBishopTubeGeometry(hypoCurve, 7, 6, (u) =>
          Math.max(0.0024, THREE.MathUtils.lerp(0.0055, 0.0042, u) * S * (0.55 + 0.45 * curves.stemScale)),
        ),
      );
      sproutAnchor = surfaceCrown.clone();

      // Underground stolons connecting buried tubers to main plant crown!
      buildUndergroundRootlets(
        new THREE.Vector3(tuberTop.x, Math.max(0.02, tuberTop.y - 0.005 * S), zReveal),
        surfaceY * 0.52,
        0.11 * S * curves.rootNetworkScale,
        seed + 9,
        rootletParts,
      );

      // Above-ground living plant canopy (Potato Haulm bush / Sweet Potato trailing vines / Ginger reeds / Taro elephant ears!)
      if (curves.foliageScale > 0.05) {
        const plantH = habitat.maturePlantHeightM * S * (0.2 + 0.8 * curves.stemScale);
        const isTaro = spec.subType === 'taro';
        const isSweetPotato = spec.subType === 'sweet_potato';
        const isGinger = spec.subType === 'ginger';
        const stalkCount = isTaro ? 5 : isGinger ? 5 : 4;
        const leafProto = buildSculptedLeafGeo(
          (isTaro ? 0.16 : isGinger ? 0.15 : 0.088) * S * (0.35 + 0.65 * curves.foliageScale),
          (isTaro ? 0.125 : isGinger ? 0.026 : 0.054) * S * (0.35 + 0.65 * curves.foliageScale),
          0.024 * S,
          0.008 * S,
          false,
          3,
          5,
        );

        for (let b = 0; b < stalkCount; b++) {
          const ba = (b / stalkCount) * Math.PI * 2 + 0.3;
          const spread = (isSweetPotato ? 0.24 : 0.12) * S * curves.stemScale;
          const tipY = isSweetPotato ? surfaceY + 0.06 * S : surfaceY + plantH * (0.72 + hash01(`tb_h_${b}`, seed) * 0.28);
          const tip = new THREE.Vector3(Math.cos(ba) * spread, tipY, Math.sin(ba) * spread + zReveal * 0.5);
          const mid = new THREE.Vector3(
            Math.cos(ba) * spread * 0.45,
            surfaceY + (tipY - surfaceY) * 0.55 + (isSweetPotato ? 0.04 * S : 0),
            Math.sin(ba) * spread * 0.45 + zReveal * 0.75,
          );
          const sc = new THREE.CatmullRomCurve3([surfaceCrown.clone().add(new THREE.Vector3(0, -0.012 * S, 0)), mid, tip]);
          stemParts.push(
            buildBishopTubeGeometry(sc, 8, 6, (u) => Math.max(0.002, THREE.MathUtils.lerp(0.0075, 0.0032, u) * S)),
          );
          const leavesOnBranch = isTaro ? 1 : 4;
          for (let l = 0; l < leavesOnBranch; l++) {
            const u = leavesOnBranch === 1 ? 0.96 : 0.35 + (l / (leavesOnBranch - 1)) * 0.62;
            const pt = sc.getPoint(u);
            const la = ba + (l % 2 === 0 ? 1 : -1) * 0.85;
            const dir = new THREE.Vector3(Math.cos(la) * 0.72, isTaro ? 0.52 : 0.58, Math.sin(la) * 0.72).normalize();
            leafParts.push(placeLeaf(leafProto, pt, dir, 0, 1, 1, 1));
          }
          // Potato / Sweet Potato blossoms during flowering window!
          if (habitat.hasBlossoms && curves.flowerScale > 0.08 && b < 3) {
            flowerParts.push(buildFlowerBlossom(tip.clone().add(new THREE.Vector3(0, 0.015 * S, 0)), UP, 0.022 * S * curves.flowerScale));
          }
        }
        leafProto.dispose();
      }
    } else {
      // Underground & Sheathed Alliums (Onion, Garlic, Shallot, Leek, Scallion, Fennel)
      const produce = extractVegetableMeshGeos(
        buildProceduralVegetable({
          ...spec,
          sizeScale: S * Math.max(0.24, curves.cropScale),
          foliageAmount: Math.max(0.25, spec.foliageAmount * curves.foliageScale),
        }),
      );
      const isSheathed = habitat.kind === 'sheathed_allium';
      const sinkRatio = isSheathed ? 0.28 : 0.46;
      let shiftY = surfaceY;
      let bulbNeck = new THREE.Vector3(0, surfaceY + 0.006 * S, zReveal);
      if (produce.body) {
        produce.body.computeBoundingBox();
        const bb = produce.body.boundingBox!;
        const bodyH = Math.max(0.01, bb.max.y - bb.min.y);
        shiftY = Math.max(0.014 - bb.min.y, surfaceY - bodyH * sinkRatio - bb.min.y);
        produce.body.translate(0, shiftY, zReveal);
        const topCrown = getTopCrownPoint(produce.body);
        bulbNeck = new THREE.Vector3(topCrown.x, topCrown.y - 0.008 * S, topCrown.z);
        sproutAnchor = bulbNeck.clone();
        bodyParts.push(produce.body);
        buildUndergroundRootlets(
          new THREE.Vector3(topCrown.x, Math.max(0.012, bb.min.y + shiftY + 0.005), topCrown.z),
          0.04 * S * curves.rootNetworkScale,
          0.07 * S * curves.rootNetworkScale,
          seed + 13,
          rootletParts,
        );
      }
      if (produce.leaves && curves.foliageScale > 0.08) {
        produce.leaves.translate(0, shiftY, zReveal);
        leafParts.push(produce.leaves);
      } else if (produce.leaves) {
        produce.leaves.dispose();
      }
      if (produce.stems) {
        produce.stems.translate(0, shiftY, zReveal);
        stemParts.push(produce.stems);
      }
      // Tall green tubular allium leaves rising straight out of the physical onion/garlic/shallot bulb neck!
      if (!isSheathed && spec.subType !== 'fennel' && curves.foliageScale > 0.08) {
        const shootCount = Math.round(5 + 4 * curves.foliageScale);
        const shootH = 0.26 * S * (0.25 + 0.75 * curves.foliageScale);
        for (let i = 0; i < shootCount; i++) {
          const a = (i / shootCount) * Math.PI * 2 + hash01(`al_${i}`, seed) * 0.4;
          const lean = (0.045 + hash01(`all_${i}`, seed) * 0.065) * S;
          const sc = new THREE.CatmullRomCurve3([
            bulbNeck.clone(),
            new THREE.Vector3(bulbNeck.x + Math.cos(a) * lean * 0.45, bulbNeck.y + shootH * 0.58, bulbNeck.z + Math.sin(a) * lean * 0.45),
            new THREE.Vector3(bulbNeck.x + Math.cos(a) * lean, bulbNeck.y + shootH, bulbNeck.z + Math.sin(a) * lean),
          ]);
          leafParts.push(
            buildBishopTubeGeometry(sc, 8, 6, (u) => Math.max(0.0018, THREE.MathUtils.lerp(0.0068, 0.0018, u) * S)),
          );
        }
      }
    }
  }

  // ============================================================================
  // HABITAT B: CRUCIFEROUS ROSETTES, BRUSSELS STALK & LEAFY BEDS
  // ============================================================================
  else if (
    habitat.kind === 'rosette_brassica' ||
    habitat.kind === 'brussels_stalk' ||
    habitat.kind === 'leafy_bed' ||
    habitat.kind === 'spear_bed' ||
    habitat.kind === 'stalk_clump' ||
    habitat.kind === 'thistle_plant'
  ) {
    // Broad outer garden wrapper leaves radiating right out of the soil mound!
    if (curves.foliageScale > 0.08) {
      const wrapCount = habitat.kind === 'spear_bed' ? 4 : habitat.kind === 'thistle_plant' ? 9 : 7;
      const wrapLen = (habitat.kind === 'rosette_brassica' || habitat.kind === 'thistle_plant' ? 0.19 : 0.14) * S * (0.3 + 0.7 * curves.foliageScale);
      const wrapWid = (habitat.kind === 'spear_bed' ? 0.022 : 0.105) * S * (0.3 + 0.7 * curves.foliageScale);
      const wrapProto = buildSculptedLeafGeo(wrapLen, wrapWid, wrapLen * 0.28, wrapLen * 0.05, false, 3, 5);
      const wrapRadius = (0.004 + 0.021 * Math.max(curves.cropScale, curves.foliageScale)) * S;
      for (let w = 0; w < wrapCount; w++) {
        const wa = (w / wrapCount) * Math.PI * 2 + hash01(`wr_${w}`, seed) * 0.25;
        const dir = new THREE.Vector3(Math.cos(wa) * 0.86, 0.44, Math.sin(wa) * 0.86).normalize();
        const orig = new THREE.Vector3(Math.cos(wa) * wrapRadius, surfaceY - 0.008 * S, Math.sin(wa) * wrapRadius);
        leafParts.push(placeLeaf(wrapProto, orig, dir, 0, 1, 1, 1));
      }
      wrapProto.dispose();
    }

    // Planted central crop (Broccoli/Romanesco/Cauliflower/Cabbage/Lettuce/Kale/Asparagus/Artichoke/etc.)
    const stageFactor =
      habitat.kind === 'leafy_bed' || habitat.kind === 'spear_bed' || habitat.kind === 'stalk_clump'
        ? Math.max(0.18, curves.foliageScale)
        : Math.max(0.20, curves.cropScale);

    if (spec.growthStage > 0.12) {
      const produce = extractVegetableMeshGeos(
        buildProceduralVegetable({
          ...spec,
          sizeScale: S * stageFactor,
          foliageAmount: Math.max(0.35, spec.foliageAmount * curves.foliageScale),
        }),
      );
      const yBase = surfaceY - 0.012 * S;
      if (produce.body) {
        produce.body.translate(0, yBase, 0);
        bodyParts.push(produce.body);
      }
      if (produce.leaves) {
        produce.leaves.translate(0, yBase, 0);
        leafParts.push(produce.leaves);
      }
      if (produce.stems) {
        produce.stems.translate(0, yBase, 0);
        stemParts.push(produce.stems);
      }
    }
  }

  // ============================================================================
  // HABITAT C: STAKED FRUITING BUSHES (Tomato, Bell/Chili/Habanero/Jalapeno/Poblano, Eggplant, Tomatillo, Okra)
  // ============================================================================
  else if (habitat.kind === 'staked_bush') {
    const stakeH = habitat.maturePlantHeightM * S * 0.96;
    // Rustic natural bamboo garden stake planted straight beside the stem + raffia ties!
    const stakeX = -0.042 * S;
    const stakeGeo = new THREE.CylinderGeometry(0.010 * S, 0.012 * S, stakeH, 10);
    stakeGeo.translate(stakeX, surfaceY + stakeH * 0.5 - 0.03 * S, -0.025 * S);
    woodParts.push(stakeGeo);

    const plantH = habitat.maturePlantHeightM * S * (0.14 + 0.86 * curves.stemScale);
    // Main branching woody-green stem growing alongside the bamboo stake
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, surfaceY - 0.015 * S, 0),
      new THREE.Vector3(0.008 * S, surfaceY + plantH * 0.38, 0.012 * S),
      new THREE.Vector3(-0.006 * S, surfaceY + plantH * 0.72, -0.004 * S),
      new THREE.Vector3(0.010 * S, surfaceY + plantH, 0.008 * S),
    ]);
    stemParts.push(
      buildBishopTubeGeometry(mainCurve, 14, 8, (u) => Math.max(0.0022, THREE.MathUtils.lerp(0.011, 0.0038, u) * S * (0.4 + 0.6 * curves.stemScale))),
    );

    // Raffia twine tying stem to stake once tall enough
    if (curves.stemScale > 0.35) {
      for (const tieU of [0.42, 0.72]) {
        const pt = mainCurve.getPoint(tieU);
        const tie = new THREE.TorusGeometry(0.028 * S, 0.0028 * S, 6, 16);
        tie.rotateX(Math.PI / 2);
        tie.translate((pt.x + stakeX) * 0.5, pt.y, (pt.z - 0.025 * S) * 0.5);
        woodParts.push(tie);
      }
    }

    // Lateral branches bearing foliage, blossoms, AND hanging ripening vegetables!
    if (curves.foliageScale > 0.06) {
      const branchCount = Math.round(5 + 3 * spec.foliageAmount);
      const leafProto = buildSculptedLeafGeo(
        0.095 * S * (0.35 + 0.65 * curves.foliageScale),
        0.052 * S * (0.35 + 0.65 * curves.foliageScale),
        0.022 * S,
        0.007 * S,
        false,
        3,
        4,
      );
      const fruitProto =
        curves.cropScale > 0.08
          ? buildHangingFruitGeo(
              spec.archetype,
              spec.subType,
              spec.radiusM * S * 0.78 * (0.28 + 0.72 * curves.cropScale),
              spec.lengthM * S * 0.78 * (0.28 + 0.72 * curves.cropScale),
              spec.lobeCount,
              spec.lobeDepth,
            )
          : null;

      const maxFruits = Math.max(2, Math.round(5 * yieldMul));
      let fruitsPlaced = 0;

      for (let b = 0; b < branchCount; b++) {
        const u = 0.24 + (b / branchCount) * 0.68;
        const start = mainCurve.getPoint(u);
        const ba = b * 2.39996 + hash01(`sb_${b}`, seed) * 0.4;
        const bLen = (0.14 + hash01(`sbl_${b}`, seed) * 0.09) * S * curves.stemScale;
        const tip = start
          .clone()
          .add(new THREE.Vector3(Math.cos(ba) * bLen, bLen * 0.34, Math.sin(ba) * bLen));
        const bc = new THREE.CatmullRomCurve3([start, start.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, 0.015 * S, 0)), tip]);
        stemParts.push(buildBishopTubeGeometry(bc, 6, 6, (bu) => Math.max(0.002, THREE.MathUtils.lerp(0.0052, 0.0022, bu) * S)));

        // Lush compound/paired leaves along branch
        for (let l = 0; l < 5; l++) {
          const lp = bc.getPoint(0.22 + l * 0.19);
          const la = ba + (l % 2 === 0 ? 1 : -1) * (0.65 + (l % 3) * 0.18);
          const dir = new THREE.Vector3(Math.cos(la) * 0.82, 0.44 + (l === 4 ? 0.14 : 0), Math.sin(la) * 0.82).normalize();
          leafParts.push(placeLeaf(leafProto, lp, dir, (l % 2 ? 1 : -1) * 0.16, 1, 1, 1));
        }

        // Blossoms during Flowering stage (with lingering late blooms on upper branches!)
        const activeBloom = Math.max(curves.flowerScale, b >= branchCount - 2 && curves.cropScale > 0.45 ? 0.55 : 0);
        if (activeBloom > 0.08 && b % 2 === 0) {
          flowerParts.push(
            buildFlowerBlossom(
              bc.getPoint(0.82).add(new THREE.Vector3(0, 0.006 * S, 0)),
              new THREE.Vector3(Math.cos(ba), 0.2, Math.sin(ba)),
              0.024 * S * activeBloom,
            ),
          );
        }

        // Hanging ripening vegetable right on the living branch with physical pedicel stem!
        if (fruitProto && fruitsPlaced < maxFruits && b >= 1) {
          const fAttach = bc.getPoint(0.58);
          const fg = fruitProto.clone();
          fg.rotateY(ba);
          fg.rotateZ((hash01(`frot_${b}`, seed) - 0.5) * 0.25);
          const dropY = spec.subType === 'okra' ? 0.002 * S : -0.003 * S;
          fg.translate(fAttach.x, fAttach.y + dropY, fAttach.z);
          bodyParts.push(fg);
          // Connecting green pedicel & calyx cap firmly fusing fruit to branch
          const ped = new THREE.CatmullRomCurve3([
            fAttach.clone().add(new THREE.Vector3(0, 0.004 * S, 0)),
            fAttach.clone().add(new THREE.Vector3(0, dropY - 0.003 * S, 0)),
          ]);
          stemParts.push(buildBishopTubeGeometry(ped, 3, 5, () => 0.0032 * S));
          const calyx = new THREE.ConeGeometry(Math.max(0.005 * S, spec.radiusM * 0.32 * S * curves.cropScale), 0.016 * S, 5);
          calyx.translate(fAttach.x, fAttach.y + dropY, fAttach.z);
          stemParts.push(calyx);
          fruitsPlaced++;
        }
      }
      leafProto.dispose();
      fruitProto?.dispose();
    }
  }

  // ============================================================================
  // HABITAT D: SPRAWLING SQUASH HILLS & SUMMER SQUASH BUSHES (Pumpkin, Butternut, Acorn, Zucchini, Yellow Squash)
  // ============================================================================
  else if (habitat.kind === 'sprawling_vine' || habitat.kind === 'bush_squash') {
    const isSprawling = habitat.kind === 'sprawling_vine';
    const vineCount = isSprawling ? 3 : 4;
    const leafProto = buildSculptedLeafGeo(
      0.165 * S * (0.32 + 0.68 * curves.foliageScale),
      0.145 * S * (0.32 + 0.68 * curves.foliageScale),
      0.032 * S,
      0.012 * S,
      false,
      3,
      5,
    );

    if (curves.foliageScale > 0.06) {
      for (let v = 0; v < vineCount; v++) {
        const va = (v / vineCount) * Math.PI * 2 + 0.45;
        const reach = (isSprawling ? 0.34 : 0.22) * S * curves.stemScale;
        const vc = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, surfaceY - 0.008 * S, 0),
          new THREE.Vector3(Math.cos(va) * reach * 0.48, surfaceY + (isSprawling ? 0.025 : 0.06) * S, Math.sin(va) * reach * 0.48),
          new THREE.Vector3(Math.cos(va + 0.32) * reach, surfaceY * (isSprawling ? 0.72 : 1.05), Math.sin(va + 0.32) * reach),
        ]);
        stemParts.push(buildBishopTubeGeometry(vc, 10, 7, (u) => Math.max(0.003, THREE.MathUtils.lerp(0.0095, 0.0042, u) * S)));

        // Giant broad palmate squash leaves on tall upright petioles
        for (let l = 0; l < 3; l++) {
          const basePt = vc.getPoint(0.28 + l * 0.32);
          const petH = (0.095 + hash01(`sql_${v}_${l}`, seed) * 0.055) * S * curves.foliageScale;
          const la = va + (l - 1) * 0.65;
          const petTip = basePt.clone().add(new THREE.Vector3(Math.cos(la) * 0.045 * S, petH, Math.sin(la) * 0.045 * S));
          stemParts.push(
            buildBishopTubeGeometry(new THREE.CatmullRomCurve3([basePt, petTip]), 4, 5, () => 0.0045 * S),
          );
          leafParts.push(
            placeLeaf(leafProto, petTip, new THREE.Vector3(Math.cos(la) * 0.62, 0.78, Math.sin(la) * 0.62), 0, 1, 1, 1),
          );
        }

        // Golden-orange trumpet squash blossoms!
        if (curves.flowerScale > 0.08) {
          const fp = vc.getPoint(0.62).add(new THREE.Vector3(0, 0.045 * S, 0));
          flowerParts.push(buildFlowerBlossom(fp, UP, 0.036 * S * curves.flowerScale));
        }
      }
    }
    leafProto.dispose();

    // Plump mature pumpkins / winter squashes / summer squashes resting on the earth attached to the living vine!
    if (curves.cropScale > 0.08) {
      const gourdCount = isSprawling ? Math.max(1, Math.min(2, Math.round(1.4 * yieldMul))) : Math.max(2, Math.round(3 * yieldMul));
      for (let gIdx = 0; gIdx < gourdCount; gIdx++) {
        const ga = gIdx * 2.1 + 0.9;
        const gDist = (isSprawling ? 0.14 : 0.13) * S;
        const gScale = (gIdx === 0 ? 1.0 : 0.76) * (0.28 + 0.72 * curves.cropScale);
        const fg = buildHangingFruitGeo(
          spec.archetype,
          spec.subType,
          spec.radiusM * S * 0.82 * gScale,
          spec.lengthM * S * 0.82 * gScale,
          spec.lobeCount,
          spec.lobeDepth,
        );
        if (!isSprawling) {
          // Zucchini / Yellow Squash radiating horizontally along the garden hill from the crown!
          fg.rotateZ(Math.PI * 0.48);
          fg.rotateY(-ga);
          fg.translate(Math.cos(ga) * 0.04 * S, surfaceY + 0.018 * S, Math.sin(ga) * 0.04 * S);
        } else {
          // Pumpkin / Butternut / Acorn sitting snugly on the garden soil mound + gnarled woody stem peduncle!
          fg.rotateY(ga);
          const gx = Math.cos(ga) * gDist;
          const gz = Math.sin(ga) * gDist;
          const gy = surfaceY * 0.82;
          fg.translate(gx, gy, gz);
          const gourdCrown = getTopCrownPoint(fg);
          const pedCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(gourdCrown.x, gourdCrown.y - 0.010 * S, gourdCrown.z),
            new THREE.Vector3(gourdCrown.x * 0.85, gourdCrown.y + 0.022 * S * Math.max(0.5, gScale), gourdCrown.z * 0.85),
            new THREE.Vector3(gourdCrown.x * 0.52, Math.max(surfaceY, gourdCrown.y * 0.82), gourdCrown.z * 0.52),
          ]);
          stemParts.push(
            buildBishopTubeGeometry(pedCurve, 7, 8, (u, theta) =>
              Math.max(0.0032 * S, THREE.MathUtils.lerp(0.022 * S * gScale, 0.009 * S * gScale, u)) * (1 + 0.16 * Math.cos(theta * 5)),
            ),
          );
        }
        bodyParts.push(fg);
      }
    }
  }

  // ============================================================================
  // HABITAT E: BAMBOO TRELLIS CLIMBING VINES & LEGUME BUSHES (Cucumber, Green Beans, Peas, Edamame)
  // ============================================================================
  else if (habitat.kind === 'trellis_vine' || habitat.kind === 'legume_trellis' || habitat.kind === 'legume_bush') {
    const hasTrellis = habitat.hasStakeOrTrellis;
    const trellisH = habitat.maturePlantHeightM * S;

    if (hasTrellis) {
      // Rustic 3-pole Bamboo Teepee Trellis lashed at the apex!
      const apex = new THREE.Vector3(0, surfaceY + trellisH, 0);
      for (let p = 0; p < 3; p++) {
        const pa = (p / 3) * Math.PI * 2 + 0.4;
        const base = new THREE.Vector3(Math.cos(pa) * bedR * 0.68, surfaceY * 0.35, Math.sin(pa) * bedR * 0.68);
        const pc = new THREE.CatmullRomCurve3([base, base.clone().lerp(apex, 0.5), apex.clone().add(new THREE.Vector3(Math.cos(pa) * -0.02 * S, 0.04 * S, Math.sin(pa) * -0.02 * S))]);
        woodParts.push(buildBishopTubeGeometry(pc, 8, 8, (u) => THREE.MathUtils.lerp(0.011 * S, 0.0075 * S, u)));
      }
      // Horizontal cross-rung + top lashing ring
      const lash = new THREE.TorusGeometry(0.022 * S, 0.004 * S, 6, 16);
      lash.rotateX(Math.PI / 2);
      lash.translate(0, surfaceY + trellisH - 0.01 * S, 0);
      woodParts.push(lash);
    }

    // Climbing helical vines (or bushy soybean stems for Edamame)
    const vineH = trellisH * (0.16 + 0.80 * curves.stemScale);
    const leafProto = buildSculptedLeafGeo(
      (spec.subType === 'cucumber' ? 0.11 : 0.072) * S * (0.35 + 0.65 * curves.foliageScale),
      (spec.subType === 'cucumber' ? 0.095 : 0.042) * S * (0.35 + 0.65 * curves.foliageScale),
      0.018 * S,
      0.005 * S,
      false,
      2,
      4,
    );
    const fruitProto =
      curves.cropScale > 0.08
        ? buildHangingFruitGeo(
            spec.archetype,
            spec.subType,
            spec.radiusM * S * 0.85 * (0.3 + 0.7 * curves.cropScale),
            spec.lengthM * S * 0.78 * (0.3 + 0.7 * curves.cropScale),
          )
        : null;

    const vineCount = hasTrellis ? 3 : 4;
    for (let v = 0; v < vineCount; v++) {
      const va = (v / vineCount) * Math.PI * 2 + 0.4;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const rad = hasTrellis ? THREE.MathUtils.lerp(bedR * 0.56, 0.045 * S, t) : THREE.MathUtils.lerp(0.02 * S, 0.14 * S, t);
        const ang = va + (hasTrellis ? t * Math.PI * 1.45 : t * 0.35);
        pts.push(new THREE.Vector3(Math.cos(ang) * rad, surfaceY - 0.01 + t * vineH, Math.sin(ang) * rad));
      }
      const vc = new THREE.CatmullRomCurve3(pts);
      stemParts.push(buildBishopTubeGeometry(vc, 14, 6, (u) => Math.max(0.002, THREE.MathUtils.lerp(0.006, 0.0026, u) * S)));

      if (curves.foliageScale > 0.08) {
        for (let l = 1; l <= 5; l++) {
          const u = l / 5.4;
          const pt = vc.getPoint(u);
          const out = new THREE.Vector3(pt.x, 0.15, pt.z).normalize();
          leafParts.push(placeLeaf(leafProto, pt, out, (l % 2 ? 1 : -1) * 0.25, 1, 1, 1));

          if (curves.flowerScale > 0.08 && l % 2 === 0) {
            flowerParts.push(buildFlowerBlossom(pt.clone().addScaledVector(out, 0.018 * S), out, 0.02 * S * curves.flowerScale));
          }
          if (fruitProto && l >= 2 && l <= 4) {
            const fg = fruitProto.clone();
            fg.rotateY(Math.atan2(out.x, out.z));
            const hangPt = new THREE.Vector3(pt.x + out.x * 0.014 * S, pt.y - 0.003 * S, pt.z + out.z * 0.014 * S);
            fg.translate(hangPt.x, hangPt.y, hangPt.z);
            bodyParts.push(fg);
            stemParts.push(
              buildBishopTubeGeometry(new THREE.CatmullRomCurve3([pt.clone(), hangPt]), 3, 4, () => 0.0024 * S),
            );
          }
        }
      }
    }
    leafProto.dispose();
    fruitProto?.dispose();
  }

  // ============================================================================
  // HABITAT F: LIVING SWEET CORN STALK (Jointed Culm + Arching Ribbon Leaves + Top Tassel + 2 Ears!)
  // ============================================================================
  else if (habitat.kind === 'corn_stalk') {
    const stalkH = habitat.maturePlantHeightM * S * (0.14 + 0.86 * curves.stemScale);
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, surfaceY - 0.015 * S, 0),
      new THREE.Vector3(0.012 * S, surfaceY + stalkH * 0.42, 0.006 * S),
      new THREE.Vector3(-0.008 * S, surfaceY + stalkH * 0.78, -0.005 * S),
      new THREE.Vector3(0.005 * S, surfaceY + stalkH, 0),
    ]);
    stemParts.push(
      buildBishopTubeGeometry(stalkCurve, 18, 10, (u) => {
        const nodeBump = 1 + 0.14 * Math.exp(-Math.pow(((u * 6) % 1) - 0.5, 2) * 80);
        return Math.max(0.003, THREE.MathUtils.lerp(0.022, 0.007, u) * S * nodeBump);
      }),
    );

    // Prop/brace roots anchoring stalk base into soil!
    for (let r = 0; r < 6; r++) {
      const ra = (r / 6) * Math.PI * 2;
      const rc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ra) * 0.016 * S, surfaceY + 0.045 * S, Math.sin(ra) * 0.016 * S),
        new THREE.Vector3(Math.cos(ra) * 0.055 * S, surfaceY - 0.006 * S, Math.sin(ra) * 0.055 * S),
      ]);
      stemParts.push(buildBishopTubeGeometry(rc, 5, 5, () => 0.004 * S));
    }

    // Long arching ribbon corn leaves alternating up the stalk!
    if (curves.foliageScale > 0.08) {
      const bladeCount = Math.round(4 + 6 * curves.foliageScale);
      const bladeProto = buildSculptedLeafGeo(
        0.34 * S * (0.35 + 0.65 * curves.foliageScale),
        0.048 * S * (0.45 + 0.55 * curves.foliageScale),
        0.11 * S,
        0.012 * S,
        false,
        3,
        6,
      );
      for (let b = 0; b < bladeCount; b++) {
        const u = 0.16 + (b / bladeCount) * 0.74;
        const pt = stalkCurve.getPoint(u);
        const ba = b * Math.PI + (b % 2) * 0.35 + hash01(`cb_${b}`, seed) * 0.4;
        const dir = new THREE.Vector3(Math.cos(ba) * 0.72, 0.68, Math.sin(ba) * 0.72).normalize();
        leafParts.push(placeLeaf(bladeProto, pt, dir, 0, 1, 1, 1));
      }
      bladeProto.dispose();
    }

    // Feathery golden top pollen tassel!
    if (curves.flowerScale > 0.06 || curves.cropScale > 0.25) {
      const topPt = stalkCurve.getPoint(1.0);
      const tScale = Math.max(curves.flowerScale, curves.cropScale * 0.85);
      for (let t = 0; t < 7; t++) {
        const ta = (t / 7) * Math.PI * 2;
        const tc = new THREE.CatmullRomCurve3([
          topPt,
          topPt.clone().add(new THREE.Vector3(Math.cos(ta) * 0.032 * S * tScale, 0.085 * S * tScale, Math.sin(ta) * 0.032 * S * tScale)),
          topPt.clone().add(new THREE.Vector3(Math.cos(ta) * 0.065 * S * tScale, 0.055 * S * tScale, Math.sin(ta) * 0.065 * S * tScale)),
        ]);
        flowerParts.push(buildBishopTubeGeometry(tc, 6, 4, (u) => Math.max(0.0014, THREE.MathUtils.lerp(0.004, 0.0015, u) * S)));
      }
    }

    // 2 Living Ears of Sweet Corn nestled in the mid-stalk leaf axils!
    if (curves.cropScale > 0.12) {
      const earScale = S * 0.78 * (0.28 + 0.72 * curves.cropScale);
      const earGeos = extractVegetableMeshGeos(
        buildProceduralVegetable({
          ...spec,
          sizeScale: earScale,
        }),
      );
      const earPositions: Array<{ u: number; side: number }> = [
        { u: 0.46, side: 1 },
        { u: 0.60, side: -1 },
      ];
      for (const ep of earPositions) {
        const attach = stalkCurve.getPoint(ep.u);
        const earBase = new THREE.Vector3(attach.x + ep.side * 0.020 * S, attach.y, attach.z + 0.010 * S);
        stemParts.push(
          buildBishopTubeGeometry(new THREE.CatmullRomCurve3([attach.clone(), earBase]), 4, 5, () => 0.0065 * S),
        );
        const m = new THREE.Matrix4()
          .makeTranslation(earBase.x, earBase.y, earBase.z)
          .multiply(new THREE.Matrix4().makeRotationZ(-ep.side * 0.42));
        if (earGeos.body) {
          const b = earGeos.body.clone();
          b.applyMatrix4(m);
          bodyParts.push(b);
        }
        if (earGeos.leaves) {
          const l = earGeos.leaves.clone();
          l.applyMatrix4(m);
          leafParts.push(l);
        }
        if (earGeos.stems) {
          const st = earGeos.stems.clone();
          st.applyMatrix4(m);
          // Route golden corn silk threads to golden flowerMat while keeping living stalk emerald green!
          flowerParts.push(st);
        }
      }
      earGeos.body?.dispose();
      earGeos.leaves?.dispose();
      earGeos.stems?.dispose();
    }
  }

  // ============================================================================
  // HABITAT G: WOODLAND FUNGI (Mossy Oak Log for Shiitake/Oyster OR Woodland Humus for Button/Portobello!)
  // ============================================================================
  else {
    // Delicate white mycelial web patches colonizing the log/compost substrate!
    const mycCount = Math.round(5 + 6 * curves.rootNetworkScale);
    for (let m = 0; m < mycCount; m++) {
      const mx = (hash01(`mx_${m}`, seed) - 0.5) * (habitat.kind === 'woodland_log' ? 0.32 : 0.28) * S;
      const mz = (hash01(`mz_${m}`, seed) - 0.5) * (habitat.kind === 'woodland_log' ? 0.09 : 0.24) * S;
      const patch = new THREE.SphereGeometry(0.016 * S * curves.rootNetworkScale, 8, 6);
      patch.scale(1.8, 0.24, 1.4);
      patch.translate(mx, surfaceY * (habitat.kind === 'woodland_log' ? 0.96 : 0.92), mz);
      rootletParts.push(patch);
    }

    // Mushroom fruiting flush scaling smoothly from tiny primordia pins -> buttons -> wide mature caps!
    const mushScale = S * (0.24 + 0.76 * curves.cropScale);
    const mush = extractVegetableMeshGeos(
      buildProceduralVegetable({
        ...spec,
        sizeScale: mushScale,
        lengthM: spec.lengthM * (0.45 + 0.55 * curves.stemScale),
        radiusM: spec.radiusM * (0.38 + 0.62 * curves.cropScale),
      }),
    );
    const yBase = surfaceY - (habitat.kind === 'woodland_log' ? 0.018 : 0.01) * S;
    if (mush.body) {
      mush.body.translate(0, yBase, 0);
      bodyParts.push(mush.body);
    }
    if (mush.stems) {
      mush.stems.translate(0, yBase, 0);
      stemParts.push(mush.stems);
    }
    if (mush.leaves) {
      mush.leaves.translate(0, yBase, 0);
      leafParts.push(mush.leaves);
    }
  }

  // TENDER SEEDLING SPROUT (placed AFTER habitat body placement so it ALWAYS fuses straight into the young vegetable's crown!)
  if (!habitat.isFungi && curves.cotyledonScale > 0.05) {
    buildSeedlingSprout(sproutAnchor, curves.cotyledonScale * S, isMonocot, leafParts, stemParts);
  }

  // Merge each material group cleanly (4-6 draw calls total!)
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

  addMerged(habitatParts, soilMat, habitatTier, 'veg_habitat_soil_mesh');
  addMerged(woodParts, woodMat, habitatTier, 'veg_habitat_wood_mesh');
  addMerged(rootletParts, rootletMat, habitatTier, 'veg_rootlets_mycelium_mesh');
  addMerged(stemParts, stemMat, plantTier, 'veg_plant_stems_mesh');
  addMerged(leafParts, leafMat, plantTier, 'veg_plant_foliage_mesh');
  addMerged(flowerParts, flowerMat, plantTier, 'veg_plant_blossoms_mesh');
  addMerged(bodyParts, bodyMat, cropTier, 'veg_harvest_crop_mesh');

  root.add(habitatTier, plantTier, cropTier);

  return {
    root,
    habitatTier,
    plantTier,
    cropTier,
    habitat,
    curves,
    disposables,
  };
}
