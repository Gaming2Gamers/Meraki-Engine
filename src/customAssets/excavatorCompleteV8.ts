import * as THREE from 'three';
import { VrmAnchor } from '../types/recipe';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import {
  createHeavyEquipmentTextures,
  extrudeSideProfileYZ,
  makeChamferedBoxGeo,
  makeSquareStrutGeo,
} from './heavyEquipmentMath';
import { buildCrawlerUndercarriage } from './excavatorTrackDrive';
import { buildGooseneckBoomAssembly } from './excavatorBoomBucket';

function buildExcavatorCompleteVrmAnchors(
  slewDeg: number,
  explodeM = 0,
  slewBaseY = 0.896,
): VrmAnchor[] {
  const slewRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(slewDeg, -180, 180));
  const cosY = Math.cos(slewRad);
  const sinY = Math.sin(slewRad);
  const houseY = slewBaseY + explodeM * 0.42;
  const cabX = 0.58;
  const cabBaseY = 0.24;
  const r4 = (v: number) => Number(v.toFixed(4));
  const toRootPos = (lx: number, ly: number, lz: number): [number, number, number] => [
    r4(lx * cosY + lz * sinY),
    r4(houseY + ly),
    r4(-lx * sinY + lz * cosY),
  ];
  const rotEuler: [number, number, number] = [0, r4(slewRad), 0];

  return [
    {
      id: 'operator_seat',
      role: 'sit_bone',
      occupant: 'rider',
      position: toRootPos(cabX, cabBaseY + 0.41, 0.24),
      rotationEuler: rotEuler,
    },
    {
      id: 'iso_stick_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      position: toRootPos(cabX - 0.24, cabBaseY + 0.64, 0.46),
      rotationEuler: rotEuler,
    },
    {
      id: 'iso_stick_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: toRootPos(cabX + 0.24, cabBaseY + 0.64, 0.46),
      rotationEuler: rotEuler,
    },
    {
      id: 'cab_pedal_l',
      role: 'foot_rest_l',
      occupant: 'rider',
      position: toRootPos(cabX - 0.16, cabBaseY + 0.12, 0.62),
      rotationEuler: rotEuler,
    },
    {
      id: 'cab_pedal_r',
      role: 'foot_rest_r',
      occupant: 'rider',
      position: toRootPos(cabX + 0.16, cabBaseY + 0.12, 0.62),
      rotationEuler: rotEuler,
    },
    {
      id: 'excavator_work_sightline',
      role: 'look_target',
      position: toRootPos(cabX, cabBaseY + 0.86, 2.20),
      rotationEuler: rotEuler,
    },
  ];
}

export const EXCAVATOR_COMPLETE_V8_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'excavator_complete_v8',
  shortLabel: 'Tracked Excavator v8',
  name: 'Upgraded Tracked Hydraulic Excavator v8 (Instanced Grousers, X-Ray Diesel Bay & FOPS Cab)',
  category: 'Heavy Equipment',
  description:
    'Built back up and upgraded from EXCAVATORCAD: 80 instanced triple-grouser track shoes with rotary swivel manifold & 10-bolt final drives, gusseted dozer blade with hoses, 360° slewing house with hazard-chevron counterweight, perforated engine doors, Solid/Ghost X-Ray inline-6 turbo-diesel & spinning fan + axial-piston hydraulic pumps, panoramic cab with optional FOPS steel demolition guard, wiper, mirrors, glowing telemetry HUD, curved Gooseneck Monoboom, hydraulic quick-coupler, and 4-bar dogbone linkage.',
  sliders: [
    {
      key: 'attachmentType',
      label: 'Work Attachment',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Bucket' },
        { value: 1, label: 'Ditch' },
        { value: 2, label: '+Thumb' },
        { value: 3, label: 'Breaker' },
      ],
    },
    {
      key: 'cabGuard',
      label: 'Cab Armor',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Std Cab' },
        { value: 1, label: 'FOPS Cage' },
      ],
    },
    {
      key: 'hoodView',
      label: 'Engine Bay View',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Solid' },
        { value: 1, label: 'Ghost' },
      ],
    },
    {
      key: 'livery',
      label: 'Fleet Finish',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Yellow' },
        { value: 1, label: 'Teal' },
        { value: 2, label: 'Orange' },
        { value: 3, label: 'Carbon' },
      ],
    },
    {
      key: 'dozerMode',
      label: 'Backfill Blade',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 1, label: '+Dozer' },
        { value: 0, label: 'Clean' },
      ],
    },
    { key: 'slewDeg', label: 'House Slew Yaw', min: -180, max: 180, step: 5, unit: '°' },
    { key: 'boomDeg', label: 'Boom Elevation', min: 18, max: 56, step: 2, unit: '°' },
    { key: 'stickDeg', label: 'Dipper Stick', min: -116, max: -46, step: 2, unit: '°' },
  ],
  presets: [
    {
      id: 'exv8_earthmover_yellow',
      label: '30T Earthmover Yellow',
      recipe: {
        version: '1.0.0',
        name: 'Tracked Hydraulic Excavator v8 — 30T Earthmover Yellow',
        seed: 7604,
        family: 'custom_asset',
        customAssetId: 'excavator_complete_v8',
        presetId: 'exv8_earthmover_yellow',
        geometryParams: {
          attachmentType: 0,
          cabGuard: 0,
          dozerMode: 1,
          hoodView: 0,
          livery: 0,
          slewDeg: 22,
          boomDeg: 28,
          stickDeg: -84,
          bucketDeg: -42,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#eab308',
          accentColor: '#1f2937',
          roughness: 0.34,
          metalness: 0.36,
          clearcoat: 0.42,
          normalStrength: 0.42,
          wear: 0.14,
          emissiveIntensity: 0.8,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 21500, friction: 0.88, restitution: 0.04, windStrength: 0, damping: 0.48 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 132, resonance: 0.72, decaySec: 0.62 },
        vrmAnchors: buildExcavatorCompleteVrmAnchors(22),
      },
    },
    {
      id: 'exv8_teal_xray_grading',
      label: 'Teal X-Ray Ditch Grader',
      recipe: {
        version: '1.0.0',
        name: 'Tracked Excavator v8 — Ghost Engine-Bay Grading Spec',
        seed: 7648,
        family: 'custom_asset',
        customAssetId: 'excavator_complete_v8',
        presetId: 'exv8_teal_xray_grading',
        geometryParams: {
          attachmentType: 1,
          cabGuard: 0,
          dozerMode: 1,
          hoodView: 1,
          livery: 1,
          slewDeg: -22,
          boomDeg: 32,
          stickDeg: -92,
          bucketDeg: -28,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#0f766e',
          accentColor: '#38bdf8',
          roughness: 0.34,
          metalness: 0.42,
          clearcoat: 0.4,
          normalStrength: 0.4,
          wear: 0.12,
          emissiveIntensity: 0.8,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 20400, friction: 0.86, restitution: 0.04, windStrength: 0, damping: 0.48 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 138, resonance: 0.74, decaySec: 0.58 },
        vrmAnchors: buildExcavatorCompleteVrmAnchors(-22),
      },
    },
    {
      id: 'exv8_elysium_demolition',
      label: 'ELYSIUM FOPS Demolition',
      recipe: {
        version: '1.0.0',
        name: 'ELYSIUM Carbon Tracked Excavator v8 — FOPS Cage & Demolition Thumb',
        seed: 7692,
        family: 'custom_asset',
        customAssetId: 'excavator_complete_v8',
        presetId: 'exv8_elysium_demolition',
        geometryParams: {
          attachmentType: 2,
          cabGuard: 1,
          dozerMode: 0,
          hoodView: 0,
          livery: 3,
          slewDeg: 14,
          boomDeg: 34,
          stickDeg: -90,
          bucketDeg: -36,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1b2230',
          accentColor: '#f59e0b',
          roughness: 0.28,
          metalness: 0.62,
          clearcoat: 0.55,
          normalStrength: 0.42,
          wear: 0.1,
          emissiveIntensity: 0.9,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 22800, friction: 0.9, restitution: 0.04, windStrength: 0, damping: 0.5 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 128, resonance: 0.78, decaySec: 0.62 },
        vrmAnchors: buildExcavatorCompleteVrmAnchors(14),
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_ExcavatorCompleteV8_Asset';

    const g = recipe.geometryParams;
    const attachmentType = Math.max(0, Math.min(3, Math.round(g.attachmentType ?? 0)));
    const hasFopsGuard = Math.round(g.cabGuard ?? 0) === 1;
    const hasDozer = Math.round(g.dozerMode ?? 1) === 1;
    const ghostHood = Math.round(g.hoodView ?? 0) === 1;
    const liveryIdx = Math.max(0, Math.min(3, Math.round(g.livery ?? 0)));
    const baseSlewDeg = THREE.MathUtils.clamp(g.slewDeg ?? 22, -180, 180);
    const baseBoomDeg = THREE.MathUtils.clamp(g.boomDeg ?? 28, 16, 58);
    const baseStickDeg = THREE.MathUtils.clamp(g.stickDeg ?? -84, -118, -44);
    const baseBucketDeg = THREE.MathUtils.clamp(g.bucketDeg ?? -42, -88, 28);

    const disposables: Array<{ dispose: () => void }> = [];
    const tex = createHeavyEquipmentTextures(recipe.seed, disposables);
    const bodyColors = [0xeab308, 0x0f766e, 0xea580c, 0x1a2230];
    const accentColors = [0x1f2937, 0x38bdf8, 0xfacc15, 0xf59e0b];

    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColors[liveryIdx],
      roughness: 0.32,
      metalness: liveryIdx === 3 ? 0.56 : 0.34,
      bumpMap: tex.enamelBump,
      bumpScale: 0.008,
    });
    const hoodMat = new THREE.MeshStandardMaterial({
      color: bodyColors[liveryIdx],
      roughness: 0.30,
      metalness: liveryIdx === 3 ? 0.52 : 0.32,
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
    const chevronMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.chevronMap,
      roughness: 0.38,
      metalness: 0.18,
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1d232b,
      roughness: 0.58,
      metalness: 0.66,
      bumpMap: tex.diamondBump,
      bumpScale: 0.006,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x525d6d, roughness: 0.38, metalness: 0.84 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2eaf4, roughness: 0.14, metalness: 0.96 });
    const engineMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.64 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColors[liveryIdx],
      roughness: 0.38,
      metalness: 0.58,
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
    const hudScreenMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x34d399,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.18,
    });
    disposables.push(
      bodyMat,
      hoodMat,
      grilleMat,
      chevronMat,
      chassisMat,
      steelMat,
      chromeMat,
      engineMat,
      accentMat,
      glassMat,
      emissiveMat,
      hudScreenMat,
      amberMat,
    );

    // 1. Upgraded Crawler Track Undercarriage (Instanced 80 Grousers + Swivel Joint + 10-Bolt Final Drives + Dozer)
    const undercarriage = buildCrawlerUndercarriage({
      trackLen: 3.15,
      trackGauge: 2.12,
      shoeW: 0.54,
      shoeStyle: 0,
      hasDozer,
      dozerLiftPct: 24,
      bodyMat,
      chassisMat,
      steelMat,
      chromeMat,
      accentMat,
      disposables,
    });
    root.add(undercarriage.root);

    // 2. 360° Slewing Upper House, Hazard-Chevron Counterweight, Perforated Louvers, X-Ray Engine & FOPS Cab
    const houseSlew = new THREE.Group();
    houseSlew.name = 'excavator_house_slew';
    const slewBaseY = undercarriage.slewTopY;
    houseSlew.position.set(0, slewBaseY, 0);
    root.add(houseSlew);

    const houseDeckParts: THREE.BufferGeometry[] = [];
    const houseHoodParts: THREE.BufferGeometry[] = [];
    const houseGrilleParts: THREE.BufferGeometry[] = [];
    const houseChevronParts: THREE.BufferGeometry[] = [];
    const houseSteelParts: THREE.BufferGeometry[] = [];
    const engineParts: THREE.BufferGeometry[] = [];
    const cabGlassParts: THREE.BufferGeometry[] = [];
    const lightParts: THREE.BufferGeometry[] = [];

    const mainDeck = makeChamferedBoxGeo(2.14, 0.24, 2.38, 0.034, 2);
    mainDeck.translate(0, 0.12, -0.18);
    houseDeckParts.push(mainDeck);

    for (const s of [-0.25, 0.25]) {
      const girder = makeChamferedBoxGeo(0.11, 0.68, 1.05, 0.018, 1);
      girder.translate(s, 0.46, 0.42);
      houseDeckParts.push(girder);
    }

    // Cast Rounded Rear Counterweight + High-Vis Hazard Chevron Safety Band + Rear Backup Camera Pod
    const cwShape = new THREE.Shape();
    cwShape.moveTo(-1.42, 0.06);
    cwShape.quadraticCurveTo(-1.54, 0.44, -1.42, 0.90);
    cwShape.lineTo(-0.88, 0.90);
    cwShape.lineTo(-0.88, 0.06);
    cwShape.closePath();
    houseDeckParts.push(extrudeSideProfileYZ(cwShape, 2.12, 0.036, 16));

    const hazardBand = makeChamferedBoxGeo(1.94, 0.18, 0.04, 0.008, 1);
    hazardBand.translate(0, 0.46, -1.48);
    houseChevronParts.push(hazardBand);

    const camPod = makeChamferedBoxGeo(0.14, 0.10, 0.10, 0.016, 1);
    camPod.translate(0, 0.94, -1.36);
    houseSteelParts.push(camPod);

    // Engine Bay Hood & Right-Side Hydraulic Tank Cowling (Solid / Ghost X-Ray!)
    const engineHood = makeChamferedBoxGeo(1.96, 0.72, 1.24, 0.056, 2);
    engineHood.translate(0, 0.60, -0.44);
    houseHoodParts.push(engineHood);

    const rightTankHood = makeChamferedBoxGeo(0.86, 0.66, 1.04, 0.048, 2);
    rightTankHood.translate(-0.60, 0.56, 0.46);
    houseHoodParts.push(rightTankHood);

    // Perforated Engine Bay Side Louver Doors + Top Radiator Cooling Vent Grille
    const sideLouverL = new THREE.BoxGeometry(0.04, 0.44, 0.88);
    sideLouverL.translate(0.99, 0.58, -0.44);
    const sideLouverR = new THREE.BoxGeometry(0.04, 0.44, 0.88);
    sideLouverR.translate(-0.99, 0.58, -0.44);
    const topVent = new THREE.BoxGeometry(0.86, 0.04, 0.68);
    topVent.translate(-0.22, 0.97, -0.42);
    houseGrilleParts.push(sideLouverL, sideLouverR, topVent);

    // Curved Diesel Exhaust Stack + Air Pre-Cleaner Cyclone Dome + Hydraulic Return Filter Cap
    const exhaustPipe = new THREE.CylinderGeometry(0.052, 0.058, 0.82, 12);
    exhaustPipe.translate(-0.46, 1.30, -0.78);
    const exhaustTip = new THREE.CylinderGeometry(0.050, 0.050, 0.16, 10);
    exhaustTip.rotateX(-0.62);
    exhaustTip.translate(-0.46, 1.72, -0.84);
    houseSteelParts.push(exhaustPipe, exhaustTip);

    const airCleaner = new THREE.CylinderGeometry(0.11, 0.09, 0.28, 14);
    airCleaner.translate(0.18, 1.12, -0.78);
    const filterCap = new THREE.CylinderGeometry(0.075, 0.075, 0.10, 12);
    filterCap.translate(-0.58, 0.92, 0.36);
    houseSteelParts.push(airCleaner, filterCap);

    // Perimeter Catwalk Safety Handrails & Right-Front Extended Safety Mirror
    const railPts = [
      [new THREE.Vector3(-0.96, 0.96, -0.82), new THREE.Vector3(-0.96, 1.50, -0.82)],
      [new THREE.Vector3(-0.96, 0.96, 0.72), new THREE.Vector3(-0.96, 1.50, 0.72)],
      [new THREE.Vector3(-0.96, 1.50, -0.82), new THREE.Vector3(-0.96, 1.50, 0.72)],
      [new THREE.Vector3(-0.96, 1.24, -0.82), new THREE.Vector3(-0.96, 1.24, 0.72)],
      [new THREE.Vector3(-0.96, 1.50, 0.72), new THREE.Vector3(-0.42, 1.50, 0.88)],
    ];
    for (const [p1, p2] of railPts) {
      houseSteelParts.push(makeSquareStrutGeo(p1, p2, 0.018));
    }
    const rightMirror = makeChamferedBoxGeo(0.06, 0.24, 0.14, 0.012, 1);
    rightMirror.translate(-0.96, 1.56, 0.76);
    houseDeckParts.push(rightMirror);

    // Upgraded Internal Inline-6 Turbo-Diesel Engine + 6 Header Runners + Main Control Valve + Twin Axial-Piston Pumps (Ghost X-Ray!)
    const block = makeChamferedBoxGeo(0.72, 0.44, 0.92, 0.028, 1);
    block.translate(-0.06, 0.50, -0.44);
    engineParts.push(block);

    const valveCover = makeChamferedBoxGeo(0.46, 0.14, 0.84, 0.020, 1);
    valveCover.translate(-0.06, 0.80, -0.44);
    houseSteelParts.push(valveCover);

    for (let c = 0; c < 6; c++) {
      const runner = new THREE.CylinderGeometry(0.024, 0.024, 0.14, 8);
      runner.rotateZ(Math.PI / 2);
      runner.translate(-0.34, 0.68, -0.76 + c * 0.125);
      houseSteelParts.push(runner);
    }
    const turbo = new THREE.CylinderGeometry(0.11, 0.11, 0.26, 14);
    turbo.rotateZ(Math.PI / 2);
    turbo.translate(-0.46, 0.76, -0.58);
    houseSteelParts.push(turbo);

    // Twin Main Axial-Piston Hydraulic Pumps + 8-Spool Main Control Valve Manifold
    for (const py of [0.38, 0.58]) {
      const hydPump = new THREE.CylinderGeometry(0.11, 0.12, 0.40, 14);
      hydPump.rotateX(Math.PI / 2);
      hydPump.translate(-0.56, py, 0.36);
      engineParts.push(hydPump);
    }
    const spoolValve = makeChamferedBoxGeo(0.32, 0.24, 0.42, 0.020, 1);
    spoolValve.translate(-0.04, 0.42, 0.26);
    houseSteelParts.push(spoolValve);

    // Spinning Internal Side-Mounted Diesel Radiator Cooling Fan
    const radFanSpin = new THREE.Group();
    radFanSpin.position.set(0.62, 0.58, -0.44);
    const fanParts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10).rotateZ(Math.PI / 2)];
    for (let b = 0; b < 6; b++) {
      const ba = (b / 6) * Math.PI * 2;
      const blade = new THREE.BoxGeometry(0.014, 0.24, 0.065);
      blade.rotateY(0.40);
      blade.translate(0, 0.14, 0);
      blade.rotateX(ba);
      fanParts.push(blade);
    }
    const fanGeo = mergeStaticGeometries(fanParts);
    disposables.push(fanGeo);
    radFanSpin.add(new THREE.Mesh(fanGeo, accentMat));
    houseSlew.add(radFanSpin);

    // Forward-Raked Panoramic ROPS Operator Cab + Mirrors + Wiper + Glowing Digital HUD + Optional FOPS Steel Cage
    const cabX = 0.58;
    const cabW = 0.94;
    const cabBaseY = 0.24;
    const cabTopY = 1.72;
    const fBaseZ = 1.02;
    const fTopZ = 0.82;
    const rBaseZ = -0.18;
    const rTopZ = -0.16;

    const cabFloor = makeChamferedBoxGeo(cabW, 0.10, fBaseZ - rBaseZ, 0.018, 1);
    cabFloor.translate(cabX, cabBaseY + 0.05, (fBaseZ + rBaseZ) * 0.5);
    houseDeckParts.push(cabFloor);

    const cabRoof = makeChamferedBoxGeo(cabW + 0.06, 0.11, fTopZ - rTopZ + 0.16, 0.032, 2);
    cabRoof.translate(cabX, cabTopY, (fTopZ + rTopZ) * 0.5 + 0.04);
    houseDeckParts.push(cabRoof);

    const xL = cabX + cabW * 0.47;
    const xR = cabX - cabW * 0.47;
    const pillarPairs = [
      [new THREE.Vector3(xL, cabBaseY + 0.08, fBaseZ), new THREE.Vector3(xL, cabTopY, fTopZ)],
      [new THREE.Vector3(xR, cabBaseY + 0.08, fBaseZ), new THREE.Vector3(xR, cabTopY, fTopZ)],
      [new THREE.Vector3(xL, cabBaseY + 0.08, rBaseZ), new THREE.Vector3(xL, cabTopY, rTopZ)],
      [new THREE.Vector3(xR, cabBaseY + 0.08, rBaseZ), new THREE.Vector3(xR, cabTopY, rTopZ)],
    ];
    for (const [p1, p2] of pillarPairs) {
      houseDeckParts.push(makeSquareStrutGeo(p1, p2, 0.036));
    }

    // Cab Left Side Safety Mirror + Exterior Boarding Grab Bar + Front Windshield Wiper
    const cabMirrorArm = new THREE.BoxGeometry(0.24, 0.024, 0.024);
    cabMirrorArm.translate(xL + 0.12, cabTopY - 0.16, fTopZ + 0.06);
    const cabMirrorHead = makeChamferedBoxGeo(0.055, 0.24, 0.13, 0.012, 1);
    cabMirrorHead.translate(xL + 0.24, cabTopY - 0.26, fTopZ + 0.06);
    const cabWiper = new THREE.BoxGeometry(0.022, 0.52, 0.022);
    cabWiper.rotateZ(0.32);
    cabWiper.translate(cabX + 0.12, cabTopY - 0.34, fTopZ + 0.10);
    const cabGrab = new THREE.BoxGeometry(0.024, 0.68, 0.024);
    cabGrab.translate(xL + 0.05, cabBaseY + 0.72, 0.42);
    houseDeckParts.push(cabMirrorArm, cabMirrorHead, cabWiper, cabGrab);

    // Optional Heavy Demolition FOPS Falling-Object Protective Steel Windshield & Overhead Grille Cage!
    if (hasFopsGuard) {
      for (let r = 0; r < 6; r++) {
        const t = r / 5;
        const gy = THREE.MathUtils.lerp(cabBaseY + 0.24, cabTopY - 0.08, t);
        const gz = THREE.MathUtils.lerp(fBaseZ + 0.08, fTopZ + 0.08, t);
        const hBar = new THREE.BoxGeometry(cabW + 0.02, 0.024, 0.024);
        hBar.translate(cabX, gy, gz);
        houseSteelParts.push(hBar);
      }
      for (const vx of [-0.36, -0.12, 0.12, 0.36]) {
        houseSteelParts.push(
          makeSquareStrutGeo(
            new THREE.Vector3(cabX + vx, cabBaseY + 0.18, fBaseZ + 0.08),
            new THREE.Vector3(cabX + vx, cabTopY - 0.02, fTopZ + 0.08),
            0.014,
          ),
        );
      }
      // Overhead skylight FOPS bars
      for (let k = 0; k < 5; k++) {
        const roofBar = new THREE.BoxGeometry(cabW + 0.08, 0.028, 0.028);
        roofBar.translate(cabX, cabTopY + 0.09, rTopZ + 0.12 + k * 0.22);
        houseSteelParts.push(roofBar);
      }
    }

    // Operator Suspension Seat + Dual ISO/SAE Pilot Joysticks + Floor Track Levers + Red Lockout Lever
    const seatBase = makeChamferedBoxGeo(0.46, 0.14, 0.44, 0.026, 2);
    seatBase.translate(cabX, cabBaseY + 0.34, 0.24);
    const seatBack = makeChamferedBoxGeo(0.44, 0.56, 0.11, 0.024, 2);
    seatBack.rotateX(-0.14);
    seatBack.translate(cabX, cabBaseY + 0.66, 0.04);
    houseDeckParts.push(seatBase, seatBack);

    for (const sx of [-0.24, 0.24]) {
      const pod = makeChamferedBoxGeo(0.11, 0.28, 0.32, 0.018, 1);
      pod.translate(cabX + sx, cabBaseY + 0.42, 0.36);
      houseDeckParts.push(pod);

      const stick = new THREE.CylinderGeometry(0.016, 0.014, 0.24, 8);
      stick.rotateX(0.18);
      stick.translate(cabX + sx, cabBaseY + 0.64, 0.46);
      houseSteelParts.push(stick);
    }
    const lockoutBar = new THREE.BoxGeometry(0.028, 0.04, 0.28);
    lockoutBar.translate(cabX + 0.32, cabBaseY + 0.54, 0.56);
    engineParts.push(lockoutBar);

    for (const lx of [-0.10, 0.10]) {
      const pedalStick = new THREE.CylinderGeometry(0.014, 0.014, 0.54, 8);
      pedalStick.rotateX(-0.22);
      pedalStick.translate(cabX + lx, cabBaseY + 0.42, 0.72);
      houseSteelParts.push(pedalStick);
    }

    // Glowing Green/Cyan Digital Telemetry Machine-Monitor Screen mounted inside front-right cab corner
    const hudScreenGeo = makeChamferedBoxGeo(0.16, 0.12, 0.025, 0.008, 1);
    hudScreenGeo.rotateY(-0.35);
    hudScreenGeo.translate(cabX - 0.28, cabBaseY + 0.74, 0.76);
    disposables.push(hudScreenGeo);

    const windH = Math.hypot(cabTopY - (cabBaseY + 0.14), fBaseZ - fTopZ);
    const windTilt = Math.atan2(fBaseZ - fTopZ, cabTopY - (cabBaseY + 0.14));
    const frontGlass = new THREE.BoxGeometry(cabW - 0.10, windH - 0.06, 0.02);
    frontGlass.rotateX(-windTilt);
    frontGlass.translate(cabX, (cabBaseY + 0.14 + cabTopY) * 0.5, (fBaseZ + fTopZ) * 0.5);
    cabGlassParts.push(frontGlass);

    for (const sx of [xL, xR]) {
      const sideGlass = new THREE.BoxGeometry(0.02, 1.24, 0.96);
      sideGlass.translate(sx, cabBaseY + 0.86, 0.36);
      cabGlassParts.push(sideGlass);
    }

    // Twin Cab Roof LED Worklights + Beacon Mount Base
    for (const lx of [-0.26, 0.26]) {
      const lh = makeChamferedBoxGeo(0.12, 0.08, 0.08, 0.014, 1);
      lh.translate(cabX + lx, cabTopY + 0.06, fTopZ + 0.06);
      houseSteelParts.push(lh);

      const ll = makeChamferedBoxGeo(0.10, 0.06, 0.022, 0.006, 1);
      ll.translate(cabX + lx, cabTopY + 0.06, fTopZ + 0.105);
      lightParts.push(ll);
    }
    const bBase = new THREE.CylinderGeometry(0.055, 0.065, 0.06, 12);
    bBase.translate(cabX, cabTopY + 0.12, rTopZ + 0.12);
    houseDeckParts.push(bBase);

    const houseDeckGeo = mergeStaticGeometries(houseDeckParts);
    const houseHoodGeo = mergeStaticGeometries(houseHoodParts);
    const houseGrilleGeo = mergeStaticGeometries(houseGrilleParts);
    const houseChevronGeo = mergeStaticGeometries(houseChevronParts);
    const houseSteelGeo = mergeStaticGeometries(houseSteelParts);
    const engineGeo = mergeStaticGeometries(engineParts);
    const cabGlassGeo = mergeStaticGeometries(cabGlassParts);
    const lightGeo = mergeStaticGeometries(lightParts);
    disposables.push(
      houseDeckGeo,
      houseHoodGeo,
      houseGrilleGeo,
      houseChevronGeo,
      houseSteelGeo,
      engineGeo,
      cabGlassGeo,
      lightGeo,
    );

    const deckMesh = new THREE.Mesh(houseDeckGeo, chassisMat);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    const hoodMesh = new THREE.Mesh(houseHoodGeo, hoodMat);
    hoodMesh.castShadow = !ghostHood;
    houseSlew.add(
      deckMesh,
      hoodMesh,
      new THREE.Mesh(houseGrilleGeo, grilleMat),
      new THREE.Mesh(houseChevronGeo, chevronMat),
      new THREE.Mesh(houseSteelGeo, steelMat),
      new THREE.Mesh(engineGeo, engineMat),
      new THREE.Mesh(cabGlassGeo, glassMat),
      new THREE.Mesh(lightGeo, emissiveMat),
      new THREE.Mesh(hudScreenGeo, hudScreenMat),
    );

    // Rotating Amber Cab Roof Safety Beacon
    const beaconSpin = new THREE.Group();
    beaconSpin.name = 'excavator_beacon_spin';
    beaconSpin.position.set(cabX, cabTopY + 0.20, rTopZ + 0.12);
    const bDomeGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.11, 12);
    disposables.push(bDomeGeo);
    beaconSpin.add(new THREE.Mesh(bDomeGeo, amberMat));
    houseSlew.add(beaconSpin);

    // 3. Curved Gooseneck Monoboom + Hydraulic Quick-Coupler + Braided Jumper Hoses + 4-Bar Linkage
    const boomAssemblyWrap = new THREE.Group();
    boomAssemblyWrap.name = 'excavator_boom_assembly';
    houseSlew.add(boomAssemblyWrap);

    const boomRig = buildGooseneckBoomAssembly({
      boomLen: 2.65,
      stickLen: 1.56,
      bucketW: 0.84,
      attachmentType,
      hasQuickCoupler: true,
      boomFootParent: boomAssemblyWrap,
      boomFootPos: new THREE.Vector3(0, 0.72, 0.68),
      liftCylBasePos: new THREE.Vector3(0, 0.24, 1.06),
      bodyMat,
      chassisMat,
      steelMat,
      chromeMat,
      emissiveMat,
      disposables,
    });

    const applyPose = (slewDeg: number, boomDeg: number, stickDeg: number, bucketDeg: number) => {
      houseSlew.rotation.y = THREE.MathUtils.degToRad(slewDeg);
      boomRig.updatePose(boomDeg, stickDeg, bucketDeg);
    };

    const applyExplode = (explodeM: number) => {
      undercarriage.setExplode(explodeM);
      houseSlew.position.y = slewBaseY + explodeM * 0.42;
      boomRig.setExplode(explodeM);
      applyPose(baseSlewDeg, baseBoomDeg, baseStickDeg, baseBucketDeg);
    };

    applyPose(baseSlewDeg, baseBoomDeg, baseStickDeg, baseBucketDeg);
    applyExplode(recipe.constructionTiers.explodeM);

    let trackPhase = 0;
    root.userData.stepBenchSpin = (dt: number, elapsed: number) => {
      trackPhase = (trackPhase + dt * 0.08) % 1;
      undercarriage.updateTrackPhase(trackPhase, trackPhase);
      beaconSpin.rotation.y += dt * 7.5;
      radFanSpin.rotation.x += dt * 16.0;

      const ph = elapsed * 0.85;
      const animSlew = baseSlewDeg + Math.sin(ph * 0.5) * 34;
      const animBoom = 30 + Math.sin(ph) * 14;
      const animStick = -86 + Math.cos(ph) * 20;
      const animBucket = -38 + Math.sin(ph - 0.6) * 28;
      applyPose(animSlew, animBoom, animStick, animBucket);
    };

    return {
      root,
      vrmAnchors: buildExcavatorCompleteVrmAnchors(
        baseSlewDeg,
        recipe.constructionTiers.explodeM,
        slewBaseY,
      ),
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        applyExplode(explodeM);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Upgraded Tracked Hydraulic Excavator v8
  const underGeo = new THREE.BoxGeometry(2.45, 0.78, 3.15);
  const houseGeo = new THREE.BoxGeometry(2.14, 0.92, 2.38);
  const boomGeo = new THREE.BoxGeometry(0.32, 0.36, 2.65);
  const beaconGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10);
  disposables.push(underGeo, houseGeo, boomGeo, beaconGeo);

  const underGroup = new THREE.Group();
  underGroup.name = 'excavator_undercarriage';
  const uMesh = new THREE.Mesh(underGeo, secondaryMat);
  uMesh.position.y = 0.39;
  underGroup.add(uMesh);

  const houseSlew = new THREE.Group();
  houseSlew.name = 'excavator_house_slew';
  houseSlew.position.y = 0.90 + recipe.constructionTiers.explodeM * 0.42;
  const hMesh = new THREE.Mesh(houseGeo, primaryMat);
  hMesh.position.y = 0.46;
  houseSlew.add(hMesh);

  const boomWrap = new THREE.Group();
  boomWrap.name = 'excavator_boom_assembly';
  const bMesh = new THREE.Mesh(boomGeo, primaryMat);
  bMesh.position.set(0, 1.35, 1.85);
  bMesh.rotation.x = -0.58;
  boomWrap.add(bMesh);
  houseSlew.add(boomWrap);

  const beaconSpin = new THREE.Group();
  beaconSpin.name = 'excavator_beacon_spin';
  beaconSpin.position.set(0.58, 1.82, 0);
  beaconSpin.add(new THREE.Mesh(beaconGeo, accentMat));
  houseSlew.add(beaconSpin);

  root.add(underGroup, houseSlew);
  const update = (dt: number, elapsed: number) => {
    beaconSpin.rotation.y += dt * 7.5;
    houseSlew.rotation.y = Math.sin(elapsed * 0.5) * 0.55;
  };`,
};
