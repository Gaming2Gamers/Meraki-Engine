/**
 * Zero-server-roundtrip FMI 3.0 + FMI-LS-WASM `.fmu` ZIP packager, in-memory
 * unpacker/validator, and physics parameter preset derivation engine for
 * Meraki Genesis Forge ∞ / Gemmai Co-Sim.
 *
 * Uses `fflate` (`zipSync` / `unzipSync`) to assemble and verify strict root-level
 * FMI 3.0 `.fmu` archives in < 50 ms on client hardware (Browser & Node.js).
 */

import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { ProceduralRecipe, VrmAnchor } from '../types/recipe';
import { getPrebuiltKernelBytes } from './kernel/prebuiltKernelBytes';
import {
  createZeroInitNeuralResidualSafetensors,
  decodeSafetensors,
  validateNeuralResidualSafetensors,
} from './safetensorsCodec';
import {
  FMU_DEFAULT_FIXED_STEP_SIZE,
  FMU_DEFAULT_GRAVITY,
  FMU_DEFAULT_MAX_ACC,
  FMU_DEFAULT_MAX_VEL,
  FMU_DEFAULT_SUBSTEPS,
  FMU_MAX_DOF,
  FMU_MIN_DOF,
  GEMMAI_FMU_PHYSICS_SCHEMA,
  type DecodedSafetensors,
  type FmuPhysicsParams,
  type FmuPhysicsPresetId,
  type PackageFmuOptions,
  type PackageFmuResult,
  type UnpackedFmuArchive,
} from './types';
import {
  buildFmi3ModelDescriptionXml,
  buildFmiLsWasmManifestXml,
  deriveInstantiationToken,
  parseAndValidateModelDescriptionXml,
  sanitizeModelIdentifier,
  validateFmiLsWasmManifestXml,
} from './xmlSchemaBuilder';

export const FMU_MANIFEST_ARCHIVE_PATH = 'extra/org.modelica.fmi-ls-wasm/manifest.xml' as const;
export const FMU_MODEL_DESCRIPTION_PATH = 'modelDescription.xml' as const;
export const FMU_RECIPE_RESOURCE_PATH = 'resources/meraki_recipe.json' as const;
export const FMU_PHYSICS_PARAMS_PATH = 'resources/physics_params.json' as const;
export const FMU_NEURAL_RESIDUAL_PATH = 'resources/neural_residual.safetensors' as const;

export interface FmuPhysicsPresetDescriptor {
  id: FmuPhysicsPresetId;
  label: string;
  description: string;
  dof: number;
}

export const FMU_PHYSICS_PRESETS: ReadonlyArray<FmuPhysicsPresetDescriptor> = [
  {
    id: 'custom_recipe',
    label: 'Auto (Derive from Meraki Recipe)',
    description: 'Derives mass, inertia, friction, damping, and joint limits from the active Meraki ProceduralRecipe',
    dof: 1,
  },
  {
    id: 'single_dof_damped_actuator',
    label: '1-DOF Damped Actuator (Canonical)',
    description: 'Canonical 1-DOF damped rotary actuator for roundtrip benchmarking and sim-to-real calibration',
    dof: 1,
  },
  {
    id: 'gemmai_bimanual_17dof_openarm_spine',
    label: 'Gemmai 17-DOF Bimanual OpenArm + Spine',
    description:
      'Dual 8-DOF SteadyWin OpenArm (CAN 1..8 & 11..18) + 1220 mm HGR20 torso lift spine bimanual hardware profile',
    dof: 17,
  },
  {
    id: 'gemmai_humanoid_23dof_mujoco_residual',
    label: 'Gemmai 23-DOF MuJoCo Humanoid NeuralODE',
    description:
      '23-DOF coupled humanoid kinematic chain (3-DOF spine, 12-DOF lower limbs, 8-DOF arms) matching MuJoCo benchmark',
    dof: 23,
  },
  {
    id: 'gemmai_openarm_7dof',
    label: 'Gemmai 7-DOF SteadyWin OpenArm',
    description: '7-DOF SteadyWin OpenArm CAN actuator chain (shoulder pitch/roll/yaw, elbow, forearm, wrist pitch/roll)',
    dof: 7,
  },
  {
    id: 'gemmai_hgr20_spine_1220mm',
    label: 'Gemmai 1220mm HGR20 Torso Lift Spine',
    description: '1220 mm HGR20 linear rail torso lift carriage with NEMA 23 brake limits and drag-chain friction',
    dof: 1,
  },
];

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Builds a minimal spec-compliant glTF 2.0 binary `.glb` buffer (empty scene
 * JSON chunk with `glTF` v2 magic) suitable for headless roundtrip tests when
 * no Three.js mesh is mounted.
 */
export function buildMinimalValidGlbBytes(): Uint8Array {
  const jsonText = JSON.stringify({
    asset: {
      version: '2.0',
      generator: 'Meraki Genesis Forge ∞ / Gemmai Co-Sim v1.0',
    },
    scene: 0,
    scenes: [{ name: 'GemmaiCoSimRoot', nodes: [] }],
  });
  const rawJson = strToU8(jsonText);
  const paddedJsonLen = Math.ceil(rawJson.byteLength / 4) * 4;
  const totalLen = 12 + 8 + paddedJsonLen;
  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);

  // glTF 2.0 binary header
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true); // version 2
  view.setUint32(8, totalLen, true);

  // JSON chunk header
  view.setUint32(12, paddedJsonLen, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  out.set(rawJson, 20);
  for (let i = 20 + rawJson.byteLength; i < totalLen; i += 1) {
    out[i] = 0x20; // JSON chunk spec requires ASCII space padding
  }
  return out;
}

function buildSingleDofDampedActuatorPreset(): FmuPhysicsParams {
  return {
    schema: GEMMAI_FMU_PHYSICS_SCHEMA,
    dof: 1,
    integrator: 'rk4',
    substeps: FMU_DEFAULT_SUBSTEPS,
    fixedInternalStepSize: FMU_DEFAULT_FIXED_STEP_SIZE,
    gravity: FMU_DEFAULT_GRAVITY,
    energyClampMaxVel: FMU_DEFAULT_MAX_VEL,
    energyClampMaxAcc: FMU_DEFAULT_MAX_ACC,
    mass: [1.0],
    inertiaDiag: [0.25],
    damping: [0.35],
    coulombFriction: [0.15],
    viscousFriction: [0.1],
    stiffness: [4.0],
    qMin: [-Math.PI],
    qMax: [Math.PI],
    maxTorque: [40.0],
    qPosInit: [0.0],
    qVelInit: [0.0],
    jointNames: ['actuator_dof_0'],
    preset: 'single_dof_damped_actuator',
  };
}

function buildGemmaiOpenArm7DofPreset(): FmuPhysicsParams {
  return {
    schema: GEMMAI_FMU_PHYSICS_SCHEMA,
    dof: 7,
    integrator: 'rk4',
    substeps: FMU_DEFAULT_SUBSTEPS,
    fixedInternalStepSize: FMU_DEFAULT_FIXED_STEP_SIZE,
    gravity: FMU_DEFAULT_GRAVITY,
    energyClampMaxVel: 18.0,
    energyClampMaxAcc: 320.0,
    mass: [1.65, 1.4, 1.15, 0.95, 0.72, 0.55, 0.42],
    inertiaDiag: [0.145, 0.118, 0.086, 0.064, 0.038, 0.022, 0.014],
    damping: [0.85, 0.78, 0.55, 0.52, 0.32, 0.24, 0.18],
    coulombFriction: [0.42, 0.38, 0.26, 0.24, 0.16, 0.12, 0.09],
    viscousFriction: [0.22, 0.2, 0.15, 0.14, 0.09, 0.07, 0.05],
    stiffness: [18.0, 16.0, 12.0, 12.0, 8.0, 6.0, 5.0],
    qMin: [-2.85, -1.75, -2.6, -2.35, -2.8, -1.55, -2.6],
    qMax: [2.85, 1.75, 2.6, 0.15, 2.8, 1.55, 2.6],
    maxTorque: [36.0, 36.0, 24.0, 24.0, 14.0, 10.0, 8.0],
    qPosInit: [0.0, 0.15, 0.0, -0.55, 0.0, 0.0, 0.0],
    qVelInit: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    jointNames: [
      'openarm_j1_shoulder_pitch',
      'openarm_j2_shoulder_roll',
      'openarm_j3_shoulder_yaw',
      'openarm_j4_elbow_pitch',
      'openarm_j5_forearm_roll',
      'openarm_j6_wrist_pitch',
      'openarm_j7_wrist_roll',
    ],
    preset: 'gemmai_openarm_7dof',
  };
}

function buildGemmaiHgr20Spine1220mmPreset(): FmuPhysicsParams {
  return {
    schema: GEMMAI_FMU_PHYSICS_SCHEMA,
    dof: 1,
    integrator: 'rk4',
    substeps: FMU_DEFAULT_SUBSTEPS,
    fixedInternalStepSize: FMU_DEFAULT_FIXED_STEP_SIZE,
    gravity: FMU_DEFAULT_GRAVITY,
    energyClampMaxVel: 1.8,
    energyClampMaxAcc: 24.0,
    mass: [18.5],
    inertiaDiag: [1.85],
    damping: [6.5],
    coulombFriction: [3.2],
    viscousFriction: [2.4],
    stiffness: [45.0],
    qMin: [0.0],
    qMax: [1.22],
    maxTorque: [180.0],
    qPosInit: [0.35],
    qVelInit: [0.0],
    jointNames: ['hgr20_torso_lift_spine_m'],
    preset: 'gemmai_hgr20_spine_1220mm',
  };
}

function buildGemmaiBimanual17DofOpenArmSpinePreset(): FmuPhysicsParams {
  const armMass = [1.65, 1.4, 1.15, 0.95, 0.72, 0.55, 0.42, 0.24];
  const armInertia = [0.145, 0.118, 0.086, 0.064, 0.038, 0.022, 0.014, 0.006];
  const armDamping = [0.85, 0.78, 0.55, 0.52, 0.32, 0.24, 0.18, 0.14];
  const armCoulomb = [0.42, 0.38, 0.26, 0.24, 0.16, 0.12, 0.09, 0.06];
  const armViscous = [0.22, 0.2, 0.15, 0.14, 0.09, 0.07, 0.05, 0.04];
  const armStiffness = [18.0, 16.0, 12.0, 12.0, 8.0, 6.0, 5.0, 4.0];
  const armQMin = [-2.85, -1.75, -2.6, -2.35, -2.8, -1.55, -2.6, 0.0];
  const armQMax = [2.85, 1.75, 2.6, 0.15, 2.8, 1.55, 2.6, 0.85];
  const armMaxTorque = [36.0, 36.0, 24.0, 24.0, 14.0, 10.0, 8.0, 6.0];
  const armQInit = [0.0, 0.15, 0.0, -0.55, 0.0, 0.0, 0.0, 0.2];

  return {
    schema: GEMMAI_FMU_PHYSICS_SCHEMA,
    dof: 17,
    integrator: 'rk4',
    substeps: FMU_DEFAULT_SUBSTEPS,
    fixedInternalStepSize: FMU_DEFAULT_FIXED_STEP_SIZE,
    gravity: FMU_DEFAULT_GRAVITY,
    energyClampMaxVel: 18.0,
    energyClampMaxAcc: 320.0,
    mass: [...armMass, ...armMass, 18.5],
    inertiaDiag: [...armInertia, ...armInertia, 1.85],
    damping: [...armDamping, ...armDamping, 6.5],
    coulombFriction: [...armCoulomb, ...armCoulomb, 3.2],
    viscousFriction: [...armViscous, ...armViscous, 2.4],
    stiffness: [...armStiffness, ...armStiffness, 45.0],
    qMin: [...armQMin, ...armQMin, 0.0],
    qMax: [...armQMax, ...armQMax, 1.22],
    maxTorque: [...armMaxTorque, ...armMaxTorque, 180.0],
    qPosInit: [...armQInit, ...armQInit, 0.35],
    qVelInit: new Array<number>(17).fill(0.0),
    jointNames: [
      'r_openarm_can1_shoulder_pitch',
      'r_openarm_can2_shoulder_roll',
      'r_openarm_can3_shoulder_yaw',
      'r_openarm_can4_elbow_pitch',
      'r_openarm_can5_forearm_roll',
      'r_openarm_can6_wrist_pitch',
      'r_openarm_can7_wrist_roll',
      'r_openarm_can8_gripper',
      'l_openarm_can11_shoulder_pitch',
      'l_openarm_can12_shoulder_roll',
      'l_openarm_can13_shoulder_yaw',
      'l_openarm_can14_elbow_pitch',
      'l_openarm_can15_forearm_roll',
      'l_openarm_can16_wrist_pitch',
      'l_openarm_can17_wrist_roll',
      'l_openarm_can18_gripper',
      'hgr20_torso_lift_spine_1220mm_m',
    ],
    preset: 'gemmai_bimanual_17dof_openarm_spine',
  };
}

function buildGemmaiHumanoid23DofMujocoPreset(): FmuPhysicsParams {
  const jointNames = [
    'spine_pitch',
    'spine_roll',
    'spine_yaw',
    'leftUpperLeg_pitch',
    'leftUpperLeg_roll',
    'leftUpperLeg_yaw',
    'leftLowerLeg_pitch',
    'leftFoot_pitch',
    'leftFoot_roll',
    'rightUpperLeg_pitch',
    'rightUpperLeg_roll',
    'rightUpperLeg_yaw',
    'rightLowerLeg_pitch',
    'rightFoot_pitch',
    'rightFoot_roll',
    'leftUpperArm_pitch',
    'leftUpperArm_roll',
    'leftUpperArm_yaw',
    'leftLowerArm_pitch',
    'rightUpperArm_pitch',
    'rightUpperArm_roll',
    'rightUpperArm_yaw',
    'rightLowerArm_pitch',
  ];

  // Spine (3), Left Leg (6), Right Leg (6), Left Arm (4), Right Arm (4)
  const legMass = [6.2, 6.2, 5.4, 3.8, 1.4, 1.2];
  const legInertia = [0.28, 0.26, 0.22, 0.16, 0.045, 0.038];
  const legDamping = [3.4, 3.2, 2.8, 2.4, 1.4, 1.2];
  const legCoulomb = [1.1, 1.0, 0.85, 0.72, 0.35, 0.3];
  const legViscous = [0.65, 0.6, 0.5, 0.45, 0.22, 0.2];
  const legStiffness = [48.0, 44.0, 36.0, 34.0, 18.0, 15.0];
  const legQMin = [-1.65, -0.75, -0.85, -0.05, -0.85, -0.55];
  const legQMax = [0.95, 0.75, 0.85, 2.35, 0.85, 0.55];
  const legMaxTorque = [120.0, 110.0, 90.0, 100.0, 45.0, 38.0];

  const armMass = [2.4, 2.2, 1.8, 1.4];
  const armInertia = [0.12, 0.11, 0.085, 0.062];
  const armDamping = [1.2, 1.1, 0.9, 0.75];
  const armCoulomb = [0.42, 0.38, 0.3, 0.25];
  const armViscous = [0.24, 0.22, 0.18, 0.15];
  const armStiffness = [20.0, 18.0, 14.0, 12.0];
  const armQMin = [-2.4, -1.65, -1.9, -2.2];
  const armQMax = [2.4, 1.65, 1.9, 0.15];
  const armMaxTorque = [55.0, 50.0, 38.0, 34.0];

  return {
    schema: GEMMAI_FMU_PHYSICS_SCHEMA,
    dof: 23,
    integrator: 'rk4',
    substeps: FMU_DEFAULT_SUBSTEPS,
    fixedInternalStepSize: FMU_DEFAULT_FIXED_STEP_SIZE,
    gravity: FMU_DEFAULT_GRAVITY,
    energyClampMaxVel: 24.0,
    energyClampMaxAcc: 380.0,
    mass: [11.5, 11.5, 9.8, ...legMass, ...legMass, ...armMass, ...armMass],
    inertiaDiag: [0.46, 0.44, 0.36, ...legInertia, ...legInertia, ...armInertia, ...armInertia],
    damping: [4.2, 4.0, 3.6, ...legDamping, ...legDamping, ...armDamping, ...armDamping],
    coulombFriction: [1.4, 1.3, 1.1, ...legCoulomb, ...legCoulomb, ...armCoulomb, ...armCoulomb],
    viscousFriction: [0.8, 0.75, 0.65, ...legViscous, ...legViscous, ...armViscous, ...armViscous],
    stiffness: [62.0, 58.0, 48.0, ...legStiffness, ...legStiffness, ...armStiffness, ...armStiffness],
    qMin: [-0.9, -0.65, -1.1, ...legQMin, ...legQMin, ...armQMin, ...armQMin],
    qMax: [0.9, 0.65, 1.1, ...legQMax, ...legQMax, ...armQMax, ...armQMax],
    maxTorque: [140.0, 130.0, 110.0, ...legMaxTorque, ...legMaxTorque, ...armMaxTorque, ...armMaxTorque],
    qPosInit: new Array<number>(23).fill(0.0),
    qVelInit: new Array<number>(23).fill(0.0),
    jointNames,
    preset: 'gemmai_humanoid_23dof_mujoco_residual',
  };
}

/**
 * Derives physically grounded `FmuPhysicsParams` from any Meraki `ProceduralRecipe`,
 * or returns one of Gemmai ∞'s canonical robotic hardware presets:
 *   - `'gemmai_bimanual_17dof_openarm_spine'` (17-DOF dual SteadyWin OpenArm + 1220 mm HGR20 spine)
 *   - `'gemmai_humanoid_23dof_mujoco_residual'` (23-DOF coupled MuJoCo humanoid NeuralODE)
 *   - `'gemmai_openarm_7dof'` (7-DOF SteadyWin OpenArm CAN actuator chain)
 *   - `'gemmai_hgr20_spine_1220mm'` (1220 mm HGR20 linear torso lift spine + NEMA 23 brake limits)
 *   - `'single_dof_damped_actuator'` (1-DOF canonical test actuator)
 */
export function derivePhysicsParamsFromRecipe(
  recipe?: Partial<ProceduralRecipe> | Record<string, unknown> | null,
  preset?: FmuPhysicsPresetId,
): FmuPhysicsParams {
  const recipeObj = (recipe ?? {}) as Partial<ProceduralRecipe>;
  const nameHint = `${recipeObj.name ?? ''} ${recipeObj.presetId ?? ''} ${recipeObj.customAssetId ?? ''}`.toLowerCase();

  let effectivePreset = preset;
  if (!effectivePreset) {
    if (nameHint.includes('bimanual') || nameHint.includes('17dof')) {
      effectivePreset = 'gemmai_bimanual_17dof_openarm_spine';
    } else if (nameHint.includes('humanoid') || nameHint.includes('23dof') || nameHint.includes('mujoco')) {
      effectivePreset = 'gemmai_humanoid_23dof_mujoco_residual';
    } else if (nameHint.includes('openarm') || nameHint.includes('7dof') || nameHint.includes('steadywin')) {
      effectivePreset = 'gemmai_openarm_7dof';
    } else if (
      nameHint.includes('hgr20') ||
      nameHint.includes('spine_1220') ||
      nameHint.includes('torso_lift')
    ) {
      effectivePreset = 'gemmai_hgr20_spine_1220mm';
    }
  }

  if (effectivePreset === 'gemmai_bimanual_17dof_openarm_spine') {
    return buildGemmaiBimanual17DofOpenArmSpinePreset();
  }
  if (effectivePreset === 'gemmai_humanoid_23dof_mujoco_residual') {
    return buildGemmaiHumanoid23DofMujocoPreset();
  }
  if (effectivePreset === 'gemmai_openarm_7dof') {
    return buildGemmaiOpenArm7DofPreset();
  }
  if (effectivePreset === 'gemmai_hgr20_spine_1220mm') {
    return buildGemmaiHgr20Spine1220mmPreset();
  }
  if (effectivePreset === 'single_dof_damped_actuator') {
    return buildSingleDofDampedActuatorPreset();
  }

  // Derive physically realistic actuator chain from the Meraki ProceduralRecipe
  const rawPhys = recipeObj.physicsParams;
  const geomParams = recipeObj.geometryParams ?? {};
  const anchors: VrmAnchor[] = Array.isArray(recipeObj.vrmAnchors) ? recipeObj.vrmAnchors : [];

  const totalMass = clamp(Number(rawPhys?.massKg ?? 6.5), 0.15, 250.0);
  const surfFriction = clamp(Number(rawPhys?.friction ?? 0.55), 0.02, 2.0);
  const baseDamping = clamp(Number(rawPhys?.damping ?? 0.28), 0.02, 10.0);

  // Extract explicit kinematic anchors (hinges / slides) if present on the recipe
  const kinematicAnchors = anchors.filter(
    (a) =>
      a.kinematicConstraint &&
      (a.kinematicConstraint.type === 'hinge_1dof' ||
        a.kinematicConstraint.type === 'prismatic_slide' ||
        a.kinematicConstraint.type === 'ball_socket_3dof'),
  );

  let dof = 1;
  if (kinematicAnchors.length > 0) {
    dof = clamp(kinematicAnchors.length, FMU_MIN_DOF, 12);
  } else if (recipeObj.family === 'creature_ik') {
    const legPairs = clamp(Math.round(Number(geomParams.legPairs ?? 2)), 2, 4);
    dof = legPairs * 2;
  } else if (recipeObj.family === 'curves_strands') {
    dof = 3;
  } else if (recipeObj.family === 'soft_body_xpbd') {
    dof = 2;
  } else if (recipeObj.family === 'cad_hard_surface' && typeof geomParams.dialAngle === 'number') {
    dof = 2;
  }

  const widthM = clamp(Number(geomParams.width ?? geomParams.orbRadius ?? 0.55), 0.1, 2.5);
  const heightM = clamp(Number(geomParams.height ?? geomParams.elevation ?? 0.55), 0.1, 2.5);
  const charRadiusM = Math.max(0.08, 0.5 * Math.hypot(widthM, heightM));

  const mass: number[] = [];
  const inertiaDiag: number[] = [];
  const damping: number[] = [];
  const coulombFriction: number[] = [];
  const viscousFriction: number[] = [];
  const stiffness: number[] = [];
  const qMin: number[] = [];
  const qMax: number[] = [];
  const maxTorque: number[] = [];
  const qPosInit: number[] = [];
  const qVelInit: number[] = [];
  const jointNames: string[] = [];

  const degToRad = Math.PI / 180;

  for (let i = 0; i < dof; i += 1) {
    const scaleFalloff = Math.max(0.25, 1.0 - (i * 0.65) / Math.max(dof, 1));
    const linkMass = Number(Math.max(0.1, (totalMass / dof) * (0.7 + 0.6 * scaleFalloff)).toFixed(4));
    const linkInertia = Number(
      Math.max(0.01, linkMass * charRadiusM * charRadiusM * 0.22 * scaleFalloff).toFixed(5),
    );
    const linkDamping = Number(Math.max(0.08, baseDamping * (1.2 + 0.15 * linkMass)).toFixed(4));
    const linkCoulomb = Number(Math.max(0.04, surfFriction * 0.24 * Math.sqrt(linkMass)).toFixed(4));
    const linkViscous = Number(Math.max(0.03, surfFriction * 0.18 * Math.sqrt(linkMass)).toFixed(4));
    const linkStiffness = Number(Math.max(1.5, 4.5 + linkInertia * 14.0).toFixed(4));
    const linkMaxTorque = Number(Math.max(8.0, linkMass * 6.5 + linkStiffness * 1.8).toFixed(3));

    let lo = -Math.PI;
    let hi = Math.PI;
    let initPos = 0.0;
    let jointName = `${sanitizeModelIdentifier(recipeObj.family ?? 'meraki')}_dof_${i}`;

    const anchor = kinematicAnchors[i];
    if (anchor?.kinematicConstraint) {
      jointName = sanitizeModelIdentifier(anchor.id || jointName);
      const kc = anchor.kinematicConstraint;
      if (kc.type === 'hinge_1dof' && kc.hingeLimitsDeg) {
        lo = kc.hingeLimitsDeg[0] * degToRad;
        hi = kc.hingeLimitsDeg[1] * degToRad;
      } else if (kc.type === 'prismatic_slide' && kc.linearLimitM) {
        lo = kc.linearLimitM[0];
        hi = kc.linearLimitM[1];
        if (!jointName.includes('linear') && !jointName.includes('prismatic')) {
          jointName = `${jointName}_linear`;
        }
      } else if (kc.type === 'ball_socket_3dof' && kc.swingLimitDeg !== undefined) {
        const lim = Math.abs(kc.swingLimitDeg) * degToRad;
        lo = -lim;
        hi = lim;
      }
      initPos = clamp(0.0, lo, hi);
    } else if (recipeObj.family === 'cad_hard_surface' && i === 0 && typeof geomParams.dialAngle === 'number') {
      jointName = 'valve_dial_shaft';
      lo = -135 * degToRad;
      hi = 135 * degToRad;
      initPos = clamp(geomParams.dialAngle * degToRad, lo, hi);
    } else if (recipeObj.family === 'cad_hard_surface' && i === 1) {
      jointName = 'chassis_damper_axis';
      lo = -Math.PI * 0.5;
      hi = Math.PI * 0.5;
    } else if (recipeObj.family === 'creature_ik') {
      const side = i % 2 === 0 ? 'l' : 'r';
      const pairIdx = Math.floor(i / 2) + 1;
      jointName = `leg_pair${pairIdx}_${side}_hip`;
      lo = -1.35;
      hi = 1.35;
    }

    if (lo > hi) {
      const tmp = lo;
      lo = hi;
      hi = tmp;
    }

    mass.push(linkMass);
    inertiaDiag.push(linkInertia);
    damping.push(linkDamping);
    coulombFriction.push(linkCoulomb);
    viscousFriction.push(linkViscous);
    stiffness.push(linkStiffness);
    qMin.push(Number(lo.toFixed(6)));
    qMax.push(Number(hi.toFixed(6)));
    maxTorque.push(linkMaxTorque);
    qPosInit.push(Number(clamp(initPos, lo, hi).toFixed(6)));
    qVelInit.push(0.0);
    jointNames.push(jointName);
  }

  return {
    schema: GEMMAI_FMU_PHYSICS_SCHEMA,
    dof,
    integrator: 'rk4',
    substeps: FMU_DEFAULT_SUBSTEPS,
    fixedInternalStepSize: FMU_DEFAULT_FIXED_STEP_SIZE,
    gravity: FMU_DEFAULT_GRAVITY,
    energyClampMaxVel: FMU_DEFAULT_MAX_VEL,
    energyClampMaxAcc: FMU_DEFAULT_MAX_ACC,
    mass,
    inertiaDiag,
    damping,
    coulombFriction,
    viscousFriction,
    stiffness,
    qMin,
    qMax,
    maxTorque,
    qPosInit,
    qVelInit,
    jointNames,
    preset: effectivePreset || 'custom_recipe',
  };
}

/**
 * Validates strict FMI 3.0 + FMI-LS-WASM ZIP archive entry path invariants:
 * - Forward-slash `/` separators only (zero `\`)
 * - Zero leading `/` or `./` prefixes, zero `..` traversal segments
 * - `modelDescription.xml` directly at archive root (zero wrapper folder)
 * - Presence of `extra/org.modelica.fmi-ls-wasm/manifest.xml`, WASM binary,
 *   and all 4 canonical `resources/*` files.
 */
export function validateFmuZipEntryPaths(
  entryPaths: readonly string[],
  expectedModelIdentifier?: string,
): string[] {
  const errors: string[] = [];
  const pathSet = new Set(entryPaths);

  if (entryPaths.length === 0) {
    errors.push('FMU ZIP archive contains zero entries');
    return errors;
  }

  for (const p of entryPaths) {
    if (!p || p.trim().length === 0) {
      errors.push('FMU ZIP archive contains an empty entry path');
      continue;
    }
    if (p.includes('\\')) {
      errors.push(`Invalid Windows backslash in FMU ZIP entry "${p}" (must use forward slashes)`);
    }
    if (p.startsWith('/')) {
      errors.push(`Invalid leading slash in FMU ZIP entry "${p}"`);
    }
    if (p.startsWith('./') || p.includes('/./')) {
      errors.push(`Prohibited "./" prefix in FMU ZIP entry "${p}"`);
    }
    if (p.split('/').includes('..')) {
      errors.push(`Prohibited parent traversal ".." in FMU ZIP entry "${p}"`);
    }
  }

  if (!pathSet.has(FMU_MODEL_DESCRIPTION_PATH)) {
    const wrapped = entryPaths.find((p) => p.endsWith(`/${FMU_MODEL_DESCRIPTION_PATH}`));
    if (wrapped) {
      errors.push(
        `modelDescription.xml is nested inside wrapper folder ("${wrapped}") instead of archive root`,
      );
    } else {
      errors.push('Missing required root entry "modelDescription.xml"');
    }
  }

  if (!pathSet.has(FMU_MANIFEST_ARCHIVE_PATH)) {
    errors.push(`Missing required FMI-LS-WASM manifest "${FMU_MANIFEST_ARCHIVE_PATH}"`);
  }
  if (!pathSet.has(FMU_RECIPE_RESOURCE_PATH)) {
    errors.push(`Missing required resource "${FMU_RECIPE_RESOURCE_PATH}"`);
  }
  if (!pathSet.has(FMU_PHYSICS_PARAMS_PATH)) {
    errors.push(`Missing required resource "${FMU_PHYSICS_PARAMS_PATH}"`);
  }
  if (!pathSet.has(FMU_NEURAL_RESIDUAL_PATH)) {
    errors.push(`Missing required resource "${FMU_NEURAL_RESIDUAL_PATH}"`);
  }

  if (expectedModelIdentifier) {
    const wasmPath = `binaries/wasm32-wasip2/${expectedModelIdentifier}.wasm`;
    const glbPath = `resources/${expectedModelIdentifier}.glb`;
    if (!pathSet.has(wasmPath)) {
      errors.push(`Missing required WASM kernel binary "${wasmPath}"`);
    }
    if (!pathSet.has(glbPath)) {
      errors.push(`Missing required GLB visual asset "${glbPath}"`);
    }
  }

  return errors;
}

function validatePhysicsParamsObject(params: FmuPhysicsParams): string[] {
  const errors: string[] = [];
  if (!params || typeof params !== 'object') {
    return ['physics_params.json must be a JSON object'];
  }
  if (params.schema !== GEMMAI_FMU_PHYSICS_SCHEMA) {
    errors.push(
      `Invalid physics_params.json schema "${String(params.schema)}" (expected "${GEMMAI_FMU_PHYSICS_SCHEMA}")`,
    );
  }
  if (!Number.isInteger(params.dof) || params.dof < FMU_MIN_DOF || params.dof > FMU_MAX_DOF) {
    errors.push(
      `Invalid physics_params.json dof=${String(params.dof)} (expected integer in [${FMU_MIN_DOF}, ${FMU_MAX_DOF}])`,
    );
    return errors;
  }

  const requiredArrays: ReadonlyArray<keyof FmuPhysicsParams> = [
    'mass',
    'inertiaDiag',
    'damping',
    'coulombFriction',
    'viscousFriction',
    'stiffness',
    'qMin',
    'qMax',
    'maxTorque',
    'qPosInit',
    'qVelInit',
  ];

  for (const key of requiredArrays) {
    const arr = params[key];
    if (!Array.isArray(arr) || arr.length < params.dof) {
      errors.push(`physics_params.json field "${String(key)}" must have length >= ${params.dof}`);
    } else {
      for (let i = 0; i < params.dof; i += 1) {
        if (!Number.isFinite(arr[i])) {
          errors.push(`physics_params.json field "${String(key)}[${i}]" is non-finite`);
        }
      }
    }
  }

  return errors;
}

/**
 * Packages a complete, strict FMI 3.0 + FMI-LS-WASM NeuralFMU `.fmu` ZIP archive
 * completely client-side via `fflate.zipSync` in < 50 ms.
 */
export function packageFmuArchive(options: PackageFmuOptions): PackageFmuResult {
  const t0 = nowMs();

  const physicsErrors = validatePhysicsParamsObject(options.physicsParams);
  if (physicsErrors.length > 0) {
    throw new Error(`Cannot package FMU with invalid physicsParams: ${physicsErrors.join('; ')}`);
  }

  const modelIdentifier = sanitizeModelIdentifier(
    options.modelIdentifier || options.modelName || 'meraki_neural_fmu',
  );
  const seed =
    options.seed !== undefined
      ? options.seed
      : typeof options.recipe?.seed === 'number' || typeof options.recipe?.seed === 'string'
        ? options.recipe.seed
        : 0;
  const instantiationToken = deriveInstantiationToken(modelIdentifier, seed);

  const modelDescriptionXml = buildFmi3ModelDescriptionXml({
    modelName: options.modelName || modelIdentifier,
    modelIdentifier,
    instantiationToken,
    seed,
    version: options.version ?? '1.0.0',
    generationDateAndTime: options.generationDateAndTime,
    description: options.description,
    physicsParams: options.physicsParams,
  });

  const manifestXml = buildFmiLsWasmManifestXml(modelIdentifier);

  const wasmBytes = options.wasmBytes ?? getPrebuiltKernelBytes();
  if (
    wasmBytes.byteLength < 8 ||
    wasmBytes[0] !== 0x00 ||
    wasmBytes[1] !== 0x61 ||
    wasmBytes[2] !== 0x73 ||
    wasmBytes[3] !== 0x6d
  ) {
    throw new Error('Cannot package FMU: wasmBytes missing valid WebAssembly \\0asm header');
  }

  const neuralResidualBytes =
    options.neuralResidualBytes ?? createZeroInitNeuralResidualSafetensors(options.physicsParams.dof);

  const glbBytes = options.glbBytes ?? buildMinimalValidGlbBytes();
  const recipeJson = JSON.stringify(options.recipe ?? {}, null, 2);
  const physicsParamsJson = JSON.stringify(options.physicsParams, null, 2);

  const wasmArchivePath = `binaries/wasm32-wasip2/${modelIdentifier}.wasm`;
  const glbArchivePath = `resources/${modelIdentifier}.glb`;

  const entryPaths: string[] = [
    FMU_MODEL_DESCRIPTION_PATH,
    FMU_MANIFEST_ARCHIVE_PATH,
    wasmArchivePath,
    FMU_RECIPE_RESOURCE_PATH,
    glbArchivePath,
    FMU_PHYSICS_PARAMS_PATH,
    FMU_NEURAL_RESIDUAL_PATH,
  ];

  const pathErrors = validateFmuZipEntryPaths(entryPaths, modelIdentifier);
  if (pathErrors.length > 0) {
    throw new Error(`FMU archive path validation failed: ${pathErrors.join('; ')}`);
  }

  // Use level 1 deflate for text assets and level 0 store for incompressible binaries
  // to stay comfortably below the 50 ms zero-server packaging latency budget.
  const zipPayload: Zippable = {
    [FMU_MODEL_DESCRIPTION_PATH]: [strToU8(modelDescriptionXml), { level: 1 }],
    [FMU_MANIFEST_ARCHIVE_PATH]: [strToU8(manifestXml), { level: 1 }],
    [wasmArchivePath]: [wasmBytes, { level: 0 }],
    [FMU_RECIPE_RESOURCE_PATH]: [strToU8(recipeJson), { level: 1 }],
    [glbArchivePath]: [glbBytes, { level: 0 }],
    [FMU_PHYSICS_PARAMS_PATH]: [strToU8(physicsParamsJson), { level: 1 }],
    [FMU_NEURAL_RESIDUAL_PATH]: [neuralResidualBytes, { level: 0 }],
  };

  const fmuBytes = zipSync(zipPayload);
  const packagingMs = Math.max(0, nowMs() - t0);

  const blob =
    typeof Blob !== 'undefined'
      ? new Blob([toArrayBuffer(fmuBytes)], { type: 'application/octet-stream' })
      : undefined;

  return {
    fmuBytes,
    ...(blob ? { blob } : {}),
    filename: `${modelIdentifier}.fmu`,
    modelIdentifier,
    instantiationToken,
    entryPaths,
    packagingMs,
    modelDescriptionXml,
    manifestXml,
    physicsParams: options.physicsParams,
  };
}

/**
 * Unpacks an `.fmu` ZIP archive completely in memory via `fflate.unzipSync`,
 * enforces strict FMI 3.0 + FMI-LS-WASM archive invariants, parses XML/JSON/
 * `.safetensors`, and returns a typed payload ready for `FmuWasmInstance` and
 * Three.js GLB viewport mounting.
 */
export function unpackAndValidateFmuArchive(fmuBytes: Uint8Array): UnpackedFmuArchive {
  if (!fmuBytes || fmuBytes.byteLength < 22) {
    throw new Error(`Invalid FMU archive buffer (${fmuBytes?.byteLength ?? 0} bytes)`);
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(fmuBytes);
  } catch (err) {
    throw new Error(`Failed to unzip FMU archive: ${(err as Error).message}`);
  }

  const entryPaths = Object.keys(unzipped).filter((p) => !p.endsWith('/'));
  const validationErrors: string[] = [];

  // 1. Parse modelDescription.xml from archive root
  const modelDescBytes = unzipped[FMU_MODEL_DESCRIPTION_PATH];
  const modelDescriptionXml = modelDescBytes ? strFromU8(modelDescBytes) : '';
  const modelDescription = parseAndValidateModelDescriptionXml(modelDescriptionXml);
  if (!modelDescription.valid) {
    validationErrors.push(...modelDescription.errors);
  }

  // Resolve modelIdentifier from XML or fallback to wasm binary filename
  let modelIdentifier = modelDescription.modelIdentifier;
  if (!modelIdentifier) {
    const wasmMatch = entryPaths.find(
      (p) => p.startsWith('binaries/wasm32-wasip2/') && p.endsWith('.wasm'),
    );
    if (wasmMatch) {
      modelIdentifier = wasmMatch.slice('binaries/wasm32-wasip2/'.length, -'.wasm'.length);
    }
  }

  // 2. Enforce strict FMI 3.0 + FMI-LS-WASM ZIP layout rules
  validationErrors.push(...validateFmuZipEntryPaths(entryPaths, modelIdentifier || undefined));

  // 3. Parse FMI-LS-WASM manifest
  const manifestBytes = unzipped[FMU_MANIFEST_ARCHIVE_PATH];
  const manifestXml = manifestBytes ? strFromU8(manifestBytes) : '';
  const manifest = validateFmiLsWasmManifestXml(manifestXml, modelIdentifier || undefined);
  if (!manifest.valid) {
    validationErrors.push(...manifest.errors);
  }

  // 4. Extract WASM binary
  const wasmPath = modelIdentifier ? `binaries/wasm32-wasip2/${modelIdentifier}.wasm` : '';
  const wasmBytes = (wasmPath ? unzipped[wasmPath] : undefined) ?? new Uint8Array(0);
  if (wasmBytes.byteLength < 8) {
    validationErrors.push(`Missing or empty WASM binary at "${wasmPath || 'binaries/wasm32-wasip2/<id>.wasm'}"`);
  } else if (
    wasmBytes[0] !== 0x00 ||
    wasmBytes[1] !== 0x61 ||
    wasmBytes[2] !== 0x73 ||
    wasmBytes[3] !== 0x6d
  ) {
    validationErrors.push(`WASM binary at "${wasmPath}" lacks valid \\0asm magic header`);
  }

  // 5. Extract GLB visual asset
  const glbPath = modelIdentifier ? `resources/${modelIdentifier}.glb` : '';
  const glbBytes = (glbPath ? unzipped[glbPath] : undefined) ?? new Uint8Array(0);
  if (glbBytes.byteLength === 0) {
    validationErrors.push(`Missing or empty GLB asset at "${glbPath || 'resources/<id>.glb'}"`);
  }

  // 6. Parse resources/meraki_recipe.json
  const recipeBytes = unzipped[FMU_RECIPE_RESOURCE_PATH];
  const merakiRecipeJson = recipeBytes ? strFromU8(recipeBytes) : '';
  let merakiRecipe: Record<string, unknown> | null = null;
  if (merakiRecipeJson) {
    try {
      const parsed = JSON.parse(merakiRecipeJson);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        merakiRecipe = parsed as Record<string, unknown>;
      } else {
        validationErrors.push('resources/meraki_recipe.json must decode to a JSON object');
      }
    } catch (err) {
      validationErrors.push(`Malformed resources/meraki_recipe.json: ${(err as Error).message}`);
    }
  }

  // 7. Parse resources/physics_params.json
  const physBytes = unzipped[FMU_PHYSICS_PARAMS_PATH];
  const physicsParamsJson = physBytes ? strFromU8(physBytes) : '';
  let physicsParams: FmuPhysicsParams = buildSingleDofDampedActuatorPreset();
  if (physicsParamsJson) {
    try {
      const parsed = JSON.parse(physicsParamsJson) as FmuPhysicsParams;
      const physErrors = validatePhysicsParamsObject(parsed);
      if (physErrors.length > 0) {
        validationErrors.push(...physErrors);
      } else {
        physicsParams = parsed;
      }
    } catch (err) {
      validationErrors.push(`Malformed resources/physics_params.json: ${(err as Error).message}`);
    }
  }

  // 8. Decode & validate resources/neural_residual.safetensors
  const neuralResidualBytes = unzipped[FMU_NEURAL_RESIDUAL_PATH] ?? new Uint8Array(0);
  let neuralResidual: DecodedSafetensors = {
    metadata: {},
    tensors: {},
    headerByteLength: 0,
    totalByteLength: 0,
  };
  if (neuralResidualBytes.byteLength > 0) {
    try {
      neuralResidual = decodeSafetensors(neuralResidualBytes);
      const nnCheck = validateNeuralResidualSafetensors(neuralResidual, physicsParams.dof);
      if (!nnCheck.valid) {
        validationErrors.push(...nnCheck.errors);
      }
    } catch (err) {
      validationErrors.push(
        `Invalid resources/neural_residual.safetensors: ${(err as Error).message}`,
      );
    }
  }

  // Deduplicate validation messages while preserving order
  const uniqueErrors = Array.from(new Set(validationErrors));

  return {
    modelIdentifier,
    entryPaths,
    modelDescriptionXml,
    modelDescription,
    manifestXml,
    manifest,
    wasmBytes,
    glbBytes,
    merakiRecipeJson,
    merakiRecipe,
    physicsParamsJson,
    physicsParams,
    neuralResidualBytes,
    neuralResidual,
    validationErrors: uniqueErrors,
    valid: uniqueErrors.length === 0,
  };
}
