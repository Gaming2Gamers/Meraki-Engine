import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import {
  buildArtisanBagelAsset,
  buildArtisanLoafAsset,
  buildBreadSliceAsset,
} from './breadBuilder';

export const FOOD_BAKERY_ASSET_IDS = [
  'food_bread_slice',
  'food_artisan_loaf',
  'food_artisan_bagel',
] as const;

export type FoodBakeryAssetId = (typeof FOOD_BAKERY_ASSET_IDS)[number];

function buildBreadCodegenBody(kind: FoodBakeryAssetId, recipe: ProceduralRecipe): string {
  const gp = recipe.geometryParams;
  const isBagel = kind === 'food_artisan_bagel';
  const isLoaf = kind === 'food_artisan_loaf';
  const foodCat = isBagel ? 'bagel_half' : isLoaf ? 'whole_loaf' : 'bread_slice';
  const thicknessM = ((gp.thicknessMm ?? (isBagel ? 24 : 18)) / 1000).toFixed(4);

  return `
  // Food & Bakery — ${recipe.name} (${foodCat})
  // Mathematically locked to Countertop Pop-Up Toaster FOOD_SOCKET_BREAD_SLOT_1..N clearance
  const root = new THREE.Group();
  root.name = '${kind}_Root';
  root.userData.foodItem = {
    foodCategory: '${foodCat}',
    fitsToasterWideSlot: true,
    thicknessM: ${thicknessM},
    mountOriginLocalM: [0, 0, 0],
  };

  const crustMat = new THREE.MeshStandardMaterial({ color: 0xb47a3e, roughness: 0.82, metalness: 0.02 });
  const crumbMat = new THREE.MeshStandardMaterial({ color: 0xf2e4c4, roughness: 0.88, metalness: 0.02 });

  ${
    isBagel
      ? `const halfPivot = new THREE.Group();
  halfPivot.name = 'BagelTopHalfPivot';
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.0345, 0.0205, 14, 28), crustMat);
  torus.rotation.x = -Math.PI / 2;
  torus.position.y = 0.021;
  halfPivot.add(torus);
  root.add(halfPivot);`
      : isLoaf
        ? `const board = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.022, 0.22), new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 0.56 }));
  board.position.y = 0.011;
  const loaf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.114, 0.116), crustMat);
  loaf.position.set(-0.04, 0.079, -0.015);
  const knifePivot = new THREE.Group();
  knifePivot.name = 'BreadKnifePivot';
  knifePivot.position.set(0.01, 0.03, 0.078);
  root.add(board, loaf, knifePivot);`
        : `const slicePivot = new THREE.Group();
  slicePivot.name = 'BreadSlicePivot';
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.118, ${thicknessM}), crustMat);
  body.position.y = 0.059;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.106, 0.108), crumbMat);
  face.position.set(0, 0.059, ${Number(thicknessM) * 0.5 + 0.0005});
  slicePivot.add(body, face);
  root.add(slicePivot);`
  }

  return root;
`;
}

export const FOOD_BAKERY_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  {
    id: 'food_bread_slice',
    shortLabel: 'Bread Slice & Toast',
    name: 'Toaster-Ready Bread Slice & Toast',
    category: 'Food & Bakery',
    description:
      '1:1 real-world bread slice (11.6 × 11.8 × 1.8 cm) engineered to drop directly into Countertop Toaster FOOD_SOCKET_BREAD_SLOT_1..4, featuring live Maillard browning, melting butter pat, strawberry jam, and interactive bites.',
    isMainAssembly: true,
    sliders: [
      {
        key: 'breadStyle',
        label: 'Bread Style',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'White' },
          { value: 1, label: 'Sourdough' },
          { value: 2, label: 'Multigrain' },
        ],
      },
      {
        key: 'toastLevel01',
        label: 'Toast Browning',
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        key: 'spreadType',
        label: 'Spread / Topping',
        min: 0,
        max: 3,
        step: 1,
        options: [
          { value: 0, label: 'Plain' },
          { value: 1, label: 'Butter' },
          { value: 2, label: 'Jam' },
          { value: 3, label: 'Schmear' },
        ],
      },
      {
        key: 'butterMelt01',
        label: 'Butter Melt',
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        key: 'thicknessMm',
        label: 'Slice Thickness',
        min: 14,
        max: 28,
        step: 2,
        unit: 'mm',
      },
      {
        key: 'platedFlat',
        label: 'Presentation',
        min: 0,
        max: 1,
        step: 1,
        options: [
          { value: 0, label: 'Toaster Upright' },
          { value: 1, label: 'Plated Flat' },
        ],
      },
    ],
    presets: [
      {
        id: 'bread_slice_fresh_white',
        label: 'Fresh Sandwich Slice',
        recipe: makeCustomRecipe({
          customAssetId: 'food_bread_slice',
          presetId: 'bread_slice_fresh_white',
          name: 'Fresh Classic Pullman Sandwich Slice',
          seed: 6101,
          geometryParams: {
            breadStyle: 0,
            toastLevel01: 0,
            spreadType: 0,
            butterMelt01: 0,
            thicknessMm: 18,
            platedFlat: 0,
            bitesTaken: 0,
          },
          materialPreset: 'velvet_sheen',
          baseColor: '#f6ecd6',
          accentColor: '#c28644',
          colliderStrategy: 'obb',
          massKg: 0.036,
          paddingM: 0.002,
        }),
      },
      {
        id: 'bread_slice_golden_butter',
        label: 'Golden Buttered Toast',
        recipe: makeCustomRecipe({
          customAssetId: 'food_bread_slice',
          presetId: 'bread_slice_golden_butter',
          name: 'Golden Buttered Toast (Melting Pat)',
          seed: 6102,
          geometryParams: {
            breadStyle: 0,
            toastLevel01: 0.62,
            spreadType: 1,
            butterMelt01: 0.72,
            thicknessMm: 18,
            platedFlat: 1,
            bitesTaken: 0,
          },
          materialPreset: 'velvet_sheen',
          baseColor: '#c9883c',
          accentColor: '#fce284',
          colliderStrategy: 'obb',
          massKg: 0.045,
          paddingM: 0.002,
        }),
      },
      {
        id: 'bread_slice_sourdough_jam',
        label: 'Country Sourdough & Jam',
        recipe: makeCustomRecipe({
          customAssetId: 'food_bread_slice',
          presetId: 'bread_slice_sourdough_jam',
          name: 'Toasted Country Sourdough with Strawberry Jam',
          seed: 6103,
          geometryParams: {
            breadStyle: 1,
            toastLevel01: 0.48,
            spreadType: 2,
            butterMelt01: 0.4,
            thicknessMm: 22,
            platedFlat: 0,
            bitesTaken: 0,
          },
          materialPreset: 'velvet_sheen',
          baseColor: '#d9b583',
          accentColor: '#b0162e',
          colliderStrategy: 'obb',
          massKg: 0.052,
          paddingM: 0.002,
        }),
      },
    ],
    generate: buildBreadSliceAsset,
    generateThreeModuleBody: (r) => buildBreadCodegenBody('food_bread_slice', r),
  },
  {
    id: 'food_artisan_loaf',
    shortLabel: 'Artisan Bread Loaf',
    name: 'Artisan Bread Loaf & Slicing Board',
    category: 'Food & Bakery',
    description:
      'Crusty scored sourdough, classic Pullman sandwich, or seeded multigrain loaf on an oiled walnut cutting board with a serrated bread knife and live separating 18 mm toaster-ready slices.',
    isMainAssembly: true,
    sliders: [
      {
        key: 'breadStyle',
        label: 'Loaf Style',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'White' },
          { value: 1, label: 'Sourdough' },
          { value: 2, label: 'Multigrain' },
        ],
      },
      {
        key: 'slicesCut',
        label: 'Fresh Slices Cut',
        min: 0,
        max: 5,
        step: 1,
      },
    ],
    presets: [
      {
        id: 'loaf_country_sourdough',
        label: 'Country Sourdough Boule',
        recipe: makeCustomRecipe({
          customAssetId: 'food_artisan_loaf',
          presetId: 'loaf_country_sourdough',
          name: 'Country Sourdough Loaf on Walnut Board',
          seed: 6201,
          geometryParams: { breadStyle: 1, slicesCut: 2 },
          materialPreset: 'velvet_sheen',
          baseColor: '#985e2c',
          accentColor: '#6b4428',
          colliderStrategy: 'obb',
          massKg: 0.85,
          paddingM: 0.004,
        }),
      },
      {
        id: 'loaf_pullman_classic',
        label: 'Classic Sandwich Loaf',
        recipe: makeCustomRecipe({
          customAssetId: 'food_artisan_loaf',
          presetId: 'loaf_pullman_classic',
          name: 'Classic Pullman Sandwich Loaf (Pre-Sliced)',
          seed: 6202,
          geometryParams: { breadStyle: 0, slicesCut: 4 },
          materialPreset: 'velvet_sheen',
          baseColor: '#c28644',
          accentColor: '#6b4428',
          colliderStrategy: 'obb',
          massKg: 0.72,
          paddingM: 0.004,
        }),
      },
      {
        id: 'loaf_seeded_multigrain',
        label: 'Seeded Multigrain Hearth',
        recipe: makeCustomRecipe({
          customAssetId: 'food_artisan_loaf',
          presetId: 'loaf_seeded_multigrain',
          name: 'Seeded Multigrain Loaf & Serrated Knife',
          seed: 6203,
          geometryParams: { breadStyle: 2, slicesCut: 3 },
          materialPreset: 'velvet_sheen',
          baseColor: '#7a4c26',
          accentColor: '#d2a64c',
          colliderStrategy: 'obb',
          massKg: 0.88,
          paddingM: 0.004,
        }),
      },
    ],
    generate: buildArtisanLoafAsset,
    generateThreeModuleBody: (r) => buildBreadCodegenBody('food_artisan_loaf', r),
  },
  {
    id: 'food_artisan_bagel',
    shortLabel: 'Artisan Bagel',
    name: 'Kettle-Boiled Artisan Bagel (Whole & Toaster-Halved)',
    category: 'Food & Bakery',
    description:
      'Authentic 11 cm NY boiled bagel with Plain, Toasted Sesame, Everything Seasoning, or Cinnamon Raisin crusts; slices open into 24 mm toaster-ready halves built for Bagel Mode with whipped cream cheese.',
    isMainAssembly: true,
    sliders: [
      {
        key: 'bagelTopping',
        label: 'Bagel Crust',
        min: 0,
        max: 3,
        step: 1,
        options: [
          { value: 0, label: 'Plain' },
          { value: 1, label: 'Sesame' },
          { value: 2, label: 'Everything' },
          { value: 3, label: 'Cinnamon' },
        ],
      },
      {
        key: 'bagelHalved',
        label: 'Cut Style',
        min: 0,
        max: 1,
        step: 1,
        options: [
          { value: 0, label: 'Whole' },
          { value: 1, label: 'Halved' },
        ],
      },
      {
        key: 'toastLevel01',
        label: 'Cut-Face Toast',
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        key: 'spreadType',
        label: 'Schmear / Spread',
        min: 0,
        max: 3,
        step: 1,
        options: [
          { value: 0, label: 'Plain' },
          { value: 1, label: 'Butter' },
          { value: 2, label: 'Jam' },
          { value: 3, label: 'Schmear' },
        ],
      },
    ],
    presets: [
      {
        id: 'bagel_everything_schmear',
        label: 'Everything + Cream Cheese',
        recipe: makeCustomRecipe({
          customAssetId: 'food_artisan_bagel',
          presetId: 'bagel_everything_schmear',
          name: 'Toasted Everything Bagel with Cream Cheese',
          seed: 6301,
          geometryParams: { bagelTopping: 2, bagelHalved: 1, toastLevel01: 0.45, spreadType: 3, butterMelt01: 0.5 },
          materialPreset: 'velvet_sheen',
          baseColor: '#ba7e3e',
          accentColor: '#faf6ec',
          colliderStrategy: 'obb',
          massKg: 0.135,
          paddingM: 0.003,
        }),
      },
      {
        id: 'bagel_sesame_whole',
        label: 'Whole Toasted Sesame',
        recipe: makeCustomRecipe({
          customAssetId: 'food_artisan_bagel',
          presetId: 'bagel_sesame_whole',
          name: 'Whole Kettle-Boiled Sesame Bagel',
          seed: 6302,
          geometryParams: { bagelTopping: 1, bagelHalved: 0, toastLevel01: 0.1, spreadType: 0, butterMelt01: 0.2 },
          materialPreset: 'velvet_sheen',
          baseColor: '#c0823e',
          accentColor: '#f2dfba',
          colliderStrategy: 'obb',
          massKg: 0.105,
          paddingM: 0.003,
        }),
      },
      {
        id: 'bagel_cinnamon_butter',
        label: 'Cinnamon Raisin + Butter',
        recipe: makeCustomRecipe({
          customAssetId: 'food_artisan_bagel',
          presetId: 'bagel_cinnamon_butter',
          name: 'Toasted Cinnamon Raisin Bagel with Butter',
          seed: 6303,
          geometryParams: { bagelTopping: 3, bagelHalved: 1, toastLevel01: 0.62, spreadType: 1, butterMelt01: 0.78 },
          materialPreset: 'velvet_sheen',
          baseColor: '#a86634',
          accentColor: '#fce284',
          colliderStrategy: 'obb',
          massKg: 0.125,
          paddingM: 0.003,
        }),
      },
    ],
    generate: buildArtisanBagelAsset,
    generateThreeModuleBody: (r) => buildBreadCodegenBody('food_artisan_bagel', r),
  },
];
