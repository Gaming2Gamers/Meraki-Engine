import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import {
  alignObjectBetweenPoints,
  buildBishopTubeGeometry,
  extrudeSideProfile,
} from '../utils/geometryMath';
import { makeCustomRecipe } from './recipeHelper';

export interface TrickStairFlightBuildResult {
  stringerGeo: THREE.BufferGeometry;
  treadPivots: THREE.Group[];
  sharedTreadSlabGeo: THREE.BufferGeometry;
  sharedTreadTrimGeo: THREE.BufferGeometry;
  sharedTreadGlowGeo: THREE.BufferGeometry;
  linkageGroup: THREE.Group;
  pushrodLeft: THREE.Mesh;
  pushrodRight: THREE.Mesh;
  cylinderBarrelGeo: THREE.BufferGeometry;
  pushrodGeo: THREE.BufferGeometry;
  slideAngleRad: number;
}

/**
 * Builds an authentic notched sawtooth stringer flight (det = +1 side-profile extrusion)
 * with individually hinged chamfered treads, metallic nosing, rune safety strips, Victorian scrollwork
 * under-tread brackets, and dual under-slung hydraulic pushrods that smoothly articulate every tread
 * from horizontal walkable steps (trickSlide = 0) into a flush angled trap chute (trickSlide = 1)!
 */
export function buildTrickStairFlightParts(options: {
  stepCount: number;
  stairWidthM: number;
  stepRiseM: number;
  stepRunM: number;
  treadMat: THREE.Material;
  trimMat: THREE.Material;
  glowMat: THREE.Material;
  linkageMat: THREE.Material;
  startZ: number;
  startY: number;
}): TrickStairFlightBuildResult {
  const {
    stepCount,
    stairWidthM,
    stepRiseM,
    stepRunM,
    treadMat,
    trimMat,
    glowMat,
    linkageMat,
    startZ,
    startY,
  } = options;

  const nSteps = Math.max(4, Math.round(stepCount));
  const halfW = stairWidthM * 0.5;
  const slideAngleRad = Math.atan2(stepRiseM, stepRunM);

  // 1. Dual Notched Sawtooth Stringer Beams via positive-determinant extrudeSideProfile (x2d=+Z, y2d=+Y)
  const stringerShape = new THREE.Shape();
  const waistDrop = 0.22;
  stringerShape.moveTo(startZ, startY);
  for (let i = 0; i < nSteps; i++) {
    const z0 = startZ + i * stepRunM;
    const yTop = startY + (i + 1) * stepRiseM;
    stringerShape.lineTo(z0, yTop);
    stringerShape.lineTo(z0 + stepRunM, yTop);
  }
  const endZ = startZ + nSteps * stepRunM;
  const endY = startY + nSteps * stepRiseM;
  stringerShape.lineTo(endZ, Math.max(startY, endY - waistDrop));
  stringerShape.lineTo(startZ + Math.min(0.32, stepRunM * 1.4), startY);
  stringerShape.closePath();

  const stringerThickness = 0.065;
  const baseStringer = extrudeSideProfile(stringerShape, {
    depth: stringerThickness,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });

  const stringerParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const sg = baseStringer.clone();
    sg.translate(side * (halfW + stringerThickness * 0.45), 0, 0);
    stringerParts.push(sg);

    // Machined bronze pivot bearing bosses along outer stringer cheeks
    for (let i = 0; i < nSteps; i++) {
      const bz = startZ + (i + 0.5) * stepRunM;
      const by = startY + (i + 1) * stepRiseM - 0.024;
      const boss = new THREE.CylinderGeometry(0.022, 0.022, stringerThickness + 0.026, 10);
      boss.rotateZ(Math.PI / 2);
      boss.translate(side * (halfW + stringerThickness * 0.45), by, bz);
      stringerParts.push(boss);
    }
  }
  baseStringer.dispose();
  const stringerGeo = mergeStaticGeometries(stringerParts);

  // 2. Shared Articulating Tread Slab, Metallic Nosing + Cam Crank Ears & Rune Strip
  const treadThick = 0.044;
  const treadDepth = stepRunM + 0.032; // Slight architectural nosing overhang
  const sharedTreadSlabGeo = makeChamferedBoxGeo(stairWidthM - 0.014, treadThick, treadDepth, 0.008, 1);

  const trimParts: THREE.BufferGeometry[] = [];
  // Front bullnose brass/steel anti-slip edging
  const bullnose = new THREE.CylinderGeometry(treadThick * 0.48, treadThick * 0.48, stairWidthM - 0.012, 12);
  bullnose.rotateZ(Math.PI / 2);
  bullnose.translate(0, 0, -treadDepth * 0.5 + 0.004);
  trimParts.push(bullnose);

  // Full-width steel axle rod & under-tread cam crank arms + pierced scrollwork ring
  const axle = new THREE.CylinderGeometry(0.014, 0.014, stairWidthM + 0.08, 10);
  axle.rotateZ(Math.PI / 2);
  axle.translate(0, -treadThick * 0.52, 0);
  trimParts.push(axle);

  for (const side of [-1, 1]) {
    const crankArm = makeChamferedBoxGeo(0.024, 0.11, 0.036, 0.004, 1);
    crankArm.translate(side * (halfW - 0.10), -treadThick * 0.5 - 0.05, 0);
    trimParts.push(crankArm);

    const clevisPin = new THREE.CylinderGeometry(0.014, 0.014, 0.055, 8);
    clevisPin.rotateZ(Math.PI / 2);
    clevisPin.translate(side * (halfW - 0.10), -treadThick * 0.5 - 0.095, 0);
    trimParts.push(clevisPin);

    // Victorian cast-iron spandrel ring bracket under tread
    const scrollRing = new THREE.TorusGeometry(0.038, 0.008, 6, 14);
    scrollRing.rotateY(Math.PI / 2);
    scrollRing.translate(side * (halfW - 0.18), -treadThick * 0.5 - 0.044, -0.02);
    trimParts.push(scrollRing);
  }
  const sharedTreadTrimGeo = mergeStaticGeometries(trimParts);

  const sharedTreadGlowGeo = new THREE.BoxGeometry(stairWidthM * 0.76, 0.008, 0.018);
  sharedTreadGlowGeo.translate(0, treadThick * 0.5 + 0.002, -treadDepth * 0.36);

  const treadPivots: THREE.Group[] = [];
  for (let i = 0; i < nSteps; i++) {
    const pz = startZ + (i + 0.5) * stepRunM;
    const py = startY + (i + 1) * stepRiseM - treadThick * 0.5;
    const pivot = new THREE.Group();
    pivot.position.set(0, py, pz);
    pivot.userData.baseY = py;
    pivot.userData.stepIdx = i;

    const mSlab = new THREE.Mesh(sharedTreadSlabGeo, treadMat);
    const mTrim = new THREE.Mesh(sharedTreadTrimGeo, trimMat);
    const mGlow = new THREE.Mesh(sharedTreadGlowGeo, glowMat);
    mSlab.castShadow = true;
    mSlab.receiveShadow = true;
    mTrim.castShadow = true;
    pivot.add(mSlab, mTrim, mGlow);
    treadPivots.push(pivot);
  }

  // 3. Dual Under-Slung Hydraulic Actuator Cylinders & Synchronized Tie-Bar Pushrods
  const linkageGroup = new THREE.Group();
  linkageGroup.name = 'stair_actuator_linkage';

  const cylParts: THREE.BufferGeometry[] = [];
  const pA = new THREE.Vector3(0, startY + stepRiseM * 0.35, startZ + stepRunM * 0.45);
  const pB = new THREE.Vector3(0, startY + nSteps * stepRiseM * 0.38, startZ + nSteps * stepRunM * 0.44);
  const cylDir = new THREE.Vector3().subVectors(pB, pA);
  const cylLen = Math.max(0.28, cylDir.length());
  const cylQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), cylDir.clone().normalize());
  const cylMid = pA.clone().add(pB).multiplyScalar(0.5);

  for (const side of [-1, 1]) {
    const barrel = new THREE.CylinderGeometry(0.036, 0.036, cylLen, 12);
    barrel.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(side * (halfW - 0.10), cylMid.y - 0.11, cylMid.z),
        cylQ,
        new THREE.Vector3(1, 1, 1),
      ),
    );
    cylParts.push(barrel);

    const mountBracket = makeChamferedBoxGeo(0.06, 0.09, 0.12, 0.008, 1);
    mountBracket.translate(side * (halfW - 0.10), startY + 0.045, startZ + stepRunM * 0.42);
    cylParts.push(mountBracket);
  }
  const cylinderBarrelGeo = mergeStaticGeometries(cylParts);
  const cylMesh = new THREE.Mesh(cylinderBarrelGeo, linkageMat);
  cylMesh.castShadow = true;
  linkageGroup.add(cylMesh);

  // Unit-Y pushrod geometry aligned dynamically in updateTrickSlide()
  const pushrodGeo = new THREE.CylinderGeometry(0.016, 0.016, 1.0, 10);
  const pushrodLeft = new THREE.Mesh(pushrodGeo, trimMat);
  const pushrodRight = new THREE.Mesh(pushrodGeo, trimMat);
  pushrodLeft.castShadow = true;
  pushrodRight.castShadow = true;
  linkageGroup.add(pushrodLeft, pushrodRight);

  return {
    stringerGeo,
    treadPivots,
    sharedTreadSlabGeo,
    sharedTreadTrimGeo,
    sharedTreadGlowGeo,
    linkageGroup,
    pushrodLeft,
    pushrodRight,
    cylinderBarrelGeo,
    pushrodGeo,
    slideAngleRad,
  };
}

/**
 * Articulates all hinged treads and dual under-tread pushrods for Trick-Slide percentage [0..1].
 */
export function applyTrickSlideKinematics(
  flight: TrickStairFlightBuildResult,
  trickSlide01: number,
  stairWidthM: number,
  explodeM = 0,
): void {
  const t = THREE.MathUtils.clamp(trickSlide01, 0, 1);
  // Rotate treads forward (-X rotation when ascending along +Z from lower Z to higher Z)
  const targetRotX = -t * flight.slideAngleRad;
  const n = flight.treadPivots.length;
  for (let i = 0; i < n; i++) {
    const p = flight.treadPivots[i];
    const baseY = (p.userData.baseY as number) ?? p.position.y;
    p.rotation.x = targetRotX;
    p.position.y = baseY + explodeM * 0.42;
  }

  if (n >= 2) {
    const first = flight.treadPivots[0];
    const last = flight.treadPivots[n - 1];
    const crankLen = 0.115;
    const cOffY = -Math.cos(targetRotX) * crankLen;
    const cOffZ = -Math.sin(targetRotX) * crankLen;
    const halfX = stairWidthM * 0.5 - 0.10;

    for (const [side, mesh] of [
      [-1, flight.pushrodLeft],
      [1, flight.pushrodRight],
    ] as const) {
      const a = new THREE.Vector3(side * halfX, first.position.y + cOffY, first.position.z + cOffZ);
      const b = new THREE.Vector3(side * halfX, last.position.y + cOffY, last.position.z + cOffZ);
      const len = alignObjectBetweenPoints(mesh, a, b);
      mesh.scale.set(1, Math.max(0.1, len + 0.08), 1);
    }
  }
}

export interface NewelAndBalustradeBuildResult {
  newelStoneGeo: THREE.BufferGeometry;
  balusterRailGeo: THREE.BufferGeometry;
  crystalFinialGeo: THREE.BufferGeometry;
}

/**
 * Builds sculpted architectural Newel Posts (chamfered plinth, paneled column, collar molding,
 * octahedral crystal lantern finial) + turned spindle/gothic balusters + Bishop-frame continuous handrail.
 */
export function buildNewelAndBalustradeParts(options: {
  startPoint: THREE.Vector3;
  endPoint: THREE.Vector3;
  railHeightM: number;
  balusterCount: number;
  balusterStyle: number; // 0 = Turned Classic Spindle, 1 = Industrial Twin-Bar, 2 = Gothic Spear
  includeEndNewel: boolean;
  finialScale: number;
}): NewelAndBalustradeBuildResult {
  const {
    startPoint,
    endPoint,
    railHeightM,
    balusterCount,
    balusterStyle,
    includeEndNewel,
    finialScale,
  } = options;

  const newelParts: THREE.BufferGeometry[] = [];
  const railParts: THREE.BufferGeometry[] = [];
  const crystalParts: THREE.BufferGeometry[] = [];

  const addNewelAt = (pt: THREE.Vector3) => {
    const postH = railHeightM + 0.12;
    const plinth = makeChamferedBoxGeo(0.20, 0.18, 0.20, 0.014, 1);
    plinth.translate(pt.x, pt.y + 0.09, pt.z);
    newelParts.push(plinth);

    const shaft = makeChamferedBoxGeo(0.135, postH - 0.24, 0.135, 0.016, 1);
    shaft.translate(pt.x, pt.y + 0.18 + (postH - 0.24) * 0.5, pt.z);
    newelParts.push(shaft);

    const cap = makeChamferedBoxGeo(0.185, 0.065, 0.185, 0.012, 1);
    cap.translate(pt.x, pt.y + postH - 0.03, pt.z);
    newelParts.push(cap);

    // Brass finial cradle + glowing octahedral crystal lantern
    const fs = THREE.MathUtils.clamp(finialScale, 0.5, 1.5);
    const neck = new THREE.CylinderGeometry(0.038 * fs, 0.056 * fs, 0.055 * fs, 10);
    neck.translate(pt.x, pt.y + postH + 0.025 * fs, pt.z);
    railParts.push(neck);

    const crystal = new THREE.OctahedronGeometry(0.062 * fs, 0);
    crystal.scale(0.85, 1.45, 0.85);
    crystal.translate(pt.x, pt.y + postH + 0.125 * fs, pt.z);
    crystalParts.push(crystal);
  };

  addNewelAt(startPoint);
  if (includeEndNewel) addNewelAt(endPoint);

  // Turned balusters / Gothic spears / Industrial twin-bars between start and end
  const count = Math.max(2, Math.round(balusterCount));
  for (let i = 1; i <= count; i++) {
    const frac = i / (count + 1);
    const bx = THREE.MathUtils.lerp(startPoint.x, endPoint.x, frac);
    const by = THREE.MathUtils.lerp(startPoint.y, endPoint.y, frac);
    const bz = THREE.MathUtils.lerp(startPoint.z, endPoint.z, frac);

    if (balusterStyle === 0) {
      // Turned lathe spindle baluster
      const prof = [
        new THREE.Vector2(0.026, 0),
        new THREE.Vector2(0.024, railHeightM * 0.14),
        new THREE.Vector2(0.014, railHeightM * 0.28),
        new THREE.Vector2(0.030, railHeightM * 0.48),
        new THREE.Vector2(0.013, railHeightM * 0.72),
        new THREE.Vector2(0.022, railHeightM * 0.92),
        new THREE.Vector2(0.020, railHeightM),
      ];
      const lathe = new THREE.LatheGeometry(prof, 10);
      lathe.translate(bx, by, bz);
      railParts.push(lathe);
    } else if (balusterStyle === 1) {
      // Industrial square stanchion
      const bar = makeChamferedBoxGeo(0.028, railHeightM, 0.028, 0.004, 1);
      bar.translate(bx, by + railHeightM * 0.5, bz);
      railParts.push(bar);
    } else {
      // Gothic pointed spear picket + trefoil collar
      const rod = new THREE.CylinderGeometry(0.013, 0.015, railHeightM * 0.92, 8);
      rod.translate(bx, by + railHeightM * 0.46, bz);
      railParts.push(rod);

      const collar = new THREE.TorusGeometry(0.026, 0.007, 6, 12);
      collar.rotateY(Math.PI / 2);
      collar.translate(bx, by + railHeightM * 0.68, bz);
      railParts.push(collar);
    }
  }

  // Twist-free Bishop-frame continuous handrail tube
  const railCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(startPoint.x, startPoint.y + railHeightM, startPoint.z),
    new THREE.Vector3(
      (startPoint.x + endPoint.x) * 0.5,
      (startPoint.y + endPoint.y) * 0.5 + railHeightM,
      (startPoint.z + endPoint.z) * 0.5,
    ),
    new THREE.Vector3(endPoint.x, endPoint.y + railHeightM, endPoint.z),
  ]);
  const topRail = buildBishopTubeGeometry(railCurve, 14, 10, () => 0.028);
  railParts.push(topRail);

  const shoeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(startPoint.x, startPoint.y + 0.016, startPoint.z),
    new THREE.Vector3(
      (startPoint.x + endPoint.x) * 0.5,
      (startPoint.y + endPoint.y) * 0.5 + 0.016,
      (startPoint.z + endPoint.z) * 0.5,
    ),
    new THREE.Vector3(endPoint.x, endPoint.y + 0.016, endPoint.z),
  ]);
  railParts.push(buildBishopTubeGeometry(shoeCurve, 12, 8, () => 0.022));

  if (balusterStyle === 1) {
    // Mid knee-rail for industrial catwalk safety
    const midCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(startPoint.x, startPoint.y + railHeightM * 0.52, startPoint.z),
      new THREE.Vector3(endPoint.x, endPoint.y + railHeightM * 0.52, endPoint.z),
    ]);
    railParts.push(buildBishopTubeGeometry(midCurve, 8, 8, () => 0.016));
  }

  const ensure = (arr: THREE.BufferGeometry[]) =>
    arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.004, 0.004, 0.004);

  return {
    newelStoneGeo: ensure(newelParts),
    balusterRailGeo: ensure(railParts),
    crystalFinialGeo: ensure(crystalParts),
  };
}

/**
 * SUB-PART 1: 100F Trick-Slide Articulating Step Linkage
 */
export const STAIR_TRICK_MECHANISM_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'stair_trick_mechanism',
  shortLabel: 'Trick-Slide Step Linkage',
  name: '100F Mechanical Trick-Slide Stair Linkage & Hydraulic Pushrods',
  category: 'Architecture & Traversal',
  description:
    'Modular notched sawtooth stair stringers with individually hinged chamfered treads, metallic bullnose trim, Victorian under-tread cam brackets, and dual hydraulic pushrods articulating steps into a trap chute.',
  sliders: [
    { key: 'stepCount', label: 'Hinged Step Count', min: 5, max: 12, step: 1, unit: '' },
    { key: 'stairWidthM', label: 'Tread Clear Width', min: 0.9, max: 1.9, step: 0.05, unit: 'm' },
    { key: 'stepRiseM', label: 'Riser Height', min: 0.13, max: 0.21, step: 0.01, unit: 'm' },
    { key: 'stepRunM', label: 'Tread Run Depth', min: 0.22, max: 0.30, step: 0.01, unit: 'm' },
    { key: 'trickSlide', label: 'Trick-Slide Chute', min: 0, max: 1.0, step: 0.02, unit: '' },
    { key: 'autoCycleSpeed', label: 'Live Trap Cycle Speed', min: 0, max: 1.5, step: 0.1, unit: 'Hz' },
  ],
  presets: [
    {
      id: 'trick_half_deployed',
      label: 'Mid-Stroke Inspection',
      recipe: makeCustomRecipe({
        customAssetId: 'stair_trick_mechanism',
        presetId: 'trick_half_deployed',
        name: '100F Trick-Slide Step Linkage (Mid-Stroke)',
        seed: 9201,
        geometryParams: {
          stepCount: 8,
          stairWidthM: 1.35,
          stepRiseM: 0.16,
          stepRunM: 0.25,
          trickSlide: 0.42,
          autoCycleSpeed: 0.4,
        },
        baseColor: '#6d5038',
        accentColor: '#d4a442',
        roughness: 0.52,
        metalness: 0.38,
        colliderStrategy: 'convex_hull',
        massKg: 380,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'trick_walkable_locked',
      label: 'Walkable Locked Flight',
      recipe: makeCustomRecipe({
        customAssetId: 'stair_trick_mechanism',
        presetId: 'trick_walkable_locked',
        name: 'Locked Walkable Sawtooth Stair Assembly',
        seed: 9202,
        geometryParams: {
          stepCount: 9,
          stairWidthM: 1.45,
          stepRiseM: 0.16,
          stepRunM: 0.25,
          trickSlide: 0.0,
          autoCycleSpeed: 0.0,
        },
        baseColor: '#7c818a',
        accentColor: '#c79a3b',
        roughness: 0.64,
        metalness: 0.25,
        colliderStrategy: 'convex_hull',
        massKg: 440,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'trick_full_chute',
      label: 'Full Trap Chute (100%)',
      recipe: makeCustomRecipe({
        customAssetId: 'stair_trick_mechanism',
        presetId: 'trick_full_chute',
        name: '100F Dungeon Trap Slide Chute Engaged',
        seed: 9203,
        geometryParams: {
          stepCount: 8,
          stairWidthM: 1.35,
          stepRiseM: 0.17,
          stepRunM: 0.24,
          trickSlide: 1.0,
          autoCycleSpeed: 0.0,
        },
        baseColor: '#2c313b',
        accentColor: '#38bdf8',
        roughness: 0.38,
        metalness: 0.65,
        colliderStrategy: 'convex_hull',
        massKg: 410,
        foleyProfile: 'metal_clang',
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const stepCount = THREE.MathUtils.clamp(Math.round(gp.stepCount ?? 8), 5, 12);
    const stairWidthM = THREE.MathUtils.clamp(gp.stairWidthM ?? 1.35, 0.9, 1.9);
    const stepRiseM = THREE.MathUtils.clamp(gp.stepRiseM ?? 0.16, 0.13, 0.21);
    const stepRunM = THREE.MathUtils.clamp(gp.stepRunM ?? 0.25, 0.22, 0.30);
    const trickSlide = THREE.MathUtils.clamp(gp.trickSlide ?? 0.42, 0, 1);
    const autoCycleSpeed = THREE.MathUtils.clamp(gp.autoCycleSpeed ?? 0, 0, 1.5);

    const stringerMat = new THREE.MeshStandardMaterial({
      color: 0x262c36,
      metalness: 0.78,
      roughness: 0.34,
    });
    const treadMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#6d5038'),
      roughness: recipe.materialParams.roughness ?? 0.55,
      metalness: 0.15,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#d4a442'),
      metalness: 0.86,
      roughness: 0.24,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: new THREE.Color(recipe.materialParams.accentColor || '#38bdf8'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    const totalRun = stepCount * stepRunM;
    const startZ = -totalRun * 0.5;
    const flight = buildTrickStairFlightParts({
      stepCount,
      stairWidthM,
      stepRiseM,
      stepRunM,
      treadMat,
      trimMat,
      glowMat,
      linkageMat: stringerMat,
      startZ,
      startY: 0.04,
    });

    // Steel base skid rails tying left & right stringers
    const skidParts: THREE.BufferGeometry[] = [];
    for (const tz of [startZ + 0.14, -startZ - 0.14]) {
      const tie = makeChamferedBoxGeo(stairWidthM + 0.18, 0.05, 0.10, 0.008, 1);
      tie.translate(0, 0.025, tz);
      skidParts.push(tie);
    }
    const rearPostH = stepCount * stepRiseM;
    for (const side of [-1, 1]) {
      const post = makeChamferedBoxGeo(0.07, rearPostH, 0.08, 0.01, 1);
      post.translate(side * (stairWidthM * 0.5 + 0.03), rearPostH * 0.5, -startZ - 0.06);
      skidParts.push(post);
    }
    const fullStringerGeo = mergeStaticGeometries([flight.stringerGeo, ...skidParts]);

    const root = new THREE.Group();
    root.name = 'stair_trick_mechanism_root';

    const stringerTier = new THREE.Group();
    stringerTier.name = 'stair_notched_stringers';
    const mStr = new THREE.Mesh(fullStringerGeo, stringerMat);
    mStr.castShadow = true;
    mStr.receiveShadow = true;
    stringerTier.add(mStr);

    const treadsTier = new THREE.Group();
    treadsTier.name = 'stair_pivoting_treads';
    flight.treadPivots.forEach((p) => treadsTier.add(p));

    applyTrickSlideKinematics(flight, trickSlide, stairWidthM, 0);

    root.add(stringerTier, treadsTier, flight.linkageGroup);

    return {
      root,
      needsContinuousLoop: autoCycleSpeed > 0.01,
      update(_dt, elapsed, explodeM) {
        const liveSlide =
          autoCycleSpeed > 0.01
            ? 0.5 + 0.5 * Math.sin(elapsed * autoCycleSpeed * Math.PI * 2)
            : trickSlide;
        applyTrickSlideKinematics(flight, liveSlide, stairWidthM, explodeM);
        flight.linkageGroup.position.y = -explodeM * 0.35;
      },
      dispose() {
        [
          fullStringerGeo,
          flight.sharedTreadSlabGeo,
          flight.sharedTreadTrimGeo,
          flight.sharedTreadGlowGeo,
          flight.cylinderBarrelGeo,
          flight.pushrodGeo,
          stringerMat,
          treadMat,
          trimMat,
          glowMat,
        ].forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const n = THREE.MathUtils.clamp(Math.round(recipe.geometryParams.stepCount ?? 8), 5, 12);
    const w = THREE.MathUtils.clamp(recipe.geometryParams.stairWidthM ?? 1.35, 0.9, 1.9);
    return `
  for (let i = 0; i < ${n}; i++) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(${w.toFixed(2)}, 0.045, 0.27), primaryMat);
    tread.position.set(0, 0.16 * (i + 1), -1.0 + i * 0.25);
    root.add(tread);
  }`;
  },
};

/**
 * SUB-PART 2: Architectural Balustrade, Spindles & Crystal Newel Post
 */
export const STAIR_BALUSTRADE_NEWEL_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'stair_balustrade_newel',
  shortLabel: 'Balustrade & Newel Post',
  name: 'Architectural Balustrade, Turned Spindles & Crystal Lantern Newel',
  category: 'Architecture & Traversal',
  description:
    'Monumental stair guardrail module featuring chamfered stone/timber newel columns, turned lathe spindles or Gothic spear pickets, Bishop-frame continuous handrail, and glowing crystal lantern finials.',
  sliders: [
    { key: 'spanLengthM', label: 'Balustrade Span', min: 1.1, max: 2.8, step: 0.05, unit: 'm' },
    { key: 'slopeRiseM', label: 'Slope Elevation Rise', min: 0.0, max: 1.4, step: 0.05, unit: 'm' },
    { key: 'railHeightM', label: 'Handrail Height', min: 0.82, max: 1.15, step: 0.02, unit: 'm' },
    { key: 'balusterCount', label: 'Baluster Spindles', min: 4, max: 14, step: 1, unit: '' },
    { key: 'balusterStyle', label: 'Style (0=Turned 1=Industrial 2=Gothic)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'finialScale', label: 'Crystal Finial Scale', min: 0.6, max: 1.4, step: 0.05, unit: '×' },
  ],
  presets: [
    {
      id: 'bal_cathedral_spindles',
      label: 'Cathedral Turned Spindles',
      recipe: makeCustomRecipe({
        customAssetId: 'stair_balustrade_newel',
        presetId: 'bal_cathedral_spindles',
        name: 'Cathedral Turned Spindle Balustrade & Crystal Newels',
        seed: 9211,
        geometryParams: {
          spanLengthM: 1.85,
          slopeRiseM: 0.75,
          railHeightM: 0.96,
          balusterCount: 8,
          balusterStyle: 0,
          finialScale: 1.1,
        },
        baseColor: '#8d8f95',
        accentColor: '#d4a442',
        roughness: 0.62,
        metalness: 0.35,
        colliderStrategy: 'obb',
        massKg: 190,
        foleyProfile: 'stone_crunch',
        vrmAnchors: [
          { id: 'handrail_grip_r', role: 'hand_grip_r', position: [0, 1.34, 0], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'bal_industrial_guard',
      label: 'Industrial Catwalk Rail',
      recipe: makeCustomRecipe({
        customAssetId: 'stair_balustrade_newel',
        presetId: 'bal_industrial_guard',
        name: 'Heavy Industrial Twin-Bar Guardrail',
        seed: 9212,
        geometryParams: {
          spanLengthM: 2.1,
          slopeRiseM: 0.0,
          railHeightM: 1.04,
          balusterCount: 7,
          balusterStyle: 1,
          finialScale: 0.85,
        },
        baseColor: '#2a303b',
        accentColor: '#f59e0b',
        roughness: 0.36,
        metalness: 0.82,
        colliderStrategy: 'obb',
        massKg: 135,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'handrail_grip_r', role: 'hand_grip_r', position: [0, 1.08, 0], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'bal_gothic_spear',
      label: 'Gothic Iron & Mana Finial',
      recipe: makeCustomRecipe({
        customAssetId: 'stair_balustrade_newel',
        presetId: 'bal_gothic_spear',
        name: 'Gothic Forged Spear Balustrade & Arcane Finials',
        seed: 9213,
        geometryParams: {
          spanLengthM: 1.75,
          slopeRiseM: 0.9,
          railHeightM: 0.98,
          balusterCount: 9,
          balusterStyle: 2,
          finialScale: 1.25,
        },
        baseColor: '#272a34',
        accentColor: '#38bdf8',
        roughness: 0.44,
        metalness: 0.68,
        colliderStrategy: 'obb',
        massKg: 210,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'handrail_grip_r', role: 'hand_grip_r', position: [0, 1.42, 0], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const spanLen = THREE.MathUtils.clamp(gp.spanLengthM ?? 1.85, 1.0, 2.9);
    const slopeRise = THREE.MathUtils.clamp(gp.slopeRiseM ?? 0.75, 0, 1.5);
    const railH = THREE.MathUtils.clamp(gp.railHeightM ?? 0.96, 0.8, 1.2);
    const balCount = THREE.MathUtils.clamp(Math.round(gp.balusterCount ?? 8), 4, 14);
    const balStyle = Math.round(gp.balusterStyle ?? 0);
    const finialScale = THREE.MathUtils.clamp(gp.finialScale ?? 1.1, 0.5, 1.5);

    const pStart = new THREE.Vector3(0, 0.06, -spanLen * 0.5);
    const pEnd = new THREE.Vector3(0, 0.06 + slopeRise, spanLen * 0.5);

    // Sloped curb stringer shoe connecting bottom of newels & balusters
    const shoeDir = new THREE.Vector3().subVectors(pEnd, pStart);
    const shoeLen = shoeDir.length();
    const shoeGeo = makeChamferedBoxGeo(0.22, 0.07, shoeLen + 0.24, 0.01, 1);
    const shoeAngle = Math.atan2(slopeRise, spanLen);
    shoeGeo.rotateX(-shoeAngle);
    shoeGeo.translate(0, 0.035 + slopeRise * 0.5, 0);

    // Rear support stanchion under upper newel when sloped
    const baseParts: THREE.BufferGeometry[] = [shoeGeo];
    if (slopeRise > 0.08) {
      const leg = makeChamferedBoxGeo(0.16, slopeRise + 0.06, 0.16, 0.012, 1);
      leg.translate(0, (slopeRise + 0.06) * 0.5, spanLen * 0.5);
      baseParts.push(leg);
    }

    const built = buildNewelAndBalustradeParts({
      startPoint: pStart,
      endPoint: pEnd,
      railHeightM: railH,
      balusterCount: balCount,
      balusterStyle: balStyle,
      includeEndNewel: true,
      finialScale,
    });

    const fullNewelGeo = mergeStaticGeometries([...baseParts, built.newelStoneGeo]);

    const newelMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#8d8f95'),
      roughness: recipe.materialParams.roughness ?? 0.62,
      metalness: recipe.materialParams.metalness ?? 0.35,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#d4a442'),
      metalness: 0.85,
      roughness: 0.24,
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xe0f7ff,
      emissive: new THREE.Color(recipe.materialParams.accentColor || '#38bdf8'),
      emissiveIntensity: 1.9,
      roughness: 0.12,
    });

    const root = new THREE.Group();
    root.name = 'stair_balustrade_newel_root';

    const colTier = new THREE.Group();
    colTier.name = 'newel_post_column';
    const mCol = new THREE.Mesh(fullNewelGeo, newelMat);
    mCol.castShadow = true;
    mCol.receiveShadow = true;
    colTier.add(mCol);

    const railTier = new THREE.Group();
    railTier.name = 'balustrade_spindles_rail';
    const mRail = new THREE.Mesh(built.balusterRailGeo, railMat);
    mRail.castShadow = true;
    railTier.add(mRail);

    const finialTier = new THREE.Group();
    finialTier.name = 'newel_crystal_finial';
    finialTier.add(new THREE.Mesh(built.crystalFinialGeo, crystalMat));

    root.add(colTier, railTier, finialTier);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        railTier.position.x = explodeM * 0.45;
        finialTier.position.y = explodeM * 0.75;
      },
      dispose() {
        [
          fullNewelGeo,
          built.balusterRailGeo,
          built.crystalFinialGeo,
          newelMat,
          railMat,
          crystalMat,
        ].forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const span = THREE.MathUtils.clamp(recipe.geometryParams.spanLengthM ?? 1.85, 1.0, 2.9);
    const h = THREE.MathUtils.clamp(recipe.geometryParams.railHeightM ?? 0.96, 0.8, 1.2);
    return `
  for (const sgn of [-1, 1]) {
    const newel = new THREE.Mesh(new THREE.BoxGeometry(0.16, ${(h + 0.14).toFixed(2)}, 0.16), primaryMat);
    newel.position.set(0, ${((h + 0.14) * 0.5).toFixed(2)}, sgn * ${(span * 0.5).toFixed(2)});
    root.add(newel);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, ${span.toFixed(2)}), accentMat);
  rail.position.set(0, ${h.toFixed(2)}, 0);
  root.add(rail);`;
  },
};
