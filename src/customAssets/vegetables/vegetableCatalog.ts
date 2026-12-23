import * as THREE from 'three';
import { CustomParametricAssetDefinition } from '../types';
import { makeCustomRecipe } from '../recipeHelper';
import { VrmAnchor } from '../../types/recipe';
import { VegArchetypeId } from './vegetableSculptors';
import { buildPlantedVegetable } from './vegetablePlantBuilder';
import {
  getHarvestUnitYield,
  getVegetableHabitatProfile,
  getVegetableKcal,
  VegetableFoodBasketState,
  VegetableHarvestSim,
} from './vegetableGrowthEngine';
import { VegSkinPattern } from './vegetableTextures';

const harvestBasketStore = new Map<string, VegetableFoodBasketState>();

export function resetVegetableHarvestBaskets(): void {
  harvestBasketStore.clear();
}

interface CultivarPresetSpec {
  id: string;
  label: string;
  primaryHex: string;
  secondaryHex: string;
  crownHex?: string;
  leafHex: string;
  leafSecondaryHex?: string;
  stemHex?: string;
  detailVar?: number;
  ripeness?: number;
}

interface VegetableBlueprint {
  id: string;
  shortLabel: string;
  name: string;
  subGroup: string;
  description: string;
  archetype: VegArchetypeId;
  subType: string;
  skinPattern: VegSkinPattern;
  roughness: number;
  clearcoat: number;
  lengthM: number;
  radiusM: number;
  lobeCount?: number;
  lobeDepth?: number;
  bendAmount?: number;
  massKg: number;
  seed: number;
  cultivars: CultivarPresetSpec[];
}

const VEGETABLE_BLUEPRINTS: VegetableBlueprint[] = [
  // ======================== 1. ROOT & TUBER VEGETABLES (11) ========================
  {
    id: 'veg_carrot',
    shortLabel: 'Carrot',
    name: 'Procedural Garden Carrot & Feathery Greens',
    subGroup: 'Root Vegetable',
    description: 'Tapered ringed taproot with natural organic bend, lenticel skin texture, and lacy feathery carrot greens.',
    archetype: 'taproot',
    subType: 'carrot',
    skinPattern: 'root_rings',
    roughness: 0.62,
    clearcoat: 0.14,
    lengthM: 0.21,
    radiusM: 0.028,
    bendAmount: 0.022,
    massKg: 0.14,
    seed: 9001,
    cultivars: [
      { id: 'nantes_orange', label: 'Nantes Orange', primaryHex: '#ea6c1e', secondaryHex: '#b84610', crownHex: '#4f7a2c', leafHex: '#377d2d', stemHex: '#4d8734' },
      { id: 'purple_haze', label: 'Purple Haze Heirloom', primaryHex: '#682552', secondaryHex: '#3f1533', crownHex: '#44682a', leafHex: '#34742a', stemHex: '#4b7a34' },
      { id: 'yellow_solar', label: 'Solar Yellow Bunch', primaryHex: '#e6b82e', secondaryHex: '#ba8918', crownHex: '#568030', leafHex: '#3e8431', stemHex: '#528c38', detailVar: 0.85 },
    ],
  },
  {
    id: 'veg_potato',
    shortLabel: 'Potato',
    name: 'Procedural Russet & Gold Potato Cluster',
    subGroup: 'Root & Tuber',
    description: 'Organic multi-lobed culinary potatoes with earthy netted skin, recessed eye dimples, and subtle natural curvature.',
    archetype: 'tuber',
    subType: 'potato',
    skinPattern: 'potato_earth',
    roughness: 0.84,
    clearcoat: 0.04,
    lengthM: 0.13,
    radiusM: 0.048,
    massKg: 0.45,
    seed: 9002,
    cultivars: [
      { id: 'idaho_russet', label: 'Idaho Russet', primaryHex: '#a37b52', secondaryHex: '#6c4d32', leafHex: '#638038', stemHex: '#7d694c', detailVar: 0.6 },
      { id: 'yukon_gold', label: 'Yukon Gold', primaryHex: '#d4ae6a', secondaryHex: '#9e7c42', leafHex: '#638038', stemHex: '#947e52', detailVar: 0.8 },
      { id: 'red_bliss', label: 'Red Bliss New', primaryHex: '#ad3d36', secondaryHex: '#782622', leafHex: '#5c7c34', stemHex: '#7e483c', detailVar: 0.7 },
    ],
  },
  {
    id: 'veg_sweet_potato',
    shortLabel: 'Sweet Potato',
    name: 'Procedural Fusiform Sweet Potato & Yam',
    subGroup: 'Root & Tuber',
    description: 'Tapered spindle-shaped sweet potato with smooth copper-rose or purple skin and earthy lenticel detail.',
    archetype: 'taproot',
    subType: 'sweet_potato',
    skinPattern: 'root_rings',
    roughness: 0.72,
    clearcoat: 0.08,
    lengthM: 0.22,
    radiusM: 0.044,
    bendAmount: 0.025,
    massKg: 0.36,
    seed: 9003,
    cultivars: [
      { id: 'beauregard_copper', label: 'Beauregard Copper', primaryHex: '#c45d36', secondaryHex: '#8d3a1f', leafHex: '#4b7a2c', stemHex: '#7c4c34' },
      { id: 'stokes_purple', label: 'Stokes Purple', primaryHex: '#6b365e', secondaryHex: '#461e3e', leafHex: '#476e30', stemHex: '#59334f' },
      { id: 'japanese_murasaki', label: 'Japanese Murasaki', primaryHex: '#96344b', secondaryHex: '#682032', leafHex: '#4b7a2c', stemHex: '#6e3440' },
    ],
  },
  {
    id: 'veg_beetroot',
    shortLabel: 'Beetroot',
    name: 'Procedural Heirloom Beetroot & Greens',
    subGroup: 'Root Vegetable',
    description: 'Plump ruby-globe beetroot with tapering taproot tail and ruby-veined broadleaf botanical crown.',
    archetype: 'taproot',
    subType: 'beetroot',
    skinPattern: 'root_rings',
    roughness: 0.68,
    clearcoat: 0.12,
    lengthM: 0.14,
    radiusM: 0.052,
    massKg: 0.28,
    seed: 9004,
    cultivars: [
      { id: 'detroit_dark_red', label: 'Detroit Dark Red', primaryHex: '#7d162f', secondaryHex: '#4b0c1b', crownHex: '#5a1326', leafHex: '#2f6a2d', leafSecondaryHex: '#9c223c', stemHex: '#8c1d38' },
      { id: 'golden_beet', label: 'Burpee Golden Beet', primaryHex: '#e29a24', secondaryHex: '#a86512', crownHex: '#c87e1b', leafHex: '#3c7a2c', leafSecondaryHex: '#e0aa3a', stemHex: '#d49028' },
      { id: 'chioggia_candy', label: 'Chioggia Candy-Stripe', primaryHex: '#c4374a', secondaryHex: '#8a1e2e', crownHex: '#a62a3d', leafHex: '#35722b', leafSecondaryHex: '#c84b5c', stemHex: '#a83344' },
    ],
  },
  {
    id: 'veg_radish',
    shortLabel: 'Radish',
    name: 'Procedural Crisp Garden Radish Bunch',
    subGroup: 'Root Vegetable',
    description: 'Trio of crisp bulbous radishes with white root tips, vivid crimson-rose skins, and fresh leafy greens.',
    archetype: 'taproot',
    subType: 'radish',
    skinPattern: 'root_rings',
    roughness: 0.44,
    clearcoat: 0.32,
    lengthM: 0.095,
    radiusM: 0.030,
    massKg: 0.16,
    seed: 9005,
    cultivars: [
      { id: 'cherry_belle', label: 'Cherry Belle Red', primaryHex: '#d12438', secondaryHex: '#9c1626', crownHex: '#e8d8cc', leafHex: '#3c8532', stemHex: '#52943c' },
      { id: 'french_breakfast', label: 'French Breakfast', primaryHex: '#da3c4a', secondaryHex: '#f0eae0', crownHex: '#b82532', leafHex: '#418a35', stemHex: '#589840' },
      { id: 'watermelon_radish', label: 'Watermelon Heirloom', primaryHex: '#d4dec4', secondaryHex: '#7ca356', crownHex: '#5b8a3b', leafHex: '#3a7f2e', stemHex: '#548e3c' },
    ],
  },
  {
    id: 'veg_daikon',
    shortLabel: 'Daikon Radish',
    name: 'Procedural Japanese Daikon Winter Radish',
    subGroup: 'Root Vegetable',
    description: 'Long cylindrical ivory-white Japanese winter radish with pale celadon shoulder and crisp green leaf rosette.',
    archetype: 'taproot',
    subType: 'daikon',
    skinPattern: 'root_rings',
    roughness: 0.56,
    clearcoat: 0.18,
    lengthM: 0.28,
    radiusM: 0.036,
    bendAmount: 0.015,
    massKg: 0.62,
    seed: 9006,
    cultivars: [
      { id: 'minowase_white', label: 'Minowase White', primaryHex: '#ece9df', secondaryHex: '#cbc5b4', crownHex: '#9dc07a', leafHex: '#3f8430', stemHex: '#639c44' },
      { id: 'korean_mu', label: 'Korean Green-Top Mu', primaryHex: '#e6e4da', secondaryHex: '#c2bea8', crownHex: '#78ab52', leafHex: '#387a2a', stemHex: '#56903c' },
      { id: 'purple_daikon', label: 'Purple Daikon', primaryHex: '#7e3f72', secondaryHex: '#592850', crownHex: '#5f2f58', leafHex: '#3b7a2e', stemHex: '#6a4668' },
    ],
  },
  {
    id: 'veg_turnip',
    shortLabel: 'Turnip',
    name: 'Procedural Purple-Top Globe Turnip',
    subGroup: 'Root Vegetable',
    description: 'Classic bulbous turnip transitioning from creamy ivory base to sun-blushed magenta-violet crown with crisp tops.',
    archetype: 'taproot',
    subType: 'turnip',
    skinPattern: 'root_rings',
    roughness: 0.54,
    clearcoat: 0.22,
    lengthM: 0.14,
    radiusM: 0.052,
    massKg: 0.26,
    seed: 9007,
    cultivars: [
      { id: 'purple_top_globe', label: 'Purple-Top White Globe', primaryHex: '#ebe5d5', secondaryHex: '#c8bea8', crownHex: '#8d2f74', leafHex: '#3b7e2f', stemHex: '#548c3c' },
      { id: 'hakurei_tokyo', label: 'Hakurei Tokyo Salad', primaryHex: '#f2efe6', secondaryHex: '#d8d2c0', crownHex: '#e2e8d4', leafHex: '#468d36', stemHex: '#629c46' },
      { id: 'golden_ball', label: 'Golden Ball Heritage', primaryHex: '#e2ba52', secondaryHex: '#b88e2e', crownHex: '#cca03c', leafHex: '#3e8030', stemHex: '#5a8c3c' },
    ],
  },
  {
    id: 'veg_parsnip',
    shortLabel: 'Parsnip',
    name: 'Procedural Cream Heirloom Parsnip',
    subGroup: 'Root Vegetable',
    description: 'Sweet pale-ivory tapered parsnip root with fine horizontal earthy rings and sculpted feathery garden crown.',
    archetype: 'taproot',
    subType: 'parsnip',
    skinPattern: 'root_rings',
    roughness: 0.70,
    clearcoat: 0.08,
    lengthM: 0.24,
    radiusM: 0.032,
    bendAmount: 0.020,
    massKg: 0.22,
    seed: 9008,
    cultivars: [
      { id: 'hollow_crown', label: 'Hollow Crown Cream', primaryHex: '#e6d8b5', secondaryHex: '#b8a278', crownHex: '#9e8c62', leafHex: '#438232', stemHex: '#5c8c3e' },
      { id: 'guernsey_sweet', label: 'Guernsey Sweet', primaryHex: '#efe4c8', secondaryHex: '#c4b08a', crownHex: '#a8966e', leafHex: '#498936', stemHex: '#649244' },
      { id: 'harvest_bundle', label: 'Market Trio', primaryHex: '#dfd0aa', secondaryHex: '#ad966a', crownHex: '#927f58', leafHex: '#3e7c2e', stemHex: '#58863a', detailVar: 0.85 },
    ],
  },
  {
    id: 'veg_rutabaga',
    shortLabel: 'Rutabaga',
    name: 'Procedural Waxed Swede Rutabaga',
    subGroup: 'Root Vegetable',
    description: 'Substantial round golden-tan root with deep aubergine-purple shoulder collar and hardy brassica crown leaves.',
    archetype: 'taproot',
    subType: 'rutabaga',
    skinPattern: 'root_rings',
    roughness: 0.58,
    clearcoat: 0.20,
    lengthM: 0.16,
    radiusM: 0.062,
    massKg: 0.55,
    seed: 9009,
    cultivars: [
      { id: 'laurentian_swede', label: 'Laurentian Swede', primaryHex: '#d8b468', secondaryHex: '#a88442', crownHex: '#6e3054', leafHex: '#3b6d42', stemHex: '#557d50' },
      { id: 'joan_purple', label: 'Joan Purple-Crown', primaryHex: '#e0c078', secondaryHex: '#b4924c', crownHex: '#7d3464', leafHex: '#3e7246', stemHex: '#5a8255' },
      { id: 'heritage_waxed', label: 'Heritage Waxed', primaryHex: '#cfa458', secondaryHex: '#9c7536', crownHex: '#5e2a46', leafHex: '#36663c', stemHex: '#4e744a' },
    ],
  },
  {
    id: 'veg_ginger',
    shortLabel: 'Ginger Root',
    name: 'Procedural Knobby Fresh Ginger Rhizome',
    subGroup: 'Root & Rhizome',
    description: 'Multi-fingered branched organic ginger rhizome with papery golden-tan skin and fresh pink-ivory shoot tips.',
    archetype: 'tuber',
    subType: 'ginger',
    skinPattern: 'potato_earth',
    roughness: 0.74,
    clearcoat: 0.08,
    lengthM: 0.17,
    radiusM: 0.032,
    massKg: 0.18,
    seed: 9010,
    cultivars: [
      { id: 'culinary_ginger', label: 'Fresh Culinary Ginger', primaryHex: '#c8a66e', secondaryHex: '#947444', leafHex: '#6d9442', stemHex: '#e2c89c' },
      { id: 'young_pink_tip', label: 'Young Pink-Tip Ginger', primaryHex: '#e2c994', secondaryHex: '#b89b66', leafHex: '#749c48', stemHex: '#e08ca0' },
      { id: 'turmeric_rhizome', label: 'Fresh Turmeric Root', primaryHex: '#cc7c24', secondaryHex: '#984e10', leafHex: '#608838', stemHex: '#ee9a22' },
    ],
  },
  {
    id: 'veg_taro',
    shortLabel: 'Taro & Yam',
    name: 'Procedural Eddoe Taro Corm & Purple Ube',
    subGroup: 'Root & Tuber',
    description: 'Ringed earthy taro corms and tropical yam tubers with textured brown bark-like skin and rounded silhouette.',
    archetype: 'tuber',
    subType: 'taro',
    skinPattern: 'root_rings',
    roughness: 0.88,
    clearcoat: 0.03,
    lengthM: 0.14,
    radiusM: 0.046,
    massKg: 0.42,
    seed: 9011,
    cultivars: [
      { id: 'eddoe_taro', label: 'Eddoe Taro Corm', primaryHex: '#7a5c44', secondaryHex: '#4f3828', leafHex: '#3f7634', stemHex: '#684e38', detailVar: 0.75 },
      { id: 'purple_ube', label: 'Purple Ube Yam', primaryHex: '#5e4648', secondaryHex: '#3c2930', crownHex: '#783c82', leafHex: '#3d7434', stemHex: '#6b3e72', detailVar: 0.45 },
      { id: 'white_malanga', label: 'White Malanga Root', primaryHex: '#8d7258', secondaryHex: '#5e4835', leafHex: '#427c38', stemHex: '#785e46', detailVar: 0.65 },
    ],
  },

  // ======================== 2. ALLIUMS & AROMATICS (5) ========================
  {
    id: 'veg_onion',
    shortLabel: 'Onion',
    name: 'Procedural Papery Bulb Onion',
    subGroup: 'Allium & Bulb',
    description: 'Classic tear-drop layered bulb onion with longitudinal papery veins, twisted dry neck, and basal fibrous root tuft.',
    archetype: 'bulb',
    subType: 'onion',
    skinPattern: 'onion_papery',
    roughness: 0.48,
    clearcoat: 0.24,
    lengthM: 0.13,
    radiusM: 0.052,
    massKg: 0.24,
    seed: 9012,
    cultivars: [
      { id: 'yellow_sweet', label: 'Yellow Sweet Vidalia', primaryHex: '#c88c42', secondaryHex: '#8e5a22', crownHex: '#a87438', leafHex: '#4c8432', stemHex: '#a48252' },
      { id: 'red_bermuda', label: 'Red Bermuda Purple', primaryHex: '#7e2246', secondaryHex: '#4e122a', crownHex: '#6a2240', leafHex: '#487e30', stemHex: '#8a5262' },
      { id: 'pearl_white', label: 'Crisp White Onion', primaryHex: '#ebe7dc', secondaryHex: '#c8c2b0', crownHex: '#d2cab6', leafHex: '#4c8432', stemHex: '#b8ae94' },
    ],
  },
  {
    id: 'veg_garlic',
    shortLabel: 'Garlic',
    name: 'Procedural Segmented Clove Garlic Head',
    subGroup: 'Allium & Bulb',
    description: 'Multi-clove segmented papery garlic head with radially packed individual cloves, woody central scape, and root base.',
    archetype: 'bulb',
    subType: 'garlic',
    skinPattern: 'onion_papery',
    roughness: 0.66,
    clearcoat: 0.10,
    lengthM: 0.11,
    radiusM: 0.048,
    massKg: 0.09,
    seed: 9013,
    cultivars: [
      { id: 'softneck_white', label: 'Softneck White', primaryHex: '#efeae0', secondaryHex: '#d2c8b6', crownHex: '#cbbda8', leafHex: '#5c843a', stemHex: '#cbbda4', detailVar: 0.5 },
      { id: 'purple_stripe', label: 'Purple Stripe Hardneck', primaryHex: '#ebe4dc', secondaryHex: '#9c6882', crownHex: '#864e6c', leafHex: '#567e36', stemHex: '#a88496', detailVar: 0.7 },
      { id: 'elephant_garlic', label: 'Giant Elephant Garlic', primaryHex: '#f2ece0', secondaryHex: '#cfc4b0', crownHex: '#c4b89e', leafHex: '#5c843a', stemHex: '#c2b69c', detailVar: 0.25 },
    ],
  },
  {
    id: 'veg_shallot',
    shortLabel: 'Shallot',
    name: 'Procedural Gourmet French Shallot Cluster',
    subGroup: 'Allium & Bulb',
    description: 'Elongated copper-rose French shallot cluster with papery longitudinal veins and slender tapered necks.',
    archetype: 'bulb',
    subType: 'shallot',
    skinPattern: 'onion_papery',
    roughness: 0.50,
    clearcoat: 0.22,
    lengthM: 0.11,
    radiusM: 0.032,
    massKg: 0.14,
    seed: 9014,
    cultivars: [
      { id: 'french_copper', label: 'Copper Jersey', primaryHex: '#b46244', secondaryHex: '#7d3a26', crownHex: '#944a34', leafHex: '#4e8434', stemHex: '#9e7054' },
      { id: 'french_grey', label: 'Griselle French Grey', primaryHex: '#a8968c', secondaryHex: '#76645c', crownHex: '#8e7c74', leafHex: '#4a7e32', stemHex: '#8c7e74' },
      { id: 'red_echalion', label: 'Banana Echalion', primaryHex: '#9e3e4c', secondaryHex: '#6a2430', crownHex: '#80303e', leafHex: '#4e8434', stemHex: '#884e54' },
    ],
  },
  {
    id: 'veg_leek',
    shortLabel: 'Leek',
    name: 'Procedural Garden Leek Pair',
    subGroup: 'Allium & Stalk',
    description: 'Sheathed ivory-white cylindrical leek shanks transitioning upward into blue-green folded strap leaves.',
    archetype: 'bulb',
    subType: 'leek',
    skinPattern: 'stalk_fibrous',
    roughness: 0.54,
    clearcoat: 0.16,
    lengthM: 0.30,
    radiusM: 0.028,
    massKg: 0.38,
    seed: 9015,
    cultivars: [
      { id: 'king_richard', label: 'King Richard Giant', primaryHex: '#5c9646', secondaryHex: '#f0eee4', leafHex: '#2f6a38', leafSecondaryHex: '#5c9648', stemHex: '#dcd6c4' },
      { id: 'blue_solaise', label: 'Blue Solaise Heirloom', primaryHex: '#427c5c', secondaryHex: '#ecece2', leafHex: '#2a5a4e', leafSecondaryHex: '#4d826c', stemHex: '#d8d2c0' },
      { id: 'baby_pencil', label: 'Baby Pencil Leeks', primaryHex: '#6aa44e', secondaryHex: '#f4f2e8', leafHex: '#387a38', leafSecondaryHex: '#6ea854', stemHex: '#e0dac8' },
    ],
  },
  {
    id: 'veg_scallion',
    shortLabel: 'Scallion',
    name: 'Procedural Green Onion / Scallion Bunch',
    subGroup: 'Allium & Stalk',
    description: 'Crisp bundle of slender white-bulbed scallions rising into glossy tubular emerald green onion tops.',
    archetype: 'bulb',
    subType: 'scallion',
    skinPattern: 'stalk_fibrous',
    roughness: 0.44,
    clearcoat: 0.26,
    lengthM: 0.25,
    radiusM: 0.014,
    massKg: 0.12,
    seed: 9016,
    cultivars: [
      { id: 'evergreen_bunch', label: 'Evergreen Bunch', primaryHex: '#3f8c32', secondaryHex: '#f2f0e6', leafHex: '#2e7a28', leafSecondaryHex: '#5da644', stemHex: '#e2dcc8' },
      { id: 'red_welsh', label: 'Red Welsh Scallion', primaryHex: '#3c8630', secondaryHex: '#a83452', leafHex: '#2c7426', leafSecondaryHex: '#569c3e', stemHex: '#c48694' },
      { id: 'tokyo_long', label: 'Tokyo Long White', primaryHex: '#4c963c', secondaryHex: '#f5f4ec', leafHex: '#36842e', leafSecondaryHex: '#68b04c', stemHex: '#e6e0cc' },
    ],
  },

  // ======================== 3. CRUCIFEROUS & BRASSICAS (6) ========================
  {
    id: 'veg_broccoli',
    shortLabel: 'Broccoli',
    name: 'Procedural Sculpted Broccoli Crown',
    subGroup: 'Cruciferous',
    description: 'Sturdy branched broccoli stalk supporting a dense hemispherical dome of beaded emerald floret clusters and collar leaves.',
    archetype: 'floret',
    subType: 'broccoli',
    skinPattern: 'floret_micro',
    roughness: 0.78,
    clearcoat: 0.06,
    lengthM: 0.22,
    radiusM: 0.088,
    massKg: 0.34,
    seed: 9017,
    cultivars: [
      { id: 'calabrese_crown', label: 'Calabrese Green', primaryHex: '#2d6a2e', secondaryHex: '#183f1c', leafHex: '#2c6830', stemHex: '#6ca04e' },
      { id: 'purple_sprouting', label: 'Purple Sprouting', primaryHex: '#523468', secondaryHex: '#2c1a3c', leafHex: '#2d5c38', stemHex: '#5f7e48' },
      { id: 'broccolini_jade', label: 'Sweet Jade Crown', primaryHex: '#387e34', secondaryHex: '#1f4e20', leafHex: '#357432', stemHex: '#7cb25a' },
    ],
  },
  {
    id: 'veg_cauliflower',
    shortLabel: 'Cauliflower',
    name: 'Procedural Curd Cauliflower Head',
    subGroup: 'Cruciferous',
    description: 'Sculpted compact white, cheddar, or graffiti-purple cauliflower curd head nestled inside curved green wrapper leaves.',
    archetype: 'floret',
    subType: 'cauliflower',
    skinPattern: 'floret_micro',
    roughness: 0.80,
    clearcoat: 0.05,
    lengthM: 0.19,
    radiusM: 0.095,
    massKg: 0.68,
    seed: 9018,
    cultivars: [
      { id: 'snowball_white', label: 'Snowball White', primaryHex: '#f0ece0', secondaryHex: '#cfc7b4', leafHex: '#3b753a', leafSecondaryHex: '#8eb27a', stemHex: '#c8d6a8' },
      { id: 'cheddar_orange', label: 'Cheddar Gold', primaryHex: '#e8a232', secondaryHex: '#ba7416', leafHex: '#376e36', leafSecondaryHex: '#84a870', stemHex: '#b8c896' },
      { id: 'graffiti_purple', label: 'Graffiti Violet', primaryHex: '#7b3c8c', secondaryHex: '#4e225c', leafHex: '#35663e', leafSecondaryHex: '#7a9e74', stemHex: '#9ab08e' },
    ],
  },
  {
    id: 'veg_romanesco',
    shortLabel: 'Romanesco',
    name: 'Procedural Fractal Spiral Romanesco',
    subGroup: 'Cruciferous',
    description: 'Mathematical Fibonacci-spiral chartreuse brassica composed of conical fractal turrets framed by crisp wrapper leaves.',
    archetype: 'floret',
    subType: 'romanesco',
    skinPattern: 'floret_micro',
    roughness: 0.68,
    clearcoat: 0.12,
    lengthM: 0.21,
    radiusM: 0.092,
    massKg: 0.56,
    seed: 9019,
    cultivars: [
      { id: 'fractal_chartreuse', label: 'Fractal Chartreuse', primaryHex: '#8ec442', secondaryHex: '#528020', leafHex: '#336c32', leafSecondaryHex: '#76a84c', stemHex: '#7fa846' },
      { id: 'veronica_lime', label: 'Veronica Bright Lime', primaryHex: '#a4d44c', secondaryHex: '#649226', leafHex: '#397434', leafSecondaryHex: '#84b456', stemHex: '#8db852' },
      { id: 'heirloom_jade', label: 'Heirloom Deep Jade', primaryHex: '#6aa43a', secondaryHex: '#3c681e', leafHex: '#2a5e2c', leafSecondaryHex: '#629242', stemHex: '#6c923e' },
    ],
  },
  {
    id: 'veg_cabbage',
    shortLabel: 'Cabbage',
    name: 'Procedural Layered Garden Cabbage Head',
    subGroup: 'Cruciferous',
    description: 'Tight multi-whorl imbricated cabbage head with crisp veined outer leaves cupping a dense globular heart.',
    archetype: 'leafy',
    subType: 'cabbage',
    skinPattern: 'leaf_veined',
    roughness: 0.52,
    clearcoat: 0.22,
    lengthM: 0.20,
    radiusM: 0.098,
    massKg: 1.15,
    seed: 9020,
    cultivars: [
      { id: 'green_cannonball', label: 'Green Cannonball', primaryHex: '#72ad58', secondaryHex: '#c8deb2', leafHex: '#5c9e46', leafSecondaryHex: '#c4dcb0', stemHex: '#dce6c8' },
      { id: 'red_ruby', label: 'Red Ruby Purple', primaryHex: '#6e2454', secondaryHex: '#c28aa8', leafHex: '#682050', leafSecondaryHex: '#c88eac', stemHex: '#b47c9a' },
      { id: 'savoy_crinkle', label: 'Savoy Emerald', primaryHex: '#3c7a38', secondaryHex: '#92be78', leafHex: '#347232', leafSecondaryHex: '#94be78', stemHex: '#b8d4a0' },
    ],
  },
  {
    id: 'veg_brussels_sprouts',
    shortLabel: 'Brussels Sprouts',
    name: 'Procedural Brussels Sprouts Garden Stalk',
    subGroup: 'Cruciferous',
    description: 'Tall heirloom brassica stalk studded spirally with golden-angle miniature cabbage sprouts and a leafy crown.',
    archetype: 'floret',
    subType: 'brussels_sprouts',
    skinPattern: 'leaf_veined',
    roughness: 0.56,
    clearcoat: 0.16,
    lengthM: 0.32,
    radiusM: 0.068,
    massKg: 0.52,
    seed: 9021,
    cultivars: [
      { id: 'garden_stalk', label: 'Green Garden Stalk', primaryHex: '#5b9640', secondaryHex: '#a4cc82', leafHex: '#397434', stemHex: '#7ba656', detailVar: 0.65 },
      { id: 'red_rubine', label: 'Red Rubine Purple', primaryHex: '#6e3456', secondaryHex: '#a8708c', leafHex: '#3d5e42', stemHex: '#6f4c5e', detailVar: 0.7 },
      { id: 'heirloom_dense', label: 'Heirloom Heavy Harvest', primaryHex: '#4e8a38', secondaryHex: '#92be72', leafHex: '#326c2e', stemHex: '#729c4e', detailVar: 0.95 },
    ],
  },
  {
    id: 'veg_kohlrabi',
    shortLabel: 'Kohlrabi',
    name: 'Procedural Bulbous Stem Kohlrabi',
    subGroup: 'Cruciferous',
    description: 'Sculptural swollen spherical brassica stem bulb sprouting long radiating waxy leaf petioles from its crown.',
    archetype: 'floret',
    subType: 'kohlrabi',
    skinPattern: 'glossy_smooth',
    roughness: 0.50,
    clearcoat: 0.20,
    lengthM: 0.22,
    radiusM: 0.056,
    massKg: 0.32,
    seed: 9022,
    cultivars: [
      { id: 'white_vienna', label: 'White Vienna Jade', primaryHex: '#a4c884', secondaryHex: '#7ea65e', leafHex: '#3b7a48', stemHex: '#8eb872' },
      { id: 'purple_vienna', label: 'Purple Vienna', primaryHex: '#723468', secondaryHex: '#4e1e48', leafHex: '#356c46', stemHex: '#6c3862' },
      { id: 'giant_superschmelz', label: 'Giant Superschmelz', primaryHex: '#b2d492', secondaryHex: '#8cb46c', leafHex: '#42844e', stemHex: '#9ac27e' },
    ],
  },

  // ======================== 4. LEAFY GREENS (7) ========================
  {
    id: 'veg_lettuce',
    shortLabel: 'Lettuce',
    name: 'Procedural Crisp Garden Lettuce Head',
    subGroup: 'Leafy Greens',
    description: 'Multi-whorl crisp veined lettuce head ranging from upright Romaine cos rosettes to round Iceberg and Butterhead.',
    archetype: 'leafy',
    subType: 'lettuce',
    skinPattern: 'leaf_veined',
    roughness: 0.44,
    clearcoat: 0.26,
    lengthM: 0.22,
    radiusM: 0.095,
    massKg: 0.42,
    seed: 9023,
    cultivars: [
      { id: 'crisp_romaine', label: 'Crisp Romaine', primaryHex: '#5da63e', secondaryHex: '#d2e8b4', leafHex: '#4c9634', leafSecondaryHex: '#cce4ac', stemHex: '#e0ecd0', detailVar: 0.2 },
      { id: 'iceberg_head', label: 'Iceberg Crisphead', primaryHex: '#84c25e', secondaryHex: '#dceec6', leafHex: '#78ba54', leafSecondaryHex: '#d8ecc2', stemHex: '#e6f0d8', detailVar: 0.8 },
      { id: 'red_butterhead', label: 'Red-Tip Butterhead', primaryHex: '#6a963e', secondaryHex: '#c6dca4', crownHex: '#8e2d3e', leafHex: '#5a8a34', leafSecondaryHex: '#a63e4a', stemHex: '#d8e4c0', detailVar: 0.65 },
    ],
  },
  {
    id: 'veg_spinach',
    shortLabel: 'Spinach',
    name: 'Procedural Fresh Spinach Bunch',
    subGroup: 'Leafy Greens',
    description: 'Lush dark-emerald garden spinach rosette with plump deeply veined savoy or flat leaves tied at the stem base.',
    archetype: 'leafy',
    subType: 'spinach',
    skinPattern: 'leaf_veined',
    roughness: 0.48,
    clearcoat: 0.22,
    lengthM: 0.19,
    radiusM: 0.088,
    massKg: 0.18,
    seed: 9024,
    cultivars: [
      { id: 'savoy_dark', label: 'Savoy Dark Leaf', primaryHex: '#1e5c24', secondaryHex: '#4c8c42', leafHex: '#1f5e26', leafSecondaryHex: '#4e8e44', stemHex: '#468438' },
      { id: 'baby_flat', label: 'Baby Flat-Leaf', primaryHex: '#2c762e', secondaryHex: '#66a852', leafHex: '#2c762e', leafSecondaryHex: '#68aa54', stemHex: '#589844' },
      { id: 'red_vein_spinach', label: 'Red-Vein Heirloom', primaryHex: '#246628', secondaryHex: '#a82a40', leafHex: '#246628', leafSecondaryHex: '#b22e46', stemHex: '#a4283e' },
    ],
  },
  {
    id: 'veg_kale',
    shortLabel: 'Kale',
    name: 'Procedural Tuscan & Curly Kale Bunch',
    subGroup: 'Leafy Greens',
    description: 'Tall sculpted bunch of textured blue-green Tuscan dinosaur or ruffled curly kale fronds on sturdy fibrous petioles.',
    archetype: 'leafy',
    subType: 'kale',
    skinPattern: 'leaf_veined',
    roughness: 0.64,
    clearcoat: 0.12,
    lengthM: 0.27,
    radiusM: 0.095,
    massKg: 0.24,
    seed: 9025,
    cultivars: [
      { id: 'tuscan_lacinato', label: 'Tuscan Dinosaur', primaryHex: '#1f4e3c', secondaryHex: '#628e78', leafHex: '#1e4c3a', leafSecondaryHex: '#64927a', stemHex: '#5e886c' },
      { id: 'curly_scotch', label: 'Curly Green Scotch', primaryHex: '#2c6c34', secondaryHex: '#74ac6a', leafHex: '#2a6a32', leafSecondaryHex: '#78b06c', stemHex: '#6ea05e' },
      { id: 'red_russian', label: 'Red Russian Purple', primaryHex: '#325a48', secondaryHex: '#9c4268', leafHex: '#305846', leafSecondaryHex: '#a4466e', stemHex: '#923a60' },
    ],
  },
  {
    id: 'veg_bok_choy',
    shortLabel: 'Bok Choy',
    name: 'Procedural Shanghai Bok Choy Head',
    subGroup: 'Leafy Greens',
    description: 'Cluster of plump pale-jade curving spoon petioles flaring upward into glossy dark-emerald spoon-shaped blades.',
    archetype: 'leafy',
    subType: 'bok_choy',
    skinPattern: 'stalk_fibrous',
    roughness: 0.36,
    clearcoat: 0.38,
    lengthM: 0.23,
    radiusM: 0.075,
    massKg: 0.30,
    seed: 9026,
    cultivars: [
      { id: 'shanghai_baby', label: 'Shanghai Baby Jade', primaryHex: '#b8dc98', secondaryHex: '#e2f0ce', leafHex: '#24662c', leafSecondaryHex: '#74aa5e', stemHex: '#c6e4a8' },
      { id: 'canton_white', label: 'Canton White-Stem', primaryHex: '#f0efe6', secondaryHex: '#dad8cc', leafHex: '#1f5e28', leafSecondaryHex: '#689e54', stemHex: '#e8e6dc' },
      { id: 'purple_pak_choi', label: 'Purple Pak Choi', primaryHex: '#c4dc9e', secondaryHex: '#e6f0d4', leafHex: '#4f2a4c', leafSecondaryHex: '#7ea664', stemHex: '#cce2ac' },
    ],
  },
  {
    id: 'veg_swiss_chard',
    shortLabel: 'Swiss Chard',
    name: 'Procedural Rainbow Swiss Chard Bunch',
    subGroup: 'Leafy Greens',
    description: 'Vibrant upright rainbow stalks in ruby, gold, or ivory supporting broad glossy crinkle-veined emerald chard leaves.',
    archetype: 'leafy',
    subType: 'swiss_chard',
    skinPattern: 'stalk_fibrous',
    roughness: 0.42,
    clearcoat: 0.30,
    lengthM: 0.28,
    radiusM: 0.095,
    massKg: 0.28,
    seed: 9027,
    cultivars: [
      { id: 'ruby_red', label: 'Ruby Red Stalk', primaryHex: '#d42646', secondaryHex: '#9e1630', leafHex: '#22622a', leafSecondaryHex: '#d83852', stemHex: '#c82442' },
      { id: 'bright_gold', label: 'Golden Sunrise Stalk', primaryHex: '#eab424', secondaryHex: '#be8410', leafHex: '#2a6c2e', leafSecondaryHex: '#e8b630', stemHex: '#dca61e' },
      { id: 'fordhook_white', label: 'Fordhook Giant White', primaryHex: '#ecece2', secondaryHex: '#c6cab8', leafHex: '#205e28', leafSecondaryHex: '#dce4cc', stemHex: '#e0e2d6' },
    ],
  },
  {
    id: 'veg_collard_greens',
    shortLabel: 'Collard Greens',
    name: 'Procedural Southern Collard Greens Bunch',
    subGroup: 'Leafy Greens',
    description: 'Broad, sturdy paddle-shaped blue-green collard leaves with pale central midribs gathered into a market bunch.',
    archetype: 'leafy',
    subType: 'collard_greens',
    skinPattern: 'leaf_veined',
    roughness: 0.56,
    clearcoat: 0.18,
    lengthM: 0.28,
    radiusM: 0.105,
    massKg: 0.34,
    seed: 9028,
    cultivars: [
      { id: 'georgia_southern', label: 'Georgia Southern', primaryHex: '#2c6844', secondaryHex: '#96be98', leafHex: '#2a6642', leafSecondaryHex: '#98c29a', stemHex: '#7ea87e' },
      { id: 'champion_green', label: 'Champion Emerald', primaryHex: '#266e38', secondaryHex: '#88bc84', leafHex: '#246c36', leafSecondaryHex: '#8ac086', stemHex: '#74a66e' },
      { id: 'purple_tree_collard', label: 'Purple Tree Collard', primaryHex: '#345a4c', secondaryHex: '#92587c', leafHex: '#32584a', leafSecondaryHex: '#985c82', stemHex: '#7a546c' },
    ],
  },
  {
    id: 'veg_arugula',
    shortLabel: 'Arugula / Rocket',
    name: 'Procedural Wild Peppery Arugula Bunch',
    subGroup: 'Leafy Greens',
    description: 'Airy garden spray of slender deeply-veined peppery rocket leaves fanning outward from tender pale green stems.',
    archetype: 'leafy',
    subType: 'arugula',
    skinPattern: 'leaf_veined',
    roughness: 0.50,
    clearcoat: 0.18,
    lengthM: 0.20,
    radiusM: 0.082,
    massKg: 0.12,
    seed: 9029,
    cultivars: [
      { id: 'wild_rocket', label: 'Wild Peppery Rocket', primaryHex: '#30742c', secondaryHex: '#7ab056', leafHex: '#2e722a', leafSecondaryHex: '#7eb45a', stemHex: '#6ea24c' },
      { id: 'astro_garden', label: 'Astro Tender Leaf', primaryHex: '#3c8432', secondaryHex: '#8ac062', leafHex: '#3a8230', leafSecondaryHex: '#8ec466', stemHex: '#7cb056' },
      { id: 'wasabi_rocket', label: 'Wasabi Arugula', primaryHex: '#266628', secondaryHex: '#689e4a', leafHex: '#246426', leafSecondaryHex: '#6ca24e', stemHex: '#5e9242' },
    ],
  },

  // ======================== 5. PEPPERS & NIGHTSHADES (5) ========================
  {
    id: 'veg_bell_pepper',
    shortLabel: 'Bell Pepper',
    name: 'Procedural Glossy 4-Lobed Bell Pepper',
    subGroup: 'Pepper & Nightshade',
    description: 'Plump four-lobed waxy sweet bell pepper with deep concave crown well, 5-point green calyx, and curved pedicel stem.',
    archetype: 'pepper',
    subType: 'bell_pepper',
    skinPattern: 'glossy_smooth',
    roughness: 0.20,
    clearcoat: 0.85,
    lengthM: 0.135,
    radiusM: 0.056,
    lobeCount: 4,
    lobeDepth: 0.13,
    massKg: 0.22,
    seed: 9030,
    cultivars: [
      { id: 'ruby_red', label: 'Ruby Red', primaryHex: '#d41e24', secondaryHex: '#9c1016', leafHex: '#3c7a2c', stemHex: '#467c2c' },
      { id: 'golden_yellow', label: 'Golden Yellow', primaryHex: '#f0be1e', secondaryHex: '#c88c0a', leafHex: '#3e7e2c', stemHex: '#4a802e' },
      { id: 'emerald_green', label: 'Emerald Green', primaryHex: '#2a7c2c', secondaryHex: '#18521c', leafHex: '#347428', stemHex: '#3e742a' },
      { id: 'sunset_orange', label: 'Sunset Orange', primaryHex: '#ee6c18', secondaryHex: '#bc420a', leafHex: '#3c7a2c', stemHex: '#487e2e' },
    ],
  },
  {
    id: 'veg_chili_pepper',
    shortLabel: 'Chili & Jalapeño',
    name: 'Procedural Glossy Chili & Jalapeño Trio',
    subGroup: 'Pepper & Nightshade',
    description: 'Vibrant trio of gracefully curved, tapering glossy hot peppers complete with clasping green stems.',
    archetype: 'pepper',
    subType: 'chili',
    skinPattern: 'glossy_smooth',
    roughness: 0.18,
    clearcoat: 0.88,
    lengthM: 0.145,
    radiusM: 0.019,
    massKg: 0.11,
    seed: 9031,
    cultivars: [
      { id: 'jalapeno_green', label: 'Jalapeño Emerald', primaryHex: '#26782a', secondaryHex: '#154e1a', leafHex: '#387c2c', stemHex: '#467e30' },
      { id: 'cayenne_red', label: 'Fiery Red Cayenne', primaryHex: '#d61c1e', secondaryHex: '#940d10', leafHex: '#36782a', stemHex: '#467c2e' },
      { id: 'habanero_gold', label: 'Habanero Sunset', primaryHex: '#f27816', secondaryHex: '#be4608', leafHex: '#3c7e2e', stemHex: '#4c8030' },
      { id: 'poblano_deep', label: 'Poblano Forest', primaryHex: '#1a4c24', secondaryHex: '#0e2e16', leafHex: '#2c6428', stemHex: '#3a6c2c' },
    ],
  },
  {
    id: 'veg_eggplant',
    shortLabel: 'Eggplant',
    name: 'Procedural Glossy Aubergine Eggplant',
    subGroup: 'Pepper & Nightshade',
    description: 'Sculpted teardrop-clubbed glossy aubergine tilted naturally with a thick velvety clasping calyx hood and woody stem.',
    archetype: 'nightshade',
    subType: 'eggplant',
    skinPattern: 'glossy_smooth',
    roughness: 0.18,
    clearcoat: 0.90,
    lengthM: 0.23,
    radiusM: 0.056,
    massKg: 0.44,
    seed: 9032,
    cultivars: [
      { id: 'black_beauty', label: 'Classic Black Beauty', primaryHex: '#36123c', secondaryHex: '#1b0722', leafHex: '#486c2c', stemHex: '#4e6e2e' },
      { id: 'japanese_slender', label: 'Japanese Violet', primaryHex: '#662472', secondaryHex: '#3c1046', leafHex: '#4c6638', stemHex: '#564458' },
      { id: 'graffiti_lavender', label: 'Graffiti Lavender', primaryHex: '#8e54a4', secondaryHex: '#e2d2ea', leafHex: '#4e7834', stemHex: '#587c38' },
    ],
  },
  {
    id: 'veg_tomato',
    shortLabel: 'Tomato',
    name: 'Procedural Ribbed Heirloom Tomato',
    subGroup: 'Pepper & Nightshade',
    description: 'Glossy ribbed heirloom beefsteak tomato crowned with a six-pointed star green sepal calyx and cut vine stem.',
    archetype: 'nightshade',
    subType: 'tomato',
    skinPattern: 'glossy_smooth',
    roughness: 0.22,
    clearcoat: 0.80,
    lengthM: 0.11,
    radiusM: 0.058,
    lobeCount: 6,
    lobeDepth: 0.055,
    massKg: 0.28,
    seed: 9033,
    cultivars: [
      { id: 'beefsteak_red', label: 'Beefsteak Red', primaryHex: '#d62620', secondaryHex: '#9e1412', crownHex: '#4e8a2c', leafHex: '#387628', stemHex: '#427c2a' },
      { id: 'cherokee_purple', label: 'Cherokee Purple', primaryHex: '#88323e', secondaryHex: '#4a5a2c', crownHex: '#4e682a', leafHex: '#346e26', stemHex: '#407428' },
      { id: 'sun_gold_yellow', label: 'Golden Jubilee', primaryHex: '#f0b220', secondaryHex: '#c87e0c', crownHex: '#6a962e', leafHex: '#3c7c2a', stemHex: '#48822c' },
    ],
  },
  {
    id: 'veg_okra',
    shortLabel: 'Okra',
    name: 'Procedural Pentagonal Ridged Okra Cluster',
    subGroup: 'Pepper & Pod',
    description: 'Cluster of five crisp pentagonal-ridged velvety okra pods tapering smoothly from flared calyx caps to delicate tips.',
    archetype: 'nightshade',
    subType: 'okra',
    skinPattern: 'gourd_speckled',
    roughness: 0.66,
    clearcoat: 0.08,
    lengthM: 0.135,
    radiusM: 0.015,
    massKg: 0.14,
    seed: 9034,
    cultivars: [
      { id: 'clemson_spineless', label: 'Clemson Spineless Green', primaryHex: '#4c8c36', secondaryHex: '#7eb25e', leafHex: '#3e7c2c', stemHex: '#5a9440' },
      { id: 'burgundy_red', label: 'Burgundy Red Okra', primaryHex: '#7e2438', secondaryHex: '#a84458', leafHex: '#466a32', stemHex: '#6e3240' },
      { id: 'star_of_david', label: 'Star of David Plump', primaryHex: '#56943c', secondaryHex: '#88ba66', leafHex: '#428030', stemHex: '#649c46' },
    ],
  },

  // ======================== 6. SQUASH, GOURDS & CUCUMBERS (5) ========================
  {
    id: 'veg_cucumber',
    shortLabel: 'Cucumber',
    name: 'Procedural Garden & Pickling Cucumber',
    subGroup: 'Squash & Cucurbit',
    description: 'Gently arched dark-emerald cucumber with subtle longitudinal pale stripes, speckled bumps, and short vine stem.',
    archetype: 'nightshade',
    subType: 'cucumber',
    skinPattern: 'gourd_speckled',
    roughness: 0.36,
    clearcoat: 0.42,
    lengthM: 0.25,
    radiusM: 0.029,
    massKg: 0.32,
    seed: 9035,
    cultivars: [
      { id: 'english_garden', label: 'English Garden', primaryHex: '#256628', secondaryHex: '#5a9648', leafHex: '#34742a', stemHex: '#467c32' },
      { id: 'kirby_pickling', label: 'Kirby Pickling', primaryHex: '#347c2e', secondaryHex: '#8ec26c', leafHex: '#3c7e2e', stemHex: '#508836' },
      { id: 'lemon_cucumber', label: 'Persian Crisp', primaryHex: '#2c722c', secondaryHex: '#6aa454', leafHex: '#38782c', stemHex: '#4a8034' },
    ],
  },
  {
    id: 'veg_zucchini',
    shortLabel: 'Zucchini',
    name: 'Procedural Courgette / Zucchini Squash',
    subGroup: 'Squash & Cucurbit',
    description: 'Plump slightly curved summer courgette with speckled glossy dark-green or golden skin and ridged pentagonal stem.',
    archetype: 'nightshade',
    subType: 'zucchini',
    skinPattern: 'gourd_speckled',
    roughness: 0.32,
    clearcoat: 0.48,
    lengthM: 0.24,
    radiusM: 0.036,
    massKg: 0.36,
    seed: 9036,
    cultivars: [
      { id: 'black_beauty_zucchini', label: 'Black Beauty Green', primaryHex: '#1e5426', secondaryHex: '#4f8648', leafHex: '#346e2a', stemHex: '#4c7c32' },
      { id: 'golden_zucchini', label: 'Golden Yellow Squash', primaryHex: '#f0bc22', secondaryHex: '#d49612', leafHex: '#3c7a2e', stemHex: '#568434' },
      { id: 'costata_romanesco', label: 'Costata Ribbed', primaryHex: '#3a7234', secondaryHex: '#8eb674', leafHex: '#38742c', stemHex: '#528036' },
    ],
  },
  {
    id: 'veg_pumpkin',
    shortLabel: 'Pumpkin',
    name: 'Procedural Ribbed Autumn Pumpkin',
    subGroup: 'Winter Squash',
    description: 'Deeply furrowed 10-ribbed heirloom pumpkin with gnarled 5-ribbed woody peduncle stem and spiraling vine tendril.',
    archetype: 'squash',
    subType: 'pumpkin',
    skinPattern: 'gourd_ribbed',
    roughness: 0.46,
    clearcoat: 0.26,
    lengthM: 0.23,
    radiusM: 0.145,
    lobeCount: 10,
    lobeDepth: 0.095,
    massKg: 3.4,
    seed: 9037,
    cultivars: [
      { id: 'sugar_pie_orange', label: 'Sugar Pie Orange', primaryHex: '#e65b0e', secondaryHex: '#ad3b05', leafHex: '#3c6e2a', stemHex: '#546632' },
      { id: 'cinderella_rouge', label: 'Cinderella Rouge', primaryHex: '#c83e1c', secondaryHex: '#84220e', leafHex: '#366428', stemHex: '#5c5834' },
      { id: 'ghost_white', label: 'Lumina Ghost White', primaryHex: '#ece8dc', secondaryHex: '#c6bea8', leafHex: '#426e32', stemHex: '#6c6848' },
      { id: 'jarrahdale_blue', label: 'Jarrahdale Slate Blue', primaryHex: '#6c8882', secondaryHex: '#465e5a', leafHex: '#3a6434', stemHex: '#5c6642' },
    ],
  },
  {
    id: 'veg_butternut_squash',
    shortLabel: 'Butternut Squash',
    name: 'Procedural Pear-Neck Butternut Squash',
    subGroup: 'Winter Squash',
    description: 'Smooth matte tan bulbous-bellied winter squash tapering smoothly into a thick cylindrical neck and woody stem.',
    archetype: 'squash',
    subType: 'butternut_squash',
    skinPattern: 'gourd_ribbed',
    roughness: 0.62,
    clearcoat: 0.12,
    lengthM: 0.26,
    radiusM: 0.072,
    massKg: 1.45,
    seed: 9038,
    cultivars: [
      { id: 'waltham_classic', label: 'Waltham Classic Tan', primaryHex: '#deb272', secondaryHex: '#b48646', leafHex: '#44722e', stemHex: '#6d5e3a' },
      { id: 'honeynut_amber', label: 'Honeynut Deep Amber', primaryHex: '#d47c32', secondaryHex: '#9c4e18', leafHex: '#406c2c', stemHex: '#665232' },
      { id: 'heirloom_cream', label: 'Heirloom Pale Cream', primaryHex: '#e8cfa0', secondaryHex: '#bfa06e', leafHex: '#487632', stemHex: '#766844' },
    ],
  },
  {
    id: 'veg_acorn_squash',
    shortLabel: 'Acorn & Kabocha',
    name: 'Procedural Furrowed Acorn & Kabocha Squash',
    subGroup: 'Winter Squash',
    description: 'Pointed deeply-grooved dark forest-green winter squash with warm golden ground-blush and gnarled woody stem.',
    archetype: 'squash',
    subType: 'acorn_squash',
    skinPattern: 'gourd_ribbed',
    roughness: 0.50,
    clearcoat: 0.24,
    lengthM: 0.19,
    radiusM: 0.095,
    lobeCount: 10,
    lobeDepth: 0.115,
    massKg: 1.05,
    seed: 9039,
    cultivars: [
      { id: 'table_queen_acorn', label: 'Table Queen Acorn', primaryHex: '#1e4a24', secondaryHex: '#c87e22', leafHex: '#346628', stemHex: '#5a5e34' },
      { id: 'green_kabocha', label: 'Japanese Kabocha', primaryHex: '#285a2e', secondaryHex: '#7ca260', leafHex: '#386c2c', stemHex: '#646a3c' },
      { id: 'carnival_striped', label: 'Carnival Gold-Green', primaryHex: '#e2ba44', secondaryHex: '#2a622c', leafHex: '#3c702e', stemHex: '#62663a' },
    ],
  },

  // ======================== 7. STALKS, PODS, CORN & BUDS (6) ========================
  {
    id: 'veg_sweet_corn',
    shortLabel: 'Sweet Corn',
    name: 'Procedural Sweet Corn on the Cob',
    subGroup: 'Stalk & Grain Veg',
    description: 'Tapered cob lined with staggered glossy plump golden kernels, cradled by peeled-back papery green husks and silk tassel.',
    archetype: 'corn',
    subType: 'sweet_corn',
    skinPattern: 'corn_kernels',
    roughness: 0.30,
    clearcoat: 0.55,
    lengthM: 0.24,
    radiusM: 0.032,
    massKg: 0.32,
    seed: 9040,
    cultivars: [
      { id: 'golden_bantam', label: 'Golden Bantam', primaryHex: '#f5c624', secondaryHex: '#c8880a', crownHex: '#fde478', leafHex: '#4f8c34', leafSecondaryHex: '#92be6a', stemHex: '#c8a65a' },
      { id: 'peaches_cream', label: 'Peaches & Cream Bicolor', primaryHex: '#f6d24c', secondaryHex: '#cfa22a', crownHex: '#faf4d8', leafHex: '#549238', leafSecondaryHex: '#98c470', stemHex: '#ccb068' },
      { id: 'glass_gem', label: 'Glass Gem Heirloom', primaryHex: '#7648a4', secondaryHex: '#3a7e8c', crownHex: '#e8963c', leafHex: '#6c8c42', leafSecondaryHex: '#b4be76', stemHex: '#a88a56' },
    ],
  },
  {
    id: 'veg_asparagus',
    shortLabel: 'Asparagus',
    name: 'Procedural Tied Asparagus Spear Bundle',
    subGroup: 'Stalk & Spear',
    description: 'Crisp tied market bundle of eleven vertical asparagus spears tapering into scaly pointed buds with raffia tie.',
    archetype: 'stalk',
    subType: 'asparagus',
    skinPattern: 'stalk_fibrous',
    roughness: 0.48,
    clearcoat: 0.20,
    lengthM: 0.25,
    radiusM: 0.044,
    massKg: 0.28,
    seed: 9041,
    cultivars: [
      { id: 'mary_washington', label: 'Mary Washington Green', primaryHex: '#428432', secondaryHex: '#88b468', leafHex: '#38742a', stemHex: '#c8aa74', detailVar: 0.6 },
      { id: 'white_german', label: 'White German Spargel', primaryHex: '#ede7d4', secondaryHex: '#d4cab0', leafHex: '#c8c0a6', stemHex: '#b89a64', detailVar: 0.5 },
      { id: 'purple_passion', label: 'Purple Passion', primaryHex: '#683058', secondaryHex: '#88a064', leafHex: '#562a4c', stemHex: '#c4a672', detailVar: 0.7 },
    ],
  },
  {
    id: 'veg_celery',
    shortLabel: 'Celery',
    name: 'Procedural Crisp Ribbed Celery Heart',
    subGroup: 'Stalk & Spear',
    description: 'Fanning rosette of crescent-ribbed crisp celery stalks rising from a trimmed pale heart into serrated leafy tops.',
    archetype: 'stalk',
    subType: 'celery',
    skinPattern: 'stalk_fibrous',
    roughness: 0.42,
    clearcoat: 0.28,
    lengthM: 0.30,
    radiusM: 0.072,
    massKg: 0.58,
    seed: 9042,
    cultivars: [
      { id: 'pascal_crisp', label: 'Pascal Crisp Green', primaryHex: '#7cb854', secondaryHex: '#dbecc2', leafHex: '#3f8430', leafSecondaryHex: '#84be60', stemHex: '#c8dfa8' },
      { id: 'red_venture', label: 'Red Venture Ruby', primaryHex: '#a43a4c', secondaryHex: '#d8c2b8', leafHex: '#3a782e', leafSecondaryHex: '#9c5662', stemHex: '#b4747c' },
      { id: 'golden_self_blanch', label: 'Golden Self-Blanching', primaryHex: '#c2d86e', secondaryHex: '#eef2cc', leafHex: '#5c9c3a', leafSecondaryHex: '#a8cc6c', stemHex: '#dce6b4' },
    ],
  },
  {
    id: 'veg_green_beans',
    shortLabel: 'Green Beans',
    name: 'Procedural Crisp Green Bean Pod Cluster',
    subGroup: 'Legume Pod',
    description: 'Fresh harvest cluster of slender arched twin-valved French haricot vert pods with subtle interior bean bumps and tips.',
    archetype: 'pod',
    subType: 'green_beans',
    skinPattern: 'pod_seam',
    roughness: 0.44,
    clearcoat: 0.24,
    lengthM: 0.16,
    radiusM: 0.0085,
    massKg: 0.14,
    seed: 9043,
    cultivars: [
      { id: 'haricot_vert', label: 'French Haricot Vert', primaryHex: '#36842c', secondaryHex: '#66ac4e', leafHex: '#2e7426', stemHex: '#4e8c38' },
      { id: 'yellow_wax', label: 'Golden Yellow Wax', primaryHex: '#e6c844', secondaryHex: '#c29e20', leafHex: '#5a8e36', stemHex: '#a8a246' },
      { id: 'purple_royalty', label: 'Purple Royalty Pod', primaryHex: '#5a285c', secondaryHex: '#3c1640', leafHex: '#366e30', stemHex: '#4e3c52' },
    ],
  },
  {
    id: 'veg_peas',
    shortLabel: 'Peas & Edamame',
    name: 'Procedural Sugar Snap, Snow Pea & Edamame Pods',
    subGroup: 'Legume Pod',
    description: 'Plump arched garden pea pods showing crisp spherical interior pea contours along the seam with delicate calyx stems.',
    archetype: 'pod',
    subType: 'peas',
    skinPattern: 'pod_seam',
    roughness: 0.48,
    clearcoat: 0.20,
    lengthM: 0.13,
    radiusM: 0.0135,
    massKg: 0.15,
    seed: 9044,
    cultivars: [
      { id: 'sugar_snap', label: 'Sugar Snap Plump', primaryHex: '#56a43c', secondaryHex: '#88c864', leafHex: '#428c30', stemHex: '#66a848' },
      { id: 'snow_pea', label: 'Crisp Snow Pea', primaryHex: '#68b446', secondaryHex: '#9cd676', leafHex: '#4e9838', stemHex: '#72b452' },
      { id: 'edamame_soy', label: 'Velvety Edamame', primaryHex: '#5c943e', secondaryHex: '#92b86e', leafHex: '#467e32', stemHex: '#6c984e' },
    ],
  },
  {
    id: 'veg_artichoke',
    shortLabel: 'Artichoke',
    name: 'Procedural Fibonacci Globe Artichoke',
    subGroup: 'Flower Bud Veg',
    description: 'Sculptural globe artichoke built from 34 Fibonacci-spiral overlapping fleshy bract scales cupping inward atop a cut stem.',
    archetype: 'bud_mushroom',
    subType: 'artichoke',
    skinPattern: 'leaf_veined',
    roughness: 0.62,
    clearcoat: 0.12,
    lengthM: 0.18,
    radiusM: 0.068,
    massKg: 0.36,
    seed: 9045,
    cultivars: [
      { id: 'green_globe', label: 'Green Globe Classic', primaryHex: '#5a8446', secondaryHex: '#94b472', leafHex: '#4c763c', stemHex: '#6e9454' },
      { id: 'purple_romanesco', label: 'Purple Romanesco', primaryHex: '#664062', secondaryHex: '#6c8854', leafHex: '#583c58', stemHex: '#647c4e' },
      { id: 'baby_violetto', label: 'Italian Violetto', primaryHex: '#744872', secondaryHex: '#84a266', leafHex: '#5e4260', stemHex: '#6c8854' },
    ],
  },

  // ======================== 8. CULINARY MUSHROOMS & FENNEL (2 -> 47 TOTAL!) ========================
  {
    id: 'veg_mushroom',
    shortLabel: 'Mushrooms',
    name: 'Procedural Culinary Mushroom Cluster',
    subGroup: 'Culinary Fungi',
    description: 'Sculpted woodland and culinary mushroom trio with domed velvety caps, recessed underside gill lamellae, and tapered stipes.',
    archetype: 'bud_mushroom',
    subType: 'mushroom',
    skinPattern: 'mushroom_cap',
    roughness: 0.72,
    clearcoat: 0.08,
    lengthM: 0.14,
    radiusM: 0.056,
    massKg: 0.22,
    seed: 9046,
    cultivars: [
      { id: 'cremini_brown', label: 'Cremini Baby Bella', primaryHex: '#8c694c', secondaryHex: '#5a402c', leafHex: '#4c3426', stemHex: '#e6ded0', detailVar: 0.2 },
      { id: 'giant_portobello', label: 'Giant Portobello', primaryHex: '#76563c', secondaryHex: '#4a3222', leafHex: '#322018', stemHex: '#dfd6c6', detailVar: 0.5 },
      { id: 'white_button', label: 'White Button Trio', primaryHex: '#f0ece4', secondaryHex: '#d2cab8', leafHex: '#b8968a', stemHex: '#f2eee6', detailVar: 0.15 },
      { id: 'shiitake_woodland', label: 'Woodland Shiitake', primaryHex: '#643f26', secondaryHex: '#caa47a', leafHex: '#d6c6a8', stemHex: '#c8b496', detailVar: 0.8 },
    ],
  },
  {
    id: 'veg_fennel',
    shortLabel: 'Florence Fennel',
    name: 'Procedural Florence Fennel Bulb & Fronds',
    subGroup: 'Bulb & Aromatic',
    description: 'Layered flattened ivory-jade Florence fennel bulb rising into crisp pale stalks crowned with feathery anise fronds.',
    archetype: 'bulb',
    subType: 'fennel',
    skinPattern: 'stalk_fibrous',
    roughness: 0.46,
    clearcoat: 0.24,
    lengthM: 0.24,
    radiusM: 0.054,
    massKg: 0.34,
    seed: 9047,
    cultivars: [
      { id: 'finocchio_bulb', label: 'Finocchio Classic', primaryHex: '#e8eee0', secondaryHex: '#b8d49c', leafHex: '#3f8434', leafSecondaryHex: '#78b45c', stemHex: '#a4ca84' },
      { id: 'bronze_fennel', label: 'Bronze Leaf Fennel', primaryHex: '#dce4cc', secondaryHex: '#9cb682', leafHex: '#5e5632', leafSecondaryHex: '#8e7c4c', stemHex: '#94a672' },
      { id: 'sweet_anise', label: 'Sweet Anise Bulb', primaryHex: '#f0f2e8', secondaryHex: '#c4dcac', leafHex: '#468c38', leafSecondaryHex: '#82bc66', stemHex: '#b0d492' },
    ],
  },
];

function createVegetableAssetDefinition(bp: VegetableBlueprint): CustomParametricAssetDefinition {
  const maxCultivarIdx = Math.max(0, bp.cultivars.length - 1);
  const cultivarLabelList = bp.cultivars.map((c, idx) => `${idx}=${c.label.split(' ')[0]}`).join(' ');
  const habitat = getVegetableHabitatProfile(bp.archetype, bp.subType);
  const defaultCutaway = habitat.isUnderground ? 0.75 : 0.0;

  const makeStageRecipe = (
    cult: CultivarPresetSpec,
    idx: number,
    presetSuffix: string,
    titleSuffix: string,
    growthStage: number,
    soilCutaway = defaultCutaway,
  ) =>
    makeCustomRecipe({
      customAssetId: bp.id,
      presetId: `${bp.id}_${presetSuffix}`,
      name: `${cult.label} ${bp.shortLabel}${titleSuffix}`,
      seed: bp.seed + idx * 17,
      geometryParams: {
        growthStage,
        cultivar: idx,
        ...(habitat.isUnderground ? { soilCutaway } : { cropYield: 1.0 }),
        sizeScale: 1.0,
        foliageAmount: 0.95,
        detailVar: cult.detailVar ?? 0.5,
      },
      baseColor: cult.primaryHex,
      accentColor: cult.leafHex,
      roughness: bp.roughness,
      metalness: 0.0,
      clearcoat: bp.clearcoat,
      colliderStrategy: 'convex_hull',
      massKg: Math.max(0.8, bp.massKg + 1.2),
      foleyProfile: 'hollow_wood',
    });

  const primaryCult = bp.cultivars[0];
  const presets = [
    ...bp.cultivars.map((cult, idx) => ({
      id: `${bp.id}_${cult.id}`,
      label: cult.label,
      recipe: makeStageRecipe(cult, idx, cult.id, '', 1.0),
    })),
    {
      id: `${bp.id}_seedling`,
      label: habitat.isFungi ? 'Mycelium Pins' : 'Seedling Sprout',
      recipe: makeStageRecipe(
        primaryCult,
        0,
        'seedling',
        habitat.isFungi ? ' (Pins)' : ' (Seedling)',
        0.08,
      ),
    },
    {
      id: `${bp.id}_midgrowth`,
      label: habitat.hasBlossoms ? 'Flowering Stage' : 'Mid-Growth',
      recipe: makeStageRecipe(
        primaryCult,
        0,
        'midgrowth',
        habitat.hasBlossoms ? ' (Flowering)' : ' (Mid-Growth)',
        0.64,
      ),
    },
  ];

  return {
    id: bp.id,
    shortLabel: bp.shortLabel,
    name: bp.name,
    category: 'Vegetables',
    description: `${bp.subGroup} (${habitat.habitatLabel}) — ${bp.description} Grows from seedling to harvest.`,
    sliders: [
      {
        key: 'growthStage',
        label: habitat.isFungi ? 'Flush Stage (0=Pins · 1=Harvest)' : 'Growth Stage (0=Seedling · 1=Harvest)',
        min: 0.0,
        max: 1.0,
        step: 0.05,
      },
      { key: 'cultivar', label: `Cultivar (${cultivarLabelList})`, min: 0, max: maxCultivarIdx, step: 1 },
      habitat.isUnderground
        ? { key: 'soilCutaway', label: 'Soil Cutaway (0=Mound · 1=Roots)', min: 0.0, max: 1.0, step: 0.25 }
        : { key: 'cropYield', label: 'Crop Yield / Fruit Load', min: 0.5, max: 1.4, step: 0.1 },
      { key: 'sizeScale', label: 'Plant Scale', min: 0.75, max: 1.35, step: 0.05, unit: '×' },
      { key: 'foliageAmount', label: 'Canopy & Leaf Fullness', min: 0.3, max: 1.3, step: 0.1 },
      { key: 'detailVar', label: 'Organic Form Variation', min: 0.0, max: 1.0, step: 0.05 },
    ],
    presets,
    generate(recipe) {
      const g = recipe.geometryParams;
      const growthStage = THREE.MathUtils.clamp(g.growthStage ?? 1.0, 0, 1);
      const cultIdx = Math.max(0, Math.min(maxCultivarIdx, Math.round(g.cultivar ?? 0)));
      const cult = bp.cultivars[cultIdx] ?? bp.cultivars[0];
      const sizeScale = THREE.MathUtils.clamp(g.sizeScale ?? 1.0, 0.75, 1.35);
      const soilCutaway = THREE.MathUtils.clamp(g.soilCutaway ?? defaultCutaway, 0, 1);
      const cropYield = THREE.MathUtils.clamp(g.cropYield ?? 1.0, 0.5, 1.4);
      const foliageAmount = THREE.MathUtils.clamp(g.foliageAmount ?? 0.95, 0.3, 1.3);
      const detailVar = THREE.MathUtils.clamp(g.detailVar ?? cult.detailVar ?? 0.5, 0, 1);

      const built = buildPlantedVegetable({
        archetype: bp.archetype,
        subType: bp.subType,
        skinPattern: bp.skinPattern,
        primaryHex: cult.primaryHex,
        secondaryHex: cult.secondaryHex,
        crownHex: cult.crownHex,
        leafHex: cult.leafHex,
        leafSecondaryHex: cult.leafSecondaryHex,
        stemHex: cult.stemHex,
        roughness: bp.roughness,
        clearcoat: bp.clearcoat,
        lengthM: bp.lengthM,
        radiusM: bp.radiusM,
        lobeCount: bp.lobeCount,
        lobeDepth: bp.lobeDepth,
        bendAmount: bp.bendAmount,
        seed: recipe.seed,
        sizeScale,
        ripeness: cult.ripeness ?? 0.5,
        foliageAmount,
        detailVar,
        growthStage,
        soilCutaway,
        cropYield,
      });

      const applyExplode = (explodeM: number) => {
        built.plantTier.position.y = explodeM * 0.28;
        built.cropTier.position.y = explodeM * 0.56;
      };
      applyExplode(recipe.constructionTiers.explodeM);

      const gripY = Number(Math.max(0.12, built.habitat.maturePlantHeightM * 0.42 * sizeScale * (0.35 + 0.65 * growthStage)).toFixed(4));
      const gripX = Number((built.habitat.bedRadiusM * 0.72 * sizeScale).toFixed(4));
      const vrmAnchors: VrmAnchor[] = [
        { id: `${bp.id}_hand_grip_r`, role: 'hand_grip_r', position: [gripX, gripY, 0], rotationEuler: [0, 0, -Math.PI * 0.5] },
        { id: `${bp.id}_hand_grip_l`, role: 'hand_grip_l', position: [-gripX, gripY, 0], rotationEuler: [0, 0, Math.PI * 0.5] },
      ];

      const estimatedDay = Math.max(1, Math.round(growthStage * built.habitat.daysToHarvest));
      const maxReadyCount = getHarvestUnitYield(built.habitat.kind, bp.subType, cropYield);
      const kcalPerUnit = getVegetableKcal(bp.subType);
      const harvestSim = new VegetableHarvestSim({
        vegName: bp.shortLabel,
        kcalPerUnit,
        maxReadyCount,
        growthStage01: growthStage,
        initialBasket: harvestBasketStore.get(bp.id),
      });

      const persistBasket = () => {
        harvestBasketStore.set(bp.id, harvestSim.getBasketState());
      };

      const syncCropVisuals = () => {
        const snap = harvestSim.getSnapshot();
        built.cropTier.visible = !snap.isHarvested;
        if (!snap.isHarvested && snap.maxReadyCount > 1 && snap.readyCount > 0 && snap.readyCount < snap.maxReadyCount) {
          const remainFrac = 0.72 + 0.28 * (snap.readyCount / snap.maxReadyCount);
          built.cropTier.scale.setScalar(remainFrac);
        } else {
          built.cropTier.scale.setScalar(1);
        }
      };

      const buildOverlaySnapshot = () => ({
        kind: 'vegetable_growth' as const,
        vegName: bp.shortLabel,
        habitatLabel: built.habitat.habitatLabel,
        stageName: built.curves.stageName,
        growthStage01: growthStage,
        estimatedDay,
        daysToHarvest: built.habitat.daysToHarvest,
        isUnderground: built.habitat.isUnderground,
        isFungi: built.habitat.isFungi,
        soilCutaway,
        ...harvestSim.getSnapshot(),
      });

      return {
        root: built.root,
        vrmAnchors,
        needsContinuousLoop: false,
        interactiveBridge: {
          getState: () => buildOverlaySnapshot(),
          dispatchAction: (action) => {
            if (action === 'harvest_crop') {
              const res = harvestSim.harvestAll();
              persistBasket();
              syncCropVisuals();
              return { toast: res.message };
            }
            if (action === 'eat_veg') {
              const res = harvestSim.eatOne();
              persistBasket();
              return { toast: res.message };
            }
            if (action === 'regrow_crop') {
              const res = harvestSim.regrow();
              syncCropVisuals();
              return { toast: res.message };
            }
            return undefined;
          },
          handlePointerHit: (hit) => {
            const hitObj = hit.object;
            const isCropMesh =
              hitObj.name === 'veg_harvest_crop_mesh' || hitObj.parent === built.cropTier;
            if (!isCropMesh) return { handled: false };
            const res = harvestSim.harvestOne();
            persistBasket();
            syncCropVisuals();
            return { handled: true, toast: res.message };
          },
        },
        update: (_dt, _elapsed, explodeM) => {
          applyExplode(explodeM);
        },
        dispose: () => built.disposables.forEach((d) => d.dispose()),
      };
    },
    generateThreeModuleBody(recipe) {
      const s = THREE.MathUtils.clamp(recipe.geometryParams.sizeScale ?? 1.0, 0.75, 1.35);
      const gs = THREE.MathUtils.clamp(recipe.geometryParams.growthStage ?? 1.0, 0, 1);
      const bedR = (habitat.bedRadiusM * s).toFixed(3);
      const plantH = (habitat.maturePlantHeightM * s * (0.18 + 0.82 * gs)).toFixed(3);
      return `
  const soilBed = new THREE.Mesh(new THREE.CylinderGeometry(${(habitat.bedRadiusM * 0.85 * s).toFixed(3)}, ${bedR}, ${(0.1 * s).toFixed(3)}, 24), secondaryMat);
  soilBed.position.y = ${(0.05 * s).toFixed(3)};
  const plantCanopy = new THREE.Mesh(new THREE.ConeGeometry(${(habitat.bedRadiusM * 0.62 * s * (0.3 + 0.7 * gs)).toFixed(3)}, ${plantH}, 14), accentMat);
  plantCanopy.position.y = ${(0.1 * s + habitat.maturePlantHeightM * s * (0.18 + 0.82 * gs) * 0.5).toFixed(3)};
  root.add(soilBed, plantCanopy);`;
    },
  };
}

export const VEGETABLE_CUSTOM_ASSETS: CustomParametricAssetDefinition[] =
  VEGETABLE_BLUEPRINTS.map(createVegetableAssetDefinition);

export const VEGETABLE_ASSET_IDS: readonly string[] = VEGETABLE_BLUEPRINTS.map((b) => b.id);
