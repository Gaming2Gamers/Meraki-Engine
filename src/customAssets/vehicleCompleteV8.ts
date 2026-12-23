import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import {
  createHeavyEquipmentTextures,
  extrudeSideProfileYZ,
  makeBoltedFlangeRingGeo,
  makeChamferedBoxGeo,
  makeHydraulicHoseGeo,
  solveAckermannAngles,
} from './heavyEquipmentMath';
import { computeVehicleHardpoints } from './vehicleHardpoints';

const _UP = new THREE.Vector3(0, 1, 0);

function makeTubeStrutGeo(p1: THREE.Vector3, p2: THREE.Vector3, radius: number, segs = 10): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = Math.max(0.01, dir.length());
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const geo = new THREE.CylinderGeometry(radius, radius, len, segs);
  const q = new THREE.Quaternion().setFromUnitVectors(_UP, dir.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

function makeCoilSpringGeo(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  coilR: number,
  wireR: number,
  turns = 7,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = Math.max(0.08, dir.length());
  const pts: THREE.Vector3[] = [];
  const steps = turns * 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * coilR, (t - 0.5) * len, Math.sin(a) * coilR));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, steps, wireR, 6, false);
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(_UP, dir.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

/**
 * Builds an off-road beadlock tire + 6-spoke alloy rim + cross-drilled brake rotor assembly
 * merged into 3 clean geometries (tireMat, alloyMat, accentMat) for crisp detail at minimal draw calls.
 * Local +X faces outward from the vehicle centerline; caller mirrors left/right via rotation.y = PI (det = +1).
 */
function buildOffroadWheelParts(
  outerR: number,
  width: number,
): {
  tireGeo: THREE.BufferGeometry;
  rimRotorGeo: THREE.BufferGeometry;
  accentGeo: THREE.BufferGeometry;
} {
  const carcassR = outerR * 0.935;
  const rimR = outerR * 0.57;
  const halfW = width * 0.48;

  const tireParts: THREE.BufferGeometry[] = [];
  const rimParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  // 1. Bulged Off-Road Carcass (Lathe rotated onto X axle)
  const prof = [
    new THREE.Vector2(rimR * 0.96, -halfW * 0.84),
    new THREE.Vector2(rimR + (carcassR - rimR) * 0.52, -halfW * 1.03),
    new THREE.Vector2(carcassR * 0.985, -halfW * 0.92),
    new THREE.Vector2(carcassR, -halfW * 0.52),
    new THREE.Vector2(carcassR * 1.006, 0),
    new THREE.Vector2(carcassR, halfW * 0.52),
    new THREE.Vector2(carcassR * 0.985, halfW * 0.92),
    new THREE.Vector2(rimR + (carcassR - rimR) * 0.52, halfW * 1.03),
    new THREE.Vector2(rimR * 0.96, halfW * 0.84),
  ];
  const carcass = new THREE.LatheGeometry(prof, 24);
  carcass.rotateZ(-Math.PI / 2);
  tireParts.push(carcass);

  // Staggered mud-terrain shoulder lugs + center chevron blocks
  const lugCount = 18;
  const lugH = outerR - carcassR + 0.012;
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const aStag = ((i + 0.5) / lugCount) * Math.PI * 2;

    for (const sgn of [-1, 1]) {
      const shoulder = new THREE.BoxGeometry(width * 0.27, lugH, outerR * 0.145);
      shoulder.rotateY(sgn * 0.36);
      shoulder.translate(sgn * width * 0.32, carcassR + lugH * 0.34, 0);
      shoulder.rotateX(sgn > 0 ? a : aStag);
      tireParts.push(shoulder);
    }

    const centerLug = new THREE.BoxGeometry(width * 0.24, lugH * 0.92, outerR * 0.12);
    centerLug.rotateY((i % 2 === 0 ? 1 : -1) * 0.24);
    centerLug.translate(0, carcassR + lugH * 0.32, 0);
    centerLug.rotateX(a);
    tireParts.push(centerLug);
  }

  // 2. Deep-Dish Alloy Barrel + 6 Split-Spokes + Slotted Brake Rotor on Inner Side
  const barrel = new THREE.CylinderGeometry(rimR, rimR, width * 0.82, 24, 1, true);
  barrel.rotateZ(Math.PI / 2);
  rimParts.push(barrel);

  const innerLip = new THREE.TorusGeometry(rimR, outerR * 0.024, 8, 24);
  innerLip.rotateY(Math.PI / 2);
  innerLip.translate(-width * 0.39, 0, 0);
  rimParts.push(innerLip);

  const hubBarrel = new THREE.CylinderGeometry(rimR * 0.34, rimR * 0.38, width * 0.42, 16);
  hubBarrel.rotateZ(Math.PI / 2);
  hubBarrel.translate(width * 0.05, 0, 0);
  rimParts.push(hubBarrel);

  // 6 concave chamfered forged spokes
  for (let s = 0; s < 6; s++) {
    const sa = (s / 6) * Math.PI * 2;
    const spoke = makeChamferedBoxGeo(width * 0.14, rimR * 0.68, outerR * 0.088, 0.010, 1);
    spoke.rotateZ(-0.18);
    spoke.translate(width * 0.22, rimR * 0.60, 0);
    spoke.rotateX(sa);
    rimParts.push(spoke);
  }

  // 6 lug nuts
  const lugs = makeBoltedFlangeRingGeo(rimR * 0.24, 6, outerR * 0.022, width * 0.12, 'x');
  lugs.translate(width * 0.25, 0, 0);
  rimParts.push(lugs);

  // Ventilated brake rotor disc mounted inboard (-X)
  const rotorR = rimR * 0.78;
  const rotorDisc = new THREE.CylinderGeometry(rotorR, rotorR, 0.032, 22);
  rotorDisc.rotateZ(Math.PI / 2);
  rotorDisc.translate(-width * 0.18, 0, 0);
  rimParts.push(rotorDisc);

  // 3. Anodized Beadlock Trim Ring + 12 Beadlock Bolts + Rotor Hat + Center Cap
  const beadRing = new THREE.TorusGeometry(rimR * 0.97, outerR * 0.026, 8, 24);
  beadRing.rotateY(Math.PI / 2);
  beadRing.translate(width * 0.40, 0, 0);
  accentParts.push(beadRing);

  const beadBolts = makeBoltedFlangeRingGeo(rimR * 0.94, 12, outerR * 0.012, 0.028, 'x');
  beadBolts.translate(width * 0.42, 0, 0);
  accentParts.push(beadBolts);

  const centerCap = new THREE.CylinderGeometry(rimR * 0.15, rimR * 0.17, 0.06, 14);
  centerCap.rotateZ(Math.PI / 2);
  centerCap.translate(width * 0.28, 0, 0);
  accentParts.push(centerCap);

  const rotorHat = new THREE.CylinderGeometry(rotorR * 0.56, rotorR * 0.58, 0.062, 16);
  rotorHat.rotateZ(Math.PI / 2);
  rotorHat.translate(-width * 0.16, 0, 0);
  accentParts.push(rotorHat);

  return {
    tireGeo: mergeStaticGeometries(tireParts),
    rimRotorGeo: mergeStaticGeometries(rimParts),
    accentGeo: mergeStaticGeometries(accentParts),
  };
}

export const VEHICLE_COMPLETE_V8_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'vehicle_complete_v8',
  shortLabel: 'Off-Road Vehicle Rig',
  name: 'Complete Assembled Off-Road Vehicle Rig (Spaceframe, V8/Turbo Bay, Cockpit & Overland Armor)',
  category: 'Complete Vehicles',
  isMainAssembly: true,
  description:
    'The complete assembled procedural vehicle combining every automotive sub-system into one unified 1:1-meter off-road rig: DOM tubular spaceframe, armored belly pan & rock sliders, double-wishbone coilover suspension, Ackermann front steering, 4 beadlock wheels with slotted brake rotors & calipers, Solid/Ghost X-Ray bodywork revealing the crate V8/Twin-Turbo/EV powertrain + radiator fans + swept headers, dual racing bucket seats & race dash, stinger winch bumper, and overland roof rack or GT aero wing.',
  sliders: [
    {
      key: 'bodyStyle',
      label: 'Body Shell',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Full Body' },
        { value: 1, label: 'Baja Cut' },
        { value: 2, label: 'Cage Only' },
      ],
    },
    {
      key: 'bodyView',
      label: 'Body X-Ray',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Solid' },
        { value: 1, label: 'Ghost' },
      ],
    },
    {
      key: 'engineTop',
      label: 'Powertrain',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Blower V8' },
        { value: 1, label: 'TwinTurbo' },
        { value: 2, label: 'EV Dual' },
      ],
    },
    {
      key: 'overlandKit',
      label: 'Aero / Rack',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Trail Rack' },
        { value: 1, label: 'Aero Wing' },
        { value: 2, label: 'Clean' },
      ],
    },
    {
      key: 'livery',
      label: 'Body Paint',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Black' },
        { value: 1, label: 'Sand' },
        { value: 2, label: 'Crimson' },
        { value: 3, label: 'Slate' },
      ],
    },
    { key: 'wheelbase', label: 'Wheelbase', min: 2.48, max: 2.86, step: 0.04, unit: 'm' },
    { key: 'rideHeight', label: 'Ride Height', min: 0.28, max: 0.44, step: 0.02, unit: 'm' },
    { key: 'steerDeg', label: 'Front Steer', min: -30, max: 30, step: 2, unit: '°' },
  ],
  presets: [
    {
      id: 'elysium_baja_rig',
      label: 'V8 Trail Rig',
      recipe: {
        version: '1.0.0',
        name: 'Off-Road Vehicle Rig — ELYSIUM V8 Overland Trail Spec',
        seed: 8801,
        family: 'custom_asset',
        customAssetId: 'vehicle_complete_v8',
        presetId: 'elysium_baja_rig',
        geometryParams: {
          bodyStyle: 0,
          bodyView: 0,
          engineTop: 0,
          overlandKit: 0,
          livery: 1,
          wheelbase: 2.68,
          rideHeight: 0.34,
          steerDeg: 14,
        },
        constructionTiers: { explodeM: 0, wallThicknessM: 0.012, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#c7a471',
          accentColor: '#d97706',
          roughness: 0.34,
          metalness: 0.65,
          clearcoat: 0.68,
          normalStrength: 0.38,
          wear: 0.14,
          emissiveIntensity: 1.2,
          patternScale: 2.6,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 1840, friction: 0.85, restitution: 0.06, windStrength: 0, damping: 0.36 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 156, resonance: 0.64, decaySec: 0.52 },
        vrmAnchors: [
          { id: 'driver_seat', role: 'sit_bone', occupant: 'driver', position: [-0.36, 0.58, -0.22], rotationEuler: [0, 0, 0] },
          { id: 'wheel_grip_l', role: 'hand_grip_l', occupant: 'driver', position: [-0.52, 0.98, 0.16], rotationEuler: [0, 0, 0] },
          { id: 'wheel_grip_r', role: 'hand_grip_r', occupant: 'driver', position: [-0.20, 0.98, 0.16], rotationEuler: [0, 0, 0] },
          { id: 'driver_foot_l', role: 'foot_rest_l', occupant: 'driver', position: [-0.46, 0.42, 0.34], rotationEuler: [0, 0, 0] },
          { id: 'driver_foot_r', role: 'foot_rest_r', occupant: 'driver', position: [-0.26, 0.42, 0.34], rotationEuler: [0, 0, 0] },
          { id: 'passenger_front_seat', role: 'passenger_sit_bone', occupant: 'passenger_1', position: [0.36, 0.58, -0.22], rotationEuler: [0, 0, 0] },
          { id: 'passenger_front_grab', role: 'hand_grip_r', occupant: 'passenger_1', position: [0.50, 0.96, 0.22], rotationEuler: [0, 0, 0] },
          { id: 'passenger_rear_l', role: 'passenger_sit_bone', occupant: 'passenger_2', position: [-0.34, 0.62, -0.88], rotationEuler: [0, 0, 0] },
          { id: 'passenger_rear_r', role: 'passenger_sit_bone', occupant: 'passenger_3', position: [0.34, 0.62, -0.88], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'xray_twin_turbo_spec',
      label: 'Twin-Turbo X-Ray',
      recipe: {
        version: '1.0.0',
        name: 'Off-Road Vehicle Rig — Twin-Turbo X-Ray Engineering Cutaway',
        seed: 8802,
        family: 'custom_asset',
        customAssetId: 'vehicle_complete_v8',
        presetId: 'xray_twin_turbo_spec',
        geometryParams: {
          bodyStyle: 0,
          bodyView: 1,
          engineTop: 1,
          overlandKit: 1,
          livery: 2,
          wheelbase: 2.68,
          rideHeight: 0.32,
          steerDeg: -18,
        },
        constructionTiers: { explodeM: 0, wallThicknessM: 0.012, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#b02226',
          accentColor: '#f59e0b',
          roughness: 0.28,
          metalness: 0.72,
          clearcoat: 0.85,
          normalStrength: 0.35,
          wear: 0.08,
          emissiveIntensity: 1.35,
          patternScale: 2.8,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 1760, friction: 0.85, restitution: 0.06, windStrength: 0, damping: 0.36 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 164, resonance: 0.68, decaySec: 0.48 },
        vrmAnchors: [
          { id: 'driver_seat', role: 'sit_bone', occupant: 'driver', position: [-0.36, 0.56, -0.22], rotationEuler: [0, 0, 0] },
          { id: 'wheel_grip_l', role: 'hand_grip_l', occupant: 'driver', position: [-0.52, 0.96, 0.16], rotationEuler: [0, 0, 0] },
          { id: 'wheel_grip_r', role: 'hand_grip_r', occupant: 'driver', position: [-0.20, 0.96, 0.16], rotationEuler: [0, 0, 0] },
          { id: 'passenger_front_seat', role: 'passenger_sit_bone', occupant: 'passenger_1', position: [0.36, 0.56, -0.22], rotationEuler: [0, 0, 0] },
          { id: 'passenger_front_grab', role: 'hand_grip_r', occupant: 'passenger_1', position: [0.50, 0.94, 0.22], rotationEuler: [0, 0, 0] },
          { id: 'passenger_rear_l', role: 'passenger_sit_bone', occupant: 'passenger_2', position: [-0.34, 0.60, -0.88], rotationEuler: [0, 0, 0] },
          { id: 'passenger_rear_r', role: 'passenger_sit_bone', occupant: 'passenger_3', position: [0.34, 0.60, -0.88], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'rock_crawler_cage',
      label: 'Tube Rock-Crawler',
      recipe: {
        version: '1.0.0',
        name: 'Off-Road Vehicle Rig — Exposed DOM Spaceframe Rock-Crawler',
        seed: 8803,
        family: 'custom_asset',
        customAssetId: 'vehicle_complete_v8',
        presetId: 'rock_crawler_cage',
        geometryParams: {
          bodyStyle: 2,
          bodyView: 0,
          engineTop: 0,
          overlandKit: 2,
          livery: 0,
          wheelbase: 2.76,
          rideHeight: 0.42,
          steerDeg: 22,
        },
        constructionTiers: { explodeM: 0, wallThicknessM: 0.012, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#232934',
          accentColor: '#e59a38',
          roughness: 0.42,
          metalness: 0.76,
          clearcoat: 0.45,
          normalStrength: 0.42,
          wear: 0.24,
          emissiveIntensity: 1.15,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 1620, friction: 0.9, restitution: 0.05, windStrength: 0, damping: 0.4 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 148, resonance: 0.7, decaySec: 0.54 },
        vrmAnchors: [
          { id: 'driver_seat', role: 'sit_bone', occupant: 'driver', position: [-0.36, 0.66, -0.22], rotationEuler: [0, 0, 0] },
          { id: 'wheel_grip_l', role: 'hand_grip_l', occupant: 'driver', position: [-0.52, 1.06, 0.16], rotationEuler: [0, 0, 0] },
          { id: 'wheel_grip_r', role: 'hand_grip_r', occupant: 'driver', position: [-0.20, 1.06, 0.16], rotationEuler: [0, 0, 0] },
          { id: 'passenger_front_seat', role: 'passenger_sit_bone', occupant: 'passenger_1', position: [0.36, 0.66, -0.22], rotationEuler: [0, 0, 0] },
          { id: 'passenger_front_grab', role: 'hand_grip_r', occupant: 'passenger_1', position: [0.50, 1.04, 0.22], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, _materials) => {
    const p = recipe.geometryParams;
    const bodyStyle = Math.round(THREE.MathUtils.clamp(p.bodyStyle ?? 0, 0, 2)); // 0 Full, 1 Baja Cut, 2 Cage Only
    const isGhost = Math.round(p.bodyView ?? 0) === 1;
    const engineTop = Math.round(THREE.MathUtils.clamp(p.engineTop ?? 0, 0, 2)); // 0 Blower V8, 1 TwinTurbo, 2 EV Dual
    const overlandKit = Math.round(THREE.MathUtils.clamp(p.overlandKit ?? 0, 0, 2)); // 0 Trail Rack, 1 Aero Wing, 2 Clean
    const liveryIdx = Math.round(THREE.MathUtils.clamp(p.livery ?? 1, 0, 3));
    const wheelbase = THREE.MathUtils.clamp(p.wheelbase ?? 2.68, 2.48, 2.86);
    const rideHeight = THREE.MathUtils.clamp(p.rideHeight ?? 0.34, 0.28, 0.44);
    const baseSteerDeg = THREE.MathUtils.clamp(p.steerDeg ?? 14, -30, 30);

    const trackWidth = 1.72;
    const halfTrack = trackWidth * 0.5;
    const tireR = 0.40;
    const tireW = 0.30;
    const halfWb = wheelbase * 0.5;
    const frontZ = halfWb;
    const rearZ = -halfWb;
    const axleY = tireR;
    const floorY = rideHeight;

    const hardpoints = computeVehicleHardpoints(wheelbase, trackWidth, rideHeight, {
      outerRadiusM: tireR,
      tireWidthM: tireW,
      maxSteerDeg: 34,
      bumpTravelM: 0.14,
      droopTravelM: 0.14,
      clearanceMarginM: 0.035,
    });
    const archR = Math.max(0.47, hardpoints.tireClearance.minArchRadiusM);

    const root = new THREE.Group();
    root.name = 'vehicle_complete_v8_root';
    root.userData.vehicleHardpoints = hardpoints;
    root.userData.computedArchRadiusM = archR;

    const disposables: Array<{ dispose: () => void }> = [];
    const texPack = createHeavyEquipmentTextures(recipe.seed, disposables);

    const bodyPalette = [
      { body: '#232934', accent: '#e59a38' }, // Obsidian + Kintsugi Gold
      { body: '#c7a471', accent: '#d97706' }, // Desert Sand + Amber
      { body: '#b02226', accent: '#f59e0b' }, // Baja Crimson + Gold
      { body: '#49647c', accent: '#ef4444' }, // Alpine Slate + Red Calipers
    ][liveryIdx] ?? { body: '#c7a471', accent: '#e59a38' };

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyPalette.body,
      roughness: isGhost ? 0.12 : 0.26,
      metalness: isGhost ? 0.32 : 0.52,
      clearcoat: isGhost ? 0.9 : 0.82,
      clearcoatRoughness: 0.14,
      bumpMap: isGhost ? null : texPack.enamelBump,
      bumpScale: 0.0025,
      transparent: isGhost,
      opacity: isGhost ? 0.22 : 1.0,
      depthWrite: !isGhost,
      side: isGhost ? THREE.DoubleSide : THREE.FrontSide,
    });
    const cageMat = new THREE.MeshStandardMaterial({
      color: '#2c3340',
      roughness: 0.38,
      metalness: 0.78,
      bumpMap: texPack.enamelBump,
      bumpScale: 0.002,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: '#191d25',
      roughness: 0.56,
      metalness: 0.58,
      bumpMap: texPack.diamondBump,
      bumpScale: 0.005,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: '#cfd6e2',
      roughness: 0.24,
      metalness: 0.88,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e8edf5',
      roughness: 0.10,
      metalness: 0.96,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: bodyPalette.accent,
      roughness: 0.28,
      metalness: 0.72,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#181b21',
      roughness: 0.88,
      metalness: 0.05,
    });
    const exhaustMat = new THREE.MeshStandardMaterial({
      color: '#b58a5e',
      roughness: 0.24,
      metalness: 0.88,
    });
    const seatMat = new THREE.MeshStandardMaterial({
      color: '#1f242e',
      roughness: 0.84,
      metalness: 0.06,
    });
    const grilleMat = new THREE.MeshStandardMaterial({
      color: '#8f9aa8',
      map: texPack.grilleMap,
      roughness: 0.44,
      metalness: 0.74,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#9ec5e6',
      roughness: 0.08,
      metalness: 0.08,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ledWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#dbeafe',
      emissiveIntensity: 1.75,
      roughness: 0.15,
    });
    const ledRedMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#ef4444',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const dashGlowMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: '#38bdf8',
      emissiveIntensity: 1.25,
      roughness: 0.22,
    });

    disposables.push(
      bodyMat,
      cageMat,
      armorMat,
      alloyMat,
      chromeMat,
      accentMat,
      tireMat,
      exhaustMat,
      seatMat,
      grilleMat,
      glassMat,
      ledWhiteMat,
      ledRedMat,
      dashGlowMat,
    );

    // =========================================================================
    // 1. CHASSIS SPACEFRAME, UNDERBODY SKID ARMOR, SUSPENSION & BUMPERS
    // =========================================================================
    const chassisGroup = new THREE.Group();
    chassisGroup.name = 'vehicle_chassis_frame';
    const cageParts: THREE.BufferGeometry[] = [];
    const armorParts: THREE.BufferGeometry[] = [];
    const suspAlloyParts: THREE.BufferGeometry[] = [];
    const suspAccentParts: THREE.BufferGeometry[] = [];
    const suspChromeParts: THREE.BufferGeometry[] = [];

    const frameHalfW = 0.56;
    const cabinRoofY = floorY + 1.24;
    const hoodTopY = floorY + 0.64;
    const beltY = floorY + 0.56;
    const noseZ = frontZ + 0.44;
    const tailZ = rearZ - 0.38;

    // Lower main frame rails + rock-slider rub rails
    for (const s of [-1, 1]) {
      const fx = s * frameHalfW;
      // Lower chassis sill rail
      cageParts.push(
        makeTubeStrutGeo(new THREE.Vector3(fx, floorY + 0.05, rearZ - 0.34), new THREE.Vector3(fx, floorY + 0.05, frontZ + 0.38), 0.028),
      );
      // Upper beltline rail (cabin)
      cageParts.push(
        makeTubeStrutGeo(new THREE.Vector3(s * 0.66, beltY, -0.78), new THREE.Vector3(s * 0.66, beltY, 0.62), 0.024),
      );
      // A-pillar (raked windshield post)
      const aBot = new THREE.Vector3(s * 0.65, beltY, 0.62);
      const aTop = new THREE.Vector3(s * 0.56, cabinRoofY, 0.14);
      cageParts.push(makeTubeStrutGeo(aBot, aTop, 0.026));
      // B-pillar (main roll hoop behind seats)
      const bBot = new THREE.Vector3(s * 0.65, floorY + 0.06, -0.58);
      const bMid = new THREE.Vector3(s * 0.65, beltY, -0.58);
      const bTop = new THREE.Vector3(s * 0.56, cabinRoofY, -0.58);
      cageParts.push(makeTubeStrutGeo(bBot, bMid, 0.026));
      cageParts.push(makeTubeStrutGeo(bMid, bTop, 0.026));
      // Roof cant rail
      cageParts.push(makeTubeStrutGeo(aTop, bTop, 0.026));
      // C-pillar fastback rear down-bar to rear shock tower
      const cBot = new THREE.Vector3(s * 0.54, floorY + 0.50, rearZ - 0.10);
      cageParts.push(makeTubeStrutGeo(bTop, cBot, 0.025));
      cageParts.push(makeTubeStrutGeo(cBot, new THREE.Vector3(fx, floorY + 0.05, rearZ - 0.14), 0.024));
      // Front engine-bay shock tower hoop & nose bar
      const fTower = new THREE.Vector3(s * 0.52, floorY + 0.54, frontZ - 0.02);
      cageParts.push(makeTubeStrutGeo(aBot, fTower, 0.024));
      cageParts.push(makeTubeStrutGeo(fTower, new THREE.Vector3(s * 0.44, floorY + 0.40, noseZ), 0.023));
      cageParts.push(makeTubeStrutGeo(fTower, new THREE.Vector3(fx, floorY + 0.05, frontZ), 0.024));
      // Side intrusion door bar
      cageParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.65, floorY + 0.24, 0.52), new THREE.Vector3(s * 0.65, floorY + 0.44, -0.52), 0.022));
      // Rock slider nerf bar outboard of sill
      const sliderOutX = s * 0.78;
      armorParts.push(
        makeTubeStrutGeo(new THREE.Vector3(sliderOutX, floorY + 0.05, -0.78), new THREE.Vector3(sliderOutX, floorY + 0.05, 0.72), 0.032),
      );
      armorParts.push(
        makeTubeStrutGeo(new THREE.Vector3(fx, floorY + 0.05, -0.62), new THREE.Vector3(sliderOutX, floorY + 0.05, -0.62), 0.024),
      );
      armorParts.push(
        makeTubeStrutGeo(new THREE.Vector3(fx, floorY + 0.05, 0.56), new THREE.Vector3(sliderOutX, floorY + 0.05, 0.56), 0.024),
      );
    }

    // Transverse roll-cage crossbars & rear X-brace
    cageParts.push(makeTubeStrutGeo(new THREE.Vector3(-0.56, cabinRoofY, 0.14), new THREE.Vector3(0.56, cabinRoofY, 0.14), 0.025));
    cageParts.push(makeTubeStrutGeo(new THREE.Vector3(-0.56, cabinRoofY, -0.58), new THREE.Vector3(0.56, cabinRoofY, -0.58), 0.025));
    cageParts.push(makeTubeStrutGeo(new THREE.Vector3(-0.56, cabinRoofY, 0.14), new THREE.Vector3(0.56, cabinRoofY, -0.58), 0.020));
    cageParts.push(makeTubeStrutGeo(new THREE.Vector3(-0.65, beltY - 0.06, -0.58), new THREE.Vector3(0.65, beltY - 0.06, -0.58), 0.024));
    // Rear B-pillar X-brace
    cageParts.push(makeTubeStrutGeo(new THREE.Vector3(-0.56, cabinRoofY, -0.58), new THREE.Vector3(0.54, floorY + 0.50, rearZ - 0.10), 0.020));
    cageParts.push(makeTubeStrutGeo(new THREE.Vector3(0.56, cabinRoofY, -0.58), new THREE.Vector3(-0.54, floorY + 0.50, rearZ - 0.10), 0.020));
    // Front strut tower brace
    cageParts.push(makeTubeStrutGeo(new THREE.Vector3(-0.52, floorY + 0.54, frontZ - 0.02), new THREE.Vector3(0.52, floorY + 0.54, frontZ - 0.02), 0.020));

    // Flat Diamond-Plate Belly Skid Pan + Floorpan + Firewall + Center Transmission Tunnel
    const bellyPan = makeChamferedBoxGeo(1.20, 0.05, wheelbase + 0.24, 0.012, 1);
    bellyPan.translate(0, floorY + 0.02, 0.02);
    armorParts.push(bellyPan);

    const frontSkid = makeChamferedBoxGeo(0.86, 0.04, 0.52, 0.012, 1);
    frontSkid.rotateX(-0.42);
    frontSkid.translate(0, floorY + 0.12, frontZ + 0.34);
    armorParts.push(frontSkid);

    const firewall = makeChamferedBoxGeo(1.24, 0.54, 0.045, 0.012, 1);
    firewall.translate(0, floorY + 0.30, 0.62);
    armorParts.push(firewall);

    const transTunnel = makeChamferedBoxGeo(0.28, 0.24, 1.38, 0.024, 1);
    transTunnel.translate(0, floorY + 0.16, 0.0);
    armorParts.push(transTunnel);

    // Rear Fuel Cell / HV Pack mounted behind B-pillar
    const fuelCell = makeChamferedBoxGeo(0.88, 0.34, 0.48, 0.028, 1);
    fuelCell.translate(0, floorY + 0.24, rearZ + 0.22);
    armorParts.push(fuelCell);
    const fuelCap = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12);
    fuelCap.translate(0.18, floorY + 0.43, rearZ + 0.22);
    suspAlloyParts.push(fuelCap);

    // Front & Rear Locking Differential Pumpkins + Driveshafts + Steering Rack
    for (const zAx of [frontZ, rearZ]) {
      const diffBall = new THREE.SphereGeometry(0.14, 14, 10);
      diffBall.scale(1.05, 0.95, 1.15);
      diffBall.translate(0, axleY, zAx);
      armorParts.push(diffBall);

      // Anti-roll Sway Bar + End Links
      const swayZ = zAx + (zAx > 0 ? -0.24 : 0.24);
      cageParts.push(makeTubeStrutGeo(new THREE.Vector3(-0.58, floorY + 0.14, swayZ), new THREE.Vector3(0.58, floorY + 0.14, swayZ), 0.015));
      for (const s of [-1, 1]) {
        cageParts.push(
          makeTubeStrutGeo(new THREE.Vector3(s * 0.58, floorY + 0.14, swayZ), new THREE.Vector3(s * 0.62, axleY - 0.04, zAx), 0.011),
        );
      }
    }
    // Center Driveshafts (front & rear)
    suspAlloyParts.push(makeTubeStrutGeo(new THREE.Vector3(0, floorY + 0.16, 0.12), new THREE.Vector3(0, axleY, rearZ + 0.12), 0.036));
    suspAlloyParts.push(makeTubeStrutGeo(new THREE.Vector3(0, floorY + 0.16, 0.26), new THREE.Vector3(0, axleY, frontZ - 0.12), 0.032));

    // Steering Rack Housing + Ribbed Boots + Steering Column Shaft
    const rackTube = new THREE.CylinderGeometry(0.032, 0.032, 0.78, 12);
    rackTube.rotateZ(Math.PI / 2);
    rackTube.translate(0, axleY - 0.02, frontZ - 0.15);
    suspAlloyParts.push(rackTube);
    suspChromeParts.push(
      makeTubeStrutGeo(new THREE.Vector3(-0.38, floorY + 0.54, 0.62), new THREE.Vector3(-0.18, axleY, frontZ - 0.15), 0.015),
    );

    // 4-Corner Double-Wishbone A-Arm Suspension, Half-Shafts, Tie-Rods, & Coilover Shocks
    for (const zAx of [frontZ, rearZ]) {
      for (const s of [-1, 1]) {
        const innerX = s * 0.34;
        const outerX = s * (halfTrack - 0.15);
        const lowerY = axleY - 0.08;
        const upperY = axleY + 0.14;

        // Lower A-arm wishbone
        cageParts.push(makeTubeStrutGeo(new THREE.Vector3(innerX, floorY + 0.06, zAx - 0.16), new THREE.Vector3(outerX, lowerY, zAx), 0.017));
        cageParts.push(makeTubeStrutGeo(new THREE.Vector3(innerX, floorY + 0.06, zAx + 0.16), new THREE.Vector3(outerX, lowerY, zAx), 0.017));
        // Upper A-arm wishbone
        cageParts.push(makeTubeStrutGeo(new THREE.Vector3(innerX + s * 0.06, floorY + 0.26, zAx - 0.13), new THREE.Vector3(outerX - s * 0.03, upperY, zAx), 0.015));
        cageParts.push(makeTubeStrutGeo(new THREE.Vector3(innerX + s * 0.06, floorY + 0.26, zAx + 0.13), new THREE.Vector3(outerX - s * 0.03, upperY, zAx), 0.015));
        // Axle half-shaft CV tube
        armorParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.12, axleY, zAx), new THREE.Vector3(outerX, axleY, zAx), 0.022));
        // Front tie rod
        if (zAx > 0) {
          suspAlloyParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.38, axleY - 0.02, zAx - 0.15), new THREE.Vector3(outerX, axleY - 0.02, zAx - 0.08), 0.012));
        }
        // Upright knuckle body (rear static; front knuckle pivots in wheels group, still show upper/lower ball joint strut)
        suspAlloyParts.push(makeTubeStrutGeo(new THREE.Vector3(outerX, lowerY, zAx), new THREE.Vector3(outerX - s * 0.03, upperY, zAx), 0.024));

        // Long-travel Coilover Shock (Upper Tower -> Lower A-Arm)
        const topPin = new THREE.Vector3(s * 0.50, floorY + 0.52, zAx);
        const botPin = new THREE.Vector3(s * (halfTrack - 0.28), lowerY + 0.04, zAx);
        const midPin = new THREE.Vector3().lerpVectors(topPin, botPin, 0.56);
        suspAlloyParts.push(makeTubeStrutGeo(topPin, midPin, 0.028, 12));
        suspChromeParts.push(makeTubeStrutGeo(midPin, botPin, 0.014, 10));
        suspAccentParts.push(makeCoilSpringGeo(topPin, botPin, 0.044, 0.0085, 6));
      }
    }

    // Front Off-Road Stinger Bumper + Recovery Winch + D-Ring Shackles
    const bumperZ = noseZ + 0.12;
    const bumperBar = makeChamferedBoxGeo(1.56, 0.145, 0.19, 0.028, 2);
    bumperBar.translate(0, floorY + 0.20, bumperZ);
    armorParts.push(bumperBar);

    // Mitered Stinger Hoop angled forward
    const stingerPeak = new THREE.Vector3(0, floorY + 0.72, bumperZ + 0.34);
    for (const s of [-1, 1]) {
      cageParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.32, floorY + 0.25, bumperZ), stingerPeak, 0.026));
      cageParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.44, floorY + 0.40, noseZ), new THREE.Vector3(s * 0.14, floorY + 0.54, bumperZ + 0.18), 0.020));
      // Bumper outer bull-wings
      cageParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.36, floorY + 0.25, bumperZ), new THREE.Vector3(s * 0.76, floorY + 0.28, noseZ - 0.04), 0.024));
      // Forged D-Ring Recovery Shackles
      const shackle = new THREE.TorusGeometry(0.042, 0.013, 8, 14);
      shackle.rotateY(Math.PI / 2);
      shackle.translate(s * 0.44, floorY + 0.18, bumperZ + 0.11);
      suspAccentParts.push(shackle);
    }
    // Electric Winch Drum + Synthetic Rope + Aluminum Hawse Fairlead
    const winchDrum = new THREE.CylinderGeometry(0.068, 0.068, 0.24, 14);
    winchDrum.rotateZ(Math.PI / 2);
    winchDrum.translate(0, floorY + 0.28, bumperZ + 0.02);
    suspAccentParts.push(winchDrum);
    for (const s of [-1, 1]) {
      const winchEnd = new THREE.CylinderGeometry(0.085, 0.085, 0.10, 14);
      winchEnd.rotateZ(Math.PI / 2);
      winchEnd.translate(s * 0.17, floorY + 0.28, bumperZ + 0.02);
      armorParts.push(winchEnd);
    }
    const fairlead = makeChamferedBoxGeo(0.24, 0.075, 0.032, 0.010, 1);
    fairlead.translate(0, floorY + 0.24, bumperZ + 0.11);
    suspAlloyParts.push(fairlead);
    const clevisHook = new THREE.TorusGeometry(0.032, 0.009, 6, 12, Math.PI * 1.4);
    clevisHook.translate(0, floorY + 0.22, bumperZ + 0.15);
    suspChromeParts.push(clevisHook);

    // Rear Armored Bumper + Diffuser Strakes + Recovery Shackles
    const rearBumperZ = tailZ - 0.12;
    const rearBumper = makeChamferedBoxGeo(1.58, 0.155, 0.19, 0.028, 2);
    rearBumper.translate(0, floorY + 0.22, rearBumperZ);
    armorParts.push(rearBumper);
    for (let f = -2; f <= 2; f++) {
      const fin = makeChamferedBoxGeo(0.022, 0.11, 0.24, 0.006, 1);
      fin.translate(f * 0.22, floorY + 0.10, rearBumperZ + 0.04);
      armorParts.push(fin);
    }
    for (const s of [-1, 1]) {
      const rShackle = new THREE.TorusGeometry(0.04, 0.012, 8, 14);
      rShackle.rotateY(Math.PI / 2);
      rShackle.translate(s * 0.48, floorY + 0.20, rearBumperZ - 0.10);
      suspAccentParts.push(rShackle);
    }

    const addMerged = (parent: THREE.Object3D, geos: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
      if (geos.length === 0) return;
      const m = new THREE.Mesh(mergeStaticGeometries(geos), mat);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      disposables.push(m.geometry);
      parent.add(m);
    };

    addMerged(chassisGroup, cageParts, cageMat, 'dom_spaceframe_cage');
    addMerged(chassisGroup, armorParts, armorMat, 'underbody_armor_bumpers');
    addMerged(chassisGroup, suspAlloyParts, alloyMat, 'suspension_drivetrain_alloy');
    addMerged(chassisGroup, suspAccentParts, accentMat, 'coilovers_shackles_winch');
    addMerged(chassisGroup, suspChromeParts, chromeMat, 'shock_shafts_steering_column');
    root.add(chassisGroup);

    // =========================================================================
    // 2. POWERTRAIN BAY (V8 BLOWER / TWIN-TURBO / EV DUAL + HEADERS + RADIATOR)
    // =========================================================================
    const powertrainGroup = new THREE.Group();
    powertrainGroup.name = 'vehicle_powertrain_bay';
    const engBlockParts: THREE.BufferGeometry[] = [];
    const engAlloyParts: THREE.BufferGeometry[] = [];
    const exhaustParts: THREE.BufferGeometry[] = [];
    const coreGrilleParts: THREE.BufferGeometry[] = [];

    const engZ = frontZ - 0.26;
    const engY = floorY + 0.26;

    // Engine Block / Oil Pan / Bellhousing / Gearbox (machined chamfers)
    const blockCore = makeChamferedBoxGeo(0.42, 0.32, 0.56, 0.022, 1);
    blockCore.translate(0, engY + 0.06, engZ);
    engBlockParts.push(blockCore);

    const oilPan = makeChamferedBoxGeo(0.30, 0.12, 0.48, 0.018, 1);
    oilPan.translate(0, engY - 0.14, engZ - 0.02);
    engBlockParts.push(oilPan);

    const bellhousing = new THREE.CylinderGeometry(0.16, 0.21, 0.26, 14);
    bellhousing.rotateX(Math.PI / 2);
    bellhousing.translate(0, floorY + 0.20, engZ - 0.42);
    engAlloyParts.push(bellhousing);

    if (engineTop === 2) {
      // High-Voltage Dual-Inverter EV Crate Drive
      const inverter = makeChamferedBoxGeo(0.56, 0.14, 0.44, 0.022, 1);
      inverter.translate(0, engY + 0.28, engZ);
      engAlloyParts.push(inverter);
      for (let i = -3; i <= 3; i++) {
        const fin = makeChamferedBoxGeo(0.54, 0.03, 0.022, 0.005, 1);
        fin.translate(0, engY + 0.365, engZ + i * 0.055);
        engAlloyParts.push(fin);
      }
      // HV Orange Bus Cables
      for (const s of [-1, 1]) {
        const hvCable = makeHydraulicHoseGeo(
          [
            new THREE.Vector3(s * 0.22, engY + 0.24, engZ - 0.18),
            new THREE.Vector3(s * 0.28, engY + 0.16, engZ - 0.42),
            new THREE.Vector3(s * 0.18, floorY + 0.20, 0.56),
          ],
          0.018,
          10,
        );
        exhaustParts.push(hvCable);
      }
    } else {
      // 90° V8 Cylinder Banks + Chamfered Cast Valve Covers
      for (const s of [-1, 1]) {
        const bank = makeChamferedBoxGeo(0.18, 0.22, 0.52, 0.016, 1);
        bank.rotateZ(-s * 0.72);
        bank.translate(s * 0.19, engY + 0.20, engZ);
        engBlockParts.push(bank);

        const valveCover = makeChamferedBoxGeo(0.16, 0.078, 0.50, 0.016, 1);
        valveCover.rotateZ(-s * 0.72);
        valveCover.translate(s * 0.25, engY + 0.29, engZ);
        engAlloyParts.push(valveCover);

        // Swept 4-into-1 Tubular Exhaust Headers + Underbody Dual Exhaust to Rear Tips
        for (let cyl = 0; cyl < 4; cyl++) {
          const cz = engZ + 0.18 - cyl * 0.12;
          exhaustParts.push(
            makeHydraulicHoseGeo(
              [
                new THREE.Vector3(s * 0.28, engY + 0.18, cz),
                new THREE.Vector3(s * 0.42, engY + 0.14, cz - 0.04),
                new THREE.Vector3(s * 0.36, floorY + 0.14, engZ - 0.34),
              ],
              0.018,
              8,
            ),
          );
        }
        // Main dual exhaust pipe + muffler + rear exhaust tip
        exhaustParts.push(
          makeHydraulicHoseGeo(
            [
              new THREE.Vector3(s * 0.36, floorY + 0.14, engZ - 0.34),
              new THREE.Vector3(s * 0.28, floorY + 0.09, 0.0),
              new THREE.Vector3(s * 0.38, floorY + 0.14, rearZ + 0.14),
              new THREE.Vector3(s * 0.42, floorY + 0.14, rearBumperZ - 0.06),
            ],
            0.028,
            14,
          ),
        );
        const muffler = new THREE.CylinderGeometry(0.068, 0.068, 0.38, 12);
        muffler.rotateX(Math.PI / 2);
        muffler.translate(s * 0.35, floorY + 0.13, rearZ + 0.34);
        engAlloyParts.push(muffler);
      }

      if (engineTop === 0) {
        // Roots Supercharger Blower + Chamfered Tri-Butterfly Intake Scoop
        const blower = makeChamferedBoxGeo(0.28, 0.14, 0.42, 0.020, 1);
        blower.translate(0, engY + 0.33, engZ);
        engAlloyParts.push(blower);
        const scoop = makeChamferedBoxGeo(0.26, 0.088, 0.30, 0.022, 2);
        scoop.translate(0, engY + 0.44, engZ + 0.02);
        engAlloyParts.push(scoop);
        for (const bx of [-0.075, 0, 0.075]) {
          const butterfly = new THREE.CylinderGeometry(0.032, 0.032, 0.02, 12);
          butterfly.rotateX(Math.PI / 2);
          butterfly.translate(bx, engY + 0.44, engZ + 0.175);
          exhaustParts.push(butterfly);
        }
      } else {
        // Symmetrical Twin Turbochargers + Front-Mount Intercooler + Charge Piping
        const plenum = makeChamferedBoxGeo(0.28, 0.11, 0.42, 0.022, 1);
        plenum.translate(0, engY + 0.32, engZ);
        engAlloyParts.push(plenum);

        for (const s of [-1, 1]) {
          const snail = new THREE.TorusGeometry(0.072, 0.036, 8, 16);
          snail.rotateY(Math.PI / 2);
          snail.translate(s * 0.32, engY + 0.28, engZ + 0.28);
          engAlloyParts.push(snail);

          // Aluminum charge pipe from turbo -> front-mount intercooler -> plenum
          engAlloyParts.push(
            makeHydraulicHoseGeo(
              [
                new THREE.Vector3(s * 0.32, engY + 0.28, engZ + 0.30),
                new THREE.Vector3(s * 0.36, floorY + 0.26, noseZ - 0.02),
                new THREE.Vector3(s * 0.34, floorY + 0.18, noseZ + 0.02),
              ],
              0.024,
              10,
            ),
          );
          engAlloyParts.push(
            makeHydraulicHoseGeo(
              [
                new THREE.Vector3(s * 0.28, engY + 0.34, engZ + 0.22),
                new THREE.Vector3(s * 0.14, engY + 0.38, engZ + 0.16),
                new THREE.Vector3(s * 0.08, engY + 0.34, engZ + 0.08),
              ],
              0.024,
              8,
            ),
          );
        }
      }
    }

    // Aluminum Racing Crossflow Radiator + Front-Mount Intercooler + Shroud
    const radZ = noseZ - 0.10;
    const radY = floorY + 0.36;
    const radCore = makeChamferedBoxGeo(0.76, 0.38, 0.065, 0.010, 1);
    radCore.translate(0, radY, radZ);
    coreGrilleParts.push(radCore);

    for (const s of [-1, 1]) {
      const endTank = makeChamferedBoxGeo(0.068, 0.40, 0.088, 0.014, 1);
      endTank.translate(s * 0.41, radY, radZ);
      engAlloyParts.push(endTank);
    }
    const radCap = new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10);
    radCap.translate(0.32, radY + 0.21, radZ);
    engAlloyParts.push(radCap);

    // Front-Mount Intercooler below radiator
    const icCore = makeChamferedBoxGeo(0.68, 0.16, 0.072, 0.012, 1);
    icCore.translate(0, floorY + 0.16, noseZ + 0.01);
    coreGrilleParts.push(icCore);

    addMerged(powertrainGroup, engBlockParts, cageMat, 'engine_block_sump');
    addMerged(powertrainGroup, engAlloyParts, alloyMat, 'engine_induction_radiator_alloy');
    addMerged(powertrainGroup, exhaustParts, exhaustMat, 'swept_exhaust_headers');
    addMerged(powertrainGroup, coreGrilleParts, grilleMat, 'radiator_intercooler_cores');

    // Spinning Dual Electric Radiator Fans + Front Crank/Blower Pulley
    const fansSpinGroup = new THREE.Group();
    fansSpinGroup.name = 'vehicle_fans_spin';
    const fanBladeGeo = (() => {
      const fParts: THREE.BufferGeometry[] = [];
      const hub = new THREE.CylinderGeometry(0.036, 0.036, 0.03, 10);
      hub.rotateX(Math.PI / 2);
      fParts.push(hub);
      for (let b = 0; b < 7; b++) {
        const a = (b / 7) * Math.PI * 2;
        const bl = new THREE.BoxGeometry(0.038, 0.125, 0.008);
        bl.rotateY(0.38);
        bl.translate(0, 0.08, 0);
        bl.rotateZ(a);
        fParts.push(bl);
      }
      return mergeStaticGeometries(fParts);
    })();
    disposables.push(fanBladeGeo);

    const fanLeft = new THREE.Mesh(fanBladeGeo, armorMat);
    fanLeft.position.set(-0.20, radY, radZ - 0.055);
    const fanRight = new THREE.Mesh(fanBladeGeo, armorMat);
    fanRight.position.set(0.20, radY, radZ - 0.055);

    const pulleyGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.04, 14);
    pulleyGeo.rotateX(Math.PI / 2);
    disposables.push(pulleyGeo);
    const crankPulley = new THREE.Mesh(pulleyGeo, accentMat);
    crankPulley.position.set(0, engY + 0.02, engZ + 0.30);

    fansSpinGroup.add(fanLeft, fanRight, crankPulley);
    powertrainGroup.add(fansSpinGroup);
    root.add(powertrainGroup);

    // =========================================================================
    // 3. COCKPIT INTERIOR (DUAL BUCKET SEATS, 5-PT HARNESS, RACE DASH, CONTROLS)
    // =========================================================================
    const cockpitGroup = new THREE.Group();
    cockpitGroup.name = 'vehicle_cockpit_interior';
    const seatParts: THREE.BufferGeometry[] = [];
    const cockpitAccentParts: THREE.BufferGeometry[] = [];
    const cockpitAlloyParts: THREE.BufferGeometry[] = [];
    const dashScreenParts: THREE.BufferGeometry[] = [];

    // Dual Racing Bucket Seats + Side Mounts + 5-Point Harnesses (contoured automotive fillets)
    for (const sx of [-0.36, 0.36]) {
      // Seat pan + side leg bolsters
      const pan = makeChamferedBoxGeo(0.42, 0.095, 0.46, 0.026, 2);
      pan.translate(sx, floorY + 0.18, -0.22);
      seatParts.push(pan);
      for (const bs of [-1, 1]) {
        const legBolster = makeChamferedBoxGeo(0.082, 0.165, 0.44, 0.026, 2);
        legBolster.translate(sx + bs * 0.21, floorY + 0.25, -0.22);
        seatParts.push(legBolster);

        const sideBracket = makeChamferedBoxGeo(0.016, 0.12, 0.36, 0.004, 1);
        sideBracket.translate(sx + bs * 0.22, floorY + 0.11, -0.24);
        cockpitAlloyParts.push(sideBracket);
      }
      // Reclined seat backrest + winged shoulder bolsters
      const back = makeChamferedBoxGeo(0.42, 0.64, 0.095, 0.028, 2);
      back.rotateX(-0.22);
      back.translate(sx, floorY + 0.50, -0.44);
      seatParts.push(back);
      for (const bs of [-1, 1]) {
        const shBolster = makeChamferedBoxGeo(0.085, 0.54, 0.165, 0.026, 2);
        shBolster.rotateX(-0.22);
        shBolster.translate(sx + bs * 0.21, floorY + 0.50, -0.40);
        seatParts.push(shBolster);

        // 5-Point Harness shoulder straps
        const strap = makeChamferedBoxGeo(0.055, 0.44, 0.022, 0.006, 1);
        strap.rotateX(-0.22);
        strap.translate(sx + bs * 0.10, floorY + 0.48, -0.37);
        cockpitAccentParts.push(strap);
      }
      // Cam-lock harness buckle
      const buckle = new THREE.CylinderGeometry(0.036, 0.036, 0.024, 12);
      buckle.rotateX(Math.PI / 2);
      buckle.translate(sx, floorY + 0.28, -0.24);
      cockpitAccentParts.push(buckle);
    }

    // Contoured Race Dashboard Cowl + Glowing Digital Telemetry Cluster
    const dashCowl = makeChamferedBoxGeo(1.26, 0.22, 0.34, 0.032, 2);
    dashCowl.translate(0, floorY + 0.60, 0.46);
    seatParts.push(dashCowl);

    const gaugePod = makeChamferedBoxGeo(0.32, 0.14, 0.06, 0.014, 1);
    gaugePod.rotateX(-0.24);
    gaugePod.translate(-0.36, floorY + 0.72, 0.38);
    dashScreenParts.push(gaugePod);

    const centerMfd = makeChamferedBoxGeo(0.24, 0.15, 0.04, 0.010, 1);
    centerMfd.rotateX(-0.22);
    centerMfd.translate(0, floorY + 0.63, 0.30);
    dashScreenParts.push(centerMfd);

    // Quick-Release 3-Spoke Steering Wheel (Driver side X = -0.36)
    const swCenter = new THREE.Vector3(-0.36, floorY + 0.64, 0.16);
    const swRim = new THREE.TorusGeometry(0.165, 0.018, 10, 24);
    swRim.rotateX(0.32);
    swRim.translate(swCenter.x, swCenter.y, swCenter.z);
    seatParts.push(swRim);

    const swTopBand = makeChamferedBoxGeo(0.032, 0.042, 0.042, 0.008, 1);
    swTopBand.translate(swCenter.x, swCenter.y + 0.156, swCenter.z + 0.052);
    cockpitAccentParts.push(swTopBand);

    const swHub = new THREE.CylinderGeometry(0.036, 0.04, 0.18, 12);
    swHub.rotateX(Math.PI / 2 + 0.32);
    swHub.translate(swCenter.x, swCenter.y - 0.02, swCenter.z + 0.09);
    cockpitAlloyParts.push(swHub);

    // Billet 3-Pedal Box + Gated Sequential Shifter + Vertical Hydraulic Handbrake
    for (let pi = 0; pi < 3; pi++) {
      const pad = makeChamferedBoxGeo(0.055, 0.11, 0.016, 0.004, 1);
      pad.rotateX(-0.26);
      pad.translate(-0.47 + pi * 0.10, floorY + 0.22, 0.50);
      cockpitAlloyParts.push(pad);
    }
    cockpitAlloyParts.push(makeTubeStrutGeo(new THREE.Vector3(-0.04, floorY + 0.26, 0.06), new THREE.Vector3(-0.04, floorY + 0.50, 0.02), 0.011));
    const shiftKnob = new THREE.SphereGeometry(0.026, 10, 8);
    shiftKnob.translate(-0.04, floorY + 0.52, 0.02);
    cockpitAccentParts.push(shiftKnob);

    cockpitAlloyParts.push(makeTubeStrutGeo(new THREE.Vector3(0.06, floorY + 0.26, -0.06), new THREE.Vector3(0.06, floorY + 0.54, -0.10), 0.012));
    const ebrakeGrip = new THREE.CylinderGeometry(0.018, 0.018, 0.11, 10);
    ebrakeGrip.translate(0.06, floorY + 0.54, -0.10);
    cockpitAccentParts.push(ebrakeGrip);

    addMerged(cockpitGroup, seatParts, seatMat, 'cockpit_seats_dash_wheel');
    addMerged(cockpitGroup, cockpitAccentParts, accentMat, 'cockpit_harnesses_accents');
    addMerged(cockpitGroup, cockpitAlloyParts, alloyMat, 'cockpit_pedals_shifter_alloy');
    addMerged(cockpitGroup, dashScreenParts, dashGlowMat, 'cockpit_telemetry_display');
    root.add(cockpitGroup);

    // =========================================================================
    // 4. EXTERIOR BODY SHELL, FENDERS (HARDPOINT CLEARED!), LIGHTING & OVERLAND KIT
    // =========================================================================
    const bodyGroup = new THREE.Group();
    bodyGroup.name = 'vehicle_body_shell';
    const bodyPanelParts: THREE.BufferGeometry[] = [];
    const bodyTrimParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];
    const frontLedParts: THREE.BufferGeometry[] = [];
    const rearLedParts: THREE.BufferGeometry[] = [];

    if (bodyStyle < 2) {
      // Sculpted Fender Side Silhouettes with TRUE Hardpoint-Cleared Semicircular Wheel Arches (det = +1)
      const sidePanelShape = new THREE.Shape();
      const fArchFront = frontZ + archR * 0.96;
      const fArchBack = frontZ - archR * 0.96;
      const rArchFront = rearZ + archR * 0.96;
      const rArchBack = rearZ - archR * 0.96;
      const sillY = floorY + 0.06;
      const fTopY = hoodTopY - 0.03;
      const rTopY = beltY + 0.12;
      const archCenterY = axleY + 0.02;

      sidePanelShape.moveTo(tailZ, sillY + 0.14);
      sidePanelShape.lineTo(rArchBack, sillY + 0.10);
      // Rear semicircular arch cutout clearing tire
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI - (i / 12) * Math.PI;
        sidePanelShape.lineTo(rearZ + Math.cos(a) * archR * 0.96, archCenterY + Math.sin(a) * archR * 0.92);
      }
      sidePanelShape.lineTo(rArchFront, sillY);
      sidePanelShape.lineTo(fArchBack, sillY);
      // Front semicircular arch cutout clearing full-lock steering envelope
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI - (i / 12) * Math.PI;
        sidePanelShape.lineTo(frontZ + Math.cos(a) * archR * 0.96, archCenterY + Math.sin(a) * archR * 0.92);
      }
      sidePanelShape.lineTo(fArchFront, sillY + 0.12);
      sidePanelShape.lineTo(noseZ, sillY + 0.16);
      sidePanelShape.lineTo(noseZ - 0.06, fTopY - 0.04);
      sidePanelShape.lineTo(0.66, fTopY);
      sidePanelShape.lineTo(0.56, bodyStyle === 1 ? sillY + 0.30 : beltY + 0.06);
      sidePanelShape.lineTo(-0.56, bodyStyle === 1 ? sillY + 0.30 : beltY + 0.06);
      sidePanelShape.lineTo(-0.68, rTopY);
      sidePanelShape.lineTo(tailZ + 0.06, rTopY - 0.04);
      sidePanelShape.closePath();

      for (const s of [-1, 1]) {
        const fenderSlab = extrudeSideProfileYZ(sidePanelShape, 0.18, 0.028, 14);
        fenderSlab.translate(s * 0.72, 0, 0);
        bodyPanelParts.push(fenderSlab);

        // Wide flared over-fender eyebrows & dark inner wheel-well liners (aligned cleanly over +Y!)
        for (const zAx of [frontZ, rearZ]) {
          const flare = new THREE.TorusGeometry(archR * 0.96, 0.044, 10, 18, Math.PI);
          flare.rotateY(Math.PI / 2);
          flare.translate(s * 0.81, archCenterY, zAx);
          bodyTrimParts.push(flare);

          // Inner wheel-well splash liner: CylinderGeometry theta 0..PI has x>=0; rotateZ(+PI/2) maps +X -> +Y arch along X axis!
          const liner = new THREE.CylinderGeometry(archR * 0.92, archR * 0.92, 0.30, 16, 1, true, 0, Math.PI);
          liner.rotateZ(Math.PI / 2);
          liner.translate(s * 0.64, archCenterY, zAx);
          bodyTrimParts.push(liner);
        }
      }

      // Sculpted Chamfered Louvered Power-Bulge Hood
      const hoodLen = noseZ - 0.62;
      const hoodSlab = makeChamferedBoxGeo(1.32, 0.072, hoodLen, 0.026, 2);
      hoodSlab.rotateX(0.045);
      hoodSlab.translate(0, hoodTopY - 0.02, 0.62 + hoodLen * 0.5);
      bodyPanelParts.push(hoodSlab);

      const powerBulge = makeChamferedBoxGeo(0.68, 0.072, hoodLen * 0.72, 0.026, 2);
      powerBulge.rotateX(0.045);
      powerBulge.translate(0, hoodTopY + 0.032, 0.62 + hoodLen * 0.46);
      bodyPanelParts.push(powerBulge);

      // Hood heat-extractor louver vents + billet hood pins
      for (const s of [-1, 1]) {
        const vent = makeChamferedBoxGeo(0.18, 0.024, 0.28, 0.008, 1);
        vent.rotateX(0.045);
        vent.translate(s * 0.44, hoodTopY + 0.015, frontZ - 0.14);
        bodyTrimParts.push(vent);

        const pin = new THREE.CylinderGeometry(0.018, 0.018, 0.025, 10);
        pin.translate(s * 0.44, hoodTopY - 0.01, noseZ - 0.14);
        bodyTrimParts.push(pin);
      }

      // Front Slotted Grille Fascia + Recessed Headlight Bezels
      const fascia = makeChamferedBoxGeo(1.32, 0.34, 0.09, 0.024, 2);
      fascia.translate(0, floorY + 0.42, noseZ + 0.02);
      bodyTrimParts.push(fascia);
      for (const s of [-1, 1]) {
        const bezel = new THREE.TorusGeometry(0.082, 0.014, 10, 20);
        bezel.translate(s * 0.50, floorY + 0.46, noseZ + 0.065);
        bodyTrimParts.push(bezel);
      }

      // Chamfered Roof Cap Panel & Tailgate
      const roofCap = makeChamferedBoxGeo(1.18, 0.062, 0.82, 0.024, 2);
      roofCap.translate(0, cabinRoofY + 0.025, -0.22);
      bodyPanelParts.push(roofCap);

      const tailgate = makeChamferedBoxGeo(1.32, 0.42, 0.09, 0.026, 2);
      tailgate.translate(0, floorY + 0.44, tailZ + 0.02);
      bodyPanelParts.push(tailgate);

      // Side Mirrors with Angled Mounting Stalks (smooth chamfered housings)
      for (const s of [-1, 1]) {
        bodyTrimParts.push(
          makeTubeStrutGeo(
            new THREE.Vector3(s * 0.72, beltY + 0.08, 0.50),
            new THREE.Vector3(s * 0.86, beltY + 0.14, 0.48),
            0.012,
            8,
          ),
        );
        const mirror = makeChamferedBoxGeo(0.145, 0.098, 0.06, 0.020, 2);
        mirror.translate(s * 0.90, beltY + 0.14, 0.48);
        bodyTrimParts.push(mirror);
      }
    }

    // Raked Laminated Windshield Glass (always present in Full/Baja; optional half-visor in Cage)
    const wsH = bodyStyle === 2 ? 0.24 : 0.76;
    const wsGeo = makeChamferedBoxGeo(1.16, wsH, 0.018, 0.005, 1);
    wsGeo.rotateX(-0.62);
    wsGeo.translate(0, bodyStyle === 2 ? beltY + 0.16 : floorY + 0.90, bodyStyle === 2 ? 0.56 : 0.38);
    glassParts.push(wsGeo);

    // LED Headlights, Chamfered Stinger Bumper Fog Pods, & Rear LED Taillight Bars
    for (const s of [-1, 1]) {
      const hl = new THREE.CylinderGeometry(0.072, 0.072, 0.05, 18);
      hl.rotateX(Math.PI / 2);
      hl.translate(s * 0.50, floorY + 0.46, noseZ + 0.05);
      frontLedParts.push(hl);

      const fogPod = makeChamferedBoxGeo(0.11, 0.075, 0.072, 0.016, 1);
      fogPod.translate(s * 0.48, floorY + 0.33, bumperZ + 0.03);
      frontLedParts.push(fogPod);

      const tl = makeChamferedBoxGeo(0.24, 0.10, 0.052, 0.016, 1);
      tl.translate(s * 0.50, floorY + 0.50, tailZ - 0.02);
      rearLedParts.push(tl);
    }

    // Overland Kit Option: 0 = Roof Rack + LED Light Bar + Snorkel | 1 = GT Rear Aero Wing | 2 = Clean
    if (overlandKit === 0) {
      // Expedition Roof Rack Basket + 40" Curved LED Light Bar + Raised Trail Snorkel
      const rackY = cabinRoofY + 0.10;
      for (const s of [-1, 1]) {
        bodyTrimParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.54, rackY, 0.14), new THREE.Vector3(s * 0.54, rackY, -0.62), 0.018));
        bodyTrimParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.54, cabinRoofY, 0.10), new THREE.Vector3(s * 0.54, rackY, 0.10), 0.015));
        bodyTrimParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.54, cabinRoofY, -0.56), new THREE.Vector3(s * 0.54, rackY, -0.56), 0.015));
      }
      for (const rz of [0.14, -0.10, -0.36, -0.62]) {
        bodyTrimParts.push(makeTubeStrutGeo(new THREE.Vector3(-0.54, rackY, rz), new THREE.Vector3(0.54, rackY, rz), 0.016));
      }
      // Roof LED Light Bar (chamfered aluminum finned housing)
      const lbHousing = makeChamferedBoxGeo(0.96, 0.072, 0.082, 0.018, 2);
      lbHousing.translate(0, cabinRoofY + 0.09, 0.20);
      bodyTrimParts.push(lbHousing);
      const lbLens = makeChamferedBoxGeo(0.90, 0.044, 0.022, 0.008, 1);
      lbLens.translate(0, cabinRoofY + 0.09, 0.245);
      frontLedParts.push(lbLens);

      // Trail Air Intake Snorkel along Right A-pillar
      bodyTrimParts.push(
        makeHydraulicHoseGeo(
          [
            new THREE.Vector3(0.76, hoodTopY - 0.08, 0.72),
            new THREE.Vector3(0.74, beltY + 0.04, 0.58),
            new THREE.Vector3(0.65, cabinRoofY + 0.04, 0.16),
          ],
          0.036,
          12,
        ),
      );
      const snorkelHead = makeChamferedBoxGeo(0.095, 0.105, 0.135, 0.022, 2);
      snorkelHead.translate(0.65, cabinRoofY + 0.08, 0.18);
      bodyTrimParts.push(snorkelHead);
    } else if (overlandKit === 1) {
      // Swan-Neck High-Downforce GT Rear Aero Wing + Chamfered Endplates
      const wingY = cabinRoofY - 0.08;
      const wingZ = tailZ - 0.04;
      const mainPlane = makeChamferedBoxGeo(1.62, 0.038, 0.28, 0.014, 2);
      mainPlane.rotateX(0.14);
      mainPlane.translate(0, wingY, wingZ);
      bodyPanelParts.push(mainPlane);

      for (const s of [-1, 1]) {
        const endplate = makeChamferedBoxGeo(0.024, 0.22, 0.34, 0.008, 1);
        endplate.translate(s * 0.82, wingY, wingZ);
        bodyTrimParts.push(endplate);
        bodyTrimParts.push(makeTubeStrutGeo(new THREE.Vector3(s * 0.42, floorY + 0.62, tailZ + 0.04), new THREE.Vector3(s * 0.42, wingY, wingZ), 0.022));
      }
    }

    addMerged(bodyGroup, bodyPanelParts, bodyMat, 'sculpted_body_panels');
    addMerged(bodyGroup, bodyTrimParts, armorMat, 'wheel_liners_trim_rack');
    addMerged(bodyGroup, glassParts, glassMat, 'windshield_glazing');
    addMerged(bodyGroup, frontLedParts, ledWhiteMat, 'front_led_optics');
    addMerged(bodyGroup, rearLedParts, ledRedMat, 'rear_led_taillights');
    root.add(bodyGroup);

    // =========================================================================
    // 5. 4 BEADLOCK OFF-ROAD WHEELS, SLOTTED ROTORS & ACKERMANN STEERING KNUCKLES
    // =========================================================================
    const wheelsGroup = new THREE.Group();
    wheelsGroup.name = 'vehicle_wheels_spin';

    const sharedWheel = buildOffroadWheelParts(tireR, tireW);
    disposables.push(sharedWheel.tireGeo, sharedWheel.rimRotorGeo, sharedWheel.accentGeo);

    const caliperGeo = makeChamferedBoxGeo(0.095, 0.17, 0.11, 0.020, 1);
    disposables.push(caliperGeo);

    const makeWheelAssembly = (sideSign: 1 | -1, withSteerCaliper: boolean) => {
      const knuckle = new THREE.Group();
      const spinHub = new THREE.Group();

      const tMesh = new THREE.Mesh(sharedWheel.tireGeo, tireMat);
      const rMesh = new THREE.Mesh(sharedWheel.rimRotorGeo, alloyMat);
      const aMesh = new THREE.Mesh(sharedWheel.accentGeo, accentMat);
      for (const m of [tMesh, rMesh, aMesh]) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
      // Flip left side via det=+1 Y-rotation of PI so beadlock ring always faces outboard
      if (sideSign < 0) {
        tMesh.rotation.y = Math.PI;
        rMesh.rotation.y = Math.PI;
        aMesh.rotation.y = Math.PI;
      }
      spinHub.add(tMesh, rMesh, aMesh);
      knuckle.add(spinHub);

      if (withSteerCaliper) {
        const cal = new THREE.Mesh(caliperGeo, accentMat);
        cal.position.set(-sideSign * (tireW * 0.22), 0.04, -0.13);
        knuckle.add(cal);
      }

      return { knuckle, spinHub };
    };

    const fl = makeWheelAssembly(-1, true);
    const fr = makeWheelAssembly(1, true);
    const rl = makeWheelAssembly(-1, false);
    const rr = makeWheelAssembly(1, false);

    fl.knuckle.position.set(-halfTrack, axleY, frontZ);
    fr.knuckle.position.set(halfTrack, axleY, frontZ);
    rl.knuckle.position.set(-halfTrack, axleY, rearZ);
    rr.knuckle.position.set(halfTrack, axleY, rearZ);

    wheelsGroup.add(fl.knuckle, fr.knuckle, rl.knuckle, rr.knuckle);
    root.add(wheelsGroup);

    // =========================================================================
    // KINEMATICS, EXPLODE TIERS & LIVE BENCH SPIN
    // =========================================================================
    const setAckermannSteer = (steerDeg: number) => {
      const { leftRad, rightRad } = solveAckermannAngles(steerDeg, wheelbase, trackWidth);
      fl.knuckle.rotation.y = leftRad;
      fr.knuckle.rotation.y = rightRad;
    };

    const applyExplode = (explodeM: number) => {
      bodyGroup.position.y = explodeM * 1.15;
      powertrainGroup.position.y = explodeM * 0.55;
      powertrainGroup.position.z = explodeM * 0.32;
      cockpitGroup.position.y = explodeM * 0.42;
      fl.knuckle.position.x = -halfTrack - explodeM * 0.48;
      fr.knuckle.position.x = halfTrack + explodeM * 0.48;
      rl.knuckle.position.x = -halfTrack - explodeM * 0.48;
      rr.knuckle.position.x = halfTrack + explodeM * 0.48;
    };

    setAckermannSteer(baseSteerDeg);
    applyExplode(recipe.constructionTiers.explodeM);

    // Live Bench Spin: Ackermann Front Steer Sweep + 4-Wheel/Rotor Roll + Dual Radiator Fans + Crank Pulley
    root.userData.stepBenchSpin = (dt: number, elapsed: number) => {
      const steerSweep = Math.sin(elapsed * 1.1) * 26;
      setAckermannSteer(steerSweep);

      const omega = 2.6 / tireR;
      fl.spinHub.rotation.x += omega * dt;
      fr.spinHub.rotation.x += omega * dt;
      rl.spinHub.rotation.x += omega * dt;
      rr.spinHub.rotation.x += omega * dt;

      fanLeft.rotation.z += dt * 18.0;
      fanRight.rotation.z -= dt * 18.0;
      crankPulley.rotation.z += dt * 14.0;
    };

    return {
      root,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        applyExplode(explodeM);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Complete Assembled Off-Road Vehicle Rig
  const wb = params.wheelbase ?? 2.68;
  const rh = params.rideHeight ?? 0.34;
  const ex = recipe.constructionTiers.explodeM;

  const chGeo = new THREE.BoxGeometry(1.22, 0.48, wb + 0.6);
  const engGeo = new THREE.BoxGeometry(0.64, 0.46, 0.72);
  const fanGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.04, 14);
  fanGeo.rotateX(Math.PI / 2);
  const cockGeo = new THREE.BoxGeometry(1.16, 0.68, 1.04);
  const bodyGeo = new THREE.BoxGeometry(1.62, 0.74, wb + 0.88);
  const wheelGeo = new THREE.CylinderGeometry(0.40, 0.40, 0.30, 20);
  wheelGeo.rotateZ(Math.PI / 2);
  disposables.push(chGeo, engGeo, fanGeo, cockGeo, bodyGeo, wheelGeo);

  const chassis = new THREE.Group();
  chassis.name = 'vehicle_chassis_frame';
  const chMesh = new THREE.Mesh(chGeo, secondaryMat);
  chMesh.position.set(0, rh + 0.28, 0);
  chassis.add(chMesh);

  const powertrain = new THREE.Group();
  powertrain.name = 'vehicle_powertrain_bay';
  const engMesh = new THREE.Mesh(engGeo, accentMat);
  engMesh.position.set(0, rh + 0.44 + ex * 0.55, wb * 0.38 + ex * 0.32);
  const fans = new THREE.Group();
  fans.name = 'vehicle_fans_spin';
  const fanL = new THREE.Mesh(fanGeo, secondaryMat);
  fanL.position.set(-0.20, rh + 0.36, wb * 0.5 + 0.34);
  const fanR = new THREE.Mesh(fanGeo, secondaryMat);
  fanR.position.set(0.20, rh + 0.36, wb * 0.5 + 0.34);
  fans.add(fanL, fanR);
  powertrain.add(engMesh, fans);

  const cockpit = new THREE.Group();
  cockpit.name = 'vehicle_cockpit_interior';
  const cockMesh = new THREE.Mesh(cockGeo, secondaryMat);
  cockMesh.position.set(0, rh + 0.56 + ex * 0.42, -0.14);
  cockpit.add(cockMesh);

  const body = new THREE.Group();
  body.name = 'vehicle_body_shell';
  const bodyMesh = new THREE.Mesh(bodyGeo, primaryMat);
  bodyMesh.position.set(0, rh + 0.68 + ex * 1.15, 0.04);
  body.add(bodyMesh);

  const wheels = new THREE.Group();
  wheels.name = 'vehicle_wheels_spin';
  for (const s of [-1, 1]) {
    for (const z of [wb * 0.5, -wb * 0.5]) {
      const w = new THREE.Mesh(wheelGeo, secondaryMat);
      w.position.set(s * (0.86 + ex * 0.48), 0.40, z);
      wheels.add(w);
    }
  }

  root.add(chassis, powertrain, cockpit, body, wheels);
  const update = (dt: number, _elapsed: number) => {
    fanL.rotation.z += dt * 16.0;
    fanR.rotation.z -= dt * 16.0;
  };`,
};
