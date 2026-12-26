import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import {
  createHeavyEquipmentTextures,
  evaluateTrackStadiumPose,
  extrudeSideProfileYZ,
  makeBoltedFlangeRingGeo,
  makeHydraulicHoseGeo,
} from './heavyEquipmentMath';

const _PLUS_Y = new THREE.Vector3(0, 1, 0);
const _wPinA = new THREE.Vector3();
const _wPinB = new THREE.Vector3();
const _lPinA = new THREE.Vector3();
const _lPinB = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _dirBA = new THREE.Vector3();

const _shoePos = new THREE.Vector3();
const _shoeQuat = new THREE.Quaternion();
const _shoeScale = new THREE.Vector3(1, 1, 1);
const _shoeMat4 = new THREE.Matrix4();
const _xAxis = new THREE.Vector3(1, 0, 0);

export interface TwinCylinderRig {
  barrelPivot: THREE.Group;
  barrelMesh: THREE.Mesh;
  glandMesh: THREE.Mesh;
  rodPivot: THREE.Group;
  rodMesh: THREE.Mesh;
  mountParent: THREE.Object3D;
  pinA: THREE.Object3D;
  pinB: THREE.Object3D;
}

/**
 * Symmetric twin-cylinder coaxial hydraulic rig sharing 3 draw calls total (twin barrels, twin glands, twin chrome rods).
 */
export function createSymmetricTwinCylinderRig(
  halfSpanX: number,
  barrelR: number,
  barrelMat: THREE.Material,
  sealMat: THREE.Material,
  chromeMat: THREE.Material,
  mountParent: THREE.Object3D,
  pinA: THREE.Object3D,
  pinB: THREE.Object3D,
  disposables: Array<{ dispose: () => void }>,
): TwinCylinderRig {
  const bParts: THREE.BufferGeometry[] = [];
  const gParts: THREE.BufferGeometry[] = [];
  const rParts: THREE.BufferGeometry[] = [];
  const xs = halfSpanX > 0.001 ? [-halfSpanX, halfSpanX] : [0];
  for (const x of xs) {
    const b = new THREE.CylinderGeometry(barrelR, barrelR, 1.0, 12);
    b.translate(x, 0, 0);
    bParts.push(b);

    const g = new THREE.CylinderGeometry(barrelR * 1.18, barrelR * 1.18, barrelR * 1.15, 12);
    g.translate(x, 0, 0);
    gParts.push(g);

    const r = new THREE.CylinderGeometry(barrelR * 0.58, barrelR * 0.58, 1.0, 12);
    r.translate(x, 0, 0);
    rParts.push(r);
  }
  const barrelGeo = mergeStaticGeometries(bParts);
  const glandGeo = mergeStaticGeometries(gParts);
  const rodGeo = mergeStaticGeometries(rParts);
  disposables.push(barrelGeo, glandGeo, rodGeo);

  const barrelPivot = new THREE.Group();
  const barrelMesh = new THREE.Mesh(barrelGeo, barrelMat);
  barrelMesh.castShadow = true;
  const glandMesh = new THREE.Mesh(glandGeo, sealMat);
  barrelPivot.add(barrelMesh, glandMesh);

  const rodPivot = new THREE.Group();
  const rodMesh = new THREE.Mesh(rodGeo, chromeMat);
  rodMesh.castShadow = true;
  rodPivot.add(rodMesh);

  mountParent.add(barrelPivot, rodPivot);
  return { barrelPivot, barrelMesh, glandMesh, rodPivot, rodMesh, mountParent, pinA, pinB };
}

export function solveSymmetricTwinCylinderRig(rig: TwinCylinderRig): void {
  rig.pinA.getWorldPosition(_wPinA);
  rig.pinB.getWorldPosition(_wPinB);
  _lPinA.copy(_wPinA);
  _lPinB.copy(_wPinB);
  rig.mountParent.worldToLocal(_lPinA);
  rig.mountParent.worldToLocal(_lPinB);

  _delta.subVectors(_lPinB, _lPinA);
  const dist = Math.max(0.14, _delta.length());
  _delta.multiplyScalar(1 / dist);

  rig.barrelPivot.position.copy(_lPinA);
  rig.barrelPivot.quaternion.setFromUnitVectors(_PLUS_Y, _delta);
  const bLen = dist * 0.56;
  rig.barrelMesh.scale.set(1, bLen, 1);
  rig.barrelMesh.position.set(0, bLen * 0.5, 0);
  rig.glandMesh.position.set(0, bLen, 0);

  _dirBA.copy(_delta).negate();
  rig.rodPivot.position.copy(_lPinB);
  rig.rodPivot.quaternion.setFromUnitVectors(_PLUS_Y, _dirBA);
  const rLen = dist * 0.58;
  rig.rodMesh.scale.set(1, rLen, 1);
  rig.rodMesh.position.set(0, rLen * 0.5, 0);
}

export interface CrawlerUndercarriageOptions {
  trackLen: number;
  trackGauge: number;
  shoeW: number;
  shoeStyle?: number;
  hasDozer: boolean;
  dozerLiftPct: number;
  bodyMat: THREE.Material;
  chassisMat: THREE.Material;
  steelMat: THREE.Material;
  chromeMat: THREE.Material;
  accentMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}

export interface CrawlerUndercarriageBuild {
  root: THREE.Group;
  slewTopY: number;
  carbodyGroup: THREE.Group;
  leftSprocket: THREE.Group;
  rightSprocket: THREE.Group;
  leftGrousers: THREE.InstancedMesh;
  rightGrousers: THREE.InstancedMesh;
  dozerPivot: THREE.Group;
  updateTrackPhase: (leftPhase: number, rightPhase: number) => void;
  setDozerLiftPct: (liftPct: number) => void;
  setExplode: (explodeM: number) => void;
}

/**
 * Reusable upgraded tracked excavator undercarriage with welded H-frame carbody,
 * rotary center hydraulic swivel joint, 24-bolt 360° toothed slew ring bearing,
 * 12-bolt planetary final-drive covers, 12-tooth sprockets, 7+2 merged rollers per side,
 * 40+40 instanced track shoes (3-Grouser / Swamp / Rubber Pad), and gusseted hydraulic dozer blade.
 */
export function buildCrawlerUndercarriage(opts: CrawlerUndercarriageOptions): CrawlerUndercarriageBuild {
  const {
    trackLen,
    trackGauge,
    shoeW,
    shoeStyle = 0,
    hasDozer,
    bodyMat,
    chassisMat,
    steelMat,
    chromeMat,
    accentMat,
    disposables,
  } = opts;

  const root = new THREE.Group();
  root.name = 'excavator_undercarriage';

  const halfGauge = trackGauge * 0.5;
  const sprocketR = 0.34;
  const shoeThick = shoeStyle === 1 ? 0.068 : 0.056;
  const trackCenterY = sprocketR + shoeThick;
  const halfStraightZ = Math.max(0.75, (trackLen - sprocketR * 2.15) * 0.5);
  const slewTopY = trackCenterY + 0.50;

  // 1. Welded H-Frame Carbody, Rotary Center Swivel Manifold, Bolted Slew Ring & Track Side Frames
  const carbodyGroup = new THREE.Group();
  carbodyGroup.name = 'track_carbody_slew';

  const chassisParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];

  // Central H-frame belly pan + tapered cross-beam legs with gusseted corners
  const centerHub = new THREE.BoxGeometry(trackGauge * 0.54, 0.30, 1.22);
  centerHub.translate(0, trackCenterY + 0.14, 0);
  chassisParts.push(centerHub);

  for (const zOff of [-0.46, 0.46]) {
    const crossLeg = new THREE.BoxGeometry(trackGauge - shoeW * 0.25, 0.24, 0.28);
    crossLeg.translate(0, trackCenterY + 0.08, zOff);
    chassisParts.push(crossLeg);
  }

  // Stepped Turret Pedestal + Machined 360° Toothed Slew Ring Bearing + 24 Mounting Bolts + Center Rotary Swivel Joint
  const pedestal = new THREE.CylinderGeometry(0.54, 0.64, 0.22, 24);
  pedestal.translate(0, trackCenterY + 0.36, 0);
  chassisParts.push(pedestal);

  const slewRace = new THREE.CylinderGeometry(0.58, 0.58, 0.08, 24);
  slewRace.translate(0, slewTopY - 0.04, 0);
  steelParts.push(slewRace);

  const slewBolts = makeBoltedFlangeRingGeo(0.50, 20, 0.015, 0.09, 'y');
  slewBolts.translate(0, slewTopY - 0.02, 0);
  steelParts.push(slewBolts);

  // Rotary Hydraulic Center Swivel Joint (distributes oil across 360° slew)
  const swivelDrum = new THREE.CylinderGeometry(0.18, 0.20, 0.14, 14);
  swivelDrum.translate(0, slewTopY + 0.02, 0);
  chassisParts.push(swivelDrum);
  const swivelCap = new THREE.CylinderGeometry(0.14, 0.14, 0.04, 14);
  swivelCap.translate(0, slewTopY + 0.10, 0);
  steelParts.push(swivelCap);

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const tooth = new THREE.BoxGeometry(0.036, 0.072, 0.042);
    tooth.rotateY(-a);
    tooth.translate(Math.cos(a) * 0.59, slewTopY - 0.04, Math.sin(a) * 0.59);
    steelParts.push(tooth);
  }

  // Left & Right Channeled Track Side Frames, Planetary Final-Drive Covers, Recoil Tensioners & 7+2 Rollers
  const frameBeamLen = halfStraightZ * 2.02;
  for (const side of [-1, 1]) {
    const xC = side * halfGauge;
    const beam = new THREE.BoxGeometry(shoeW * 0.46, 0.32, frameBeamLen);
    beam.translate(xC, trackCenterY + 0.04, 0);
    chassisParts.push(beam);

    // Side welded operator boarding step bar + mud-relief cleanout pocket rib
    const stepBar = new THREE.BoxGeometry(0.12, 0.035, 0.54);
    stepBar.translate(xC + side * (shoeW * 0.28), trackCenterY + 0.12, 0);
    steelParts.push(stepBar);

    const skirt = new THREE.BoxGeometry(shoeW * 0.54, 0.10, frameBeamLen * 0.88);
    skirt.translate(xC, trackCenterY - 0.14, 0);
    chassisParts.push(skirt);

    // Final-drive hydraulic travel motor drum housing + 10-bolt planetary outer end-cap cover (rear -Z)
    const driveMotor = new THREE.CylinderGeometry(0.24, 0.26, shoeW * 0.64, 16);
    driveMotor.rotateZ(Math.PI / 2);
    driveMotor.translate(xC - side * 0.04, trackCenterY, -halfStraightZ);
    chassisParts.push(driveMotor);

    const finalCap = new THREE.CylinderGeometry(0.19, 0.21, 0.06, 16);
    finalCap.rotateZ(Math.PI / 2);
    finalCap.translate(xC + side * (shoeW * 0.26), trackCenterY, -halfStraightZ);
    steelParts.push(finalCap);

    const finalBolts = makeBoltedFlangeRingGeo(0.15, 10, 0.012, 0.08, 'x');
    finalBolts.translate(xC + side * (shoeW * 0.28), trackCenterY, -halfStraightZ);
    chassisParts.push(finalBolts);

    // Front Idler Wheel + Visible Grease Recoil Spring Cylinder (+Z)
    const idler = new THREE.CylinderGeometry(sprocketR * 0.90, sprocketR * 0.90, shoeW * 0.34, 18);
    idler.rotateZ(Math.PI / 2);
    idler.translate(xC, trackCenterY, halfStraightZ);
    steelParts.push(idler);

    const idlerHub = new THREE.CylinderGeometry(0.14, 0.14, shoeW * 0.48, 12);
    idlerHub.rotateZ(Math.PI / 2);
    idlerHub.translate(xC, trackCenterY, halfStraightZ);
    chassisParts.push(idlerHub);

    const recoilCyl = new THREE.CylinderGeometry(0.085, 0.085, 0.48, 10);
    recoilCyl.rotateX(Math.PI / 2);
    recoilCyl.translate(xC, trackCenterY + 0.02, halfStraightZ - 0.46);
    steelParts.push(recoilCyl);

    // 7 Bottom Track Rollers
    for (let r = 0; r < 7; r++) {
      const f = (r / 6) * 2 - 1;
      const rz = f * (halfStraightZ * 0.78);
      const roller = new THREE.CylinderGeometry(0.095, 0.095, shoeW * 0.42, 12);
      roller.rotateZ(Math.PI / 2);
      roller.translate(xC, trackCenterY - sprocketR + 0.105, rz);
      steelParts.push(roller);
    }

    // 2 Upper Carrier Rollers + Pedestal Stalks
    for (const cz of [-halfStraightZ * 0.42, halfStraightZ * 0.42]) {
      const stalk = new THREE.BoxGeometry(0.08, 0.16, 0.10);
      stalk.translate(xC, trackCenterY + 0.22, cz);
      chassisParts.push(stalk);

      const carrier = new THREE.CylinderGeometry(0.082, 0.082, shoeW * 0.44, 12);
      carrier.rotateZ(Math.PI / 2);
      carrier.translate(xC, trackCenterY + sprocketR - 0.075, cz);
      steelParts.push(carrier);
    }
  }

  const carbodyChassisGeo = mergeStaticGeometries(chassisParts);
  const carbodySteelGeo = mergeStaticGeometries(steelParts);
  disposables.push(carbodyChassisGeo, carbodySteelGeo);
  const carbodyChassisMesh = new THREE.Mesh(carbodyChassisGeo, chassisMat);
  carbodyChassisMesh.castShadow = true;
  carbodyChassisMesh.receiveShadow = true;
  carbodyGroup.add(carbodyChassisMesh, new THREE.Mesh(carbodySteelGeo, steelMat));
  root.add(carbodyGroup);

  // 2. Spinning 12-Tooth Rear Final-Drive Sprockets (Left & Right)
  const buildSprocketGeo = () => {
    const parts: THREE.BufferGeometry[] = [];
    const disc = new THREE.CylinderGeometry(sprocketR * 0.86, sprocketR * 0.86, shoeW * 0.22, 18);
    disc.rotateZ(Math.PI / 2);
    parts.push(disc);
    for (let t = 0; t < 12; t++) {
      const a = (t / 12) * Math.PI * 2;
      const tooth = new THREE.BoxGeometry(shoeW * 0.26, 0.08, 0.062);
      tooth.rotateX(a);
      tooth.translate(0, Math.cos(a) * (sprocketR * 0.90), Math.sin(a) * (sprocketR * 0.90));
      parts.push(tooth);
    }
    return mergeStaticGeometries(parts, 'none');
  };
  const sprocketGeo = buildSprocketGeo();
  disposables.push(sprocketGeo);

  const leftSprocket = new THREE.Group();
  leftSprocket.name = 'sprocket_left_spin';
  leftSprocket.position.set(halfGauge, trackCenterY, -halfStraightZ);
  leftSprocket.add(new THREE.Mesh(sprocketGeo, steelMat));

  const rightSprocket = new THREE.Group();
  rightSprocket.name = 'sprocket_right_spin';
  rightSprocket.position.set(-halfGauge, trackCenterY, -halfStraightZ);
  rightSprocket.add(new THREE.Mesh(sprocketGeo, steelMat));
  root.add(leftSprocket, rightSprocket);

  // 3. Instanced Animated Steel Track Shoes (40 per side = 80 total in 2 draw calls!)
  const SHOE_COUNT = 40;
  const totalPerim = halfStraightZ * 4 + Math.PI * sprocketR * 2;
  const shoePitch = (totalPerim / SHOE_COUNT) * 0.90;

  const shoeParts: THREE.BufferGeometry[] = [];
  const plate = new THREE.BoxGeometry(shoeW, 0.024, shoePitch);
  plate.translate(0, 0.012, 0);
  shoeParts.push(plate);

  if (shoeStyle === 1) {
    // Low-Ground-Pressure Triangular Swamp Shoe Profile
    const peak = new THREE.CylinderGeometry(0.012, shoePitch * 0.44, shoeW * 0.98, 3);
    peak.rotateZ(Math.PI / 2);
    peak.translate(0, 0.044, 0);
    shoeParts.push(peak);
  } else if (shoeStyle === 2) {
    // Street-Safe Beveled Bolt-On Rubber Road Pad
    const pad = new THREE.BoxGeometry(shoeW * 0.92, 0.032, shoePitch * 0.84);
    pad.translate(0, 0.040, 0);
    shoeParts.push(pad);
  } else {
    // Triple-Grouser Heavy Earthmoving Steel Cleats
    for (const gz of [-shoePitch * 0.30, 0, shoePitch * 0.30]) {
      const cleat = new THREE.BoxGeometry(shoeW * 0.98, 0.032, 0.020);
      cleat.translate(0, 0.040, gz);
      shoeParts.push(cleat);
    }
  }
  const chainLink = new THREE.BoxGeometry(shoeW * 0.28, 0.032, shoePitch * 0.72);
  chainLink.translate(0, -0.016, 0);
  shoeParts.push(chainLink);

  const shoeGeo = mergeStaticGeometries(shoeParts, 'none');
  disposables.push(shoeGeo);

  const leftGrousers = new THREE.InstancedMesh(shoeGeo, chassisMat, SHOE_COUNT);
  leftGrousers.name = 'track_grousers_left';
  leftGrousers.castShadow = true;
  leftGrousers.receiveShadow = true;
  leftGrousers.frustumCulled = false;

  const rightGrousers = new THREE.InstancedMesh(shoeGeo, chassisMat, SHOE_COUNT);
  rightGrousers.name = 'track_grousers_right';
  rightGrousers.castShadow = true;
  rightGrousers.receiveShadow = true;
  rightGrousers.frustumCulled = false;
  root.add(leftGrousers, rightGrousers);

  let currentExplodeM = 0;

  const updateTrackPhase = (leftPhase: number, rightPhase: number) => {
    const explodeX = currentExplodeM * 0.35;
    for (let i = 0; i < SHOE_COUNT; i++) {
      const pL = evaluateTrackStadiumPose(i / SHOE_COUNT + leftPhase, halfStraightZ, sprocketR, trackCenterY);
      _shoePos.set(halfGauge + explodeX, pL.y, pL.z);
      _shoeQuat.setFromAxisAngle(_xAxis, pL.rotX);
      _shoeMat4.compose(_shoePos, _shoeQuat, _shoeScale);
      leftGrousers.setMatrixAt(i, _shoeMat4);

      const pR = evaluateTrackStadiumPose(i / SHOE_COUNT + rightPhase, halfStraightZ, sprocketR, trackCenterY);
      _shoePos.set(-halfGauge - explodeX, pR.y, pR.z);
      _shoeQuat.setFromAxisAngle(_xAxis, pR.rotX);
      _shoeMat4.compose(_shoePos, _shoeQuat, _shoeScale);
      rightGrousers.setMatrixAt(i, _shoeMat4);
    }
    leftGrousers.instanceMatrix.needsUpdate = true;
    rightGrousers.instanceMatrix.needsUpdate = true;
    leftSprocket.rotation.x = leftPhase * (totalPerim / sprocketR);
    rightSprocket.rotation.x = rightPhase * (totalPerim / sprocketR);
  };

  // 4. Optional Curved Hydraulic Backfill Dozer Blade + Gussets + Cylinder Guards + Hoses
  const dozerPivot = new THREE.Group();
  dozerPivot.name = 'dozer_blade_pivot';
  const dozerHingeZ = halfStraightZ * 0.42;
  const dozerHingeY = trackCenterY - 0.08;
  dozerPivot.position.set(0, dozerHingeY, dozerHingeZ);
  root.add(dozerPivot);

  let dozerCylRig: TwinCylinderRig | null = null;
  let currentDozerLift = opts.dozerLiftPct;

  if (hasDozer) {
    const bladeW = trackGauge + shoeW * 0.94;
    const armLen = halfStraightZ * 0.85 + 0.56;
    const armSpanX = Math.max(0.42, halfGauge - shoeW * 0.48);

    const bladeBodyParts: THREE.BufferGeometry[] = [];
    const bladeSteelParts: THREE.BufferGeometry[] = [];

    // Curved C-profile moldboard
    const moldShape = new THREE.Shape();
    moldShape.moveTo(0.0, 0.54);
    moldShape.quadraticCurveTo(-0.18, 0.24, 0.08, -0.02);
    moldShape.lineTo(0.15, -0.04);
    moldShape.quadraticCurveTo(-0.08, 0.24, 0.09, 0.54);
    moldShape.closePath();
    const moldGeo = extrudeSideProfileYZ(moldShape, bladeW, 0.008, 16);
    moldGeo.translate(0, -dozerHingeY + 0.08, armLen);
    bladeBodyParts.push(moldGeo);

    // Center torque cross-tube & rear reinforcement ribs behind moldboard
    const crossTube = new THREE.BoxGeometry(armSpanX * 2.04, 0.11, 0.12);
    crossTube.translate(0, -0.02, armLen * 0.58);
    bladeBodyParts.push(crossTube);

    for (const side of [-1, 1]) {
      const arm = new THREE.BoxGeometry(0.12, 0.15, armLen);
      arm.translate(side * armSpanX, -0.04, armLen * 0.5);
      bladeBodyParts.push(arm);

      const gusset = new THREE.BoxGeometry(0.16, 0.22, 0.24);
      gusset.translate(side * armSpanX, 0.02, armLen - 0.16);
      bladeBodyParts.push(gusset);

      const endPlate = new THREE.BoxGeometry(0.036, 0.54, 0.26);
      endPlate.translate(side * (bladeW * 0.5), -dozerHingeY + 0.34, armLen - 0.02);
      bladeBodyParts.push(endPlate);

      const lug = new THREE.BoxGeometry(0.09, 0.18, 0.18);
      lug.translate(side * (armSpanX * 0.72), -dozerHingeY + 0.46, armLen - 0.14);
      bladeSteelParts.push(lug);

      // Braided hydraulic dozer feed hose curving cleanly along inner push arm
      bladeSteelParts.push(
        makeHydraulicHoseGeo(
          [
            new THREE.Vector3(side * (armSpanX * 0.62), 0.10, 0.02),
            new THREE.Vector3(side * (armSpanX * 0.68), 0.16, armLen * 0.45),
            new THREE.Vector3(side * (armSpanX * 0.72), -dozerHingeY + 0.42, armLen - 0.22),
          ],
          0.015,
          10,
        ),
      );
    }

    // Bolt-on reversible hardened cutting wear edge + 10 plow-bolt bosses
    const edgeGeo = new THREE.BoxGeometry(bladeW + 0.02, 0.075, 0.035);
    edgeGeo.translate(0, -dozerHingeY + 0.06, armLen + 0.13);
    bladeSteelParts.push(edgeGeo);
    for (let b = 0; b < 10; b++) {
      const u = (b / 9) * 2 - 1;
      const bolt = new THREE.CylinderGeometry(0.014, 0.014, 0.05, 6);
      bolt.rotateX(Math.PI / 2);
      bolt.translate(u * (bladeW * 0.46), -dozerHingeY + 0.06, armLen + 0.14);
      bladeBodyParts.push(bolt);
    }

    const bladeBodyGeo = mergeStaticGeometries(bladeBodyParts);
    const bladeSteelGeo = mergeStaticGeometries(bladeSteelParts);
    disposables.push(bladeBodyGeo, bladeSteelGeo);

    const bladeMesh = new THREE.Mesh(bladeBodyGeo, bodyMat);
    bladeMesh.castShadow = true;
    dozerPivot.add(bladeMesh, new THREE.Mesh(bladeSteelGeo, accentMat));

    const pinBase = new THREE.Object3D();
    pinBase.position.set(0, trackCenterY + 0.22, dozerHingeZ + 0.12);
    carbodyGroup.add(pinBase);

    const pinBlade = new THREE.Object3D();
    pinBlade.position.set(0, -dozerHingeY + 0.48, armLen - 0.14);
    dozerPivot.add(pinBlade);

    dozerCylRig = createSymmetricTwinCylinderRig(
      armSpanX * 0.72,
      0.044,
      chassisMat,
      steelMat,
      chromeMat,
      root,
      pinBase,
      pinBlade,
      disposables,
    );
  }

  const setDozerLiftPct = (liftPct: number) => {
    currentDozerLift = THREE.MathUtils.clamp(liftPct, 0, 100);
    if (hasDozer) {
      dozerPivot.rotation.x = THREE.MathUtils.lerp(0.02, -0.34, currentDozerLift / 100);
      root.updateMatrixWorld(true);
      if (dozerCylRig) solveSymmetricTwinCylinderRig(dozerCylRig);
    }
  };

  const setExplode = (explodeM: number) => {
    currentExplodeM = explodeM;
    carbodyGroup.position.y = explodeM * 0.26;
    leftSprocket.position.x = halfGauge + explodeM * 0.35;
    rightSprocket.position.x = -halfGauge - explodeM * 0.35;
    dozerPivot.position.z = dozerHingeZ + explodeM * 0.42;
    updateTrackPhase(0, 0);
    setDozerLiftPct(currentDozerLift);
  };

  updateTrackPhase(0, 0);
  setDozerLiftPct(opts.dozerLiftPct);
  leftGrousers.computeBoundingSphere();
  rightGrousers.computeBoundingSphere();

  return {
    root,
    slewTopY,
    carbodyGroup,
    leftSprocket,
    rightSprocket,
    leftGrousers,
    rightGrousers,
    dozerPivot,
    updateTrackPhase,
    setDozerLiftPct,
    setExplode,
  };
}

export const EXCAVATOR_TRACK_DRIVE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'excavator_track_drive',
  shortLabel: 'Crawler Track Drive',
  name: 'Tracked Excavator Undercarriage, Instanced Grousers & Hydraulic Dozer',
  category: 'Heavy Equipment',
  description:
    'Decomposed & upgraded from EXCAVATORCAD: welded H-frame carbody, rotary center hydraulic swivel manifold, 24-bolt 360° toothed slew-ring bearing, 10-bolt planetary final-drive covers, 12-tooth sprockets, recoil tensioners, 7+2 rollers per side, 80 instanced selectable track shoes (3-Grouser / Swamp / Street Pad), and gusseted hydraulic backfill dozer blade.',
  sliders: [
    {
      key: 'shoeStyle',
      label: 'Track Shoe Pad',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: '3-Grouser' },
        { value: 1, label: 'Swamp' },
        { value: 2, label: 'Rubber' },
      ],
    },
    {
      key: 'dozerMode',
      label: 'Backfill Blade',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 1, label: '+Dozer' },
        { value: 0, label: 'Clean' },
      ],
    },
    {
      key: 'livery',
      label: 'Fleet Finish',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'CAT Ylw' },
        { value: 1, label: 'Teal' },
        { value: 2, label: 'Obsidian' },
      ],
    },
    { key: 'trackLength', label: 'Track Length', min: 2.8, max: 4.1, step: 0.05, unit: 'm' },
    { key: 'trackGauge', label: 'Track Gauge', min: 1.85, max: 2.85, step: 0.05, unit: 'm' },
    { key: 'shoeWidth', label: 'Grouser Width', min: 0.44, max: 0.72, step: 0.02, unit: 'm' },
    { key: 'dozerLiftPct', label: 'Dozer Lift', min: 0, max: 100, step: 2, unit: '%' },
  ],
  presets: [
    {
      id: 'crawler_dozer_yellow',
      label: '30T Earthmover + Dozer Blade',
      recipe: {
        version: '1.0.0',
        name: '30T Crawler Undercarriage with Instanced Grousers & Dozer Blade',
        seed: 7304,
        family: 'custom_asset',
        customAssetId: 'excavator_track_drive',
        presetId: 'crawler_dozer_yellow',
        geometryParams: { shoeStyle: 0, dozerMode: 1, livery: 0, trackLength: 3.45, trackGauge: 2.28, shoeWidth: 0.56, dozerLiftPct: 26 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#eab308',
          accentColor: '#374151',
          roughness: 0.36,
          metalness: 0.42,
          clearcoat: 0.35,
          normalStrength: 0.45,
          wear: 0.16,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 6800, friction: 0.85, restitution: 0.04, windStrength: 0, damping: 0.45 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 145, resonance: 0.72, decaySec: 0.58 },
        vrmAnchors: [{ id: 'slew_mount', role: 'strap_mount', position: [0, 0.90, 0], rotationEuler: [0, 0, 0] }],
      },
    },
    {
      id: 'crawler_wide_swamp',
      label: 'Wide-Shoe Low-Ground-Pressure Teal',
      recipe: {
        version: '1.0.0',
        name: 'Low-Ground-Pressure Wide-Shoe Crawler Track Drive',
        seed: 7348,
        family: 'custom_asset',
        customAssetId: 'excavator_track_drive',
        presetId: 'crawler_wide_swamp',
        geometryParams: { shoeStyle: 1, dozerMode: 0, livery: 1, trackLength: 3.75, trackGauge: 2.55, shoeWidth: 0.70, dozerLiftPct: 0 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#0f766e',
          accentColor: '#94a3b8',
          roughness: 0.38,
          metalness: 0.46,
          clearcoat: 0.3,
          normalStrength: 0.45,
          wear: 0.2,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 7400, friction: 0.9, restitution: 0.04, windStrength: 0, damping: 0.48 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 138, resonance: 0.7, decaySec: 0.6 },
        vrmAnchors: [{ id: 'slew_mount', role: 'strap_mount', position: [0, 0.90, 0], rotationEuler: [0, 0, 0] }],
      },
    },
    {
      id: 'crawler_elysium_obsidian',
      label: 'ELYSIUM Street-Pad Obsidian',
      recipe: {
        version: '1.0.0',
        name: 'ELYSIUM Obsidian Crawler Track Drive & Gold-Edge Dozer',
        seed: 7392,
        family: 'custom_asset',
        customAssetId: 'excavator_track_drive',
        presetId: 'crawler_elysium_obsidian',
        geometryParams: { shoeStyle: 2, dozerMode: 1, livery: 2, trackLength: 3.30, trackGauge: 2.15, shoeWidth: 0.54, dozerLiftPct: 45 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1b2230',
          accentColor: '#f59e0b',
          roughness: 0.3,
          metalness: 0.62,
          clearcoat: 0.55,
          normalStrength: 0.4,
          wear: 0.1,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 6200, friction: 0.88, restitution: 0.05, windStrength: 0, damping: 0.44 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 155, resonance: 0.76, decaySec: 0.54 },
        vrmAnchors: [{ id: 'slew_mount', role: 'strap_mount', position: [0, 0.90, 0], rotationEuler: [0, 0, 0] }],
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_ExcavatorTrackDrive_Asset';

    const g = recipe.geometryParams;
    const shoeStyle = Math.max(0, Math.min(2, Math.round(g.shoeStyle ?? 0)));
    const hasDozer = Math.round(g.dozerMode ?? 1) === 1;
    const liveryIdx = Math.max(0, Math.min(2, Math.round(g.livery ?? 0)));
    const trackLen = THREE.MathUtils.clamp(g.trackLength ?? 3.45, 2.75, 4.15);
    const trackGauge = THREE.MathUtils.clamp(g.trackGauge ?? 2.28, 1.8, 2.9);
    const shoeW = THREE.MathUtils.clamp(g.shoeWidth ?? 0.56, 0.42, 0.74);
    const baseDozerLift = THREE.MathUtils.clamp(g.dozerLiftPct ?? 26, 0, 100);

    const disposables: Array<{ dispose: () => void }> = [];
    const tex = createHeavyEquipmentTextures(recipe.seed, disposables);
    const bodyColors = [0xeab308, 0x0f766e, 0x1a2230];
    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColors[liveryIdx],
      roughness: 0.34,
      metalness: 0.34,
      bumpMap: tex.enamelBump,
      bumpScale: 0.008,
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.60,
      metalness: 0.66,
      bumpMap: tex.diamondBump,
      bumpScale: 0.006,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x525d6d, roughness: 0.38, metalness: 0.84 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2eaf4, roughness: 0.14, metalness: 0.96 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: liveryIdx === 2 ? 0xf59e0b : 0x334155,
      roughness: 0.38,
      metalness: 0.72,
    });
    disposables.push(bodyMat, chassisMat, steelMat, chromeMat, accentMat);

    const built = buildCrawlerUndercarriage({
      trackLen,
      trackGauge,
      shoeW,
      shoeStyle,
      hasDozer,
      dozerLiftPct: baseDozerLift,
      bodyMat,
      chassisMat,
      steelMat,
      chromeMat,
      accentMat,
      disposables,
    });
    root.add(built.root);
    built.setExplode(recipe.constructionTiers.explodeM);

    let trackPhase = 0;
    root.userData.stepBenchSpin = (dt: number, elapsed: number) => {
      trackPhase = (trackPhase + dt * 0.16) % 1;
      built.updateTrackPhase(trackPhase, trackPhase);
      if (hasDozer) {
        built.setDozerLiftPct(12 + (Math.sin(elapsed * 1.4) * 0.5 + 0.5) * 76);
      }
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Tracked Excavator Undercarriage & Instanced Grousers
  const trackLen = params.trackLength ?? 3.45;
  const trackGauge = params.trackGauge ?? 2.28;
  const shoeW = params.shoeWidth ?? 0.56;
  const carGeo = new THREE.BoxGeometry(trackGauge * 0.72, 0.34, 1.25);
  const frameGeo = new THREE.BoxGeometry(shoeW, 0.68, trackLen);
  const sprocketGeo = new THREE.CylinderGeometry(0.32, 0.32, shoeW * 0.3, 14);
  sprocketGeo.rotateZ(Math.PI / 2);
  const bladeGeo = new THREE.BoxGeometry(trackGauge + shoeW, 0.52, 0.18);
  disposables.push(carGeo, frameGeo, sprocketGeo, bladeGeo);

  const carbody = new THREE.Group();
  carbody.name = 'track_carbody_slew';
  const cMesh = new THREE.Mesh(carGeo, secondaryMat);
  cMesh.position.y = 0.56 + recipe.constructionTiers.explodeM * 0.26;
  carbody.add(cMesh);

  const leftTrack = new THREE.Mesh(frameGeo, secondaryMat);
  leftTrack.name = 'track_grousers_left';
  leftTrack.position.set(trackGauge * 0.5, 0.34, 0);
  const rightTrack = new THREE.Mesh(frameGeo, secondaryMat);
  rightTrack.name = 'track_grousers_right';
  rightTrack.position.set(-trackGauge * 0.5, 0.34, 0);

  const leftSprocket = new THREE.Group();
  leftSprocket.name = 'sprocket_left_spin';
  leftSprocket.position.set(trackGauge * 0.5, 0.36, -trackLen * 0.42);
  leftSprocket.add(new THREE.Mesh(sprocketGeo, accentMat));

  const rightSprocket = new THREE.Group();
  rightSprocket.name = 'sprocket_right_spin';
  rightSprocket.position.set(-trackGauge * 0.5, 0.36, -trackLen * 0.42);
  rightSprocket.add(new THREE.Mesh(sprocketGeo, accentMat));

  const dozerPivot = new THREE.Group();
  dozerPivot.name = 'dozer_blade_pivot';
  dozerPivot.position.set(0, 0.32, trackLen * 0.55);
  dozerPivot.add(new THREE.Mesh(bladeGeo, primaryMat));

  root.add(carbody, leftTrack, rightTrack, leftSprocket, rightSprocket, dozerPivot);
  const update = (dt: number, _elapsed: number) => {
    leftSprocket.rotation.x += dt * 1.4;
    rightSprocket.rotation.x += dt * 1.4;
  };`,
};
