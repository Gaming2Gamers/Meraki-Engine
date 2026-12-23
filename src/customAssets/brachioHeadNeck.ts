import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { buildBishopTubeGeometry, computeBishopFrames } from '../utils/geometryMath';
import { AnatomicalCrossStation, buildLoftedAnatomicalShell } from './trexSkullJaw';
import { createBrachioSkinTextureSuite } from './brachioTextures';
import { makeCustomRecipe } from './recipeHelper';
import { hash01 } from '../utils/hash';

export interface BrachioSkullRig {
  skullGroup: THREE.Group;
  jawPivot: THREE.Group;
  applyJawAngleDeg: (angleDeg: number, elapsedSec?: number) => void;
}

/**
 * Builds a watertight, positive-determinant tubular anatomical mesh along a 3D spline with an
 * EXPLICIT world-consistent dorsal/ventral frame (guaranteed ZERO 180° flip across vertical tangents!):
 * - `rightDir` stays anchored near `+X` (`cross(tangent, dorsalRef)`),
 * - `dorsalDir` (`theta = 0`, `v = 0` & `v = 1`) ALWAYS points toward the back/top of the neck or tail,
 * - `ventralDir` (`theta = PI`, `v = 0.5`) ALWAYS points toward the pale sandy throat/underside!
 */
export function buildOrientedAnatomicalTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (u: number, theta: number) => number,
  dorsalHint = new THREE.Vector3(0, 0.45, -0.89).normalize(),
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringStride = radialSegments + 1;
  const pts = curve.getSpacedPoints(tubularSegments);
  const tang = new THREE.Vector3();
  const right = new THREE.Vector3(1, 0, 0);
  const dorsal = new THREE.Vector3();
  const prevRight = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    if (i === 0) {
      tang.subVectors(pts[1], pts[0]).normalize();
    } else if (i === tubularSegments) {
      tang.subVectors(pts[i], pts[i - 1]).normalize();
    } else {
      tang.subVectors(pts[i + 1], pts[i - 1]).normalize();
    }

    // Build orthonormal (right, dorsal, tang) with det = +1 and right strictly anchored to +X!
    right.crossVectors(dorsalHint, tang);
    if (right.lengthSq() < 1e-5) {
      right.copy(prevRight);
    } else {
      right.normalize();
      if (right.dot(prevRight) < 0) right.negate();
    }
    prevRight.copy(right);
    dorsal.crossVectors(tang, right).normalize();
    // Ensure dorsal matches the desired dorsalHint hemisphere (never flips across inflection!)
    if (dorsal.dot(dorsalHint) < 0) {
      dorsal.negate();
      right.negate();
      prevRight.copy(right);
    }

    const center = pts[i];
    for (let j = 0; j <= radialSegments; j++) {
      const vFrac = j / radialSegments;
      const theta = vFrac * Math.PI * 2;
      const r = Math.max(0.004, radiusFn(u, theta));
      const c = Math.cos(theta);
      const s = Math.sin(theta);

      // Right-handed sweep: dorsal * cos(theta) + right * sin(theta)
      positions.push(
        center.x + (dorsal.x * c + right.x * s) * r,
        center.y + (dorsal.y * c + right.y * s) * r,
        center.z + (dorsal.z * c + right.z * s) * r,
      );
      uvs.push(u * 2.2, vFrac);
    }
  }

  // Outward CCW winding: since (tang x right) = +dorsal, (b - a) x (d - a) = +dorsal -> (a, b, d), (b, c, d)
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Watertight outward end-caps using UNSHARED rim vertices so flat caps NEVER bend or darken barrel normals!
  const startCenterIdx = positions.length / 3;
  positions.push(pts[0].x, pts[0].y, pts[0].z);
  uvs.push(0, 0.5);
  const startCapRingOffset = positions.length / 3;
  for (let j = 0; j <= radialSegments; j++) {
    const src = j * 3;
    positions.push(positions[src], positions[src + 1], positions[src + 2]);
    uvs.push(0, j / radialSegments);
  }
  for (let j = 0; j < radialSegments; j++) {
    indices.push(startCenterIdx, startCapRingOffset + j, startCapRingOffset + j + 1);
  }

  const endCenterIdx = positions.length / 3;
  const lastRingOffset = tubularSegments * ringStride;
  positions.push(pts[tubularSegments].x, pts[tubularSegments].y, pts[tubularSegments].z);
  uvs.push(2.2, 0.5);
  const endCapRingOffset = positions.length / 3;
  for (let j = 0; j <= radialSegments; j++) {
    const src = (lastRingOffset + j) * 3;
    positions.push(positions[src], positions[src + 1], positions[src + 2]);
    uvs.push(2.2, j / radialSegments);
  }
  for (let j = 0; j < radialSegments; j++) {
    indices.push(endCenterIdx, endCapRingOffset + j + 1, endCapRingOffset + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smoothly resamples coarse AnatomicalCrossStation profiles into a dense, silky-smooth Catmull-Rom
 * spline sequence so organic torsos, craniums, and mandibles render with zero flat polygonal planks!
 */
export function smoothResampleStations(
  stations: AnatomicalCrossStation[],
  targetCount: number,
): AnatomicalCrossStation[] {
  if (stations.length < 3 || targetCount <= stations.length) return stations;
  const n = stations.length;
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number) => {
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    );
  };
  const sampleField = (getter: (s: AnatomicalCrossStation) => number, u: number) => {
    const scaled = THREE.MathUtils.clamp(u, 0, 1) * (n - 1);
    const i1 = Math.min(n - 2, Math.floor(scaled));
    const t = scaled - i1;
    const i0 = Math.max(0, i1 - 1);
    const i2 = Math.min(n - 1, i1 + 1);
    const i3 = Math.min(n - 1, i1 + 2);
    return cr(getter(stations[i0]), getter(stations[i1]), getter(stations[i2]), getter(stations[i3]), t);
  };

  const out: AnatomicalCrossStation[] = [];
  for (let k = 0; k < targetCount; k++) {
    const u = k / (targetCount - 1);
    out.push({
      z: sampleField((s) => s.z, u),
      yCenter: sampleField((s) => s.yCenter, u),
      halfWidth: Math.max(0.008, sampleField((s) => s.halfWidth, u)),
      halfHeightTop: Math.max(0.008, sampleField((s) => s.halfHeightTop, u)),
      halfHeightBottom: Math.max(0.008, sampleField((s) => s.halfHeightBottom, u)),
      boxiness: THREE.MathUtils.clamp(sampleField((s) => s.boxiness ?? 0.25, u), 0.05, 0.65),
    });
  }
  return out;
}

/**
 * Builds the iconic Jurassic Park Brachiosaurus domed nasal-crest head & articulated grazing jaw!
 * Refined directly against the Prime 1 Studio closeup reference:
 * - Compact, noble, gentle herbivore face (shorter, fuller, rounder spatulate muzzle — never a narrow duck-bill!).
 * - Tall, smooth rounded bony nasal dome crest arching directly above the warm round eyes with recessed
 *   forward-facing elliptical nares sculpted high on the dome flanks.
 * - Warm expressive dark-hazel round-pupil eyes framed by thick crinkled circular elephantine eyelids.
 * - Full curved cheek & gentle smiling mandible that tucks the soft tongue cleanly inside when closed!
 */
export function buildBrachioSkullAndJaw(options: {
  headScale: number;
  seed: number;
  dorsalHideMat: THREE.Material;
  creviceMat: THREE.Material;
  toothMat: THREE.Material;
  mouthMat: THREE.Material;
  eyeIrisMat: THREE.Material;
  eyeCorneaMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): BrachioSkullRig {
  const {
    headScale,
    seed,
    dorsalHideMat,
    creviceMat,
    toothMat,
    mouthMat,
    eyeIrisMat,
    eyeCorneaMat,
    disposables,
  } = options;

  const S = headScale;
  const skullGroup = new THREE.Group();
  skullGroup.name = 'brachio_crested_head_group';

  // Local coordinates: (0,0,0) = occipital atlas junction, +Z = snout tip, +Y = nasal crest dome!
  // 1. Vertex-Sculpted Compact Noble Cranium + Seamless Tapered Occipital Neck-Sleeve + Dome-Closed Muzzle
  const craniumStations: AnatomicalCrossStation[] = [
    // Deeply tapered rear occipital sleeve tucked smoothly INSIDE the upper neck shaft (ZERO step/cliff!)
    { z: -0.22 * S, yCenter: -0.046 * S, halfWidth: 0.058 * S, halfHeightTop: 0.056 * S, halfHeightBottom: 0.052 * S, boxiness: 0.12 },
    // Tangential mid-occipital blend matching the upper neck cross-section flush
    { z: -0.11 * S, yCenter: -0.016 * S, halfWidth: 0.118 * S, halfHeightTop: 0.114 * S, halfHeightBottom: 0.098 * S, boxiness: 0.16 },
    // Smooth rear braincase swelling gently out of the nape & jaw throat
    { z: 0.02 * S, yCenter: 0.006 * S, halfWidth: 0.142 * S, halfHeightTop: 0.136 * S, halfHeightBottom: 0.098 * S, boxiness: 0.22 },
    // Orbital region: warm large eyes tucked directly beneath the rising high nasal dome!
    { z: 0.14 * S, yCenter: 0.036 * S, halfWidth: 0.134 * S, halfHeightTop: 0.172 * S, halfHeightBottom: 0.088 * S, boxiness: 0.28 },
    // ICONIC HIGH ARCHED NASAL CREST DOME PEAK (smooth rounded crown!)
    { z: 0.25 * S, yCenter: 0.048 * S, halfWidth: 0.114 * S, halfHeightTop: 0.194 * S, halfHeightBottom: 0.084 * S, boxiness: 0.30 },
    // Front face of the nasal dome (high elevated elliptical nostril arch!)
    { z: 0.33 * S, yCenter: 0.024 * S, halfWidth: 0.112 * S, halfHeightTop: 0.148 * S, halfHeightBottom: 0.074 * S, boxiness: 0.34 },
    // Smooth concave forehead bridge sloping gently into the broad blunt grazing muzzle!
    { z: 0.40 * S, yCenter: -0.012 * S, halfWidth: 0.118 * S, halfHeightTop: 0.084 * S, halfHeightBottom: 0.062 * S, boxiness: 0.40 },
    // Broad, deep, friendly rounded upper lip / grazing snout
    { z: 0.49 * S, yCenter: -0.018 * S, halfWidth: 0.112 * S, halfHeightTop: 0.072 * S, halfHeightBottom: 0.054 * S, boxiness: 0.42 },
    // Rounded anterior muzzle rim
    { z: 0.55 * S, yCenter: -0.022 * S, halfWidth: 0.086 * S, halfHeightTop: 0.052 * S, halfHeightBottom: 0.040 * S, boxiness: 0.34 },
    // Hemispherical nose dome closure (eliminates any flat vertical end-cap dot!)
    { z: 0.584 * S, yCenter: -0.024 * S, halfWidth: 0.044 * S, halfHeightTop: 0.028 * S, halfHeightBottom: 0.024 * S, boxiness: 0.20 },
    { z: 0.602 * S, yCenter: -0.025 * S, halfWidth: 0.009 * S, halfHeightTop: 0.008 * S, halfHeightBottom: 0.008 * S, boxiness: 0.10 },
  ];

  const smoothCraniumStations = smoothResampleStations(craniumStations, 26);
  const craniumGeo = buildLoftedAnatomicalShell(smoothCraniumStations, 28, (vx, vy, vz, u, theta) => {
    const z = vz / S;
    const absX = Math.abs(vx / S);
    const y = vy / S;
    const isTop = Math.cos(theta) > 0;
    const isSide = Math.abs(Math.sin(theta));
    let dx = 0;
    let dy = 0;

    // Smoothly narrow and lift the iconic rounded bony nasal arch crest (z in 0.14..0.36)
    if (isTop && z > 0.14 && z < 0.36) {
      const domeEnv = Math.sin(Math.PI * THREE.MathUtils.clamp((z - 0.14) / 0.22, 0, 1));
      const topPower = Math.pow(Math.max(0, Math.cos(theta)), 1.5);
      dx -= vx * 0.20 * domeEnv * topPower;
      dy += 0.022 * S * domeEnv * topPower;
    }

    // Gentle orbital socket recess at z ~ 0.14..0.22
    const orbitEnv =
      Math.exp(-Math.pow((z - 0.175) / 0.050, 2)) *
      Math.exp(-Math.pow((y - 0.054) / 0.048, 2)) *
      THREE.MathUtils.smoothstep(isSide, 0.55, 0.92);
    dx -= Math.sign(vx) * orbitEnv * 0.018 * S;

    // Sculpted elevated elliptical nostril (naris) recesses high on the front flanks of the nasal dome (z ~ 0.29)!
    const narisEnv =
      Math.exp(-Math.pow((z - 0.288) / 0.042, 2)) *
      Math.exp(-Math.pow((y - 0.136) / 0.042, 2)) *
      THREE.MathUtils.smoothstep(isSide, 0.42, 0.88);
    dx -= Math.sign(vx) * narisEnv * 0.024 * S;

    // Gentle smiling herbivore lip margin curve (matches Prime 1 closeup!)
    if (Math.cos(theta) < -0.25 && z > 0.20 && z < 0.54) {
      const smileEnv = Math.sin(Math.PI * THREE.MathUtils.clamp((z - 0.20) / 0.34, 0, 1));
      dy += smileEnv * 0.008 * S * (0.4 + 0.6 * isSide);
    }

    // Subtle organic hide folds
    const microFold = Math.sin(u * 22.0 + Math.sin(theta * 2) * 0.6) * 0.0022 * S;
    dx += Math.sign(vx) * microFold * (absX > 0.02 ? 1 : 0);

    return { dx, dy };
  });

  const uvAttr = craniumGeo.getAttribute('uv');
  if (uvAttr) {
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * 0.42, uvAttr.getY(i));
    }
    uvAttr.needsUpdate = true;
  }

  const hideExtras: THREE.BufferGeometry[] = [craniumGeo];
  const darkRecesses: THREE.BufferGeometry[] = [];
  const eyeBalls: THREE.BufferGeometry[] = [];
  const eyeCorneas: THREE.BufferGeometry[] = [];

  for (const side of [-1, 1]) {
    // Thick crinkled circular elephantine eyelid hood framing the warm gentle eye
    const eyePos = new THREE.Vector3(side * 0.118 * S, 0.056 * S, 0.175 * S);
    const lidGeo = new THREE.TorusGeometry(0.038 * S, 0.015 * S, 12, 22);
    lidGeo.scale(1.12, 0.94, 0.72);
    lidGeo.rotateY(side * (Math.PI * 0.5 - 0.22));
    lidGeo.rotateX(0.06);
    lidGeo.translate(eyePos.x + side * 0.002 * S, eyePos.y, eyePos.z);
    hideExtras.push(lidGeo);

    // Soft supraorbital brow ridge flowing into the nasal dome
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.122 * S, 0.090 * S, 0.115 * S),
      new THREE.Vector3(side * 0.126 * S, 0.100 * S, 0.180 * S),
      new THREE.Vector3(side * 0.106 * S, 0.096 * S, 0.240 * S),
    ]);
    const browGeo = buildBishopTubeGeometry(browCurve, 10, 12, (u) => {
      return Math.max(0.006 * S, 0.017 * S * Math.sin(Math.PI * THREE.MathUtils.clamp(u, 0.08, 0.92)));
    });
    hideExtras.push(browGeo);

    // Deep dark recessed elliptical nostril cavities carved cleanly into the nasal dome flanks!
    const narisCav = new THREE.SphereGeometry(0.020 * S, 10, 8);
    narisCav.scale(0.36, 0.85, 1.32);
    narisCav.rotateY(side * 0.20);
    narisCav.rotateX(-0.24);
    narisCav.translate(side * 0.068 * S, 0.136 * S, 0.288 * S);
    darkRecesses.push(narisCav);

    // Warm gentle herbivore eyeball (planar-projected front UV so round pupil faces outward cleanly!)
    const irisGeo = new THREE.SphereGeometry(0.032 * S, 16, 14);
    const iPos = irisGeo.getAttribute('position');
    const iUv = irisGeo.getAttribute('uv');
    const eyeRadius = 0.032 * S;
    for (let k = 0; k < iPos.count; k++) {
      const vx = iPos.getX(k);
      const vy = iPos.getY(k);
      iUv.setXY(k, 0.5 + (vx / (eyeRadius * 2.05)), 0.5 + (vy / (eyeRadius * 2.05)));
    }
    iUv.needsUpdate = true;
    irisGeo.rotateY(side * (Math.PI * 0.5 - 0.20));
    irisGeo.translate(eyePos.x + side * 0.003 * S, eyePos.y, eyePos.z + 0.004 * S);
    eyeBalls.push(irisGeo);

    const corneaGeo = new THREE.SphereGeometry(0.0335 * S, 14, 12);
    corneaGeo.scale(1.0, 1.0, 1.06);
    corneaGeo.rotateY(side * (Math.PI * 0.5 - 0.20));
    corneaGeo.translate(eyePos.x + side * 0.0035 * S, eyePos.y, eyePos.z + 0.0045 * S);
    eyeCorneas.push(corneaGeo);
  }

  const craniumMerged = mergeStaticGeometries(hideExtras);
  const darkRecessMerged = mergeStaticGeometries(darkRecesses);
  const irisMerged = mergeStaticGeometries(eyeBalls);
  const corneaMerged = mergeStaticGeometries(eyeCorneas);

  // Subtle recessed inner upper palate (tucked cleanly inside the upper lip so it never pokes out!)
  const upperPalate = new THREE.SphereGeometry(0.072 * S, 12, 8);
  upperPalate.scale(0.88, 0.22, 1.85);
  upperPalate.translate(0, -0.056 * S, 0.36 * S);

  const upperToothParts: THREE.BufferGeometry[] = [];
  const upperToothCount = 12;
  for (let i = 0; i < upperToothCount; i++) {
    const frac = i / (upperToothCount - 1);
    const ang = THREE.MathUtils.lerp(-Math.PI * 0.44, Math.PI * 0.44, frac);
    const tx = Math.sin(ang) * 0.088 * S;
    const tz = 0.41 * S + Math.cos(ang) * 0.125 * S;
    const tLen = (0.018 - Math.abs(frac - 0.5) * 0.008) * S * (0.9 + 0.2 * hash01(`btu_${i}`, seed));
    const tooth = new THREE.CylinderGeometry(0.0052 * S, 0.0036 * S, tLen, 6);
    tooth.scale(0.75, 1.0, 1.15);
    tooth.rotateX(0.14);
    tooth.translate(tx, -0.064 * S - tLen * 0.32, tz);
    upperToothParts.push(tooth);
  }
  const upperTeethMerged = mergeStaticGeometries(upperToothParts);

  disposables.push(craniumMerged, darkRecessMerged, irisMerged, corneaMerged, upperPalate, upperTeethMerged);

  const craniumMesh = new THREE.Mesh(craniumMerged, dorsalHideMat);
  craniumMesh.castShadow = true;
  craniumMesh.receiveShadow = true;

  const recessMesh = new THREE.Mesh(darkRecessMerged, creviceMat);
  const irisMesh = new THREE.Mesh(irisMerged, eyeIrisMat);
  const corneaMesh = new THREE.Mesh(corneaMerged, eyeCorneaMat);
  const palateMesh = new THREE.Mesh(upperPalate, mouthMat);
  const upperTeethMesh = new THREE.Mesh(upperTeethMerged, toothMat);

  skullGroup.add(craniumMesh, recessMesh, irisMesh, corneaMesh, palateMesh, upperTeethMesh);

  // 2. Articulated Gentle Curved Herbivore Mandible (Full Cheek & Soft Chin — Tongue Safely Nested Inside!)
  const jawPivot = new THREE.Group();
  jawPivot.name = 'brachio_jaw_pivot';
  jawPivot.position.set(0, -0.056 * S, 0.095 * S);

  const jawStations: AnatomicalCrossStation[] = [
    // Tapered rear mandible condyle tucked smoothly inside throat & cheek (ZERO jutting rear bar!)
    { z: -0.10 * S, yCenter: -0.008 * S, halfWidth: 0.062 * S, halfHeightTop: 0.028 * S, halfHeightBottom: 0.032 * S, boxiness: 0.16 },
    { z: 0.01 * S, yCenter: -0.015 * S, halfWidth: 0.104 * S, halfHeightTop: 0.038 * S, halfHeightBottom: 0.048 * S, boxiness: 0.24 },
    { z: 0.14 * S, yCenter: -0.018 * S, halfWidth: 0.104 * S, halfHeightTop: 0.036 * S, halfHeightBottom: 0.048 * S, boxiness: 0.30 },
    { z: 0.28 * S, yCenter: -0.017 * S, halfWidth: 0.098 * S, halfHeightTop: 0.034 * S, halfHeightBottom: 0.042 * S, boxiness: 0.36 },
    { z: 0.38 * S, yCenter: -0.015 * S, halfWidth: 0.088 * S, halfHeightTop: 0.032 * S, halfHeightBottom: 0.036 * S, boxiness: 0.38 },
    { z: 0.44 * S, yCenter: -0.013 * S, halfWidth: 0.060 * S, halfHeightTop: 0.025 * S, halfHeightBottom: 0.028 * S, boxiness: 0.30 },
    // Smooth hemispherical chin closure (zero flat tip dot!)
    { z: 0.468 * S, yCenter: -0.012 * S, halfWidth: 0.030 * S, halfHeightTop: 0.016 * S, halfHeightBottom: 0.018 * S, boxiness: 0.20 },
    { z: 0.482 * S, yCenter: -0.012 * S, halfWidth: 0.008 * S, halfHeightTop: 0.007 * S, halfHeightBottom: 0.007 * S, boxiness: 0.10 },
  ];
  const jawShellGeo = buildLoftedAnatomicalShell(smoothResampleStations(jawStations, 18), 22);
  const jUv = jawShellGeo.getAttribute('uv');
  if (jUv) {
    for (let i = 0; i < jUv.count; i++) {
      jUv.setXY(i, jUv.getX(i) * 0.4, jUv.getY(i));
    }
    jUv.needsUpdate = true;
  }

  // Soft inner tongue tucked safely inside the lower jaw cavity (never protrudes past closed lips!)
  const tongueCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.012 * S, 0.06 * S),
    new THREE.Vector3(0, -0.002 * S, 0.22 * S),
    new THREE.Vector3(0, -0.010 * S, 0.36 * S),
  ]);
  const tongueGeo = buildBishopTubeGeometry(tongueCurve, 8, 10, (u, theta) => {
    const w = 0.046 * S * Math.sin(Math.PI * THREE.MathUtils.clamp(u * 0.90 + 0.06, 0.06, 0.96));
    const flat = 1 - 0.50 * Math.cos(theta * 2);
    return Math.max(0.004 * S, w * flat);
  });

  const lowerToothParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const frac = i / 9;
    const ang = THREE.MathUtils.lerp(-Math.PI * 0.40, Math.PI * 0.40, frac);
    const tx = Math.sin(ang) * 0.074 * S;
    const tz = 0.31 * S + Math.cos(ang) * 0.112 * S;
    const tLen = 0.014 * S * (0.9 + 0.2 * hash01(`btl_${i}`, seed));
    const tooth = new THREE.CylinderGeometry(0.0034 * S, 0.0048 * S, tLen, 6);
    tooth.rotateX(-0.12);
    tooth.translate(tx, 0.010 * S + tLen * 0.32, tz);
    lowerToothParts.push(tooth);
  }
  const lowerTeethMerged = mergeStaticGeometries(lowerToothParts);

  disposables.push(jawShellGeo, tongueGeo, lowerTeethMerged);

  const jawMesh = new THREE.Mesh(jawShellGeo, dorsalHideMat);
  jawMesh.castShadow = true;
  jawMesh.receiveShadow = true;
  const tongueMesh = new THREE.Mesh(tongueGeo, mouthMat);
  const lowerTeethMesh = new THREE.Mesh(lowerTeethMerged, toothMat);
  jawPivot.add(jawMesh, tongueMesh, lowerTeethMesh);
  skullGroup.add(jawPivot);

  const applyJawAngleDeg = (angleDeg: number, elapsedSec = 0) => {
    const clamped = THREE.MathUtils.clamp(angleDeg, 0, 24);
    const chewShift = elapsedSec === 0 ? 0 : Math.sin(elapsedSec * 2.2) * 0.0025 * S;
    jawPivot.rotation.x = THREE.MathUtils.degToRad(clamped);
    jawPivot.position.x = chewShift;
  };
  applyJawAngleDeg(4, 0);

  return { skullGroup, jawPivot, applyJawAngleDeg };
}

/**
 * Builds the towering, sweeping 2-segment S-Curved Brachiosaurus Neck using world-consistent
 * dorsal/ventral frames so the warm parchment throat (`v = 0.5`) and mottled stone-grey nape (`v = 0`)
 * flow with ZERO twist or mid-neck color flip from chest all the way to the crested head!
 */
export function buildBrachioNeckAssembly(options: {
  neckLengthM: number;
  baseRadiusM: number;
  reachAngleDeg: number;
  neckTurn: number;
  seed: number;
  dorsalHideMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): {
  neckBasePivot: THREE.Group;
  neckUpperPivot: THREE.Group;
  headMountPosLocalToUpper: THREE.Vector3;
  headMountPitchRad: number;
  headMountYawRad: number;
} {
  const {
    neckLengthM,
    baseRadiusM,
    reachAngleDeg,
    neckTurn,
    dorsalHideMat,
    disposables,
  } = options;

  const L = neckLengthM;
  const reach01 = THREE.MathUtils.clamp(reachAngleDeg / 24, -1.0, 1.0);
  const turnX = THREE.MathUtils.clamp(neckTurn, -1.0, 1.0) * L * 0.16;

  // Classic Prime 1 Studio Jurassic Park Brachiosaurus towering S-curve flowing tangentially into the occiput!
  const fullCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.10 * L, -0.10 * L), // Deep seamless overlap inside high muscular shoulder withers
    new THREE.Vector3(turnX * 0.08, 0.16 * L, 0.16 * L - reach01 * 0.04 * L), // Steep muscular base launch
    new THREE.Vector3(turnX * 0.34, 0.45 * L + reach01 * 0.05 * L, 0.30 * L - reach01 * 0.09 * L), // Towering rising shaft
    new THREE.Vector3(turnX * 0.70, 0.74 * L + reach01 * 0.09 * L, 0.35 * L - reach01 * 0.10 * L), // Upper graceful arch
    new THREE.Vector3(turnX * 0.94, 0.91 * L + reach01 * 0.10 * L, 0.48 * L - reach01 * 0.05 * L), // Iconic forward swan hook
    new THREE.Vector3(turnX * 1.00, 0.945 * L + reach01 * 0.10 * L, 0.625 * L - reach01 * 0.02 * L), // Buried internal braincase core
  ]);

  const splitU = 0.52;
  const midJoint = fullCurve.getPoint(splitU);

  // Sturdy, graceful sauropod neck taper (buried smooth start -> full occipital contour -> smooth buried dome inside cranium!)
  const evalNeckRadius = (uGlobal: number, theta: number) => {
    const buriedBase =
      uGlobal < 0.09
        ? THREE.MathUtils.lerp(0.68, 1.0, THREE.MathUtils.smoothstep(uGlobal / 0.09, 0, 1))
        : 1.0;
    const baseFlare = Math.exp(-Math.pow((uGlobal - 0.07) / 0.25, 2)) * 0.34;
    const taper = THREE.MathUtils.lerp(1.0, 0.33, Math.pow(uGlobal, 0.82)) + baseFlare;
    // Stay full and organic right up to the occipital splice (u = 0.94), then dome-taper strictly INSIDE the braincase!
    const buriedTip =
      uGlobal > 0.935
        ? THREE.MathUtils.lerp(1.0, 0.38, Math.pow((uGlobal - 0.935) / 0.065, 1.6))
        : 1.0;
    const vertOval = 1 + 0.14 * Math.cos(theta * 2) * (1 - Math.max(0, (uGlobal - 0.78) / 0.22) * 0.65);
    const dorsalCrest = Math.cos(theta) > 0.4 ? 1 + 0.045 * Math.pow(Math.cos(theta), 3) * (1 - uGlobal * 0.5) : 1;
    const dewlapEnv = Math.sin(Math.PI * THREE.MathUtils.clamp(uGlobal * 1.04, 0.05, 0.92));
    const dewlap = Math.cos(theta) < -0.35 ? 1 + 0.085 * Math.abs(Math.cos(theta)) * dewlapEnv : 1;
    // Supple organic horizontal throat folds (silky subtle relief, zero harsh ribbing!)
    const ventralBias = 0.30 + 0.70 * Math.max(0, -Math.cos(theta));
    const skinRing = 1 + 0.009 * Math.sin(uGlobal * 48.0) * ventralBias * Math.sin(Math.PI * uGlobal);
    return Math.max(0.036, baseRadiusM * taper * buriedTip * vertOval * dorsalCrest * dewlap * skinRing * buriedBase);
  };

  // Explicit world-consistent dorsal hint (-Z/+Y = back/nape of neck; +Z/-Y = pale parchment throat!)
  const neckDorsalHint = new THREE.Vector3(0, 0.38, -0.925).normalize();

  // ONE continuous, seamless, high-resolution neck mesh from chest to internal braincase core (zero neck-skull step!)
  const continuousNeckGeo = buildOrientedAnatomicalTube(
    fullCurve,
    52,
    28,
    (uGlobal, theta) => evalNeckRadius(uGlobal, theta),
    neckDorsalHint,
  );

  // 1:1 isotropic leather grain UV scaling matching torso & tail
  const nUv = continuousNeckGeo.getAttribute('uv');
  if (nUv) {
    for (let i = 0; i < nUv.count; i++) {
      const uFrac = nUv.getX(i) / 2.2;
      nUv.setX(i, uFrac * 0.84);
    }
    nUv.needsUpdate = true;
  }

  disposables.push(continuousNeckGeo);

  const neckBasePivot = new THREE.Group();
  neckBasePivot.name = 'brachio_neck_base_pivot';

  const neckMesh = new THREE.Mesh(continuousNeckGeo, dorsalHideMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckBasePivot.add(neckMesh);

  const neckUpperPivot = new THREE.Group();
  neckUpperPivot.name = 'brachio_neck_upper_pivot';
  neckUpperPivot.position.copy(midJoint);
  neckBasePivot.add(neckUpperPivot);

  // Mount skull right at the tangential occipital splice (u = 0.945) so neck core plugs cleanly inside the cranium!
  const mountWorld = fullCurve.getPoint(0.945);
  const tipLocal = mountWorld.clone().sub(midJoint);
  const tipFrames = computeBishopFrames(fullCurve, 28);
  const tipTan = tipFrames[tipFrames.length - 1].tangent;
  const headMountYawRad = Math.atan2(tipTan.x, Math.max(0.05, tipTan.z)) * 0.72;
  const headMountPitchRad = THREE.MathUtils.degToRad(4 - reach01 * 8);

  return {
    neckBasePivot,
    neckUpperPivot,
    headMountPosLocalToUpper: tipLocal,
    headMountPitchRad,
    headMountYawRad,
  };
}

/**
 * STANDALONE SUB-PART: Brachiosaurus Domed-Crest Head & Sweeping Neck Assembly
 */
export const BRACHIO_HEAD_NECK_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'brachio_head_neck',
  shortLabel: 'Brachio Head & Neck',
  name: 'Brachiosaurus Domed-Crest Skull & Towering S-Neck Sub-Assembly',
  category: 'Creatures & Biomechanics',
  description:
    'Standalone Jurassic Park-inspired Brachiosaurus head & sweeping upper neck bust featuring the iconic high arched bony nasal crest dome, recessed forward-facing nares, broad blunt spatulate muzzle, warm round herbivore eyes with crinkled eyelids, articulated chewing jaw with peg teeth, and 512px cracked elephantine hide normal maps.',
  sliders: [
    { key: 'headScale', label: 'Head & Neck Scale', min: 0.75, max: 1.45, step: 0.05, unit: '×' },
    { key: 'neckLengthScale', label: 'Neck Shaft Length', min: 0.7, max: 1.35, step: 0.05, unit: '×' },
    { key: 'reachAngleDeg', label: 'Canopy Reach Angle', min: -16, max: 18, step: 1, unit: '°' },
    { key: 'neckTurn', label: 'Neck Graceful S-Turn', min: -1.0, max: 1.0, step: 0.05, unit: '' },
    { key: 'jawOpenDeg', label: 'Grazing Mouth Opening', min: 0, max: 22, step: 1, unit: '°' },
    { key: 'mottleIntensity', label: 'Hide Mottling Contrast', min: 0.2, max: 1.0, step: 0.05, unit: '' },
  ],
  presets: [
    {
      id: 'brachio_bust_jp',
      label: 'Jurassic Meadow Bust',
      recipe: makeCustomRecipe({
        customAssetId: 'brachio_head_neck',
        presetId: 'brachio_bust_jp',
        name: 'Brachiosaurus Domed-Crest Head & Neck Bust',
        seed: 9601,
        geometryParams: {
          headScale: 1.12,
          neckLengthScale: 1.0,
          reachAngleDeg: 6,
          neckTurn: 0.22,
          jawOpenDeg: 5,
          mottleIntensity: 0.68,
        },
        baseColor: '#736d5e',
        accentColor: '#cfc3a8',
        roughness: 0.80,
        metalness: 0.02,
        clearcoat: 0.03,
        colliderStrategy: 'convex_hull',
        massKg: 145,
        foleyProfile: 'soft_cloth',
      }),
    },
    {
      id: 'brachio_bust_canopy',
      label: 'Treetop Singing Call',
      recipe: makeCustomRecipe({
        customAssetId: 'brachio_head_neck',
        presetId: 'brachio_bust_canopy',
        name: 'Brachiosaurus High Canopy Grazing Call Bust',
        seed: 9603,
        geometryParams: {
          headScale: 1.05,
          neckLengthScale: 1.18,
          reachAngleDeg: 16,
          neckTurn: -0.32,
          jawOpenDeg: 14,
          mottleIntensity: 0.64,
        },
        baseColor: '#7d7057',
        accentColor: '#d8c9a8',
        roughness: 0.78,
        metalness: 0.02,
        clearcoat: 0.03,
        colliderStrategy: 'convex_hull',
        massKg: 155,
        foleyProfile: 'soft_cloth',
      }),
    },
    {
      id: 'brachio_bust_bull',
      label: 'Weathered Slate Bull',
      recipe: makeCustomRecipe({
        customAssetId: 'brachio_head_neck',
        presetId: 'brachio_bust_bull',
        name: 'Brachiosaurus Elder Slate Bull Cranium & Neck',
        seed: 9604,
        geometryParams: {
          headScale: 1.22,
          neckLengthScale: 0.94,
          reachAngleDeg: -4,
          neckTurn: 0.35,
          jawOpenDeg: 4,
          mottleIntensity: 0.86,
        },
        baseColor: '#585d59',
        accentColor: '#bdb7a7',
        roughness: 0.78,
        metalness: 0.03,
        clearcoat: 0.04,
        colliderStrategy: 'convex_hull',
        massKg: 172,
        foleyProfile: 'soft_cloth',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const headScale = THREE.MathUtils.clamp(g.headScale ?? 1.12, 0.75, 1.45);
    const neckLengthScale = THREE.MathUtils.clamp(g.neckLengthScale ?? 1.0, 0.7, 1.35);
    const reachAngleDeg = THREE.MathUtils.clamp(g.reachAngleDeg ?? 6, -16, 18);
    const jawOpenDeg = THREE.MathUtils.clamp(g.jawOpenDeg ?? 5, 0, 22);
    const neckTurn = THREE.MathUtils.clamp(g.neckTurn ?? 0.22, -1, 1);
    const mottleIntensity = THREE.MathUtils.clamp(g.mottleIntensity ?? 0.68, 0.2, 1.0);

    const disposables: Array<{ dispose: () => void }> = [];
    const baseHex = recipe.materialParams.baseColor || '#736d5e';
    const bellyHex = recipe.materialParams.accentColor || '#cfc3a8';
    const tex = createBrachioSkinTextureSuite({
      seed: recipe.seed,
      baseColorHex: baseHex,
      bellyColorHex: bellyHex,
      mottleIntensity,
      disposables,
    });

    const dorsalHideMat = new THREE.MeshPhysicalMaterial({
      color: tex.dorsalMap ? 0xffffff : new THREE.Color(baseHex),
      map: tex.dorsalMap,
      normalMap: tex.dorsalNormalMap,
      normalScale: new THREE.Vector2(0.50, 0.50),
      roughness: tex.roughnessMap ? 1.0 : 0.80,
      roughnessMap: tex.roughnessMap,
      metalness: 0.02,
      clearcoat: 0.03,
    });
    const creviceMat = new THREE.MeshStandardMaterial({ color: 0x1a1714, roughness: 0.94 });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.34, metalness: 0.04 });
    const mouthMat = new THREE.MeshPhysicalMaterial({ color: 0x7d454a, roughness: 0.46, clearcoat: 0.30 });
    const eyeIrisMat = new THREE.MeshPhysicalMaterial({
      color: tex.irisMap ? 0xffffff : 0x5c3e20,
      map: tex.irisMap,
      roughness: 0.09,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    const eyeCorneaMat = new THREE.MeshPhysicalMaterial({
      color: 0x050505,
      transparent: true,
      opacity: 0.06,
      roughness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    });
    disposables.push(dorsalHideMat, creviceMat, toothMat, mouthMat, eyeIrisMat, eyeCorneaMat);

    const root = new THREE.Group();
    root.name = 'brachio_head_neck_root';

    const neck = buildBrachioNeckAssembly({
      neckLengthM: 1.35 * headScale * neckLengthScale,
      baseRadiusM: 0.24 * headScale,
      reachAngleDeg,
      neckTurn,
      seed: recipe.seed,
      dorsalHideMat,
      disposables,
    });

    const skull = buildBrachioSkullAndJaw({
      headScale: 0.78 * headScale,
      seed: recipe.seed,
      dorsalHideMat,
      creviceMat,
      toothMat,
      mouthMat,
      eyeIrisMat,
      eyeCorneaMat,
      disposables,
    });
    skull.skullGroup.position.copy(neck.headMountPosLocalToUpper);
    skull.skullGroup.rotation.set(neck.headMountPitchRad, neck.headMountYawRad, 0);
    neck.neckUpperPivot.add(skull.skullGroup);
    root.add(neck.neckBasePivot);

    skull.applyJawAngleDeg(jawOpenDeg, 0);

    return {
      root,
      needsContinuousLoop: true,
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
      update: (_dt, elapsedSec, explodeM) => {
        const sway = elapsedSec === 0 ? 0 : Math.sin(elapsedSec * 0.9) * 0.045;
        neck.neckBasePivot.rotation.y = sway;
        neck.neckBasePivot.rotation.x = elapsedSec === 0 ? 0 : Math.cos(elapsedSec * 0.7) * 0.025;
        skull.skullGroup.rotation.set(
          neck.headMountPitchRad + (elapsedSec === 0 ? 0 : Math.cos(elapsedSec * 0.7 - 0.6) * 0.03),
          neck.headMountYawRad + (elapsedSec === 0 ? 0 : Math.sin(elapsedSec * 0.9 - 0.5) * 0.05),
          0,
        );
        skull.skullGroup.position.set(
          neck.headMountPosLocalToUpper.x,
          neck.headMountPosLocalToUpper.y + explodeM * 0.14,
          neck.headMountPosLocalToUpper.z + explodeM * 0.20,
        );
        const liveJaw = elapsedSec === 0 ? jawOpenDeg : THREE.MathUtils.clamp(jawOpenDeg + Math.sin(elapsedSec * 1.8) * 2.8, 0, 22);
        skull.applyJawAngleDeg(liveJaw, elapsedSec);
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const sc = THREE.MathUtils.clamp(recipe.geometryParams.headScale ?? 1.12, 0.75, 1.45);
    return `
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(${(0.11 * sc).toFixed(3)}, ${(0.22 * sc).toFixed(3)}, ${(1.35 * sc).toFixed(3)}, 16), primaryMat);
  neck.position.set(0, ${(0.68 * sc).toFixed(3)}, ${(0.25 * sc).toFixed(3)});
  neck.rotation.x = 0.28;
  root.add(neck);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(${(0.18 * sc).toFixed(3)}, ${(0.24 * sc).toFixed(3)}, ${(0.52 * sc).toFixed(3)}), primaryMat);
  skull.position.set(0, ${(1.32 * sc).toFixed(3)}, ${(0.64 * sc).toFixed(3)});
  root.add(skull);`;
  },
};
