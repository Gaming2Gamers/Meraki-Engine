import { hash01 } from '../../utils/hash';

export type PcbFormFactorId =
  | 'mcu_dev'
  | 'arm_sbc'
  | 'mini_itx'
  | 'pcie_gpu'
  | 'm2_nvme'
  | 'custom_fpga';

export interface PcbFormFactorSpec {
  index: number;
  id: PcbFormFactorId;
  label: string;
  shortLabel: string;
  widthMm: number;
  lengthMm: number;
  defaultLayers: 2 | 4 | 6 | 8;
  defaultThicknessMm: number;
  cornerRadiusMm: number;
  nominalVinV: number;
  vcoreV: number;
  idleWatts: number;
  peakWatts: number;
  clockMhz: number;
  socLabel: string;
  architectureNote: string;
  hasStandoffs: boolean;
  hasEdgeFingers: 'none' | 'pcie_x16' | 'm2_mkey';
}

export const PCB_FORM_FACTORS: PcbFormFactorSpec[] = [
  {
    index: 0,
    id: 'mcu_dev',
    label: 'MCU Dev Board (68.6×53.4mm)',
    shortLabel: 'MCU Dev',
    widthMm: 68.6,
    lengthMm: 53.4,
    defaultLayers: 2,
    defaultThicknessMm: 1.6,
    cornerRadiusMm: 2.2,
    nominalVinV: 5.0,
    vcoreV: 3.3,
    idleWatts: 0.45,
    peakWatts: 2.4,
    clockMhz: 160,
    socLabel: '32-Bit RISC-V / ARM Cortex-M4 MCU (QFP-64)',
    architectureNote: '2-layer FR-4 with 5V USB-C PD, 3.3V LDO, 28 GPIO headers & 16MHz XTAL',
    hasStandoffs: true,
    hasEdgeFingers: 'none',
  },
  {
    index: 1,
    id: 'arm_sbc',
    label: 'ARM Single-Board Computer (85×56mm)',
    shortLabel: 'ARM SBC',
    widthMm: 85.0,
    lengthMm: 56.0,
    defaultLayers: 6,
    defaultThicknessMm: 1.6,
    cornerRadiusMm: 3.0,
    nominalVinV: 5.1,
    vcoreV: 0.92,
    idleWatts: 2.8,
    peakWatts: 12.5,
    clockMhz: 2400,
    socLabel: 'Quad-Core 64-Bit ARM SoC (BGA-512) + LPDDR4X',
    architectureNote: '6-layer impedance-controlled PCB with 40-pin GPIO, GbE RJ45, dual USB-A & HDMI',
    hasStandoffs: true,
    hasEdgeFingers: 'none',
  },
  {
    index: 2,
    id: 'mini_itx',
    label: 'Mini-ITX Motherboard (170×170mm)',
    shortLabel: 'Mini-ITX',
    widthMm: 170.0,
    lengthMm: 170.0,
    defaultLayers: 8,
    defaultThicknessMm: 1.6,
    cornerRadiusMm: 2.5,
    nominalVinV: 12.0,
    vcoreV: 1.18,
    idleWatts: 18.0,
    peakWatts: 125.0,
    clockMhz: 5200,
    socLabel: 'LGA-1700 Desktop Socket + 8-Phase DrMOS VRM',
    architectureNote: '8-layer low-loss FR-4 with dual DDR5 DIMM, PCIe 5.0 x16, M.2 NVMe & rear I/O tower',
    hasStandoffs: true,
    hasEdgeFingers: 'none',
  },
  {
    index: 3,
    id: 'pcie_gpu',
    label: 'PCIe Compute / GPU Card (215×111mm)',
    shortLabel: 'PCIe GPU',
    widthMm: 215.0,
    lengthMm: 111.0,
    defaultLayers: 8,
    defaultThicknessMm: 1.8,
    cornerRadiusMm: 2.0,
    nominalVinV: 12.0,
    vcoreV: 1.05,
    idleWatts: 16.0,
    peakWatts: 240.0,
    clockMhz: 2650,
    socLabel: 'Tensor / Raytracing GPU Die + 8× GDDR6X Array',
    architectureNote: '8-layer 2oz Cu PCB with gold PCIe x16 edge fingers, vapor-fin heatsink & I/O bracket',
    hasStandoffs: false,
    hasEdgeFingers: 'pcie_x16',
  },
  {
    index: 4,
    id: 'm2_nvme',
    label: 'M.2 2280 NVMe / AI Module (80×22mm)',
    shortLabel: 'M.2 2280',
    widthMm: 80.0,
    lengthMm: 22.0,
    defaultLayers: 6,
    defaultThicknessMm: 0.8,
    cornerRadiusMm: 0.8,
    nominalVinV: 3.3,
    vcoreV: 0.85,
    idleWatts: 0.6,
    peakWatts: 7.4,
    clockMhz: 1600,
    socLabel: 'PCIe Gen4 x4 NVMe ASIC + Dual 232-Layer 3D NAND',
    architectureNote: '6-layer thin 0.8mm substrate with M-key ENIG edge fingers & rear mounting notch',
    hasStandoffs: false,
    hasEdgeFingers: 'm2_mkey',
  },
  {
    index: 5,
    id: 'custom_fpga',
    label: 'Custom Parametric FPGA Lab Board',
    shortLabel: 'Custom PCB',
    widthMm: 110.0,
    lengthMm: 80.0,
    defaultLayers: 4,
    defaultThicknessMm: 1.6,
    cornerRadiusMm: 2.5,
    nominalVinV: 12.0,
    vcoreV: 1.0,
    idleWatts: 3.4,
    peakWatts: 24.0,
    clockMhz: 450,
    socLabel: 'Parametric FPGA Fabric (FBGA-484) + High-Speed Transceivers',
    architectureNote: 'Custom user-sized FR-4 with matched differential pairs, PMOD headers & JTAG debug',
    hasStandoffs: true,
    hasEdgeFingers: 'none',
  },
];

export interface PcbSolderMaskSpec {
  index: number;
  id: string;
  label: string;
  shortLabel: string;
  hex: string;
  traceTintHex: string;
  silkscreenHex: string;
  roughness: number;
  clearcoat: number;
}

export const PCB_SOLDER_MASKS: PcbSolderMaskSpec[] = [
  {
    index: 0,
    id: 'emerald_green',
    label: 'Emerald Green (Classic IPC)',
    shortLabel: 'Green',
    hex: '#0e663b',
    traceTintHex: '#259c5b',
    silkscreenHex: '#f4f7f5',
    roughness: 0.34,
    clearcoat: 0.65,
  },
  {
    index: 1,
    id: 'matte_black',
    label: 'Matte Black Pro',
    shortLabel: 'Black',
    hex: '#171b22',
    traceTintHex: '#2f3745',
    silkscreenHex: '#f1f5f9',
    roughness: 0.52,
    clearcoat: 0.28,
  },
  {
    index: 2,
    id: 'cobalt_blue',
    label: 'Cobalt Lab Blue',
    shortLabel: 'Blue',
    hex: '#10498f',
    traceTintHex: '#2872c4',
    silkscreenHex: '#f5f9ff',
    roughness: 0.34,
    clearcoat: 0.62,
  },
  {
    index: 3,
    id: 'crimson_red',
    label: 'Crimson Spark Red',
    shortLabel: 'Red',
    hex: '#8e1822',
    traceTintHex: '#c4313e',
    silkscreenHex: '#fff7f7',
    roughness: 0.35,
    clearcoat: 0.62,
  },
  {
    index: 4,
    id: 'arctic_white',
    label: 'Arctic Ceramic White',
    shortLabel: 'White',
    hex: '#dde3eb',
    traceTintHex: '#bcc6d4',
    silkscreenHex: '#18202c',
    roughness: 0.38,
    clearcoat: 0.55,
  },
  {
    index: 5,
    id: 'royal_purple',
    label: 'Royal OSH Purple',
    shortLabel: 'Purple',
    hex: '#481b78',
    traceTintHex: '#763bb0',
    silkscreenHex: '#f8f5ff',
    roughness: 0.34,
    clearcoat: 0.65,
  },
];

export interface PcbSurfaceFinishSpec {
  index: number;
  id: 'enig_gold' | 'hasl_silver' | 'osp_copper';
  label: string;
  shortLabel: string;
  hex: string;
  metalness: number;
  roughness: number;
}

export const PCB_SURFACE_FINISHES: PcbSurfaceFinishSpec[] = [
  {
    index: 0,
    id: 'enig_gold',
    label: 'ENIG Immersion Gold',
    shortLabel: 'ENIG Gold',
    hex: '#dfb24c',
    metalness: 0.94,
    roughness: 0.2,
  },
  {
    index: 1,
    id: 'hasl_silver',
    label: 'HASL Lead-Free Silver',
    shortLabel: 'HASL Silver',
    hex: '#cfd5de',
    metalness: 0.9,
    roughness: 0.24,
  },
  {
    index: 2,
    id: 'osp_copper',
    label: 'OSP Bare Copper',
    shortLabel: 'OSP Copper',
    hex: '#c9784a',
    metalness: 0.92,
    roughness: 0.28,
  },
];

export interface PcbLayerDef {
  index: number;
  name: string;
  kind: 'copper_signal' | 'copper_gnd' | 'copper_pwr' | 'fr4_core';
  thicknessMm: number;
  colorHex: string;
}

export interface PcbComputedSpecs {
  form: PcbFormFactorSpec;
  mask: PcbSolderMaskSpec;
  finish: PcbSurfaceFinishSpec;
  widthMm: number;
  lengthMm: number;
  widthM: number;
  lengthM: number;
  thicknessMm: number;
  thicknessM: number;
  standoffHeightM: number;
  copperLayers: 2 | 4 | 6 | 8;
  stackupLayers: PcbLayerDef[];
  mountingHolesM: Array<[number, number]>;
  holeRadiusM: number;
  traceDensity01: number;
  heatsinkInstalled: boolean;
  traceCount: number;
  viaCount: number;
  componentCount: number;
  drcErrors: number;
  impedanceLabel: string;
  massKg: number;
  bomCostUsd: number;
}

export type PcbProbeChannelId = 'vin_rail' | 'rail_3v3' | 'sys_clock' | 'spi_bus' | 'usb_diff';

export interface PcbProbeChannelDef {
  id: PcbProbeChannelId;
  label: string;
  shortLabel: string;
  colorHex: string;
  unitLabel: string;
}

export const PCB_PROBE_CHANNELS: PcbProbeChannelDef[] = [
  {
    id: 'vin_rail',
    label: 'CH1 · Main VIN Power Rail',
    shortLabel: 'VIN Rail',
    colorHex: '#fbbf24',
    unitLabel: 'V DC + Ripple',
  },
  {
    id: 'rail_3v3',
    label: 'CH2 · Regulated 3.3V Logic',
    shortLabel: '3.3V Rail',
    colorHex: '#38bdf8',
    unitLabel: '3.30V LDO',
  },
  {
    id: 'sys_clock',
    label: 'CH3 · Master Clock XTAL/PLL',
    shortLabel: 'SYS CLK',
    colorHex: '#34d399',
    unitLabel: 'Square Wave',
  },
  {
    id: 'spi_bus',
    label: 'CH4 · SPI / I2C Serial Burst',
    shortLabel: 'SPI/I2C',
    colorHex: '#c084fc',
    unitLabel: 'Packet Stream',
  },
  {
    id: 'usb_diff',
    label: 'CH5 · 90Ω Diff Pair (D+/D-)',
    shortLabel: '90Ω Diff',
    colorHex: '#fb7185',
    unitLabel: 'Eye Diagram',
  },
];

export interface PcbLiveState {
  powerOn: boolean;
  stressLoad01: number;
  heatsinkInstalled: boolean;
  activeProbe: PcbProbeChannelId;
  resetFlash01: number;
  elapsedSec: number;
  explodeLayersActive: boolean;
  lastEvent: string;
}

export interface PcbLiveTelemetry {
  vinVolts: number;
  vcoreVolts: number;
  rail3v3Volts: number;
  powerWatts: number;
  currentAmps: number;
  junctionTempC: number;
  thermalThrottle: boolean;
  thermalStatusLabel: 'COLD' | 'NOMINAL' | 'WARM' | 'THROTTLING';
  clockMhz: number;
  probeReadout: string;
  probeSamples: number[];
}

export function clampCopperLayers(raw: number): 2 | 4 | 6 | 8 {
  if (raw <= 3) return 2;
  if (raw <= 5) return 4;
  if (raw <= 7) return 6;
  return 8;
}

export function buildStackupLayers(copperLayers: 2 | 4 | 6 | 8, totalThicknessMm: number): PcbLayerDef[] {
  const copperNames: Record<2 | 4 | 6 | 8, Array<{ name: string; kind: PcbLayerDef['kind'] }>> = {
    2: [
      { name: 'L1 Top Signal + Pads', kind: 'copper_signal' },
      { name: 'L2 Bottom GND Plane', kind: 'copper_gnd' },
    ],
    4: [
      { name: 'L1 Top High-Speed Signal', kind: 'copper_signal' },
      { name: 'L2 Solid Reference GND', kind: 'copper_gnd' },
      { name: 'L3 Split Power (3V3/5V/VCORE)', kind: 'copper_pwr' },
      { name: 'L4 Bottom Signal & Test Pads', kind: 'copper_signal' },
    ],
    6: [
      { name: 'L1 Top Signal + Microstrip', kind: 'copper_signal' },
      { name: 'L2 Solid GND Plane 1', kind: 'copper_gnd' },
      { name: 'L3 Inner Stripline Signal A', kind: 'copper_signal' },
      { name: 'L4 Split Power Plane', kind: 'copper_pwr' },
      { name: 'L5 Solid GND Plane 2', kind: 'copper_gnd' },
      { name: 'L6 Bottom Signal + BGA Escape', kind: 'copper_signal' },
    ],
    8: [
      { name: 'L1 Top Component & Microstrip', kind: 'copper_signal' },
      { name: 'L2 Solid GND Reference 1', kind: 'copper_gnd' },
      { name: 'L3 High-Speed Stripline A (DDR/PCIe)', kind: 'copper_signal' },
      { name: 'L4 Core Power Plane (12V/VCORE)', kind: 'copper_pwr' },
      { name: 'L5 Solid GND Reference 2', kind: 'copper_gnd' },
      { name: 'L6 High-Speed Stripline B', kind: 'copper_signal' },
      { name: 'L7 Solid GND Reference 3', kind: 'copper_gnd' },
      { name: 'L8 Bottom Signal & Decoupling', kind: 'copper_signal' },
    ],
  };

  const cuList = copperNames[copperLayers];
  const cuThick = 0.035; // 1 oz copper
  const coreCount = cuList.length - 1;
  const remainingMm = Math.max(0.4, totalThicknessMm - cuList.length * cuThick);
  const coreThick = remainingMm / coreCount;

  const out: PcbLayerDef[] = [];
  for (let i = 0; i < cuList.length; i++) {
    const cu = cuList[i];
    out.push({
      index: out.length,
      name: cu.name,
      kind: cu.kind,
      thicknessMm: cuThick,
      colorHex:
        cu.kind === 'copper_gnd'
          ? '#b86a3a'
          : cu.kind === 'copper_pwr'
            ? '#d98c4a'
            : '#d48446',
    });
    if (i < coreCount) {
      out.push({
        index: out.length,
        name: `FR-4 Prepreg / Core ${i + 1}`,
        kind: 'fr4_core',
        thicknessMm: coreThick,
        colorHex: '#c8be82',
      });
    }
  }
  return out;
}

export function computePcbSpecs(
  params: Record<string, number>,
  seed: number,
): PcbComputedSpecs {
  const formIdx = Math.max(0, Math.min(PCB_FORM_FACTORS.length - 1, Math.round(params.formFactor ?? 0)));
  const form = PCB_FORM_FACTORS[formIdx];

  const maskIdx = Math.max(0, Math.min(PCB_SOLDER_MASKS.length - 1, Math.round(params.solderMask ?? 0)));
  const mask = PCB_SOLDER_MASKS[maskIdx];

  const finishIdx = Math.max(0, Math.min(PCB_SURFACE_FINISHES.length - 1, Math.round(params.surfaceFinish ?? 0)));
  const finish = PCB_SURFACE_FINISHES[finishIdx];

  const widthMm = Math.max(42, Math.min(240, params.boardWidthMm ?? form.widthMm));
  const lengthMm = Math.max(20, Math.min(200, params.boardLengthMm ?? form.lengthMm));

  // Present at realistic real-world scale in meters (1.0 unit = 1.0m).
  // Minimum board footprint is 80×22mm (M.2) up to 215×111mm (GPU), cleanly visible in meter scale!
  const widthM = widthMm / 1000;
  const lengthM = lengthMm / 1000;

  const copperLayers = clampCopperLayers(params.layerCount ?? form.defaultLayers);
  const thicknessMm = Math.max(0.8, Math.min(2.4, params.boardThicknessMm ?? form.defaultThicknessMm));
  const thicknessM = thicknessMm / 1000;
  const standoffHeightM = form.hasStandoffs ? 0.008 : 0.002;

  const traceDensity01 = Math.max(0.2, Math.min(1.0, params.traceDensity ?? 0.72));
  const heatsinkInstalled = (params.heatsinkEnabled ?? 1) >= 0.5;

  const areaCm2 = (widthMm * lengthMm) / 100;
  const seedJitter = Math.round((hash01('pcb_counts', seed) - 0.5) * 12);
  const traceCount = Math.max(
    42,
    Math.round(areaCm2 * (2.6 + copperLayers * 0.55) * (0.6 + traceDensity01 * 0.8) + seedJitter),
  );
  const viaCount = Math.max(
    28,
    Math.round(areaCm2 * (1.8 + copperLayers * 0.65) * (0.55 + traceDensity01 * 0.85)),
  );
  const componentCount = Math.max(
    36,
    Math.round(areaCm2 * (1.7 + (form.id === 'mini_itx' || form.id === 'pcie_gpu' ? 1.1 : 0.5)) * (0.7 + traceDensity01 * 0.55)),
  );

  // Mounting hole positions (meters, centered around 0,0 in XZ)
  const holeInsetM = form.id === 'm2_nvme' ? 0.004 : Math.min(0.0065, Math.min(widthM, lengthM) * 0.11);
  const hw = widthM * 0.5 - holeInsetM;
  const hl = lengthM * 0.5 - holeInsetM;
  const holeRadiusM = form.id === 'm2_nvme' ? 0.0014 : 0.0017;

  let mountingHolesM: Array<[number, number]>;
  if (form.id === 'm2_nvme') {
    mountingHolesM = [];
  } else if (form.id === 'pcie_gpu') {
    mountingHolesM = [
      [-hw + 0.014, -hl + 0.004],
      [hw - 0.006, -hl + 0.004],
      [hw - 0.006, hl - 0.008],
    ];
  } else {
    mountingHolesM = [
      [-hw, -hl],
      [hw, -hl],
      [hw, hl],
      [-hw, hl],
    ];
  }

  const baseMassKg =
    areaCm2 * (thicknessMm / 1.6) * 0.00052 +
    (form.id === 'mini_itx' ? 0.42 : form.id === 'pcie_gpu' ? 0.68 : form.id === 'arm_sbc' ? 0.055 : form.id === 'm2_nvme' ? 0.011 : 0.045) +
    (heatsinkInstalled ? (form.id === 'pcie_gpu' ? 0.34 : form.id === 'mini_itx' ? 0.24 : 0.035) : 0);

  const bomCostUsd = Math.round(
    (form.id === 'mcu_dev'
      ? 14
      : form.id === 'arm_sbc'
        ? 68
        : form.id === 'mini_itx'
          ? 245
          : form.id === 'pcie_gpu'
            ? 580
            : form.id === 'm2_nvme'
              ? 89
              : 135) +
      (copperLayers - 2) * 9 +
      (finish.id === 'enig_gold' ? 8 : 0),
  );

  return {
    form,
    mask,
    finish,
    widthMm,
    lengthMm,
    widthM,
    lengthM,
    thicknessMm,
    thicknessM,
    standoffHeightM,
    copperLayers,
    stackupLayers: buildStackupLayers(copperLayers, thicknessMm),
    mountingHolesM,
    holeRadiusM,
    traceDensity01,
    heatsinkInstalled,
    traceCount,
    viaCount,
    componentCount,
    drcErrors: 0,
    impedanceLabel: copperLayers >= 4 ? '50Ω SE · 90Ω USB · 85Ω PCIe' : '50Ω Standard FR-4',
    massKg: Number(baseMassKg.toFixed(3)),
    bomCostUsd,
  };
}

/**
 * Computes live electrical rails, thermal state (including thermal throttling when heatsink is removed!),
 * and 36 deterministic normalized samples (0..1) for the live HUD oscilloscope trace.
 */
export function computePcbLiveTelemetry(
  specs: PcbComputedSpecs,
  state: PcbLiveState,
  seed: number,
): PcbLiveTelemetry {
  const ambientC = 24.0;
  const resetDip = state.resetFlash01 > 0.15 ? 0.15 : 1.0;

  if (!state.powerOn) {
    const flatSamples = Array.from({ length: 36 }, () => 0.12);
    return {
      vinVolts: 0,
      vcoreVolts: 0,
      rail3v3Volts: 0,
      powerWatts: 0,
      currentAmps: 0,
      junctionTempC: ambientC,
      thermalThrottle: false,
      thermalStatusLabel: 'COLD',
      clockMhz: 0,
      probeReadout: '0.00V · Power OFF',
      probeSamples: flatSamples,
    };
  }

  const load = Math.max(0, Math.min(1, state.stressLoad01));
  const rawPowerW = (specs.form.idleWatts + (specs.form.peakWatts - specs.form.idleWatts) * load) * resetDip;

  // Thermal resistance C/W rises sharply when heatsink is removed on high-TDP boards
  const hasBigThermal = specs.form.id === 'mini_itx' || specs.form.id === 'pcie_gpu';
  const rTheta = state.heatsinkInstalled
    ? hasBigThermal
      ? 0.24
      : specs.form.id === 'arm_sbc' || specs.form.id === 'custom_fpga'
        ? 2.1
        : 6.5
    : hasBigThermal
      ? 0.68
      : specs.form.id === 'arm_sbc' || specs.form.id === 'custom_fpga'
        ? 5.8
        : 11.0;

  const rawTempC = ambientC + rawPowerW * rTheta;
  const thermalThrottle = rawTempC >= 92;
  const junctionTempC = Number(Math.min(108, rawTempC).toFixed(1));
  const throttleFactor = thermalThrottle ? 0.68 : 1.0;

  const powerWatts = Number((rawPowerW * throttleFactor).toFixed(2));
  const vinDroop = load * 0.08;
  const vinVolts = Number(Math.max(0, (specs.form.nominalVinV - vinDroop) * resetDip).toFixed(2));
  const vcoreVolts = Number(Math.max(0, (specs.form.vcoreV * (0.94 + 0.08 * load)) * resetDip).toFixed(2));
  const rail3v3Volts = Number((3.3 * resetDip - load * 0.02).toFixed(2));
  const currentAmps = Number((vinVolts > 0.1 ? powerWatts / vinVolts : 0).toFixed(2));
  const clockMhz = Math.round(specs.form.clockMhz * (0.45 + 0.55 * load) * throttleFactor * resetDip);

  const thermalStatusLabel: PcbLiveTelemetry['thermalStatusLabel'] = thermalThrottle
    ? 'THROTTLING'
    : junctionTempC >= 68
      ? 'WARM'
      : 'NOMINAL';

  // Deterministic oscilloscope trace (36 points normalized 0.08..0.92)
  const phase = state.elapsedSec * 4.5;
  const samples: number[] = [];
  let probeReadout = '';

  for (let i = 0; i < 36; i++) {
    const t = i / 35;
    const microNoise = (hash01(`osc_${i}_${Math.floor(state.elapsedSec * 6)}`, seed) - 0.5) * 0.03;

    if (state.activeProbe === 'vin_rail') {
      const rippleAmp = 0.035 + load * 0.065;
      const v = 0.72 + Math.sin(t * Math.PI * 10 + phase) * rippleAmp + microNoise;
      samples.push(Math.max(0.08, Math.min(0.94, v)));
    } else if (state.activeProbe === 'rail_3v3') {
      const rippleAmp = 0.015 + load * 0.025;
      const v = 0.62 + Math.sin(t * Math.PI * 14 + phase * 1.3) * rippleAmp + microNoise * 0.6;
      samples.push(Math.max(0.08, Math.min(0.94, v)));
    } else if (state.activeProbe === 'sys_clock') {
      const cycles = 5.5 + load * 2.5;
      const s = Math.sin(t * Math.PI * 2 * cycles + phase * 2.0);
      const sq = s >= 0 ? 0.84 : 0.18;
      // Slight realistic overshoot on rising edge
      const overshoot = Math.abs(s) < 0.25 ? (s >= 0 ? 0.05 : -0.04) : 0;
      samples.push(Math.max(0.08, Math.min(0.94, sq + overshoot + microNoise * 0.5)));
    } else if (state.activeProbe === 'spi_bus') {
      const bitIndex = Math.floor((t * 24 + state.elapsedSec * 12) % 64);
      const bitHigh = hash01(`spi_bit_${bitIndex}`, seed) > (0.58 - load * 0.28);
      samples.push(bitHigh ? 0.82 + microNoise * 0.4 : 0.2 + microNoise * 0.4);
    } else {
      // 90-ohm differential eye/sine pair
      const carrier = Math.sin(t * Math.PI * 8 + phase * 2.4) * (0.32 + load * 0.08);
      const harmonic = Math.sin(t * Math.PI * 16 - phase * 1.4) * 0.08;
      samples.push(Math.max(0.08, Math.min(0.94, 0.5 + carrier + harmonic + microNoise)));
    }
  }

  if (state.activeProbe === 'vin_rail') {
    probeReadout = `${vinVolts.toFixed(2)}V DC · ${Math.round(18 + load * 34)}mVpp ripple`;
  } else if (state.activeProbe === 'rail_3v3') {
    probeReadout = `${rail3v3Volts.toFixed(2)}V LDO · ${Math.round(6 + load * 9)}mVpp clean`;
  } else if (state.activeProbe === 'sys_clock') {
    probeReadout = `${clockMhz} MHz · 50% duty · <12ps jitter`;
  } else if (state.activeProbe === 'spi_bus') {
    probeReadout = `${Math.round(24 + load * 56)} Mbps · CS0 Active · 0 CRC err`;
  } else {
    probeReadout = `±400mV Diff · Eye Open ${thermalThrottle ? '72%' : '94%'}`;
  }

  return {
    vinVolts,
    vcoreVolts,
    rail3v3Volts,
    powerWatts,
    currentAmps,
    junctionTempC,
    thermalThrottle,
    thermalStatusLabel,
    clockMhz,
    probeReadout,
    probeSamples: samples,
  };
}
