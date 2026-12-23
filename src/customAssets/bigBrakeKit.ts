import * as THREE from 'three';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

const CALIPER_FINISH_HEX = [0xd42228, 0xd89d2c, 0xb8c2d0, 0x97df2a];

export const BIG_BRAKE_KIT_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'big_brake_kit',
  shortLabel: 'Big-Brake Kit',
  name: 'Big-Brake Rotor & Multi-Piston Caliper Kit',
  category: 'Steering, Brakes & Drivetrain',
  description:
    'Cross-drilled and slotted ventilated brake rotor on an anodized CNC aluminum hat (in a dedicated rotor_spin sub-group) paired with a static 4- or 6-piston monoblock billet caliper (caliper_mount) with exposed pad pins, crossover hardline, and brass bleeders.',
  sliders: [
    {
      key: 'pistonCount',
      label: 'Caliper Pistons',
      min: 4,
      max: 8,
      step: 2,
      options: [
        { value: 4, label: '4-Pot' },
        { value: 6, label: '6-Pot' },
        { value: 8, label: '8-Pot' },
      ],
    },
    {
      key: 'slotPattern',
      label: 'Rotor Face',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Slotted' },
        { value: 1, label: 'Drilled' },
        { value: 2, label: 'Both' },
        { value: 3, label: 'J-Hook' },
      ],
    },
    {
      key: 'caliperFinish',
      label: 'Caliper Finish',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'GT Red' },
        { value: 1, label: 'Gold' },
        { value: 2, label: 'Raw CNC' },
        { value: 3, label: 'Acid' },
      ],
    },
    {
      key: 'rotorMaterial',
      label: 'Disc Compound',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Cast Iron' },
        { value: 1, label: 'Carbon-Ceramic' },
      ],
    },
    { key: 'rotorDiameter', label: 'Rotor Diameter', min: 0.28, max: 0.42, step: 0.01, unit: 'm' },
    { key: 'rotorThickness', label: 'Disc Thickness', min: 0.024, max: 0.04, step: 0.002, unit: 'm' },
  ],
  presets: [
    {
      id: 'brake_6pot_red',
      label: '6-Piston GT Red',
      recipe: {
        version: '1.0.0',
        name: '380mm 6-Piston Slotted & Drilled Big Brake Kit',
        seed: 6380,
        family: 'custom_asset',
        customAssetId: 'big_brake_kit',
        presetId: 'brake_6pot_red',
        geometryParams: {
          rotorDiameter: 0.38,
          pistonCount: 6,
          slotPattern: 2,
          caliperFinish: 0,
          rotorThickness: 0.034,
          hatOffset: 0.052,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.008, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#a2abb8',
          accentColor: '#d42228',
          roughness: 0.24,
          metalness: 0.92,
          clearcoat: 0.48,
          normalStrength: 0.55,
          wear: 0.14,
          emissiveIntensity: 0.04,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.006, autoGround: true },
        physicsParams: { massKg: 14.2, friction: 0.62, restitution: 0.16, windStrength: 0, damping: 0.25 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 680, resonance: 0.88, decaySec: 0.62 },
        vrmAnchors: [
          { id: 'caliper_top', role: 'hand_grip_r', position: [0.16, 0.24, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'brake_4pot_baja',
      label: '4-Piston Baja Slotted',
      recipe: {
        version: '1.0.0',
        name: '330mm 4-Piston Off-Road Slotted Brake Kit',
        seed: 4330,
        family: 'custom_asset',
        customAssetId: 'big_brake_kit',
        presetId: 'brake_4pot_baja',
        geometryParams: {
          rotorDiameter: 0.33,
          pistonCount: 4,
          slotPattern: 0,
          caliperFinish: 2,
          rotorThickness: 0.03,
          hatOffset: 0.046,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.008, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#b5bfcc',
          accentColor: '#e59a38',
          roughness: 0.26,
          metalness: 0.9,
          clearcoat: 0.3,
          normalStrength: 0.62,
          wear: 0.24,
          emissiveIntensity: 0.04,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.006, autoGround: true },
        physicsParams: { massKg: 11.4, friction: 0.6, restitution: 0.18, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 720, resonance: 0.84, decaySec: 0.56 },
        vrmAnchors: [
          { id: 'caliper_top', role: 'hand_grip_r', position: [0.14, 0.22, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'brake_6pot_gold',
      label: '6-Piston Gold Endurance',
      recipe: {
        version: '1.0.0',
        name: '400mm 6-Piston Anodized Gold Endurance Kit',
        seed: 6400,
        family: 'custom_asset',
        customAssetId: 'big_brake_kit',
        presetId: 'brake_6pot_gold',
        geometryParams: {
          rotorDiameter: 0.4,
          pistonCount: 6,
          slotPattern: 1,
          caliperFinish: 1,
          rotorThickness: 0.036,
          hatOffset: 0.056,
        },
        constructionTiers: { explodeM: 0.08, wallThicknessM: 0.009, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#bcc5d4',
          accentColor: '#d89d2c',
          roughness: 0.18,
          metalness: 0.95,
          clearcoat: 0.68,
          normalStrength: 0.5,
          wear: 0.12,
          emissiveIntensity: 0.05,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.006, autoGround: true },
        physicsParams: { massKg: 16.0, friction: 0.64, restitution: 0.16, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 610, resonance: 0.9, decaySec: 0.68 },
        vrmAnchors: [
          { id: 'caliper_top', role: 'hand_grip_r', position: [0.18, 0.26, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'brake_8pot_ccb',
      label: '8-Pot Carbon-Ceramic',
      recipe: {
        version: '1.0.0',
        name: '410mm 8-Piston Carbon-Ceramic Hypercar Brake Kit',
        seed: 8410,
        family: 'custom_asset',
        customAssetId: 'big_brake_kit',
        presetId: 'brake_8pot_ccb',
        geometryParams: {
          rotorDiameter: 0.41,
          pistonCount: 8,
          slotPattern: 3,
          caliperFinish: 3,
          rotorMaterial: 1,
          rotorThickness: 0.038,
          hatOffset: 0.056,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.009, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#2c313b',
          accentColor: '#d89d2c',
          roughness: 0.34,
          metalness: 0.48,
          clearcoat: 0.52,
          normalStrength: 0.65,
          wear: 0.08,
          emissiveIntensity: 0.04,
          patternScale: 3.6,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.006, autoGround: true },
        physicsParams: { massKg: 9.8, friction: 0.72, restitution: 0.14, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 840, resonance: 0.76, decaySec: 0.48 },
        vrmAnchors: [
          { id: 'caliper_top', role: 'hand_grip_r', position: [0.19, 0.27, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_BigBrakeKit_Asset';

    const g = recipe.geometryParams;
    const rotorDia = THREE.MathUtils.clamp(g.rotorDiameter ?? 0.38, 0.26, 0.44);
    const rawPistons = Math.round(g.pistonCount ?? 6);
    const pistonCount = rawPistons >= 8 ? 8 : rawPistons >= 6 ? 6 : 4;
    const slotPattern = Math.max(0, Math.min(3, Math.round(g.slotPattern ?? 2)));
    const finishIdx = Math.max(0, Math.min(3, Math.round(g.caliperFinish ?? 0)));
    const isCarbonCeramic = Math.round(g.rotorMaterial ?? 0) === 1;
    const rotorThick = THREE.MathUtils.clamp(g.rotorThickness ?? 0.034, 0.022, 0.044);
    const hatDepth = THREE.MathUtils.clamp(g.hatOffset ?? 0.052, 0.028, 0.08);

    const rotorR = rotorDia * 0.5;
    const hatR = rotorR * 0.55;
    const hubY = rotorR + 0.02;

    const disposables: Array<{ dispose: () => void }> = [];

    const ironDiscMat = isCarbonCeramic
      ? new THREE.MeshStandardMaterial({ color: 0x383d47, roughness: 0.42, metalness: 0.38 })
      : new THREE.MeshStandardMaterial({ color: 0xb7c0cc, roughness: 0.26, metalness: 0.92 });
    const hatAnodizedMat = new THREE.MeshStandardMaterial({ color: 0x222732, roughness: 0.34, metalness: 0.86 });
    const caliperMat = new THREE.MeshPhysicalMaterial({
      color: CALIPER_FINISH_HEX[finishIdx],
      roughness: finishIdx === 2 ? 0.26 : 0.2,
      metalness: finishIdx === 2 ? 0.94 : 0.72,
      clearcoat: finishIdx === 2 ? 0.25 : 0.85,
      clearcoatRoughness: 0.14,
    });
    const holeDarkMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.85, metalness: 0.2 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xdfb143, roughness: 0.28, metalness: 0.92 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.12, metalness: 0.98 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.82, metalness: 0.18 });
    disposables.push(ironDiscMat, hatAnodizedMat, caliperMat, holeDarkMat, brassMat, chromeMat, padMat);

    const centerWrap = new THREE.Group();
    centerWrap.position.y = hubY;
    root.add(centerWrap);

    // =========================================================================
    // SUB-GROUP 1: ROTATING VENTILATED BRAKE DISC + CNC HAT (`rotor_spin`)
    // =========================================================================
    const rotorSpin = new THREE.Group();
    rotorSpin.name = 'rotor_spin';

    const makeAnnulusGeo = (rOut: number, rIn: number, depth: number) => {
      const sh = new THREE.Shape();
      sh.absarc(0, 0, rOut, 0, Math.PI * 2, false);
      const hl = new THREE.Path();
      hl.absarc(0, 0, rIn, 0, Math.PI * 2, true);
      sh.holes.push(hl);
      const geo = new THREE.ExtrudeGeometry(sh, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.001,
        bevelSize: 0.001,
        bevelSegments: 1,
        curveSegments: isSoftwareGl ? 28 : 40,
      });
      geo.translate(0, 0, -depth * 0.5);
      geo.computeVertexNormals();
      disposables.push(geo);
      return geo;
    };

    // Split ventilated cheeks (front + rear friction rings separated by internal cooling vanes)
    const cheekThick = rotorThick * 0.34;
    const cheekGeo = makeAnnulusGeo(rotorR, hatR + 0.006, cheekThick);
    const frontCheek = new THREE.Mesh(cheekGeo, ironDiscMat);
    const rearCheek = new THREE.Mesh(cheekGeo, ironDiscMat);
    frontCheek.position.z = rotorThick * 0.5 - cheekThick * 0.5;
    rearCheek.position.z = -(rotorThick * 0.5 - cheekThick * 0.5);
    frontCheek.castShadow = true;
    rearCheek.castShadow = true;
    rotorSpin.add(frontCheek, rearCheek);

    // 32 Curved internal cooling vanes between front & rear disc cheeks (InstancedMesh)
    const vaneCount = 32;
    const vaneLen = (rotorR - hatR) * 0.86;
    const vaneGeo = new THREE.BoxGeometry(vaneLen, 0.005, rotorThick * 0.44);
    disposables.push(vaneGeo);
    const vaneInst = new THREE.InstancedMesh(vaneGeo, holeDarkMat, vaneCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < vaneCount; i++) {
      const a = (i / vaneCount) * Math.PI * 2;
      const rMid = (rotorR + hatR) * 0.5;
      dummy.position.set(Math.cos(a) * rMid, Math.sin(a) * rMid, 0);
      dummy.rotation.set(0, 0, a + 0.24);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      vaneInst.setMatrixAt(i, dummy.matrix);
    }
    vaneInst.instanceMatrix.needsUpdate = true;
    rotorSpin.add(vaneInst);

    // Slotted, Cross-Drilled, or Staggered J-Hook Friction Surface Features
    if (slotPattern === 0 || slotPattern === 2 || slotPattern === 3) {
      const isJHook = slotPattern === 3;
      const slotCount = isJHook ? 24 : 12;
      const slotGeo = new THREE.BoxGeometry(
        (rotorR - hatR) * (isJHook ? 0.42 : 0.78),
        0.0038,
        rotorThick + 0.003,
      );
      disposables.push(slotGeo);
      const slotInst = new THREE.InstancedMesh(slotGeo, holeDarkMat, slotCount);
      for (let i = 0; i < slotCount; i++) {
        const a = (i / slotCount) * Math.PI * 2;
        const rFrac = isJHook ? (i % 2 === 0 ? 0.36 : 0.72) : 0.54;
        const rMid = hatR + (rotorR - hatR) * rFrac;
        dummy.position.set(Math.cos(a) * rMid, Math.sin(a) * rMid, 0);
        dummy.rotation.set(0, 0, a + (isJHook ? 0.62 : 0.35));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        slotInst.setMatrixAt(i, dummy.matrix);
      }
      slotInst.instanceMatrix.needsUpdate = true;
      rotorSpin.add(slotInst);
    }

    if (slotPattern === 1 || slotPattern === 2) {
      const drillGroups = 12;
      const drillPerGroup = 3;
      const drillGeo = new THREE.CylinderGeometry(0.0034, 0.0034, rotorThick + 0.0035, 8);
      drillGeo.rotateX(Math.PI / 2);
      disposables.push(drillGeo);
      const drillInst = new THREE.InstancedMesh(drillGeo, holeDarkMat, drillGroups * drillPerGroup);
      let idx = 0;
      for (let gIdx = 0; gIdx < drillGroups; gIdx++) {
        const baseA = ((gIdx + 0.5) / drillGroups) * Math.PI * 2;
        for (let k = 0; k < drillPerGroup; k++) {
          const frac = 0.26 + k * 0.26;
          const r = hatR + (rotorR - hatR) * frac;
          const a = baseA + k * 0.085;
          dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          drillInst.setMatrixAt(idx++, dummy.matrix);
        }
      }
      drillInst.instanceMatrix.needsUpdate = true;
      rotorSpin.add(drillInst);
    }

    // Two-piece Anodized CNC Aluminum Rotor Hat + 10 Floating Bobbins
    const hatGroup = new THREE.Group();
    hatGroup.name = 'rotor_hat';
    const hatPts: THREE.Vector2[] = [
      new THREE.Vector2(hatR * 0.36, 0),
      new THREE.Vector2(hatR + 0.01, 0),
      new THREE.Vector2(hatR + 0.01, 0.012),
      new THREE.Vector2(hatR * 0.82, 0.016),
      new THREE.Vector2(hatR * 0.78, hatDepth),
      new THREE.Vector2(hatR * 0.36, hatDepth),
      new THREE.Vector2(hatR * 0.36, hatDepth - 0.012),
      new THREE.Vector2(hatR * 0.68, hatDepth - 0.012),
      new THREE.Vector2(hatR * 0.72, 0.012),
      new THREE.Vector2(hatR * 0.36, 0.012),
    ];
    const hatGeo = new THREE.LatheGeometry(hatPts, isSoftwareGl ? 24 : 36);
    hatGeo.rotateX(Math.PI / 2);
    hatGeo.computeVertexNormals();
    disposables.push(hatGeo);
    const hatMesh = new THREE.Mesh(hatGeo, hatAnodizedMat);
    hatMesh.position.z = -0.006;
    hatMesh.castShadow = true;
    hatGroup.add(hatMesh);

    const bobbinCount = 10;
    const bobbinGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 10);
    bobbinGeo.rotateX(Math.PI / 2);
    disposables.push(bobbinGeo);
    const bobbinInst = new THREE.InstancedMesh(bobbinGeo, materials.accent, bobbinCount);
    for (let i = 0; i < bobbinCount; i++) {
      const a = (i / bobbinCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * (hatR + 0.004), Math.sin(a) * (hatR + 0.004), 0.004);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bobbinInst.setMatrixAt(i, dummy.matrix);
    }
    bobbinInst.instanceMatrix.needsUpdate = true;
    hatGroup.add(bobbinInst);
    rotorSpin.add(hatGroup);

    // =========================================================================
    // SUB-GROUP 2: STATIC MULTI-PISTON MONOBLOCK CALIPER (`caliper_mount`)
    // =========================================================================
    const caliperMount = new THREE.Group();
    caliperMount.name = 'caliper_mount';

    const spanAng = pistonCount === 8 ? 1.14 : pistonCount === 6 ? 0.96 : 0.72;
    const calInnerR = hatR + 0.018;
    const calOuterR = rotorR + 0.028;

    const calShape = new THREE.Shape();
    const arcSegs = 16;
    for (let i = 0; i <= arcSegs; i++) {
      const a = -spanAng * 0.5 + (i / arcSegs) * spanAng;
      const x = Math.cos(a) * calOuterR;
      const y = Math.sin(a) * calOuterR;
      if (i === 0) calShape.moveTo(x, y);
      else calShape.lineTo(x, y);
    }
    for (let i = arcSegs; i >= 0; i--) {
      const a = -spanAng * 0.5 + (i / arcSegs) * spanAng;
      calShape.lineTo(Math.cos(a) * calInnerR, Math.sin(a) * calInnerR);
    }
    calShape.closePath();

    const sideThick = 0.036;
    const calHalfGeo = new THREE.ExtrudeGeometry(calShape, {
      depth: sideThick,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    calHalfGeo.translate(0, 0, -sideThick * 0.5);
    calHalfGeo.computeVertexNormals();
    disposables.push(calHalfGeo);

    const sideOffsetZ = rotorThick * 0.5 + sideThick * 0.5 + 0.01;
    const outerHalf = new THREE.Mesh(calHalfGeo, caliperMat);
    outerHalf.position.z = sideOffsetZ;
    outerHalf.castShadow = true;
    const innerHalf = new THREE.Mesh(calHalfGeo, caliperMat);
    innerHalf.position.z = -sideOffsetZ;
    innerHalf.castShadow = true;
    caliperMount.add(outerHalf, innerHalf);

    // Sculpted Monoblock Bridges spanning over the outer rotor edge + Ceramic Pads
    const bridgeZSpan = sideOffsetZ * 2 + sideThick * 0.6;
    const bridgeGeo = new THREE.BoxGeometry(0.028, 0.036, bridgeZSpan);
    const padGeo = new THREE.BoxGeometry(calOuterR - calInnerR - 0.018, (calOuterR * spanAng) * 0.82, 0.012);
    const pistonGeo = new THREE.CylinderGeometry(0.0155, 0.0155, 0.022, 16);
    pistonGeo.rotateX(Math.PI / 2);
    const pinGeo = new THREE.CylinderGeometry(0.0042, 0.0042, bridgeZSpan + 0.016, 10);
    pinGeo.rotateX(Math.PI / 2);
    const bleederGeo = new THREE.CylinderGeometry(0.0045, 0.0055, 0.022, 6);
    disposables.push(bridgeGeo, padGeo, pistonGeo, pinGeo, bleederGeo);

    for (const a of [-spanAng * 0.42, 0, spanAng * 0.42]) {
      const br = new THREE.Mesh(bridgeGeo, caliperMat);
      br.position.set(Math.cos(a) * (calOuterR - 0.008), Math.sin(a) * (calOuterR - 0.008), 0);
      br.rotation.z = a;
      br.castShadow = true;
      caliperMount.add(br);
    }

    // Exposed ceramic brake pads seated inside caliper window
    for (const sz of [-1, 1]) {
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set((calOuterR + calInnerR) * 0.5 - 0.004, 0, sz * (rotorThick * 0.5 + 0.006));
      caliperMount.add(pad);
    }

    // 4, 6, or 8 Machined Stainless Pistons (2, 3, or 4 per side, instanced)
    const perSide = pistonCount / 2;
    const pistonInst = new THREE.InstancedMesh(pistonGeo, chromeMat, pistonCount);
    let pIdx = 0;
    for (const sz of [-1, 1]) {
      for (let i = 0; i < perSide; i++) {
        const frac = perSide === 2 ? (i === 0 ? -0.26 : 0.26) : ((i / (perSide - 1)) - 0.5) * 0.66;
        const a = frac * spanAng;
        const rP = (calOuterR + calInnerR) * 0.5;
        dummy.position.set(Math.cos(a) * rP, Math.sin(a) * rP, sz * (sideOffsetZ + sideThick * 0.25));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pistonInst.setMatrixAt(pIdx++, dummy.matrix);
      }
    }
    pistonInst.instanceMatrix.needsUpdate = true;
    caliperMount.add(pistonInst);

    // Exposed titanium pad retaining pins across caliper inspection window
    for (const a of [-spanAng * 0.22, spanAng * 0.22]) {
      const pin = new THREE.Mesh(pinGeo, chromeMat);
      pin.position.set(Math.cos(a) * (calOuterR - 0.015), Math.sin(a) * (calOuterR - 0.015), 0);
      caliperMount.add(pin);
    }

    // Stainless crossover fluid hardline curving around lower caliper heel (Bishop tube)
    const lowerA = -spanAng * 0.48;
    const crossCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(lowerA) * (calInnerR + 0.02), Math.sin(lowerA) * (calInnerR + 0.02), sideOffsetZ),
      new THREE.Vector3(Math.cos(lowerA - 0.14) * (calOuterR + 0.014), Math.sin(lowerA - 0.14) * (calOuterR + 0.014), sideOffsetZ * 0.6),
      new THREE.Vector3(Math.cos(lowerA - 0.14) * (calOuterR + 0.014), Math.sin(lowerA - 0.14) * (calOuterR + 0.014), -sideOffsetZ * 0.6),
      new THREE.Vector3(Math.cos(lowerA) * (calInnerR + 0.02), Math.sin(lowerA) * (calInnerR + 0.02), -sideOffsetZ),
    ]);
    const crossGeo = buildBishopTubeGeometry(crossCurve, 18, 8, () => 0.0042);
    disposables.push(crossGeo);
    const crossLine = new THREE.Mesh(crossGeo, chromeMat);
    caliperMount.add(crossLine);

    // Dual brass bleeder nipples atop upper caliper shoulders
    const topA = spanAng * 0.46;
    for (const sz of [-1, 1]) {
      const bleeder = new THREE.Mesh(bleederGeo, brassMat);
      bleeder.position.set(Math.cos(topA) * (calOuterR + 0.008), Math.sin(topA) * (calOuterR + 0.008), sz * sideOffsetZ);
      bleeder.rotation.z = topA - Math.PI * 0.5;
      caliperMount.add(bleeder);
    }

    centerWrap.add(rotorSpin, caliperMount);

    const applyExplode = (explodeM: number) => {
      hatGroup.position.z = explodeM * 0.75;
      caliperMount.position.x = explodeM * 0.95;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Big-Brake Rotor (rotor_spin) & Multi-Piston Caliper (caliper_mount)
  const rotorR = (params.rotorDiameter ?? 0.38) * 0.5;
  const hatR = rotorR * 0.55;
  const rotorThick = params.rotorThickness ?? 0.034;
  const pistonCount = Math.round(params.pistonCount ?? 6) >= 6 ? 6 : 4;
  const hubY = rotorR + 0.02;

  const ironMat = new THREE.MeshStandardMaterial({ color: 0xb7c0cc, roughness: 0.26, metalness: 0.92 });
  const calMat = new THREE.MeshPhysicalMaterial({ color: 0xd42228, roughness: 0.2, metalness: 0.72, clearcoat: 0.85 });
  disposables.push(ironMat, calMat);

  const rotorSpin = new THREE.Group();
  rotorSpin.name = 'rotor_spin';
  rotorSpin.position.y = hubY;
  const discGeo = new THREE.CylinderGeometry(rotorR, rotorR, rotorThick, 40);
  discGeo.rotateX(Math.PI / 2);
  const hatGeo = new THREE.CylinderGeometry(hatR, hatR * 0.85, params.hatOffset ?? 0.052, 28);
  hatGeo.rotateX(Math.PI / 2);
  disposables.push(discGeo, hatGeo);
  rotorSpin.add(new THREE.Mesh(discGeo, ironMat));
  const hat = new THREE.Mesh(hatGeo, secondaryMat);
  hat.position.z = (params.hatOffset ?? 0.052) * 0.45;
  rotorSpin.add(hat);

  const caliperMount = new THREE.Group();
  caliperMount.name = 'caliper_mount';
  caliperMount.position.set(rotorR * 0.78 + recipe.constructionTiers.explodeM * 0.9, hubY, 0);
  const calGeo = new THREE.BoxGeometry(rotorR * 0.55, pistonCount === 6 ? rotorR * 1.05 : rotorR * 0.78, rotorThick + 0.085);
  disposables.push(calGeo);
  caliperMount.add(new THREE.Mesh(calGeo, calMat));

  root.add(rotorSpin, caliperMount);
  const update = (dt: number, _elapsed: number) => {
    rotorSpin.rotation.z -= dt * 1.5;
  };`,
};
