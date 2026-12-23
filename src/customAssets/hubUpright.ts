import * as THREE from 'three';
import { alignObjectBetweenPoints } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

export const HUB_UPRIGHT_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'hub_upright',
  shortLabel: 'Hub & Upright',
  name: 'Steering Knuckle, Hub & Sealed Bearing',
  category: 'Chassis & Corners',
  description:
    'CNC billet steering knuckle/upright with true bearing housing bore, KPI ball-joint bosses, Ackermann steering arm, sealed angular-contact ball bearing (visible inner/outer races & steel balls), splined hub flange, press-in lug studs, and hex lug nuts.',
  sliders: [
    {
      key: 'hubLockStyle',
      label: 'Hub Lock Style',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Open' },
        { value: 1, label: '4x4 Lock' },
        { value: 2, label: 'Center-Lock' },
      ],
    },
    { key: 'hubDiameter', label: 'Hub Flange Dia', min: 0.12, max: 0.22, step: 0.005, unit: 'm' },
    { key: 'boltCircle', label: 'Bolt Pattern (PCD)', min: 0.095, max: 0.165, step: 0.005, unit: 'm' },
    { key: 'lugCount', label: 'Lug Studs', min: 4, max: 8, step: 1 },
    { key: 'bearingBore', label: 'Bearing Bore Dia', min: 0.036, max: 0.072, step: 0.002, unit: 'm' },
    { key: 'kingpinAngle', label: 'KPI Steer Axis', min: 4, max: 16, step: 1, unit: '°' },
    { key: 'steerArmLen', label: 'Tie-Rod Steer Arm', min: 0.09, max: 0.2, step: 0.005, unit: 'm' },
    { key: 'steerAngle', label: 'Live Steer Angle', min: -38, max: 38, step: 2, unit: '°' },
  ],
  presets: [
    {
      id: 'upright_baja_6lug',
      label: 'Baja Billet 6-Lug',
      recipe: {
        version: '1.0.0',
        name: 'Baja Billet Knuckle & 6-Lug Hub',
        seed: 6104,
        family: 'custom_asset',
        customAssetId: 'hub_upright',
        presetId: 'upright_baja_6lug',
        geometryParams: {
          hubDiameter: 0.175,
          boltCircle: 0.139,
          lugCount: 6,
          bearingBore: 0.052,
          kingpinAngle: 10,
          steerArmLen: 0.15,
          spindleOffset: 0.09,
          steerAngle: 0,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.024, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#a2abb8',
          accentColor: '#e59a38',
          roughness: 0.22,
          metalness: 0.92,
          clearcoat: 0.35,
          normalStrength: 0.65,
          wear: 0.18,
          emissiveIntensity: 0.08,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.006, autoGround: true },
        physicsParams: { massKg: 11.4, friction: 0.58, restitution: 0.2, windStrength: 0, damping: 0.25 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 560, resonance: 0.78, decaySec: 0.52 },
        vrmAnchors: [
          { id: 'grip_top', role: 'hand_grip_r', position: [0, 0.34, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'upright_gt_5lug',
      label: 'GT Track 5-Lug',
      recipe: {
        version: '1.0.0',
        name: 'GT Forged 5-Lug Racing Upright',
        seed: 5114,
        family: 'custom_asset',
        customAssetId: 'hub_upright',
        presetId: 'upright_gt_5lug',
        geometryParams: {
          hubDiameter: 0.15,
          boltCircle: 0.114,
          lugCount: 5,
          bearingBore: 0.046,
          kingpinAngle: 13,
          steerArmLen: 0.125,
          spindleOffset: 0.075,
          steerAngle: 18,
        },
        constructionTiers: { explodeM: 0.08, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#cad2de',
          accentColor: '#d93838',
          roughness: 0.16,
          metalness: 0.96,
          clearcoat: 0.7,
          normalStrength: 0.5,
          wear: 0.12,
          emissiveIntensity: 0.05,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.005, autoGround: true },
        physicsParams: { massKg: 7.8, friction: 0.54, restitution: 0.24, windStrength: 0, damping: 0.22 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 680, resonance: 0.85, decaySec: 0.6 },
        vrmAnchors: [
          { id: 'grip_top', role: 'hand_grip_r', position: [0, 0.3, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'upright_hd_8lug',
      label: 'Heavy Duty 8-Lug',
      recipe: {
        version: '1.0.0',
        name: 'Heavy Duty 8-Lug Cast Spindle',
        seed: 8170,
        family: 'custom_asset',
        customAssetId: 'hub_upright',
        presetId: 'upright_hd_8lug',
        geometryParams: {
          hubDiameter: 0.21,
          boltCircle: 0.165,
          lugCount: 8,
          bearingBore: 0.068,
          kingpinAngle: 7,
          steerArmLen: 0.18,
          spindleOffset: 0.12,
          steerAngle: -12,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.032, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#3a404a',
          accentColor: '#e59a38',
          roughness: 0.42,
          metalness: 0.78,
          clearcoat: 0.25,
          normalStrength: 0.8,
          wear: 0.36,
          emissiveIntensity: 0.06,
          patternScale: 3.6,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.008, autoGround: true },
        physicsParams: { massKg: 21.5, friction: 0.64, restitution: 0.14, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 420, resonance: 0.68, decaySec: 0.45 },
        vrmAnchors: [
          { id: 'grip_top', role: 'hand_grip_r', position: [0, 0.38, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_HubUpright_Asset';

    const g = recipe.geometryParams;
    const hubDia = THREE.MathUtils.clamp(g.hubDiameter ?? 0.175, 0.11, 0.24);
    const pcd = Math.min(hubDia - 0.02, THREE.MathUtils.clamp(g.boltCircle ?? 0.139, 0.085, 0.18));
    const lugCount = Math.max(4, Math.min(8, Math.round(g.lugCount ?? 6)));
    const bearingBore = THREE.MathUtils.clamp(g.bearingBore ?? 0.052, 0.032, 0.078);
    const kpiRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.kingpinAngle ?? 10, 2, 18));
    const steerArmLen = THREE.MathUtils.clamp(g.steerArmLen ?? 0.15, 0.08, 0.22);
    const spindleOffset = THREE.MathUtils.clamp(g.spindleOffset ?? 0.09, 0.045, 0.15);
    const steerAngleRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.steerAngle ?? 0, -42, 42));

    const hubR = hubDia * 0.5;
    const pcdR = pcd * 0.5;
    const boreR = bearingBore * 0.5;
    const bearingOuterR = boreR + 0.026;
    const housingOuterR = bearingOuterR + 0.022;
    const uprightHalfH = Math.max(0.155, hubR * 1.65);

    const disposables: Array<{ dispose: () => void }> = [];

    // Dedicated bearing-steel, Viton dust-seal, and hardened chromoly stud materials
    const chromeSteelMat = new THREE.MeshStandardMaterial({
      color: 0xdce2ea,
      roughness: 0.12,
      metalness: 0.98,
    });
    const vitonSealMat = new THREE.MeshStandardMaterial({
      color: 0x20252e,
      roughness: 0.72,
      metalness: 0.08,
    });
    const studSteelMat = new THREE.MeshStandardMaterial({
      color: 0x626b78,
      roughness: 0.36,
      metalness: 0.88,
    });
    const brassCageMat = new THREE.MeshStandardMaterial({
      color: 0xd99b38,
      roughness: 0.32,
      metalness: 0.88,
    });
    disposables.push(chromeSteelMat, vitonSealMat, studSteelMat, brassCageMat);

    // Master steering pivot group (tilted along real Kingpin Inclination axis when steering)
    const steerPivot = new THREE.Group();
    steerPivot.name = 'SteeringAxisPivot';
    steerPivot.position.y = uprightHalfH + 0.04;
    steerPivot.rotation.y = steerAngleRad;
    root.add(steerPivot);

    // =========================================================================
    // TIER 0: CNC BILLET STEERING KNUCKLE / UPRIGHT + BALL-JOINT BOSSES + ARM
    // =========================================================================
    const knuckleTier = new THREE.Group();
    knuckleTier.name = 'Tier0_BilletSteeringKnuckle';

    // Upright main ring housing with true CW central bearing bore (shape.holes)
    const housingShape = new THREE.Shape();
    housingShape.absarc(0, 0, housingOuterR, 0, Math.PI * 2, false);
    const housingHole = new THREE.Path();
    housingHole.absarc(0, 0, bearingOuterR + 0.001, 0, Math.PI * 2, true);
    housingShape.holes.push(housingHole);

    const housingDepth = 0.056;
    const housingGeo = new THREE.ExtrudeGeometry(housingShape, {
      depth: housingDepth,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    housingGeo.translate(0, 0, -housingDepth * 0.5);
    housingGeo.computeVertexNormals();
    disposables.push(housingGeo);

    const housingMesh = new THREE.Mesh(housingGeo, materials.primary);
    housingMesh.name = 'Knuckle_BearingHousing';
    housingMesh.castShadow = true;
    housingMesh.receiveShadow = true;
    knuckleTier.add(housingMesh);

    // Upper & Lower KPI Ball-Joint Bosses + Sculpted Billet Structural Webs
    const upperBjPos = new THREE.Vector3(-Math.sin(kpiRad) * uprightHalfH, uprightHalfH, -0.015);
    const lowerBjPos = new THREE.Vector3(Math.sin(kpiRad) * uprightHalfH * 0.78, -uprightHalfH * 0.84, -0.015);

    const armTubeGeo = new THREE.CylinderGeometry(0.018, 0.024, 1, 14);
    const bossGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.036, 20);
    const pinGeo = new THREE.CylinderGeometry(0.012, 0.015, 0.068, 14);
    disposables.push(armTubeGeo, bossGeo, pinGeo);

    // Structural upright legs tying housing to upper/lower ball-joint bosses (twin ribs)
    for (const side of [-1, 1]) {
      const upStart = new THREE.Vector3(side * housingOuterR * 0.55, housingOuterR * 0.65, -0.006);
      const upRib = new THREE.Mesh(armTubeGeo, materials.primary);
      upRib.scale.y = Math.max(0.001, alignObjectBetweenPoints(upRib, upStart, upperBjPos));
      upRib.castShadow = true;
      knuckleTier.add(upRib);

      const loStart = new THREE.Vector3(side * housingOuterR * 0.55, -housingOuterR * 0.65, -0.006);
      const loRib = new THREE.Mesh(armTubeGeo, materials.primary);
      loRib.scale.y = Math.max(0.001, alignObjectBetweenPoints(loRib, loStart, lowerBjPos));
      loRib.castShadow = true;
      knuckleTier.add(loRib);
    }

    // Upper & lower ball-joint clevis housings + tapered steel studs
    for (const [label, pt, flip] of [
      ['UpperBallJoint', upperBjPos, 1],
      ['LowerBallJoint', lowerBjPos, -1],
    ] as const) {
      const boss = new THREE.Mesh(bossGeo, materials.primary);
      boss.name = `Knuckle_${label}Boss`;
      boss.position.copy(pt);
      boss.rotation.z = kpiRad;
      boss.castShadow = true;
      knuckleTier.add(boss);

      const stud = new THREE.Mesh(pinGeo, studSteelMat);
      stud.position.copy(pt).add(new THREE.Vector3(-Math.sin(kpiRad) * 0.018 * flip, 0.018 * flip, 0));
      stud.rotation.z = kpiRad;
      knuckleTier.add(stud);
    }

    // Brake caliper mounting ears (radial lug tabs with true CW bolt holes)
    const earShape = new THREE.Shape();
    earShape.moveTo(-0.02, -0.018);
    earShape.lineTo(0.042, -0.014);
    earShape.quadraticCurveTo(0.056, 0, 0.042, 0.014);
    earShape.lineTo(-0.02, 0.018);
    earShape.closePath();
    const earHole = new THREE.Path();
    earHole.absarc(0.036, 0, 0.0075, 0, Math.PI * 2, true);
    earShape.holes.push(earHole);

    const earGeo = new THREE.ExtrudeGeometry(earShape, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
    earGeo.translate(0, 0, -0.009);
    earGeo.computeVertexNormals();
    disposables.push(earGeo);

    for (const ang of [Math.PI * 0.72, Math.PI * 1.18]) {
      const ear = new THREE.Mesh(earGeo, materials.primary);
      ear.position.set(Math.cos(ang) * (housingOuterR - 0.006), Math.sin(ang) * (housingOuterR - 0.006), -0.01);
      ear.rotation.z = ang;
      ear.castShadow = true;
      knuckleTier.add(ear);
    }

    // Forged Ackermann Steering Arm projecting forward/outward with tapered tie-rod eye
    const steerTip = new THREE.Vector3(steerArmLen, -0.048, -0.045);
    const steerStart = new THREE.Vector3(housingOuterR * 0.75, -0.028, -0.012);
    const steerBeam = new THREE.Mesh(armTubeGeo, materials.primary);
    steerBeam.name = 'Knuckle_AckermannSteerArm';
    steerBeam.scale.y = Math.max(0.001, alignObjectBetweenPoints(steerBeam, steerStart, steerTip));
    steerBeam.castShadow = true;
    knuckleTier.add(steerBeam);

    const eyeShape = new THREE.Shape();
    eyeShape.absarc(0, 0, 0.024, 0, Math.PI * 2, false);
    const eyeHole = new THREE.Path();
    eyeHole.absarc(0, 0, 0.01, 0, Math.PI * 2, true);
    eyeShape.holes.push(eyeHole);
    const eyeGeo = new THREE.ExtrudeGeometry(eyeShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
    eyeGeo.rotateX(Math.PI / 2);
    eyeGeo.translate(0, 0.011, 0);
    eyeGeo.computeVertexNormals();
    disposables.push(eyeGeo);

    const tieRodEye = new THREE.Mesh(eyeGeo, materials.accent);
    tieRodEye.name = 'Knuckle_TieRodEye';
    tieRodEye.position.copy(steerTip);
    tieRodEye.castShadow = true;
    knuckleTier.add(tieRodEye);

    steerPivot.add(knuckleTier);

    // =========================================================================
    // TIER 1: SEALED ANGULAR-CONTACT WHEEL BEARING (RACES, STEEL BALLS & SEALS)
    // =========================================================================
    const bearingTier = new THREE.Group();
    bearingTier.name = 'Tier1_SealedWheelBearing';

    const makeRingGeo = (rOut: number, rIn: number, depth: number) => {
      const sh = new THREE.Shape();
      sh.absarc(0, 0, rOut, 0, Math.PI * 2, false);
      const hl = new THREE.Path();
      hl.absarc(0, 0, rIn, 0, Math.PI * 2, true);
      sh.holes.push(hl);
      const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1 });
      geo.translate(0, 0, -depth * 0.5);
      geo.computeVertexNormals();
      disposables.push(geo);
      return geo;
    };

    const bearingW = 0.044;
    const midR = (boreR + bearingOuterR) * 0.5;
    const outerRace = new THREE.Mesh(makeRingGeo(bearingOuterR, midR + 0.0055, bearingW), chromeSteelMat);
    const innerRace = new THREE.Mesh(makeRingGeo(midR - 0.0055, boreR, bearingW), chromeSteelMat);
    outerRace.name = 'Bearing_OuterRace';
    innerRace.name = 'Bearing_InnerRace';
    bearingTier.add(outerRace, innerRace);

    // 14 precision chrome steel bearing balls + brass retainer cage
    const ballCount = 14;
    const ballR = Math.max(0.0055, (bearingOuterR - boreR) * 0.24);
    const ballGeo = new THREE.SphereGeometry(ballR, isSoftwareGl ? 10 : 14, 10);
    const cageGeo = new THREE.TorusGeometry(midR, ballR * 0.42, 8, 28);
    disposables.push(ballGeo, cageGeo);

    const ballInst = new THREE.InstancedMesh(ballGeo, chromeSteelMat, ballCount);
    ballInst.name = 'Bearing_SteelBalls';
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ballCount; i++) {
      const a = (i / ballCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * midR, Math.sin(a) * midR, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ballInst.setMatrixAt(i, dummy.matrix);
    }
    ballInst.instanceMatrix.needsUpdate = true;
    bearingTier.add(ballInst);

    const cageMesh = new THREE.Mesh(cageGeo, brassCageMat);
    bearingTier.add(cageMesh);

    // Front & rear Viton dust seals (part slightly when exploded so steel balls show!)
    const sealGeo = makeRingGeo(bearingOuterR - 0.003, boreR + 0.003, 0.004);
    const frontSeal = new THREE.Mesh(sealGeo, vitonSealMat);
    const rearSeal = new THREE.Mesh(sealGeo, vitonSealMat);
    frontSeal.position.z = bearingW * 0.5 + 0.001;
    rearSeal.position.z = -(bearingW * 0.5 + 0.001);
    bearingTier.add(frontSeal, rearSeal);

    steerPivot.add(bearingTier);

    // =========================================================================
    // TIER 2: WHEEL HUB FLANGE, SPLINED SPINDLE, PRESS-IN LUG STUDS & LUG NUTS
    // =========================================================================
    const hubTier = new THREE.Group();
    hubTier.name = 'hub_flange_spin';
    const hubLockStyle = Math.max(0, Math.min(2, Math.round(g.hubLockStyle ?? 0)));

    // Forged hub flange + hubcentric pilot ring + inner bearing snout (LatheGeometry)
    const hubPts: THREE.Vector2[] = [
      new THREE.Vector2(boreR * 0.58, -0.022),
      new THREE.Vector2(boreR - 0.001, -0.022),
      new THREE.Vector2(boreR - 0.001, spindleOffset * 0.55),
      new THREE.Vector2(hubR, spindleOffset * 0.62),
      new THREE.Vector2(hubR, spindleOffset * 0.62 + 0.016),
      new THREE.Vector2(boreR + 0.014, spindleOffset * 0.62 + 0.016),
      new THREE.Vector2(boreR + 0.012, spindleOffset * 0.62 + 0.032),
      new THREE.Vector2(boreR * 0.58, spindleOffset * 0.62 + 0.032),
      new THREE.Vector2(boreR * 0.58, -0.022),
    ];
    const hubGeo = new THREE.LatheGeometry(hubPts, isSoftwareGl ? 32 : 48);
    hubGeo.rotateX(Math.PI / 2);
    hubGeo.computeVertexNormals();
    disposables.push(hubGeo);

    const hubMesh = new THREE.Mesh(hubGeo, materials.secondary);
    hubMesh.name = 'Hub_ForgedFlange';
    hubMesh.castShadow = true;
    hubMesh.receiveShadow = true;
    hubTier.add(hubMesh);

    // Splined axle stub + selectable hub locking nose (Open Castle Nut | 4x4 Manual Lockout Dial | GT Center-Lock Hex)
    const splineGeo = new THREE.CylinderGeometry(boreR * 0.52, boreR * 0.52, spindleOffset + 0.075, 16);
    splineGeo.rotateX(Math.PI / 2);
    const castleNutGeo = new THREE.CylinderGeometry(boreR * 0.68, boreR * 0.72, 0.022, 6);
    castleNutGeo.rotateX(Math.PI / 2);
    disposables.push(splineGeo, castleNutGeo);

    const splineMesh = new THREE.Mesh(splineGeo, studSteelMat);
    splineMesh.position.z = spindleOffset * 0.28;
    hubTier.add(splineMesh);

    if (hubLockStyle === 1) {
      // Heavy-duty 4x4 Manual Lockout Hub Canister + Turn Dial Bar
      const lockBodyGeo = new THREE.CylinderGeometry(boreR + 0.018, boreR + 0.02, 0.056, 20);
      lockBodyGeo.rotateX(Math.PI / 2);
      const dialBarGeo = new THREE.BoxGeometry(boreR * 1.45, 0.014, 0.018);
      disposables.push(lockBodyGeo, dialBarGeo);
      const lockBody = new THREE.Mesh(lockBodyGeo, vitonSealMat);
      lockBody.position.z = spindleOffset * 0.62 + 0.044;
      const dialBar = new THREE.Mesh(dialBarGeo, materials.accent);
      dialBar.position.z = spindleOffset * 0.62 + 0.076;
      dialBar.rotation.z = 0.35;
      hubTier.add(lockBody, dialBar);
    } else if (hubLockStyle === 2) {
      // Motorsport Center-Lock Tapered Cone + Massive Billet Single Hex Nut
      const clSpindleGeo = new THREE.CylinderGeometry(boreR * 0.92, boreR * 1.15, 0.048, 22);
      clSpindleGeo.rotateX(Math.PI / 2);
      const clHexGeo = new THREE.CylinderGeometry(boreR * 1.25, boreR * 1.32, 0.03, 6);
      clHexGeo.rotateX(Math.PI / 2);
      disposables.push(clSpindleGeo, clHexGeo);
      const clSpindle = new THREE.Mesh(clSpindleGeo, chromeSteelMat);
      clSpindle.position.z = spindleOffset * 0.62 + 0.04;
      const clHex = new THREE.Mesh(clHexGeo, materials.accent);
      clHex.position.z = spindleOffset * 0.62 + 0.068;
      hubTier.add(clSpindle, clHex);
    } else {
      const castleNut = new THREE.Mesh(castleNutGeo, materials.accent);
      castleNut.position.z = spindleOffset * 0.62 + 0.038;
      hubTier.add(castleNut);
    }

    // Press-in threaded lug studs + matching conical hex lug nuts
    const studLen = 0.056;
    const studGeo = new THREE.CylinderGeometry(0.0068, 0.0072, studLen, 10);
    studGeo.rotateX(Math.PI / 2);
    const nutGeo = new THREE.CylinderGeometry(0.0115, 0.0125, 0.024, 6);
    nutGeo.rotateX(Math.PI / 2);
    disposables.push(studGeo, nutGeo);

    const flangeFaceZ = spindleOffset * 0.62 + 0.016;
    const lugNutsGroup = new THREE.Group();
    lugNutsGroup.name = 'Hub_HexLugNuts';
    const studInst = new THREE.InstancedMesh(studGeo, studSteelMat, lugCount);
    studInst.name = 'Hub_PressInLugStuds';
    studInst.castShadow = true;
    const nutInst = new THREE.InstancedMesh(nutGeo, materials.accent, lugCount);
    nutInst.name = 'Hub_ConicalHexLugNuts';
    nutInst.castShadow = true;
    for (let i = 0; i < lugCount; i++) {
      const a = (i / lugCount) * Math.PI * 2;
      const lx = Math.cos(a) * pcdR;
      const ly = Math.sin(a) * pcdR;

      dummy.position.set(lx, ly, flangeFaceZ + studLen * 0.35);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      studInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, ly, flangeFaceZ + 0.028);
      dummy.updateMatrix();
      nutInst.setMatrixAt(i, dummy.matrix);
    }
    studInst.instanceMatrix.needsUpdate = true;
    nutInst.instanceMatrix.needsUpdate = true;
    hubTier.add(studInst);
    lugNutsGroup.add(nutInst);
    hubTier.add(lugNutsGroup);
    steerPivot.add(hubTier);

    const applyExplode = (explodeM: number) => {
      bearingTier.position.z = explodeM * 0.55;
      frontSeal.position.z = bearingW * 0.5 + 0.001 + explodeM * 0.28;
      rearSeal.position.z = -(bearingW * 0.5 + 0.001) - explodeM * 0.22;
      hubTier.position.z = explodeM * 1.25;
      lugNutsGroup.position.z = explodeM * 0.55;
    };
    applyExplode(recipe.constructionTiers.explodeM);

    const flangeWorldPos = new THREE.Vector3(0, 0, flangeFaceZ).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      steerAngleRad,
    );
    const flangeWorldAxis = new THREE.Vector3(0, 0, 1)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), steerAngleRad)
      .normalize();
    const partSockets = [
      {
        id: 'hub_wheel_flange',
        socketId: 'wheel_hub_lug_pattern',
        role: 'flange' as const,
        label: 'Wheel Mounting Flange',
        protocol: `${lugCount}-Lug Bolt Circle`,
        position: [
          Number(flangeWorldPos.x.toFixed(4)),
          Number((uprightHalfH + 0.04).toFixed(4)),
          Number(flangeWorldPos.z.toFixed(4)),
        ] as [number, number, number],
        axis: [
          Number(flangeWorldAxis.x.toFixed(4)),
          Number(flangeWorldAxis.y.toFixed(4)),
          Number(flangeWorldAxis.z.toFixed(4)),
        ] as [number, number, number],
        rotationEuler: [0, Number(steerAngleRad.toFixed(4)), 0] as [number, number, number],
        connectsToId: 'tire_wheel',
        interfaceSpec: {
          boltCount: lugCount,
          boltCircleM: Number(pcd.toFixed(4)),
          boreDiameterM: Number(bearingBore.toFixed(4)),
          outerDiameterM: Number(hubDia.toFixed(4)),
          clearanceM: 0.004,
        },
      },
      {
        id: 'knuckle_upper_ball_joint',
        socketId: 'knuckle_ball_joints',
        role: 'pivot' as const,
        label: 'Upper Ball-Joint Boss',
        protocol: 'Upper Control Arm Taper Stud',
        position: [0, Number((uprightHalfH + 0.04 + uprightHalfH * 0.72).toFixed(4)), 0] as [
          number,
          number,
          number,
        ],
        axis: [0, 1, 0] as [number, number, number],
        rotationEuler: [-Math.PI / 2, 0, 0] as [number, number, number],
        connectsToId: 'suspension_corner',
        interfaceSpec: { shaftDiameterM: 0.022, clearanceM: 0.002 },
      },
      {
        id: 'knuckle_lower_ball_joint',
        socketId: 'knuckle_ball_joints',
        role: 'pivot' as const,
        label: 'Lower Ball-Joint Boss',
        protocol: 'Lower Control Arm Taper Stud',
        position: [0, Number((uprightHalfH + 0.04 - uprightHalfH * 0.72).toFixed(4)), 0] as [
          number,
          number,
          number,
        ],
        axis: [0, -1, 0] as [number, number, number],
        rotationEuler: [Math.PI / 2, 0, 0] as [number, number, number],
        connectsToId: 'suspension_corner',
        interfaceSpec: { shaftDiameterM: 0.024, clearanceM: 0.002 },
      },
    ];

    return {
      root,
      partSockets,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        applyExplode(explodeM);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Steering Knuckle, Sealed Wheel Bearing & Forged Hub
  const hubDia = params.hubDiameter ?? 0.175;
  const pcd = Math.min(hubDia - 0.02, params.boltCircle ?? 0.139);
  const lugCount = Math.max(4, Math.min(8, Math.round(params.lugCount ?? 6)));
  const bearingBore = params.bearingBore ?? 0.052;
  const kpiRad = THREE.MathUtils.degToRad(params.kingpinAngle ?? 10);
  const steerArmLen = params.steerArmLen ?? 0.15;
  const spindleOffset = params.spindleOffset ?? 0.09;
  const steerAngleRad = THREE.MathUtils.degToRad(params.steerAngle ?? 0);

  const hubR = hubDia * 0.5;
  const pcdR = pcd * 0.5;
  const boreR = bearingBore * 0.5;
  const bearingOuterR = boreR + 0.026;
  const housingOuterR = bearingOuterR + 0.022;
  const uprightHalfH = Math.max(0.155, hubR * 1.65);

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.12, metalness: 0.98 });
  const studMat = new THREE.MeshStandardMaterial({ color: 0x626b78, roughness: 0.36, metalness: 0.88 });
  disposables.push(chromeMat, studMat);

  const steerPivot = new THREE.Group();
  steerPivot.position.y = uprightHalfH + 0.04;
  steerPivot.rotation.y = steerAngleRad;
  root.add(steerPivot);

  // Billet knuckle housing with true CW bearing bore
  const housingShape = new THREE.Shape();
  housingShape.absarc(0, 0, housingOuterR, 0, Math.PI * 2, false);
  const boreHole = new THREE.Path();
  boreHole.absarc(0, 0, bearingOuterR + 0.001, 0, Math.PI * 2, true);
  housingShape.holes.push(boreHole);
  const housingGeo = new THREE.ExtrudeGeometry(housingShape, { depth: 0.056, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
  housingGeo.translate(0, 0, -0.028);
  housingGeo.computeVertexNormals();
  disposables.push(housingGeo);
  steerPivot.add(new THREE.Mesh(housingGeo, primaryMat));

  // Upper/Lower KPI bosses + steering arm
  const armGeo = new THREE.CylinderGeometry(0.018, 0.022, 1, 14);
  const bossGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.036, 18);
  disposables.push(armGeo, bossGeo);
  const align = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
    const d = new THREE.Vector3().subVectors(b, a);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.set(1, Math.max(0.001, d.length()), 1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  const upBj = new THREE.Vector3(-Math.sin(kpiRad) * uprightHalfH, uprightHalfH, -0.015);
  const loBj = new THREE.Vector3(Math.sin(kpiRad) * uprightHalfH * 0.78, -uprightHalfH * 0.84, -0.015);
  const stTip = new THREE.Vector3(steerArmLen, -0.048, -0.045);
  for (const pt of [upBj, loBj, stTip]) {
    const rib = new THREE.Mesh(armGeo, primaryMat);
    align(rib, new THREE.Vector3(0, 0, -0.008), pt);
    const boss = new THREE.Mesh(bossGeo, pt === stTip ? accentMat : primaryMat);
    boss.position.copy(pt);
    steerPivot.add(rib, boss);
  }

  // Sealed bearing + forged wheel hub + lug studs
  const hubGeo = new THREE.CylinderGeometry(hubR, hubR, 0.018, 36);
  hubGeo.rotateX(Math.PI / 2);
  const studGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.055, 10);
  studGeo.rotateX(Math.PI / 2);
  const nutGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.022, 6);
  nutGeo.rotateX(Math.PI / 2);
  disposables.push(hubGeo, studGeo, nutGeo);

  const hubGroup = new THREE.Group();
  hubGroup.position.z = spindleOffset * 0.65 + recipe.constructionTiers.explodeM * 1.1;
  hubGroup.add(new THREE.Mesh(hubGeo, secondaryMat));
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const s = new THREE.Mesh(studGeo, studMat);
    s.position.set(Math.cos(a) * pcdR, Math.sin(a) * pcdR, 0.025);
    const n = new THREE.Mesh(nutGeo, accentMat);
    n.position.set(Math.cos(a) * pcdR, Math.sin(a) * pcdR, 0.036);
    hubGroup.add(s, n);
  }
  steerPivot.add(hubGroup);

  const update = (_dt: number, _elapsed: number) => {};`,
};
