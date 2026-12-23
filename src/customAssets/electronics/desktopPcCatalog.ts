import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildDesktopPcAsset } from './desktopPcBuilder';
import {
  computeDesktopPcSpecs,
  DESKTOP_PC_ARCHETYPES,
  DESKTOP_PC_FRONT_STYLES,
  DESKTOP_PC_RGB_MODES,
} from './desktopPcMath';

function buildDesktopPcCodegenSnippet(recipe: ProceduralRecipe): string {
  const specs = computeDesktopPcSpecs(recipe.geometryParams);
  return `  // Parametric Desktop PC (${specs.archetype.label} · ${Math.round(specs.widthM * 1000)}×${Math.round(specs.heightM * 1000)}×${Math.round(specs.depthM * 1000)}mm · ${specs.volumeLiters}L)
  const W = ${specs.widthM.toFixed(4)};
  const H = ${specs.heightM.toFixed(4)};
  const D = ${specs.depthM.toFixed(4)};
  const footH = ${specs.footHeightM.toFixed(4)};
  const bodyH = H - footH;
  const caseMat = new THREE.MeshStandardMaterial({ color: '${specs.archetype.caseColorHex}', roughness: ${specs.archetype.roughness}, metalness: ${specs.archetype.metalness} });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#b8d4e8', transparent: true, opacity: 0.22, roughness: 0.06, clearcoat: 1.0, depthWrite: false });
  const gpuMat = new THREE.MeshStandardMaterial({ color: '#262d38', roughness: 0.38, metalness: 0.52 });

  const chassisGeo = new THREE.BoxGeometry(W, bodyH, D);
  const glassGeo = new THREE.BoxGeometry(0.006, bodyH - 0.03, D - 0.03);
  const gpuGeo = new THREE.BoxGeometry(0.118, 0.052, ${specs.gpuLengthM.toFixed(4)});
  disposables.push(chassisGeo, glassGeo, gpuGeo);

  const chassis = new THREE.Mesh(chassisGeo, caseMat);
  chassis.name = 'ChassisFrame';
  chassis.position.y = footH + bodyH * 0.5;
  chassis.castShadow = true;
  root.add(chassis);

  const gpu = new THREE.Mesh(gpuGeo, gpuMat);
  gpu.name = 'GpuAssembly';
  gpu.position.set(0.01, footH + bodyH * 0.42, -0.02);
  root.add(gpu);

  const sidePanel = new THREE.Mesh(glassGeo, glassMat);
  sidePanel.name = 'GlassSidePanel';
  sidePanel.position.set(W * 0.5 + 0.004, footH + bodyH * 0.5, 0);
  root.add(sidePanel);

  const update = (_dt: number, _elapsed: number) => {};`;
}

function makeDesktopPreset(
  presetId: string,
  label: string,
  name: string,
  seed: number,
  geometryParams: Record<string, number>,
) {
  const specs = computeDesktopPcSpecs(geometryParams);
  return {
    id: presetId,
    label,
    recipe: makeCustomRecipe({
      customAssetId: 'pc_desktop_tower_v1',
      presetId,
      name,
      seed,
      geometryParams,
      baseColor: specs.archetype.caseColorHex,
      accentColor: specs.archetype.accentColorHex,
      roughness: specs.archetype.roughness,
      metalness: specs.archetype.metalness,
      colliderStrategy: 'obb',
      massKg: specs.massKg,
      foleyProfile: 'metal_clang',
      baseFreqHz: 320,
      vrmAnchors: [
        {
          id: 'pc_power_button',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: 'Power Button',
          gripPose: 'pinch',
          position: [
            specs.archetype.isRetro ? 0.056 : specs.widthM * 0.22,
            specs.archetype.isRetro ? specs.heightM - 0.228 : specs.heightM + 0.01,
            specs.archetype.isRetro ? specs.depthM * 0.5 + 0.02 : specs.depthM * 0.38,
          ],
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'pc_chassis_carry',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Top Carry Rim',
          gripPose: 'power_grip',
          position: [0, specs.heightM, 0],
          rotationEuler: [0, Math.PI / 2, 0],
        },
      ],
    }),
  };
}

export const DESKTOP_PC_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'pc_desktop_tower_v1',
  shortLabel: 'Desktop PC',
  name: 'Parametric Desktop PC Workstation',
  category: 'Electronics & PCBs',
  description:
    'Fully parametric desktop computer tower with 4 form-factor archetypes (Gaming Mid-Tower ATX, Creator Workstation with Walnut Slats, Compact Mini-ITX Cube, and Classic 90s Beige ATX Tower). Features real-world scalable dimensions (W × H × D), airflow mesh/walnut/glass fronts, tower air vs. AIO liquid cooling, 2-to-3.5-slot GPU, 2 or 4 DDR5 RAM sticks, braided PSU cables, spinning InstancedMesh fans, live 2-digit POST code readout, and thermal/acoustic simulation.',
  generate: buildDesktopPcAsset,
  generateThreeModuleBody: buildDesktopPcCodegenSnippet,
  presets: [
    makeDesktopPreset(
      'pc_mid_tower_gaming',
      'Mid-Tower Gaming ATX (AIO + Mesh)',
      'Mid-Tower Gaming ATX Desktop PC',
      9101,
      {
        archetype: 0,
        frontStyle: 0,
        coolerType: 1,
        gpuTier: 1,
        ramSticks: 4,
        rgbMode: 1,
        widthScale: 1.0,
        heightScale: 1.0,
        depthScale: 1.0,
      },
    ),
    makeDesktopPreset(
      'pc_workstation_walnut',
      'Creator Workstation (Walnut + 3.5-Slot GPU)',
      'Full-Tower Creator Workstation PC',
      9102,
      {
        archetype: 1,
        frontStyle: 1,
        coolerType: 0,
        gpuTier: 2,
        ramSticks: 4,
        rgbMode: 2,
        widthScale: 1.0,
        heightScale: 1.0,
        depthScale: 1.0,
      },
    ),
    makeDesktopPreset(
      'pc_sff_itx_cube',
      'Compact Mini-ITX Cube (Anodized)',
      'Compact Mini-ITX Cube Desktop',
      9103,
      {
        archetype: 2,
        frontStyle: 0,
        coolerType: 0,
        gpuTier: 0,
        ramSticks: 2,
        rgbMode: 0,
        widthScale: 1.0,
        heightScale: 1.0,
        depthScale: 1.0,
      },
    ),
    makeDesktopPreset(
      'pc_retro_90s_beige',
      'Classic 90s Beige ATX Tower (5.25" Bays)',
      'Classic 90s Beige ATX Tower PC',
      9104,
      {
        archetype: 3,
        frontStyle: 0,
        coolerType: 0,
        gpuTier: 0,
        ramSticks: 2,
        rgbMode: 0,
        widthScale: 1.0,
        heightScale: 1.0,
        depthScale: 1.0,
      },
    ),
  ],
  sliders: [
    {
      key: 'archetype',
      label: 'Case Archetype',
      min: 0,
      max: 3,
      step: 1,
      options: DESKTOP_PC_ARCHETYPES.map((a) => ({ value: a.index, label: a.shortLabel })),
    },
    {
      key: 'frontStyle',
      label: 'Front Fascia',
      min: 0,
      max: 2,
      step: 1,
      options: DESKTOP_PC_FRONT_STYLES.map((f) => ({ value: f.index, label: f.label })),
    },
    {
      key: 'coolerType',
      label: 'CPU Cooling',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Air Tower' },
        { value: 1, label: 'AIO Liquid' },
      ],
    },
    {
      key: 'gpuTier',
      label: 'GPU Class',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Dual-Fan' },
        { value: 1, label: 'Triple-Fan' },
        { value: 2, label: '3.5-Slot Pro' },
      ],
    },
    {
      key: 'ramSticks',
      label: 'DDR5 DIMM Sticks',
      min: 2,
      max: 4,
      step: 2,
      options: [
        { value: 2, label: '2× DIMM' },
        { value: 4, label: '4× DIMM' },
      ],
    },
    {
      key: 'rgbMode',
      label: 'Case Lighting',
      min: 0,
      max: 3,
      step: 1,
      options: DESKTOP_PC_RGB_MODES.map((m) => ({ value: m.index, label: m.label })),
    },
    {
      key: 'widthScale',
      label: 'Width Scale',
      min: 0.86,
      max: 1.18,
      step: 0.02,
      unit: '×',
    },
    {
      key: 'heightScale',
      label: 'Height Scale',
      min: 0.86,
      max: 1.16,
      step: 0.02,
      unit: '×',
    },
    {
      key: 'depthScale',
      label: 'Depth Scale',
      min: 0.86,
      max: 1.16,
      step: 0.02,
      unit: '×',
    },
  ],
};
