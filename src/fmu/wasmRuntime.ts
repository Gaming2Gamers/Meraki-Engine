/**
 * FMI 3.0 + FMI-LS-WASM WebAssembly Runtime Host & Lockstep Dual-Trace Runner
 * for Meraki Genesis Forge ∞ / Gemmai Co-Sim.
 *
 * Loads any compiled `meraki_neural_cosim.wasm` binary (via `WebAssembly.instantiate`),
 * registers `resources/physics_params.json` + `resources/neural_residual.safetensors`,
 * executes the full FMI 3.0 lifecycle (`fmi3GetVersion`, `fmi3InstantiateCoSimulation`,
 * `fmi3EnterInitializationMode`, `fmi3ExitInitializationMode`, `fmi3SetFloat64`,
 * `fmi3GetFloat64`, `fmi3DoStep`, `fmi3GetFMUState`, `fmi3SetFMUState`,
 * `fmi3FreeFMUState`, `fmi3Terminate`, `fmi3FreeInstance`), and powers zero-allocation
 * 144 Hz browser & Node.js stepping.
 */

import {
  FMI3_STATUS,
  FMU_MAX_DOF,
  FMU_MIN_DOF,
  FMU_RESOURCE_KIND_NEURAL_RESIDUAL,
  FMU_RESOURCE_KIND_PHYSICS_PARAMS,
  FMU_VR,
  type DualTraceRunner,
  type DualTraceStepResult,
  type DualTraceStepView,
  type Fmi3StatusCode,
  type FmuDoStepResult,
  type FmuPhysicsParams,
  type FmuTelemetryFrame,
  type FmuTelemetrySnapshot,
  type FmuWasmLoadInput,
} from './types';

interface MerakiFmi3WasmExports {
  memory: WebAssembly.Memory;
  fmu_alloc(len: number): number;
  fmu_free(ptr: number, len: number): void;
  fmi3RegisterResource(kind: number, ptr: number, len: number): number;
  fmi3GetVersion(): number;
  fmi3InstantiateCoSimulation(
    instanceNamePtr: number,
    instantiationTokenPtr: number,
    resourcePathPtr: number,
    visible: number,
    loggingOn: number,
    eventModeUsed: number,
    earlyReturnAllowed: number,
    requiredIntermediateVrsPtr: number,
    nRequiredIntermediateVrs: number,
    instanceEnv: number,
    logMessage: number,
    intermediateUpdate: number,
  ): number;
  fmi3EnterInitializationMode(
    handle: number,
    toleranceDefined: number,
    tolerance: number,
    startTime: number,
    stopTimeDefined: number,
    stopTime: number,
  ): number;
  fmi3ExitInitializationMode(handle: number): number;
  fmi3SetFloat64(
    handle: number,
    vrsPtr: number,
    nVrs: number,
    valsPtr: number,
    nVals: number,
  ): number;
  fmi3GetFloat64(
    handle: number,
    vrsPtr: number,
    nVrs: number,
    valsPtr: number,
    nVals: number,
  ): number;
  fmi3DoStep(
    handle: number,
    currentCommPoint: number,
    commStepSize: number,
    noSetFmuStatePrior: number,
    eventHandlingNeededPtr: number,
    terminateSimPtr: number,
    earlyReturnPtr: number,
    lastSuccessfulTimePtr: number,
  ): number;
  fmi3GetFMUState(handle: number, stateOutPtr: number): number;
  fmi3SetFMUState(handle: number, stateHandle: number): number;
  fmi3FreeFMUState(handle: number, stateHandlePtr: number): number;
  fmi3Terminate(handle: number): number;
  fmi3FreeInstance(handle: number): void;
}

const REQUIRED_WASM_EXPORTS: ReadonlyArray<keyof MerakiFmi3WasmExports> = [
  'memory',
  'fmu_alloc',
  'fmu_free',
  'fmi3RegisterResource',
  'fmi3GetVersion',
  'fmi3InstantiateCoSimulation',
  'fmi3EnterInitializationMode',
  'fmi3ExitInitializationMode',
  'fmi3SetFloat64',
  'fmi3GetFloat64',
  'fmi3DoStep',
  'fmi3GetFMUState',
  'fmi3SetFMUState',
  'fmi3FreeFMUState',
  'fmi3Terminate',
  'fmi3FreeInstance',
];

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function readCString(memory: WebAssembly.Memory, ptr: number, maxLen: number = 256): string {
  if (ptr === 0) {
    return '';
  }
  const view = new Uint8Array(memory.buffer);
  let end = ptr;
  const limit = Math.min(view.byteLength, ptr + maxLen);
  while (end < limit && view[end] !== 0) {
    end += 1;
  }
  return textDecoder.decode(view.subarray(ptr, end));
}

function validateWasmExports(raw: WebAssembly.Exports): MerakiFmi3WasmExports {
  for (const name of REQUIRED_WASM_EXPORTS) {
    if (!(name in raw)) {
      throw new Error(
        `Loaded FMU WebAssembly binary is missing required FMI 3.0 export "${String(name)}"`,
      );
    }
  }
  const exportsObj = raw as unknown as MerakiFmi3WasmExports;
  if (!(exportsObj.memory instanceof WebAssembly.Memory)) {
    throw new Error('Loaded FMU WebAssembly binary must export linear WebAssembly.Memory');
  }
  return exportsObj;
}

function assertStatusOk(status: number, opName: string): Fmi3StatusCode {
  if (status === FMI3_STATUS.OK || status === FMI3_STATUS.WARNING) {
    return status as Fmi3StatusCode;
  }
  throw new Error(`FMI 3.0 ${opName} failed with fmi3Status=${status}`);
}

/**
 * High-performance typed host wrapper around a compiled FMI 3.0 NeuralFMU
 * WebAssembly instance. Pre-allocates linear-memory scratch slots so 144 Hz
 * `doStep` and `readTelemetrySnapshot` execute with zero allocator churn.
 */
export class FmuWasmInstance {
  public readonly fmiVersion: string;
  public readonly handle: number;
  public readonly dof: number;
  public readonly physicsParams: FmuPhysicsParams;
  public readonly modelIdentifier: string;

  private readonly exports: MerakiFmi3WasmExports;
  private readonly scratchCapacity: number;
  private readonly vrScratchPtr: number;
  private readonly valScratchPtr: number;
  private readonly stepScratchPtr: number; // 3 * i32 (12 B) + pad (4 B) + 1 * f64 (8 B) + 1 * u32 state (4 B) = 32 B
  private readonly telemetryVrs: Uint32Array;
  private readonly telemetryValuesScratch: Float64Array;
  private readonly savedStateTimes = new Map<number, number>();
  private cachedMemoryBuffer: ArrayBufferLike | null = null;
  private vrScratchView: Uint32Array | null = null;
  private valScratchView: Float64Array | null = null;
  private stepDataView: DataView | null = null;
  private _currentTime: number;
  private _terminated = false;
  private _freed = false;

  private constructor(
    exportsObj: MerakiFmi3WasmExports,
    handle: number,
    fmiVersion: string,
    physicsParams: FmuPhysicsParams,
    modelIdentifier: string,
    startTime: number,
  ) {
    this.exports = exportsObj;
    this.handle = handle;
    this.fmiVersion = fmiVersion;
    this.physicsParams = physicsParams;
    this.dof = physicsParams.dof;
    this.modelIdentifier = modelIdentifier;
    this._currentTime = startTime;

    // Build canonical telemetry VR list: [alpha, contact, u_torque[0..N], u_target[0..N], q_pos[0..N], q_vel[0..N], q_acc[0..N], residual_delta[0..N]]
    const totalTelemetryVrs = 2 + 6 * this.dof;
    this.telemetryVrs = new Uint32Array(totalTelemetryVrs);
    this.telemetryValuesScratch = new Float64Array(totalTelemetryVrs);
    let idx = 0;
    this.telemetryVrs[idx++] = FMU_VR.NEURAL_RESIDUAL_ALPHA;
    this.telemetryVrs[idx++] = FMU_VR.CONTACT_IMPULSE_FOLEY;
    for (let i = 0; i < this.dof; i += 1) {
      this.telemetryVrs[idx++] = FMU_VR.U_TORQUE_BASE + i;
    }
    for (let i = 0; i < this.dof; i += 1) {
      this.telemetryVrs[idx++] = FMU_VR.U_TARGET_POS_BASE + i;
    }
    for (let i = 0; i < this.dof; i += 1) {
      this.telemetryVrs[idx++] = FMU_VR.Q_POS_BASE + i;
    }
    for (let i = 0; i < this.dof; i += 1) {
      this.telemetryVrs[idx++] = FMU_VR.Q_VEL_BASE + i;
    }
    for (let i = 0; i < this.dof; i += 1) {
      this.telemetryVrs[idx++] = FMU_VR.Q_ACC_BASE + i;
    }
    for (let i = 0; i < this.dof; i += 1) {
      this.telemetryVrs[idx++] = FMU_VR.RESIDUAL_DELTA_BASE + i;
    }

    this.scratchCapacity = Math.max(totalTelemetryVrs, 32);
    this.vrScratchPtr = this.exports.fmu_alloc(this.scratchCapacity * 4);
    this.valScratchPtr = this.exports.fmu_alloc(this.scratchCapacity * 8);
    this.stepScratchPtr = this.exports.fmu_alloc(32);

    if (this.vrScratchPtr === 0 || this.valScratchPtr === 0 || this.stepScratchPtr === 0) {
      throw new Error('Failed to allocate linear memory scratch buffers in FMU WASM instance');
    }

    this.ensureMemoryViews();
  }

  /**
   * Keeps cached typed views pinned to WASM linear memory without per-call heap
   * allocations, refreshing automatically if WASM `memory.grow()` detaches the buffer.
   */
  private ensureMemoryViews(): {
    vrView: Uint32Array;
    valView: Float64Array;
    stepView: DataView;
  } {
    const buf = this.exports.memory.buffer;
    if (
      this.cachedMemoryBuffer !== buf ||
      !this.vrScratchView ||
      !this.valScratchView ||
      !this.stepDataView
    ) {
      this.cachedMemoryBuffer = buf;
      this.vrScratchView = new Uint32Array(buf, this.vrScratchPtr, this.scratchCapacity);
      this.valScratchView = new Float64Array(buf, this.valScratchPtr, this.scratchCapacity);
      this.stepDataView = new DataView(buf);
    }
    return {
      vrView: this.vrScratchView,
      valView: this.valScratchView,
      stepView: this.stepDataView,
    };
  }

  /**
   * Instantiates and initializes an FMI 3.0 Co-Simulation WASM kernel from raw
   * `.wasm` bytes, `physics_params.json`, and `neural_residual.safetensors`.
   */
  public static async create(input: FmuWasmLoadInput): Promise<FmuWasmInstance> {
    if (!input.wasmBytes || input.wasmBytes.byteLength < 8) {
      throw new Error('Invalid FMU WebAssembly binary (buffer missing or < 8 bytes)');
    }
    if (
      input.wasmBytes[0] !== 0x00 ||
      input.wasmBytes[1] !== 0x61 ||
      input.wasmBytes[2] !== 0x73 ||
      input.wasmBytes[3] !== 0x6d
    ) {
      throw new Error('Invalid FMU WebAssembly magic header (expected \\0asm)');
    }

    const physicsJson =
      input.physicsParamsJson ??
      (input.physicsParams ? JSON.stringify(input.physicsParams) : undefined);
    if (!physicsJson) {
      throw new Error('FmuWasmInstance.create requires physicsParamsJson or physicsParams');
    }

    const parsedPhysics: FmuPhysicsParams =
      input.physicsParams ?? (JSON.parse(physicsJson) as FmuPhysicsParams);

    if (
      !Number.isInteger(parsedPhysics.dof) ||
      parsedPhysics.dof < FMU_MIN_DOF ||
      parsedPhysics.dof > FMU_MAX_DOF
    ) {
      throw new RangeError(
        `Invalid physics_params.json dof=${parsedPhysics.dof} (expected [${FMU_MIN_DOF}, ${FMU_MAX_DOF}])`,
      );
    }

    const instantiated = await WebAssembly.instantiate(toArrayBuffer(input.wasmBytes), {});
    const exportsObj = validateWasmExports(instantiated.instance.exports);

    const versionPtr = exportsObj.fmi3GetVersion();
    const fmiVersion = readCString(exportsObj.memory, versionPtr);
    if (fmiVersion !== '3.0') {
      throw new Error(`Unexpected FMI version "${fmiVersion}" from WASM kernel (expected "3.0")`);
    }

    // Register resources/physics_params.json (kind = 1)
    const physicsBytes = textEncoder.encode(physicsJson);
    const physPtr = exportsObj.fmu_alloc(physicsBytes.byteLength);
    if (physPtr === 0) {
      throw new Error('Failed to allocate WASM buffer for physics_params.json');
    }
    try {
      new Uint8Array(exportsObj.memory.buffer, physPtr, physicsBytes.byteLength).set(physicsBytes);
      assertStatusOk(
        exportsObj.fmi3RegisterResource(
          FMU_RESOURCE_KIND_PHYSICS_PARAMS,
          physPtr,
          physicsBytes.byteLength,
        ),
        'fmi3RegisterResource(physics_params.json)',
      );
    } finally {
      exportsObj.fmu_free(physPtr, physicsBytes.byteLength);
    }

    // Register resources/neural_residual.safetensors (kind = 2) if provided
    if (input.neuralResidualBytes && input.neuralResidualBytes.byteLength > 0) {
      const nnBytes = input.neuralResidualBytes;
      const nnPtr = exportsObj.fmu_alloc(nnBytes.byteLength);
      if (nnPtr === 0) {
        throw new Error('Failed to allocate WASM buffer for neural_residual.safetensors');
      }
      try {
        new Uint8Array(exportsObj.memory.buffer, nnPtr, nnBytes.byteLength).set(nnBytes);
        assertStatusOk(
          exportsObj.fmi3RegisterResource(
            FMU_RESOURCE_KIND_NEURAL_RESIDUAL,
            nnPtr,
            nnBytes.byteLength,
          ),
          'fmi3RegisterResource(neural_residual.safetensors)',
        );
      } finally {
        exportsObj.fmu_free(nnPtr, nnBytes.byteLength);
      }
    }

    const modelIdentifier = input.modelIdentifier ?? 'gemmai_neural_fmu';
    const token = input.instantiationToken ?? '00000000-0000-0000-0000-000000000000';
    const nameBytes = textEncoder.encode(`${modelIdentifier}\0`);
    const tokenBytes = textEncoder.encode(`${token}\0`);
    const resPathBytes = textEncoder.encode('resources\0');

    const namePtr = exportsObj.fmu_alloc(nameBytes.byteLength);
    const tokenPtr = exportsObj.fmu_alloc(tokenBytes.byteLength);
    const resPathPtr = exportsObj.fmu_alloc(resPathBytes.byteLength);
    let handle = 0;
    try {
      new Uint8Array(exportsObj.memory.buffer, namePtr, nameBytes.byteLength).set(nameBytes);
      new Uint8Array(exportsObj.memory.buffer, tokenPtr, tokenBytes.byteLength).set(tokenBytes);
      new Uint8Array(exportsObj.memory.buffer, resPathPtr, resPathBytes.byteLength).set(
        resPathBytes,
      );

      handle = exportsObj.fmi3InstantiateCoSimulation(
        namePtr,
        tokenPtr,
        resPathPtr,
        0, // visible
        0, // loggingOn
        0, // eventModeUsed
        0, // earlyReturnAllowed
        0, // requiredIntermediateVariables
        0, // nRequiredIntermediateVariables
        0, // instanceEnvironment
        0, // logMessage
        0, // intermediateUpdate
      );
    } finally {
      exportsObj.fmu_free(namePtr, nameBytes.byteLength);
      exportsObj.fmu_free(tokenPtr, tokenBytes.byteLength);
      exportsObj.fmu_free(resPathPtr, resPathBytes.byteLength);
    }

    if (handle === 0) {
      throw new Error('fmi3InstantiateCoSimulation returned null handle (0)');
    }

    const startTime = input.startTime ?? 0.0;
    assertStatusOk(
      exportsObj.fmi3EnterInitializationMode(handle, 0, 0.0, startTime, 0, 0.0),
      'fmi3EnterInitializationMode',
    );
    assertStatusOk(
      exportsObj.fmi3ExitInitializationMode(handle),
      'fmi3ExitInitializationMode',
    );

    return new FmuWasmInstance(
      exportsObj,
      handle,
      fmiVersion,
      parsedPhysics,
      modelIdentifier,
      startTime,
    );
  }

  public get currentTime(): number {
    return this._currentTime;
  }

  public get isTerminated(): boolean {
    return this._terminated;
  }

  public get isFreed(): boolean {
    return this._freed;
  }

  private assertActive(): void {
    if (this._freed) {
      throw new Error('FmuWasmInstance has already been freed');
    }
  }

  public getVersion(): string {
    this.assertActive();
    return readCString(this.exports.memory, this.exports.fmi3GetVersion());
  }

  public setFloat64(vr: number, value: number): void {
    this.assertActive();
    const { vrView, valView } = this.ensureMemoryViews();
    vrView[0] = vr >>> 0;
    valView[0] = value;
    assertStatusOk(
      this.exports.fmi3SetFloat64(this.handle, this.vrScratchPtr, 1, this.valScratchPtr, 1),
      `fmi3SetFloat64(vr=${vr})`,
    );
  }

  public getFloat64(vr: number): number {
    this.assertActive();
    const { vrView } = this.ensureMemoryViews();
    vrView[0] = vr >>> 0;
    assertStatusOk(
      this.exports.fmi3GetFloat64(this.handle, this.vrScratchPtr, 1, this.valScratchPtr, 1),
      `fmi3GetFloat64(vr=${vr})`,
    );
    return this.ensureMemoryViews().valView[0];
  }

  public setFloat64Batch(vrs: ArrayLike<number>, values: ArrayLike<number>): void {
    this.assertActive();
    const n = vrs.length;
    if (n !== values.length) {
      throw new Error(`setFloat64Batch length mismatch: vrs=${n}, values=${values.length}`);
    }
    if (n === 0) {
      return;
    }

    if (n <= this.scratchCapacity) {
      const { vrView, valView } = this.ensureMemoryViews();
      for (let i = 0; i < n; i += 1) {
        vrView[i] = vrs[i] >>> 0;
        valView[i] = values[i];
      }
      assertStatusOk(
        this.exports.fmi3SetFloat64(this.handle, this.vrScratchPtr, n, this.valScratchPtr, n),
        'fmi3SetFloat64Batch',
      );
      return;
    }

    const vrPtr = this.exports.fmu_alloc(n * 4);
    const valPtr = this.exports.fmu_alloc(n * 8);
    if (vrPtr === 0 || valPtr === 0) {
      if (vrPtr !== 0) this.exports.fmu_free(vrPtr, n * 4);
      if (valPtr !== 0) this.exports.fmu_free(valPtr, n * 8);
      throw new Error('Failed to allocate batch buffer in FMU WASM linear memory');
    }
    try {
      const vrView = new Uint32Array(this.exports.memory.buffer, vrPtr, n);
      const valView = new Float64Array(this.exports.memory.buffer, valPtr, n);
      for (let i = 0; i < n; i += 1) {
        vrView[i] = vrs[i] >>> 0;
        valView[i] = values[i];
      }
      assertStatusOk(
        this.exports.fmi3SetFloat64(this.handle, vrPtr, n, valPtr, n),
        'fmi3SetFloat64Batch',
      );
    } finally {
      this.exports.fmu_free(vrPtr, n * 4);
      this.exports.fmu_free(valPtr, n * 8);
    }
  }

  public getFloat64BatchInto(vrs: ArrayLike<number>, out: Float64Array): void {
    this.assertActive();
    const n = vrs.length;
    if (out.length < n) {
      throw new RangeError(`getFloat64BatchInto output buffer too small (${out.length} < ${n})`);
    }
    if (n === 0) {
      return;
    }

    if (n <= this.scratchCapacity) {
      const { vrView } = this.ensureMemoryViews();
      for (let i = 0; i < n; i += 1) {
        vrView[i] = vrs[i] >>> 0;
      }
      assertStatusOk(
        this.exports.fmi3GetFloat64(this.handle, this.vrScratchPtr, n, this.valScratchPtr, n),
        'fmi3GetFloat64Batch',
      );
      const { valView } = this.ensureMemoryViews();
      for (let i = 0; i < n; i += 1) {
        out[i] = valView[i];
      }
      return;
    }

    const vrPtr = this.exports.fmu_alloc(n * 4);
    const valPtr = this.exports.fmu_alloc(n * 8);
    if (vrPtr === 0 || valPtr === 0) {
      if (vrPtr !== 0) this.exports.fmu_free(vrPtr, n * 4);
      if (valPtr !== 0) this.exports.fmu_free(valPtr, n * 8);
      throw new Error('Failed to allocate batch read buffer in FMU WASM linear memory');
    }
    try {
      const vrView = new Uint32Array(this.exports.memory.buffer, vrPtr, n);
      for (let i = 0; i < n; i += 1) {
        vrView[i] = vrs[i] >>> 0;
      }
      assertStatusOk(
        this.exports.fmi3GetFloat64(this.handle, vrPtr, n, valPtr, n),
        'fmi3GetFloat64Batch',
      );
      const valView = new Float64Array(this.exports.memory.buffer, valPtr, n);
      for (let i = 0; i < n; i += 1) {
        out[i] = valView[i];
      }
    } finally {
      this.exports.fmu_free(vrPtr, n * 4);
      this.exports.fmu_free(valPtr, n * 8);
    }
  }

  public getFloat64Batch(vrs: ArrayLike<number>): Float64Array {
    const result = new Float64Array(vrs.length);
    this.getFloat64BatchInto(vrs, result);
    return result;
  }

  public doStep(
    currentCommPoint: number,
    commStepSize: number,
    noSetFmuStatePrior: boolean = false,
  ): FmuDoStepResult {
    this.assertActive();
    const base = this.stepScratchPtr;
    const eventPtr = base;
    const termPtr = base + 4;
    const earlyPtr = base + 8;
    const lastTimePtr = base + 16; // 8-byte aligned

    const status = assertStatusOk(
      this.exports.fmi3DoStep(
        this.handle,
        currentCommPoint,
        commStepSize,
        noSetFmuStatePrior ? 1 : 0,
        eventPtr,
        termPtr,
        earlyPtr,
        lastTimePtr,
      ),
      'fmi3DoStep',
    );

    const { stepView } = this.ensureMemoryViews();
    const eventHandlingNeeded = stepView.getInt32(eventPtr, true) !== 0;
    const terminateSimulation = stepView.getInt32(termPtr, true) !== 0;
    const earlyReturn = stepView.getInt32(earlyPtr, true) !== 0;
    const lastSuccessfulTime = stepView.getFloat64(lastTimePtr, true);
    this._currentTime = lastSuccessfulTime;

    return {
      status,
      eventHandlingNeeded,
      terminateSimulation,
      earlyReturn,
      lastSuccessfulTime,
    };
  }

  /**
   * Zero-allocation fast-path step updating `this._currentTime` directly.
   * Used by `DualTraceRunner.stepInPlace()` during 144 Hz Co-Sim loops.
   */
  public doStepFast(
    currentCommPoint: number,
    commStepSize: number,
    noSetFmuStatePrior: boolean = false,
  ): number {
    this.assertActive();
    const base = this.stepScratchPtr;
    assertStatusOk(
      this.exports.fmi3DoStep(
        this.handle,
        currentCommPoint,
        commStepSize,
        noSetFmuStatePrior ? 1 : 0,
        base,
        base + 4,
        base + 8,
        base + 16,
      ),
      'fmi3DoStep',
    );
    const lastSuccessfulTime = this.ensureMemoryViews().stepView.getFloat64(base + 16, true);
    this._currentTime = lastSuccessfulTime;
    return lastSuccessfulTime;
  }

  public getFmuState(existingStateHandle: number = 0): number {
    this.assertActive();
    const statePtr = this.stepScratchPtr + 24;
    this.ensureMemoryViews().stepView.setUint32(statePtr, existingStateHandle >>> 0, true);
    assertStatusOk(
      this.exports.fmi3GetFMUState(this.handle, statePtr),
      'fmi3GetFMUState',
    );
    const id = this.ensureMemoryViews().stepView.getUint32(statePtr, true);
    this.savedStateTimes.set(id, this._currentTime);
    return id;
  }

  public setFmuState(stateHandle: number): void {
    this.assertActive();
    const id = stateHandle >>> 0;
    assertStatusOk(
      this.exports.fmi3SetFMUState(this.handle, id),
      'fmi3SetFMUState',
    );
    const restoredTime = this.savedStateTimes.get(id);
    if (restoredTime !== undefined) {
      this._currentTime = restoredTime;
    }
  }

  public freeFmuState(stateHandle: number): void {
    if (this._freed || stateHandle === 0) {
      return;
    }
    const id = stateHandle >>> 0;
    const statePtr = this.stepScratchPtr + 24;
    this.ensureMemoryViews().stepView.setUint32(statePtr, id, true);
    assertStatusOk(
      this.exports.fmi3FreeFMUState(this.handle, statePtr),
      'fmi3FreeFMUState',
    );
    this.savedStateTimes.delete(id);
  }

  public terminate(): void {
    if (this._freed || this._terminated) {
      return;
    }
    assertStatusOk(this.exports.fmi3Terminate(this.handle), 'fmi3Terminate');
    this._terminated = true;
  }

  public free(): void {
    if (this._freed) {
      return;
    }
    if (!this._terminated) {
      try {
        this.exports.fmi3Terminate(this.handle);
      } catch {
        // Ignore terminate error during teardown
      }
      this._terminated = true;
    }
    this.exports.fmi3FreeInstance(this.handle);
    this.exports.fmu_free(this.vrScratchPtr, this.scratchCapacity * 4);
    this.exports.fmu_free(this.valScratchPtr, this.scratchCapacity * 8);
    this.exports.fmu_free(this.stepScratchPtr, 32);
    this.cachedMemoryBuffer = null;
    this.vrScratchView = null;
    this.valScratchView = null;
    this.stepDataView = null;
    this._freed = true;
  }

  /**
   * Populates a pre-allocated zero-GC `FmuTelemetryFrame` in a single batched
   * WASM call without allocating any temporary arrays or objects.
   */
  public readTelemetryInto(target: FmuTelemetryFrame): void {
    const vals = this.telemetryValuesScratch;
    this.getFloat64BatchInto(this.telemetryVrs, vals);
    const n = this.dof;

    target.time = this._currentTime;
    target.dof = n;
    target.alpha = vals[0];
    target.contactImpulseFoley = vals[1];

    const uTorque = target.uTorque;
    const uTargetPos = target.uTargetPos;
    const qPos = target.qPos;
    const qVel = target.qVel;
    const qAcc = target.qAcc;
    const residualDelta = target.residualDelta;

    let maxResidualDelta = 0;
    const offTorque = 2;
    const offTarget = 2 + n;
    const offPos = 2 + 2 * n;
    const offVel = 2 + 3 * n;
    const offAcc = 2 + 4 * n;
    const offRes = 2 + 5 * n;

    for (let i = 0; i < n; i += 1) {
      uTorque[i] = vals[offTorque + i];
      uTargetPos[i] = vals[offTarget + i];
      qPos[i] = vals[offPos + i];
      qVel[i] = vals[offVel + i];
      qAcc[i] = vals[offAcc + i];
      const rd = vals[offRes + i];
      residualDelta[i] = rd;
      if (rd > maxResidualDelta) {
        maxResidualDelta = rd;
      }
    }

    target.maxResidualDelta = maxResidualDelta;
  }

  /**
   * Reads a complete telemetry frame (`alpha`, `contact_impulse_foley`, inputs,
   * states, accelerations, residual deltas) into freshly allocated JS arrays
   * safe to retain across subsequent steps.
   */
  public readTelemetrySnapshot(): FmuTelemetrySnapshot {
    const vals = this.telemetryValuesScratch;
    this.getFloat64BatchInto(this.telemetryVrs, vals);
    const n = this.dof;
    const alpha = vals[0];
    const contactImpulseFoley = vals[1];

    const uTorque = new Array<number>(n);
    const uTargetPos = new Array<number>(n);
    const qPos = new Array<number>(n);
    const qVel = new Array<number>(n);
    const qAcc = new Array<number>(n);
    const residualDelta = new Array<number>(n);

    let maxResidualDelta = 0;
    const offTorque = 2;
    const offTarget = 2 + n;
    const offPos = 2 + 2 * n;
    const offVel = 2 + 3 * n;
    const offAcc = 2 + 4 * n;
    const offRes = 2 + 5 * n;

    for (let i = 0; i < n; i += 1) {
      uTorque[i] = vals[offTorque + i];
      uTargetPos[i] = vals[offTarget + i];
      qPos[i] = vals[offPos + i];
      qVel[i] = vals[offVel + i];
      qAcc[i] = vals[offAcc + i];
      const rd = vals[offRes + i];
      residualDelta[i] = rd;
      if (rd > maxResidualDelta) {
        maxResidualDelta = rd;
      }
    }

    return {
      time: this._currentTime,
      dof: n,
      alpha,
      contactImpulseFoley,
      uTorque,
      uTargetPos,
      qPos,
      qVel,
      qAcc,
      residualDelta,
      maxResidualDelta,
    };
  }
}

function createReusableTelemetryFrame(dof: number): FmuTelemetryFrame {
  return {
    time: 0,
    dof,
    alpha: 0,
    contactImpulseFoley: 0,
    uTorque: new Float64Array(dof),
    uTargetPos: new Float64Array(dof),
    qPos: new Float64Array(dof),
    qVel: new Float64Array(dof),
    qAcc: new Float64Array(dof),
    residualDelta: new Float64Array(dof),
    maxResidualDelta: 0,
  };
}

/**
 * Instantiates TWO completely independent FMI 3.0 WASM instances from the same
 * `.fmu` archive so the browser Co-Sim Inspector can step:
 *   - `analytical` pinned strictly to `alpha = 0.0` (pure rigid/joint ODE)
 *   - `hybrid` driven by live `alpha` in `[0.0, 1.0]` (NeuralFMU residual blend)
 * in exact lockstep at 144 Hz with identical inputs, tunable parameters, and
 * instantaneous `fmi3SetFMUState` reset support.
 */
export async function createDualTraceRunner(
  fmuUnpacked: FmuWasmLoadInput,
  initialAlpha: number = 1.0,
): Promise<DualTraceRunner> {
  const [analytical, hybrid] = await Promise.all([
    FmuWasmInstance.create(fmuUnpacked),
    FmuWasmInstance.create(fmuUnpacked),
  ]);

  let currentAlpha = Math.min(1, Math.max(0, Number.isFinite(initialAlpha) ? initialAlpha : 0));
  let simTime = fmuUnpacked.startTime ?? 0.0;

  analytical.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 0.0);
  hybrid.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, currentAlpha);

  // Capture clean post-init snapshots for zero-latency reset()
  const analyticalInitState = analytical.getFmuState();
  const hybridInitState = hybrid.getFmuState();
  const analyticalFrame = createReusableTelemetryFrame(hybrid.dof);
  const hybridFrame = createReusableTelemetryFrame(hybrid.dof);
  const reusableStepView: DualTraceStepView = {
    time: simTime,
    analytical: analyticalFrame,
    hybrid: hybridFrame,
    maxResidualDelta: 0,
    contactImpulseFoley: 0,
  };
  let disposed = false;

  const ensureActive = (): void => {
    if (disposed) {
      throw new Error('DualTraceRunner has already been disposed');
    }
  };

  return {
    dof: hybrid.dof,
    physicsParams: hybrid.physicsParams,
    analytical,
    hybrid,

    getTime(): number {
      return simTime;
    },

    getAlpha(): number {
      return currentAlpha;
    },

    setAlpha(alpha: number): void {
      ensureActive();
      currentAlpha = Math.min(1, Math.max(0, Number.isFinite(alpha) ? alpha : 0));
      analytical.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 0.0);
      hybrid.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, currentAlpha);
    },

    setInput(vr: number, value: number): void {
      ensureActive();
      if (vr === FMU_VR.NEURAL_RESIDUAL_ALPHA) {
        currentAlpha = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
        analytical.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 0.0);
        hybrid.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, currentAlpha);
        return;
      }
      analytical.setFloat64(vr, value);
      hybrid.setFloat64(vr, value);
    },

    setInputsBatch(vrs: ArrayLike<number>, values: ArrayLike<number>): void {
      ensureActive();
      const n = vrs.length;
      if (n !== values.length) {
        throw new Error(`setInputsBatch length mismatch: vrs=${n}, values=${values.length}`);
      }
      if (n === 0) {
        return;
      }
      let alphaIdx = -1;
      for (let i = 0; i < n; i += 1) {
        if ((vrs[i] >>> 0) === FMU_VR.NEURAL_RESIDUAL_ALPHA) {
          alphaIdx = i;
        }
      }
      if (alphaIdx === -1) {
        analytical.setFloat64Batch(vrs, values);
        hybrid.setFloat64Batch(vrs, values);
        return;
      }
      // Preserve analytical pinned strictly to alpha=0.0 if caller passed VR 0 inside batch
      const rawAlpha = values[alphaIdx];
      currentAlpha = Math.min(1, Math.max(0, Number.isFinite(rawAlpha) ? rawAlpha : 0));
      const analyticalVals = new Float64Array(n);
      const hybridVals = new Float64Array(n);
      for (let i = 0; i < n; i += 1) {
        if ((vrs[i] >>> 0) === FMU_VR.NEURAL_RESIDUAL_ALPHA) {
          analyticalVals[i] = 0.0;
          hybridVals[i] = currentAlpha;
        } else {
          analyticalVals[i] = values[i];
          hybridVals[i] = values[i];
        }
      }
      analytical.setFloat64Batch(vrs, analyticalVals);
      hybrid.setFloat64Batch(vrs, hybridVals);
    },

    setParameter(vr: number, value: number): void {
      ensureActive();
      analytical.setFloat64(vr, value);
      hybrid.setFloat64(vr, value);
    },

    setFloat64OnBoth(vr: number, value: number): void {
      ensureActive();
      if (vr === FMU_VR.NEURAL_RESIDUAL_ALPHA) {
        currentAlpha = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
        analytical.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 0.0);
        hybrid.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, currentAlpha);
        return;
      }
      analytical.setFloat64(vr, value);
      hybrid.setFloat64(vr, value);
    },

    step(dt: number): DualTraceStepResult {
      ensureActive();
      const stepSize = Number.isFinite(dt) && dt >= 0 ? dt : 0;
      analytical.doStepFast(simTime, stepSize, false);
      simTime = hybrid.doStepFast(simTime, stepSize, false);

      const analyticalSnap = analytical.readTelemetrySnapshot();
      const hybridSnap = hybrid.readTelemetrySnapshot();
      return {
        time: simTime,
        analytical: analyticalSnap,
        hybrid: hybridSnap,
        maxResidualDelta: hybridSnap.maxResidualDelta,
        contactImpulseFoley: hybridSnap.contactImpulseFoley,
      };
    },

    stepInPlace(dt: number): DualTraceStepView {
      ensureActive();
      const stepSize = Number.isFinite(dt) && dt >= 0 ? dt : 0;
      analytical.doStepFast(simTime, stepSize, false);
      simTime = hybrid.doStepFast(simTime, stepSize, false);

      analytical.readTelemetryInto(analyticalFrame);
      hybrid.readTelemetryInto(hybridFrame);
      reusableStepView.time = simTime;
      reusableStepView.maxResidualDelta = hybridFrame.maxResidualDelta;
      reusableStepView.contactImpulseFoley = hybridFrame.contactImpulseFoley;
      return reusableStepView;
    },

    readSnapshots(): DualTraceStepResult {
      ensureActive();
      const analyticalSnap = analytical.readTelemetrySnapshot();
      const hybridSnap = hybrid.readTelemetrySnapshot();
      return {
        time: simTime,
        analytical: analyticalSnap,
        hybrid: hybridSnap,
        maxResidualDelta: hybridSnap.maxResidualDelta,
        contactImpulseFoley: hybridSnap.contactImpulseFoley,
      };
    },

    readSnapshotsInPlace(): DualTraceStepView {
      ensureActive();
      analytical.readTelemetryInto(analyticalFrame);
      hybrid.readTelemetryInto(hybridFrame);
      reusableStepView.time = simTime;
      reusableStepView.maxResidualDelta = hybridFrame.maxResidualDelta;
      reusableStepView.contactImpulseFoley = hybridFrame.contactImpulseFoley;
      return reusableStepView;
    },

    reset(): void {
      ensureActive();
      analytical.setFmuState(analyticalInitState);
      hybrid.setFmuState(hybridInitState);
      analytical.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, 0.0);
      hybrid.setFloat64(FMU_VR.NEURAL_RESIDUAL_ALPHA, currentAlpha);
      simTime = fmuUnpacked.startTime ?? 0.0;
    },

    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      try {
        analytical.freeFmuState(analyticalInitState);
      } catch {
        // Ignore teardown state error
      }
      try {
        hybrid.freeFmuState(hybridInitState);
      } catch {
        // Ignore teardown state error
      }
      analytical.free();
      hybrid.free();
    },
  };
}
