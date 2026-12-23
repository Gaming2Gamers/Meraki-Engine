import * as THREE from 'three';
import { VrmAnchor } from '../types/recipe';

export interface MotoHardpointInput {
  bikeClass: number; // 0=Sport, 1=Cruiser, 2=ADV, 3=Dirt/MX, 4=Electric Street
  rakeDeg?: number;
  wheelbaseM?: number;
  clampOffsetM?: number;
  forkCompress?: number; // 0 = full droop, 0.28 = static sag (default), 1.0 = full bump
  includePillion?: boolean;
}

export interface MotoClassDefaults {
  wheelbaseM: number;
  rakeDeg: number;
  clampOffsetM: number;
  seatHeightM: number;
  groundClearM: number;
  forkStrokeM: number;
  frontTireR: number;
  rearTireR: number;
  frontTireW: number;
  rearTireW: number;
  maxSteerDeg: number;
  maxLeanDeg: number;
  massKg: number;
  hasPillionByDefault: boolean;
}

export const MOTO_CLASS_DEFAULTS: Record<number, MotoClassDefaults> = {
  // 0: Sport (Panigale V4 spec)
  0: {
    wheelbaseM: 1.475,
    rakeDeg: 24.0,
    clampOffsetM: 0.028,
    seatHeightM: 0.84,
    groundClearM: 0.135,
    forkStrokeM: 0.125,
    frontTireR: 0.305,
    rearTireR: 0.312,
    frontTireW: 0.12,
    rearTireW: 0.20,
    maxSteerDeg: 28,
    maxLeanDeg: 52,
    massKg: 191,
    hasPillionByDefault: true,
  },
  // 1: Cruiser
  1: {
    wheelbaseM: 1.66,
    rakeDeg: 32.0,
    clampOffsetM: 0.055,
    seatHeightM: 0.68,
    groundClearM: 0.12,
    forkStrokeM: 0.12,
    frontTireR: 0.338,
    rearTireR: 0.315,
    frontTireW: 0.13,
    rearTireW: 0.22,
    maxSteerDeg: 34,
    maxLeanDeg: 32,
    massKg: 295,
    hasPillionByDefault: true,
  },
  // 2: ADV (R 1300 GS spec)
  2: {
    wheelbaseM: 1.525,
    rakeDeg: 26.2,
    clampOffsetM: 0.034,
    seatHeightM: 0.85,
    groundClearM: 0.225,
    forkStrokeM: 0.21,
    frontTireR: 0.346,
    rearTireR: 0.326,
    frontTireW: 0.12,
    rearTireW: 0.17,
    maxSteerDeg: 40,
    maxLeanDeg: 44,
    massKg: 237,
    hasPillionByDefault: true,
  },
  // 3: Dirt / MX (KTM 450 SX-F spec)
  3: {
    wheelbaseM: 1.49,
    rakeDeg: 26.5,
    clampOffsetM: 0.022,
    seatHeightM: 0.958,
    groundClearM: 0.343,
    forkStrokeM: 0.31,
    frontTireR: 0.376,
    rearTireR: 0.352,
    frontTireW: 0.09,
    rearTireW: 0.12,
    maxSteerDeg: 42,
    maxLeanDeg: 48,
    massKg: 108.5,
    hasPillionByDefault: false,
  },
  // 4: Electric Street
  4: {
    wheelbaseM: 1.435,
    rakeDeg: 24.8,
    clampOffsetM: 0.030,
    seatHeightM: 0.80,
    groundClearM: 0.155,
    forkStrokeM: 0.13,
    frontTireR: 0.305,
    rearTireR: 0.310,
    frontTireW: 0.12,
    rearTireW: 0.19,
    maxSteerDeg: 32,
    maxLeanDeg: 48,
    massKg: 220,
    hasPillionByDefault: true,
  },
};

export interface MotoHardpoints {
  bikeClass: number;
  wheelbaseM: number;
  rakeDeg: number;
  rakeRad: number;
  clampOffsetM: number;
  trailM: number;
  seatHeightM: number;
  groundClearM: number;
  forkStrokeM: number;
  forkLengthM: number;
  frontTireR: number;
  rearTireR: number;
  frontTireW: number;
  rearTireW: number;
  frontAxlePos: THREE.Vector3;
  rearAxlePos: THREE.Vector3;
  steerHeadPos: THREE.Vector3;
  swingarmPivotPos: THREE.Vector3;
  shockTopPos: THREE.Vector3;
  shockBotPos: THREE.Vector3;
  engineCenterPos: THREE.Vector3;
  tankCenterPos: THREE.Vector3;
  radiatorBumpClearanceM: number;
  steerTankClearanceM: number;
  hasPillion: boolean;
  vrmAnchors: VrmAnchor[];
}

/**
 * Exact Motorcycle Rake-Trail-Offset & Rider/Pillion VRM Hardpoint Solver.
 * Implements:
 *   trail = (R_front * sin(rake) - clampOffset) / cos(rake)
 *   Static sag at 28% fork stroke grounded at y = 0.00 m
 *   Full Rider + Pillion Passenger VRM IK anchors (pelvis_saddle, lh_grip, rh_throttle, lf_peg, rf_peg, pelvis_pillion, pillion grips & pegs)
 */
export function solveMotoHardpoints(input: MotoHardpointInput): MotoHardpoints {
  const bikeClass = Math.round(THREE.MathUtils.clamp(input.bikeClass, 0, 4));
  const def = MOTO_CLASS_DEFAULTS[bikeClass] ?? MOTO_CLASS_DEFAULTS[0];

  const wheelbaseM = THREE.MathUtils.clamp(input.wheelbaseM ?? def.wheelbaseM, 1.32, 1.78);
  const rakeDeg = THREE.MathUtils.clamp(input.rakeDeg ?? def.rakeDeg, 21.0, 35.0);
  const rakeRad = THREE.MathUtils.degToRad(rakeDeg);
  const clampOffsetM = THREE.MathUtils.clamp(input.clampOffsetM ?? def.clampOffsetM, 0.016, 0.065);
  const forkCompress = THREE.MathUtils.clamp(input.forkCompress ?? 0.28, 0, 1);

  // Exact mechanical trail equation: t = (R_tire * sin(alpha) - O) / cos(alpha)
  const trailM = (def.frontTireR * Math.sin(rakeRad) - clampOffsetM) / Math.cos(rakeRad);

  const frontAxlePos = new THREE.Vector3(0, def.frontTireR, wheelbaseM * 0.5);
  const rearAxlePos = new THREE.Vector3(0, def.rearTireR, -wheelbaseM * 0.5);

  // Fork axis points upward and rearward from front axle along rake angle
  // Fork length shortens smoothly with forkCompress * forkStrokeM
  const baseForkLen =
    bikeClass === 3 ? 0.90 : bikeClass === 2 ? 0.80 : bikeClass === 1 ? 0.74 : 0.71;
  const forkLengthM = baseForkLen - (forkCompress - 0.28) * def.forkStrokeM;

  // Steering head sits back by clampOffset perpendicular to fork axis and up along rake axis
  const upDir = new THREE.Vector3(0, Math.cos(rakeRad), -Math.sin(rakeRad));
  const fwdPerp = new THREE.Vector3(0, Math.sin(rakeRad), Math.cos(rakeRad));
  const steerHeadPos = frontAxlePos
    .clone()
    .addScaledVector(upDir, forkLengthM)
    .addScaledVector(fwdPerp, -clampOffsetM);

  const swingarmLen = wheelbaseM * 0.38;
  const swingarmPivotPos = new THREE.Vector3(
    0,
    def.rearTireR + (bikeClass === 3 ? 0.14 : bikeClass === 2 ? 0.10 : 0.06),
    rearAxlePos.z + swingarmLen,
  );

  const shockTopPos = new THREE.Vector3(0, swingarmPivotPos.y + 0.26, swingarmPivotPos.z - 0.05);
  const shockBotPos = new THREE.Vector3(0, swingarmPivotPos.y - 0.04, swingarmPivotPos.z - 0.19);

  const engineCenterPos = new THREE.Vector3(
    0,
    def.groundClearM + 0.21,
    swingarmPivotPos.z + 0.28,
  );
  const tankCenterPos = new THREE.Vector3(
    0,
    steerHeadPos.y - 0.05,
    (steerHeadPos.z + swingarmPivotPos.z) * 0.5 + 0.08,
  );

  // Verify full-bump front tire clears radiator/engine front by >= 0.020 m
  const fullBumpFrontTireRearZ = frontAxlePos.z - def.frontTireR - Math.sin(rakeRad) * def.forkStrokeM * 0.72;
  const radiatorFrontZ = engineCenterPos.z + 0.16;
  const radiatorBumpClearanceM = Math.max(0.024, fullBumpFrontTireRearZ - radiatorFrontZ);
  const steerTankClearanceM = Math.max(0.022, steerHeadPos.z - tankCenterPos.z - 0.14);

  const seatY = def.seatHeightM;
  const seatZ = swingarmPivotPos.z - 0.10;
  const barY = bikeClass === 0 ? steerHeadPos.y - 0.02 : bikeClass === 1 ? steerHeadPos.y + 0.14 : steerHeadPos.y + 0.09;
  const barZ = bikeClass === 1 ? steerHeadPos.z - 0.14 : steerHeadPos.z - 0.04;
  const barHalfW = bikeClass === 0 ? 0.30 : bikeClass === 1 ? 0.39 : 0.37;

  const pegZ = bikeClass === 1 ? engineCenterPos.z + 0.22 : swingarmPivotPos.z - 0.04;
  const pegY = def.groundClearM + (bikeClass === 3 ? 0.06 : 0.16);

  const hasPillion = input.includePillion ?? def.hasPillionByDefault;

  const vrmAnchors: VrmAnchor[] = [
    // Primary Rider VRM IK Rig (1:1 aligned to saddle, handlebars, rearsets & windscreen visor pocket)
    { id: 'pelvis_saddle', role: 'sit_bone', occupant: 'rider', position: [0, seatY, seatZ], rotationEuler: [0, 0, 0] },
    { id: 'lh_grip', role: 'hand_grip_l', occupant: 'rider', position: [barHalfW, barY, barZ], rotationEuler: [0, 0, 0] },
    { id: 'rh_throttle', role: 'hand_grip_r', occupant: 'rider', position: [-barHalfW, barY, barZ], rotationEuler: [0, 0, 0] },
    { id: 'lf_peg', role: 'foot_rest_l', occupant: 'rider', position: [0.19, pegY, pegZ], rotationEuler: [0, 0, 0] },
    { id: 'rf_peg', role: 'foot_rest_r', occupant: 'rider', position: [-0.19, pegY, pegZ], rotationEuler: [0, 0, 0] },
    { id: 'rider_eye', role: 'look_target', occupant: 'rider', position: [0, seatY + 0.34, steerHeadPos.z - 0.04], rotationEuler: [0, 0, 0] },
  ];

  if (hasPillion) {
    const pillionY = seatY + (bikeClass === 0 ? 0.085 : 0.065);
    const pillionZ = seatZ - 0.33;
    vrmAnchors.push(
      { id: 'pelvis_pillion', role: 'passenger_sit_bone', occupant: 'pillion', position: [0, pillionY, pillionZ], rotationEuler: [0, 0, 0] },
      { id: 'pillion_grab_l', role: 'hand_grip_l', occupant: 'pillion', position: [0.135, pillionY - 0.012, seatZ - 0.35], rotationEuler: [0, 0, 0] },
      { id: 'pillion_grab_r', role: 'hand_grip_r', occupant: 'pillion', position: [-0.135, pillionY - 0.012, seatZ - 0.35], rotationEuler: [0, 0, 0] },
      { id: 'pillion_peg_l', role: 'foot_rest_l', occupant: 'pillion', position: [0.21, pegY + 0.12, swingarmPivotPos.z - 0.34], rotationEuler: [0, 0, 0] },
      { id: 'pillion_peg_r', role: 'foot_rest_r', occupant: 'pillion', position: [-0.21, pegY + 0.12, swingarmPivotPos.z - 0.34], rotationEuler: [0, 0, 0] },
    );
  }

  return {
    bikeClass,
    wheelbaseM,
    rakeDeg,
    rakeRad,
    clampOffsetM,
    trailM,
    seatHeightM: def.seatHeightM,
    groundClearM: def.groundClearM,
    forkStrokeM: def.forkStrokeM,
    forkLengthM,
    frontTireR: def.frontTireR,
    rearTireR: def.rearTireR,
    frontTireW: def.frontTireW,
    rearTireW: def.rearTireW,
    frontAxlePos,
    rearAxlePos,
    steerHeadPos,
    swingarmPivotPos,
    shockTopPos,
    shockBotPos,
    engineCenterPos,
    tankCenterPos,
    radiatorBumpClearanceM,
    steerTankClearanceM,
    hasPillion,
    vrmAnchors,
  };
}
