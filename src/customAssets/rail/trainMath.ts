export type TrainArchetypeId = 'steam_pacific' | 'bullet_shinkansen' | 'diesel_freight';

export type TrainReverserMode = 'FWD' | 'NEU' | 'REV';
export type TrainBrakeMode = 'release' | 'service' | 'emergency';

/** Stephenson / UIC international standard track gauge (4 ft 8½ in) in meters. */
export const TRAIN_STANDARD_GAUGE_M = 1.435;

/** AAR Type-E knuckle coupler nominal centerline height above railhead in meters (34.5 in). */
export const TRAIN_COUPLER_HEIGHT_ABOVE_RAIL_M = 0.876;

/** Ballasted track height from y = 0 ground to running rail top surface in meters. */
export const TRAIN_RAIL_TOP_Y_M = 0.24;

export interface TrainArchetypeSpec {
  id: TrainArchetypeId;
  index: 0 | 1 | 2;
  label: string;
  shortLabel: string;
  designation: string;
  propulsionLabel: string;
  locoLengthM: number;
  carWidthM: number;
  carHeightM: number;
  wheelRadiusM: number;
  crankRadiusM: number;
  mainRodLenM: number;
  dryMassKg: number;
  coachMassKg: number;
  maxSpeedKmh: number;
  maxTractiveEffortKn: number;
  continuousPowerKw: number;
  isStreamlined: boolean;
  accentHex: string;
  bodyHex: string;
}

export const TRAIN_SPECS: Record<TrainArchetypeId, TrainArchetypeSpec> = {
  steam_pacific: {
    id: 'steam_pacific',
    index: 0,
    label: '4-6-2 Pacific Steam Express',
    shortLabel: 'Steam Pacific',
    designation: 'CLASS 4-6-2 · NO. 4014',
    propulsionLabel: 'Superheated Coal Boiler',
    locoLengthM: 12.6,
    carWidthM: 3.04,
    carHeightM: 4.38,
    wheelRadiusM: 0.88,
    crankRadiusM: 0.34,
    mainRodLenM: 2.35,
    dryMassKg: 148000,
    coachMassKg: 54000,
    maxSpeedKmh: 165,
    maxTractiveEffortKn: 215,
    continuousPowerKw: 2800,
    isStreamlined: false,
    accentHex: '#d4a348',
    bodyHex: '#181d26',
  },
  bullet_shinkansen: {
    id: 'bullet_shinkansen',
    index: 1,
    label: 'E5 High-Speed Bullet Train',
    shortLabel: 'Shinkansen E5',
    designation: 'SERIES E5 · 25KV AC EMU',
    propulsionLabel: '25 kV Overhead Catenary EMU',
    locoLengthM: 15.2,
    carWidthM: 3.16,
    carHeightM: 3.72,
    wheelRadiusM: 0.43,
    crankRadiusM: 0,
    mainRodLenM: 0,
    dryMassKg: 46500,
    coachMassKg: 42000,
    maxSpeedKmh: 320,
    maxTractiveEffortKn: 295,
    continuousPowerKw: 9600,
    isStreamlined: true,
    accentHex: '#14b8a6',
    bodyHex: '#eef2f6',
  },
  diesel_freight: {
    id: 'diesel_freight',
    index: 2,
    label: 'SD70 Heavy Diesel-Electric',
    shortLabel: 'SD70 Freight',
    designation: 'SD70-ACe · Co-Co 4400HP',
    propulsionLabel: 'V16 710G3C Diesel-Electric',
    locoLengthM: 14.8,
    carWidthM: 3.10,
    carHeightM: 4.42,
    wheelRadiusM: 0.533,
    crankRadiusM: 0,
    mainRodLenM: 0,
    dryMassKg: 190000,
    coachMassKg: 78000,
    maxSpeedKmh: 115,
    maxTractiveEffortKn: 645,
    continuousPowerKw: 3280,
    isStreamlined: false,
    accentHex: '#f59e0b',
    bodyHex: '#253142',
  },
};

export function resolveTrainArchetype(raw?: number): TrainArchetypeId {
  const idx = Math.round(raw ?? 0);
  if (idx === 1) return 'bullet_shinkansen';
  if (idx === 2) return 'diesel_freight';
  return 'steam_pacific';
}

export interface WalschaertsLinkagePose {
  /** Crankpin offset along rail axis (+Z forward) relative to wheel hub center, in meters */
  crankPinZ: number;
  /** Crankpin offset vertically (+Y up) relative to wheel hub center, in meters */
  crankPinY: number;
  /** Crosshead piston Z position forward of the main driver hub center, in meters */
  crossheadZ: number;
  /** Main connecting rod midpoint Z relative to main driver hub center, in meters */
  mainRodMidZ: number;
  /** Main connecting rod midpoint Y relative to main driver hub center, in meters */
  mainRodMidY: number;
  /** Pitch angle (radians around X axis) of the main connecting rod from crankpin to crosshead */
  mainRodPitchRad: number;
  /** Exact rod span verification (should equal mainRodLenM) */
  mainRodSpanM: number;
}

/**
 * Exact analytical slider-crank / Walschaerts coupling & main-rod kinematics.
 * Guarantees zero drift between the spinning driving wheels, side coupling rod,
 * and reciprocating steam cylinder crosshead.
 */
export function computeWalschaertsLinkage(
  wheelAngleRad: number,
  crankRadiusM: number,
  mainRodLenM: number,
): WalschaertsLinkagePose {
  const r = Math.max(0.05, crankRadiusM);
  const L = Math.max(r * 2.2, mainRodLenM);
  const crankPinZ = Math.cos(wheelAngleRad) * r;
  const crankPinY = Math.sin(wheelAngleRad) * r;
  const horizSpan = Math.sqrt(Math.max(1e-6, L * L - crankPinY * crankPinY));
  const crossheadZ = crankPinZ + horizSpan;
  const mainRodMidZ = (crankPinZ + crossheadZ) * 0.5;
  const mainRodMidY = crankPinY * 0.5;
  const dz = crossheadZ - crankPinZ;
  const dy = 0 - crankPinY;
  const mainRodPitchRad = Math.atan2(dy, dz);
  const mainRodSpanM = Math.hypot(dz, dy);

  return {
    crankPinZ,
    crankPinY,
    crossheadZ,
    mainRodMidZ,
    mainRodMidY,
    mainRodPitchRad,
    mainRodSpanM,
  };
}

/**
 * Davis train running resistance equation: R = A + B*v + C*v^2 (returns resistance in kN).
 * Incorporates bearing/rolling resistance, flange friction, and aerodynamic nose/skin drag.
 */
export function computeDavisResistanceKn(
  speedKmh: number,
  totalMassTonnes: number,
  carCount: number,
  isStreamlined: boolean,
): number {
  const v = Math.abs(speedKmh);
  const massT = Math.max(20, totalMassTonnes);
  const cars = Math.max(1, carCount);
  const aCoeff = isStreamlined ? 0.011 : 0.015;
  const bCoeff = isStreamlined ? 0.00018 : 0.00028;
  const aeroAreaFactor = isStreamlined ? 0.00022 : 0.00062;
  const rollingKn = massT * (aCoeff + bCoeff * v);
  const aeroKn = (aeroAreaFactor + (cars - 1) * (isStreamlined ? 0.000045 : 0.000095)) * v * v;
  return rollingKn + aeroKn;
}

export interface TrainSimState {
  archetype: TrainArchetypeId;
  throttleNotch: number;
  reverser: TrainReverserMode;
  brakeMode: TrainBrakeMode;
  speedKmh: number;
  wheelPhaseRad: number;
  tractiveEffortKn: number;
  brakePipePsi: number;
  boilerPsi: number;
  boilerWaterPct: number;
  catenaryKv: number;
  dieselRpm: number;
  pantographRaised: boolean;
  pantographDeploy01: number;
  doorsOpen: boolean;
  doorOpen01: number;
  headlightOn: boolean;
  cutawayOpen: boolean;
  hornActiveSec: number;
  hornBlastCount: number;
  fireboxStokeSec: number;
  odometerKm: number;
  lastEvent: string;
}

export function createInitialTrainState(
  archetype: TrainArchetypeId,
  initialCutaway = false,
): TrainSimState {
  const spec = TRAIN_SPECS[archetype];
  return {
    archetype,
    throttleNotch: 2,
    reverser: 'FWD',
    brakeMode: 'release',
    speedKmh: archetype === 'bullet_shinkansen' ? 86 : archetype === 'diesel_freight' ? 38 : 52,
    wheelPhaseRad: 0,
    tractiveEffortKn: Math.round(spec.maxTractiveEffortKn * 0.28),
    brakePipePsi: 90,
    boilerPsi: 248,
    boilerWaterPct: 78,
    catenaryKv: archetype === 'bullet_shinkansen' ? 25.0 : 0,
    dieselRpm: archetype === 'diesel_freight' ? 410 : 0,
    pantographRaised: archetype === 'bullet_shinkansen',
    pantographDeploy01: archetype === 'bullet_shinkansen' ? 1 : 0,
    doorsOpen: false,
    doorOpen01: 0,
    headlightOn: true,
    cutawayOpen: initialCutaway,
    hornActiveSec: 0,
    hornBlastCount: 0,
    fireboxStokeSec: 0,
    odometerKm: 0,
    lastEvent: `${spec.shortLabel} ready on 1.435 m standard gauge`,
  };
}

export function dispatchTrainAction(
  prev: TrainSimState,
  action: string,
): { next: TrainSimState; toast?: string; triggerHorn?: boolean; triggerBell?: boolean } {
  const next: TrainSimState = { ...prev };
  const spec = TRAIN_SPECS[next.archetype];

  switch (action) {
    case 'throttle_up': {
      next.throttleNotch = Math.min(8, next.throttleNotch + 1);
      if (next.throttleNotch > 0 && next.brakeMode === 'emergency') {
        next.brakeMode = 'release';
      }
      next.lastEvent = `Throttle advanced to Notch ${next.throttleNotch}`;
      return { next, toast: `Throttle Notch ${next.throttleNotch}` };
    }
    case 'throttle_down': {
      next.throttleNotch = Math.max(0, next.throttleNotch - 1);
      next.lastEvent = next.throttleNotch === 0 ? 'Throttle closed (Idle)' : `Throttle eased to Notch ${next.throttleNotch}`;
      return { next, toast: `Throttle Notch ${next.throttleNotch}` };
    }
    case 'reverser_fwd': {
      next.reverser = 'FWD';
      next.lastEvent = 'Reverser locked Forward';
      return { next, toast: 'Reverser: FWD' };
    }
    case 'reverser_neu': {
      next.reverser = 'NEU';
      next.throttleNotch = 0;
      next.lastEvent = 'Reverser Neutral · Traction cut';
      return { next, toast: 'Reverser: NEU' };
    }
    case 'reverser_rev': {
      next.reverser = 'REV';
      next.lastEvent = 'Reverser locked Reverse';
      return { next, toast: 'Reverser: REV' };
    }
    case 'brake_release': {
      next.brakeMode = 'release';
      next.lastEvent = 'Westinghouse air brakes released (recharging 90 PSI)';
      return { next, toast: 'Air brakes released' };
    }
    case 'brake_service': {
      next.brakeMode = 'service';
      next.throttleNotch = 0;
      next.lastEvent = 'Full service air brake reduction (64 PSI)';
      return { next, toast: 'Service brake applied' };
    }
    case 'brake_emergency': {
      next.brakeMode = 'emergency';
      next.throttleNotch = 0;
      next.lastEvent = 'EMERGENCY dump! Brake pipe vented to 0 PSI';
      return { next, toast: 'EMERGENCY BRAKE' };
    }
    case 'blow_horn': {
      next.hornActiveSec = 1.65;
      next.hornBlastCount += 1;
      const soundLabel =
        next.archetype === 'steam_pacific'
          ? '5-chime brass steam whistle'
          : next.archetype === 'bullet_shinkansen'
            ? 'Shinkansen dual-tone horn'
            : 'K5LA 5-chime freight airhorn';
      next.lastEvent = `Sounded ${soundLabel} (#${next.hornBlastCount})`;
      return { next, toast: soundLabel, triggerHorn: true };
    }
    case 'ring_bell': {
      next.lastEvent = `${spec.shortLabel} grade-crossing bell rung`;
      return { next, toast: 'Crossing bell rung', triggerBell: true };
    }
    case 'toggle_doors': {
      next.doorsOpen = !next.doorsOpen;
      if (next.doorsOpen && Math.abs(next.speedKmh) > 5) {
        next.brakeMode = 'service';
        next.throttleNotch = 0;
      }
      next.lastEvent = next.doorsOpen
        ? 'Passenger doors sliding open (interlock engaged)'
        : 'Passenger doors sealed · ready to depart';
      return { next, toast: next.doorsOpen ? 'Doors open' : 'Doors closed' };
    }
    case 'toggle_pantograph': {
      next.pantographRaised = !next.pantographRaised;
      next.lastEvent = next.pantographRaised
        ? 'Roof pantograph raised · 25 kV AC energized'
        : 'Roof pantograph stowed · traction bus isolated';
      return { next, toast: next.pantographRaised ? 'Pantograph raised (25 kV)' : 'Pantograph lowered' };
    }
    case 'stoke_firebox': {
      next.fireboxStokeSec = 4.0;
      next.boilerPsi = Math.min(265, next.boilerPsi + 18);
      next.lastEvent = `Coal stoked · firebox roaring (${Math.round(next.boilerPsi)} PSI)`;
      return { next, toast: 'Firebox stoked (+18 PSI)' };
    }
    case 'toggle_headlight': {
      next.headlightOn = !next.headlightOn;
      next.lastEvent = next.headlightOn ? 'Headlamp & marker beam ON' : 'Headlamp dimmed OFF';
      return { next, toast: next.headlightOn ? 'Headlamp ON' : 'Headlamp OFF' };
    }
    case 'toggle_cutaway': {
      next.cutawayOpen = !next.cutawayOpen;
      next.lastEvent = next.cutawayOpen
        ? 'Roof & sidewall cutaway open — inspect cab & seating'
        : 'Exterior carbody shell closed';
      return { next, toast: next.cutawayOpen ? 'Cutaway open' : 'Carbody closed' };
    }
    case 'reset_train': {
      const fresh = createInitialTrainState(next.archetype, false);
      return { next: fresh, toast: `${spec.shortLabel} reset` };
    }
    default:
      return { next };
  }
}

/**
 * Advances rail traction, Davis resistance, Westinghouse air brake pipe pressure,
 * boiler / diesel / catenary gauges, wheel phase, and animated door/pantograph state.
 */
export function stepTrainSim(
  state: TrainSimState,
  dtSec: number,
  coupledCars = 1,
): void {
  const dt = Math.min(0.1, Math.max(0, dtSec));
  if (dt <= 0) return;

  const spec = TRAIN_SPECS[state.archetype];
  const carCount = 1 + Math.max(0, Math.round(coupledCars));
  const totalMassKg = spec.dryMassKg + Math.max(0, Math.round(coupledCars)) * spec.coachMassKg;
  const totalMassTonnes = totalMassKg / 1000;

  // Smooth pantograph & door actuation
  const targetPanto = state.pantographRaised ? 1 : 0;
  state.pantographDeploy01 += (targetPanto - state.pantographDeploy01) * Math.min(1, dt * 3.8);
  const targetDoor = state.doorsOpen ? 1 : 0;
  state.doorOpen01 += (targetDoor - state.doorOpen01) * Math.min(1, dt * 4.5);

  if (state.hornActiveSec > 0) {
    state.hornActiveSec = Math.max(0, state.hornActiveSec - dt);
  }
  if (state.fireboxStokeSec > 0) {
    state.fireboxStokeSec = Math.max(0, state.fireboxStokeSec - dt);
  }

  // Westinghouse air brake pipe pressure response (PSI)
  const targetPipePsi =
    state.brakeMode === 'emergency' ? 0 : state.brakeMode === 'service' ? 64 : 90;
  const pipeRate = state.brakeMode === 'emergency' ? 95 : state.brakeMode === 'service' ? 22 : 16;
  const pipeDiff = targetPipePsi - state.brakePipePsi;
  state.brakePipePsi += Math.sign(pipeDiff) * Math.min(Math.abs(pipeDiff), pipeRate * dt);

  // Power availability by propulsion system
  let powerFactor = 1.0;
  if (state.archetype === 'bullet_shinkansen') {
    const contact = state.pantographDeploy01 > 0.72;
    state.catenaryKv = contact ? 25.0 : 0.0;
    powerFactor = contact ? 1.0 : 0.0;
  } else if (state.archetype === 'steam_pacific') {
    const steamDraw = (state.throttleNotch / 8) * 3.8 + (state.hornActiveSec > 0 ? 4.5 : 0);
    const fireboxGen = state.fireboxStokeSec > 0 ? 9.5 : 3.6;
    state.boilerPsi = Math.min(265, Math.max(140, state.boilerPsi + (fireboxGen - steamDraw) * dt));
    state.boilerWaterPct = Math.max(42, Math.min(92, state.boilerWaterPct - (steamDraw * 0.015 - 0.01) * dt));
    powerFactor = Math.min(1.05, Math.max(0.45, state.boilerPsi / 245));
  } else {
    // SD70 V16 prime mover RPM (250 idle to 905 Notch 8)
    const targetRpm = 250 + state.throttleNotch * 82;
    state.dieselRpm += (targetRpm - state.dieselRpm) * Math.min(1, dt * 2.8);
    powerFactor = 0.75 + 0.25 * (state.dieselRpm / 905);
  }

  // Reverser & door safety interlock
  const dir = state.reverser === 'FWD' ? 1 : state.reverser === 'REV' ? -1 : 0;
  const notchNorm = state.doorsOpen ? 0 : state.throttleNotch / 8;

  // Constant-force below corner speed, constant-power curve above corner speed: F = P / v
  const speedMsAbs = Math.abs(state.speedKmh) / 3.6;
  const powerLimitedKn =
    speedMsAbs > 2.0
      ? (spec.continuousPowerKw * notchNorm * powerFactor) / speedMsAbs
      : spec.maxTractiveEffortKn * notchNorm * powerFactor;
  const appliedTractiveKn =
    dir === 0 || state.brakeMode !== 'release'
      ? 0
      : Math.min(spec.maxTractiveEffortKn * notchNorm * powerFactor, powerLimitedKn);

  state.tractiveEffortKn = Number((appliedTractiveKn * (dir === 0 ? 0 : 1)).toFixed(1));

  // Davis resistance + Westinghouse pneumatic braking force
  const davisKn = computeDavisResistanceKn(
    state.speedKmh,
    totalMassTonnes,
    carCount,
    spec.isStreamlined,
  );
  const brakeReductionPsi = Math.max(0, 90 - state.brakePipePsi);
  const brakeKn =
    state.brakeMode === 'emergency'
      ? totalMassTonnes * 1.45
      : state.brakeMode === 'service'
        ? totalMassTonnes * 0.78
        : brakeReductionPsi * 1.2;

  const signedDriveKn = dir * appliedTractiveKn;
  const motionSign = Math.abs(state.speedKmh) > 0.05 ? Math.sign(state.speedKmh) : dir;
  const resistiveKn = davisKn + brakeKn;

  // Net force in kN -> acceleration in m/s^2 (1 kN / 1 tonne = 1 m/s^2)
  let netKn = signedDriveKn;
  if (Math.abs(state.speedKmh) > 0.05) {
    netKn -= motionSign * resistiveKn;
  } else if (Math.abs(signedDriveKn) <= resistiveKn) {
    netKn = 0;
    state.speedKmh = 0;
  }

  // Scale responsiveness nicely for interactive studio preview while preserving authentic ratios
  const visualAccelScale = 4.2;
  const accelMs2 = (netKn / totalMassTonnes) * visualAccelScale;
  const prevSpeedMs = state.speedKmh / 3.6;
  let nextSpeedMs = prevSpeedMs + accelMs2 * dt;

  // Prevent braking from reversing direction across zero
  if (Math.abs(signedDriveKn) < 0.01 && Math.sign(prevSpeedMs) !== 0 && Math.sign(nextSpeedMs) !== Math.sign(prevSpeedMs)) {
    nextSpeedMs = 0;
  }

  const maxSpeedMs = spec.maxSpeedKmh / 3.6;
  nextSpeedMs = Math.max(-maxSpeedMs * 0.45, Math.min(maxSpeedMs, nextSpeedMs));
  state.speedKmh = Number((nextSpeedMs * 3.6).toFixed(1));

  // Integrate wheel rotation angle: omega = v / r
  const omegaRadS = nextSpeedMs / Math.max(0.2, spec.wheelRadiusM);
  state.wheelPhaseRad = (state.wheelPhaseRad + omegaRadS * dt) % (Math.PI * 2000);
  state.odometerKm = Number((state.odometerKm + (Math.abs(nextSpeedMs) * dt) / 1000).toFixed(3));
}
