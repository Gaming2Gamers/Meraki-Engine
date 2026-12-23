import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildCountertopToasterAsset } from './toasterBuilder';
import { clampToasterSlotCount, computeToasterDimensions } from './toasterMath';

function buildToasterCodegenSnippet(recipe: ProceduralRecipe): string {
  const slotCount = clampToasterSlotCount(recipe.geometryParams.slotCount);
  const dims = computeToasterDimensions(slotCount);
  return `  // Countertop Pop-Up Toaster (${slotCount}-Slice Wide-Slot — Bread-Compatible FOOD_SOCKET_BREAD_SLOT_1..${slotCount})
  const slotCount = (params.slotCount ?? ${slotCount}) >= 3 ? 4 : 2;
  const bodyW = ${dims.bodyWidthM};
  const bodyH = ${dims.bodyHeightM};
  const bodyD = slotCount === 4 ? 0.288 : 0.178;
  const slotLen = ${dims.slotLengthM};
  const slotWid = ${dims.slotWidthM};
  const slotPitch = ${dims.slotPitchZM};
  const slotCenterX = -0.018;
  const lifterRestY = ${dims.lifterRestYM};
  const dropM = ${dims.carriageDropM};

  // Base Bakelite plinth + 4 rubber feet grounded at y = 0
  const footGeo = new THREE.CylinderGeometry(0.016, 0.019, 0.014, 16);
  const plinthGeo = new THREE.BoxGeometry(bodyW, 0.022, bodyD);
  const shellGeo = new THREE.BoxGeometry(bodyW - 0.012, 0.146, bodyD - 0.012);
  disposables.push(footGeo, plinthGeo, shellGeo);
  const plinth = new THREE.Mesh(plinthGeo, secondaryMat);
  plinth.position.y = 0.025;
  const shell = new THREE.Mesh(shellGeo, primaryMat);
  shell.position.y = 0.109;
  root.add(plinth, shell);

  // True CW shape.holes top deck for bread slots (det = +1)
  const deckShape = new THREE.Shape();
  const hw = (bodyW - 0.01) * 0.5, hd = (bodyD - 0.01) * 0.5;
  deckShape.moveTo(-hw, -hd); deckShape.lineTo(hw, -hd); deckShape.lineTo(hw, hd); deckShape.lineTo(-hw, hd); deckShape.closePath();
  const halfSpan = ((slotCount - 1) * slotPitch) * 0.5;
  const slotZs: number[] = [];
  for (let i = 0; i < slotCount; i++) {
    const zc = -halfSpan + i * slotPitch;
    slotZs.push(zc);
    const hole = new THREE.Path();
    const hl = slotLen * 0.5, hsw = slotWid * 0.5;
    hole.moveTo(slotCenterX - hl, -zc - hsw);
    hole.lineTo(slotCenterX - hl, -zc + hsw);
    hole.lineTo(slotCenterX + hl, -zc + hsw);
    hole.lineTo(slotCenterX + hl, -zc - hsw);
    hole.closePath();
    deckShape.holes.push(hole);
  }
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
  deckGeo.rotateX(-Math.PI / 2);
  deckGeo.computeVertexNormals();
  disposables.push(deckGeo);
  const deckMesh = new THREE.Mesh(deckGeo, primaryMat);
  deckMesh.position.y = 0.182;
  root.add(deckMesh);

  // Kinematic BreadCarriagePivot carrying Bread Compatibility Sockets (FOOD_SOCKET_BREAD_SLOT_1..N)
  const carriagePivot = new THREE.Group();
  carriagePivot.name = 'BreadCarriagePivot';
  carriagePivot.position.y = -(params.leverDown01 ?? 0) * dropM;
  carriagePivot.userData.kinematicJoint = { jointId: 'toaster_carriage_slide', kind: 'slide', axis: [0, -1, 0], minLimit: -0.018, maxLimit: dropM };
  const lifterGeo = new THREE.BoxGeometry(slotLen - 0.018, 0.005, 0.016);
  const knobGeo = new THREE.BoxGeometry(0.026, 0.016, 0.046);
  disposables.push(lifterGeo, knobGeo);
  const leverKnob = new THREE.Mesh(knobGeo, accentMat);
  leverKnob.position.set(bodyW * 0.5 + 0.016, lifterRestY + 0.02, 0);
  carriagePivot.add(leverKnob);
  slotZs.forEach((zc, idx) => {
    const bar = new THREE.Mesh(lifterGeo, secondaryMat);
    bar.position.set(slotCenterX, lifterRestY, zc);
    carriagePivot.add(bar);
    const socket = new THREE.Object3D();
    socket.name = \`FOOD_SOCKET_BREAD_SLOT_\${idx + 1}\`;
    socket.position.set(slotCenterX, lifterRestY + 0.003, zc);
    socket.userData.foodSlot = { slotIndex: idx + 1, maxItemBoundsM: [0.134, 0.124, 0.032], acceptedCategories: ['bread_slice', 'bagel_half', 'waffle', 'english_muffin'] };
    carriagePivot.add(socket);
  });
  root.add(carriagePivot);

  const crumbTrayPivot = new THREE.Group();
  crumbTrayPivot.name = 'CrumbTrayPivot';
  crumbTrayPivot.position.set(-(params.crumbTrayOut01 ?? 0) * 0.135, 0.023, 0);
  crumbTrayPivot.userData.kinematicJoint = { jointId: 'toaster_crumb_tray_slide', kind: 'slide', axis: [-1, 0, 0], minLimit: 0, maxLimit: 0.135 };
  root.add(crumbTrayPivot);

  const update = (_dt: number, _elapsed: number) => {};`;
}

export const COUNTERTOP_TOASTER_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'appliance_toaster_v1',
  shortLabel: 'Countertop Toaster',
  name: 'Countertop Pop-Up Toaster (Bread-Compatible)',
  category: 'Appliances & Culinary',
  description:
    'True 1:1 scale 2-slice & 4-slice wide-slot pop-up toaster with true CW shape.holes bread slots, bread-compatible FOOD_SOCKET_BREAD_SLOT carriage nodes, self-centering wire cages, glowing Nichrome 80/20 heating ribbons (Bagel/Defrost/Cancel modes), 12V electromagnet hold-down latch, helical return spring, and slide-out rear crumb tray.',
  sliders: [
    {
      key: 'slotCount',
      label: 'Slot Configuration',
      min: 2,
      max: 4,
      step: 2,
      options: [
        { value: 2, label: '2-Slice Wide' },
        { value: 4, label: '4-Slice Family' },
      ],
    },
    {
      key: 'finishStyle',
      label: 'Body Finish',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Retro Chrome' },
        { value: 1, label: 'Matte Sage' },
        { value: 2, label: 'Matte Obsidian' },
      ],
    },
    { key: 'shadeLevel', label: 'Browning Shade (1–6)', min: 1, max: 6, step: 1 },
    { key: 'leverDown01', label: 'Toast Lever Down', min: 0, max: 1, step: 1 },
    { key: 'bagelMode', label: 'Bagel Mode (Inner Coils)', min: 0, max: 1, step: 1 },
    { key: 'defrostMode', label: 'Defrost Mode (+25%)', min: 0, max: 1, step: 1 },
    { key: 'crumbTrayOut01', label: 'Rear Crumb Tray Slide', min: 0, max: 1, step: 0.05 },
    { key: 'housingCutaway01', label: 'X-Ray Side Shell Cutaway', min: 0, max: 1, step: 0.05 },
    { key: 'showBreadGuide', label: 'Bread Socket Fit Guide', min: 0, max: 1, step: 1 },
  ],
  presets: [
    {
      id: 'toaster_retro_chrome',
      label: 'Retro Chrome 2-Slice',
      recipe: makeCustomRecipe({
        customAssetId: 'appliance_toaster_v1',
        presetId: 'toaster_retro_chrome',
        name: 'Countertop Pop-Up Toaster — Retro Chrome 2-Slice',
        seed: 5501,
        geometryParams: {
          slotCount: 2,
          finishStyle: 0,
          shadeLevel: 3,
          leverDown01: 0,
          bagelMode: 0,
          defrostMode: 0,
          highLift01: 0,
          crumbTrayOut01: 0,
          housingCutaway01: 0,
          showBreadGuide: 0,
        },
        materialPreset: 'thin_film_chrome',
        baseColor: '#dfe6ef',
        accentColor: '#e59a38',
        colliderStrategy: 'obb',
        massKg: 1.85,
        paddingM: 0.004,
      }),
    },
    {
      id: 'toaster_artisan_4slice',
      label: 'Artisan Sage 4-Slice',
      recipe: makeCustomRecipe({
        customAssetId: 'appliance_toaster_v1',
        presetId: 'toaster_artisan_4slice',
        name: 'Countertop Pop-Up Toaster — Artisan Sage 4-Slice',
        seed: 5502,
        geometryParams: {
          slotCount: 4,
          finishStyle: 1,
          shadeLevel: 4,
          leverDown01: 0,
          bagelMode: 1,
          defrostMode: 0,
          highLift01: 0,
          crumbTrayOut01: 0,
          housingCutaway01: 0,
          showBreadGuide: 1,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#7c9a8b',
        accentColor: '#d4b46c',
        colliderStrategy: 'obb',
        massKg: 3.15,
        paddingM: 0.004,
      }),
    },
    {
      id: 'toaster_cutaway_study',
      label: 'X-Ray Engineering Cutaway',
      recipe: makeCustomRecipe({
        customAssetId: 'appliance_toaster_v1',
        presetId: 'toaster_cutaway_study',
        name: 'Countertop Pop-Up Toaster — Internal Mechanics Cutaway',
        seed: 5503,
        geometryParams: {
          slotCount: 2,
          finishStyle: 2,
          shadeLevel: 5,
          leverDown01: 1,
          bagelMode: 0,
          defrostMode: 1,
          highLift01: 0,
          crumbTrayOut01: 0.65,
          housingCutaway01: 0.88,
          showBreadGuide: 1,
        },
        materialPreset: 'carbon_kintsugi',
        baseColor: '#1d222b',
        accentColor: '#f59e0b',
        colliderStrategy: 'convex_hull',
        massKg: 1.85,
        paddingM: 0.004,
      }),
    },
  ],
  generate: buildCountertopToasterAsset,
  generateThreeModuleBody: buildToasterCodegenSnippet,
};
