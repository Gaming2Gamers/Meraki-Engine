import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { DEFAULT_VEHICLE_HARDPOINTS } from './vehicleHardpoints';

export const RACE_DASHBOARD_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'race_dashboard',
  shortLabel: 'Race Dash & Gauges',
  name: 'Race Dashboard, Telemetry Cluster & Switch Panel',
  category: 'Cockpit & Armor',
  description:
    'Sculpted carbon or flocked race dashboard cowl with switchable MoTeC-style digital telemetry screen + glowing RPM shift lights or 5-dial analog gauge pods, angled toggle-switch & start-button console, rotary traction/bias dials, and passenger-side FIA fire suppression bottle.',
  sliders: [
    {
      key: 'clusterType',
      label: 'Gauge Cluster',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Digital Race' },
        { value: 1, label: 'Analog 5-Pod' },
      ],
    },
    {
      key: 'fireBottle',
      label: 'Safety System',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: '+ FIA Bottle' },
        { value: 1, label: 'Dash Only' },
      ],
    },
    {
      key: 'dashFinish',
      label: 'Cowl Finish',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Carbon' },
        { value: 1, label: 'Flocked' },
      ],
    },
    { key: 'dashWidth', label: 'Dashboard Width', min: 1.15, max: 1.58, step: 0.04, unit: 'm' },
    { key: 'dashDepth', label: 'Cowl Depth', min: 0.26, max: 0.44, step: 0.02, unit: 'm' },
    { key: 'podTilt', label: 'Console Angle', min: 6, max: 28, step: 2, unit: '°' },
  ],
  presets: [
    {
      id: 'dash_gt3_digital',
      label: 'GT3 Digital Carbon Dash',
      recipe: {
        version: '1.0.0',
        name: 'GT3 Carbon Race Dashboard, Digital Telemetry & FIA Fire Bottle',
        seed: 8810,
        family: 'custom_asset',
        customAssetId: 'race_dashboard',
        presetId: 'dash_gt3_digital',
        geometryParams: {
          clusterType: 0,
          fireBottle: 0,
          dashFinish: 0,
          dashWidth: 1.38,
          dashDepth: 0.34,
          podTilt: 16,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.004, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1f242c',
          accentColor: '#e59a38',
          roughness: 0.3,
          metalness: 0.42,
          clearcoat: 0.68,
          normalStrength: 0.54,
          wear: 0.08,
          emissiveIntensity: 0.65,
          patternScale: 4.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 11.4, friction: 0.72, restitution: 0.14, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'soft_cloth', baseFreqHz: 260, resonance: 0.46, decaySec: 0.38 },
        vrmAnchors: [
          {
            id: 'start_button_reach',
            role: 'hand_grip_r',
            position: DEFAULT_VEHICLE_HARDPOINTS.handIKTargets.shifterGrip,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'dash_rally_analog',
      label: 'Flocked Analog 5-Pod',
      recipe: {
        version: '1.0.0',
        name: 'Flocked Rally Dashboard with 5-Dial Analog Gauge Cluster',
        seed: 8854,
        family: 'custom_asset',
        customAssetId: 'race_dashboard',
        presetId: 'dash_rally_analog',
        geometryParams: {
          clusterType: 1,
          fireBottle: 0,
          dashFinish: 1,
          dashWidth: 1.34,
          dashDepth: 0.36,
          podTilt: 20,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.005, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'velvet_sheen',
          baseColor: '#1a1e25',
          accentColor: '#d42228',
          roughness: 0.9,
          metalness: 0.06,
          clearcoat: 0.04,
          normalStrength: 0.62,
          wear: 0.16,
          emissiveIntensity: 0.55,
          patternScale: 4.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 13.2, friction: 0.84, restitution: 0.12, windStrength: 0, damping: 0.34 },
        audioParams: { profile: 'soft_cloth', baseFreqHz: 220, resonance: 0.42, decaySec: 0.36 },
        vrmAnchors: [
          {
            id: 'start_button_reach',
            role: 'hand_grip_r',
            position: DEFAULT_VEHICLE_HARDPOINTS.handIKTargets.shifterGrip,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'dash_baja_minimal',
      label: 'Baja Minimal Switch Dash',
      recipe: {
        version: '1.0.0',
        name: 'Baja Trophy Narrow Dash Cowl & Waterproof Switch Console',
        seed: 8892,
        family: 'custom_asset',
        customAssetId: 'race_dashboard',
        presetId: 'dash_baja_minimal',
        geometryParams: {
          clusterType: 0,
          fireBottle: 1,
          dashFinish: 1,
          dashWidth: 1.2,
          dashDepth: 0.28,
          podTilt: 14,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.004, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'velvet_sheen',
          baseColor: '#232831',
          accentColor: '#2596be',
          roughness: 0.86,
          metalness: 0.1,
          clearcoat: 0.06,
          normalStrength: 0.6,
          wear: 0.22,
          emissiveIntensity: 0.6,
          patternScale: 3.8,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 8.6, friction: 0.8, restitution: 0.14, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'soft_cloth', baseFreqHz: 240, resonance: 0.44, decaySec: 0.35 },
        vrmAnchors: [
          {
            id: 'start_button_reach',
            role: 'hand_grip_r',
            position: DEFAULT_VEHICLE_HARDPOINTS.handIKTargets.shifterGrip,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
  ],

  generate: (recipe, materials) => {
    const root = new THREE.Group();
    root.name = 'Custom_RaceDashboard_Asset';
    root.userData.vehicleHardpoints = DEFAULT_VEHICLE_HARDPOINTS;

    const g = recipe.geometryParams;
    const isAnalog = Math.round(g.clusterType ?? 0) >= 1;
    const hasFireBottle = Math.round(g.fireBottle ?? 0) === 0;
    const isFlocked = Math.round(g.dashFinish ?? 0) >= 1;
    const dashW = THREE.MathUtils.clamp(g.dashWidth ?? 1.38, 1.1, 1.64);
    const dashD = THREE.MathUtils.clamp(g.dashDepth ?? 0.34, 0.24, 0.48);
    const tiltRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.podTilt ?? 16, 4, 32));

    const disposables: Array<{ dispose: () => void }> = [];
    const baseY = 0.24;
    const driverX = -dashW * 0.27;

    const flockMat = new THREE.MeshStandardMaterial({ color: 0x1a1e25, roughness: 0.92, metalness: 0.04 });
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0xd6dde8, roughness: 0.16, metalness: 0.94 });
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x222732, roughness: 0.36, metalness: 0.72 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd82228, roughness: 0.32, metalness: 0.55 });
    const screenGlowMat = new THREE.MeshStandardMaterial({
      color: 0x0e2a3a,
      emissive: 0x1ca6e8,
      emissiveIntensity: 0.95,
      roughness: 0.12,
      metalness: 0.1,
    });
    const shiftLedMat = new THREE.MeshStandardMaterial({
      color: 0x22ff66,
      emissive: 0x22ff66,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const needleMat = new THREE.MeshStandardMaterial({
      color: 0xff6210,
      emissive: 0xff5200,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });
    disposables.push(flockMat, bezelMat, panelMat, redMat, screenGlowMat, shiftLedMat, needleMat);

    // =========================================================================
    // TIER 0: SCULPTED DASH COWL, DRIVER BINNACLE HOOD & MOUNTING LEGS
    // =========================================================================
    const cowlTier = new THREE.Group();
    cowlTier.name = 'dash_cowl_tier';

    const cowlParts: THREE.BufferGeometry[] = [];
    const topDeck = new THREE.BoxGeometry(dashW, 0.055, dashD);
    topDeck.translate(0, baseY + 0.14, 0);
    cowlParts.push(topDeck);

    const frontFace = new THREE.BoxGeometry(dashW * 0.98, 0.18, 0.045);
    frontFace.rotateX(-tiltRad);
    frontFace.translate(0, baseY + 0.05, dashD * 0.45);
    cowlParts.push(frontFace);

    // Sculpted glare-shield binnacle hood over driver instruments
    const hoodTop = new THREE.BoxGeometry(0.42, 0.025, 0.22);
    hoodTop.translate(driverX, baseY + 0.27, 0.06);
    cowlParts.push(hoodTop);
    for (const side of [-1, 1]) {
      const hoodSide = new THREE.BoxGeometry(0.024, 0.13, 0.22);
      hoodSide.translate(driverX + side * 0.2, baseY + 0.21, 0.06);
      cowlParts.push(hoodSide);
      // Tubular floor/A-pillar mounting struts grounding dash cleanly
      const leg = new THREE.BoxGeometry(0.042, baseY + 0.04, 0.042);
      leg.translate(side * (dashW * 0.45), (baseY + 0.04) * 0.5, -dashD * 0.28);
      cowlParts.push(leg);
    }

    const cowlGeo = mergeStaticGeometries(cowlParts);
    disposables.push(cowlGeo);
    const cowlMesh = new THREE.Mesh(cowlGeo, isFlocked ? flockMat : materials.primary);
    cowlMesh.castShadow = true;
    cowlMesh.receiveShadow = true;
    cowlTier.add(cowlMesh);

    // =========================================================================
    // TIER 1: DIGITAL MOTEC TELEMETRY DISPLAY OR 5-DIAL ANALOG GAUGE CLUSTER
    // =========================================================================
    const clusterTier = new THREE.Group();
    clusterTier.name = 'gauge_cluster_tier';

    if (isAnalog) {
      const bezelParts: THREE.BufferGeometry[] = [];
      const dialFaceParts: THREE.BufferGeometry[] = [];
      const needleParts: THREE.BufferGeometry[] = [];
      const dialConfigs: Array<[number, number, number, number]> = [
        [driverX - 0.12, baseY + 0.19, 0.052, 0.6], // Tachometer
        [driverX + 0.01, baseY + 0.19, 0.052, -0.4], // Speedo / Gear
        [driverX + 0.12, baseY + 0.21, 0.032, 0.9], // Boost
        [driverX + 0.12, baseY + 0.14, 0.032, -0.8], // Oil Pressure
        [0, baseY + 0.19, 0.036, 0.2], // Center Water Temp
      ];
      for (const [gx, gy, gr, nang] of dialConfigs) {
        const ring = new THREE.TorusGeometry(gr, 0.006, 8, 20);
        ring.translate(gx, gy, dashD * 0.46);
        bezelParts.push(ring);
        const face = new THREE.CylinderGeometry(gr * 0.95, gr * 0.95, 0.012, 18);
        face.rotateX(Math.PI / 2);
        face.translate(gx, gy, dashD * 0.452);
        dialFaceParts.push(face);
        const needle = new THREE.BoxGeometry(0.005, gr * 0.78, 0.006);
        needle.translate(0, gr * 0.34, 0);
        needle.rotateZ(nang);
        needle.translate(gx, gy, dashD * 0.465);
        needleParts.push(needle);
      }
      const bezelsGeo = mergeStaticGeometries(bezelParts);
      const facesGeo = mergeStaticGeometries(dialFaceParts);
      const needlesGeo = mergeStaticGeometries(needleParts);
      disposables.push(bezelsGeo, facesGeo, needlesGeo);
      clusterTier.add(
        new THREE.Mesh(bezelsGeo, bezelMat),
        new THREE.Mesh(facesGeo, panelMat),
        new THREE.Mesh(needlesGeo, needleMat),
      );
    } else {
      // Digital Motorsport LCD Telemetry Display + Multi-LED RPM Shift Light Bar
      const frameGeo = new THREE.BoxGeometry(0.28, 0.135, 0.024);
      frameGeo.translate(driverX, baseY + 0.19, dashD * 0.44);
      const lcdGeo = new THREE.BoxGeometry(0.24, 0.095, 0.008);
      lcdGeo.translate(driverX, baseY + 0.184, dashD * 0.456);
      const ledBarGeo = new THREE.BoxGeometry(0.22, 0.014, 0.008);
      ledBarGeo.translate(driverX, baseY + 0.244, dashD * 0.456);
      disposables.push(frameGeo, lcdGeo, ledBarGeo);
      clusterTier.add(
        new THREE.Mesh(frameGeo, panelMat),
        new THREE.Mesh(lcdGeo, screenGlowMat),
        new THREE.Mesh(ledBarGeo, shiftLedMat),
      );
    }

    // =========================================================================
    // TIER 2: CENTER TOGGLE SWITCH PANEL, START BUTTON & FIA FIRE BOTTLE
    // =========================================================================
    const switchTier = new THREE.Group();
    switchTier.name = 'switch_panel_tier';

    const swPlateGeo = new THREE.BoxGeometry(0.24, 0.16, 0.022);
    swPlateGeo.rotateX(-tiltRad);
    swPlateGeo.translate(0.02, baseY + 0.05, dashD * 0.48);

    const toggleParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const tx = -0.065 + i * 0.032;
      const tog = new THREE.CylinderGeometry(0.004, 0.004, 0.026, 8);
      tog.rotateX(Math.PI / 2 - 0.3);
      tog.translate(tx, baseY + 0.08, dashD * 0.5);
      toggleParts.push(tog);
    }
    for (const kx of [-0.04, 0.03]) {
      const knob = new THREE.CylinderGeometry(0.015, 0.015, 0.022, 14);
      knob.rotateX(Math.PI / 2);
      knob.translate(kx, baseY + 0.02, dashD * 0.505);
      toggleParts.push(knob);
    }
    const togglesGeo = mergeStaticGeometries(toggleParts);

    // Guarded Red Master Ignition Toggle + Engine Start Push-Button
    const redParts: THREE.BufferGeometry[] = [];
    const startBtn = new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16);
    startBtn.rotateX(Math.PI / 2);
    startBtn.translate(0.095, baseY + 0.02, dashD * 0.505);
    redParts.push(startBtn);
    const guardFlip = new THREE.BoxGeometry(0.022, 0.036, 0.026);
    guardFlip.translate(0.095, baseY + 0.085, dashD * 0.505);
    redParts.push(guardFlip);

    // Optional Passenger-Side FIA Halon Fire Suppression Bottle
    if (hasFireBottle) {
      const bottle = new THREE.CylinderGeometry(0.068, 0.068, 0.36, 18);
      bottle.rotateZ(Math.PI / 2);
      bottle.translate(dashW * 0.27, 0.08, 0.02);
      redParts.push(bottle);
      const valve = new THREE.CylinderGeometry(0.022, 0.022, 0.065, 12);
      valve.rotateZ(Math.PI / 2);
      valve.translate(dashW * 0.27 - 0.2, 0.08, 0.02);
      toggleParts.push(valve);
    }

    const redAccentsGeo = mergeStaticGeometries(redParts);
    disposables.push(swPlateGeo, togglesGeo, redAccentsGeo);
    switchTier.add(
      new THREE.Mesh(swPlateGeo, panelMat),
      new THREE.Mesh(togglesGeo, bezelMat),
      new THREE.Mesh(redAccentsGeo, redMat),
    );

    root.add(cowlTier, clusterTier, switchTier);

    const applyExplode = (explodeM: number) => {
      clusterTier.position.z = explodeM * 0.55;
      switchTier.position.z = explodeM * 0.72;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Race Dashboard, Telemetry Cluster & Switch Panel
  const dashW = params.dashWidth ?? 1.38;
  const cowlGeo = new THREE.BoxGeometry(dashW, 0.2, 0.34);
  const screenGeo = new THREE.BoxGeometry(0.28, 0.13, 0.024);
  disposables.push(cowlGeo, screenGeo);

  const cowlTier = new THREE.Group();
  cowlTier.name = 'dash_cowl_tier';
  const cowl = new THREE.Mesh(cowlGeo, primaryMat);
  cowl.position.y = 0.26;
  cowlTier.add(cowl);

  const clusterTier = new THREE.Group();
  clusterTier.name = 'gauge_cluster_tier';
  const screen = new THREE.Mesh(screenGeo, accentMat);
  screen.position.set(-dashW * 0.26, 0.42, 0.16 + recipe.constructionTiers.explodeM * 0.55);
  clusterTier.add(screen);

  root.add(cowlTier, clusterTier);
  const update = (_dt: number, _elapsed: number) => {};`,
};
