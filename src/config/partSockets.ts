import * as THREE from 'three';
import {
  getAssetRelationships,
  ObjectRelationKind,
} from './objectRelationships';
import { hash01 } from '../utils/hash';
import type {
  PartSocket,
  PartSocketInterfaceSpec,
  PartSocketRole,
  ProceduralRecipe,
} from '../types/recipe';

export type { PartSocket, PartSocketInterfaceSpec, PartSocketRole };

export interface PartSocketCompatibilityResult {
  compatible: boolean;
  socketIdMatch: boolean;
  roleMatch: boolean;
  dimensionsMatch: boolean;
  reasons: string[];
}

export interface PartSocketSnapResult {
  compatible: boolean;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  axisAlignmentDot: number;
  distanceErrorM: number;
  compatibility: PartSocketCompatibilityResult;
}

const COMPLEMENTARY_ROLES: Record<PartSocketRole, PartSocketRole[]> = {
  plug: ['receptacle'],
  receptacle: ['plug'],
  flange: ['flange', 'plug', 'receptacle'],
  hinge: ['hinge'],
  pivot: ['pivot', 'receptacle', 'plug'],
};

const r4 = (v: number): number => Number((Number.isFinite(v) ? v : 0).toFixed(4));

function normalizeAxis(axis?: [number, number, number]): THREE.Vector3 {
  const v = axis
    ? new THREE.Vector3(axis[0], axis[1], axis[2])
    : new THREE.Vector3(0, 0, 1);
  if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z) || v.lengthSq() < 1e-8) {
    return new THREE.Vector3(0, 0, 1);
  }
  return v.normalize();
}

/**
 * Shifts part-to-part socket coordinates by the exact 3D grounding offset applied to `assetRoot`.
 */
export function offsetPartSockets(
  sockets: PartSocket[],
  offset: { dx: number; dy: number; dz: number },
): PartSocket[] {
  return sockets.map((s) => ({
    ...s,
    position: [
      r4(s.position[0] + offset.dx),
      r4(s.position[1] + offset.dy),
      r4(s.position[2] + offset.dz),
    ],
    axis: [s.axis[0], s.axis[1], s.axis[2]],
    rotationEuler: [s.rotationEuler[0], s.rotationEuler[1], s.rotationEuler[2]],
    ...(s.interfaceSpec ? { interfaceSpec: { ...s.interfaceSpec } } : {}),
  }));
}

/**
 * Checks whether two physical part sockets can mate cleanly (ID, complementary role, and mechanical tolerances).
 */
export function checkPartSocketCompatibility(
  parent: PartSocket,
  child: PartSocket,
): PartSocketCompatibilityResult {
  const reasons: string[] = [];
  const socketIdMatch = parent.socketId === child.socketId;
  if (!socketIdMatch) {
    reasons.push(`Socket ID mismatch (${parent.socketId} vs ${child.socketId})`);
  }

  const allowed = COMPLEMENTARY_ROLES[parent.role] ?? [];
  const roleMatch = allowed.includes(child.role);
  if (!roleMatch) {
    reasons.push(`Incompatible roles (${parent.role} cannot mate with ${child.role})`);
  }

  let dimensionsMatch = true;
  const a = parent.interfaceSpec;
  const b = child.interfaceSpec;
  if (a && b) {
    if (a.boltCount !== undefined && b.boltCount !== undefined && a.boltCount !== b.boltCount) {
      dimensionsMatch = false;
      reasons.push(`Bolt count mismatch (${a.boltCount}-lug vs ${b.boltCount}-lug)`);
    }
    if (a.boltCircleM !== undefined && b.boltCircleM !== undefined) {
      const tol = Math.max(a.clearanceM ?? 0.004, b.clearanceM ?? 0.004);
      const diff = Math.abs(a.boltCircleM - b.boltCircleM);
      if (diff > tol) {
        dimensionsMatch = false;
        reasons.push(
          `Bolt circle mismatch (${(a.boltCircleM * 1000).toFixed(1)}mm vs ${(b.boltCircleM * 1000).toFixed(1)}mm)`,
        );
      }
    }
    if (a.shaftDiameterM !== undefined && b.boreDiameterM !== undefined) {
      const tol = Math.max(a.clearanceM ?? 0.002, b.clearanceM ?? 0.002);
      if (a.shaftDiameterM > b.boreDiameterM + tol) {
        dimensionsMatch = false;
        reasons.push(
          `Shaft (${(a.shaftDiameterM * 1000).toFixed(1)}mm) too large for bore (${(b.boreDiameterM * 1000).toFixed(1)}mm)`,
        );
      }
    }
    if (b.shaftDiameterM !== undefined && a.boreDiameterM !== undefined) {
      const tol = Math.max(a.clearanceM ?? 0.002, b.clearanceM ?? 0.002);
      if (b.shaftDiameterM > a.boreDiameterM + tol) {
        dimensionsMatch = false;
        reasons.push(
          `Shaft (${(b.shaftDiameterM * 1000).toFixed(1)}mm) too large for bore (${(a.boreDiameterM * 1000).toFixed(1)}mm)`,
        );
      }
    }
  }

  return {
    compatible: socketIdMatch && roleMatch && dimensionsMatch,
    socketIdMatch,
    roleMatch,
    dimensionsMatch,
    reasons,
  };
}

/**
 * Computes the exact rigid transform placing a child asset root so `childSocket` mates
 * face-to-face (`childAxis = -parentAxis`, 0.000mm gap) against `parentSocket`.
 */
export function computePartSocketSnapTransform(
  parentSocket: PartSocket,
  childSocket: PartSocket,
  parentWorldPos: [number, number, number] = [0, 0, 0],
  parentWorldQuat: [number, number, number, number] = [0, 0, 0, 1],
): PartSocketSnapResult {
  const compatibility = checkPartSocketCompatibility(parentSocket, childSocket);

  const pPos = new THREE.Vector3(...parentWorldPos);
  const pQuat = new THREE.Quaternion(...parentWorldQuat).normalize();

  const pLocalPos = new THREE.Vector3(...parentSocket.position);
  const pLocalAxis = normalizeAxis(parentSocket.axis);
  const pWorldSocketPos = pLocalPos.clone().applyQuaternion(pQuat).add(pPos);
  const pWorldAxis = pLocalAxis.clone().applyQuaternion(pQuat).normalize();

  const cLocalPos = new THREE.Vector3(...childSocket.position);
  const cLocalAxis = normalizeAxis(childSocket.axis);
  const targetChildWorldAxis = pWorldAxis.clone().negate();

  // Exact minimal rotation mapping child outward axis onto -parent outward axis
  const childQuat = new THREE.Quaternion().setFromUnitVectors(cLocalAxis, targetChildWorldAxis);

  // Stabilize coaxial roll so non-vertical snapped parts (e.g. fishing rods in angled stern holders)
  // stay world-upright (+Y toward sky) instead of pitching upside-down over the pole
  const worldUp = new THREE.Vector3(0, 1, 0).applyQuaternion(pQuat);
  const desiredUpPerp = worldUp
    .clone()
    .addScaledVector(targetChildWorldAxis, -worldUp.dot(targetChildWorldAxis));
  const currentUp = new THREE.Vector3(0, 1, 0).applyQuaternion(childQuat);
  const currentUpPerp = currentUp
    .clone()
    .addScaledVector(targetChildWorldAxis, -currentUp.dot(targetChildWorldAxis));
  if (desiredUpPerp.lengthSq() > 1e-4 && currentUpPerp.lengthSq() > 1e-4) {
    desiredUpPerp.normalize();
    currentUpPerp.normalize();
    const cosTwist = Math.max(-1, Math.min(1, currentUpPerp.dot(desiredUpPerp)));
    const sinTwist = new THREE.Vector3()
      .crossVectors(currentUpPerp, desiredUpPerp)
      .dot(targetChildWorldAxis);
    const twistRad = Math.atan2(sinTwist, cosTwist);
    const twistQuat = new THREE.Quaternion().setFromAxisAngle(targetChildWorldAxis, twistRad);
    childQuat.premultiply(twistQuat).normalize();
  }

  const rotatedChildOffset = cLocalPos.clone().applyQuaternion(childQuat);
  const childRootPos = pWorldSocketPos.clone().sub(rotatedChildOffset);

  const actualChildWorldAxis = cLocalAxis.clone().applyQuaternion(childQuat).normalize();
  const actualChildWorldSocketPos = cLocalPos.clone().applyQuaternion(childQuat).add(childRootPos);
  const axisAlignmentDot = actualChildWorldAxis.dot(targetChildWorldAxis);
  const distanceErrorM = actualChildWorldSocketPos.distanceTo(pWorldSocketPos);

  return {
    compatible: compatibility.compatible,
    position: [r4(childRootPos.x), r4(childRootPos.y), r4(childRootPos.z)],
    quaternion: [r4(childQuat.x), r4(childQuat.y), r4(childQuat.z), r4(childQuat.w)],
    axisAlignmentDot: Number(axisAlignmentDot.toFixed(6)),
    distanceErrorM: Number(distanceErrorM.toFixed(6)),
    compatibility,
  };
}

function defaultEulerForAxis(axis: [number, number, number]): [number, number, number] {
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    normalizeAxis(axis),
  );
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  return [r4(e.x), r4(e.y), r4(e.z)];
}

/**
 * Provides deterministic catalog fallback sockets for core multi-part ecosystems when a
 * recipe or builder hasn't emitted dynamic live-computed `partSockets`.
 */
export function getDefaultPartSocketsForAsset(recipe: ProceduralRecipe): PartSocket[] {
  const id = recipe.customAssetId ?? '';
  const gp = recipe.geometryParams ?? {};

  if (id === 'hub_upright') {
    const hubDia = Math.min(0.24, Math.max(0.11, gp.hubDiameter ?? 0.175));
    const pcd = Math.min(hubDia - 0.02, Math.min(0.18, Math.max(0.085, gp.boltCircle ?? 0.139)));
    const lugCount = Math.max(4, Math.min(8, Math.round(gp.lugCount ?? 6)));
    const bearingBore = Math.min(0.078, Math.max(0.032, gp.bearingBore ?? 0.052));
    const spindleOffset = Math.min(0.15, Math.max(0.045, gp.spindleOffset ?? 0.09));
    const uprightHalfH = Math.max(0.155, hubDia * 0.5 * 1.65);
    const pivotY = uprightHalfH + 0.04;
    const flangeFaceZ = spindleOffset * 0.62 + 0.016;
    return [
      {
        id: 'hub_wheel_flange',
        socketId: 'wheel_hub_lug_pattern',
        role: 'flange',
        label: 'Wheel Mounting Flange',
        protocol: `${lugCount}-Lug Bolt Circle`,
        position: [0, pivotY, flangeFaceZ],
        axis: [0, 0, 1],
        rotationEuler: [0, 0, 0],
        connectsToId: 'tire_wheel',
        interfaceSpec: {
          boltCount: lugCount,
          boltCircleM: r4(pcd),
          boreDiameterM: r4(bearingBore),
          outerDiameterM: r4(hubDia),
          clearanceM: 0.004,
        },
      },
      {
        id: 'knuckle_upper_ball_joint',
        socketId: 'knuckle_ball_joints',
        role: 'pivot',
        label: 'Upper Ball-Joint Boss',
        protocol: 'Upper Control Arm Taper Stud',
        position: [0, pivotY + uprightHalfH * 0.72, 0],
        axis: [0, 1, 0],
        rotationEuler: defaultEulerForAxis([0, 1, 0]),
        connectsToId: 'suspension_corner',
        interfaceSpec: { shaftDiameterM: 0.022, clearanceM: 0.002 },
      },
      {
        id: 'knuckle_lower_ball_joint',
        socketId: 'knuckle_ball_joints',
        role: 'pivot',
        label: 'Lower Ball-Joint Boss',
        protocol: 'Lower Control Arm Taper Stud',
        position: [0, pivotY - uprightHalfH * 0.72, 0],
        axis: [0, -1, 0],
        rotationEuler: defaultEulerForAxis([0, -1, 0]),
        connectsToId: 'suspension_corner',
        interfaceSpec: { shaftDiameterM: 0.024, clearanceM: 0.002 },
      },
    ];
  }

  if (id === 'tire_wheel') {
    const outerRadius = Math.min(0.65, Math.max(0.24, gp.outerRadius ?? 0.41));
    const tireWidth = Math.min(0.5, Math.max(0.14, gp.tireWidth ?? 0.29));
    const rimRatio = Math.min(0.78, Math.max(0.42, gp.rimRatio ?? 0.56));
    const spokeCount = Math.max(4, Math.min(14, Math.round(gp.spokeCount ?? 6)));
    const rimRadius = outerRadius * rimRatio;
    const rimHalfW = tireWidth * 0.5 * 0.88;
    const hubR = rimRadius * 0.34;
    const lugCount = spokeCount % 2 === 0 ? 6 : 5;
    const pcd = Number(Math.min(hubR * 1.85, Math.max(0.1, gp.boltCircle ?? 0.139)).toFixed(4));
    const mountPadZ = rimHalfW * 0.12;
    return [
      {
        id: 'wheel_hub_pad',
        socketId: 'wheel_hub_lug_pattern',
        role: 'flange',
        label: 'Wheel Hub Mounting Pad',
        protocol: `${lugCount}-Lug Bolt Circle`,
        position: [0, outerRadius, mountPadZ],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'hub_upright',
        interfaceSpec: {
          boltCount: lugCount,
          boltCircleM: pcd,
          boreDiameterM: r4(hubR * 0.84),
          outerDiameterM: r4(hubR * 2),
          clearanceM: 0.004,
        },
      },
    ];
  }

  if (id === 'elec_service_panel_200a_v1') {
    return [
      {
        id: 'panel_bus_slot_1',
        socketId: 'service_panel_bus_stab',
        role: 'receptacle',
        label: 'L1/L2 Copper Bus Stab',
        protocol: '120/240V AC Split-Phase Stab-On Bus',
        position: [-0.04, 0.58, 0.08],
        axis: [0, 0, 1],
        rotationEuler: [0, 0, 0],
        connectsToId: 'elec_circuit_breaker_v1',
        interfaceSpec: { widthM: 0.025, thicknessM: 0.003, clearanceM: 0.002 },
      },
      {
        id: 'panel_nema_branch_out',
        socketId: 'ac_120v_nema_5_15',
        role: 'receptacle',
        label: '120V Branch Conduit Port',
        protocol: '120V 15A Branch Circuit',
        position: [0.16, 0.12, 0],
        axis: [1, 0, 0],
        rotationEuler: defaultEulerForAxis([1, 0, 0]),
        interfaceSpec: { boreDiameterM: 0.022, clearanceM: 0.002 },
      },
      {
        id: 'panel_house_wall_plug',
        socketId: 'electrical_service_wall',
        role: 'plug',
        label: '200A Flush Stud-Bay Enclosure Mount',
        protocol: 'NEC 200A Load Center & Romex Bay',
        position: [0, 0.36, -0.06],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'const_house_kit_v1',
        interfaceSpec: { clearanceM: 0.02 },
      },
    ];
  }

  if (id === 'elec_circuit_breaker_v1') {
    return [
      {
        id: 'breaker_bus_clip',
        socketId: 'service_panel_bus_stab',
        role: 'plug',
        label: 'Breaker Stab-On Jaw',
        protocol: '120/240V AC Split-Phase Stab-On Bus',
        position: [0, 0.02, -0.04],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'elec_service_panel_200a_v1',
        interfaceSpec: { widthM: 0.025, thicknessM: 0.003, clearanceM: 0.002 },
      },
    ];
  }

  if (id === 'boat_fishing_skiff_v1') {
    const lengthM = Math.min(4.8, Math.max(2.6, gp.lengthM ?? 3.6));
    const beamM = Math.min(1.8, Math.max(1.1, gp.beamM ?? 1.42));
    return [
      {
        id: 'skiff_oarlock_port',
        socketId: 'oarlock_pin_mount',
        role: 'receptacle',
        label: 'Port Oarlock Socket',
        protocol: '12mm Brass Pin U-Oarlock',
        position: [beamM * 0.46, 0.56, lengthM * 0.02],
        axis: [0, 1, 0],
        rotationEuler: defaultEulerForAxis([0, 1, 0]),
        connectsToId: 'boat_oar_paddle_v1',
        interfaceSpec: { boreDiameterM: 0.014, clearanceM: 0.002 },
      },
      {
        id: 'skiff_oarlock_stbd',
        socketId: 'oarlock_pin_mount',
        role: 'receptacle',
        label: 'Starboard Oarlock Socket',
        protocol: '12mm Brass Pin U-Oarlock',
        position: [-beamM * 0.46, 0.56, lengthM * 0.02],
        axis: [0, 1, 0],
        rotationEuler: defaultEulerForAxis([0, 1, 0]),
        connectsToId: 'boat_oar_paddle_v1',
        interfaceSpec: { boreDiameterM: 0.014, clearanceM: 0.002 },
      },
      {
        id: 'skiff_rod_holder_stbd',
        socketId: 'boat_rod_holder',
        role: 'receptacle',
        label: 'Starboard Gunwale Rod Holder',
        protocol: 'Twin Gunwale Rod Holder Tube',
        position: [r4(beamM * 0.42), 0.58, r4(-lengthM * 0.32)],
        axis: [0.3806, 0.8413, -0.3806],
        rotationEuler: defaultEulerForAxis([0.3806, 0.8413, -0.3806]),
        connectsToId: 'fish_rod_pole_v1',
        interfaceSpec: { boreDiameterM: 0.046, clearanceM: 0.004 },
      },
      {
        id: 'skiff_safety_rail_mount',
        socketId: 'boat_safety_locker',
        role: 'receptacle',
        label: 'Stern Transom Safety Mount',
        protocol: 'USCG Quick-Release Cockpit Rail Safety Mount',
        position: [r4(-beamM * 0.24), 0.56, r4(-lengthM * 0.49)],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'safety_life_vest_v1',
        interfaceSpec: { clearanceM: 0.004 },
      },
    ];
  }

  if (id === 'boat_sailboat_v1') {
    const lengthM = Math.min(9.5, Math.max(4.4, gp.lengthM ?? 5.8));
    return [
      {
        id: 'sailboat_rod_holder',
        socketId: 'boat_rod_holder',
        role: 'receptacle',
        label: 'Starboard Cockpit Rod Holder',
        protocol: 'Stainless 30° Gunwale Rod Holder Tube',
        position: [0.74, 1.68, r4(-lengthM * 0.42)],
        axis: [0.5204, 0.7406, -0.4253],
        rotationEuler: defaultEulerForAxis([0.5204, 0.7406, -0.4253]),
        connectsToId: 'fish_rod_pole_v1',
        interfaceSpec: { boreDiameterM: 0.044, clearanceM: 0.004 },
      },
      {
        id: 'sailboat_safety_rail_mount',
        socketId: 'boat_safety_locker',
        role: 'receptacle',
        label: 'Stern Pushpit Rail Quick-Release Safety Mount',
        protocol: 'USCG Quick-Release Cockpit Rail Safety Mount',
        position: [-0.56, 1.72, r4(-lengthM * 0.455)],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'safety_life_vest_v1',
        interfaceSpec: { clearanceM: 0.004 },
      },
    ];
  }

  if (id === 'boat_gaming2gamers_yacht_v1') {
    const lengthM = Math.min(18.0, Math.max(11.0, gp.lengthM ?? 14.2));
    const beamM = Math.min(5.4, Math.max(3.2, gp.beamM ?? lengthM * 0.302));
    return [
      {
        id: 'yacht_rod_holder_stbd',
        socketId: 'boat_rod_holder',
        role: 'receptacle',
        label: 'Starboard Gunwale Trolling Rod Holder',
        protocol: 'Stainless 30° Gunwale Rod Holder Tube',
        position: [r4(beamM * 0.44), 1.54, r4(-lengthM * 0.33)],
        axis: [0.3183, 0.8555, -0.4083],
        rotationEuler: defaultEulerForAxis([0.3183, 0.8555, -0.4083]),
        connectsToId: 'fish_rod_pole_v1',
        interfaceSpec: { boreDiameterM: 0.046, clearanceM: 0.004 },
      },
      {
        id: 'yacht_safety_rail_mount',
        socketId: 'boat_safety_locker',
        role: 'receptacle',
        label: 'Stern Transom Rail Quick-Release Safety Mount',
        protocol: 'USCG Quick-Release Cockpit Rail Safety Mount',
        position: [0, 2.02, r4(-lengthM * 0.39)],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'safety_life_vest_v1',
        interfaceSpec: { clearanceM: 0.004 },
      },
    ];
  }

  if (id === 'train_locomotive_express_v1') {
    return [
      {
        id: 'train_loco_coupler_rear',
        socketId: 'aar_knuckle_coupler',
        role: 'receptacle',
        label: 'Rear AAR Type-E Knuckle Coupler',
        protocol: 'AAR Type-E Automatic Rail Coupler (1.435 m Gauge)',
        position: [0, 1.116, -11.5],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'train_passenger_coach_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
      {
        id: 'train_loco_coupler_front',
        socketId: 'aar_knuckle_coupler',
        role: 'plug',
        label: 'Front Pilot Knuckle Coupler',
        protocol: 'AAR Type-E Automatic Rail Coupler (1.435 m Gauge)',
        position: [0, 1.116, 11.5],
        axis: [0, 0, 1],
        rotationEuler: defaultEulerForAxis([0, 0, 1]),
        connectsToId: 'train_passenger_coach_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
    ];
  }

  if (id === 'train_passenger_coach_v1') {
    const coachLen = Math.max(9.0, Math.min(15.0, gp.coachLengthM ?? 11.4));
    const hz = r4(coachLen * 0.5 + 0.35);
    return [
      {
        id: 'coach_coupler_front',
        socketId: 'aar_knuckle_coupler',
        role: 'plug',
        label: 'Front AAR Type-E Knuckle Coupler',
        protocol: 'AAR Type-E Automatic Rail Coupler (1.435 m Gauge)',
        position: [0, 1.116, hz],
        axis: [0, 0, 1],
        rotationEuler: defaultEulerForAxis([0, 0, 1]),
        connectsToId: 'train_locomotive_express_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
      {
        id: 'coach_coupler_rear',
        socketId: 'aar_knuckle_coupler',
        role: 'receptacle',
        label: 'Rear AAR Type-E Knuckle Coupler',
        protocol: 'AAR Type-E Automatic Rail Coupler (1.435 m Gauge)',
        position: [0, 1.116, -hz],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'train_locomotive_express_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
    ];
  }

  if (id === 'tank_tiger_british_v1') {
    return [
      {
        id: 'tiger_turret_ring_socket',
        socketId: 'tank_turret_ring_2m',
        role: 'receptacle',
        label: '1.85 m Ball-Race Turret Ring',
        protocol: 'British Heavy Cruiser Turret Ring Mount (2.0 m OD)',
        position: [0, 1.78, 0.14],
        axis: [0, 1, 0],
        rotationEuler: defaultEulerForAxis([0, 1, 0]),
        connectsToId: 'tank_qf17pdr_turret_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
      {
        id: 'tiger_engine_bay_socket',
        socketId: 'rr_meteor_engine_mount',
        role: 'receptacle',
        label: 'Rear Rolls-Royce Meteor V12 Bay',
        protocol: 'Rolls-Royce Meteor Mk. IVB 4-Point Engine Cradle',
        position: [0, 0.6, -2.16],
        axis: [0, 1, 0],
        rotationEuler: defaultEulerForAxis([0, 1, 0]),
        connectsToId: 'tank_rr_meteor_v12_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
      {
        id: 'tiger_suspension_left_socket',
        socketId: 'christie_track_rail',
        role: 'receptacle',
        label: 'Left Christie 5-Wheel Suspension Rail',
        protocol: 'British Christie 5-Wheel Track Pod Mount',
        position: [1.42, 0.56, 0],
        axis: [1, 0, 0],
        rotationEuler: defaultEulerForAxis([1, 0, 0]),
        connectsToId: 'tank_christie_running_gear_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
      {
        id: 'tiger_ammo_bay_socket',
        socketId: 'qf17pdr_sponson_bin',
        role: 'receptacle',
        label: 'Left Sponson 17-pdr Ammo & Wireless Rack',
        protocol: 'QF 17-Pounder Honeycomb Stowage & Radio Mount',
        position: [1.28, 1.22, -0.08],
        axis: [0, 1, 0],
        rotationEuler: defaultEulerForAxis([0, 1, 0]),
        connectsToId: 'tank_17pdr_ammo_rack_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
    ];
  }

  if (id === 'tank_qf17pdr_turret_v1') {
    return [
      {
        id: 'turret_ring_plug',
        socketId: 'tank_turret_ring_2m',
        role: 'plug',
        label: 'Turret Ring Ball-Race Plug',
        protocol: 'British Heavy Cruiser Turret Ring Mount (2.0 m OD)',
        position: [0, 0.02, 0],
        axis: [0, -1, 0],
        rotationEuler: defaultEulerForAxis([0, -1, 0]),
        connectsToId: 'tank_tiger_british_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
    ];
  }

  if (id === 'tank_rr_meteor_v12_v1') {
    return [
      {
        id: 'meteor_cradle_plug',
        socketId: 'rr_meteor_engine_mount',
        role: 'plug',
        label: 'Meteor V12 4-Point Engine Cradle',
        protocol: 'Rolls-Royce Meteor Mk. IVB 4-Point Engine Cradle',
        position: [0, 0.05, 0],
        axis: [0, -1, 0],
        rotationEuler: defaultEulerForAxis([0, -1, 0]),
        connectsToId: 'tank_tiger_british_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
    ];
  }

  if (id === 'tank_christie_running_gear_v1') {
    return [
      {
        id: 'christie_rail_plug',
        socketId: 'christie_track_rail',
        role: 'plug',
        label: 'Christie Suspension Rail Mount',
        protocol: 'British Christie 5-Wheel Track Pod Mount',
        position: [-0.34, 0.68, 0],
        axis: [-1, 0, 0],
        rotationEuler: defaultEulerForAxis([-1, 0, 0]),
        connectsToId: 'tank_tiger_british_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
    ];
  }

  if (id === 'tank_17pdr_ammo_rack_v1') {
    return [
      {
        id: 'ammo_rack_plug',
        socketId: 'qf17pdr_sponson_bin',
        role: 'plug',
        label: '17-pdr Sponson Stowage Base',
        protocol: 'QF 17-Pounder Honeycomb Stowage & Radio Mount',
        position: [0, 0.02, 0],
        axis: [0, -1, 0],
        rotationEuler: defaultEulerForAxis([0, -1, 0]),
        connectsToId: 'tank_tiger_british_v1',
        interfaceSpec: { clearanceM: 0.01 },
      },
    ];
  }

  // ── CONSTRUCTION & HOME DEPOT: MODULAR HOUSE KIT & ALL 26 PARTS ────────────
  if (id === 'const_house_kit_v1') {
    const D = 5.2;
    const W = 6.4;
    const slabH = 0.16;
    const wallH = 2.44;
    return [
      { id: 'house_slab_sock', socketId: 'foundation_slab_anchor', role: 'receptacle', label: 'Concrete Slab Anchor Perimeter', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, slabH, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_foundation_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_wall_sock', socketId: 'wall_framing_plate', role: 'receptacle', label: 'Top/Bottom Framing Plate Rail', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [W * 0.5 - 0.07, slabH, 0], axis: [1, 0, 0], rotationEuler: defaultEulerForAxis([1, 0, 0]), connectsToId: 'const_house_wall_panel_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_door_sock', socketId: 'door_rough_opening', role: 'receptacle', label: 'Front Entry Door Rough Opening', protocol: '36"×80" Pre-Hung Jamb Rough-In', position: [-0.5, slabH + 1.01, D * 0.5 - 0.07], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'const_entry_door_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_win_sock', socketId: 'window_rough_opening', role: 'receptacle', label: 'Front Window Rough Opening', protocol: '48"×48" Flanged Window Sill', position: [1.75, slabH + 1.53, D * 0.5 - 0.07], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'const_window_unit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_truss_sock', socketId: 'roof_truss_bearing', role: 'receptacle', label: 'Double Top-Plate Truss Bearing', protocol: 'Hurricane-Tie Timber Truss Rail', position: [0, slabH + wallH, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_roof_truss_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_roof_sock', socketId: 'roof_shingle_deck', role: 'receptacle', label: 'Roof Sheathing Shingle Plane', protocol: '6:12 Pitch Roofing Deck', position: [-1.8, slabH + wallH + 0.9, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_roof_shingles_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_gutter_sock', socketId: 'gutter_fascia_edge', role: 'receptacle', label: 'Eaves Fascia Gutter Hanger', protocol: '5" K-Style Aluminum Fascia Rail', position: [-W * 0.5 - 0.4, slabH + wallH - 0.14, 0], axis: [-1, 0, 0], rotationEuler: defaultEulerForAxis([-1, 0, 0]), connectsToId: 'const_roof_shingles_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_porch_sock', socketId: 'deck_ledger_board', role: 'receptacle', label: 'Front Rim-Joist Deck Ledger', protocol: 'Simpson 2x8 Exterior Ledger', position: [-0.5, slabH, D * 0.5], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'const_house_porch_deck_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_elec_sock', socketId: 'electrical_service_wall', role: 'receptacle', label: '200A Utility Service Wall', protocol: 'NEC 200A Load Center & Romex Bay', position: [-2.55, slabH + 1.38, -D * 0.5 + 0.2], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'elec_service_panel_200a_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_plumb_sock', socketId: 'plumbing_wet_wall', role: 'receptacle', label: 'Kitchen/Bath Wet Wall Stack', protocol: '3" PVC DWV + PEX-A Manifold Bay', position: [-2.0, slabH + 0.9, -0.58], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'const_plumbing_pipes_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_hvac_sock', socketId: 'hvac_plenum_duct', role: 'receptacle', label: 'Attic HVAC Supply Plenum', protocol: 'Galvanized 14"×10" Trunk Duct', position: [0.4, slabH + wallH + 0.28, -0.4], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_hvac_unit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_floor_sock', socketId: 'subfloor_joist_bay', role: 'receptacle', label: 'Interior Finished Subfloor Bay', protocol: '3/4" Tongue-and-Groove Deck', position: [0.6, slabH + 0.02, 0.4], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_flooring_tile_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'house_rebar_dowel_sock', socketId: 'rebar_dowel_splice', role: 'receptacle', label: 'Perimeter Stem-Wall #4 Rebar Dowel Grid', protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid', position: [-W * 0.5 + 0.1, slabH, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_cmu_wall_v1', interfaceSpec: { shaftDiameterM: 0.0127, boreDiameterM: 0.016, clearanceM: 0.004 } },
    ];
  }
  if (id === 'const_house_foundation_v1') {
    return [
      { id: 'found_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Concrete Footing & J-Bolt Grid', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0.16, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'found_rebar_dowel', socketId: 'rebar_dowel_splice', role: 'receptacle', label: 'Slab Perimeter #4 Rebar Starter Dowels', protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid', position: [-3.1, 0.16, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_cmu_wall_v1', interfaceSpec: { shaftDiameterM: 0.0127, boreDiameterM: 0.016, clearanceM: 0.004 } },
    ];
  }
  if (id === 'const_house_wall_panel_v1') {
    return [
      { id: 'wall_plug', socketId: 'wall_framing_plate', role: 'plug', label: '2x4 Bottom Plate Snap Edge', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'wall_top_flange', socketId: 'roof_truss_bearing', role: 'flange', label: 'Double Top Plate Truss Bearing', protocol: 'Hurricane-Tie Timber Truss Rail', position: [0, 2.44, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_roof_truss_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_house_roof_truss_v1') {
    return [
      { id: 'truss_plug', socketId: 'roof_truss_bearing', role: 'plug', label: 'Truss Heel Hurricane-Tie Seat', protocol: 'Hurricane-Tie Timber Truss Rail', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'truss_roof_flange', socketId: 'roof_shingle_deck', role: 'flange', label: 'Top Chord Sheathing Plane', protocol: '6:12 Pitch Roofing Deck', position: [-1.2, 0.76, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_roof_shingles_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_house_porch_deck_v1') {
    return [{ id: 'porch_plug', socketId: 'deck_ledger_board', role: 'plug', label: 'Rear 2x8 Rim-Joist Ledger', protocol: 'Simpson 2x8 Exterior Ledger', position: [0, 0.18, -0.8], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_lumber_rack_v1') {
    return [{ id: 'lumber_plug', socketId: 'wall_framing_plate', role: 'plug', label: 'Nominal Stud Bundle End', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 0.045, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_plywood_sheet_v1') {
    return [
      { id: 'sheet_subfloor_plug', socketId: 'subfloor_joist_bay', role: 'plug', label: '4x8 Structural Subfloor Panel', protocol: '3/4" Tongue-and-Groove Deck', position: [0, 0.06, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'sheet_wall_plug', socketId: 'wall_framing_plate', role: 'flange', label: 'Sheathing Nailing Surface', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 0.28, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_wall_panel_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_concrete_block_v1') {
    return [{ id: 'masonry_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Masonry Foundation Material', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_rebar_form_v1') {
    return [
      { id: 'rebar_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Slab Steel Reinforcement Cage', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'rebar_dowel_rec', socketId: 'rebar_dowel_splice', role: 'receptacle', label: '#4 Vertical L-Dowel Starter Rebar Splice', protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid', position: [0, 0.115, 0.56], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_cmu_wall_v1', interfaceSpec: { shaftDiameterM: 0.0127, boreDiameterM: 0.016, clearanceM: 0.004 } },
    ];
  }
  if (id === 'const_insulation_pack_v1') {
    return [{ id: 'insul_plug', socketId: 'wall_framing_plate', role: 'plug', label: '16" OC Stud Cavity Batt', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_entry_door_v1') {
    return [
      { id: 'door_plug', socketId: 'door_rough_opening', role: 'plug', label: 'Pre-Hung Door Jamb Fit', protocol: '36"×80" Pre-Hung Jamb Rough-In', position: [0, 1.01, -0.06], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'door_lock_receptacle', socketId: 'door_deadbolt_bore', role: 'receptacle', label: '2-1/8" Deadbolt Bore', protocol: 'ANSI/BHMA Grade-1 Deadbolt', position: [0.36, 1.12, 0.035], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'keypad_lock_v2', interfaceSpec: { boreDiameterM: 0.054, clearanceM: 0.002 } },
    ];
  }
  if (id === 'keypad_lock_v2') {
    return [{ id: 'keypad_deadbolt_plug', socketId: 'door_deadbolt_bore', role: 'plug', label: 'Grade-1 Deadbolt Tailpiece & Bore', protocol: 'ANSI/BHMA Grade-1 Deadbolt', position: [0, 0.12, -0.04], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_entry_door_v1', interfaceSpec: { boreDiameterM: 0.054, clearanceM: 0.002 } }];
  }
  if (id === 'const_window_unit_v1') {
    return [{ id: 'window_plug', socketId: 'window_rough_opening', role: 'plug', label: 'Vinyl Nail-Fin Window Flange', protocol: '48"×48" Flanged Window Sill', position: [0, 0.61, -0.055], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_roof_shingles_v1') {
    return [
      { id: 'shingle_plug', socketId: 'roof_shingle_deck', role: 'plug', label: 'Roof Deck Nailing Surface', protocol: '6:12 Pitch Roofing Deck', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'gutter_plug', socketId: 'gutter_fascia_edge', role: 'flange', label: 'Fascia Hanger Clip Rail', protocol: '5" K-Style Aluminum Fascia Rail', position: [0, 0.06, -0.06], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_garage_door_v1') {
    return [{ id: 'garage_plug', socketId: 'door_rough_opening', role: 'plug', label: 'Overhead Garage Track Jamb', protocol: '36"×80" Pre-Hung Jamb Rough-In', position: [0, 1.06, -0.06], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_plumbing_pipes_v1') {
    return [{ id: 'plumb_plug', socketId: 'plumbing_wet_wall', role: 'plug', label: 'Wet Wall Pipe Stub-Out', protocol: '3" PVC DWV + PEX-A Manifold Bay', position: [0, 0.62, -0.06], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_bathroom_fixture_v1') {
    return [{ id: 'bath_plug', socketId: 'plumbing_wet_wall', role: 'plug', label: 'Rough-In Drain & Supply Stub', protocol: '3" PVC DWV + PEX-A Manifold Bay', position: [0, 0.3, -0.32], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_elec_roughin_v1') {
    return [
      { id: 'romex_plug', socketId: 'electrical_service_wall', role: 'plug', label: '12/2 NM-B Branch Home-Run', protocol: 'NEC 200A Load Center & Romex Bay', position: [0, 0.06, -0.08], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'romex_panel_plug', socketId: 'ac_120v_nema_5_15', role: 'plug', label: '200A Load Center Feeder', protocol: '120V 15A/20A Branch Circuit', position: [-0.1, 0.09, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'elec_service_panel_200a_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_hvac_unit_v1') {
    return [{ id: 'hvac_plug', socketId: 'hvac_plenum_duct', role: 'plug', label: 'HVAC Trunk Plenum Flange', protocol: 'Galvanized 14"×10" Trunk Duct', position: [0, 0.91, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_flooring_tile_v1') {
    return [{ id: 'floor_plug', socketId: 'subfloor_joist_bay', role: 'plug', label: 'Tongue-and-Groove Subfloor Base', protocol: '3/4" Tongue-and-Groove Deck', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_paint_station_v1') {
    return [{ id: 'paint_plug', socketId: 'workbench_clamp_rail', role: 'plug', label: 'Bench Base Footprint', protocol: 'Heavy Jobsite Bench Surface', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_workbench_sawhorse_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_hardware_organizer_v1') {
    return [{ id: 'hw_plug', socketId: 'workbench_clamp_rail', role: 'plug', label: 'Fastener Caddy Base', protocol: 'Heavy Jobsite Bench Surface', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_workbench_sawhorse_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_miter_saw_v1') {
    return [{ id: 'miter_plug', socketId: 'workbench_clamp_rail', role: 'plug', label: 'Bench Mount Rail Foot', protocol: 'Heavy Jobsite Bench Surface', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_workbench_sawhorse_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_tool_chest_v1') {
    return [{ id: 'chest_plug', socketId: 'workbench_clamp_rail', role: 'plug', label: 'Shop Bench Dock Edge', protocol: 'Heavy Jobsite Bench Surface', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_workbench_sawhorse_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_workbench_sawhorse_v1') {
    return [
      { id: 'bench_clamp_receptacle', socketId: 'workbench_clamp_rail', role: 'receptacle', label: 'Heavy Jobsite Bench Surface', protocol: 'Heavy Jobsite Bench Surface', position: [0, 0.924, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_miter_saw_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'bench_tool_mat_receptacle', socketId: 'workbench_esd_mat', role: 'receptacle', label: 'Cordless Drill & Tool Deck', protocol: 'Upright Tool Bench Footprint', position: [0.45, 0.924, 0.1], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'tool_cordless_drill_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_ladder_scaffold_v1') {
    return [{ id: 'ladder_plug', socketId: 'roof_truss_bearing', role: 'plug', label: 'Attic Access Top Rail', protocol: 'Hurricane-Tie Timber Truss Rail', position: [0, 2.38, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_cement_mixer_v1') {
    return [{ id: 'mixer_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Concrete Pour Station', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_jobsite_safety_v1') {
    return [{ id: 'safety_elec_plug', socketId: 'electrical_service_wall', role: 'plug', label: 'Jobsite Temporary Power Lead', protocol: 'NEC 200A Load Center & Romex Bay', position: [0, 0.42, 0.23], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } }];
  }
  if (id === 'const_house_stairs_v1') {
    return [
      { id: 'stairs_plug', socketId: 'subfloor_joist_bay', role: 'plug', label: 'First-Floor Subfloor Base Anchor', protocol: '3/4" Tongue-and-Groove Deck', position: [0, 0, 1.225], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'stairs_top_flange', socketId: 'wall_framing_plate', role: 'flange', label: 'Upper Landing Rim-Joist Header', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 2.05, -1.325], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_kitchen_cabinet_v1') {
    return [
      { id: 'kitchen_plumb_plug', socketId: 'plumbing_wet_wall', role: 'plug', label: 'Kitchen Drain & Hot/Cold Stub', protocol: '3" PVC DWV + PEX-A Manifold Bay', position: [0, 0.52, -0.32], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'kitchen_floor_plug', socketId: 'subfloor_joist_bay', role: 'plug', label: 'Base Cabinet Floor Toe-Kick', protocol: '3/4" Tongue-and-Groove Deck', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_air_compressor_v1') {
    return [
      { id: 'comp_bench_plug', socketId: 'workbench_clamp_rail', role: 'plug', label: 'Jobsite Compressor Footprint', protocol: 'Heavy Jobsite Bench Surface', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_workbench_sawhorse_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'comp_framing_plug', socketId: 'wall_framing_plate', role: 'plug', label: 'Framing Nailer Fastening Bay', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0.34, 0.17, 0.14], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_water_heater_v1') {
    return [
      { id: 'wh_plumb_plug', socketId: 'plumbing_wet_wall', role: 'plug', label: 'Hot/Cold Water Heater Lines', protocol: '3" PVC DWV + PEX-A Manifold Bay', position: [0, 1.1, -0.24], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'wh_elec_plug', socketId: 'electrical_service_wall', role: 'plug', label: '240V / Utility Mechanical Feed', protocol: 'NEC 200A Load Center & Romex Bay', position: [0, 0.6, -0.24], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_drywall_tile_station_v1') {
    return [
      { id: 'tile_bench_plug', socketId: 'workbench_clamp_rail', role: 'plug', label: 'Bench Finish Station Base', protocol: 'Heavy Jobsite Bench Surface', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_workbench_sawhorse_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'tile_floor_plug', socketId: 'subfloor_joist_bay', role: 'plug', label: 'Flooring Prep Work Area', protocol: '3/4" Tongue-and-Groove Deck', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_fence_landscape_v1') {
    return [
      { id: 'fence_found_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Perimeter Yard / Retaining Base', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'fence_solar_plug', socketId: 'roof_shingle_deck', role: 'flange', label: 'Solar Roof Rack Rail / Ledger', protocol: '6:12 Pitch Roofing Deck', position: [0, 0.02, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_house_floor_joist_v1') {
    return [
      { id: 'joist_foundation_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Treated Mudsill Foundation Bearing', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'joist_subfloor_flange', socketId: 'subfloor_joist_bay', role: 'flange', label: '23/32" T&G Subfloor Nailing Deck', protocol: '3/4" Tongue-and-Groove Deck', position: [0, 0.3, -0.4], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_flooring_tile_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'joist_wall_plate_flange', socketId: 'wall_framing_plate', role: 'flange', label: 'Perimeter Rim-Joist Wall Plate Line', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 0.3, -0.9], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_wall_panel_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_house_gable_dormer_v1') {
    return [
      { id: 'dormer_roof_plug', socketId: 'roof_shingle_deck', role: 'plug', label: 'Dormer Valley Roof Tie-In', protocol: '6:12 Pitch Roofing Deck', position: [0, 0.04, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'dormer_truss_plug', socketId: 'roof_truss_bearing', role: 'plug', label: 'Doubled Trimmer Rafter Header Seat', protocol: 'Hurricane-Tie Timber Truss Rail', position: [0, 0.08, -0.68], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_roof_truss_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_house_exterior_siding_v1') {
    return [
      { id: 'siding_wall_plug', socketId: 'wall_framing_plate', role: 'plug', label: '2x4 Exterior Envelope Bottom Plate', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 0.14, -0.06], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'siding_foundation_flange', socketId: 'foundation_slab_anchor', role: 'flange', label: 'Foundation Stem-Wall Brick/Stone Ledge', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0.02], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_foundation_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_lvl_steel_beam_v1') {
    return [
      { id: 'beam_footing_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Lally Column Concrete Pier Anchor', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'beam_joist_bearing_flange', socketId: 'subfloor_joist_bay', role: 'flange', label: 'Top Wood Nailer Joist Bearing Rail', protocol: '3/4" Tongue-and-Groove Deck', position: [0, 1.71, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_floor_joist_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'beam_wall_header_plug', socketId: 'wall_framing_plate', role: 'plug', label: 'Load-Bearing Span Header Tie', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 1.71, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_wall_panel_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_sliding_patio_door_v1') {
    return [
      { id: 'patio_door_plug', socketId: 'door_rough_opening', role: 'plug', label: '72"x80" Flanged Patio Door Jamb', protocol: '36"×80" Pre-Hung Jamb Rough-In', position: [0, 1.02, -0.04], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'patio_deck_flange', socketId: 'deck_ledger_board', role: 'flange', label: 'Exterior Threshold Patio Deck Step-Out', protocol: 'Simpson 2x8 Exterior Ledger', position: [0, 0.02, 0.06], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'const_house_porch_deck_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_gutter_soffit_v1') {
    return [
      { id: 'gutter_fascia_plug', socketId: 'gutter_fascia_edge', role: 'plug', label: 'Fascia Gutter Hanger & Drip-Edge Clip', protocol: '5" K-Style Aluminum Fascia Rail', position: [0, 1.56, 0.25], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'gutter_roof_flange', socketId: 'roof_shingle_deck', role: 'flange', label: 'Eave Starter Shingle & Ice-Barrier Edge', protocol: '6:12 Pitch Roofing Deck', position: [0, 1.74, -0.02], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_roof_shingles_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_attic_vent_cupola_v1') {
    return [
      { id: 'attic_vent_roof_plug', socketId: 'roof_shingle_deck', role: 'plug', label: '6:12 Roof Ridge / Deck Flashing Seat', protocol: '6:12 Pitch Roofing Deck', position: [0, 0.04, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'attic_vent_truss_flange', socketId: 'roof_truss_bearing', role: 'flange', label: 'Attic Exhaust Ridge Slot', protocol: 'Hurricane-Tie Timber Truss Rail', position: [0, 0.18, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_roof_truss_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_crawlspace_sump_v1') {
    return [
      { id: 'sump_slab_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Recessed Sump Basin & Drain Trench', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'sump_discharge_plug', socketId: 'plumbing_wet_wall', role: 'plug', label: '1-1/2" PVC Check-Valve Discharge', protocol: '3" PVC DWV + PEX-A Manifold Bay', position: [0.21, 1.33, -0.28], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_plumbing_pipes_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_trim_millwork_pack_v1') {
    return [
      { id: 'millwork_wall_plug', socketId: 'wall_framing_plate', role: 'plug', label: 'Interior Drywall & Trim Nailing Backing', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 0, -0.04], axis: [0, 0, -1], rotationEuler: defaultEulerForAxis([0, 0, -1]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'millwork_door_flange', socketId: 'door_rough_opening', role: 'flange', label: 'Cased Doorway Architrave & Plinth Trim', protocol: '36"×80" Pre-Hung Jamb Rough-In', position: [0.28, 0.72, 0.02], axis: [0, 0, 1], rotationEuler: defaultEulerForAxis([0, 0, 1]), connectsToId: 'const_entry_door_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_chimney_chase_cap_v1') {
    return [
      { id: 'chimney_roof_plug', socketId: 'roof_shingle_deck', role: 'plug', label: 'Flashed Roof Penetration & Cricket Saddle', protocol: '6:12 Pitch Roofing Deck', position: [0, 0.06, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'chimney_hearth_flange', socketId: 'foundation_slab_anchor', role: 'flange', label: 'Lower Masonry Flue Hearth Stack Connection', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_fireplace_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_house_cmu_wall_v1') {
    return [
      { id: 'cmu_wall_rebar_base_plug', socketId: 'rebar_dowel_splice', role: 'plug', label: '#4 Vertical Starter Rebar Base Splice', protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_foundation_v1', interfaceSpec: { shaftDiameterM: 0.0127, boreDiameterM: 0.016, clearanceM: 0.004 } },
      { id: 'cmu_wall_rebar_top_rec', socketId: 'rebar_dowel_splice', role: 'receptacle', label: '#4 Protruding Vertical Rebar Dowel Coupler', protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid', position: [0, 1.528, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_cmu_pilaster_corner_v1', interfaceSpec: { shaftDiameterM: 0.0127, boreDiameterM: 0.016, clearanceM: 0.004 } },
      { id: 'cmu_wall_course_flange', socketId: 'cmu_course_bed_joint', role: 'flange', label: 'Top CMU Mortar Bed & Bond-Beam Course', protocol: 'ASTM C90 8"×16" Running-Bond CMU Bed Joint', position: [0, 1.293, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_cmu_pilaster_corner_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'cmu_wall_slab_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'CMU Starter Footing Mudsill Seat', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'cmu_wall_truss_flange', socketId: 'roof_truss_bearing', role: 'flange', label: 'Grouted CMU Top-Plate Bearing Sill', protocol: 'Hurricane-Tie Timber Truss Rail', position: [0, 1.293, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_roof_truss_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_cmu_pilaster_corner_v1') {
    return [
      { id: 'pilaster_rebar_base_plug', socketId: 'rebar_dowel_splice', role: 'plug', label: 'Footing Rebar Starter Lap-Splice Base', protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid', position: [-0.3, 0, -0.3], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_rebar_form_v1', interfaceSpec: { shaftDiameterM: 0.0159, boreDiameterM: 0.0192, clearanceM: 0.004 } },
      { id: 'pilaster_rebar_top_rec', socketId: 'rebar_dowel_splice', role: 'receptacle', label: 'Upper Lift #5 Pilaster Rebar Splice Coupler', protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid', position: [-0.3, 1.36, -0.3], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_cmu_wall_v1', interfaceSpec: { shaftDiameterM: 0.0159, boreDiameterM: 0.0192, clearanceM: 0.004 } },
      { id: 'pilaster_course_flange', socketId: 'cmu_course_bed_joint', role: 'flange', label: 'Interlocking CMU Course Bed Joint', protocol: 'ASTM C90 8"×16" Running-Bond CMU Bed Joint', position: [-0.3, 1.1, -0.3], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_cmu_wall_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'pilaster_slab_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Concrete Pier & Stem-Wall Footing Seat', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [-0.04, 0, -0.04], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }
  if (id === 'const_masonry_arch_frame_v1') {
    return [
      { id: 'masonry_frame_rebar_base_plug', socketId: 'rebar_dowel_splice', role: 'plug', label: 'Starter Footing Rebar Lap-Splice Base', protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_rebar_form_v1', interfaceSpec: { shaftDiameterM: 0.0127, boreDiameterM: 0.016, clearanceM: 0.004 } },
      { id: 'masonry_frame_rebar_top_rec', socketId: 'rebar_dowel_splice', role: 'receptacle', label: 'Mechanical Threaded Rebar Splice Coupler', protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid', position: [0, 1.325, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_cmu_wall_v1', interfaceSpec: { shaftDiameterM: 0.0127, boreDiameterM: 0.016, clearanceM: 0.004 } },
      { id: 'masonry_frame_course_flange', socketId: 'cmu_course_bed_joint', role: 'flange', label: 'Top Masonry Bond-Beam Bed Joint', protocol: 'ASTM C90 8"×16" Running-Bond CMU Bed Joint', position: [0, 1.095, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_cmu_wall_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'masonry_frame_wall_plate', socketId: 'wall_framing_plate', role: 'flange', label: 'Masonry Top Sill-Plate Framing Bearing', protocol: 'IRC 2x4 @ 16" OC Stud Plate', position: [0, 1.095, 0], axis: [0, 1, 0], rotationEuler: defaultEulerForAxis([0, 1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
      { id: 'masonry_frame_slab_plug', socketId: 'foundation_slab_anchor', role: 'plug', label: 'Masonry Portal Concrete Footing Anchor', protocol: 'ASTM C33 Slab & J-Bolt Grid', position: [0, 0, 0], axis: [0, -1, 0], rotationEuler: defaultEulerForAxis([0, -1, 0]), connectsToId: 'const_house_kit_v1', interfaceSpec: { clearanceM: 0.02 } },
    ];
  }

  if (id === 'safety_life_vest_v1') {
    return [
      {
        id: 'pfd_rail_mount_plug',
        socketId: 'boat_safety_locker',
        role: 'plug',
        label: 'Rear Rescue D-Ring Rail Hanger',
        protocol: 'USCG Quick-Release Cockpit Rail Safety Mount',
        position: [0, 0.42, -0.15],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'boat_gaming2gamers_yacht_v1',
        interfaceSpec: { clearanceM: 0.004 },
      },
    ];
  }

  if (id === 'boat_oar_paddle_v1') {
    return [
      {
        id: 'oar_collar_pin',
        socketId: 'oarlock_pin_mount',
        role: 'plug',
        label: 'Oarlock Leather Collar',
        protocol: '12mm Brass Pin U-Oarlock',
        position: [0, 0.06, 0.14],
        axis: [0, -1, 0],
        rotationEuler: defaultEulerForAxis([0, -1, 0]),
        connectsToId: 'boat_fishing_skiff_v1',
        interfaceSpec: { shaftDiameterM: 0.012, clearanceM: 0.002 },
      },
    ];
  }

  if (id === 'fish_rod_pole_v1') {
    return [
      {
        id: 'rod_butt_holder_plug',
        socketId: 'boat_rod_holder',
        role: 'plug',
        label: 'Cork Butt Grip Plug',
        protocol: 'Stainless 30° Gunwale Rod Holder Tube',
        position: [0, 0.2406, -0.0956],
        axis: [0, -0.6288, -0.7776],
        rotationEuler: [0.68, Math.PI, 0],
        connectsToId: 'boat_sailboat_v1',
        interfaceSpec: { shaftDiameterM: 0.034, shaftLengthM: 0.16, clearanceM: 0.004 },
      },
      {
        id: 'rod_reel_seat',
        socketId: 'fishing_reel_foot_seat',
        role: 'receptacle',
        label: 'Locking Reel Seat',
        protocol: 'Standard Spin/Cast Reel Foot Hood',
        position: [0, 0.36, 0.02],
        axis: [0, 0, 1],
        rotationEuler: [0, 0, 0],
        connectsToId: 'fish_reel_unit_v1',
        interfaceSpec: { widthM: 0.018, thicknessM: 0.004, clearanceM: 0.002 },
      },
    ];
  }

  if (id === 'fish_reel_unit_v1') {
    return [
      {
        id: 'reel_mount_foot',
        socketId: 'fishing_reel_foot_seat',
        role: 'plug',
        label: 'Reel Mounting Foot',
        protocol: 'Standard Spin/Cast Reel Foot Hood',
        position: [0, 0.16, -0.02],
        axis: [0, 0, -1],
        rotationEuler: defaultEulerForAxis([0, 0, -1]),
        connectsToId: 'fish_rod_pole_v1',
        interfaceSpec: { widthM: 0.016, thicknessM: 0.0035, clearanceM: 0.002 },
      },
    ];
  }

  if (id === 'maker_prusa_mk4s_v1') {
    return [
      {
        id: 'mk4s_right_spool_spindle',
        socketId: 'prusament_spool_holder',
        role: 'receptacle',
        label: 'Right T-Bar Spool Spindle (Ø30mm)',
        protocol: 'Prusa MK4S T-Bar Spool Spindle (Ø30–52mm)',
        position: [0.095, 0.524, -0.056],
        axis: [1, 0, 0],
        rotationEuler: [0, Math.PI / 2, 0],
        connectsToId: 'maker_prusament_spool_v1',
        interfaceSpec: { shaftDiameterM: 0.03, boreDiameterM: 0.052, clearanceM: 0.004 },
      },
    ];
  }

  if (id === 'maker_prusament_spool_v1') {
    return [
      {
        id: 'spool_center_bore_plug',
        socketId: 'prusament_spool_holder',
        role: 'plug',
        label: 'Ø52mm Prusament Spool Bore',
        protocol: 'Prusa MK4S T-Bar Spool Spindle (Ø30–52mm)',
        position: [0, 0.1, 0],
        axis: [-1, 0, 0],
        rotationEuler: [0, -Math.PI / 2, 0],
        connectsToId: 'maker_prusa_mk4s_v1',
        interfaceSpec: { boreDiameterM: 0.052, shaftDiameterM: 0.03, clearanceM: 0.004 },
      },
    ];
  }

  // Golden Technologies GP161/GP162 Power Chair & 24V Robotic Chassis + 5 Sub-Parts
  if (id === 'robo_golden_gp162_chassis_v1') {
    const isGp161 = Math.round(recipe.geometryParams?.variantMode ?? 0) === 2;
    const wheelbaseLenM = isGp161 ? 0.8446 : 0.9144;
    const rearWheelR = isGp161 ? 0.1016 : 0.1143;
    const axleRearZ = -wheelbaseLenM * 0.28;
    const seatPostZ = axleRearZ + wheelbaseLenM * 0.255;
    const seatPostBaseY = 0.258;
    return [
      {
        id: 'gp162_center_seat_post_socket',
        socketId: 'gp162_center_seat_post',
        role: 'receptacle',
        label: 'Center 2-Position Seat / Payload Post (21.5"–22.5")',
        protocol: 'Golden GP161/GP162 Center Post Pin & 17mm/8mm Cross-Bolt',
        position: [0, seatPostBaseY + 0.138, r4(seatPostZ)],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        connectsToId: 'gp162_stadium_seat_rigging',
        interfaceSpec: { boreDiameterM: 0.032, shaftDiameterM: 0.032, clearanceM: 0.002 },
      },
      {
        id: 'gp162_battery_drop_cradle',
        socketId: 'gp162_battery_cradle',
        role: 'receptacle',
        label: '24V AGM/Gel Quick-Drop Battery Bay',
        protocol: 'Golden 24V Drop-In Battery Cradle (18Ah / 22Ah)',
        position: [0, 0.156, r4(axleRearZ + 0.032)],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        connectsToId: 'gp162_battery_charger_pack',
        interfaceSpec: { widthM: 0.242, clearanceM: 0.003 },
      },
      {
        id: 'gp162_transaxle_latch_socket',
        socketId: 'gp162_frame_transaxle_latch',
        role: 'receptacle',
        label: 'Tool-Less Frame-to-Transaxle Interlock Latch',
        protocol: 'Golden GP161/GP162 Split-Frame Quick Hook (Fig. 6)',
        position: [0, r4(rearWheelR + 0.048), r4(axleRearZ + 0.028)],
        axis: [0, 0, -1],
        rotationEuler: [0, Math.PI, 0],
        connectsToId: 'gp162_rear_drivetrain',
        interfaceSpec: { widthM: 0.11, clearanceM: 0.003 },
      },
      {
        id: 'gp162_nvr2_arm_bracket_socket',
        socketId: 'gp162_nvr2_arm_rail',
        role: 'receptacle',
        label: 'Reversible Left/Right nVR2 50A Joystick Tube Receiver',
        protocol: 'Golden Square Joystick Tube + Yellow T-Connector Bus',
        position: [-0.258, r4(seatPostBaseY + 0.406), r4(seatPostZ + 0.175)],
        axis: [0, 0, 1],
        rotationEuler: [0, 0, 0],
        connectsToId: 'gp162_nvr2_joystick_pod',
        interfaceSpec: { widthM: 0.018, clearanceM: 0.002 },
      },
      {
        id: 'gp162_rover_top_pcb_socket',
        socketId: 'pcb_enclosure_standoff',
        role: 'receptacle',
        label: 'Rover Extrusion Deck M3/M6 Compute & PCB Mount',
        protocol: '3D-Printed Custom Enclosure & M3 Brass Heat-Set Standoffs',
        position: [0, r4(seatPostBaseY + 0.172), r4(seatPostZ + 0.02)],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        connectsToId: 'pcb_board_maker_v1',
        interfaceSpec: { clearanceM: 0.003 },
      },
    ];
  }
  if (id === 'gp162_rear_drivetrain') {
    const isGp161 = Math.round(recipe.geometryParams?.wheelSizeMode ?? 0) === 1;
    const rearR = isGp161 ? 0.1016 : 0.1143;
    return [
      {
        id: 'gp162_rear_half_latch_plug',
        socketId: 'gp162_frame_transaxle_latch',
        role: 'plug',
        label: 'Transaxle-to-Frame Quick Interlock Cradle',
        protocol: 'Golden GP161/GP162 Split-Frame Quick Hook (Fig. 6)',
        position: [0, r4(rearR + 0.048), 0.028],
        axis: [0, 0, 1],
        rotationEuler: [0, 0, 0],
        connectsToId: 'robo_golden_gp162_chassis_v1',
        interfaceSpec: { widthM: 0.11, clearanceM: 0.003 },
      },
    ];
  }
  if (id === 'gp162_front_frame_basket') {
    const isGp161 = Math.round(recipe.geometryParams?.frameFinishMode ?? 0) === 1;
    const lenM = isGp161 ? 0.8446 : 0.9144;
    const postHigh = Math.round(recipe.geometryParams?.seatHeightSlot ?? 0) >= 1;
    const seatPostZ = -lenM * 0.28 + lenM * 0.255;
    return [
      {
        id: 'gp162_front_frame_post_receptacle',
        socketId: 'gp162_center_seat_post',
        role: 'receptacle',
        label: 'Center 2-Position Seat / Payload Post (17mm + 8mm Allen)',
        protocol: 'Golden GP161/GP162 Center Post Pin & 17mm/8mm Cross-Bolt',
        position: [0, r4(0.258 + 0.138 + (postHigh ? 0.0254 : 0)), r4(seatPostZ)],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        connectsToId: 'robo_golden_gp162_chassis_v1',
        interfaceSpec: { boreDiameterM: 0.032, shaftDiameterM: 0.032, clearanceM: 0.002 },
      },
    ];
  }
  if (id === 'gp162_battery_charger_pack') {
    const is22Ah = Math.round(recipe.geometryParams?.capacityMode ?? 0) === 0;
    return [
      {
        id: 'gp162_battery_base_plug',
        socketId: 'gp162_battery_cradle',
        role: 'plug',
        label: '24V AGM/Gel Battery Drop-In Contact Base',
        protocol: 'Golden 24V Drop-In Battery Cradle (18Ah / 22Ah)',
        position: [0, 0.01, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'robo_golden_gp162_chassis_v1',
        interfaceSpec: { widthM: is22Ah ? 0.242 : 0.228, clearanceM: 0.003 },
      },
    ];
  }
  if (id === 'gp162_nvr2_joystick_pod') {
    return [
      {
        id: 'gp162_nvr2_tube_plug',
        socketId: 'gp162_nvr2_arm_rail',
        role: 'plug',
        label: 'nVR2 Square Mounting Tube & Yellow T-Connector',
        protocol: 'Golden Square Joystick Tube + Yellow T-Connector Bus',
        position: [0, 0.208, -0.115],
        axis: [0, 0, -1],
        rotationEuler: [0, Math.PI, 0],
        connectsToId: 'robo_golden_gp162_chassis_v1',
        interfaceSpec: { widthM: 0.018, clearanceM: 0.002 },
      },
    ];
  }
  if (id === 'gp162_stadium_seat_rigging') {
    return [
      {
        id: 'gp162_seat_swivel_pin_plug',
        socketId: 'gp162_center_seat_post',
        role: 'plug',
        label: 'Stadium Seat Center Swivel Pin (Fig. 3)',
        protocol: 'Golden GP161/GP162 Center Post Pin & 17mm/8mm Cross-Bolt',
        position: [0, 0.005, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'robo_golden_gp162_chassis_v1',
        interfaceSpec: { shaftDiameterM: 0.032, boreDiameterM: 0.032, clearanceM: 0.002 },
      },
    ];
  }

  if (id === 'appliance_espresso_machine_v1') {
    return [
      {
        id: 'espresso_counter_base',
        socketId: 'countertop_pad',
        role: 'plug',
        label: 'Espresso Rubber Anti-Vibration Countertop Feet',
        protocol: '120V GFCI Countertop Appliance Footprint',
        position: [0, 0.005, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'table_kitchen_island',
        interfaceSpec: { widthM: 0.32, clearanceM: 0.004 },
      },
    ];
  }
  if (id === 'aircraft_quadcopter_drone_v1') {
    return [
      {
        id: 'drone_rover_landing_skids',
        socketId: 'rover_drone_pad',
        role: 'plug',
        label: 'Quadcopter Elastomer Landing Skids',
        protocol: 'Autonomous UAV Helipad / Rover Deck Touchdown',
        position: [0, 0.005, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'robo_golden_gp162_chassis_v1',
        interfaceSpec: { widthM: 0.24, clearanceM: 0.005 },
      },
    ];
  }
  if (id === 'hk_washer_dryer_v1') {
    return [
      {
        id: 'washer_top_folding_pad',
        socketId: 'laundry_top_worktop',
        role: 'receptacle',
        label: '600 × 620 mm Top Laundry Folding Worktop',
        protocol: 'Standard Euro Laundry Countertop Deck',
        position: [0, 0.85, 0],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        connectsToId: 'hk_laundry_trash_v1',
        interfaceSpec: { widthM: 0.6, clearanceM: 0.005 },
      },
    ];
  }
  if (id === 'tool_cordless_drill_v1') {
    return [
      {
        id: 'drill_battery_foot_pad',
        socketId: 'workbench_esd_mat',
        role: 'plug',
        label: '20V Battery Pack Standing Foot Base',
        protocol: 'Upright Tool Bench Footprint',
        position: [0, 0.004, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'table_workbench',
        interfaceSpec: { widthM: 0.078, clearanceM: 0.003 },
      },
    ];
  }
  if (id === 'elec_solar_power_station_v1') {
    return [
      {
        id: 'power_station_ac_bus',
        socketId: 'portable_ac_24v_bus',
        role: 'receptacle',
        label: '1800W Pure-Sine 120V AC & 24V Field Output Bus',
        protocol: 'NEMA 5-20 Pure-Sine + 100W USB-C PD + 24V Anderson',
        position: [0, 0.11, 0.122],
        axis: [0, 0, 1],
        rotationEuler: [0, 0, 0],
        connectsToId: 'maker_prusa_mk4s_v1',
        interfaceSpec: { widthM: 0.24, clearanceM: 0.004 },
      },
    ];
  }
  if (id === 'arch_dice_tower_vault_v1') {
    return [
      {
        id: 'dice_tower_table_base',
        socketId: 'tabletop_surface',
        role: 'plug',
        label: 'Felt-Padded Campaign Tabletop Base',
        protocol: 'Tabletop RPG Campaign Footprint',
        position: [0, 0.003, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'table_dining_farmhouse',
        interfaceSpec: { widthM: 0.17, clearanceM: 0.003 },
      },
    ];
  }
  if (id === 'food_artisan_pizza_v1') {
    return [
      {
        id: 'pizza_oven_deck_plug',
        socketId: 'oven_bake_rack',
        role: 'plug',
        label: 'Pizza Peel Bottom Launch Foot',
        protocol: '450°C Stone Deck / Convection Rack Bake',
        position: [0, 0, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI, 0, 0],
        connectsToId: 'heritage_oven_feast_v2',
        interfaceSpec: { outerDiameterM: 0.34, clearanceM: 0.004 },
      },
      {
        id: 'pizza_dairy_chain_plug',
        socketId: 'dairy_mozzarella_chain',
        role: 'plug',
        label: 'Cow-Milk Pasta-Filata Mozzarella Crown',
        protocol: 'Raw Cow Milk → Chymosin Rennet Curd → 82°C Pasta-Filata Mozzarella',
        position: [-0.08, 0.025, 0],
        axis: [0, 1, 0],
        rotationEuler: [0, 0, 0],
        connectsToId: 'livestock_cow_v1',
        interfaceSpec: { outerDiameterM: 0.14, clearanceM: 0.004 },
      },
      {
        id: 'pizza_tomato_chain_receptacle',
        socketId: 'tomato_passata_mill',
        role: 'receptacle',
        label: 'Single-Tomato Passata Sauce Bed',
        protocol: 'Vine Tomato → Passaverdure Mill → 1-Tomato Sauce Yield Spiral',
        position: [0.08, 0.022, 0],
        axis: [0, 1, 0],
        rotationEuler: [0, 0, 0],
        connectsToId: 'veg_tomato',
        interfaceSpec: { outerDiameterM: 0.22, clearanceM: 0.004 },
      },
    ];
  }
  if (id === 'pizza_cow_cheese_vat') {
    return [
      {
        id: 'pizza_dairy_milk_supply_plug',
        socketId: 'dairy_mozzarella_chain',
        role: 'plug',
        label: 'Raw Cow Milk → Rennet Curd Intake',
        protocol: '37°C Teat Milking Pail → 36°C Copper Cheesemaking Kettle',
        position: [-0.11, 0.19, -0.05],
        axis: [0, 1, 0],
        rotationEuler: [0, 0, 0],
        connectsToId: 'livestock_cow_v1',
        interfaceSpec: { outerDiameterM: 0.088, clearanceM: 0.004 },
      },
      {
        id: 'pizza_curd_to_zaa_plug',
        socketId: 'pizza_cheese_station_mount',
        role: 'plug',
        label: 'Drained Fior di Latte → Pizzaiolo Bench',
        protocol: 'Dairy Curd Coagulation & Pasta-Filata Stretching Sub-Station',
        position: [0, 0, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI, 0, 0],
        connectsToId: 'food_artisan_pizza_v1',
        interfaceSpec: { widthM: 0.24, clearanceM: 0.004 },
      },
    ];
  }
  if (id === 'pizza_tomato_sauce_mill') {
    return [
      {
        id: 'pizza_tomato_harvest_receptacle',
        socketId: 'tomato_passata_mill',
        role: 'receptacle',
        label: 'Vine Tomato Hopper Intake',
        protocol: 'Ripe Vine Harvest → Rotary Passaverdure Food Mill Hopper',
        position: [0, 0.13, 0],
        axis: [0, 1, 0],
        rotationEuler: [0, 0, 0],
        connectsToId: 'veg_tomato',
        interfaceSpec: { outerDiameterM: 0.18, clearanceM: 0.004 },
      },
      {
        id: 'pizza_sauce_to_zaa_plug',
        socketId: 'pizza_sauce_station_mount',
        role: 'plug',
        label: '1-Tomato Graduated Passata → Pizzaiolo Bench',
        protocol: 'Passaverdure Skin/Seed Separation & 1-Tomato Yield Beaker',
        position: [0, 0, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI, 0, 0],
        connectsToId: 'food_artisan_pizza_v1',
        interfaceSpec: { widthM: 0.24, clearanceM: 0.004 },
      },
    ];
  }

  return [];
}

function roleForRelation(relation: ObjectRelationKind): PartSocketRole {
  switch (relation) {
    case 'accepts_part':
    case 'powers':
    case 'cooks':
    case 'produces':
      return 'receptacle';
    case 'inserts_into':
    case 'powered_by':
    case 'cooked_on':
    case 'mounts_to':
      return 'plug';
    case 'companion_of':
      return 'hinge';
    case 'pairs_with':
    default:
      return 'pivot';
  }
}

function synthesizeRelationshipPartSockets(
  recipe: ProceduralRecipe,
  existing: PartSocket[],
  assetRoot?: THREE.Object3D | null,
): PartSocket[] {
  const assetId = recipe.customAssetId;
  if (!assetId) return existing;

  const rels = getAssetRelationships(assetId);
  if (rels.length === 0) return existing;

  const box = new THREE.Box3();
  if (assetRoot) {
    assetRoot.updateMatrixWorld(true);
    box.setFromObject(assetRoot);
  }
  const hasBox = !box.isEmpty() && Number.isFinite(box.min.x) && Number.isFinite(box.max.x);
  const center = hasBox ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 0.4, 0);
  const size = hasBox ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(0.6, 0.8, 0.6);

  const coveredSocketIds = new Set(existing.map((s) => s.socketId));
  const synthesized: PartSocket[] = [...existing];

  // Canonical outward faces spread deterministically around the asset bounds
  const faceTemplates: Array<{
    axis: [number, number, number];
    pos: (u: number, v: number) => [number, number, number];
  }> = [
    {
      axis: [0, 0, 1],
      pos: (u, v) => [center.x + u * size.x * 0.3, center.y + v * size.y * 0.25, center.z + size.z * 0.46],
    },
    {
      axis: [0, 0, -1],
      pos: (u, v) => [center.x + u * size.x * 0.3, center.y + v * size.y * 0.25, center.z - size.z * 0.46],
    },
    {
      axis: [1, 0, 0],
      pos: (u, v) => [center.x + size.x * 0.46, center.y + v * size.y * 0.25, center.z + u * size.z * 0.3],
    },
    {
      axis: [-1, 0, 0],
      pos: (u, v) => [center.x - size.x * 0.46, center.y + v * size.y * 0.25, center.z + u * size.z * 0.3],
    },
    {
      axis: [0, 1, 0],
      pos: (u, v) => [center.x + u * size.x * 0.28, center.y + size.y * 0.46, center.z + v * size.z * 0.28],
    },
  ];

  // Group by socketId so one physical interface is emitted per unique socketId on the asset
  const seenLocalIds = new Set<string>(existing.map((s) => s.id));
  rels.forEach((rel, idx) => {
    if (coveredSocketIds.has(rel.socketId)) return;
    coveredSocketIds.add(rel.socketId);

    const role = roleForRelation(rel.relation);
    const faceIdx =
      role === 'receptacle'
        ? idx % 2 === 0
          ? 4
          : 0
        : role === 'plug'
          ? idx % 2 === 0
            ? 1
            : 3
          : idx % faceTemplates.length;
    const face = faceTemplates[faceIdx];
    const u = (hash01(`ps_u_${assetId}_${rel.socketId}`, recipe.seed) - 0.5) * 0.6;
    const v = (hash01(`ps_v_${assetId}_${rel.socketId}`, recipe.seed) - 0.5) * 0.6;
    const pos = face.pos(u, v);

    let localId = `rel_${rel.socketId}`;
    let suffix = 2;
    while (seenLocalIds.has(localId)) {
      localId = `rel_${rel.socketId}_${suffix++}`;
    }
    seenLocalIds.add(localId);

    synthesized.push({
      id: localId,
      socketId: rel.socketId,
      role,
      label: rel.protocol,
      protocol: rel.protocol,
      position: [r4(pos[0]), r4(pos[1]), r4(pos[2])],
      axis: face.axis,
      rotationEuler: defaultEulerForAxis(face.axis),
      connectsToId: rel.targetId,
      interfaceSpec: { clearanceM: 0.004 },
    });
  });

  return synthesized;
}

/**
 * Resolves the authoritative part-socket list for any recipe: live builder sockets first,
 * then explicit recipe sockets, then hand-tuned catalog defaults, and finally auto-synthesized
 * complementary sockets for all linked assets from `objectRelationships.ts`.
 */
export function resolvePartSockets(
  recipe: ProceduralRecipe,
  explicitSockets?: PartSocket[],
  assetRoot?: THREE.Object3D | null,
): PartSocket[] {
  const seedSockets =
    explicitSockets && explicitSockets.length > 0
      ? explicitSockets
      : recipe.partSockets && recipe.partSockets.length > 0
        ? recipe.partSockets
        : getDefaultPartSocketsForAsset(recipe);
  return synthesizeRelationshipPartSockets(recipe, seedSockets, assetRoot);
}

/**
 * Renders color-coded 3D part-to-part socket gizmos strictly inside `contextRoot`
 * (never exported as meshes into `.GLB` geometry).
 *   - Amber (`#f59e0b`): `plug` (male shaft / pin / tab)
 *   - Cyan (`#06b6d4`): `receptacle` (female bore / slot / seat)
 *   - Emerald (`#10b981`): `flange` (bolt-circle / hub face)
 *   - Violet (`#a855f7`): `hinge` / `pivot` (articulated joint / ball joint)
 */
export function buildPartSocketGizmos(
  sockets: PartSocket[],
  assetSpanM = 1.2,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'PartSocketGizmos';

  const roleColors: Record<PartSocketRole, number> = {
    plug: 0xf59e0b,
    receptacle: 0x06b6d4,
    flange: 0x10b981,
    hinge: 0xa855f7,
    pivot: 0xc084fc,
  };

  const scale = Math.max(0.024, Math.min(0.14, assetSpanM * 0.032));
  const upZ = new THREE.Vector3(0, 0, 1);

  for (const s of sockets) {
    const color = roleColors[s.role] ?? 0x10b981;
    const pivot = new THREE.Group();
    pivot.name = `part_socket_gizmo_${s.id}`;
    pivot.position.set(s.position[0], s.position[1], s.position[2]);

    const axis = normalizeAxis(s.axis);
    pivot.quaternion.setFromUnitVectors(upZ, axis);
    pivot.userData = { partSocketData: s };

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });

    // Core marker shape by mechanical role
    let markerGeo: THREE.BufferGeometry;
    if (s.role === 'plug') {
      markerGeo = new THREE.ConeGeometry(scale * 0.45, scale * 0.95, 10);
      markerGeo.rotateX(Math.PI * 0.5);
    } else if (s.role === 'receptacle') {
      markerGeo = new THREE.TorusGeometry(scale * 0.55, scale * 0.14, 8, 20);
    } else if (s.role === 'flange') {
      markerGeo = new THREE.RingGeometry(scale * 0.42, scale * 0.72, 24);
    } else {
      markerGeo = new THREE.OctahedronGeometry(scale * 0.48);
    }
    const marker = new THREE.Mesh(markerGeo, mat);
    marker.renderOrder = 22;
    marker.userData = { partSocketData: s };
    pivot.add(marker);

    // Enlarged invisible hit-proxy sphere so clicking 3D part sockets on stage is effortless
    const hitProxy = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.085, scale * 1.35), 8, 6),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    hitProxy.userData = { isHitProxy: true, partSocketData: s };
    pivot.add(hitProxy);

    // Real-world meter-scale bolt circle / bore preview ring when specified
    const boltCircleM = s.interfaceSpec?.boltCircleM;
    if (boltCircleM && boltCircleM > 0.01) {
      const pcdRing = new THREE.Mesh(
        new THREE.TorusGeometry(boltCircleM * 0.5, Math.max(0.0022, scale * 0.06), 6, 32),
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.85,
          depthTest: false,
        }),
      );
      pcdRing.renderOrder = 21;
      pivot.add(pcdRing);

      const boltCount = s.interfaceSpec?.boltCount ?? 0;
      if (boltCount > 0 && boltCount <= 16) {
        const boltDotGeo = new THREE.SphereGeometry(Math.max(0.004, scale * 0.12), 8, 6);
        const boltDotMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, depthTest: false });
        for (let i = 0; i < boltCount; i++) {
          const a = (i / boltCount) * Math.PI * 2;
          const dot = new THREE.Mesh(boltDotGeo, boltDotMat);
          dot.position.set(Math.cos(a) * boltCircleM * 0.5, Math.sin(a) * boltCircleM * 0.5, 0);
          dot.renderOrder = 23;
          pivot.add(dot);
        }
      }
    } else if (s.interfaceSpec?.outerDiameterM && s.interfaceSpec.outerDiameterM > 0.01) {
      const odRing = new THREE.Mesh(
        new THREE.TorusGeometry(
          s.interfaceSpec.outerDiameterM * 0.5,
          Math.max(0.0018, scale * 0.045),
          6,
          28,
        ),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.55,
          depthTest: false,
        }),
      );
      odRing.renderOrder = 21;
      pivot.add(odRing);
    }

    // Mating normal arrow pointing outward along +axis
    const arrowLen = Math.max(scale * 1.65, 0.08);
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(scale * 0.06, scale * 0.06, arrowLen, 6),
      mat,
    );
    shaft.rotation.x = Math.PI * 0.5;
    shaft.position.z = arrowLen * 0.5;
    shaft.renderOrder = 22;
    pivot.add(shaft);

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(scale * 0.18, scale * 0.42, 8),
      mat,
    );
    tip.rotation.x = Math.PI * 0.5;
    tip.position.z = arrowLen + scale * 0.18;
    tip.renderOrder = 22;
    pivot.add(tip);

    group.add(pivot);
  }

  return group;
}
