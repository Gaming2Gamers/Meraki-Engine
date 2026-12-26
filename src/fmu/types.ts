/**
 * Canonical FMI 3.0 + FMI-LS-WASM NeuralFMU shared types and ValueReference map
 * for Meraki Genesis Forge ∞ / Gemmai Co-Sim.
 *
 * All valueReference mappings, physics parameter schemas, and safetensors
 * contracts match the Rust WASM kernel (`src/fmu/kernel/`), TypeScript
 * packager (`src/fmu/fmuPackager.ts`), browser inspector, and Python
 * sim-to-real trainer (`tools/gemmai_neural_fmu_trainer.py`) byte-for-byte.
 */

export const FMI3_VERSION = '3.0' as const;
export const FMI_LS_WASM_NAME = 'org.modelica.fmi-ls-wasm' as const;
export const FMI_LS_WASM_VERSION = '0.1.0' as const;
export const FMI_LS_WASM_DESCRIPTION = 'FMI Layered Standard for WebAssembly' as const;
export const GEMMAI_FMU_GENERATION_TOOL = 'Meraki Genesis Forge ∞ / Gemmai Co-Sim v1.0' as const;
export const GEMMAI_FMU_PHYSICS_SCHEMA = 'gemmai_fmu_physics_v1' as const;
export const GEMMAI_NEURAL_FMU_FORMAT = 'gemmai_neural_fmu_v1' as const;

export const FMU_MIN_DOF = 1;
export const FMU_MAX_DOF = 92;
export const FMU_MLP_HIDDEN_DIM = 64;

export const FMU_DEFAULT_FIXED_STEP_SIZE = 0.006944444;
export const FMU_DEFAULT_SUBSTEPS = 4;
export const FMU_DEFAULT_GRAVITY = 9.80665;
export const FMU_DEFAULT_MAX_VEL = 50.0;
export const FMU_DEFAULT_MAX_ACC = 500.0;

export const FMU_RESOURCE_KIND_PHYSICS_PARAMS = 1 as const;
export const FMU_RESOURCE_KIND_NEURAL_RESIDUAL = 2 as const;

/** FMI 3.0 status codes (`fmi3Status`). */
export const FMI3_STATUS = {
  OK: 0,
  WARNING: 1,
  DISCARD: 2,
  ERROR: 3,
  FATAL: 4,
} as const;

export type Fmi3StatusCode = (typeof FMI3_STATUS)[keyof typeof FMI3_STATUS];

/**
 * Deterministic FMI 3.0 uint32 valueReference map supporting N = 1..92 DOFs.
 * Each indexed block spans [BASE, BASE + N - 1] inside a 100-wide stride.
 */
export const FMU_VR = {
  NEURAL_RESIDUAL_ALPHA: 0,
  CONTACT_IMPULSE_FOLEY: 1,
  U_TORQUE_BASE: 100,
  U_TARGET_POS_BASE: 200,
  Q_POS_BASE: 300,
  Q_VEL_BASE: 400,
  Q_ACC_BASE: 500,
  RESIDUAL_DELTA_BASE: 600,
  PARAM_MASS_BASE: 1000,
  PARAM_INERTIA_BASE: 1100,
  PARAM_DAMPING_BASE: 1200,
  PARAM_COULOMB_FRICTION_BASE: 1300,
  PARAM_VISCOUS_FRICTION_BASE: 1400,
  PARAM_Q_MIN_BASE: 1500,
  PARAM_Q_MAX_BASE: 1600,
  PARAM_STIFFNESS_BASE: 1700,
} as const;

export function assertValidDofIndex(index: number, dof: number = FMU_MAX_DOF): void {
  if (!Number.isInteger(index) || index < 0 || index >= dof || dof > FMU_MAX_DOF) {
    throw new RangeError(
      `Invalid FMU DOF index ${index} (expected integer in [0, ${Math.min(dof, FMU_MAX_DOF) - 1}])`,
    );
  }
}

export const getVrUTorque = (i: number): number => FMU_VR.U_TORQUE_BASE + i;
export const getVrUTargetPos = (i: number): number => FMU_VR.U_TARGET_POS_BASE + i;
export const getVrQPos = (i: number): number => FMU_VR.Q_POS_BASE + i;
export const getVrQVel = (i: number): number => FMU_VR.Q_VEL_BASE + i;
export const getVrQAcc = (i: number): number => FMU_VR.Q_ACC_BASE + i;
export const getVrResidualDelta = (i: number): number => FMU_VR.RESIDUAL_DELTA_BASE + i;
export const getVrParamMass = (i: number): number => FMU_VR.PARAM_MASS_BASE + i;
export const getVrParamInertia = (i: number): number => FMU_VR.PARAM_INERTIA_BASE + i;
export const getVrParamDamping = (i: number): number => FMU_VR.PARAM_DAMPING_BASE + i;
export const getVrParamCoulombFriction = (i: number): number =>
  FMU_VR.PARAM_COULOMB_FRICTION_BASE + i;
export const getVrParamViscousFriction = (i: number): number =>
  FMU_VR.PARAM_VISCOUS_FRICTION_BASE + i;
export const getVrParamQMin = (i: number): number => FMU_VR.PARAM_Q_MIN_BASE + i;
export const getVrParamQMax = (i: number): number => FMU_VR.PARAM_Q_MAX_BASE + i;
export const getVrParamStiffness = (i: number): number => FMU_VR.PARAM_STIFFNESS_BASE + i;

export type FmuIntegratorKind = 'rk4' | 'semi_implicit_euler';

export type FmuPhysicsPresetId =
  | 'custom_recipe'
  | 'single_dof_damped_actuator'
  | 'gemmai_openarm_7dof'
  | 'gemmai_hgr20_spine_1220mm'
  | 'gemmai_bimanual_17dof_openarm_spine'
  | 'gemmai_humanoid_23dof_mujoco_residual'
  | (string & {});

/** Canonical schema for `resources/physics_params.json`. */
export interface FmuPhysicsParams {
  schema: typeof GEMMAI_FMU_PHYSICS_SCHEMA;
  dof: number;
  integrator: FmuIntegratorKind;
  substeps: number;
  fixedInternalStepSize: number;
  gravity: number;
  energyClampMaxVel: number;
  energyClampMaxAcc: number;
  mass: number[];
  inertiaDiag: number[];
  damping: number[];
  coulombFriction: number[];
  viscousFriction: number[];
  stiffness: number[];
  qMin: number[];
  qMax: number[];
  maxTorque: number[];
  qPosInit: number[];
  qVelInit: number[];
  jointNames: string[];
  preset: string;
}

export type SafetensorsDType = 'F32';

export interface SafetensorsHeaderEntry {
  dtype: SafetensorsDType;
  shape: number[];
  data_offsets: [number, number];
}

export type SafetensorsMetadata = Record<string, string>;

export interface SafetensorsTensorRecord {
  dtype: SafetensorsDType;
  shape: number[];
  data: Float32Array;
}

export type SafetensorsTensorMap = Record<string, SafetensorsTensorRecord>;

export interface DecodedSafetensors {
  metadata: SafetensorsMetadata;
  tensors: SafetensorsTensorMap;
  headerByteLength: number;
  totalByteLength: number;
}

export interface NeuralResidualValidationResult {
  valid: boolean;
  dof: number;
  dIn: number;
  dOut: number;
  hiddenDim: number;
  errors: string[];
}

export type Fmi3Causality =
  | 'parameter'
  | 'calculatedParameter'
  | 'input'
  | 'output'
  | 'local'
  | 'independent';

export type Fmi3Variability =
  | 'constant'
  | 'fixed'
  | 'tunable'
  | 'discrete'
  | 'continuous';

export interface Fmi3ModelVariable {
  name: string;
  valueReference: number;
  causality: Fmi3Causality;
  variability: Fmi3Variability;
  type: 'Float64';
  start?: number;
  min?: number;
  max?: number;
  unit?: string;
  description?: string;
  dofIndex?: number;
}

export interface FmuModelDescriptionSpec {
  modelName: string;
  modelIdentifier: string;
  instantiationToken?: string;
  seed?: string | number;
  version?: string;
  generationDateAndTime?: string;
  generationTool?: string;
  description?: string;
  physicsParams: FmuPhysicsParams;
}

export interface ParsedModelDescription {
  fmiVersion: string;
  modelName: string;
  modelIdentifier: string;
  instantiationToken: string;
  version: string;
  generationTool: string;
  generationDateAndTime: string;
  fixedInternalStepSize: number;
  canHandleVariableCommunicationStepSize: boolean;
  canGetAndSetFMUState: boolean;
  hasEventMode: boolean;
  variables: Fmi3ModelVariable[];
  outputs: number[];
  initialUnknowns: number[];
  valid: boolean;
  errors: string[];
}

export interface ParsedFmiLsWasmManifest {
  fmiLsName: string;
  fmiLsVersion: string;
  fmiLsDescription: string;
  wasmBinaryPath: string;
  valid: boolean;
  errors: string[];
}

export interface PackageFmuOptions {
  modelName: string;
  modelIdentifier?: string;
  recipe: Record<string, unknown>;
  glbBytes: Uint8Array;
  physicsParams: FmuPhysicsParams;
  neuralResidualBytes?: Uint8Array;
  wasmBytes?: Uint8Array;
  version?: string;
  seed?: string | number;
  description?: string;
  generationDateAndTime?: string;
}

export interface PackageFmuResult {
  fmuBytes: Uint8Array;
  blob?: Blob;
  filename: string;
  modelIdentifier: string;
  instantiationToken: string;
  entryPaths: string[];
  packagingMs: number;
  modelDescriptionXml: string;
  manifestXml: string;
  physicsParams: FmuPhysicsParams;
}

export interface UnpackedFmuArchive {
  modelIdentifier: string;
  entryPaths: string[];
  modelDescriptionXml: string;
  modelDescription: ParsedModelDescription;
  manifestXml: string;
  manifest: ParsedFmiLsWasmManifest;
  wasmBytes: Uint8Array;
  glbBytes: Uint8Array;
  merakiRecipeJson: string;
  merakiRecipe: Record<string, unknown> | null;
  physicsParamsJson: string;
  physicsParams: FmuPhysicsParams;
  neuralResidualBytes: Uint8Array;
  neuralResidual: DecodedSafetensors;
  validationErrors: string[];
  valid: boolean;
}

export interface FmuWasmLoadInput {
  wasmBytes: Uint8Array;
  physicsParamsJson?: string;
  physicsParams?: FmuPhysicsParams;
  neuralResidualBytes?: Uint8Array;
  modelIdentifier?: string;
  instantiationToken?: string;
  startTime?: number;
}

export interface FmuDoStepResult {
  status: Fmi3StatusCode;
  eventHandlingNeeded: boolean;
  terminateSimulation: boolean;
  earlyReturn: boolean;
  lastSuccessfulTime: number;
}

export interface FmuTelemetrySnapshot {
  time: number;
  dof: number;
  alpha: number;
  contactImpulseFoley: number;
  uTorque: number[];
  uTargetPos: number[];
  qPos: number[];
  qVel: number[];
  qAcc: number[];
  residualDelta: number[];
  maxResidualDelta: number;
}

/**
 * Reusable zero-GC typed telemetry frame populated in place at 144 Hz without
 * allocating per-tick JS arrays or snapshot objects.
 */
export interface FmuTelemetryFrame {
  time: number;
  dof: number;
  alpha: number;
  contactImpulseFoley: number;
  uTorque: Float64Array;
  uTargetPos: Float64Array;
  qPos: Float64Array;
  qVel: Float64Array;
  qAcc: Float64Array;
  residualDelta: Float64Array;
  maxResidualDelta: number;
}

export interface DualTraceSample {
  time: number;
  analyticalQPos: number;
  hybridQPos: number;
  analyticalQVel: number;
  hybridQVel: number;
  residualDelta: number;
  contactImpulseFoley: number;
}

export interface DualTraceStepResult {
  time: number;
  analytical: FmuTelemetrySnapshot;
  hybrid: FmuTelemetrySnapshot;
  maxResidualDelta: number;
  contactImpulseFoley: number;
}

export interface DualTraceStepView {
  time: number;
  analytical: FmuTelemetryFrame;
  hybrid: FmuTelemetryFrame;
  maxResidualDelta: number;
  contactImpulseFoley: number;
}

export interface FmuWasmInstanceLike {
  readonly fmiVersion: string;
  readonly handle: number;
  readonly dof: number;
  readonly physicsParams: FmuPhysicsParams;
  readonly modelIdentifier: string;
  readonly currentTime: number;
  readonly isTerminated: boolean;
  readonly isFreed: boolean;
  getVersion(): string;
  setFloat64(vr: number, value: number): void;
  getFloat64(vr: number): number;
  setFloat64Batch(vrs: ArrayLike<number>, values: ArrayLike<number>): void;
  getFloat64Batch(vrs: ArrayLike<number>): Float64Array;
  getFloat64BatchInto(vrs: ArrayLike<number>, out: Float64Array): void;
  doStep(
    currentCommPoint: number,
    commStepSize: number,
    noSetFmuStatePrior?: boolean,
  ): FmuDoStepResult;
  getFmuState(existingStateHandle?: number): number;
  setFmuState(stateHandle: number): void;
  freeFmuState(stateHandle: number): void;
  terminate(): void;
  free(): void;
  readTelemetrySnapshot(): FmuTelemetrySnapshot;
  readTelemetryInto(target: FmuTelemetryFrame): void;
}

export interface DualTraceRunner {
  readonly dof: number;
  readonly physicsParams: FmuPhysicsParams;
  readonly analytical: FmuWasmInstanceLike;
  readonly hybrid: FmuWasmInstanceLike;
  getTime(): number;
  getAlpha(): number;
  setAlpha(alpha: number): void;
  setInput(vr: number, value: number): void;
  setInputsBatch(vrs: ArrayLike<number>, values: ArrayLike<number>): void;
  setParameter(vr: number, value: number): void;
  setFloat64OnBoth(vr: number, value: number): void;
  step(dt: number): DualTraceStepResult;
  stepInPlace(dt: number): DualTraceStepView;
  readSnapshots(): DualTraceStepResult;
  readSnapshotsInPlace(): DualTraceStepView;
  reset(): void;
  dispose(): void;
}

export interface FmuRoundtripReport {
  passed: boolean;
  fmiVersion: string;
  modelIdentifier: string;
  packagingMs: number;
  entryPaths: string[];
  stepsExecuted: number;
  simulatedSeconds: number;
  analyticalFinalQPos: number;
  hybridFinalQPos: number;
  analyticalFinalQVel: number;
  hybridFinalQVel: number;
  maxResidualDelta: number;
  positionDivergence: number;
  stateReplayExactMatch: boolean;
  errors: string[];
}
