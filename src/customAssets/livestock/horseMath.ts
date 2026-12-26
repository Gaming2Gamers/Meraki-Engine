/**
 * Pure equine anatomy, breed conformation & coat palettes, 2-bone analytical
 * law-of-cosines leg IK solver, 6-mode gait kinematics, and VRM 1.0 rider mount
 * metrics for `livestock_horse_v1`.
 */

export type HorseBreedId =
  | 'bay_thoroughbred'
  | 'dapple_gray'
  | 'palomino_quarter'
  | 'black_arabian'
  | 'chestnut_clydesdale';

export type HorseGaitId = 'idle' | 'walk' | 'trot' | 'canter' | 'gallop' | 'rear';

export interface HorseBreedSpec {
  id: HorseBreedId;
  label: string;
  shortLabel: string;
  coatHex: string;
  shadeHex: string;
  dappleHex: string;
  pointsHex: string;
  maneHex: string;
  muzzleHex: string;
  hoofHex: string;
  saddleHex: string;
  blanketHex: string;
  padTrimHex: string;
  metalHex: string;
  blaze: boolean;
  stockings: boolean;
  feathering: boolean;
  westernHorn: boolean;
  scaleY: number;
  bulkX: number;
  neckArch: number;
  /** Concave Arabian dish (<0), straight (0), or noble Roman convex (>0) nasal profile in meters. */
  headDish: number;
  /** Dorsal neck crest muscularity multiplier. */
  crestFullness: number;
  /** Hindquarter/croup musculature multiplier. */
  croupPower: number;
  /** Cannon & pastern bone thickness multiplier. */
  legSlenderness: number;
  /** Resting tail-dock elevation bias in radians (high-flagged for Arabian). */
  tailCarriage: number;
  weightKg: number;
  heightHands: number;
  topSpeedKmh: number;
  originNote: string;
}

export const HORSE_BREED_ORDER: HorseBreedId[] = [
  'bay_thoroughbred',
  'dapple_gray',
  'palomino_quarter',
  'black_arabian',
  'chestnut_clydesdale',
];

export const HORSE_GAIT_ORDER: HorseGaitId[] = [
  'idle',
  'walk',
  'trot',
  'canter',
  'gallop',
  'rear',
];

export const HORSE_GAIT_LABELS: Record<HorseGaitId, { label: string; speedKmh: number; strideHz: number }> = {
  idle: { label: 'Idle', speedKmh: 0, strideHz: 0.45 },
  walk: { label: 'Walk', speedKmh: 6.4, strideHz: 0.92 },
  trot: { label: 'Trot', speedKmh: 15.2, strideHz: 1.55 },
  canter: { label: 'Canter', speedKmh: 26.5, strideHz: 1.95 },
  gallop: { label: 'Gallop', speedKmh: 58.0, strideHz: 2.55 },
  rear: { label: 'Rear', speedKmh: 0, strideHz: 0.72 },
};

export const HORSE_BREEDS: Record<HorseBreedId, HorseBreedSpec> = {
  bay_thoroughbred: {
    id: 'bay_thoroughbred',
    label: 'Bay Thoroughbred',
    shortLabel: 'Bay',
    coatHex: '#844422',
    shadeHex: '#4a210f',
    dappleHex: '#9d5830',
    pointsHex: '#181413',
    maneHex: '#141111',
    muzzleHex: '#281e1b',
    hoofHex: '#25201e',
    saddleHex: '#522915',
    blanketHex: '#1b365d',
    padTrimHex: '#d9b56a',
    metalHex: '#dce1e8',
    blaze: true,
    stockings: false,
    feathering: false,
    westernHorn: false,
    scaleY: 1.0,
    bulkX: 0.96,
    neckArch: 1.02,
    headDish: 0.0,
    crestFullness: 1.0,
    croupPower: 1.02,
    legSlenderness: 0.94,
    tailCarriage: 0.06,
    weightKg: 515,
    heightHands: 16.1,
    topSpeedKmh: 69,
    originNote: 'Athletic bay Thoroughbred with black points, satin racing sheen, and English eventing saddle.',
  },
  dapple_gray: {
    id: 'dapple_gray',
    label: 'Dapple Gray Andalusian',
    shortLabel: 'Dapple Gray',
    coatHex: '#c9cfd6',
    shadeHex: '#7d8590',
    dappleHex: '#f1f4f7',
    pointsHex: '#636a73',
    maneHex: '#eaedf2',
    muzzleHex: '#3f444c',
    hoofHex: '#383635',
    saddleHex: '#2b211c',
    blanketHex: '#6f1d32',
    padTrimHex: '#e2c174',
    metalHex: '#e2c276',
    blaze: false,
    stockings: false,
    feathering: false,
    westernHorn: false,
    scaleY: 0.99,
    bulkX: 1.07,
    neckArch: 1.18,
    headDish: 0.013,
    crestFullness: 1.28,
    croupPower: 1.1,
    legSlenderness: 1.02,
    tailCarriage: 0.14,
    weightKg: 540,
    heightHands: 15.3,
    topSpeedKmh: 56,
    originNote: 'Classical Iberian baroque stallion featuring silver dappled rings, high crest arch, and flowing white mane.',
  },
  palomino_quarter: {
    id: 'palomino_quarter',
    label: 'Palomino Quarter Horse',
    shortLabel: 'Palomino',
    coatHex: '#d5a050',
    shadeHex: '#996624',
    dappleHex: '#ecc985',
    pointsHex: '#b47f36',
    maneHex: '#f5efe0',
    muzzleHex: '#46372c',
    hoofHex: '#594836',
    saddleHex: '#733e1c',
    blanketHex: '#1d6c68',
    padTrimHex: '#efe2c8',
    metalHex: '#d9a74e',
    blaze: true,
    stockings: true,
    feathering: false,
    westernHorn: true,
    scaleY: 0.96,
    bulkX: 1.11,
    neckArch: 0.92,
    headDish: 0.0,
    crestFullness: 0.98,
    croupPower: 1.18,
    legSlenderness: 1.04,
    tailCarriage: 0.03,
    weightKg: 525,
    heightHands: 15.1,
    topSpeedKmh: 71,
    originNote: 'Golden-coat American Quarter Horse equipped with a horned Western ranch saddle and turquoise blanket.',
  },
  black_arabian: {
    id: 'black_arabian',
    label: 'Black Arabian',
    shortLabel: 'Black',
    coatHex: '#1a1c21',
    shadeHex: '#0c0d11',
    dappleHex: '#2c313b',
    pointsHex: '#101115',
    maneHex: '#0e0f12',
    muzzleHex: '#181a1e',
    hoofHex: '#1b1a1b',
    saddleHex: '#5c1f1a',
    blanketHex: '#8d2024',
    padTrimHex: '#e6c36c',
    metalHex: '#e4c167',
    blaze: false,
    stockings: false,
    feathering: false,
    westernHorn: false,
    scaleY: 0.95,
    bulkX: 0.9,
    neckArch: 1.28,
    headDish: -0.016,
    crestFullness: 1.12,
    croupPower: 0.94,
    legSlenderness: 0.89,
    tailCarriage: 0.28,
    weightKg: 435,
    heightHands: 15.0,
    topSpeedKmh: 64,
    originNote: 'Refined obsidian Arabian endurance mount with dished profile, dramatic arched neck, and high-flagged tail.',
  },
  chestnut_clydesdale: {
    id: 'chestnut_clydesdale',
    label: 'Chestnut Clydesdale',
    shortLabel: 'Clydesdale',
    coatHex: '#944522',
    shadeHex: '#5d2710',
    dappleHex: '#b85f35',
    pointsHex: '#f1ede6',
    maneHex: '#894320',
    muzzleHex: '#e9ded2',
    hoofHex: '#483d33',
    saddleHex: '#402314',
    blanketHex: '#1f4d38',
    padTrimHex: '#e5ca82',
    metalHex: '#dbb668',
    blaze: true,
    stockings: true,
    feathering: true,
    westernHorn: false,
    scaleY: 1.06,
    bulkX: 1.2,
    neckArch: 1.06,
    headDish: 0.01,
    crestFullness: 1.18,
    croupPower: 1.16,
    legSlenderness: 1.28,
    tailCarriage: 0.0,
    weightKg: 820,
    heightHands: 17.2,
    topSpeedKmh: 44,
    originNote: 'Heavy Scottish draft horse with towering stature, bold white blaze, four white stockings, and feathered fetlocks.',
  },
};

/** Canonical meter-scale equine anatomy anchors (1.0 unit = 1.0 m, +Z forward, grounded y = 0). */
export const HORSE_ANATOMY_METRICS = {
  withersY: 1.56,
  saddleSeatY: 1.505,
  saddleSeatZ: 0.01,
  bodyCenterY: 1.18,
  neckBaseY: 1.24,
  neckBaseZ: 0.43,
  pollOffsetY: 0.59,
  pollOffsetZ: 0.45,
  tailDockY: 1.385,
  tailDockZ: -0.71,
  foreHipX: 0.175,
  foreHipY: 1.07,
  foreHipZ: 0.41,
  hindHipX: 0.18,
  hindHipY: 1.11,
  hindHipZ: -0.49,
  foreUpperLen: 0.47,
  foreLowerLen: 0.46,
  hindUpperLen: 0.53,
  hindLowerLen: 0.47,
  fetlockRestY: 0.155,
  hoofHeight: 0.088,
} as const;

export interface HorseLegIkSolution {
  /** Pitch around local X for upper segment (shoulder/hip pivot). */
  upperPitchRad: number;
  /** Pitch around local X for lower segment (knee/hock pivot, relative to upper). */
  lowerPitchRad: number;
  /** Pitch around local X for pastern/hoof compensation so sole stays flat on ground. */
  hoofPitchRad: number;
  /** Computed mid-joint (knee/hock) position in leg-local YZ plane. */
  jointY: number;
  jointZ: number;
  /** Clamped ankle target actually reached in leg-local YZ plane. */
  ankleY: number;
  ankleZ: number;
  /** Exact reach ratio (0..1) relative to max leg extension. */
  reachRatio: number;
}

/**
 * Pure analytical 2-bone law-of-cosines IK solver in the equine sagittal (Y, Z) plane.
 * Origin `(0, 0)` is the hip/shoulder pivot; `-Y` is straight down, `+Z` is forward.
 * `bendDir = -1` places the hock joint behind (-Z); `+1` places the knee forward (+Z).
 */
export function solveHorseLegIk(
  targetY: number,
  targetZ: number,
  upperLen: number,
  lowerLen: number,
  bendDir: 1 | -1,
): HorseLegIkSolution {
  const maxReach = Math.max(0.05, upperLen + lowerLen - 0.004);
  const minReach = Math.abs(upperLen - lowerLen) + 0.04;
  const rawDist = Math.hypot(targetY, targetZ);
  const dist = Math.min(maxReach, Math.max(minReach, rawDist));

  // Direction angle measured from straight down (-Y) toward forward (+Z).
  const dirAngle = Math.atan2(targetZ, -targetY);
  const ankleY = -Math.cos(dirAngle) * dist;
  const ankleZ = Math.sin(dirAngle) * dist;

  const cosUpper = Math.max(
    -1,
    Math.min(1, (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist)),
  );
  const cosInternal = Math.max(
    -1,
    Math.min(1, (upperLen * upperLen + lowerLen * lowerLen - dist * dist) / (2 * upperLen * lowerLen)),
  );

  const upperOffset = Math.acos(cosUpper) * bendDir;
  const upperWorldAngle = dirAngle + upperOffset; // measured from -Y toward +Z

  const jointY = -Math.cos(upperWorldAngle) * upperLen;
  const jointZ = Math.sin(upperWorldAngle) * upperLen;

  const lowerWorldAngle = Math.atan2(ankleZ - jointZ, -(ankleY - jointY));
  const lowerRelAngle = lowerWorldAngle - upperWorldAngle;

  // In Three.js right-handed coordinates (+X left, +Y up, +Z forward):
  // A positive rotation.x sends (0, -1, 0) -> (0, -cos(a), -sin(a)) (backward, -Z).
  // So angle measured toward +Z maps to negative rotation.x.
  const upperPitchRad = -upperWorldAngle;
  const lowerPitchRad = -lowerRelAngle;
  const hoofPitchRad = -(upperPitchRad + lowerPitchRad);

  void cosInternal;

  return {
    upperPitchRad,
    lowerPitchRad,
    hoofPitchRad,
    jointY,
    jointZ,
    ankleY,
    ankleZ,
    reachRatio: dist / maxReach,
  };
}

export interface HorseGaitSample {
  /** Whole-body vertical bob in meters. */
  bodyBobY: number;
  /** Whole-body pitch around +X (negative lifts chest/front upward, e.g. rearing). */
  bodyPitchRad: number;
  /** Neck pitch relative to body (+ lifts backward/up, - lowers head forward). */
  neckPitchRad: number;
  /** Head pitch relative to neck. */
  headPitchRad: number;
  /** Tail elevation pitch relative to body. */
  tailLiftRad: number;
  /** Ear flick angle in radians. */
  earFlickRad: number;
  /** Per-leg IK ankle targets [FL, FR, RL, RR] in leg-local coordinates relative to hip/shoulder. */
  legTargets: Array<{ y: number; z: number; hoofLiftAngleRad: number }>;
}

const GAIT_PHASE_OFFSETS: Record<HorseGaitId, [number, number, number, number]> = {
  // [FL, FR, RL, RR]
  idle: [0, 0.5, 0.25, 0.75],
  walk: [0.0, 0.5, 0.75, 0.25], // 4-beat lateral sequence
  trot: [0.0, 0.5, 0.5, 0.0], // 2-beat diagonal pairs
  canter: [0.55, 0.3, 0.0, 0.3], // 3-beat asymmetric lead
  gallop: [0.42, 0.28, 0.0, 0.14], // 4-beat rotary suspension
  rear: [0.0, 0.08, 0.0, 0.0],
};

/**
 * Evaluates a continuous, smooth 6-mode equine gait pose at time `tSec`.
 * Every ground-stance phase holds the hoof near `y = fetlockRestY` so hooves never float or sink.
 */
export function sampleHorseGaitPose(gait: HorseGaitId, tSec: number): HorseGaitSample {
  const m = HORSE_ANATOMY_METRICS;
  const spec = HORSE_GAIT_LABELS[gait];
  const phaseBase = tSec * spec.strideHz;
  const offsets = GAIT_PHASE_OFFSETS[gait];

  const foreRestY = -(m.foreHipY - m.fetlockRestY); // -0.915 m
  const hindRestY = -(m.hindHipY - m.fetlockRestY); // -0.955 m

  if (gait === 'idle') {
    const breath = Math.sin(phaseBase * Math.PI * 2);
    const nod = Math.sin(tSec * 1.05) * 0.035;
    const swish = Math.sin(tSec * 2.1) * 0.07;
    return {
      bodyBobY: breath * 0.007,
      bodyPitchRad: breath * 0.005,
      neckPitchRad: nod,
      headPitchRad: -nod * 0.65 + Math.sin(tSec * 0.72) * 0.025,
      tailLiftRad: 0.1 + swish,
      earFlickRad: Math.sin(tSec * 3.1) * 0.09,
      legTargets: [
        { y: foreRestY - breath * 0.007, z: 0.015, hoofLiftAngleRad: 0 },
        { y: foreRestY - breath * 0.007, z: -0.01, hoofLiftAngleRad: 0 },
        { y: hindRestY - breath * 0.007, z: -0.055, hoofLiftAngleRad: 0 },
        { y: hindRestY - breath * 0.007, z: -0.03, hoofLiftAngleRad: 0 },
      ],
    };
  }

  if (gait === 'rear') {
    // Heroic rearing rise & hover: transform world-vertical hind leg stance into pitched body-local coordinates
    // so hind legs stand straight & powerful on the ground (never folding forward!) while forelegs tuck skyward.
    const rise = 0.76 + 0.24 * Math.sin(tSec * 2.0);
    const paw = Math.sin(tSec * 6.0);
    const bodyPitchRad = -0.38 * rise;
    const bodyBobY = 0.09 * rise;
    // World down (0, -dist, 0) rotated into bodyPivot by -bodyPitchRad (+0.38*rise around +X):
    // y_local = -dist * cos(a), z_local = -dist * sin(a)  (negative Z = straight down beneath croup!)
    const rearPitch = -bodyPitchRad;
    const hindDist = 0.90;
    const hindLocalY = -hindDist * Math.cos(rearPitch);
    const hindLocalZ = -hindDist * Math.sin(rearPitch);
    return {
      bodyBobY,
      bodyPitchRad,
      neckPitchRad: 0.18 * rise + Math.sin(tSec * 3.0) * 0.04,
      headPitchRad: 0.34 * rise,
      tailLiftRad: 0.28 * rise + Math.sin(tSec * 4.4) * 0.08,
      earFlickRad: -0.18 * rise,
      legTargets: [
        { y: foreRestY + 0.34 * rise + paw * 0.05, z: 0.22 + Math.cos(tSec * 6.0) * 0.07, hoofLiftAngleRad: 0.72 * rise },
        { y: foreRestY + 0.40 * rise - paw * 0.05, z: 0.27 - Math.cos(tSec * 6.0) * 0.07, hoofLiftAngleRad: 0.84 * rise },
        { y: hindLocalY, z: hindLocalZ + 0.03, hoofLiftAngleRad: 0 },
        { y: hindLocalY, z: hindLocalZ - 0.03, hoofLiftAngleRad: 0 },
      ],
    };
  }

  const foreStrideLen =
    gait === 'walk' ? 0.24 : gait === 'trot' ? 0.36 : gait === 'canter' ? 0.44 : 0.52;
  const hindStrideLen =
    gait === 'walk' ? 0.22 : gait === 'trot' ? 0.32 : gait === 'canter' ? 0.38 : 0.44;
  const foreLiftAmp =
    gait === 'walk' ? 0.12 : gait === 'trot' ? 0.20 : gait === 'canter' ? 0.24 : 0.28;
  const hindLiftAmp =
    gait === 'walk' ? 0.09 : gait === 'trot' ? 0.14 : gait === 'canter' ? 0.16 : 0.19;
  const bobAmp =
    gait === 'walk' ? 0.015 : gait === 'trot' ? 0.040 : gait === 'canter' ? 0.055 : 0.068;
  const pitchAmp =
    gait === 'walk' ? 0.020 : gait === 'trot' ? 0.032 : gait === 'canter' ? 0.095 : 0.135;
  const tailBase =
    gait === 'walk' ? 0.2 : gait === 'trot' ? 0.36 : gait === 'canter' ? 0.50 : 0.62;

  const legTargets = offsets.map((off, idx) => {
    const isFore = idx < 2;
    const u = (phaseBase + off) % 1;
    const strideLen = isFore ? foreStrideLen : hindStrideLen;
    const liftAmp = isFore ? foreLiftAmp : hindLiftAmp;
    // Swing phase: u in [0, 0.45], Stance phase: u in [0.45, 1.0]
    let zOff: number;
    let yLift: number;
    let hoofLiftAngleRad = 0;
    if (u < 0.45) {
      const s = u / 0.45;
      const smoothS = 0.5 - 0.5 * Math.cos(s * Math.PI);
      zOff = -strideLen * 0.5 + strideLen * smoothS;
      yLift = Math.pow(Math.sin(s * Math.PI), 0.9) * liftAmp;
      hoofLiftAngleRad = Math.sin(s * Math.PI) * 0.52;
    } else {
      const s = (u - 0.45) / 0.55;
      zOff = strideLen * 0.5 - strideLen * s;
      yLift = 0;
      hoofLiftAngleRad = 0;
    }
    const baseRestY = isFore ? foreRestY : hindRestY;
    // Hind legs bias cleanly back (-0.11m) so hocks stay powerfully angled and never fold forward under the belly
    const baseBiasZ = isFore ? 0.03 : -0.11;
    return {
      y: baseRestY + yLift,
      z: baseBiasZ + zOff,
      hoofLiftAngleRad,
    };
  });

  const cycleRad = phaseBase * Math.PI * 2;
  const bodyBobY = Math.sin(cycleRad * (gait === 'trot' ? 2 : 1)) * bobAmp + bobAmp * 0.28;
  const bodyPitchRad = Math.cos(cycleRad) * pitchAmp;
  const neckPitchRad = -Math.sin(cycleRad) * (gait === 'gallop' ? 0.18 : 0.07) + (gait === 'gallop' ? -0.14 : 0);
  const headPitchRad = Math.sin(cycleRad + 0.45) * 0.07 + (gait === 'gallop' ? 0.12 : 0);

  return {
    bodyBobY,
    bodyPitchRad,
    neckPitchRad,
    headPitchRad,
    tailLiftRad: tailBase + Math.sin(cycleRad * 2) * 0.12,
    earFlickRad: Math.sin(tSec * 4.2) * 0.055,
    legTargets,
  };
}

/** C1 cubic smoothstep clamped to [0, 1]. */
export function smoothstep01(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-8) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** C2 quintic smootherstep clamped to [0, 1] for zero-crease anatomical sculpting. */
export function smootherstep01(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-8) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export interface NeckPoseTargets {
  /** -1 = long outstretched extension, 0 = natural carriage, +1 = collected dressage arch. */
  flexion: number;
  /** -1 = lateral bend left (+X), 0 = straight, +1 = lateral bend right (-X). */
  lateralBend: number;
  /** 0..1 overall neuromuscular effort driven by gait intensity & rearing. */
  exertion: number;
  /** -1..+1 left forelimb shoulder drive driving left brachiocephalicus bulge. */
  foreDriveL: number;
  /** -1..+1 right forelimb shoulder drive driving right brachiocephalicus bulge. */
  foreDriveR: number;
  /** 0..1 respiratory / vocal effort pulse (whinny, gallop breathing). */
  breathPulse: number;
}

export interface NeckPhysicsState {
  flexion: number;
  flexionVel: number;
  lateralBend: number;
  lateralBendVel: number;
  exertion: number;
  exertionVel: number;
  foreDriveL: number;
  foreDriveR: number;
  breathPulse: number;
  /** Derived 0..1 skin tension metric across nuchal/jugular fascia. */
  skinTension01: number;
  /** Derived 0..1 peak splenius + brachiocephalicus muscle bulge intensity. */
  muscleBulge01: number;
}

export function createNeckPhysicsState(initialFlexion = 0, initialBend = 0): NeckPhysicsState {
  const f = Math.max(-1, Math.min(1, initialFlexion));
  const b = Math.max(-1, Math.min(1, initialBend));
  const skinTension01 = Math.min(1, 0.18 + Math.abs(f) * 0.42 + Math.abs(b) * 0.34);
  const muscleBulge01 = Math.min(1, 0.16 + Math.max(0, f) * 0.48 + Math.abs(b) * 0.28);
  return {
    flexion: f,
    flexionVel: 0,
    lateralBend: b,
    lateralBendVel: 0,
    exertion: 0.12,
    exertionVel: 0,
    foreDriveL: 0,
    foreDriveR: 0,
    breathPulse: 0,
    skinTension01,
    muscleBulge01,
  };
}

/**
 * Derives biomechanical neck flexion, lateral sway, and bilateral forelimb shoulder drive
 * from the active gait pose, breed conformation, and user pose sliders.
 */
export function computeNeckPoseTargets(
  gait: HorseGaitId,
  pose: HorseGaitSample,
  tSec: number,
  userFlexion: number,
  userBend: number,
  breedArch: number,
  whinnyActive01: number,
  joyActive01: number,
): NeckPoseTargets {
  const gaitFlexBias =
    gait === 'idle'
      ? 0.04
      : gait === 'walk'
        ? -0.06
        : gait === 'trot'
          ? 0.26
          : gait === 'canter'
            ? 0.16
            : gait === 'gallop'
              ? -0.44
              : 0.68; // rear: proud high collected arch

  const gaitExertion =
    gait === 'idle'
      ? 0.10
      : gait === 'walk'
        ? 0.28
        : gait === 'trot'
          ? 0.56
          : gait === 'canter'
            ? 0.72
            : gait === 'gallop'
              ? 0.94
              : 0.98;

  const archBonus = (breedArch - 1.0) * 0.35;
  const dynamicFlex = pose.neckPitchRad * 1.45 - pose.headPitchRad * 0.35;
  const targetFlexion = Math.max(
    -1.0,
    Math.min(1.0, userFlexion + gaitFlexBias + archBonus + dynamicFlex + whinnyActive01 * 0.32),
  );

  const gaitSway =
    gait === 'idle'
      ? Math.sin(tSec * 0.62) * 0.055
      : gait === 'walk'
        ? Math.sin(tSec * 2.9) * 0.075
        : gait === 'trot'
          ? Math.sin(tSec * 4.9) * 0.045
          : gait === 'canter'
            ? 0.08 + Math.sin(tSec * 6.1) * 0.055
            : gait === 'gallop'
              ? Math.sin(tSec * 7.8) * 0.04
              : Math.sin(tSec * 2.6) * 0.11;

  const joyBend = joyActive01 * Math.sin(tSec * 5.2) * 0.26;
  const targetBend = Math.max(-1.0, Math.min(1.0, userBend + gaitSway + joyBend));

  // Couple bilateral brachiocephalicus tension directly to left/right forelimb protraction (legTargets[0]/[1].z)
  const flZ = pose.legTargets[0]?.z ?? 0;
  const frZ = pose.legTargets[1]?.z ?? 0;
  const foreDriveL = Math.max(-1, Math.min(1, flZ * 3.4 + (gait === 'rear' ? 0.75 : 0)));
  const foreDriveR = Math.max(-1, Math.min(1, frZ * 3.4 + (gait === 'rear' ? 0.75 : 0)));

  const breathFreq = gait === 'gallop' ? 8.5 : gait === 'canter' ? 6.0 : gait === 'trot' ? 4.5 : 1.8;
  const breathPulse = Math.max(0, Math.min(1, 0.5 + 0.5 * Math.sin(tSec * breathFreq) + whinnyActive01 * 0.45));

  return {
    flexion: targetFlexion,
    lateralBend: targetBend,
    exertion: Math.min(1, gaitExertion + Math.abs(userFlexion) * 0.22 + Math.abs(userBend) * 0.18 + whinnyActive01 * 0.35),
    foreDriveL,
    foreDriveR,
    breathPulse,
  };
}

/**
 * Advances second-order damped spring-damper physics for cervical curvature, lateral bend,
 * and muscular exertion with guaranteed numerical stability.
 */
export function stepNeckPhysics(
  state: NeckPhysicsState,
  target: NeckPoseTargets,
  dt: number,
): NeckPhysicsState {
  const safeDt = Math.min(Math.max(dt, 0.0005), 0.04);

  // Under-damped organic muscle spring-damper for flexion & lateral bend
  const kFlex = 62.0;
  const cFlex = 12.2;
  const accFlex = kFlex * (target.flexion - state.flexion) - cFlex * state.flexionVel;
  state.flexionVel += accFlex * safeDt;
  state.flexion = Math.max(-1.15, Math.min(1.15, state.flexion + state.flexionVel * safeDt));

  const kBend = 54.0;
  const cBend = 11.4;
  const accBend = kBend * (target.lateralBend - state.lateralBend) - cBend * state.lateralBendVel;
  state.lateralBendVel += accBend * safeDt;
  state.lateralBend = Math.max(-1.15, Math.min(1.15, state.lateralBend + state.lateralBendVel * safeDt));

  const kEx = 34.0;
  const cEx = 9.8;
  const accEx = kEx * (target.exertion - state.exertion) - cEx * state.exertionVel;
  state.exertionVel += accEx * safeDt;
  state.exertion = Math.max(0, Math.min(1.1, state.exertion + state.exertionVel * safeDt));

  // Smooth exponential muscle recruitment follow-through for forelimbs & breathing
  const alpha = 1 - Math.exp(-16 * safeDt);
  state.foreDriveL += (target.foreDriveL - state.foreDriveL) * alpha;
  state.foreDriveR += (target.foreDriveR - state.foreDriveR) * alpha;
  state.breathPulse += (target.breathPulse - state.breathPulse) * (1 - Math.exp(-10 * safeDt));

  const velEnergy = Math.min(0.22, (Math.abs(state.flexionVel) + Math.abs(state.lateralBendVel)) * 0.06);
  state.skinTension01 = Math.max(
    0,
    Math.min(
      1,
      0.12 +
        state.exertion * 0.42 +
        Math.abs(state.flexion) * 0.28 +
        Math.abs(state.lateralBend) * 0.24 +
        velEnergy,
    ),
  );
  state.muscleBulge01 = Math.max(
    0,
    Math.min(
      1,
      0.10 +
        state.exertion * 0.46 +
        Math.max(0, state.flexion) * 0.34 +
        Math.abs(state.lateralBend) * 0.22 +
        (Math.abs(state.foreDriveL) + Math.abs(state.foreDriveR)) * 0.09,
    ),
  );

  return state;
}

export interface NeckSpineDeformSample {
  /** Spine centerline translation delta in neckPivot local space (meters). */
  dx: number;
  dy: number;
  dz: number;
  /** Progressive local vertebral pitch delta (rad, + arches upward/back, - extends forward/down). */
  dPitch: number;
  /** Progressive local vertebral yaw delta (rad, + bends right/-X, - bends left/+X). */
  dYaw: number;
  /** Subtle anatomical axial roll coupled to lateral cervical bending (rad). */
  dRoll: number;
}

/**
 * Evaluates progressive C7-to-C1 cervical spine curve displacement & frame rotation at
 * normalized arc parameter `s` in [0, 1] (0 = chest/withers base, 1 = poll/atlas joint).
 * Anchored seamlessly at s = 0 so the chest collar never separates from the torso.
 */
export function evaluateNeckSpineFrame(
  s: number,
  phys: NeckPhysicsState,
): NeckSpineDeformSample {
  const sc = Math.max(0, Math.min(1, s));
  // Smooth C2 root anchor so s = 0..0.14 stays welded seamlessly to the chest & withers
  const anchorW = smootherstep01(0.02, 0.22, sc);
  const sPow = Math.pow(sc, 1.38);
  const sArch = Math.sin(sc * Math.PI);

  const flex = phys.flexion;
  const bend = phys.lateralBend;

  // Flexion > 0 collects the neck into a proud elevated S-arch (poll lifts & tucks back slightly);
  // Flexion < 0 stretches the cervical spine long and forward (+Z, -Y) as in full gallop.
  const dy = anchorW * (flex * (0.072 * sPow + 0.026 * sArch) + phys.exertion * 0.012 * sArch);
  const dz = anchorW * (-flex * (0.088 * sPow - 0.014 * sArch));
  const dx = anchorW * (-bend * 0.145 * Math.pow(sc, 1.52));

  // Local vertebral tangent pitch & yaw along the cervical curve
  const dPitch = anchorW * (flex * (0.28 * sc + 0.14 * sc * sc));
  const dYaw = anchorW * (-bend * (0.44 * Math.pow(sc, 1.25)));
  const dRoll = anchorW * (bend * 0.085 * sArch);

  return { dx, dy, dz, dPitch, dYaw, dRoll };
}

export interface NeckMuscleDeformSample {
  /** Radial lateral bulge multiplier delta (applied along local X). */
  deltaRx: number;
  /** Radial dorsal/ventral bulge delta (applied along local cross-section Y). */
  deltaRy: number;
  /** Subtle longitudinal skin compression fold offset (meters along spine tangent). */
  foldRipple: number;
}

/**
 * Evaluates anatomically grounded equine neck muscle bulge & skin tension at cervical
 * arc station `s` in [0, 1] and circumferential angle `theta` in [0, 2*PI]:
 * - Splenius & Rhomboideus cervicis dorsal crest bulge (volume-preserving under collection)
 * - Bilateral Brachiocephalicus bulge coupled to forelimb drive & concave lateral bend
 * - Jugular groove skin tension furrow deepening under extension & high effort
 * - Throatlatch ventral skin compression folds under tight poll flexion
 */
export function evaluateNeckMuscleDeformation(
  s: number,
  theta: number,
  phys: NeckPhysicsState,
  crestFullness: number,
): NeckMuscleDeformSample {
  const sc = Math.max(0, Math.min(1, s));
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const absCos = Math.abs(cosT);

  // Fade cleanly to zero at the embedded chest root (s < 0.08) and cranium socket (s > 0.96)
  const bodyEnv = smootherstep01(0.05, 0.18, sc) * smootherstep01(0.99, 0.88, sc);
  if (bodyEnv <= 1e-4) {
    return { deltaRx: 0, deltaRy: 0, foldRipple: 0 };
  }

  const flex = phys.flexion;
  const bend = phys.lateralBend;
  const exert = phys.exertion;
  const tension = phys.skinTension01;

  // 1. Dorsal Crest / Splenius & Nuchal Arch Bulge (sinT > 0, mid-to-upper neck s in [0.14..0.86])
  const dorsalMask = smootherstep01(-0.08, 0.82, sinT);
  const crestBell = Math.pow(Math.sin(Math.max(0, Math.min(1, (sc - 0.06) / 0.86)) * Math.PI), 1.2);
  // Collected flexion & exertion thicken & arch the splenius crest; extreme extension draws it sleeker
  const spleniusDrive = Math.max(-0.35, flex * 0.78 + exert * 0.46);
  const dorsalBulgeY = dorsalMask * crestBell * spleniusDrive * 0.028 * crestFullness;
  // Poisson soft-tissue volume conservation (lateral swell of splenius flank under dorsal compression)
  const spleniusFlankMask = smootherstep01(-0.15, 0.55, sinT) * smootherstep01(0.95, 0.35, sinT) * Math.pow(absCos, 1.3);
  const spleniusBulgeX = spleniusFlankMask * crestBell * Math.max(-0.2, flex * 0.62 + exert * 0.42) * 0.019;

  // 2. Bilateral Brachiocephalicus Muscle Belly (lower-mid lateral neck s in [0.08..0.72])
  const brachBell = Math.sin(Math.max(0, Math.min(1, (sc - 0.04) / 0.72)) * Math.PI);
  const brachMask = Math.pow(absCos, 1.45) * smootherstep01(0.58, -0.18, sinT) * smootherstep01(-0.88, -0.22, sinT);
  const sideDrive = cosT >= 0 ? phys.foreDriveL : phys.foreDriveR;
  // When bend > 0 -> neck curves toward -X -> cosT < 0 is concave inner side -> (-cosT * bend > 0)
  const concaveFactor = -cosT * bend;
  const brachActive = Math.max(-0.25, sideDrive * 0.58 + exert * 0.46 + concaveFactor * 0.92);
  const brachBulgeX = brachMask * brachBell * brachActive * 0.024;

  // 3. Convex Skin Tension & Concave Compression across Lateral Bend
  const latMask = Math.pow(absCos, 1.25) * Math.sin(sc * Math.PI);
  // Concave side compresses & thickens slightly (+), convex side stretches taut & sleek (-)
  const latTensionX = latMask * concaveFactor * 0.015;
  const concaveRipple =
    concaveFactor > 0.15
      ? latMask * (concaveFactor - 0.15) * Math.sin(sc * 26.0) * 0.0032
      : 0;

  // 4. Jugular Groove Skin Tension Furrow (sinT ≈ -0.44, deepens under high tension/extension)
  const jugFurrow =
    Math.pow(absCos, 1.25) *
    Math.exp(-Math.pow((sinT + 0.44) / 0.16, 2)) *
    smootherstep01(0.10, 0.28, sc) *
    smootherstep01(0.86, 0.65, sc);
  const jugDepthX = -jugFurrow * (tension * 0.0115 + Math.max(0, -flex) * 0.007);

  // 5. Ventral Trachea / Sternocephalicus Tension & Throatlatch Flexion Folds
  const ventralMask = smootherstep01(-0.18, -0.82, sinT);
  const throatEnv = smootherstep01(0.62, 0.82, sc) * smootherstep01(0.98, 0.88, sc);
  // Under high collection (flex > 0.15), soft skin folds gather slightly in the throatlatch;
  // under extension (flex < 0), the ventral throat pulls cleanly taut.
  const throatFold =
    flex > 0.12
      ? ventralMask * throatEnv * (flex - 0.12) * (0.0065 + Math.sin((sc - 0.68) * 32.0) * 0.0032)
      : -ventralMask * smootherstep01(0.15, 0.85, sc) * Math.max(0, -flex) * 0.009;
  const breathSwell = ventralMask * Math.sin(sc * Math.PI) * phys.breathPulse * (0.002 + exert * 0.003);

  const deltaRx = bodyEnv * (spleniusBulgeX + brachBulgeX + latTensionX + jugDepthX + concaveRipple);
  const deltaRy = bodyEnv * (dorsalBulgeY - throatFold - breathSwell);
  const foldRipple = bodyEnv * (concaveRipple * 0.8 + (flex > 0.2 ? throatEnv * ventralMask * (flex - 0.2) * 0.003 : 0));

  return { deltaRx, deltaRy, foldRipple };
}

/**
 * Volume-preserving Taubin (lambda | mu) surface smoothing on a periodic lofted ring grid
 * (`nRings` rings x `(radialSegs + 1)` vertices per ring where `j = radialSegs` duplicates `j = 0`).
 * Eliminates faceted polygonal bands & joint creases on the equine neck, throatlatch, and jaw
 * while strictly preserving cross-sectional volume and keeping the periodic UV seam watertight.
 */
export function applyTaubinRingGridSmoothing(
  positions: Float32Array,
  nRings: number,
  radialSegs: number,
  iterations = 3,
  lambda = 0.36,
  mu = -0.38,
  endPinRings = 1,
): void {
  if (nRings < 4 || radialSegs < 6 || iterations <= 0) return;
  const stride = radialSegs + 1;
  const gridVerts = nRings * stride;
  const scratch = new Float32Array(gridVerts * 3);

  const runPass = (factor: number) => {
    scratch.set(positions.subarray(0, gridVerts * 3));
    for (let i = 0; i < nRings; i++) {
      const rowOff = i * stride;
      // Smoothly taper smoothing weight to 0 at pole caps so end boundaries stay anchored
      const distFromEnd = Math.min(i, nRings - 1 - i);
      if (distFromEnd < endPinRings) {
        const seamA = rowOff * 3;
        const seamB = (rowOff + radialSegs) * 3;
        positions[seamB] = positions[seamA];
        positions[seamB + 1] = positions[seamA + 1];
        positions[seamB + 2] = positions[seamA + 2];
        continue;
      }
      const endWeight = distFromEnd === endPinRings ? 0.5 : 1.0;
      const effFactor = factor * endWeight;

      const prevRowOff = (i - 1) * stride;
      const nextRowOff = (i + 1) * stride;

      for (let j = 0; j < radialSegs; j++) {
        const jPrev = (j - 1 + radialSegs) % radialSegs;
        const jNext = (j + 1) % radialSegs;

        const cIdx = (rowOff + j) * 3;
        const lIdx = (rowOff + jPrev) * 3;
        const rIdx = (rowOff + jNext) * 3;
        const uIdx = (prevRowOff + j) * 3;
        const dIdx = (nextRowOff + j) * 3;
        const ulIdx = (prevRowOff + jPrev) * 3;
        const urIdx = (prevRowOff + jNext) * 3;
        const dlIdx = (nextRowOff + jPrev) * 3;
        const drIdx = (nextRowOff + jNext) * 3;

        // 8-neighbor isotropic ring-grid stencil (axial 0.16, radial 0.18, diagonal 0.08 -> sum = 1.0)
        const avgX =
          (scratch[uIdx] + scratch[dIdx]) * 0.16 +
          (scratch[lIdx] + scratch[rIdx]) * 0.18 +
          (scratch[ulIdx] + scratch[urIdx] + scratch[dlIdx] + scratch[drIdx]) * 0.08;
        const avgY =
          (scratch[uIdx + 1] + scratch[dIdx + 1]) * 0.16 +
          (scratch[lIdx + 1] + scratch[rIdx + 1]) * 0.18 +
          (scratch[ulIdx + 1] + scratch[urIdx + 1] + scratch[dlIdx + 1] + scratch[drIdx + 1]) * 0.08;
        const avgZ =
          (scratch[uIdx + 2] + scratch[dIdx + 2]) * 0.16 +
          (scratch[lIdx + 2] + scratch[rIdx + 2]) * 0.18 +
          (scratch[ulIdx + 2] + scratch[urIdx + 2] + scratch[dlIdx + 2] + scratch[drIdx + 2]) * 0.08;

        positions[cIdx] = scratch[cIdx] + effFactor * (avgX - scratch[cIdx]);
        positions[cIdx + 1] = scratch[cIdx + 1] + effFactor * (avgY - scratch[cIdx + 1]);
        positions[cIdx + 2] = scratch[cIdx + 2] + effFactor * (avgZ - scratch[cIdx + 2]);
      }

      // Keep periodic UV seam vertex (j = radialSegs) bit-identical to j = 0
      const seamA = rowOff * 3;
      const seamB = (rowOff + radialSegs) * 3;
      positions[seamB] = positions[seamA];
      positions[seamB + 1] = positions[seamA + 1];
      positions[seamB + 2] = positions[seamA + 2];
    }
  };

  for (let it = 0; it < iterations; it++) {
    runPass(lambda);
    runPass(mu);
  }
}

/**
 * Zero-GC area-weighted smooth vertex normal solver for indexed loft meshes that welds
 * the periodic UV seam (`j = 0` and `j = radialSegs`) so studio specular highlights wrap
 * 360 degrees across the neck and jaw with zero longitudinal facet crease.
 */
export function computeSeamWeldedRingGridNormals(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  normalsOut: Float32Array,
  nRings: number,
  radialSegs: number,
): void {
  normalsOut.fill(0);
  const idxLen = indices.length;
  for (let k = 0; k < idxLen; k += 3) {
    const i0 = indices[k] * 3;
    const i1 = indices[k + 1] * 3;
    const i2 = indices[k + 2] * 3;

    const ax = positions[i0];
    const ay = positions[i0 + 1];
    const az = positions[i0 + 2];
    const e1x = positions[i1] - ax;
    const e1y = positions[i1 + 1] - ay;
    const e1z = positions[i1 + 2] - az;
    const e2x = positions[i2] - ax;
    const e2y = positions[i2 + 1] - ay;
    const e2z = positions[i2 + 2] - az;

    // Area-weighted face normal (unnormalized cross product)
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;

    normalsOut[i0] += nx;
    normalsOut[i0 + 1] += ny;
    normalsOut[i0 + 2] += nz;
    normalsOut[i1] += nx;
    normalsOut[i1 + 1] += ny;
    normalsOut[i1 + 2] += nz;
    normalsOut[i2] += nx;
    normalsOut[i2 + 1] += ny;
    normalsOut[i2 + 2] += nz;
  }

  // Weld periodic UV seam normals (j = 0 and j = radialSegs share the exact combined normal)
  const stride = radialSegs + 1;
  for (let i = 0; i < nRings; i++) {
    const a = (i * stride) * 3;
    const b = (i * stride + radialSegs) * 3;
    const sx = normalsOut[a] + normalsOut[b];
    const sy = normalsOut[a + 1] + normalsOut[b + 1];
    const sz = normalsOut[a + 2] + normalsOut[b + 2];
    normalsOut[a] = sx;
    normalsOut[a + 1] = sy;
    normalsOut[a + 2] = sz;
    normalsOut[b] = sx;
    normalsOut[b + 1] = sy;
    normalsOut[b + 2] = sz;
  }

  const totalVerts = normalsOut.length / 3;
  for (let v = 0; v < totalVerts; v++) {
    const o = v * 3;
    const nx = normalsOut[o];
    const ny = normalsOut[o + 1];
    const nz = normalsOut[o + 2];
    const len = Math.hypot(nx, ny, nz);
    if (Number.isFinite(len) && len > 1e-6) {
      const inv = 1 / len;
      normalsOut[o] = nx * inv;
      normalsOut[o + 1] = ny * inv;
      normalsOut[o + 2] = nz * inv;
    } else {
      normalsOut[o] = 0;
      normalsOut[o + 1] = 1;
      normalsOut[o + 2] = 0;
    }
  }
}


