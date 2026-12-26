import * as THREE from 'three';
import { getCustomParametricAsset } from '../customAssets';
import { MaterialBundle } from '../materials/pbrForge';
import { enhanceAssetPbrRealism } from '../materials/universalPbrEnhancer';
import { computeSolidAssetBox, groundAssetRootWithOffset } from '../physics/colliders';
import { AssetFamilyId, PartSocket, ProceduralRecipe, VrmAnchor } from '../types/recipe';
import { applyUniversalCadBevelsToAsset } from '../utils/universalCadBeveler';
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

function remapPointForScaledBounds(
  pt: [number, number, number],
  oldCenter: THREE.Vector3,
  oldMinY: number,
  newCenter: THREE.Vector3,
  newMinY: number,
  sx: number,
  sy: number,
  sz: number,
): [number, number, number] {
  return [
    Number(((pt[0] - oldCenter.x) * sx + newCenter.x).toFixed(4)),
    Number(((pt[1] - oldMinY) * sy + newMinY).toFixed(4)),
    Number(((pt[2] - oldCenter.z) * sz + newCenter.z).toFixed(4)),
  ];
}

export function generateAssetForRecipe(
  recipe: ProceduralRecipe,
  materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const handle =
    recipe.family === 'custom_asset'
      ? getCustomParametricAsset(recipe.customAssetId).generate(recipe, materials, isSoftwareGl)
      : (FAMILY_GENERATORS[recipe.family] ?? generateCadHardSurface)(recipe, materials, isSoftwareGl);

  const rawSx = recipe.geometryParams.skuScaleX;
  const rawSy = recipe.geometryParams.skuScaleY;
  const rawSz = recipe.geometryParams.skuScaleZ;
  const hasSkuScale =
    (typeof rawSx === 'number' && Math.abs(rawSx - 1) > 0.005) ||
    (typeof rawSy === 'number' && Math.abs(rawSy - 1) > 0.005) ||
    (typeof rawSz === 'number' && Math.abs(rawSz - 1) > 0.005);

  if (hasSkuScale && recipe.customAssetId !== 'const_house_kit_v1') {
    const sx = Math.max(0.55, Math.min(1.85, typeof rawSx === 'number' && Number.isFinite(rawSx) ? rawSx : 1));
    const sy = Math.max(0.55, Math.min(1.85, typeof rawSy === 'number' && Number.isFinite(rawSy) ? rawSy : 1));
    const sz = Math.max(0.55, Math.min(1.85, typeof rawSz === 'number' && Number.isFinite(rawSz) ? rawSz : 1));

    const oldBox = computeSolidAssetBox(handle.root);
    const oldCenter = new THREE.Vector3();
    oldBox.getCenter(oldCenter);
    const oldMinY = oldBox.isEmpty() ? 0 : oldBox.min.y;

    // Positive non-uniform scale on dedicated carrier group preserves det = sx * sy * sz > 0
    // while keeping handle.root itself at identity scale (1,1,1) for groundAssetRootWithOffset & GLB export
    const carrier = new THREE.Group();
    carrier.name = 'sku_dimensional_carrier';
    carrier.scale.set(sx, sy, sz);
    while (handle.root.children.length > 0) {
      carrier.add(handle.root.children[0]!);
    }
    handle.root.add(carrier);
    handle.root.updateMatrixWorld(true);
    groundAssetRootWithOffset(handle.root, 0);

    const newBox = computeSolidAssetBox(handle.root);
    const newCenter = new THREE.Vector3();
    newBox.getCenter(newCenter);
    const newMinY = newBox.isEmpty() ? 0 : newBox.min.y;

    if (handle.vrmAnchors && handle.vrmAnchors.length > 0) {
      handle.vrmAnchors = handle.vrmAnchors.map((a): VrmAnchor => ({
        ...a,
        position: remapPointForScaledBounds(a.position, oldCenter, oldMinY, newCenter, newMinY, sx, sy, sz),
      }));
    }
    if (handle.partSockets && handle.partSockets.length > 0) {
      handle.partSockets = handle.partSockets.map((s): PartSocket => ({
        ...s,
        position: remapPointForScaledBounds(s.position, oldCenter, oldMinY, newCenter, newMinY, sx, sy, sz),
      }));
    }
  }

  const preBevelBox = computeSolidAssetBox(handle.root);
  const preBevelCenter = new THREE.Vector3();
  if (!preBevelBox.isEmpty()) preBevelBox.getCenter(preBevelCenter);

  const beveledGeos = applyUniversalCadBevelsToAsset(handle.root, recipe);
  if (beveledGeos.length > 0) {
    if (!preBevelBox.isEmpty()) {
      handle.root.updateMatrixWorld(true);
      const postBevelBox = computeSolidAssetBox(handle.root);
      if (!postBevelBox.isEmpty()) {
        const postBevelCenter = new THREE.Vector3();
        postBevelBox.getCenter(postBevelCenter);
        const dy = preBevelBox.min.y - postBevelBox.min.y;
        const dx = preBevelCenter.x - postBevelCenter.x;
        const dz = preBevelCenter.z - postBevelCenter.z;
        if (Math.abs(dy) > 1e-6 && Math.abs(dy) < 0.015) handle.root.position.y += dy;
        if (Math.abs(dx) > 1e-6 && Math.abs(dx) < 0.015) handle.root.position.x += dx;
        if (Math.abs(dz) > 1e-6 && Math.abs(dz) < 0.015) handle.root.position.z += dz;
        handle.root.updateMatrixWorld(true);
      }
    }
    const origDispose = handle.dispose;
    handle.dispose = () => {
      origDispose();
      for (const geo of beveledGeos) {
        geo.dispose();
      }
    };
  }

  enhanceAssetPbrRealism(handle.root);
  return handle;
}
