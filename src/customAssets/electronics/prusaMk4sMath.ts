import { ProceduralRecipe } from '../../types/recipe';

export type PrusaFilamentId = 'pla' | 'petg' | 'pccf';
export type PrusaPrintModelId = 'benchy' | 'hex_gear' | 'cali_tower';
export type PrusaPeiSheetId = 'satin' | 'textured_gold' | 'smooth_black';
export type PrusaMachineMode =
  | 'printing'
  | 'probing_loadcell'
  | 'paused'
  | 'sheet_flex_complete';

export interface PrusaFilamentSpec {
  id: PrusaFilamentId;
  label: string;
  shortLabel: string;
  nozzleTargetC: number;
  bedTargetC: number;
  fan360Pct: number;
  chtPeakFlowMm3s: number;
  colorHex: string;
  recommendedSheet: PrusaPeiSheetId;
}

export interface PrusaPrintModelSpec {
  id: PrusaPrintModelId;
  index: 0 | 1 | 2;
  label: string;
  shortLabel: string;
  gcodeFile: string;
  heightM: number;
  spanXM: number;
  spanZM: number;
  totalLayers: number;
  estMinutesMk4s: number;
  filamentGrams: number;
}

export const PRUSA_MK4S_SPECS = {
  frameWidthM: 0.50, // 500 mm X (xBuddy box left to 250W Black PSU right)
  frameHeightNoSpoolM: 0.40, // 400 mm Y (rubber feet bottom to hex Z-arch top)
  totalHeightWithSpoolM: 0.624, // 624 mm Y including elevated top T-bar & Ø200 mm Prusament 1kg spool
  frameDepthM: 0.55, // 550 mm Z (rear Y-stepper to front angled xLCD module)
  buildVolumeM: [0.25, 0.22, 0.21] as const, // 250 (X) × 220 (Y-height) × 210 (Z-bed) mm
  bedTravelHalfZM: 0.105, // ±105 mm i3 bed-slinger travel along Z
  xTravelHalfXM: 0.125, // ±125 mm Nextruder travel along X
  zTravelMaxYM: 0.22, // 220 mm vertical Z travel along Y
  massKg: 7.0,
  spoolMassKg: 1.22,
  loadcellGridSide: 5, // 5×5 = 25-point Loadcell Nozzle-Tap mesh leveling
  loadcellTotalPoints: 25,
} as const;

export const PRUSA_FILAMENT_SPECS: Record<PrusaFilamentId, PrusaFilamentSpec> = {
  pla: {
    id: 'pla',
    label: 'Prusament PLA · Prusa Orange',
    shortLabel: 'PLA 215/60°C',
    nozzleTargetC: 215,
    bedTargetC: 60,
    fan360Pct: 100,
    chtPeakFlowMm3s: 25.4,
    colorHex: '#f96515',
    recommendedSheet: 'smooth_black',
  },
  petg: {
    id: 'petg',
    label: 'Prusament PETG · Galaxy Black',
    shortLabel: 'PETG 240/85°C',
    nozzleTargetC: 240,
    bedTargetC: 85,
    fan360Pct: 45,
    chtPeakFlowMm3s: 21.2,
    colorHex: '#252b36',
    recommendedSheet: 'satin',
  },
  pccf: {
    id: 'pccf',
    label: 'Prusament PC Blend Carbon Fiber',
    shortLabel: 'PCCF 275/110°C',
    nozzleTargetC: 275,
    bedTargetC: 110,
    fan360Pct: 25,
    chtPeakFlowMm3s: 18.6,
    colorHex: '#333b48',
    recommendedSheet: 'satin',
  },
};

export const PRUSA_PRINT_MODELS: readonly PrusaPrintModelSpec[] = [
  {
    id: 'benchy',
    index: 0,
    label: '#3DBenchy SpeedBoat (14m HF0.4)',
    shortLabel: '3DBenchy',
    gcodeFile: '3DBenchy_MK4S_HF0.4_14m.bgcode',
    heightM: 0.048,
    spanXM: 0.06,
    spanZM: 0.031,
    totalLayers: 240,
    estMinutesMk4s: 14,
    filamentGrams: 11.4,
  },
  {
    id: 'hex_gear',
    index: 1,
    label: 'Planetary Herringbone Gear Bearing',
    shortLabel: 'Hex Gear',
    gcodeFile: 'Planetary_Gear_0.20_SPEED.bgcode',
    heightM: 0.024,
    spanXM: 0.068,
    spanZM: 0.068,
    totalLayers: 120,
    estMinutesMk4s: 22,
    filamentGrams: 18.6,
  },
  {
    id: 'cali_tower',
    index: 2,
    label: '75° 360°-Cooling Overhang Arch',
    shortLabel: '75° Overhang',
    gcodeFile: 'MK4S_360_Overhang_75deg.bgcode',
    heightM: 0.056,
    spanXM: 0.058,
    spanZM: 0.036,
    totalLayers: 280,
    estMinutesMk4s: 19,
    filamentGrams: 14.2,
  },
] as const;

export const PRUSA_PEI_SHEETS: Record<
  PrusaPeiSheetId,
  { id: PrusaPeiSheetId; label: string; shortLabel: string; baseHex: string; roughness: number; metalness: number }
> = {
  satin: {
    id: 'satin',
    label: 'Satin Powder-Coated PEI Sheet',
    shortLabel: 'Satin PEI',
    baseHex: '#232832',
    roughness: 0.48,
    metalness: 0.34,
  },
  textured_gold: {
    id: 'textured_gold',
    label: 'Textured Ultem Gold PEI Sheet',
    shortLabel: 'Textured Gold',
    baseHex: '#b87d1e',
    roughness: 0.62,
    metalness: 0.52,
  },
  smooth_black: {
    id: 'smooth_black',
    label: 'Smooth Double-Sided PEI Sheet',
    shortLabel: 'Smooth PEI',
    baseHex: '#181d25',
    roughness: 0.24,
    metalness: 0.28,
  },
};

export interface PrusaMk4sSimState {
  mode: PrusaMachineMode;
  filamentId: PrusaFilamentId;
  modelId: PrusaPrintModelId;
  peiSheetId: PrusaPeiSheetId;
  printProgress01: number;
  speedMultiplier: 1 | 2 | 5;
  nozzleTempC: number;
  bedTempC: number;
  nozzleTargetC: number;
  bedTargetC: number;
  fan360Pct: number;
  chtFlowMm3s: number;
  probeIndex: number; // 0..24
  probePhase01: number; // 0..1 within current tap point
  loadcellForceGrams: number;
  sheetFlex01: number;
  spoolRemainingPct: number;
  spoolAngleRad: number;
  rgbStatusHex: string;
  rgbStatusLabel: string;
  inputShaperActive: boolean;
  lastEvent: string;
}

export interface PrusaToolpathPose {
  bedOffsetZ: number; // Printer Y-axis bed-slinger offset in Three.js Z (-rear .. +front)
  headOffsetX: number; // Printer X-axis Nextruder carriage offset in Three.js X (-left .. +right)
  gantryHeightY: number; // Printer Z-axis height above PEI sheet surface (0 .. 0.220 m)
  currentLayer: number;
  totalLayers: number;
  visiblePrintHeightM: number;
  isLoadcellTapContact: boolean;
  blowerRpm: number;
  heatsinkFanRpm: number;
  sheetFlex01: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function getPrusaModelSpec(idOrIndex: PrusaPrintModelId | number): PrusaPrintModelSpec {
  if (typeof idOrIndex === 'number') {
    const idx = ((Math.round(idOrIndex) % PRUSA_PRINT_MODELS.length) + PRUSA_PRINT_MODELS.length) % PRUSA_PRINT_MODELS.length;
    return PRUSA_PRINT_MODELS[idx];
  }
  return PRUSA_PRINT_MODELS.find((m) => m.id === idOrIndex) ?? PRUSA_PRINT_MODELS[0];
}

export function resolveSheetFromIndex(idx: number): PrusaPeiSheetId {
  const n = Math.round(idx);
  if (n === 1) return 'textured_gold';
  if (n === 2) return 'smooth_black';
  return 'satin';
}

export function resolveFilamentFromIndex(idx: number): PrusaFilamentId {
  const n = Math.round(idx);
  if (n === 1) return 'petg';
  if (n === 2) return 'pccf';
  return 'pla';
}

export function createInitialPrusaMk4sState(recipe: ProceduralRecipe): PrusaMk4sSimState {
  const gp = recipe.geometryParams ?? {};
  const modelSpec = getPrusaModelSpec(Number(gp.printModel ?? 0));
  const peiSheetId = resolveSheetFromIndex(Number(gp.peiSheet ?? 0));
  const filamentId = resolveFilamentFromIndex(Number(gp.filamentProfile ?? 0));
  const fil = PRUSA_FILAMENT_SPECS[filamentId];
  const initProgress = clamp(Number(gp.printProgress ?? 0.58), 0.04, 1.0);

  return {
    mode: initProgress >= 0.999 ? 'sheet_flex_complete' : 'printing',
    filamentId,
    modelId: modelSpec.id,
    peiSheetId,
    printProgress01: initProgress,
    speedMultiplier: 1,
    nozzleTempC: fil.nozzleTargetC,
    bedTempC: fil.bedTargetC,
    nozzleTargetC: fil.nozzleTargetC,
    bedTargetC: fil.bedTargetC,
    fan360Pct: fil.fan360Pct,
    chtFlowMm3s: Number((fil.chtPeakFlowMm3s * 0.86).toFixed(1)),
    probeIndex: 0,
    probePhase01: 0,
    loadcellForceGrams: 0,
    sheetFlex01: initProgress >= 0.999 ? 1 : 0,
    spoolRemainingPct: 84,
    spoolAngleRad: initProgress * Math.PI * 3.2,
    rgbStatusHex: initProgress >= 0.999 ? '#22c55e' : '#38bdf8',
    rgbStatusLabel: initProgress >= 0.999 ? 'PRINT DONE' : 'INPUT SHAPER · PRINTING',
    inputShaperActive: true,
    lastEvent: `Printing ${modelSpec.shortLabel} · High-Flow CHT 0.4mm @ ${fil.nozzleTargetC}/${fil.bedTargetC}°C`,
  };
}

/**
 * Computes the serpentine 5×5 (25-point) Loadcell Nozzle-Tap coordinate on the 250×210 mm MK52 bed.
 */
export function computeLoadcellGridPoint(pointIndex: number): { x: number; bedOffsetZ: number; row: number; col: number } {
  const clamped = clamp(Math.floor(pointIndex), 0, PRUSA_MK4S_SPECS.loadcellTotalPoints - 1);
  const side = PRUSA_MK4S_SPECS.loadcellGridSide;
  const row = Math.floor(clamped / side);
  const rawCol = clamped % side;
  // Serpentine zig-zag traversal just like Prusa firmware MBL
  const col = row % 2 === 0 ? rawCol : side - 1 - rawCol;
  const u = side > 1 ? col / (side - 1) - 0.5 : 0; // -0.5 .. +0.5
  const v = side > 1 ? row / (side - 1) - 0.5 : 0; // -0.5 .. +0.5
  // To probe rear-to-front points on the bed under the stationary Z-plane X-axis,
  // the i3 bed-slinger shifts bedOffsetZ inversely to target bed local Z.
  return {
    x: Number((u * 0.204).toFixed(4)), // ±102 mm across 250 mm X span
    bedOffsetZ: Number((-v * 0.164).toFixed(4)), // ±82 mm across 210 mm Y/Z bed span
    row,
    col,
  };
}

/**
 * Evaluates exact open-frame i3 Cartesian Bed-Slinger toolpath kinematics:
 * - Bed moves front/back along Three.js Z (`bedOffsetZ`)
 * - Nextruder moves left/right along Three.js X (`headOffsetX`)
 * - X-gantry rises vertically along Three.js Y (`gantryHeightY`)
 */
export function evaluatePrusaToolpathKinematics(
  state: PrusaMk4sSimState,
  elapsedSec: number,
): PrusaToolpathPose {
  const model = getPrusaModelSpec(state.modelId);
  const fil = PRUSA_FILAMENT_SPECS[state.filamentId];
  const progress = clamp(state.printProgress01, 0, 1);
  const currentLayer = Math.max(1, Math.min(model.totalLayers, Math.ceil(progress * model.totalLayers)));
  const visiblePrintHeightM = Number((progress * model.heightM).toFixed(5));

  if (state.mode === 'probing_loadcell') {
    const target = computeLoadcellGridPoint(state.probeIndex);
    const prev = computeLoadcellGridPoint(Math.max(0, state.probeIndex - 1));
    // First 35% of phase travels horizontally to grid node; remaining 65% taps nozzle down to y=0 and rebounds
    const travelT = clamp(state.probePhase01 / 0.35, 0, 1);
    const smoothT = travelT * travelT * (3 - 2 * travelT);
    const headOffsetX = prev.x + (target.x - prev.x) * (state.probeIndex === 0 ? 1 : smoothT);
    const bedOffsetZ = prev.bedOffsetZ + (target.bedOffsetZ - prev.bedOffsetZ) * (state.probeIndex === 0 ? 1 : smoothT);

    let gantryHeightY = 0.0055;
    let isTap = false;
    if (state.probePhase01 > 0.35) {
      const tapPhase = (state.probePhase01 - 0.35) / 0.65; // 0..1
      // Descend from 5.5 mm -> 0.0 mm at tapPhase=0.55 -> rebound to 5.5 mm
      const downUp = tapPhase < 0.55 ? 1 - tapPhase / 0.55 : (tapPhase - 0.55) / 0.45;
      gantryHeightY = Math.max(0, downUp * 0.0055);
      isTap = gantryHeightY <= 0.0007;
    }

    return {
      bedOffsetZ: clamp(bedOffsetZ, -PRUSA_MK4S_SPECS.bedTravelHalfZM, PRUSA_MK4S_SPECS.bedTravelHalfZM),
      headOffsetX: clamp(headOffsetX, -PRUSA_MK4S_SPECS.xTravelHalfXM, PRUSA_MK4S_SPECS.xTravelHalfXM),
      gantryHeightY,
      currentLayer: 0,
      totalLayers: model.totalLayers,
      visiblePrintHeightM: 0,
      isLoadcellTapContact: isTap,
      blowerRpm: 0,
      heatsinkFanRpm: 2800,
      sheetFlex01: 0,
    };
  }

  if (state.mode === 'paused') {
    return {
      bedOffsetZ: 0.084, // Present MK52 bed forward toward user
      headOffsetX: -0.112, // Park Nextruder on left X-end
      gantryHeightY: clamp(visiblePrintHeightM + 0.028, 0.036, PRUSA_MK4S_SPECS.zTravelMaxYM),
      currentLayer,
      totalLayers: model.totalLayers,
      visiblePrintHeightM,
      isLoadcellTapContact: false,
      blowerRpm: 0,
      heatsinkFanRpm: state.nozzleTempC > 50 ? 2900 : 0,
      sheetFlex01: state.sheetFlex01,
    };
  }

  if (state.mode === 'sheet_flex_complete') {
    return {
      bedOffsetZ: 0.096, // Full forward Y-present for easy PEI sheet removal
      headOffsetX: -0.115,
      gantryHeightY: clamp(Math.max(model.heightM + 0.075, 0.135), 0.08, PRUSA_MK4S_SPECS.zTravelMaxYM),
      currentLayer: model.totalLayers,
      totalLayers: model.totalLayers,
      visiblePrintHeightM: model.heightM,
      isLoadcellTapContact: false,
      blowerRpm: 0,
      heatsinkFanRpm: state.nozzleTempC > 50 ? 2400 : 0,
      sheetFlex01: state.sheetFlex01,
    };
  }

  // Active 'printing' mode: Input-Shaper high-speed perimeter + gyroid infill oscillation
  // Envelope follows the active model's cross-section at current height
  let envelopeScaleX = 0.44;
  let envelopeScaleZ = 0.44;
  if (model.id === 'benchy') {
    // Hull widens up to 48%, cabin narrows above 52%, smokestack at top 86%+
    envelopeScaleX = progress < 0.52 ? 0.34 + progress * 0.32 : progress < 0.85 ? 0.28 : 0.11;
    envelopeScaleZ = progress < 0.52 ? 0.36 + progress * 0.24 : progress < 0.85 ? 0.30 : 0.12;
  } else if (model.id === 'hex_gear') {
    envelopeScaleX = 0.45;
    envelopeScaleZ = 0.45;
  } else {
    // Overhang arch widens upward dramatically to test 75° 360° cooling!
    envelopeScaleX = 0.22 + progress * 0.30;
    envelopeScaleZ = 0.35;
  }

  const omega = elapsedSec * (3.6 + state.speedMultiplier * 1.1);
  // Lissajous perimeter + rapid gyroid micro-ripple
  const rawX =
    Math.cos(omega * 1.15) * model.spanXM * envelopeScaleX +
    Math.sin(omega * 5.4) * 0.0022;
  const rawBedZ =
    -Math.sin(omega * 1.42) * model.spanZM * envelopeScaleZ +
    Math.cos(omega * 4.8) * 0.0018;

  return {
    bedOffsetZ: clamp(rawBedZ, -PRUSA_MK4S_SPECS.bedTravelHalfZM, PRUSA_MK4S_SPECS.bedTravelHalfZM),
    headOffsetX: clamp(rawX, -PRUSA_MK4S_SPECS.xTravelHalfXM, PRUSA_MK4S_SPECS.xTravelHalfXM),
    // Nozzle tip sits right on the growing top layer surface
    gantryHeightY: clamp(Math.max(0.0004, visiblePrintHeightM), 0.0004, PRUSA_MK4S_SPECS.zTravelMaxYM),
    currentLayer,
    totalLayers: model.totalLayers,
    visiblePrintHeightM,
    isLoadcellTapContact: false,
    blowerRpm: Math.round((fil.fan360Pct / 100) * 5800),
    heatsinkFanRpm: 3400,
    sheetFlex01: 0,
  };
}

export function stepPrusaMk4sSim(
  prev: PrusaMk4sSimState,
  dtSec: number,
): PrusaMk4sSimState {
  const dt = clamp(dtSec, 0, 0.1);
  if (dt <= 0) return prev;

  const fil = PRUSA_FILAMENT_SPECS[prev.filamentId];
  const model = getPrusaModelSpec(prev.modelId);

  let nextMode = prev.mode;
  let nextProgress = prev.printProgress01;
  let nextProbeIdx = prev.probeIndex;
  let nextProbePhase = prev.probePhase01;
  let nextLoadcellGrams = 0;
  let nextSheetFlex = prev.sheetFlex01;
  let nextSpoolAngle = prev.spoolAngleRad;
  let nextSpoolPct = prev.spoolRemainingPct;
  let nextRgbHex = prev.rgbStatusHex;
  let nextRgbLabel = prev.rgbStatusLabel;
  let nextEvent = prev.lastEvent;

  // Mode progression first so targetNozzle/targetBed reflect any mode transition immediately
  if (nextMode === 'probing_loadcell') {
    nextProbePhase += dt * 2.1 * prev.speedMultiplier;
    if (nextProbePhase >= 1) {
      nextProbePhase -= 1;
      nextProbeIdx += 1;
      if (nextProbeIdx >= PRUSA_MK4S_SPECS.loadcellTotalPoints) {
        nextProbeIdx = 0;
        nextProbePhase = 0;
        nextMode = 'printing';
        nextProgress = Math.min(nextProgress, 0.06);
        nextSheetFlex = 0;
        nextRgbHex = '#38bdf8';
        nextRgbLabel = 'INPUT SHAPER · PRINTING';
        nextEvent = `25/25 Loadcell Mesh Leveling PASS (0.008 mm σ) — Printing ${model.shortLabel}`;
      } else {
        nextEvent = `Loadcell Nozzle-Tap Point ${nextProbeIdx + 1}/25 (170°C no-ooze strain gauge)`;
      }
    }
    if (nextMode === 'probing_loadcell') {
      const isNearTap = nextProbePhase > 0.62 && nextProbePhase < 0.80;
      nextLoadcellGrams = isNearTap ? 135 : 4;
      nextRgbHex = '#f97316';
      nextRgbLabel = `LOADCELL MBL ${nextProbeIdx + 1}/25`;
    }
  } else if (nextMode === 'printing') {
    nextSheetFlex = Math.max(0, nextSheetFlex - dt * 3.5);
    // Complete full print cycle in ~38s at 1× (or ~7.6s at 5×) so user visibly sees layers grow!
    const layerRate = (dt * prev.speedMultiplier) / 38;
    nextProgress = clamp(nextProgress + layerRate, 0, 1);
    nextSpoolAngle += dt * 0.55 * prev.speedMultiplier;
    nextSpoolPct = Math.max(12, Number((prev.spoolRemainingPct - layerRate * 1.4).toFixed(2)));
    nextLoadcellGrams = 18;
    nextRgbHex = '#38bdf8';
    nextRgbLabel = 'INPUT SHAPER · PRINTING';
    if (nextProgress >= 1) {
      nextProgress = 1;
      nextMode = 'sheet_flex_complete';
      nextSheetFlex = 1;
      nextRgbHex = '#22c55e';
      nextRgbLabel = 'PRINT COMPLETE · FLEX PEI';
      nextEvent = `${model.shortLabel} finished in ${model.estMinutesMk4s}m! Spring-steel PEI sheet flexed for pop-off.`;
    }
  } else if (nextMode === 'paused') {
    nextRgbHex = '#eab308';
    nextRgbLabel = 'PAUSED · PARKED';
  } else if (nextMode === 'sheet_flex_complete') {
    nextSheetFlex = prev.sheetFlex01 > 0.5 ? Math.min(1, prev.sheetFlex01 + dt * 3) : Math.max(0, prev.sheetFlex01 - dt * 3);
    nextRgbHex = '#22c55e';
    nextRgbLabel = 'PRINT COMPLETE';
  }

  // Smooth thermal approach toward active target (or 170°C no-ooze probing / 38°C cooldown)
  const targetNozzle =
    nextMode === 'sheet_flex_complete'
      ? 38
      : nextMode === 'probing_loadcell'
        ? 170
        : fil.nozzleTargetC;
  const targetBed = nextMode === 'sheet_flex_complete' ? 32 : fil.bedTargetC;

  const thermAlpha = 1 - Math.exp(-dt * 2.4);
  const nozzleTempC = Number((prev.nozzleTempC + (targetNozzle - prev.nozzleTempC) * thermAlpha).toFixed(1));
  const bedTempC = Number((prev.bedTempC + (targetBed - prev.bedTempC) * thermAlpha).toFixed(1));

  const activeFlow =
    nextMode === 'printing'
      ? Number((fil.chtPeakFlowMm3s * (0.78 + 0.18 * Math.sin(nextSpoolAngle * 3.1))).toFixed(1))
      : 0;
  const activeFanPct = nextMode === 'printing' ? fil.fan360Pct : 0;

  return {
    ...prev,
    mode: nextMode,
    printProgress01: nextProgress,
    nozzleTempC,
    bedTempC,
    nozzleTargetC: targetNozzle,
    bedTargetC: targetBed,
    fan360Pct: activeFanPct,
    chtFlowMm3s: activeFlow,
    probeIndex: nextProbeIdx,
    probePhase01: nextProbePhase,
    loadcellForceGrams: nextLoadcellGrams,
    sheetFlex01: nextSheetFlex,
    spoolRemainingPct: nextSpoolPct,
    spoolAngleRad: nextSpoolAngle,
    rgbStatusHex: nextRgbHex,
    rgbStatusLabel: nextRgbLabel,
    lastEvent: nextEvent,
  };
}

export function dispatchPrusaMk4sAction(
  prev: PrusaMk4sSimState,
  action: string,
  payload?: string,
): { next: PrusaMk4sSimState; toast: string } {
  if (action === 'toggle_pause') {
    if (prev.mode === 'printing' || prev.mode === 'probing_loadcell') {
      const toast = 'Nextruder parked left & MK52 heatbed presented forward';
      return {
        next: {
          ...prev,
          mode: 'paused',
          chtFlowMm3s: 0,
          fan360Pct: 0,
          rgbStatusHex: '#eab308',
          rgbStatusLabel: 'PAUSED · PARKED',
          lastEvent: toast,
        },
        toast,
      };
    }
    const resumeProgress = prev.printProgress01 >= 0.99 ? 0.08 : prev.printProgress01;
    const model = getPrusaModelSpec(prev.modelId);
    const toast = `Resumed Input-Shaper printing: ${model.shortLabel}`;
    return {
      next: {
        ...prev,
        mode: 'printing',
        printProgress01: resumeProgress,
        sheetFlex01: 0,
        rgbStatusHex: '#38bdf8',
        rgbStatusLabel: 'INPUT SHAPER · PRINTING',
        lastEvent: toast,
      },
      toast,
    };
  }

  if (action === 'run_loadcell_probe') {
    const toast = 'Started 25-point Loadcell Nozzle-Tap bed leveling (zero Live-Z offset)';
    return {
      next: {
        ...prev,
        mode: 'probing_loadcell',
        probeIndex: 0,
        probePhase01: 0,
        sheetFlex01: 0,
        chtFlowMm3s: 0,
        fan360Pct: 0,
        rgbStatusHex: '#f97316',
        rgbStatusLabel: 'LOADCELL MBL 1/25',
        lastEvent: toast,
      },
      toast,
    };
  }

  if (action === 'cycle_model' || action === 'set_model') {
    const nextModel: PrusaPrintModelSpec =
      action === 'set_model' && payload
        ? getPrusaModelSpec(payload as PrusaPrintModelId)
        : PRUSA_PRINT_MODELS[(getPrusaModelSpec(prev.modelId).index + 1) % PRUSA_PRINT_MODELS.length];
    const nextProgress = prev.printProgress01 >= 0.98 || prev.printProgress01 < 0.12 ? 0.42 : prev.printProgress01;
    const toast = `Loaded ${nextModel.gcodeFile} (${nextModel.estMinutesMk4s}m MK4S High-Flow)`;
    return {
      next: {
        ...prev,
        mode: 'printing',
        modelId: nextModel.id,
        printProgress01: nextProgress,
        sheetFlex01: 0,
        rgbStatusHex: '#38bdf8',
        rgbStatusLabel: 'INPUT SHAPER · PRINTING',
        lastEvent: toast,
      },
      toast,
    };
  }

  if (action === 'set_filament') {
    const filId: PrusaFilamentId =
      payload === 'petg' || payload === 'pccf' || payload === 'pla'
        ? payload
        : prev.filamentId === 'pla'
          ? 'petg'
          : prev.filamentId === 'petg'
            ? 'pccf'
            : 'pla';
    const spec = PRUSA_FILAMENT_SPECS[filId];
    const toast = `Switched to ${spec.label} (${spec.nozzleTargetC}/${spec.bedTargetC}°C · ${spec.fan360Pct}% 360° turbine)`;
    return {
      next: {
        ...prev,
        filamentId: filId,
        peiSheetId: spec.recommendedSheet,
        nozzleTempC: spec.nozzleTargetC,
        bedTempC: spec.bedTargetC,
        nozzleTargetC: spec.nozzleTargetC,
        bedTargetC: spec.bedTargetC,
        fan360Pct: prev.mode === 'printing' ? spec.fan360Pct : 0,
        lastEvent: toast,
      },
      toast,
    };
  }

  if (action === 'cycle_pei_sheet') {
    const nextSheet: PrusaPeiSheetId =
      prev.peiSheetId === 'satin'
        ? 'textured_gold'
        : prev.peiSheetId === 'textured_gold'
          ? 'smooth_black'
          : 'satin';
    const sheetMeta = PRUSA_PEI_SHEETS[nextSheet];
    const toast = `Magnetic MK52 bed fitted with ${sheetMeta.label}`;
    return {
      next: {
        ...prev,
        peiSheetId: nextSheet,
        lastEvent: toast,
      },
      toast,
    };
  }

  if (action === 'flex_pop_sheet') {
    if (prev.mode === 'sheet_flex_complete' && prev.sheetFlex01 > 0.5) {
      const model = getPrusaModelSpec(prev.modelId);
      const toast = `Re-seated magnetic PEI sheet & started fresh ${model.shortLabel} print`;
      return {
        next: {
          ...prev,
          mode: 'printing',
          printProgress01: 0.08,
          sheetFlex01: 0,
          rgbStatusHex: '#38bdf8',
          rgbStatusLabel: 'INPUT SHAPER · PRINTING',
          lastEvent: toast,
        },
        toast,
      };
    }
    const model = getPrusaModelSpec(prev.modelId);
    const toast = `Completed ${model.shortLabel} & flexed magnetic spring-steel PEI sheet to pop part free!`;
    return {
      next: {
        ...prev,
        mode: 'sheet_flex_complete',
        printProgress01: 1.0,
        sheetFlex01: 1.0,
        chtFlowMm3s: 0,
        fan360Pct: 0,
        rgbStatusHex: '#22c55e',
        rgbStatusLabel: 'PRINT COMPLETE · FLEX PEI',
        lastEvent: toast,
      },
      toast,
    };
  }

  if (action === 'set_speed') {
    const mult = payload === '5' ? 5 : payload === '2' ? 2 : 1;
    const toast = `Simulation speed set to ${mult}×`;
    return {
      next: {
        ...prev,
        speedMultiplier: mult,
        lastEvent: toast,
      },
      toast,
    };
  }

  return { next: prev, toast: 'xLCD command acknowledged' };
}
