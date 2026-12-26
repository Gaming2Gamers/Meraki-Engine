import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { runSanityGateAudit } from '../audit/sanityGate';
import { foleySynth } from '../audio/foleySynth';
import {
  computeSpatialPlacementPose,
  DEFAULT_BUBBLE_TABLE_SURFACE,
  ElysiumInteractionContract,
  getElysiumInteractionContract,
  SpatialPlacementPose,
} from '../config/elysiumInteraction';
import {
  buildPartSocketGizmos,
  offsetPartSockets,
  resolvePartSockets,
} from '../config/partSockets';
import {
  AttachedAssemblyChild,
  computeAttachedChildTransform,
  SimVisualEffectsState,
} from '../config/assemblyEngine';
import { resolveUniversalVrmAnchors } from '../config/vrmSockets';
import {
  getCustomParametricAsset,
  getDefaultCustomAssetRecipe,
} from '../customAssets';
import {
  countObjectTriangles,
  InteractivePartMetadata,
  measurePartDimensionsCm,
  resolveClickedPartMetadata,
} from '../export/elysiumSchema';
import {
  exportElysiumMultiLodBundle,
  exportFourPanelPbrAtlas,
  exportGlbAndSidecar,
  serializeCleanGlbBytes,
} from '../export/exporter';
import { triggerEngineeringPdfDownload } from '../export/engineeringPdfReport';
import { generateAssetForRecipe } from '../families';
import { AssetInteractiveOverlayState, GeneratedAssetHandle } from '../families/types';
import { buildMaterialBundle, MaterialBundle } from '../materials/pbrForge';
import {
  buildColliderWireframeGroup,
  buildVrmAnchorGizmos,
  buildVrmScaleAvatar,
  groundAssetRootWithOffset,
  offsetVrmAnchors,
  poseVrmScaleAvatar,
  setVrmAvatarAedPadsVisible,
  synthesizeColliders,
} from '../physics/colliders';
import {
  animateVrmWalkStride,
  getPrimaryWalkSpawn,
  offsetWalkableZones,
  sampleWalkableFloor,
  WalkableZone,
} from '../physics/walkableSurface';
import { PhysicsPlayground } from '../physics/playground';
import {
  LookDevState,
  PartSocket,
  ProceduralRecipe,
  SanityGateReport,
  SynthesizedColliderSet,
  VrmAnchor,
} from '../types/recipe';
import {
  CaliperPoint3D,
  evaluateIsoDimensionalAudit,
} from '../calibration/isoCalibration';
import {
  buildCaliperGizmoGroup,
  buildIsoDimensionCageGroup,
} from '../viewport/calibrationGizmos';
import {
  buildFmuHardwareDigitalTwinFallback,
  buildFmuKintsugiTurntableStage,
  type FmuExplicitJointMeta,
  type FmuMountVisualHint,
} from '../viewport/fmuDigitalTwins';
import { AovOverrideManager, createStudioRig, StudioRig } from '../viewport/lookdev';
import { SpatialRealityPreviewManager } from '../viewport/spatialRealities';
import {
  createPassiveXrController,
  createWebGLFallbackRenderer,
  getInitialCapabilitiesSync,
  getRendererMaxAnisotropy,
  PassiveXrSessionHandle,
  probeRendererCapabilities,
  RendererCapabilityReport,
} from '../xr/passiveXr';

export interface PbrPreviewDataUrls {
  albedo: string;
  normal: string;
  roughness: string;
  ao: string;
}

export type SpatialBubblePhase = 'idle' | 'ready_in_bubble' | 'dragging' | 'placed';

export interface SpatialBubbleStatus {
  phase: SpatialBubblePhase;
  positionM: [number, number, number];
  yawDeg: number;
  surfaceLabel: string;
  placedCount: number;
}

export interface ViewportApi {
  triggerDropTest: () => void;
  triggerWindBlast: () => void;
  resetPhysics: () => void;
  resetCamera: () => void;
  focusCamera: (pos: [number, number, number], target: [number, number, number]) => void;
  auditionFoley: () => void;
  toggleVr: () => Promise<{ mode: 'immersive-vr' | 'desktop-stage'; message: string }>;
  exportGlbBundle: () => Promise<{ glbBytes: number; jsonBytes: number; baseFilename: string }>;
  exportElysiumBundle: () => Promise<{
    glbBytes: number;
    jsonBytes: number;
    baseFilename: string;
    lodSummary: string;
  }>;
  exportPbrAtlas: () => Promise<string>;
  exportEngineeringPdf: () => Promise<{ filename: string; pageCount: number; byteLength: number }>;
  captureCleanGlbBytes: () => Promise<Uint8Array>;
  loadExternalGlbBytes: (
    glbBytes: Uint8Array,
    label?: string,
    fmuHint?: FmuMountVisualHint,
  ) => Promise<{
    meshCount: number;
    jointCount: number;
    usedProceduralFallback: boolean;
    boundsM: { w: number; h: number; d: number };
  }>;
  unloadExternalGlb: () => void;
  applyFmuLivePose: (qPos: ArrayLike<number>, qVel: ArrayLike<number>, impulse?: number) => void;
  dispatchInteractiveAction: (action: string, payload?: string) => void;
  exitSpatialBubble: () => void;
  armPlaceAnother: () => void;
  clearSpatialBubble: () => void;
}

interface ViewportCanvasProps {
  recipe: ProceduralRecipe;
  lookDev: LookDevState;
  benchTest: boolean;
  pokeMode: boolean;
  spatialPlaceArmed?: boolean;
  lotPlaceArmed?: boolean;
  caliperArmed?: boolean;
  caliperPointA?: CaliperPoint3D | null;
  caliperPointB?: CaliperPoint3D | null;
  isEmbeddedHost?: boolean;
  attachedChildren?: AttachedAssemblyChild[];
  simVisualFx?: SimVisualEffectsState | null;
  onDialAngleChange: (deg: number) => void;
  onAuditUpdate: (
    report: SanityGateReport,
    colliders: SynthesizedColliderSet,
    previews: PbrPreviewDataUrls,
    groundedVrmAnchors?: VrmAnchor[],
    groundedPartSockets?: PartSocket[],
  ) => void;
  onCapabilitiesReady: (caps: RendererCapabilityReport) => void;
  onViewportApiReady: (api: ViewportApi) => void;
  onStatusToast: (msg: string) => void;
  onInteractiveStateChange?: (state: AssetInteractiveOverlayState | null) => void;
  onInspectPart?: (part: InteractivePartMetadata | null) => void;
  onTriggerInteractiveAction?: (action: string, payload?: string) => void;
  onSpatialStatusChange?: (status: SpatialBubbleStatus) => void;
  onSpatialPlaceCommit?: (placement: SpatialPlacementPose, contract: ElysiumInteractionContract) => void;
  onCaliperPointPick?: (point: CaliperPoint3D) => void;
  onLotGridPlace?: (posM: [number, number, number]) => void;
  onPartSocketClick?: (socket: PartSocket) => void;
}

interface CachedOrigPbr {
  colorHex: number;
  roughness: number;
  metalness: number;
  emissiveHex: number;
  emissiveIntensity: number;
}

const _fxPatinaColor = new THREE.Color();
const _fxHeatColor = new THREE.Color();
const _fxFrostColor = new THREE.Color('#a8e6ff');
const _fxBaseColor = new THREE.Color();

/**
 * Applies live Simulation Data 3D visual FX (aging patina, organic spoilage browning,
 * high-temp thermal glow, and sub-zero frost sheen) onto PBR materials inside `root`,
 * caching exact original PBR properties in `mat.userData.__origPbr` for lossless reset.
 */
function applySimVisualFxToObject(
  root: THREE.Object3D,
  fx: SimVisualEffectsState | null | undefined,
): void {
  const active = Boolean(
    fx &&
      fx.enabled &&
      (fx.wearBlend01 > 0.005 ||
        fx.spoilageBlend01 > 0.005 ||
        fx.heatGlowIntensity > 0.005 ||
        fx.frostIntensity01 > 0.005),
  );

  root.traverse((obj) => {
    if (obj.userData.isDialProxy || obj.userData.isHitProxy) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    for (const rawMat of mats) {
      const mat = rawMat as THREE.MeshStandardMaterial;
      if (!mat || (!mat.isMeshStandardMaterial && !(mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial)) {
        continue;
      }

      let orig = mat.userData.__origPbr as CachedOrigPbr | undefined;
      if (!orig) {
        orig = {
          colorHex: mat.color ? mat.color.getHex() : 0xffffff,
          roughness: Number.isFinite(mat.roughness) ? mat.roughness : 0.5,
          metalness: Number.isFinite(mat.metalness) ? mat.metalness : 0.0,
          emissiveHex: mat.emissive ? mat.emissive.getHex() : 0x000000,
          emissiveIntensity: Number.isFinite(mat.emissiveIntensity) ? mat.emissiveIntensity : 0,
        };
        mat.userData.__origPbr = orig;
      }

      if (!active || !fx) {
        if (mat.userData.__simFxApplied) {
          mat.color.setHex(orig.colorHex);
          mat.roughness = orig.roughness;
          mat.metalness = orig.metalness;
          if (mat.emissive) {
            mat.emissive.setHex(orig.emissiveHex);
            mat.emissiveIntensity = orig.emissiveIntensity;
          }
          mat.userData.__simFxApplied = false;
        }
        continue;
      }

      _fxBaseColor.setHex(orig.colorHex);

      // 1. Aging patina or perishable organic spoilage tinting
      const agedBlend = Math.max(fx.wearBlend01, fx.spoilageBlend01);
      if (agedBlend > 0.005) {
        _fxPatinaColor.set(fx.patinaHex);
        _fxBaseColor.lerp(_fxPatinaColor, Math.min(0.68, agedBlend * 0.72));
      }

      // 2. Sub-zero frost rim tinting
      if (fx.frostIntensity01 > 0.005) {
        _fxBaseColor.lerp(_fxFrostColor, Math.min(0.55, fx.frostIntensity01 * 0.65));
      }

      mat.color.copy(_fxBaseColor);
      mat.roughness = THREE.MathUtils.clamp(
        orig.roughness + fx.roughnessDelta - fx.frostIntensity01 * 0.14,
        0.04,
        0.98,
      );
      mat.metalness = THREE.MathUtils.clamp(
        orig.metalness - fx.metalnessAttenuation,
        0,
        1,
      );

      // 3. Emissive modulation: thermal glow takes priority over cool frost rim
      if (mat.emissive) {
        if (fx.heatGlowIntensity > 0.01) {
          _fxHeatColor.set(fx.heatGlowHex);
          mat.emissive.setHex(orig.emissiveHex).lerp(_fxHeatColor, 0.85);
          mat.emissiveIntensity = Math.max(orig.emissiveIntensity, fx.heatGlowIntensity * 0.85);
        } else if (fx.frostIntensity01 > 0.12) {
          mat.emissive.setHex(orig.emissiveHex).lerp(_fxFrostColor, 0.45);
          mat.emissiveIntensity = Math.max(orig.emissiveIntensity, fx.frostIntensity01 * 0.24);
        } else {
          mat.emissive.setHex(orig.emissiveHex);
          mat.emissiveIntensity = orig.emissiveIntensity;
        }
      }

      mat.userData.__simFxApplied = true;
    }
  });
}

const DISPOSABLE_MATERIAL_TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'bumpMap',
  'alphaMap',
  'lightMap',
  'displacementMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'transmissionMap',
  'thicknessMap',
  'specularIntensityMap',
  'specularColorMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'anisotropyMap',
] as const;

function disposeObjectTree(group: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  group.traverse((obj) => {
    const inst = obj as THREE.InstancedMesh;
    if (inst.isInstancedMesh && typeof inst.dispose === 'function') {
      inst.dispose();
    }
    const renderable = obj as THREE.Mesh | THREE.Line | THREE.Points | THREE.Sprite;
    if (renderable.geometry && !disposedGeos.has(renderable.geometry)) {
      disposedGeos.add(renderable.geometry);
      renderable.geometry.dispose();
    }
    if (renderable.material) {
      const disposeMat = (mat: THREE.Material) => {
        if (disposedMats.has(mat)) return;
        disposedMats.add(mat);
        const record = mat as unknown as Record<string, unknown>;
        for (const slot of DISPOSABLE_MATERIAL_TEXTURE_SLOTS) {
          const candidate = record[slot];
          if (
            candidate &&
            typeof candidate === 'object' &&
            typeof (candidate as THREE.Texture).dispose === 'function'
          ) {
            const tex = candidate as THREE.Texture;
            if (!disposedTextures.has(tex)) {
              disposedTextures.add(tex);
              tex.dispose();
            }
          }
        }
        mat.dispose();
      };
      if (Array.isArray(renderable.material)) renderable.material.forEach(disposeMat);
      else disposeMat(renderable.material);
    }
  });
}

function cloneTextureSafe(tex: THREE.Texture | null | undefined): THREE.Texture | null {
  if (!tex || !tex.image) return null;
  const next = new THREE.Texture(tex.image);
  next.wrapS = tex.wrapS;
  next.wrapT = tex.wrapT;
  next.repeat.copy(tex.repeat);
  next.offset.copy(tex.offset);
  next.rotation = tex.rotation;
  next.colorSpace = tex.colorSpace;
  next.needsUpdate = true;
  return next;
}

function cloneMaterialSafe(mat: THREE.Material): THREE.Material {
  const cloned = mat.clone();
  const std = cloned as THREE.MeshStandardMaterial;
  const src = mat as THREE.MeshStandardMaterial;
  if ('map' in src && src.map) std.map = cloneTextureSafe(src.map);
  if ('normalMap' in src && src.normalMap) std.normalMap = cloneTextureSafe(src.normalMap);
  if ('roughnessMap' in src && src.roughnessMap) std.roughnessMap = cloneTextureSafe(src.roughnessMap);
  if ('aoMap' in src && src.aoMap) std.aoMap = cloneTextureSafe(src.aoMap);
  cloned.clippingPlanes = [];
  cloned.clipShadows = false;
  return cloned;
}

/**
 * Produces an independent, disposal-safe snapshot of the current assetRoot so placed items
 * remain crisp inside the Spatial Bubble even after switching or re-forging new assets.
 */
function clonePlacedAssetSnapshot(sourceRoot: THREE.Group): THREE.Group {
  const snapshot = new THREE.Group();
  snapshot.name = 'PlacedBubbleAssetSnapshot';
  sourceRoot.updateMatrixWorld(true);
  const invRoot = sourceRoot.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();

  sourceRoot.traverse((obj) => {
    if (obj.userData.isDialProxy || obj.userData.isHitProxy) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;
    if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) {
      const inst = mesh as unknown as THREE.InstancedMesh;
      const clonedMat = Array.isArray(inst.material)
        ? inst.material.map(cloneMaterialSafe)
        : cloneMaterialSafe(inst.material);
      const copy = new THREE.InstancedMesh(inst.geometry.clone(), clonedMat, inst.count);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m4);
        copy.setMatrixAt(i, m4);
      }
      copy.instanceMatrix.needsUpdate = true;
      relMat.multiplyMatrices(invRoot, inst.matrixWorld);
      copy.applyMatrix4(relMat);
      copy.castShadow = inst.castShadow;
      copy.receiveShadow = inst.receiveShadow;
      snapshot.add(copy);
      return;
    }

    const clonedMat = Array.isArray(mesh.material)
      ? mesh.material.map(cloneMaterialSafe)
      : cloneMaterialSafe(mesh.material);
    const copy = new THREE.Mesh(mesh.geometry.clone(), clonedMat);
    relMat.multiplyMatrices(invRoot, mesh.matrixWorld);
    copy.applyMatrix4(relMat);
    copy.castShadow = mesh.castShadow;
    copy.receiveShadow = mesh.receiveShadow;
    snapshot.add(copy);
  });

  return snapshot;
}

interface FmuJointBinding {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  dofIndex: number;
  axis: 'x' | 'y' | 'z';
  mode: 'rot' | 'linear_y' | 'linear_x';
  scale: number;
  offset: number;
  minDelta: number;
  maxDelta: number;
  explicit: boolean;
}

const FMU_JOINT_NAME_RE =
  /(joint|j\d+|arm|leg|foot|hand|link|spine|lift|carriage|rail|rotor|spin|hinge|door|lid|wheel|axle|boom|bucket|blade|lever|turret|pivot|fan|pulley|wrist|elbow|shoulder|gripper)/i;
const FMU_LINEAR_NAME_RE = /(lift|carriage|rail|piston|slider|linear|prismatic)/i;
const FMU_EXPLICIT_REVOLUTE_RE = /(?:^|_)(pitch|roll|yaw)$/i;

function discoverFmuJointBindings(root: THREE.Object3D): FmuJointBinding[] {
  const bindings: FmuJointBinding[] = [];
  const seen = new Set<THREE.Object3D>();
  const axesCycle: Array<'x' | 'y' | 'z'> = ['y', 'x', 'z'];

  // Pass 1: Explicit multi-DOF hardware digital twin joint tags (`userData.fmuJoint`)
  root.traverse((obj) => {
    if (obj === root || seen.has(obj)) return;
    const explicitMeta = obj.userData?.fmuJoint as FmuExplicitJointMeta | undefined;
    if (!explicitMeta) return;
    seen.add(obj);
    bindings.push({
      obj,
      basePos: obj.position.clone(),
      baseRot: obj.rotation.clone(),
      dofIndex: Math.max(0, Math.floor(explicitMeta.dofIndex)),
      axis: explicitMeta.axis,
      mode: explicitMeta.mode,
      scale: typeof explicitMeta.scale === 'number' ? explicitMeta.scale : 1.0,
      offset: typeof explicitMeta.offset === 'number' ? explicitMeta.offset : 0.0,
      minDelta: typeof explicitMeta.minDelta === 'number' ? explicitMeta.minDelta : -Math.PI,
      maxDelta: typeof explicitMeta.maxDelta === 'number' ? explicitMeta.maxDelta : Math.PI,
      explicit: true,
    });
  });

  if (bindings.length > 0) {
    return bindings;
  }

  // Pass 2: Named articulated nodes in external GLB scenes
  root.traverse((obj) => {
    if (obj === root || seen.has(obj)) return;
    if (
      obj.name === 'VRM_Anchors' ||
      obj.name === 'Part_Sockets' ||
      obj.name.startsWith('VRM_ANCHOR_') ||
      obj.name.startsWith('PART_SOCKET_') ||
      obj.userData.vrmAnchorContainer ||
      obj.userData.partSocketContainer ||
      obj.userData.isDialProxy ||
      obj.userData.isHitProxy
    ) {
      return;
    }
    if (obj.name && FMU_JOINT_NAME_RE.test(obj.name)) {
      seen.add(obj);
      const lower = obj.name.toLowerCase();
      const isRevolute = FMU_EXPLICIT_REVOLUTE_RE.test(lower);
      const isLinear =
        !isRevolute && (FMU_LINEAR_NAME_RE.test(lower) || lower.includes('hgr20') || lower.endsWith('_m'));
      const axis: 'x' | 'y' | 'z' =
        lower.includes('yaw') || lower.includes('turret')
          ? 'y'
          : lower.includes('pitch') || lower.includes('elbow')
            ? 'x'
            : lower.includes('roll')
              ? 'z'
              : axesCycle[bindings.length % axesCycle.length];
      bindings.push({
        obj,
        basePos: obj.position.clone(),
        baseRot: obj.rotation.clone(),
        dofIndex: bindings.length,
        axis,
        mode: isLinear ? 'linear_y' : 'rot',
        scale: isLinear ? 0.45 : 0.6,
        offset: 0,
        minDelta: isLinear ? -0.35 : -Math.PI,
        maxDelta: isLinear ? 0.68 : Math.PI,
        explicit: false,
      });
    }
  });

  // Pass 3: Fallback top-level child groups/meshes for untagged multi-part GLBs
  if (bindings.length === 0) {
    const firstLevel =
      root.children.length === 1 && root.children[0].children.length > 0
        ? root.children[0].children
        : root.children;
    for (const child of firstLevel) {
      if (
        child.name === 'VRM_Anchors' ||
        child.name === 'Part_Sockets' ||
        child.userData.vrmAnchorContainer ||
        child.userData.partSocketContainer
      ) {
        continue;
      }
      if (bindings.length >= 8) break;
      bindings.push({
        obj: child,
        basePos: child.position.clone(),
        baseRot: child.rotation.clone(),
        dofIndex: bindings.length,
        axis: axesCycle[bindings.length % axesCycle.length],
        mode: 'rot',
        scale: 0.55,
        offset: 0,
        minDelta: -Math.PI,
        maxDelta: Math.PI,
        explicit: false,
      });
    }
  }

  return bindings;
}

function buildPlacementRingHelper(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'SpatialPlacementRing';
  g.visible = false;

  const outerGeo = new THREE.RingGeometry(0.92, 1.0, 56);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.renderOrder = 10;
  g.add(outerMesh);

  const innerGeo = new THREE.RingGeometry(0.28, 0.33, 36);
  innerGeo.rotateX(-Math.PI / 2);
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xe59a38,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  innerMesh.renderOrder = 10;
  g.add(innerMesh);

  // Forward yaw orientation pointer tick (+Z)
  const arrowGeo = new THREE.PlaneGeometry(0.11, 0.28);
  arrowGeo.rotateX(-Math.PI / 2);
  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
  arrowMesh.position.set(0, 0.002, 1.14);
  arrowMesh.renderOrder = 10;
  g.add(arrowMesh);

  return g;
}

function buildSpatialBubbleStageGroup(): THREE.Group {
  const stage = new THREE.Group();
  stage.name = 'SpatialBubbleStage';
  stage.visible = false;

  const floorScaleGroup = new THREE.Group();
  floorScaleGroup.name = 'SpatialBubbleFloorGroup';
  floorScaleGroup.userData.isBubbleFloorGroup = true;
  stage.add(floorScaleGroup);

  // Translucent dark-glass floor disc representing the player's Spatial Bubble boundary
  const floorGeo = new THREE.CircleGeometry(4.6, 64);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshBasicMaterial({
    color: 0x0b1220,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = -0.002;
  floorScaleGroup.add(floorMesh);

  // Concentric luminous spatial-bubble distance rings (1.2m, 2.6m, 4.6m perimeter; auto-scaled for houses & lots)
  const ringRadii: Array<[number, number, number, number]> = [
    [1.18, 1.205, 0x38bdf8, 0.24],
    [2.58, 2.61, 0x38bdf8, 0.2],
    [4.54, 4.60, 0x38bdf8, 0.45],
  ];
  for (const [rIn, rOut, hex, op] of ringRadii) {
    const rGeo = new THREE.RingGeometry(rIn, rOut, 64);
    rGeo.rotateX(-Math.PI / 2);
    const rMat = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: op,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(rGeo, rMat);
    rMesh.position.y = 0.001;
    floorScaleGroup.add(rMesh);
  }

  // Translucent demo Workbench Tabletop Surface for handheld props (hidden automatically on houses & large assets)
  const tabletopGroup = new THREE.Group();
  tabletopGroup.name = 'SpatialBubbleTabletopGroup';
  tabletopGroup.userData.isSmallPropTabletop = true;
  stage.add(tabletopGroup);

  const tbl = DEFAULT_BUBBLE_TABLE_SURFACE;
  const topThickness = 0.028;
  const topGeo = new THREE.BoxGeometry(tbl.halfW * 2, topThickness, tbl.halfD * 2);
  const topMat = new THREE.MeshPhysicalMaterial({
    color: 0x162436,
    roughness: 0.22,
    metalness: 0.15,
    transparent: true,
    opacity: 0.48,
  });
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.position.set(tbl.centerX, tbl.topY - topThickness * 0.5, tbl.centerZ);
  tabletopGroup.add(topMesh);

  // Glowing perimeter trim around the tabletop surface
  const rimEdges = new THREE.EdgesGeometry(topGeo);
  const rimMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.65,
  });
  const rimLines = new THREE.LineSegments(rimEdges, rimMat);
  rimLines.position.copy(topMesh.position);
  tabletopGroup.add(rimLines);

  // Four slender legs grounding the Spatial Bubble workbench table cleanly at y = 0
  const legH = tbl.topY - topThickness;
  const legGeo = new THREE.CylinderGeometry(0.014, 0.014, legH, 10);
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x2a3a52,
    roughness: 0.4,
    metalness: 0.75,
    transparent: true,
    opacity: 0.62,
  });
  const legOffsets: Array<[number, number]> = [
    [-tbl.halfW + 0.05, -tbl.halfD + 0.05],
    [tbl.halfW - 0.05, -tbl.halfD + 0.05],
    [-tbl.halfW + 0.05, tbl.halfD - 0.05],
    [tbl.halfW - 0.05, tbl.halfD - 0.05],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(tbl.centerX + lx, legH * 0.5, tbl.centerZ + lz);
    tabletopGroup.add(leg);
  }

  return stage;
}

export function ViewportCanvas({
  recipe,
  lookDev,
  benchTest,
  pokeMode,
  spatialPlaceArmed = false,
  lotPlaceArmed = false,
  caliperArmed = false,
  caliperPointA = null,
  caliperPointB = null,
  isEmbeddedHost = false,
  attachedChildren = [],
  simVisualFx = null,
  onDialAngleChange,
  onAuditUpdate,
  onCapabilitiesReady,
  onViewportApiReady,
  onStatusToast,
  onInteractiveStateChange,
  onInspectPart,
  onTriggerInteractiveAction,
  onSpatialStatusChange,
  onSpatialPlaceCommit,
  onCaliperPointPick,
  onLotGridPlace,
  onPartSocketClick,
}: ViewportCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [bootStatus, setBootStatus] = useState<'initializing' | 'ready' | 'error'>('initializing');
  const [bootError, setBootError] = useState<string>('');

  // Store reactive values & callbacks in refs so WebGLRenderer mounts strictly ONCE
  const recipeRef = useRef(recipe);
  const lookDevRef = useRef(lookDev);
  const benchTestRef = useRef(benchTest);
  const pokeModeRef = useRef(pokeMode);
  const spatialPlaceArmedRef = useRef(spatialPlaceArmed);
  const lotPlaceArmedRef = useRef(lotPlaceArmed);
  const caliperArmedRef = useRef(caliperArmed);
  const caliperPointARef = useRef<CaliperPoint3D | null>(caliperPointA);
  const caliperPointBRef = useRef<CaliperPoint3D | null>(caliperPointB);
  const isEmbeddedHostRef = useRef(isEmbeddedHost);
  const attachedChildrenRef = useRef<AttachedAssemblyChild[]>(attachedChildren);
  const simVisualFxRef = useRef<SimVisualEffectsState | null>(simVisualFx);
  const callbacksRef = useRef({
    onDialAngleChange,
    onAuditUpdate,
    onCapabilitiesReady,
    onViewportApiReady,
    onStatusToast,
    onInteractiveStateChange,
    onInspectPart,
    onTriggerInteractiveAction,
    onSpatialStatusChange,
    onSpatialPlaceCommit,
    onCaliperPointPick,
    onLotGridPlace,
    onPartSocketClick,
  });

  recipeRef.current = recipe;
  lookDevRef.current = lookDev;
  benchTestRef.current = benchTest;
  pokeModeRef.current = pokeMode;
  spatialPlaceArmedRef.current = spatialPlaceArmed;
  lotPlaceArmedRef.current = lotPlaceArmed;
  caliperArmedRef.current = caliperArmed;
  caliperPointARef.current = caliperPointA;
  caliperPointBRef.current = caliperPointB;
  isEmbeddedHostRef.current = isEmbeddedHost;
  attachedChildrenRef.current = attachedChildren;
  simVisualFxRef.current = simVisualFx;
  callbacksRef.current = {
    onDialAngleChange,
    onAuditUpdate,
    onCapabilitiesReady,
    onViewportApiReady,
    onStatusToast,
    onInteractiveStateChange,
    onInspectPart,
    onTriggerInteractiveAction,
    onSpatialStatusChange,
    onSpatialPlaceCommit,
    onCaliperPointPick,
    onLotGridPlace,
    onPartSocketClick,
  };

  // Internal scene controller ref for clean parameter updates without remounting WebGL
  const controllerRef = useRef<{
    rebuildAsset: (nextRecipe: ProceduralRecipe) => void;
    applyLookDev: (nextLookDev: LookDevState) => void;
    syncExplodeOnly: (explodeM: number) => void;
    syncAttachedChildren: (children: AttachedAssemblyChild[], playSnapCue?: boolean) => void;
    applySimVisualFx: (fx: SimVisualEffectsState | null) => void;
    syncCaliperOverlay: (
      ptA: CaliperPoint3D | null,
      ptB: CaliperPoint3D | null,
      unit?: LookDevState['calibrationUnit'],
    ) => void;
    requestRender: (urgent?: boolean) => void;
  } | null>(null);

  const prevBuildSigRef = useRef<string>('');
  const prevExplodeRef = useRef<number>(recipe.constructionTiers.explodeM);
  const prevAttachedCountRef = useRef<number>(attachedChildren.length);

  // Build WebGL/WebGPU viewport ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let pollTimerId = 0;
    let cooldownTimerId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let studioRig: StudioRig | null = null;
    let controls: OrbitControls | null = null;
    let aovManager: AovOverrideManager | null = null;
    let realityManager: SpatialRealityPreviewManager | null = null;
    let xrHandle: PassiveXrSessionHandle | null = null;
    let currentAsset: GeneratedAssetHandle | null = null;
    let currentMaterials: MaterialBundle | null = null;
    let currentColliders: SynthesizedColliderSet | null = null;
    let currentAudit: SanityGateReport | null = null;
    let currentGroundedAnchors: VrmAnchor[] = [];
    let currentGroundOffset = { dx: 0, dy: 0, dz: 0 };
    let currentMaxExtent = 1.2;
    let currentContactFootScale = 1.0;
    let currentSpatialBubbleScale = 1.0;
    let colliderWireGroup: THREE.Group | null = null;
    let vrmAnchorsGroup: THREE.Group | null = null;
    let partSocketsGroup: THREE.Group | null = null;
    let isoCalibrationGroup: THREE.Group | null = null;
    let caliperGizmoGroup: THREE.Group | null = null;
    let prevVrmStatureM = lookDevRef.current.vrmStatureM ?? 1.7;
    let currentGroundedPartSockets: PartSocket[] = [];
    const assemblyChildrenGroup = new THREE.Group();
    assemblyChildrenGroup.name = 'AssemblyChildrenGroup';
    assemblyChildrenGroup.userData.isAssemblyChildrenGroup = true;
    const attachedChildCleanups: Array<() => void> = [];
    let isSoftwareGl = false;
    let lastOverlaySig = '';
    let cleanupExtras: (() => void) | null = null;
    const cutawayPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    const assetCutawayBounds = new THREE.Box3();
    const cutawayNormal = new THREE.Vector3();
    const cutawayPoint = new THREE.Vector3();
    const cutawayCenterScratch = new THREE.Vector3();
    const cutawaySizeScratch = new THREE.Vector3();
    let hasCutawayBounds = false;

    const applyCutawayPlane = (nextLookDev: LookDevState, forceDisable = false) => {
      const enabled = !forceDisable && Boolean(nextLookDev.cutawayEnabled) && hasCutawayBounds;
      if (enabled) {
        const axis = nextLookDev.cutawayAxis ?? 'x';
        const offset = THREE.MathUtils.clamp(nextLookDev.cutawayOffset ?? 0, -0.95, 0.95);
        const center = assetCutawayBounds.getCenter(cutawayCenterScratch);
        const size = assetCutawayBounds.getSize(cutawaySizeScratch);
        if (axis === 'x') {
          cutawayNormal.set(-1, 0, 0);
          cutawayPoint.set(center.x + offset * size.x * 0.5, center.y, center.z);
        } else if (axis === 'y') {
          cutawayNormal.set(0, -1, 0);
          cutawayPoint.set(center.x, center.y + offset * size.y * 0.5, center.z);
        } else {
          cutawayNormal.set(0, 0, -1);
          cutawayPoint.set(center.x, center.y, center.z + offset * size.z * 0.5);
        }
        cutawayPlane.setFromNormalAndCoplanarPoint(cutawayNormal, cutawayPoint);
      }

      assetRoot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || obj.userData.isDialProxy || obj.userData.isHitProxy || !mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          const prevClipped = Boolean(mat.userData.__cutawayClipped);
          if (enabled) {
            if (!prevClipped) {
              mat.userData.__cutawayOrigSide = mat.side;
              mat.userData.__cutawayClipped = true;
              mat.clippingPlanes = [cutawayPlane];
              mat.clipShadows = true;
              mat.side = THREE.DoubleSide;
              mat.needsUpdate = true;
            }
          } else if (prevClipped) {
            mat.clippingPlanes = [];
            mat.clipShadows = false;
            if (mat.userData.__cutawayOrigSide !== undefined) {
              mat.side = mat.userData.__cutawayOrigSide as THREE.Side;
            }
            mat.userData.__cutawayClipped = false;
            mat.needsUpdate = true;
          }
        }
      });
    };

    let lastOverlaySyncMs = 0;
    const syncInteractiveOverlay = (force = false) => {
      const nowMs = performance.now();
      if (!force && nowMs - lastOverlaySyncMs < 140) return;
      lastOverlaySyncMs = nowMs;
      const bridge = currentAsset?.interactiveBridge;
      if (!bridge) {
        if (force || lastOverlaySig !== 'null') {
          lastOverlaySig = 'null';
          callbacksRef.current.onInteractiveStateChange?.(null);
        }
        return;
      }
      const snap = bridge.getState();
      const sig = JSON.stringify(snap);
      if (force || sig !== lastOverlaySig) {
        lastOverlaySig = sig;
        callbacksRef.current.onInteractiveStateChange?.(snap);
      }
    };

    const scene = new THREE.Scene();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(40, width / Math.max(1, height), 0.04, 650);
    camera.position.set(1.82, 1.24, 2.28);

    const physicsPivot = new THREE.Group();
    physicsPivot.name = 'PhysicsPivot';
    scene.add(physicsPivot);

    const assetRoot = new THREE.Group();
    assetRoot.name = 'ExportableAssetRoot';
    physicsPivot.add(assetRoot);

    const playground = new PhysicsPlayground();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    // Expanding visual poke ripple ring in contextRoot
    const rippleGeo = new THREE.RingGeometry(0.02, 0.045, 24);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xe59a38,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
    let rippleAge = 99;

    // Subtle 3D sub-part selection bounding helper in contextRoot (never exported to GLB)
    const selectedPartBox = new THREE.Box3();
    const selectedPartHelper = new THREE.Box3Helper(selectedPartBox, new THREE.Color(0xe59a38));
    selectedPartHelper.visible = false;

    // 1.70m VRM Walk, Sit & Grip Mode state & pre-allocated zero-GC scratch vectors
    const walkKeys = { forward: false, backward: false, left: false, right: false };
    const walkFwdScratch = new THREE.Vector3();
    const walkRightScratch = new THREE.Vector3();
    const walkDeltaScratch = new THREE.Vector3();
    const hitNormalScratch = new THREE.Vector3();
    const hitLookScratch = new THREE.Vector3();
    let activeVrmAnchor: VrmAnchor | null = null;
    let vrmEyeHeightM = 1.6;
    let prevWalkMode = Boolean(lookDevRef.current.vrmWalkMode);
    let prevFpWalkMode = Boolean(lookDevRef.current.firstPersonWalkMode);
    let currentWalkableZones: WalkableZone[] = [];
    const vrmWalkPos = new THREE.Vector3(0.95, 0, 0);
    let vrmWalkYaw = 0;
    let vrmStridePhase = 0;
    let lastWalkZoneLabel = '';
    let vrmAvatarRef: THREE.Group | null = null;

    // Smooth camera transition targets (cancelled on OrbitControls 'start')
    let camTransitionActive = false;
    const camGoalPos = new THREE.Vector3();
    const camGoalTarget = new THREE.Vector3();

    // Active 270° CAD dial drag & click-vs-orbit discrimination state
    let isDraggingDial = false;
    let dialStartX = 0;
    let dialStartAngle = 0;
    let pointerDownActive = false;
    let pointerDownX = 0;
    let pointerDownY = 0;

    // Spatial Bubble drag-to-place state (all helpers live inside contextRoot, never exported)
    const placementRingGroup = buildPlacementRingHelper();
    const spatialBubbleStageGroup = buildSpatialBubbleStageGroup();
    const placedBubbleAssetsGroup = new THREE.Group();
    placedBubbleAssetsGroup.name = 'PlacedSpatialBubbleAssets';
    placedBubbleAssetsGroup.visible = false;

    // External `.fmu` Co-Sim mounted GLB state (isolated cleanly from assetRoot)
    let fmuExternalGroup: THREE.Group | null = null;
    let fmuExternalActive = false;
    let fmuHasExplicitDofRig = false;
    let fmuExternalLoadGen = 0;
    let fmuJointBindings: FmuJointBinding[] = [];
    const fmuMountedBounds = { w: 0.6, h: 1.2, d: 0.6 };
    const fmuCoSimRingGroup = buildFmuKintsugiTurntableStage();
    const fmuExternalBoundsBox = new THREE.Box3();
    const fmuExternalSizeScratch = new THREE.Vector3();
    const fmuRingOuter = fmuCoSimRingGroup.getObjectByName('FmuRingOuterCyan') as THREE.Mesh | undefined;
    const fmuRingInner = fmuCoSimRingGroup.getObjectByName('FmuRingInnerGold') as THREE.Mesh | undefined;

    const spatialGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const spatialTablePlane = new THREE.Plane(
      new THREE.Vector3(0, 1, 0),
      -DEFAULT_BUBBLE_TABLE_SURFACE.topY,
    );
    const spatialHitScratch = new THREE.Vector3();
    const spatialTableHitScratch = new THREE.Vector3();
    let spatialPhase: SpatialBubblePhase = 'idle';
    let spatialDragCandidate = false;
    let spatialDragPointerId: number | null = null;
    let spatialYawRad = 0;
    let spatialGrabOffsetX = 0;
    let spatialGrabOffsetZ = 0;
    let spatialActiveContract: ElysiumInteractionContract | null = null;
    let spatialLastPose: SpatialPlacementPose = {
      positionM: [0, 0, 0],
      rotationYawRad: 0,
      yawDeg: 0,
      surfaceKind: 'floor',
      surfaceLabel: 'Spatial Bubble Floor',
    };

    // Software-WebGL paced render queue (fenceSync + 80ms continuous pause, instant flush for urgent UI edits)
    let renderBusy = false;
    let renderDirty = false;
    let renderUrgent = false;
    let renderCooldown = false;

    const afterDraw = (cb: () => void) => {
      if (!renderer || disposed) return;
      const scheduleCooldown = () => {
        if (disposed) return;
        if (renderUrgent) {
          renderUrgent = false;
          renderCooldown = false;
          cooldownTimerId = window.setTimeout(cb, 0);
        } else {
          renderCooldown = true;
          cooldownTimerId = window.setTimeout(() => {
            renderCooldown = false;
            cb();
          }, 80);
        }
      };
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              pollTimerId = window.setTimeout(poll, 8);
            } else {
              if (sync) gl.deleteSync(sync);
              scheduleCooldown();
            }
          };
          pollTimerId = window.setTimeout(poll, 8);
          return;
        }
      } catch {
        // fallback if WebGPU context
      }
      scheduleCooldown();
    };

    let lastFrameMs = performance.now();
    const getDeltaSec = () => {
      const now = performance.now();
      const dt = (now - lastFrameMs) / 1000;
      lastFrameMs = now;
      return Math.min(Math.max(dt, 0.001), 0.05);
    };
    let elapsedTotal = 0;

    const stepSimulation = (dt: number) => {
      elapsedTotal += dt;
      const r = recipeRef.current;

      if (camTransitionActive && controls) {
        const k = 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(camGoalPos, k);
        controls.target.lerp(camGoalTarget, k);
        if (camera.position.distanceTo(camGoalPos) < 0.006 && controls.target.distanceTo(camGoalTarget) < 0.006) {
          camera.position.copy(camGoalPos);
          controls.target.copy(camGoalTarget);
          camTransitionActive = false;
        }
      }

      // 1.70m VRM Walk-Around & 1.62m First-Person Walkthrough Locomotion (WASD / Arrow keys; steps smoothly across porches, stairs & rooms!)
      let walkMoving = false;
      const fpActive = Boolean(lookDevRef.current.firstPersonWalkMode);
      if ((lookDevRef.current.vrmWalkMode || fpActive) && controls && !camTransitionActive) {
        const moveZ = Number(walkKeys.forward) - Number(walkKeys.backward);
        const moveX = Number(walkKeys.right) - Number(walkKeys.left);
        if (moveZ !== 0 || moveX !== 0) {
          walkMoving = true;
          camTransitionActive = false;
          activeVrmAnchor = null;
          walkFwdScratch.subVectors(controls.target, camera.position);
          walkFwdScratch.y = 0;
          if (walkFwdScratch.lengthSq() < 1e-6) walkFwdScratch.set(0, 0, 1);
          else walkFwdScratch.normalize();

          walkRightScratch.set(-walkFwdScratch.z, 0, walkFwdScratch.x).normalize();
          walkDeltaScratch
            .set(0, 0, 0)
            .addScaledVector(walkFwdScratch, moveZ)
            .addScaledVector(walkRightScratch, moveX);
          if (walkDeltaScratch.lengthSq() > 1e-6) {
            const walkSpeed = currentWalkableZones.length > 0 ? 1.85 : 2.35;
            walkDeltaScratch.normalize().multiplyScalar(walkSpeed * dt);
            camera.position.add(walkDeltaScratch);
            controls.target.add(walkDeltaScratch);

            if (currentWalkableZones.length > 0) {
              vrmWalkPos.x += walkDeltaScratch.x;
              vrmWalkPos.z += walkDeltaScratch.z;
              const sample = sampleWalkableFloor(vrmWalkPos.x, vrmWalkPos.z, currentWalkableZones, 0, vrmWalkPos.y);
              const floorLerp = 1 - Math.exp(-14 * dt);
              vrmWalkPos.y = THREE.MathUtils.lerp(vrmWalkPos.y, sample.floorY, floorLerp);
              vrmWalkYaw = Math.atan2(walkDeltaScratch.x, walkDeltaScratch.z);
              vrmStridePhase += dt * 9.5;
              if (vrmAvatarRef && !fpActive) {
                vrmAvatarRef.position.copy(vrmWalkPos);
                vrmAvatarRef.rotation.set(0, vrmWalkYaw, 0);
                animateVrmWalkStride(vrmAvatarRef, vrmStridePhase, 1, sample.crouch01);
              }
              vrmEyeHeightM = fpActive
                ? sample.floorY + 1.62
                : sample.isInterior
                  ? sample.floorY + 1.24
                  : sample.eyeY - 0.04;
              if (sample.zoneLabel !== lastWalkZoneLabel) {
                lastWalkZoneLabel = sample.zoneLabel;
                callbacksRef.current.onStatusToast(
                  fpActive ? `Walkthrough: ${sample.zoneLabel}` : `VRM walking: ${sample.zoneLabel}`,
                );
              }
            } else if (fpActive) {
              vrmEyeHeightM = 1.62;
            }
          }
          const eyeLerp = 1 - Math.exp(-12 * dt);
          const nextEyeY = THREE.MathUtils.lerp(camera.position.y, vrmEyeHeightM, eyeLerp);
          const dyEye = nextEyeY - camera.position.y;
          camera.position.y = nextEyeY;
          controls.target.y += dyEye;
        }
      }
      void walkMoving;

      controls?.update();

      const physActive = playground.step(dt, physicsPivot, r.physicsParams, r.audioParams, {
        onImpact: (vel, mass, audio) => {
          foleySynth.triggerImpact(vel, mass, audio);
        },
        onAssetSpecialImpulse: (type, pt, force) => {
          currentAsset?.applyImpulse?.(type, pt, force);
        },
      });

      currentAsset?.update(dt, elapsedTotal, r.constructionTiers.explodeM, playground.currentWind);

      // Live Mechanical Bench Spin Test: use exact kinematic solver if provided, else rotate named spin sub-groups
      if (benchTestRef.current && currentAsset) {
        const customStep = currentAsset.root.userData?.stepBenchSpin as
          | ((dt: number, elapsed: number) => void)
          | undefined;
        if (typeof customStep === 'function') {
          customStep(dt, elapsedTotal);
        } else {
          currentAsset.root.traverse((obj) => {
            const n = obj.name;
            if (!n) return;
            if (
              n === 'rotor_spin' ||
              n === 'fan_spin_left' ||
              n === 'fan_spin_right' ||
              n === 'crank_pulley_spin' ||
              n === 'alt_pulley_spin' ||
              n === 'waterpump_pulley_spin' ||
              n === 'tensioner_pulley_spin' ||
              n === 'pinion_yoke_spin' ||
              n === 'hub_flange_spin' ||
              n === 'tire_wheel_spin'
            ) {
              const speed =
                n.startsWith('fan_spin')
                  ? 7.5
                  : n === 'alt_pulley_spin' || n === 'tensioner_pulley_spin'
                    ? 5.8
                    : n === 'waterpump_pulley_spin'
                      ? 4.2
                      : 3.1;
              obj.rotation.z += dt * speed;
            } else if (n === 'winch_drum_spin' || n === 'axle_shafts_spin') {
              obj.rotation.x += dt * 2.4;
            } else if (n === 'pinion_input_spin') {
              obj.rotation.y = Math.sin(elapsedTotal * 2.1) * 0.75;
            } else if (n === 'wheel_spin') {
              obj.rotation.z = Math.sin(elapsedTotal * 1.8) * 0.65;
            }
          });
        }
      }

      // Update contact shadow opacity & scale slightly when prop jumps during Drop Test (preserving asset footprint scale)
      if (studioRig) {
        const lift = Math.max(0, physicsPivot.position.y);
        const s = currentContactFootScale * (1 + lift * 0.42);
        studioRig.contactShadowMesh.scale.set(s, 1, s);
        (studioRig.contactShadowMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0.08, 0.52 / (1 + lift * 1.1));
      }

      if (rippleAge < 0.65) {
        rippleAge += dt;
        const p = Math.min(1, rippleAge / 0.65);
        rippleMesh.scale.setScalar(1 + p * 4.5);
        rippleMat.opacity = (1 - p) * 0.85;
      } else if (rippleMat.opacity > 0) {
        rippleMat.opacity = 0;
      }

      syncInteractiveOverlay(false);
      const customAnimating = Boolean(currentAsset?.root.userData?.isAnimating);

      return (
        physActive ||
        camTransitionActive ||
        walkMoving ||
        rippleAge < 0.65 ||
        benchTestRef.current ||
        customAnimating
      );
    };

    const requestRender = (urgent = false) => {
      if (!renderer || disposed) return;
      if (!isSoftwareGl) return; // GPU uses setAnimationLoop continuously
      if (renderBusy) {
        if (urgent && renderCooldown) {
          window.clearTimeout(cooldownTimerId);
          renderCooldown = false;
          renderUrgent = false;
          renderBusy = false;
        } else {
          renderDirty = true;
          if (urgent) renderUrgent = true;
          return;
        }
      }
      renderBusy = true;
      rafId = window.requestAnimationFrame(() => {
        if (disposed || !renderer) return;
        renderDirty = false;
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        if (document.hidden || cw < 2 || ch < 2 || renderer.domElement.width < 2 || renderer.domElement.height < 2) {
          renderBusy = false;
          return;
        }
        const dt = getDeltaSec();
        const keepGoing = stepSimulation(dt);
        realityManager?.syncOutlines();
        renderer.render(scene, camera);
        const done = () => {
          renderCooldown = false;
          renderBusy = false;
          if (disposed) return;
          if (renderDirty || keepGoing) {
            requestRender();
          }
        };
        afterDraw(done);
      });
    };

    // Bootstrap renderer, PMREM studio softboxes, OrbitControls, and first asset SYNCHRONOUSLY (0ms wait)
    try {
      const initialCaps = getInitialCapabilitiesSync();
      isSoftwareGl = initialCaps.isSoftwareGl;
      callbacksRef.current.onCapabilitiesReady(initialCaps);

      const initialW = Math.max(2, Math.floor(container.clientWidth || width || window.innerWidth || 640));
      const initialH = Math.max(2, Math.floor(container.clientHeight || height || window.innerHeight || 480));
      const mountW = Math.max(2, Math.floor(container.clientWidth || initialW));
      const mountH = Math.max(2, Math.floor(container.clientHeight || initialH));

      const created = createWebGLFallbackRenderer(initialCaps, mountW, mountH);
      studioRig = createStudioRig(scene, created.pmrem, isSoftwareGl);
      created.pmrem.dispose();

      renderer = created.renderer;
      renderer.localClippingEnabled = true;

      renderer.setSize(mountW, mountH);
      camera.aspect = mountW / mountH;
      camera.fov = camera.aspect < 0.85 ? 54 : 40;
      camera.updateProjectionMatrix();
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // WebGL context loss safety
      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        callbacksRef.current.onStatusToast('WebGL context suspended — awaiting recovery');
      });

      // Add VRM 1.70m Scale Avatar (hidden until toggled), Part Selection Box, Poke ripple & Spatial Bubble helpers inside contextRoot
      const vrmAvatar = buildVrmScaleAvatar();
      vrmAvatarRef = vrmAvatar;
      vrmAvatar.visible = lookDevRef.current.showVrmAvatar || Boolean(lookDevRef.current.vrmWalkMode);
      setVrmAvatarAedPadsVisible(vrmAvatar, Boolean(lookDevRef.current.showAedPadsOnVrm));
      studioRig.contextRoot.add(vrmAvatar);
      studioRig.contextRoot.add(selectedPartHelper);
      studioRig.contextRoot.add(rippleMesh);
      studioRig.contextRoot.add(placementRingGroup);
      studioRig.contextRoot.add(spatialBubbleStageGroup);
      studioRig.contextRoot.add(placedBubbleAssetsGroup);
      studioRig.contextRoot.add(fmuCoSimRingGroup);

      aovManager = new AovOverrideManager();
      realityManager = new SpatialRealityPreviewManager(studioRig.contextRoot);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.065;
      controls.target.set(0, 0.24, 0);
      controls.minDistance = 0.25;
      controls.maxDistance = 12.0;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.update();

      controls.addEventListener('start', () => {
        camTransitionActive = false;
      });
      controls.addEventListener('change', () => {
        if (isSoftwareGl) requestRender();
      });

      xrHandle = createPassiveXrController(renderer, initialCaps, (desktopVrActive) => {
        if (desktopVrActive) {
          camGoalPos.set(0, 1.6, 1.45);
          camGoalTarget.set(0, 0.55, 0);
        } else {
          camGoalPos.set(1.82, 1.24, 2.28);
          camGoalTarget.set(0, 0.24, 0);
        }
        if (isSoftwareGl && controls) {
          camera.position.copy(camGoalPos);
          controls.target.copy(camGoalTarget);
          controls.update();
          camTransitionActive = false;
        } else {
          camTransitionActive = true;
        }
        requestRender();
      });

      // Enrich WebXR / WebGPU capability badge passively in the background without delaying first frame
      void probeRendererCapabilities(isSoftwareGl).then((probedCaps) => {
        if (disposed) return;
        xrHandle?.updateCapabilities(probedCaps);
        callbacksRef.current.onCapabilitiesReady(probedCaps);
      });

        let lastIdentityAssetKey = '';
        let lastCameraFrameKey = '';

        const frameCameraToAudit = (audit: SanityGateReport, activeRecipe: ProceduralRecipe) => {
          if (!controls) return;
          const isPcbMaker = activeRecipe.customAssetId === 'pcb_board_maker_v1';
          const isGoldenChassis = activeRecipe.customAssetId === 'robo_golden_gp162_chassis_v1';
          const explodeM = activeRecipe.constructionTiers.explodeM ?? 0;
          const pcbExploded = isPcbMaker && explodeM > 0.01;
          const goldenExploded = isGoldenChassis && explodeM > 0.01;
          const pcbSpreadM = pcbExploded
            ? THREE.MathUtils.clamp(Math.min(audit.boundsM.w, audit.boundsM.d) * 0.88, 0.068, 0.145) *
              (explodeM / 0.28)
            : 0;
          const effectiveH = pcbExploded
            ? audit.boundsM.h + pcbSpreadM * 1.54
            : goldenExploded
              ? audit.boundsM.h + explodeM * 1.18
              : audit.boundsM.h;
          const maxAssetExtent = Math.max(audit.boundsM.w, effectiveH, audit.boundsM.d);
          const isPrecisionMacro = maxAssetExtent < 0.36;
          const isCompactProp = !isPrecisionMacro && maxAssetExtent < 1.15 && effectiveH < 0.92;
          const diagRadius = Math.max(
            isPrecisionMacro ? 0.048 : 0.22,
            Math.hypot(audit.boundsM.w, effectiveH, audit.boundsM.d) * 0.5,
          );
          const isTallHero = effectiveH > 2.8;
          const isHouseKit = activeRecipe.customAssetId === 'const_house_kit_v1';
          const isLargeStructure = maxAssetExtent > 4.8 || isHouseKit;
          const isGiantVehicle = maxAssetExtent > 12;
          const dist = THREE.MathUtils.clamp(
            diagRadius *
              (isGiantVehicle
                ? 2.2
                : pcbExploded
                  ? 4.75
                  : isPrecisionMacro
                    ? 4.45
                    : isCompactProp
                      ? 2.35
                      : isHouseKit
                        ? 2.55
                        : isTallHero
                          ? 2.75
                          : 2.95),
            isPrecisionMacro ? 0.22 : isCompactProp ? 0.58 : 0.72,
            isGiantVehicle ? diagRadius * 3.0 : isLargeStructure ? Math.max(16.5, diagRadius * 2.9) : 12.6,
          );
          controls.maxDistance = Math.max(isLargeStructure ? 72.0 : 18.0, dist * (isLargeStructure ? 5.5 : 3.2));
          controls.minDistance = isGiantVehicle ? 0.45 : isPrecisionMacro ? 0.07 : 0.18;
          controls.maxPolarAngle = Math.PI * 0.495;
          const targetY = isGiantVehicle
            ? effectiveH * 0.34
            : pcbExploded
              ? effectiveH * 0.31
              : isGoldenChassis
                ? effectiveH * 0.46
                : isHouseKit
                  ? effectiveH * 0.38
                  : isPrecisionMacro || isCompactProp
                    ? Math.max(0.012, effectiveH * 0.46)
                    : isTallHero
                      ? effectiveH * 0.41
                      : Math.max(0.08, effectiveH * 0.28);

          // Subtle camera-right shift on right-HUD studios so the asset sits centered left of the 338px HUD
          const rightShift = isPcbMaker
            ? dist * 0.11
            : isGoldenChassis
              ? dist * 0.09
              : isHouseKit
                ? dist * 0.08
                : 0;
          const shiftX = rightShift * 0.81;
          const shiftZ = -rightShift * 0.59;

          if (lookDevRef.current.vrmWalkMode && !isGiantVehicle) {
            vrmEyeHeightM = 1.6;
            camGoalPos.set(0.42, 1.6, Math.max(1.65, dist * 0.92));
            camGoalTarget.set(0, Math.min(1.25, Math.max(0.55, effectiveH * 0.52)), 0);
          } else {
            camGoalTarget.set(shiftX, targetY, shiftZ);
            if (isTallHero && !isGiantVehicle) {
              camGoalPos.set(dist * 0.82 + shiftX, targetY + dist * 0.16, dist * 0.54 + shiftZ);
            } else if (pcbExploded) {
              // Lower side-elevation camera angle so all separated copper & FR-4 planes read cleanly!
              camGoalPos.set(dist * 0.64 + shiftX, targetY + dist * 0.30, dist * 0.82 + shiftZ);
            } else if (isPrecisionMacro) {
              camGoalPos.set(dist * 0.58 + shiftX, targetY + dist * 0.62, dist * 0.80 + shiftZ);
            } else {
              camGoalPos.set(dist * 0.66 + shiftX, targetY + dist * 0.38, dist * 0.76 + shiftZ);
            }
          }
          if (isSoftwareGl) {
            camera.position.copy(camGoalPos);
            controls.target.copy(camGoalTarget);
            controls.update();
            camTransitionActive = false;
          } else {
            camTransitionActive = true;
          }
        };

        const rebuildAsset = (nextRecipe: ProceduralRecipe) => {
          if (!renderer || !studioRig || !aovManager) return;

          // Restore any active AOV and Spatial Reality overrides before cleanup
          aovManager.restore(assetRoot);
          realityManager?.restore(assetRoot);

          // Dispose previous asset + materials cleanly
          if (currentAsset) {
            assetRoot.remove(currentAsset.root);
            currentAsset.dispose();
            currentAsset = null;
          }
          if (currentMaterials) {
            currentMaterials.dispose();
            currentMaterials = null;
          }
          if (colliderWireGroup) {
            studioRig.contextRoot.remove(colliderWireGroup);
            disposeObjectTree(colliderWireGroup);
            colliderWireGroup = null;
          }
          if (vrmAnchorsGroup) {
            studioRig.contextRoot.remove(vrmAnchorsGroup);
            disposeObjectTree(vrmAnchorsGroup);
            vrmAnchorsGroup = null;
          }
          if (partSocketsGroup) {
            studioRig.contextRoot.remove(partSocketsGroup);
            disposeObjectTree(partSocketsGroup);
            partSocketsGroup = null;
          }
          if (isoCalibrationGroup) {
            studioRig.contextRoot.remove(isoCalibrationGroup);
            disposeObjectTree(isoCalibrationGroup);
            isoCalibrationGroup = null;
          }

          playground.reset(physicsPivot);

          const maxAniso = getRendererMaxAnisotropy(renderer);
          currentMaterials = buildMaterialBundle(nextRecipe.materialParams, nextRecipe.seed, isSoftwareGl, maxAniso);
          currentAsset = generateAssetForRecipe(nextRecipe, currentMaterials, isSoftwareGl);
          // Temporarily detach assembly children while grounding the host cleanly at y = 0
          if (assemblyChildrenGroup.parent === assetRoot) {
            assetRoot.remove(assemblyChildrenGroup);
          }
          assetRoot.add(currentAsset.root);

        // Automatic bottom-center grounding at y = 0 (tracks dx, dy, dz so VRM anchors shift in lockstep)
        const groundOffset = groundAssetRootWithOffset(assetRoot, 0);
        assetRoot.add(assemblyChildrenGroup);
        assetRoot.updateMatrixWorld(true);
        assetCutawayBounds.setFromObject(assetRoot);
        hasCutawayBounds = !assetCutawayBounds.isEmpty();

        // Automatic collider synthesis
        const colliders = synthesizeColliders(assetRoot, nextRecipe, currentAsset.terrainConfig);
        colliders.groundOffsetAppliedM = Number(groundOffset.dy.toFixed(5));
        currentColliders = colliders;

        // Shift pre-authored anchors by exact groundOffset FIRST, then run universal VRM 1.0 socket resolver
        // on the grounded assetRoot so every usable object (weapons, foods, electronics, tools, furniture, vehicles)
        // has exact, zero-double-offset grounded VRM sockets!
        currentGroundOffset = groundOffset;
        const customDef = nextRecipe.family === 'custom_asset'
          ? getCustomParametricAsset(nextRecipe.customAssetId)
          : null;
        const preGroundedAnchors = offsetVrmAnchors(
          currentAsset.vrmAnchors ?? nextRecipe.vrmAnchors,
          groundOffset,
        );
        const groundedAnchors = resolveUniversalVrmAnchors(
          nextRecipe,
          assetRoot,
          preGroundedAnchors,
          customDef?.category,
        );
        currentGroundedAnchors = groundedAnchors;

        const rawPartSockets = resolvePartSockets(
          nextRecipe,
          currentAsset.partSockets,
          assetRoot,
        );
        const groundedPartSockets = offsetPartSockets(rawPartSockets, groundOffset);
        currentGroundedPartSockets = groundedPartSockets;

        currentWalkableZones = offsetWalkableZones(
          currentAsset.root.userData?.walkableZones as WalkableZone[] | undefined,
          groundOffset,
        );
        lastWalkZoneLabel = '';

        // Pre-Export 7-Point Sanity Gate Audit (includes VRM Rider & Part Socket checks)
        const audit = runSanityGateAudit(assetRoot, colliders, {
          recipe: nextRecipe,
          vrmAnchors: groundedAnchors,
          partSockets: groundedPartSockets,
        });
        currentAudit = audit;

        // Scale studio cyclorama, floor grid, shadow frustum, Spatial Bubble & fog cleanly for houses, lots & aircraft
        const maxAssetExtent = Math.max(audit.boundsM.w, audit.boundsM.h, audit.boundsM.d);
        currentMaxExtent = maxAssetExtent;
        currentSpatialBubbleScale = maxAssetExtent > 2.2 ? Math.max(2.6, maxAssetExtent / 1.45) : 1.0;
        for (const child of spatialBubbleStageGroup.children) {
          if (child.userData?.isBubbleFloorGroup) {
            child.scale.set(currentSpatialBubbleScale, 1, currentSpatialBubbleScale);
          } else if (child.userData?.isSmallPropTabletop) {
            child.visible = currentSpatialBubbleScale <= 1.25;
          }
        }
        studioRig.fitToAssetBounds(maxAssetExtent, scene);
        const targetNear = maxAssetExtent > 12 ? 0.25 : 0.04;
        const targetFar = Math.max(360, maxAssetExtent * 36);
        if (camera.near !== targetNear || camera.far !== targetFar) {
          camera.near = targetNear;
          camera.far = targetFar;
          camera.updateProjectionMatrix();
        }
        // Position or re-pose the 1.70m VRM avatar cleanly alongside or seated on the active anchor
        const defaultStandPos: [number, number, number] =
          maxAssetExtent > 12
            ? [5.2, 0, maxAssetExtent * 0.34]
            : maxAssetExtent > 4.2
              ? [audit.boundsM.w * 0.5 + 0.85, 0, audit.boundsM.d * 0.36]
              : [0.95, 0, 0];
        const assetKey = `${nextRecipe.family}:${nextRecipe.customAssetId ?? ''}`;
        if (assetKey !== lastIdentityAssetKey) {
          lastIdentityAssetKey = assetKey;
          activeVrmAnchor = null;
          selectedPartHelper.visible = false;
        }
        const matchedAnchor = activeVrmAnchor
          ? groundedAnchors.find((a) => a.id === activeVrmAnchor?.id) ?? null
          : null;
        activeVrmAnchor = matchedAnchor;
        const activeStatureM = lookDevRef.current.vrmStatureM ?? 1.7;
        prevVrmStatureM = activeStatureM;
        const poseRes = poseVrmScaleAvatar(
          vrmAvatar,
          activeVrmAnchor,
          groundedAnchors,
          defaultStandPos,
          activeStatureM,
        );
        vrmEyeHeightM = poseRes.eyeWorldPos[1];
        setVrmAvatarAedPadsVisible(
          vrmAvatar,
          Boolean(lookDevRef.current.showAedPadsOnVrm) ||
            (nextRecipe.customAssetId === 'emg_wall_aed_station' &&
              (nextRecipe.geometryParams.padsDeployed01 ?? 0) > 0.4),
        );

        // Scale contact shadow disc cleanly to match asset footprint
        const footScale = Math.max(0.75, Math.max(audit.boundsM.w, audit.boundsM.d) * 0.62);
        currentContactFootScale = footScale;
        studioRig.contactShadowMesh.scale.set(footScale, 1, footScale);

        // Build contextRoot editor overlays (Collider wireframes & grounded VRM IK anchors)
        colliderWireGroup = buildColliderWireframeGroup(colliders);
        colliderWireGroup.visible =
          lookDevRef.current.showColliders || lookDevRef.current.aovMode === 'colliders';
        studioRig.contextRoot.add(colliderWireGroup);

        vrmAnchorsGroup = buildVrmAnchorGizmos(groundedAnchors, maxAssetExtent);
        vrmAnchorsGroup.visible =
          lookDevRef.current.showVrmAnchors || Boolean(lookDevRef.current.vrmWalkMode);
        studioRig.contextRoot.add(vrmAnchorsGroup);

        partSocketsGroup = buildPartSocketGizmos(groundedPartSockets, maxAssetExtent);
        partSocketsGroup.visible = Boolean(lookDevRef.current.showPartSockets);
        studioRig.contextRoot.add(partSocketsGroup);

        refreshIsoCageOverlay(lookDevRef.current);
        refreshCaliperOverlay(
          caliperPointARef.current,
          caliperPointBRef.current,
          lookDevRef.current.calibrationUnit,
        );

        // Apply current explodeM after rest-pose grounding, collider synthesis, and Sanity Gate audit
        if ((nextRecipe.constructionTiers.explodeM ?? 0) > 0) {
          currentAsset.update(0, elapsedTotal, nextRecipe.constructionTiers.explodeM, playground.currentWind);
        }

        // Re-sync any currently snapped multi-asset child assemblies onto the freshly grounded host sockets
        syncAttachedChildren(attachedChildrenRef.current, false);

        // Re-apply active Spatial Reality, AOV mode, live 3D Sim Material FX, and universal section cutaway
        if (realityManager) {
          realityManager.apply(
            lookDevRef.current.spatialReality ?? 'studio',
            lookDevRef.current.spatialEnclosure ?? 'none',
            assetRoot,
            scene,
            studioRig,
            renderer,
            renderer.domElement,
            {
              aovBeautyActive:
                lookDevRef.current.aovMode === 'beauty' || lookDevRef.current.aovMode === 'colliders',
              spatialBubbleHidden: spatialPhase !== 'idle',
              maxAssetExtent,
            },
          );
        }
        aovManager.apply(assetRoot, lookDevRef.current.aovMode);
        applySimVisualFxToObject(assetRoot, simVisualFxRef.current);
        applyCutawayPlane(lookDevRef.current);

        // Extract 4-panel PBR preview data URLs for the Material tab
        const previews: PbrPreviewDataUrls = {
          albedo: currentMaterials.maps.albedoCanvas.toDataURL('image/png'),
          normal: currentMaterials.maps.normalCanvas.toDataURL('image/png'),
          roughness: currentMaterials.maps.roughnessCanvas.toDataURL('image/png'),
          ao: currentMaterials.maps.aoCanvas.toDataURL('image/png'),
        };

        // Auto-frame camera cleanly when switching between different asset families, custom objects, PCB form factors, or exploded stackup
        const isPcbExploded = (nextRecipe.constructionTiers.explodeM ?? 0) > 0.01 ? 1 : 0;
        const frameKey =
          nextRecipe.customAssetId === 'pcb_board_maker_v1'
            ? `${assetKey}:form_${Math.round(nextRecipe.geometryParams.formFactor ?? 0)}:exp_${isPcbExploded}`
            : nextRecipe.customAssetId === 'robo_golden_gp162_chassis_v1'
              ? `${assetKey}:var_${Math.round(nextRecipe.geometryParams.variantMode ?? 0)}:exp_${isPcbExploded}`
              : assetKey;
        if (frameKey !== lastCameraFrameKey && controls) {
          lastCameraFrameKey = frameKey;
          frameCameraToAudit(audit, nextRecipe);
        }

        if (fmuExternalActive) {
          assetRoot.visible = false;
        }

        callbacksRef.current.onAuditUpdate(
          audit,
          colliders,
          previews,
          groundedAnchors,
          groundedPartSockets,
        );
        syncInteractiveOverlay(true);
        requestRender(true);
      };

      const applyLookDev = (nextLookDev: LookDevState) => {
        if (!studioRig || !renderer || !aovManager) return;
        aovManager.restore(assetRoot);
        realityManager?.restore(assetRoot);

        if (spatialPhase === 'idle') {
          studioRig.applyCyclorama(nextLookDev.cyclorama, scene);
          studioRig.floorGrid.visible = true;
        } else {
          studioRig.setStudioBackdropVisible(false, scene, nextLookDev.cyclorama);
        }
        studioRig.applyLightingPreset(
          nextLookDev.lightingPreset ?? 'cinematic_3point',
          scene,
          nextLookDev.lightingOverrides,
        );
        studioRig.applyColorGrade(nextLookDev.colorGrade, renderer, renderer.domElement);

        if (realityManager) {
          const maxExt = currentAudit
            ? Math.max(currentAudit.boundsM.w, currentAudit.boundsM.h, currentAudit.boundsM.d)
            : 1.2;
          realityManager.apply(
            nextLookDev.spatialReality ?? 'studio',
            nextLookDev.spatialEnclosure ?? 'none',
            assetRoot,
            scene,
            studioRig,
            renderer,
            renderer.domElement,
            {
              aovBeautyActive: nextLookDev.aovMode === 'beauty' || nextLookDev.aovMode === 'colliders',
              spatialBubbleHidden: spatialPhase !== 'idle',
              maxAssetExtent: maxExt,
            },
          );
        }
        aovManager.apply(assetRoot, nextLookDev.aovMode);
        applySimVisualFxToObject(assetRoot, simVisualFxRef.current);
        applyCutawayPlane(nextLookDev);

        const vrmWalkActive = Boolean(nextLookDev.vrmWalkMode);
        const fpWalkActive = Boolean(nextLookDev.firstPersonWalkMode);
        const walkActive = vrmWalkActive || fpWalkActive;
        const nextStatureM = nextLookDev.vrmStatureM ?? 1.7;
        vrmAvatar.visible =
          !fpWalkActive &&
          (nextLookDev.showVrmAvatar || vrmWalkActive || Boolean(nextLookDev.showAedPadsOnVrm));
        setVrmAvatarAedPadsVisible(
          vrmAvatar,
          Boolean(nextLookDev.showAedPadsOnVrm) ||
            (recipeRef.current.customAssetId === 'emg_wall_aed_station' &&
              (recipeRef.current.geometryParams.padsDeployed01 ?? 0) > 0.4),
        );

        if (controls) {
          controls.minDistance = fpWalkActive ? 0.05 : 0.18;
          controls.maxPolarAngle = fpWalkActive ? Math.PI * 0.82 : Math.PI * 0.495;
        }

        if (Math.abs(nextStatureM - prevVrmStatureM) > 1e-4) {
          prevVrmStatureM = nextStatureM;
          if (vrmWalkActive && !activeVrmAnchor) {
            vrmAvatar.scale.setScalar(THREE.MathUtils.clamp(nextStatureM, 1.4, 2.05) / 1.7);
            vrmAvatar.updateMatrixWorld(true);
          } else {
            const maxExt = currentAudit
              ? Math.max(currentAudit.boundsM.w, currentAudit.boundsM.h, currentAudit.boundsM.d)
              : 1.5;
            const standPos: [number, number, number] =
              maxExt > 12 ? [5.2, 0, maxExt * 0.34] : [0.95, 0, 0];
            const poseRes = poseVrmScaleAvatar(
              vrmAvatar,
              activeVrmAnchor,
              currentGroundedAnchors,
              standPos,
              nextStatureM,
            );
            vrmEyeHeightM = poseRes.eyeWorldPos[1];
          }
        }

        if (colliderWireGroup) {
          colliderWireGroup.visible =
            nextLookDev.showColliders || nextLookDev.aovMode === 'colliders';
        }
        if (vrmAnchorsGroup) {
          vrmAnchorsGroup.visible = nextLookDev.showVrmAnchors || vrmWalkActive;
        }
        if (partSocketsGroup) {
          partSocketsGroup.visible = Boolean(nextLookDev.showPartSockets);
        }

        // Transition into First-Person 1.62m Eye-Height Walkthrough or 3rd-Person VRM Walk & Sit
        if (((vrmWalkActive && !prevWalkMode) || (fpWalkActive && !prevFpWalkMode)) && controls) {
          const maxExt = currentAudit
            ? Math.max(currentAudit.boundsM.w, currentAudit.boundsM.h, currentAudit.boundsM.d)
            : 1.5;
          const boardSpawn = getPrimaryWalkSpawn(currentWalkableZones);
          if (boardSpawn) {
            activeVrmAnchor = null;
            vrmWalkPos.set(...boardSpawn.position);
            vrmWalkYaw = boardSpawn.yawRad;
            vrmStridePhase = 0;
            if (!fpWalkActive) {
              poseVrmScaleAvatar(
                vrmAvatar,
                null,
                currentGroundedAnchors,
                boardSpawn.position,
                nextStatureM,
              );
              vrmAvatar.rotation.set(0, boardSpawn.yawRad, 0);
              const rulerObj = vrmAvatar.getObjectByName('VrmStandingRuler170cm');
              if (rulerObj) rulerObj.visible = false;
            }
            const sample = sampleWalkableFloor(vrmWalkPos.x, vrmWalkPos.z, currentWalkableZones, 0, vrmWalkPos.y);
            const fwdX = Math.sin(boardSpawn.yawRad);
            const fwdZ = Math.cos(boardSpawn.yawRad);
            const rightX = Math.cos(boardSpawn.yawRad);
            const rightZ = -Math.sin(boardSpawn.yawRad);
            if (fpWalkActive) {
              vrmEyeHeightM = sample.floorY + 1.62;
              camGoalPos.set(boardSpawn.position[0], vrmEyeHeightM, boardSpawn.position[2]);
              camGoalTarget.set(
                boardSpawn.position[0] + fwdX * 0.65,
                vrmEyeHeightM - 0.04,
                boardSpawn.position[2] + fwdZ * 0.65,
              );
              lastWalkZoneLabel = boardSpawn.zoneLabel;
              callbacksRef.current.onStatusToast(
                `First-Person Walkthrough (${boardSpawn.zoneLabel}) — WASD / Arrows to walk inside, E to open door, drag to look around`,
              );
            } else {
              vrmEyeHeightM = sample.eyeY - 0.04;
              camGoalPos.set(
                boardSpawn.position[0] - fwdX * 0.78 + rightX * 0.34,
                boardSpawn.position[1] + 1.56,
                boardSpawn.position[2] - fwdZ * 0.78 + rightZ * 0.34,
              );
              camGoalTarget.set(
                boardSpawn.position[0] + fwdX * 1.45,
                boardSpawn.position[1] + 0.24,
                boardSpawn.position[2] + fwdZ * 1.45,
              );
              lastWalkZoneLabel = boardSpawn.zoneLabel;
              callbacksRef.current.onStatusToast(
                `VRM aboard ${boardSpawn.zoneLabel} — use WASD / Arrows to walk inside, or click any green anchor`,
              );
            }
          } else {
            const standPos: [number, number, number] =
              maxExt > 12 ? [5.2, 0, maxExt * 0.34] : [0.95, 0, 0];
            vrmWalkPos.set(...standPos);
            if (fpWalkActive) {
              vrmEyeHeightM = 1.62;
              const fpZ = Math.max(1.4, maxExt * 0.92 + 0.85);
              vrmWalkPos.set(0, 0, fpZ);
              camGoalPos.set(0, 1.62, fpZ);
              camGoalTarget.set(0, 1.56, fpZ - 0.65);
              callbacksRef.current.onStatusToast(
                'First-Person 1.62m Eye-Height Mode — WASD / Arrows to walk around stage, drag to look',
              );
            } else {
              const poseRes = poseVrmScaleAvatar(
                vrmAvatar,
                activeVrmAnchor,
                currentGroundedAnchors,
                standPos,
                nextStatureM,
              );
              vrmEyeHeightM = poseRes.eyeWorldPos[1];
              const walkZ = Math.max(1.75, maxExt > 12 ? maxExt * 0.42 : maxExt * 1.18);
              camGoalPos.set(0.38, vrmEyeHeightM, walkZ);
              camGoalTarget.set(
                0,
                currentAudit ? Math.min(1.25, Math.max(0.55, currentAudit.boundsM.h * 0.55)) : 0.95,
                0,
              );
            }
          }
          if (isSoftwareGl) {
            camera.position.copy(camGoalPos);
            controls.target.copy(camGoalTarget);
            controls.update();
            camTransitionActive = false;
          } else {
            camTransitionActive = true;
          }
        } else if (!walkActive && prevFpWalkMode && currentAudit) {
          frameCameraToAudit(currentAudit, recipeRef.current);
        }
        prevWalkMode = vrmWalkActive;
        prevFpWalkMode = fpWalkActive;
        refreshIsoCageOverlay(nextLookDev);
        refreshCaliperOverlay(
          caliperPointARef.current,
          caliperPointBRef.current,
          nextLookDev.calibrationUnit,
        );
        requestRender(true);
      };

      function refreshIsoCageOverlay(activeLd: LookDevState) {
        if (!studioRig) return;
        if (isoCalibrationGroup) {
          studioRig.contextRoot.remove(isoCalibrationGroup);
          disposeObjectTree(isoCalibrationGroup);
          isoCalibrationGroup = null;
        }
        if (!currentAudit) return;
        const wantCage = Boolean(activeLd.showIsoCalibration);
        const wantGate = Boolean(activeLd.showIsoClearanceGate);
        if (!wantCage && !wantGate) return;

        const customDef =
          recipeRef.current.family === 'custom_asset'
            ? getCustomParametricAsset(recipeRef.current.customAssetId)
            : null;
        const isoReport = evaluateIsoDimensionalAudit({
          recipe: recipeRef.current,
          boundsM: currentAudit.boundsM,
          vrmStatureM: activeLd.vrmStatureM ?? 1.7,
          vrmAnchors: currentGroundedAnchors,
          categoryHint: customDef?.category,
        });

        isoCalibrationGroup = buildIsoDimensionCageGroup({
          boundsM: currentAudit.boundsM,
          unit: activeLd.calibrationUnit ?? 'mm',
          showDimensionCage: wantCage,
          showClearanceGate: wantGate,
          clearanceGate: isoReport.clearanceGate,
          vrmProfile: isoReport.vrmProfile,
          showVrmDatumCallouts: wantCage && vrmAvatar.visible && !activeVrmAnchor,
          vrmStandPos: [vrmAvatar.position.x, vrmAvatar.position.y, vrmAvatar.position.z],
        });
        isoCalibrationGroup.visible = spatialPhase === 'idle';
        studioRig.contextRoot.add(isoCalibrationGroup);
      }

      function refreshCaliperOverlay(
        ptA: CaliperPoint3D | null,
        ptB: CaliperPoint3D | null,
        unit: LookDevState['calibrationUnit'] = 'mm',
      ) {
        if (!studioRig) return;
        if (caliperGizmoGroup) {
          studioRig.contextRoot.remove(caliperGizmoGroup);
          disposeObjectTree(caliperGizmoGroup);
          caliperGizmoGroup = null;
        }
        if (!ptA) return;
        caliperGizmoGroup = buildCaliperGizmoGroup(ptA, ptB, unit ?? 'mm', currentMaxExtent);
        caliperGizmoGroup.visible = spatialPhase === 'idle';
        studioRig.contextRoot.add(caliperGizmoGroup);
      }

      const disposeAttachedChildren = () => {
        while (attachedChildCleanups.length > 0) {
          const fn = attachedChildCleanups.pop();
          try {
            fn?.();
          } catch {
            // Safe cleanup
          }
        }
        while (assemblyChildrenGroup.children.length > 0) {
          const ch = assemblyChildrenGroup.children[0];
          assemblyChildrenGroup.remove(ch);
          disposeObjectTree(ch);
        }
      };

      const syncAttachedChildren = (
        children: AttachedAssemblyChild[],
        playSnapCue = false,
      ) => {
        if (!renderer || !aovManager) return;
        aovManager.restore(assetRoot);
        realityManager?.restore(assetRoot);

        disposeAttachedChildren();

        if (assemblyChildrenGroup.parent !== assetRoot) {
          assetRoot.add(assemblyChildrenGroup);
        }

        const explodeM = recipeRef.current.constructionTiers.explodeM ?? 0;
        const maxAniso = getRendererMaxAnisotropy(renderer);
        let lastSnapWorldPos: THREE.Vector3 | null = null;

        for (const item of children) {
          const baseChildRecipe = item.customRecipe
            ? item.customRecipe
            : getDefaultCustomAssetRecipe(item.childAssetId);
          const childRecipe: ProceduralRecipe = {
            ...baseChildRecipe,
            seed: item.seed,
            geometryParams: {
              ...baseChildRecipe.geometryParams,
              ...(item.placementMode !== 'lot_grid' &&
              (item.childAssetId === 'fish_rod_pole_v1' ||
                item.childAssetId === 'safety_life_vest_v1' ||
                item.childAssetId === 'boat_oar_paddle_v1' ||
                item.childAssetId === 'maker_prusament_spool_v1')
                ? { hideDisplayStand: 1 }
                : {}),
            },
          };

          if (item.placementMode === 'lot_grid') {
            const childMaterials = buildMaterialBundle(
              childRecipe.materialParams,
              childRecipe.seed,
              isSoftwareGl,
              maxAniso,
            );
            const childHandle = generateAssetForRecipe(childRecipe, childMaterials, isSoftwareGl);
            const childWrapper = new THREE.Group();
            childWrapper.name = `LotPlacedWrapper_${item.childAssetId}`;
            childWrapper.add(childHandle.root);
            groundAssetRootWithOffset(childWrapper, 0);
            childWrapper.updateMatrixWorld(true);

            const pos = item.lotPositionM ?? item.positionM;
            const yawRad = ((item.lotYawDeg ?? 0) * Math.PI) / 180;
            const childPivot = new THREE.Group();
            childPivot.name = `LotPlaced_${item.childAssetId}`;
            childPivot.position.set(pos[0], pos[1], pos[2]);
            childPivot.rotation.set(0, yawRad, 0);
            childPivot.userData.lotPlacedMeta = {
              attachmentId: item.attachmentId,
              childAssetId: item.childAssetId,
            };
            childPivot.add(childWrapper);
            assemblyChildrenGroup.add(childPivot);
            assetRoot.updateMatrixWorld(true);
            childHandle.update(0, elapsedTotal, 0, playground.currentWind);
            lastSnapWorldPos = new THREE.Vector3(pos[0], pos[1] + 0.01, pos[2]);

            attachedChildCleanups.push(() => {
              childHandle.dispose();
              childMaterials.dispose();
            });
            continue;
          }

          const hostSocket =
            currentGroundedPartSockets.find((s) => s.id === item.hostSocketId) ??
            currentGroundedPartSockets[0];
          if (!hostSocket) continue;

          const childMaterials = buildMaterialBundle(
            childRecipe.materialParams,
            childRecipe.seed,
            isSoftwareGl,
            maxAniso,
          );
          const childHandle = generateAssetForRecipe(childRecipe, childMaterials, isSoftwareGl);

          const childWrapper = new THREE.Group();
          childWrapper.name = `SnappedWrapper_${item.childAssetId}`;
          childWrapper.add(childHandle.root);
          const childGround = groundAssetRootWithOffset(childWrapper, 0);
          childWrapper.updateMatrixWorld(true);

          const rawChildSockets = resolvePartSockets(
            childRecipe,
            childHandle.partSockets,
            childWrapper,
          );
          const groundedChildSockets = offsetPartSockets(rawChildSockets, childGround);
          const childSocket =
            groundedChildSockets.find((s) => s.id === item.childSocketId) ??
            groundedChildSockets[0];
          if (!childSocket) {
            childHandle.dispose();
            childMaterials.dispose();
            continue;
          }

          const xform = computeAttachedChildTransform(hostSocket, childSocket, explodeM);
          const childPivot = new THREE.Group();
          childPivot.name = `SnappedMate_${item.childAssetId}`;
          childPivot.position.set(xform.position[0], xform.position[1], xform.position[2]);
          childPivot.quaternion.set(
            xform.quaternion[0],
            xform.quaternion[1],
            xform.quaternion[2],
            xform.quaternion[3],
          );
          childPivot.userData.attachedChildMeta = {
            attachmentId: item.attachmentId,
            childAssetId: item.childAssetId,
            hostSocket,
            childSocket,
          };
          childPivot.add(childWrapper);
          assemblyChildrenGroup.add(childPivot);
          assetRoot.updateMatrixWorld(true);
          childHandle.update(0, elapsedTotal, explodeM, playground.currentWind);

          lastSnapWorldPos = new THREE.Vector3(
            hostSocket.position[0],
            hostSocket.position[1],
            hostSocket.position[2],
          );

          attachedChildCleanups.push(() => {
            childHandle.dispose();
            childMaterials.dispose();
          });
        }

        assetRoot.updateMatrixWorld(true);
        assetCutawayBounds.setFromObject(assetRoot);
        hasCutawayBounds = !assetCutawayBounds.isEmpty();

        const lotSize = hasCutawayBounds ? assetCutawayBounds.getSize(cutawaySizeScratch) : null;
        const effectiveStageExtent = lotSize
          ? Math.max(currentMaxExtent, lotSize.x, lotSize.y, lotSize.z)
          : currentMaxExtent;
        if (studioRig) {
          studioRig.fitToAssetBounds(effectiveStageExtent, scene);
        }

        if (realityManager && studioRig) {
          realityManager.apply(
            lookDevRef.current.spatialReality ?? 'studio',
            lookDevRef.current.spatialEnclosure ?? 'none',
            assetRoot,
            scene,
            studioRig,
            renderer,
            renderer.domElement,
            {
              aovBeautyActive:
                lookDevRef.current.aovMode === 'beauty' || lookDevRef.current.aovMode === 'colliders',
              spatialBubbleHidden: spatialPhase !== 'idle',
              maxAssetExtent: effectiveStageExtent,
            },
          );
        }
        aovManager.apply(assetRoot, lookDevRef.current.aovMode);
        applySimVisualFxToObject(assetRoot, simVisualFxRef.current);
        applyCutawayPlane(lookDevRef.current);

        if (playSnapCue && lastSnapWorldPos) {
          rippleMat.color.setHex(0x34d399);
          rippleMesh.position.copy(lastSnapWorldPos);
          rippleMesh.lookAt(lastSnapWorldPos.clone().add(new THREE.Vector3(0, 1, 0)));
          rippleAge = 0;
          foleySynth.triggerImpact(2.6, 2.2, recipeRef.current.audioParams);
        }

        requestRender(true);
      };

      const applySimVisualFx = (fx: SimVisualEffectsState | null) => {
        if (!aovManager) return;
        const aovBeauty =
          lookDevRef.current.aovMode === 'beauty' || lookDevRef.current.aovMode === 'colliders';
        if (aovBeauty) {
          applySimVisualFxToObject(assetRoot, fx);
          requestRender(true);
        }
      };

      const syncExplodeOnly = (explodeM: number) => {
        if (!currentAsset) return;
        currentAsset.update(0.05, elapsedTotal, explodeM, playground.currentWind);
        // Smoothly pull snapped multi-asset child meshes apart coaxially along their mechanical socket axis!
        for (const childPivot of assemblyChildrenGroup.children) {
          const meta = childPivot.userData?.attachedChildMeta as
            | { hostSocket: PartSocket; childSocket: PartSocket }
            | undefined;
          if (!meta) continue;
          const xform = computeAttachedChildTransform(meta.hostSocket, meta.childSocket, explodeM);
          childPivot.position.set(xform.position[0], xform.position[1], xform.position[2]);
          childPivot.quaternion.set(
            xform.quaternion[0],
            xform.quaternion[1],
            xform.quaternion[2],
            xform.quaternion[3],
          );
        }
        if (recipeRef.current.customAssetId === 'pcb_board_maker_v1' && currentAudit) {
          const assetKey = `${recipeRef.current.family}:${recipeRef.current.customAssetId ?? ''}`;
          const isPcbExploded = explodeM > 0.01 ? 1 : 0;
          const nextFrameKey = `${assetKey}:form_${Math.round(recipeRef.current.geometryParams.formFactor ?? 0)}:exp_${isPcbExploded}`;
          if (nextFrameKey !== lastCameraFrameKey) {
            lastCameraFrameKey = nextFrameKey;
            frameCameraToAudit(currentAudit, {
              ...recipeRef.current,
              constructionTiers: { ...recipeRef.current.constructionTiers, explodeM },
            });
          }
        }
        syncInteractiveOverlay(true);
        requestRender(true);
      };

      controllerRef.current = {
        rebuildAsset,
        applyLookDev,
        syncExplodeOnly,
        syncAttachedChildren,
        applySimVisualFx,
        syncCaliperOverlay: (ptA, ptB, unit) => {
          refreshCaliperOverlay(ptA, ptB, unit);
          requestRender(true);
        },
        requestRender,
      };

      // Wire pointer interactions for 270° CAD dial dragging, Spatial Bubble drag-to-place, wheel fine-tuning & Raycast Poke
      const domEl = renderer.domElement;

      const updateNdc = (e: PointerEvent | WheelEvent | MouseEvent) => {
        const rect = domEl.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      };

      const emitSpatialStatus = () => {
        callbacksRef.current.onSpatialStatusChange?.({
          phase: spatialPhase,
          positionM: spatialLastPose.positionM,
          yawDeg: spatialLastPose.yawDeg,
          surfaceLabel: spatialLastPose.surfaceLabel,
          placedCount: placedBubbleAssetsGroup.children.length,
        });
      };

      const getCurrentInteractionContract = (): ElysiumInteractionContract => {
        const r = recipeRef.current;
        const cat =
          r.family === 'custom_asset' && r.customAssetId
            ? getCustomParametricAsset(r.customAssetId)?.category
            : undefined;
        return getElysiumInteractionContract(r, undefined, cat, currentGroundedAnchors);
      };

      const updateSpatialRingScale = () => {
        const w = currentAudit?.boundsM.w ?? 0.5;
        const d = currentAudit?.boundsM.d ?? 0.5;
        const ringRadius = THREE.MathUtils.clamp(Math.max(w, d) * 0.64, 0.16, Math.max(2.8, currentMaxExtent * 0.72));
        placementRingGroup.scale.set(ringRadius, 1, ringRadius);
      };

      const applySpatialPoseToObject = (pose: SpatialPlacementPose) => {
        spatialLastPose = pose;
        physicsPivot.position.set(pose.positionM[0], pose.positionM[1], pose.positionM[2]);
        physicsPivot.rotation.set(0, pose.rotationYawRad, 0);
        placementRingGroup.position.set(
          pose.positionM[0],
          pose.positionM[1] + 0.004,
          pose.positionM[2],
        );
        placementRingGroup.rotation.set(0, pose.rotationYawRad, 0);
      };

      const raycastSpatialTarget = (e: PointerEvent): { x: number; z: number } | null => {
        updateNdc(e);
        raycaster.setFromCamera(pointerNdc, camera);
        const contract = spatialActiveContract ?? getCurrentInteractionContract();
        const tbl = DEFAULT_BUBBLE_TABLE_SURFACE;
        if (
          !isEmbeddedHostRef.current &&
          currentSpatialBubbleScale <= 1.25 &&
          contract.allowedSurfaces.includes('tabletop') &&
          raycaster.ray.intersectPlane(spatialTablePlane, spatialTableHitScratch)
        ) {
          const tx = spatialTableHitScratch.x;
          const tz = spatialTableHitScratch.z;
          if (Math.abs(tx - tbl.centerX) <= tbl.halfW && Math.abs(tz - tbl.centerZ) <= tbl.halfD) {
            return { x: tx, z: tz };
          }
        }
        if (raycaster.ray.intersectPlane(spatialGroundPlane, spatialHitScratch)) {
          return { x: spatialHitScratch.x, z: spatialHitScratch.z };
        }
        return null;
      };

      const beginSpatialDrag = (e: PointerEvent) => {
        if (!studioRig) return;
        spatialPhase = 'dragging';
        spatialDragCandidate = false;
        spatialDragPointerId = e.pointerId;
        spatialActiveContract = getCurrentInteractionContract();
        if (controls) controls.enabled = false;
        camTransitionActive = false;
        playground.reset(physicsPivot);
        assetRoot.visible = true;

        // Dissolve Forge studio backdrop & editor overlays cleanly so ONLY the 3D object + subtle placement cue remain
        studioRig.setStudioBackdropVisible(false, scene, lookDevRef.current.cyclorama);
        vrmAvatar.visible = false;
        selectedPartHelper.visible = false;
        if (colliderWireGroup) colliderWireGroup.visible = false;
        if (vrmAnchorsGroup) vrmAnchorsGroup.visible = false;
        if (partSocketsGroup) partSocketsGroup.visible = false;
        if (isoCalibrationGroup) isoCalibrationGroup.visible = false;
        if (caliperGizmoGroup) caliperGizmoGroup.visible = false;

        updateSpatialRingScale();
        placementRingGroup.visible = true;
        spatialBubbleStageGroup.visible = !isEmbeddedHostRef.current;
        placedBubbleAssetsGroup.visible = !isEmbeddedHostRef.current;

        // Compute grab offset so the object moves smoothly under the cursor without jumping
        const hitPt = raycastSpatialTarget(e);
        if (hitPt) {
          spatialGrabOffsetX = physicsPivot.position.x - hitPt.x;
          spatialGrabOffsetZ = physicsPivot.position.z - hitPt.z;
        } else {
          spatialGrabOffsetX = 0;
          spatialGrabOffsetZ = 0;
        }

        const bubbleMaxRadius = isEmbeddedHostRef.current ? 10 * currentSpatialBubbleScale : 4.4 * currentSpatialBubbleScale;
        const activeTable = isEmbeddedHostRef.current || currentSpatialBubbleScale > 1.25 ? null : DEFAULT_BUBBLE_TABLE_SURFACE;
        const initialPose = computeSpatialPlacementPose(
          physicsPivot.position.x,
          physicsPivot.position.z,
          spatialYawRad,
          spatialActiveContract,
          bubbleMaxRadius,
          activeTable,
        );
        applySpatialPoseToObject(initialPose);

        try {
          domEl.setPointerCapture(e.pointerId);
        } catch {
          // Pointer capture may fail for synthetic events
        }
        emitSpatialStatus();
        requestRender();
      };

      const exitSpatialBubble = () => {
        if (!studioRig) return;
        spatialPhase = 'idle';
        spatialDragCandidate = false;
        spatialDragPointerId = null;
        spatialYawRad = 0;
        if (controls) controls.enabled = true;

        playground.reset(physicsPivot);
        physicsPivot.position.set(0, 0, 0);
        physicsPivot.rotation.set(0, 0, 0);
        assetRoot.visible = true;

        placementRingGroup.visible = false;
        spatialBubbleStageGroup.visible = false;
        placedBubbleAssetsGroup.visible = false;

        // Restore Forge studio backdrop and editor overlays cleanly
        studioRig.setStudioBackdropVisible(true, scene, lookDevRef.current.cyclorama);
        const ld = lookDevRef.current;
        const walkActive = Boolean(ld.vrmWalkMode);
        vrmAvatar.visible = ld.showVrmAvatar || walkActive || Boolean(ld.showAedPadsOnVrm);
        if (colliderWireGroup) {
          colliderWireGroup.visible = ld.showColliders || ld.aovMode === 'colliders';
        }
        if (vrmAnchorsGroup) {
          vrmAnchorsGroup.visible = ld.showVrmAnchors || walkActive;
        }
        if (partSocketsGroup) {
          partSocketsGroup.visible = Boolean(ld.showPartSockets);
        }
        if (isoCalibrationGroup) {
          isoCalibrationGroup.visible = true;
        }
        if (caliperGizmoGroup) {
          caliperGizmoGroup.visible = true;
        }

        spatialLastPose = {
          positionM: [0, 0, 0],
          rotationYawRad: 0,
          yawDeg: 0,
          surfaceKind: 'floor',
          surfaceLabel: 'Spatial Bubble Floor',
        };
        emitSpatialStatus();
        requestRender();
      };

      const armPlaceAnother = () => {
        if (!studioRig) return;
        spatialPhase = 'ready_in_bubble';
        spatialDragCandidate = false;
        spatialYawRad = 0;
        if (controls) controls.enabled = true;
        physicsPivot.position.set(0, 0, 0);
        physicsPivot.rotation.set(0, 0, 0);
        assetRoot.visible = true;
        placementRingGroup.visible = false;
        spatialBubbleStageGroup.visible = !isEmbeddedHostRef.current;
        placedBubbleAssetsGroup.visible = !isEmbeddedHostRef.current;
        studioRig.setStudioBackdropVisible(false, scene, lookDevRef.current.cyclorama);
        emitSpatialStatus();
        requestRender();
      };

      const clearSpatialBubble = () => {
        while (placedBubbleAssetsGroup.children.length > 0) {
          const child = placedBubbleAssetsGroup.children[0];
          placedBubbleAssetsGroup.remove(child);
          disposeObjectTree(child);
        }
        emitSpatialStatus();
        requestRender();
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        updateNdc(e);
        raycaster.setFromCamera(pointerNdc, camera);

        // Priority 0: Spatial Bubble Drag-to-Place (when armed OR Shift+Drag directly on the 3D object)
        const wantsSpatial =
          (spatialPlaceArmedRef.current && spatialPhase !== 'placed') ||
          (e.shiftKey && spatialPhase === 'idle');
        if (wantsSpatial) {
          const assetHits = raycaster
            .intersectObject(assetRoot, true)
            .filter((h) => !h.object.userData.isDialProxy && !h.object.userData.isHitProxy);
          if (assetHits.length > 0 || spatialPlaceArmedRef.current) {
            pointerDownActive = false;
            pointerDownX = e.clientX;
            pointerDownY = e.clientY;
            if (spatialPlaceArmedRef.current) {
              beginSpatialDrag(e);
              e.stopPropagation();
              return;
            }
            spatialDragCandidate = true;
            return;
          }
        }

        // Priority 1: Check 270° CAD Valve Dial invisible hit-collider (drag-dial starts immediately)
        const dial = currentAsset?.interactiveDial;
        if (dial) {
          const hits = raycaster.intersectObject(dial.hitCollider, false);
          if (hits.length > 0) {
            isDraggingDial = true;
            pointerDownActive = false;
            dialStartX = e.clientX;
            dialStartAngle = dial.getAngleDeg();
            if (controls) controls.enabled = false;
            domEl.setPointerCapture(e.pointerId);
            e.stopPropagation();
            return;
          }
        }

        pointerDownActive = true;
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
      };

      const onPointerMove = (e: PointerEvent) => {
        if (spatialDragCandidate && spatialPhase !== 'dragging') {
          const travel = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
          if (travel >= 5) {
            beginSpatialDrag(e);
          }
        }

        if (spatialPhase === 'dragging') {
          const hitPt = raycastSpatialTarget(e);
          if (hitPt) {
            const contract = spatialActiveContract ?? getCurrentInteractionContract();
            // When directly hovering the elevated workbench tabletop, follow cursor directly without floor offset
            const tbl = DEFAULT_BUBBLE_TABLE_SURFACE;
            const onTableDirectly =
              !isEmbeddedHostRef.current &&
              currentSpatialBubbleScale <= 1.25 &&
              contract.allowedSurfaces.includes('tabletop') &&
              Math.abs(hitPt.x - tbl.centerX) <= tbl.halfW &&
              Math.abs(hitPt.z - tbl.centerZ) <= tbl.halfD;

            const targetX = onTableDirectly ? hitPt.x : hitPt.x + spatialGrabOffsetX;
            const targetZ = onTableDirectly ? hitPt.z : hitPt.z + spatialGrabOffsetZ;
            const bubbleMaxRadius = isEmbeddedHostRef.current ? 10 * currentSpatialBubbleScale : 4.4 * currentSpatialBubbleScale;
            const activeTable = isEmbeddedHostRef.current || currentSpatialBubbleScale > 1.25 ? null : DEFAULT_BUBBLE_TABLE_SURFACE;
            const pose = computeSpatialPlacementPose(
              targetX,
              targetZ,
              spatialYawRad,
              contract,
              bubbleMaxRadius,
              activeTable,
            );
            applySpatialPoseToObject(pose);
            emitSpatialStatus();
            requestRender();
          }
          return;
        }

        if (!isDraggingDial) return;
        const dial = currentAsset?.interactiveDial;
        if (!dial) return;
        const deltaX = e.clientX - dialStartX;
        const nextAngle = THREE.MathUtils.clamp(Math.round(dialStartAngle + deltaX * 1.15), -135, 135);
        dial.setAngleDeg(nextAngle);
        callbacksRef.current.onDialAngleChange(nextAngle);
        requestRender();
      };

      const onPointerUp = (e: PointerEvent) => {
        if (spatialDragCandidate) {
          spatialDragCandidate = false;
        }

        if (spatialPhase === 'dragging') {
          if (spatialDragPointerId !== null && domEl.hasPointerCapture(spatialDragPointerId)) {
            domEl.releasePointerCapture(spatialDragPointerId);
          }
          spatialDragPointerId = null;
          if (controls) controls.enabled = true;

          const contract = spatialActiveContract ?? getCurrentInteractionContract();
          const committedPose: SpatialPlacementPose = { ...spatialLastPose };

          // Snapshot placed asset cleanly into the Spatial Bubble scene
          const placedCopy = clonePlacedAssetSnapshot(assetRoot);
          placedCopy.position.set(
            committedPose.positionM[0],
            committedPose.positionM[1],
            committedPose.positionM[2],
          );
          placedCopy.rotation.set(0, committedPose.rotationYawRad, 0);
          placedBubbleAssetsGroup.add(placedCopy);
          placedBubbleAssetsGroup.visible = !isEmbeddedHostRef.current;

          // Hide active editing assetRoot so only the placed copy sits cleanly in the Spatial Bubble
          assetRoot.visible = false;
          placementRingGroup.visible = false;
          spatialPhase = 'placed';

          foleySynth.triggerImpact(
            2.4,
            recipeRef.current.physicsParams.massKg,
            recipeRef.current.audioParams,
          );

          emitSpatialStatus();
          callbacksRef.current.onSpatialPlaceCommit?.(committedPose, contract);
          requestRender();
          return;
        }

        if (isDraggingDial) {
          isDraggingDial = false;
          if (controls) controls.enabled = true;
          if (domEl.hasPointerCapture(e.pointerId)) {
            domEl.releasePointerCapture(e.pointerId);
          }
          return;
        }

        if (e.button !== 0 || !pointerDownActive) return;
        pointerDownActive = false;

        // Discriminate clean 3D click (<= 6px travel) from OrbitControls camera drag
        const travelPx = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
        if (travelPx > 6) return;

        updateNdc(e);
        raycaster.setFromCamera(pointerNdc, camera);

        // Priority 0.5: Armed 3D Two-Point Laser Caliper Pick (measures exact 3D coordinates on asset, robotic chassis, sockets, or VRM avatar)
        if (caliperArmedRef.current && callbacksRef.current.onCaliperPointPick) {
          // 1. Check visible VRM anchor gizmos for exact snap-to-anchor datum measurement
          if (vrmAnchorsGroup && vrmAnchorsGroup.visible) {
            const anchorHits = raycaster.intersectObject(vrmAnchorsGroup, true);
            for (const ah of anchorHits) {
              let cur: THREE.Object3D | null = ah.object;
              while (cur && cur !== vrmAnchorsGroup) {
                if (cur.userData?.vrmAnchorData) {
                  const anc = cur.userData.vrmAnchorData as VrmAnchor;
                  rippleMat.color.setHex(0x22d3ee);
                  rippleMesh.position.set(anc.position[0], anc.position[1], anc.position[2]);
                  rippleMesh.lookAt(anc.position[0], anc.position[1] + 1, anc.position[2]);
                  rippleAge = 0;
                  callbacksRef.current.onCaliperPointPick({
                    positionM: [
                      Number(anc.position[0].toFixed(4)),
                      Number(anc.position[1].toFixed(4)),
                      Number(anc.position[2].toFixed(4)),
                    ],
                    label: anc.label ?? anc.id,
                    source: 'vrm_anchor',
                  });
                  requestRender(true);
                  return;
                }
                cur = cur.parent;
              }
            }
          }

          // 2. Check VRM avatar surface & Asset 3D surface meshes
          const caliperTargets: THREE.Object3D[] = [];
          if (assetRoot.visible) caliperTargets.push(assetRoot);
          if (vrmAvatar.visible) caliperTargets.push(vrmAvatar);

          const surfaceHits = raycaster
            .intersectObjects(caliperTargets, true)
            .filter(
              (h) =>
                !h.object.userData.isDialProxy &&
                !h.object.userData.isHitProxy &&
                h.object.name !== 'VrmStandingRuler170cm',
            );

          if (surfaceHits.length > 0) {
            const hit = surfaceHits[0];
            if (hit.face) {
              hitNormalScratch
                .copy(hit.face.normal)
                .transformDirection(hit.object.matrixWorld)
                .normalize();
            } else {
              hitNormalScratch.set(0, 1, 0);
            }
            rippleMat.color.setHex(0x22d3ee);
            rippleMesh.position.copy(hit.point).addScaledVector(hitNormalScratch, 0.01);
            hitLookScratch.copy(hit.point).add(hitNormalScratch);
            rippleMesh.lookAt(hitLookScratch);
            rippleAge = 0;

            let onAvatar = false;
            let cur: THREE.Object3D | null = hit.object;
            while (cur) {
              if (cur === vrmAvatar) {
                onAvatar = true;
                break;
              }
              cur = cur.parent;
            }

            const label = onAvatar
              ? `VRM Avatar (y=${(hit.point.y * 1000).toFixed(0)}mm)`
              : resolveClickedPartMetadata(hit.object, assetRoot, recipeRef.current).metadata.label;

            callbacksRef.current.onCaliperPointPick({
              positionM: [
                Number(hit.point.x.toFixed(4)),
                Number(hit.point.y.toFixed(4)),
                Number(hit.point.z.toFixed(4)),
              ],
              label,
              source: onAvatar ? 'vrm_avatar' : 'surface',
            });
            requestRender(true);
            return;
          }

          // 3. Fallback: intersect y = 0 studio floor datum plane so floor-to-crown measurements always work cleanly
          if (raycaster.ray.intersectPlane(spatialGroundPlane, spatialHitScratch)) {
            rippleMat.color.setHex(0x22d3ee);
            rippleMesh.position.set(spatialHitScratch.x, 0.005, spatialHitScratch.z);
            rippleMesh.lookAt(spatialHitScratch.x, 1, spatialHitScratch.z);
            rippleAge = 0;
            callbacksRef.current.onCaliperPointPick({
              positionM: [
                Number(spatialHitScratch.x.toFixed(4)),
                0,
                Number(spatialHitScratch.z.toFixed(4)),
              ],
              label: 'Studio Floor Datum (y=0)',
              source: 'surface',
            });
            requestRender(true);
            return;
          }
        }

        // Priority 0.7: Armed 0.50m Lot-Grid Multi-Item Floor Placement
        if (lotPlaceArmedRef.current && callbacksRef.current.onLotGridPlace) {
          if (raycaster.ray.intersectPlane(spatialGroundPlane, spatialHitScratch)) {
            const gx = Number((Math.round(spatialHitScratch.x * 2) / 2).toFixed(2));
            const gz = Number((Math.round(spatialHitScratch.z * 2) / 2).toFixed(2));
            rippleMat.color.setHex(0x10b981);
            rippleMesh.position.set(gx, 0.008, gz);
            rippleMesh.lookAt(gx, 1, gz);
            rippleAge = 0;
            callbacksRef.current.onLotGridPlace([gx, 0, gz]);
            requestRender(true);
            return;
          }
        }

        // Priority 0.8: Clickable 3D Mechanical Part-to-Part Snap Socket Gizmos
        if (partSocketsGroup && partSocketsGroup.visible && callbacksRef.current.onPartSocketClick) {
          const sockHits = raycaster.intersectObject(partSocketsGroup, true);
          let clickedSocket: PartSocket | null = null;
          for (const sh of sockHits) {
            let cur: THREE.Object3D | null = sh.object;
            while (cur && cur !== partSocketsGroup) {
              if (cur.userData?.partSocketData) {
                clickedSocket = cur.userData.partSocketData as PartSocket;
                break;
              }
              cur = cur.parent;
            }
            if (clickedSocket) break;
          }
          if (clickedSocket) {
            rippleMat.color.setHex(0x10b981);
            rippleMesh.position.set(
              clickedSocket.position[0],
              clickedSocket.position[1],
              clickedSocket.position[2],
            );
            rippleMesh.lookAt(
              clickedSocket.position[0],
              clickedSocket.position[1] + 1,
              clickedSocket.position[2],
            );
            rippleAge = 0;
            callbacksRef.current.onPartSocketClick(clickedSocket);
            requestRender(true);
            return;
          }
        }

        // Priority A: Clickable 3D VRM Seat / Hand-Grip Anchor Sockets
        if (vrmAnchorsGroup && vrmAnchorsGroup.visible) {
          const anchorHits = raycaster.intersectObject(vrmAnchorsGroup, true);
          let clickedAnchor: VrmAnchor | null = null;
          for (const ah of anchorHits) {
            let cur: THREE.Object3D | null = ah.object;
            while (cur && cur !== vrmAnchorsGroup) {
              if (cur.userData?.vrmAnchorData) {
                clickedAnchor = cur.userData.vrmAnchorData as VrmAnchor;
                break;
              }
              cur = cur.parent;
            }
            if (clickedAnchor) break;
          }
          if (clickedAnchor) {
            const maxExt = currentAudit
              ? Math.max(currentAudit.boundsM.w, currentAudit.boundsM.h, currentAudit.boundsM.d)
              : 1.5;
            const standPos: [number, number, number] =
              maxExt > 12 ? [5.2, 0, maxExt * 0.34] : [0.95, 0, 0];
            activeVrmAnchor = activeVrmAnchor?.id === clickedAnchor.id ? null : clickedAnchor;
            const poseRes = poseVrmScaleAvatar(
              vrmAvatar,
              activeVrmAnchor,
              currentGroundedAnchors,
              standPos,
              lookDevRef.current.vrmStatureM ?? 1.7,
            );
            vrmAvatar.visible = true;
            vrmEyeHeightM = poseRes.eyeWorldPos[1];
            if (poseRes.posture === 'standing' && activeVrmAnchor) {
              vrmWalkPos.set(
                activeVrmAnchor.position[0],
                activeVrmAnchor.position[1],
                activeVrmAnchor.position[2],
              );
              const sample = sampleWalkableFloor(
                vrmWalkPos.x,
                vrmWalkPos.z,
                currentWalkableZones,
                activeVrmAnchor.position[1],
                vrmWalkPos.y,
              );
              if (sample.crouch01 > 0.02) {
                animateVrmWalkStride(vrmAvatar, 0, 0, sample.crouch01);
              }
              vrmEyeHeightM = sample.eyeY + 0.08;
            }
            if (lookDevRef.current.vrmWalkMode && controls && activeVrmAnchor) {
              if (poseRes.posture === 'seated') {
                camGoalPos.set(
                  poseRes.eyeWorldPos[0] - 0.52,
                  poseRes.eyeWorldPos[1] + 0.16,
                  poseRes.eyeWorldPos[2] - 0.85,
                );
                camGoalTarget.set(
                  activeVrmAnchor.position[0],
                  activeVrmAnchor.position[1] + 0.32,
                  activeVrmAnchor.position[2],
                );
                if (isSoftwareGl) {
                  camera.position.copy(camGoalPos);
                  controls.target.copy(camGoalTarget);
                  controls.update();
                } else {
                  camTransitionActive = true;
                }
              } else if (poseRes.posture === 'standing') {
                const yaw = activeVrmAnchor.rotationEuler[1] ?? 0;
                const fx = Math.sin(yaw);
                const fz = Math.cos(yaw);
                camGoalPos.set(
                  activeVrmAnchor.position[0] - fx * 0.95,
                  vrmEyeHeightM + 0.12,
                  activeVrmAnchor.position[2] - fz * 0.95,
                );
                camGoalTarget.set(
                  activeVrmAnchor.position[0] + fx * 1.15,
                  activeVrmAnchor.position[1] + 0.68,
                  activeVrmAnchor.position[2] + fz * 1.15,
                );
                if (isSoftwareGl) {
                  camera.position.copy(camGoalPos);
                  controls.target.copy(camGoalTarget);
                  controls.update();
                } else {
                  camTransitionActive = true;
                }
              }
            }
            callbacksRef.current.onStatusToast(poseRes.summary);
            requestRender();
            return;
          }
        }

        // Priority B: Clickable Educational AED Pad Placement Markers on the 1.70m VRM Reference Figure
        if (vrmAvatar.visible) {
          const avatarHits = raycaster.intersectObject(vrmAvatar, true);
          for (const vh of avatarHits) {
            let cur: THREE.Object3D | null = vh.object;
            while (cur && cur !== vrmAvatar) {
              const padMeta = cur.userData?.interactivePart as InteractivePartMetadata | undefined;
              if (padMeta) {
                selectedPartBox.setFromObject(cur);
                selectedPartHelper.visible = !selectedPartBox.isEmpty();
                const dims = padMeta.dimensionsCm ?? measurePartDimensionsCm(cur);
                const { triangles } = countObjectTriangles(cur);
                callbacksRef.current.onInspectPart?.({
                  ...padMeta,
                  dimensionsCm: dims,
                  triangleCount: triangles,
                });
                requestRender();
                return;
              }
              cur = cur.parent;
            }
          }
        }

        // Priority C: Asset 3D Sub-Part Raycast (Kinematic Joint Actuation + Floating Teaching Callout + Poke)
        if (!assetRoot.visible) return;
        const hits = raycaster
          .intersectObject(assetRoot, true)
          .filter((h) => !h.object.userData.isDialProxy && !h.object.userData.isHitProxy);

        if (hits.length === 0) return;
        const hit = hits[0];
        if (hit.face) {
          hitNormalScratch.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
        } else {
          hitNormalScratch.set(0, 1, 0);
        }
        rippleMesh.position.copy(hit.point).addScaledVector(hitNormalScratch, 0.012);
        hitLookScratch.copy(hit.point).add(hitNormalScratch);
        rippleMesh.lookAt(hitLookScratch);
        rippleAge = 0;

        let bridgeHandled = false;
        const bridge = currentAsset?.interactiveBridge;
        if (bridge?.handlePointerHit) {
          const res = bridge.handlePointerHit(hit);
          if (res?.handled) {
            bridgeHandled = true;
            if (res.toast) callbacksRef.current.onStatusToast(res.toast);
          }
        }

        // Always resolve sub-part engineering & procedural teaching callout metadata
        const resolved = resolveClickedPartMetadata(hit.object, assetRoot, recipeRef.current);
        selectedPartBox.setFromObject(resolved.targetObject);
        selectedPartHelper.visible = !selectedPartBox.isEmpty();
        callbacksRef.current.onInspectPart?.(resolved.metadata);

        if (!bridgeHandled && resolved.metadata.joint?.dispatchActionId) {
          callbacksRef.current.onTriggerInteractiveAction?.(resolved.metadata.joint.dispatchActionId);
        } else if (!bridgeHandled && pokeModeRef.current) {
          playground.triggerPoke(
            hit.point,
            hitNormalScratch,
            recipeRef.current.physicsParams,
            recipeRef.current.audioParams,
            {
              onImpact: (vel, mass, audio) => foleySynth.triggerImpact(vel, mass, audio),
              onAssetSpecialImpulse: (type, pt, force) => currentAsset?.applyImpulse?.(type, pt, force),
            },
          );
        }

        syncInteractiveOverlay(true);
        requestRender();
      };

      const onWheel = (e: WheelEvent) => {
        if (spatialPhase === 'dragging') {
          e.preventDefault();
          e.stopPropagation();
          const step = e.deltaY > 0 ? -Math.PI / 12 : Math.PI / 12;
          spatialYawRad += step;
          const contract = spatialActiveContract ?? getCurrentInteractionContract();
          const pose = computeSpatialPlacementPose(
            spatialLastPose.positionM[0],
            spatialLastPose.positionM[2],
            spatialYawRad,
            contract,
            isEmbeddedHostRef.current ? 10 : 4.4,
            isEmbeddedHostRef.current ? null : DEFAULT_BUBBLE_TABLE_SURFACE,
          );
          applySpatialPoseToObject(pose);
          emitSpatialStatus();
          requestRender();
          return;
        }

        const dial = currentAsset?.interactiveDial;
        if (!dial) return;
        updateNdc(e);
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.intersectObject(dial.hitCollider, false).length > 0) {
          e.preventDefault();
          e.stopPropagation();
          const step = e.deltaY > 0 ? -4 : 4;
          const nextAngle = THREE.MathUtils.clamp(Math.round(dial.getAngleDeg() + step), -135, 135);
          dial.setAngleDeg(nextAngle);
          callbacksRef.current.onDialAngleChange(nextAngle);
          requestRender();
        }
      };

      const onDblClick = (e: MouseEvent) => {
        const dial = currentAsset?.interactiveDial;
        if (!dial) return;
        updateNdc(e);
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.intersectObject(dial.hitCollider, false).length > 0) {
          dial.setAngleDeg(0);
          callbacksRef.current.onDialAngleChange(0);
          callbacksRef.current.onStatusToast('Valve dial reset to 0°');
          requestRender();
        }
      };

      const setWalkKeyState = (code: string, pressed: boolean): boolean => {
        if (code === 'KeyW' || code === 'ArrowUp') {
          walkKeys.forward = pressed;
          return true;
        }
        if (code === 'KeyS' || code === 'ArrowDown') {
          walkKeys.backward = pressed;
          return true;
        }
        if (code === 'KeyA' || code === 'ArrowLeft') {
          walkKeys.left = pressed;
          return true;
        }
        if (code === 'KeyD' || code === 'ArrowRight') {
          walkKeys.right = pressed;
          return true;
        }
        return false;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (spatialPhase === 'dragging') {
          if (e.code === 'KeyR' || e.code === 'KeyE') {
            e.preventDefault();
            spatialYawRad += Math.PI / 12;
            const contract = spatialActiveContract ?? getCurrentInteractionContract();
            const pose = computeSpatialPlacementPose(
              spatialLastPose.positionM[0],
              spatialLastPose.positionM[2],
              spatialYawRad,
              contract,
              isEmbeddedHostRef.current ? 10 : 4.4,
              isEmbeddedHostRef.current ? null : DEFAULT_BUBBLE_TABLE_SURFACE,
            );
            applySpatialPoseToObject(pose);
            emitSpatialStatus();
            requestRender();
            return;
          }
          if (e.code === 'KeyQ') {
            e.preventDefault();
            spatialYawRad -= Math.PI / 12;
            const contract = spatialActiveContract ?? getCurrentInteractionContract();
            const pose = computeSpatialPlacementPose(
              spatialLastPose.positionM[0],
              spatialLastPose.positionM[2],
              spatialYawRad,
              contract,
              isEmbeddedHostRef.current ? 10 : 4.4,
              isEmbeddedHostRef.current ? null : DEFAULT_BUBBLE_TABLE_SURFACE,
            );
            applySpatialPoseToObject(pose);
            emitSpatialStatus();
            requestRender();
            return;
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            exitSpatialBubble();
            return;
          }
        }

        if (
          (lookDevRef.current.vrmWalkMode || lookDevRef.current.firstPersonWalkMode) &&
          setWalkKeyState(e.code, true)
        ) {
          requestRender();
          return;
        }

        const bridge = currentAsset?.interactiveBridge;
        if (!bridge?.handleKeyDown) return;
        const res = bridge.handleKeyDown(e.key);
        if (res?.handled) {
          e.preventDefault();
          syncInteractiveOverlay(true);
          if (res.toast) callbacksRef.current.onStatusToast(res.toast);
          requestRender();
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        setWalkKeyState(e.code, false);
      };

      domEl.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      domEl.addEventListener('wheel', onWheel, { passive: false });
      domEl.addEventListener('dblclick', onDblClick);

      // Viewport-aware damped framing for mounted `.fmu` digital twins alongside the right Co-Sim Inspector drawer
      const frameMountedFmuCamera = (w: number, h: number, d: number, immediate = false) => {
        if (!controls) return;
        const cw = Math.max(320, container.clientWidth || window.innerWidth || 1440);
        const ch = Math.max(240, container.clientHeight || window.innerHeight || 900);
        const drawerReservePx = cw >= 720 ? Math.min(484, cw * 0.44) : 0;
        const availHorizFrac = Math.max(0.42, (cw - drawerReservePx) / cw);
        const availVertFrac = Math.max(0.55, (ch - 118) / ch);

        const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
        const tanHalfY = Math.max(0.18, Math.tan(halfFovRad));
        const tanHalfX = Math.max(0.22, camera.aspect * tanHalfY);

        const turntableSpan = THREE.MathUtils.clamp(Math.max(w, d) * 0.76, 0.3, 6.0) * 2.02;
        const halfHeightSpan = Math.max(0.22, h * 0.61);
        const halfWidthSpan = Math.max(0.24, Math.max(turntableSpan * 0.5, Math.hypot(w, d) * 0.58));

        const distForHeight = halfHeightSpan / (availVertFrac * tanHalfY * 0.85);
        const distForWidth = halfWidthSpan / (availHorizFrac * tanHalfX * 0.85);
        const diagRadius = Math.max(0.2, Math.hypot(w, h, d) * 0.5);
        const dist = THREE.MathUtils.clamp(
          Math.max(distForHeight, distForWidth, diagRadius * 2.85),
          0.85,
          Math.max(16.0, diagRadius * 4.5),
        );

        const targetNear = Math.max(w, h, d) > 12 ? 0.25 : 0.04;
        const targetFar = Math.max(360, dist * 9.0);
        if (camera.near !== targetNear || camera.far !== targetFar) {
          camera.near = targetNear;
          camera.far = targetFar;
          camera.updateProjectionMatrix();
        }

        controls.minDistance = 0.22;
        controls.maxDistance = Math.max(14.0, dist * 3.2);
        controls.maxPolarAngle = Math.PI * 0.495;

        // Unit viewing offset uEye = (0.54, 0.30, 0.786) (||uEye|| ~= 1.0) & exact orthogonal camera-right vector rCam
        const uEyeX = 0.54;
        const uEyeY = 0.3;
        const uEyeZ = 0.786;
        const rCamLen = Math.hypot(uEyeZ, uEyeX);
        const rCamX = uEyeZ / rCamLen;
        const rCamZ = -uEyeX / rCamLen;

        // Shift camera & look-target along +rCam so origin (0, targetY, 0) centers inside [0, cw - drawerReservePx]
        const targetY = Math.max(0.08, h * 0.47);
        const rightShift = (drawerReservePx / cw) * dist * tanHalfX;
        const shiftX = rightShift * rCamX;
        const shiftZ = rightShift * rCamZ;

        camGoalTarget.set(shiftX, targetY, shiftZ);
        camGoalPos.set(dist * uEyeX + shiftX, targetY + dist * uEyeY, dist * uEyeZ + shiftZ);

        if (isSoftwareGl || immediate) {
          camera.position.copy(camGoalPos);
          controls.target.copy(camGoalTarget);
          controls.update();
          camTransitionActive = false;
        } else {
          camTransitionActive = true;
        }
      };

      // Build initial asset & apply look-dev
      rebuildAsset(recipeRef.current);
      applyLookDev(lookDevRef.current);

      // Expose imperative Viewport API to parent UI
      callbacksRef.current.onViewportApiReady({
        triggerDropTest: () => {
          playground.triggerDropTest(physicsPivot);
          requestRender();
        },
        triggerWindBlast: () => {
          playground.triggerWindBlast(3.6);
          requestRender();
        },
        resetPhysics: () => {
          playground.reset(physicsPivot);
          requestRender();
        },
        resetCamera: () => {
          if (fmuExternalActive && fmuExternalGroup) {
            frameMountedFmuCamera(fmuMountedBounds.w, fmuMountedBounds.h, fmuMountedBounds.d);
          } else if (currentAudit) {
            frameCameraToAudit(currentAudit, recipeRef.current);
          } else {
            camGoalPos.set(1.82, 1.24, 2.28);
            camGoalTarget.set(0, 0.24, 0);
            if (isSoftwareGl && controls) {
              camera.position.copy(camGoalPos);
              controls.target.copy(camGoalTarget);
              controls.update();
              camTransitionActive = false;
            } else {
              camTransitionActive = true;
            }
          }
          requestRender();
        },
        focusCamera: (pos: [number, number, number], target: [number, number, number]) => {
          camGoalPos.set(pos[0], pos[1], pos[2]);
          camGoalTarget.set(target[0], target[1], target[2]);
          if (controls) {
            // Allow looking slightly upward at overhead cockpit panels & cabin domes when inside elevated decks
            controls.maxPolarAngle = target[1] > 3.0 ? Math.PI * 0.68 : Math.PI * 0.495;
          }
          if (isSoftwareGl && controls) {
            camera.position.copy(camGoalPos);
            controls.target.copy(camGoalTarget);
            controls.update();
            camTransitionActive = false;
          } else {
            camTransitionActive = true;
          }
          requestRender();
        },
        auditionFoley: () => {
          foleySynth.triggerImpact(4.2, recipeRef.current.physicsParams.massKg, recipeRef.current.audioParams);
        },
        toggleVr: async () => {
          if (!xrHandle) return { mode: 'desktop-stage', message: 'Renderer initializing' };
          return xrHandle.enterVr();
        },
        exportGlbBundle: async () => {
          if (!currentColliders || !currentAudit || !aovManager) {
            throw new Error('Asset not ready for export');
          }
          // Temporarily restore Beauty PBR materials and clear cutaway/reality overrides for clean GLB export
          applyCutawayPlane(lookDevRef.current, true);
          aovManager.restore(assetRoot);
          realityManager?.restore(assetRoot);
          try {
            return await exportGlbAndSidecar(
              assetRoot,
              recipeRef.current,
              currentColliders,
              currentAudit,
              currentGroundedAnchors,
              currentGroundedPartSockets,
              attachedChildrenRef.current,
            );
          } finally {
            applyLookDev(lookDevRef.current);
          }
        },
        exportElysiumBundle: async () => {
          if (!currentColliders || !currentAudit || !aovManager) {
            throw new Error('Asset not ready for ELYSIUM Multi-LOD export');
          }
          applyCutawayPlane(lookDevRef.current, true);
          aovManager.restore(assetRoot);
          realityManager?.restore(assetRoot);
          try {
            const catHint = recipeRef.current.customAssetId
              ? getCustomParametricAsset(recipeRef.current.customAssetId)?.category
              : undefined;
            return await exportElysiumMultiLodBundle(
              assetRoot,
              recipeRef.current,
              currentColliders,
              currentAudit,
              currentGroundedAnchors,
              catHint,
              attachedChildrenRef.current,
            );
          } finally {
            applyLookDev(lookDevRef.current);
          }
        },
        exportPbrAtlas: async () => {
          if (!currentMaterials) throw new Error('Material maps not synthesized');
          return exportFourPanelPbrAtlas(currentMaterials.maps, recipeRef.current);
        },
        exportEngineeringPdf: async () => {
          if (!currentColliders || !currentAudit) {
            throw new Error('Asset not ready for PDF engineering report');
          }
          const snap = currentAsset?.interactiveBridge?.getState() ?? null;
          const report = triggerEngineeringPdfDownload({
            recipe: recipeRef.current,
            colliders: currentColliders,
            sanityGate: currentAudit,
            vrmAnchors: currentGroundedAnchors,
            partSockets: currentGroundedPartSockets,
            attachedAssemblies: attachedChildrenRef.current,
            houseSnapshot: snap && snap.kind === 'house_builder' ? snap : null,
          });
          return {
            filename: report.filename,
            pageCount: report.pageCount,
            byteLength: report.byteLength,
          };
        },
        captureCleanGlbBytes: async () => {
          if (!aovManager) {
            throw new Error('Asset viewport not ready for GLB serialization');
          }
          const prevAssetVisible = assetRoot.visible;
          assetRoot.visible = true;
          applyCutawayPlane(lookDevRef.current, true);
          aovManager.restore(assetRoot);
          realityManager?.restore(assetRoot);
          try {
            return await serializeCleanGlbBytes(
              assetRoot,
              recipeRef.current,
              currentGroundedAnchors,
              currentGroundedPartSockets,
            );
          } finally {
            assetRoot.visible = prevAssetVisible;
            applyLookDev(lookDevRef.current);
          }
        },
        loadExternalGlbBytes: async (
          glbBytes: Uint8Array,
          label?: string,
          fmuHint?: FmuMountVisualHint,
        ) => {
          if (!studioRig) {
            throw new Error('Viewport studio rig is not initialized');
          }

          const loadGen = ++fmuExternalLoadGen;

          // Dispose any previously mounted FMU external asset cleanly
          if (fmuExternalGroup) {
            physicsPivot.remove(fmuExternalGroup);
            disposeObjectTree(fmuExternalGroup);
            fmuExternalGroup = null;
          }
          fmuJointBindings = [];
          fmuHasExplicitDofRig = false;

          const wrapper = new THREE.Group();
          wrapper.name = `FmuCoSimExternalRoot_${label ?? 'fmu'}`;
          let usedProceduralFallback = false;

          const hasGlbMagic =
            glbBytes.byteLength >= 12 &&
            glbBytes[0] === 0x67 &&
            glbBytes[1] === 0x6c &&
            glbBytes[2] === 0x54 &&
            glbBytes[3] === 0x46;

          if (hasGlbMagic) {
            try {
              const loader = new GLTFLoader();
              const cleanCopy = new Uint8Array(glbBytes.byteLength);
              cleanCopy.set(glbBytes);
              const cleanBuffer: ArrayBuffer = cleanCopy.buffer;
              const parsedGltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
                loader.parse(
                  cleanBuffer,
                  '',
                  (gltf) => resolve({ scene: gltf.scene }),
                  (err) => reject(err instanceof Error ? err : new Error(String(err))),
                );
              });
              if (disposed || loadGen !== fmuExternalLoadGen) {
                disposeObjectTree(parsedGltf.scene);
                disposeObjectTree(wrapper);
                return {
                  meshCount: 0,
                  jointCount: 0,
                  usedProceduralFallback: false,
                  boundsM: { w: 0, h: 0, d: 0 },
                };
              }
              wrapper.add(parsedGltf.scene);
            } catch {
              if (disposed || loadGen !== fmuExternalLoadGen) {
                disposeObjectTree(wrapper);
                return {
                  meshCount: 0,
                  jointCount: 0,
                  usedProceduralFallback: false,
                  boundsM: { w: 0, h: 0, d: 0 },
                };
              }
              usedProceduralFallback = true;
              wrapper.add(buildFmuHardwareDigitalTwinFallback(label, fmuHint));
            }
          } else {
            usedProceduralFallback = true;
            wrapper.add(buildFmuHardwareDigitalTwinFallback(label, fmuHint));
          }

          if (disposed || loadGen !== fmuExternalLoadGen) {
            disposeObjectTree(wrapper);
            return {
              meshCount: 0,
              jointCount: 0,
              usedProceduralFallback: false,
              boundsM: { w: 0, h: 0, d: 0 },
            };
          }

          let meshCount = 0;
          wrapper.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (m.isMesh) {
              meshCount += 1;
              m.castShadow = true;
              m.receiveShadow = true;
            }
          });
          if (meshCount === 0) {
            usedProceduralFallback = true;
            disposeObjectTree(wrapper);
            wrapper.clear();
            wrapper.add(buildFmuHardwareDigitalTwinFallback(label, fmuHint));
            wrapper.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) meshCount += 1;
            });
          }

          groundAssetRootWithOffset(wrapper, 0);
          wrapper.updateMatrixWorld(true);
          fmuExternalBoundsBox.setFromObject(wrapper);
          fmuExternalBoundsBox.getSize(fmuExternalSizeScratch);
          const w = Math.max(0.05, fmuExternalSizeScratch.x);
          const h = Math.max(0.05, fmuExternalSizeScratch.y);
          const d = Math.max(0.05, fmuExternalSizeScratch.z);
          const maxExt = Math.max(w, h, d);
          fmuMountedBounds.w = w;
          fmuMountedBounds.h = h;
          fmuMountedBounds.d = d;

          if (fmuExternalGroup) {
            physicsPivot.remove(fmuExternalGroup);
            disposeObjectTree(fmuExternalGroup);
            fmuExternalGroup = null;
          }
          fmuJointBindings = discoverFmuJointBindings(wrapper);
          fmuHasExplicitDofRig = fmuJointBindings.some((b) => b.explicit);
          fmuExternalGroup = wrapper;
          fmuExternalActive = true;

          // Hide active studio asset cleanly while external FMU is mounted
          playground.reset(physicsPivot);
          assetRoot.visible = false;
          selectedPartHelper.visible = false;
          physicsPivot.add(wrapper);

          // Fit studio rig & position reflective obsidian/gold Kintsugi turntable around the mounted FMU
          studioRig.fitToAssetBounds(maxExt, scene);
          const ringScale = THREE.MathUtils.clamp(Math.max(w, d) * 0.76, 0.3, 6.0);
          fmuCoSimRingGroup.scale.set(ringScale, 1, ringScale);
          fmuCoSimRingGroup.position.set(0, 0, 0);
          fmuCoSimRingGroup.visible = true;

          const footScale = Math.max(0.75, Math.max(w, d) * 0.68);
          currentContactFootScale = footScale;
          studioRig.contactShadowMesh.scale.set(footScale, 1, footScale);

          // Smoothly frame camera inside the open viewport left of the Co-Sim Inspector drawer
          frameMountedFmuCamera(w, h, d);

          requestRender(true);
          return {
            meshCount,
            jointCount: fmuJointBindings.length,
            usedProceduralFallback,
            boundsM: {
              w: Number(w.toFixed(4)),
              h: Number(h.toFixed(4)),
              d: Number(d.toFixed(4)),
            },
          };
        },
        unloadExternalGlb: () => {
          fmuExternalLoadGen += 1;
          if (!fmuExternalActive && !fmuExternalGroup) return;
          if (fmuExternalGroup) {
            physicsPivot.remove(fmuExternalGroup);
            disposeObjectTree(fmuExternalGroup);
            fmuExternalGroup = null;
          }
          fmuExternalActive = false;
          fmuHasExplicitDofRig = false;
          fmuJointBindings = [];
          fmuCoSimRingGroup.visible = false;
          playground.reset(physicsPivot);
          assetRoot.visible = spatialPhase !== 'placed';
          if (studioRig) {
            studioRig.fitToAssetBounds(currentMaxExtent, scene);
            if (currentAudit) {
              const footScale = Math.max(
                0.75,
                Math.max(currentAudit.boundsM.w, currentAudit.boundsM.d) * 0.62,
              );
              currentContactFootScale = footScale;
              studioRig.contactShadowMesh.scale.set(footScale, 1, footScale);
              frameCameraToAudit(currentAudit, recipeRef.current);
            }
          }
          applyLookDev(lookDevRef.current);
          requestRender(true);
        },
        applyFmuLivePose: (qPos: ArrayLike<number>, qVel: ArrayLike<number>, impulse = 0) => {
          if (!fmuExternalActive || !fmuExternalGroup) return;
          const dofCount = qPos.length;
          if (dofCount === 0) return;

          const q0 = Number.isFinite(qPos[0]) ? qPos[0] : 0;
          const v0 = Number.isFinite(qVel[0]) ? qVel[0] : 0;

          if (fmuJointBindings.length > 0 && (fmuHasExplicitDofRig || dofCount > 1 || fmuJointBindings.length >= 2)) {
            for (let i = 0; i < fmuJointBindings.length; i += 1) {
              const b = fmuJointBindings[i];
              const mappedIdx = b.dofIndex < dofCount ? b.dofIndex : i % dofCount;
              const rawQ = Number.isFinite(qPos[mappedIdx]) ? qPos[mappedIdx] : 0;
              const delta = THREE.MathUtils.clamp(
                (rawQ - b.offset) * b.scale,
                b.minDelta,
                b.maxDelta,
              );
              if (b.mode === 'linear_y') {
                b.obj.position.set(b.basePos.x, b.basePos.y + delta, b.basePos.z);
              } else if (b.mode === 'linear_x') {
                b.obj.position.set(b.basePos.x + delta, b.basePos.y, b.basePos.z);
              } else if (b.axis === 'x') {
                b.obj.rotation.set(b.baseRot.x + delta, b.baseRot.y, b.baseRot.z);
              } else if (b.axis === 'y') {
                b.obj.rotation.set(b.baseRot.x, b.baseRot.y + delta, b.baseRot.z);
              } else {
                b.obj.rotation.set(b.baseRot.x, b.baseRot.y, b.baseRot.z + delta);
              }
            }
          }

          let maxSpeedAbs = Math.abs(v0);
          for (let i = 1; i < dofCount; i += 1) {
            const vi = qVel[i];
            if (Number.isFinite(vi)) {
              const av = Math.abs(vi);
              if (av > maxSpeedAbs) maxSpeedAbs = av;
            }
          }

          if (fmuHasExplicitDofRig) {
            // Keep pedestal-grounded multi-DOF digital twins flush on the turntable (zero floor tilt)
            fmuExternalGroup.rotation.set(0, 0, 0);
            fmuExternalGroup.position.y = 0;
            fmuCoSimRingGroup.rotation.y = THREE.MathUtils.clamp(q0 * 0.28, -Math.PI, Math.PI);
          } else {
            // Smooth macro body response so monolithic 1-mesh forged GLBs visibly track fmi3DoStep
            const rootYaw = THREE.MathUtils.clamp(q0 * 0.45, -Math.PI, Math.PI);
            const rootPitch = THREE.MathUtils.clamp(v0 * 0.035, -0.22, 0.22);
            const rootRoll =
              dofCount > 1 && Number.isFinite(qPos[1])
                ? THREE.MathUtils.clamp(qPos[1] * 0.14, -0.24, 0.24)
                : THREE.MathUtils.clamp(Math.sin(q0) * 0.06, -0.14, 0.14);
            fmuExternalGroup.rotation.set(rootPitch, rootYaw, rootRoll);
            fmuExternalGroup.position.y = Math.max(0, Math.abs(Math.sin(q0 * 0.5)) * 0.025);
            fmuCoSimRingGroup.rotation.y = rootYaw * 0.65;
          }

          if (fmuRingOuter) {
            const mat = fmuRingOuter.material as THREE.MeshBasicMaterial;
            const speedNorm = Math.min(1, maxSpeedAbs / 8);
            mat.opacity = 0.48 + speedNorm * 0.48;
          }
          if (fmuRingInner) {
            const mat = fmuRingInner.material as THREE.MeshBasicMaterial;
            mat.opacity = impulse > 0.05 ? 1.0 : 0.66;
          }

          requestRender(false);
        },
        dispatchInteractiveAction: (action: string, payload?: string) => {
          const bridge = currentAsset?.interactiveBridge;
          if (!bridge) return;
          const res = bridge.dispatchAction(action, payload);
          // Refresh live VRM socket gizmos when attachments shift muzzle/optic/foregrip positions
          if (
            currentAsset &&
            studioRig &&
            (action === 'wpn_set_optic' || action === 'wpn_set_muzzle' || action === 'wpn_set_underbarrel')
          ) {
            const customDef = recipeRef.current.family === 'custom_asset'
              ? getCustomParametricAsset(recipeRef.current.customAssetId)
              : null;
            const refreshed = resolveUniversalVrmAnchors(
              recipeRef.current,
              assetRoot,
              offsetVrmAnchors(currentAsset.vrmAnchors ?? recipeRef.current.vrmAnchors, currentGroundOffset),
              customDef?.category,
            );
            currentGroundedAnchors = refreshed;
            if (vrmAnchorsGroup) {
              studioRig.contextRoot.remove(vrmAnchorsGroup);
              disposeObjectTree(vrmAnchorsGroup);
            }
            vrmAnchorsGroup = buildVrmAnchorGizmos(refreshed, currentMaxExtent);
            vrmAnchorsGroup.visible =
              lookDevRef.current.showVrmAnchors || Boolean(lookDevRef.current.vrmWalkMode);
            studioRig.contextRoot.add(vrmAnchorsGroup);
          }
          const isHouseMassingAction =
            action === 'house_set_stories' ||
            action === 'house_apply_plan_preset' ||
            action === 'house_toggle_east_wing' ||
            action === 'house_toggle_rear_wing' ||
            action === 'house_set_wing_mode' ||
            action === 'house_set_floor_view' ||
            (action === 'house_reset' && recipeRef.current.customAssetId === 'const_house_kit_v1');
          if (currentAsset && studioRig && (action === 'set_variant' || isHouseMassingAction)) {
            const refreshedColliders = synthesizeColliders(assetRoot, recipeRef.current);
            const refreshedAudit = runSanityGateAudit(assetRoot, refreshedColliders, {
              recipe: recipeRef.current,
              vrmAnchors: currentGroundedAnchors,
              partSockets: currentGroundedPartSockets,
            });
            currentColliders = refreshedColliders;
            currentAudit = refreshedAudit;
            if (colliderWireGroup) {
              studioRig.contextRoot.remove(colliderWireGroup);
              disposeObjectTree(colliderWireGroup);
            }
            colliderWireGroup = buildColliderWireframeGroup(refreshedColliders);
            colliderWireGroup.visible =
              lookDevRef.current.showColliders || lookDevRef.current.aovMode === 'colliders';
            studioRig.contextRoot.add(colliderWireGroup);
            refreshIsoCageOverlay(lookDevRef.current);

            if (action === 'house_set_floor_view' && payload && payload !== 'all') {
              const flNum = Math.max(1, Math.min(3, Number(payload) || 1));
              const floorTargetY = 0.24 + (flNum - 1) * 2.62 + 0.72;
              camGoalPos.set(6.4, floorTargetY + 8.8, 9.2);
              camGoalTarget.set(0.85, floorTargetY, -0.35);
              if (controls) {
                controls.maxPolarAngle = Math.PI * 0.62;
              }
              if (isSoftwareGl && controls) {
                camera.position.copy(camGoalPos);
                controls.target.copy(camGoalTarget);
                controls.update();
                camTransitionActive = false;
              } else {
                camTransitionActive = true;
              }
            } else {
              frameCameraToAudit(refreshedAudit, recipeRef.current);
            }
          }
          syncInteractiveOverlay(true);
          if (res?.toast) callbacksRef.current.onStatusToast(res.toast);
          requestRender(true);
        },
        exitSpatialBubble: () => {
          exitSpatialBubble();
        },
        armPlaceAnother: () => {
          armPlaceAnother();
        },
        clearSpatialBubble: () => {
          clearSpatialBubble();
        },
      });

      // Handle window & container resize cleanly without ever configuring a 0x0 WebGPU swapchain/depthBuffer
      let lastSizedW = mountW;
      let lastSizedH = mountH;

      const onResize = () => {
        if (!renderer || !container) return;
        const cw = Math.floor(container.clientWidth);
        const ch = Math.floor(container.clientHeight);
        if (cw < 2 || ch < 2) return;
        if (cw === lastSizedW && ch === lastSizedH && renderer.domElement.width >= 2 && renderer.domElement.height >= 2) {
          return;
        }
        lastSizedW = cw;
        lastSizedH = ch;
        const aspect = cw / ch;
        camera.aspect = aspect;
        camera.fov = aspect < 0.85 ? 54 : 40;
        camera.updateProjectionMatrix();
        renderer.setSize(cw, ch);
        if (fmuExternalActive && fmuExternalGroup) {
          frameMountedFmuCamera(fmuMountedBounds.w, fmuMountedBounds.h, fmuMountedBounds.d);
        }
        requestRender();
      };
      window.addEventListener('resize', onResize);

      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => onResize());
        resizeObserver.observe(container);
      }

      // Render loop: GPU uses renderer.setAnimationLoop (WebXR compatible); Software WebGL uses paced on-demand / afterDraw
      if (!isSoftwareGl) {
        // Test-render first frame synchronously inside try/catch when on WebGPU so any pipeline/node crash degrades safely
        try {
          renderer.render(scene, camera);
        } catch {
          // Allow loop to recover or notify
        }
        if (!disposed) {
          setBootStatus('ready');
        }
        renderer.setAnimationLoop(() => {
          if (disposed || !renderer || document.hidden) return;
          const cw = Math.floor(container.clientWidth);
          const ch = Math.floor(container.clientHeight);
          if (cw < 2 || ch < 2) return;
          if (cw !== lastSizedW || ch !== lastSizedH || renderer.domElement.width < 2 || renderer.domElement.height < 2) {
            onResize();
          }
          if (renderer.domElement.width < 2 || renderer.domElement.height < 2) return;
          const dt = getDeltaSec();
          stepSimulation(dt);
          realityManager?.syncOutlines();
          renderer.render(scene, camera);
        });
      } else {
        if (!disposed) {
          setBootStatus('ready');
        }
        requestRender();
      }

      // Store cleanup handler on ref-safe closure
      cleanupExtras = () => {
        window.removeEventListener('resize', onResize);
        resizeObserver?.disconnect();
        domEl.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        domEl.removeEventListener('wheel', onWheel);
        domEl.removeEventListener('dblclick', onDblClick);
      };
    } catch (err) {
      if (!disposed) {
        const msg = err instanceof Error ? err.message : String(err ?? 'Graphics context unavailable');
        setBootError(msg);
        setBootStatus('error');
      }
    }

    return () => {
      disposed = true;
      fmuExternalLoadGen += 1;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(pollTimerId);
      window.clearTimeout(cooldownTimerId);
      cleanupExtras?.();
      controllerRef.current = null;
      if (renderer) {
        renderer.setAnimationLoop(null);
        renderer.dispose();
      }
      controls?.dispose();
      currentAsset?.dispose();
      currentMaterials?.dispose();
      while (attachedChildCleanups.length > 0) {
        try {
          attachedChildCleanups.pop()?.();
        } catch {
          // Safe cleanup
        }
      }
      disposeObjectTree(assemblyChildrenGroup);
      studioRig?.dispose();
      realityManager?.dispose();
      aovManager?.dispose();
      rippleGeo.dispose();
      rippleMat.dispose();
      disposeObjectTree(placementRingGroup);
      disposeObjectTree(spatialBubbleStageGroup);
      disposeObjectTree(placedBubbleAssetsGroup);
      if (fmuExternalGroup) {
        disposeObjectTree(fmuExternalGroup);
        fmuExternalGroup = null;
      }
      disposeObjectTree(fmuCoSimRingGroup);
      selectedPartHelper.dispose();
    };
  }, []);

  // Rebuild asset when deterministic recipe changes (skip full rebuild if only explodeM changed)
  useEffect(() => {
    const buildSig = JSON.stringify({
      seed: recipe.seed,
      family: recipe.family,
      customAssetId: recipe.customAssetId ?? null,
      geometryParams: recipe.geometryParams,
      wallThicknessM: recipe.constructionTiers.wallThicknessM,
      showInternalFrame: recipe.constructionTiers.showInternalFrame,
      hallmarkDeboss: recipe.constructionTiers.hallmarkDeboss,
      materialParams: recipe.materialParams,
      colliderParams: recipe.colliderParams,
      vrmAnchors: recipe.vrmAnchors,
    });

    if (buildSig !== prevBuildSigRef.current) {
      prevBuildSigRef.current = buildSig;
      prevExplodeRef.current = recipe.constructionTiers.explodeM;
      controllerRef.current?.rebuildAsset(recipe);
    } else if (recipe.constructionTiers.explodeM !== prevExplodeRef.current) {
      prevExplodeRef.current = recipe.constructionTiers.explodeM;
      controllerRef.current?.syncExplodeOnly(recipe.constructionTiers.explodeM);
    }
  }, [recipe]);

  // Apply Look-Dev & AOV changes immediately without rebuilding geometry
  useEffect(() => {
    controllerRef.current?.applyLookDev(lookDev);
  }, [lookDev]);

  // Live Multi-Asset Socket Snapping: attach/detach child meshes into assetRoot cleanly
  useEffect(() => {
    const added = attachedChildren.length > prevAttachedCountRef.current;
    prevAttachedCountRef.current = attachedChildren.length;
    controllerRef.current?.syncAttachedChildren(attachedChildren, added);
  }, [attachedChildren]);

  // Live 3D Simulation Visual FX (aging patina, thermal glow, frost sheen) without rebuilding geometry
  useEffect(() => {
    controllerRef.current?.applySimVisualFx(simVisualFx);
  }, [simVisualFx]);

  // Live 3D Laser Caliper overlay sync without rebuilding geometry
  useEffect(() => {
    controllerRef.current?.syncCaliperOverlay(
      caliperPointA,
      caliperPointB,
      lookDev.calibrationUnit,
    );
  }, [caliperPointA, caliperPointB, lookDev.calibrationUnit]);

  // Kick software-WebGL render loop when Bench Spin toggles on/off
  useEffect(() => {
    controllerRef.current?.requestRender();
  }, [benchTest]);

  return (
    <>
      <div
        ref={mountRef}
        data-testid="forge-viewport-canvas"
        className={`fixed inset-0 w-full h-full ${
          spatialPlaceArmed
            ? 'cursor-move'
            : caliperArmed || lotPlaceArmed
              ? 'cursor-crosshair'
              : 'cursor-grab active:cursor-grabbing'
        }`}
      />
      {/* WandaVision 1950s CRT Silver-Gelatin Raster Scanline, Warm Halation & Vignette Overlay (Zero backdrop-filter) */}
      {lookDev.spatialReality === 5 && (
        <div
          aria-hidden="true"
          data-testid="wandavision-crt-overlay"
          className="pointer-events-none fixed inset-0 z-[5]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(255,248,236,0.04) 0px, rgba(255,248,236,0.04) 1px, rgba(0,0,0,0.22) 2px, rgba(0,0,0,0.22) 3px), radial-gradient(ellipse at center, rgba(255,244,226,0.06) 45%, rgba(0,0,0,0.58) 100%)',
          }}
        />
      )}
      {bootStatus === 'initializing' && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center bg-[#0d0f13]/85 text-[#eceef2]"
        >
          <div className="rounded-xl border border-[#2a303d] bg-[#141821] px-5 py-3.5 text-center shadow-xl">
            <div className="text-[11px] font-mono font-semibold uppercase tracking-widest text-[#e59a38]">
              Initializing 3D Studio Viewport
            </div>
            <div className="mt-1 text-[11px] text-[#949cae]">
              Synthesizing PMREM softbox reflections &amp; procedural geometry…
            </div>
          </div>
        </div>
      )}
      {bootStatus === 'error' && (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d0f13] p-6 text-[#eceef2]"
        >
          <div className="w-full max-w-md rounded-xl border border-[#3a2a2e] bg-[#161821] p-5 shadow-2xl">
            <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#e59a38]">
              3D Graphics Context Unavailable
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#a2aab9]">
              Could not initialize a WebGPU or WebGL2 rendering surface. Ensure hardware graphics acceleration is enabled in your browser settings.
            </p>
            {bootError && (
              <pre className="mt-2.5 max-h-24 overflow-auto rounded-lg border border-[#262b38] bg-[#0e1016] p-2 font-mono text-[11px] text-[#e59a38]">
                {bootError}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3.5 rounded-lg bg-[#e59a38] px-3.5 py-1.5 text-xs font-semibold text-[#111318] hover:bg-[#f0a94a] transition-colors cursor-pointer"
            >
              Retry Viewport Initialization
            </button>
          </div>
        </div>
      )}
    </>
  );
}
