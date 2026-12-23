import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
} from '../utils/chamferGeometry';
import { CustomParametricAssetDefinition } from './types';

// Suzuki Hayabusa 1.3L (1340cc) 4-stroke firing order 1-2-4-3 phase offsets across 720° cycle
const HAYABUSA_PHASE_OFFSETS_DEG = [0, 540, 180, 360] as const;

/**
 * Safely normalizes attributes & merges an array of static BufferGeometries into a single draw call,
 * recomputing unit-length vertex normals and disposing temporary inputs.
 */
function mergeStaticGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  for (const raw of parts) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    normalized.push(g);
    raw.dispose();
  }
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  }
  merged.computeVertexNormals();
  return merged;
}

export const CRATE_ENGINE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'crate_engine',
  shortLabel: 'Crate Engine',
  name: 'Modular Crate Engine (V8 / I6 / EV / Hayabusa 1.3L)',
  category: 'Powertrain & Cooling',
  description:
    'Parametric crate powertrains with Solid, Semi-Transparent Ghost X-Ray, and Cutaway block modes revealing moving forged crankshafts, articulating pistons & rods, combustion flashes, and DOHC valvetrain — switchable between 90° V8, Inline-6, Dual-Inverter 800V EV, and Suzuki Hayabusa 1.3L (1340cc) DOHC 16V Turbo Inline-4.',
  sliders: [
    {
      key: 'engineLayout',
      label: 'Engine Layout',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: '90° V8' },
        { value: 1, label: 'Inline-6' },
        { value: 2, label: '800V EV' },
        { value: 3, label: 'Busa I4' },
      ],
    },
    {
      key: 'blockView',
      label: 'Block Transparency',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Solid' },
        { value: 1, label: 'Ghost' },
        { value: 2, label: 'Cutaway' },
      ],
    },
    {
      key: 'inductionType',
      label: 'Top Induction',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Blower' },
        { value: 1, label: 'Turbo' },
        { value: 2, label: 'ITB Stacks' },
      ],
    },
    {
      key: 'ignitionKit',
      label: 'Dress-Up Kit',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Coil Packs' },
        { value: 1, label: 'Clean Race' },
      ],
    },
    { key: 'crankPhase', label: 'Crank Cycle Angle', min: 0, max: 720, step: 15, unit: '°' },
    { key: 'blockScale', label: 'Engine Scale', min: 0.78, max: 1.25, step: 0.04 },
    { key: 'valveFinCount', label: 'Valve Cover Fins', min: 4, max: 12, step: 1 },
    { key: 'pulleyRatio', label: 'Pulley / Drive Size', min: 0.8, max: 1.3, step: 0.05 },
  ],
  presets: [
    {
      id: 'engine_v8_blower',
      label: '90° V8 Roots Blower',
      recipe: {
        version: '1.0.0',
        name: '90° V8 Supercharged Roots Blower Crate Engine',
        seed: 8427,
        family: 'custom_asset',
        customAssetId: 'crate_engine',
        presetId: 'engine_v8_blower',
        geometryParams: {
          engineLayout: 0,
          blockView: 0,
          inductionType: 0,
          ignitionKit: 0,
          crankPhase: 45,
          blockScale: 1.0,
          valveFinCount: 8,
          pulleyRatio: 1.05,
          oilPanDepth: 0.14,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.008, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#a2acb8',
          accentColor: '#d42228',
          roughness: 0.24,
          metalness: 0.92,
          clearcoat: 0.42,
          normalStrength: 0.58,
          wear: 0.14,
          emissiveIntensity: 0.04,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 215, friction: 0.62, restitution: 0.12, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 185, resonance: 0.78, decaySec: 0.6 },
        vrmAnchors: [
          { id: 'lift_hook', role: 'hand_grip_r', position: [0, 0.78, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'engine_hayabusa_turbo',
      label: 'Hayabusa 1.3L Turbo',
      recipe: {
        version: '1.0.0',
        name: 'Suzuki Hayabusa 1.3L (1340cc) DOHC 16V Ghost-Block Turbo',
        seed: 1340,
        family: 'custom_asset',
        customAssetId: 'crate_engine',
        presetId: 'engine_hayabusa_turbo',
        geometryParams: {
          engineLayout: 3,
          blockView: 1,
          inductionType: 1,
          ignitionKit: 0,
          crankPhase: 45,
          blockScale: 1.0,
          valveFinCount: 8,
          pulleyRatio: 1.0,
          oilPanDepth: 0.12,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#c4d0e0',
          accentColor: '#0284c7',
          roughness: 0.2,
          metalness: 0.92,
          clearcoat: 0.52,
          normalStrength: 0.48,
          wear: 0.08,
          emissiveIntensity: 0.18,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 86, friction: 0.58, restitution: 0.16, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 340, resonance: 0.86, decaySec: 0.54 },
        vrmAnchors: [
          { id: 'lift_hook', role: 'hand_grip_r', position: [0, 0.54, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'engine_v8_twinturbo',
      label: 'Twin-Turbo 90° V8',
      recipe: {
        version: '1.0.0',
        name: 'Twin-Turbo 90° V8 Billet Crate Engine',
        seed: 8572,
        family: 'custom_asset',
        customAssetId: 'crate_engine',
        presetId: 'engine_v8_twinturbo',
        geometryParams: {
          engineLayout: 0,
          blockView: 0,
          inductionType: 1,
          ignitionKit: 0,
          crankPhase: 45,
          blockScale: 1.0,
          valveFinCount: 10,
          pulleyRatio: 1.0,
          oilPanDepth: 0.13,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.008, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#b8c3d2',
          accentColor: '#e59a38',
          roughness: 0.2,
          metalness: 0.94,
          clearcoat: 0.55,
          normalStrength: 0.5,
          wear: 0.12,
          emissiveIntensity: 0.05,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 224, friction: 0.62, restitution: 0.12, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 210, resonance: 0.82, decaySec: 0.64 },
        vrmAnchors: [
          { id: 'lift_hook', role: 'hand_grip_r', position: [0, 0.72, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'engine_i6_itb',
      label: 'Inline-6 ITB Stacks',
      recipe: {
        version: '1.0.0',
        name: 'Inline-6 Billet Engine with ITB Velocity Stacks',
        seed: 6320,
        family: 'custom_asset',
        customAssetId: 'crate_engine',
        presetId: 'engine_i6_itb',
        geometryParams: {
          engineLayout: 1,
          blockView: 0,
          inductionType: 2,
          ignitionKit: 0,
          crankPhase: 45,
          blockScale: 1.0,
          valveFinCount: 7,
          pulleyRatio: 0.95,
          oilPanDepth: 0.12,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.007, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#98a3b2',
          accentColor: '#2596be',
          roughness: 0.26,
          metalness: 0.9,
          clearcoat: 0.38,
          normalStrength: 0.55,
          wear: 0.16,
          emissiveIntensity: 0.04,
          patternScale: 3.1,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 178, friction: 0.6, restitution: 0.14, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 245, resonance: 0.8, decaySec: 0.58 },
        vrmAnchors: [
          { id: 'lift_hook', role: 'hand_grip_r', position: [0, 0.68, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'engine_hv_ev_crate',
      label: 'Dual-Inverter HV EV',
      recipe: {
        version: '1.0.0',
        name: 'Dual-Inverter 800V High-Voltage EV Crate Motor',
        seed: 8009,
        family: 'custom_asset',
        customAssetId: 'crate_engine',
        presetId: 'engine_hv_ev_crate',
        geometryParams: {
          engineLayout: 2,
          blockView: 0,
          inductionType: 0,
          ignitionKit: 0,
          crankPhase: 45,
          blockScale: 1.0,
          valveFinCount: 12,
          pulleyRatio: 1.0,
          oilPanDepth: 0.11,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#2d333d',
          accentColor: '#ff6a13',
          roughness: 0.34,
          metalness: 0.86,
          clearcoat: 0.4,
          normalStrength: 0.6,
          wear: 0.1,
          emissiveIntensity: 0.18,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 112, friction: 0.56, restitution: 0.18, windStrength: 0, damping: 0.25 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 520, resonance: 0.85, decaySec: 0.5 },
        vrmAnchors: [
          { id: 'lift_hook', role: 'hand_grip_r', position: [0, 0.58, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_CrateEngine_Asset';

    const g = recipe.geometryParams;
    const layout = Math.max(0, Math.min(3, Math.round(g.engineLayout ?? 0))); // 0=V8, 1=I6, 2=EV, 3=Hayabusa 1.3L I4
    const blockView = Math.max(0, Math.min(2, Math.round(g.blockView ?? 0))); // 0=Solid, 1=Ghost, 2=Cutaway
    const induction = Math.max(0, Math.min(2, Math.round(g.inductionType ?? 0))); // 0=Blower, 1=Turbo, 2=ITB
    const showCoils = Math.round(g.ignitionKit ?? 0) === 0;
    const initialCrankRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.crankPhase ?? 45, 0, 720));
    const scale = THREE.MathUtils.clamp(g.blockScale ?? 1.0, 0.72, 1.32);
    const valveFins = Math.max(4, Math.min(14, Math.round(g.valveFinCount ?? 8)));
    const pulleyRatio = THREE.MathUtils.clamp(g.pulleyRatio ?? 1.0, 0.75, 1.35);
    const oilPanDepth = THREE.MathUtils.clamp(g.oilPanDepth ?? 0.14, 0.07, 0.22);

    const isGhost = blockView === 1;
    const isCutaway = blockView === 2;

    const disposables: Array<{ dispose: () => void }> = [];

    const blockIronMat = new THREE.MeshStandardMaterial({ color: 0x2a3039, roughness: 0.62, metalness: 0.74 });
    const ghostBlockMat = new THREE.MeshPhysicalMaterial({
      color: 0x7b91ab,
      metalness: 0.32,
      roughness: 0.18,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ghostAccentMat = new THREE.MeshPhysicalMaterial({
      color: 0x9ab0cc,
      metalness: 0.4,
      roughness: 0.2,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf4, roughness: 0.12, metalness: 0.96 });
    const forgedSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.24, metalness: 0.88 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.34, metalness: 0.85 });
    const copperGoldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.26, metalness: 0.86 });
    const anodizedBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.22, metalness: 0.78 });
    const anodizedRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.72 });
    const beltRubberMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.9, metalness: 0.02 });
    const hvOrangeMat = new THREE.MeshStandardMaterial({ color: 0xff6210, roughness: 0.36, metalness: 0.22 });
    const exhaustHotMat = new THREE.MeshStandardMaterial({ color: 0x8b6e5c, roughness: 0.36, metalness: 0.82 });
    const castIronHotMat = new THREE.MeshStandardMaterial({
      color: 0x5c473e,
      roughness: 0.52,
      metalness: 0.72,
      emissive: new THREE.Color(0x3a1004),
      emissiveIntensity: 0.35,
    });
    const oilPanMat = new THREE.MeshStandardMaterial({ color: 0x1d2129, roughness: 0.42, metalness: 0.65 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.24, metalness: 0.05 });
    const plenumGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x26354a,
      metalness: 0.55,
      roughness: 0.3,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    disposables.push(
      blockIronMat,
      ghostBlockMat,
      ghostAccentMat,
      chromeMat,
      forgedSteelMat,
      darkSteelMat,
      copperGoldMat,
      anodizedBlueMat,
      anodizedRedMat,
      beltRubberMat,
      hvOrangeMat,
      exhaustHotMat,
      castIronHotMat,
      oilPanMat,
      ceramicMat,
      plenumGlassMat,
    );

    const assembly = new THREE.Group();
    assembly.scale.setScalar(scale);
    root.add(assembly);

    const blockTier = new THREE.Group();
    blockTier.name = 'engine_block_tier';
    const topEndTier = new THREE.Group();
    topEndTier.name = 'engine_top_end_tier';
    const frontDriveTier = new THREE.Group();
    frontDriveTier.name = 'serpentine_drive_tier';

    // Spinning pulley / crank references for Bench Spin & Three.js Port
    const crankSpin = new THREE.Group();
    crankSpin.name = 'crank_pulley_spin';
    const altSpin = new THREE.Group();
    altSpin.name = 'alt_pulley_spin';
    const wpSpin = new THREE.Group();
    wpSpin.name = 'waterpump_pulley_spin';
    const tensSpin = new THREE.Group();
    tensSpin.name = 'tensioner_pulley_spin';

    const dummy = new THREE.Object3D();
    let benchSpinStep: (dt: number, elapsed: number) => void = () => {};

    if (layout === 3) {
      // =========================================================================
      // MODE 3: SUZUKI HAYABUSA 1.3L (1340cc) DOHC 16V 4-STROKE TURBO INLINE-4
      // Grounded 81.0mm x 65.0mm bore/stroke, 28° valve angle, 1-2-4-3 firing order
      // Scale S = 0.088m per Hayabusa sim unit (~0.62m wide engine + front turbo)
      // =========================================================================
      const S = 0.088;
      const CYL_SPACING = 1.56 * S;
      const CYL_X = [-1.5 * CYL_SPACING, -0.5 * CYL_SPACING, 0.5 * CYL_SPACING, 1.5 * CYL_SPACING];
      const CRANK_R = 0.5 * S;
      const CONROD_L = 1.85 * S;
      const BORE_R = 0.62 * S;
      const PISTON_H = 0.56 * S;
      const CRANK_Y = 1.65 * S; // Lifts bottom of oil pan cleanly above y=0
      const DECK_Y = CRANK_Y + CRANK_R + CONROD_L + PISTON_H * 0.5 + 0.14 * S;
      const CAM_Y = DECK_Y + 0.92 * S;
      const CAM_Z_OFFSET = 0.52 * S;

      // 1. FORGED CRANKSHAFT (`crank_pulley_spin`) — rotates around X-axis!
      crankSpin.position.set(0, CRANK_Y, 0);
      const crankSteelParts: THREE.BufferGeometry[] = [];
      const crankDarkParts: THREE.BufferGeometry[] = [];
      const crankBronzeParts: THREE.BufferGeometry[] = [];

      const mainShaftG = new THREE.CylinderGeometry(0.18 * S, 0.18 * S, CYL_SPACING * 4.45, 20);
      mainShaftG.rotateZ(Math.PI / 2);
      crankSteelParts.push(mainShaftG);

      const flywheelG = new THREE.CylinderGeometry(1.12 * S, 1.12 * S, 0.22 * S, 28);
      flywheelG.rotateZ(Math.PI / 2);
      flywheelG.translate(-CYL_SPACING * 2.25, 0, 0);
      crankDarkParts.push(flywheelG);

      const fwRingG = new THREE.TorusGeometry(1.02 * S, 0.08 * S, 10, 28);
      fwRingG.rotateY(Math.PI / 2);
      fwRingG.translate(-CYL_SPACING * 2.25, 0, 0);
      crankBronzeParts.push(fwRingG);

      const sprocketG = new THREE.CylinderGeometry(0.36 * S, 0.36 * S, 0.18 * S, 18);
      sprocketG.rotateZ(Math.PI / 2);
      sprocketG.translate(CYL_SPACING * 2.25, 0, 0);
      crankBronzeParts.push(sprocketG);

      for (let i = 0; i < 4; i++) {
        const cx = CYL_X[i];
        const dir = i === 0 || i === 3 ? 1 : -1;
        const pinG = new THREE.CylinderGeometry(0.15 * S, 0.15 * S, 0.52 * S, 16);
        pinG.rotateZ(Math.PI / 2);
        pinG.translate(cx, dir * CRANK_R, 0);
        crankSteelParts.push(pinG);

        for (const off of [-0.32 * S, 0.32 * S]) {
          const webG = new THREE.BoxGeometry(0.16 * S, 1.05 * S, 0.58 * S);
          webG.translate(cx + off, dir * 0.14 * S, 0);
          crankDarkParts.push(webG);
        }
      }
      const crankSteelGeo = mergeStaticGeometries(crankSteelParts);
      const crankDarkGeo = mergeStaticGeometries(crankDarkParts);
      const crankBronzeGeo = mergeStaticGeometries(crankBronzeParts);
      disposables.push(crankSteelGeo, crankDarkGeo, crankBronzeGeo);

      const crankSteelMesh = new THREE.Mesh(crankSteelGeo, forgedSteelMat);
      crankSteelMesh.castShadow = true;
      crankSpin.add(
        crankSteelMesh,
        new THREE.Mesh(crankDarkGeo, darkSteelMat),
        new THREE.Mesh(crankBronzeGeo, copperGoldMat),
      );
      blockTier.add(crankSpin);

      // 2. 4 RECIPROCATING PISTONS, ARTICULATING CONRODS & 4-STROKE COMBUSTION CHAMBERS
      const pistonParts: THREE.BufferGeometry[] = [];
      pistonParts.push(new THREE.CylinderGeometry(BORE_R * 0.96, BORE_R * 0.94, PISTON_H, 22));
      const wPinG = new THREE.CylinderGeometry(0.11 * S, 0.11 * S, BORE_R * 1.5, 12);
      wPinG.rotateZ(Math.PI / 2);
      wPinG.translate(0, -0.06 * S, 0);
      pistonParts.push(wPinG);
      const pistonBodyGeo = mergeStaticGeometries(pistonParts);

      const pistonRingParts: THREE.BufferGeometry[] = [];
      for (let r = 0; r < 3; r++) {
        const rg = new THREE.TorusGeometry(BORE_R * 0.965, 0.018 * S, 8, 22);
        rg.rotateX(Math.PI / 2);
        rg.translate(0, PISTON_H * 0.34 - r * 0.08 * S, 0);
        pistonRingParts.push(rg);
      }
      const pistonRingsGeo = mergeStaticGeometries(pistonRingParts);

      const rodParts: THREE.BufferGeometry[] = [];
      const bigEndG = new THREE.TorusGeometry(0.21 * S, 0.085 * S, 8, 16);
      bigEndG.rotateY(Math.PI / 2);
      rodParts.push(bigEndG);
      const beamG = new THREE.BoxGeometry(0.16 * S, CONROD_L - 0.25 * S, 0.2 * S);
      beamG.translate(0, CONROD_L * 0.5, 0);
      rodParts.push(beamG);
      const smallEndG = new THREE.CylinderGeometry(0.16 * S, 0.16 * S, 0.24 * S, 14);
      smallEndG.rotateZ(Math.PI / 2);
      smallEndG.translate(0, CONROD_L, 0);
      rodParts.push(smallEndG);
      const conrodGeo = mergeStaticGeometries(rodParts);

      const combGeo = new THREE.CylinderGeometry(BORE_R * 0.9, BORE_R * 0.9, 1.0, 20);
      const sparkOrbGeo = new THREE.SphereGeometry(0.14 * S, 10, 10);
      disposables.push(pistonBodyGeo, pistonRingsGeo, conrodGeo, combGeo, sparkOrbGeo);

      const pistonInst = new THREE.InstancedMesh(pistonBodyGeo, chromeMat, 4);
      const pistonRingsInst = new THREE.InstancedMesh(pistonRingsGeo, copperGoldMat, 4);
      const conrodInst = new THREE.InstancedMesh(conrodGeo, forgedSteelMat, 4);
      pistonInst.castShadow = true;
      conrodInst.castShadow = true;
      blockTier.add(pistonInst, pistonRingsInst, conrodInst);

      const combMeshes: THREE.Mesh[] = [];
      const sparkMeshes: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const cMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        });
        const sMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        disposables.push(cMat, sMat);
        const cm = new THREE.Mesh(combGeo, cMat);
        cm.position.set(CYL_X[i], DECK_Y - 0.35 * S, 0);
        const sm = new THREE.Mesh(sparkOrbGeo, sMat);
        sm.position.set(CYL_X[i], DECK_Y - 0.04 * S, 0);
        blockTier.add(cm, sm);
        combMeshes.push(cm);
        sparkMeshes.push(sm);
      }

      // 3. DOHC 16-VALVE HEAD (TWIN CAMS, CAM CHAIN, 16 ANGLED VALVES, SPARK PLUGS/COILS)
      const buildCamshaft = (isIntake: boolean): THREE.Group => {
        const camGroup = new THREE.Group();
        camGroup.name = isIntake ? 'intake_cam_spin' : 'exhaust_cam_spin';
        const camSteelParts: THREE.BufferGeometry[] = [];
        const shaftG = new THREE.CylinderGeometry(0.11 * S, 0.11 * S, CYL_SPACING * 4.45, 16);
        shaftG.rotateZ(Math.PI / 2);
        camSteelParts.push(shaftG);

        const targetPeakDeg = isIntake ? 90 : 630;
        for (let i = 0; i < 4; i++) {
          const cx = CYL_X[i];
          const phaseOff = HAYABUSA_PHASE_OFFSETS_DEG[i];
          const camLobeAngle = ((targetPeakDeg - phaseOff) * Math.PI) / 360;
          for (const vx of [-0.25 * S, 0.25 * S]) {
            const lobeG = new THREE.CylinderGeometry(0.14 * S, 0.14 * S, 0.12 * S, 12);
            lobeG.rotateZ(Math.PI / 2);
            lobeG.scale(1, 1.45, 1.0);
            lobeG.translate(0, -0.09 * S, 0);
            lobeG.rotateX(-camLobeAngle);
            lobeG.translate(cx + vx, 0, 0);
            camSteelParts.push(lobeG);
          }
        }
        const camGeo = mergeStaticGeometries(camSteelParts);
        const sprockG = new THREE.CylinderGeometry(0.42 * S, 0.42 * S, 0.14 * S, 20);
        sprockG.rotateZ(Math.PI / 2);
        sprockG.translate(CYL_SPACING * 2.25, 0, 0);
        disposables.push(camGeo, sprockG);
        camGroup.add(new THREE.Mesh(camGeo, forgedSteelMat), new THREE.Mesh(sprockG, anodizedBlueMat));
        return camGroup;
      };

      const intakeCam = buildCamshaft(true);
      intakeCam.position.set(0, CAM_Y, -CAM_Z_OFFSET);
      const exhaustCam = buildCamshaft(false);
      exhaustCam.position.set(0, CAM_Y, CAM_Z_OFFSET);
      topEndTier.add(intakeCam, exhaustCam);

      // Side Cam-Chain Loop (+X end connecting Crank Sprocket to Both Overhead Cam Sprockets)
      const chainCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(CYL_SPACING * 2.25, CRANK_Y - 0.34 * S, 0),
          new THREE.Vector3(CYL_SPACING * 2.25, CRANK_Y + 0.2 * S, -0.36 * S),
          new THREE.Vector3(CYL_SPACING * 2.25, CAM_Y + 0.35 * S, -CAM_Z_OFFSET - 0.18 * S),
          new THREE.Vector3(CYL_SPACING * 2.25, CAM_Y + 0.42 * S, 0),
          new THREE.Vector3(CYL_SPACING * 2.25, CAM_Y + 0.35 * S, CAM_Z_OFFSET + 0.18 * S),
          new THREE.Vector3(CYL_SPACING * 2.25, CRANK_Y + 0.2 * S, 0.36 * S),
        ],
        true,
      );
      const chainGeo = buildBishopTubeGeometry(chainCurve, isSoftwareGl ? 36 : 52, 8, () => 0.045 * S);
      disposables.push(chainGeo);
      topEndTier.add(new THREE.Mesh(chainGeo, darkSteelMat));

      // 16 Angled Valves (8 Intake on -Z at +14°, 8 Exhaust on +Z at -14°) via 2 dynamic InstancedMeshes!
      const makeValveGeo = (headR: number) => {
        const parts: THREE.BufferGeometry[] = [];
        const stem = new THREE.CylinderGeometry(0.032 * S, 0.032 * S, 0.72 * S, 8);
        stem.translate(0, -0.36 * S, 0);
        parts.push(stem);
        const head = new THREE.CylinderGeometry(0.05 * S, headR * S, 0.06 * S, 12);
        head.translate(0, -0.72 * S, 0);
        parts.push(head);
        for (let s = 0; s < 3; s++) {
          const coil = new THREE.TorusGeometry(0.085 * S, 0.016 * S, 6, 12);
          coil.rotateX(Math.PI / 2);
          coil.translate(0, (-0.16 - s * 0.12) * S, 0);
          parts.push(coil);
        }
        return mergeStaticGeometries(parts);
      };
      const inValveGeo = makeValveGeo(0.19);
      const exValveGeo = makeValveGeo(0.165);
      disposables.push(inValveGeo, exValveGeo);
      const inValveInst = new THREE.InstancedMesh(inValveGeo, chromeMat, 8);
      const exValveInst = new THREE.InstancedMesh(exValveGeo, copperGoldMat, 8);
      topEndTier.add(inValveInst, exValveInst);

      // 4 Spark Plugs + Red Anodized Coil-On-Plug Caps (Merged into 2 draw calls)
      const plugCeramicParts: THREE.BufferGeometry[] = [];
      const plugCoilParts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 4; i++) {
        const ins = new THREE.CylinderGeometry(0.075 * S, 0.085 * S, 0.65 * S, 10);
        ins.translate(CYL_X[i], DECK_Y + 0.5 * S, 0);
        plugCeramicParts.push(ins);
        if (showCoils) {
          const cap = new THREE.CylinderGeometry(0.12 * S, 0.11 * S, 0.35 * S, 10);
          cap.translate(CYL_X[i], DECK_Y + 0.87 * S, 0);
          plugCoilParts.push(cap);
        }
      }
      const plugsGeo = mergeStaticGeometries(plugCeramicParts);
      disposables.push(plugsGeo);
      topEndTier.add(new THREE.Mesh(plugsGeo, ceramicMat));
      if (plugCoilParts.length > 0) {
        const coilsGeo = mergeStaticGeometries(plugCoilParts);
        disposables.push(coilsGeo);
        topEndTier.add(new THREE.Mesh(coilsGeo, anodizedRedMat));
      }

      // 4. ENGINE BLOCK, SLEEVES, HEAD COVER & OIL PAN (0=Solid, 1=Ghost Semi-Transparent, 2=Cutaway)
      if (!isCutaway) {
        const blockShellParts: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 4; i++) {
          const sleeve = new THREE.CylinderGeometry(BORE_R + 0.07 * S, BORE_R + 0.07 * S, 1.65 * S, 20, 1, true);
          sleeve.translate(CYL_X[i], DECK_Y - 0.85 * S, 0);
          blockShellParts.push(sleeve);
        }
        const upperBlk = createChamferedBoxGeometry(CYL_SPACING * 4.2, 1.55 * S, 1.75 * S, 0.12 * S, 1);
        upperBlk.translate(0, DECK_Y - 0.88 * S, 0);
        blockShellParts.push(upperBlk);
        const headCov = createChamferedBoxGeometry(CYL_SPACING * 4.25, 0.95 * S, 1.95 * S, 0.16 * S, 2);
        headCov.translate(0, DECK_Y + 0.55 * S, 0);
        blockShellParts.push(headCov);
        const panBlk = createChamferedBoxGeometry(CYL_SPACING * 4.1, 0.95 * S, 1.95 * S, 0.14 * S, 1);
        panBlk.translate(0, CRANK_Y - 1.15 * S, 0);
        blockShellParts.push(panBlk);

        const shellGeo = mergeStaticGeometries(blockShellParts);
        disposables.push(shellGeo);
        const shellMesh = new THREE.Mesh(shellGeo, isGhost ? ghostBlockMat : blockIronMat);
        if (!isGhost) shellMesh.castShadow = true;
        blockTier.add(shellMesh);
      }

      // 5. FRONT-MOUNTED TURBOCHARGER / INTERCOOLER OR NA ITB VELOCITY STACKS
      const turboRotor = new THREE.Group();
      turboRotor.name = 'turbo_rotor_spin';
      const TURBO_POS = new THREE.Vector3(0.15 * S, CRANK_Y + 0.42 * S, 2.55 * S);

      // 4-into-1 Swept Exhaust Header Runners
      const exhPipeParts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 4; i++) {
        const cx = CYL_X[i];
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(cx, DECK_Y - 0.08 * S, 0.85 * S),
          new THREE.Vector3(cx * 0.92, DECK_Y - 0.32 * S, 1.68 * S),
          new THREE.Vector3(cx * 0.45, CRANK_Y + 1.45 * S, 2.25 * S),
          new THREE.Vector3(TURBO_POS.x - 0.42 * S, TURBO_POS.y + 0.42 * S, TURBO_POS.z),
        ]);
        exhPipeParts.push(buildBishopTubeGeometry(curve, isSoftwareGl ? 16 : 22, 10, () => 0.16 * S));
      }

      if (induction === 2) {
        // NA Hayabusa Race Spec: 4-into-1 swept header + 4 Flared Titanium ITB Velocity Stacks
        const collectorTail = new THREE.CatmullRomCurve3([
          new THREE.Vector3(TURBO_POS.x - 0.42 * S, TURBO_POS.y + 0.42 * S, TURBO_POS.z),
          new THREE.Vector3(TURBO_POS.x - 0.95 * S, CRANK_Y - 0.55 * S, 1.6 * S),
          new THREE.Vector3(TURBO_POS.x - 1.2 * S, CRANK_Y - 1.15 * S, -0.8 * S),
        ]);
        exhPipeParts.push(buildBishopTubeGeometry(collectorTail, 18, 10, () => 0.22 * S));
        const headersGeo = mergeStaticGeometries(exhPipeParts);
        disposables.push(headersGeo);
        frontDriveTier.add(new THREE.Mesh(headersGeo, exhaustHotMat));

        const trumpetPts = [
          new THREE.Vector2(0.14 * S, 0),
          new THREE.Vector2(0.16 * S, 0.72 * S),
          new THREE.Vector2(0.28 * S, 1.05 * S),
          new THREE.Vector2(0.24 * S, 1.08 * S),
          new THREE.Vector2(0.13 * S, 0.72 * S),
          new THREE.Vector2(0.12 * S, 0),
        ];
        const stackGeo = new THREE.LatheGeometry(trumpetPts, 16);
        const railGeo = new THREE.CylinderGeometry(0.08 * S, 0.08 * S, CYL_SPACING * 3.8, 10);
        railGeo.rotateZ(Math.PI / 2);
        disposables.push(stackGeo, railGeo);
        const stackInst = new THREE.InstancedMesh(stackGeo, chromeMat, 4);
        for (let i = 0; i < 4; i++) {
          dummy.position.set(CYL_X[i], DECK_Y + 0.42 * S, -0.85 * S);
          dummy.rotation.set(-0.38, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          stackInst.setMatrixAt(i, dummy.matrix);
        }
        stackInst.instanceMatrix.needsUpdate = true;
        const fuelRail = new THREE.Mesh(railGeo, anodizedRedMat);
        fuelRail.position.set(0, DECK_Y + 0.6 * S, -1.25 * S);
        topEndTier.add(stackInst, fuelRail);
      } else {
        // FULL HAYABUSA FRONT-MOUNT TURBOCHARGER, CUTAWAY SCROLLS, INTERCOOLER, WASTEGATE & BOV!
        const downpipeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(TURBO_POS.x - 0.72 * S, TURBO_POS.y, TURBO_POS.z),
          new THREE.Vector3(TURBO_POS.x - 1.55 * S, TURBO_POS.y - 0.15 * S, TURBO_POS.z + 0.15 * S),
          new THREE.Vector3(TURBO_POS.x - 1.95 * S, TURBO_POS.y - 1.15 * S, TURBO_POS.z - 0.25 * S),
          new THREE.Vector3(TURBO_POS.x - 1.95 * S, TURBO_POS.y - 1.45 * S, TURBO_POS.z - 1.65 * S),
        ]);
        exhPipeParts.push(buildBishopTubeGeometry(downpipeCurve, 18, 10, () => 0.22 * S));

        const wgDumpG = new THREE.CylinderGeometry(0.09 * S, 0.09 * S, 0.65 * S, 10);
        wgDumpG.rotateZ(0.7);
        wgDumpG.translate(TURBO_POS.x - 1.27 * S, TURBO_POS.y + 0.74 * S, TURBO_POS.z + 0.02 * S);
        exhPipeParts.push(wgDumpG);

        const exhaustAllGeo = mergeStaticGeometries(exhPipeParts);
        disposables.push(exhaustAllGeo);
        const exhaustAllMesh = new THREE.Mesh(exhaustAllGeo, exhaustHotMat);
        exhaustAllMesh.castShadow = true;
        frontDriveTier.add(exhaustAllMesh);

        // Hot-Side Collector + Cutaway Turbine Scroll (Cast Iron Hot)
        const hotParts: THREE.BufferGeometry[] = [];
        const collG = new THREE.CylinderGeometry(0.32 * S, 0.28 * S, 0.42 * S, 14);
        collG.translate(TURBO_POS.x - 0.42 * S, TURBO_POS.y + 0.42 * S, TURBO_POS.z);
        hotParts.push(collG);
        const turbScrollG = new THREE.TorusGeometry(0.56 * S, 0.25 * S, 12, 20, isGhost || isCutaway ? Math.PI * 1.28 : Math.PI * 2);
        turbScrollG.rotateZ(isGhost || isCutaway ? Math.PI * 0.45 : 0);
        turbScrollG.rotateY(Math.PI / 2);
        turbScrollG.translate(TURBO_POS.x - 0.45 * S, TURBO_POS.y, TURBO_POS.z);
        hotParts.push(turbScrollG);
        const hotScrollGeo = mergeStaticGeometries(hotParts);
        disposables.push(hotScrollGeo);
        frontDriveTier.add(new THREE.Mesh(hotScrollGeo, castIronHotMat));

        // Cold-Side Billet Compressor Scroll + Hot Charge Pipe + Intercooler Core + BOV Horn (Chrome/Billet)
        const billetParts: THREE.BufferGeometry[] = [];
        const compScrollG = new THREE.TorusGeometry(0.62 * S, 0.26 * S, 12, 20, isGhost || isCutaway ? Math.PI * 1.28 : Math.PI * 2);
        compScrollG.rotateZ(isGhost || isCutaway ? Math.PI * 0.45 : 0);
        compScrollG.rotateY(Math.PI / 2);
        compScrollG.translate(TURBO_POS.x + 0.48 * S, TURBO_POS.y, TURBO_POS.z);
        billetParts.push(compScrollG);

        const icCoreG = createChamferedBoxGeometry(2.1 * S, 0.88 * S, 0.32 * S, 0.05 * S, 1);
        icCoreG.translate(1.65 * S, CRANK_Y - 0.82 * S, 2.35 * S);
        billetParts.push(icCoreG);

        const hotChargeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(TURBO_POS.x + 0.52 * S, TURBO_POS.y + 0.58 * S, TURBO_POS.z),
          new THREE.Vector3(TURBO_POS.x + 1.05 * S, TURBO_POS.y + 0.45 * S, TURBO_POS.z + 0.25 * S),
          new THREE.Vector3(0.68 * S, CRANK_Y - 0.65 * S, 2.42 * S),
        ]);
        billetParts.push(buildBishopTubeGeometry(hotChargeCurve, 18, 10, () => 0.15 * S));

        const bovHornG = new THREE.ConeGeometry(0.18 * S, 0.22 * S, 12, 1, true);
        bovHornG.rotateZ(Math.PI / 2 - 0.6);
        bovHornG.translate(3.4 * S, CRANK_Y + 1.67 * S, 0.72 * S);
        billetParts.push(bovHornG);

        const billetTurboGeo = mergeStaticGeometries(billetParts);
        disposables.push(billetTurboGeo);
        const billetTurboMesh = new THREE.Mesh(billetTurboGeo, chromeMat);
        billetTurboMesh.castShadow = true;
        frontDriveTier.add(billetTurboMesh);

        // Dark Hardware: CHRA Cartridge + Intercooler Fins + Wastegate Base
        const darkParts: THREE.BufferGeometry[] = [];
        const chraG = new THREE.CylinderGeometry(0.34 * S, 0.34 * S, 0.72 * S, 16);
        chraG.rotateZ(Math.PI / 2);
        chraG.translate(TURBO_POS.x, TURBO_POS.y, TURBO_POS.z);
        darkParts.push(chraG);
        for (let f = -3; f <= 3; f++) {
          const finG = new THREE.BoxGeometry(2.04 * S, 0.025 * S, 0.35 * S);
          finG.translate(1.65 * S, CRANK_Y - 0.82 * S + f * 0.11 * S, 2.35 * S);
          darkParts.push(finG);
        }
        const wgBodyG = new THREE.CylinderGeometry(0.18 * S, 0.14 * S, 0.32 * S, 12);
        wgBodyG.translate(TURBO_POS.x - 0.95 * S, TURBO_POS.y + 0.92 * S, TURBO_POS.z - 0.1 * S);
        darkParts.push(wgBodyG);
        const darkTurboGeo = mergeStaticGeometries(darkParts);
        disposables.push(darkTurboGeo);
        frontDriveTier.add(new THREE.Mesh(darkTurboGeo, darkSteelMat));

        // Anodized Blue Hardware: Velocity Air Inlet + Cold Charge Pipe + BOV Body
        const blueParts: THREE.BufferGeometry[] = [];
        const inletG = new THREE.CylinderGeometry(0.36 * S, 0.54 * S, 0.34 * S, 18, 1, true);
        inletG.rotateZ(Math.PI / 2);
        inletG.translate(TURBO_POS.x + 0.92 * S, TURBO_POS.y, TURBO_POS.z);
        blueParts.push(inletG);

        const coldChargeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(2.65 * S, CRANK_Y - 0.82 * S, 2.35 * S),
          new THREE.Vector3(3.25 * S, CRANK_Y + 0.85 * S, 1.45 * S),
          new THREE.Vector3(3.15 * S, DECK_Y + 0.65 * S, -0.95 * S),
          new THREE.Vector3(2.45 * S, DECK_Y + 0.72 * S, -1.65 * S),
        ]);
        blueParts.push(buildBishopTubeGeometry(coldChargeCurve, 22, 10, () => 0.16 * S));

        const bovBodyG = new THREE.CylinderGeometry(0.16 * S, 0.14 * S, 0.36 * S, 12);
        bovBodyG.rotateZ(-0.6);
        bovBodyG.translate(3.22 * S, CRANK_Y + 1.55 * S, 0.72 * S);
        blueParts.push(bovBodyG);
        const blueTurboGeo = mergeStaticGeometries(blueParts);
        disposables.push(blueTurboGeo);
        frontDriveTier.add(new THREE.Mesh(blueTurboGeo, anodizedBlueMat));

        // Red Wastegate Cap + Copper Oil Feed Line
        const wgCapG = new THREE.CylinderGeometry(0.24 * S, 0.22 * S, 0.2 * S, 14);
        wgCapG.translate(TURBO_POS.x - 0.95 * S, TURBO_POS.y + 1.14 * S, TURBO_POS.z - 0.1 * S);
        const oilFeedCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(TURBO_POS.x, TURBO_POS.y + 0.34 * S, TURBO_POS.z),
          new THREE.Vector3(TURBO_POS.x, TURBO_POS.y + 0.65 * S, TURBO_POS.z - 0.3 * S),
          new THREE.Vector3(TURBO_POS.x - 0.2 * S, TURBO_POS.y + 0.75 * S, TURBO_POS.z - 1.5 * S),
        ]);
        const oilFeedGeo = buildBishopTubeGeometry(oilFeedCurve, 12, 8, () => 0.032 * S);
        disposables.push(wgCapG, oilFeedGeo);
        frontDriveTier.add(new THREE.Mesh(wgCapG, anodizedRedMat), new THREE.Mesh(oilFeedGeo, copperGoldMat));

        // Spinning Dual-Impeller Turbo Rotor (`turbo_rotor_spin`)
        turboRotor.position.copy(TURBO_POS);
        const buildImpellerGeo = (xOff: number, radius: number, count: number, pitch: number) => {
          const parts: THREE.BufferGeometry[] = [];
          const hub = new THREE.ConeGeometry(radius * 0.42, 0.32 * S, 14);
          hub.rotateZ(xOff > 0 ? -Math.PI / 2 : Math.PI / 2);
          hub.translate(xOff, 0, 0);
          parts.push(hub);
          for (let b = 0; b < count; b++) {
            const ang = (b / count) * Math.PI * 2;
            const bg = new THREE.BoxGeometry(0.24 * S, radius * 0.88, 0.032 * S);
            bg.rotateY(pitch);
            bg.translate(0, radius * 0.46, 0);
            bg.rotateX(ang);
            bg.translate(xOff, 0, 0);
            parts.push(bg);
          }
          return mergeStaticGeometries(parts);
        };
        const rShaftG = new THREE.CylinderGeometry(0.07 * S, 0.07 * S, 1.35 * S, 12);
        rShaftG.rotateZ(Math.PI / 2);
        const turbWheelGeo = buildImpellerGeo(-0.46 * S, 0.48 * S, 11, 0.45);
        const compWheelGeo = buildImpellerGeo(0.49 * S, 0.54 * S, 12, -0.45);
        disposables.push(rShaftG, turbWheelGeo, compWheelGeo);
        turboRotor.add(
          new THREE.Mesh(rShaftG, forgedSteelMat),
          new THREE.Mesh(turbWheelGeo, copperGoldMat),
          new THREE.Mesh(compWheelGeo, anodizedBlueMat),
        );
        frontDriveTier.add(turboRotor);

        // Pressurized Intake Plenum + 4 Intake Runners (-Z side)
        const plenumG = new THREE.CylinderGeometry(0.46 * S, 0.46 * S, CYL_SPACING * 4.0, 18);
        plenumG.rotateZ(Math.PI / 2);
        plenumG.translate(0, DECK_Y + 0.72 * S, -1.65 * S);
        const runnerParts: THREE.BufferGeometry[] = [];
        for (let i = 0; i < 4; i++) {
          const cx = CYL_X[i];
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(cx, DECK_Y + 0.72 * S, -1.55 * S),
            new THREE.Vector3(cx, DECK_Y + 0.45 * S, -1.05 * S),
            new THREE.Vector3(cx, DECK_Y + 0.05 * S, -0.58 * S),
          ]);
          runnerParts.push(buildBishopTubeGeometry(curve, 12, 10, () => 0.17 * S));
        }
        const runnersGeo = mergeStaticGeometries(runnerParts);
        disposables.push(plenumG, runnersGeo);
        topEndTier.add(
          new THREE.Mesh(plenumG, plenumGlassMat),
          new THREE.Mesh(runnersGeo, isGhost ? ghostBlockMat : darkSteelMat),
        );
      }

      // 6. EXACT SLIDER-CRANK + 16-VALVE DOHC + 4-STROKE COMBUSTION KINEMATICS SOLVER
      let liveTheta = initialCrankRad;
      let liveTurboTheta = 0;
      const updateHayabusaKinematics = (theta: number, turboAngle: number) => {
        crankSpin.rotation.x = theta;
        intakeCam.rotation.x = theta * 0.5;
        exhaustCam.rotation.x = theta * 0.5;
        turboRotor.rotation.x = turboAngle;

        const thetaDeg = (((theta * 180) / Math.PI) % 720 + 720) % 720;

        for (let i = 0; i < 4; i++) {
          const cx = CYL_X[i];
          const cylDeg = (thetaDeg + HAYABUSA_PHASE_OFFSETS_DEG[i]) % 720;
          const crankRad = i === 0 || i === 3 ? theta : theta + Math.PI;

          // Exact Slider-Crank Kinematics
          const pinY = CRANK_R * Math.cos(crankRad);
          const pinZ = CRANK_R * Math.sin(crankRad);
          const wristY = pinY + Math.sqrt(Math.max(1e-6, CONROD_L * CONROD_L - pinZ * pinZ));

          // Piston & Piston Rings
          dummy.position.set(cx, CRANK_Y + wristY, 0);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          pistonInst.setMatrixAt(i, dummy.matrix);
          pistonRingsInst.setMatrixAt(i, dummy.matrix);

          // Connecting Rod pivoted on crankpin angled toward wrist pin
          dummy.position.set(cx, CRANK_Y + pinY, pinZ);
          dummy.rotation.set(Math.atan2(-pinZ, wristY - pinY), 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          conrodInst.setMatrixAt(i, dummy.matrix);

          // 4-Stroke Chamber Volume & Combustion Color (Intake / Comp / Power / Exhaust)
          const chamberTop = DECK_Y - 0.04 * S;
          const pistonCrownY = CRANK_Y + wristY + PISTON_H * 0.5;
          const chamberH = Math.max(0.08 * S, chamberTop - pistonCrownY);
          const cm = combMeshes[i];
          cm.scale.y = chamberH;
          cm.position.y = pistonCrownY + chamberH * 0.5;
          const cMat = cm.material as THREE.MeshBasicMaterial;
          const sMat = sparkMeshes[i].material as THREE.MeshBasicMaterial;
          let sparkOp = 0;

          if (cylDeg < 180) {
            cMat.color.setHex(0x38bdf8);
            cMat.opacity = 0.34;
          } else if (cylDeg < 360) {
            const prog = (cylDeg - 180) / 180;
            cMat.color.setRGB(0.25 + prog * 0.72, 0.72 - prog * 0.12, 0.95 - prog * 0.65);
            cMat.opacity = 0.32 + prog * 0.35;
            if (cylDeg > 346) sparkOp = (cylDeg - 346) / 14;
          } else if (cylDeg < 540) {
            const prog = (cylDeg - 360) / 180;
            if (cylDeg < 388) sparkOp = 1 - (cylDeg - 360) / 28;
            cMat.color.setRGB(1.0, Math.max(0.18, 0.85 - prog * 0.68), Math.max(0.02, 0.35 - prog * 0.35));
            cMat.opacity = Math.max(0.22, 0.88 * (1 - prog * 0.62));
          } else {
            const prog = (cylDeg - 540) / 180;
            cMat.color.setHex(0xe11d48);
            cMat.opacity = Math.max(0.14, 0.44 * (1 - prog * 0.65));
          }
          sMat.opacity = sparkOp;
          sparkMeshes[i].scale.setScalar(0.8 + sparkOp * 0.7);

          // 16 Angled Valves Opening & Closing (28° included angle)
          const intakeLift = cylDeg < 180 ? Math.sin((cylDeg / 180) * Math.PI) * 0.22 * S : 0;
          const exhaustLift = cylDeg >= 540 ? Math.sin(((cylDeg - 540) / 180) * Math.PI) * 0.22 * S : 0;
          const vSin = Math.sin(0.244);
          const vCos = Math.cos(0.244);

          for (let j = 0; j < 2; j++) {
            const vx = j === 0 ? -0.25 * S : 0.25 * S;
            const idx = i * 2 + j;

            dummy.position.set(cx + vx, CAM_Y - 0.16 * S - intakeLift * vCos, -CAM_Z_OFFSET + intakeLift * vSin);
            dummy.rotation.set(0.244, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            inValveInst.setMatrixAt(idx, dummy.matrix);

            dummy.position.set(cx + vx, CAM_Y - 0.16 * S - exhaustLift * vCos, CAM_Z_OFFSET - exhaustLift * vSin);
            dummy.rotation.set(-0.244, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            exValveInst.setMatrixAt(idx, dummy.matrix);
          }
        }
        pistonInst.instanceMatrix.needsUpdate = true;
        pistonRingsInst.instanceMatrix.needsUpdate = true;
        conrodInst.instanceMatrix.needsUpdate = true;
        inValveInst.instanceMatrix.needsUpdate = true;
        exValveInst.instanceMatrix.needsUpdate = true;
      };

      updateHayabusaKinematics(liveTheta, liveTurboTheta);
      benchSpinStep = (dt: number) => {
        liveTheta += dt * 7.5;
        liveTurboTheta += dt * 24.0;
        updateHayabusaKinematics(liveTheta, liveTurboTheta);
      };
    } else if (layout === 2) {
      // =========================================================================
      // MODE 2: DUAL-INVERTER 800V HIGH-VOLTAGE EV CRATE POWERTRAIN (With X-Ray Stator/Rotor!)
      // =========================================================================
      const statorGeo = createChamferedCylinderGeometry(0.165, 0.165, 0.46, 28, 0.012);
      statorGeo.rotateX(Math.PI / 2);
      const endBellGeo = createChamferedCylinderGeometry(0.175, 0.175, 0.045, 24, 0.008);
      endBellGeo.rotateX(Math.PI / 2);
      const inverterBoxGeo = createChamferedBoxGeometry(0.36, 0.11, 0.38, 0.014, 2);
      const finGeo = new THREE.BoxGeometry(0.008, 0.038, 0.36);
      const outputFlangeGeo = createChamferedCylinderGeometry(0.072, 0.072, 0.055, 20, 0.006);
      outputFlangeGeo.rotateX(Math.PI / 2);
      disposables.push(statorGeo, endBellGeo, inverterBoxGeo, finGeo, outputFlangeGeo);

      const motorY = 0.24;
      if (!isCutaway) {
        const stator = new THREE.Mesh(statorGeo, isGhost ? ghostBlockMat : materials.primary);
        stator.position.y = motorY;
        if (!isGhost) stator.castShadow = true;
        blockTier.add(stator);
      }
      const frontBell = new THREE.Mesh(endBellGeo, isGhost ? ghostAccentMat : materials.secondary);
      frontBell.position.set(0, motorY, 0.24);
      const rearBell = new THREE.Mesh(endBellGeo, materials.secondary);
      rearBell.position.set(0, motorY, -0.24);
      blockTier.add(frontBell, rearBell);

      // Internal Copper Hairpin Stator Windings & Spinning Laminated Magnet Rotor when Ghost or Cutaway!
      let evRotorSpin: THREE.Group | null = null;
      if (isGhost || isCutaway) {
        const coilGeo = new THREE.TorusGeometry(0.118, 0.022, 10, 24);
        const rotorCoreGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.38, 12);
        rotorCoreGeo.rotateX(Math.PI / 2);
        const rotorShaftGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.54, 14);
        rotorShaftGeo.rotateX(Math.PI / 2);
        disposables.push(coilGeo, rotorCoreGeo, rotorShaftGeo);

        const coilInst = new THREE.InstancedMesh(coilGeo, copperGoldMat, 6);
        for (let i = 0; i < 6; i++) {
          dummy.position.set(0, motorY, ((i / 5) - 0.5) * 0.34);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          coilInst.setMatrixAt(i, dummy.matrix);
        }
        coilInst.instanceMatrix.needsUpdate = true;
        blockTier.add(coilInst);

        evRotorSpin = new THREE.Group();
        evRotorSpin.position.set(0, motorY, 0);
        evRotorSpin.rotation.z = initialCrankRad;
        evRotorSpin.add(new THREE.Mesh(rotorCoreGeo, forgedSteelMat), new THREE.Mesh(rotorShaftGeo, chromeMat));
        blockTier.add(evRotorSpin);
      }

      // Radial cylindrical motor cooling ribs (instanced)
      if (!isCutaway) {
        const motorRibGeo = new THREE.BoxGeometry(0.014, 0.025, 0.42);
        disposables.push(motorRibGeo);
        const mRibInst = new THREE.InstancedMesh(motorRibGeo, isGhost ? ghostAccentMat : materials.secondary, 16);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          dummy.position.set(Math.cos(a) * 0.172, motorY + Math.sin(a) * 0.172, 0);
          dummy.rotation.set(0, 0, a - Math.PI / 2);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mRibInst.setMatrixAt(i, dummy.matrix);
        }
        mRibInst.instanceMatrix.needsUpdate = true;
        blockTier.add(mRibInst);
      }

      // Bottom liquid-cooled cold-plate cradle
      const cradleGeo = createChamferedBoxGeometry(0.34, oilPanDepth * 0.65, 0.44, 0.01, 1);
      disposables.push(cradleGeo);
      const cradle = new THREE.Mesh(cradleGeo, oilPanMat);
      cradle.position.y = oilPanDepth * 0.32;
      blockTier.add(cradle);

      // Top Dual-Inverter SiC Power Electronics Module + Heatsink Fins + Orange HV Busbars
      const invMesh = new THREE.Mesh(inverterBoxGeo, isGhost ? ghostBlockMat : blockIronMat);
      invMesh.position.set(0, motorY + 0.22, 0);
      if (!isGhost) invMesh.castShadow = true;
      topEndTier.add(invMesh);

      const invFinInst = new THREE.InstancedMesh(finGeo, chromeMat, valveFins);
      for (let i = 0; i < valveFins; i++) {
        const t = valveFins === 1 ? 0 : (i / (valveFins - 1)) * 2 - 1;
        dummy.position.set(t * 0.155, motorY + 0.292, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        invFinInst.setMatrixAt(i, dummy.matrix);
      }
      invFinInst.instanceMatrix.needsUpdate = true;
      topEndTier.add(invFinInst);

      for (const side of [-1, 1]) {
        const hvCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.19, motorY + 0.22, 0.12),
          new THREE.Vector3(side * 0.26, motorY + 0.16, 0.12),
          new THREE.Vector3(side * 0.24, motorY + 0.04, 0.08),
          new THREE.Vector3(side * 0.16, motorY, 0.04),
        ]);
        const hvGeo = buildBishopTubeGeometry(hvCurve, 18, 10, () => 0.015);
        disposables.push(hvGeo);
        topEndTier.add(new THREE.Mesh(hvGeo, hvOrangeMat));
      }

      crankSpin.position.set(0, motorY, 0.285);
      crankSpin.add(new THREE.Mesh(outputFlangeGeo, chromeMat));
      frontDriveTier.add(crankSpin);

      benchSpinStep = (dt: number) => {
        crankSpin.rotation.z += dt * 7.2;
        if (evRotorSpin) evRotorSpin.rotation.z += dt * 7.2;
      };
    } else {
      // =========================================================================
      // MODE 0 (90° V8) & MODE 1 (INLINE-6) INTERNAL COMBUSTION CRATE ENGINES
      // With Semi-Transparent Ghost & Cutaway X-Ray Internal Crank + Pistons/Rods!
      // =========================================================================
      const isV8 = layout === 0;
      const blockLen = isV8 ? 0.56 : 0.68;
      const baseY = oilPanDepth + 0.02;

      // Deep sump oil pan, main engine block & rear bellhousing
      const panGeo = createChamferedBoxGeometry(isV8 ? 0.28 : 0.22, oilPanDepth, blockLen * 0.94, 0.014, 1);
      const blockGeo = createChamferedBoxGeometry(isV8 ? 0.26 : 0.2, 0.22, blockLen, 0.014, 1);
      const bellGeo = createChamferedCylinderGeometry(0.175, 0.195, 0.08, 22, 0.009);
      bellGeo.rotateX(Math.PI / 2);
      disposables.push(panGeo, blockGeo, bellGeo);

      if (!isCutaway) {
        const pan = new THREE.Mesh(panGeo, isGhost ? ghostBlockMat : oilPanMat);
        pan.position.set(0, oilPanDepth * 0.5, 0);
        if (!isGhost) pan.castShadow = true;
        const block = new THREE.Mesh(blockGeo, isGhost ? ghostBlockMat : blockIronMat);
        block.position.set(0, baseY + 0.11, 0);
        if (!isGhost) block.castShadow = true;
        blockTier.add(pan, block);

        // Cast Block Side Ribbing (InstancedMesh)
        const ribGeo = new THREE.BoxGeometry(isV8 ? 0.285 : 0.225, 0.16, 0.016);
        disposables.push(ribGeo);
        const ribInst = new THREE.InstancedMesh(ribGeo, isGhost ? ghostBlockMat : blockIronMat, 6);
        for (let i = 0; i < 6; i++) {
          const z = ((i / 5) - 0.5) * blockLen * 0.82;
          dummy.position.set(0, baseY + 0.1, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          ribInst.setMatrixAt(i, dummy.matrix);
        }
        ribInst.instanceMatrix.needsUpdate = true;
        blockTier.add(ribInst);
      }

      const rearBell = new THREE.Mesh(bellGeo, isGhost ? ghostAccentMat : materials.secondary);
      rearBell.position.set(0, baseY + 0.1, -blockLen * 0.54);
      blockTier.add(rearBell);

      // Internal Forged Crankshaft + Articulating V8/I6 Pistons & Rods (visible in Ghost & Cutaway!)
      let internalCrank: THREE.Group | null = null;
      let updateIceInternals: ((theta: number) => void) | null = null;
      if (isGhost || isCutaway) {
        const crankCenterY = baseY + 0.06;
        const crankR = 0.036;
        const rodLen = 0.115;
        const cylCount = isV8 ? 8 : 6;
        const perBank = isV8 ? 4 : 6;

        internalCrank = new THREE.Group();
        internalCrank.position.set(0, crankCenterY, 0);
        const iShaftG = new THREE.CylinderGeometry(0.016, 0.016, blockLen * 0.96, 14);
        iShaftG.rotateX(Math.PI / 2);
        const webParts: THREE.BufferGeometry[] = [iShaftG];
        for (let i = 0; i < perBank; i++) {
          const z = ((i / (perBank - 1)) - 0.5) * blockLen * 0.72;
          const phase = (i * Math.PI) / (isV8 ? 2 : 3);
          const wg = new THREE.BoxGeometry(0.056, 0.088, 0.014);
          wg.rotateZ(phase);
          wg.translate(0, 0, z);
          webParts.push(wg);
        }
        const iCrankGeo = mergeStaticGeometries(webParts);
        const iPistonGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.036, 14);
        const iRodGeo = new THREE.BoxGeometry(0.012, rodLen, 0.012);
        iRodGeo.translate(0, rodLen * 0.5, 0);
        disposables.push(iCrankGeo, iPistonGeo, iRodGeo);

        internalCrank.add(new THREE.Mesh(iCrankGeo, forgedSteelMat));
        const iPistonInst = new THREE.InstancedMesh(iPistonGeo, chromeMat, cylCount);
        const iRodInst = new THREE.InstancedMesh(iRodGeo, copperGoldMat, cylCount);
        blockTier.add(internalCrank, iPistonInst, iRodInst);

        updateIceInternals = (theta: number) => {
          if (internalCrank) internalCrank.rotation.z = -theta;
          let idx = 0;
          const banks = isV8 ? [Math.PI * 0.25, -Math.PI * 0.25] : [0.14];
          for (let b = 0; b < banks.length; b++) {
            const bankTilt = banks[b];
            const sinB = Math.sin(bankTilt);
            const cosB = Math.cos(bankTilt);
            for (let i = 0; i < perBank; i++) {
              const z = ((i / (perBank - 1)) - 0.5) * blockLen * 0.72 + (b === 1 ? 0.018 : 0);
              const phase = theta + i * (isV8 ? Math.PI * 0.5 : (Math.PI * 2) / 3) + b * Math.PI * 0.5;
              const stroke = Math.cos(phase) * crankR;
              const pinX = Math.sin(phase) * crankR;
              const pinY = Math.cos(phase) * crankR;
              const distAlongAxis = rodLen + stroke;

              // Piston along bank axis
              dummy.position.set(-sinB * distAlongAxis, crankCenterY + cosB * distAlongAxis, z);
              dummy.rotation.set(0, 0, bankTilt);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              iPistonInst.setMatrixAt(idx, dummy.matrix);

              // Conrod from crankpin to piston wrist pin
              const px = -sinB * distAlongAxis;
              const py = cosB * distAlongAxis;
              dummy.position.set(pinX, crankCenterY + pinY, z);
              dummy.rotation.set(0, 0, Math.atan2(-(px - pinX), py - pinY));
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              iRodInst.setMatrixAt(idx, dummy.matrix);
              idx++;
            }
          }
          iPistonInst.instanceMatrix.needsUpdate = true;
          iRodInst.instanceMatrix.needsUpdate = true;
        };
        updateIceInternals(initialCrankRad);
      }

      // Cylinder Heads + Finned Cast-Aluminum Valve Covers + Oil Filler Cap
      const headGeo = createChamferedBoxGeometry(0.15, 0.11, blockLen * 0.96, 0.012, 1);
      const vcGeo = createChamferedBoxGeometry(0.135, 0.075, blockLen * 0.92, 0.016, 2);
      const vcFinGeo = new THREE.BoxGeometry(0.006, 0.012, blockLen * 0.86);
      const oilCapGeo = createChamferedCylinderGeometry(0.022, 0.022, 0.024, 14, 0.004);
      disposables.push(headGeo, vcGeo, vcFinGeo, oilCapGeo);

      const addBank = (tiltZ: number, offX: number, offY: number, addOilCap: boolean) => {
        const bank = new THREE.Group();
        bank.position.set(offX, offY, 0);
        bank.rotation.z = tiltZ;

        if (!isCutaway) {
          const head = new THREE.Mesh(headGeo, isGhost ? ghostBlockMat : materials.primary);
          if (!isGhost) head.castShadow = true;
          const vc = new THREE.Mesh(vcGeo, isGhost ? ghostAccentMat : materials.accent);
          vc.position.y = 0.09;
          if (!isGhost) vc.castShadow = true;
          bank.add(head, vc);
        }

        const finInst = new THREE.InstancedMesh(vcFinGeo, chromeMat, valveFins);
        for (let i = 0; i < valveFins; i++) {
          const t = valveFins === 1 ? 0 : (i / (valveFins - 1)) * 2 - 1;
          dummy.position.set(t * 0.056, 0.132, 0);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          finInst.setMatrixAt(i, dummy.matrix);
        }
        finInst.instanceMatrix.needsUpdate = true;
        bank.add(finInst);

        if (addOilCap) {
          const cap = new THREE.Mesh(oilCapGeo, chromeMat);
          cap.position.set(0, 0.145, blockLen * 0.34);
          bank.add(cap);
        }

        if (showCoils) {
          const copCount = isV8 ? 4 : 6;
          const copGeo = createChamferedBoxGeometry(0.032, 0.024, 0.032, 0.004, 1);
          disposables.push(copGeo);
          const copInst = new THREE.InstancedMesh(copGeo, oilPanMat, copCount);
          for (let i = 0; i < copCount; i++) {
            const z = ((i / (copCount - 1)) - 0.5) * blockLen * 0.7;
            dummy.position.set(0, 0.142, z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            copInst.setMatrixAt(i, dummy.matrix);
          }
          copInst.instanceMatrix.needsUpdate = true;
          bank.add(copInst);
        }
        blockTier.add(bank);
      };

      if (isV8) {
        addBank(Math.PI * 0.25, -0.145, baseY + 0.23, true);
        addBank(-Math.PI * 0.25, 0.145, baseY + 0.23, false);
      } else {
        addBank(0.14, 0, baseY + 0.275, true);
      }

      // TOP INDUCTION HARDWARE (0=Roots Blower, 1=Twin Turbos, 2=ITB Velocity Stacks)
      const valleyY = isV8 ? baseY + 0.31 : baseY + 0.42;

      if (induction === 0) {
        const blowerGeo = createChamferedBoxGeometry(0.21, 0.15, blockLen * 0.72, 0.018, 2);
        const scoopGeo = createChamferedBoxGeometry(0.24, 0.095, 0.26, 0.018, 2);
        const butterflyGeo = createChamferedCylinderGeometry(0.032, 0.032, 0.018, 16, 0.003);
        butterflyGeo.rotateX(Math.PI / 2);
        const snoutGeo = createChamferedCylinderGeometry(0.032, 0.042, 0.16, 16, 0.005);
        snoutGeo.rotateX(Math.PI / 2);
        disposables.push(blowerGeo, scoopGeo, butterflyGeo, snoutGeo);

        const blowerCase = new THREE.Mesh(blowerGeo, materials.primary);
        blowerCase.position.set(0, valleyY + 0.07, 0);
        blowerCase.castShadow = true;
        const snout = new THREE.Mesh(snoutGeo, chromeMat);
        snout.position.set(0, valleyY + 0.08, blockLen * 0.46);
        const scoop = new THREE.Mesh(scoopGeo, chromeMat);
        scoop.position.set(0, valleyY + 0.2, 0.04);
        scoop.castShadow = true;
        topEndTier.add(blowerCase, snout, scoop);

        const bRibGeo = new THREE.BoxGeometry(0.228, 0.011, blockLen * 0.68);
        disposables.push(bRibGeo);
        const bRibInst = new THREE.InstancedMesh(bRibGeo, chromeMat, 5);
        for (let i = 0; i < 5; i++) {
          dummy.position.set(0, valleyY + 0.02 + i * 0.026, 0);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bRibInst.setMatrixAt(i, dummy.matrix);
        }
        bRibInst.instanceMatrix.needsUpdate = true;
        topEndTier.add(bRibInst);

        for (const bx of [-0.07, 0, 0.07]) {
          const bf = new THREE.Mesh(butterflyGeo, materials.accent);
          bf.position.set(bx, valleyY + 0.2, 0.172);
          topEndTier.add(bf);
        }
      } else if (induction === 1) {
        const plenumGeo = createChamferedBoxGeometry(0.22, 0.09, blockLen * 0.72, 0.016, 2);
        const compSnailGeo = new THREE.TorusGeometry(0.055, 0.026, 12, 22);
        const turbSnailGeo = new THREE.TorusGeometry(0.052, 0.024, 12, 22);
        const wastegateGeo = new THREE.CylinderGeometry(0.024, 0.02, 0.068, 14);
        const filterPodGeo = new THREE.CylinderGeometry(0.032, 0.044, 0.062, 16);
        filterPodGeo.rotateX(Math.PI / 2);
        disposables.push(plenumGeo, compSnailGeo, turbSnailGeo, wastegateGeo, filterPodGeo);

        const plenum = new THREE.Mesh(plenumGeo, materials.secondary);
        plenum.position.set(0, valleyY + 0.05, 0);
        plenum.castShadow = true;
        topEndTier.add(plenum);

        for (const side of [-1, 1]) {
          const tGroup = new THREE.Group();
          tGroup.position.set(side * (isV8 ? 0.28 : 0.22), valleyY + 0.08, blockLen * 0.24);
          tGroup.rotation.y = side * 0.25;

          const comp = new THREE.Mesh(compSnailGeo, chromeMat);
          comp.position.z = 0.032;
          const turb = new THREE.Mesh(turbSnailGeo, exhaustHotMat);
          turb.position.z = -0.032;
          const wg = new THREE.Mesh(wastegateGeo, materials.accent);
          wg.position.set(side * 0.06, 0.065, -0.02);
          const filterPod = new THREE.Mesh(filterPodGeo, materials.accent);
          filterPod.position.z = 0.085;
          tGroup.add(comp, turb, wg, filterPod);
          topEndTier.add(tGroup);

          const cpCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * (isV8 ? 0.28 : 0.22), valleyY + 0.14, blockLen * 0.28),
            new THREE.Vector3(side * 0.18, valleyY + 0.2, blockLen * 0.2),
            new THREE.Vector3(side * 0.08, valleyY + 0.09, blockLen * 0.14),
          ]);
          const cpGeo = buildBishopTubeGeometry(cpCurve, 16, 10, () => 0.02);
          disposables.push(cpGeo);
          topEndTier.add(new THREE.Mesh(cpGeo, chromeMat));
        }
      } else {
        const trumpetPts: THREE.Vector2[] = [
          new THREE.Vector2(0.017, 0),
          new THREE.Vector2(0.019, 0.085),
          new THREE.Vector2(0.031, 0.125),
          new THREE.Vector2(0.027, 0.128),
          new THREE.Vector2(0.015, 0.085),
          new THREE.Vector2(0.014, 0),
        ];
        const stackGeo = new THREE.LatheGeometry(trumpetPts, isSoftwareGl ? 14 : 20);
        const railGeo = new THREE.CylinderGeometry(0.01, 0.01, blockLen * 0.8, 10);
        railGeo.rotateX(Math.PI / 2);
        disposables.push(stackGeo, railGeo);

        const stacksCount = isV8 ? 8 : 6;
        const stackInst = new THREE.InstancedMesh(stackGeo, chromeMat, stacksCount);
        let sIdx = 0;
        if (isV8) {
          for (const side of [-1, 1]) {
            for (let i = 0; i < 4; i++) {
              const z = ((i / 3) - 0.5) * blockLen * 0.68;
              dummy.position.set(side * 0.055, valleyY, z);
              dummy.rotation.set(0, 0, -side * 0.2);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              stackInst.setMatrixAt(sIdx++, dummy.matrix);
            }
            const fuelRail = new THREE.Mesh(railGeo, materials.accent);
            fuelRail.position.set(side * 0.1, valleyY + 0.03, 0);
            topEndTier.add(fuelRail);
          }
        } else {
          for (let i = 0; i < 6; i++) {
            const z = ((i / 5) - 0.5) * blockLen * 0.78;
            dummy.position.set(0.085, valleyY - 0.06, z);
            dummy.rotation.set(0, 0, -0.58);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            stackInst.setMatrixAt(sIdx++, dummy.matrix);
          }
          const fuelRail = new THREE.Mesh(railGeo, materials.accent);
          fuelRail.position.set(0.11, valleyY - 0.02, 0);
          topEndTier.add(fuelRail);
        }
        stackInst.instanceMatrix.needsUpdate = true;
        topEndTier.add(stackInst);
      }

      // FRONT SERPENTINE ACCESSORY DRIVE (`*_pulley_spin` + CLOSED BISHOP BELT)
      const frontZ = blockLen * 0.5 + 0.042;
      const makePulley = (radius: number, depth: number, mat: THREE.Material) => {
        const gPulley = createChamferedCylinderGeometry(radius, radius, depth, 20, Math.min(0.004, depth * 0.18));
        gPulley.rotateX(Math.PI / 2);
        const gHub = new THREE.CylinderGeometry(radius * 0.36, radius * 0.36, depth + 0.012, 6);
        gHub.rotateX(Math.PI / 2);
        disposables.push(gPulley, gHub);
        const grp = new THREE.Group();
        grp.add(new THREE.Mesh(gPulley, mat), new THREE.Mesh(gHub, materials.accent));
        return grp;
      };

      const crankPos = new THREE.Vector3(0, baseY + 0.06, frontZ);
      const wpPos = new THREE.Vector3(0, baseY + 0.22, frontZ);
      const altPos = new THREE.Vector3(0.165, baseY + 0.24, frontZ);
      const tensPos = new THREE.Vector3(-0.135, baseY + 0.18, frontZ);

      crankSpin.position.copy(crankPos);
      crankSpin.add(makePulley(0.066 * pulleyRatio, 0.032, chromeMat));
      wpSpin.position.copy(wpPos);
      wpSpin.add(makePulley(0.046 * pulleyRatio, 0.026, materials.primary));
      altSpin.position.copy(altPos);
      altSpin.add(makePulley(0.034 * pulleyRatio, 0.026, chromeMat));
      tensSpin.position.copy(tensPos);
      tensSpin.add(makePulley(0.03 * pulleyRatio, 0.024, materials.secondary));

      const altBodyGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.095, 16);
      altBodyGeo.rotateX(Math.PI / 2);
      disposables.push(altBodyGeo);
      const altBody = new THREE.Mesh(altBodyGeo, materials.primary);
      altBody.position.set(altPos.x, altPos.y, frontZ - 0.072);

      const beltCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(crankPos.x + 0.02, crankPos.y - 0.068 * pulleyRatio, 0),
          new THREE.Vector3(altPos.x + 0.036 * pulleyRatio, altPos.y - 0.012, 0),
          new THREE.Vector3(altPos.x + 0.008, altPos.y + 0.038 * pulleyRatio, 0),
          new THREE.Vector3(wpPos.x, wpPos.y + 0.048 * pulleyRatio, 0),
          new THREE.Vector3(tensPos.x - 0.034 * pulleyRatio, tensPos.y + 0.015, 0),
          new THREE.Vector3(tensPos.x - 0.024 * pulleyRatio, tensPos.y - 0.032 * pulleyRatio, 0),
          new THREE.Vector3(crankPos.x - 0.058 * pulleyRatio, crankPos.y - 0.034 * pulleyRatio, 0),
        ],
        true,
      );
      const beltGeo = buildBishopTubeGeometry(beltCurve, 48, 8, () => 0.0075);
      disposables.push(beltGeo);
      const beltMesh = new THREE.Mesh(beltGeo, beltRubberMat);
      beltMesh.position.z = frontZ;
      beltMesh.scale.z = 2.2;

      frontDriveTier.add(crankSpin, wpSpin, altSpin, tensSpin, altBody, beltMesh);

      let blowerPulleySpin: THREE.Group | null = null;
      if (induction === 0) {
        const blowerFrontZ = frontZ + 0.046;
        const blowerPulleyY = valleyY + 0.08;
        blowerPulleySpin = makePulley(0.052 * pulleyRatio, 0.036, chromeMat);
        blowerPulleySpin.position.set(0, blowerPulleyY, blowerFrontZ);
        const lowerBlowerPulley = makePulley(0.064 * pulleyRatio, 0.036, chromeMat);
        lowerBlowerPulley.position.set(0, crankPos.y, blowerFrontZ);

        const rTop = 0.055 * pulleyRatio;
        const rBot = 0.067 * pulleyRatio;
        const gilmerCurve = new THREE.CatmullRomCurve3(
          [
            new THREE.Vector3(0, crankPos.y - rBot, 0),
            new THREE.Vector3(rBot, crankPos.y, 0),
            new THREE.Vector3(rTop, blowerPulleyY, 0),
            new THREE.Vector3(0, blowerPulleyY + rTop, 0),
            new THREE.Vector3(-rTop, blowerPulleyY, 0),
            new THREE.Vector3(-rBot, crankPos.y, 0),
          ],
          true,
        );
        const gilmerGeo = buildBishopTubeGeometry(gilmerCurve, 40, 8, () => 0.007);
        disposables.push(gilmerGeo);
        const gilmerBelt = new THREE.Mesh(gilmerGeo, beltRubberMat);
        gilmerBelt.position.z = blowerFrontZ;
        gilmerBelt.scale.z = 3.2;

        frontDriveTier.add(blowerPulleySpin, lowerBlowerPulley, gilmerBelt);
      }

      let liveIceTheta = initialCrankRad;
      benchSpinStep = (dt: number) => {
        liveIceTheta += dt * 6.0;
        crankSpin.rotation.z -= dt * 6.0;
        wpSpin.rotation.z -= dt * 7.8;
        altSpin.rotation.z -= dt * 11.2;
        tensSpin.rotation.z += dt * 10.4;
        if (blowerPulleySpin) blowerPulleySpin.rotation.z -= dt * 7.4;
        if (updateIceInternals) updateIceInternals(liveIceTheta);
      };
    }

    assembly.add(blockTier, topEndTier, frontDriveTier);
    root.userData.stepBenchSpin = benchSpinStep;

    const applyExplode = (explodeM: number) => {
      topEndTier.position.y = explodeM * (layout === 3 ? 0.55 : 0.85);
      frontDriveTier.position.z = explodeM * 0.78;
    };
    applyExplode(recipe.constructionTiers.explodeM);

    return {
      root,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        applyExplode(explodeM);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Modular Crate Engine (V8 / I6 / EV / Hayabusa 1.3L Turbo) with Ghost Block X-Ray
  const layout = Math.round(params.engineLayout ?? 0);
  const isGhost = Math.round(params.blockView ?? 0) === 1;
  const isV8 = layout === 0;
  const isEv = layout === 2;
  const isHayabusa = layout === 3;
  const blockLen = isV8 ? 0.56 : isHayabusa ? 0.54 : 0.66;

  const blockMat = isGhost
    ? new THREE.MeshPhysicalMaterial({ color: 0x7b91ab, roughness: 0.18, metalness: 0.32, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: 0x2a3039, roughness: 0.62, metalness: 0.74 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf4, roughness: 0.12, metalness: 0.96 });
  disposables.push(blockMat, chromeMat);

  const blockGeo = isEv
    ? new THREE.CylinderGeometry(0.165, 0.165, 0.46, 24).rotateX(Math.PI / 2)
    : new THREE.BoxGeometry(isHayabusa ? 0.52 : 0.28, 0.24, isHayabusa ? 0.18 : blockLen);
  const topGeo = new THREE.BoxGeometry(isHayabusa ? 0.48 : 0.24, 0.12, isHayabusa ? 0.22 : blockLen * 0.74);
  const crankGeo = new THREE.CylinderGeometry(isHayabusa ? 0.025 : 0.066, isHayabusa ? 0.025 : 0.066, isHayabusa ? 0.56 : 0.032, 20);
  if (isHayabusa) crankGeo.rotateZ(Math.PI / 2);
  else crankGeo.rotateX(Math.PI / 2);
  disposables.push(blockGeo, topGeo, crankGeo);

  const block = new THREE.Mesh(blockGeo, isEv && !isGhost ? primaryMat : blockMat);
  block.position.y = 0.24;
  const topEnd = new THREE.Mesh(topGeo, accentMat);
  topEnd.position.y = 0.44 + recipe.constructionTiers.explodeM * 0.65;
  root.add(block, topEnd);

  const crankSpin = new THREE.Group();
  crankSpin.name = 'crank_pulley_spin';
  crankSpin.position.set(0, 0.18, isHayabusa ? 0 : blockLen * 0.5 + 0.04);
  crankSpin.add(new THREE.Mesh(crankGeo, chromeMat));
  root.add(crankSpin);

  const update = (dt: number, _elapsed: number) => {
    if (isHayabusa) crankSpin.rotation.x += dt * 7.5;
    else crankSpin.rotation.z -= dt * 6.0;
  };`,
};
