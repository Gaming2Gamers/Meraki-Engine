import * as THREE from 'three';

export interface TireClearanceInput {
  outerRadiusM: number;
  tireWidthM: number;
  maxSteerDeg: number;
  bumpTravelM: number;
  droopTravelM: number;
  clearanceMarginM?: number;
}

export interface TireClearanceEnvelope {
  outerRadiusM: number;
  tireWidthM: number;
  maxSteerDeg: number;
  /** Minimum fender arch radius required to clear the tire at full steering lock + margin */
  minArchRadiusM: number;
  /** Minimum wheel-well lateral depth required to clear tire shoulder at full steering lock */
  sweptLateralWidthM: number;
  /** Vertical arch apex offset above static wheel center at full bump compression */
  fullBumpTopOffsetM: number;
  /** Total suspension articulation travel (bump + droop) */
  totalTravelM: number;
}

export interface VehicleHardpointSockets {
  version: '1.0.0';
  wheelbaseM: number;
  trackWidthM: number;
  rideHeightM: number;
  tireClearance: TireClearanceEnvelope;
  wheelCenters: {
    frontLeft: [number, number, number];
    frontRight: [number, number, number];
    rearLeft: [number, number, number];
    rearRight: [number, number, number];
  };
  drivetrainSockets: {
    engineBellhousingFlange: [number, number, number];
    transmissionOutputYoke: [number, number, number];
    rearDiffPinionFlange: [number, number, number];
    frontDiffPinionFlange: [number, number, number];
    steeringColumnFirewallExit: [number, number, number];
    steeringRackPinionInput: [number, number, number];
  };
  handIKTargets: {
    wheelLeftGrip: [number, number, number];
    wheelRightGrip: [number, number, number];
    shifterGrip: [number, number, number];
    handbrakeGrip: [number, number, number];
    driverSitBone: [number, number, number];
  };
  lightEmitters: {
    headlightLeft: [number, number, number];
    headlightRight: [number, number, number];
    taillightLeft: [number, number, number];
    taillightRight: [number, number, number];
    roofLightBar: [number, number, number];
  };
  exhaustExits: {
    rearExitLeft: [number, number, number];
    rearExitRight: [number, number, number];
    sideExitLeft: [number, number, number];
    sideExitRight: [number, number, number];
  };
}

/**
 * Computes exact swept tire clearance envelope under simultaneous full steering lock
 * and full suspension bump compression so procedural fenders & wheel-well liners never clip.
 */
export function computeTireClearanceEnvelope(input: TireClearanceInput): TireClearanceEnvelope {
  const r = THREE.MathUtils.clamp(input.outerRadiusM, 0.24, 0.62);
  const w = THREE.MathUtils.clamp(input.tireWidthM, 0.16, 0.48);
  const steerRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(input.maxSteerDeg, 15, 52));
  const bump = THREE.MathUtils.clamp(input.bumpTravelM, 0.04, 0.35);
  const droop = THREE.MathUtils.clamp(input.droopTravelM, 0.04, 0.35);
  const margin = input.clearanceMarginM ?? 0.035;

  // Diagonal half-footprint corner of rotating tire cylinder projected during steering sweep
  const cornerSweepR = Math.hypot(r, w * 0.5);
  const sweptLongitudinalHalf = r * Math.cos(steerRad) + (w * 0.5) * Math.sin(steerRad);
  const sweptLateralWidthM = 2 * (r * Math.sin(steerRad) + (w * 0.5) * Math.cos(steerRad)) + margin * 2;
  const minArchRadiusM = Math.max(cornerSweepR, sweptLongitudinalHalf) + margin;
  const fullBumpTopOffsetM = r + bump + margin;

  return {
    outerRadiusM: Number(r.toFixed(4)),
    tireWidthM: Number(w.toFixed(4)),
    maxSteerDeg: Number(input.maxSteerDeg.toFixed(1)),
    minArchRadiusM: Number(minArchRadiusM.toFixed(4)),
    sweptLateralWidthM: Number(sweptLateralWidthM.toFixed(4)),
    fullBumpTopOffsetM: Number(fullBumpTopOffsetM.toFixed(4)),
    totalTravelM: Number((bump + droop).toFixed(4)),
  };
}

/**
 * Generates the locked-down shared hardpoint socket dictionary for a procedural vehicle platform.
 * +Z = vehicle forward, +Y = up, +X = right (driver right-hand / passenger side).
 */
export function computeVehicleHardpoints(
  wheelbaseM = 2.68,
  trackWidthM = 1.66,
  rideHeightM = 0.28,
  tireOverride?: Partial<TireClearanceInput>,
): VehicleHardpointSockets {
  const halfWb = wheelbaseM * 0.5;
  const halfTrack = trackWidthM * 0.5;
  const tireR = tireOverride?.outerRadiusM ?? 0.38;
  const tireClearance = computeTireClearanceEnvelope({
    outerRadiusM: tireR,
    tireWidthM: tireOverride?.tireWidthM ?? 0.28,
    maxSteerDeg: tireOverride?.maxSteerDeg ?? 36,
    bumpTravelM: tireOverride?.bumpTravelM ?? 0.14,
    droopTravelM: tireOverride?.droopTravelM ?? 0.14,
    clearanceMarginM: tireOverride?.clearanceMarginM ?? 0.035,
  });

  const axleY = tireR;
  const floorY = rideHeightM;

  return {
    version: '1.0.0',
    wheelbaseM: Number(wheelbaseM.toFixed(3)),
    trackWidthM: Number(trackWidthM.toFixed(3)),
    rideHeightM: Number(rideHeightM.toFixed(3)),
    tireClearance,
    wheelCenters: {
      frontLeft: [-halfTrack, axleY, halfWb],
      frontRight: [halfTrack, axleY, halfWb],
      rearLeft: [-halfTrack, axleY, -halfWb],
      rearRight: [halfTrack, axleY, -halfWb],
    },
    drivetrainSockets: {
      engineBellhousingFlange: [0, floorY + 0.18, halfWb - 0.52],
      transmissionOutputYoke: [0, floorY + 0.16, 0.08],
      rearDiffPinionFlange: [0, axleY, -halfWb + 0.22],
      frontDiffPinionFlange: [0, axleY, halfWb - 0.22],
      steeringColumnFirewallExit: [-0.36, floorY + 0.54, halfWb - 0.68],
      steeringRackPinionInput: [-0.22, axleY - 0.02, halfWb - 0.16],
    },
    handIKTargets: {
      wheelLeftGrip: [-0.535, floorY + 0.64, 0.12],
      wheelRightGrip: [-0.185, floorY + 0.64, 0.12],
      shifterGrip: [-0.04, floorY + 0.46, 0.02],
      handbrakeGrip: [0.04, floorY + 0.48, -0.1],
      driverSitBone: [-0.36, floorY + 0.24, -0.26],
    },
    lightEmitters: {
      headlightLeft: [-(halfTrack - 0.18), floorY + 0.46, halfWb + 0.42],
      headlightRight: [halfTrack - 0.18, floorY + 0.46, halfWb + 0.42],
      taillightLeft: [-(halfTrack - 0.16), floorY + 0.52, -(halfWb + 0.36)],
      taillightRight: [halfTrack - 0.16, floorY + 0.52, -(halfWb + 0.36)],
      roofLightBar: [0, floorY + 1.18, 0.22],
    },
    exhaustExits: {
      rearExitLeft: [-0.42, floorY + 0.08, -(halfWb + 0.4)],
      rearExitRight: [0.42, floorY + 0.08, -(halfWb + 0.4)],
      sideExitLeft: [-(halfTrack - 0.08), floorY + 0.04, -0.35],
      sideExitRight: [halfTrack - 0.08, floorY + 0.04, -0.35],
    },
  };
}

export const DEFAULT_VEHICLE_HARDPOINTS: VehicleHardpointSockets = computeVehicleHardpoints();
