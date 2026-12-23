import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildCircuitBreakerAsset } from './circuitBreakerBuilder';
import { CIRCUIT_BREAKER_ARCHETYPES, getBreakerArchetype } from './circuitBreakerMath';

function buildCircuitBreakerCodegenSnippet(recipe: ProceduralRecipe): string {
  const spec = getBreakerArchetype(recipe.geometryParams.archetype ?? 0);
  return `  // Thermal-Magnetic Circuit Breaker (${spec.label} · 3× teaching cutaway scale)
  // Designed for Z-axis section Cutaway & Explode separation of front/back clamshell halves
  const L = ${spec.depthM.toFixed(4)};
  const H = ${spec.heightM.toFixed(4)};
  const W = ${spec.widthM.toFixed(4)};
  const shellMat = new THREE.MeshStandardMaterial({ color: '#20232a', roughness: 0.44, metalness: 0.06 });
  const copperMat = new THREE.MeshStandardMaterial({ color: '#c87137', roughness: 0.24, metalness: 0.94 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#8f98a3', roughness: 0.34, metalness: 0.88 });

  const shellGeo = new THREE.BoxGeometry(L, H * 0.78, W);
  const handleGeo = new THREE.BoxGeometry(0.026, 0.056, W * 0.78);
  const biGeo = new THREE.BoxGeometry(0.008, 0.074, 0.015);
  const plateGeo = new THREE.BoxGeometry(0.042, 0.0038, 0.024);
  disposables.push(shellGeo, handleGeo, biGeo, plateGeo);

  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.position.y = H * 0.39;
  root.add(shell);

  const handlePivot = new THREE.Group();
  handlePivot.name = 'BreakerHandlePivot';
  handlePivot.position.set(0, H * 0.78, 0);
  handlePivot.userData.kinematicJoint = { jointId: 'breaker_toggle_hinge', kind: 'hinge', axis: [0, 0, 1], minLimit: -0.52, maxLimit: 0.52 };
  const handle = new THREE.Mesh(handleGeo, shellMat);
  handle.position.y = 0.032;
  handlePivot.add(handle);
  root.add(handlePivot);

  const bimetallic = new THREE.Mesh(biGeo, copperMat);
  bimetallic.name = 'BimetallicOverloadStrip';
  bimetallic.position.set(0.068, 0.108, 0);
  root.add(bimetallic);

  const arcChute = new THREE.InstancedMesh(plateGeo, steelMat, 7);
  const mat4 = new THREE.Matrix4();
  for (let i = 0; i < 7; i++) {
    mat4.makeTranslation(-0.036, 0.028 + i * 0.011, 0);
    arcChute.setMatrixAt(i, mat4);
  }
  root.add(arcChute);
  const update = (_dt: number, _elapsed: number) => {};`;
}

function makeBreakerPreset(
  presetId: string,
  label: string,
  name: string,
  seed: number,
  archetype: 0 | 1 | 2,
) {
  const spec = CIRCUIT_BREAKER_ARCHETYPES[archetype];
  return {
    id: presetId,
    label,
    recipe: makeCustomRecipe({
      customAssetId: 'elec_circuit_breaker_v1',
      presetId,
      name,
      seed,
      geometryParams: {
        archetype,
        mechState: 1,
      },
      baseColor: '#20232a',
      accentColor: '#c87137',
      roughness: 0.44,
      metalness: 0.06,
      colliderStrategy: 'obb',
      massKg: spec.massKg,
      foleyProfile: 'metal_clang',
      baseFreqHz: 520,
      vrmAnchors: [
        {
          id: 'breaker_handle_grip',
          role: 'hand_grip_r',
          vrmBone: 'rightHand',
          label: `${spec.shortLabel} Toggle Handle`,
          gripPose: 'pinch',
          position: [0, spec.heightM * 0.78 + 0.04, 0],
          rotationEuler: [0, 0, 0],
        },
        {
          id: 'breaker_body_hold',
          role: 'hand_grip_l',
          vrmBone: 'leftHand',
          label: 'Molded Case Grip',
          gripPose: 'power_grip',
          position: [0, spec.heightM * 0.38, -spec.widthM * 0.5],
          rotationEuler: [0, Math.PI, 0],
        },
      ],
    }),
  };
}

export const CIRCUIT_BREAKER_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'elec_circuit_breaker_v1',
  shortLabel: 'Circuit Breaker',
  name: 'Thermal-Magnetic Circuit Breaker (Cutaway-Ready)',
  category: 'Electrical & Power',
  description:
    'Fully enclosed 3× teaching-scale molded-case circuit breaker packed with accurate thermal-magnetic innards designed for the studio’s built-in Cutaway clipping plane (Z-axis) and Explode tool. Features a dual-layer warping brass/invar bimetallic overload strip, helical copper magnetic trip coil & slamming steel plunger, moving silver-alloy contacts, braided copper shunt, 7-plate steel de-ion arc chute with live blue-white arc quenching, spring-loaded handle linkage, and an optional AFCI/GFCI PCB with toroidal CT ring & coiled neutral pigtail.',
  generate: buildCircuitBreakerAsset,
  generateThreeModuleBody: buildCircuitBreakerCodegenSnippet,
  presets: [
    makeBreakerPreset(
      'cb_20a_1p',
      '20A 1-Pole Thermal-Magnetic',
      '20A 1-Pole Thermal-Magnetic Breaker',
      8301,
      0,
    ),
    makeBreakerPreset(
      'cb_40a_2p',
      '40A 2-Pole 240V Common-Trip',
      '40A 2-Pole 240V Circuit Breaker',
      8302,
      1,
    ),
    makeBreakerPreset(
      'cb_20a_dual_afci_gfci',
      '20A Dual-Function AFCI/GFCI (PCB)',
      '20A Dual-Function AFCI/GFCI Breaker',
      8303,
      2,
    ),
  ],
  sliders: [
    {
      key: 'archetype',
      label: 'Breaker Type',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: '20A 1P' },
        { value: 1, label: '40A 2P' },
        { value: 2, label: 'AFCI/GFCI' },
      ],
    },
    {
      key: 'mechState',
      label: 'Handle Position',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'OFF' },
        { value: 1, label: 'ON' },
      ],
    },
  ],
};
