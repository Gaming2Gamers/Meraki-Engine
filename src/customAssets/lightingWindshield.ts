import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { DEFAULT_VEHICLE_HARDPOINTS } from './vehicleHardpoints';

export const LIGHTING_WINDSHIELD_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'lighting_windshield',
  shortLabel: 'Lights & Windshield',
  name: 'Headlights, OLED Taillight Bar & Laminated Windshield',
  category: 'Bodywork & Aero',
  description:
    'Complete exterior optics & glazing kit with selectable Round Halo DRL, Quad GT Laser Projector, or Rally 4-Pod headlights, full-width OLED taillight bar or quad tail lamps, and a raked laminated glass windshield with perimeter gasket and animated sweeping wipers (wiper_left_spin, wiper_right_spin).',
  sliders: [
    {
      key: 'headlightStyle',
      label: 'Headlight Optics',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'LED Halos' },
        { value: 1, label: 'Quad GT' },
        { value: 2, label: 'Rally Pods' },
      ],
    },
    {
      key: 'taillightStyle',
      label: 'Taillight Spec',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'OLED Bar' },
        { value: 1, label: 'Quad Round' },
      ],
    },
    {
      key: 'glassTint',
      label: 'Windshield Tint',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Clear' },
        { value: 1, label: 'Smoked' },
        { value: 2, label: 'Mirror' },
      ],
    },
    { key: 'vehicleWidth', label: 'Optics Span Width', min: 1.4, max: 1.94, step: 0.04, unit: 'm' },
    { key: 'windshieldRake', label: 'Windshield Rake', min: 22, max: 54, step: 2, unit: '°' },
    { key: 'lightIntensity', label: 'DRL Brightness', min: 0.6, max: 2.4, step: 0.2 },
  ],
  presets: [
    {
      id: 'optics_gt_oled',
      label: 'Quad GT + OLED Light Bar',
      recipe: {
        version: '1.0.0',
        name: 'Quad GT Laser Headlights, OLED Taillight Bar & Smoked Windshield',
        seed: 5512,
        family: 'custom_asset',
        customAssetId: 'lighting_windshield',
        presetId: 'optics_gt_oled',
        geometryParams: {
          headlightStyle: 1,
          taillightStyle: 0,
          glassTint: 1,
          vehicleWidth: 1.72,
          windshieldRake: 44,
          lightIntensity: 1.6,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'optical_glass',
          baseColor: '#242a34',
          accentColor: '#ff2832',
          roughness: 0.14,
          metalness: 0.86,
          clearcoat: 0.85,
          normalStrength: 0.4,
          wear: 0.04,
          emissiveIntensity: 1.6,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 24, friction: 0.42, restitution: 0.16, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'glass_clink', baseFreqHz: 680, resonance: 0.72, decaySec: 0.45 },
        vrmAnchors: [
          {
            id: 'headlight_emitter_l',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.lightEmitters.headlightLeft,
            rotationEuler: [0, 0, 0],
          },
          {
            id: 'headlight_emitter_r',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.lightEmitters.headlightRight,
            rotationEuler: [0, 0, 0],
          },
          {
            id: 'taillight_emitter_l',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.lightEmitters.taillightLeft,
            rotationEuler: [0, 0, 0],
          },
          {
            id: 'taillight_emitter_r',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.lightEmitters.taillightRight,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'optics_classic_halos',
      label: 'Round LED Halos + Quad Tails',
      recipe: {
        version: '1.0.0',
        name: '7" Round LED Halo Headlights, Quad Taillamps & Clear Glass',
        seed: 5560,
        family: 'custom_asset',
        customAssetId: 'lighting_windshield',
        presetId: 'optics_classic_halos',
        geometryParams: {
          headlightStyle: 0,
          taillightStyle: 1,
          glassTint: 0,
          vehicleWidth: 1.64,
          windshieldRake: 34,
          lightIntensity: 1.5,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'optical_glass',
          baseColor: '#2a303b',
          accentColor: '#e59a38',
          roughness: 0.16,
          metalness: 0.88,
          clearcoat: 0.8,
          normalStrength: 0.42,
          wear: 0.06,
          emissiveIntensity: 1.5,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 26, friction: 0.44, restitution: 0.16, windStrength: 0, damping: 0.25 },
        audioParams: { profile: 'glass_clink', baseFreqHz: 640, resonance: 0.7, decaySec: 0.44 },
        vrmAnchors: [
          {
            id: 'headlight_emitter_l',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.lightEmitters.headlightLeft,
            rotationEuler: [0, 0, 0],
          },
          {
            id: 'headlight_emitter_r',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.lightEmitters.headlightRight,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'optics_rally_4pod',
      label: 'Rally 4-Pod Night Stage',
      recipe: {
        version: '1.0.0',
        name: 'WRC Rally 4-Pod Auxiliary Headlamps, OLED Bar & Mirror Tint',
        seed: 5598,
        family: 'custom_asset',
        customAssetId: 'lighting_windshield',
        presetId: 'optics_rally_4pod',
        geometryParams: {
          headlightStyle: 2,
          taillightStyle: 0,
          glassTint: 2,
          vehicleWidth: 1.68,
          windshieldRake: 38,
          lightIntensity: 2.0,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'optical_glass',
          baseColor: '#1e232c',
          accentColor: '#ffaa22',
          roughness: 0.12,
          metalness: 0.9,
          clearcoat: 0.88,
          normalStrength: 0.44,
          wear: 0.08,
          emissiveIntensity: 2.0,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 27, friction: 0.44, restitution: 0.15, windStrength: 0, damping: 0.25 },
        audioParams: { profile: 'glass_clink', baseFreqHz: 660, resonance: 0.72, decaySec: 0.45 },
        vrmAnchors: [
          {
            id: 'headlight_emitter_l',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.lightEmitters.headlightLeft,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_LightingWindshield_Asset';
    root.userData.vehicleHardpoints = DEFAULT_VEHICLE_HARDPOINTS;

    const g = recipe.geometryParams;
    const headStyle = Math.max(0, Math.min(2, Math.round(g.headlightStyle ?? 1)));
    const tailStyle = Math.max(0, Math.min(1, Math.round(g.taillightStyle ?? 0)));
    const tintMode = Math.max(0, Math.min(2, Math.round(g.glassTint ?? 1)));
    const spanW = THREE.MathUtils.clamp(g.vehicleWidth ?? 1.72, 1.36, 2.0);
    const rakeRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.windshieldRake ?? 44, 18, 58));
    const glowInt = THREE.MathUtils.clamp(g.lightIntensity ?? 1.6, 0.5, 2.6);

    const disposables: Array<{ dispose: () => void }> = [];
    const halfW = spanW * 0.5;

    const housingMat = new THREE.MeshStandardMaterial({ color: 0x1e232c, roughness: 0.42, metalness: 0.76 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f2, roughness: 0.12, metalness: 0.96 });
    const drlWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xeef8ff,
      emissiveIntensity: glowInt,
      roughness: 0.1,
    });
    const tailRedMat = new THREE.MeshStandardMaterial({
      color: 0xff2832,
      emissive: 0xff1c24,
      emissiveIntensity: glowInt * 0.9,
      roughness: 0.12,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xffa61a,
      emissive: 0xff9200,
      emissiveIntensity: glowInt * 0.75,
      roughness: 0.16,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: tintMode === 0 ? 0xdbeeff : tintMode === 1 ? 0x1a2634 : 0x5c7c9a,
      metalness: tintMode === 2 ? 0.65 : 0.08,
      roughness: 0.08,
      transparent: true,
      opacity: tintMode === 0 ? 0.34 : tintMode === 1 ? 0.58 : 0.74,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposables.push(housingMat, chromeMat, drlWhiteMat, tailRedMat, amberMat, glassMat);

    // =========================================================================
    // TIER 0: LAMINATED WINDSHIELD, PERIMETER FRAME & ARTICULATED WIPERS
    // =========================================================================
    const windTier = new THREE.Group();
    windTier.name = 'windshield_frame_tier';

    const glassW = spanW * 0.76;
    const glassH = 0.62;
    const windPivot = new THREE.Group();
    windPivot.position.set(0, 0.36, 0.18);
    windPivot.rotation.x = -rakeRad;

    const frameParts: THREE.BufferGeometry[] = [];
    const topBar = new THREE.BoxGeometry(glassW * 0.9, 0.036, 0.036);
    topBar.translate(0, glassH * 0.5, 0);
    const botBar = new THREE.BoxGeometry(glassW, 0.044, 0.044);
    botBar.translate(0, -glassH * 0.5, 0);
    frameParts.push(topBar, botBar);
    for (const side of [-1, 1]) {
      const pillar = new THREE.BoxGeometry(0.042, glassH + 0.04, 0.038);
      pillar.rotateZ(side * 0.08);
      pillar.translate(side * (glassW * 0.475), 0, 0);
      frameParts.push(pillar);
    }
    const frameGeo = mergeStaticGeometries(frameParts);
    const glassGeo = new THREE.BoxGeometry(glassW * 0.92, glassH * 0.94, 0.01);
    disposables.push(frameGeo, glassGeo);

    const frameMesh = new THREE.Mesh(frameGeo, housingMat);
    frameMesh.castShadow = true;
    windPivot.add(frameMesh, new THREE.Mesh(glassGeo, glassMat));

    // Dual Articulated Windshield Wipers (`wiper_left_spin`, `wiper_right_spin`)
    const makeWiper = (name: string, xOff: number) => {
      const wg = new THREE.Group();
      wg.name = name;
      wg.position.set(xOff, -glassH * 0.46, 0.026);
      const arm = new THREE.BoxGeometry(0.012, 0.38, 0.012);
      arm.translate(0, 0.19, 0);
      const blade = new THREE.BoxGeometry(0.008, 0.28, 0.016);
      blade.translate(0, 0.28, -0.008);
      const merged = mergeStaticGeometries([arm, blade]);
      disposables.push(merged);
      wg.add(new THREE.Mesh(merged, housingMat));
      wg.rotation.z = -1.25;
      return wg;
    };
    const wiperL = makeWiper('wiper_left_spin', -glassW * 0.24);
    const wiperR = makeWiper('wiper_right_spin', glassW * 0.08);
    windPivot.add(wiperL, wiperR);
    windTier.add(windPivot);

    // =========================================================================
    // TIER 1: HEADLIGHT BUCKETS (ROUND HALOS / QUAD GT / RALLY 4-POD)
    // =========================================================================
    const headTier = new THREE.Group();
    headTier.name = 'headlights_tier';

    const headZ = 0.72;
    const headY = 0.18;
    const hBucketParts: THREE.BufferGeometry[] = [];
    const hGlowParts: THREE.BufferGeometry[] = [];
    const hAmberParts: THREE.BufferGeometry[] = [];

    if (headStyle === 0) {
      // 7" Classic Round Buckets + Glowing LED DRL Halos + Center Projectors
      for (const side of [-1, 1]) {
        const hx = side * (halfW - 0.18);
        const can = new THREE.CylinderGeometry(0.095, 0.082, 0.12, 22);
        can.rotateX(Math.PI / 2);
        can.translate(hx, headY, headZ - 0.05);
        hBucketParts.push(can);
        const halo = new THREE.TorusGeometry(0.082, 0.01, 10, 24);
        halo.translate(hx, headY, headZ + 0.015);
        hGlowParts.push(halo);
        const proj = new THREE.CylinderGeometry(0.036, 0.036, 0.018, 16);
        proj.rotateX(Math.PI / 2);
        proj.translate(hx, headY, headZ + 0.012);
        hGlowParts.push(proj);
        const turn = new THREE.BoxGeometry(0.068, 0.022, 0.018);
        turn.translate(hx + side * 0.09, headY - 0.06, headZ);
        hAmberParts.push(turn);
      }
    } else if (headStyle === 1) {
      // Quad GT Laser Projectors + Sharp Angular DRL Light Blades
      for (const side of [-1, 1]) {
        const hx = side * (halfW - 0.22);
        const box = new THREE.BoxGeometry(0.3, 0.11, 0.14);
        box.rotateY(-side * 0.16);
        box.translate(hx, headY, headZ - 0.04);
        hBucketParts.push(box);
        for (const ox of [-0.065, 0.055]) {
          const lens = new THREE.CylinderGeometry(0.034, 0.034, 0.02, 16);
          lens.rotateX(Math.PI / 2);
          lens.translate(hx + ox, headY + 0.005, headZ + 0.03);
          hGlowParts.push(lens);
        }
        const drlBlade = new THREE.BoxGeometry(0.27, 0.014, 0.016);
        drlBlade.rotateY(-side * 0.16);
        drlBlade.translate(hx, headY - 0.042, headZ + 0.036);
        hGlowParts.push(drlBlade);
        const amb = new THREE.BoxGeometry(0.055, 0.018, 0.016);
        amb.translate(hx + side * 0.12, headY + 0.036, headZ + 0.024);
        hAmberParts.push(amb);
      }
    } else {
      // WRC Rally 4-Pod Hood Light Bar + Twin Corner Headlamps
      const podShell = new THREE.BoxGeometry(0.84, 0.13, 0.18);
      podShell.translate(0, headY + 0.1, headZ - 0.04);
      hBucketParts.push(podShell);
      for (const px of [-0.3, -0.1, 0.1, 0.3]) {
        const lamp = new THREE.CylinderGeometry(0.064, 0.058, 0.036, 18);
        lamp.rotateX(Math.PI / 2);
        lamp.translate(px, headY + 0.1, headZ + 0.055);
        hGlowParts.push(lamp);
      }
      for (const side of [-1, 1]) {
        const corner = new THREE.BoxGeometry(0.2, 0.095, 0.12);
        corner.translate(side * (halfW - 0.18), headY, headZ - 0.04);
        hBucketParts.push(corner);
        const turn = new THREE.BoxGeometry(0.16, 0.024, 0.018);
        turn.translate(side * (halfW - 0.18), headY - 0.02, headZ + 0.025);
        hAmberParts.push(turn);
      }
    }

    const hBucketsGeo = mergeStaticGeometries(hBucketParts);
    const hGlowGeo = mergeStaticGeometries(hGlowParts);
    const hAmberGeo = mergeStaticGeometries(hAmberParts);
    disposables.push(hBucketsGeo, hGlowGeo, hAmberGeo);
    headTier.add(
      new THREE.Mesh(hBucketsGeo, housingMat),
      new THREE.Mesh(hGlowGeo, drlWhiteMat),
      new THREE.Mesh(hAmberGeo, amberMat),
    );

    // =========================================================================
    // TIER 2: REAR OLED TAILLIGHT BAR OR QUAD ROUND RACE TAIL LAMPS
    // =========================================================================
    const tailTier = new THREE.Group();
    tailTier.name = 'taillights_tier';
    const tailZ = -0.64;
    const tailY = 0.22;

    const tBucketParts: THREE.BufferGeometry[] = [];
    const tRedParts: THREE.BufferGeometry[] = [];

    if (tailStyle === 0) {
      const barShell = new THREE.BoxGeometry(spanW * 0.9, 0.092, 0.09);
      barShell.translate(0, tailY, tailZ);
      tBucketParts.push(barShell);
      const oledBlade = new THREE.BoxGeometry(spanW * 0.86, 0.024, 0.018);
      oledBlade.translate(0, tailY + 0.014, tailZ - 0.048);
      tRedParts.push(oledBlade);
      for (const side of [-1, 1]) {
        const wingBlade = new THREE.BoxGeometry(0.28, 0.03, 0.018);
        wingBlade.translate(side * (spanW * 0.3), tailY - 0.02, tailZ - 0.048);
        tRedParts.push(wingBlade);
      }
    } else {
      for (const side of [-1, 1]) {
        const plate = new THREE.BoxGeometry(0.32, 0.13, 0.075);
        plate.translate(side * (halfW - 0.22), tailY, tailZ);
        tBucketParts.push(plate);
        for (const ox of [-0.072, 0.072]) {
          const ring = new THREE.TorusGeometry(0.046, 0.012, 10, 20);
          ring.translate(side * (halfW - 0.22) + ox, tailY, tailZ - 0.04);
          tRedParts.push(ring);
        }
      }
    }

    const tBucketsGeo = mergeStaticGeometries(tBucketParts);
    const tRedGeo = mergeStaticGeometries(tRedParts);
    disposables.push(tBucketsGeo, tRedGeo);
    tailTier.add(new THREE.Mesh(tBucketsGeo, housingMat), new THREE.Mesh(tRedGeo, tailRedMat));

    root.add(windTier, headTier, tailTier);

    root.userData.stepBenchSpin = (_dt: number, elapsed: number) => {
      const sweep = -1.25 + (Math.sin(elapsed * 3.4) * 0.5 + 0.5) * 1.45;
      wiperL.rotation.z = sweep;
      wiperR.rotation.z = sweep;
    };

    const applyExplode = (explodeM: number) => {
      headTier.position.z = explodeM * 0.72;
      tailTier.position.z = -explodeM * 0.72;
      windTier.position.y = explodeM * 0.55;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Headlights, OLED Taillight Bar & Laminated Windshield
  const spanW = params.vehicleWidth ?? 1.72;
  const glassGeo = new THREE.BoxGeometry(spanW * 0.72, 0.58, 0.012);
  const barGeo = new THREE.BoxGeometry(spanW * 0.86, 0.045, 0.06);
  disposables.push(glassGeo, barGeo);

  const windTier = new THREE.Group();
  windTier.name = 'windshield_frame_tier';
  const glass = new THREE.Mesh(glassGeo, secondaryMat);
  glass.position.set(0, 0.36 + recipe.constructionTiers.explodeM * 0.55, 0.18);
  glass.rotation.x = -0.7;
  windTier.add(glass);

  const tailTier = new THREE.Group();
  tailTier.name = 'taillights_tier';
  const bar = new THREE.Mesh(barGeo, accentMat);
  bar.position.set(0, 0.22, -0.64 - recipe.constructionTiers.explodeM * 0.72);
  tailTier.add(bar);

  root.add(windTier, tailTier);
  const update = (_dt: number, _elapsed: number) => {};`,
};
