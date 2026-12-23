import * as THREE from 'three';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

export const EXHAUST_HEADERS_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'exhaust_headers',
  shortLabel: 'Exhaust & Headers',
  name: 'Swept Exhaust Headers & Muffler System',
  category: 'Powertrain & Cooling',
  description:
    'Equal-length Parallel-Transport Bishop tubular primary header runners merging into collectors with 3-bolt flanges, O2 sensor bungs, inline resonators, dual chambered mufflers, and burnt-titanium or Kintsugi-gold exhaust tips (switchable rear duals vs. rock-crawler side-exit).',
  sliders: [
    {
      key: 'runnerCount',
      label: 'Engine Bank',
      min: 4,
      max: 8,
      step: 2,
      options: [
        { value: 4, label: '4-Cyl' },
        { value: 6, label: 'Inline-6' },
        { value: 8, label: 'V8 Dual' },
      ],
    },
    {
      key: 'exitLayout',
      label: 'Exit Routing',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Rear Duals' },
        { value: 1, label: 'Side Exit' },
      ],
    },
    {
      key: 'tipFinish',
      label: 'Tip Finish',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Burnt Ti' },
        { value: 1, label: 'Gold' },
        { value: 2, label: 'Raw SS' },
      ],
    },
    {
      key: 'heatWrap',
      label: 'Header Wrap',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Heat-Tint' },
        { value: 1, label: 'Ti Wrap' },
      ],
    },
    { key: 'pipeDiameter', label: 'Primary Pipe Dia', min: 0.036, max: 0.064, step: 0.004, unit: 'm' },
    { key: 'sweepCurvature', label: 'Header Sweep Arc', min: 0.14, max: 0.38, step: 0.02, unit: 'm' },
  ],
  presets: [
    {
      id: 'exh_v8_rear_ti',
      label: 'V8 Burnt-Ti Rear Duals',
      recipe: {
        version: '1.0.0',
        name: 'V8 Equal-Length Headers & Burnt-Titanium Rear Duals',
        seed: 8801,
        family: 'custom_asset',
        customAssetId: 'exhaust_headers',
        presetId: 'exh_v8_rear_ti',
        geometryParams: {
          runnerCount: 8,
          pipeDiameter: 0.048,
          sweepCurvature: 0.26,
          exitLayout: 0,
          mufflerLength: 0.42,
          tipFinish: 0,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.002, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#c8b8a4',
          accentColor: '#4c7be8',
          roughness: 0.2,
          metalness: 0.96,
          clearcoat: 0.52,
          normalStrength: 0.42,
          wear: 0.16,
          emissiveIntensity: 0.08,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 24.5, friction: 0.54, restitution: 0.22, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 340, resonance: 0.92, decaySec: 0.85 },
        vrmAnchors: [
          { id: 'tailpipe_left', role: 'hand_grip_l', position: [-0.26, 0.18, -1.1], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'exh_crawler_side',
      label: 'Crawler Side-Exit',
      recipe: {
        version: '1.0.0',
        name: 'Rock-Crawler High-Clearance Side-Exit Exhaust',
        seed: 8840,
        family: 'custom_asset',
        customAssetId: 'exhaust_headers',
        presetId: 'exh_crawler_side',
        geometryParams: {
          runnerCount: 8,
          pipeDiameter: 0.054,
          sweepCurvature: 0.22,
          exitLayout: 1,
          mufflerLength: 0.34,
          tipFinish: 2,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.003, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#a69a8e',
          accentColor: '#e59a38',
          roughness: 0.32,
          metalness: 0.9,
          clearcoat: 0.25,
          normalStrength: 0.55,
          wear: 0.32,
          emissiveIntensity: 0.04,
          patternScale: 3.3,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 19.2, friction: 0.58, restitution: 0.2, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 390, resonance: 0.88, decaySec: 0.78 },
        vrmAnchors: [
          { id: 'side_tip', role: 'hand_grip_r', position: [0.58, 0.18, -0.35], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'exh_i6_kintsugi',
      label: 'Inline-6 Kintsugi Gold',
      recipe: {
        version: '1.0.0',
        name: 'Inline-6 Equal-Length Kintsugi Gold Exhaust',
        seed: 8899,
        family: 'custom_asset',
        customAssetId: 'exhaust_headers',
        presetId: 'exh_i6_kintsugi',
        geometryParams: {
          runnerCount: 6,
          pipeDiameter: 0.044,
          sweepCurvature: 0.32,
          exitLayout: 0,
          mufflerLength: 0.46,
          tipFinish: 1,
        },
        constructionTiers: { explodeM: 0.08, wallThicknessM: 0.002, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#8e847a',
          accentColor: '#e8b948',
          roughness: 0.22,
          metalness: 0.94,
          clearcoat: 0.62,
          normalStrength: 0.45,
          wear: 0.2,
          emissiveIntensity: 0.08,
          patternScale: 3.1,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 21.0, friction: 0.52, restitution: 0.24, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 420, resonance: 0.94, decaySec: 0.9 },
        vrmAnchors: [
          { id: 'tailpipe_left', role: 'hand_grip_l', position: [-0.24, 0.18, -1.1], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_ExhaustHeaders_Asset';

    const g = recipe.geometryParams;
    const runnerCount = Math.max(4, Math.min(8, Math.round((g.runnerCount ?? 8) / 2) * 2));
    const pipeR = THREE.MathUtils.clamp(g.pipeDiameter ?? 0.048, 0.032, 0.07) * 0.5;
    const sweepOut = THREE.MathUtils.clamp(g.sweepCurvature ?? 0.26, 0.12, 0.42);
    const isSideExit = Math.round(g.exitLayout ?? 0) >= 1;
    const mufflerLen = THREE.MathUtils.clamp(g.mufflerLength ?? 0.42, 0.24, 0.64);
    const tipFinish = Math.max(0, Math.min(2, Math.round(g.tipFinish ?? 0)));

    const disposables: Array<{ dispose: () => void }> = [];

    const isHeatWrapped = Math.round(g.heatWrap ?? 0) === 1;
    const heatStrawMat = isHeatWrapped
      ? new THREE.MeshStandardMaterial({
          color: 0x877b68,
          roughness: 0.92,
          metalness: 0.08,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xcab9a0,
          roughness: 0.2,
          metalness: 0.95,
          clearcoat: 0.45,
        });
    const tipMat =
      tipFinish === 0
        ? new THREE.MeshPhysicalMaterial({
            color: 0x4b74dc,
            roughness: 0.14,
            metalness: 0.98,
            iridescence: 1.0,
            iridescenceIOR: 1.45,
          })
        : tipFinish === 1
          ? new THREE.MeshPhysicalMaterial({ color: 0xe6b446, roughness: 0.18, metalness: 0.96, clearcoat: 0.55 })
          : new THREE.MeshStandardMaterial({ color: 0xd6dce4, roughness: 0.24, metalness: 0.94 });
    const o2SensorMat = new THREE.MeshStandardMaterial({ color: 0x383f4a, roughness: 0.44, metalness: 0.85 });
    disposables.push(heatStrawMat, tipMat, o2SensorMat);

    const headersTier = new THREE.Group();
    headersTier.name = 'headers_primary_tier';
    const midPipeTier = new THREE.Group();
    midPipeTier.name = 'midpipe_resonator_tier';
    const mufflerTier = new THREE.Group();
    mufflerTier.name = 'exhaust_flow_tips';

    // 3-bolt triangular collector flange (ExtrudeGeometry)
    const flangeShape = new THREE.Shape();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const fx = Math.cos(a) * (pipeR * 2.45);
      const fy = Math.sin(a) * (pipeR * 2.45);
      if (i === 0) flangeShape.moveTo(fx, fy);
      else flangeShape.lineTo(fx, fy);
    }
    flangeShape.closePath();
    const flHole = new THREE.Path();
    flHole.absarc(0, 0, pipeR * 1.12, 0, Math.PI * 2, true);
    flangeShape.holes.push(flHole);
    const collectorFlangeGeo = new THREE.ExtrudeGeometry(flangeShape, { depth: 0.012, bevelEnabled: false });
    collectorFlangeGeo.translate(0, 0, -0.006);
    collectorFlangeGeo.computeVertexNormals();

    const headFlangeGeo = new THREE.BoxGeometry(0.016, 0.072, 0.46);
    const collectorConeGeo = new THREE.CylinderGeometry(pipeR * 1.7, pipeR * 1.25, 0.14, 18);
    collectorConeGeo.rotateX(Math.PI / 2);
    const o2BungGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.055, 8);
    const resCanGeo = new THREE.CylinderGeometry(pipeR * 1.9, pipeR * 1.9, 0.24, 18);
    resCanGeo.rotateX(Math.PI / 2);
    const mufflerGeo = new THREE.CylinderGeometry(0.088, 0.088, mufflerLen, 20);
    mufflerGeo.rotateX(Math.PI / 2);
    mufflerGeo.scale(1.25, 0.72, 1.0);
    const tipGeo = new THREE.CylinderGeometry(pipeR * 1.55, pipeR * 1.38, 0.15, 20, 1, true);
    tipGeo.rotateX(Math.PI / 2);
    const tipInnerGeo = new THREE.CylinderGeometry(pipeR * 1.4, pipeR * 1.26, 0.14, 16);
    tipInnerGeo.rotateX(Math.PI / 2);
    disposables.push(collectorFlangeGeo, headFlangeGeo, collectorConeGeo, o2BungGeo, resCanGeo, mufflerGeo, tipGeo, tipInnerGeo);

    const perBank = runnerCount / 2;
    const bankX = 0.21;
    const headY = 0.42;
    const collectorY = 0.16;
    const collectorZ = 0.28;

    for (const side of [-1, 1]) {
      // Laser-cut cylinder head mounting flange plate
      const hFlange = new THREE.Mesh(headFlangeGeo, materials.secondary);
      hFlange.position.set(side * bankX, headY, 0.62);
      hFlange.castShadow = true;
      headersTier.add(hFlange);

      const collectorX = side * (bankX + sweepOut * 0.68);
      // Equal-length swept Bishop primary runners curving smoothly into collector cone
      for (let r = 0; r < perBank; r++) {
        const frac = perBank === 1 ? 0 : (r / (perBank - 1)) * 2 - 1;
        const portZ = 0.62 + frac * 0.18;
        // Compensate extra outward loop on rear runners so all runners read as equal-length!
        const loopBoost = (1 - (r / Math.max(1, perBank - 1))) * 0.06;
        const p0 = new THREE.Vector3(side * bankX, headY, portZ);
        const p1 = new THREE.Vector3(side * (bankX + sweepOut * 0.75 + loopBoost), headY + 0.03 - r * 0.01, portZ - 0.04);
        const p2 = new THREE.Vector3(side * (bankX + sweepOut + loopBoost * 0.5), (headY + collectorY) * 0.52, (portZ + collectorZ) * 0.5);
        const p3 = new THREE.Vector3(collectorX + side * (r % 2 === 0 ? -0.012 : 0.012), collectorY + (r < perBank / 2 ? 0.012 : -0.012), collectorZ + 0.06);

        const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
        const rGeo = buildBishopTubeGeometry(curve, isSoftwareGl ? 18 : 26, isSoftwareGl ? 8 : 10, () => pipeR);
        disposables.push(rGeo);
        const rMesh = new THREE.Mesh(rGeo, heatStrawMat);
        rMesh.castShadow = true;
        headersTier.add(rMesh);
      }

      // Collector merge cone + 3-bolt flange + O2 sensor bung
      const cone = new THREE.Mesh(collectorConeGeo, materials.primary);
      cone.position.set(collectorX, collectorY, collectorZ);
      const flange = new THREE.Mesh(collectorFlangeGeo, materials.secondary);
      flange.position.set(collectorX, collectorY, collectorZ - 0.075);
      const o2 = new THREE.Mesh(o2BungGeo, o2SensorMat);
      o2.position.set(collectorX + side * 0.032, collectorY + 0.036, collectorZ - 0.03);
      o2.rotation.z = -side * 0.65;
      headersTier.add(cone, flange, o2);

      // Mid-pipe + X-crossover + Resonator + Muffler + Exhaust Tips
      if (!isSideExit) {
        const midCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(collectorX, collectorY, collectorZ - 0.08),
          new THREE.Vector3(side * 0.14, collectorY, -0.06),
          new THREE.Vector3(side * 0.24, collectorY, -0.52),
          new THREE.Vector3(side * 0.28, collectorY + 0.02, -0.82),
        ]);
        const midGeo = buildBishopTubeGeometry(midCurve, 24, 10, () => pipeR * 1.18);
        disposables.push(midGeo);
        const midPipe = new THREE.Mesh(midGeo, materials.primary);
        midPipe.castShadow = true;
        midPipeTier.add(midPipe);

        // Inline resonator canister
        const res = new THREE.Mesh(resCanGeo, materials.secondary);
        res.position.set(side * 0.18, collectorY, -0.28);
        midPipeTier.add(res);

        // Dual rear chambered mufflers + burnt-titanium/gold beveled exhaust tips
        const mufZ = -0.86 - mufflerLen * 0.35;
        const muf = new THREE.Mesh(mufflerGeo, materials.primary);
        muf.position.set(side * 0.28, collectorY + 0.02, mufZ);
        muf.castShadow = true;
        const tip = new THREE.Mesh(tipGeo, tipMat);
        tip.position.set(side * 0.28, collectorY + 0.02, mufZ - mufflerLen * 0.5 - 0.075);
        tip.castShadow = true;
        const tipDark = new THREE.Mesh(tipInnerGeo, o2SensorMat);
        tipDark.position.set(side * 0.28, collectorY + 0.02, mufZ - mufflerLen * 0.5 - 0.068);
        mufflerTier.add(muf, tip, tipDark);
      } else {
        // Side-exit rock-crawler tucked mid-pipe + compact side muffler + angled slash-cut exit
        const sideCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(collectorX, collectorY, collectorZ - 0.08),
          new THREE.Vector3(side * (bankX + sweepOut * 0.65), collectorY + 0.02, -0.18),
          new THREE.Vector3(side * (bankX + sweepOut + 0.18), collectorY + 0.03, -0.34),
        ]);
        const sGeo = buildBishopTubeGeometry(sideCurve, 20, 10, () => pipeR * 1.18);
        disposables.push(sGeo);
        midPipeTier.add(new THREE.Mesh(sGeo, materials.primary));

        const muf = new THREE.Mesh(mufflerGeo, materials.primary);
        muf.position.set(side * (bankX + sweepOut * 0.65), collectorY + 0.02, -0.06);
        muf.castShadow = true;
        const tip = new THREE.Mesh(tipGeo, tipMat);
        tip.position.set(side * (bankX + sweepOut + 0.22), collectorY + 0.03, -0.38);
        tip.rotation.y = side * Math.PI * 0.38;
        mufflerTier.add(muf, tip);
      }
    }

    // Balance H-pipe crossover tying left & right banks cleanly
    const hPipeGeo = new THREE.CylinderGeometry(pipeR * 0.9, pipeR * 0.9, isSideExit ? (bankX + sweepOut * 0.65) * 2 : 0.28, 12);
    hPipeGeo.rotateZ(Math.PI / 2);
    disposables.push(hPipeGeo);
    const hPipe = new THREE.Mesh(hPipeGeo, heatStrawMat);
    hPipe.position.set(0, collectorY, -0.06);
    midPipeTier.add(hPipe);

    root.add(headersTier, midPipeTier, mufflerTier);

    const applyExplode = (explodeM: number) => {
      headersTier.position.z = explodeM * 0.72;
      mufflerTier.position.z = -explodeM * 0.85;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Swept Equal-Length Exhaust Headers & Dual Mufflers
  const pipeR = (params.pipeDiameter ?? 0.048) * 0.5;
  const sweepOut = params.sweepCurvature ?? 0.26;
  const mufflerLen = params.mufflerLength ?? 0.42;
  const isSideExit = Math.round(params.exitLayout ?? 0) >= 1;

  const tiMat = new THREE.MeshPhysicalMaterial({ color: 0x4b74dc, roughness: 0.16, metalness: 0.96, iridescence: 1.0 });
  disposables.push(tiMat);

  const tipsGroup = new THREE.Group();
  tipsGroup.name = 'exhaust_flow_tips';
  const mufGeo = new THREE.CylinderGeometry(0.088, 0.088, mufflerLen, 18);
  mufGeo.rotateX(Math.PI / 2);
  mufGeo.scale(1.25, 0.72, 1);
  const tipGeo = new THREE.CylinderGeometry(pipeR * 1.5, pipeR * 1.35, 0.14, 18);
  tipGeo.rotateX(Math.PI / 2);
  disposables.push(mufGeo, tipGeo);

  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.21, 0.42, 0.62),
      new THREE.Vector3(side * (0.21 + sweepOut), 0.3, 0.45),
      new THREE.Vector3(side * (0.21 + sweepOut * 0.68), 0.16, 0.24),
      new THREE.Vector3(side * (isSideExit ? 0.48 : 0.28), 0.16, isSideExit ? -0.35 : -0.82),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 32, pipeR * 1.15, 10, false);
    disposables.push(tubeGeo);
    root.add(new THREE.Mesh(tubeGeo, primaryMat));

    const muf = new THREE.Mesh(mufGeo, secondaryMat);
    muf.position.set(side * (isSideExit ? 0.38 : 0.28), 0.18, isSideExit ? -0.06 : -0.95);
    const tip = new THREE.Mesh(tipGeo, tiMat);
    tip.position.set(side * (isSideExit ? 0.56 : 0.28), 0.18, isSideExit ? -0.38 : -0.95 - mufflerLen * 0.5 - 0.07);
    if (isSideExit) tip.rotation.y = side * Math.PI * 0.38;
    tipsGroup.add(muf, tip);
  }
  root.add(tipsGroup);
  const update = (_dt: number, _elapsed: number) => {};`,
};
