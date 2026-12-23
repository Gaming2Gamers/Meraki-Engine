import {
  buildToasterFoodSlotSpecs,
  checkBreadFitsToasterSlot,
  STANDARD_BREAD_SLICE_ENVELOPE_M,
} from '../appliances/toasterMath';

export { STANDARD_BREAD_SLICE_ENVELOPE_M };

/**
 * Pure deterministic bakery, Maillard browning, nutrition, and toaster-socket
 * compatibility math for the new `Food & Bakery` category (Bread Slice, Artisan Loaf, Bagel).
 */

export type BreadStyleId = 'pullman_white' | 'country_sourdough' | 'multigrain_wheat';
export type BagelToppingId = 'plain' | 'sesame' | 'everything' | 'cinnamon_raisin';
export type BreadSpreadId = 'none' | 'butter' | 'strawberry_jam' | 'cream_cheese';

export interface BreadNutritionSpec {
  totalKcal: number;
  remainingKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  servingLabel: string;
}

export interface MaillardPalette {
  stageLabel: 'Fresh Soft' | 'Lightly Warmed' | 'Light Golden' | 'Golden Crisp' | 'Deep Amber' | 'Dark Charred';
  crumbHex: string;
  crustHex: string;
  toastRoughness: number;
}

export interface BreadToasterCompatibilityReport {
  fitsWideSlot: boolean;
  foodCategory: 'bread_slice' | 'bagel_half' | 'whole_loaf';
  itemBoundsM: [number, number, number];
  clearanceMm: [number, number, number];
  summary: string;
}

export const BREAD_STYLE_META: Record<
  BreadStyleId,
  {
    label: string;
    crumbBaseRgb: [number, number, number];
    crustBaseRgb: [number, number, number];
    kcalPerSlice: number;
    carbsG: number;
    proteinG: number;
    fatG: number;
    alveoliDensity: number;
  }
> = {
  pullman_white: {
    label: 'Classic Pullman White',
    crumbBaseRgb: [246, 236, 214],
    crustBaseRgb: [194, 134, 68],
    kcalPerSlice: 80,
    carbsG: 15,
    proteinG: 2.7,
    fatG: 1.0,
    alveoliDensity: 0.35,
  },
  country_sourdough: {
    label: 'Country Sourdough',
    crumbBaseRgb: [236, 223, 194],
    crustBaseRgb: [152, 94, 44],
    kcalPerSlice: 110,
    carbsG: 21,
    proteinG: 4.2,
    fatG: 0.8,
    alveoliDensity: 0.85,
  },
  multigrain_wheat: {
    label: 'Seeded Multigrain Wheat',
    crumbBaseRgb: [196, 160, 118],
    crustBaseRgb: [122, 76, 38],
    kcalPerSlice: 105,
    carbsG: 18,
    proteinG: 4.6,
    fatG: 1.9,
    alveoliDensity: 0.55,
  },
};

export const BAGEL_TOPPING_META: Record<
  BagelToppingId,
  { label: string; crustRgb: [number, number, number]; kcalPerBagel: number }
> = {
  plain: { label: 'Classic Boiled Plain', crustRgb: [198, 136, 66], kcalPerBagel: 270 },
  sesame: { label: 'Toasted Sesame', crustRgb: [192, 130, 62], kcalPerBagel: 285 },
  everything: { label: 'Everything Seasoning', crustRgb: [186, 126, 62], kcalPerBagel: 290 },
  cinnamon_raisin: { label: 'Cinnamon Raisin', crustRgb: [168, 102, 52], kcalPerBagel: 295 },
};

export const SPREAD_KCAL: Record<BreadSpreadId, { label: string; kcal: number; fatG: number; carbsG: number }> = {
  none: { label: 'Plain', kcal: 0, fatG: 0, carbsG: 0 },
  butter: { label: 'Salted Butter', kcal: 52, fatG: 5.8, carbsG: 0 },
  strawberry_jam: { label: 'Strawberry Jam', kcal: 48, fatG: 0, carbsG: 12 },
  cream_cheese: { label: 'Whipped Cream Cheese', kcal: 78, fatG: 7.4, carbsG: 1.5 },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    clamp(r).toString(16).padStart(2, '0') +
    clamp(g).toString(16).padStart(2, '0') +
    clamp(b).toString(16).padStart(2, '0')
  );
}

/**
 * Computes physically believable Maillard browning colors and surface dryness/roughness
 * for a bread crumb face and crust rim as `toast01` progresses from 0.0 (fresh) to 1.0 (dark char).
 */
export function computeMaillardToastPalette(
  style: BreadStyleId,
  rawToast01: number,
): MaillardPalette {
  const t = Math.max(0, Math.min(1, Number.isFinite(rawToast01) ? rawToast01 : 0));
  const base = BREAD_STYLE_META[style];
  const goldenRgb: [number, number, number] = [194, 128, 56];
  const deepAmberRgb: [number, number, number] = [126, 66, 26];
  const charRgb: [number, number, number] = [38, 25, 19];

  let cRgb: [number, number, number];
  if (t <= 0.45) {
    const u = t / 0.45;
    cRgb = [
      lerp(base.crumbBaseRgb[0], goldenRgb[0], u),
      lerp(base.crumbBaseRgb[1], goldenRgb[1], u),
      lerp(base.crumbBaseRgb[2], goldenRgb[2], u),
    ];
  } else if (t <= 0.78) {
    const u = (t - 0.45) / 0.33;
    cRgb = [
      lerp(goldenRgb[0], deepAmberRgb[0], u),
      lerp(goldenRgb[1], deepAmberRgb[1], u),
      lerp(goldenRgb[2], deepAmberRgb[2], u),
    ];
  } else {
    const u = (t - 0.78) / 0.22;
    cRgb = [
      lerp(deepAmberRgb[0], charRgb[0], u),
      lerp(deepAmberRgb[1], charRgb[1], u),
      lerp(deepAmberRgb[2], charRgb[2], u),
    ];
  }

  // Crust darkens gently alongside crumb
  const crustDarken = 1 - t * 0.48;
  const crustRgb: [number, number, number] = [
    base.crustBaseRgb[0] * crustDarken,
    base.crustBaseRgb[1] * crustDarken,
    base.crustBaseRgb[2] * crustDarken,
  ];

  const stageLabel: MaillardPalette['stageLabel'] =
    t < 0.08
      ? 'Fresh Soft'
      : t < 0.25
        ? 'Lightly Warmed'
        : t < 0.48
          ? 'Light Golden'
          : t < 0.72
            ? 'Golden Crisp'
            : t < 0.9
              ? 'Deep Amber'
              : 'Dark Charred';

  return {
    stageLabel,
    crumbHex: rgbToHex(cRgb[0], cRgb[1], cRgb[2]),
    crustHex: rgbToHex(crustRgb[0], crustRgb[1], crustRgb[2]),
    // Fresh crumb is plush matte (~0.88); toasted crumb crisps slightly tighter (~0.76)
    toastRoughness: Number(lerp(0.88, 0.76, Math.min(1, t * 1.15)).toFixed(3)),
  };
}

/**
 * Computes real-world nutrition stats for bread slices, loaves, or bagels including spreads and bites taken.
 */
export function computeBreadNutrition(params: {
  kind: 'bread_slice' | 'artisan_loaf' | 'artisan_bagel';
  style: BreadStyleId;
  bagelTopping?: BagelToppingId;
  spread: BreadSpreadId;
  bitesTaken: number;
  maxBites?: number;
  slicesPerLoaf?: number;
}): BreadNutritionSpec {
  const maxBites = Math.max(1, params.maxBites ?? 4);
  const bites = Math.max(0, Math.min(maxBites, Math.round(params.bitesTaken)));
  const remainFrac = Math.max(0, (maxBites - bites) / maxBites);
  const spreadInfo = SPREAD_KCAL[params.spread];

  if (params.kind === 'artisan_bagel') {
    const bMeta = BAGEL_TOPPING_META[params.bagelTopping ?? 'everything'];
    const total = bMeta.kcalPerBagel + spreadInfo.kcal;
    return {
      totalKcal: Math.round(total),
      remainingKcal: Math.round(total * remainFrac),
      carbsG: Number(((52 + spreadInfo.carbsG) * remainFrac).toFixed(1)),
      proteinG: Number((10.5 * remainFrac).toFixed(1)),
      fatG: Number(((1.8 + spreadInfo.fatG) * remainFrac).toFixed(1)),
      servingLabel: '1 Boiled Bagel (105 g)',
    };
  }

  const sMeta = BREAD_STYLE_META[params.style];
  if (params.kind === 'artisan_loaf') {
    const slices = Math.max(6, params.slicesPerLoaf ?? 12);
    const total = sMeta.kcalPerSlice * slices;
    return {
      totalKcal: Math.round(total),
      remainingKcal: Math.round(total),
      carbsG: Number((sMeta.carbsG * slices).toFixed(1)),
      proteinG: Number((sMeta.proteinG * slices).toFixed(1)),
      fatG: Number((sMeta.fatG * slices).toFixed(1)),
      servingLabel: `Whole Loaf (~${slices} toaster slices)`,
    };
  }

  const total = sMeta.kcalPerSlice + spreadInfo.kcal;
  return {
    totalKcal: Math.round(total),
    remainingKcal: Math.round(total * remainFrac),
    carbsG: Number(((sMeta.carbsG + spreadInfo.carbsG) * remainFrac).toFixed(1)),
    proteinG: Number((sMeta.proteinG * remainFrac).toFixed(1)),
    fatG: Number(((sMeta.fatG + spreadInfo.fatG) * remainFrac).toFixed(1)),
    servingLabel: `1 Slice (${Math.round(STANDARD_BREAD_SLICE_ENVELOPE_M.thicknessZ * 1000)} mm · 36 g)`,
  };
}

/**
 * Verifies exact physical compatibility against the Countertop Pop-Up Toaster's
 * `FOOD_SOCKET_BREAD_SLOT_1` clearance envelope (`134 × 124 × 32 mm`).
 */
export function verifyBreadToasterCompatibility(
  kind: 'bread_slice' | 'artisan_loaf' | 'artisan_bagel',
  thicknessM?: number,
): BreadToasterCompatibilityReport {
  const slot1 = buildToasterFoodSlotSpecs(2)[0];

  if (kind === 'artisan_loaf') {
    const sliceBounds: [number, number, number] = [
      STANDARD_BREAD_SLICE_ENVELOPE_M.lengthX,
      STANDARD_BREAD_SLICE_ENVELOPE_M.heightY,
      thicknessM ?? STANDARD_BREAD_SLICE_ENVELOPE_M.thicknessZ,
    ];
    const check = checkBreadFitsToasterSlot(slot1, sliceBounds);
    return {
      fitsWideSlot: check.fits,
      foodCategory: 'whole_loaf',
      itemBoundsM: sliceBounds,
      clearanceMm: check.clearanceMm,
      summary: `Yields 18 mm slices matching FOOD_SOCKET_BREAD_SLOT (+${check.clearanceMm[2]} mm side clearance)`,
    };
  }

  if (kind === 'artisan_bagel') {
    // A sliced bagel half is ~110 mm diameter × 24 mm thick -> fits 36 mm wide toaster slot easily!
    const halfBounds: [number, number, number] = [0.11, 0.11, thicknessM ?? 0.024];
    const check = checkBreadFitsToasterSlot(slot1, halfBounds);
    return {
      fitsWideSlot: check.fits,
      foodCategory: 'bagel_half',
      itemBoundsM: halfBounds,
      clearanceMm: check.clearanceMm,
      summary: check.fits
        ? `Halved Bagel fits Toaster Wide-Slot (+${check.clearanceMm[2]} mm clearance · Bagel Mode ready)`
        : 'Too thick for standard toaster slot',
    };
  }

  const sliceBounds: [number, number, number] = [
    STANDARD_BREAD_SLICE_ENVELOPE_M.lengthX,
    STANDARD_BREAD_SLICE_ENVELOPE_M.heightY,
    thicknessM ?? STANDARD_BREAD_SLICE_ENVELOPE_M.thicknessZ,
  ];
  const check = checkBreadFitsToasterSlot(slot1, sliceBounds);
  return {
    fitsWideSlot: check.fits,
    foodCategory: 'bread_slice',
    itemBoundsM: sliceBounds,
    clearanceMm: check.clearanceMm,
    summary: check.fits
      ? `Fits FOOD_SOCKET_BREAD_SLOT (${Math.round(sliceBounds[0] * 1000)}×${Math.round(sliceBounds[1] * 1000)}×${Math.round(sliceBounds[2] * 1000)} mm)`
      : `Exceeds 32 mm toaster slot clearance`,
  };
}
