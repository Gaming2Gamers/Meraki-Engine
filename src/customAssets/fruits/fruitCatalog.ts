import * as THREE from 'three';
import { CustomParametricAssetDefinition } from '../types';
import { makeCustomRecipe } from '../recipeHelper';
import { VrmAnchor } from '../../types/recipe';
import {
  VegetableFoodBasketState,
  VegetableHarvestSim,
} from '../vegetables/vegetableGrowthEngine';
import { foleySynth } from '../../audio/foleySynth';
import {
  FruitDropSim,
  FruitHabitatKind,
  FruitShapeArchetype,
  getFruitHabitatProfile,
  getFruitKcal,
} from './fruitGrowthEngine';
import { buildPlantedFruit } from './fruitPlantBuilder';
import { FruitSkinPattern } from './fruitTextures';

const fruitHarvestBasketStore = new Map<string, VegetableFoodBasketState>();

export function resetFruitHarvestBaskets(): void {
  fruitHarvestBasketStore.clear();
}

interface FruitCultivarSpec {
  id: string;
  label: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex?: string;
  leafHex: string;
  barkHex?: string;
  blossomHex?: string;
}

interface FruitBlueprint {
  id: string;
  shortLabel: string;
  name: string;
  subGroup: string;
  description: string;
  habitatKind: FruitHabitatKind;
  shape: FruitShapeArchetype;
  subType: string;
  skinPattern: FruitSkinPattern;
  roughness: number;
  clearcoat: number;
  fruitRadiusM: number;
  fruitLengthM: number;
  massKg: number;
  seed: number;
  cultivars: FruitCultivarSpec[];
}

const FRUIT_BLUEPRINTS: FruitBlueprint[] = [
  // ======================== 1. ORCHARD POME & STONE FRUITS (11) ========================
  {
    id: 'fruit_apple',
    shortLabel: 'Apple',
    name: 'Procedural Orchard Apple Tree & Crisp Pomes',
    subGroup: 'Orchard Fruit',
    description: 'Dwarf orchard apple tree growing from sapling sprout through pink spring blossoms to crisp sun-blushed apples.',
    habitatKind: 'orchard_tree',
    shape: 'pome',
    subType: 'apple',
    skinPattern: 'pome_blush',
    roughness: 0.24,
    clearcoat: 0.62,
    fruitRadiusM: 0.044,
    fruitLengthM: 0.084,
    massKg: 12.0,
    seed: 14001,
    cultivars: [
      { id: 'honeycrisp', label: 'Honeycrisp Red', primaryHex: '#d42c2a', secondaryHex: '#f0b844', accentHex: '#f8e6a8', leafHex: '#3c7a2f' },
      { id: 'granny_smith', label: 'Granny Smith Green', primaryHex: '#68b836', secondaryHex: '#92d64c', accentHex: '#d9f2a0', leafHex: '#326f2a' },
      { id: 'golden_delicious', label: 'Golden Delicious', primaryHex: '#e6c238', secondaryHex: '#f2dc64', accentHex: '#fff0a4', leafHex: '#428032' },
    ],
  },
  {
    id: 'fruit_pear',
    shortLabel: 'Pear',
    name: 'Procedural Orchard Pear Tree & Sweet Pears',
    subGroup: 'Orchard Fruit',
    description: 'Sculpted tapered orchard pears hanging from woody fruiting spurs with glossy green foliage and spring blooms.',
    habitatKind: 'orchard_tree',
    shape: 'pear',
    subType: 'pear',
    skinPattern: 'pome_blush',
    roughness: 0.36,
    clearcoat: 0.34,
    fruitRadiusM: 0.042,
    fruitLengthM: 0.105,
    massKg: 11.5,
    seed: 14002,
    cultivars: [
      { id: 'bartlett_gold', label: 'Bartlett Gold', primaryHex: '#b8cc3e', secondaryHex: '#e0b83a', accentHex: '#f2e088', leafHex: '#38762d' },
      { id: 'red_anjou', label: 'Red Anjou', primaryHex: '#9e262b', secondaryHex: '#c64b34', accentHex: '#e2a264', leafHex: '#356d2a' },
      { id: 'bosc_russet', label: 'Golden Bosc', primaryHex: '#b8823c', secondaryHex: '#946228', accentHex: '#d8b46e', leafHex: '#3c742e' },
    ],
  },
  {
    id: 'fruit_peach',
    shortLabel: 'Peach',
    name: 'Procedural Sun-Blushed Peach Tree',
    subGroup: 'Stone Fruit',
    description: 'Velvety peach tree laden with suture-creased sunset peaches transitioning from pale blossoms to juicy summer harvest.',
    habitatKind: 'orchard_tree',
    shape: 'drupe',
    subType: 'peach',
    skinPattern: 'pome_blush',
    roughness: 0.68,
    clearcoat: 0.08,
    fruitRadiusM: 0.043,
    fruitLengthM: 0.086,
    massKg: 11.0,
    seed: 14003,
    cultivars: [
      { id: 'georgia_belle', label: 'Georgia Sunset', primaryHex: '#f07842', secondaryHex: '#d93232', accentHex: '#fad07c', leafHex: '#438232', blossomHex: '#f8b4cc' },
      { id: 'white_donut', label: 'White Nectar Peach', primaryHex: '#f2d2c0', secondaryHex: '#e26a74', accentHex: '#fff0e4', leafHex: '#407e30', blossomHex: '#fbd0de' },
      { id: 'golden_elberta', label: 'Elberta Gold', primaryHex: '#f4a234', secondaryHex: '#df482c', accentHex: '#fce086', leafHex: '#458434', blossomHex: '#f6a8c4' },
    ],
  },
  {
    id: 'fruit_plum',
    shortLabel: 'Plum',
    name: 'Procedural Velvety Orchard Plum Tree',
    subGroup: 'Stone Fruit',
    description: 'Dwarf plum tree producing frosty-bloomed indigo, ruby, and golden mirabelle plums on arched fruiting limbs.',
    habitatKind: 'orchard_tree',
    shape: 'drupe',
    subType: 'plum',
    skinPattern: 'berry_bloom',
    roughness: 0.36,
    clearcoat: 0.42,
    fruitRadiusM: 0.034,
    fruitLengthM: 0.072,
    massKg: 10.5,
    seed: 14004,
    cultivars: [
      { id: 'santa_rosa', label: 'Santa Rosa Purple', primaryHex: '#5a1e52', secondaryHex: '#8d5d96', leafHex: '#346e2b' },
      { id: 'damson_indigo', label: 'Damson Blue-Black', primaryHex: '#2f2454', secondaryHex: '#6c68a2', leafHex: '#326a2a' },
      { id: 'mirabelle_gold', label: 'Golden Mirabelle', primaryHex: '#e6b834', secondaryHex: '#f08642', leafHex: '#407c30' },
    ],
  },
  {
    id: 'fruit_cherry',
    shortLabel: 'Cherry',
    name: 'Procedural Twin-Stem Orchard Cherry Tree',
    subGroup: 'Stone Fruit',
    description: 'Blossoming sakura-to-harvest cherry tree hanging glossy twin-stemmed cherries in dense orchard clusters.',
    habitatKind: 'orchard_tree',
    shape: 'cherry_pair',
    subType: 'cherry',
    skinPattern: 'berry_bloom',
    roughness: 0.18,
    clearcoat: 0.82,
    fruitRadiusM: 0.017,
    fruitLengthM: 0.034,
    massKg: 11.0,
    seed: 14005,
    cultivars: [
      { id: 'bing_crimson', label: 'Bing Deep Crimson', primaryHex: '#940e24', secondaryHex: '#c82038', leafHex: '#35742c', blossomHex: '#ffdbe8' },
      { id: 'rainier_blush', label: 'Rainier Gold-Blush', primaryHex: '#f0c858', secondaryHex: '#e03e44', leafHex: '#3b7b2f', blossomHex: '#ffe8f0' },
      { id: 'morello_tart', label: 'Morello Ruby', primaryHex: '#c41626', secondaryHex: '#e83440', leafHex: '#34722a', blossomHex: '#ffd2e2' },
    ],
  },
  {
    id: 'fruit_apricot',
    shortLabel: 'Apricot',
    name: 'Procedural Sun-Ripened Apricot Tree',
    subGroup: 'Stone Fruit',
    description: 'Warm golden-orange apricot orchard tree with heart-shaped leaves and sun-kissed velvety summer stone fruit.',
    habitatKind: 'orchard_tree',
    shape: 'drupe',
    subType: 'apricot',
    skinPattern: 'pome_blush',
    roughness: 0.58,
    clearcoat: 0.14,
    fruitRadiusM: 0.032,
    fruitLengthM: 0.066,
    massKg: 10.5,
    seed: 14006,
    cultivars: [
      { id: 'blenheim_gold', label: 'Blenheim Orange', primaryHex: '#f09428', secondaryHex: '#e4582e', accentHex: '#fbd682', leafHex: '#3f7f30' },
      { id: 'moorpark_amber', label: 'Moorpark Amber', primaryHex: '#e68222', secondaryHex: '#d44828', accentHex: '#f8c868', leafHex: '#3b7a2d' },
      { id: 'aprium_blush', label: 'Ruby Blush Aprium', primaryHex: '#e86832', secondaryHex: '#c82a34', accentHex: '#f4b068', leafHex: '#3d7c2e' },
    ],
  },
  {
    id: 'fruit_fig',
    shortLabel: 'Fig',
    name: 'Procedural Mediterranean Fig Tree',
    subGroup: 'Orchard Fruit',
    description: 'Teardrop-shaped Mission and Kadota figs ripening along sunlit branches of a sculpted Mediterranean fig tree.',
    habitatKind: 'orchard_tree',
    shape: 'fig',
    subType: 'fig',
    skinPattern: 'berry_bloom',
    roughness: 0.44,
    clearcoat: 0.24,
    fruitRadiusM: 0.032,
    fruitLengthM: 0.082,
    massKg: 10.5,
    seed: 14007,
    cultivars: [
      { id: 'black_mission', label: 'Black Mission Purple', primaryHex: '#3e2046', secondaryHex: '#6c4276', leafHex: '#346d2c' },
      { id: 'kadota_green', label: 'Kadota Honey Green', primaryHex: '#84a83e', secondaryHex: '#c2cc62', leafHex: '#3a7430' },
      { id: 'brown_turkey', label: 'Brown Turkey Mahogany', primaryHex: '#7c4434', secondaryHex: '#a46a4a', leafHex: '#36702e' },
    ],
  },
  {
    id: 'fruit_pomegranate',
    shortLabel: 'Pomegranate',
    name: 'Procedural Crowned Pomegranate Tree',
    subGroup: 'Orchard Fruit',
    description: 'Ornamental pomegranate tree bearing fluted ruby-leathered fruits crowned with star calyxes.',
    habitatKind: 'orchard_tree',
    shape: 'pomegranate',
    subType: 'pomegranate',
    skinPattern: 'pomegranate_leather',
    roughness: 0.36,
    clearcoat: 0.34,
    fruitRadiusM: 0.048,
    fruitLengthM: 0.092,
    massKg: 11.5,
    seed: 14008,
    cultivars: [
      { id: 'wonderful_ruby', label: 'Wonderful Ruby', primaryHex: '#b41e2e', secondaryHex: '#dc443c', accentHex: '#e69852', leafHex: '#3b7c2d', blossomHex: '#f04e26' },
      { id: 'eversweet_rose', label: 'Eversweet Rose', primaryHex: '#d84a54', secondaryHex: '#f08868', accentHex: '#f6c286', leafHex: '#408230', blossomHex: '#f66438' },
      { id: 'parfianka_garnet', label: 'Parfianka Garnet', primaryHex: '#8c1626', secondaryHex: '#c42e38', accentHex: '#dc7c48', leafHex: '#36742a', blossomHex: '#e64222' },
    ],
  },
  {
    id: 'fruit_persimmon',
    shortLabel: 'Persimmon',
    name: 'Procedural Autumn Persimmon Tree',
    subGroup: 'Orchard Fruit',
    description: 'Vibrant pumpkin-orange Fuyu and Hachiya persimmons glowing glossy-bright along sculpted orchard boughs.',
    habitatKind: 'orchard_tree',
    shape: 'pome',
    subType: 'persimmon',
    skinPattern: 'tropical_smooth',
    roughness: 0.22,
    clearcoat: 0.68,
    fruitRadiusM: 0.044,
    fruitLengthM: 0.074,
    massKg: 11.0,
    seed: 14009,
    cultivars: [
      { id: 'fuyu_tangerine', label: 'Fuyu Flat Tangerine', primaryHex: '#ea6618', secondaryHex: '#f4902a', leafHex: '#3e782a' },
      { id: 'hachiya_vermilion', label: 'Hachiya Vermilion', primaryHex: '#df4616', secondaryHex: '#f07424', leafHex: '#3a7228' },
      { id: 'chocolate_kaki', label: 'Autumn Kaki Gold', primaryHex: '#e68420', secondaryHex: '#c85418', leafHex: '#447e2e' },
    ],
  },
  {
    id: 'fruit_quince',
    shortLabel: 'Quince',
    name: 'Procedural Fragrant Golden Quince Tree',
    subGroup: 'Orchard Fruit',
    description: 'Heirloom lemon-gold aromatic quince tree producing plump ribbed golden pomes from pale pink spring blossoms.',
    habitatKind: 'orchard_tree',
    shape: 'pear',
    subType: 'quince',
    skinPattern: 'pome_blush',
    roughness: 0.56,
    clearcoat: 0.14,
    fruitRadiusM: 0.045,
    fruitLengthM: 0.102,
    massKg: 11.0,
    seed: 14010,
    cultivars: [
      { id: 'smyrna_gold', label: 'Smyrna Lemon-Gold', primaryHex: '#e4c830', secondaryHex: '#c8b024', accentHex: '#f6e478', leafHex: '#3e7832' },
      { id: 'pineapple_quince', label: 'Pineapple Quince', primaryHex: '#ecd244', secondaryHex: '#d4b82e', accentHex: '#faf092', leafHex: '#427c34' },
      { id: 'aromata_green', label: 'Aromata Sun-Green', primaryHex: '#bcc83e', secondaryHex: '#e2cc38', accentHex: '#f0e47a', leafHex: '#3a742e' },
    ],
  },
  {
    id: 'fruit_avocado',
    shortLabel: 'Avocado',
    name: 'Procedural Hass Avocado Orchard Tree',
    subGroup: 'Orchard Fruit',
    description: 'Subtropical evergreen avocado tree laden with pear-shaped buttery Hass, Fuerte, and Reed avocados.',
    habitatKind: 'tropical_tree',
    shape: 'avocado',
    subType: 'avocado',
    skinPattern: 'citrus_dimpled',
    roughness: 0.52,
    clearcoat: 0.24,
    fruitRadiusM: 0.042,
    fruitLengthM: 0.112,
    massKg: 13.0,
    seed: 14011,
    cultivars: [
      { id: 'hass_pebbled', label: 'Hass Deep Emerald-Black', primaryHex: '#2f4424', secondaryHex: '#1f2b18', leafHex: '#2a6626' },
      { id: 'fuerte_green', label: 'Fuerte Smooth Green', primaryHex: '#4a7c2c', secondaryHex: '#365e20', leafHex: '#2e6c28' },
      { id: 'bacon_bright', label: 'Bacon Grove Green', primaryHex: '#5c8e32', secondaryHex: '#3d6624', leafHex: '#32722a' },
    ],
  },

  // ======================== 2. CITRUS TREES (6) ========================
  {
    id: 'fruit_orange',
    shortLabel: 'Orange',
    name: 'Procedural Valencia & Navel Orange Tree',
    subGroup: 'Citrus Fruit',
    description: 'Fragrant evergreen citrus tree producing dimpled sun-drenched oranges and creamy white orange blossoms.',
    habitatKind: 'citrus_tree',
    shape: 'citrus',
    subType: 'orange',
    skinPattern: 'citrus_dimpled',
    roughness: 0.34,
    clearcoat: 0.42,
    fruitRadiusM: 0.044,
    fruitLengthM: 0.088,
    massKg: 11.5,
    seed: 14012,
    cultivars: [
      { id: 'navel_bright', label: 'Washington Navel', primaryHex: '#f27c14', secondaryHex: '#d45a0c', leafHex: '#2b6e24' },
      { id: 'blood_orange', label: 'Moro Blood Orange', primaryHex: '#dc461c', secondaryHex: '#a41e22', leafHex: '#286822' },
      { id: 'cara_cara', label: 'Cara Cara Sunset', primaryHex: '#f06e1e', secondaryHex: '#ce4c14', leafHex: '#2d7226' },
    ],
  },
  {
    id: 'fruit_lemon',
    shortLabel: 'Lemon',
    name: 'Procedural Eureka & Meyer Lemon Tree',
    subGroup: 'Citrus Fruit',
    description: 'Sunlit potted-to-orchard lemon tree bearing dimpled bright-yellow nipple-tipped lemons and waxy green leaves.',
    habitatKind: 'citrus_tree',
    shape: 'citrus',
    subType: 'lemon',
    skinPattern: 'citrus_dimpled',
    roughness: 0.32,
    clearcoat: 0.45,
    fruitRadiusM: 0.036,
    fruitLengthM: 0.092,
    massKg: 10.5,
    seed: 14013,
    cultivars: [
      { id: 'eureka_yellow', label: 'Eureka Bright Yellow', primaryHex: '#f5d824', secondaryHex: '#d8b416', leafHex: '#2f7426' },
      { id: 'meyer_gold', label: 'Meyer Sweet Gold', primaryHex: '#f4bc22', secondaryHex: '#dc9616', leafHex: '#2d7024' },
      { id: 'amalfi_sfusato', label: 'Amalfi Coastal Lemon', primaryHex: '#f7e242', secondaryHex: '#dec222', leafHex: '#337a29' },
    ],
  },
  {
    id: 'fruit_lime',
    shortLabel: 'Lime',
    name: 'Procedural Persian & Key Lime Tree',
    subGroup: 'Citrus Fruit',
    description: 'Zesty aromatic lime tree producing vibrant emerald-green dimpled citrus orbs across lush evergreen boughs.',
    habitatKind: 'citrus_tree',
    shape: 'citrus',
    subType: 'lime',
    skinPattern: 'citrus_dimpled',
    roughness: 0.30,
    clearcoat: 0.48,
    fruitRadiusM: 0.031,
    fruitLengthM: 0.074,
    massKg: 10.0,
    seed: 14014,
    cultivars: [
      { id: 'persian_emerald', label: 'Persian Emerald Lime', primaryHex: '#48a426', secondaryHex: '#2e7818', leafHex: '#266420' },
      { id: 'key_lime', label: 'Florida Key Lime', primaryHex: '#7ac02c', secondaryHex: '#52941e', leafHex: '#2c6c24' },
      { id: 'kaffir_lime', label: 'Makrut Kaffir Lime', primaryHex: '#3e8c24', secondaryHex: '#245e16', leafHex: '#245c1e' },
    ],
  },
  {
    id: 'fruit_grapefruit',
    shortLabel: 'Grapefruit',
    name: 'Procedural Ruby Red Grapefruit Tree',
    subGroup: 'Citrus Fruit',
    description: 'Generous orchard citrus tree laden with oversized rose-blushed ruby and golden pomelo grapefruits.',
    habitatKind: 'citrus_tree',
    shape: 'citrus',
    subType: 'grapefruit',
    skinPattern: 'citrus_dimpled',
    roughness: 0.34,
    clearcoat: 0.40,
    fruitRadiusM: 0.054,
    fruitLengthM: 0.104,
    massKg: 12.5,
    seed: 14015,
    cultivars: [
      { id: 'ruby_red', label: 'Rio Ruby Red', primaryHex: '#f09248', secondaryHex: '#dc4e44', leafHex: '#2d7025' },
      { id: 'marsh_gold', label: 'Marsh Sun Gold', primaryHex: '#f2cc42', secondaryHex: '#dfa824', leafHex: '#2f7426' },
      { id: 'pomelo_jade', label: 'Honey Pomelo', primaryHex: '#c4d84c', secondaryHex: '#94b232', leafHex: '#2b6c24' },
    ],
  },
  {
    id: 'fruit_tangerine',
    shortLabel: 'Tangerine',
    name: 'Procedural Sweet Mandarin Tangerine Tree',
    subGroup: 'Citrus Fruit',
    description: 'Compact mandarin citrus tree overflowing with vibrant reddish-orange oblate tangerines and clementines.',
    habitatKind: 'citrus_tree',
    shape: 'citrus',
    subType: 'tangerine',
    skinPattern: 'citrus_dimpled',
    roughness: 0.30,
    clearcoat: 0.48,
    fruitRadiusM: 0.036,
    fruitLengthM: 0.064,
    massKg: 10.5,
    seed: 14016,
    cultivars: [
      { id: 'clementine_bright', label: 'Sweet Clementine', primaryHex: '#f46812', secondaryHex: '#d6460a', leafHex: '#2c6e24' },
      { id: 'satsuma_honey', label: 'Satsuma Mandarin', primaryHex: '#f47e18', secondaryHex: '#dc5a10', leafHex: '#2f7226' },
      { id: 'sumo_dekopon', label: 'Sumo Dekopon', primaryHex: '#f28816', secondaryHex: '#d8620c', leafHex: '#2a6a22' },
    ],
  },
  {
    id: 'fruit_yuzu',
    shortLabel: 'Yuzu',
    name: 'Procedural Japanese Aromatic Yuzu Citrus Tree',
    subGroup: 'Citrus Fruit',
    description: 'Fragrant Japanese yuzu citrus tree producing deeply dimpled golden-yellow culinary citrus fruits.',
    habitatKind: 'citrus_tree',
    shape: 'citrus',
    subType: 'yuzu',
    skinPattern: 'citrus_dimpled',
    roughness: 0.40,
    clearcoat: 0.34,
    fruitRadiusM: 0.038,
    fruitLengthM: 0.072,
    massKg: 10.5,
    seed: 14017,
    cultivars: [
      { id: 'ki_yuzu', label: 'Golden Ki-Yuzu', primaryHex: '#f2ca22', secondaryHex: '#d6a414', leafHex: '#2d6e26' },
      { id: 'ao_yuzu', label: 'Green Ao-Yuzu', primaryHex: '#66a82c', secondaryHex: '#467e1c', leafHex: '#296622' },
      { id: 'sudachi_lime', label: 'Tokushima Sudachi', primaryHex: '#4e9624', secondaryHex: '#326c18', leafHex: '#266020' },
    ],
  },

  // ======================== 3. TROPICAL TREES, PALMS & BANANAS (7) ========================
  {
    id: 'fruit_banana',
    shortLabel: 'Banana',
    name: 'Procedural Tropical Banana Plant & Hanging Hands',
    subGroup: 'Tropical Fruit',
    description: 'Broad-leafed tropical banana stalk producing a curved fruiting rack with multi-finger banana hands and purple bell blossom.',
    habitatKind: 'banana_plant',
    shape: 'banana_hand',
    subType: 'banana',
    skinPattern: 'tropical_smooth',
    roughness: 0.42,
    clearcoat: 0.22,
    fruitRadiusM: 0.022,
    fruitLengthM: 0.175,
    massKg: 18.0,
    seed: 14018,
    cultivars: [
      { id: 'cavendish_yellow', label: 'Cavendish Sun Yellow', primaryHex: '#f4d432', secondaryHex: '#d8b41e', leafHex: '#3c862c', barkHex: '#567a34' },
      { id: 'red_dacca', label: 'Red Dacca Maroon', primaryHex: '#a43032', secondaryHex: '#7a2024', leafHex: '#387e28', barkHex: '#5a5e34' },
      { id: 'plantain_green', label: 'Caribbean Green Plantain', primaryHex: '#7eb234', secondaryHex: '#588622', leafHex: '#3a842a', barkHex: '#507430' },
    ],
  },
  {
    id: 'fruit_mango',
    shortLabel: 'Mango',
    name: 'Procedural Tropical Mango Tree',
    subGroup: 'Tropical Fruit',
    description: 'Lush tropical mango canopy hanging sun-blushed golden-crimson kidney-shaped mangoes on long slender pedicels.',
    habitatKind: 'tropical_tree',
    shape: 'mango',
    subType: 'mango',
    skinPattern: 'pome_blush',
    roughness: 0.28,
    clearcoat: 0.56,
    fruitRadiusM: 0.044,
    fruitLengthM: 0.118,
    massKg: 13.5,
    seed: 14019,
    cultivars: [
      { id: 'tommy_atkins', label: 'Sunset Crimson-Gold', primaryHex: '#f09424', secondaryHex: '#d82e30', accentHex: '#fae062', leafHex: '#2f7228' },
      { id: 'ataulfo_honey', label: 'Ataulfo Honey Gold', primaryHex: '#f6c228', secondaryHex: '#e49818', accentHex: '#fff084', leafHex: '#34782a' },
      { id: 'kent_emerald', label: 'Kent Tropical Green-Red', primaryHex: '#6ea830', secondaryHex: '#d83834', accentHex: '#f2c848', leafHex: '#2d6e26' },
    ],
  },
  {
    id: 'fruit_coconut',
    shortLabel: 'Coconut',
    name: 'Procedural Coastal Dwarf Coconut Palm',
    subGroup: 'Tropical Palm',
    description: 'Arching coastal coconut palm with feathered tropical fronds sheltering heavy fibrous coconut clusters at the crown.',
    habitatKind: 'coconut_palm',
    shape: 'coconut',
    subType: 'coconut',
    skinPattern: 'coconut_husk',
    roughness: 0.72,
    clearcoat: 0.08,
    fruitRadiusM: 0.068,
    fruitLengthM: 0.148,
    massKg: 24.0,
    seed: 14020,
    cultivars: [
      { id: 'young_green', label: 'Young Tropical Green', primaryHex: '#5ea032', secondaryHex: '#3e7420', leafHex: '#3b822a', barkHex: '#847058' },
      { id: 'golden_king', label: 'Malayan Golden King', primaryHex: '#e2a628', secondaryHex: '#b87c18', leafHex: '#3e862c', barkHex: '#8a765c' },
      { id: 'mature_husk', label: 'Mature Brown Coir', primaryHex: '#7c5432', secondaryHex: '#52341c', leafHex: '#387e28', barkHex: '#7e6a54' },
    ],
  },
  {
    id: 'fruit_papaya',
    shortLabel: 'Papaya',
    name: 'Procedural Tropical Papaya Tree',
    subGroup: 'Tropical Fruit',
    description: 'Sun-loving tropical papaya tree bearing elongated fluted golden-amber papayas right beneath its umbrella foliage.',
    habitatKind: 'tropical_tree',
    shape: 'papaya',
    subType: 'papaya',
    skinPattern: 'tropical_smooth',
    roughness: 0.34,
    clearcoat: 0.40,
    fruitRadiusM: 0.048,
    fruitLengthM: 0.145,
    massKg: 13.0,
    seed: 14021,
    cultivars: [
      { id: 'solo_sunrise', label: 'Hawaiian Solo Gold', primaryHex: '#f09c20', secondaryHex: '#7eb234', leafHex: '#367c2c' },
      { id: 'maradol_amber', label: 'Maradol Sunset', primaryHex: '#ea7c1c', secondaryHex: '#d45818', leafHex: '#32762a' },
      { id: 'green_somtum', label: 'Thai Green Papaya', primaryHex: '#68a632', secondaryHex: '#487e22', leafHex: '#347a2a' },
    ],
  },
  {
    id: 'fruit_guava',
    shortLabel: 'Guava',
    name: 'Procedural Tropical Pink Guava Tree',
    subGroup: 'Tropical Fruit',
    description: 'Aromatic tropical guava tree producing fragrant lime-gold and rosy-blushed rounded guavas.',
    habitatKind: 'tropical_tree',
    shape: 'pome',
    subType: 'guava',
    skinPattern: 'tropical_smooth',
    roughness: 0.38,
    clearcoat: 0.30,
    fruitRadiusM: 0.036,
    fruitLengthM: 0.076,
    massKg: 11.0,
    seed: 14022,
    cultivars: [
      { id: 'tropical_pink', label: 'Tropical Lime-Blush', primaryHex: '#8cc43e', secondaryHex: '#e6786e', leafHex: '#36782c' },
      { id: 'mexican_cream', label: 'Mexican Cream Gold', primaryHex: '#e4cc44', secondaryHex: '#b8b836', leafHex: '#3a7c2e' },
      { id: 'strawberry_guava', label: 'Ruby Strawberry Guava', primaryHex: '#b82236', secondaryHex: '#8c1628', leafHex: '#2f6e28' },
    ],
  },
  {
    id: 'fruit_lychee',
    shortLabel: 'Lychee',
    name: 'Procedural Crimson Lychee Tree',
    subGroup: 'Tropical Fruit',
    description: 'Evergreen Asian lychee tree hanging clusters of textured coral-pink dimpled lychee shells.',
    habitatKind: 'tropical_tree',
    shape: 'citrus',
    subType: 'lychee',
    skinPattern: 'citrus_dimpled',
    roughness: 0.56,
    clearcoat: 0.18,
    fruitRadiusM: 0.024,
    fruitLengthM: 0.052,
    massKg: 11.5,
    seed: 14023,
    cultivars: [
      { id: 'mauritius_red', label: 'Mauritius Coral Red', primaryHex: '#dc3644', secondaryHex: '#b0202e', leafHex: '#2e6e26' },
      { id: 'brewster_rose', label: 'Brewster Deep Rose', primaryHex: '#c8263e', secondaryHex: '#94182a', leafHex: '#2b6824' },
      { id: 'hak_ip', label: 'Hak Ip Sunset', primaryHex: '#e45242', secondaryHex: '#c43428', leafHex: '#327228' },
    ],
  },
  {
    id: 'fruit_starfruit',
    shortLabel: 'Starfruit',
    name: 'Procedural Carambola Starfruit Tree',
    subGroup: 'Tropical Fruit',
    description: 'Sculptural 5-winged translucent-gold carambola starfruits hanging from a branching tropical orchard tree.',
    habitatKind: 'tropical_tree',
    shape: 'starfruit',
    subType: 'starfruit',
    skinPattern: 'tropical_smooth',
    roughness: 0.22,
    clearcoat: 0.72,
    fruitRadiusM: 0.042,
    fruitLengthM: 0.115,
    massKg: 11.5,
    seed: 14024,
    cultivars: [
      { id: 'golden_carambola', label: 'Golden Honey Carambola', primaryHex: '#f2c822', secondaryHex: '#84b42c', leafHex: '#387e2c', blossomHex: '#e6a8e8' },
      { id: 'green_tart', label: 'Emerald Tart Starfruit', primaryHex: '#92c432', secondaryHex: '#689c24', leafHex: '#347a2a', blossomHex: '#eab4ec' },
      { id: 'amber_sweet', label: 'B-10 Sweet Amber', primaryHex: '#f2a81e', secondaryHex: '#d48216', leafHex: '#3a822e', blossomHex: '#e2a2e6' },
    ],
  },

  // ======================== 4. BERRY BUSHES & BRAMBLE CANES (5) ========================
  {
    id: 'fruit_blueberry',
    shortLabel: 'Blueberry',
    name: 'Procedural Highbush Blueberry Shrub',
    subGroup: 'Berry Bush',
    description: 'Woody highbush blueberry shrub bursting with frosty sapphire-blue berry clusters and delicate white bell blossoms.',
    habitatKind: 'berry_bush',
    shape: 'berry_cluster',
    subType: 'blueberry',
    skinPattern: 'berry_bloom',
    roughness: 0.44,
    clearcoat: 0.28,
    fruitRadiusM: 0.013,
    fruitLengthM: 0.026,
    massKg: 3.2,
    seed: 14025,
    cultivars: [
      { id: 'duke_sapphire', label: 'Duke Frosted Blue', primaryHex: '#32488a', secondaryHex: '#7e9ad0', leafHex: '#367432' },
      { id: 'pink_lemonade', label: 'Pink Lemonade Berry', primaryHex: '#e26288', secondaryHex: '#f6a8be', leafHex: '#3d7c34' },
      { id: 'wild_indigo', label: 'Wild Maine Indigo', primaryHex: '#243066', secondaryHex: '#5c72ad', leafHex: '#306c2e' },
    ],
  },
  {
    id: 'fruit_raspberry',
    shortLabel: 'Raspberry',
    name: 'Procedural Heritage Red Raspberry Cane',
    subGroup: 'Bramble Berry',
    description: 'Arching garden bramble cane loaded with multi-drupelet ruby and golden raspberries tucked under serrated leaves.',
    habitatKind: 'bramble_cane',
    shape: 'aggregate_berry',
    subType: 'raspberry',
    skinPattern: 'berry_bloom',
    roughness: 0.56,
    clearcoat: 0.20,
    fruitRadiusM: 0.016,
    fruitLengthM: 0.032,
    massKg: 3.4,
    seed: 14026,
    cultivars: [
      { id: 'heritage_ruby', label: 'Heritage Ruby Red', primaryHex: '#cc1c42', secondaryHex: '#e84c68', leafHex: '#3c7e2e' },
      { id: 'anne_golden', label: 'Anne Golden Amber', primaryHex: '#f0b636', secondaryHex: '#f8d66e', leafHex: '#428432' },
      { id: 'jewel_black', label: 'Jewel Black Raspberry', primaryHex: '#2c162e', secondaryHex: '#562a58', leafHex: '#38762c' },
    ],
  },
  {
    id: 'fruit_blackberry',
    shortLabel: 'Blackberry',
    name: 'Procedural Glossy Trailing Blackberry Bramble',
    subGroup: 'Bramble Berry',
    description: 'Vigorous arching blackberry cane laden with glossy jet-violet aggregate drupelet berries and white blossoms.',
    habitatKind: 'bramble_cane',
    shape: 'aggregate_berry',
    subType: 'blackberry',
    skinPattern: 'berry_bloom',
    roughness: 0.16,
    clearcoat: 0.86,
    fruitRadiusM: 0.018,
    fruitLengthM: 0.036,
    massKg: 3.6,
    seed: 14027,
    cultivars: [
      { id: 'triple_crown', label: 'Triple Crown Obsidian', primaryHex: '#221428', secondaryHex: '#4e2858', leafHex: '#326e2a' },
      { id: 'boysenberry', label: 'Maroon Boysenberry', primaryHex: '#581632', secondaryHex: '#88244a', leafHex: '#36742d' },
      { id: 'marionberry', label: 'Oregon Marionberry', primaryHex: '#2c1630', secondaryHex: '#602a68', leafHex: '#306a28' },
    ],
  },
  {
    id: 'fruit_cranberry',
    shortLabel: 'Cranberry',
    name: 'Procedural Bog Cranberry Shrub',
    subGroup: 'Berry Bush',
    description: 'Low-growing glossy evergreen cranberry shrub dripping with tart bright-scarlet autumn berries.',
    habitatKind: 'berry_bush',
    shape: 'berry_cluster',
    subType: 'cranberry',
    skinPattern: 'berry_bloom',
    roughness: 0.22,
    clearcoat: 0.72,
    fruitRadiusM: 0.013,
    fruitLengthM: 0.028,
    massKg: 2.8,
    seed: 14028,
    cultivars: [
      { id: 'pilgrim_scarlet', label: 'Pilgrim Scarlet', primaryHex: '#c6182a', secondaryHex: '#e64246', leafHex: '#30682c' },
      { id: 'early_black', label: 'Early Black Garnet', primaryHex: '#861224', secondaryHex: '#b42234', leafHex: '#2d6228' },
      { id: 'white_blush', label: 'White Blush Cranberry', primaryHex: '#e6c8b4', secondaryHex: '#d8424c', leafHex: '#346e2e' },
    ],
  },
  {
    id: 'fruit_gooseberry',
    shortLabel: 'Gooseberry',
    name: 'Procedural Translucent Garden Gooseberry Bush',
    subGroup: 'Berry Bush',
    description: 'Woody English gooseberry bush bearing plump translucent emerald and ruby-blushed culinary berries.',
    habitatKind: 'berry_bush',
    shape: 'berry_cluster',
    subType: 'gooseberry',
    skinPattern: 'tropical_smooth',
    roughness: 0.26,
    clearcoat: 0.60,
    fruitRadiusM: 0.015,
    fruitLengthM: 0.032,
    massKg: 3.0,
    seed: 14029,
    cultivars: [
      { id: 'invicta_green', label: 'Invicta Translucent Green', primaryHex: '#8ec442', secondaryHex: '#c8e478', leafHex: '#38762c' },
      { id: 'hinnonmaki_red', label: 'Hinnonmaki Ruby Red', primaryHex: '#b82842', secondaryHex: '#dc5668', leafHex: '#35702a' },
      { id: 'golden_drop', label: 'Golden Drop Amber', primaryHex: '#e8be36', secondaryHex: '#f4dc74', leafHex: '#3c7a2e' },
    ],
  },

  // ======================== 5. GROUND ROSETTES & SPIKY CROWNS (2) ========================
  {
    id: 'fruit_strawberry',
    shortLabel: 'Strawberry',
    name: 'Procedural Garden Strawberry Runner Bed',
    subGroup: 'Ground Berry',
    description: 'Lush trifoliate strawberry mound draping golden-seeded crimson heart berries and crisp white spring blooms.',
    habitatKind: 'strawberry_mound',
    shape: 'strawberry',
    subType: 'strawberry',
    skinPattern: 'strawberry_achenes',
    roughness: 0.26,
    clearcoat: 0.64,
    fruitRadiusM: 0.026,
    fruitLengthM: 0.062,
    massKg: 2.2,
    seed: 14030,
    cultivars: [
      { id: 'albion_crimson', label: 'Albion Sweet Crimson', primaryHex: '#d81c28', secondaryHex: '#a4121c', accentHex: '#f6d868', leafHex: '#38802e' },
      { id: 'pineberry_white', label: 'Japanese White Pineberry', primaryHex: '#f2e8dc', secondaryHex: '#e8b6b0', accentHex: '#cc2832', leafHex: '#3c8430' },
      { id: 'alpine_ruby', label: 'Alpine Woodland Ruby', primaryHex: '#c41624', secondaryHex: '#8c0e18', accentHex: '#f2cc56', leafHex: '#347a2a' },
    ],
  },
  {
    id: 'fruit_pineapple',
    shortLabel: 'Pineapple',
    name: 'Procedural Tropical Bromeliad Pineapple Plant',
    subGroup: 'Tropical Crown',
    description: 'Spiky bromeliad sword-leaf rosette elevating a golden hexagonal-scaled pineapple topped with a leafy crown tuft.',
    habitatKind: 'pineapple_crown',
    shape: 'pineapple',
    subType: 'pineapple',
    skinPattern: 'pineapple_scales',
    roughness: 0.48,
    clearcoat: 0.16,
    fruitRadiusM: 0.088,
    fruitLengthM: 0.225,
    massKg: 4.5,
    seed: 14031,
    cultivars: [
      { id: 'maui_gold', label: 'Maui Sweet Gold', primaryHex: '#e8a822', secondaryHex: '#a66814', accentHex: '#f6d458', leafHex: '#367834' },
      { id: 'sugarloaf_green', label: 'Kona Sugarloaf', primaryHex: '#9cb432', secondaryHex: '#687e1c', accentHex: '#d8da56', leafHex: '#327230' },
      { id: 'pinkglow_rose', label: 'Pinkglow Rosé', primaryHex: '#e68c64', secondaryHex: '#b45a3e', accentHex: '#f6b898', leafHex: '#387838' },
    ],
  },

  // ======================== 6. TRELLIS VINES, MELONS & PITAYA CACTUS (7) ========================
  {
    id: 'fruit_grape',
    shortLabel: 'Grape',
    name: 'Procedural Vineyard Trellis Grapevine',
    subGroup: 'Trellis Vine',
    description: 'Woody cedar-trellised vineyard grapevine hanging lush tapered bunches of Concord, Chardonnay, and Ruby grapes.',
    habitatKind: 'trellis_vine',
    shape: 'grape_bunch',
    subType: 'grape',
    skinPattern: 'berry_bloom',
    roughness: 0.28,
    clearcoat: 0.56,
    fruitRadiusM: 0.044,
    fruitLengthM: 0.145,
    massKg: 8.5,
    seed: 14032,
    cultivars: [
      { id: 'concord_purple', label: 'Concord Deep Purple', primaryHex: '#482464', secondaryHex: '#8462a2', leafHex: '#3c7e2c' },
      { id: 'thompson_green', label: 'Thompson Emerald Green', primaryHex: '#8ec43e', secondaryHex: '#bee26e', leafHex: '#428430' },
      { id: 'flame_ruby', label: 'Flame Seedless Ruby', primaryHex: '#9e2038', secondaryHex: '#cc445c', leafHex: '#3a7a2b' },
    ],
  },
  {
    id: 'fruit_kiwi',
    shortLabel: 'Kiwi',
    name: 'Procedural Trellised Fuzzy Kiwi Vine',
    subGroup: 'Trellis Vine',
    description: 'Vigorous trellised vine bearing clusters of warm downy golden-brown Hayward and SunGold kiwifruits.',
    habitatKind: 'trellis_vine',
    shape: 'kiwi_oval',
    subType: 'kiwi',
    skinPattern: 'kiwi_fuzzy',
    roughness: 0.86,
    clearcoat: 0.02,
    fruitRadiusM: 0.032,
    fruitLengthM: 0.082,
    massKg: 8.0,
    seed: 14033,
    cultivars: [
      { id: 'hayward_fuzzy', label: 'Hayward Fuzzy Brown', primaryHex: '#947448', secondaryHex: '#6c5230', leafHex: '#387a2e' },
      { id: 'sungold_amber', label: 'SunGold Smooth Bronze', primaryHex: '#b48c44', secondaryHex: '#88682e', leafHex: '#3c7e30' },
      { id: 'kiwi_berry', label: 'Hardy Green Kiwi Berry', primaryHex: '#6ca436', secondaryHex: '#4c7c24', leafHex: '#36762c' },
    ],
  },
  {
    id: 'fruit_passionfruit',
    shortLabel: 'Passionfruit',
    name: 'Procedural Trellised Passionfruit Vine',
    subGroup: 'Trellis Vine',
    description: 'Exotic climbing passionfruit vine hanging glossy deep-violet and golden lilikoi orbs from woody trellis canes.',
    habitatKind: 'trellis_vine',
    shape: 'pome',
    subType: 'passionfruit',
    skinPattern: 'berry_bloom',
    roughness: 0.28,
    clearcoat: 0.54,
    fruitRadiusM: 0.036,
    fruitLengthM: 0.076,
    massKg: 7.8,
    seed: 14034,
    cultivars: [
      { id: 'purple_edulis', label: 'Royal Purple Edulis', primaryHex: '#5a1e48', secondaryHex: '#88346c', leafHex: '#32762a', blossomHex: '#9e6be6' },
      { id: 'golden_lilikoi', label: 'Hawaiian Golden Lilikoi', primaryHex: '#f0b822', secondaryHex: '#d49014', leafHex: '#367c2c', blossomHex: '#f6d868' },
      { id: 'sweet_granadilla', label: 'Sweet Amber Granadilla', primaryHex: '#e68824', secondaryHex: '#c46416', leafHex: '#34782b', blossomHex: '#e8b6f2' },
    ],
  },
  {
    id: 'fruit_watermelon',
    shortLabel: 'Watermelon',
    name: 'Procedural Sun-Warmed Watermelon Vine',
    subGroup: 'Sprawling Melon',
    description: 'Sprawling garden melon vine with golden summer blossoms and bold emerald-striped watermelons resting on loam.',
    habitatKind: 'sprawling_melon',
    shape: 'melon_globe',
    subType: 'watermelon',
    skinPattern: 'melon_striped',
    roughness: 0.30,
    clearcoat: 0.52,
    fruitRadiusM: 0.135,
    fruitLengthM: 0.34,
    massKg: 9.5,
    seed: 14035,
    cultivars: [
      { id: 'crimson_sweet', label: 'Crimson Sweet Striped', primaryHex: '#225c24', secondaryHex: '#7cb854', leafHex: '#387e2c' },
      { id: 'sugar_baby', label: 'Sugar Baby Deep Jade', primaryHex: '#1d4a20', secondaryHex: '#3c7834', leafHex: '#34762a' },
      { id: 'moon_and_stars', label: 'Moon & Stars Heirloom', primaryHex: '#1f4e22', secondaryHex: '#e8d24c', leafHex: '#367a2b' },
    ],
  },
  {
    id: 'fruit_cantaloupe',
    shortLabel: 'Cantaloupe',
    name: 'Procedural Netted Cantaloupe Melon Vine',
    subGroup: 'Sprawling Melon',
    description: 'Sun-ripened sprawling muskmelon vine producing raised-netted golden cantaloupes from bright yellow blossoms.',
    habitatKind: 'sprawling_melon',
    shape: 'melon_globe',
    subType: 'cantaloupe',
    skinPattern: 'melon_netted',
    roughness: 0.78,
    clearcoat: 0.04,
    fruitRadiusM: 0.105,
    fruitLengthM: 0.22,
    massKg: 5.5,
    seed: 14036,
    cultivars: [
      { id: 'hales_best', label: 'Hale’s Best Netted', primaryHex: '#c8a668', secondaryHex: '#e6d4a8', leafHex: '#3c802e' },
      { id: 'charentais', label: 'French Charentais', primaryHex: '#a8b878', secondaryHex: '#d4dec0', leafHex: '#3a7c2c' },
      { id: 'tuscan_ribbed', label: 'Tuscan Sun Melon', primaryHex: '#d4aa62', secondaryHex: '#efe0b4', leafHex: '#3e8230' },
    ],
  },
  {
    id: 'fruit_honeydew',
    shortLabel: 'Honeydew',
    name: 'Procedural Smooth Celadon Honeydew Melon Vine',
    subGroup: 'Sprawling Melon',
    description: 'Sprawling summer vine bearing smooth creamy-celadon and golden-rind honeydew melons.',
    habitatKind: 'sprawling_melon',
    shape: 'melon_globe',
    subType: 'honeydew',
    skinPattern: 'tropical_smooth',
    roughness: 0.36,
    clearcoat: 0.34,
    fruitRadiusM: 0.102,
    fruitLengthM: 0.215,
    massKg: 5.2,
    seed: 14037,
    cultivars: [
      { id: 'green_celadon', label: 'Classic Celadon Green', primaryHex: '#d2e29c', secondaryHex: '#a8c468', leafHex: '#3c802e' },
      { id: 'orange_flesh_dew', label: 'Temptation Cream-Gold', primaryHex: '#ede2a8', secondaryHex: '#d2be6e', leafHex: '#408430' },
      { id: 'canary_gold', label: 'Canary Bright Yellow', primaryHex: '#f2cf32', secondaryHex: '#d6ac1c', leafHex: '#3a7c2c' },
    ],
  },
  {
    id: 'fruit_dragonfruit',
    shortLabel: 'Dragonfruit',
    name: 'Procedural Climbing Pitaya Dragonfruit Cactus',
    subGroup: 'Tropical Cactus',
    description: 'Post-trained triangular pitaya cactus cascading neon-magenta lime-bracted dragonfruits and giant night blossoms.',
    habitatKind: 'pitaya_cactus',
    shape: 'dragonfruit',
    subType: 'dragonfruit',
    skinPattern: 'dragonfruit_scales',
    roughness: 0.34,
    clearcoat: 0.42,
    fruitRadiusM: 0.048,
    fruitLengthM: 0.125,
    massKg: 9.0,
    seed: 14038,
    cultivars: [
      { id: 'magenta_pitaya', label: 'Neon Magenta Pitaya', primaryHex: '#d81e6c', secondaryHex: '#a4124e', accentHex: '#7cc636', leafHex: '#3c8832' },
      { id: 'yellow_palora', label: 'Ecuador Yellow Palora', primaryHex: '#f0c422', secondaryHex: '#c89814', accentHex: '#8ec438', leafHex: '#3e8c34' },
      { id: 'costa_rica_ruby', label: 'Costa Rica Deep Ruby', primaryHex: '#bc1854', secondaryHex: '#840e38', accentHex: '#6cb832', leafHex: '#388230' },
    ],
  },
];

function createFruitAssetDefinition(bp: FruitBlueprint): CustomParametricAssetDefinition {
  const habitat = getFruitHabitatProfile(bp.habitatKind);
  const maxCultivarIdx = Math.max(0, bp.cultivars.length - 1);
  const cultivarLabelList = bp.cultivars.map((c, idx) => `${idx}=${c.label.split(' ')[0]}`).join(' · ');

  const makeStageRecipe = (
    cult: FruitCultivarSpec,
    cultIdx: number,
    suffixId: string,
    suffixLabel: string,
    stage: number,
  ) =>
    makeCustomRecipe({
      customAssetId: bp.id,
      presetId: `${bp.id}_${suffixId}`,
      name: `${bp.shortLabel}${suffixLabel}`,
      seed: bp.seed + cultIdx * 17,
      geometryParams: {
        growthStage: stage,
        cultivar: cultIdx,
        cropYield: 1.0,
        sizeScale: 1.0,
        foliageAmount: 0.95,
      },
      baseColor: cult.primaryHex,
      accentColor: cult.leafHex,
      roughness: bp.roughness,
      metalness: 0.0,
      clearcoat: bp.clearcoat,
      colliderStrategy: 'convex_hull',
      massKg: bp.massKg,
      foleyProfile: 'hollow_wood',
      vrmAnchors: [
        {
          id: `${bp.id}_${suffixId}_grip_r`,
          role: 'hand_grip_r',
          position: [Number((habitat.bedRadiusM * 0.72).toFixed(3)), Number((habitat.maturePlantHeightM * 0.48).toFixed(3)), 0],
          rotationEuler: [0, 0, -Math.PI * 0.5],
        },
        {
          id: `${bp.id}_${suffixId}_grip_l`,
          role: 'hand_grip_l',
          position: [Number((-habitat.bedRadiusM * 0.72).toFixed(3)), Number((habitat.maturePlantHeightM * 0.48).toFixed(3)), 0],
          rotationEuler: [0, 0, Math.PI * 0.5],
        },
      ],
    });

  const primaryCult = bp.cultivars[0];
  const presets = [
    ...bp.cultivars.map((cult, idx) => ({
      id: `${bp.id}_${cult.id}`,
      label: cult.label,
      recipe: makeStageRecipe(cult, idx, cult.id, ` (${cult.label})`, 1.0),
    })),
    {
      id: `${bp.id}_seedling`,
      label: 'Seedling Sprout',
      recipe: makeStageRecipe(primaryCult, 0, 'seedling', ' (Seedling)', 0.08),
    },
    {
      id: `${bp.id}_flowering`,
      label: 'Flowering Bloom',
      recipe: makeStageRecipe(primaryCult, 0, 'flowering', ' (Flowering)', 0.62),
    },
  ];

  return {
    id: bp.id,
    shortLabel: bp.shortLabel,
    name: bp.name,
    category: 'Fruits',
    description: `${bp.subGroup} (${habitat.habitatLabel}) — ${bp.description} Grows from seedling to harvest and is gatherable as food.`,
    sliders: [
      { key: 'growthStage', label: 'Growth Stage (0=Seedling · 1=Harvest)', min: 0.0, max: 1.0, step: 0.05 },
      { key: 'cultivar', label: `Variety (${cultivarLabelList})`, min: 0, max: maxCultivarIdx, step: 1 },
      { key: 'cropYield', label: 'Fruit Load / Yield', min: 0.5, max: 1.4, step: 0.1 },
      { key: 'sizeScale', label: 'Plant Scale', min: 0.75, max: 1.35, step: 0.05, unit: '×' },
      { key: 'foliageAmount', label: 'Canopy & Leaf Fullness', min: 0.35, max: 1.3, step: 0.1 },
    ],
    presets,
    generate(recipe) {
      const g = recipe.geometryParams;
      const growthStage = THREE.MathUtils.clamp(g.growthStage ?? 1.0, 0, 1);
      const cultIdx = Math.max(0, Math.min(maxCultivarIdx, Math.round(g.cultivar ?? 0)));
      const cult = bp.cultivars[cultIdx] ?? bp.cultivars[0];
      const sizeScale = THREE.MathUtils.clamp(g.sizeScale ?? 1.0, 0.75, 1.35);
      const cropYield = THREE.MathUtils.clamp(g.cropYield ?? 1.0, 0.5, 1.4);
      const foliageAmount = THREE.MathUtils.clamp(g.foliageAmount ?? 0.95, 0.35, 1.3);

      const built = buildPlantedFruit({
        subType: bp.subType,
        habitatKind: bp.habitatKind,
        shape: bp.shape,
        skinPattern: bp.skinPattern,
        primaryHex: cult.primaryHex,
        secondaryHex: cult.secondaryHex,
        accentHex: cult.accentHex,
        leafHex: cult.leafHex,
        barkHex: cult.barkHex,
        blossomHex: cult.blossomHex,
        roughness: bp.roughness,
        clearcoat: bp.clearcoat,
        fruitRadiusM: bp.fruitRadiusM,
        fruitLengthM: bp.fruitLengthM,
        seed: recipe.seed,
        sizeScale,
        growthStage,
        cropYield,
        foliageAmount,
      });

      const applyExplode = (explodeM: number) => {
        built.plantTier.position.y = explodeM * 0.32;
      };
      applyExplode(recipe.constructionTiers.explodeM);

      const gripY = Number(Math.max(0.14, built.habitat.maturePlantHeightM * 0.48 * sizeScale * (0.3 + 0.7 * growthStage)).toFixed(4));
      const gripX = Number((built.habitat.bedRadiusM * 0.72 * sizeScale).toFixed(4));
      const vrmAnchors: VrmAnchor[] = [
        { id: `${bp.id}_hand_grip_r`, role: 'hand_grip_r', position: [gripX, gripY, 0], rotationEuler: [0, 0, -Math.PI * 0.5] },
        { id: `${bp.id}_hand_grip_l`, role: 'hand_grip_l', position: [-gripX, gripY, 0], rotationEuler: [0, 0, Math.PI * 0.5] },
      ];

      const estimatedDay = Math.max(1, Math.round(growthStage * built.habitat.daysToHarvest));
      const maxReadyCount = Math.max(1, built.fruitNodes.length || Math.round(built.habitat.defaultYield * cropYield));
      const kcalPerUnit = getFruitKcal(bp.subType);

      const harvestSim = new VegetableHarvestSim({
        vegName: bp.shortLabel,
        kcalPerUnit,
        maxReadyCount,
        growthStage01: growthStage,
        initialBasket: fruitHarvestBasketStore.get(bp.id),
      });

      const dropSim = new FruitDropSim({
        sockets: built.fruitNodes.map((n) => ({
          anchorPos: n.attachPos,
          restY: n.restY,
        })),
        seed: recipe.seed,
        isRipe: growthStage >= 0.72,
      });

      let shakeAmp = 0;
      let shakePhase = 0;
      let lastExplodeM = recipe.constructionTiers.explodeM;

      const persistBasket = () => {
        fruitHarvestBasketStore.set(bp.id, harvestSim.getBasketState());
      };

      const syncFruitNodes = (explodeM: number) => {
        lastExplodeM = explodeM;
        const snap = harvestSim.getSnapshot();
        const items = dropSim.getItems();
        let anyVisible = false;
        for (let i = 0; i < built.fruitNodes.length; i++) {
          const node = built.fruitNodes[i];
          const item = items[i];
          if (!item || item.state === 'collected' || snap.isHarvested) {
            node.group.visible = false;
            continue;
          }
          anyVisible = true;
          node.group.visible = true;
          const explodeY = item.state === 'attached' ? explodeM * 0.62 : 0;
          node.group.position.set(item.pos[0], item.pos[1] + explodeY, item.pos[2]);
          node.group.rotation.set(item.rot[0], item.rot[1], item.rot[2]);
        }
        built.cropTier.visible = anyVisible && !snap.isHarvested;
        built.root.userData.isAnimating = dropSim.getCounts().falling > 0 || shakeAmp > 0.005;
      };
      syncFruitNodes(recipe.constructionTiers.explodeM);

      const buildOverlaySnapshot = () => {
        const counts = dropSim.getCounts();
        const base = harvestSim.getSnapshot();
        let lastEvent = base.lastEvent;
        if (counts.grounded > 0) {
          lastEvent = `${counts.grounded} ${bp.shortLabel} on ground — click to gather (+${kcalPerUnit} kcal)!`;
        } else if (counts.falling > 0) {
          lastEvent = `${counts.falling} ${bp.shortLabel} falling to ground...`;
        }
        return {
          kind: 'vegetable_growth' as const,
          vegName: bp.shortLabel,
          habitatLabel: built.habitat.habitatLabel,
          stageName: built.curves.stageName,
          growthStage01: growthStage,
          estimatedDay,
          daysToHarvest: built.habitat.daysToHarvest,
          isUnderground: false,
          isFungi: false,
          soilCutaway: 0,
          ...base,
          lastEvent,
        };
      };

      return {
        root: built.root,
        vrmAnchors,
        needsContinuousLoop: true,
        interactiveBridge: {
          getState: () => buildOverlaySnapshot(),
          dispatchAction: (action) => {
            if (action === 'harvest_crop') {
              dropSim.collectAll();
              const res = harvestSim.harvestAll();
              persistBasket();
              syncFruitNodes(lastExplodeM);
              if (res.harvested > 0) foleySynth.playAppleSound('collect');
              return { toast: res.message };
            }
            if (action === 'eat_veg') {
              const res = harvestSim.eatOne();
              persistBasket();
              if (res.eaten) foleySynth.playAppleSound('eat');
              return { toast: res.message };
            }
            if (action === 'regrow_crop') {
              dropSim.regrowAll();
              const res = harvestSim.regrow();
              syncFruitNodes(lastExplodeM);
              foleySynth.playAppleSound('collect');
              return { toast: res.message };
            }
            if (action === 'drop_fruit') {
              const dropped = dropSim.dropNextAttached(1);
              if (dropped > 0) {
                shakeAmp = Math.min(0.18, shakeAmp + 0.1);
                foleySynth.playAppleSound('drop');
                syncFruitNodes(lastExplodeM);
                return { toast: `${bp.shortLabel} dropped! Click on ground to gather.` };
              }
              return { toast: `No hanging ${bp.shortLabel} left to drop.` };
            }
            return undefined;
          },
          handlePointerHit: (hit) => {
            const hitObj = hit.object;
            const rawIdx =
              typeof hitObj.userData?.fruitIndex === 'number'
                ? hitObj.userData.fruitIndex
                : typeof hitObj.parent?.userData?.fruitIndex === 'number'
                  ? hitObj.parent.userData.fruitIndex
                  : -1;

            if (rawIdx >= 0) {
              const res = dropSim.interactFruit(rawIdx);
              if (res.unripe) {
                return {
                  handled: true,
                  toast: `${bp.shortLabel} is still growing — advance Growth Stage to Harvest!`,
                };
              }
              if (res.dropped) {
                shakeAmp = Math.min(0.16, shakeAmp + 0.08);
                foleySynth.playAppleSound('drop');
                syncFruitNodes(lastExplodeM);
                return {
                  handled: true,
                  toast: `${bp.shortLabel} dropped! Click it on the ground to gather.`,
                };
              }
              if (res.readyToCollect) {
                dropSim.collectFruit(rawIdx);
                const hRes = harvestSim.harvestOne();
                persistBasket();
                foleySynth.playAppleSound('collect');
                syncFruitNodes(lastExplodeM);
                return { handled: true, toast: hRes.message };
              }
              return { handled: false };
            }

            // Clicking the trunk/foliage shakes ripe hanging fruits down!
            if (hitObj.name === 'fruit_plant_wood_stems' || hitObj.name === 'fruit_plant_foliage') {
              const dropped = dropSim.dropNextAttached(2);
              if (dropped > 0) {
                shakeAmp = Math.min(0.22, shakeAmp + 0.14);
                foleySynth.playAppleSound('drop');
                syncFruitNodes(lastExplodeM);
                return {
                  handled: true,
                  toast: `Shook ${dropped} ${bp.shortLabel} down! Click on ground to gather.`,
                };
              }
            }

            return { handled: false };
          },
        },
        update: (dt, elapsed, explodeM, wind) => {
          applyExplode(explodeM);
          if (shakeAmp > 0.001) {
            shakePhase += dt * 16.0;
            shakeAmp *= Math.exp(-dt * 4.0);
          } else {
            shakeAmp = 0;
          }
          const windMag = Math.min(2.5, Math.hypot(wind.x, wind.z));
          const sway = 0.008 + windMag * 0.014;
          built.plantTier.rotation.z =
            Math.sin(elapsed * 1.45) * sway + Math.sin(shakePhase) * shakeAmp * 0.35;
          built.plantTier.rotation.x =
            Math.cos(elapsed * 1.15) * sway * 0.7 + Math.cos(shakePhase * 1.1) * shakeAmp * 0.25;

          const stepRes = dropSim.step(dt, wind.x, wind.z);
          if (stepRes.landedNow > 0) {
            foleySynth.playAppleSound('drop');
          }
          syncFruitNodes(explodeM);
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
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(${(habitat.bedRadiusM * 0.9 * s * (0.3 + 0.7 * gs)).toFixed(3)}, 16, 14), accentMat);
  canopy.position.y = ${(0.1 * s + habitat.maturePlantHeightM * s * (0.18 + 0.82 * gs) * 0.65).toFixed(3)};
  const fruitOrb = new THREE.Mesh(new THREE.SphereGeometry(${(bp.fruitRadiusM * s).toFixed(3)}, 14, 12), primaryMat);
  fruitOrb.position.set(${(habitat.bedRadiusM * 0.4 * s).toFixed(3)}, ${plantH}, 0);
  root.add(soilBed, canopy, fruitOrb);`;
    },
  };
}

export const FRUIT_CUSTOM_ASSETS: CustomParametricAssetDefinition[] =
  FRUIT_BLUEPRINTS.map(createFruitAssetDefinition);

export const FRUIT_ASSET_IDS: readonly string[] = FRUIT_BLUEPRINTS.map((b) => b.id);
