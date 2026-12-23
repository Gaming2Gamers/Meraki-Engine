import * as THREE from 'three';
import { CustomParametricAssetDefinition } from '../types';
import { makeCustomRecipe } from '../recipeHelper';
import { SliderSpec } from '../../types/recipe';
import { buildProceduralSeating, SeatingArchetypeId } from './seatingBuilders';
import { SeatingArticulationKind, SeatingPoseSim } from './seatingKinematics';
import { SeatingSurfacePattern } from './seatingTextures';

interface SeatingFinishPreset {
  id: string;
  label: string;
  pattern: SeatingSurfacePattern;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  woodHex: string;
  metalHex: string;
  tufted?: boolean;
  plushness?: number;
  recline01?: number;
  bedMode01?: number;
}

interface SeatingBlueprint {
  id: string;
  shortLabel: string;
  name: string;
  description: string;
  archetype: SeatingArchetypeId;
  articulation: SeatingArticulationKind;
  seatCount: number;
  massKg: number;
  seed: number;
  finishes: SeatingFinishPreset[];
}

const SEATING_BLUEPRINTS: SeatingBlueprint[] = [
  // ======================== 1. SOFAS, COUCHES & LOVESEATS (4) ========================
  {
    id: 'seat_sofa_3seat',
    shortLabel: '3-Seat Couch',
    name: '3-Seat Living Room Couch & Throw Pillows',
    description: 'Sculpted three-seat architectural sofa with plumped welted cushions, rolled/track arms, walnut plinth, brass-tipped legs, and 3 grounded VRM human seats.',
    archetype: 'sofa_3seat',
    articulation: 'static',
    seatCount: 3,
    massKg: 58,
    seed: 12001,
    finishes: [
      { id: 'emerald_velvet', label: 'Emerald Velvet', pattern: 'velvet_plush', primaryHex: '#1f5c4a', secondaryHex: '#133d31', accentHex: '#d49a4a', woodHex: '#634129', metalHex: '#d4af52', tufted: true },
      { id: 'cognac_leather', label: 'Cognac Full-Grain Leather', pattern: 'leather_grain', primaryHex: '#9a542d', secondaryHex: '#663318', accentHex: '#d8cbb8', woodHex: '#4f321e', metalHex: '#c8a654', tufted: true },
      { id: 'cloud_boucle', label: 'Ivory Cloud Bouclé', pattern: 'boucle_tweed', primaryHex: '#dfd8cc', secondaryHex: '#bab0a0', accentHex: '#7a8a78', woodHex: '#9b7548', metalHex: '#d4b464', tufted: false, plushness: 1.18 },
    ],
  },
  {
    id: 'seat_loveseat',
    shortLabel: 'Loveseat',
    name: '2-Seat Plush Loveseat & Bolster Pillows',
    description: 'Compact two-seat designer loveseat with sweeping padded arms, deep tufted cushions, cylindrical bolster pillows, and dual VRM sit-bone anchors.',
    archetype: 'loveseat',
    articulation: 'static',
    seatCount: 2,
    massKg: 42,
    seed: 12002,
    finishes: [
      { id: 'warm_boucle', label: 'Warm Oatmeal Bouclé', pattern: 'boucle_tweed', primaryHex: '#d8cfc0', secondaryHex: '#b2a694', accentHex: '#b86240', woodHex: '#785032', metalHex: '#d2ae54', tufted: true },
      { id: 'sapphire_velvet', label: 'Sapphire Velvet', pattern: 'velvet_plush', primaryHex: '#23426e', secondaryHex: '#152947', accentHex: '#d8b26a', woodHex: '#5c3c24', metalHex: '#d8b85c', tufted: true },
      { id: 'saddle_leather', label: 'Saddle Tan Leather', pattern: 'leather_grain', primaryHex: '#a86438', secondaryHex: '#744020', accentHex: '#4b5a52', woodHex: '#563620', metalHex: '#c4a250', tufted: false },
    ],
  },
  {
    id: 'seat_sectional_l',
    shortLabel: 'L-Sectional Sofa',
    name: 'L-Shaped Corner Sectional Sofa & Chaise',
    description: 'Generous modular L-shaped sectional sofa with integrated chaise lounger, deep tailored cushions, throw pillows, and 4 VRM seating sockets.',
    archetype: 'sectional_l',
    articulation: 'static',
    seatCount: 4,
    massKg: 84,
    seed: 12003,
    finishes: [
      { id: 'heather_linen', label: 'Heather Slate Linen', pattern: 'linen_weave', primaryHex: '#67707a', secondaryHex: '#474f58', accentHex: '#d6a45a', woodHex: '#5c3d26', metalHex: '#c9a959', tufted: false },
      { id: 'sand_boucle', label: 'Warm Sand Bouclé', pattern: 'boucle_tweed', primaryHex: '#dad2c4', secondaryHex: '#b5aa98', accentHex: '#596e5a', woodHex: '#8c663e', metalHex: '#d2b262', tufted: true },
      { id: 'espresso_leather', label: 'Espresso Leather', pattern: 'leather_grain', primaryHex: '#4f3528', secondaryHex: '#321f16', accentHex: '#c88c48', woodHex: '#3b2418', metalHex: '#b8984c', tufted: true },
    ],
  },
  {
    id: 'seat_futon_sleeper',
    shortLabel: 'Futon Sleeper',
    name: 'Convertible Hardwood Futon & Sleeper Sofa',
    description: 'Scandinavian slatted hardwood futon sofa that smoothly folds flat into a guest sleeper bed with click-clack steel hinges and tufted mattress.',
    archetype: 'futon_sleeper',
    articulation: 'futon',
    seatCount: 3,
    massKg: 48,
    seed: 12004,
    finishes: [
      { id: 'nordic_linen', label: 'Nordic Stone Linen', pattern: 'linen_weave', primaryHex: '#8d949b', secondaryHex: '#636b73', accentHex: '#c46c44', woodHex: '#b88b58', metalHex: '#b6bcc4', tufted: true },
      { id: 'forest_corduroy', label: 'Forest Corduroy', pattern: 'corduroy_rib', primaryHex: '#2f5842', secondaryHex: '#1d3a2b', accentHex: '#d8b878', woodHex: '#92673d', metalHex: '#a8b0b8', tufted: true },
      { id: 'flat_bed_terracotta', label: 'Flat Sleeper (Terracotta)', pattern: 'linen_weave', primaryHex: '#b85c3c', secondaryHex: '#863e26', accentHex: '#e2d6c4', woodHex: '#b08452', metalHex: '#b6bcc4', tufted: true, bedMode01: 1.0 },
    ],
  },

  // ======================== 2. RECLINERS & LOUNGE CHAIRS (5) ========================
  {
    id: 'seat_recliner',
    shortLabel: 'Lounge Recliner',
    name: 'Mechanical Zero-Gravity Lounge Recliner',
    description: 'Plush pillow-arm recliner with split-lumbar headrest, articulated side lever, and synchronized scissor-linkage footrest deploying from Upright to Zero-G.',
    archetype: 'recliner',
    articulation: 'recliner',
    seatCount: 1,
    massKg: 38,
    seed: 12005,
    finishes: [
      { id: 'cognac_club', label: 'Cognac Club Leather', pattern: 'leather_grain', primaryHex: '#8f4c28', secondaryHex: '#5d2e16', accentHex: '#733a1d', woodHex: '#4f301c', metalHex: '#c2c8d0', recline01: 0.0 },
      { id: 'zero_g_charcoal', label: 'Zero-G Reclined (Charcoal)', pattern: 'velvet_plush', primaryHex: '#434a54', secondaryHex: '#2a3038', accentHex: '#69727e', woodHex: '#4a3222', metalHex: '#c6ccd4', recline01: 1.0 },
      { id: 'navy_plush', label: 'Midnight Navy Plush', pattern: 'velvet_plush', primaryHex: '#253958', secondaryHex: '#16243a', accentHex: '#425b82', woodHex: '#5e3c24', metalHex: '#c8b06a', recline01: 0.35 },
    ],
  },
  {
    id: 'seat_wingback_armchair',
    shortLabel: 'Wingback Chair',
    name: 'Diamond-Tufted Wingback Club Armchair',
    description: 'Classic library wingback armchair with flared side cheeks, rolled club armrests, diamond button tufting, lumbar pillow, and brass-capped walnut legs.',
    archetype: 'wingback_armchair',
    articulation: 'static',
    seatCount: 1,
    massKg: 26,
    seed: 12006,
    finishes: [
      { id: 'british_emerald', label: 'British Emerald Velvet', pattern: 'tufted_diamond', primaryHex: '#1b5845', secondaryHex: '#10382c', accentHex: '#d4a454', woodHex: '#52341f', metalHex: '#d4b054', tufted: true },
      { id: 'oxblood_leather', label: 'Oxblood Heritage Leather', pattern: 'leather_grain', primaryHex: '#6b2226', secondaryHex: '#431215', accentHex: '#b89458', woodHex: '#462a18', metalHex: '#c8a652', tufted: true },
      { id: 'oatmeal_tweed', label: 'Oatmeal Heritage Tweed', pattern: 'boucle_tweed', primaryHex: '#cfc6b6', secondaryHex: '#a39988', accentHex: '#5c6b58', woodHex: '#7d5634', metalHex: '#cca856', tufted: true },
    ],
  },
  {
    id: 'seat_midcentury_lounge',
    shortLabel: 'Plywood Lounge',
    name: 'Mid-Century Plywood Lounge Chair & Ottoman',
    description: 'Iconic molded curved walnut veneer shells paired with thick button-tufted leather cushions, die-cast 5-star swivel base, and matching angled ottoman.',
    archetype: 'midcentury_lounge',
    articulation: 'swivel_stool',
    seatCount: 1,
    massKg: 34,
    seed: 12007,
    finishes: [
      { id: 'walnut_obsidian', label: 'Walnut & Obsidian Leather', pattern: 'leather_grain', primaryHex: '#2b2d32', secondaryHex: '#17191d', accentHex: '#222428', woodHex: '#7a4d2c', metalHex: '#cfd4dc', tufted: true },
      { id: 'rosewood_cognac', label: 'Rosewood & Cognac', pattern: 'leather_grain', primaryHex: '#9c522c', secondaryHex: '#683418', accentHex: '#844222', woodHex: '#6e3220', metalHex: '#d4d8e0', tufted: true },
      { id: 'oak_ivory', label: 'White Oak & Ivory Leather', pattern: 'leather_grain', primaryHex: '#e2dacb', secondaryHex: '#bdb3a0', accentHex: '#cbc2b2', woodHex: '#c29964', metalHex: '#d8dce2', tufted: true },
    ],
  },
  {
    id: 'seat_egg_papasan',
    shortLabel: 'Egg Swivel Chair',
    name: 'Sculpted Egg Swivel Lounge Chair',
    description: 'Organic enveloping mid-century cocoon lounge chair with winged headrest curve, plush seat cushion, contrast lumbar pillow, and 4-star brushed aluminum swivel pedestal.',
    archetype: 'egg_papasan',
    articulation: 'swivel_stool',
    seatCount: 1,
    massKg: 24,
    seed: 12008,
    finishes: [
      { id: 'crimson_wool', label: 'Danish Crimson Wool', pattern: 'linen_weave', primaryHex: '#a82c2c', secondaryHex: '#751a1a', accentHex: '#d8c8b4', woodHex: '#dfd8cc', metalHex: '#d2d7df' },
      { id: 'cream_boucle', label: 'Nordic Cream Bouclé', pattern: 'boucle_tweed', primaryHex: '#e4ddd0', secondaryHex: '#bfb5a4', accentHex: '#c47244', woodHex: '#7d5232', metalHex: '#d4b460' },
      { id: 'teal_velvet', label: 'Deep Teal Velvet', pattern: 'velvet_plush', primaryHex: '#1f646d', secondaryHex: '#124148', accentHex: '#d8a64c', woodHex: '#2b3038', metalHex: '#cfd5dd' },
    ],
  },
  {
    id: 'seat_beanbag',
    shortLabel: 'Beanbag Lounger',
    name: 'Sculpted Plump Corduroy Beanbag Lounger',
    description: 'Ergonomic teardrop beanbag lounger with sculpted seated pocket, ribbed corduroy/velvet seams, stitched top carry loop, and grounded anti-slip base.',
    archetype: 'beanbag',
    articulation: 'static',
    seatCount: 1,
    massKg: 8,
    seed: 12009,
    finishes: [
      { id: 'terracotta_corduroy', label: 'Terracotta Corduroy', pattern: 'corduroy_rib', primaryHex: '#b85a38', secondaryHex: '#843b22', accentHex: '#d8b48c', woodHex: '#5c3c24', metalHex: '#9ba2ac' },
      { id: 'sage_velvet', label: 'Sage Plush Velvet', pattern: 'velvet_plush', primaryHex: '#5d7c66', secondaryHex: '#3f5947', accentHex: '#d4ccbc', woodHex: '#5c3c24', metalHex: '#9ba2ac' },
      { id: 'charcoal_corduroy', label: 'Charcoal Loft Corduroy', pattern: 'corduroy_rib', primaryHex: '#3d434d', secondaryHex: '#252a32', accentHex: '#d69c4a', woodHex: '#5c3c24', metalHex: '#9ba2ac' },
    ],
  },

  // ======================== 3. OFFICE, DESK & GAMING CHAIRS (3) ========================
  {
    id: 'seat_office_ergo',
    shortLabel: 'Office Chair',
    name: 'Ergonomic Mesh Task Office Chair',
    description: 'Studio task chair featuring a 5-star twin-wheel rolling caster base, telescoping pneumatic gas piston, breathable framed mesh backrest, lumbar bar, 3D armrests, and headrest.',
    archetype: 'office_ergo',
    articulation: 'office_ergo',
    seatCount: 1,
    massKg: 17,
    seed: 12010,
    finishes: [
      { id: 'obsidian_mesh', label: 'Obsidian Graphite Mesh', pattern: 'ergo_mesh', primaryHex: '#343a44', secondaryHex: '#1b1f26', accentHex: '#4f5a68', woodHex: '#2c313a', metalHex: '#d4dae2' },
      { id: 'arctic_mesh', label: 'Arctic Silver Mesh', pattern: 'ergo_mesh', primaryHex: '#aeb6c2', secondaryHex: '#7d8694', accentHex: '#5c6674', woodHex: '#8d96a4', metalHex: '#dce2ea' },
      { id: 'cobalt_mesh', label: 'Cobalt Studio Mesh', pattern: 'ergo_mesh', primaryHex: '#2a568e', secondaryHex: '#19375e', accentHex: '#4674ad', woodHex: '#2c313a', metalHex: '#d4dae2' },
    ],
  },
  {
    id: 'seat_executive_leather',
    shortLabel: 'Executive Chair',
    name: 'Executive Ribbed Leather Boardroom Chair',
    description: 'High-back horizontal channel-stitched full-grain leather boardroom chair with chrome side rails, loop leather armrests, and polished 5-star caster base.',
    archetype: 'executive_leather',
    articulation: 'office_ergo',
    seatCount: 1,
    massKg: 21,
    seed: 12011,
    finishes: [
      { id: 'jet_executive', label: 'Jet Black Ribbed Leather', pattern: 'leather_ribbed', primaryHex: '#2b2e34', secondaryHex: '#16181c', accentHex: '#3c4048', woodHex: '#2b2e34', metalHex: '#dfe4ec' },
      { id: 'cognac_executive', label: 'Cognac Boardroom Leather', pattern: 'leather_ribbed', primaryHex: '#96502a', secondaryHex: '#633116', accentHex: '#783c1c', woodHex: '#5a3620', metalHex: '#dfe4ec' },
      { id: 'ivory_executive', label: 'Alabaster Executive Leather', pattern: 'leather_ribbed', primaryHex: '#dfd8cc', secondaryHex: '#b4ab9c', accentHex: '#c8bfb0', woodHex: '#9c7850', metalHex: '#dfe4ec' },
    ],
  },
  {
    id: 'seat_gaming_chair',
    shortLabel: 'Gaming Chair',
    name: 'Pro Esports Racing Bucket Gaming Chair',
    description: 'Contoured automotive racing bucket seat with sculpted shoulder wings, harness eyelets, lumbar & neck pillows, 4D armrests, and 68° esports recline.',
    archetype: 'gaming_chair',
    articulation: 'office_ergo',
    seatCount: 1,
    massKg: 23,
    seed: 12012,
    finishes: [
      { id: 'crimson_esports', label: 'Crimson Carbon Esports', pattern: 'leather_grain', primaryHex: '#262930', secondaryHex: '#15171c', accentHex: '#c82834', woodHex: '#20232a', metalHex: '#c2c8d2' },
      { id: 'cyber_cyan', label: 'Cyber Cyan Esports', pattern: 'leather_grain', primaryHex: '#222730', secondaryHex: '#14171e', accentHex: '#1ca4c8', woodHex: '#20232a', metalHex: '#c2c8d2' },
      { id: 'stealth_gold', label: 'Stealth Black & Gold', pattern: 'leather_grain', primaryHex: '#24262b', secondaryHex: '#141519', accentHex: '#d4a442', woodHex: '#20232a', metalHex: '#d4b054' },
    ],
  },

  // ======================== 4. DINING, BAR, ROCKING & BENCH SEATING (4) ========================
  {
    id: 'seat_dining_chair',
    shortLabel: 'Dining Chair',
    name: 'Sculpted Mid-Century Wishbone Dining Chair',
    description: 'Architectural steam-bent horseshoe armrest dining chair with iconic sculpted Y-wishbone back splat, tapered hardwood legs, and woven Danish cord seat.',
    archetype: 'dining_chair',
    articulation: 'static',
    seatCount: 1,
    massKg: 6.5,
    seed: 12013,
    finishes: [
      { id: 'oak_cane', label: 'Natural Oak & Danish Cord', pattern: 'rattan_weave', primaryHex: '#cfb68a', secondaryHex: '#9c8256', accentHex: '#b89a6a', woodHex: '#b88e5a', metalHex: '#c6a65a' },
      { id: 'walnut_linen', label: 'American Walnut & Linen', pattern: 'linen_weave', primaryHex: '#d8d0c2', secondaryHex: '#b0a694', accentHex: '#9a9080', woodHex: '#6c4428', metalHex: '#c6a65a' },
      { id: 'black_ash', label: 'Ebonized Ash & Natural Cord', pattern: 'rattan_weave', primaryHex: '#cfb486', secondaryHex: '#9a7e52', accentHex: '#b49666', woodHex: '#2a2a2e', metalHex: '#b0b6be' },
    ],
  },
  {
    id: 'seat_bar_stool',
    shortLabel: 'Bar Stool',
    name: 'Swivel Mid-Century Counter & Bar Stool',
    description: 'Adjustable hydraulic swivel bar stool featuring bent-walnut wrap backrest, cushioned leather seat, 360° tubular chrome footrest ring, and weighted trumpet base.',
    archetype: 'bar_stool',
    articulation: 'swivel_stool',
    seatCount: 1,
    massKg: 11,
    seed: 12014,
    finishes: [
      { id: 'walnut_cognac_stool', label: 'Walnut & Cognac Leather', pattern: 'leather_grain', primaryHex: '#9a542d', secondaryHex: '#683418', accentHex: '#7d4020', woodHex: '#764a2a', metalHex: '#dce2ea' },
      { id: 'espresso_cream_stool', label: 'Espresso & Cream Leather', pattern: 'leather_grain', primaryHex: '#e0d8c8', secondaryHex: '#b6ac9a', accentHex: '#c8bfb0', woodHex: '#482d1c', metalHex: '#dce2ea' },
      { id: 'charcoal_bistro_stool', label: 'Charcoal Bistro & Brass', pattern: 'velvet_plush', primaryHex: '#3c424c', secondaryHex: '#252930', accentHex: '#5a6270', woodHex: '#5a3b24', metalHex: '#d4b25c' },
    ],
  },
  {
    id: 'seat_rocking_chair',
    shortLabel: 'Rocking Chair',
    name: 'Classic Spindle Timber Rocking Chair',
    description: 'Heirloom wooden rocking chair with Bishop-swept curved rocker runners, turned legs and spindles, sculpted armrests, tied tufted cushions, and interactive rocking pitch.',
    archetype: 'rocking_chair',
    articulation: 'rocker',
    seatCount: 1,
    massKg: 14,
    seed: 12015,
    finishes: [
      { id: 'cherry_linen', label: 'Heritage Cherry & Cream Linen', pattern: 'linen_weave', primaryHex: '#dfd6c6', secondaryHex: '#b6ab98', accentHex: '#8d9c82', woodHex: '#7e3c24', metalHex: '#c8a654' },
      { id: 'oak_sage', label: 'Natural Oak & Sage Plush', pattern: 'velvet_plush', primaryHex: '#647d6a', secondaryHex: '#445949', accentHex: '#d8ceb8', woodHex: '#ba905a', metalHex: '#c8a654' },
      { id: 'walnut_boucle', label: 'Dark Walnut & Warm Bouclé', pattern: 'boucle_tweed', primaryHex: '#d6ccbc', secondaryHex: '#aea290', accentHex: '#9c6244', woodHex: '#4d301e', metalHex: '#c8a654' },
    ],
  },
  {
    id: 'seat_park_bench',
    shortLabel: 'Park Bench',
    name: 'Classic Architectural Park & Garden Bench',
    description: 'Three-seat cast-iron and slatted cedar architectural park bench with scrolled side armrests, domed brass carriage bolts, optional tufted cushion, and 3 VRM seats.',
    archetype: 'park_bench',
    articulation: 'static',
    seatCount: 3,
    massKg: 44,
    seed: 12016,
    finishes: [
      { id: 'cedar_iron', label: 'Western Cedar & Cast Iron', pattern: 'linen_weave', primaryHex: '#58745e', secondaryHex: '#3c5241', accentHex: '#d6c8b2', woodHex: '#a8693b', metalHex: '#d2ae54', plushness: 1.0 },
      { id: 'teak_cushioned', label: 'Cushioned Teak & Sage Pad', pattern: 'linen_weave', primaryHex: '#647d6a', secondaryHex: '#445949', accentHex: '#dfd6c6', woodHex: '#9e6c3e', metalHex: '#d2ae54', plushness: 1.15 },
      { id: 'walnut_courtyard', label: 'Dark Walnut Courtyard Bench', pattern: 'velvet_plush', primaryHex: '#2e4e44', secondaryHex: '#1b332c', accentHex: '#c8a258', woodHex: '#5e3c24', metalHex: '#c8a450', plushness: 1.0 },
    ],
  },
];

function buildSlidersForBlueprint(bp: SeatingBlueprint): SliderSpec[] {
  const sliders: SliderSpec[] = [
    {
      key: 'finishIdx',
      label: 'Upholstery & Finish',
      min: 0,
      max: Math.max(1, bp.finishes.length - 1),
      step: 1,
      unit: '',
    },
  ];

  if (bp.articulation === 'recliner') {
    sliders.push({ key: 'recline01', label: 'Recline & Footrest', min: 0, max: 1, step: 0.05, unit: '' });
  } else if (bp.articulation === 'office_ergo') {
    sliders.push(
      { key: 'height01', label: 'Gas-Lift Height', min: 0, max: 1, step: 0.05, unit: '' },
      { key: 'recline01', label: 'Backrest Recline', min: 0, max: 1, step: 0.05, unit: '' },
      { key: 'swivelDeg', label: 'Swivel Angle', min: 0, max: 360, step: 15, unit: '°' },
    );
  } else if (bp.articulation === 'futon') {
    sliders.push({ key: 'bedMode01', label: 'Sofa ↔ Flat Bed', min: 0, max: 1, step: 0.05, unit: '' });
  } else if (bp.articulation === 'swivel_stool') {
    if (bp.archetype === 'bar_stool') {
      sliders.push({ key: 'height01', label: 'Counter Height', min: 0, max: 1, step: 0.05, unit: '' });
    }
    sliders.push({ key: 'swivelDeg', label: 'Swivel Angle', min: 0, max: 360, step: 15, unit: '°' });
  } else if (bp.articulation === 'rocker') {
    sliders.push({ key: 'rockDeg', label: 'Rocking Pitch', min: -12, max: 12, step: 1, unit: '°' });
  }

  sliders.push(
    { key: 'plushness', label: 'Cushion Plushness', min: 0.75, max: 1.3, step: 0.05, unit: 'x' },
    { key: 'sizeScale', label: 'Furniture Scale', min: 0.8, max: 1.25, step: 0.05, unit: 'x' },
  );
  return sliders;
}

function createSeatingAssetDefinition(bp: SeatingBlueprint): CustomParametricAssetDefinition {
  const sliders = buildSlidersForBlueprint(bp);

  const presets = bp.finishes.map((fin, idx) => ({
    id: `${bp.id}_${fin.id}`,
    label: fin.label,
    recipe: makeCustomRecipe({
      customAssetId: bp.id,
      presetId: `${bp.id}_${fin.id}`,
      name: `${bp.shortLabel} (${fin.label})`,
      seed: bp.seed + idx * 17,
      geometryParams: {
        finishIdx: idx,
        recline01: fin.recline01 ?? 0,
        height01: 0.45,
        swivelDeg: 0,
        bedMode01: fin.bedMode01 ?? 0,
        rockDeg: 0,
        plushness: fin.plushness ?? 1.0,
        sizeScale: 1.0,
      },
      baseColor: fin.primaryHex,
      accentColor: fin.accentHex,
      roughness: fin.pattern.startsWith('leather') ? 0.42 : 0.84,
      metalness: 0.0,
      colliderStrategy: 'compound_boxes',
      massKg: bp.massKg,
      foleyProfile:
        bp.archetype === 'dining_chair' || bp.archetype === 'rocking_chair' || bp.archetype === 'park_bench'
          ? 'hollow_wood'
          : 'soft_cloth',
    }),
  }));

  return {
    id: bp.id,
    shortLabel: bp.shortLabel,
    name: bp.name,
    category: 'Seating & Furniture',
    description: bp.description,
    sliders,
    presets,
    generate(recipe) {
      const fIdx = Math.max(0, Math.min(bp.finishes.length - 1, Math.round(recipe.geometryParams.finishIdx ?? 0)));
      const fin = bp.finishes[fIdx] ?? bp.finishes[0];
      const sizeScale = THREE.MathUtils.clamp(recipe.geometryParams.sizeScale ?? 1.0, 0.75, 1.3);
      const plushness = THREE.MathUtils.clamp(recipe.geometryParams.plushness ?? fin.plushness ?? 1.0, 0.7, 1.35);
      const recline01 = THREE.MathUtils.clamp(recipe.geometryParams.recline01 ?? fin.recline01 ?? 0, 0, 1);
      const height01 = THREE.MathUtils.clamp(recipe.geometryParams.height01 ?? 0.45, 0, 1);
      const swivelDeg = recipe.geometryParams.swivelDeg ?? 0;
      const bedMode01 = THREE.MathUtils.clamp(recipe.geometryParams.bedMode01 ?? fin.bedMode01 ?? 0, 0, 1);
      const rockDeg = THREE.MathUtils.clamp(recipe.geometryParams.rockDeg ?? 0, -14, 14);

      const built = buildProceduralSeating({
        archetype: bp.archetype,
        seed: recipe.seed,
        upholsteryPattern: fin.pattern,
        primaryHex: fin.primaryHex,
        secondaryHex: fin.secondaryHex,
        accentHex: fin.accentHex,
        woodHex: fin.woodHex,
        metalHex: fin.metalHex,
        sizeScale,
        plushness,
        recline01,
        height01,
        swivelDeg,
        bedMode01,
        rockDeg,
        tufted: fin.tufted ?? true,
      });

      const applyExplode = (explodeM: number) => {
        built.upholsteryTier.position.y = explodeM * 0.42;
        built.accentDetailTier.position.y = explodeM * 0.78;
      };
      applyExplode(recipe.constructionTiers.explodeM);

      const poseSim = new SeatingPoseSim({
        seatName: bp.shortLabel,
        seatCount: built.seatCount,
        articulation: built.articulation,
        recline01,
        height01,
        swivelDeg,
        bedMode01,
        rockDeg,
      });

      const buildHudSnapshot = () => ({
        kind: 'seating_pose' as const,
        ...poseSim.getSnapshot(),
      });

      return {
        root: built.root,
        vrmAnchors: built.vrmAnchors,
        needsContinuousLoop: false,
        interactiveBridge: {
          getState: () => buildHudSnapshot(),
          dispatchAction: (action) => {
            const res = poseSim.applyAction(action);
            if (res.changed) return { toast: res.toast };
            return undefined;
          },
          handlePointerHit: (hit) => {
            if (!hit.object) return { handled: false };
            if (bp.articulation === 'recliner') {
              return { handled: true, toast: `Use Recline in the Seating HUD or slider to deploy ${bp.shortLabel}` };
            }
            if (bp.articulation === 'futon') {
              return { handled: true, toast: `Use Sofa ↔ Bed in the Seating HUD to fold ${bp.shortLabel} flat` };
            }
            return { handled: false };
          },
        },
        update: (_dt, _elapsed, explodeM) => {
          applyExplode(explodeM);
        },
        dispose: () => built.disposables.forEach((d) => d.dispose()),
      };
    },
    generateThreeModuleBody(recipe) {
      const s = THREE.MathUtils.clamp(recipe.geometryParams.sizeScale ?? 1.0, 0.8, 1.25);
      const seatW = (bp.seatCount >= 3 ? 2.0 : bp.seatCount === 2 ? 1.5 : 0.74) * s;
      const seatD = 0.84 * s;
      const seatY = (bp.archetype === 'bar_stool' ? 0.68 : 0.44) * s;
      return `
  const baseFrame = new THREE.Mesh(new THREE.BoxGeometry(${seatW.toFixed(3)}, ${(seatY * 0.65).toFixed(3)}, ${(seatD * 0.86).toFixed(3)}), secondaryMat);
  baseFrame.position.y = ${(seatY * 0.325).toFixed(3)};
  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(${(seatW * 0.94).toFixed(3)}, ${(0.16 * s).toFixed(3)}, ${(seatD * 0.88).toFixed(3)}), primaryMat);
  seatCushion.position.y = ${(seatY * 0.65 + 0.08 * s).toFixed(3)};
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(${(seatW * 0.94).toFixed(3)}, ${(0.48 * s).toFixed(3)}, ${(0.16 * s).toFixed(3)}), accentMat);
  backrest.position.set(0, ${(seatY + 0.24 * s).toFixed(3)}, ${(-seatD * 0.35).toFixed(3)});
  root.add(baseFrame, seatCushion, backrest);`;
    },
  };
}

export const SEATING_CUSTOM_ASSETS: CustomParametricAssetDefinition[] =
  SEATING_BLUEPRINTS.map(createSeatingAssetDefinition);

export const SEATING_ASSET_IDS: readonly string[] = SEATING_BLUEPRINTS.map((b) => b.id);
