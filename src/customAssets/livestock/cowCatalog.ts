import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildPastureCowAsset } from './cowBuilder';
import { COW_ANATOMY_METRICS, COW_BREEDS } from './cowMath';

function buildCowCodegenBody(recipe: ProceduralRecipe): string {
  return `
  // Livestock & Ranch — ${recipe.name} (Rideable Pet Mount + 8-Zone Primal Cuts)
  const root = new THREE.Group();
  root.name = 'LivestockCowRoot';

  const hideMat = new THREE.MeshStandardMaterial({ color: ${JSON.stringify(recipe.materialParams.baseColor)}, roughness: 0.74 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.15, 12, 24), hideMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 1.0, -0.1);

  const saddlePivot = new THREE.Group();
  saddlePivot.name = 'CowSaddlePivot';
  saddlePivot.position.set(0, ${COW_ANATOMY_METRICS.saddleSeatY}, ${COW_ANATOMY_METRICS.saddleSeatZ});
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.06, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x6c3c1e, roughness: 0.42 }),
  );
  saddlePivot.add(seat);

  const udderPivot = new THREE.Group();
  udderPivot.name = 'CowUdderPivot';
  udderPivot.position.set(0, 0.63, -0.415);
  for (const [name, x, z] of [
    ['MILKING_SOCKET_TEAT_FL', -0.052, 0.05],
    ['MILKING_SOCKET_TEAT_FR', 0.052, 0.05],
    ['MILKING_SOCKET_TEAT_RL', -0.048, -0.05],
    ['MILKING_SOCKET_TEAT_RR', 0.048, -0.05],
  ] as const) {
    const sock = new THREE.Object3D();
    sock.name = name;
    sock.position.set(x, -0.115, z);
    udderPivot.add(sock);
  }

  const headPivot = new THREE.Group();
  headPivot.name = 'CowHeadPivot';
  headPivot.position.set(0, 1.24, 0.84);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), hideMat);
  head.position.set(0, 0.04, 0.14);
  headPivot.add(head);

  root.add(torso, saddlePivot, udderPivot, headPivot);
  return root;
`;
}

export const LIVESTOCK_COW_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'livestock_cow_v1',
  shortLabel: 'Pasture Cow & Dairy',
  name: 'Pasture Cow (Rideable Pet Mount, Dairy Milking Sockets & Primal Cuts)',
  category: 'Livestock & Ranch',
  description:
    'Sculpted heritage cow (Holstein, Hereford, Scottish Highland, or Jersey) with 4 named teat milking sockets, live milk pail & stool, removable Western Ranch Saddle & bridle halter, full 10-socket VRM 1.0 riding/milking rig, and an 8-region Primal Cuts culinary chart.',
  isMainAssembly: true,
  sliders: [
    {
      key: 'cowBreed',
      label: 'Breed',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Holstein' },
        { value: 1, label: 'Hereford' },
        { value: 2, label: 'Highland' },
        { value: 3, label: 'Jersey' },
      ],
    },
    {
      key: 'saddleMounted',
      label: 'Pet Ranch Saddle',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Bareback' },
        { value: 1, label: 'Saddled Mount' },
      ],
    },
    {
      key: 'milkingStation',
      label: 'Milking Station',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Pasture Only' },
        { value: 1, label: 'Pail & Stool' },
      ],
    },
    {
      key: 'primalChartVisible',
      label: 'Primal Cuts Chart',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Natural Coat' },
        { value: 1, label: 'Show 8 Cuts' },
      ],
    },
    {
      key: 'showHorns',
      label: 'Horns',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Polled' },
        { value: 1, label: 'Horned' },
      ],
    },
  ],
  presets: [
    {
      id: 'cow_holstein_mount',
      label: 'Holstein Dairy & Mount',
      recipe: makeCustomRecipe({
        customAssetId: 'livestock_cow_v1',
        presetId: 'cow_holstein_mount',
        name: 'Holstein Friesian Dairy Cow (Milking Station & Ranch Saddle)',
        seed: 7101,
        geometryParams: { cowBreed: 0, saddleMounted: 1, milkingStation: 1, primalChartVisible: 0, showHorns: 1 },
        materialPreset: 'velvet_sheen',
        baseColor: COW_BREEDS.holstein.baseHex,
        accentColor: COW_BREEDS.holstein.patchHex,
        colliderStrategy: 'compound_boxes',
        massKg: 680,
        paddingM: 0.015,
      }),
    },
    {
      id: 'cow_butcher_primal_chart',
      label: 'Primal Cuts Anatomy Chart',
      recipe: makeCustomRecipe({
        customAssetId: 'livestock_cow_v1',
        presetId: 'cow_butcher_primal_chart',
        name: 'Bovine 8-Primal-Cut Culinary Breakdown Chart',
        seed: 7102,
        geometryParams: { cowBreed: 1, saddleMounted: 0, milkingStation: 0, primalChartVisible: 1, showHorns: 1 },
        materialPreset: 'velvet_sheen',
        baseColor: COW_BREEDS.hereford.baseHex,
        accentColor: '#f97316',
        colliderStrategy: 'compound_boxes',
        massKg: 720,
        paddingM: 0.015,
      }),
    },
    {
      id: 'cow_scottish_highland',
      label: 'Scottish Highland Pet',
      recipe: makeCustomRecipe({
        customAssetId: 'livestock_cow_v1',
        presetId: 'cow_scottish_highland',
        name: 'Scottish Highland Shaggy Pet Cow (Saddled)',
        seed: 7103,
        geometryParams: { cowBreed: 2, saddleMounted: 1, milkingStation: 0, primalChartVisible: 0, showHorns: 1 },
        materialPreset: 'velvet_sheen',
        baseColor: COW_BREEDS.highland.baseHex,
        accentColor: COW_BREEDS.highland.blanketHex,
        colliderStrategy: 'compound_boxes',
        massKg: 600,
        paddingM: 0.015,
      }),
    },
    {
      id: 'cow_jersey_fawn',
      label: 'Jersey Cream Dairy',
      recipe: makeCustomRecipe({
        customAssetId: 'livestock_cow_v1',
        presetId: 'cow_jersey_fawn',
        name: 'Jersey Golden-Fawn Dairy Cow (Milking Pail & Saddle)',
        seed: 7104,
        geometryParams: { cowBreed: 3, saddleMounted: 1, milkingStation: 1, primalChartVisible: 0, showHorns: 0 },
        materialPreset: 'velvet_sheen',
        baseColor: COW_BREEDS.jersey.baseHex,
        accentColor: COW_BREEDS.jersey.saddleLeatherHex,
        colliderStrategy: 'compound_boxes',
        massKg: 490,
        paddingM: 0.015,
      }),
    },
  ],
  generate: buildPastureCowAsset,
  generateThreeModuleBody: buildCowCodegenBody,
};
