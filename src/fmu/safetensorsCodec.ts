/**
 * Zero-dependency HuggingFace `.safetensors` binary codec (F32) for
 * Gemmai ∞ NeuralFMU residual networks (`resources/neural_residual.safetensors`).
 *
 * Binary layout:
 *   [0..8)                uint64 little-endian header byte length N
 *   [8..8+N)              UTF-8 JSON header mapping tensor names -> {dtype, shape, data_offsets}
 *                         plus optional `__metadata__` string map
 *   [8+N..end)            Raw tightly packed little-endian IEEE 754 float32 buffers
 *
 * Works identically in browser and Node.js with zero external dependencies.
 */

import {
  FMU_MAX_DOF,
  FMU_MIN_DOF,
  FMU_MLP_HIDDEN_DIM,
  GEMMAI_NEURAL_FMU_FORMAT,
  type DecodedSafetensors,
  type NeuralResidualValidationResult,
  type SafetensorsHeaderEntry,
  type SafetensorsMetadata,
  type SafetensorsTensorMap,
} from './types';

const MAX_HEADER_BYTES = 16 * 1024 * 1024;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

function computeElementCount(shape: readonly number[]): number {
  if (shape.length === 0) {
    return 1;
  }
  let count = 1;
  for (let i = 0; i < shape.length; i += 1) {
    const dim = shape[i];
    if (!Number.isInteger(dim) || dim < 0) {
      throw new RangeError(`Invalid safetensors tensor dimension: ${dim}`);
    }
    count *= dim;
  }
  return count;
}

function readUint64LE(view: DataView, byteOffset: number): number {
  const lo = view.getUint32(byteOffset, true);
  const hi = view.getUint32(byteOffset + 4, true);
  if (hi > 0x1fffff) {
    throw new RangeError('Safetensors header length exceeds safe JavaScript integer range');
  }
  return hi * 0x100000000 + lo;
}

function writeUint64LE(view: DataView, byteOffset: number, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Invalid uint64 safetensors header length: ${value}`);
  }
  const lo = value >>> 0;
  const hi = Math.floor(value / 0x100000000) >>> 0;
  view.setUint32(byteOffset, lo, true);
  view.setUint32(byteOffset + 4, hi, true);
}

/**
 * Encodes a map of F32 tensors and optional `__metadata__` into a spec-compliant
 * HuggingFace `.safetensors` binary `Uint8Array`.
 */
export function encodeSafetensors(
  tensors: SafetensorsTensorMap,
  metadata?: SafetensorsMetadata,
): Uint8Array {
  const tensorNames = Object.keys(tensors).sort();
  if (tensorNames.length === 0) {
    throw new Error('Cannot encode safetensors archive with zero tensors');
  }

  const headerObj: Record<string, SafetensorsHeaderEntry | SafetensorsMetadata> = {};
  if (metadata && Object.keys(metadata).length > 0) {
    const cleanMeta: SafetensorsMetadata = {};
    for (const key of Object.keys(metadata).sort()) {
      cleanMeta[key] = String(metadata[key]);
    }
    headerObj.__metadata__ = cleanMeta;
  }

  let runningOffset = 0;
  const orderedRecords: Array<{ name: string; data: Float32Array; byteStart: number }> = [];

  for (const name of tensorNames) {
    if (name === '__metadata__') {
      throw new Error('Tensor key cannot be reserved name "__metadata__"');
    }
    const rec = tensors[name];
    if (rec.dtype !== 'F32') {
      throw new Error(`Unsupported safetensors dtype "${String(rec.dtype)}" for tensor "${name}"`);
    }
    const expectedElems = computeElementCount(rec.shape);
    if (rec.data.length !== expectedElems) {
      throw new Error(
        `Tensor "${name}" shape [${rec.shape.join(', ')}] expects ${expectedElems} elements, got ${rec.data.length}`,
      );
    }
    for (let i = 0; i < rec.data.length; i += 1) {
      if (!Number.isFinite(rec.data[i])) {
        throw new Error(`Tensor "${name}" contains non-finite value at index ${i}`);
      }
    }

    const byteLength = rec.data.length * 4;
    const byteStart = runningOffset;
    const byteEnd = byteStart + byteLength;
    headerObj[name] = {
      dtype: 'F32',
      shape: [...rec.shape],
      data_offsets: [byteStart, byteEnd],
    };
    orderedRecords.push({ name, data: rec.data, byteStart });
    runningOffset = byteEnd;
  }

  const headerJsonBytes = textEncoder.encode(JSON.stringify(headerObj));
  const totalBytes = 8 + headerJsonBytes.byteLength + runningOffset;
  const output = new Uint8Array(totalBytes);
  const view = new DataView(output.buffer, output.byteOffset, output.byteLength);

  writeUint64LE(view, 0, headerJsonBytes.byteLength);
  output.set(headerJsonBytes, 8);

  const dataBase = 8 + headerJsonBytes.byteLength;
  for (const rec of orderedRecords) {
    let cursor = dataBase + rec.byteStart;
    const src = rec.data;
    for (let i = 0; i < src.length; i += 1) {
      view.setFloat32(cursor, src[i], true);
      cursor += 4;
    }
  }

  return output;
}

/**
 * Decodes and validates a standard HuggingFace `.safetensors` binary buffer.
 */
export function decodeSafetensors(bytes: Uint8Array): DecodedSafetensors {
  if (bytes.byteLength < 10) {
    throw new Error(`Safetensors buffer too short (${bytes.byteLength} bytes)`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLen = readUint64LE(view, 0);
  if (headerLen === 0 || headerLen > MAX_HEADER_BYTES) {
    throw new Error(`Invalid safetensors header length: ${headerLen}`);
  }
  const dataBase = 8 + headerLen;
  if (dataBase > bytes.byteLength) {
    throw new Error(
      `Safetensors header length (${headerLen}) exceeds total payload (${bytes.byteLength})`,
    );
  }

  const headerSlice = bytes.subarray(8, dataBase);
  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(headerSlice));
  } catch (err) {
    throw new Error(`Malformed safetensors JSON header: ${(err as Error).message}`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Safetensors header JSON must be an object');
  }

  const dataLen = bytes.byteLength - dataBase;
  const metadata: SafetensorsMetadata = {};
  const tensors: SafetensorsTensorMap = {};

  for (const [key, rawVal] of Object.entries(parsed as Record<string, unknown>)) {
    if (key === '__metadata__') {
      if (!rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) {
        throw new Error('Safetensors __metadata__ must be an object');
      }
      for (const [mk, mv] of Object.entries(rawVal as Record<string, unknown>)) {
        metadata[mk] = String(mv);
      }
      continue;
    }

    if (!rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) {
      throw new Error(`Safetensors entry "${key}" must be an object`);
    }
    const entry = rawVal as Record<string, unknown>;
    if (entry.dtype !== 'F32') {
      throw new Error(`Unsupported dtype "${String(entry.dtype)}" in tensor "${key}" (expected F32)`);
    }
    if (!Array.isArray(entry.shape)) {
      throw new Error(`Tensor "${key}" missing numeric shape array`);
    }
    const shape = entry.shape.map((d) => Number(d));
    const elemCount = computeElementCount(shape);

    if (!Array.isArray(entry.data_offsets) || entry.data_offsets.length !== 2) {
      throw new Error(`Tensor "${key}" must provide [start, end] data_offsets`);
    }
    const start = Number(entry.data_offsets[0]);
    const end = Number(entry.data_offsets[1]);
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      end < start ||
      end > dataLen
    ) {
      throw new Error(`Tensor "${key}" has out-of-bounds data_offsets [${start}, ${end}]`);
    }
    const expectedByteLen = elemCount * 4;
    if (end - start !== expectedByteLen) {
      throw new Error(
        `Tensor "${key}" byte span (${end - start}) does not match shape [${shape.join(', ')}] (${expectedByteLen} bytes)`,
      );
    }

    const out = new Float32Array(elemCount);
    let cursor = dataBase + start;
    for (let i = 0; i < elemCount; i += 1) {
      const val = view.getFloat32(cursor, true);
      if (!Number.isFinite(val)) {
        throw new Error(`Tensor "${key}" contains non-finite float32 at element ${i}`);
      }
      out[i] = val;
      cursor += 4;
    }

    tensors[key] = {
      dtype: 'F32',
      shape,
      data: out,
    };
  }

  return {
    metadata,
    tensors,
    headerByteLength: headerLen,
    totalByteLength: bytes.byteLength,
  };
}

function shapeMatches(actual: readonly number[], expected: readonly number[]): boolean {
  if (actual.length !== expected.length) {
    return false;
  }
  for (let i = 0; i < actual.length; i += 1) {
    if (actual[i] !== expected[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Validates that a decoded `.safetensors` archive conforms to the canonical
 * Gemmai ∞ NeuralFMU MLP layout (`D_in -> 64 SiLU -> 64 SiLU -> D_out`).
 */
export function validateNeuralResidualSafetensors(
  decoded: DecodedSafetensors,
  expectedDof?: number,
): NeuralResidualValidationResult {
  const errors: string[] = [];
  const fc3Bias = decoded.tensors['fc3.bias'];
  const inferredDof =
    expectedDof ??
    (fc3Bias && fc3Bias.shape.length === 1 ? fc3Bias.shape[0] : 0);

  if (!Number.isInteger(inferredDof) || inferredDof < FMU_MIN_DOF || inferredDof > FMU_MAX_DOF) {
    errors.push(
      `Invalid neural residual DOF ${inferredDof} (expected integer in [${FMU_MIN_DOF}, ${FMU_MAX_DOF}])`,
    );
    return {
      valid: false,
      dof: inferredDof,
      dIn: inferredDof * 3,
      dOut: inferredDof,
      hiddenDim: FMU_MLP_HIDDEN_DIM,
      errors,
    };
  }

  const dIn = 3 * inferredDof;
  const h = FMU_MLP_HIDDEN_DIM;
  const dOut = inferredDof;

  const requiredShapes: Record<string, number[]> = {
    'fc1.weight': [h, dIn],
    'fc1.bias': [h],
    'fc2.weight': [h, h],
    'fc2.bias': [h],
    'fc3.weight': [dOut, h],
    'fc3.bias': [dOut],
  };

  for (const [key, expectedShape] of Object.entries(requiredShapes)) {
    const tensor = decoded.tensors[key];
    if (!tensor) {
      errors.push(`Missing required neural residual tensor "${key}"`);
    } else if (!shapeMatches(tensor.shape, expectedShape)) {
      errors.push(
        `Tensor "${key}" has shape [${tensor.shape.join(', ')}], expected [${expectedShape.join(', ')}]`,
      );
    }
  }

  const optionalShapes: Record<string, number[]> = {
    input_mean: [dIn],
    input_std: [dIn],
    output_scale: [dOut],
  };

  for (const [key, expectedShape] of Object.entries(optionalShapes)) {
    const tensor = decoded.tensors[key];
    if (tensor && !shapeMatches(tensor.shape, expectedShape)) {
      errors.push(
        `Optional tensor "${key}" has shape [${tensor.shape.join(', ')}], expected [${expectedShape.join(', ')}]`,
      );
    }
  }

  if (
    decoded.metadata.format &&
    decoded.metadata.format !== GEMMAI_NEURAL_FMU_FORMAT
  ) {
    errors.push(
      `Unexpected __metadata__.format "${decoded.metadata.format}" (expected "${GEMMAI_NEURAL_FMU_FORMAT}")`,
    );
  }
  if (decoded.metadata.activation && decoded.metadata.activation !== 'silu') {
    errors.push(
      `Unexpected __metadata__.activation "${decoded.metadata.activation}" (expected "silu")`,
    );
  }

  return {
    valid: errors.length === 0,
    dof: inferredDof,
    dIn,
    dOut,
    hiddenDim: h,
    errors,
  };
}

function assertValidDof(dof: number): void {
  if (!Number.isInteger(dof) || dof < FMU_MIN_DOF || dof > FMU_MAX_DOF) {
    throw new RangeError(
      `DOF must be an integer in [${FMU_MIN_DOF}, ${FMU_MAX_DOF}], got ${dof}`,
    );
  }
}

/**
 * Generates a canonical zero-initialized NeuralFMU `.safetensors` payload so
 * freshly forged `.fmu` assets default cleanly to zero residual (`f_NN(x, u) = 0`)
 * until sim-to-real weights are trained and injected.
 */
export function createZeroInitNeuralResidualSafetensors(dof: number): Uint8Array {
  assertValidDof(dof);
  const dIn = 3 * dof;
  const h = FMU_MLP_HIDDEN_DIM;
  const dOut = dof;

  const inputStd = new Float32Array(dIn);
  inputStd.fill(1.0);
  const outputScale = new Float32Array(dOut);
  outputScale.fill(1.0);

  const tensors: SafetensorsTensorMap = {
    'fc1.weight': { dtype: 'F32', shape: [h, dIn], data: new Float32Array(h * dIn) },
    'fc1.bias': { dtype: 'F32', shape: [h], data: new Float32Array(h) },
    'fc2.weight': { dtype: 'F32', shape: [h, h], data: new Float32Array(h * h) },
    'fc2.bias': { dtype: 'F32', shape: [h], data: new Float32Array(h) },
    'fc3.weight': { dtype: 'F32', shape: [dOut, h], data: new Float32Array(dOut * h) },
    'fc3.bias': { dtype: 'F32', shape: [dOut], data: new Float32Array(dOut) },
    input_mean: { dtype: 'F32', shape: [dIn], data: new Float32Array(dIn) },
    input_std: { dtype: 'F32', shape: [dIn], data: inputStd },
    output_scale: { dtype: 'F32', shape: [dOut], data: outputScale },
  };

  return encodeSafetensors(tensors, {
    format: GEMMAI_NEURAL_FMU_FORMAT,
    activation: 'silu',
    dof: String(dof),
    d_in: String(dIn),
    d_out: String(dOut),
    spectral_bound: '0.000000',
  });
}

/**
 * Constructs deterministic analytical SiLU MLP weights encoding unmodeled
 * viscous + smooth Coulomb opposing friction acceleration:
 *
 *   f_NN_i(q_vel_i) = -extraViscous * q_vel_i - extraCoulomb * g(k * q_vel_i)
 *
 * Exploits the exact SiLU identities:
 *   SiLU(z) - SiLU(-z) == z
 *   g(z) = SiLU(z + 1) - SiLU(z - 1) - 1  (exact odd smooth step in [-1, 1], g(0) = 0)
 *
 * Produces zero drift at rest and deterministic non-zero residual divergence
 * whenever a joint moves, ideal for `verifyFmuRoundtrip()` and live Co-Sim demos.
 */
export function createSyntheticFrictionResidualSafetensors(
  dof: number,
  extraViscous: number = 0.85,
  extraCoulomb: number = 0.45,
): Uint8Array {
  assertValidDof(dof);
  const dIn = 3 * dof;
  const h = FMU_MLP_HIDDEN_DIM;
  const dOut = dof;

  const visc = Math.max(0, Number.isFinite(extraViscous) ? extraViscous : 0.85);
  const coul = Math.max(0, Number.isFinite(extraCoulomb) ? extraCoulomb : 0.45);
  const coulombSharpness = 5.0;

  const fc1W = new Float32Array(h * dIn);
  const fc1B = new Float32Array(h);
  const fc2W = new Float32Array(h * h);
  const fc2B = new Float32Array(h);
  const fc3W = new Float32Array(dOut * h);
  const fc3B = new Float32Array(dOut);
  const inputMean = new Float32Array(dIn);
  const inputStd = new Float32Array(dIn);
  inputStd.fill(1.0);
  const outputScale = new Float32Array(dOut);
  outputScale.fill(1.0);

  if (dof <= 16) {
    // Exact per-DOF decoupling: 4 neurons/DOF in layer 1, 2 neurons/DOF in layer 2.
    for (let i = 0; i < dof; i += 1) {
      const velCol = dof + i; // Input vector layout: [q_pos[0..N], q_vel[0..N], u_torque[0..N]]
      const nPos = 4 * i;
      const nNeg = 4 * i + 1;
      const nStepPlus = 4 * i + 2;
      const nStepMinus = 4 * i + 3;

      // Layer 1: SiLU(+v) - SiLU(-v) = v, and SiLU(k*v + 1) - SiLU(k*v - 1) - 1 = g(k*v)
      fc1W[nPos * dIn + velCol] = 1.0;
      fc1W[nNeg * dIn + velCol] = -1.0;

      fc1W[nStepPlus * dIn + velCol] = coulombSharpness;
      fc1B[nStepPlus] = 1.0;
      fc1W[nStepMinus * dIn + velCol] = coulombSharpness;
      fc1B[nStepMinus] = -1.0;

      // Layer 2: f_i = -visc * (a1[nPos] - a1[nNeg]) - coul * (a1[nStepPlus] - a1[nStepMinus] - 1)
      const mPos = 2 * i;
      const mNeg = 2 * i + 1;

      fc2W[mPos * h + nPos] = -visc;
      fc2W[mPos * h + nNeg] = visc;
      fc2W[mPos * h + nStepPlus] = -coul;
      fc2W[mPos * h + nStepMinus] = coul;
      fc2B[mPos] = coul;

      fc2W[mNeg * h + nPos] = visc;
      fc2W[mNeg * h + nNeg] = -visc;
      fc2W[mNeg * h + nStepPlus] = coul;
      fc2W[mNeg * h + nStepMinus] = -coul;
      fc2B[mNeg] = -coul;

      // Layer 3: SiLU(+f_i) - SiLU(-f_i) = f_i
      fc3W[i * h + mPos] = 1.0;
      fc3W[i * h + mNeg] = -1.0;
    }
  } else {
    // Compact shared-channel damping for high-DOF assemblies (17..92 DOFs).
    const half = h / 2; // 32 signed pairs
    for (let i = 0; i < dof; i += 1) {
      const velCol = dof + i;
      const slot = i % half;
      const nPos = 2 * slot;
      const nNeg = 2 * slot + 1;
      const weightShare = 1.0 / Math.ceil(dof / half);

      fc1W[nPos * dIn + velCol] = weightShare;
      fc1W[nNeg * dIn + velCol] = -weightShare;

      fc2W[nPos * h + nPos] = -(visc + coul * 0.5);
      fc2W[nPos * h + nNeg] = visc + coul * 0.5;
      fc2W[nNeg * h + nPos] = visc + coul * 0.5;
      fc2W[nNeg * h + nNeg] = -(visc + coul * 0.5);

      fc3W[i * h + nPos] = 1.0;
      fc3W[i * h + nNeg] = -1.0;
    }
  }

  const approxSpectralBound = Math.max(
    0.5,
    (visc + coul * coulombSharpness) * 1.41421356,
  );

  const tensors: SafetensorsTensorMap = {
    'fc1.weight': { dtype: 'F32', shape: [h, dIn], data: fc1W },
    'fc1.bias': { dtype: 'F32', shape: [h], data: fc1B },
    'fc2.weight': { dtype: 'F32', shape: [h, h], data: fc2W },
    'fc2.bias': { dtype: 'F32', shape: [h], data: fc2B },
    'fc3.weight': { dtype: 'F32', shape: [dOut, h], data: fc3W },
    'fc3.bias': { dtype: 'F32', shape: [dOut], data: fc3B },
    input_mean: { dtype: 'F32', shape: [dIn], data: inputMean },
    input_std: { dtype: 'F32', shape: [dIn], data: inputStd },
    output_scale: { dtype: 'F32', shape: [dOut], data: outputScale },
  };

  return encodeSafetensors(tensors, {
    format: GEMMAI_NEURAL_FMU_FORMAT,
    activation: 'silu',
    dof: String(dof),
    d_in: String(dIn),
    d_out: String(dOut),
    spectral_bound: approxSpectralBound.toFixed(6),
    source: 'gemmai_synthetic_friction_residual',
  });
}
