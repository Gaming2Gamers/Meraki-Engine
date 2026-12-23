import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { makeCustomRecipe } from './recipeHelper';
import { solveMotoHardpoints } from './motoHardpoints';
import { buildMotoUsdForkParts, buildMotoWheelBrakeParts } from './motoFrontForkWheel';
import { buildMotoChassisPowertrainParts, buildMotoFairingErgoParts } from './motoFrameEngine';
import { createVtolAvionicsTexture } from './vtolFuselageWing';

/**
 * Parametric Motorcycle — Complete assembled 2-wheeler studio rig uniting all 4 modular sub-assemblies:
 *  1. Exact Rake-Trail-Offset steering head, inverted USD fork, billet clamps, radial calipers, bars & 5" TFT dash
 *  2. Lathe-profiled front & rear wheels/tires (Slick / ADV / MX Knobby), forged Y-spoke or wire rims & 330mm discs
 *  3. Trellis/perimeter chassis, V4 / V-Twin / Boxer / 800V Stressed HV Battery pack, titanium exhaust & TTX monoshock
 *  4. Sculpted fuel tank, aero winglets / ADV rally beak + crash bars + panniers, Rider + Pillion saddles & VRM anchors
 */
export const MOTORCYCLE_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'motorcycle_complete_v2',
  shortLabel: 'Parametric Motorcycle',
  name: 'Parametric Motorcycle (Superbike / Cruiser / ADV / MX / Electric 800V)',
  category: 'Motorcycles & Two-Wheelers',
  description:
    'Complete modular motorcycle solving exact rake-trail-offset geometry, inverted USD fork travel, radial 330mm brakes, TTX monoshock, swappable V4/V-Twin/Boxer/800V HV powertrains, aero winglets/panniers, and Rider + Pillion VRM anchors.',
  sliders: [
    {
      key: 'bikeClass',
      label: 'Motorcycle Class',
      min: 0,
      max: 4,
      step: 1,
      options: [
        { value: 0, label: 'Sport' },
        { value: 1, label: 'Cruiser' },
        { value: 2, label: 'ADV' },
        { value: 3, label: 'Dirt' },
        { value: 4, label: '800V' },
      ],
    },
    { key: 'rakeDeg', label: 'Steering Head Rake', min: 22, max: 34, step: 0.5, unit: '°' },
    { key: 'steerDeg', label: 'Handlebar Steer Angle', min: -35, max: 35, step: 2, unit: '°' },
    { key: 'forkCompress', label: 'Front Fork Compression', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'leanDeg', label: 'Cornering Lean Angle', min: -28, max: 28, step: 2, unit: '°' },
    { key: 'bodyXray', label: 'Fairing X-Ray Cutaway', min: 0, max: 1, step: 0.1, unit: 'x' },
    {
      key: 'liveryTone',
      label: 'Livery',
      min: 0,
      max: 4,
      step: 1,
      options: [
        { value: 0, label: 'Red' },
        { value: 1, label: 'White' },
        { value: 2, label: 'Orange' },
        { value: 3, label: 'Slate' },
        { value: 4, label: 'Cobalt' },
      ],
    },
    { key: 'wheelRpm', label: 'Wheel Spin Speed', min: 0, max: 80, step: 5, unit: 'rpm' },
  ],
  presets: [
    {
      id: 'moto_superbike_v4_corsa',
      label: 'Superbike V4 Corsa',
      recipe: makeCustomRecipe({
        customAssetId: 'motorcycle_complete_v2',
        presetId: 'moto_superbike_v4_corsa',
        name: 'Superbike V4 Corsa (Aero Winglets & 2-Up VRM)',
        seed: 9401,
        geometryParams: {
          bikeClass: 0,
          rakeDeg: 24.0,
          steerDeg: 10,
          forkCompress: 0.28,
          leanDeg: 0,
          bodyXray: 0,
          liveryTone: 0,
          wheelRpm: 30,
        },
        baseColor: '#dc2626',
        accentColor: '#d4a63a',
        colliderStrategy: 'convex_hull',
        massKg: 191,
        paddingM: 0.012,
        vrmAnchors: solveMotoHardpoints({ bikeClass: 0, rakeDeg: 24.0, includePillion: true }).vrmAnchors,
      }),
    },
    {
      id: 'moto_adv_rally_1300',
      label: 'ADV Rally 1300',
      recipe: makeCustomRecipe({
        customAssetId: 'motorcycle_complete_v2',
        presetId: 'moto_adv_rally_1300',
        name: 'ADV Rally 1300 Boxer (Crash Bars & Panniers)',
        seed: 9402,
        geometryParams: {
          bikeClass: 2,
          rakeDeg: 26.2,
          steerDeg: -12,
          forkCompress: 0.28,
          leanDeg: 0,
          bodyXray: 0,
          liveryTone: 1,
          wheelRpm: 25,
        },
        baseColor: '#edf2f8',
        accentColor: '#2563eb',
        colliderStrategy: 'convex_hull',
        massKg: 237,
        paddingM: 0.012,
        vrmAnchors: solveMotoHardpoints({ bikeClass: 2, rakeDeg: 26.2, includePillion: true }).vrmAnchors,
      }),
    },
    {
      id: 'moto_dirt_mx_450',
      label: 'Dirt MX 450 SX',
      recipe: makeCustomRecipe({
        customAssetId: 'motorcycle_complete_v2',
        presetId: 'moto_dirt_mx_450',
        name: 'Dirt MX 450 SX (310mm USD Fork & Knobbies)',
        seed: 9403,
        geometryParams: {
          bikeClass: 3,
          rakeDeg: 26.5,
          steerDeg: 14,
          forkCompress: 0.26,
          leanDeg: 0,
          bodyXray: 0,
          liveryTone: 2,
          wheelRpm: 25,
        },
        baseColor: '#f97316',
        accentColor: '#1e242e',
        colliderStrategy: 'convex_hull',
        massKg: 108.5,
        paddingM: 0.012,
        vrmAnchors: solveMotoHardpoints({ bikeClass: 3, rakeDeg: 26.5, includePillion: false }).vrmAnchors,
      }),
    },
    {
      id: 'moto_electric_street_800v',
      label: 'Electric Street 800V',
      recipe: makeCustomRecipe({
        customAssetId: 'motorcycle_complete_v2',
        presetId: 'moto_electric_street_800v',
        name: 'Electric Street 800V (Stressed HV Pack & X-Ray)',
        seed: 9404,
        geometryParams: {
          bikeClass: 4,
          rakeDeg: 24.8,
          steerDeg: -8,
          forkCompress: 0.28,
          leanDeg: 0,
          bodyXray: 0.2,
          liveryTone: 3,
          wheelRpm: 35,
        },
        baseColor: '#222832',
        accentColor: '#38bdf8',
        colliderStrategy: 'convex_hull',
        massKg: 220,
        paddingM: 0.012,
        vrmAnchors: solveMotoHardpoints({ bikeClass: 4, rakeDeg: 24.8, includePillion: true }).vrmAnchors,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const bikeClass = Math.round(gp.bikeClass ?? 0);
    const rakeDeg = gp.rakeDeg ?? 24.0;
    const steerDeg = THREE.MathUtils.clamp(gp.steerDeg ?? 10, -38, 38);
    const forkCompress = THREE.MathUtils.clamp(gp.forkCompress ?? 0.28, 0, 1);
    const leanDeg = THREE.MathUtils.clamp(gp.leanDeg ?? 0, -30, 30);
    const bodyXray = THREE.MathUtils.clamp(gp.bodyXray ?? 0, 0, 1);
    const liveryTone = Math.round(gp.liveryTone ?? 0);
    const wheelRpm = gp.wheelRpm ?? 30;

    const hp = solveMotoHardpoints({
      bikeClass,
      rakeDeg,
      forkCompress,
      includePillion: bikeClass !== 3,
    });

    const disposables: Array<{ dispose: () => void }> = [];
    const tftTex = createVtolAvionicsTexture(disposables);

    const treadMode = bikeClass === 3 ? 2 : bikeClass === 2 ? 1 : 0;
    const spokeStyle = bikeClass === 2 || bikeClass === 3 ? 1 : 0;

    // Build all 4 modular motorcycle sub-assemblies from shared hardpoint solver
    const frontWheel = buildMotoWheelBrakeParts({
      outerRadius: hp.frontTireR,
      tireWidth: hp.frontTireW,
      rimRatio: bikeClass === 3 ? 0.66 : 0.72,
      treadMode,
      spokeStyle,
      dualDisc: bikeClass !== 3,
    });
    const rearWheel = buildMotoWheelBrakeParts({
      outerRadius: hp.rearTireR,
      tireWidth: hp.rearTireW,
      rimRatio: bikeClass === 3 ? 0.66 : 0.72,
      treadMode,
      spokeStyle,
      dualDisc: false,
    });
    const fork = buildMotoUsdForkParts({
      forkLength: hp.forkLengthM,
      clampOffset: hp.clampOffsetM,
      frontTireR: hp.frontTireR,
      frontTireW: hp.frontTireW,
      bikeClass,
    });
    const chassis = buildMotoChassisPowertrainParts(hp);
    const fairing = buildMotoFairingErgoParts(hp);

    // Livery Palettes: 0=Corsa Red, 1=Alpine White, 2=Factory MX Orange, 3=Matte Graphite, 4=Cobalt Blue
    const bodyPalette = [0xdc2626, 0xedf2f8, 0xf97316, 0x252b35, 0x1d4ed8];
    const rimPalette = [0x1c2129, 0xd4a63a, 0x1c2129, 0x38bdf8, 0xd4a63a];
    const isMatte = liveryTone === 3;

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyPalette[liveryTone] ?? 0xdc2626,
      roughness: isMatte ? 0.44 : 0.16,
      metalness: isMatte ? 0.40 : 0.24,
      clearcoat: isMatte ? 0.20 : 0.94,
      transparent: bodyXray > 0.04,
      opacity: 1 - bodyXray * 0.68,
    });
    const solidBodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyPalette[liveryTone] ?? 0xdc2626,
      roughness: isMatte ? 0.44 : 0.16,
      metalness: isMatte ? 0.40 : 0.24,
      clearcoat: isMatte ? 0.20 : 0.94,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: bikeClass === 2 ? 0x9aa4b2 : 0x2a313d, roughness: 0.30, metalness: 0.84 });
    const engineMat = new THREE.MeshStandardMaterial({ color: 0x4c5664, roughness: 0.36, metalness: 0.80 });
    const exhaustMat = new THREE.MeshPhysicalMaterial({ color: 0x8f7d72, roughness: 0.20, metalness: 0.94, clearcoat: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({ color: bikeClass === 3 ? 0xc4ccd8 : 0xd4a63a, roughness: 0.20, metalness: 0.92 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6eef8, roughness: 0.12, metalness: 0.96 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.40, metalness: 0.72 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.86, metalness: 0.06 });
    const rimMat = new THREE.MeshPhysicalMaterial({ color: rimPalette[liveryTone] ?? 0x1c2129, roughness: 0.24, metalness: 0.84, clearcoat: 0.45 });
    const saddleMat = new THREE.MeshStandardMaterial({ color: 0x191d24, roughness: 0.84, metalness: 0.05 });
    const accentSpringMat = new THREE.MeshStandardMaterial({ color: bikeClass === 4 ? 0xf97316 : 0xeab308, roughness: 0.28, metalness: 0.35 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: bikeClass === 0 ? 0xdc2626 : 0xd4a63a, roughness: 0.26, metalness: 0.72 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0e1d2e, roughness: 0.08, metalness: 0.14, clearcoat: 1.0, transparent: true, opacity: 0.46 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd8, roughness: 0.28, metalness: 0.88 });
    const headlightMat = new THREE.MeshStandardMaterial({ color: 0xf0f9ff, emissive: 0xbae6fd, emissiveIntensity: 1.9 });
    const taillightMat = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 2.2 });
    const tftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tftTex ?? null, emissive: 0x18a0c8, emissiveMap: tftTex ?? null, emissiveIntensity: 1.35 });

    disposables.push(
      frontWheel.tireRubberGeo, frontWheel.rimSpokesGeo, frontWheel.brakeDiscSteelGeo, frontWheel.hubCarrierGeo,
      rearWheel.tireRubberGeo, rearWheel.rimSpokesGeo, rearWheel.brakeDiscSteelGeo, rearWheel.hubCarrierGeo,
      fork.outerTubesGoldGeo, fork.innerStanchionsChromeGeo, fork.clampsBarsDarkGeo, fork.fenderBodyGeo,
      fork.calipersAccentGeo, fork.headlightLensGeo, fork.tftScreenGeo,
      chassis.frameChassisGeo, chassis.engineBlockGeo, chassis.exhaustTitaniumGeo, chassis.shockSpringAccentGeo, chassis.radiatorChainDarkGeo,
      fairing.tankFairingBodyGeo, fairing.aeroCarbonTrimGeo, fairing.saddleLeatherGeo,
      fairing.windscreenGlassGeo, fairing.taillightEmissiveGeo, fairing.frontHeadlightEmissiveGeo, fairing.utilityPanniersGeo,
      bodyMat, solidBodyMat, frameMat, engineMat, exhaustMat, goldMat, chromeMat, darkMat,
      tireMat, rimMat, saddleMat, accentSpringMat, caliperMat, glassMat, aluMat, headlightMat, taillightMat, tftMat,
    );

    const root = new THREE.Group();
    root.name = 'motorcycle_complete_v2_root';

    // Lean pivot grounded at tire contact line y = 0
    const leanPivot = new THREE.Group();
    leanPivot.name = 'moto_lean_pivot';
    leanPivot.rotation.z = THREE.MathUtils.degToRad(leanDeg);

    // Tier 1: Chassis Frame, Engine / 800V HV Pack, Swingarm, Exhaust & Monoshock
    const chassisTier = new THREE.Group();
    chassisTier.name = 'moto_chassis_tier';
    const frameMesh = new THREE.Mesh(chassis.frameChassisGeo, frameMat);
    frameMesh.castShadow = true;
    const engMesh = new THREE.Mesh(chassis.engineBlockGeo, engineMat);
    engMesh.castShadow = true;
    chassisTier.add(
      frameMesh,
      engMesh,
      new THREE.Mesh(chassis.exhaustTitaniumGeo, exhaustMat),
      new THREE.Mesh(chassis.shockSpringAccentGeo, accentSpringMat),
      new THREE.Mesh(chassis.radiatorChainDarkGeo, darkMat),
    );

    // Tier 2: Sculpted Tank, Fairings, Aero Winglets, Nose LED DRLs, Panniers & Rider/Pillion Saddles
    const fairingTier = new THREE.Group();
    fairingTier.name = 'moto_fairing_tier';
    const tankMesh = new THREE.Mesh(fairing.tankFairingBodyGeo, bodyMat);
    tankMesh.castShadow = true;
    fairingTier.add(
      tankMesh,
      new THREE.Mesh(fairing.aeroCarbonTrimGeo, darkMat),
      new THREE.Mesh(fairing.saddleLeatherGeo, saddleMat),
      new THREE.Mesh(fairing.windscreenGlassGeo, glassMat),
      new THREE.Mesh(fairing.taillightEmissiveGeo, taillightMat),
      new THREE.Mesh(fairing.frontHeadlightEmissiveGeo, headlightMat),
      new THREE.Mesh(fairing.utilityPanniersGeo, aluMat),
    );

    // Tier 3: Steering Head + USD Inverted Fork + Cockpit + Front Wheel (steers cleanly along rake axis!)
    const steerAxisGroup = new THREE.Group();
    steerAxisGroup.name = 'moto_front_end_pivot';
    steerAxisGroup.position.copy(hp.steerHeadPos);
    steerAxisGroup.rotation.x = -hp.rakeRad;

    const steerTurnGroup = new THREE.Group();
    steerTurnGroup.rotation.y = THREE.MathUtils.degToRad(steerDeg);
    steerTurnGroup.add(
      new THREE.Mesh(fork.outerTubesGoldGeo, goldMat),
      new THREE.Mesh(fork.innerStanchionsChromeGeo, chromeMat),
      new THREE.Mesh(fork.clampsBarsDarkGeo, darkMat),
      new THREE.Mesh(fork.fenderBodyGeo, solidBodyMat),
      new THREE.Mesh(fork.calipersAccentGeo, caliperMat),
      new THREE.Mesh(fork.headlightLensGeo, headlightMat),
      new THREE.Mesh(fork.tftScreenGeo, tftMat),
    );

    const frontWheelSpin = new THREE.Group();
    frontWheelSpin.name = 'moto_front_wheel_spin';
    frontWheelSpin.position.set(0, -hp.forkLengthM, hp.clampOffsetM);
    const fTire = new THREE.Mesh(frontWheel.tireRubberGeo, tireMat);
    fTire.castShadow = true;
    frontWheelSpin.add(
      fTire,
      new THREE.Mesh(frontWheel.rimSpokesGeo, rimMat),
      new THREE.Mesh(frontWheel.brakeDiscSteelGeo, chromeMat),
      new THREE.Mesh(frontWheel.hubCarrierGeo, darkMat),
    );
    steerTurnGroup.add(frontWheelSpin);
    steerAxisGroup.add(steerTurnGroup);

    // Tier 4: Rear Wheel, Tire, Disc Brake & Sprocket Assembly
    const rearWheelSpin = new THREE.Group();
    rearWheelSpin.name = 'moto_rear_wheel_spin';
    rearWheelSpin.position.copy(hp.rearAxlePos);
    const rTire = new THREE.Mesh(rearWheel.tireRubberGeo, tireMat);
    rTire.castShadow = true;
    rearWheelSpin.add(
      rTire,
      new THREE.Mesh(rearWheel.rimSpokesGeo, rimMat),
      new THREE.Mesh(rearWheel.brakeDiscSteelGeo, chromeMat),
      new THREE.Mesh(rearWheel.hubCarrierGeo, darkMat),
    );

    leanPivot.add(chassisTier, fairingTier, steerAxisGroup, rearWheelSpin);
    root.add(leanPivot);

    const baseHeadPos = hp.steerHeadPos.clone();
    const baseRearPos = hp.rearAxlePos.clone();

    return {
      root,
      vrmAnchors: hp.vrmAnchors,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        fairingTier.position.y = explodeM * 0.58;
        steerAxisGroup.position.set(baseHeadPos.x, baseHeadPos.y, baseHeadPos.z + explodeM * 0.42);
        rearWheelSpin.position.set(baseRearPos.x, baseRearPos.y, baseRearPos.z - explodeM * 0.42);
        if (wheelRpm > 0) {
          const ang = elapsed * (wheelRpm / 60) * Math.PI * 2;
          frontWheelSpin.rotation.x = ang;
          rearWheelSpin.rotation.x = ang;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const wb = (recipe.geometryParams.wheelbaseM ?? 1.475).toFixed(2);
    return `
  for (const sz of [-${(Number(wb) * 0.5).toFixed(2)}, ${(Number(wb) * 0.5).toFixed(2)}]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.06, 12, 24), primaryMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0, 0.31, sz);
    root.add(wheel);
  }
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.46, 0.92), accentMat);
  body.position.set(0, 0.64, 0);
  root.add(body);`;
  },
};
