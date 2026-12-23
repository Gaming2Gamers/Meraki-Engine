import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { DEFAULT_VEHICLE_HARDPOINTS } from './vehicleHardpoints';

export const OFFROAD_TRIM_KIT_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'offroad_trim_kit',
  shortLabel: 'Sliders, Rack & Trim',
  name: 'Rock Sliders, Expedition Roof Rack, 50" LED Bar & Ram Snorkel',
  category: 'Bodywork & Aero',
  description:
    'Trail-ready off-road exterior armor & overland trim kit: heavy-wall DOM tubular rock sliders with kickout steps and frame gussets, expedition roof rack with 50" curved dual-row LED light bar and recovery traction boards, swept Parallel-Transport ram-air intake snorkel, urethane rally mud flaps, anodized hood pins, and forged recovery shackles.',
  sliders: [
    {
      key: 'rackSetup',
      label: 'Roof Rack & LED',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Rack+LED' },
        { value: 1, label: 'Sliders' },
      ],
    },
    {
      key: 'snorkelKit',
      label: 'Ram-Air Snorkel',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: '+Snorkel' },
        { value: 1, label: 'None' },
      ],
    },
    {
      key: 'mudFlaps',
      label: 'Mud Flaps',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Rally' },
        { value: 1, label: 'Clean' },
      ],
    },
    { key: 'kitWidth', label: 'Armor Span Width', min: 1.5, max: 1.94, step: 0.04, unit: 'm' },
    { key: 'sliderLength', label: 'Slider Rail Len', min: 1.36, max: 1.92, step: 0.04, unit: 'm' },
    { key: 'rackHeight', label: 'Roof Rack Height', min: 0.78, max: 1.12, step: 0.04, unit: 'm' },
  ],
  presets: [
    {
      id: 'trim_expedition_full',
      label: 'Full Overland Rack + LED + Snorkel',
      recipe: {
        version: '1.0.0',
        name: 'Expedition Roof Rack, 50" LED Light Bar, Rock Sliders & Ram Snorkel',
        seed: 6604,
        family: 'custom_asset',
        customAssetId: 'offroad_trim_kit',
        presetId: 'trim_expedition_full',
        geometryParams: {
          rackSetup: 0,
          snorkelKit: 0,
          mudFlaps: 0,
          kitWidth: 1.74,
          sliderLength: 1.64,
          rackHeight: 0.94,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.01, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#222730',
          accentColor: '#e85d1a',
          roughness: 0.56,
          metalness: 0.68,
          clearcoat: 0.12,
          normalStrength: 0.52,
          wear: 0.14,
          emissiveIntensity: 1.7,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 74, friction: 0.54, restitution: 0.12, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 245, resonance: 0.76, decaySec: 0.44 },
        vrmAnchors: [
          {
            id: 'roof_led_bar',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.lightEmitters.roofLightBar,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'trim_rock_crawler_sliders',
      label: 'Rock Crawler Sliders + Shackles',
      recipe: {
        version: '1.0.0',
        name: 'DOM Kickout Rock Sliders, Forged Tow Hooks & Rally Mud Flaps',
        seed: 6648,
        family: 'custom_asset',
        customAssetId: 'offroad_trim_kit',
        presetId: 'trim_rock_crawler_sliders',
        geometryParams: {
          rackSetup: 1,
          snorkelKit: 1,
          mudFlaps: 0,
          kitWidth: 1.7,
          sliderLength: 1.6,
          rackHeight: 0.88,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.01, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#282e38',
          accentColor: '#d93829',
          roughness: 0.58,
          metalness: 0.74,
          clearcoat: 0.1,
          normalStrength: 0.55,
          wear: 0.2,
          emissiveIntensity: 0.4,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 48, friction: 0.56, restitution: 0.12, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 220, resonance: 0.78, decaySec: 0.48 },
        vrmAnchors: [
          {
            id: 'tow_shackle_l',
            role: 'strap_mount',
            position: [-0.42, 0.22, 0.88],
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'trim_safari_snorkel_rack',
      label: 'Safari Rack + Snorkel (Clean)',
      recipe: {
        version: '1.0.0',
        name: 'Safari Expedition Roof Rack, LED Bar & Raised Ram-Air Snorkel',
        seed: 6692,
        family: 'custom_asset',
        customAssetId: 'offroad_trim_kit',
        presetId: 'trim_safari_snorkel_rack',
        geometryParams: {
          rackSetup: 0,
          snorkelKit: 0,
          mudFlaps: 1,
          kitWidth: 1.68,
          sliderLength: 1.56,
          rackHeight: 0.96,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.01, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#1e242c',
          accentColor: '#e5a024',
          roughness: 0.5,
          metalness: 0.7,
          clearcoat: 0.15,
          normalStrength: 0.48,
          wear: 0.1,
          emissiveIntensity: 1.8,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 68, friction: 0.52, restitution: 0.12, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 250, resonance: 0.75, decaySec: 0.44 },
        vrmAnchors: [
          {
            id: 'roof_led_bar',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.lightEmitters.roofLightBar,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_OffroadTrimKit_Asset';
    root.userData.vehicleHardpoints = DEFAULT_VEHICLE_HARDPOINTS;

    const g = recipe.geometryParams;
    const hasRack = Math.round(g.rackSetup ?? 0) === 0;
    const hasSnorkel = Math.round(g.snorkelKit ?? 0) === 0;
    const hasMudFlaps = Math.round(g.mudFlaps ?? 0) === 0;
    const kitW = THREE.MathUtils.clamp(g.kitWidth ?? 1.74, 1.46, 2.0);
    const sliderLen = THREE.MathUtils.clamp(g.sliderLength ?? 1.64, 1.3, 2.0);
    const rackH = THREE.MathUtils.clamp(g.rackHeight ?? 0.94, 0.72, 1.2);

    const disposables: Array<{ dispose: () => void }> = [];
    const halfW = kitW * 0.5;
    const halfSlider = sliderLen * 0.5;

    const steelMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#222730'),
      roughness: 0.54,
      metalness: 0.72,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0xcfd7e3,
      roughness: 0.24,
      metalness: 0.92,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#e85d1a'),
      roughness: 0.36,
      metalness: 0.45,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.84,
      metalness: 0.08,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xeef8ff,
      emissiveIntensity: 1.75,
      roughness: 0.1,
    });
    disposables.push(steelMat, alloyMat, accentMat, rubberMat, ledMat);

    // =========================================================================
    // TIER 0: DOM TUBULAR ROCK SLIDERS, KICKOUT STEPS, TOW HOOKS & HOOD PINS
    // =========================================================================
    const slidersTier = new THREE.Group();
    slidersTier.name = 'rock_sliders_tier';

    const sliderSteelParts: THREE.BufferGeometry[] = [];
    const sliderAlloyParts: THREE.BufferGeometry[] = [];
    const sliderAccentParts: THREE.BufferGeometry[] = [];

    // Grounded chassis subframe jig cross-rails tying Left & Right rock sliders together
    const innerRailX = halfW - 0.34;
    for (const side of [-1, 1]) {
      // Frame mounting rail
      const frameRail = new THREE.BoxGeometry(0.06, 0.07, sliderLen * 0.94);
      frameRail.translate(side * innerRailX, 0.075, 0);
      sliderSteelParts.push(frameRail);

      // Outer DOM Tubular Rub Rail + Rear Rock Kickout
      const mainTube = new THREE.CylinderGeometry(0.026, 0.026, sliderLen * 0.84, 14);
      mainTube.rotateX(Math.PI / 2);
      mainTube.translate(side * (halfW - 0.02), 0.1, 0.08);
      sliderSteelParts.push(mainTube);

      // Kickout flared rear section pushing obstacles away from rear quarter
      const kickTube = new THREE.CylinderGeometry(0.026, 0.026, 0.36, 12);
      kickTube.rotateX(Math.PI / 2);
      kickTube.rotateY(side * -0.26);
      kickTube.translate(side * (halfW + 0.03), 0.1, -halfSlider + 0.22);
      sliderSteelParts.push(kickTube);

      // Anti-slip dimple-die top tread plate
      const tread = new THREE.BoxGeometry(0.18, 0.014, sliderLen * 0.86);
      tread.translate(side * (halfW - 0.11), 0.12, 0.02);
      sliderAlloyParts.push(tread);

      // 4 Gusseted Outrigger Frame Mounting Legs per side
      for (let m = 0; m < 4; m++) {
        const mz = -halfSlider * 0.72 + (m / 3) * (sliderLen * 0.72);
        const leg = new THREE.BoxGeometry(0.28, 0.044, 0.044);
        leg.translate(side * (halfW - 0.18), 0.085, mz);
        sliderSteelParts.push(leg);
      }

      // Front Forged Recovery Tow Hooks & Articulating Red D-Ring Shackles + Hood Pins
      const hookBase = new THREE.BoxGeometry(0.06, 0.06, 0.14);
      hookBase.translate(side * 0.36, 0.1, halfSlider + 0.08);
      sliderSteelParts.push(hookBase);

      const hoodPinPlate = new THREE.CylinderGeometry(0.032, 0.034, 0.01, 14);
      hoodPinPlate.translate(side * 0.42, 0.145, halfSlider + 0.04);
      sliderAccentParts.push(hoodPinPlate);
      const hoodPinStud = new THREE.CylinderGeometry(0.007, 0.007, 0.034, 10);
      hoodPinStud.translate(side * 0.42, 0.165, halfSlider + 0.04);
      sliderAlloyParts.push(hoodPinStud);
    }

    // Twin crossmembers tying subframe rails cleanly
    for (const cz of [-halfSlider * 0.62, halfSlider * 0.62, halfSlider + 0.02]) {
      const cross = new THREE.BoxGeometry(innerRailX * 2, 0.052, 0.06);
      cross.translate(0, 0.072, cz);
      sliderSteelParts.push(cross);
    }

    const sSteelGeo = mergeStaticGeometries(sliderSteelParts);
    const sAlloyGeo = mergeStaticGeometries(sliderAlloyParts);
    const sAccGeo = mergeStaticGeometries(sliderAccentParts);
    disposables.push(sSteelGeo, sAlloyGeo, sAccGeo);

    const sSteelMesh = new THREE.Mesh(sSteelGeo, steelMat);
    sSteelMesh.castShadow = true;
    sSteelMesh.receiveShadow = true;
    slidersTier.add(
      sSteelMesh,
      new THREE.Mesh(sAlloyGeo, alloyMat),
      new THREE.Mesh(sAccGeo, accentMat),
    );

    // Articulating Forged D-Ring Shackles (animated slightly during Bench Spin)
    const shacklePivots: THREE.Group[] = [];
    for (const side of [-1, 1]) {
      const sp = new THREE.Group();
      sp.position.set(side * 0.36, 0.1, halfSlider + 0.14);
      const ring = new THREE.TorusGeometry(0.038, 0.011, 10, 18);
      ring.rotateY(Math.PI / 2);
      ring.translate(0, -0.022, 0.028);
      const pin = new THREE.CylinderGeometry(0.01, 0.01, 0.068, 10);
      pin.rotateZ(Math.PI / 2);
      disposables.push(ring, pin);
      sp.add(new THREE.Mesh(ring, accentMat), new THREE.Mesh(pin, alloyMat));
      slidersTier.add(sp);
      shacklePivots.push(sp);
    }

    // =========================================================================
    // TIER 1: EXPEDITION ROOF RACK, 50" DUAL-ROW LED LIGHT BAR & TRACTION BOARDS
    // =========================================================================
    const rackTier = new THREE.Group();
    rackTier.name = 'roof_rack_led_tier';

    if (hasRack) {
      const rackSteelParts: THREE.BufferGeometry[] = [];
      const rackAlloyParts: THREE.BufferGeometry[] = [];
      const rackAccentParts: THREE.BufferGeometry[] = [];
      const rackLedParts: THREE.BufferGeometry[] = [];

      const rackW = kitW * 0.78;
      const rackL = sliderLen * 0.88;
      const halfRW = rackW * 0.5;
      const halfRL = rackL * 0.5;

      // Perimeter Extruded Rack Basket Rails (Lower & Upper)
      for (const side of [-1, 1]) {
        const sideLower = new THREE.BoxGeometry(0.036, 0.044, rackL);
        sideLower.translate(side * halfRW, rackH, -0.06);
        rackSteelParts.push(sideLower);

        const sideUpper = new THREE.CylinderGeometry(0.016, 0.016, rackL * 0.92, 10);
        sideUpper.rotateX(Math.PI / 2);
        sideUpper.translate(side * halfRW, rackH + 0.09, -0.06);
        rackSteelParts.push(sideUpper);

        // 3 Structural A/B/C-Pillar Gutter-Mount Support Stanchions per side down to slider base
        for (const pz of [-halfRL * 0.78, 0, halfRL * 0.74]) {
          const strutH = rackH - 0.1;
          const leg = new THREE.BoxGeometry(0.032, strutH, 0.042);
          leg.rotateZ(side * 0.15);
          leg.translate(side * (halfRW + 0.07), 0.1 + strutH * 0.5, pz - 0.06);
          rackSteelParts.push(leg);
        }
      }

      // 5 Slotted T-Track Aluminum Crossbars
      for (let c = 0; c < 5; c++) {
        const cz = -halfRL + 0.08 + (c / 4) * (rackL - 0.16) - 0.06;
        const bar = new THREE.BoxGeometry(rackW, 0.026, 0.048);
        bar.translate(0, rackH, cz);
        rackAlloyParts.push(bar);
      }

      // Front Angled Wind Fairing + 50" Dual-Row Curved LED Light Bar
      const ledW = Math.min(1.26, rackW * 0.94);
      const ledZ = halfRL - 0.04;
      const ledHousing = new THREE.BoxGeometry(ledW, 0.076, 0.09);
      ledHousing.translate(0, rackH + 0.048, ledZ);
      rackSteelParts.push(ledHousing);

      // Dual-row LED optics strip
      for (const ry of [-0.016, 0.016]) {
        const ledRow = new THREE.BoxGeometry(ledW - 0.06, 0.022, 0.018);
        ledRow.translate(0, rackH + 0.048 + ry, ledZ + 0.048);
        rackLedParts.push(ledRow);
      }

      // Twin High-Visibility Orange Recovery Traction Boards strapped to rack top
      for (const side of [-1, 1]) {
        const board = new THREE.BoxGeometry(0.28, 0.032, 0.82);
        board.translate(side * (halfRW * 0.44), rackH + 0.035, -0.18);
        rackAccentParts.push(board);
        for (let t = 0; t < 7; t++) {
          const tooth = new THREE.BoxGeometry(0.24, 0.014, 0.026);
          tooth.translate(side * (halfRW * 0.44), rackH + 0.056, -0.5 + t * 0.105);
          rackAccentParts.push(tooth);
        }
      }

      const rSteelGeo = mergeStaticGeometries(rackSteelParts);
      const rAlloyGeo = mergeStaticGeometries(rackAlloyParts);
      const rAccGeo = mergeStaticGeometries(rackAccentParts);
      const rLedGeo = mergeStaticGeometries(rackLedParts);
      disposables.push(rSteelGeo, rAlloyGeo, rAccGeo, rLedGeo);

      const rSteelMesh = new THREE.Mesh(rSteelGeo, steelMat);
      rSteelMesh.castShadow = true;
      rackTier.add(
        rSteelMesh,
        new THREE.Mesh(rAlloyGeo, alloyMat),
        new THREE.Mesh(rAccGeo, accentMat),
        new THREE.Mesh(rLedGeo, ledMat),
      );
    }

    // =========================================================================
    // TIER 2: SWEPT RAM-AIR INTAKE SNORKEL & URETHANE RALLY MUD FLAPS
    // =========================================================================
    const trimTier = new THREE.Group();
    trimTier.name = 'snorkel_trim_tier';

    const trimRubberParts: THREE.BufferGeometry[] = [];
    const trimAlloyParts: THREE.BufferGeometry[] = [];

    if (hasSnorkel) {
      // Twist-free CatmullRom swept composite snorkel rising from right fender up A-pillar
      const sx = halfW - 0.06;
      const topY = hasRack ? rackH + 0.08 : 0.92;
      const snorkelCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx - 0.14, 0.34, halfSlider * 0.58),
        new THREE.Vector3(sx + 0.02, 0.38, halfSlider * 0.52),
        new THREE.Vector3(sx + 0.04, 0.44, halfSlider * 0.26),
        new THREE.Vector3(sx + 0.02, 0.68, halfSlider * 0.18),
        new THREE.Vector3(sx - 0.06, topY, halfSlider * 0.08),
      ]);
      const snorkelTube = new THREE.TubeGeometry(snorkelCurve, 28, 0.042, 12, false);
      trimRubberParts.push(snorkelTube);

      // Directional forward-facing Ram-Air Intake Head + Slatted Debris Grille
      const ramHead = new THREE.BoxGeometry(0.11, 0.12, 0.16);
      ramHead.translate(sx - 0.06, topY + 0.04, halfSlider * 0.08 + 0.04);
      trimRubberParts.push(ramHead);

      const ramGrille = new THREE.BoxGeometry(0.09, 0.09, 0.016);
      ramGrille.translate(sx - 0.06, topY + 0.04, halfSlider * 0.08 + 0.122);
      trimAlloyParts.push(ramGrille);

      // Stainless A-pillar clamp bracket
      const clamp = new THREE.BoxGeometry(0.09, 0.032, 0.032);
      clamp.translate(sx - 0.02, topY - 0.18, halfSlider * 0.14);
      trimAlloyParts.push(clamp);
    }

    if (hasMudFlaps) {
      // 4 Heavy-Duty Urethane Rally Mud Flaps with Brushed Stainless Mounting Plates
      for (const side of [-1, 1]) {
        for (const fz of [halfSlider * 0.72, -halfSlider * 0.88]) {
          const flap = new THREE.BoxGeometry(0.28, 0.34, 0.012);
          flap.rotateX(-0.08);
          flap.translate(side * (halfW - 0.12), 0.18, fz);
          trimRubberParts.push(flap);

          const hanger = new THREE.BoxGeometry(0.26, 0.036, 0.018);
          hanger.translate(side * (halfW - 0.12), 0.33, fz + 0.008);
          trimAlloyParts.push(hanger);
        }
      }
    }

    if (trimRubberParts.length > 0) {
      const trRubGeo = mergeStaticGeometries(trimRubberParts);
      disposables.push(trRubGeo);
      const rubMesh = new THREE.Mesh(trRubGeo, rubberMat);
      rubMesh.castShadow = true;
      trimTier.add(rubMesh);
    }
    if (trimAlloyParts.length > 0) {
      const trAllGeo = mergeStaticGeometries(trimAlloyParts);
      disposables.push(trAllGeo);
      trimTier.add(new THREE.Mesh(trAllGeo, alloyMat));
    }

    root.add(slidersTier, rackTier, trimTier);

    root.userData.stepBenchSpin = (_dt: number, elapsed: number) => {
      // Pulse 50" LED light bar high-beam intensity & gently swing forged recovery shackles
      ledMat.emissiveIntensity = 1.4 + Math.abs(Math.sin(elapsed * 4.5)) * 1.4;
      shacklePivots.forEach((sp, idx) => {
        sp.rotation.x = Math.sin(elapsed * 3.0 + idx * 0.8) * 0.28;
      });
    };

    const applyExplode = (explodeM: number) => {
      rackTier.position.y = explodeM * 0.62;
      trimTier.position.x = explodeM * 0.38;
      slidersTier.position.y = -explodeM * 0.22;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Rock Sliders, Expedition Roof Rack, 50" LED Bar & Ram Snorkel
  const kitW = params.kitWidth ?? 1.74;
  const rackH = params.rackHeight ?? 0.94;
  const sliderGeo = new THREE.BoxGeometry(0.2, 0.08, 1.6);
  const rackGeo = new THREE.BoxGeometry(kitW * 0.78, 0.08, 1.42);
  const snorkelGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.74, 12);
  disposables.push(sliderGeo, rackGeo, snorkelGeo);

  const slidersTier = new THREE.Group();
  slidersTier.name = 'rock_sliders_tier';
  for (const side of [-1, 1]) {
    const sl = new THREE.Mesh(sliderGeo, primaryMat);
    sl.position.set(side * (kitW * 0.44), 0.1, 0);
    slidersTier.add(sl);
  }

  const rackTier = new THREE.Group();
  rackTier.name = 'roof_rack_led_tier';
  const rack = new THREE.Mesh(rackGeo, secondaryMat);
  rack.position.set(0, rackH + recipe.constructionTiers.explodeM * 0.62, -0.06);
  rackTier.add(rack);

  const trimTier = new THREE.Group();
  trimTier.name = 'snorkel_trim_tier';
  const snork = new THREE.Mesh(snorkelGeo, secondaryMat);
  snork.position.set(kitW * 0.48 + recipe.constructionTiers.explodeM * 0.38, 0.6, 0.24);
  trimTier.add(snork);

  root.add(slidersTier, rackTier, trimTier);
  const update = (_dt: number, _elapsed: number) => {};`,
};
