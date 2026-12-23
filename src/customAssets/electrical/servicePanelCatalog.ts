import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildServicePanelAsset } from './servicePanelBuilder';
import { getServicePanelArchetype, SERVICE_PANEL_ARCHETYPES } from './servicePanelMath';

function buildServicePanelCodegenSnippet(recipe: ProceduralRecipe): string {
  const spec = getServicePanelArchetype(recipe.geometryParams.archetype ?? 0);
  const studBay = Math.round(recipe.geometryParams.mountStyle ?? 0) === 0;
  const doorOpen = Number(recipe.geometryParams.doorOpen01 ?? 0.92).toFixed(2);
  return `  // Authentic ${spec.label} (${spec.nemaRating} · ${spec.mainAmps}A · 120/240V Split-Phase)
  // Real-world meter scale grounded at y = 0 with PanelDoorPivot, MainDisconnectBreaker & L1/L2 Bus
  const W = ${spec.widthM.toFixed(4)};
  const H = ${spec.heightM.toFixed(4)};
  const D = ${spec.depthM.toFixed(4)};
  const panelCenterY = ${studBay ? Math.max(0.86, 1.32 - spec.heightM * 0.5) + spec.heightM * 0.5 : spec.heightM * 0.5}.toFixed(4);
  const boxMat = new THREE.MeshStandardMaterial({ color: '${spec.enclosureHex}', roughness: 0.42, metalness: 0.52 });
  const busMat = new THREE.MeshStandardMaterial({ color: '#d4d8de', roughness: 0.24, metalness: 0.92 });
  const bondMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.3, metalness: 0.45 });

  const enclosure = new THREE.Group();
  enclosure.name = 'EnclosureTub';
  enclosure.position.y = Number(panelCenterY);
  const backGeo = new THREE.BoxGeometry(W, H, 0.006);
  const sideGeo = new THREE.BoxGeometry(0.006, H, D);
  const capGeo = new THREE.BoxGeometry(W, 0.006, D);
  disposables.push(backGeo, sideGeo, capGeo);
  const back = new THREE.Mesh(backGeo, boxMat);
  back.position.z = -D * 0.5;
  enclosure.add(back);
  for (const sx of [-W * 0.5, W * 0.5]) {
    const s = new THREE.Mesh(sideGeo, boxMat);
    s.position.x = sx;
    enclosure.add(s);
  }
  for (const sy of [-H * 0.5, H * 0.5]) {
    const c = new THREE.Mesh(capGeo, boxMat);
    c.position.y = sy;
    enclosure.add(c);
  }

  // Split-phase L1/L2 vertical busbars
  const l1Geo = new THREE.BoxGeometry(0.012, H * 0.56, 0.005);
  disposables.push(l1Geo);
  const l1Bus = new THREE.Mesh(l1Geo, busMat);
  l1Bus.position.set(-0.013, -0.02, -D * 0.5 + 0.022);
  const l2Bus = new THREE.Mesh(l1Geo, busMat);
  l2Bus.position.set(0.013, -0.02, -D * 0.5 + 0.022);
  enclosure.add(l1Bus, l2Bus);

  // Green NEC 250.24 bonding screw (${spec.defaultBonded ? 'INSTALLED — Main Service' : 'REMOVED — Sub-Panel'})
  const bondGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.009, 6);
  bondGeo.rotateX(Math.PI / 2);
  disposables.push(bondGeo);
  const bondScrew = new THREE.Mesh(bondGeo, bondMat);
  bondScrew.name = 'GreenBondingScrew';
  bondScrew.position.set(-W * 0.5 + 0.034, -H * 0.28, -D * 0.5 + ${spec.defaultBonded ? '0.030' : '0.056'});
  enclosure.add(bondScrew);

  // Hinged steel front door
  const doorPivot = new THREE.Group();
  doorPivot.name = 'PanelDoorPivot';
  doorPivot.position.set(-W * 0.5, 0, D * 0.5 + 0.004);
  doorPivot.rotation.y = -${doorOpen} * 1.98;
  doorPivot.userData.kinematicJoint = { jointId: 'panel_door_hinge', kind: 'hinge', axis: [0, 1, 0], minLimit: -1.98, maxLimit: 0 };
  const doorGeo = new THREE.BoxGeometry(W + 0.01, H + 0.01, 0.007);
  disposables.push(doorGeo);
  const door = new THREE.Mesh(doorGeo, boxMat);
  door.position.x = (W + 0.01) * 0.5;
  doorPivot.add(door);
  enclosure.add(doorPivot);

  root.add(enclosure);
  const update = (_dt: number, _elapsed: number) => {};`;
}

function makePanelPreset(
  presetId: string,
  label: string,
  name: string,
  seed: number,
  archetype: 0 | 1 | 2,
  mountStyle = 0,
  deadfrontRemoved = 1,
) {
  const spec = SERVICE_PANEL_ARCHETYPES[archetype];
  return {
    id: presetId,
    label,
    recipe: makeCustomRecipe({
      customAssetId: 'elec_service_panel_200a_v1',
      presetId,
      name,
      seed,
      geometryParams: {
        archetype,
        mountStyle,
        mainOn: 1,
        doorOpen01: 0.92,
        deadfrontRemoved,
        loadFactor: 0.82,
      },
      baseColor: spec.enclosureHex,
      accentColor: '#c97843',
      roughness: 0.42,
      metalness: 0.52,
      massKg: spec.massKg,
      colliderStrategy: 'obb',
      foleyProfile: 'metal_clang',
      baseFreqHz: 240,
      vrmAnchors: [
        {
          id: 'panel_door_handle',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Panel Door Latch',
          gripPose: 'pinch',
          position: [spec.widthM * 0.5 - 0.025, 1.32, spec.depthM * 0.5 + 0.028],
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'main_breaker_grip',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: `${spec.mainAmps}A Main Disconnect`,
          gripPose: 'power_grip',
          position: [0, 1.62, spec.depthM * 0.5 + 0.01],
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'branch_breaker_grip',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Branch Breaker Bank',
          gripPose: 'button_poke',
          position: [-0.045, 1.24, spec.depthM * 0.5 + 0.01],
          rotationEuler: [0, 0, 0],
        },
      ],
    }),
  };
}

export const SERVICE_PANEL_200A_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'elec_service_panel_200a_v1',
  shortLabel: '200A Service Panel',
  name: '200A Split-Phase Electrical Service Panel',
  category: 'Electrical & Power',
  description:
    'Authentic NEC-style 120/240V residential electrical service panel suite: 200A Main Load Center, Outdoor 200A Meter-Main Combo with spinning glass kWh socket, and 100A Garage Sub-Panel (isolated neutral, bonding screw removed). Features hollow steel enclosure, true CW deadfront cutouts, hinged door with printed circuit directory, L1/L2 split-phase busbars, AFCI/GFCI breakers with TEST buttons, color-coded Romex NM-B wiring & clamps, arc-flash trip sparks, and interactive electrician troubleshooting faults.',
  generate: buildServicePanelAsset,
  generateThreeModuleBody: buildServicePanelCodegenSnippet,
  presets: [
    makePanelPreset(
      'panel_main_200a',
      '200A Main Load Center (Indoor)',
      '200A Main Load Center · NEMA 1 Indoor',
      8201,
      0,
      0,
      1,
    ),
    makePanelPreset(
      'panel_meter_main_200a',
      '200A Meter-Main Combo (Outdoor)',
      '200A Meter-Main Combo · NEMA 3R Outdoor',
      8202,
      1,
      0,
      1,
    ),
    makePanelPreset(
      'panel_subpanel_100a',
      '100A Garage Sub-Panel (Isolated Neutral)',
      '100A Garage Sub-Panel · Isolated Neutral',
      8203,
      2,
      0,
      1,
    ),
  ],
  sliders: [
    {
      key: 'archetype',
      label: 'Panel Archetype',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: '200A Main' },
        { value: 1, label: 'Meter-Main' },
        { value: 2, label: '100A Sub' },
      ],
    },
    {
      key: 'mountStyle',
      label: 'Wall Mount Style',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Stud Bay' },
        { value: 1, label: 'Bare Box' },
      ],
    },
    {
      key: 'deadfrontRemoved',
      label: 'Deadfront Cover',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Installed' },
        { value: 1, label: 'Removed' },
      ],
    },
    { key: 'doorOpen01', label: 'Hinged Door Open', min: 0, max: 1, step: 0.05 },
    { key: 'loadFactor', label: 'Home Demand Load', min: 0.2, max: 1.5, step: 0.05, unit: '×' },
  ],
};
