import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import {
  buildCordlessDrillAsset,
  buildQuadcopterDroneAsset,
  buildSolarPowerStationAsset,
} from './fieldTechBuilders';
import {
  buildDiceTowerVaultAsset,
  buildEspressoMachineAsset,
  buildWasherDryerAsset,
} from './homeKitchenBuilders';

export const EXPANSION_ASSET_IDS = [
  'appliance_espresso_machine_v1',
  'aircraft_quadcopter_drone_v1',
  'hk_washer_dryer_v1',
  'tool_cordless_drill_v1',
  'elec_solar_power_station_v1',
  'arch_dice_tower_vault_v1',
] as const;

export const EXPANSION_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  // 1. Barista 9-Bar Dual-Boiler Espresso Machine & 58mm Portafilter
  {
    id: 'appliance_espresso_machine_v1',
    shortLabel: 'Espresso Machine',
    name: 'Barista 9-Bar Dual-Boiler Espresso Machine',
    category: 'Appliances & Culinary',
    description:
      'Commercial-grade E61 dual-boiler 9-bar espresso machine (320 × 410 × 360 mm, 22.5 kg) with pierced stainless drip-tray drainage grate, removable 58mm walnut portafilter & dual spouts, live analog 0–12 bar extraction manometer, articulated microfoam steam wand & hot-water tap, ceramic demitasse cup with rising crema, and internal copper steam/brew boilers.',
    generate: buildEspressoMachineAsset,
    generateThreeModuleBody: () => `
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.34, 0.24), new THREE.MeshStandardMaterial({ color: '#d6dde6', metalness: 0.85, roughness: 0.2 }));
  tower.position.set(0, 0.21, -0.05);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.06, 0.14), new THREE.MeshStandardMaterial({ color: '#1e2430', metalness: 0.5, roughness: 0.5 }));
  tray.position.set(0, 0.03, 0.1);
  root.add(tower, tray);
  const update = () => {};`,
    presets: [
      {
        id: 'espresso_e61_stainless',
        label: 'E61 Dual-Boiler Stainless & Walnut',
        recipe: makeCustomRecipe({
          customAssetId: 'appliance_espresso_machine_v1',
          presetId: 'espresso_e61_stainless',
          name: 'Barista E61 Dual-Boiler Espresso Machine (Stainless & Walnut)',
          seed: 9611,
          geometryParams: { archetype: 0, brewing: 1 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#d6dde6',
          accentColor: '#5c3a24',
          roughness: 0.2,
          metalness: 0.86,
          colliderStrategy: 'obb',
          massKg: 22.5,
          foleyProfile: 'metal_clang',
          baseFreqHz: 420,
        }),
      },
      {
        id: 'espresso_obsidian_cafe',
        label: 'Matte Obsidian Café PID',
        recipe: makeCustomRecipe({
          customAssetId: 'appliance_espresso_machine_v1',
          presetId: 'espresso_obsidian_cafe',
          name: 'Barista Dual-Boiler Espresso Machine (Matte Obsidian PID)',
          seed: 9612,
          geometryParams: { archetype: 1, brewing: 1 },
          materialPreset: 'brushed_metal',
          baseColor: '#181c24',
          accentColor: '#7c4a2d',
          roughness: 0.42,
          metalness: 0.35,
          colliderStrategy: 'obb',
          massKg: 22.5,
          foleyProfile: 'metal_clang',
          baseFreqHz: 410,
        }),
      },
      {
        id: 'espresso_heritage_copper',
        label: 'Heritage Hammered Copper & Lever',
        recipe: makeCustomRecipe({
          customAssetId: 'appliance_espresso_machine_v1',
          presetId: 'espresso_heritage_copper',
          name: 'Heritage Copper & Brass Spring-Lever Espresso Machine',
          seed: 9613,
          geometryParams: { archetype: 2, brewing: 1 },
          materialPreset: 'brushed_metal',
          baseColor: '#b86236',
          accentColor: '#4a2c18',
          roughness: 0.24,
          metalness: 0.88,
          colliderStrategy: 'obb',
          massKg: 24.0,
          foleyProfile: 'metal_clang',
          baseFreqHz: 390,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Machine Architecture',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'E61 Stainless' },
          { value: 1, label: 'Obsidian PID' },
          { value: 2, label: 'Copper Spring-Lever' },
        ],
      },
      { key: 'brewing', label: '9-Bar Extraction Active', min: 0, max: 1, step: 1 },
    ],
  },

  // 2. Foldable 4K Cinema & SAR Thermal Rescue Quadcopter Drone
  {
    id: 'aircraft_quadcopter_drone_v1',
    shortLabel: 'Quadcopter Drone',
    name: 'Foldable 4K Cinema & SAR Thermal Quadcopter Drone',
    category: 'Aerospace & Aviation',
    description:
      'Multi-mission 4-rotor UAV (380 × 140 × 360 mm deployed) across 3 configurations: First Responder SAR Dual FLIR Thermal + 4K Rescue Quad with anti-collision strobe, Foldable Magnesium 4K Cinema Drone, and Pierced Carbon-Fiber 5" 6S FPV Quad with 3-axis stabilized gimbal, 4 brushless outrunners, counter-rotating props, and removable LiPo pack.',
    generate: buildQuadcopterDroneAsset,
    generateThreeModuleBody: () => `
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.22), new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35 }));
  body.position.y = 0.08;
  root.add(body);
  const update = () => {};`,
    presets: [
      {
        id: 'drone_sar_thermal_rescue',
        label: 'SAR Thermal FLIR + 4K Rescue Quad',
        recipe: makeCustomRecipe({
          customAssetId: 'aircraft_quadcopter_drone_v1',
          presetId: 'drone_sar_thermal_rescue',
          name: 'SAR Thermal FLIR & 4K Rescue Quadcopter Drone',
          seed: 9621,
          geometryParams: { archetype: 0, motorsArmed: 1, armsFolded: 0 },
          materialPreset: 'brushed_metal',
          baseColor: '#ea580c',
          accentColor: '#fb923c',
          roughness: 0.32,
          metalness: 0.26,
          colliderStrategy: 'obb',
          massKg: 1.45,
          foleyProfile: 'metal_clang',
          baseFreqHz: 540,
        }),
      },
      {
        id: 'drone_cinema_4k_pro',
        label: 'Foldable 4K Cinema Pro Quad',
        recipe: makeCustomRecipe({
          customAssetId: 'aircraft_quadcopter_drone_v1',
          presetId: 'drone_cinema_4k_pro',
          name: 'Foldable 4K Cinema Pro Quadcopter Drone',
          seed: 9622,
          geometryParams: { archetype: 1, motorsArmed: 1, armsFolded: 0 },
          materialPreset: 'brushed_metal',
          baseColor: '#475569',
          accentColor: '#cbd5e1',
          roughness: 0.32,
          metalness: 0.3,
          colliderStrategy: 'obb',
          massKg: 0.92,
          foleyProfile: 'metal_clang',
          baseFreqHz: 580,
        }),
      },
      {
        id: 'drone_fpv_carbon_6s',
        label: 'Carbon 5" 6S FPV Freestyle Quad',
        recipe: makeCustomRecipe({
          customAssetId: 'aircraft_quadcopter_drone_v1',
          presetId: 'drone_fpv_carbon_6s',
          name: 'Carbon-Fiber 5" 6S FPV Freestyle Quadcopter',
          seed: 9623,
          geometryParams: { archetype: 2, motorsArmed: 1, armsFolded: 0 },
          materialPreset: 'carbon_kintsugi',
          baseColor: '#1f2633',
          accentColor: '#22d3ee',
          roughness: 0.36,
          metalness: 0.45,
          colliderStrategy: 'obb',
          massKg: 0.68,
          foleyProfile: 'metal_clang',
          baseFreqHz: 660,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Airframe Configuration',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'SAR FLIR Rescue' },
          { value: 1, label: '4K Cinema Foldable' },
          { value: 2, label: '5" Carbon FPV' },
        ],
      },
      { key: 'motorsArmed', label: 'Motors Armed & Hovering', min: 0, max: 1, step: 1 },
      { key: 'armsFolded', label: 'Fold Arms for Transport', min: 0, max: 1, step: 1 },
    ],
  },

  // 3. Smart Front-Load Washer-Dryer & Stainless Honeycomb Drum
  {
    id: 'hk_washer_dryer_v1',
    shortLabel: 'Washer-Dryer',
    name: 'Smart Front-Load Washer-Dryer & Honeycomb Drum',
    category: 'Housekeeping & Cleaning',
    description:
      'Standard 600 × 850 × 620 mm (74 kg) direct-drive BLDC front-load washer-dryer featuring a true circular aperture cabinet faceplate, tempered borosilicate porthole bowl on a 118° safety-interlocked hinge, rotating perforated stainless drum with 3 asymmetric tumble paddles & fabric load, pull-out 3-compartment detergent drawer, and bottom coin/lint pump filter.',
    generate: buildWasherDryerAsset,
    generateThreeModuleBody: () => `
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.85, 0.62), new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.28 }));
  cab.position.y = 0.425;
  root.add(cab);
  const update = () => {};`,
    presets: [
      {
        id: 'washer_alpine_sanitize',
        label: '60°C Sanitize Front-Load Washer',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_washer_dryer_v1',
          presetId: 'washer_alpine_sanitize',
          name: '60°C Sanitize Direct-Drive Front-Load Washer',
          seed: 9631,
          geometryParams: { archetype: 0, spinMode: 1 },
          materialPreset: 'thin_film_chrome',
          baseColor: '#f1f5f9',
          accentColor: '#0ea5e9',
          roughness: 0.28,
          metalness: 0.14,
          colliderStrategy: 'obb',
          massKg: 74.0,
          foleyProfile: 'metal_clang',
          baseFreqHz: 175,
        }),
      },
      {
        id: 'washer_graphite_heatpump',
        label: 'Graphite Heat-Pump Washer-Dryer Combo',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_washer_dryer_v1',
          presetId: 'washer_graphite_heatpump',
          name: 'Brushed Graphite Heat-Pump Washer-Dryer Combo',
          seed: 9632,
          geometryParams: { archetype: 1, spinMode: 2 },
          materialPreset: 'brushed_metal',
          baseColor: '#323946',
          accentColor: '#38bdf8',
          roughness: 0.3,
          metalness: 0.55,
          colliderStrategy: 'obb',
          massKg: 78.5,
          foleyProfile: 'metal_clang',
          baseFreqHz: 170,
        }),
      },
      {
        id: 'washer_clinic_stainless',
        label: 'Clinic 75°C Ozone Disinfection Washer',
        recipe: makeCustomRecipe({
          customAssetId: 'hk_washer_dryer_v1',
          presetId: 'washer_clinic_stainless',
          name: 'Clinic 75°C Stainless Ozone Disinfection Washer',
          seed: 9633,
          geometryParams: { archetype: 2, spinMode: 1 },
          materialPreset: 'brushed_metal',
          baseColor: '#cbd5e1',
          accentColor: '#14b8a6',
          roughness: 0.24,
          metalness: 0.82,
          colliderStrategy: 'obb',
          massKg: 81.0,
          foleyProfile: 'metal_clang',
          baseFreqHz: 180,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Laundry Finish & System',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Alpine White 60°C' },
          { value: 1, label: 'Graphite Heat-Pump' },
          { value: 2, label: 'Clinic Stainless 75°C' },
        ],
      },
      {
        key: 'spinMode',
        label: 'Drum Drive Mode',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Stopped (Door Ready)' },
          { value: 1, label: 'Tumble Wash (48 RPM)' },
          { value: 2, label: 'High Spin (1200 RPM)' },
        ],
      },
    ],
  },

  // 4. 20V Brushless Hammer Drill, Planetary Gearbox & Li-Ion Pack
  {
    id: 'tool_cordless_drill_v1',
    shortLabel: '20V Cordless Drill',
    name: '20V Brushless Hammer Drill & Planetary Driver',
    category: 'Electronics & PCBs',
    description:
      'Handheld brushless cordless drill-driver (82 × 235 × 195 mm, 1.68 kg) featuring a true pierced trigger-guard side extrusion, 13mm keyless ratcheting 3-jaw metal chuck, interchangeable helical HSS twist drill bit & PH2 hex driver bit, 21-step torque clutch collar, 2-speed top gear selector (550 / 2,000 RPM), aimed base LED worklight, slide-off 20V 5.0Ah Li-Ion pack, and internal copper brushless stator + 3-stage planetary gears.',
    generate: buildCordlessDrillAsset,
    generateThreeModuleBody: () => `
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 18), new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.36 }));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.19, 0);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.046, 0.11), new THREE.MeshStandardMaterial({ color: '#171b24', roughness: 0.8 }));
  pack.position.set(0, 0.023, 0);
  root.add(barrel, pack);
  const update = () => {};`,
    presets: [
      {
        id: 'drill_20v_workshop_yellow',
        label: '20V Max Brushless Workshop Drill',
        recipe: makeCustomRecipe({
          customAssetId: 'tool_cordless_drill_v1',
          presetId: 'drill_20v_workshop_yellow',
          name: '20V Max Brushless Cordless Drill-Driver (5.0Ah)',
          seed: 9641,
          geometryParams: { archetype: 0, triggerPulled: 1, clutchSetting: 14 },
          materialPreset: 'brushed_metal',
          baseColor: '#eab308',
          accentColor: '#171b24',
          roughness: 0.36,
          metalness: 0.16,
          colliderStrategy: 'convex_hull',
          massKg: 1.68,
          foleyProfile: 'metal_clang',
          baseFreqHz: 510,
        }),
      },
      {
        id: 'drill_18v_fuel_red',
        label: '18V Heavy Torque Hammer Drill + Side Grip',
        recipe: makeCustomRecipe({
          customAssetId: 'tool_cordless_drill_v1',
          presetId: 'drill_18v_fuel_red',
          name: '18V Heavy-Torque Brushless Hammer Drill (95 N·m)',
          seed: 9642,
          geometryParams: { archetype: 1, triggerPulled: 1, clutchSetting: 18 },
          materialPreset: 'brushed_metal',
          baseColor: '#dc2626',
          accentColor: '#171b24',
          roughness: 0.36,
          metalness: 0.2,
          colliderStrategy: 'convex_hull',
          massKg: 1.95,
          foleyProfile: 'metal_clang',
          baseFreqHz: 480,
        }),
      },
      {
        id: 'drill_12v_maker_driver',
        label: '12V Precision Maker & Electronics Driver',
        recipe: makeCustomRecipe({
          customAssetId: 'tool_cordless_drill_v1',
          presetId: 'drill_12v_maker_driver',
          name: '12V Compact Brushless Maker & Assembly Driver',
          seed: 9643,
          geometryParams: { archetype: 2, triggerPulled: 1, clutchSetting: 6 },
          materialPreset: 'brushed_metal',
          baseColor: '#0d9488',
          accentColor: '#171b24',
          roughness: 0.34,
          metalness: 0.18,
          colliderStrategy: 'convex_hull',
          massKg: 1.08,
          foleyProfile: 'metal_clang',
          baseFreqHz: 560,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Platform & Voltage',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: '20V Max Yellow' },
          { value: 1, label: '18V Heavy Hammer' },
          { value: 2, label: '12V Maker Teal' },
        ],
      },
      { key: 'triggerPulled', label: 'Spindle & Worklight ON', min: 0, max: 1, step: 1 },
      { key: 'clutchSetting', label: 'Torque Clutch Ring (1–21)', min: 1, max: 21, step: 1 },
    ],
  },

  // 5. 1536Wh LiFePO4 Portable Power Station & Folding MPPT Solar Array
  {
    id: 'elec_solar_power_station_v1',
    shortLabel: 'Solar Power Station',
    name: '1536Wh LiFePO4 Portable Power Station & MPPT Solar',
    category: 'Electrical & Power',
    description:
      'Field-deployable 1536Wh LiFePO4 battery generator & 1800W pure-sine inverter (360 × 250 × 240 mm, 16.8 kg) with pierced dual top carry handles, recessed 120V AC outlets, 100W USB-C PD & 24V Anderson outputs, color SoC/Wattage LCD, camp/SOS floodlight bar, hinged bi-fold 200W monocrystalline MPPT solar wings, and internal 16-cell prismatic LiFePO4 rack.',
    generate: buildSolarPowerStationAsset,
    generateThreeModuleBody: () => `
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.24), new THREE.MeshStandardMaterial({ color: '#222834', roughness: 0.48 }));
  box.position.y = 0.12;
  root.add(box);
  const update = () => {};`,
    presets: [
      {
        id: 'solar_station_1536wh_field',
        label: '1536Wh Field Station + 200W Solar',
        recipe: makeCustomRecipe({
          customAssetId: 'elec_solar_power_station_v1',
          presetId: 'solar_station_1536wh_field',
          name: '1536Wh LiFePO4 Portable Power Station & 200W MPPT Solar',
          seed: 9651,
          geometryParams: { archetype: 0, solarDeployed: 1 },
          materialPreset: 'brushed_metal',
          baseColor: '#222834',
          accentColor: '#f59e0b',
          roughness: 0.46,
          metalness: 0.24,
          colliderStrategy: 'obb',
          massKg: 16.8,
          foleyProfile: 'metal_clang',
          baseFreqHz: 280,
        }),
      },
      {
        id: 'solar_station_triage_ups',
        label: 'First Responder 1536Wh Triage UPS',
        recipe: makeCustomRecipe({
          customAssetId: 'elec_solar_power_station_v1',
          presetId: 'solar_station_triage_ups',
          name: 'First Responder 1536Wh Medical & Comms Field UPS',
          seed: 9652,
          geometryParams: { archetype: 1, solarDeployed: 1 },
          materialPreset: 'brushed_metal',
          baseColor: '#b91c1c',
          accentColor: '#f8fafc',
          roughness: 0.44,
          metalness: 0.22,
          colliderStrategy: 'obb',
          massKg: 17.2,
          foleyProfile: 'metal_clang',
          baseFreqHz: 275,
        }),
      },
      {
        id: 'solar_station_marine_768wh',
        label: 'Marine & Angler 768Wh LiFePO4 Cube',
        recipe: makeCustomRecipe({
          customAssetId: 'elec_solar_power_station_v1',
          presetId: 'solar_station_marine_768wh',
          name: 'Marine & Camp 768Wh LiFePO4 Power Cube + 110W Solar',
          seed: 9653,
          geometryParams: { archetype: 2, solarDeployed: 1 },
          materialPreset: 'brushed_metal',
          baseColor: '#1e3a4c',
          accentColor: '#14b8a6',
          roughness: 0.44,
          metalness: 0.22,
          colliderStrategy: 'obb',
          massKg: 10.4,
          foleyProfile: 'metal_clang',
          baseFreqHz: 310,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Station Capacity & Role',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: '1536Wh Field + 200W' },
          { value: 1, label: 'Responder Triage UPS' },
          { value: 2, label: '768Wh Marine Cube' },
        ],
      },
      { key: 'solarDeployed', label: 'Unfold MPPT Solar Array', min: 0, max: 1, step: 1 },
    ],
  },

  // 6. Tabletop Battlement Dice Tower, Spiral Baffles & Polyhedral D20 Tray
  {
    id: 'arch_dice_tower_vault_v1',
    shortLabel: 'D20 Dice Tower',
    name: 'Tabletop Battlement Dice Tower & Polyhedral D20 Vault',
    category: 'Architecture & Shrines',
    description:
      'Heirloom tabletop RPG dice tower & folding velvet tray (170 × 255 × 280 mm, 1.35 kg) featuring crenelated crown funnel battlements, pierced gothic lancet side windows, 3 internal alternating 32° brass-edged randomization baffles, side polyhedral vault rail (d4/d6/d8/d12), gothic exit archway, and live rolling 20-faced icosahedral D20 with Natural-20 critical glow.',
    generate: buildDiceTowerVaultAsset,
    generateThreeModuleBody: () => `
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.24, 0.096), new THREE.MeshStandardMaterial({ color: '#5e3a22', roughness: 0.46 }));
  tower.position.set(0, 0.12, -0.065);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.168, 0.024, 0.165), new THREE.MeshStandardMaterial({ color: '#881337', roughness: 0.85 }));
  tray.position.set(0, 0.012, 0.07);
  root.add(tower, tray);
  const update = () => {};`,
    presets: [
      {
        id: 'dice_tower_walnut_brass',
        label: 'Carved Walnut, Brass & Crimson Velvet',
        recipe: makeCustomRecipe({
          customAssetId: 'arch_dice_tower_vault_v1',
          presetId: 'dice_tower_walnut_brass',
          name: 'Carved Walnut & Brass Battlement D20 Dice Tower',
          seed: 9661,
          geometryParams: { archetype: 0, baffleCutaway: 0 },
          materialPreset: 'velvet_sheen',
          baseColor: '#5e3a22',
          accentColor: '#881337',
          roughness: 0.48,
          metalness: 0.08,
          colliderStrategy: 'compound_boxes',
          massKg: 1.35,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 520,
        }),
      },
      {
        id: 'dice_tower_obsidian_kintsugi',
        label: 'Obsidian Basalt & Kintsugi Emerald',
        recipe: makeCustomRecipe({
          customAssetId: 'arch_dice_tower_vault_v1',
          presetId: 'dice_tower_obsidian_kintsugi',
          name: 'Obsidian Basalt & Arcane Gold D20 Reliquary Tower',
          seed: 9662,
          geometryParams: { archetype: 1, baffleCutaway: 0 },
          materialPreset: 'carbon_kintsugi',
          baseColor: '#1f2430',
          accentColor: '#065f46',
          roughness: 0.68,
          metalness: 0.16,
          colliderStrategy: 'compound_boxes',
          massKg: 1.85,
          foleyProfile: 'stone_crunch',
          baseFreqHz: 440,
        }),
      },
      {
        id: 'dice_tower_crystal_printed',
        label: '3D-Printed Translucent Crystal Baffle View',
        recipe: makeCustomRecipe({
          customAssetId: 'arch_dice_tower_vault_v1',
          presetId: 'dice_tower_crystal_printed',
          name: 'Translucent Crystal 3D-Printed Baffle Dice Tower',
          seed: 9663,
          geometryParams: { archetype: 2, baffleCutaway: 1 },
          materialPreset: 'optical_glass',
          baseColor: '#7dd3fc',
          accentColor: '#1e3a8a',
          roughness: 0.18,
          metalness: 0.05,
          colliderStrategy: 'compound_boxes',
          massKg: 0.62,
          foleyProfile: 'glass_clink',
          baseFreqHz: 680,
        }),
      },
    ],
    sliders: [
      {
        key: 'archetype',
        label: 'Tower Material & Craft',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Walnut & Brass' },
          { value: 1, label: 'Obsidian & Gold' },
          { value: 2, label: 'Translucent Crystal' },
        ],
      },
      { key: 'baffleCutaway', label: 'Cutaway 3×32° Baffles', min: 0, max: 1, step: 1 },
    ],
  },
];
