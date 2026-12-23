import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import {
  createHeavyEquipmentTextures,
  extrudeSideProfileYZ,
  makeBoltedFlangeRingGeo,
} from './heavyEquipmentMath';

export function buildTractorRearImplementParts(
  impType: number,
  widthW: number,
): {
  bodyGeo: THREE.BufferGeometry;
  chassisGeo: THREE.BufferGeometry;
  steelGeo: THREE.BufferGeometry;
  rotorGeo: THREE.BufferGeometry | null;
} {
  const bodyParts: THREE.BufferGeometry[] = [];
  const chassisParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];
  const rotorParts: THREE.BufferGeometry[] = [];

  // Welded ISO Category-II A-Frame 3-Point Mast + Top-Link Clevis Plates + Lower Hitch Pins
  for (const side of [-1, 1]) {
    const strut = new THREE.BoxGeometry(0.052, 0.62, 0.065);
    strut.rotateZ(-side * 0.36);
    strut.translate(side * 0.22, 0.28, -0.05);
    bodyParts.push(strut);

    const lowerPin = new THREE.CylinderGeometry(0.022, 0.022, 0.14, 10);
    lowerPin.rotateZ(Math.PI / 2);
    lowerPin.translate(side * 0.37, 0.02, -0.05);
    steelParts.push(lowerPin);

    const topClevis = new THREE.BoxGeometry(0.024, 0.14, 0.12);
    topClevis.translate(side * 0.048, 0.56, -0.05);
    bodyParts.push(topClevis);
  }
  const mastCross = new THREE.BoxGeometry(0.72, 0.072, 0.072);
  mastCross.translate(0, 0.02, -0.05);
  chassisParts.push(mastCross);

  if (impType === 0) {
    // 3-Bottom Helical Moldboard Furrow Plow + Rolling Steel Coulter Discs + Tail Gauge Wheel
    const spine = new THREE.BoxGeometry(0.12, 0.12, 1.44);
    spine.rotateY(0.35);
    spine.translate(0.08, 0.12, -0.66);
    bodyParts.push(spine);

    for (let b = 0; b < 3; b++) {
      const bx = -0.32 + b * 0.33;
      const bz = -0.36 - b * 0.36;
      const shank = new THREE.BoxGeometry(0.058, 0.44, 0.092);
      shank.translate(bx, -0.08, bz);
      chassisParts.push(shank);

      // Curved moldboard wing + polished furrow share blade
      const moldShape = new THREE.Shape();
      moldShape.moveTo(0, 0);
      moldShape.quadraticCurveTo(0.18, 0.08, 0.32, 0.26);
      moldShape.lineTo(0.28, 0.30);
      moldShape.quadraticCurveTo(0.12, 0.12, -0.04, 0.04);
      moldShape.closePath();
      const mold = extrudeSideProfileYZ(moldShape, 0.26, 0.005, 10);
      mold.rotateY(0.62);
      mold.translate(bx + 0.05, -0.30, bz - 0.14);
      steelParts.push(mold);

      // Rolling serrated trash-cutting coulter disc ahead of each plow bottom
      const coulter = new THREE.CylinderGeometry(0.16, 0.16, 0.016, 16);
      coulter.rotateZ(Math.PI / 2);
      coulter.translate(bx - 0.05, -0.18, bz + 0.20);
      steelParts.push(coulter);
      const coulterArm = new THREE.BoxGeometry(0.032, 0.28, 0.042);
      coulterArm.translate(bx - 0.05, -0.02, bz + 0.20);
      chassisParts.push(coulterArm);
    }

    // Rear Depth-Control Tail Wheel
    const tailWheel = new THREE.CylinderGeometry(0.15, 0.15, 0.07, 14);
    tailWheel.rotateZ(Math.PI / 2);
    tailWheel.translate(0.42, -0.22, -1.24);
    chassisParts.push(tailWheel);
  } else if (impType === 1) {
    // Sculpted Curved-Deck PTO Rotary Soil Tiller + Chain-Drive Gearcase + Spring-Loaded Rear Leveling Board
    const hoodShape = new THREE.Shape();
    hoodShape.moveTo(-0.14, -0.10);
    hoodShape.lineTo(-0.14, 0.18);
    hoodShape.quadraticCurveTo(-0.42, 0.28, -0.74, 0.16);
    hoodShape.lineTo(-0.78, -0.06);
    hoodShape.lineTo(-0.72, -0.08);
    hoodShape.lineTo(-0.68, 0.12);
    hoodShape.quadraticCurveTo(-0.42, 0.21, -0.20, 0.12);
    hoodShape.lineTo(-0.20, -0.10);
    hoodShape.closePath();
    bodyParts.push(extrudeSideProfileYZ(hoodShape, widthW * 0.94, 0.006, 16));

    // Hinged rear trailing leveling flap + twin spring-loaded downforce rods
    const trailBoard = new THREE.BoxGeometry(widthW * 0.92, 0.28, 0.032);
    trailBoard.rotateX(0.32);
    trailBoard.translate(0, -0.10, -0.82);
    bodyParts.push(trailBoard);
    for (const sx of [-widthW * 0.30, widthW * 0.30]) {
      const springRod = new THREE.CylinderGeometry(0.024, 0.024, 0.30, 8);
      springRod.rotateX(-0.45);
      springRod.translate(sx, 0.10, -0.74);
      steelParts.push(springRod);
    }

    // Cast-iron center bevel gearbox + cooling ribs + lateral driveshaft tube + oil-bath side chain case
    const gearbox = new THREE.BoxGeometry(0.24, 0.26, 0.28);
    gearbox.translate(0, 0.28, -0.34);
    chassisParts.push(gearbox);

    const driveTube = new THREE.CylinderGeometry(0.056, 0.056, widthW * 0.48, 12);
    driveTube.rotateZ(Math.PI / 2);
    driveTube.translate(widthW * 0.24, 0.26, -0.34);
    chassisParts.push(driveTube);

    const chainCase = new THREE.BoxGeometry(0.11, 0.48, 0.28);
    chainCase.translate(widthW * 0.49, 0.06, -0.40);
    chassisParts.push(chainCase);
    const caseBolts = makeBoltedFlangeRingGeo(0.10, 8, 0.011, 0.13, 'x');
    caseBolts.translate(widthW * 0.50, -0.08, -0.44);
    steelParts.push(caseBolts);

    for (const side of [-1, 1]) {
      const skid = new THREE.BoxGeometry(0.042, 0.24, 0.62);
      skid.translate(side * (widthW * 0.47), -0.16, -0.46);
      steelParts.push(skid);
    }

    // Spinning Heavy Rotor Shaft with Flanged Hubs & Curved L-Shaped Forged Bolo Tines!
    const axle = new THREE.CylinderGeometry(0.054, 0.054, widthW * 0.88, 12);
    axle.rotateZ(Math.PI / 2);
    rotorParts.push(axle);

    for (let s = -4; s <= 4; s++) {
      const fx = s * (widthW * 0.092);
      const flange = new THREE.CylinderGeometry(0.11, 0.11, 0.022, 10);
      flange.rotateZ(Math.PI / 2);
      flange.translate(fx, 0, 0);
      rotorParts.push(flange);

      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + s * 0.42;
        const shank = new THREE.BoxGeometry(0.024, 0.18, 0.048);
        shank.rotateX(ang);
        shank.translate(fx, Math.cos(ang) * 0.13, Math.sin(ang) * 0.13);
        rotorParts.push(shank);

        // Bent L-tip soil-slicing bolo blade
        const bendSide = (k & 1) === 0 ? 1 : -1;
        const tip = new THREE.BoxGeometry(0.068, 0.022, 0.048);
        tip.rotateX(ang);
        tip.translate(fx + bendSide * 0.028, Math.cos(ang) * 0.22, Math.sin(ang) * 0.22);
        rotorParts.push(tip);
      }
    }
  } else {
    // Heavy Ripper-Shank Box Grader Blade with Curved Moldboard, Lock-Pin Shanks & Dual Cutting Edges
    const moldShape = new THREE.Shape();
    moldShape.moveTo(-0.52, 0.22);
    moldShape.quadraticCurveTo(-0.66, 0.0, -0.54, -0.24);
    moldShape.lineTo(-0.48, -0.24);
    moldShape.quadraticCurveTo(-0.58, 0.0, -0.46, 0.22);
    moldShape.closePath();
    bodyParts.push(extrudeSideProfileYZ(moldShape, widthW * 0.96, 0.005, 12));

    for (const side of [-1, 1]) {
      const endPlate = new THREE.BoxGeometry(0.048, 0.46, 0.56);
      endPlate.translate(side * (widthW * 0.47), -0.02, -0.34);
      bodyParts.push(endPlate);
    }
    const bar = new THREE.BoxGeometry(widthW * 0.92, 0.10, 0.10);
    bar.translate(0, 0.10, -0.26);
    chassisParts.push(bar);

    const cutEdge = new THREE.BoxGeometry(widthW * 0.96, 0.075, 0.032);
    cutEdge.translate(0, -0.22, -0.52);
    steelParts.push(cutEdge);

    for (let r = -2; r <= 2; r++) {
      const rx = r * (widthW * 0.17);
      const ripper = new THREE.BoxGeometry(0.036, 0.42, 0.062);
      ripper.translate(rx, -0.10, -0.25);
      steelParts.push(ripper);

      const tooth = new THREE.ConeGeometry(0.026, 0.10, 4);
      tooth.rotateX(Math.PI * 0.68);
      tooth.translate(rx, -0.30, -0.21);
      chassisParts.push(tooth);
    }
  }

  return {
    bodyGeo: mergeStaticGeometries(bodyParts),
    chassisGeo: mergeStaticGeometries(chassisParts),
    steelGeo: mergeStaticGeometries(steelParts.length ? steelParts : [new THREE.BoxGeometry(0.02, 0.02, 0.02)]),
    rotorGeo: rotorParts.length ? mergeStaticGeometries(rotorParts) : null,
  };
}

export const TRACTOR_THREE_POINT_PTO_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'tractor_3pt_pto',
  shortLabel: '3-Pt Hitch & PTO',
  name: 'ISO 730 3-Point Hitch, Rockshaft, SCV Remotes & 540 RPM PTO Implement Rig',
  category: 'Heavy Equipment',
  description:
    'Decomposed & upgraded from TRACTORCAD: sculpted cast-iron rear differential & axle trumpet housings with bolted inspection cover, 4 hydraulic SCV remote ports, swinging drawbar clevis, optional ASAE Cat-II Quick-Hitch A-frame, U-jointed 540 RPM Cardan PTO driveline with bell shields, and curved-deck Rotary Tiller, Helical Plow, or Ripper Box Blade.',
  sliders: [
    {
      key: 'rearImplement',
      label: 'Rear Implement',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Plow' },
        { value: 1, label: 'Tiller' },
        { value: 2, label: 'Box Blade' },
      ],
    },
    {
      key: 'livery',
      label: 'Fleet Paint',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Ag Green' },
        { value: 1, label: 'Orange' },
        { value: 2, label: 'Crimson' },
      ],
    },
    {
      key: 'quickHitch',
      label: 'Coupler Type',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 1, label: 'Quick-H' },
        { value: 0, label: 'Cat-II' },
      ],
    },
    { key: 'implementWidth', label: 'Working Width', min: 1.45, max: 2.35, step: 0.05, unit: 'm' },
    { key: 'hitchLiftPct', label: '3-Pt Lift Pos', min: 0, max: 100, step: 2, unit: '%' },
    { key: 'draftSpan', label: 'Draft Link Span', min: 0.65, max: 0.96, step: 0.02, unit: 'm' },
    { key: 'ptoSpeed', label: 'PTO RPM Scale', min: 0.5, max: 2.0, step: 0.1 },
  ],
  presets: [
    {
      id: 'hitch_rotary_tiller',
      label: '540 RPM PTO Rotary Tiller',
      recipe: {
        version: '1.0.0',
        name: 'ISO 730 3-Point Hitch & 540 RPM PTO Rotary Soil Tiller',
        seed: 7210,
        family: 'custom_asset',
        customAssetId: 'tractor_3pt_pto',
        presetId: 'hitch_rotary_tiller',
        geometryParams: { rearImplement: 1, livery: 1, quickHitch: 1, implementWidth: 1.85, hitchLiftPct: 24, draftSpan: 0.78, ptoSpeed: 1.0 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.014, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#ea580c',
          accentColor: '#facc15',
          roughness: 0.36,
          metalness: 0.42,
          clearcoat: 0.4,
          normalStrength: 0.42,
          wear: 0.16,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 380, friction: 0.6, restitution: 0.1, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 230, resonance: 0.78, decaySec: 0.46 },
        vrmAnchors: [{ id: 'pto_output', role: 'strap_mount', position: [0, 0.52, 0.12], rotationEuler: [0, 0, 0] }],
      },
    },
    {
      id: 'hitch_moldboard_plow',
      label: '3-Bottom Moldboard Plow',
      recipe: {
        version: '1.0.0',
        name: 'ISO 730 3-Point Hitch & 3-Bottom Furrow Moldboard Plow',
        seed: 7254,
        family: 'custom_asset',
        customAssetId: 'tractor_3pt_pto',
        presetId: 'hitch_moldboard_plow',
        geometryParams: { rearImplement: 0, livery: 0, quickHitch: 0, implementWidth: 1.75, hitchLiftPct: 20, draftSpan: 0.76, ptoSpeed: 1.0 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.014, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#1e7a34',
          accentColor: '#facc15',
          roughness: 0.38,
          metalness: 0.45,
          clearcoat: 0.35,
          normalStrength: 0.44,
          wear: 0.2,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 340, friction: 0.62, restitution: 0.08, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 215, resonance: 0.76, decaySec: 0.48 },
        vrmAnchors: [{ id: 'pto_output', role: 'strap_mount', position: [0, 0.52, 0.12], rotationEuler: [0, 0, 0] }],
      },
    },
    {
      id: 'hitch_box_grader',
      label: 'Heavy Ripper Box Grader',
      recipe: {
        version: '1.0.0',
        name: 'ISO 730 3-Point Hitch & Ripper-Shank Box Grader Blade',
        seed: 7298,
        family: 'custom_asset',
        customAssetId: 'tractor_3pt_pto',
        presetId: 'hitch_box_grader',
        geometryParams: { rearImplement: 2, livery: 2, quickHitch: 1, implementWidth: 2.05, hitchLiftPct: 28, draftSpan: 0.82, ptoSpeed: 1.0 },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.014, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#b91c1c',
          accentColor: '#facc15',
          roughness: 0.4,
          metalness: 0.48,
          clearcoat: 0.3,
          normalStrength: 0.45,
          wear: 0.18,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 420, friction: 0.6, restitution: 0.08, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 200, resonance: 0.78, decaySec: 0.5 },
        vrmAnchors: [{ id: 'pto_output', role: 'strap_mount', position: [0, 0.52, 0.12], rotationEuler: [0, 0, 0] }],
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_TractorThreePointPto_Asset';

    const g = recipe.geometryParams;
    const impType = Math.max(0, Math.min(2, Math.round(g.rearImplement ?? 1)));
    const liveryIdx = Math.max(0, Math.min(2, Math.round(g.livery ?? 0)));
    const hasQuickHitch = Math.round(g.quickHitch ?? 1) === 1;
    const impW = THREE.MathUtils.clamp(g.implementWidth ?? 1.85, 1.4, 2.4);
    const baseLiftPct = THREE.MathUtils.clamp(g.hitchLiftPct ?? 24, 0, 100);
    const draftSpan = THREE.MathUtils.clamp(g.draftSpan ?? 0.78, 0.6, 1.0);
    const ptoSpeed = THREE.MathUtils.clamp(g.ptoSpeed ?? 1.0, 0.4, 2.2);

    const disposables: Array<{ dispose: () => void }> = [];
    const tex = createHeavyEquipmentTextures(recipe.seed, disposables);
    const bodyColors = [0x1e7a34, 0xea580c, 0xb91c1c];
    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColors[liveryIdx],
      roughness: 0.32,
      metalness: 0.30,
      bumpMap: tex.enamelBump,
      bumpScale: 0.008,
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.56,
      metalness: 0.64,
      bumpMap: tex.diamondBump,
      bumpScale: 0.006,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x454e5d, roughness: 0.38, metalness: 0.82 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.16, metalness: 0.95 });
    const ptoShieldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.34,
      metalness: 0.24,
      bumpMap: tex.enamelBump,
      bumpScale: 0.005,
    });
    disposables.push(bodyMat, chassisMat, steelMat, chromeMat, ptoShieldMat);

    // TIER 0: Sculpted Cast-Iron Rear Differential, Axle Trumpets, SCV Remotes & Swinging Drawbar
    const housingTier = new THREE.Group();
    housingTier.name = 'hitch_rockshaft_housing';

    const houseParts: THREE.BufferGeometry[] = [];
    const houseSteelParts: THREE.BufferGeometry[] = [];

    const diffCase = new THREE.BoxGeometry(0.56, 0.66, 0.44);
    diffCase.translate(0, 0.54, 0.22);
    houseParts.push(diffCase);

    // Tapered left/right cast-iron axle trumpet housings + bolted wheel hub flanges
    for (const side of [-1, 1]) {
      const trumpet = new THREE.CylinderGeometry(0.11, 0.17, 0.38, 16);
      trumpet.rotateZ(side * (Math.PI / 2));
      trumpet.translate(side * 0.42, 0.52, 0.22);
      houseParts.push(trumpet);

      const flange = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 16);
      flange.rotateZ(Math.PI / 2);
      flange.translate(side * 0.61, 0.52, 0.22);
      houseParts.push(flange);

      const flangeBolts = makeBoltedFlangeRingGeo(0.12, 8, 0.012, 0.06, 'x');
      flangeBolts.translate(side * 0.62, 0.52, 0.22);
      houseSteelParts.push(flangeBolts);
    }

    // Bolted rear PTO inspection cover + top hydraulic rockshaft housing + master PTO shield
    const ptoCover = new THREE.CylinderGeometry(0.16, 0.16, 0.06, 16);
    ptoCover.rotateX(Math.PI / 2);
    ptoCover.translate(0, 0.54, -0.01);
    houseParts.push(ptoCover);
    const coverBolts = makeBoltedFlangeRingGeo(0.13, 8, 0.011, 0.08, 'z');
    coverBolts.translate(0, 0.54, -0.02);
    houseSteelParts.push(coverBolts);

    const ptoGuard = new THREE.CylinderGeometry(0.11, 0.11, 0.14, 12, 1, false, -Math.PI * 0.5, Math.PI);
    ptoGuard.rotateX(Math.PI / 2);
    ptoGuard.translate(0, 0.58, -0.08);
    houseSteelParts.push(ptoGuard);

    // Upper Rockshaft Cylinder Case + Splined Cross-Shaft + 4 Hydraulic SCV Remote Quick-Coupler Bank
    const rockCase = new THREE.BoxGeometry(0.52, 0.18, 0.34);
    rockCase.translate(0, 0.90, 0.18);
    const rockshaft = new THREE.CylinderGeometry(0.062, 0.062, 0.86, 14);
    rockshaft.rotateZ(Math.PI / 2);
    rockshaft.translate(0, 0.90, 0.10);
    houseParts.push(rockCase, rockshaft);

    const scvManifold = new THREE.BoxGeometry(0.24, 0.12, 0.12);
    scvManifold.translate(0.18, 0.86, -0.02);
    houseParts.push(scvManifold);
    for (let p = 0; p < 4; p++) {
      const port = new THREE.CylinderGeometry(0.018, 0.018, 0.07, 8);
      port.rotateX(Math.PI / 2);
      port.translate(0.10 + p * 0.052, 0.86, -0.09);
      houseSteelParts.push(port);
    }

    // Lower Swinging Drawbar Clevis with Vertical Hitch Pin + Grounded Workshop Stand
    const drawbar = new THREE.BoxGeometry(0.09, 0.042, 0.42);
    drawbar.translate(0, 0.30, -0.14);
    const drawPin = new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8);
    drawPin.translate(0, 0.32, -0.30);
    houseSteelParts.push(drawbar, drawPin);

    const standBase = new THREE.BoxGeometry(0.84, 0.06, 0.56);
    standBase.translate(0, 0.03, 0.22);
    for (const sx of [-0.26, 0.26]) {
      const leg = new THREE.BoxGeometry(0.12, 0.32, 0.24);
      leg.translate(sx, 0.19, 0.22);
      houseParts.push(leg);
    }
    houseParts.push(standBase);

    const houseGeo = mergeStaticGeometries(houseParts);
    const houseSteelGeo = mergeStaticGeometries(houseSteelParts);
    disposables.push(houseGeo, houseSteelGeo);
    const houseMesh = new THREE.Mesh(houseGeo, chassisMat);
    houseMesh.castShadow = true;
    housingTier.add(houseMesh, new THREE.Mesh(houseSteelGeo, steelMat));

    // Spinning 540 RPM PTO Splined Output Stub + Dual U-Joint Yokes + Bell-Cone Yellow Safety Shield
    const ptoSpin = new THREE.Group();
    ptoSpin.name = 'pto_shaft_spin';
    ptoSpin.position.set(0, 0.54, -0.04);

    const ptoMetalParts: THREE.BufferGeometry[] = [];
    const stub = new THREE.CylinderGeometry(0.038, 0.038, 0.18, 6);
    stub.rotateX(Math.PI / 2);
    stub.translate(0, 0, -0.06);
    const frontYoke = new THREE.BoxGeometry(0.085, 0.085, 0.09);
    frontYoke.translate(0, 0, -0.14);
    ptoMetalParts.push(stub, frontYoke);

    if (impType === 1) {
      const rearYoke = new THREE.BoxGeometry(0.085, 0.085, 0.09);
      rearYoke.translate(0, -0.08, -0.84);
      ptoMetalParts.push(rearYoke);

      const shieldParts: THREE.BufferGeometry[] = [];
      const shieldTube = new THREE.CylinderGeometry(0.052, 0.052, 0.62, 12);
      shieldTube.rotateX(Math.PI / 2 - 0.11);
      shieldTube.translate(0, -0.04, -0.49);
      const bellFront = new THREE.CylinderGeometry(0.054, 0.088, 0.12, 12);
      bellFront.rotateX(Math.PI / 2 - 0.11);
      bellFront.translate(0, -0.01, -0.18);
      const bellRear = new THREE.CylinderGeometry(0.088, 0.054, 0.12, 12);
      bellRear.rotateX(Math.PI / 2 - 0.11);
      bellRear.translate(0, -0.07, -0.79);
      shieldParts.push(shieldTube, bellFront, bellRear);
      const shieldGeo = mergeStaticGeometries(shieldParts);
      disposables.push(shieldGeo);
      ptoSpin.add(new THREE.Mesh(shieldGeo, ptoShieldMat));
    }

    const ptoMetalGeo = mergeStaticGeometries(ptoMetalParts);
    disposables.push(ptoMetalGeo);
    ptoSpin.add(new THREE.Mesh(ptoMetalGeo, chromeMat));

    // TIER 1: Articulated 3-Point Linkage + Optional ASAE Quick-Hitch + Attached Rear Implement
    const hitchPivot = new THREE.Group();
    hitchPivot.name = 'hitch_linkage_pivot';
    hitchPivot.position.set(0, 0.52, -0.02);

    const linkChassisParts: THREE.BufferGeometry[] = [];
    const linkChromeParts: THREE.BufferGeometry[] = [];

    for (const side of [-1, 1]) {
      const draftArm = new THREE.BoxGeometry(0.046, 0.092, 0.82);
      draftArm.rotateY(side * 0.06);
      draftArm.translate(side * (draftSpan * 0.48), -0.08, -0.39);
      linkChassisParts.push(draftArm);

      // Sway stabilizer turnbuckle chains angled inward to axle brackets
      const stab = new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8);
      stab.rotateX(Math.PI / 2);
      stab.rotateY(-side * 0.28);
      stab.translate(side * (draftSpan * 0.56), -0.12, -0.26);
      linkChromeParts.push(stab);

      const upperArm = new THREE.BoxGeometry(0.064, 0.074, 0.34);
      upperArm.translate(side * (draftSpan * 0.46), 0.36, -0.14);
      linkChassisParts.push(upperArm);

      // Threaded turnbuckle leveling lift rod with center adjustment collar
      const liftRod = new THREE.CylinderGeometry(0.020, 0.020, 0.46, 8);
      liftRod.translate(side * (draftSpan * 0.46), 0.14, -0.26);
      const collar = new THREE.CylinderGeometry(0.032, 0.032, 0.14, 6);
      collar.translate(side * (draftSpan * 0.46), 0.14, -0.26);
      linkChromeParts.push(liftRod, collar);
    }

    // Center telescoping top link with hex turnbuckle sleeve
    const topLink = new THREE.CylinderGeometry(0.024, 0.024, 0.78, 10);
    topLink.rotateX(Math.PI / 2);
    topLink.translate(0, 0.30, -0.38);
    const topSleeve = new THREE.CylinderGeometry(0.038, 0.038, 0.24, 6);
    topSleeve.rotateX(Math.PI / 2);
    topSleeve.translate(0, 0.30, -0.38);
    linkChromeParts.push(topLink, topSleeve);

    // Optional ASAE Category-II Welded Quick-Hitch Frame with Top J-Hook & Lower Latch Hooks
    if (hasQuickHitch) {
      const qhTop = new THREE.BoxGeometry(draftSpan + 0.08, 0.08, 0.08);
      qhTop.translate(0, 0.36, -0.74);
      linkChassisParts.push(qhTop);
      for (const s of [-1, 1]) {
        const qhLeg = new THREE.BoxGeometry(0.075, 0.52, 0.08);
        qhLeg.translate(s * (draftSpan * 0.48), 0.14, -0.74);
        linkChassisParts.push(qhLeg);

        const releaseHandle = new THREE.BoxGeometry(0.024, 0.16, 0.024);
        releaseHandle.rotateZ(s * 0.35);
        releaseHandle.translate(s * (draftSpan * 0.48), 0.44, -0.74);
        linkChromeParts.push(releaseHandle);
      }
    }

    const lChGeo = mergeStaticGeometries(linkChassisParts);
    const lCrGeo = mergeStaticGeometries(linkChromeParts);
    disposables.push(lChGeo, lCrGeo);
    hitchPivot.add(new THREE.Mesh(lChGeo, chassisMat), new THREE.Mesh(lCrGeo, chromeMat));

    // Mounted Rear Implement
    const impGroup = new THREE.Group();
    impGroup.position.set(0, -0.08, -0.80);
    const impParts = buildTractorRearImplementParts(impType, impW);
    disposables.push(impParts.bodyGeo, impParts.chassisGeo, impParts.steelGeo);
    const impBodyMesh = new THREE.Mesh(impParts.bodyGeo, bodyMat);
    impBodyMesh.castShadow = true;
    impGroup.add(
      impBodyMesh,
      new THREE.Mesh(impParts.chassisGeo, chassisMat),
      new THREE.Mesh(impParts.steelGeo, steelMat),
    );

    const tillerRotor = new THREE.Group();
    tillerRotor.name = 'tiller_rotor_spin';
    tillerRotor.position.set(0, -0.14, -0.45);
    if (impParts.rotorGeo) {
      disposables.push(impParts.rotorGeo);
      const rMesh = new THREE.Mesh(impParts.rotorGeo, steelMat);
      rMesh.castShadow = true;
      tillerRotor.add(rMesh);
    }
    impGroup.add(tillerRotor);
    hitchPivot.add(impGroup);

    root.add(housingTier, ptoSpin, hitchPivot);

    const applyPose = (liftPct: number, explodeM: number) => {
      const frac = THREE.MathUtils.clamp(liftPct, 0, 100) / 100;
      hitchPivot.rotation.x = THREE.MathUtils.lerp(-0.18, 0.42, frac);
      housingTier.position.z = explodeM * 0.45;
      impGroup.position.z = -0.80 - explodeM * 0.55;
    };
    applyPose(baseLiftPct, recipe.constructionTiers.explodeM);

    let lastExplode = recipe.constructionTiers.explodeM;
    root.userData.stepBenchSpin = (dt: number, elapsed: number) => {
      ptoSpin.rotation.z += dt * 14.0 * ptoSpeed;
      tillerRotor.rotation.x += dt * 12.0 * ptoSpeed;
      const animLift = 15 + (Math.sin(elapsed * 1.5) * 0.5 + 0.5) * 55;
      applyPose(animLift, lastExplode);
    };

    return {
      root,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        lastExplode = explodeM;
        applyPose(baseLiftPct, explodeM);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },

  generateThreeModuleBody: () => `  // Custom Parametric Asset: ISO 730 3-Point Hitch & 540 RPM PTO Rig
  const impW = params.implementWidth ?? 1.85;
  const houseGeo = new THREE.BoxGeometry(0.64, 0.66, 0.46);
  const ptoGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.62, 8);
  ptoGeo.rotateX(Math.PI / 2);
  const impGeo = new THREE.BoxGeometry(impW, 0.34, 0.58);
  disposables.push(houseGeo, ptoGeo, impGeo);

  const housingTier = new THREE.Group();
  housingTier.name = 'hitch_rockshaft_housing';
  const h = new THREE.Mesh(houseGeo, secondaryMat);
  h.position.set(0, 0.52, 0.22 + recipe.constructionTiers.explodeM * 0.45);
  housingTier.add(h);

  const ptoSpin = new THREE.Group();
  ptoSpin.name = 'pto_shaft_spin';
  ptoSpin.position.set(0, 0.52, -0.32);
  ptoSpin.add(new THREE.Mesh(ptoGeo, accentMat));

  const hitchPivot = new THREE.Group();
  hitchPivot.name = 'hitch_linkage_pivot';
  hitchPivot.position.set(0, 0.46, -0.86 - recipe.constructionTiers.explodeM * 0.55);
  hitchPivot.add(new THREE.Mesh(impGeo, primaryMat));

  const tillerRotor = new THREE.Group();
  tillerRotor.name = 'tiller_rotor_spin';
  hitchPivot.add(tillerRotor);

  root.add(housingTier, ptoSpin, hitchPivot);
  const update = (dt: number, _elapsed: number) => { ptoSpin.rotation.z += dt * 12; };`,
};
