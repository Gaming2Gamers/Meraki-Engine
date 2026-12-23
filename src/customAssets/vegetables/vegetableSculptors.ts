import * as THREE from 'three';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import { hash01 } from '../../utils/hash';
import { mergeStaticGeometries } from '../mergeHelper';
import { buildSculptedLeafGeo } from '../planterBotany';
import { createVegetableSkinTextures, VegSkinPattern } from './vegetableTextures';

export type VegArchetypeId =
  | 'taproot'
  | 'tuber'
  | 'bulb'
  | 'floret'
  | 'leafy'
  | 'pepper'
  | 'nightshade'
  | 'squash'
  | 'corn'
  | 'stalk'
  | 'pod'
  | 'bud_mushroom';

export interface VegSculptSpec {
  archetype: VegArchetypeId;
  subType: string;
  skinPattern: VegSkinPattern;
  primaryHex: string;
  secondaryHex: string;
  crownHex?: string;
  leafHex: string;
  leafSecondaryHex?: string;
  stemHex?: string;
  roughness: number;
  clearcoat: number;
  lengthM: number;
  radiusM: number;
  lobeCount?: number;
  lobeDepth?: number;
  bendAmount?: number;
  clusterCount?: number;
  leafCount?: number;
  seed: number;
  sizeScale: number;
  ripeness: number;
  foliageAmount: number;
  detailVar: number;
}

export interface VegBuildOutput {
  root: THREE.Group;
  bodyTier: THREE.Group;
  crownTier: THREE.Group;
  accentTier: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

/** Orients a sculpted botanical leaf cleanly with positive determinant basis. */
function placeLeaf(
  proto: THREE.BufferGeometry,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  roll: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
): THREE.BufferGeometry {
  const g = proto.clone();
  const zAxis = dir.clone().normalize();
  const up = Math.abs(zAxis.y) > 0.94 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3().crossVectors(up, zAxis).normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  if (Math.abs(roll) > 1e-4) basis.multiply(new THREE.Matrix4().makeRotationZ(roll));
  g.applyMatrix4(
    new THREE.Matrix4()
      .makeTranslation(origin.x, origin.y, origin.z)
      .multiply(basis)
      .multiply(new THREE.Matrix4().makeScale(scaleX, scaleY, scaleZ)),
  );
  return g;
}

/** Smoothly bends a vertical geometry along +X/+Z using a quadratic arc while recomputing normals. */
function applyOrganicBend(
  geo: THREE.BufferGeometry,
  bendX: number,
  bendZ: number,
  yMin: number,
  yMax: number,
): void {
  if (Math.abs(bendX) < 1e-4 && Math.abs(bendZ) < 1e-4) return;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const span = Math.max(0.001, yMax - yMin);
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) - yMin) / span, 0, 1);
    const arc = t * t;
    pos.setX(i, pos.getX(i) + bendX * arc);
    pos.setZ(i, pos.getZ(i) + bendZ * arc);
  }
  geo.computeVertexNormals();
}

/** Safe positive-determinant LatheGeometry helper (clamps pole radii >= 0.0018m to guarantee unit normals). */
function safeLathe(pts: Array<[number, number]>, segs = 28): THREE.BufferGeometry {
  const vecs = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0018, r), y));
  const geo = new THREE.LatheGeometry(vecs, segs);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a small star calyx + curved Bishop-frame stem mounted cleanly at topY. */
function buildStarCalyxAndStem(
  topY: number,
  calyxR: number,
  stemH: number,
  sepals: number,
  bend: number,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const sepalProto = buildSculptedLeafGeo(calyxR, calyxR * 0.42, calyxR * 0.22, calyxR * 0.05, false, 3, 4);
  for (let i = 0; i < sepals; i++) {
    const a = (i / sepals) * Math.PI * 2 + 0.2;
    const dir = new THREE.Vector3(Math.cos(a), -0.32, Math.sin(a)).normalize();
    parts.push(placeLeaf(sepalProto, new THREE.Vector3(0, topY + 0.002, 0), dir, 0, 1, 1, 1));
  }
  sepalProto.dispose();

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, topY - 0.004, 0),
    new THREE.Vector3(bend * 0.35, topY + stemH * 0.55, bend * 0.2),
    new THREE.Vector3(bend, topY + stemH, bend * 0.45),
  ]);
  parts.push(
    buildBishopTubeGeometry(stemCurve, 8, 7, (u) =>
      THREE.MathUtils.lerp(calyxR * 0.22, calyxR * 0.14, u),
    ),
  );
  return mergeStaticGeometries(parts);
}

/**
 * Main unified procedural vegetable builder dispatching to 12 dedicated botanical sculptors.
 * Guarantees det > 0, unit outward normals, 2-5 draw calls, and real-world culinary proportions!
 */
export function buildProceduralVegetable(spec: VegSculptSpec): VegBuildOutput {
  const disposables: Array<{ dispose: () => void }> = [];
  const S = THREE.MathUtils.clamp(spec.sizeScale, 0.7, 1.5);
  const seed = spec.seed;

  // Apply subtle ripeness color shift (0 = young/fresh, 1 = deep heirloom ripe)
  const cPrim = new THREE.Color(spec.primaryHex);
  const cSec = new THREE.Color(spec.secondaryHex);
  const ripShift = (spec.ripeness - 0.5) * 0.14;
  cPrim.offsetHSL(ripShift * 0.18, ripShift * 0.3, -ripShift * 0.2);
  cSec.offsetHSL(ripShift * 0.12, ripShift * 0.2, -ripShift * 0.15);

  const skinTex = createVegetableSkinTextures({
    pattern: spec.skinPattern,
    primaryHex: `#${cPrim.getHexString()}`,
    secondaryHex: `#${cSec.getHexString()}`,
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

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: skinTex.albedoMap ? 0xffffff : cPrim,
    map: skinTex.albedoMap,
    normalMap: skinTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: spec.roughness,
    metalness: 0.0,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: Math.max(0.12, spec.roughness * 0.55),
  });

  const leafMat = new THREE.MeshPhysicalMaterial({
    color: leafTex.albedoMap ? 0xffffff : new THREE.Color(spec.leafHex),
    map: leafTex.albedoMap,
    normalMap: leafTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.52,
    metalness: 0.0,
    clearcoat: 0.16,
    side: THREE.DoubleSide,
  });

  const stemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.stemHex ?? '#526b32'),
    roughness: 0.76,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  disposables.push(bodyMat, leafMat, stemMat);

  const root = new THREE.Group();
  root.name = `veg_${spec.subType}_root`;
  const bodyTier = new THREE.Group();
  bodyTier.name = 'veg_body_tier';
  const crownTier = new THREE.Group();
  crownTier.name = 'veg_crown_foliage_tier';
  const accentTier = new THREE.Group();
  accentTier.name = 'veg_accent_detail_tier';

  const bodyParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const stemParts: THREE.BufferGeometry[] = [];

  const L = spec.lengthM * S;
  const R = spec.radiusM * S;

  // ============================================================================
  // ARCHETYPE 1: TAPROOTS (Carrot, Parsnip, Daikon, Beet, Radish, Turnip, Rutabaga, Sweet Potato)
  // ============================================================================
  if (spec.archetype === 'taproot') {
    const isGlobe = spec.subType === 'beetroot' || spec.subType === 'radish' || spec.subType === 'turnip' || spec.subType === 'rutabaga';
    const isSpindle = spec.subType === 'sweet_potato';
    const count = spec.subType === 'radish' ? 3 : spec.detailVar > 0.72 && !isGlobe ? 3 : 1;

    for (let idx = 0; idx < count; idx++) {
      const ang = (idx / count) * Math.PI * 2 + 0.4;
      const offR = count > 1 ? R * 1.15 : 0;
      const ox = Math.cos(ang) * offR;
      const oz = Math.sin(ang) * offR;
      const scaleJ = count > 1 ? 0.86 + hash01(`tr_s_${idx}`, seed) * 0.24 : 1.0;
      const rI = R * scaleJ;
      const lI = L * scaleJ;

      let pts: Array<[number, number]>;
      if (isGlobe) {
        // Tapered root-tail rising into plump bulbous shoulder
        pts = [
          [0.002, 0.0],
          [rI * 0.14, lI * 0.18],
          [rI * 0.56, lI * 0.36],
          [rI * 0.94, lI * 0.58],
          [rI * 1.02, lI * 0.74],
          [rI * 0.86, lI * 0.89],
          [rI * 0.46, lI * 0.98],
          [0.004, lI],
        ];
      } else if (isSpindle) {
        // Fusiform tapered sweet potato resting horizontally on studio stage!
        pts = [
          [0.002, 0.0],
          [rI * 0.34, lI * 0.10],
          [rI * 0.78, lI * 0.28],
          [rI * 1.02, lI * 0.52],
          [rI * 0.92, lI * 0.74],
          [rI * 0.52, lI * 0.90],
          [0.002, lI],
        ];
      } else {
        // Classic tapered conical carrot / parsnip / daikon
        pts = [
          [0.002, 0.0],
          [rI * 0.22, lI * 0.12],
          [rI * 0.48, lI * 0.34],
          [rI * 0.74, lI * 0.60],
          [rI * 0.94, lI * 0.84],
          [rI * 1.00, lI * 0.94],
          [rI * 0.72, lI * 0.99],
          [0.004, lI],
        ];
      }

      const geo = safeLathe(pts, 26);
      // Subtle organic rib/growth-ring swell
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const a = Math.atan2(pos.getZ(i), pos.getX(i));
        const bump = 1 + 0.032 * Math.sin((y / Math.max(0.01, lI)) * 22 + idx) + 0.025 * Math.cos(a * 3 + seed);
        pos.setX(i, pos.getX(i) * bump);
        pos.setZ(i, pos.getZ(i) * bump);
      }
      geo.computeVertexNormals();
      applyOrganicBend(geo, (spec.bendAmount ?? 0.018) * S * (idx % 2 === 0 ? 1 : -0.7), 0.008 * S, 0, lI);

      if (isSpindle) {
        // Rest sweet potato naturally horizontally at a slight organic angle
        geo.translate(0, -lI * 0.5, 0);
        geo.rotateZ(Math.PI * 0.47);
        geo.rotateY(idx * 0.7 + 0.3);
        geo.translate(ox, rI * 1.02, oz);
      } else if (!isGlobe) {
        // Slight sculptural display tilt for carrots/parsnips/daikon
        geo.rotateZ((idx - (count - 1) * 0.5) * 0.14 + 0.12);
        geo.translate(ox, 0, oz);
      } else {
        geo.translate(ox, 0, oz);
      }
      bodyParts.push(geo);

      // Crown leafy top!
      if (!isSpindle && spec.foliageAmount > 0.1) {
        const isFeathery = spec.subType === 'carrot' || spec.subType === 'parsnip';
        const frondCount = Math.round((isFeathery ? 8 : 6) * spec.foliageAmount);
        const leafLen = (isFeathery ? 0.072 : 0.095) * S * scaleJ;
        const leafWid = (isFeathery ? 0.019 : 0.052) * S * scaleJ;
        const leafProto = buildSculptedLeafGeo(leafLen, leafWid, leafLen * 0.24, leafLen * 0.04, false, 3, 5);
        const rootTilt = isGlobe ? 0 : (idx - (count - 1) * 0.5) * 0.14 + 0.12;
        const topOffset = new THREE.Vector3(
          ox - Math.sin(rootTilt) * (lI * 0.96),
          Math.cos(rootTilt) * (lI * 0.96),
          oz,
        );

        for (let f = 0; f < frondCount; f++) {
          const fa = (f / frondCount) * Math.PI * 2 + hash01(`lf_${idx}_${f}`, seed) * 0.35;
          const tilt = 0.42 + hash01(`lt_${idx}_${f}`, seed) * 0.48;
          const dir = new THREE.Vector3(Math.cos(fa) * Math.sin(tilt), Math.cos(tilt), Math.sin(fa) * Math.sin(tilt)).normalize();
          const stemLen = (isFeathery ? 0.042 : 0.048) * S * scaleJ;
          const stalkTip = topOffset.clone().addScaledVector(dir, stemLen);
          const stalkCurve = new THREE.CatmullRomCurve3([
            topOffset.clone().add(new THREE.Vector3(0, -0.006 * S, 0)),
            topOffset.clone().lerp(stalkTip, 0.5).add(new THREE.Vector3(0, 0.008 * S, 0)),
            stalkTip,
          ]);
          stemParts.push(
            buildBishopTubeGeometry(stalkCurve, 6, 6, (u) => THREE.MathUtils.lerp(0.0038 * S, 0.0014 * S, u)),
          );
          // Anchor leaf blade directly onto tapered petiole end (slight overlap so zero gap)
          const leafAttach = topOffset.clone().lerp(stalkTip, 0.88);
          leafParts.push(placeLeaf(leafProto, leafAttach, dir, (f % 2 === 0 ? 1 : -1) * 0.18, 1, 1, 1));
          if (isFeathery) {
            // Side feather pinnae anchored directly along the petiole for lush lacy carrot greens!
            for (const side of [-1, 1]) {
              const pDir = dir
                .clone()
                .add(new THREE.Vector3(-Math.sin(fa) * side * 0.62, 0.06, Math.cos(fa) * side * 0.62))
                .normalize();
              const pinnaAttach = topOffset.clone().lerp(stalkTip, 0.62);
              leafParts.push(placeLeaf(leafProto, pinnaAttach, pDir, side * 0.32, 0.58, 0.62, 0.62));
            }
          }
        }
        leafProto.dispose();
      }
    }
  }

  // ============================================================================
  // ARCHETYPE 2: TUBERS & RHIZOMES (Potato, Ginger Root, Taro / Yam)
  // ============================================================================
  else if (spec.archetype === 'tuber') {
    if (spec.subType === 'ginger') {
      // Multi-fingered branched knobby ginger rhizome!
      const mainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.075 * S, 0.032 * S, 0.01 * S),
        new THREE.Vector3(-0.02 * S, 0.042 * S, -0.01 * S),
        new THREE.Vector3(0.045 * S, 0.038 * S, 0.015 * S),
        new THREE.Vector3(0.088 * S, 0.046 * S, 0.0),
      ]);
      bodyParts.push(
        buildBishopTubeGeometry(mainCurve, 18, 12, (u) => {
          const lobe = 1 + 0.18 * Math.sin(u * Math.PI * 5);
          return Math.sin(Math.max(0.08, Math.min(0.92, u)) * Math.PI) * 0.032 * S * lobe + 0.008 * S;
        }),
      );
      const knobDirs = [
        [new THREE.Vector3(-0.03 * S, 0.045 * S, 0), new THREE.Vector3(-0.055 * S, 0.095 * S, 0.032 * S)],
        [new THREE.Vector3(0.01 * S, 0.045 * S, 0.01 * S), new THREE.Vector3(0.022 * S, 0.105 * S, -0.035 * S)],
        [new THREE.Vector3(0.048 * S, 0.042 * S, 0.01 * S), new THREE.Vector3(0.075 * S, 0.088 * S, 0.042 * S)],
        [new THREE.Vector3(-0.055 * S, 0.036 * S, 0.01 * S), new THREE.Vector3(-0.095 * S, 0.068 * S, -0.028 * S)],
      ];
      knobDirs.forEach(([p0, p1], k) => {
        const mid = p0.clone().lerp(p1, 0.55).add(new THREE.Vector3(0, 0.012 * S, (k % 2 ? 1 : -1) * 0.01 * S));
        const kc = new THREE.CatmullRomCurve3([p0, mid, p1]);
        bodyParts.push(
          buildBishopTubeGeometry(kc, 10, 10, (u) =>
            THREE.MathUtils.lerp(0.024 * S, 0.016 * S, u) * (0.9 + 0.22 * Math.sin(u * Math.PI)),
          ),
        );
        // Fresh cut pink-ivory shoot tip cap
        const tipCap = new THREE.SphereGeometry(0.014 * S, 10, 8);
        tipCap.translate(p1.x, p1.y, p1.z);
        stemParts.push(tipCap);
      });
    } else {
      // Natural cluster of 2–3 organic sculpted potatoes / taro corms with gentle lumpy eyes!
      const tuberCount = spec.detailVar > 0.5 ? 3 : 2;
      for (let t = 0; t < tuberCount; t++) {
        const geo = new THREE.SphereGeometry(R * (t === 0 ? 1.05 : 0.84), 26, 20);
        const pos = geo.getAttribute('position') as THREE.BufferAttribute;
        const ax = 1.48 + hash01(`tbx_${t}`, seed) * 0.28;
        const ay = 0.82 + hash01(`tby_${t}`, seed) * 0.16;
        const az = 0.96 + hash01(`tbz_${t}`, seed) * 0.18;
        for (let i = 0; i < pos.count; i++) {
          let x = pos.getX(i) * ax;
          let y = pos.getY(i) * ay;
          let z = pos.getZ(i) * az;
          const lump =
            1.0 +
            0.09 * Math.sin(x * 38 + t * 2.1 + seed) * Math.cos(z * 32 + t) +
            0.055 * Math.sin(y * 45 + x * 24);
          x *= lump;
          y *= lump;
          z *= lump;
          pos.setXYZ(i, x, y, z);
        }
        geo.computeVertexNormals();
        geo.rotateY(t * 1.9 + 0.35);
        geo.rotateZ(t === 1 ? 0.14 : t === 2 ? -0.18 : 0.04);
        const offX = t === 0 ? -R * 0.35 : t === 1 ? R * 0.92 : R * 0.18;
        const offZ = t === 0 ? 0.0 : t === 1 ? R * 0.55 : -R * 0.85;
        geo.translate(offX, R * ay * 0.92, offZ);
        bodyParts.push(geo);
      }
      // Small earthy sprout / root nub accent
      if (spec.foliageAmount > 0.25) {
        const spCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-R * 0.35, R * 1.55, 0),
          new THREE.Vector3(-R * 0.22, R * 1.95, 0.012 * S),
        ]);
        stemParts.push(buildBishopTubeGeometry(spCurve, 6, 6, (u) => THREE.MathUtils.lerp(0.005 * S, 0.002 * S, u)));
      }
    }
  }

  // ============================================================================
  // ARCHETYPE 3: ALLIUMS & BULBS (Onion, Garlic, Shallot, Leek, Scallion, Fennel)
  // ============================================================================
  else if (spec.archetype === 'bulb') {
    if (spec.subType === 'garlic') {
      // Iconic 10-clove segmented papery garlic head + central woody scape stalk + root beard!
      const cloveCount = Math.round(8 + spec.detailVar * 4);
      for (let c = 0; c < cloveCount; c++) {
        const ang = (c / cloveCount) * Math.PI * 2;
        const clovePts: Array<[number, number]> = [
          [0.002, 0.006 * S],
          [R * 0.38, R * 0.35],
          [R * 0.44, R * 0.72],
          [R * 0.30, R * 1.15],
          [R * 0.12, R * 1.48],
          [0.002, R * 1.62],
        ];
        const cg = safeLathe(clovePts, 16);
        cg.scale(0.86, 1.0, 1.12);
        cg.rotateZ(-0.18);
        cg.rotateY(-ang);
        cg.translate(Math.cos(ang) * R * 0.52, 0, Math.sin(ang) * R * 0.52);
        bodyParts.push(cg);
      }
      // Central woody scape stalk + papery neck
      const scapeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, R * 0.4, 0),
        new THREE.Vector3(0.004 * S, R * 1.65, 0),
        new THREE.Vector3(0.012 * S, R * 2.35, 0.005 * S),
      ]);
      stemParts.push(buildBishopTubeGeometry(scapeCurve, 10, 8, (u) => THREE.MathUtils.lerp(R * 0.20, R * 0.09, u)));
      // Fibrous basal root plate
      const rootPlate = new THREE.CylinderGeometry(R * 0.46, R * 0.38, 0.012 * S, 16);
      rootPlate.translate(0, 0.006 * S, 0);
      stemParts.push(rootPlate);
    } else if (spec.subType === 'leek' || spec.subType === 'scallion') {
      // Sheathed white-to-emerald cylindrical stalks fanning into crisp flat/tubular green blades!
      const stalkCount = spec.subType === 'scallion' ? 6 : 2;
      const stalkR = spec.subType === 'scallion' ? 0.011 * S : 0.028 * S;
      const stalkH = spec.subType === 'scallion' ? 0.24 * S : 0.28 * S;
      for (let s = 0; s < stalkCount; s++) {
        const a = (s / stalkCount) * Math.PI * 2 + 0.3;
        const dist = stalkCount > 1 ? stalkR * (spec.subType === 'scallion' ? 1.6 : 1.35) : 0;
        const bx = Math.cos(a) * dist;
        const bz = Math.sin(a) * dist;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(bx, 0.004, bz),
          new THREE.Vector3(bx * 1.05, stalkH * 0.52, bz * 1.05),
          new THREE.Vector3(bx * 1.25 + 0.01 * S, stalkH, bz * 1.25),
        ]);
        bodyParts.push(
          buildBishopTubeGeometry(curve, 14, 12, (u) =>
            stalkR * (u < 0.15 ? 1.22 - u * 1.4 : 1.0 - u * 0.18),
          ),
        );
        // Fanning strap leaves at the top of each leek/scallion!
        const blades = spec.subType === 'leek' ? 6 : 3;
        const bladeProto = buildSculptedLeafGeo(
          (spec.subType === 'leek' ? 0.19 : 0.15) * S,
          stalkR * (spec.subType === 'leek' ? 1.9 : 1.15),
          0.045 * S,
          0.01 * S,
          false,
          3,
          5,
        );
        const topPt = curve.getPoint(0.86);
        for (let b = 0; b < blades; b++) {
          const ba = a + (b - (blades - 1) * 0.5) * 0.55;
          const dir = new THREE.Vector3(Math.cos(ba) * 0.58, 0.82 - (b % 2) * 0.18, Math.sin(ba) * 0.58).normalize();
          leafParts.push(placeLeaf(bladeProto, topPt, dir, 0, 1, 1, 1));
        }
        bladeProto.dispose();
        // Little white root beard tuft
        for (let rt = 0; rt < 4; rt++) {
          const ra = (rt / 4) * Math.PI * 2 + s;
          const rc = new THREE.CatmullRomCurve3([
            new THREE.Vector3(bx, 0.008 * S, bz),
            new THREE.Vector3(bx + Math.cos(ra) * 0.014 * S, 0.002, bz + Math.sin(ra) * 0.014 * S),
          ]);
          stemParts.push(buildBishopTubeGeometry(rc, 4, 4, () => 0.0018 * S));
        }
      }
    } else if (spec.subType === 'fennel') {
      // Layered plump white-jade overlapping fennel bulb + celery-like stalks + wispy dill-green fronds!
      for (let layer = 0; layer < 5; layer++) {
        const scale = 1.0 - layer * 0.12;
        const pts: Array<[number, number]> = [
          [0.004, 0.002],
          [R * 0.72 * scale, R * 0.35],
          [R * 1.04 * scale, R * 0.82],
          [R * 0.88 * scale, R * 1.25],
          [R * 0.42 * scale, R * 1.55],
          [0.004, R * 1.62],
        ];
        const bg = safeLathe(pts, 20);
        bg.scale(1.18, 1.0, 0.68); // Characteristic flattened oval Florence fennel bulb!
        bg.translate((layer - 2) * 0.004 * S, 0, 0);
        bodyParts.push(bg);
      }
      const frondProto = buildSculptedLeafGeo(0.085 * S, 0.018 * S, 0.018 * S, 0.004 * S, false, 3, 4);
      for (let s = 0; s < 5; s++) {
        const sx = (s - 2) * R * 0.24;
        const sc = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx, R * 1.28, 0),
          new THREE.Vector3(sx * 1.35, R * 2.15, (s % 2 ? 1 : -1) * 0.012 * S),
          new THREE.Vector3(sx * 1.7, R * 2.95, (s % 2 ? -1 : 1) * 0.018 * S),
        ]);
        stemParts.push(buildBishopTubeGeometry(sc, 8, 6, (u) => THREE.MathUtils.lerp(0.009 * S, 0.004 * S, u)));
        const tip = sc.getPoint(0.95);
        for (let fr = 0; fr < 4; fr++) {
          const fa = (fr / 4) * Math.PI * 2 + s;
          const dir = new THREE.Vector3(Math.cos(fa) * 0.7, 0.65, Math.sin(fa) * 0.7).normalize();
          leafParts.push(placeLeaf(frondProto, tip, dir, 0, 1, 1, 1));
        }
      }
      frondProto.dispose();
    } else {
      // Classic Onion / Shallot papery teardrop bulb(s) + dry twisted neck + fibrous root beard!
      const count = spec.subType === 'shallot' ? 3 : 1;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + 0.3;
        const ox = count > 1 ? Math.cos(ang) * R * 0.92 : 0;
        const oz = count > 1 ? Math.sin(ang) * R * 0.92 : 0;
        const hMul = spec.subType === 'shallot' ? 1.55 : 1.15;
        const pts: Array<[number, number]> = [
          [0.003, 0.006 * S],
          [R * 0.45, R * 0.16],
          [R * 0.96, R * 0.56],
          [R * 1.02, R * 0.92],
          [R * 0.78, R * 1.32 * hMul],
          [R * 0.34, R * 1.64 * hMul],
          [R * 0.14, R * 1.98 * hMul],
          [0.003, R * 2.18 * hMul],
        ];
        const og = safeLathe(pts, 28);
        applyOrganicBend(og, 0.012 * S * (i % 2 === 0 ? 1 : -1), 0.005 * S, R * 1.2, R * 2.18 * hMul);
        og.translate(ox, 0, oz);
        bodyParts.push(og);

        // Basal root tuft
        for (let r = 0; r < 6; r++) {
          const ra = (r / 6) * Math.PI * 2 + i;
          const rc = new THREE.CatmullRomCurve3([
            new THREE.Vector3(ox, 0.008 * S, oz),
            new THREE.Vector3(ox + Math.cos(ra) * R * 0.26, 0.002, oz + Math.sin(ra) * R * 0.26),
          ]);
          stemParts.push(buildBishopTubeGeometry(rc, 4, 4, () => 0.002 * S));
        }
      }
    }
  }

  // ============================================================================
  // ARCHETYPE 4: CRUCIFEROUS FLORETS & STALKS (Broccoli, Cauliflower, Romanesco, Brussels Sprouts, Kohlrabi)
  // ============================================================================
  else if (spec.archetype === 'floret') {
    if (spec.subType === 'brussels_sprouts') {
      // Tall fibrous Brassica garden stalk studded spirally with 18 layered mini cabbage sprouts + crown leaves!
      const stalkH = 0.32 * S;
      const stalkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.008 * S, stalkH * 0.5, -0.006 * S),
        new THREE.Vector3(-0.005 * S, stalkH, 0.004 * S),
      ]);
      stemParts.push(buildBishopTubeGeometry(stalkCurve, 14, 10, (u) => THREE.MathUtils.lerp(0.024 * S, 0.015 * S, u)));
      const sproutCount = Math.round(14 + spec.detailVar * 8);
      for (let i = 0; i < sproutCount; i++) {
        const u = 0.14 + (i / sproutCount) * 0.76;
        const p = stalkCurve.getPoint(u);
        const theta = i * 2.39996; // Golden angle phyllotaxis!
        const sr = (0.022 + hash01(`bs_${i}`, seed) * 0.007) * S;
        const bud = new THREE.SphereGeometry(sr, 12, 10);
        bud.scale(0.95, 1.15, 0.95);
        bud.rotateZ(-0.45);
        bud.rotateY(-theta);
        bud.translate(p.x + Math.cos(theta) * (0.018 * S + sr * 0.62), p.y, p.z + Math.sin(theta) * (0.018 * S + sr * 0.62));
        bodyParts.push(bud);
      }
      const crownLeaf = buildSculptedLeafGeo(0.095 * S, 0.068 * S, 0.024 * S, 0.008 * S, false, 3, 4);
      const topPt = stalkCurve.getPoint(0.96);
      for (let l = 0; l < 6; l++) {
        const la = (l / 6) * Math.PI * 2;
        const dir = new THREE.Vector3(Math.cos(la) * 0.72, 0.65, Math.sin(la) * 0.72).normalize();
        leafParts.push(placeLeaf(crownLeaf, topPt, dir, 0, 1, 1, 1));
      }
      crownLeaf.dispose();
    } else if (spec.subType === 'kohlrabi') {
      // Iconic swollen spherical stem bulb with long radiating waxy leaf petioles!
      const bulb = safeLathe(
        [
          [0.004, 0.0],
          [R * 0.35, R * 0.2],
          [R * 0.96, R * 0.75],
          [R * 1.04, R * 1.15],
          [R * 0.86, R * 1.55],
          [R * 0.38, R * 1.82],
          [0.004, R * 1.9],
        ],
        26,
      );
      bodyParts.push(bulb);
      const leafProto = buildSculptedLeafGeo(0.11 * S, 0.068 * S, 0.026 * S, 0.009 * S, false, 3, 5);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const startY = R * (0.95 + (i % 3) * 0.28);
        const p0 = new THREE.Vector3(Math.cos(a) * R * 0.82, startY, Math.sin(a) * R * 0.82);
        const p1 = new THREE.Vector3(Math.cos(a) * (R * 1.75), startY + 0.085 * S, Math.sin(a) * (R * 1.75));
        const pc = new THREE.CatmullRomCurve3([p0, p0.clone().lerp(p1, 0.5).add(new THREE.Vector3(0, 0.025 * S, 0)), p1]);
        stemParts.push(buildBishopTubeGeometry(pc, 6, 5, () => 0.005 * S));
        const dir = new THREE.Vector3(Math.cos(a) * 0.82, 0.55, Math.sin(a) * 0.82).normalize();
        leafParts.push(placeLeaf(leafProto, p1, dir, 0, 1, 1, 1));
      }
      leafProto.dispose();
    } else {
      // Broccoli, Cauliflower, OR Fractal Spiral Romanesco!
      const isRomanesco = spec.subType === 'romanesco';
      const isCauli = spec.subType === 'cauliflower';
      const trunkH = (isCauli || isRomanesco ? 0.044 : 0.095) * S;
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.004 * S, trunkH * 0.55, -0.003 * S),
        new THREE.Vector3(0, trunkH, 0),
      ]);
      stemParts.push(
        buildBishopTubeGeometry(trunkCurve, 10, 12, (u) => THREE.MathUtils.lerp(R * 0.28, R * 0.44, u)),
      );

      // Branched pedicel sub-stalks fanning up into the floret dome
      const branchCount = 7;
      const domeCenter = new THREE.Vector3(0, trunkH + R * (isCauli || isRomanesco ? 0.22 : 0.34), 0);
      for (let b = 0; b < branchCount; b++) {
        const ba = (b / branchCount) * Math.PI * 2;
        const tip = new THREE.Vector3(Math.cos(ba) * R * 0.60, domeCenter.y + R * 0.12, Math.sin(ba) * R * 0.60);
        const bc = new THREE.CatmullRomCurve3([new THREE.Vector3(0, trunkH * 0.78, 0), tip]);
        stemParts.push(buildBishopTubeGeometry(bc, 5, 6, (u) => THREE.MathUtils.lerp(R * 0.16, R * 0.10, u)));
      }

      if (isRomanesco) {
        // Fibonacci logarithmic spiral of sculpted fractal conical turrets!!
        const turretCount = 26;
        for (let i = 0; i < turretCount; i++) {
          const t = i / (turretCount - 1);
          const phi = Math.acos(1 - t * 0.82);
          const theta = i * 2.399963;
          const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)).normalize();
          const coneR = THREE.MathUtils.lerp(R * 0.24, R * 0.38, t);
          const coneH = coneR * 1.95;
          const turret = safeLathe(
            [
              [coneR * 0.85, 0],
              [coneR * 0.92, coneH * 0.22],
              [coneR * 0.64, coneH * 0.52],
              [coneR * 0.34, coneH * 0.78],
              [0.002, coneH],
            ],
            9,
          );
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          turret.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
          turret.translate(
            domeCenter.x + dir.x * R * 0.52,
            domeCenter.y + dir.y * R * 0.52,
            domeCenter.z + dir.z * R * 0.52,
          );
          bodyParts.push(turret);
        }
      } else {
        // Dense organic broccoli / cauliflower curd clusters forming a sculptural hemisphere!
        const clusterCount = isCauli ? 24 : 30;
        for (let i = 0; i < clusterCount; i++) {
          const t = (i + 0.5) / clusterCount;
          const yNorm = 1 - t * 0.88;
          const rXZ = Math.sqrt(Math.max(0.01, 1 - yNorm * yNorm));
          const theta = i * 2.399963;
          const jitter = 0.84 + hash01(`fl_${i}`, seed) * 0.34;
          const px = Math.cos(theta) * rXZ * R * 0.82 * jitter;
          const py = domeCenter.y + yNorm * R * 0.74 * jitter;
          const pz = Math.sin(theta) * rXZ * R * 0.82 * jitter;
          const floretR = R * (isCauli ? 0.36 : 0.30) * (0.85 + hash01(`fr_${i}`, seed) * 0.32);
          const g = new THREE.IcosahedronGeometry(floretR, 1);
          const pos = g.getAttribute('position') as THREE.BufferAttribute;
          for (let v = 0; v < pos.count; v++) {
            const vx = pos.getX(v);
            const vy = pos.getY(v);
            const vz = pos.getZ(v);
            const bumpy = 1 + 0.16 * Math.sin(vx * 90 + i) * Math.cos(vz * 90 + vy * 70);
            pos.setXYZ(v, vx * bumpy, vy * bumpy * 0.88, vz * bumpy);
          }
          g.computeVertexNormals();
          g.translate(px, py, pz);
          bodyParts.push(g);
        }
      }

      // Outer cradling brassica collar leaves (prominent on cauliflower/romanesco, subtle on broccoli)
      const collarCount = isCauli || isRomanesco ? 7 : 4;
      const collarProto = buildSculptedLeafGeo(R * 1.45, R * 0.72, R * 0.42, R * 0.12, false, 4, 5);
      for (let l = 0; l < collarCount; l++) {
        const la = (l / collarCount) * Math.PI * 2 + 0.25;
        const dir = new THREE.Vector3(Math.cos(la) * 0.65, 0.76, Math.sin(la) * 0.65).normalize();
        const orig = new THREE.Vector3(Math.cos(la) * R * 0.34, trunkH * 0.65, Math.sin(la) * R * 0.34);
        leafParts.push(placeLeaf(collarProto, orig, dir, 0, 1, 1, 1));
      }
      collarProto.dispose();
    }
  }

  // ============================================================================
  // ARCHETYPE 5: LEAFY HEADS & GREENS (Cabbage, Lettuce, Bok Choy, Spinach, Kale, Swiss Chard, Collards, Arugula)
  // ============================================================================
  else if (spec.archetype === 'leafy') {
    const isHead = spec.subType === 'cabbage' || spec.subType === 'lettuce';
    const isBokChoy = spec.subType === 'bok_choy';
    const isStalkyBunch = spec.subType === 'swiss_chard' || spec.subType === 'kale' || spec.subType === 'collard_greens';

    // Crisp basal stem core
    const core = new THREE.CylinderGeometry(R * 0.34, R * 0.26, 0.042 * S, 14);
    core.translate(0, 0.021 * S, 0);
    stemParts.push(core);

    if (isHead) {
      // Imbricated multi-whorl cupped sphere (Cabbage) or crisp upright rosette (Romaine / Iceberg Lettuce)!
      const isTall = spec.subType === 'lettuce' && spec.detailVar < 0.45;
      const heartSphere = new THREE.SphereGeometry(R * 0.56, 18, 14);
      heartSphere.scale(1, isTall ? 1.45 : 0.94, 1);
      heartSphere.translate(0, R * (isTall ? 0.92 : 0.62), 0);
      bodyParts.push(heartSphere);

      const whorls = 4;
      const leafProto = buildSculptedLeafGeo(
        R * (isTall ? 2.2 : 1.75),
        R * (isTall ? 1.05 : 1.48),
        R * (isTall ? 0.28 : 0.55),
        R * 0.14,
        false,
        4,
        6,
      );
      for (let w = 0; w < whorls; w++) {
        const count = 5 + w * 2;
        const spread = 0.22 + w * 0.24;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + w * 0.72;
          const dir = new THREE.Vector3(Math.cos(ang) * spread, 1.0 - w * 0.12, Math.sin(ang) * spread).normalize();
          const orig = new THREE.Vector3(Math.cos(ang) * R * (0.14 + w * 0.14), 0.028 * S + w * 0.012 * S, Math.sin(ang) * R * (0.14 + w * 0.14));
          const lScale = 0.76 + w * 0.14;
          leafParts.push(placeLeaf(leafProto, orig, dir, 0, lScale, lScale, lScale));
        }
      }
      leafProto.dispose();
    } else if (isBokChoy) {
      // Iconic bulbous pale-jade spoon petioles flaring into glossy dark-emerald spoon blades!
      const stalkCount = 10;
      const bladeProto = buildSculptedLeafGeo(0.115 * S, 0.088 * S, 0.028 * S, 0.012 * S, false, 4, 5);
      for (let i = 0; i < stalkCount; i++) {
        const ring = i < 4 ? 0 : 1;
        const idxInRing = ring === 0 ? i : i - 4;
        const countInRing = ring === 0 ? 4 : 6;
        const ang = (idxInRing / countInRing) * Math.PI * 2 + ring * 0.5;
        const rBase = (ring === 0 ? 0.016 : 0.032) * S;
        const rMid = (ring === 0 ? 0.024 : 0.052) * S;
        const rTop = (ring === 0 ? 0.042 : 0.088) * S;
        const h = (ring === 0 ? 0.14 : 0.165) * S;
        const pc = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(ang) * rBase, 0.015 * S, Math.sin(ang) * rBase),
          new THREE.Vector3(Math.cos(ang) * rMid, h * 0.45, Math.sin(ang) * rMid),
          new THREE.Vector3(Math.cos(ang) * rTop, h, Math.sin(ang) * rTop),
        ]);
        bodyParts.push(buildBishopTubeGeometry(pc, 9, 8, (u) => THREE.MathUtils.lerp(0.018 * S, 0.011 * S, u)));
        const tip = pc.getPoint(0.95);
        const dir = new THREE.Vector3(Math.cos(ang) * (0.45 + ring * 0.28), 0.78, Math.sin(ang) * (0.45 + ring * 0.28)).normalize();
        leafParts.push(placeLeaf(bladeProto, tip, dir, 0, 1, 1, 1));
      }
      bladeProto.dispose();
    } else {
      // Lush tied market bunch of Spinach, Kale, Swiss Chard (vivid colored stalks!), Collards, or Arugula!
      const leafCount = Math.round(14 + spec.foliageAmount * 10);
      const isNarrow = spec.subType === 'arugula' || spec.subType === 'kale';
      const lLen = (isStalkyBunch ? 0.175 : 0.135) * S;
      const lWid = (isNarrow ? 0.058 : 0.095) * S;
      const leafProto = buildSculptedLeafGeo(lLen, lWid, lLen * 0.22, lLen * 0.06, false, 4, 6);
      for (let i = 0; i < leafCount; i++) {
        const ring = i < 5 ? 0 : 1;
        const ang = (i * 2.39996) + hash01(`lg_${i}`, seed) * 0.25;
        const spread = ring === 0 ? 0.34 : 0.76;
        const stalkH = (isStalkyBunch ? 0.115 : 0.065) * S * (0.85 + hash01(`sh_${i}`, seed) * 0.3);
        const p0 = new THREE.Vector3(Math.cos(ang) * 0.012 * S, 0.015 * S, Math.sin(ang) * 0.012 * S);
        const p1 = new THREE.Vector3(Math.cos(ang) * spread * 0.065 * S, stalkH, Math.sin(ang) * spread * 0.065 * S);
        const sc = new THREE.CatmullRomCurve3([p0, p0.clone().lerp(p1, 0.5).add(new THREE.Vector3(0, 0.015 * S, 0)), p1]);
        // Put colored chard stems on bodyParts so rainbow Swiss Chard stalks glow with primaryHex!
        const stalkGeo = buildBishopTubeGeometry(sc, 6, 6, (u) => THREE.MathUtils.lerp(0.007 * S, 0.004 * S, u));
        if (spec.subType === 'swiss_chard') bodyParts.push(stalkGeo);
        else stemParts.push(stalkGeo);

        const dir = new THREE.Vector3(Math.cos(ang) * spread, 0.85 - ring * 0.18, Math.sin(ang) * spread).normalize();
        const lSc = 0.82 + hash01(`ls_${i}`, seed) * 0.34;
        leafParts.push(placeLeaf(leafProto, p1, dir, (hash01(`lr_${i}`, seed) - 0.5) * 0.65, lSc, lSc, lSc));
      }
      leafProto.dispose();
    }
  }

  // ============================================================================
  // ARCHETYPE 6: PEPPERS (4-Lobed Bell Pepper + Curved Glossy Chili / Jalapeño / Habanero)
  // ============================================================================
  else if (spec.archetype === 'pepper') {
    const isBell = spec.subType === 'bell_pepper';
    if (isBell) {
      const lobes = Math.max(3, Math.min(5, Math.round(spec.lobeCount ?? 4)));
      const h = L;
      const pts: Array<[number, number]> = [
        [0.003, h * 0.05], // Concave recessed base
        [R * 0.52, 0.0],
        [R * 0.90, h * 0.14],
        [R * 1.00, h * 0.44],
        [R * 1.03, h * 0.76],
        [R * 0.84, h * 0.95],
        [R * 0.42, h * 1.00],
        [R * 0.18, h * 0.88], // Deep recessed calyx crown well!
        [0.003, h * 0.85],
      ];
      const geo = safeLathe(pts, 36);
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const rad = Math.hypot(x, z);
        if (rad > R * 0.15) {
          const ang = Math.atan2(z, x);
          const env = Math.sin(THREE.MathUtils.clamp(y / h, 0, 1) * Math.PI);
          const lobeMul = 1.0 + (spec.lobeDepth ?? 0.13) * Math.cos(ang * lobes) * (0.45 + 0.55 * env);
          pos.setX(i, x * lobeMul);
          pos.setZ(i, z * lobeMul);
        }
      }
      geo.computeVertexNormals();
      bodyParts.push(geo);
      stemParts.push(buildStarCalyxAndStem(h * 0.88, R * 0.42, h * 0.34, 5, 0.022 * S));
    } else {
      // Cluster of 3 vibrant glossy Chili / Jalapeño / Poblano / Habanero peppers!
      const count = 3;
      for (let c = 0; c < count; c++) {
        const ang = (c / count) * Math.PI * 2 + 0.5;
        const pLen = L * (0.88 + hash01(`ch_${c}`, seed) * 0.24);
        const pRad = R * (0.9 + hash01(`cr_${c}`, seed) * 0.2);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, pRad * 0.95, 0),
          new THREE.Vector3(pLen * 0.36, pRad * 1.15, pLen * 0.06),
          new THREE.Vector3(pLen * 0.72, pRad * 0.85, pLen * 0.18),
          new THREE.Vector3(pLen, pRad * 0.52, pLen * 0.36),
        ]);
        const pod = buildBishopTubeGeometry(curve, 18, 16, (u) => {
          if (u < 0.08) return THREE.MathUtils.lerp(pRad * 0.42, pRad * 0.98, u / 0.08);
          return Math.max(0.0022, pRad * Math.pow(1 - (u - 0.08) / 0.92, 0.65));
        });
        const stemEnd = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, pRad * 0.95, 0),
          new THREE.Vector3(-0.022 * S, pRad * 1.15, -0.008 * S),
          new THREE.Vector3(-0.042 * S, pRad * 1.48, -0.012 * S),
        ]);
        const stemG = buildBishopTubeGeometry(stemEnd, 7, 6, (u) => THREE.MathUtils.lerp(pRad * 0.44, 0.003 * S, u));
        const mat = new THREE.Matrix4()
          .makeTranslation(Math.cos(ang) * 0.028 * S - pLen * 0.38, 0, Math.sin(ang) * 0.036 * S)
          .multiply(new THREE.Matrix4().makeRotationY(ang * 0.45));
        pod.applyMatrix4(mat);
        stemG.applyMatrix4(mat);
        bodyParts.push(pod);
        stemParts.push(stemG);
      }
    }
  }

  // ============================================================================
  // ARCHETYPE 7: NIGHTSHADES & CUCURBITS (Tomato, Eggplant, Cucumber, Zucchini, Okra)
  // ============================================================================
  else if (spec.archetype === 'nightshade') {
    if (spec.subType === 'tomato') {
      // Plump ribbed glossy heirloom tomato with 6-pointed star sepal calyx & vine stem!
      const h = R * 1.62;
      const pts: Array<[number, number]> = [
        [0.003, h * 0.04],
        [R * 0.56, 0.0],
        [R * 0.96, h * 0.24],
        [R * 1.04, h * 0.54],
        [R * 0.92, h * 0.82],
        [R * 0.52, h * 0.98],
        [R * 0.16, h * 0.90],
        [0.003, h * 0.88],
      ];
      const geo = safeLathe(pts, 32);
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const a = Math.atan2(z, x);
        const rib = 1.0 + (spec.lobeDepth ?? 0.055) * Math.cos(a * (spec.lobeCount ?? 6));
        pos.setX(i, x * rib);
        pos.setZ(i, z * rib);
      }
      geo.computeVertexNormals();
      bodyParts.push(geo);
      stemParts.push(buildStarCalyxAndStem(h * 0.91, R * 0.52, R * 0.48, 6, 0.015 * S));
    } else if (spec.subType === 'eggplant') {
      // Glossy clubbed teardrop aubergine resting gracefully with thick clasping calyx hood!
      const h = L;
      const pts: Array<[number, number]> = [
        [0.003, 0.0],
        [R * 0.58, h * 0.06],
        [R * 0.98, h * 0.24],
        [R * 1.04, h * 0.42],
        [R * 0.88, h * 0.64],
        [R * 0.66, h * 0.84],
        [R * 0.50, h * 0.96],
        [0.003, h],
      ];
      const geo = safeLathe(pts, 30);
      applyOrganicBend(geo, 0.024 * S, 0.008 * S, 0, h);
      const calyx = buildStarCalyxAndStem(h * 0.94, R * 0.68, h * 0.24, 5, 0.022 * S);
      // Tilt eggplant at a natural proud 25° culinary presentation angle
      const tilt = new THREE.Matrix4().makeRotationZ(-0.36);
      geo.applyMatrix4(tilt);
      calyx.applyMatrix4(tilt);
      bodyParts.push(geo);
      stemParts.push(calyx);
    } else {
      // Cucumber, Zucchini / Courgette, or Okra (pentagonal ridged pods!)
      const isOkra = spec.subType === 'okra';
      const count = isOkra ? 5 : 1;
      for (let c = 0; c < count; c++) {
        const ang = (c / count) * Math.PI * 2 + 0.2;
        const pLen = L * (count > 1 ? 0.88 + hash01(`ok_${c}`, seed) * 0.22 : 1.0);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-pLen * 0.48, R * 0.98, 0),
          new THREE.Vector3(-pLen * 0.14, R * 1.06, 0.018 * S),
          new THREE.Vector3(pLen * 0.22, R * 1.02, 0.012 * S),
          new THREE.Vector3(pLen * 0.50, R * 0.88, -0.012 * S),
        ]);
        const geo = buildBishopTubeGeometry(curve, 22, isOkra ? 10 : 20, (u, theta) => {
          const cap = Math.sin(Math.pow(u, 0.82) * Math.PI);
          const taper = isOkra ? THREE.MathUtils.lerp(1.0, 0.12, u) : THREE.MathUtils.lerp(0.84, 1.08, u);
          const ridge = isOkra ? 1 + 0.12 * Math.cos(theta * 5) : 1 + 0.04 * Math.cos(theta * 8);
          return Math.max(0.0022, R * (0.28 + 0.72 * Math.pow(Math.max(0.01, cap), 0.36)) * taper * ridge);
        });
        const stemC = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-pLen * 0.48, R * 0.98, 0),
          new THREE.Vector3(-pLen * 0.56, R * 1.15, -0.006 * S),
        ]);
        const stGeo = buildBishopTubeGeometry(stemC, 6, 6, (u) => THREE.MathUtils.lerp(R * 0.52, R * 0.26, u));
        if (count > 1) {
          const m = new THREE.Matrix4()
            .makeTranslation(Math.cos(ang) * 0.02 * S, 0, Math.sin(ang) * 0.035 * S)
            .multiply(new THREE.Matrix4().makeRotationY(ang * 0.35));
          geo.applyMatrix4(m);
          stGeo.applyMatrix4(m);
        }
        bodyParts.push(geo);
        stemParts.push(stGeo);
      }
    }
  }

  // ============================================================================
  // ARCHETYPE 8: WINTER SQUASH & PUMPKIN (Pumpkin, Butternut, Acorn / Kabocha)
  // ============================================================================
  else if (spec.archetype === 'squash') {
    const isButternut = spec.subType === 'butternut_squash';
    const isAcorn = spec.subType === 'acorn_squash';
    const h = L;
    let pts: Array<[number, number]>;
    if (isButternut) {
      // Iconic bulbous pear-bellied neck profile
      pts = [
        [0.003, 0.0],
        [R * 0.68, h * 0.06],
        [R * 1.02, h * 0.24],
        [R * 0.94, h * 0.42],
        [R * 0.64, h * 0.56],
        [R * 0.58, h * 0.76],
        [R * 0.54, h * 0.94],
        [R * 0.34, h * 0.99],
        [0.003, h],
      ];
    } else if (isAcorn) {
      // Pointed conical-bottom deeply furrowed acorn squash
      pts = [
        [0.003, 0.0],
        [R * 0.36, h * 0.14],
        [R * 0.84, h * 0.42],
        [R * 1.02, h * 0.68],
        [R * 0.86, h * 0.90],
        [R * 0.42, h * 0.99],
        [R * 0.18, h * 0.90],
        [0.003, h * 0.88],
      ];
    } else {
      // Classic deeply ribbed oblate pumpkin!
      pts = [
        [0.003, h * 0.05],
        [R * 0.58, 0.0],
        [R * 0.96, h * 0.22],
        [R * 1.05, h * 0.52],
        [R * 0.94, h * 0.82],
        [R * 0.52, h * 0.98],
        [R * 0.20, h * 0.88],
        [0.003, h * 0.86],
      ];
    }

    const geo = safeLathe(pts, 40);
    if (!isButternut) {
      const ribs = Math.round(spec.lobeCount ?? 10);
      const depth = spec.lobeDepth ?? 0.095;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const rad = Math.hypot(x, z);
        if (rad > R * 0.18) {
          const ang = Math.atan2(z, x);
          const env = Math.sin(THREE.MathUtils.clamp(y / h, 0, 1) * Math.PI);
          const ribMul = 1.0 + depth * Math.abs(Math.cos(ang * ribs * 0.5)) * (0.4 + 0.6 * env);
          pos.setX(i, x * ribMul);
          pos.setZ(i, z * ribMul);
        }
      }
      geo.computeVertexNormals();
    }
    bodyParts.push(geo);

    // Gnarled 5-ribbed woody squash peduncle stem + curling vine tendril!
    const topY = isButternut ? h * 0.97 : h * 0.88;
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, topY - 0.008 * S, 0),
      new THREE.Vector3(0.008 * S, topY + 0.036 * S, 0.006 * S),
      new THREE.Vector3(0.028 * S, topY + 0.068 * S, 0.015 * S),
    ]);
    stemParts.push(
      buildBishopTubeGeometry(stemCurve, 10, 10, (u, theta) =>
        THREE.MathUtils.lerp(R * 0.24, R * 0.11, u) * (1 + 0.16 * Math.cos(theta * 5)),
      ),
    );
    if (!isButternut && spec.foliageAmount > 0.25) {
      // Spiraling botanical vine tendril!
      const tendrilPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 14; k++) {
        const t = k / 14;
        const a = t * Math.PI * 3.8;
        const rad = (0.012 + t * 0.022) * S;
        tendrilPts.push(new THREE.Vector3(0.014 * S + Math.cos(a) * rad, topY + 0.042 * S + t * 0.032 * S, 0.01 * S + Math.sin(a) * rad));
      }
      stemParts.push(buildBishopTubeGeometry(new THREE.CatmullRomCurve3(tendrilPts), 16, 5, () => 0.0022 * S));
    }
  }

  // ============================================================================
  // ARCHETYPE 9: SWEET CORN ON THE COB (Kernel Cob + Peeled Husk Leaves + Silk Tassel)
  // ============================================================================
  else if (spec.archetype === 'corn') {
    const cobH = L;
    const cobBaseY = 0.022 * S;
    const cobPts: Array<[number, number]> = [
      [0.004, cobBaseY],
      [R * 0.84, cobBaseY + cobH * 0.08],
      [R * 1.00, cobBaseY + cobH * 0.34],
      [R * 0.96, cobBaseY + cobH * 0.66],
      [R * 0.78, cobBaseY + cobH * 0.88],
      [R * 0.42, cobBaseY + cobH * 0.97],
      [0.004, cobBaseY + cobH],
    ];
    const cob = safeLathe(cobPts, 28);
    // Subtle kernel row relief on geometry to pair with kernel normal map!
    const pos = cob.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const kBump = 1 + 0.024 * Math.sin(ang * 14) * Math.sin(((y - cobBaseY) / cobH) * 52);
      pos.setX(i, x * kBump);
      pos.setZ(i, z * kBump);
    }
    cob.computeVertexNormals();
    bodyParts.push(cob);

    // Seamless green husk cup cradling the bottom of the cob so zero kernels peek below!
    const huskCup = safeLathe(
      [
        [R * 0.36, 0.008 * S],
        [R * 0.92, cobBaseY + cobH * 0.05],
        [R * 1.04, cobBaseY + cobH * 0.16],
        [R * 1.08, cobBaseY + cobH * 0.24],
      ],
      22,
    );
    leafParts.push(huskCup);

    // 7 Peeled-back papery green husk leaves cradling the cob!
    const huskCount = 7;
    const huskProto = buildSculptedLeafGeo(cobH * 0.94, R * 1.68, cobH * 0.28, R * 0.30, false, 4, 6);
    for (let h = 0; h < huskCount; h++) {
      const ang = (h / huskCount) * Math.PI * 2 + 0.35;
      const peelBack = h < 3 ? 0.54 : 0.32; // Front husks peeled back further to show golden kernels!
      const dir = new THREE.Vector3(Math.cos(ang) * peelBack, 0.87, Math.sin(ang) * peelBack).normalize();
      const orig = new THREE.Vector3(Math.cos(ang) * R * 0.44, 0.012 * S, Math.sin(ang) * R * 0.44);
      leafParts.push(placeLeaf(huskProto, orig, dir, 0, 1, 1, 1));
    }
    huskProto.dispose();

    // Base woody shank + delicate wispy golden silk tassel threads at tip
    const shank = new THREE.CylinderGeometry(R * 0.42, R * 0.34, 0.022 * S, 12);
    shank.translate(0, 0.011 * S, 0);
    stemParts.push(shank);
    const tipY = cobBaseY + cobH;
    for (let s = 0; s < 10; s++) {
      const sa = (s / 10) * Math.PI * 2 + hash01(`cs_${s}`, seed) * 0.4;
      const spread = (0.016 + hash01(`csp_${s}`, seed) * 0.022) * S;
      const lift = (0.024 + hash01(`csl_${s}`, seed) * 0.022) * S;
      const sc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(sa) * 0.004 * S, tipY - 0.006 * S, Math.sin(sa) * 0.004 * S),
        new THREE.Vector3(Math.cos(sa) * spread * 0.55, tipY + lift, Math.sin(sa) * spread * 0.55),
        new THREE.Vector3(Math.cos(sa) * spread, tipY + lift * 0.55, Math.sin(sa) * spread),
      ]);
      stemParts.push(
        buildBishopTubeGeometry(sc, 6, 4, (u) => THREE.MathUtils.lerp(0.0014 * S, 0.0007 * S, u)),
      );
    }
  }

  // ============================================================================
  // ARCHETYPE 10: STALKS & SPEARS (Asparagus Bundle, Celery Bunch)
  // ============================================================================
  else if (spec.archetype === 'stalk') {
    if (spec.subType === 'asparagus') {
      // Tied market bundle of 11 crisp asparagus spears with tapered pointed scaly tips + twine band!
      const spearCount = Math.round(9 + spec.detailVar * 4);
      const spearR = 0.0085 * S;
      const spearH = L;
      for (let i = 0; i < spearCount; i++) {
        const ring = i === 0 ? 0 : i < 6 ? 1 : 2;
        const ang = (i * 2.39996);
        const dist = ring === 0 ? 0 : ring === 1 ? spearR * 2.2 : spearR * 4.1;
        const ox = Math.cos(ang) * dist;
        const oz = Math.sin(ang) * dist;
        const hI = spearH * (0.9 + hash01(`asp_${i}`, seed) * 0.16);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(ox, 0, oz),
          new THREE.Vector3(ox * 1.05, hI * 0.55, oz * 1.05),
          new THREE.Vector3(ox * 1.25, hI, oz * 1.25),
        ]);
        bodyParts.push(
          buildBishopTubeGeometry(curve, 14, 8, (u) => {
            if (u > 0.82) return Math.max(0.0018, spearR * 1.15 * (1 - (u - 0.82) / 0.18));
            return spearR * (1 - u * 0.15);
          }),
        );
      }
      // Natural raffia market tie ribbon around bundle waist!
      const tie = new THREE.TorusGeometry(spearR * 4.9, 0.0045 * S, 8, 24);
      tie.rotateX(Math.PI / 2);
      tie.translate(0, spearH * 0.44, 0);
      stemParts.push(tie);
    } else {
      // Crisp ribbed Celery Heart bunch with crescent-curved stalks fanning into serrated leafy tops!
      const stalkCount = 11;
      const stalkH = L;
      const leafProto = buildSculptedLeafGeo(0.078 * S, 0.052 * S, 0.018 * S, 0.006 * S, false, 3, 4);
      const baseHeart = new THREE.CylinderGeometry(0.042 * S, 0.032 * S, 0.032 * S, 16);
      baseHeart.translate(0, 0.016 * S, 0);
      bodyParts.push(baseHeart);

      for (let i = 0; i < stalkCount; i++) {
        const ring = i < 4 ? 0 : 1;
        const idx = ring === 0 ? i : i - 4;
        const cnt = ring === 0 ? 4 : 7;
        const ang = (idx / cnt) * Math.PI * 2 + ring * 0.45;
        const r0 = (ring === 0 ? 0.014 : 0.032) * S;
        const r1 = (ring === 0 ? 0.036 : 0.088) * S;
        const hI = stalkH * (ring === 0 ? 0.88 : 1.0) * (0.92 + hash01(`cel_${i}`, seed) * 0.14);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.cos(ang) * r0, 0.02 * S, Math.sin(ang) * r0),
          new THREE.Vector3(Math.cos(ang) * (r0 + r1) * 0.46, hI * 0.55, Math.sin(ang) * (r0 + r1) * 0.46),
          new THREE.Vector3(Math.cos(ang) * r1, hI, Math.sin(ang) * r1),
        ]);
        bodyParts.push(
          buildBishopTubeGeometry(curve, 12, 8, (u, theta) =>
            THREE.MathUtils.lerp(0.014 * S, 0.009 * S, u) * (1 + 0.16 * Math.cos(theta * 4)),
          ),
        );
        const tip = curve.getPoint(0.96);
        for (let lf = 0; lf < 3; lf++) {
          const la = ang + (lf - 1) * 0.65;
          const dir = new THREE.Vector3(Math.cos(la) * 0.62, 0.74, Math.sin(la) * 0.62).normalize();
          leafParts.push(placeLeaf(leafProto, tip, dir, 0, 1, 1, 1));
        }
      }
      leafProto.dispose();
    }
  }

  // ============================================================================
  // ARCHETYPE 11: LEGUME PODS (Green Beans, Sugar Snap / Snow Peas, Edamame)
  // ============================================================================
  else if (spec.archetype === 'pod') {
    const isPea = spec.subType === 'peas';
    const podCount = 6;
    for (let p = 0; p < podCount; p++) {
      const ang = (p / podCount) * Math.PI * 2 + 0.25;
      const pLen = L * (0.86 + hash01(`pd_${p}`, seed) * 0.24);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-pLen * 0.48, R * 1.15, 0),
        new THREE.Vector3(-pLen * 0.12, R * 1.45, pLen * 0.08),
        new THREE.Vector3(pLen * 0.24, R * 1.25, pLen * 0.05),
        new THREE.Vector3(pLen * 0.50, R * 0.92, -pLen * 0.06),
      ]);
      const bumps = isPea ? 5 : 6;
      const podGeo = buildBishopTubeGeometry(curve, 22, 12, (u, theta) => {
        const endTaper = Math.sin(Math.pow(u, 0.85) * Math.PI);
        const peaBulge = 1.0 + (isPea ? 0.26 : 0.12) * Math.pow(Math.abs(Math.sin(u * bumps * Math.PI)), 1.5);
        const flatAspect = isPea ? 1.0 - 0.34 * Math.abs(Math.cos(theta)) : 1.0;
        return Math.max(0.002, R * (0.18 + 0.82 * Math.pow(Math.max(0.01, endTaper), 0.45)) * peaBulge * flatAspect);
      });
      // Delicate calyx hook at stem end
      const stC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-pLen * 0.48, R * 1.15, 0),
        new THREE.Vector3(-pLen * 0.56, R * 1.32, -0.008 * S),
      ]);
      const stG = buildBishopTubeGeometry(stC, 5, 5, () => 0.0024 * S);
      const m = new THREE.Matrix4()
        .makeTranslation(Math.cos(ang) * 0.026 * S, (p % 2) * R * 0.72, Math.sin(ang) * 0.036 * S)
        .multiply(new THREE.Matrix4().makeRotationY(ang * 0.55));
      podGeo.applyMatrix4(m);
      stG.applyMatrix4(m);
      bodyParts.push(podGeo);
      stemParts.push(stG);
    }
  }

  // ============================================================================
  // ARCHETYPE 12: ARTICHOKE FLOWER BUD & CULINARY MUSHROOMS
  // ============================================================================
  else {
    if (spec.subType === 'artichoke') {
      // Iconic Fibonacci-spiral overlapping fleshy bract scales cupping inward from cut stem!
      const stemH = 0.062 * S;
      const stemC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.004 * S, stemH, 0),
      ]);
      stemParts.push(buildBishopTubeGeometry(stemC, 6, 10, (u) => THREE.MathUtils.lerp(R * 0.28, R * 0.36, u)));

      const heart = new THREE.SphereGeometry(R * 0.58, 16, 12);
      heart.scale(1, 1.25, 1);
      heart.translate(0, stemH + R * 0.68, 0);
      bodyParts.push(heart);

      const bractProto = buildSculptedLeafGeo(R * 1.22, R * 0.72, R * 0.36, R * 0.14, false, 3, 5);
      const scaleCount = 34;
      for (let i = 0; i < scaleCount; i++) {
        const t = i / (scaleCount - 1); // 0 = outer lower bracts, 1 = tight inner crown bracts
        const theta = i * 2.399963;
        const flare = THREE.MathUtils.lerp(0.68, 0.12, t);
        const origR = THREE.MathUtils.lerp(R * 0.38, R * 0.12, t);
        const origY = stemH + THREE.MathUtils.lerp(0.01 * S, R * 0.78, t);
        const dir = new THREE.Vector3(Math.cos(theta) * flare, 1.0, Math.sin(theta) * flare).normalize();
        const bSc = THREE.MathUtils.lerp(1.05, 0.58, t);
        bodyParts.push(
          placeLeaf(
            bractProto,
            new THREE.Vector3(Math.cos(theta) * origR, origY, Math.sin(theta) * origR),
            dir,
            0,
            bSc,
            bSc,
            bSc,
          ),
        );
      }
      bractProto.dispose();
    } else {
      // Sculpted Culinary Mushroom Cluster (Cremini / Portobello / Shiitake / Oyster)!
      const isPortobello = spec.detailVar > 0.35 && spec.detailVar < 0.65;
      const count = isPortobello ? 2 : 3;
      for (let m = 0; m < count; m++) {
        const sc = m === 0 ? 1.0 : m === 1 ? 0.76 : 0.62;
        const ang = (m / count) * Math.PI * 2 + 0.4;
        const offX = count > 1 ? Math.cos(ang) * R * 0.72 : 0;
        const offZ = count > 1 ? Math.sin(ang) * R * 0.72 : 0;
        const capR = R * (isPortobello ? 1.32 : 1.0) * sc;
        const stipeH = L * 0.66 * sc;

        // Tapered fleshy mushroom stipe/stem
        const stCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(offX, 0, offZ),
          new THREE.Vector3(offX + 0.008 * S * (m % 2 ? 1 : -1), stipeH * 0.55, offZ),
          new THREE.Vector3(offX + 0.004 * S, stipeH * 1.12, offZ),
        ]);
        stemParts.push(
          buildBishopTubeGeometry(stCurve, 10, 14, (u) =>
            THREE.MathUtils.lerp(capR * 0.36, capR * 0.24, u),
          ),
        );

        // Domed umbrella cap WITH true concave underside gill cavity!
        const capH = capR * (isPortobello ? 0.44 : 0.72);
        const capPts: Array<[number, number]> = [
          [capR * 0.22, stipeH * 0.94],
          [capR * 0.84, stipeH * 0.88], // Underside gill rim
          [capR * 1.02, stipeH * 0.98], // Rounded cap margin
          [capR * 0.94, stipeH + capH * 0.42],
          [capR * 0.62, stipeH + capH * 0.84],
          [capR * 0.26, stipeH + capH * 0.98],
          [0.003, stipeH + capH],
        ];
        const capGeo = safeLathe(capPts, 28);
        capGeo.translate(offX, 0, offZ);
        bodyParts.push(capGeo);

        // Dark radial gill underside disc accent
        const gillDisc = new THREE.CylinderGeometry(capR * 0.86, capR * 0.82, 0.005 * S, 24);
        gillDisc.translate(offX, stipeH * 0.91, offZ);
        leafParts.push(gillDisc);
      }
    }
  }

  // Merge each material bucket into a single ultra-fast draw call!
  if (bodyParts.length > 0) {
    const mergedBody = mergeStaticGeometries(bodyParts);
    disposables.push(mergedBody);
    const mesh = new THREE.Mesh(mergedBody, bodyMat);
    mesh.name = 'veg_primary_body_mesh';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bodyTier.add(mesh);
  }
  if (leafParts.length > 0) {
    const mergedLeaves = mergeStaticGeometries(leafParts);
    disposables.push(mergedLeaves);
    const mesh = new THREE.Mesh(mergedLeaves, leafMat);
    mesh.name = 'veg_foliage_crown_mesh';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    crownTier.add(mesh);
  }
  if (stemParts.length > 0) {
    const mergedStems = mergeStaticGeometries(stemParts);
    disposables.push(mergedStems);
    const mesh = new THREE.Mesh(mergedStems, stemMat);
    mesh.name = 'veg_stem_calyx_mesh';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    accentTier.add(mesh);
  }

  root.add(bodyTier, crownTier, accentTier);
  return { root, bodyTier, crownTier, accentTier, disposables };
}
