import { COW_BREEDS, CowBreedId, CowBreedSpec } from '../livestock/cowMath';

/**
 * Pure deterministic culinary food-science, farm-to-cheese dairy yield,
 * single-tomato-to-sauce conversion, dough fermentation, and 450°C bake/slice state machine
 * for `food_artisan_pizza_v1`, `pizza_cow_cheese_vat`, and `pizza_tomato_sauce_mill`.
 */

export type PizzaProcessStageId =
  | 'cow_to_cheese'
  | 'tomato_to_sauce'
  | 'dough_stretch'
  | 'sauce_and_cheese'
  | 'baked_zaa'
  | 'full_farm_to_zaa';

export type TomatoSauceCultivarId =
  | 'san_marzano'
  | 'roma_paste'
  | 'heirloom_beefsteak'
  | 'sweet_cherry';

export type SaucePreparationId =
  | 'raw_neapolitan'
  | 'simmered_marinara'
  | 'thick_ny_reduction';

export type PizzaToppingStyleId =
  | 'margherita_dop'
  | 'cup_char_pepperoni'
  | 'garden_harvest'
  | 'quattro_formaggi';

export type MozzarellaStyleId = 'fior_di_latte' | 'low_moisture_aged';

export type PizzaSizeInches = 10 | 12 | 16;

export interface PizzaStageSpec {
  id: PizzaProcessStageId;
  stepNumber: number;
  shortLabel: string;
  title: string;
  tempLabel: string;
  summary: string;
}

export const PIZZA_PROCESS_STAGES: readonly PizzaStageSpec[] = [
  {
    id: 'cow_to_cheese',
    stepNumber: 1,
    shortLabel: '1. Cow → Cheese',
    title: 'Dairy Cow Milk → Rennet Curd → Stretched Mozzarella',
    tempLabel: '36°C Coagulate · 82°C Stretch',
    summary:
      'Raw pasture cow milk is acidified to pH 5.2, coagulated with chymosin rennet into casein curd + sweet whey, and stretched in 82°C water (pasta filata).',
  },
  {
    id: 'tomato_to_sauce',
    stepNumber: 2,
    shortLabel: '2. Tomato → Sauce',
    title: 'Vine Tomato → Passaverdure Mill → Pizza Sauce',
    tempLabel: 'Raw Crush or 94°C Simmer',
    summary:
      'Whole ripe tomatoes are milled to remove tough skins and bitter seeds, leaving pectin-rich pericarp passata seasoned with sea salt, basil, and EVOO.',
  },
  {
    id: 'dough_stretch',
    stepNumber: 3,
    shortLabel: '3. Dough Stretch',
    title: 'Tipo 00 Wheat Flour → 72h Cold Ferment → Hand-Stretched Skin',
    tempLabel: '4°C Bulk · 65% Hydration',
    summary:
      'Finely milled Tipo 00 wheat flour, water, sea salt, and yeast cold-ferment 48–72 hours before pressing CO₂ micro-bubbles outward into the cornicione rim.',
  },
  {
    id: 'sauce_and_cheese',
    stepNumber: 4,
    shortLabel: '4. Sauce & Top',
    title: 'Ladled Tomato Spiral + Torn Mozzarella & Toppings on Peel',
    tempLabel: '22°C Pizzaiolo Bench',
    summary:
      'A centered ladle spiral spreads sauce to within 18 mm of the rim, crowned with drained mozzarella, sweet basil, EVOO, and cured or garden toppings.',
  },
  {
    id: 'baked_zaa',
    stepNumber: 5,
    shortLabel: '5. Baked Zaa',
    title: '450°C Wood-Fired / Stone-Deck Leopard-Spotted Zaa',
    tempLabel: '450°C (842°F) · 90 Sec Bake',
    summary:
      'Intense conductive stone heat + radiant dome heat puff the cornicione with Maillard leopard spots, blister the mozzarella, and slice cleanly into 8 hot wedges.',
  },
  {
    id: 'full_farm_to_zaa',
    stepNumber: 6,
    shortLabel: '6. Full Pipeline',
    title: 'Complete Farm-to-Zaa Workbench (Cow Curd + 1-Tomato Mill + Dough + Hot Zaa)',
    tempLabel: 'End-to-End Supply Chain',
    summary:
      'Side-by-side 3D culinary pipeline displaying the cow-milk mozzarella kettle, single-tomato sauce mill & yield beaker, fermented dough ball, and hot sliced zaa.',
  },
] as const;

export interface TomatoCultivarSpec {
  id: TomatoSauceCultivarId;
  label: string;
  shortLabel: string;
  singleTomatoMassG: number;
  /** Fraction of raw tomato mass remaining as pure passata after skins, stem core & bitter seeds are milled out. */
  millPulpYield01: number;
  /** Natural water-heavy cultivars require slightly extra simmer reduction to avoid watery center gum-line. */
  naturalSolidsFactor: number;
  brixDeg: number;
  pectinRating: 'High' | 'Medium-High' | 'Low-Juicy' | 'Sweet-Medium';
  skinColorHex: string;
  sauceColorHex: string;
  shapeAspectY: number;
  ribbedCount: number;
  culinaryNote: string;
}

export const TOMATO_SAUCE_CULTIVARS: Record<TomatoSauceCultivarId, TomatoCultivarSpec> = {
  san_marzano: {
    id: 'san_marzano',
    label: 'San Marzano DOP Plum',
    shortLabel: 'San Marzano',
    singleTomatoMassG: 95,
    millPulpYield01: 0.80,
    naturalSolidsFactor: 1.0,
    brixDeg: 5.4,
    pectinRating: 'High',
    skinColorHex: '#c9231d',
    sauceColorHex: '#b91e18',
    shapeAspectY: 1.48,
    ribbedCount: 2,
    culinaryNote:
      'Elongated volcanic-soil plum tomato with thick meaty walls, tiny seed cavities, low acidity, and naturally high pectin that clings to dough without simmering.',
  },
  roma_paste: {
    id: 'roma_paste',
    label: 'Roma Paste Plum',
    shortLabel: 'Roma Paste',
    singleTomatoMassG: 112,
    millPulpYield01: 0.77,
    naturalSolidsFactor: 0.98,
    brixDeg: 5.0,
    pectinRating: 'Medium-High',
    skinColorHex: '#d42c22',
    sauceColorHex: '#c1251c',
    shapeAspectY: 1.32,
    ribbedCount: 2,
    culinaryNote:
      'Workhorse pizzeria plum tomato—slightly heavier than San Marzano with dense flesh and low free water for bright everyday marinara.',
  },
  heirloom_beefsteak: {
    id: 'heirloom_beefsteak',
    label: 'Heirloom Ribbed Beefsteak',
    shortLabel: 'Beefsteak',
    singleTomatoMassG: 245,
    millPulpYield01: 0.68,
    naturalSolidsFactor: 0.88,
    brixDeg: 4.8,
    pectinRating: 'Low-Juicy',
    skinColorHex: '#d93824',
    sauceColorHex: '#c8331e',
    shapeAspectY: 0.74,
    ribbedCount: 8,
    culinaryNote:
      'Massive 245 g multi-chambered garden slicer; 1 single Beefsteak yields enough reduced sauce for more than an entire 12" pizza after simmering off locular juice.',
  },
  sweet_cherry: {
    id: 'sweet_cherry',
    label: 'Sungold / Sweet Cherry',
    shortLabel: 'Cherry',
    singleTomatoMassG: 18,
    millPulpYield01: 0.74,
    naturalSolidsFactor: 0.96,
    brixDeg: 7.8,
    pectinRating: 'Sweet-Medium',
    skinColorHex: '#e44d1c',
    sauceColorHex: '#cf3c18',
    shapeAspectY: 0.96,
    ribbedCount: 0,
    culinaryNote:
      'Candy-sweet 18 g bite-sized berry; 1 single cherry tomato sauces ~1 slice of a 12" pie, taking ~7–8 tomatoes for a vibrant Pugliese sweet-crust zaa.',
  },
};

export interface SaucePrepSpec {
  id: SaucePreparationId;
  label: string;
  shortLabel: string;
  /** Mass retention after evaporation during cooking (1.0 = raw hand-crushed). */
  reductionRetention01: number;
  simmerMinutes: number;
  densityGPerMl: number;
}

export const SAUCE_PREPARATIONS: Record<SaucePreparationId, SaucePrepSpec> = {
  raw_neapolitan: {
    id: 'raw_neapolitan',
    label: 'Raw Hand-Crushed Neapolitan (AVPN)',
    shortLabel: 'Raw Crush',
    reductionRetention01: 1.0,
    simmerMinutes: 0,
    densityGPerMl: 1.03,
  },
  simmered_marinara: {
    id: 'simmered_marinara',
    label: 'Slow-Simmered Garlic & Basil Marinara',
    shortLabel: 'Simmered',
    reductionRetention01: 0.82,
    simmerMinutes: 25,
    densityGPerMl: 1.05,
  },
  thick_ny_reduction: {
    id: 'thick_ny_reduction',
    label: 'Thick NY Oregano & EVOO Reduction',
    shortLabel: 'NY Thick',
    reductionRetention01: 0.68,
    simmerMinutes: 45,
    densityGPerMl: 1.08,
  },
};

export interface PizzaSizeSpec {
  inches: PizzaSizeInches;
  label: string;
  diameterM: number;
  crustRimWidthM: number;
  doughBallG: number;
  sauceTargetG: number;
  mozzarellaTargetG: number;
  sliceCount: number;
}

export const PIZZA_SIZE_SPECS: Record<PizzaSizeInches, PizzaSizeSpec> = {
  10: {
    inches: 10,
    label: '10" Personal Bistro',
    diameterM: 0.254,
    crustRimWidthM: 0.02,
    doughBallG: 200,
    sauceTargetG: 65,
    mozzarellaTargetG: 90,
    sliceCount: 6,
  },
  12: {
    inches: 12,
    label: '12" Artisan Neapolitan',
    diameterM: 0.305,
    crustRimWidthM: 0.023,
    doughBallG: 265,
    sauceTargetG: 90,
    mozzarellaTargetG: 125,
    sliceCount: 8,
  },
  16: {
    inches: 16,
    label: '16" Classic NY Pie',
    diameterM: 0.406,
    crustRimWidthM: 0.025,
    doughBallG: 460,
    sauceTargetG: 155,
    mozzarellaTargetG: 220,
    sliceCount: 8,
  },
};

export interface TomatoSauceYieldReport {
  cultivar: TomatoCultivarSpec;
  prep: SaucePrepSpec;
  pizzaSize: PizzaSizeSpec;
  /** Exact finished sauce produced by 1 single tomato (grams). */
  saucePerSingleTomatoG: number;
  /** Exact finished sauce produced by 1 single tomato (milliliters). */
  saucePerSingleTomatoMl: number;
  /** Tablespoons (15 mL) of finished sauce from 1 single tomato. */
  saucePerSingleTomatoTbsp: number;
  /** Skins, stem core & seed waste milled out of 1 tomato (grams). */
  skinSeedPomacePerTomatoG: number;
  /** Water evaporated during simmering per 1 tomato (grams). */
  waterEvaporatedPerTomatoG: number;
  /** Fraction (0..2+) of the current pizza's sauce target covered by 1 single tomato. */
  pizzaFractionFromOneTomato: number;
  /** Clamped angular arc on the 3D pizza (0..2π radians) covered by 1 single tomato. */
  oneTomatoCoverageArcRad: number;
  /** Exact number of slices on the current pizza sauced by 1 single tomato. */
  slicesCoveredByOneTomato: number;
  /** Total whole/fractional tomatoes needed to sauce 1 full pizza of this size. */
  tomatoesNeededForOnePizza: number;
  /** Concise human headline answering "How much sauce does 1 tomato make?". */
  oneTomatoHeadline: string;
}

/**
 * Computes exact deterministic per-tomato sauce yield and 1-tomato pizza coverage.
 */
export function computeTomatoSauceYield(
  cultivarId: TomatoSauceCultivarId,
  prepId: SaucePreparationId = 'simmered_marinara',
  sizeInches: PizzaSizeInches = 12,
): TomatoSauceYieldReport {
  const cultivar = TOMATO_SAUCE_CULTIVARS[cultivarId] ?? TOMATO_SAUCE_CULTIVARS.san_marzano;
  const prep = SAUCE_PREPARATIONS[prepId] ?? SAUCE_PREPARATIONS.simmered_marinara;
  const pizzaSize = PIZZA_SIZE_SPECS[sizeInches] ?? PIZZA_SIZE_SPECS[12];

  const milledPassataG = cultivar.singleTomatoMassG * cultivar.millPulpYield01;
  const skinSeedPomacePerTomatoG = Number((cultivar.singleTomatoMassG - milledPassataG).toFixed(1));

  // Raw crush preserves milled weight; simmered modes factor in cultivar free-water solids
  const effectiveRetention =
    prep.id === 'raw_neapolitan'
      ? 1.0
      : prep.reductionRetention01 * cultivar.naturalSolidsFactor;

  const saucePerSingleTomatoG = Number((milledPassataG * effectiveRetention).toFixed(1));
  const waterEvaporatedPerTomatoG = Number(Math.max(0, milledPassataG - saucePerSingleTomatoG).toFixed(1));
  const saucePerSingleTomatoMl = Number((saucePerSingleTomatoG / prep.densityGPerMl).toFixed(1));
  const saucePerSingleTomatoTbsp = Number((saucePerSingleTomatoMl / 15).toFixed(1));

  const targetG = Math.max(1, pizzaSize.sauceTargetG);
  const pizzaFractionFromOneTomato = Number((saucePerSingleTomatoG / targetG).toFixed(3));
  const oneTomatoCoverageArcRad = Number(
    (Math.min(1, Math.max(0.04, pizzaFractionFromOneTomato)) * Math.PI * 2).toFixed(4),
  );
  const slicesCoveredByOneTomato = Number(
    (pizzaFractionFromOneTomato * pizzaSize.sliceCount).toFixed(1),
  );
  const tomatoesNeededForOnePizza = Number((targetG / Math.max(0.5, saucePerSingleTomatoG)).toFixed(2));

  const pct = Math.round(pizzaFractionFromOneTomato * 100);
  const oneTomatoHeadline =
    pizzaFractionFromOneTomato >= 1
      ? `1 ${cultivar.shortLabel} (${cultivar.singleTomatoMassG}g) makes ${saucePerSingleTomatoG}g (${saucePerSingleTomatoMl} mL) sauce — covers ${pct}% (${slicesCoveredByOneTomato}/${pizzaSize.sliceCount} slices, >1 full ${pizzaSize.inches}" zaa!)`
      : `1 ${cultivar.shortLabel} (${cultivar.singleTomatoMassG}g) makes ${saucePerSingleTomatoG}g (${saucePerSingleTomatoMl} mL / ${saucePerSingleTomatoTbsp} tbsp) sauce — covers ${pct}% (${slicesCoveredByOneTomato} of ${pizzaSize.sliceCount} slices)`;

  return {
    cultivar,
    prep,
    pizzaSize,
    saucePerSingleTomatoG,
    saucePerSingleTomatoMl,
    saucePerSingleTomatoTbsp,
    skinSeedPomacePerTomatoG,
    waterEvaporatedPerTomatoG,
    pizzaFractionFromOneTomato,
    oneTomatoCoverageArcRad,
    slicesCoveredByOneTomato,
    tomatoesNeededForOnePizza,
    oneTomatoHeadline,
  };
}

export interface CowToCheeseYieldReport {
  breed: CowBreedSpec;
  mozzarellaStyle: MozzarellaStyleId;
  mozzarellaStyleLabel: string;
  pizzaSize: PizzaSizeSpec;
  /** Grams of finished stretched mozzarella obtained per 1.0 L of this cow breed's raw milk. */
  cheeseGramsPerLiterMilk: number;
  /** Liters of raw milk required to produce 1.0 kg (1,000 g) of mozzarella. */
  litersMilkPerKgCheese: number;
  /** Exact liters of raw cow milk required for 1 single pizza's mozzarella crown. */
  milkLitersForOnePizza: number;
  /** Liquid sweet whey drained off while making 1 pizza's mozzarella (liters). */
  wheyByproductLitersPerPizza: number;
  /** Chymosin rennet required for 1 pizza's milk batch (mL). */
  rennetMlForOnePizza: number;
  /** Total mozzarella produced from 1 cow's full daily milk yield (grams). */
  dailyMozzarellaPerCowG: number;
  /** Total whole pizzas cheesy-topped every day by 1 single cow of this breed! */
  pizzasPerCowPerDay: number;
  /** Fraction of 1 cow's daily milking used by 1 single pizza. */
  shareOfDailyMilkingPct: number;
  cowToCheeseHeadline: string;
}

/**
 * Computes exact deterministic dairy cow -> raw milk -> rennet curd -> stretched mozzarella yield
 * tied directly to `COW_BREEDS` from `livestock_cow_v1`.
 */
export function computeCowToCheeseYield(
  breedId: CowBreedId = 'holstein',
  mozzarellaStyle: MozzarellaStyleId = 'fior_di_latte',
  sizeInches: PizzaSizeInches = 12,
): CowToCheeseYieldReport {
  const breed = COW_BREEDS[breedId] ?? COW_BREEDS.holstein;
  const pizzaSize = PIZZA_SIZE_SPECS[sizeInches] ?? PIZZA_SIZE_SPECS[12];

  // Higher butterfat + coupled casein protein in Jersey/Highland milk yields significantly more curd per liter
  const freshFiorGramsPerL = 64.2 + breed.butterfatPct * 11.5;
  const moistureMultiplier = mozzarellaStyle === 'low_moisture_aged' ? 0.88 : 1.0;
  const cheeseGramsPerLiterMilk = Number((freshFiorGramsPerL * moistureMultiplier).toFixed(1));
  const litersMilkPerKgCheese = Number((1000 / cheeseGramsPerLiterMilk).toFixed(2));

  const targetCheeseG =
    pizzaSize.mozzarellaTargetG * (mozzarellaStyle === 'low_moisture_aged' ? 0.92 : 1.0);
  const milkLitersForOnePizza = Number((targetCheeseG / cheeseGramsPerLiterMilk).toFixed(2));
  const wheyByproductLitersPerPizza = Number((milkLitersForOnePizza * 0.885).toFixed(2));
  const rennetMlForOnePizza = Number((milkLitersForOnePizza * 0.24).toFixed(2));

  const dailyMozzarellaPerCowG = Math.round(breed.dailyYieldLiters * cheeseGramsPerLiterMilk);
  const pizzasPerCowPerDay = Number((dailyMozzarellaPerCowG / targetCheeseG).toFixed(1));
  const shareOfDailyMilkingPct = Number(
    ((milkLitersForOnePizza / Math.max(1, breed.dailyYieldLiters)) * 100).toFixed(1),
  );

  const mozzarellaStyleLabel =
    mozzarellaStyle === 'low_moisture_aged'
      ? 'Low-Moisture Aged NY Mozzarella (46% H₂O)'
      : 'Fresh Pasta Filata Fior di Latte (52% H₂O)';

  const cowToCheeseHeadline = `${milkLitersForOnePizza} L ${breed.label} milk (${breed.butterfatPct}% fat) → ${Math.round(targetCheeseG)}g mozzarella for 1 zaa · 1 cow (${breed.dailyYieldLiters} L/day) cheeses ${pizzasPerCowPerDay} pizzas/day`;

  return {
    breed,
    mozzarellaStyle,
    mozzarellaStyleLabel,
    pizzaSize,
    cheeseGramsPerLiterMilk,
    litersMilkPerKgCheese,
    milkLitersForOnePizza,
    wheyByproductLitersPerPizza,
    rennetMlForOnePizza,
    dailyMozzarellaPerCowG,
    pizzasPerCowPerDay,
    shareOfDailyMilkingPct,
    cowToCheeseHeadline,
  };
}

export interface DoughFormulaReport {
  doughBallG: number;
  tipo00FlourG: number;
  waterMl: number;
  hydrationPct: number;
  seaSaltG: number;
  freshYeastG: number;
  fermentHours: number;
}

export function computeDoughFormula(
  sizeInches: PizzaSizeInches = 12,
  hydrationPct = 65,
  fermentHours = 72,
): DoughFormulaReport {
  const spec = PIZZA_SIZE_SPECS[sizeInches] ?? PIZZA_SIZE_SPECS[12];
  // Baker's percentages: Flour 100% + Water (hydrationPct)% + Salt 2.8% + Yeast 0.25%
  const totalBakerPct = 100 + hydrationPct + 2.8 + 0.25;
  const flour = spec.doughBallG * (100 / totalBakerPct);
  return {
    doughBallG: spec.doughBallG,
    tipo00FlourG: Math.round(flour),
    waterMl: Math.round(flour * (hydrationPct / 100)),
    hydrationPct,
    seaSaltG: Number((flour * 0.028).toFixed(1)),
    freshYeastG: Number((flour * 0.0025).toFixed(2)),
    fermentHours,
  };
}

export interface ToppingStyleSpec {
  id: PizzaToppingStyleId;
  label: string;
  shortLabel: string;
  hasTomatoSauce: boolean;
  extraKcalPer12In: number;
  extraProteinG: number;
  summary: string;
}

export const PIZZA_TOPPING_STYLES: Record<PizzaToppingStyleId, ToppingStyleSpec> = {
  margherita_dop: {
    id: 'margherita_dop',
    label: 'Neapolitan Margherita DOP',
    shortLabel: 'Margherita',
    hasTomatoSauce: true,
    extraKcalPer12In: 65,
    extraProteinG: 1,
    summary: 'Crushed tomato passata, melted fior di latte islands, fresh sweet basil leaves & cold-pressed EVOO.',
  },
  cup_char_pepperoni: {
    id: 'cup_char_pepperoni',
    label: 'Cup-and-Char Crispy Pepperoni',
    shortLabel: 'Pepperoni',
    hasTomatoSauce: true,
    extraKcalPer12In: 285,
    extraProteinG: 14,
    summary: 'Natural-casing dry-cured pepperoni medallions that curl into crisp-edged cups filled with spiced chili oil.',
  },
  garden_harvest: {
    id: 'garden_harvest',
    label: 'Farmhouse Mushroom, Olive & Bell Pepper',
    shortLabel: 'Garden Veggie',
    hasTomatoSauce: true,
    extraKcalPer12In: 110,
    extraProteinG: 4,
    summary: 'Cremini mushroom slices, charred sweet bell pepper ribbons, Castelvetrano/Gaeta olives & fresh basil.',
  },
  quattro_formaggi: {
    id: 'quattro_formaggi',
    label: 'Quattro Formaggi Bianca (4-Cheese)',
    shortLabel: '4-Cheese',
    hasTomatoSauce: false,
    extraKcalPer12In: 230,
    extraProteinG: 13,
    summary: 'Fior di latte, aged Parmigiano-Reggiano, creamy Gorgonzola Dolce pockets, Fontina & cracked black pepper.',
  },
};

export interface PizzaInteractiveSimState {
  stage: PizzaProcessStageId;
  tomatoCultivarId: TomatoSauceCultivarId;
  saucePrepId: SaucePreparationId;
  cowBreedId: CowBreedId;
  mozzarellaStyle: MozzarellaStyleId;
  toppingStyleId: PizzaToppingStyleId;
  sizeInches: PizzaSizeInches;
  /** 0.0 = raw unbaked dough/cheese, 0.78 = ideal golden leopard-charred bake, 1.0 = extra-crispy dark char. */
  bakeProgress01: number;
  /** Highlights the exact angular sector of sauce on the 3D pizza made by 1 single tomato. */
  showOneTomatoCoverage: boolean;
  /** Index of currently pulled hot slice (-1 if none pulled). */
  pulledSliceIndex: number;
  /** 0..1 radial pull distance for stretchy melted mozzarella filaments. */
  slicePull01: number;
  /** Boolean mask of eaten slices (length = sliceCount). */
  eatenSlices: boolean[];
}

export function createInitialPizzaSimState(
  overrides?: Partial<PizzaInteractiveSimState>,
): PizzaInteractiveSimState {
  const sizeInches = overrides?.sizeInches ?? 12;
  const sliceCount = PIZZA_SIZE_SPECS[sizeInches].sliceCount;
  return {
    stage: 'baked_zaa',
    tomatoCultivarId: 'san_marzano',
    saucePrepId: 'simmered_marinara',
    cowBreedId: 'holstein',
    mozzarellaStyle: 'fior_di_latte',
    toppingStyleId: 'margherita_dop',
    sizeInches,
    bakeProgress01: 0.78,
    showOneTomatoCoverage: false,
    pulledSliceIndex: -1,
    slicePull01: 0,
    eatenSlices: new Array(sliceCount).fill(false),
    ...overrides,
  };
}

export type PizzaMacroNutrientKey = 'protein' | 'carbs' | 'fat' | 'sodium';

export type PizzaIngredientComponentId =
  | 'dough'
  | 'sauce'
  | 'cheese'
  | 'toppings'
  | 'single_tomato'
  | 'raw_milk';

export type PizzaIngredientFocusId = 'all' | PizzaIngredientComponentId;

export type PizzaMacroScope = 'per_slice' | 'whole_pie' | 'remaining_pie';

/** FDA 2,000-kcal Reference Daily Intake (RDI / DRV) benchmarks. */
export const FDA_DAILY_VALUES = {
  proteinG: 50,
  carbsG: 275,
  fatG: 78,
  sodiumMg: 2300,
} as const;

export interface PizzaIngredientMacroRow {
  id: PizzaIngredientComponentId;
  label: string;
  shortLabel: string;
  /** Whether this row is one of the 4 assembled pie layers (vs standalone farm reference). */
  isPieLayer: boolean;
  massG: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  sodiumMg: number;
  colorHex: string;
  culinaryOriginNote: string;
}

export interface PizzaNutrientContributionSegment {
  ingredientId: PizzaIngredientComponentId;
  label: string;
  shortLabel: string;
  amount: number;
  share01: number;
  colorHex: string;
}

export interface PizzaNutrientBreakdownDatum {
  key: PizzaMacroNutrientKey;
  label: string;
  shortLabel: string;
  amount: number;
  unit: 'g' | 'mg';
  dailyValueTarget: number;
  dailyValuePct: number;
  /** Share of total caloric energy (0..100) for protein/carbs/fat; 0 for non-caloric sodium. */
  caloricSharePct: number;
  kcalContribution: number;
  colorHex: string;
  segments: PizzaNutrientContributionSegment[];
}

export interface PizzaMacronutrientBreakdown {
  scope: PizzaMacroScope;
  scopeLabel: string;
  focusId: PizzaIngredientFocusId;
  focusLabel: string;
  focusNote: string;
  totalMassG: number;
  totalKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  sodiumMg: number;
  nutrients: [
    PizzaNutrientBreakdownDatum,
    PizzaNutrientBreakdownDatum,
    PizzaNutrientBreakdownDatum,
    PizzaNutrientBreakdownDatum,
  ];
  /** The 4 assembled pizza layers scaled to `scope` (`per_slice`, `whole_pie`, or `remaining_pie`). */
  pieLayers: PizzaIngredientMacroRow[];
  /** All inspectable rows including `single_tomato` and `raw_milk` farm-origin references. */
  inspectableIngredients: PizzaIngredientMacroRow[];
}

/**
 * Maps any clicked 3D sub-part `partId` from `pizzaBuilder.ts` to its corresponding
 * ingredient focus ID for synchronized 3D -> D3 macronutrient inspection.
 */
export function resolvePizzaIngredientFromPartId(
  partId: string | null | undefined,
): PizzaIngredientFocusId | null {
  if (!partId) return null;
  switch (partId) {
    case 'dairy_cow_milk_can':
      return 'raw_milk';
    case 'copper_rennet_curd_kettle':
    case 'pasta_filata_mozzarella_curd':
    case 'pizza_melted_mozzarella_crown':
      return 'cheese';
    case 'sauce_cultivar_tomatoes':
    case 'tomato_pericarp_cross_section':
    case 'single_tomato_yield_column':
    case 'one_reference_tomato':
    case 'one_tomato_coverage_gauge':
      return 'single_tomato';
    case 'passaverdure_tomato_food_mill':
    case 'pizza_tomato_sauce_spiral':
      return 'sauce';
    case 'tipo00_fermented_dough_ball':
    case 'pizza_leopard_cornicione_crust':
      return 'dough';
    case 'pizza_cup_char_pepperoni':
      return 'toppings';
    case 'pizza_pulled_hot_slice':
    case 'artisan_wooden_pizza_peel':
    case 'farm_to_zaa_pizzaiolo_bench':
      return 'all';
    default:
      return null;
  }
}

/**
 * Computes deterministic ingredient-by-ingredient and stacked macronutrient + sodium breakdown
 * (Protein `g`, Carbohydrates `g`, Fats `g`, Sodium `mg`) across all Farm-to-Zaa parameters.
 */
export function computePizzaMacronutrientBreakdown(
  state: PizzaInteractiveSimState,
  scope: PizzaMacroScope = 'per_slice',
  focusId: PizzaIngredientFocusId = 'all',
): PizzaMacronutrientBreakdown {
  const size = PIZZA_SIZE_SPECS[state.sizeInches] ?? PIZZA_SIZE_SPECS[12];
  const topping = PIZZA_TOPPING_STYLES[state.toppingStyleId] ?? PIZZA_TOPPING_STYLES.margherita_dop;
  const dough = computeDoughFormula(state.sizeInches);
  const tom = computeTomatoSauceYield(state.tomatoCultivarId, state.saucePrepId, state.sizeInches);
  const cow = computeCowToCheeseYield(state.cowBreedId, state.mozzarellaStyle, state.sizeInches);
  const scaleRatio = size.doughBallG / 265;

  const sliceCount = size.sliceCount;
  const eatenCount = state.eatenSlices.slice(0, sliceCount).filter(Boolean).length;
  const slicesRemaining = Math.max(0, sliceCount - eatenCount);

  const scopeFactor =
    scope === 'per_slice'
      ? 1 / sliceCount
      : scope === 'remaining_pie'
        ? slicesRemaining / sliceCount
        : 1;

  // 1. Tipo 00 72h Cold-Fermented Dough (whole-pie baseline before scopeFactor)
  const doughFlourHecto = dough.tipo00FlourG / 100;
  const doughWholeProtein = doughFlourHecto * 12.6;
  const doughWholeCarbs = doughFlourHecto * 74.2;
  const doughWholeFat = doughFlourHecto * 1.25;
  // Fine Mediterranean sea salt is ~38.8% elemental sodium (388 mg Na / g salt)
  const doughWholeSodium = doughFlourHecto * 2 + dough.seaSaltG * 388;

  // 2. Milled Tomato Passata Sauce (concentration scales with simmer evaporation & cultivar Brix)
  const concentration =
    state.saucePrepId === 'raw_neapolitan'
      ? 1.0
      : state.saucePrepId === 'simmered_marinara'
        ? 1.2
        : 1.42;
  const brixSugarBoost = Math.max(0.78, 1 + (tom.cultivar.brixDeg - 5.2) * 0.11);
  const saucePer100Protein = 1.25 * concentration;
  const saucePer100Carbs = 4.3 * concentration * brixSugarBoost;
  const saucePer100Fat = state.saucePrepId === 'raw_neapolitan' ? 0.35 : 1.55;
  const saucePer100Sodium =
    state.saucePrepId === 'raw_neapolitan'
      ? 315
      : state.saucePrepId === 'simmered_marinara'
        ? 395
        : 475;

  const sauceWholeMass = topping.hasTomatoSauce ? size.sauceTargetG : 0;
  const sauceWholeProtein = (sauceWholeMass / 100) * saucePer100Protein;
  const sauceWholeCarbs = (sauceWholeMass / 100) * saucePer100Carbs;
  const sauceWholeFat = (sauceWholeMass / 100) * saucePer100Fat;
  const sauceWholeSodium = (sauceWholeMass / 100) * saucePer100Sodium;

  // 3. Cow-Milk Pasta Filata Mozzarella (adjusted for cow breed butterfat & moisture style)
  const cheeseWholeMass =
    size.mozzarellaTargetG * (state.mozzarellaStyle === 'low_moisture_aged' ? 0.92 : 1.0);
  const breedFatFactor = 1 + (cow.breed.butterfatPct - 3.8) * 0.085;
  const breedCaseinFactor = 1 + (cow.breed.butterfatPct - 3.8) * 0.035;
  const cheesePer100Protein =
    (state.mozzarellaStyle === 'low_moisture_aged' ? 24.4 : 20.6) * breedCaseinFactor;
  const cheesePer100Carbs = state.mozzarellaStyle === 'low_moisture_aged' ? 2.6 : 2.0;
  const cheesePer100Fat =
    (state.mozzarellaStyle === 'low_moisture_aged' ? 24.2 : 20.8) * breedFatFactor;
  const cheesePer100Sodium = state.mozzarellaStyle === 'low_moisture_aged' ? 635 : 415;

  const cheeseWholeProtein = (cheeseWholeMass / 100) * cheesePer100Protein;
  const cheeseWholeCarbs = (cheeseWholeMass / 100) * cheesePer100Carbs;
  const cheeseWholeFat = (cheeseWholeMass / 100) * cheesePer100Fat;
  const cheeseWholeSodium = (cheeseWholeMass / 100) * cheesePer100Sodium;

  // 4. Finishing Toppings & Cold-Pressed EVOO
  let topWholeMass = 10 * scaleRatio;
  let topWholeProtein = 0.25 * scaleRatio;
  let topWholeCarbs = 0.35 * scaleRatio;
  let topWholeFat = 7.0 * scaleRatio;
  let topWholeSodium = 5 * scaleRatio;
  let topNote = 'Fresh sweet basil leaves & 7g cold-pressed extra-virgin olive oil drizzle.';

  if (topping.id === 'cup_char_pepperoni') {
    topWholeMass = 58 * scaleRatio;
    topWholeProtein = 13.8 * scaleRatio;
    topWholeCarbs = 1.1 * scaleRatio;
    topWholeFat = 24.2 * scaleRatio;
    topWholeSodium = 965 * scaleRatio;
    topNote = 'Dry-cured natural-casing cup-and-char pepperoni medallions + spiced chili oil.';
  } else if (topping.id === 'garden_harvest') {
    topWholeMass = 86 * scaleRatio;
    topWholeProtein = 3.4 * scaleRatio;
    topWholeCarbs = 6.6 * scaleRatio;
    topWholeFat = 6.4 * scaleRatio;
    topWholeSodium = 335 * scaleRatio;
    topNote = 'Cremini mushrooms, charred bell pepper ribbons, brined olives & EVOO.';
  } else if (topping.id === 'quattro_formaggi') {
    topWholeMass = 64 * scaleRatio;
    topWholeProtein = 16.6 * scaleRatio;
    topWholeCarbs = 1.5 * scaleRatio;
    topWholeFat = 18.5 * scaleRatio;
    topWholeSodium = 710 * scaleRatio;
    topNote = 'Aged Parmigiano-Reggiano, Gorgonzola Dolce, Fontina & cracked black pepper.';
  }

  const buildRow = (
    id: PizzaIngredientComponentId,
    label: string,
    shortLabel: string,
    isPieLayer: boolean,
    mass: number,
    p: number,
    c: number,
    f: number,
    na: number,
    colorHex: string,
    culinaryOriginNote: string,
  ): PizzaIngredientMacroRow => {
    const proteinG = Number(Math.max(0, p).toFixed(1));
    const carbsG = Number(Math.max(0, c).toFixed(1));
    const fatG = Number(Math.max(0, f).toFixed(1));
    const sodiumMg = Math.round(Math.max(0, na));
    const kcal = Math.round(proteinG * 4 + carbsG * 4 + fatG * 9);
    return {
      id,
      label,
      shortLabel,
      isPieLayer,
      massG: Number(Math.max(0, mass).toFixed(1)),
      kcal,
      proteinG,
      carbsG,
      fatG,
      sodiumMg,
      colorHex,
      culinaryOriginNote,
    };
  };

  const pieLayers: PizzaIngredientMacroRow[] = [
    buildRow(
      'dough',
      `Tipo 00 72h Dough (${dough.hydrationPct}% Hydr.)`,
      'Dough',
      true,
      dough.doughBallG * scopeFactor,
      doughWholeProtein * scopeFactor,
      doughWholeCarbs * scopeFactor,
      doughWholeFat * scopeFactor,
      doughWholeSodium * scopeFactor,
      '#eab308',
      `${dough.tipo00FlourG}g Tipo 00 wheat flour + ${dough.waterMl}mL water + ${dough.seaSaltG}g sea salt (72h cold ferment).`,
    ),
    buildRow(
      'sauce',
      topping.hasTomatoSauce
        ? `${tom.cultivar.shortLabel} ${tom.prep.shortLabel} Sauce`
        : 'Bianca White Base (No Tomato Sauce)',
      'Sauce',
      true,
      sauceWholeMass * scopeFactor,
      sauceWholeProtein * scopeFactor,
      sauceWholeCarbs * scopeFactor,
      sauceWholeFat * scopeFactor,
      sauceWholeSodium * scopeFactor,
      '#ef4444',
      topping.hasTomatoSauce
        ? `${tom.tomatoesNeededForOnePizza} ${tom.cultivar.shortLabel} tomatoes milled through Passaverdure (${tom.prep.label}).`
        : 'Quattro Formaggi Bianca omits tomato passata so aged dairy aromatics lead.',
    ),
    buildRow(
      'cheese',
      `${cow.breed.label} ${
        state.mozzarellaStyle === 'low_moisture_aged' ? 'Low-Moisture Mozz' : 'Fior di Latte'
      }`,
      'Cheese',
      true,
      cheeseWholeMass * scopeFactor,
      cheeseWholeProtein * scopeFactor,
      cheeseWholeCarbs * scopeFactor,
      cheeseWholeFat * scopeFactor,
      cheeseWholeSodium * scopeFactor,
      '#38bdf8',
      `Coagulated from ${cow.milkLitersForOnePizza} L ${cow.breed.label} milk (${cow.breed.butterfatPct}% fat) & stretched at 82°C.`,
    ),
    buildRow(
      'toppings',
      `${topping.shortLabel} Toppings & EVOO`,
      'Toppings',
      true,
      topWholeMass * scopeFactor,
      topWholeProtein * scopeFactor,
      topWholeCarbs * scopeFactor,
      topWholeFat * scopeFactor,
      topWholeSodium * scopeFactor,
      '#10b981',
      topNote,
    ),
  ];

  // Standalone Farm-Origin Ingredient Inspection Profiles (1 Single Tomato & Raw Cow Milk Batch)
  const oneTomSauceMass = tom.saucePerSingleTomatoG;
  const singleTomatoRow = buildRow(
    'single_tomato',
    `1 Single ${tom.cultivar.shortLabel} (${tom.cultivar.singleTomatoMassG}g → ${oneTomSauceMass}g Sauce)`,
    '1 Tomato',
    false,
    oneTomSauceMass,
    (oneTomSauceMass / 100) * saucePer100Protein,
    (oneTomSauceMass / 100) * saucePer100Carbs,
    (oneTomSauceMass / 100) * saucePer100Fat,
    (oneTomSauceMass / 100) * saucePer100Sodium,
    '#f43f5e',
    tom.oneTomatoHeadline,
  );

  const rawMilkMassG = cow.milkLitersForOnePizza * 1030;
  const rawMilkCaseinWheyPct = 3.25 + (cow.breed.butterfatPct - 3.8) * 0.28;
  const rawMilkRow = buildRow(
    'raw_milk',
    `${cow.milkLitersForOnePizza} L Raw ${cow.breed.label} Milk (Pre-Curd Batch)`,
    'Cow Milk',
    false,
    rawMilkMassG,
    (rawMilkMassG / 100) * rawMilkCaseinWheyPct,
    (rawMilkMassG / 100) * 4.7,
    (rawMilkMassG / 100) * cow.breed.butterfatPct,
    (rawMilkMassG / 100) * 44,
    '#7dd3fc',
    `Before rennet coagulation: ~94% of raw milk's ${(rawMilkMassG * 0.047).toFixed(0)}g lactose sugar drains away in ${cow.wheyByproductLitersPerPizza} L sweet whey!`,
  );

  const inspectableIngredients: PizzaIngredientMacroRow[] = [
    ...pieLayers,
    singleTomatoRow,
    rawMilkRow,
  ];

  const focusedSingle =
    focusId === 'all' ? null : inspectableIngredients.find((r) => r.id === focusId) ?? null;
  const activeRows = focusedSingle ? [focusedSingle] : pieLayers;

  const sumField = (getter: (r: PizzaIngredientMacroRow) => number) =>
    activeRows.reduce((acc, r) => acc + getter(r), 0);

  const proteinG = Number(sumField((r) => r.proteinG).toFixed(1));
  const carbsG = Number(sumField((r) => r.carbsG).toFixed(1));
  const fatG = Number(sumField((r) => r.fatG).toFixed(1));
  const sodiumMg = Math.round(sumField((r) => r.sodiumMg));
  const totalMassG = Number(sumField((r) => r.massG).toFixed(1));

  const proteinKcal = proteinG * 4;
  const carbsKcal = carbsG * 4;
  const fatKcal = fatG * 9;
  const totalCaloricMacroKcal = Math.max(1e-6, proteinKcal + carbsKcal + fatKcal);
  const totalKcal = Math.round(proteinKcal + carbsKcal + fatKcal);

  const buildSegments = (
    getter: (r: PizzaIngredientMacroRow) => number,
    totalVal: number,
  ): PizzaNutrientContributionSegment[] =>
    activeRows.map((r) => {
      const val = Number(getter(r).toFixed(1));
      return {
        ingredientId: r.id,
        label: r.label,
        shortLabel: r.shortLabel,
        amount: val,
        share01: totalVal > 0 ? Number((val / totalVal).toFixed(4)) : 0,
        colorHex: r.colorHex,
      };
    });

  const nutrients: PizzaMacronutrientBreakdown['nutrients'] = [
    {
      key: 'protein',
      label: 'Protein',
      shortLabel: 'Protein',
      amount: proteinG,
      unit: 'g',
      dailyValueTarget: FDA_DAILY_VALUES.proteinG,
      dailyValuePct: Math.round((proteinG / FDA_DAILY_VALUES.proteinG) * 100),
      caloricSharePct: Math.round((proteinKcal / totalCaloricMacroKcal) * 100),
      kcalContribution: Math.round(proteinKcal),
      colorHex: '#10b981',
      segments: buildSegments((r) => r.proteinG, proteinG),
    },
    {
      key: 'carbs',
      label: 'Carbohydrates',
      shortLabel: 'Carbs',
      amount: carbsG,
      unit: 'g',
      dailyValueTarget: FDA_DAILY_VALUES.carbsG,
      dailyValuePct: Math.round((carbsG / FDA_DAILY_VALUES.carbsG) * 100),
      caloricSharePct: Math.round((carbsKcal / totalCaloricMacroKcal) * 100),
      kcalContribution: Math.round(carbsKcal),
      colorHex: '#eab308',
      segments: buildSegments((r) => r.carbsG, carbsG),
    },
    {
      key: 'fat',
      label: 'Fats',
      shortLabel: 'Fats',
      amount: fatG,
      unit: 'g',
      dailyValueTarget: FDA_DAILY_VALUES.fatG,
      dailyValuePct: Math.round((fatG / FDA_DAILY_VALUES.fatG) * 100),
      caloricSharePct: Math.max(
        0,
        100 -
          Math.round((proteinKcal / totalCaloricMacroKcal) * 100) -
          Math.round((carbsKcal / totalCaloricMacroKcal) * 100),
      ),
      kcalContribution: Math.round(fatKcal),
      colorHex: '#f97316',
      segments: buildSegments((r) => r.fatG, fatG),
    },
    {
      key: 'sodium',
      label: 'Sodium',
      shortLabel: 'Sodium',
      amount: sodiumMg,
      unit: 'mg',
      dailyValueTarget: FDA_DAILY_VALUES.sodiumMg,
      dailyValuePct: Math.round((sodiumMg / FDA_DAILY_VALUES.sodiumMg) * 100),
      caloricSharePct: 0,
      kcalContribution: 0,
      colorHex: '#38bdf8',
      segments: buildSegments((r) => r.sodiumMg, sodiumMg),
    },
  ];

  const scopeLabel =
    focusedSingle !== null
      ? focusedSingle.isPieLayer
        ? scope === 'per_slice'
          ? `1 Slice (1/${sliceCount})`
          : scope === 'remaining_pie'
            ? `Remaining (${slicesRemaining}/${sliceCount} sl)`
            : `Whole ${size.inches}" Zaa`
        : 'Farm Batch Yield'
      : scope === 'per_slice'
        ? `Per Slice (1/${sliceCount} of ${size.inches}" Zaa)`
        : scope === 'remaining_pie'
          ? `Remaining Zaa (${slicesRemaining}/${sliceCount} Slices)`
          : `Whole ${size.inches}" Zaa (${sliceCount} Slices)`;

  return {
    scope,
    scopeLabel,
    focusId,
    focusLabel: focusedSingle ? focusedSingle.label : `${size.inches}" ${topping.shortLabel} Zaa`,
    focusNote: focusedSingle
      ? focusedSingle.culinaryOriginNote
      : `Stacked across Tipo 00 dough, ${
          topping.hasTomatoSauce ? `${tom.cultivar.shortLabel} sauce, ` : ''
        }${cow.breed.label} mozzarella & ${topping.shortLabel} toppings.`,
    totalMassG,
    totalKcal,
    proteinG,
    carbsG,
    fatG,
    sodiumMg,
    nutrients,
    pieLayers,
    inspectableIngredients,
  };
}

export interface PizzaNutritionSummary {
  totalPieKcal: number;
  remainingKcal: number;
  kcalPerSlice: number;
  slicesRemaining: number;
  sliceCount: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  sodiumMg: number;
  sodiumPerSliceMg: number;
  bakeStageLabel: string;
  deckTempC: number;
}

export function computePizzaNutritionAndBake(
  state: PizzaInteractiveSimState,
): PizzaNutritionSummary {
  const wholeBreakdown = computePizzaMacronutrientBreakdown(state, 'whole_pie', 'all');
  const size = PIZZA_SIZE_SPECS[state.sizeInches] ?? PIZZA_SIZE_SPECS[12];
  const sliceCount = size.sliceCount;
  const eatenCount = state.eatenSlices.slice(0, sliceCount).filter(Boolean).length;
  const slicesRemaining = Math.max(0, sliceCount - eatenCount);

  const totalPieKcal = wholeBreakdown.totalKcal;
  const kcalPerSlice = Math.round(totalPieKcal / sliceCount);
  const remainingKcal = Math.round(totalPieKcal * (slicesRemaining / sliceCount));
  const proteinG = Math.round(wholeBreakdown.proteinG);
  const carbsG = Math.round(wholeBreakdown.carbsG);
  const fatG = Math.round(wholeBreakdown.fatG);
  const sodiumMg = wholeBreakdown.sodiumMg;
  const sodiumPerSliceMg = Math.round(sodiumMg / sliceCount);

  const b = state.bakeProgress01;
  const isRawStage =
    state.stage === 'cow_to_cheese' ||
    state.stage === 'tomato_to_sauce' ||
    state.stage === 'dough_stretch' ||
    state.stage === 'sauce_and_cheese';
  const bakeStageLabel = isRawStage
    ? 'Prep Bench (22°C)'
    : b < 0.2
      ? 'Raw Unbaked Dough'
      : b < 0.55
        ? 'Par-Baked Blonde Melt'
        : b < 0.88
          ? 'Wood-Fired Leopard Char (450°C)'
          : 'Well-Done Artisan Crispy Char';
  const deckTempC = isRawStage ? 22 : Math.round(210 + b * 255);

  return {
    totalPieKcal,
    remainingKcal,
    kcalPerSlice,
    slicesRemaining,
    sliceCount,
    proteinG,
    carbsG,
    fatG,
    sodiumMg,
    sodiumPerSliceMg,
    bakeStageLabel,
    deckTempC,
  };
}

/** Deterministic stage advance helper (`1 → 2 → 3 → 4 → 5 → 6 → 1`). */
export function nextPizzaStage(current: PizzaProcessStageId): PizzaProcessStageId {
  const idx = PIZZA_PROCESS_STAGES.findIndex((s) => s.id === current);
  const nextIdx = (idx + 1) % PIZZA_PROCESS_STAGES.length;
  return PIZZA_PROCESS_STAGES[nextIdx].id;
}

/** Pulls the next available hot slice or eats the currently pulled slice. */
export function stepPullOrEatPizzaSlice(state: PizzaInteractiveSimState): {
  next: PizzaInteractiveSimState;
  event: string;
} {
  const sliceCount = PIZZA_SIZE_SPECS[state.sizeInches].sliceCount;
  const mask = state.eatenSlices.slice(0, sliceCount);
  while (mask.length < sliceCount) mask.push(false);

  // If currently in an early prep stage, jump to baked_zaa or full_farm_to_zaa if already there
  const nextStage: PizzaProcessStageId =
    state.stage === 'full_farm_to_zaa' ? 'full_farm_to_zaa' : 'baked_zaa';

  // If a slice is already pulled out, eat it and auto-pull nothing
  if (state.pulledSliceIndex >= 0 && state.pulledSliceIndex < sliceCount && !mask[state.pulledSliceIndex]) {
    mask[state.pulledSliceIndex] = true;
    const rem = mask.filter((e) => !e).length;
    return {
      next: {
        ...state,
        stage: nextStage,
        bakeProgress01: Math.max(0.72, state.bakeProgress01),
        eatenSlices: mask,
        pulledSliceIndex: -1,
        slicePull01: 0,
      },
      event:
        rem > 0
          ? `Ate hot slice #${state.pulledSliceIndex + 1} — ${rem}/${sliceCount} slices remaining`
          : 'Whole zaa devoured! Click Reset Zaa to stretch a fresh pie',
    };
  }

  // Otherwise pull the first non-eaten slice with stretchy mozzarella filaments
  const firstAvailable = mask.findIndex((eaten) => !eaten);
  if (firstAvailable === -1) {
    // Refill fresh baked pie and pull slice 0
    const freshMask = new Array(sliceCount).fill(false);
    return {
      next: {
        ...state,
        stage: nextStage,
        bakeProgress01: 0.78,
        eatenSlices: freshMask,
        pulledSliceIndex: 0,
        slicePull01: 1,
      },
      event: 'Fresh hot zaa out of the 450°C deck — pulled Slice #1 with stretchy mozzarella!',
    };
  }

  return {
    next: {
      ...state,
      stage: nextStage,
      bakeProgress01: Math.max(0.72, state.bakeProgress01),
      eatenSlices: mask,
      pulledSliceIndex: firstAvailable,
      slicePull01: 1,
    },
    event: `Pulled hot Slice #${firstAvailable + 1} — click again to take a bite!`,
  };
}
