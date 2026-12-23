import * as THREE from 'three';
import { CustomParametricAssetDefinition } from '../types';
import { makeCustomRecipe } from '../recipeHelper';
import { buildProceduralVehicleControl } from './controlBuilders';
import {
  VehicleControlArchetypeId,
  VehicleControlCategoryKind,
  VehicleControlSim,
} from './controlLogic';
import { ControlSurfacePattern } from './controlTextures';

interface ControlFinishPreset {
  id: string;
  label: string;
  bezelPattern: ControlSurfacePattern;
  bezelHex: string;
  metalHex: string;
  accentHex: string;
  gripHex: string;
  ledHex: string;
}

interface VehicleControlBlueprint {
  id: string;
  shortLabel: string;
  name: string;
  categoryKind: VehicleControlCategoryKind;
  description: string;
  archetype: VehicleControlArchetypeId;
  seed: number;
  massKg: number;
  finishes: ControlFinishPreset[];
}

const STANDARD_FINISHES = (accent1: string, led1: string): ControlFinishPreset[] => [
  {
    id: 'motorsport_carbon',
    label: 'GT Carbon & Billet',
    bezelPattern: 'carbon_twill',
    bezelHex: '#252a34',
    metalHex: '#c8d0dc',
    accentHex: accent1,
    gripHex: '#1f232b',
    ledHex: led1,
  },
  {
    id: 'machined_billet',
    label: 'Machined Billet Silver',
    bezelPattern: 'brushed_billet',
    bezelHex: '#b4bcc8',
    metalHex: '#dde3ec',
    accentHex: '#d97706',
    gripHex: '#2a2420',
    ledHex: '#f59e0b',
  },
  {
    id: 'tactical_obsidian',
    label: 'Tactical Matte Black',
    bezelPattern: 'matte_polymer',
    bezelHex: '#22262e',
    metalHex: '#6e7787',
    accentHex: '#dc2626',
    gripHex: '#191c22',
    ledHex: '#38bdf8',
  },
];

const VEHICLE_CONTROL_BLUEPRINTS: VehicleControlBlueprint[] = [
  // ======================== 1. SHIFTERS & STALKS (4) ========================
  {
    id: 'ctrl_shifter_hpattern',
    shortLabel: 'H-Pattern Shifter',
    name: '6-Speed Gated H-Pattern Manual Shifter',
    categoryKind: 'Shifter',
    description: 'CNC-machined gated chrome 6-speed + Reverse manual shift plate with articulated gimbal lever and weighted knob.',
    archetype: 'shifter_hpattern',
    seed: 15001,
    massKg: 2.8,
    finishes: STANDARD_FINISHES('#dc2626', '#f59e0b'),
  },
  {
    id: 'ctrl_shifter_sequential',
    shortLabel: 'Sequential Shifter',
    name: 'Rally Sequential Pull-Shifter Tower',
    categoryKind: 'Shifter',
    description: 'Tall motorsport billet sequential pull-shifter with twin CNC tower cheeks, damper cylinder, and reverse lockout collar.',
    archetype: 'shifter_sequential',
    seed: 15002,
    massKg: 3.1,
    finishes: STANDARD_FINISHES('#ef4444', '#38bdf8'),
  },
  {
    id: 'ctrl_shifter_auto_tbar',
    shortLabel: 'Auto T-Bar Shifter',
    name: 'Automatic T-Handle PRNDS Console Shifter',
    categoryKind: 'Shifter',
    description: 'Sculpted leather-and-chrome automatic T-handle shifter with thumb trigger detent and illuminated PRNDS gate bezel.',
    archetype: 'shifter_auto_tbar',
    seed: 15003,
    massKg: 2.5,
    finishes: STANDARD_FINISHES('#f59e0b', '#10b981'),
  },
  {
    id: 'ctrl_shifter_paddle_stalk',
    shortLabel: 'Paddle & Stalk Unit',
    name: 'Column Shift Paddles & Turn-Signal Stalk',
    categoryKind: 'Shifter',
    description: 'Twin F1 steering-column shift paddles paired with an articulated turn-signal stalk and central indicator ring.',
    archetype: 'shifter_paddle_stalk',
    seed: 15004,
    massKg: 1.9,
    finishes: STANDARD_FINISHES('#ef4444', '#10b981'),
  },

  // ======================== 2. SWITCHES (4) ========================
  {
    id: 'ctrl_switch_toggle_guarded',
    shortLabel: 'Guarded Toggle Switch',
    name: 'Fighter-Jet Guarded Missile Toggle Switch',
    categoryKind: 'Switch',
    description: 'Flip-up hinged red safety missile cover protecting a heavy chrome bat-handle toggle switch and armed LED jewel.',
    archetype: 'switch_toggle_guarded',
    seed: 15005,
    massKg: 0.65,
    finishes: STANDARD_FINISHES('#dc2626', '#ef4444'),
  },
  {
    id: 'ctrl_switch_rocker_bank',
    shortLabel: '4-Gang Rocker Bank',
    name: '4-Gang Illuminated Off-Road Rocker Switch Panel',
    categoryKind: 'Switch',
    description: 'Weatherproof 4-channel marine & off-road auxiliary rocker panel for Light Bar, Winch, Diff Lock, and Air Compressor.',
    archetype: 'switch_rocker_bank',
    seed: 15006,
    massKg: 0.95,
    finishes: STANDARD_FINISHES('#f59e0b', '#f59e0b'),
  },
  {
    id: 'ctrl_switch_ignition_key',
    shortLabel: 'Ignition Key Switch',
    name: 'Chrome Automotive Ignition Key Barrel',
    categoryKind: 'Switch',
    description: 'Machined 4-position OFF/ACC/ON/START ignition cylinder with physical automotive key and spring-return crank detent.',
    archetype: 'switch_ignition_key',
    seed: 15007,
    massKg: 0.72,
    finishes: STANDARD_FINISHES('#b91c1c', '#10b981'),
  },
  {
    id: 'ctrl_switch_kill_master',
    shortLabel: 'Battery Kill Switch',
    name: 'FIA Racing Battery Master Kill Switch',
    categoryKind: 'Switch',
    description: 'Heavy-duty motorsport 12V battery cutoff isolator with removable crimson T-handle key and live power status halo.',
    archetype: 'switch_kill_master',
    seed: 15008,
    massKg: 0.85,
    finishes: STANDARD_FINISHES('#dc2626', '#10b981'),
  },

  // ======================== 3. ROTARY KNOBS & DIALS (4) ========================
  {
    id: 'ctrl_knob_drive_mode',
    shortLabel: 'Drive-Mode Dial',
    name: 'Knurled Billet Drive-Mode Selector Knob',
    categoryKind: 'Knob',
    description: 'Diamond-knurled billet rotary selector with 270° detent ring and color-shifting LED halo (ECO / COMFORT / SPORT / TRACK / DRIFT).',
    archetype: 'knob_drive_mode',
    seed: 15009,
    massKg: 0.68,
    finishes: STANDARD_FINISHES('#f59e0b', '#f59e0b'),
  },
  {
    id: 'ctrl_knob_hvac_climate',
    shortLabel: 'HVAC Climate Dials',
    name: 'Dual-Zone HVAC Climate Rotary Cluster',
    categoryKind: 'Knob',
    description: 'Twin tactile knurled aluminum cabin temperature and fan-speed rotary dials framing a central OLED climate display.',
    archetype: 'knob_hvac_climate',
    seed: 15010,
    massKg: 0.92,
    finishes: STANDARD_FINISHES('#38bdf8', '#38bdf8'),
  },
  {
    id: 'ctrl_knob_4wd_transfer',
    shortLabel: '4WD Transfer Knob',
    name: '4×4 Off-Road Transfer Case & Diff Selector',
    categoryKind: 'Knob',
    description: 'Rugged serrated rubber-and-billet drivetrain knob cycling cleanly through 2H, 4H, 4L, and Rear Diff LOCK detents.',
    archetype: 'knob_4wd_transfer',
    seed: 15011,
    massKg: 0.78,
    finishes: STANDARD_FINISHES('#d97706', '#f59e0b'),
  },
  {
    id: 'ctrl_knob_headlight_dimmer',
    shortLabel: 'Headlight Dial',
    name: 'Rotary Headlight Selector & Dash Dimmer',
    categoryKind: 'Knob',
    description: 'Sculpted European-style blade rotary lighting switch (OFF / PARK / AUTO / LOW / FOG) paired with a knurled thumbwheel dimmer.',
    archetype: 'knob_headlight_dimmer',
    seed: 15012,
    massKg: 0.74,
    finishes: STANDARD_FINISHES('#10b981', '#10b981'),
  },

  // ======================== 4. COCKPIT BUTTONS (4) ========================
  {
    id: 'ctrl_btn_engine_start',
    shortLabel: 'Push-to-Start Button',
    name: 'Illuminated Push-to-Start Engine Button',
    categoryKind: 'Button',
    description: 'Beveled machined-aluminum engine start/stop push button with backlit crimson cap, tactile press travel, and status ring.',
    archetype: 'btn_engine_start',
    seed: 15013,
    massKg: 0.58,
    finishes: STANDARD_FINISHES('#dc2626', '#10b981'),
  },
  {
    id: 'ctrl_btn_hazard_flasher',
    shortLabel: 'Hazard Warning Button',
    name: 'Triangular Dashboard Hazard Flasher Button',
    categoryKind: 'Button',
    description: 'Latching glossy crimson dashboard hazard warning switch with raised backlit warning triangle and live flasher relay.',
    archetype: 'btn_hazard_flasher',
    seed: 15014,
    massKg: 0.55,
    finishes: STANDARD_FINISHES('#b91c1c', '#ef4444'),
  },
  {
    id: 'ctrl_btn_estop_mushroom',
    shortLabel: 'E-Stop Mushroom Button',
    name: 'Heavy-Rig Twist-Reset Mushroom E-Stop',
    categoryKind: 'Button',
    description: 'High-visibility yellow industrial safety shroud with latching red slam mushroom cap and twist-to-release lock mechanism.',
    archetype: 'btn_estop_mushroom',
    seed: 15015,
    massKg: 0.95,
    finishes: STANDARD_FINISHES('#dc2626', '#ef4444'),
  },
  {
    id: 'ctrl_btn_steering_pod',
    shortLabel: 'GT3 Button Pod',
    name: 'GT3 Motorsport Steering Wheel Button Pod',
    categoryKind: 'Button',
    description: 'Carbon fiber racing pod housing 4 guarded backlit micro-switches (PIT, DRS, RADIO, BOOST) and a central thumb encoder.',
    archetype: 'btn_steering_pod',
    seed: 15016,
    massKg: 0.64,
    finishes: STANDARD_FINISHES('#38bdf8', '#38bdf8'),
  },
];

function createVehicleControlDefinition(bp: VehicleControlBlueprint): CustomParametricAssetDefinition {
  const maxFinishIdx = Math.max(0, bp.finishes.length - 1);
  const presets = bp.finishes.map((fin, idx) => ({
    id: `${bp.id}_${fin.id}`,
    label: fin.label,
    recipe: makeCustomRecipe({
      customAssetId: bp.id,
      presetId: `${bp.id}_${fin.id}`,
      name: `${bp.shortLabel} (${fin.label})`,
      seed: bp.seed + idx * 17,
      geometryParams: {
        finishVariant: idx,
        sizeScale: 1.0,
      },
      baseColor: fin.bezelHex,
      accentColor: fin.accentHex,
      roughness: 0.32,
      metalness: 0.72,
      clearcoat: 0.35,
      colliderStrategy: 'convex_hull',
      massKg: bp.massKg,
      foleyProfile: 'metal_clang',
      vrmAnchors: [
        {
          id: `${bp.id}_hand_grip_r`,
          role: 'hand_grip_r',
          position: [0, 0.14, 0],
          rotationEuler: [0, 0, -Math.PI * 0.35],
        },
      ],
    }),
  }));

  return {
    id: bp.id,
    shortLabel: bp.shortLabel,
    name: bp.name,
    category: 'Vehicle Controls',
    description: `${bp.categoryKind} — ${bp.description}`,
    sliders: [
      { key: 'finishVariant', label: 'Hardware Finish', min: 0, max: maxFinishIdx, step: 1 },
      { key: 'sizeScale', label: 'Module Scale', min: 0.75, max: 1.4, step: 0.05, unit: '×' },
    ],
    presets,
    generate(recipe) {
      const g = recipe.geometryParams;
      const finIdx = Math.max(0, Math.min(maxFinishIdx, Math.round(g.finishVariant ?? 0)));
      const fin = bp.finishes[finIdx] ?? bp.finishes[0];
      const sizeScale = THREE.MathUtils.clamp(g.sizeScale ?? 1.0, 0.75, 1.4);

      const sim = new VehicleControlSim({
        archetype: bp.archetype,
        controlName: bp.shortLabel,
        category: bp.categoryKind,
      });

      const built = buildProceduralVehicleControl({
        archetype: bp.archetype,
        seed: recipe.seed,
        bezelPattern: fin.bezelPattern,
        bezelHex: fin.bezelHex,
        metalHex: fin.metalHex,
        accentHex: fin.accentHex,
        gripHex: fin.gripHex,
        ledHex: fin.ledHex,
        sizeScale,
      });

      // Initialize mechanical pose immediately on frame 0
      built.syncPose(sim, 0, 0);

      const applyExplode = (explodeM: number) => {
        built.actuatorTier.position.y = explodeM * 0.28;
        built.trimTier.position.y = explodeM * 0.12;
      };
      applyExplode(recipe.constructionTiers.explodeM);

      let animSettleTimer = 0;
      const dispatchControlCommand = (rawAction: string, explicitPayload?: string) => {
        let act = rawAction;
        let pay = explicitPayload;
        if (rawAction.includes(':') && pay === undefined) {
          const [head, tail] = rawAction.split(':');
          act = head;
          pay = tail;
        }
        const msg = sim.trigger(act, pay);
        animSettleTimer = 0.6;
        built.root.userData.isAnimating = true;
        built.syncPose(sim, 0.08, 0);
        return { toast: msg };
      };

      return {
        root: built.root,
        vrmAnchors: built.vrmAnchors,
        needsContinuousLoop: true,
        interactiveBridge: {
          getState: () => sim.getSnapshot(),
          dispatchAction: (action, payload) => {
            if (action.startsWith('ctrl_')) {
              return dispatchControlCommand(action.slice(5), payload);
            }
            return dispatchControlCommand(action, payload);
          },
          handlePointerHit: (hit) => {
            const act = hit.object.userData?.controlAction as string | undefined;
            const pay = hit.object.userData?.controlPayload as string | undefined;
            if (!act) {
              const res = dispatchControlCommand('primary_click');
              return { handled: true, toast: res.toast };
            }
            const res = dispatchControlCommand(act, pay);
            return { handled: true, toast: res.toast };
          },
        },
        update: (dt, elapsed, explodeM) => {
          sim.step(dt);
          if (animSettleTimer > 0) animSettleTimer = Math.max(0, animSettleTimer - dt);
          built.syncPose(sim, dt, elapsed);
          applyExplode(explodeM);
          built.root.userData.isAnimating = animSettleTimer > 0 || sim.pulseTimer > 0;
        },
        dispose: () => built.disposables.forEach((d) => d.dispose()),
      };
    },
    generateThreeModuleBody(recipe) {
      const s = THREE.MathUtils.clamp(recipe.geometryParams.sizeScale ?? 1.0, 0.75, 1.4);
      return `
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(${(0.22 * s).toFixed(3)}, ${(0.044 * s).toFixed(3)}, ${(0.22 * s).toFixed(3)}), primaryMat);
  bezel.position.y = ${(0.022 * s).toFixed(3)};
  const actuator = new THREE.Mesh(new THREE.CylinderGeometry(${(0.036 * s).toFixed(3)}, ${(0.042 * s).toFixed(3)}, ${(0.12 * s).toFixed(3)}, 20), secondaryMat);
  actuator.position.y = ${(0.095 * s).toFixed(3)};
  const cap = new THREE.Mesh(new THREE.SphereGeometry(${(0.036 * s).toFixed(3)}, 16, 12), accentMat);
  cap.position.y = ${(0.16 * s).toFixed(3)};
  root.add(bezel, actuator, cap);`;
    },
  };
}

export const VEHICLE_CONTROL_CUSTOM_ASSETS: CustomParametricAssetDefinition[] =
  VEHICLE_CONTROL_BLUEPRINTS.map(createVehicleControlDefinition);

export const VEHICLE_CONTROL_ASSET_IDS: readonly string[] = VEHICLE_CONTROL_BLUEPRINTS.map((b) => b.id);
