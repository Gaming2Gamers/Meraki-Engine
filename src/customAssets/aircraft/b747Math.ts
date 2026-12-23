/**
 * Pure TypeScript engineering dimensions, station lofts, airfoil sections & specs
 * for the Boeing 747-400 Jumbo Jet ("Queen of the Skies") in 1:18 museum/studio scale.
 *
 * Coordinate System:
 *   +Z = Nose Forward
 *   -Z = Tail Aft
 *   +Y = Up
 *   ±X = Wingspan (Right = +X, Left = -X)
 *   1.0 studio unit = 1.0 m (real 747-400 scaled by 1 / 18 so max extent ~3.93 m < 6.0 m Sanity Gate)
 */

export const B747_SCALE = 1 / 18;

export const B747_REAL_M = {
  length: 70.66,
  wingspan: 64.44,
  tailHeight: 19.41,
  fuselageWidth: 6.50,
  fuselageHeightLower: 6.20,
  humpCrownBoost: 2.35, // Iconic upper-deck crown above main cabin crown
  wingAreaM2: 541.16,
  cruiseMach: 0.855,
  maxRangeKm: 13450,
  mtowKg: 396890,
} as const;

export const B747_DIMS = {
  length: B747_REAL_M.length * B747_SCALE, // ~3.926 m
  wingspan: B747_REAL_M.wingspan * B747_SCALE, // ~3.580 m
  halfSpan: (B747_REAL_M.wingspan * B747_SCALE) * 0.5, // ~1.790 m
  halfLen: (B747_REAL_M.length * B747_SCALE) * 0.5, // ~1.963 m
  fuselageRadiusX: (B747_REAL_M.fuselageWidth * B747_SCALE) * 0.5, // ~0.1806 m
  fuselageRadiusY: (B747_REAL_M.fuselageHeightLower * B747_SCALE) * 0.5, // ~0.1722 m
  humpBoost: B747_REAL_M.humpCrownBoost * B747_SCALE, // ~0.1306 m
  bellyClearanceY: 0.148, // Distance from ground y=0 to fuselage belly centerline bottom when gear down
  fuselageCenterY: 0.148 + (B747_REAL_M.fuselageHeightLower * B747_SCALE) * 0.5, // ~0.320 m
  wingRootY: 0.215, // Low-wing carry-through box mount height
  wingRootLeZ: 0.72, // Wing root leading-edge Z
  wingRootChord: 0.76,
  wingTipChord: 0.165,
  wingSweepDeg: 37.5,
  wingDihedralDeg: 6.5,
  vTailBaseZ: -1.16,
  vTailTipZ: -1.88,
  vTailBaseY: 0.43,
  vTailTipY: 1.078,
  vTailRootChord: 0.68,
  vTailTipChord: 0.24,
  hTailRootZ: -1.42,
  hTailHalfSpan: 0.62,
  hTailSweepDeg: 36,
  hTailDihedralDeg: 7.0,
  hTailRootY: 0.34,
  hTailRootChord: 0.39,
  hTailTipChord: 0.13,
} as const;

export type B747VariantId = '747_400' | '747_8' | '747_200';
export type B747LiveryId = 'classic_pearl' | 'boeing_house' | 'obsidian_freighter' | 'vc25_royal';

export interface B747LiverySpec {
  id: B747LiveryId;
  label: string;
  upperHex: string;
  bellyHex: string;
  stripePrimaryHex: string;
  stripeAccentHex: string;
  tailHex: string;
  wingHex: string;
  nacelleHex: string;
  isCargo: boolean;
  metalness: number;
  roughness: number;
  registration: string;
  badgeText: string;
}

export const B747_LIVERIES: B747LiverySpec[] = [
  {
    id: 'classic_pearl',
    label: 'Classic Pearl Blue',
    upperHex: '#f2f4f7',
    bellyHex: '#b8c0ca',
    stripePrimaryHex: '#1254a1',
    stripeAccentHex: '#3fa2e0',
    tailHex: '#0e3f7d',
    wingHex: '#cfd6de',
    nacelleHex: '#e9edf2',
    isCargo: false,
    metalness: 0.14,
    roughness: 0.28,
    registration: 'N747MF',
    badgeText: 'MERAKI AIRLINES',
  },
  {
    id: 'boeing_house',
    label: 'Factory House 747-400',
    upperHex: '#f4f6f9',
    bellyHex: '#aeb7c2',
    stripePrimaryHex: '#c82333',
    stripeAccentHex: '#1b365d',
    tailHex: '#1b365d',
    wingHex: '#d2d8e0',
    nacelleHex: '#f0f3f7',
    isCargo: false,
    metalness: 0.16,
    roughness: 0.25,
    registration: 'N74700',
    badgeText: '747-400',
  },
  {
    id: 'obsidian_freighter',
    label: 'Obsidian 747-400F',
    upperHex: '#2c323d',
    bellyHex: '#1d222a',
    stripePrimaryHex: '#e59a38',
    stripeAccentHex: '#f4f6f9',
    tailHex: '#1a1f27',
    wingHex: '#464f5e',
    nacelleHex: '#323946',
    isCargo: true,
    metalness: 0.38,
    roughness: 0.34,
    registration: 'N747CG',
    badgeText: 'MERAKI CARGO',
  },
  {
    id: 'vc25_royal',
    label: 'Royal State Split',
    upperHex: '#f5f6f8',
    bellyHex: '#8ab4d8',
    stripePrimaryHex: '#0f3860',
    stripeAccentHex: '#d6a947',
    tailHex: '#f5f6f8',
    wingHex: '#d7dce3',
    nacelleHex: '#0f3860',
    isCargo: false,
    metalness: 0.2,
    roughness: 0.24,
    registration: '28000',
    badgeText: 'MERAKI STATE',
  },
];

export interface FuselageStation {
  /** Normalized longitudinal position: 0 = tail tip (-halfLen), 1 = nose tip (+halfLen) */
  t: number;
  z: number;
  /** Half-width in meters (studio scale) */
  rx: number;
  /** Lower-lobe half-height below midline */
  ryBottom: number;
  /** Upper-lobe half-height above midline (includes the iconic 747 double-deck hump!) */
  ryTop: number;
  /** Vertical center shift (tail sweeps upward smoothly for rotation clearance!) */
  cy: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const u = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return u * u * (3 - 2 * u);
}

/**
 * Evaluates a cross-sectional fuselage station at normalized `t ∈ [0, 1]`
 * (`0` = tail cone tip, `1` = nose radome tip).
 * Captures the exact unmistakable Boeing 747 double-deck silhouette:
 *  - Rounded elliptical nose radome curving into the cockpit eyebrow forehead
 *  - Prominent raised upper-deck crown running from t ≈ 0.90 back to t ≈ 0.56 (or 0.44 on 747-8!)
 *  - Constant-section cylindrical cabin mid-body
 *  - Swept-up tail cone providing Vmu rotation clearance on takeoff
 */
export function sampleB747FuselageStation(t: number, variant: B747VariantId = '747_400'): FuselageStation {
  const clamped = Math.max(0, Math.min(1, t));
  const halfLen = B747_DIMS.halfLen * (variant === '747_8' ? 1.04 : 1.0);
  const z = -halfLen + clamped * (halfLen * 2);

  const rxMax = B747_DIMS.fuselageRadiusX;
  const ryMax = B747_DIMS.fuselageRadiusY;
  const baseCy = B747_DIMS.fuselageCenterY;

  // Planform width taper (rounded bulbous Boeing 747 nose ogive + aft tail cone)
  let widthScale = 1.0;
  if (clamped > 0.875) {
    const u = (1.0 - clamped) / (1.0 - 0.875);
    widthScale = Math.pow(Math.max(0.02, u), 0.38);
  } else if (clamped < 0.28) {
    const u = clamped / 0.28;
    widthScale = 0.09 + 0.91 * Math.pow(Math.max(0, u), 0.68);
  }

  // Lower-lobe height taper + tail upsweep for takeoff rotation angle
  let bottomScale = widthScale;
  let cy = baseCy;
  if (clamped < 0.30) {
    const u = 1.0 - clamped / 0.30;
    cy += u * u * 0.145; // Tail cone sweeps upward toward APU exhaust
    bottomScale = Math.min(bottomScale, 0.10 + 0.90 * Math.pow(1 - u, 0.72));
  } else if (clamped > 0.90) {
    const u = (1.0 - clamped) / 0.10;
    cy -= (1 - Math.pow(u, 0.48)) * 0.028; // Gentle rounded nose radome droop
  }

  // Upper-deck iconic Boeing 747 hump profile!
  const humpBackStart = variant === '747_200' ? 0.64 : variant === '747_8' ? 0.44 : 0.53;
  const humpBackEnd = variant === '747_200' ? 0.75 : variant === '747_8' ? 0.62 : 0.68;
  const humpRise = smoothstep(0.845, 0.925, clamped);
  const humpFall = 1.0 - smoothstep(humpBackStart, humpBackEnd, clamped);
  const humpMask = (1.0 - humpRise) * (1.0 - humpFall);
  const noseUpperCap = clamped > 0.89 ? Math.pow(Math.max(0.02, (1 - clamped) / 0.11), 0.42) : 1.0;

  const rx = Math.max(0.012, rxMax * widthScale);
  const ryBottom = Math.max(0.012, ryMax * bottomScale);

  // Subtle forehead lift right over the cockpit windows (t ∈ [0.85..0.93])
  const foreheadBump = smoothstep(0.84, 0.885, clamped) * (1.0 - smoothstep(0.915, 0.96, clamped));
  const boost = (humpMask * B747_DIMS.humpBoost + foreheadBump * 0.032) * widthScale;

  // Tailcone top stays near top of fuselage streamline
  const topScale = clamped < 0.28 ? 0.10 + 0.90 * Math.pow(clamped / 0.28, 0.62) : noseUpperCap;
  const ryTop = Math.max(0.012, ryMax * topScale + boost);

  return { t: clamped, z, rx, ryBottom, ryTop, cy };
}

/**
 * Generates a normalized 2D airfoil section `[u_chord, v_thick]` around the closed profile:
 *   `u = 0` at leading edge, `u = 1` at trailing edge.
 *   Order runs trailing-edge upper -> leading edge -> trailing-edge lower (CCW in (u, v)).
 */
export function sampleAirfoilSection(
  thicknessRatio: number,
  camber: number,
  pointsPerSurface = 10,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const p = 0.36; // Max camber location for supercritical transport airfoil

  const yt = (x: number) =>
    5 *
    thicknessRatio *
    (0.2969 * Math.sqrt(Math.max(0, x)) -
      0.126 * x -
      0.3516 * x * x +
      0.2843 * x * x * x -
      0.1036 * x * x * x * x);

  const yc = (x: number) => {
    if (camber === 0) return 0;
    if (x < p) return (camber / (p * p)) * (2 * p * x - x * x);
    return (camber / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x);
  };

  // Upper surface: TE -> LE (cosine clustered near LE for razor-smooth nose radius)
  for (let i = 0; i <= pointsPerSurface; i++) {
    const beta = (i / pointsPerSurface) * Math.PI;
    const x = 0.5 * (1 + Math.cos(beta));
    pts.push([x, yc(x) + yt(x)]);
  }
  // Lower surface: LE (skip duplicate) -> TE
  for (let i = 1; i <= pointsPerSurface; i++) {
    const beta = (i / pointsPerSurface) * Math.PI;
    const x = 0.5 * (1 - Math.cos(beta));
    pts.push([x, yc(x) - yt(x)]);
  }
  return pts;
}

/**
 * Computes deterministic engine nacelle mount coordinates under the swept wings
 * (positive side `sx = +1`, mirror `sx = -1`).
 */
export interface B747EngineMount {
  id: string;
  side: -1 | 1;
  position: [number, number, number]; // Center of fan cowl face
  radius: number;
  length: number;
  pylonTopY: number;
  pylonTopZ: number;
}

export function getB747EngineMounts(variant: B747VariantId = '747_400'): B747EngineMount[] {
  const sweepRad = (B747_DIMS.wingSweepDeg * Math.PI) / 180;
  const dihRad = (B747_DIMS.wingDihedralDeg * Math.PI) / 180;
  const isDash8 = variant === '747_8';

  const inboardFrac = 0.345;
  const outboardFrac = 0.635;
  const rIn = isDash8 ? 0.088 : 0.079;
  const rOut = isDash8 ? 0.088 : 0.079;
  const len = isDash8 ? 0.315 : 0.285;

  const mounts: B747EngineMount[] = [];
  for (const side of [-1, 1] as const) {
    const xIn = side * B747_DIMS.halfSpan * inboardFrac;
    const xOut = side * B747_DIMS.halfSpan * outboardFrac;

    const yWingIn = B747_DIMS.wingRootY + Math.abs(xIn) * Math.tan(dihRad);
    const zLeIn = B747_DIMS.wingRootLeZ - Math.abs(xIn) * Math.tan(sweepRad);
    const yWingOut = B747_DIMS.wingRootY + Math.abs(xOut) * Math.tan(dihRad);
    const zLeOut = B747_DIMS.wingRootLeZ - Math.abs(xOut) * Math.tan(sweepRad);

    mounts.push({
      id: side === -1 ? 'eng_1_l_out' : 'eng_4_r_out',
      side,
      position: [xOut, yWingOut - rOut * 1.18, zLeOut + 0.055],
      radius: rOut,
      length: len,
      pylonTopY: yWingOut + 0.005,
      pylonTopZ: zLeOut - 0.14,
    });
    mounts.push({
      id: side === -1 ? 'eng_2_l_in' : 'eng_3_r_in',
      side,
      position: [xIn, yWingIn - rIn * 1.24, zLeIn + 0.08],
      radius: rIn,
      length: len * 1.04,
      pylonTopY: yWingIn + 0.01,
      pylonTopZ: zLeIn - 0.16,
    });
  }
  return mounts;
}

export function getB747LandingGearSpecs() {
  const wheelR = 0.036;
  return {
    wheelRadius: wheelR,
    wheelWidth: 0.022,
    noseGear: {
      x: 0,
      z: 1.46,
      pivotY: 0.165,
      strutLen: 0.165 - wheelR,
      wheelOffsetsX: [-0.024, 0.024],
    },
    wingBogies: [-0.295, 0.295].map((x) => ({
      x,
      z: -0.02,
      pivotY: 0.195,
      strutLen: 0.195 - wheelR,
    })),
    bodyBogies: [-0.115, 0.115].map((x) => ({
      x,
      z: -0.22,
      pivotY: 0.18,
      strutLen: 0.18 - wheelR,
    })),
    bogieWheelOffsets: [
      [-0.028, 0.044],
      [0.028, 0.044],
      [-0.028, -0.044],
      [0.028, -0.044],
    ] as Array<[number, number]>,
  };
}

export type B747ShellMode = 'solid' | 'xray' | 'cutaway';

export interface B747CameraPreset {
  id: string;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}

/**
 * 1:1 real-world meter camera viewpoints (world Y=0 at tarmac after grounding)
 * so users can inspect the exterior, stand right at the open L1 door beside a 1.7m VRM,
 * or step straight into the flight deck, upper-deck business lounge, or main-deck cabin.
 */
export const B747_CAMERA_VIEWS: B747CameraPreset[] = [
  { id: 'exterior', label: 'Exterior', pos: [58, 30, 68], target: [0, 7.2, 0] },
  { id: 'door_l1', label: 'Door L1', pos: [-9.2, 6.25, 20.6], target: [0.4, 5.75, 25.4] },
  { id: 'cockpit', label: 'Cockpit', pos: [-0.25, 9.75, 22.85], target: [0.0, 8.95, 26.8] },
  { id: 'upper_deck', label: 'Upper Deck', pos: [-0.6, 9.65, 13.0], target: [0.0, 8.9, 22.0] },
  { id: 'main_cabin', label: 'Main Cabin', pos: [-1.1, 6.9, -4.5], target: [0.0, 5.9, 14.5] },
  { id: 'engines', label: 'Engines', pos: [-26.0, 5.2, 16.5], target: [-15.5, 3.8, 2.0] },
];

export interface B747Telemetry {
  n1Pct: number;
  egtC: number;
  thrustKn: number;
  cruiseMach: number;
  seatCount: number;
}

export function computeB747Telemetry(
  variant: B747VariantId,
  throttlePct: number,
  isCargo: boolean,
  reversersDeployed: boolean,
): B747Telemetry {
  const t = Math.max(0, Math.min(1, throttlePct / 100));
  const maxPerEngineKn = variant === '747_8' ? 295.8 : variant === '747_200' ? 236.0 : 281.6;
  const n1Pct = Number((18.5 + t * 83.2).toFixed(1));
  const egtC = Math.round(395 + t * 525 + (reversersDeployed ? 35 : 0));
  const revFactor = reversersDeployed ? -0.45 : 1.0;
  const thrustKn = Number((maxPerEngineKn * 4 * Math.pow(t, 1.35) * revFactor).toFixed(0));
  const cruiseMach = variant === '747_8' ? 0.86 : variant === '747_200' ? 0.84 : 0.855;
  const seatCount = isCargo ? 6 : variant === '747_8' ? 467 : variant === '747_200' ? 366 : 416;
  return { n1Pct, egtC, thrustKn, cruiseMach, seatCount };
}

export function createInitialB747OpsState(opts: {
  variant: B747VariantId;
  gearDeploy: number;
  flapsDeg: number;
  throttlePct: number;
  shellMode?: B747ShellMode;
}) {
  return {
    gearDeploy01: opts.gearDeploy,
    targetGearDeploy01: opts.gearDeploy,
    flapsDeg: opts.flapsDeg,
    targetFlapsDeg: opts.flapsDeg,
    spoilersDeployed: false,
    reversersDeployed: false,
    throttlePct: opts.throttlePct,
    doorL1Open: false,
    doorL2Open: false,
    doorUpperOpen: false,
    cargoOpen: false,
    cabinLightsOn: true,
    navLightsOn: true,
    shellMode: (opts.shellMode ?? 'solid') as B747ShellMode,
    activeView: 'exterior',
    lastEvent: 'Pre-flight ready · open L1 door or enter cockpit',
  };
}

