import * as THREE from 'three';
import { VrmAnchor } from '../../types/recipe';

export type SeatingArticulationKind =
  | 'static'
  | 'recliner'
  | 'office_ergo'
  | 'futon'
  | 'rocker'
  | 'swivel_stool';

export interface ReclinerPoseSolution {
  recline01: number;
  backTiltRad: number;
  seatPitchRad: number;
  footrestAngleRad: number;
  footrestExtendM: number;
  leverAngleRad: number;
  sitOffsetY: number;
  sitOffsetZ: number;
}

/**
 * Pure analytical recliner linkage solver:
 * `0.00` = upright club chair (`8°` ergonomic back cant, footrest tucked vertically under front skirt),
 * `1.00` = full zero-gravity lounge (`52°` reclined back, `7°` seat pitch, scissor footrest deployed horizontally forward).
 */
export function solveReclinerPose(recline01: number): ReclinerPoseSolution {
  const t = THREE.MathUtils.clamp(recline01, 0, 1);
  const eased = t * t * (3 - 2 * t);
  return {
    recline01: t,
    backTiltRad: THREE.MathUtils.degToRad(8 + eased * 44),
    seatPitchRad: THREE.MathUtils.degToRad(eased * 7),
    footrestAngleRad: THREE.MathUtils.degToRad(-88 + eased * 82),
    footrestExtendM: eased * 0.24,
    leverAngleRad: THREE.MathUtils.degToRad(eased * 42),
    sitOffsetY: -eased * 0.025,
    sitOffsetZ: -eased * 0.04,
  };
}

export interface OfficeChairPoseSolution {
  height01: number;
  recline01: number;
  swivelDeg: number;
  seatY: number;
  pistonExtendM: number;
  backTiltRad: number;
  swivelRad: number;
}

/**
 * Pure ergonomic task/executive/gaming office chair kinematics solver:
 * - Pneumatic gas-lift stroke (`0.43m` to `0.55m` seat top height),
 * - Synchro-tilt backrest (`6°` to `34°` office / up to `68°` gaming),
 * - 360° smooth swivel rotation.
 */
export function solveOfficeChairPose(
  height01: number,
  recline01: number,
  swivelDeg: number,
  maxReclineDeg = 32,
): OfficeChairPoseSolution {
  const h = THREE.MathUtils.clamp(height01, 0, 1);
  const r = THREE.MathUtils.clamp(recline01, 0, 1);
  const wrappedDeg = ((swivelDeg % 360) + 360) % 360;
  const pistonExtendM = h * 0.12;
  return {
    height01: h,
    recline01: r,
    swivelDeg: wrappedDeg,
    seatY: 0.43 + pistonExtendM,
    pistonExtendM,
    backTiltRad: THREE.MathUtils.degToRad(6 + r * maxReclineDeg),
    swivelRad: THREE.MathUtils.degToRad(wrappedDeg),
  };
}

export interface FutonPoseSolution {
  bedMode01: number;
  backTiltRad: number;
  seatSlideZ: number;
  isFlatBed: boolean;
}

/**
 * Pure convertible futon / sleeper-sofa mechanism solver:
 * `0.00` = upright 3-seat sofa (`14°` lounge back),
 * `1.00` = flat guest sleeper mattress (`90°` folded flat horizontal).
 */
export function solveFutonPose(bedMode01: number): FutonPoseSolution {
  const t = THREE.MathUtils.clamp(bedMode01, 0, 1);
  const eased = t * t * (3 - 2 * t);
  return {
    bedMode01: t,
    backTiltRad: THREE.MathUtils.degToRad(14 + eased * 76),
    seatSlideZ: eased * 0.14,
    isFlatBed: t >= 0.82,
  };
}

export interface SeatingAnchorSpec {
  /** Primary & multi-seat horizontal/vertical centers in local asset meters (+Z is facing forward!) */
  seatCenters: Array<{ label: string; x: number; y: number; z: number }>;
  /** Height of armrests (or seat edge grips if armless) */
  armY: number;
  /** Half-spacing between left and right hand grips */
  armHalfSpanX: number;
  /** Forward Z of hand grips */
  armZ: number;
  /** Footrest Y (0.04m floor or barstool ring / deployed recliner footrest) */
  footY: number;
  /** Footrest Z forward of seat center */
  footZ: number;
  /** Optional swivel yaw in radians applied to all anchors around Y axis */
  swivelRad?: number;
}

function rotateYPoint(x: number, y: number, z: number, yawRad: number): [number, number, number] {
  if (Math.abs(yawRad) < 1e-5) return [Number(x.toFixed(3)), Number(y.toFixed(3)), Number(z.toFixed(3))];
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  return [
    Number((x * c + z * s).toFixed(3)),
    Number(y.toFixed(3)),
    Number((-x * s + z * c).toFixed(3)),
  ];
}

/**
 * Synthesizes grounded `.VRM` human/robot simulation anchors for ANY chair, couch, loveseat,
 * sectional, recliner, bar stool, or park bench:
 * - Primary `sit_bone` on Seat 1,
 * - Additional `passenger_sit_bone` sockets for multi-seat couches, loveseats, sectionals & benches,
 * - Grounded `hand_grip_l`, `hand_grip_r`, `foot_rest_l`, `foot_rest_r`, and `look_target`.
 */
export function buildSeatingVrmAnchors(spec: SeatingAnchorSpec): VrmAnchor[] {
  const yaw = spec.swivelRad ?? 0;
  const anchors: VrmAnchor[] = [];
  const primary = spec.seatCenters[0] ?? { label: 'Primary Seat', x: 0, y: 0.45, z: 0.02 };

  spec.seatCenters.forEach((seat, idx) => {
    anchors.push({
      id: idx === 0 ? 'vrm_seat_primary' : `vrm_seat_${idx + 1}`,
      role: idx === 0 ? 'sit_bone' : 'passenger_sit_bone',
      position: rotateYPoint(seat.x, seat.y, seat.z, yaw),
      rotationEuler: [0, Number(yaw.toFixed(3)), 0],
    });
  });

  anchors.push(
    {
      id: 'vrm_hand_l',
      role: 'hand_grip_l',
      position: rotateYPoint(primary.x + spec.armHalfSpanX, spec.armY, spec.armZ, yaw),
      rotationEuler: [0, Number(yaw.toFixed(3)), 0],
    },
    {
      id: 'vrm_hand_r',
      role: 'hand_grip_r',
      position: rotateYPoint(primary.x - spec.armHalfSpanX, spec.armY, spec.armZ, yaw),
      rotationEuler: [0, Number(yaw.toFixed(3)), 0],
    },
    {
      id: 'vrm_foot_l',
      role: 'foot_rest_l',
      position: rotateYPoint(primary.x + 0.14, spec.footY, spec.footZ, yaw),
      rotationEuler: [0, Number(yaw.toFixed(3)), 0],
    },
    {
      id: 'vrm_foot_r',
      role: 'foot_rest_r',
      position: rotateYPoint(primary.x - 0.14, spec.footY, spec.footZ, yaw),
      rotationEuler: [0, Number(yaw.toFixed(3)), 0],
    },
    {
      id: 'vrm_look_target',
      role: 'look_target',
      position: rotateYPoint(primary.x, primary.y + 0.72, primary.z + 1.35, yaw),
      rotationEuler: [0, Number(yaw.toFixed(3)), 0],
    },
  );

  return anchors;
}

export interface SeatingPoseHudState {
  seatName: string;
  seatCount: number;
  articulation: SeatingArticulationKind;
  recline01: number;
  height01: number;
  swivelDeg: number;
  bedMode01: number;
  rockDeg: number;
  poseSummary: string;
}

/**
 * Pure deterministic interactive state machine for seating pose toggles
 * (Recline, Swivel, Sofa <-> Bed, Gas-Lift Height, Rocking, Reset).
 */
export class SeatingPoseSim {
  public readonly seatName: string;
  public readonly seatCount: number;
  public readonly articulation: SeatingArticulationKind;
  public recline01: number;
  public height01: number;
  public swivelDeg: number;
  public bedMode01: number;
  public rockDeg: number;

  constructor(options: {
    seatName: string;
    seatCount: number;
    articulation: SeatingArticulationKind;
    recline01?: number;
    height01?: number;
    swivelDeg?: number;
    bedMode01?: number;
    rockDeg?: number;
  }) {
    this.seatName = options.seatName;
    this.seatCount = Math.max(1, Math.round(options.seatCount));
    this.articulation = options.articulation;
    this.recline01 = THREE.MathUtils.clamp(options.recline01 ?? 0, 0, 1);
    this.height01 = THREE.MathUtils.clamp(options.height01 ?? 0.45, 0, 1);
    this.swivelDeg = ((options.swivelDeg ?? 0) % 360 + 360) % 360;
    this.bedMode01 = THREE.MathUtils.clamp(options.bedMode01 ?? 0, 0, 1);
    this.rockDeg = THREE.MathUtils.clamp(options.rockDeg ?? 0, -14, 14);
  }

  public applyAction(action: string): { changed: boolean; toast: string } {
    if (action === 'toggle_recline') {
      this.recline01 = this.recline01 < 0.5 ? 1.0 : 0.0;
      return {
        changed: true,
        toast: this.recline01 > 0.5 ? `${this.seatName} reclined to Zero-G lounge` : `${this.seatName} returned upright`,
      };
    }
    if (action === 'step_recline') {
      const next = this.recline01 < 0.35 ? 0.5 : this.recline01 < 0.85 ? 1.0 : 0.0;
      this.recline01 = next;
      return {
        changed: true,
        toast: `Recline set to ${Math.round(next * 100)}%`,
      };
    }
    if (action === 'spin_swivel') {
      this.swivelDeg = (this.swivelDeg + 45) % 360;
      return {
        changed: true,
        toast: `Swiveled seat to ${Math.round(this.swivelDeg)}°`,
      };
    }
    if (action === 'toggle_height') {
      this.height01 = this.height01 < 0.5 ? 1.0 : 0.1;
      const cm = Math.round((0.43 + this.height01 * 0.12) * 100);
      return {
        changed: true,
        toast: `Gas-lift seat height adjusted to ${cm} cm`,
      };
    }
    if (action === 'toggle_bed_mode') {
      this.bedMode01 = this.bedMode01 < 0.5 ? 1.0 : 0.0;
      return {
        changed: true,
        toast: this.bedMode01 > 0.5 ? 'Futon folded flat into Sleeper Bed' : 'Futon raised to Upright Sofa',
      };
    }
    if (action === 'toggle_rock') {
      this.rockDeg = this.rockDeg <= 0 ? 11 : -10;
      return {
        changed: true,
        toast: `Rocking chair pitched to ${this.rockDeg > 0 ? '+' : ''}${this.rockDeg}°`,
      };
    }
    if (action === 'reset_pose') {
      this.recline01 = 0;
      this.height01 = 0.45;
      this.swivelDeg = 0;
      this.bedMode01 = 0;
      this.rockDeg = 0;
      return { changed: true, toast: `${this.seatName} reset to neutral ergonomic pose` };
    }
    return { changed: false, toast: '' };
  }

  public getPoseSummary(): string {
    if (this.articulation === 'recliner') {
      const pct = Math.round(this.recline01 * 100);
      return pct >= 85 ? 'Zero-G Reclined (100%)' : pct <= 10 ? 'Upright Lounge (0%)' : `Reclined ${pct}%`;
    }
    if (this.articulation === 'office_ergo') {
      const cm = Math.round((0.43 + this.height01 * 0.12) * 100);
      return `Height ${cm}cm · Tilt ${Math.round(this.recline01 * 100)}% · ${Math.round(this.swivelDeg)}°`;
    }
    if (this.articulation === 'futon') {
      return this.bedMode01 >= 0.8 ? 'Flat Sleeper Bed' : this.bedMode01 <= 0.15 ? 'Upright Sofa' : `Folding ${Math.round(this.bedMode01 * 100)}%`;
    }
    if (this.articulation === 'rocker') {
      return `Rocker Pitch ${this.rockDeg >= 0 ? '+' : ''}${Math.round(this.rockDeg)}°`;
    }
    if (this.articulation === 'swivel_stool') {
      const cm = Math.round((0.64 + this.height01 * 0.14) * 100);
      return `Counter ${cm}cm · Swivel ${Math.round(this.swivelDeg)}°`;
    }
    return `${this.seatCount} VRM Human ${this.seatCount === 1 ? 'Seat' : 'Seats'} Grounded`;
  }

  public getSnapshot(): SeatingPoseHudState {
    return {
      seatName: this.seatName,
      seatCount: this.seatCount,
      articulation: this.articulation,
      recline01: this.recline01,
      height01: this.height01,
      swivelDeg: this.swivelDeg,
      bedMode01: this.bedMode01,
      rockDeg: this.rockDeg,
      poseSummary: this.getPoseSummary(),
    };
  }
}
