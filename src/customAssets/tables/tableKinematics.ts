import * as THREE from 'three';
import { VrmAnchor } from '../../types/recipe';

export type TableArticulationKind =
  | 'static'
  | 'standing_desk'
  | 'patio_umbrella'
  | 'extend_leaf'
  | 'nesting_spread'
  | 'folding_legs';

export interface StandingDeskPose {
  height01: number;
  deskHeightM: number;
  columnExtendM: number;
}

export interface UmbrellaCanopyPose {
  open01: number;
  canopyRadiusScale: number;
  ribSpreadAngleRad: number;
  runnerLiftM: number;
}

export interface DiningLeafPose {
  leaf01: number;
  extraWidthM: number;
  leafRiseM: number;
  leafVisible: boolean;
}

export interface NestingSpreadPose {
  spread01: number;
  subOffsetX: number;
  subOffsetZ: number;
  subRotYRad: number;
}

export interface FoldingTablePose {
  fold01: number;
  legFoldRad: number;
  tableTopY: number;
}

export function solveStandingDeskPose(height01: number): StandingDeskPose {
  const t = THREE.MathUtils.clamp(height01, 0, 1);
  return {
    height01: t,
    deskHeightM: THREE.MathUtils.lerp(0.72, 1.22, t),
    columnExtendM: t * 0.50,
  };
}

export function solveUmbrellaCanopyPose(open01: number): UmbrellaCanopyPose {
  const t = THREE.MathUtils.clamp(open01, 0, 1);
  return {
    open01: t,
    canopyRadiusScale: THREE.MathUtils.lerp(0.18, 1.0, t),
    ribSpreadAngleRad: THREE.MathUtils.lerp(1.36, 0.26, t),
    runnerLiftM: THREE.MathUtils.lerp(0.0, 0.42, t),
  };
}

export function solveDiningLeafPose(leaf01: number): DiningLeafPose {
  const t = THREE.MathUtils.clamp(leaf01, 0, 1);
  return {
    leaf01: t,
    extraWidthM: t * 0.54,
    leafRiseM: THREE.MathUtils.lerp(-0.08, 0.0, Math.min(1, t * 1.4)),
    leafVisible: t > 0.06,
  };
}

export function solveNestingSpreadPose(spread01: number): NestingSpreadPose {
  const t = THREE.MathUtils.clamp(spread01, 0, 1);
  return {
    spread01: t,
    subOffsetX: THREE.MathUtils.lerp(0.10, 0.54, t),
    subOffsetZ: THREE.MathUtils.lerp(0.06, 0.28, t),
    subRotYRad: t * 0.35,
  };
}

export function solveFoldingTablePose(fold01: number): FoldingTablePose {
  const t = THREE.MathUtils.clamp(fold01, 0, 1);
  return {
    fold01: t,
    legFoldRad: t * (Math.PI * 0.48),
    tableTopY: THREE.MathUtils.lerp(0.74, 0.14, t),
  };
}

/**
 * Generates deterministic VRM surface interaction & seating anchors for tables.
 * Picnic tables include grounded sit_bone + passenger_sit_bone sockets on their integrated benches!
 */
export function buildTableVrmAnchors(options: {
  topY: number;
  halfW: number;
  halfD: number;
  benchSeats?: Array<{ x: number; y: number; z: number; faceNegZ?: boolean }>;
}): VrmAnchor[] {
  const anchors: VrmAnchor[] = [
    {
      id: 'table_surface_center',
      role: 'look_target',
      position: [0, Number((options.topY + 0.02).toFixed(4)), 0],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'table_hand_rest_l',
      role: 'hand_grip_l',
      position: [
        Number((-Math.min(0.28, options.halfW * 0.55)).toFixed(4)),
        Number((options.topY + 0.015).toFixed(4)),
        Number((options.halfD * 0.68).toFixed(4)),
      ],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'table_hand_rest_r',
      role: 'hand_grip_r',
      position: [
        Number((Math.min(0.28, options.halfW * 0.55)).toFixed(4)),
        Number((options.topY + 0.015).toFixed(4)),
        Number((options.halfD * 0.68).toFixed(4)),
      ],
      rotationEuler: [0, 0, 0],
    },
  ];

  if (options.benchSeats && options.benchSeats.length > 0) {
    options.benchSeats.forEach((seat, idx) => {
      anchors.push({
        id: idx === 0 ? 'table_bench_sit_primary' : `table_bench_sit_${idx + 1}`,
        role: idx === 0 ? 'sit_bone' : 'passenger_sit_bone',
        position: [Number(seat.x.toFixed(4)), Number(seat.y.toFixed(4)), Number(seat.z.toFixed(4))],
        rotationEuler: [0, seat.faceNegZ ? Math.PI : 0, 0],
      });
    });
  }

  return anchors;
}

export interface TablePoseState {
  tableName: string;
  environment: 'Indoor' | 'Outdoor';
  articulation: TableArticulationKind;
  topHeightCm: number;
  widthCm: number;
  depthCm: number;
  seatCount: number;
  action01: number;
  poseSummary: string;
}

export function formatTablePoseSummary(state: {
  articulation: TableArticulationKind;
  topHeightCm: number;
  widthCm: number;
  depthCm: number;
  action01: number;
  seatCount: number;
}): string {
  if (state.articulation === 'standing_desk') {
    const mode = state.action01 >= 0.5 ? 'Standing' : 'Seated';
    return `${mode} · ${state.topHeightCm}cm (${state.widthCm}×${state.depthCm}cm)`;
  }
  if (state.articulation === 'patio_umbrella') {
    const pct = Math.round(state.action01 * 100);
    return pct >= 60 ? `Canopy Open (${pct}%) · ${state.topHeightCm}cm` : `Canopy Closed (${pct}%) · ${state.topHeightCm}cm`;
  }
  if (state.articulation === 'extend_leaf') {
    return state.action01 >= 0.45
      ? `Extended Leaf · ${state.widthCm}×${state.depthCm}cm`
      : `Compact Dining · ${state.widthCm}×${state.depthCm}cm`;
  }
  if (state.articulation === 'nesting_spread') {
    return state.action01 >= 0.45 ? 'Duo Spread Open' : 'Nested Compact';
  }
  if (state.articulation === 'folding_legs') {
    return state.action01 >= 0.5 ? 'Legs Folded Flat' : `Deployed · ${state.topHeightCm}cm`;
  }
  if (state.seatCount > 0) {
    return `${state.seatCount} Integrated VRM Seats · ${state.topHeightCm}cm`;
  }
  return `Top ${state.topHeightCm}cm · ${state.widthCm}×${state.depthCm}cm`;
}
