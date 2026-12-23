import * as THREE from 'three';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

export const RACING_RADIATOR_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'racing_radiator',
  shortLabel: 'Racing Radiator',
  name: 'Aluminum Racing Radiator & Dual Shroud Fans',
  category: 'Powertrain & Cooling',
  description:
    'TIG-welded aluminum crossflow radiator core with dense instanced horizontal cooling fin louvers, welded end tanks, anodized AN hose bungs, billet pressure cap, stamped dual fan shroud with curved spinning blades (fan_spin_left / fan_spin_right), and cylindrical expansion overflow bottle.',
  sliders: [
    {
      key: 'coreFinish',
      label: 'Core Coating',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Raw TIG Alloy' },
        { value: 1, label: 'Thermal Black' },
      ],
    },
    {
      key: 'oilCooler',
      label: 'External Cooler',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Core Only' },
        { value: 1, label: '+ Oil Cooler' },
      ],
    },
    { key: 'coreWidth', label: 'Core Width', min: 0.48, max: 0.88, step: 0.04, unit: 'm' },
    { key: 'coreHeight', label: 'Core Height', min: 0.32, max: 0.56, step: 0.02, unit: 'm' },
    { key: 'bladeCount', label: 'Fan Blades', min: 5, max: 11, step: 1 },
    { key: 'fanDiameter', label: 'Fan Diameter', min: 0.2, max: 0.34, step: 0.01, unit: 'm' },
  ],
  presets: [
    {
      id: 'rad_baja_dual',
      label: 'Baja Dual-Fan Crossflow',
      recipe: {
        version: '1.0.0',
        name: 'Baja Crossflow Aluminum Radiator & Dual Shroud Fans',
        seed: 7401,
        family: 'custom_asset',
        customAssetId: 'racing_radiator',
        presetId: 'rad_baja_dual',
        geometryParams: {
          coreWidth: 0.72,
          coreHeight: 0.44,
          rowThickness: 0.062,
          bladeCount: 9,
          fanDiameter: 0.29,
          shroudDepth: 0.044,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.003, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#ccd4df',
          accentColor: '#d42228',
          roughness: 0.22,
          metalness: 0.94,
          clearcoat: 0.32,
          normalStrength: 0.48,
          wear: 0.12,
          emissiveIntensity: 0.04,
          patternScale: 3.6,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.008, autoGround: true },
        physicsParams: { massKg: 9.8, friction: 0.54, restitution: 0.2, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 620, resonance: 0.86, decaySec: 0.62 },
        vrmAnchors: [
          { id: 'cap_grip', role: 'hand_grip_r', position: [0.34, 0.48, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'rad_track_compact',
      label: 'Compact Track 2-Row',
      recipe: {
        version: '1.0.0',
        name: 'Compact 2-Row Track Aluminum Radiator',
        seed: 7455,
        family: 'custom_asset',
        customAssetId: 'racing_radiator',
        presetId: 'rad_track_compact',
        geometryParams: {
          coreWidth: 0.56,
          coreHeight: 0.36,
          rowThickness: 0.042,
          bladeCount: 7,
          fanDiameter: 0.23,
          shroudDepth: 0.034,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.002, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#d6dde8',
          accentColor: '#2596be',
          roughness: 0.18,
          metalness: 0.96,
          clearcoat: 0.52,
          normalStrength: 0.4,
          wear: 0.08,
          emissiveIntensity: 0.04,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.008, autoGround: true },
        physicsParams: { massKg: 6.4, friction: 0.52, restitution: 0.22, windStrength: 0, damping: 0.22 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 710, resonance: 0.88, decaySec: 0.65 },
        vrmAnchors: [
          { id: 'cap_grip', role: 'hand_grip_r', position: [0.26, 0.4, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'rad_desert_4row',
      label: 'Desert 4-Row Extreme',
      recipe: {
        version: '1.0.0',
        name: 'Desert 4-Row Heavy-Duty Racing Radiator & Catch Can',
        seed: 7498,
        family: 'custom_asset',
        customAssetId: 'racing_radiator',
        presetId: 'rad_desert_4row',
        geometryParams: {
          coreWidth: 0.84,
          coreHeight: 0.52,
          rowThickness: 0.084,
          bladeCount: 11,
          fanDiameter: 0.33,
          shroudDepth: 0.056,
        },
        constructionTiers: { explodeM: 0.08, wallThicknessM: 0.004, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#b7c0ce',
          accentColor: '#e59a38',
          roughness: 0.28,
          metalness: 0.92,
          clearcoat: 0.28,
          normalStrength: 0.55,
          wear: 0.2,
          emissiveIntensity: 0.04,
          patternScale: 3.8,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
        physicsParams: { massKg: 14.2, friction: 0.58, restitution: 0.18, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 520, resonance: 0.82, decaySec: 0.58 },
        vrmAnchors: [
          { id: 'cap_grip', role: 'hand_grip_r', position: [0.4, 0.56, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_RacingRadiator_Asset';

    const g = recipe.geometryParams;
    const coreW = THREE.MathUtils.clamp(g.coreWidth ?? 0.72, 0.44, 0.94);
    const coreH = THREE.MathUtils.clamp(g.coreHeight ?? 0.44, 0.28, 0.62);
    const rowDepth = THREE.MathUtils.clamp(g.rowThickness ?? 0.062, 0.032, 0.096);
    const bladeCount = Math.max(5, Math.min(12, Math.round(g.bladeCount ?? 9)));
    const fanDia = Math.min(coreH * 0.86, Math.min(coreW * 0.45, THREE.MathUtils.clamp(g.fanDiameter ?? 0.29, 0.18, 0.36)));
    const shroudD = THREE.MathUtils.clamp(g.shroudDepth ?? 0.044, 0.024, 0.08);

    const centerY = coreH * 0.5 + 0.04;
    const disposables: Array<{ dispose: () => void }> = [];

    const finCoreMat = new THREE.MeshStandardMaterial({ color: 0x6f7987, roughness: 0.48, metalness: 0.84 });
    const fanPlasticMat = new THREE.MeshStandardMaterial({ color: 0x1d2129, roughness: 0.52, metalness: 0.16 });
    const anBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e66c8, roughness: 0.22, metalness: 0.9 });
    const anRedMat = new THREE.MeshStandardMaterial({ color: 0xd42228, roughness: 0.22, metalness: 0.9 });
    const hoseBraidedMat = new THREE.MeshStandardMaterial({ color: 0x8b95a5, roughness: 0.42, metalness: 0.78 });
    disposables.push(finCoreMat, fanPlasticMat, anBlueMat, anRedMat, hoseBraidedMat);

    // =========================================================================
    // TIER 0: TIG-WELDED CROSSFLOW RADIATOR CORE, END TANKS, AN BUNGS & CAP
    // =========================================================================
    const coreTier = new THREE.Group();
    coreTier.name = 'radiator_core_tier';

    const coreBackingGeo = new THREE.BoxGeometry(coreW, coreH, rowDepth * 0.84);
    const endTankGeo = new THREE.BoxGeometry(0.056, coreH + 0.04, rowDepth + 0.018);
    const channelGeo = new THREE.BoxGeometry(coreW + 0.01, 0.022, rowDepth + 0.016);
    const finRowGeo = new THREE.BoxGeometry(coreW - 0.01, 0.006, rowDepth + 0.004);
    const anBungGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.046, 6);
    anBungGeo.rotateX(Math.PI / 2);
    const neckGeo = new THREE.CylinderGeometry(0.026, 0.028, 0.036, 18);
    const capGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.016, 18);
    disposables.push(coreBackingGeo, endTankGeo, channelGeo, finRowGeo, anBungGeo, neckGeo, capGeo);

    const isThermalBlack = Math.round(g.coreFinish ?? 0) === 1;
    const hasOilCooler = Math.round(g.oilCooler ?? 0) === 1;
    const tankMat = isThermalBlack
      ? new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.52, metalness: 0.72 })
      : materials.primary;
    if (isThermalBlack) disposables.push(tankMat);

    const backing = new THREE.Mesh(coreBackingGeo, isThermalBlack ? tankMat : finCoreMat);
    backing.position.y = centerY;
    backing.castShadow = true;
    backing.receiveShadow = true;
    coreTier.add(backing);

    // Dense instanced horizontal crossflow cooling fin louver rows!
    const finRows = 22;
    const finInst = new THREE.InstancedMesh(finRowGeo, tankMat, finRows);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < finRows; i++) {
      const fy = centerY - coreH * 0.46 + (i / (finRows - 1)) * (coreH * 0.92);
      dummy.position.set(0, fy, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      finInst.setMatrixAt(i, dummy.matrix);
    }
    finInst.instanceMatrix.needsUpdate = true;
    coreTier.add(finInst);

    // Welded Left & Right Crossflow End Tanks + Upper/Lower C-Channel Headers
    for (const side of [-1, 1]) {
      const tank = new THREE.Mesh(endTankGeo, tankMat);
      tank.position.set(side * (coreW * 0.5 + 0.028), centerY, 0);
      tank.castShadow = true;
      coreTier.add(tank);

      const chan = new THREE.Mesh(channelGeo, tankMat);
      chan.position.set(0, centerY + side * (coreH * 0.5 + 0.011), 0);
      coreTier.add(chan);
    }

    // Anodized Red/Blue AN-16 Hose Bungs + Billet Pressure Cap (front-facing +Z for instant hero readability)
    const topBung = new THREE.Mesh(anBungGeo, anRedMat);
    topBung.position.set(-coreW * 0.5 - 0.028, centerY + coreH * 0.34, rowDepth * 0.5 + 0.026);
    const botBung = new THREE.Mesh(anBungGeo, anBlueMat);
    botBung.position.set(coreW * 0.5 + 0.028, centerY - coreH * 0.34, rowDepth * 0.5 + 0.026);
    const fillerNeck = new THREE.Mesh(neckGeo, tankMat);
    fillerNeck.position.set(coreW * 0.5 + 0.028, centerY + coreH * 0.5 + 0.036, 0);
    const billetCap = new THREE.Mesh(capGeo, materials.accent);
    billetCap.position.set(coreW * 0.5 + 0.028, centerY + coreH * 0.5 + 0.056, 0);
    coreTier.add(topBung, botBung, fillerNeck, billetCap);

    // Optional External Stacked-Plate Oil / Transmission Cooler mounted on lower front face with AN-10 Fittings!
    if (hasOilCooler) {
      const ocW = coreW * 0.42;
      const ocH = coreH * 0.3;
      const ocGeo = new THREE.BoxGeometry(ocW, ocH, 0.034);
      const ocFitGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.028, 6);
      disposables.push(ocGeo, ocFitGeo);
      const ocBody = new THREE.Mesh(ocGeo, fanPlasticMat);
      ocBody.position.set(0, centerY - coreH * 0.28, -(rowDepth * 0.5 + 0.028));
      ocBody.castShadow = true;
      const ocFitL = new THREE.Mesh(ocFitGeo, anRedMat);
      ocFitL.position.set(-ocW * 0.34, centerY - coreH * 0.28 + ocH * 0.5 + 0.014, -(rowDepth * 0.5 + 0.028));
      const ocFitR = new THREE.Mesh(ocFitGeo, anBlueMat);
      ocFitR.position.set(ocW * 0.34, centerY - coreH * 0.28 + ocH * 0.5 + 0.014, -(rowDepth * 0.5 + 0.028));
      coreTier.add(ocBody, ocFitL, ocFitR);
    }

    // =========================================================================
    // TIER 1: STAMPED DUAL FAN SHROUD + CURVED SPINNING FANS (`fan_spin_*`)
    // =========================================================================
    const shroudTier = new THREE.Group();
    shroudTier.name = 'fan_shroud_tier';

    const fanSpacing = coreW * 0.25;
    const fanR = fanDia * 0.5;
    const shroudShape = new THREE.Shape();
    shroudShape.moveTo(-coreW * 0.49, -coreH * 0.49);
    shroudShape.lineTo(coreW * 0.49, -coreH * 0.49);
    shroudShape.lineTo(coreW * 0.49, coreH * 0.49);
    shroudShape.lineTo(-coreW * 0.49, coreH * 0.49);
    shroudShape.closePath();

    // True CW circular fan cutouts in the aluminum shroud plate!
    for (const side of [-1, 1]) {
      const hole = new THREE.Path();
      hole.absarc(side * fanSpacing, 0, fanR + 0.006, 0, Math.PI * 2, true);
      shroudShape.holes.push(hole);
    }

    const shroudGeo = new THREE.ExtrudeGeometry(shroudShape, {
      depth: shroudD,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1,
      curveSegments: isSoftwareGl ? 20 : 28,
    });
    shroudGeo.computeVertexNormals();
    disposables.push(shroudGeo);

    const shroudZ = rowDepth * 0.5 + 0.004;
    const shroudMesh = new THREE.Mesh(shroudGeo, materials.secondary);
    shroudMesh.position.set(0, centerY, shroudZ);
    shroudMesh.castShadow = true;
    shroudTier.add(shroudMesh);

    // Curved fan blades + motor hub + mounting spider struts
    const hubGeo = new THREE.CylinderGeometry(fanR * 0.26, fanR * 0.26, 0.028, 18);
    hubGeo.rotateX(Math.PI / 2);
    const bladeGeo = new THREE.BoxGeometry(fanR * 0.72, fanR * 0.22, 0.005);
    const strutGeo = new THREE.BoxGeometry(fanR * 2.02, 0.012, 0.008);
    disposables.push(hubGeo, bladeGeo, strutGeo);

    const buildFanAssembly = (name: string, xPos: number) => {
      const fanSpin = new THREE.Group();
      fanSpin.name = name;
      fanSpin.position.set(xPos, centerY, shroudZ + shroudD * 0.58);

      const hub = new THREE.Mesh(hubGeo, fanPlasticMat);
      fanSpin.add(hub);

      const bladeInst = new THREE.InstancedMesh(bladeGeo, fanPlasticMat, bladeCount);
      for (let i = 0; i < bladeCount; i++) {
        const a = (i / bladeCount) * Math.PI * 2;
        const rMid = fanR * 0.58;
        dummy.position.set(Math.cos(a) * rMid, Math.sin(a) * rMid, 0);
        dummy.rotation.set(0.32, 0, a + 0.18);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bladeInst.setMatrixAt(i, dummy.matrix);
      }
      bladeInst.instanceMatrix.needsUpdate = true;
      fanSpin.add(bladeInst);
      shroudTier.add(fanSpin);

      // Fixed spider struts holding motor cleanly in front of blades
      for (let s = 0; s < 3; s++) {
        const st = new THREE.Mesh(strutGeo, materials.primary);
        st.position.set(xPos, centerY, shroudZ + shroudD + 0.008);
        st.rotation.z = (s / 3) * Math.PI;
        shroudTier.add(st);
      }
      return fanSpin;
    };

    buildFanAssembly('fan_spin_left', -fanSpacing);
    buildFanAssembly('fan_spin_right', fanSpacing);

    // =========================================================================
    // TIER 2: CYLINDRICAL EXPANSION OVERFLOW CATCH BOTTLE + BRAIDED HOSE
    // =========================================================================
    const overflowTier = new THREE.Group();
    overflowTier.name = 'expansion_overflow_tier';

    const bottleX = coreW * 0.5 + 0.115;
    const bottleH = Math.min(coreH * 0.72, 0.28);
    const bottleGeo = new THREE.CylinderGeometry(0.042, 0.042, bottleH, 20);
    const bottleCapGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.018, 12);
    const sightGeo = new THREE.CylinderGeometry(0.006, 0.006, bottleH * 0.65, 8);
    disposables.push(bottleGeo, bottleCapGeo, sightGeo);

    const bottle = new THREE.Mesh(bottleGeo, materials.primary);
    bottle.position.set(bottleX, centerY - 0.02, 0);
    bottle.castShadow = true;
    const bCap = new THREE.Mesh(bottleCapGeo, anBlueMat);
    bCap.position.set(bottleX, centerY - 0.02 + bottleH * 0.5 + 0.009, 0);
    const sightTube = new THREE.Mesh(sightGeo, materials.accent);
    sightTube.position.set(bottleX + 0.044, centerY - 0.02, 0);
    overflowTier.add(bottle, bCap, sightTube);

    // Braided overflow line linking radiator filler neck to catch bottle top
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(coreW * 0.5 + 0.046, centerY + coreH * 0.5 + 0.036, 0),
      new THREE.Vector3(bottleX - 0.01, centerY + coreH * 0.5 + 0.025, 0.02),
      new THREE.Vector3(bottleX, centerY - 0.02 + bottleH * 0.5 + 0.016, 0),
    ]);
    const hoseGeo = buildBishopTubeGeometry(hoseCurve, 16, 8, () => 0.0065);
    disposables.push(hoseGeo);
    overflowTier.add(new THREE.Mesh(hoseGeo, hoseBraidedMat));

    root.add(coreTier, shroudTier, overflowTier);

    const applyExplode = (explodeM: number) => {
      shroudTier.position.z = explodeM * 0.85;
      overflowTier.position.x = explodeM * 0.65;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Aluminum Racing Radiator & Dual Spinning Shroud Fans
  const coreW = params.coreWidth ?? 0.72;
  const coreH = params.coreHeight ?? 0.44;
  const rowDepth = params.rowThickness ?? 0.062;
  const bladeCount = Math.max(5, Math.min(12, Math.round(params.bladeCount ?? 9)));
  const fanR = Math.min(coreH * 0.43, (params.fanDiameter ?? 0.29) * 0.5);
  const centerY = coreH * 0.5 + 0.04;

  const fanMat = new THREE.MeshStandardMaterial({ color: 0x1d2129, roughness: 0.52, metalness: 0.16 });
  disposables.push(fanMat);

  const coreGeo = new THREE.BoxGeometry(coreW + 0.1, coreH + 0.04, rowDepth);
  const hubGeo = new THREE.CylinderGeometry(fanR * 0.26, fanR * 0.26, 0.028, 16);
  hubGeo.rotateX(Math.PI / 2);
  const bladeGeo = new THREE.BoxGeometry(fanR * 0.72, fanR * 0.2, 0.005);
  disposables.push(coreGeo, hubGeo, bladeGeo);

  const core = new THREE.Mesh(coreGeo, primaryMat);
  core.position.y = centerY;
  root.add(core);

  const makeFan = (name: string, x: number) => {
    const gFan = new THREE.Group();
    gFan.name = name;
    gFan.position.set(x, centerY, -(rowDepth * 0.5 + 0.032 + recipe.constructionTiers.explodeM * 0.85));
    gFan.add(new THREE.Mesh(hubGeo, fanMat));
    for (let i = 0; i < bladeCount; i++) {
      const a = (i / bladeCount) * Math.PI * 2;
      const b = new THREE.Mesh(bladeGeo, fanMat);
      b.position.set(Math.cos(a) * fanR * 0.56, Math.sin(a) * fanR * 0.56, 0);
      b.rotation.set(0.3, 0, a + 0.18);
      gFan.add(b);
    }
    root.add(gFan);
    return gFan;
  };

  const fanLeft = makeFan('fan_spin_left', -coreW * 0.25);
  const fanRight = makeFan('fan_spin_right', coreW * 0.25);
  const update = (dt: number, _elapsed: number) => {
    fanLeft.rotation.z -= dt * 14.0;
    fanRight.rotation.z -= dt * 14.0;
  };`,
};
