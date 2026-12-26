/**
 * Precision DOF Physical Unit / Human Label Derivation & Zero-GC Ring-Buffer
 * Telemetry Exporter (.JSON / .CSV) for Meraki Genesis Forge ∞ / Gemmai ∞ Co-Sim.
 *
 * Derives explicit physical labels & units (`rad` vs `m`, e.g. `HGR20 Spine (m)`,
 * `R.Shoulder CAN 1 (rad)`, `L.Foot Pitch (rad)`) cleanly from `modelDescription.xml`
 * and `physics_params.json`, and serializes `FmuTraceRingBuffer` snapshots for
 * offline sim-to-real analysis with zero per-tick allocations during 144 Hz stepping.
 */

import {
  GEMMAI_FMU_GENERATION_TOOL,
  getVrQPos,
  type Fmi3ModelVariable,
  type FmuPhysicsParams,
  type ParsedModelDescription,
  type UnpackedFmuArchive,
} from './types';
import {
  createEmptyTraceRingSummary,
  type FmuTraceRingBuffer,
  type FmuTraceRingSummary,
} from './traceRingBuffer';

export const GEMMAI_FMU_TELEMETRY_EXPORT_SCHEMA = 'gemmai_fmu_cosim_telemetry_v1' as const;

export interface FmuDofDescriptor {
  dofIndex: number;
  rawJointName: string;
  label: string;
  shortLabel: string;
  chipLabel: string;
  labelWithUnit: string;
  shortLabelWithUnit: string;
  isLinear: boolean;
  posUnit: 'm' | 'rad';
  velUnit: 'm/s' | 'rad/s';
  accUnit: 'm/s²' | 'rad/s²';
  accUnitXml: 'm/s2' | 'rad/s2';
  actuationUnit: 'N' | 'N·m';
  actuationUnitXml: 'N' | 'N.m';
  qMin: number;
  qMax: number;
  maxTorque: number;
}

export interface FmuTelemetryExportSample {
  index: number;
  timeS: number;
  qPosAnalytical: number;
  qPosHybrid: number;
  qPosDivergence: number;
  qVelAnalytical: number;
  qVelHybrid: number;
  qVelDivergence: number;
  absAlphaFNn: number;
  contactImpulseFoleyNs: number;
}

export interface FmuTelemetryExportOptions {
  modelIdentifier: string;
  modelName?: string;
  fmiVersion?: string;
  modelVersion?: string;
  totalDof: number;
  activeDofIndex: number;
  dofDescriptor: FmuDofDescriptor;
  alpha: number;
  measuredHz?: number;
  exportedAtIso?: string;
}

export interface FmuTelemetryExportPayload {
  schema: typeof GEMMAI_FMU_TELEMETRY_EXPORT_SCHEMA;
  generator: typeof GEMMAI_FMU_GENERATION_TOOL;
  exportedAtIso: string;
  modelIdentifier: string;
  modelName: string;
  fmiVersion: string;
  modelVersion: string;
  totalDof: number;
  activeDofIndex: number;
  dofDescriptor: FmuDofDescriptor;
  alpha: number;
  measuredHz: number;
  sampleCount: number;
  ringCapacity: number;
  summary: FmuTraceRingSummary;
  samples: FmuTelemetryExportSample[];
}

const UPPERCASE_TOKENS = new Set([
  'can',
  'dof',
  'hgr20',
  'ik',
  'vrm',
  'nema',
  'pid',
  'pd',
  'ode',
]);

function formatWordToken(token: string): string {
  const lower = token.toLowerCase();
  if (UPPERCASE_TOKENS.has(lower)) {
    return lower.toUpperCase();
  }
  if (/^j\d+$/i.test(token)) {
    return token.toUpperCase();
  }
  if (/^can\d+$/i.test(token)) {
    return `CAN ${token.slice(3)}`;
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function splitIdentifierWords(raw: string): string[] {
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .split(/[^A-Za-z0-9]+/)
    .filter((part) => part.length > 0);
}

function isExplicitRevoluteJointName(rawJointName: string): boolean {
  return /(?:^|_)(pitch|roll|yaw)$/i.test(rawJointName.trim());
}

function isPhysicalLinearJoint(
  rawJointName: string,
  preset: string | undefined,
  xmlPosUnit: string | undefined,
): boolean {
  const trimmed = rawJointName.trim();
  const lower = trimmed.toLowerCase();

  // Explicit revolute axes (e.g. humanoid `spine_pitch`, `spine_roll`, `spine_yaw`) are strictly rotary (`rad`).
  if (isExplicitRevoluteJointName(trimmed)) {
    return false;
  }

  if (preset === 'gemmai_hgr20_spine_1220mm') {
    return true;
  }

  if (xmlPosUnit === 'm') {
    return true;
  }
  if (xmlPosUnit === 'rad') {
    return false;
  }

  return (
    lower.includes('hgr20') ||
    lower.includes('torso_lift') ||
    lower.includes('lift') ||
    lower.includes('linear') ||
    lower.includes('prismatic') ||
    lower.includes('rail') ||
    lower.includes('slider') ||
    lower.includes('spine') ||
    lower.endsWith('_m')
  );
}

function formatPhysicalJointLabels(
  rawJointName: string,
  dofIndex: number,
  totalDof: number,
  posUnit: 'm' | 'rad',
): {
  label: string;
  shortLabel: string;
  chipLabel: string;
} {
  const trimmed = rawJointName.trim();
  const lower = trimmed.toLowerCase();
  const prefix = totalDof > 1 ? `J${dofIndex} · ` : '';

  // 1. Gemmai 1220 mm HGR20 linear torso lift spine
  if (
    lower.includes('hgr20') ||
    lower.includes('torso_lift') ||
    (lower.includes('spine') && !isExplicitRevoluteJointName(trimmed))
  ) {
    const base = 'HGR20 Spine';
    return {
      label: base,
      shortLabel: base,
      chipLabel: `${prefix}${base} (${posUnit})`,
    };
  }

  // 2. Bimanual 16-DOF SteadyWin OpenArm CAN joints: `r_openarm_can1_shoulder_pitch` / `l_openarm_can18_gripper`
  const bimanualCanMatch = /^([rl])_openarm_can(\d+)_(.+)$/i.exec(trimmed);
  if (bimanualCanMatch) {
    const side = bimanualCanMatch[1].toLowerCase() === 'r' ? 'R.' : 'L.';
    const canId = bimanualCanMatch[2];
    const tailWords = splitIdentifierWords(bimanualCanMatch[3]).map(formatWordToken);
    const partWord = tailWords[0] ?? 'Joint';
    const fullPart = tailWords.join(' ');
    const label = `${side}${fullPart} CAN ${canId}`;
    const shortLabel = `${side}${partWord} CAN ${canId}`;
    return {
      label,
      shortLabel,
      chipLabel: `${prefix}${label} (${posUnit})`,
    };
  }

  // 3. 7-DOF SteadyWin OpenArm joints: `openarm_j1_shoulder_pitch`
  const openArmMatch = /^openarm_j(\d+)_(.+)$/i.exec(trimmed);
  if (openArmMatch) {
    const jNum = openArmMatch[1];
    const tail = splitIdentifierWords(openArmMatch[2]).map(formatWordToken).join(' ');
    const label = `OpenArm J${jNum} ${tail}`.trim();
    const shortLabel = `J${jNum} ${tail}`.trim();
    return {
      label,
      shortLabel,
      chipLabel: `${shortLabel} (${posUnit})`,
    };
  }

  // 4. Anatomical / MuJoCo humanoid joints: `leftFoot_pitch`, `rightUpperLeg_roll`, `leftLowerArm_pitch`
  const sidedMatch = /^(left|right)(?:_+|(?=[A-Z]))(.+)$/.exec(trimmed);
  if (sidedMatch) {
    const side = sidedMatch[1].toLowerCase() === 'left' ? 'L.' : 'R.';
    const words = splitIdentifierWords(sidedMatch[2]).map(formatWordToken);
    const label = `${side}${words.join(' ')}`;
    return {
      label,
      shortLabel: label,
      chipLabel: `${prefix}${label} (${posUnit})`,
    };
  }

  // 5. Generic snake_case / camelCase joints (`spine_pitch`, `valve_dial_shaft`, `leg_pair1_l_hip`, etc.)
  const words = splitIdentifierWords(trimmed)
    .filter((w) => !(w.toLowerCase() === 'm' && posUnit === 'm'))
    .map(formatWordToken);
  const label = words.length > 0 ? words.join(' ') : `DOF ${dofIndex}`;
  return {
    label,
    shortLabel: label,
    chipLabel: `${prefix}${label} (${posUnit})`,
  };
}

function extractJointNameFromXmlDescription(desc: string | undefined): string | null {
  if (!desc) return null;
  const marker = ' for ';
  const idx = desc.lastIndexOf(marker);
  if (idx < 0) return null;
  const candidate = desc.slice(idx + marker.length).trim();
  return candidate.length > 0 ? candidate : null;
}

function readParamOrFallback(
  arr: readonly number[] | undefined,
  idx: number,
  fallback: number,
): number {
  if (!arr || arr.length === 0) return fallback;
  const v = idx < arr.length ? arr[idx] : arr[arr.length - 1];
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Derives explicit physical DOF labels & SI units (`rad` vs `m`, `rad/s` vs `m/s`,
 * `rad/s²` vs `m/s²`, `N·m` vs `N`) across all `0..dof-1` coordinates from
 * `modelDescription.xml` and `physics_params.json`.
 */
export function deriveFmuDofDescriptors(
  physicsParams: FmuPhysicsParams,
  modelDescription?: ParsedModelDescription | null,
): FmuDofDescriptor[] {
  const dof = Math.max(1, Math.floor(physicsParams.dof || 1));
  const qPosVarByVr = new Map<number, Fmi3ModelVariable>();
  if (modelDescription?.variables) {
    for (const v of modelDescription.variables) {
      if (v.valueReference >= 300 && v.valueReference < 400) {
        qPosVarByVr.set(v.valueReference, v);
      }
    }
  }

  const descriptors: FmuDofDescriptor[] = [];
  for (let i = 0; i < dof; i += 1) {
    const qPosVar = qPosVarByVr.get(getVrQPos(i));
    const xmlFallbackName = extractJointNameFromXmlDescription(qPosVar?.description);
    const rawJointName =
      (physicsParams.jointNames?.[i] && physicsParams.jointNames[i].trim()) ||
      xmlFallbackName ||
      `dof_${i}`;

    const linear = isPhysicalLinearJoint(rawJointName, physicsParams.preset, qPosVar?.unit);
    const posUnit: 'm' | 'rad' = linear ? 'm' : 'rad';
    const velUnit: 'm/s' | 'rad/s' = linear ? 'm/s' : 'rad/s';
    const accUnit: 'm/s²' | 'rad/s²' = linear ? 'm/s²' : 'rad/s²';
    const accUnitXml: 'm/s2' | 'rad/s2' = linear ? 'm/s2' : 'rad/s2';
    const actuationUnit: 'N' | 'N·m' = linear ? 'N' : 'N·m';
    const actuationUnitXml: 'N' | 'N.m' = linear ? 'N' : 'N.m';

    const { label, shortLabel, chipLabel } = formatPhysicalJointLabels(
      rawJointName,
      i,
      dof,
      posUnit,
    );

    descriptors.push({
      dofIndex: i,
      rawJointName,
      label,
      shortLabel,
      chipLabel,
      labelWithUnit: `${label} (${posUnit})`,
      shortLabelWithUnit: `${shortLabel} (${posUnit})`,
      isLinear: linear,
      posUnit,
      velUnit,
      accUnit,
      accUnitXml,
      actuationUnit,
      actuationUnitXml,
      qMin: readParamOrFallback(physicsParams.qMin, i, -Math.PI),
      qMax: readParamOrFallback(physicsParams.qMax, i, Math.PI),
      maxTorque: readParamOrFallback(physicsParams.maxTorque, i, 40),
    });
  }

  return descriptors;
}

export function deriveFmuArchiveDofDescriptors(
  unpacked: Pick<UnpackedFmuArchive, 'physicsParams' | 'modelDescription'>,
): FmuDofDescriptor[] {
  return deriveFmuDofDescriptors(unpacked.physicsParams, unpacked.modelDescription);
}

/**
 * Resolves the human-readable SI physical unit for any FMI 3.0 `<ModelVariables>` pin,
 * reconciled with the DOF's physical kinematics (`rad` vs `m`, `N·m` vs `N`).
 */
export function resolveFmiVariablePhysicalUnit(
  variable: Fmi3ModelVariable,
  dofDescriptors: readonly FmuDofDescriptor[],
): string {
  const dofIdx = variable.dofIndex;
  const desc = dofIdx !== undefined ? dofDescriptors[dofIdx] : undefined;
  if (desc) {
    const n = variable.name;
    if (n.startsWith('u_torque_') || n.startsWith('param_coulomb_friction_')) {
      return desc.actuationUnit;
    }
    if (
      n.startsWith('u_target_pos_') ||
      n.startsWith('q_pos_') ||
      n.startsWith('param_q_min_') ||
      n.startsWith('param_q_max_')
    ) {
      return desc.posUnit;
    }
    if (n.startsWith('q_vel_')) {
      return desc.velUnit;
    }
    if (n.startsWith('q_acc_') || n.startsWith('residual_delta_')) {
      return desc.accUnit;
    }
    if (n.startsWith('param_damping_') || n.startsWith('param_viscous_friction_')) {
      return desc.isLinear ? 'N·s/m' : 'N·m·s/rad';
    }
    if (n.startsWith('param_stiffness_')) {
      return desc.isLinear ? 'N/m' : 'N·m/rad';
    }
    if (n.startsWith('param_mass_')) {
      return 'kg';
    }
    if (n.startsWith('param_inertia_')) {
      return 'kg·m²';
    }
  }
  return variable.unit ?? '';
}

/**
 * Formats an FMI 3.0 input or tunable parameter variable pin label with explicit
 * physical joint name & unit (e.g. `Drive Force · HGR20 Spine (N)` or `Target · R.Shoulder Pitch CAN 1 (rad)`).
 */
export function formatFmiPinDisplayLabel(
  variable: Fmi3ModelVariable,
  dofDescriptors: readonly FmuDofDescriptor[],
): string {
  const dofIdx = variable.dofIndex ?? 0;
  const desc = dofDescriptors[dofIdx];
  if (!desc) {
    return variable.name;
  }
  const n = variable.name;
  if (n.startsWith('u_torque_')) {
    const kind = desc.isLinear ? 'Force' : 'Torque';
    return `${kind} u_${dofIdx} · ${desc.label} (${desc.actuationUnit})`;
  }
  if (n.startsWith('u_target_pos_')) {
    return `Target q*_${dofIdx} · ${desc.label} (${desc.posUnit})`;
  }
  if (n.startsWith('param_mass_')) {
    return `Mass m_${dofIdx} · ${desc.label} (kg)`;
  }
  if (n.startsWith('param_inertia_')) {
    return `Inertia I_${dofIdx} · ${desc.label} (kg·m²)`;
  }
  if (n.startsWith('param_damping_')) {
    return `Damping b_${dofIdx} · ${desc.label}`;
  }
  if (n.startsWith('param_coulomb_friction_')) {
    return `Coulomb τc_${dofIdx} · ${desc.label}`;
  }
  if (n.startsWith('param_viscous_friction_')) {
    return `Viscous fv_${dofIdx} · ${desc.label}`;
  }
  if (n.startsWith('param_q_min_')) {
    return `Limit qMin_${dofIdx} · ${desc.label} (${desc.posUnit})`;
  }
  if (n.startsWith('param_q_max_')) {
    return `Limit qMax_${dofIdx} · ${desc.label} (${desc.posUnit})`;
  }
  if (n.startsWith('param_stiffness_')) {
    return `Stiffness kp_${dofIdx} · ${desc.label}`;
  }
  return `${variable.name} · ${desc.label}`;
}

function sanitizeFiniteNumber(value: number): number {
  if (!Number.isFinite(value) || Object.is(value, -0)) {
    return 0;
  }
  return value;
}

function escapeCsvCell(raw: string): string {
  if (raw.includes(',') || raw.includes('"') || raw.includes('\n') || raw.includes('\r')) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/**
 * Snapshots the live zero-GC `FmuTraceRingBuffer` in chronological (`oldest -> newest`)
 * order into a structured Gemmai ∞ Sim-to-Real telemetry payload.
 * Executed strictly on user-initiated 1-Click Export (never inside the 144 Hz tick loop).
 */
export function buildFmuTraceTelemetryPayload(
  ring: FmuTraceRingBuffer,
  options: FmuTelemetryExportOptions,
): FmuTelemetryExportPayload {
  const n = ring.length;
  const samples: FmuTelemetryExportSample[] = new Array<FmuTelemetryExportSample>(n);
  for (let i = 0; i < n; i += 1) {
    const slot = ring.slotAt(i);
    const qAna = sanitizeFiniteNumber(ring.analyticalQPos[slot]);
    const qHyb = sanitizeFiniteNumber(ring.hybridQPos[slot]);
    const vAna = sanitizeFiniteNumber(ring.analyticalQVel[slot]);
    const vHyb = sanitizeFiniteNumber(ring.hybridQVel[slot]);
    samples[i] = {
      index: i,
      timeS: sanitizeFiniteNumber(ring.times[slot]),
      qPosAnalytical: qAna,
      qPosHybrid: qHyb,
      qPosDivergence: sanitizeFiniteNumber(qHyb - qAna),
      qVelAnalytical: vAna,
      qVelHybrid: vHyb,
      qVelDivergence: sanitizeFiniteNumber(vHyb - vAna),
      absAlphaFNn: sanitizeFiniteNumber(ring.residualDelta[slot]),
      contactImpulseFoleyNs: sanitizeFiniteNumber(ring.contactImpulseFoley[slot]),
    };
  }

  const summary = createEmptyTraceRingSummary();
  ring.computeSummaryInto(summary);

  return {
    schema: GEMMAI_FMU_TELEMETRY_EXPORT_SCHEMA,
    generator: GEMMAI_FMU_GENERATION_TOOL,
    exportedAtIso: options.exportedAtIso ?? new Date().toISOString(),
    modelIdentifier: options.modelIdentifier,
    modelName: options.modelName ?? options.modelIdentifier,
    fmiVersion: options.fmiVersion ?? '3.0',
    modelVersion: options.modelVersion ?? '1.0.0',
    totalDof: options.totalDof,
    activeDofIndex: options.activeDofIndex,
    dofDescriptor: { ...options.dofDescriptor },
    alpha: sanitizeFiniteNumber(options.alpha),
    measuredHz: options.measuredHz ?? 144,
    sampleCount: n,
    ringCapacity: ring.capacity,
    summary,
    samples,
  };
}

/**
 * Serializes the live `FmuTraceRingBuffer` into formatted `.JSON` telemetry text
 * with full IEEE-754 Float64 fidelity for offline Python / ROS 2 sim-to-real analysis.
 */
export function formatFmuTraceRingJson(
  ring: FmuTraceRingBuffer,
  options: FmuTelemetryExportOptions,
): string {
  const payload = buildFmuTraceTelemetryPayload(ring, options);
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export const FMU_TELEMETRY_CSV_COLUMNS = [
  'sample_index',
  'time_s',
  'dof_index',
  'joint_name',
  'joint_label',
  'pos_unit',
  'vel_unit',
  'acc_unit',
  'alpha',
  'q_pos_analytical',
  'q_pos_hybrid',
  'q_pos_divergence',
  'q_vel_analytical',
  'q_vel_hybrid',
  'q_vel_divergence',
  'abs_alpha_f_nn',
  'contact_impulse_foley_ns',
] as const;

/**
 * Serializes the live `FmuTraceRingBuffer` into RFC 4180 `.CSV` telemetry text
 * ordered `oldest -> newest` with explicit physical units (`rad` vs `m`) and
 * full Float64 precision.
 */
export function formatFmuTraceRingCsv(
  ring: FmuTraceRingBuffer,
  options: FmuTelemetryExportOptions,
): string {
  const n = ring.length;
  const desc = options.dofDescriptor;
  const alphaVal = sanitizeFiniteNumber(options.alpha);
  const safeJointName = escapeCsvCell(desc.rawJointName);
  const safeJointLabel = escapeCsvCell(desc.labelWithUnit);
  const lines: string[] = new Array<string>(n + 1);
  lines[0] = FMU_TELEMETRY_CSV_COLUMNS.join(',');

  for (let i = 0; i < n; i += 1) {
    const slot = ring.slotAt(i);
    const t = sanitizeFiniteNumber(ring.times[slot]);
    const qAna = sanitizeFiniteNumber(ring.analyticalQPos[slot]);
    const qHyb = sanitizeFiniteNumber(ring.hybridQPos[slot]);
    const qDiv = sanitizeFiniteNumber(qHyb - qAna);
    const vAna = sanitizeFiniteNumber(ring.analyticalQVel[slot]);
    const vHyb = sanitizeFiniteNumber(ring.hybridQVel[slot]);
    const vDiv = sanitizeFiniteNumber(vHyb - vAna);
    const res = sanitizeFiniteNumber(ring.residualDelta[slot]);
    const imp = sanitizeFiniteNumber(ring.contactImpulseFoley[slot]);

    lines[i + 1] = [
      String(i),
      String(t),
      String(options.activeDofIndex),
      safeJointName,
      safeJointLabel,
      desc.posUnit,
      desc.velUnit,
      desc.accUnitXml,
      String(alphaVal),
      String(qAna),
      String(qHyb),
      String(qDiv),
      String(vAna),
      String(vHyb),
      String(vDiv),
      String(res),
      String(imp),
    ].join(',');
  }

  return `${lines.join('\n')}\n`;
}
