import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import {
  alignObjectBetweenPoints,
  buildBishopTubeGeometry,
  computeBishopFrames,
  createMirroredGeometry,
  solveTwoBoneIK,
} from '../utils/geometryMath';
import { createTrexSkinTextureSuite } from './trexTextures';
import { hash01 } from '../utils/hash';
import { makeCustomRecipe } from './recipeHelper';
import { VrmAnchor } from '../types/recipe';

export interface TrexDigitigradeIkSolution {
  hip: THREE.Vector3;
  knee: THREE.Vector3;
  ankle: THREE.Vector3;
  footBall: THREE.Vector3;
  footGround: THREE.Vector3;
  footPitchRad: number;
  reachable: boolean;
}

const FORWARD_KNEE_POLE = new THREE.Vector3(0, 0.24, 1).normalize();

/**
 * Builds a sleek, curved, blade-tapered proto-feather plume along a Bishop spline
 * (replaces blocky boxes with authentic swept-back avian/Yutyrannus plumage!).
 */
export function buildCurvedPlumeFeatherGeo(
  lengthM: number,
  widthM: number,
  droopM: number,
  flareX = 0,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(flareX * 0.45, droopM * 0.45, -lengthM * 0.45),
    new THREE.Vector3(flareX, droopM, -lengthM),
  ]);
  return buildBishopTubeGeometry(curve, 6, 6, (u, theta) => {
    // Broad elliptical vane mid-shaft tapering to a sharp aerodynamic quill tip
    const profile = Math.sin(Math.pow(THREE.MathUtils.clamp(u * 0.92 + 0.05, 0.05, 0.98), 0.72) * Math.PI);
    const bladeFlat = 0.28 + 0.72 * Math.abs(Math.sin(theta));
    return Math.max(0.0018, widthM * (0.28 + 0.85 * profile) * bladeFlat * (1 - u * 0.32));
  });
}

/**
 * Pure, deterministic Analytical Theropod Digitigrade IK Solver.
 * Enforces authentic avian/tyrannosaurid Z-folded limb geometry:
 *   Hip (acetabulum) -> Forward Knee (+Z) -> Elevated Rear Ankle/Hock (-Z) -> Forward Toe Knuckle Ball (+Z) -> 3-Toed Pes!
 */
export function solveTrexDigitigradeLegIK(params: {
  hipPos: THREE.Vector3;
  footGroundTarget: THREE.Vector3;
  lenFemur: number;
  lenTibia: number;
  lenMetatarsus: number;
  footSoleHeightM: number;
  swingLift01?: number;
}): TrexDigitigradeIkSolution {
  const {
    hipPos,
    footGroundTarget,
    lenFemur,
    lenTibia,
    lenMetatarsus,
    footSoleHeightM,
    swingLift01 = 0,
  } = params;

  const lift = THREE.MathUtils.clamp(swingLift01, 0, 1);
  const footBall = new THREE.Vector3(
    footGroundTarget.x,
    footGroundTarget.y + footSoleHeightM,
    footGroundTarget.z,
  );

  // Dynamic arctometatarsus backward hock angle (~27° at stance, flexing steeper during aerial lift)
  const strideDeltaZ = footGroundTarget.z - hipPos.z;
  const metaTiltRad = THREE.MathUtils.clamp(0.47 + strideDeltaZ * 0.18 + lift * 0.22, 0.24, 0.78);

  // Elevated ankle (astragalus/calcaneum hock joint) sits UP and BACK (-Z) from the toe knuckle ball!
  const rawAnkle = new THREE.Vector3(
    footBall.x * 0.96 + hipPos.x * 0.04,
    footBall.y + Math.cos(metaTiltRad) * lenMetatarsus,
    footBall.z - Math.sin(metaTiltRad) * lenMetatarsus,
  );

  // Exact law-of-cosines 2-bone IK from hip -> forward knee -> rear ankle
  const twoBone = solveTwoBoneIK(hipPos, rawAnkle, lenFemur, lenTibia, FORWARD_KNEE_POLE);

  // Re-anchor footBall if ankle was clamped at extreme reach so metatarsus length never stretches
  const actualAnkle = twoBone.foot;
  const actualFootBall = twoBone.reachable
    ? footBall
    : new THREE.Vector3(
        footBall.x,
        actualAnkle.y - Math.cos(metaTiltRad) * lenMetatarsus,
        actualAnkle.z + Math.sin(metaTiltRad) * lenMetatarsus,
      );

  const footPitchRad = lift * 0.36;

  return {
    hip: hipPos.clone(),
    knee: twoBone.knee,
    ankle: actualAnkle,
    footBall: actualFootBall,
    footGround: new THREE.Vector3(
      actualFootBall.x,
      actualFootBall.y - footSoleHeightM,
      actualFootBall.z,
    ),
    footPitchRad,
    reachable: twoBone.reachable,
  };
}

type LimbSculptFn = (
  x: number,
  y: number,
  z: number,
  u: number,
  theta: number,
) => { dx?: number; dy?: number; dz?: number } | void;

/**
 * Builds a Y-up unit-length (y in -0.5..+0.5) anatomically sculpted limb muscle segment
 * with optional fore/aft muscle-belly asymmetry and continuous 3D vertex relief sculpting
 * (quadriceps ridge, lateral vastus bulge, hamstring groove, dual-head gastrocnemius calf,
 * and posterior Achilles tendon furrow). Guarantees strictly outward normals & watertight caps.
 */
function buildSculptedLimbSegmentGeo(
  stations: Array<{
    u: number; // 0 = proximal joint (y=-0.5), 1 = distal joint (y=+0.5)
    rx: number; // lateral half-width
    rzFront: number; // anterior (+Z) half-depth
    rzBack: number; // posterior (-Z) half-depth
    offsetZ?: number;
  }>,
  radialSegments = 18,
  sculptFn?: LimbSculptFn,
): THREE.BufferGeometry {
  const nSt = stations.length;
  const ringStride = radialSegments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalPt = (st: (typeof stations)[number], theta: number): [number, number, number] => {
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const sx = Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.88);
    const sz = Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.88);
    const rz = sz >= 0 ? st.rzFront : st.rzBack;
    let x = sx * st.rx;
    let y = st.u - 0.5;
    let z = (st.offsetZ ?? 0) + sz * rz;

    if (sculptFn) {
      const d = sculptFn(x, y, z, st.u, theta);
      if (d) {
        if (d.dx) x += d.dx;
        if (d.dy) y += d.dy;
        if (d.dz) z += d.dz;
      }
    }
    return [x, y, z];
  };

  for (let i = 0; i < nSt; i++) {
    const st = stations[i];
    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const [x, y, z] = evalPt(st, theta);
      positions.push(x, y, z);
      // Map limb circumference cleanly inside the rich mottled dorsal/flank band (avoiding pale belly v=0.5!)
      const vDorsal = Math.sin(v * Math.PI) * 0.26;
      uvs.push(st.u * 0.85, vDorsal);
    }
  }

  // Verify outward radial winding on every side quad
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pD = new THREE.Vector3();
  const eAB = new THREE.Vector3();
  const eAD = new THREE.Vector3();
  const triN = new THREE.Vector3();
  const radOut = new THREE.Vector3();

  for (let i = 0; i < nSt - 1; i++) {
    const midY = 0.5 * (stations[i].u + stations[i + 1].u) - 0.5;
    const midZ = 0.5 * ((stations[i].offsetZ ?? 0) + (stations[i + 1].offsetZ ?? 0));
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

  // Watertight outward-checked end caps
  const emitCap = (stIdx: number, outYSign: 1 | -1) => {
    const st = stations[stIdx];
    const centerIdx = positions.length / 3;
    positions.push(0, st.u - 0.5, st.offsetZ ?? 0);
    uvs.push(0.5, 0.5);

    const ringBase = positions.length / 3;
    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const [x, y, z] = evalPt(st, theta);
      positions.push(x, y, z);
      uvs.push(0.5 + Math.sin(theta) * 0.5, 0.5 + Math.cos(theta) * 0.5);
    }

    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const outN = new THREE.Vector3(0, outYSign, 0);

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

  emitCap(0, -1);
  emitCap(nSt - 1, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the canonical RIGHT (side = -1) Heavy Tridactyl 3-Toed Pes with arched gripping phalanges,
 * overlapping dark keratin avian dorsal toe scutes, and wicked keeled sickle talons grounded evenly
 * at `y = -footSoleHeightM`. For the LEFT foot (side = +1), mirror via `createMirroredGeometry(...)`.
 */
export function buildCanonicalRightPesGeometries(options: {
  legScale: number;
  talonScale: number;
  toeSplayDeg: number;
  footSoleHeightM: number;
}): { skinGeo: THREE.BufferGeometry; talonGeo: THREE.BufferGeometry } {
  const { legScale: S, talonScale, toeSplayDeg, footSoleHeightM } = options;
  const splayRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(toeSplayDeg, 14, 40));

  const skinParts: THREE.BufferGeometry[] = [];
  const talonParts: THREE.BufferGeometry[] = [];

  // Broad muscular metatarsophalangeal heel cushion pad sitting flush at -footSoleHeightM
  const heelPad = new THREE.SphereGeometry(0.084 * S, 12, 10);
  heelPad.scale(1.26, (footSoleHeightM * 0.98) / (0.084 * S), 1.34);
  heelPad.translate(0, -footSoleHeightM * 0.03, -0.025 * S);
  skinParts.push(heelPad);

  // Canonical Right Leg at X < 0: Medial (+X) = Digit II, Central = Digit III, Lateral (-X) = Digit IV
  const digits: Array<{ yaw: number; len: number; width: number; clawLen: number }> = [
    { yaw: splayRad * 0.96, len: 0.258 * S, width: 0.048 * S, clawLen: 0.122 * S * talonScale },  // Medial Digit II
    { yaw: 0, len: 0.352 * S, width: 0.056 * S, clawLen: 0.144 * S * talonScale },               // Central Digit III
    { yaw: -splayRad * 1.06, len: 0.248 * S, width: 0.046 * S, clawLen: 0.108 * S * talonScale }, // Lateral Digit IV
  ];

  for (const d of digits) {
    const dirX = Math.sin(d.yaw);
    const dirZ = Math.cos(d.yaw);

    // 3 arched gripping phalanx toe knuckles + layered dorsal avian keratin scute armor!
    for (let ph = 0; ph < 3; ph++) {
      const f = (ph + 0.55) / 3.0;
      const dist = f * d.len;
      const padR = d.width * (1.08 - ph * 0.16);
      const padH = footSoleHeightM * (0.96 - ph * 0.12);
      // Middle phalanx arches gently upward for muscular gripping weight while proximal & distal grip floor!
      const archLift = ph === 1 ? 0.008 * S : 0;

      const pad = new THREE.CapsuleGeometry(padR, d.len * 0.28, 5, 10);
      pad.rotateX(Math.PI / 2);
      pad.scale(1.02, padH / padR, 1.0);
      pad.rotateY(d.yaw);
      pad.translate(dirX * dist, -footSoleHeightM + padH + archLift, dirZ * dist);
      skinParts.push(pad);

      // Curved overlapping avian toe scute armor cap atop each phalanx knuckle!
      const scuteCap = makeChamferedBoxGeo(padR * 1.38, padH * 0.34, d.len * 0.27, padH * 0.09, 1);
      scuteCap.rotateX(0.20);
      scuteCap.rotateY(d.yaw);
      scuteCap.translate(dirX * dist, -footSoleHeightM + padH * 1.66 + archLift, dirZ * dist);
      talonParts.push(scuteCap);
    }

    // Wicked recurved laterally-compressed keeled sickle ungual talon gripping floor at `y = -footSoleHeightM`
    const clawBaseZ = d.len * 0.94;
    const clawBaseY = -footSoleHeightM + footSoleHeightM * 0.64;
    const clawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, clawBaseY, clawBaseZ),
      new THREE.Vector3(0, clawBaseY + 0.022 * S, clawBaseZ + d.clawLen * 0.44),
      new THREE.Vector3(0, -footSoleHeightM + 0.005 * S, clawBaseZ + d.clawLen),
    ]);
    const clawGeo = buildBishopTubeGeometry(clawCurve, 8, 8, (u, theta) => {
      const taper = Math.pow(Math.max(0.022, 1 - u * 0.97), 0.68);
      const bladeKeel = (0.78 + 0.42 * Math.abs(Math.cos(theta))) * (1 + 0.16 * Math.cos(theta));
      return d.width * 0.72 * taper * bladeKeel;
    });
    clawGeo.rotateY(d.yaw);
    talonParts.push(clawGeo);
  }

  return {
    skinGeo: mergeStaticGeometries(skinParts),
    talonGeo: mergeStaticGeometries(talonParts),
  };
}

export interface TrexHindlimbRig {
  side: -1 | 1;
  rootGroup: THREE.Group;
  thighMesh: THREE.Mesh;
  shinMesh: THREE.Mesh;
  metatarsusMesh: THREE.Mesh;
  kneeCapMesh: THREE.Mesh;
  ankleHockMesh: THREE.Mesh;
  pesPivot: THREE.Group;
  lenFemur: number;
  lenTibia: number;
  lenMetatarsus: number;
  footSoleHeightM: number;
  updatePose: (hipPos: THREE.Vector3, footGroundTarget: THREE.Vector3, swingLift01?: number) => TrexDigitigradeIkSolution;
}

/**
 * Builds a paired or single Digitigrade Theropod Hindlimb Rig with safe `createMirroredGeometry`
 * left/right symmetry, vertex-sculpted quadriceps/hamstring/caudofemoralis thighs, dual-head
 * gastrocnemius calves & Achilles tendons, dark avian-scutella plated arctometatarsus with
 * raised medial hallux dewclaw, and arched 3-toed taloned pes!
 */
export function buildTrexHindlimbPairRigs(options: {
  legScale: number;
  muscleBulk: number;
  talonScale: number;
  toeSplayDeg: number;
  sides: ReadonlyArray<-1 | 1>;
  dorsalHideMat: THREE.Material;
  scuteLegMat: THREE.Material;
  keratinClawMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): TrexHindlimbRig[] {
  const {
    legScale: S,
    muscleBulk,
    talonScale,
    toeSplayDeg,
    sides,
    dorsalHideMat,
    scuteLegMat,
    keratinClawMat,
    disposables,
  } = options;

  const bulk = THREE.MathUtils.clamp(muscleBulk, 0.7, 1.45);
  const lenFemur = 0.56 * S;
  const lenTibia = 0.62 * S;
  const lenMetatarsus = 0.36 * S;
  const footSoleHeightM = 0.062 * S;

  // 1. Vertex-Sculpted Asymmetric Femur Thigh:
  //    Rounded proximal hip dome + anterior quadriceps ridge + lateral vastus bulge + hamstring groove!
  const femurGeo = buildSculptedLimbSegmentGeo(
    [
      { u: -0.14, rx: 0.035 * S * bulk, rzFront: 0.045 * S * bulk, rzBack: 0.065 * S * bulk, offsetZ: -0.02 * S },
      { u: -0.05, rx: 0.115 * S * bulk, rzFront: 0.145 * S * bulk, rzBack: 0.195 * S * bulk, offsetZ: -0.02 * S },
      { u: 0.08, rx: 0.165 * S * bulk, rzFront: 0.196 * S * bulk, rzBack: 0.258 * S * bulk, offsetZ: -0.018 * S },
      { u: 0.30, rx: 0.174 * S * bulk, rzFront: 0.205 * S * bulk, rzBack: 0.254 * S * bulk, offsetZ: -0.012 * S },
      { u: 0.54, rx: 0.146 * S * bulk, rzFront: 0.175 * S * bulk, rzBack: 0.196 * S * bulk, offsetZ: -0.004 * S },
      { u: 0.78, rx: 0.112 * S * bulk, rzFront: 0.138 * S * bulk, rzBack: 0.132 * S * bulk, offsetZ: 0.006 * S },
      { u: 0.94, rx: 0.088 * S * bulk, rzFront: 0.106 * S * bulk, rzBack: 0.095 * S * bulk, offsetZ: 0.004 * S },
      { u: 1.04, rx: 0.072 * S * bulk, rzFront: 0.084 * S * bulk, rzBack: 0.078 * S * bulk, offsetZ: 0 },
      { u: 1.09, rx: 0.028 * S * bulk, rzFront: 0.034 * S * bulk, rzBack: 0.032 * S * bulk, offsetZ: 0 },
    ],
    22,
    (x, _y, _z, u, theta) => {
      const endFade = THREE.MathUtils.smoothstep(u, -0.04, 0.14) * (1 - THREE.MathUtils.smoothstep(u, 0.84, 1.02));
      if (endFade <= 0.001) return undefined;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const side = x >= 0 ? 1 : -1;
      let dx = 0;
      let dz = 0;

      // Anterior quadriceps (M. femorotibialis) sweeping forward ridge
      const quadBell = Math.exp(-Math.pow((cosT - 0.84) / 0.26, 2));
      dz += 0.018 * S * bulk * quadBell * endFade;

      // Lateral vastus bulge & iliotibialis/hamstring muscular separation furrow
      const vastusBell = Math.exp(-Math.pow((cosT - 0.28) / 0.24, 2)) * Math.abs(sinT);
      const hamGroove = Math.exp(-Math.pow((cosT + 0.24) / 0.18, 2)) * Math.abs(sinT);
      dx += side * (0.014 * vastusBell - 0.015 * hamGroove) * S * bulk * endFade;

      // Heavy caudofemoralis posterior sweep at upper-mid thigh
      const caudoU = Math.exp(-Math.pow((u - 0.26) / 0.24, 2));
      const caudoBell = Math.exp(-Math.pow((cosT + 0.85) / 0.30, 2));
      dz -= 0.020 * S * bulk * caudoU * caudoBell * endFade;

      return { dx, dz };
    },
  );

  // 2. Vertex-Sculpted Tibia Drumstick Calf:
  //    Dual-head gastrocnemius belly + anterior tibial crest + lean posterior Achilles tendon groove!
  const tibiaGeo = buildSculptedLimbSegmentGeo(
    [
      { u: -0.08, rx: 0.032 * S * bulk, rzFront: 0.038 * S * bulk, rzBack: 0.036 * S * bulk },
      { u: 0.0, rx: 0.086 * S * bulk, rzFront: 0.104 * S * bulk, rzBack: 0.098 * S * bulk },
      { u: 0.20, rx: 0.114 * S * bulk, rzFront: 0.126 * S * bulk, rzBack: 0.158 * S * bulk },
      { u: 0.42, rx: 0.094 * S * bulk, rzFront: 0.105 * S * bulk, rzBack: 0.132 * S * bulk },
      { u: 0.66, rx: 0.066 * S * bulk, rzFront: 0.078 * S * bulk, rzBack: 0.082 * S * bulk },
      { u: 0.88, rx: 0.052 * S, rzFront: 0.064 * S, rzBack: 0.062 * S },
      { u: 1.02, rx: 0.044 * S, rzFront: 0.052 * S, rzBack: 0.052 * S },
      { u: 1.07, rx: 0.020 * S, rzFront: 0.024 * S, rzBack: 0.024 * S },
    ],
    20,
    (x, _y, _z, u, theta) => {
      const endFade = THREE.MathUtils.smoothstep(u, -0.01, 0.12) * (1 - THREE.MathUtils.smoothstep(u, 0.88, 1.02));
      if (endFade <= 0.001) return undefined;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const side = x >= 0 ? 1 : -1;
      let dx = 0;
      let dz = 0;

      // Dual-head gastrocnemius calf bellies with subtle midline sulcus
      const calfU = Math.exp(-Math.pow((u - 0.28) / 0.22, 2));
      const calfSides = Math.exp(-Math.pow((cosT + 0.58) / 0.28, 2)) * Math.abs(sinT);
      const calfMidGroove = cosT < -0.82 ? Math.pow((-cosT - 0.82) / 0.18, 1.5) : 0;
      dx += side * 0.012 * S * bulk * calfU * calfSides * endFade;
      dz += 0.008 * S * bulk * calfU * calfMidGroove * endFade;

      // Lean posterior Achilles tendon pinch above the ankle hock
      const achillesU = Math.exp(-Math.pow((u - 0.74) / 0.16, 2));
      const achillesSidePinch = Math.exp(-Math.pow((cosT + 0.34) / 0.22, 2)) * Math.abs(sinT);
      dx -= side * 0.010 * S * bulk * achillesU * achillesSidePinch * endFade;

      // Crisp anterior cnemial tibial crest ridge
      const shinCrest = cosT > 0.72 ? Math.pow((cosT - 0.72) / 0.28, 1.8) : 0;
      dz += 0.010 * S * bulk * shinCrest * endFade;

      return { dx, dz };
    },
  );

  // 3. Dark Avian-Scutella Plated Arctometatarsus + Raised Medial Hallux Dewclaw (Digit I!)
  const metaRightSkinParts: THREE.BufferGeometry[] = [];
  const metaRightClawParts: THREE.BufferGeometry[] = [];

  const metaCore = buildSculptedLimbSegmentGeo(
    [
      { u: 0.0, rx: 0.054 * S, rzFront: 0.064 * S, rzBack: 0.062 * S },
      { u: 0.36, rx: 0.044 * S, rzFront: 0.054 * S, rzBack: 0.050 * S },
      { u: 0.78, rx: 0.052 * S, rzFront: 0.062 * S, rzBack: 0.054 * S },
      { u: 1.0, rx: 0.064 * S, rzFront: 0.072 * S, rzBack: 0.064 * S },
    ],
    16,
  );
  metaRightSkinParts.push(metaCore);

  // Raised vestigial Hallux Dewclaw pad & sharp recurved dark-keratin spur on medial (+X) rear side
  const dewBase = new THREE.CapsuleGeometry(0.018 * S, 0.036 * S, 4, 8);
  dewBase.rotateX(-1.85);
  dewBase.rotateZ(-0.48);
  dewBase.translate(0.036 * S, 0.05 * S, -0.035 * S);
  metaRightSkinParts.push(dewBase);

  const dewClaw = new THREE.ConeGeometry(0.016 * S, 0.054 * S * talonScale, 7);
  dewClaw.rotateX(-2.25);
  dewClaw.rotateZ(-0.48);
  dewClaw.translate(0.052 * S, 0.08 * S, -0.058 * S);
  metaRightClawParts.push(dewClaw);

  const metaRightGeo = mergeStaticGeometries(metaRightSkinParts);
  const metaLeftGeo = createMirroredGeometry(metaRightGeo);
  const metaRightClawGeo = mergeStaticGeometries(metaRightClawParts);
  const metaLeftClawGeo = createMirroredGeometry(metaRightClawGeo);

  // Subtle anatomical joint caps blending knee & ankle smoothly
  const kneeJointGeo = new THREE.SphereGeometry(0.088 * S * Math.sqrt(bulk), 12, 10);
  kneeJointGeo.scale(0.95, 1.02, 1.22);
  const ankleJointGeo = new THREE.SphereGeometry(0.055 * S, 10, 10);
  ankleJointGeo.scale(0.95, 1.05, 1.18);

  const rightPes = buildCanonicalRightPesGeometries({
    legScale: S,
    talonScale,
    toeSplayDeg,
    footSoleHeightM,
  });
  const leftPesSkinGeo = createMirroredGeometry(rightPes.skinGeo);
  const leftPesTalonGeo = createMirroredGeometry(rightPes.talonGeo);

  disposables.push(
    femurGeo,
    tibiaGeo,
    metaRightGeo,
    metaLeftGeo,
    metaRightClawGeo,
    metaLeftClawGeo,
    kneeJointGeo,
    ankleJointGeo,
    rightPes.skinGeo,
    rightPes.talonGeo,
    leftPesSkinGeo,
    leftPesTalonGeo,
  );

  const yUp = new THREE.Vector3(0, 1, 0);

  return sides.map((side) => {
    const legGroup = new THREE.Group();
    legGroup.name = side < 0 ? 'trex_hindlimb_right' : 'trex_hindlimb_left';

    const thighMesh = new THREE.Mesh(femurGeo, dorsalHideMat);
    const shinMesh = new THREE.Mesh(tibiaGeo, dorsalHideMat);
    const metatarsusMesh = new THREE.Mesh(side < 0 ? metaRightGeo : metaLeftGeo, scuteLegMat);
    const dewClawMesh = new THREE.Mesh(side < 0 ? metaRightClawGeo : metaLeftClawGeo, keratinClawMat);
    metatarsusMesh.add(dewClawMesh);

    const kneeCapMesh = new THREE.Mesh(kneeJointGeo, dorsalHideMat);
    const ankleHockMesh = new THREE.Mesh(ankleJointGeo, scuteLegMat);

    for (const m of [thighMesh, shinMesh, metatarsusMesh, dewClawMesh, kneeCapMesh, ankleHockMesh]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }

    const pesPivot = new THREE.Group();
    pesPivot.name = side < 0 ? 'hindlimb_tridactyl_pes_r' : 'hindlimb_tridactyl_pes_l';
    const pesSkin = new THREE.Mesh(side < 0 ? rightPes.skinGeo : leftPesSkinGeo, scuteLegMat);
    const pesTalon = new THREE.Mesh(side < 0 ? rightPes.talonGeo : leftPesTalonGeo, keratinClawMat);
    pesSkin.castShadow = true;
    pesSkin.receiveShadow = true;
    pesTalon.castShadow = true;
    pesPivot.add(pesSkin, pesTalon);

    legGroup.add(thighMesh, shinMesh, metatarsusMesh, kneeCapMesh, ankleHockMesh, pesPivot);

    const updatePose = (hipPos: THREE.Vector3, footGroundTarget: THREE.Vector3, swingLift01 = 0) => {
      const sol = solveTrexDigitigradeLegIK({
        hipPos,
        footGroundTarget,
        lenFemur,
        lenTibia,
        lenMetatarsus,
        footSoleHeightM,
        swingLift01,
      });

      const dFemur = alignObjectBetweenPoints(thighMesh, sol.hip, sol.knee, yUp);
      thighMesh.scale.set(1, Math.max(0.05, dFemur), 1);

      const dTibia = alignObjectBetweenPoints(shinMesh, sol.knee, sol.ankle, yUp);
      shinMesh.scale.set(1, Math.max(0.05, dTibia), 1);

      const dMeta = alignObjectBetweenPoints(metatarsusMesh, sol.ankle, sol.footBall, yUp);
      metatarsusMesh.scale.set(1, Math.max(0.05, dMeta), 1);

      kneeCapMesh.position.copy(sol.knee);
      ankleHockMesh.position.copy(sol.ankle);

      pesPivot.position.copy(sol.footBall);
      pesPivot.rotation.set(sol.footPitchRad, -side * 0.05, 0);

      return sol;
    };

    return {
      side,
      rootGroup: legGroup,
      thighMesh,
      shinMesh,
      metatarsusMesh,
      kneeCapMesh,
      ankleHockMesh,
      pesPivot,
      lenFemur,
      lenTibia,
      lenMetatarsus,
      footSoleHeightM,
      updatePose,
    };
  });
}

/**
 * Builds Tyrannosaurus Rex's iconic compact muscular Didactyl (Two-Fingered) Forelimbs
 * with deltoid shoulder, humerus, forearm radius/ulna, and 2 curved keratin manus claws!
 */
export function buildTrexForelimbPair(options: {
  scale: number;
  shoulderPosLeft: THREE.Vector3;
  dorsalHideMat: THREE.Material;
  keratinClawMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): { forelimbsGroup: THREE.Group; leftArmPivot: THREE.Group; rightArmPivot: THREE.Group } {
  const { scale: S, shoulderPosLeft, dorsalHideMat, keratinClawMat, disposables } = options;

  const armSkinParts: THREE.BufferGeometry[] = [];
  const armClawParts: THREE.BufferGeometry[] = [];

  // Muscular shoulder -> backward-swept humerus -> tight elbow -> medial-angled 2-clawed manus!
  const humerusCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02 * S, 0.02 * S, -0.02 * S),
    new THREE.Vector3(-0.028 * S, -0.115 * S, -0.035 * S),
    new THREE.Vector3(-0.022 * S, -0.215 * S, 0.012 * S),
    new THREE.Vector3(0.015 * S, -0.275 * S, 0.148 * S),
  ]);
  const armTube = buildBishopTubeGeometry(humerusCurve, 12, 10, (u) => {
    const taper = THREE.MathUtils.lerp(0.062, 0.024, Math.pow(u, 0.76));
    return taper * S;
  });
  const armUv = armTube.getAttribute('uv');
  if (armUv) {
    for (let i = 0; i < armUv.count; i++) {
      armUv.setXY(i, armUv.getX(i) * 0.24, Math.sin(armUv.getY(i) * Math.PI) * 0.24);
    }
    armUv.needsUpdate = true;
  }
  armSkinParts.push(armTube);

  for (let digit = 0; digit < 2; digit++) {
    const offX = (digit === 0 ? 0.026 : 0.004) * S;
    const offY = (digit === 0 ? -0.268 : -0.288) * S;
    const clawLen = (digit === 0 ? 0.078 : 0.062) * S;

    const cCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(offX, offY, 0.144 * S),
      new THREE.Vector3(offX + 0.014 * S, offY - 0.018 * S, 0.144 * S + clawLen * 0.52),
      new THREE.Vector3(offX + 0.030 * S, offY - 0.056 * S, 0.144 * S + clawLen),
    ]);
    const claw = buildBishopTubeGeometry(cCurve, 6, 7, (u) => {
      return Math.max(0.002, 0.014 * S * Math.pow(1 - u * 0.94, 0.65));
    });
    armClawParts.push(claw);
  }

  const rightArmSkinGeo = mergeStaticGeometries(armSkinParts);
  const rightArmClawGeo = mergeStaticGeometries(armClawParts);
  const leftArmSkinGeo = createMirroredGeometry(rightArmSkinGeo);
  const leftArmClawGeo = createMirroredGeometry(rightArmClawGeo);
  disposables.push(rightArmSkinGeo, rightArmClawGeo, leftArmSkinGeo, leftArmClawGeo);

  const forelimbsGroup = new THREE.Group();
  forelimbsGroup.name = 'trex_forelimbs_tier';

  const rightArmPivot = new THREE.Group();
  rightArmPivot.name = 'trex_forelimb_right_pivot';
  rightArmPivot.position.set(-shoulderPosLeft.x, shoulderPosLeft.y, shoulderPosLeft.z);
  const rSkin = new THREE.Mesh(rightArmSkinGeo, dorsalHideMat);
  const rClaw = new THREE.Mesh(rightArmClawGeo, keratinClawMat);
  rSkin.castShadow = true;
  rClaw.castShadow = true;
  rightArmPivot.add(rSkin, rClaw);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.name = 'trex_forelimb_left_pivot';
  leftArmPivot.position.copy(shoulderPosLeft);
  const lSkin = new THREE.Mesh(leftArmSkinGeo, dorsalHideMat);
  const lClaw = new THREE.Mesh(leftArmClawGeo, keratinClawMat);
  lSkin.castShadow = true;
  lClaw.castShadow = true;
  leftArmPivot.add(lSkin, lClaw);

  forelimbsGroup.add(rightArmPivot, leftArmPivot);
  return { forelimbsGroup, leftArmPivot, rightArmPivot };
}

/**
 * Builds a jagged swept-back curved keratin dorsal fin blade along a Bishop spline.
 */
function buildCurvedDorsalSpineGeo(heightM: number, baseLenM: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -heightM * 0.18, baseLenM * 0.25),
    new THREE.Vector3(0, heightM * 0.48, -baseLenM * 0.12),
    new THREE.Vector3(0, heightM, -baseLenM * 0.72),
  ]);
  return buildBishopTubeGeometry(curve, 5, 6, (u, theta) => {
    const taper = Math.pow(Math.max(0.04, 1 - u * 0.94), 0.78);
    // Razor-compressed laterally (thin X, broad fore-aft Z blade)
    const blade = 0.34 + 0.66 * Math.abs(Math.cos(theta));
    return Math.max(0.002, baseLenM * 0.42 * taper * blade);
  });
}

/**
 * Builds Tyrannosaurus Rex's WILD, powerfully muscled 2-segment articulated S-Whip Caudofemoralis Tail
 * along twist-free Parallel-Transport Bishop frames:
 * - Sweeps boldly out of the pelvis in a dramatic 3D predatory S-curve rising into a high upturned whip crest!
 * - Sculpted annular muscular rings, lateral caudofemoralis septum furrow, and whip-tip dorsal/ventral keel.
 * - Armed with tall swept-back jagged keratin dorsal fin blades, bilateral flanking caudal armor spikes,
 *   distal whip-tip spurs, and lush multi-tier curved Yutyrannus proto-feather fan plumes.
 * - Split seamlessly into `tailPivot` (proximal) + `tailWhipPivot` (distal) for live traveling S-wave whip animation!
 */
export function buildTrexTailAssembly(options: {
  tailLengthM: number;
  baseRadiusM: number;
  tailCurl: number;
  osteodermScale: number;
  featheredPlumage: boolean;
  seed: number;
  dorsalHideMat: THREE.Material;
  keratinScuteMat: THREE.Material;
  plumageMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): { tailPivot: THREE.Group; tailWhipPivot: THREE.Group } {
  const {
    tailLengthM,
    baseRadiusM,
    tailCurl,
    osteodermScale,
    featheredPlumage,
    seed,
    dorsalHideMat,
    keratinScuteMat,
    plumageMat,
    disposables,
  } = options;

  // Tail local origin (0, 0, 0) = Sacro-caudal pelvic base, sweeping into a dramatic 3D predatory S-whip!
  const clampedCurl = THREE.MathUtils.clamp(tailCurl, -1.1, 1.1);
  // Keep a subtle natural predator S-coil even near 0, and unleash massive serpentine whip at ±1.0!
  const effCurl = Math.abs(clampedCurl) < 0.08 ? 0.22 : clampedCurl;
  const curlX = effCurl * tailLengthM * 0.40;
  const whipSign = effCurl >= 0 ? 1 : -1;

  const fullCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.015 * tailLengthM, 0.18 * tailLengthM), // Deep seamless tangential pelvic overlap!
    new THREE.Vector3(curlX * 0.08, 0.022 * tailLengthM, -tailLengthM * 0.16), // Smooth muscular sacral exit
    new THREE.Vector3(curlX * 0.86, -0.055 * tailLengthM, -tailLengthM * 0.45), // Bold lateral S-sweep dip
    new THREE.Vector3(-curlX * 0.36, 0.065 * tailLengthM, -tailLengthM * 0.73), // Fierce opposite counter-snap
    new THREE.Vector3(-curlX * 0.60, 0.225 * tailLengthM, -tailLengthM * 0.90), // High arching whip crest!
    new THREE.Vector3(-curlX * 0.16 + whipSign * 0.05 * tailLengthM, 0.335 * tailLengthM, -tailLengthM * 1.00), // Coiled high whip tip!
  ]);

  const splitU = 0.48;
  const midJoint = fullCurve.getPoint(splitU);

  const sampleSubCurve = (u0: number, u1: number, count: number, offset: THREE.Vector3 | null) => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k < count; k++) {
      const u = THREE.MathUtils.lerp(u0, u1, k / (count - 1));
      const p = fullCurve.getPoint(u);
      if (offset) p.sub(offset);
      pts.push(p);
    }
    return new THREE.CatmullRomCurve3(pts);
  };

  // Overlapping proximal (0..0.52) and distal (0.46..1.0) sub-curves guarantee zero gaps during wild whip flexion!
  const proxCurve = sampleSubCurve(0.0, 0.52, 8, null);
  const distCurve = sampleSubCurve(0.46, 1.0, 9, midJoint);

  const evalTailRadius = (uGlobal: number, theta: number, jointCapFade = 1.0) => {
    const muscleSwell = Math.exp(-Math.pow((uGlobal - 0.14) / 0.23, 2)) * 0.22;
    const taper = Math.pow(Math.max(0.022, 1 - uGlobal * 0.94), 0.78) + muscleSwell * (1 - uGlobal);
    // Deep muscular vertically compressed oval + dramatic whip-tip vertical fin flare at u > 0.74!
    const tipFinFlare = THREE.MathUtils.smoothstep(uGlobal, 0.70, 0.92) * (1 - THREE.MathUtils.smoothstep(uGlobal, 0.94, 1.0));
    const vertStretch = 1 + (0.30 * (1 - uGlobal * 0.32) + tipFinFlare * 0.48) * Math.cos(theta * 2);
    const ventralChevron = Math.cos(theta) < -0.3 ? 1 + (0.12 + tipFinFlare * 0.14) * Math.abs(Math.cos(theta)) : 1;
    // Lateral caudofemoralis muscle septum furrow + muscular dermal tail rings!
    const latFurrow = Math.exp(-Math.pow((Math.cos(theta) - 0.16) / 0.22, 2)) * Math.abs(Math.sin(theta));
    const furrowFactor = 1 - 0.08 * latFurrow * (1 - uGlobal * 0.55);
    const dermalRing = 1 + 0.036 * Math.sin(uGlobal * 46.0) * Math.sin(Math.PI * uGlobal);
    return Math.max(0.010, baseRadiusM * taper * vertStretch * ventralChevron * furrowFactor * dermalRing * jointCapFade);
  };

  const proxSkinGeo = buildBishopTubeGeometry(proxCurve, 18, 18, (uLocal, theta) => {
    const uGlobal = THREE.MathUtils.lerp(0.0, 0.52, uLocal);
    const endTuck = uLocal > 0.96 ? THREE.MathUtils.lerp(1.0, 0.95, (uLocal - 0.96) / 0.04) : 1.0;
    return evalTailRadius(uGlobal, theta, endTuck);
  });
  const distSkinGeo = buildBishopTubeGeometry(distCurve, 22, 16, (uLocal, theta) => {
    const uGlobal = THREE.MathUtils.lerp(0.46, 1.0, uLocal);
    const startTuck = uLocal < 0.04 ? THREE.MathUtils.lerp(0.95, 1.0, uLocal / 0.04) : 1.0;
    return evalTailRadius(uGlobal, theta, startTuck);
  });

  // Normalize tail UV tiling so 512px reptilian scales & dark dorsal tiger-stripes match torso seamlessly!
  for (const geo of [proxSkinGeo, distSkinGeo]) {
    const uvAttr = geo.getAttribute('uv');
    if (uvAttr) {
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setX(i, uvAttr.getX(i) * 0.45);
      }
      uvAttr.needsUpdate = true;
    }
  }

  // Helper to populate jagged curved dorsal blades, bilateral flanking armor spikes, whip spurs & plumes!
  const populateSegmentDetails = (
    curve: THREE.CatmullRomCurve3,
    uStart: number,
    uEnd: number,
    steps: number,
    isDistal: boolean,
  ) => {
    const scuteParts: THREE.BufferGeometry[] = [];
    const featherParts: THREE.BufferGeometry[] = [];
    const frames = computeBishopFrames(curve, steps);
    const worldUp = new THREE.Vector3(0, 1, 0);
    const upDir = new THREE.Vector3();
    const rightDir = new THREE.Vector3();
    const basisMat = new THREE.Matrix4();
    const negTang = new THREE.Vector3();

    const startIdx = isDistal ? 2 : 3;
    const endIdx = isDistal ? frames.length - 1 : frames.length - 2;

    for (let i = startIdx; i < endIdx; i++) {
      const uLocal = i / (frames.length - 1);
      const uGlobal = THREE.MathUtils.lerp(uStart, uEnd, uLocal);
      const f = frames[i];

      // Build stable world-up oriented local frame along the curving S-whip tail!
      rightDir.crossVectors(worldUp, f.tangent);
      if (rightDir.lengthSq() < 1e-5) rightDir.set(1, 0, 0);
      else rightDir.normalize();
      upDir.crossVectors(f.tangent, rightDir).normalize();
      negTang.copy(f.tangent).negate();
      basisMat.makeBasis(rightDir, upDir, negTang);

      const localR = evalTailRadius(uGlobal, 0, 1.0);
      const latR = evalTailRadius(uGlobal, Math.PI * 0.5, 1.0);
      const jaggedVar = 0.78 + 0.44 * hash01(`wild_sc_${isDistal ? 'd' : 'p'}_${i}`, seed);

      // 1. Tall Swept-Back Jagged Curved Dorsal Spine Fin Blades!
      //    Dramatic crest flare at proximal hip arch AND again at the upturned whip-tip crest!
      const tipCrestBoost = THREE.MathUtils.smoothstep(uGlobal, 0.72, 0.88) * (1 - THREE.MathUtils.smoothstep(uGlobal, 0.94, 1.0)) * 0.052;
      const spineH = (0.096 * (1 - uGlobal * 0.56) + tipCrestBoost) * osteodermScale * jaggedVar;
      const spineLen = Math.max(0.024, spineH * 0.82);

      if (spineH > 0.012) {
        const blade = buildCurvedDorsalSpineGeo(spineH, spineLen);
        // Subtle organic wild alternating tilt on jagged spines
        const wildTilt = (hash01(`wt_${i}_${isDistal}`, seed) - 0.5) * 0.16;
        blade.rotateZ(wildTilt);
        blade.applyMatrix4(basisMat);
        blade.translate(
          f.position.x + upDir.x * localR * 0.86,
          f.position.y + upDir.y * localR * 0.86,
          f.position.z + upDir.z * localR * 0.86,
        );
        scuteParts.push(blade);
      }

      // 2. Bilateral Flanking Armored Osteoderm Ridge Spikes along muscular tail flanks
      if (i % 2 === 0 && uGlobal > 0.10 && uGlobal < 0.78) {
        const flankH = 0.044 * (1 - uGlobal * 0.55) * osteodermScale * (0.85 + 0.3 * hash01(`fl_${i}`, seed));
        for (const side of [-1, 1]) {
          const spike = new THREE.ConeGeometry(flankH * 0.42, flankH * 1.45, 5);
          spike.scale(0.65, 1.0, 1.55);
          spike.rotateZ(-side * 0.92);
          spike.rotateX(-0.55);
          spike.applyMatrix4(basisMat);
          spike.translate(
            f.position.x + rightDir.x * side * latR * 0.82 + upDir.x * localR * 0.42,
            f.position.y + rightDir.y * side * latR * 0.82 + upDir.y * localR * 0.42,
            f.position.z + rightDir.z * side * latR * 0.82 + upDir.z * localR * 0.42,
          );
          scuteParts.push(spike);
        }
      }

      // 3. Fierce Distal Whip-Tip Thagomizer-Style Lateral Keratin Spurs (uGlobal in 0.78..0.95)!
      if (isDistal && uGlobal > 0.76 && uGlobal < 0.96 && i % 2 === 1) {
        const spurEnv = Math.sin(Math.PI * THREE.MathUtils.clamp((uGlobal - 0.76) / 0.20, 0.05, 0.95));
        const spurLen = (0.055 + 0.065 * spurEnv) * osteodermScale;
        for (const side of [-1, 1]) {
          const spurCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(side * spurLen * 0.58, spurLen * 0.14, -spurLen * 0.35),
            new THREE.Vector3(side * spurLen, spurLen * 0.36, -spurLen * 0.78),
          ]);
          const spur = buildBishopTubeGeometry(spurCurve, 5, 6, (u) => {
            return Math.max(0.002, 0.013 * osteodermScale * Math.pow(1 - u * 0.92, 0.7));
          });
          spur.applyMatrix4(basisMat);
          spur.translate(
            f.position.x + rightDir.x * side * latR * 0.72,
            f.position.y + rightDir.y * side * latR * 0.72,
            f.position.z + rightDir.z * side * latR * 0.72,
          );
          scuteParts.push(spur);
        }
      }

      // 4. Lush Multi-Tier Curved Yutyrannus Proto-Feather Plumes & Dramatic Whip-Tip Fan!
      if (featheredPlumage && (i % 2 === 0 || (isDistal && uGlobal > 0.65))) {
        const isTailFan = isDistal && uGlobal > 0.65;
        const fanEnv = isTailFan ? Math.sin(Math.PI * THREE.MathUtils.clamp((uGlobal - 0.64) / 0.36, 0.08, 0.94)) : 0;
        const plumeLen = isTailFan ? 0.24 + 0.18 * fanEnv : 0.19 * (1 - uGlobal * 0.28);
        const plumeW = isTailFan ? 0.036 + 0.012 * fanEnv : 0.026;
        const sides = isTailFan ? [-1, -0.5, 0, 0.5, 1] : [-0.55, 0.55];

        for (const side of sides) {
          const plume = buildCurvedPlumeFeatherGeo(
            plumeLen,
            plumeW,
            isTailFan ? 0.035 : -0.025,
            side * (isTailFan ? 0.135 : 0.048),
          );
          plume.rotateX(isTailFan ? 0.14 : 0.24);
          plume.applyMatrix4(basisMat);
          plume.translate(
            f.position.x + rightDir.x * side * latR * 0.55 + upDir.x * localR * (isTailFan ? 0.35 : 0.85),
            f.position.y + rightDir.y * side * latR * 0.55 + upDir.y * localR * (isTailFan ? 0.35 : 0.85),
            f.position.z + rightDir.z * side * latR * 0.55 + upDir.z * localR * (isTailFan ? 0.35 : 0.85),
          );
          featherParts.push(plume);
        }
      }
    }

    return { scuteParts, featherParts };
  };

  const proxDetails = populateSegmentDetails(proxCurve, 0.0, 0.52, 14, false);
  const distDetails = populateSegmentDetails(distCurve, 0.46, 1.0, 18, true);

  disposables.push(proxSkinGeo, distSkinGeo);

  const tailPivot = new THREE.Group();
  tailPivot.name = 'trex_tail_tier';

  const proxMesh = new THREE.Mesh(proxSkinGeo, dorsalHideMat);
  proxMesh.castShadow = true;
  proxMesh.receiveShadow = true;
  tailPivot.add(proxMesh);

  if (proxDetails.scuteParts.length > 0) {
    const pScuteGeo = mergeStaticGeometries(proxDetails.scuteParts);
    disposables.push(pScuteGeo);
    const pScuteMesh = new THREE.Mesh(pScuteGeo, keratinScuteMat);
    pScuteMesh.castShadow = true;
    tailPivot.add(pScuteMesh);
  }
  if (proxDetails.featherParts.length > 0) {
    const pFeatherGeo = mergeStaticGeometries(proxDetails.featherParts);
    disposables.push(pFeatherGeo);
    const pFeatherMesh = new THREE.Mesh(pFeatherGeo, plumageMat);
    pFeatherMesh.castShadow = true;
    tailPivot.add(pFeatherMesh);
  }

  const tailWhipPivot = new THREE.Group();
  tailWhipPivot.name = 'trex_tail_whip_pivot';
  tailWhipPivot.position.copy(midJoint);

  const distMesh = new THREE.Mesh(distSkinGeo, dorsalHideMat);
  distMesh.castShadow = true;
  distMesh.receiveShadow = true;
  tailWhipPivot.add(distMesh);

  if (distDetails.scuteParts.length > 0) {
    const dScuteGeo = mergeStaticGeometries(distDetails.scuteParts);
    disposables.push(dScuteGeo);
    const dScuteMesh = new THREE.Mesh(dScuteGeo, keratinScuteMat);
    dScuteMesh.castShadow = true;
    tailWhipPivot.add(dScuteMesh);
  }
  if (distDetails.featherParts.length > 0) {
    const dFeatherGeo = mergeStaticGeometries(distDetails.featherParts);
    disposables.push(dFeatherGeo);
    const dFeatherMesh = new THREE.Mesh(dFeatherGeo, plumageMat);
    dFeatherMesh.castShadow = true;
    tailWhipPivot.add(dFeatherMesh);
  }

  tailPivot.add(tailWhipPivot);
  return { tailPivot, tailWhipPivot };
}

/**
 * SUB-PART 2: Digitigrade Theropod Hindlimb, Arctometatarsus & 3-Toed Sickle Talons
 * Parent Main Object: `trex_creature_v2` (Procedural T-Rex)
 */
export const TREX_HINDLIMB_TALON_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'trex_hindlimb_talon',
  shortLabel: 'Digitigrade Leg & Talons',
  name: 'Theropod 3-Bone Analytical Digitigrade Hindlimb, Arctometatarsus & Tridactyl Talons',
  category: 'Creatures & Biomechanics',
  description:
    'Standalone Tyrannosaurus Rex digitigrade hindlimb biomechanical study solved via exact analytical law-of-cosines Z-folded IK with 512px normal-mapped reptilian & avian-scutella skin, vertex-sculpted quadriceps/caudofemoralis thigh, dual-head gastrocnemius calf & Achilles tendon, raised medial hallux dewclaw, and arched 3-toed taloned pes.',
  sliders: [
    { key: 'legScale', label: 'Hindlimb Stature Scale', min: 0.7, max: 1.45, step: 0.05, unit: '×' },
    { key: 'hipHeightM', label: 'Pelvic Acetabulum Height', min: 0.85, max: 1.75, step: 0.05, unit: 'm' },
    { key: 'muscleBulk', label: 'Caudofemoralis Thigh Bulk', min: 0.75, max: 1.4, step: 0.05, unit: '×' },
    { key: 'strideOffsetZ', label: 'Stride Fore/Aft Reach', min: -0.45, max: 0.45, step: 0.02, unit: 'm' },
    { key: 'footLiftM', label: 'Aerial Step Lift', min: 0.0, max: 0.28, step: 0.01, unit: 'm' },
    { key: 'talonScale', label: 'Keratin Ungual Talon Scale', min: 0.65, max: 1.5, step: 0.05, unit: '×' },
    { key: 'toeSplayDeg', label: 'Tridactyl Toe Splay', min: 16, max: 38, step: 1, unit: '°' },
  ],
  presets: [
    {
      id: 'trex_leg_planted_stance',
      label: 'Planted Stride Hindlimb',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_hindlimb_talon',
        presetId: 'trex_leg_planted_stance',
        name: 'Tyrannosaurus Rex Planted Digitigrade Hindlimb & Pelvis Rig',
        seed: 9511,
        geometryParams: {
          legScale: 1.05,
          hipHeightM: 1.28,
          muscleBulk: 1.08,
          strideOffsetZ: 0.06,
          footLiftM: 0.0,
          talonScale: 1.12,
          toeSplayDeg: 27,
        },
        baseColor: '#4c553b',
        accentColor: '#e0a23b',
        roughness: 0.78,
        metalness: 0.04,
        clearcoat: 0.04,
        colliderStrategy: 'convex_hull',
        massKg: 480,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'trex_leg_predator_step',
      label: 'Lifted Predator Step',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_hindlimb_talon',
        presetId: 'trex_leg_predator_step',
        name: 'Tyrannosaurus Rex Mid-Swing Digitigrade Flexion Rig',
        seed: 9512,
        geometryParams: {
          legScale: 1.1,
          hipHeightM: 1.34,
          muscleBulk: 1.15,
          strideOffsetZ: 0.24,
          footLiftM: 0.14,
          talonScale: 1.22,
          toeSplayDeg: 24,
        },
        baseColor: '#3a4434',
        accentColor: '#e59a38',
        roughness: 0.76,
        metalness: 0.04,
        clearcoat: 0.05,
        colliderStrategy: 'convex_hull',
        massKg: 510,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'trex_leg_alpha_talon',
      label: 'Obsidian Alpha Talon',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_hindlimb_talon',
        presetId: 'trex_leg_alpha_talon',
        name: 'Alpha Obsidian Tyrannosaur Heavy Crusher Hindlimb',
        seed: 9513,
        geometryParams: {
          legScale: 1.2,
          hipHeightM: 1.46,
          muscleBulk: 1.28,
          strideOffsetZ: -0.14,
          footLiftM: 0.0,
          talonScale: 1.35,
          toeSplayDeg: 31,
        },
        baseColor: '#252830',
        accentColor: '#f97316',
        roughness: 0.72,
        metalness: 0.06,
        clearcoat: 0.06,
        colliderStrategy: 'convex_hull',
        massKg: 590,
        foleyProfile: 'stone_crunch',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const legScale = THREE.MathUtils.clamp(g.legScale ?? 1.05, 0.7, 1.45);
    const hipHeightM = THREE.MathUtils.clamp(g.hipHeightM ?? 1.28, 0.85, 1.75);
    const muscleBulk = THREE.MathUtils.clamp(g.muscleBulk ?? 1.08, 0.75, 1.4);
    const strideOffsetZ = THREE.MathUtils.clamp(g.strideOffsetZ ?? 0.06, -0.45, 0.45);
    const footLiftM = THREE.MathUtils.clamp(g.footLiftM ?? 0.0, 0.0, 0.28);
    const talonScale = THREE.MathUtils.clamp(g.talonScale ?? 1.12, 0.65, 1.5);
    const toeSplayDeg = THREE.MathUtils.clamp(g.toeSplayDeg ?? 27, 16, 38);

    const disposables: Array<{ dispose: () => void }> = [];
    const baseHex = recipe.materialParams.baseColor || '#4c553b';
    const accentHex = recipe.materialParams.accentColor || '#e0a23b';
    const isAlpha = recipe.presetId === 'trex_leg_alpha_talon';

    const texSuite = createTrexSkinTextureSuite({
      seed: recipe.seed,
      baseColorHex: baseHex,
      accentColorHex: accentHex,
      stripeIntensity: 0.84,
      isAlphaObsidian: isAlpha,
      disposables,
    });

    const baseCol = new THREE.Color(baseHex);
    const scuteCol = baseCol.clone().multiplyScalar(0.76).lerp(new THREE.Color('#3b3529'), 0.32);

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
    const scuteLegMat = new THREE.MeshStandardMaterial({
      color: texSuite.scuteLegMap ? 0xffffff : scuteCol,
      map: texSuite.scuteLegMap,
      normalMap: texSuite.scuteLegNormalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.74,
      metalness: 0.04,
    });
    const keratinClawMat = new THREE.MeshPhysicalMaterial({
      color: 0x181613,
      roughness: 0.24,
      metalness: 0.1,
      clearcoat: 0.78,
    });
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x20252e,
      roughness: 0.45,
      metalness: 0.42,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc89a42,
      roughness: 0.25,
      metalness: 0.86,
    });
    disposables.push(dorsalHideMat, scuteLegMat, keratinClawMat, standMat, brassMat);

    const root = new THREE.Group();
    root.name = 'trex_hindlimb_talon_root';

    const pelvicMount = new THREE.Group();
    pelvicMount.name = 'hindlimb_pelvic_mount';

    const groundPad = new THREE.CylinderGeometry(0.42 * legScale, 0.46 * legScale, 0.036, 22);
    groundPad.translate(0, 0.018, 0);
    const supportPillar = new THREE.CylinderGeometry(0.028, 0.036, hipHeightM, 12);
    supportPillar.translate(-0.18 * legScale, hipHeightM * 0.5, -0.06);
    const iliumCrest = makeChamferedBoxGeo(0.22 * legScale, 0.24 * legScale, 0.52 * legScale, 0.025, 1);
    iliumCrest.translate(-0.08 * legScale, hipHeightM + 0.04 * legScale, -0.04);

    const standGeo = mergeStaticGeometries([groundPad, iliumCrest]);
    disposables.push(standGeo, supportPillar);
    const sMesh = new THREE.Mesh(standGeo, standMat);
    sMesh.receiveShadow = true;
    sMesh.castShadow = true;
    const pMesh = new THREE.Mesh(supportPillar, brassMat);
    pMesh.castShadow = true;
    pelvicMount.add(sMesh, pMesh);

    const [rig] = buildTrexHindlimbPairRigs({
      legScale,
      muscleBulk,
      talonScale,
      toeSplayDeg,
      sides: [1],
      dorsalHideMat,
      scuteLegMat,
      keratinClawMat,
      disposables,
    });
    rig.rootGroup.name = 'hindlimb_leg_chain';
    rig.pesPivot.name = 'hindlimb_tridactyl_pes';

    const hipAnchor = new THREE.Vector3(0.04 * legScale, hipHeightM, -0.04);
    const footTarget = new THREE.Vector3(0.05 * legScale, 0.036 + footLiftM, strideOffsetZ);
    rig.updatePose(hipAnchor, footTarget, footLiftM / 0.28);

    root.add(pelvicMount, rig.rootGroup);

    const vrmAnchors: VrmAnchor[] = [
      {
        id: 'hindlimb_ankle_hock_look',
        role: 'look_target',
        position: [0, hipHeightM * 0.45, 0],
        rotationEuler: [0, 0, 0],
      },
    ];

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        pelvicMount.position.x = -explodeM * 0.32;
        const exHip = hipAnchor.clone().add(new THREE.Vector3(explodeM * 0.18, explodeM * 0.22, 0));
        rig.updatePose(exHip, footTarget, footLiftM / 0.28);
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const S = THREE.MathUtils.clamp(recipe.geometryParams.legScale ?? 1.05, 0.7, 1.45);
    const H = THREE.MathUtils.clamp(recipe.geometryParams.hipHeightM ?? 1.28, 0.85, 1.75);
    return `
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(${(0.16 * S).toFixed(3)}, ${(0.42 * S).toFixed(3)}, 6, 12), primaryMat);
  thigh.position.set(0, ${(H * 0.76).toFixed(3)}, ${(0.1 * S).toFixed(3)});
  thigh.rotation.x = -0.52;
  root.add(thigh);
  const shin = new THREE.Mesh(new THREE.CapsuleGeometry(${(0.1 * S).toFixed(3)}, ${(0.46 * S).toFixed(3)}, 6, 12), primaryMat);
  shin.position.set(0, ${(H * 0.42).toFixed(3)}, ${(-0.04 * S).toFixed(3)});
  shin.rotation.x = 0.48;
  root.add(shin);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(${(0.26 * S).toFixed(3)}, ${(0.08 * S).toFixed(3)}, ${(0.38 * S).toFixed(3)}), secondaryMat);
  foot.position.set(0, ${(0.04 * S).toFixed(3)}, ${(0.08 * S).toFixed(3)});
  root.add(foot);`;
  },
};
