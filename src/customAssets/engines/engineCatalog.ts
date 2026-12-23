import * as THREE from 'three';
import { AssetInteractiveOverlayState } from '../../families/types';
import { VrmAnchor } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildProceduralCutawayEngine } from './engineBuilder';
import {
  computeEngineTelemetry,
  createInitialEngineState,
  ENGINE_SPECS,
  EngineSpec,
  StrokePhase,
} from './engineMath';

function createEngineAssetDef(spec: EngineSpec): CustomParametricAssetDefinition {
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'hand_grip_r',
      role: 'hand_grip_r',
      position: [0.22, 0.25, 0.15],
      rotationEuler: [0, 0, 0],
    },
  ];

  const baseRecipe = makeCustomRecipe({
    customAssetId: spec.id,
    presetId: 'whole_engine',
    name: spec.shortLabel,
    seed: spec.seed,
    geometryParams: {
      throttlePct: 28,
      slowMoIdx: 1, // 0.25x study speed
      cutawayOpen: 0,
    },
    materialPreset: 'brushed_metal',
    baseColor: spec.baseColorHex,
    accentColor: spec.accentColorHex,
    roughness: 0.36,
    metalness: 0.84,
    colliderStrategy: 'convex_hull',
    massKg: spec.massKg,
    foleyProfile: 'metal_clang',
    baseFreqHz: 140,
    vrmAnchors,
  });

  const presets = [
    { id: 'whole_engine', label: 'Whole Engine', recipe: baseRecipe },
    {
      id: 'cutaway_study',
      label: 'Cutaway Study (0.25x)',
      recipe: makeCustomRecipe({
        customAssetId: spec.id,
        presetId: 'cutaway_study',
        name: `${spec.shortLabel} (Cutaway)`,
        seed: spec.seed,
        geometryParams: { throttlePct: 28, slowMoIdx: 1, cutawayOpen: 1 },
        materialPreset: 'brushed_metal',
        baseColor: spec.baseColorHex,
        accentColor: spec.accentColorHex,
        roughness: 0.36,
        metalness: 0.84,
        colliderStrategy: 'convex_hull',
        massKg: spec.massKg,
        foleyProfile: 'metal_clang',
        vrmAnchors,
      }),
    },
    {
      id: 'slowmo_cycle',
      label: 'Slow-Mo Timing (0.08x)',
      recipe: makeCustomRecipe({
        customAssetId: spec.id,
        presetId: 'slowmo_cycle',
        name: `${spec.shortLabel} (Slow-Mo)`,
        seed: spec.seed + 3,
        geometryParams: { throttlePct: 20, slowMoIdx: 0, cutawayOpen: 1 },
        materialPreset: 'brushed_metal',
        baseColor: spec.baseColorHex,
        accentColor: spec.accentColorHex,
        roughness: 0.34,
        metalness: 0.86,
        colliderStrategy: 'convex_hull',
        massKg: spec.massKg,
        foleyProfile: 'metal_clang',
        vrmAnchors,
      }),
    },
    {
      id: 'redline_pull',
      label: 'Redline Pull (100%)',
      recipe: makeCustomRecipe({
        customAssetId: spec.id,
        presetId: 'redline_pull',
        name: `${spec.shortLabel} (Redline)`,
        seed: spec.seed + 7,
        geometryParams: { throttlePct: 100, slowMoIdx: 2, cutawayOpen: 1 },
        materialPreset: 'brushed_metal',
        baseColor: spec.baseColorHex,
        accentColor: spec.accentColorHex,
        roughness: 0.28,
        metalness: 0.9,
        colliderStrategy: 'convex_hull',
        massKg: spec.massKg,
        foleyProfile: 'metal_clang',
        vrmAnchors,
      }),
    },
  ];

  const slowMoLevels: Array<0.08 | 0.25 | 1.0> = [0.08, 0.25, 1.0];

  return {
    id: spec.id,
    shortLabel: spec.shortLabel,
    name: spec.name,
    category: 'Cutaway Engines & Powertrains',
    description: `${spec.description} [${spec.searchKeywords}]`,
    sliders: [
      { key: 'throttlePct', label: 'Throttle (%)', min: 0, max: 100, step: 1, unit: '%' },
      { key: 'slowMoIdx', label: 'Speed (0.08x / 0.25x / 1x)', min: 0, max: 2, step: 1, unit: '' },
      { key: 'cutawayOpen', label: 'Cutaway Window (0=Full / 1=Open)', min: 0, max: 1, step: 1, unit: '' },
    ],
    presets,
    generate(recipe) {
      let state = createInitialEngineState(spec);
      if (recipe.geometryParams.throttlePct !== undefined) {
        state.throttle01 = Math.max(0, Math.min(1, recipe.geometryParams.throttlePct / 100));
        state.currentRpm = spec.idleRpm + (spec.redlineRpm - spec.idleRpm) * state.throttle01;
      }
      if (recipe.geometryParams.slowMoIdx !== undefined) {
        const idx = Math.max(0, Math.min(2, Math.round(recipe.geometryParams.slowMoIdx)));
        state.slowMoScale = slowMoLevels[idx]!;
      }
      if (recipe.geometryParams.cutawayOpen !== undefined) {
        state.cutawayOpen = recipe.geometryParams.cutawayOpen >= 0.5;
      }

      const built = buildProceduralCutawayEngine(spec.id);
      let cyl1Phase: StrokePhase | undefined = spec.architecture === 'piston' ? 'POWER' : undefined;
      built.root.userData.isAnimating = state.ignitionOn;

      const getOverlayState = (): AssetInteractiveOverlayState => {
        const tel = computeEngineTelemetry(spec, state.throttle01, state.ignitionOn, state.currentRpm);
        return {
          kind: 'engine_cutaway',
          engineName: spec.shortLabel,
          classTag: spec.classTag,
          architecture: spec.architecture,
          ignitionOn: state.ignitionOn,
          throttle01: state.throttle01,
          slowMoScale: state.slowMoScale,
          cutawayOpen: state.cutawayOpen,
          rpm: tel.rpm,
          redlineRpm: spec.redlineRpm,
          redlineRatio: tel.redlineRatio,
          horsepower: tel.horsepower,
          kilowatts: tel.kilowatts,
          torqueNm: tel.torqueNm,
          torqueLbFt: tel.torqueLbFt,
          pistonSpeedMs: tel.pistonSpeedMs,
          firingOrder: spec.firingOrder,
          firingHz: tel.firingHz,
          valvetrainLabel: spec.valvetrainLabel,
          compressionRatio: spec.compressionRatio,
          displacementL: spec.displacementL,
          thrustKn: tel.thrustKn,
          egtC: tel.egtC,
          n2Rpm: tel.n2Rpm,
          bypassRatio: spec.bypassRatio,
          fuelFlowLh: tel.fuelFlowLh,
          primaryCycleLabel: tel.primaryCycleLabel,
          highlightedTier: state.highlightedTier,
          parts: spec.parts,
          cyl1Phase,
        };
      };

      const dispatchAction = (action: string, payload?: string) => {
        if (action === 'eng_toggle_ignition') {
          state = { ...state, ignitionOn: !state.ignitionOn };
          built.root.userData.isAnimating = state.ignitionOn || state.currentRpm > 40;
          return { toast: state.ignitionOn ? `${spec.shortLabel} started!` : `${spec.shortLabel} ignition OFF` };
        }
        if (action === 'eng_set_throttle' && payload !== undefined) {
          const v = Number.parseFloat(payload);
          if (Number.isFinite(v)) {
            state = { ...state, throttle01: Math.max(0, Math.min(1, v)) };
          }
          return undefined;
        }
        if (action === 'eng_set_slowmo' && payload !== undefined) {
          const v = Number.parseFloat(payload);
          if (v <= 0.1) state = { ...state, slowMoScale: 0.08 };
          else if (v <= 0.5) state = { ...state, slowMoScale: 0.25 };
          else state = { ...state, slowMoScale: 1.0 };
          return { toast: `Time scale: ${state.slowMoScale}x` };
        }
        if (action === 'eng_toggle_cutaway') {
          state = { ...state, cutawayOpen: !state.cutawayOpen };
          return { toast: state.cutawayOpen ? 'Cutaway window OPEN' : 'Solid shell CLOSED' };
        }
        if (action === 'eng_highlight_tier') {
          const next = !payload || state.highlightedTier === payload ? null : payload;
          state = { ...state, highlightedTier: next };
          const part = spec.parts.find((p) => p.tierName === next);
          return { toast: part ? `Inspecting: ${part.label}` : 'Anatomy highlight cleared' };
        }
        return undefined;
      };

      return {
        root: built.root,
        vrmAnchors,
        needsContinuousLoop: true,
        interactiveBridge: {
          getState: getOverlayState,
          dispatchAction,
          handlePointerHit: () => {
            const res = dispatchAction('eng_toggle_ignition');
            return { handled: true, toast: res?.toast };
          },
        },
        update: (dt, _elapsed, explodeM) => {
          const safeDt = Math.min(0.05, Math.max(dt, 0.016));
          const targetRpm = state.ignitionOn
            ? spec.idleRpm + (spec.redlineRpm - spec.idleRpm) * state.throttle01
            : 0;
          state.currentRpm = THREE.MathUtils.damp(state.currentRpm, targetRpm, state.ignitionOn ? 5.5 : 2.8, safeDt);
          // Scale visual RPM comfortably so pistons, valves & Wankel rotors remain crystal-clear to study!
          const visualRadPerSec = (state.currentRpm / 60) * Math.PI * 2 * 0.012 * (state.slowMoScale / 0.25);
          state.crankAngleRad = (state.crankAngleRad + visualRadPerSec * safeDt) % (Math.PI * 400);

          const tel = computeEngineTelemetry(spec, state.throttle01, state.ignitionOn, state.currentRpm);
          built.applyExplode(explodeM);
          const motionRes = built.updateMotion(
            safeDt,
            state.crankAngleRad,
            tel.redlineRatio,
            state.ignitionOn,
            state.cutawayOpen,
            state.highlightedTier,
          );
          cyl1Phase = motionRes.cyl1Phase;
          built.root.userData.isAnimating = state.ignitionOn || state.currentRpm > 40;
        },
        dispose: () => {
          built.disposables.forEach((d) => d.dispose());
        },
      };
    },
    generateThreeModuleBody() {
      return `
export function createAsset(seed = ${spec.seed}) {
  const root = new THREE.Group();
  root.name = '${spec.id}_' + seed;
  const blockMat = new THREE.MeshStandardMaterial({ color: '${spec.baseColorHex}', metalness: 0.82, roughness: 0.36 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '${spec.accentColorHex}', metalness: 0.65, roughness: 0.32 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.52), blockMat);
  body.position.y = 0.22;
  root.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.48), accentMat);
  top.position.y = 0.39;
  root.add(top);
  return { root, update: (dt) => { root.rotation.y += dt * 0.1; } };
}`;
    },
  };
}

export const ENGINE_CUTAWAY_CUSTOM_ASSETS: CustomParametricAssetDefinition[] =
  ENGINE_SPECS.map(createEngineAssetDef);

export const ENGINE_CUTAWAY_ASSET_IDS = ENGINE_SPECS.map((s) => s.id);
