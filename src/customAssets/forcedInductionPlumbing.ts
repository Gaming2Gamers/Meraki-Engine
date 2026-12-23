import * as THREE from 'three';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { DEFAULT_VEHICLE_HARDPOINTS } from './vehicleHardpoints';

const COUPLER_HEX = [0x1470d8, 0xd42228, 0x1d222a];

export const FORCED_INDUCTION_PLUMBING_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'forced_induction_plumbing',
  shortLabel: 'Turbo Kit & Plumbing',
  name: 'Forced Induction FMIC Kit, Hardlines & Wiring Loom',
  category: 'Powertrain & Cooling',
  description:
    'Front-mount bar-and-plate intercooler with TIG end-tanks, switchable Turbocharger (with spinning impeller & wastegate) or Centrifugal Supercharger, mandrel-bent charge piping with silicone couplers & BOV, plus spline-routed stainless brake/fuel hardlines, proportioning block, ECU, and braided Raychem motorsport wiring loom.',
  sliders: [
    {
      key: 'boostKit',
      label: 'Boost System',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Turbo FMIC' },
        { value: 1, label: 'Supercharger' },
      ],
    },
    {
      key: 'plumbingKit',
      label: 'Bay Plumbing',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Loom + Lines' },
        { value: 1, label: 'Charge Only' },
      ],
    },
    {
      key: 'couplerColor',
      label: 'Couplers',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Blue' },
        { value: 1, label: 'Red' },
        { value: 2, label: 'Stealth' },
      ],
    },
    { key: 'icWidth', label: 'Intercooler Width', min: 0.48, max: 0.88, step: 0.04, unit: 'm' },
    { key: 'pipeDia', label: 'Charge Pipe Dia', min: 0.052, max: 0.084, step: 0.004, unit: 'm' },
    { key: 'turboScale', label: 'Compressor Size', min: 0.85, max: 1.35, step: 0.05 },
  ],
  presets: [
    {
      id: 'fi_turbo_fmic_full',
      label: 'Turbo FMIC + Full Loom',
      recipe: {
        version: '1.0.0',
        name: 'Front-Mount Turbo Intercooler Kit, Brake Hardlines & Motorsport Loom',
        seed: 7601,
        family: 'custom_asset',
        customAssetId: 'forced_induction_plumbing',
        presetId: 'fi_turbo_fmic_full',
        geometryParams: {
          boostKit: 0,
          plumbingKit: 0,
          couplerColor: 0,
          icWidth: 0.72,
          pipeDia: 0.068,
          turboScale: 1.05,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.003, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#c2ccd8',
          accentColor: '#1470d8',
          roughness: 0.18,
          metalness: 0.94,
          clearcoat: 0.46,
          normalStrength: 0.48,
          wear: 0.1,
          emissiveIntensity: 0.04,
          patternScale: 3.1,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 26, friction: 0.56, restitution: 0.16, windStrength: 0, damping: 0.25 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 460, resonance: 0.84, decaySec: 0.52 },
        vrmAnchors: [
          { id: 'fmic_mount', role: 'strap_mount', position: [0, 0.22, 0.46], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'fi_centrifugal_blower',
      label: 'Centrifugal Blower + Red',
      recipe: {
        version: '1.0.0',
        name: 'Belt-Driven Centrifugal Supercharger, FMIC & Red Silicone Kit',
        seed: 7642,
        family: 'custom_asset',
        customAssetId: 'forced_induction_plumbing',
        presetId: 'fi_centrifugal_blower',
        geometryParams: {
          boostKit: 1,
          plumbingKit: 0,
          couplerColor: 1,
          icWidth: 0.78,
          pipeDia: 0.072,
          turboScale: 1.15,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.003, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#b4becb',
          accentColor: '#d42228',
          roughness: 0.22,
          metalness: 0.92,
          clearcoat: 0.42,
          normalStrength: 0.5,
          wear: 0.12,
          emissiveIntensity: 0.04,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 28, friction: 0.58, restitution: 0.16, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 510, resonance: 0.85, decaySec: 0.5 },
        vrmAnchors: [
          { id: 'fmic_mount', role: 'strap_mount', position: [0, 0.22, 0.46], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'fi_stealth_track',
      label: 'Stealth Track FMIC',
      recipe: {
        version: '1.0.0',
        name: 'Stealth Black-Coupler Front-Mount Turbo & Charge Pipe Assembly',
        seed: 7690,
        family: 'custom_asset',
        customAssetId: 'forced_induction_plumbing',
        presetId: 'fi_stealth_track',
        geometryParams: {
          boostKit: 0,
          plumbingKit: 1,
          couplerColor: 2,
          icWidth: 0.68,
          pipeDia: 0.064,
          turboScale: 1.0,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.003, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#2c323c',
          accentColor: '#e59a38',
          roughness: 0.34,
          metalness: 0.86,
          clearcoat: 0.32,
          normalStrength: 0.54,
          wear: 0.14,
          emissiveIntensity: 0.04,
          patternScale: 3.3,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 21, friction: 0.6, restitution: 0.15, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 420, resonance: 0.8, decaySec: 0.5 },
        vrmAnchors: [
          { id: 'fmic_mount', role: 'strap_mount', position: [0, 0.22, 0.46], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials) => {
    const root = new THREE.Group();
    root.name = 'Custom_ForcedInductionPlumbing_Asset';
    root.userData.vehicleHardpoints = DEFAULT_VEHICLE_HARDPOINTS;

    const g = recipe.geometryParams;
    const isSupercharger = Math.round(g.boostKit ?? 0) >= 1;
    const includePlumbing = Math.round(g.plumbingKit ?? 0) === 0;
    const couplerIdx = Math.max(0, Math.min(2, Math.round(g.couplerColor ?? 0)));
    const icW = THREE.MathUtils.clamp(g.icWidth ?? 0.72, 0.44, 0.94);
    const pipeR = THREE.MathUtils.clamp(g.pipeDia ?? 0.068, 0.048, 0.088) * 0.5;
    const tScale = THREE.MathUtils.clamp(g.turboScale ?? 1.05, 0.8, 1.4);

    const disposables: Array<{ dispose: () => void }> = [];

    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdde4ee, roughness: 0.16, metalness: 0.95 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.46, metalness: 0.78 });
    const hotIronMat = new THREE.MeshStandardMaterial({ color: 0x624a3e, roughness: 0.52, metalness: 0.76 });
    const couplerMat = new THREE.MeshStandardMaterial({ color: COUPLER_HEX[couplerIdx], roughness: 0.42, metalness: 0.12 });
    const loomMat = new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.82, metalness: 0.1 });
    const copperLineMat = new THREE.MeshStandardMaterial({ color: 0xc97f36, roughness: 0.26, metalness: 0.9 });
    const redAnodMat = new THREE.MeshStandardMaterial({ color: 0xd62228, roughness: 0.24, metalness: 0.86 });
    disposables.push(chromeMat, darkMat, hotIronMat, couplerMat, loomMat, copperLineMat, redAnodMat);

    // =========================================================================
    // TIER 0: FRONT-MOUNT BAR-AND-PLATE INTERCOOLER CORE + CAST END TANKS
    // =========================================================================
    const icTier = new THREE.Group();
    icTier.name = 'intercooler_core_tier';
    const icH = 0.26;
    const icZ = 0.44;
    const icY = icH * 0.5 + 0.04;

    const icParts: THREE.BufferGeometry[] = [];
    const core = new THREE.BoxGeometry(icW, icH, 0.085);
    core.translate(0, icY, icZ);
    icParts.push(core);
    for (const side of [-1, 1]) {
      const tank = new THREE.BoxGeometry(0.085, icH * 0.94, 0.095);
      tank.translate(side * (icW * 0.5 + 0.04), icY, icZ);
      icParts.push(tank);
      const spigot = new THREE.CylinderGeometry(pipeR, pipeR, 0.08, 16);
      spigot.rotateZ(Math.PI / 2);
      spigot.translate(side * (icW * 0.5 + 0.11), icY - 0.04, icZ);
      icParts.push(spigot);
    }
    const icGeo = mergeStaticGeometries(icParts);
    const finParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const fy = icY - icH * 0.42 + (i / 8) * icH * 0.84;
      const fin = new THREE.BoxGeometry(icW * 0.96, 0.008, 0.092);
      fin.translate(0, fy, icZ);
      finParts.push(fin);
    }
    const icFinsGeo = mergeStaticGeometries(finParts);
    disposables.push(icGeo, icFinsGeo);

    const icMesh = new THREE.Mesh(icGeo, materials.primary);
    icMesh.castShadow = true;
    icTier.add(icMesh, new THREE.Mesh(icFinsGeo, darkMat));

    // =========================================================================
    // TIER 1: TURBOCHARGER OR CENTRIFUGAL SUPERCHARGER + CHARGE PIPING & BOV
    // =========================================================================
    const chargeTier = new THREE.Group();
    chargeTier.name = 'charge_piping_tier';

    const boostPos = new THREE.Vector3(-icW * 0.26, 0.36, 0.02);
    const pipeParts: THREE.BufferGeometry[] = [];

    // Compressor housing volute + intake cone
    const compSnail = new THREE.TorusGeometry(0.072 * tScale, 0.032 * tScale, 12, 22);
    compSnail.rotateY(Math.PI / 2);
    compSnail.translate(boostPos.x + 0.042 * tScale, boostPos.y, boostPos.z);
    pipeParts.push(compSnail);

    // Hot-side charge pipe (compressor -> left intercooler inlet)
    const hotCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(boostPos.x + 0.042 * tScale, boostPos.y - 0.08 * tScale, boostPos.z),
      new THREE.Vector3(-(icW * 0.5 + 0.16), 0.24, 0.22),
      new THREE.Vector3(-(icW * 0.5 + 0.16), icY - 0.04, icZ),
    ]);
    pipeParts.push(buildBishopTubeGeometry(hotCurve, 20, 12, () => pipeR));

    // Cold-side charge pipe (right intercooler outlet -> engine throttle body)
    const coldCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(icW * 0.5 + 0.16, icY - 0.04, icZ),
      new THREE.Vector3(icW * 0.5 + 0.16, 0.28, 0.2),
      new THREE.Vector3(0.24, 0.44, -0.04),
      new THREE.Vector3(0.04, 0.46, -0.14),
    ]);
    pipeParts.push(buildBishopTubeGeometry(coldCurve, 24, 12, () => pipeR));

    const allPipesGeo = mergeStaticGeometries(pipeParts);
    disposables.push(allPipesGeo);
    const allPipesMesh = new THREE.Mesh(allPipesGeo, chromeMat);
    allPipesMesh.castShadow = true;
    chargeTier.add(allPipesMesh);

    // Hot turbine snail + wastegate (Turbo) OR Billet gearcase + serpentine drive pulley (Supercharger)
    const hotParts: THREE.BufferGeometry[] = [];
    if (isSupercharger) {
      const gearCase = new THREE.CylinderGeometry(0.068 * tScale, 0.068 * tScale, 0.095 * tScale, 18);
      gearCase.rotateZ(Math.PI / 2);
      gearCase.translate(boostPos.x - 0.032 * tScale, boostPos.y, boostPos.z);
      hotParts.push(gearCase);
      const pulley = new THREE.CylinderGeometry(0.044 * tScale, 0.044 * tScale, 0.036 * tScale, 18);
      pulley.rotateZ(Math.PI / 2);
      pulley.translate(boostPos.x - 0.095 * tScale, boostPos.y, boostPos.z);
      hotParts.push(pulley);
    } else {
      const turbSnail = new THREE.TorusGeometry(0.064 * tScale, 0.028 * tScale, 12, 22);
      turbSnail.rotateY(Math.PI / 2);
      turbSnail.translate(boostPos.x - 0.048 * tScale, boostPos.y, boostPos.z);
      hotParts.push(turbSnail);
      const chra = new THREE.CylinderGeometry(0.032 * tScale, 0.032 * tScale, 0.08 * tScale, 14);
      chra.rotateZ(Math.PI / 2);
      chra.translate(boostPos.x, boostPos.y, boostPos.z);
      hotParts.push(chra);
    }
    const backSideGeo = mergeStaticGeometries(hotParts);
    disposables.push(backSideGeo);
    chargeTier.add(new THREE.Mesh(backSideGeo, isSupercharger ? darkMat : hotIronMat));

    // Silicone Couplers + Blow-Off Valve + External Wastegate Cap
    const couplerParts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const cSleeve = new THREE.CylinderGeometry(pipeR + 0.006, pipeR + 0.006, 0.068, 16);
      cSleeve.rotateZ(Math.PI / 2);
      cSleeve.translate(side * (icW * 0.5 + 0.12), icY - 0.04, icZ);
      couplerParts.push(cSleeve);
    }
    const bovBody = new THREE.CylinderGeometry(0.026, 0.022, 0.072, 14);
    bovBody.translate(0.24, 0.49, -0.04);
    couplerParts.push(bovBody);
    const couplersGeo = mergeStaticGeometries(couplerParts);
    disposables.push(couplersGeo);
    chargeTier.add(new THREE.Mesh(couplersGeo, couplerMat));

    // Spinning Billet Compressor Impeller (`turbo_impeller_spin`)
    const impellerSpin = new THREE.Group();
    impellerSpin.name = 'turbo_impeller_spin';
    impellerSpin.position.set(boostPos.x + 0.056 * tScale, boostPos.y, boostPos.z);
    const impParts: THREE.BufferGeometry[] = [];
    const hubG = new THREE.ConeGeometry(0.02 * tScale, 0.04 * tScale, 12);
    hubG.rotateZ(-Math.PI / 2);
    impParts.push(hubG);
    for (let b = 0; b < 10; b++) {
      const a = (b / 10) * Math.PI * 2;
      const bg = new THREE.BoxGeometry(0.024 * tScale, 0.046 * tScale, 0.004 * tScale);
      bg.rotateY(-0.4);
      bg.translate(0, 0.024 * tScale, 0);
      bg.rotateX(a);
      impParts.push(bg);
    }
    const impGeo = mergeStaticGeometries(impParts);
    disposables.push(impGeo);
    impellerSpin.add(new THREE.Mesh(impGeo, redAnodMat));
    chargeTier.add(impellerSpin);

    // =========================================================================
    // TIER 2: SPLINE-ROUTED BRAKE/FUEL HARDLINES, PROPORTIONING BLOCK & WIRING LOOM
    // =========================================================================
    const plumbingTier = new THREE.Group();
    plumbingTier.name = 'hardlines_loom_tier';

    if (includePlumbing) {
      const hardlineParts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 3; i++) {
        const yOff = 0.08 + i * 0.024;
        const hlCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.36, yOff, -0.34),
          new THREE.Vector3(-0.18, yOff + 0.01, -0.34),
          new THREE.Vector3(0.08, yOff + 0.02, -0.32),
          new THREE.Vector3(0.32, yOff + 0.06, -0.26),
          new THREE.Vector3(0.36, yOff + 0.14, -0.06),
        ]);
        hardlineParts.push(buildBishopTubeGeometry(hlCurve, 22, 8, () => 0.0055));
      }
      const hardlinesGeo = mergeStaticGeometries(hardlineParts);
      disposables.push(hardlinesGeo);
      plumbingTier.add(new THREE.Mesh(hardlinesGeo, copperLineMat));

      // Motorsport Raychem DR-25 Main Wiring Harness Trunk + 3 Sensor Branches + CNC ECU Box
      const loomParts: THREE.BufferGeometry[] = [];
      const mainTrunk = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.34, 0.24, -0.34),
        new THREE.Vector3(-0.08, 0.26, -0.32),
        new THREE.Vector3(0.18, 0.28, -0.24),
        new THREE.Vector3(0.28, 0.34, -0.08),
      ]);
      loomParts.push(buildBishopTubeGeometry(mainTrunk, 20, 8, () => 0.014));
      for (const bx of [-0.14, 0.02, 0.16]) {
        const branch = new THREE.CatmullRomCurve3([
          new THREE.Vector3(bx, 0.26, -0.31),
          new THREE.Vector3(bx, 0.33, -0.2),
          new THREE.Vector3(bx, 0.36, -0.08),
        ]);
        loomParts.push(buildBishopTubeGeometry(branch, 10, 8, () => 0.007));
      }
      const ecuBox = new THREE.BoxGeometry(0.16, 0.045, 0.13);
      ecuBox.translate(-0.36, 0.22, -0.34);
      loomParts.push(ecuBox);
      const loomGeo = mergeStaticGeometries(loomParts);

      // Anodized Proportioning Valve & Deutsch Bulkhead Connector
      const propBlock = new THREE.BoxGeometry(0.062, 0.048, 0.036);
      propBlock.translate(0.08, 0.11, -0.32);
      const deutschPlug = new THREE.CylinderGeometry(0.024, 0.024, 0.042, 14);
      deutschPlug.rotateX(Math.PI / 2);
      deutschPlug.translate(-0.24, 0.25, -0.34);
      const fittingsGeo = mergeStaticGeometries([propBlock, deutschPlug]);
      disposables.push(loomGeo, fittingsGeo);
      plumbingTier.add(new THREE.Mesh(loomGeo, loomMat), new THREE.Mesh(fittingsGeo, redAnodMat));
    }

    root.add(icTier, chargeTier, plumbingTier);

    root.userData.stepBenchSpin = (dt: number) => {
      impellerSpin.rotation.x += dt * 18.0;
    };

    const applyExplode = (explodeM: number) => {
      icTier.position.z = explodeM * 0.65;
      plumbingTier.position.z = -explodeM * 0.65;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Forced Induction FMIC Kit, Hardlines & Wiring Loom
  const icW = params.icWidth ?? 0.72;
  const coreGeo = new THREE.BoxGeometry(icW, 0.26, 0.09);
  const impGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16);
  impGeo.rotateZ(Math.PI / 2);
  disposables.push(coreGeo, impGeo);

  const icTier = new THREE.Group();
  icTier.name = 'intercooler_core_tier';
  const core = new THREE.Mesh(coreGeo, primaryMat);
  core.position.set(0, 0.17, 0.44 + recipe.constructionTiers.explodeM * 0.65);
  icTier.add(core);

  const impellerSpin = new THREE.Group();
  impellerSpin.name = 'turbo_impeller_spin';
  impellerSpin.position.set(-icW * 0.26, 0.36, 0.02);
  impellerSpin.add(new THREE.Mesh(impGeo, accentMat));

  root.add(icTier, impellerSpin);
  const update = (dt: number, _elapsed: number) => {
    impellerSpin.rotation.x += dt * 18.0;
  };`,
};
