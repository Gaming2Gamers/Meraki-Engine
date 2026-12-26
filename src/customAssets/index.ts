import { cloneRecipe, ProceduralRecipe } from '../types/recipe';
import { AERO_REAR_BUMPER_CUSTOM_ASSET } from './aeroRearBumper';
import { BIG_BRAKE_KIT_CUSTOM_ASSET } from './bigBrakeKit';
import { BODY_SHELL_PANELS_CUSTOM_ASSET } from './bodyShellPanels';
import { CHASSIS_FRAME_CUSTOM_ASSET } from './chassisFrame';
import { CRATE_ENGINE_CUSTOM_ASSET } from './crateEngine';
import { EXHAUST_HEADERS_CUSTOM_ASSET } from './exhaustHeaders';
import { FORCED_INDUCTION_PLUMBING_CUSTOM_ASSET } from './forcedInductionPlumbing';
import { FUEL_POWER_PACK_CUSTOM_ASSET } from './fuelPowerPack';
import { HUB_UPRIGHT_CUSTOM_ASSET } from './hubUpright';
import { LIGHTING_WINDSHIELD_CUSTOM_ASSET } from './lightingWindshield';
import { LOCKING_DIFF_AXLE_CUSTOM_ASSET } from './lockingDiffAxle';
import { OFFROAD_TRIM_KIT_CUSTOM_ASSET } from './offroadTrimKit';
import { RACE_DASHBOARD_CUSTOM_ASSET } from './raceDashboard';
import { RACING_RADIATOR_CUSTOM_ASSET } from './racingRadiator';
import { RACING_SEAT_CUSTOM_ASSET } from './racingSeat';
import { STEERING_COCKPIT_CUSTOM_ASSET } from './steeringCockpit';
import { STEERING_RACK_CUSTOM_ASSET } from './steeringRack';
import { STINGER_BUMPER_CUSTOM_ASSET } from './stingerBumper';
import { SUSPENSION_CORNER_CUSTOM_ASSET } from './suspensionCorner';
import { EXCAVATOR_BOOM_BUCKET_CUSTOM_ASSET } from './excavatorBoomBucket';
import { EXCAVATOR_COMPLETE_V8_CUSTOM_ASSET } from './excavatorCompleteV8';
import { EXCAVATOR_TRACK_DRIVE_CUSTOM_ASSET } from './excavatorTrackDrive';
import { TRACTOR_COMPLETE_V8_CUSTOM_ASSET } from './tractorCompleteV8';
import { TRACTOR_FEL_LOADER_CUSTOM_ASSET } from './tractorFelLoader';
import { TRACTOR_THREE_POINT_PTO_CUSTOM_ASSET } from './tractorThreePointPto';
import { TIRE_WHEEL_CUSTOM_ASSET } from './tireWheel';
import { TRANSMISSION_DRIVETRAIN_CUSTOM_ASSET } from './transmissionDrivetrain';
import { UNDERBODY_ARMOR_SWAY_CUSTOM_ASSET } from './underbodyArmorSway';
import { VEHICLE_COMPLETE_V8_CUSTOM_ASSET } from './vehicleCompleteV8';
import { KEYTAR_SYNTH_COMPLETE_CUSTOM_ASSET } from './keytarComplete';
import {
  KEYTAR_KEYBED_DECK_CUSTOM_ASSET,
  KEYTAR_NECK_RIBBON_CUSTOM_ASSET,
} from './keytarKeybedDeck';
import { RADIO_TOWER_COMPLETE_CUSTOM_ASSET } from './towerComplete';
import {
  TOWER_BTS_COMPOUND_CUSTOM_ASSET,
  TOWER_RF_ARRAY_CUSTOM_ASSET,
} from './towerAntennasCompound';
import { LIGHTHOUSE_COMPLETE_CUSTOM_ASSET } from './lighthouseComplete';
import {
  LIGHTHOUSE_FRESNEL_LANTERN_CUSTOM_ASSET,
  LIGHTHOUSE_SPIRAL_STAIR_CUSTOM_ASSET,
} from './lighthouseOpticsStairs';
import { HERITAGE_OVEN_COMPLETE_CUSTOM_ASSET } from './ovenComplete';
import {
  HOLIDAY_PIES_SIDES_CUSTOM_ASSET,
  HOLIDAY_ROAST_TURKEY_CUSTOM_ASSET,
} from './ovenFeastDishes';
import { VTOL_AIRCRAFT_COMPLETE_CUSTOM_ASSET } from './vtolComplete';
import {
  VTOL_FUSELAGE_COCKPIT_CUSTOM_ASSET,
  VTOL_WING_EMPENNAGE_CUSTOM_ASSET,
} from './vtolFuselageWing';
import {
  VTOL_LANDING_GEAR_CUSTOM_ASSET,
  VTOL_TILT_NACELLE_CUSTOM_ASSET,
} from './vtolNacelleGear';
import {
  VTOL_MISSION_POD_CUSTOM_ASSET,
  VTOL_TURBINE_CORE_CUSTOM_ASSET,
} from './vtolCoreMission';
import { HELICOPTER_COMPLETE_CUSTOM_ASSET } from './heliComplete';
import { HELI_ROTOR_SWASHPLATE_CUSTOM_ASSET } from './heliRotorSwashplate';
import { HELI_TAIL_ANTITORQUE_CUSTOM_ASSET } from './heliTailAntiTorque';
import {
  HELI_CABIN_FUSELAGE_CUSTOM_ASSET,
  HELI_SKIDS_MISSION_CUSTOM_ASSET,
} from './heliFuselageSkids';
import { MOTORCYCLE_COMPLETE_CUSTOM_ASSET } from './motoComplete';
import {
  MOTO_USD_FORK_CUSTOM_ASSET,
  MOTO_WHEEL_BRAKE_CUSTOM_ASSET,
} from './motoFrontForkWheel';
import {
  MOTO_CHASSIS_POWERTRAIN_CUSTOM_ASSET,
  MOTO_FAIRING_ERGO_CUSTOM_ASSET,
} from './motoFrameEngine';
import { TORII_SHRINE_COMPLETE_CUSTOM_ASSET } from './toriiComplete';
import {
  TORII_GUARDIANS_LANTERN_CUSTOM_ASSET,
  TORII_SHIMENAWA_SUZU_CUSTOM_ASSET,
} from './toriiSacredGuardians';
import { STAIRCASE_COMPLETE_CUSTOM_ASSET } from './stairComplete';
import {
  STAIR_BALUSTRADE_NEWEL_CUSTOM_ASSET,
  STAIR_TRICK_MECHANISM_CUSTOM_ASSET,
} from './stairMechanisms';
import { LUMINAIRE_COMPLETE_CUSTOM_ASSET } from './luminaComplete';
import {
  LUMINA_LANTERN_DIMMER_CUSTOM_ASSET,
  LUMINA_RECESSED_PUCK_CUSTOM_ASSET,
} from './luminaOpticsSwitch';
import { ELEVATOR_COMPLETE_CUSTOM_ASSET } from './elevatorComplete';
import {
  ELEVATOR_COP_CONSOLE_CUSTOM_ASSET,
  ELEVATOR_SLING_SHEAVE_CUSTOM_ASSET,
} from './elevatorDoorsCop';
import { TREX_COMPLETE_CUSTOM_ASSET } from './trexComplete';
import { TREX_SKULL_JAW_CUSTOM_ASSET } from './trexSkullJaw';
import { TREX_HINDLIMB_TALON_CUSTOM_ASSET } from './trexLimbsTail';
import { BRACHIOSAURUS_COMPLETE_CUSTOM_ASSET } from './brachioComplete';
import { BRACHIO_HEAD_NECK_CUSTOM_ASSET } from './brachioHeadNeck';
import { BRACHIO_COLUMNAR_LEG_CUSTOM_ASSET } from './brachioLegsTail';
import { FLOWER_PLANTER_COMPLETE_CUSTOM_ASSET } from './flowerPlanterComplete';
import { PLANTER_VESSEL_SUBPART } from './planterVessel';
import { PLANTER_BOTANICAL_BOUQUET_SUBPART } from './planterBotany';
import {
  KEYPAD_LOCK_COMPLETE_CUSTOM_ASSET,
  KEYPAD_SOLENOID_SUBPART,
} from './keypadLockComplete';
import {
  APPLE_HARVEST_CRATE_SUBPART,
  APPLE_TREE_COMPLETE_CUSTOM_ASSET,
} from './appleTreeComplete';
import {
  VEGETABLE_ASSET_IDS,
  VEGETABLE_CUSTOM_ASSETS,
} from './vegetables/vegetableCatalog';
import {
  SEATING_ASSET_IDS,
  SEATING_CUSTOM_ASSETS,
} from './seating/seatingCatalog';
import {
  TABLE_ASSET_IDS,
  TABLE_CUSTOM_ASSETS,
} from './tables/tableCatalog';
import {
  FRUIT_ASSET_IDS,
  FRUIT_CUSTOM_ASSETS,
} from './fruits/fruitCatalog';
import {
  VEHICLE_CONTROL_ASSET_IDS,
  VEHICLE_CONTROL_CUSTOM_ASSETS,
} from './vehicleControls/controlCatalog';
import {
  PHOTO_FRAME_ASSET_IDS,
  PHOTO_FRAME_CUSTOM_ASSETS,
} from './photoFrames/frameCatalog';
import {
  WEAPON_CUSTOM_ASSETS,
  WEAPON_MAIN_ASSET_IDS,
} from './weapons/weaponCatalog';
import {
  ENGINE_CUTAWAY_ASSET_IDS,
  ENGINE_CUTAWAY_CUSTOM_ASSETS,
} from './engines/engineCatalog';
import { BOEING_747_CUSTOM_ASSET } from './aircraft/b747Catalog';
import {
  EMERGENCY_ASSET_IDS,
  EMERGENCY_CUSTOM_ASSETS,
} from './emergency/emergencyCatalog';
import { COUNTERTOP_TOASTER_CUSTOM_ASSET } from './appliances/toasterCatalog';
import { BACKYARD_BBQ_CUSTOM_ASSET } from './appliances/bbqCatalog';
import {
  FOOD_BAKERY_ASSET_IDS,
  FOOD_BAKERY_CUSTOM_ASSETS,
} from './food/breadCatalog';
import {
  CULINARY_DISH_ASSET_IDS,
  CULINARY_DISH_CUSTOM_ASSETS,
} from './food/culinaryDishesCatalog';
import {
  ARTISAN_PIZZA_CUSTOM_ASSET,
  PIZZA_MAIN_ASSET_ID,
  PIZZA_SUBPART_CUSTOM_ASSETS,
} from './food/pizzaCatalog';
import { LIVESTOCK_COW_CUSTOM_ASSET } from './livestock/cowCatalog';
import { LIVESTOCK_HORSE_CUSTOM_ASSET } from './livestock/horseCatalog';
import { PCB_BOARD_MAKER_CUSTOM_ASSET } from './electronics/pcbCatalog';
import { SERVICE_PANEL_200A_CUSTOM_ASSET } from './electrical/servicePanelCatalog';
import { CIRCUIT_BREAKER_CUSTOM_ASSET } from './electrical/circuitBreakerCatalog';
import { DESKTOP_PC_CUSTOM_ASSET } from './electronics/desktopPcCatalog';
import {
  MUSIC_INSTRUMENT_ASSET_IDS,
  MUSIC_INSTRUMENT_CUSTOM_ASSETS,
} from './music/instrumentCatalog';
import {
  MARITIME_FISHING_ASSET_IDS,
  MARITIME_FISHING_CUSTOM_ASSETS,
} from './maritime/maritimeCatalog';
import {
  HOUSEKEEPING_ASSET_IDS,
  HOUSEKEEPING_CUSTOM_ASSETS,
} from './housekeeping/housekeepingCatalog';
import {
  MEDICAL_ASSET_IDS,
  MEDICAL_CUSTOM_ASSETS,
} from './medical/medicalCatalog';
import { CALCULATOR_CUSTOM_ASSET } from './electronics/calculatorCatalog';
import {
  PRUSAMENT_SPOOL_CUSTOM_ASSET,
  PRUSA_MK4S_CUSTOM_ASSET,
} from './electronics/prusaMk4sCatalog';
import {
  GOLDEN_GP162_CHASSIS_CUSTOM_ASSET,
  GOLDEN_GP162_SUBPART_ASSETS,
} from './robotics/goldenGp162Catalog';
import {
  EXPANSION_ASSET_IDS,
  EXPANSION_CUSTOM_ASSETS,
} from './expansion/expansionCatalog';
import {
  TRAIN_LOCOMOTIVE_CUSTOM_ASSET,
  TRAIN_PASSENGER_COACH_CUSTOM_ASSET,
} from './rail/trainCatalog';
import { BRITISH_TIGER_CUSTOM_ASSETS } from './armor/britishTigerCatalog';
import {
  CONSTRUCTION_CUSTOM_ASSETS,
  CONSTRUCTION_MAIN_ASSET_IDS,
  CONSTRUCTION_SUBPART_PARENT_MAP,
} from './construction/constructionCatalog';
import { CustomParametricAssetDefinition } from './types';

export const MAIN_CUSTOM_ASSET_IDS = [
  'vehicle_complete_v8',
  'tractor_complete_v8',
  'excavator_complete_v8',
  'vtol_aircraft_v2',
  'helicopter_complete_v2',
  'motorcycle_complete_v2',
  'keytar_synth_v2',
  'radio_tower_v2',
  'lighthouse_beacon_v2',
  'heritage_oven_feast_v2',
  'torii_shrine_v2',
  'staircase_system_v2',
  'luminaire_fixture_v2',
  'elevator_hoistway_v2',
  'trex_creature_v2',
  'brachiosaurus_creature_v2',
  'flower_planter_v2',
  'keypad_lock_v2',
  'apple_tree_v2',
  ...SEATING_ASSET_IDS,
  ...TABLE_ASSET_IDS,
  ...VEGETABLE_ASSET_IDS,
  ...FRUIT_ASSET_IDS,
  ...VEHICLE_CONTROL_ASSET_IDS,
  ...PHOTO_FRAME_ASSET_IDS,
  ...WEAPON_MAIN_ASSET_IDS,
  ...ENGINE_CUTAWAY_ASSET_IDS,
  'aircraft_boeing_747',
  ...EMERGENCY_ASSET_IDS,
  'appliance_toaster_v1',
  'appliance_bbq_grill_v1',
  ...FOOD_BAKERY_ASSET_IDS,
  ...CULINARY_DISH_ASSET_IDS,
  PIZZA_MAIN_ASSET_ID,
  'livestock_cow_v1',
  'livestock_horse_v1',
  'pcb_board_maker_v1',
  'elec_service_panel_200a_v1',
  'elec_circuit_breaker_v1',
  'pc_desktop_tower_v1',
  'elec_calculator_v1',
  'maker_prusa_mk4s_v1',
  'maker_prusament_spool_v1',
  'robo_golden_gp162_chassis_v1',
  ...MUSIC_INSTRUMENT_ASSET_IDS,
  ...MARITIME_FISHING_ASSET_IDS,
  ...HOUSEKEEPING_ASSET_IDS,
  ...MEDICAL_ASSET_IDS,
  ...EXPANSION_ASSET_IDS,
  'train_locomotive_express_v1',
  'tank_tiger_british_v1',
  ...CONSTRUCTION_MAIN_ASSET_IDS,
] as const;

export type MainCustomAssetId = (typeof MAIN_CUSTOM_ASSET_IDS)[number];

/**
 * Maps every standalone mechanical/architectural sub-assembly to its parent Main Object
 * so the Object Selector and Library Drawer organize parts cleanly under their parent object.
 */
export const CUSTOM_ASSET_PARENT_MAP: Record<string, MainCustomAssetId> = {
  // Off-Road Vehicle Rig sub-parts (22 parts across Batches 1-7)
  tire_wheel: 'vehicle_complete_v8',
  hub_upright: 'vehicle_complete_v8',
  chassis_frame: 'vehicle_complete_v8',
  suspension_corner: 'vehicle_complete_v8',
  steering_rack: 'vehicle_complete_v8',
  big_brake_kit: 'vehicle_complete_v8',
  locking_diff_axle: 'vehicle_complete_v8',
  crate_engine: 'vehicle_complete_v8',
  exhaust_headers: 'vehicle_complete_v8',
  racing_radiator: 'vehicle_complete_v8',
  racing_seat: 'vehicle_complete_v8',
  steering_cockpit: 'vehicle_complete_v8',
  stinger_bumper: 'vehicle_complete_v8',
  transmission_drivetrain: 'vehicle_complete_v8',
  fuel_power_pack: 'vehicle_complete_v8',
  forced_induction_plumbing: 'vehicle_complete_v8',
  underbody_armor_sway: 'vehicle_complete_v8',
  race_dashboard: 'vehicle_complete_v8',
  lighting_windshield: 'vehicle_complete_v8',
  body_shell_panels: 'vehicle_complete_v8',
  aero_rear_bumper: 'vehicle_complete_v8',
  offroad_trim_kit: 'vehicle_complete_v8',
  // Utility Tractor v8 sub-parts (2 parts)
  tractor_fel_loader: 'tractor_complete_v8',
  tractor_3pt_pto: 'tractor_complete_v8',
  // Tracked Excavator v8 sub-parts (2 parts)
  excavator_track_drive: 'excavator_complete_v8',
  excavator_boom_bucket: 'excavator_complete_v8',
  // Cyber-Blade Keytar Synth sub-parts (2 parts)
  keytar_keybed_deck: 'keytar_synth_v2',
  keytar_neck_ribbon: 'keytar_synth_v2',
  // 5G Radio & Cell Tower sub-parts (2 parts)
  tower_rf_array: 'radio_tower_v2',
  tower_bts_compound: 'radio_tower_v2',
  // Maritime Lighthouse sub-parts (2 parts)
  lighthouse_fresnel_lantern: 'lighthouse_beacon_v2',
  lighthouse_spiral_stair: 'lighthouse_beacon_v2',
  // Heritage Gas Range & Holiday Feast sub-parts (2 parts)
  holiday_roast_turkey: 'heritage_oven_feast_v2',
  holiday_pies_sides: 'heritage_oven_feast_v2',
  // Parametric VTOL Aircraft sub-parts (6 parts)
  vtol_fuselage_cockpit: 'vtol_aircraft_v2',
  vtol_wing_empennage: 'vtol_aircraft_v2',
  vtol_tilt_nacelle: 'vtol_aircraft_v2',
  vtol_landing_gear: 'vtol_aircraft_v2',
  vtol_turbine_core: 'vtol_aircraft_v2',
  vtol_mission_pod: 'vtol_aircraft_v2',
  // Parametric Helicopter sub-parts (4 parts)
  heli_rotor_swashplate: 'helicopter_complete_v2',
  heli_tail_antitorque: 'helicopter_complete_v2',
  heli_cabin_fuselage: 'helicopter_complete_v2',
  heli_skids_mission: 'helicopter_complete_v2',
  // Parametric Motorcycle sub-parts (4 parts)
  moto_wheel_brake: 'motorcycle_complete_v2',
  moto_usd_fork: 'motorcycle_complete_v2',
  moto_chassis_powertrain: 'motorcycle_complete_v2',
  moto_fairing_ergo: 'motorcycle_complete_v2',
  // Shinto Torii Shrine sub-parts (2 parts)
  torii_shimenawa_suzu: 'torii_shrine_v2',
  torii_guardians_lantern: 'torii_shrine_v2',
  // Parametric Stair & Spiral sub-parts (2 parts)
  stair_trick_mechanism: 'staircase_system_v2',
  stair_balustrade_newel: 'staircase_system_v2',
  // Parametric Luminaire & Post sub-parts (2 parts)
  lumina_recessed_puck: 'luminaire_fixture_v2',
  lumina_lantern_dimmer: 'luminaire_fixture_v2',
  // Parametric Elevator & Sling sub-parts (2 parts)
  elevator_cop_console: 'elevator_hoistway_v2',
  elevator_sling_sheave: 'elevator_hoistway_v2',
  // Procedural T-Rex sub-parts (2 parts)
  trex_skull_jaw: 'trex_creature_v2',
  trex_hindlimb_talon: 'trex_creature_v2',
  // Procedural Brachiosaurus sub-parts (2 parts)
  brachio_head_neck: 'brachiosaurus_creature_v2',
  brachio_columnar_leg: 'brachiosaurus_creature_v2',
  // Procedural Flower Planter sub-parts (2 parts)
  planter_vessel_pot: 'flower_planter_v2',
  planter_botanical_bouquet: 'flower_planter_v2',
  // Smart Keypad Lock sub-parts (1 part)
  keypad_deadbolt_solenoid: 'keypad_lock_v2',
  // Orchard Apple Tree sub-parts (1 part)
  apple_harvest_crate: 'apple_tree_v2',
  // Weapons & Sanctuary Armory modular attachment kit sub-parts (2 parts)
  wpn_firearm_attachment_kit: 'wpn_scar_tactical',
  wpn_sanctuary_attachment_kit: 'wpn_astral_kintsugi_staff',
  // Golden Technologies GP161/GP162 Power Chair & 24V Robotic Chassis sub-parts (5 parts)
  gp162_rear_drivetrain: 'robo_golden_gp162_chassis_v1',
  gp162_front_frame_basket: 'robo_golden_gp162_chassis_v1',
  gp162_battery_charger_pack: 'robo_golden_gp162_chassis_v1',
  gp162_nvr2_joystick_pod: 'robo_golden_gp162_chassis_v1',
  gp162_stadium_seat_rigging: 'robo_golden_gp162_chassis_v1',
  // Artisan Pizza & Farm-to-Zaa Process Studio sub-parts (2 parts)
  pizza_cow_cheese_vat: 'food_artisan_pizza_v1',
  pizza_tomato_sauce_mill: 'food_artisan_pizza_v1',
  // Express Train & Locomotive modular rail sub-part
  train_passenger_coach_v1: 'train_locomotive_express_v1',
  // Tiger I, Built in Britain ("DAUNTLESS") modular armor sub-parts (4 parts)
  tank_qf17pdr_turret_v1: 'tank_tiger_british_v1',
  tank_rr_meteor_v12_v1: 'tank_tiger_british_v1',
  tank_christie_running_gear_v1: 'tank_tiger_british_v1',
  tank_17pdr_ammo_rack_v1: 'tank_tiger_british_v1',
  // Construction & Home Depot Modular Stick-Built House Kit sub-parts (4 parts)
  ...CONSTRUCTION_SUBPART_PARENT_MAP,
};

const RAW_CUSTOM_PARAMETRIC_ASSETS: CustomParametricAssetDefinition[] = [
  // Main Assembled Hero Objects (16)
  VEHICLE_COMPLETE_V8_CUSTOM_ASSET,
  TRACTOR_COMPLETE_V8_CUSTOM_ASSET,
  EXCAVATOR_COMPLETE_V8_CUSTOM_ASSET,
  VTOL_AIRCRAFT_COMPLETE_CUSTOM_ASSET,
  HELICOPTER_COMPLETE_CUSTOM_ASSET,
  MOTORCYCLE_COMPLETE_CUSTOM_ASSET,
  KEYTAR_SYNTH_COMPLETE_CUSTOM_ASSET,
  RADIO_TOWER_COMPLETE_CUSTOM_ASSET,
  LIGHTHOUSE_COMPLETE_CUSTOM_ASSET,
  HERITAGE_OVEN_COMPLETE_CUSTOM_ASSET,
  TORII_SHRINE_COMPLETE_CUSTOM_ASSET,
  STAIRCASE_COMPLETE_CUSTOM_ASSET,
  LUMINAIRE_COMPLETE_CUSTOM_ASSET,
  ELEVATOR_COMPLETE_CUSTOM_ASSET,
  TREX_COMPLETE_CUSTOM_ASSET,
  BRACHIOSAURUS_COMPLETE_CUSTOM_ASSET,
  FLOWER_PLANTER_COMPLETE_CUSTOM_ASSET,
  KEYPAD_LOCK_COMPLETE_CUSTOM_ASSET,
  APPLE_TREE_COMPLETE_CUSTOM_ASSET,
  // Procedural Seating & Furniture Studio (16 Main Objects)
  ...SEATING_CUSTOM_ASSETS,
  // Procedural Tables & Surfaces Studio (16 Main Objects)
  ...TABLE_CUSTOM_ASSETS,
  // Complete Procedural Vegetable Atlas (47 Main Objects)
  ...VEGETABLE_CUSTOM_ASSETS,
  // Complete Procedural Living Fruits Atlas (38 Main Objects)
  ...FRUIT_CUSTOM_ASSETS,
  // Interactive Vehicle Controls, Switches, Knobs, Shifters & Buttons (16 Main Objects)
  ...VEHICLE_CONTROL_CUSTOM_ASSETS,
  // Procedural Art & Household Photo Frames Studio (8 Main Objects)
  ...PHOTO_FRAME_CUSTOM_ASSETS,
  // Firearms, Energy/Heavy Guns & Sanctuary Armory Weapons Studio (14 Main Objects + 2 Kit Sub-Parts)
  ...WEAPON_CUSTOM_ASSETS,
  // Cutaway Mechanical Engines & Turbofan Powertrains (4 Main Objects)
  ...ENGINE_CUTAWAY_CUSTOM_ASSETS,
  // Commercial Widebody Aerospace (Boeing 747-400 Jumbo Jet)
  BOEING_747_CUSTOM_ASSET,
  // Flagship Life-Saving & Emergency Response Kit (4 Main Objects)
  ...EMERGENCY_CUSTOM_ASSETS,
  // Kitchen Countertop Appliances (Bread-Compatible Pop-Up Toaster) & Outdoor Backyard BBQ Grill & Smoker
  COUNTERTOP_TOASTER_CUSTOM_ASSET,
  BACKYARD_BBQ_CUSTOM_ASSET,
  // Food & Bakery Studio (Bread Slice & Toast, Artisan Loaf & Board, Kettle-Boiled Bagel + 5 Fruit & Veggie Dishes)
  ...FOOD_BAKERY_CUSTOM_ASSETS,
  ...CULINARY_DISH_CUSTOM_ASSETS,
  ARTISAN_PIZZA_CUSTOM_ASSET,
  // Livestock & Ranch Studio (Rideable Pasture Cow + 8-Zone Primal Cuts Chart, Articulated Riding Horse)
  LIVESTOCK_COW_CUSTOM_ASSET,
  LIVESTOCK_HORSE_CUSTOM_ASSET,
  // Computer Engineer — Procedural PCB & Circuit Board Maker
  PCB_BOARD_MAKER_CUSTOM_ASSET,
  // Electrician — 200A Split-Phase Residential Service Panel & Thermal-Magnetic Circuit Breaker
  SERVICE_PANEL_200A_CUSTOM_ASSET,
  CIRCUIT_BREAKER_CUSTOM_ASSET,
  DESKTOP_PC_CUSTOM_ASSET,
  CALCULATOR_CUSTOM_ASSET,
  PRUSA_MK4S_CUSTOM_ASSET,
  PRUSAMENT_SPOOL_CUSTOM_ASSET,
  GOLDEN_GP162_CHASSIS_CUSTOM_ASSET,
  // Musician Studio — 5 Upgraded User Instruments + 3 Bonus Instruments
  ...MUSIC_INSTRUMENT_CUSTOM_ASSETS,
  // Boats & Fishing Studio — Wooden Skiff / Bass Boat / Sloop, Trophy Fish, Fishing Pole & Reel
  ...MARITIME_FISHING_CUSTOM_ASSETS,
  // Housekeeping & Cleaning Studio — Vacuums, Mop & Bucket, Broom & Dustpan, Iron & Board, Caddy, Trash & Hamper
  ...HOUSEKEEPING_CUSTOM_ASSETS,
  // Medical & Healthcare Studio — Hospital Bed, Wheelchair/Crutches, Dentist Chair/Mirror, IV Drip, Stethoscope, BP/Thermometers, First Aid/Bandages, Syringe/Vial, Pharmacy/PPE, X-Ray & Snellen Chart
  ...MEDICAL_CUSTOM_ASSETS,
  // Studio Multi-Domain Expansion — Barista 9-Bar Espresso Machine, SAR/4K Quadcopter Drone, Smart Front-Load Washer-Dryer, 20V Brushless Drill, 1536Wh LiFePO4 Solar Power Station & Tabletop D20 Dice Tower
  ...EXPANSION_CUSTOM_ASSETS,
  // Off-Road Vehicle Sub-Parts (Batches 1-7)
  TIRE_WHEEL_CUSTOM_ASSET,
  HUB_UPRIGHT_CUSTOM_ASSET,
  CHASSIS_FRAME_CUSTOM_ASSET,
  SUSPENSION_CORNER_CUSTOM_ASSET,
  STEERING_RACK_CUSTOM_ASSET,
  BIG_BRAKE_KIT_CUSTOM_ASSET,
  LOCKING_DIFF_AXLE_CUSTOM_ASSET,
  CRATE_ENGINE_CUSTOM_ASSET,
  EXHAUST_HEADERS_CUSTOM_ASSET,
  RACING_RADIATOR_CUSTOM_ASSET,
  RACING_SEAT_CUSTOM_ASSET,
  STEERING_COCKPIT_CUSTOM_ASSET,
  STINGER_BUMPER_CUSTOM_ASSET,
  TRANSMISSION_DRIVETRAIN_CUSTOM_ASSET,
  FUEL_POWER_PACK_CUSTOM_ASSET,
  FORCED_INDUCTION_PLUMBING_CUSTOM_ASSET,
  UNDERBODY_ARMOR_SWAY_CUSTOM_ASSET,
  RACE_DASHBOARD_CUSTOM_ASSET,
  LIGHTING_WINDSHIELD_CUSTOM_ASSET,
  BODY_SHELL_PANELS_CUSTOM_ASSET,
  AERO_REAR_BUMPER_CUSTOM_ASSET,
  OFFROAD_TRIM_KIT_CUSTOM_ASSET,
  // Heavy Equipment Sub-Parts
  TRACTOR_FEL_LOADER_CUSTOM_ASSET,
  TRACTOR_THREE_POINT_PTO_CUSTOM_ASSET,
  EXCAVATOR_TRACK_DRIVE_CUSTOM_ASSET,
  EXCAVATOR_BOOM_BUCKET_CUSTOM_ASSET,
  // Keytar Synth Sub-Parts
  KEYTAR_KEYBED_DECK_CUSTOM_ASSET,
  KEYTAR_NECK_RIBBON_CUSTOM_ASSET,
  // Radio Tower Sub-Parts
  TOWER_RF_ARRAY_CUSTOM_ASSET,
  TOWER_BTS_COMPOUND_CUSTOM_ASSET,
  // Maritime Lighthouse Sub-Parts
  LIGHTHOUSE_FRESNEL_LANTERN_CUSTOM_ASSET,
  LIGHTHOUSE_SPIRAL_STAIR_CUSTOM_ASSET,
  // Heritage Range & Holiday Feast Sub-Parts
  HOLIDAY_ROAST_TURKEY_CUSTOM_ASSET,
  HOLIDAY_PIES_SIDES_CUSTOM_ASSET,
  // Parametric VTOL Aircraft Sub-Parts (6 parts)
  VTOL_FUSELAGE_COCKPIT_CUSTOM_ASSET,
  VTOL_WING_EMPENNAGE_CUSTOM_ASSET,
  VTOL_TILT_NACELLE_CUSTOM_ASSET,
  VTOL_LANDING_GEAR_CUSTOM_ASSET,
  VTOL_TURBINE_CORE_CUSTOM_ASSET,
  VTOL_MISSION_POD_CUSTOM_ASSET,
  // Parametric Helicopter Sub-Parts (4 parts)
  HELI_ROTOR_SWASHPLATE_CUSTOM_ASSET,
  HELI_TAIL_ANTITORQUE_CUSTOM_ASSET,
  HELI_CABIN_FUSELAGE_CUSTOM_ASSET,
  HELI_SKIDS_MISSION_CUSTOM_ASSET,
  // Parametric Motorcycle Sub-Parts (4 parts)
  MOTO_WHEEL_BRAKE_CUSTOM_ASSET,
  MOTO_USD_FORK_CUSTOM_ASSET,
  MOTO_CHASSIS_POWERTRAIN_CUSTOM_ASSET,
  MOTO_FAIRING_ERGO_CUSTOM_ASSET,
  // Shinto Torii Shrine Sub-Parts (2 parts)
  TORII_SHIMENAWA_SUZU_CUSTOM_ASSET,
  TORII_GUARDIANS_LANTERN_CUSTOM_ASSET,
  // Parametric Stair & Spiral Sub-Parts (2 parts)
  STAIR_TRICK_MECHANISM_CUSTOM_ASSET,
  STAIR_BALUSTRADE_NEWEL_CUSTOM_ASSET,
  // Parametric Luminaire & Post Sub-Parts (2 parts)
  LUMINA_RECESSED_PUCK_CUSTOM_ASSET,
  LUMINA_LANTERN_DIMMER_CUSTOM_ASSET,
  // Parametric Elevator & Sling Sub-Parts (2 parts)
  ELEVATOR_COP_CONSOLE_CUSTOM_ASSET,
  ELEVATOR_SLING_SHEAVE_CUSTOM_ASSET,
  // Procedural T-Rex Sub-Parts (2 parts)
  TREX_SKULL_JAW_CUSTOM_ASSET,
  TREX_HINDLIMB_TALON_CUSTOM_ASSET,
  // Procedural Brachiosaurus Sub-Parts (2 parts)
  BRACHIO_HEAD_NECK_CUSTOM_ASSET,
  BRACHIO_COLUMNAR_LEG_CUSTOM_ASSET,
  // Procedural Flower Planter Sub-Parts (2 parts)
  PLANTER_VESSEL_SUBPART,
  PLANTER_BOTANICAL_BOUQUET_SUBPART,
  // Smart Keypad Lock & Orchard Apple Tree Sub-Parts
  KEYPAD_SOLENOID_SUBPART,
  APPLE_HARVEST_CRATE_SUBPART,
  // Golden GP161/GP162 Power Chair & 24V Robotic Chassis 5-Part Disassembly Sub-Parts
  ...GOLDEN_GP162_SUBPART_ASSETS,
  // Artisan Pizza & Farm-to-Zaa Process Studio Sub-Parts (Cow-to-Cheese Kettle & Tomato-to-Sauce Mill)
  ...PIZZA_SUBPART_CUSTOM_ASSETS,
  // Standard-Gauge Express Train & Locomotive + Modular Passenger Coach Sub-Part
  TRAIN_LOCOMOTIVE_CUSTOM_ASSET,
  TRAIN_PASSENGER_COACH_CUSTOM_ASSET,
  // Tiger I, Built in Britain ("DAUNTLESS") Heavy Tank + 4 Modular Sub-Parts
  ...BRITISH_TIGER_CUSTOM_ASSETS,
  // Construction & Home Depot (23 Main Assets + 4 Modular House Sub-Parts)
  ...CONSTRUCTION_CUSTOM_ASSETS,
];

export const CUSTOM_PARAMETRIC_ASSETS: CustomParametricAssetDefinition[] = RAW_CUSTOM_PARAMETRIC_ASSETS.map(
  (asset) => {
    const parentId = CUSTOM_ASSET_PARENT_MAP[asset.id];
    return {
      ...asset,
      isMainAssembly: !parentId,
      parentAssetId: parentId,
    };
  },
);

export function getCustomParametricAsset(id?: string): CustomParametricAssetDefinition {
  return (
    CUSTOM_PARAMETRIC_ASSETS.find((a) => a.id === id) ??
    CUSTOM_PARAMETRIC_ASSETS[0]
  );
}

export function getMainCustomAssets(): CustomParametricAssetDefinition[] {
  return CUSTOM_PARAMETRIC_ASSETS.filter((a) => a.isMainAssembly);
}

export function getSubPartsForMainAsset(mainAssetId: string): CustomParametricAssetDefinition[] {
  return CUSTOM_PARAMETRIC_ASSETS.filter((a) => a.parentAssetId === mainAssetId);
}

export function getParentMainAssetId(assetId?: string): string {
  if (!assetId) return MAIN_CUSTOM_ASSET_IDS[0];
  return CUSTOM_ASSET_PARENT_MAP[assetId] ?? assetId;
}

export function isMainCustomAsset(assetId?: string): boolean {
  if (!assetId) return false;
  return !CUSTOM_ASSET_PARENT_MAP[assetId];
}

export function getDefaultCustomAssetRecipe(assetId?: string): ProceduralRecipe {
  const def = getCustomParametricAsset(assetId);
  return cloneRecipe(def.presets[0].recipe);
}
