/**
 * Pure decoupled thermal-magnetic (UL 489 I²t inverse-time + instantaneous magnetic)
 * circuit breaker physics & archetype definitions for `elec_circuit_breaker_v1`.
 */

export type BreakerArchetypeId = 'standard_1p_20a' | 'double_pole_40a' | 'afci_gfci_20a';
export type BreakerMechanismState = 'on' | 'off' | 'tripped';
export type BreakerTripCause = 'none' | 'manual' | 'thermal_overload' | 'magnetic_short' | 'gfci_test';

export interface BreakerArchetypeSpec {
  index: 0 | 1 | 2;
  id: BreakerArchetypeId;
  label: string;
  shortLabel: string;
  poles: 1 | 2;
  ratedAmps: 20 | 40;
  voltageLabel: string;
  aicRatingKa: number;
  hasElectronicsPcb: boolean;
  /** Real 3x museum teaching scale dimensions (meters): X = back-to-front depth, Y = height, Z = pole width */
  depthM: number;
  heightM: number;
  widthM: number;
  magneticTripMultiple: number;
  massKg: number;
  description: string;
}

export const CIRCUIT_BREAKER_ARCHETYPES: BreakerArchetypeSpec[] = [
  {
    index: 0,
    id: 'standard_1p_20a',
    label: '20A 1-Pole Thermal-Magnetic',
    shortLabel: '20A 1P',
    poles: 1,
    ratedAmps: 20,
    voltageLabel: '120V AC · 1P',
    aicRatingKa: 10,
    hasElectronicsPcb: false,
    depthM: 0.24,
    heightM: 0.23,
    widthM: 0.088,
    magneticTripMultiple: 6.5,
    massKg: 0.14,
    description:
      'Classic molded-case single-pole branch breaker (3× cutaway scale). Slice on Z-axis or Explode to inspect bimetallic strip, trip coil, silver contacts, braided shunt & 7-plate de-ion arc chute.',
  },
  {
    index: 1,
    id: 'double_pole_40a',
    label: '40A 2-Pole 240V Breaker',
    shortLabel: '40A 2P',
    poles: 2,
    ratedAmps: 40,
    voltageLabel: '120/240V AC · 2P',
    aicRatingKa: 10,
    hasElectronicsPcb: false,
    depthM: 0.24,
    heightM: 0.23,
    widthM: 0.172,
    magneticTripMultiple: 7.0,
    massKg: 0.29,
    description:
      'Common-trip double-pole 240V range/oven breaker (3× cutaway scale) with tied handle bridge, dual parallel contact chambers, dual bimetallic heaters & dual de-ion arc chutes.',
  },
  {
    index: 2,
    id: 'afci_gfci_20a',
    label: '20A Dual-Function AFCI/GFCI',
    shortLabel: '20A DF',
    poles: 1,
    ratedAmps: 20,
    voltageLabel: '120V AC · DF',
    aicRatingKa: 10,
    hasElectronicsPcb: true,
    depthM: 0.285,
    heightM: 0.235,
    widthM: 0.092,
    magneticTripMultiple: 6.5,
    massKg: 0.21,
    description:
      'Extended dual-function AFCI/GFCI breaker (3× cutaway scale) housing a green FR-4 sense PCB, toroidal ferrite differential CT ring, MOV surge suppressor, purple TEST button & coiled neutral pigtail.',
  },
];

export interface BreakerSimState {
  mechState: BreakerMechanismState;
  loadAmps: number;
  /** Normalized bimetallic thermal heating [0..1]; trips at >= 1.0 */
  heat01: number;
  /** Contact separation visual [0 = closed, 1 = snapped open] */
  contactOpen01: number;
  /** Magnetic solenoid plunger stroke [0 = rest, 1 = slammed] */
  plungerStroke01: number;
  /** Live arc-flash intensity in de-ion arc chute [0..1] */
  arcIntensity01: number;
  tripCause: BreakerTripCause;
  tripCount: number;
  elapsedSec: number;
}

export function getBreakerArchetype(index = 0): BreakerArchetypeSpec {
  const clamped = Math.max(0, Math.min(CIRCUIT_BREAKER_ARCHETYPES.length - 1, Math.round(index)));
  return CIRCUIT_BREAKER_ARCHETYPES[clamped];
}

export function createInitialBreakerSimState(
  initialLoadAmps = 12,
  mechState: BreakerMechanismState = 'on',
): BreakerSimState {
  return {
    mechState,
    loadAmps: Math.max(0, initialLoadAmps),
    heat01: Math.min(0.45, Math.max(0, (initialLoadAmps / 20) * 0.22)),
    contactOpen01: mechState === 'on' ? 0 : 1,
    plungerStroke01: 0,
    arcIntensity01: 0,
    tripCause: mechState === 'tripped' ? 'thermal_overload' : 'none',
    tripCount: 0,
    elapsedSec: 0,
  };
}

/**
 * Advances UL 489-inspired inverse-time I²t thermal bimetallic heating and
 * instantaneous magnetic solenoid tripping by `dt` seconds.
 */
export function stepBreakerPhysics(
  state: BreakerSimState,
  spec: BreakerArchetypeSpec,
  dt: number,
): BreakerSimState {
  const clampedDt = Math.max(0, Math.min(0.25, dt));
  const next: BreakerSimState = { ...state, elapsedSec: state.elapsedSec + clampedDt };

  if (next.mechState === 'on') {
    const ratio = next.loadAmps / Math.max(1, spec.ratedAmps);

    // 1. Instantaneous magnetic trip (>6.5× - 7.0× rated current!)
    if (ratio >= spec.magneticTripMultiple) {
      next.mechState = 'tripped';
      next.tripCause = 'magnetic_short';
      next.tripCount += 1;
      next.plungerStroke01 = 1.0;
      next.contactOpen01 = 1.0;
      next.arcIntensity01 = 1.0;
      next.heat01 = Math.min(1, next.heat01 + 0.35);
      return next;
    }

    // 2. Inverse-time I²t thermal bimetallic strip heating & cooling
    if (ratio > 1.05) {
      const excess = ratio * ratio - 1.0;
      // Tuned so 2.5x trips in ~3.5s (satisfying live demo without stalling)
      next.heat01 = Math.min(1.0, next.heat01 + excess * 0.055 * clampedDt);
    } else {
      const targetEq = Math.min(0.32, ratio * ratio * 0.28);
      next.heat01 += (targetEq - next.heat01) * Math.min(1, clampedDt * 0.85);
    }

    if (next.heat01 >= 1.0) {
      next.mechState = 'tripped';
      next.tripCause = 'thermal_overload';
      next.tripCount += 1;
      next.contactOpen01 = 1.0;
      next.arcIntensity01 = 0.85;
      return next;
    }

    next.contactOpen01 = Math.max(0, next.contactOpen01 - clampedDt * 12);
    next.plungerStroke01 = Math.max(0, next.plungerStroke01 - clampedDt * 8);
    next.arcIntensity01 = Math.max(0, next.arcIntensity01 - clampedDt * 3.2);
  } else {
    // Open or tripped: de-energized bimetallic strip cools down slowly
    next.heat01 = Math.max(0, next.heat01 - clampedDt * 0.14);
    next.contactOpen01 = Math.min(1, next.contactOpen01 + clampedDt * 14);
    next.plungerStroke01 = Math.max(0, next.plungerStroke01 - clampedDt * 3.6);
    next.arcIntensity01 = Math.max(0, next.arcIntensity01 - clampedDt * 2.2);
  }

  return next;
}

export function triggerBreakerManualToggle(
  state: BreakerSimState,
  _spec: BreakerArchetypeSpec,
): BreakerSimState {
  // Real breakers require flipping from TRIPPED -> OFF before re-closing to ON
  if (state.mechState === 'tripped') {
    return {
      ...state,
      mechState: 'off',
      tripCause: 'manual',
      contactOpen01: 1,
      plungerStroke01: 0,
    };
  }
  if (state.mechState === 'on') {
    return {
      ...state,
      mechState: 'off',
      tripCause: 'manual',
      contactOpen01: 1,
      arcIntensity01: state.loadAmps > 5 ? Math.min(0.6, state.loadAmps / 40) : 0,
    };
  }
  return {
    ...state,
    mechState: 'on',
    tripCause: 'none',
    contactOpen01: 0,
    plungerStroke01: 0,
  };
}

export function triggerBreakerGfciTest(state: BreakerSimState): BreakerSimState {
  if (state.mechState !== 'on') return state;
  return {
    ...state,
    mechState: 'tripped',
    tripCause: 'gfci_test',
    tripCount: state.tripCount + 1,
    contactOpen01: 1,
    plungerStroke01: 0.9,
    arcIntensity01: 0.45,
  };
}

export function estimateBimetallicTempC(heat01: number): number {
  return Math.round(24 + Math.max(0, Math.min(1, heat01)) * 148);
}

export function getBreakerStatusLabel(state: BreakerSimState, spec: BreakerArchetypeSpec): string {
  if (state.mechState === 'tripped') {
    if (state.tripCause === 'magnetic_short') return 'MAGNETIC TRIP';
    if (state.tripCause === 'gfci_test') return 'GFCI/AFCI TRIP';
    return 'THERMAL TRIP';
  }
  if (state.mechState === 'off') return 'OFF (OPEN)';
  if (state.loadAmps > spec.ratedAmps * 1.05) return 'OVERLOAD HEATING';
  return 'ON (CLOSED)';
}
