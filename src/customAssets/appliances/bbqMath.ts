/**
 * Pure deterministic thermodynamics, Maillard sear browning, and pitmaster state math
 * for the Backyard BBQ Grill & Smoker Station (`appliance_bbq_grill_v1`).
 */

export type BbqArchetypeId = 'propane_4burner' | 'charcoal_kettle' | 'offset_smoker';

export type BbqHeatSetting = 0 | 1 | 2 | 3; // 0=Off, 1=Low/Smoke, 2=Med/Roast, 3=High/Sear

export type BbqDonenessStage =
  | 'Raw'
  | 'Warming'
  | 'Rare'
  | 'Medium-Rare'
  | 'Medium'
  | 'Well-Done'
  | 'Charred';

export interface BbqArchetypeSpec {
  index: 0 | 1 | 2;
  id: BbqArchetypeId;
  label: string;
  shortLabel: string;
  fuelLabel: string;
  maxBtuPerHr: number;
  grateAreaSqIn: number;
  massKg: number;
  targetLowF: number;
  targetMedF: number;
  targetHighF: number;
  defaultBaseColor: string;
  defaultAccentColor: string;
}

export const BBQ_ARCHETYPE_SPECS: readonly BbqArchetypeSpec[] = [
  {
    index: 0,
    id: 'propane_4burner',
    label: '4-Burner Stainless Gas Grill',
    shortLabel: 'Gas 4-Burner',
    fuelLabel: '20 lb LP Propane · 48,000 BTU + 12k Side Burner',
    maxBtuPerHr: 60000,
    grateAreaSqIn: 620,
    massKg: 58,
    targetLowF: 275,
    targetMedF: 410,
    targetHighF: 565,
    defaultBaseColor: '#cfd6df',
    defaultAccentColor: '#d97706',
  },
  {
    index: 1,
    id: 'charcoal_kettle',
    label: '22" Porcelain Charcoal Kettle',
    shortLabel: 'Charcoal Kettle',
    fuelLabel: 'Hardwood Lump Charcoal · Top/Bottom Damper',
    maxBtuPerHr: 32000,
    grateAreaSqIn: 363,
    massKg: 17.5,
    targetLowF: 250,
    targetMedF: 385,
    targetHighF: 540,
    defaultBaseColor: '#1b1f28',
    defaultAccentColor: '#dc2626',
  },
  {
    index: 2,
    id: 'offset_smoker',
    label: 'Texas Offset Barrel Smoker',
    shortLabel: 'Offset Smoker',
    fuelLabel: 'Post-Oak & Hickory Splits · Indirect Convection',
    maxBtuPerHr: 42000,
    grateAreaSqIn: 740,
    massKg: 94,
    targetLowF: 225,
    targetMedF: 315,
    targetHighF: 445,
    defaultBaseColor: '#1f232b',
    defaultAccentColor: '#b45309',
  },
] as const;

export function getBbqArchetypeSpec(indexOrId: number | BbqArchetypeId | undefined): BbqArchetypeSpec {
  if (typeof indexOrId === 'string') {
    return BBQ_ARCHETYPE_SPECS.find((s) => s.id === indexOrId) ?? BBQ_ARCHETYPE_SPECS[0];
  }
  const idx = Math.max(0, Math.min(BBQ_ARCHETYPE_SPECS.length - 1, Math.round(indexOrId ?? 0)));
  return BBQ_ARCHETYPE_SPECS[idx] ?? BBQ_ARCHETYPE_SPECS[0];
}

export interface BbqThermalTelemetry {
  targetChamberF: number;
  chamberTempF: number;
  chamberTempC: number;
  btuPerHr: number;
  smokeIntensity01: number;
  emberGlow01: number;
  flameHeight01: number;
  heatBandLabel: 'COLD' | 'SMOKE' | 'ROAST' | 'SEAR';
}

export function computeBbqTargetTelemetry(params: {
  archetype: BbqArchetypeSpec;
  ignited: boolean;
  heatSetting: BbqHeatSetting;
  lidOpen01: number;
  damperOpen01: number;
  woodChipsActive: boolean;
  currentChamberF?: number;
  dtSec?: number;
}): BbqThermalTelemetry {
  const ambientF = 72;
  const lidFactor = 1 - Math.max(0, Math.min(1, params.lidOpen01)) * 0.24;
  const damperFactor =
    params.archetype.id === 'propane_4burner'
      ? 1.0
      : 0.58 + Math.max(0, Math.min(1, params.damperOpen01)) * 0.42;

  let baseTargetF = ambientF;
  let btuFrac = 0;
  if (params.ignited && params.heatSetting > 0) {
    if (params.heatSetting === 1) {
      baseTargetF = params.archetype.targetLowF;
      btuFrac = 0.34;
    } else if (params.heatSetting === 2) {
      baseTargetF = params.archetype.targetMedF;
      btuFrac = 0.68;
    } else {
      baseTargetF = params.archetype.targetHighF;
      btuFrac = 1.0;
    }
  }

  const targetChamberF =
    params.ignited && params.heatSetting > 0
      ? Math.round(ambientF + (baseTargetF - ambientF) * lidFactor * damperFactor)
      : ambientF;

  let chamberTempF = params.currentChamberF ?? targetChamberF;
  if (params.dtSec && params.dtSec > 0) {
    const rate = targetChamberF > chamberTempF ? 0.58 : 0.26;
    const alpha = 1 - Math.exp(-rate * params.dtSec);
    chamberTempF = chamberTempF + (targetChamberF - chamberTempF) * alpha;
  } else {
    chamberTempF = targetChamberF;
  }

  const chamberTempC = Math.round(((chamberTempF - 32) * 5) / 9);
  const btuPerHr = Math.round(params.archetype.maxBtuPerHr * btuFrac * damperFactor);
  const heatNorm = Math.max(0, Math.min(1, (chamberTempF - 110) / 440));
  const smokeBase =
    params.archetype.id === 'offset_smoker'
      ? 0.72
      : params.archetype.id === 'charcoal_kettle'
        ? 0.48
        : 0.22;
  const smokeIntensity01 =
    params.ignited && params.heatSetting > 0
      ? Math.min(1, (smokeBase + (params.woodChipsActive ? 0.38 : 0)) * (0.45 + 0.55 * heatNorm))
      : 0;
  const emberGlow01 = params.ignited && params.heatSetting > 0 ? Math.min(1, 0.28 + heatNorm * 0.72) : 0;
  const flameHeight01 =
    params.ignited && params.heatSetting > 0
      ? params.archetype.id === 'propane_4burner'
        ? btuFrac
        : Math.min(1, btuFrac * damperFactor * 0.85)
      : 0;

  const heatBandLabel: BbqThermalTelemetry['heatBandLabel'] =
    chamberTempF < 160
      ? 'COLD'
      : chamberTempF < 305
        ? 'SMOKE'
        : chamberTempF < 445
          ? 'ROAST'
          : 'SEAR';

  return {
    targetChamberF,
    chamberTempF: Math.round(chamberTempF),
    chamberTempC,
    btuPerHr,
    smokeIntensity01: Number(smokeIntensity01.toFixed(3)),
    emberGlow01: Number(emberGlow01.toFixed(3)),
    flameHeight01: Number(flameHeight01.toFixed(3)),
    heatBandLabel,
  };
}

export function classifyBbqDoneness(internalTempF: number): BbqDonenessStage {
  if (internalTempF < 95) return 'Raw';
  if (internalTempF < 120) return 'Warming';
  if (internalTempF < 131) return 'Rare';
  if (internalTempF < 141) return 'Medium-Rare';
  if (internalTempF < 155) return 'Medium';
  if (internalTempF < 176) return 'Well-Done';
  return 'Charred';
}

/**
 * Advances food internal temperature and Maillard sear level (0..1) deterministically.
 */
export function stepBbqFoodCooking(params: {
  internalTempF: number;
  sear01: number;
  chamberTempF: number;
  foodLoaded: boolean;
  dtSec: number;
}): { internalTempF: number; sear01: number; doneness: BbqDonenessStage } {
  if (!params.foodLoaded || params.dtSec <= 0) {
    return {
      internalTempF: params.internalTempF,
      sear01: params.sear01,
      doneness: classifyBbqDoneness(params.internalTempF),
    };
  }
  const dt = Math.min(params.dtSec, 0.25);
  let nextTemp = params.internalTempF;
  let nextSear = params.sear01;

  if (params.chamberTempF > 150) {
    // Accelerated studio time-scale so pitmasters can watch real sear & doneness climb in ~18-28s
    const tempDrive = Math.max(0, (params.chamberTempF - nextTemp) * 0.022);
    nextTemp = Math.min(198, nextTemp + tempDrive * dt);
    if (params.chamberTempF >= 260) {
      const searRate = ((params.chamberTempF - 220) / 360) * 0.048;
      nextSear = Math.min(1, nextSear + searRate * dt);
    }
  } else if (nextTemp > 72) {
    nextTemp = Math.max(72, nextTemp - 1.2 * dt);
  }

  return {
    internalTempF: Number(nextTemp.toFixed(1)),
    sear01: Number(nextSear.toFixed(3)),
    doneness: classifyBbqDoneness(nextTemp),
  };
}

/**
 * Computes interpolated RGB hex colors for grilled steak, burger patty, sausage, and corn
 * across Maillard sear progress `sear01` in [0, 1].
 */
export function computeBbqSearColors(sear01: number): {
  steakHex: string;
  burgerHex: string;
  sausageHex: string;
  cornHex: string;
  grillMarkOpacity: number;
} {
  const s = Math.max(0, Math.min(1, sear01));
  const lerpHex = (a: [number, number, number], b: [number, number, number], t: number): string => {
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
  };
  const steakHex =
    s < 0.65
      ? lerpHex([182, 54, 52], [116, 56, 32], s / 0.65)
      : lerpHex([116, 56, 32], [58, 28, 18], (s - 0.65) / 0.35);
  const burgerHex =
    s < 0.65
      ? lerpHex([168, 66, 58], [104, 54, 34], s / 0.65)
      : lerpHex([104, 54, 34], [52, 26, 17], (s - 0.65) / 0.35);
  const sausageHex =
    s < 0.7
      ? lerpHex([198, 114, 88], [148, 66, 34], s / 0.7)
      : lerpHex([148, 66, 34], [84, 34, 18], (s - 0.7) / 0.3);
  const cornHex = lerpHex([242, 206, 62], [218, 152, 36], s);

  return {
    steakHex,
    burgerHex,
    sausageHex,
    cornHex,
    grillMarkOpacity: Number(Math.max(0, Math.min(0.92, (s - 0.14) * 1.15)).toFixed(2)),
  };
}
