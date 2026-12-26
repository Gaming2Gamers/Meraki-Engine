import { CustomParametricAssetDefinition } from '../types';
import { ProceduralRecipe } from '../../types/recipe';
import {
  generateBritishTigerTank,
  generateBritishTigerTurretSubpart,
  generateChristieRunningGearSubpart,
  generateMeteorV12Subpart,
  generateTigerAmmoRadioSubpart,
} from './britishTigerBuilder';
import { BRITISH_TIGER_LIVERIES, BritishTigerLiveryId } from './britishTigerMath';

function makeBritishTigerRecipe(
  id: string,
  presetId: string,
  name: string,
  liveryIdx: 0 | 1 | 2,
  cutawayPct: number,
  turretDeg: number,
  gunDeg: number,
  seed: number,
): ProceduralRecipe {
  const liveryId: BritishTigerLiveryId =
    liveryIdx === 1
      ? 'desert_caunter'
      : liveryIdx === 2
        ? 'cutaway_museum'
        : 'scc15_normandy';
  const livery = BRITISH_TIGER_LIVERIES[liveryId];

  return {
    version: '1.0.0',
    name,
    seed,
    family: 'custom_asset',
    customAssetId: id,
    presetId,
    geometryParams: {
      livery: liveryIdx,
      cutawayPct,
      turretDeg,
      gunDeg,
    },
    constructionTiers: {
      explodeM: 0,
      wallThicknessM: 0.1,
      showInternalFrame: true,
      hallmarkDeboss: false,
    },
    materialParams: {
      preset: 'brushed_metal',
      baseColor: livery.baseHex,
      accentColor: livery.darkArmorHex,
      metalness: 0.24,
      roughness: 0.72,
      clearcoat: 0.06,
      normalStrength: 0.55,
      wear: 0.28,
      emissiveIntensity: 0.9,
      patternScale: 1.0,
    },
    colliderParams: {
      strategy: 'compound_boxes',
      paddingM: 0.02,
      autoGround: true,
    },
    physicsParams: {
      massKg: 54200,
      friction: 0.85,
      restitution: 0.03,
      windStrength: 0.05,
      damping: 0.94,
    },
    audioParams: {
      profile: 'metal_clang',
      baseFreqHz: 112,
      resonance: 0.58,
      decaySec: 0.45,
    },
    vrmAnchors: [],
  };
}

function generateBritishTigerStandaloneCode(recipe: ProceduralRecipe): string {
  const liveryIdx = Math.round(recipe.geometryParams.livery ?? 0);
  const cutaway = Math.round(recipe.geometryParams.cutawayPct ?? 0);
  return `  // Tiger I, Built in Britain ("DAUNTLESS" T.352617 · QF 17-pdr · RR Meteor V12 · Christie 5-Wheel · Cutaway ${cutaway}% · Livery ${liveryIdx})
  const armorMat = new THREE.MeshStandardMaterial({ color: '${recipe.materialParams.baseColor}', metalness: 0.24, roughness: 0.72 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '${recipe.materialParams.accentColor}', metalness: 0.35, roughness: 0.65 });
  const gunMat = new THREE.MeshStandardMaterial({ color: '#2b3036', metalness: 0.78, roughness: 0.34 });

  // Tiger I Box Hull (6.28 m x 3.56 m)
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.40, 1.24, 6.20), armorMat);
  hull.position.set(0, 1.08, 0);
  group.add(hull);

  // Horseshoe Turret + Ordnance QF 17-Pounder L/55 Barrel & Twin-Baffle Muzzle Brake
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.22, 0.88, 24), armorMat);
  turret.position.set(0, 2.18, 0.14);
  group.add(turret);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.088, 4.18, 16), gunMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 2.18, 3.30);
  group.add(barrel);

  // 5 Christie Rubber-Rimmed Road Wheels per side
  for (const side of [-1, 1]) {
    for (const wz of [1.96, 0.98, 0, -0.98, -1.96]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.24, 20), darkMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.42, 0.46, wz);
      group.add(wheel);
    }
  }
`;
}

export const BRITISH_TIGER_TANK_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'tank_tiger_british_v1',
  shortLabel: 'British Tiger I',
  name: 'Tiger I, Built in Britain ("DAUNTLESS" QF 17-pdr Heavy Tank)',
  category: 'Complete Vehicles',
  description:
    'What-if British-built Tiger I heavy tank ("DAUNTLESS" T.352617) combining the 100 mm German box hull with British Ordnance QF 17-pounder (76.2 mm L/55) gun & twin-baffle muzzle brake, Rolls-Royce Meteor 27L V12 powerpack, 5-wheel Christie suspension, Wireless Set No. 19 bustle, Merritt-Brown Z51R gearbox, Allied Star-in-Circle glacis, and progressive 0%–100% left-side walk-in interior cutaway.',
  isMainAssembly: true,
  sliders: [
    {
      key: 'livery',
      label: 'Livery (0 SCC 15 Olive · 1 Desert · 2 Bovington)',
      min: 0,
      max: 2,
      step: 1,
      unit: '',
    },
    {
      key: 'cutawayPct',
      label: 'Left-Side Progressive Cutaway',
      min: 0,
      max: 100,
      step: 5,
      unit: '%',
    },
    {
      key: 'turretDeg',
      label: 'Turret Traverse Angle',
      min: -180,
      max: 180,
      step: 5,
      unit: '°',
    },
    {
      key: 'gunDeg',
      label: 'QF 17-Pounder Elevation',
      min: -8,
      max: 20,
      step: 1,
      unit: '°',
    },
  ],
  presets: [
    {
      id: 'british_tiger_normandy_preset',
      label: 'SCC 15 Olive — "DAUNTLESS" T.352617',
      recipe: makeBritishTigerRecipe(
        'tank_tiger_british_v1',
        'british_tiger_normandy_preset',
        'Tiger I, Built in Britain — "DAUNTLESS"',
        0,
        0,
        0,
        0,
        1944,
      ),
    },
    {
      id: 'british_tiger_cutaway_preset',
      label: 'Bovington 100% Cutaway Interior',
      recipe: makeBritishTigerRecipe(
        'tank_tiger_british_v1',
        'british_tiger_cutaway_preset',
        'Tiger I (British Pattern) — 100% Interior Cutaway',
        2,
        100,
        -22,
        8,
        1945,
      ),
    },
    {
      id: 'british_tiger_desert_preset',
      label: 'Desert Light Stone — "EL ALAMEIN"',
      recipe: makeBritishTigerRecipe(
        'tank_tiger_british_v1',
        'british_tiger_desert_preset',
        'Tiger I (British Pattern) — "EL ALAMEIN"',
        1,
        0,
        18,
        4,
        1943,
      ),
    },
  ],
  generate: generateBritishTigerTank,
  generateThreeModuleBody: generateBritishTigerStandaloneCode,
};

function makeSubpartRecipe(
  id: string,
  presetId: string,
  name: string,
  geometryParams: Record<string, number>,
  baseColor: string,
  accentColor: string,
  massKg: number,
  seed: number,
  colliderStrategy: 'compound_boxes' | 'convex_hull' = 'compound_boxes',
): ProceduralRecipe {
  return {
    version: '1.0.0',
    name,
    seed,
    family: 'custom_asset',
    customAssetId: id,
    presetId,
    geometryParams,
    constructionTiers: {
      explodeM: 0,
      wallThicknessM: 0.08,
      showInternalFrame: true,
      hallmarkDeboss: false,
    },
    materialParams: {
      preset: 'brushed_metal',
      baseColor,
      accentColor,
      metalness: 0.42,
      roughness: 0.56,
      clearcoat: 0.08,
      normalStrength: 0.48,
      wear: 0.22,
      emissiveIntensity: 0.85,
      patternScale: 1.0,
    },
    colliderParams: {
      strategy: colliderStrategy,
      paddingM: 0.02,
      autoGround: true,
    },
    physicsParams: {
      massKg,
      friction: 0.72,
      restitution: 0.04,
      windStrength: 0.04,
      damping: 0.92,
    },
    audioParams: {
      profile: 'metal_clang',
      baseFreqHz: 148,
      resonance: 0.62,
      decaySec: 0.4,
    },
    vrmAnchors: [],
  };
}

/** Sub-Part 1: British Tiger Turret & Ordnance QF 17-Pounder Complete Assembly */
export const TANK_QF17PDR_TURRET_SUBPART: CustomParametricAssetDefinition = {
  id: 'tank_qf17pdr_turret_v1',
  shortLabel: 'QF 17-pdr Turret',
  name: 'British Tiger Turret & Ordnance QF 17-Pounder Assembly',
  category: 'Complete Vehicles',
  description:
    'Standalone modular 2.0 m ball-race horseshoe turret armed with the British Ordnance QF 17-pounder (76.2 mm L/55), twin-baffle muzzle brake, sliding-wedge breech, coaxial 7.92 mm Besa MG, Wireless Set No. 19 bustle, crew seats, and ready-use brass rounds. Snaps directly into tank_tiger_british_v1.',
  isMainAssembly: false,
  parentAssetId: 'tank_tiger_british_v1',
  sliders: [
    { key: 'cutaway', label: 'Left Turret Wall Cutaway (0 Sealed · 1 Open)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'gunDeg', label: 'QF 17-pdr Elevation', min: -8, max: 20, step: 1, unit: '°' },
    { key: 'livery', label: 'Finish (0 SCC 15 · 1 Desert · 2 Museum)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'tiger_turret_cutaway_preset',
      label: 'QF 17-pdr Turret — Cutaway Interior',
      recipe: makeSubpartRecipe(
        'tank_qf17pdr_turret_v1',
        'tiger_turret_cutaway_preset',
        'QF 17-Pounder Turret Assembly (Cutaway)',
        { cutaway: 1, gunDeg: 6, livery: 0 },
        '#62684c',
        '#e8c948',
        11200,
        1701,
      ),
    },
    {
      id: 'tiger_turret_sealed_preset',
      label: 'QF 17-pdr Turret — Sealed Armour',
      recipe: makeSubpartRecipe(
        'tank_qf17pdr_turret_v1',
        'tiger_turret_sealed_preset',
        'QF 17-Pounder Turret Assembly (Sealed)',
        { cutaway: 0, gunDeg: 0, livery: 0 },
        '#62684c',
        '#e8c948',
        11200,
        1702,
      ),
    },
  ],
  generate: generateBritishTigerTurretSubpart,
  generateThreeModuleBody: () => `  // Standalone British Tiger QF 17-pdr Turret Sub-Assembly
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.22, 0.88, 24), new THREE.MeshStandardMaterial({ color: '#62684c', roughness: 0.72 }));
  turret.position.set(0, 0.44, 0);
  group.add(turret);
`,
};

/** Sub-Part 2: Rolls-Royce Meteor Mk. IVB 27-Litre V12 Powerpack */
export const TANK_RR_METEOR_V12_SUBPART: CustomParametricAssetDefinition = {
  id: 'tank_rr_meteor_v12_v1',
  shortLabel: 'Meteor 27L V12',
  name: 'Rolls-Royce Meteor Mk. IVB 27-Litre V12 Powerpack',
  category: 'Complete Vehicles',
  description:
    'Complete 600 hp 60° V12 Merlin-derived tank powerpack mounted in a 4-point service cradle with twin aluminum DOHC banks, cast exhaust headers, twin copper honeycomb radiator cores, live spinning axial cooling fans, and rear flywheel coupling. Snaps into tank_tiger_british_v1.',
  isMainAssembly: false,
  parentAssetId: 'tank_tiger_british_v1',
  sliders: [
    { key: 'rpmScale', label: 'Cooling Fan & Idle Speed', min: 0.2, max: 2.5, step: 0.1, unit: 'x' },
  ],
  presets: [
    {
      id: 'rr_meteor_v12_std_preset',
      label: 'Meteor Mk. IVB 600 hp Powerpack',
      recipe: makeSubpartRecipe(
        'tank_rr_meteor_v12_v1',
        'rr_meteor_v12_std_preset',
        'Rolls-Royce Meteor Mk. IVB 27L V12',
        { rpmScale: 1.0 },
        '#adb6bf',
        '#b86b42',
        1480,
        2701,
      ),
    },
  ],
  generate: generateMeteorV12Subpart,
  generateThreeModuleBody: () => `  // Standalone Rolls-Royce Meteor 27-Litre 60° V12 Powerpack
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.72, 1.48), new THREE.MeshStandardMaterial({ color: '#adb6bf', metalness: 0.84, roughness: 0.3 }));
  block.position.set(0, 0.56, 0);
  group.add(block);
`,
};

/** Sub-Part 3: Christie 5-Wheel Suspension & Articulated Track Pod */
export const TANK_CHRISTIE_GEAR_SUBPART: CustomParametricAssetDefinition = {
  id: 'tank_christie_running_gear_v1',
  shortLabel: 'Christie 5-Wheel Pod',
  name: 'Christie 5-Wheel Suspension & Cast-Steel Track Pod',
  category: 'Complete Vehicles',
  description:
    'British heavy cruiser running gear replacing interleaved German road wheels: five large rubber-rimmed Christie road wheels on internal coil-spring housings, front toothed drive sprocket, rear idler, and 84 live articulated cast-steel track links. Snaps onto tank_tiger_british_v1.',
  isMainAssembly: false,
  parentAssetId: 'tank_tiger_british_v1',
  sliders: [
    { key: 'driveSpeed', label: 'Live Track Drive Speed', min: 0, max: 2, step: 0.1, unit: 'x' },
    { key: 'livery', label: 'Finish (0 SCC 15 · 1 Desert · 2 Museum)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'christie_pod_std_preset',
      label: 'Christie 5-Wheel Track Assembly',
      recipe: makeSubpartRecipe(
        'tank_christie_running_gear_v1',
        'christie_pod_std_preset',
        'Christie 5-Wheel Suspension & Track Pod',
        { driveSpeed: 0.6, livery: 0 },
        '#62684c',
        '#4c4640',
        4250,
        5001,
        'convex_hull',
      ),
    },
  ],
  generate: generateChristieRunningGearSubpart,
  generateThreeModuleBody: () => `  // Standalone Christie 5-Wheel Suspension & Track Pod
  for (const wz of [1.96, 0.98, 0, -0.98, -1.96]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.24, 20), new THREE.MeshStandardMaterial({ color: '#62684c', roughness: 0.7 }));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.46, wz);
    group.add(wheel);
  }
`,
};

/** Sub-Part 4: QF 17-Pounder Armoured Ammo Bin, Wireless Set No. 19 & Steering Kit */
export const TANK_17PDR_AMMO_RADIO_SUBPART: CustomParametricAssetDefinition = {
  id: 'tank_17pdr_ammo_rack_v1',
  shortLabel: '17-pdr Ammo & Wireless 19',
  name: 'QF 17-Pounder Stowage Rack & Wireless Set No. 19 Kit',
  category: 'Complete Vehicles',
  description:
    'Interior fighting-compartment sub-assembly featuring an armoured honeycomb rack loaded with 16 brass 76.2 mm QF 17-pounder APDS/HE shells, the British Wireless Set No. 19 Mk. III dual-band transceiver with illuminated vernier dials, and Merritt-Brown twin steering tillers.',
  isMainAssembly: false,
  parentAssetId: 'tank_tiger_british_v1',
  sliders: [],
  presets: [
    {
      id: 'tiger_ammo_radio_std_preset',
      label: '17-pdr Brass Stowage & Wireless No. 19',
      recipe: makeSubpartRecipe(
        'tank_17pdr_ammo_rack_v1',
        'tiger_ammo_radio_std_preset',
        'QF 17-pdr Ammo Rack & Wireless Set No. 19',
        {},
        '#e9e6d8',
        '#d1a94b',
        620,
        1901,
      ),
    },
  ],
  generate: generateTigerAmmoRadioSubpart,
  generateThreeModuleBody: () => `  // Standalone QF 17-pdr Stowage Bin & Wireless Set No. 19
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.06, 1.38), new THREE.MeshStandardMaterial({ color: '#424742', roughness: 0.8 }));
  deck.position.set(0, 0.03, 0);
  group.add(deck);
`,
};

export const BRITISH_TIGER_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  BRITISH_TIGER_TANK_CUSTOM_ASSET,
  TANK_QF17PDR_TURRET_SUBPART,
  TANK_RR_METEOR_V12_SUBPART,
  TANK_CHRISTIE_GEAR_SUBPART,
  TANK_17PDR_AMMO_RADIO_SUBPART,
];
