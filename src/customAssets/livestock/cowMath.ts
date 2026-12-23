/**
 * Pure bovine anatomy, breed coat palettes, VRM riding mount coordinates,
 * and complete 8-Primal-Cut culinary & anatomical breakdown data for `livestock_cow_v1`.
 */

export type CowBreedId = 'holstein' | 'hereford' | 'highland' | 'jersey';

export type PrimalCutId =
  | 'chuck'
  | 'rib'
  | 'short_loin'
  | 'sirloin'
  | 'round'
  | 'brisket'
  | 'plate_flank'
  | 'shank';

export interface CowBreedSpec {
  id: CowBreedId;
  label: string;
  baseHex: string;
  patchHex: string;
  muzzleHex: string;
  hornDefault: boolean;
  saddleLeatherHex: string;
  blanketHex: string;
  weightKg: number;
  dailyYieldLiters: number;
  butterfatPct: number;
  originNote: string;
}

export const COW_BREEDS: Record<CowBreedId, CowBreedSpec> = {
  holstein: {
    id: 'holstein',
    label: 'Holstein Friesian',
    baseHex: '#f6f4ee',
    patchHex: '#1f232a',
    muzzleHex: '#e3b4aa',
    hornDefault: true,
    saddleLeatherHex: '#6c3c1e',
    blanketHex: '#b4342a',
    weightKg: 680,
    dailyYieldLiters: 32,
    butterfatPct: 3.8,
    originNote: 'Iconic black-and-white dairy cow known for gentle temperament and top daily milk yield.',
  },
  hereford: {
    id: 'hereford',
    label: 'Hereford Red & White',
    baseHex: '#943c22',
    patchHex: '#f5f2ea',
    muzzleHex: '#e4b7ac',
    hornDefault: true,
    saddleLeatherHex: '#593018',
    blanketHex: '#2f5c4d',
    weightKg: 720,
    dailyYieldLiters: 12,
    butterfatPct: 4.0,
    originNote: 'Hardy heritage pasture breed with rich russet coat and distinctive white face & belly.',
  },
  highland: {
    id: 'highland',
    label: 'Scottish Highland',
    baseHex: '#a85a2a',
    patchHex: '#7d3f1c',
    muzzleHex: '#4f3a30',
    hornDefault: true,
    saddleLeatherHex: '#4c2b16',
    blanketHex: '#2a4a6b',
    weightKg: 600,
    dailyYieldLiters: 10,
    butterfatPct: 4.3,
    originNote: 'Beloved shaggy copper-coated Highland cow with sweeping horns and calm pet personality.',
  },
  jersey: {
    id: 'jersey',
    label: 'Jersey Warm Fawn',
    baseHex: '#c89b66',
    patchHex: '#8d643c',
    muzzleHex: '#3a3330',
    hornDefault: false,
    saddleLeatherHex: '#6b3b20',
    blanketHex: '#8d2f3c',
    weightKg: 490,
    dailyYieldLiters: 22,
    butterfatPct: 5.2,
    originNote: 'Compact, affectionate golden-fawn cow prized for rich 5.2% butterfat cream and easy riding size.',
  },
};

export interface PrimalCutSpec {
  id: PrimalCutId;
  label: string;
  shortLabel: string;
  colorHex: string;
  anatomicalRegion: string;
  retailCuts: string;
  tenderness: 'Very Tender' | 'Tender' | 'Medium' | 'Rich & Tough';
  bestCookingMethod: string;
  culinaryNote: string;
  /** Local 3D region on the cow torso (head faces +Z, feet grounded at y = 0). */
  zoneCenter: [number, number, number];
  zoneSize: [number, number, number];
}

export const COW_PRIMAL_CUTS: PrimalCutSpec[] = [
  {
    id: 'chuck',
    label: 'Chuck (Shoulder & Neck)',
    shortLabel: 'Chuck',
    colorHex: '#ef4444',
    anatomicalRegion: 'Upper forequarter shoulder blade, neck, and first 5 ribs',
    retailCuts: 'Chuck Roast, Flat Iron Steak, Denver Steak, Prime Ground Beef (80/20)',
    tenderness: 'Rich & Tough',
    bestCookingMethod: 'Slow braise, pot roast, smoking, or grinding for juicy burgers',
    culinaryNote: 'Heavily worked shoulder muscle packed with marbling and collagen that melts into deep beefy flavor.',
    zoneCenter: [0, 1.07, 0.36],
    zoneSize: [0.68, 0.44, 0.42],
  },
  {
    id: 'rib',
    label: 'Rib (Mid-Upper Back)',
    shortLabel: 'Rib',
    colorHex: '#f97316',
    anatomicalRegion: 'Ribs 6 through 12 along the upper spine beneath the saddle seat',
    retailCuts: 'Ribeye Steak, Tomahawk, Standing Prime Rib Roast, Back Ribs',
    tenderness: 'Very Tender',
    bestCookingMethod: 'High-heat sear, cast-iron baste, grill, or dry-roast',
    culinaryNote: 'Minimally worked support muscle with abundant intramuscular marbling—widely prized as the richest steak cut.',
    zoneCenter: [0, 1.15, 0.04],
    zoneSize: [0.7, 0.34, 0.32],
  },
  {
    id: 'short_loin',
    label: 'Short Loin (Lower Back)',
    shortLabel: 'Short Loin',
    colorHex: '#eab308',
    anatomicalRegion: 'Lumbar spine immediately behind the ribs (13th rib to hip)',
    retailCuts: 'T-Bone, Porterhouse, New York Strip, Filet Mignon (Tenderloin)',
    tenderness: 'Very Tender',
    bestCookingMethod: 'Quick high-heat pan sear, broil, or direct grill',
    culinaryNote: 'Home of the tenderloin and strip loin—the most tender, prized steakhouse cuts on the entire animal.',
    zoneCenter: [0, 1.16, -0.26],
    zoneSize: [0.68, 0.32, 0.3],
  },
  {
    id: 'sirloin',
    label: 'Sirloin (Hip & Pelvis)',
    shortLabel: 'Sirloin',
    colorHex: '#22c55e',
    anatomicalRegion: 'Upper hip transition between the short loin and hind leg',
    retailCuts: 'Top Sirloin Steak, Tri-Tip Roast, Picanha (Coulotte), Bavette',
    tenderness: 'Tender',
    bestCookingMethod: 'Grill, reverse-sear, churrasco skewer, or cast-iron pan',
    culinaryNote: 'Balances steakhouse tenderness with bold, meaty flavor—especially famous for Brazilian Picanha and California Tri-Tip.',
    zoneCenter: [0, 1.14, -0.52],
    zoneSize: [0.66, 0.34, 0.28],
  },
  {
    id: 'round',
    label: 'Round (Hindquarters)',
    shortLabel: 'Round',
    colorHex: '#06b6d4',
    anatomicalRegion: 'Lean muscular rump and upper rear thigh',
    retailCuts: 'Top Round, Eye of Round, Bottom Round, Roast Beef, Beef Jerky',
    tenderness: 'Medium',
    bestCookingMethod: 'Thinly sliced roast beef, braising, stir-fry strips, or jerky',
    culinaryNote: 'Very lean hind-leg muscle with minimal fat; shines when roasted rare and sliced paper-thin or slow-simmered.',
    zoneCenter: [0, 0.96, -0.78],
    zoneSize: [0.64, 0.56, 0.34],
  },
  {
    id: 'brisket',
    label: 'Brisket (Lower Chest)',
    shortLabel: 'Brisket',
    colorHex: '#3b82f6',
    anatomicalRegion: 'Lower pectoral breastbone supporting ~60% of standing body weight',
    retailCuts: 'Whole Packer Brisket (Flat & Point), Corned Beef, Pastrami, Burnt Ends',
    tenderness: 'Rich & Tough',
    bestCookingMethod: 'Low-and-slow hardwood smoking (10–14 hrs) or corning/braising',
    culinaryNote: 'Dense connective tissue transforms into legendary fork-tender BBQ when cooked low and slow to ~95°C internal.',
    zoneCenter: [0, 0.72, 0.44],
    zoneSize: [0.58, 0.28, 0.34],
  },
  {
    id: 'plate_flank',
    label: 'Short Plate & Flank (Belly)',
    shortLabel: 'Flank',
    colorHex: '#a855f7',
    anatomicalRegion: 'Lower ribcage belly (Short Plate) and abdominal wall (Flank)',
    retailCuts: 'Beef Short Ribs, Skirt Steak, Hanger Steak, Flank Steak, Carne Asada',
    tenderness: 'Medium',
    bestCookingMethod: 'Hot fast sear sliced thin against the grain, or braised short ribs',
    culinaryNote: 'Long, pronounced muscle fibers deliver intense savory flavor—ideal for fajitas, carne asada, and braised ribs.',
    zoneCenter: [0, 0.76, -0.14],
    zoneSize: [0.66, 0.32, 0.72],
  },
  {
    id: 'shank',
    label: 'Fore & Hind Shank (Lower Legs)',
    shortLabel: 'Shank',
    colorHex: '#ec4899',
    anatomicalRegion: 'Upper forearms and lower hind legs above the hooves',
    retailCuts: 'Cross-Cut Beef Shanks, Osso Buco, Rich Bone Broth & Stock',
    tenderness: 'Rich & Tough',
    bestCookingMethod: 'Long slow braise (Osso Buco) or gelatin-rich beef stock',
    culinaryNote: 'Highest natural collagen and marrow content—creates velvety sauces and restorative bone broths.',
    zoneCenter: [0, 0.42, 0.32],
    zoneSize: [0.56, 0.34, 0.26],
  },
];

export function getPrimalCutById(id: PrimalCutId): PrimalCutSpec {
  return COW_PRIMAL_CUTS.find((c) => c.id === id) ?? COW_PRIMAL_CUTS[1];
}

export const COW_ANATOMY_METRICS = {
  withersHeightM: 1.38,
  saddleSeatY: 1.38,
  saddleSeatZ: 0.08,
  bodyLengthM: 2.28,
  shoulderWidthM: 0.68,
} as const;

export interface CowMilkingSocketSpec {
  nodeName: string;
  teatId: 'front_left' | 'front_right' | 'rear_left' | 'rear_right';
  label: string;
  position: [number, number, number];
  side: 'left' | 'right';
}

export const COW_MILKING_METRICS = {
  udderCenter: [0, 0.63, -0.415] as [number, number, number],
  pailAnchor: [0, 0.0, -0.415] as [number, number, number],
  pailHeightM: 0.275,
  pailTopRadiusM: 0.132,
  pailBottomRadiusM: 0.098,
  pailCapacityLiters: 12.0,
  stoolAnchor: [0.46, 0.0, -0.37] as [number, number, number],
  stoolSeatHeightM: 0.34,
} as const;

export const COW_MILKING_SOCKETS: readonly CowMilkingSocketSpec[] = [
  {
    nodeName: 'MILKING_SOCKET_TEAT_FL',
    teatId: 'front_left',
    label: 'Front-Left Teat Milking Socket',
    position: [-0.052, 0.515, -0.365],
    side: 'left',
  },
  {
    nodeName: 'MILKING_SOCKET_TEAT_FR',
    teatId: 'front_right',
    label: 'Front-Right Teat Milking Socket',
    position: [0.052, 0.515, -0.365],
    side: 'right',
  },
  {
    nodeName: 'MILKING_SOCKET_TEAT_RL',
    teatId: 'rear_left',
    label: 'Rear-Left Teat Milking Socket',
    position: [-0.048, 0.515, -0.465],
    side: 'left',
  },
  {
    nodeName: 'MILKING_SOCKET_TEAT_RR',
    teatId: 'rear_right',
    label: 'Rear-Right Teat Milking Socket',
    position: [0.048, 0.515, -0.465],
    side: 'right',
  },
] as const;

export interface CowMilkingState {
  udderFullness01: number;
  milkPailLiters: number;
  totalLitersMilked: number;
}

export interface CowMilkingPullResult extends CowMilkingState {
  extractedLiters: number;
  pailFull: boolean;
  udderEmpty: boolean;
}

/** Pure deterministic milking pull step for dairy simulation and unit testing. */
export function stepCowMilkingPull(
  state: CowMilkingState,
  breed: CowBreedSpec,
): CowMilkingPullResult {
  const cap = COW_MILKING_METRICS.pailCapacityLiters;
  if (state.milkPailLiters >= cap - 0.01) {
    return {
      ...state,
      extractedLiters: 0,
      pailFull: true,
      udderEmpty: state.udderFullness01 <= 0.02,
    };
  }
  if (state.udderFullness01 <= 0.02) {
    return {
      ...state,
      extractedLiters: 0,
      pailFull: false,
      udderEmpty: true,
    };
  }
  const breedScale = 0.85 + (breed.dailyYieldLiters / 32) * 0.95;
  const rawPullL = Math.min(1.85, Math.max(0.8, 1.35 * breedScale));
  const availableL = state.udderFullness01 * (breed.dailyYieldLiters * 0.35);
  const spaceLeftL = cap - state.milkPailLiters;
  const extractedLiters = Number(Math.min(rawPullL, availableL, spaceLeftL).toFixed(2));
  const fullnessDrop = extractedLiters / Math.max(4, breed.dailyYieldLiters * 0.35);
  const nextFullness = Number(Math.max(0, state.udderFullness01 - fullnessDrop).toFixed(3));
  const nextPail = Number(Math.min(cap, state.milkPailLiters + extractedLiters).toFixed(2));
  const nextTotal = Number((state.totalLitersMilked + extractedLiters).toFixed(2));
  return {
    udderFullness01: nextFullness,
    milkPailLiters: nextPail,
    totalLitersMilked: nextTotal,
    extractedLiters,
    pailFull: nextPail >= cap - 0.01,
    udderEmpty: nextFullness <= 0.02,
  };
}

