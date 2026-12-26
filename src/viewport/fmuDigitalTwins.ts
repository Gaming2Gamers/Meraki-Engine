import * as THREE from 'three';

export interface FmuMountVisualHint {
  dof?: number;
  jointNames?: readonly string[];
  preset?: string;
}

export interface FmuExplicitJointMeta {
  dofIndex: number;
  axis: 'x' | 'y' | 'z';
  mode: 'rot' | 'linear_y' | 'linear_x';
  scale?: number;
  offset?: number;
  minDelta?: number;
  maxDelta?: number;
}

interface KintsugiTwinPalette {
  obsidianMat: THREE.MeshPhysicalMaterial;
  slateMetalMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshPhysicalMaterial;
  cyanEmissiveMat: THREE.MeshStandardMaterial;
}

function createKintsugiTwinPalette(): KintsugiTwinPalette {
  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0d19,
    roughness: 0.24,
    metalness: 0.74,
    clearcoat: 0.68,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.38,
  });

  const slateMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1d263b,
    roughness: 0.28,
    metalness: 0.86,
    envMapIntensity: 1.28,
  });

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4af37,
    roughness: 0.18,
    metalness: 0.96,
    clearcoat: 0.45,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.48,
  });

  const cyanEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0x0095ff,
    emissive: 0x0095ff,
    emissiveIntensity: 1.55,
    roughness: 0.16,
    metalness: 0.28,
  });

  return { obsidianMat, slateMetalMat, goldMat, cyanEmissiveMat };
}

function tagJoint(obj: THREE.Object3D, meta: FmuExplicitJointMeta): THREE.Object3D {
  obj.userData.fmuJoint = meta;
  return obj;
}

function enableShadowsRecursive(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
}

/**
 * Builds the reflective Deep Obsidian (`#0b0d19`), 24k Gold (`#d4af37`), and
 * Electric Cyan (`#0095ff`) Kintsugi Studio Turntable Plinth & Co-Sim Telemetry Halo.
 */
export function buildFmuKintsugiTurntableStage(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'FmuCoSimTelemetryRing';
  g.visible = false;

  // Reflective clearcoat obsidian turntable platter sitting flush at y <= -0.001 (zero Z-fighting)
  const platterGeo = new THREE.CylinderGeometry(0.935, 0.968, 0.014, 64);
  const platterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0d19,
    roughness: 0.15,
    metalness: 0.82,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.55,
  });
  const platterMesh = new THREE.Mesh(platterGeo, platterMat);
  platterMesh.name = 'FmuObsidianTurntablePlatter';
  platterMesh.position.y = -0.008;
  platterMesh.receiveShadow = true;
  g.add(platterMesh);

  // Machined 24k Gold Kintsugi outer bevel collar
  const rimCollarGeo = new THREE.TorusGeometry(0.938, 0.0085, 12, 64);
  rimCollarGeo.rotateX(Math.PI / 2);
  const rimCollarMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4af37,
    roughness: 0.18,
    metalness: 0.96,
    clearcoat: 0.5,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.5,
  });
  const rimCollarMesh = new THREE.Mesh(rimCollarGeo, rimCollarMat);
  rimCollarMesh.position.y = -0.001;
  g.add(rimCollarMesh);

  // Subtle inlaid 24k Gold inner vernier ring
  const vernierGeo = new THREE.RingGeometry(0.515, 0.528, 64);
  vernierGeo.rotateX(-Math.PI / 2);
  const vernierMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.22,
    metalness: 0.94,
    side: THREE.DoubleSide,
  });
  const vernierMesh = new THREE.Mesh(vernierGeo, vernierMat);
  vernierMesh.position.y = 0.0005;
  g.add(vernierMesh);

  // Electric cyan (#0095ff) outer active telemetry halo (animated at 144 Hz by velocity)
  const outerGeo = new THREE.RingGeometry(0.955, 1.01, 64);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x0095ff,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.name = 'FmuRingOuterCyan';
  outerMesh.position.y = 0.001;
  outerMesh.renderOrder = 11;
  g.add(outerMesh);

  // 24k Gold (#d4af37) Kintsugi inner datum ring (pulses on contact_impulse_foley)
  const innerGeo = new THREE.RingGeometry(0.758, 0.786, 64);
  innerGeo.rotateX(-Math.PI / 2);
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xd4af37,
    transparent: true,
    opacity: 0.74,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  innerMesh.name = 'FmuRingInnerGold';
  innerMesh.position.y = 0.0012;
  innerMesh.renderOrder = 11;
  g.add(innerMesh);

  // 12 precision radial 24k Gold azimuth ticks (4 cardinal major bars + 8 minor 30° ticks)
  const majorTickGeo = new THREE.PlaneGeometry(0.028, 0.135);
  majorTickGeo.rotateX(-Math.PI / 2);
  const minorTickGeo = new THREE.PlaneGeometry(0.014, 0.072);
  minorTickGeo.rotateX(-Math.PI / 2);
  const tickMat = new THREE.MeshBasicMaterial({
    color: 0xd4af37,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6;
    const isCardinal = i % 3 === 0;
    const radius = isCardinal ? 0.858 : 0.882;
    const tick = new THREE.Mesh(isCardinal ? majorTickGeo : minorTickGeo, tickMat);
    tick.position.set(Math.sin(a) * radius, 0.0018, Math.cos(a) * radius);
    tick.rotation.y = a;
    tick.renderOrder = 12;
    g.add(tick);
  }

  return g;
}

/**
 * 1-DOF 1220 mm HGR20 Linear Torso Lift Spine + NEMA 23 Brake Digital Twin.
 */
function buildHgr20Spine1DofTwin(palette: KintsugiTwinPalette): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Gemmai_HGR20_1220mm_Spine_Twin';
  root.userData.hasExplicitDofRig = true;

  const { obsidianMat, slateMetalMat, goldMat, cyanEmissiveMat } = palette;

  // Heavy machined base pedestal
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.06, 40), obsidianMat);
  basePlate.position.y = 0.03;
  root.add(basePlate);

  const baseGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.01, 12, 48), goldMat);
  baseGoldRing.rotation.x = Math.PI / 2;
  baseGoldRing.position.y = 0.061;
  root.add(baseGoldRing);

  // Rear vertical spine extrusion column
  const extrusion = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.28, 0.075), obsidianMat);
  extrusion.position.set(0, 0.70, -0.045);
  root.add(extrusion);

  // Gold Kintsugi vertical inlay seams on column
  for (const sx of [-0.076, 0.076]) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006, 1.26, 0.012), goldMat);
    seam.position.set(sx, 0.70, -0.012);
    root.add(seam);
  }

  // Twin HGR20 precision linear profile rails + central ballscrew
  for (const rx of [-0.052, 0.052]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.22, 0.022), slateMetalMat);
    rail.position.set(rx, 0.69, 0.004);
    root.add(rail);
  }
  const ballscrew = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.22, 20), goldMat);
  ballscrew.position.set(0, 0.69, 0.006);
  root.add(ballscrew);

  // Cyan optical linear encoder strip
  const encoderStrip = new THREE.Mesh(new THREE.BoxGeometry(0.008, 1.16, 0.005), cyanEmissiveMat);
  encoderStrip.position.set(0.026, 0.69, -0.005);
  root.add(encoderStrip);

  // Lower NEMA 23 stepper + electromagnetic brake housing
  const nemaMotor = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.125, 0.086), obsidianMat);
  nemaMotor.position.set(0, 0.125, -0.115);
  root.add(nemaMotor);
  const brakeCollar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.09), goldMat);
  brakeCollar.position.set(0, 0.165, -0.115);
  root.add(brakeCollar);

  // Top bearing bridge cap
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.13), obsidianMat);
  topCap.position.set(0, 1.355, -0.02);
  root.add(topCap);
  const topGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.012, 0.134), goldMat);
  topGoldTrim.position.set(0, 1.382, -0.02);
  root.add(topGoldTrim);

  // Articulated HGR20 Torso Lift Carriage (DOF 0: linear_y in meters, qPos in [0, 1.22], init 0.35)
  const carriage = tagJoint(new THREE.Group(), {
    dofIndex: 0,
    axis: 'y',
    mode: 'linear_y',
    scale: 0.78,
    offset: 0.35,
    minDelta: -0.28,
    maxDelta: 0.68,
  });
  carriage.name = 'hgr20_torso_lift_spine_m';
  carriage.position.set(0, 0.48, 0.025);
  root.add(carriage);

  const carriageBlock = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.15, 0.085), obsidianMat);
  carriage.add(carriageBlock);

  const flangeGold = new THREE.Mesh(new THREE.BoxGeometry(0.206, 0.02, 0.092), goldMat);
  flangeGold.position.y = 0.055;
  carriage.add(flangeGold);

  const flangeGoldBot = new THREE.Mesh(new THREE.BoxGeometry(0.206, 0.016, 0.092), goldMat);
  flangeGoldBot.position.y = -0.055;
  carriage.add(flangeGoldBot);

  const statusHalo = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.0075, 12, 32), cyanEmissiveMat);
  statusHalo.position.set(0, 0, 0.046);
  carriage.add(statusHalo);

  // Twin HGR20 bearing pillow blocks behind carriage
  for (const bx of [-0.052, 0.052]) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.13, 0.036), slateMetalMat);
    block.position.set(bx, 0, -0.032);
    carriage.add(block);
  }

  enableShadowsRecursive(root);
  return root;
}

/**
 * Builds a single articulated 7-DOF or 8-DOF SteadyWin OpenArm CAN actuator chain.
 * Used standalone for `7-DOF SteadyWin OpenArm` (vertical pedestal mount) and in
 * mirrored left/right pairs for `17-DOF Bimanual OpenArm + Spine`.
 */
function buildSteadyWinOpenArmChain(
  palette: KintsugiTwinPalette,
  startDofIndex: number,
  hasGripperDof: boolean,
  sideSign: 1 | -1 | 0,
): THREE.Group {
  const { obsidianMat, slateMetalMat, goldMat, cyanEmissiveMat } = palette;
  const armRoot = new THREE.Group();
  armRoot.name =
    sideSign === -1 ? 'RightOpenArmChain' : sideSign === 1 ? 'LeftOpenArmChain' : 'OpenArm7DofChain';

  const addActuatorDrum = (
    parent: THREE.Object3D,
    radius: number,
    length: number,
    rotAxis: 'x' | 'y' | 'z',
  ) => {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 24), obsidianMat);
    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.01, radius * 0.11, 10, 28),
      goldMat,
    );
    const cyanRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.015, radius * 0.08, 10, 28),
      cyanEmissiveMat,
    );
    if (rotAxis === 'x') {
      drum.rotation.z = Math.PI / 2;
      goldRing.rotation.y = Math.PI / 2;
      goldRing.position.x = length * 0.36;
      cyanRing.rotation.y = Math.PI / 2;
      cyanRing.position.x = -length * 0.36;
    } else if (rotAxis === 'z') {
      drum.rotation.x = Math.PI / 2;
      goldRing.position.z = length * 0.36;
      cyanRing.position.z = -length * 0.36;
    } else {
      goldRing.rotation.x = Math.PI / 2;
      goldRing.position.y = length * 0.36;
      cyanRing.rotation.x = Math.PI / 2;
      cyanRing.position.y = -length * 0.36;
    }
    parent.add(drum, goldRing, cyanRing);
  };

  const verticalMount = sideSign === 0;
  const linkDirY = verticalMount ? 1 : -1;

  // J1: Shoulder Pitch
  const j1 = tagJoint(new THREE.Group(), {
    dofIndex: startDofIndex + 0,
    axis: 'x',
    mode: 'rot',
    scale: 0.68,
  });
  j1.name = `openarm_dof_${startDofIndex + 0}_shoulder_pitch`;
  armRoot.add(j1);
  addActuatorDrum(j1, 0.052, 0.088, 'x');

  // J2: Shoulder Roll
  const j2 = tagJoint(new THREE.Group(), {
    dofIndex: startDofIndex + 1,
    axis: 'z',
    mode: 'rot',
    scale: 0.62,
  });
  j2.name = `openarm_dof_${startDofIndex + 1}_shoulder_roll`;
  j2.position.set(sideSign * 0.035, linkDirY * 0.065, 0);
  if (!verticalMount) {
    // Slight natural outward resting splay so bimanual arms never collide with spine column
    j2.rotation.z = sideSign * 0.16;
  }
  j1.add(j2);
  addActuatorDrum(j2, 0.046, 0.078, 'z');

  // J3: Shoulder Yaw + Upper Arm Link
  const j3 = tagJoint(new THREE.Group(), {
    dofIndex: startDofIndex + 2,
    axis: 'y',
    mode: 'rot',
    scale: 0.72,
  });
  j3.name = `openarm_dof_${startDofIndex + 2}_shoulder_yaw`;
  j3.position.set(0, linkDirY * 0.055, 0);
  j2.add(j3);

  const upperLen = 0.215;
  const upperTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.033, 0.038, upperLen, 20),
    obsidianMat,
  );
  upperTube.position.y = linkDirY * (upperLen * 0.5);
  j3.add(upperTube);

  const upperGoldBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.039, 0.039, 0.016, 20),
    goldMat,
  );
  upperGoldBand.position.y = linkDirY * (upperLen * 0.5);
  j3.add(upperGoldBand);

  // J4: Elbow Pitch
  const j4 = tagJoint(new THREE.Group(), {
    dofIndex: startDofIndex + 3,
    axis: 'x',
    mode: 'rot',
    scale: 0.72,
  });
  j4.name = `openarm_dof_${startDofIndex + 3}_elbow_pitch`;
  j4.position.set(0, linkDirY * upperLen, 0);
  j4.rotation.x = verticalMount ? 0.32 : -0.45;
  j3.add(j4);
  addActuatorDrum(j4, 0.042, 0.074, 'x');

  // J5: Forearm Roll + Forearm Link
  const j5 = tagJoint(new THREE.Group(), {
    dofIndex: startDofIndex + 4,
    axis: 'y',
    mode: 'rot',
    scale: 0.75,
  });
  j5.name = `openarm_dof_${startDofIndex + 4}_forearm_roll`;
  j5.position.set(0, linkDirY * 0.045, 0);
  j4.add(j5);

  const foreLen = 0.195;
  const foreTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.027, 0.032, foreLen, 20),
    slateMetalMat,
  );
  foreTube.position.y = linkDirY * (foreLen * 0.5);
  j5.add(foreTube);

  // J6: Wrist Pitch
  const j6 = tagJoint(new THREE.Group(), {
    dofIndex: startDofIndex + 5,
    axis: 'x',
    mode: 'rot',
    scale: 0.72,
  });
  j6.name = `openarm_dof_${startDofIndex + 5}_wrist_pitch`;
  j6.position.set(0, linkDirY * foreLen, 0);
  j5.add(j6);
  addActuatorDrum(j6, 0.032, 0.056, 'x');

  // J7: Wrist Roll + SteadyWin Parallel Gripper
  const j7 = tagJoint(new THREE.Group(), {
    dofIndex: startDofIndex + 6,
    axis: 'y',
    mode: 'rot',
    scale: 0.85,
  });
  j7.name = `openarm_dof_${startDofIndex + 6}_wrist_roll`;
  j7.position.set(0, linkDirY * 0.042, 0);
  j6.add(j7);

  const gripperBody = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.036, 0.042), obsidianMat);
  gripperBody.position.y = linkDirY * 0.02;
  j7.add(gripperBody);

  const gripperGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.008, 0.045), goldMat);
  gripperGoldTrim.position.y = linkDirY * 0.036;
  j7.add(gripperGoldTrim);

  for (const jawSign of [-1, 1] as const) {
    const jawGroup = new THREE.Group();
    jawGroup.position.set(jawSign * 0.018, linkDirY * 0.068, 0);
    if (hasGripperDof) {
      tagJoint(jawGroup, {
        dofIndex: startDofIndex + 7,
        axis: 'x',
        mode: 'linear_x',
        scale: jawSign * 0.022,
        offset: 0.2,
        minDelta: -0.012,
        maxDelta: 0.022,
      });
      jawGroup.name = `openarm_dof_${startDofIndex + 7}_gripper_${jawSign > 0 ? 'a' : 'b'}`;
    }
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.058, 0.022), goldMat);
    const tipPad = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.022, 0.02), cyanEmissiveMat);
    tipPad.position.set(-jawSign * 0.005, linkDirY * 0.014, 0);
    jawGroup.add(finger, tipPad);
    j7.add(jawGroup);
  }

  return armRoot;
}

/**
 * 7-DOF SteadyWin OpenArm Benchtop Digital Twin.
 */
function buildOpenArm7DofTwin(palette: KintsugiTwinPalette): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Gemmai_OpenArm_7DOF_Twin';
  root.userData.hasExplicitDofRig = true;

  const { obsidianMat, goldMat, cyanEmissiveMat } = palette;

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 36), obsidianMat);
  plinth.position.y = 0.04;
  root.add(plinth);

  const goldCollar = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.009, 12, 44), goldMat);
  goldCollar.rotation.x = Math.PI / 2;
  goldCollar.position.y = 0.081;
  root.add(goldCollar);

  const turretRiser = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.11, 28), obsidianMat);
  turretRiser.position.y = 0.135;
  root.add(turretRiser);

  const riserHalo = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.006, 10, 32), cyanEmissiveMat);
  riserHalo.rotation.x = Math.PI / 2;
  riserHalo.position.y = 0.16;
  root.add(riserHalo);

  const arm = buildSteadyWinOpenArmChain(palette, 0, false, 0);
  arm.position.set(0, 0.21, 0);
  root.add(arm);

  enableShadowsRecursive(root);
  return root;
}

/**
 * 17-DOF Bimanual SteadyWin OpenArm (CAN 1..8 & 11..18) + 1220 mm HGR20 Torso Lift Spine Digital Twin.
 */
function buildBimanual17DofOpenArmSpineTwin(palette: KintsugiTwinPalette): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Gemmai_Bimanual_17DOF_OpenArm_Spine_Twin';
  root.userData.hasExplicitDofRig = true;

  const { obsidianMat, slateMetalMat, goldMat, cyanEmissiveMat } = palette;

  // GP-162-inspired bespoke octagonal/cylindrical base pedestal
  const chassisBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.085, 32), obsidianMat);
  chassisBase.position.y = 0.0425;
  root.add(chassisBase);

  const baseGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.01, 12, 48), goldMat);
  baseGoldTrim.rotation.x = Math.PI / 2;
  baseGoldTrim.position.y = 0.086;
  root.add(baseGoldTrim);

  const baseCyanHalo = new THREE.Mesh(new THREE.TorusGeometry(0.302, 0.0055, 10, 48), cyanEmissiveMat);
  baseCyanHalo.rotation.x = Math.PI / 2;
  baseCyanHalo.position.y = 0.042;
  root.add(baseCyanHalo);

  // 1220 mm HGR20 vertical spine column
  const spineColumn = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.24, 0.085), obsidianMat);
  spineColumn.position.set(0, 0.705, -0.03);
  root.add(spineColumn);

  for (const rx of [-0.052, 0.052]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.018, 1.20, 0.02), slateMetalMat);
    rail.position.set(rx, 0.705, 0.02);
    root.add(rail);
  }
  const ballscrew = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1.20, 18), goldMat);
  ballscrew.position.set(0, 0.705, 0.02);
  root.add(ballscrew);

  const nemaBrake = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.12, 0.085), obsidianMat);
  nemaBrake.position.set(0, 0.145, -0.105);
  root.add(nemaBrake);

  const topCrown = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.042, 0.12), obsidianMat);
  topCrown.position.set(0, 1.345, -0.02);
  root.add(topCrown);
  const topGold = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.011, 0.124), goldMat);
  topGold.position.set(0, 1.368, -0.02);
  root.add(topGold);

  // DOF 16: Articulated HGR20 Torso Lift Carriage carrying both 8-DOF OpenArms!
  const torsoCarriage = tagJoint(new THREE.Group(), {
    dofIndex: 16,
    axis: 'y',
    mode: 'linear_y',
    scale: 0.44,
    offset: 0.35,
    minDelta: -0.18,
    maxDelta: 0.38,
  });
  torsoCarriage.name = 'hgr20_torso_lift_spine_1220mm_m';
  torsoCarriage.position.set(0, 0.96, 0.03);
  root.add(torsoCarriage);

  // Sculpted Kintsugi Bimanual Shoulder Yoke & Chest Core
  const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.13), obsidianMat);
  torsoCarriage.add(chestCore);

  const shoulderBridge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.082, 0.105), obsidianMat);
  shoulderBridge.position.y = 0.075;
  torsoCarriage.add(shoulderBridge);

  const bridgeGoldSeam = new THREE.Mesh(new THREE.BoxGeometry(0.466, 0.014, 0.11), goldMat);
  bridgeGoldSeam.position.y = 0.118;
  torsoCarriage.add(bridgeGoldSeam);

  const coreHalo = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.007, 12, 32), cyanEmissiveMat);
  coreHalo.position.set(0, 0.01, 0.068);
  torsoCarriage.add(coreHalo);

  // PCA9685 / RPLiDAR compact sensor turret crown atop the bimanual shoulder bridge
  const neckPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.054, 0.07, 20), slateMetalMat);
  neckPedestal.position.set(0, 0.16, 0);
  torsoCarriage.add(neckPedestal);

  const sensorHead = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.048, 24), obsidianMat);
  sensorHead.position.set(0, 0.215, 0);
  torsoCarriage.add(sensorHead);

  const lidarRing = new THREE.Mesh(new THREE.TorusGeometry(0.059, 0.0055, 10, 32), cyanEmissiveMat);
  lidarRing.rotation.x = Math.PI / 2;
  lidarRing.position.set(0, 0.218, 0);
  torsoCarriage.add(lidarRing);

  // Right 8-DOF SteadyWin OpenArm (CAN 1..8 -> DOFs 0..7)
  const rightArm = buildSteadyWinOpenArmChain(palette, 0, true, -1);
  rightArm.position.set(-0.245, 0.075, 0.01);
  torsoCarriage.add(rightArm);

  // Left 8-DOF SteadyWin OpenArm (CAN 11..18 -> DOFs 8..15)
  const leftArm = buildSteadyWinOpenArmChain(palette, 8, true, 1);
  leftArm.position.set(0.245, 0.075, 0.01);
  torsoCarriage.add(leftArm);

  enableShadowsRecursive(root);
  return root;
}

/**
 * 23-DOF Coupled MuJoCo Humanoid NeuralODE Digital Twin.
 * Mounted on a sleek dorsal calibration stanchion so all 23 anatomical joints
 * (3-DOF spine, dual 6-DOF legs, dual 4-DOF arms) articulate freely at 144 Hz.
 */
function buildHumanoid23DofMujocoTwin(palette: KintsugiTwinPalette): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Gemmai_Humanoid_23DOF_MuJoCo_Twin';
  root.userData.hasExplicitDofRig = true;

  const { obsidianMat, slateMetalMat, goldMat, cyanEmissiveMat } = palette;

  // Sleek low-profile calibration stand base & dorsal pelvis stanchion (keeps feet above y=0 during swing)
  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.036, 36), obsidianMat);
  standBase.position.y = 0.018;
  root.add(standBase);

  const standGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.007, 10, 44), goldMat);
  standGoldRing.rotation.x = Math.PI / 2;
  standGoldRing.position.y = 0.037;
  root.add(standGoldRing);

  const dorsalPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.92, 18), slateMetalMat);
  dorsalPost.position.set(0, 0.49, -0.155);
  root.add(dorsalPost);

  const cradleArm = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.13), goldMat);
  cradleArm.position.set(0, 0.93, -0.09);
  root.add(cradleArm);

  // Pelvis root suspended at y = 0.94 m
  const pelvis = new THREE.Group();
  pelvis.name = 'humanoid_pelvis_root';
  pelvis.position.set(0, 0.94, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.115, 0.145), obsidianMat);
  pelvis.add(pelvisMesh);

  const pelvisGoldBelt = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.016, 0.15), goldMat);
  pelvisGoldBelt.position.y = 0.048;
  pelvis.add(pelvisGoldBelt);

  // -------------------------------------------------------------------------
  // DOFs 0..2: 3-DOF Spine (spine_pitch, spine_roll, spine_yaw)
  // -------------------------------------------------------------------------
  const spinePitch = tagJoint(new THREE.Group(), {
    dofIndex: 0,
    axis: 'x',
    mode: 'rot',
    scale: 0.72,
  });
  spinePitch.name = 'spine_pitch';
  spinePitch.position.set(0, 0.065, 0);
  pelvis.add(spinePitch);

  const spineRoll = tagJoint(new THREE.Group(), {
    dofIndex: 1,
    axis: 'z',
    mode: 'rot',
    scale: 0.72,
  });
  spineRoll.name = 'spine_roll';
  spinePitch.add(spineRoll);

  const spineYaw = tagJoint(new THREE.Group(), {
    dofIndex: 2,
    axis: 'y',
    mode: 'rot',
    scale: 0.82,
  });
  spineYaw.name = 'spine_yaw';
  spineRoll.add(spineYaw);

  // Waist + Sculpted Thoracic Armor + Sternal NeuralODE Core + Head/Visor
  const waistCore = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.12, 24), slateMetalMat);
  waistCore.position.y = 0.06;
  spineYaw.add(waistCore);

  const chestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.27, 0.165), obsidianMat);
  chestMesh.position.y = 0.245;
  spineYaw.add(chestMesh);

  // 24k Gold Kintsugi collar & V-seams on chest
  const chestGoldCollar = new THREE.Mesh(new THREE.BoxGeometry(0.308, 0.016, 0.17), goldMat);
  chestGoldCollar.position.y = 0.372;
  spineYaw.add(chestGoldCollar);

  const sternalHalo = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.007, 12, 32), cyanEmissiveMat);
  sternalHalo.position.set(0, 0.255, 0.086);
  spineYaw.add(sternalHalo);

  const sternalGoldHub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 20), goldMat);
  sternalGoldHub.rotation.x = Math.PI / 2;
  sternalGoldHub.position.set(0, 0.255, 0.085);
  spineYaw.add(sternalGoldHub);

  // Neck & Humanoid Head with Electric Cyan Visor
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.075, 20), slateMetalMat);
  neck.position.y = 0.415;
  spineYaw.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.525;
  spineYaw.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.095, 28, 22), obsidianMat);
  cranium.scale.set(0.92, 1.08, 0.98);
  headGroup.add(cranium);

  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.089, 0.089, 0.036, 28, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
    cyanEmissiveMat,
  );
  visor.position.set(0, 0.008, 0.008);
  headGroup.add(visor);

  const headCrownSeam = new THREE.Mesh(
    new THREE.TorusGeometry(0.091, 0.0045, 10, 32, Math.PI),
    goldMat,
  );
  headCrownSeam.rotation.y = Math.PI / 2;
  headCrownSeam.position.y = 0.012;
  headGroup.add(headCrownSeam);

  // -------------------------------------------------------------------------
  // Helper: 6-DOF Bipedal Leg (Left = DOFs 3..8, Right = DOFs 9..14)
  // -------------------------------------------------------------------------
  const addHumanoidLeg = (isLeft: boolean, baseDof: number) => {
    const sideX = isLeft ? 0.105 : -0.105;
    const prefix = isLeft ? 'left' : 'right';

    const hipSocket = new THREE.Mesh(new THREE.SphereGeometry(0.048, 18, 14), goldMat);
    hipSocket.position.set(sideX, -0.03, 0);
    pelvis.add(hipSocket);

    const hipPitch = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 0,
      axis: 'x',
      mode: 'rot',
      scale: 0.58,
    });
    hipPitch.name = `${prefix}UpperLeg_pitch`;
    hipPitch.position.set(sideX, -0.03, 0);
    pelvis.add(hipPitch);

    const hipRoll = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 1,
      axis: 'z',
      mode: 'rot',
      scale: 0.52,
    });
    hipRoll.name = `${prefix}UpperLeg_roll`;
    hipPitch.add(hipRoll);

    const hipYaw = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 2,
      axis: 'y',
      mode: 'rot',
      scale: 0.65,
    });
    hipYaw.name = `${prefix}UpperLeg_yaw`;
    hipRoll.add(hipYaw);

    const thighLen = 0.36;
    const thighMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.042, thighLen, 20),
      obsidianMat,
    );
    thighMesh.position.y = -thighLen * 0.5;
    hipYaw.add(thighMesh);

    const thighSeam = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.014, 20), goldMat);
    thighSeam.position.y = -thighLen * 0.5;
    hipYaw.add(thighSeam);

    // Knee joint
    const kneeDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.072, 20), goldMat);
    kneeDrum.rotation.z = Math.PI / 2;
    kneeDrum.position.y = -thighLen;
    hipYaw.add(kneeDrum);

    const kneeHalo = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0045, 10, 24), cyanEmissiveMat);
    kneeHalo.rotation.y = Math.PI / 2;
    kneeHalo.position.set(isLeft ? 0.037 : -0.037, -thighLen, 0);
    hipYaw.add(kneeHalo);

    const kneePitch = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 3,
      axis: 'x',
      mode: 'rot',
      scale: 0.58,
    });
    kneePitch.name = `${prefix}LowerLeg_pitch`;
    kneePitch.position.y = -thighLen;
    hipYaw.add(kneePitch);

    const shinLen = 0.35;
    const shinMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.041, 0.031, shinLen, 20),
      slateMetalMat,
    );
    shinMesh.position.y = -shinLen * 0.5;
    kneePitch.add(shinMesh);

    // Ankle 2-DOF (Foot Pitch & Roll)
    const anklePitch = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 4,
      axis: 'x',
      mode: 'rot',
      scale: 0.72,
    });
    anklePitch.name = `${prefix}Foot_pitch`;
    anklePitch.position.y = -shinLen;
    kneePitch.add(anklePitch);

    const ankleRoll = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 5,
      axis: 'z',
      mode: 'rot',
      scale: 0.72,
    });
    ankleRoll.name = `${prefix}Foot_roll`;
    anklePitch.add(ankleRoll);

    const ankleHub = new THREE.Mesh(new THREE.SphereGeometry(0.033, 16, 12), goldMat);
    ankleRoll.add(ankleHub);

    const footPlate = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.036, 0.195), obsidianMat);
    footPlate.position.set(0, -0.026, 0.042);
    ankleRoll.add(footPlate);

    const footToeGold = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 0.035), goldMat);
    footToeGold.position.set(0, -0.036, 0.125);
    ankleRoll.add(footToeGold);

    const footSoleCyan = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.005, 0.18), cyanEmissiveMat);
    footSoleCyan.position.set(0, -0.043, 0.042);
    ankleRoll.add(footSoleCyan);
  };

  addHumanoidLeg(true, 3);
  addHumanoidLeg(false, 9);

  // -------------------------------------------------------------------------
  // Helper: 4-DOF Humanoid Arm (Left = DOFs 15..18, Right = DOFs 19..22)
  // -------------------------------------------------------------------------
  const addHumanoidArm = (isLeft: boolean, baseDof: number) => {
    const sideSign = isLeft ? 1 : -1;
    const prefix = isLeft ? 'left' : 'right';

    const shoulderHub = new THREE.Mesh(new THREE.SphereGeometry(0.046, 18, 14), goldMat);
    shoulderHub.position.set(sideSign * 0.185, 0.345, 0);
    spineYaw.add(shoulderHub);

    const shPitch = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 0,
      axis: 'x',
      mode: 'rot',
      scale: 0.65,
    });
    shPitch.name = `${prefix}UpperArm_pitch`;
    shPitch.position.set(sideSign * 0.195, 0.345, 0);
    spineYaw.add(shPitch);

    const shRoll = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 1,
      axis: 'z',
      mode: 'rot',
      scale: 0.55,
    });
    shRoll.name = `${prefix}UpperArm_roll`;
    shRoll.rotation.z = sideSign * 0.15;
    shPitch.add(shRoll);

    const shYaw = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 2,
      axis: 'y',
      mode: 'rot',
      scale: 0.72,
    });
    shYaw.name = `${prefix}UpperArm_yaw`;
    shRoll.add(shYaw);

    const upperArmLen = 0.255;
    const upperArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.031, upperArmLen, 18),
      obsidianMat,
    );
    upperArmMesh.position.y = -upperArmLen * 0.5;
    shYaw.add(upperArmMesh);

    const elbowRing = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.056, 18), goldMat);
    elbowRing.rotation.z = Math.PI / 2;
    elbowRing.position.y = -upperArmLen;
    shYaw.add(elbowRing);

    const elbowPitch = tagJoint(new THREE.Group(), {
      dofIndex: baseDof + 3,
      axis: 'x',
      mode: 'rot',
      scale: 0.68,
    });
    elbowPitch.name = `${prefix}LowerArm_pitch`;
    elbowPitch.position.y = -upperArmLen;
    elbowPitch.rotation.x = -0.28;
    shYaw.add(elbowPitch);

    const foreArmLen = 0.235;
    const foreArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.024, foreArmLen, 18),
      slateMetalMat,
    );
    foreArmMesh.position.y = -foreArmLen * 0.5;
    elbowPitch.add(foreArmMesh);

    const wristCuff = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 10, 24), cyanEmissiveMat);
    wristCuff.rotation.x = Math.PI / 2;
    wristCuff.position.y = -foreArmLen;
    elbowPitch.add(wristCuff);

    const handPalm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.085, 0.052), obsidianMat);
    handPalm.position.set(0, -foreArmLen - 0.048, 0.006);
    elbowPitch.add(handPalm);

    const handGoldKnuckle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.014, 0.055), goldMat);
    handGoldKnuckle.position.set(0, -foreArmLen - 0.022, 0.006);
    elbowPitch.add(handGoldKnuckle);
  };

  addHumanoidArm(true, 15);
  addHumanoidArm(false, 19);

  enableShadowsRecursive(root);
  return root;
}

/**
 * Generic N-DOF Articulated Kintsugi Actuator Twin for arbitrary custom `.fmu` archives.
 */
function buildGenericMultiDofActuatorTwin(
  palette: KintsugiTwinPalette,
  dofCount: number,
  label?: string,
): THREE.Group {
  const root = new THREE.Group();
  root.name = `FmuFallbackActuator_${label ?? 'gemmai'}`;
  root.userData.hasExplicitDofRig = true;

  const { obsidianMat, slateMetalMat, goldMat, cyanEmissiveMat } = palette;

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.075, 32), obsidianMat);
  base.position.y = 0.0375;
  root.add(base);

  const goldCollar = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.011, 12, 40), goldMat);
  goldCollar.rotation.x = Math.PI / 2;
  goldCollar.position.y = 0.076;
  root.add(goldCollar);

  const chainCount = Math.max(1, Math.min(8, dofCount));
  const linkLen = chainCount <= 3 ? 0.26 : 0.16;
  const axesCycle: Array<'y' | 'x' | 'z'> = ['y', 'x', 'z'];

  let parent: THREE.Object3D = root;
  let nextY = 0.075;

  for (let i = 0; i < chainCount; i += 1) {
    const axis = axesCycle[i % axesCycle.length];
    const joint = tagJoint(new THREE.Group(), {
      dofIndex: i,
      axis,
      mode: 'rot',
      scale: 0.72,
    });
    joint.name = `joint_${i}_actuator`;
    joint.position.y = nextY;
    parent.add(joint);

    const r = Math.max(0.024, 0.056 - i * 0.004);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(r * 1.15, 18, 14), goldMat);
    joint.add(hub);

    const link = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.78, r * 0.9, linkLen, 20),
      i % 2 === 0 ? obsidianMat : slateMetalMat,
    );
    link.position.y = linkLen * 0.5;
    joint.add(link);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, 0.006, 10, 28), cyanEmissiveMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = linkLen * 0.85;
    joint.add(halo);

    parent = joint;
    nextY = linkLen;
  }

  enableShadowsRecursive(root);
  return root;
}

/**
 * Synthesizes an architecture-matched Kintsugi 3D Hardware Digital Twin whenever
 * a headless/GPU-trained `.fmu` archive mounts with a minimal scene-only `.glb`
 * (`1-DOF HGR20 Spine`, `7-DOF SteadyWin OpenArm`, `17-DOF Bimanual OpenArm + Spine`,
 * `23-DOF MuJoCo Humanoid NeuralODE`, or generic N-DOF chain).
 */
export function buildFmuHardwareDigitalTwinFallback(
  label?: string,
  hint?: FmuMountVisualHint,
): THREE.Group {
  const palette = createKintsugiTwinPalette();
  const key = `${label ?? ''} ${hint?.preset ?? ''} ${(hint?.jointNames ?? []).slice(0, 3).join(' ')}`.toLowerCase();
  const dof = hint?.dof ?? 0;

  if (dof === 23 || key.includes('23dof') || key.includes('humanoid') || key.includes('mujoco')) {
    return buildHumanoid23DofMujocoTwin(palette);
  }
  if (dof === 17 || key.includes('17dof') || key.includes('bimanual')) {
    return buildBimanual17DofOpenArmSpineTwin(palette);
  }
  if (
    (dof === 1 || dof === 0) &&
    (key.includes('hgr20') || key.includes('spine') || key.includes('1220'))
  ) {
    return buildHgr20Spine1DofTwin(palette);
  }
  if (dof === 7 || key.includes('7dof') || key.includes('openarm')) {
    return buildOpenArm7DofTwin(palette);
  }

  return buildGenericMultiDofActuatorTwin(palette, Math.max(1, dof || 3), label);
}
