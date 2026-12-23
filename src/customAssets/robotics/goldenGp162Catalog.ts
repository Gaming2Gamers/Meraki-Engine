import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import {
  buildGoldenGp162ChassisAsset,
  buildGp162BatteryChargerPart,
  buildGp162FrontFrameBasketPart,
  buildGp162Nvr2JoystickPart,
  buildGp162RearDrivetrainPart,
  buildGp162StadiumSeatPart,
} from './goldenGp162Builder';

export const GOLDEN_GP162_CHASSIS_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'robo_golden_gp162_chassis_v1',
  shortLabel: 'Golden GP162 Rover',
  name: 'Golden GP161/GP162 Power Chair & 24V Robotic Chassis',
  category: 'Electronics & PCBs',
  description:
    'Golden Technologies LiteRider Envy (Model GP162, 300 lb cap, 36" × 22.5", 15.5 mi range, 2×22Ah 528Wh, 9" drive wheels) and Envy Lite (Model GP161, 250 lb cap, 33.25" × 22.5", 7.25 mi range, 2×18Ah 432Wh, 8" drive wheels) Rear-Wheel-Drive tubular mobility platform with 5-part tool-less disassembly, PG Drives nVR2 50A 10-LED diagnostic controller, 20 V/m EMI immunity, and swappable 6061 aluminum 24V Robotic Rover payload deck with 360° LiDAR, RGB-D stereo vision, CAN bridge, and E-Stop.',
  generate: buildGoldenGp162ChassisAsset,
  generateThreeModuleBody: () => `
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.572, 0.14, 0.914), new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.36, metalness: 0.45 }));
  base.position.y = 0.16;
  const batt = new THREE.Mesh(new THREE.BoxGeometry(0.242, 0.215, 0.265), new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.52 }));
  batt.position.set(0, 0.28, -0.22);
  root.add(base, batt);
  const update = () => {};`,
  presets: [
    {
      id: 'gp162_robotic_rover',
      label: 'GP162 24V Robotic Rover Chassis',
      recipe: makeCustomRecipe({
        customAssetId: 'robo_golden_gp162_chassis_v1',
        presetId: 'gp162_robotic_rover',
        name: 'Golden GP162 24V Robotic Rover Chassis (528Wh · LiDAR + CAN Deck)',
        seed: 9621,
        geometryParams: {
          variantMode: 0,
          speedSetting: 4,
          seatHeightSlot: 0,
          joystickSide: 0,
          showChargerBrick: 0,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#1a1e26',
        accentColor: '#b91c1c',
        roughness: 0.38,
        metalness: 0.56,
        colliderStrategy: 'compound_boxes',
        massKg: 50.8,
        foleyProfile: 'metal_clang',
        baseFreqHz: 420,
      }),
    },
    {
      id: 'gp162_literider_envy',
      label: 'LiteRider Envy GP162 (300 lb · 22Ah)',
      recipe: makeCustomRecipe({
        customAssetId: 'robo_golden_gp162_chassis_v1',
        presetId: 'gp162_literider_envy',
        name: 'Golden LiteRider Envy Model GP162 (300 lb · 15.5 mi · 9" Drive)',
        seed: 9622,
        geometryParams: {
          variantMode: 1,
          speedSetting: 3,
          seatHeightSlot: 1,
          joystickSide: 0,
          showChargerBrick: 0,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#181b22',
        accentColor: '#b91c1c',
        roughness: 0.36,
        metalness: 0.48,
        colliderStrategy: 'compound_boxes',
        massKg: 58.5,
        foleyProfile: 'metal_clang',
        baseFreqHz: 390,
      }),
    },
    {
      id: 'gp161_literider_envy_lite',
      label: 'LiteRider Envy Lite GP161 (250 lb · 18Ah)',
      recipe: makeCustomRecipe({
        customAssetId: 'robo_golden_gp162_chassis_v1',
        presetId: 'gp161_literider_envy_lite',
        name: 'Golden LiteRider Envy Lite Model GP161 (250 lb · 7.25 mi · Silver)',
        seed: 9611,
        geometryParams: {
          variantMode: 2,
          speedSetting: 2,
          seatHeightSlot: 0,
          joystickSide: 0,
          showChargerBrick: 0,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#181b22',
        accentColor: '#94a3b8',
        roughness: 0.36,
        metalness: 0.52,
        colliderStrategy: 'compound_boxes',
        massKg: 51.3,
        foleyProfile: 'metal_clang',
        baseFreqHz: 405,
      }),
    },
  ],
  sliders: [
    {
      key: 'variantMode',
      label: 'Chassis Configuration',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'GP162 Robotic Rover' },
        { value: 1, label: 'GP162 Envy (300 lb)' },
        { value: 2, label: 'GP161 Envy Lite (250 lb)' },
      ],
    },
    {
      key: 'speedSetting',
      label: 'nVR2 Max Speed (1–5 LEDs)',
      min: 1,
      max: 5,
      step: 1,
    },
    {
      key: 'seatHeightSlot',
      label: 'Center Post Height (17mm/8mm)',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: '21.5" Low Position' },
        { value: 1, label: '22.5" High (+1.0")' },
      ],
    },
    {
      key: 'joystickSide',
      label: 'nVR2 Joystick Arm Mount',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Right Hand' },
        { value: 1, label: 'Left Hand' },
      ],
    },
    {
      key: 'showChargerBrick',
      label: 'Off-Board 24V XLR Charger',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Unplugged (Ready)' },
        { value: 1, label: 'Charging (6-LED Inhibit)' },
      ],
    },
  ],
};

export const GP162_REAR_DRIVETRAIN_SUBPART: CustomParametricAssetDefinition = {
  id: 'gp162_rear_drivetrain',
  shortLabel: 'GP162 Transaxle',
  name: 'GP161/GP162 Rear 24V Transaxle, Brakes & Flat-Free Drive Wheels',
  category: 'Electronics & PCBs',
  description:
    'Rear tool-less split-frame drive half (30.5 lbs GP161 / 36.0 lbs GP162, 13-month drivetrain warranty) housing twin 24V DC permanent-magnet motor/gearboxes, regenerative + electromagnetic disc parking brakes, yellow push-down Freewheel levers (Fig. 15), WARNING PINCH POINT rear cross-bar, 8"/9" foam-filled flat-free drive tires with permanently sealed bearings, and 2"/3" rear anti-tip wheels.',
  generate: buildGp162RearDrivetrainPart,
  generateThreeModuleBody: () => `
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.48, 16), new THREE.MeshStandardMaterial({ color: '#272c36', metalness: 0.7, roughness: 0.35 }));
  axle.rotation.z = Math.PI / 2;
  axle.position.y = 0.114;
  root.add(axle);
  const update = () => {};`,
  presets: [
    {
      id: 'gp162_transaxle_9in',
      label: 'GP162 9" Drive + 3" Anti-Tip (36 lbs)',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_rear_drivetrain',
        presetId: 'gp162_transaxle_9in',
        name: 'GP162 Rear 24V Transaxle Half (9" Drive · 36.0 lbs)',
        seed: 9631,
        geometryParams: { wheelSizeMode: 0, freewheelLeversDown: 0 },
        materialPreset: 'brushed_metal',
        baseColor: '#1c2028',
        accentColor: '#b91c1c',
        roughness: 0.42,
        metalness: 0.64,
        colliderStrategy: 'compound_boxes',
        massKg: 16.3,
        foleyProfile: 'metal_clang',
        baseFreqHz: 370,
      }),
    },
    {
      id: 'gp161_transaxle_8in',
      label: 'GP161 8" Drive + 2" Anti-Tip (30.5 lbs)',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_rear_drivetrain',
        presetId: 'gp161_transaxle_8in',
        name: 'GP161 Rear 24V Transaxle Half (8" Drive · 30.5 lbs)',
        seed: 9632,
        geometryParams: { wheelSizeMode: 1, freewheelLeversDown: 0 },
        materialPreset: 'brushed_metal',
        baseColor: '#1c2028',
        accentColor: '#94a3b8',
        roughness: 0.42,
        metalness: 0.64,
        colliderStrategy: 'compound_boxes',
        massKg: 13.8,
        foleyProfile: 'metal_clang',
        baseFreqHz: 385,
      }),
    },
  ],
  sliders: [
    {
      key: 'wheelSizeMode',
      label: 'Flat-Free Drive & Anti-Tip Spec',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'GP162 (9" Drive / 3" Anti-Tip)' },
        { value: 1, label: 'GP161 (8" Drive / 2" Anti-Tip)' },
      ],
    },
    {
      key: 'freewheelLeversDown',
      label: 'Yellow Freewheel Levers (Fig. 15)',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'UP — Drive (Brakes Armed)' },
        { value: 1, label: 'DOWN — Freewheel (Level Only)' },
      ],
    },
  ],
};

export const GP162_FRONT_FRAME_BASKET_SUBPART: CustomParametricAssetDefinition = {
  id: 'gp162_front_frame_basket',
  shortLabel: 'GP162 Frame & Basket',
  name: 'GP161/GP162 Tubular Steel Frame, Under-Seat Basket & 6" Casters',
  category: 'Electronics & PCBs',
  description:
    'Front split-frame assembly (34.5 lbs GP161 / 37.0 lbs GP162, 5-year structural steel frame/welds/seat-post warranty) featuring swept tubular steel side rails with GOLDEN side badge, ventilated slotted under-seat storage basket, 2-position center seat/payload post (17mm lock nut + 8mm Allen bolt, Fig. 7), 6" flat-free swivel caster forks, and height/angle-adjustable folding footplate (Figs. 10–11).',
  generate: buildGp162FrontFrameBasketPart,
  generateThreeModuleBody: () => `
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.68), new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.36, metalness: 0.45 }));
  frame.position.y = 0.16;
  root.add(frame);
  const update = () => {};`,
  presets: [
    {
      id: 'gp162_frame_envy_red',
      label: 'GP162 Envy Red Tubular Frame (37 lbs)',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_front_frame_basket',
        presetId: 'gp162_frame_envy_red',
        name: 'GP162 Front Tubular Frame, Basket & 6" Casters (37.0 lbs)',
        seed: 9641,
        geometryParams: { frameFinishMode: 0, seatHeightSlot: 0, footplateFolded: 0 },
        materialPreset: 'brushed_metal',
        baseColor: '#191d24',
        accentColor: '#b91c1c',
        roughness: 0.36,
        metalness: 0.52,
        colliderStrategy: 'compound_boxes',
        massKg: 16.8,
        foleyProfile: 'metal_clang',
        baseFreqHz: 410,
      }),
    },
    {
      id: 'gp161_frame_silver',
      label: 'GP161 Titanium Silver Frame (34.5 lbs)',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_front_frame_basket',
        presetId: 'gp161_frame_silver',
        name: 'GP161 Front Tubular Frame, Basket & 6" Casters (34.5 lbs)',
        seed: 9642,
        geometryParams: { frameFinishMode: 1, seatHeightSlot: 0, footplateFolded: 0 },
        materialPreset: 'brushed_metal',
        baseColor: '#191d24',
        accentColor: '#94a3b8',
        roughness: 0.36,
        metalness: 0.55,
        colliderStrategy: 'compound_boxes',
        massKg: 15.65,
        foleyProfile: 'metal_clang',
        baseFreqHz: 425,
      }),
    },
  ],
  sliders: [
    {
      key: 'frameFinishMode',
      label: 'Model Length & Powder Coat',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'GP162 36" Envy Red' },
        { value: 1, label: 'GP161 33.25" Silver' },
      ],
    },
    {
      key: 'seatHeightSlot',
      label: 'Center Seat Post Slot (Fig. 7)',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: '21.5" Low' },
        { value: 1, label: '22.5" High (+1.0")' },
      ],
    },
    {
      key: 'footplateFolded',
      label: 'Footplate Hinge (Figs. 10–11)',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Down (Riding)' },
        { value: 1, label: 'Folded Up (17mm/8mm Access)' },
      ],
    },
  ],
};

export const GP162_BATTERY_CHARGER_SUBPART: CustomParametricAssetDefinition = {
  id: 'gp162_battery_charger_pack',
  shortLabel: 'GP162 24V Battery Pack',
  name: 'GP161/GP162 24V AGM/Gel Battery Pack, Breaker & Off-Board XLR Charger',
  category: 'Electronics & PCBs',
  description:
    'Quick-drop 24V sealed VRLA AGM/Gel-Cell ONLY battery pack (2×12V 22Ah 528Wh 33.0 lbs on GP162; 2×12V 18Ah 432Wh 25.0 lbs on GP161; 12-month battery warranty) with top carry handle, push-to-reset Main Circuit Breaker under handle (Fig. 16), swing-cover direct 3-pin XLR alternate charging port (Fig. 18), 2 underside "Remove to activate" shipping blocks (Fig. 2A), and automatic Off-Board 24V XLR Charger.',
  generate: buildGp162BatteryChargerPart,
  generateThreeModuleBody: () => `
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.242, 0.215, 0.265), new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.52 }));
  box.position.y = 0.11;
  root.add(box);
  const update = () => {};`,
  presets: [
    {
      id: 'gp162_pack_22ah',
      label: 'GP162 2×22Ah Pack (528Wh · 33 lbs)',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_battery_charger_pack',
        presetId: 'gp162_pack_22ah',
        name: 'GP162 24V 22Ah AGM/Gel Battery Pack & Off-Board XLR Charger (33 lbs)',
        seed: 9651,
        geometryParams: { capacityMode: 0, includeOffboardCharger: 1, showDeactivateBlocks: 1 },
        materialPreset: 'brushed_metal',
        baseColor: '#1a1e26',
        accentColor: '#f59e0b',
        roughness: 0.48,
        metalness: 0.24,
        colliderStrategy: 'compound_boxes',
        massKg: 15.0,
        foleyProfile: 'hollow_wood',
        baseFreqHz: 310,
      }),
    },
    {
      id: 'gp161_pack_18ah',
      label: 'GP161 2×18Ah Pack (432Wh · 25 lbs)',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_battery_charger_pack',
        presetId: 'gp161_pack_18ah',
        name: 'GP161 24V 18Ah AGM/Gel Battery Pack & Off-Board XLR Charger (25 lbs)',
        seed: 9652,
        geometryParams: { capacityMode: 1, includeOffboardCharger: 1, showDeactivateBlocks: 0 },
        materialPreset: 'brushed_metal',
        baseColor: '#1a1e26',
        accentColor: '#22c55e',
        roughness: 0.48,
        metalness: 0.24,
        colliderStrategy: 'compound_boxes',
        massKg: 11.34,
        foleyProfile: 'hollow_wood',
        baseFreqHz: 325,
      }),
    },
  ],
  sliders: [
    {
      key: 'capacityMode',
      label: 'AGM/Gel Pack Capacity',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'GP162 2×22Ah (33 lbs / 15.5 mi)' },
        { value: 1, label: 'GP161 2×18Ah (25 lbs / 7.25 mi)' },
      ],
    },
    {
      key: 'includeOffboardCharger',
      label: 'Automatic Off-Board XLR Charger',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Pack Only' },
        { value: 1, label: 'Include XLR Charger Brick' },
      ],
    },
    {
      key: 'showDeactivateBlocks',
      label: '2 Shipping Deactivate Blocks (Fig. 2A)',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Removed (Active)' },
        { value: 1, label: 'Shown on Bench' },
      ],
    },
  ],
};

export const GP162_NVR2_JOYSTICK_SUBPART: CustomParametricAssetDefinition = {
  id: 'gp162_nvr2_joystick_pod',
  shortLabel: 'PG Drives nVR2 50A',
  name: 'PG Drives nVR2 50A Remote Joystick Controller & Yellow T-Connector',
  category: 'Electronics & PCBs',
  description:
    'PG Drives Technology nVR2 50-Amp remote joystick controller (2.4 lbs / 1.1 kg, 20 V/m FDA EMI immunity, 13-month electronics warranty — non-user-serviceable) featuring 10-LED battery/fault array (3 Red + 4 Amber + 3 Green), 5-LED speed/profile bar, On/Off, Horn, Slower/Faster turtles/rabbits, ribbed gaiter gimbal, front 3-pin XLR charging socket (Fig. 17), reversible 5mm-Allen armrest bracket (Fig. 13), and yellow T-connector harness (Fig. 2B).',
  generate: buildGp162Nvr2JoystickPart,
  generateThreeModuleBody: () => `
  const pod = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.056, 0.195), new THREE.MeshStandardMaterial({ color: '#171a21', roughness: 0.45 }));
  pod.position.y = 0.05;
  root.add(pod);
  const update = () => {};`,
  presets: [
    {
      id: 'nvr2_nominal_50a',
      label: 'nVR2 50A Steady Ready (10 LEDs)',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_nvr2_joystick_pod',
        presetId: 'nvr2_nominal_50a',
        name: 'PG Drives nVR2 50A Remote Joystick (10-LED Steady)',
        seed: 9661,
        geometryParams: { speedSetting: 4, diagnosticMode: 0 },
        materialPreset: 'brushed_metal',
        baseColor: '#171a21',
        accentColor: '#eab308',
        roughness: 0.44,
        metalness: 0.34,
        colliderStrategy: 'compound_boxes',
        massKg: 1.1,
        foleyProfile: 'hollow_wood',
        baseFreqHz: 610,
      }),
    },
    {
      id: 'nvr2_code9_brake_fault',
      label: 'nVR2 9-LED Parking Brake Diagnostic',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_nvr2_joystick_pod',
        presetId: 'nvr2_code9_brake_fault',
        name: 'PG Drives nVR2 50A Remote (Code 9 Brake Trip Flash)',
        seed: 9662,
        geometryParams: { speedSetting: 3, diagnosticMode: 9 },
        materialPreset: 'brushed_metal',
        baseColor: '#171a21',
        accentColor: '#ef4444',
        roughness: 0.44,
        metalness: 0.34,
        colliderStrategy: 'compound_boxes',
        massKg: 1.1,
        foleyProfile: 'hollow_wood',
        baseFreqHz: 610,
      }),
    },
  ],
  sliders: [
    {
      key: 'speedSetting',
      label: 'Speed Indicator Scale (1–5 LEDs)',
      min: 1,
      max: 5,
      step: 1,
    },
    {
      key: 'diagnosticMode',
      label: 'Self-Help Flash Code (0=OK, 1–10 LEDs)',
      min: 0,
      max: 10,
      step: 1,
    },
  ],
};

export const GP162_STADIUM_SEAT_SUBPART: CustomParametricAssetDefinition = {
  id: 'gp162_stadium_seat_rigging',
  shortLabel: 'GP162 Stadium Seat',
  name: 'GP161/GP162 17"×16" Black Vinyl Stadium Seat, Flip-Up Arms & Flag',
  category: 'Electronics & PCBs',
  description:
    'Standard Golden 17" W × 16" D × 16" H black vinyl stadium seat assembly (23.0 lbs / 10.43 kg with arms) featuring folding backrest with embossed Gold Golden crest and sewn left-rear safety flag holder (Fig. 4), 2-piece orange safety pennant, center swivel drop pin & rotation paddle lever (Fig. 3), 4mm-Allen width-adjustable rear receiver bar (Fig. 8), and flip-up 14mm/5mm angle-adjustable padded armrests (Fig. 9).',
  generate: buildGp162StadiumSeatPart,
  generateThreeModuleBody: () => `
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.432, 0.08, 0.406), new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.58 }));
  cushion.position.y = 0.12;
  root.add(cushion);
  const update = () => {};`,
  presets: [
    {
      id: 'gp162_seat_riding',
      label: '17"×16" Stadium Seat (Arms Down · 23 lbs)',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_stadium_seat_rigging',
        presetId: 'gp162_seat_riding',
        name: 'GP161/GP162 17"×16" Black Vinyl Stadium Seat & Safety Flag (23 lbs)',
        seed: 9671,
        geometryParams: { armrestsFlipped: 0 },
        materialPreset: 'velvet_sheen',
        baseColor: '#1b1e24',
        accentColor: '#d4a644',
        roughness: 0.56,
        metalness: 0.12,
        colliderStrategy: 'compound_boxes',
        massKg: 10.43,
        foleyProfile: 'soft_cloth',
        baseFreqHz: 240,
      }),
    },
    {
      id: 'gp162_seat_transfer_up',
      label: 'Lateral Transfer Pose (Armrests Flipped Up)',
      recipe: makeCustomRecipe({
        customAssetId: 'gp162_stadium_seat_rigging',
        presetId: 'gp162_seat_transfer_up',
        name: 'GP161/GP162 Stadium Seat (Flip-Up Armrest Transfer Pose)',
        seed: 9672,
        geometryParams: { armrestsFlipped: 1 },
        materialPreset: 'velvet_sheen',
        baseColor: '#1b1e24',
        accentColor: '#f97316',
        roughness: 0.56,
        metalness: 0.12,
        colliderStrategy: 'compound_boxes',
        massKg: 10.43,
        foleyProfile: 'soft_cloth',
        baseFreqHz: 240,
      }),
    },
  ],
  sliders: [
    {
      key: 'armrestsFlipped',
      label: 'Flip-Up Armrest Hinges (Fig. 9)',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Down (Locked Angle Stop)' },
        { value: 1, label: 'Flipped Up (Transfer Pose)' },
      ],
    },
  ],
};

export const GOLDEN_GP162_SUBPART_ASSETS: CustomParametricAssetDefinition[] = [
  GP162_REAR_DRIVETRAIN_SUBPART,
  GP162_FRONT_FRAME_BASKET_SUBPART,
  GP162_BATTERY_CHARGER_SUBPART,
  GP162_NVR2_JOYSTICK_SUBPART,
  GP162_STADIUM_SEAT_SUBPART,
];
