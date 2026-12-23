import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import { hash01 } from '../utils/hash';
import { makeCustomRecipe } from './recipeHelper';
import { VrmAnchor } from '../types/recipe';
import { createTrexSkinTextureSuite, TrexSkinTextureSuite } from './trexTextures';

export { createTrexSkinTextureSuite };
export type { TrexSkinTextureSuite };

/**
 * Generates a 100% deterministic, tileable pebbled reptilian tuberculate scale normal/bump map
 * using hash01 (zero Math.random). Safely returns null in headless Node unit tests.
 */
export function createReptileScaleBumpTexture(
  seed: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const suite = createTrexSkinTextureSuite({
    seed,
    baseColorHex: '#4b533d',
    accentColorHex: '#d99b38',
    stripeIntensity: 0.7,
    isAlphaObsidian: false,
    isFossilBone: false,
    disposables,
  });
  return suite.bumpMap;
}

export interface AnatomicalCrossStation {
  z: number;
  yCenter: number;
  halfWidth: number;
  halfHeightTop: number;
  halfHeightBottom: number;
  boxiness?: number; // 0 = elliptical, 0.35..0.46 = boxy tyrannosaurid snout/cranium
  dorsalRidge?: number;
  cheekPinch?: number; // 0..0.38: carves antorbital fenestra / cheek hollow / ribcage flank concavity!
  browSpread?: number; // -0.2..0.38: widens upper supraorbital roof shelf over sunken eyes!
  jawLipFlare?: number; // 0..0.28: widens lower cheek lip margin cleanly over tooth roots!
  ventralFlat?: number; // 0..0.65: flattens bottom palate/jawline so teeth emerge cleanly from lip edge!
}

export type AnatomicalSculptFn = (
  x: number,
  y: number,
  z: number,
  u: number,
  theta: number,
) => { dx?: number; dy?: number; dz?: number } | void;

/**
 * Builds a watertight, positive-determinant (outward normals verified) lofted organic shell
 * across arbitrary anatomical cross-section stations along the Z axis, supporting sculpted
 * cheek fenestra hollows, supraorbital brow overhangs, maxillary lip skirts, and optional
 * continuous 3D vertex relief sculpting (`sculptFn`) for bony ridges, ribs, and muscle grooves.
 */
export function buildLoftedAnatomicalShell(
  stations: AnatomicalCrossStation[],
  radialSegments = 24,
  sculptFn?: AnatomicalSculptFn,
): THREE.BufferGeometry {
  const nStations = stations.length;
  const ringStride = radialSegments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalRingVertex = (
    st: AnatomicalCrossStation,
    u: number,
    theta: number,
  ): [number, number, number] => {
    // theta = 0 -> +Y (dorsal top), PI/2 -> +X (left), PI -> -Y (ventral belly), 3PI/2 -> -X (right)
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const boxy = st.boxiness ?? 0.22;

    const pow = 1 - boxy * 0.45;
    let sx = Math.sign(sinT) * Math.pow(Math.abs(sinT), pow);
    let sy = Math.sign(cosT) * Math.pow(Math.abs(cosT), pow);

    // 1. Mid-lateral concavity (antorbital fenestra hollow on skull / wasp-waist flank on torso)
    const midSideBell = Math.exp(-Math.pow((cosT - 0.08) / 0.34, 2)) * Math.abs(sinT);
    const pinch = (st.cheekPinch ?? 0) * midSideBell;

    // 2. Upper supraorbital brow overhang spread (cosT in 0.45..0.85)
    const browBell = Math.exp(-Math.pow((cosT - 0.64) / 0.24, 2)) * Math.abs(sinT);
    const browExpand = (st.browSpread ?? 0) * browBell;

    // 3. Lower maxillary lip / cheek muscular flare (cosT in -0.72..-0.25)
    const lipBell = Math.exp(-Math.pow((cosT + 0.48) / 0.28, 2)) * Math.abs(sinT);
    const lipExpand = (st.jawLipFlare ?? 0) * lipBell;

    sx *= Math.max(0.42, 1.0 - pinch + browExpand + lipExpand);

    // 4. Optional flat palatal underside for crisp upper-jaw overbite
    if (sy < 0 && (st.ventralFlat ?? 0) > 0) {
      const flat = st.ventralFlat ?? 0;
      sy = THREE.MathUtils.lerp(sy, Math.max(-0.55, sy * 0.68), flat);
    }

    const halfH = sy >= 0 ? st.halfHeightTop : st.halfHeightBottom;
    const ridge = cosT > 0.65 ? Math.pow((cosT - 0.65) / 0.35, 2) * (st.dorsalRidge ?? 0) : 0;

    let x = sx * st.halfWidth;
    let y = st.yCenter + sy * halfH + ridge;
    let z = st.z;

    if (sculptFn) {
      const delta = sculptFn(x, y, z, u, theta);
      if (delta) {
        if (delta.dx) x += delta.dx;
        if (delta.dy) y += delta.dy;
        if (delta.dz) z += delta.dz;
      }
    }

    return [x, y, z];
  };

  for (let i = 0; i < nStations; i++) {
    const u = i / Math.max(1, nStations - 1);
    const st = stations[i];
    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const [x, y, z] = evalRingVertex(st, u, theta);
      positions.push(x, y, z);
      // v=0 is dorsal top (+Y), v=0.5 is ventral bottom (-Y), matching our counter-shaded texture!
      uvs.push(u * 1.4, v);
    }
  }

  const dzTotal = stations[nStations - 1].z - stations[0].z;
  const forwardPositiveZ = dzTotal >= 0;

  // Emit outward-wound side quads verified against each face's radial outward vector from station centerline
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pD = new THREE.Vector3();
  const eAB = new THREE.Vector3();
  const eAD = new THREE.Vector3();
  const triN = new THREE.Vector3();
  const radOut = new THREE.Vector3();

  for (let i = 0; i < nStations - 1; i++) {
    const midY = 0.5 * (stations[i].yCenter + stations[i + 1].yCenter);
    const midZ = 0.5 * (stations[i].z + stations[i + 1].z);
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);

      pA.fromArray(positions, a * 3);
      pB.fromArray(positions, b * 3);
      pD.fromArray(positions, d * 3);
      eAB.subVectors(pB, pA);
      eAD.subVectors(pD, pA);
      triN.crossVectors(eAB, eAD);
      radOut.set(
        (pA.x + pB.x + pD.x) / 3,
        (pA.y + pB.y + pD.y) / 3 - midY,
        (pA.z + pB.z + pD.z) / 3 - midZ,
      );

      if (triN.dot(radOut) >= 0) {
        indices.push(a, b, d);
        indices.push(b, c, d);
      } else {
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }
  }

  // Closed end caps at station 0 and station N-1 with verified outward normal dot check
  const emitEndCap = (stIdx: number, outZSign: 1 | -1) => {
    const st = stations[stIdx];
    const u = stIdx / Math.max(1, nStations - 1);
    const centerIdx = positions.length / 3;
    positions.push(0, st.yCenter, st.z);
    uvs.push(0.5, 0.5);

    const ringBase = positions.length / 3;
    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const [x, y, z] = evalRingVertex(st, u, theta);
      positions.push(x, y, z);
      uvs.push(0.5 + Math.sin(theta) * 0.5, 0.5 + Math.cos(theta) * 0.5);
    }

    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const outN = new THREE.Vector3(0, 0, outZSign);

    for (let j = 0; j < radialSegments; j++) {
      let i1 = ringBase + j;
      let i2 = ringBase + j + 1;
      v0.fromArray(positions, centerIdx * 3);
      v1.fromArray(positions, i1 * 3);
      v2.fromArray(positions, i2 * 3);
      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      if (e1.cross(e2).dot(outN) < 0) {
        const tmp = i1;
        i1 = i2;
        i2 = tmp;
      }
      indices.push(centerIdx, i1, i2);
    }
  };

  emitEndCap(0, forwardPositiveZ ? -1 : 1);
  emitEndCap(nStations - 1, forwardPositiveZ ? 1 : -1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a domed spherical cornea/iris cap facing +Z with distortion-free planar front UVs
 * `(0.5 + x/r*0.5, 0.5 + y/r*0.5)` so the painted radial fibrous iris & vertical slit pupil
 * always orient cleanly forward-outward from the binocular eye socket without pole warping!
 */
function buildDomedIrisCapGeo(radius: number, domeDepth: number, radialSegs = 16, rings = 5): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Center apex at (0, 0, domeDepth)
  positions.push(0, 0, domeDepth);
  uvs.push(0.5, 0.5);

  for (let r = 1; r <= rings; r++) {
    const frac = r / rings;
    const rad = radius * frac;
    const z = domeDepth * Math.cos(frac * Math.PI * 0.5);
    for (let s = 0; s <= radialSegs; s++) {
      const ang = (s / radialSegs) * Math.PI * 2;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      positions.push(x, y, z);
      uvs.push(0.5 + (x / radius) * 0.48, 0.5 + (y / radius) * 0.48);
    }
  }

  const ringStride = radialSegs + 1;
  // Center fan (outward +Z winding: counter-clockwise in XY when viewed from +Z)
  for (let s = 0; s < radialSegs; s++) {
    indices.push(0, 1 + s, 1 + s + 1);
  }
  // Concentric quad rings
  for (let r = 1; r < rings; r++) {
    const r0 = 1 + (r - 1) * ringStride;
    const r1 = 1 + r * ringStride;
    for (let s = 0; s < radialSegs; s++) {
      indices.push(r0 + s, r1 + s, r1 + s + 1);
      indices.push(r0 + s, r1 + s + 1, r0 + s + 1);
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
 * Builds a recurved, D-shaped serrated tyrannosaurid "banana tooth" along a Bishop curve.
 */
function buildRecurvedToothGeo(
  lengthM: number,
  baseRadiusM: number,
  recurveM: number,
  pointsDown: boolean,
): THREE.BufferGeometry {
  const sgn = pointsDown ? -1 : 1;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, sgn * lengthM * 0.48, -recurveM * 0.35),
    new THREE.Vector3(0, sgn * lengthM, -recurveM),
  ]);
  return buildBishopTubeGeometry(curve, 6, 8, (u, theta) => {
    const taper = Math.pow(Math.max(0.035, 1 - u * 0.95), 0.72);
    const oval = 1 + 0.24 * Math.cos(theta * 2);
    return Math.max(0.0014, baseRadiusM * taper * oval);
  });
}

export interface TrexSkullBuildOptions {
  skullLengthM: number;
  snoutWidthRatio: number;
  hornBossScale: number;
  toothScale: number;
  jawOpenDeg: number;
  scarWear: number;
  seed: number;
  dorsalHideMat: THREE.Material;
  ventralSkinMat: THREE.Material;
  keratinHornMat: THREE.Material;
  toothEnamelMat: THREE.Material;
  oralGumMat: THREE.Material;
  eyeIrisMat: THREE.Material;
  pupilDarkMat: THREE.Material;
}

export interface TrexSkullBuildResult {
  headRoot: THREE.Group;
  craniumTier: THREE.Group;
  jawPivot: THREE.Group;
  dentitionTier: THREE.Group;
  adductorLeft: THREE.Mesh;
  adductorRight: THREE.Mesh;
  tongueMesh: THREE.Mesh;
  applyJawAngleDeg: (deg: number, elapsedSec?: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Builds a museum-grade, vertex-sculpted binocular Tyrannosaurus Rex head & jaw assembly:
 * - Architectural boxy cranium with vertex-sculpted antorbital fenestra hollows, flared rear
 *   M. pterygoideus temporal cheeks, continuous integral lacrimal/postorbital brow shelves,
 *   alveolar tooth-root ridges, sinuous scowling maxillary jawline, and squared-off muzzle.
 * - Recessed hooded orbits housing planar-UV domed radial golden-amber predator eyes (`irisMap`)
 *   with crisp vertical slit pupils and wet cornea clearcoat.
 * - Flush tucked dark-oxblood ridged palate & dentary gums so 52 root-to-crown gradient
 *   serrated "banana teeth" erupt cleanly from scaly jaws, with median-grooved tongue & live
 *   stretching M. adductor mandibulae cheek curtains on full roar.
 */
export function buildTrexSkullAndJaw(opts: TrexSkullBuildOptions): TrexSkullBuildResult {
  const L = Math.max(0.38, opts.skullLengthM);
  const wScale = THREE.MathUtils.clamp(opts.snoutWidthRatio, 0.7, 1.35);
  const hornS = THREE.MathUtils.clamp(opts.hornBossScale, 0.35, 1.75);
  const toothS = THREE.MathUtils.clamp(opts.toothScale, 0.5, 1.55);
  const disposables: Array<{ dispose: () => void }> = [];

  // Head local origin (0, 0, 0) = Occipital neck attachment condyle!
  // Snout extends along +Z from z = -0.10*L (occiput) to z = +0.985*L (premaxilla tip).
  const craniumHideParts: THREE.BufferGeometry[] = [];
  const craniumKeratinParts: THREE.BufferGeometry[] = [];
  const upperToothParts: THREE.BufferGeometry[] = [];
  const upperGumParts: THREE.BufferGeometry[] = [];
  const eyeAmberParts: THREE.BufferGeometry[] = [];
  const pupilParts: THREE.BufferGeometry[] = [];

  // 1. 14-Station Vertex-Sculpted Tyrannosaurid Upper Cranium
  const upperStations: AnatomicalCrossStation[] = [
    { z: -0.10 * L, yCenter: 0.08 * L, halfWidth: 0.22 * L * wScale, halfHeightTop: 0.176 * L, halfHeightBottom: 0.115 * L, boxiness: 0.30, dorsalRidge: 0.014 * L },
    { z: 0.03 * L, yCenter: 0.112 * L, halfWidth: 0.295 * L * wScale, halfHeightTop: 0.220 * L, halfHeightBottom: 0.132 * L, boxiness: 0.45, dorsalRidge: 0.018 * L, cheekPinch: 0.06, browSpread: 0.15, jawLipFlare: 0.16, ventralFlat: 0.36 },
    { z: 0.14 * L, yCenter: 0.125 * L, halfWidth: 0.278 * L * wScale, halfHeightTop: 0.218 * L, halfHeightBottom: 0.132 * L, boxiness: 0.45, dorsalRidge: 0.022 * L, cheekPinch: 0.14, browSpread: 0.24, jawLipFlare: 0.17, ventralFlat: 0.44 },
    // Deep Binocular Orbit Notch (wide overhanging brow roof, deeply recessed eye socket!)
    { z: 0.26 * L, yCenter: 0.128 * L, halfWidth: 0.212 * L * wScale, halfHeightTop: 0.210 * L, halfHeightBottom: 0.128 * L, boxiness: 0.44, dorsalRidge: 0.024 * L * hornS, cheekPinch: 0.24, browSpread: 0.28, jawLipFlare: 0.15, ventralFlat: 0.54 },
    { z: 0.34 * L, yCenter: 0.124 * L, halfWidth: 0.184 * L * wScale, halfHeightTop: 0.198 * L, halfHeightBottom: 0.128 * L, boxiness: 0.42, dorsalRidge: 0.026 * L * hornS, cheekPinch: 0.24, browSpread: 0.20, jawLipFlare: 0.15, ventralFlat: 0.56 },
    // Antorbital Fenestra Cheek Hollow ahead of the eye
    { z: 0.44 * L, yCenter: 0.116 * L, halfWidth: 0.160 * L * wScale, halfHeightTop: 0.186 * L, halfHeightBottom: 0.132 * L, boxiness: 0.40, dorsalRidge: 0.029 * L * hornS, cheekPinch: 0.22, browSpread: 0.12, jawLipFlare: 0.17, ventralFlat: 0.58 },
    // Sinuous Scowling Maxillary Fang Belly (jawline dips over the giant bone-crushing fangs!)
    { z: 0.56 * L, yCenter: 0.108 * L, halfWidth: 0.154 * L * wScale, halfHeightTop: 0.175 * L, halfHeightBottom: 0.140 * L, boxiness: 0.40, dorsalRidge: 0.032 * L * hornS, cheekPinch: 0.15, browSpread: 0.06, jawLipFlare: 0.19, ventralFlat: 0.62 },
    { z: 0.68 * L, yCenter: 0.098 * L, halfWidth: 0.146 * L * wScale, halfHeightTop: 0.162 * L, halfHeightBottom: 0.130 * L, boxiness: 0.38, dorsalRidge: 0.027 * L * hornS, cheekPinch: 0.09, jawLipFlare: 0.16, ventralFlat: 0.60 },
    // Premaxillary Nostril Bridge
    { z: 0.79 * L, yCenter: 0.089 * L, halfWidth: 0.130 * L * wScale, halfHeightTop: 0.142 * L, halfHeightBottom: 0.116 * L, boxiness: 0.36, dorsalRidge: 0.018 * L, jawLipFlare: 0.13, ventralFlat: 0.56 },
    { z: 0.87 * L, yCenter: 0.080 * L, halfWidth: 0.112 * L * wScale, halfHeightTop: 0.124 * L, halfHeightBottom: 0.104 * L, boxiness: 0.36, dorsalRidge: 0.011 * L, jawLipFlare: 0.08, ventralFlat: 0.52 },
    // Heavy Squared-Off Tyrannosaurid Muzzle tapering cleanly to rounded tip (zero flat coin!)
    { z: 0.925 * L, yCenter: 0.073 * L, halfWidth: 0.088 * L * wScale, halfHeightTop: 0.100 * L, halfHeightBottom: 0.086 * L, boxiness: 0.32, ventralFlat: 0.44 },
    { z: 0.960 * L, yCenter: 0.065 * L, halfWidth: 0.056 * L * wScale, halfHeightTop: 0.064 * L, halfHeightBottom: 0.058 * L, boxiness: 0.22, ventralFlat: 0.28 },
    { z: 0.978 * L, yCenter: 0.060 * L, halfWidth: 0.024 * L * wScale, halfHeightTop: 0.028 * L, halfHeightBottom: 0.026 * L, boxiness: 0.12 },
    { z: 0.986 * L, yCenter: 0.058 * L, halfWidth: 0.007 * L * wScale, halfHeightTop: 0.009 * L, halfHeightBottom: 0.008 * L, boxiness: 0.04 },
  ];

  const craniumSculpt = (x: number, _y: number, z: number, _u: number, theta: number) => {
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const side = x >= 0 ? 1 : -1;
    const zn = z / L;
    let dx = 0;
    let dy = 0;

    // A. Continuous Sculpted Lacrimal & Postorbital Brow Horn Shelf emerging directly from skull roof!
    const browZ = Math.exp(-Math.pow((zn - 0.27) / 0.11, 2));
    const browAng = Math.exp(-Math.pow((cosT - 0.66) / 0.20, 2)) * Math.pow(Math.abs(sinT), 0.7);
    dx += side * 0.032 * L * wScale * Math.sqrt(hornS) * browZ * browAng;
    dy += 0.028 * L * Math.sqrt(hornS) * browZ * browAng;

    // B. Deep Concave Antorbital Fenestra Cheek Hollow ahead of the eye socket
    const fenestraZ = Math.exp(-Math.pow((zn - 0.44) / 0.095, 2));
    const fenestraAng = Math.exp(-Math.pow((cosT - 0.12) / 0.26, 2)) * Math.abs(sinT);
    dx -= side * 0.022 * L * wScale * fenestraZ * fenestraAng;

    // C. Deeply Sunken Orbital Socket Depression right beneath the overhanging brow
    const orbitZ = Math.exp(-Math.pow((zn - 0.285) / 0.055, 2));
    const orbitAng = Math.exp(-Math.pow((cosT - 0.18) / 0.22, 2)) * Math.abs(sinT);
    dx -= side * 0.024 * L * wScale * orbitZ * orbitAng;

    // D. Scalloped Fused Rugose Nasal Bridge Crest along dorsal snout midline
    const nasalZ = THREE.MathUtils.smoothstep(zn, 0.34, 0.46) * (1 - THREE.MathUtils.smoothstep(zn, 0.78, 0.88));
    const nasalMid = cosT > 0.78 ? Math.pow((cosT - 0.78) / 0.22, 1.6) : 0;
    const scallop = 0.55 + 0.45 * Math.sin(zn * 44.0);
    dy += 0.014 * L * Math.sqrt(hornS) * nasalZ * nasalMid * scallop;

    // E. Subtle Vertical Alveolar Tooth-Root Fluting along lower maxillary lip skirt
    const lipZ = THREE.MathUtils.smoothstep(zn, 0.30, 0.40) * (1 - THREE.MathUtils.smoothstep(zn, 0.82, 0.90));
    const lipAng = Math.exp(-Math.pow((cosT + 0.52) / 0.22, 2)) * Math.abs(sinT);
    const flute = Math.sin(zn * 68.0) * 0.5 + 0.5;
    dx += side * 0.006 * L * wScale * lipZ * lipAng * flute;

    // F. Prominent Rear Temporal / Jugal Cheekbone Muscle Boss (M. pterygoideus flare)
    const cheekZ = Math.exp(-Math.pow((zn - 0.10) / 0.085, 2));
    const cheekAng = Math.exp(-Math.pow((cosT + 0.34) / 0.26, 2)) * Math.abs(sinT);
    dx += side * 0.022 * L * wScale * cheekZ * cheekAng;

    return { dx, dy };
  };

  craniumHideParts.push(buildLoftedAnatomicalShell(upperStations, 28, craniumSculpt));

  // 2. Embedded Rugose Keratin Nasal Bosses, Tightly Integrated Brow Armor Plates & Sunken Predator Eyes
  const nasalBossCount = 7;
  for (let b = 0; b < nasalBossCount; b++) {
    const t = b / (nasalBossCount - 1);
    const bz = THREE.MathUtils.lerp(0.38 * L, 0.82 * L, t);
    const by = THREE.MathUtils.lerp(0.312 * L, 0.222 * L, t) - 0.018 * L;
    const br = L * (0.018 + (1 - Math.abs(t - 0.42)) * 0.013) * Math.sqrt(hornS);
    const boss = new THREE.ConeGeometry(br * 1.12, br * 1.22, 6);
    boss.scale(1.1, 0.52, 1.8);
    boss.rotateX(-0.26);
    boss.translate(0, by, bz);
    craniumKeratinParts.push(boss);
  }

  // Bilateral Swept-Back Armored Brow Caps, Deep Hooded Eyelids & Planar-UV Domed Amber Predator Eyes
  const eyeZ = 0.285 * L;
  const eyeY = 0.194 * L;
  const eyeX = 0.178 * L * wScale;

  for (const side of [-1, 1]) {
    // Tightly embedded low dark-keratin brow crest cap hugging the vertex-sculpted supraorbital ridge!
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.128 * L * wScale, 0.270 * L, 0.41 * L),
      new THREE.Vector3(side * 0.194 * L * wScale, 0.292 * L + 0.009 * L * hornS, 0.29 * L),
      new THREE.Vector3(side * 0.236 * L * wScale, 0.272 * L + 0.008 * L * hornS, 0.18 * L),
      new THREE.Vector3(side * 0.222 * L * wScale, 0.228 * L, 0.10 * L),
    ]);
    const browPlate = buildBishopTubeGeometry(browCurve, 10, 8, (u, theta) => {
      const env = Math.sin(Math.PI * THREE.MathUtils.clamp(u * 0.92 + 0.04, 0.04, 0.96));
      const flat = 1 + 0.45 * Math.cos(theta * 2);
      return L * (0.005 + 0.010 * env) * Math.sqrt(hornS) * flat;
    });
    craniumKeratinParts.push(browPlate);

    // Subtle embedded sub-orbital jugal keratin cheek ridge (no loose clay sausage!)
    const jugalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.182 * L * wScale, 0.088 * L, 0.30 * L),
      new THREE.Vector3(side * 0.238 * L * wScale, 0.075 * L, 0.18 * L),
      new THREE.Vector3(side * 0.232 * L * wScale, 0.086 * L, 0.09 * L),
    ]);
    const jugalPlate = buildBishopTubeGeometry(jugalCurve, 7, 7, (u) => {
      const env = Math.sin(Math.PI * THREE.MathUtils.clamp(u * 0.9 + 0.05, 0.05, 0.95));
      return L * (0.005 + 0.0075 * env) * Math.sqrt(hornS);
    });
    craniumKeratinParts.push(jugalPlate);

    // Deep Dark Orbital Socket Shadow Rim & Glossy Sclera Backing tucked under the brow
    const socketCavity = new THREE.SphereGeometry(0.040 * L, 12, 10);
    socketCavity.scale(0.54, 0.84, 1.05);
    socketCavity.rotateY(side * 0.92);
    socketCavity.translate(side * (eyeX - 0.006 * L), eyeY, eyeZ);
    pupilParts.push(socketCavity);

    // Fierce Scowling Hooded Upper & Lower Reptilian Eyelid Folds
    const upperLid = new THREE.TorusGeometry(0.031 * L, 0.0115 * L, 7, 14, Math.PI * 1.08);
    upperLid.rotateZ(side * 0.20);
    upperLid.rotateY(side * 0.94);
    upperLid.rotateX(-0.20);
    upperLid.translate(side * (eyeX + 0.006 * L), eyeY + 0.007 * L, eyeZ + 0.005 * L);
    craniumHideParts.push(upperLid);

    const lowerLid = new THREE.TorusGeometry(0.029 * L, 0.0085 * L, 6, 12, Math.PI * 1.02);
    lowerLid.rotateZ(Math.PI - side * 0.10);
    lowerLid.rotateY(side * 0.94);
    lowerLid.translate(side * (eyeX + 0.004 * L), eyeY - 0.006 * L, eyeZ + 0.005 * L);
    craniumHideParts.push(lowerLid);

    // Domed Planar-UV Golden-Amber Predator Iris + Vertical Slit Pupil oriented cleanly forward-outward!
    const irisCap = buildDomedIrisCapGeo(0.0245 * L, 0.011 * L, 16, 5);
    irisCap.rotateX(-0.04);
    irisCap.rotateY(side * 0.94);
    irisCap.translate(side * (eyeX + 0.009 * L), eyeY - 0.001 * L, eyeZ + 0.008 * L);
    eyeAmberParts.push(irisCap);

    // Recessed Slanted Reptilian Naris (Nostril) near snout tip
    const nostrilRim = new THREE.TorusGeometry(0.020 * L, 0.0072 * L, 7, 14);
    nostrilRim.scale(1.58, 0.70, 1.0);
    nostrilRim.rotateY(side * 1.16);
    nostrilRim.rotateZ(side * 0.18);
    nostrilRim.translate(side * 0.108 * L * wScale, 0.132 * L, 0.845 * L);
    craniumHideParts.push(nostrilRim);

    const nostrilHole = new THREE.SphereGeometry(0.016 * L, 8, 8);
    nostrilHole.scale(0.55, 0.62, 1.25);
    nostrilHole.translate(side * 0.104 * L * wScale, 0.132 * L, 0.845 * L);
    pupilParts.push(nostrilHole);
  }

  // Optional battle-scarred alpha snout slashes
  if (opts.scarWear > 0.25) {
    for (let sc = 0; sc < 2; sc++) {
      const scar = makeChamferedBoxGeo(0.11 * L * wScale, 0.008 * L, 0.014 * L, 0.003 * L, 1);
      scar.rotateY(0.45 + sc * 0.14);
      scar.rotateZ(-0.22);
      scar.translate((0.04 - sc * 0.05) * L, (0.232 - sc * 0.018) * L, (0.60 + sc * 0.11) * L);
      craniumKeratinParts.push(scar);
    }
  }

  // 3. Recessed Dark-Oxblood Ridged Upper Palate (tucked high INSIDE scaly maxillary lip!)
  const upperPalate = buildLoftedAnatomicalShell(
    [
      { z: 0.16 * L, yCenter: 0.036 * L, halfWidth: 0.146 * L * wScale, halfHeightTop: 0.018 * L, halfHeightBottom: 0.015 * L, boxiness: 0.28 },
      { z: 0.52 * L, yCenter: 0.024 * L, halfWidth: 0.100 * L * wScale, halfHeightTop: 0.016 * L, halfHeightBottom: 0.014 * L, boxiness: 0.26 },
      { z: 0.80 * L, yCenter: 0.016 * L, halfWidth: 0.068 * L * wScale, halfHeightTop: 0.013 * L, halfHeightBottom: 0.011 * L, boxiness: 0.22 },
      { z: 0.91 * L, yCenter: 0.014 * L, halfWidth: 0.034 * L * wScale, halfHeightTop: 0.010 * L, halfHeightBottom: 0.009 * L, boxiness: 0.16 },
    ],
    14,
    (_x, _y, z, _u, theta) => {
      // Subtle transverse palatal rugae ridges along the inner roof of the mouth
      const cosT = Math.cos(theta);
      if (cosT < -0.3) {
        return { dy: -0.003 * L * (Math.sin((z / L) * 58) * 0.5 + 0.5) * Math.abs(cosT) };
      }
      return undefined;
    },
  );
  upperGumParts.push(upperPalate);

  // 4 Closely-packed Premaxillary D-shaped front incisors rooted inside the upper snout lip
  for (let p = 0; p < 4; p++) {
    const u = (p - 1.5) / 1.5;
    const tx = u * 0.056 * L * wScale;
    const tz = 0.922 * L - Math.abs(u) * 0.018 * L;
    const tLen = 0.062 * L * toothS;
    const tooth = buildRecurvedToothGeo(tLen, 0.0105 * L * toothS, 0.012 * L, true);
    tooth.translate(tx, 0.008 * L, tz);
    upperToothParts.push(tooth);
  }

  // 11 Pairs of Lateral Maxillary "Banana" Fangs erupting straight from the scowling upper lip!
  const maxTeethPerSide = 11;
  for (const side of [-1, 1]) {
    for (let i = 0; i < maxTeethPerSide; i++) {
      const f = i / (maxTeethPerSide - 1);
      const tz = THREE.MathUtils.lerp(0.30 * L, 0.865 * L, f);
      const localHalfW =
        f < 0.25
          ? THREE.MathUtils.lerp(0.168, 0.132, f / 0.25)
          : THREE.MathUtils.lerp(0.132, 0.088, (f - 0.25) / 0.75);
      const tx = side * localHalfW * L * wScale;
      const lipWaveY = -0.012 * L * Math.sin(Math.PI * f);
      const ty = 0.018 * L + lipWaveY;

      const bellProfile = Math.sin(Math.PI * Math.pow(THREE.MathUtils.clamp(f * 0.90 + 0.08, 0.08, 0.96), 0.82));
      const cadence = i % 2 === 0 ? 1.07 : 0.85;
      const wearVar = 0.92 + 0.16 * hash01(`ut_${side}_${i}`, opts.seed);
      const tLen = L * (0.040 + 0.074 * bellProfile) * toothS * cadence * wearVar;
      const tRad = L * (0.0085 + 0.0098 * bellProfile) * toothS;
      const tooth = buildRecurvedToothGeo(tLen, tRad, tLen * 0.23, true);
      tooth.rotateZ(side * 0.045);
      tooth.translate(tx, ty, tz);
      upperToothParts.push(tooth);
    }
  }

  // ============================================================================
  // 4. Vertex-Sculpted Muscular Lower Mandible (`jaw_mandible_pivot`)
  // ============================================================================
  const jawHingeZ = 0.02 * L;
  const jawHingeY = -0.018 * L;

  const jawOuterHideParts: THREE.BufferGeometry[] = [];
  const jawVentralParts: THREE.BufferGeometry[] = [];
  const jawGumParts: THREE.BufferGeometry[] = [];
  const lowerToothParts: THREE.BufferGeometry[] = [];

  const lowerStations: AnatomicalCrossStation[] = [
    { z: -0.07 * L, yCenter: -0.018 * L, halfWidth: 0.205 * L * wScale, halfHeightTop: 0.068 * L, halfHeightBottom: 0.086 * L, boxiness: 0.34 },
    { z: 0.08 * L, yCenter: -0.046 * L, halfWidth: 0.238 * L * wScale, halfHeightTop: 0.086 * L, halfHeightBottom: 0.122 * L, boxiness: 0.44, jawLipFlare: 0.14 },
    { z: 0.24 * L, yCenter: -0.056 * L, halfWidth: 0.178 * L * wScale, halfHeightTop: 0.070 * L, halfHeightBottom: 0.104 * L, boxiness: 0.38, cheekPinch: 0.12 },
    { z: 0.44 * L, yCenter: -0.054 * L, halfWidth: 0.126 * L * wScale, halfHeightTop: 0.054 * L, halfHeightBottom: 0.078 * L, boxiness: 0.34, cheekPinch: 0.09 },
    { z: 0.68 * L, yCenter: -0.048 * L, halfWidth: 0.102 * L * wScale, halfHeightTop: 0.046 * L, halfHeightBottom: 0.068 * L, boxiness: 0.32 },
    { z: 0.84 * L, yCenter: -0.042 * L, halfWidth: 0.074 * L * wScale, halfHeightTop: 0.040 * L, halfHeightBottom: 0.060 * L, boxiness: 0.28 },
    { z: 0.895 * L, yCenter: -0.036 * L, halfWidth: 0.042 * L * wScale, halfHeightTop: 0.028 * L, halfHeightBottom: 0.038 * L, boxiness: 0.20 },
    { z: 0.918 * L, yCenter: -0.034 * L, halfWidth: 0.018 * L * wScale, halfHeightTop: 0.014 * L, halfHeightBottom: 0.018 * L, boxiness: 0.10 },
    { z: 0.926 * L, yCenter: -0.033 * L, halfWidth: 0.006 * L * wScale, halfHeightTop: 0.006 * L, halfHeightBottom: 0.007 * L, boxiness: 0.04 },
  ];

  const mandibleSculpt = (x: number, _y: number, z: number, _u: number, theta: number) => {
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const side = x >= 0 ? 1 : -1;
    const zn = z / L;
    let dx = 0;
    let dy = 0;

    // External mandibular fenestra hollow ahead of the muscular rear surangular jaw corner
    const fenZ = Math.exp(-Math.pow((zn - 0.26) / 0.09, 2));
    const fenAng = Math.exp(-Math.pow((cosT - 0.04) / 0.28, 2)) * Math.abs(sinT);
    dx -= side * 0.016 * L * wScale * fenZ * fenAng;

    // Heavy muscular M. pterygoideus lower-rear jaw swell
    const pterZ = Math.exp(-Math.pow((zn - 0.09) / 0.08, 2));
    const pterAng = Math.exp(-Math.pow((cosT + 0.45) / 0.32, 2)) * Math.abs(sinT);
    dx += side * 0.018 * L * wScale * pterZ * pterAng;
    dy -= 0.012 * L * pterZ * pterAng;

    return { dx, dy };
  };

  jawOuterHideParts.push(buildLoftedAnatomicalShell(lowerStations, 22, mandibleSculpt));

  // Counter-shaded ribbed ventral gular chin & throat pouch blending beneath the lower mandible
  const gularStations: AnatomicalCrossStation[] = [
    { z: -0.06 * L, yCenter: -0.078 * L, halfWidth: 0.17 * L * wScale, halfHeightTop: 0.042 * L, halfHeightBottom: 0.062 * L, boxiness: 0.16 },
    { z: 0.18 * L, yCenter: -0.098 * L, halfWidth: 0.155 * L * wScale, halfHeightTop: 0.045 * L, halfHeightBottom: 0.068 * L, boxiness: 0.18 },
    { z: 0.48 * L, yCenter: -0.088 * L, halfWidth: 0.095 * L * wScale, halfHeightTop: 0.032 * L, halfHeightBottom: 0.048 * L, boxiness: 0.16 },
    { z: 0.78 * L, yCenter: -0.072 * L, halfWidth: 0.056 * L * wScale, halfHeightTop: 0.024 * L, halfHeightBottom: 0.034 * L, boxiness: 0.14 },
  ];
  jawVentralParts.push(buildLoftedAnatomicalShell(gularStations, 14));

  // Recessed Dark-Oxblood Lower Oral Floor
  const lowerGum = buildLoftedAnatomicalShell(
    [
      { z: 0.20 * L, yCenter: -0.016 * L, halfWidth: 0.120 * L * wScale, halfHeightTop: 0.014 * L, halfHeightBottom: 0.014 * L, boxiness: 0.24 },
      { z: 0.56 * L, yCenter: -0.014 * L, halfWidth: 0.080 * L * wScale, halfHeightTop: 0.012 * L, halfHeightBottom: 0.012 * L, boxiness: 0.22 },
      { z: 0.84 * L, yCenter: -0.014 * L, halfWidth: 0.042 * L * wScale, halfHeightTop: 0.010 * L, halfHeightBottom: 0.010 * L, boxiness: 0.18 },
    ],
    12,
  );
  jawGumParts.push(lowerGum);

  // 11 Pairs of Lower Dentary Teeth (inset medially inside upper fangs for authentic overbite!)
  const dentTeethPerSide = 11;
  for (const side of [-1, 1]) {
    for (let i = 0; i < dentTeethPerSide; i++) {
      const f = i / (dentTeethPerSide - 1);
      const tz = THREE.MathUtils.lerp(0.28 * L, 0.835 * L, f);
      const localHalfW = THREE.MathUtils.lerp(0.124, 0.058, f);
      const tx = side * localHalfW * L * wScale;

      const bell = Math.sin(Math.PI * THREE.MathUtils.clamp(f * 0.88 + 0.1, 0.1, 0.95));
      const cadence = i % 2 === 1 ? 1.06 : 0.87;
      const wearVar = 0.9 + 0.18 * hash01(`lt_${side}_${i}`, opts.seed);
      const tLen = L * (0.032 + 0.052 * bell) * toothS * cadence * wearVar;
      const tRad = L * (0.0068 + 0.0068 * bell) * toothS;
      const tooth = buildRecurvedToothGeo(tLen, tRad, tLen * 0.19, false);
      tooth.rotateZ(-side * 0.04);
      tooth.translate(tx, -0.008 * L, tz);
      lowerToothParts.push(tooth);
    }
  }

  // S-Curved Muscular Tongue with median lingual sulcus groove along its dorsal center
  const tongueCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.018 * L, 0.16 * L),
    new THREE.Vector3(0, 0.007 * L, 0.42 * L),
    new THREE.Vector3(0, -0.002 * L, 0.64 * L),
    new THREE.Vector3(0, 0.009 * L, 0.77 * L),
  ]);
  const tongueGeo = buildBishopTubeGeometry(tongueCurve, 14, 12, (u, theta) => {
    const tipTaper = Math.pow(Math.max(0.08, 1 - u * 0.90), 0.58);
    const flat = 1 + 0.46 * Math.abs(Math.sin(theta));
    // Concave dorsal lingual groove along center top (cos(theta) near +1)
    const centerGroove = Math.cos(theta) > 0.6 ? 1 - 0.24 * Math.pow((Math.cos(theta) - 0.6) / 0.4, 2) : 1;
    return L * 0.035 * tipTaper * flat * centerGroove * wScale;
  });
  disposables.push(tongueGeo);
  const tongueMesh = new THREE.Mesh(tongueGeo, opts.oralGumMat);
  tongueMesh.name = 'trex_muscular_tongue';
  tongueMesh.castShadow = true;

  // Dynamic M. Adductor Mandibulae Inner Cheek Muscle Curtains (tucked deep INSIDE rear mouth corners!)
  const adductorUnitGeo = new THREE.CylinderGeometry(0.020 * L * wScale, 0.028 * L * wScale, 1.0, 10);
  adductorUnitGeo.scale(0.38, 1.0, 1.75);
  disposables.push(adductorUnitGeo);

  const adductorLeft = new THREE.Mesh(adductorUnitGeo, opts.oralGumMat);
  const adductorRight = new THREE.Mesh(adductorUnitGeo, opts.oralGumMat);
  adductorLeft.name = 'jaw_adductor_muscle_l';
  adductorRight.name = 'jaw_adductor_muscle_r';

  const ensure = (arr: THREE.BufferGeometry[]) =>
    arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.002, 0.002, 0.002);

  const craniumHideGeo = ensure(craniumHideParts);
  const craniumKeratinGeo = ensure(craniumKeratinParts);
  const upperGumGeo = ensure(upperGumParts);
  const upperToothGeo = ensure(upperToothParts);
  const eyeAmberGeo = ensure(eyeAmberParts);
  const pupilGeo = ensure(pupilParts);
  const jawOuterHideGeo = ensure(jawOuterHideParts);
  const jawVentralGeo = ensure(jawVentralParts);
  const jawGumGeo = ensure(jawGumParts);
  const lowerToothGeo = ensure(lowerToothParts);

  disposables.push(
    craniumHideGeo,
    craniumKeratinGeo,
    upperGumGeo,
    upperToothGeo,
    eyeAmberGeo,
    pupilGeo,
    jawOuterHideGeo,
    jawVentralGeo,
    jawGumGeo,
    lowerToothGeo,
  );

  // Assemble clean hierarchical groups
  const headRoot = new THREE.Group();
  headRoot.name = 'trex_head_assembly';

  const craniumTier = new THREE.Group();
  craniumTier.name = 'skull_cranium_tier';
  const craniumMesh = new THREE.Mesh(craniumHideGeo, opts.dorsalHideMat);
  craniumMesh.castShadow = true;
  craniumMesh.receiveShadow = true;
  const hornMesh = new THREE.Mesh(craniumKeratinGeo, opts.keratinHornMat);
  hornMesh.castShadow = true;
  const eyeMesh = new THREE.Mesh(eyeAmberGeo, opts.eyeIrisMat);
  const pupilMesh = new THREE.Mesh(pupilGeo, opts.pupilDarkMat);
  const upperGumMesh = new THREE.Mesh(upperGumGeo, opts.oralGumMat);
  craniumTier.add(craniumMesh, hornMesh, eyeMesh, pupilMesh, upperGumMesh);

  const dentitionTier = new THREE.Group();
  dentitionTier.name = 'skull_dentition_tier';
  const upperTeethMesh = new THREE.Mesh(upperToothGeo, opts.toothEnamelMat);
  upperTeethMesh.castShadow = true;
  dentitionTier.add(upperTeethMesh);

  const jawPivot = new THREE.Group();
  jawPivot.name = 'jaw_mandible_pivot';
  jawPivot.position.set(0, jawHingeY, jawHingeZ);

  const jawOuterMesh = new THREE.Mesh(jawOuterHideGeo, opts.dorsalHideMat);
  jawOuterMesh.castShadow = true;
  jawOuterMesh.receiveShadow = true;
  const jawSkinMesh = new THREE.Mesh(jawVentralGeo, opts.ventralSkinMat);
  jawSkinMesh.castShadow = true;
  jawSkinMesh.receiveShadow = true;
  const jawGumMesh = new THREE.Mesh(jawGumGeo, opts.oralGumMat);
  const lowerTeethMesh = new THREE.Mesh(lowerToothGeo, opts.toothEnamelMat);
  lowerTeethMesh.castShadow = true;
  jawPivot.add(jawOuterMesh, jawSkinMesh, jawGumMesh, lowerTeethMesh, tongueMesh);

  headRoot.add(craniumTier, dentitionTier, jawPivot, adductorLeft, adductorRight);

  // Scratch vectors for zero-GC live adductor muscle stretching
  const upperAnchor = new THREE.Vector3();
  const lowerLocal = new THREE.Vector3();
  const lowerInHead = new THREE.Vector3();
  const muscleDir = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  const applyJawAngleDeg = (deg: number, elapsedSec = 0) => {
    const clampedDeg = THREE.MathUtils.clamp(deg, 0, 56);
    const rad = THREE.MathUtils.degToRad(clampedDeg);
    jawPivot.rotation.x = rad;

    const roar01 = THREE.MathUtils.clamp((clampedDeg - 10) / 38, 0, 1);
    tongueMesh.rotation.x = -roar01 * 0.16 + Math.sin(elapsedSec * 9.5) * 0.025 * roar01;
    tongueMesh.rotation.y = Math.sin(elapsedSec * 4.2) * 0.05 * roar01;

    // Stretch bilateral M. adductor mandibulae muscle curtains deep inside rear mouth corners
    for (const [side, mesh] of [
      [-1, adductorLeft],
      [1, adductorRight],
    ] as const) {
      upperAnchor.set(side * 0.116 * L * wScale, 0.034 * L, 0.20 * L);
      lowerLocal.set(side * 0.114 * L * wScale, -0.026 * L, 0.19 * L);
      lowerInHead.copy(lowerLocal).applyEuler(jawPivot.rotation).add(jawPivot.position);

      muscleDir.subVectors(upperAnchor, lowerInHead);
      const len = Math.max(0.02, muscleDir.length());
      mesh.position.addVectors(upperAnchor, lowerInHead).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(yAxis, muscleDir.divideScalar(len));
      mesh.scale.set(1, len, 1);
    }
  };

  applyJawAngleDeg(opts.jawOpenDeg, 0);

  return {
    headRoot,
    craniumTier,
    jawPivot,
    dentitionTier,
    adductorLeft,
    adductorRight,
    tongueMesh,
    applyJawAngleDeg,
    disposables,
  };
}

/**
 * SUB-PART 1: Tyrannosaurus Rex Skull, Binocular Cranium & Articulated Serrated Jaw
 * Parent Main Object: `trex_creature_v2` (Procedural T-Rex)
 */
export const TREX_SKULL_JAW_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'trex_skull_jaw',
  shortLabel: 'T-Rex Skull & Jaw',
  name: 'Tyrannosaurus Rex Binocular Cranium, Keratin Brow Horns & Articulated Serrated Jaw',
  category: 'Creatures & Biomechanics',
  description:
    'Museum-sculpted Tyrannosaurus Rex head & skull module with 512px normal-mapped reptilian pebble & rosette scales, carved antorbital cheek hollows, integral swept lacrimal brow crests, domed radial amber slit-pupil eyes, 52 root-to-tip weathered enamel banana teeth, ridged palate, lingual-grooved tongue, and live stretching M. adductor mandibulae jaw muscles.',
  sliders: [
    { key: 'skullLengthM', label: 'Cranium Snout Length', min: 0.65, max: 1.55, step: 0.05, unit: 'm' },
    { key: 'snoutWidthRatio', label: 'Temporal & Jugal Breadth', min: 0.78, max: 1.3, step: 0.02, unit: '×' },
    { key: 'jawOpenDeg', label: 'Mandible Roar Angle', min: 0, max: 54, step: 1, unit: '°' },
    { key: 'hornBossScale', label: 'Brow Crests & Nasal Ridge', min: 0.45, max: 1.65, step: 0.05, unit: '×' },
    { key: 'toothScale', label: 'Maxillary Fang Scale', min: 0.65, max: 1.45, step: 0.05, unit: '×' },
    { key: 'displayStand', label: 'Museum Pedestal Mount', min: 0, max: 1, step: 1, unit: '' },
    { key: 'scarWear', label: 'Alpha Snout Battle Scars', min: 0, max: 1, step: 0.05, unit: '' },
  ],
  presets: [
    {
      id: 'trex_skull_apex_bull',
      label: 'Apex Bull Cranium',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_skull_jaw',
        presetId: 'trex_skull_apex_bull',
        name: 'Tyrannosaurus Rex Adult Bull Head & Museum Plinth',
        seed: 9501,
        geometryParams: {
          skullLengthM: 1.18,
          snoutWidthRatio: 1.04,
          jawOpenDeg: 24,
          hornBossScale: 1.1,
          toothScale: 1.05,
          displayStand: 1,
          scarWear: 0.2,
        },
        baseColor: '#4c553b',
        accentColor: '#e0a23b',
        roughness: 0.78,
        metalness: 0.04,
        clearcoat: 0.04,
        colliderStrategy: 'convex_hull',
        massKg: 340,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'trex_skull_roar_display',
      label: 'Bellowing Roar Display',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_skull_jaw',
        presetId: 'trex_skull_roar_display',
        name: 'Tyrannosaurus Rex 50° Full-Roar Adductor Study',
        seed: 9502,
        geometryParams: {
          skullLengthM: 1.32,
          snoutWidthRatio: 1.12,
          jawOpenDeg: 50,
          hornBossScale: 1.35,
          toothScale: 1.2,
          displayStand: 1,
          scarWear: 0.55,
        },
        baseColor: '#282c33',
        accentColor: '#f97316',
        roughness: 0.72,
        metalness: 0.06,
        clearcoat: 0.06,
        colliderStrategy: 'convex_hull',
        massKg: 410,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'trex_skull_fossil_bone',
      label: 'Fossilized Bone Specimen',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_skull_jaw',
        presetId: 'trex_skull_fossil_bone',
        name: 'Hell Creek Fossilized Tyrannosaur Cranium',
        seed: 9503,
        geometryParams: {
          skullLengthM: 1.12,
          snoutWidthRatio: 1.0,
          jawOpenDeg: 14,
          hornBossScale: 1.2,
          toothScale: 1.1,
          displayStand: 0,
          scarWear: 0.35,
        },
        baseColor: '#b9a686',
        accentColor: '#5c4b34',
        roughness: 0.84,
        metalness: 0.02,
        clearcoat: 0.02,
        colliderStrategy: 'convex_hull',
        massKg: 290,
        foleyProfile: 'stone_crunch',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const skullLengthM = THREE.MathUtils.clamp(g.skullLengthM ?? 1.18, 0.65, 1.55);
    const snoutWidthRatio = THREE.MathUtils.clamp(g.snoutWidthRatio ?? 1.04, 0.78, 1.3);
    const jawOpenDeg = THREE.MathUtils.clamp(g.jawOpenDeg ?? 24, 0, 54);
    const hornBossScale = THREE.MathUtils.clamp(g.hornBossScale ?? 1.1, 0.45, 1.65);
    const toothScale = THREE.MathUtils.clamp(g.toothScale ?? 1.05, 0.65, 1.45);
    const displayStand = Math.round(g.displayStand ?? 1) === 1;
    const scarWear = THREE.MathUtils.clamp(g.scarWear ?? 0.2, 0, 1);

    const disposables: Array<{ dispose: () => void }> = [];
    const baseHex = recipe.materialParams.baseColor || '#4c553b';
    const accentHex = recipe.materialParams.accentColor || '#e0a23b';
    const isFossil = recipe.presetId === 'trex_skull_fossil_bone';
    const isAlpha = recipe.presetId === 'trex_skull_roar_display';

    const texSuite = createTrexSkinTextureSuite({
      seed: recipe.seed,
      baseColorHex: baseHex,
      accentColorHex: accentHex,
      stripeIntensity: isFossil ? 0.35 : 0.88,
      isAlphaObsidian: isAlpha,
      isFossilBone: isFossil,
      disposables,
    });

    const baseCol = new THREE.Color(baseHex);
    const ventralCol = baseCol.clone().lerp(new THREE.Color('#ccb689'), 0.45);
    const keratinCol = isFossil
      ? baseCol.clone().multiplyScalar(0.75)
      : baseCol.clone().lerp(new THREE.Color('#191713'), 0.62);

    const dorsalHideMat = new THREE.MeshPhysicalMaterial({
      color: texSuite.dorsalMap ? 0xffffff : baseCol,
      map: texSuite.dorsalMap,
      normalMap: texSuite.dorsalNormalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughness: texSuite.roughnessMap ? 1.0 : (recipe.materialParams.roughness ?? 0.78),
      roughnessMap: texSuite.roughnessMap,
      metalness: 0.03,
      clearcoat: 0.04,
    });
    const ventralSkinMat = new THREE.MeshStandardMaterial({
      color: texSuite.ventralMap ? 0xffffff : ventralCol,
      map: texSuite.ventralMap,
      normalMap: texSuite.ventralNormalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.84,
      metalness: 0.02,
    });
    const keratinHornMat = new THREE.MeshPhysicalMaterial({
      color: keratinCol,
      normalMap: texSuite.dorsalNormalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.44,
      metalness: 0.06,
      clearcoat: 0.36,
    });
    const toothEnamelMat = new THREE.MeshPhysicalMaterial({
      color: texSuite.toothMap ? 0xffffff : 0xece3ca,
      map: texSuite.toothMap,
      roughness: 0.17,
      metalness: 0.04,
      clearcoat: 0.92,
    });
    const oralGumMat = new THREE.MeshPhysicalMaterial({
      color: isFossil ? 0x7b6a54 : 0x3b1219,
      roughness: isFossil ? 0.82 : 0.22,
      metalness: 0.02,
      clearcoat: isFossil ? 0.05 : 0.82,
    });
    const eyeIrisMat = new THREE.MeshPhysicalMaterial({
      color: texSuite.irisMap ? 0xffffff : new THREE.Color(accentHex),
      map: texSuite.irisMap,
      emissive: new THREE.Color(accentHex),
      emissiveMap: texSuite.irisMap,
      emissiveIntensity: isFossil ? 0.04 : 0.34,
      roughness: 0.05,
      clearcoat: 1.0,
    });
    const pupilDarkMat = new THREE.MeshStandardMaterial({
      color: 0x07080a,
      roughness: 0.24,
    });
    disposables.push(
      dorsalHideMat,
      ventralSkinMat,
      keratinHornMat,
      toothEnamelMat,
      oralGumMat,
      eyeIrisMat,
      pupilDarkMat,
    );

    const skull = buildTrexSkullAndJaw({
      skullLengthM,
      snoutWidthRatio,
      hornBossScale,
      toothScale,
      jawOpenDeg,
      scarWear,
      seed: recipe.seed,
      dorsalHideMat,
      ventralSkinMat,
      keratinHornMat,
      toothEnamelMat,
      oralGumMat,
      eyeIrisMat,
      pupilDarkMat,
    });
    disposables.push(...skull.disposables);

    const root = new THREE.Group();
    root.name = 'trex_skull_jaw_root';

    const headMountY = displayStand ? 0.44 + skullLengthM * 0.28 : skullLengthM * 0.26;
    skull.headRoot.position.set(0, headMountY, -skullLengthM * 0.42);
    root.add(skull.headRoot);

    if (displayStand) {
      const standParts: THREE.BufferGeometry[] = [];
      const brassParts: THREE.BufferGeometry[] = [];

      const plinth = makeChamferedBoxGeo(skullLengthM * 0.62, 0.08, skullLengthM * 0.78, 0.014, 1);
      plinth.translate(0, 0.04, 0);
      standParts.push(plinth);

      const post = new THREE.CylinderGeometry(0.036, 0.048, headMountY - 0.06, 14);
      post.translate(0, 0.08 + (headMountY - 0.06) * 0.5, -skullLengthM * 0.28);
      brassParts.push(post);

      const collar = new THREE.TorusGeometry(0.065, 0.014, 8, 18);
      collar.rotateX(Math.PI / 2);
      collar.translate(0, 0.09, -skullLengthM * 0.28);
      brassParts.push(collar);

      const standGeo = mergeStaticGeometries(standParts);
      const brassGeo = mergeStaticGeometries(brassParts);
      const standMat = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.34, metalness: 0.45 });
      const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89a42, roughness: 0.24, metalness: 0.88 });
      disposables.push(standGeo, brassGeo, standMat, brassMat);

      const standGroup = new THREE.Group();
      standGroup.name = 'skull_museum_pedestal';
      const sMesh = new THREE.Mesh(standGeo, standMat);
      sMesh.receiveShadow = true;
      sMesh.castShadow = true;
      const bMesh = new THREE.Mesh(brassGeo, brassMat);
      bMesh.castShadow = true;
      standGroup.add(sMesh, bMesh);
      root.add(standGroup);
    }

    const vrmAnchors: VrmAnchor[] = [
      {
        id: 'trex_skull_eye_gaze',
        role: 'look_target',
        position: [0, headMountY + skullLengthM * 0.16, skullLengthM * 0.52],
        rotationEuler: [0, 0, 0],
      },
    ];

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        skull.craniumTier.position.y = explodeM * 0.22;
        skull.dentitionTier.position.set(0, -explodeM * 0.1, explodeM * 0.2);
        skull.jawPivot.position.y = -0.018 * skullLengthM - explodeM * 0.24;
        const liveDeg = elapsed === 0 ? jawOpenDeg : jawOpenDeg + Math.sin(elapsed * 2.0) * 3.2;
        skull.applyJawAngleDeg(liveDeg, elapsed);
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const L = THREE.MathUtils.clamp(recipe.geometryParams.skullLengthM ?? 1.18, 0.65, 1.55);
    const W = THREE.MathUtils.clamp(recipe.geometryParams.snoutWidthRatio ?? 1.04, 0.78, 1.3);
    const jawRad = THREE.MathUtils.degToRad(recipe.geometryParams.jawOpenDeg ?? 24);
    return `
  const head = new THREE.Group();
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(${(0.42 * L * W).toFixed(3)}, ${(0.36 * L).toFixed(3)}, ${(0.95 * L).toFixed(3)}), primaryMat);
  cranium.position.set(0, ${(0.52 + 0.16 * L).toFixed(3)}, 0);
  head.add(cranium);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(${(0.32 * L * W).toFixed(3)}, ${(0.16 * L).toFixed(3)}, ${(0.88 * L).toFixed(3)}), secondaryMat);
  jaw.position.set(0, ${(0.52 - 0.06 * L).toFixed(3)}, ${(0.04 * L).toFixed(3)});
  jaw.rotation.x = ${jawRad.toFixed(4)};
  head.add(jaw);
  root.add(head);`;
  },
};
