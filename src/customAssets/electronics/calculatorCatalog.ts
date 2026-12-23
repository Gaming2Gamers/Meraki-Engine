import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildCalculatorAsset } from './calculatorBuilder';

export const CALCULATOR_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'elec_calculator_v1',
  shortLabel: 'Calculator',
  name: 'Interactive Desk & Scientific Calculator',
  category: 'Electronics & PCBs',
  description:
    'Fully working interactive 3D calculator across 3 archetypes: 12-Digit Solar Desk Calculator, Scientific Engineering Calculator (sin/cos/tan/log/π/x²/√), and Vintage Printing Adding Machine with glowing VFD readout & live curling paper receipt tape. Click keys directly on the 3D mesh, type on your keyboard, or use the floating keypad HUD!',
  generate: buildCalculatorAsset,
  generateThreeModuleBody: () => `
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.022, 0.178), new THREE.MeshStandardMaterial({ color: '#262d38', roughness: 0.34 }));
  body.position.y = 0.011;
  root.add(body);
  const update = () => {};`,
  presets: [
    {
      id: 'calc_desktop_solar',
      label: '12-Digit Solar Desk',
      recipe: makeCustomRecipe({
        customAssetId: 'elec_calculator_v1',
        presetId: 'calc_desktop_solar',
        name: '12-Digit Solar Desk Calculator',
        seed: 9301,
        geometryParams: { archetype: 0, tiltAngle: 16 },
        materialPreset: 'thin_film_chrome',
        baseColor: '#262d38',
        accentColor: '#14b8a6',
        roughness: 0.34,
        metalness: 0.12,
        colliderStrategy: 'obb',
        massKg: 0.24,
        foleyProfile: 'glass_clink',
        baseFreqHz: 780,
      }),
    },
    {
      id: 'calc_scientific_eng',
      label: 'Scientific Engineering',
      recipe: makeCustomRecipe({
        customAssetId: 'elec_calculator_v1',
        presetId: 'calc_scientific_eng',
        name: 'Scientific Engineering Calculator',
        seed: 9302,
        geometryParams: { archetype: 1, tiltAngle: 8 },
        materialPreset: 'brushed_metal',
        baseColor: '#1e293b',
        accentColor: '#38bdf8',
        roughness: 0.3,
        metalness: 0.22,
        colliderStrategy: 'obb',
        massKg: 0.14,
        foleyProfile: 'glass_clink',
        baseFreqHz: 860,
      }),
    },
    {
      id: 'calc_printing_vintage',
      label: 'Vintage Printing Tape',
      recipe: makeCustomRecipe({
        customAssetId: 'elec_calculator_v1',
        presetId: 'calc_printing_vintage',
        name: 'Vintage Printing Adding Machine',
        seed: 9303,
        geometryParams: { archetype: 2, tiltAngle: 14 },
        materialPreset: 'thin_film_chrome',
        baseColor: '#e8e0cf',
        accentColor: '#c2410c',
        roughness: 0.42,
        metalness: 0.08,
        colliderStrategy: 'compound_boxes',
        massKg: 1.42,
        foleyProfile: 'hollow_wood',
        baseFreqHz: 420,
      }),
    },
  ],
  sliders: [
    {
      key: 'archetype',
      label: 'Calculator Type',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Desktop Solar' },
        { value: 1, label: 'Scientific' },
        { value: 2, label: 'Printing Tape' },
      ],
    },
    { key: 'tiltAngle', label: 'Desk Tilt Angle (°)', min: 0, max: 32, step: 2 },
  ],
};
