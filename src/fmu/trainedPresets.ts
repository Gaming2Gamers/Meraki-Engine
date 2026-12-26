/**
 * Canonical read-only registry of GPU-trained Gemmai ∞ Hardware `.FMU` archives
 * stored under `exports/fmu/`, plus strict path-traversal and allowlist guards
 * shared by `server.ts`, `FmuCoSimInspectorDrawer.tsx`, and test suites.
 */

export type TrainedFmuCategory = 'openarm' | 'spine' | 'bimanual' | 'humanoid' | 'custom';

export interface CanonicalTrainedFmuSpec {
  readonly filename: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly architectureSummary: string;
  readonly category: TrainedFmuCategory;
  readonly dof: number;
  readonly sortOrder: number;
  readonly defaultPosRmseReductionPct: number;
  readonly defaultVelRmseReductionPct: number;
  readonly defaultPeakJointPosRmseReductionPct: number | null;
  readonly defaultPeakJointLabel: string | null;
  readonly defaultSpectralBound: number;
  readonly defaultGpu: string;
  readonly defaultModelVersion: string;
  readonly wasmHz: number;
}

export interface TrainedFmuPresetMeta {
  filename: string;
  label: string;
  shortLabel: string;
  description: string;
  architectureSummary: string;
  sizeBytes: number;
  dof: number | null;
  category: TrainedFmuCategory;
  badge: string;
  posRmseReductionPct: number | null;
  velRmseReductionPct: number | null;
  peakJointPosRmseReductionPct: number | null;
  peakJointLabel: string | null;
  spectralBound: number | null;
  gpu: string | null;
  modelVersion: string | null;
  wasmHz: number;
  wasmVerified144Hz: boolean;
  trained: boolean;
  modifiedAtIso: string;
  downloadUrl: string;
  sortOrder: number;
}

export const SAFE_FMU_FILENAME_REGEX = /^[a-zA-Z0-9._-]+\.fmu$/;

export const GEMMAI_TRAINED_FMU_CATALOG: ReadonlyArray<CanonicalTrainedFmuSpec> = [
  {
    filename: 'gemmai_bimanual_17dof_openarm_spine_trained.fmu',
    label: '17-DOF Bimanual OpenArm + Spine',
    shortLabel: '17-DOF Bimanual',
    description:
      'Bespoke Gemmai ∞ dual 8-DOF SteadyWin OpenArm (CAN 1..8 & 11..18) + 1220 mm HGR20 torso lift spine NeuralFMU',
    architectureSummary: 'Dual 8-DOF OpenArm + 1220 mm HGR20 Spine · 144 Hz WASM',
    category: 'bimanual',
    dof: 17,
    sortOrder: 10,
    defaultPosRmseReductionPct: 97.264,
    defaultVelRmseReductionPct: 96.227,
    defaultPeakJointPosRmseReductionPct: 99.516,
    defaultPeakJointLabel: 'l_openarm_can18_gripper',
    defaultSpectralBound: 7.863485,
    defaultGpu: 'Tesla T4 CUDA',
    defaultModelVersion: '1.0.1',
    wasmHz: 144,
  },
  {
    filename: 'gemmai_humanoid_23dof_mujoco_residual_trained.fmu',
    label: '23-DOF MuJoCo Humanoid NeuralODE',
    shortLabel: '23-DOF Humanoid',
    description:
      'Bespoke 23-DOF real MuJoCo coupled humanoid NeuralODE residual with up to -63.9% gravity-joint RMSE reduction',
    architectureSummary: 'Real MuJoCo Coupled Humanoid NeuralODE · up to -63.9% gravity joints',
    category: 'humanoid',
    dof: 23,
    sortOrder: 20,
    defaultPosRmseReductionPct: 29.246,
    defaultVelRmseReductionPct: 20.355,
    defaultPeakJointPosRmseReductionPct: 63.916,
    defaultPeakJointLabel: 'gravity joints',
    defaultSpectralBound: 7.554182,
    defaultGpu: 'Tesla T4 CUDA · MuJoCo 4.2',
    defaultModelVersion: '1.0.1',
    wasmHz: 144,
  },
  {
    filename: 'gemmai_openarm_7dof_a100_trained.fmu',
    label: '7-DOF SteadyWin OpenArm',
    shortLabel: '7-DOF OpenArm',
    description:
      'Bespoke Gemmai ∞ 7-DOF SteadyWin OpenArm CAN actuator chain with spectral-norm neural residual',
    architectureSummary: '7-DOF SteadyWin OpenArm CAN Chain · 144 Hz WASM',
    category: 'openarm',
    dof: 7,
    sortOrder: 30,
    defaultPosRmseReductionPct: 98.442,
    defaultVelRmseReductionPct: 98.014,
    defaultPeakJointPosRmseReductionPct: null,
    defaultPeakJointLabel: null,
    defaultSpectralBound: 7.075738,
    defaultGpu: 'CUDA Trained',
    defaultModelVersion: '1.0.1',
    wasmHz: 144,
  },
  {
    filename: 'gemmai_hgr20_spine_1220mm_a100_trained.fmu',
    label: '1220mm HGR20 Torso Lift Spine',
    shortLabel: '1220mm Spine',
    description:
      'Bespoke Gemmai ∞ 1220 mm HGR20 linear torso lift rail with NEMA 23 brake limits & drag-chain friction residual',
    architectureSummary: '1220 mm HGR20 Linear Rail + NEMA 23 Brake · 144 Hz WASM',
    category: 'spine',
    dof: 1,
    sortOrder: 40,
    defaultPosRmseReductionPct: 98.316,
    defaultVelRmseReductionPct: 97.746,
    defaultPeakJointPosRmseReductionPct: null,
    defaultPeakJointLabel: null,
    defaultSpectralBound: 7.592465,
    defaultGpu: 'CUDA Trained',
    defaultModelVersion: '1.0.1',
    wasmHz: 144,
  },
] as const;

export const CANONICAL_TRAINED_FMU_BY_FILENAME: ReadonlyMap<string, CanonicalTrainedFmuSpec> =
  new Map(GEMMAI_TRAINED_FMU_CATALOG.map((spec) => [spec.filename, spec]));

export const CANONICAL_TRAINED_FMU_FILENAMES: ReadonlySet<string> = new Set(
  GEMMAI_TRAINED_FMU_CATALOG.map((spec) => spec.filename),
);

/**
 * Strict single-segment `.fmu` filename check (rejects path separators, leading dot,
 * `..` sequences, control chars, and non-`.fmu` extensions).
 */
export function isSafeFmuFilename(filename: string): boolean {
  if (typeof filename !== 'string' || filename.length === 0 || filename.length > 180) {
    return false;
  }
  if (!SAFE_FMU_FILENAME_REGEX.test(filename)) {
    return false;
  }
  if (filename.startsWith('.') || filename.includes('..')) {
    return false;
  }
  if (filename.includes('/') || filename.includes('\\') || filename.includes('\0')) {
    return false;
  }
  return true;
}

/**
 * Inspects a raw HTTP request URL or path segment for encoded or raw directory traversal
 * sequences (`..`, `%2e`, `%2f`, `%5c`, `\\`, NUL bytes).
 */
export function hasPathTraversalTokens(rawUrlOrSegment: string): boolean {
  if (typeof rawUrlOrSegment !== 'string') {
    return true;
  }
  const lower = rawUrlOrSegment.toLowerCase();
  return (
    lower.includes('..') ||
    lower.includes('\\') ||
    lower.includes('%2e') ||
    lower.includes('%2f') ||
    lower.includes('%5c') ||
    lower.includes('%00') ||
    lower.includes('\0')
  );
}
