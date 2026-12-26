/**
 * FMI 3.0 `modelDescription.xml` & FMI-LS-WASM `manifest.xml` schema builder,
 * pure-TypeScript RFC 4122 UUIDv5 generator, and cross-runtime (Browser + Node.js)
 * XML validator for Meraki Genesis Forge ∞ / Gemmai Co-Sim.
 *
 * Zero Node-only imports (`crypto`, `DOMParser`, `fs`) so every export runs
 * identically inside Vite browser bundles and Node.js / `tsx` verification runs.
 */

import {
  FMI3_VERSION,
  FMI_LS_WASM_DESCRIPTION,
  FMI_LS_WASM_NAME,
  FMI_LS_WASM_VERSION,
  FMU_DEFAULT_FIXED_STEP_SIZE,
  FMU_DEFAULT_MAX_ACC,
  FMU_DEFAULT_MAX_VEL,
  FMU_MAX_DOF,
  FMU_MIN_DOF,
  FMU_VR,
  GEMMAI_FMU_GENERATION_TOOL,
  getVrParamCoulombFriction,
  getVrParamDamping,
  getVrParamInertia,
  getVrParamMass,
  getVrParamQMax,
  getVrParamQMin,
  getVrParamStiffness,
  getVrParamViscousFriction,
  getVrQAcc,
  getVrQPos,
  getVrQVel,
  getVrResidualDelta,
  getVrUTargetPos,
  getVrUTorque,
  type Fmi3Causality,
  type Fmi3ModelVariable,
  type Fmi3Variability,
  type FmuModelDescriptionSpec,
  type FmuPhysicsParams,
  type ParsedFmiLsWasmManifest,
  type ParsedModelDescription,
} from './types';

/** RFC 4122 DNS Namespace UUID used for deterministic UUIDv5 instantiation tokens. */
export const MERAKI_FMU_UUID_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8' as const;

const textEncoder = new TextEncoder();

const MODEL_IDENTIFIER_REGEX = /^[A-Za-z_][A-Za-z0-9_]*$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Sanitizes any asset title or identifier into a strict FMI 3.0 C-safe
 * lowercase `snake_case` `modelIdentifier` (`[a-z_][a-z0-9_]*`).
 */
export function sanitizeModelIdentifier(raw: string): string {
  const collapsed = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (collapsed.length === 0) {
    return 'meraki_neural_fmu';
  }
  const prefixed = /^[0-9]/.test(collapsed) ? `m_${collapsed}` : collapsed;
  const bounded = prefixed.slice(0, 64).replace(/_+$/g, '');
  return bounded.length > 0 ? bounded : 'meraki_neural_fmu';
}

/** Pure TypeScript FIPS 180-4 SHA-1 returning a 20-byte digest. */
function sha1Bytes(data: Uint8Array): Uint8Array {
  const msgLen = data.byteLength;
  const bitLen = msgLen * 8;
  const paddedLen = Math.ceil((msgLen + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[msgLen] = 0x80;

  const view = new DataView(padded.buffer);
  const bitLenHi = Math.floor(bitLen / 0x100000000) >>> 0;
  const bitLenLo = bitLen >>> 0;
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  const w = new Uint32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 80; i += 1) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = ((x << 1) | (x >>> 31)) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let i = 0; i < 80; i += 1) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = ((b & c) | (~b & d)) >>> 0;
        k = 0x5a827999;
      } else if (i < 40) {
        f = (b ^ c ^ d) >>> 0;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = ((b & c) | (b & d) | (c & d)) >>> 0;
        k = 0x8f1bbcdc;
      } else {
        f = (b ^ c ^ d) >>> 0;
        k = 0xca62c1d6;
      }

      const rotA = ((a << 5) | (a >>> 27)) >>> 0;
      const temp = (rotA + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const digest = new Uint8Array(20);
  const outView = new DataView(digest.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return digest;
}

function parseUuidHexToBytes(uuid: string): Uint8Array {
  const hex = uuid.replace(/-/g, '').toLowerCase();
  if (hex.length !== 32 || !/^[0-9a-f]{32}$/.test(hex)) {
    throw new Error(`Invalid UUIDv5 namespace string: "${uuid}"`);
  }
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function formatBytesAsUuid(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < 16; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Generates a pure RFC 4122 UUIDv5 (SHA-1) from `(name, namespaceUuid)` with
 * identical output in every Browser and Node.js runtime.
 */
export function generateDeterministicUuidV5(
  name: string,
  namespaceUuid: string = MERAKI_FMU_UUID_NAMESPACE,
): string {
  const nsBytes = parseUuidHexToBytes(namespaceUuid);
  const nameBytes = textEncoder.encode(name);
  const combined = new Uint8Array(nsBytes.byteLength + nameBytes.byteLength);
  combined.set(nsBytes, 0);
  combined.set(nameBytes, nsBytes.byteLength);

  const hash = sha1Bytes(combined);
  const uuidBytes = hash.slice(0, 16);
  uuidBytes[6] = (uuidBytes[6] & 0x0f) | 0x50; // RFC 4122 version 5
  uuidBytes[8] = (uuidBytes[8] & 0x3f) | 0x80; // RFC 4122 variant 10xx
  return formatBytesAsUuid(uuidBytes);
}

/**
 * Derives a deterministic FMI 3.0 `instantiationToken` UUIDv5 from the
 * sanitized `modelIdentifier` and optional recipe seed.
 */
export function deriveInstantiationToken(
  modelIdentifier: string,
  seed?: string | number,
): string {
  const safeId = sanitizeModelIdentifier(modelIdentifier);
  const seedKey = seed !== undefined && seed !== null ? String(seed) : '0';
  return generateDeterministicUuidV5(`meraki-genesis-forge:gemmai-fmu:${safeId}:${seedKey}`);
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXmlAttr(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function formatXmlNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  const normalized = Object.is(value, -0) ? 0 : value;
  const rounded = Number(normalized.toPrecision(12));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function clampFinite(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function formatIsoUtcTimestamp(input?: string): string {
  if (input && input.trim().length > 0) {
    return input.trim();
  }
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function isLinearDof(physics: FmuPhysicsParams, dofIndex: number): boolean {
  if (physics.preset === 'gemmai_hgr20_spine_1220mm') {
    return true;
  }
  const name = (physics.jointNames?.[dofIndex] ?? '').toLowerCase();
  if (/(?:^|_)(pitch|roll|yaw)$/.test(name)) {
    return false;
  }
  return (
    name.includes('hgr20') ||
    name.includes('spine') ||
    name.includes('lift') ||
    name.includes('linear') ||
    name.includes('prismatic') ||
    name.includes('rail') ||
    name.includes('slider') ||
    name.endsWith('_m')
  );
}

function readParamArrayAt(arr: readonly number[] | undefined, idx: number, fallback: number): number {
  if (!arr || arr.length === 0) {
    return fallback;
  }
  const val = idx < arr.length ? arr[idx] : arr[arr.length - 1];
  return Number.isFinite(val) ? val : fallback;
}

/**
 * Generates the complete canonical FMI 3.0 `<ModelVariables>` pin table
 * matching the shared `FMU_VR` uint32 layout for `N = 1..92` DOFs.
 */
export function buildCanonicalModelVariables(physicsParams: FmuPhysicsParams): Fmi3ModelVariable[] {
  const dof = physicsParams.dof;
  if (!Number.isInteger(dof) || dof < FMU_MIN_DOF || dof > FMU_MAX_DOF) {
    throw new RangeError(
      `Invalid FMU DOF count ${dof} (expected integer in [${FMU_MIN_DOF}, ${FMU_MAX_DOF}])`,
    );
  }

  const maxVel =
    Number.isFinite(physicsParams.energyClampMaxVel) && physicsParams.energyClampMaxVel > 0
      ? physicsParams.energyClampMaxVel
      : FMU_DEFAULT_MAX_VEL;
  const maxAcc =
    Number.isFinite(physicsParams.energyClampMaxAcc) && physicsParams.energyClampMaxAcc > 0
      ? physicsParams.energyClampMaxAcc
      : FMU_DEFAULT_MAX_ACC;

  const vars: Fmi3ModelVariable[] = [];

  // VR 0: neural_residual_alpha (input)
  vars.push({
    name: 'neural_residual_alpha',
    valueReference: FMU_VR.NEURAL_RESIDUAL_ALPHA,
    causality: 'input',
    variability: 'continuous',
    type: 'Float64',
    start: 0.0,
    min: 0.0,
    max: 1.0,
    unit: '1',
    description: 'NeuralFMU residual blend factor (0.0 = pure analytical ODE, 1.0 = full hybrid residual)',
  });

  // VR 1: contact_impulse_foley (output)
  vars.push({
    name: 'contact_impulse_foley',
    valueReference: FMU_VR.CONTACT_IMPULSE_FOLEY,
    causality: 'output',
    variability: 'continuous',
    type: 'Float64',
    start: 0.0,
    min: 0.0,
    unit: 'N.s',
    description: 'Non-negative limit-stop or boundary contact impulse trigger for foley audio',
  });

  // Per-DOF inputs: u_torque_<i> (100+i) and u_target_pos_<i> (200+i)
  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const maxTorque = Math.max(0.01, readParamArrayAt(physicsParams.maxTorque, i, 40.0));
    vars.push({
      name: `u_torque_${i}`,
      valueReference: getVrUTorque(i),
      causality: 'input',
      variability: 'continuous',
      type: 'Float64',
      start: 0.0,
      min: -maxTorque,
      max: maxTorque,
      unit: linear ? 'N' : 'N.m',
      description: `Feedforward actuation ${linear ? 'force' : 'torque'} command for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const qMin = readParamArrayAt(physicsParams.qMin, i, -Math.PI);
    const qMax = Math.max(qMin, readParamArrayAt(physicsParams.qMax, i, Math.PI));
    const qInit = clampFinite(readParamArrayAt(physicsParams.qPosInit, i, 0.0), qMin, qMax);
    vars.push({
      name: `u_target_pos_${i}`,
      valueReference: getVrUTargetPos(i),
      causality: 'input',
      variability: 'continuous',
      type: 'Float64',
      start: qInit,
      min: qMin,
      max: qMax,
      unit: linear ? 'm' : 'rad',
      description: `PD spring target position setpoint for ${label}`,
      dofIndex: i,
    });
  }

  // Per-DOF outputs: q_pos_<i> (300+i), q_vel_<i> (400+i), q_acc_<i> (500+i), residual_delta_<i> (600+i)
  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const qMin = readParamArrayAt(physicsParams.qMin, i, -Math.PI);
    const qMax = Math.max(qMin, readParamArrayAt(physicsParams.qMax, i, Math.PI));
    const qInit = clampFinite(readParamArrayAt(physicsParams.qPosInit, i, 0.0), qMin, qMax);
    vars.push({
      name: `q_pos_${i}`,
      valueReference: getVrQPos(i),
      causality: 'output',
      variability: 'continuous',
      type: 'Float64',
      start: qInit,
      min: qMin,
      max: qMax,
      unit: linear ? 'm' : 'rad',
      description: `Generalized coordinate position for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const vInit = clampFinite(readParamArrayAt(physicsParams.qVelInit, i, 0.0), -maxVel, maxVel);
    vars.push({
      name: `q_vel_${i}`,
      valueReference: getVrQVel(i),
      causality: 'output',
      variability: 'continuous',
      type: 'Float64',
      start: vInit,
      min: -maxVel,
      max: maxVel,
      unit: linear ? 'm/s' : 'rad/s',
      description: `Generalized coordinate velocity for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    vars.push({
      name: `q_acc_${i}`,
      valueReference: getVrQAcc(i),
      causality: 'output',
      variability: 'continuous',
      type: 'Float64',
      start: 0.0,
      min: -maxAcc,
      max: maxAcc,
      unit: linear ? 'm/s2' : 'rad/s2',
      description: `Net hybrid acceleration (f_phys + alpha * f_NN) for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    vars.push({
      name: `residual_delta_${i}`,
      valueReference: getVrResidualDelta(i),
      causality: 'output',
      variability: 'continuous',
      type: 'Float64',
      start: 0.0,
      min: 0.0,
      max: maxAcc,
      unit: linear ? 'm/s2' : 'rad/s2',
      description: `Magnitude of active neural residual acceleration |alpha * f_NN| for ${label}`,
      dofIndex: i,
    });
  }

  // Per-DOF tunable parameters: 1000..1799
  for (let i = 0; i < dof; i += 1) {
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const mass = Math.max(0.0001, readParamArrayAt(physicsParams.mass, i, 1.0));
    vars.push({
      name: `param_mass_${i}`,
      valueReference: getVrParamMass(i),
      causality: 'parameter',
      variability: 'tunable',
      type: 'Float64',
      start: mass,
      min: 0.0001,
      max: Math.max(500.0, mass * 4.0),
      unit: 'kg',
      description: `Link mass parameter for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const inertia = Math.max(0.00001, readParamArrayAt(physicsParams.inertiaDiag, i, 0.25));
    vars.push({
      name: `param_inertia_${i}`,
      valueReference: getVrParamInertia(i),
      causality: 'parameter',
      variability: 'tunable',
      type: 'Float64',
      start: inertia,
      min: 0.00001,
      max: Math.max(500.0, inertia * 4.0),
      unit: 'kg.m2',
      description: `Effective diagonal inertia parameter for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const damping = Math.max(0.0, readParamArrayAt(physicsParams.damping, i, 0.35));
    vars.push({
      name: `param_damping_${i}`,
      valueReference: getVrParamDamping(i),
      causality: 'parameter',
      variability: 'tunable',
      type: 'Float64',
      start: damping,
      min: 0.0,
      max: Math.max(500.0, damping * 4.0),
      unit: linear ? 'N.s/m' : 'N.m.s/rad',
      description: `Joint structural damping coefficient for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const coulomb = Math.max(0.0, readParamArrayAt(physicsParams.coulombFriction, i, 0.15));
    vars.push({
      name: `param_coulomb_friction_${i}`,
      valueReference: getVrParamCoulombFriction(i),
      causality: 'parameter',
      variability: 'tunable',
      type: 'Float64',
      start: coulomb,
      min: 0.0,
      max: Math.max(200.0, coulomb * 4.0),
      unit: linear ? 'N' : 'N.m',
      description: `Coulomb dry friction torque/force for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const viscous = Math.max(0.0, readParamArrayAt(physicsParams.viscousFriction, i, 0.1));
    vars.push({
      name: `param_viscous_friction_${i}`,
      valueReference: getVrParamViscousFriction(i),
      causality: 'parameter',
      variability: 'tunable',
      type: 'Float64',
      start: viscous,
      min: 0.0,
      max: Math.max(200.0, viscous * 4.0),
      unit: linear ? 'N.s/m' : 'N.m.s/rad',
      description: `Viscous velocity friction coefficient for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const qMin = readParamArrayAt(physicsParams.qMin, i, -Math.PI);
    const qMax = Math.max(qMin, readParamArrayAt(physicsParams.qMax, i, Math.PI));
    vars.push({
      name: `param_q_min_${i}`,
      valueReference: getVrParamQMin(i),
      causality: 'parameter',
      variability: 'tunable',
      type: 'Float64',
      start: qMin,
      min: Math.min(-100.0, qMin - 10.0),
      max: Math.max(100.0, qMax + 10.0),
      unit: linear ? 'm' : 'rad',
      description: `Lower mechanical travel limit for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const qMin = readParamArrayAt(physicsParams.qMin, i, -Math.PI);
    const qMax = Math.max(qMin, readParamArrayAt(physicsParams.qMax, i, Math.PI));
    vars.push({
      name: `param_q_max_${i}`,
      valueReference: getVrParamQMax(i),
      causality: 'parameter',
      variability: 'tunable',
      type: 'Float64',
      start: qMax,
      min: Math.min(-100.0, qMin - 10.0),
      max: Math.max(100.0, qMax + 10.0),
      unit: linear ? 'm' : 'rad',
      description: `Upper mechanical travel limit for ${label}`,
      dofIndex: i,
    });
  }

  for (let i = 0; i < dof; i += 1) {
    const linear = isLinearDof(physicsParams, i);
    const label = physicsParams.jointNames?.[i] || `dof_${i}`;
    const stiffness = Math.max(0.0, readParamArrayAt(physicsParams.stiffness, i, 4.0));
    vars.push({
      name: `param_stiffness_${i}`,
      valueReference: getVrParamStiffness(i),
      causality: 'parameter',
      variability: 'tunable',
      type: 'Float64',
      start: stiffness,
      min: 0.0,
      max: Math.max(10000.0, stiffness * 4.0),
      unit: linear ? 'N/m' : 'N.m/rad',
      description: `PD spring stiffness gain for ${label}`,
      dofIndex: i,
    });
  }

  return vars;
}

const FMI3_UNIT_DEFINITIONS_XML = `  <UnitDefinitions>
    <Unit name="1">
      <BaseUnit />
    </Unit>
    <Unit name="s">
      <BaseUnit s="1" />
    </Unit>
    <Unit name="rad">
      <BaseUnit rad="1" />
    </Unit>
    <Unit name="rad/s">
      <BaseUnit rad="1" s="-1" />
    </Unit>
    <Unit name="rad/s2">
      <BaseUnit rad="1" s="-2" />
    </Unit>
    <Unit name="m">
      <BaseUnit m="1" />
    </Unit>
    <Unit name="m/s">
      <BaseUnit m="1" s="-1" />
    </Unit>
    <Unit name="m/s2">
      <BaseUnit m="1" s="-2" />
    </Unit>
    <Unit name="kg">
      <BaseUnit kg="1" />
    </Unit>
    <Unit name="kg.m2">
      <BaseUnit kg="1" m="2" />
    </Unit>
    <Unit name="N">
      <BaseUnit kg="1" m="1" s="-2" />
    </Unit>
    <Unit name="N.s">
      <BaseUnit kg="1" m="1" s="-1" />
    </Unit>
    <Unit name="N.m">
      <BaseUnit kg="1" m="2" s="-2" />
    </Unit>
    <Unit name="N.m.s/rad">
      <BaseUnit kg="1" m="2" s="-1" rad="-1" />
    </Unit>
    <Unit name="N.m/rad">
      <BaseUnit kg="1" m="2" s="-2" rad="-1" />
    </Unit>
    <Unit name="N.s/m">
      <BaseUnit kg="1" s="-1" />
    </Unit>
    <Unit name="N/m">
      <BaseUnit kg="1" s="-2" />
    </Unit>
  </UnitDefinitions>`;

/**
 * Emits a strict FMI 3.0 `modelDescription.xml` document for a Gemmai ∞
 * NeuralFMU Co-Simulation archive.
 */
export function buildFmi3ModelDescriptionXml(spec: FmuModelDescriptionSpec): string {
  const safeId = sanitizeModelIdentifier(spec.modelIdentifier || spec.modelName);
  const modelName = (spec.modelName || safeId).trim();
  const instantiationToken =
    spec.instantiationToken && spec.instantiationToken.trim().length > 0
      ? spec.instantiationToken.trim()
      : deriveInstantiationToken(safeId, spec.seed);
  const version = (spec.version || '1.0.0').trim();
  const generationTool = (spec.generationTool || GEMMAI_FMU_GENERATION_TOOL).trim();
  const generationDateAndTime = formatIsoUtcTimestamp(spec.generationDateAndTime);
  const fixedInternalStepSize =
    Number.isFinite(spec.physicsParams.fixedInternalStepSize) &&
    spec.physicsParams.fixedInternalStepSize > 1e-6
      ? spec.physicsParams.fixedInternalStepSize
      : FMU_DEFAULT_FIXED_STEP_SIZE;
  const description = (
    spec.description ||
    `Meraki Genesis Forge ∞ / Gemmai Co-Sim ${spec.physicsParams.dof}-DOF NeuralFMU (${spec.physicsParams.preset})`
  ).trim();

  const variables = buildCanonicalModelVariables(spec.physicsParams);
  const dof = spec.physicsParams.dof;

  const allInputVrsForContact: number[] = [FMU_VR.NEURAL_RESIDUAL_ALPHA];
  for (let i = 0; i < dof; i += 1) {
    allInputVrsForContact.push(getVrUTorque(i), getVrUTargetPos(i));
  }
  const contactDepsStr = allInputVrsForContact.join(' ');

  const varLines: string[] = [];
  const outputLines: string[] = [];
  const initialUnknownLines: string[] = [];

  for (const v of variables) {
    const attrs: string[] = [
      `name="${escapeXmlAttr(v.name)}"`,
      `valueReference="${v.valueReference}"`,
      `causality="${v.causality}"`,
      `variability="${v.variability}"`,
    ];

    if (v.causality === 'output' && v.start !== undefined) {
      attrs.push('initial="approx"');
    }
    if (v.start !== undefined && Number.isFinite(v.start)) {
      attrs.push(`start="${formatXmlNumber(v.start)}"`);
    }
    if (v.min !== undefined && Number.isFinite(v.min)) {
      attrs.push(`min="${formatXmlNumber(v.min)}"`);
    }
    if (v.max !== undefined && Number.isFinite(v.max)) {
      attrs.push(`max="${formatXmlNumber(v.max)}"`);
    }
    if (v.unit) {
      attrs.push(`unit="${escapeXmlAttr(v.unit)}"`);
    }
    if (v.description) {
      attrs.push(`description="${escapeXmlAttr(v.description)}"`);
    }

    varLines.push(`    <Float64 ${attrs.join(' ')} />`);

    if (v.causality === 'output') {
      let deps = contactDepsStr;
      if (v.dofIndex !== undefined) {
        deps = `${FMU_VR.NEURAL_RESIDUAL_ALPHA} ${getVrUTorque(v.dofIndex)} ${getVrUTargetPos(v.dofIndex)}`;
      }
      outputLines.push(`    <Output valueReference="${v.valueReference}" dependencies="${deps}" />`);
      initialUnknownLines.push(`    <InitialUnknown valueReference="${v.valueReference}" />`);
    }
  }

  const stepStr = formatXmlNumber(fixedInternalStepSize);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<fmiModelDescription`,
    `  fmiVersion="${FMI3_VERSION}"`,
    `  modelName="${escapeXmlAttr(modelName)}"`,
    `  instantiationToken="${escapeXmlAttr(instantiationToken)}"`,
    `  version="${escapeXmlAttr(version)}"`,
    `  generationTool="${escapeXmlAttr(generationTool)}"`,
    `  generationDateAndTime="${escapeXmlAttr(generationDateAndTime)}"`,
    `  variableNamingConvention="structured"`,
    `  description="${escapeXmlAttr(description)}">`,
    `  <CoSimulation`,
    `    modelIdentifier="${escapeXmlAttr(safeId)}"`,
    `    canHandleVariableCommunicationStepSize="true"`,
    `    fixedInternalStepSize="${stepStr}"`,
    `    canGetAndSetFMUState="true"`,
    `    hasEventMode="false" />`,
    FMI3_UNIT_DEFINITIONS_XML,
    `  <DefaultExperiment startTime="0" stopTime="1" stepSize="${stepStr}" />`,
    `  <ModelVariables>`,
    ...varLines,
    `  </ModelVariables>`,
    `  <ModelStructure>`,
    ...outputLines,
    ...initialUnknownLines,
    `  </ModelStructure>`,
    `</fmiModelDescription>`,
    '',
  ].join('\n');
}

/**
 * Emits the FMI Layered Standard for WebAssembly (`org.modelica.fmi-ls-wasm`)
 * manifest XML stored at `extra/org.modelica.fmi-ls-wasm/manifest.xml`.
 */
export function buildFmiLsWasmManifestXml(modelIdentifier: string): string {
  const safeId = sanitizeModelIdentifier(modelIdentifier);
  const wasmPath = `binaries/wasm32-wasip2/${safeId}.wasm`;
  const glbPath = `resources/${safeId}.glb`;

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<fmiLayeredStandardManifest`,
    `  fmi-ls-name="${FMI_LS_WASM_NAME}"`,
    `  fmi-ls-version="${FMI_LS_WASM_VERSION}"`,
    `  fmi-ls-description="${FMI_LS_WASM_DESCRIPTION}"`,
    `  fmiVersion="${FMI3_VERSION}"`,
    `  generationTool="${escapeXmlAttr(GEMMAI_FMU_GENERATION_TOOL)}">`,
    `  <WasmBinary`,
    `    modelIdentifier="${escapeXmlAttr(safeId)}"`,
    `    target="wasm32-wasip2"`,
    `    abi="fmi3-c-abi"`,
    `    path="${escapeXmlAttr(wasmPath)}" />`,
    `  <Resources>`,
    `    <Resource path="resources/meraki_recipe.json" mediaType="application/json" />`,
    `    <Resource path="${escapeXmlAttr(glbPath)}" mediaType="model/gltf-binary" />`,
    `    <Resource path="resources/physics_params.json" mediaType="application/json" />`,
    `    <Resource path="resources/neural_residual.safetensors" mediaType="application/octet-stream" />`,
    `  </Resources>`,
    `</fmiLayeredStandardManifest>`,
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Lightweight Zero-Dependency XML Parser (Browser + Node.js compatible)
// ---------------------------------------------------------------------------

interface ParsedXmlTag {
  name: string;
  attrs: Record<string, string>;
}

function stripXmlComments(xml: string): string {
  return xml.replace(/<!--[\s\S]*?-->/g, '');
}

function parseAttributes(rawAttrStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null = attrRegex.exec(rawAttrStr);
  while (match !== null) {
    const key = match[1];
    const rawVal = match[2] !== undefined ? match[2] : (match[3] ?? '');
    attrs[key] = unescapeXmlAttr(rawVal);
    match = attrRegex.exec(rawAttrStr);
  }
  return attrs;
}

function findFirstTag(xml: string, tagName: string): ParsedXmlTag | null {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}(?:\\s+([^>]*?))?\\s*\\/?>`, 'i');
  const match = regex.exec(xml);
  if (!match) {
    return null;
  }
  return {
    name: tagName,
    attrs: parseAttributes(match[1] ?? ''),
  };
}

function findAllTags(xml: string, tagName: string): ParsedXmlTag[] {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}(?:\\s+([^>]*?))?\\s*\\/?>`, 'gi');
  const tags: ParsedXmlTag[] = [];
  let match: RegExpExecArray | null = regex.exec(xml);
  while (match !== null) {
    tags.push({
      name: tagName,
      attrs: parseAttributes(match[1] ?? ''),
    });
    match = regex.exec(xml);
  }
  return tags;
}

function extractSectionInner(xml: string, tagName: string): string | null {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = regex.exec(xml);
  return match ? match[1] : null;
}

function parseOptionalNumber(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim().length === 0) {
    return undefined;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function parseXmlBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined) {
    return fallback;
  }
  const lowered = raw.trim().toLowerCase();
  if (lowered === 'true' || lowered === '1') return true;
  if (lowered === 'false' || lowered === '0') return false;
  return fallback;
}

function inferDofIndexFromVr(vr: number): number | undefined {
  if (vr < 100) {
    return undefined;
  }
  const base = Math.floor(vr / 100) * 100;
  const idx = vr - base;
  if (
    idx >= 0 &&
    idx < FMU_MAX_DOF &&
    (base === FMU_VR.U_TORQUE_BASE ||
      base === FMU_VR.U_TARGET_POS_BASE ||
      base === FMU_VR.Q_POS_BASE ||
      base === FMU_VR.Q_VEL_BASE ||
      base === FMU_VR.Q_ACC_BASE ||
      base === FMU_VR.RESIDUAL_DELTA_BASE ||
      base === FMU_VR.PARAM_MASS_BASE ||
      base === FMU_VR.PARAM_INERTIA_BASE ||
      base === FMU_VR.PARAM_DAMPING_BASE ||
      base === FMU_VR.PARAM_COULOMB_FRICTION_BASE ||
      base === FMU_VR.PARAM_VISCOUS_FRICTION_BASE ||
      base === FMU_VR.PARAM_Q_MIN_BASE ||
      base === FMU_VR.PARAM_Q_MAX_BASE ||
      base === FMU_VR.PARAM_STIFFNESS_BASE)
  ) {
    return idx;
  }
  return undefined;
}

const VALID_CAUSALITIES = new Set<Fmi3Causality>([
  'parameter',
  'calculatedParameter',
  'input',
  'output',
  'local',
  'independent',
]);

const VALID_VARIABILITIES = new Set<Fmi3Variability>([
  'constant',
  'fixed',
  'tunable',
  'discrete',
  'continuous',
]);

/**
 * Parses and validates an FMI 3.0 `modelDescription.xml` document identically
 * in Browser and Node.js runtimes without relying on `DOMParser`.
 */
export function parseAndValidateModelDescriptionXml(xml: string): ParsedModelDescription {
  const errors: string[] = [];
  const cleaned = stripXmlComments(String(xml ?? ''));

  const rootTag = findFirstTag(cleaned, 'fmiModelDescription');
  const coSimTag = findFirstTag(cleaned, 'CoSimulation');

  if (!rootTag) {
    errors.push('Missing <fmiModelDescription> root element');
  }
  if (!coSimTag) {
    errors.push('Missing <CoSimulation> element inside modelDescription.xml');
  }

  const fmiVersion = rootTag?.attrs.fmiVersion ?? '';
  const modelName = rootTag?.attrs.modelName ?? '';
  const instantiationToken = rootTag?.attrs.instantiationToken ?? '';
  const version = rootTag?.attrs.version ?? '';
  const generationTool = rootTag?.attrs.generationTool ?? '';
  const generationDateAndTime = rootTag?.attrs.generationDateAndTime ?? '';

  if (fmiVersion !== FMI3_VERSION) {
    errors.push(`Unsupported fmiVersion "${fmiVersion}" (expected "${FMI3_VERSION}")`);
  }
  if (!modelName.trim()) {
    errors.push('Missing non-empty modelName attribute on <fmiModelDescription>');
  }
  if (!instantiationToken.trim()) {
    errors.push('Missing non-empty instantiationToken attribute on <fmiModelDescription>');
  } else if (!UUID_REGEX.test(instantiationToken.trim()) && instantiationToken.trim().length < 8) {
    errors.push(`Suspiciously short instantiationToken "${instantiationToken}"`);
  }
  if (!version.trim()) {
    errors.push('Missing version attribute on <fmiModelDescription>');
  }

  const modelIdentifier = coSimTag?.attrs.modelIdentifier ?? '';
  if (!modelIdentifier || !MODEL_IDENTIFIER_REGEX.test(modelIdentifier)) {
    errors.push(
      `Invalid or missing CoSimulation modelIdentifier "${modelIdentifier}" (expected C-safe snake_case identifier)`,
    );
  }

  const parsedStep = parseOptionalNumber(coSimTag?.attrs.fixedInternalStepSize);
  const fixedInternalStepSize =
    parsedStep !== undefined && parsedStep > 0 ? parsedStep : FMU_DEFAULT_FIXED_STEP_SIZE;
  if (parsedStep !== undefined && parsedStep <= 0) {
    errors.push(`Invalid fixedInternalStepSize "${coSimTag?.attrs.fixedInternalStepSize}" (must be > 0)`);
  }

  const canHandleVariableCommunicationStepSize = parseXmlBoolean(
    coSimTag?.attrs.canHandleVariableCommunicationStepSize,
    false,
  );
  const canGetAndSetFMUState = parseXmlBoolean(coSimTag?.attrs.canGetAndSetFMUState, false);
  const hasEventMode = parseXmlBoolean(coSimTag?.attrs.hasEventMode, false);

  const variables: Fmi3ModelVariable[] = [];
  const seenVrs = new Set<number>();
  const seenNames = new Set<string>();
  const outputVrSet = new Set<number>();

  const modelVarsSection = extractSectionInner(cleaned, 'ModelVariables');
  if (modelVarsSection === null) {
    errors.push('Missing <ModelVariables> section in modelDescription.xml');
  } else {
    const float64Tags = findAllTags(modelVarsSection, 'Float64');
    if (float64Tags.length === 0) {
      errors.push('<ModelVariables> contains zero <Float64> variable declarations');
    }

    for (const tag of float64Tags) {
      const name = tag.attrs.name ?? '';
      const vrRaw = tag.attrs.valueReference;
      const vr = vrRaw !== undefined ? Number(vrRaw) : Number.NaN;
      const causalityRaw = (tag.attrs.causality ?? 'local') as Fmi3Causality;
      const variabilityRaw = (tag.attrs.variability ?? 'continuous') as Fmi3Variability;

      if (!name.trim()) {
        errors.push(`Variable with valueReference="${vrRaw ?? ''}" is missing a name`);
        continue;
      }
      if (!Number.isInteger(vr) || vr < 0 || vr > 0xffffffff) {
        errors.push(`Variable "${name}" has invalid uint32 valueReference "${vrRaw ?? ''}"`);
        continue;
      }
      if (seenVrs.has(vr)) {
        errors.push(`Duplicate valueReference ${vr} on variable "${name}"`);
      }
      seenVrs.add(vr);

      if (seenNames.has(name)) {
        errors.push(`Duplicate variable name "${name}"`);
      }
      seenNames.add(name);

      const causality: Fmi3Causality = VALID_CAUSALITIES.has(causalityRaw)
        ? causalityRaw
        : 'local';
      if (!VALID_CAUSALITIES.has(causalityRaw)) {
        errors.push(`Variable "${name}" has invalid causality "${String(causalityRaw)}"`);
      }

      const variability: Fmi3Variability = VALID_VARIABILITIES.has(variabilityRaw)
        ? variabilityRaw
        : 'continuous';
      if (!VALID_VARIABILITIES.has(variabilityRaw)) {
        errors.push(`Variable "${name}" has invalid variability "${String(variabilityRaw)}"`);
      }

      const start = parseOptionalNumber(tag.attrs.start);
      const min = parseOptionalNumber(tag.attrs.min);
      const max = parseOptionalNumber(tag.attrs.max);

      if (min !== undefined && max !== undefined && min > max) {
        errors.push(`Variable "${name}" has min (${min}) > max (${max})`);
      }
      if (start !== undefined && min !== undefined && start < min - 1e-12) {
        errors.push(`Variable "${name}" start (${start}) is below min (${min})`);
      }
      if (start !== undefined && max !== undefined && start > max + 1e-12) {
        errors.push(`Variable "${name}" start (${start}) exceeds max (${max})`);
      }

      if (causality === 'output') {
        outputVrSet.add(vr);
      }

      const dofIndex = inferDofIndexFromVr(vr);
      variables.push({
        name,
        valueReference: vr,
        causality,
        variability,
        type: 'Float64',
        ...(start !== undefined ? { start } : {}),
        ...(min !== undefined ? { min } : {}),
        ...(max !== undefined ? { max } : {}),
        ...(tag.attrs.unit ? { unit: tag.attrs.unit } : {}),
        ...(tag.attrs.description ? { description: tag.attrs.description } : {}),
        ...(dofIndex !== undefined ? { dofIndex } : {}),
      });
    }
  }

  const outputs: number[] = [];
  const initialUnknowns: number[] = [];
  const modelStructureSection = extractSectionInner(cleaned, 'ModelStructure');
  if (modelStructureSection === null) {
    errors.push('Missing <ModelStructure> section in modelDescription.xml');
  } else {
    const outputTags = findAllTags(modelStructureSection, 'Output');
    for (const tag of outputTags) {
      const vr = Number(tag.attrs.valueReference);
      if (!Number.isInteger(vr) || vr < 0) {
        errors.push(`Invalid <Output valueReference="${tag.attrs.valueReference ?? ''}" />`);
        continue;
      }
      if (!outputVrSet.has(vr)) {
        errors.push(
          `<ModelStructure><Output valueReference="${vr}" /> does not reference a causality="output" variable`,
        );
      }
      outputs.push(vr);
    }

    const initTags = findAllTags(modelStructureSection, 'InitialUnknown');
    for (const tag of initTags) {
      const vr = Number(tag.attrs.valueReference);
      if (!Number.isInteger(vr) || vr < 0) {
        errors.push(
          `Invalid <InitialUnknown valueReference="${tag.attrs.valueReference ?? ''}" />`,
        );
        continue;
      }
      if (!seenVrs.has(vr)) {
        errors.push(
          `<ModelStructure><InitialUnknown valueReference="${vr}" /> does not exist in <ModelVariables>`,
        );
      }
      initialUnknowns.push(vr);
    }

    for (const outVr of outputVrSet) {
      if (!outputs.includes(outVr)) {
        errors.push(
          `Output variable valueReference=${outVr} is missing from <ModelStructure><Output>`,
        );
      }
    }
  }

  return {
    fmiVersion,
    modelName,
    modelIdentifier,
    instantiationToken,
    version,
    generationTool,
    generationDateAndTime,
    fixedInternalStepSize,
    canHandleVariableCommunicationStepSize,
    canGetAndSetFMUState,
    hasEventMode,
    variables,
    outputs,
    initialUnknowns,
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Parses and validates an FMI Layered Standard for WebAssembly manifest
 * (`extra/org.modelica.fmi-ls-wasm/manifest.xml`) in Browser and Node.js.
 */
export function validateFmiLsWasmManifestXml(
  xml: string,
  expectedModelIdentifier?: string,
): ParsedFmiLsWasmManifest {
  const errors: string[] = [];
  const cleaned = stripXmlComments(String(xml ?? ''));

  const manifestTag =
    findFirstTag(cleaned, 'fmiLayeredStandardManifest') ??
    findFirstTag(cleaned, 'fmi-ls-manifest') ??
    findFirstTag(cleaned, 'manifest');

  if (!manifestTag) {
    errors.push('Missing FMI-LS-WASM manifest root element');
  }

  const fmiLsName = manifestTag?.attrs['fmi-ls-name'] ?? '';
  const fmiLsVersion = manifestTag?.attrs['fmi-ls-version'] ?? '';
  const fmiLsDescription = manifestTag?.attrs['fmi-ls-description'] ?? '';

  if (fmiLsName !== FMI_LS_WASM_NAME) {
    errors.push(
      `Invalid fmi-ls-name "${fmiLsName}" (expected "${FMI_LS_WASM_NAME}")`,
    );
  }
  if (!fmiLsVersion.trim()) {
    errors.push('Missing fmi-ls-version attribute on FMI-LS-WASM manifest');
  }
  if (!fmiLsDescription.trim()) {
    errors.push('Missing fmi-ls-description attribute on FMI-LS-WASM manifest');
  }

  const wasmBinaryTag = findFirstTag(cleaned, 'WasmBinary');
  let wasmBinaryPath = wasmBinaryTag?.attrs.path ?? '';
  if (!wasmBinaryPath) {
    const fallbackMatch = /binaries\/wasm32-wasip2\/[A-Za-z0-9_.-]+\.wasm/.exec(cleaned);
    if (fallbackMatch) {
      wasmBinaryPath = fallbackMatch[0];
    }
  }

  if (!wasmBinaryPath) {
    errors.push('FMI-LS-WASM manifest does not declare a binaries/wasm32-wasip2/<modelIdentifier>.wasm binary path');
  } else {
    if (
      wasmBinaryPath.startsWith('/') ||
      wasmBinaryPath.startsWith('./') ||
      wasmBinaryPath.includes('\\')
    ) {
      errors.push(`Invalid FMI-LS-WASM binary path "${wasmBinaryPath}" (must use clean relative forward slashes)`);
    }
    if (!wasmBinaryPath.startsWith('binaries/wasm32-wasip2/') || !wasmBinaryPath.endsWith('.wasm')) {
      errors.push(
        `FMI-LS-WASM binary path "${wasmBinaryPath}" must match binaries/wasm32-wasip2/<modelIdentifier>.wasm`,
      );
    }
    if (expectedModelIdentifier) {
      const expectedPath = `binaries/wasm32-wasip2/${expectedModelIdentifier}.wasm`;
      if (wasmBinaryPath !== expectedPath) {
        errors.push(
          `FMI-LS-WASM binary path "${wasmBinaryPath}" does not match expected "${expectedPath}"`,
        );
      }
    }
  }

  return {
    fmiLsName,
    fmiLsVersion,
    fmiLsDescription,
    wasmBinaryPath,
    valid: errors.length === 0,
    errors,
  };
}
