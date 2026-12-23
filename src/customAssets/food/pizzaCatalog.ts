import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildArtisanPizzaStudioAsset } from './pizzaBuilder';
import { computeCowToCheeseYield, computeTomatoSauceYield } from './pizzaMath';

export const PIZZA_MAIN_ASSET_ID = 'food_artisan_pizza_v1' as const;

export const PIZZA_SUBPART_ASSET_IDS = [
  'pizza_cow_cheese_vat',
  'pizza_tomato_sauce_mill',
] as const;

function buildPizzaStandaloneCodegen(recipe: ProceduralRecipe): string {
  const tom = computeTomatoSauceYield('san_marzano', 'simmered_marinara', 12);
  const cow = computeCowToCheeseYield('holstein', 'fior_di_latte', 12);
  return `
  // Food & Bakery — ${recipe.name} (Farm-to-Zaa Deterministic Recipe)
  // 1 Tomato (${tom.cultivar.label}, ${tom.cultivar.singleTomatoMassG}g) -> ${tom.saucePerSingleTomatoG}g (${tom.saucePerSingleTomatoMl} mL) sauce (${tom.slicesCoveredByOneTomato}/8 slices)
  // 1 Cow (${cow.breed.label}, ${cow.breed.butterfatPct}% fat) -> ${cow.milkLitersForOnePizza} L milk per 12" pizza (${cow.pizzasPerCowPerDay} pizzas/cow/day)
  const root = new THREE.Group();
  root.name = '${recipe.customAssetId ?? 'food_artisan_pizza_v1'}_Root';

  const peel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.175, 0.012, 32),
    new THREE.MeshStandardMaterial({ color: 0xa67344, roughness: 0.64 }),
  );
  peel.position.y = 0.006;

  const crust = new THREE.Mesh(
    new THREE.TorusGeometry(0.141, 0.012, 12, 36),
    new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.72 }),
  );
  crust.rotation.x = Math.PI / 2;
  crust.position.y = 0.022;

  const sauce = new THREE.Mesh(
    new THREE.CylinderGeometry(0.132, 0.132, 0.004, 32),
    new THREE.MeshPhysicalMaterial({ color: 0xb91e18, roughness: 0.28, clearcoat: 0.6 }),
  );
  sauce.position.y = 0.018;

  root.add(peel, crust, sauce);
  return root;
`;
}

export const ARTISAN_PIZZA_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: PIZZA_MAIN_ASSET_ID,
  shortLabel: 'Artisan Pizza (Farm-to-Zaa)',
  name: 'Artisan Wood-Fired Pizza & Farm-to-Zaa Process Studio',
  category: 'Food & Bakery',
  description:
    'Complete Farm-to-Zaa culinary supply chain & 450°C leopard-spotted artisan pizza: step from Dairy Cow Milk → Rennet Curd → Pasta-Filata Mozzarella and Vine Tomato → Passaverdure Mill → Exact 1-Tomato Sauce Coverage Arc, to Tipo 00 dough stretch and hot cheese-pulling slices.',
  isMainAssembly: true,
  sliders: [
    {
      key: 'processStage',
      label: 'Farm-to-Zaa Stage',
      min: 0,
      max: 5,
      step: 1,
      options: [
        { value: 0, label: '1. Cow → Cheese' },
        { value: 1, label: '2. Tomato → Sauce' },
        { value: 2, label: '3. Dough Stretch' },
        { value: 3, label: '4. Sauce & Top' },
        { value: 4, label: '5. Baked Zaa' },
        { value: 5, label: '6. Full Pipeline' },
      ],
    },
    {
      key: 'tomatoCultivar',
      label: 'Tomato Sauce Option',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'San Marzano (95g)' },
        { value: 1, label: 'Roma Paste (112g)' },
        { value: 2, label: 'Beefsteak (245g)' },
        { value: 3, label: 'Sweet Cherry (18g)' },
      ],
    },
    {
      key: 'cowBreed',
      label: 'Cow Dairy Breed',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Holstein (3.8%)' },
        { value: 1, label: 'Jersey (5.2%)' },
        { value: 2, label: 'Highland (4.3%)' },
        { value: 3, label: 'Hereford (4.0%)' },
      ],
    },
    {
      key: 'toppingStyle',
      label: 'Zaa Style',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Margherita DOP' },
        { value: 1, label: 'Cup Pepperoni' },
        { value: 2, label: 'Garden Veggie' },
        { value: 3, label: '4-Cheese Bianca' },
      ],
    },
    {
      key: 'showOneTomatoGauge',
      label: '1-Tomato Sauce Gauge',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Normal Sauce' },
        { value: 1, label: 'Show 1-Tomato Arc' },
      ],
    },
    {
      key: 'bakeLevel',
      label: '450°C Deck Bake',
      min: 0.1,
      max: 1,
      step: 0.05,
    },
  ],
  presets: [
    {
      id: 'pizza_margherita_wood_fired',
      label: 'Wood-Fired Margherita Zaa',
      recipe: makeCustomRecipe({
        customAssetId: PIZZA_MAIN_ASSET_ID,
        presetId: 'pizza_margherita_wood_fired',
        name: '12" Wood-Fired Margherita DOP Zaa',
        seed: 7451,
        baseColor: '#c98a4b',
        accentColor: '#fcf8ec',
        roughness: 0.52,
        metalness: 0.04,
        colliderStrategy: 'convex_hull',
        massKg: 0.92,
        geometryParams: {
          processStage: 4,
          tomatoCultivar: 0,
          cowBreed: 0,
          toppingStyle: 0,
          pizzaDiameterIn: 12,
          bakeLevel: 0.78,
          showOneTomatoGauge: 0,
          pullFirstSlice: 1,
        },
      }),
    },
    {
      id: 'pizza_full_farm_to_zaa_bench',
      label: 'Farm-to-Zaa Full Pipeline',
      recipe: makeCustomRecipe({
        customAssetId: PIZZA_MAIN_ASSET_ID,
        presetId: 'pizza_full_farm_to_zaa_bench',
        name: 'Complete Farm-to-Zaa Culinary Pipeline Bench',
        seed: 7452,
        baseColor: '#b97c45',
        accentColor: '#fbf1d4',
        roughness: 0.48,
        metalness: 0.18,
        colliderStrategy: 'convex_hull',
        massKg: 4.85,
        geometryParams: {
          processStage: 5,
          tomatoCultivar: 0,
          cowBreed: 1,
          toppingStyle: 0,
          pizzaDiameterIn: 12,
          bakeLevel: 0.8,
          showOneTomatoGauge: 1,
          pullFirstSlice: 1,
        },
      }),
    },
    {
      id: 'pizza_ny_cup_char_pepperoni',
      label: 'Cup-and-Char Pepperoni',
      recipe: makeCustomRecipe({
        customAssetId: PIZZA_MAIN_ASSET_ID,
        presetId: 'pizza_ny_cup_char_pepperoni',
        name: '16" NY Cup-and-Char Crispy Pepperoni Zaa',
        seed: 7453,
        baseColor: '#bf7c3e',
        accentColor: '#f6ebd2',
        roughness: 0.46,
        metalness: 0.04,
        colliderStrategy: 'convex_hull',
        massKg: 1.38,
        geometryParams: {
          processStage: 4,
          tomatoCultivar: 1,
          cowBreed: 0,
          toppingStyle: 1,
          pizzaDiameterIn: 16,
          bakeLevel: 0.86,
          showOneTomatoGauge: 0,
          pullFirstSlice: 1,
        },
      }),
    },
    {
      id: 'pizza_one_tomato_sauce_lab',
      label: '1-Tomato Sauce Coverage',
      recipe: makeCustomRecipe({
        customAssetId: PIZZA_MAIN_ASSET_ID,
        presetId: 'pizza_one_tomato_sauce_lab',
        name: '1-Tomato Sauce Yield & Dough Coverage Gauge',
        seed: 7454,
        baseColor: '#e8dcc2',
        accentColor: '#fbbf24',
        roughness: 0.5,
        metalness: 0.05,
        colliderStrategy: 'convex_hull',
        massKg: 0.95,
        geometryParams: {
          processStage: 3,
          tomatoCultivar: 0,
          cowBreed: 1,
          toppingStyle: 0,
          pizzaDiameterIn: 12,
          bakeLevel: 0.1,
          showOneTomatoGauge: 1,
          pullFirstSlice: 0,
        },
      }),
    },
  ],
  generate: (r, m, sw) => buildArtisanPizzaStudioAsset(r, m, sw, { mode: 'full_pizza_studio' }),
  generateThreeModuleBody: buildPizzaStandaloneCodegen,
};

export const PIZZA_SUBPART_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  {
    id: 'pizza_cow_cheese_vat',
    shortLabel: 'Mozzarella Cheese Kettle',
    name: 'Pasta-Filata Mozzarella & Dairy Cow Milk Kettle',
    category: 'Food & Bakery',
    description:
      'Brushed dairy milk can, hammered copper chymosin-rennet curd kettle with sweet whey bath, 82°C wooden pasta-filata stretching paddle pulling elastic mozzarella ribbons, and drained fior di latte balls.',
    isMainAssembly: false,
    sliders: [
      {
        key: 'cowBreed',
        label: 'Cow Dairy Breed',
        min: 0,
        max: 3,
        step: 1,
        options: [
          { value: 0, label: 'Holstein (3.8%)' },
          { value: 1, label: 'Jersey (5.2%)' },
          { value: 2, label: 'Highland (4.3%)' },
          { value: 3, label: 'Hereford (4.0%)' },
        ],
      },
      {
        key: 'mozzarellaStyle',
        label: 'Cheese Moisture',
        min: 0,
        max: 1,
        step: 1,
        options: [
          { value: 0, label: 'Fior di Latte (52%)' },
          { value: 1, label: 'Low-Moisture NY (46%)' },
        ],
      },
    ],
    presets: [
      {
        id: 'cow_cheese_holstein_fior',
        label: 'Holstein Fior di Latte',
        recipe: makeCustomRecipe({
          customAssetId: 'pizza_cow_cheese_vat',
          presetId: 'cow_cheese_holstein_fior',
          name: 'Holstein 3.8% Milk → Fior di Latte Kettle',
          seed: 7461,
          baseColor: '#c86d3b',
          accentColor: '#fcf8ec',
          roughness: 0.3,
          metalness: 0.65,
          colliderStrategy: 'convex_hull',
        massKg: 2.85,
          geometryParams: { cowBreed: 0, mozzarellaStyle: 0 },
        }),
      },
      {
        id: 'cow_cheese_jersey_gold',
        label: 'Jersey 5.2% Rich Curd',
        recipe: makeCustomRecipe({
          customAssetId: 'pizza_cow_cheese_vat',
          presetId: 'cow_cheese_jersey_gold',
          name: 'Jersey 5.2% Butterfat Milk → Golden Mozzarella Kettle',
          seed: 7462,
          baseColor: '#c86d3b',
          accentColor: '#fbf1d4',
          roughness: 0.3,
          metalness: 0.65,
          colliderStrategy: 'convex_hull',
        massKg: 2.85,
          geometryParams: { cowBreed: 1, mozzarellaStyle: 0 },
        }),
      },
    ],
    generate: (r, m, sw) => buildArtisanPizzaStudioAsset(r, m, sw, { mode: 'cow_cheese_vat_only' }),
    generateThreeModuleBody: buildPizzaStandaloneCodegen,
  },
  {
    id: 'pizza_tomato_sauce_mill',
    shortLabel: 'Passaverdure Sauce Mill',
    name: 'Passaverdure Tomato Sauce Mill & 1-Tomato Yield Beaker',
    category: 'Food & Bakery',
    description:
      'Rotary stainless Passaverdure tomato food mill separating tough skins & bitter seeds, whole + cross-section cultivar tomatoes, and a graduated glass beaker comparing 1 single tomato’s exact sauce yield against a 1-pizza target collar.',
    isMainAssembly: false,
    sliders: [
      {
        key: 'tomatoCultivar',
        label: 'Tomato Sauce Option',
        min: 0,
        max: 3,
        step: 1,
        options: [
          { value: 0, label: 'San Marzano (95g)' },
          { value: 1, label: 'Roma Paste (112g)' },
          { value: 2, label: 'Beefsteak (245g)' },
          { value: 3, label: 'Sweet Cherry (18g)' },
        ],
      },
    ],
    presets: [
      {
        id: 'tomato_mill_san_marzano',
        label: 'San Marzano DOP (95g)',
        recipe: makeCustomRecipe({
          customAssetId: 'pizza_tomato_sauce_mill',
          presetId: 'tomato_mill_san_marzano',
          name: 'San Marzano DOP 1-Tomato Sauce Yield Mill',
          seed: 7471,
          baseColor: '#dbe2ea',
          accentColor: '#d4a448',
          roughness: 0.25,
          metalness: 0.72,
          colliderStrategy: 'convex_hull',
        massKg: 1.45,
          geometryParams: { tomatoCultivar: 0 },
        }),
      },
      {
        id: 'tomato_mill_beefsteak',
        label: 'Heirloom Beefsteak (245g)',
        recipe: makeCustomRecipe({
          customAssetId: 'pizza_tomato_sauce_mill',
          presetId: 'tomato_mill_beefsteak',
          name: 'Heirloom Beefsteak (1 Tomato > 1 Full Pizza!) Mill',
          seed: 7472,
          baseColor: '#dbe2ea',
          accentColor: '#d4a448',
          roughness: 0.25,
          metalness: 0.72,
          colliderStrategy: 'convex_hull',
        massKg: 1.65,
          geometryParams: { tomatoCultivar: 2 },
        }),
      },
    ],
    generate: (r, m, sw) => buildArtisanPizzaStudioAsset(r, m, sw, { mode: 'tomato_sauce_mill_only' }),
    generateThreeModuleBody: buildPizzaStandaloneCodegen,
  },
];
