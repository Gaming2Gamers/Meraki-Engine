import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import {
  createHeavyEquipmentTextures,
  extrudeSideProfileYZ,
  makeBoltedFlangeRingGeo,
  makeHydraulicHoseGeo,
  solveFourBarDogboneLinkage,
} from './heavyEquipmentMath';
import {
  createSymmetricTwinCylinderRig,
  solveSymmetricTwinCylinderRig,
  TwinCylinderRig,
} from './excavatorTrackDrive';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
} from '../utils/chamferGeometry';

const _PLUS_Y = new THREE.Vector3(0, 1, 0);
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();

export function buildExcavatorWorkToolParts(
  toolType: number,
  bucketW: number,
  hasQuickCoupler = true,
): {
  chassisGeo: THREE.BufferGeometry;
  bodyGeo: THREE.BufferGeometry;
  steelGeo: THREE.BufferGeometry;
} {
  const chassisParts: THREE.BufferGeometry[] = [];
  const bodyParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];

  // Optional Hydraulic Quick-Coupler Wedge Lock Head & Rear Forged Lifting Eye Hook
  if (hasQuickCoupler) {
    const qcBody = createChamferedBoxGeometry(0.42, 0.16, 0.44, 0.016, 1);
    qcBody.translate(0, 0.10, 0.12);
    chassisParts.push(qcBody);

    const lockPin = createChamferedCylinderGeometry(0.036, 0.036, 0.48, 12, 0.005);
    lockPin.rotateZ(Math.PI / 2);
    lockPin.translate(0, 0.06, 0.28);
    steelParts.push(lockPin);

    // Rear forged crane lifting eye hook
    const liftEye = new THREE.TorusGeometry(0.055, 0.018, 7, 14);
    liftEye.rotateY(Math.PI / 2);
    liftEye.translate(0, 0.12, 0.36);
    steelParts.push(liftEye);
  }

  if (toolType === 0 || toolType === 2) {
    // Volute J-Curve Heavy Rock Bucket + Side Shroud Cutters + Cast Heel Wear Strips + 5 Forged Ripper Teeth
    const w = bucketW;
    const shell = new THREE.Shape();
    shell.moveTo(0.0, 0.14);
    shell.lineTo(0.18, 0.16);
    shell.quadraticCurveTo(0.56, 0.08, 0.72, -0.34);
    shell.quadraticCurveTo(0.76, -0.66, 0.34, -0.78);
    shell.lineTo(-0.08, -0.72);
    shell.lineTo(-0.06, -0.64);
    shell.lineTo(0.32, -0.68);
    shell.quadraticCurveTo(0.64, -0.58, 0.62, -0.32);
    shell.quadraticCurveTo(0.46, 0.02, 0.0, 0.06);
    shell.closePath();
    chassisParts.push(extrudeSideProfileYZ(shell, w - 0.06, 0.008, 20));

    // Cast hardened exterior heel wear strips curving around bucket spine
    for (const s of [-0.30, 0, 0.30]) {
      const wearArc = new THREE.TorusGeometry(0.34, 0.022, 6, 12, Math.PI * 0.72);
      wearArc.rotateY(Math.PI / 2);
      wearArc.rotateX(-Math.PI * 0.22);
      wearArc.translate(s * w, -0.44, 0.40);
      steelParts.push(wearArc);
    }

    const cheek = new THREE.Shape();
    cheek.moveTo(0.0, 0.14);
    cheek.lineTo(0.24, 0.14);
    cheek.quadraticCurveTo(0.68, -0.10, 0.72, -0.36);
    cheek.quadraticCurveTo(0.74, -0.66, 0.34, -0.78);
    cheek.lineTo(-0.06, -0.68);
    cheek.quadraticCurveTo(0.10, -0.26, 0.0, 0.14);
    for (const s of [-1, 1]) {
      const c = extrudeSideProfileYZ(cheek, 0.034, 0.005, 14);
      c.translate(s * (w * 0.5 - 0.017), 0, 0);
      bodyParts.push(c);

      // Bolt-on jagged side-cutter shroud bar
      const cutter = createChamferedBoxGeometry(0.026, 0.42, 0.075, 0.005, 1);
      cutter.rotateX(0.12);
      cutter.translate(s * (w * 0.5 + 0.005), -0.32, -0.02);
      steelParts.push(cutter);

      const ear = createChamferedBoxGeometry(0.056, 0.25, 0.40, 0.01, 1);
      ear.translate(s * 0.18, 0.10, 0.14);
      chassisParts.push(ear);
    }

    // 5 Forged Rock Ripper Teeth + Adapter Shanks
    for (let t = 0; t < 5; t++) {
      const u = (t / 4) * 2 - 1;
      const shank = createChamferedBoxGeometry(0.062, 0.075, 0.12, 0.009, 1);
      shank.translate(u * (w * 0.40), -0.69, -0.04);
      chassisParts.push(shank);

      const tooth = new THREE.ConeGeometry(0.038, 0.22, 4);
      tooth.rotateZ(Math.PI * 0.25);
      tooth.rotateX(-Math.PI * 0.54);
      tooth.translate(u * (w * 0.40), -0.70, -0.17);
      steelParts.push(tooth);
    }

    if (toolType === 2) {
      // Opposing Serrated Hydraulic Demolition Thumb + Dedicated Mini-Actuator Cylinder
      for (const s of [-0.22, 0, 0.22]) {
        const tine = createChamferedBoxGeometry(0.052, 0.50, 0.095, 0.009, 1);
        tine.rotateX(0.45);
        tine.translate(s, -0.38, -0.25);
        bodyParts.push(tine);
      }
      const thumbBar = createChamferedBoxGeometry(w * 0.64, 0.075, 0.085, 0.011, 1);
      thumbBar.translate(0, -0.52, -0.32);
      steelParts.push(thumbBar);

      // Dedicated thumb hydraulic ram
      const thumbCyl = new THREE.CylinderGeometry(0.038, 0.038, 0.34, 10);
      thumbCyl.rotateX(0.85);
      thumbCyl.translate(0, -0.18, -0.24);
      chassisParts.push(thumbCyl);
      const thumbRod = new THREE.CylinderGeometry(0.022, 0.022, 0.24, 10);
      thumbRod.rotateX(0.85);
      thumbRod.translate(0, -0.30, -0.34);
      steelParts.push(thumbRod);
    }
  } else if (toolType === 1) {
    // Wide Smooth Grading / Ditching Bucket + Drain Holes & Gusset Braces
    const w = bucketW * 1.48;
    const shell = new THREE.Shape();
    shell.moveTo(0.0, 0.14);
    shell.lineTo(0.16, 0.15);
    shell.quadraticCurveTo(0.46, 0.04, 0.58, -0.28);
    shell.quadraticCurveTo(0.60, -0.54, 0.24, -0.60);
    shell.lineTo(-0.14, -0.56);
    shell.lineTo(-0.12, -0.50);
    shell.lineTo(0.24, -0.53);
    shell.quadraticCurveTo(0.50, -0.46, 0.49, -0.26);
    shell.quadraticCurveTo(0.38, -0.02, 0.0, 0.06);
    shell.closePath();
    chassisParts.push(extrudeSideProfileYZ(shell, w - 0.05, 0.008, 18));

    const cheek = new THREE.Shape();
    cheek.moveTo(0.0, 0.14);
    cheek.lineTo(0.22, 0.12);
    cheek.quadraticCurveTo(0.56, -0.14, 0.58, -0.32);
    cheek.quadraticCurveTo(0.56, -0.54, 0.24, -0.60);
    cheek.lineTo(-0.12, -0.54);
    cheek.closePath();
    for (const s of [-1, 1]) {
      const c = extrudeSideProfileYZ(cheek, 0.030, 0.005, 14);
      c.translate(s * (w * 0.5 - 0.015), 0, 0);
      bodyParts.push(c);

      const ear = createChamferedBoxGeometry(0.056, 0.22, 0.36, 0.01, 1);
      ear.translate(s * 0.18, 0.10, 0.14);
      chassisParts.push(ear);
    }

    const wearEdge = createChamferedBoxGeometry(w, 0.048, 0.10, 0.008, 1);
    wearEdge.translate(0, -0.54, -0.16);
    steelParts.push(wearEdge);
  } else {
    // Heavy Silenced Hydraulic Rock-Breaker Impact Hammer + Nitrogen Accumulator + 4 Side Tie-Rods
    const housing = createChamferedBoxGeometry(0.36, 0.88, 0.38, 0.024, 2);
    housing.translate(0, -0.34, 0.06);
    bodyParts.push(housing);

    // Side silenced armor ribs & 4 vertical through-bolts
    for (const sx of [-0.19, 0.19]) {
      for (const sz of [-0.10, 0.22]) {
        const tieRod = new THREE.CylinderGeometry(0.016, 0.016, 0.96, 8);
        tieRod.translate(sx, -0.34, sz);
        steelParts.push(tieRod);
      }
    }
    // Nitrogen gas accumulator dome + hydraulic side manifold ports
    const accum = createChamferedCylinderGeometry(0.12, 0.12, 0.22, 16, 0.014);
    accum.translate(0, -0.02, -0.16);
    chassisParts.push(accum);

    const collar = createChamferedBoxGeometry(0.42, 0.24, 0.44, 0.02, 1);
    collar.translate(0, 0.08, 0.12);
    chassisParts.push(collar);

    const lowerHead = new THREE.CylinderGeometry(0.15, 0.11, 0.26, 14);
    lowerHead.translate(0, -0.85, 0.06);
    chassisParts.push(lowerHead);

    const moilPoint = new THREE.CylinderGeometry(0.070, 0.012, 0.56, 12);
    moilPoint.translate(0, -1.22, 0.06);
    steelParts.push(moilPoint);
  }

  return {
    chassisGeo: mergeStaticGeometries(chassisParts),
    bodyGeo: mergeStaticGeometries(bodyParts.length ? bodyParts : [new THREE.BoxGeometry(0.02, 0.02, 0.02)]),
    steelGeo: mergeStaticGeometries(steelParts.length ? steelParts : [new THREE.BoxGeometry(0.02, 0.02, 0.02)]),
  };
}

export interface GooseneckBoomOptions {
  boomLen: number;
  stickLen: number;
  bucketW: number;
  attachmentType: number;
  hasQuickCoupler?: boolean;
  boomFootParent: THREE.Object3D;
  boomFootPos: THREE.Vector3;
  liftCylBasePos: THREE.Vector3;
  bodyMat: THREE.Material;
  chassisMat: THREE.Material;
  steelMat: THREE.Material;
  chromeMat: THREE.Material;
  emissiveMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}

export interface GooseneckBoomBuild {
  boomPivot: THREE.Group;
  stickPivot: THREE.Group;
  bucketPivot: THREE.Group;
  fourBarGroup: THREE.Group;
  updatePose: (boomDeg: number, stickDeg: number, bucketDeg: number) => void;
  setExplode: (explodeM: number) => void;
}

/**
 * Reusable curved Gooseneck Monoboom + Tapered Dipper Stick + Exact 2-Circle 4-Bar Dogbone Bucket Linkage
 * + Looping Braided Rubber Hydraulic Jumper Hoses + Pin Retainer Collars + 4 Coaxial Pin-Locked Cylinders.
 */
export function buildGooseneckBoomAssembly(opts: GooseneckBoomOptions): GooseneckBoomBuild {
  const {
    boomLen,
    stickLen,
    bucketW,
    attachmentType,
    hasQuickCoupler = true,
    boomFootParent,
    boomFootPos,
    liftCylBasePos,
    bodyMat,
    chassisMat,
    steelMat,
    chromeMat,
    emissiveMat,
    disposables,
  } = opts;

  // 1. Curved Gooseneck Monoboom + Side Cheek Reinforcements + Hardlines + Looping Jumper Hoses
  const boomPivot = new THREE.Group();
  boomPivot.name = 'excavator_boom_pivot';
  boomPivot.position.copy(boomFootPos);
  boomFootParent.add(boomPivot);

  const bK = boomLen * 0.48;
  const bKneeY = boomLen * 0.24;
  const bTipZ = boomLen;
  const bTipY = -boomLen * 0.06;

  const boomShape = new THREE.Shape();
  boomShape.moveTo(-0.14, 0.16);
  boomShape.quadraticCurveTo(bK * 0.55, bKneeY + 0.34, bK, bKneeY + 0.28);
  boomShape.quadraticCurveTo(bK + (bTipZ - bK) * 0.52, bKneeY + 0.14, bTipZ + 0.08, bTipY + 0.11);
  boomShape.quadraticCurveTo(bTipZ + 0.12, bTipY - 0.02, bTipZ - 0.04, bTipY - 0.11);
  boomShape.quadraticCurveTo(bK + (bTipZ - bK) * 0.42, bKneeY - 0.16, bK - 0.10, bKneeY - 0.14);
  boomShape.quadraticCurveTo(bK * 0.45, -0.02, -0.14, -0.15);
  boomShape.closePath();

  const boomBodyParts: THREE.BufferGeometry[] = [];
  const boomSteelParts: THREE.BufferGeometry[] = [];
  const boomLightParts: THREE.BufferGeometry[] = [];

  boomBodyParts.push(extrudeSideProfileYZ(boomShape, 0.34, 0.014, 22));

  // Lift cylinder side bosses + top stick-cylinder saddle + forged pin-boss collars
  const liftBoss = createChamferedBoxGeometry(0.62, 0.19, 0.24, 0.016, 1);
  liftBoss.translate(0, bKneeY - 0.16, bK * 0.76);
  boomBodyParts.push(liftBoss);

  const stickCylEar = createChamferedBoxGeometry(0.24, 0.24, 0.26, 0.018, 1);
  stickCylEar.translate(0, bKneeY + 0.34, bK * 0.92);
  boomBodyParts.push(stickCylEar);

  // Quad parallel hydraulic steel hardlines + bolted saddle clamps along boom spine
  for (const s of [-0.11, -0.04, 0.04, 0.11]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s, 0.18, 0.10),
      new THREE.Vector3(s, bKneeY + 0.31, bK),
      new THREE.Vector3(s, bTipY + 0.14, bTipZ - 0.18),
    ]);
    boomSteelParts.push(new THREE.TubeGeometry(curve, 16, 0.014, 7, false));
  }
  for (const clampFrac of [0.28, 0.62, 0.84]) {
    const cz = boomLen * clampFrac;
    const cy = clampFrac < 0.5 ? bKneeY * (clampFrac / 0.48) + 0.28 : THREE.MathUtils.lerp(bKneeY + 0.26, bTipY + 0.14, (clampFrac - 0.48) / 0.52);
    const clamp = createChamferedBoxGeometry(0.28, 0.04, 0.05, 0.006, 1);
    clamp.translate(0, cy, cz);
    boomSteelParts.push(clamp);
  }

  // Looping flexible braided hydraulic jumper hoses arching cleanly over the boom-to-stick knuckle!
  for (const s of [-0.14, 0.14]) {
    boomSteelParts.push(
      makeHydraulicHoseGeo(
        [
          new THREE.Vector3(s, bTipY + 0.14, bTipZ - 0.24),
          new THREE.Vector3(s * 1.15, bTipY + 0.34, bTipZ - 0.02),
          new THREE.Vector3(s, bTipY + 0.12, bTipZ + 0.16),
        ],
        0.017,
        12,
      ),
    );
  }

  // Foot & tip hinge pins + bolted retainer end-caps
  for (const [py, pz] of [
    [0, 0],
    [bTipY, bTipZ],
  ]) {
    const pin = new THREE.CylinderGeometry(0.058, 0.058, 0.48, 12);
    pin.rotateZ(Math.PI / 2);
    pin.translate(0, py, pz);
    boomSteelParts.push(pin);

    for (const sx of [-0.24, 0.24]) {
      const cap = new THREE.CylinderGeometry(0.075, 0.075, 0.024, 10);
      cap.rotateZ(Math.PI / 2);
      cap.translate(sx, py, pz);
      boomBodyParts.push(cap);
    }
  }

  // Twin Boom LED Worklights with protective rock guard cages
  for (const s of [-1, 1]) {
    const housing = createChamferedBoxGeometry(0.09, 0.10, 0.08, 0.011, 1);
    housing.translate(s * 0.23, bKneeY + 0.06, bK * 0.88);
    boomSteelParts.push(housing);

    const lens = createChamferedBoxGeometry(0.065, 0.07, 0.018, 0.004, 1);
    lens.translate(s * 0.23, bKneeY + 0.06, bK * 0.88 + 0.042);
    boomLightParts.push(lens);
  }

  const boomBodyGeo = mergeStaticGeometries(boomBodyParts);
  const boomSteelGeo = mergeStaticGeometries(boomSteelParts);
  const boomLightGeo = mergeStaticGeometries(boomLightParts);
  disposables.push(boomBodyGeo, boomSteelGeo, boomLightGeo);

  const boomMesh = new THREE.Mesh(boomBodyGeo, bodyMat);
  boomMesh.castShadow = true;
  boomPivot.add(
    boomMesh,
    new THREE.Mesh(boomSteelGeo, steelMat),
    new THREE.Mesh(boomLightGeo, emissiveMat),
  );

  // 2. Tapered Dipper Stick + Upper Hydraulic Horn + Auxiliary Breaker Valve Lines
  const stickPivot = new THREE.Group();
  stickPivot.name = 'excavator_stick_pivot';
  stickPivot.position.set(0, bTipY, bTipZ);
  boomPivot.add(stickPivot);

  const stickShape = new THREE.Shape();
  stickShape.moveTo(-0.46, 0.34);
  stickShape.lineTo(0.08, 0.18);
  stickShape.lineTo(stickLen + 0.04, 0.08);
  stickShape.quadraticCurveTo(stickLen + 0.10, 0.0, stickLen + 0.04, -0.08);
  stickShape.lineTo(-0.08, -0.14);
  stickShape.quadraticCurveTo(-0.24, -0.02, -0.50, 0.24);
  stickShape.closePath();

  const stickBodyParts: THREE.BufferGeometry[] = [];
  const stickSteelParts: THREE.BufferGeometry[] = [];
  stickBodyParts.push(extrudeSideProfileYZ(stickShape, 0.24, 0.012, 16));

  // Bucket cylinder saddle on stick spine
  const bktCylBoss = createChamferedBoxGeometry(0.20, 0.18, 0.22, 0.016, 1);
  bktCylBoss.translate(0, 0.26, -0.18);
  stickBodyParts.push(bktCylBoss);

  // Twin auxiliary breaker hardlines + quick-disconnect shutoff valves down stick flank
  for (const s of [-0.14, 0.14]) {
    const auxPipe = new THREE.CylinderGeometry(0.015, 0.015, stickLen * 0.78, 7);
    auxPipe.rotateX(Math.PI / 2);
    auxPipe.translate(s, 0.02, stickLen * 0.46);
    stickSteelParts.push(auxPipe);

    const valve = createChamferedBoxGeometry(0.045, 0.055, 0.08, 0.007, 1);
    valve.translate(s, 0.02, stickLen * 0.84);
    stickSteelParts.push(valve);
  }
  const tipPin = createChamferedCylinderGeometry(0.048, 0.048, 0.40, 14, 0.006);
  tipPin.rotateZ(Math.PI / 2);
  tipPin.translate(0, 0, stickLen);
  stickSteelParts.push(tipPin);

  const stickBodyGeo = mergeStaticGeometries(stickBodyParts);
  const stickSteelGeo = mergeStaticGeometries(stickSteelParts);
  disposables.push(stickBodyGeo, stickSteelGeo);
  const stickMesh = new THREE.Mesh(stickBodyGeo, bodyMat);
  stickMesh.castShadow = true;
  stickPivot.add(stickMesh, new THREE.Mesh(stickSteelGeo, steelMat));

  // 3. Bucket / Work Tool Pivot
  const bucketPivot = new THREE.Group();
  bucketPivot.name = 'excavator_bucket_pivot';
  bucketPivot.position.set(0, 0, stickLen);
  stickPivot.add(bucketPivot);

  const toolParts = buildExcavatorWorkToolParts(attachmentType, bucketW, hasQuickCoupler);
  disposables.push(toolParts.chassisGeo, toolParts.bodyGeo, toolParts.steelGeo);
  const toolChMesh = new THREE.Mesh(toolParts.chassisGeo, chassisMat);
  toolChMesh.castShadow = true;
  bucketPivot.add(
    toolChMesh,
    new THREE.Mesh(toolParts.bodyGeo, bodyMat),
    new THREE.Mesh(toolParts.steelGeo, steelMat),
  );

  // 4. Exact 2-Circle 4-Bar Dogbone Bucket Linkage (Guide Straps + H-Link + Knee Pin)
  const fourBarGroup = new THREE.Group();
  fourBarGroup.name = 'excavator_fourbar_linkage';
  stickPivot.add(fourBarGroup);

  const guideBaseY = 0.06;
  const guideBaseZ = stickLen - 0.44;
  const guideLen = 0.42;
  const dogboneLen = 0.44;
  const earLocalY = 0.24;
  const earLocalZ = 0.16;

  const guideParts: THREE.BufferGeometry[] = [];
  for (const s of [-0.15, 0.15]) {
    const bar = createChamferedBoxGeometry(0.038, 1.0, 0.076, 0.007, 1);
    bar.translate(s, 0, 0);
    guideParts.push(bar);
  }
  const guideLinkGeo = mergeStaticGeometries(guideParts);
  const dogboneLinkGeo = createChamferedBoxGeometry(0.22, 1.0, 0.086, 0.012, 1);
  const kneePinGeo = createChamferedCylinderGeometry(0.040, 0.040, 0.40, 14, 0.005);
  kneePinGeo.rotateZ(Math.PI / 2);
  disposables.push(guideLinkGeo, dogboneLinkGeo, kneePinGeo);

  const guideLinkMesh = new THREE.Mesh(guideLinkGeo, chassisMat);
  const dogboneLinkMesh = new THREE.Mesh(dogboneLinkGeo, bodyMat);
  const kneePinNode = new THREE.Object3D();
  kneePinNode.add(new THREE.Mesh(kneePinGeo, chromeMat));
  fourBarGroup.add(guideLinkMesh, dogboneLinkMesh, kneePinNode);

  // 5. Four Coaxial Pin-Locked Hydraulic Cylinders (shared 3-draw-call rigs = 9 draw calls total!)
  const pinLiftBase = new THREE.Object3D();
  pinLiftBase.position.copy(liftCylBasePos);
  boomFootParent.add(pinLiftBase);

  const pinLiftBoom = new THREE.Object3D();
  pinLiftBoom.position.set(0, bKneeY - 0.18, bK * 0.76);
  boomPivot.add(pinLiftBoom);

  const boomLiftRig: TwinCylinderRig = createSymmetricTwinCylinderRig(
    0.26,
    0.056,
    chassisMat,
    steelMat,
    chromeMat,
    boomFootParent,
    pinLiftBase,
    pinLiftBoom,
    disposables,
  );

  const pinStickBoom = new THREE.Object3D();
  pinStickBoom.position.set(0, bKneeY + 0.42, bK * 0.92);
  boomPivot.add(pinStickBoom);

  const pinStickHorn = new THREE.Object3D();
  pinStickHorn.position.set(0, 0.30, -0.44);
  stickPivot.add(pinStickHorn);

  const stickCylRig: TwinCylinderRig = createSymmetricTwinCylinderRig(
    0,
    0.062,
    chassisMat,
    steelMat,
    chromeMat,
    boomPivot,
    pinStickBoom,
    pinStickHorn,
    disposables,
  );

  const pinBktStick = new THREE.Object3D();
  pinBktStick.position.set(0, 0.32, -0.18);
  stickPivot.add(pinBktStick);

  const bucketCylRig: TwinCylinderRig = createSymmetricTwinCylinderRig(
    0,
    0.052,
    chassisMat,
    steelMat,
    chromeMat,
    stickPivot,
    pinBktStick,
    kneePinNode,
    disposables,
  );

  let lastBoomDeg = 32;
  let lastStickDeg = -84;
  let lastBucketDeg = -40;

  const updatePose = (boomDeg: number, stickDeg: number, bucketDeg: number) => {
    lastBoomDeg = boomDeg;
    lastStickDeg = stickDeg;
    lastBucketDeg = bucketDeg;

    boomPivot.rotation.x = -THREE.MathUtils.degToRad(boomDeg);
    stickPivot.rotation.x = -THREE.MathUtils.degToRad(stickDeg);
    bucketPivot.rotation.x = -THREE.MathUtils.degToRad(bucketDeg);

    const sol = solveFourBarDogboneLinkage({
      stickLen,
      guideBaseY,
      guideBaseZ,
      guideLen,
      dogboneLen,
      earLocalY,
      earLocalZ,
      bucketRotX: bucketPivot.rotation.x,
    });

    kneePinNode.position.set(0, sol.kneeY, sol.kneeZ);

    _p1.set(0, guideBaseY, guideBaseZ);
    _p2.set(0, sol.kneeY, sol.kneeZ);
    _mid.addVectors(_p1, _p2).multiplyScalar(0.5);
    _dir.subVectors(_p2, _p1);
    const gDist = Math.max(0.05, _dir.length());
    guideLinkMesh.position.copy(_mid);
    guideLinkMesh.quaternion.setFromUnitVectors(_PLUS_Y, _dir.multiplyScalar(1 / gDist));
    guideLinkMesh.scale.set(1, gDist, 1);

    _p1.set(0, sol.kneeY, sol.kneeZ);
    _p2.set(0, sol.earY, sol.earZ);
    _mid.addVectors(_p1, _p2).multiplyScalar(0.5);
    _dir.subVectors(_p2, _p1);
    const dDist = Math.max(0.05, _dir.length());
    dogboneLinkMesh.position.copy(_mid);
    dogboneLinkMesh.quaternion.setFromUnitVectors(_PLUS_Y, _dir.multiplyScalar(1 / dDist));
    dogboneLinkMesh.scale.set(1, dDist, 1);

    boomFootParent.updateMatrixWorld(true);
    solveSymmetricTwinCylinderRig(boomLiftRig);
    solveSymmetricTwinCylinderRig(stickCylRig);
    solveSymmetricTwinCylinderRig(bucketCylRig);
  };

  const setExplode = (explodeM: number) => {
    boomPivot.position.set(boomFootPos.x, boomFootPos.y + explodeM * 0.18, boomFootPos.z + explodeM * 0.22);
    stickPivot.position.set(0, bTipY, bTipZ + explodeM * 0.34);
    bucketPivot.position.set(0, 0, stickLen + explodeM * 0.36);
    updatePose(lastBoomDeg, lastStickDeg, lastBucketDeg);
  };

  return {
    boomPivot,
    stickPivot,
    bucketPivot,
    fourBarGroup,
    updatePose,
    setExplode,
  };
}

export const EXCAVATOR_BOOM_BUCKET_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'excavator_boom_bucket',
  shortLabel: 'Excavator Boom & Arm',
  name: 'Curved Gooseneck Monoboom, Dipper Stick & 4-Bar Dogbone Bucket Linkage',
  category: 'Heavy Equipment',
  description:
    'Decomposed & upgraded from EXCAVATORCAD: curved Gooseneck Monoboom with quad hydraulic hardlines, saddle clamps, looping braided jumper hoses & LED worklights, tapered Dipper Stick with auxiliary breaker valves, exact 2-circle 4-bar dogbone bucket linkage, selectable Hydraulic Quick-Coupler with lifting eye, 4 coaxial cylinders, and 4 detailed work tools.',
  sliders: [
    {
      key: 'attachmentType',
      label: 'Work Attachment',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Bucket' },
        { value: 1, label: 'Ditch' },
        { value: 2, label: '+Thumb' },
        { value: 3, label: 'Breaker' },
      ],
    },
    {
      key: 'couplerType',
      label: 'Bucket Coupler',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 1, label: 'Hyd-QC' },
        { value: 0, label: 'Pin-On' },
      ],
    },
    {
      key: 'livery',
      label: 'Fleet Finish',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Yellow' },
        { value: 1, label: 'Orange' },
        { value: 2, label: 'Obsidian' },
      ],
    },
    { key: 'boomLength', label: 'Boom Length', min: 2.6, max: 3.6, step: 0.05, unit: 'm' },
    { key: 'stickLength', label: 'Stick Length', min: 1.5, max: 2.15, step: 0.05, unit: 'm' },
    { key: 'boomDeg', label: 'Boom Elevation', min: 14, max: 56, step: 2, unit: '°' },
    { key: 'bucketDeg', label: 'Bucket Curl', min: -85, max: 25, step: 2, unit: '°' },
  ],
  presets: [
    {
      id: 'boom_rock_bucket',
      label: 'Yellow Monoboom & Rock Bucket',
      recipe: {
        version: '1.0.0',
        name: 'Curved Gooseneck Monoboom, 4-Bar Linkage & Rock Bucket',
        seed: 7404,
        family: 'custom_asset',
        customAssetId: 'excavator_boom_bucket',
        presetId: 'boom_rock_bucket',
        geometryParams: { attachmentType: 0, couplerType: 1, livery: 0, boomLength: 3.15, stickLength: 1.85, boomDeg: 38, bucketDeg: -42 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.018, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#eab308',
          accentColor: '#1f2937',
          roughness: 0.34,
          metalness: 0.36,
          clearcoat: 0.4,
          normalStrength: 0.4,
          wear: 0.14,
          emissiveIntensity: 0.6,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 3400, friction: 0.65, restitution: 0.08, windStrength: 0, damping: 0.35 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 165, resonance: 0.78, decaySec: 0.56 },
        vrmAnchors: [{ id: 'boom_foot_pin', role: 'strap_mount', position: [0, 0.72, -1.2], rotationEuler: [0, 0, 0] }],
      },
    },
    {
      id: 'boom_demolition_thumb',
      label: 'Orange Boom + Demolition Thumb',
      recipe: {
        version: '1.0.0',
        name: 'Heavy Excavator Boom with Opposing Hydraulic Demolition Thumb',
        seed: 7448,
        family: 'custom_asset',
        customAssetId: 'excavator_boom_bucket',
        presetId: 'boom_demolition_thumb',
        geometryParams: { attachmentType: 2, couplerType: 1, livery: 1, boomLength: 3.10, stickLength: 1.80, boomDeg: 42, bucketDeg: -32 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.018, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#ea580c',
          accentColor: '#374151',
          roughness: 0.36,
          metalness: 0.4,
          clearcoat: 0.35,
          normalStrength: 0.45,
          wear: 0.18,
          emissiveIntensity: 0.6,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 3650, friction: 0.68, restitution: 0.08, windStrength: 0, damping: 0.36 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 158, resonance: 0.76, decaySec: 0.58 },
        vrmAnchors: [{ id: 'boom_foot_pin', role: 'strap_mount', position: [0, 0.72, -1.2], rotationEuler: [0, 0, 0] }],
      },
    },
    {
      id: 'boom_rock_breaker',
      label: 'Obsidian Boom & Hydraulic Breaker',
      recipe: {
        version: '1.0.0',
        name: 'Obsidian Monoboom & Heavy Hydraulic Rock-Breaker Hammer',
        seed: 7492,
        family: 'custom_asset',
        customAssetId: 'excavator_boom_bucket',
        presetId: 'boom_rock_breaker',
        geometryParams: { attachmentType: 3, couplerType: 1, livery: 2, boomLength: 2.95, stickLength: 1.72, boomDeg: 46, bucketDeg: -16 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.018, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1b2230',
          accentColor: '#f59e0b',
          roughness: 0.30,
          metalness: 0.62,
          clearcoat: 0.52,
          normalStrength: 0.4,
          wear: 0.12,
          emissiveIntensity: 0.6,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 3900, friction: 0.64, restitution: 0.06, windStrength: 0, damping: 0.38 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 172, resonance: 0.82, decaySec: 0.52 },
        vrmAnchors: [{ id: 'boom_foot_pin', role: 'strap_mount', position: [0, 0.72, -1.2], rotationEuler: [0, 0, 0] }],
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_ExcavatorBoomBucket_Asset';

    const g = recipe.geometryParams;
    const attachmentType = Math.max(0, Math.min(3, Math.round(g.attachmentType ?? 0)));
    const hasQuickCoupler = Math.round(g.couplerType ?? 1) === 1;
    const liveryIdx = Math.max(0, Math.min(2, Math.round(g.livery ?? 0)));
    const boomLen = THREE.MathUtils.clamp(g.boomLength ?? 3.15, 2.55, 3.65);
    const stickLen = THREE.MathUtils.clamp(g.stickLength ?? 1.85, 1.45, 2.2);
    const baseBoomDeg = THREE.MathUtils.clamp(g.boomDeg ?? 38, 12, 58);
    const baseBucketDeg = THREE.MathUtils.clamp(g.bucketDeg ?? -42, -90, 30);

    const disposables: Array<{ dispose: () => void }> = [];
    const tex = createHeavyEquipmentTextures(recipe.seed, disposables);
    const bodyColors = [0xeab308, 0xea580c, 0x1b2230];
    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColors[liveryIdx],
      roughness: 0.34,
      metalness: 0.36,
      bumpMap: tex.enamelBump,
      bumpScale: 0.008,
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.54,
      metalness: 0.66,
      bumpMap: tex.diamondBump,
      bumpScale: 0.006,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x525d6d, roughness: 0.38, metalness: 0.84 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2eaf4, roughness: 0.14, metalness: 0.96 });
    const emissiveMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3c4,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    disposables.push(bodyMat, chassisMat, steelMat, chromeMat, emissiveMat);

    // Standalone grounded Boom-Foot Test Pedestal with Anchor Bolts
    const pedestalParts: THREE.BufferGeometry[] = [];
    const basePlate = createChamferedBoxGeometry(0.98, 0.14, 1.20, 0.016, 1);
    basePlate.translate(0, 0.07, 0.08);
    pedestalParts.push(basePlate);
    const anchorBolts = makeBoltedFlangeRingGeo(0.46, 8, 0.022, 0.06, 'y');
    anchorBolts.translate(0, 0.15, 0.08);
    pedestalParts.push(anchorBolts);
    for (const s of [-0.24, 0.24]) {
      const cheek = createChamferedBoxGeometry(0.11, 0.78, 0.78, 0.015, 1);
      cheek.translate(s, 0.46, 0.02);
      pedestalParts.push(cheek);
    }
    const cylBaseLug = createChamferedBoxGeometry(0.72, 0.18, 0.24, 0.016, 1);
    cylBaseLug.translate(0, 0.28, 0.44);
    pedestalParts.push(cylBaseLug);

    const pedGeo = mergeStaticGeometries(pedestalParts);
    disposables.push(pedGeo);
    const pedMesh = new THREE.Mesh(pedGeo, chassisMat);
    pedMesh.castShadow = true;
    pedMesh.receiveShadow = true;
    root.add(pedMesh);

    const built = buildGooseneckBoomAssembly({
      boomLen,
      stickLen,
      bucketW: 0.88,
      attachmentType,
      hasQuickCoupler,
      boomFootParent: root,
      boomFootPos: new THREE.Vector3(0, 0.76, 0.0),
      liftCylBasePos: new THREE.Vector3(0, 0.30, 0.46),
      bodyMat,
      chassisMat,
      steelMat,
      chromeMat,
      emissiveMat,
      disposables,
    });

    const baseStickDeg = -96;
    built.updatePose(baseBoomDeg, baseStickDeg, baseBucketDeg);
    built.setExplode(recipe.constructionTiers.explodeM);

    root.userData.stepBenchSpin = (_dt: number, elapsed: number) => {
      const ph = elapsed * 0.95;
      const bDeg = 28 + Math.sin(ph) * 18;
      const sDeg = -84 + Math.cos(ph) * 24;
      const kDeg = -34 + Math.sin(ph - 0.7) * 34;
      built.updatePose(bDeg, sDeg, kDeg);
    };

    return {
      root,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        built.setExplode(explodeM);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Curved Gooseneck Monoboom, Dipper Stick & 4-Bar Linkage
  const boomLen = params.boomLength ?? 3.15;
  const stickLen = params.stickLength ?? 1.85;
  const boomGeo = new THREE.BoxGeometry(0.32, 0.36, boomLen);
  const stickGeo = new THREE.BoxGeometry(0.24, 0.24, stickLen);
  const bktGeo = new THREE.BoxGeometry(0.88, 0.68, 0.66);
  const linkGeo = new THREE.BoxGeometry(0.20, 0.08, 0.44);
  disposables.push(boomGeo, stickGeo, bktGeo, linkGeo);

  const boomPivot = new THREE.Group();
  boomPivot.name = 'excavator_boom_pivot';
  boomPivot.position.set(0, 0.76, 0);
  boomPivot.rotation.x = -0.66;
  const bMesh = new THREE.Mesh(boomGeo, primaryMat);
  bMesh.position.set(0, 0.12, boomLen * 0.5);
  boomPivot.add(bMesh);

  const stickPivot = new THREE.Group();
  stickPivot.name = 'excavator_stick_pivot';
  stickPivot.position.set(0, 0, boomLen + recipe.constructionTiers.explodeM * 0.34);
  stickPivot.rotation.x = 1.65;
  const sMesh = new THREE.Mesh(stickGeo, primaryMat);
  sMesh.position.set(0, 0, stickLen * 0.5);
  stickPivot.add(sMesh);

  const fourBar = new THREE.Group();
  fourBar.name = 'excavator_fourbar_linkage';
  const lMesh = new THREE.Mesh(linkGeo, secondaryMat);
  lMesh.position.set(0, 0.16, stickLen - 0.26);
  fourBar.add(lMesh);
  stickPivot.add(fourBar);

  const bucketPivot = new THREE.Group();
  bucketPivot.name = 'excavator_bucket_pivot';
  bucketPivot.position.set(0, 0, stickLen + recipe.constructionTiers.explodeM * 0.36);
  bucketPivot.add(new THREE.Mesh(bktGeo, secondaryMat));
  stickPivot.add(bucketPivot);

  boomPivot.add(stickPivot);
  root.add(boomPivot);
  const update = (_dt: number, elapsed: number) => {
    boomPivot.rotation.x = -0.58 - Math.sin(elapsed) * 0.22;
    stickPivot.rotation.x = 1.55 + Math.cos(elapsed) * 0.32;
  };`,
};
