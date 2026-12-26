import * as THREE from 'three';
import { VrmAnchor } from '../types/recipe';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import {
  buildMergedAgTireParts,
  createHeavyEquipmentTextures,
  extrudeSideProfileYZ,
  makeChamferedBoxGeo,
  makeHydraulicHoseGeo,
  makeSquareStrutGeo,
  solveAckermannAngles,
} from './heavyEquipmentMath';
import { buildTractorFrontToolParts } from './tractorFelLoader';
import { buildTractorRearImplementParts } from './tractorThreePointPto';
import {
  createSymmetricTwinCylinderRig,
  solveSymmetricTwinCylinderRig,
  TwinCylinderRig,
} from './excavatorTrackDrive';

function buildTractorCompleteVrmAnchors(wheelbase: number, explodeM = 0): VrmAnchor[] {
  const wb = THREE.MathUtils.clamp(wheelbase, 2.05, 2.60);
  const rearZ = -wb * 0.44;
  const frontZ = wb * 0.56;
  const floorY = 1.14 + explodeM * 0.45;
  const r3 = (v: number) => Number(v.toFixed(3));
  return [
    {
      id: 'tractor_seat',
      role: 'sit_bone',
      occupant: 'rider',
      position: [0, r3(floorY + 0.42), r3(rearZ + 0.18)],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'steering_wheel_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      position: [-0.18, r3(floorY + 0.70), r3(rearZ + 0.56)],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'fel_joystick_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [0.28, r3(floorY + 0.62), r3(rearZ + 0.44)],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'cab_pedal_l',
      role: 'foot_rest_l',
      occupant: 'rider',
      position: [-0.18, r3(floorY + 0.045), r3(rearZ + 0.56)],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'cab_pedal_r',
      role: 'foot_rest_r',
      occupant: 'rider',
      position: [0.18, r3(floorY + 0.045), r3(rearZ + 0.56)],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'tractor_hood_sightline',
      role: 'look_target',
      position: [0, r3(floorY + 0.92), r3(frontZ + 0.85)],
      rotationEuler: [0, 0, 0],
    },
  ];
}

export const TRACTOR_COMPLETE_V8_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'tractor_complete_v8',
  shortLabel: 'Utility Tractor v8',
  name: 'Upgraded Parametric Utility Tractor v8 (FEL Loader, 3-Pt PTO, Ackermann & X-Ray Hood)',
  category: 'Heavy Equipment',
  description:
    'Built back up and upgraded from TRACTORCAD: sloped louvered hood with factory accent stripe, perforated intake grilles, Solid/Ghost X-Ray turbo-diesel engine with spinning cooling fan, 8-plate cast suitcase ballast weights, 3 cab configurations (HVAC Cab with mirrors/wiper/digital HUD, Open ROPS, Forestry Cage), single or dual R-1 ag tires, Ackermann steering knuckles with hydraulic steering cylinder, SSQA dogleg FEL loader, and rear 3-pt hitch + 540 RPM PTO.',
  sliders: [
    {
      key: 'cabStyle',
      label: 'Cab / ROPS',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'HVAC Cab' },
        { value: 1, label: 'Open ROPS' },
        { value: 2, label: 'Cage' },
      ],
    },
    {
      key: 'frontTool',
      label: 'Front FEL Tool',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Bucket' },
        { value: 1, label: 'Forks' },
        { value: 2, label: 'Grapple' },
        { value: 3, label: 'Snow' },
      ],
    },
    {
      key: 'rearImplement',
      label: 'Rear 3-Pt Tool',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Plow' },
        { value: 1, label: 'Tiller' },
        { value: 2, label: 'Box' },
        { value: 3, label: 'None' },
      ],
    },
    {
      key: 'hoodView',
      label: 'Hood X-Ray',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Solid' },
        { value: 1, label: 'Ghost' },
      ],
    },
    {
      key: 'dualRear',
      label: 'Rear Tires',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Single' },
        { value: 1, label: 'Duals' },
      ],
    },
    {
      key: 'livery',
      label: 'Fleet Finish',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Ag Green' },
        { value: 1, label: 'Orange' },
        { value: 2, label: 'Obsidian' },
      ],
    },
    { key: 'wheelbase', label: 'Wheelbase', min: 2.1, max: 2.55, step: 0.05, unit: 'm' },
    { key: 'loaderLiftPct', label: 'FEL Lift', min: 0, max: 100, step: 2, unit: '%' },
  ],
  presets: [
    {
      id: 'tractor_v8_rowcrop',
      label: 'Ag-Green Row-Crop Loader',
      recipe: {
        version: '1.0.0',
        name: 'Utility Tractor v8 — Ag-Green Row-Crop FEL & Rotary Tiller',
        seed: 7504,
        family: 'custom_asset',
        customAssetId: 'tractor_complete_v8',
        presetId: 'tractor_v8_rowcrop',
        geometryParams: {
          cabStyle: 0,
          frontTool: 0,
          rearImplement: 1,
          hoodView: 0,
          dualRear: 0,
          livery: 0,
          wheelbase: 2.30,
          loaderLiftPct: 26,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.016, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#1e7a34',
          accentColor: '#facc15',
          roughness: 0.32,
          metalness: 0.34,
          clearcoat: 0.45,
          normalStrength: 0.4,
          wear: 0.14,
          emissiveIntensity: 0.8,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 4850, friction: 0.85, restitution: 0.08, windStrength: 0, damping: 0.38 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 142, resonance: 0.72, decaySec: 0.56 },
        vrmAnchors: buildTractorCompleteVrmAnchors(2.30),
      },
    },
    {
      id: 'tractor_v8_forestry_cage',
      label: 'Orange Forestry Grapple & X-Ray',
      recipe: {
        version: '1.0.0',
        name: 'Utility Tractor v8 — Forestry Brush Cage, Log Grapple & X-Ray Hood',
        seed: 7548,
        family: 'custom_asset',
        customAssetId: 'tractor_complete_v8',
        presetId: 'tractor_v8_forestry_cage',
        geometryParams: {
          cabStyle: 2,
          frontTool: 2,
          rearImplement: 2,
          hoodView: 1,
          dualRear: 0,
          livery: 1,
          wheelbase: 2.35,
          loaderLiftPct: 38,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.016, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#ea580c',
          accentColor: '#facc15',
          roughness: 0.36,
          metalness: 0.38,
          clearcoat: 0.38,
          normalStrength: 0.42,
          wear: 0.18,
          emissiveIntensity: 0.8,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 5200, friction: 0.88, restitution: 0.08, windStrength: 0, damping: 0.4 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 136, resonance: 0.74, decaySec: 0.58 },
        vrmAnchors: buildTractorCompleteVrmAnchors(2.35),
      },
    },
    {
      id: 'tractor_v8_elysium_duals',
      label: 'ELYSIUM Dual-Wheel Obsidian',
      recipe: {
        version: '1.0.0',
        name: 'ELYSIUM Obsidian Utility Tractor v8 — Dual Rear Flotation Tires',
        seed: 7592,
        family: 'custom_asset',
        customAssetId: 'tractor_complete_v8',
        presetId: 'tractor_v8_elysium_duals',
        geometryParams: {
          cabStyle: 0,
          frontTool: 3,
          rearImplement: 3,
          hoodView: 0,
          dualRear: 1,
          livery: 2,
          wheelbase: 2.40,
          loaderLiftPct: 18,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.016, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1b2230',
          accentColor: '#f59e0b',
          roughness: 0.28,
          metalness: 0.62,
          clearcoat: 0.55,
          normalStrength: 0.4,
          wear: 0.1,
          emissiveIntensity: 0.9,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 5600, friction: 0.92, restitution: 0.07, windStrength: 0, damping: 0.42 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 148, resonance: 0.78, decaySec: 0.54 },
        vrmAnchors: buildTractorCompleteVrmAnchors(2.40),
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_TractorCompleteV8_Asset';

    const g = recipe.geometryParams;
    const cabStyle = Math.max(0, Math.min(2, Math.round(g.cabStyle ?? 0)));
    const frontTool = Math.max(0, Math.min(3, Math.round(g.frontTool ?? 0)));
    const rearImpl = Math.max(0, Math.min(3, Math.round(g.rearImplement ?? 1)));
    const ghostHood = Math.round(g.hoodView ?? 0) === 1;
    const dualRear = Math.round(g.dualRear ?? 0) === 1;
    const liveryIdx = Math.max(0, Math.min(2, Math.round(g.livery ?? 0)));
    const wheelbase = THREE.MathUtils.clamp(g.wheelbase ?? 2.30, 2.05, 2.60);
    const baseLiftPct = THREE.MathUtils.clamp(g.loaderLiftPct ?? 26, 0, 100);

    const disposables: Array<{ dispose: () => void }> = [];
    const tex = createHeavyEquipmentTextures(recipe.seed, disposables);
    const bodyColors = [0x1e7a34, 0xea580c, 0x1a2230];
    const rimColors = [0xfacc15, 0xf8fafc, 0xf59e0b];

    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColors[liveryIdx],
      roughness: 0.30,
      metalness: liveryIdx === 2 ? 0.56 : 0.32,
      bumpMap: tex.enamelBump,
      bumpScale: 0.008,
    });
    const hoodMat = new THREE.MeshStandardMaterial({
      color: bodyColors[liveryIdx],
      roughness: 0.28,
      metalness: liveryIdx === 2 ? 0.52 : 0.30,
      bumpMap: tex.enamelBump,
      bumpScale: 0.007,
      transparent: ghostHood,
      opacity: ghostHood ? 0.24 : 1.0,
      depthWrite: !ghostHood,
    });
    const grilleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.grilleMap,
      roughness: 0.62,
      metalness: 0.55,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: rimColors[liveryIdx],
      roughness: 0.32,
      metalness: 0.44,
      bumpMap: tex.enamelBump,
      bumpScale: 0.005,
    });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.86, metalness: 0.05 });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1d232b,
      roughness: 0.56,
      metalness: 0.66,
      bumpMap: tex.diamondBump,
      bumpScale: 0.006,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x525d6d, roughness: 0.38, metalness: 0.84 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2eaf4, roughness: 0.14, metalness: 0.96 });
    const engineMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.64 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: frontTool === 2 ? 0x855836 : rimColors[liveryIdx],
      roughness: frontTool === 2 ? 0.86 : 0.32,
      metalness: frontTool === 2 ? 0.04 : 0.38,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbfe3f7,
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.62,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const emissiveMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3c4,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.18,
    });
    const tailRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.1,
      roughness: 0.24,
    });

    disposables.push(
      bodyMat,
      hoodMat,
      grilleMat,
      rimMat,
      rubberMat,
      chassisMat,
      steelMat,
      chromeMat,
      engineMat,
      accentMat,
      glassMat,
      emissiveMat,
      amberMat,
      tailRedMat,
    );

    const rearZ = -wheelbase * 0.44;
    const frontZ = wheelbase * 0.56;
    const rearDia = 1.52;
    const rearW = 0.44;
    const rearR = rearDia * 0.5;
    const frontDia = 1.02;
    const frontW = 0.32;
    const frontR = frontDia * 0.5;
    const rearTrackHalf = 0.78;
    const frontTrackHalf = 0.74;

    // 1. Cast-Iron Tractor Backbone Chassis, Front Suitcase Weights, Hydraulic Steering Cylinder & X-Ray Turbo-Diesel
    const chassisGroup = new THREE.Group();
    chassisGroup.name = 'tractor_chassis_hood';
    root.add(chassisGroup);

    const chParts: THREE.BufferGeometry[] = [];
    const hoodParts: THREE.BufferGeometry[] = [];
    const grilleParts: THREE.BufferGeometry[] = [];
    const stripeParts: THREE.BufferGeometry[] = [];
    const engParts: THREE.BufferGeometry[] = [];
    const stParts: THREE.BufferGeometry[] = [];
    const lightParts: THREE.BufferGeometry[] = [];

    const transTunnel = makeChamferedBoxGeo(0.46, 0.44, wheelbase + 0.48, 0.026, 1);
    transTunnel.translate(0, 0.74, (rearZ + frontZ) * 0.5 + 0.06);
    chParts.push(transTunnel);

    const rearAxle = new THREE.CylinderGeometry(0.14, 0.14, rearTrackHalf * 2.04, 16);
    rearAxle.rotateZ(Math.PI / 2);
    rearAxle.translate(0, rearR, rearZ);
    chParts.push(rearAxle);

    const frontAxle = makeChamferedBoxGeo(frontTrackHalf * 1.88, 0.15, 0.16, 0.020, 1);
    frontAxle.translate(0, frontR, frontZ);
    chParts.push(frontAxle);

    // Hydraulic power-steering assist cylinder & tie-rod bar tucked behind front axle beam
    const steerCyl = new THREE.CylinderGeometry(0.032, 0.032, frontTrackHalf * 1.15, 10);
    steerCyl.rotateZ(Math.PI / 2);
    steerCyl.translate(0, frontR - 0.02, frontZ - 0.13);
    stParts.push(steerCyl);

    // Front cast bumper weight rack + 8 individual bolted Cast-Iron Suitcase Ballast Plates!
    const weightCarrier = makeChamferedBoxGeo(0.72, 0.18, 0.24, 0.022, 1);
    weightCarrier.translate(0, 0.66, frontZ + 0.42);
    chParts.push(weightCarrier);
    for (let w = 0; w < 8; w++) {
      const wx = ((w / 7) * 2 - 1) * 0.28;
      const plate = makeChamferedBoxGeo(0.056, 0.34, 0.22, 0.012, 1);
      plate.translate(wx, 0.70, frontZ + 0.56);
      chParts.push(plate);
    }
    const weightRod = new THREE.CylinderGeometry(0.014, 0.014, 0.74, 8);
    weightRod.rotateZ(Math.PI / 2);
    weightRod.translate(0, 0.76, frontZ + 0.62);
    stParts.push(weightRod);

    // Dual Side Diesel Fuel Tanks + Filler Cap + 3-Rung Anti-Slip Diamond-Plate Entry Ladders
    for (const side of [-1, 1]) {
      const tank = makeChamferedBoxGeo(0.28, 0.34, 0.70, 0.034, 2);
      tank.translate(side * 0.46, 0.74, -0.18);
      chParts.push(tank);

      for (let rung = 0; rung < 3; rung++) {
        const step = makeChamferedBoxGeo(0.24, 0.030, 0.10, 0.006, 1);
        step.translate(side * 0.64, 0.44 + rung * 0.22, -0.22);
        stParts.push(step);
      }
      for (const rz of [-0.31, -0.13]) {
        const rail = new THREE.BoxGeometry(0.026, 0.64, 0.026);
        rail.translate(side * 0.66, 0.72, rz);
        chParts.push(rail);
      }
    }

    // Sloped Sculpted Tractor Engine Hood (Solid / Ghost X-Ray!)
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(rearZ + 0.68, 0.96);
    hoodShape.lineTo(frontZ + 0.40, 0.96);
    hoodShape.quadraticCurveTo(frontZ + 0.48, 1.18, frontZ + 0.34, 1.38);
    hoodShape.lineTo(rearZ + 0.74, 1.62);
    hoodShape.lineTo(rearZ + 0.68, 1.56);
    hoodShape.closePath();
    hoodParts.push(extrudeSideProfileYZ(hoodShape, 0.68, 0.032, 16));

    // Perforated Front Nose Grille + Twin Side Hood Louver Panels + Factory Accent Belly Stripe!
    const frontGrille = makeChamferedBoxGeo(0.58, 0.38, 0.04, 0.010, 1);
    frontGrille.rotateX(0.18);
    frontGrille.translate(0, 1.17, frontZ + 0.42);
    grilleParts.push(frontGrille);

    for (const side of [-1, 1]) {
      const sideLouver = new THREE.BoxGeometry(0.03, 0.26, 0.78);
      sideLouver.translate(side * 0.358, 1.16, 0.76);
      grilleParts.push(sideLouver);

      // Painted high-contrast factory livery accent stripe running down both hood flanks
      const stripe = new THREE.BoxGeometry(0.026, 0.055, 1.48);
      stripe.rotateX(0.12);
      stripe.translate(side * 0.362, 1.38, 0.56);
      stripeParts.push(stripe);
    }

    for (const sx of [-0.21, 0.21]) {
      const hl = makeChamferedBoxGeo(0.14, 0.078, 0.032, 0.008, 1);
      hl.translate(sx, 1.24, frontZ + 0.45);
      lightParts.push(hl);
    }

    // Upgraded Internal 4-Cylinder Turbo-Diesel Powerplant (Revealed in Ghost X-Ray Hood!)
    const dieselBlock = makeChamferedBoxGeo(0.42, 0.44, 0.88, 0.024, 1);
    dieselBlock.translate(0, 1.16, 0.46);
    engParts.push(dieselBlock);

    const valveHead = makeChamferedBoxGeo(0.32, 0.13, 0.82, 0.018, 1);
    valveHead.translate(0, 1.44, 0.46);
    stParts.push(valveHead);

    // 4 Individual Exhaust Runners + Turbocharger Snail + Air Filter Canister + Charge Pipe
    for (let c = 0; c < 4; c++) {
      const runner = new THREE.CylinderGeometry(0.028, 0.028, 0.14, 10);
      runner.rotateZ(Math.PI / 2);
      runner.translate(-0.22, 1.34, 0.18 + c * 0.18);
      stParts.push(runner);
    }
    const turboSnail = new THREE.CylinderGeometry(0.095, 0.095, 0.18, 14);
    turboSnail.rotateZ(Math.PI / 2);
    turboSnail.translate(-0.25, 1.36, 0.48);
    stParts.push(turboSnail);

    const airFilter = new THREE.CylinderGeometry(0.088, 0.088, 0.36, 14);
    airFilter.rotateX(Math.PI / 2);
    airFilter.translate(0.18, 1.36, 0.88);
    chParts.push(airFilter);

    const radCore = makeChamferedBoxGeo(0.48, 0.44, 0.09, 0.014, 1);
    radCore.translate(0, 1.16, frontZ + 0.24);
    stParts.push(radCore);

    const steerShaft = new THREE.CylinderGeometry(0.022, 0.022, 0.72, 8);
    steerShaft.rotateX(0.68);
    steerShaft.translate(0, 1.24, -0.10);
    stParts.push(steerShaft);

    // Spinning 6-Blade Diesel Radiator Cooling Fan (visible in Ghost X-Ray!)
    const radFanSpin = new THREE.Group();
    radFanSpin.position.set(0, 1.18, frontZ + 0.14);
    const fanParts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10).rotateX(Math.PI / 2)];
    for (let b = 0; b < 6; b++) {
      const ba = (b / 6) * Math.PI * 2;
      const blade = new THREE.BoxGeometry(0.055, 0.18, 0.012);
      blade.rotateY(0.42);
      blade.translate(0, 0.10, 0);
      blade.rotateZ(ba);
      fanParts.push(blade);
    }
    const fanGeo = mergeStaticGeometries(fanParts);
    disposables.push(fanGeo);
    radFanSpin.add(new THREE.Mesh(fanGeo, rimMat));
    chassisGroup.add(radFanSpin);

    // Right-Side Upright Swan-Neck Diesel Exhaust Stack + Perforated Heat Shield + Curved Rain Flapper Cap
    const muffler = new THREE.CylinderGeometry(0.076, 0.076, 0.70, 12);
    muffler.translate(-0.45, 1.48, 0.12);
    chParts.push(muffler);
    const stackPipe = new THREE.CylinderGeometry(0.036, 0.042, 0.94, 10);
    stackPipe.translate(-0.45, 2.22, 0.12);
    const stackTip = new THREE.CylinderGeometry(0.036, 0.036, 0.16, 10);
    stackTip.rotateZ(0.55);
    stackTip.translate(-0.49, 2.71, 0.12);
    stParts.push(stackPipe, stackTip);

    const chGeo = mergeStaticGeometries(chParts);
    const hoodGeo = mergeStaticGeometries(hoodParts);
    const grilleGeo = mergeStaticGeometries(grilleParts);
    const stripeGeo = mergeStaticGeometries(stripeParts);
    const engGeo = mergeStaticGeometries(engParts);
    const stGeo = mergeStaticGeometries(stParts);
    const lightGeo = mergeStaticGeometries(lightParts);
    disposables.push(chGeo, hoodGeo, grilleGeo, stripeGeo, engGeo, stGeo, lightGeo);

    const chMesh = new THREE.Mesh(chGeo, chassisMat);
    chMesh.castShadow = true;
    chMesh.receiveShadow = true;
    const hoodMesh = new THREE.Mesh(hoodGeo, hoodMat);
    hoodMesh.castShadow = !ghostHood;
    chassisGroup.add(
      chMesh,
      hoodMesh,
      new THREE.Mesh(grilleGeo, grilleMat),
      new THREE.Mesh(stripeGeo, rimMat),
      new THREE.Mesh(engGeo, engineMat),
      new THREE.Mesh(stGeo, steelMat),
      new THREE.Mesh(lightGeo, emissiveMat),
    );

    // 2. Cab / Open ROPS / Forestry Brush Cage + Telescoping Mirrors + Wiper + Roof LEDs + Rear Tail Lamps
    const cabGroup = new THREE.Group();
    cabGroup.name = 'tractor_cab_rops';
    root.add(cabGroup);

    const cabFrameParts: THREE.BufferGeometry[] = [];
    const cabBodyParts: THREE.BufferGeometry[] = [];
    const cabGlassParts: THREE.BufferGeometry[] = [];
    const cabRedParts: THREE.BufferGeometry[] = [];

    const floorY = 1.14;
    const cabPlatform = makeChamferedBoxGeo(1.18, 0.09, 1.16, 0.018, 1);
    cabPlatform.translate(0, floorY, rearZ + 0.24);
    cabFrameParts.push(cabPlatform);

    // Sculpted Rear Wheel Arch Fenders + Rear Red Tail/Brake Lamps
    const fenderShape = new THREE.Shape();
    fenderShape.absarc(rearZ, rearR, rearR + 0.12, Math.PI * 0.16, Math.PI * 0.86, false);
    fenderShape.absarc(rearZ, rearR, rearR + 0.06, Math.PI * 0.86, Math.PI * 0.16, true);
    fenderShape.closePath();
    for (const side of [-1, 1]) {
      const f = extrudeSideProfileYZ(fenderShape, rearW * 0.96, 0.014, 18);
      f.translate(side * rearTrackHalf, 0, 0);
      cabBodyParts.push(f);

      const tailLamp = makeChamferedBoxGeo(0.14, 0.075, 0.045, 0.010, 1);
      tailLamp.translate(side * (rearTrackHalf - 0.08), rearR + 0.72, rearZ - 0.56);
      cabRedParts.push(tailLamp);
    }

    // Operator Suspension Seat, Digital Dash Console, Right-Hand FEL Joystick & Color-Coded SCV Levers
    const seatBase = makeChamferedBoxGeo(0.46, 0.14, 0.44, 0.026, 2);
    seatBase.translate(0, floorY + 0.34, rearZ + 0.18);
    const seatBack = makeChamferedBoxGeo(0.44, 0.52, 0.10, 0.024, 2);
    seatBack.rotateX(-0.14);
    seatBack.translate(0, floorY + 0.64, rearZ - 0.02);
    const dash = makeChamferedBoxGeo(0.58, 0.44, 0.28, 0.028, 2);
    dash.translate(0, floorY + 0.44, rearZ + 0.72);
    const joystick = new THREE.CylinderGeometry(0.016, 0.016, 0.28, 8);
    joystick.rotateZ(0.20);
    joystick.translate(-0.34, floorY + 0.56, rearZ + 0.42);
    cabFrameParts.push(seatBase, seatBack, dash, joystick);

    // Slow-Moving-Vehicle (SMV) Triangular Warning Emblem on rear cab frame
    const smvTri = new THREE.CylinderGeometry(0.16, 0.16, 0.022, 3);
    smvTri.rotateX(Math.PI / 2);
    smvTri.translate(0, floorY + 0.56, rearZ - 0.36);
    cabRedParts.push(smvTri);

    const roofY = 2.54;
    if (cabStyle === 0) {
      // Panoramic 6-Pillar HVAC Cab + Stepped Roof AC Pod + Telescoping Side Mirrors + Front Wiper + 4 Roof LEDs
      const roof = makeChamferedBoxGeo(1.28, 0.13, 1.36, 0.036, 2);
      roof.translate(0, roofY, rearZ + 0.26);
      const acPod = makeChamferedBoxGeo(0.84, 0.10, 0.76, 0.028, 2);
      acPod.translate(0, roofY + 0.11, rearZ + 0.18);
      cabBodyParts.push(roof, acPod);

      const posts = [
        [new THREE.Vector3(0.54, floorY + 0.04, rearZ + 0.82), new THREE.Vector3(0.48, roofY, rearZ + 0.76)],
        [new THREE.Vector3(-0.54, floorY + 0.04, rearZ + 0.82), new THREE.Vector3(-0.48, roofY, rearZ + 0.76)],
        [new THREE.Vector3(0.54, floorY + 0.04, rearZ - 0.32), new THREE.Vector3(0.50, roofY, rearZ - 0.28)],
        [new THREE.Vector3(-0.54, floorY + 0.04, rearZ - 0.32), new THREE.Vector3(-0.50, roofY, rearZ - 0.28)],
      ];
      for (const [p1, p2] of posts) {
        cabFrameParts.push(makeSquareStrutGeo(p1, p2, 0.036));
      }

      // Dual Telescoping Side-View Mirror Arms & Rectangular Mirror Heads
      for (const s of [-1, 1]) {
        const arm = new THREE.BoxGeometry(0.28, 0.024, 0.024);
        arm.translate(s * 0.64, roofY - 0.22, rearZ + 0.76);
        const mirrorHead = makeChamferedBoxGeo(0.06, 0.24, 0.14, 0.012, 1);
        mirrorHead.translate(s * 0.78, roofY - 0.30, rearZ + 0.76);
        const grabHandle = new THREE.BoxGeometry(0.024, 0.56, 0.024);
        grabHandle.translate(s * 0.56, floorY + 0.54, rearZ + 0.36);
        cabFrameParts.push(arm, mirrorHead, grabHandle);
      }

      // Front Windshield Wiper Arm & Blade
      const wiperArm = new THREE.BoxGeometry(0.022, 0.44, 0.022);
      wiperArm.rotateZ(0.42);
      wiperArm.translate(0.10, roofY - 0.28, rearZ + 0.81);
      cabFrameParts.push(wiperArm);

      // 4 Roof Flood Worklight Pods (2 Front + 2 Rear)
      for (const lx of [-0.36, 0.36]) {
        for (const lz of [rearZ + 0.94, rearZ - 0.40]) {
          const pod = makeChamferedBoxGeo(0.13, 0.075, 0.06, 0.012, 1);
          pod.translate(lx, roofY + 0.02, lz);
          cabFrameParts.push(pod);
        }
      }

      const wind = new THREE.BoxGeometry(0.96, 1.24, 0.02);
      wind.rotateX(-0.08);
      wind.translate(0, floorY + 0.74, rearZ + 0.79);
      const rearWind = new THREE.BoxGeometry(0.98, 1.18, 0.02);
      rearWind.translate(0, floorY + 0.74, rearZ - 0.30);
      cabGlassParts.push(wind, rearWind);
      for (const s of [-1, 1]) {
        const doorGlass = new THREE.BoxGeometry(0.02, 1.22, 1.04);
        doorGlass.translate(s * 0.51, floorY + 0.74, rearZ + 0.25);
        cabGlassParts.push(doorGlass);
      }
    } else if (cabStyle === 1) {
      const posts = [
        [new THREE.Vector3(0.52, floorY, rearZ - 0.28), new THREE.Vector3(0.52, roofY - 0.06, rearZ - 0.28)],
        [new THREE.Vector3(-0.52, floorY, rearZ - 0.28), new THREE.Vector3(-0.52, roofY - 0.06, rearZ - 0.28)],
        [new THREE.Vector3(-0.54, roofY - 0.06, rearZ - 0.28), new THREE.Vector3(0.54, roofY - 0.06, rearZ - 0.28)],
      ];
      for (const [p1, p2] of posts) {
        cabFrameParts.push(makeSquareStrutGeo(p1, p2, 0.044));
      }
      const canopy = makeChamferedBoxGeo(1.18, 0.06, 0.96, 0.020, 2);
      canopy.translate(0, roofY, rearZ + 0.08);
      cabBodyParts.push(canopy);
    } else {
      const cageRoof = makeChamferedBoxGeo(1.22, 0.08, 1.28, 0.022, 2);
      cageRoof.translate(0, roofY, rearZ + 0.24);
      cabFrameParts.push(cageRoof);
      const struts = [
        [new THREE.Vector3(0.54, floorY, rearZ + 0.78), new THREE.Vector3(0.52, roofY, rearZ + 0.78)],
        [new THREE.Vector3(-0.54, floorY, rearZ + 0.78), new THREE.Vector3(-0.52, roofY, rearZ + 0.78)],
        [new THREE.Vector3(0.54, floorY, rearZ - 0.30), new THREE.Vector3(0.52, roofY, rearZ - 0.30)],
        [new THREE.Vector3(-0.54, floorY, rearZ - 0.30), new THREE.Vector3(-0.52, roofY, rearZ - 0.30)],
        [new THREE.Vector3(0.46, roofY, rearZ + 0.80), new THREE.Vector3(0.36, 1.18, frontZ + 0.42)],
        [new THREE.Vector3(-0.46, roofY, rearZ + 0.80), new THREE.Vector3(-0.36, 1.18, frontZ + 0.42)],
        [new THREE.Vector3(-0.38, 1.18, frontZ + 0.42), new THREE.Vector3(0.38, 1.18, frontZ + 0.42)],
      ];
      for (const [p1, p2] of struts) {
        cabFrameParts.push(makeSquareStrutGeo(p1, p2, 0.036));
      }
    }

    // Beacon mount base merged into cab frame
    const bBase = new THREE.CylinderGeometry(0.052, 0.060, 0.07, 10);
    bBase.translate(0.42, roofY + 0.11, rearZ - 0.18);
    cabFrameParts.push(bBase);

    const cabFrameGeo = mergeStaticGeometries(cabFrameParts);
    const cabBodyGeo = mergeStaticGeometries(cabBodyParts);
    const cabRedGeo = mergeStaticGeometries(cabRedParts);
    disposables.push(cabFrameGeo, cabBodyGeo, cabRedGeo);
    const cabFMesh = new THREE.Mesh(cabFrameGeo, chassisMat);
    cabFMesh.castShadow = true;
    const cabBMesh = new THREE.Mesh(cabBodyGeo, bodyMat);
    cabBMesh.castShadow = true;
    cabGroup.add(cabFMesh, cabBMesh, new THREE.Mesh(cabRedGeo, tailRedMat));
    if (cabGlassParts.length) {
      const cabGlassGeo = mergeStaticGeometries(cabGlassParts);
      disposables.push(cabGlassGeo);
      cabGroup.add(new THREE.Mesh(cabGlassGeo, glassMat));
    }

    // Animated Steering Wheel inside Cab
    const steerWheelPivot = new THREE.Group();
    steerWheelPivot.position.set(0, floorY + 0.68, rearZ + 0.62);
    steerWheelPivot.rotation.x = 0.65;
    const swGeo = new THREE.TorusGeometry(0.18, 0.022, 8, 20);
    swGeo.rotateX(Math.PI / 2);
    disposables.push(swGeo);
    steerWheelPivot.add(new THREE.Mesh(swGeo, chassisMat));
    cabGroup.add(steerWheelPivot);

    // Rotating Amber ROPS Safety Beacon
    const beaconSpin = new THREE.Group();
    beaconSpin.name = 'tractor_beacon_spin';
    beaconSpin.position.set(0.42, roofY + 0.18, rearZ - 0.18);
    const bDomeGeo = new THREE.CylinderGeometry(0.044, 0.048, 0.10, 10);
    disposables.push(bDomeGeo);
    beaconSpin.add(new THREE.Mesh(bDomeGeo, amberMat));
    cabGroup.add(beaconSpin);

    // 3. Upgraded 3-Draw-Call Merged R-1 Agricultural Tires (Sidewall Ribs + Planetary Hub Bolts!)
    const wheelsGroup = new THREE.Group();
    wheelsGroup.name = 'tractor_wheels_spin';
    root.add(wheelsGroup);

    const rearTire = buildMergedAgTireParts(rearDia, rearW, 18);
    const frontTire = buildMergedAgTireParts(frontDia, frontW, 14);
    disposables.push(
      rearTire.rubberGeo,
      rearTire.rimGeo,
      rearTire.hubGeo,
      frontTire.rubberGeo,
      frontTire.rimGeo,
      frontTire.hubGeo,
    );

    const frontMudguardShape = new THREE.Shape();
    frontMudguardShape.absarc(0, 0, frontR + 0.06, Math.PI * 0.25, Math.PI * 0.78, false);
    frontMudguardShape.absarc(0, 0, frontR + 0.03, Math.PI * 0.78, Math.PI * 0.25, true);
    frontMudguardShape.closePath();
    const frontFenderGeo = extrudeSideProfileYZ(frontMudguardShape, frontW * 0.96, 0.005, 12);
    disposables.push(frontFenderGeo);

    const makeWheelSpinGroup = (
      tireParts: { rubberGeo: THREE.BufferGeometry; rimGeo: THREE.BufferGeometry; hubGeo: THREE.BufferGeometry },
      isDual: boolean,
      side: number,
    ) => {
      const wg = new THREE.Group();
      const offsets = isDual ? [0, side * (rearW + 0.08)] : [0];
      if (isDual) {
        const rubbers: THREE.BufferGeometry[] = [];
        const rims: THREE.BufferGeometry[] = [];
        const hubs: THREE.BufferGeometry[] = [];
        for (const ox of offsets) {
          const r1 = tireParts.rubberGeo.clone();
          r1.translate(ox, 0, 0);
          rubbers.push(r1);
          const m1 = tireParts.rimGeo.clone();
          m1.translate(ox, 0, 0);
          rims.push(m1);
          const h1 = tireParts.hubGeo.clone();
          h1.translate(ox, 0, 0);
          hubs.push(h1);
        }
        const spacer = new THREE.CylinderGeometry(rearR * 0.42, rearR * 0.42, 0.14, 14);
        spacer.rotateZ(Math.PI / 2);
        spacer.translate(side * (rearW * 0.5 + 0.04), 0, 0);
        rims.push(spacer);

        const mr = mergeStaticGeometries(rubbers);
        const mm = mergeStaticGeometries(rims);
        const mh = mergeStaticGeometries(hubs);
        disposables.push(mr, mm, mh);
        const rMesh = new THREE.Mesh(mr, rubberMat);
        rMesh.castShadow = true;
        wg.add(rMesh, new THREE.Mesh(mm, rimMat), new THREE.Mesh(mh, chassisMat));
      } else {
        const rMesh = new THREE.Mesh(tireParts.rubberGeo, rubberMat);
        rMesh.castShadow = true;
        wg.add(rMesh, new THREE.Mesh(tireParts.rimGeo, rimMat), new THREE.Mesh(tireParts.hubGeo, chassisMat));
      }
      return wg;
    };

    const rearLeftWheel = makeWheelSpinGroup(rearTire, dualRear, 1);
    rearLeftWheel.position.set(rearTrackHalf, rearR, rearZ);
    const rearRightWheel = makeWheelSpinGroup(rearTire, dualRear, -1);
    rearRightWheel.position.set(-rearTrackHalf, rearR, rearZ);
    wheelsGroup.add(rearLeftWheel, rearRightWheel);

    const frontLeftKnuckle = new THREE.Group();
    frontLeftKnuckle.position.set(frontTrackHalf, frontR, frontZ);
    const frontLeftWheel = makeWheelSpinGroup(frontTire, false, 1);
    frontLeftKnuckle.add(frontLeftWheel, new THREE.Mesh(frontFenderGeo, chassisMat));

    const frontRightKnuckle = new THREE.Group();
    frontRightKnuckle.position.set(-frontTrackHalf, frontR, frontZ);
    const frontRightWheel = makeWheelSpinGroup(frontTire, false, -1);
    frontRightKnuckle.add(frontRightWheel, new THREE.Mesh(frontFenderGeo, chassisMat));
    wheelsGroup.add(frontLeftKnuckle, frontRightKnuckle);

    // 4. Integrated Bent Dogleg Front-End Loader (FEL) + Braided Hoses + Level Rod + SSQA Quick-Attach Tools
    const felWrap = new THREE.Group();
    felWrap.name = 'tractor_front_loader';
    root.add(felWrap);

    const felTowerZ = 0.24;
    const felTowerTopY = 1.62;
    const armSpanX = 0.50;
    const boomReach = 1.66;
    const kneeZ = boomReach * 0.54;
    const kneeY = -0.05;
    const tipZ = boomReach;
    const tipY = -0.78;

    const felTowerParts: THREE.BufferGeometry[] = [];
    const mastShape = new THREE.Shape();
    mastShape.moveTo(-0.13, 0.72);
    mastShape.lineTo(0.14, 0.72);
    mastShape.lineTo(0.11, felTowerTopY + 0.04);
    mastShape.quadraticCurveTo(0, felTowerTopY + 0.12, -0.09, felTowerTopY + 0.04);
    mastShape.closePath();
    for (const s of [-1, 1]) {
      const m = extrudeSideProfileYZ(mastShape, 0.088, 0.007, 10);
      m.translate(s * armSpanX, 0, felTowerZ);
      felTowerParts.push(m);
    }
    const felTowerGeo = mergeStaticGeometries(felTowerParts);
    disposables.push(felTowerGeo);
    felWrap.add(new THREE.Mesh(felTowerGeo, chassisMat));

    const felBoomPivot = new THREE.Group();
    felBoomPivot.position.set(0, felTowerTopY, felTowerZ);
    felWrap.add(felBoomPivot);

    const armShape = new THREE.Shape();
    armShape.moveTo(-0.07, 0.07);
    armShape.lineTo(kneeZ + 0.05, kneeY + 0.08);
    armShape.lineTo(tipZ + 0.03, tipY + 0.05);
    armShape.quadraticCurveTo(tipZ + 0.05, tipY - 0.05, tipZ - 0.05, tipY - 0.05);
    armShape.lineTo(kneeZ - 0.05, kneeY - 0.11);
    armShape.lineTo(-0.07, -0.08);
    armShape.closePath();

    const boomParts: THREE.BufferGeometry[] = [];
    const boomLineParts: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const a = extrudeSideProfileYZ(armShape, 0.076, 0.007, 12);
      a.translate(s * armSpanX, 0, 0);
      boomParts.push(a);

      // Hydraulic steel line + looping jumper hose down loader arm
      boomLineParts.push(
        makeHydraulicHoseGeo(
          [
            new THREE.Vector3(s * (armSpanX - 0.055), 0.04, 0.06),
            new THREE.Vector3(s * (armSpanX - 0.055), kneeY + 0.05, kneeZ),
            new THREE.Vector3(s * (armSpanX - 0.055), tipY + 0.14, tipZ - 0.18),
          ],
          0.012,
          12,
        ),
      );
    }
    const torqueTube = new THREE.CylinderGeometry(0.050, 0.050, armSpanX * 2, 12);
    torqueTube.rotateZ(Math.PI / 2);
    torqueTube.translate(0, (kneeY + tipY) * 0.52, (kneeZ + tipZ) * 0.52);
    boomParts.push(torqueTube);

    const felBoomGeo = mergeStaticGeometries(boomParts);
    const felLineGeo = mergeStaticGeometries(boomLineParts);
    disposables.push(felBoomGeo, felLineGeo);
    const felBoomMesh = new THREE.Mesh(felBoomGeo, bodyMat);
    felBoomMesh.castShadow = true;
    felBoomPivot.add(felBoomMesh, new THREE.Mesh(felLineGeo, steelMat));

    const felBucketPivot = new THREE.Group();
    felBucketPivot.position.set(0, tipY, tipZ);
    const toolParts = buildTractorFrontToolParts(frontTool, 1.72);
    disposables.push(toolParts.chassisGeo, toolParts.bodyGeo, toolParts.steelGeo);
    const tChMesh = new THREE.Mesh(toolParts.chassisGeo, chassisMat);
    tChMesh.castShadow = true;
    felBucketPivot.add(
      tChMesh,
      new THREE.Mesh(toolParts.bodyGeo, bodyMat),
      new THREE.Mesh(toolParts.steelGeo, steelMat),
    );
    if (toolParts.accentGeo) {
      disposables.push(toolParts.accentGeo);
      felBucketPivot.add(new THREE.Mesh(toolParts.accentGeo, accentMat));
    }
    felBoomPivot.add(felBucketPivot);

    const pinTower = new THREE.Object3D();
    pinTower.position.set(0, 1.04, felTowerZ + 0.06);
    felWrap.add(pinTower);
    const pinBoomMid = new THREE.Object3D();
    pinBoomMid.position.set(0, kneeY - 0.12, kneeZ - 0.06);
    felBoomPivot.add(pinBoomMid);
    const felLiftRig: TwinCylinderRig = createSymmetricTwinCylinderRig(
      armSpanX,
      0.040,
      chassisMat,
      steelMat,
      chromeMat,
      felWrap,
      pinTower,
      pinBoomMid,
      disposables,
    );

    const pinArmCurl = new THREE.Object3D();
    pinArmCurl.position.set(0, kneeY + 0.12, kneeZ + 0.02);
    felBoomPivot.add(pinArmCurl);
    const pinBucketLug = new THREE.Object3D();
    pinBucketLug.position.set(0, 0.42, -0.04);
    felBucketPivot.add(pinBucketLug);
    const felCurlRig: TwinCylinderRig = createSymmetricTwinCylinderRig(
      armSpanX,
      0.034,
      chassisMat,
      steelMat,
      chromeMat,
      felWrap,
      pinArmCurl,
      pinBucketLug,
      disposables,
    );

    // 5. Integrated Rear ISO 730 3-Point Hitch + Bell-Shielded 540 RPM PTO + Upgraded Rear Implement
    const rearHitchWrap = new THREE.Group();
    rearHitchWrap.name = 'tractor_rear_hitch';
    rearHitchWrap.position.set(0, rearR, rearZ - 0.34);
    root.add(rearHitchWrap);

    const ptoSpin = new THREE.Group();
    ptoSpin.position.set(0, -0.14, 0);
    const ptoGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.56, 8);
    ptoGeo.rotateX(Math.PI / 2);
    ptoGeo.translate(0, 0, -0.28);
    disposables.push(ptoGeo);
    ptoSpin.add(new THREE.Mesh(ptoGeo, rimMat));
    rearHitchWrap.add(ptoSpin);

    let tillerRotorSpin: THREE.Group | null = null;
    if (rearImpl < 3) {
      const linkParts: THREE.BufferGeometry[] = [];
      for (const s of [-1, 1]) {
        const lowArm = new THREE.BoxGeometry(0.044, 0.072, 0.62);
        lowArm.translate(s * 0.32, -0.22, -0.31);
        linkParts.push(lowArm);
      }
      const topLink = new THREE.CylinderGeometry(0.026, 0.026, 0.62, 8);
      topLink.rotateX(Math.PI / 2);
      topLink.translate(0, 0.24, -0.31);
      linkParts.push(topLink);
      const linkGeo = mergeStaticGeometries(linkParts);
      disposables.push(linkGeo);
      rearHitchWrap.add(new THREE.Mesh(linkGeo, chassisMat));

      const implPivot = new THREE.Group();
      implPivot.position.set(0, -0.22, -0.62);
      const implParts = buildTractorRearImplementParts(rearImpl, 1.56);
      disposables.push(implParts.bodyGeo, implParts.chassisGeo, implParts.steelGeo);
      const ibMesh = new THREE.Mesh(implParts.bodyGeo, bodyMat);
      ibMesh.castShadow = true;
      implPivot.add(
        ibMesh,
        new THREE.Mesh(implParts.chassisGeo, chassisMat),
        new THREE.Mesh(implParts.steelGeo, steelMat),
      );
      if (implParts.rotorGeo) {
        disposables.push(implParts.rotorGeo);
        tillerRotorSpin = new THREE.Group();
        tillerRotorSpin.position.set(0, -0.08, -0.44);
        tillerRotorSpin.add(new THREE.Mesh(implParts.rotorGeo, steelMat));
        implPivot.add(tillerRotorSpin);
      }
      rearHitchWrap.add(implPivot);
    }

    const setLoaderPose = (liftPct: number, curlDeg: number) => {
      const f = THREE.MathUtils.clamp(liftPct, 0, 100) / 100;
      felBoomPivot.rotation.x = THREE.MathUtils.lerp(0.16, -0.62, f);
      felBucketPivot.rotation.x = -felBoomPivot.rotation.x * 0.88 + THREE.MathUtils.degToRad(curlDeg);
      root.updateMatrixWorld(true);
      solveSymmetricTwinCylinderRig(felLiftRig);
      solveSymmetricTwinCylinderRig(felCurlRig);
    };

    const setAckermannSteer = (steerDeg: number) => {
      const { leftRad, rightRad } = solveAckermannAngles(steerDeg, wheelbase, frontTrackHalf * 2);
      frontLeftKnuckle.rotation.y = leftRad;
      frontRightKnuckle.rotation.y = rightRad;
      steerWheelPivot.rotation.y = THREE.MathUtils.degToRad(steerDeg) * 2.4;
    };

    const applyExplode = (explodeM: number) => {
      cabGroup.position.y = explodeM * 0.45;
      felWrap.position.z = explodeM * 0.48;
      rearHitchWrap.position.z = rearZ - 0.34 - explodeM * 0.48;
      rearLeftWheel.position.x = rearTrackHalf + explodeM * 0.35;
      rearRightWheel.position.x = -rearTrackHalf - explodeM * 0.35;
      frontLeftKnuckle.position.x = frontTrackHalf + explodeM * 0.35;
      frontRightKnuckle.position.x = -frontTrackHalf - explodeM * 0.35;
      setLoaderPose(baseLiftPct, -6);
    };

    setAckermannSteer(10);
    applyExplode(recipe.constructionTiers.explodeM);

    // Live Bench Spin: Ackermann Front Steer + Tire Roll + Spinning Cooling Fan + FEL Lift/Curl + PTO + Strobe
    root.userData.stepBenchSpin = (dt: number, elapsed: number) => {
      const steerSweep = Math.sin(elapsed * 0.9) * 24;
      setAckermannSteer(steerSweep);

      const linSpeed = 1.45;
      rearLeftWheel.rotation.x += (linSpeed / rearR) * dt;
      rearRightWheel.rotation.x += (linSpeed / rearR) * dt;
      frontLeftWheel.rotation.x += (linSpeed / frontR) * dt;
      frontRightWheel.rotation.x += (linSpeed / frontR) * dt;

      radFanSpin.rotation.z += dt * 16.0;
      ptoSpin.rotation.z += dt * 11.0;
      if (tillerRotorSpin) tillerRotorSpin.rotation.x += dt * 7.5;
      beaconSpin.rotation.y += dt * 7.5;

      const animLift = 16 + (Math.sin(elapsed * 1.1) * 0.5 + 0.5) * 52;
      const animCurl = Math.cos(elapsed * 1.1) * 20;
      setLoaderPose(animLift, animCurl);
    };

    return {
      root,
      vrmAnchors: buildTractorCompleteVrmAnchors(wheelbase, recipe.constructionTiers.explodeM),
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        applyExplode(explodeM);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Upgraded Utility Tractor v8
  const wb = params.wheelbase ?? 2.30;
  const chGeo = new THREE.BoxGeometry(0.72, 0.78, wb + 0.6);
  const cabGeo = new THREE.BoxGeometry(1.18, 1.32, 1.16);
  const rearWGeo = new THREE.CylinderGeometry(0.76, 0.76, 0.44, 20);
  rearWGeo.rotateZ(Math.PI / 2);
  const frontWGeo = new THREE.CylinderGeometry(0.51, 0.51, 0.32, 18);
  frontWGeo.rotateZ(Math.PI / 2);
  const felGeo = new THREE.BoxGeometry(1.72, 0.52, 0.72);
  const hitchGeo = new THREE.BoxGeometry(1.52, 0.48, 0.62);
  const beaconGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10);
  disposables.push(chGeo, cabGeo, rearWGeo, frontWGeo, felGeo, hitchGeo, beaconGeo);

  const chassis = new THREE.Group();
  chassis.name = 'tractor_chassis_hood';
  const chMesh = new THREE.Mesh(chGeo, primaryMat);
  chMesh.position.set(0, 1.05, 0.1);
  chassis.add(chMesh);

  const cab = new THREE.Group();
  cab.name = 'tractor_cab_rops';
  const cabMesh = new THREE.Mesh(cabGeo, secondaryMat);
  cabMesh.position.set(0, 1.85 + recipe.constructionTiers.explodeM * 0.45, -wb * 0.34);
  cab.add(cabMesh);

  const beacon = new THREE.Group();
  beacon.name = 'tractor_beacon_spin';
  beacon.position.set(0.42, 2.62, -wb * 0.44);
  beacon.add(new THREE.Mesh(beaconGeo, accentMat));
  cab.add(beacon);

  const wheels = new THREE.Group();
  wheels.name = 'tractor_wheels_spin';
  for (const s of [-1, 1]) {
    const rw = new THREE.Mesh(rearWGeo, secondaryMat);
    rw.position.set(s * 0.78, 0.76, -wb * 0.44);
    const fw = new THREE.Mesh(frontWGeo, secondaryMat);
    fw.position.set(s * 0.74, 0.51, wb * 0.56);
    wheels.add(rw, fw);
  }

  const fel = new THREE.Group();
  fel.name = 'tractor_front_loader';
  const felMesh = new THREE.Mesh(felGeo, primaryMat);
  felMesh.position.set(0, 0.85, wb * 0.85 + recipe.constructionTiers.explodeM * 0.48);
  fel.add(felMesh);

  const hitch = new THREE.Group();
  hitch.name = 'tractor_rear_hitch';
  const hitchMesh = new THREE.Mesh(hitchGeo, secondaryMat);
  hitchMesh.position.set(0, 0.56, -wb * 0.75 - recipe.constructionTiers.explodeM * 0.48);
  hitch.add(hitchMesh);

  root.add(chassis, cab, wheels, fel, hitch);
  const update = (dt: number, _elapsed: number) => {
    beacon.rotation.y += dt * 7.5;
  };`,
};
