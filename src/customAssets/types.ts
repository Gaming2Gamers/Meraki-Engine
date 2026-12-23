import {
  ProceduralRecipe,
  SliderSpec,
} from '../types/recipe';
import { FamilyGeneratorFn } from '../families/types';

export interface CustomParametricPreset {
  id: string;
  label: string;
  recipe: ProceduralRecipe;
}

/**
 * Plug-in interface for any bespoke parametric asset created in Meraki Genesis Forge.
 * Every custom asset declares its own object-specific sliders, starter presets,
 * Three.js procedural builder, and standalone pure-Three.js .ts codegen snippet.
 */
export interface CustomParametricAssetDefinition {
  id: string;
  shortLabel: string;
  name: string;
  category: string;
  description: string;
  isMainAssembly?: boolean;
  parentAssetId?: string;
  sliders: SliderSpec[];
  presets: CustomParametricPreset[];
  generate: FamilyGeneratorFn;
  generateThreeModuleBody: (recipe: ProceduralRecipe) => string;
}
