import { getCustomParametricAsset } from '../customAssets';
import { MaterialBundle } from '../materials/pbrForge';
import { AssetFamilyId, ProceduralRecipe } from '../types/recipe';
import { generateBiomeTerrain } from './biomeTerrain';
import { generateCadHardSurface } from './cadHardSurface';
import { generateCreatureIk } from './creatureIk';
import { generateCurvesStrands } from './curvesStrands';
import { generateMaterialShaderForge } from './materialShaderForge';
import { generateSoftBodyXpbd } from './softBodyXpbd';
import { FamilyGeneratorFn, GeneratedAssetHandle } from './types';

const FAMILY_GENERATORS: Record<Exclude<AssetFamilyId, 'custom_asset'>, FamilyGeneratorFn> = {
  cad_hard_surface: generateCadHardSurface,
  curves_strands: generateCurvesStrands,
  soft_body_xpbd: generateSoftBodyXpbd,
  creature_ik: generateCreatureIk,
  biome_terrain: generateBiomeTerrain,
  material_forge: generateMaterialShaderForge,
};

export function generateAssetForRecipe(
  recipe: ProceduralRecipe,
  materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  if (recipe.family === 'custom_asset') {
    const customDef = getCustomParametricAsset(recipe.customAssetId);
    return customDef.generate(recipe, materials, isSoftwareGl);
  }
  const gen = FAMILY_GENERATORS[recipe.family] ?? generateCadHardSurface;
  return gen(recipe, materials, isSoftwareGl);
}
