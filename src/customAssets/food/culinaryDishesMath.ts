/**
 * Pure culinary nutrition, cooking/roast caramelization, and ingredient provenance math
 * for the 5 Fruit & Vegetable dishes in Food & Bakery.
 */

export type CulinaryDishId =
  | 'food_caprese_salad'
  | 'food_garden_veggie_stirfry'
  | 'food_berry_fruit_parfait'
  | 'food_avocado_toast'
  | 'food_roasted_harvest_medley';

export interface CulinaryDishSpec {
  id: CulinaryDishId;
  shortLabel: string;
  name: string;
  ingredientsSummary: string;
  baseKcal: number;
  carbsG: number;
  proteinG: number;
  fatG: number;
  maxPortions: number;
  primaryActionLabel: string;
  secondaryActionLabel: string;
  garnishKcal: number;
  garnishName: string;
}

export const CULINARY_DISH_SPECS: Record<CulinaryDishId, CulinaryDishSpec> = {
  food_caprese_salad: {
    id: 'food_caprese_salad',
    shortLabel: 'Caprese Salad',
    name: 'Heirloom Tomato & Basil Caprese Salad',
    ingredientsSummary: 'Heirloom Tomato · Buffalo Mozzarella · Sweet Basil · Balsamic',
    baseKcal: 265,
    carbsG: 9,
    proteinG: 15,
    fatG: 19,
    maxPortions: 5,
    primaryActionLabel: 'Balsamic Glaze',
    secondaryActionLabel: 'Take Bite',
    garnishKcal: 35,
    garnishName: 'Aged Balsamic Reduction',
  },
  food_garden_veggie_stirfry: {
    id: 'food_garden_veggie_stirfry',
    shortLabel: 'Veggie Skillet',
    name: 'Sizzling Garden Veggie Skillet Stir-Fry',
    ingredientsSummary: 'Carrot · Bell Pepper · Broccoli · Mushroom · Sweet Corn · Scallion',
    baseKcal: 290,
    carbsG: 34,
    proteinG: 9,
    fatG: 13,
    maxPortions: 5,
    primaryActionLabel: 'Sear & Toss (+25%)',
    secondaryActionLabel: 'Serve Scoop',
    garnishKcal: 45,
    garnishName: 'Toasted Sesame Oil',
  },
  food_berry_fruit_parfait: {
    id: 'food_berry_fruit_parfait',
    shortLabel: 'Berry Fruit Parfait',
    name: 'Artisan Berry & Orchard Fruit Parfait Bowl',
    ingredientsSummary: 'Strawberry · Blueberry · Banana · Mango · Greek Yogurt · Granola',
    baseKcal: 340,
    carbsG: 54,
    proteinG: 16,
    fatG: 7,
    maxPortions: 5,
    primaryActionLabel: 'Honey Drizzle',
    secondaryActionLabel: 'Take Spoonful',
    garnishKcal: 60,
    garnishName: 'Wildflower Honey',
  },
  food_avocado_toast: {
    id: 'food_avocado_toast',
    shortLabel: 'Avocado Toast',
    name: 'Smashed Avocado & Heirloom Tomato Sourdough Toast',
    ingredientsSummary: 'Toasted Sourdough · Smashed Avocado · Cherry Tomato · Poached Egg',
    baseKcal: 310,
    carbsG: 30,
    proteinG: 9,
    fatG: 18,
    maxPortions: 4,
    primaryActionLabel: 'Toast +25%',
    secondaryActionLabel: 'Poached Egg',
    garnishKcal: 72,
    garnishName: 'Soft-Poached Egg',
  },
  food_roasted_harvest_medley: {
    id: 'food_roasted_harvest_medley',
    shortLabel: 'Roasted Harvest Medley',
    name: 'Autumn Roasted Root & Squash Medley',
    ingredientsSummary: 'Butternut Squash · Sweet Potato · Carrot · Red Onion · Garlic · Corn',
    baseKcal: 365,
    carbsG: 62,
    proteinG: 8,
    fatG: 11,
    maxPortions: 5,
    primaryActionLabel: 'Caramelize (+25%)',
    secondaryActionLabel: 'Serve Scoop',
    garnishKcal: 40,
    garnishName: 'Herb Olive Oil Glaze',
  },
};

export function computeDishNutrition(opts: {
  dishId: CulinaryDishId;
  garnishEnabled: boolean;
  bitesTaken: number;
}): {
  totalKcal: number;
  remainingKcal: number;
  macroLine: string;
} {
  const spec = CULINARY_DISH_SPECS[opts.dishId];
  const totalKcal = spec.baseKcal + (opts.garnishEnabled ? spec.garnishKcal : 0);
  const clampedBites = Math.max(0, Math.min(spec.maxPortions, Math.round(opts.bitesTaken)));
  const remainingFrac = Math.max(0, 1 - clampedBites / spec.maxPortions);
  const remainingKcal = Math.round(totalKcal * remainingFrac);
  const extraProtein = opts.dishId === 'food_avocado_toast' && opts.garnishEnabled ? 6 : 0;
  return {
    totalKcal,
    remainingKcal,
    macroLine: `${spec.carbsG}g Carbs · ${spec.proteinG + extraProtein}g Protein · ${spec.fatG}g Fat`,
  };
}

export function computeRoastStageLabel(cook01: number): string {
  const c = Math.max(0, Math.min(1, cook01));
  if (c < 0.15) return 'Fresh Crisp';
  if (c < 0.42) return 'Lightly Warmed';
  if (c < 0.72) return 'Golden Caramelized';
  return 'Deep Charred Sear';
}
