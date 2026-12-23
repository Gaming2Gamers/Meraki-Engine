import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import {
  buildAvocadoToastAsset,
  buildBerryFruitParfaitAsset,
  buildCapreseSaladAsset,
  buildGardenVeggieStirfryAsset,
  buildRoastedHarvestMedleyAsset,
} from './culinaryDishesBuilder';
import { CULINARY_DISH_SPECS, CulinaryDishId } from './culinaryDishesMath';

export const CULINARY_DISH_ASSET_IDS = [
  'food_caprese_salad',
  'food_garden_veggie_stirfry',
  'food_berry_fruit_parfait',
  'food_avocado_toast',
  'food_roasted_harvest_medley',
] as const;

function buildDishCodegenBody(dishId: CulinaryDishId, recipe: ProceduralRecipe): string {
  const spec = CULINARY_DISH_SPECS[dishId];
  return `
  // Food & Bakery — ${spec.name} (${recipe.name})
  const root = new THREE.Group();
  root.name = '${dishId}_Root';
  root.userData.culinaryDish = {
    dishId: '${dishId}',
    ingredients: '${spec.ingredientsSummary}',
    baseKcal: ${spec.baseKcal},
  };

  const vesselMat = new THREE.MeshPhysicalMaterial({ color: 0xede8de, roughness: 0.25, clearcoat: 0.55 });
  const vessel = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.095, 0.036, 32), vesselMat);
  vessel.position.y = 0.018;
  const heroCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 20, 14),
    new THREE.MeshStandardMaterial({ color: ${JSON.stringify(recipe.materialParams.baseColor)}, roughness: 0.45 }),
  );
  heroCrown.scale.set(1, 0.35, 1);
  heroCrown.position.y = 0.042;
  root.add(vessel, heroCrown);

  return root;
`;
}

export const CULINARY_DISH_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  {
    id: 'food_caprese_salad',
    shortLabel: 'Caprese Salad',
    name: 'Heirloom Tomato & Basil Caprese Salad',
    category: 'Food & Bakery',
    description:
      'Speckled stoneware salad bowl layered with shingled heirloom tomato slices, fresh buffalo mozzarella rounds, sweet emerald basil leaves, and toggleable aged balsamic glaze.',
    isMainAssembly: true,
    sliders: [
      {
        key: 'heirloomMix',
        label: 'Tomato Variety',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Ruby Red' },
          { value: 1, label: 'Heirloom Mix' },
          { value: 2, label: 'Golden Sun' },
        ],
      },
      {
        key: 'balsamicGlaze',
        label: 'Balsamic Glaze',
        min: 0,
        max: 1,
        step: 1,
        options: [
          { value: 0, label: 'Olive Oil' },
          { value: 1, label: 'Aged Balsamic' },
        ],
      },
    ],
    presets: [
      {
        id: 'caprese_heirloom_balsamic',
        label: 'Heirloom + Balsamic',
        recipe: makeCustomRecipe({
          customAssetId: 'food_caprese_salad',
          presetId: 'caprese_heirloom_balsamic',
          name: 'Heirloom Tomato & Basil Caprese Salad',
          seed: 6401,
          geometryParams: { heirloomMix: 1, balsamicGlaze: 1 },
          materialPreset: 'velvet_sheen',
          baseColor: '#d92f26',
          accentColor: '#2d7a36',
          colliderStrategy: 'obb',
          massKg: 0.48,
          paddingM: 0.004,
        }),
      },
      {
        id: 'caprese_classic_ruby',
        label: 'Classic Ruby Trattoria',
        recipe: makeCustomRecipe({
          customAssetId: 'food_caprese_salad',
          presetId: 'caprese_classic_ruby',
          name: 'Classic Ruby Beefsteak Caprese',
          seed: 6402,
          geometryParams: { heirloomMix: 0, balsamicGlaze: 0 },
          materialPreset: 'velvet_sheen',
          baseColor: '#c9231f',
          accentColor: '#fbf7ec',
          colliderStrategy: 'obb',
          massKg: 0.46,
          paddingM: 0.004,
        }),
      },
      {
        id: 'caprese_golden_sunburst',
        label: 'Golden Sunburst Harvest',
        recipe: makeCustomRecipe({
          customAssetId: 'food_caprese_salad',
          presetId: 'caprese_golden_sunburst',
          name: 'Golden Sunburst Tomato Caprese',
          seed: 6403,
          geometryParams: { heirloomMix: 2, balsamicGlaze: 1 },
          materialPreset: 'velvet_sheen',
          baseColor: '#e8a825',
          accentColor: '#2d7a36',
          colliderStrategy: 'obb',
          massKg: 0.47,
          paddingM: 0.004,
        }),
      },
    ],
    generate: buildCapreseSaladAsset,
    generateThreeModuleBody: (r) => buildDishCodegenBody('food_caprese_salad', r),
  },
  {
    id: 'food_garden_veggie_stirfry',
    shortLabel: 'Veggie Skillet',
    name: 'Sizzling Garden Veggie Skillet Stir-Fry',
    category: 'Food & Bakery',
    description:
      'Seasoned cast-iron skillet overflowing with carrot medallions, crimson bell pepper strips, broccoli florets, cremini mushrooms, and sweet corn with live wok-sear caramelization & toss.',
    isMainAssembly: true,
    sliders: [
      {
        key: 'searLevel01',
        label: 'Wok Sear & Char',
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
    presets: [
      {
        id: 'stirfry_golden_sear',
        label: 'Golden Sesame Sear',
        recipe: makeCustomRecipe({
          customAssetId: 'food_garden_veggie_stirfry',
          presetId: 'stirfry_golden_sear',
          name: 'Sizzling Garden Veggie Skillet Stir-Fry',
          seed: 6501,
          geometryParams: { searLevel01: 0.38 },
          materialPreset: 'brushed_metal',
          baseColor: '#ec741e',
          accentColor: '#2f7c33',
          colliderStrategy: 'obb',
          massKg: 1.85,
          paddingM: 0.005,
        }),
      },
      {
        id: 'stirfry_crisp_fresh',
        label: 'Fresh Garden Crisp',
        recipe: makeCustomRecipe({
          customAssetId: 'food_garden_veggie_stirfry',
          presetId: 'stirfry_crisp_fresh',
          name: 'Fresh Garden Crisp Veggie Skillet',
          seed: 6502,
          geometryParams: { searLevel01: 0.08 },
          materialPreset: 'brushed_metal',
          baseColor: '#d22620',
          accentColor: '#f4c42a',
          colliderStrategy: 'obb',
          massKg: 1.85,
          paddingM: 0.005,
        }),
      },
      {
        id: 'stirfry_deep_char',
        label: 'Smoky Wok-Hei Char',
        recipe: makeCustomRecipe({
          customAssetId: 'food_garden_veggie_stirfry',
          presetId: 'stirfry_deep_char',
          name: 'Smoky Wok-Hei Charred Veggie Skillet',
          seed: 6503,
          geometryParams: { searLevel01: 0.82 },
          materialPreset: 'brushed_metal',
          baseColor: '#8d4316',
          accentColor: '#25272b',
          colliderStrategy: 'obb',
          massKg: 1.85,
          paddingM: 0.005,
        }),
      },
    ],
    generate: buildGardenVeggieStirfryAsset,
    generateThreeModuleBody: (r) => buildDishCodegenBody('food_garden_veggie_stirfry', r),
  },
  {
    id: 'food_berry_fruit_parfait',
    shortLabel: 'Berry Fruit Parfait',
    name: 'Artisan Berry & Orchard Fruit Parfait Bowl',
    category: 'Food & Bakery',
    description:
      'Sage stoneware breakfast coupe filled with velvety Greek yogurt, toasted oat granola, strawberries, blueberries, banana coins, mango cubes, fresh mint, and toggleable wildflower honey.',
    isMainAssembly: true,
    sliders: [
      {
        key: 'honeyDrizzle',
        label: 'Wildflower Honey',
        min: 0,
        max: 1,
        step: 1,
        options: [
          { value: 0, label: 'Unsweetened' },
          { value: 1, label: 'Honey Drizzle' },
        ],
      },
    ],
    presets: [
      {
        id: 'parfait_wildflower_honey',
        label: 'Berry + Wildflower Honey',
        recipe: makeCustomRecipe({
          customAssetId: 'food_berry_fruit_parfait',
          presetId: 'parfait_wildflower_honey',
          name: 'Artisan Berry & Orchard Fruit Parfait Bowl',
          seed: 6601,
          geometryParams: { honeyDrizzle: 1 },
          materialPreset: 'velvet_sheen',
          baseColor: '#c81e2c',
          accentColor: '#f5a61c',
          colliderStrategy: 'obb',
          massKg: 0.52,
          paddingM: 0.004,
        }),
      },
      {
        id: 'parfait_clean_protein',
        label: 'Clean Yogurt & Berries',
        recipe: makeCustomRecipe({
          customAssetId: 'food_berry_fruit_parfait',
          presetId: 'parfait_clean_protein',
          name: 'Clean Greek Yogurt & Berry Bowl',
          seed: 6602,
          geometryParams: { honeyDrizzle: 0 },
          materialPreset: 'velvet_sheen',
          baseColor: '#324472',
          accentColor: '#fcf9f2',
          colliderStrategy: 'obb',
          massKg: 0.49,
          paddingM: 0.004,
        }),
      },
      {
        id: 'parfait_summer_orchard',
        label: 'Summer Orchard Harvest',
        recipe: makeCustomRecipe({
          customAssetId: 'food_berry_fruit_parfait',
          presetId: 'parfait_summer_orchard',
          name: 'Summer Orchard Mango & Berry Parfait',
          seed: 6603,
          geometryParams: { honeyDrizzle: 1 },
          materialPreset: 'velvet_sheen',
          baseColor: '#f5a61c',
          accentColor: '#2d8a46',
          colliderStrategy: 'obb',
          massKg: 0.52,
          paddingM: 0.004,
        }),
      },
    ],
    generate: buildBerryFruitParfaitAsset,
    generateThreeModuleBody: (r) => buildDishCodegenBody('food_berry_fruit_parfait', r),
  },
  {
    id: 'food_avocado_toast',
    shortLabel: 'Avocado Toast',
    name: 'Smashed Avocado & Heirloom Tomato Sourdough Toast',
    category: 'Food & Bakery',
    description:
      'Toasted Country Sourdough built on our toaster-ready bread mesh, crowned with chunky smashed Hass avocado, halved ruby cherry tomatoes, microgreens, and an optional soft-poached egg.',
    isMainAssembly: true,
    sliders: [
      {
        key: 'toastLevel01',
        label: 'Sourdough Toast',
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        key: 'poachedEgg',
        label: 'Egg Topping',
        min: 0,
        max: 1,
        step: 1,
        options: [
          { value: 0, label: 'Plant-Based' },
          { value: 1, label: 'Poached Egg' },
        ],
      },
    ],
    presets: [
      {
        id: 'avotoast_poached_brunch',
        label: 'Cafe Brunch + Poached Egg',
        recipe: makeCustomRecipe({
          customAssetId: 'food_avocado_toast',
          presetId: 'avotoast_poached_brunch',
          name: 'Smashed Avocado & Poached Egg Sourdough Toast',
          seed: 6701,
          geometryParams: { toastLevel01: 0.56, poachedEgg: 1 },
          materialPreset: 'velvet_sheen',
          baseColor: '#7ca236',
          accentColor: '#f59e0b',
          colliderStrategy: 'obb',
          massKg: 0.34,
          paddingM: 0.004,
        }),
      },
      {
        id: 'avotoast_plant_based',
        label: 'Heirloom Tomato Vegan',
        recipe: makeCustomRecipe({
          customAssetId: 'food_avocado_toast',
          presetId: 'avotoast_plant_based',
          name: 'Heirloom Tomato & Smashed Avocado Toast',
          seed: 6702,
          geometryParams: { toastLevel01: 0.45, poachedEgg: 0 },
          materialPreset: 'velvet_sheen',
          baseColor: '#7ca236',
          accentColor: '#cf241f',
          colliderStrategy: 'obb',
          massKg: 0.28,
          paddingM: 0.004,
        }),
      },
      {
        id: 'avotoast_dark_artisan',
        label: 'Dark Artisan Crisp',
        recipe: makeCustomRecipe({
          customAssetId: 'food_avocado_toast',
          presetId: 'avotoast_dark_artisan',
          name: 'Dark Artisan Crisp Avocado Toast',
          seed: 6703,
          geometryParams: { toastLevel01: 0.82, poachedEgg: 1 },
          materialPreset: 'velvet_sheen',
          baseColor: '#698a2e',
          accentColor: '#c28644',
          colliderStrategy: 'obb',
          massKg: 0.34,
          paddingM: 0.004,
        }),
      },
    ],
    generate: buildAvocadoToastAsset,
    generateThreeModuleBody: (r) => buildDishCodegenBody('food_avocado_toast', r),
  },
  {
    id: 'food_roasted_harvest_medley',
    shortLabel: 'Roasted Harvest Medley',
    name: 'Autumn Roasted Root & Squash Medley',
    category: 'Food & Bakery',
    description:
      'Glossy enameled cast-iron roasting dish filled with caramelized butternut squash cubes, sweet potato wedges, red onion petals, sweet corn rounds, whole roasted garlic, and rosemary.',
    isMainAssembly: true,
    sliders: [
      {
        key: 'roastLevel01',
        label: 'Oven Caramelization',
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        key: 'enamelFinish',
        label: 'Roaster Enamel',
        min: 0,
        max: 1,
        step: 1,
        options: [
          { value: 0, label: 'Bordeaux Red' },
          { value: 1, label: 'Forest Sage' },
        ],
      },
    ],
    presets: [
      {
        id: 'harvest_bordeaux_roast',
        label: 'Bordeaux Enamel Roast',
        recipe: makeCustomRecipe({
          customAssetId: 'food_roasted_harvest_medley',
          presetId: 'harvest_bordeaux_roast',
          name: 'Autumn Roasted Root & Squash Medley',
          seed: 6801,
          geometryParams: { roastLevel01: 0.58, enamelFinish: 0 },
          materialPreset: 'velvet_sheen',
          baseColor: '#ee9322',
          accentColor: '#8f2424',
          colliderStrategy: 'obb',
          massKg: 2.3,
          paddingM: 0.006,
        }),
      },
      {
        id: 'harvest_sage_roast',
        label: 'Forest Sage Braiser',
        recipe: makeCustomRecipe({
          customAssetId: 'food_roasted_harvest_medley',
          presetId: 'harvest_sage_roast',
          name: 'Forest Sage Enameled Harvest Medley',
          seed: 6802,
          geometryParams: { roastLevel01: 0.42, enamelFinish: 1 },
          materialPreset: 'velvet_sheen',
          baseColor: '#d45b20',
          accentColor: '#29574b',
          colliderStrategy: 'obb',
          massKg: 2.3,
          paddingM: 0.006,
        }),
      },
      {
        id: 'harvest_deep_caramelized',
        label: 'Deep Fire-Roasted Char',
        recipe: makeCustomRecipe({
          customAssetId: 'food_roasted_harvest_medley',
          presetId: 'harvest_deep_caramelized',
          name: 'Deep Caramelized Autumn Root Roast',
          seed: 6803,
          geometryParams: { roastLevel01: 0.85, enamelFinish: 0 },
          materialPreset: 'velvet_sheen',
          baseColor: '#a85a16',
          accentColor: '#8e325c',
          colliderStrategy: 'obb',
          massKg: 2.3,
          paddingM: 0.006,
        }),
      },
    ],
    generate: buildRoastedHarvestMedleyAsset,
    generateThreeModuleBody: (r) => buildDishCodegenBody('food_roasted_harvest_medley', r),
  },
];
