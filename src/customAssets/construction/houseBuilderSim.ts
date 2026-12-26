import { hash01 } from '../../utils/hash';
import { HOUSE_DIMS } from './constructionCommon';

export type HouseInspectZone =
  | 'all'
  | 'foundation'
  | 'framing'
  | 'envelope'
  | 'mep'
  | 'finishes';

export type StormCategoryLevel = 0 | 1 | 2 | 3 | 4 | 5;
export type HouseWindowStyle = 0 | 1 | 2;
export type HouseLockStyle = 0 | 1 | 2;
export type HouseDoorStyle = 0 | 1 | 2;
export type HouseFireMode = 'none' | 'kitchen' | 'attic' | 'wildfire';

export type HouseStoryCount = 1 | 2 | 3;
export type HouseActiveFloorView = 'all' | 1 | 2 | 3;
/** 0 = Core 21'×17', 1 = +East Wing, 2 = +Rear Wing, 3 = Grand L (East + Rear Wings) */
export type HouseWingMode = 0 | 1 | 2 | 3;
export type HousePlanPresetId = 'ranch_1f' | 'wing_garage_1f' | 'colonial_2f' | 'townhome_3f';

export type HouseRoomType =
  | 'living'
  | 'kitchen'
  | 'kitchen_island'
  | 'bath'
  | 'primary_bed'
  | 'bedroom'
  | 'office'
  | 'dining'
  | 'laundry'
  | 'garage'
  | 'sunroom'
  | 'theater'
  | 'gym'
  | 'bunk_room'
  | 'pantry';

export type HouseRoomTemplateId =
  | 'master_bedroom'
  | 'kitchen_island'
  | 'full_bath'
  | 'great_room'
  | 'home_office'
  | 'formal_dining'
  | 'laundry_suite'
  | 'sunroom_lounge'
  | 'home_theater'
  | 'home_gym'
  | 'kids_bunk'
  | 'mudroom_pantry';

export interface HouseRoomTemplateSpec {
  id: HouseRoomTemplateId;
  title: string;
  shortSpec: string;
  roomType: HouseRoomType;
  costUsd: number;
}

export type HouseStructuralStatus =
  | 'NOMINAL'
  | 'ELASTIC_LOAD'
  | 'WARNING_DRIFT'
  | 'CRITICAL_OVERSTRESS';

export type HouseHeavyLoadItemId =
  | 'cast_iron_tub'
  | 'quartz_island_safe'
  | 'cmu_pallet_skid'
  | 'grand_piano_rack'
  | 'hvac_water_heater';

export type HouseStudStressGrade =
  | 'NOMINAL_SPF'
  | 'ELASTIC_AMBER'
  | 'CONCENTRATED_ORANGE'
  | 'CRITICAL_GLOW';

export interface HouseHeavyLoadCatalogSpec {
  id: HouseHeavyLoadItemId;
  title: string;
  shortLabel: string;
  massKg: number;
  weightLbs: number;
  tributaryRadiusM: number;
  specLabel: string;
}

export interface HousePlacedHeavyItem {
  uid: string;
  itemId: HouseHeavyLoadItemId;
  label: string;
  floor: 2 | 3;
  slotId: string;
  zoneLabel: string;
  x: number;
  z: number;
  massKg: number;
}

export interface LoadBearingStudRecord {
  id: number;
  floor: 1 | 2 | 3;
  x: number;
  yCenter: number;
  z: number;
  height: number;
  role: 'stud' | 'king_jack' | 'header';
}

export interface StudStressSample {
  stress01: number;
  glow01: number;
  axialLoadLbs: number;
  stressPsi: number;
  colorRgb: [number, number, number];
}

export interface HouseStudStressTelemetry {
  perStud: StudStressSample[];
  peakStressPsi: number;
  studUtilizationPct: number;
  stressedStudCount: number;
  criticalStudCount: number;
  totalUpperHeavyMassKg: number;
  totalUpperHeavyLbs: number;
  activeUpperLoadCount: number;
  stressGrade: HouseStudStressGrade;
  stressAdvisory: string;
}

export interface HouseRoomSlotSpec {
  slotId: string;
  floor: 1 | 2 | 3;
  wing: 'core' | 'east' | 'rear';
  zoneLabel: string;
  roomType: HouseRoomType;
  roomLabel: string;
  shortLabel: string;
  widthM: number;
  depthM: number;
  areaSqFt: number;
  hasStairCore?: boolean;
  isTerrace?: boolean;
}

export interface HouseBomLineItem {
  skuCategory: string;
  itemLabel: string;
  quantity: number;
  unit: string;
  unitCostUsd: number;
  lineTotalUsd: number;
}

export interface HouseArchitecturalHardwareConfig {
  windowStyle?: HouseWindowStyle;
  lockStyle?: HouseLockStyle;
  doorStyle?: HouseDoorStyle;
  solarBatteryInstalled?: boolean;
  patioPergolaInstalled?: boolean;
  atticLadderOpen?: boolean;
  yardLandscapeInstalled?: boolean;
  storyCount?: HouseStoryCount;
  wingMode?: HouseWingMode;
  roomOverrides?: Record<string, HouseRoomType>;
}

export interface HouseBillOfMaterials {
  stage: number;
  stageLabel: string;
  styleLabel: string;
  windowStyle: HouseWindowStyle;
  windowStyleLabel: string;
  lockStyle: HouseLockStyle;
  lockStyleLabel: string;
  doorStyle: HouseDoorStyle;
  doorStyleLabel: string;
  storyCount: HouseStoryCount;
  wingMode: HouseWingMode;
  wingModeLabel: string;
  roomCount: number;
  roomSchedule: HouseRoomSlotSpec[];
  floorAreaSqM: number;
  floorAreaSqFt: number;
  studCount2x4: number;
  sheathingAndDrywallSheets: number;
  concreteBags80Lb: number;
  concreteCubicYards: number;
  shingleBundles: number;
  romexAndPexFeet: number;
  activeSocketsCount: number;
  totalEstimatedUsd: number;
  items: HouseBomLineItem[];
}

export interface HouseDisasterExtraState {
  fireMode?: HouseFireMode;
  floodDepthM?: number;
  solarBatteryInstalled?: boolean;
  simTimeSec?: number;
  storyCount?: HouseStoryCount;
  wingMode?: HouseWingMode;
  roomOverrides?: Record<string, HouseRoomType>;
}

export interface HouseDisasterTelemetry {
  quakeMagnitude: number;
  stormCategory: StormCategoryLevel;
  fireMode: HouseFireMode;
  floodDepthM: number;
  seismicStormRetrofit: boolean;
  solarBatteryInstalled: boolean;
  pgaG: number;
  baseShearKn: number;
  shearCapacityKn: number;
  interStoryDriftPct: number;
  windSpeedMph: number;
  windPressurePsf: number;
  roofUpliftLbs: number;
  trussTieCapacityLbs: number;
  safetyUtilizationPct: number;
  targetRoofDetach01: number;
  structuralStatus: HouseStructuralStatus;
  gridOnline: boolean;
  effectiveLightsPowered: boolean;
  powerStatusLabel: string;
  solarKw: number;
  batterySocPct: number;
  houseLoadKw: number;
  waterMainStatus: string;
  fireAlarmStatus: string;
  engineeringAdvisory: string;
}

export interface HouseDisasterKinematicsSample {
  groundDx: number;
  groundDy: number;
  groundDz: number;
  rackingShearRad: number;
  rackingPitchRad: number;
  roofUpliftM: number;
  windLeanRad: number;
  rainWindSlopeX: number;
  rainFallSpeedMps: number;
}

export const HOUSE_STAGE_LABELS: Record<number, string> = {
  1: 'Stage 1 · Concrete Slab & Rebar',
  2: 'Stage 2 · 2×4 Framing & Trusses',
  3: 'Stage 3 · Siding, Sheathing & Roof',
  4: 'Stage 4 · 200A Electrical, PEX & HVAC',
  5: 'Stage 5 · Move-In Ready Home',
};

export const HOUSE_STYLE_LABELS: Record<number, string> = {
  0: 'Modern Ranch',
  1: 'Cutaway Framing & MEP',
  2: 'Craftsman Board & Batten',
};

export const HOUSE_WINDOW_STYLE_LABELS: Record<HouseWindowStyle, string> = {
  0: 'Double-Hung Colonial Vinyl',
  1: 'Casement Crank Picture Vinyl',
  2: 'Craftsman Prairie Transom Vinyl',
};

export const HOUSE_LOCK_STYLE_LABELS: Record<HouseLockStyle, string> = {
  0: 'Brushed Brass Cylinder Deadbolt',
  1: 'Smart Touchscreen Keypad Lock',
  2: '2K Video Doorbell + Grade-1 Smart Lock',
};

export const HOUSE_DOOR_STYLE_LABELS: Record<HouseDoorStyle, string> = {
  0: '6-Lite Craftsman Fiberglass',
  1: '6-Panel Colonial Hardwood',
  2: 'Modern Full-Lite Frosted',
};

export const HOUSE_WING_MODE_LABELS: Record<HouseWingMode, string> = {
  0: 'Core Footprint',
  1: 'Core + East Wing',
  2: 'Core + Rear Wing',
  3: 'Grand L (East + Rear)',
};

export const HOUSE_ROOM_TYPE_META: Record<
  HouseRoomType,
  { label: string; short: string; finishCostUsd: number; loadKw: number }
> = {
  living: { label: 'Great Room & Hearth', short: 'Living', finishCostUsd: 1250, loadKw: 0.24 },
  kitchen: { label: 'Chef Shaker Kitchen', short: 'Kitchen', finishCostUsd: 1680, loadKw: 0.42 },
  kitchen_island: {
    label: 'Chef Kitchen & Quartz Island',
    short: 'Kitchen Island',
    finishCostUsd: 2450,
    loadKw: 0.58,
  },
  bath: { label: 'Full Bath & Soaking Tub', short: 'Full Bath', finishCostUsd: 960, loadKw: 0.19 },
  primary_bed: { label: 'Master Bedroom Suite', short: 'Master Bed', finishCostUsd: 1380, loadKw: 0.22 },
  bedroom: { label: 'Guest Bedroom', short: 'Guest Bed', finishCostUsd: 980, loadKw: 0.16 },
  office: { label: 'Architect Home Office', short: 'Home Office', finishCostUsd: 1190, loadKw: 0.34 },
  dining: { label: 'Formal Dining Room', short: 'Dining', finishCostUsd: 1050, loadKw: 0.18 },
  laundry: { label: 'Laundry & Utility Suite', short: 'Laundry', finishCostUsd: 1120, loadKw: 0.38 },
  garage: { label: 'Attached Garage Bay', short: 'Garage', finishCostUsd: 1840, loadKw: 0.28 },
  sunroom: { label: 'Panoramic Glass Sunroom', short: 'Sunroom', finishCostUsd: 2150, loadKw: 0.21 },
  theater: { label: 'Cinema Home Theater', short: 'Home Theater', finishCostUsd: 2680, loadKw: 0.52 },
  gym: { label: 'Fitness & Power Rack Gym', short: 'Home Gym', finishCostUsd: 1950, loadKw: 0.36 },
  bunk_room: { label: 'Kids Timber Bunk Bedroom', short: 'Bunk Room', finishCostUsd: 1420, loadKw: 0.17 },
  pantry: { label: 'Butler Pantry & Mudroom', short: 'Mudroom', finishCostUsd: 1560, loadKw: 0.29 },
};

export const HOUSE_ROOM_TEMPLATES: HouseRoomTemplateSpec[] = [
  {
    id: 'master_bedroom',
    title: 'Master Bedroom',
    shortSpec: 'King Suite · Dressers',
    roomType: 'primary_bed',
    costUsd: 1380,
  },
  {
    id: 'kitchen_island',
    title: 'Kitchen Island',
    shortSpec: 'Quartz Island · Stools',
    roomType: 'kitchen_island',
    costUsd: 2450,
  },
  {
    id: 'full_bath',
    title: 'Full Bath',
    shortSpec: 'Soaking Tub · Vanity',
    roomType: 'bath',
    costUsd: 960,
  },
  {
    id: 'great_room',
    title: 'Great Room',
    shortSpec: '3-Seat Sofa · OLED TV',
    roomType: 'living',
    costUsd: 1250,
  },
  {
    id: 'home_office',
    title: 'Home Office',
    shortSpec: 'Dual-Monitor Desk',
    roomType: 'office',
    costUsd: 1190,
  },
  {
    id: 'formal_dining',
    title: 'Formal Dining',
    shortSpec: 'Harvest Table · 4 Chairs',
    roomType: 'dining',
    costUsd: 1050,
  },
  {
    id: 'laundry_suite',
    title: 'Laundry Suite',
    shortSpec: 'Washer/Dryer · Sink',
    roomType: 'laundry',
    costUsd: 1120,
  },
  {
    id: 'sunroom_lounge',
    title: 'Sunroom',
    shortSpec: 'Glass Lounge · Palms',
    roomType: 'sunroom',
    costUsd: 2150,
  },
  {
    id: 'home_theater',
    title: 'Home Theater',
    shortSpec: '85" Cinema · Recliners',
    roomType: 'theater',
    costUsd: 2680,
  },
  {
    id: 'home_gym',
    title: 'Home Gym',
    shortSpec: 'Power Rack · Treadmill',
    roomType: 'gym',
    costUsd: 1950,
  },
  {
    id: 'kids_bunk',
    title: 'Kids Bunk Room',
    shortSpec: 'Twin Bunks · Study Desk',
    roomType: 'bunk_room',
    costUsd: 1420,
  },
  {
    id: 'mudroom_pantry',
    title: 'Mudroom & Pantry',
    shortSpec: 'Coat Cubbies · Dry Goods',
    roomType: 'pantry',
    costUsd: 1560,
  },
];

export const HOUSE_HEAVY_LOAD_CATALOG: HouseHeavyLoadCatalogSpec[] = [
  {
    id: 'cast_iron_tub',
    title: 'Cast-Iron Soaking Tub (Filled)',
    shortLabel: 'Cast-Iron Tub',
    massKg: 480,
    weightLbs: 1058,
    tributaryRadiusM: 1.65,
    specLabel: '1,058 lb · 68-Gal Filled',
  },
  {
    id: 'quartz_island_safe',
    title: 'Waterfall Quartz Island & Steel Safe',
    shortLabel: 'Quartz + Safe',
    massKg: 640,
    weightLbs: 1411,
    tributaryRadiusM: 1.75,
    specLabel: '1,411 lb · Slab + Vault',
  },
  {
    id: 'cmu_pallet_skid',
    title: 'CMU Cinder Block Contractor Skid',
    shortLabel: 'CMU Block Skid',
    massKg: 780,
    weightLbs: 1720,
    tributaryRadiusM: 1.85,
    specLabel: '1,720 lb · 42-Block Lift',
  },
  {
    id: 'grand_piano_rack',
    title: 'Baby Grand Piano & Olympic Rack',
    shortLabel: 'Piano + Weights',
    massKg: 540,
    weightLbs: 1190,
    tributaryRadiusM: 1.70,
    specLabel: '1,190 lb · Point Casters',
  },
  {
    id: 'hvac_water_heater',
    title: '80-Gal Heat-Pump Tank & Washer Stack',
    shortLabel: '80-Gal Tank',
    massKg: 590,
    weightLbs: 1301,
    tributaryRadiusM: 1.65,
    specLabel: '1,301 lb · Wet Mechanical',
  },
];

export function getHouseHeavyLoadSpec(itemId: string): HouseHeavyLoadCatalogSpec | undefined {
  return HOUSE_HEAVY_LOAD_CATALOG.find((it) => it.id === itemId);
}

/**
 * Resolves exact world `(x, z)` coordinates (in meters relative to house origin) for any upper-floor room bay.
 */
export function getHouseUpperRoomCenterXZ(
  slotId: string,
  wingMode: HouseWingMode,
): { x: number; z: number; floor: 2 | 3 } {
  const floor: 2 | 3 = slotId.startsWith('f3_') ? 3 : 2;
  const hasEast = wingMode === 1 || wingMode === 3;
  const hasRear = wingMode === 2 || wingMode === 3;
  if (slotId.endsWith('_west_front')) return { x: -1.52, z: 1.16, floor };
  if (slotId.endsWith('_east_front')) return { x: 1.62, z: 1.48, floor };
  if (slotId.endsWith('_west_rear')) return { x: -1.88, z: -1.48, floor };
  if (slotId.endsWith('_east_rear')) return { x: 0.62, z: -1.48, floor };
  if (slotId.endsWith('_rear_wing') && hasRear) return { x: 0.52, z: -3.90, floor };
  if (slotId.endsWith('_east_terrace') && hasEast) return { x: 4.72, z: -0.08, floor: 2 };
  return { x: -1.52, z: 1.16, floor };
}

/**
 * Picks the canonical upper-floor (`F2` or `F3`) architectural room bay for placing a heavy load.
 */
export function resolveSmartUpperFloorSlotForHeavyItem(
  itemId: HouseHeavyLoadItemId,
  preferredFloor: number,
  storyCount: HouseStoryCount,
  wingMode: HouseWingMode,
  explicitSlotId?: string | null,
  existingItemsCount = 0,
): { slotId: string; zoneLabel: string; floor: 2 | 3; x: number; z: number } {
  const effStory: 2 | 3 = storyCount >= 3 && preferredFloor >= 3 ? 3 : 2;
  const schedule = buildHouseRoomSchedule(Math.max(2, storyCount) as HouseStoryCount, wingMode);
  if (explicitSlotId) {
    const found = schedule.find((s) => s.slotId === explicitSlotId && s.floor >= 2);
    if (found) {
      const pos = getHouseUpperRoomCenterXZ(found.slotId, wingMode);
      const jitterX = ((existingItemsCount % 3) - 1) * 0.24;
      return {
        slotId: found.slotId,
        zoneLabel: found.zoneLabel,
        floor: found.floor as 2 | 3,
        x: Number((pos.x + jitterX).toFixed(3)),
        z: pos.z,
      };
    }
  }

  let targetSuffix = '_west_front';
  switch (itemId) {
    case 'cast_iron_tub':
      targetSuffix = '_west_rear';
      break;
    case 'quartz_island_safe':
      targetSuffix = '_east_front';
      break;
    case 'hvac_water_heater':
      targetSuffix = '_east_rear';
      break;
    case 'grand_piano_rack':
      targetSuffix = '_west_front';
      break;
    case 'cmu_pallet_skid': {
      const cycle = ['_west_front', '_east_front', '_west_rear', '_east_rear'];
      targetSuffix = cycle[existingItemsCount % cycle.length]!;
      break;
    }
  }
  const candidateId = `f${effStory}${targetSuffix}`;
  const slot =
    schedule.find((s) => s.slotId === candidateId) ??
    schedule.find((s) => s.floor === effStory) ?? {
      slotId: `f${effStory}_west_front`,
      zoneLabel: `F${effStory} Front-West`,
      floor: effStory,
    };
  const pos = getHouseUpperRoomCenterXZ(slot.slotId, wingMode);
  const offsetIdx = existingItemsCount % 3;
  const dx = offsetIdx === 0 ? 0 : offsetIdx === 1 ? 0.28 : -0.28;
  return {
    slotId: slot.slotId,
    zoneLabel: slot.zoneLabel,
    floor: slot.floor as 2 | 3,
    x: Number((pos.x + dx).toFixed(3)),
    z: pos.z,
  };
}

/**
 * 4-stop structural color-grading ramp for 2×4 SPF load-bearing studs:
 *   0.00 -> Nominal Kiln-Dried SPF Wood (`#d1aa76` = `[0.820, 0.667, 0.463]`)
 *   0.30 -> Warm Elastic Load Amber     (`#f59e0b` = `[0.961, 0.620, 0.043]`)
 *   0.62 -> Concentrated Bearing Orange (`#f95316` = `[0.976, 0.325, 0.086]`)
 *   1.00 -> Critical Overstress Crimson (`#ff1c14` = `[1.000, 0.110, 0.078]`)
 */
export function sampleStudStressColorRgb(rawStress01: number): [number, number, number] {
  const s = Math.max(0, Math.min(1, rawStress01));
  const lerp3 = (
    a: [number, number, number],
    b: [number, number, number],
    t: number,
  ): [number, number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const cWood: [number, number, number] = [0.82, 0.667, 0.463];
  const cAmber: [number, number, number] = [0.961, 0.62, 0.043];
  const cOrange: [number, number, number] = [0.985, 0.325, 0.075];
  const cCrimson: [number, number, number] = [1.0, 0.11, 0.075];

  if (s <= 0.3) return lerp3(cWood, cAmber, s / 0.3);
  if (s <= 0.62) return lerp3(cAmber, cOrange, (s - 0.3) / 0.32);
  return lerp3(cOrange, cCrimson, (s - 0.62) / 0.38);
}

/**
 * Pure deterministic tributary load-path & stress concentration solver for load-bearing 2×4 studs,
 * king/jack trimmers, and opening headers beneath upper-floor (`F2` and `F3`) heavy loads.
 */
export function evaluateLoadBearingStudStress(
  studs: readonly LoadBearingStudRecord[],
  placedHeavyItems: readonly HousePlacedHeavyItem[],
  options?: {
    storyCount?: HouseStoryCount;
    wingMode?: HouseWingMode;
    roomSchedule?: readonly HouseRoomSlotSpec[];
    externalUpperLoads?: ReadonlyArray<{ x: number; z: number; floor: 2 | 3; massKg: number }>;
    seismicStormRetrofit?: boolean;
  },
): HouseStudStressTelemetry {
  const storyCount = options?.storyCount ?? 1;
  const wingMode = options?.wingMode ?? 0;
  const retrofit = Boolean(options?.seismicStormRetrofit);

  // Aggregate all upper-floor (`floor >= 2`) concentrated gravity point/patch loads
  const activeLoads: Array<{ x: number; z: number; floor: 2 | 3; massKg: number; radiusM: number; isExplicit: boolean }> = [];

  for (const item of placedHeavyItems) {
    if (item.floor >= 2 && item.floor <= storyCount && item.massKg > 0) {
      const spec = getHouseHeavyLoadSpec(item.itemId);
      activeLoads.push({
        x: item.x,
        z: item.z,
        floor: item.floor,
        massKg: item.massKg,
        radiusM: spec?.tributaryRadiusM ?? 1.7,
        isExplicit: true,
      });
    }
  }

  // Include external 3D upper-floor placed assets (e.g. stamped CMU pallet, safe, tub, or appliance on F2/F3)
  if (options?.externalUpperLoads) {
    for (const ext of options.externalUpperLoads) {
      if (ext.floor >= 2 && ext.floor <= storyCount && ext.massKg > 0) {
        activeLoads.push({
          x: ext.x,
          z: ext.z,
          floor: ext.floor,
          massKg: ext.massKg,
          radiusM: 1.7,
          isExplicit: true,
        });
      }
    }
  }

  // Implicit heavy upper-floor architectural room fixtures (Kitchen Waterfall Island, Full Bath Tub, Laundry Stack)
  // Only count non-default heavy room programs or explicit upper-floor heavy suites when storyCount >= 2
  if (storyCount >= 2 && options?.roomSchedule) {
    for (const room of options.roomSchedule) {
      if (room.floor < 2 || room.floor > storyCount) continue;
      let fixtureMassKg = 0;
      if (room.roomType === 'kitchen_island') fixtureMassKg = 340;
      else if (room.roomType === 'gym') fixtureMassKg = 290;
      else if (room.roomType === 'laundry') fixtureMassKg = 250;
      else if (room.roomType === 'bath' && placedHeavyItems.length > 0) fixtureMassKg = 190;
      if (fixtureMassKg > 0) {
        const pos = getHouseUpperRoomCenterXZ(room.slotId, wingMode);
        activeLoads.push({
          x: pos.x,
          z: pos.z,
          floor: room.floor as 2 | 3,
          massKg: fixtureMassKg,
          radiusM: 1.55,
          isExplicit: false,
        });
      }
    }
  }

  const totalUpperHeavyMassKg = Math.round(activeLoads.reduce((acc, l) => acc + l.massKg, 0));
  const totalUpperHeavyLbs = Math.round(totalUpperHeavyMassKg * 2.20462);

  // Dressed 2x4 SPF cross-sectional area = 1.5" x 3.5" = 5.25 in^2; NDS Fc* compression/buckling capacity ~ 1,150 PSI
  const STUD_AREA_SQ_IN = 5.25;
  const NDS_ALLOWABLE_STRESS_PSI = retrofit ? 1280 : 1080;

  let peakStressPsi = 0;
  let peakStress01 = 0;
  let stressedStudCount = 0;
  let criticalStudCount = 0;

  const perStud: StudStressSample[] = new Array(studs.length);

  for (let i = 0; i < studs.length; i++) {
    const st = studs[i]!;
    // Baseline dead-load framing & roof tributary compression (~75-135 PSI depending on stories above)
    const storiesAbove = Math.max(0, storyCount - st.floor);
    const deadLoadLbs = 290 + storiesAbove * 215;

    let liveTributaryLbs = 0;
    for (let j = 0; j < activeLoads.length; j++) {
      const ld = activeLoads[j]!;
      // Gravity load path flows strictly DOWNWARD: upper-floor loads (`ld.floor > st.floor`) stress lower-floor studs!
      if (ld.floor <= st.floor) continue;

      const floorDelta = ld.floor - st.floor; // 1 = directly beneath joist bay, 2 = cascaded F3 -> F2 -> F1
      const spreadSigma = ld.radiusM * (floorDelta === 1 ? 0.76 : 0.92);
      const dx = st.x - ld.x;
      const dz = st.z - ld.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > spreadSigma * spreadSigma * 7.5) continue;

      // Tributary bell kernel representing 2x10 @ 16" OC floor joist & double top-plate reaction transfer
      const kernel = Math.exp(-distSq / (2 * spreadSigma * spreadSigma));
      // Stress concentration factor Kt at rough-opening king/jack trimmers & headers
      const kt = st.role === 'king_jack' ? 1.32 : st.role === 'header' ? 1.24 : 1.0;
      // Fraction of total patch load carried by an individual 16"-OC stud directly under the bearing line
      const studShare = 0.34 * (floorDelta === 1 ? 1.0 : 0.88);
      liveTributaryLbs += ld.massKg * 2.20462 * studShare * kernel * kt;
    }

    const axialLoadLbs = deadLoadLbs + liveTributaryLbs;
    const liveStressPsi = (liveTributaryLbs * 9.2) / STUD_AREA_SQ_IN; // Effective slender-column buckling + bearing amplification
    const stressPsi = Math.round(deadLoadLbs / STUD_AREA_SQ_IN + liveStressPsi);

    // Stress concentration ratio `0..1` driven strictly by concentrated upper-floor live loads
    const rawRatio = liveStressPsi / Math.max(1, NDS_ALLOWABLE_STRESS_PSI - 120);
    const stress01 = Math.max(0, Math.min(1, rawRatio));
    // Smooth thresholded stress glow (`0` below 0.16, ramping up to `1.0` at concentrated hotspots)
    const glowRaw = (stress01 - 0.16) / 0.78;
    const glowClamped = Math.max(0, Math.min(1, glowRaw));
    const glow01 = glowClamped * glowClamped * (3 - 2 * glowClamped);

    if (stressPsi > peakStressPsi) peakStressPsi = stressPsi;
    if (stress01 > peakStress01) peakStress01 = stress01;
    if (stress01 >= 0.22) stressedStudCount++;
    if (stress01 >= 0.68) criticalStudCount++;

    perStud[i] = {
      stress01: Number(stress01.toFixed(4)),
      glow01: Number(glow01.toFixed(4)),
      axialLoadLbs: Math.round(axialLoadLbs),
      stressPsi,
      colorRgb: sampleStudStressColorRgb(stress01),
    };
  }

  const studUtilizationPct =
    activeLoads.length === 0
      ? Math.min(24, Math.round((peakStressPsi / NDS_ALLOWABLE_STRESS_PSI) * 100))
      : Math.min(165, Math.round((peakStressPsi / NDS_ALLOWABLE_STRESS_PSI) * 100));

  const stressGrade: HouseStudStressGrade =
    peakStress01 >= 0.68
      ? 'CRITICAL_GLOW'
      : peakStress01 >= 0.42
        ? 'CONCENTRATED_ORANGE'
        : peakStress01 >= 0.18
          ? 'ELASTIC_AMBER'
          : 'NOMINAL_SPF';

  let stressAdvisory =
    storyCount < 2
      ? '1-Story Ranch — add 2F/3F or stamp an upper-floor heavy load to inspect vertical stud stress paths.'
      : 'Nominal dead load — upper floors carry no concentrated point loads; SPF studs unstressed.';
  if (activeLoads.length > 0) {
    if (stressGrade === 'CRITICAL_GLOW') {
      stressAdvisory = `Critical stress riser (${peakStressPsi.toLocaleString()} PSI · ${studUtilizationPct}% NDS) across ${criticalStudCount} king/bearing studs under ${totalUpperHeavyLbs.toLocaleString()} lb upper load — sister 2×6 studs or add LVL/W8 steel girder!`;
    } else if (stressGrade === 'CONCENTRATED_ORANGE') {
      stressAdvisory = `High tributary concentration (${peakStressPsi.toLocaleString()} PSI · ${stressedStudCount} glowing studs) carrying ${totalUpperHeavyLbs.toLocaleString()} lb upper-floor mass down into foundation sill.`;
    } else {
      stressAdvisory = `Elastic load transfer (${peakStressPsi.toLocaleString()} PSI · ${studUtilizationPct}% NDS) across ${stressedStudCount} bearing studs beneath ${totalUpperHeavyLbs.toLocaleString()} lb upper load.`;
    }
  }

  return {
    perStud,
    peakStressPsi,
    studUtilizationPct,
    stressedStudCount,
    criticalStudCount,
    totalUpperHeavyMassKg,
    totalUpperHeavyLbs,
    activeUpperLoadCount: activeLoads.length,
    stressGrade,
    stressAdvisory,
  };
}

export const HOUSE_PLAN_PRESETS: Record<
  HousePlanPresetId,
  {
    id: HousePlanPresetId;
    label: string;
    shortLabel: string;
    storyCount: HouseStoryCount;
    wingMode: HouseWingMode;
    roomOverrides: Record<string, HouseRoomType>;
  }
> = {
  ranch_1f: {
    id: 'ranch_1f',
    label: '1F Modern Ranch (358 sq ft)',
    shortLabel: '1F Ranch',
    storyCount: 1,
    wingMode: 0,
    roomOverrides: {},
  },
  wing_garage_1f: {
    id: 'wing_garage_1f',
    label: '1F Ranch + Garage Wing (515 sq ft)',
    shortLabel: '1F + Garage',
    storyCount: 1,
    wingMode: 1,
    roomOverrides: {
      f1_east_wing: 'garage',
    },
  },
  colonial_2f: {
    id: 'colonial_2f',
    label: '2F Colonial Family Home (960 sq ft)',
    shortLabel: '2F Colonial',
    storyCount: 2,
    wingMode: 2,
    roomOverrides: {
      f1_rear_wing: 'dining',
      f2_west_front: 'primary_bed',
      f2_east_front: 'bedroom',
      f2_west_rear: 'bath',
      f2_east_rear: 'office',
      f2_rear_wing: 'bedroom',
    },
  },
  townhome_3f: {
    id: 'townhome_3f',
    label: '3F Grand Estate + Garage (1,475 sq ft)',
    shortLabel: '3F Estate',
    storyCount: 3,
    wingMode: 3,
    roomOverrides: {
      f1_east_wing: 'garage',
      f1_rear_wing: 'dining',
      f2_west_front: 'primary_bed',
      f2_east_front: 'bedroom',
      f2_west_rear: 'bath',
      f2_east_rear: 'office',
      f2_rear_wing: 'sunroom',
      f3_west_front: 'office',
      f3_east_front: 'bedroom',
      f3_west_rear: 'bath',
      f3_east_rear: 'living',
    },
  },
};

const CORE_SLOT_CYCLE: HouseRoomType[] = [
  'living',
  'kitchen',
  'kitchen_island',
  'bath',
  'primary_bed',
  'bedroom',
  'office',
  'dining',
  'laundry',
  'theater',
  'gym',
  'bunk_room',
  'pantry',
];

const WING_SLOT_CYCLE: HouseRoomType[] = [
  'garage',
  'sunroom',
  'primary_bed',
  'kitchen_island',
  'dining',
  'office',
  'bedroom',
  'laundry',
  'theater',
  'gym',
  'bunk_room',
  'pantry',
];

export function clampStoryCount(raw: number | undefined): HouseStoryCount {
  const n = Math.round(Number(raw) || 1);
  return (n <= 1 ? 1 : n >= 3 ? 3 : 2) as HouseStoryCount;
}

export function clampWingMode(raw: number | undefined): HouseWingMode {
  const n = Math.round(Number(raw) || 0);
  return (n <= 0 ? 0 : n >= 3 ? 3 : n) as HouseWingMode;
}

export function cycleRoomTypeForSlot(slotId: string, current: HouseRoomType): HouseRoomType {
  const isEastGroundWing = slotId === 'f1_east_wing';
  const isWing = slotId.endsWith('_wing');
  const pool = isEastGroundWing
    ? WING_SLOT_CYCLE
    : isWing
      ? WING_SLOT_CYCLE.filter((r) => r !== 'garage')
      : CORE_SLOT_CYCLE;
  const idx = pool.indexOf(current);
  return pool[(idx + 1) % pool.length] ?? pool[0]!;
}

export function getHouseRoomTemplate(templateId: string): HouseRoomTemplateSpec | undefined {
  return HOUSE_ROOM_TEMPLATES.find((t) => t.id === templateId);
}

/**
 * Deterministically resolves the target architectural room slot for one-click floor planning.
 * Uses `explicitSlotId` when valid on the current building massing; otherwise picks the
 * canonical architectural zone on `targetFloor` (clamped to `1..storyCount`).
 */
export function resolveSmartSlotForRoomTemplate(
  templateId: HouseRoomTemplateId,
  targetFloor: number,
  storyCount: HouseStoryCount,
  wingMode: HouseWingMode,
  explicitSlotId?: string | null,
): string {
  const schedule = buildHouseRoomSchedule(storyCount, wingMode);
  if (explicitSlotId && schedule.some((s) => s.slotId === explicitSlotId)) {
    return explicitSlotId;
  }
  const f = (Math.max(1, Math.min(storyCount, Math.round(targetFloor) || 1))) as 1 | 2 | 3;
  const hasEast = wingMode === 1 || wingMode === 3;
  const hasRear = wingMode === 2 || wingMode === 3;

  switch (templateId) {
    case 'master_bedroom':
    case 'great_room':
      return `f${f}_west_front`;
    case 'kitchen_island':
      return f === 1 ? 'f1_east_rear' : `f${f}_east_front`;
    case 'full_bath':
      return `f${f}_west_rear`;
    case 'home_office':
      return `f${f}_east_front`;
    case 'formal_dining':
      return hasRear && f <= 2 ? `f${f}_rear_wing` : `f${f}_east_front`;
    case 'laundry_suite':
      return f === 1 ? 'f1_west_rear' : `f${f}_east_rear`;
    case 'sunroom_lounge':
      if (hasEast && f === 1) return 'f1_east_wing';
      if (hasRear && f <= 2) return `f${f}_rear_wing`;
      return `f${f}_east_front`;
    case 'home_theater':
      if (hasRear && f <= 2) return `f${f}_rear_wing`;
      return `f${f}_west_front`;
    case 'home_gym':
      if (hasEast && f === 1) return 'f1_east_wing';
      return `f${f}_east_front`;
    case 'kids_bunk':
      return `f${f}_east_front`;
    case 'mudroom_pantry':
      if (hasEast && f === 1) return 'f1_east_wing';
      return f === 1 ? 'f1_west_rear' : `f${f}_east_rear`;
    default:
      return `f${f}_west_front`;
  }
}

/**
 * Deterministically synthesizes a cohesive multi-floor room program using `hash01(slotIdx, seed)`.
 */
export function generateProceduralRoomOverrides(
  storyCount: HouseStoryCount,
  wingMode: HouseWingMode,
  seed: number,
): Record<string, HouseRoomType> {
  const overrides: Record<string, HouseRoomType> = {};
  const hasEast = wingMode === 1 || wingMode === 3;
  const hasRear = wingMode === 2 || wingMode === 3;

  // Ground floor always keeps functional kitchen + bath + social zones
  const f1FrontA: HouseRoomType = hash01(11, seed) > 0.45 ? 'living' : 'dining';
  const f1FrontB: HouseRoomType =
    f1FrontA === 'living'
      ? hash01(13, seed) > 0.5
        ? 'dining'
        : 'office'
      : 'living';
  overrides.f1_west_front = 'living';
  overrides.f1_east_front = storyCount === 1 && !hasEast && !hasRear ? f1FrontB : f1FrontA;
  overrides.f1_west_rear = 'bath';
  overrides.f1_east_rear = 'kitchen';

  if (hasEast) {
    const eastChoices: HouseRoomType[] = ['garage', 'sunroom', 'primary_bed', 'office'];
    overrides.f1_east_wing = eastChoices[Math.floor(hash01(17, seed) * eastChoices.length)] ?? 'garage';
  }
  if (hasRear) {
    const rearChoices: HouseRoomType[] = ['dining', 'sunroom', 'primary_bed', 'living'];
    overrides.f1_rear_wing = rearChoices[Math.floor(hash01(19, seed) * rearChoices.length)] ?? 'dining';
  }

  for (let f = 2 as 2 | 3; f <= storyCount; f = (f + 1) as 2 | 3) {
    const upperFrontPool: HouseRoomType[] =
      f === 3
        ? ['theater', 'gym', 'office', 'bedroom', 'bunk_room', 'living']
        : ['primary_bed', 'bedroom', 'bunk_room', 'office', 'living'];
    const upperRearPool: HouseRoomType[] =
      f === 3
        ? ['gym', 'theater', 'office', 'pantry', 'living']
        : ['office', 'bedroom', 'bunk_room', 'sunroom', 'laundry'];
    overrides[`f${f}_west_front`] =
      f === 2
        ? 'primary_bed'
        : upperFrontPool[Math.floor(hash01(f * 31 + 1, seed) * upperFrontPool.length)]!;
    overrides[`f${f}_east_front`] =
      upperFrontPool[Math.floor(hash01(f * 31 + 3, seed) * upperFrontPool.length)]!;
    overrides[`f${f}_west_rear`] = 'bath';
    overrides[`f${f}_east_rear`] =
      upperRearPool[Math.floor(hash01(f * 31 + 7, seed) * upperRearPool.length)]!;
    if (hasRear && f === 2) {
      const f2RearPool: HouseRoomType[] = ['sunroom', 'theater', 'gym', 'bedroom', 'primary_bed'];
      overrides.f2_rear_wing = f2RearPool[Math.floor(hash01(79, seed) * f2RearPool.length)]!;
    }
  }

  return overrides;
}

/**
 * Builds the exact architectural room schedule across floors 1..storyCount and active modular wings.
 */
export function buildHouseRoomSchedule(
  storyCount: HouseStoryCount,
  wingMode: HouseWingMode,
  overrides?: Record<string, HouseRoomType>,
): HouseRoomSlotSpec[] {
  const hasEast = wingMode === 1 || wingMode === 3;
  const hasRear = wingMode === 2 || wingMode === 3;
  const ov = overrides ?? {};
  const schedule: HouseRoomSlotSpec[] = [];

  const pushSlot = (
    slotId: string,
    floor: 1 | 2 | 3,
    wing: 'core' | 'east' | 'rear',
    zoneLabel: string,
    defaultType: HouseRoomType,
    widthM: number,
    depthM: number,
    areaSqFtExact: number,
    extra?: { hasStairCore?: boolean; isTerrace?: boolean },
  ) => {
    const roomType = ov[slotId] ?? defaultType;
    const meta = HOUSE_ROOM_TYPE_META[roomType] ?? HOUSE_ROOM_TYPE_META.living;
    schedule.push({
      slotId,
      floor,
      wing,
      zoneLabel,
      roomType,
      roomLabel: extra?.isTerrace ? 'Walk-Out Roof Terrace' : meta.label,
      shortLabel: extra?.isTerrace ? 'Terrace' : meta.short,
      widthM,
      depthM,
      areaSqFt: areaSqFtExact,
      ...(extra?.hasStairCore ? { hasStairCore: true } : {}),
      ...(extra?.isTerrace ? { isTerrace: true } : {}),
    });
  };

  for (let f = 1 as 1 | 2 | 3; f <= storyCount; f = (f + 1) as 1 | 2 | 3) {
    // 4 Core Structural Bays totaling 6.4m × 5.2m = 33.3 m² = 358 sq ft per story
    const defWestFront: HouseRoomType = f === 1 ? 'living' : f === 2 ? 'primary_bed' : 'office';
    const defEastFront: HouseRoomType = f === 1 ? 'living' : 'bedroom';
    const defWestRear: HouseRoomType = 'bath';
    const defEastRear: HouseRoomType = f === 1 ? 'kitchen' : f === 2 ? 'office' : 'living';

    pushSlot(`f${f}_west_front`, f, 'core', `F${f} Front-West`, defWestFront, 3.2, 2.8, 96);
    pushSlot(`f${f}_east_front`, f, 'core', `F${f} Front-East`, defEastFront, 3.2, 2.8, 96);
    pushSlot(`f${f}_west_rear`, f, 'core', `F${f} Rear-West`, defWestRear, 2.6, 2.4, 67);
    pushSlot(
      `f${f}_east_rear`,
      f,
      'core',
      `F${f} Rear-East`,
      defEastRear,
      3.8,
      2.4,
      99,
      storyCount >= 2 ? { hasStairCore: true } : undefined,
    );

    if (hasEast && f === 1) {
      pushSlot('f1_east_wing', 1, 'east', 'F1 East Wing', 'garage', 3.2, 4.56, 157);
    }
    if (hasRear && f <= 2) {
      pushSlot(
        `f${f}_rear_wing`,
        f,
        'rear',
        `F${f} Rear Wing`,
        f === 1 ? 'dining' : 'bedroom',
        4.36,
        2.6,
        122,
      );
    }
  }

  return schedule;
}

const STORM_CATEGORY_MPH: Record<StormCategoryLevel, number> = {
  0: 0,
  1: 85,   // Category 1 Hurricane (74-95 mph)
  2: 105,  // Category 2 Hurricane (96-110 mph)
  3: 125,  // Category 3 Major Hurricane (111-129 mph)
  4: 145,  // Category 4 Major Hurricane (130-156 mph)
  5: 170,  // Category 5 Catastrophic Hurricane (157+ mph)
};

function clampTriad(v: number | undefined): 0 | 1 | 2 {
  const n = Math.round(Number(v) || 0);
  return (n <= 0 ? 0 : n >= 2 ? 2 : 1) as 0 | 1 | 2;
}

/**
 * Pure deterministic Home Depot Bill-of-Materials (BOM) & cost estimator across
 * 1–3 stories and modular East/Rear architectural wings!
 * When `storyCount === 1` and `wingMode === 0` with default rooms, matches the exact
 * baseline 358 sq ft ranch BOM; adding stories or wings scales lumber, T&G subfloors,
 * staircases, windows, interior doors, concrete footings, MEP runs, and room suites.
 */
export function computeHouseBillOfMaterials(
  rawStage: number,
  rawStyle = 0,
  seismicStormRetrofit = false,
  hw?: HouseArchitecturalHardwareConfig,
): HouseBillOfMaterials {
  const stage = Math.max(1, Math.min(5, Math.round(rawStage)));
  const style = Math.max(0, Math.min(2, Math.round(rawStyle)));
  const windowStyle = clampTriad(hw?.windowStyle);
  const lockStyle = clampTriad(hw?.lockStyle);
  const doorStyle = clampTriad(hw?.doorStyle);
  const solarBatteryInstalled = Boolean(hw?.solarBatteryInstalled);
  const storyCount = clampStoryCount(hw?.storyCount);
  const wingMode = clampWingMode(hw?.wingMode);
  const hasEast = wingMode === 1 || wingMode === 3;
  const hasRear = wingMode === 2 || wingMode === 3;
  const isBaselineMassing = storyCount === 1 && wingMode === 0;
  const isBaselineRanch =
    isBaselineMassing && (!hw?.roomOverrides || Object.keys(hw.roomOverrides).length === 0);

  const roomSchedule = buildHouseRoomSchedule(storyCount, wingMode, hw?.roomOverrides);
  const isMergedSecondLivingHalf = (slot: HouseRoomSlotSpec) =>
    slot.slotId.endsWith('_east_front') &&
    slot.roomType === 'living' &&
    roomSchedule.some(
      (s) => s.floor === slot.floor && s.slotId.endsWith('_west_front') && s.roomType === 'living',
    );
  // Count merged open-concept Great Room pair as 1 room when both front bays are 'living'
  const roomCount = roomSchedule.reduce(
    (acc, slot) => (isMergedSecondLivingHalf(slot) ? acc : acc + 1),
    0,
  );

  const coreSqM = HOUSE_DIMS.slabWidthM * HOUSE_DIMS.slabDepthM; // 33.28 m²
  const eastSqM = hasEast ? 3.2 * 4.56 : 0; // 14.59 m² (1 story + terrace above)
  const rearStories = hasRear ? Math.min(storyCount, 2) : 0;
  const rearSqM = rearStories * (4.36 * 2.6); // 11.336 m² per rear story

  const floorAreaSqM = Number((coreSqM * storyCount + eastSqM + rearSqM).toFixed(1));
  const floorAreaSqFt = isBaselineMassing
    ? Math.round(Number(coreSqM.toFixed(1)) * 10.7639)
    : roomSchedule.reduce((sum, r) => sum + r.areaSqFt, 0);

  const groundFootprintFactor = (coreSqM + eastSqM + (hasRear ? 4.36 * 2.6 : 0)) / coreSqM;
  const foundationDepthFactor = 1 + (storyCount - 1) * 0.14; // deeper perimeter stem footings for 2–3 stories
  const concreteCubicYards = Number((8.4 * groundFootprintFactor * foundationDepthFactor).toFixed(1));
  const concreteBags80Lb = isBaselineMassing
    ? 378
    : Math.round(378 * groundFootprintFactor * foundationDepthFactor);

  const items: HouseBomLineItem[] = [
    {
      skuCategory: 'Masonry',
      itemLabel:
        wingMode > 0 || storyCount > 1
          ? `80 lb Concrete Mix, #4 Rebar & Multi-Wing Stem Footings`
          : '80 lb Concrete Mix, #4 Rebar & J-Bolts',
      quantity: concreteBags80Lb,
      unit: 'bags',
      unitCostUsd: 5.48,
      lineTotalUsd: Math.round(concreteBags80Lb * 5.48),
    },
  ];

  let studCount2x4 = 0;
  let sheathingAndDrywallSheets = 0;
  let shingleBundles = 0;
  let romexAndPexFeet = 0;

  const totalVolumeFactor = floorAreaSqM / coreSqM;

  if (stage >= 2) {
    studCount2x4 = isBaselineMassing ? 124 : Math.round(124 * totalVolumeFactor + (storyCount - 1) * 18);
    items.push({
      skuCategory: 'Lumber',
      itemLabel: '2×4×8 Kiln-Dried SPF Studs, Partition Walls & Plates',
      quantity: studCount2x4,
      unit: 'studs',
      unitCostUsd: 3.98,
      lineTotalUsd: Math.round(studCount2x4 * 3.98),
    });

    const trussCount = 7 + (hasEast ? 4 : 0) + (hasRear ? 3 : 0);
    items.push({
      skuCategory: 'Trusses & Deck',
      itemLabel: '21ft Fink Roof Trusses + Cedar Porch Deck',
      quantity: trussCount,
      unit: 'trusses',
      unitCostUsd: 165,
      lineTotalUsd: trussCount * 165 + 480 + (hasEast && storyCount >= 2 ? 620 : 0),
    });

    if (storyCount >= 2) {
      const flights = storyCount - 1;
      const joistCount = flights * (16 + (hasRear && flights >= 1 ? 6 : 0));
      items.push({
        skuCategory: 'Upper Joists & Stairs',
        itemLabel: `2×10 Inter-Floor Joists, Stair Stringers & Oak Treads (${flights} flt)`,
        quantity: joistCount,
        unit: 'joists+',
        unitCostUsd: 34,
        lineTotalUsd: joistCount * 34 + flights * 1180,
      });
    }
  }

  if (stage >= 3) {
    const baseWallSheets = style === 1 ? 26 : 38;
    const subfloorSheets = (storyCount - 1) * (12 + (hasRear ? 4 : 0));
    const shellSheets = isBaselineMassing
      ? baseWallSheets
      : Math.round(baseWallSheets * (0.35 + 0.65 * totalVolumeFactor)) + subfloorSheets;
    sheathingAndDrywallSheets += shellSheets;
    const roofFootprintFactor = 1 + (hasEast && storyCount === 1 ? 0.36 : 0) + (hasRear ? 0.28 : 0);
    shingleBundles = Math.round((style === 1 ? 15 : 21) * roofFootprintFactor);
    const sidingMultiplier = style === 2 ? 1.18 : 1.0;
    items.push({
      skuCategory: 'Envelope',
      itemLabel:
        storyCount >= 2
          ? '4×8 ZIP Sheathing, 3/4" T&G Subfloor & Exterior Siding'
          : style === 2
            ? '4×8 ZIP Sheathing + Board & Batten Siding'
            : '4×8 ZIP Sheathing + Lap Siding & Trim',
      quantity: shellSheets,
      unit: 'sheets',
      unitCostUsd: Math.round(34 * sidingMultiplier),
      lineTotalUsd: Math.round(shellSheets * 34 * sidingMultiplier),
    });
    items.push({
      skuCategory: 'Roofing',
      itemLabel: 'Architectural Shingles, Gutters & Brick Chimney',
      quantity: shingleBundles,
      unit: 'bundles',
      unitCostUsd: 42,
      lineTotalUsd: shingleBundles * 42 + 640 + (storyCount - 1) * 320,
    });
  }

  if (stage >= 4) {
    romexAndPexFeet = isBaselineMassing ? 420 : Math.round(420 * (0.3 + 0.7 * totalVolumeFactor));
    items.push({
      skuCategory: 'MEP Rough-In',
      itemLabel: '200A Panel, 12/2 Romex, PEX-A Risers & Auto-Shutoff Valve',
      quantity: romexAndPexFeet,
      unit: 'ft',
      unitCostUsd: 2.35,
      lineTotalUsd: Math.round(romexAndPexFeet * 2.35) + 460,
    });
    const hvacTons = storyCount >= 3 || floorAreaSqFt > 1100 ? 2 : 1;
    items.push({
      skuCategory: 'HVAC',
      itemLabel: hvacTons > 1 ? 'Dual-Zone Heat Pump Condensers & Riser Trunk Ducts' : '3-Ton AC Condenser, Plenum & Trunk Duct',
      quantity: hvacTons,
      unit: 'system',
      unitCostUsd: 2450,
      lineTotalUsd: hvacTons * 2450,
    });
  }

  if (stage >= 5) {
    const baseDrywall = style === 1 ? 16 : 24;
    const drywallAdd = isBaselineMassing ? baseDrywall : Math.round(baseDrywall * totalVolumeFactor);
    sheathingAndDrywallSheets += drywallAdd;
    items.push({
      skuCategory: 'Millwork & Flooring',
      itemLabel: '1/2" Drywall, Red Oak Plank Flooring & Interior Doors',
      quantity: drywallAdd,
      unit: 'sheets+',
      unitCostUsd: 48,
      lineTotalUsd: drywallAdd * 18 + 790 + Math.max(0, roomCount - 3) * 210,
    });

    const winUnitCost = windowStyle === 1 ? 435 : windowStyle === 2 ? 485 : 310;
    const winCount =
      3 * storyCount +
      (hasEast ? (roomSchedule.find((s) => s.slotId === 'f1_east_wing')?.roomType === 'sunroom' ? 4 : 1) : 0) +
      rearStories * 2;
    items.push({
      skuCategory: 'Vinyl Windows',
      itemLabel: `Low-E Argon ${HOUSE_WINDOW_STYLE_LABELS[windowStyle]}`,
      quantity: winCount,
      unit: 'windows',
      unitCostUsd: winUnitCost,
      lineTotalUsd: winCount * winUnitCost,
    });

    const doorCost = doorStyle === 1 ? 540 : doorStyle === 2 ? 780 : 640;
    const lockCost = lockStyle === 1 ? 229 : lockStyle === 2 ? 389 : 138;
    const hasGarageDoor = roomSchedule.some((s) => s.roomType === 'garage');
    items.push({
      skuCategory: 'Entry Door & Lock',
      itemLabel: hasGarageDoor
        ? `${HOUSE_DOOR_STYLE_LABELS[doorStyle]} + 8'×7' Insulated Overhead Garage Door`
        : `${HOUSE_DOOR_STYLE_LABELS[doorStyle]} + ${HOUSE_LOCK_STYLE_LABELS[lockStyle]}`,
      quantity: hasGarageDoor ? 2 : 1,
      unit: 'entry set',
      unitCostUsd: doorCost + lockCost,
      lineTotalUsd: doorCost + lockCost + (hasGarageDoor ? 1190 : 0),
    });

    const extraRoomsCost = isBaselineRanch
      ? 3890
      : roomSchedule.reduce(
          (acc, s) =>
            isMergedSecondLivingHalf(s)
              ? acc
              : acc + (HOUSE_ROOM_TYPE_META[s.roomType]?.finishCostUsd ?? 950),
          0,
        );
    items.push({
      skuCategory: 'Kitchen/Bath/Hearth',
      itemLabel:
        isBaselineRanch
          ? 'Shaker Kitchen, Apron Sink, Stone Hearth & Full Bath'
          : `Modular Room Suites (${roomCount} Furnished Rooms · ${storyCount}F)`,
      quantity: isBaselineRanch ? 1 : roomCount,
      unit: isBaselineRanch ? 'suite' : 'rooms',
      unitCostUsd: isBaselineRanch ? 3890 : Math.round(extraRoomsCost / Math.max(1, roomCount)),
      lineTotalUsd: extraRoomsCost,
    });
  }

  if (seismicStormRetrofit) {
    items.push({
      skuCategory: 'Seismic & Storm Kit',
      itemLabel: 'Simpson HD3B Hold-Downs, H2.5AZ Straps & 24kW Standby Gen + ATS',
      quantity: 1,
      unit: 'package',
      unitCostUsd: 5480,
      lineTotalUsd: 5480,
    });
  }

  if (solarBatteryInstalled) {
    items.push({
      skuCategory: 'Solar & Home Battery',
      itemLabel: '4.2kW Monocrystalline Rooftop PV Array + 13.5 kWh LiFePO4 Wall Battery',
      quantity: 1,
      unit: 'microgrid',
      unitCostUsd: 6850,
      lineTotalUsd: 6850,
    });
  }

  if (hw?.patioPergolaInstalled) {
    items.push({
      skuCategory: 'Outdoor Living',
      itemLabel: 'Western Red Cedar Pergola, Stacked-Stone 4-Burner BBQ Island & Patio Dining',
      quantity: 1,
      unit: 'suite',
      unitCostUsd: 4250,
      lineTotalUsd: 4250,
    });
  }

  if (hw?.atticLadderOpen) {
    items.push({
      skuCategory: 'Attic Access',
      itemLabel: '22.5"×54" Insulated Fold-Down Timber Attic Ladder, Hatch & OSB Catwalk',
      quantity: 1,
      unit: 'assembly',
      unitCostUsd: 680,
      lineTotalUsd: 680,
    });
  }

  if (hw?.yardLandscapeInstalled) {
    items.push({
      skuCategory: 'Site & Fencing',
      itemLabel: 'Cedar Privacy Wing Fences, Stone Boxwood Planters, Solar Posts & Mailbox',
      quantity: 1,
      unit: 'landscape',
      unitCostUsd: 2890,
      lineTotalUsd: 2890,
    });
  }

  const totalEstimatedUsd = items.reduce((acc, row) => acc + row.lineTotalUsd, 0);
  const activeSocketsCount =
    stage === 1 ? 2 : stage === 2 ? 5 : stage === 3 ? 8 : stage === 4 ? 11 : 12;

  return {
    stage,
    stageLabel: HOUSE_STAGE_LABELS[stage] ?? HOUSE_STAGE_LABELS[5],
    styleLabel: HOUSE_STYLE_LABELS[style] ?? HOUSE_STYLE_LABELS[0],
    windowStyle,
    windowStyleLabel: HOUSE_WINDOW_STYLE_LABELS[windowStyle],
    lockStyle,
    lockStyleLabel: HOUSE_LOCK_STYLE_LABELS[lockStyle],
    doorStyle,
    doorStyleLabel: HOUSE_DOOR_STYLE_LABELS[doorStyle],
    storyCount,
    wingMode,
    wingModeLabel: HOUSE_WING_MODE_LABELS[wingMode],
    roomCount,
    roomSchedule,
    floorAreaSqM,
    floorAreaSqFt,
    studCount2x4,
    sheathingAndDrywallSheets,
    concreteBags80Lb,
    concreteCubicYards,
    shingleBundles,
    romexAndPexFeet,
    activeSocketsCount,
    totalEstimatedUsd,
    items,
  };
}

/**
 * Computes ASCE 7 / IRC / ASCE 24 seismic base shear, multi-story inter-story drift,
 * hurricane wind uplift across modular wings, hydrostatic flood load, thermal fire degradation,
 * overload roof-panel detachment, and live Solar + 13.5kWh Battery + 24kW Standby Gen circuits.
 */
export function evaluateHouseDisasterTelemetry(
  rawStage: number,
  rawQuakeMagnitude: number,
  rawStormCategory: number,
  seismicStormRetrofit: boolean,
  lightsRequestedOn = true,
  extra?: HouseDisasterExtraState,
): HouseDisasterTelemetry {
  const stage = Math.max(1, Math.min(5, Math.round(rawStage)));
  const quakeMagnitude =
    rawQuakeMagnitude <= 0.5 ? 0 : Math.max(3.0, Math.min(9.5, Number(rawQuakeMagnitude.toFixed(1))));
  const stormCategory = Math.max(0, Math.min(5, Math.round(rawStormCategory))) as StormCategoryLevel;
  const fireMode: HouseFireMode = extra?.fireMode ?? 'none';
  const floodDepthM = Math.max(0, Math.min(1.8, Number((extra?.floodDepthM ?? 0).toFixed(2))));
  const solarBatteryInstalled = Boolean(extra?.solarBatteryInstalled);
  const simTimeSec = extra?.simTimeSec ?? 0;
  const storyCount = clampStoryCount(extra?.storyCount);
  const wingMode = clampWingMode(extra?.wingMode);
  const hasEast = wingMode === 1 || wingMode === 3;
  const hasRear = wingMode === 2 || wingMode === 3;
  const isBaseline1F = storyCount === 1 && wingMode === 0;

  // Thermal structural capacity factor when active fire degrades timber chords/studs
  const fireThermalFactor =
    fireMode === 'attic'
      ? seismicStormRetrofit
        ? 0.84
        : 0.54
      : fireMode === 'wildfire'
        ? seismicStormRetrofit
          ? 0.88
          : 0.62
        : fireMode === 'kitchen'
          ? 0.92
          : 1.0;

  // 1. Seismic Shake-Table Physics (multi-story mass & height amplification)
  const pgaG =
    quakeMagnitude === 0
      ? 0
      : Number((0.056 * Math.exp(0.42 * (quakeMagnitude - 1.7))).toFixed(2));

  const wingMassMult = 1 + (hasEast ? 0.34 : 0) + (hasRear ? 0.28 : 0);
  const storyMassMult = 1 + (storyCount - 1) * 0.78;
  const baseWeightKn = stage === 1 ? 18 : stage === 2 ? 54 : stage === 3 ? 118 : stage === 4 ? 136 : 162;
  const seismicWeightKn = isBaseline1F ? baseWeightKn : baseWeightKn * storyMassMult * wingMassMult;
  const spectralResponseFactor = stage === 1 ? 0.45 : 1.12 + (storyCount - 1) * 0.08;
  const baseShearKn = Number((pgaG * seismicWeightKn * spectralResponseFactor).toFixed(1));

  const baseShearCap =
    (stage === 1 ? 260 : stage === 2 ? 32 : stage === 3 ? 108 : stage === 4 ? 114 : 126) *
    (isBaseline1F ? 1 : wingMassMult * (1 + (storyCount - 1) * 0.42));
  const shearCapacityKn = Number(
    (baseShearCap * (seismicStormRetrofit ? 2.15 : 1.0) * fireThermalFactor).toFixed(1),
  );

  const seismicUtil = shearCapacityKn > 0 ? baseShearKn / shearCapacityKn : 0;
  const stiffnessFactor =
    (stage >= 3 ? 1.0 : 0.32) * (seismicStormRetrofit ? 1.85 : 1.0) * fireThermalFactor;
  const multiStoryDriftAmp = 1 + (storyCount - 1) * 0.26;
  const interStoryDriftPct =
    stage === 1 || pgaG === 0
      ? 0
      : Number(Math.min(6.5, (pgaG * 1.48 * multiStoryDriftAmp) / stiffnessFactor).toFixed(2));

  // 2. Hurricane & Storm Aerodynamic Physics (tall elevation exposure factor Kz + wing roof area)
  const windSpeedMph = STORM_CATEGORY_MPH[stormCategory] ?? 0;
  const kzExposure = 1 + (storyCount - 1) * 0.09;
  const windPressurePsf = Number((0.00256 * windSpeedMph * windSpeedMph * kzExposure).toFixed(1));
  const wingRoofMult = 1 + (hasEast && storyCount === 1 ? 0.34 : 0) + (hasRear ? 0.26 : 0);
  const roofAreaSqFt = stage === 1 ? 0 : Math.round((stage === 2 ? 140 : 445) * (isBaseline1F ? 1 : wingRoofMult));
  const roofDeadLoadLbs = stage <= 1 ? 0 : Math.round((stage === 2 ? 620 : 1850) * (isBaseline1F ? 1 : wingRoofMult));
  const netUpliftCp = seismicStormRetrofit ? 0.35 : 0.52;
  const thermalUpdraftLbs =
    fireMode === 'attic' && !seismicStormRetrofit
      ? 4550
      : fireMode === 'wildfire' && !seismicStormRetrofit
        ? 4250
        : 0;
  const roofUpliftLbs =
    (windSpeedMph === 0 && thermalUpdraftLbs === 0) || roofAreaSqFt === 0
      ? 0
      : Math.max(
          0,
          Math.round(
            windPressurePsf * roofAreaSqFt * netUpliftCp -
              (windSpeedMph > 0 ? roofDeadLoadLbs : 0) +
              thermalUpdraftLbs,
          ),
        );

  const trussTieCapacityLbs = Math.round(
    (seismicStormRetrofit ? 16800 : 4200) * (isBaseline1F ? 1 : wingRoofMult) * fireThermalFactor,
  );
  const windUtil = stage >= 2 && trussTieCapacityLbs > 0 ? roofUpliftLbs / trussTieCapacityLbs : 0;

  // 3. ASCE 24 Hydrostatic Flood Wall Pressure & Buoyancy Uplift (multi-story dead load resists buoyancy slightly better)
  const floodCapacityM = (seismicStormRetrofit ? 1.75 : 0.98) * (1 + (storyCount - 1) * 0.08);
  const floodUtil = floodDepthM > 0 ? floodDepthM / floodCapacityM : 0;

  // Combined Structural Utilization & Overload Detachment
  const rawMaxUtil = Math.max(seismicUtil, windUtil, interStoryDriftPct / 2.0, floodUtil);
  const safetyUtilizationPct = Math.round(Math.min(199, rawMaxUtil * 100));

  const targetRoofDetach01 =
    stage >= 3 && safetyUtilizationPct > 100
      ? Number(Math.min(1, (safetyUtilizationPct - 96) / 44).toFixed(3))
      : 0;

  let structuralStatus: HouseStructuralStatus = 'NOMINAL';
  if (safetyUtilizationPct >= 100) {
    structuralStatus = 'CRITICAL_OVERSTRESS';
  } else if (safetyUtilizationPct >= 80) {
    structuralStatus = 'WARNING_DRIFT';
  } else if (safetyUtilizationPct >= 35) {
    structuralStatus = 'ELASTIC_LOAD';
  }

  // 4. Live Utility Microgrid: 200A Grid + 4.2kW Rooftop Solar PV + 13.5kWh Battery + 24kW Standby Gen
  const gridOnline =
    quakeMagnitude < 6.8 &&
    stormCategory < 2 &&
    floodDepthM < 0.4 &&
    fireMode !== 'wildfire';

  const solarIrradianceFactor =
    !solarBatteryInstalled
      ? 0
      : stormCategory >= 3 || fireMode === 'wildfire'
        ? 0.22
        : stormCategory > 0
          ? 0.45
          : 1.0;
  const solarKw = Number((4.2 * solarIrradianceFactor).toFixed(2));
  const sumpAndHvacKw =
    (floodDepthM > 0 ? 1.15 : 0) +
    (stormCategory > 0 || fireMode !== 'none' ? 0.95 : 0.55) * (1 + (storyCount - 1) * 0.45);
  const defaultSchedule = buildHouseRoomSchedule(storyCount, wingMode);
  const activeSchedule = extra?.roomOverrides
    ? buildHouseRoomSchedule(storyCount, wingMode, extra.roomOverrides)
    : defaultSchedule;
  const roomProgramLoadDeltaKw = activeSchedule.reduce((sum, slot, idx) => {
    const curKw = HOUSE_ROOM_TYPE_META[slot.roomType]?.loadKw ?? 0.2;
    const defKw = HOUSE_ROOM_TYPE_META[defaultSchedule[idx]?.roomType ?? slot.roomType]?.loadKw ?? 0.2;
    return sum + (curKw - defKw);
  }, 0);
  const baseExtraRoomsKw = isBaseline1F
    ? 0
    : (storyCount - 1) * 0.42 + (hasEast ? 0.24 : 0) + (hasRear ? 0.2 : 0);
  const extraRoomsKw = Math.max(0, baseExtraRoomsKw + roomProgramLoadDeltaKw);
  const houseLoadKw = Number(
    ((lightsRequestedOn ? 0.85 + extraRoomsKw : 0.18 + extraRoomsKw * 0.5) + sumpAndHvacKw).toFixed(2),
  );

  const hasBackupPower = seismicStormRetrofit || solarBatteryInstalled;
  const effectiveLightsPowered = lightsRequestedOn && (gridOnline || hasBackupPower);

  const batterySocPct = !solarBatteryInstalled
    ? 0
    : gridOnline
      ? 98
      : Math.max(24, Math.round(94 - ((simTimeSec * 1.4) % 26)));

  const powerStatusLabel = gridOnline
    ? solarBatteryInstalled
      ? `200A GRID + ${solarKw.toFixed(1)}kW SOLAR NET-EXPORT`
      : '200A UTILITY GRID ONLINE'
    : solarBatteryInstalled && seismicStormRetrofit
      ? `ISLAND MICROGRID (${solarKw.toFixed(1)}kW PV + ${batterySocPct}% BATT + 24kW GEN)`
      : solarBatteryInstalled
        ? `SOLAR + 13.5kWh BATTERY BACKUP (${batterySocPct}% SOC)`
        : seismicStormRetrofit
          ? '24kW STANDBY GEN + ATS ACTIVE'
          : 'GRID OUTAGE (NO BACKUP GEN)';

  // 5. Seismic/Flood Auto-Shutoff Water Main & UL-217 Smoke/Fire Suppression Circuits
  const waterShutoffTriggered = quakeMagnitude >= 5.5 || floodDepthM >= 0.4;
  const waterMainStatus = waterShutoffTriggered
    ? 'AUTO-SHUTOFF CLOSED (SEISMIC/FLOOD VALVE)'
    : '52 PSI · PEX-A MANIFOLD FLOWING';

  const fireAlarmStatus =
    fireMode === 'none'
      ? 'UL-217 SMOKE/CO STANDBY · CLEAR'
      : fireMode === 'kitchen'
        ? 'KITCHEN RANGE ALARM + HOOD SUPPRESSION'
        : fireMode === 'attic'
          ? seismicStormRetrofit
            ? 'ATTIC HEAT ALARM · D-BLAZE RETARDANT HOLDING'
            : 'CRITICAL ATTIC RAFTER FIRE · TRUSS LOSS!'
          : seismicStormRetrofit
            ? 'WILDFIRE EMBER VENTS SEALED · CLASS-A SHELL'
            : 'EXTERIOR WILDFIRE EMBER BREACH!';

  // 6. Actionable Engineering Advisory
  let engineeringAdvisory =
    storyCount > 1
      ? `${storyCount}-story envelope at rest — continuous load path, dry lot, and calm wind.`
      : 'Envelope at rest — zero seismic acceleration, dry lot, and calm wind.';
  if (structuralStatus === 'CRITICAL_OVERSTRESS') {
    if (fireMode === 'attic' || fireMode === 'wildfire') {
      engineeringAdvisory = 'Thermal fire load degraded rafters past yield — roof deck detaching! Engage D-Blaze / Hurricane Retrofit.';
    } else if (floodUtil >= windUtil && floodUtil >= seismicUtil) {
      engineeringAdvisory = `Flood surge (${floodDepthM.toFixed(1)}m) exceeds unanchored sill buoyancy! Install HD3B Hold-Downs & Flood Vents.`;
    } else if (windUtil >= seismicUtil) {
      engineeringAdvisory = `Uplift (${roofUpliftLbs.toLocaleString()} lbs) tore toe-nailed roof panels loose! Install Simpson H2.5AZ Straps.`;
    } else if (stage < 3) {
      engineeringAdvisory = 'Un-sheathed Stage 2 studs racking past 2.0% drift! Advance to Stage 3 ZIP Shear Walls + Hold-Downs.';
    } else {
      engineeringAdvisory = `Base shear (${baseShearKn} kN across ${storyCount}F) exceeds standard sill bolts! Install Simpson HD3B Hold-Downs.`;
    }
  } else if (fireMode !== 'none') {
    engineeringAdvisory = `${fireAlarmStatus} — ${waterMainStatus}.`;
  } else if (floodDepthM > 0) {
    engineeringAdvisory = `Flood stage ${floodDepthM.toFixed(1)}m active — sump pump drawing ${houseLoadKw} kW; water main shutoff engaged.`;
  } else if (structuralStatus === 'WARNING_DRIFT') {
    engineeringAdvisory = seismicStormRetrofit
      ? 'Extreme event absorbed near elastic limit by HD3B hold-downs & H2.5AZ hurricane ties.'
      : 'Approaching IRC drift/uplift limit — engage Seismic & Hurricane Retrofit Kit for 2.1× safety margin.';
  } else if (quakeMagnitude > 0 || stormCategory > 0) {
    engineeringAdvisory = seismicStormRetrofit
      ? `Resilient: HD3B hold-downs & H2.5AZ ties holding ${safetyUtilizationPct}% load.`
      : `Elastic response (${safetyUtilizationPct}% capacity · ${interStoryDriftPct}% drift).`;
  }

  return {
    quakeMagnitude,
    stormCategory,
    fireMode,
    floodDepthM,
    seismicStormRetrofit,
    solarBatteryInstalled,
    pgaG,
    baseShearKn,
    shearCapacityKn,
    interStoryDriftPct,
    windSpeedMph,
    windPressurePsf,
    roofUpliftLbs,
    trussTieCapacityLbs,
    safetyUtilizationPct,
    targetRoofDetach01,
    structuralStatus,
    gridOnline,
    effectiveLightsPowered,
    powerStatusLabel,
    solarKw,
    batterySocPct,
    houseLoadKw,
    waterMainStatus,
    fireAlarmStatus,
    engineeringAdvisory,
  };
}

/**
 * Pure deterministic frame kinematics sampler for 3D seismic P/S-wave ground motion,
 * inter-story shear-wall racking sway, and hurricane wind uplift/buffeting.
 */
export function sampleDisasterKinematics(
  telemetry: HouseDisasterTelemetry,
  elapsedSec: number,
): HouseDisasterKinematicsSample {
  const { pgaG, interStoryDriftPct, windSpeedMph, roofUpliftLbs, trussTieCapacityLbs } = telemetry;

  const ampM = Math.min(0.11, pgaG * 0.068);
  const groundDx =
    ampM *
    (0.62 * Math.sin(elapsedSec * 15.7) +
      0.38 * Math.sin(elapsedSec * 24.3 + 1.1) +
      0.22 * Math.cos(elapsedSec * 8.9));
  const groundDz =
    ampM *
    0.72 *
    (0.58 * Math.cos(elapsedSec * 13.9 + 0.6) + 0.42 * Math.sin(elapsedSec * 21.8));
  const groundDy =
    ampM * 0.28 * (0.65 * Math.sin(elapsedSec * 31.4) + 0.35 * Math.cos(elapsedSec * 19.2));

  const driftAmpRad = Math.min(0.065, (interStoryDriftPct / 100) * 1.15);
  const rackingShearRad =
    driftAmpRad * (0.72 * Math.sin(elapsedSec * 14.8 - 0.45) + 0.28 * Math.sin(elapsedSec * 23.1));
  const rackingPitchRad =
    driftAmpRad * 0.55 * Math.cos(elapsedSec * 13.2 - 0.35);

  const windRatio = Math.min(1.6, windSpeedMph / 170);
  const upliftRatio = trussTieCapacityLbs > 0 ? Math.min(1.8, roofUpliftLbs / trussTieCapacityLbs) : 0;
  const gust = 0.72 + 0.28 * Math.sin(elapsedSec * 6.4) * Math.cos(elapsedSec * 11.3);
  const windLeanRad = windRatio * 0.016 * gust * (telemetry.seismicStormRetrofit ? 0.48 : 1.0);
  const roofUpliftM =
    upliftRatio > 0.45
      ? Math.max(0, (upliftRatio - 0.35) * 0.036 * (0.5 + 0.5 * Math.sin(elapsedSec * 17.5)))
      : 0;

  return {
    groundDx,
    groundDy,
    groundDz,
    rackingShearRad,
    rackingPitchRad,
    roofUpliftM,
    windLeanRad,
    rainWindSlopeX: Math.min(1.45, (windSpeedMph / 115) * 0.95),
    rainFallSpeedMps: 6.5 + windRatio * 9.5,
  };
}

export interface HouseInteractiveRuntimeState {
  activeStage: number;
  style: number;
  storyCount: HouseStoryCount;
  activeFloorView: HouseActiveFloorView;
  wingMode: HouseWingMode;
  activePlanPreset: HousePlanPresetId | 'custom';
  activeRoomTemplate: HouseRoomTemplateId | null;
  lastStampedSlotId: string | null;
  roomOverrides: Record<string, HouseRoomType>;
  layoutGenCounter: number;
  windowStyle: HouseWindowStyle;
  lockStyle: HouseLockStyle;
  doorStyle: HouseDoorStyle;
  targetCutawayPct: number;
  currentCutawayPct: number;
  frontDoorOpen: boolean;
  currentDoorAngleRad: number;
  lightsOn: boolean;
  inspectZone: HouseInspectZone;
  quakeMagnitude: number;
  stormCategory: StormCategoryLevel;
  fireMode: HouseFireMode;
  floodDepthM: number;
  seismicStormRetrofit: boolean;
  solarBatteryInstalled: boolean;
  patioPergolaInstalled: boolean;
  atticLadderOpen: boolean;
  yardLandscapeInstalled: boolean;
  upperFloorHeavyItems: HousePlacedHeavyItem[];
  stressXrayEnabled: boolean;
  heavyItemCounter: number;
  roofDetached01: number;
  simTimeSec: number;
  lastEvent: string;
}

export function createInitialHouseRuntimeState(
  recipeStage: number,
  recipeStyle: number,
  hw?: HouseArchitecturalHardwareConfig,
): HouseInteractiveRuntimeState {
  const stage = Math.max(1, Math.min(5, Math.round(recipeStage || 5)));
  const style = Math.max(0, Math.min(2, Math.round(recipeStyle || 0)));
  const storyCount = clampStoryCount(hw?.storyCount);
  const wingMode = clampWingMode(hw?.wingMode);
  const defaultCutaway = style === 1 ? 100 : 0;
  const presetMatch: HousePlanPresetId | 'custom' =
    storyCount === 1 && wingMode === 0
      ? 'ranch_1f'
      : storyCount === 1 && wingMode === 1
        ? 'wing_garage_1f'
        : storyCount === 2 && wingMode === 2
          ? 'colonial_2f'
          : storyCount === 3 && wingMode === 3
            ? 'townhome_3f'
            : 'custom';
  const baseOverrides =
    presetMatch !== 'custom' ? { ...HOUSE_PLAN_PRESETS[presetMatch].roomOverrides } : {};
  return {
    activeStage: stage,
    style,
    storyCount,
    activeFloorView: 'all',
    wingMode,
    activePlanPreset: presetMatch,
    activeRoomTemplate: null,
    lastStampedSlotId: null,
    roomOverrides: { ...baseOverrides, ...(hw?.roomOverrides ?? {}) },
    layoutGenCounter: 0,
    windowStyle: clampTriad(hw?.windowStyle),
    lockStyle: clampTriad(hw?.lockStyle),
    doorStyle: clampTriad(hw?.doorStyle),
    targetCutawayPct: defaultCutaway,
    currentCutawayPct: defaultCutaway,
    frontDoorOpen: false,
    currentDoorAngleRad: 0,
    lightsOn: true,
    inspectZone: 'all',
    quakeMagnitude: 0,
    stormCategory: 0,
    fireMode: 'none',
    floodDepthM: 0,
    seismicStormRetrofit: false,
    solarBatteryInstalled: Boolean(hw?.solarBatteryInstalled),
    patioPergolaInstalled: Boolean(hw?.patioPergolaInstalled),
    atticLadderOpen: Boolean(hw?.atticLadderOpen),
    yardLandscapeInstalled: Boolean(hw?.yardLandscapeInstalled),
    upperFloorHeavyItems: [],
    stressXrayEnabled: false,
    heavyItemCounter: 0,
    roofDetached01: 0,
    simTimeSec: 0,
    lastEvent:
      style === 1
        ? 'Cutaway inspection active — 2×4 framing, MEP wet wall & interior open.'
        : storyCount > 1 || wingMode > 0
          ? `${storyCount}-Story modular home ready — isolate floors or click rooms to customize.`
          : 'Ready — plan 1–3 floors & modular rooms, swap windows/locks, or test disasters.',
  };
}
