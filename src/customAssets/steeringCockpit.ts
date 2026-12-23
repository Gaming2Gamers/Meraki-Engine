import * as THREE from 'three';
import { alignObjectBetweenPoints } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

export const STEERING_COCKPIT_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'steering_cockpit',
  shortLabel: 'Steering & Pedal Box',
  name: 'Quick-Release Steering Cockpit & Pedal Box',
  category: 'Cockpit & Armor',
  description:
    'Deep-dish 3-spoke perforated steering wheel (wheel_spin) on an anodized splined quick-release hub and tilting column, paired with a floor-mounted billet 3-pedal box (dual brake master cylinders + bias balance bar + drilled grip pads), gated manual shifter, and vertical rally hydraulic handbrake.',
  sliders: [
    {
      key: 'wheelStyle',
      label: 'Wheel Rim Style',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Round' },
        { value: 1, label: 'D-Shape' },
        { value: 2, label: 'GT3 Yoke' },
      ],
    },
    {
      key: 'paddleShift',
      label: 'Paddle Shifters',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'None' },
        { value: 1, label: 'Carbon' },
      ],
    },
    {
      key: 'shifterMode',
      label: 'Gearbox Shifter',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'H-Gate' },
        { value: 1, label: 'Sequential' },
      ],
    },
    { key: 'wheelDiameter', label: 'Wheel Diameter', min: 0.28, max: 0.38, step: 0.01, unit: 'm' },
    { key: 'dishDepth', label: 'Wheel Dish Depth', min: 0.03, max: 0.11, step: 0.01, unit: 'm' },
    { key: 'columnTilt', label: 'Column Tilt Angle', min: 10, max: 36, step: 2, unit: '°' },
    { key: 'pedalSpacing', label: 'Pedal Pitch Span', min: 0.075, max: 0.125, step: 0.005, unit: 'm' },
    { key: 'shifterHeight', label: 'Shifter / Handbrake H', min: 0.22, max: 0.42, step: 0.02, unit: 'm' },
    { key: 'handbrakePull', label: 'Handbrake Pull', min: 0, max: 28, step: 2, unit: '°' },
  ],
  presets: [
    {
      id: 'cockpit_rally_hydro',
      label: 'Rally Hydro Cockpit',
      recipe: {
        version: '1.0.0',
        name: 'Rally Quick-Release Cockpit, Pedal Box & Hydro Handbrake',
        seed: 9104,
        family: 'custom_asset',
        customAssetId: 'steering_cockpit',
        presetId: 'cockpit_rally_hydro',
        geometryParams: {
          wheelDiameter: 0.35,
          dishDepth: 0.09,
          columnTilt: 20,
          pedalSpacing: 0.095,
          shifterHeight: 0.34,
          handbrakePull: 8,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#a6b0be',
          accentColor: '#e59a38',
          roughness: 0.24,
          metalness: 0.9,
          clearcoat: 0.36,
          normalStrength: 0.5,
          wear: 0.14,
          emissiveIntensity: 0.05,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 14.5, friction: 0.62, restitution: 0.18, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 540, resonance: 0.82, decaySec: 0.52 },
        vrmAnchors: [
          { id: 'wheel_9oclock', role: 'hand_grip_l', position: [-0.175, 0.58, 0.32], rotationEuler: [0, 0, 0] },
          { id: 'wheel_3oclock', role: 'hand_grip_r', position: [0.175, 0.58, 0.32], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'cockpit_gt3_track',
      label: 'GT3 Track Pedal Box',
      recipe: {
        version: '1.0.0',
        name: 'GT3 Low-Dish Quick-Release Cockpit & Billet Pedal Box',
        seed: 9133,
        family: 'custom_asset',
        customAssetId: 'steering_cockpit',
        presetId: 'cockpit_gt3_track',
        geometryParams: {
          wheelDiameter: 0.3,
          dishDepth: 0.04,
          columnTilt: 16,
          pedalSpacing: 0.085,
          shifterHeight: 0.26,
          handbrakePull: 0,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.005, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#2d333d',
          accentColor: '#d42228',
          roughness: 0.3,
          metalness: 0.84,
          clearcoat: 0.52,
          normalStrength: 0.52,
          wear: 0.1,
          emissiveIntensity: 0.06,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
        physicsParams: { massKg: 11.2, friction: 0.58, restitution: 0.2, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 620, resonance: 0.84, decaySec: 0.56 },
        vrmAnchors: [
          { id: 'wheel_9oclock', role: 'hand_grip_l', position: [-0.15, 0.56, 0.3], rotationEuler: [0, 0, 0] },
          { id: 'wheel_3oclock', role: 'hand_grip_r', position: [0.15, 0.56, 0.3], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'cockpit_baja_desert',
      label: 'Baja Desert Cockpit',
      recipe: {
        version: '1.0.0',
        name: 'Baja Trophy Wide-Pedal Cockpit & Tall Hydro Lever',
        seed: 9180,
        family: 'custom_asset',
        customAssetId: 'steering_cockpit',
        presetId: 'cockpit_baja_desert',
        geometryParams: {
          wheelDiameter: 0.36,
          dishDepth: 0.1,
          columnTilt: 24,
          pedalSpacing: 0.115,
          shifterHeight: 0.38,
          handbrakePull: 18,
        },
        constructionTiers: { explodeM: 0.08, wallThicknessM: 0.007, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#8d97a6',
          accentColor: '#2596be',
          roughness: 0.28,
          metalness: 0.88,
          clearcoat: 0.3,
          normalStrength: 0.58,
          wear: 0.2,
          emissiveIntensity: 0.04,
          patternScale: 3.3,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 16.4, friction: 0.64, restitution: 0.16, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 480, resonance: 0.78, decaySec: 0.5 },
        vrmAnchors: [
          { id: 'wheel_9oclock', role: 'hand_grip_l', position: [-0.18, 0.58, 0.32], rotationEuler: [0, 0, 0] },
          { id: 'wheel_3oclock', role: 'hand_grip_r', position: [0.18, 0.58, 0.32], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'cockpit_gt3_yoke',
      label: 'GT3 Yoke & Sequential',
      recipe: {
        version: '1.0.0',
        name: 'GT3 Formula Butterfly Yoke, Carbon Paddles & Sequential Shifter',
        seed: 9245,
        family: 'custom_asset',
        customAssetId: 'steering_cockpit',
        presetId: 'cockpit_gt3_yoke',
        geometryParams: {
          wheelStyle: 2,
          paddleShift: 1,
          shifterMode: 1,
          wheelDiameter: 0.31,
          dishDepth: 0.04,
          columnTilt: 16,
          pedalSpacing: 0.085,
          shifterHeight: 0.34,
          handbrakePull: 4,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.005, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#262c36',
          accentColor: '#e02828',
          roughness: 0.26,
          metalness: 0.86,
          clearcoat: 0.62,
          normalStrength: 0.54,
          wear: 0.08,
          emissiveIntensity: 0.14,
          patternScale: 3.6,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
        physicsParams: { massKg: 11.8, friction: 0.58, restitution: 0.2, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 640, resonance: 0.86, decaySec: 0.54 },
        vrmAnchors: [
          { id: 'wheel_9oclock', role: 'hand_grip_l', position: [-0.155, 0.56, 0.3], rotationEuler: [0, 0, 0] },
          { id: 'wheel_3oclock', role: 'hand_grip_r', position: [0.155, 0.56, 0.3], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_SteeringCockpit_Asset';

    const g = recipe.geometryParams;
    const wheelStyle = Math.max(0, Math.min(2, Math.round(g.wheelStyle ?? 0)));
    const hasPaddles = Math.round(g.paddleShift ?? 0) >= 1;
    const isSequential = Math.round(g.shifterMode ?? 0) >= 1;
    const wheelR = THREE.MathUtils.clamp(g.wheelDiameter ?? 0.35, 0.26, 0.4) * 0.5;
    const dishD = THREE.MathUtils.clamp(g.dishDepth ?? 0.09, 0.02, 0.12);
    const tiltRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.columnTilt ?? 20, 8, 40));
    const pedalPitch = THREE.MathUtils.clamp(g.pedalSpacing ?? 0.095, 0.07, 0.13);
    const shifterH = THREE.MathUtils.clamp(g.shifterHeight ?? 0.34, 0.2, 0.45);
    const handbrakeRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.handbrakePull ?? 8, 0, 32));

    const disposables: Array<{ dispose: () => void }> = [];

    const suedeGripMat = new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.9, metalness: 0.04 });
    const darkAnodizedMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.34, metalness: 0.86 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.96 });
    const topBandMat = new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.55, metalness: 0.1 });
    const rpmLedMat = new THREE.MeshStandardMaterial({
      color: 0x22ff66,
      emissive: 0x18e058,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.1,
    });
    disposables.push(suedeGripMat, darkAnodizedMat, chromeMat, topBandMat, rpmLedMat);

    // =========================================================================
    // TIER 0: FLOOR-MOUNTED BILLET 3-PEDAL BOX + DUAL MASTER CYLINDERS + BIAS BAR
    // =========================================================================
    const pedalTier = new THREE.Group();
    pedalTier.name = 'billet_pedal_box';

    const basePlateW = pedalPitch * 2 + 0.14;
    const baseGeo = new THREE.BoxGeometry(basePlateW, 0.018, 0.32);
    const pedalArmGeo = new THREE.BoxGeometry(0.016, 0.22, 0.026);
    const masterCylGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.135, 16);
    masterCylGeo.rotateX(Math.PI / 2);
    const fluidResGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.055, 14);
    const biasBarGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.12, 10);
    biasBarGeo.rotateZ(Math.PI / 2);
    const holeDotGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.012, 8);
    holeDotGeo.rotateX(Math.PI / 2);
    disposables.push(baseGeo, pedalArmGeo, masterCylGeo, fluidResGeo, biasBarGeo, holeDotGeo);

    const basePlate = new THREE.Mesh(baseGeo, darkAnodizedMat);
    basePlate.position.set(0, 0.009, -0.22);
    basePlate.receiveShadow = true;
    pedalTier.add(basePlate);

    // 3 Drilled Billet Pedals: Clutch (-pitch), Brake (0), Throttle (+pitch)
    const padHoleMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    for (const [idx, px] of [-pedalPitch, 0, pedalPitch].entries()) {
      const arm = new THREE.Mesh(pedalArmGeo, materials.primary);
      arm.position.set(px, 0.125, -0.15);
      arm.rotation.x = idx === 2 ? -0.16 : -0.06;
      arm.castShadow = true;
      pedalTier.add(arm);

      const padW = idx === 2 ? 0.048 : 0.062;
      const padH = idx === 2 ? 0.125 : 0.088;
      const padGeo = new THREE.BoxGeometry(padW, padH, 0.01);
      disposables.push(padGeo);
      const pad = new THREE.Mesh(padGeo, materials.primary);
      pad.position.set(px, idx === 2 ? 0.18 : 0.22, -0.135);
      pad.castShadow = true;
      pedalTier.add(pad);

      for (const r of [-1, 0, 1]) {
        for (const c of [-0.5, 0.5]) {
          dummy.position.set(px + c * padW * 0.42, (idx === 2 ? 0.18 : 0.22) + r * padH * 0.28, -0.133);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          padHoleMatrices.push(dummy.matrix.clone());
        }
      }
    }
    const drillInst = new THREE.InstancedMesh(holeDotGeo, suedeGripMat, padHoleMatrices.length);
    padHoleMatrices.forEach((m4, idx) => drillInst.setMatrixAt(idx, m4));
    drillInst.instanceMatrix.needsUpdate = true;
    pedalTier.add(drillInst);

    // Dual Brake Master Cylinders + Clutch Master Cylinder + Threaded Bias Balance Bar!
    for (const mx of [-pedalPitch, -0.036, 0.036]) {
      const cyl = new THREE.Mesh(masterCylGeo, chromeMat);
      cyl.position.set(mx, 0.065, -0.28);
      cyl.castShadow = true;
      const res = new THREE.Mesh(fluidResGeo, materials.accent);
      res.position.set(mx, 0.11, -0.31);
      pedalTier.add(cyl, res);
    }
    const biasBar = new THREE.Mesh(biasBarGeo, materials.accent);
    biasBar.position.set(0, 0.065, -0.2);
    pedalTier.add(biasBar);

    // =========================================================================
    // TIER 1: TILT STEERING COLUMN, QUICK-RELEASE HUB & DEEP-DISH WHEEL (`wheel_spin`)
    // =========================================================================
    const columnTier = new THREE.Group();
    columnTier.name = 'steering_column_tier';
    columnTier.position.set(0, 0.42, -0.26);
    columnTier.rotation.x = tiltRad;

    const colTubeGeo = new THREE.CylinderGeometry(0.026, 0.028, 0.42, 18);
    colTubeGeo.rotateX(Math.PI / 2);
    const colMountGeo = new THREE.BoxGeometry(0.09, 0.07, 0.055);
    const qrHubGeo = new THREE.CylinderGeometry(0.036, 0.04, 0.065, 22);
    qrHubGeo.rotateX(Math.PI / 2);
    const qrCollarGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.022, 16);
    qrCollarGeo.rotateX(Math.PI / 2);
    disposables.push(colTubeGeo, colMountGeo, qrHubGeo, qrCollarGeo);

    const colTube = new THREE.Mesh(colTubeGeo, darkAnodizedMat);
    colTube.position.z = 0.21;
    colTube.castShadow = true;
    const colBracket = new THREE.Mesh(colMountGeo, materials.primary);
    colBracket.position.set(0, 0.02, 0.24);
    const qrHub = new THREE.Mesh(qrHubGeo, materials.accent);
    qrHub.position.z = 0.45;
    const qrCollar = new THREE.Mesh(qrCollarGeo, chromeMat);
    qrCollar.position.z = 0.46;
    columnTier.add(colTube, colBracket, qrHub, qrCollar);

    // Spinning Steering Wheel (`wheel_spin`): Round Dish (0), Flat-Bottom (1), or Formula/GT3 Yoke (2)
    const wheelSpin = new THREE.Group();
    wheelSpin.name = 'wheel_spin';
    wheelSpin.position.z = 0.485;

    const centerBossGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.016, 20);
    centerBossGeo.rotateX(Math.PI / 2);
    const spokeUnitGeo = new THREE.CylinderGeometry(0.012, 0.018, 1, 10);
    disposables.push(centerBossGeo, spokeUnitGeo);

    const centerBoss = new THREE.Mesh(centerBossGeo, darkAnodizedMat);
    wheelSpin.add(centerBoss);

    if (wheelStyle === 2) {
      // Formula / GT3 Butterfly Yoke with carbon faceplate, ergonomic side grips & OLED RPM shift strip
      const plateGeo = new THREE.BoxGeometry(wheelR * 1.48, wheelR * 0.86, 0.014);
      const gripGeo = new THREE.CapsuleGeometry(0.02, wheelR * 0.72, 6, 12);
      const oledGeo = new THREE.BoxGeometry(wheelR * 0.76, 0.036, 0.008);
      const ledStripGeo = new THREE.BoxGeometry(wheelR * 0.68, 0.008, 0.006);
      const rotaryGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.014, 12);
      rotaryGeo.rotateX(Math.PI / 2);
      disposables.push(plateGeo, gripGeo, oledGeo, ledStripGeo, rotaryGeo);

      const facePlate = new THREE.Mesh(plateGeo, darkAnodizedMat);
      facePlate.position.z = dishD;
      facePlate.castShadow = true;
      const oled = new THREE.Mesh(oledGeo, suedeGripMat);
      oled.position.set(0, wheelR * 0.24, dishD + 0.008);
      const rpmStrip = new THREE.Mesh(ledStripGeo, rpmLedMat);
      rpmStrip.position.set(0, wheelR * 0.34, dishD + 0.01);
      wheelSpin.add(facePlate, oled, rpmStrip);

      // Side ergonomic vertical butterfly handles + rotary dials
      for (const side of [-1, 1]) {
        const grip = new THREE.Mesh(gripGeo, suedeGripMat);
        grip.position.set(side * wheelR * 0.88, -0.004, dishD + 0.006);
        grip.rotation.z = side * 0.08;
        grip.castShadow = true;
        const dial = new THREE.Mesh(rotaryGeo, materials.accent);
        dial.position.set(side * wheelR * 0.42, -wheelR * 0.14, dishD + 0.011);
        wheelSpin.add(grip, dial);
      }
      // Twin billet yoke hub standoffs connecting centerBoss to facePlate
      for (const side of [-1, 1]) {
        const sp = new THREE.Mesh(spokeUnitGeo, materials.primary);
        sp.scale.y = Math.max(
          0.001,
          alignObjectBetweenPoints(sp, new THREE.Vector3(side * 0.028, 0, 0.004), new THREE.Vector3(side * 0.048, 0, dishD))
        );
        wheelSpin.add(sp);
      }
    } else {
      // Round Dish (0) or Flat-Bottom D-Shape (1)
      const isFlatBottom = wheelStyle === 1;
      const rimArc = isFlatBottom ? Math.PI * 1.56 : Math.PI * 2;
      const rimGeo = new THREE.TorusGeometry(wheelR, 0.017, isSoftwareGl ? 10 : 14, isSoftwareGl ? 28 : 40, rimArc);
      const topBandGeo = new THREE.TorusGeometry(wheelR, 0.0185, 8, 12, 0.16);
      disposables.push(rimGeo, topBandGeo);

      const rim = new THREE.Mesh(rimGeo, suedeGripMat);
      rim.position.z = dishD;
      if (isFlatBottom) {
        // Center open chord symmetrically at bottom (-PI/2)
        rim.rotation.z = -Math.PI * 0.5 + (Math.PI * 2 - rimArc) * 0.5;
      }
      rim.castShadow = true;
      const topBand = new THREE.Mesh(topBandGeo, topBandMat);
      topBand.position.z = dishD;
      topBand.rotation.z = Math.PI * 0.5 - 0.08;
      wheelSpin.add(rim, topBand);

      if (isFlatBottom) {
        const halfGap = (Math.PI * 2 - rimArc) * 0.5;
        const chordHalfX = Math.sin(halfGap) * wheelR;
        const chordY = -Math.cos(halfGap) * wheelR;
        const flatBarGeo = new THREE.CylinderGeometry(0.0165, 0.0165, chordHalfX * 2 + 0.012, 12);
        flatBarGeo.rotateZ(Math.PI / 2);
        disposables.push(flatBarGeo);
        const flatBar = new THREE.Mesh(flatBarGeo, suedeGripMat);
        flatBar.position.set(0, chordY, dishD);
        flatBar.castShadow = true;
        wheelSpin.add(flatBar);
      }

      // 3 Deep-Dish Angled Billet Spokes (left, right, bottom)
      const botEndR = isFlatBottom ? wheelR * Math.cos((Math.PI * 2 - rimArc) * 0.5) - 0.006 : wheelR - 0.008;
      for (const ang of [Math.PI, 0, -Math.PI / 2]) {
        const endR = ang === -Math.PI / 2 ? botEndR : wheelR - 0.008;
        const spStart = new THREE.Vector3(Math.cos(ang) * 0.036, Math.sin(ang) * 0.036, 0.004);
        const spEnd = new THREE.Vector3(Math.cos(ang) * endR, Math.sin(ang) * endR, dishD);
        const sp = new THREE.Mesh(spokeUnitGeo, materials.primary);
        sp.scale.y = Math.max(0.001, alignObjectBetweenPoints(sp, spStart, spEnd));
        sp.scale.x = 1.45;
        sp.scale.z = 0.55;
        sp.castShadow = true;
        wheelSpin.add(sp);
      }
    }

    // Optional Magnetic Carbon-Fiber Paddle Shifters rotating with `wheel_spin`
    if (hasPaddles) {
      const paddleGeo = new THREE.BoxGeometry(0.042, 0.095, 0.005);
      const paddleArmGeo = new THREE.BoxGeometry(0.055, 0.016, 0.008);
      disposables.push(paddleGeo, paddleArmGeo);
      for (const side of [-1, 1]) {
        const pArm = new THREE.Mesh(paddleArmGeo, materials.accent);
        pArm.position.set(side * 0.062, 0.01, dishD - 0.024);
        const pBlade = new THREE.Mesh(paddleGeo, darkAnodizedMat);
        pBlade.position.set(side * (wheelR * 0.62), 0.012, dishD - 0.028);
        pBlade.rotation.y = -side * 0.16;
        pBlade.castShadow = true;
        wheelSpin.add(pArm, pBlade);
      }
    }

    columnTier.add(wheelSpin);

    // =========================================================================
    // TIER 2: GATED H-PATTERN MANUAL SHIFTER + VERTICAL RALLY HYDRAULIC HANDBRAKE
    // =========================================================================
    const consoleTier = new THREE.Group();
    consoleTier.name = 'shifter_and_handbrake_tier';
    const consoleX = basePlateW * 0.5 + 0.12;

    const towerBoxGeo = new THREE.BoxGeometry(0.14, 0.11, 0.34);
    const gatePlateGeo = new THREE.BoxGeometry(0.11, 0.01, 0.12);
    const rodGeo = new THREE.CylinderGeometry(0.0075, 0.0075, shifterH, 12);
    const knobGeo = new THREE.SphereGeometry(0.025, 16, 12);
    const hbGripGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.12, 14);
    const hbCylGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.12, 14);
    hbCylGeo.rotateX(Math.PI / 2);
    disposables.push(towerBoxGeo, gatePlateGeo, rodGeo, knobGeo, hbGripGeo, hbCylGeo);

    const towerBox = new THREE.Mesh(towerBoxGeo, darkAnodizedMat);
    towerBox.position.set(consoleX, 0.055, 0.08);
    towerBox.castShadow = true;
    const gatePlate = new THREE.Mesh(gatePlateGeo, chromeMat);
    gatePlate.position.set(consoleX, 0.115, 0.02);
    consoleTier.add(towerBox, gatePlate);

    // Gated Manual Shifter OR Tall Billet Sequential Race Shifter
    const shiftLever = new THREE.Group();
    shiftLever.position.set(consoleX, 0.11, 0.02);
    shiftLever.rotation.x = isSequential ? 0.06 : 0.14;
    const shiftRod = new THREE.Mesh(rodGeo, chromeMat);
    shiftRod.position.y = shifterH * (isSequential ? 0.54 : 0.45);
    if (isSequential) {
      const seqGripGeo = new THREE.CylinderGeometry(0.017, 0.019, 0.115, 16);
      const lockoutGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.018, 14);
      disposables.push(seqGripGeo, lockoutGeo);
      const seqGrip = new THREE.Mesh(seqGripGeo, materials.accent);
      seqGrip.position.y = shifterH * 1.04;
      const lockout = new THREE.Mesh(lockoutGeo, darkAnodizedMat);
      lockout.position.y = shifterH * 0.8;
      shiftLever.add(shiftRod, seqGrip, lockout);
    } else {
      const shiftKnob = new THREE.Mesh(knobGeo, materials.accent);
      shiftKnob.position.y = shifterH * 0.92;
      shiftLever.add(shiftRod, shiftKnob);
    }
    consoleTier.add(shiftLever);

    // Vertical Rally Hydraulic Handbrake Lever + Master Cylinder
    const hbGroup = new THREE.Group();
    hbGroup.name = 'hydraulic_handbrake';
    hbGroup.position.set(consoleX + 0.038, 0.11, 0.16);
    hbGroup.rotation.x = handbrakeRad;
    const hbRod = new THREE.Mesh(rodGeo, materials.primary);
    hbRod.position.y = shifterH * 0.5;
    const hbGrip = new THREE.Mesh(hbGripGeo, materials.accent);
    hbGrip.position.y = shifterH * 0.94;
    hbGroup.add(hbRod, hbGrip);

    const hbMaster = new THREE.Mesh(hbCylGeo, chromeMat);
    hbMaster.position.set(consoleX + 0.038, 0.135, 0.08);
    consoleTier.add(hbGroup, hbMaster);

    root.add(pedalTier, columnTier, consoleTier);

    const applyExplode = (explodeM: number) => {
      wheelSpin.position.z = 0.485 + explodeM * 0.72;
      consoleTier.position.x = explodeM * 0.65;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Quick-Release Steering Cockpit, Pedal Box & Hydro Handbrake
  const wheelR = (params.wheelDiameter ?? 0.35) * 0.5;
  const dishD = params.dishDepth ?? 0.09;
  const tiltRad = THREE.MathUtils.degToRad(params.columnTilt ?? 20);
  const pedalPitch = params.pedalSpacing ?? 0.095;

  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.9, metalness: 0.04 });
  disposables.push(gripMat);

  const pedalBox = new THREE.Group();
  pedalBox.name = 'billet_pedal_box';
  const pedGeo = new THREE.BoxGeometry(0.055, 0.22, 0.02);
  disposables.push(pedGeo);
  for (const px of [-pedalPitch, 0, pedalPitch]) {
    const p = new THREE.Mesh(pedGeo, primaryMat);
    p.position.set(px, 0.12, -0.15);
    pedalBox.add(p);
  }

  const column = new THREE.Group();
  column.position.set(0, 0.42, -0.26);
  column.rotation.x = tiltRad;
  const colGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.44, 16);
  colGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(wheelR, 0.017, 12, 32);
  disposables.push(colGeo, rimGeo);
  const colMesh = new THREE.Mesh(colGeo, secondaryMat);
  colMesh.position.z = 0.22;
  column.add(colMesh);

  const wheelSpin = new THREE.Group();
  wheelSpin.name = 'wheel_spin';
  wheelSpin.position.z = 0.48 + recipe.constructionTiers.explodeM * 0.7;
  const rim = new THREE.Mesh(rimGeo, gripMat);
  rim.position.z = dishD;
  wheelSpin.add(rim);
  column.add(wheelSpin);

  root.add(pedalBox, column);
  const update = (_dt: number, elapsed: number) => {
    wheelSpin.rotation.z = Math.sin(elapsed * 1.4) * 0.45;
  };`,
};
