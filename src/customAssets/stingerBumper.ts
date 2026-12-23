import * as THREE from 'three';
import { alignObjectBetweenPoints, buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

export const STINGER_BUMPER_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'stinger_bumper',
  shortLabel: 'Stinger & Winch',
  name: 'Off-Road Stinger Bumper & Recovery Winch',
  category: 'Cockpit & Armor',
  description:
    'Heavy-duty DOM tubular stinger hoop and mitered plate winch cradle with true dimple-die gussets (shape.holes), integrated electric recovery winch (winch_drum_spin synthetic rope spool, planetary gear housings, billet hawse fairlead, forged clevis hook), articulating D-ring shackles, and twin LED fog-pods.',
  sliders: [
    {
      key: 'lightSetup',
      label: 'Auxiliary Lighting',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Fog Pods' },
        { value: 1, label: '+ LED Bar' },
      ],
    },
    {
      key: 'ropeColor',
      label: 'Winch Line',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Blue' },
        { value: 1, label: 'Hi-Vis' },
        { value: 2, label: 'Steel' },
      ],
    },
    { key: 'bumperWidth', label: 'Bumper Width', min: 1.15, max: 1.85, step: 0.05, unit: 'm' },
    { key: 'stingerAngle', label: 'Stinger Forward Tilt', min: 12, max: 52, step: 2, unit: '°' },
    { key: 'stingerHeight', label: 'Stinger Hoop Height', min: 0.34, max: 0.78, step: 0.03, unit: 'm' },
    { key: 'ropeThickness', label: 'Winch Rope Spool', min: 0.042, max: 0.072, step: 0.004, unit: 'm' },
    { key: 'shackleAngle', label: 'D-Ring Shackle Swing', min: -35, max: 45, step: 5, unit: '°' },
    { key: 'tubeDia', label: 'DOM Armor Tube Dia', min: 0.038, max: 0.062, step: 0.004, unit: 'm' },
  ],
  presets: [
    {
      id: 'bumper_crawler_stinger',
      label: 'Crawler Tall Stinger',
      recipe: {
        version: '1.0.0',
        name: 'Rock-Crawler Tall Stinger Bumper & 12k Recovery Winch',
        seed: 9501,
        family: 'custom_asset',
        customAssetId: 'stinger_bumper',
        presetId: 'bumper_crawler_stinger',
        geometryParams: {
          bumperWidth: 1.48,
          stingerAngle: 34,
          stingerHeight: 0.64,
          ropeThickness: 0.06,
          shackleAngle: 10,
          tubeDia: 0.05,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#292e36',
          accentColor: '#e59a38',
          roughness: 0.48,
          metalness: 0.78,
          clearcoat: 0.18,
          normalStrength: 0.68,
          wear: 0.3,
          emissiveIntensity: 0.9,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 58.0, friction: 0.7, restitution: 0.12, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 230, resonance: 0.74, decaySec: 0.56 },
        vrmAnchors: [
          { id: 'winch_hook', role: 'hand_grip_r', position: [0, 0.16, 0.24], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'bumper_baja_prerunner',
      label: 'Baja Prerunner Hoop',
      recipe: {
        version: '1.0.0',
        name: 'Baja Prerunner Low-Hoop Tube Bumper & Skid Winch',
        seed: 9544,
        family: 'custom_asset',
        customAssetId: 'stinger_bumper',
        presetId: 'bumper_baja_prerunner',
        geometryParams: {
          bumperWidth: 1.72,
          stingerAngle: 18,
          stingerHeight: 0.4,
          ropeThickness: 0.052,
          shackleAngle: -10,
          tubeDia: 0.046,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.005, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#4e5664',
          accentColor: '#d42228',
          roughness: 0.36,
          metalness: 0.86,
          clearcoat: 0.28,
          normalStrength: 0.55,
          wear: 0.22,
          emissiveIntensity: 1.0,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 42.0, friction: 0.64, restitution: 0.14, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 290, resonance: 0.8, decaySec: 0.62 },
        vrmAnchors: [
          { id: 'winch_hook', role: 'hand_grip_r', position: [0, 0.16, 0.22], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'bumper_expedition_hd',
      label: 'Expedition Heavy Armor',
      recipe: {
        version: '1.0.0',
        name: 'Expedition Full-Width Winch Bumper & Dual LED Pods',
        seed: 9590,
        family: 'custom_asset',
        customAssetId: 'stinger_bumper',
        presetId: 'bumper_expedition_hd',
        geometryParams: {
          bumperWidth: 1.8,
          stingerAngle: 24,
          stingerHeight: 0.5,
          ropeThickness: 0.068,
          shackleAngle: 25,
          tubeDia: 0.058,
        },
        constructionTiers: { explodeM: 0.08, wallThicknessM: 0.008, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#22262d',
          accentColor: '#2596be',
          roughness: 0.52,
          metalness: 0.74,
          clearcoat: 0.16,
          normalStrength: 0.72,
          wear: 0.34,
          emissiveIntensity: 0.95,
          patternScale: 3.5,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 72.0, friction: 0.72, restitution: 0.1, windStrength: 0, damping: 0.34 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 195, resonance: 0.7, decaySec: 0.52 },
        vrmAnchors: [
          { id: 'winch_hook', role: 'hand_grip_r', position: [0, 0.16, 0.24], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'bumper_night_run_led',
      label: 'Night-Run LED Stinger',
      recipe: {
        version: '1.0.0',
        name: 'Night-Run Stinger Bumper, 20" LED Light Bar & Hi-Vis Winch',
        seed: 9632,
        family: 'custom_asset',
        customAssetId: 'stinger_bumper',
        presetId: 'bumper_night_run_led',
        geometryParams: {
          lightSetup: 1,
          ropeColor: 1,
          bumperWidth: 1.58,
          stingerAngle: 28,
          stingerHeight: 0.58,
          ropeThickness: 0.064,
          shackleAngle: 15,
          tubeDia: 0.052,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#252a32',
          accentColor: '#e85d1a',
          roughness: 0.44,
          metalness: 0.8,
          clearcoat: 0.22,
          normalStrength: 0.65,
          wear: 0.24,
          emissiveIntensity: 1.1,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 62.5, friction: 0.7, restitution: 0.12, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 225, resonance: 0.76, decaySec: 0.55 },
        vrmAnchors: [
          { id: 'winch_hook', role: 'hand_grip_r', position: [0, 0.16, 0.24], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_StingerBumper_Asset';

    const g = recipe.geometryParams;
    const hasLedBar = Math.round(g.lightSetup ?? 0) >= 1;
    const ropeMode = Math.max(0, Math.min(2, Math.round(g.ropeColor ?? 0)));
    const bumperW = THREE.MathUtils.clamp(g.bumperWidth ?? 1.48, 1.08, 1.96);
    const stingerTiltRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.stingerAngle ?? 34, 8, 58));
    const stingerH = THREE.MathUtils.clamp(g.stingerHeight ?? 0.64, 0.3, 0.86);
    const ropeR = THREE.MathUtils.clamp(g.ropeThickness ?? 0.06, 0.036, 0.078);
    const shackleRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.shackleAngle ?? 10, -40, 50));
    const tubeR = THREE.MathUtils.clamp(g.tubeDia ?? 0.05, 0.034, 0.068) * 0.5;

    const halfW = bumperW * 0.5;
    const baseY = 0.12;
    const disposables: Array<{ dispose: () => void }> = [];

    const armorPlateMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.58, metalness: 0.76 });
    const ropeHex = ropeMode === 1 ? 0xe85d1a : ropeMode === 2 ? 0x9aa4b2 : 0x3b82c4;
    const synthRopeMat = new THREE.MeshStandardMaterial({
      color: ropeHex,
      roughness: ropeMode === 2 ? 0.32 : 0.78,
      metalness: ropeMode === 2 ? 0.9 : 0.05,
    });
    const billetMat = new THREE.MeshStandardMaterial({ color: 0xd5dce6, roughness: 0.2, metalness: 0.94 });
    const ledLensMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff0c8,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.1,
    });
    disposables.push(armorPlateMat, synthRopeMat, billetMat, ledLensMat);

    // =========================================================================
    // TIER 0: MITERED PLATE WINCH CRADLE, DIMPLE-DIE GUSSETS & DOM STINGER HOOP
    // =========================================================================
    const bumperTier = new THREE.Group();
    bumperTier.name = 'stinger_bumper_armor';

    // Central mitered winch tray + angled side wings + lower skid belly pan
    const centerTrayGeo = new THREE.BoxGeometry(0.68, 0.16, 0.28);
    const wingGeo = new THREE.BoxGeometry(Math.max(0.22, halfW - 0.34), 0.14, 0.22);
    const skidGeo = new THREE.BoxGeometry(0.62, 0.016, 0.24);
    disposables.push(centerTrayGeo, wingGeo, skidGeo);

    const centerTray = new THREE.Mesh(centerTrayGeo, armorPlateMat);
    centerTray.position.set(0, baseY, 0);
    centerTray.castShadow = true;
    centerTray.receiveShadow = true;
    bumperTier.add(centerTray);

    const skid = new THREE.Mesh(skidGeo, materials.secondary);
    skid.position.set(0, baseY - 0.06, 0.11);
    skid.rotation.x = -0.35;
    bumperTier.add(skid);

    for (const side of [-1, 1]) {
      const wingLen = Math.max(0.22, halfW - 0.34);
      const wing = new THREE.Mesh(wingGeo, armorPlateMat);
      wing.position.set(side * (0.34 + wingLen * 0.45), baseY + 0.01, -0.05);
      wing.rotation.y = -side * 0.22;
      wing.castShadow = true;
      bumperTier.add(wing);
    }

    // Heavy-Duty DOM Tubular Stinger Hoop (Parallel-Transport Bishop spline)
    const stingerTipY = baseY + 0.08 + Math.cos(stingerTiltRad) * stingerH;
    const stingerTipZ = 0.09 + Math.sin(stingerTiltRad) * stingerH;
    const hoopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, baseY + 0.06, 0.06),
      new THREE.Vector3(-0.22, (baseY + 0.08 + stingerTipY) * 0.56, (0.06 + stingerTipZ) * 0.56),
      new THREE.Vector3(0, stingerTipY, stingerTipZ),
      new THREE.Vector3(0.22, (baseY + 0.08 + stingerTipY) * 0.56, (0.06 + stingerTipZ) * 0.56),
      new THREE.Vector3(0.34, baseY + 0.06, 0.06),
    ]);
    const hoopGeo = buildBishopTubeGeometry(hoopCurve, isSoftwareGl ? 24 : 34, isSoftwareGl ? 10 : 12, () => tubeR);
    const strutGeo = new THREE.CylinderGeometry(tubeR * 0.8, tubeR * 0.8, 1, 12);
    disposables.push(hoopGeo, strutGeo);

    const hoopMesh = new THREE.Mesh(hoopGeo, materials.primary);
    hoopMesh.castShadow = true;
    bumperTier.add(hoopMesh);

    // Rear angled stinger support kickers + outer bull-bar headlight wings
    for (const side of [-1, 1]) {
      const kicker = new THREE.Mesh(strutGeo, materials.primary);
      const kA = new THREE.Vector3(side * 0.16, (baseY + 0.08 + stingerTipY) * 0.62, (0.06 + stingerTipZ) * 0.62);
      const kB = new THREE.Vector3(side * 0.28, baseY + 0.06, -0.11);
      kicker.scale.y = Math.max(0.001, alignObjectBetweenPoints(kicker, kA, kB));
      kicker.castShadow = true;
      bumperTier.add(kicker);

      const wingBar = new THREE.Mesh(strutGeo, materials.primary);
      const wA = new THREE.Vector3(side * 0.24, baseY + 0.24, 0.08);
      const wB = new THREE.Vector3(side * (halfW - 0.08), baseY + 0.11, -0.09);
      wingBar.scale.y = Math.max(0.001, alignObjectBetweenPoints(wingBar, wA, wB));
      wingBar.castShadow = true;
      bumperTier.add(wingBar);
    }

    // Optional 20" Dual-Row Off-Road Stinger LED Light Bar with welded crossbar
    if (hasLedBar) {
      const barY = (baseY + 0.08 + stingerTipY) * 0.52;
      const barZ = (0.06 + stingerTipZ) * 0.52;
      const crossBarGeo = new THREE.CylinderGeometry(tubeR * 0.65, tubeR * 0.65, 0.44, 12);
      crossBarGeo.rotateZ(Math.PI / 2);
      const ledBodyGeo = new THREE.BoxGeometry(0.46, 0.056, 0.064);
      const ledOpticGeo = new THREE.PlaneGeometry(0.42, 0.034);
      disposables.push(crossBarGeo, ledBodyGeo, ledOpticGeo);

      const crossBar = new THREE.Mesh(crossBarGeo, materials.primary);
      crossBar.position.set(0, barY - 0.034, barZ);
      const ledBody = new THREE.Mesh(ledBodyGeo, armorPlateMat);
      ledBody.position.set(0, barY + 0.008, barZ + 0.015);
      ledBody.castShadow = true;
      const ledOptic = new THREE.Mesh(ledOpticGeo, ledLensMat);
      ledOptic.position.set(0, barY + 0.008, barZ + 0.049);
      bumperTier.add(crossBar, ledBody, ledOptic);
    }

    // Laser-Cut Dimple-Die Triangular Gussets with true CW Weight-Reduction Holes (`shape.holes`)
    const gusShape = new THREE.Shape();
    gusShape.moveTo(0, 0);
    gusShape.lineTo(0.14, 0);
    gusShape.lineTo(0, 0.18);
    gusShape.closePath();
    const gHole1 = new THREE.Path();
    gHole1.absarc(0.042, 0.052, 0.022, 0, Math.PI * 2, true);
    const gHole2 = new THREE.Path();
    gHole2.absarc(0.092, 0.032, 0.014, 0, Math.PI * 2, true);
    gusShape.holes.push(gHole1, gHole2);
    const gusGeo = new THREE.ExtrudeGeometry(gusShape, { depth: 0.008, bevelEnabled: false });
    gusGeo.translate(0, 0, -0.004);
    gusGeo.computeVertexNormals();
    disposables.push(gusGeo);

    for (const side of [-1, 1]) {
      const gus = new THREE.Mesh(gusGeo, materials.accent);
      gus.position.set(side * 0.34, baseY + 0.075, 0.04);
      gus.rotation.y = side > 0 ? 0 : Math.PI;
      gus.castShadow = true;
      bumperTier.add(gus);
    }

    // Welded D-Ring Recovery Shackle Tabs + Articulating D-Ring Shackles + Twin LED Fog-Pods
    const tabGeo = new THREE.BoxGeometry(0.026, 0.095, 0.09);
    const shackleU = new THREE.TorusGeometry(0.036, 0.011, 10, 20, Math.PI * 1.35);
    const shacklePinGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.085, 10);
    shacklePinGeo.rotateZ(Math.PI / 2);
    const podHousingGeo = new THREE.BoxGeometry(0.095, 0.075, 0.068);
    const podLensGeo = new THREE.PlaneGeometry(0.076, 0.056);
    disposables.push(tabGeo, shackleU, shacklePinGeo, podHousingGeo, podLensGeo);

    for (const side of [-1, 1]) {
      const shX = side * 0.38;
      const tab = new THREE.Mesh(tabGeo, armorPlateMat);
      tab.position.set(shX, baseY, 0.145);
      bumperTier.add(tab);

      const shackleGroup = new THREE.Group();
      shackleGroup.position.set(shX, baseY, 0.175);
      shackleGroup.rotation.x = shackleRad;
      const bow = new THREE.Mesh(shackleU, materials.accent);
      bow.position.set(0, -0.026, 0.018);
      bow.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.82);
      const pin = new THREE.Mesh(shacklePinGeo, billetMat);
      shackleGroup.add(bow, pin);
      bumperTier.add(shackleGroup);

      // Twin Cube LED Fog-Pod Housings + Emissive Optics
      const podX = side * Math.min(halfW - 0.16, 0.56);
      const pod = new THREE.Mesh(podHousingGeo, armorPlateMat);
      pod.position.set(podX, baseY + 0.115, 0.02);
      pod.castShadow = true;
      const lens = new THREE.Mesh(podLensGeo, ledLensMat);
      lens.position.set(podX, baseY + 0.115, 0.056);
      bumperTier.add(pod, lens);
    }

    // =========================================================================
    // TIER 1: ELECTRIC RECOVERY WINCH (`winch_drum_spin`), FAIRLEAD & CLEVIS HOOK
    // =========================================================================
    const winchTier = new THREE.Group();
    winchTier.name = 'recovery_winch_tier';
    const winchY = baseY + 0.145;

    const motorCanGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.15, 20);
    motorCanGeo.rotateZ(Math.PI / 2);
    const gearBoxGeo = new THREE.CylinderGeometry(0.064, 0.064, 0.12, 18);
    gearBoxGeo.rotateZ(Math.PI / 2);
    const drumFlangeGeo = new THREE.CylinderGeometry(ropeR + 0.018, ropeR + 0.018, 0.012, 22);
    drumFlangeGeo.rotateZ(Math.PI / 2);
    const tieBarGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.28, 10);
    tieBarGeo.rotateZ(Math.PI / 2);
    const clutchLeverGeo = new THREE.BoxGeometry(0.018, 0.052, 0.018);
    disposables.push(motorCanGeo, gearBoxGeo, drumFlangeGeo, tieBarGeo, clutchLeverGeo);

    const motorCan = new THREE.Mesh(motorCanGeo, armorPlateMat);
    motorCan.position.set(-0.21, winchY, 0);
    motorCan.castShadow = true;
    const gearHousing = new THREE.Mesh(gearBoxGeo, armorPlateMat);
    gearHousing.position.set(0.195, winchY, 0);
    gearHousing.castShadow = true;
    const clutchLever = new THREE.Mesh(clutchLeverGeo, materials.accent);
    clutchLever.position.set(0.24, winchY + 0.072, 0);
    winchTier.add(motorCan, gearHousing, clutchLever);

    for (const tz of [-0.068, 0.068]) {
      const tb = new THREE.Mesh(tieBarGeo, billetMat);
      tb.position.set(0, winchY + 0.058, tz);
      winchTier.add(tb);
    }

    // Spinning Synthetic Rope Winch Drum (`winch_drum_spin`)
    const winchSpin = new THREE.Group();
    winchSpin.name = 'winch_drum_spin';
    winchSpin.position.set(0, winchY, 0);

    for (const fx of [-0.125, 0.125]) {
      const fl = new THREE.Mesh(drumFlangeGeo, materials.secondary);
      fl.position.x = fx;
      winchSpin.add(fl);
    }

    // Tightly spooled synthetic rope wraps (InstancedMesh tori across drum width!)
    const wrapCount = 16;
    const wrapGeo = new THREE.TorusGeometry(ropeR, 0.0072, 8, 22);
    wrapGeo.rotateY(Math.PI / 2);
    disposables.push(wrapGeo);
    const wrapInst = new THREE.InstancedMesh(wrapGeo, synthRopeMat, wrapCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < wrapCount; i++) {
      const rx = -0.11 + (i / (wrapCount - 1)) * 0.22;
      dummy.position.set(rx, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wrapInst.setMatrixAt(i, dummy.matrix);
    }
    wrapInst.instanceMatrix.needsUpdate = true;
    winchSpin.add(wrapInst);
    winchTier.add(winchSpin);

    // Anodized Aluminum Hawse Fairlead (true CW rope slot cutout!) + Forged Clevis Hook
    const fairleadShape = new THREE.Shape();
    fairleadShape.moveTo(-0.14, -0.036);
    fairleadShape.lineTo(0.14, -0.036);
    fairleadShape.lineTo(0.14, 0.036);
    fairleadShape.lineTo(-0.14, 0.036);
    fairleadShape.closePath();
    const flSlot = new THREE.Path();
    flSlot.moveTo(-0.095, -0.013);
    flSlot.lineTo(-0.095, 0.013);
    flSlot.lineTo(0.095, 0.013);
    flSlot.lineTo(0.095, -0.013);
    flSlot.closePath();
    fairleadShape.holes.push(flSlot);
    const fairleadGeo = new THREE.ExtrudeGeometry(fairleadShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    fairleadGeo.translate(0, 0, -0.011);
    fairleadGeo.computeVertexNormals();
    const hookGeo = new THREE.TorusGeometry(0.032, 0.01, 10, 18, Math.PI * 1.45);
    disposables.push(fairleadGeo, hookGeo);

    const fairlead = new THREE.Mesh(fairleadGeo, billetMat);
    fairlead.position.set(0, baseY + 0.02, 0.152);
    const hook = new THREE.Mesh(hookGeo, materials.accent);
    hook.position.set(0, baseY + 0.01, 0.196);
    hook.rotation.set(Math.PI * 0.5, 0, -0.4);
    winchTier.add(fairlead, hook);

    root.add(bumperTier, winchTier);

    const applyExplode = (explodeM: number) => {
      winchTier.position.y = explodeM * 0.82;
      winchTier.position.z = explodeM * 0.45;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Off-Road Stinger Bumper & Recovery Winch (winch_drum_spin)
  const bumperW = params.bumperWidth ?? 1.48;
  const stingerTiltRad = THREE.MathUtils.degToRad(params.stingerAngle ?? 34);
  const stingerH = params.stingerHeight ?? 0.64;
  const ropeR = params.ropeThickness ?? 0.06;
  const tubeR = (params.tubeDia ?? 0.05) * 0.5;
  const baseY = 0.12;

  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x3b82c4, roughness: 0.78, metalness: 0.05 });
  disposables.push(ropeMat);

  const trayGeo = new THREE.BoxGeometry(bumperW * 0.85, 0.15, 0.26);
  const hoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, baseY + 0.06, 0.06),
    new THREE.Vector3(0, baseY + 0.08 + Math.cos(stingerTiltRad) * stingerH, 0.09 + Math.sin(stingerTiltRad) * stingerH),
    new THREE.Vector3(0.34, baseY + 0.06, 0.06),
  ]);
  const hoopGeo = new THREE.TubeGeometry(hoopCurve, 28, tubeR, 10, false);
  const drumGeo = new THREE.CylinderGeometry(ropeR, ropeR, 0.24, 20);
  drumGeo.rotateZ(Math.PI / 2);
  disposables.push(trayGeo, hoopGeo, drumGeo);

  const tray = new THREE.Mesh(trayGeo, secondaryMat);
  tray.position.y = baseY;
  root.add(tray, new THREE.Mesh(hoopGeo, primaryMat));

  const winchSpin = new THREE.Group();
  winchSpin.name = 'winch_drum_spin';
  winchSpin.position.set(0, baseY + 0.145 + recipe.constructionTiers.explodeM * 0.8, 0);
  winchSpin.add(new THREE.Mesh(drumGeo, ropeMat));
  root.add(winchSpin);

  const update = (dt: number, _elapsed: number) => {
    winchSpin.rotation.x += dt * 1.6;
  };`,
};
