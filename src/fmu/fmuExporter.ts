import type * as THREE from 'three';
import { serializeCleanGlbBytes } from '../export/exporter';
import type { PartSocket, ProceduralRecipe, VrmAnchor } from '../types/recipe';
import {
  derivePhysicsParamsFromRecipe,
  packageFmuArchive,
} from './fmuPackager';
import type { FmuPhysicsPresetId, PackageFmuResult } from './types';

function triggerFmuDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface ExportFmuOptions {
  preset?: FmuPhysicsPresetId;
  neuralResidualBytes?: Uint8Array;
  download?: boolean;
  version?: string;
}

export interface ExportFmuSummary {
  result: PackageFmuResult;
  glbBytesLength: number;
  fmuBytesLength: number;
  dof: number;
  preset: string;
}

/**
 * Packages already-serialized clean `.glb` bytes + active ProceduralRecipe +
 * derived `physics_params.json` + zero-init (or custom) `neural_residual.safetensors`
 * + compiled FMI 3.0 WASM kernel into `<modelIdentifier>.fmu` client-side in < 50 ms.
 */
export function packageGlbAndRecipeAsFmu(
  glbBytes: Uint8Array,
  recipe: ProceduralRecipe,
  options: ExportFmuOptions = {},
): ExportFmuSummary {
  const physicsParams = derivePhysicsParamsFromRecipe(recipe, options.preset);
  const result = packageFmuArchive({
    modelName: recipe.name,
    recipe: recipe as unknown as Record<string, unknown>,
    glbBytes,
    physicsParams,
    neuralResidualBytes: options.neuralResidualBytes,
    version: options.version ?? '1.0.0',
    seed: recipe.seed,
  });

  if (options.download !== false) {
    const fmuBlob =
      result.blob ??
      new Blob([new Uint8Array(result.fmuBytes)], { type: 'application/octet-stream' });
    triggerFmuDownload(fmuBlob, result.filename);
  }

  return {
    result,
    glbBytesLength: glbBytes.byteLength,
    fmuBytesLength: result.fmuBytes.byteLength,
    dof: physicsParams.dof,
    preset: physicsParams.preset,
  };
}

/**
 * 1-Click Export: Gemmai ∞ FMI 3.0 + FMI-LS-WASM NeuralFMU (`.fmu`).
 * Reuses `buildCleanGlbExportGroup` + `GLTFExporter` + `packageFmuArchive` with
 * zero server roundtrip (< 50 ms ZIP assembly).
 */
export async function exportAssetAsFmu(
  assetRoot: THREE.Group,
  recipe: ProceduralRecipe,
  groundedVrmAnchors?: VrmAnchor[],
  groundedPartSockets?: PartSocket[],
  options: ExportFmuOptions = {},
): Promise<ExportFmuSummary> {
  const glbBytes = await serializeCleanGlbBytes(
    assetRoot,
    recipe,
    groundedVrmAnchors,
    groundedPartSockets,
  );
  return packageGlbAndRecipeAsFmu(glbBytes, recipe, options);
}
