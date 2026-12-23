import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import {
  buildBroomDustpanAsset,
  buildMopBucketAsset,
  buildVacuumCleanerAsset,
} from './housekeepingFloorBuilders';
import {
  buildCleaningCaddyAsset,
  buildIronBoardAsset,
  buildLaundryTrashAsset,
} from './housekeepingCareBuilders';

export const HOUSEKEEPING_ASSET_IDS = [
  'hk_vacuum_cleaner_v1',
  'hk_mop_bucket_v1',
  'hk_broom_dustpan_v1',
  'hk_iron_board_v1',
  'hk_cleaning_caddy_v1',
  'hk_laundry_trash_v1',
] as const;

export const HOUSEKEEPING_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  {
    id: 'hk_vacuum_cleaner_v1',
    shortLabel: 'Vacuum Cleaner',
    name: 'Vacuum Cleaner Studio',
    category: 'Housekeeping & Cleaning',
    description:
      'Procedural floor-care vacuum studio across 3 real-world archetypes: Upright Cyclone Vacuum (transparent dust bin, spinning helical beater brushroll, HEPA cartridge, flex hose & cord wrap), Cordless Stick Vacuum with wall/floor dock, and Robotic Disc LiDAR Vacuum with spinning 3-arm side brushes and charging home base.',
    generate: buildVacuumCleanerAsset,
    generateThreeModuleBody: () => `
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.22), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35 }));
  base.position.y = 0.04;
  root.add(base);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 20), new THREE.MeshPhysicalMaterial({ color: '#14b8a6', roughness: 0.28, clearcoat: 0.5 }));
  body.position.set(0, 0.45, -0.04);
  root.add(body);
  const update = () => {};`,
    presets: [
      {
        id: 'hk_vac_upright_cyclone',
        label: 'Upright Cyclone Vacuum',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_vacuum_cleaner_v1',
          presetId: 'hk_vac_upright_cyclone',
          name: 'Upright Cyclone Vacuum',
          seed: 9201,
          geometryParams: { archetype: 0, powerOn: 1 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#1e293b',
          accentColor: '#14b8a6',
          roughness: 0.32,
          metalness: 0.16,
          colliderStrategy: 'convex_hull',
          massKg: 6.8,
          foleyProfile: 'metal_clang',
          baseFreqHz: 260,
        }),
      },
      {
        id: 'hk_vac_cordless_stick',
        label: 'Cordless Stick Vacuum',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_vacuum_cleaner_v1',
          presetId: 'hk_vac_cordless_stick',
          name: 'Cordless Stick Vacuum',
          seed: 9202,
          geometryParams: { archetype: 1, powerOn: 1 },
          materialPreset: 'brushed_metal',
          baseColor: '#27303f',
          accentColor: '#7c3aed',
          roughness: 0.26,
          metalness: 0.42,
          colliderStrategy: 'convex_hull',
          massKg: 2.7,
          foleyProfile: 'metal_clang',
          baseFreqHz: 390,
        }),
      },
      {
        id: 'hk_vac_robot_lidar',
        label: 'Robotic LiDAR Vacuum',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_vacuum_cleaner_v1',
          presetId: 'hk_vac_robot_lidar',
          name: 'Robotic LiDAR Vacuum',
          seed: 9203,
          geometryParams: { archetype: 2, powerOn: 1 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#171c26',
          accentColor: '#0ea5e9',
          roughness: 0.24,
          metalness: 0.28,
          colliderStrategy: 'obb',
          massKg: 3.4,
          foleyProfile: 'metal_clang',
          baseFreqHz: 320,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Vacuum Type',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Upright Cyclone' },
          { value: 1, label: 'Cordless Stick' },
          { value: 2, label: 'Robotic LiDAR' },
        ],
      },
      { key: 'powerOn', label: 'Motor & Brushes Active', min: 0, max: 1, step: 1 },
    ],
  },
  {
    id: 'hk_mop_bucket_v1',
    shortLabel: 'Mop & Bucket',
    name: 'Mop & Wringer Bucket Studio',
    category: 'Housekeeping & Cleaning',
    description:
      'Thick-walled hollow mop buckets and wet floor mops across 3 archetypes: Commercial Janitor Wringer Bucket on 4 casters with side-press lever & cotton loop mop, Foot-Pedal Spin-Mop with stainless centrifuge basket, and Refillable Flat Microfiber Spray Mop.',
    generate: buildMopBucketAsset,
    generateThreeModuleBody: () => `
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.32, 24), new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.36 }));
  tub.position.y = 0.21;
  root.add(tub);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.36, 12), new THREE.MeshStandardMaterial({ color: '#b88954', roughness: 0.56 }));
  handle.position.set(0.05, 0.72, 0.04);
  root.add(handle);
  const update = () => {};`,
    presets: [
      {
        id: 'hk_mop_janitor_wringer',
        label: 'Janitor Wringer & Cotton Mop',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_mop_bucket_v1',
          presetId: 'hk_mop_janitor_wringer',
          name: 'Janitor Wringer Bucket & Mop',
          seed: 9211,
          geometryParams: { archetype: 0, wringPress: 0.25 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#eab308',
          accentColor: '#0f766e',
          roughness: 0.36,
          metalness: 0.06,
          colliderStrategy: 'convex_hull',
          massKg: 9.4,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 185,
        }),
      },
      {
        id: 'hk_mop_spin_centrifuge',
        label: 'Spin-Mop & Centrifuge Bucket',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_mop_bucket_v1',
          presetId: 'hk_mop_spin_centrifuge',
          name: 'Spin-Mop & Centrifuge Bucket',
          seed: 9212,
          geometryParams: { archetype: 1, wringPress: 0.45 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#334155',
          accentColor: '#ef4444',
          roughness: 0.34,
          metalness: 0.12,
          colliderStrategy: 'convex_hull',
          massKg: 6.2,
          foleyProfile: 'metal_clang',
          baseFreqHz: 240,
        }),
      },
      {
        id: 'hk_mop_flat_spray',
        label: 'Refillable Flat Spray Mop',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_mop_bucket_v1',
          presetId: 'hk_mop_flat_spray',
          name: 'Flat Microfiber Spray Mop',
          seed: 9213,
          geometryParams: { archetype: 2, wringPress: 0.2 },
          materialPreset: 'brushed_metal',
          baseColor: '#cbd5e1',
          accentColor: '#0ea5e9',
          roughness: 0.26,
          metalness: 0.55,
          colliderStrategy: 'obb',
          massKg: 1.45,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 420,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Mop System',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Wringer Bucket' },
          { value: 1, label: 'Spin-Mop Bucket' },
          { value: 2, label: 'Flat Spray Mop' },
        ],
      },
      { key: 'wringPress', label: 'Wringer / Spin Speed', min: 0, max: 1, step: 0.05 },
    ],
  },
  {
    id: 'hk_broom_dustpan_v1',
    shortLabel: 'Broom & Dustpan',
    name: 'Broom, Dustpan & Brush Studio',
    category: 'Housekeeping & Cleaning',
    description:
      'Instanced-bristle sweeping tools across 3 archetypes: Angle Broom with Clip-On Upright Dustpan & rubber seal lip, Heavy 60cm Hardwood Push Shop Broom with twin diagonal steel braces, and Nested Countertop Hand Whisk & Silicone-Lip Dustpan.',
    generate: buildBroomDustpanAsset,
    generateThreeModuleBody: () => `
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1.25, 12), new THREE.MeshStandardMaterial({ color: '#b98952', roughness: 0.48 }));
  pole.position.y = 0.78;
  root.add(pole);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.16, 0.045), new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.36 }));
  head.position.y = 0.08;
  root.add(head);
  const update = () => {};`,
    presets: [
      {
        id: 'hk_broom_angle_clip',
        label: 'Angle Broom & Clip Dustpan',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_broom_dustpan_v1',
          presetId: 'hk_broom_angle_clip',
          name: 'Angle Broom & Clip-On Dustpan',
          seed: 9221,
          geometryParams: { archetype: 0 },
          materialPreset: 'carbon_kintsugi',
          baseColor: '#b98952',
          accentColor: '#0d9488',
          roughness: 0.44,
          metalness: 0.12,
          colliderStrategy: 'convex_hull',
          massKg: 1.35,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 340,
        }),
      },
      {
        id: 'hk_broom_push_shop',
        label: '60cm Push Shop Broom',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_broom_dustpan_v1',
          presetId: 'hk_broom_push_shop',
          name: 'Heavy Push Shop Broom',
          seed: 9222,
          geometryParams: { archetype: 1 },
          materialPreset: 'carbon_kintsugi',
          baseColor: '#9f6d3d',
          accentColor: '#475569',
          roughness: 0.56,
          metalness: 0.08,
          colliderStrategy: 'convex_hull',
          massKg: 2.1,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 250,
        }),
      },
      {
        id: 'hk_broom_hand_whisk',
        label: 'Hand Whisk & Counter Pan',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_broom_dustpan_v1',
          presetId: 'hk_broom_hand_whisk',
          name: 'Hand Whisk & Counter Dustpan',
          seed: 9223,
          geometryParams: { archetype: 2 },
          materialPreset: 'carbon_kintsugi',
          baseColor: '#c49860',
          accentColor: '#0ea5e9',
          roughness: 0.48,
          metalness: 0.05,
          colliderStrategy: 'obb',
          massKg: 0.42,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 460,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Broom Style',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Angle & Dustpan' },
          { value: 1, label: 'Push Shop Broom' },
          { value: 2, label: 'Hand Whisk Set' },
        ],
      },
      {
        key: 'unscrewHandle',
        label: 'Unscrew Handle (ACME)',
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
  },
  {
    id: 'hk_iron_board_v1',
    shortLabel: 'Iron & Board',
    name: 'Steam Iron & Ironing Board Studio',
    category: 'Housekeeping & Cleaning',
    description:
      'Garment-care studio across 3 archetypes: Folding X-Leg Ironing Board with quilted stitched cover, wire rest cradle & docked Steam Iron, Hero Standalone Steam Iron revealing its internal copper heating coil on explode, and Wheeled Upright Garment Steamer with hanger & braided steam hose.',
    generate: buildIronBoardAsset,
    generateThreeModuleBody: () => `
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.37), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85 }));
  board.position.y = 0.86;
  root.add(board);
  const update = () => {};`,
    presets: [
      {
        id: 'hk_iron_full_board',
        label: 'Steam Iron & Folding Board',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_iron_board_v1',
          presetId: 'hk_iron_full_board',
          name: 'Steam Iron & Folding Ironing Board',
          seed: 9231,
          geometryParams: { archetype: 0, boardHeightM: 0.86 },
          materialPreset: 'velvet_sheen',
          baseColor: '#e2e8f0',
          accentColor: '#0d9488',
          roughness: 0.72,
          metalness: 0.25,
          colliderStrategy: 'convex_hull',
          massKg: 7.4,
          foleyProfile: 'metal_clang',
          baseFreqHz: 220,
        }),
      },
      {
        id: 'hk_iron_standalone',
        label: 'Standalone Steam Iron',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_iron_board_v1',
          presetId: 'hk_iron_standalone',
          name: 'Ceramic-Soleplate Steam Iron',
          seed: 9232,
          geometryParams: { archetype: 1, boardHeightM: 0.86 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#f8fafc',
          accentColor: '#0284c7',
          roughness: 0.22,
          metalness: 0.35,
          colliderStrategy: 'obb',
          massKg: 1.55,
          foleyProfile: 'metal_clang',
          baseFreqHz: 480,
        }),
      },
      {
        id: 'hk_iron_garment_steamer',
        label: 'Upright Garment Steamer',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_iron_board_v1',
          presetId: 'hk_iron_garment_steamer',
          name: 'Upright Garment Steamer',
          seed: 9233,
          geometryParams: { archetype: 2, boardHeightM: 0.86 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#f8fafc',
          accentColor: '#6366f1',
          roughness: 0.28,
          metalness: 0.28,
          colliderStrategy: 'convex_hull',
          massKg: 4.8,
          foleyProfile: 'metal_clang',
          baseFreqHz: 280,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Garment Care Type',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Iron & Board' },
          { value: 1, label: 'Steam Iron' },
          { value: 2, label: 'Upright Steamer' },
        ],
      },
      { key: 'boardHeightM', label: 'Board Height (m)', min: 0.72, max: 0.96, step: 0.02 },
    ],
  },
  {
    id: 'hk_cleaning_caddy_v1',
    shortLabel: 'Cleaning Caddy',
    name: 'Cleaning Caddy, Spray & Squeegee Kit',
    category: 'Housekeeping & Cleaning',
    description:
      'Handheld surface-care essentials across 3 archetypes: Divided Housekeeping Caddy Tote loaded with translucent trigger spray bottle, dual-layer cellulose/scour sponge, folded microfiber towels & window squeegee; Hero Spray Bottle & Microfiber; and Brass Window Squeegee + Beechwood Scrub Brush.',
    generate: buildCleaningCaddyAsset,
    generateThreeModuleBody: () => `
  const tote = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.24), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.44 }));
  tote.position.y = 0.07;
  root.add(tote);
  const update = () => {};`,
    presets: [
      {
        id: 'hk_caddy_complete',
        label: 'All-Purpose Cleaning Caddy',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_cleaning_caddy_v1',
          presetId: 'hk_caddy_complete',
          name: 'All-Purpose Cleaning Caddy Tote',
          seed: 9241,
          geometryParams: { archetype: 0 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#334155',
          accentColor: '#14b8a6',
          roughness: 0.42,
          metalness: 0.08,
          colliderStrategy: 'compound_boxes',
          massKg: 2.35,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 310,
        }),
      },
      {
        id: 'hk_caddy_spray_cloth',
        label: 'Trigger Spray & Microfiber',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_cleaning_caddy_v1',
          presetId: 'hk_caddy_spray_cloth',
          name: 'Trigger Spray Bottle & Microfiber',
          seed: 9242,
          geometryParams: { archetype: 1 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#bae6fd',
          accentColor: '#0ea5e9',
          roughness: 0.24,
          metalness: 0.05,
          colliderStrategy: 'obb',
          massKg: 0.92,
          foleyProfile: 'glass_clink',
          baseFreqHz: 510,
        }),
      },
      {
        id: 'hk_caddy_squeegee_brush',
        label: 'Brass Squeegee & Scrub Brush',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_cleaning_caddy_v1',
          presetId: 'hk_caddy_squeegee_brush',
          name: 'Brass Window Squeegee & Brush',
          seed: 9243,
          geometryParams: { archetype: 2 },
          materialPreset: 'brushed_metal',
          baseColor: '#d4a648',
          accentColor: '#171b22',
          roughness: 0.28,
          metalness: 0.72,
          colliderStrategy: 'obb',
          massKg: 0.58,
          foleyProfile: 'metal_clang',
          baseFreqHz: 620,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Kit Variant',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Full Caddy Tote' },
          { value: 1, label: 'Spray & Cloth' },
          { value: 2, label: 'Squeegee & Brush' },
        ],
      },
    ],
  },
  {
    id: 'hk_laundry_trash_v1',
    shortLabel: 'Trash & Hamper',
    name: 'Step Trash Bin & Laundry Hamper Studio',
    category: 'Housekeeping & Cleaning',
    description:
      'Hollow household waste & linen vessels across 3 archetypes: Brushed Stainless Step Trash Bin with foot pedal, animated soft-close domed lid & lift-out inner pail; Woven Ventilated Laundry Hamper stacked with folded bath towels; and Dual-Compartment Trash & Recycling Sort Station.',
    generate: buildLaundryTrashAsset,
    generateThreeModuleBody: () => `
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.62, 24), new THREE.MeshStandardMaterial({ color: '#d4dce6', roughness: 0.24, metalness: 0.88 }));
  bin.position.y = 0.31;
  root.add(bin);
  const update = () => {};`,
    presets: [
      {
        id: 'hk_trash_stainless_step',
        label: 'Stainless Step Trash Bin',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_laundry_trash_v1',
          presetId: 'hk_trash_stainless_step',
          name: 'Stainless Step Trash Bin (45L)',
          seed: 9251,
          geometryParams: { archetype: 0, lidOpen: 0.2 },
          materialPreset: 'brushed_metal',
          baseColor: '#d4dce6',
          accentColor: '#1b2029',
          roughness: 0.24,
          metalness: 0.88,
          colliderStrategy: 'obb',
          massKg: 5.2,
          foleyProfile: 'metal_clang',
          baseFreqHz: 195,
        }),
      },
      {
        id: 'hk_hamper_woven_towels',
        label: 'Woven Laundry Hamper & Towels',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_laundry_trash_v1',
          presetId: 'hk_hamper_woven_towels',
          name: 'Woven Laundry Hamper & Towels',
          seed: 9252,
          geometryParams: { archetype: 1, lidOpen: 0.0 },
          materialPreset: 'velvet_sheen',
          baseColor: '#c9a678',
          accentColor: '#0d9488',
          roughness: 0.86,
          metalness: 0.02,
          colliderStrategy: 'obb',
          massKg: 3.1,
          foleyProfile: 'soft_cloth',
          baseFreqHz: 160,
        }),
      },
      {
        id: 'hk_trash_dual_recycle',
        label: 'Dual Recycling Sort Station',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_laundry_trash_v1',
          presetId: 'hk_trash_dual_recycle',
          name: 'Dual Trash & Recycling Station',
          seed: 9253,
          geometryParams: { archetype: 2, lidOpen: 0.35 },
          materialPreset: 'brushed_metal',
          baseColor: '#cbd5e1',
          accentColor: '#0284c7',
          roughness: 0.28,
          metalness: 0.72,
          colliderStrategy: 'compound_boxes',
          massKg: 8.6,
          foleyProfile: 'metal_clang',
          baseFreqHz: 175,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Vessel Type',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Step Trash Bin' },
          { value: 1, label: 'Laundry Hamper' },
          { value: 2, label: 'Dual Recycling' },
        ],
      },
      { key: 'lidOpen', label: 'Pedal / Lid Open', min: 0, max: 1, step: 0.05 },
    ],
  },
];
