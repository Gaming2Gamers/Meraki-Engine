import * as THREE from 'three';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

export const CHASSIS_FRAME_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'chassis_frame',
  shortLabel: 'Chassis / Frame',
  name: 'Rolling Chassis: DOM Spaceframe & Ladder Frame',
  category: 'Chassis & Corners',
  description:
    'Welded DOM steel tubular roll-cage spaceframe or boxed C-channel ladder frame with front/rear kickups, laser-cut double-shear suspension pickup tabs, powertrain motor-mount cradles, bead-rolled floorpan, and sealed cockpit firewall bulkhead.',
  sliders: [
    {
      key: 'frameStyle',
      label: 'Chassis Style',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'DOM Spaceframe' },
        { value: 1, label: 'Ladder Frame' },
      ],
    },
    { key: 'wheelbase', label: 'Wheelbase', min: 1.8, max: 3.0, step: 0.05, unit: 'm' },
    { key: 'frameWidth', label: 'Chassis Width', min: 0.85, max: 1.45, step: 0.05, unit: 'm' },
    { key: 'cageHeight', label: 'Roll-Cage Height', min: 0.82, max: 1.36, step: 0.03, unit: 'm' },
    { key: 'tubeRadius', label: 'DOM Tube / Rail', min: 0.018, max: 0.036, step: 0.002, unit: 'm' },
    { key: 'trackOffset', label: 'Pickup Tab Span', min: 0.36, max: 0.66, step: 0.02, unit: 'm' },
    { key: 'kickupHeight', label: 'Axle Kickup', min: 0.05, max: 0.26, step: 0.01, unit: 'm' },
    { key: 'engineBayLen', label: 'Powertrain Bay', min: 0.55, max: 1.1, step: 0.05, unit: 'm' },
  ],
  presets: [
    {
      id: 'chassis_dom_trophy',
      label: 'DOM Trophy Spaceframe',
      recipe: {
        version: '1.0.0',
        name: 'DOM Tubular Trophy Spaceframe',
        seed: 4130,
        family: 'custom_asset',
        customAssetId: 'chassis_frame',
        presetId: 'chassis_dom_trophy',
        geometryParams: {
          frameStyle: 0,
          wheelbase: 2.35,
          frameWidth: 1.15,
          cageHeight: 1.12,
          tubeRadius: 0.024,
          trackOffset: 0.48,
          kickupHeight: 0.14,
          engineBayLen: 0.78,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.004, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#505866',
          accentColor: '#e59a38',
          roughness: 0.34,
          metalness: 0.86,
          clearcoat: 0.28,
          normalStrength: 0.55,
          wear: 0.22,
          emissiveIntensity: 0.05,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 148, friction: 0.62, restitution: 0.14, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 310, resonance: 0.84, decaySec: 0.72 },
        vrmAnchors: [
          { id: 'driver_seat', role: 'sit_bone', position: [-0.26, 0.24, -0.1], rotationEuler: [0, 0, 0] },
          { id: 'codriver_seat', role: 'sit_bone', position: [0.26, 0.24, -0.1], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'chassis_boxed_ladder',
      label: 'Boxed Off-Road Ladder',
      recipe: {
        version: '1.0.0',
        name: 'Boxed Steel Off-Road Ladder Frame',
        seed: 7075,
        family: 'custom_asset',
        customAssetId: 'chassis_frame',
        presetId: 'chassis_boxed_ladder',
        geometryParams: {
          frameStyle: 1,
          wheelbase: 2.65,
          frameWidth: 1.05,
          cageHeight: 0.96,
          tubeRadius: 0.032,
          trackOffset: 0.44,
          kickupHeight: 0.18,
          engineBayLen: 0.9,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#2d323a',
          accentColor: '#e59a38',
          roughness: 0.46,
          metalness: 0.76,
          clearcoat: 0.2,
          normalStrength: 0.68,
          wear: 0.34,
          emissiveIntensity: 0.04,
          patternScale: 3.6,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 192, friction: 0.68, restitution: 0.12, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 240, resonance: 0.72, decaySec: 0.6 },
        vrmAnchors: [
          { id: 'driver_seat', role: 'sit_bone', position: [-0.24, 0.32, -0.15], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'chassis_track_formula',
      label: 'Track Tube Spaceframe',
      recipe: {
        version: '1.0.0',
        name: 'Compact Formula Tube Spaceframe',
        seed: 9042,
        family: 'custom_asset',
        customAssetId: 'chassis_frame',
        presetId: 'chassis_track_formula',
        geometryParams: {
          frameStyle: 0,
          wheelbase: 1.95,
          frameWidth: 0.92,
          cageHeight: 0.88,
          tubeRadius: 0.02,
          trackOffset: 0.4,
          kickupHeight: 0.08,
          engineBayLen: 0.65,
        },
        constructionTiers: { explodeM: 0.1, wallThicknessM: 0.003, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#b9c4d4',
          accentColor: '#e03e3e',
          roughness: 0.2,
          metalness: 0.94,
          clearcoat: 0.6,
          normalStrength: 0.45,
          wear: 0.12,
          emissiveIntensity: 0.06,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
        physicsParams: { massKg: 94, friction: 0.56, restitution: 0.18, windStrength: 0, damping: 0.26 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 420, resonance: 0.88, decaySec: 0.78 },
        vrmAnchors: [
          { id: 'center_seat', role: 'sit_bone', position: [0, 0.18, -0.05], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_ChassisFrame_Asset';

    const g = recipe.geometryParams;
    const isLadder = Math.round(g.frameStyle ?? 0) >= 1;
    const wheelbase = THREE.MathUtils.clamp(g.wheelbase ?? 2.35, 1.6, 3.2);
    const frameW = THREE.MathUtils.clamp(g.frameWidth ?? 1.15, 0.75, 1.6);
    const cageH = THREE.MathUtils.clamp(g.cageHeight ?? 1.12, 0.75, 1.5);
    const tubeR = THREE.MathUtils.clamp(g.tubeRadius ?? 0.024, 0.014, 0.042);
    const pickupHalfX = Math.min(frameW * 0.48, THREE.MathUtils.clamp(g.trackOffset ?? 0.48, 0.3, 0.72));
    const kickupH = THREE.MathUtils.clamp(g.kickupHeight ?? 0.14, 0.03, 0.3);
    const engineBayLen = THREE.MathUtils.clamp(g.engineBayLen ?? 0.78, 0.45, 1.25);

    const halfWB = wheelbase * 0.5;
    const halfW = frameW * 0.5;
    const noseZ = halfWB + 0.24;
    const tailZ = -(halfWB + 0.22);
    const firewallZ = Math.max(0.18, noseZ - engineBayLen);
    const bPillarZ = -halfWB * 0.34;
    const baseY = tubeR + 0.01;

    const disposables: Array<{ dispose: () => void }> = [];

    const sheetMetalMat = new THREE.MeshStandardMaterial({
      color: 0x333944,
      roughness: 0.56,
      metalness: 0.72,
    });
    const polyBushingMat = new THREE.MeshStandardMaterial({
      color: 0xd9483b,
      roughness: 0.62,
      metalness: 0.08,
    });
    const firewallMat = new THREE.MeshStandardMaterial({
      color: 0x8e96a3,
      roughness: 0.38,
      metalness: 0.85,
    });
    disposables.push(sheetMetalMat, polyBushingMat, firewallMat);

    // =========================================================================
    // TIER 0: PRIMARY WELDED FRAME (DOM TUBULAR SPACEFRAME OR BOXED LADDER)
    // =========================================================================
    const frameTier = new THREE.Group();
    frameTier.name = isLadder ? 'Tier0_BoxedLadderFrame' : 'Tier0_DomTubularSpaceframe';

    const unitTubeGeo = new THREE.CylinderGeometry(tubeR, tubeR, 1, isSoftwareGl ? 8 : 12);
    const thinTubeGeo = new THREE.CylinderGeometry(tubeR * 0.78, tubeR * 0.78, 1, isSoftwareGl ? 8 : 12);
    const nodeSphereGeo = new THREE.SphereGeometry(tubeR * 1.03, 10, 8);
    disposables.push(unitTubeGeo, thinTubeGeo, nodeSphereGeo);

    const mainStrutMats: THREE.Matrix4[] = [];
    const thinStrutMats: THREE.Matrix4[] = [];
    const upY = new THREE.Vector3(0, 1, 0);
    const tmpDir = new THREE.Vector3();
    const tmpMid = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();

    const addStrut = (
      _parent: THREE.Group,
      a: THREE.Vector3,
      b: THREE.Vector3,
      _mat: THREE.Material = materials.primary,
      thin = false,
    ) => {
      tmpDir.subVectors(b, a);
      const len = tmpDir.length();
      if (len < 1e-5) return;
      tmpMid.copy(a).addScaledVector(tmpDir, 0.5);
      tmpQuat.setFromUnitVectors(upY, tmpDir.normalize());
      tmpScale.set(1, len, 1);
      const mat4 = new THREE.Matrix4().compose(tmpMid, tmpQuat, tmpScale);
      if (thin) {
        thinStrutMats.push(mat4);
      } else {
        mainStrutMats.push(mat4);
      }
    };

    const addCurvedTube = (
      parent: THREE.Group,
      pts: THREE.Vector3[],
      rad: number,
      mat: THREE.Material = materials.primary,
    ) => {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.25);
      const geo = buildBishopTubeGeometry(curve, isSoftwareGl ? 22 : 34, isSoftwareGl ? 8 : 12, () => rad);
      disposables.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    if (!isLadder) {
      // --- WELDED DOM TUBULAR SPACEFRAME + ROLL CAGE ---
      for (const side of [-1, 1]) {
        const sx = side * halfW;
        const narrowX = side * pickupHalfX;

        // Lower longitudinal frame rail with front & rear kickup
        const pNose = new THREE.Vector3(narrowX, baseY + kickupH, noseZ);
        const pFw = new THREE.Vector3(sx, baseY, firewallZ);
        const pMidRear = new THREE.Vector3(sx, baseY, bPillarZ);
        const pTail = new THREE.Vector3(narrowX, baseY + kickupH * 0.9, tailZ);

        addStrut(frameTier, pNose, pFw);
        addStrut(frameTier, pFw, pMidRear);
        addStrut(frameTier, pMidRear, pTail);

        // Upper beltline rail
        const uNose = new THREE.Vector3(narrowX, baseY + kickupH + 0.3, noseZ - 0.06);
        const uFw = new THREE.Vector3(sx, baseY + 0.44, firewallZ);
        const uB = new THREE.Vector3(sx, baseY + 0.46, bPillarZ);
        const uTail = new THREE.Vector3(narrowX, baseY + kickupH + 0.34, tailZ + 0.08);
        addStrut(frameTier, uNose, uFw);
        addStrut(frameTier, uFw, uB);
        addStrut(frameTier, uB, uTail);

        // Vertical & triangulated side truss diagonals
        addStrut(frameTier, pNose, uNose, materials.primary, true);
        addStrut(frameTier, pFw, uFw);
        addStrut(frameTier, pMidRear, uB);
        addStrut(frameTier, pTail, uTail, materials.primary, true);
        addStrut(frameTier, pFw, uB, materials.primary, true); // Door sill X-bar
        addStrut(frameTier, pMidRear, uFw, materials.primary, true);
        addStrut(frameTier, pNose, uFw, materials.primary, true); // Engine bay triangulation

        // Front & Rear Shock Hoops (curved Bishop DOM arches!)
        const fHoopPts = [
          new THREE.Vector3(narrowX, baseY + kickupH + 0.24, halfWB + 0.16),
          new THREE.Vector3(narrowX * 0.96, baseY + kickupH + 0.56, halfWB),
          new THREE.Vector3(narrowX, baseY + kickupH + 0.24, halfWB - 0.18),
        ];
        addCurvedTube(frameTier, fHoopPts, tubeR * 0.82);

        const rHoopPts = [
          new THREE.Vector3(narrowX, baseY + kickupH + 0.28, -halfWB + 0.18),
          new THREE.Vector3(narrowX * 0.96, baseY + kickupH + 0.62, -halfWB),
          new THREE.Vector3(narrowX, baseY + kickupH + 0.26, -halfWB - 0.16),
        ];
        addCurvedTube(frameTier, rHoopPts, tubeR * 0.82);

        // A-pillar + roof rail + rear downbar to tail
        const aTop = new THREE.Vector3(sx * 0.82, baseY + cageH, firewallZ - 0.28);
        const bTop = new THREE.Vector3(sx * 0.84, baseY + cageH, bPillarZ);
        addStrut(frameTier, uFw, aTop);
        addStrut(frameTier, aTop, bTop);
        addStrut(frameTier, bTop, uB);
        addStrut(frameTier, bTop, uTail);
      }

      // Cross-tubes (nose, firewall, B-pillar main hoop harness bar, roof halo, tail)
      addStrut(frameTier, new THREE.Vector3(-pickupHalfX, baseY + kickupH, noseZ), new THREE.Vector3(pickupHalfX, baseY + kickupH, noseZ));
      addStrut(frameTier, new THREE.Vector3(-pickupHalfX, baseY + kickupH + 0.3, noseZ - 0.06), new THREE.Vector3(pickupHalfX, baseY + kickupH + 0.3, noseZ - 0.06));
      addStrut(frameTier, new THREE.Vector3(-halfW, baseY, firewallZ), new THREE.Vector3(halfW, baseY, firewallZ));
      addStrut(frameTier, new THREE.Vector3(-halfW, baseY + 0.44, firewallZ), new THREE.Vector3(halfW, baseY + 0.44, firewallZ));
      addStrut(frameTier, new THREE.Vector3(-halfW, baseY, bPillarZ), new THREE.Vector3(halfW, baseY, bPillarZ));
      addStrut(frameTier, new THREE.Vector3(-halfW, baseY + 0.46, bPillarZ), new THREE.Vector3(halfW, baseY + 0.46, bPillarZ)); // Harness bar
      addStrut(frameTier, new THREE.Vector3(-halfW * 0.82, baseY + cageH, firewallZ - 0.28), new THREE.Vector3(halfW * 0.82, baseY + cageH, firewallZ - 0.28));
      addStrut(frameTier, new THREE.Vector3(-halfW * 0.84, baseY + cageH, bPillarZ), new THREE.Vector3(halfW * 0.84, baseY + cageH, bPillarZ));
      addStrut(frameTier, new THREE.Vector3(-pickupHalfX, baseY + kickupH * 0.9, tailZ), new THREE.Vector3(pickupHalfX, baseY + kickupH * 0.9, tailZ));

      // Main B-pillar X-brace diagonal + roof V-brace
      addStrut(
        frameTier,
        new THREE.Vector3(-halfW * 0.84, baseY + cageH, bPillarZ),
        new THREE.Vector3(halfW, baseY + 0.46, bPillarZ),
        materials.primary,
        true,
      );
      addStrut(
        frameTier,
        new THREE.Vector3(halfW * 0.84, baseY + cageH, bPillarZ),
        new THREE.Vector3(-halfW, baseY + 0.46, bPillarZ),
        materials.primary,
        true,
      );
      addStrut(
        frameTier,
        new THREE.Vector3(0, baseY + cageH, firewallZ - 0.28),
        new THREE.Vector3(-halfW * 0.84, baseY + cageH, bPillarZ),
        materials.primary,
        true,
      );
      addStrut(
        frameTier,
        new THREE.Vector3(0, baseY + cageH, firewallZ - 0.28),
        new THREE.Vector3(halfW * 0.84, baseY + cageH, bPillarZ),
        materials.primary,
        true,
      );
    } else {
      // --- BOXED C-CHANNEL LADDER FRAME WITH ARCHED AXLE KICKUPS & CROSSMEMBERS ---
      const railH = Math.max(0.11, tubeR * 4.2);
      const railW = Math.max(0.055, tubeR * 2.1);

      const railSegs = [
        { z0: tailZ, y0: baseY + kickupH, z1: -halfWB + 0.26, y1: baseY + kickupH },
        { z0: -halfWB + 0.26, y0: baseY + kickupH, z1: bPillarZ, y1: baseY + railH * 0.5 },
        { z0: bPillarZ, y0: baseY + railH * 0.5, z1: firewallZ, y1: baseY + railH * 0.5 },
        { z0: firewallZ, y0: baseY + railH * 0.5, z1: halfWB - 0.22, y1: baseY + kickupH },
        { z0: halfWB - 0.22, y0: baseY + kickupH, z1: noseZ, y1: baseY + kickupH },
      ];

      for (const side of [-1, 1]) {
        const rx = side * pickupHalfX;
        for (const seg of railSegs) {
          const len = Math.hypot(seg.z1 - seg.z0, seg.y1 - seg.y0);
          const geo = new THREE.BoxGeometry(railW, railH, len + 0.02);
          disposables.push(geo);
          const beam = new THREE.Mesh(geo, materials.primary);
          beam.position.set(rx, (seg.y0 + seg.y1) * 0.5, (seg.z0 + seg.z1) * 0.5);
          beam.rotation.x = -Math.atan2(seg.y1 - seg.y0, seg.z1 - seg.z0);
          beam.castShadow = true;
          beam.receiveShadow = true;
          frameTier.add(beam);
        }

        // Front & rear welded shock towers
        for (const zAxle of [halfWB, -halfWB]) {
          const towerGeo = new THREE.BoxGeometry(0.05, 0.26, 0.14);
          disposables.push(towerGeo);
          const tower = new THREE.Mesh(towerGeo, materials.primary);
          tower.position.set(rx + side * (railW * 0.5 + 0.02), baseY + kickupH + 0.14, zAxle);
          tower.castShadow = true;
          frameTier.add(tower);
        }
      }

      // 6 Stamped & tubular crossmembers + front/rear bumpers
      const crossZs = [
        { z: noseZ, y: baseY + kickupH, w: frameW * 1.05 },
        { z: halfWB, y: baseY + kickupH - 0.02, w: pickupHalfX * 2 },
        { z: firewallZ, y: baseY + railH * 0.45, w: pickupHalfX * 2 },
        { z: (firewallZ + bPillarZ) * 0.5, y: baseY + railH * 0.45, w: pickupHalfX * 2 },
        { z: bPillarZ, y: baseY + railH * 0.45, w: pickupHalfX * 2 },
        { z: -halfWB, y: baseY + kickupH, w: pickupHalfX * 2 },
        { z: tailZ, y: baseY + kickupH, w: frameW * 1.02 },
      ];
      for (const cm of crossZs) {
        const cGeo = new THREE.BoxGeometry(cm.w, railH * 0.65, 0.075);
        disposables.push(cGeo);
        const cmMesh = new THREE.Mesh(cGeo, materials.secondary);
        cmMesh.position.set(0, cm.y, cm.z);
        cmMesh.castShadow = true;
        frameTier.add(cmMesh);
      }

      // Optional compact sport bar hoop behind cockpit
      for (const side of [-1, 1]) {
        addStrut(
          frameTier,
          new THREE.Vector3(side * pickupHalfX, baseY + railH * 0.8, bPillarZ),
          new THREE.Vector3(side * pickupHalfX * 0.9, baseY + cageH * 0.85, bPillarZ),
        );
      }
      addStrut(
        frameTier,
        new THREE.Vector3(-pickupHalfX * 0.9, baseY + cageH * 0.85, bPillarZ),
        new THREE.Vector3(pickupHalfX * 0.9, baseY + cageH * 0.85, bPillarZ),
      );
    }

    if (mainStrutMats.length > 0) {
      const mainInst = new THREE.InstancedMesh(unitTubeGeo, materials.primary, mainStrutMats.length);
      mainInst.name = 'Chassis_PrimaryDomTubes';
      mainInst.castShadow = true;
      mainInst.receiveShadow = true;
      mainStrutMats.forEach((m4, idx) => mainInst.setMatrixAt(idx, m4));
      mainInst.instanceMatrix.needsUpdate = true;
      frameTier.add(mainInst);
    }
    if (thinStrutMats.length > 0) {
      const thinInst = new THREE.InstancedMesh(thinTubeGeo, materials.primary, thinStrutMats.length);
      thinInst.name = 'Chassis_BracingDomTubes';
      thinInst.castShadow = true;
      thinInst.receiveShadow = true;
      thinStrutMats.forEach((m4, idx) => thinInst.setMatrixAt(idx, m4));
      thinInst.instanceMatrix.needsUpdate = true;
      frameTier.add(thinInst);
    }

    root.add(frameTier);

    // =========================================================================
    // TIER 1: LASER-CUT DOUBLE-SHEAR SUSPENSION PICKUP TABS & POWERTRAIN MOUNTS
    // =========================================================================
    const mountsTier = new THREE.Group();
    mountsTier.name = 'Tier1_SuspensionTabsAndPowertrainMounts';

    // Laser-cut double-shear pickup tab with true CW pivot bolt bore (shape.holes)
    const tabShape = new THREE.Shape();
    tabShape.moveTo(-0.028, -0.024);
    tabShape.lineTo(0.028, -0.024);
    tabShape.lineTo(0.022, 0.026);
    tabShape.quadraticCurveTo(0, 0.042, -0.022, 0.026);
    tabShape.closePath();
    const tabHole = new THREE.Path();
    tabHole.absarc(0, 0.014, 0.008, 0, Math.PI * 2, true);
    tabShape.holes.push(tabHole);

    const tabGeo = new THREE.ExtrudeGeometry(tabShape, { depth: 0.006, bevelEnabled: false });
    tabGeo.translate(0, 0, -0.003);
    tabGeo.computeVertexNormals();
    disposables.push(tabGeo);

    // Mount double-shear tab pairs at all 4 wheel corners via a single InstancedMesh (32 tabs = 1 draw call)
    const tabMatrices: THREE.Matrix4[] = [];
    const tabDummy = new THREE.Object3D();
    for (const zAxle of [halfWB, -halfWB]) {
      for (const side of [-1, 1]) {
        const px = side * (pickupHalfX + (isLadder ? 0.032 : tubeR + 0.01));
        for (const yOff of [0.02, 0.24]) {
          for (const zPair of [-0.14, 0.14]) {
            for (const shear of [-0.016, 0.016]) {
              tabDummy.position.set(px, baseY + kickupH + yOff, zAxle + zPair + shear);
              tabDummy.rotation.set(0, 0, -side * Math.PI * 0.5);
              tabDummy.scale.set(1, 1, 1);
              tabDummy.updateMatrix();
              tabMatrices.push(tabDummy.matrix.clone());
            }
          }
        }
      }
    }
    const tabInst = new THREE.InstancedMesh(tabGeo, materials.accent, tabMatrices.length);
    tabInst.name = 'Chassis_DoubleShearPickupTabs';
    tabInst.castShadow = true;
    tabMatrices.forEach((m4, idx) => tabInst.setMatrixAt(idx, m4));
    tabInst.instanceMatrix.needsUpdate = true;
    mountsTier.add(tabInst);

    // Powertrain motor-mount cradles with red polyurethane bushing barrels in engine bay
    const engineZ = (firewallZ + noseZ) * 0.52;
    const bushGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.068, 16);
    bushGeo.rotateX(Math.PI / 2);
    const cradleGeo = new THREE.BoxGeometry(0.11, 0.065, 0.08);
    disposables.push(bushGeo, cradleGeo);

    for (const side of [-1, 1]) {
      const cradle = new THREE.Mesh(cradleGeo, materials.accent);
      cradle.position.set(side * (pickupHalfX - 0.07), baseY + kickupH + 0.05, engineZ);
      const bush = new THREE.Mesh(bushGeo, polyBushingMat);
      bush.position.set(side * (pickupHalfX - 0.12), baseY + kickupH + 0.08, engineZ);
      mountsTier.add(cradle, bush);
    }

    // Transmission rear crossmember mount pad
    const transPad = new THREE.Mesh(cradleGeo, polyBushingMat);
    transPad.scale.set(1.3, 0.55, 0.9);
    transPad.position.set(0, baseY + 0.04, firewallZ - 0.16);
    mountsTier.add(transPad);

    root.add(mountsTier);

    // =========================================================================
    // TIER 2: BEAD-ROLLED FLOORPAN & SEALED FIREWALL BULKHEAD
    // =========================================================================
    const panTier = new THREE.Group();
    panTier.name = 'Tier2_FloorpanAndFirewall';

    const cockpitLen = Math.max(0.45, firewallZ - bPillarZ);
    const panW = isLadder ? pickupHalfX * 1.92 : frameW * 0.94;
    const floorGeo = new THREE.BoxGeometry(panW, 0.012, cockpitLen);
    disposables.push(floorGeo);
    const floorMesh = new THREE.Mesh(floorGeo, sheetMetalMat);
    floorMesh.name = 'Chassis_BeadRolledFloorpan';
    floorMesh.position.set(0, baseY - 0.008, (firewallZ + bPillarZ) * 0.5);
    floorMesh.receiveShadow = true;
    panTier.add(floorMesh);

    // Stamped bead-roll stiffening ribs along floorpan (instanced)
    const ribGeo = new THREE.BoxGeometry(0.024, 0.012, cockpitLen * 0.84);
    disposables.push(ribGeo);
    const ribInst = new THREE.InstancedMesh(ribGeo, materials.secondary, 5);
    ribInst.name = 'Chassis_FloorpanBeadRibs';
    for (let i = -2; i <= 2; i++) {
      tabDummy.position.set(i * (panW * 0.17), baseY + 0.002, (firewallZ + bPillarZ) * 0.5);
      tabDummy.rotation.set(0, 0, 0);
      tabDummy.scale.set(1, 1, 1);
      tabDummy.updateMatrix();
      ribInst.setMatrixAt(i + 2, tabDummy.matrix);
    }
    ribInst.instanceMatrix.needsUpdate = true;
    panTier.add(ribInst);

    // Sealed firewall bulkhead with true CW steering column pass-through grommet hole
    const fwW = panW * 0.98;
    const fwH = 0.44;
    const fwShape = new THREE.Shape();
    fwShape.moveTo(-fwW * 0.5, 0);
    fwShape.lineTo(fwW * 0.5, 0);
    fwShape.lineTo(fwW * 0.46, fwH);
    fwShape.lineTo(-fwW * 0.46, fwH);
    fwShape.closePath();

    const colHole = new THREE.Path();
    colHole.absarc(-fwW * 0.24, fwH * 0.56, 0.036, 0, Math.PI * 2, true);
    fwShape.holes.push(colHole);

    const fwGeo = new THREE.ExtrudeGeometry(fwShape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 });
    fwGeo.translate(0, 0, -0.007);
    fwGeo.computeVertexNormals();
    disposables.push(fwGeo);

    const firewallMesh = new THREE.Mesh(fwGeo, firewallMat);
    firewallMesh.name = 'Chassis_SealedFirewall';
    firewallMesh.position.set(0, baseY, firewallZ);
    firewallMesh.castShadow = true;
    firewallMesh.receiveShadow = true;
    panTier.add(firewallMesh);

    // Steering column bulkhead grommet collar
    const grommetGeo = new THREE.TorusGeometry(0.038, 0.009, 10, 20);
    disposables.push(grommetGeo);
    const grommet = new THREE.Mesh(grommetGeo, polyBushingMat);
    grommet.position.set(-fwW * 0.24, baseY + fwH * 0.56, firewallZ + 0.008);
    panTier.add(grommet);

    root.add(panTier);

    const applyExplode = (explodeM: number) => {
      mountsTier.position.y = explodeM * 0.55;
      panTier.position.y = explodeM * 1.35;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Rolling Chassis (DOM Tubular Spaceframe / Boxed Ladder)
  const isLadder = Math.round(params.frameStyle ?? 0) >= 1;
  const wheelbase = params.wheelbase ?? 2.35;
  const frameW = params.frameWidth ?? 1.15;
  const cageH = params.cageHeight ?? 1.12;
  const tubeR = params.tubeRadius ?? 0.024;
  const pickupHalfX = Math.min(frameW * 0.48, params.trackOffset ?? 0.48);
  const kickupH = params.kickupHeight ?? 0.14;
  const engineBayLen = params.engineBayLen ?? 0.78;

  const halfWB = wheelbase * 0.5;
  const halfW = frameW * 0.5;
  const noseZ = halfWB + 0.24;
  const tailZ = -(halfWB + 0.22);
  const firewallZ = Math.max(0.18, noseZ - engineBayLen);
  const bPillarZ = -halfWB * 0.34;
  const baseY = tubeR + 0.01;

  const tubeGeo = new THREE.CylinderGeometry(tubeR, tubeR, 1, 12);
  disposables.push(tubeGeo);
  const addStrut = (a: THREE.Vector3, b: THREE.Vector3, mat: THREE.Material = primaryMat) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(tubeGeo, mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.set(1, Math.max(0.001, d.length()), 1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true;
    root.add(m);
  };

  if (!isLadder) {
    for (const side of [-1, 1]) {
      const sx = side * halfW;
      const nx = side * pickupHalfX;
      const pNose = new THREE.Vector3(nx, baseY + kickupH, noseZ);
      const pFw = new THREE.Vector3(sx, baseY, firewallZ);
      const pB = new THREE.Vector3(sx, baseY, bPillarZ);
      const pTail = new THREE.Vector3(nx, baseY + kickupH * 0.9, tailZ);
      const uFw = new THREE.Vector3(sx, baseY + 0.44, firewallZ);
      const uB = new THREE.Vector3(sx, baseY + 0.46, bPillarZ);
      const aTop = new THREE.Vector3(sx * 0.82, baseY + cageH, firewallZ - 0.28);
      const bTop = new THREE.Vector3(sx * 0.84, baseY + cageH, bPillarZ);
      addStrut(pNose, pFw);
      addStrut(pFw, pB);
      addStrut(pB, pTail);
      addStrut(pFw, uFw);
      addStrut(pB, uB);
      addStrut(uFw, uB);
      addStrut(uFw, aTop);
      addStrut(aTop, bTop);
      addStrut(bTop, uB);
      addStrut(bTop, pTail);
    }
    addStrut(new THREE.Vector3(-halfW * 0.84, baseY + cageH, bPillarZ), new THREE.Vector3(halfW * 0.84, baseY + cageH, bPillarZ));
    addStrut(new THREE.Vector3(-halfW * 0.82, baseY + cageH, firewallZ - 0.28), new THREE.Vector3(halfW * 0.82, baseY + cageH, firewallZ - 0.28));
  } else {
    const railGeo = new THREE.BoxGeometry(tubeR * 2.1, tubeR * 4.2, wheelbase + 0.46);
    disposables.push(railGeo);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, primaryMat);
      rail.position.set(side * pickupHalfX, baseY + kickupH * 0.6, 0);
      root.add(rail);
    }
  }

  // Floorpan + Firewall bulkhead
  const panGeo = new THREE.BoxGeometry(frameW * 0.94, 0.012, Math.max(0.45, firewallZ - bPillarZ));
  const fwGeo = new THREE.BoxGeometry(frameW * 0.92, 0.44, 0.014);
  disposables.push(panGeo, fwGeo);
  const pan = new THREE.Mesh(panGeo, secondaryMat);
  pan.position.set(0, baseY + recipe.constructionTiers.explodeM * 1.2, (firewallZ + bPillarZ) * 0.5);
  const fw = new THREE.Mesh(fwGeo, accentMat);
  fw.position.set(0, baseY + 0.22 + recipe.constructionTiers.explodeM * 1.2, firewallZ);
  root.add(pan, fw);

  const update = (_dt: number, _elapsed: number) => {};`,
};
