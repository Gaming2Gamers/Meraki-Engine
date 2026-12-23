import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildBackyardBbqAsset } from './bbqBuilder';
import { getBbqArchetypeSpec } from './bbqMath';

function buildBbqCodegenSnippet(recipe: ProceduralRecipe): string {
  const spec = getBbqArchetypeSpec(recipe.geometryParams.archetype ?? 0);
  const lidOpen = Number(recipe.geometryParams.lidOpen01 ?? 0.65).toFixed(2);
  return `  // Backyard BBQ Grill & Smoker Station (${spec.label} · ${spec.maxBtuPerHr.toLocaleString()} BTU/hr)
  // True 1:1 meter scale grounded at y = 0 with hinged BbqLidPivot & FOOD_SOCKET_GRILL_ZONE_1..4
  const archetype = Math.round(params.archetype ?? ${spec.index});
  const lidOpen01 = params.lidOpen01 ?? ${lidOpen};

  const legGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.72, 12);
  const bodyGeo = archetype === 1
    ? new THREE.SphereGeometry(0.285, 28, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)
    : archetype === 2
      ? new THREE.CylinderGeometry(0.245, 0.245, 0.82, 24)
      : new THREE.BoxGeometry(0.8, 0.66, 0.5);
  if (archetype === 2) bodyGeo.rotateZ(Math.PI / 2);
  const grateBarGeo = new THREE.BoxGeometry(0.012, 0.01, 0.42);
  disposables.push(legGeo, bodyGeo, grateBarGeo);

  const chassis = new THREE.Mesh(bodyGeo, primaryMat);
  chassis.position.y = archetype === 1 ? 0.78 : archetype === 2 ? 0.84 : 0.44;
  root.add(chassis);

  const lidPivot = new THREE.Group();
  lidPivot.name = 'BbqLidPivot';
  lidPivot.position.set(0, archetype === 1 ? 0.785 : 0.905, archetype === 1 ? -0.285 : -0.225);
  lidPivot.rotation.x = -lidOpen01 * 1.25;
  lidPivot.userData.kinematicJoint = { jointId: 'bbq_lid_hinge', kind: 'hinge', axis: [1, 0, 0], minLimit: -1.32, maxLimit: 0 };
  const lidGeo = archetype === 1
    ? new THREE.SphereGeometry(0.288, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.48)
    : new THREE.BoxGeometry(0.76, 0.22, 0.46);
  disposables.push(lidGeo);
  const lidMesh = new THREE.Mesh(lidGeo, primaryMat);
  lidMesh.position.set(0, archetype === 1 ? 0 : 0.11, archetype === 1 ? 0.285 : 0.23);
  lidPivot.add(lidMesh);
  root.add(lidPivot);

  // Grate Food Compatibility Sockets (FOOD_SOCKET_GRILL_ZONE_1..4)
  const grateY = archetype === 1 ? 0.788 : archetype === 2 ? 0.848 : 0.892;
  const zoneCoords: Array<[number, number]> = [[-0.17, 0.03], [0.06, 0.07], [0.18, -0.05], [-0.14, -0.1]];
  zoneCoords.forEach(([x, z], idx) => {
    const socket = new THREE.Object3D();
    socket.name = \`FOOD_SOCKET_GRILL_ZONE_\${idx + 1}\`;
    socket.position.set(x, grateY, z);
    root.add(socket);
  });

  // VRM 1.0 Pitmaster Utensil Sockets (Spatula, Tongs & Grill Brush)
  const toolSocketSpecs: Array<[string, [number, number, number]]> = archetype === 1
    ? [['VRM_ANCHOR_bbq_spatula_socket', [-0.361, 0.673, -0.082]], ['VRM_ANCHOR_bbq_tongs_socket', [-0.361, 0.673, 0.0]], ['VRM_ANCHOR_bbq_grill_brush_socket', [-0.361, 0.673, 0.082]]]
    : archetype === 2
      ? [['VRM_ANCHOR_bbq_spatula_socket', [-0.235, 0.67, 0.513]], ['VRM_ANCHOR_bbq_tongs_socket', [-0.1, 0.67, 0.513]], ['VRM_ANCHOR_bbq_grill_brush_socket', [0.035, 0.67, 0.513]]]
      : [['VRM_ANCHOR_bbq_spatula_socket', [-0.65, 0.788, 0.296]], ['VRM_ANCHOR_bbq_tongs_socket', [-0.558, 0.788, 0.296]], ['VRM_ANCHOR_bbq_grill_brush_socket', [-0.466, 0.788, 0.296]]];
  toolSocketSpecs.forEach(([name, pos]) => {
    const s = new THREE.Object3D();
    s.name = name;
    s.position.set(pos[0], pos[1], pos[2]);
    root.add(s);
  });

  const update = (_dt: number, _elapsed: number) => {};`;
}

export const BACKYARD_BBQ_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'appliance_bbq_grill_v1',
  shortLabel: 'Backyard BBQ Grill',
  name: 'Backyard BBQ Grill & Smoker Station',
  category: 'Appliances & Culinary',
  description:
    'True 1:1 scale interactive outdoor BBQ suite featuring 3 distinct archetypes: 4-Burner Stainless Gas Grill (LP tank, recessed CW shape.holes side burner, flavorizer tents, blue flame cones), 22" Porcelain Charcoal Kettle (glossy dome, CW daisy-wheel damper, glowing hardwood lump coals), and Texas Offset Barrel Smoker (rolled steel drum, bolted wood firebox, tall exhaust stack, spoked wagon wheels) with live Maillard searing steak, smash burgers, bratwurst, corn, analog lid thermometers, and rising wood-smoke wisps.',
  sliders: [
    {
      key: 'archetype',
      label: 'Grill Archetype',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: '4-Burner Gas' },
        { value: 1, label: 'Charcoal Kettle' },
        { value: 2, label: 'Offset Smoker' },
      ],
    },
    {
      key: 'heatSetting',
      label: 'Burner / Fire Heat',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Off' },
        { value: 1, label: 'Low' },
        { value: 2, label: 'Med' },
        { value: 3, label: 'Sear' },
      ],
    },
    { key: 'lidOpen01', label: 'Lid Hinge Open', min: 0, max: 1, step: 0.05 },
    { key: 'damperOpen01', label: 'Airflow Damper', min: 0, max: 1, step: 0.05 },
    { key: 'foodLoaded', label: 'Grate Food Loadout', min: 0, max: 1, step: 1 },
    { key: 'woodChipsActive', label: 'Hickory Smoke Chips', min: 0, max: 1, step: 1 },
  ],
  presets: [
    {
      id: 'bbq_gas_4burner',
      label: '4-Burner Stainless Gas',
      recipe: makeCustomRecipe({
        customAssetId: 'appliance_bbq_grill_v1',
        presetId: 'bbq_gas_4burner',
        name: 'Backyard BBQ — 4-Burner Stainless Gas Grill',
        seed: 7701,
        geometryParams: {
          archetype: 0,
          heatSetting: 2,
          lidOpen01: 0.72,
          damperOpen01: 0.8,
          foodLoaded: 1,
          woodChipsActive: 0,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#cfd6df',
        accentColor: '#d97706',
        colliderStrategy: 'obb',
        massKg: 58,
        paddingM: 0.008,
      }),
    },
    {
      id: 'bbq_charcoal_kettle',
      label: '22" Charcoal Kettle',
      recipe: makeCustomRecipe({
        customAssetId: 'appliance_bbq_grill_v1',
        presetId: 'bbq_charcoal_kettle',
        name: 'Backyard BBQ — 22" Porcelain Charcoal Kettle',
        seed: 7702,
        geometryParams: {
          archetype: 1,
          heatSetting: 3,
          lidOpen01: 0.78,
          damperOpen01: 0.85,
          foodLoaded: 1,
          woodChipsActive: 1,
        },
        materialPreset: 'thin_film_chrome',
        baseColor: '#1b1f28',
        accentColor: '#dc2626',
        colliderStrategy: 'convex_hull',
        massKg: 17.5,
        paddingM: 0.008,
      }),
    },
    {
      id: 'bbq_offset_smoker',
      label: 'Texas Offset Smoker',
      recipe: makeCustomRecipe({
        customAssetId: 'appliance_bbq_grill_v1',
        presetId: 'bbq_offset_smoker',
        name: 'Backyard BBQ — Texas Offset Barrel Smoker',
        seed: 7703,
        geometryParams: {
          archetype: 2,
          heatSetting: 1,
          lidOpen01: 0.68,
          damperOpen01: 0.65,
          foodLoaded: 1,
          woodChipsActive: 1,
        },
        materialPreset: 'carbon_kintsugi',
        baseColor: '#1f232b',
        accentColor: '#b45309',
        colliderStrategy: 'obb',
        massKg: 94,
        paddingM: 0.01,
      }),
    },
  ],
  generate: buildBackyardBbqAsset,
  generateThreeModuleBody: buildBbqCodegenSnippet,
};
