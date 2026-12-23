import { ProceduralRecipe } from '../types/recipe';

export type PlantClimateGroup = 'cool_season' | 'warm_season' | 'tropical' | 'orchard_perennial' | 'indoor_foliage';

export interface PlantHorticultureProfile {
  commonName: string;
  climateGroup: PlantClimateGroup;
  daysToMaturity: number;
  idealMoisturePct: [number, number];
  idealTempC: [number, number];
  frostHardy: boolean;
  idealSunHrs: [number, number];
  idealSoilPh: [number, number];
  npkRatio: string;
  dailyWaterLossBasePct: number;
  dailyNutrientUseBasePct: number;
  growerTip: string;
}

export interface LivingPlantState {
  dayCount: number;
  growthStage01: number;
  soilMoisturePct: number;
  soilNutrientsPct: number;
  soilPh: number;
  ambientTempC: number;
  sunlightHrs: number;
  healthPct: number;
  stageLabel: string;
  statusLabel: string;
  statusTone: 'thriving' | 'warn' | 'critical' | 'harvest';
  lastAdvice: string;
  wateringsCount: number;
  feedingsCount: number;
}

const COOL_SEASON_VEGS = new Set([
  'veg_lettuce', 'veg_spinach', 'veg_kale', 'veg_cabbage', 'veg_broccoli', 'veg_cauliflower',
  'veg_romanesco', 'veg_brussels_sprouts', 'veg_radish', 'veg_carrot', 'veg_beetroot', 'veg_turnip',
  'veg_parsnip', 'veg_pea', 'veg_snow_pea', 'veg_onion', 'veg_garlic', 'veg_leek', 'veg_scallion',
  'veg_celery', 'veg_fennel', 'veg_asparagus', 'veg_artichoke', 'veg_bok_choy', 'veg_swiss_chard',
  'veg_arugula', 'veg_kohlrabi', 'veg_rutabaga',
]);

const FAST_VEGS = new Set(['veg_radish', 'veg_arugula', 'veg_spinach', 'veg_lettuce', 'veg_bok_choy', 'veg_scallion']);
const LONG_VEGS = new Set(['veg_pumpkin', 'veg_butternut_squash', 'veg_sweet_potato', 'veg_garlic', 'veg_artichoke', 'veg_asparagus', 'veg_parsnip']);

const TROPICAL_FRUITS = new Set([
  'fruit_mango', 'fruit_pineapple', 'fruit_banana', 'fruit_papaya', 'fruit_coconut',
  'fruit_dragonfruit', 'fruit_passionfruit', 'fruit_guava', 'fruit_lychee', 'fruit_starfruit',
  'fruit_durian', 'fruit_jackfruit', 'fruit_avocado', 'fruit_kiwi',
]);

const BERRY_FRUITS = new Set([
  'fruit_strawberry', 'fruit_blueberry', 'fruit_raspberry', 'fruit_blackberry',
  'fruit_cranberry', 'fruit_gooseberry', 'fruit_mulberry', 'fruit_grape',
]);

const ACID_LOVING = new Set(['fruit_blueberry', 'fruit_cranberry', 'veg_potato', 'veg_sweet_potato', 'fruit_strawberry']);

/**
 * Returns true if the given recipe represents a living botanical asset that supports
 * virtual soil/water/sun/nutrient growing simulation.
 */
export function isLivingPlantRecipe(recipe: ProceduralRecipe, categoryHint?: string): boolean {
  const id = (recipe.customAssetId ?? '').toLowerCase();
  const cat = (categoryHint ?? '').toLowerCase();
  return (
    id.startsWith('veg_') ||
    id.startsWith('fruit_') ||
    id === 'apple_tree_v2' ||
    id.includes('planter') ||
    cat.includes('vegetable') ||
    cat.includes('fruit') ||
    cat.includes('botanical')
  );
}

/**
 * Resolves real-world horticulture parameters (maturity days, moisture/temp/sun/pH targets, NPK,
 * frost tolerance, and practical grower guidance) for any living botanical procedural.
 */
export function getPlantHorticultureProfile(
  recipe: ProceduralRecipe,
  categoryHint?: string,
): PlantHorticultureProfile | null {
  if (!isLivingPlantRecipe(recipe, categoryHint)) return null;
  const id = (recipe.customAssetId ?? '').toLowerCase();
  const commonName = recipe.name.replace(/\s*\(.*?\)\s*/g, '').trim() || 'Living Plant';

  if (id === 'apple_tree_v2') {
    return {
      commonName,
      climateGroup: 'orchard_perennial',
      daysToMaturity: 165,
      idealMoisturePct: [45, 70],
      idealTempC: [12, 27],
      frostHardy: true,
      idealSunHrs: [6, 10],
      idealSoilPh: [6.0, 6.8],
      npkRatio: '10-10-10 Balanced Orchard',
      dailyWaterLossBasePct: 5.0,
      dailyNutrientUseBasePct: 1.4,
      growerTip: 'Deep weekly watering builds strong anchor roots; full sun boosts fruit sugar (Brix).',
    };
  }

  if (id.includes('planter')) {
    return {
      commonName,
      climateGroup: 'indoor_foliage',
      daysToMaturity: 90,
      idealMoisturePct: [40, 65],
      idealTempC: [18, 26],
      frostHardy: false,
      idealSunHrs: [4, 7],
      idealSoilPh: [6.0, 7.0],
      npkRatio: '3-1-2 Foliage Formula',
      dailyWaterLossBasePct: 6.2,
      dailyNutrientUseBasePct: 1.6,
      growerTip: 'Let the top 2 cm of potting mix dry between waterings so roots stay oxygenated.',
    };
  }

  if (id.startsWith('fruit_')) {
    if (TROPICAL_FRUITS.has(id)) {
      return {
        commonName,
        climateGroup: 'tropical',
        daysToMaturity: 140,
        idealMoisturePct: [55, 78],
        idealTempC: [22, 33],
        frostHardy: false,
        idealSunHrs: [7, 11],
        idealSoilPh: [5.5, 6.8],
        npkRatio: '6-6-12 Potassium Fruiting',
        dailyWaterLossBasePct: 7.0,
        dailyNutrientUseBasePct: 2.0,
        growerTip: 'Keep warm above 18°C with steady moisture and high potassium during fruit swell.',
      };
    }
    if (BERRY_FRUITS.has(id)) {
      const acidic = ACID_LOVING.has(id);
      return {
        commonName,
        climateGroup: 'cool_season',
        daysToMaturity: 65,
        idealMoisturePct: [58, 78],
        idealTempC: [14, 25],
        frostHardy: true,
        idealSunHrs: [6, 9],
        idealSoilPh: acidic ? [4.8, 5.8] : [5.8, 6.6],
        npkRatio: '5-10-10 Berry Bloom',
        dailyWaterLossBasePct: 6.8,
        dailyNutrientUseBasePct: 2.0,
        growerTip: acidic
          ? 'Mulch with pine bark to hold acidic soil pH (5.0–5.5) and keep shallow roots cool.'
          : 'Water at the soil crown in the morning so berries stay dry and mold-free.',
      };
    }
    return {
      commonName,
      climateGroup: 'orchard_perennial',
      daysToMaturity: 120,
      idealMoisturePct: [48, 72],
      idealTempC: [15, 29],
      frostHardy: true,
      idealSunHrs: [6, 10],
      idealSoilPh: [6.0, 7.0],
      npkRatio: '8-8-12 Fruiting Tree',
      dailyWaterLossBasePct: 5.8,
      dailyNutrientUseBasePct: 1.7,
      growerTip: 'Steady moisture during flowering prevents blossom drop and fruit cracking.',
    };
  }

  // Vegetables (47 species)
  if (COOL_SEASON_VEGS.has(id)) {
    const isFast = FAST_VEGS.has(id);
    const isLong = LONG_VEGS.has(id);
    const isRoot = id.includes('carrot') || id.includes('radish') || id.includes('beet') || id.includes('turnip') || id.includes('parsnip');
    return {
      commonName,
      climateGroup: 'cool_season',
      daysToMaturity: isFast ? 35 : isLong ? 105 : 65,
      idealMoisturePct: isRoot ? [48, 68] : [58, 78],
      idealTempC: [10, 22],
      frostHardy: true,
      idealSunHrs: isFast ? [4, 7] : [6, 8],
      idealSoilPh: [6.0, 7.0],
      npkRatio: isRoot ? '5-10-10 Root Builder' : '10-5-5 Leafy Nitrogen',
      dailyWaterLossBasePct: isFast ? 7.2 : 6.0,
      dailyNutrientUseBasePct: isFast ? 2.6 : 1.9,
      growerTip: isRoot
        ? 'Keep soil evenly damp and loose—excess nitrogen grows giant tops but forked roots.'
        : 'Thrives in crisp spring/fall weather; temps above 28°C can cause bitter bolting.',
    };
  }

  // Warm-season fruiting vegetables (tomato, pepper, corn, cucumber, squash, eggplant, melon, potato, beans)
  const isLong = LONG_VEGS.has(id);
  const acidic = ACID_LOVING.has(id);
  return {
    commonName,
    climateGroup: 'warm_season',
    daysToMaturity: isLong ? 100 : 75,
    idealMoisturePct: [55, 76],
    idealTempC: [18, 30],
    frostHardy: false,
    idealSunHrs: [7, 10],
    idealSoilPh: acidic ? [5.2, 6.2] : [6.0, 6.8],
    npkRatio: '5-10-10 Blossom & Fruit',
    dailyWaterLossBasePct: 6.8,
    dailyNutrientUseBasePct: 2.0,
    growerTip: 'Needs warm soil (>16°C), 7+ hrs sun, and consistent watering to prevent blossom-end rot.',
  };
}

export function getBotanicalStageLabel(growthStage01: number): string {
  if (growthStage01 < 0.22) return 'Seedling Sprout';
  if (growthStage01 < 0.52) return 'Vegetative Foliage';
  if (growthStage01 < 0.82) return 'Flowering & Fruit Set';
  return 'Harvest Ready';
}

export function createInitialLivingPlantState(
  profile: PlantHorticultureProfile,
  initialGrowthStage01 = 0.14,
): LivingPlantState {
  const stage = Math.max(0.05, Math.min(1, initialGrowthStage01));
  const midTemp = Math.round((profile.idealTempC[0] + profile.idealTempC[1]) * 0.5);
  const midSun = Number(((profile.idealSunHrs[0] + profile.idealSunHrs[1]) * 0.5).toFixed(1));
  const midMoist = Math.round((profile.idealMoisturePct[0] + profile.idealMoisturePct[1]) * 0.5);
  const midPh = Number(((profile.idealSoilPh[0] + profile.idealSoilPh[1]) * 0.5).toFixed(1));
  const startDay = Math.max(1, Math.round(stage * profile.daysToMaturity));

  return {
    dayCount: startDay,
    growthStage01: stage,
    soilMoisturePct: midMoist,
    soilNutrientsPct: 78,
    soilPh: midPh,
    ambientTempC: midTemp,
    sunlightHrs: midSun,
    healthPct: 96,
    stageLabel: getBotanicalStageLabel(stage),
    statusLabel: stage >= 0.85 ? 'Harvest Ready!' : 'Thriving',
    statusTone: stage >= 0.85 ? 'harvest' : 'thriving',
    lastAdvice: profile.growerTip,
    wateringsCount: 0,
    feedingsCount: 0,
  };
}

/**
 * Pure deterministic horticulture step: advances the virtual plant by `days` (e.g. 1 or 7),
 * computing evapotranspiration, nutrient uptake, temperature/sun photosynthesis efficiency,
 * stress penalties (drought, overwatering, frost, heat bolt), and real 3D `growthStage01` gain!
 */
export function stepLivingPlantDays(
  state: LivingPlantState,
  profile: PlantHorticultureProfile,
  days: number,
): LivingPlantState {
  const stepCount = Math.max(1, Math.min(30, Math.round(days)));
  let next = { ...state };

  for (let d = 0; d < stepCount; d++) {
    next.dayCount += 1;

    // 1. Evapotranspiration: warmer & sunnier days dry soil faster
    const heatFactor = Math.max(0.4, 1 + (next.ambientTempC - 20) * 0.045);
    const sunFactor = Math.max(0.55, 0.65 + (next.sunlightHrs / 10) * 0.6);
    const dailyEvap = profile.dailyWaterLossBasePct * heatFactor * sunFactor;
    next.soilMoisturePct = Number(Math.max(0, next.soilMoisturePct - dailyEvap).toFixed(1));

    // 2. Evaluate real horticultural growth factors (each 0.0..1.0)
    const [minM, maxM] = profile.idealMoisturePct;
    const [minT, maxT] = profile.idealTempC;
    const [minS, maxS] = profile.idealSunHrs;

    let moistureScore = 1.0;
    let overwatered = false;
    let thirsty = false;
    if (next.soilMoisturePct < minM) {
      thirsty = true;
      moistureScore = Math.max(0.08, next.soilMoisturePct / Math.max(1, minM));
    } else if (next.soilMoisturePct > maxM + 12) {
      overwatered = true;
      moistureScore = Math.max(0.25, 1 - (next.soilMoisturePct - (maxM + 12)) / 32);
    }

    let tempScore = 1.0;
    let frostStress = false;
    let heatStress = false;
    if (next.ambientTempC < minT) {
      frostStress = !profile.frostHardy && next.ambientTempC <= 4;
      tempScore = frostStress ? 0.05 : Math.max(0.2, 1 - (minT - next.ambientTempC) * 0.07);
    } else if (next.ambientTempC > maxT) {
      heatStress = next.ambientTempC > maxT + 5;
      tempScore = Math.max(0.18, 1 - (next.ambientTempC - maxT) * 0.065);
    }

    let sunScore = 1.0;
    let lowLight = false;
    if (next.sunlightHrs < minS) {
      lowLight = true;
      sunScore = Math.max(0.25, next.sunlightHrs / Math.max(1, minS));
    } else if (next.sunlightHrs > maxS + 2) {
      sunScore = Math.max(0.75, 1 - (next.sunlightHrs - (maxS + 2)) * 0.05);
    }

    const nutrientScore = next.soilNutrientsPct >= 35 ? 1.0 : Math.max(0.3, next.soilNutrientsPct / 35);

    // 3. Combined growth efficiency & daily progress toward Days to Maturity
    const efficiency = moistureScore * tempScore * sunScore * nutrientScore;
    const baseDailyGrowth = 1 / Math.max(15, profile.daysToMaturity);
    // Noticeable responsive growth gain while preserving real crop speed ratios
    const growthDelta = baseDailyGrowth * efficiency * 1.15;
    next.growthStage01 = Number(Math.min(1, next.growthStage01 + growthDelta).toFixed(4));

    // 4. Nutrient consumption scales with active growth
    const nutrientDraw = profile.dailyNutrientUseBasePct * (0.45 + 0.75 * efficiency);
    next.soilNutrientsPct = Number(Math.max(0, next.soilNutrientsPct - nutrientDraw).toFixed(1));

    // 5. Health & grower advice diagnostics
    let healthDelta = efficiency >= 0.72 ? 2.5 : -((0.72 - efficiency) * 14);
    if (frostStress) healthDelta -= 10;
    if (next.soilMoisturePct < 15) healthDelta -= 6;
    if (overwatered) healthDelta -= 4.5;
    next.healthPct = Math.round(Math.max(5, Math.min(100, next.healthPct + healthDelta)));

    next.stageLabel = getBotanicalStageLabel(next.growthStage01);

    if (frostStress) {
      next.statusLabel = 'Frost Damage Risk';
      next.statusTone = 'critical';
      next.lastAdvice = `Too cold (${next.ambientTempC}°C)! Raise temperature above ${minT}°C to protect tender tissue.`;
    } else if (next.soilMoisturePct < 22) {
      next.statusLabel = 'Wilting — Water Now';
      next.statusTone = 'critical';
      next.lastAdvice = `Soil is dry (${Math.round(next.soilMoisturePct)}%). Click Water to restore ${minM}–${maxM}% root moisture.`;
    } else if (overwatered) {
      next.statusLabel = 'Overwatered — Root Rot Risk';
      next.statusTone = 'warn';
      next.lastAdvice = `Soil is waterlogged (${Math.round(next.soilMoisturePct)}%). Skip watering for a few days so roots can breathe.`;
    } else if (heatStress) {
      next.statusLabel = 'Heat Stress';
      next.statusTone = 'warn';
      next.lastAdvice = `Hotter than ideal (${minT}–${maxT}°C). Lower temperature or keep soil consistently hydrated.`;
    } else if (thirsty) {
      next.statusLabel = 'Soil Getting Dry';
      next.statusTone = 'warn';
      next.lastAdvice = `Moisture dipped below ${minM}%. A light watering keeps growth at peak speed.`;
    } else if (next.soilNutrientsPct < 28) {
      next.statusLabel = 'Low Soil Nutrients';
      next.statusTone = 'warn';
      next.lastAdvice = `Nutrients depleted (${Math.round(next.soilNutrientsPct)}%). Click Feed (${profile.npkRatio}) to boost yield.`;
    } else if (lowLight) {
      next.statusLabel = 'Needs More Sunlight';
      next.statusTone = 'warn';
      next.lastAdvice = `Only ${next.sunlightHrs} hrs sun—increase toward ${minS}–${maxS} hrs/day to prevent leggy stems.`;
    } else if (next.growthStage01 >= 0.85) {
      next.statusLabel = 'Harvest Ready!';
      next.statusTone = 'harvest';
      next.lastAdvice = `Peak ripeness reached on Day ${next.dayCount}! Ready to harvest or use the 3D Harvest button.`;
    } else {
      next.statusLabel = 'Thriving';
      next.statusTone = 'thriving';
      next.lastAdvice = `Growing at ${Math.round(efficiency * 100)}% vigor (${next.stageLabel}). ${profile.growerTip}`;
    }
  }

  return next;
}

export function applyPlantWatering(
  state: LivingPlantState,
  profile: PlantHorticultureProfile,
  amountPct = 42,
): LivingPlantState {
  const nextMoisture = Number(Math.min(100, state.soilMoisturePct + amountPct).toFixed(1));
  const over = nextMoisture > profile.idealMoisturePct[1] + 12;
  return {
    ...state,
    soilMoisturePct: nextMoisture,
    wateringsCount: state.wateringsCount + 1,
    healthPct: over ? Math.max(10, state.healthPct - 3) : Math.min(100, state.healthPct + 5),
    statusLabel: over ? 'Overwatered — Let Soil Drain' : state.growthStage01 >= 0.85 ? 'Harvest Ready!' : 'Freshly Watered',
    statusTone: over ? 'warn' : state.growthStage01 >= 0.85 ? 'harvest' : 'thriving',
    lastAdvice: over
      ? `Soil reached ${Math.round(nextMoisture)}% (ideal ${profile.idealMoisturePct[0]}–${profile.idealMoisturePct[1]}%). Wait before watering again.`
      : `Watered to ${Math.round(nextMoisture)}% soil moisture—right in the healthy root zone.`,
  };
}

export function applyPlantFeeding(
  state: LivingPlantState,
  profile: PlantHorticultureProfile,
  amountPct = 32,
): LivingPlantState {
  const nextNutrients = Number(Math.min(100, state.soilNutrientsPct + amountPct).toFixed(1));
  return {
    ...state,
    soilNutrientsPct: nextNutrients,
    feedingsCount: state.feedingsCount + 1,
    healthPct: Math.min(100, state.healthPct + 4),
    statusLabel: state.growthStage01 >= 0.85 ? 'Harvest Ready!' : 'Nutrients Replenished',
    statusTone: state.growthStage01 >= 0.85 ? 'harvest' : 'thriving',
    lastAdvice: `Added ${profile.npkRatio} compost feed (${Math.round(nextNutrients)}% fertility).`,
  };
}
