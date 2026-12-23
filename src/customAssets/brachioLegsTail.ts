import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { buildBishopTubeGeometry, solveTwoBoneIK } from '../utils/geometryMath';
import { buildOrientedAnatomicalTube } from './brachioHeadNeck';
import { createBrachioSkinTextureSuite } from './brachioTextures';
import { makeCustomRecipe } from './recipeHelper';

export interface BrachioColumnarIKSolution {
  socket: THREE.Vector3;
  midJoint: THREE.Vector3; // Elbow (bends subtly -Z on foreleg) or Knee (bends subtly +Z on hindleg)
  ankle: THREE.Vector3;
  footGround: THREE.Vector3;
  reachable: boolean;
}

/**
 * Exact 2-bone analytical law-of-cosines IK for heavy columnar sauropod legs:
 * - Forelimbs (`isFront = true`): Massive vertical pillars with a subtle rear-flexing elbow (`poleDir = -Z`),
 *   keeping the towering Brachiosaurus shoulder elevated high above the ground.
 * - Hindlimbs (`isFront = false`): Shorter heavy muscular hind legs with a natural forward-flexing knee
 *   (`poleDir = +Z`) supporting the lower sloped sacrum.
 * - Foot pad stays flat on `y = 0` during stance and tilts smoothly on toe-off during stride swing.
 */
export function solveBrachioColumnarLegIK(options: {
  socketPos: THREE.Vector3;
  footGroundTarget: THREE.Vector3;
  lenUpper: number;
  lenLower: number;
  footHeightM: number;
  isFront: boolean;
}): BrachioColumnarIKSolution {
  const { socketPos, footGroundTarget, lenUpper, lenLower, footHeightM, isFront } = options;

  const ankleTarget = new THREE.Vector3(
    footGroundTarget.x,
    footGroundTarget.y + footHeightM,
    footGroundTarget.z,
  );

  // Forelimb elbows bend gently backward (-Z); hindlimb knees bend gently forward (+Z)
  const poleDir = isFront ? new THREE.Vector3(0, 0.08, -1) : new THREE.Vector3(0, 0.08, 1);
  const res = solveTwoBoneIK(socketPos, ankleTarget, lenUpper, lenLower, poleDir);

  return {
    socket: socketPos.clone(),
    midJoint: res.knee,
    ankle: res.foot,
    footGround: new THREE.Vector3(res.foot.x, Math.max(0, res.foot.y - footHeightM), res.foot.z),
    reachable: res.reachable,
  };
}

/**
 * Builds a single heavy muscular columnar segment geometry along +Y from `0` to `lengthM`,
 * sculpted with thick elephantine muscle bulges, lateral bulk, and horizontal skin-fold creases!
 */
function buildColumnarLimbSegmentGeo(options: {
  lengthM: number;
  rTop: number;
  rMid: number;
  rBot: number;
  foldCount: number;
  isUpper: boolean;
  isFront: boolean;
}): THREE.BufferGeometry {
  const { lengthM, rTop, rMid, rBot, foldCount, isUpper, isFront } = options;
  // u = 0 is bottom (y = 0 -> rBot), u = 1 is top (y = lengthM -> rTop)!
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.025 * lengthM, 0),
    new THREE.Vector3(0, lengthM * 0.34, isUpper && !isFront ? 0.022 * lengthM : 0),
    new THREE.Vector3(0, lengthM * 0.72, isUpper && isFront ? -0.018 * lengthM : 0),
    new THREE.Vector3(0, lengthM * 1.035, 0),
  ]);

  const geo = buildOrientedAnatomicalTube(
    curve,
    22,
    24,
    (u, theta) => {
      // Smooth continuous taper from bottom (rBot at u=0) through mid-shaft (rMid) up to top (rTop at u=1)!
      const baseR =
        u < 0.5
          ? THREE.MathUtils.lerp(rBot, rMid, THREE.MathUtils.smoothstep(u * 2, 0, 1))
          : THREE.MathUtils.lerp(rMid, rTop, THREE.MathUtils.smoothstep((u - 0.5) * 2, 0, 1));
      // Gentle anatomical muscle fullness (deltoid/triceps on upper arm, quadriceps/hamstring on upper thigh)
      const muscleFlare = isUpper
        ? 1 + 0.075 * Math.sin(Math.PI * u) * Math.abs(Math.cos(theta))
        : 1 + 0.03 * Math.sin(Math.PI * u);
      // Soft supple elephantine skin folds (zero corrugated ribbing!)
      const skinRing = 1 + 0.007 * Math.sin(u * foldCount * Math.PI * 2) * Math.sin(Math.PI * u);
      // Smooth hemispherical dome cap at shoulder/hip top (u > 0.80) so upper leg melts organically into torso!
      let endRound = 1.0;
      if (isUpper && u > 0.80) {
        const t = (u - 0.80) / 0.20;
        endRound = Math.sqrt(Math.max(0.08, 1.0 - t * t * 0.90));
      } else if (isUpper && u < 0.08) {
        const t = (0.08 - u) / 0.08;
        endRound = THREE.MathUtils.lerp(1.0, 0.90, t * t);
      } else if (!isUpper && u > 0.92) {
        const t = (u - 0.92) / 0.08;
        endRound = THREE.MathUtils.lerp(1.0, 0.90, t * t);
      }
      return Math.max(0.03, baseR * muscleFlare * skinRing * endRound);
    },
    new THREE.Vector3(0, 0, -1),
  );

  // Normalize limb UVs so fine cracked elephantine leather wraps organically with zero stretching
  const uv = geo.getAttribute('uv');
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      const oldU = uv.getX(i);
      const oldV = uv.getY(i);
      uv.setXY(i, oldV * 1.15, oldU * 0.42);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

/**
 * Builds an elephantine cushioned sauropod columnar foot (`y = 0` flat sole up to `footHeightM`):
 * - Forefoot (`isFront = true`): Compact vertical horseshoe pillar pad with 1 prominent inner thumb claw
 *   and 4 blunt rounded keratin hoof cushions.
 * - Hindfoot (`isFront = false`): Broad oblong cushioned heel-and-toe pad with 3 curved forward-outward
 *   keratin claws!
 */
function buildSauropodFootAssembly(options: {
  footRadiusM: number;
  footHeightM: number;
  isFront: boolean;
  sideSign: number; // +1 = left, -1 = right
  legHideMat: THREE.Material;
  keratinClawMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): THREE.Group {
  const { footRadiusM, footHeightM, isFront, sideSign, legHideMat, keratinClawMat, disposables } = options;

  const footGroup = new THREE.Group();
  footGroup.name = isFront ? 'brachio_forefoot' : 'brachio_hindfoot';

  // Cushioned elephantine columnar sole pad (smooth 24-segment cylinder strictly grounded at local y = 0!)
  const padGeo = new THREE.CylinderGeometry(footRadiusM * 0.89, footRadiusM * 1.05, footHeightM, 24, 6);
  const pos = padGeo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i) + footHeightM * 0.5; // Shift bottom strictly to y = 0!
    const vz = pos.getZ(i);
    const yNorm = THREE.MathUtils.clamp(vy / Math.max(1e-4, footHeightM), 0, 1);
    const zScale = isFront ? 1.08 : 1.22;
    const ankleFold = 1 + 0.028 * Math.sin(yNorm * Math.PI * 2.0) * Math.sin(yNorm * Math.PI);
    const soleFlare = yNorm < 0.28 ? 1.0 + 0.06 * Math.pow(1 - yNorm / 0.28, 1.4) : 1.0;
    pos.setXYZ(i, vx * ankleFold * soleFlare, vy, vz * zScale * ankleFold * soleFlare);
  }
  pos.needsUpdate = true;
  padGeo.computeVertexNormals();
  disposables.push(padGeo);

  const padMesh = new THREE.Mesh(padGeo, legHideMat);
  padMesh.castShadow = true;
  padMesh.receiveShadow = true;
  footGroup.add(padMesh);

  // Anatomically authentic keratin toenails & claws!
  const clawParts: THREE.BufferGeometry[] = [];
  if (isFront) {
    // 1. Signature Brachiosaurus single prominent inner thumb claw (medial side = -sideSign)
    const thumbLen = footRadiusM * 0.46;
    const thumbCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-sideSign * footRadiusM * 0.72, footHeightM * 0.44, footRadiusM * 0.34),
      new THREE.Vector3(-sideSign * footRadiusM * 0.96, footHeightM * 0.28, footRadiusM * 0.58),
      new THREE.Vector3(-sideSign * footRadiusM * 1.06, Math.max(0.014, footHeightM * 0.08), footRadiusM * 0.74),
    ]);
    const thumbClaw = buildBishopTubeGeometry(thumbCurve, 6, 8, (u) => {
      return Math.max(0.004, thumbLen * 0.36 * Math.pow(1 - u * 0.85, 0.7));
    });
    clawParts.push(thumbClaw);

    // 2. Three blunt rounded front hoof nails along the forefoot rim
    for (const ang of [-0.42, 0.0, 0.44]) {
      const nail = new THREE.SphereGeometry(footRadiusM * 0.24, 8, 6);
      nail.scale(0.9, 0.72, 0.65);
      nail.translate(
        Math.sin(ang) * footRadiusM * 0.98,
        Math.max(0.015, footHeightM * 0.22),
        Math.cos(ang) * footRadiusM * 1.04,
      );
      clawParts.push(nail);
    }
  } else {
    // Signature 3 prominent forward-outward curved keratin hindfoot claws!
    const hindAngles = [-0.42 * sideSign, -0.06 * sideSign, 0.34 * sideSign];
    const hindLens = [footRadiusM * 0.56, footRadiusM * 0.48, footRadiusM * 0.38];
    for (let c = 0; c < hindAngles.length; c++) {
      const a = hindAngles[c];
      const cl = hindLens[c];
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      const cCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * footRadiusM * 0.78, footHeightM * 0.46, cz * footRadiusM * 0.96),
        new THREE.Vector3(sx * (footRadiusM * 0.96 + cl * 0.45), footHeightM * 0.26, cz * (footRadiusM * 1.16 + cl * 0.48)),
        new THREE.Vector3(sx * (footRadiusM * 1.04 + cl * 0.82), Math.max(0.012, footHeightM * 0.07), cz * (footRadiusM * 1.24 + cl * 0.86)),
      ]);
      const claw = buildBishopTubeGeometry(cCurve, 6, 8, (u) => {
        return Math.max(0.004, cl * 0.34 * Math.pow(1 - u * 0.84, 0.7));
      });
      clawParts.push(claw);
    }
  }

  const clawMerged = mergeStaticGeometries(clawParts);
  disposables.push(clawMerged);
  const clawMesh = new THREE.Mesh(clawMerged, keratinClawMat);
  clawMesh.castShadow = true;
  clawMesh.receiveShadow = true;
  footGroup.add(clawMesh);

  return footGroup;
}

export interface BrachioLegRig {
  rootGroup: THREE.Group;
  updatePose: (socketWorld: THREE.Vector3, footGroundTarget: THREE.Vector3, lift01: number) => void;
}

/**
 * Builds a single articulated Brachiosaurus columnar leg (foreleg or hindleg) driven by
 * zero-GC analytical 2-bone IK!
 */
export function buildBrachioColumnarLegRig(options: {
  name: string;
  isFront: boolean;
  sideSign: number; // +1 = left, -1 = right
  lenUpper: number;
  lenLower: number;
  footHeightM: number;
  baseRadiusM: number;
  legHideMat: THREE.Material;
  keratinClawMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): BrachioLegRig {
  const {
    name,
    isFront,
    sideSign,
    lenUpper,
    lenLower,
    footHeightM,
    baseRadiusM,
    legHideMat,
    keratinClawMat,
    disposables,
  } = options;

  const rootGroup = new THREE.Group();
  rootGroup.name = name;

  const upperGeo = buildColumnarLimbSegmentGeo({
    lengthM: lenUpper,
    rTop: baseRadiusM * (isFront ? 1.22 : 1.30),
    rMid: baseRadiusM * (isFront ? 0.99 : 1.04),
    rBot: baseRadiusM * 0.89,
    foldCount: isFront ? 4 : 4,
    isUpper: true,
    isFront,
  });
  const lowerGeo = buildColumnarLimbSegmentGeo({
    lengthM: lenLower,
    rTop: baseRadiusM * 0.89,
    rMid: baseRadiusM * 0.80,
    rBot: baseRadiusM * 0.85,
    foldCount: isFront ? 5 : 4,
    isUpper: false,
    isFront,
  });
  disposables.push(upperGeo, lowerGeo);

  const upperMesh = new THREE.Mesh(upperGeo, legHideMat);
  upperMesh.castShadow = true;
  upperMesh.receiveShadow = true;

  const lowerMesh = new THREE.Mesh(lowerGeo, legHideMat);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;

  // Smooth muscular knee/elbow joint sphere blending seamlessly into both upper and lower leg shafts!
  const jointCapGeo = new THREE.SphereGeometry(baseRadiusM * 0.905, 22, 16);
  jointCapGeo.scale(1.01, 1.14, 1.05);
  disposables.push(jointCapGeo);
  const jointCapMesh = new THREE.Mesh(jointCapGeo, legHideMat);
  jointCapMesh.castShadow = true;

  const footGroup = buildSauropodFootAssembly({
    footRadiusM: baseRadiusM * (isFront ? 0.96 : 1.04),
    footHeightM,
    isFront,
    sideSign,
    legHideMat,
    keratinClawMat,
    disposables,
  });

  rootGroup.add(upperMesh, jointCapMesh, lowerMesh, footGroup);

  // Reusable scratch objects for zero-GC live stride updates
  const upAxis = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  const placeSegment = (mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
    dirVec.subVectors(to, from);
    const len = dirVec.length();
    if (len < 1e-5) return;
    dirVec.divideScalar(len);
    quat.setFromUnitVectors(upAxis, dirVec);
    mesh.position.copy(from);
    mesh.quaternion.copy(quat);
  };

  const updatePose = (socketWorld: THREE.Vector3, footGroundTarget: THREE.Vector3, lift01: number) => {
    const sol = solveBrachioColumnarLegIK({
      socketPos: socketWorld,
      footGroundTarget,
      lenUpper,
      lenLower,
      footHeightM,
      isFront,
    });

    // Place upper pillar from midJoint -> socket (pointing up along +Y so wider shoulder/hip sits at top!)
    placeSegment(upperMesh, sol.midJoint, sol.socket);
    // Place lower pillar from ankle -> midJoint (pointing up along +Y)
    placeSegment(lowerMesh, sol.ankle, sol.midJoint);
    jointCapMesh.position.copy(sol.midJoint);

    footGroup.position.copy(sol.footGround);
    // Flat planted foot during stance, slight heavy sauropod toe-droop when lifting off ground
    footGroup.rotation.set(lift01 * 0.22, sideSign * 0.04, 0);
  };

  return { rootGroup, updatePose };
}

/**
 * Builds the Brachiosaurus heavy, heavily muscled counterbalancing tail along twist-free
 * Parallel-Transport Bishop frames:
 * - Emerges smoothly and tangentially out of the downward-sloping sacrum with zero hip bulge!
 * - Shorter, thicker, and more powerful than a Diplodocus whip (true Brachiosaurus anatomy!).
 * - Split cleanly into `tailPivot` (proximal) + `tailTipPivot` (distal) with zero-pinch overlap
 *   for slow majestic swinging balance during walk & idle.
 */
export function buildBrachioTailAssembly(options: {
  tailLengthM: number;
  baseRadiusM: number;
  tailSweep: number; // -1..1 lateral sweeping curve
  dorsalHideMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): { tailPivot: THREE.Group; tailTipPivot: THREE.Group } {
  const { tailLengthM, baseRadiusM, tailSweep, dorsalHideMat, disposables } = options;

  const L = tailLengthM;
  const sweepX = THREE.MathUtils.clamp(tailSweep, -1.0, 1.0) * L * 0.30;

  // Starts buried DEEP inside the pelvis, then emerges tangentially along the exact downward sacral slope!
  const fullCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.03 * L, 0.16 * L), // Deep buried pelvic anchor (strictly below dorsal rump!)
    new THREE.Vector3(sweepX * 0.03, -0.02 * L, -0.05 * L), // Tangential downward sacral exit matching rump slope
    new THREE.Vector3(sweepX * 0.34, -0.19 * L, -0.42 * L), // Heavy sweeping muscular mid-tail
    new THREE.Vector3(sweepX * 0.82, -0.25 * L, -0.75 * L), // Graceful counter-curve sweep
    new THREE.Vector3(sweepX * 0.66, -0.17 * L, -1.00 * L), // Gently upturned tapering tip
  ]);

  const splitU = 0.50;
  const midJoint = fullCurve.getPoint(splitU);

  const evalTailRadius = (uGlobal: number, theta: number) => {
    // Smooth buried start-bulb over u = 0..0.14 so the start cap NEVER pokes out of the rump!
    const buriedStart =
      uGlobal < 0.14
        ? THREE.MathUtils.lerp(0.45, 1.0, THREE.MathUtils.smoothstep(uGlobal / 0.14, 0, 1))
        : 1.0;
    const rumpSwell = Math.exp(-Math.pow((uGlobal - 0.14) / 0.24, 2)) * 0.16;
    const taper = Math.pow(Math.max(0.04, 1 - uGlobal * 0.91), 0.76) + rumpSwell * (1 - uGlobal);
    const vertOval = 1 + 0.12 * Math.cos(theta * 2);
    const elephantFold = 1 + 0.008 * Math.sin(uGlobal * 26.0) * Math.sin(Math.PI * uGlobal);
    return Math.max(0.016, baseRadiusM * taper * vertOval * elephantFold * buriedStart);
  };

  // ONE continuous seamless high-resolution tail tube (zero mid-tail crease, zero exposed cap!)
  const tailDorsalHint = new THREE.Vector3(0, 1, 0);
  const tailGeo = buildOrientedAnatomicalTube(
    fullCurve,
    36,
    26,
    (uGlobal, theta) => evalTailRadius(uGlobal, theta),
    tailDorsalHint,
  );

  // 1:1 isotropic leather grain UV scaling matching torso & neck
  const tUv = tailGeo.getAttribute('uv');
  if (tUv) {
    for (let i = 0; i < tUv.count; i++) {
      tUv.setX(i, (tUv.getX(i) / 2.2) * 0.86);
    }
    tUv.needsUpdate = true;
  }

  disposables.push(tailGeo);

  const tailPivot = new THREE.Group();
  tailPivot.name = 'brachio_tail_tier';

  const tailMesh = new THREE.Mesh(tailGeo, dorsalHideMat);
  tailMesh.castShadow = true;
  tailMesh.receiveShadow = true;
  tailPivot.add(tailMesh);

  const tailTipPivot = new THREE.Group();
  tailTipPivot.name = 'brachio_tail_tip_pivot';
  tailTipPivot.position.copy(midJoint);
  tailPivot.add(tailTipPivot);

  return { tailPivot, tailTipPivot };
}

/**
 * STANDALONE SUB-PART: Brachiosaurus Columnar Elephantine Forelimb & Clawed Foot
 */
export const BRACHIO_COLUMNAR_LEG_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'brachio_columnar_leg',
  shortLabel: 'Brachio Columnar Leg',
  name: 'Brachiosaurus Columnar Elephantine Forelimb & Foot Sub-Assembly',
  category: 'Creatures & Biomechanics',
  description:
    'Standalone analytical 2-bone IK Brachiosaurus columnar pillar leg with heavy deltoid musculature, deep horizontal elephantine knee/ankle hide folds, cushioned horseshoe foot pad, inner thumb claw, and 512px normal-mapped leather hide.',
  sliders: [
    { key: 'legScale', label: 'Columnar Limb Scale', min: 0.75, max: 1.4, step: 0.05, unit: '×' },
    { key: 'isHindLeg', label: 'Limb Type (0=Foreleg 1=Hindleg)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'muscleGirth', label: 'Columnar Muscle Girth', min: 0.8, max: 1.3, step: 0.05, unit: '×' },
    { key: 'strideFlex', label: 'Stride Step Flex', min: -0.6, max: 1.0, step: 0.05, unit: '' },
    { key: 'stepLiftM', label: 'Foot Lift Clearance', min: 0.0, max: 0.25, step: 0.01, unit: 'm' },
    { key: 'footHeightRatio', label: 'Cushioned Sole Pad Ratio', min: 0.8, max: 1.3, step: 0.05, unit: '×' },
  ],
  presets: [
    {
      id: 'brachio_foreleg_pillar',
      label: 'Towering Foreleg Pillar',
      recipe: makeCustomRecipe({
        customAssetId: 'brachio_columnar_leg',
        presetId: 'brachio_foreleg_pillar',
        name: 'Brachiosaurus Towering Columnar Foreleg & Thumb-Claw Foot',
        seed: 9602,
        geometryParams: {
          legScale: 1.0,
          isHindLeg: 0,
          muscleGirth: 1.04,
          strideFlex: 0.14,
          stepLiftM: 0.0,
          footHeightRatio: 1.0,
        },
        baseColor: '#6f695a',
        accentColor: '#c7bba0',
        roughness: 0.80,
        metalness: 0.02,
        clearcoat: 0.03,
        colliderStrategy: 'convex_hull',
        massKg: 620,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'brachio_hindleg_clawed',
      label: '3-Clawed Hindleg',
      recipe: makeCustomRecipe({
        customAssetId: 'brachio_columnar_leg',
        presetId: 'brachio_hindleg_clawed',
        name: 'Brachiosaurus Heavy Muscular Hindleg & 3-Claw Foot',
        seed: 9605,
        geometryParams: {
          legScale: 1.05,
          isHindLeg: 1,
          muscleGirth: 1.12,
          strideFlex: -0.10,
          stepLiftM: 0.0,
          footHeightRatio: 1.05,
        },
        baseColor: '#7a6c52',
        accentColor: '#d4c39f',
        roughness: 0.82,
        metalness: 0.02,
        clearcoat: 0.03,
        colliderStrategy: 'convex_hull',
        massKg: 540,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'brachio_bull_forelimb',
      label: 'Elder Bull Forelimb',
      recipe: makeCustomRecipe({
        customAssetId: 'brachio_columnar_leg',
        presetId: 'brachio_bull_forelimb',
        name: 'Brachiosaurus Heavy Weathered Slate Bull Forelimb',
        seed: 9606,
        geometryParams: {
          legScale: 1.15,
          isHindLeg: 0,
          muscleGirth: 1.22,
          strideFlex: 0.22,
          stepLiftM: 0.0,
          footHeightRatio: 1.12,
        },
        baseColor: '#525754',
        accentColor: '#b4afa0',
        roughness: 0.78,
        metalness: 0.03,
        clearcoat: 0.04,
        colliderStrategy: 'convex_hull',
        massKg: 760,
        foleyProfile: 'stone_crunch',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const legScale = THREE.MathUtils.clamp(g.legScale ?? 1.0, 0.75, 1.4);
    const isFront = Math.round(g.isHindLeg ?? 0) === 0;
    const muscleGirth = THREE.MathUtils.clamp(g.muscleGirth ?? 1.04, 0.8, 1.3);
    const strideFlex = THREE.MathUtils.clamp(g.strideFlex ?? 0.14, -0.6, 1.0);
    const stepLiftM = THREE.MathUtils.clamp(g.stepLiftM ?? 0.0, 0.0, 0.25);
    const footHeightRatio = THREE.MathUtils.clamp(g.footHeightRatio ?? 1.0, 0.8, 1.3);

    const disposables: Array<{ dispose: () => void }> = [];
    const baseHex = recipe.materialParams.baseColor || '#6f695a';
    const bellyHex = recipe.materialParams.accentColor || '#c7bba0';
    const tex = createBrachioSkinTextureSuite({
      seed: recipe.seed,
      baseColorHex: baseHex,
      bellyColorHex: bellyHex,
      disposables,
    });

    const legHideMat = new THREE.MeshStandardMaterial({
      color: tex.legHideMap ? 0xffffff : new THREE.Color(baseHex),
      map: tex.legHideMap,
      normalMap: tex.legHideNormalMap,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughness: 0.82,
      metalness: 0.02,
    });
    const keratinMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b352c,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.18,
    });
    disposables.push(legHideMat, keratinMat);

    const root = new THREE.Group();
    root.name = 'brachio_columnar_leg_root';

    const lenUpper = (isFront ? 0.88 : 0.68) * legScale;
    const lenLower = (isFront ? 0.88 : 0.64) * legScale;
    const footHeightM = 0.16 * legScale * footHeightRatio;
    const rig = buildBrachioColumnarLegRig({
      name: 'brachio_leg_single',
      isFront,
      sideSign: 1,
      lenUpper,
      lenLower,
      footHeightM,
      baseRadiusM: 0.22 * legScale * muscleGirth,
      legHideMat,
      keratinClawMat: keratinMat,
      disposables,
    });

    const socketY = (isFront ? 1.84 : 1.40) * legScale;
    const socketPos = new THREE.Vector3(0, socketY, 0);
    const footTarget = new THREE.Vector3(0, stepLiftM, strideFlex * 0.24 * legScale);
    rig.updatePose(socketPos, footTarget, stepLiftM > 0.01 ? 0.5 : 0);
    root.add(rig.rootGroup);

    return {
      root,
      needsContinuousLoop: true,
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
      update: (_dt, elapsedSec, explodeM) => {
        const phase = elapsedSec === 0 ? 0 : Math.sin(elapsedSec * 1.4);
        const lift = elapsedSec === 0 ? stepLiftM : Math.max(0, Math.cos(elapsedSec * 1.4)) * 0.16 * legScale;
        const zShift = elapsedSec === 0 ? strideFlex * 0.24 * legScale : phase * 0.28 * legScale;
        rig.updatePose(
          new THREE.Vector3(0, socketY + explodeM * 0.22, 0),
          new THREE.Vector3(0, lift, zShift),
          lift / Math.max(0.01, 0.16 * legScale),
        );
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const sc = THREE.MathUtils.clamp(recipe.geometryParams.legScale ?? 1.0, 0.75, 1.4);
    return `
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(${(0.24 * sc).toFixed(3)}, ${(0.20 * sc).toFixed(3)}, ${(1.72 * sc).toFixed(3)}, 16), primaryMat);
  pillar.position.set(0, ${(0.96 * sc).toFixed(3)}, 0);
  root.add(pillar);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(${(0.21 * sc).toFixed(3)}, ${(0.24 * sc).toFixed(3)}, ${(0.16 * sc).toFixed(3)}, 16), secondaryMat);
  foot.position.set(0, ${(0.08 * sc).toFixed(3)}, 0);
  root.add(foot);`;
  },
};
