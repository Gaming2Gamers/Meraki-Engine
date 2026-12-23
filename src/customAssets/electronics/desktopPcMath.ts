/**
 * Parametric Desktop PC Workstation math, dimensions, archetypes, and
 * real-time thermal / acoustic / power simulation.
 * Strictly deterministic — zero Math.random().
 */

export type DesktopPcArchetypeId =
  | 'mid_tower_airflow'
  | 'workstation_pro'
  | 'sff_itx_cube'
  | 'retro_beige_tower';

export type DesktopPcFrontStyle = 'mesh' | 'wood_slats' | 'solid_glass';
export type DesktopPcCoolerType = 'air_tower' | 'aio_liquid';
export type DesktopPcRgbMode = 'off' | 'cyan_frost' | 'amber_studio' | 'prism_wave';
export type DesktopPcPowerMode = 'off' | 'booting' | 'idle' | 'gaming' | 'rendering' | 'sleep';
export type DesktopPcFanCurve = 'silent' | 'balanced' | 'turbo';

export interface DesktopPcArchetypeSpec {
  id: DesktopPcArchetypeId;
  index: 0 | 1 | 2 | 3;
  label: string;
  shortLabel: string;
  moboStandard: 'ATX' | 'E-ATX' | 'Mini-ITX' | 'AT/ATX';
  /** Exterior dimensions in meters (1.0 unit = 1.0 m). */
  widthM: number;
  heightM: number;
  depthM: number;
  footHeightM: number;
  wallThicknessM: number;
  caseColorHex: string;
  accentColorHex: string;
  metalness: number;
  roughness: number;
  defaultFrontStyle: 0 | 1 | 2;
  defaultCoolerType: 0 | 1;
  defaultGpuTier: 0 | 1 | 2;
  defaultRamSticks: 2 | 4;
  defaultRgbMode: 0 | 1 | 2 | 3;
  psuRatedWatts: number;
  cpuTdpWatts: number;
  gpuTdpWatts: number;
  massKg: number;
  frontFanCount: number;
  topFanCount: number;
  hasGlassPanel: boolean;
  isRetro: boolean;
}

export const DESKTOP_PC_ARCHETYPES: DesktopPcArchetypeSpec[] = [
  {
    id: 'mid_tower_airflow',
    index: 0,
    label: 'Mid-Tower Gaming ATX',
    shortLabel: 'Mid-Tower',
    moboStandard: 'ATX',
    widthM: 0.23,
    heightM: 0.48,
    depthM: 0.45,
    footHeightM: 0.022,
    wallThicknessM: 0.004,
    caseColorHex: '#1b1f27',
    accentColorHex: '#38bdf8',
    metalness: 0.35,
    roughness: 0.48,
    defaultFrontStyle: 0,
    defaultCoolerType: 1,
    defaultGpuTier: 1,
    defaultRamSticks: 4,
    defaultRgbMode: 1,
    psuRatedWatts: 850,
    cpuTdpWatts: 125,
    gpuTdpWatts: 320,
    massKg: 11.4,
    frontFanCount: 3,
    topFanCount: 2,
    hasGlassPanel: true,
    isRetro: false,
  },
  {
    id: 'workstation_pro',
    index: 1,
    label: 'Full-Tower Creator Workstation',
    shortLabel: 'Workstation',
    moboStandard: 'E-ATX',
    widthM: 0.25,
    heightM: 0.54,
    depthM: 0.51,
    footHeightM: 0.024,
    wallThicknessM: 0.005,
    caseColorHex: '#20242c',
    accentColorHex: '#e59a38',
    metalness: 0.42,
    roughness: 0.42,
    defaultFrontStyle: 1,
    defaultCoolerType: 0,
    defaultGpuTier: 2,
    defaultRamSticks: 4,
    defaultRgbMode: 2,
    psuRatedWatts: 1200,
    cpuTdpWatts: 250,
    gpuTdpWatts: 450,
    massKg: 15.8,
    frontFanCount: 3,
    topFanCount: 3,
    hasGlassPanel: true,
    isRetro: false,
  },
  {
    id: 'sff_itx_cube',
    index: 2,
    label: 'Compact Mini-ITX Cube',
    shortLabel: 'Mini-ITX',
    moboStandard: 'Mini-ITX',
    widthM: 0.185,
    heightM: 0.305,
    depthM: 0.34,
    footHeightM: 0.016,
    wallThicknessM: 0.004,
    caseColorHex: '#333b46',
    accentColorHex: '#64748b',
    metalness: 0.72,
    roughness: 0.32,
    defaultFrontStyle: 0,
    defaultCoolerType: 0,
    defaultGpuTier: 0,
    defaultRamSticks: 2,
    defaultRgbMode: 0,
    psuRatedWatts: 650,
    cpuTdpWatts: 95,
    gpuTdpWatts: 220,
    massKg: 6.2,
    frontFanCount: 2,
    topFanCount: 2,
    hasGlassPanel: true,
    isRetro: false,
  },
  {
    id: 'retro_beige_tower',
    index: 3,
    label: 'Classic 90s Beige ATX Tower',
    shortLabel: 'Retro 90s',
    moboStandard: 'AT/ATX',
    widthM: 0.205,
    heightM: 0.44,
    depthM: 0.43,
    footHeightM: 0.015,
    wallThicknessM: 0.005,
    caseColorHex: '#d4cab2',
    accentColorHex: '#3b82f6',
    metalness: 0.08,
    roughness: 0.62,
    defaultFrontStyle: 0,
    defaultCoolerType: 0,
    defaultGpuTier: 0,
    defaultRamSticks: 2,
    defaultRgbMode: 0,
    psuRatedWatts: 450,
    cpuTdpWatts: 65,
    gpuTdpWatts: 75,
    massKg: 9.6,
    frontFanCount: 1,
    topFanCount: 0,
    hasGlassPanel: false,
    isRetro: true,
  },
];

export const DESKTOP_PC_FRONT_STYLES: Array<{ index: 0 | 1 | 2; id: DesktopPcFrontStyle; label: string }> = [
  { index: 0, id: 'mesh', label: 'Airflow Mesh' },
  { index: 1, id: 'wood_slats', label: 'Walnut Slats' },
  { index: 2, id: 'solid_glass', label: 'Tempered Glass' },
];

export const DESKTOP_PC_RGB_MODES: Array<{ index: 0 | 1 | 2 | 3; id: DesktopPcRgbMode; label: string; hex: string }> = [
  { index: 0, id: 'off', label: 'Stealth Off', hex: '#1e2430' },
  { index: 1, id: 'cyan_frost', label: 'Cyan Frost', hex: '#22d3ee' },
  { index: 2, id: 'amber_studio', label: 'Amber Studio', hex: '#f59e0b' },
  { index: 3, id: 'prism_wave', label: 'Prism Wave', hex: '#a855f7' },
];

export function getDesktopPcArchetype(indexRaw?: number): DesktopPcArchetypeSpec {
  const idx = Math.max(0, Math.min(DESKTOP_PC_ARCHETYPES.length - 1, Math.round(indexRaw ?? 0)));
  return DESKTOP_PC_ARCHETYPES[idx];
}

export interface DesktopPcComputedSpecs {
  archetype: DesktopPcArchetypeSpec;
  widthM: number;
  heightM: number;
  depthM: number;
  bodyHeightM: number;
  footHeightM: number;
  frontStyle: DesktopPcFrontStyle;
  coolerType: DesktopPcCoolerType;
  gpuTier: 0 | 1 | 2;
  ramSticks: 2 | 4;
  rgbMode: DesktopPcRgbMode;
  rgbHex: string;
  volumeLiters: number;
  massKg: number;
  gpuLengthM: number;
  moboWidthM: number;
  moboHeightM: number;
  psuLengthM: number;
  psuHeightM: number;
  hasGlassPanel: boolean;
}

export function computeDesktopPcSpecs(geometryParams: Record<string, number>): DesktopPcComputedSpecs {
  const archetype = getDesktopPcArchetype(geometryParams.archetype ?? 0);
  const wScale = Math.max(0.85, Math.min(1.2, geometryParams.widthScale ?? 1.0));
  const hScale = Math.max(0.86, Math.min(1.18, geometryParams.heightScale ?? 1.0));
  const dScale = Math.max(0.86, Math.min(1.18, geometryParams.depthScale ?? 1.0));

  const widthM = archetype.widthM * wScale;
  const heightM = archetype.heightM * hScale;
  const depthM = archetype.depthM * dScale;
  const footHeightM = archetype.footHeightM;
  const bodyHeightM = heightM - footHeightM;

  const frontIdx = Math.max(0, Math.min(2, Math.round(geometryParams.frontStyle ?? archetype.defaultFrontStyle)));
  const frontStyle = DESKTOP_PC_FRONT_STYLES[frontIdx].id;

  const coolerIdx = Math.round(geometryParams.coolerType ?? archetype.defaultCoolerType);
  const coolerType: DesktopPcCoolerType = coolerIdx >= 1 ? 'aio_liquid' : 'air_tower';

  const gpuTier = Math.max(0, Math.min(2, Math.round(geometryParams.gpuTier ?? archetype.defaultGpuTier))) as 0 | 1 | 2;
  const ramSticks: 2 | 4 = (geometryParams.ramSticks ?? archetype.defaultRamSticks) >= 3 ? 4 : 2;

  const rgbIdx = Math.max(0, Math.min(3, Math.round(geometryParams.rgbMode ?? archetype.defaultRgbMode)));
  const rgbDef = DESKTOP_PC_RGB_MODES[rgbIdx];

  const volumeLiters = Number(((widthM * bodyHeightM * depthM) * 1000).toFixed(1));
  const gpuFraction = gpuTier === 0 ? 0.56 : gpuTier === 1 ? 0.69 : 0.77;
  const gpuLengthM = Math.min(depthM * 0.8, Math.max(0.16, depthM * gpuFraction));

  // Real public Intel Form-Factor dimensions (ATX 305×244mm, E-ATX 305×272mm, Mini-ITX 170×170mm)
  const specMoboH = archetype.id === 'sff_itx_cube' ? 0.17 : 0.305;
  const specMoboW =
    archetype.id === 'sff_itx_cube'
      ? 0.17
      : archetype.id === 'workstation_pro'
        ? 0.272
        : 0.244;
  const moboWidthM = Math.min(depthM * 0.64, specMoboW);
  const moboHeightM = Math.min(bodyHeightM * 0.68, specMoboH);

  const psuLengthM = archetype.id === 'sff_itx_cube' ? 0.125 : 0.16;
  const psuHeightM = archetype.id === 'sff_itx_cube' ? 0.0635 : 0.086;

  const extraMass = (gpuTier === 2 ? 1.4 : gpuTier === 1 ? 0.6 : 0) + (coolerType === 'aio_liquid' ? 0.8 : 0.3);
  const massKg = Number((archetype.massKg * wScale * hScale * dScale + extraMass).toFixed(1));

  return {
    archetype,
    widthM,
    heightM,
    depthM,
    bodyHeightM,
    footHeightM,
    frontStyle,
    coolerType,
    gpuTier,
    ramSticks,
    rgbMode: rgbDef.id,
    rgbHex: rgbDef.hex,
    volumeLiters,
    massKg,
    gpuLengthM,
    moboWidthM,
    moboHeightM,
    psuLengthM,
    psuHeightM,
    hasGlassPanel: archetype.hasGlassPanel,
  };
}

export interface DesktopPcSimState {
  powerMode: DesktopPcPowerMode;
  fanCurve: DesktopPcFanCurve;
  rgbModeIndex: 0 | 1 | 2 | 3;
  sidePanelOpen: boolean;
  bootProgress01: number;
  cpuTempC: number;
  gpuTempC: number;
  wattageW: number;
  fanRpm: number;
  noiseDbA: number;
  postCode: string;
  airflowCfm: number;
  fanAngleRad: number;
  lastEvent: string;
}

export function createInitialDesktopPcSimState(specs: DesktopPcComputedSpecs, initialOpen = false): DesktopPcSimState {
  const rgbModeIndex = DESKTOP_PC_RGB_MODES.findIndex((m) => m.id === specs.rgbMode) as 0 | 1 | 2 | 3;
  return {
    powerMode: 'idle',
    fanCurve: 'balanced',
    rgbModeIndex: rgbModeIndex >= 0 ? rgbModeIndex : 1,
    sidePanelOpen: initialOpen,
    bootProgress01: 1,
    cpuTempC: 37,
    gpuTempC: 34,
    wattageW: 72,
    fanRpm: 760,
    noiseDbA: 24.5,
    postCode: 'AA',
    airflowCfm: 42,
    fanAngleRad: 0,
    lastEvent: `${specs.archetype.shortLabel} online · POST AA ready`,
  };
}

const POST_SEQUENCE = ['00', '15', '32', '55', '7F', '9C', 'AA'];

export function stepDesktopPcPhysics(
  state: DesktopPcSimState,
  specs: DesktopPcComputedSpecs,
  dtRaw: number,
): DesktopPcSimState {
  const dt = Math.max(0.0, Math.min(0.1, dtRaw));
  const next = { ...state };

  let targetCpu = 24;
  let targetGpu = 23;
  let targetWatts = 4;
  let load01 = 0;

  if (next.powerMode === 'booting') {
    next.bootProgress01 = Math.min(1, next.bootProgress01 + dt * 0.48);
    const codeIdx = Math.min(
      POST_SEQUENCE.length - 1,
      Math.floor(next.bootProgress01 * (POST_SEQUENCE.length - 1)),
    );
    next.postCode = POST_SEQUENCE[codeIdx];
    targetCpu = 46;
    targetGpu = 38;
    targetWatts = 145;
    load01 = 0.55;
    if (next.bootProgress01 >= 1) {
      next.powerMode = 'idle';
      next.postCode = 'AA';
      next.lastEvent = 'POST complete · OS booted (AA)';
    }
  } else if (next.powerMode === 'off') {
    next.bootProgress01 = 0;
    next.postCode = '--';
    targetCpu = 22;
    targetGpu = 21;
    targetWatts = 0;
    load01 = 0;
  } else if (next.powerMode === 'sleep') {
    next.postCode = 'S3';
    targetCpu = 25;
    targetGpu = 24;
    targetWatts = 6;
    load01 = 0.02;
  } else if (next.powerMode === 'idle') {
    next.postCode = 'AA';
    targetCpu = 36;
    targetGpu = 33;
    targetWatts = 55 + specs.archetype.cpuTdpWatts * 0.14;
    load01 = 0.16;
  } else if (next.powerMode === 'gaming') {
    next.postCode = 'AA';
    const gpuLoadMult = specs.gpuTier === 2 ? 1.12 : specs.gpuTier === 1 ? 1.0 : 0.85;
    targetCpu = specs.coolerType === 'aio_liquid' ? 63 : 71;
    targetGpu = 68 + gpuLoadMult * 7;
    targetWatts = 75 + specs.archetype.cpuTdpWatts * 0.68 + specs.archetype.gpuTdpWatts * 0.92 * gpuLoadMult;
    load01 = 0.78;
  } else if (next.powerMode === 'rendering') {
    next.postCode = 'AA';
    const coolBonus = specs.coolerType === 'aio_liquid' ? -8 : 0;
    const meshBonus = specs.frontStyle === 'solid_glass' ? 6 : specs.frontStyle === 'mesh' ? -3 : 0;
    const openBonus = next.sidePanelOpen ? -4 : 0;
    targetCpu = 84 + coolBonus + meshBonus + openBonus;
    targetGpu = 78 + meshBonus + openBonus;
    const gpuLoadMult = specs.gpuTier === 2 ? 1.14 : specs.gpuTier === 1 ? 1.0 : 0.82;
    targetWatts = 80 + specs.archetype.cpuTdpWatts * 1.05 + specs.archetype.gpuTdpWatts * gpuLoadMult;
    load01 = 1.0;
    if (targetCpu >= 90) next.postCode = 'F1';
  }

  // Fan curve modifier
  const curveMult = next.fanCurve === 'turbo' ? 1.32 : next.fanCurve === 'silent' ? 0.72 : 1.0;
  const frontRestriction = specs.frontStyle === 'solid_glass' ? 0.76 : specs.frontStyle === 'wood_slats' ? 0.9 : 1.05;
  const targetRpm = next.powerMode === 'off' || next.powerMode === 'sleep'
    ? 0
    : Math.min(2600, Math.round((540 + load01 * 1360) * curveMult));

  // Cooling effect of fan curve
  if (next.powerMode === 'gaming' || next.powerMode === 'rendering') {
    targetCpu += next.fanCurve === 'silent' ? 5 : next.fanCurve === 'turbo' ? -5 : 0;
    targetGpu += next.fanCurve === 'silent' ? 4 : next.fanCurve === 'turbo' ? -4 : 0;
  }

  const alpha = Math.min(1, dt * 3.2);
  next.cpuTempC = Number((next.cpuTempC + (targetCpu - next.cpuTempC) * alpha).toFixed(1));
  next.gpuTempC = Number((next.gpuTempC + (targetGpu - next.gpuTempC) * alpha).toFixed(1));
  next.wattageW = Math.round(next.wattageW + (targetWatts - next.wattageW) * alpha);
  next.fanRpm = Math.round(next.fanRpm + (targetRpm - next.fanRpm) * Math.min(1, dt * 4.5));

  const fanCount = Math.max(1, specs.archetype.frontFanCount + specs.archetype.topFanCount + 1);
  next.airflowCfm = next.fanRpm <= 10
    ? 0
    : Math.round((next.fanRpm / 1600) * 34 * Math.min(4, fanCount) * frontRestriction);

  next.noiseDbA = next.fanRpm <= 10
    ? 18.0
    : Number((19.5 + (next.fanRpm / 2600) * 26.5 + (specs.frontStyle === 'mesh' ? 1.5 : -0.8)).toFixed(1));

  // Advance fan blade spin angle (rad/s)
  const radPerSec = (next.fanRpm / 60) * Math.PI * 2 * 0.08;
  next.fanAngleRad = (next.fanAngleRad + radPerSec * dt) % (Math.PI * 2);

  return next;
}

export function triggerDesktopPcPowerButton(state: DesktopPcSimState): DesktopPcSimState {
  if (state.powerMode === 'off' || state.powerMode === 'sleep') {
    return {
      ...state,
      powerMode: 'booting',
      bootProgress01: 0.05,
      postCode: '15',
      lastEvent: 'Power button pressed · Starting POST...',
    };
  }
  return {
    ...state,
    powerMode: 'off',
    bootProgress01: 0,
    postCode: '--',
    lastEvent: 'System powered down',
  };
}
