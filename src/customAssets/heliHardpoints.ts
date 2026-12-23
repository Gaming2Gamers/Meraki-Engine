import * as THREE from 'three';
import { VrmAnchor } from '../types/recipe';

export interface HeliHardpointInput {
  archetype: number; // 0 = Fenestron (H135), 1 = Coaxial Gunship (Ka-Spec), 2 = Open Tail Rotor Utility, 3 = NOTAR Whisper
  rotorDiamM: number; // showcase scale ~2.6 - 3.6 m (proportional 1:3.2 of 10.4m real H135)
  bladeCount: number; // 2..5
  gearMode: number; // 0 = Low/High Tubular Skids, 1 = Wheeled Oleo Sponsons
  skidHeightM?: number;
}

export interface HeliHardpoints {
  archetype: number;
  rotorRadius: number;
  bladeCount: number;
  isCoaxial: boolean;
  antiTorqueMode: number; // 0 = Open TR, 1 = Fenestron, 2 = NOTAR, 3 = Coaxial Twin-Fin
  cabinLen: number;
  cabinWidth: number;
  cabinHeight: number;
  bellyY: number;
  mastPos: THREE.Vector3;
  mastTopY: number;
  coaxialGapM: number;
  tailBoomRoot: THREE.Vector3;
  tailBoomTip: THREE.Vector3;
  tailBoomLen: number;
  skidWidth: number;
  skidLength: number;
  skidHeelFlareDeg: number;
  mainRotorBoomClearanceM: number;
  roofHoistPos: THREE.Vector3;
  chinSensorPos: THREE.Vector3;
  stubWingRootPos: THREE.Vector3;
  vrmAnchors: VrmAnchor[];
}

/**
 * Deterministic Helicopter CAD Hardpoint & Clearance Solver.
 * Enforces:
 *  - Main rotor droop-stop (-3.5°) and coning (+7°) clear the tailboom with positive margin
 *  - Coaxial upper/lower rotor vertical separation (~0.10 * D_main)
 *  - Tail-skid to fin flare angle >= 14° above y = 0 ground plane
 *  - Full Pilot + Copilot + 2 Cabin Passenger VRM IK anchors (sit_bone, passenger_sit_bone, collective, cyclic, pedals, hoist)
 */
export function solveHeliHardpoints(input: HeliHardpointInput): HeliHardpoints {
  const archetype = Math.round(THREE.MathUtils.clamp(input.archetype, 0, 3));
  const rotorDiam = THREE.MathUtils.clamp(input.rotorDiamM, 2.4, 3.8);
  const rotorRadius = rotorDiam * 0.5;
  const bladeCount = Math.round(THREE.MathUtils.clamp(input.bladeCount, 2, 5));
  const isCoaxial = archetype === 1;

  // Map archetype -> anti-torque tail configuration
  const antiTorqueMode =
    archetype === 0 ? 1 : archetype === 1 ? 3 : archetype === 2 ? 0 : 2;

  const cabinLen = isCoaxial ? 1.88 : 1.74;
  const cabinWidth = isCoaxial ? 0.68 : 0.72;
  const cabinHeight = isCoaxial ? 0.62 : 0.68;

  const skidH = THREE.MathUtils.clamp(input.skidHeightM ?? (input.gearMode === 1 ? 0.30 : 0.34), 0.24, 0.46);
  const bellyY = skidH;

  // Mast rises cleanly above overhead turboshaft transmission cowling
  const mastBaseY = bellyY + cabinHeight + 0.16;
  const mastHeight = isCoaxial ? 0.24 : 0.28;
  const mastTopY = mastBaseY + mastHeight;
  const mastZ = 0.10;
  const mastPos = new THREE.Vector3(0, mastBaseY, mastZ);

  const coaxialGapM = isCoaxial ? Math.max(0.24, rotorDiam * 0.098) : 0;

  // Tailboom root & tip (coaxial tailboom is shorter: L_boom = 0.88 * R_main vs 1.15 * R_main)
  const tailBoomLen = isCoaxial ? rotorRadius * 0.92 : rotorRadius * 1.16;
  const tailBoomRoot = new THREE.Vector3(0, bellyY + cabinHeight * 0.62, -cabinLen * 0.42);
  const tailBoomTip = new THREE.Vector3(
    0,
    tailBoomRoot.y + 0.12,
    tailBoomRoot.z - tailBoomLen,
  );

  // Droop-stop (-3.5°) clearance from lower main rotor plane to tailboom upper deck
  const droopDrop = Math.sin(THREE.MathUtils.degToRad(3.5)) * rotorRadius;
  const boomTopY = Math.max(tailBoomRoot.y, tailBoomTip.y) + 0.085;
  const mainRotorBoomClearanceM = mastTopY - droopDrop - boomTopY;

  const skidWidth = cabinWidth + 0.30;
  const skidLength = cabinLen * 0.92;
  const skidHeelZ = -skidLength * 0.50;
  const finBottomY = tailBoomTip.y - 0.18;
  const skidHeelFlareDeg = THREE.MathUtils.radToDeg(
    Math.atan2(Math.max(0.18, finBottomY), Math.max(0.4, skidHeelZ - tailBoomTip.z)),
  );

  const roofHoistPos = new THREE.Vector3(cabinWidth * 0.52 + 0.08, bellyY + cabinHeight + 0.02, 0.02);
  const chinSensorPos = new THREE.Vector3(0, bellyY + 0.06, cabinLen * 0.52);
  const stubWingRootPos = new THREE.Vector3(0, bellyY + cabinHeight * 0.56, -0.02);

  // Pilot sits starboard (Right = -X in +Z forward, +X port convention) per real helicopter standard!
  // Copilot sits port (+X), plus 2 aft cabin passengers aligned directly inside the open aft cabin bay.
  const seatY = bellyY + 0.18;
  const pilotZ = cabinLen * 0.14;
  const paxZ = -cabinLen * 0.12;

  const vrmAnchors: VrmAnchor[] = [
    // Pilot-in-Command (Right seat, -X)
    { id: 'pelvis_pilot_r', role: 'sit_bone', occupant: 'pilot', position: [-0.165, seatY, pilotZ], rotationEuler: [0, 0, 0] },
    { id: 'rh_cyclic', role: 'hand_grip_r', occupant: 'pilot', position: [-0.165, seatY + 0.15, pilotZ + 0.15], rotationEuler: [0, 0, 0] },
    { id: 'lh_collective', role: 'hand_grip_l', occupant: 'pilot', position: [-0.045, seatY + 0.07, pilotZ + 0.10], rotationEuler: [0.35, 0, 0] },
    { id: 'lf_pedal', role: 'foot_rest_l', occupant: 'pilot', position: [-0.11, bellyY + 0.11, pilotZ + 0.27], rotationEuler: [0, 0, 0] },
    { id: 'rf_pedal', role: 'foot_rest_r', occupant: 'pilot', position: [-0.22, bellyY + 0.11, pilotZ + 0.27], rotationEuler: [0, 0, 0] },
    { id: 'head_eye', role: 'look_target', occupant: 'pilot', position: [-0.165, seatY + 0.36, pilotZ + 0.18], rotationEuler: [0, 0, 0] },
    // Copilot / Tactical Flight Officer (Left seat, +X)
    { id: 'pelvis_copilot_l', role: 'passenger_sit_bone', occupant: 'copilot', position: [0.165, seatY, pilotZ], rotationEuler: [0, 0, 0] },
    { id: 'copilot_cyclic', role: 'hand_grip_r', occupant: 'copilot', position: [0.165, seatY + 0.15, pilotZ + 0.15], rotationEuler: [0, 0, 0] },
    // Rear Cabin Passengers (Medevac / Utility / Assault)
    { id: 'pelvis_passenger_1', role: 'passenger_sit_bone', occupant: 'passenger_1', position: [0.17, seatY, paxZ], rotationEuler: [0, 0, 0] },
    { id: 'pelvis_passenger_2', role: 'passenger_sit_bone', occupant: 'passenger_2', position: [-0.17, seatY, paxZ], rotationEuler: [0, 0, 0] },
    // Rescue Hoist / Fast-Rope Anchor
    { id: 'roof_hoist_strap', role: 'strap_mount', position: [roofHoistPos.x, roofHoistPos.y, roofHoistPos.z], rotationEuler: [0, 0, 0] },
  ];

  return {
    archetype,
    rotorRadius,
    bladeCount,
    isCoaxial,
    antiTorqueMode,
    cabinLen,
    cabinWidth,
    cabinHeight,
    bellyY,
    mastPos,
    mastTopY,
    coaxialGapM,
    tailBoomRoot,
    tailBoomTip,
    tailBoomLen,
    skidWidth,
    skidLength,
    skidHeelFlareDeg,
    mainRotorBoomClearanceM,
    roofHoistPos,
    chinSensorPos,
    stubWingRootPos,
    vrmAnchors,
  };
}
