import * as THREE from 'three';
import { CustomParametricAssetDefinition } from '../types';
import { makeCustomRecipe } from '../recipeHelper';
import { SliderSpec } from '../../types/recipe';
import { buildProceduralTable, TableArchetypeId } from './tableBuilders';
import { formatTablePoseSummary, TableArticulationKind } from './tableKinematics';
import { TableSurfacePattern } from './tableTextures';

interface TableFinishPreset {
  id: string;
  label: string;
  pattern: TableSurfacePattern;
  topHex: string;
  topSecondaryHex: string;
  frameHex: string;
  metalHex: string;
  accentHex: string;
  glassTop?: boolean;
  action01?: number;
}

interface TableBlueprint {
  id: string;
  shortLabel: string;
  name: string;
  description: string;
  environment: 'Indoor' | 'Outdoor';
  archetype: TableArchetypeId;
  articulation: TableArticulationKind;
  massKg: number;
  seed: number;
  finishes: TableFinishPreset[];
}

const TABLE_BLUEPRINTS: TableBlueprint[] = [
  // ======================== 1. LIVING ROOM & COFFEE TABLES (5) ========================
  {
    id: 'table_coffee_modern',
    shortLabel: 'Coffee Table',
    name: 'Mid-Century Slatted Coffee Table',
    description: 'Indoor living room coffee table with beveled hardwood or stone slab top, slatted lower magazine shelf, and brass-tipped splayed legs.',
    environment: 'Indoor',
    archetype: 'coffee_modern',
    articulation: 'static',
    massKg: 24,
    seed: 13001,
    finishes: [
      { id: 'walnut_brass', label: 'American Walnut & Brass', pattern: 'walnut_slab', topHex: '#6c472d', topSecondaryHex: '#462b18', frameHex: '#5e3c24', metalHex: '#d4af52', accentHex: '#c89e48' },
      { id: 'carrara_oak', label: 'Carrara Marble & White Oak', pattern: 'carrara_marble', topHex: '#ebe9e4', topSecondaryHex: '#9c9e9f', frameHex: '#b48a5a', metalHex: '#d2b462', accentHex: '#d2b462' },
      { id: 'travertine_espresso', label: 'Travertine & Espresso', pattern: 'travertine_stone', topHex: '#d7cab4', topSecondaryHex: '#a5947a', frameHex: '#3f291c', metalHex: '#b89a52', accentHex: '#a88a48' },
    ],
  },
  {
    id: 'table_coffee_glass',
    shortLabel: 'Glass Coffee Table',
    name: 'Sculptural Tempered Glass Coffee Table',
    description: 'Low-iron beveled tempered glass coffee table balanced on an interlocking sculptural curved hardwood tripod base with brass pivot hardware.',
    environment: 'Indoor',
    archetype: 'coffee_glass',
    articulation: 'static',
    massKg: 32,
    seed: 13002,
    finishes: [
      { id: 'clear_walnut', label: 'Clear Glass & Walnut', pattern: 'carrara_marble', topHex: '#dff0ee', topSecondaryHex: '#c0dad8', frameHex: '#664126', metalHex: '#d4af52', accentHex: '#c8a24a', glassTop: true },
      { id: 'smoked_ebony', label: 'Smoked Glass & Ebony Ash', pattern: 'carrara_marble', topHex: '#566470', topSecondaryHex: '#3c4752', frameHex: '#2c2926', metalHex: '#b8c0ca', accentHex: '#a0a8b4', glassTop: true },
      { id: 'jade_oak', label: 'Starphire Tint & Natural Oak', pattern: 'carrara_marble', topHex: '#c8ebe2', topSecondaryHex: '#98cfc2', frameHex: '#b68954', metalHex: '#d6b662', accentHex: '#d6b662', glassTop: true },
    ],
  },
  {
    id: 'table_side_end',
    shortLabel: 'End / Bedside Table',
    name: 'Mid-Century Drawer End & Bedside Table',
    description: 'Compact indoor end table and nightstand with recessed storage drawer, turned brass knob, lower display shelf, and splayed brass-ferrule legs.',
    environment: 'Indoor',
    archetype: 'side_end',
    articulation: 'static',
    massKg: 14,
    seed: 13003,
    finishes: [
      { id: 'honey_oak', label: 'Honey White Oak', pattern: 'oak_plank', topHex: '#be8e58', topSecondaryHex: '#8d6235', frameHex: '#b0824e', metalHex: '#d8b456', accentHex: '#d8b456' },
      { id: 'walnut_marble', label: 'Marble Top & Walnut', pattern: 'carrara_marble', topHex: '#eae7e1', topSecondaryHex: '#9c9e9f', frameHex: '#5f3d26', metalHex: '#d2ae52', accentHex: '#d2ae52' },
      { id: 'charcoal_ash', label: 'Charcoal Stained Ash', pattern: 'walnut_slab', topHex: '#3c3f44', topSecondaryHex: '#25282c', frameHex: '#35383e', metalHex: '#c8a656', accentHex: '#c8a656' },
    ],
  },
  {
    id: 'table_console_entry',
    shortLabel: 'Console Table',
    name: 'Slender Entryway & Sofa Console Table',
    description: 'Narrow indoor hallway and sofa-back console table featuring twin recessed drawers, brushed brass bar pulls, and a full-length lower gallery shelf.',
    environment: 'Indoor',
    archetype: 'console_entry',
    articulation: 'static',
    massKg: 26,
    seed: 13004,
    finishes: [
      { id: 'walnut_brass', label: 'Walnut & Brushed Brass', pattern: 'walnut_slab', topHex: '#68442a', topSecondaryHex: '#432816', frameHex: '#5d3b23', metalHex: '#d8b658', accentHex: '#d8b658' },
      { id: 'travertine_oak', label: 'Travertine & Natural Oak', pattern: 'travertine_stone', topHex: '#dcd0bc', topSecondaryHex: '#ab9b82', frameHex: '#b88c58', metalHex: '#d2b05c', accentHex: '#d2b05c' },
      { id: 'ivory_terrazzo', label: 'Speckled Terrazzo & Slate', pattern: 'terrazzo_concrete', topHex: '#dedcd6', topSecondaryHex: '#6c727a', frameHex: '#363b42', metalHex: '#c4cad2', accentHex: '#c4cad2' },
    ],
  },
  {
    id: 'table_nesting_duo',
    shortLabel: 'Nesting Tables',
    name: 'Interactive Nesting Coffee Table Duo',
    description: 'Pair of staggered-height round coffee tables on slender tubular steel bases that smoothly slide apart for guests or tuck neatly together.',
    environment: 'Indoor',
    archetype: 'nesting_duo',
    articulation: 'nesting_spread',
    massKg: 19,
    seed: 13005,
    finishes: [
      { id: 'marble_walnut_brass', label: 'Marble & Walnut Duo', pattern: 'carrara_marble', topHex: '#eceae4', topSecondaryHex: '#9a9d9f', frameHex: '#6d472c', metalHex: '#d2af54', accentHex: '#d2af54', action01: 0.72 },
      { id: 'terrazzo_oak_black', label: 'Terrazzo & Oak (Matte Steel)', pattern: 'terrazzo_concrete', topHex: '#dedbd4', topSecondaryHex: '#5c6168', frameHex: '#b98d5a', metalHex: '#2a2f38', accentHex: '#2a2f38', action01: 0.72 },
      { id: 'compact_nested', label: 'Nested Compact (Travertine)', pattern: 'travertine_stone', topHex: '#d9cbb6', topSecondaryHex: '#a5947c', frameHex: '#7d5636', metalHex: '#c8a654', accentHex: '#c8a654', action01: 0.08 },
    ],
  },

  // ======================== 2. DINING, KITCHEN & PUB TABLES (4) ========================
  {
    id: 'table_dining_farmhouse',
    shortLabel: 'Dining Table',
    name: 'Expandable Farmhouse Timber Dining Table',
    description: 'Heirloom planked indoor dining table with mortised apron, tapered hardwood legs, and a live deployable butterfly extension leaf.',
    environment: 'Indoor',
    archetype: 'dining_farmhouse',
    articulation: 'extend_leaf',
    massKg: 62,
    seed: 13006,
    finishes: [
      { id: 'white_oak', label: 'White Oak Plank', pattern: 'oak_plank', topHex: '#bf905c', topSecondaryHex: '#8f6437', frameHex: '#b0824f', metalHex: '#b8c0ca', accentHex: '#b8c0ca', action01: 0.0 },
      { id: 'walnut_extended', label: 'American Walnut (Leaf Extended)', pattern: 'walnut_slab', topHex: '#69442a', topSecondaryHex: '#432816', frameHex: '#5c3a22', metalHex: '#c4ccd4', accentHex: '#c4ccd4', action01: 1.0 },
      { id: 'rustic_ash', label: 'Smoked Farmhouse Ash', pattern: 'oak_plank', topHex: '#8d7964', topSecondaryHex: '#5d4d3e', frameHex: '#7a6855', metalHex: '#9da6b0', accentHex: '#9da6b0', action01: 0.5 },
    ],
  },
  {
    id: 'table_dining_round',
    shortLabel: 'Round Dining Table',
    name: 'Architectural Fluted Pedestal Dining Table',
    description: 'Sculpted circular 4–6 seat dining table featuring an 18-flute solid timber architectural drum pedestal, weighted floor plinth, and brass collar.',
    environment: 'Indoor',
    archetype: 'dining_round',
    articulation: 'static',
    massKg: 54,
    seed: 13007,
    finishes: [
      { id: 'carrara_walnut', label: 'Carrara Marble & Fluted Walnut', pattern: 'carrara_marble', topHex: '#eeece7', topSecondaryHex: '#9c9fa2', frameHex: '#634027', metalHex: '#d4b054', accentHex: '#d4b054' },
      { id: 'natural_oak', label: 'All Natural White Oak', pattern: 'oak_plank', topHex: '#c49660', topSecondaryHex: '#92673a', frameHex: '#b88b56', metalHex: '#d4b25c', accentHex: '#d4b25c' },
      { id: 'travertine_stone', label: 'Roman Travertine & Espresso', pattern: 'travertine_stone', topHex: '#dfd3be', topSecondaryHex: '#aa9a82', frameHex: '#472f1e', metalHex: '#c8a654', accentHex: '#c8a654' },
    ],
  },
  {
    id: 'table_pub_bistro',
    shortLabel: 'Pub / High-Top Table',
    name: 'High-Top Pub & Cocktail Bar Table',
    description: 'Bar-height circular pub and cocktail table with protective spun-metal edge band, cast-iron pedestal base, and 360° brass footrest ring.',
    environment: 'Indoor',
    archetype: 'pub_bistro',
    articulation: 'static',
    massKg: 30,
    seed: 13008,
    finishes: [
      { id: 'walnut_brass', label: 'Tavern Walnut & Brass', pattern: 'walnut_slab', topHex: '#6a4429', topSecondaryHex: '#422614', frameHex: '#4d301c', metalHex: '#d6b252', accentHex: '#d6b252' },
      { id: 'marble_chrome', label: 'Bistro Marble & Chrome', pattern: 'carrara_marble', topHex: '#ece9e4', topSecondaryHex: '#9a9d9f', frameHex: '#2f343c', metalHex: '#cfd6de', accentHex: '#cfd6de' },
      { id: 'oak_copper', label: 'Weathered Oak & Copper', pattern: 'oak_plank', topHex: '#b38654', topSecondaryHex: '#7e5832', frameHex: '#523b28', metalHex: '#c97b52', accentHex: '#c97b52' },
    ],
  },
  {
    id: 'table_kitchen_island',
    shortLabel: 'Kitchen Island',
    name: 'Butcher-Block Prep Kitchen Island Table',
    description: 'Chef-grade freestanding kitchen island with thick end-grain butcher block top, breakfast overhang, twin cookware slat shelves, drawers, and towel bar.',
    environment: 'Indoor',
    archetype: 'kitchen_island',
    articulation: 'static',
    massKg: 74,
    seed: 13009,
    finishes: [
      { id: 'maple_sage', label: 'Maple Butcher Block & Sage Base', pattern: 'butcher_block', topHex: '#d4a872', topSecondaryHex: '#98693b', frameHex: '#5b7261', metalHex: '#cbd2da', accentHex: '#cbd2da' },
      { id: 'walnut_ivory', label: 'Walnut Block & Cream Base', pattern: 'butcher_block', topHex: '#8d5d38', topSecondaryHex: '#54321a', frameHex: '#ddd7cb', metalHex: '#d4b258', accentHex: '#d4b258' },
      { id: 'maple_navy', label: 'Hard Maple & Deep Navy', pattern: 'butcher_block', topHex: '#d7ae78', topSecondaryHex: '#9e7040', frameHex: '#2b3e57', metalHex: '#d2b462', accentHex: '#d2b462' },
    ],
  },

  // ======================== 3. OFFICE, DESK & WORKBENCH TABLES (3) ========================
  {
    id: 'table_desk_standing',
    shortLabel: 'Standing Desk',
    name: 'Motorized Sit-Stand Office Desk',
    description: 'Dual-motor telescoping steel sit-to-stand office desk with chamfered desktop, twin cable grommets, rear cable tray, and OLED memory controller.',
    environment: 'Indoor',
    archetype: 'desk_standing',
    articulation: 'standing_desk',
    massKg: 48,
    seed: 13010,
    finishes: [
      { id: 'walnut_seated', label: 'Walnut Top (Seated 74cm)', pattern: 'walnut_slab', topHex: '#6c472c', topSecondaryHex: '#462a17', frameHex: '#242933', metalHex: '#bcc4ce', accentHex: '#38bdf8', action01: 0.04 },
      { id: 'oak_standing', label: 'White Oak (Standing 118cm)', pattern: 'oak_plank', topHex: '#c69963', topSecondaryHex: '#946a3b', frameHex: '#242933', metalHex: '#d0d6de', accentHex: '#34d399', action01: 0.92 },
      { id: 'slate_studio', label: 'Studio Terrazzo (Mid Height)', pattern: 'terrazzo_concrete', topHex: '#d2d4d8', topSecondaryHex: '#646b75', frameHex: '#1f242c', metalHex: '#a4aeb8', accentHex: '#f59e0b', action01: 0.48 },
    ],
  },
  {
    id: 'table_conference',
    shortLabel: 'Conference Table',
    name: 'Executive Boat-Shaped Conference Table',
    description: '2.6m executive boardroom table with gracefully tapered boat-shaped slab, flush anodized AV/power trough, and twin architectural steel trestle frames.',
    environment: 'Indoor',
    archetype: 'conference',
    articulation: 'static',
    massKg: 96,
    seed: 13011,
    finishes: [
      { id: 'american_walnut', label: 'American Walnut & Brushed Steel', pattern: 'walnut_slab', topHex: '#674329', topSecondaryHex: '#412615', frameHex: '#4e311d', metalHex: '#c6cdd6', accentHex: '#c6cdd6' },
      { id: 'carrara_boardroom', label: 'Carrara Stone & Champagne Brass', pattern: 'carrara_marble', topHex: '#eceae5', topSecondaryHex: '#9b9ea2', frameHex: '#363b42', metalHex: '#d4b460', accentHex: '#d4b460' },
      { id: 'white_oak_graphite', label: 'Rift White Oak & Graphite', pattern: 'oak_plank', topHex: '#c0935e', topSecondaryHex: '#8d6438', frameHex: '#323740', metalHex: '#8a929e', accentHex: '#8a929e' },
    ],
  },
  {
    id: 'table_workbench',
    shortLabel: 'Shop Workbench',
    name: 'Heavy Timber & Steel Shop Workbench',
    description: 'Garage and maker studio workbench with laminated butcher-block top, rear tool stop rail, bolted steel legs, lower deck shelf, and cast-iron front vise.',
    environment: 'Indoor',
    archetype: 'workbench',
    articulation: 'static',
    massKg: 68,
    seed: 13012,
    finishes: [
      { id: 'maple_cobalt', label: 'Maple Top & Cobalt Vise', pattern: 'butcher_block', topHex: '#cfa36c', topSecondaryHex: '#96683b', frameHex: '#8e6b46', metalHex: '#bcc4ce', accentHex: '#2c5da8' },
      { id: 'maple_crimson', label: 'Maple Top & Crimson Vise', pattern: 'butcher_block', topHex: '#d2a66e', topSecondaryHex: '#97693a', frameHex: '#8b6844', metalHex: '#c4cbd4', accentHex: '#b4342e' },
      { id: 'oak_industrial', label: 'Oiled Oak & Industrial Yellow', pattern: 'oak_plank', topHex: '#b88954', topSecondaryHex: '#825b32', frameHex: '#7d5c3a', metalHex: '#b0b8c2', accentHex: '#d49a24' },
    ],
  },

  // ======================== 4. OUTDOOR, PATIO & EVENT TABLES (4) ========================
  {
    id: 'table_picnic_park',
    shortLabel: 'Picnic Table',
    name: 'Outdoor Park Timber Picnic Table & Benches',
    description: 'Classic outdoor park and campground A-frame timber picnic table with spaced plank top, galvanized carriage bolts, and 4 grounded VRM bench seats.',
    environment: 'Outdoor',
    archetype: 'picnic_park',
    articulation: 'static',
    massKg: 76,
    seed: 13013,
    finishes: [
      { id: 'redwood_cedar', label: 'Western Red Cedar', pattern: 'patio_teak', topHex: '#a55c38', topSecondaryHex: '#6f381e', frameHex: '#8c4b2c', metalHex: '#b8c0c8', accentHex: '#b8c0c8' },
      { id: 'honey_pine', label: 'Pressure-Treated Honey Pine', pattern: 'patio_teak', topHex: '#c4965c', topSecondaryHex: '#8e6536', frameHex: '#ad804c', metalHex: '#b8c0c8', accentHex: '#b8c0c8' },
      { id: 'weathered_driftwood', label: 'Weathered Coastal Teak', pattern: 'patio_teak', topHex: '#9d9589', topSecondaryHex: '#6c655c', frameHex: '#857d72', metalHex: '#b0b8c0', accentHex: '#b0b8c0' },
    ],
  },
  {
    id: 'table_patio_umbrella',
    shortLabel: 'Patio Umbrella Table',
    name: 'Outdoor Patio Dining Table & Market Umbrella',
    description: 'Weatherproof outdoor teak dining table with true center umbrella aperture, crank mast, and deployable octagonal market canopy with 8 interior wooden ribs.',
    environment: 'Outdoor',
    archetype: 'patio_umbrella',
    articulation: 'patio_umbrella',
    massKg: 46,
    seed: 13014,
    finishes: [
      { id: 'terracotta_teak', label: 'Teak & Terracotta Canopy', pattern: 'patio_teak', topHex: '#b37d48', topSecondaryHex: '#7d5228', frameHex: '#9c6c3d', metalHex: '#d2ae54', accentHex: '#c45435', action01: 1.0 },
      { id: 'riviera_navy', label: 'Teak & Riviera Navy Canopy', pattern: 'patio_teak', topHex: '#ba8550', topSecondaryHex: '#82572d', frameHex: '#9e6f40', metalHex: '#d2b25c', accentHex: '#23426c', action01: 1.0 },
      { id: 'sage_closed', label: 'Garden Sage (Canopy Folded)', pattern: 'patio_teak', topHex: '#ae7a46', topSecondaryHex: '#784e26', frameHex: '#96683a', metalHex: '#c8a856', accentHex: '#4f7a58', action01: 0.0 },
    ],
  },
  {
    id: 'table_cafe_terrace',
    shortLabel: 'Café Bistro Table',
    name: 'French Sidewalk Café Bistro Table',
    description: 'Iconic outdoor Parisian terrace bistro table with circular Carrara marble slab, spun-brass gallery rim, and ornate 3-claw scrolled cast-iron base.',
    environment: 'Outdoor',
    archetype: 'cafe_terrace',
    articulation: 'static',
    massKg: 28,
    seed: 13015,
    finishes: [
      { id: 'paris_marble_brass', label: 'Parisian Carrara & Brass', pattern: 'carrara_marble', topHex: '#efede8', topSecondaryHex: '#9a9ea2', frameHex: '#252930', metalHex: '#d8b454', accentHex: '#d8b454' },
      { id: 'verona_travertine', label: 'Verona Travertine & Bronze', pattern: 'travertine_stone', topHex: '#ded2bd', topSecondaryHex: '#a7967d', frameHex: '#2b2826', metalHex: '#b88a4c', accentHex: '#b88a4c' },
      { id: 'milan_terrazzo', label: 'Milanese Terrazzo & Chrome', pattern: 'terrazzo_concrete', topHex: '#dfddd7', topSecondaryHex: '#606670', frameHex: '#242932', metalHex: '#cfd6de', accentHex: '#cfd6de' },
    ],
  },
  {
    id: 'table_folding_banquet',
    shortLabel: 'Folding Utility Table',
    name: 'Indoor/Outdoor Folding Banquet & Camp Table',
    description: 'Versatile 1.8m folding event, catering, and patio utility table with beveled weatherproof slab top and hinged wishbone steel legs that fold flat.',
    environment: 'Outdoor',
    archetype: 'folding_banquet',
    articulation: 'folding_legs',
    massKg: 16,
    seed: 13016,
    finishes: [
      { id: 'granite_white', label: 'Granite White (Deployed)', pattern: 'terrazzo_concrete', topHex: '#e4e5e8', topSecondaryHex: '#b4b9c2', frameHex: '#333942', metalHex: '#a8b0ba', accentHex: '#a8b0ba', action01: 0.0 },
      { id: 'cedar_picnic', label: 'Camp Woodgrain (Deployed)', pattern: 'patio_teak', topHex: '#b4824f', topSecondaryHex: '#7d542b', frameHex: '#323740', metalHex: '#9ea6b0', accentHex: '#9ea6b0', action01: 0.0 },
      { id: 'folded_flat', label: 'Folded Flat Storage', pattern: 'terrazzo_concrete', topHex: '#dde0e5', topSecondaryHex: '#aeb4be', frameHex: '#333942', metalHex: '#a8b0ba', accentHex: '#a8b0ba', action01: 1.0 },
    ],
  },
];

function buildSlidersForTable(bp: TableBlueprint): SliderSpec[] {
  const sliders: SliderSpec[] = [
    {
      key: 'finishIdx',
      label: 'Surface & Finish',
      min: 0,
      max: bp.finishes.length - 1,
      step: 1,
    },
  ];

  if (bp.articulation === 'standing_desk') {
    sliders.push({ key: 'action01', label: 'Motorized Desk Height', min: 0, max: 1, step: 0.02 });
  } else if (bp.articulation === 'patio_umbrella') {
    sliders.push({ key: 'action01', label: 'Umbrella Canopy Open', min: 0, max: 1, step: 0.02 });
  } else if (bp.articulation === 'extend_leaf') {
    sliders.push({ key: 'action01', label: 'Extension Leaf', min: 0, max: 1, step: 0.02 });
  } else if (bp.articulation === 'nesting_spread') {
    sliders.push({ key: 'action01', label: 'Nesting Spread', min: 0, max: 1, step: 0.02 });
  } else if (bp.articulation === 'folding_legs') {
    sliders.push({ key: 'action01', label: 'Fold Legs Flat', min: 0, max: 1, step: 0.02 });
  }

  sliders.push(
    { key: 'topThickness', label: 'Tabletop Thickness', min: 0.7, max: 1.4, step: 0.05, unit: 'x' },
    { key: 'sizeScale', label: 'Table Scale', min: 0.78, max: 1.28, step: 0.02, unit: 'x' },
  );

  return sliders;
}

function createTableAssetDefinition(bp: TableBlueprint): CustomParametricAssetDefinition {
  const sliders = buildSlidersForTable(bp);
  const isPedestalOrRound =
    bp.archetype === 'dining_round' ||
    bp.archetype === 'pub_bistro' ||
    bp.archetype === 'cafe_terrace' ||
    bp.archetype === 'patio_umbrella';

  const presets = bp.finishes.map((fin, idx) => ({
    id: `${bp.id}_${fin.id}`,
    label: fin.label,
    recipe: makeCustomRecipe({
      customAssetId: bp.id,
      presetId: `${bp.id}_${fin.id}`,
      name: `${bp.shortLabel} (${fin.label})`,
      seed: bp.seed + idx * 19,
      geometryParams: {
        finishIdx: idx,
        action01: fin.action01 ?? (bp.articulation === 'patio_umbrella' ? 1.0 : bp.articulation === 'nesting_spread' ? 0.72 : 0.0),
        topThickness: 1.0,
        sizeScale: 1.0,
      },
      baseColor: fin.topHex,
      accentColor: fin.metalHex,
      roughness: fin.glassTop ? 0.08 : fin.pattern === 'carrara_marble' ? 0.22 : 0.44,
      metalness: 0.0,
      colliderStrategy: isPedestalOrRound ? 'convex_hull' : 'compound_boxes',
      massKg: bp.massKg,
      foleyProfile: fin.glassTop
        ? 'glass_clink'
        : fin.pattern === 'carrara_marble' || fin.pattern === 'travertine_stone' || fin.pattern === 'terrazzo_concrete'
          ? 'stone_crunch'
          : 'hollow_wood',
    }),
  }));

  return {
    id: bp.id,
    shortLabel: bp.shortLabel,
    name: bp.name,
    category: 'Tables & Surfaces',
    description: bp.description,
    sliders,
    presets,
    generate(recipe) {
      const fIdx = Math.max(0, Math.min(bp.finishes.length - 1, Math.round(recipe.geometryParams.finishIdx ?? 0)));
      const fin = bp.finishes[fIdx] ?? bp.finishes[0];
      const sizeScale = THREE.MathUtils.clamp(recipe.geometryParams.sizeScale ?? 1.0, 0.75, 1.32);
      const topThicknessScale = THREE.MathUtils.clamp(recipe.geometryParams.topThickness ?? 1.0, 0.65, 1.45);
      const action01 = THREE.MathUtils.clamp(
        recipe.geometryParams.action01 ?? fin.action01 ?? (bp.articulation === 'patio_umbrella' ? 1.0 : 0.0),
        0,
        1,
      );

      const built = buildProceduralTable({
        archetype: bp.archetype,
        seed: recipe.seed,
        topPattern: fin.pattern,
        topHex: fin.topHex,
        topSecondaryHex: fin.topSecondaryHex,
        frameHex: fin.frameHex,
        metalHex: fin.metalHex,
        accentHex: fin.accentHex,
        sizeScale,
        topThicknessScale,
        action01,
        glassTop: fin.glassTop,
      });

      const applyExplode = (explodeM: number) => {
        built.tabletopTier.position.y = explodeM * 0.45;
        built.hardwareDetailTier.position.y = explodeM * 0.78;
      };
      applyExplode(recipe.constructionTiers.explodeM);

      const topHeightCm = Math.round(built.topHeightM * 100);
      const widthCm = Math.round(built.widthM * 100);
      const depthCm = Math.round(built.depthM * 100);

      const buildHudSnapshot = () => ({
        kind: 'table_rig' as const,
        tableName: bp.shortLabel,
        environment: bp.environment,
        articulation: built.articulation,
        topHeightCm,
        widthCm,
        depthCm,
        seatCount: built.seatCount,
        action01,
        poseSummary: formatTablePoseSummary({
          articulation: built.articulation,
          topHeightCm,
          widthCm,
          depthCm,
          action01,
          seatCount: built.seatCount,
        }),
      });

      return {
        root: built.root,
        vrmAnchors: built.vrmAnchors,
        needsContinuousLoop: false,
        interactiveBridge: {
          getState: () => buildHudSnapshot(),
          dispatchAction: () => undefined,
        },
        update: (_dt, _elapsed, explodeM) => {
          applyExplode(explodeM);
        },
        dispose: () => built.disposables.forEach((d) => d.dispose()),
      };
    },
    generateThreeModuleBody(recipe) {
      const s = THREE.MathUtils.clamp(recipe.geometryParams.sizeScale ?? 1.0, 0.75, 1.3);
      const w = (bp.archetype === 'conference' ? 2.5 : bp.archetype === 'side_end' ? 0.54 : 1.4) * s;
      const d = (bp.archetype === 'console_entry' ? 0.38 : bp.archetype === 'side_end' ? 0.46 : 0.8) * s;
      const h = (bp.archetype.startsWith('coffee') || bp.archetype === 'nesting_duo' ? 0.43 : bp.archetype === 'pub_bistro' ? 1.05 : 0.76) * s;
      return `
  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(${w.toFixed(3)}, ${(0.04 * s).toFixed(3)}, ${d.toFixed(3)}), primaryMat);
  tabletop.position.y = ${(h - 0.02 * s).toFixed(3)};
  root.add(tabletop);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(${(0.022 * s).toFixed(3)}, ${(0.016 * s).toFixed(3)}, ${(h - 0.04 * s).toFixed(3)}, 12), secondaryMat);
      leg.position.set(sx * ${(w * 0.42).toFixed(3)}, ${((h - 0.04 * s) * 0.5).toFixed(3)}, sz * ${(d * 0.40).toFixed(3)});
      root.add(leg);
    }
  }`;
    },
  };
}

export const TABLE_CUSTOM_ASSETS: CustomParametricAssetDefinition[] =
  TABLE_BLUEPRINTS.map(createTableAssetDefinition);

export const TABLE_ASSET_IDS: readonly string[] = TABLE_BLUEPRINTS.map((b) => b.id);
