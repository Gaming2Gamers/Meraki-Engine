import { hash01 } from '../../utils/hash';

// ============================================================================
// 1. BARISTA 9-BAR DUAL-BOILER ESPRESSO MACHINE (`appliance_espresso_machine_v1`)
// ============================================================================
export interface EspressoSimState {
  archetype: 0 | 1 | 2;
  brewing: boolean;
  preInfuse: boolean;
  steaming: boolean;
  portafilterLocked: boolean;
  brewBar: number;
  steamBar: number;
  boilerTempC: number;
  shotTimerSec: number;
  cupFill01: number;
  shotsPulled: number;
}

export function createInitialEspressoState(
  archetypeRaw = 0,
  brewingInit = true,
): EspressoSimState {
  const archetype = (Math.max(0, Math.min(2, Math.round(archetypeRaw))) as 0 | 1 | 2);
  return {
    archetype,
    brewing: brewingInit,
    preInfuse: false,
    steaming: false,
    portafilterLocked: true,
    brewBar: brewingInit ? 9.1 : 0,
    steamBar: 1.45,
    boilerTempC: archetype === 2 ? 92.5 : 93.4,
    shotTimerSec: brewingInit ? 14.2 : 0,
    cupFill01: brewingInit ? 0.55 : 0.15,
    shotsPulled: 1,
  };
}

export function stepEspressoSim(state: EspressoSimState, dt: number): EspressoSimState {
  const clampedDt = Math.max(0, Math.min(0.1, dt));
  const activeBrew = state.brewing && state.portafilterLocked;
  const targetBrewBar = !state.portafilterLocked
    ? 0
    : activeBrew
      ? state.preInfuse
        ? 3.2
        : 9.2
      : 0;
  const alpha = 1 - Math.exp(-6.5 * clampedDt);
  const brewBar = state.brewBar + (targetBrewBar - state.brewBar) * alpha;
  const targetSteamBar = state.steaming ? 1.25 : 1.48;
  const steamBar = state.steamBar + (targetSteamBar - state.steamBar) * (1 - Math.exp(-3 * clampedDt));

  let shotTimerSec = state.shotTimerSec;
  let cupFill01 = state.cupFill01;
  let brewing = state.brewing;
  let shotsPulled = state.shotsPulled;

  if (activeBrew) {
    shotTimerSec += clampedDt;
    const flowRate = state.preInfuse ? 0.012 : 0.032;
    cupFill01 = Math.min(1, cupFill01 + flowRate * clampedDt);
    if (shotTimerSec >= 28.5) {
      shotTimerSec = 0;
      cupFill01 = 0.22;
      shotsPulled += 1;
    }
  }

  return {
    ...state,
    brewing,
    brewBar: Number(brewBar.toFixed(2)),
    steamBar: Number(steamBar.toFixed(2)),
    shotTimerSec: Number(shotTimerSec.toFixed(1)),
    cupFill01: Number(cupFill01.toFixed(3)),
    shotsPulled,
  };
}

// ============================================================================
// 2. FOLDABLE 4K CINEMA & SAR THERMAL QUADCOPTER (`aircraft_quadcopter_drone_v1`)
// ============================================================================
export interface QuadcopterSimState {
  archetype: 0 | 1 | 2;
  motorsArmed: boolean;
  armsFolded: boolean;
  gimbalNadir: boolean;
  strobeActive: boolean;
  propPhaseRad: number;
  armFold01: number;
  gimbalPitchDeg: number;
  hoverOffsetM: number;
  motorRpm: number;
  batteryPct: number;
}

export function createInitialQuadcopterState(
  archetypeRaw = 0,
  armedInit = true,
  foldedInit = false,
): QuadcopterSimState {
  const archetype = (Math.max(0, Math.min(2, Math.round(archetypeRaw))) as 0 | 1 | 2);
  const armsFolded = foldedInit && archetype !== 2;
  const motorsArmed = armedInit && !armsFolded;
  return {
    archetype,
    motorsArmed,
    armsFolded,
    gimbalNadir: false,
    strobeActive: archetype === 0,
    propPhaseRad: 0,
    armFold01: armsFolded ? 1 : 0,
    gimbalPitchDeg: -12,
    hoverOffsetM: 0,
    motorRpm: motorsArmed ? (archetype === 2 ? 14800 : 6400) : 0,
    batteryPct: 88,
  };
}

export function stepQuadcopterSim(
  state: QuadcopterSimState,
  dt: number,
  elapsed: number,
): QuadcopterSimState {
  const clampedDt = Math.max(0, Math.min(0.1, dt));
  const targetFold = state.armsFolded && state.archetype !== 2 ? 1 : 0;
  const armFold01 = state.armFold01 + (targetFold - state.armFold01) * (1 - Math.exp(-8 * clampedDt));
  const canSpin = state.motorsArmed && armFold01 < 0.15;
  const targetRpm = canSpin ? (state.archetype === 2 ? 14800 : 6400) : 0;
  const motorRpm = state.motorRpm + (targetRpm - state.motorRpm) * (1 - Math.exp(-5.5 * clampedDt));
  const omega = (motorRpm / 60) * Math.PI * 2 * 0.08;
  const propPhaseRad = (state.propPhaseRad + omega * clampedDt) % (Math.PI * 200);
  const targetPitch = state.gimbalNadir ? -88 : -12;
  const gimbalPitchDeg =
    state.gimbalPitchDeg + (targetPitch - state.gimbalPitchDeg) * (1 - Math.exp(-7 * clampedDt));
  const hoverOffsetM = canSpin ? Math.sin(elapsed * 2.4) * 0.012 : 0;

  return {
    ...state,
    armFold01: Number(armFold01.toFixed(4)),
    motorRpm: Math.round(motorRpm),
    propPhaseRad,
    gimbalPitchDeg: Number(gimbalPitchDeg.toFixed(1)),
    hoverOffsetM,
  };
}

// ============================================================================
// 3. SMART FRONT-LOAD WASHER-DRYER (`hk_washer_dryer_v1`)
// ============================================================================
export type WasherMode = 'tumble_wash' | 'high_spin' | 'stopped';

export interface WasherDryerSimState {
  archetype: 0 | 1 | 2;
  mode: WasherMode;
  doorOpen: boolean;
  drawerOpen: boolean;
  filterOpen: boolean;
  drumAngleRad: number;
  doorOpen01: number;
  drawerOut01: number;
  filterOpen01: number;
  drumRpm: number;
  waterTempC: number;
}

export function createInitialWasherState(
  archetypeRaw = 0,
  spinModeInit = 1,
): WasherDryerSimState {
  const archetype = (Math.max(0, Math.min(2, Math.round(archetypeRaw))) as 0 | 1 | 2);
  const mode: WasherMode = spinModeInit >= 2 ? 'high_spin' : spinModeInit === 1 ? 'tumble_wash' : 'stopped';
  return {
    archetype,
    mode,
    doorOpen: false,
    drawerOpen: false,
    filterOpen: false,
    drumAngleRad: 0,
    doorOpen01: 0,
    drawerOut01: 0,
    filterOpen01: 0,
    drumRpm: mode === 'high_spin' ? 1200 : mode === 'tumble_wash' ? 48 : 0,
    waterTempC: archetype === 2 ? 75 : archetype === 0 ? 60 : 40,
  };
}

export function stepWasherDryerSim(
  state: WasherDryerSimState,
  dt: number,
  elapsed: number,
): WasherDryerSimState {
  const clampedDt = Math.max(0, Math.min(0.1, dt));
  // Safety door interlock: door cannot open while drum is actively tumbling/spinning
  const effectiveDoorOpen = state.mode === 'stopped' ? state.doorOpen : false;
  const doorOpen01 =
    state.doorOpen01 + ((effectiveDoorOpen ? 1 : 0) - state.doorOpen01) * (1 - Math.exp(-7 * clampedDt));
  const drawerOut01 =
    state.drawerOut01 + ((state.drawerOpen ? 1 : 0) - state.drawerOut01) * (1 - Math.exp(-8 * clampedDt));
  const filterOpen01 =
    state.filterOpen01 + ((state.filterOpen ? 1 : 0) - state.filterOpen01) * (1 - Math.exp(-8 * clampedDt));

  const targetRpm =
    doorOpen01 > 0.08
      ? 0
      : state.mode === 'high_spin'
        ? 1200
        : state.mode === 'tumble_wash'
          ? 48
          : 0;
  const drumRpm = state.drumRpm + (targetRpm - state.drumRpm) * (1 - Math.exp(-4.5 * clampedDt));
  const direction = state.mode === 'tumble_wash' ? (Math.sin(elapsed * 0.7) >= 0 ? 1 : -1) : 1;
  const visualAngularVel =
    state.mode === 'high_spin'
      ? 16.5
      : state.mode === 'tumble_wash'
        ? 2.8 * direction
        : 0;
  const drumAngleRad = state.drumAngleRad + (drumRpm > 2 ? visualAngularVel * clampedDt : 0);

  return {
    ...state,
    doorOpen: effectiveDoorOpen,
    drumAngleRad,
    doorOpen01: Number(doorOpen01.toFixed(4)),
    drawerOut01: Number(drawerOut01.toFixed(4)),
    filterOpen01: Number(filterOpen01.toFixed(4)),
    drumRpm: Math.round(drumRpm),
  };
}

// ============================================================================
// 4. 20V BRUSHLESS HAMMER DRILL & PLANETARY DRIVER (`tool_cordless_drill_v1`)
// ============================================================================
export interface CordlessDrillSimState {
  archetype: 0 | 1 | 2;
  triggerPulled: boolean;
  reverseDir: boolean;
  highGear: boolean;
  driverBitMode: boolean;
  batteryDetached: boolean;
  chuckAngleRad: number;
  batterySlide01: number;
  spindleRpm: number;
  torqueNm: number;
  clutchSetting: number;
}

export function createInitialDrillState(
  archetypeRaw = 0,
  spinningInit = true,
  clutchRaw = 14,
): CordlessDrillSimState {
  const archetype = (Math.max(0, Math.min(2, Math.round(archetypeRaw))) as 0 | 1 | 2);
  const clutchSetting = Math.max(1, Math.min(21, Math.round(clutchRaw)));
  return {
    archetype,
    triggerPulled: spinningInit,
    reverseDir: false,
    highGear: true,
    driverBitMode: archetype === 2,
    batteryDetached: false,
    chuckAngleRad: 0,
    batterySlide01: 0,
    spindleRpm: spinningInit ? (archetype === 2 ? 1500 : 2000) : 0,
    torqueNm: archetype === 1 ? 95 : archetype === 0 ? 78 : 38,
    clutchSetting,
  };
}

export function stepCordlessDrillSim(state: CordlessDrillSimState, dt: number): CordlessDrillSimState {
  const clampedDt = Math.max(0, Math.min(0.1, dt));
  const batterySlide01 =
    state.batterySlide01 +
    ((state.batteryDetached ? 1 : 0) - state.batterySlide01) * (1 - Math.exp(-8 * clampedDt));
  const energized = state.triggerPulled && !state.batteryDetached && batterySlide01 < 0.2;
  const maxRpm = state.highGear ? (state.archetype === 2 ? 1500 : 2000) : 550;
  const targetRpm = energized ? maxRpm : 0;
  const spindleRpm = state.spindleRpm + (targetRpm - state.spindleRpm) * (1 - Math.exp(-9 * clampedDt));
  const dirSign = state.reverseDir ? -1 : 1;
  const visualSpeed = (spindleRpm / 2000) * 22 * dirSign;
  const chuckAngleRad = state.chuckAngleRad + visualSpeed * clampedDt;

  return {
    ...state,
    batterySlide01: Number(batterySlide01.toFixed(4)),
    spindleRpm: Math.round(spindleRpm),
    chuckAngleRad,
  };
}

// ============================================================================
// 5. 1536Wh LiFePO4 SOLAR POWER STATION (`elec_solar_power_station_v1`)
// ============================================================================
export interface SolarStationSimState {
  archetype: 0 | 1 | 2;
  solarDeployed: boolean;
  acInverterOn: boolean;
  dcBusOn: boolean;
  floodlightMode: 0 | 1 | 2; // 0 = off, 1 = warm camp flood, 2 = rescue amber beacon
  solarDeploy01: number;
  fanAngleRad: number;
  solarInputWatts: number;
  loadOutputWatts: number;
  socPct: number;
  capacityWh: number;
}

export function createInitialSolarStationState(
  archetypeRaw = 0,
  solarDeployedInit = true,
): SolarStationSimState {
  const archetype = (Math.max(0, Math.min(2, Math.round(archetypeRaw))) as 0 | 1 | 2);
  const capacityWh = archetype === 2 ? 768 : 1536;
  return {
    archetype,
    solarDeployed: solarDeployedInit,
    acInverterOn: true,
    dcBusOn: true,
    floodlightMode: archetype === 1 ? 2 : 1,
    solarDeploy01: solarDeployedInit ? 1 : 0,
    fanAngleRad: 0,
    solarInputWatts: solarDeployedInit ? (archetype === 2 ? 110 : 215) : 0,
    loadOutputWatts: 340,
    socPct: 84,
    capacityWh,
  };
}

export function stepSolarStationSim(state: SolarStationSimState, dt: number): SolarStationSimState {
  const clampedDt = Math.max(0, Math.min(0.1, dt));
  const solarDeploy01 =
    state.solarDeploy01 +
    ((state.solarDeployed ? 1 : 0) - state.solarDeploy01) * (1 - Math.exp(-6.5 * clampedDt));
  const peakSolar = state.archetype === 2 ? 110 : 215;
  const solarInputWatts = Math.round(peakSolar * solarDeploy01);
  const acWatts = state.acInverterOn ? (state.archetype === 1 ? 420 : 260) : 0;
  const dcWatts = state.dcBusOn ? 68 : 0;
  const lightWatts = state.floodlightMode > 0 ? 12 : 0;
  const loadOutputWatts = acWatts + dcWatts + lightWatts;
  const fanSpeed = state.acInverterOn ? 14 : 0;
  const fanAngleRad = state.fanAngleRad + fanSpeed * clampedDt;

  return {
    ...state,
    solarDeploy01: Number(solarDeploy01.toFixed(4)),
    solarInputWatts,
    loadOutputWatts,
    fanAngleRad,
  };
}

// ============================================================================
// 6. TABLETOP BATTLEMENT DICE TOWER & D20 VAULT (`arch_dice_tower_vault_v1`)
// ============================================================================
export interface DiceTowerSimState {
  archetype: 0 | 1 | 2;
  seed: number;
  rollCount: number;
  lastRollValue: number;
  isCrit20: boolean;
  rollingProgress01: number; // 0..1 along baffle drop -> tray rest at 1.0
  trayFolded: boolean;
  trayFold01: number;
  baffleCutaway: boolean;
}

export function computeDeterministicD20Roll(seed: number, rollIndex: number): number {
  const h = hash01(9100 + rollIndex * 37, seed);
  return Math.max(1, Math.min(20, Math.floor(h * 20) + 1));
}

export function createInitialDiceTowerState(
  archetypeRaw = 0,
  seed = 9601,
): DiceTowerSimState {
  const archetype = (Math.max(0, Math.min(2, Math.round(archetypeRaw))) as 0 | 1 | 2);
  const initialVal = computeDeterministicD20Roll(seed, 1);
  return {
    archetype,
    seed,
    rollCount: 1,
    lastRollValue: initialVal,
    isCrit20: initialVal === 20,
    rollingProgress01: 1,
    trayFolded: false,
    trayFold01: 0,
    baffleCutaway: false,
  };
}

export function triggerD20Roll(state: DiceTowerSimState, forceCrit20 = false): DiceTowerSimState {
  const nextCount = state.rollCount + 1;
  const val = forceCrit20 ? 20 : computeDeterministicD20Roll(state.seed, nextCount);
  return {
    ...state,
    trayFolded: false,
    rollCount: nextCount,
    lastRollValue: val,
    isCrit20: val === 20,
    rollingProgress01: 0,
  };
}

/**
 * Computes deterministic 3D local position `(x, y, z)` and spin `(rx, ry, rz)` for the D20
 * dropping down the tower funnel (`z = -0.055`), bouncing off 3 alternating 32° baffles,
 * and rolling to a stop in the velvet tray (`z = +0.085, y = 0.030`).
 */
export function sampleD20Trajectory(progress01: number, rollCount: number): {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
} {
  const t = Math.max(0, Math.min(1, progress01));
  const laneJitter = ((rollCount % 3) - 1) * 0.018;

  if (t < 0.22) {
    // Drop from top battlements into Baffle #1
    const u = t / 0.22;
    return {
      x: -0.014 * u,
      y: 0.245 - 0.065 * u,
      z: -0.058 + 0.008 * u,
      rx: u * 4.2,
      ry: u * 3.1,
      rz: u * 2.4,
    };
  }
  if (t < 0.46) {
    // Bounce across Baffle #1 -> Baffle #2
    const u = (t - 0.22) / 0.24;
    return {
      x: -0.014 + 0.03 * u,
      y: 0.18 - 0.055 * u + Math.sin(u * Math.PI) * 0.008,
      z: -0.05 + 0.012 * u,
      rx: 4.2 + u * 5.0,
      ry: 3.1 - u * 4.2,
      rz: 2.4 + u * 3.8,
    };
  }
  if (t < 0.7) {
    // Bounce across Baffle #2 -> Exit Ramp Baffle #3
    const u = (t - 0.46) / 0.24;
    return {
      x: 0.016 - 0.016 * u + laneJitter * 0.4,
      y: 0.125 - 0.082 * u + Math.sin(u * Math.PI) * 0.006,
      z: -0.038 + 0.048 * u,
      rx: 9.2 + u * 5.4,
      ry: -1.1 + u * 4.0,
      rz: 6.2 + u * 4.1,
    };
  }
  // Roll out through gothic archway onto velvet tray floor & settle
  const u = Math.max(0, Math.min(1, (t - 0.7) / 0.3));
  const ease = 1 - Math.pow(1 - u, 2.4);
  return {
    x: laneJitter * (0.4 + 0.6 * ease),
    y: 0.043 - 0.013 * ease + Math.sin(u * Math.PI) * (1 - ease) * 0.008,
    z: 0.01 + 0.082 * ease,
    rx: 14.6 + ease * 3.2,
    ry: 2.9 + ease * (rollCount * 1.15),
    rz: 10.3 + ease * 2.1,
  };
}

export function stepDiceTowerSim(state: DiceTowerSimState, dt: number): DiceTowerSimState {
  const clampedDt = Math.max(0, Math.min(0.1, dt));
  const trayFold01 =
    state.trayFold01 +
    ((state.trayFolded && state.rollingProgress01 >= 0.99 ? 1 : 0) - state.trayFold01) *
      (1 - Math.exp(-7.5 * clampedDt));
  const rollingProgress01 =
    state.rollingProgress01 < 1
      ? Math.min(1, state.rollingProgress01 + clampedDt * 0.88)
      : 1;

  return {
    ...state,
    trayFold01: Number(trayFold01.toFixed(4)),
    rollingProgress01: Number(rollingProgress01.toFixed(4)),
  };
}
