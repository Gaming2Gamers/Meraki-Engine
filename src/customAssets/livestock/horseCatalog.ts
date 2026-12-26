import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildHorseAsset } from './horseBuilder';
import { HORSE_ANATOMY_METRICS, HORSE_BREEDS } from './horseMath';

function buildHorseCodegenBody(recipe: ProceduralRecipe): string {
  return `
  // Livestock & Ranch — ${recipe.name} (Articulated 2-Bone IK Horse & Rider Mount)
  const root = new THREE.Group();
  root.name = 'LivestockHorseRoot';

  const coatMat = new THREE.MeshStandardMaterial({ color: ${JSON.stringify(recipe.materialParams.baseColor)}, roughness: 0.62 });
  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'HorseBodyPivot';
  bodyPivot.position.set(0, ${HORSE_ANATOMY_METRICS.bodyCenterY}, 0);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.255, 0.88, 12, 24), coatMat);
  torso.rotation.x = Math.PI / 2;
  bodyPivot.add(torso);

  const saddleGroup = new THREE.Group();
  saddleGroup.name = 'HorseSaddleGroup';
  saddleGroup.position.set(0, ${HORSE_ANATOMY_METRICS.saddleSeatY - HORSE_ANATOMY_METRICS.bodyCenterY}, ${HORSE_ANATOMY_METRICS.saddleSeatZ});
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.055, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x4a2514, roughness: 0.44 }),
  );
  saddleGroup.add(seat);
  bodyPivot.add(saddleGroup);

  const neckPivot = new THREE.Group();
  neckPivot.name = 'HorseNeckHeadPivot';
  neckPivot.position.set(0, ${HORSE_ANATOMY_METRICS.neckBaseY - HORSE_ANATOMY_METRICS.bodyCenterY}, ${HORSE_ANATOMY_METRICS.neckBaseZ});
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 0.72, 16), coatMat);
  neck.rotation.x = 0.52;
  neck.position.set(0, 0.31, 0.18);
  neckPivot.add(neck);
  bodyPivot.add(neckPivot);

  root.add(bodyPivot);
  return root;
`;
}

export const LIVESTOCK_HORSE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'livestock_horse_v1',
  shortLabel: 'Articulated Horse',
  name: 'Riding Horse (5 Breeds, 2-Bone IK Gaits, Bishop Mane/Tail & Tack)',
  category: 'Livestock & Ranch',
  description:
    'Anatomically sculpted articulated riding horse (Bay Thoroughbred, Dapple Gray Andalusian, Palomino Quarter Horse, Black Arabian, or Chestnut Clydesdale) with analytical 2-bone law-of-cosines IK legs, 6 live gait modes (Idle, Walk, Trot, Canter, Gallop, Rear), Parallel-Transport flowing mane & tail, removable English/Western saddle & bridle tack, and VRM 1.0 rider mount sockets.',
  isMainAssembly: true,
  sliders: [
    {
      key: 'horseBreed',
      label: 'Breed & Coat',
      min: 0,
      max: 4,
      step: 1,
      options: [
        { value: 0, label: 'Bay Thoroughbred' },
        { value: 1, label: 'Dapple Gray' },
        { value: 2, label: 'Palomino' },
        { value: 3, label: 'Black Arabian' },
        { value: 4, label: 'Clydesdale' },
      ],
    },
    {
      key: 'horseGait',
      label: 'Gait Mode',
      min: 0,
      max: 5,
      step: 1,
      options: [
        { value: 0, label: 'Idle' },
        { value: 1, label: 'Walk' },
        { value: 2, label: 'Trot' },
        { value: 3, label: 'Canter' },
        { value: 4, label: 'Gallop' },
        { value: 5, label: 'Rear' },
      ],
    },
    {
      key: 'saddleMounted',
      label: 'Saddle & Bridle',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Bareback' },
        { value: 1, label: 'Tacked Mount' },
      ],
    },
    {
      key: 'maneStyle',
      label: 'Mane Style',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Flowing' },
        { value: 1, label: 'Show Braids' },
        { value: 2, label: 'Short Sport' },
      ],
    },
    {
      key: 'neckFlexion',
      label: 'Neck Collection',
      min: -1,
      max: 1,
      step: 0.05,
    },
    {
      key: 'neckBend',
      label: 'Neck Lateral Bend',
      min: -1,
      max: 1,
      step: 0.05,
    },
  ],
  presets: [
    {
      id: 'horse_bay_thoroughbred',
      label: 'Bay Thoroughbred',
      recipe: makeCustomRecipe({
        customAssetId: 'livestock_horse_v1',
        presetId: 'horse_bay_thoroughbred',
        name: 'Bay Thoroughbred Riding Horse (English Tack)',
        seed: 7401,
        geometryParams: { horseBreed: 0, horseGait: 0, saddleMounted: 1, maneStyle: 0, neckFlexion: 0, neckBend: 0 },
        materialPreset: 'velvet_sheen',
        baseColor: HORSE_BREEDS.bay_thoroughbred.coatHex,
        accentColor: HORSE_BREEDS.bay_thoroughbred.blanketHex,
        colliderStrategy: 'convex_hull',
        massKg: 515,
        paddingM: 0.004,
      }),
    },
    {
      id: 'horse_dapple_gray',
      label: 'Dapple Gray Andalusian',
      recipe: makeCustomRecipe({
        customAssetId: 'livestock_horse_v1',
        presetId: 'horse_dapple_gray',
        name: 'Dapple Gray Andalusian Stallion (Flowing Mane)',
        seed: 7402,
        geometryParams: { horseBreed: 1, horseGait: 0, saddleMounted: 1, maneStyle: 0, neckFlexion: 0.25, neckBend: 0 },
        materialPreset: 'velvet_sheen',
        baseColor: HORSE_BREEDS.dapple_gray.coatHex,
        accentColor: HORSE_BREEDS.dapple_gray.blanketHex,
        colliderStrategy: 'convex_hull',
        massKg: 540,
        paddingM: 0.004,
      }),
    },
    {
      id: 'horse_palomino_quarter',
      label: 'Palomino Quarter Horse',
      recipe: makeCustomRecipe({
        customAssetId: 'livestock_horse_v1',
        presetId: 'horse_palomino_quarter',
        name: 'Palomino Quarter Horse (Western Ranch Saddle)',
        seed: 7403,
        geometryParams: { horseBreed: 2, horseGait: 0, saddleMounted: 1, maneStyle: 0, neckFlexion: -0.05, neckBend: 0 },
        materialPreset: 'velvet_sheen',
        baseColor: HORSE_BREEDS.palomino_quarter.coatHex,
        accentColor: HORSE_BREEDS.palomino_quarter.blanketHex,
        colliderStrategy: 'convex_hull',
        massKg: 525,
        paddingM: 0.004,
      }),
    },
    {
      id: 'horse_black_arabian',
      label: 'Black Arabian',
      recipe: makeCustomRecipe({
        customAssetId: 'livestock_horse_v1',
        presetId: 'horse_black_arabian',
        name: 'Black Arabian Endurance Mount',
        seed: 7404,
        geometryParams: { horseBreed: 3, horseGait: 0, saddleMounted: 1, maneStyle: 2, neckFlexion: 0.35, neckBend: 0 },
        materialPreset: 'velvet_sheen',
        baseColor: HORSE_BREEDS.black_arabian.coatHex,
        accentColor: HORSE_BREEDS.black_arabian.blanketHex,
        colliderStrategy: 'convex_hull',
        massKg: 435,
        paddingM: 0.004,
      }),
    },
    {
      id: 'horse_chestnut_clydesdale',
      label: 'Chestnut Clydesdale',
      recipe: makeCustomRecipe({
        customAssetId: 'livestock_horse_v1',
        presetId: 'horse_chestnut_clydesdale',
        name: 'Chestnut Clydesdale Draft Horse (Feathered Hooves)',
        seed: 7405,
        geometryParams: { horseBreed: 4, horseGait: 0, saddleMounted: 1, maneStyle: 1, neckFlexion: 0.1, neckBend: 0 },
        materialPreset: 'velvet_sheen',
        baseColor: HORSE_BREEDS.chestnut_clydesdale.coatHex,
        accentColor: HORSE_BREEDS.chestnut_clydesdale.blanketHex,
        colliderStrategy: 'convex_hull',
        massKg: 820,
        paddingM: 0.004,
      }),
    },
  ],
  generate: buildHorseAsset,
  generateThreeModuleBody: buildHorseCodegenBody,
};
