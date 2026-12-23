/**
 * Pure decoupled split-phase 120/240V electrical service panel physics,
 * NEC load schedule, busbar mapping & troubleshooting fault solver for
 * `elec_service_panel_200a_v1`.
 */

export type ServicePanelArchetypeId = 'main_200a' | 'meter_main_200a' | 'subpanel_100a';
export type BreakerState = 'on' | 'off' | 'tripped';
export type BreakerProtection = 'standard' | 'afci' | 'gfci' | 'dual';
export type PanelScenarioId = 'normal' | 'overload_trip' | 'gfci_fault' | 'phase_imbalance' | 'bond_fault';
export type PanelHealthStatus =
  | 'NOMINAL'
  | 'HIGH_LOAD'
  | 'UNBALANCED'
  | 'OVERLOAD'
  | 'GFCI_FAULT'
  | 'BOND_FAULT'
  | 'MAIN_OFF';

export interface ServicePanelArchetypeSpec {
  index: 0 | 1 | 2;
  id: ServicePanelArchetypeId;
  label: string;
  shortLabel: string;
  nemaRating: string;
  mainAmps: 100 | 200;
  spaces: number;
  rowsPerSide: number;
  widthM: number;
  heightM: number;
  depthM: number;
  defaultBonded: boolean;
  hasMeterSocket: boolean;
  hasRainHood: boolean;
  massKg: number;
  enclosureHex: string;
  description: string;
}

export const SERVICE_PANEL_ARCHETYPES: ServicePanelArchetypeSpec[] = [
  {
    index: 0,
    id: 'main_200a',
    label: '200A Main Load Center',
    shortLabel: '200A Main',
    nemaRating: 'NEMA 1 Indoor',
    mainAmps: 200,
    spaces: 16,
    rowsPerSide: 8,
    widthM: 0.368,
    heightM: 0.84,
    depthM: 0.102,
    defaultBonded: true,
    hasMeterSocket: false,
    hasRainHood: false,
    massKg: 18.4,
    enclosureHex: '#6c737c',
    description: 'ANSI 61 gray indoor steel load center with 200A main breaker, L1/L2 split-phase bus, bonded neutral & ground bars.',
  },
  {
    index: 1,
    id: 'meter_main_200a',
    label: '200A Meter-Main Combo',
    shortLabel: 'Meter-Main',
    nemaRating: 'NEMA 3R Outdoor',
    mainAmps: 200,
    spaces: 16,
    rowsPerSide: 8,
    widthM: 0.415,
    heightM: 0.96,
    depthM: 0.132,
    defaultBonded: true,
    hasMeterSocket: true,
    hasRainHood: true,
    massKg: 27.6,
    enclosureHex: '#5f6870',
    description: 'Weatherproof rain-tight outdoor utility meter-main combo with glass kWh socket, spinning disc & 200A disconnect.',
  },
  {
    index: 2,
    id: 'subpanel_100a',
    label: '100A Garage Sub-Panel',
    shortLabel: '100A Sub',
    nemaRating: 'NEMA 1 Sub-Panel',
    mainAmps: 100,
    spaces: 10,
    rowsPerSide: 5,
    widthM: 0.352,
    heightM: 0.62,
    depthM: 0.098,
    defaultBonded: false,
    hasMeterSocket: false,
    hasRainHood: false,
    massKg: 11.8,
    enclosureHex: '#737a84',
    description: 'Compact 4-wire workshop sub-panel with isolated neutral bar (green bonding screw removed per NEC 250.24).',
  },
];

export interface BranchBreakerSpec {
  id: string;
  slotLabel: string;
  label: string;
  shortLabel: string;
  side: 'left' | 'right';
  rowStart: number;
  poles: 1 | 2;
  /** 'L1', 'L2', or 'L1_L2' for 240V double-pole */
  phase: 'L1' | 'L2' | 'L1_L2';
  ratedAmps: 15 | 20 | 30 | 40 | 50;
  protection: BreakerProtection;
  /** Realistic steady load in amps per active hot leg */
  nominalAmps: number;
  /** Romex NM-B outer sheath color hex */
  romexHex: string;
  romexGauge: '14/2' | '12/2' | '10/2' | '10/3' | '8/3' | '6/3';
  defaultState: BreakerState;
}

export const MAIN_PANEL_BREAKERS: BranchBreakerSpec[] = [
  // Left column (Odd slots)
  {
    id: 'b_1',
    slotLabel: '1',
    label: 'Master Bedroom Lights & Outlets',
    shortLabel: 'Master BR',
    side: 'left',
    rowStart: 0,
    poles: 1,
    phase: 'L1',
    ratedAmps: 15,
    protection: 'afci',
    nominalAmps: 4.8,
    romexHex: '#e8e6de',
    romexGauge: '14/2',
    defaultState: 'on',
  },
  {
    id: 'b_3',
    slotLabel: '3',
    label: 'Kitchen Small Appl. #1',
    shortLabel: 'Kitchen 1',
    side: 'left',
    rowStart: 1,
    poles: 1,
    phase: 'L2',
    ratedAmps: 20,
    protection: 'dual',
    nominalAmps: 11.4,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  {
    id: 'b_5',
    slotLabel: '5',
    label: 'Bathroom GFCI Recepts',
    shortLabel: 'Bath GFCI',
    side: 'left',
    rowStart: 2,
    poles: 1,
    phase: 'L1',
    ratedAmps: 20,
    protection: 'gfci',
    nominalAmps: 6.2,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  {
    id: 'b_7',
    slotLabel: '7',
    label: 'Microwave & Pantry',
    shortLabel: 'Microwave',
    side: 'left',
    rowStart: 3,
    poles: 1,
    phase: 'L2',
    ratedAmps: 20,
    protection: 'standard',
    nominalAmps: 8.6,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  {
    id: 'b_9_11',
    slotLabel: '9-11',
    label: 'Electric Clothes Dryer (240V)',
    shortLabel: 'Dryer 240V',
    side: 'left',
    rowStart: 4,
    poles: 2,
    phase: 'L1_L2',
    ratedAmps: 30,
    protection: 'standard',
    nominalAmps: 18.5,
    romexHex: '#e67832',
    romexGauge: '10/3',
    defaultState: 'on',
  },
  {
    id: 'b_13',
    slotLabel: '13',
    label: 'Smoke Alarms & Hall Lights',
    shortLabel: 'Hall/Smk',
    side: 'left',
    rowStart: 6,
    poles: 1,
    phase: 'L1',
    ratedAmps: 15,
    protection: 'afci',
    nominalAmps: 2.1,
    romexHex: '#e8e6de',
    romexGauge: '14/2',
    defaultState: 'on',
  },
  {
    id: 'b_15',
    slotLabel: '15',
    label: 'Basement Sump Pump',
    shortLabel: 'Sump Pump',
    side: 'left',
    rowStart: 7,
    poles: 1,
    phase: 'L2',
    ratedAmps: 20,
    protection: 'gfci',
    nominalAmps: 4.5,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  // Right column (Even slots)
  {
    id: 'b_2',
    slotLabel: '2',
    label: 'Living Room & Entry',
    shortLabel: 'Living Rm',
    side: 'right',
    rowStart: 0,
    poles: 1,
    phase: 'L1',
    ratedAmps: 15,
    protection: 'afci',
    nominalAmps: 5.4,
    romexHex: '#e8e6de',
    romexGauge: '14/2',
    defaultState: 'on',
  },
  {
    id: 'b_4',
    slotLabel: '4',
    label: 'Kitchen Small Appl. #2',
    shortLabel: 'Kitchen 2',
    side: 'right',
    rowStart: 1,
    poles: 1,
    phase: 'L2',
    ratedAmps: 20,
    protection: 'dual',
    nominalAmps: 7.2,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  {
    id: 'b_6',
    slotLabel: '6',
    label: 'Garage & Exterior GFCI',
    shortLabel: 'Ext GFCI',
    side: 'right',
    rowStart: 2,
    poles: 1,
    phase: 'L1',
    ratedAmps: 20,
    protection: 'gfci',
    nominalAmps: 3.4,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  {
    id: 'b_8',
    slotLabel: '8',
    label: 'Dishwasher & Disposal',
    shortLabel: 'Dishwshr',
    side: 'right',
    rowStart: 3,
    poles: 1,
    phase: 'L2',
    ratedAmps: 20,
    protection: 'standard',
    nominalAmps: 9.1,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  {
    id: 'b_10_12',
    slotLabel: '10-12',
    label: 'Electric Range / Oven (240V)',
    shortLabel: 'Range 240V',
    side: 'right',
    rowStart: 4,
    poles: 2,
    phase: 'L1_L2',
    ratedAmps: 40,
    protection: 'standard',
    nominalAmps: 24.0,
    romexHex: '#2f343c',
    romexGauge: '8/3',
    defaultState: 'on',
  },
  {
    id: 'b_14_16',
    slotLabel: '14-16',
    label: 'Central A/C Condenser (240V)',
    shortLabel: 'HVAC 240V',
    side: 'right',
    rowStart: 6,
    poles: 2,
    phase: 'L1_L2',
    ratedAmps: 30,
    protection: 'standard',
    nominalAmps: 19.2,
    romexHex: '#e67832',
    romexGauge: '10/2',
    defaultState: 'on',
  },
];

export const SUBPANEL_BREAKERS: BranchBreakerSpec[] = [
  {
    id: 's_1',
    slotLabel: '1',
    label: 'Workshop Overhead LEDs',
    shortLabel: 'Shop LED',
    side: 'left',
    rowStart: 0,
    poles: 1,
    phase: 'L1',
    ratedAmps: 15,
    protection: 'standard',
    nominalAmps: 3.8,
    romexHex: '#e8e6de',
    romexGauge: '14/2',
    defaultState: 'on',
  },
  {
    id: 's_3',
    slotLabel: '3',
    label: 'Workbench GFCI Outlets',
    shortLabel: 'Bench GFCI',
    side: 'left',
    rowStart: 1,
    poles: 1,
    phase: 'L2',
    ratedAmps: 20,
    protection: 'gfci',
    nominalAmps: 8.4,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  {
    id: 's_5',
    slotLabel: '5',
    label: 'Air Compressor',
    shortLabel: 'Compressor',
    side: 'left',
    rowStart: 2,
    poles: 1,
    phase: 'L1',
    ratedAmps: 20,
    protection: 'standard',
    nominalAmps: 13.5,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  {
    id: 's_7_9',
    slotLabel: '7-9',
    label: 'Mini-Split Heat Pump (240V)',
    shortLabel: 'Mini-Split',
    side: 'left',
    rowStart: 3,
    poles: 2,
    phase: 'L1_L2',
    ratedAmps: 20,
    protection: 'standard',
    nominalAmps: 11.2,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
  {
    id: 's_2_4',
    slotLabel: '2-4',
    label: 'EV Level-2 Charger (240V)',
    shortLabel: 'EV 50A',
    side: 'right',
    rowStart: 0,
    poles: 2,
    phase: 'L1_L2',
    ratedAmps: 50,
    protection: 'gfci',
    nominalAmps: 32.0,
    romexHex: '#2f343c',
    romexGauge: '6/3',
    defaultState: 'on',
  },
  {
    id: 's_6',
    slotLabel: '6',
    label: 'Chest Freezer',
    shortLabel: 'Freezer',
    side: 'right',
    rowStart: 2,
    poles: 1,
    phase: 'L1',
    ratedAmps: 15,
    protection: 'standard',
    nominalAmps: 2.9,
    romexHex: '#e8e6de',
    romexGauge: '14/2',
    defaultState: 'on',
  },
  {
    id: 's_8',
    slotLabel: '8',
    label: 'Garage Door Openers',
    shortLabel: 'Doors',
    side: 'right',
    rowStart: 3,
    poles: 1,
    phase: 'L2',
    ratedAmps: 15,
    protection: 'afci',
    nominalAmps: 1.6,
    romexHex: '#e8e6de',
    romexGauge: '14/2',
    defaultState: 'on',
  },
  {
    id: 's_10',
    slotLabel: '10',
    label: 'Exterior Flood & GFCI',
    shortLabel: 'Yard GFCI',
    side: 'right',
    rowStart: 4,
    poles: 1,
    phase: 'L1',
    ratedAmps: 20,
    protection: 'gfci',
    nominalAmps: 4.1,
    romexHex: '#e5b93a',
    romexGauge: '12/2',
    defaultState: 'on',
  },
];

export function getServicePanelArchetype(archetypeParam = 0): ServicePanelArchetypeSpec {
  const idx = Math.max(0, Math.min(SERVICE_PANEL_ARCHETYPES.length - 1, Math.round(archetypeParam)));
  return SERVICE_PANEL_ARCHETYPES[idx];
}

export function getBreakersForArchetype(archetypeId: ServicePanelArchetypeId): BranchBreakerSpec[] {
  return archetypeId === 'subpanel_100a' ? SUBPANEL_BREAKERS : MAIN_PANEL_BREAKERS;
}

export interface ServicePanelRuntimeInput {
  archetype: ServicePanelArchetypeSpec;
  mainOn: boolean;
  bondingScrewInstalled: boolean;
  breakerStates: Record<string, BreakerState>;
  /** Extra multiplier simulating demand spikes (e.g. 1.0 normal, 1.35 overload) */
  loadFactor: number;
  /** Optional breaker ID currently experiencing a simulated ground-fault leakage */
  gfciFaultBreakerId: string | null;
  /** Active scenario label */
  scenario: PanelScenarioId;
  /** Per-breaker amp override used by phase imbalance scenario */
  extraLoadAmps?: Record<string, number>;
}

export interface ServicePanelTelemetry {
  l1Amps: number;
  l2Amps: number;
  neutralAmps: number;
  totalKw: number;
  loadPct: number;
  l1Volts: number;
  l2Volts: number;
  lineVolts240: number;
  balancePct: number;
  onCount: number;
  offCount: number;
  trippedCount: number;
  bondFault: boolean;
  gfciFaultActive: boolean;
  status: PanelHealthStatus;
  statusMessage: string;
  breakerCurrents: Record<string, number>;
  overloadedIds: string[];
}

export function createDefaultBreakerStates(archetypeId: ServicePanelArchetypeId): Record<string, BreakerState> {
  const out: Record<string, BreakerState> = {};
  for (const b of getBreakersForArchetype(archetypeId)) {
    out[b.id] = b.defaultState;
  }
  return out;
}

/**
 * Pure split-phase 120/240V busbar graph walker & NEC fault analyzer.
 * Computes L1/L2 currents, neutral imbalance |I_L1 - I_L2|, transformer IR voltage sag,
 * and flags NEC 250.24 objectionable neutral-ground bonding in sub-panels.
 */
export function evaluateServicePanelTelemetry(input: ServicePanelRuntimeInput): ServicePanelTelemetry {
  const breakers = getBreakersForArchetype(input.archetype.id);
  const breakerCurrents: Record<string, number> = {};
  const overloadedIds: string[] = [];

  let l1Amps = 0;
  let l2Amps = 0;
  let onCount = 0;
  let offCount = 0;
  let trippedCount = 0;

  for (const b of breakers) {
    const st = input.breakerStates[b.id] ?? b.defaultState;
    if (st === 'off') {
      offCount++;
      breakerCurrents[b.id] = 0;
      continue;
    }
    if (st === 'tripped') {
      trippedCount++;
      breakerCurrents[b.id] = 0;
      continue;
    }
    onCount++;
    if (!input.mainOn) {
      breakerCurrents[b.id] = 0;
      continue;
    }
    const extra = input.extraLoadAmps?.[b.id] ?? 0;
    const amps = Math.max(0, (b.nominalAmps * input.loadFactor) + extra);
    breakerCurrents[b.id] = Number(amps.toFixed(1));
    if (amps > b.ratedAmps * 1.02) {
      overloadedIds.push(b.id);
    }
    if (b.phase === 'L1') l1Amps += amps;
    else if (b.phase === 'L2') l2Amps += amps;
    else {
      l1Amps += amps;
      l2Amps += amps;
    }
  }

  const l1Rounded = Number(l1Amps.toFixed(1));
  const l2Rounded = Number(l2Amps.toFixed(1));
  const neutralAmps = input.mainOn ? Number(Math.abs(l1Rounded - l2Rounded).toFixed(1)) : 0;
  const maxLeg = Math.max(l1Rounded, l2Rounded);
  const loadPct = input.mainOn ? (maxLeg / input.archetype.mainAmps) * 100 : 0;

  // Service drop + transformer IR sag (more realistic than fixed 120.0V)
  const l1Volts = input.mainOn ? Number(Math.max(104, 120.6 - l1Rounded * 0.032 - neutralAmps * 0.015).toFixed(1)) : 0;
  const l2Volts = input.mainOn ? Number(Math.max(104, 120.6 - l2Rounded * 0.032 - neutralAmps * 0.015).toFixed(1)) : 0;
  const lineVolts240 = input.mainOn ? Number((l1Volts + l2Volts).toFixed(1)) : 0;

  const totalWatts = input.mainOn ? l1Rounded * l1Volts + l2Rounded * l2Volts : 0;
  const totalKw = Number((totalWatts / 1000).toFixed(2));
  const balanceDenom = l1Rounded + l2Rounded;
  const balancePct = balanceDenom < 0.5 ? 100 : Math.round((1 - Math.abs(l1Rounded - l2Rounded) / balanceDenom) * 100);

  // NEC 250.24(A)(5): Neutral MUST be bonded at the main service disconnect and ISOLATED at sub-panels!
  const isSubPanel = input.archetype.id === 'subpanel_100a';
  const bondFault = isSubPanel ? input.bondingScrewInstalled : !input.bondingScrewInstalled;

  const gfciFaultActive = Boolean(
    input.mainOn &&
    input.gfciFaultBreakerId &&
    (input.breakerStates[input.gfciFaultBreakerId] ?? 'on') === 'on',
  );

  let status: PanelHealthStatus = 'NOMINAL';
  let statusMessage = input.mainOn
    ? 'Split-phase 120/240V service healthy & balanced'
    : 'Main service disconnect OFF — panel de-energized';

  if (!input.mainOn) {
    status = 'MAIN_OFF';
  } else if (gfciFaultActive) {
    status = 'GFCI_FAULT';
    statusMessage = 'Ground fault leakage >5mA detected — TEST/reset affected GFCI';
  } else if (bondFault) {
    status = 'BOND_FAULT';
    statusMessage = isSubPanel
      ? 'NEC 250.24 Fault: remove green bonding screw in sub-panel!'
      : 'NEC 250.24 Fault: install green main bonding screw at service entrance!';
  } else if (overloadedIds.length > 0 || loadPct >= 95) {
    status = 'OVERLOAD';
    statusMessage = 'Thermal overload detected — trip or shed heavy circuits!';
  } else if (neutralAmps >= 22 && balancePct < 70) {
    status = 'UNBALANCED';
    statusMessage = `Phase imbalance: ${neutralAmps.toFixed(1)}A returning on neutral conductor`;
  } else if (loadPct >= 75) {
    status = 'HIGH_LOAD';
    statusMessage = `Continuous load ${loadPct.toFixed(0)}% of ${input.archetype.mainAmps}A service rating`;
  }

  return {
    l1Amps: Number(l1Amps.toFixed(1)),
    l2Amps: Number(l2Amps.toFixed(1)),
    neutralAmps: Number(neutralAmps.toFixed(1)),
    totalKw,
    loadPct: Number(loadPct.toFixed(1)),
    l1Volts,
    l2Volts,
    lineVolts240,
    balancePct,
    onCount,
    offCount,
    trippedCount,
    bondFault,
    gfciFaultActive,
    status,
    statusMessage,
    breakerCurrents,
    overloadedIds,
  };
}
