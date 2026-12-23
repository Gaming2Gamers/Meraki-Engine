export type EngineId =
  | 'eng_inline_4_dohc'
  | 'eng_v8_crossplane'
  | 'eng_wankel_rotary'
  | 'eng_high_bypass_turbofan';

export type StrokePhase = 'INTAKE' | 'COMPRESSION' | 'POWER' | 'EXHAUST';

export interface EngineFieldStripPart {
  tierName: string;
  label: string;
  engineeringNote: string;
}

export interface EngineSpec {
  id: EngineId;
  shortLabel: string;
  name: string;
  classTag: string;
  architecture: 'piston' | 'rotary' | 'turbine';
  description: string;
  searchKeywords: string;
  seed: number;
  massKg: number;
  displacementL: number;
  boreMm: number;
  strokeMm: number;
  cylindersOrRotors: number;
  compressionRatio: string;
  firingOrder: string;
  valvetrainLabel: string;
  idleRpm: number;
  redlineRpm: number;
  peakTorqueNm: number;
  peakTorqueRpm: number;
  /** High-bypass turbofan specifics */
  bypassRatio?: number;
  maxThrustKn?: number;
  pressureRatio?: number;
  baseColorHex: string;
  accentColorHex: string;
  parts: EngineFieldStripPart[];
}

export const ENGINE_SPECS: EngineSpec[] = [
  {
    id: 'eng_inline_4_dohc',
    shortLabel: 'Inline-4 DOHC 16V',
    name: 'Cutaway 2.0L Inline-4 DOHC 16V Engine',
    classTag: 'DOHC Piston',
    architecture: 'piston',
    description:
      'Half-cutaway 2.0L inline-4 aluminum block with live slider-crank pistons, counterweighted crank, twin overhead camshafts, 16 reciprocating valves, and 4-stroke combustion lighting.',
    searchKeywords: 'engine cutaway inline 4 i4 dohc piston crankshaft camshaft valves combustion motor',
    seed: 19001,
    massKg: 142,
    displacementL: 2.0,
    boreMm: 86.0,
    strokeMm: 86.0,
    cylindersOrRotors: 4,
    compressionRatio: '10.8:1',
    firingOrder: '1-3-4-2',
    valvetrainLabel: 'DOHC 4 valves/cyl',
    idleRpm: 850,
    redlineRpm: 7200,
    peakTorqueNm: 245,
    peakTorqueRpm: 4600,
    baseColorHex: '#9aa4b2',
    accentColorHex: '#b91c1c',
    parts: [
      {
        tierName: 'tier_block',
        label: 'Cutaway Engine Block',
        engineeringNote: 'Die-cast aluminum block with honed iron cylinder sleeves opened to show piston ring sealing.',
      },
      {
        tierName: 'tier_crank',
        label: 'Crankshaft & Flywheel',
        engineeringNote: 'Forged steel flat-plane 180° throws balance primary inertia; flywheel smooths firing pulses.',
      },
      {
        tierName: 'tier_pistons',
        label: 'Pistons & H-Beam Rods',
        engineeringNote: 'Exact slider-crank linkage converts reciprocating gas pressure into rotary crankshaft torque.',
      },
      {
        tierName: 'tier_head',
        label: 'DOHC Head & Valvetrain',
        engineeringNote: 'Twin camshafts spin at half crank speed (1:2) so each valve opens once per 720° 4-stroke cycle.',
      },
      {
        tierName: 'tier_manifolds',
        label: 'Intake & Exhaust Headers',
        engineeringNote: 'Equal-length runners scavenge exhaust pulses to boost volumetric efficiency at high RPM.',
      },
    ],
  },
  {
    id: 'eng_v8_crossplane',
    shortLabel: '90° Crossplane V8',
    name: 'Cutaway 5.0L 90° Crossplane V8 Engine',
    classTag: 'V8 Muscle',
    architecture: 'piston',
    description:
      'Half-cutaway 90° V8 crate engine with crossplane 90° crankpins, dual cylinder banks, central valley intake runners, twin valve covers, and synchronized 1-8-4-3-6-5-7-2 firing order.',
    searchKeywords: 'engine cutaway v8 crossplane muscle 5.0 coyote ls piston headers combustion motor',
    seed: 19002,
    massKg: 214,
    displacementL: 5.0,
    boreMm: 92.2,
    strokeMm: 92.7,
    cylindersOrRotors: 8,
    compressionRatio: '11.5:1',
    firingOrder: '1-8-4-3-6-5-7-2',
    valvetrainLabel: '32V Dual-Bank DOHC',
    idleRpm: 720,
    redlineRpm: 7500,
    peakTorqueNm: 556,
    peakTorqueRpm: 4800,
    baseColorHex: '#7d8694',
    accentColorHex: '#c2410c',
    parts: [
      {
        tierName: 'tier_block',
        label: '90° V-Block & Main Caps',
        engineeringNote: 'Deep-skirt 90° V-architecture houses two opposing 4-cylinder banks sharing one crank.',
      },
      {
        tierName: 'tier_crank',
        label: 'Crossplane Crankshaft',
        engineeringNote: '90° staggered crankpins cancel both primary and secondary couples — creating the iconic V8 rumble.',
      },
      {
        tierName: 'tier_pistons',
        label: '8 Pistons & Con-Rods',
        engineeringNote: 'Each crank journal pairs left and right rods firing every 90° of crank rotation.',
      },
      {
        tierName: 'tier_head',
        label: 'Twin Bank Cylinder Heads',
        engineeringNote: 'Dual aluminum heads with 32 valves and twin camshafts driven at 0.5× crankshaft speed.',
      },
      {
        tierName: 'tier_manifolds',
        label: '4-into-1 Headers & Plenum',
        engineeringNote: 'High-volume valley intake plenum feeds paired exhaust manifolds for broad mid-range torque.',
      },
    ],
  },
  {
    id: 'eng_wankel_rotary',
    shortLabel: 'Twin-Rotor Wankel 13B',
    name: 'Cutaway 1.3L Twin-Rotor Wankel Rotary Engine',
    classTag: 'Rotary 13B',
    architecture: 'rotary',
    description:
      'True epitrochoid-housing twin-rotor Wankel engine with spinning Reuleaux triangle rotors orbiting an eccentric shaft at an exact 3:1 planetary ratio and twin trailing/leading spark ignition.',
    searchKeywords: 'engine cutaway wankel rotary 13b rx7 dorito epitrochoid reuleaux rotor eccentric shaft',
    seed: 19003,
    massKg: 118,
    displacementL: 1.3,
    boreMm: 0,
    strokeMm: 0,
    cylindersOrRotors: 2,
    compressionRatio: '9.4:1',
    firingOrder: 'R1-R2 (180° offset)',
    valvetrainLabel: 'Peripheral & Side Ports',
    idleRpm: 900,
    redlineRpm: 9000,
    peakTorqueNm: 294,
    peakTorqueRpm: 5000,
    baseColorHex: '#8d96a4',
    accentColorHex: '#0284c7',
    parts: [
      {
        tierName: 'tier_block',
        label: 'Epitrochoid Rotor Housings',
        engineeringNote: 'True 2-lobe epitrochoid bore creates 3 moving chambers per rotor with zero valves or timing belts.',
      },
      {
        tierName: 'tier_pistons',
        label: 'Reuleaux Triangle Rotors',
        engineeringNote: 'Apex seals sweep the housing wall continuously; every rotor rev delivers 3 full eccentric shaft revs.',
      },
      {
        tierName: 'tier_crank',
        label: 'Eccentric Shaft & Counterweights',
        engineeringNote: 'Eccentric lobes 180° apart let the twin rotors counterbalance each other for turbine-smooth high RPM.',
      },
      {
        tierName: 'tier_head',
        label: 'Stationary Ring Gears & Plugs',
        engineeringNote: 'Internal 3:2 phasing gears enforce exact orbital geometry; leading & trailing plugs ignite each pocket.',
      },
      {
        tierName: 'tier_manifolds',
        label: 'Intake & Exhaust Ports',
        engineeringNote: 'Rotors directly uncover side intake and peripheral exhaust ports — no springs or cams to float.',
      },
    ],
  },
  {
    id: 'eng_high_bypass_turbofan',
    shortLabel: 'High-Bypass Turbofan',
    name: 'Cutaway High-Bypass Dual-Spool Turbofan Jet Engine',
    classTag: 'Jet Turbofan',
    architecture: 'turbine',
    description:
      'Half-cutaway commercial high-bypass dual-spool turbofan jet engine featuring a swept titanium N1 fan, axial LP/HP compressor stages, glowing annular combustor, and counter-rotating turbines.',
    searchKeywords: 'engine cutaway jet turbine turbofan aerospace n1 n2 bypass fan combustor thrust',
    seed: 19004,
    massKg: 2380,
    displacementL: 0,
    boreMm: 0,
    strokeMm: 0,
    cylindersOrRotors: 2,
    compressionRatio: '32.0:1 OPR',
    firingOrder: 'Continuous Brayton Cycle',
    valvetrainLabel: 'Dual-Spool N1 / N2 Axial',
    idleRpm: 2400,
    redlineRpm: 11800,
    peakTorqueNm: 0,
    peakTorqueRpm: 0,
    bypassRatio: 8.5,
    maxThrustKn: 120,
    pressureRatio: 32.0,
    baseColorHex: '#7f8998',
    accentColorHex: '#0ea5e9',
    parts: [
      {
        tierName: 'tier_block',
        label: 'Cutaway Fan Cowl & Bypass Duct',
        engineeringNote: '85% of thrust comes from cool air accelerated around the core via the wide bypass fan duct.',
      },
      {
        tierName: 'tier_crank',
        label: 'N1 Fan & LP Turbine Spool',
        engineeringNote: 'Inner concentric shaft links the massive front titanium fan directly to the rear low-pressure turbine.',
      },
      {
        tierName: 'tier_pistons',
        label: 'N2 HP Compressor & Turbine',
        engineeringNote: 'Outer hollow spool spins faster to squeeze core intake air to 32× ambient pressure before combustion.',
      },
      {
        tierName: 'tier_head',
        label: 'Annular Combustor Ring',
        engineeringNote: 'Atomized fuel burns continuously inside perforated liner walls cooled by boundary-layer bypass air.',
      },
      {
        tierName: 'tier_manifolds',
        label: 'Exhaust Cone & Nozzle',
        engineeringNote: 'Convergent nozzle accelerates expanding hot gas to generate reaction thrust and spin the turbines.',
      },
    ],
  },
];

export function getEngineSpec(id: string): EngineSpec {
  return ENGINE_SPECS.find((e) => e.id === id) ?? ENGINE_SPECS[0]!;
}

export interface SliderCrankSolution {
  pistonY: number;
  crankPinX: number;
  crankPinY: number;
  rodAngleRad: number;
  rodLengthCheck: number;
}

/**
 * Exact analytical slider-crank solver with zero wrist-pin drift.
 * Convention: crankRad = 0 places the piston at Top Dead Center (TDC, +Y).
 */
export function solveSliderCrank(
  crankRad: number,
  crankRadius: number,
  rodLength: number,
): SliderCrankSolution {
  const sinA = Math.sin(crankRad);
  const cosA = Math.cos(crankRad);
  const crankPinX = crankRadius * sinA;
  const crankPinY = crankRadius * cosA;
  const lateralRatio = Math.max(-0.98, Math.min(0.98, crankPinX / rodLength));
  const rodOffsetY = Math.sqrt(Math.max(0, rodLength * rodLength - crankPinX * crankPinX));
  const pistonY = crankPinY + rodOffsetY;
  // Angle around Z so rod pointing from (crankPinX, crankPinY) -> (0, pistonY) aligns with +Y
  const rodAngleRad = Math.asin(lateralRatio);
  const rodLengthCheck = Math.hypot(0 - crankPinX, pistonY - crankPinY);
  return { pistonY, crankPinX, crankPinY, rodAngleRad, rodLengthCheck };
}

export interface StrokeState {
  phase: StrokePhase;
  intakeLift01: number;
  exhaustLift01: number;
  sparkFlash01: number;
  glowHex: string;
  glowIntensity: number;
}

/**
 * Exact 4-stroke Otto cycle state at crank angle [0..720) degrees.
 * 0°=TDC intake start, 180°=BDC, 360°=TDC ignition, 540°=BDC exhaust start.
 */
export function evaluateFourStroke(cycleDegInput: number): StrokeState {
  const deg = ((cycleDegInput % 720) + 720) % 720;
  let phase: StrokePhase = 'INTAKE';
  let intakeLift01 = 0;
  let exhaustLift01 = 0;
  let sparkFlash01 = 0;
  let glowHex = '#38bdf8';
  let glowIntensity = 0.2;

  if (deg < 180) {
    phase = 'INTAKE';
    intakeLift01 = Math.sin((deg / 180) * Math.PI);
    glowHex = '#38bdf8';
    glowIntensity = 0.2 + intakeLift01 * 0.45;
  } else if (deg < 360) {
    phase = 'COMPRESSION';
    const t = (deg - 180) / 180;
    glowHex = t > 0.72 ? '#fbbf24' : '#60a5fa';
    glowIntensity = 0.28 + t * t * 0.95;
    if (deg > 346) {
      sparkFlash01 = Math.sin(((deg - 346) / 14) * Math.PI * 0.5);
    }
  } else if (deg < 540) {
    phase = 'POWER';
    const t = (deg - 360) / 180;
    if (deg < 388) {
      sparkFlash01 = 1 - (deg - 360) / 28;
    }
    glowHex = t < 0.16 ? '#fef08a' : t < 0.5 ? '#fb923c' : '#dc2626';
    glowIntensity = Math.max(0.15, 2.8 * Math.exp(-t * 2.4));
  } else {
    phase = 'EXHAUST';
    exhaustLift01 = Math.sin(((deg - 540) / 180) * Math.PI);
    glowHex = '#f97316';
    glowIntensity = 0.42 * (1 - (deg - 540) / 180) + 0.08;
  }

  return { phase, intakeLift01, exhaustLift01, sparkFlash01, glowHex, glowIntensity };
}

/**
 * Generates exact closed 2D epitrochoid contour points for a real Wankel rotary housing.
 * `eccentricity` e and `generatingRadius` R control chamber pinch; ratio R/e ~= 6.9 matches Mazda 13B.
 */
export function sampleEpitrochoidPoints(
  eccentricity: number,
  generatingRadius: number,
  samples = 96,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    const x = eccentricity * Math.cos(3 * t) + generatingRadius * Math.cos(t);
    const y = eccentricity * Math.sin(3 * t) + generatingRadius * Math.sin(t);
    pts.push([x, y]);
  }
  return pts;
}

/**
 * Generates curved Reuleaux-like Wankel triangle rotor profile inscribed cleanly inside the epitrochoid.
 */
export function sampleWankelRotorPoints(
  generatingRadius: number,
  eccentricity: number,
  samplesPerSide = 12,
): Array<[number, number]> {
  const rApex = generatingRadius - eccentricity * 0.12;
  const bulge = eccentricity * 1.15;
  const pts: Array<[number, number]> = [];
  const corners = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  for (let s = 0; s < 3; s++) {
    const a0 = corners[s]!;
    const a1 = corners[(s + 1) % 3]!;
    const ax0 = Math.cos(a0) * rApex;
    const ay0 = Math.sin(a0) * rApex;
    const ax1 = Math.cos(a1) * rApex;
    const ay1 = Math.sin(a1) * rApex;
    const mx = (ax0 + ax1) * 0.5;
    const my = (ay0 + ay1) * 0.5;
    const mLen = Math.hypot(mx, my) || 1;
    const cx = mx + (mx / mLen) * bulge;
    const cy = my + (my / mLen) * bulge;
    for (let k = 0; k < samplesPerSide; k++) {
      const t = k / samplesPerSide;
      const omt = 1 - t;
      pts.push([
        omt * omt * ax0 + 2 * omt * t * cx + t * t * ax1,
        omt * omt * ay0 + 2 * omt * t * cy + t * t * ay1,
      ]);
    }
  }
  return pts;
}

export interface EngineTelemetry {
  rpm: number;
  redlineRatio: number;
  horsepower: number;
  kilowatts: number;
  torqueNm: number;
  torqueLbFt: number;
  pistonSpeedMs: number;
  firingHz: number;
  fuelFlowLh: number;
  thrustKn: number;
  egtC: number;
  n2Rpm: number;
  /** Compact human-readable status note */
  primaryCycleLabel: string;
}

export function computeEngineTelemetry(
  spec: EngineSpec,
  throttle01: number,
  ignitionOn: boolean,
  currentRpm: number,
): EngineTelemetry {
  const th = Math.max(0, Math.min(1, throttle01));
  const rpm = Math.max(0, currentRpm);
  const redlineRatio = spec.redlineRpm > 0 ? Math.min(1, rpm / spec.redlineRpm) : 0;

  if (!ignitionOn || rpm < 50) {
    return {
      rpm: Math.round(rpm),
      redlineRatio,
      horsepower: 0,
      kilowatts: 0,
      torqueNm: 0,
      torqueLbFt: 0,
      pistonSpeedMs: 0,
      firingHz: 0,
      fuelFlowLh: 0,
      thrustKn: 0,
      egtC: 24,
      n2Rpm: 0,
      primaryCycleLabel: 'Engine OFF',
    };
  }

  if (spec.architecture === 'turbine') {
    const thrustFrac = Math.pow(Math.max(0.06, redlineRatio), 2.1);
    const thrustKn = Number(((spec.maxThrustKn ?? 120) * thrustFrac).toFixed(1));
    const egtC = Math.round(410 + redlineRatio * 545);
    const n2Rpm = Math.round(rpm * 1.48);
    const fuelFlowLh = Math.round(420 + thrustFrac * 3650);
    return {
      rpm: Math.round(rpm),
      redlineRatio,
      horsepower: Math.round(thrustKn * 195),
      kilowatts: Math.round(thrustKn * 145),
      torqueNm: 0,
      torqueLbFt: 0,
      pistonSpeedMs: 0,
      firingHz: 0,
      fuelFlowLh,
      thrustKn,
      egtC,
      n2Rpm,
      primaryCycleLabel: `OPR ${((spec.pressureRatio ?? 32) * (0.28 + 0.72 * redlineRatio)).toFixed(1)}:1`,
    };
  }

  // Smooth bell-shaped volumetric efficiency torque curve scaled by throttle load
  const norm = (rpm - spec.peakTorqueRpm) / (spec.redlineRpm * 0.68);
  const ve = Math.max(0.45, 1.0 - 0.36 * norm * norm);
  const load = 0.16 + 0.84 * th;
  const torqueNm = Math.round(spec.peakTorqueNm * ve * load);
  const torqueLbFt = Math.round(torqueNm * 0.73756);
  const kilowatts = Math.round((torqueNm * rpm) / 9549);
  const horsepower = Math.round((torqueNm * rpm) / 7121);
  const pistonSpeedMs =
    spec.architecture === 'piston'
      ? Number(((2 * (spec.strokeMm / 1000) * rpm) / 60).toFixed(1))
      : Number(((rpm / 3 / 60) * 0.68).toFixed(1));
  const firingHz =
    spec.architecture === 'rotary'
      ? Number(((rpm / 60) * spec.cylindersOrRotors).toFixed(1))
      : Number(((rpm / 120) * spec.cylindersOrRotors).toFixed(1));
  const fuelFlowLh = Number((horsepower * 0.24 + spec.displacementL * 0.6).toFixed(1));

  return {
    rpm: Math.round(rpm),
    redlineRatio,
    horsepower,
    kilowatts,
    torqueNm,
    torqueLbFt,
    pistonSpeedMs,
    firingHz,
    fuelFlowLh,
    thrustKn: 0,
    egtC: Math.round(310 + redlineRatio * 490 + th * 140),
    n2Rpm: 0,
    primaryCycleLabel: `${spec.displacementL.toFixed(1)}L · ${spec.compressionRatio}`,
  };
}

export interface EngineLiveState {
  engineId: EngineId;
  ignitionOn: boolean;
  throttle01: number;
  slowMoScale: 0.08 | 0.25 | 1.0;
  cutawayOpen: boolean;
  currentRpm: number;
  crankAngleRad: number;
  highlightedTier: string | null;
}

export function createInitialEngineState(spec: EngineSpec): EngineLiveState {
  return {
    engineId: spec.id,
    ignitionOn: true,
    throttle01: 0.28,
    slowMoScale: spec.architecture === 'turbine' ? 0.25 : 0.25,
    cutawayOpen: false,
    currentRpm: spec.idleRpm + (spec.redlineRpm - spec.idleRpm) * 0.22,
    crankAngleRad: 0.4,
    highlightedTier: null,
  };
}
