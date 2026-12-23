import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { DEFAULT_VEHICLE_HARDPOINTS } from './vehicleHardpoints';

function makeAirfoilWingGeo(spanX: number, chordZ: number, camberY: number): THREE.BufferGeometry {
  // Sketch NACA-like cambered motorsport airfoil in (x2d = +Z, y2d = +Y), extrude spanwise along X (det = +1)
  const halfC = chordZ * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(halfC, 0.008); // Leading edge (+Z forward)
  shape.quadraticCurveTo(0.06 * chordZ, camberY * 0.9, -halfC, 0.022); // Upper suction surface
  shape.lineTo(-halfC, 0.012); // Trailing edge gurney lip
  shape.quadraticCurveTo(0.04 * chordZ, -camberY * 1.15, halfC, -0.016); // Cambered lower pressure surface
  shape.quadraticCurveTo(halfC + 0.016, -0.004, halfC, 0.008);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: spanX,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 18,
  });
  geo.translate(0, 0, -spanX * 0.5);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export const AERO_REAR_BUMPER_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'aero_rear_bumper',
  shortLabel: 'Rear Bumper & Aero',
  name: 'Rear Bumper, GT Diffuser, Swan-Neck Wing & Front Splitter Kit',
  category: 'Bodywork & Aero',
  description:
    'Complete wind-tunnel aero and rear-end armor package featuring selectable GT Venturi Diffuser with FIA rain light, Off-Road Swing-Out Spare Tire Carrier, or Rally Valance; chassis-mounted Swan-Neck GT Wing with active DRS pitch (Bench Spin) or Ducktail; plus carbon front splitter, billet strut rods, dive-plane canards, and full-length side skirts.',
  sliders: [
    {
      key: 'rearStyle',
      label: 'Rear Assembly',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'GT Diffuser' },
        { value: 1, label: 'Spare Tire' },
        { value: 2, label: 'Rally' },
      ],
    },
    {
      key: 'wingStyle',
      label: 'Rear Wing',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Swan-Neck' },
        { value: 1, label: 'Ducktail' },
        { value: 2, label: 'No Wing' },
      ],
    },
    {
      key: 'frontAero',
      label: 'Front Splitter',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: '+Canards' },
        { value: 1, label: 'Rear Only' },
      ],
    },
    { key: 'aeroWidth', label: 'Aero Span Width', min: 1.56, max: 2.04, step: 0.04, unit: 'm' },
    { key: 'wingAngle', label: 'Wing AoA Pitch', min: 0, max: 24, step: 2, unit: '°' },
    { key: 'wingHeight', label: 'Upright Height', min: 0.24, max: 0.56, step: 0.04, unit: 'm' },
  ],
  presets: [
    {
      id: 'aero_gt3_time_attack',
      label: 'GT3 Swan-Neck + Full Splitter',
      recipe: {
        version: '1.0.0',
        name: 'GT3 Carbon Swan-Neck Wing, Venturi Diffuser & Splitter Aero Kit',
        seed: 6310,
        family: 'custom_asset',
        customAssetId: 'aero_rear_bumper',
        presetId: 'aero_gt3_time_attack',
        geometryParams: {
          rearStyle: 0,
          wingStyle: 0,
          frontAero: 0,
          aeroWidth: 1.88,
          wingAngle: 12,
          wingHeight: 0.44,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.012, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1a1f27',
          accentColor: '#e03131',
          roughness: 0.22,
          metalness: 0.42,
          clearcoat: 0.9,
          normalStrength: 0.42,
          wear: 0.05,
          emissiveIntensity: 1.2,
          patternScale: 4.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 34, friction: 0.44, restitution: 0.14, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'hollow_wood', baseFreqHz: 310, resonance: 0.62, decaySec: 0.26 },
        vrmAnchors: [
          {
            id: 'exhaust_exit_l',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.exhaustExits.rearExitLeft,
            rotationEuler: [0, 0, 0],
          },
          {
            id: 'exhaust_exit_r',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.exhaustExits.rearExitRight,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'aero_overland_spare_carrier',
      label: 'Off-Road Bumper + Spare Carrier',
      recipe: {
        version: '1.0.0',
        name: 'Tubular Rear Bumper & Swing-Out Beadlock Spare Tire Carrier',
        seed: 6354,
        family: 'custom_asset',
        customAssetId: 'aero_rear_bumper',
        presetId: 'aero_overland_spare_carrier',
        geometryParams: {
          rearStyle: 1,
          wingStyle: 2,
          frontAero: 1,
          aeroWidth: 1.76,
          wingAngle: 6,
          wingHeight: 0.32,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.014, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#252a32',
          accentColor: '#d9483b',
          roughness: 0.56,
          metalness: 0.72,
          clearcoat: 0.1,
          normalStrength: 0.55,
          wear: 0.18,
          emissiveIntensity: 0.6,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 68, friction: 0.55, restitution: 0.12, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 210, resonance: 0.74, decaySec: 0.45 },
        vrmAnchors: [
          {
            id: 'exhaust_exit_l',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.exhaustExits.rearExitLeft,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'aero_tarmac_rally_ducktail',
      label: 'Tarmac Rally + Ducktail Spoiler',
      recipe: {
        version: '1.0.0',
        name: 'Tarmac Rally Valance, Carbon Ducktail & Side Skirts',
        seed: 6398,
        family: 'custom_asset',
        customAssetId: 'aero_rear_bumper',
        presetId: 'aero_tarmac_rally_ducktail',
        geometryParams: {
          rearStyle: 2,
          wingStyle: 1,
          frontAero: 0,
          aeroWidth: 1.72,
          wingAngle: 10,
          wingHeight: 0.3,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.012, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1f252e',
          accentColor: '#f0b429',
          roughness: 0.26,
          metalness: 0.46,
          clearcoat: 0.8,
          normalStrength: 0.42,
          wear: 0.08,
          emissiveIntensity: 1.0,
          patternScale: 3.6,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 30, friction: 0.44, restitution: 0.14, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'hollow_wood', baseFreqHz: 300, resonance: 0.6, decaySec: 0.28 },
        vrmAnchors: [
          {
            id: 'exhaust_exit_l',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.exhaustExits.rearExitLeft,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_AeroRearBumper_Asset';
    root.userData.vehicleHardpoints = DEFAULT_VEHICLE_HARDPOINTS;

    const g = recipe.geometryParams;
    const rearStyle = Math.max(0, Math.min(2, Math.round(g.rearStyle ?? 0)));
    const wingStyle = Math.max(0, Math.min(2, Math.round(g.wingStyle ?? 0)));
    const hasFrontAero = Math.round(g.frontAero ?? 0) === 0;
    const aeroW = THREE.MathUtils.clamp(g.aeroWidth ?? 1.88, 1.5, 2.1);
    const wingAoADeg = THREE.MathUtils.clamp(g.wingAngle ?? 12, 0, 26);
    const wingH = THREE.MathUtils.clamp(g.wingHeight ?? 0.44, 0.22, 0.62);

    const disposables: Array<{ dispose: () => void }> = [];
    const halfW = aeroW * 0.5;
    const kitHalfLen = hasFrontAero ? 0.88 : 0.34;
    const rearZ = -kitHalfLen;

    const carbonMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#1a1f27'),
      roughness: 0.24,
      metalness: 0.38,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const billetMat = new THREE.MeshStandardMaterial({
      color: 0xd0d8e4,
      roughness: 0.22,
      metalness: 0.94,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#e03131'),
      roughness: 0.32,
      metalness: 0.72,
    });
    const rainLightMat = new THREE.MeshStandardMaterial({
      color: 0xff2228,
      emissive: 0xff161c,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.88,
      metalness: 0.06,
    });
    disposables.push(carbonMat, billetMat, accentMat, rainLightMat, rubberMat);

    // =========================================================================
    // TIER 0: REAR BUMPER / VENTURI DIFFUSER / SWING-OUT SPARE TIRE CARRIER
    // =========================================================================
    const rearTier = new THREE.Group();
    rearTier.name = 'rear_bumper_diffuser';

    const rearCarbonParts: THREE.BufferGeometry[] = [];
    const rearBilletParts: THREE.BufferGeometry[] = [];
    const rearAccentParts: THREE.BufferGeometry[] = [];
    const rearRubberParts: THREE.BufferGeometry[] = [];
    const rearGlowParts: THREE.BufferGeometry[] = [];

    if (rearStyle === 0 || rearStyle === 2) {
      // Sculpted Rear Bumper + Venturi Diffuser Floor + Vertical Strake Fins + FIA Rain Light
      const bumperBeam = new THREE.BoxGeometry(aeroW, 0.26, 0.22);
      bumperBeam.translate(0, 0.26, rearZ + 0.08);
      rearCarbonParts.push(bumperBeam);

      for (const side of [-1, 1]) {
        const wrap = new THREE.BoxGeometry(0.14, 0.24, 0.36);
        wrap.translate(side * (halfW - 0.07), 0.25, rearZ + 0.26);
        rearCarbonParts.push(wrap);
      }

      // Angled diffuser ramp + venturi strake fins
      const rampW = aeroW * 0.74;
      const ramp = new THREE.BoxGeometry(rampW, 0.024, 0.42);
      ramp.rotateX(-0.22);
      ramp.translate(0, 0.08, rearZ + 0.2);
      rearCarbonParts.push(ramp);

      const finCount = rearStyle === 0 ? 6 : 4;
      for (let i = 0; i < finCount; i++) {
        const fx = -rampW * 0.44 + (i / (finCount - 1)) * (rampW * 0.88);
        const fin = new THREE.BoxGeometry(0.016, 0.16, 0.36);
        fin.translate(fx, 0.09, rearZ + 0.14);
        rearCarbonParts.push(fin);
      }

      // Twin machined exhaust surround bezels
      for (const side of [-1, 1]) {
        const bezel = new THREE.TorusGeometry(0.052, 0.01, 10, 18);
        bezel.translate(side * 0.36, 0.17, rearZ - 0.032);
        rearBilletParts.push(bezel);
      }

      // Central FIA LED Rain Light + Rear Tow Strap
      const rainBezel = new THREE.BoxGeometry(0.076, 0.056, 0.028);
      rainBezel.translate(0, 0.16, rearZ - 0.03);
      rearBilletParts.push(rainBezel);
      const rainLed = new THREE.BoxGeometry(0.06, 0.04, 0.018);
      rainLed.translate(0, 0.16, rearZ - 0.044);
      rearGlowParts.push(rainLed);

      const towRing = new THREE.TorusGeometry(0.034, 0.008, 8, 16);
      towRing.rotateX(Math.PI / 2);
      towRing.translate(0.56, 0.14, rearZ - 0.05);
      rearAccentParts.push(towRing);
    } else {
      // Off-Road Tubular Rear Bumper + Hinged Swing-Out Beadlock Spare Tire Carrier
      const mainBar = new THREE.CylinderGeometry(0.042, 0.042, aeroW, 14);
      mainBar.rotateZ(Math.PI / 2);
      mainBar.translate(0, 0.22, rearZ + 0.06);
      rearCarbonParts.push(mainBar);

      const plate = new THREE.BoxGeometry(aeroW * 0.88, 0.16, 0.18);
      plate.translate(0, 0.22, rearZ + 0.14);
      rearCarbonParts.push(plate);

      // Recovery Shackle Tabs + D-Rings
      for (const side of [-1, 1]) {
        const tab = new THREE.BoxGeometry(0.026, 0.09, 0.09);
        tab.translate(side * 0.44, 0.22, rearZ - 0.02);
        rearBilletParts.push(tab);
        const shackle = new THREE.TorusGeometry(0.038, 0.01, 8, 16);
        shackle.rotateY(Math.PI / 2);
        shackle.translate(side * 0.44, 0.19, rearZ - 0.06);
        rearAccentParts.push(shackle);
      }

      // Swing-Out Carrier Arm + Pivot Spindle
      const spindle = new THREE.CylinderGeometry(0.032, 0.036, 0.24, 14);
      spindle.translate(halfW * 0.72, 0.32, rearZ - 0.01);
      rearBilletParts.push(spindle);

      const swingArm = new THREE.BoxGeometry(halfW * 0.84, 0.055, 0.055);
      swingArm.translate(halfW * 0.34, 0.38, rearZ - 0.05);
      rearCarbonParts.push(swingArm);

      const mast = new THREE.BoxGeometry(0.065, 0.32, 0.055);
      mast.translate(0, 0.52, rearZ - 0.06);
      rearCarbonParts.push(mast);

      // Mounted Off-Road Spare Tire + Beadlock Rim
      const spareY = 0.64;
      const spareZ = rearZ - 0.2;
      const tireTorus = new THREE.TorusGeometry(0.28, 0.115, 14, 28);
      tireTorus.translate(0, spareY, spareZ);
      rearRubberParts.push(tireTorus);

      // Aggressive outer tread blocks around spare tire
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        const lug = new THREE.BoxGeometry(0.055, 0.032, 0.18);
        lug.rotateZ(ang);
        lug.translate(Math.cos(ang) * 0.395, spareY + Math.sin(ang) * 0.395, spareZ);
        rearRubberParts.push(lug);
      }

      const rimBarrel = new THREE.CylinderGeometry(0.18, 0.18, 0.17, 20);
      rimBarrel.rotateX(Math.PI / 2);
      rimBarrel.translate(0, spareY, spareZ);
      rearBilletParts.push(rimBarrel);

      const beadlockRing = new THREE.TorusGeometry(0.185, 0.016, 10, 24);
      beadlockRing.translate(0, spareY, spareZ - 0.082);
      rearAccentParts.push(beadlockRing);

      const brakeLed = new THREE.BoxGeometry(0.12, 0.032, 0.02);
      brakeLed.translate(0, spareY + 0.42, spareZ + 0.02);
      rearGlowParts.push(brakeLed);
    }

    const rCarbGeo = mergeStaticGeometries(rearCarbonParts);
    const rBillGeo = mergeStaticGeometries(rearBilletParts);
    const rAccGeo = mergeStaticGeometries(rearAccentParts);
    const rGlowGeo = mergeStaticGeometries(rearGlowParts);
    disposables.push(rCarbGeo, rBillGeo, rAccGeo, rGlowGeo);

    const rCarbMesh = new THREE.Mesh(rCarbGeo, carbonMat);
    rCarbMesh.castShadow = true;
    rCarbMesh.receiveShadow = true;
    rearTier.add(
      rCarbMesh,
      new THREE.Mesh(rBillGeo, billetMat),
      new THREE.Mesh(rAccGeo, accentMat),
      new THREE.Mesh(rGlowGeo, rainLightMat),
    );
    if (rearRubberParts.length > 0) {
      const rRubGeo = mergeStaticGeometries(rearRubberParts);
      disposables.push(rRubGeo);
      const rubMesh = new THREE.Mesh(rRubGeo, rubberMat);
      rubMesh.castShadow = true;
      rearTier.add(rubMesh);
    }

    // =========================================================================
    // TIER 1: CHASSIS-MOUNTED SWAN-NECK GT WING OR CARBON DUCKTAIL SPOILER
    // =========================================================================
    const wingTier = new THREE.Group();
    wingTier.name = 'aero_wing_tier';
    let wingBladePivot: THREE.Group | null = null;
    const baseAoARad = THREE.MathUtils.degToRad(wingAoADeg);

    if (wingStyle === 0) {
      // Twin Top-Mounted CNC Billet Swan-Neck Uprights
      const uprightParts: THREE.BufferGeometry[] = [];
      const deckY = 0.39;
      const wingY = deckY + wingH;

      for (const side of [-1, 1]) {
        const ux = side * (aeroW * 0.26);
        const mountFoot = new THREE.BoxGeometry(0.05, 0.024, 0.14);
        mountFoot.translate(ux, deckY, rearZ + 0.1);
        uprightParts.push(mountFoot);

        const pylon = new THREE.BoxGeometry(0.018, wingH + 0.04, 0.11);
        pylon.rotateX(-0.14);
        pylon.translate(ux, deckY + wingH * 0.5, rearZ + 0.04);
        uprightParts.push(pylon);

        // Top Swan-Neck Hook overhanging wing upper surface
        const swanHook = new THREE.BoxGeometry(0.02, 0.048, 0.14);
        swanHook.translate(ux, wingY + 0.036, rearZ - 0.01);
        uprightParts.push(swanHook);
      }
      const upGeo = mergeStaticGeometries(uprightParts);
      disposables.push(upGeo);
      const upMesh = new THREE.Mesh(upGeo, billetMat);
      upMesh.castShadow = true;
      wingTier.add(upMesh);

      // Pivoting NACA Airfoil Wing Mainplane + Sculpted Louvered Endplates
      wingBladePivot = new THREE.Group();
      wingBladePivot.position.set(0, wingY, rearZ - 0.02);
      wingBladePivot.rotation.x = baseAoARad;

      const bladeParts: THREE.BufferGeometry[] = [];
      const mainplane = makeAirfoilWingGeo(aeroW * 0.98, 0.28, 0.034);
      bladeParts.push(mainplane);

      // Secondary Gurney flap along trailing edge
      const gurney = new THREE.BoxGeometry(aeroW * 0.98, 0.022, 0.012);
      gurney.translate(0, 0.028, -0.135);
      bladeParts.push(gurney);

      // Sculpted Left & Right Carbon Endplates
      for (const side of [-1, 1]) {
        const endplate = new THREE.BoxGeometry(0.012, 0.24, 0.36);
        endplate.translate(side * (aeroW * 0.495), -0.02, -0.02);
        bladeParts.push(endplate);
      }

      const bladeGeo = mergeStaticGeometries(bladeParts);
      disposables.push(bladeGeo);
      const bladeMesh = new THREE.Mesh(bladeGeo, carbonMat);
      bladeMesh.castShadow = true;
      wingBladePivot.add(bladeMesh);
      wingTier.add(wingBladePivot);
    } else if (wingStyle === 1) {
      // Swept Carbon Ducktail Lip Spoiler with Accent Wickerbill
      const duckGeo = new THREE.BoxGeometry(aeroW * 0.88, 0.11, 0.18);
      duckGeo.rotateX(0.44);
      duckGeo.translate(0, 0.44, rearZ + 0.06);
      const wickGeo = new THREE.BoxGeometry(aeroW * 0.86, 0.024, 0.014);
      wickGeo.translate(0, 0.5, rearZ - 0.02);
      disposables.push(duckGeo, wickGeo);
      wingTier.add(new THREE.Mesh(duckGeo, carbonMat), new THREE.Mesh(wickGeo, accentMat));
    }

    // =========================================================================
    // TIER 2: CARBON FRONT SPLITTER, STRUT RODS, CANARDS & SIDE SKIRTS
    // =========================================================================
    const splitterTier = new THREE.Group();
    splitterTier.name = 'splitter_skirts_tier';

    if (hasFrontAero) {
      const frontZ = kitHalfLen;
      const splitCarbParts: THREE.BufferGeometry[] = [];
      const splitBillParts: THREE.BufferGeometry[] = [];
      const splitAccParts: THREE.BufferGeometry[] = [];

      // Full-Width Front Carbon Splitter Blade + Air Dam
      const blade = new THREE.BoxGeometry(aeroW + 0.04, 0.022, 0.38);
      blade.translate(0, 0.032, frontZ - 0.1);
      splitCarbParts.push(blade);

      const airDam = new THREE.BoxGeometry(aeroW - 0.08, 0.15, 0.05);
      airDam.translate(0, 0.11, frontZ - 0.2);
      splitCarbParts.push(airDam);

      // Continuous Flat Carbon Undertray & Full-Length Side Skirts bridging Front & Rear
      const undertray = new THREE.BoxGeometry(aeroW * 0.62, 0.02, kitHalfLen * 2 - 0.32);
      undertray.translate(0, 0.03, 0);
      splitCarbParts.push(undertray);

      for (const side of [-1, 1]) {
        // Side Skirt Blade
        const skirt = new THREE.BoxGeometry(0.16, 0.022, kitHalfLen * 2 - 0.24);
        skirt.translate(side * (halfW - 0.06), 0.035, 0);
        splitCarbParts.push(skirt);

        // Rear Bargeboard Flick
        const flick = new THREE.BoxGeometry(0.018, 0.13, 0.24);
        flick.translate(side * (halfW + 0.015), 0.1, rearZ + 0.44);
        splitCarbParts.push(flick);

        // Twin Front Dive-Plane Canards (Upper + Lower)
        for (let c = 0; c < 2; c++) {
          const canard = new THREE.BoxGeometry(0.13, 0.014, 0.24);
          canard.rotateX(0.28);
          canard.rotateZ(side * -0.18);
          canard.translate(side * (halfW - 0.02), 0.14 + c * 0.09, frontZ - 0.14);
          splitCarbParts.push(canard);
        }

        // Adjustable Stainless Turnbuckle Splitter Support Struts
        const strut = new THREE.CylinderGeometry(0.008, 0.008, 0.21, 10);
        strut.rotateX(-0.34);
        strut.translate(side * 0.42, 0.13, frontZ - 0.04);
        splitBillParts.push(strut);

        const clevis = new THREE.BoxGeometry(0.024, 0.024, 0.024);
        clevis.translate(side * 0.42, 0.045, frontZ + 0.01);
        splitAccParts.push(clevis);
      }

      const sCarbGeo = mergeStaticGeometries(splitCarbParts);
      const sBillGeo = mergeStaticGeometries(splitBillParts);
      const sAccGeo = mergeStaticGeometries(splitAccParts);
      disposables.push(sCarbGeo, sBillGeo, sAccGeo);

      const sCarbMesh = new THREE.Mesh(sCarbGeo, carbonMat);
      sCarbMesh.castShadow = true;
      sCarbMesh.receiveShadow = true;
      splitterTier.add(
        sCarbMesh,
        new THREE.Mesh(sBillGeo, billetMat),
        new THREE.Mesh(sAccGeo, accentMat),
      );
    }

    root.add(rearTier, wingTier, splitterTier);

    root.userData.stepBenchSpin = (_dt: number, elapsed: number) => {
      if (wingBladePivot) {
        // Active DRS flap pitch modulation
        const drsDrop = (Math.sin(elapsed * 2.4) * 0.5 + 0.5) * THREE.MathUtils.degToRad(14);
        wingBladePivot.rotation.x = baseAoARad - drsDrop;
      }
    };

    const applyExplode = (explodeM: number) => {
      rearTier.position.z = -explodeM * 0.48;
      wingTier.position.y = explodeM * 0.58;
      splitterTier.position.z = explodeM * 0.48;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Rear Bumper, GT Diffuser, Swan-Neck Wing & Front Splitter Kit
  const aeroW = params.aeroWidth ?? 1.88;
  const wingH = params.wingHeight ?? 0.44;
  const bumperGeo = new THREE.BoxGeometry(aeroW, 0.26, 0.24);
  const wingGeo = new THREE.BoxGeometry(aeroW * 0.98, 0.04, 0.28);
  const splitGeo = new THREE.BoxGeometry(aeroW, 0.025, 0.36);
  disposables.push(bumperGeo, wingGeo, splitGeo);

  const rearTier = new THREE.Group();
  rearTier.name = 'rear_bumper_diffuser';
  const bumper = new THREE.Mesh(bumperGeo, primaryMat);
  bumper.position.set(0, 0.24, -0.82 - recipe.constructionTiers.explodeM * 0.48);
  rearTier.add(bumper);

  const wingTier = new THREE.Group();
  wingTier.name = 'aero_wing_tier';
  const wing = new THREE.Mesh(wingGeo, secondaryMat);
  wing.position.set(0, 0.4 + wingH + recipe.constructionTiers.explodeM * 0.58, -0.86);
  wingTier.add(wing);

  const splitterTier = new THREE.Group();
  splitterTier.name = 'splitter_skirts_tier';
  const splitter = new THREE.Mesh(splitGeo, primaryMat);
  splitter.position.set(0, 0.04, 0.8 + recipe.constructionTiers.explodeM * 0.48);
  splitterTier.add(splitter);

  root.add(rearTier, wingTier, splitterTier);
  const update = (_dt: number, _elapsed: number) => {};`,
};
