import * as THREE from 'three';
import {
  AssetLifespanProfile,
  getAssetLifespanProfile,
} from '../config/consumableLifespans';
import {
  getPlantHorticultureProfile,
  PlantHorticultureProfile,
} from '../config/plantGrowSim';
import {
  ElysiumInteractionContract,
  getElysiumInteractionContract,
} from '../config/elysiumInteraction';
import {
  AssetSimulationProfile,
  getAssetSimulationProfile,
} from '../config/simulationData';
import {
  getAssetPatentReference,
  PatentReferenceProfile,
} from '../config/patentReferences';
import {
  evaluateSpatialRealityProfile,
  SpatialRealityCompatibilityProfile,
} from '../config/spatialRealities';
import {
  getAssetRelationships,
  ObjectRelationshipLink,
} from '../config/objectRelationships';
import { resolveUniversalVrmAnchors } from '../config/vrmSockets';
import type { AttachedAssemblyChild } from '../config/assemblyEngine';
import {
  ColliderPrimitiveData,
  ProceduralRecipe,
  SanityGateReport,
  SynthesizedColliderSet,
  VrmAnchor,
} from '../types/recipe';

export type KinematicJointKind = 'hinge' | 'slide' | 'twist' | 'spring' | 'latch' | 'static';

export interface KinematicJointSpec {
  jointId: string;
  kind: KinematicJointKind;
  /** Local unit axis of rotation or translation e.g. [0, 1, 0] */
  axis: [number, number, number];
  /** Local pivot origin in meters relative to parent group */
  pivotLocal: [number, number, number];
  /** Lower joint limit (radians for hinge/twist, meters for slide/spring) */
  minLimit: number;
  /** Upper joint limit (radians for hinge/twist, meters for slide/spring) */
  maxLimit: number;
  /** Current joint coordinate */
  currentValue: number;
  /** Optional bottom-dock recipe geometryParam key synced with this joint */
  recipeParamKey?: string;
  /** Optional interactive action ID dispatched when the user clicks or cycles this part */
  dispatchActionId?: string;
  /** Human-readable action verb for the floating callout CTA */
  actionLabel?: string;
}

/**
 * Shared sub-part metadata schema attached to `Object3D.userData.interactivePart`.
 * Drives BOTH:
 *   1. Direct 3D viewport raycast inspection + floating engineering/teaching callout cards
 *   2. ELYSIUM Multi-LOD `.GLB` / `.elysium.json` / `</> Three.js Port` kinematic rig exports
 */
export interface InteractivePartMetadata {
  partId: string;
  label: string;
  roleSummary: string;
  materialSpec: string;
  loadOrRatingSpec: string;
  proceduralGeometryNote: string;
  realWorldMechanismNote: string;
  /** Real-world bounding dimensions [W, H, D] in centimeters (auto-measured from Box3 when omitted) */
  dimensionsCm?: [number, number, number];
  /** Triangle count of this sub-part in LOD0 (auto-populated during inspection/export) */
  triangleCount?: number;
  /** Optional educational safety/training reminder */
  trainingReminder?: string;
  joint?: KinematicJointSpec;
}

export type ElysiumRapierShapeKind = 'box' | 'cylinder' | 'capsule' | 'sphere' | 'convexHull';

export interface ElysiumRapierColliderDesc {
  id: string;
  shape: ElysiumRapierShapeKind;
  translation: [number, number, number];
  rotationQuat: [number, number, number, number];
  /** Present for `box` (`RAPIER.ColliderDesc.cuboid(hx, hy, hz)`) */
  halfExtents?: [number, number, number];
  /** Present for `capsule`, `cylinder`, `sphere` */
  radius?: number;
  /** Present for `capsule` and `cylinder` */
  halfHeight?: number;
  /** Present for `convexHull` (`RAPIER.ColliderDesc.convexHull(Float32Array)`) */
  vertices?: Array<[number, number, number]>;
  friction: number;
  restitution: number;
  massKgShare: number;
}

export interface ElysiumLodTierStats {
  tier: 'LOD0' | 'LOD1' | 'LOD2';
  nodeName: 'LOD0' | 'LOD1' | 'LOD2';
  maxDistanceM: number;
  triangles: number;
  meshCount: number;
  reductionPct: number;
}

export interface ElysiumKinematicJointExport extends KinematicJointSpec {
  nodeName: string;
  partId: string;
  partLabel: string;
}

/**
 * Lightweight room / hangar placement item compatible with multi-asset ELYSIUM scene manifests.
 */
export interface ElysiumScenePlacementItem {
  instanceId: string;
  assetSlug: string;
  glbUri: string;
  recipeName: string;
  seed: number;
  positionM: [number, number, number];
  rotationEulerRad: [number, number, number];
  scale: [number, number, number];
  vrmSocketIds: string[];
  kinematicJointIds: string[];
}

export interface ElysiumSceneManifest {
  schema: 'ELYSIUM_SCENE_MANIFEST_v1.0';
  units: 'meters_y_up';
  createdAtIso: string;
  environmentPreset: string;
  items: ElysiumScenePlacementItem[];
}

export interface ElysiumAssetManifest {
  schema: 'ELYSIUM_ASSET_MANIFEST_v1.0';
  targetEngine: 'Three.js_WebGPU_Rapier_VRM1.0';
  exportedAtIso: string;
  units: 'meters_y_up';
  assetSlug: string;
  glbFilename: string;
  boundsMeters: { w: number; h: number; d: number };
  lods: ElysiumLodTierStats[];
  rapierColliders: ElysiumRapierColliderDesc[];
  vrmSockets: VrmAnchor[];
  kinematicJoints: ElysiumKinematicJointExport[];
  interactiveParts: InteractivePartMetadata[];
  foodSockets?: Array<Record<string, unknown>>;
  milkingSockets?: Array<Record<string, unknown>>;
  consumableLifespans?: AssetLifespanProfile;
  simulationData?: AssetSimulationProfile;
  patentReference?: PatentReferenceProfile;
  horticultureData?: PlantHorticultureProfile;
  interactionContract?: ElysiumInteractionContract;
  spatialRealityProfile?: SpatialRealityCompatibilityProfile;
  objectRelationships?: ObjectRelationshipLink[];
  attachedAssemblies?: AttachedAssemblyChild[];
  scenePlacementTemplate: ElysiumScenePlacementItem;
  compatibleSceneManifestSample: ElysiumSceneManifest;
  recipe: ProceduralRecipe;
  sanityGate: SanityGateReport;
}

/**
 * Helper to attach typed `InteractivePartMetadata` onto any Three.js Group or Mesh.
 */
export function tagInteractivePart<T extends THREE.Object3D>(
  obj: T,
  meta: InteractivePartMetadata,
): T {
  obj.userData.interactivePart = meta;
  if (meta.joint) {
    obj.userData.kinematicJoint = meta.joint;
  }
  return obj;
}

/**
 * Counts triangles across a Three.js Object3D subtree (ignoring invisible hit proxies).
 */
export function countObjectTriangles(root: THREE.Object3D): { triangles: number; meshCount: number } {
  let triangles = 0;
  let meshCount = 0;
  root.traverse((obj) => {
    if (obj.userData.isDialProxy || obj.userData.isHitProxy) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    meshCount += 1;
    const instCount = (mesh as unknown as THREE.InstancedMesh).isInstancedMesh
      ? Math.max(1, (mesh as unknown as THREE.InstancedMesh).count)
      : 1;
    const idx = mesh.geometry.getIndex();
    const pos = mesh.geometry.getAttribute('position');
    const baseTris = idx ? Math.floor(idx.count / 3) : pos ? Math.floor(pos.count / 3) : 0;
    triangles += baseTris * instCount;
  });
  return { triangles, meshCount };
}

/**
 * Measures real-world [W, H, D] dimensions in centimeters for any Object3D.
 */
export function measurePartDimensionsCm(target: THREE.Object3D): [number, number, number] {
  target.updateMatrixWorld(true);
  const box = new THREE.Box3();
  let hasGeo = false;
  target.traverse((obj) => {
    if (obj.userData.isDialProxy || obj.userData.isHitProxy) return;
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox && !m.geometry.boundingBox.isEmpty()) {
        box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
        hasGeo = true;
      }
    }
  });
  if (!hasGeo || box.isEmpty()) {
    return [4.0, 4.0, 4.0];
  }
  const size = new THREE.Vector3();
  box.getSize(size);
  return [
    Number(Math.max(0.2, size.x * 100).toFixed(1)),
    Number(Math.max(0.2, size.y * 100).toFixed(1)),
    Number(Math.max(0.2, size.z * 100).toFixed(1)),
  ];
}

function humanizeNodeName(raw: string): string {
  const cleaned = raw
    .replace(/^Tier\d+_?/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  return cleaned || 'Procedural Sub-Assembly';
}

/**
 * Resolves rich sub-part engineering & procedural teaching metadata from a 3D raycast hit:
 *   1. Prefers explicit `userData.interactivePart` tagged on the hit mesh or its nearest kinematic pivot ancestor.
 *   2. Gracefully synthesizes accurate geometric, material, and mechanism teaching notes for ANY of the 251
 *      existing assets when inspected in Cutaway, Explode, or normal mode (without refactoring all 251 builders).
 */
export function resolveClickedPartMetadata(
  hitObject: THREE.Object3D,
  assetRoot: THREE.Group,
  recipe: ProceduralRecipe,
): { targetObject: THREE.Object3D; metadata: InteractivePartMetadata } {
  let cursor: THREE.Object3D | null = hitObject;
  while (cursor && cursor !== assetRoot) {
    const tagged = cursor.userData?.interactivePart as InteractivePartMetadata | undefined;
    if (tagged) {
      const dims = tagged.dimensionsCm ?? measurePartDimensionsCm(cursor);
      const { triangles } = countObjectTriangles(cursor);
      return {
        targetObject: cursor,
        metadata: {
          ...tagged,
          dimensionsCm: dims,
          triangleCount: triangles,
        },
      };
    }
    cursor = cursor.parent;
  }

  // Fallback inspection for any named construction tier or sub-group across the 251 studio assets
  let namedTarget: THREE.Object3D = hitObject;
  let walk: THREE.Object3D | null = hitObject;
  while (walk && walk !== assetRoot) {
    if (walk.name && walk.name !== 'AssetRoot' && !walk.name.startsWith('Mesh')) {
      namedTarget = walk;
      break;
    }
    walk = walk.parent;
  }

  const dims = measurePartDimensionsCm(namedTarget);
  const { triangles, meshCount } = countObjectTriangles(namedTarget);
  const mesh = hitObject as THREE.Mesh;
  const geoType = mesh.geometry?.type || 'BufferGeometry';
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const stdMat = mat as THREE.MeshStandardMaterial | undefined;
  const roughStr = typeof stdMat?.roughness === 'number' ? stdMat.roughness.toFixed(2) : recipe.materialParams.roughness.toFixed(2);
  const metalStr = typeof stdMat?.metalness === 'number' ? stdMat.metalness.toFixed(2) : recipe.materialParams.metalness.toFixed(2);

  // Detect built-in seating/table articulation actions automatically when clicking existing furniture
  let autoJoint: KinematicJointSpec | undefined;
  const customId = recipe.customAssetId ?? '';
  if (customId === 'seat_futon_sleeper') {
    autoJoint = {
      jointId: 'futon_click_clack_hinge',
      kind: 'hinge',
      axis: [1, 0, 0],
      pivotLocal: [0, 0.34, -0.22],
      minLimit: 0,
      maxLimit: 1.32,
      currentValue: (recipe.geometryParams.bedMode01 ?? 0) * 1.32,
      recipeParamKey: 'bedMode01',
      dispatchActionId: 'seat_toggle_bed_mode',
      actionLabel: 'Fold Sofa / Flat Sleeper',
    };
  } else if (customId === 'seat_recliner') {
    autoJoint = {
      jointId: 'recliner_pantograph_linkage',
      kind: 'hinge',
      axis: [1, 0, 0],
      pivotLocal: [0, 0.38, -0.18],
      minLimit: 0,
      maxLimit: 0.78,
      currentValue: (recipe.geometryParams.recline01 ?? 0) * 0.78,
      recipeParamKey: 'recline01',
      dispatchActionId: 'seat_toggle_recline',
      actionLabel: 'Toggle Recliner Linkage',
    };
  } else if (customId.startsWith('table_') && recipe.geometryParams.action01 !== undefined) {
    autoJoint = {
      jointId: `${customId}_kinematic_rig`,
      kind: 'slide',
      axis: [0, 1, 0],
      pivotLocal: [0, 0.72, 0],
      minLimit: 0,
      maxLimit: 1,
      currentValue: recipe.geometryParams.action01 ?? 0,
      recipeParamKey: 'action01',
      dispatchActionId: 'table_toggle_action',
      actionLabel: 'Actuate Table Mechanism',
    };
  }

  const label = humanizeNodeName(namedTarget.name || recipe.name);
  const tierMatch = /^Tier(\d+)/i.exec(namedTarget.name || '');
  const tierExplain = tierMatch
    ? `Tier ${tierMatch[1]} construction sub-assembly (${meshCount} mesh${meshCount === 1 ? '' : 'es'}) offset cleanly along explodeM without det < 0 scale inversion.`
    : `Composite ${geoType} sub-assembly (${meshCount} mesh${meshCount === 1 ? '' : 'es'}, ${triangles.toLocaleString()} tris) grounded at y = 0m.`;

  return {
    targetObject: namedTarget,
    metadata: {
      partId: (namedTarget.name || 'sub_part').toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
      label,
      roleSummary: `Structural sub-assembly of ${recipe.name}`,
      materialSpec: `PBR ${recipe.materialParams.preset.replace(/_/g, ' ')} · roughness ${roughStr} · metalness ${metalStr}`,
      loadOrRatingSpec: `${recipe.physicsParams.massKg.toFixed(1)} kg assembly · ${recipe.colliderParams.strategy.replace(/_/g, ' ')} collider`,
      proceduralGeometryNote: tierExplain,
      realWorldMechanismNote: autoJoint
        ? `Articulated ${autoJoint.kind} linkage synchronized between 3D viewport raycasting, HUD controls, and deterministic recipe parameters.`
        : `Engineered to 1:1 meter scale (1.0 unit = 1.0 m) so VRM avatars and Rapier rigid-body colliders interact with exact physical clearance.`,
      dimensionsCm: dims,
      triangleCount: triangles,
      joint: autoJoint,
    },
  };
}

/**
 * Converts Meraki synthesized colliders into lightweight Rapier rigid-body collider descriptors
 * (`cuboid`, `cylinder`, `capsule`, `ball`, `convexHull` — never heavy raw triangle meshes).
 */
export function convertCollidersToElysiumRapier(
  colliders: SynthesizedColliderSet,
  recipe: ProceduralRecipe,
): ElysiumRapierColliderDesc[] {
  const prims = colliders.primitives;
  const count = Math.max(1, prims.length);
  const massShare = Number((recipe.physicsParams.massKg / count).toFixed(3));
  const friction = Number(recipe.physicsParams.friction.toFixed(3));
  const restitution = Number(recipe.physicsParams.restitution.toFixed(3));

  const out: ElysiumRapierColliderDesc[] = [];

  prims.forEach((prim: ColliderPrimitiveData, idx: number) => {
    const id = `rapier_col_${idx}`;
    if (prim.type === 'box') {
      const [hx, hy, hz] = prim.halfExtents;
      // Detect near-cylindrical vertical barrels/columns when radial X/Z match closely and strategy favors cylinders
      const radialDiff = Math.abs(hx - hz) / Math.max(1e-4, Math.max(hx, hz));
      const useCylinder =
        radialDiff < 0.04 &&
        hy > hx * 1.35 &&
        (recipe.customAssetId?.includes('extinguisher') || recipe.customAssetId?.includes('tower'));
      if (useCylinder) {
        out.push({
          id,
          shape: 'cylinder',
          translation: prim.center,
          rotationQuat: prim.quaternion,
          radius: Number(((hx + hz) * 0.5).toFixed(4)),
          halfHeight: Number(hy.toFixed(4)),
          friction,
          restitution,
          massKgShare: massShare,
        });
      } else {
        out.push({
          id,
          shape: 'box',
          translation: prim.center,
          rotationQuat: prim.quaternion,
          halfExtents: prim.halfExtents,
          friction,
          restitution,
          massKgShare: massShare,
        });
      }
    } else if (prim.type === 'capsule') {
      out.push({
        id,
        shape: 'capsule',
        translation: prim.center,
        rotationQuat: prim.quaternion,
        radius: prim.radius,
        halfHeight: prim.halfHeight,
        friction,
        restitution,
        massKgShare: massShare,
      });
    } else if (prim.type === 'sphere') {
      out.push({
        id,
        shape: 'sphere',
        translation: prim.center,
        rotationQuat: [0, 0, 0, 1],
        radius: prim.radius,
        friction,
        restitution,
        massKgShare: massShare,
      });
    } else if (prim.type === 'convex_hull') {
      out.push({
        id,
        shape: 'convexHull',
        translation: [0, 0, 0],
        rotationQuat: [0, 0, 0, 1],
        vertices: prim.vertices.slice(0, 32),
        friction,
        restitution,
        massKgShare: massShare,
      });
    } else if (prim.type === 'heightfield') {
      // Approximate terrain slab for Rapier portable prop bounding fallback
      const hy = Math.max(0.05, (prim.maxY - prim.minY) * 0.5);
      const cy = (prim.maxY + prim.minY) * 0.5;
      out.push({
        id,
        shape: 'box',
        translation: [0, Number(cy.toFixed(4)), 0],
        rotationQuat: [0, 0, 0, 1],
        halfExtents: [
          Number((prim.widthM * 0.5).toFixed(4)),
          Number(hy.toFixed(4)),
          Number((prim.depthM * 0.5).toFixed(4)),
        ],
        friction,
        restitution,
        massKgShare: massShare,
      });
    }
  });

  return out;
}

/**
 * Collects all tagged `InteractivePartMetadata` and `ElysiumKinematicJointExport` descriptors
 * inside `assetRoot` so `.GLB`, `.elysium.json`, and `</> Three.js Port` stay 100% synchronized.
 */
export function extractAssetPartsAndJoints(assetRoot: THREE.Group): {
  interactiveParts: InteractivePartMetadata[];
  kinematicJoints: ElysiumKinematicJointExport[];
} {
  const interactiveParts: InteractivePartMetadata[] = [];
  const kinematicJoints: ElysiumKinematicJointExport[] = [];
  const seenPartIds = new Set<string>();

  assetRoot.traverse((obj) => {
    if (obj.userData.isDialProxy || obj.userData.isHitProxy) return;
    const meta = obj.userData?.interactivePart as InteractivePartMetadata | undefined;
    if (!meta || seenPartIds.has(meta.partId)) return;
    seenPartIds.add(meta.partId);

    const dims = meta.dimensionsCm ?? measurePartDimensionsCm(obj);
    const { triangles } = countObjectTriangles(obj);
    const enriched: InteractivePartMetadata = {
      ...meta,
      dimensionsCm: dims,
      triangleCount: triangles,
    };
    interactiveParts.push(enriched);

    if (meta.joint) {
      kinematicJoints.push({
        ...meta.joint,
        nodeName: obj.name || meta.partId,
        partId: meta.partId,
        partLabel: meta.label,
      });
    }
  });

  return { interactiveParts, kinematicJoints };
}

/**
 * Deterministic Rossignac-Borrel 3D spatial-grid vertex-clustering mesh simplifier.
 * Produces clean, finite-normal LOD1 and LOD2 BufferGeometries while preserving UVs and
 * parent kinematic pivot transforms.
 */
export function decimateBufferGeometry(
  source: THREE.BufferGeometry,
  gridResolution: number,
): THREE.BufferGeometry {
  const posAttr = source.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count < 12) {
    return source.clone();
  }

  const idxAttr = source.getIndex();
  const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (triCount <= 16) {
    return source.clone();
  }

  if (!source.boundingBox) source.computeBoundingBox();
  const bb = source.boundingBox;
  if (!bb || bb.isEmpty()) {
    return source.clone();
  }

  const size = new THREE.Vector3();
  bb.getSize(size);
  const maxExtent = Math.max(size.x, size.y, size.z);
  if (maxExtent < 1e-6) {
    return source.clone();
  }

  const res = Math.max(4, Math.round(gridResolution));
  const stepX = Math.max(1e-5, size.x / res);
  const stepY = Math.max(1e-5, size.y / res);
  const stepZ = Math.max(1e-5, size.z / res);

  const uvAttr = source.getAttribute('uv') as THREE.BufferAttribute | undefined;

  interface ClusterAccum {
    newIndex: number;
    sx: number;
    sy: number;
    sz: number;
    su: number;
    sv: number;
    count: number;
  }

  const clusterMap = new Map<string, ClusterAccum>();
  const vertToCluster = new Int32Array(posAttr.count);
  let clusterCount = 0;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const gx = Math.min(res, Math.max(0, Math.floor((x - bb.min.x) / stepX)));
    const gy = Math.min(res, Math.max(0, Math.floor((y - bb.min.y) / stepY)));
    const gz = Math.min(res, Math.max(0, Math.floor((z - bb.min.z) / stepZ)));
    const key = `${gx}_${gy}_${gz}`;

    let acc = clusterMap.get(key);
    if (!acc) {
      acc = {
        newIndex: clusterCount++,
        sx: 0,
        sy: 0,
        sz: 0,
        su: 0,
        sv: 0,
        count: 0,
      };
      clusterMap.set(key, acc);
    }
    acc.sx += x;
    acc.sy += y;
    acc.sz += z;
    if (uvAttr) {
      acc.su += uvAttr.getX(i);
      acc.sv += uvAttr.getY(i);
    }
    acc.count += 1;
    vertToCluster[i] = acc.newIndex;
  }

  const newIndices: number[] = [];
  const getOrigIndex = (k: number) => (idxAttr ? idxAttr.getX(k) : k);

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();

  const outPositions = new Float32Array(clusterCount * 3);
  const outUvs = uvAttr ? new Float32Array(clusterCount * 2) : null;

  for (const acc of clusterMap.values()) {
    const inv = 1 / Math.max(1, acc.count);
    const ni = acc.newIndex;
    outPositions[ni * 3] = acc.sx * inv;
    outPositions[ni * 3 + 1] = acc.sy * inv;
    outPositions[ni * 3 + 2] = acc.sz * inv;
    if (outUvs) {
      outUvs[ni * 2] = acc.su * inv;
      outUvs[ni * 2 + 1] = acc.sv * inv;
    }
  }

  for (let t = 0; t < triCount; t++) {
    const i0 = vertToCluster[getOrigIndex(t * 3)];
    const i1 = vertToCluster[getOrigIndex(t * 3 + 1)];
    const i2 = vertToCluster[getOrigIndex(t * 3 + 2)];
    if (i0 === i1 || i1 === i2 || i2 === i0) continue;

    pA.set(outPositions[i0 * 3], outPositions[i0 * 3 + 1], outPositions[i0 * 3 + 2]);
    pB.set(outPositions[i1 * 3], outPositions[i1 * 3 + 1], outPositions[i1 * 3 + 2]);
    pC.set(outPositions[i2 * 3], outPositions[i2 * 3 + 1], outPositions[i2 * 3 + 2]);
    ab.subVectors(pB, pA);
    ac.subVectors(pC, pA);
    if (ab.cross(ac).lengthSq() < 1e-12) continue;

    newIndices.push(i0, i1, i2);
  }

  // Fallback to source clone if aggressive quantization collapsed a paper-thin panel completely
  if (newIndices.length < 12) {
    return source.clone();
  }

  const outGeo = new THREE.BufferGeometry();
  outGeo.setAttribute('position', new THREE.BufferAttribute(outPositions, 3));
  if (outUvs) {
    outGeo.setAttribute('uv', new THREE.BufferAttribute(outUvs, 2));
  }
  outGeo.setIndex(newIndices);
  outGeo.computeVertexNormals();
  outGeo.computeBoundingBox();
  outGeo.computeBoundingSphere();
  return outGeo;
}

/**
 * Clones `assetRoot` for a specific LOD tier (`LOD0`, `LOD1`, `LOD2`), preserving all
 * parent-child kinematic hinge/fold `THREE.Group` transforms while decimating geometry
 * and culling micro-fasteners in `LOD2`.
 */
function buildLodTierBranch(
  cleanSource: THREE.Group,
  tier: 'LOD0' | 'LOD1' | 'LOD2',
  maxDistanceM: number,
  assetDiagM: number,
): THREE.Group {
  const tierGroup = new THREE.Group();
  tierGroup.name = tier;
  tierGroup.userData = { lodTier: tier === 'LOD0' ? 0 : tier === 'LOD1' ? 1 : 2, maxDistanceM };

  const cloneNode = (src: THREE.Object3D): THREE.Object3D | null => {
    if (src.userData.isDialProxy || src.userData.isHitProxy) return null;

    // Convert InstancedMesh into a Group or simplified mesh for maximum GLTFExporter portability,
    // or clone standard Mesh with decimated BufferGeometry
    const inst = src as THREE.InstancedMesh;
    const mesh = src as THREE.Mesh;

    if (inst.isInstancedMesh && inst.geometry) {
      // Check micro-detail culling on LOD2 for tiny non-kinematic fasteners
      if (!inst.geometry.boundingBox) inst.geometry.computeBoundingBox();
      const bSize = new THREE.Vector3();
      inst.geometry.boundingBox?.getSize(bSize);
      const partDiag = bSize.length();
      if (tier === 'LOD2' && partDiag > 0 && partDiag < assetDiagM * 0.018 && !inst.userData.interactivePart) {
        return null;
      }
      const gridRes = tier === 'LOD0' ? 0 : tier === 'LOD1' ? 18 : 9;
      const geo = gridRes > 0 ? decimateBufferGeometry(inst.geometry, gridRes) : inst.geometry.clone();
      const clonedInst = new THREE.InstancedMesh(geo, inst.material, inst.count);
      clonedInst.name = inst.name ? `${inst.name}_${tier}` : `Instanced_${tier}`;
      clonedInst.position.copy(inst.position);
      clonedInst.rotation.copy(inst.rotation);
      clonedInst.scale.copy(inst.scale);
      clonedInst.instanceMatrix.copy(inst.instanceMatrix);
      if (inst.instanceColor) {
        clonedInst.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(inst.instanceColor.array),
          inst.instanceColor.itemSize,
          inst.instanceColor.normalized,
        );
      }
      clonedInst.userData = { ...inst.userData };
      return clonedInst;
    }

    if (mesh.isMesh && mesh.geometry) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bSize = new THREE.Vector3();
      mesh.geometry.boundingBox?.getSize(bSize);
      bSize.multiply(mesh.scale);
      const partDiag = bSize.length();

      // Cull sub-2% micro-bolts/rivets in distant LOD2 (never cull kinematic/interactive parts)
      const hasInteractiveAncestor = (() => {
        let p: THREE.Object3D | null = mesh;
        while (p && p !== cleanSource) {
          if (p.userData?.interactivePart || p.userData?.kinematicJoint) return true;
          p = p.parent;
        }
        return false;
      })();

      if (tier === 'LOD2' && partDiag > 0 && partDiag < assetDiagM * 0.018 && !hasInteractiveAncestor) {
        return null;
      }

      const gridRes = tier === 'LOD0' ? 0 : tier === 'LOD1' ? 22 : 11;
      const geo = gridRes > 0 ? decimateBufferGeometry(mesh.geometry, gridRes) : mesh.geometry.clone();
      const clonedMesh = new THREE.Mesh(geo, mesh.material);
      clonedMesh.name = mesh.name ? `${mesh.name}_${tier}` : `Mesh_${tier}`;
      clonedMesh.position.copy(mesh.position);
      clonedMesh.rotation.copy(mesh.rotation);
      clonedMesh.scale.copy(mesh.scale);
      clonedMesh.castShadow = mesh.castShadow;
      clonedMesh.receiveShadow = mesh.receiveShadow;
      clonedMesh.userData = { ...mesh.userData };
      return clonedMesh;
    }

    // Preserve Group / Object3D pivot hierarchy & exact pivot name so ELYSIUM can drive joint.nodeName across every LOD tier
    const grp = new THREE.Group();
    grp.name = src.name || `Group_${tier}`;
    grp.position.copy(src.position);
    grp.rotation.copy(src.rotation);
    grp.scale.copy(src.scale);
    grp.userData = { ...src.userData };

    for (const child of src.children) {
      const clonedChild = cloneNode(child);
      if (clonedChild) grp.add(clonedChild);
    }

    // Keep group if it holds children OR if it is an explicit kinematic joint/food-socket/milking-socket node
    if (
      grp.children.length > 0 ||
      grp.userData.kinematicJoint ||
      grp.userData.interactivePart ||
      grp.userData.foodSlot ||
      grp.userData.milkingSocket
    ) {
      return grp;
    }
    return null;
  };

  for (const child of cleanSource.children) {
    const built = cloneNode(child);
    if (built) tierGroup.add(built);
  }

  return tierGroup;
}

/**
 * Builds the complete ELYSIUM Multi-LOD (`LOD0`, `LOD1`, `LOD2`) export hierarchy strictly from
 * `assetRoot` (excluding studio floor, gizmos, and reference mannequins in `contextRoot`),
 * embedding zero-geometry `VRM_ANCHOR_*` and `RAPIER_COLLIDER_*` nodes plus glTF `extras.elysium`.
 */
export function buildElysiumMultiLodExportPackage(
  assetRoot: THREE.Group,
  recipe: ProceduralRecipe,
  colliders: SynthesizedColliderSet,
  sanityGate: SanityGateReport,
  groundedVrmAnchors: VrmAnchor[],
  assetSlug: string,
  categoryHint?: string,
  attachedAssemblies: AttachedAssemblyChild[] = [],
): {
  exportRoot: THREE.Group;
  manifest: ElysiumAssetManifest;
} {
  const cleanSource = assetRoot.clone(true);
  const proxies: THREE.Object3D[] = [];
  cleanSource.traverse((obj) => {
    if (obj.userData.isDialProxy || obj.userData.isHitProxy) {
      proxies.push(obj);
    }
  });
  proxies.forEach((p) => p.parent?.remove(p));
  cleanSource.position.set(0, 0, 0);
  cleanSource.rotation.set(0, 0, 0);
  cleanSource.scale.set(1, 1, 1);
  cleanSource.updateMatrixWorld(true);

  const assetDiagM = Math.max(
    0.1,
    Math.hypot(sanityGate.boundsM.w, sanityGate.boundsM.h, sanityGate.boundsM.d),
  );

  const lod0 = buildLodTierBranch(cleanSource, 'LOD0', 18, assetDiagM);
  const lod1 = buildLodTierBranch(cleanSource, 'LOD1', 48, assetDiagM);
  const lod2 = buildLodTierBranch(cleanSource, 'LOD2', 140, assetDiagM);
  lod0.visible = true;
  lod1.visible = false;
  lod2.visible = false;

  const s0 = countObjectTriangles(lod0);
  const s1 = countObjectTriangles(lod1);
  const s2 = countObjectTriangles(lod2);
  const baseTris = Math.max(1, s0.triangles);

  const lodStats: ElysiumLodTierStats[] = [
    {
      tier: 'LOD0',
      nodeName: 'LOD0',
      maxDistanceM: 18,
      triangles: s0.triangles,
      meshCount: s0.meshCount,
      reductionPct: 0,
    },
    {
      tier: 'LOD1',
      nodeName: 'LOD1',
      maxDistanceM: 48,
      triangles: s1.triangles,
      meshCount: s1.meshCount,
      reductionPct: Number(Math.max(0, (1 - s1.triangles / baseTris) * 100).toFixed(1)),
    },
    {
      tier: 'LOD2',
      nodeName: 'LOD2',
      maxDistanceM: 140,
      triangles: s2.triangles,
      meshCount: s2.meshCount,
      reductionPct: Number(Math.max(0, (1 - s2.triangles / baseTris) * 100).toFixed(1)),
    },
  ];

  const rapierColliders = convertCollidersToElysiumRapier(colliders, recipe);
  const { interactiveParts, kinematicJoints } = extractAssetPartsAndJoints(cleanSource);
  const foodSockets: Array<Record<string, unknown>> = [];
  const milkingSockets: Array<Record<string, unknown>> = [];
  cleanSource.traverse((obj) => {
    if (obj.userData?.foodSlot && typeof obj.userData.foodSlot === 'object') {
      foodSockets.push({
        nodeName: obj.name,
        ...(obj.userData.foodSlot as Record<string, unknown>),
      });
    }
    if (obj.userData?.milkingSocket && typeof obj.userData.milkingSocket === 'object') {
      milkingSockets.push({
        nodeName: obj.name,
        ...(obj.userData.milkingSocket as Record<string, unknown>),
      });
    }
  });

  const exportRoot = new THREE.Group();
  exportRoot.name = `${assetSlug}_ElysiumAssetRoot`;
  exportRoot.add(lod0, lod1, lod2);

  // Zero-geometry VRM 1.0 Socket Nodes (universally resolved for all usable objects)
  const resolvedVrmAnchors = resolveUniversalVrmAnchors(
    recipe,
    assetRoot,
    groundedVrmAnchors,
    categoryHint,
  );
  if (resolvedVrmAnchors.length > 0) {
    const anchorsGroup = new THREE.Group();
    anchorsGroup.name = 'VRM_Anchors';
    anchorsGroup.userData = { vrmAnchorContainer: true, standard: 'VRM_1.0_Meters_YUp' };
    for (const a of resolvedVrmAnchors) {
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
      };
      anchorsGroup.add(socket);
    }
    exportRoot.add(anchorsGroup);
  }

  // Zero-geometry Rapier Collider Primitive Descriptor Nodes inside glTF scene tree
  if (rapierColliders.length > 0) {
    const colGroup = new THREE.Group();
    colGroup.name = 'Rapier_Colliders';
    colGroup.userData = { rapierColliderContainer: true, engine: '@dimforge/rapier3d' };
    for (const rc of rapierColliders) {
      const node = new THREE.Object3D();
      node.name = `RAPIER_${rc.id.toUpperCase()}`;
      node.position.set(rc.translation[0], rc.translation[1], rc.translation[2]);
      node.quaternion.set(rc.rotationQuat[0], rc.rotationQuat[1], rc.rotationQuat[2], rc.rotationQuat[3]);
      node.userData = { rapierCollider: rc };
      colGroup.add(node);
    }
    exportRoot.add(colGroup);
  }

  const glbFilename = `${assetSlug}_elysium_lods.glb`;
  const scenePlacementTemplate: ElysiumScenePlacementItem = {
    instanceId: `${assetSlug}_01`,
    assetSlug,
    glbUri: `./assets/${glbFilename}`,
    recipeName: recipe.name,
    seed: recipe.seed,
    positionM: [0, 0, 0],
    rotationEulerRad: [0, 0, 0],
    scale: [1, 1, 1],
    vrmSocketIds: resolvedVrmAnchors.map((a) => `VRM_ANCHOR_${a.id}`),
    kinematicJointIds: kinematicJoints.map((j) => j.jointId),
  };

  const consumableLifespans = getAssetLifespanProfile(recipe, categoryHint);
  const simulationData = getAssetSimulationProfile(recipe, categoryHint);
  const patentReference = getAssetPatentReference(recipe, simulationData, categoryHint);
  const horticultureData = getPlantHorticultureProfile(recipe);
  const interactionContract = getElysiumInteractionContract(
    recipe,
    simulationData,
    categoryHint,
    resolvedVrmAnchors,
  );
  const spatialRealityProfile = evaluateSpatialRealityProfile(recipe, sanityGate);
  const objectRelationships = getAssetRelationships(recipe.customAssetId);

  const manifest: ElysiumAssetManifest = {
    schema: 'ELYSIUM_ASSET_MANIFEST_v1.0',
    targetEngine: 'Three.js_WebGPU_Rapier_VRM1.0',
    exportedAtIso: new Date().toISOString(),
    units: 'meters_y_up',
    assetSlug,
    glbFilename,
    boundsMeters: sanityGate.boundsM,
    lods: lodStats,
    rapierColliders,
    vrmSockets: resolvedVrmAnchors,
    kinematicJoints,
    interactiveParts,
    ...(foodSockets.length > 0 ? { foodSockets } : {}),
    ...(milkingSockets.length > 0 ? { milkingSockets } : {}),
    consumableLifespans,
    simulationData,
    patentReference,
    ...(horticultureData ? { horticultureData } : {}),
    interactionContract,
    spatialRealityProfile,
    ...(objectRelationships.length > 0 ? { objectRelationships } : {}),
    ...(attachedAssemblies.length > 0 ? { attachedAssemblies } : {}),
    scenePlacementTemplate,
    compatibleSceneManifestSample: {
      schema: 'ELYSIUM_SCENE_MANIFEST_v1.0',
      units: 'meters_y_up',
      createdAtIso: new Date().toISOString(),
      environmentPreset: 'elysium_interior_bay',
      items: [scenePlacementTemplate],
    },
    recipe: {
      ...recipe,
      vrmAnchors: resolvedVrmAnchors,
    },
    sanityGate,
  };

  // Embed full ELYSIUM metadata in glTF root node extras (`userData.elysium`)
  exportRoot.userData = {
    elysium: {
      schema: manifest.schema,
      targetEngine: manifest.targetEngine,
      units: manifest.units,
      boundsMeters: manifest.boundsMeters,
      lods: manifest.lods,
      rapierColliders: manifest.rapierColliders,
      vrmSockets: manifest.vrmSockets,
      kinematicJoints: manifest.kinematicJoints,
      ...(foodSockets.length > 0 ? { foodSockets } : {}),
      ...(milkingSockets.length > 0 ? { milkingSockets } : {}),
      consumableLifespans,
      simulationData,
      patentReference,
      ...(horticultureData ? { horticultureData } : {}),
      interactionContract,
      spatialRealityProfile,
      ...(objectRelationships.length > 0 ? { objectRelationships } : {}),
      ...(attachedAssemblies.length > 0 ? { attachedAssemblies } : {}),
      scenePlacementTemplate: manifest.scenePlacementTemplate,
    },
  };

  exportRoot.updateMatrixWorld(true);
  return { exportRoot, manifest };
}
