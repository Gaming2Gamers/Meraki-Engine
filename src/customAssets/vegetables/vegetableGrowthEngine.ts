import * as THREE from 'three';
import { VegArchetypeId } from './vegetableSculptors';

export type VegHabitatKind =
  | 'underground_root'
  | 'underground_tuber'
  | 'underground_bulb'
  | 'sheathed_allium'
  | 'rosette_brassica'
  | 'brussels_stalk'
  | 'leafy_bed'
  | 'staked_bush'
  | 'sprawling_vine'
  | 'bush_squash'
  | 'trellis_vine'
  | 'corn_stalk'
  | 'spear_bed'
  | 'stalk_clump'
  | 'legume_trellis'
  | 'legume_bush'
  | 'thistle_plant'
  | 'woodland_log'
  | 'woodland_compost';

export interface VegHabitatProfile {
  kind: VegHabitatKind;
  habitatLabel: string;
  isUnderground: boolean;
  isFungi: boolean;
  daysToHarvest: number;
  blossomHex: string;
  hasBlossoms: boolean;
  hasStakeOrTrellis: boolean;
  /** Target mature living plant height in meters (soil base to top of foliage/stalk) */
  maturePlantHeightM: number;
  /** Soil mound or log radius in meters */
  bedRadiusM: number;
}

export type GrowthStageName =
  | 'Seedling Sprout'
  | 'Young Vegetative'
  | 'Flowering & Set'
  | 'Harvest Ready';

export interface GrowthCurveValues {
  stage01: number;
  stageName: GrowthStageName;
  /** Baby cotyledon / pinhead scale (peaks early, fades as true foliage takes over) */
  cotyledonScale: number;
  /** Main plant stem / vine / stalk growth factor [0.08..1] */
  stemScale: number;
  /** True leaves / fronds / canopy expansion factor [0..1] */
  foliageScale: number;
  /** Blossom bloom factor (peaks in 0.45..0.80 flowering window) [0..1] */
  flowerScale: number;
  /** Edible harvestable produce growth factor [0..1] */
  cropScale: number;
  /** Color transition from unripe young green (0) to harvest-ripe cultivar pigment (1) */
  cropRipeness01: number;
  /** Underground root/mycelium expansion factor [0.15..1] */
  rootNetworkScale: number;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Pure deterministic botanical growth-curve evaluator mapping a single continuous
 * `growthStage` parameter (0.00 = freshly sprouted seedling, 1.00 = full harvest maturity)
 * into synchronized organ growth curves for cotyledons, stems, true foliage, blossoms,
 * underground roots/mycelium, and ripening produce.
 */
export function evaluateGrowthCurves(
  growthStage01: number,
  isUnderground: boolean,
  isFungi: boolean,
): GrowthCurveValues {
  const s = THREE.MathUtils.clamp(growthStage01, 0, 1);

  let stageName: GrowthStageName;
  if (s < 0.25) {
    stageName = 'Seedling Sprout';
  } else if (s < 0.56) {
    stageName = 'Young Vegetative';
  } else if (s < 0.84) {
    stageName = 'Flowering & Set';
  } else {
    stageName = 'Harvest Ready';
  }

  if (isFungi) {
    // Mycelium pinning (0..0.25) -> tight button flush (0.25..0.60) -> full open caps (0.60..1.0)
    const cotyledonScale = 1.0 - smoothstep01(0.18, 0.46, s);
    const stemScale = 0.16 + 0.84 * smoothstep01(0.05, 0.92, s);
    const foliageScale = smoothstep01(0.12, 0.95, s);
    const cropScale = 0.14 + 0.86 * smoothstep01(0.06, 0.96, s);
    const cropRipeness01 = smoothstep01(0.15, 0.88, s);
    return {
      stage01: s,
      stageName: s < 0.25 ? 'Seedling Sprout' : s < 0.56 ? 'Young Vegetative' : s < 0.84 ? 'Flowering & Set' : 'Harvest Ready',
      cotyledonScale,
      stemScale,
      foliageScale,
      flowerScale: 0,
      cropScale,
      cropRipeness01,
      rootNetworkScale: 0.35 + 0.65 * smoothstep01(0.0, 0.75, s),
    };
  }

  // Cotyledons sprout strongly at 0..0.26 then recede as true leaves shade them out
  const cotyledonScale = (0.65 + 0.35 * smoothstep01(0.0, 0.14, s)) * (1.0 - smoothstep01(0.28, 0.54, s));

  // Stems & vines ramp steadily from tender shoot to full framework
  const stemScale = 0.08 + 0.92 * smoothstep01(0.04, 0.84, s);

  // True foliage unfurls right after cotyledons establish
  const foliageScale = smoothstep01(0.12, 0.86, s);

  // Blossoms open during mid-to-late flowering window, tapering slightly at full harvest
  const bloomUp = smoothstep01(0.38, 0.58, s);
  const bloomDown = 1.0 - 0.68 * smoothstep01(0.76, 0.98, s);
  const flowerScale = bloomUp * bloomDown;

  // Underground roots/tubers/bulbs begin swelling earlier (0.22..1.0); above-ground fruits set post-bloom (0.44..1.0)
  const cropScale = isUnderground
    ? 0.08 + 0.92 * smoothstep01(0.18, 0.98, s)
    : smoothstep01(0.42, 0.98, s);

  const cropRipeness01 = isUnderground
    ? smoothstep01(0.22, 0.86, s)
    : smoothstep01(0.58, 0.96, s);

  const rootNetworkScale = 0.18 + 0.82 * smoothstep01(0.0, 0.88, s);

  return {
    stage01: s,
    stageName,
    cotyledonScale,
    stemScale,
    foliageScale,
    flowerScale,
    cropScale,
    cropRipeness01,
    rootNetworkScale,
  };
}

/**
 * Classifies each of the 47 culinary vegetables into its authentic natural growing habitat,
 * days-to-harvest cycle, blossom pigment, and soil/trellis/log footprint.
 */
export function getVegetableHabitatProfile(
  archetype: VegArchetypeId,
  subType: string,
): VegHabitatProfile {
  if (archetype === 'taproot') {
    const isSweetPotato = subType === 'sweet_potato';
    return {
      kind: isSweetPotato ? 'underground_tuber' : 'underground_root',
      habitatLabel: isSweetPotato ? 'Vine Mound Bed' : 'Tilled Root Bed',
      isUnderground: true,
      isFungi: false,
      daysToHarvest: subType === 'radish' ? 28 : isSweetPotato ? 105 : subType === 'carrot' ? 72 : 65,
      blossomHex: isSweetPotato ? '#e8c8f2' : '#f4f2e8',
      hasBlossoms: isSweetPotato,
      hasStakeOrTrellis: false,
      maturePlantHeightM: isSweetPotato ? 0.34 : 0.42,
      bedRadiusM: 0.24,
    };
  }

  if (archetype === 'tuber') {
    return {
      kind: 'underground_tuber',
      habitatLabel: subType === 'ginger' ? 'Tropical Loam Bed' : 'Hilled Potato Mound',
      isUnderground: true,
      isFungi: false,
      daysToHarvest: subType === 'ginger' ? 140 : 95,
      blossomHex: subType === 'potato' ? '#e8dcfa' : '#f4e6b4',
      hasBlossoms: subType === 'potato',
      hasStakeOrTrellis: false,
      maturePlantHeightM: subType === 'taro' ? 0.56 : 0.48,
      bedRadiusM: 0.26,
    };
  }

  if (archetype === 'bulb') {
    if (subType === 'leek' || subType === 'scallion') {
      return {
        kind: 'sheathed_allium',
        habitatLabel: 'Blanched Soil Row',
        isUnderground: true,
        isFungi: false,
        daysToHarvest: subType === 'scallion' ? 55 : 110,
        blossomHex: '#f0ecf8',
        hasBlossoms: false,
        hasStakeOrTrellis: false,
        maturePlantHeightM: 0.52,
        bedRadiusM: 0.22,
      };
    }
    if (subType === 'fennel') {
      return {
        kind: 'underground_bulb',
        habitatLabel: 'Garden Loam Bed',
        isUnderground: false,
        isFungi: false,
        daysToHarvest: 80,
        blossomHex: '#e8d846',
        hasBlossoms: true,
        hasStakeOrTrellis: false,
        maturePlantHeightM: 0.50,
        bedRadiusM: 0.24,
      };
    }
    return {
      kind: 'underground_bulb',
      habitatLabel: 'Raised Allium Bed',
      isUnderground: true,
      isFungi: false,
      daysToHarvest: subType === 'garlic' ? 180 : 105,
      blossomHex: '#ebe4f8',
      hasBlossoms: false,
      hasStakeOrTrellis: false,
      maturePlantHeightM: 0.48,
      bedRadiusM: 0.23,
    };
  }

  if (archetype === 'floret') {
    if (subType === 'brussels_sprouts') {
      return {
        kind: 'brussels_stalk',
        habitatLabel: 'Brassica Garden Bed',
        isUnderground: false,
        isFungi: false,
        daysToHarvest: 100,
        blossomHex: '#f0df52',
        hasBlossoms: false,
        hasStakeOrTrellis: false,
        maturePlantHeightM: 0.68,
        bedRadiusM: 0.26,
      };
    }
    return {
      kind: 'rosette_brassica',
      habitatLabel: 'Brassica Garden Bed',
      isUnderground: false,
      isFungi: false,
      daysToHarvest: subType === 'kohlrabi' ? 55 : 80,
      blossomHex: '#f2e056',
      hasBlossoms: false,
      hasStakeOrTrellis: false,
      maturePlantHeightM: 0.48,
      bedRadiusM: 0.28,
    };
  }

  if (archetype === 'leafy') {
    return {
      kind: 'leafy_bed',
      habitatLabel: subType === 'watercress' ? 'Stream-Bank Gravel Bed' : 'Tilled Greens Bed',
      isUnderground: false,
      isFungi: false,
      daysToHarvest: subType === 'spinach' || subType === 'arugula' ? 42 : 68,
      blossomHex: '#f5ee84',
      hasBlossoms: false,
      hasStakeOrTrellis: false,
      maturePlantHeightM: subType === 'kale' || subType === 'swiss_chard' ? 0.48 : 0.36,
      bedRadiusM: 0.26,
    };
  }

  if (archetype === 'pepper') {
    return {
      kind: 'staked_bush',
      habitatLabel: 'Staked Pepper Bush',
      isUnderground: false,
      isFungi: false,
      daysToHarvest: subType === 'habanero' ? 95 : 75,
      blossomHex: '#fbfbf4',
      hasBlossoms: true,
      hasStakeOrTrellis: true,
      maturePlantHeightM: 0.72,
      bedRadiusM: 0.25,
    };
  }

  if (archetype === 'nightshade') {
    if (subType === 'cucumber') {
      return {
        kind: 'trellis_vine',
        habitatLabel: 'Bamboo Vine Trellis',
        isUnderground: false,
        isFungi: false,
        daysToHarvest: 60,
        blossomHex: '#f7ca28',
        hasBlossoms: true,
        hasStakeOrTrellis: true,
        maturePlantHeightM: 0.86,
        bedRadiusM: 0.28,
      };
    }
    if (subType === 'zucchini' || subType === 'yellow_squash') {
      return {
        kind: 'bush_squash',
        habitatLabel: 'Summer Squash Mound',
        isUnderground: false,
        isFungi: false,
        daysToHarvest: 52,
        blossomHex: '#f8a822',
        hasBlossoms: true,
        hasStakeOrTrellis: false,
        maturePlantHeightM: 0.52,
        bedRadiusM: 0.32,
      };
    }
    return {
      kind: 'staked_bush',
      habitatLabel: subType === 'tomato' ? 'Staked Tomato Vine' : 'Garden Nightshade Bush',
      isUnderground: false,
      isFungi: false,
      daysToHarvest: subType === 'eggplant' ? 82 : 74,
      blossomHex: subType === 'eggplant' ? '#9e6be6' : subType === 'okra' ? '#f5ea9c' : '#fae038',
      hasBlossoms: true,
      hasStakeOrTrellis: true,
      maturePlantHeightM: subType === 'tomato' ? 0.72 : 0.66,
      bedRadiusM: 0.26,
    };
  }

  if (archetype === 'squash') {
    return {
      kind: 'sprawling_vine',
      habitatLabel: 'Sprawling Vine Hill',
      isUnderground: false,
      isFungi: false,
      daysToHarvest: 105,
      blossomHex: '#f8a620',
      hasBlossoms: true,
      hasStakeOrTrellis: false,
      maturePlantHeightM: 0.44,
      bedRadiusM: 0.38,
    };
  }

  if (archetype === 'corn') {
    return {
      kind: 'corn_stalk',
      habitatLabel: 'Field Corn Stalk',
      isUnderground: false,
      isFungi: false,
      daysToHarvest: 82,
      blossomHex: '#e2c972',
      hasBlossoms: true,
      hasStakeOrTrellis: false,
      maturePlantHeightM: 1.02,
      bedRadiusM: 0.26,
    };
  }

  if (archetype === 'stalk') {
    if (subType === 'asparagus') {
      return {
        kind: 'spear_bed',
        habitatLabel: 'Perennial Spear Crown',
        isUnderground: false,
        isFungi: false,
        daysToHarvest: 65,
        blossomHex: '#e8e8a4',
        hasBlossoms: false,
        hasStakeOrTrellis: false,
        maturePlantHeightM: 0.52,
        bedRadiusM: 0.25,
      };
    }
    return {
      kind: 'stalk_clump',
      habitatLabel: subType === 'rhubarb' ? 'Perennial Rhubarb Crown' : 'Trenched Celery Bed',
      isUnderground: false,
      isFungi: false,
      daysToHarvest: 85,
      blossomHex: '#eef2d8',
      hasBlossoms: false,
      hasStakeOrTrellis: false,
      maturePlantHeightM: 0.54,
      bedRadiusM: 0.26,
    };
  }

  if (archetype === 'pod') {
    const isBush = subType === 'edamame';
    return {
      kind: isBush ? 'legume_bush' : 'legume_trellis',
      habitatLabel: isBush ? 'Soybean Garden Bush' : 'Bamboo Pole Trellis',
      isUnderground: false,
      isFungi: false,
      daysToHarvest: subType === 'peas' ? 58 : 62,
      blossomHex: subType === 'peas' ? '#f4d6e8' : '#faf8f2',
      hasBlossoms: true,
      hasStakeOrTrellis: !isBush,
      maturePlantHeightM: isBush ? 0.58 : 0.88,
      bedRadiusM: 0.26,
    };
  }

  // bud_mushroom
  if (subType === 'artichoke') {
    return {
      kind: 'thistle_plant',
      habitatLabel: 'Mediterranean Thistle Bed',
      isUnderground: false,
      isFungi: false,
      daysToHarvest: 110,
      blossomHex: '#8842c8',
      hasBlossoms: false,
      hasStakeOrTrellis: false,
      maturePlantHeightM: 0.72,
      bedRadiusM: 0.30,
    };
  }

  const growsOnLog = subType === 'shiitake' || subType === 'oyster_mushroom';
  return {
    kind: growsOnLog ? 'woodland_log' : 'woodland_compost',
    habitatLabel: growsOnLog ? 'Mossy Hardwood Oak Log' : 'Woodland Humus Compost',
    isUnderground: false,
    isFungi: true,
    daysToHarvest: growsOnLog ? 21 : 18,
    blossomHex: '#f4f1e6',
    hasBlossoms: false,
    hasStakeOrTrellis: false,
    maturePlantHeightM: 0.28,
    bedRadiusM: 0.28,
  };
}

export const HARVEST_READY_MIN_STAGE = 0.7;

const VEG_KCAL_TABLE: Record<string, number> = {
  carrot: 25,
  potato: 110,
  sweet_potato: 115,
  beetroot: 45,
  radish: 18,
  daikon: 35,
  turnip: 34,
  parsnip: 75,
  rutabaga: 65,
  ginger: 20,
  taro: 125,
  onion: 44,
  garlic: 15,
  shallot: 32,
  leek: 54,
  scallion: 16,
  fennel: 70,
  broccoli: 55,
  cauliflower: 60,
  romanesco: 50,
  cabbage: 85,
  brussels_sprouts: 48,
  kohlrabi: 40,
  lettuce: 20,
  spinach: 24,
  kale: 36,
  bok_choy: 22,
  swiss_chard: 26,
  collard_greens: 32,
  arugula: 15,
  bell_pepper: 32,
  chili: 18,
  eggplant: 45,
  tomato: 24,
  okra: 30,
  cucumber: 28,
  zucchini: 34,
  pumpkin: 160,
  butternut_squash: 140,
  acorn_squash: 115,
  sweet_corn: 90,
  asparagus: 28,
  celery: 20,
  green_beans: 34,
  peas: 42,
  artichoke: 60,
  mushroom: 28,
};

/** Authentic culinary calories per harvested vegetable unit. */
export function getVegetableKcal(subType: string): number {
  return VEG_KCAL_TABLE[subType] ?? 35;
}

/** Deterministic harvest unit yield per plant based on habitat and cropYield slider. */
export function getHarvestUnitYield(
  habitatKind: VegHabitatKind,
  subType: string,
  cropYield = 1.0,
): number {
  const y = THREE.MathUtils.clamp(cropYield, 0.5, 1.4);
  if (habitatKind === 'staked_bush') return Math.max(2, Math.round(4 * y));
  if (habitatKind === 'trellis_vine' || habitatKind === 'legume_trellis' || habitatKind === 'legume_bush') {
    return Math.max(3, Math.round(5 * y));
  }
  if (habitatKind === 'sprawling_vine') return Math.max(1, Math.min(2, Math.round(1.4 * y)));
  if (habitatKind === 'bush_squash') return Math.max(2, Math.round(3 * y));
  if (habitatKind === 'corn_stalk') return 2;
  if (habitatKind === 'underground_tuber' || habitatKind === 'woodland_log' || habitatKind === 'woodland_compost') {
    return 3;
  }
  if (subType === 'radish' || subType === 'shallot' || subType === 'scallion' || subType === 'asparagus') {
    return 3;
  }
  if (subType === 'leek' || subType === 'brussels_sprouts') {
    return 2;
  }
  return 1;
}

export interface VegetableFoodBasketState {
  gatheredCount: number;
  eatenCount: number;
  totalKcal: number;
  hungerMeter01: number;
}

export interface VegetableHarvestSnapshot extends VegetableFoodBasketState {
  readyCount: number;
  maxReadyCount: number;
  kcalPerUnit: number;
  isHarvested: boolean;
  canHarvest: boolean;
  lastEvent: string;
}

/**
 * Pure deterministic harvest, food-bag, eating, and regrowth state machine
 * powering ALL 47 planted vegetables so every crop is gatherable as food!
 */
export class VegetableHarvestSim {
  private readonly vegName: string;
  private readonly kcalPerUnit: number;
  private readonly maxReadyCount: number;
  private readonly growthStage01: number;
  private readyCount: number;
  private gatheredCount: number;
  private eatenCount: number;
  private totalKcal: number;
  private hungerMeter01: number;
  private isHarvested: boolean;
  private lastEvent: string;

  constructor(options: {
    vegName: string;
    kcalPerUnit: number;
    maxReadyCount: number;
    growthStage01: number;
    initialBasket?: Partial<VegetableFoodBasketState>;
  }) {
    this.vegName = options.vegName;
    this.kcalPerUnit = Math.max(5, Math.round(options.kcalPerUnit));
    this.maxReadyCount = Math.max(1, Math.round(options.maxReadyCount));
    this.growthStage01 = THREE.MathUtils.clamp(options.growthStage01, 0, 1);
    this.gatheredCount = Math.max(0, Math.round(options.initialBasket?.gatheredCount ?? 0));
    this.eatenCount = Math.max(0, Math.round(options.initialBasket?.eatenCount ?? 0));
    this.totalKcal = Math.max(0, Math.round(options.initialBasket?.totalKcal ?? 0));
    this.hungerMeter01 = THREE.MathUtils.clamp(options.initialBasket?.hungerMeter01 ?? 0.25, 0, 1);
    this.isHarvested = false;
    const ripe = this.growthStage01 >= HARVEST_READY_MIN_STAGE;
    this.readyCount = ripe ? this.maxReadyCount : 0;
    this.lastEvent = ripe
      ? `${this.readyCount} fresh ${this.vegName} ready — click crop or Gather!`
      : `Growing (${Math.round(this.growthStage01 * 100)}%) — reach 70%+ to gather`;
  }

  public isRipe(): boolean {
    return this.growthStage01 >= HARVEST_READY_MIN_STAGE;
  }

  public getReadyCount(): number {
    return this.readyCount;
  }

  public getBasketState(): VegetableFoodBasketState {
    return {
      gatheredCount: this.gatheredCount,
      eatenCount: this.eatenCount,
      totalKcal: this.totalKcal,
      hungerMeter01: this.hungerMeter01,
    };
  }

  public harvestAll(): { harvested: number; message: string } {
    if (!this.isRipe()) {
      const msg = `Grow ${this.vegName} to 70%+ before harvesting!`;
      this.lastEvent = msg;
      return { harvested: 0, message: msg };
    }
    if (this.readyCount <= 0) {
      const msg = `Already harvested — click Regrow for a fresh crop!`;
      this.lastEvent = msg;
      return { harvested: 0, message: msg };
    }
    const qty = this.readyCount;
    this.gatheredCount += qty;
    this.readyCount = 0;
    this.isHarvested = true;
    const msg = `Harvested ${qty} fresh ${this.vegName} (+${qty * this.kcalPerUnit} kcal in bag)!`;
    this.lastEvent = msg;
    return { harvested: qty, message: msg };
  }

  public harvestOne(): { harvested: number; remaining: number; message: string } {
    if (!this.isRipe()) {
      const msg = `Not ripe yet — grow ${this.vegName} to 70%+ to harvest!`;
      this.lastEvent = msg;
      return { harvested: 0, remaining: 0, message: msg };
    }
    if (this.readyCount <= 0) {
      const msg = `Bed harvested — click Regrow to grow more ${this.vegName}!`;
      this.lastEvent = msg;
      return { harvested: 0, remaining: 0, message: msg };
    }
    this.readyCount -= 1;
    this.gatheredCount += 1;
    if (this.readyCount === 0) {
      this.isHarvested = true;
    }
    const msg =
      this.readyCount > 0
        ? `Gathered 1 ${this.vegName}! (${this.readyCount} left on plant)`
        : `Harvested final ${this.vegName} into Food Bag!`;
    this.lastEvent = msg;
    return { harvested: 1, remaining: this.readyCount, message: msg };
  }

  public eatOne(): { eaten: boolean; kcalGained: number; message: string } {
    if (this.gatheredCount <= 0) {
      const msg = `Harvest ${this.vegName} first to add food to your bag!`;
      this.lastEvent = msg;
      return { eaten: false, kcalGained: 0, message: msg };
    }
    this.gatheredCount -= 1;
    this.eatenCount += 1;
    this.totalKcal += this.kcalPerUnit;
    const boost = THREE.MathUtils.clamp(this.kcalPerUnit / 360, 0.08, 0.35);
    this.hungerMeter01 = THREE.MathUtils.clamp(this.hungerMeter01 + boost, 0, 1);
    const msg = `Ate fresh ${this.vegName}! +${this.kcalPerUnit} kcal`;
    this.lastEvent = msg;
    return { eaten: true, kcalGained: this.kcalPerUnit, message: msg };
  }

  public regrow(): { message: string } {
    this.isHarvested = false;
    const ripe = this.isRipe();
    this.readyCount = ripe ? this.maxReadyCount : 0;
    const msg = ripe
      ? `Fresh ${this.vegName} regrown (${this.readyCount} ready)!`
      : `Plot reset — grow ${this.vegName} to 70%+ to harvest!`;
    this.lastEvent = msg;
    return { message: msg };
  }

  public getSnapshot(): VegetableHarvestSnapshot {
    return {
      readyCount: this.readyCount,
      maxReadyCount: this.maxReadyCount,
      gatheredCount: this.gatheredCount,
      eatenCount: this.eatenCount,
      totalKcal: this.totalKcal,
      kcalPerUnit: this.kcalPerUnit,
      hungerMeter01: this.hungerMeter01,
      isHarvested: this.isHarvested,
      canHarvest: this.isRipe() && this.readyCount > 0,
      lastEvent: this.lastEvent,
    };
  }
}
