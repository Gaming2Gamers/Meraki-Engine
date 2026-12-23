import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { DEFAULT_VEHICLE_HARDPOINTS } from './vehicleHardpoints';

export const TRANSMISSION_DRIVETRAIN_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'transmission_drivetrain',
  shortLabel: 'Gearbox & Driveshaft',
  name: 'Transmission, Transfer Case & Driveshaft',
  category: 'Powertrain & Cooling',
  description:
    'Finned aluminum clutch bellhousing, 6-speed manual, sequential dogbox, or 4x4 transfer case with optional Ghost X-Ray housing exposing meshing spinning gear stacks, paired with a chromoly or carbon-fiber driveshaft with dual cross-trunnion U-joints and slip yoke.',
  sliders: [
    {
      key: 'gearboxType',
      label: 'Gearbox Spec',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: '6-Spd' },
        { value: 1, label: 'Dogbox' },
        { value: 2, label: '4x4 T-Case' },
      ],
    },
    {
      key: 'caseView',
      label: 'Housing View',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Solid' },
        { value: 1, label: 'Ghost X-Ray' },
      ],
    },
    {
      key: 'shaftMaterial',
      label: 'Driveshaft Tube',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Chromoly' },
        { value: 1, label: 'Carbon' },
      ],
    },
    { key: 'shaftLength', label: 'Driveshaft Length', min: 0.55, max: 1.45, step: 0.05, unit: 'm' },
    { key: 'bellhousingDia', label: 'Bellhousing Dia', min: 0.34, max: 0.48, step: 0.02, unit: 'm' },
    { key: 'gearCount', label: 'Gear Ratios', min: 4, max: 7, step: 1 },
  ],
  presets: [
    {
      id: 'trans_6spd_carbon',
      label: '6-Spd Manual + Carbon Shaft',
      recipe: {
        version: '1.0.0',
        name: '6-Speed Manual Gearbox & Carbon-Fiber Driveshaft',
        seed: 6102,
        family: 'custom_asset',
        customAssetId: 'transmission_drivetrain',
        presetId: 'trans_6spd_carbon',
        geometryParams: {
          gearboxType: 0,
          caseView: 1,
          shaftMaterial: 1,
          shaftLength: 0.92,
          bellhousingDia: 0.4,
          gearCount: 6,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.008, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#a6b0bd',
          accentColor: '#e59a38',
          roughness: 0.28,
          metalness: 0.9,
          clearcoat: 0.34,
          normalStrength: 0.55,
          wear: 0.14,
          emissiveIntensity: 0.04,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 54, friction: 0.62, restitution: 0.14, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 290, resonance: 0.82, decaySec: 0.56 },
        vrmAnchors: [
          {
            id: 'engine_bell_flange',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.drivetrainSockets.engineBellhousingFlange,
            rotationEuler: [0, 0, 0],
          },
          {
            id: 'rear_diff_flange',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.drivetrainSockets.rearDiffPinionFlange,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'trans_seq_dogbox',
      label: 'Sequential Race Dogbox',
      recipe: {
        version: '1.0.0',
        name: '6-Speed Billet Sequential Dogbox & Carbon Propshaft',
        seed: 6148,
        family: 'custom_asset',
        customAssetId: 'transmission_drivetrain',
        presetId: 'trans_seq_dogbox',
        geometryParams: {
          gearboxType: 1,
          caseView: 1,
          shaftMaterial: 1,
          shaftLength: 0.85,
          bellhousingDia: 0.38,
          gearCount: 6,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.007, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#b5c0ce',
          accentColor: '#d42228',
          roughness: 0.22,
          metalness: 0.94,
          clearcoat: 0.48,
          normalStrength: 0.5,
          wear: 0.1,
          emissiveIntensity: 0.05,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 42, friction: 0.6, restitution: 0.16, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 340, resonance: 0.86, decaySec: 0.52 },
        vrmAnchors: [
          {
            id: 'engine_bell_flange',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.drivetrainSockets.engineBellhousingFlange,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'trans_4x4_tcase',
      label: '4x4 Crawler Transfer Case',
      recipe: {
        version: '1.0.0',
        name: 'Heavy-Duty 4x4 Gearbox, Dual-Output Transfer Case & Chromoly Shaft',
        seed: 6199,
        family: 'custom_asset',
        customAssetId: 'transmission_drivetrain',
        presetId: 'trans_4x4_tcase',
        geometryParams: {
          gearboxType: 2,
          caseView: 0,
          shaftMaterial: 0,
          shaftLength: 1.05,
          bellhousingDia: 0.44,
          gearCount: 5,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.009, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#8d96a4',
          accentColor: '#e59a38',
          roughness: 0.36,
          metalness: 0.86,
          clearcoat: 0.24,
          normalStrength: 0.62,
          wear: 0.24,
          emissiveIntensity: 0.03,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 76, friction: 0.66, restitution: 0.12, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 240, resonance: 0.78, decaySec: 0.58 },
        vrmAnchors: [
          {
            id: 'engine_bell_flange',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.drivetrainSockets.engineBellhousingFlange,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
  ],

  generate: (recipe, materials) => {
    const root = new THREE.Group();
    root.name = 'Custom_TransmissionDrivetrain_Asset';
    root.userData.vehicleHardpoints = DEFAULT_VEHICLE_HARDPOINTS;

    const g = recipe.geometryParams;
    const gearboxType = Math.max(0, Math.min(2, Math.round(g.gearboxType ?? 0))); // 0=6Spd, 1=Dogbox, 2=4x4 T-Case
    const isGhost = Math.round(g.caseView ?? 0) >= 1;
    const isCarbonShaft = Math.round(g.shaftMaterial ?? 0) >= 1;
    const shaftLen = THREE.MathUtils.clamp(g.shaftLength ?? 0.92, 0.52, 1.5);
    const bellR = THREE.MathUtils.clamp(g.bellhousingDia ?? 0.4, 0.32, 0.52) * 0.5;
    const gearCount = Math.max(4, Math.min(7, Math.round(g.gearCount ?? 6)));

    const disposables: Array<{ dispose: () => void }> = [];
    const centerY = bellR + 0.04;

    const ghostCaseMat = new THREE.MeshPhysicalMaterial({
      color: 0x7e94ae,
      metalness: 0.34,
      roughness: 0.18,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xb0bac8, roughness: 0.22, metalness: 0.92 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x2c333e, roughness: 0.42, metalness: 0.84 });
    const bronzeGearMat = new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.24, metalness: 0.88 });
    const carbonTubeMat = new THREE.MeshStandardMaterial({ color: 0x1e232c, roughness: 0.32, metalness: 0.36 });
    disposables.push(ghostCaseMat, steelMat, darkSteelMat, bronzeGearMat, carbonTubeMat);

    // =========================================================================
    // TIER 0: BELLHOUSING, MAIN GEARBOX CASE & OPTIONAL 4x4 TRANSFER CASE
    // =========================================================================
    const housingTier = new THREE.Group();
    housingTier.name = 'gearbox_housing';

    const bellParts: THREE.BufferGeometry[] = [];
    const bellCone = new THREE.CylinderGeometry(bellR * 0.62, bellR, 0.24, 24);
    bellCone.rotateX(Math.PI / 2);
    bellCone.translate(0, centerY, 0.44);
    bellParts.push(bellCone);

    const flange = new THREE.CylinderGeometry(bellR + 0.024, bellR + 0.024, 0.024, 24);
    flange.rotateX(Math.PI / 2);
    flange.translate(0, centerY, 0.56);
    bellParts.push(flange);

    const mainCaseLen = gearboxType === 1 ? 0.38 : 0.44;
    const mainCase = new THREE.BoxGeometry(0.24, 0.26, mainCaseLen);
    mainCase.translate(0, centerY - 0.02, 0.1);
    bellParts.push(mainCase);

    // Ribbed structural case fins
    for (let i = 0; i < 6; i++) {
      const fz = -0.08 + i * 0.068;
      const rib = new THREE.BoxGeometry(0.265, 0.22, 0.014);
      rib.translate(0, centerY - 0.02, fz);
      bellParts.push(rib);
    }

    // Tail housing cone
    const tailCone = new THREE.CylinderGeometry(0.068, 0.11, 0.22, 18);
    tailCone.rotateX(Math.PI / 2);
    tailCone.translate(0, centerY, -0.22);
    bellParts.push(tailCone);

    // Optional 4x4 Dual-Output Transfer Case dropped to driver side (-X)
    if (gearboxType === 2) {
      const tcDrop = new THREE.BoxGeometry(0.26, 0.2, 0.18);
      tcDrop.rotateZ(0.45);
      tcDrop.translate(-0.14, centerY - 0.06, -0.18);
      bellParts.push(tcDrop);
      const tcFrontNose = new THREE.CylinderGeometry(0.056, 0.068, 0.14, 16);
      tcFrontNose.rotateX(Math.PI / 2);
      tcFrontNose.translate(-0.22, centerY - 0.11, -0.06);
      bellParts.push(tcFrontNose);
    }

    const housingGeo = mergeStaticGeometries(bellParts);
    disposables.push(housingGeo);
    const housingMesh = new THREE.Mesh(housingGeo, isGhost ? ghostCaseMat : materials.primary);
    if (!isGhost) housingMesh.castShadow = true;
    housingTier.add(housingMesh);

    // Billet Top Shifter Turret / Sequential Drum Actuator + Hydraulic Slave Cylinder
    const turretParts: THREE.BufferGeometry[] = [];
    const turret = new THREE.BoxGeometry(0.11, 0.075, 0.16);
    turret.translate(0, centerY + 0.145, gearboxType === 1 ? 0.14 : -0.1);
    turretParts.push(turret);
    const slaveCyl = new THREE.CylinderGeometry(0.022, 0.022, 0.11, 14);
    slaveCyl.rotateX(Math.PI / 2);
    slaveCyl.translate(bellR * 0.82, centerY - 0.04, 0.42);
    turretParts.push(slaveCyl);
    const turretGeo = mergeStaticGeometries(turretParts);
    disposables.push(turretGeo);
    housingTier.add(new THREE.Mesh(turretGeo, materials.accent));

    // =========================================================================
    // TIER 1: SPINNING INPUT SHAFT & MESHING GEAR STACKS (`input_shaft_spin`)
    // =========================================================================
    const inputSpin = new THREE.Group();
    inputSpin.name = 'input_shaft_spin';
    inputSpin.position.set(0, centerY, 0);

    const mainShaftParts: THREE.BufferGeometry[] = [];
    const inSpline = new THREE.CylinderGeometry(0.02, 0.02, 0.94, 14);
    inSpline.rotateX(Math.PI / 2);
    inSpline.translate(0, 0, 0.16);
    mainShaftParts.push(inSpline);

    const counterSpin = new THREE.Group();
    counterSpin.name = 'countershaft_gear_spin';
    counterSpin.position.set(0, centerY - 0.088, 0);
    const counterShaftParts: THREE.BufferGeometry[] = [];
    const cShaft = new THREE.CylinderGeometry(0.017, 0.017, 0.4, 14);
    cShaft.rotateX(Math.PI / 2);
    cShaft.translate(0, 0, 0.1);
    counterShaftParts.push(cShaft);

    for (let i = 0; i < gearCount; i++) {
      const t = gearCount === 1 ? 0.5 : i / (gearCount - 1);
      const gz = -0.05 + t * 0.3;
      const rMain = 0.032 + (1 - t) * 0.032;
      const rCounter = 0.088 - rMain;
      const mg = new THREE.CylinderGeometry(rMain, rMain, 0.024, 18);
      mg.rotateX(Math.PI / 2);
      mg.translate(0, 0, gz);
      mainShaftParts.push(mg);

      const cg = new THREE.CylinderGeometry(Math.max(0.022, rCounter), Math.max(0.022, rCounter), 0.024, 18);
      cg.rotateX(Math.PI / 2);
      cg.translate(0, 0, gz);
      counterShaftParts.push(cg);
    }

    const mainGearGeo = mergeStaticGeometries(mainShaftParts);
    const counterGearGeo = mergeStaticGeometries(counterShaftParts);
    disposables.push(mainGearGeo, counterGearGeo);
    inputSpin.add(new THREE.Mesh(mainGearGeo, steelMat));
    counterSpin.add(new THREE.Mesh(counterGearGeo, bronzeGearMat));
    housingTier.add(inputSpin, counterSpin);

    // =========================================================================
    // TIER 2: ARTICULATED DRIVESHAFT / PROPSHAFT + DUAL U-JOINTS (`driveshaft_spin`)
    // =========================================================================
    const shaftTier = new THREE.Group();
    shaftTier.name = 'driveshaft_tier';

    const driveshaftSpin = new THREE.Group();
    driveshaftSpin.name = 'driveshaft_spin';
    driveshaftSpin.position.set(0, centerY, -0.34);

    const ujointParts: THREE.BufferGeometry[] = [];
    const addUJointAt = (zPos: number) => {
      const yokeA = new THREE.BoxGeometry(0.072, 0.038, 0.046);
      yokeA.translate(0, 0, zPos);
      const yokeB = new THREE.BoxGeometry(0.038, 0.072, 0.046);
      yokeB.translate(0, 0, zPos - 0.032);
      const cross1 = new THREE.CylinderGeometry(0.011, 0.011, 0.078, 10);
      cross1.rotateZ(Math.PI / 2);
      cross1.translate(0, 0, zPos - 0.016);
      const cross2 = new THREE.CylinderGeometry(0.011, 0.011, 0.078, 10);
      cross2.translate(0, 0, zPos - 0.016);
      ujointParts.push(yokeA, yokeB, cross1, cross2);
    };

    // Front slip yoke + front U-joint + rear U-joint + differential companion flange
    const slipYoke = new THREE.CylinderGeometry(0.032, 0.032, 0.095, 16);
    slipYoke.rotateX(Math.PI / 2);
    slipYoke.translate(0, 0, 0.02);
    ujointParts.push(slipYoke);
    addUJointAt(-0.04);
    addUJointAt(-shaftLen - 0.06);
    const diffFlange = new THREE.CylinderGeometry(0.056, 0.056, 0.018, 18);
    diffFlange.rotateX(Math.PI / 2);
    diffFlange.translate(0, 0, -shaftLen - 0.12);
    ujointParts.push(diffFlange);

    const ujointGeo = mergeStaticGeometries(ujointParts);
    const tubeGeo = new THREE.CylinderGeometry(0.042, 0.042, shaftLen - 0.06, 22);
    tubeGeo.rotateX(Math.PI / 2);
    tubeGeo.translate(0, 0, -0.06 - shaftLen * 0.5);
    disposables.push(ujointGeo, tubeGeo);

    const tubeMesh = new THREE.Mesh(tubeGeo, isCarbonShaft ? carbonTubeMat : steelMat);
    tubeMesh.castShadow = true;
    driveshaftSpin.add(new THREE.Mesh(ujointGeo, darkSteelMat), tubeMesh);
    shaftTier.add(driveshaftSpin);

    // Optional front 4x4 stub propshaft exiting transfer case
    let frontShaftSpin: THREE.Group | null = null;
    if (gearboxType === 2) {
      frontShaftSpin = new THREE.Group();
      frontShaftSpin.name = 'front_propshaft_spin';
      frontShaftSpin.position.set(-0.22, centerY - 0.11, 0.02);
      const fTube = new THREE.CylinderGeometry(0.028, 0.028, 0.48, 16);
      fTube.rotateX(Math.PI / 2);
      fTube.translate(0, 0, 0.24);
      disposables.push(fTube);
      frontShaftSpin.add(new THREE.Mesh(fTube, isCarbonShaft ? carbonTubeMat : steelMat));
      shaftTier.add(frontShaftSpin);
    }

    root.add(housingTier, shaftTier);

    root.userData.stepBenchSpin = (dt: number) => {
      inputSpin.rotation.z -= dt * 5.8;
      counterSpin.rotation.z += dt * 4.4;
      driveshaftSpin.rotation.z -= dt * 5.8;
      if (frontShaftSpin) frontShaftSpin.rotation.z -= dt * 5.8;
    };

    const applyExplode = (explodeM: number) => {
      shaftTier.position.z = -explodeM * 0.85;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Transmission, Transfer Case & Driveshaft
  const shaftLen = params.shaftLength ?? 0.92;
  const bellR = (params.bellhousingDia ?? 0.4) * 0.5;
  const centerY = bellR + 0.04;

  const caseGeo = new THREE.BoxGeometry(0.24, 0.26, 0.44);
  const shaftGeo = new THREE.CylinderGeometry(0.042, 0.042, shaftLen, 20);
  shaftGeo.rotateX(Math.PI / 2);
  disposables.push(caseGeo, shaftGeo);

  const housing = new THREE.Group();
  housing.name = 'gearbox_housing';
  const caseMesh = new THREE.Mesh(caseGeo, primaryMat);
  caseMesh.position.set(0, centerY, 0.1);
  housing.add(caseMesh);

  const driveshaftSpin = new THREE.Group();
  driveshaftSpin.name = 'driveshaft_spin';
  driveshaftSpin.position.set(0, centerY, -0.34 - recipe.constructionTiers.explodeM * 0.85);
  const tube = new THREE.Mesh(shaftGeo, secondaryMat);
  tube.position.z = -shaftLen * 0.5;
  driveshaftSpin.add(tube);

  root.add(housing, driveshaftSpin);
  const update = (dt: number, _elapsed: number) => {
    driveshaftSpin.rotation.z -= dt * 5.8;
  };`,
};
