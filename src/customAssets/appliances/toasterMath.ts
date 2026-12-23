/**
 * Pure deterministic engineering, thermal cycle, and bread-slot compatibility math
 * for the Procedural Countertop Pop-Up Toaster (`appliance_toaster_v1`).
 *
 * Designed as a reusable attachment contract so future procedural bakery assets
 * (sliced bread, sourdough, halved bagels, waffles, English muffins) mount directly
 * into `FOOD_SOCKET_BREAD_SLOT_N` inside `BreadCarriagePivot` with exact 1:1 meter clearance.
 */

export type ToasterFinishStyle = 'retro_chrome' | 'matte_sage' | 'matte_obsidian';

export interface ToasterFoodSlotSocketSpec {
  /** Stable glTF Object3D socket name, e.g. `FOOD_SOCKET_BREAD_SLOT_1` */
  socketId: string;
  /** 1-based slot index */
  slotIndex: number;
  /** Parent kinematic pivot node name that moves this socket vertically during toasting */
  parentPivotName: 'BreadCarriagePivot';
  /** Accepted future food item tags in ELYSIUM & Meraki Forge */
  acceptedCategories: readonly ('bread_slice' | 'bagel_half' | 'waffle' | 'english_muffin' | 'pastry')[];
  /**
   * Local rest position [x, y, z] in meters inside `BreadCarriagePivot` representing the
   * bottom-center resting contact point of a bread slice sitting on the lifter bar.
   */
  restOriginLocalM: [number, number, number];
  /** Clear internal cavity dimensions [lengthX, heightY, widthZ] in meters */
  cavityClearanceM: [number, number, number];
  /** Maximum compatible food item bounds [lengthX, heightY, thicknessZ] in meters */
  maxItemBoundsM: [number, number, number];
  /** Vertical downward travel from rest to latched toasting position (meters, negative Y) */
  carriageDropTravelM: number;
  /** Vertical upward travel from rest during High-Lift peek (meters, positive Y) */
  highLiftTravelM: number;
  /** Which faces of the slot emit radiant heat in normal vs. bagel mode */
  radiantHeaterSides: {
    normal: readonly ('front_z_pos' | 'back_z_neg')[];
    bagel: readonly ('front_z_pos' | 'back_z_neg')[];
  };
}

export interface ToasterCycleSpec {
  shadeLevel: number;
  defrostMode: boolean;
  bagelMode: boolean;
  /** Real-time interactive simulation cycle duration in seconds (fast enough to feel snappy in viewport) */
  simDurationSec: number;
  /** Equivalent real-world kitchen toast duration in seconds for telemetry */
  realWorldDurationSec: number;
  /** Target browning intensity [0..1] transferred to any mounted bread prop */
  targetBrownness01: number;
  /** Radiant heat intensity [0..1] for inner (cut-side) coils vs outer (crust-side) coils */
  innerCoilHeat01: number;
  outerCoilHeat01: number;
  /** Estimated electrical draw in Watts */
  powerWatts: number;
}

export interface ToasterGeometryDimensions {
  slotCount: 2 | 4;
  bodyWidthM: number;
  bodyHeightM: number;
  bodyDepthM: number;
  slotLengthM: number;
  slotWidthM: number;
  slotPitchZM: number;
  slotCenterZs: number[];
  /** Y coordinate of the bottom lifter bar when carriage is at rest (popped up) */
  lifterRestYM: number;
  /** Downward carriage drop distance (meters) */
  carriageDropM: number;
  /** Upward high-lift peek distance (meters) */
  highLiftM: number;
  /** Y coordinate of the top chrome deck surface */
  topDeckYM: number;
}

export const STANDARD_BREAD_SLICE_ENVELOPE_M = {
  lengthX: 0.116, // 11.6 cm wide slice
  heightY: 0.118, // 11.8 cm tall slice
  thicknessZ: 0.018, // 1.8 cm thick standard slice (wide slot fits up to 3.2 cm bagel)
} as const;

export function clampToasterSlotCount(raw: number | undefined): 2 | 4 {
  return (raw ?? 2) >= 3 ? 4 : 2;
}

export function clampShadeLevel(raw: number | undefined): number {
  const n = Math.round(raw ?? 3);
  return Math.min(6, Math.max(1, Number.isFinite(n) ? n : 3));
}

export function computeToasterDimensions(rawSlotCount: number | undefined): ToasterGeometryDimensions {
  const slotCount = clampToasterSlotCount(rawSlotCount);
  const slotLengthM = 0.142; // 14.2 cm slot aperture length (fits 11.6–13.4 cm artisan loaves)
  const slotWidthM = 0.036; // 3.6 cm extra-wide bagel/artisan slot aperture
  const slotPitchZM = 0.056; // 5.6 cm center-to-center spacing leaving 2.0 cm for mica heating wall + wire cages
  const bodyWidthM = 0.285; // 28.5 cm overall housing length (includes front control bay + rear end wall)
  const bodyHeightM = 0.198; // 19.8 cm classic countertop profile
  const bodyDepthM = slotCount === 4 ? 0.288 : 0.178; // 17.8 cm (2-slice) or 28.8 cm (4-slice)

  const slotCenterZs: number[] = [];
  const halfSpan = ((slotCount - 1) * slotPitchZM) * 0.5;
  for (let i = 0; i < slotCount; i++) {
    slotCenterZs.push(Number((-halfSpan + i * slotPitchZM).toFixed(5)));
  }

  return {
    slotCount,
    bodyWidthM,
    bodyHeightM,
    bodyDepthM,
    slotLengthM,
    slotWidthM,
    slotPitchZM,
    slotCenterZs,
    lifterRestYM: 0.116,
    carriageDropM: 0.072,
    highLiftM: 0.018,
    topDeckYM: 0.194,
  };
}

/**
 * Generates deterministic Bread/Food compatibility sockets for every slot in the toaster.
 * Future bread slices mount directly at `restOriginLocalM` (bottom-center grounded on the
 * stainless lifter bar) inside `BreadCarriagePivot`.
 */
export function buildToasterFoodSlotSpecs(rawSlotCount: number | undefined): ToasterFoodSlotSocketSpec[] {
  const dims = computeToasterDimensions(rawSlotCount);
  const slotCenterX = -0.018; // Shifted slightly rear of the front control fascia bay

  return dims.slotCenterZs.map((zCenter, idx) => {
    // In a real bagel toaster, inner-facing elements (facing the paired slot centerline) toast the cut face
    const pairLocalIdx = idx % 2;
    const bagelInnerSide: 'front_z_pos' | 'back_z_neg' =
      pairLocalIdx === 0 ? 'front_z_pos' : 'back_z_neg';

    return {
      socketId: `FOOD_SOCKET_BREAD_SLOT_${idx + 1}`,
      slotIndex: idx + 1,
      parentPivotName: 'BreadCarriagePivot',
      acceptedCategories: ['bread_slice', 'bagel_half', 'waffle', 'english_muffin', 'pastry'],
      restOriginLocalM: [slotCenterX, dims.lifterRestYM, zCenter],
      cavityClearanceM: [dims.slotLengthM, 0.128, dims.slotWidthM],
      maxItemBoundsM: [
        Number((dims.slotLengthM - 0.008).toFixed(4)),
        0.124,
        Number((dims.slotWidthM - 0.004).toFixed(4)),
      ],
      carriageDropTravelM: dims.carriageDropM,
      highLiftTravelM: dims.highLiftM,
      radiantHeaterSides: {
        normal: ['front_z_pos', 'back_z_neg'],
        bagel: [bagelInnerSide],
      },
    };
  });
}

/**
 * Computes thermal timing, browning curve, and electrical coil intensities for the active mode.
 */
export function computeToasterCycleSpec(params: {
  slotCount: 2 | 4;
  shadeLevel: number;
  bagelMode: boolean;
  defrostMode: boolean;
  isToasting: boolean;
}): ToasterCycleSpec {
  const shade = clampShadeLevel(params.shadeLevel);
  const defrostMult = params.defrostMode ? 1.25 : 1.0;
  // Real-world kitchen duration (65s on shade 1 up to 195s on shade 6)
  const realWorldDurationSec = Math.round((45 + shade * 25) * defrostMult);
  // Crisp interactive studio simulation duration (4.5s on shade 1 up to 12s on shade 6)
  const simDurationSec = Number(((3.2 + shade * 1.35) * defrostMult).toFixed(2));
  const targetBrownness01 = Number(Math.min(1, 0.18 + (shade - 1) * 0.164).toFixed(3));

  const baseWatts = params.slotCount === 4 ? 1500 : 900;
  const modeWattFactor = params.bagelMode ? 0.62 : 1.0;
  const powerWatts = params.isToasting ? Math.round(baseWatts * modeWattFactor) : 0;

  return {
    shadeLevel: shade,
    defrostMode: params.defrostMode,
    bagelMode: params.bagelMode,
    simDurationSec,
    realWorldDurationSec,
    targetBrownness01,
    innerCoilHeat01: params.isToasting ? 1.0 : 0.0,
    outerCoilHeat01: params.isToasting ? (params.bagelMode ? 0.16 : 1.0) : 0.0,
    powerWatts,
  };
}

/**
 * Verifies whether a candidate bread/bakery bounding box [lengthX, heightY, thicknessZ] fits
 * cleanly inside a toaster slot without colliding with the self-centering cages or mica walls.
 */
export function checkBreadFitsToasterSlot(
  slot: ToasterFoodSlotSocketSpec,
  itemBoundsM: [number, number, number],
): { fits: boolean; clearanceMm: [number, number, number] } {
  const cx = (slot.maxItemBoundsM[0] - itemBoundsM[0]) * 1000;
  const cy = (slot.maxItemBoundsM[1] - itemBoundsM[1]) * 1000;
  const cz = (slot.maxItemBoundsM[2] - itemBoundsM[2]) * 1000;
  return {
    fits: cx >= 0 && cy >= 0 && cz >= 0,
    clearanceMm: [
      Number(cx.toFixed(1)),
      Number(cy.toFixed(1)),
      Number(cz.toFixed(1)),
    ],
  };
}
