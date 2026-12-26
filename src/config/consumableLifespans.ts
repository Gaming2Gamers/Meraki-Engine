import { ProceduralRecipe } from '../types/recipe';

export type ConsumableKind =
  | 'shelf_life'
  | 'wear_part'
  | 'battery_fluid'
  | 'inspection'
  | 'care_cycle';

export interface ConsumablePartLifespan {
  id: string;
  partName: string;
  kind: ConsumableKind;
  averageLifespan: string;
  /** Approximate lower/upper duration in hours for game-engine spoilage, durability, or maintenance timers */
  minHours: number;
  maxHours: number;
  replacementCue: string;
  storageOrCareTip: string;
  /** Keywords used to match clicked 3D sub-parts in PartTeachingCallout */
  matchKeywords: string[];
}

export interface AssetLifespanProfile {
  summaryLabel: string;
  overallServiceLife: string;
  shortShelfTag: string;
  items: ConsumablePartLifespan[];
}

const DAY_H = 24;
const WEEK_H = 24 * 7;
const MONTH_H = 24 * 30;
const YEAR_H = 24 * 365;

const SOFT_BERRIES = new Set([
  'fruit_strawberry',
  'fruit_raspberry',
  'fruit_blackberry',
  'fruit_blueberry',
  'fruit_cherry',
  'fruit_fig',
  'fruit_mulberry',
]);

const HARD_LONG_FRUITS = new Set([
  'fruit_apple',
  'fruit_pear',
  'fruit_orange',
  'fruit_lemon',
  'fruit_lime',
  'fruit_grapefruit',
  'fruit_pomegranate',
  'fruit_coconut',
  'fruit_watermelon',
  'fruit_cantaloupe',
  'fruit_honeydew',
  'fruit_pineapple',
]);

const ROOT_AND_SQUASH_VEGS = new Set([
  'veg_potato',
  'veg_sweet_potato',
  'veg_carrot',
  'veg_beet',
  'veg_turnip',
  'veg_parsnip',
  'veg_radish',
  'veg_onion',
  'veg_garlic',
  'veg_shallot',
  'veg_pumpkin',
  'veg_butternut_squash',
  'veg_acorn_squash',
  'veg_ginger',
]);

const LEAFY_VEGS = new Set([
  'veg_lettuce',
  'veg_spinach',
  'veg_kale',
  'veg_cabbage',
  'veg_bok_choy',
  'veg_arugula',
  'veg_chard',
  'veg_celery',
  'veg_cilantro',
  'veg_parsley',
  'veg_basil',
  'veg_scallion',
  'veg_leek',
  'veg_asparagus',
]);

/**
 * Resolves real-world average lifespans, shelf lives, wear intervals, and maintenance schedules
 * for ANY procedural asset (all 266 items across Electronics, Kitchen, Produce, Livestock, Aviation, Engines,
 * Emergency, Furniture, Vehicles, Controls, Armory, and Core Families).
 */
export function getAssetLifespanProfile(
  recipe: Pick<ProceduralRecipe, 'family' | 'customAssetId' | 'name'>,
  categoryHint?: string,
): AssetLifespanProfile {
  const id = (recipe.customAssetId ?? '').toLowerCase();
  const nameL = recipe.name.toLowerCase();
  const catL = (categoryHint ?? '').toLowerCase();

  // --- 00A. INTERACTIVE DESK / SCIENTIFIC / PRINTING CALCULATOR ---
  if (id === 'elec_calculator_v1') {
    return {
      summaryLabel: 'Desk & Scientific Calculator Service Life',
      overallServiceLife: '10–20 years ABS body & CMOS ASIC',
      shortShelfTag: 'CR2032 cell 4–7 yrs · Paper roll ~150 receipts',
      items: [
        {
          id: 'calc_coin_cell',
          partName: 'CR2032 3V Lithium Backup Battery',
          kind: 'battery_fluid',
          averageLifespan: '4–7 years (solar-assisted)',
          minHours: 4 * YEAR_H,
          maxHours: 7 * YEAR_H,
          replacementCue: 'Dim LCD contrast under indoor lighting or memory registers resetting on power-off.',
          storageOrCareTip: 'Store face-up in ambient light so the amorphous solar strip carries daytime load.',
          matchKeywords: ['battery', 'cr2032', 'coin', 'cell', 'pcb'],
        },
        {
          id: 'calc_paper_roll',
          partName: '57mm Bond / Thermal Paper Tape Roll',
          kind: 'shelf_life',
          averageLifespan: '120–200 calculation sessions per roll',
          minHours: 30 * 24,
          maxHours: 180 * 24,
          replacementCue: 'Red end-of-roll warning stripe appears along the paper margin.',
          storageOrCareTip: 'Keep spare rolls dry and away from direct sunlight to prevent fading.',
          matchKeywords: ['paper', 'tape', 'roll', 'receipt'],
        },
        {
          id: 'calc_dome_mat',
          partName: 'Conductive Carbon Silicone Key Mat',
          kind: 'wear_part',
          averageLifespan: '1,000,000+ keystrokes (10+ yrs)',
          minHours: 10 * YEAR_H,
          maxHours: 20 * YEAR_H,
          replacementCue: 'Keys require firm double-presses to register digits.',
          storageOrCareTip: 'Clean PCB gold carbon pads gently with 99% isopropyl alcohol if sluggish.',
          matchKeywords: ['key', 'keypad', 'dome', 'faceplate'],
        },
      ],
    };
  }

  // --- 00A1. ORIGINAL PRUSA MK4S & PRUSAMENT 1KG SPOOL ---
  if (id === 'maker_prusa_mk4s_v1') {
    return {
      summaryLabel: 'Original Prusa MK4S Consumables & Motion Maintenance',
      overallServiceLife: '8–12+ years modular upgradeable i3 frame & xBuddy',
      shortShelfTag: 'CHT brass nozzle 600h · PEI sheet 2,500h · Rod lube 250h',
      items: [
        {
          id: 'mk4s_cht_nozzle',
          partName: 'Prusa Nextruder High-Flow CHT 0.4mm Brass Nozzle',
          kind: 'wear_part',
          averageLifespan: '500–800 print hours (PLA/PETG; use ObXidian for CF)',
          minHours: 500,
          maxHours: 800,
          replacementCue: 'Wider extrusion lines, loss of sharp corner detail, or sudden under-extrusion.',
          storageOrCareTip: 'Switch to a hardened Prusa ObXidian nozzle before printing Carbon-Fiber or Glow filaments.',
          matchKeywords: ['nextruder', 'nozzle', 'cht', 'extruder', 'xcarriage'],
        },
        {
          id: 'mk4s_pei_sheet',
          partName: 'Double-Sided Spring-Steel Satin / Smooth PEI Sheet',
          kind: 'wear_part',
          averageLifespan: '1,500–3,000 print hours across both sides',
          minHours: 1500,
          maxHours: 3000,
          replacementCue: 'Deep nozzle gouges, bubbling PEI film, or corners lifting even after warm dish-soap wash.',
          storageOrCareTip: 'Let prints cool to <35°C before flexing; wash monthly with warm water & unscented dish soap.',
          matchKeywords: ['heatbed', 'pei', 'sheet', 'magnetic', 'mk52'],
        },
        {
          id: 'mk4s_linear_lube_belts',
          partName: 'LM10UU Linear Bearings Lubricant & GT2 X/Y Belts',
          kind: 'battery_fluid',
          averageLifespan: 'Re-grease rods every 250h · GT2 belts 3,000–5,000h',
          minHours: 250,
          maxHours: 4500,
          replacementCue: 'Dry metallic chatter on fast Y-bed Input-Shaper moves or belt frequency below ~80 Hz.',
          storageOrCareTip: 'Wipe 10mm smooth rods clean and apply a pea-sized film of Prusa lubricant / Super Lube PTFE.',
          matchKeywords: ['chassis', 'rod', 'gantry', 'belt', 'zarch'],
        },
      ],
    };
  }

  if (id === 'maker_prusament_spool_v1') {
    return {
      summaryLabel: 'Prusament 1kg Thermoplastic Filament Moisture & Storage Life',
      overallServiceLife: '2–5+ years stored in dry-box (<20% RH)',
      shortShelfTag: 'Dry-box <20% RH · Dry PETG @ 55°C 4–6h if popping',
      items: [
        {
          id: 'prusament_polymer_coil',
          partName: '1,000g 1.75mm ±0.02mm PLA / PETG / ASA Filament Coil',
          kind: 'shelf_life',
          averageLifespan: '~40–85 hours active High-Flow printing per 1kg spool',
          minHours: 40,
          maxHours: 3 * YEAR_H,
          replacementCue: 'Steam hissing/popping at CHT nozzle tip, brittle PLA snapping in feed path, or cobweb stringing.',
          storageOrCareTip: 'Reseal with silica gel desiccant immediately after printing; dry PETG at 55°C for 5h when humid.',
          matchKeywords: ['filament', 'coil', 'spool', 'flange', 'honeycomb'],
        },
        {
          id: 'prusament_roller_cradle',
          partName: '608ZZ Roller Bearings & Polycarbonate Spool Flanges',
          kind: 'wear_part',
          averageLifespan: '5–10+ years reusable flange & roller hardware',
          minHours: 5 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Rough bearing drag causing irregular extruder tension spikes.',
          storageOrCareTip: 'Keep honeycomb flanges out of >65°C ovens and pop flanges onto Prusament Refill cores.',
          matchKeywords: ['cradle', 'stand', 'roller', 'bearing'],
        },
      ],
    };
  }

  // --- 00A1b. GOLDEN TECHNOLOGIES GP161 / GP162 POWER CHAIR & 24V ROBOTIC CHASSIS ---
  if (
    id === 'robo_golden_gp162_chassis_v1' ||
    id === 'gp162_rear_drivetrain' ||
    id === 'gp162_front_frame_basket' ||
    id === 'gp162_battery_charger_pack' ||
    id === 'gp162_nvr2_joystick_pod' ||
    id === 'gp162_stadium_seat_rigging'
  ) {
    return {
      summaryLabel: 'Golden GP161/GP162 Manual Care, Battery Conditioning & 5yr/13mo/12mo Warranty',
      overallServiceLife: '5-Yr Steel Frame/Welds/Seat-Post · 13-Mo Drivetrain & nVR2 · 12-Mo Batteries',
      shortShelfTag: '12h initial charge · 6–8h daily · Monthly storage check · Zero bearing lube · NO free water/Armor All',
      items: [
        {
          id: 'gp162_vrla_battery_pack',
          partName: '2 × 12V 18Ah (25 lb GP161) / 22Ah (33 lb GP162) AGM or Gel-Cell Battery Pack & XLR Charger',
          kind: 'battery_fluid',
          averageLifespan: '18–36 months (12-Month Golden Battery Warranty · VRLA AGM/Gel ONLY)',
          minHours: Math.round(1.5 * YEAR_H),
          maxHours: 3 * YEAR_H,
          replacementCue: 'Operating range drops well below 7.25 mi (GP161) / 15.5 mi (GP162), slow-flashing red LED gauge, or 1-LED fault trip.',
          storageOrCareTip:
            'Charge new batteries 12 full hours before initial use; charge 6–8h overnight daily on an unswitched outlet using ONLY the supplied automatic off-board XLR charger (never automotive/wet chargers). If unused >1 week, charge 100%, lift pack out to disconnect, and check/recharge monthly.',
          matchKeywords: ['battery', 'charger', 'xlr', 'breaker', 'deactivate', 'pack'],
        },
        {
          id: 'gp162_nvr2_joystick_electronics',
          partName: 'PG Drives nVR2 50A Remote Joystick, Gaiter Boot & Yellow T-Connector Harnesses',
          kind: 'inspection',
          averageLifespan: '5–8+ years (13-Month Electronics Warranty · 20 V/m EMI Immunity)',
          minHours: 5 * YEAR_H,
          maxHours: 8 * YEAR_H,
          replacementCue: 'Joystick fails daily power-off neutral-return check, persistent OONAPU ripple, cracked rubber gaiter boot, or 7/8-LED fault trip.',
          storageOrCareTip:
            'Check joystick neutral spring return daily while switched OFF. Keep dry; if exposed to moisture, dry thoroughly before powering on. nVR2 modules are NOT user-serviceable—never self-repair, and do not operate handheld CB/walkie-talkie/cell transmitters while power is ON.',
          matchKeywords: ['nvr2', 'joystick', 'gimbal', 'harness', 'controller', 'lidar', 'rover'],
        },
        {
          id: 'gp162_flat_free_tires_transaxle',
          partName: '8"/9" Drive, 6" Caster & 2"/3" Anti-Tip Foam-Filled Flat-Free Tires, Sealed Bearings & Brakes',
          kind: 'wear_part',
          averageLifespan: '3–6 years tires/brushes (13-Month Motor/Gearbox/Electrical Brake Warranty)',
          minHours: 3 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Tread worn smooth, 2–5 LED motor wiring trip, or 9-LED electromagnetic parking brake fault (gradual gearbox noise increase is normal).',
          storageOrCareTip:
            'All wheel bearings are permanently lubricated and sealed—NO additional lubrication required. Never attempt to inflate or disassemble foam-filled flat-free tires. Clean with damp mild soap only—NEVER use free-flowing water, tire solvents, or Armor All (slip/fall hazard).',
          matchKeywords: ['wheel', 'tire', 'caster', 'transaxle', 'motor', 'brake', 'freewheel', 'antitip'],
        },
        {
          id: 'gp162_steel_frame_seat_fasteners',
          partName: 'Tubular Steel Frame, 2-Position Seat Post (17mm + 8mm Allen) & 17"×16" Vinyl Seat Rigging',
          kind: 'care_cycle',
          averageLifespan: '10+ years structural frame (5-Year Frame/Welds/Seat-Post · 13-Mo Forks/Arms/Swivel)',
          minHours: 5 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'Play in seat swivel pin, loose 4mm/5mm/14mm arm bolts, loose 10mm/17mm/8mm footrest hardware, or frame corrosion.',
          storageOrCareTip:
            'Inspect seating, armrests, footplate, and metric fasteners (17/14/10/8mm wrenches; 8/5/4mm Allen) daily with power OFF. Never use wheels, armrests, or folding seatback as lift/transfer handles.',
          matchKeywords: ['frame', 'basket', 'seat', 'armrest', 'footplate', 'post', 'flag'],
        },
      ],
    };
  }

  // --- 00A1c. MULTI-STUDIO EXPANSION PACK LIFESPANS & MAINTENANCE ---
  if (id === 'appliance_espresso_machine_v1') {
    return {
      summaryLabel: 'E61 Dual-Boiler Espresso Grouphead, Gasket & Water Chemistry Maintenance',
      overallServiceLife: '12–20+ years stainless/copper boilers & brass E61 thermosyphon group',
      shortShelfTag: 'Detergent backflush weekly · Silicone gasket 12–18 mo · Softener cartridge 3 mo',
      items: [
        {
          id: 'espresso_group_gasket_screen',
          partName: '8.5mm Silicone E61 Grouphead Gasket & Precision Stainless Shower Screen',
          kind: 'wear_part',
          averageLifespan: '12–18 months silicone (6–9 months EPDM rubber)',
          minHours: YEAR_H,
          maxHours: Math.round(1.5 * YEAR_H),
          replacementCue: 'Portafilter locks far past 6 o’clock or water weeps over basket rim at 9 bar.',
          storageOrCareTip: 'Water-backflush daily after final shot and Cafiza detergent-backflush every 7–14 days.',
          matchKeywords: ['group', 'e61', 'portafilter', 'basket', 'spout'],
        },
        {
          id: 'espresso_resin_water_filter',
          partName: 'In-Tank Ion-Exchange Scale Filter & Boiler Anti-Scale Balance',
          kind: 'battery_fluid',
          averageLifespan: '8–12 weeks (or ~150 L softened brewing water at 35–70 ppm TDS)',
          minHours: 60 * DAY_H,
          maxHours: 95 * DAY_H,
          replacementCue: 'Slow steam recovery, chalky scale crust on hot-water tap aerator, or >90 ppm tank hardness.',
          storageOrCareTip: 'Never run pure 0-ppm distilled water (fools level probes and leaches metal); target ~50 ppm alkalinity.',
          matchKeywords: ['boiler', 'tank', 'reservoir', 'water', 'tap', 'steam', 'wand'],
        },
        {
          id: 'espresso_pump_opv_manometer',
          partName: '9-Bar OPV Valve, Rotary/Vibration Pump & Vacuum Anti-Suction Breaker',
          kind: 'inspection',
          averageLifespan: '4–7 years pump & boiler valves',
          minHours: 4 * YEAR_H,
          maxHours: 7 * YEAR_H,
          replacementCue: 'Manometer oscillates below 8 bar on blind basket or continuous steam hiss inside top cup tray during warm-up.',
          storageOrCareTip: 'Purge steam wand 2 seconds before and immediately after frothing milk so milk never siphons into steam boiler.',
          matchKeywords: ['gauge', 'manometer', 'pump', 'lever', 'tray', 'grate'],
        },
      ],
    };
  }

  if (id === 'aircraft_quadcopter_drone_v1') {
    return {
      summaryLabel: 'Quadcopter UAV LiPo Pack, Propellers & 3-Axis Gimbal Airworthiness Schedule',
      overallServiceLife: '4–7 years carbon/magnesium airframe & brushless stators',
      shortShelfTag: 'LiPo 200–300 cycles (store @ 3.85V) · Props 40–80 flight hrs · Pre-flight check every launch',
      items: [
        {
          id: 'drone_lipo_flight_pack',
          partName: '4S/6S Smart LiPo / LiHV Flight Battery Pack',
          kind: 'battery_fluid',
          averageLifespan: '200–300 charge cycles (18–36 months)',
          minHours: 130,
          maxHours: 240,
          replacementCue: 'Cell puffing/swelling, >0.08V cell imbalance under hover load, or internal resistance >15 mΩ/cell.',
          storageOrCareTip: 'Never store LiPos at 100% >48h; discharge/charge to 3.80–3.85V/cell storage voltage in a fire-resistant LiPo bag.',
          matchKeywords: ['battery', 'lipo', 'pack', 'esc', 'fc'],
        },
        {
          id: 'drone_propeller_blades',
          partName: 'Counter-Rotating Composite Propellers & Folding Arm Detent Hinges',
          kind: 'wear_part',
          averageLifespan: '40–80 flight hours (immediate swap on any nick or stress crease)',
          minHours: 40,
          maxHours: 80,
          replacementCue: 'White stress-whitening lines near hub root, leading-edge chips, or high-frequency jello in gimbal video.',
          storageOrCareTip: 'Flex each blade gently and verify CW/CCW hub locks click positive before arming motors.',
          matchKeywords: ['prop', 'blade', 'motor', 'arm', 'hinge', 'stator'],
        },
        {
          id: 'drone_gimbal_dampers',
          partName: '3-Axis EO/FLIR Gimbal Silicone Vibration Balls & Optical Window',
          kind: 'inspection',
          averageLifespan: '2–3 years elastomer dampers',
          minHours: 2 * YEAR_H,
          maxHours: 3 * YEAR_H,
          replacementCue: 'Torn silicone damper sphere, horizon tilt drift in yaw turns, or dust smudges on germanium/glass lens.',
          storageOrCareTip: 'Clip gimbal lock on before folding into a backpack and clean FLIR germanium window with lens tissue only.',
          matchKeywords: ['gimbal', 'camera', 'flir', 'lens', 'skid', 'strobe'],
        },
      ],
    };
  }

  if (id === 'hk_washer_dryer_v1') {
    return {
      summaryLabel: 'Front-Load Washer-Dryer Door Bellows, Drain Trap & Suspension Care',
      overallServiceLife: '10–14 years BLDC direct-drive motor & stainless honeycomb drum',
      shortShelfTag: 'Drain coin/lint filter monthly · Hot tub-clean monthly · Bellows gasket 5–8 yrs',
      items: [
        {
          id: 'washer_pump_coin_filter',
          partName: 'Bottom Front Drain-Pump Coin & Lint Trap Filter',
          kind: 'care_cycle',
          averageLifespan: 'Clean every 30–45 days (filter seal 4–6 yrs)',
          minHours: 30 * DAY_H,
          maxHours: 45 * DAY_H,
          replacementCue: 'Slow draining, OE/drain timeout alert, damp laundry after 1,200 RPM spin, or rattling impeller.',
          storageOrCareTip: 'Drain residual water via the little rubber emergency hose into a shallow pan before unscrewing the coin trap.',
          matchKeywords: ['filter', 'trap', 'pump', 'access', 'plinth'],
        },
        {
          id: 'washer_epdm_bellows_drawer',
          partName: 'Antimicrobial EPDM Porthole Door Bellows & 3-Slot Detergent Drawer',
          kind: 'wear_part',
          averageLifespan: '5–8 years (with dry-ajar care after washes)',
          minHours: 5 * YEAR_H,
          maxHours: 8 * YEAR_H,
          replacementCue: 'Musty biofilm odor in lower gasket fold, torn rubber lip from trapped zippers, or caked softener channel.',
          storageOrCareTip: 'Wipe lower gasket fold dry, leave glass porthole & soap drawer cracked 3 cm open between washes, and run 60–75°C tub clean monthly.',
          matchKeywords: ['door', 'porthole', 'glass', 'bellows', 'gasket', 'drawer', 'hinge'],
        },
        {
          id: 'washer_suspension_hoses',
          partName: 'Tub Friction Shock Dampers & Braided Stainless Water Inlet Hoses',
          kind: 'inspection',
          averageLifespan: 'Replace inlet hoses every 5 years · Shock dampers 7–10 years',
          minHours: 5 * YEAR_H,
          maxHours: 9 * YEAR_H,
          replacementCue: 'Cabinet walking or banging during 400–800 RPM resonance pass or bulging rubber supply hose.',
          storageOrCareTip: 'Level all 4 feet lock-nut tight against solid subfloor and upgrade plain rubber hoses to braided stainless burst-proof lines.',
          matchKeywords: ['drum', 'paddle', 'cabinet', 'stator', 'bldc', 'foot'],
        },
      ],
    };
  }

  if (id === 'tool_cordless_drill_v1') {
    return {
      summaryLabel: 'Brushless Cordless Drill Li-Ion Pack, 13mm Chuck & Driver Bit Lifecycle',
      overallServiceLife: '7–12 years brushless copper stator & sintered planetary gearbox',
      shortShelfTag: '21700 Li-Ion pack 500–800 cycles · Bits 15–60h · Dry-lube chuck jaws quarterly',
      items: [
        {
          id: 'drill_liion_slide_pack',
          partName: '20V / 18V / 12V Lithium-Ion Slide Battery Pack',
          kind: 'battery_fluid',
          averageLifespan: '500–800 full charge cycles (3–6 years)',
          minHours: 3 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Pack cuts out early under high-torque lag driving or LED fuel gauge drops from 3 bars to 1 immediately.',
          storageOrCareTip: 'Let hot packs cool 15 minutes before fast-charging and store indoors at 40–60% (2 LED bars) over winter.',
          matchKeywords: ['battery', 'pack', 'foot', 'rail', 'led'],
        },
        {
          id: 'drill_bits_chuck_jaws',
          partName: 'HSS Twist Drill Bits, Impact Torsion PH2 Bits & 13mm Carbide Chuck Jaws',
          kind: 'wear_part',
          averageLifespan: '20–80 active hours per bit · 5+ years ratcheting chuck',
          minHours: 25,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Rounded PH2 flutes camming out of screw heads, blued overheated HSS cutting lips, or bit slipping in chuck.',
          storageOrCareTip: 'Blow wood/masonry dust out of chuck jaws with dry air and use PTFE dry spray (never sticky grease that traps grit).',
          matchKeywords: ['chuck', 'bit', 'jaw', 'clutch', 'collar'],
        },
        {
          id: 'drill_planetary_gearbox',
          partName: '3-Stage Sintered Planetary Gears & 2-Speed Sliding Ring Shifter',
          kind: 'inspection',
          averageLifespan: '6–10 years workshop duty',
          minHours: 6 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Gear selector pops out of Gear 1/2 under load or grinding noise when shifting while spindle is still coasting.',
          storageOrCareTip: 'Always let the chuck come to a dead stop before sliding the top 1/2 speed selector so dog-clutch teeth engage fully.',
          matchKeywords: ['gear', 'planetary', 'stator', 'trigger', 'grip', 'barrel'],
        },
      ],
    };
  }

  if (id === 'elec_solar_power_station_v1') {
    return {
      summaryLabel: '1536Wh LiFePO4 Power Station Cell Longevity, BMS Calibration & Solar Panel Care',
      overallServiceLife: '10+ years (3,500+ cycles to 80% capacity) automotive LiFePO4 rack',
      shortShelfTag: '3,500+ LiFePO4 cycles · Quarterly BMS 0–100% cal · Dust inverter vents & ETFE panels',
      items: [
        {
          id: 'solar_lifepo4_cell_rack',
          partName: '16S Prismatic LiFePO4 Battery Rack (1,536 Wh / 768 Wh) & Active BMS',
          kind: 'battery_fluid',
          averageLifespan: '3,500–4,000 cycles to 80% original Wh (~10 years daily use)',
          minHours: 8 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'Usable runtime drops below 80% rated Wh or sudden SoC jump near 15% from drifted coulomb counter.',
          storageOrCareTip: 'Store at 60–80% SoC between 10°C and 25°C; run one full 100%->5%->100% calibration cycle every 3–6 months, and never charge LiFePO4 below 0°C.',
          matchKeywords: ['lifepo4', 'cell', 'battery', 'bms', 'lcd'],
        },
        {
          id: 'solar_etfe_mppt_array',
          partName: 'ETFE-Laminated Monocrystalline Bi-Fold Solar Panels & XT60/MC4 Leads',
          kind: 'wear_part',
          averageLifespan: '8–15 years portable folding ETFE hinges',
          minHours: 8 * YEAR_H,
          maxHours: 15 * YEAR_H,
          replacementCue: 'MPPT solar input drops >25% under clear noon sun, clouding ETFE laminate, or loose XT60 pin tension.',
          storageOrCareTip: 'Wipe dust/pollen/salt mist off ETFE cells with microfiber & water (dust cuts 15–30% watts!) and keep the station itself shaded behind the panel.',
          matchKeywords: ['solar', 'panel', 'wing', 'kickstand', 'mppt'],
        },
        {
          id: 'solar_inverter_cooling_vents',
          partName: '1800W Pure-Sine Inverter Heatsink Fans & Side Intake Dust Screens',
          kind: 'care_cycle',
          averageLifespan: 'Vacuum dust vents every 3 months · Fans 50,000h',
          minHours: 90 * DAY_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'High-temp icon on LCD or continuous loud fan ramp below 500W AC load.',
          storageOrCareTip: 'Keep 15 cm airflow clearance on both side vents and cap unused AC/Anderson ports against field grit.',
          matchKeywords: ['inverter', 'fan', 'outlet', 'ac', 'usb', 'flood', 'handle'],
        },
      ],
    };
  }

  if (id === 'arch_dice_tower_vault_v1') {
    return {
      summaryLabel: 'Heirloom Hardwood / Basalt / Printed Dice Tower Velvet & Baffle Care',
      overallServiceLife: '25–80+ years tabletop heirloom (indefinite indoor archival life)',
      shortShelfTag: 'Lint-roll velvet monthly · Wax wood annually · Keep heavy metal D20s off resin baffles',
      items: [
        {
          id: 'dice_tower_velvet_liner',
          partName: 'High-Density Velvet Tray Liner & Neodymium Folding Latches',
          kind: 'wear_part',
          averageLifespan: '5–12 years active campaign rolling',
          minHours: 5 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'Bald impact track directly outside the gothic exit arch or snack crumbs skewing cocked D20 rolls.',
          storageOrCareTip: 'Lift dust with a gentle adhesive lint roller before game night and fold the tray upright to seal the archway in transit.',
          matchKeywords: ['tray', 'velvet', 'felt', 'arch', 'hinge'],
        },
        {
          id: 'dice_tower_brass_baffles',
          partName: '3 × 32° Brass-Edged Randomization Baffles & Hardwood / Resin Keep',
          kind: 'care_cycle',
          averageLifespan: '25+ years wood & brass (keep PLA/resin presets <50°C)',
          minHours: 10 * YEAR_H,
          maxHours: 40 * YEAR_H,
          replacementCue: 'Dull dry walnut grain or micro-dents on baffle lips from heavy solid-tungsten/zinc metal dice.',
          storageOrCareTip: 'Buff walnut annually with natural beeswax; avoid leaving 3D-printed crystal towers inside hot summer car trunks (>55°C).',
          matchKeywords: ['tower', 'baffle', 'crown', 'battlement', 'd20', 'vault'],
        },
      ],
    };
  }

  // --- 00A2. MEDICAL & HEALTHCARE EQUIPMENT SUBSYSTEM ---
  if (id.startsWith('med_') || catL.includes('medical')) {
    if (id === 'med_davinci_robot_v1') {
      return {
        summaryLabel: 'Robotic Surgical System & EndoWrist Instrument Lifecycle',
        overallServiceLife: '10–12 years robotic chassis · 10-procedure EndoWrist instruments',
        shortShelfTag: 'EndoWrist 10 cases · Sterile drapes per case · Calibration 6 mo',
        items: [
          {
            id: 'med_davinci_endowrist_instruments',
            partName: '8mm EndoWrist Cable-Driven Surgical Instruments & Sterile Drapes',
            kind: 'wear_part',
            averageLifespan: '10 surgical procedures per instrument (RFID tracked)',
            minHours: 20,
            maxHours: 60,
            replacementCue: 'RFID procedure counter reaches 0 remaining lives or micro-cable fraying.',
            storageOrCareTip: 'Ultrasonic pre-clean and autoclave sterilize in validated instrument trays after each case.',
            matchKeywords: ['arm', 'cannula', 'wrist', 'carriage', 'instrument'],
          },
          {
            id: 'med_davinci_kinematic_cal',
            partName: 'Harmonic-Drive Servo Calibration, 3D HD Endoscope & UPS Batteries',
            kind: 'inspection',
            averageLifespan: 'Preventive maintenance every 6 months · UPS battery 3 years',
            minHours: 180 * 24,
            maxHours: 3 * YEAR_H,
            replacementCue: 'Master-slave tremor drift, stereoscopic eyepiece misalignment, or UPS self-test warning.',
            storageOrCareTip: 'Keep cart plugged into isolated OR mains when docked to maintain UPS battery float charge.',
            matchKeywords: ['turret', 'boom', 'console', 'viewer', 'monitor', 'column'],
          },
        ],
      };
    }
    if (id === 'med_hospital_bed_v1' || id === 'med_dentist_chair_v1' || id === 'med_wheelchair_v1') {
      return {
        summaryLabel: 'Clinical Mobility & Patient Furniture Maintenance',
        overallServiceLife: '10–15 years steel frame · 4–6 years cushions & casters',
        shortShelfTag: 'Annual IEC 60601 safety check · Upholstery 3–5 yrs · Casters 2–4 yrs',
        items: [
          {
            id: 'med_upholstery_pads',
            partName: 'Antimicrobial Vinyl Mattress / Upholstery Cushions',
            kind: 'wear_part',
            averageLifespan: '3–5 years clinical sanitization cycles',
            minHours: 3 * YEAR_H,
            maxHours: 5 * YEAR_H,
            replacementCue: 'Surface crazing, cracked heat-welded seams, or compressed foam core.',
            storageOrCareTip: 'Wipe with EPA-registered neutral disinfectant; avoid harsh acetone solvents.',
            matchKeywords: ['mattress', 'cushion', 'seat', 'pillow', 'pad'],
          },
          {
            id: 'med_casters_actuators',
            partName: 'Locking Medical Casters, Wheel Tires & Lift Actuators',
            kind: 'inspection',
            averageLifespan: 'Annual biomedical preventive maintenance (PM)',
            minHours: YEAR_H,
            maxHours: 3 * YEAR_H,
            replacementCue: 'Sluggish brake pedal lock, caster flat-spotting, or squeaking wheel bearings.',
            storageOrCareTip: 'Clear wrapped lint from caster axles monthly and verify emergency brake lock.',
            matchKeywords: ['caster', 'wheel', 'tire', 'brake', 'lift', 'pedestal'],
          },
        ],
      };
    }
    if (id === 'med_syringe_vial_v1' || id === 'med_pharmacy_ppe_v1' || id === 'med_first_aid_bandages_v1') {
      return {
        summaryLabel: 'Sterile Clinical Supply & Expiration Schedule',
        overallServiceLife: 'Single-use sterile consumables (2–5 yr sealed shelf life)',
        shortShelfTag: 'Sterile seal 2–5 yrs · Check kit expiration every 6 mo',
        items: [
          {
            id: 'med_sterile_consumables',
            partName: 'Sterile Syringes, Vaccine Vials, Gauze & PPE Barriers',
            kind: 'shelf_life',
            averageLifespan: 'Single-patient use · 2–5 years sealed sterile shelf life',
            minHours: 2 * YEAR_H,
            maxHours: 5 * YEAR_H,
            replacementCue: 'Compromised tamper seal, expired lot date, or moisture discoloration.',
            storageOrCareTip: 'Store at controlled room temperature (15–25°C) or 2–8°C cold chain for vials.',
            matchKeywords: ['syringe', 'vial', 'needle', 'gauze', 'mask', 'glove', 'capsule', 'pill'],
          },
          {
            id: 'med_kit_restock',
            partName: 'First Aid Kit Latch Seal & Adhesive Strips',
            kind: 'care_cycle',
            averageLifespan: 'Audit & restock every 6 months',
            minHours: 180 * 24,
            maxHours: YEAR_H,
            replacementCue: 'Dried adhesive backing on bandages or missing antiseptic packets.',
            storageOrCareTip: 'Keep ABS first aid shell latched shut away from direct sunlight and humidity.',
            matchKeywords: ['lid', 'latch', 'strip', 'band', 'bottle'],
          },
        ],
      };
    }
    return {
      summaryLabel: 'Clinical Diagnostic & Infusion Instrument Care',
      overallServiceLife: '8–15 years stainless instruments · Annual calibration',
      shortShelfTag: 'Sanitize after each patient · Annual calibration check',
      items: [
        {
          id: 'med_diag_calibration',
          partName: 'Aneroid Gauge / Thermistor / Optical Bulb & Lightbox LEDs',
          kind: 'inspection',
          averageLifespan: 'Annual biomedical accuracy verification',
          minHours: YEAR_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Zero-point needle drift >3 mmHg, dim otoscope beam, or flickering backlight.',
          storageOrCareTip: 'Store stethoscope and BP cuff un-kinked away from extreme heat.',
          matchKeywords: ['gauge', 'dial', 'lcd', 'lens', 'screen', 'lamp', 'drip'],
        },
        {
          id: 'med_diag_contact_tips',
          partName: 'Stethoscope Eartips, Otoscope Specula & Tubing',
          kind: 'wear_part',
          averageLifespan: 'Single-use specula · 1–3 years tubing & eartips',
          minHours: YEAR_H,
          maxHours: 3 * YEAR_H,
          replacementCue: 'Stiffened acoustic tubing, cracked silicone eartips, or scuffed diaphragm.',
          storageOrCareTip: 'Sanitize stainless chestpiece & handles with 70% isopropyl alcohol wipes.',
          matchKeywords: ['tube', 'tip', 'diaphragm', 'speculum', 'cuff', 'bulb'],
        },
      ],
    };
  }

  // --- 00B. HOUSEKEEPING & CLEANING SUBSYSTEM ---
  if (id.startsWith('hk_') || catL.includes('housekeeping')) {
    if (id === 'hk_vacuum_cleaner_v1') {
      return {
        summaryLabel: 'Cyclonic Vacuum Maintenance & Filter Schedule',
        overallServiceLife: '7–12 years brushless motor & housing',
        shortShelfTag: 'Wash pre-filter monthly · HEPA 6–12 mo · Brushroll 1–2 yrs',
        items: [
          {
            id: 'vac_hepa',
            partName: 'Pleated HEPA H13 Exhaust Cartridge',
            kind: 'wear_part',
            averageLifespan: '6–12 months (rinse monthly if washable)',
            minHours: 180 * 24,
            maxHours: YEAR_H,
            replacementCue: 'Noticeable drop in suction airflow, warm motor exhaust, or dusty odor.',
            storageOrCareTip: 'Air-dry washable foam filters for a full 24 hours before reinstalling.',
            matchKeywords: ['hepa', 'filter', 'canister', 'exhaust'],
          },
          {
            id: 'vac_brush',
            partName: 'Helical Beater Brushroll & Side Sweeper Brushes',
            kind: 'wear_part',
            averageLifespan: '12–24 months depending on carpet pile',
            minHours: YEAR_H,
            maxHours: 2 * YEAR_H,
            replacementCue: 'Worn-flat nylon bristle strips or tangled hair binding the end bearings.',
            storageOrCareTip: 'Snip wrapped fibers along the brushroll groove every 4–6 weeks.',
            matchKeywords: ['brush', 'roller', 'beater', 'motorhead'],
          },
        ],
      };
    }
    if (id === 'hk_iron_board_v1') {
      return {
        summaryLabel: 'Steam Iron & Pressing Board Care',
        overallServiceLife: '6–10 years iron · 12–18 years steel board frame',
        shortShelfTag: 'Descale boiler every 2–3 mo · Cover pad 2–4 yrs',
        items: [
          {
            id: 'iron_descale',
            partName: 'Steam Boiler Chamber & Soleplate Vents',
            kind: 'care_cycle',
            averageLifespan: 'Self-clean & descale every 2–3 months',
            minHours: 60 * 24,
            maxHours: 90 * 24,
            replacementCue: 'Chalky white mineral flakes sputtering from steam vents onto dark fabrics.',
            storageOrCareTip: 'Empty water reservoir after every ironing session and store upright on heel rest.',
            matchKeywords: ['iron', 'soleplate', 'water', 'tank', 'coil', 'steamer'],
          },
          {
            id: 'board_cover',
            partName: 'Quilted Cotton Scorch-Resistant Board Cover',
            kind: 'wear_part',
            averageLifespan: '2–4 years regular pressing',
            minHours: 2 * YEAR_H,
            maxHours: 4 * YEAR_H,
            replacementCue: 'Compressed felt padding showing wire mesh imprint or scorch yellowing.',
            storageOrCareTip: 'Tighten bungee drawstring evenly so fabric stays drum-taut.',
            matchKeywords: ['deck', 'board', 'cover', 'quilt'],
          },
        ],
      };
    }
    return {
      summaryLabel: 'Housekeeping Tool & Sanitation Care',
      overallServiceLife: '5–12 years handles, buckets & stainless bins',
      shortShelfTag: 'Mop pad 3–6 mo · Sponges 2–4 wks · Bristles 1–2 yrs',
      items: [
        {
          id: 'hk_consumable_head',
          partName: 'Mop Head / Microfiber Pads / Cellulose Sponge',
          kind: 'wear_part',
          averageLifespan: '2–4 weeks (sponge) · 3–6 months (washable microfiber)',
          minHours: 14 * 24,
          maxHours: 180 * 24,
          replacementCue: 'Streaking on hard floors, frayed cotton loops, or lingering damp odor.',
          storageOrCareTip: 'Machine-wash microfiber pads warm without fabric softener to preserve capillary fibers.',
          matchKeywords: ['mop', 'pad', 'sponge', 'cloth', 'microfiber', 'bristle'],
        },
        {
          id: 'hk_hardware_seals',
          partName: 'Rubber Floor Lip, Spray Trigger & Pedal Hinge',
          kind: 'inspection',
          averageLifespan: '2–5 years regular household duty',
          minHours: 2 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Curled dustpan rubber lip leaving fine dust line, or clogged spray mist nozzle.',
          storageOrCareTip: 'Hang brooms and squeegees off the floor so bristles and rubber blades stay straight.',
          matchKeywords: ['dustpan', 'squeegee', 'spray', 'pedal', 'lid', 'liner'],
        },
      ],
    };
  }

  // --- 0A. ELECTRICIAN · THERMAL-MAGNETIC CIRCUIT BREAKER ---
  if (id === 'elec_circuit_breaker_v1') {
    return {
      summaryLabel: 'Molded-Case Circuit Breaker Service Life',
      overallServiceLife: '15–25 years (UL 489 · ~10,000 mechanical ops)',
      shortShelfTag: 'Trip test yearly · GFCI/AFCI monthly · Replace after fault',
      items: [
        {
          id: 'brk_contacts',
          partName: 'Silver-Alloy Main Contacts & Arc Chute',
          kind: 'wear_part',
          averageLifespan: '10,000 ops · 15–25 yrs normal duty',
          minHours: 15 * YEAR_H,
          maxHours: 25 * YEAR_H,
          replacementCue: 'Pitting, soot on arc chute vents, buzzing under load, or warm handle face (>15°C above neighbors).',
          storageOrCareTip: 'After any high-energy bolted short-circuit interruption, inspect or replace the breaker per UL 489 practice.',
          matchKeywords: ['contact', 'arc', 'chute', 'blade', 'rivet'],
        },
        {
          id: 'brk_bimetal',
          partName: 'Bimetallic Thermal Strip & Magnetic Coil',
          kind: 'inspection',
          averageLifespan: 'Exercise handle annually · Test GFCI/AFCI monthly',
          minHours: YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Sluggish toggle trip latch, nuisance trips below rated amps, or failure to snap to middle TRIPPED notch.',
          storageOrCareTip: 'Do not double-lug conductors unless the terminal clamp is explicitly listed for two wires.',
          matchKeywords: ['bimetal', 'strip', 'coil', 'solenoid', 'trip', 'latch', 'test'],
        },
        {
          id: 'brk_lug',
          partName: 'Line Stab Clip & Box Load Terminal Screw',
          kind: 'care_cycle',
          averageLifespan: 'Re-check torque every 3–5 years',
          minHours: 3 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Copper oxidation, loose jaw grip on bus stab, or darkened conductor jacket.',
          storageOrCareTip: 'Torque box lug strictly to stamped lb-in rating using calibrated insulated driver.',
          matchKeywords: ['lug', 'screw', 'stab', 'clip', 'terminal', 'bus'],
        },
      ],
    };
  }

  // --- 0B. ELECTRICIAN · 200A SPLIT-PHASE RESIDENTIAL SERVICE PANEL ---
  if (id === 'elec_service_panel_200a_v1' || catL.includes('electrical & power')) {
    return {
      summaryLabel: 'Residential Load Center & Breaker Service Life',
      overallServiceLife: '25–40 years steel enclosure & copper/Al bus',
      shortShelfTag: 'GFCI test monthly · Breakers 15–25 yrs · Torque lugs 3–5 yrs',
      items: [
        {
          id: 'panel_gfci_afci',
          partName: 'AFCI / GFCI Electronic Branch Breakers',
          kind: 'wear_part',
          averageLifespan: '10–15 years (TEST button monthly)',
          minHours: 10 * YEAR_H,
          maxHours: 15 * YEAR_H,
          replacementCue: 'Fails to trip on monthly TEST press, nuisance trips without load, or burnt plastic odor.',
          storageOrCareTip: 'Cycle TEST/RESET on all AFCI/GFCI breakers once a month per manufacturer instructions.',
          matchKeywords: ['breaker', 'gfci', 'afci', 'test', 'dual'],
        },
        {
          id: 'panel_lugs_torque',
          partName: 'Main Service Lugs & Neutral/Ground Screws',
          kind: 'care_cycle',
          averageLifespan: 'Inspect & IR-scan every 3–5 years',
          minHours: 3 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Discolored insulation, thermal camera hotspot >20°C over adjacent phase, or aluminum creep.',
          storageOrCareTip: 'Re-torque strictly to listed lb-in spec with an insulated torque screwdriver while de-energized.',
          matchKeywords: ['lug', 'bus', 'neutral', 'ground', 'screw', 'bond'],
        },
        {
          id: 'panel_surge_spd',
          partName: 'Whole-Home Type 2 Surge Protective Device',
          kind: 'wear_part',
          averageLifespan: '5–10 years (lightning/grid transients)',
          minHours: 5 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Green status indicator LED extinguishes or red service alert illuminates after a storm.',
          storageOrCareTip: 'Keep SPD leads as short and straight as possible to minimize let-through voltage.',
          matchKeywords: ['main', 'surge', 'enclosure', 'deadfront'],
        },
      ],
    };
  }

  // --- 0C. COMPUTING · DESKTOP PC WORKSTATION TOWER ---
  if (id === 'pc_desktop_tower_v1') {
    return {
      summaryLabel: 'Desktop PC Workstation Maintenance & Wear',
      overallServiceLife: '7–12 years chassis · upgrade GPU/NVMe every 3–6 yrs',
      shortShelfTag: 'Dust filters 2–3 mos · TIM paste 2–4 yrs · Fans 5–8 yrs',
      items: [
        {
          id: 'pc_tim_paste',
          partName: 'CPU / GPU Thermal Paste & AIO Coolant',
          kind: 'wear_part',
          averageLifespan: '2–4 years (paste) · 5–7 yrs (AIO)',
          minHours: 2 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Sustained CPU/GPU temps jump >12°C under load or pump gurgling increases.',
          storageOrCareTip: 'Blow magnetic dust filters quarterly and repaste high-TDP dies every 2–3 years.',
          matchKeywords: ['cpu', 'gpu', 'cooler', 'aio', 'heatsink', 'radiator', 'thermal'],
        },
        {
          id: 'pc_fans',
          partName: 'Case / GPU Fluid-Dynamic Bearing Fans',
          kind: 'wear_part',
          averageLifespan: '5–8 years (50,000–80,000 hrs)',
          minHours: 5 * YEAR_H,
          maxHours: 8 * YEAR_H,
          replacementCue: 'Bearing rattle at low RPM, wobble, or airflow drop causing higher GPU hotspot temps.',
          storageOrCareTip: 'Keep intake fans balanced slightly positive-pressure to cut dust ingress.',
          matchKeywords: ['fan', 'intake', 'exhaust', 'mesh', 'filter'],
        },
        {
          id: 'pc_psu_caps',
          partName: '80+ PSU Electrolytic Capacitors & CR2032',
          kind: 'battery_fluid',
          averageLifespan: 'CMOS 3–5 yrs · PSU 7–10 yrs',
          minHours: 3 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'BIOS forgets XMP/clock on unplug, random hard shutdowns under transient GPU spikes.',
          storageOrCareTip: 'Power down and flip rear PSU switch before swapping RAM, NVMe, or PCIe expansion cards.',
          matchKeywords: ['psu', 'power', 'battery', 'cmos', 'ram', 'memory', 'nvme'],
        },
      ],
    };
  }

  // --- 0C-BIS. BOATS & FISHING STUDIO ---
  if (id === 'boat_fishing_skiff_v1') {
    return {
      summaryLabel: 'Boat Hull, Varnish & Propulsion Maintenance',
      overallServiceLife: '20–40+ years cedar/fiberglass hull',
      shortShelfTag: 'Wash every trip · Varnish/wax 1 yr · Antifoul 2 yrs',
      items: [
        {
          id: 'boat_hull_finish',
          partName: 'Hull Marine Varnish / Gelcoat & Caulking',
          kind: 'care_cycle',
          averageLifespan: 'Every 12–24 months',
          minHours: YEAR_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Chalky UV oxidation, flaking spar varnish, or weeping bilge seams.',
          storageOrCareTip: 'Rinse salt/silt after every launch and pull the transom drain plug before storage.',
          matchKeywords: ['hull', 'keel', 'plank', 'gunwale', 'deck', 'cleat'],
        },
        {
          id: 'boat_propulsion_rig',
          partName: 'Oarlocks, Outboard Impeller / Standing Rigging',
          kind: 'wear_part',
          averageLifespan: '100 hrs / 1–3 seasons',
          minHours: YEAR_H,
          maxHours: 3 * YEAR_H,
          replacementCue: 'Loose oarlock bushings, weak cooling tell-tale stream, or frayed sail stitching.',
          storageOrCareTip: 'Inspect stainless pins, shackles, and stern rod holders before open-water trips.',
          matchKeywords: ['oar', 'motor', 'prop', 'mast', 'sail', 'rudder', 'holder'],
        },
      ],
    };
  }
  if (id === 'fish_trophy_species_v1') {
    return {
      summaryLabel: 'Fresh Fish Cold-Chain & Handling Guide',
      overallServiceLife: '1–2 days chilled · 3–6 months frozen',
      shortShelfTag: 'Ice immediately · 0–2°C · Cook to 63°C internal',
      items: [
        {
          id: 'fish_freshness',
          partName: 'Whole Fresh Catch (Chilled on Crushed Ice)',
          kind: 'shelf_life',
          averageLifespan: '24–48 hours at 0–2°C',
          minHours: 24,
          maxHours: 48,
          replacementCue: 'Cloudy sunken eyes, dull brown gills, soft flesh indentation, or sour odor.',
          storageOrCareTip: 'Gut and bleed promptly, pack cavity in ice with drainage, and avoid soaking in meltwater.',
          matchKeywords: ['body', 'skin', 'scale', 'gill', 'fin', 'tail'],
        },
        {
          id: 'fish_frozen',
          partName: 'Vacuum-Sealed Fillet (Freezer Storage)',
          kind: 'shelf_life',
          averageLifespan: '3–6 months at -18°C',
          minHours: 3 * MONTH_H,
          maxHours: 6 * MONTH_H,
          replacementCue: 'Opaque white freezer-burn patches or oxidized yellow fat seams.',
          storageOrCareTip: 'Thaw slowly overnight in the refrigerator on a perforated tray before cooking.',
          matchKeywords: ['fillet', 'meat', 'dorsal', 'marlin', 'trout', 'bass'],
        },
      ],
    };
  }
  if (id === 'fish_rod_pole_v1') {
    return {
      summaryLabel: 'Fishing Rod Blank, Guides & Cork Care',
      overallServiceLife: '15–30+ years graphite or bamboo blank',
      shortShelfTag: 'Rinse fresh water · Guides/wraps check yearly',
      items: [
        {
          id: 'rod_guides',
          partName: 'Ceramic Line Guides & Tip-Top Ring',
          kind: 'wear_part',
          averageLifespan: '5–12 seasons (inspect yearly)',
          minHours: YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Micro-grooves or cracked ceramic inserts shredding braided fishing line.',
          storageOrCareTip: 'Run a dry cotton swab through every ring annually to catch burrs before casting.',
          matchKeywords: ['guide', 'ring', 'ceramic', 'tip', 'blank', 'line'],
        },
        {
          id: 'rod_cork_seat',
          partName: 'Cork Handle Grip & Reel Seat Threads',
          kind: 'care_cycle',
          averageLifespan: 'Clean & condition every season',
          minHours: 6 * MONTH_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Pitted cork voids or gritty corrosion binding the reel seat hood nut.',
          storageOrCareTip: 'Rinse with lukewarm water after saltwater trips and store upright in a dry rack.',
          matchKeywords: ['cork', 'handle', 'grip', 'seat', 'trigger', 'butt'],
        },
      ],
    };
  }
  if (id === 'fish_reel_unit_v1') {
    return {
      summaryLabel: 'Fishing Reel Gear Train, Drag & Line Care',
      overallServiceLife: '10–25+ years machined metal body',
      shortShelfTag: 'Re-spool 6–12 mos · Grease gears yearly',
      items: [
        {
          id: 'reel_line_drag',
          partName: 'Braided / Mono Line & Carbon Drag Washers',
          kind: 'wear_part',
          averageLifespan: 'Line 6–12 mos · Washers 2–4 yrs',
          minHours: 6 * MONTH_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Frayed leader coils, memory loops, or jerky start-up drag slip under load.',
          storageOrCareTip: 'Loosen the star/front drag completely when storing to prevent washer compression.',
          matchKeywords: ['spool', 'line', 'drag', 'bail', 'washer', 'rotor'],
        },
        {
          id: 'reel_gears_bearings',
          partName: 'Brass Main Drive Gear, Pinion & Ball Bearings',
          kind: 'care_cycle',
          averageLifespan: 'Service & re-lube every 12 months',
          minHours: YEAR_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Geary handle rumble, gritty free-spool spin, or delayed anti-reverse catch.',
          storageOrCareTip: 'Use synthetic marine reel grease on brass teeth and light oil on line-roller bearings.',
          matchKeywords: ['gear', 'pinion', 'bearing', 'crank', 'knob', 'housing'],
        },
      ],
    };
  }
  if (id === 'boat_oar_paddle_v1') {
    return {
      summaryLabel: 'Oar & Paddle Varnish, Collar & Tip Guard Care',
      overallServiceLife: '15–30+ years hardwood/carbon blade',
      shortShelfTag: 'Rinse fresh water · Re-varnish every 1–2 yrs',
      items: [
        {
          id: 'oar_varnish_blade',
          partName: 'Marine Spar Varnish & Brass Tip Guard',
          kind: 'care_cycle',
          averageLifespan: 'Every 12–24 months',
          minHours: YEAR_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Dull gray weathered wood grain, splitting tip veneer, or loose brass band rivets.',
          storageOrCareTip: 'Hang vertically out of direct sun and never rest wet blades directly on concrete.',
          matchKeywords: ['blade', 'shaft', 'tip', 'wood', 'grip'],
        },
        {
          id: 'oar_leather_collar',
          partName: 'Leather Oarlock Sleeve & Button Ring',
          kind: 'wear_part',
          averageLifespan: '3–6 seasons regular rowing',
          minHours: 3 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Torn leather chafe zone or cracked rubber button slipping through the oarlock.',
          storageOrCareTip: 'Condition leather oarlock collars lightly with beeswax or lanolin each spring.',
          matchKeywords: ['collar', 'sleeve', 'leather', 'button', 'ferrule'],
        },
      ],
    };
  }
  if (id === 'safety_life_vest_v1') {
    return {
      summaryLabel: 'Life Vest (PFD) Inspection & Buoyancy Care',
      overallServiceLife: '5–10 years service life (replace if torn/faded)',
      shortShelfTag: 'Air-dry after use · Annual buckle & foam check',
      items: [
        {
          id: 'pfd_foam_shell',
          partName: 'Closed-Cell Foam Core & Ripstop Shell',
          kind: 'care_cycle',
          averageLifespan: 'Replace every 5–10 years',
          minHours: 5 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Brittle crushed foam, sun-bleached chalky nylon, mold odor, or torn seams.',
          storageOrCareTip: 'Never sit on a wearable life vest or leave it wet inside a sealed hull locker.',
          matchKeywords: ['foam', 'panel', 'collar', 'shell', 'ring', 'buoy'],
        },
        {
          id: 'pfd_buckles_solas',
          partName: 'Webbing Belts, Snap Buckles & SOLAS Strips',
          kind: 'care_cycle',
          averageLifespan: 'Inspect before every boating season',
          minHours: 6 * MONTH_H,
          maxHours: YEAR_H,
          replacementCue: 'Cracked buckle prongs, frayed webbing stitches, or peeling silver reflective tape.',
          storageOrCareTip: 'Rinse salt crystals from buckles and test every snap clip with a firm tug.',
          matchKeywords: ['strap', 'belt', 'buckle', 'solas', 'rope', 'pocket'],
        },
      ],
    };
  }
  if (id === 'boat_sailboat_v1') {
    return {
      summaryLabel: 'Sailboat Standing Rigging, Sails & Hull Care',
      overallServiceLife: '30–50+ years hull · 10–15 yrs standing wire rigging',
      shortShelfTag: 'Rig check yearly · Sails 7–12 yrs · Antifoul 2 yrs',
      items: [
        {
          id: 'sail_standing_rigging',
          partName: 'Stainless Stays, Shrouds, Spreaders & Mast',
          kind: 'care_cycle',
          averageLifespan: 'Inspect yearly · Replace wire 10–15 yrs',
          minHours: 10 * YEAR_H,
          maxHours: 15 * YEAR_H,
          replacementCue: 'Broken wire meat-hook strands near swage terminals or hairline spreader cracks.',
          storageOrCareTip: 'Keep forestay and shroud turnbuckles rinsed and cotter-pinned after coastal sailing.',
          matchKeywords: ['mast', 'stay', 'shroud', 'spreader', 'wire', 'rig'],
        },
        {
          id: 'sail_cloth_lines',
          partName: 'Mainsail / Jib Dacron Cloth & Sheets',
          kind: 'wear_part',
          averageLifespan: '7–12 seasons depending on UV hours',
          minHours: 7 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'Baggy stretched draft, frayed UV leech tape, or chafe around batten pockets.',
          storageOrCareTip: 'Flake sails loosely dry after trips and cover the boom sail pack against harsh UV.',
          matchKeywords: ['sail', 'jib', 'boom', 'pennant', 'hatch', 'helm'],
        },
      ],
    };
  }
  if (id === 'boat_gaming2gamers_yacht_v1') {
    return {
      summaryLabel: 'Superyacht Twin-Pod Propulsion, Hull Zincs & LAN Avionics Care',
      overallServiceLife: '35–50+ years hull · Annual zinc anodes · 4–6 yrs LAN GPUs & UPS',
      shortShelfTag: 'Sacrificial zincs 6–12 mo · Teak oil yearly · Antifoul 2 yrs',
      items: [
        {
          id: 'yacht_zincs_antifoul',
          partName: 'Sacrificial Hull Zinc Anodes, Twin Bronze Props & Antifouling',
          kind: 'wear_part',
          averageLifespan: 'Zincs every 6–12 months · Bottom paint 2 years',
          minHours: 6 * MONTH_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Anodes eroded past 50% mass, barnacle growth on bronze blades, or galvanic pitting.',
          storageOrCareTip: 'Test the shore-power galvanic isolator monthly and rinse underwater wake LEDs after haul-out.',
          matchKeywords: ['hull', 'prop', 'skeg', 'swim', 'rudder', 'led'],
        },
        {
          id: 'yacht_lan_satcom',
          partName: '6-Rig LAN Sanctuary PCs, Open-Array Radar & Starlink SATCOM Domes',
          kind: 'care_cycle',
          averageLifespan: 'Inspect quarterly · Upgrade GPUs/UPS batteries every 4–5 yrs',
          minHours: 4 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Salt-mist corrosion on intake dust filters, UPS battery sag, or degraded Ka-band radome seal.',
          storageOrCareTip: 'Run saloon dehumidification continuously at dock so marine salt air never condenses on PC motherboards.',
          matchKeywords: ['lan', 'monitor', 'radar', 'satcom', 'radome', 'bridge', 'mfd', 'helipad'],
        },
      ],
    };
  }
  if (id === 'train_locomotive_express_v1' || id === 'train_passenger_coach_v1') {
    const isCoach = id === 'train_passenger_coach_v1';
    return {
      summaryLabel: isCoach
        ? 'Standard-Gauge Passenger Coach Bogies, Brake Shoes & Gangway Diaphragms'
        : '1.435 m Locomotive Wheelsets, Westinghouse Air Brakes, Boiler / Pantograph & Traction Care',
      overallServiceLife: isCoach
        ? '35–45 years carbody · Wheel reprofiling every 250k km · Brake shoes 90 days'
        : '40–60+ years frame · Wheelset truing 180k–300k km · 92-day FRA brake & traction inspection',
      shortShelfTag: isCoach
        ? 'Brake shoes 3–6 mo · Bogie overhaul 5 yrs · HVAC filters quarterly'
        : 'FRA 92-day check · Wheel truing 2–4 yrs · Carbon strip / boiler washout',
      items: [
        {
          id: 'train_wheelset_flange',
          partName: 'Forged Steel Flanged Wheelsets & Roller Journal Bearings',
          kind: 'wear_part',
          averageLifespan: 'Reprofile every 180k–300k km (2–4 years)',
          minHours: 2 * YEAR_H,
          maxHours: 4 * YEAR_H,
          replacementCue: 'Flange thickness below 24 mm, hollow tread groove > 3 mm, or hotbox bearing alarm.',
          storageOrCareTip: 'Inspect wheel tread contour with an AAR steel wheel gauge and keep flange lubricators charged on curves.',
          matchKeywords: ['wheel', 'bogie', 'axle', 'flange', 'rail'],
        },
        {
          id: 'train_brake_shoes_coupler',
          partName: isCoach
            ? 'Composition Tread Brake Shoes & AAR Type-E Coupler Knuckle'
            : 'Westinghouse Air-Brake Shoes, Pantograph Graphite Strip / Boiler Flues',
          kind: 'wear_part',
          averageLifespan: 'Brake shoes 3–6 months · Pantograph strip 40k km · Boiler washout 30 days',
          minHours: 3 * MONTH_H,
          maxHours: YEAR_H,
          replacementCue: 'Brake shoe thickness under 10 mm, air pipe leakage > 5 PSI/min, or pantograph arcing.',
          storageOrCareTip: 'Drain main air reservoir moisture traps daily so brake valves never freeze in winter service.',
          matchKeywords: ['brake', 'coupler', 'pantograph', 'boiler', 'valve', 'door'],
        },
      ],
    };
  }

  if (
    id === 'tank_tiger_british_v1' ||
    id === 'tank_qf17pdr_turret_v1' ||
    id === 'tank_rr_meteor_v12_v1' ||
    id === 'tank_christie_running_gear_v1' ||
    id === 'tank_17pdr_ammo_rack_v1'
  ) {
    return {
      summaryLabel: 'British Tiger I QF 17-pdr Barrel, Rolls-Royce Meteor V12 & Christie Track Maintenance',
      overallServiceLife: '50+ years RHA hull · 250–300 EFC QF 17-pdr barrel · 400 hr Meteor V12 overhaul · 1,600 km track pins',
      shortShelfTag: '17-pdr barrel 250–300 rds · Meteor oil 50 hrs · Christie tires 2,400 km',
      items: [
        {
          id: 'tiger_17pdr_barrel_liner',
          partName: 'Ordnance QF 17-Pounder (76.2 mm L/55) Rifled Tube & Recoil Seals',
          kind: 'wear_part',
          averageLifespan: '250–300 full-charge APDS rounds (bore wear gauge check every 50 rds)',
          minHours: 40,
          maxHours: 240,
          replacementCue: 'Muzzle velocity drop > 5% on chronograph or hydropneumatic recuperator fluid seep past stuffing box.',
          storageOrCareTip: 'Swab cordite fouling after every firing serial and verify twin-baffle muzzle brake locking collar torque.',
          matchKeywords: ['barrel', 'gun', 'breech', 'muzzle', 'turret', '17'],
        },
        {
          id: 'tiger_meteor_radiators_tracks',
          partName: 'Rolls-Royce Meteor 27L V12 Plugs, Copper Radiators & Christie Rubber Tires',
          kind: 'wear_part',
          averageLifespan: 'Spark plugs 100 hrs · Track pins 1,600 km · Christie rubber tyres 2,400 km',
          minHours: 100,
          maxHours: 800,
          replacementCue: 'Coolant temp > 105 °C under load, chucking rubber on road-wheel rims, or track slack > 50 mm.',
          storageOrCareTip: 'Flush glycol coolant loop and adjust rear idler track tensioner evenly on both flanks after muddy cross-country runs.',
          matchKeywords: ['meteor', 'engine', 'radiator', 'track', 'christie', 'wheel', 'gearbox'],
        },
      ],
    };
  }

  if (id.startsWith('const_')) {
    const isHouse = id === 'const_house_kit_v1';
    return {
      summaryLabel: isHouse
        ? 'Residential House Envelope, Roofing & MEP Maintenance Schedule'
        : 'Construction Material Service Life & Jobsite Tool Care',
      overallServiceLife: isHouse
        ? '50–80+ years concrete/framing · 25–30 yr shingles · 15–20 yr HVAC · 25+ yr doors/windows'
        : '10–50+ years rated IRC/ASTM structural service life with standard weatherproofing',
      shortShelfTag: isHouse ? 'Shingles 25–30 yrs · HVAC filter 90 days · Paint 7–10 yrs' : 'Inspect fasteners yearly · Keep dry before install',
      items: [
        {
          id: 'const_primary_wear',
          partName: isHouse ? 'Architectural Shingles, Caulked Flashing & Weatherstrip' : 'Primary Contact Surface, Fasteners & Protective Finish',
          kind: 'wear_part',
          averageLifespan: isHouse ? '25–30 years roofing · 7–10 years exterior caulk/paint' : '10–30 years depending on UV & moisture exposure',
          minHours: YEAR_H * 5,
          maxHours: YEAR_H * 25,
          replacementCue: 'Check for raised nail heads, cracked sealant joints, blistering paint, or dulled carbide saw teeth.',
          storageOrCareTip: 'Store lumber & drywall flat on dunnage stickers out of standing water; clean steel tools dry and oil lightly.',
          matchKeywords: ['roof', 'wood', 'saw', 'door', 'window', 'pipe', 'wire', 'concrete', 'paint'],
        },
        {
          id: 'const_annual_check',
          partName: 'Structural Tie-Downs, GFCI Protection & Moving Hardware',
          kind: 'care_cycle',
          averageLifespan: 'Annual inspection recommended',
          minHours: YEAR_H,
          maxHours: YEAR_H * 2,
          replacementCue: 'Loose hinges, corroded joist hangers, tripped GFCI test button, or slack torsion springs.',
          storageOrCareTip: 'Test GFCI outlets monthly, flush HVAC condensate lines each spring, and torque tool arbors before cutting.',
          matchKeywords: ['hinge', 'hanger', 'bolt', 'panel', 'gfci', 'fan', 'mixer', 'ladder'],
        },
      ],
    };
  }

  // --- 0D. MUSICIAN STUDIO · INSTRUMENTS & SYNTHESIZERS ---
  if (id.startsWith('inst_') || id.startsWith('keytar_') || catL.includes('instrument')) {
    if (id === 'inst_upright_piano_v1') {
      return {
        summaryLabel: 'Acoustic Upright Piano Care & Action Service',
        overallServiceLife: '50–80+ years soundboard & cast-iron harp',
        shortShelfTag: 'Tune every 6–12 mos · Voicing 3–5 yrs · Felts 15–25 yrs',
        items: [
          {
            id: 'piano_tuning',
            partName: 'Concert Pitch String Tuning (A4 = 440Hz)',
            kind: 'care_cycle',
            averageLifespan: 'Every 6–12 months',
            minHours: 6 * MONTH_H,
            maxHours: YEAR_H,
            replacementCue: 'Beat notes in unisons/octaves after seasonal humidity swings.',
            storageOrCareTip: 'Keep room humidity steady at 40–50% RH away from direct sun or HVAC vents.',
            matchKeywords: ['string', 'harp', 'pin', 'bridge', 'soundboard'],
          },
          {
            id: 'piano_hammers',
            partName: 'Wool Felt Hammers & Keybed Bushings',
            kind: 'wear_part',
            averageLifespan: 'Voicing 3–5 yrs · Replace 15–25 yrs',
            minHours: 3 * YEAR_H,
            maxHours: 20 * YEAR_H,
            replacementCue: 'Deep string grooves causing bright harsh tone or sluggish key repetition.',
            storageOrCareTip: 'Close the fallboard gently after practice to shield wool felts from dust.',
            matchKeywords: ['hammer', 'key', 'felt', 'action', 'damper', 'pedal'],
          },
        ],
      };
    }
    if (id === 'inst_drum_kit_v1') {
      return {
        summaryLabel: 'Acoustic Drum Kit Heads & Hardware Care',
        overallServiceLife: '20–40+ years birch/maple shells',
        shortShelfTag: 'Batter heads 3–9 mos · Reso heads 1–2 yrs · Felts yearly',
        items: [
          {
            id: 'drum_heads',
            partName: 'Snare, Tom & Kick Batter Mylar Heads',
            kind: 'wear_part',
            averageLifespan: '3–9 months active playing',
            minHours: 3 * MONTH_H,
            maxHours: 9 * MONTH_H,
            replacementCue: 'Dented/pitted film, dead overtones, or inability to hold even lug tension.',
            storageOrCareTip: 'Tune tension rods evenly in star-pattern cross order around each hoop.',
            matchKeywords: ['head', 'snare', 'tom', 'kick', 'shell', 'lug'],
          },
          {
            id: 'drum_cymbals',
            partName: 'Bronze Cymbals, Felts & Keyhole Sleeves',
            kind: 'wear_part',
            averageLifespan: 'Sleeves 1 yr · Cymbals 5–15 yrs',
            minHours: YEAR_H,
            maxHours: 12 * YEAR_H,
            replacementCue: 'Worn plastic tilter sleeves or hairline edge cracks from tight wingnuts.',
            storageOrCareTip: 'Always mount cymbals on nylon sleeves and leave wingnuts loose enough to swing freely.',
            matchKeywords: ['cymbal', 'hihat', 'ride', 'crash', 'stand', 'pedal'],
          },
        ],
      };
    }
    if (id === 'inst_electric_guitar_v1') {
      return {
        summaryLabel: '6-String Guitar Strings, Setup & Electronics',
        overallServiceLife: '30–60+ years tonewood body & neck',
        shortShelfTag: 'Strings 1–3 mos · Setup yearly · Frets 8–15 yrs',
        items: [
          {
            id: 'gtr_strings',
            partName: 'Nickel / Bronze Wound Strings (EADGBE)',
            kind: 'wear_part',
            averageLifespan: '4–12 weeks (or ~40 playing hrs)',
            minHours: MONTH_H,
            maxHours: 3 * MONTH_H,
            replacementCue: 'Dull lifeless sustain, oxidized windings, or drifting intonation up the neck.',
            storageOrCareTip: 'Wipe strings down with a clean microfiber cloth after every session.',
            matchKeywords: ['string', 'fret', 'bridge', 'saddle', 'tuner'],
          },
          {
            id: 'gtr_setup',
            partName: 'Truss Rod Setup, Pots & Output Jack',
            kind: 'care_cycle',
            averageLifespan: 'Setup yearly · Frets crown every 8–15 yrs',
            minHours: YEAR_H,
            maxHours: 10 * YEAR_H,
            replacementCue: 'Scratchy volume/tone pots, fret buzz, or worn nut slots.',
            storageOrCareTip: 'Store on a padded stand at 45–55% RH and use contact cleaner sparingly on pots.',
            matchKeywords: ['neck', 'pickup', 'knob', 'jack', 'pickguard', 'body'],
          },
        ],
      };
    }
    if (id === 'inst_violin_v1') {
      return {
        summaryLabel: 'Orchestral Violin & Bow Care',
        overallServiceLife: '100+ years heirloom spruce & maple',
        shortShelfTag: 'Strings 6–12 mos · Bow rehair 6–12 mos · Rosin daily',
        items: [
          {
            id: 'vln_strings',
            partName: 'Synthetic-Core Violin Strings (G-D-A-E)',
            kind: 'wear_part',
            averageLifespan: '6–12 months',
            minHours: 6 * MONTH_H,
            maxHours: YEAR_H,
            replacementCue: 'False fifths, unraveling windings, or brittle metallic tone.',
            storageOrCareTip: 'Replace strings one at a time so the floating spruce soundpost stays upright.',
            matchKeywords: ['string', 'bridge', 'peg', 'fingerboard', 'body'],
          },
          {
            id: 'vln_bow',
            partName: 'Horsehair Bow Rehair & Rosin',
            kind: 'care_cycle',
            averageLifespan: 'Rehair 6–12 mos (loosen after every play)',
            minHours: 6 * MONTH_H,
            maxHours: YEAR_H,
            replacementCue: 'Smooth hair fails to grip rosin or missing strands skew stick tension.',
            storageOrCareTip: 'Always loosen bow hair screw before placing back inside the case.',
            matchKeywords: ['bow', 'hair', 'frog', 'screw', 'tip'],
          },
        ],
      };
    }
    if (id === 'inst_saxophone_v1') {
      return {
        summaryLabel: 'Brass Tenor Saxophone Maintenance',
        overallServiceLife: '30–60+ years lacquered brass body',
        shortShelfTag: 'Reeds 2–4 wks · Cork 1 yr · Pad repad 5–8 yrs',
        items: [
          {
            id: 'sax_reed',
            partName: 'Cane Mouthpiece Reeds & Neck Cork',
            kind: 'wear_part',
            averageLifespan: 'Reeds 2–4 wks · Cork 1–2 yrs',
            minHours: 2 * WEEK_H,
            maxHours: YEAR_H,
            replacementCue: 'Chipped reed tip, stuffy low register, or slipping mouthpiece.',
            storageOrCareTip: 'Rotate 3–4 reeds in a flat reed guard and swab the bore dry after every gig.',
            matchKeywords: ['mouthpiece', 'reed', 'neck', 'cork', 'ligature'],
          },
          {
            id: 'sax_pads',
            partName: 'Leather Key Pads & Needle Springs',
            kind: 'wear_part',
            averageLifespan: '5–8 years (annual leak check)',
            minHours: 5 * YEAR_H,
            maxHours: 8 * YEAR_H,
            replacementCue: 'Hardened pads causing air leaks, sticky G#/C# keys, or fuzzy low Bb.',
            storageOrCareTip: 'Keep horn upright on its padded tripod stand so moisture never pools on lower pads.',
            matchKeywords: ['key', 'pad', 'bell', 'body', 'bow', 'spring'],
          },
        ],
      };
    }
    if (id === 'inst_dj_turntable_v1') {
      return {
        summaryLabel: 'Direct-Drive DJ Turntable Consumables',
        overallServiceLife: '20–35+ years cast chassis & quartz motor',
        shortShelfTag: 'Stylus 500–1,000 hrs · Slipmat 2–5 yrs · Pitch yearly',
        items: [
          {
            id: 'tt_stylus',
            partName: 'Diamond Phono Stylus & Cartridge',
            kind: 'wear_part',
            averageLifespan: '500–1,000 playing hours',
            minHours: 500,
            maxHours: 1000,
            replacementCue: 'Inner-groove sibilance, distortion on loud transients, or record skipping.',
            storageOrCareTip: 'Brush stylus gently back-to-front only and verify tracking force + anti-skate.',
            matchKeywords: ['stylus', 'cartridge', 'headshell', 'tonearm'],
          },
          {
            id: 'tt_motor',
            partName: 'Quartz Direct-Drive Bearing & Pitch Fader',
            kind: 'care_cycle',
            averageLifespan: 'Oil bearing every 2–3 yrs · Fader 5–10 yrs',
            minHours: 2 * YEAR_H,
            maxHours: 8 * YEAR_H,
            replacementCue: 'Strobe dots drifting at 0% pitch lock or scratchy speed response.',
            storageOrCareTip: 'Keep dust cover lowered between sets and wipe vinyl records with carbon brush.',
            matchKeywords: ['platter', 'strobe', 'pitch', 'vinyl', 'motor', 'fader'],
          },
        ],
      };
    }
    if (id === 'inst_xylophone_v1') {
      return {
        summaryLabel: 'Concert Xylophone Bars & Mallets Care',
        overallServiceLife: '25–40+ years tuned tone bars & frame',
        shortShelfTag: 'Cord & felts 2–4 yrs · Mallet heads 1–3 yrs',
        items: [
          {
            id: 'xylo_felts',
            partName: 'Bar Suspension Cords & Felt Cushions',
            kind: 'wear_part',
            averageLifespan: '2–4 years',
            minHours: 2 * YEAR_H,
            maxHours: 4 * YEAR_H,
            replacementCue: 'Muted ring, rattling bars, or flattened nodal felt strips.',
            storageOrCareTip: 'Always strike bars near the center or end—never directly over nodal mounting pegs.',
            matchKeywords: ['bar', 'felt', 'cushion', 'peg', 'frame'],
          },
          {
            id: 'xylo_mallets',
            partName: 'Yarn / Rubber Mallet Balls & Rattan Shafts',
            kind: 'wear_part',
            averageLifespan: '1–3 years',
            minHours: YEAR_H,
            maxHours: 3 * YEAR_H,
            replacementCue: 'Chipped polymer head or splintered birch/rattan shaft.',
            storageOrCareTip: 'Store mallets flat in a padded stick bag to keep shafts straight.',
            matchKeywords: ['mallet', 'ball', 'shaft', 'stick'],
          },
        ],
      };
    }
    // Celestial Laser Harp & Keytar Synth (electronic/optical instruments)
    return {
      summaryLabel: id === 'inst_laser_harp_v1' ? 'Optical Laser Harp & Synth Maintenance' : 'Keytar Synth Keybed & Electronics Care',
      overallServiceLife: '10–18 years chassis & DSP synth engine',
      shortShelfTag: id === 'inst_laser_harp_v1' ? 'Optics 6 mos · Diodes 15k hrs' : 'Keys 1M+ hits · Battery 3–5 yrs',
      items: [
        {
          id: 'synth_active',
          partName: id === 'inst_laser_harp_v1' ? 'Laser Emitter Diodes & Photodiode Lenses' : 'Keybed Velocity Contacts & Ribbon Strip',
          kind: 'wear_part',
          averageLifespan: id === 'inst_laser_harp_v1' ? '15,000–30,000 beam hrs' : '500k–1M key actuations',
          minHours: 5 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: id === 'inst_laser_harp_v1' ? 'Dimmer beam or false-triggered harp string.' : 'Unresponsive velocity curve or dead pitch ribbon spot.',
          storageOrCareTip: id === 'inst_laser_harp_v1' ? 'Wipe optical emitter apertures gently with lens tissue.' : 'Power down and cover keys with dust drape after stage shows.',
          matchKeywords: ['laser', 'beam', 'nozzle', 'key', 'ribbon', 'wheel', 'synth', 'oled'],
        },
        {
          id: 'synth_power',
          partName: id === 'inst_laser_harp_v1' ? 'AC Power Rail & Arch Frame Alignment' : 'Internal Li-Ion / AA Stage Pack & Strap Locks',
          kind: 'battery_fluid',
          averageLifespan: '3–6 years',
          minHours: 3 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Shortened cordless runtime or loose strap button retention.',
          storageOrCareTip: 'Verify strap locks before standing performance and avoid over-discharging batteries.',
          matchKeywords: ['strap', 'battery', 'power', 'arch', 'frame', 'body'],
        },
      ],
    };
  }

  // --- 0E. COMPUTER ENGINEERING · PROCEDURAL PCB & CIRCUIT BOARDS ---
  if (id === 'pcb_board_maker_v1' || catL.includes('electronics & pcb')) {
    return {
      summaryLabel: 'PCB Assembly & Electronics Service Life',
      overallServiceLife: '7–12 years FR-4 & solid-state service life',
      shortShelfTag: 'TIM paste 2–4 yrs · CMOS 3–5 yrs · Caps 6–10 yrs',
      items: [
        {
          id: 'pcb_thermal_paste',
          partName: 'SoC / GPU Thermal Interface Paste (TIM)',
          kind: 'wear_part',
          averageLifespan: '2–4 years (pump-out / dry-out)',
          minHours: 2 * YEAR_H,
          maxHours: 4 * YEAR_H,
          replacementCue: 'Idle/load die junction temperature rises 10–15°C above baseline or thermal throttling triggers early.',
          storageOrCareTip: 'Clean bare silicon die with 99% IPA and apply thin even layer of non-conductive thermal compound.',
          matchKeywords: ['heatsink', 'soc', 'die', 'cpu', 'gpu', 'thermal', 'u1'],
        },
        {
          id: 'pcb_cmos_battery',
          partName: 'CR2032 3V Lithium CMOS / RTC Coin Cell',
          kind: 'battery_fluid',
          averageLifespan: '3–5 years',
          minHours: 3 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'BIOS settings reset on cold boot, real-time clock drifts, or cell voltage drops below 2.75V.',
          storageOrCareTip: 'Disconnect AC mains and wear ESD wrist strap before popping the retaining spring clip.',
          matchKeywords: ['battery', 'cmos', 'cr2032', 'rtc', 'bt1'],
        },
        {
          id: 'pcb_vrm_caps',
          partName: '105°C Solid Polymer VRM Capacitors',
          kind: 'wear_part',
          averageLifespan: '6–10 years (50,000–85,000 hrs @ 65°C)',
          minHours: 6 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Increased VCORE ripple (>45mVpp on scope), coil whine, or bulging/vented aluminum cans.',
          storageOrCareTip: 'Every 10°C reduction in VRM operating temperature roughly doubles capacitor electrolyte life.',
          matchKeywords: ['vrm', 'cap', 'capacitor', 'choke', 'power', 'inductor'],
        },
        {
          id: 'pcb_io_contacts',
          partName: 'Gold-Plated I/O & Edge Finger Contacts',
          kind: 'wear_part',
          averageLifespan: '5,000–10,000 mating cycles',
          minHours: 5 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'Intermittent USB/PCIe link training, oxidized pads, or loose spring retention.',
          storageOrCareTip: 'Handle PCB strictly by ESD-safe edges; clean ENIG gold fingers with lint-free IPA swab.',
          matchKeywords: ['usb', 'pcie', 'gpio', 'header', 'io', 'connector', 'finger'],
        },
        {
          id: 'pcb_flash_wear',
          partName: 'On-Board NAND / SPI Flash Memory Cells',
          kind: 'care_cycle',
          averageLifespan: '5–8 years (300–600 TBW endurance)',
          minHours: 5 * YEAR_H,
          maxHours: 8 * YEAR_H,
          replacementCue: 'SMART wear-leveling indicator drops below 10% remaining spare blocks.',
          storageOrCareTip: 'Keep 15% free space for controller wear-leveling and avoid sustained >70°C controller temps.',
          matchKeywords: ['nand', 'flash', 'nvme', 'm2', 'memory', 'substrate', 'fr4'],
        },
      ],
    };
  }

  // --- 1. LIFE-SAVING & EMERGENCY TRAINERS ---
  if (id === 'emg_wall_aed_station') {
    return {
      summaryLabel: 'Emergency AED Unit & Consumables',
      overallServiceLife: '10–15 years chassis service life',
      shortShelfTag: 'Pads 2–3 yrs · Battery 4–5 yrs',
      items: [
        {
          id: 'aed_pads',
          partName: 'Adhesive Electrode Pads (Adult/Ped)',
          kind: 'wear_part',
          averageLifespan: '2–3 years (sealed)',
          minHours: 2 * YEAR_H,
          maxHours: 3 * YEAR_H,
          replacementCue: 'Hydrogel dries out past expiration date or after a single rescue deployment.',
          storageOrCareTip: 'Keep pouch factory-sealed between 15–35°C; verify date on monthly check.',
          matchKeywords: ['pad', 'electrode', 'sternum', 'apex', 'pouch'],
        },
        {
          id: 'aed_battery',
          partName: 'Lithium Manganese Dioxide Battery',
          kind: 'battery_fluid',
          averageLifespan: '4–5 years standby',
          minHours: 4 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Status indicator chirps/flashes red or battery reaches install-by date.',
          storageOrCareTip: 'Non-rechargeable high-discharge cell (~200 shocks rated); swap immediately after use.',
          matchKeywords: ['battery', 'aed', 'lid', 'unit', 'screen', 'ecg'],
        },
        {
          id: 'aed_strobe',
          partName: 'Cabinet Door Alarm & Strobe Cells',
          kind: 'battery_fluid',
          averageLifespan: '2–3 years',
          minHours: 2 * YEAR_H,
          maxHours: 3 * YEAR_H,
          replacementCue: 'Dim LED strobe or weak siren chirp when cabinet door opens.',
          storageOrCareTip: 'Test door magnet switch briefly during monthly readiness audit.',
          matchKeywords: ['cabinet', 'door', 'strobe', 'alarm'],
        },
        {
          id: 'aed_audit',
          partName: 'Readiness Self-Test Inspection',
          kind: 'inspection',
          averageLifespan: 'Every 30 days',
          minHours: MONTH_H,
          maxHours: MONTH_H,
          replacementCue: 'Log green blinking OK indicator and intact spare pad kit.',
          storageOrCareTip: 'Keep cabinet unobstructed and clearly visible.',
          matchKeywords: ['ready', 'status', 'indicator'],
        },
      ],
    };
  }

  if (id === 'emg_fire_extinguisher_pass') {
    return {
      summaryLabel: 'ABC Fire Extinguisher Service Schedule',
      overallServiceLife: '10–15 years rechargeable cylinder',
      shortShelfTag: 'Check monthly · 6 yr service · 12 yr hydro',
      items: [
        {
          id: 'ext_gauge',
          partName: 'Visual Pressure Gauge & Seal Check',
          kind: 'inspection',
          averageLifespan: 'Every 30 days',
          minHours: MONTH_H,
          maxHours: MONTH_H,
          replacementCue: 'Needle drops out of green zone or plastic tamper pin seal is broken.',
          storageOrCareTip: 'Invert dry-chemical units gently once or twice a year to prevent powder caking.',
          matchKeywords: ['gauge', 'pin', 'seal', 'pressure'],
        },
        {
          id: 'ext_chemical',
          partName: 'ABC Dry-Chemical Powder & O-Rings',
          kind: 'wear_part',
          averageLifespan: '6 years (internal teardown)',
          minHours: 6 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Required NFPA 10 6-year maintenance or immediately after any partial discharge.',
          storageOrCareTip: 'Even a 1-second squeeze leaves powder in the valve seat that slowly bleeds pressure.',
          matchKeywords: ['valve', 'lever', 'siphon', 'powder', 'hose', 'nozzle'],
        },
        {
          id: 'ext_hydro',
          partName: 'Steel Cylinder Hydrostatic Pressure Test',
          kind: 'inspection',
          averageLifespan: '12 years',
          minHours: 12 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'Dents, corrosion pitting, or 12-year stamp expiration.',
          storageOrCareTip: 'Disposable plastic-valve home units are replaced outright at 12 years.',
          matchKeywords: ['cylinder', 'tank', 'shell', 'body'],
        },
      ],
    };
  }

  if (id === 'emg_trauma_autoinjector_kit') {
    return {
      summaryLabel: 'Trauma & Auto-Injector Consumables',
      overallServiceLife: '5+ years pouch · rotate medication annually',
      shortShelfTag: 'Auto-injector 12–18 mos · Gauze 3–5 yrs',
      items: [
        {
          id: 'epi_cartridge',
          partName: 'Epinephrine Auto-Injector Cartridge',
          kind: 'shelf_life',
          averageLifespan: '12–18 months',
          minHours: 12 * MONTH_H,
          maxHours: 18 * MONTH_H,
          replacementCue: 'Solution turns pink/brown, cloudy, precipitates, or passes printed expiry.',
          storageOrCareTip: 'Store at 20–25°C; never leave in a freezing or hot car glovebox.',
          matchKeywords: ['injector', 'cap', 'spring', 'needle', 'epi', 'cartridge'],
        },
        {
          id: 'tq_windlass',
          partName: 'Windlass Tourniquet Strap & Rod',
          kind: 'wear_part',
          averageLifespan: 'Single trauma use · 5–7 yrs stored',
          minHours: 5 * YEAR_H,
          maxHours: 7 * YEAR_H,
          replacementCue: 'Hook-and-loop fraying, UV brittleness, or after any real hemorrhage application.',
          storageOrCareTip: 'Keep a separate blue/marked trainer unit for practice so live straps stay crisp.',
          matchKeywords: ['tourniquet', 'windlass', 'strap', 'clip', 'rod'],
        },
        {
          id: 'hemo_gauze',
          partName: 'Hemostatic Gauze & Chest Seals',
          kind: 'shelf_life',
          averageLifespan: '3–5 years (sterile vacuum)',
          minHours: 3 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Loss of vacuum seal, punctured foil pouch, or expired adhesive.',
          storageOrCareTip: 'Keep flat in a dry trauma pouch away from sharp tools.',
          matchKeywords: ['gauze', 'seal', 'pouch', 'kit'],
        },
      ],
    };
  }

  if (id === 'emg_vehicle_escape_tool') {
    return {
      summaryLabel: 'Vehicle Escape Tool Maintenance',
      overallServiceLife: '10+ years solid tool life',
      shortShelfTag: 'Blade check 5 yrs · Punch 10+ yrs',
      items: [
        {
          id: 'esc_blade',
          partName: 'Recessed Carbon-Steel Seatbelt Blade',
          kind: 'wear_part',
          averageLifespan: '5–10 years standby (1–3 cuts)',
          minHours: 5 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Surface rust spots, lint buildup in slot, or after cutting nylon webbing.',
          storageOrCareTip: 'Wipe with a drop of dry silicone/mineral oil once a year.',
          matchKeywords: ['blade', 'cutter', 'seatbelt', 'slot'],
        },
        {
          id: 'esc_punch',
          partName: 'Spring-Loaded Tungsten Window Punch',
          kind: 'wear_part',
          averageLifespan: '10+ years (50+ actuations)',
          minHours: 10 * YEAR_H,
          maxHours: 15 * YEAR_H,
          replacementCue: 'Sluggish spring return or blunted carbide tip.',
          storageOrCareTip: 'Mount within driver arm’s reach (center console or visor)—never loose in trunk.',
          matchKeywords: ['punch', 'tungsten', 'spring', 'hammer', 'tip'],
        },
      ],
    };
  }

  // --- 2. KITCHEN APPLIANCES & OUTDOOR BBQ / FOOD / BAKERY ---
  if (id === 'appliance_bbq_grill_v1') {
    return {
      summaryLabel: 'Outdoor BBQ Grill & Smoker Maintenance',
      overallServiceLife: '10–15 years outdoor patio service',
      shortShelfTag: '20 lb LP Tank ~18–20 hrs · Flavorizer bars 3–5 yrs',
      items: [
        {
          id: 'bbq_fuel_supply',
          partName: '20 lb LP Propane Cylinder / Hardwood Lump Charcoal',
          kind: 'battery_fluid',
          averageLifespan: '18–20 hrs (LP) · 1–2 cooks per bag (Charcoal/Oak)',
          minHours: 14,
          maxHours: 22,
          replacementCue: 'Low flame height, slow preheat, or white-ash charcoal collapse.',
          storageOrCareTip: 'Store LP cylinders upright outdoors; keep hardwood charcoal dry.',
          matchKeywords: ['propane', 'tank', 'charcoal', 'firebox', 'coal', 'log'],
        },
        {
          id: 'bbq_grease_tray',
          partName: 'Foil Grease Catch Pan & Ash Sweeper Cleanout',
          kind: 'care_cycle',
          averageLifespan: 'Every 3–5 grilling sessions',
          minHours: 3 * DAY_H,
          maxHours: 2 * WEEK_H,
          replacementCue: 'Grease flare-ups beneath grates or choked lower kettle vents.',
          storageOrCareTip: 'Brush grates warm after each cook and coat cast iron lightly with high-smoke-point oil.',
          matchKeywords: ['grate', 'ash', 'grease', 'tray', 'pan'],
        },
        {
          id: 'bbq_flavorizer_bars',
          partName: 'Stainless Flavorizer Heat Tents & Burner Tubes',
          kind: 'wear_part',
          averageLifespan: '3–6 years outdoor exposure',
          minHours: 3 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Uneven yellow flame tips or rusted-through heat tent ridges.',
          storageOrCareTip: 'Use a fitted breathable grill cover after the pit cools completely.',
          matchKeywords: ['flavorizer', 'burner', 'tent', 'manifold', 'tube'],
        },
        {
          id: 'bbq_piezo_igniter',
          partName: 'Piezo Spark Electrode & Analog Lid Bi-Metal Probe',
          kind: 'wear_part',
          averageLifespan: '4–8 years',
          minHours: 4 * YEAR_H,
          maxHours: 8 * YEAR_H,
          replacementCue: 'Weak spark click or lid thermometer lagging > 25°F off grate probe.',
          storageOrCareTip: 'Wipe carbon buildup off the ceramic spark tip each spring.',
          matchKeywords: ['igniter', 'piezo', 'thermometer', 'dial', 'knob'],
        },
      ],
    };
  }

  if (id === 'appliance_toaster_v1') {
    return {
      summaryLabel: 'Countertop Toaster Service & Care',
      overallServiceLife: '6–10 years everyday household use',
      shortShelfTag: 'Coils 5–8 yrs · Empty crumbs every 1–2 wks',
      items: [
        {
          id: 'toaster_crumbs',
          partName: 'Slide-Out Crumb Tray Cleaning',
          kind: 'care_cycle',
          averageLifespan: 'Every 1–2 weeks',
          minHours: WEEK_H,
          maxHours: 2 * WEEK_H,
          replacementCue: 'Burnt toast smell or dark smoke during cycle.',
          storageOrCareTip: 'Unplug and cool completely before sliding out the rear tray.',
          matchKeywords: ['crumb', 'tray'],
        },
        {
          id: 'toaster_coils',
          partName: 'Nichrome Ribbon Heating Elements',
          kind: 'wear_part',
          averageLifespan: '5–8 years (~3,000 cycles)',
          minHours: 5 * YEAR_H,
          maxHours: 8 * YEAR_H,
          replacementCue: 'Uneven browning or one slot side stays cold while glowing.',
          storageOrCareTip: 'Never insert metal forks or knives; mica sheets are fragile.',
          matchKeywords: ['coil', 'heating', 'slot', 'element', 'mica'],
        },
        {
          id: 'toaster_solenoid',
          partName: 'Carriage Latch Solenoid & Shade Sensor',
          kind: 'wear_part',
          averageLifespan: '6–10 years',
          minHours: 6 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Lever refuses to stay down when plugged in or fails to pop up.',
          storageOrCareTip: 'Keep pastry glaze and melted cheese off the carriage guide rails.',
          matchKeywords: ['lever', 'carriage', 'dial', 'shade', 'latch'],
        },
      ],
    };
  }

  if (id === 'food_bread_slice' || id === 'food_artisan_loaf' || id === 'food_artisan_bagel') {
    return {
      summaryLabel: 'Artisan Bakery Shelf Life',
      overallServiceLife: '2–5 days fresh · up to 3 months frozen',
      shortShelfTag: 'Counter 2–4 days · Frozen 3 mos',
      items: [
        {
          id: 'bread_counter',
          partName: 'Room-Temperature Countertop Storage',
          kind: 'shelf_life',
          averageLifespan: '2–4 days (artisan) · 5–7 days (pan)',
          minHours: 2 * DAY_H,
          maxHours: 5 * DAY_H,
          replacementCue: 'Firm staling crust or any visible blue/white mold spots.',
          storageOrCareTip: 'Store cut-side down in a breadbox or paper bag; avoid the fridge (accelerates staling).',
          matchKeywords: ['bread', 'loaf', 'slice', 'bagel', 'crust', 'crumb'],
        },
        {
          id: 'bread_frozen',
          partName: 'Pre-Sliced Freezer Storage',
          kind: 'shelf_life',
          averageLifespan: '2–3 months',
          minHours: 2 * MONTH_H,
          maxHours: 3 * MONTH_H,
          replacementCue: 'Ice crystals or freezer burn dry edges.',
          storageOrCareTip: 'Freeze pre-sliced so slices drop straight into the toaster on Defrost mode.',
          matchKeywords: ['slice', 'bagel', 'toast', 'frozen'],
        },
        {
          id: 'bread_spread',
          partName: 'Butter / Cream Cheese Topping',
          kind: 'shelf_life',
          averageLifespan: '2 hrs room temp · 1–2 wks opened fridge',
          minHours: 2,
          maxHours: 14 * DAY_H,
          replacementCue: 'Sour aroma, separated whey, or surface discoloration.',
          storageOrCareTip: 'Keep dairy spreads chilled at <= 4°C after spreading.',
          matchKeywords: ['butter', 'spread', 'jam', 'cream', 'avocado'],
        },
      ],
    };
  }

  if (id === 'food_artisan_pizza_v1' || id.startsWith('pizza_')) {
    const isStation = id.startsWith('pizza_');
    return {
      summaryLabel: isStation
        ? 'Farm-to-Zaa Cheesemaking & Tomato Mill Care Guide'
        : 'Wood-Fired Artisan Pizza & Farm-to-Zaa Ingredient Shelf Life',
      overallServiceLife: isStation
        ? '15–30+ years copper/stainless cookware · Fresh curd/passata 3–5 days chilled'
        : 'Peak hot 15–30 mins (<= 2 hrs room temp) · 3–4 days chilled · 72h dough ferment',
      shortShelfTag: isStation ? 'Cookware 20+ yrs · Curd/Sauce 4 days' : 'Hot 2 hrs · Fridge 3–4 days',
      items: [
        {
          id: 'pizza_fresh_mozzarella_curd',
          partName: 'Fresh Pasta-Filata Fior di Latte / Stretched Curd',
          kind: 'shelf_life',
          averageLifespan: '3–5 days in salted whey/brine at <= 4°C (drain 2 hrs before 450°C bake)',
          minHours: 3 * DAY_H,
          maxHours: 5 * DAY_H,
          replacementCue: 'Sour lactic bite, slimy rind, or excess free water pooling on dough.',
          storageOrCareTip: 'Pat torn fior di latte dry on paper towels 1–2 hours before baking so it blisters instead of flooding the center.',
          matchKeywords: ['mozzarella', 'curd', 'cheese', 'whey', 'milk', 'kettle'],
        },
        {
          id: 'pizza_milled_tomato_passata',
          partName: 'Passaverdure Milled Tomato Sauce & Dough Ball',
          kind: 'shelf_life',
          averageLifespan: 'Sauce: 4–5 days chilled · Tipo 00 Dough: 48–72 hrs cold ferment at 4°C',
          minHours: 2 * DAY_H,
          maxHours: 5 * DAY_H,
          replacementCue: 'Fermented bubbles in tomato jar or over-proofed collapsed gluten network.',
          storageOrCareTip: 'Mill whole tomatoes without crushing bitter seeds; bring dough balls to room temp 90 mins before hand-stretching.',
          matchKeywords: ['tomato', 'sauce', 'mill', 'dough', 'crust', 'cornicione'],
        },
        {
          id: 'pizza_peel_and_vessels',
          partName: 'Hardwood Pizza Peel, Copper Kettle & Passaverdure Sieve',
          kind: 'care_cycle',
          averageLifespan: '10–30+ years with dry scraping & mineral-oil conditioning',
          minHours: 10 * YEAR_H,
          maxHours: 30 * YEAR_H,
          replacementCue: 'Warped/split wooden peel edge catching raw dough or clogged mill sieve pores.',
          storageOrCareTip: 'Scrape peel dry with a bench knife (never soak wood in dishwater) and rinse tomato mill sieve immediately before pectin dries.',
          matchKeywords: ['peel', 'bench', 'mill', 'beaker', 'kettle', 'can'],
        },
      ],
    };
  }

  if (id.startsWith('food_') || catL.includes('food')) {
    const isFreshRaw = id === 'food_avocado_toast' || id === 'food_caprese_salad' || id === 'food_berry_fruit_parfait';
    return {
      summaryLabel: 'Prepared Dish Freshness & Shelf Life',
      overallServiceLife: isFreshRaw ? 'Best within 2 hours · 1–2 days chilled' : 'Best hot · 3–4 days refrigerated',
      shortShelfTag: isFreshRaw ? 'Fresh 2 hrs · Fridge 1–2 days' : 'Fresh 2 hrs · Fridge 3–4 days',
      items: [
        {
          id: 'dish_serve',
          partName: 'Peak Serving Window (Room Temp)',
          kind: 'shelf_life',
          averageLifespan: 'Up to 2 hours (FDA food safety)',
          minHours: 1,
          maxHours: 2,
          replacementCue: 'Avocado browning, soggy toast/granola, or dish held above 4°C over 2 hrs.',
          storageOrCareTip: 'Plate sauces, glaze, and poached eggs right before serving.',
          matchKeywords: ['toast', 'avocado', 'egg', 'salad', 'parfait', 'skillet', 'roast', 'medley'],
        },
        {
          id: 'dish_fridge',
          partName: 'Airtight Refrigerated Leftovers (<= 4°C)',
          kind: 'shelf_life',
          averageLifespan: isFreshRaw ? '1–2 days' : '3–4 days',
          minHours: isFreshRaw ? DAY_H : 3 * DAY_H,
          maxHours: isFreshRaw ? 2 * DAY_H : 4 * DAY_H,
          replacementCue: 'Off-odor, slimy herbs/veggies, or watery dairy separation.',
          storageOrCareTip: 'Store dressing/balsamic or yogurt separate from crisp bases.',
          matchKeywords: ['tomato', 'mozzarella', 'yogurt', 'berry', 'veggie', 'carrot', 'pepper'],
        },
        {
          id: 'dish_vessel',
          partName: id === 'food_garden_veggie_stirfry' ? 'Cast-Iron Oil Seasoning Layer' : 'Stoneware / Ceramic Glaze',
          kind: 'care_cycle',
          averageLifespan: id === 'food_garden_veggie_stirfry' ? 'Re-oil lightly after every wash' : '10–25+ years',
          minHours: id === 'food_garden_veggie_stirfry' ? DAY_H : 10 * YEAR_H,
          maxHours: id === 'food_garden_veggie_stirfry' ? 7 * DAY_H : 25 * YEAR_H,
          replacementCue: id === 'food_garden_veggie_stirfry' ? 'Dull gray iron spots or food sticking.' : 'Deep crazing cracks or chipped rim.',
          storageOrCareTip: id === 'food_garden_veggie_stirfry' ? 'Dry on low heat and wipe a thin coat of high-smoke-point oil.' : 'Avoid sudden thermal shock from freezer to hot oven.',
          matchKeywords: ['skillet', 'pan', 'bowl', 'plate', 'sheet', 'tray'],
        },
      ],
    };
  }

  // --- 3. LIVESTOCK COW ---
  if (id === 'livestock_cow_v1' || id === 'livestock_horse_v1' || catL.includes('livestock')) {
    return {
      summaryLabel: 'Pasture Cow Lifespan, Care & Cuts Storage',
      overallServiceLife: '15–20 years as a cared-for pet companion',
      shortShelfTag: 'Pet life 15–20 yrs · Hooves 6–12 mos',
      items: [
        {
          id: 'cow_hooves',
          partName: 'Cloven Hoof Trimming & Check',
          kind: 'care_cycle',
          averageLifespan: 'Every 6–12 months',
          minHours: 6 * MONTH_H,
          maxHours: YEAR_H,
          replacementCue: 'Overgrown toes, uneven gait, or soft pasture mud buildup.',
          storageOrCareTip: 'Provide dry standing bedding and regular mineral salt access.',
          matchKeywords: ['hoof', 'hooves', 'leg', 'shank'],
        },
        {
          id: 'cow_saddle',
          partName: 'Leather Ranch Saddle & Girth Conditioning',
          kind: 'care_cycle',
          averageLifespan: 'Condition every 3–6 mos (15–30 yr leather life)',
          minHours: 3 * MONTH_H,
          maxHours: 6 * MONTH_H,
          replacementCue: 'Dry cracked cinch leather, stretched billet holes, or rusted stirrup rivets.',
          storageOrCareTip: 'Wipe sweat off wool blanket and treat leather with saddle soap + balm.',
          matchKeywords: ['saddle', 'stirrup', 'blanket', 'rein', 'leather'],
        },
        {
          id: 'cow_cuts_fridge',
          partName: 'Fresh Primal / Retail Beef Cuts (Chilled)',
          kind: 'shelf_life',
          averageLifespan: '3–5 days fridge · 6–12 months frozen',
          minHours: 3 * DAY_H,
          maxHours: 5 * DAY_H,
          replacementCue: 'Sticky surface, sour odor, or gray-green spoilage (ground beef: 1–2 days fridge).',
          storageOrCareTip: 'Keep on lowest fridge shelf at 0–2°C; vacuum-seal before freezing for up to 1 year.',
          matchKeywords: ['primal', 'rib', 'loin', 'chuck', 'sirloin', 'brisket', 'round', 'flank'],
        },
      ],
    };
  }

  // --- 4. AVIATION & AIRCRAFT ---
  if (
    id === 'aircraft_boeing_747' ||
    id.includes('vtol') ||
    id.includes('helicopter') ||
    id.startsWith('heli_') ||
    catL.includes('aerospace') ||
    catL.includes('rotorcraft')
  ) {
    return {
      summaryLabel: 'Aircraft Consumables & Overhaul Intervals',
      overallServiceLife: '25–30 years (~35,000 pressurization cycles)',
      shortShelfTag: 'Tires 250 ldgs · Brakes 1.5k ldgs · C-Check 20 mos',
      items: [
        {
          id: 'air_tires',
          partName: 'Main Landing Gear Tires (Retread Cycle)',
          kind: 'wear_part',
          averageLifespan: '200–300 landings',
          minHours: 600,
          maxHours: 1200,
          replacementCue: 'Tread worn to groove bottom, flat-spotting, or sidewall cuts.',
          storageOrCareTip: 'Nitrogen-inflated (~200 psi) to prevent moisture expansion and wheel-well fire.',
          matchKeywords: ['gear', 'wheel', 'tire', 'bogie', 'landing'],
        },
        {
          id: 'air_brakes',
          partName: 'Carbon-Carbon Multi-Disc Brakes',
          kind: 'wear_part',
          averageLifespan: '1,200–2,000 landings',
          minHours: 3000,
          maxHours: 6000,
          replacementCue: 'Wear indicator pin flush with housing under brake pressure.',
          storageOrCareTip: 'Use thrust reversers on long runways to reduce brake thermal wear.',
          matchKeywords: ['brake', 'gear', 'reverser'],
        },
        {
          id: 'air_turbine',
          partName: 'Turbofan / Rotor Gearbox Oil & Hot Section',
          kind: 'inspection',
          averageLifespan: '500 hrs oil · 15,000–25,000 hrs overhaul',
          minHours: 500,
          maxHours: 20000,
          replacementCue: 'Elevated EGT margin drop, chip-detector alert, or borescope blade pitting.',
          storageOrCareTip: 'Monitor N1 vibration and EGT margins on every takeoff roll.',
          matchKeywords: ['engine', 'fan', 'turbofan', 'rotor', 'blade', 'nacelle'],
        },
        {
          id: 'air_check',
          partName: 'Airframe Structural C-Check Inspection',
          kind: 'inspection',
          averageLifespan: '18–24 months (or ~6,000 flight hrs)',
          minHours: 18 * MONTH_H,
          maxHours: 24 * MONTH_H,
          replacementCue: 'Scheduled hangar stripdown for hydraulics, control cables, and fuselage skins.',
          storageOrCareTip: 'Door seals, oxygen generators (12–15 yrs), and slide cartridges verified per cycle.',
          matchKeywords: ['fuselage', 'wing', 'door', 'flap', 'spoiler', 'cabin'],
        },
      ],
    };
  }

  // --- 5. CUTAWAY ENGINES & POWERTRAINS ---
  if (id.startsWith('eng_') || catL.includes('engine')) {
    const isRotary = id.includes('wankel');
    const isJet = id.includes('turbofan');
    if (isJet) {
      return {
        summaryLabel: 'High-Bypass Turbofan Service Life',
        overallServiceLife: '20–30 years with modular shop visits',
        shortShelfTag: 'Igniters 2k hrs · HPT Blades 15k–20k hrs',
        items: [
          {
            id: 'jet_oil',
            partName: 'Synthetic Turbine Oil & Chip Filter',
            kind: 'battery_fluid',
            averageLifespan: '500–1,000 flight hours',
            minHours: 500,
            maxHours: 1000,
            replacementCue: 'Magnetic chip detector warning or high oil scavenge temperature.',
            storageOrCareTip: 'Top off only with matching MIL-PRF-23699 synthetic turbine oil.',
            matchKeywords: ['shaft', 'bearing', 'oil', 'core'],
          },
          {
            id: 'jet_igniters',
            partName: 'Combustor Igniter Plugs & Fuel Nozzles',
            kind: 'wear_part',
            averageLifespan: '2,000–4,000 flight hours',
            minHours: 2000,
            maxHours: 4000,
            replacementCue: 'Slow light-off during start or hot streaks on borescope.',
            storageOrCareTip: 'Keep fuel free of water/microbial growth with regular sumps.',
            matchKeywords: ['combustor', 'igniter', 'nozzle', 'burner'],
          },
          {
            id: 'jet_hpt',
            partName: 'Single-Crystal HPT Blades (Hot Section)',
            kind: 'wear_part',
            averageLifespan: '15,000–25,000 flight hours',
            minHours: 15000,
            maxHours: 25000,
            replacementCue: 'Thermal barrier coating spalling or diminishing EGT margin.',
            storageOrCareTip: 'Derated takeoffs dramatically extend hot-section blade life.',
            matchKeywords: ['turbine', 'blade', 'fan', 'compressor'],
          },
        ],
      };
    }

    return {
      summaryLabel: isRotary ? 'Wankel Rotary Maintenance Intervals' : 'Piston Engine Consumables & Wear Parts',
      overallServiceLife: isRotary ? '80k–130k mi before apex seal rebuild' : '200,000+ mi block life with service',
      shortShelfTag: isRotary ? 'Oil 3k mi · Plugs 15k mi · Apex seals 80k mi' : 'Oil 5k mi · Plugs 60k mi · Belt 90k mi',
      items: [
        {
          id: 'eng_oil',
          partName: 'Engine Oil & Spin-On Filter',
          kind: 'battery_fluid',
          averageLifespan: isRotary ? '3,000 mi / 4–6 mos' : '5,000–7,500 mi / 6–12 mos',
          minHours: 4 * MONTH_H,
          maxHours: YEAR_H,
          replacementCue: 'Dark gritty oil on dipstick or oil-life monitor reaches 10%.',
          storageOrCareTip: isRotary
            ? 'Rotary oil-metering pumps burn oil by design—check dipstick every 2nd fuel fill.'
            : 'Full synthetic resists thermal shear on high-RPM pulls.',
          matchKeywords: ['crank', 'block', 'oil', 'pan', 'sump'],
        },
        {
          id: 'eng_plugs',
          partName: isRotary ? 'Leading & Trailing Spark Plugs' : 'Iridium Spark Plugs & Ignition Coils',
          kind: 'wear_part',
          averageLifespan: isRotary ? '15,000–20,000 mi' : '60,000–100,000 mi',
          minHours: 2 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Cold-start misfire, rough idle, or sluggish throttle response.',
          storageOrCareTip: 'Torque to spec on a cool aluminum cylinder head.',
          matchKeywords: ['spark', 'head', 'cam', 'valve', 'rotor'],
        },
        {
          id: 'eng_seals',
          partName: isRotary ? 'Rotor Apex & Side Seals' : 'Timing Belt / Water Pump & Piston Rings',
          kind: 'wear_part',
          averageLifespan: isRotary ? '60,000–100,000 mi' : '60,000–100,000 mi (belt)',
          minHours: 5 * YEAR_H,
          maxHours: 8 * YEAR_H,
          replacementCue: isRotary ? 'Hard hot restarts and low compression test across rotor faces.' : 'Rubber cracking on timing belt or coolant weep at pump.',
          storageOrCareTip: isRotary ? 'Let engine reach full operating temp before shutting off to avoid flooding.' : 'Never overrun an interference engine timing belt interval.',
          matchKeywords: ['piston', 'belt', 'chain', 'rotor', 'apex', 'seal', 'flywheel'],
        },
      ],
    };
  }

  // --- 6. VEHICLE CONTROLS (SHIFTERS, SWITCHES, KNOBS, BUTTONS) ---
  // Must run BEFORE Complete Vehicles so "Vehicle Controls" never matches catL.includes('vehicle')!
  if (id.startsWith('ctrl_') || catL.includes('vehicle control')) {
    return {
      summaryLabel: 'Control Module Mechanical Lifespan',
      overallServiceLife: '10–20 years cockpit service life',
      shortShelfTag: 'Switches 1M+ cycles · Bushings 80k–120k mi',
      items: [
        {
          id: 'ctrl_switch',
          partName: 'Internal Tactile Microswitches / Contacts',
          kind: 'wear_part',
          averageLifespan: '500,000–5,000,000 cycles',
          minHours: 8 * YEAR_H,
          maxHours: 15 * YEAR_H,
          replacementCue: 'Double-triggering, intermittent signal, or soft detent click.',
          storageOrCareTip: 'Sealed IP67 switch housings resist cockpit dust and moisture.',
          matchKeywords: ['switch', 'button', 'toggle', 'plunger', 'detent', 'knob'],
        },
        {
          id: 'ctrl_bushing',
          partName: 'Shift Linkage Bushings & Return Springs',
          kind: 'wear_part',
          averageLifespan: '80,000–120,000 mi (5–10 yrs)',
          minHours: 5 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Sloppy neutral play or weak self-centering snap.',
          storageOrCareTip: 'Apply light synthetic PTFE grease to spherical pivot joints.',
          matchKeywords: ['shifter', 'gate', 'lever', 'spring', 'boot'],
        },
      ],
    };
  }

  // --- 7. COMPLETE VEHICLES, MOTORCYCLES & HEAVY EQUIPMENT ---
  if (
    id === 'vehicle_complete_v8' ||
    id === 'motorcycle_complete_v2' ||
    id === 'tire_wheel' ||
    id.startsWith('moto_') ||
    id.includes('tractor') ||
    id.includes('excavator') ||
    catL === 'complete vehicles' ||
    catL.includes('motorcycle') ||
    catL.includes('heavy equipment')
  ) {
    const isMoto = id.includes('motorcycle') || id.startsWith('moto_') || catL.includes('motorcycle');
    const isHeavy = id.includes('tractor') || id.includes('excavator') || catL.includes('heavy');
    return {
      summaryLabel: isMoto
        ? 'Motorcycle Wear Parts & Service'
        : isHeavy
          ? 'Heavy Machinery Consumables'
          : 'Vehicle Wear Parts & Maintenance',
      overallServiceLife: isHeavy ? '8,000–15,000 operating hrs' : '10–20 years chassis life',
      shortShelfTag: isMoto
        ? 'Tires 6k–12k mi · Chain 15k mi · Oil 4k mi'
        : isHeavy
          ? 'Hydraulic oil 1k hrs · Teeth 400 hrs'
          : 'Tires 45k mi · Brakes 40k mi · Battery 4 yrs',
      items: [
        {
          id: 'veh_tires',
          partName: isHeavy ? 'Tracks / Bucket Wear Teeth' : 'Tires & Rubber Tread',
          kind: 'wear_part',
          averageLifespan: isMoto ? '6,000–12,000 mi' : isHeavy ? '400–800 digging hrs' : '40,000–60,000 mi (5–6 yrs)',
          minHours: 2 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Tread reaches 2/32" wear bars or rubber sidewall dry-rot past 6 years.',
          storageOrCareTip: 'Check cold tire pressure monthly and rotate every 5k–7.5k miles.',
          matchKeywords: ['tire', 'wheel', 'track', 'bucket', 'tread'],
        },
        {
          id: 'veh_brakes',
          partName: isHeavy ? 'Hydraulic Cylinder Seals & Hoses' : 'Brake Pads & Fluid',
          kind: 'wear_part',
          averageLifespan: isHeavy ? '1,500–3,000 hrs' : '30,000–50,000 mi (fluid 2–3 yrs)',
          minHours: 2 * YEAR_H,
          maxHours: 4 * YEAR_H,
          replacementCue: isHeavy ? 'Oil weeping around boom pistons or abraded hose braid.' : 'Squealing wear tabs, longer stopping distance, or < 3 mm pad material.',
          storageOrCareTip: 'Flush hygroscopic DOT brake fluid every 2–3 years to prevent caliper corrosion.',
          matchKeywords: ['brake', 'caliper', 'rotor', 'hydraulic', 'boom', 'suspension'],
        },
        {
          id: 'veh_battery',
          partName: isMoto ? 'Drive Chain, Sprockets & AGM Battery' : '12V Starter Battery & Wipers/Filters',
          kind: 'battery_fluid',
          averageLifespan: isMoto ? 'Chain 15k–20k mi · Battery 3–4 yrs' : '3–5 years battery · 6–12 mos wipers',
          minHours: 3 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Slow cold-crank starter sound or resting voltage below 12.2V.',
          storageOrCareTip: 'Use a smart trickle tender if parked for more than 3 weeks.',
          matchKeywords: ['battery', 'chain', 'cab', 'engine', 'filter'],
        },
      ],
    };
  }

  // --- 8. ARMORY & TACTICAL ---
  if (id.startsWith('wpn_') || catL.includes('weapon') || catL.includes('armory')) {
    return {
      summaryLabel: 'Armory Wear Parts & Spring Intervals',
      overallServiceLife: '25,000–50,000+ rounds receiver life',
      shortShelfTag: 'Springs 5k rds · Barrel 15k rds · Optic cell 3–5 yrs',
      items: [
        {
          id: 'wpn_spring',
          partName: 'Recoil / Action & Magazine Springs',
          kind: 'wear_part',
          averageLifespan: '5,000–7,500 rounds',
          minHours: 2 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Sluggish bolt return, failure to lock open on last round, or shortened free length.',
          storageOrCareTip: 'Replace recoil and extractor springs proactively on schedule.',
          matchKeywords: ['bolt', 'spring', 'mag', 'magazine', 'slide', 'receiver'],
        },
        {
          id: 'wpn_barrel',
          partName: 'Rifled Barrel Throat & Gas Rings',
          kind: 'wear_part',
          averageLifespan: '10,000–20,000 rounds (gas rings 5k)',
          minHours: 5 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'Opening group sizes (> 2× baseline MOA) or keyholing impacts.',
          storageOrCareTip: 'Clean bore lightly after corrosive or high-volume suppressed strings.',
          matchKeywords: ['barrel', 'muzzle', 'suppressor', 'flash'],
        },
        {
          id: 'wpn_optic',
          partName: 'Optic Coin Cell Battery (CR2032)',
          kind: 'battery_fluid',
          averageLifespan: '2–5 years (20k–50k hrs LED)',
          minHours: 20000,
          maxHours: 50000,
          replacementCue: 'Dimming reticle at daylight brightness settings.',
          storageOrCareTip: 'Swap battery annually on a fixed date so it never leaks inside the cap.',
          matchKeywords: ['optic', 'sight', 'dot', 'scope', 'laser', 'thermal'],
        },
      ],
    };
  }

  // --- 9. FRUITS (38 LIVING BOTANICALS) ---
  if (id.startsWith('fruit_') || id === 'apple_tree_v2' || catL === 'fruits') {
    if (id === 'apple_tree_v2') {
      return {
        summaryLabel: 'Orchard Apple Tree Lifespan & Harvest',
        overallServiceLife: '35–50+ years productive tree life',
        shortShelfTag: 'Tree 35–50 yrs · Picked apples 4–6 wks chilled',
        items: [
          {
            id: 'tree_prune',
            partName: 'Annual Dormant Winter Pruning',
            kind: 'care_cycle',
            averageLifespan: 'Once per year (late winter)',
            minHours: YEAR_H,
            maxHours: YEAR_H,
            replacementCue: 'Crossing branches shading interior fruiting spurs.',
            storageOrCareTip: 'Open vase canopy improves airflow and fruit coloration.',
            matchKeywords: ['trunk', 'branch', 'canopy', 'tree'],
          },
          {
            id: 'tree_harvest',
            partName: 'Harvested Orchard Apples',
            kind: 'shelf_life',
            averageLifespan: '5–7 days counter · 4–6 weeks crisper',
            minHours: 5 * DAY_H,
            maxHours: 42 * DAY_H,
            replacementCue: 'Mealy flesh, wrinkled skin, or bruised soft spots.',
            storageOrCareTip: 'Store away from leafy greens—apples emit ethylene ripening gas.',
            matchKeywords: ['apple', 'fruit', 'crate'],
          },
        ],
      };
    }

    const isSoft = SOFT_BERRIES.has(id);
    const isHard = HARD_LONG_FRUITS.has(id);
    return {
      summaryLabel: 'Fresh Fruit Shelf Life & Storage',
      overallServiceLife: isSoft
        ? '2–5 days refrigerated (delicate berry)'
        : isHard
          ? '1–2 wks counter · 3–6 wks crisper'
          : '3–5 days counter · 5–10 days fridge',
      shortShelfTag: isSoft ? 'Fridge 2–5 days · Freeze 8 mos' : isHard ? 'Fridge 3–6 wks' : 'Counter 3–5 days · Fridge 1 wk',
      items: [
        {
          id: 'fruit_counter',
          partName: 'Countertop Ripening Window',
          kind: 'shelf_life',
          averageLifespan: isSoft ? '1–2 days max' : isHard ? '7–14 days' : '3–5 days until ripe',
          minHours: isSoft ? DAY_H : isHard ? 7 * DAY_H : 3 * DAY_H,
          maxHours: isSoft ? 2 * DAY_H : isHard ? 14 * DAY_H : 5 * DAY_H,
          replacementCue: 'Fermented sweet smell, weeping juice, or mushy bruised skin.',
          storageOrCareTip: isSoft ? 'Wait to wash berries until right before eating.' : 'Move to refrigerator once fragrant and gently yielding.',
          matchKeywords: ['fruit', 'berry', 'skin', 'flesh'],
        },
        {
          id: 'fruit_fridge',
          partName: 'Crisper Drawer Refrigeration (2–4°C)',
          kind: 'shelf_life',
          averageLifespan: isSoft ? '3–5 days' : isHard ? '3–6 weeks' : '5–10 days',
          minHours: isSoft ? 3 * DAY_H : isHard ? 21 * DAY_H : 5 * DAY_H,
          maxHours: isSoft ? 5 * DAY_H : isHard ? 42 * DAY_H : 10 * DAY_H,
          replacementCue: 'Fuzzy mold spots or shriveled skin.',
          storageOrCareTip: 'Line berry containers with a dry paper towel to absorb condensation.',
          matchKeywords: ['fruit', 'harvest', 'leaf'],
        },
        {
          id: 'fruit_freeze',
          partName: 'Frozen Fruit (Smoothies & Baking)',
          kind: 'shelf_life',
          averageLifespan: '8–12 months at -18°C',
          minHours: 8 * MONTH_H,
          maxHours: 12 * MONTH_H,
          replacementCue: 'Heavy freezer frost or dull oxidized color.',
          storageOrCareTip: 'Flash-freeze in a single layer on a tray before bagging.',
          matchKeywords: ['frozen', 'smoothie'],
        },
      ],
    };
  }

  // --- 10. VEGETABLES (47 LIVING BOTANICALS) ---
  if (id.startsWith('veg_') || catL === 'vegetables') {
    const isRoot = ROOT_AND_SQUASH_VEGS.has(id);
    const isLeafy = LEAFY_VEGS.has(id);
    return {
      summaryLabel: 'Fresh Vegetable Shelf Life & Storage',
      overallServiceLife: isRoot
        ? '3–8 weeks cool dark pantry/crisper'
        : isLeafy
          ? '4–7 days high-humidity crisper'
          : '5–12 days refrigerated',
      shortShelfTag: isRoot ? 'Cool pantry 3–8 wks' : isLeafy ? 'Crisper 4–7 days' : 'Fridge 5–12 days',
      items: [
        {
          id: 'veg_fresh',
          partName: isRoot ? 'Cool Dark Pantry / Cellar (10–15°C)' : 'High-Humidity Crisper Drawer',
          kind: 'shelf_life',
          averageLifespan: isRoot ? '3–8 weeks' : isLeafy ? '4–7 days' : '5–12 days',
          minHours: isRoot ? 21 * DAY_H : isLeafy ? 4 * DAY_H : 5 * DAY_H,
          maxHours: isRoot ? 56 * DAY_H : isLeafy ? 7 * DAY_H : 12 * DAY_H,
          replacementCue: isRoot ? 'Soft wrinkling, greening (potatoes), or sprouting.' : 'Wilted slimy leaves or dark sunken spots.',
          storageOrCareTip: isRoot
            ? 'Keep onions and potatoes separate—onions accelerate potato sprouting.'
            : 'Wrap washed greens lightly in a damp towel inside a vented bag.',
          matchKeywords: ['veg', 'root', 'leaf', 'stem', 'crown'],
        },
        {
          id: 'veg_cut',
          partName: 'Pre-Chopped / Prepped Storage',
          kind: 'shelf_life',
          averageLifespan: '2–4 days chilled',
          minHours: 2 * DAY_H,
          maxHours: 4 * DAY_H,
          replacementCue: 'Dry chalky edges or sour moisture in container.',
          storageOrCareTip: 'Submerge cut carrot or celery sticks in cold water to keep crisp.',
          matchKeywords: ['slice', 'chop', 'cut'],
        },
      ],
    };
  }

  // --- 11. FURNITURE (SEATING & TABLES) ---
  if (id.startsWith('seat_') || catL.includes('seating')) {
    const isOffice = id.includes('office') || id.includes('gaming') || id.includes('stool');
    return {
      summaryLabel: 'Seating Wear Parts & Upholstery Care',
      overallServiceLife: '10–18 years frame life',
      shortShelfTag: isOffice ? 'Gas lift 5–8 yrs · Casters 5 yrs' : 'Foam 7–12 yrs · Frame 15+ yrs',
      items: [
        {
          id: 'seat_foam',
          partName: 'High-Resilience Seat Cushion Foam',
          kind: 'wear_part',
          averageLifespan: '7–12 years daily sitting',
          minHours: 7 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'Permanent center sag (> 2.5 cm) or bottoming out on webbing.',
          storageOrCareTip: 'Flip and rotate removable cushions every 3 months for even wear.',
          matchKeywords: ['cushion', 'seat', 'backrest', 'foam', 'sofa', 'pillow'],
        },
        {
          id: 'seat_mech',
          partName: isOffice ? 'Class-4 Pneumatic Gas Lift & Casters' : 'Recline / Swivel Linkage & Fabric Care',
          kind: 'wear_part',
          averageLifespan: isOffice ? '5–8 years' : '8–15 years',
          minHours: 5 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: isOffice ? 'Chair slowly sinks under weight or casters flat-spot.' : 'Creaking hinge bolts or dry leather grain.',
          storageOrCareTip: isOffice ? 'Clean hair/lint from caster axles twice a year.' : 'Condition leather every 6–12 months; keep out of direct UV sun.',
          matchKeywords: ['base', 'cylinder', 'caster', 'recline', 'hinge', 'arm', 'leg'],
        },
      ],
    };
  }

  if (id.startsWith('table_') || catL.includes('table')) {
    const isStanding = id.includes('standing');
    return {
      summaryLabel: 'Table Surface & Hardware Lifespan',
      overallServiceLife: '15–30+ years solid structure',
      shortShelfTag: isStanding ? 'Actuators 8–12 yrs · Finish 5 yrs' : 'Finish coat 5–10 yrs · Hardware 20+ yrs',
      items: [
        {
          id: 'tbl_finish',
          partName: 'Top Protective Oil / Lacquer Finish',
          kind: 'care_cycle',
          averageLifespan: '3–7 years (re-oil wood annually)',
          minHours: 3 * YEAR_H,
          maxHours: 7 * YEAR_H,
          replacementCue: 'Water beads no longer form, dull heat rings, or micro-scratches.',
          storageOrCareTip: 'Use coasters under hot mugs and wipe standing spills promptly.',
          matchKeywords: ['top', 'tabletop', 'surface', 'leaf', 'wood'],
        },
        {
          id: 'tbl_mech',
          partName: isStanding ? 'Dual-Motor Lifting Columns' : 'Extension Slides & Leveling Glides',
          kind: 'wear_part',
          averageLifespan: isStanding ? '8–12 years (~15,000 lifts)' : '15–25 years',
          minHours: 8 * YEAR_H,
          maxHours: 20 * YEAR_H,
          replacementCue: isStanding ? 'Uneven left/right height sync or motor strain.' : 'Sticky leaf tracks or worn felt floor pads.',
          storageOrCareTip: 'Replace adhesive felt floor pads every 1–2 years to protect hardwood.',
          matchKeywords: ['leg', 'slide', 'motor', 'drawer', 'base'],
        },
      ],
    };
  }

  // --- 12. SECURITY LOCKS, FRAMES, PLANTS & OTHER STUDIO OBJECTS ---
  if (id.includes('keypad') || catL.includes('security')) {
    return {
      summaryLabel: 'Smart Keypad Lock Service Life',
      overallServiceLife: '10–15 years lock chassis',
      shortShelfTag: 'Batteries 12–18 mos · Bolt lube yearly',
      items: [
        {
          id: 'lock_batt',
          partName: '4× AA Alkaline / Lithium Batteries',
          kind: 'battery_fluid',
          averageLifespan: '12–18 months (~5,000 unlocks)',
          minHours: 12 * MONTH_H,
          maxHours: 18 * MONTH_H,
          replacementCue: 'Low-battery chirp or slower deadbolt motor throw.',
          storageOrCareTip: 'Use lithium AA cells in freezing outdoor climates.',
          matchKeywords: ['keypad', 'battery', 'button', 'panel'],
        },
        {
          id: 'lock_bolt',
          partName: 'Deadbolt Throw & Dry Graphite Lube',
          kind: 'care_cycle',
          averageLifespan: 'Inspect & lubricate yearly',
          minHours: YEAR_H,
          maxHours: YEAR_H,
          replacementCue: 'Bolt rubs strike plate or motor jams on lock.',
          storageOrCareTip: 'Use dry PTFE or graphite—never wet oil that attracts grit.',
          matchKeywords: ['deadbolt', 'bolt', 'latch', 'cylinder'],
        },
      ],
    };
  }

  if (id.startsWith('frame_') || catL.includes('frame')) {
    return {
      summaryLabel: 'Art & Photo Frame Archival Lifespan',
      overallServiceLife: '20–50+ years archival display',
      shortShelfTag: 'Print 25–100 yrs · Hanging wire check 5 yrs',
      items: [
        {
          id: 'frame_print',
          partName: 'Archival Photo Print & Acid-Free Mat',
          kind: 'shelf_life',
          averageLifespan: '25–100 years (UV-protected glazing)',
          minHours: 25 * YEAR_H,
          maxHours: 100 * YEAR_H,
          replacementCue: 'Color shift or yellowing mat bevel from direct sunlight.',
          storageOrCareTip: 'Hang away from direct afternoon window UV and humid bathrooms.',
          matchKeywords: ['photo', 'mat', 'glass', 'acrylic', 'print'],
        },
        {
          id: 'frame_hardware',
          partName: 'Wall Anchors & Braided Hanging Wire',
          kind: 'inspection',
          averageLifespan: '5–10 year check',
          minHours: 5 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Kinked steel wire or loose drywall anchor screw.',
          storageOrCareTip: 'Use dual D-rings on frames heavier than 4 kg.',
          matchKeywords: ['frame', 'back', 'stand', 'hanger'],
        },
      ],
    };
  }

  if (id.includes('planter') || id === 'apple_harvest_crate' || catL.includes('botanical')) {
    return {
      summaryLabel: 'Potted Plant & Soil Care Cycle',
      overallServiceLife: '2–10+ years perennial foliage',
      shortShelfTag: 'Water 3–7 days · Fresh potting mix 1–2 yrs',
      items: [
        {
          id: 'plant_water',
          partName: 'Watering & Nutrient Feeding',
          kind: 'care_cycle',
          averageLifespan: 'Water 3–7 days · Feed every 4 wks',
          minHours: 3 * DAY_H,
          maxHours: 7 * DAY_H,
          replacementCue: 'Top 2–3 cm of soil dry to touch or slightly drooping leaves.',
          storageOrCareTip: 'Empty saucer standing water after 15 min to prevent root rot.',
          matchKeywords: ['flower', 'leaf', 'vine', 'bloom', 'soil'],
        },
        {
          id: 'plant_soil',
          partName: 'Potting Mix Refresh / Repotting',
          kind: 'wear_part',
          averageLifespan: '1–2 years',
          minHours: YEAR_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Roots circling drainage holes or water runs straight through compacted soil.',
          storageOrCareTip: 'Step up pot diameter by 2–5 cm with well-draining perlite mix.',
          matchKeywords: ['planter', 'pot', 'vessel', 'soil'],
        },
      ],
    };
  }

  // --- 13. FALLBACK FOR ARCHITECTURAL / INSTRUMENTS / CORE PROCEDURAL FAMILIES ---
  if (id.includes('trex')) {
    return {
      summaryLabel: 'Tyrannosaurus Rex Biological Lifespan & Care',
      overallServiceLife: '25–30 years estimated natural lifespan',
      shortShelfTag: 'Life 25–30 yrs · Tooth shedding every 1–2 yrs',
      items: [
        {
          id: 'trex_teeth',
          partName: 'Serrated Teeth (Continuous Polyphyodont Replacement)',
          kind: 'care_cycle',
          averageLifespan: '1–2 years per tooth cycle',
          minHours: YEAR_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Worn serrations or shed rootless crown replaced by erupting bud.',
          storageOrCareTip: 'Fossil histology shows steady replacement across all ~60 jaw sockets.',
          matchKeywords: ['jaw', 'head', 'tooth', 'teeth', 'skull'],
        },
        {
          id: 'trex_claws',
          partName: 'Keratin Claw Sheaths & Foot Pads',
          kind: 'wear_part',
          averageLifespan: '6–12 months continuous wear/regrowth',
          minHours: 6 * MONTH_H,
          maxHours: YEAR_H,
          replacementCue: 'Cracked outer keratin sheath or heavy heel-pad abrasion on rocky terrain.',
          storageOrCareTip: 'Natural substrate foraging keeps weight-bearing toe claws evenly worn.',
          matchKeywords: ['leg', 'foot', 'claw', 'toe', 'hip', 'tail'],
        },
      ],
    };
  }

  const isSoft = recipe.family === 'soft_body_xpbd' || nameL.includes('cloth') || nameL.includes('sail');
  const isCreature = recipe.family === 'creature_ik' || id.includes('brachio') || catL.includes('creature');
  if (isSoft) {
    return {
      summaryLabel: 'Textile & Soft-Body Material Lifespan',
      overallServiceLife: '5–12 years active textile wear',
      shortShelfTag: 'UV fabric 5–8 yrs · Stitch & grommet check yearly',
      items: [
        {
          id: 'soft_weave',
          partName: 'Woven Fabric & UV Coating',
          kind: 'wear_part',
          averageLifespan: '5–10 years',
          minHours: 5 * YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Faded dye, thinning high-tension seams, or frayed hem edges.',
          storageOrCareTip: 'Wash cool and air-dry away from intense midday UV.',
          matchKeywords: ['cloth', 'fabric', 'sail', 'mesh', 'drape'],
        },
        {
          id: 'soft_seams',
          partName: 'Reinforced Stitching & Anchor Grommets',
          kind: 'inspection',
          averageLifespan: 'Check every 12 months · Re-stitch 3–6 yrs',
          minHours: YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: 'Pulled corner thread, stretched eyelets, or wind-whipped hem corners.',
          storageOrCareTip: 'Reinforce load corners with ripstop tape before small tears propagate.',
          matchKeywords: ['seam', 'hem', 'grommet', 'anchor', 'corner', 'rope'],
        },
      ],
    };
  }

  if (isCreature) {
    return {
      summaryLabel: 'Biomechanical Rig Service & Wear',
      overallServiceLife: '10–15 years actuator & joint life',
      shortShelfTag: 'Joint bearings 3–5 yrs · Actuators 5–8 yrs',
      items: [
        {
          id: 'cr_joints',
          partName: 'Articulated Limb Bearings & Foot Pads',
          kind: 'wear_part',
          averageLifespan: '2–5 years active locomotion',
          minHours: 2 * YEAR_H,
          maxHours: 5 * YEAR_H,
          replacementCue: 'Increased joint backlash or worn traction sole pads.',
          storageOrCareTip: 'Inspect lower limb pivots after dusty or wet terrain operation.',
          matchKeywords: ['leg', 'foot', 'joint', 'knee', 'hip'],
        },
        {
          id: 'cr_actuators',
          partName: 'Drive Tendons / Servo Seals & Outer Shell',
          kind: 'inspection',
          averageLifespan: '5–8 years · Annual torque calibration',
          minHours: 5 * YEAR_H,
          maxHours: 8 * YEAR_H,
          replacementCue: 'Thermal derating under load, seal weep, or micro-cracked fairing.',
          storageOrCareTip: 'Keep dust boots seated over all multi-axis hip and ankle linkages.',
          matchKeywords: ['body', 'torso', 'spine', 'tail', 'actuator', 'shell'],
        },
      ],
    };
  }

  // --- 13B. AUTOMOTIVE MODULAR SUB-PARTS ---
  const AUTO_SUBPART_IDS = new Set([
    'hub_upright',
    'chassis_frame',
    'suspension_corner',
    'steering_rack',
    'big_brake_kit',
    'locking_diff_axle',
    'crate_engine',
    'exhaust_headers',
    'racing_radiator',
    'racing_seat',
    'steering_cockpit',
    'stinger_bumper',
    'transmission_drivetrain',
    'fuel_power_pack',
    'forced_induction_plumbing',
    'underbody_armor_sway',
    'race_dashboard',
    'lighting_windshield',
    'body_shell_panels',
    'aero_rear_bumper',
    'offroad_trim_kit',
  ]);
  if (AUTO_SUBPART_IDS.has(id)) {
    const isBrakeOrSusp = id === 'big_brake_kit' || id === 'suspension_corner' || id === 'hub_upright' || id === 'steering_rack';
    const isPowertrain = id === 'crate_engine' || id === 'exhaust_headers' || id === 'racing_radiator' || id === 'transmission_drivetrain' || id === 'locking_diff_axle' || id === 'forced_induction_plumbing';
    return {
      summaryLabel: isPowertrain
        ? 'Performance Powertrain & Drivetrain Care'
        : isBrakeOrSusp
          ? 'Chassis, Brake & Suspension Service'
          : 'Bodywork, Cockpit & Safety Hardware Life',
      overallServiceLife: isPowertrain ? '120k–200k mi with fluid intervals' : '10–20 years chassis service life',
      shortShelfTag: isPowertrain ? 'Fluids 3k–30k mi · Seals 60k mi' : isBrakeOrSusp ? 'Pads 30k mi · Bushings 60k mi' : 'Inspect bolts yearly',
      items: [
        {
          id: 'auto_wear',
          partName: isPowertrain
            ? 'Lubricants, Coolant & Seals'
            : isBrakeOrSusp
              ? 'Friction Pads, Bearings & Bushings'
              : 'Harnesses, Weatherstrips & Fasteners',
          kind: 'wear_part',
          averageLifespan: isPowertrain ? '5,000–30,000 mi' : '30,000–60,000 mi (3–6 yrs)',
          minHours: 3 * YEAR_H,
          maxHours: 6 * YEAR_H,
          replacementCue: isPowertrain
            ? 'Oil weeping at seals, darkened gear fluid, or rising coolant temps.'
            : 'Squealing brake tabs, torn rubber boots, or loose steering/wheel play.',
          storageOrCareTip: 'Re-torque critical suspension, hub, and drivetrain fasteners after initial heat cycle.',
          matchKeywords: ['pad', 'rotor', 'seal', 'bearing', 'belt', 'hose', 'bushing', 'harness', 'bolt'],
        },
        {
          id: 'auto_inspect',
          partName: 'Structural Frame, Weld & Crack Inspection',
          kind: 'inspection',
          averageLifespan: 'Every 12 months (or post-track event)',
          minHours: YEAR_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Hairline weld fatigue, stone-chip corrosion, or bent mounting tabs.',
          storageOrCareTip: 'Wash undercarriage road salt promptly and inspect aluminum fins for debris.',
          matchKeywords: ['frame', 'chassis', 'arm', 'mount', 'bracket', 'bumper', 'wing', 'skid'],
        },
      ],
    };
  }

  // --- 13C. TELECOM RADIO TOWERS ---
  if (id === 'radio_tower_v2' || id.startsWith('tower_')) {
    return {
      summaryLabel: 'Telecom Radio Tower & RF Array Maintenance',
      overallServiceLife: '30–50 years galvanized lattice structure',
      shortShelfTag: 'RF modules 8–12 yrs · Guy/bolt check yearly',
      items: [
        {
          id: 'twr_rf',
          partName: '5G Massive MIMO Radio Heads & Surge Arrestors',
          kind: 'wear_part',
          averageLifespan: '8–12 years outdoor duty',
          minHours: 8 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'VSWR return-loss drift, weatherproof seal cracks, or degraded beam gain.',
          storageOrCareTip: 'Inspect coaxial grounding kits and lightning arrestors after severe storms.',
          matchKeywords: ['rf', 'mimo', 'antenna', 'sector', 'dish', 'cable'],
        },
        {
          id: 'twr_steel',
          partName: 'Hot-Dip Galvanized Lattice, Guy Wires & Obstruction Strobe',
          kind: 'inspection',
          averageLifespan: 'Annual structural & aviation beacon check',
          minHours: YEAR_H,
          maxHours: 3 * YEAR_H,
          replacementCue: 'Rust streaks at flange bolts, guy-wire tension drift, or dimmed LED beacon.',
          storageOrCareTip: 'Follow TIA-222 climbing and structural tension audit schedules.',
          matchKeywords: ['tower', 'guy', 'lattice', 'beacon', 'shelter', 'generator'],
        },
      ],
    };
  }

  // --- 13D. MARITIME LIGHTHOUSE ---
  if (id === 'lighthouse_beacon_v2' || id.startsWith('lighthouse_')) {
    return {
      summaryLabel: 'Maritime Lighthouse & Fresnel Optic Care',
      overallServiceLife: '80–150+ years coastal masonry & ironwork',
      shortShelfTag: 'Lamps 1–3 yrs · Salt-coat paint 5–8 yrs',
      items: [
        {
          id: 'lh_optic',
          partName: 'Beacon Lamp Source & Fresnel Drive Bearings',
          kind: 'wear_part',
          averageLifespan: 'Lamps 1–3 yrs · Lens prisms 100+ yrs',
          minHours: YEAR_H,
          maxHours: 3 * YEAR_H,
          replacementCue: 'Automatic lamp-changer switches to backup or rotation motor stutters.',
          storageOrCareTip: 'Clean crystal prisms gently with lint-free optical cloth; keep UV curtains closed by day.',
          matchKeywords: ['fresnel', 'lens', 'lamp', 'optic', 'cupola', 'lantern'],
        },
        {
          id: 'lh_coat',
          partName: 'Marine Anti-Salt Masonry Coat & Spiral Stair Paint',
          kind: 'care_cycle',
          averageLifespan: '5–8 years coastal repaint cycle',
          minHours: 5 * YEAR_H,
          maxHours: 8 * YEAR_H,
          replacementCue: 'Chalking exterior paint, salt efflorescence, or surface iron flaking.',
          storageOrCareTip: 'Maintain cupola ventilator louvers to prevent condensation inside gallery glass.',
          matchKeywords: ['stair', 'tower', 'rail', 'wall', 'masonry', 'base'],
        },
      ],
    };
  }

  // --- 13E. HERITAGE OVEN & HOLIDAY FEAST ---
  if (id === 'heritage_oven_feast_v2' || id.startsWith('holiday_')) {
    if (id === 'heritage_oven_feast_v2') {
      return {
        summaryLabel: 'Pro Gas Range & Oven Service Life',
        overallServiceLife: '15–25 years stainless chassis & brass burners',
        shortShelfTag: 'Igniters 5–8 yrs · Door gasket 6–10 yrs',
        items: [
          {
            id: 'oven_igniter',
            partName: 'Oven Glow Igniter & Burner Electrodes',
            kind: 'wear_part',
            averageLifespan: '5–8 years',
            minHours: 5 * YEAR_H,
            maxHours: 8 * YEAR_H,
            replacementCue: 'Weak clicking spark or oven takes >90 sec to light gas valve.',
            storageOrCareTip: 'Keep brass burner ports dry and clear after boil-overs.',
            matchKeywords: ['burner', 'igniter', 'grate', 'knob', 'valve'],
          },
          {
            id: 'oven_seal',
            partName: 'Fiberglass Door Gasket & Thermostat Calibration',
            kind: 'care_cycle',
            averageLifespan: 'Gasket 6–10 yrs · Check temp yearly',
            minHours: YEAR_H,
            maxHours: 8 * YEAR_H,
            replacementCue: 'Escaping steam around hinges or bake temps >15°F off dial.',
            storageOrCareTip: 'Avoid harsh caustic sprays on enameled steel fronts and door glass.',
            matchKeywords: ['door', 'gasket', 'glass', 'oven', 'cavity', 'rack'],
          },
        ],
      };
    }
    return {
      summaryLabel: 'Holiday Feast Freshness & Leftover Safety',
      overallServiceLife: 'Serve hot within 2 hrs · 3–4 days chilled',
      shortShelfTag: 'Serve 2 hrs · Fridge 3–4 days · Freeze 2–3 mos',
      items: [
        {
          id: 'hol_serve',
          partName: 'Hot Serving Window (Food Safety)',
          kind: 'shelf_life',
          averageLifespan: 'Max 2 hours at room temp',
          minHours: 1,
          maxHours: 2,
          replacementCue: 'Dishes sitting lukewarm (>4°C / <60°C) longer than 2 hours.',
          storageOrCareTip: 'Carve turkey into shallow containers so meat cools quickly below 4°C.',
          matchKeywords: ['turkey', 'roast', 'pie', 'casserole', 'skillet', 'side'],
        },
        {
          id: 'hol_fridge',
          partName: 'Refrigerated Leftovers (<= 4°C)',
          kind: 'shelf_life',
          averageLifespan: '3–4 days fridge · 2–3 mos frozen',
          minHours: 3 * DAY_H,
          maxHours: 4 * DAY_H,
          replacementCue: 'Sour aroma, dry crust separation, or dairy custard weeping.',
          storageOrCareTip: 'Reheat savory leftovers to 74°C (165°F) before serving.',
          matchKeywords: ['gravy', 'filling', 'crust', 'pan', 'roaster'],
        },
      ],
    };
  }

  // --- 13F. SHINTO TORII SHRINE ---
  if (id === 'torii_shrine_v2' || id.startsWith('torii_')) {
    return {
      summaryLabel: 'Shinto Torii Timber, Rope & Statuary Care',
      overallServiceLife: '40–100+ years cedar / stone heritage structure',
      shortShelfTag: 'Vermilion coat 8–12 yrs · Shimenawa rope 1–3 yrs',
      items: [
        {
          id: 'torii_rope',
          partName: 'Sacred Shimenawa Rice-Straw Rope & Washi Shide',
          kind: 'care_cycle',
          averageLifespan: 'Replace every 1–3 years',
          minHours: YEAR_H,
          maxHours: 3 * YEAR_H,
          replacementCue: 'Weather-bleached straw fibers or torn rain-soaked paper shide.',
          storageOrCareTip: 'Traditionally renewed annually ahead of New Year shrine ceremonies.',
          matchKeywords: ['rope', 'shimenawa', 'shide', 'bell', 'suzu'],
        },
        {
          id: 'torii_timber',
          partName: 'Vermilion Lacquer & Basal Stone Anchor',
          kind: 'care_cycle',
          averageLifespan: 'Re-coat every 8–12 years',
          minHours: 8 * YEAR_H,
          maxHours: 12 * YEAR_H,
          replacementCue: 'Chalky faded vermilion pigment or moss softening lower pillar collars.',
          storageOrCareTip: 'Keep stone pedestals free of standing soil to prevent cedar rot.',
          matchKeywords: ['pillar', 'beam', 'lintel', 'lantern', 'kitsune', 'stone'],
        },
      ],
    };
  }

  // --- 13G. STAIRCASE & TRICK MECHANISM ---
  if (id === 'staircase_system_v2' || id.startsWith('stair_')) {
    const isMech = id === 'stair_trick_mechanism';
    return {
      summaryLabel: isMech ? 'Trick-Slide Stair Actuator Maintenance' : 'Architectural Staircase & Balustrade Care',
      overallServiceLife: '30–60+ years structural treads & stringers',
      shortShelfTag: isMech ? 'Lube & seals yearly' : 'Tread finish 5–10 yrs · Rail check yearly',
      items: [
        {
          id: 'stair_wear',
          partName: isMech ? 'Hydraulic Pushrods & Linear Guide Slides' : 'Non-Slip Tread Finish & Nose Edge',
          kind: 'wear_part',
          averageLifespan: isMech ? '8–12 years · Lube yearly' : '5–10 years high-traffic finish',
          minHours: YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: isMech ? 'Uneven slide timing, weeping rod seal, or metallic scraping.' : 'Polished slick tread nosing or loose squeaking riser wedge.',
          storageOrCareTip: isMech ? 'Keep guide tracks vacuumed free of grit.' : 'Re-coat hardwood nosings before bare wood darkens.',
          matchKeywords: ['tread', 'step', 'slide', 'rod', 'hydraulic', 'piston'],
        },
        {
          id: 'stair_rail',
          partName: 'Handrail Fasteners, Spindles & Newel Post',
          kind: 'inspection',
          averageLifespan: 'Check every 12 months',
          minHours: YEAR_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Lateral wiggle on newel post or loose bracket anchor.',
          storageOrCareTip: 'Verify balusters remain snug and evenly spaced for safety compliance.',
          matchKeywords: ['rail', 'balustrade', 'spindle', 'newel', 'post'],
        },
      ],
    };
  }

  // --- 13H. ELEVATOR HOISTWAY, COP & TRACTION SLING ---
  if (id === 'elevator_hoistway_v2' || id.startsWith('elevator_')) {
    return {
      summaryLabel: 'Passenger Elevator Inspection & Wear Schedule',
      overallServiceLife: '20–30 years structural cab & guide rails',
      shortShelfTag: 'Safety inspect yearly · Cables 10–15 yrs',
      items: [
        {
          id: 'elev_ropes',
          partName: 'Hoist Traction Cables, Sheave & Door Rollers',
          kind: 'wear_part',
          averageLifespan: '10–15 years (rollers 5–8 yrs)',
          minHours: 5 * YEAR_H,
          maxHours: 15 * YEAR_H,
          replacementCue: 'Rouge dust near sheave grooves, hesitant door track, or strand wear.',
          storageOrCareTip: 'Keep bottom door sill tracks clean so safety curtains never false-trip.',
          matchKeywords: ['cable', 'sheave', 'door', 'roller', 'sling', 'rail', 'counterweight'],
        },
        {
          id: 'elev_cop',
          partName: 'COP Halo Switches, Emergency Phone & Annual Audit',
          kind: 'inspection',
          averageLifespan: 'Annual ASME A17.1 certification',
          minHours: YEAR_H,
          maxHours: 2 * YEAR_H,
          replacementCue: 'Dimmed Braille pushbutton halo LED or delayed door-open button response.',
          storageOrCareTip: 'Test cab emergency call phone and backup lighting battery quarterly.',
          matchKeywords: ['cop', 'button', 'panel', 'braille', 'light', 'cab'],
        },
      ],
    };
  }

  // --- 13I. LUMINAIRES & ARCHITECTURAL LIGHTING ---
  if (id === 'luminaire_fixture_v2' || id.startsWith('lumina_')) {
    return {
      summaryLabel: 'LED Luminaire & Dimmer Service Life',
      overallServiceLife: '15–25 years fixture housing · 35k–50k hrs LED',
      shortShelfTag: 'LED 10–15 yrs · Driver 6–10 yrs',
      items: [
        {
          id: 'lum_led',
          partName: 'Constant-Current LED Driver & Emitter Array',
          kind: 'wear_part',
          averageLifespan: '35,000–50,000 hrs (driver 6–10 yrs)',
          minHours: 6 * YEAR_H,
          maxHours: 15 * YEAR_H,
          replacementCue: 'Noticeable flicker on dim, color shift, or dropped brightness.',
          storageOrCareTip: 'Keep radial heatsink fins dust-free for maximum LED junction lifespan.',
          matchKeywords: ['led', 'puck', 'driver', 'bulb', 'dimmer', 'optic', 'fin'],
        },
        {
          id: 'lum_seal',
          partName: 'Diffuser Glass, Weather Gasket & Mounting Clips',
          kind: 'care_cycle',
          averageLifespan: 'Clean lenses yearly · Gaskets 8–12 yrs',
          minHours: YEAR_H,
          maxHours: 10 * YEAR_H,
          replacementCue: 'Foggy condensation inside lantern glass or weak torsion clip spring.',
          storageOrCareTip: 'Switch off breaker before inspecting canopy wiring or swapping dimmer plates.',
          matchKeywords: ['glass', 'lantern', 'clip', 'gasket', 'shade', 'post'],
        },
      ],
    };
  }

  return {
    summaryLabel: 'Structural & Surface Maintenance Guide',
    overallServiceLife: '10–25 years structural service life',
    shortShelfTag: 'Surface finish 5–10 yrs · Fasteners yearly',
    items: [
      {
        id: 'gen_surface',
        partName: 'Outer Protective Coating / Finish',
        kind: 'care_cycle',
        averageLifespan: '5–10 years',
        minHours: 5 * YEAR_H,
        maxHours: 10 * YEAR_H,
        replacementCue: 'Oxidation haze, worn anodizing/lacquer, or chipped clearcoat.',
        storageOrCareTip: 'Clean with mild pH-neutral soap and microfiber cloth.',
        matchKeywords: ['shell', 'body', 'frame', 'panel', 'finish'],
      },
      {
        id: 'gen_fasteners',
        partName: 'Moving Hinges, Seals & Fasteners',
        kind: 'inspection',
        averageLifespan: 'Check every 12 months',
        minHours: YEAR_H,
        maxHours: YEAR_H,
        replacementCue: 'Play in moving pivots, squeaking hinges, or hardened rubber gaskets.',
        storageOrCareTip: 'Snug fasteners gently and keep moving tracks free of grit.',
        matchKeywords: ['hinge', 'joint', 'door', 'latch', 'gasket', 'bolt'],
      },
    ],
  };
}

/**
 * Matches a clicked 3D sub-part (from `userData.interactivePart`) to its most relevant
 * consumable / maintenance lifespan row so `PartTeachingCallout` displays exact part longevity.
 */
export function matchSubPartLifespan(
  profile: AssetLifespanProfile,
  partLabel: string,
  partId: string,
): ConsumablePartLifespan | null {
  if (profile.items.length === 0) return null;
  const hay = `${partLabel} ${partId}`.toLowerCase();
  for (const item of profile.items) {
    if (item.matchKeywords.some((kw) => hay.includes(kw))) {
      return item;
    }
  }
  return profile.items[0];
}
