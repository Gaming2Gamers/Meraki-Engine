import { AssetLifespanProfile } from './consumableLifespans';
import { PlantHorticultureProfile } from './plantGrowSim';
import { AssetSimulationProfile, getAssetSimulationProfile } from './simulationData';
import { ProceduralRecipe, VrmAnchor } from '../types/recipe';

export type ElysiumGrabMode =
  | 'pickup_one_hand'
  | 'pickup_two_hand'
  | 'floor_drag_place'
  | 'fixed_interact_parts'
  | 'mountable_vehicle';

export type ElysiumMouseDragBehavior =
  | 'physics_spring_hold'
  | 'two_hand_damped_carry'
  | 'xz_floor_slide'
  | 'joint_drag_only'
  | 'mount_or_inspect';

export type ElysiumVrGripMode =
  | 'one_hand_socket'
  | 'two_hand_stabilized'
  | 'two_hand_heavy_slide'
  | 'subpart_handles_only'
  | 'seat_and_controls';

export type SpatialSurfaceKind = 'floor' | 'tabletop' | 'wall_mount' | 'socket' | 'ground_terrain';

export interface ElysiumInteractionContract {
  schema: 'ELYSIUM_INTERACTION_CONTRACT_v1.0';
  grabMode: ElysiumGrabMode;
  mouseDragBehavior: ElysiumMouseDragBehavior;
  vrGripMode: ElysiumVrGripMode;
  /** VRM socket IDs that VR hands or character IK snap to when grabbing */
  vrGripAnchorIds: string[];
  /** Can be tossed / released with hand or mouse velocity impulse */
  throwable: boolean;
  /** Multiplier applied to release velocity in Rapier (0 = never throw) */
  throwImpulseScale: number;
  /** Mouse-spring / VR hold PD controller stiffness (N/m) */
  springStiffness: number;
  /** Mouse-spring / VR hold PD controller damping (N·s/m) */
  springDamping: number;
  /** Allowed placement surfaces inside an ELYSIUM Spatial Bubble */
  allowedSurfaces: SpatialSurfaceKind[];
  /** Preferred default placement rule during drag-to-place */
  defaultPlacementSurface: SpatialSurfaceKind;
  /** Optional socket/container snap targets (e.g. toaster_slot, plate_surface, shelf_pad) */
  snapTargets: string[];
  /** Whether child kinematic joints remain clickable/draggable even while root is placed or fixed */
  subPartInteractionEnabled: boolean;
  /** Human-readable one-line summary for designers & ELYSIUM runtime HUD */
  summaryLabel: string;
  /** Supports seamless drag-out-of-Forge into ELYSIUM Spatial Bubble */
  spatialHandoffReady: boolean;
}

export interface SpatialPlacementPose {
  positionM: [number, number, number];
  rotationYawRad: number;
  yawDeg: number;
  surfaceKind: SpatialSurfaceKind;
  surfaceLabel: string;
}

export interface ElysiumSpatialHandoffPayload {
  schema: 'ELYSIUM_SPATIAL_HANDOFF_v1.0';
  timestampIso: string;
  assetKey: string;
  assetName: string;
  placement: SpatialPlacementPose;
  interactionContract: ElysiumInteractionContract;
  recipe: ProceduralRecipe;
  consumableLifespans?: AssetLifespanProfile;
  simulationData?: AssetSimulationProfile;
  horticultureData?: PlantHorticultureProfile | null;
}

export interface SpatialTableSurfaceBox {
  centerX: number;
  centerZ: number;
  halfW: number;
  halfD: number;
  topY: number;
  label: string;
}

/** Default Spatial Bubble preview tabletop pad (sits off to the side so floor & tabletop placement both work) */
export const DEFAULT_BUBBLE_TABLE_SURFACE: SpatialTableSurfaceBox = {
  centerX: 1.05,
  centerZ: -0.45,
  halfW: 0.56,
  halfD: 0.38,
  topY: 0.74,
  label: 'Bubble Workbench Table',
};

function isMountedWallAsset(customId: string, nameLower: string): boolean {
  return (
    customId === 'emg_wall_aed_station' ||
    customId === 'elec_service_panel_200a_v1' ||
    customId === 'keypad_lock_v2' ||
    customId.includes('wall_') ||
    customId.startsWith('frame_') ||
    nameLower.includes('wall cabinet') ||
    nameLower.includes('wall mount')
  );
}

function isMountableVehicleOrCreature(
  recipe: ProceduralRecipe,
  customId: string,
  nameLower: string,
  massKg: number,
  anchors: VrmAnchor[],
): boolean {
  const hasSitOrSaddle = anchors.some(
    (a) => a.role === 'sit_bone' || a.role === 'passenger_sit_bone',
  );
  if (customId === 'aircraft_quadcopter_drone_v1') {
    return false;
  }
  if (
    customId.startsWith('aircraft_') ||
    customId.startsWith('veh_') ||
    customId === 'b747_400_complete' ||
    customId.startsWith('b747_') ||
    customId === 'vtol_aircraft_v2' ||
    customId === 'helicopter_complete_v2' ||
    customId === 'motorcycle_complete_v2' ||
    customId === 'tractor_complete_v8' ||
    customId === 'excavator_complete_v8' ||
    customId.startsWith('car_') ||
    customId.startsWith('truck_') ||
    customId.includes('jeep') ||
    customId.includes('boat') ||
    customId === 'robo_golden_gp162_chassis_v1'
  ) {
    return true;
  }
  if (
    (recipe.family === 'creature_ik' || customId.includes('cow') || customId.includes('trex') || customId.includes('horse')) &&
    massKg >= 120
  ) {
    return true;
  }
  if (hasSitOrSaddle && massKg >= 140) return true;
  if (nameLower.includes('boeing') || nameLower.includes('aircraft') || nameLower.includes('tractor')) {
    return true;
  }
  return false;
}

function inferSnapTargets(recipe: ProceduralRecipe, categoryHint?: string): string[] {
  const cid = (recipe.customAssetId ?? '').toLowerCase();
  const name = recipe.name.toLowerCase();
  const cat = (categoryHint ?? '').toLowerCase();

  // Appliance must never snap inside its own toaster_slot!
  if (cid === 'appliance_toaster_v1' || cid === 'appliance_espresso_machine_v1') {
    return ['countertop_pad', 'kitchen_island_surface'];
  }
  if (cid === 'aircraft_quadcopter_drone_v1') {
    return ['rover_drone_pad', 'yacht_foredeck_drone_pad', 'workbench_esd_mat', 'open_terrain'];
  }
  if (cid === 'hk_washer_dryer_v1') {
    return ['laundry_alcove_pad', 'utility_room_floor', 'studio_floor_zone'];
  }
  if (cid === 'tool_cordless_drill_v1') {
    return ['workbench_esd_mat', 'tool_chest_pad', 'tabletop_surface'];
  }
  if (cid === 'elec_solar_power_station_v1') {
    return ['studio_floor_zone', 'garage_bay', 'open_terrain', 'workbench_surface'];
  }
  if (cid === 'arch_dice_tower_vault_v1') {
    return ['tabletop_surface', 'dining_table_pad', 'desk_top_pad'];
  }
  if (cid === 'appliance_bbq_grill_v1') {
    return ['patio_deck_zone', 'backyard_lawn_pad', 'outdoor_kitchen_bay'];
  }
  if (
    cid === 'food_bread_slice' ||
    cid === 'food_artisan_bagel' ||
    (cid.startsWith('food_') && (cid.includes('bread') || cid.includes('bagel') || cid.includes('waffle')))
  ) {
    return ['toaster_slot', 'plate_surface', 'countertop_pad'];
  }
  if (cid === 'food_artisan_loaf') {
    return ['cutting_board', 'countertop_pad', 'plate_surface'];
  }
  if (cid === 'food_artisan_pizza_v1') {
    return ['oven_bake_rack', 'countertop_pad', 'dining_table_pad'];
  }
  if (cid.startsWith('pizza_')) {
    return ['countertop_pad', 'cutting_board', 'tabletop_surface'];
  }
  if (cid.startsWith('food_') || cat.includes('food')) {
    return ['plate_surface', 'dining_table_pad', 'countertop_pad'];
  }
  // Only raw living produce belongs in garden_bed
  if (cid.startsWith('veg_') || cid.startsWith('fruit_') || cat.includes('vegetable') || cat === 'fruits') {
    return ['garden_bed', 'cutting_board', 'plate_surface', 'countertop_pad'];
  }
  if (cid === 'elec_circuit_breaker_v1') {
    return ['service_panel_bus_stab', 'din_rail_slot', 'breaker_panel_slot'];
  }
  if (cid === 'elec_service_panel_200a_v1') {
    return ['utility_wall_stud_bay', 'garage_wall_mount', 'exterior_service_wall'];
  }
  if (cid === 'pc_desktop_tower_v1') {
    return ['desk_top_pad', 'under_desk_stand', 'studio_floor_zone'];
  }
  if (cid === 'pcb_board_maker_v1') {
    return ['workbench_esd_mat', 'pc_case_standoffs', 'pcie_riser_slot', 'tabletop_surface'];
  }
  if (cid === 'maker_prusa_mk4s_v1') {
    return ['workbench_esd_mat', 'desk_top_pad', 'tabletop_surface'];
  }
  if (cid === 'maker_prusament_spool_v1') {
    return ['prusament_spool_holder', 'workbench_esd_mat', 'shelf_surface'];
  }
  if (cid === 'gp162_battery_charger_pack') {
    return ['gp162_battery_cradle', 'workbench_esd_mat', 'floor_plane'];
  }
  if (cid === 'gp162_nvr2_joystick_pod') {
    return ['gp162_nvr2_arm_rail', 'workbench_esd_mat', 'tabletop_surface'];
  }
  if (cid === 'gp162_stadium_seat_rigging') {
    return ['gp162_center_seat_post', 'room_floor_zone'];
  }
  if (cid === 'gp162_rear_drivetrain' || cid === 'gp162_front_frame_basket') {
    return ['gp162_frame_transaxle_latch', 'garage_bay', 'studio_floor_zone'];
  }
  if (cid === 'train_locomotive_express_v1') {
    return ['standard_gauge_rail_corridor', 'rail_yard_siding', 'open_terrain'];
  }
  if (cid === 'train_passenger_coach_v1') {
    return ['aar_knuckle_coupler', 'standard_gauge_rail_corridor', 'rail_yard_siding'];
  }
  if (cid === 'tank_tiger_british_v1') {
    return ['armored_proving_ground', 'motor_pool_pad', 'open_terrain'];
  }
  if (cid.startsWith('tank_')) {
    return ['armored_depot_gantry', 'motor_pool_pad', 'heavy_workshop_floor'];
  }
  if (cid === 'const_house_kit_v1') {
    return ['residential_building_lot', 'foundation_slab_anchor', 'open_terrain'];
  }
  if (cid === 'const_workbench_sawhorse_v1') {
    return ['garage_bay', 'workshop_floor', 'studio_floor_zone'];
  }
  if (
    cid === 'const_miter_saw_v1' ||
    cid === 'const_tool_chest_v1' ||
    cid === 'const_paint_station_v1' ||
    cid === 'const_hardware_organizer_v1'
  ) {
    return ['workbench_clamp_rail', 'workshop_floor', 'garage_bay'];
  }
  if (cid.startsWith('const_')) {
    return ['foundation_slab_anchor', 'wall_framing_plate', 'residential_building_lot'];
  }
  if (cid === 'inst_upright_piano_v1') {
    return ['stage_riser_zone', 'studio_floor_zone', 'piano_bench_pair'];
  }
  if (cid === 'inst_drum_kit_v1') {
    return ['stage_riser_zone', 'drum_throne_pair', 'studio_floor_zone'];
  }
  if (cid === 'inst_dj_turntable_v1') {
    return ['dj_booth_table', 'studio_desk_pad', 'stage_riser_zone'];
  }
  if (cid === 'inst_laser_harp_v1') {
    return ['stage_riser_zone', 'studio_floor_zone'];
  }
  if (cid.startsWith('inst_') || cid.startsWith('keytar_')) {
    return ['instrument_stand', 'stage_riser_zone', 'studio_floor_zone'];
  }
  if (cid.startsWith('ctrl_')) {
    return ['dashboard_console', 'center_console_bay', 'cockpit_mount_plate'];
  }
  if (cid.startsWith('frame_')) {
    return ['wall_mount_rail', 'desk_easel_pad', 'shelf_surface'];
  }
  if (cid.startsWith('wpn_') || cid.includes('extinguisher') || cid.includes('aed')) {
    return ['equipment_rack', 'wall_mount_bracket', 'workbench_surface'];
  }
  if (cid.startsWith('seat_') || cid.startsWith('table_')) {
    return ['room_floor_zone', 'rug_anchor'];
  }
  if (name.includes('avocado') || name.includes('apple') || name.includes('sandwich')) {
    return ['plate_surface', 'cutting_board', 'countertop_pad'];
  }
  return ['floor_plane', 'tabletop_surface'];
}

function inferMountableSnapTargets(cid: string, family: string): string[] {
  if (cid === 'livestock_cow_v1' || cid.includes('cow') || cid.includes('horse')) {
    return ['pasture_meadow', 'barn_stall', 'open_terrain'];
  }
  if (cid.includes('trex') || family === 'creature_ik') {
    return ['open_terrain', 'biome_clearing', 'exhibit_pad'];
  }
  if (
    cid.startsWith('aircraft_') ||
    cid.includes('b747') ||
    cid.includes('vtol') ||
    cid.includes('heli')
  ) {
    return ['hangar_floor', 'runway_pad', 'open_terrain'];
  }
  if (cid === 'robo_golden_gp162_chassis_v1') {
    return ['studio_floor_zone', 'garage_bay', 'clinic_ward_zone', 'open_terrain'];
  }
  return ['garage_bay', 'driveway_pad', 'road_lane', 'open_terrain'];
}

/**
 * Deterministically synthesizes the universal ELYSIUM mouse + VR interaction contract
 * for any procedural asset using real-world mass, carry class, VRM anchors, and asset family.
 */
export function getElysiumInteractionContract(
  recipe: ProceduralRecipe,
  simProfile?: AssetSimulationProfile,
  categoryHint?: string,
  groundedAnchors?: VrmAnchor[],
): ElysiumInteractionContract {
  const sim = simProfile ?? getAssetSimulationProfile(recipe, categoryHint);
  const anchors = groundedAnchors ?? recipe.vrmAnchors ?? [];
  const handAnchors = anchors
    .filter(
      (a) =>
        a.role === 'hand_grip_r' ||
        a.role === 'hand_grip_l' ||
        a.role === 'interact_point' ||
        a.role === 'mag_grab' ||
        a.role === 'carry_center',
    )
    .map((a) => `VRM_ANCHOR_${a.id}`);

  const cid = recipe.customAssetId ?? '';
  const nameLower = recipe.name.toLowerCase();
  const massKg = Math.max(0.02, sim.structural.realWorldMassKg || recipe.physicsParams.massKg || 1);
  const carryClass = sim.structural.carryClass;
  const snapTargets = inferSnapTargets(recipe, categoryHint);

  // Tier 4A: Mountable Vehicles, Aircraft & Large Rideable Creatures
  if (
    (carryClass === 'rideable_or_wheeled' && massKg >= 120) ||
    isMountableVehicleOrCreature(recipe, cid, nameLower, massKg, anchors)
  ) {
    return {
      schema: 'ELYSIUM_INTERACTION_CONTRACT_v1.0',
      grabMode: 'mountable_vehicle',
      mouseDragBehavior: 'mount_or_inspect',
      vrGripMode: 'seat_and_controls',
      vrGripAnchorIds: handAnchors,
      throwable: false,
      throwImpulseScale: 0,
      springStiffness: 0,
      springDamping: 0,
      allowedSurfaces: ['floor', 'ground_terrain'],
      defaultPlacementSurface: 'floor',
      snapTargets: inferMountableSnapTargets(cid, recipe.family),
      subPartInteractionEnabled: true,
      summaryLabel: 'Anchored Vehicle / Mount · Click Controls & Doors or Sit in VRM Seat',
      spatialHandoffReady: true,
    };
  }

  // Tier 4B: Fixed Heavy Structures, Terrain, Trees, Wall Cabinets/Panels (> 120 kg or fixed architectural)
  const isBotanicalFixed =
    recipe.family === 'biome_terrain' ||
    cid.includes('orchard_tree') ||
    cid.includes('apple_tree');
  const isFixedWorld =
    isBotanicalFixed ||
    cid === 'emg_wall_aed_station' ||
    cid === 'elec_service_panel_200a_v1' ||
    massKg > 120;

  if (isFixedWorld) {
    const wallMount = isMountedWallAsset(cid, nameLower);
    const hasCustomTargets = !(snapTargets.length === 2 && snapTargets[0] === 'floor_plane' && snapTargets[1] === 'tabletop_surface');
    const fixedTargets = wallMount
      ? (hasCustomTargets ? snapTargets : ['wall_mount_bracket', 'corridor_wall'])
      : isBotanicalFixed
        ? ['garden_bed', 'open_terrain']
        : (hasCustomTargets ? snapTargets : ['floor_plane', 'studio_floor_zone']);
    return {
      schema: 'ELYSIUM_INTERACTION_CONTRACT_v1.0',
      grabMode: 'fixed_interact_parts',
      mouseDragBehavior: 'joint_drag_only',
      vrGripMode: 'subpart_handles_only',
      vrGripAnchorIds: handAnchors,
      throwable: false,
      throwImpulseScale: 0,
      springStiffness: 0,
      springDamping: 0,
      allowedSurfaces: wallMount ? ['wall_mount', 'floor'] : ['floor', 'ground_terrain'],
      defaultPlacementSurface: wallMount ? 'wall_mount' : 'floor',
      snapTargets: fixedTargets,
      subPartInteractionEnabled: true,
      summaryLabel: wallMount
        ? 'Wall-Mounted Station · Place on Wall & Interact with Doors/Controls'
        : 'Fixed Grounded Rig · Place on Floor & Interact with Sub-Parts',
      spatialHandoffReady: true,
    };
  }

  // Tier 3: Heavy Furniture & Equipment (25 kg – 120 kg) -> Floor Drag & Slide
  if (massKg >= 25 || cid.startsWith('seat_') || cid.startsWith('table_')) {
    const isLightSeatOrTable = massKg < 25;
    if (!isLightSeatOrTable || cid.startsWith('seat_') || cid.startsWith('table_')) {
      const hasCustomTargets = !(snapTargets.length === 2 && snapTargets[0] === 'floor_plane' && snapTargets[1] === 'tabletop_surface');
      const floorTargets =
        cid.startsWith('seat_') || cid.startsWith('table_')
          ? ['room_floor_zone', 'wall_align_snap']
          : hasCustomTargets
            ? snapTargets
            : ['room_floor_zone', 'wall_align_snap'];
      return {
        schema: 'ELYSIUM_INTERACTION_CONTRACT_v1.0',
        grabMode: 'floor_drag_place',
        mouseDragBehavior: 'xz_floor_slide',
        vrGripMode: 'two_hand_heavy_slide',
        vrGripAnchorIds: handAnchors,
        throwable: false,
        throwImpulseScale: 0,
        springStiffness: Math.round(Math.min(240, Math.max(90, massKg * 2.4))),
        springDamping: Math.round(Math.min(48, Math.max(18, massKg * 0.55))),
        allowedSurfaces: ['floor'],
        defaultPlacementSurface: 'floor',
        snapTargets: floorTargets,
        subPartInteractionEnabled: true,
        summaryLabel: `Floor-Slide Placement (${massKg.toFixed(1)} kg) · Drag across XZ Floor & Rotate`,
        spatialHandoffReady: true,
      };
    }
  }

  // Tier 2: Two-Hand Carry Props (6 kg – 25 kg or Rifles / Extinguishers / Two-Hand Tools)
  const isTwoHandWeaponOrTool =
    cid.startsWith('wpn_') ||
    cid.includes('rifle') ||
    cid.includes('extinguisher') ||
    cid.includes('engine') ||
    cid.includes('rotor') ||
    cid.includes('winch');

  if (massKg >= 6 || (isTwoHandWeaponOrTool && massKg >= 2.2)) {
    const canThrow = massKg <= 12;
    return {
      schema: 'ELYSIUM_INTERACTION_CONTRACT_v1.0',
      grabMode: 'pickup_two_hand',
      mouseDragBehavior: 'two_hand_damped_carry',
      vrGripMode: 'two_hand_stabilized',
      vrGripAnchorIds: handAnchors,
      throwable: canThrow,
      throwImpulseScale: canThrow ? Number((0.65 / Math.sqrt(Math.max(1, massKg / 3))).toFixed(2)) : 0,
      springStiffness: Math.round(Math.min(180, Math.max(65, 130 - massKg * 2))),
      springDamping: Math.round(Math.min(28, Math.max(12, 14 + massKg * 0.6))),
      allowedSurfaces: ['tabletop', 'floor', 'socket'],
      defaultPlacementSurface: 'tabletop',
      snapTargets,
      subPartInteractionEnabled: true,
      summaryLabel: `Two-Hand Grabbable (${massKg.toFixed(1)} kg) · Damped Carry + Live Controls`,
      spatialHandoffReady: true,
    };
  }

  // Tier 1: Light Handheld / Everyday Objects (< 6 kg) -> 1-Hand Pickup, Socket-Snap & Throwable
  const wallFrame = isMountedWallAsset(cid, nameLower);
  return {
    schema: 'ELYSIUM_INTERACTION_CONTRACT_v1.0',
    grabMode: 'pickup_one_hand',
    mouseDragBehavior: 'physics_spring_hold',
    vrGripMode: 'one_hand_socket',
    vrGripAnchorIds: handAnchors,
    throwable: true,
    throwImpulseScale: Number(Math.min(1.25, Math.max(0.45, 1.05 - massKg * 0.08)).toFixed(2)),
    springStiffness: Math.round(Math.max(45, 95 - massKg * 6)),
    springDamping: Math.round(Math.max(8, 12 + massKg * 1.1)),
    allowedSurfaces: wallFrame ? ['wall_mount', 'tabletop', 'floor'] : ['tabletop', 'floor', 'socket'],
    defaultPlacementSurface: wallFrame ? 'wall_mount' : 'tabletop',
    snapTargets,
    subPartInteractionEnabled: true,
    summaryLabel: `1-Hand Grabbable (${massKg < 1 ? `${Math.round(massKg * 1000)}g` : `${massKg.toFixed(1)} kg`}) · Free Drag, Socket-Snap & VR Grip`,
    spatialHandoffReady: true,
  };
}

/**
 * Pure deterministic Spatial Bubble placement solver.
 * Clamps dragged coordinates cleanly to the spatial bubble arena radius and snaps onto
 * either the elevated bubble workbench tabletop (for handheld/tabletop-allowed props) or the floor plane.
 */
export function computeSpatialPlacementPose(
  hitX: number,
  hitZ: number,
  yawRad: number,
  contract: ElysiumInteractionContract,
  maxRadiusM = 6.5,
  tableSurface: SpatialTableSurfaceBox | null = DEFAULT_BUBBLE_TABLE_SURFACE,
): SpatialPlacementPose {
  const safeX = Number.isFinite(hitX) ? hitX : 0;
  const safeZ = Number.isFinite(hitZ) ? hitZ : 0;
  const dist = Math.hypot(safeX, safeZ);
  let x = safeX;
  let z = safeZ;
  if (dist > maxRadiusM && dist > 1e-6) {
    const scale = maxRadiusM / dist;
    x *= scale;
    z *= scale;
  }

  let y = 0;
  let surfaceKind: SpatialSurfaceKind = 'floor';
  let surfaceLabel = 'Spatial Bubble Floor';

  const allowsTable = contract.allowedSurfaces.includes('tabletop');
  if (
    allowsTable &&
    tableSurface &&
    Math.abs(x - tableSurface.centerX) <= tableSurface.halfW &&
    Math.abs(z - tableSurface.centerZ) <= tableSurface.halfD
  ) {
    y = tableSurface.topY;
    surfaceKind = 'tabletop';
    surfaceLabel = tableSurface.label;
  }

  // Normalize yaw cleanly into [-180, 180)
  const twoPi = Math.PI * 2;
  let normYaw = ((yawRad % twoPi) + twoPi) % twoPi;
  if (normYaw > Math.PI) normYaw -= twoPi;
  const yawDeg = Math.round((normYaw * 180) / Math.PI);

  return {
    positionM: [Number(x.toFixed(3)), Number(y.toFixed(3)), Number(z.toFixed(3))],
    rotationYawRad: Number(normYaw.toFixed(4)),
    yawDeg,
    surfaceKind,
    surfaceLabel,
  };
}

export function buildSpatialHandoffPayload(params: {
  recipe: ProceduralRecipe;
  placement: SpatialPlacementPose;
  interactionContract: ElysiumInteractionContract;
  consumableLifespans?: AssetLifespanProfile;
  simulationData?: AssetSimulationProfile;
  horticultureData?: PlantHorticultureProfile | null;
}): ElysiumSpatialHandoffPayload {
  const assetKey =
    params.recipe.family === 'custom_asset'
      ? `custom:${params.recipe.customAssetId ?? 'default'}`
      : `family:${params.recipe.family}`;

  return {
    schema: 'ELYSIUM_SPATIAL_HANDOFF_v1.0',
    timestampIso: new Date().toISOString(),
    assetKey,
    assetName: params.recipe.name,
    placement: params.placement,
    interactionContract: params.interactionContract,
    recipe: params.recipe,
    ...(params.consumableLifespans ? { consumableLifespans: params.consumableLifespans } : {}),
    ...(params.simulationData ? { simulationData: params.simulationData } : {}),
    ...(params.horticultureData ? { horticultureData: params.horticultureData } : {}),
  };
}

/**
 * Emits a clean placement handoff payload to both:
 *   1. Host ELYSIUM game iframe parent via `window.parent.postMessage`
 *   2. Local DOM listeners via `window.dispatchEvent(new CustomEvent('elysium:place-asset'))`
 */
export function dispatchSpatialHandoffEvent(payload: ElysiumSpatialHandoffPayload): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('elysium:place-asset', { detail: payload }));
  } catch {
    // Ignore custom event errors in restricted environments
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'elysium:place-asset', payload }, '*');
    }
  } catch {
    // Ignore cross-origin postMessage restrictions
  }
}
