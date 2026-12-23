import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildPrusaMk4sAsset, buildPrusamentSpoolAsset } from './prusaMk4sBuilder';

export const PRUSA_MK4S_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'maker_prusa_mk4s_v1',
  shortLabel: 'Prusa MK4S',
  name: 'Original Prusa MK4S Open-Frame 3D Printer',
  category: 'Electronics & PCBs',
  description:
    'Open-frame i3 Cartesian bed-slinger 3D printer (250 × 210 × 220 mm build volume, 7.0 kg) featuring the MK4S Nextruder with 10:1 planetary gearbox, High-Flow CHT nozzle, angled front blower turbine & 360° cooling shroud, 25-point Loadcell Nozzle-Tap bed leveling, hex-patterned black aluminum Z-arch, MK52 magnetic flexing PEI sheet, 32-bit xBuddy Wi-Fi/NFC box, and interactive 3.5" color xLCD with RGB status bar & rotary click-wheel.',
  generate: buildPrusaMk4sAsset,
  generateThreeModuleBody: () => `
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.44), new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.5 }));
  base.position.y = 0.03;
  const arch = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.38, 0.01), new THREE.MeshStandardMaterial({ color: '#14181f', roughness: 0.55 }));
  arch.position.set(0, 0.21, -0.02);
  root.add(base, arch);
  const update = () => {};`,
  presets: [
    {
      id: 'mk4s_prusa_orange',
      label: 'Original Prusa Orange MK4S',
      recipe: makeCustomRecipe({
        customAssetId: 'maker_prusa_mk4s_v1',
        presetId: 'mk4s_prusa_orange',
        name: 'Original Prusa MK4S (Prusa Orange)',
        seed: 9401,
        geometryParams: {
          printModel: 0,
          peiSheet: 0,
          filamentProfile: 0,
          printProgress: 0.58,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#181c22',
        accentColor: '#f96515',
        roughness: 0.46,
        metalness: 0.55,
        colliderStrategy: 'convex_hull',
        massKg: 7.0,
        foleyProfile: 'metal_clang',
        baseFreqHz: 520,
      }),
    },
    {
      id: 'mk4s_stealth_black',
      label: 'Stealth Black PCCF MK4S',
      recipe: makeCustomRecipe({
        customAssetId: 'maker_prusa_mk4s_v1',
        presetId: 'mk4s_stealth_black',
        name: 'Original Prusa MK4S (Stealth Black Edition)',
        seed: 9402,
        geometryParams: {
          printModel: 1,
          peiSheet: 0,
          filamentProfile: 2,
          printProgress: 0.66,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#14171d',
        accentColor: '#262c38',
        roughness: 0.48,
        metalness: 0.62,
        colliderStrategy: 'convex_hull',
        massKg: 7.0,
        foleyProfile: 'metal_clang',
        baseFreqHz: 490,
      }),
    },
    {
      id: 'mk4s_cht_speed',
      label: 'High-Flow CHT 75° Overhang',
      recipe: makeCustomRecipe({
        customAssetId: 'maker_prusa_mk4s_v1',
        presetId: 'mk4s_cht_speed',
        name: 'Original Prusa MK4S (High-Flow CHT & Textured PEI)',
        seed: 9403,
        geometryParams: {
          printModel: 2,
          peiSheet: 1,
          filamentProfile: 0,
          printProgress: 0.72,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#181c22',
        accentColor: '#f96515',
        roughness: 0.44,
        metalness: 0.58,
        colliderStrategy: 'convex_hull',
        massKg: 7.0,
        foleyProfile: 'metal_clang',
        baseFreqHz: 540,
      }),
    },
  ],
  sliders: [
    {
      key: 'printModel',
      label: 'Active 3D Print Model',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: '#3DBenchy Boat' },
        { value: 1, label: 'Hex Gear Bearing' },
        { value: 2, label: '75° Overhang Arch' },
      ],
    },
    {
      key: 'peiSheet',
      label: 'MK52 Magnetic PEI Sheet',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Satin PEI' },
        { value: 1, label: 'Textured Gold' },
        { value: 2, label: 'Smooth Black' },
      ],
    },
    {
      key: 'filamentProfile',
      label: 'Prusament Profile',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'PLA 215/60°C' },
        { value: 1, label: 'PETG 240/85°C' },
        { value: 2, label: 'PCCF 275/110°C' },
      ],
    },
    {
      key: 'printProgress',
      label: 'Initial Layer Progress',
      min: 0.08,
      max: 1.0,
      step: 0.04,
    },
  ],
};

export const PRUSAMENT_SPOOL_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'maker_prusament_spool_v1',
  shortLabel: 'Prusament Spool',
  name: 'Prusament 1kg Honeycomb Filament Spool',
  category: 'Electronics & PCBs',
  description:
    'Precision-wound 1.75 mm ±0.02 mm Prusament 1 kg spool (Ø200 mm OD, Ø52 mm spindle bore) with true hexagonal honeycomb cutouts in both injection-molded polycarbonate flanges, QR batch verification label, and direct snap-fit compatibility onto the Original Prusa MK4S T-bar spool holder.',
  generate: buildPrusamentSpoolAsset,
  generateThreeModuleBody: () => `
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.068, 28), new THREE.MeshStandardMaterial({ color: '#f96515', roughness: 0.35 }));
  cyl.rotation.z = Math.PI / 2;
  cyl.position.y = 0.1;
  root.add(cyl);
  const update = () => {};`,
  presets: [
    {
      id: 'spool_prusa_orange_pla',
      label: 'Prusa Orange PLA (1kg)',
      recipe: makeCustomRecipe({
        customAssetId: 'maker_prusament_spool_v1',
        presetId: 'spool_prusa_orange_pla',
        name: 'Prusament PLA Prusa Orange (1kg Spool)',
        seed: 9411,
        geometryParams: { fillRatio: 0.94 },
        materialPreset: 'thin_film_chrome',
        baseColor: '#1b2028',
        accentColor: '#f96515',
        roughness: 0.34,
        metalness: 0.08,
        colliderStrategy: 'compound_boxes',
        massKg: 1.22,
        foleyProfile: 'hollow_wood',
        baseFreqHz: 460,
      }),
    },
    {
      id: 'spool_galaxy_black_petg',
      label: 'Galaxy Black PETG (1kg)',
      recipe: makeCustomRecipe({
        customAssetId: 'maker_prusament_spool_v1',
        presetId: 'spool_galaxy_black_petg',
        name: 'Prusament PETG Galaxy Black (1kg Spool)',
        seed: 9412,
        geometryParams: { fillRatio: 0.88 },
        materialPreset: 'thin_film_chrome',
        baseColor: '#171b22',
        accentColor: '#2d3544',
        roughness: 0.32,
        metalness: 0.14,
        colliderStrategy: 'compound_boxes',
        massKg: 1.22,
        foleyProfile: 'hollow_wood',
        baseFreqHz: 450,
      }),
    },
    {
      id: 'spool_signal_white_asa',
      label: 'Signal White ASA (1kg)',
      recipe: makeCustomRecipe({
        customAssetId: 'maker_prusament_spool_v1',
        presetId: 'spool_signal_white_asa',
        name: 'Prusament ASA Signal White (1kg Spool)',
        seed: 9413,
        geometryParams: { fillRatio: 0.78 },
        materialPreset: 'thin_film_chrome',
        baseColor: '#1b2028',
        accentColor: '#eef2f6',
        roughness: 0.34,
        metalness: 0.06,
        colliderStrategy: 'compound_boxes',
        massKg: 1.22,
        foleyProfile: 'hollow_wood',
        baseFreqHz: 470,
      }),
    },
  ],
  sliders: [
    {
      key: 'fillRatio',
      label: 'Remaining Filament (1kg)',
      min: 0.15,
      max: 1.0,
      step: 0.05,
    },
  ],
};
