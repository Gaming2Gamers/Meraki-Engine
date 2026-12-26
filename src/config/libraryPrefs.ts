import { ProceduralCatalogEntry } from '../customAssets/catalog';
import { ProfessionId } from './professions';

export type LibraryDepartmentId =
  | 'electronics_computing'
  | 'kitchen_food'
  | 'produce_ranch'
  | 'furniture_home'
  | 'music_instruments'
  | 'aviation_vehicles'
  | 'engines_controls'
  | 'emergency_rescue'
  | 'medical_healthcare'
  | 'armory_tactical'
  | 'boats_fishing'
  | 'housekeeping_cleaning'
  | 'construction_hardware'
  | 'procedural_labs';

export interface LibraryDepartmentDef {
  id: LibraryDepartmentId;
  label: string;
  shortLabel: string;
  subtitle: string;
  accentHex: string;
  categories: string[];
}

export const LIBRARY_DEPARTMENTS: LibraryDepartmentDef[] = [
  {
    id: 'electronics_computing',
    label: 'Electronics & PCBs',
    shortLabel: 'Electronics',
    subtitle: 'PCBs, calculators, PCs, power panels, telecom & mechatronics',
    accentHex: '#22d3ee',
    categories: [
      'Electronics & PCBs',
      'Electrical & Power',
      'Security & Mechatronics',
      'Architecture & Telecom',
    ],
  },
  {
    id: 'kitchen_food',
    label: 'Kitchen & Food',
    shortLabel: 'Kitchen',
    subtitle: 'Dishes, bakery, toaster, BBQ grill & appliances',
    accentHex: '#f59e0b',
    categories: ['Food & Bakery', 'Appliances & Culinary'],
  },
  {
    id: 'produce_ranch',
    label: 'Farm, Plants & Produce',
    shortLabel: 'Farm & Produce',
    subtitle: 'Pasture cow, 38 fruits, 47 veggies & botanicals',
    accentHex: '#84cc16',
    categories: [
      'Livestock & Ranch',
      'Fruits',
      'Vegetables',
      'Architecture & Botanicals',
    ],
  },
  {
    id: 'furniture_home',
    label: 'Furniture & Architecture',
    shortLabel: 'Furniture',
    subtitle: 'Sofas, tables, frames, lighting, stairs & shrines',
    accentHex: '#10b981',
    categories: [
      'Seating & Furniture',
      'Tables & Surfaces',
      'Art & Photo Frames',
      'Architecture & Traversal',
      'Architecture & Shrines',
      'Lighting & Dungeon Props',
    ],
  },
  {
    id: 'music_instruments',
    label: 'Music & Instruments',
    shortLabel: 'Music',
    subtitle: 'Playable piano, drums, guitar, violin, sax, harp & synth',
    accentHex: '#c084fc',
    categories: ['Instruments & Synth'],
  },
  {
    id: 'aviation_vehicles',
    label: 'Aviation & Vehicles',
    shortLabel: 'Vehicles',
    subtitle: 'Boeing 747, VTOL, helicopter, rigs, bikes & heavy equipment',
    accentHex: '#38bdf8',
    categories: [
      'Aerospace & Aviation',
      'Aerospace & VTOL',
      'Rotorcraft & Helicopter',
      'Complete Vehicles',
      'Motorcycles & Two-Wheelers',
      'Heavy Equipment',
      'Automotive & Vehicles',
      'Chassis & Corners',
      'Chassis & Suspension',
      'Cockpit & Armor',
      'Bodywork & Aero',
    ],
  },
  {
    id: 'engines_controls',
    label: 'Engines & Controls',
    shortLabel: 'Engines',
    subtitle: 'Cutaway V8, inline-4, rotary, turbofan, drivetrain & shifters',
    accentHex: '#f97316',
    categories: [
      'Cutaway Engines & Powertrains',
      'Vehicle Controls',
      'Powertrain & Cooling',
      'Steering, Brakes & Drivetrain',
    ],
  },
  {
    id: 'emergency_rescue',
    label: 'Emergency & First Aid',
    shortLabel: 'Emergency',
    subtitle: 'AED station, fire extinguisher, trauma & escape',
    accentHex: '#ef4444',
    categories: ['Life-Saving & Emergency'],
  },
  {
    id: 'medical_healthcare',
    label: 'Medical & Healthcare',
    shortLabel: 'Medical',
    subtitle: 'Hospital bed, wheelchair, dentist chair, IV drip, stethoscope, X-ray & 25 clinical tools',
    accentHex: '#0ea5e9',
    categories: ['Medical & Healthcare'],
  },
  {
    id: 'armory_tactical',
    label: 'G2G Force',
    shortLabel: 'G2G Force',
    subtitle: 'All 14 Gaming2Gamers tactical firearms, SG-1 energy guns, heavy launchers & Sanctuary weapons',
    accentHex: '#a855f7',
    categories: ['Weapons & Firearms', 'Sanctuary Armory'],
  },
  {
    id: 'boats_fishing',
    label: 'Boats & Maritime',
    shortLabel: 'Maritime',
    subtitle: 'Sailboats, fishing skiffs, lighthouse, fish, rods & reels',
    accentHex: '#0ea5e9',
    categories: ['Boats & Fishing', 'Architecture & Maritime'],
  },
  {
    id: 'housekeeping_cleaning',
    label: 'Housekeeping & Cleaning',
    shortLabel: 'Housekeeping',
    subtitle: 'Vacuums, mops, brooms, irons, cleaning caddies & bins',
    accentHex: '#14b8a6',
    categories: ['Housekeeping & Cleaning'],
  },
  {
    id: 'construction_hardware',
    label: 'Construction & Home Depot',
    shortLabel: 'Construction',
    subtitle: '61 standalone builders + 35,100 indexed SKUs (26 aisles), modular house, individual fridge/range/dishwasher/microwave/wine appliances, beds, vanities, toilets, gym & routed millwork',
    accentHex: '#f97316',
    categories: ['Construction & Home Depot'],
  },
  {
    id: 'procedural_labs',
    label: 'Creatures, Labs & Saved',
    shortLabel: 'Labs & Saved',
    subtitle: 'Dinosaurs, core shape generators & your saved kits',
    accentHex: '#6366f1',
    categories: [
      'Creatures & Biomechanics',
      'CAD Hard-Surface',
      'Curves & Strands',
      'Soft-Body XPBD',
      'Creatures & IK',
      'Biomes & Fluids',
      'Material Forge',
      'Saved Variants',
    ],
  },
];

export const LIBRARY_PREFS_STORAGE_KEY = 'meraki_library_prefs_v1';
export const MAX_RECENT_ITEMS = 10;

export interface LibraryPrefsState {
  favoriteIds: string[];
  recentIds: string[];
  pinnedAssetIds: string[];
  keepOpen: boolean;
}

export const DEFAULT_LIBRARY_PREFS: LibraryPrefsState = {
  favoriteIds: [],
  recentIds: [],
  pinnedAssetIds: [],
  keepOpen: true,
};

export function loadLibraryPrefs(): LibraryPrefsState {
  if (typeof window === 'undefined') return { ...DEFAULT_LIBRARY_PREFS };
  try {
    const raw = window.localStorage.getItem(LIBRARY_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LIBRARY_PREFS };
    const parsed = JSON.parse(raw) as Partial<LibraryPrefsState>;
    return {
      favoriteIds: Array.isArray(parsed.favoriteIds)
        ? parsed.favoriteIds.filter((x): x is string => typeof x === 'string')
        : [],
      recentIds: Array.isArray(parsed.recentIds)
        ? parsed.recentIds.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT_ITEMS)
        : [],
      pinnedAssetIds: Array.isArray(parsed.pinnedAssetIds)
        ? parsed.pinnedAssetIds.filter((x): x is string => typeof x === 'string')
        : [],
      keepOpen: typeof parsed.keepOpen === 'boolean' ? parsed.keepOpen : true,
    };
  } catch {
    return { ...DEFAULT_LIBRARY_PREFS };
  }
}

export function saveLibraryPrefs(prefs: LibraryPrefsState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIBRARY_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota restrictions
  }
}

export function toggleFavoriteId(favoriteIds: string[], entryId: string): string[] {
  return favoriteIds.includes(entryId)
    ? favoriteIds.filter((id) => id !== entryId)
    : [entryId, ...favoriteIds];
}

export function recordRecentId(recentIds: string[], entryId: string, limit = MAX_RECENT_ITEMS): string[] {
  return [entryId, ...recentIds.filter((id) => id !== entryId)].slice(0, limit);
}

export function togglePinnedAssetId(pinnedAssetIds: string[], assetId: string): string[] {
  return pinnedAssetIds.includes(assetId)
    ? pinnedAssetIds.filter((id) => id !== assetId)
    : [assetId, ...pinnedAssetIds];
}

export function getDepartmentForEntry(entry: ProceduralCatalogEntry): LibraryDepartmentDef {
  if (entry.kind === 'core_family' || entry.kind === 'saved_variant') {
    return LIBRARY_DEPARTMENTS[LIBRARY_DEPARTMENTS.length - 1];
  }
  const found = LIBRARY_DEPARTMENTS.find((dept) => dept.categories.includes(entry.category));
  return found ?? LIBRARY_DEPARTMENTS[LIBRARY_DEPARTMENTS.length - 1];
}

export function getDepartmentForProfession(professionId: ProfessionId): LibraryDepartmentId | null {
  switch (professionId) {
    case 'engineer':
      return 'electronics_computing';
    case 'chef':
      return 'kitchen_food';
    case 'pilot':
      return 'aviation_vehicles';
    case 'mechanic':
      return 'engines_controls';
    case 'interior':
      return 'furniture_home';
    case 'responder':
      return 'emergency_rescue';
    case 'botanist':
      return 'produce_ranch';
    case 'musician':
      return 'music_instruments';
    case 'g2g_force':
    case 'archivist':
      return 'armory_tactical';
    case 'angler':
      return 'boats_fishing';
    case 'housekeeper':
      return 'housekeeping_cleaning';
    case 'doctor':
      return 'medical_healthcare';
    case 'builder':
      return 'construction_hardware';
    default:
      return null;
  }
}

export interface DepartmentSummary {
  department: LibraryDepartmentDef;
  count: number;
  entries: ProceduralCatalogEntry[];
}

export function groupMainEntriesByDepartment(entries: ProceduralCatalogEntry[]): DepartmentSummary[] {
  const buckets = new Map<LibraryDepartmentId, ProceduralCatalogEntry[]>();
  for (const dept of LIBRARY_DEPARTMENTS) {
    buckets.set(dept.id, []);
  }
  for (const entry of entries) {
    if (entry.isSubPart) continue;
    const dept = getDepartmentForEntry(entry);
    buckets.get(dept.id)!.push(entry);
  }
  return LIBRARY_DEPARTMENTS.map((department) => {
    const list = buckets.get(department.id) ?? [];
    return {
      department,
      count: list.length,
      entries: list,
    };
  });
}

/**
 * Fast, relevance-ranked Quick-Jump search for Spotlight & Side Shelf instant typing:
 * Exact prefix matches on shortLabel/name sort above general keyword hits, and main objects
 * sort above sub-parts so typing "cow" or "toast" immediately highlights the best match.
 */
export function searchQuickJumpEntries(
  entries: ProceduralCatalogEntry[],
  query: string,
  limit = 18,
): ProceduralCatalogEntry[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return entries.filter((e) => !e.isSubPart).slice(0, limit);

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const scored: Array<{ entry: ProceduralCatalogEntry; score: number }> = [];

  for (const item of entries) {
    const idL = `${item.id} ${item.defaultRecipe.customAssetId ?? ''}`.trim().toLowerCase();
    const customIdL = (item.defaultRecipe.customAssetId ?? item.id).toLowerCase();
    const shortL = item.shortLabel.toLowerCase();
    const nameL = item.name.toLowerCase();
    const catL = item.category.toLowerCase();
    const dept = getDepartmentForEntry(item);
    const deptL = `${dept.label} ${dept.shortLabel}`.toLowerCase();
    const g2gKeywords = dept.id === 'armory_tactical' ? 'g2g force gaming2gamers armory weapons' : '';
    const constKeywords =
      dept.id === 'construction_hardware'
        ? 'construction home depot hardware lumber building house framing diy contractor appliance fridge refrigerator range oven stove dishwasher microwave wine cooler bed king queen bunk dresser wardrobe armoire hall-tree vanity sink p-trap toilet bidet bookcase desk credenza oled gym squat rack barbell treadmill dumbbell kettlebell laundry dryer vent chamfer routed shaker ogee crown molding ceiling fan chandelier fireplace garage rack tote pressure washer mower earthquake seismic hurricane storm shutter simpson strap hold-down generator ats solar ev charger battery thermostat doorbell camera nvr pergola planter garden sku'
        : '';
    const haystack = [
      idL,
      nameL,
      shortL,
      catL,
      deptL,
      g2gKeywords,
      constKeywords,
      item.description.toLowerCase(),
      (item.parentShortLabel ?? '').toLowerCase(),
      ...item.presets.map((p) => p.label.toLowerCase()),
    ].join(' ');

    if (!tokens.every((tok) => haystack.includes(tok))) continue;

    let score = 0;
    if (customIdL === trimmed || shortL === trimmed || nameL === trimmed) score += 100;
    else if (shortL.startsWith(trimmed) || nameL.startsWith(trimmed)) score += 70;
    else if (trimmed.includes('_') && customIdL.includes(trimmed)) score += 60;
    else if (shortL.includes(trimmed) || nameL.includes(trimmed)) score += 45;
    else if (catL.includes(trimmed) || deptL.includes(trimmed)) score += 25;
    else score += 10;

    if (!item.isSubPart) score += 20;
    if (item.subParts.length > 0) score += 8;
    if (item.kind === 'custom_forge') score += 5;

    scored.push({ entry: item, score });
  }

  scored.sort((a, b) => b.score - a.score || a.entry.shortLabel.localeCompare(b.entry.shortLabel));
  return scored.slice(0, limit).map((s) => s.entry);
}
