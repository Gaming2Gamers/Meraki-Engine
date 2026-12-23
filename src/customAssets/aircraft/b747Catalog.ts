import * as THREE from 'three';
import { AssetInteractiveOverlayState } from '../../families/types';
import { VrmAnchor } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import { buildBoeing747 } from './b747Builder';
import {
  B747_CAMERA_VIEWS,
  B747_LIVERIES,
  B747_REAL_M,
  B747LiveryId,
  B747ShellMode,
  B747VariantId,
  computeB747Telemetry,
  createInitialB747OpsState,
} from './b747Math';

const LIVERY_IDS: B747LiveryId[] = ['classic_pearl', 'boeing_house', 'obsidian_freighter', 'vc25_royal'];
const VARIANT_IDS: B747VariantId[] = ['747_400', '747_8', '747_200'];
const VARIANT_LABELS: Record<B747VariantId, string> = {
  '747_400': '747-400',
  '747_8': '747-8I',
  '747_200': '747-200',
};
const SHELL_MODES: B747ShellMode[] = ['solid', 'xray', 'cutaway'];

const S18 = 18;
const B747_VRM_ANCHORS: VrmAnchor[] = [
  // Flight Deck (~8.64m above tarmac in upper-deck hump)
  {
    id: 'pilot_seat_l',
    role: 'sit_bone',
    position: [-0.048 * S18, 0.48 * S18, 1.325 * S18],
    rotationEuler: [0, 0, 0],
    occupant: 'rider',
  },
  {
    id: 'copilot_seat_r',
    role: 'passenger_sit_bone',
    position: [0.048 * S18, 0.48 * S18, 1.325 * S18],
    rotationEuler: [0, 0, 0],
    occupant: 'pillion',
  },
  {
    id: 'yoke_l',
    role: 'hand_grip_l',
    position: [-0.048 * S18, 0.495 * S18, 1.38 * S18],
    rotationEuler: [0, 0, 0],
  },
  {
    id: 'yoke_r',
    role: 'hand_grip_r',
    position: [0.048 * S18, 0.495 * S18, 1.38 * S18],
    rotationEuler: [0, 0, 0],
  },
  {
    id: 'rudder_l',
    role: 'foot_rest_l',
    position: [-0.052 * S18, 0.452 * S18, 1.40 * S18],
    rotationEuler: [0, 0, 0],
  },
  {
    id: 'rudder_r',
    role: 'foot_rest_r',
    position: [0.052 * S18, 0.452 * S18, 1.40 * S18],
    rotationEuler: [0, 0, 0],
  },
  {
    id: 'flight_look',
    role: 'look_target',
    position: [0, 0.50 * S18, 2.2 * S18],
    rotationEuler: [0, 0, 0],
  },
  // Upper-Deck Business Club Lounge (~8.37m high)
  {
    id: 'upper_deck_1a',
    role: 'passenger_sit_bone',
    position: [-0.078 * S18, 0.465 * S18, 0.94 * S18],
    rotationEuler: [0, 0, 0],
    occupant: 'pillion',
  },
  {
    id: 'upper_deck_1k',
    role: 'passenger_sit_bone',
    position: [0.078 * S18, 0.465 * S18, 0.94 * S18],
    rotationEuler: [0, 0, 0],
    occupant: 'pillion',
  },
  // Main-Deck First Class & Economy Seats (~5.76m high)
  {
    id: 'main_deck_first_1a',
    role: 'passenger_sit_bone',
    position: [-0.085 * S18, 0.32 * S18, 0.96 * S18],
    rotationEuler: [0, 0, 0],
    occupant: 'pillion',
  },
  {
    id: 'main_deck_window_22k',
    role: 'passenger_sit_bone',
    position: [0.118 * S18, 0.32 * S18, -0.28 * S18],
    rotationEuler: [0, 0, 0],
    occupant: 'pillion',
  },
  // Door L1 Boarding Threshold Socket
  {
    id: 'boarding_door_l1',
    role: 'strap_mount',
    position: [-0.195 * S18, 0.30 * S18, 1.35 * S18],
    rotationEuler: [0, -Math.PI * 0.5, 0],
  },
];

function makeB747Preset(
  id: string,
  label: string,
  name: string,
  seed: number,
  liveryIdx: number,
  variantIdx: number,
  gearDeploy: number,
  flapsDeg: number,
  throttlePct: number,
) {
  const livery = B747_LIVERIES[liveryIdx] ?? B747_LIVERIES[0]!;
  return {
    id,
    label,
    recipe: makeCustomRecipe({
      customAssetId: 'aircraft_boeing_747',
      presetId: id,
      name,
      seed,
      geometryParams: {
        liveryIdx,
        variantIdx,
        gearDeploy,
        flapsDeg,
        throttlePct,
        shellModeIdx: 0,
      },
      materialPreset: 'brushed_metal',
      baseColor: livery.upperHex,
      accentColor: livery.stripePrimaryHex,
      roughness: livery.roughness,
      metalness: livery.metalness,
      colliderStrategy: 'convex_hull',
      massKg: 396890,
      foleyProfile: 'metal_clang',
      baseFreqHz: 95,
      vrmAnchors: B747_VRM_ANCHORS,
    }),
  };
}

export const BOEING_747_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'aircraft_boeing_747',
  shortLabel: 'Boeing 747-400 Jumbo Jet',
  name: 'Boeing 747-400 Quad-Jet Airliner ("Queen of the Skies" · 1:1 Scale)',
  category: 'Aerospace & Aviation',
  description:
    'True 1:1 real-world meter scale Boeing 747-400 (70.7m long × 64.4m wingspan × 19.4m tall) with live Flight Deck & Cabin Ops HUD, openable L1/L2/Upper-Deck/Cargo plug doors revealing real cutout cabin interiors, spiral staircase, 6-screen glass cockpit (PFD/ND/EICAS), dual yokes, 4-engine throttle quadrant, overhead luggage bins, galleys, lavatories, 200+ detailed multi-part passenger seats, translating thrust reversers, spoilers, 18-wheel gear, and X-Ray/Cutaway shell modes. [boeing 747 jumbo jet airliner plane aircraft queen of the skies turbofan aviation 1:1 full scale interior doors cockpit]',
  sliders: [
    {
      key: 'liveryIdx',
      label: 'Livery',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Classic' },
        { value: 1, label: 'House' },
        { value: 2, label: 'Cargo F' },
        { value: 3, label: 'Royal' },
      ],
    },
    {
      key: 'variantIdx',
      label: 'Variant',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: '747-400' },
        { value: 1, label: '747-8' },
        { value: 2, label: '747-200' },
      ],
    },
    {
      key: 'shellModeIdx',
      label: 'Fuselage Shell',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Solid' },
        { value: 1, label: 'X-Ray' },
        { value: 2, label: 'Interior' },
      ],
    },
    { key: 'gearDeploy', label: 'Landing Gear (0=Up / 1=Down)', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'flapsDeg', label: 'Trailing-Edge Flaps', min: 0, max: 30, step: 1, unit: '°' },
    { key: 'throttlePct', label: 'N1 Fan Thrust (%)', min: 0, max: 100, step: 5, unit: '%' },
  ],
  presets: [
    makeB747Preset('b747_classic', 'Classic 747-400', 'Boeing 747-400 (Classic Pearl)', 74701, 0, 0, 1.0, 10, 38),
    makeB747Preset('b747_house', 'Factory House', 'Boeing 747-400 (House Prototype)', 74702, 1, 0, 1.0, 5, 45),
    makeB747Preset('b747_freighter', '747-400F Cargo', 'Boeing 747-400F Freighter', 74703, 2, 0, 1.0, 15, 55),
    makeB747Preset('b747_dash8_royal', '747-8 Royal', 'Boeing 747-8 (Royal State)', 74704, 3, 1, 1.0, 0, 62),
  ],
  generate(recipe) {
    const lIdx = Math.max(0, Math.min(3, Math.round(recipe.geometryParams.liveryIdx ?? 0)));
    const vIdx = Math.max(0, Math.min(2, Math.round(recipe.geometryParams.variantIdx ?? 0)));
    const sIdx = Math.max(0, Math.min(2, Math.round(recipe.geometryParams.shellModeIdx ?? 0)));
    const gearDeploy = Math.max(0, Math.min(1, recipe.geometryParams.gearDeploy ?? 1.0));
    const flapsDeg = Math.max(0, Math.min(30, recipe.geometryParams.flapsDeg ?? 10));
    const throttlePct = Math.max(0, Math.min(100, recipe.geometryParams.throttlePct ?? 38));

    const livery = B747_LIVERIES[lIdx]!;
    const variant = VARIANT_IDS[vIdx]!;

    const ops = createInitialB747OpsState({
      variant,
      gearDeploy,
      flapsDeg,
      throttlePct,
      shellMode: SHELL_MODES[sIdx]!,
    });

    const built = buildBoeing747({
      liveryId: LIVERY_IDS[lIdx]!,
      variant,
      gearDeploy,
      flapsDeg,
      throttlePct,
      cabinGlow: 0.9,
    });
    built.root.userData.isAnimating = true;

    const getOverlayState = (): AssetInteractiveOverlayState => {
      const tel = computeB747Telemetry(variant, ops.throttlePct, livery.isCargo, ops.reversersDeployed);
      return {
        kind: 'aircraft_ops',
        aircraftName: `Boeing ${VARIANT_LABELS[variant]}`,
        variantLabel: VARIANT_LABELS[variant],
        liveryLabel: livery.label,
        registration: livery.registration,
        gearDown: ops.targetGearDeploy01 >= 0.5,
        gearDeploy01: ops.gearDeploy01,
        flapsDeg: Math.round(ops.targetFlapsDeg),
        spoilersDeployed: ops.spoilersDeployed,
        reversersDeployed: ops.reversersDeployed,
        throttlePct: Math.round(ops.throttlePct),
        doorL1Open: ops.doorL1Open,
        doorL2Open: ops.doorL2Open,
        doorUpperOpen: ops.doorUpperOpen,
        cargoOpen: ops.cargoOpen,
        cabinLightsOn: ops.cabinLightsOn,
        navLightsOn: ops.navLightsOn,
        shellMode: ops.shellMode,
        isCargo: livery.isCargo,
        n1Pct: tel.n1Pct,
        egtC: tel.egtC,
        thrustKn: tel.thrustKn,
        cruiseMach: tel.cruiseMach,
        seatCount: tel.seatCount,
        maxRangeKm: B747_REAL_M.maxRangeKm,
        activeView: ops.activeView,
        lastEvent: ops.lastEvent,
      };
    };

    const dispatchAction = (action: string, payload?: string) => {
      if (action === 'b747_toggle_door_l1') {
        ops.doorL1Open = !ops.doorL1Open;
        ops.lastEvent = ops.doorL1Open ? 'Main Deck Door L1 OPEN' : 'Main Deck Door L1 CLOSED';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_toggle_door_l2') {
        ops.doorL2Open = !ops.doorL2Open;
        ops.lastEvent = ops.doorL2Open ? 'Main Deck Door L2 OPEN' : 'Main Deck Door L2 CLOSED';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_toggle_door_upper') {
        ops.doorUpperOpen = !ops.doorUpperOpen;
        ops.lastEvent = ops.doorUpperOpen ? 'Upper-Deck Lounge Door OPEN' : 'Upper-Deck Door CLOSED';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_toggle_cargo') {
        ops.cargoOpen = !ops.cargoOpen;
        ops.lastEvent = ops.cargoOpen ? 'Forward Cargo Bay Door OPEN' : 'Cargo Bay Door CLOSED';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_toggle_all_doors') {
        const nextOpen = !(ops.doorL1Open && ops.doorL2Open && ops.doorUpperOpen && ops.cargoOpen);
        ops.doorL1Open = nextOpen;
        ops.doorL2Open = nextOpen;
        ops.doorUpperOpen = nextOpen;
        ops.cargoOpen = nextOpen;
        ops.lastEvent = nextOpen ? 'All cabin & cargo doors OPEN' : 'All doors ARMED & CLOSED';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_toggle_gear') {
        ops.targetGearDeploy01 = ops.targetGearDeploy01 >= 0.5 ? 0 : 1;
        ops.lastEvent = ops.targetGearDeploy01 >= 0.5 ? 'Landing gear EXTENDED (18 wheels)' : 'Landing gear RETRACTED';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_set_flaps' && payload !== undefined) {
        const deg = Math.max(0, Math.min(30, Number(payload) || 0));
        ops.targetFlapsDeg = deg;
        ops.lastEvent = `Trailing-edge flaps set to ${deg}°`;
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_toggle_spoilers') {
        ops.spoilersDeployed = !ops.spoilersDeployed;
        ops.lastEvent = ops.spoilersDeployed ? 'Wing speedbrake spoilers DEPLOYED' : 'Spoilers STOWED';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_toggle_reversers') {
        ops.reversersDeployed = !ops.reversersDeployed;
        ops.lastEvent = ops.reversersDeployed ? 'Thrust reverser sleeves OPEN' : 'Thrust reversers STOWED';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_set_throttle' && payload !== undefined) {
        const pct = Math.max(0, Math.min(100, Number(payload) || 0));
        ops.throttlePct = pct;
        ops.lastEvent = `4× N1 thrust levers at ${Math.round(pct)}%`;
        return undefined;
      }
      if (action === 'b747_toggle_cabin_lights') {
        ops.cabinLightsOn = !ops.cabinLightsOn;
        ops.lastEvent = ops.cabinLightsOn ? 'Cabin mood lights & PFD displays ON' : 'Cabin lights dimmed';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_toggle_nav_lights') {
        ops.navLightsOn = !ops.navLightsOn;
        ops.lastEvent = ops.navLightsOn ? 'Strobes & anti-collision beacon ON' : 'Exterior lights OFF';
        return { toast: ops.lastEvent };
      }
      if (action === 'b747_set_shell' && payload) {
        if (payload === 'solid' || payload === 'xray' || payload === 'cutaway') {
          ops.shellMode = payload;
          ops.lastEvent =
            payload === 'solid'
              ? 'Fuselage skin SOLID'
              : payload === 'xray'
                ? 'Fuselage skin X-RAY (see full interior)'
                : 'Fuselage hidden · Full interior view';
          return { toast: ops.lastEvent };
        }
      }
      if (action.startsWith('b747_view_')) {
        const id = action.replace('b747_view_', '');
        const found = B747_CAMERA_VIEWS.find((v) => v.id === id);
        if (found) {
          ops.activeView = found.id;
          ops.lastEvent = `Camera: ${found.label}`;
          return { toast: ops.lastEvent };
        }
      }
      return undefined;
    };

    return {
      root: built.root,
      vrmAnchors: B747_VRM_ANCHORS,
      needsContinuousLoop: true,
      interactiveBridge: {
        getState: getOverlayState,
        dispatchAction,
      },
      update: (dt, elapsed, explodeM) => {
        const safeDt = Math.min(0.05, Math.max(dt, 0.016));
        ops.gearDeploy01 = THREE.MathUtils.damp(ops.gearDeploy01, ops.targetGearDeploy01, 4.5, safeDt);
        ops.flapsDeg = THREE.MathUtils.damp(ops.flapsDeg, ops.targetFlapsDeg, 5.0, safeDt);
        built.applyExplode(explodeM);
        built.updateMotion(safeDt, elapsed, {
          throttle01: ops.throttlePct / 100,
          gearDeploy01: ops.gearDeploy01,
          flapsDeg: ops.flapsDeg,
          spoilersDeployed: ops.spoilersDeployed,
          reversersDeployed: ops.reversersDeployed,
          doorL1Open: ops.doorL1Open,
          doorL2Open: ops.doorL2Open,
          doorUpperOpen: ops.doorUpperOpen,
          cargoOpen: ops.cargoOpen,
          cabinLightsOn: ops.cabinLightsOn,
          navLightsOn: ops.navLightsOn,
          shellMode: ops.shellMode,
        });
        built.root.userData.isAnimating = true;
      },
      dispose: () => {
        built.disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody() {
    return `
export function createAsset(seed = 74701) {
  const root = new THREE.Group();
  root.name = 'boeing_747_' + seed;
  const fuseMat = new THREE.MeshStandardMaterial({ color: '#f2f4f7', metalness: 0.14, roughness: 0.28 });
  const wingMat = new THREE.MeshStandardMaterial({ color: '#cfd6de', metalness: 0.34, roughness: 0.32 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 3.8, 24).rotateX(Math.PI / 2), fuseMat);
  body.position.y = 0.32;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(3.58, 0.06, 0.56), wingMat);
  wing.position.set(0, 0.22, 0.15);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.52), wingMat);
  fin.position.set(0, 0.68, -1.52);
  root.add(body, wing, fin);
  return { root, update: (dt) => { root.rotation.y += dt * 0.05; } };
}`;
  },
};
