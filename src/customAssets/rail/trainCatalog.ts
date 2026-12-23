import { CustomParametricAssetDefinition } from '../types';
import { ProceduralRecipe } from '../../types/recipe';
import {
  generatePassengerCoachSubpart,
  generateProceduralTrain,
} from './trainBuilder';
import { TRAIN_SPECS } from './trainMath';

function makeTrainRecipe(
  id: string,
  presetId: string,
  name: string,
  archetypeIdx: 0 | 1 | 2,
  coupledCars: number,
  seed: number,
): ProceduralRecipe {
  const spec =
    archetypeIdx === 1
      ? TRAIN_SPECS.bullet_shinkansen
      : archetypeIdx === 2
        ? TRAIN_SPECS.diesel_freight
        : TRAIN_SPECS.steam_pacific;

  return {
    version: '1.0.0',
    name,
    seed,
    family: 'custom_asset',
    customAssetId: id,
    presetId,
    geometryParams: {
      archetype: archetypeIdx,
      coupledCars,
      trackVisible: 1,
      cutaway: 0,
      headlightIntensity: 1.25,
    },
    constructionTiers: {
      explodeM: 0,
      wallThicknessM: 0.04,
      showInternalFrame: true,
      hallmarkDeboss: false,
    },
    materialParams: {
      preset: archetypeIdx === 1 ? 'thin_film_chrome' : 'brushed_metal',
      baseColor: spec.bodyHex,
      accentColor: spec.accentHex,
      metalness: archetypeIdx === 1 ? 0.38 : 0.68,
      roughness: archetypeIdx === 1 ? 0.2 : 0.36,
      clearcoat: archetypeIdx === 1 ? 0.72 : 0.28,
      normalStrength: 0.45,
      wear: archetypeIdx === 2 ? 0.24 : 0.08,
      emissiveIntensity: 1.2,
      patternScale: 1.0,
    },
    colliderParams: {
      strategy: 'compound_boxes',
      paddingM: 0.02,
      autoGround: true,
    },
    physicsParams: {
      massKg: spec.dryMassKg + coupledCars * spec.coachMassKg,
      friction: 0.35,
      restitution: 0.05,
      windStrength: 0.1,
      damping: 0.92,
    },
    audioParams: {
      profile: 'metal_clang',
      baseFreqHz: archetypeIdx === 2 ? 118 : 168,
      resonance: 0.62,
      decaySec: 0.55,
    },
    vrmAnchors: [],
  };
}

function generateTrainStandaloneCode(recipe: ProceduralRecipe): string {
  const arch = Math.round(recipe.geometryParams.archetype ?? 0);
  const cars = Math.round(recipe.geometryParams.coupledCars ?? 1);
  return `  // Express Train Consist (1.435 m Standard Gauge · Archetype ${arch} · +${cars} Coupled Cars)
  const gauge = 1.435;
  const railTopY = 0.24;
  const steelMat = new THREE.MeshStandardMaterial({ color: '${recipe.materialParams.baseColor}', metalness: 0.68, roughness: 0.32 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '${recipe.materialParams.accentColor}', metalness: 0.55, roughness: 0.25 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#222730', metalness: 0.72, roughness: 0.48 });

  // Ballasted track & steel running rails
  const ballast = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 28), new THREE.MeshStandardMaterial({ color: '#6b6f75', roughness: 0.94 }));
  ballast.position.set(0, 0.07, 0);
  group.add(ballast);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 28), new THREE.MeshStandardMaterial({ color: '#9ea7b4', metalness: 0.92, roughness: 0.22 }));
    rail.position.set(side * gauge * 0.5, 0.19, 0);
    group.add(rail);
  }
  // Locomotive carbody / boiler core
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.04, 2.8, 13.6), steelMat);
  body.position.set(0, railTopY + 2.4, 5.2);
  group.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.22, 13.6), accentMat);
  stripe.position.set(0, railTopY + 1.85, 5.2);
  group.add(stripe);
  const underframe = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.55, 13.8), ironMat);
  underframe.position.set(0, railTopY + 0.85, 5.2);
  group.add(underframe);
`;
}

export const TRAIN_LOCOMOTIVE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'train_locomotive_express_v1',
  shortLabel: 'Express Train',
  name: 'Express Train & Locomotive (1.435 m Gauge)',
  category: 'Complete Vehicles',
  description:
    '1:1 standard-gauge (1.435 m) interactive rail locomotive & coupled consist with 3 switchable archetypes: Heritage 4-6-2 Pacific Steam Express with animated Walschaerts crank/side-rod valve gear & live steam plume, E5 High-Speed Shinkansen Bullet Train with raising roof pantograph & sliding passenger doors, and SD70-ACe Co-Co Heavy Diesel-Electric Freight Locomotive.',
  isMainAssembly: true,
  sliders: [
    {
      key: 'archetype',
      label: 'Train Class (0 Steam · 1 Bullet · 2 Diesel)',
      min: 0,
      max: 2,
      step: 1,
      unit: '',
    },
    {
      key: 'coupledCars',
      label: 'Coupled Coaches / Well Cars',
      min: 0,
      max: 2,
      step: 1,
      unit: 'cars',
    },
    {
      key: 'trackVisible',
      label: 'Ballasted 1.435 m Track Bed',
      min: 0,
      max: 1,
      step: 1,
      unit: '',
    },
    {
      key: 'cutaway',
      label: 'Interior Roof & Side Cutaway',
      min: 0,
      max: 1,
      step: 1,
      unit: '',
    },
    {
      key: 'headlightIntensity',
      label: 'Headlamp & Marker Intensity',
      min: 0.2,
      max: 2.0,
      step: 0.1,
      unit: 'x',
    },
  ],
  presets: [
    {
      id: 'train_steam_pacific_preset',
      label: '4-6-2 Pacific Steam Express',
      recipe: makeTrainRecipe(
        'train_locomotive_express_v1',
        'train_steam_pacific_preset',
        '4-6-2 Pacific Steam Express',
        0,
        1,
        4014,
      ),
    },
    {
      id: 'train_shinkansen_bullet_preset',
      label: 'E5 Shinkansen Bullet Train',
      recipe: makeTrainRecipe(
        'train_locomotive_express_v1',
        'train_shinkansen_bullet_preset',
        'E5 Shinkansen Bullet Train',
        1,
        1,
        5005,
      ),
    },
    {
      id: 'train_sd70_diesel_preset',
      label: 'SD70-ACe Heavy Diesel Freight',
      recipe: makeTrainRecipe(
        'train_locomotive_express_v1',
        'train_sd70_diesel_preset',
        'SD70-ACe Heavy Diesel Freight',
        2,
        1,
        7070,
      ),
    },
  ],
  generate: generateProceduralTrain,
  generateThreeModuleBody: generateTrainStandaloneCode,
};

export const TRAIN_PASSENGER_COACH_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'train_passenger_coach_v1',
  shortLabel: 'Passenger Coach',
  name: 'Express Passenger Parlor Coach (AAR Coupler)',
  category: 'Complete Vehicles',
  description:
    'Modular 1.435 m standard-gauge express passenger coach with dual AAR Type-E knuckle coupler snap sockets, recessed panoramic windows, walk-in interior seating aisle, and roof cutaway.',
  isMainAssembly: false,
  parentAssetId: 'train_locomotive_express_v1',
  sliders: [
    {
      key: 'archetype',
      label: 'Coach Style (0 Heritage · 1 Shinkansen)',
      min: 0,
      max: 1,
      step: 1,
      unit: '',
    },
    {
      key: 'coachLengthM',
      label: 'Coach Body Length',
      min: 9.0,
      max: 14.5,
      step: 0.5,
      unit: 'm',
    },
    {
      key: 'cutaway',
      label: 'Roof Cutaway',
      min: 0,
      max: 1,
      step: 1,
      unit: '',
    },
  ],
  presets: [
    {
      id: 'coach_heritage_parlor',
      label: 'Heritage Clerestory Parlor Coach',
      recipe: {
        version: '1.0.0',
        name: 'Heritage Clerestory Parlor Coach',
        seed: 4015,
        family: 'custom_asset',
        customAssetId: 'train_passenger_coach_v1',
        presetId: 'coach_heritage_parlor',
        geometryParams: { archetype: 0, coachLengthM: 11.4, cutaway: 0 },
        constructionTiers: { explodeM: 0, wallThicknessM: 0.04, showInternalFrame: true, hallmarkDeboss: false },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#1f4338',
          accentColor: '#d4a348',
          metalness: 0.42,
          roughness: 0.34,
          clearcoat: 0.25,
          normalStrength: 0.4,
          wear: 0.08,
          emissiveIntensity: 1.0,
          patternScale: 1.0,
        },
        colliderParams: { strategy: 'compound_boxes', paddingM: 0.02, autoGround: true },
        physicsParams: { massKg: 54000, friction: 0.35, restitution: 0.05, windStrength: 0.1, damping: 0.92 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 185, resonance: 0.58, decaySec: 0.48 },
        vrmAnchors: [],
      },
    },
    {
      id: 'coach_shinkansen_saloon',
      label: 'Shinkansen Green Car Coach',
      recipe: {
        version: '1.0.0',
        name: 'Shinkansen Green Car Coach',
        seed: 5006,
        family: 'custom_asset',
        customAssetId: 'train_passenger_coach_v1',
        presetId: 'coach_shinkansen_saloon',
        geometryParams: { archetype: 1, coachLengthM: 12.4, cutaway: 0 },
        constructionTiers: { explodeM: 0, wallThicknessM: 0.04, showInternalFrame: true, hallmarkDeboss: false },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#eef2f6',
          accentColor: '#14b8a6',
          metalness: 0.36,
          roughness: 0.2,
          clearcoat: 0.72,
          normalStrength: 0.3,
          wear: 0.02,
          emissiveIntensity: 1.0,
          patternScale: 1.0,
        },
        colliderParams: { strategy: 'compound_boxes', paddingM: 0.02, autoGround: true },
        physicsParams: { massKg: 42000, friction: 0.35, restitution: 0.05, windStrength: 0.1, damping: 0.92 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 210, resonance: 0.52, decaySec: 0.42 },
        vrmAnchors: [],
      },
    },
  ],
  generate: generatePassengerCoachSubpart,
  generateThreeModuleBody: (recipe) => `  // Express Passenger Coach (${recipe.geometryParams.coachLengthM ?? 11.4} m · AAR Knuckle Couplers)
  const coach = new THREE.Mesh(new THREE.BoxGeometry(3.04, 2.66, ${recipe.geometryParams.coachLengthM ?? 11.4}), new THREE.MeshStandardMaterial({ color: '${recipe.materialParams.baseColor}', metalness: 0.42, roughness: 0.34 }));
  coach.position.set(0, 2.63, 0);
  group.add(coach);
`,
};

export const TRAIN_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  TRAIN_LOCOMOTIVE_CUSTOM_ASSET,
  TRAIN_PASSENGER_COACH_CUSTOM_ASSET,
];
