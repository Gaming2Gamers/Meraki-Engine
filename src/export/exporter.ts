import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { composeFourPanelPbrAtlas, SynthesizedPbrMaps } from '../materials/pbrForge';
import { resolveUniversalVrmAnchors } from '../config/vrmSockets';
import {
  PartSocket,
  ProceduralRecipe,
  SanityGateReport,
  SynthesizedColliderSet,
  VrmAnchor,
} from '../types/recipe';
import {
  buildElysiumMultiLodExportPackage,
  ElysiumAssetManifest,
} from './elysiumSchema';
import {
  derivePhysicsParamsFromRecipe,
  packageFmuArchive,
  type FmuPhysicsPresetId,
  type PackageFmuResult,
} from '../fmu';
import type { AttachedAssemblyChild } from '../config/assemblyEngine';

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'meraki_asset'
  );
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Strips invisible editor proxies (like dial hit-colliders) before GLB serialization
 * and embeds pure zero-geometry `VRM_ANCHOR_<id>` Object3D socket transforms inside a
 * `VRM_Anchors` group so robot sims, VRM avatars, Godot, Unity, Unreal & Three.js can
 * snap riders directly to grounded meter-scale sockets without leaking editor helpers.
 */
export function buildCleanGlbExportGroup(
  assetRoot: THREE.Group,
  groundedVrmAnchors: VrmAnchor[] = [],
  groundedPartSockets: PartSocket[] = [],
): THREE.Group {
  const clone = assetRoot.clone(true);
  const toRemove: THREE.Object3D[] = [];
  clone.traverse((obj) => {
    if (obj.userData.isDialProxy || obj.userData.isHitProxy) {
      toRemove.push(obj);
    }
  });
  toRemove.forEach((obj) => obj.parent?.remove(obj));
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);

  if (groundedVrmAnchors.length > 0) {
    const anchorsGroup = new THREE.Group();
    anchorsGroup.name = 'VRM_Anchors';
    anchorsGroup.userData = { vrmAnchorContainer: true, standard: 'VRM_1.0_Meters_YUp' };
    for (const a of groundedVrmAnchors) {
      const socket = new THREE.Object3D();
      socket.name = `VRM_ANCHOR_${a.id}`;
      socket.position.set(a.position[0], a.position[1], a.position[2]);
      socket.rotation.set(a.rotationEuler[0], a.rotationEuler[1], a.rotationEuler[2]);
      socket.userData = {
        vrmAnchor: true,
        id: a.id,
        role: a.role,
        occupant: a.occupant ?? 'rider',
        ...(a.vrmBone ? { vrmBone: a.vrmBone } : {}),
        ...(a.label ? { label: a.label } : {}),
        ...(a.gripPose ? { gripPose: a.gripPose } : {}),
        ...(a.kinematicConstraint ? { kinematicConstraint: a.kinematicConstraint } : {}),
      };
      anchorsGroup.add(socket);
    }
    clone.add(anchorsGroup);
  }

  if (groundedPartSockets.length > 0) {
    const socketsGroup = new THREE.Group();
    socketsGroup.name = 'Part_Sockets';
    socketsGroup.userData = { partSocketContainer: true, standard: 'MERAKI_PART_SOCKET_1.0_Meters_YUp' };
    for (const s of groundedPartSockets) {
      const node = new THREE.Object3D();
      node.name = `PART_SOCKET_${s.id}`;
      node.position.set(s.position[0], s.position[1], s.position[2]);
      node.rotation.set(s.rotationEuler[0], s.rotationEuler[1], s.rotationEuler[2]);
      node.userData = {
        partSocket: true,
        id: s.id,
        socketId: s.socketId,
        role: s.role,
        axis: s.axis,
        ...(s.label ? { label: s.label } : {}),
        ...(s.protocol ? { protocol: s.protocol } : {}),
        ...(s.connectsToId ? { connectsToId: s.connectsToId } : {}),
        ...(s.interfaceSpec ? { interfaceSpec: s.interfaceSpec } : {}),
      };
      socketsGroup.add(node);
    }
    clone.add(socketsGroup);
  }

  clone.updateMatrixWorld(true);
  return clone;
}

export interface SidecarExportPayload {
  exporter: 'MERAKI_GENESIS_FORGE_v1.0';
  exportedAtIso: string;
  units: 'meters_y_up';
  vrmAnchors: VrmAnchor[];
  partSockets?: PartSocket[];
  attachedAssemblies?: AttachedAssemblyChild[];
  recipe: ProceduralRecipe;
  colliders: SynthesizedColliderSet;
  sanityGate: SanityGateReport;
}

/**
 * 1-Click ELYSIUM Game Export: Multi-LOD (`LOD0`, `LOD1`, `LOD2`) Binary `.GLB` strictly from
 * `assetRoot` (preserving parent-child hinge/fold pivots, `VRM_Anchors`, `Rapier_Colliders`, and
 * `userData.elysium`) + companion `.elysium.json` manifest ready for Three.js + WebGPU + Rapier.
 */
export async function exportElysiumMultiLodBundle(
  assetRoot: THREE.Group,
  recipe: ProceduralRecipe,
  colliders: SynthesizedColliderSet,
  sanityGate: SanityGateReport,
  groundedVrmAnchors?: VrmAnchor[],
  categoryHint?: string,
  attachedAssemblies: AttachedAssemblyChild[] = [],
): Promise<{
  glbBytes: number;
  jsonBytes: number;
  baseFilename: string;
  lodSummary: string;
  manifest: ElysiumAssetManifest;
}> {
  const exporter = new GLTFExporter();
  const resolvedAnchors = resolveUniversalVrmAnchors(
    recipe,
    assetRoot,
    groundedVrmAnchors && groundedVrmAnchors.length > 0
      ? groundedVrmAnchors
      : recipe.vrmAnchors,
    categoryHint,
  );
  const assetSlug = `${slugifyName(recipe.name)}_seed${recipe.seed}`;
  const { exportRoot, manifest } = buildElysiumMultiLodExportPackage(
    assetRoot,
    recipe,
    colliders,
    sanityGate,
    resolvedAnchors,
    assetSlug,
    categoryHint,
    attachedAssemblies,
  );

  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      exportRoot,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const enc = new TextEncoder().encode(JSON.stringify(result));
          resolve(enc.buffer);
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: false },
    );
  });

  const glbBlob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  triggerDownload(glbBlob, manifest.glbFilename);

  const jsonText = JSON.stringify(manifest, null, 2);
  const jsonBlob = new Blob([jsonText], { type: 'application/json' });
  window.setTimeout(() => {
    triggerDownload(jsonBlob, `${assetSlug}.elysium.json`);
  }, 180);

  const lodSummary = manifest.lods.map((l) => `${l.tier} ${l.triangles.toLocaleString()}t`).join(' · ');

  return {
    glbBytes: glbBlob.size,
    jsonBytes: jsonBlob.size,
    baseFilename: assetSlug,
    lodSummary,
    manifest,
  };
}

/**
 * Serializes the active Three.js assetRoot into clean binary `.glb` bytes
 * (reusing `buildCleanGlbExportGroup` + `GLTFExporter` with zero editor proxies).
 */
export async function serializeCleanGlbBytes(
  assetRoot: THREE.Group,
  recipe: ProceduralRecipe,
  groundedVrmAnchors?: VrmAnchor[],
  groundedPartSockets?: PartSocket[],
): Promise<Uint8Array> {
  const exporter = new GLTFExporter();
  const resolvedAnchors = resolveUniversalVrmAnchors(
    recipe,
    assetRoot,
    groundedVrmAnchors && groundedVrmAnchors.length > 0
      ? groundedVrmAnchors
      : recipe.vrmAnchors,
  );
  const resolvedPartSockets = groundedPartSockets ?? recipe.partSockets ?? [];
  const cleanRoot = buildCleanGlbExportGroup(assetRoot, resolvedAnchors, resolvedPartSockets);

  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      cleanRoot,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const enc = new TextEncoder().encode(JSON.stringify(result));
          resolve(enc.buffer);
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true },
    );
  });

  return new Uint8Array(glbBuffer);
}

/**
 * 1-Click Export: Binary .GLB (pure assetRoot + zero-geometry VRM_ANCHOR_* socket nodes)
 * + deterministic .JSON Sidecar containing exact grounded VRM IK anchors, colliders,
 * physics, and foley recipe for desktop humans, VR, and robot simulators.
 */
export async function exportGlbAndSidecar(
  assetRoot: THREE.Group,
  recipe: ProceduralRecipe,
  colliders: SynthesizedColliderSet,
  sanityGate: SanityGateReport,
  groundedVrmAnchors?: VrmAnchor[],
  groundedPartSockets?: PartSocket[],
  attachedAssemblies: AttachedAssemblyChild[] = [],
): Promise<{ glbBytes: number; jsonBytes: number; baseFilename: string }> {
  const exporter = new GLTFExporter();
  const resolvedAnchors = resolveUniversalVrmAnchors(
    recipe,
    assetRoot,
    groundedVrmAnchors && groundedVrmAnchors.length > 0
      ? groundedVrmAnchors
      : recipe.vrmAnchors,
  );
  const resolvedPartSockets = groundedPartSockets ?? recipe.partSockets ?? [];
  const cleanRoot = buildCleanGlbExportGroup(assetRoot, resolvedAnchors, resolvedPartSockets);
  const baseFilename = `${slugifyName(recipe.name)}_seed${recipe.seed}`;

  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      cleanRoot,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const enc = new TextEncoder().encode(JSON.stringify(result));
          resolve(enc.buffer);
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true },
    );
  });

  const glbBlob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  triggerDownload(glbBlob, `${baseFilename}.glb`);

  const recipeWithAnchors: ProceduralRecipe = {
    ...recipe,
    vrmAnchors: resolvedAnchors,
    ...(resolvedPartSockets.length > 0 ? { partSockets: resolvedPartSockets } : {}),
  };
  const sidecar: SidecarExportPayload = {
    exporter: 'MERAKI_GENESIS_FORGE_v1.0',
    exportedAtIso: new Date().toISOString(),
    units: 'meters_y_up',
    vrmAnchors: resolvedAnchors,
    ...(resolvedPartSockets.length > 0 ? { partSockets: resolvedPartSockets } : {}),
    ...(attachedAssemblies.length > 0 ? { attachedAssemblies } : {}),
    recipe: recipeWithAnchors,
    colliders,
    sanityGate,
  };
  const jsonText = JSON.stringify(sidecar, null, 2);
  const jsonBlob = new Blob([jsonText], { type: 'application/json' });

  // Slight stagger so browsers allow both downloads cleanly
  window.setTimeout(() => {
    triggerDownload(jsonBlob, `${baseFilename}.meraki.json`);
  }, 180);

  return {
    glbBytes: glbBlob.size,
    jsonBytes: jsonBlob.size,
    baseFilename,
  };
}

/**
 * 1-Click Export: 4-Panel ∞ PBR .PNG Atlas (1024x1024 Albedo / Normal / Roughness / AO).
 */
export async function exportFourPanelPbrAtlas(
  maps: SynthesizedPbrMaps,
  recipe: ProceduralRecipe,
): Promise<string> {
  const atlasCanvas = composeFourPanelPbrAtlas(maps, recipe.name);
  const filename = `${slugifyName(recipe.name)}_seed${recipe.seed}_pbr_atlas.png`;
  const blob = await new Promise<Blob>((resolve, reject) => {
    atlasCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Atlas PNG encode failed'))), 'image/png');
  });
  triggerDownload(blob, filename);
  return filename;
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
    triggerDownload(fmuBlob, result.filename);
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
