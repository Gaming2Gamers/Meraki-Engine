import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import {
  createHeavyEquipmentTextures,
  createHydraulicCylinderPair,
  extrudeSideProfileYZ,
  HydraulicCylinderLink,
  makeBoltedFlangeRingGeo,
  makeHydraulicHoseGeo,
  solveHydraulicCylinderLink,
} from './heavyEquipmentMath';

export function buildTractorFrontToolParts(
  toolType: number,
  widthW: number,
): {
  chassisGeo: THREE.BufferGeometry;
  bodyGeo: THREE.BufferGeometry;
  steelGeo: THREE.BufferGeometry;
  accentGeo: THREE.BufferGeometry | null;
} {
  const chassisParts: THREE.BufferGeometry[] = [];
  const bodyParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  // Universal Skid-Steer Quick-Attach (SSQA) Coupler Backplate & Twin Locking Cam Levers
  const ssqaPlate = new THREE.BoxGeometry(1.14, 0.44, 0.045);
  ssqaPlate.translate(0, 0.22, -0.02);
  chassisParts.push(ssqaPlate);
  for (const side of [-1, 1]) {
    const camBox = new THREE.BoxGeometry(0.11, 0.14, 0.08);
    camBox.translate(side * 0.36, 0.42, -0.05);
    chassisParts.push(camBox);

    const lockLever = new THREE.BoxGeometry(0.032, 0.24, 0.032);
    lockLever.rotateZ(side * 0.38);
    lockLever.translate(side * 0.32, 0.54, -0.06);
    accentParts.push(lockLever);

    const ear = new THREE.BoxGeometry(0.055, 0.48, 0.12);
    ear.translate(side * 0.50, 0.22, -0.05);
    steelParts.push(ear);
  }

  if (toolType === 0) {
    // Scooped C-Profile Heavy Earthmoving Material Bucket + Spill Guard + Side Cutters + Bolt-On Teeth
    const shellShape = new THREE.Shape();
    shellShape.moveTo(0.0, 0.50);
    shellShape.lineTo(0.12, 0.55);
    shellShape.lineTo(0.16, 0.50);
    shellShape.lineTo(0.05, 0.45);
    shellShape.quadraticCurveTo(-0.04, 0.16, 0.10, 0.02);
    shellShape.lineTo(0.68, -0.02);
    shellShape.lineTo(0.73, -0.055);
    shellShape.lineTo(0.06, -0.04);
    shellShape.quadraticCurveTo(-0.10, 0.14, -0.04, 0.48);
    shellShape.closePath();
    chassisParts.push(extrudeSideProfileYZ(shellShape, widthW - 0.05, 0.006, 22));

    // Upper serrated anti-spill rock guard bar + rear structural wear pads
    const spillBar = new THREE.BoxGeometry(widthW * 0.94, 0.06, 0.055);
    spillBar.translate(0, 0.56, 0.08);
    bodyParts.push(spillBar);
    for (let k = -2; k <= 2; k++) {
      const wearRunner = new THREE.BoxGeometry(0.08, 0.025, 0.62);
      wearRunner.translate(k * (widthW * 0.19), -0.055, 0.36);
      steelParts.push(wearRunner);
    }

    const cheekShape = new THREE.Shape();
    cheekShape.moveTo(0.0, 0.50);
    cheekShape.lineTo(0.14, 0.53);
    cheekShape.quadraticCurveTo(0.42, 0.28, 0.70, -0.03);
    cheekShape.lineTo(0.06, -0.04);
    cheekShape.quadraticCurveTo(-0.09, 0.14, 0.0, 0.50);
    for (const side of [-1, 1]) {
      const cheek = extrudeSideProfileYZ(cheekShape, 0.030, 0.004, 14);
      cheek.translate(side * (widthW * 0.5 - 0.015), 0, 0);
      bodyParts.push(cheek);

      // Bolt-on side-cutter wear bar along leading cheek bevel
      const sideCutter = new THREE.BoxGeometry(0.024, 0.36, 0.055);
      sideCutter.rotateX(-0.68);
      sideCutter.translate(side * (widthW * 0.5 + 0.006), 0.14, 0.52);
      steelParts.push(sideCutter);
    }

    // Bolt-on reversible hardened cutting edge + 6 forged shank teeth
    const cutEdge = new THREE.BoxGeometry(widthW - 0.02, 0.028, 0.11);
    cutEdge.translate(0, -0.052, 0.68);
    steelParts.push(cutEdge);
    for (let t = 0; t < 6; t++) {
      const u = (t / 5) * 2 - 1;
      const adapter = new THREE.BoxGeometry(0.048, 0.052, 0.10);
      adapter.translate(u * (widthW * 0.42), -0.038, 0.69);
      chassisParts.push(adapter);

      const tooth = new THREE.ConeGeometry(0.030, 0.14, 4);
      tooth.rotateX(Math.PI * 0.52);
      tooth.rotateZ(Math.PI * 0.25);
      tooth.translate(u * (widthW * 0.42), -0.042, 0.78);
      steelParts.push(tooth);
    }
  } else if (toolType === 1) {
    // Industrial Pallet & Bale Forks + Slotted Headache Guard + Fork Carriage Rails
    const carriage = new THREE.BoxGeometry(widthW * 0.88, 0.58, 0.06);
    carriage.translate(0, 0.26, 0.03);
    chassisParts.push(carriage);
    for (const railY of [0.04, 0.48]) {
      const rail = new THREE.BoxGeometry(widthW * 0.88, 0.075, 0.05);
      rail.translate(0, railY, 0.06);
      steelParts.push(rail);
    }
    for (let r = 0; r < 4; r++) {
      const guardBar = new THREE.BoxGeometry(widthW * 0.84, 0.028, 0.028);
      guardBar.translate(0, 0.60 + r * 0.095, 0.03);
      bodyParts.push(guardBar);
    }
    for (const side of [-1, 1]) {
      const post = new THREE.BoxGeometry(0.045, 0.36, 0.045);
      post.translate(side * (widthW * 0.41), 0.74, 0.03);
      bodyParts.push(post);

      const tineV = new THREE.BoxGeometry(0.11, 0.58, 0.048);
      tineV.translate(side * 0.42, 0.26, 0.09);
      const tineH = new THREE.BoxGeometry(0.11, 0.044, 1.08);
      tineH.translate(side * 0.42, -0.01, 0.62);
      const lockPin = new THREE.CylinderGeometry(0.018, 0.018, 0.10, 8);
      lockPin.translate(side * 0.42, 0.58, 0.09);
      steelParts.push(tineV, tineH, lockPin);
    }
  } else if (toolType === 2) {
    // Hydraulic Forestry Log Grapple + Dual Clamp Cylinders + Banded Timber Load
    const cradle = new THREE.BoxGeometry(widthW * 0.90, 0.54, 0.07);
    cradle.translate(0, 0.24, 0.03);
    chassisParts.push(cradle);
    const topCrossTube = new THREE.CylinderGeometry(0.042, 0.042, widthW * 0.86, 12);
    topCrossTube.rotateZ(Math.PI / 2);
    topCrossTube.translate(0, 0.56, 0.12);
    chassisParts.push(topCrossTube);

    for (let k = -2; k <= 2; k++) {
      const jaw = new THREE.BoxGeometry(0.056, 0.058, 0.74);
      jaw.translate(k * (widthW * 0.18), -0.02, 0.38);
      chassisParts.push(jaw);

      const claw = new THREE.TorusGeometry(0.35, 0.036, 8, 16, Math.PI * 0.88);
      claw.rotateY(Math.PI / 2);
      claw.translate(k * (widthW * 0.18), 0.35, 0.35);
      bodyParts.push(claw);
    }
    // Dual hydraulic grapple clamp actuators
    for (const s of [-0.34, 0.34]) {
      const cyl = new THREE.CylinderGeometry(0.036, 0.036, 0.34, 10);
      cyl.rotateX(0.45);
      cyl.translate(s * widthW * 0.5, 0.48, 0.16);
      steelParts.push(cyl);
    }
    const log = new THREE.CylinderGeometry(0.18, 0.20, widthW * 1.12, 16);
    log.rotateZ(Math.PI / 2);
    log.translate(0, 0.20, 0.39);
    accentParts.push(log);
  } else {
    // Angled Municipal Snow Dozer Blade + Twin Trip-Return Coil Springs + End Marker Flags
    const bladeShape = new THREE.Shape();
    bladeShape.absarc(0.26, 0.28, 0.34, Math.PI * 0.65, Math.PI * 1.42, false);
    bladeShape.lineTo(0.28, -0.06);
    const mold = extrudeSideProfileYZ(bladeShape, widthW * 1.12, 0.012, 16);
    mold.rotateY(0.20);
    bodyParts.push(mold);

    const frame = new THREE.BoxGeometry(widthW * 0.82, 0.44, 0.12);
    frame.translate(0, 0.22, -0.01);
    chassisParts.push(frame);

    const edge = new THREE.BoxGeometry(widthW * 1.13, 0.08, 0.035);
    edge.rotateY(0.20);
    edge.translate(0, -0.05, 0.30);
    accentParts.push(edge);

    // Twin trip-return springs + side skid shoes + high-vis fiberglass curb marker whips
    for (const s of [-1, 1]) {
      const spring = new THREE.CylinderGeometry(0.042, 0.042, 0.34, 10);
      spring.rotateX(0.25);
      spring.translate(s * 0.28, 0.26, 0.12);
      steelParts.push(spring);

      const marker = new THREE.CylinderGeometry(0.008, 0.008, 0.44, 6);
      marker.translate(s * (widthW * 0.54), 0.72, 0.18 - s * 0.10);
      accentParts.push(marker);
    }
  }

  return {
    chassisGeo: mergeStaticGeometries(chassisParts),
    bodyGeo: mergeStaticGeometries(bodyParts.length ? bodyParts : [new THREE.BoxGeometry(0.02, 0.02, 0.02)]),
    steelGeo: mergeStaticGeometries(steelParts.length ? steelParts : [new THREE.BoxGeometry(0.02, 0.02, 0.02)]),
    accentGeo: accentParts.length ? mergeStaticGeometries(accentParts) : null,
  };
}

export const TRACTOR_FEL_LOADER_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'tractor_fel_loader',
  shortLabel: 'Tractor FEL Loader',
  name: 'Hydraulic Front-End Loader (FEL), SSQA Coupler & Quick-Attach Tools',
  category: 'Heavy Equipment',
  description:
    'Decomposed & upgraded from TRACTORCAD: tapered mid-mount subframe towers with bolted flanges, one-piece dogleg loader boom, bucket level-indicator rod, 3rd-function diverter manifold with braided rubber hydraulic jumper hoses, SSQA quick-attach plate with locking cam handles, coaxial pin-locked lift/curl cylinders, and 4 quick-attach work tools.',
  sliders: [
    {
      key: 'frontTool',
      label: 'Quick-Attach Tool',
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
    {
      key: 'hydraulicKit',
      label: 'Auxiliary Kit',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 1, label: '3rd-Func' },
        { value: 0, label: 'Standard' },
      ],
    },
    { key: 'boomReach', label: 'Boom Reach Len', min: 1.55, max: 2.35, step: 0.05, unit: 'm' },
    { key: 'toolWidth', label: 'Attachment Width', min: 1.45, max: 2.25, step: 0.05, unit: 'm' },
    { key: 'liftPct', label: 'Hydraulic Lift', min: 0, max: 100, step: 2, unit: '%' },
    { key: 'curlDeg', label: 'Bucket Curl/Dump', min: -40, max: 50, step: 2, unit: '°' },
  ],
  presets: [
    {
      id: 'fel_earth_bucket',
      label: 'Ag-Green Earth Bucket',
      recipe: {
        version: '1.0.0',
        name: 'Hydraulic Dogleg Front-End Loader & Toothed Earth Bucket',
        seed: 7104,
        family: 'custom_asset',
        customAssetId: 'tractor_fel_loader',
        presetId: 'fel_earth_bucket',
        geometryParams: { frontTool: 0, livery: 0, hydraulicKit: 1, boomReach: 1.95, toolWidth: 1.85, liftPct: 30, curlDeg: -6 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.016, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#1e7a34',
          accentColor: '#facc15',
          roughness: 0.34,
          metalness: 0.38,
          clearcoat: 0.45,
          normalStrength: 0.4,
          wear: 0.14,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 540, friction: 0.58, restitution: 0.1, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 195, resonance: 0.78, decaySec: 0.52 },
        vrmAnchors: [{ id: 'subframe_mount', role: 'strap_mount', position: [0, 0.32, -0.75], rotationEuler: [0, 0, 0] }],
      },
    },
    {
      id: 'fel_forestry_grapple',
      label: 'Forestry Hydraulic Log Grapple',
      recipe: {
        version: '1.0.0',
        name: 'Forestry Loader Boom & Hydraulic Log Grapple with Timber',
        seed: 7148,
        family: 'custom_asset',
        customAssetId: 'tractor_fel_loader',
        presetId: 'fel_forestry_grapple',
        geometryParams: { frontTool: 2, livery: 1, hydraulicKit: 1, boomReach: 2.05, toolWidth: 1.90, liftPct: 44, curlDeg: 8 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.016, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#ea580c',
          accentColor: '#855836',
          roughness: 0.38,
          metalness: 0.42,
          clearcoat: 0.35,
          normalStrength: 0.45,
          wear: 0.18,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 620, friction: 0.62, restitution: 0.08, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 185, resonance: 0.76, decaySec: 0.54 },
        vrmAnchors: [{ id: 'subframe_mount', role: 'strap_mount', position: [0, 0.32, -0.75], rotationEuler: [0, 0, 0] }],
      },
    },
    {
      id: 'fel_pallet_forks',
      label: 'Industrial Pallet & Bale Forks',
      recipe: {
        version: '1.0.0',
        name: 'Quick-Attach Pallet Forks & Obsidian Dogleg Loader Rig',
        seed: 7192,
        family: 'custom_asset',
        customAssetId: 'tractor_fel_loader',
        presetId: 'fel_pallet_forks',
        geometryParams: { frontTool: 1, livery: 2, hydraulicKit: 0, boomReach: 1.85, toolWidth: 1.70, liftPct: 20, curlDeg: 0 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.016, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1b2230',
          accentColor: '#f59e0b',
          roughness: 0.32,
          metalness: 0.55,
          clearcoat: 0.5,
          normalStrength: 0.4,
          wear: 0.1,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 480, friction: 0.56, restitution: 0.1, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 210, resonance: 0.8, decaySec: 0.48 },
        vrmAnchors: [{ id: 'subframe_mount', role: 'strap_mount', position: [0, 0.32, -0.75], rotationEuler: [0, 0, 0] }],
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_TractorFelLoader_Asset';

    const g = recipe.geometryParams;
    const toolType = Math.max(0, Math.min(3, Math.round(g.frontTool ?? 0)));
    const liveryIdx = Math.max(0, Math.min(2, Math.round(g.livery ?? 0)));
    const has3rdFunc = Math.round(g.hydraulicKit ?? 1) === 1;
    const boomReach = THREE.MathUtils.clamp(g.boomReach ?? 1.95, 1.5, 2.45);
    const toolW = THREE.MathUtils.clamp(g.toolWidth ?? 1.85, 1.4, 2.35);
    const baseLiftPct = THREE.MathUtils.clamp(g.liftPct ?? 30, 0, 100);
    const baseCurlDeg = THREE.MathUtils.clamp(g.curlDeg ?? -6, -45, 55);

    const disposables: Array<{ dispose: () => void }> = [];
    const tex = createHeavyEquipmentTextures(recipe.seed, disposables);
    const bodyColors = [0x1e7a34, 0xea580c, 0x18202c];
    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColors[liveryIdx],
      roughness: 0.32,
      metalness: 0.30,
      bumpMap: tex.enamelBump,
      bumpScale: 0.008,
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1d232b,
      roughness: 0.54,
      metalness: 0.64,
      bumpMap: tex.diamondBump,
      bumpScale: 0.006,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x454e5d, roughness: 0.38, metalness: 0.82 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2eaf4, roughness: 0.14, metalness: 0.96 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: 0x12151a, roughness: 0.84, metalness: 0.08 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: toolType === 2 ? 0x855836 : 0xfacc15,
      roughness: toolType === 2 ? 0.86 : 0.32,
      metalness: toolType === 2 ? 0.04 : 0.36,
    });
    disposables.push(bodyMat, chassisMat, steelMat, chromeMat, hoseMat, accentMat);

    const armSpanX = 0.52;
    const towerTopY = 1.06;

    // TIER 0: Mid-Mount Subframe Cradle, Twin Tapered Mast Towers & 3rd-Function Diverter Valve
    const towersTier = new THREE.Group();
    towersTier.name = 'fel_subframe_towers';
    const mastParts: THREE.BufferGeometry[] = [];
    const mastPinParts: THREE.BufferGeometry[] = [];

    const mastShape = new THREE.Shape();
    mastShape.moveTo(-0.15, 0.0);
    mastShape.lineTo(0.17, 0.0);
    mastShape.lineTo(0.13, towerTopY + 0.06);
    mastShape.quadraticCurveTo(0.0, towerTopY + 0.14, -0.11, towerTopY + 0.06);
    mastShape.closePath();

    const crossBeam = new THREE.BoxGeometry(armSpanX * 2 + 0.16, 0.16, 0.26);
    crossBeam.translate(0, 0.08, 0.0);
    mastParts.push(crossBeam);

    // Hydraulic 3rd-function diverter valve manifold + 4 color-coded quick-disconnect ports
    const valveBlock = new THREE.BoxGeometry(0.28, 0.14, 0.18);
    valveBlock.translate(0, 0.22, 0.06);
    mastPinParts.push(valveBlock);
    for (let q = -1.5; q <= 1.5; q += 1) {
      const qPort = new THREE.CylinderGeometry(0.018, 0.018, 0.08, 8);
      qPort.translate(q * 0.056, 0.32, 0.06);
      mastPinParts.push(qPort);
    }

    for (const side of [-1, 1]) {
      const mast = extrudeSideProfileYZ(mastShape, 0.098, 0.008, 12);
      mast.translate(side * armSpanX, 0, 0);
      mastParts.push(mast);

      // Gusseted base mounting foot + 4 mounting flange bolts
      const foot = new THREE.BoxGeometry(0.20, 0.05, 0.58);
      foot.translate(side * armSpanX, 0.025, 0.04);
      mastParts.push(foot);

      const bolts = makeBoltedFlangeRingGeo(0.075, 4, 0.014, 0.08, 'y');
      bolts.translate(side * armSpanX, 0.05, 0.04);
      mastPinParts.push(bolts);

      // Welded side parking-stand bracket
      const standTab = new THREE.BoxGeometry(0.04, 0.14, 0.14);
      standTab.translate(side * (armSpanX + 0.06), 0.36, 0.12);
      mastParts.push(standTab);

      for (const [py, pz] of [
        [towerTopY, 0],
        [0.44, 0.08],
      ]) {
        const pin = new THREE.CylinderGeometry(0.038, 0.038, 0.16, 12);
        pin.rotateZ(Math.PI / 2);
        pin.translate(side * armSpanX, py, pz);
        mastPinParts.push(pin);
      }
    }

    const mastGeo = mergeStaticGeometries(mastParts);
    const mastPinGeo = mergeStaticGeometries(mastPinParts);
    disposables.push(mastGeo, mastPinGeo);
    const mastMesh = new THREE.Mesh(mastGeo, chassisMat);
    mastMesh.castShadow = true;
    towersTier.add(mastMesh, new THREE.Mesh(mastPinGeo, steelMat));

    // TIER 1: One-Piece Bent Dogleg Loader Boom Arms + Steel Hardlines + Braided Hoses + Level Rod
    const boomPivot = new THREE.Group();
    boomPivot.name = 'fel_boom_pivot';
    boomPivot.position.set(0, towerTopY, 0);

    const kneeZ = boomReach * 0.54;
    const kneeY = -0.06;
    const tipZ = boomReach;
    const tipY = -0.78;

    const armShape = new THREE.Shape();
    armShape.moveTo(-0.08, 0.08);
    armShape.lineTo(kneeZ + 0.06, kneeY + 0.09);
    armShape.lineTo(tipZ + 0.04, tipY + 0.06);
    armShape.quadraticCurveTo(tipZ + 0.06, tipY - 0.05, tipZ - 0.06, tipY - 0.06);
    armShape.lineTo(kneeZ - 0.06, kneeY - 0.13);
    armShape.lineTo(-0.08, -0.09);
    armShape.quadraticCurveTo(-0.14, 0, -0.08, 0.08);
    armShape.closePath();

    const boomBodyParts: THREE.BufferGeometry[] = [];
    const boomPipeParts: THREE.BufferGeometry[] = [];
    const boomHoseParts: THREE.BufferGeometry[] = [];

    for (const side of [-1, 1]) {
      const arm = extrudeSideProfileYZ(armShape, 0.086, 0.008, 14);
      arm.translate(side * armSpanX, 0, 0);
      boomBodyParts.push(arm);

      const liftEar = new THREE.BoxGeometry(0.10, 0.13, 0.15);
      liftEar.translate(side * armSpanX, kneeY - 0.14, kneeZ - 0.08);
      const curlEar = new THREE.BoxGeometry(0.10, 0.14, 0.15);
      curlEar.translate(side * armSpanX, kneeY + 0.12, kneeZ + 0.02);
      boomBodyParts.push(liftEar, curlEar);

      // Twin steel hydraulic hardlines + clamp blocks along inner dogleg flank
      for (const hOff of [0.03, 0.065]) {
        const pipeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * (armSpanX - 0.056), hOff, 0.08),
          new THREE.Vector3(side * (armSpanX - 0.056), kneeY + hOff, kneeZ),
          new THREE.Vector3(side * (armSpanX - 0.056), tipY + 0.11 + hOff * 0.5, tipZ - 0.22),
        ]);
        boomPipeParts.push(new THREE.TubeGeometry(pipeCurve, 14, 0.011, 7, false));
      }

      // Looping flexible braided rubber jumper hose bridging tower pivot -> boom hardlines
      boomHoseParts.push(
        makeHydraulicHoseGeo(
          [
            new THREE.Vector3(side * (armSpanX - 0.08), -0.22, -0.02),
            new THREE.Vector3(side * (armSpanX - 0.12), -0.04, 0.10),
            new THREE.Vector3(side * (armSpanX - 0.06), 0.05, 0.22),
          ],
          0.014,
          12,
        ),
      );
    }

    // Mechanical Bucket Level-Indicator Rod & Guide Tube along right-hand loader arm (-X)
    const levelTube = new THREE.CylinderGeometry(0.014, 0.014, 0.72, 8);
    levelTube.rotateX(Math.PI / 2 + 0.56);
    levelTube.translate(-armSpanX - 0.062, (kneeY + tipY) * 0.42 + 0.12, (kneeZ + tipZ) * 0.48);
    boomPipeParts.push(levelTube);

    const torqueTube = new THREE.CylinderGeometry(0.058, 0.058, armSpanX * 2, 14);
    torqueTube.rotateZ(Math.PI / 2);
    torqueTube.translate(0, (kneeY + tipY) * 0.52, (kneeZ + tipZ) * 0.52);
    boomBodyParts.push(torqueTube);

    // 3rd-Function Front Auxiliary Flat-Face Quick-Coupler Block + Looping Front Jumper Hoses
    if (has3rdFunc) {
      const auxBlock = new THREE.BoxGeometry(0.18, 0.09, 0.10);
      auxBlock.translate(0, (kneeY + tipY) * 0.52 + 0.09, (kneeZ + tipZ) * 0.52);
      boomPipeParts.push(auxBlock);

      for (const s of [-0.04, 0.04]) {
        boomHoseParts.push(
          makeHydraulicHoseGeo(
            [
              new THREE.Vector3(s, (kneeY + tipY) * 0.52 + 0.12, (kneeZ + tipZ) * 0.52 + 0.04),
              new THREE.Vector3(s * 1.8, (kneeY + tipY) * 0.52 + 0.24, (kneeZ + tipZ) * 0.68),
              new THREE.Vector3(s * 2.2, tipY + 0.28, tipZ - 0.04),
            ],
            0.013,
            12,
          ),
        );
      }
    }

    const boomGeo = mergeStaticGeometries(boomBodyParts);
    const pipeGeo = mergeStaticGeometries(boomPipeParts);
    const hoseGeo = mergeStaticGeometries(boomHoseParts);
    disposables.push(boomGeo, pipeGeo, hoseGeo);
    const boomMesh = new THREE.Mesh(boomGeo, bodyMat);
    boomMesh.castShadow = true;
    boomPivot.add(boomMesh, new THREE.Mesh(pipeGeo, steelMat), new THREE.Mesh(hoseGeo, hoseMat));

    // TIER 2: SSQA Quick-Attach Bucket / Tool Pivot
    const bucketPivot = new THREE.Group();
    bucketPivot.name = 'fel_bucket_pivot';
    bucketPivot.position.set(0, tipY, tipZ);
    const toolParts = buildTractorFrontToolParts(toolType, toolW);
    disposables.push(toolParts.chassisGeo, toolParts.bodyGeo, toolParts.steelGeo);
    const toolChMesh = new THREE.Mesh(toolParts.chassisGeo, chassisMat);
    toolChMesh.castShadow = true;
    bucketPivot.add(
      toolChMesh,
      new THREE.Mesh(toolParts.bodyGeo, bodyMat),
      new THREE.Mesh(toolParts.steelGeo, steelMat),
    );
    if (toolParts.accentGeo) {
      disposables.push(toolParts.accentGeo);
      bucketPivot.add(new THREE.Mesh(toolParts.accentGeo, accentMat));
    }
    boomPivot.add(bucketPivot);

    // TIER 3: Coaxial Pin-Locked Lift & Curl Hydraulic Cylinders
    const cylTier = new THREE.Group();
    cylTier.name = 'fel_cylinders_tier';
    const cylLinks: HydraulicCylinderLink[] = [];

    for (const side of [-1, 1]) {
      const pinTower = new THREE.Object3D();
      pinTower.position.set(side * armSpanX, 0.44, 0.08);
      towersTier.add(pinTower);

      const pinBoomMid = new THREE.Object3D();
      pinBoomMid.position.set(side * armSpanX, kneeY - 0.16, kneeZ - 0.08);
      boomPivot.add(pinBoomMid);

      cylLinks.push(
        createHydraulicCylinderPair(0.044, chassisMat, steelMat, chromeMat, cylTier, pinTower, pinBoomMid, disposables),
      );

      const pinArmCurl = new THREE.Object3D();
      pinArmCurl.position.set(side * armSpanX, kneeY + 0.14, kneeZ + 0.02);
      boomPivot.add(pinArmCurl);

      const pinBucketLug = new THREE.Object3D();
      pinBucketLug.position.set(side * armSpanX, 0.42, -0.04);
      bucketPivot.add(pinBucketLug);

      cylLinks.push(
        createHydraulicCylinderPair(0.038, chassisMat, steelMat, chromeMat, cylTier, pinArmCurl, pinBucketLug, disposables),
      );
    }

    root.add(towersTier, boomPivot, cylTier);

    const setPose = (liftPct: number, curlDeg: number) => {
      const liftFrac = THREE.MathUtils.clamp(liftPct, 0, 100) / 100;
      boomPivot.rotation.x = THREE.MathUtils.lerp(0.18, -0.68, liftFrac);
      bucketPivot.rotation.x = -boomPivot.rotation.x * 0.88 + THREE.MathUtils.degToRad(curlDeg);
      root.updateMatrixWorld(true);
      for (const link of cylLinks) solveHydraulicCylinderLink(link);
    };

    const applyExplode = (explodeM: number) => {
      towersTier.position.z = -explodeM * 0.42;
      boomPivot.position.y = towerTopY + explodeM * 0.25;
      bucketPivot.position.z = tipZ + explodeM * 0.45;
      setPose(baseLiftPct, baseCurlDeg);
    };

    applyExplode(recipe.constructionTiers.explodeM);

    root.userData.stepBenchSpin = (_dt: number, elapsed: number) => {
      const animLift = 18 + (Math.sin(elapsed * 1.4) * 0.5 + 0.5) * 56;
      const animCurl = Math.cos(elapsed * 1.4) * 24;
      setPose(animLift, animCurl);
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Hydraulic Front-End Loader (FEL) & Quick-Attach Tools
  const reach = params.boomReach ?? 1.95;
  const toolW = params.toolWidth ?? 1.85;
  const mastGeo = new THREE.BoxGeometry(0.10, 1.06, 0.24);
  const armGeo = new THREE.BoxGeometry(0.08, 0.14, reach);
  const bucketGeo = new THREE.BoxGeometry(toolW, 0.52, 0.68);
  disposables.push(mastGeo, armGeo, bucketGeo);

  const towersTier = new THREE.Group();
  towersTier.name = 'fel_subframe_towers';
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(mastGeo, secondaryMat);
    m.position.set(s * 0.52, 0.53, -recipe.constructionTiers.explodeM * 0.42);
    towersTier.add(m);
  }

  const boomPivot = new THREE.Group();
  boomPivot.name = 'fel_boom_pivot';
  boomPivot.position.set(0, 1.06 + recipe.constructionTiers.explodeM * 0.25, 0);
  for (const s of [-1, 1]) {
    const a = new THREE.Mesh(armGeo, primaryMat);
    a.position.set(s * 0.52, -0.24, reach * 0.5);
    a.rotation.x = 0.36;
    boomPivot.add(a);
  }

  const bucketPivot = new THREE.Group();
  bucketPivot.name = 'fel_bucket_pivot';
  bucketPivot.position.set(0, -0.78, reach + recipe.constructionTiers.explodeM * 0.45);
  bucketPivot.add(new THREE.Mesh(bucketGeo, secondaryMat));
  boomPivot.add(bucketPivot);

  const cylTier = new THREE.Group();
  cylTier.name = 'fel_cylinders_tier';
  root.add(towersTier, boomPivot, cylTier);
  const update = (_dt: number, _elapsed: number) => {};`,
};
