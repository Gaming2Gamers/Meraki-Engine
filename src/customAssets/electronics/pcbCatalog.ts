import { ProceduralRecipe } from '../../types/recipe';
import { CustomParametricAssetDefinition } from '../types';
import { buildPcbBoardMakerAsset } from './pcbBuilder';
import { computePcbSpecs, PCB_FORM_FACTORS, PCB_SOLDER_MASKS } from './pcbMath';
import { getScratchPartSpec } from './pcbScratch';

function makePcbRecipe(
  presetId: string,
  name: string,
  seed: number,
  geometryParams: Record<string, number>,
  colorHex: string,
  explodeM = 0,
): ProceduralRecipe {
  const specs = computePcbSpecs(geometryParams, seed);
  return {
    version: '1.0.0',
    name,
    seed,
    family: 'custom_asset',
    customAssetId: 'pcb_board_maker_v1',
    presetId,
    geometryParams,
    constructionTiers: {
      explodeM,
      wallThicknessM: specs.thicknessM,
      showInternalFrame: true,
      hallmarkDeboss: true,
    },
    materialParams: {
      preset: 'brushed_metal',
      baseColor: colorHex,
      accentColor: specs.finish.hex,
      roughness: specs.mask.roughness,
      metalness: 0.12,
      clearcoat: specs.mask.clearcoat,
      normalStrength: 0.35,
      wear: 0.04,
      emissiveIntensity: 1.6,
      patternScale: 1.0,
    },
    colliderParams: {
      strategy: 'compound_boxes',
      paddingM: 0.002,
      autoGround: true,
    },
    physicsParams: {
      massKg: specs.massKg,
      friction: 0.58,
      restitution: 0.14,
      windStrength: 0,
      damping: 0.35,
    },
    audioParams: {
      profile: 'metal_clang',
      baseFreqHz: 680,
      resonance: 0.35,
      decaySec: 0.18,
    },
    vrmAnchors: [
      {
        id: 'pcb_grip_left',
        role: 'hand_grip_l',
        position: [-specs.widthM * 0.5, specs.standoffHeightM + specs.thicknessM * 0.5, 0],
        rotationEuler: [0, Math.PI / 2, 0],
      },
      {
        id: 'pcb_grip_right',
        role: 'hand_grip_r',
        position: [specs.widthM * 0.5, specs.standoffHeightM + specs.thicknessM * 0.5, 0],
        rotationEuler: [0, -Math.PI / 2, 0],
      },
    ],
  };
}

export const PCB_BOARD_MAKER_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'pcb_board_maker_v1',
  name: 'Procedural PCB & Circuit Board Maker',
  shortLabel: 'PCB Board Maker',
  category: 'Electronics & PCBs',
  description:
    'Parametric multi-layer FR-4 PCB creator for Computer Engineers: MCU dev boards, ARM SBCs, Mini-ITX motherboards, PCIe GPU cards, M.2 NVMe modules & custom FPGA boards with explodable copper stackups and live oscilloscope telemetry.',
  generate: buildPcbBoardMakerAsset,
  presets: [
    {
      id: 'pcb_mcu_dev_green',
      label: 'MCU Dev Board (Green)',
      recipe: makePcbRecipe(
        'pcb_mcu_dev_green',
        'MCU Dev Board · 2L Emerald Green',
        4201,
        {
          formFactor: 0,
          solderMask: 0,
          surfaceFinish: 0,
          layerCount: 2,
          boardThicknessMm: 1.6,
          boardWidthMm: 68.6,
          boardLengthMm: 53.4,
          traceDensity: 0.72,
          heatsinkEnabled: 0,
          powerOn: 1,
          stressLoad: 0.25,
        },
        '#0e663b',
      ),
    },
    {
      id: 'pcb_arm_sbc_black',
      label: 'ARM Single-Board Computer (Black)',
      recipe: makePcbRecipe(
        'pcb_arm_sbc_black',
        'ARM Single-Board Computer · 6L Matte Black',
        4202,
        {
          formFactor: 1,
          solderMask: 1,
          surfaceFinish: 0,
          layerCount: 6,
          boardThicknessMm: 1.6,
          boardWidthMm: 85.0,
          boardLengthMm: 56.0,
          traceDensity: 0.85,
          heatsinkEnabled: 1,
          powerOn: 1,
          stressLoad: 0.45,
        },
        '#171b22',
      ),
    },
    {
      id: 'pcb_mini_itx_cobalt',
      label: 'Mini-ITX Motherboard (Cobalt)',
      recipe: makePcbRecipe(
        'pcb_mini_itx_cobalt',
        'Mini-ITX Motherboard · 8L Cobalt Pro',
        4203,
        {
          formFactor: 2,
          solderMask: 2,
          surfaceFinish: 0,
          layerCount: 8,
          boardThicknessMm: 1.6,
          boardWidthMm: 170.0,
          boardLengthMm: 170.0,
          traceDensity: 0.92,
          heatsinkEnabled: 1,
          powerOn: 1,
          stressLoad: 0.55,
        },
        '#10498f',
      ),
    },
    {
      id: 'pcb_pcie_gpu_crimson',
      label: 'PCIe GPU Accelerator (Crimson)',
      recipe: makePcbRecipe(
        'pcb_pcie_gpu_crimson',
        'PCIe GPU Compute Card · 8L Crimson',
        4204,
        {
          formFactor: 3,
          solderMask: 3,
          surfaceFinish: 0,
          layerCount: 8,
          boardThicknessMm: 1.8,
          boardWidthMm: 215.0,
          boardLengthMm: 111.0,
          traceDensity: 0.96,
          heatsinkEnabled: 1,
          powerOn: 1,
          stressLoad: 0.28,
        },
        '#8e1822',
      ),
    },
    {
      id: 'pcb_m2_nvme_purple',
      label: 'M.2 2280 NVMe Module (Purple)',
      recipe: makePcbRecipe(
        'pcb_m2_nvme_purple',
        'M.2 2280 NVMe Compute Module · 6L Purple',
        4205,
        {
          formFactor: 4,
          solderMask: 5,
          surfaceFinish: 0,
          layerCount: 6,
          boardThicknessMm: 0.8,
          boardWidthMm: 80.0,
          boardLengthMm: 22.0,
          traceDensity: 0.82,
          heatsinkEnabled: 0,
          powerOn: 1,
          stressLoad: 0.35,
        },
        '#481b78',
      ),
    },
    {
      id: 'pcb_custom_fpga_white',
      label: 'Custom 4L FPGA Lab Board (White)',
      recipe: makePcbRecipe(
        'pcb_custom_fpga_white',
        'Custom Parametric FPGA Board · 4L Arctic White',
        4206,
        {
          formFactor: 5,
          solderMask: 4,
          surfaceFinish: 0,
          layerCount: 4,
          boardThicknessMm: 1.6,
          boardWidthMm: 120.0,
          boardLengthMm: 85.0,
          traceDensity: 0.8,
          heatsinkEnabled: 1,
          powerOn: 1,
          stressLoad: 0.4,
        },
        '#dde3eb',
      ),
    },
  ],
  sliders: [
    {
      key: 'formFactor',
      label: 'Board Form Factor',
      min: 0,
      max: 5,
      step: 1,
      unit: '',
      options: [
        { value: 0, label: 'MCU' },
        { value: 1, label: 'SBC' },
        { value: 2, label: 'ITX' },
        { value: 3, label: 'GPU' },
        { value: 4, label: 'M.2' },
        { value: 5, label: 'FPGA' },
      ],
    },
    {
      key: 'solderMask',
      label: 'Solder Mask Finish',
      min: 0,
      max: 5,
      step: 1,
      unit: '',
      options: PCB_SOLDER_MASKS.map((m) => ({ value: m.index, label: m.shortLabel })),
    },
    {
      key: 'surfaceFinish',
      label: 'Pad Plating',
      min: 0,
      max: 2,
      step: 1,
      unit: '',
      options: [
        { value: 0, label: 'ENIG Gold' },
        { value: 1, label: 'HASL Silver' },
        { value: 2, label: 'OSP Copper' },
      ],
    },
    {
      key: 'layerCount',
      label: 'Copper Stackup Layers',
      min: 2,
      max: 8,
      step: 2,
      unit: 'L',
      options: [
        { value: 2, label: '2-Layer' },
        { value: 4, label: '4-Layer' },
        { value: 6, label: '6-Layer' },
        { value: 8, label: '8-Layer' },
      ],
    },
    {
      key: 'boardWidthMm',
      label: 'Board Width',
      min: 42,
      max: 240,
      step: 2,
      unit: 'mm',
    },
    {
      key: 'boardLengthMm',
      label: 'Board Length',
      min: 20,
      max: 200,
      step: 2,
      unit: 'mm',
    },
    {
      key: 'boardThicknessMm',
      label: 'Substrate Thickness',
      min: 0.8,
      max: 2.4,
      step: 0.2,
      unit: 'mm',
    },
    {
      key: 'traceDensity',
      label: 'Copper Routing Density',
      min: 0.2,
      max: 1.0,
      step: 0.05,
      unit: '',
    },
    {
      key: 'heatsinkEnabled',
      label: 'SoC Finned Heatsink',
      min: 0,
      max: 1,
      step: 1,
      unit: '',
      options: [
        { value: 0, label: 'Bare Die' },
        { value: 1, label: 'Installed' },
      ],
    },
  ],
  generateThreeModuleBody: (recipe) => {
    const specs = computePcbSpecs(recipe.geometryParams, recipe.seed);
    const isScratch = (recipe.geometryParams.scratchMode ?? 0) >= 0.5 && recipe.pcbScratch;
    if (isScratch && recipe.pcbScratch) {
      const partLines = recipe.pcbScratch.components.map((c) => {
        const ps = getScratchPartSpec(c.kind);
        const px = (c.xNorm * specs.widthM).toFixed(4);
        const pz = (c.zNorm * specs.lengthM).toFixed(4);
        const pw = (ps.widthMm / 1000).toFixed(4);
        const pd = (ps.lengthMm / 1000).toFixed(4);
        const ph = (ps.heightMm / 1000).toFixed(4);
        const ry = ((c.rotDeg * Math.PI) / 180).toFixed(4);
        return `  { const p = new THREE.Mesh(new THREE.BoxGeometry(${pw}, ${ph}, ${pd}), icMat); p.name = '${c.ref}_${c.kind}'; p.position.set(${px}, standoffY + T + ${(ps.heightMm / 2000).toFixed(4)}, ${pz}); p.rotation.y = ${ry}; root.add(p); }`;
      });
      return `
  // Scratch-Built ${specs.copperLayers}-Layer Custom PCB · ${specs.widthMm.toFixed(1)}x${specs.lengthMm.toFixed(1)}x${specs.thicknessMm.toFixed(1)}mm
  const W = ${specs.widthM.toFixed(4)};
  const L = ${specs.lengthM.toFixed(4)};
  const T = ${specs.thicknessM.toFixed(4)};
  const standoffY = ${specs.standoffHeightM.toFixed(4)};
  const maskMat = new THREE.MeshPhysicalMaterial({ color: '${specs.mask.hex}', roughness: ${specs.mask.roughness}, metalness: 0.08, clearcoat: ${specs.mask.clearcoat} });
  const padMat = new THREE.MeshStandardMaterial({ color: '${specs.finish.hex}', roughness: ${specs.finish.roughness}, metalness: ${specs.finish.metalness} });
  const icMat = new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.46, metalness: 0.08 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(W, T, L), maskMat);
  board.position.y = standoffY + T * 0.5;
  board.castShadow = true;
  root.add(board);
${partLines.join('\n') || '  // Empty scratch board — add parts in the Scratch PCB Designer'}
  const standoffGeo = new THREE.CylinderGeometry(0.0028, 0.0028, standoffY, 6);
  for (const [sx, sz] of [[-W*0.42,-L*0.42],[W*0.42,-L*0.42],[W*0.42,L*0.42],[-W*0.42,L*0.42]]) {
    const post = new THREE.Mesh(standoffGeo, padMat);
    post.position.set(sx, standoffY * 0.5, sz);
    root.add(post);
  }`;
    }
    return `
  // Procedural ${specs.copperLayers}-Layer PCB (${specs.form.label}) · ${specs.widthMm.toFixed(1)}x${specs.lengthMm.toFixed(1)}x${specs.thicknessMm.toFixed(1)}mm
  const W = ${specs.widthM.toFixed(4)};
  const L = ${specs.lengthM.toFixed(4)};
  const T = ${specs.thicknessM.toFixed(4)};
  const standoffY = ${specs.standoffHeightM.toFixed(4)};
  const maskMat = new THREE.MeshPhysicalMaterial({ color: '${specs.mask.hex}', roughness: ${specs.mask.roughness}, metalness: 0.08, clearcoat: ${specs.mask.clearcoat} });
  const padMat = new THREE.MeshStandardMaterial({ color: '${specs.finish.hex}', roughness: ${specs.finish.roughness}, metalness: ${specs.finish.metalness} });
  const icMat = new THREE.MeshStandardMaterial({ color: '#1b1e24', roughness: 0.46, metalness: 0.08 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(W, T, L), maskMat);
  board.position.y = standoffY + T * 0.5;
  board.castShadow = true;
  root.add(board);
  const soc = new THREE.Mesh(new THREE.BoxGeometry(Math.min(W, L) * 0.24, 0.003, Math.min(W, L) * 0.24), icMat);
  soc.position.y = standoffY + T + 0.0015;
  root.add(soc);
  const standoffGeo = new THREE.CylinderGeometry(0.0028, 0.0028, standoffY, 6);
  for (const [sx, sz] of [[-W*0.42,-L*0.42],[W*0.42,-L*0.42],[W*0.42,L*0.42],[-W*0.42,L*0.42]]) {
    const post = new THREE.Mesh(standoffGeo, padMat);
    post.position.set(sx, standoffY * 0.5, sz);
    root.add(post);
  }`;
  },
};
