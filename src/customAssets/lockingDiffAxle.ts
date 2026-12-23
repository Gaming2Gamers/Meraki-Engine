import * as THREE from 'three';
import { alignObjectBetweenPoints } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

function createCvBootGeo(length: number, rSmall: number, rLarge: number, pleats: number, isSoftwareGl: boolean): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const samples = pleats * 4;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const y = (t - 0.5) * length;
    const baseR = THREE.MathUtils.lerp(rLarge, rSmall, t);
    const wave = i === 0 || i === samples ? 0 : Math.sin(t * pleats * Math.PI * 2) * (rLarge - rSmall) * 0.55;
    pts.push(new THREE.Vector2(Math.max(0.012, baseR + wave), y));
  }
  const geo = new THREE.LatheGeometry(pts, isSoftwareGl ? 16 : 24);
  geo.computeVertexNormals();
  return geo;
}

export const LOCKING_DIFF_AXLE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'locking_diff_axle',
  shortLabel: 'Locking Diff & Axles',
  name: 'Locking Differential & Axle Half-Shafts',
  category: 'Steering, Brakes & Drivetrain',
  description:
    'Cast ribbed center differential pumpkin housing with radial cooling fins, bolted ring-gear cover flange, splined pinion input yoke (pinion_yoke_spin), and articulating dual axle half-shafts (axle_shafts_spin) with selectable exposed cross-trunnion U-joints or pleated CV boots.',
  sliders: [
    {
      key: 'jointStyle',
      label: 'Axle Joints',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Exposed U-Joint' },
        { value: 1, label: 'Pleated CV Boot' },
      ],
    },
    {
      key: 'lockerStyle',
      label: 'Locker Spec',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Air Locker' },
        { value: 1, label: 'E-Locker' },
        { value: 2, label: 'Spool' },
      ],
    },
    { key: 'trackWidth', label: 'Axle Track Width', min: 0.95, max: 1.75, step: 0.05, unit: 'm' },
    { key: 'shaftAngle', label: 'Articulation Angle', min: -22, max: 22, step: 2, unit: '°' },
    { key: 'finDensity', label: 'Cooling Fin Count', min: 4, max: 14, step: 2 },
    { key: 'coverBolts', label: 'Diff Cover Bolts', min: 8, max: 16, step: 2 },
  ],
  presets: [
    {
      id: 'diff_dana60_ujoint',
      label: 'Dana-60 Crawler U-Joint',
      recipe: {
        version: '1.0.0',
        name: 'Dana-60 Locking Diff & Exposed U-Joint Shafts',
        seed: 6044,
        family: 'custom_asset',
        customAssetId: 'locking_diff_axle',
        presetId: 'diff_dana60_ujoint',
        geometryParams: {
          trackWidth: 1.4,
          shaftAngle: 8,
          finDensity: 10,
          coverBolts: 12,
          jointStyle: 0,
          diffDiameter: 0.29,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.01, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#48505c',
          accentColor: '#e59a38',
          roughness: 0.44,
          metalness: 0.84,
          clearcoat: 0.22,
          normalStrength: 0.72,
          wear: 0.28,
          emissiveIntensity: 0.04,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 48.0, friction: 0.66, restitution: 0.14, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 260, resonance: 0.76, decaySec: 0.54 },
        vrmAnchors: [
          { id: 'diff_top', role: 'hand_grip_r', position: [0, 0.32, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'diff_irs_cv',
      label: 'Trophy IRS Pleated CV',
      recipe: {
        version: '1.0.0',
        name: 'Trophy IRS Locking Diff & Pleated CV Half-Shafts',
        seed: 6188,
        family: 'custom_asset',
        customAssetId: 'locking_diff_axle',
        presetId: 'diff_irs_cv',
        geometryParams: {
          trackWidth: 1.32,
          shaftAngle: -14,
          finDensity: 12,
          coverBolts: 14,
          jointStyle: 1,
          diffDiameter: 0.26,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.008, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#8d98a8',
          accentColor: '#2596be',
          roughness: 0.26,
          metalness: 0.92,
          clearcoat: 0.44,
          normalStrength: 0.55,
          wear: 0.16,
          emissiveIntensity: 0.04,
          patternScale: 3.1,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
        physicsParams: { massKg: 34.0, friction: 0.58, restitution: 0.18, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 380, resonance: 0.82, decaySec: 0.6 },
        vrmAnchors: [
          { id: 'diff_top', role: 'hand_grip_r', position: [0, 0.28, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'diff_gt_lsd',
      label: 'GT Finned LSD Unit',
      recipe: {
        version: '1.0.0',
        name: 'GT Finned Aluminum Limited-Slip Diff & Axles',
        seed: 6290,
        family: 'custom_asset',
        customAssetId: 'locking_diff_axle',
        presetId: 'diff_gt_lsd',
        geometryParams: {
          trackWidth: 1.12,
          shaftAngle: 4,
          finDensity: 14,
          coverBolts: 10,
          jointStyle: 1,
          diffDiameter: 0.24,
        },
        constructionTiers: { explodeM: 0.08, wallThicknessM: 0.007, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#363c46',
          accentColor: '#d42228',
          roughness: 0.36,
          metalness: 0.86,
          clearcoat: 0.34,
          normalStrength: 0.64,
          wear: 0.2,
          emissiveIntensity: 0.05,
          patternScale: 3.3,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
        physicsParams: { massKg: 26.5, friction: 0.56, restitution: 0.2, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 460, resonance: 0.85, decaySec: 0.64 },
        vrmAnchors: [
          { id: 'diff_top', role: 'hand_grip_r', position: [0, 0.26, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_LockingDiffAxle_Asset';

    const g = recipe.geometryParams;
    const trackW = THREE.MathUtils.clamp(g.trackWidth ?? 1.4, 0.88, 1.85);
    const shaftAngRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.shaftAngle ?? 8, -26, 26));
    const finCount = Math.max(4, Math.min(16, Math.round(g.finDensity ?? 10)));
    const boltCount = Math.max(8, Math.min(18, Math.round(g.coverBolts ?? 12)));
    const useCvBoot = Math.round(g.jointStyle ?? 0) >= 1;
    const diffR = THREE.MathUtils.clamp(g.diffDiameter ?? 0.29, 0.2, 0.36) * 0.5;

    const halfTrack = trackW * 0.5;
    const centerY = Math.max(diffR + 0.04, 0.22);

    const disposables: Array<{ dispose: () => void }> = [];

    const bootRubberMat = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.85, metalness: 0.05 });
    const chromeSteelMat = new THREE.MeshStandardMaterial({ color: 0xdce3ec, roughness: 0.16, metalness: 0.96 });
    const chromolyMat = new THREE.MeshStandardMaterial({ color: 0x454d5a, roughness: 0.34, metalness: 0.88 });
    disposables.push(bootRubberMat, chromeSteelMat, chromolyMat);

    const wrap = new THREE.Group();
    wrap.position.y = centerY;
    root.add(wrap);

    // =========================================================================
    // TIER 0: CAST CENTER DIFFERENTIAL PUMPKIN + COOLING FINS + SIDE STUBS
    // =========================================================================
    const housingGroup = new THREE.Group();
    housingGroup.name = 'diff_housing';

    const pumpkinGeo = new THREE.SphereGeometry(diffR, isSoftwareGl ? 20 : 28, isSoftwareGl ? 14 : 20);
    pumpkinGeo.scale(0.92, 1.0, 0.96);
    const sideSnoutGeo = new THREE.CylinderGeometry(diffR * 0.34, diffR * 0.42, diffR * 2.15, 20);
    sideSnoutGeo.rotateZ(Math.PI / 2);
    const pinionNoseGeo = new THREE.CylinderGeometry(diffR * 0.32, diffR * 0.44, diffR * 1.15, 20);
    pinionNoseGeo.rotateX(Math.PI / 2);
    disposables.push(pumpkinGeo, sideSnoutGeo, pinionNoseGeo);

    const pumpkin = new THREE.Mesh(pumpkinGeo, materials.primary);
    pumpkin.castShadow = true;
    pumpkin.receiveShadow = true;
    const sideSnout = new THREE.Mesh(sideSnoutGeo, materials.primary);
    sideSnout.castShadow = true;
    const pinionNose = new THREE.Mesh(pinionNoseGeo, materials.primary);
    pinionNose.position.z = -diffR * 0.85;
    pinionNose.castShadow = true;
    housingGroup.add(pumpkin, sideSnout, pinionNose);

    // Bolted Ring-Gear Finned Diff Cover + Instanced Cooling Fins + Cover Bolts
    const coverGroup = new THREE.Group();
    coverGroup.name = 'diff_cover_tier';

    const coverFlangeGeo = new THREE.CylinderGeometry(diffR * 0.95, diffR * 0.98, 0.022, 24);
    coverFlangeGeo.rotateX(Math.PI / 2);
    const coverDomeGeo = new THREE.SphereGeometry(diffR * 0.84, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    coverDomeGeo.rotateX(Math.PI / 2);
    const finGeo = new THREE.BoxGeometry(0.008, diffR * 1.48, 0.028);
    const boltGeo = new THREE.CylinderGeometry(0.0075, 0.0075, 0.018, 6);
    boltGeo.rotateX(Math.PI / 2);
    disposables.push(coverFlangeGeo, coverDomeGeo, finGeo, boltGeo);

    const coverFlange = new THREE.Mesh(coverFlangeGeo, materials.accent);
    coverFlange.position.z = diffR * 0.72;
    coverFlange.castShadow = true;
    const coverDome = new THREE.Mesh(coverDomeGeo, materials.secondary);
    coverDome.position.z = diffR * 0.78;
    coverDome.scale.set(1, 1, 0.45);
    coverGroup.add(coverFlange, coverDome);

    // Dense vertical cast cooling fins across diff cover (InstancedMesh)
    const finInst = new THREE.InstancedMesh(finGeo, materials.accent, finCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < finCount; i++) {
      const frac = finCount === 1 ? 0 : (i / (finCount - 1)) * 2 - 1;
      const fx = frac * diffR * 0.68;
      const chordH = Math.sqrt(Math.max(0.04, 1 - frac * frac * 0.85));
      dummy.position.set(fx, 0, diffR * 0.98 + chordH * 0.018);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, chordH * 0.88, 1);
      dummy.updateMatrix();
      finInst.setMatrixAt(i, dummy.matrix);
    }
    finInst.instanceMatrix.needsUpdate = true;
    coverGroup.add(finInst);

    // Perimeter hex flange bolts (InstancedMesh)
    const boltInst = new THREE.InstancedMesh(boltGeo, chromeSteelMat, boltCount);
    boltInst.name = 'diff_cover_bolts';
    for (let i = 0; i < boltCount; i++) {
      const a = (i / boltCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * diffR * 0.86, Math.sin(a) * diffR * 0.86, diffR * 0.84);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      boltInst.setMatrixAt(i, dummy.matrix);
    }
    boltInst.instanceMatrix.needsUpdate = true;
    coverGroup.add(boltInst);

    // Machined hex oil fill plug on diff cover + Selectable Locker Actuator on top of pumpkin!
    const fillPlugGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.018, 6);
    fillPlugGeo.rotateX(Math.PI / 2);
    disposables.push(fillPlugGeo);
    const fillPlug = new THREE.Mesh(fillPlugGeo, chromeSteelMat);
    fillPlug.position.set(diffR * 0.38, diffR * 0.36, diffR * 0.94);
    coverGroup.add(fillPlug);

    const lockerStyle = Math.max(0, Math.min(2, Math.round(g.lockerStyle ?? 0)));
    if (lockerStyle === 0) {
      // Pneumatic Air Locker Brass Bulkhead Fitting + High-Pressure Blue Air Line Loop
      const bulkheadGeo = new THREE.CylinderGeometry(0.012, 0.014, 0.032, 6);
      const airLineMat = new THREE.MeshStandardMaterial({ color: 0x267be6, roughness: 0.4, metalness: 0.12 });
      const airLineGeo = new THREE.TorusGeometry(0.032, 0.0045, 8, 20, Math.PI * 1.25);
      disposables.push(bulkheadGeo, airLineMat, airLineGeo);
      const bulkhead = new THREE.Mesh(bulkheadGeo, materials.accent);
      bulkhead.position.set(diffR * 0.22, diffR * 0.98, 0.01);
      const airLoop = new THREE.Mesh(airLineGeo, airLineMat);
      airLoop.position.set(diffR * 0.22 + 0.025, diffR * 1.09, 0.01);
      housingGroup.add(bulkhead, airLoop);
    } else if (lockerStyle === 1) {
      // Sealed Electric E-Locker Solenoid Actuator Box + Weatherproof Harness Plug
      const eBoxGeo = new THREE.BoxGeometry(0.068, 0.044, 0.052);
      const ePlugGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.028, 12);
      ePlugGeo.rotateZ(Math.PI / 2);
      disposables.push(eBoxGeo, ePlugGeo);
      const eBox = new THREE.Mesh(eBoxGeo, chromolyMat);
      eBox.position.set(0, diffR * 1.02, -0.02);
      const ePlug = new THREE.Mesh(ePlugGeo, materials.accent);
      ePlug.position.set(0.044, diffR * 1.02, -0.02);
      housingGroup.add(eBox, ePlug);
    }

    // =========================================================================
    // SUB-GROUP 2: SPLINED PINION INPUT YOKE (`pinion_yoke_spin`)
    // =========================================================================
    const pinionYoke = new THREE.Group();
    pinionYoke.name = 'pinion_yoke_spin';
    pinionYoke.position.set(0, 0, -diffR * 1.48);

    const yokeBaseGeo = new THREE.CylinderGeometry(diffR * 0.24, diffR * 0.26, 0.048, 18);
    yokeBaseGeo.rotateX(Math.PI / 2);
    const yokeEarGeo = new THREE.BoxGeometry(0.022, 0.046, 0.045);
    const yokeCapGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.088, 12);
    yokeCapGeo.rotateZ(Math.PI / 2);
    disposables.push(yokeBaseGeo, yokeEarGeo, yokeCapGeo);

    pinionYoke.add(new THREE.Mesh(yokeBaseGeo, chromolyMat));
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(yokeEarGeo, chromolyMat);
      ear.position.set(s * 0.038, 0, -0.028);
      pinionYoke.add(ear);
    }
    const pinionCross = new THREE.Mesh(yokeCapGeo, materials.accent);
    pinionCross.position.z = -0.036;
    pinionYoke.add(pinionCross);

    // =========================================================================
    // SUB-GROUP 3: DUAL ARTICULATING AXLE HALF-SHAFTS (`axle_shafts_spin`)
    // =========================================================================
    const axleShafts = new THREE.Group();
    axleShafts.name = 'axle_shafts_spin';

    const innerJointX = diffR * 1.15;
    const outerJointX = halfTrack - 0.065;
    const shaftUnitGeo = new THREE.CylinderGeometry(0.021, 0.021, 1, 16);
    const stubFlangeGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.022, 22);
    stubFlangeGeo.rotateZ(Math.PI / 2);
    const trunnionGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.072, 10);
    const uYokeGeo = new THREE.BoxGeometry(0.038, 0.054, 0.026);
    const cvBootGeo = createCvBootGeo(0.115, 0.024, 0.048, 5, isSoftwareGl);
    disposables.push(shaftUnitGeo, stubFlangeGeo, trunnionGeo, uYokeGeo, cvBootGeo);

    for (const side of [-1, 1]) {
      const pInner = new THREE.Vector3(side * innerJointX, 0, 0);
      const shaftSpan = Math.max(0.18, outerJointX - innerJointX);
      const pOuter = new THREE.Vector3(
        side * (innerJointX + Math.cos(shaftAngRad) * shaftSpan),
        Math.sin(shaftAngRad) * shaftSpan,
        0,
      );

      // Chromoly axle half-shaft tube
      const shaftMesh = new THREE.Mesh(shaftUnitGeo, chromolyMat);
      shaftMesh.scale.y = Math.max(0.001, alignObjectBetweenPoints(shaftMesh, pInner, pOuter));
      shaftMesh.castShadow = true;
      axleShafts.add(shaftMesh);

      // Inner & Outer joints: Exposed Cross-Trunnion U-Joints OR Pleated CV Boots
      for (const [jIdx, pt] of [pInner, pOuter].entries()) {
        const jGroup = new THREE.Group();
        jGroup.position.copy(pt);
        if (!useCvBoot) {
          const y1 = new THREE.Mesh(uYokeGeo, materials.secondary);
          const y2 = new THREE.Mesh(uYokeGeo, materials.secondary);
          y2.rotation.x = Math.PI / 2;
          const crossA = new THREE.Mesh(trunnionGeo, materials.accent);
          const crossB = new THREE.Mesh(trunnionGeo, materials.accent);
          crossB.rotation.x = Math.PI / 2;
          jGroup.add(y1, y2, crossA, crossB);
        } else {
          const boot = new THREE.Mesh(cvBootGeo, bootRubberMat);
          boot.rotation.z = side * (jIdx === 0 ? -Math.PI / 2 : Math.PI / 2) + side * shaftAngRad * 0.5;
          boot.castShadow = true;
          const cup = new THREE.Mesh(stubFlangeGeo, chromeSteelMat);
          cup.position.x = side * (jIdx === 0 ? -0.045 : 0.045);
          jGroup.add(boot, cup);
        }
        axleShafts.add(jGroup);
      }

      // Outer splined wheel-hub drive stub flange
      const outerHub = new THREE.Mesh(stubFlangeGeo, chromeSteelMat);
      outerHub.position.set(pOuter.x + side * 0.055, pOuter.y, 0);
      outerHub.castShadow = true;
      axleShafts.add(outerHub);
    }

    wrap.add(housingGroup, coverGroup, pinionYoke, axleShafts);

    const applyExplode = (explodeM: number) => {
      coverGroup.position.z = explodeM * 0.85;
      pinionYoke.position.z = -diffR * 1.48 - explodeM * 0.75;
      axleShafts.position.y = explodeM * 0.55;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Locking Differential & Articulating Axle Half-Shafts
  const trackW = params.trackWidth ?? 1.4;
  const shaftAngRad = THREE.MathUtils.degToRad(params.shaftAngle ?? 8);
  const diffR = (params.diffDiameter ?? 0.29) * 0.5;
  const centerY = Math.max(diffR + 0.04, 0.22);

  const housing = new THREE.Group();
  housing.name = 'diff_housing';
  housing.position.y = centerY;
  const pumpkinGeo = new THREE.SphereGeometry(diffR, 22, 16);
  const coverGeo = new THREE.CylinderGeometry(diffR * 0.94, diffR * 0.96, 0.028, 22);
  coverGeo.rotateX(Math.PI / 2);
  disposables.push(pumpkinGeo, coverGeo);
  housing.add(new THREE.Mesh(pumpkinGeo, primaryMat));
  const cover = new THREE.Mesh(coverGeo, accentMat);
  cover.position.z = diffR * 0.76 + recipe.constructionTiers.explodeM * 0.85;
  housing.add(cover);

  const pinionYoke = new THREE.Group();
  pinionYoke.name = 'pinion_yoke_spin';
  pinionYoke.position.set(0, centerY, -diffR * 1.4);
  const yokeGeo = new THREE.CylinderGeometry(diffR * 0.25, diffR * 0.25, 0.06, 16);
  yokeGeo.rotateX(Math.PI / 2);
  disposables.push(yokeGeo);
  pinionYoke.add(new THREE.Mesh(yokeGeo, secondaryMat));

  const axleShafts = new THREE.Group();
  axleShafts.name = 'axle_shafts_spin';
  axleShafts.position.y = centerY;
  const shaftGeo = new THREE.CylinderGeometry(0.021, 0.021, 1, 14);
  disposables.push(shaftGeo);
  for (const side of [-1, 1]) {
    const a = new THREE.Vector3(side * diffR * 1.1, 0, 0);
    const len = Math.max(0.2, trackW * 0.5 - diffR * 1.15);
    const b = new THREE.Vector3(side * (diffR * 1.1 + Math.cos(shaftAngRad) * len), Math.sin(shaftAngRad) * len, 0);
    const m = new THREE.Mesh(shaftGeo, secondaryMat);
    const d = new THREE.Vector3().subVectors(b, a);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.set(1, d.length(), 1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    axleShafts.add(m);
  }

  root.add(housing, pinionYoke, axleShafts);
  const update = (dt: number, _elapsed: number) => {
    pinionYoke.rotation.z += dt * 3.2;
  };`,
};
