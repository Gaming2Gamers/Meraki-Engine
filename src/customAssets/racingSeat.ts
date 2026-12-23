import * as THREE from 'three';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

const HARNESS_ACCENT_HEX = [0xd42228, 0xe5a238, 0x2474dc, 0x8cd92b];

export const RACING_SEAT_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'racing_seat',
  shortLabel: 'Bucket Seat & Harness',
  name: 'Racing Bucket Seat & 5-Point Harness',
  category: 'Cockpit & Armor',
  description:
    'Deep-bolstered composite FIA shell or tubular-frame off-road suspension seat with true shoulder harness pass-through grommets, slotted billet side-mount brackets, ribbed seat cushions, and a 5-point racing harness with circular cam-lock buckle release.',
  sliders: [
    { key: 'bolsterDepth', label: 'Bolster Depth', min: 0.08, max: 0.22, step: 0.01, unit: 'm' },
    { key: 'reclineAngle', label: 'Backrest Recline', min: 8, max: 32, step: 2, unit: '°' },
    { key: 'seatWidth', label: 'Seat Width', min: 0.44, max: 0.62, step: 0.02, unit: 'm' },
    {
      key: 'shellStyle',
      label: 'Shell Type',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'FIA Carbon' },
        { value: 1, label: 'Baja Tube' },
      ],
    },
    {
      key: 'headHalo',
      label: 'Head Restraint',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Standard' },
        { value: 1, label: 'FIA Halo' },
      ],
    },
    {
      key: 'accentHue',
      label: 'Harness Accent',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Red' },
        { value: 1, label: 'Gold' },
        { value: 2, label: 'Cobalt' },
        { value: 3, label: 'Lime' },
      ],
    },
    { key: 'cushionRibs', label: 'Cushion Rib Count', min: 4, max: 10, step: 1 },
  ],
  presets: [
    {
      id: 'seat_fia_carbon_red',
      label: 'Carbon FIA Bucket (Red)',
      recipe: {
        version: '1.0.0',
        name: 'Carbon FIA Racing Bucket Seat & 5-Point Harness',
        seed: 5101,
        family: 'custom_asset',
        customAssetId: 'racing_seat',
        presetId: 'seat_fia_carbon_red',
        geometryParams: {
          bolsterDepth: 0.16,
          reclineAngle: 18,
          seatWidth: 0.52,
          accentHue: 0,
          shellStyle: 0,
          cushionRibs: 7,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.012, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#22262e',
          accentColor: '#d42228',
          roughness: 0.32,
          metalness: 0.42,
          clearcoat: 0.72,
          normalStrength: 0.55,
          wear: 0.1,
          emissiveIntensity: 0.04,
          patternScale: 4.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 9.4, friction: 0.78, restitution: 0.12, windStrength: 0, damping: 0.35 },
        audioParams: { profile: 'soft_cloth', baseFreqHz: 240, resonance: 0.42, decaySec: 0.38 },
        vrmAnchors: [
          { id: 'driver_h_point', role: 'sit_bone', position: [0, 0.24, 0.04], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'seat_baja_tubular',
      label: 'Baja Tubular Suspension',
      recipe: {
        version: '1.0.0',
        name: 'Baja DOM Tubular Frame Off-Road Suspension Seat',
        seed: 5140,
        family: 'custom_asset',
        customAssetId: 'racing_seat',
        presetId: 'seat_baja_tubular',
        geometryParams: {
          bolsterDepth: 0.19,
          reclineAngle: 22,
          seatWidth: 0.56,
          accentHue: 1,
          shellStyle: 1,
          cushionRibs: 8,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.014, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'velvet_sheen',
          baseColor: '#252932',
          accentColor: '#e5a238',
          roughness: 0.84,
          metalness: 0.08,
          clearcoat: 0.05,
          normalStrength: 0.65,
          wear: 0.22,
          emissiveIntensity: 0.02,
          patternScale: 4.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 13.8, friction: 0.84, restitution: 0.14, windStrength: 0, damping: 0.4 },
        audioParams: { profile: 'soft_cloth', baseFreqHz: 210, resonance: 0.38, decaySec: 0.34 },
        vrmAnchors: [
          { id: 'driver_h_point', role: 'sit_bone', position: [0, 0.24, 0.05], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'seat_gt_cobalt',
      label: 'GT Endurance Cobalt',
      recipe: {
        version: '1.0.0',
        name: 'GT Endurance Alcantara Bucket & Cobalt Harness',
        seed: 5192,
        family: 'custom_asset',
        customAssetId: 'racing_seat',
        presetId: 'seat_gt_cobalt',
        geometryParams: {
          bolsterDepth: 0.14,
          reclineAngle: 14,
          seatWidth: 0.48,
          accentHue: 2,
          shellStyle: 0,
          cushionRibs: 6,
        },
        constructionTiers: { explodeM: 0.08, wallThicknessM: 0.012, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1d2129',
          accentColor: '#2474dc',
          roughness: 0.42,
          metalness: 0.36,
          clearcoat: 0.56,
          normalStrength: 0.5,
          wear: 0.08,
          emissiveIntensity: 0.04,
          patternScale: 3.8,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 8.6, friction: 0.8, restitution: 0.12, windStrength: 0, damping: 0.35 },
        audioParams: { profile: 'soft_cloth', baseFreqHz: 260, resonance: 0.44, decaySec: 0.36 },
        vrmAnchors: [
          { id: 'driver_h_point', role: 'sit_bone', position: [0, 0.23, 0.04], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'seat_fia_halo_gt3',
      label: 'FIA Halo GT3 Bucket',
      recipe: {
        version: '1.0.0',
        name: 'FIA 8862 Halo Containment Carbon GT3 Bucket Seat',
        seed: 5240,
        family: 'custom_asset',
        customAssetId: 'racing_seat',
        presetId: 'seat_fia_halo_gt3',
        geometryParams: {
          bolsterDepth: 0.17,
          reclineAngle: 16,
          seatWidth: 0.5,
          accentHue: 0,
          shellStyle: 0,
          headHalo: 1,
          cushionRibs: 7,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.012, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1a1e26',
          accentColor: '#d42228',
          roughness: 0.28,
          metalness: 0.48,
          clearcoat: 0.82,
          normalStrength: 0.58,
          wear: 0.06,
          emissiveIntensity: 0.04,
          patternScale: 4.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 10.2, friction: 0.8, restitution: 0.12, windStrength: 0, damping: 0.35 },
        audioParams: { profile: 'soft_cloth', baseFreqHz: 250, resonance: 0.44, decaySec: 0.38 },
        vrmAnchors: [
          { id: 'driver_h_point', role: 'sit_bone', position: [0, 0.24, 0.04], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_RacingSeat_Asset';

    const g = recipe.geometryParams;
    const bolsterD = THREE.MathUtils.clamp(g.bolsterDepth ?? 0.16, 0.07, 0.24);
    const reclineRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.reclineAngle ?? 18, 6, 36));
    const seatW = THREE.MathUtils.clamp(g.seatWidth ?? 0.52, 0.42, 0.66);
    const accentIdx = Math.max(0, Math.min(3, Math.round(g.accentHue ?? 0)));
    const isTubular = Math.round(g.shellStyle ?? 0) >= 1;
    const hasHeadHalo = Math.round(g.headHalo ?? 0) >= 1;
    const ribCount = Math.max(4, Math.min(10, Math.round(g.cushionRibs ?? 7)));

    const halfW = seatW * 0.5;
    const baseY = 0.12;
    const backH = 0.78;
    const panLen = 0.46;

    const disposables: Array<{ dispose: () => void }> = [];

    const alcantaraMat = new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.88, metalness: 0.04 });
    const accentStrapMat = new THREE.MeshStandardMaterial({ color: HARNESS_ACCENT_HEX[accentIdx], roughness: 0.72, metalness: 0.08 });
    const bracketMat = new THREE.MeshStandardMaterial({ color: 0x2d333d, roughness: 0.36, metalness: 0.86 });
    const billetMat = new THREE.MeshStandardMaterial({ color: 0xd6dde8, roughness: 0.18, metalness: 0.94 });
    disposables.push(alcantaraMat, accentStrapMat, bracketMat, billetMat);

    // =========================================================================
    // TIER 0: LASER-CUT BILLET SIDE-MOUNT BRACKETS WITH HEIGHT SLOTS (`shape.holes`)
    // =========================================================================
    const bracketsTier = new THREE.Group();
    bracketsTier.name = 'seat_side_brackets';

    const brkShape = new THREE.Shape();
    brkShape.moveTo(-0.22, 0);
    brkShape.lineTo(0.22, 0);
    brkShape.lineTo(0.18, 0.145);
    brkShape.lineTo(-0.19, 0.155);
    brkShape.closePath();

    // True CW height-adjustment bolt slots
    for (const sx of [-0.12, 0.11]) {
      const slot = new THREE.Path();
      slot.absarc(sx, 0.105, 0.012, 0, Math.PI * 2, true);
      brkShape.holes.push(slot);
      const slot2 = new THREE.Path();
      slot2.absarc(sx, 0.068, 0.012, 0, Math.PI * 2, true);
      brkShape.holes.push(slot2);
    }
    const brkGeo = new THREE.ExtrudeGeometry(brkShape, { depth: 0.008, bevelEnabled: false });
    brkGeo.translate(0, 0, -0.004);
    brkGeo.rotateY(Math.PI / 2);
    brkGeo.computeVertexNormals();
    const footGeo = new THREE.BoxGeometry(0.048, 0.008, 0.42);
    disposables.push(brkGeo, footGeo);

    for (const side of [-1, 1]) {
      const brk = new THREE.Mesh(brkGeo, bracketMat);
      brk.position.set(side * (halfW - 0.01), 0.006, 0.04);
      brk.castShadow = true;
      const foot = new THREE.Mesh(footGeo, bracketMat);
      foot.position.set(side * (halfW + 0.014), 0.004, 0.04);
      bracketsTier.add(brk, foot);
    }

    // Dual-locking tubular seat slider pull-bar under front of seat pan
    const sliderBarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-(halfW - 0.04), 0.032, 0.16),
      new THREE.Vector3(-(halfW - 0.05), 0.032, 0.32),
      new THREE.Vector3(halfW - 0.05, 0.032, 0.32),
      new THREE.Vector3(halfW - 0.04, 0.032, 0.16),
    ]);
    const sliderBarGeo = buildBishopTubeGeometry(sliderBarCurve, 16, 8, () => 0.007);
    disposables.push(sliderBarGeo);
    const sliderBar = new THREE.Mesh(sliderBarGeo, billetMat);
    bracketsTier.add(sliderBar);

    // =========================================================================
    // TIER 1: COMPOSITE FIA SHELL OR TUBULAR FRAME + BOLSTERS & RIBBED CUSHIONS
    // =========================================================================
    const shellTier = new THREE.Group();
    shellTier.name = 'seat_shell_tier';

    // Seat Base Pan + Deep Thigh Side Bolsters
    const panGeo = new THREE.BoxGeometry(seatW * 0.86, 0.055, panLen);
    const thighBolsterGeo = new THREE.BoxGeometry(0.068, bolsterD * 0.82, panLen * 0.96);
    disposables.push(panGeo, thighBolsterGeo);

    const panMesh = new THREE.Mesh(panGeo, materials.primary);
    panMesh.position.set(0, baseY, 0.08);
    panMesh.rotation.x = -0.1;
    panMesh.castShadow = true;
    panMesh.receiveShadow = true;
    shellTier.add(panMesh);

    for (const side of [-1, 1]) {
      const tb = new THREE.Mesh(thighBolsterGeo, alcantaraMat);
      tb.position.set(side * (halfW - 0.032), baseY + bolsterD * 0.36, 0.08);
      tb.rotation.set(-0.1, 0, -side * 0.18);
      tb.castShadow = true;
      shellTier.add(tb);
    }

    // Reclined Backrest Group (pivots cleanly at H-point with live reclineAngle!)
    const backrestGroup = new THREE.Group();
    backrestGroup.name = 'seat_backrest_recline';
    backrestGroup.position.set(0, baseY + 0.02, -0.14);
    backrestGroup.rotation.x = -reclineRad;

    // Backrest Plate with true CW Shoulder Harness Pass-Through Grommet Cutouts (`shape.holes`)
    const backShape = new THREE.Shape();
    backShape.moveTo(-halfW * 0.84, 0);
    backShape.lineTo(halfW * 0.84, 0);
    backShape.lineTo(halfW * 0.92, backH * 0.64);
    backShape.quadraticCurveTo(halfW * 0.68, backH * 0.84, halfW * 0.42, backH);
    backShape.lineTo(-halfW * 0.42, backH);
    backShape.quadraticCurveTo(-halfW * 0.68, backH * 0.84, -halfW * 0.92, backH * 0.64);
    backShape.closePath();

    // Twin oval harness pass-through holes
    for (const side of [-1, 1]) {
      const gx = side * halfW * 0.34;
      const gy = backH * 0.72;
      const hole = new THREE.Path();
      hole.moveTo(gx - 0.032, gy - 0.016);
      hole.lineTo(gx - 0.032, gy + 0.016);
      hole.lineTo(gx + 0.032, gy + 0.016);
      hole.lineTo(gx + 0.032, gy - 0.016);
      hole.closePath();
      backShape.holes.push(hole);
    }

    const backGeo = new THREE.ExtrudeGeometry(backShape, {
      depth: 0.038,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    backGeo.translate(0, 0, -0.019);
    backGeo.computeVertexNormals();
    disposables.push(backGeo);

    const backShell = new THREE.Mesh(backGeo, isTubular ? alcantaraMat : materials.primary);
    backShell.castShadow = true;
    backShell.receiveShadow = true;
    backrestGroup.add(backShell);

    // Optional exposed DOM perimeter steel tube frame when shellStyle === 1
    if (isTubular) {
      const framePts = [
        new THREE.Vector3(-halfW * 0.88, 0.02, -0.02),
        new THREE.Vector3(-halfW * 0.96, backH * 0.64, -0.02),
        new THREE.Vector3(-halfW * 0.44, backH + 0.01, -0.02),
        new THREE.Vector3(halfW * 0.44, backH + 0.01, -0.02),
        new THREE.Vector3(halfW * 0.96, backH * 0.64, -0.02),
        new THREE.Vector3(halfW * 0.88, 0.02, -0.02),
      ];
      const tubeGeo = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(framePts), isSoftwareGl ? 24 : 36, 10, () => 0.016);
      disposables.push(tubeGeo);
      const frameTube = new THREE.Mesh(tubeGeo, bracketMat);
      frameTube.castShadow = true;
      backrestGroup.add(frameTube);
    }

    // Deep Rib-Cage & Shoulder Halo Side Bolsters + Harness Pass-Through Trim Bezels
    const torsoBolsterGeo = new THREE.BoxGeometry(0.068, backH * 0.68, bolsterD);
    const grommetGeo = new THREE.TorusGeometry(0.034, 0.007, 8, 18);
    grommetGeo.scale(1.15, 0.62, 1);
    const headrestGeo = new THREE.BoxGeometry(halfW * 0.82, 0.14, 0.055);
    disposables.push(torsoBolsterGeo, grommetGeo, headrestGeo);

    for (const side of [-1, 1]) {
      const bolster = new THREE.Mesh(torsoBolsterGeo, alcantaraMat);
      bolster.position.set(side * (halfW * 0.86), backH * 0.36, bolsterD * 0.46);
      bolster.rotation.y = -side * 0.24;
      bolster.castShadow = true;
      backrestGroup.add(bolster);

      const grom = new THREE.Mesh(grommetGeo, billetMat);
      grom.position.set(side * halfW * 0.34, backH * 0.72, 0.024);
      backrestGroup.add(grom);
    }

    const headrest = new THREE.Mesh(headrestGeo, alcantaraMat);
    headrest.position.set(0, backH * 0.88, 0.044);
    backrestGroup.add(headrest);

    // Optional FIA 8862 Wrap-Around Side Head-Containment Halo Ears
    if (hasHeadHalo) {
      const haloShellGeo = new THREE.BoxGeometry(0.032, 0.18, 0.21);
      const haloPadGeo = new THREE.BoxGeometry(0.022, 0.15, 0.17);
      disposables.push(haloShellGeo, haloPadGeo);
      for (const side of [-1, 1]) {
        const earShell = new THREE.Mesh(haloShellGeo, isTubular ? bracketMat : materials.primary);
        earShell.position.set(side * (halfW * 0.44 + 0.012), backH * 0.87, 0.105);
        earShell.rotation.y = -side * 0.16;
        earShell.castShadow = true;
        const earPad = new THREE.Mesh(haloPadGeo, alcantaraMat);
        earPad.position.set(side * (halfW * 0.44 - 0.01), backH * 0.87, 0.108);
        earPad.rotation.y = -side * 0.16;
        backrestGroup.add(earShell, earPad);
      }
    }

    // Ribbed Alcantara Lumbar & Seat Bottom Cushions (InstancedMesh)
    const cushionRibGeo = new THREE.BoxGeometry(seatW * 0.62, 0.044, 0.038);
    const stitchLineGeo = new THREE.BoxGeometry(seatW * 0.63, 0.006, 0.042);
    disposables.push(cushionRibGeo, stitchLineGeo);

    const backRibInst = new THREE.InstancedMesh(cushionRibGeo, alcantaraMat, ribCount);
    const stitchInst = new THREE.InstancedMesh(stitchLineGeo, accentStrapMat, ribCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ribCount; i++) {
      const ry = 0.08 + (i / Math.max(1, ribCount - 1)) * (backH * 0.56);
      dummy.position.set(0, ry, 0.038);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      backRibInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(0, ry + 0.022, 0.04);
      dummy.updateMatrix();
      stitchInst.setMatrixAt(i, dummy.matrix);
    }
    backRibInst.instanceMatrix.needsUpdate = true;
    stitchInst.instanceMatrix.needsUpdate = true;
    backrestGroup.add(backRibInst, stitchInst);

    // Seat bottom cushion pad
    const bottomCushionGeo = new THREE.BoxGeometry(seatW * 0.66, 0.048, panLen * 0.84);
    disposables.push(bottomCushionGeo);
    const botCushion = new THREE.Mesh(bottomCushionGeo, alcantaraMat);
    botCushion.position.set(0, baseY + 0.046, 0.1);
    botCushion.rotation.x = -0.1;
    shellTier.add(botCushion, backrestGroup);

    // =========================================================================
    // TIER 2: 5-POINT RACING HARNESS & MACHINED CAM-LOCK BUCKLE RELEASE
    // =========================================================================
    const harnessTier = new THREE.Group();
    harnessTier.name = 'five_point_harness_tier';

    // Cam-lock buckle sits centered over driver's lap H-point
    const camPos = new THREE.Vector3(0, baseY + 0.16, 0.06);
    const camBodyGeo = new THREE.CylinderGeometry(0.036, 0.038, 0.02, 20);
    camBodyGeo.rotateX(Math.PI / 2);
    const camKnobGeo = new THREE.BoxGeometry(0.046, 0.014, 0.018);
    disposables.push(camBodyGeo, camKnobGeo);

    const camBody = new THREE.Mesh(camBodyGeo, bracketMat);
    camBody.position.copy(camPos);
    const camKnob = new THREE.Mesh(camKnobGeo, accentStrapMat);
    camKnob.position.copy(camPos).add(new THREE.Vector3(0, 0, 0.014));
    camKnob.rotation.z = 0.35;
    harnessTier.add(camBody, camKnob);

    const addStrapRibbon = (pts: THREE.Vector3[]) => {
      const sGeo = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 6, () => 0.014);
      sGeo.scale(1, 1, 1);
      disposables.push(sGeo);
      const m = new THREE.Mesh(sGeo, accentStrapMat);
      m.castShadow = true;
      harnessTier.add(m);
    };

    // Twin Shoulder Straps exiting pass-through grommets down to Cam-Lock Buckle
    const sinR = Math.sin(reclineRad);
    const cosR = Math.cos(reclineRad);
    for (const side of [-1, 1]) {
      const shY = baseY + 0.02 + backH * 0.72 * cosR;
      const shZ = -0.14 - backH * 0.72 * sinR + 0.035;
      addStrapRibbon([
        new THREE.Vector3(side * halfW * 0.34, shY - 0.04, shZ - 0.06),
        new THREE.Vector3(side * halfW * 0.34, shY, shZ + 0.02),
        new THREE.Vector3(side * halfW * 0.24, (shY + camPos.y) * 0.54, (shZ + camPos.z) * 0.5 + 0.06),
        new THREE.Vector3(side * 0.022, camPos.y + 0.02, camPos.z),
      ]);

      // Left & Right Lap Belts anchoring into side-mount brackets
      addStrapRibbon([
        new THREE.Vector3(side * (halfW - 0.04), baseY + 0.05, 0.02),
        new THREE.Vector3(side * (halfW * 0.52), baseY + 0.14, 0.07),
        new THREE.Vector3(side * 0.03, camPos.y, camPos.z),
      ]);
    }

    // 5th-Point Anti-Submarine Crotch Strap rising from front seat pan to Cam-Lock
    addStrapRibbon([
      new THREE.Vector3(0, baseY + 0.05, 0.22),
      new THREE.Vector3(0, baseY + 0.11, 0.14),
      new THREE.Vector3(0, camPos.y - 0.022, camPos.z),
    ]);

    root.add(bracketsTier, shellTier, harnessTier);

    const applyExplode = (explodeM: number) => {
      bracketsTier.position.y = -explodeM * 0.45;
      harnessTier.position.z = explodeM * 0.72;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Racing Bucket Seat & 5-Point Harness
  const seatW = params.seatWidth ?? 0.52;
  const bolsterD = params.bolsterDepth ?? 0.16;
  const reclineRad = THREE.MathUtils.degToRad(params.reclineAngle ?? 18);
  const halfW = seatW * 0.5;
  const baseY = 0.12;

  const fabricMat = new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.88, metalness: 0.04 });
  disposables.push(fabricMat);

  const panGeo = new THREE.BoxGeometry(seatW * 0.88, 0.06, 0.46);
  const backGeo = new THREE.BoxGeometry(seatW * 0.86, 0.76, 0.055);
  const bolsterGeo = new THREE.BoxGeometry(0.068, 0.52, bolsterD);
  const camGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.02, 18);
  camGeo.rotateX(Math.PI / 2);
  disposables.push(panGeo, backGeo, bolsterGeo, camGeo);

  const pan = new THREE.Mesh(panGeo, primaryMat);
  pan.position.set(0, baseY, 0.08);
  root.add(pan);

  const backrest = new THREE.Group();
  backrest.position.set(0, baseY + 0.02, -0.14);
  backrest.rotation.x = -reclineRad;
  const back = new THREE.Mesh(backGeo, primaryMat);
  back.position.y = 0.38;
  backrest.add(back);
  for (const side of [-1, 1]) {
    const b = new THREE.Mesh(bolsterGeo, fabricMat);
    b.position.set(side * (halfW * 0.86), 0.32, bolsterD * 0.45);
    backrest.add(b);
  }
  root.add(backrest);

  const cam = new THREE.Mesh(camGeo, accentMat);
  cam.position.set(0, baseY + 0.16, 0.08 + recipe.constructionTiers.explodeM * 0.7);
  root.add(cam);

  const update = (_dt: number, _elapsed: number) => {};`,
};
