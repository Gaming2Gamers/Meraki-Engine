/**
 * Clean-Room Technical Blueprint Edge-Reveal & Auto-Framing QA Module
 * for Meraki Genesis Forge ∞ (Gemmai Ecosystem)
 *
 * Combines two MIT-licensed architectural patterns cleanly in pure TypeScript + Three.js:
 *  1. `dannystuart/sketch-to-3d` (MIT): Disposable `THREE.LineSegments` built via
 *     `EdgesGeometry` (threshold-configurable) with obsidian/cyan/gold technical blueprint
 *     styling, optional perspective construction bounding box, and staged reveal `[0..1]`.
 *  2. `chingswy/unrender` & `sketch-to-3d` (MIT): Deterministic `report.json`-compatible
 *     `evaluateFramingCoverage(box3, camera)` computing exact NDC viewport fill %,
 *     homogeneous clip-space clipping flags, and closed-form ideal camera distance
 *     targeting the `45–75%` framing sweet spot with zero allocations on repeated calls.
 */

import * as THREE from 'three';

export type BlueprintStyleId =
  | 'obsidian_cyan'
  | 'obsidian_gold'
  | 'technical_cyan'
  | 'kintsugi_gold';

export type BlueprintRevealSortMode = 'bottom_to_top' | 'center_out' | 'source_order';

export interface BlueprintStyleSpec {
  id: BlueprintStyleId;
  lineHex: string;
  constructionBoxHex: string;
  backdropHex: string;
  baseOpacity: number;
  boxOpacity: number;
}

export const BLUEPRINT_STYLES: Readonly<Record<BlueprintStyleId, BlueprintStyleSpec>> = {
  obsidian_cyan: {
    id: 'obsidian_cyan',
    lineHex: '#0095ff',
    constructionBoxHex: '#5ce1ff',
    backdropHex: '#0b0d19',
    baseOpacity: 0.94,
    boxOpacity: 0.34,
  },
  obsidian_gold: {
    id: 'obsidian_gold',
    lineHex: '#d4af37',
    constructionBoxHex: '#f2d980',
    backdropHex: '#0b0d19',
    baseOpacity: 0.94,
    boxOpacity: 0.32,
  },
  technical_cyan: {
    id: 'technical_cyan',
    lineHex: '#38bdf8',
    constructionBoxHex: '#0284c7',
    backdropHex: '#0b0d19',
    baseOpacity: 0.9,
    boxOpacity: 0.28,
  },
  kintsugi_gold: {
    id: 'kintsugi_gold',
    lineHex: '#e6be53',
    constructionBoxHex: '#9c7a1f',
    backdropHex: '#0b0d19',
    baseOpacity: 0.96,
    boxOpacity: 0.36,
  },
};

export interface BlueprintEdgesOptions {
  /** Edge dihedral threshold in degrees (default 15, clamped [0, 179]) */
  thresholdAngleDeg?: number;
  /** Technical palette preset (default 'obsidian_cyan') */
  style?: BlueprintStyleId;
  /** Optional explicit primary line color override */
  lineColor?: THREE.ColorRepresentation;
  /** Optional explicit construction box color override */
  constructionBoxColor?: THREE.ColorRepresentation;
  /** Primary edge opacity in [0, 1] (default from style) */
  opacity?: number;
  /** Include perspective construction bounding box wireframe (default true) */
  includeConstructionBox?: boolean;
  /** Initial staged reveal progress in [0, 1] (default 1.0) */
  revealProgress?: number;
  /** Segment sweep order for staged reveal (default 'bottom_to_top') */
  sortMode?: BlueprintRevealSortMode;
  /** Whether to depth-test lines against scene geometry (default true) */
  depthTest?: boolean;
}

export interface BlueprintEdgesOverlay {
  readonly group: THREE.Group;
  readonly lineSegments: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  readonly constructionBox: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null;
  readonly totalSegmentCount: number;
  readonly thresholdAngleDeg: number;
  readonly style: BlueprintStyleId;
  readonly revealProgress: number;
  readonly isDisposed: boolean;
  /** Advances staged blueprint reveal progress in [0..1], updating drawRange cleanly with even gl.LINES vertex counts. */
  setRevealProgress: (progress01: number) => number;
  /** Disposes all GPU geometries and materials cleanly and detaches from parent. Idempotent. */
  dispose: () => void;
}

export type FramingQaStatus = 'PASS' | 'WARN' | 'FAIL';

export type FramingSuggestedAction =
  | 'hold'
  | 'dolly_in'
  | 'dolly_out'
  | 'recenter_and_fit'
  | 'invalid_bounds';

export interface FramingCoverageOptions {
  /** Minimum ideal viewport fill percentage (default 45) */
  sweetSpotMinPct?: number;
  /** Maximum ideal viewport fill percentage (default 75) */
  sweetSpotMaxPct?: number;
  /** Ideal target fill percentage inside the sweet spot used for recommendedDistanceM (default 60) */
  targetFillPct?: number;
}

export interface FramingCoverageReport {
  schema: 'meraki.framing_qa.v1';
  status: FramingQaStatus;
  /** Primary viewport framing coverage % = max(widthFillPct, heightFillPct), in [0..100] */
  viewportFillPct: number;
  /** Clamped visible horizontal NDC coverage % in [0..100] */
  widthFillPct: number;
  /** Clamped visible vertical NDC coverage % in [0..100] */
  heightFillPct: number;
  /** Clamped 2D screen-space bounding-rect area coverage % in [0..100] */
  areaFillPct: number;
  sweetSpotMinPct: number;
  sweetSpotMaxPct: number;
  withinSweetSpot: boolean;
  clippedAny: boolean;
  clippedLeft: boolean;
  clippedRight: boolean;
  clippedTop: boolean;
  clippedBottom: boolean;
  clippedNear: boolean;
  clippedFar: boolean;
  /** Current Euclidean distance from camera world position to box center (meters) */
  currentDistanceM: number;
  /** Closed-form ideal distance along camera view axis placing subject at targetFillPct (45–75% sweet spot) */
  recommendedDistanceM: number;
  /** Multiplicative fit factor (`recommendedDistanceM / currentDistanceM`) for auto-camera `--fit` correction */
  distanceScaleFactor: number;
  /** For OrthographicCamera, ideal zoom multiplier achieving targetFillPct; null for PerspectiveCamera */
  recommendedOrthoZoom: number | null;
  /** Unclamped projected NDC bounds across visible corners */
  ndcMinX: number;
  ndcMaxX: number;
  ndcMinY: number;
  ndcMaxY: number;
  /** Projected bounding-box center offset in NDC [-1..1] */
  centerOffsetNdcX: number;
  centerOffsetNdcY: number;
  suggestedAction: FramingSuggestedAction;
}

export interface FramingQaJsonReport {
  schema: 'meraki.framing_qa.v1';
  assetLabel: string;
  pass: boolean;
  status: FramingQaStatus;
  metrics: {
    viewportFillPct: number;
    widthFillPct: number;
    heightFillPct: number;
    areaFillPct: number;
    sweetSpotPct: [number, number];
    withinSweetSpot: boolean;
    currentDistanceM: number;
    recommendedDistanceM: number;
    distanceScaleFactor: number;
    recommendedOrthoZoom: number | null;
    centerOffsetNdc: [number, number];
  };
  clipping: {
    any: boolean;
    left: boolean;
    right: boolean;
    top: boolean;
    bottom: boolean;
    near: boolean;
    far: boolean;
  };
  suggestedAction: FramingSuggestedAction;
}

// ============================================================================
// Pre-allocated module scratch objects for zero-allocation framing evaluation
// ============================================================================
const _scratchCenter = new THREE.Vector3();
const _scratchSize = new THREE.Vector3();
const _scratchCamPos = new THREE.Vector3();
const _scratchCamRight = new THREE.Vector3();
const _scratchCamUp = new THREE.Vector3();
const _scratchCamForward = new THREE.Vector3();
const _scratchViewProj = new THREE.Matrix4();
const _scratchInvWorld = new THREE.Matrix4();
const _scratchEdgeBox = new THREE.Box3();
const _scratchEdgeCenter = new THREE.Vector3();
const _scratchMat = new THREE.Matrix4();
const _scratchRootInv = new THREE.Matrix4();
const _scratchV3 = new THREE.Vector3();

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function isBufferGeometry(value: THREE.Object3D | THREE.BufferGeometry): value is THREE.BufferGeometry {
  return (value as THREE.BufferGeometry).isBufferGeometry === true;
}

function isPerspectiveCamera(camera: THREE.Camera): camera is THREE.PerspectiveCamera {
  return (camera as THREE.PerspectiveCamera).isPerspectiveCamera === true;
}

function isOrthographicCamera(camera: THREE.Camera): camera is THREE.OrthographicCamera {
  return (camera as THREE.OrthographicCamera).isOrthographicCamera === true;
}

/**
 * Reorders pairs of line-segment endpoints `[ax,ay,az, bx,by,bz]` deterministically
 * so staged reveal sweeps smoothly along the chosen architectural plotter direction.
 */
function sortLineSegmentsInPlace(
  positions: Float32Array,
  sortMode: BlueprintRevealSortMode,
  boundsCenter: THREE.Vector3,
): void {
  const segCount = Math.floor(positions.length / 6);
  if (segCount <= 1 || sortMode === 'source_order') return;

  const keys = new Float32Array(segCount);
  const indices = new Uint32Array(segCount);

  for (let s = 0; s < segCount; s += 1) {
    const o = s * 6;
    const mx = (positions[o] + positions[o + 3]) * 0.5;
    const my = (positions[o + 1] + positions[o + 4]) * 0.5;
    const mz = (positions[o + 2] + positions[o + 5]) * 0.5;
    indices[s] = s;
    if (sortMode === 'bottom_to_top') {
      // Primary sort by Y elevation, secondary slight tie-breaker by X for crisp plotter sweep
      keys[s] = my * 1000 + mx * 0.1 + mz * 0.01;
    } else {
      const dx = mx - boundsCenter.x;
      const dy = my - boundsCenter.y;
      const dz = mz - boundsCenter.z;
      keys[s] = Math.hypot(dx, dy, dz);
    }
  }

  indices.sort((a, b) => keys[a] - keys[b]);

  const sorted = new Float32Array(positions.length);
  for (let i = 0; i < segCount; i += 1) {
    const src = indices[i] * 6;
    const dst = i * 6;
    sorted[dst] = positions[src];
    sorted[dst + 1] = positions[src + 1];
    sorted[dst + 2] = positions[src + 2];
    sorted[dst + 3] = positions[src + 3];
    sorted[dst + 4] = positions[src + 4];
    sorted[dst + 5] = positions[src + 5];
  }
  positions.set(sorted);
}

/**
 * Builds a clean 12-edge perspective construction bounding box wireframe matching
 * `sketch-to-3d`'s Stage 2 industrial designer layout pass.
 */
function buildConstructionBoxLineSegments(
  box: THREE.Box3,
  color: THREE.ColorRepresentation,
  opacity: number,
  depthTest: boolean,
): THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const minX = box.min.x;
  const minY = box.min.y;
  const minZ = box.min.z;
  const maxX = box.max.x;
  const maxY = box.max.y;
  const maxZ = box.max.z;

  // 12 edges = 24 vertices = 72 floats
  const verts = new Float32Array([
    // Bottom perimeter (4)
    minX, minY, minZ, maxX, minY, minZ,
    maxX, minY, minZ, maxX, minY, maxZ,
    maxX, minY, maxZ, minX, minY, maxZ,
    minX, minY, maxZ, minX, minY, minZ,
    // Vertical pillars (4)
    minX, minY, minZ, minX, maxY, minZ,
    maxX, minY, minZ, maxX, maxY, minZ,
    maxX, minY, maxZ, maxX, maxY, maxZ,
    minX, minY, maxZ, minX, maxY, maxZ,
    // Top perimeter (4)
    minX, maxY, minZ, maxX, maxY, minZ,
    maxX, maxY, minZ, maxX, maxY, maxZ,
    maxX, maxY, maxZ, minX, maxY, maxZ,
    minX, maxY, maxZ, minX, maxY, minZ,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: clamp01(opacity),
    depthTest,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.name = 'meraki_blueprint_construction_box';
  return lines;
}

/**
 * Builds a clean, disposable technical blueprint edge-reveal overlay (`THREE.LineSegments`)
 * from either a `THREE.BufferGeometry` or a full `THREE.Object3D` mesh hierarchy.
 *
 * Uses `THREE.EdgesGeometry` with configurable dihedral threshold angle, merges all mesh
 * edges into a single draw call, immediately disposes intermediate edge geometries, and
 * exposes smooth `[0..1]` staged reveal control plus idempotent `.dispose()` cleanup.
 */
export function buildBlueprintEdgesOverlay(
  source: THREE.Object3D | THREE.BufferGeometry,
  options?: BlueprintEdgesOptions,
): BlueprintEdgesOverlay {
  const thresholdAngleDeg = clamp(options?.thresholdAngleDeg ?? 15, 0, 179);
  const styleId: BlueprintStyleId = options?.style ?? 'obsidian_cyan';
  const styleSpec = BLUEPRINT_STYLES[styleId];
  const baseOpacity = clamp01(options?.opacity ?? styleSpec.baseOpacity);
  const includeConstructionBox = options?.includeConstructionBox ?? true;
  const sortMode: BlueprintRevealSortMode = options?.sortMode ?? 'bottom_to_top';
  const depthTest = options?.depthTest ?? true;

  const chunks: Float32Array[] = [];
  let totalFloats = 0;

  if (isBufferGeometry(source)) {
    const edges = new THREE.EdgesGeometry(source, thresholdAngleDeg);
    const posAttr = edges.getAttribute('position');
    if (posAttr && posAttr.count >= 2) {
      const copy = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i += 1) {
        copy[i * 3] = posAttr.getX(i);
        copy[i * 3 + 1] = posAttr.getY(i);
        copy[i * 3 + 2] = posAttr.getZ(i);
      }
      chunks.push(copy);
      totalFloats += copy.length;
    }
    edges.dispose();
  } else {
    source.updateWorldMatrix(true, true);
    _scratchRootInv.copy(source.matrixWorld).invert();

    source.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return;
      if (obj.userData?.isHitProxy || obj.userData?.isDialProxy) return;

      const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngleDeg);
      const posAttr = edges.getAttribute('position');
      if (posAttr && posAttr.count >= 2) {
        _scratchMat.multiplyMatrices(_scratchRootInv, mesh.matrixWorld);
        const transformed = new Float32Array(posAttr.count * 3);
        for (let i = 0; i < posAttr.count; i += 1) {
          _scratchV3.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(_scratchMat);
          transformed[i * 3] = _scratchV3.x;
          transformed[i * 3 + 1] = _scratchV3.y;
          transformed[i * 3 + 2] = _scratchV3.z;
        }
        chunks.push(transformed);
        totalFloats += transformed.length;
      }
      edges.dispose();
    });
  }

  const mergedPositions = new Float32Array(totalFloats);
  let writeOffset = 0;
  _scratchEdgeBox.makeEmpty();
  for (let c = 0; c < chunks.length; c += 1) {
    const chunk = chunks[c];
    mergedPositions.set(chunk, writeOffset);
    writeOffset += chunk.length;
    for (let i = 0; i < chunk.length; i += 3) {
      _scratchV3.set(chunk[i], chunk[i + 1], chunk[i + 2]);
      _scratchEdgeBox.expandByPoint(_scratchV3);
    }
  }

  if (!_scratchEdgeBox.isEmpty()) {
    _scratchEdgeBox.getCenter(_scratchEdgeCenter);
    sortLineSegmentsInPlace(mergedPositions, sortMode, _scratchEdgeCenter);
  }

  const totalSegmentCount = Math.floor(mergedPositions.length / 6);
  const edgeGeometry = new THREE.BufferGeometry();
  edgeGeometry.setAttribute('position', new THREE.BufferAttribute(mergedPositions, 3));
  if (totalSegmentCount > 0) {
    edgeGeometry.computeBoundingBox();
    edgeGeometry.computeBoundingSphere();
  }

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: options?.lineColor ?? styleSpec.lineHex,
    transparent: true,
    opacity: baseOpacity,
    depthTest,
    depthWrite: false,
  });

  const lineSegments = new THREE.LineSegments(edgeGeometry, edgeMaterial);
  lineSegments.name = 'meraki_blueprint_edges';

  const group = new THREE.Group();
  group.name = 'meraki_blueprint_overlay';
  group.add(lineSegments);

  let constructionBox: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null;
  if (includeConstructionBox && !_scratchEdgeBox.isEmpty()) {
    constructionBox = buildConstructionBoxLineSegments(
      _scratchEdgeBox,
      options?.constructionBoxColor ?? styleSpec.constructionBoxHex,
      styleSpec.boxOpacity,
      depthTest,
    );
    group.add(constructionBox);
  }

  let currentReveal = 1.0;
  let disposed = false;

  const setRevealProgress = (progress01: number): number => {
    if (disposed) return 0;
    const p = clamp01(progress01);
    currentReveal = p;

    // Stage 1 (0.00..0.22): construction bounding box traces first (12 edges = 24 verts)
    if (constructionBox) {
      const boxStage = clamp01(p / 0.22);
      const activeBoxEdges = p <= 0 ? 0 : Math.min(12, Math.ceil(boxStage * 12));
      constructionBox.geometry.setDrawRange(0, activeBoxEdges * 2);
      constructionBox.material.opacity = styleSpec.boxOpacity * boxStage;
      constructionBox.visible = activeBoxEdges > 0;
    }

    // Stage 2 (0.00..1.00): primary technical edges sweep monotonically with even vertex counts
    const activeSegments = p <= 0 ? 0 : p >= 1 ? totalSegmentCount : Math.floor(totalSegmentCount * p);
    edgeGeometry.setDrawRange(0, activeSegments * 2);
    edgeMaterial.opacity = p <= 0 ? 0 : baseOpacity * (0.35 + 0.65 * Math.min(1, p * 1.4));
    lineSegments.visible = activeSegments > 0;

    return currentReveal;
  };

  setRevealProgress(options?.revealProgress ?? 1.0);

  return {
    group,
    lineSegments,
    constructionBox,
    totalSegmentCount,
    thresholdAngleDeg,
    style: styleId,
    get revealProgress(): number {
      return currentReveal;
    },
    get isDisposed(): boolean {
      return disposed;
    },
    setRevealProgress,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      edgeGeometry.dispose();
      edgeMaterial.dispose();
      if (constructionBox) {
        constructionBox.geometry.dispose();
        constructionBox.material.dispose();
      }
      group.clear();
      group.removeFromParent();
    },
  };
}

/**
 * Allocates a reusable `FramingCoverageReport` record so hot loops can invoke
 * `evaluateFramingCoverage(box3, camera, options, report)` with literally zero allocations.
 */
export function createFramingCoverageReport(): FramingCoverageReport {
  return {
    schema: 'meraki.framing_qa.v1',
    status: 'FAIL',
    viewportFillPct: 0,
    widthFillPct: 0,
    heightFillPct: 0,
    areaFillPct: 0,
    sweetSpotMinPct: 45,
    sweetSpotMaxPct: 75,
    withinSweetSpot: false,
    clippedAny: false,
    clippedLeft: false,
    clippedRight: false,
    clippedTop: false,
    clippedBottom: false,
    clippedNear: false,
    clippedFar: false,
    currentDistanceM: 0,
    recommendedDistanceM: 0,
    distanceScaleFactor: 1,
    recommendedOrthoZoom: null,
    ndcMinX: 0,
    ndcMaxX: 0,
    ndcMinY: 0,
    ndcMaxY: 0,
    centerOffsetNdcX: 0,
    centerOffsetNdcY: 0,
    suggestedAction: 'invalid_bounds',
  };
}

/**
 * Pure-math viewport framing coverage evaluator (`unrender` / `sketch-to-3d` QA gate).
 *
 * Projects all 8 corners of `box3` in homogeneous clip space (properly flagging behind-camera
 * `w <= 0` corners and WebGL/WebGPU near/far clipping), computes viewport fill percentages,
 * and derives the closed-form ideal camera distance placing the subject inside the `45–75%`
 * framing sweet spot (default target `60%`).
 *
 * Pass a reusable `out` report object (from `createFramingCoverageReport()`) for strictly
 * zero heap allocations across repeated frames.
 */
export function evaluateFramingCoverage(
  box3: THREE.Box3,
  camera: THREE.Camera,
  options?: FramingCoverageOptions,
  out?: FramingCoverageReport,
): FramingCoverageReport {
  const report = out ?? createFramingCoverageReport();

  const sweetMin = clamp(options?.sweetSpotMinPct ?? 45, 5, 90);
  const sweetMax = clamp(options?.sweetSpotMaxPct ?? 75, sweetMin + 5, 98);
  const targetFillPct = clamp(options?.targetFillPct ?? 60, sweetMin, sweetMax);
  const targetFillRatio = targetFillPct / 100;

  report.schema = 'meraki.framing_qa.v1';
  report.sweetSpotMinPct = sweetMin;
  report.sweetSpotMaxPct = sweetMax;

  const boxFinite =
    !box3.isEmpty() &&
    Number.isFinite(box3.min.x) &&
    Number.isFinite(box3.min.y) &&
    Number.isFinite(box3.min.z) &&
    Number.isFinite(box3.max.x) &&
    Number.isFinite(box3.max.y) &&
    Number.isFinite(box3.max.z);

  if (!boxFinite) {
    report.status = 'FAIL';
    report.viewportFillPct = 0;
    report.widthFillPct = 0;
    report.heightFillPct = 0;
    report.areaFillPct = 0;
    report.withinSweetSpot = false;
    report.clippedAny = false;
    report.clippedLeft = false;
    report.clippedRight = false;
    report.clippedTop = false;
    report.clippedBottom = false;
    report.clippedNear = false;
    report.clippedFar = false;
    report.currentDistanceM = 0;
    report.recommendedDistanceM = 0;
    report.distanceScaleFactor = 1;
    report.recommendedOrthoZoom = null;
    report.ndcMinX = 0;
    report.ndcMaxX = 0;
    report.ndcMinY = 0;
    report.ndcMaxY = 0;
    report.centerOffsetNdcX = 0;
    report.centerOffsetNdcY = 0;
    report.suggestedAction = 'invalid_bounds';
    return report;
  }

  // Ensure camera world matrix is synchronized cleanly (in-place, zero allocations)
  camera.updateMatrixWorld(false);
  _scratchInvWorld.copy(camera.matrixWorld).invert();
  _scratchViewProj.multiplyMatrices(camera.projectionMatrix, _scratchInvWorld);

  box3.getCenter(_scratchCenter);
  box3.getSize(_scratchSize);
  const hx = _scratchSize.x * 0.5;
  const hy = _scratchSize.y * 0.5;
  const hz = _scratchSize.z * 0.5;

  // Extract camera world position and orthonormal basis vectors directly from matrixWorld
  const mw = camera.matrixWorld.elements;
  _scratchCamPos.set(mw[12], mw[13], mw[14]);
  _scratchCamRight.set(mw[0], mw[1], mw[2]).normalize();
  _scratchCamUp.set(mw[4], mw[5], mw[6]).normalize();
  _scratchCamForward.set(-mw[8], -mw[9], -mw[10]).normalize();

  const currentDistanceM = _scratchCamPos.distanceTo(_scratchCenter);
  const isWebGpuDepth = camera.coordinateSystem === THREE.WebGPUCoordinateSystem;

  // Project all 8 AABB corners in homogeneous clip space without allocating any array
  const vp = _scratchViewProj.elements;
  let clippedLeft = false;
  let clippedRight = false;
  let clippedBottom = false;
  let clippedTop = false;
  let clippedNear = false;
  let clippedFar = false;

  let ndcMinX = Number.POSITIVE_INFINITY;
  let ndcMaxX = Number.NEGATIVE_INFINITY;
  let ndcMinY = Number.POSITIVE_INFINITY;
  let ndcMaxY = Number.NEGATIVE_INFINITY;
  let positiveWCount = 0;

  for (let i = 0; i < 8; i += 1) {
    const x = (i & 1) !== 0 ? box3.max.x : box3.min.x;
    const y = (i & 2) !== 0 ? box3.max.y : box3.min.y;
    const z = (i & 4) !== 0 ? box3.max.z : box3.min.z;

    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];

    if (cw <= 1e-6) {
      clippedNear = true;
      continue;
    }

    positiveWCount += 1;
    const invW = 1.0 / cw;
    const nx = cx * invW;
    const ny = cy * invW;
    const nz = cz * invW;

    if (nx < -1.0) clippedLeft = true;
    if (nx > 1.0) clippedRight = true;
    if (ny < -1.0) clippedBottom = true;
    if (ny > 1.0) clippedTop = true;
    if (isWebGpuDepth ? nz < 0.0 : nz < -1.0) clippedNear = true;
    if (nz > 1.0) clippedFar = true;

    if (nx < ndcMinX) ndcMinX = nx;
    if (nx > ndcMaxX) ndcMaxX = nx;
    if (ny < ndcMinY) ndcMinY = ny;
    if (ny > ndcMaxY) ndcMaxY = ny;
  }

  let widthFillPct = 0;
  let heightFillPct = 0;
  let centerOffsetNdcX = 0;
  let centerOffsetNdcY = 0;

  if (positiveWCount > 0) {
    const clampedMinX = clamp(ndcMinX, -1, 1);
    const clampedMaxX = clamp(ndcMaxX, -1, 1);
    const clampedMinY = clamp(ndcMinY, -1, 1);
    const clampedMaxY = clamp(ndcMaxY, -1, 1);

    widthFillPct = Math.max(0, (clampedMaxX - clampedMinX) * 50);
    heightFillPct = Math.max(0, (clampedMaxY - clampedMinY) * 50);
    centerOffsetNdcX = (ndcMinX + ndcMaxX) * 0.5;
    centerOffsetNdcY = (ndcMinY + ndcMaxY) * 0.5;
  } else {
    ndcMinX = 0;
    ndcMaxX = 0;
    ndcMinY = 0;
    ndcMaxY = 0;
  }

  const areaFillPct = clamp((widthFillPct * heightFillPct) / 100, 0, 100);
  const viewportFillPct = clamp(Math.max(widthFillPct, heightFillPct), 0, 100);
  const clippedAny =
    clippedLeft || clippedRight || clippedTop || clippedBottom || clippedNear || clippedFar;

  // Closed-form support-function extents of the oriented AABB along camera basis axes
  const projHalfW =
    Math.abs(_scratchCamRight.x) * hx +
    Math.abs(_scratchCamRight.y) * hy +
    Math.abs(_scratchCamRight.z) * hz;
  const projHalfH =
    Math.abs(_scratchCamUp.x) * hx +
    Math.abs(_scratchCamUp.y) * hy +
    Math.abs(_scratchCamUp.z) * hz;
  const projHalfD =
    Math.abs(_scratchCamForward.x) * hx +
    Math.abs(_scratchCamForward.y) * hy +
    Math.abs(_scratchCamForward.z) * hz;

  let recommendedDistanceM = currentDistanceM;
  let recommendedOrthoZoom: number | null = null;

  if (isPerspectiveCamera(camera)) {
    const effectiveFovDeg = clamp(camera.getEffectiveFOV(), 1, 175);
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(effectiveFovDeg * 0.5));
    const tanHalfH = tanHalfV * Math.max(1e-4, camera.aspect);
    const minSafeDist = camera.near + projHalfD + 1e-3;

    // Exact per-corner closed-form lower bound preventing any corner from clipping at targetFillRatio
    let dist = minSafeDist;
    const rxX = _scratchCamRight.x;
    const rxY = _scratchCamRight.y;
    const rxZ = _scratchCamRight.z;
    const uxX = _scratchCamUp.x;
    const uxY = _scratchCamUp.y;
    const uxZ = _scratchCamUp.z;
    const fxX = _scratchCamForward.x;
    const fxY = _scratchCamForward.y;
    const fxZ = _scratchCamForward.z;

    for (let i = 0; i < 8; i += 1) {
      const dx = (i & 1) !== 0 ? hx : -hx;
      const dy = (i & 2) !== 0 ? hy : -hy;
      const dz = (i & 4) !== 0 ? hz : -hz;
      const camX = rxX * dx + rxY * dy + rxZ * dz;
      const camY = uxX * dx + uxY * dy + uxZ * dz;
      const closerZ = -(fxX * dx + fxY * dy + fxZ * dz);

      const needH = Math.abs(camX) / (targetFillRatio * tanHalfH) + closerZ;
      const needV = Math.abs(camY) / (targetFillRatio * tanHalfV) + closerZ;
      if (needH > dist) dist = needH;
      if (needV > dist) dist = needV;
    }

    // 4-step zero-allocation fixed-point refinement solving exact 8-corner span === targetFillRatio
    // across arbitrary oblique 3/4 angles while keeping max |ndc| <= 0.96 (zero clipping)
    let noClipDist = minSafeDist;
    for (let i = 0; i < 8; i += 1) {
      const dx = (i & 1) !== 0 ? hx : -hx;
      const dy = (i & 2) !== 0 ? hy : -hy;
      const dz = (i & 4) !== 0 ? hz : -hz;
      const camX = rxX * dx + rxY * dy + rxZ * dz;
      const camY = uxX * dx + uxY * dy + uxZ * dz;
      const closerZ = -(fxX * dx + fxY * dy + fxZ * dz);
      const clipH = Math.abs(camX) / (0.96 * tanHalfH) + closerZ;
      const clipV = Math.abs(camY) / (0.96 * tanHalfV) + closerZ;
      if (clipH > noClipDist) noClipDist = clipH;
      if (clipV > noClipDist) noClipDist = clipV;
    }

    for (let iter = 0; iter < 4; iter += 1) {
      let minPx = Number.POSITIVE_INFINITY;
      let maxPx = Number.NEGATIVE_INFINITY;
      let minPy = Number.POSITIVE_INFINITY;
      let maxPy = Number.NEGATIVE_INFINITY;

      for (let i = 0; i < 8; i += 1) {
        const dx = (i & 1) !== 0 ? hx : -hx;
        const dy = (i & 2) !== 0 ? hy : -hy;
        const dz = (i & 4) !== 0 ? hz : -hz;
        const camX = rxX * dx + rxY * dy + rxZ * dz;
        const camY = uxX * dx + uxY * dy + uxZ * dz;
        const zDepth = dist + (fxX * dx + fxY * dy + fxZ * dz);
        if (zDepth <= 1e-6) continue;
        const px = camX / (zDepth * tanHalfH);
        const py = camY / (zDepth * tanHalfV);
        if (px < minPx) minPx = px;
        if (px > maxPx) maxPx = px;
        if (py < minPy) minPy = py;
        if (py > maxPy) maxPy = py;
      }

      const spanFill = Math.max(maxPx - minPx, maxPy - minPy) * 0.5;
      if (!Number.isFinite(spanFill) || spanFill <= 1e-6) break;
      const ratio = spanFill / targetFillRatio;
      if (Math.abs(ratio - 1.0) < 1e-4) break;
      dist = Math.max(noClipDist, dist * ratio);
    }

    recommendedDistanceM = Math.max(noClipDist, dist);
  } else if (isOrthographicCamera(camera)) {
    const frustumW = Math.abs(camera.right - camera.left);
    const frustumH = Math.abs(camera.top - camera.bottom);
    const zoomW = projHalfW > 1e-9 ? (targetFillRatio * frustumW) / (2 * projHalfW) : 1;
    const zoomH = projHalfH > 1e-9 ? (targetFillRatio * frustumH) / (2 * projHalfH) : 1;
    recommendedOrthoZoom = Math.max(1e-4, Math.min(zoomW, zoomH));
    recommendedDistanceM = Math.max(currentDistanceM, camera.near + projHalfD + 0.25);
  }

  const distanceScaleFactor =
    currentDistanceM > 1e-6 ? recommendedDistanceM / currentDistanceM : 1.0;

  const withinSweetSpot =
    !clippedAny && viewportFillPct >= sweetMin && viewportFillPct <= sweetMax;

  let status: FramingQaStatus;
  if (clippedAny || viewportFillPct < 20 || viewportFillPct > 95) {
    status = 'FAIL';
  } else if (!withinSweetSpot) {
    status = 'WARN';
  } else {
    status = 'PASS';
  }

  let suggestedAction: FramingSuggestedAction;
  const offCenter = Math.abs(centerOffsetNdcX) > 0.25 || Math.abs(centerOffsetNdcY) > 0.25;
  if (status === 'PASS') {
    suggestedAction = 'hold';
  } else if (offCenter && clippedAny) {
    suggestedAction = 'recenter_and_fit';
  } else if (clippedNear || viewportFillPct > sweetMax) {
    suggestedAction = 'dolly_out';
  } else if (viewportFillPct < sweetMin) {
    suggestedAction = 'dolly_in';
  } else {
    suggestedAction = 'recenter_and_fit';
  }

  report.status = status;
  report.viewportFillPct = viewportFillPct;
  report.widthFillPct = widthFillPct;
  report.heightFillPct = heightFillPct;
  report.areaFillPct = areaFillPct;
  report.withinSweetSpot = withinSweetSpot;
  report.clippedAny = clippedAny;
  report.clippedLeft = clippedLeft;
  report.clippedRight = clippedRight;
  report.clippedTop = clippedTop;
  report.clippedBottom = clippedBottom;
  report.clippedNear = clippedNear;
  report.clippedFar = clippedFar;
  report.currentDistanceM = currentDistanceM;
  report.recommendedDistanceM = recommendedDistanceM;
  report.distanceScaleFactor = distanceScaleFactor;
  report.recommendedOrthoZoom = recommendedOrthoZoom;
  report.ndcMinX = ndcMinX;
  report.ndcMaxX = ndcMaxX;
  report.ndcMinY = ndcMinY;
  report.ndcMaxY = ndcMaxY;
  report.centerOffsetNdcX = centerOffsetNdcX;
  report.centerOffsetNdcY = centerOffsetNdcY;
  report.suggestedAction = suggestedAction;

  return report;
}

/**
 * Formats a `FramingCoverageReport` into a deterministic `report.json`-compatible QA
 * artifact for autonomous Playwright/WebGPU visual inspection gates.
 */
export function buildFramingQaJsonReport(
  report: FramingCoverageReport,
  assetLabel = 'meraki_asset',
): FramingQaJsonReport {
  const round2 = (v: number): number => (Number.isFinite(v) ? Number(v.toFixed(2)) : 0);
  const round4 = (v: number): number => (Number.isFinite(v) ? Number(v.toFixed(4)) : 0);

  return {
    schema: report.schema,
    assetLabel,
    pass: report.status === 'PASS',
    status: report.status,
    metrics: {
      viewportFillPct: round2(report.viewportFillPct),
      widthFillPct: round2(report.widthFillPct),
      heightFillPct: round2(report.heightFillPct),
      areaFillPct: round2(report.areaFillPct),
      sweetSpotPct: [report.sweetSpotMinPct, report.sweetSpotMaxPct],
      withinSweetSpot: report.withinSweetSpot,
      currentDistanceM: round4(report.currentDistanceM),
      recommendedDistanceM: round4(report.recommendedDistanceM),
      distanceScaleFactor: round4(report.distanceScaleFactor),
      recommendedOrthoZoom:
        report.recommendedOrthoZoom !== null ? round4(report.recommendedOrthoZoom) : null,
      centerOffsetNdc: [round4(report.centerOffsetNdcX), round4(report.centerOffsetNdcY)],
    },
    clipping: {
      any: report.clippedAny,
      left: report.clippedLeft,
      right: report.clippedRight,
      top: report.clippedTop,
      bottom: report.clippedBottom,
      near: report.clippedNear,
      far: report.clippedFar,
    },
    suggestedAction: report.suggestedAction,
  };
}
