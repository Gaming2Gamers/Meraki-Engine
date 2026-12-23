import * as THREE from 'three';
import { alignObjectBetweenPoints, buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

function createHelicalSpringGeometry(
  pStart: THREE.Vector3,
  pEnd: THREE.Vector3,
  coilRadius: number,
  wireRadius: number,
  coils: number,
  isSoftwareGl: boolean,
): THREE.BufferGeometry {
  const axis = new THREE.Vector3().subVectors(pEnd, pStart);
  const len = Math.max(0.05, axis.length());
  const dir = axis.clone().normalize();
  const ref = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const uVec = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const vVec = new THREE.Vector3().crossVectors(dir, uVec).normalize();

  const pts: THREE.Vector3[] = [];
  const totalSamples = Math.max(48, Math.round(coils * (isSoftwareGl ? 9 : 14)));
  for (let i = 0; i <= totalSamples; i++) {
    const t = i / totalSamples;
    const ang = t * coils * Math.PI * 2;
    const pt = pStart
      .clone()
      .addScaledVector(dir, t * len)
      .addScaledVector(uVec, Math.cos(ang) * coilRadius)
      .addScaledVector(vVec, Math.sin(ang) * coilRadius);
    pts.push(pt);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return buildBishopTubeGeometry(curve, totalSamples, isSoftwareGl ? 6 : 8, () => wireRadius);
}

export const SUSPENSION_CORNER_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'suspension_corner',
  shortLabel: 'Suspension & Coilover',
  name: 'Kinematic Suspension, Coilover & Sway Bar',
  category: 'Chassis & Corners',
  description:
    'Live kinematic Double-Wishbone (SLA) A-Arm corner or 4-Link Solid Axle + Panhard track bar with spherical Heim joints, polyurethane bushings, threaded hydraulic coilover shock, live-compressing Bishop helical spring, piggyback reservoir, and anti-roll sway bar with end links.',
  sliders: [
    {
      key: 'suspStyle',
      label: 'Architecture',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Double A-Arm' },
        { value: 1, label: '4-Link Axle' },
      ],
    },
    {
      key: 'reservoirMode',
      label: 'Damper Spec',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Piggyback' },
        { value: 1, label: 'Remote Res' },
        { value: 2, label: 'Ext Bypass' },
      ],
    },
    { key: 'armLength', label: 'Arm / Half-Track', min: 0.34, max: 0.62, step: 0.02, unit: 'm' },
    { key: 'bumpDroop', label: 'Bump / Droop Travel', min: -0.15, max: 0.15, step: 0.01, unit: 'm' },
    { key: 'springCoils', label: 'Coilover Windings', min: 6, max: 14, step: 1 },
    { key: 'shockAngle', label: 'Shock Inclination', min: 6, max: 32, step: 2, unit: '°' },
    { key: 'camberDeg', label: 'Static Camber', min: -6, max: 3, step: 0.5, unit: '°' },
    { key: 'swayBarDia', label: 'Sway Bar Dia', min: 0.014, max: 0.032, step: 0.002, unit: 'm' },
  ],
  presets: [
    {
      id: 'susp_baja_aarm',
      label: 'Baja Long-Travel A-Arm',
      recipe: {
        version: '1.0.0',
        name: 'Baja Long-Travel Double-Wishbone Corner',
        seed: 2500,
        family: 'custom_asset',
        customAssetId: 'suspension_corner',
        presetId: 'susp_baja_aarm',
        geometryParams: {
          suspStyle: 0,
          armLength: 0.52,
          bumpDroop: 0.02,
          springCoils: 10,
          springWire: 0.013,
          shockAngle: 18,
          camberDeg: -1.5,
          swayBarDia: 0.024,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.004, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#5c6675',
          accentColor: '#e59a38',
          roughness: 0.28,
          metalness: 0.88,
          clearcoat: 0.42,
          normalStrength: 0.55,
          wear: 0.2,
          emissiveIntensity: 0.06,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
        physicsParams: { massKg: 28, friction: 0.6, restitution: 0.22, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 460, resonance: 0.82, decaySec: 0.65 },
        vrmAnchors: [
          { id: 'grip_arm', role: 'hand_grip_r', position: [0.35, 0.28, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'susp_gt_sla',
      label: 'GT Track SLA Corner',
      recipe: {
        version: '1.0.0',
        name: 'GT Track Double-Wishbone & Coilover',
        seed: 3300,
        family: 'custom_asset',
        customAssetId: 'suspension_corner',
        presetId: 'susp_gt_sla',
        geometryParams: {
          suspStyle: 0,
          armLength: 0.38,
          bumpDroop: 0.06,
          springCoils: 8,
          springWire: 0.012,
          shockAngle: 12,
          camberDeg: -3.5,
          swayBarDia: 0.028,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.003, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#bcc6d6',
          accentColor: '#e03e3e',
          roughness: 0.18,
          metalness: 0.94,
          clearcoat: 0.68,
          normalStrength: 0.45,
          wear: 0.12,
          emissiveIntensity: 0.05,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.008, autoGround: true },
        physicsParams: { massKg: 19, friction: 0.56, restitution: 0.24, windStrength: 0, damping: 0.24 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 540, resonance: 0.86, decaySec: 0.68 },
        vrmAnchors: [
          { id: 'grip_arm', role: 'hand_grip_r', position: [0.28, 0.24, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'susp_solid_axle_4link',
      label: '4-Link Solid Axle + Panhard',
      recipe: {
        version: '1.0.0',
        name: '4-Link Solid Axle, Panhard & Dual Coilovers',
        seed: 4460,
        family: 'custom_asset',
        customAssetId: 'suspension_corner',
        presetId: 'susp_solid_axle_4link',
        geometryParams: {
          suspStyle: 1,
          armLength: 0.56,
          bumpDroop: 0.0,
          springCoils: 11,
          springWire: 0.014,
          shockAngle: 10,
          camberDeg: 0,
          swayBarDia: 0.024,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#363c46',
          accentColor: '#2596be',
          roughness: 0.38,
          metalness: 0.82,
          clearcoat: 0.32,
          normalStrength: 0.65,
          wear: 0.32,
          emissiveIntensity: 0.06,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 76, friction: 0.68, restitution: 0.16, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 290, resonance: 0.72, decaySec: 0.56 },
        vrmAnchors: [
          { id: 'diff_top', role: 'sit_bone', position: [0, 0.34, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_SuspensionCorner_Asset';

    const g = recipe.geometryParams;
    const isSolidAxle = Math.round(g.suspStyle ?? 0) >= 1;
    const armLen = THREE.MathUtils.clamp(g.armLength ?? 0.52, 0.32, 0.68);
    const bumpDroop = THREE.MathUtils.clamp(g.bumpDroop ?? 0.02, -0.16, 0.16);
    const springCoils = Math.max(5, Math.min(16, Math.round(g.springCoils ?? 10)));
    const springWireR = THREE.MathUtils.clamp(g.springWire ?? 0.013, 0.006, 0.02) * 0.5;
    const shockAngleRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.shockAngle ?? 18, 4, 34));
    const camberRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.camberDeg ?? -1.5, -8, 4));
    const swayBarR = THREE.MathUtils.clamp(g.swayBarDia ?? 0.024, 0.012, 0.036) * 0.5;

    const disposables: Array<{ dispose: () => void }> = [];

    const chromeShaftMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.08, metalness: 0.98 });
    const shockBodyMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.28, metalness: 0.88 });
    const polyMat = new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.58, metalness: 0.06 });
    const castIronMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.68, metalness: 0.72 });
    const heimBallMat = new THREE.MeshStandardMaterial({ color: 0xd5dce6, roughness: 0.18, metalness: 0.96 });
    disposables.push(chromeShaftMat, shockBodyMat, polyMat, castIronMat, heimBallMat);

    // Reusable builders for DOM link tubes, spherical Heim joints, and coilover units
    const tubeGeo = new THREE.CylinderGeometry(0.015, 0.015, 1, isSoftwareGl ? 8 : 12);
    const linkGeo = new THREE.CylinderGeometry(0.007, 0.007, 1, 8);
    const heimHousingGeo = new THREE.TorusGeometry(0.016, 0.0055, 8, 16);
    const heimBallGeo = new THREE.SphereGeometry(0.013, 10, 8);
    const boltGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.044, 8);
    boltGeo.rotateX(Math.PI / 2);
    disposables.push(tubeGeo, linkGeo, heimHousingGeo, heimBallGeo, boltGeo);

    const heimPositionsByParent = new Map<THREE.Group, THREE.Vector3[]>();
    const addHeimJoint = (parent: THREE.Group, pos: THREE.Vector3) => {
      const list = heimPositionsByParent.get(parent) ?? [];
      list.push(pos.clone());
      heimPositionsByParent.set(parent, list);
    };
    const flushHeimJoints = () => {
      const hDummy = new THREE.Object3D();
      for (const [parent, positions] of heimPositionsByParent.entries()) {
        if (positions.length === 0) continue;
        const rings = new THREE.InstancedMesh(heimHousingGeo, materials.accent, positions.length);
        const balls = new THREE.InstancedMesh(heimBallGeo, heimBallMat, positions.length);
        const bolts = new THREE.InstancedMesh(boltGeo, chromeShaftMat, positions.length);
        rings.name = `${parent.name}_HeimHousings`;
        balls.name = `${parent.name}_HeimSpheres`;
        bolts.name = `${parent.name}_HeimBolts`;
        positions.forEach((p, idx) => {
          hDummy.position.copy(p);
          hDummy.rotation.set(0, 0, 0);
          hDummy.scale.set(1, 1, 1);
          hDummy.updateMatrix();
          rings.setMatrixAt(idx, hDummy.matrix);
          balls.setMatrixAt(idx, hDummy.matrix);
          bolts.setMatrixAt(idx, hDummy.matrix);
        });
        rings.instanceMatrix.needsUpdate = true;
        balls.instanceMatrix.needsUpdate = true;
        bolts.instanceMatrix.needsUpdate = true;
        parent.add(rings, balls, bolts);
      }
    };

    const addDomTube = (parent: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, mat = materials.primary, radiusScale = 1) => {
      const m = new THREE.Mesh(tubeGeo, mat);
      const len = Math.max(0.001, alignObjectBetweenPoints(m, a, b));
      m.scale.set(radiusScale, len, radiusScale);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    const addCoiloverAssembly = (
      parent: THREE.Group,
      topMount: THREE.Vector3,
      bottomMount: THREE.Vector3,
      addReservoir: boolean,
    ) => {
      const axis = new THREE.Vector3().subVectors(bottomMount, topMount);
      const totalLen = Math.max(0.24, axis.length());
      const dir = axis.clone().normalize();

      // Upper threaded anodized shock body (54% of nominal length)
      const bodyLen = Math.min(totalLen * 0.62, 0.28);
      const bodyEnd = topMount.clone().addScaledVector(dir, bodyLen);
      const bodyGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 18);
      const shaftGeo = new THREE.CylinderGeometry(0.0095, 0.0095, 1, 14);
      const collarGeo = new THREE.CylinderGeometry(0.041, 0.041, 0.014, 20);
      disposables.push(bodyGeo, shaftGeo, collarGeo);

      const bodyMesh = new THREE.Mesh(bodyGeo, shockBodyMat);
      bodyMesh.scale.y = Math.max(0.001, alignObjectBetweenPoints(bodyMesh, topMount, bodyEnd));
      bodyMesh.castShadow = true;
      parent.add(bodyMesh);

      // Chrome hydraulic damper shaft entering body from lower eyelet
      const shaftMesh = new THREE.Mesh(shaftGeo, chromeShaftMat);
      shaftMesh.scale.y = Math.max(0.001, alignObjectBetweenPoints(shaftMesh, bodyEnd.clone().addScaledVector(dir, -0.05), bottomMount));
      shaftMesh.castShadow = true;
      parent.add(shaftMesh);

      // Dual spring preload collars + lower spring perch
      const springTop = topMount.clone().addScaledVector(dir, 0.075);
      const springBottom = bottomMount.clone().addScaledVector(dir, -0.055);

      const upCollar = new THREE.Mesh(collarGeo, materials.accent);
      alignObjectBetweenPoints(upCollar, springTop.clone().addScaledVector(dir, -0.014), springTop);
      const loPerch = new THREE.Mesh(collarGeo, materials.accent);
      alignObjectBetweenPoints(loPerch, springBottom, springBottom.clone().addScaledVector(dir, 0.014));
      parent.add(upCollar, loPerch);

      // True Parallel-Transport (Bishop) Helical Coil Spring compressing live with bumpDroop!
      const springGeo = createHelicalSpringGeometry(
        springTop,
        springBottom,
        0.038,
        springWireR,
        springCoils,
        isSoftwareGl,
      );
      disposables.push(springGeo);
      const springMesh = new THREE.Mesh(springGeo, materials.accent);
      springMesh.name = 'Coilover_HelicalSpring';
      springMesh.castShadow = true;
      parent.add(springMesh);

      // Heim eyelets at top & bottom of coilover
      addHeimJoint(parent, topMount);
      addHeimJoint(parent, bottomMount);

      // Selectable Damper Reservoir / Bypass Hardware (Piggyback | Remote Braided Res | External Bypass Tubes)
      const resMode = Math.max(0, Math.min(2, Math.round(g.reservoirMode ?? 0)));
      if (addReservoir) {
        const perp = new THREE.Vector3(0, 0, 1);
        const resGeo = new THREE.CylinderGeometry(0.021, 0.021, 1, 14);
        const clickerGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.016, 8);
        disposables.push(resGeo, clickerGeo);

        if (resMode === 1) {
          // Remote Finned Nitrogen Canister mounted off to the side with curved braided stainless hose!
          const resStart = topMount.clone().add(new THREE.Vector3(-0.08, -0.02, -0.14));
          const resEnd = resStart.clone().add(new THREE.Vector3(0, -0.19, 0));
          const resMesh = new THREE.Mesh(resGeo, shockBodyMat);
          resMesh.scale.y = Math.max(0.001, alignObjectBetweenPoints(resMesh, resStart, resEnd));
          resMesh.castShadow = true;
          const clicker = new THREE.Mesh(clickerGeo, materials.accent);
          clicker.position.copy(resStart).add(new THREE.Vector3(0, 0.01, 0));

          const hoseCurve = new THREE.CatmullRomCurve3([
            topMount.clone().addScaledVector(dir, 0.045),
            topMount.clone().add(new THREE.Vector3(-0.04, 0.04, -0.075)),
            resStart.clone().add(new THREE.Vector3(0, -0.015, 0.018)),
          ]);
          const hoseGeo = buildBishopTubeGeometry(hoseCurve, 18, 8, () => 0.0065);
          disposables.push(hoseGeo);
          parent.add(resMesh, clicker, new THREE.Mesh(hoseGeo, chromeShaftMat));
        } else {
          // Piggyback canister + compression adjuster dial
          const resStart = topMount.clone().addScaledVector(dir, 0.03).addScaledVector(perp, -0.056);
          const resEnd = resStart.clone().addScaledVector(dir, 0.175);
          const resMesh = new THREE.Mesh(resGeo, shockBodyMat);
          resMesh.scale.y = Math.max(0.001, alignObjectBetweenPoints(resMesh, resStart, resEnd));
          resMesh.castShadow = true;
          const clicker = new THREE.Mesh(clickerGeo, materials.accent);
          alignObjectBetweenPoints(clicker, resStart.clone().addScaledVector(dir, -0.016), resStart);
          addDomTube(parent, topMount.clone().addScaledVector(dir, 0.05), resStart.clone().addScaledVector(dir, 0.02), materials.accent, 0.6);
          parent.add(resMesh, clicker);

          // Mode 2: Twin External Bypass Valve Tubes with anodized clicker bosses!
          if (resMode === 2) {
            const bypassTubeGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 1, 10);
            disposables.push(bypassTubeGeo);
            for (const zSide of [-0.038, 0.038]) {
              const bpA = topMount.clone().addScaledVector(dir, 0.045).add(new THREE.Vector3(0, 0, zSide));
              const bpB = topMount.clone().addScaledVector(dir, bodyLen * 0.92).add(new THREE.Vector3(0, 0, zSide));
              const bpMesh = new THREE.Mesh(bypassTubeGeo, chromeShaftMat);
              bpMesh.scale.y = Math.max(0.001, alignObjectBetweenPoints(bpMesh, bpA, bpB));
              const valveNut = new THREE.Mesh(clickerGeo, materials.accent);
              valveNut.position.copy(bpA).lerp(bpB, 0.5).add(new THREE.Vector3(0, 0, Math.sign(zSide) * 0.012));
              valveNut.rotation.x = Math.PI / 2;
              parent.add(bpMesh, valveNut);
            }
          }
        }
      }
    };

    const frameTier = new THREE.Group();
    frameTier.name = 'Tier0_FramePickupAndCarrier';
    const armsTier = new THREE.Group();
    armsTier.name = 'Tier1_ControlArmsAndHeimJoints';
    const coiloverTier = new THREE.Group();
    coiloverTier.name = 'Tier2_CoiloverAndSwayBar';

    if (!isSolidAxle) {
      // =========================================================================
      // MODE 0: INDEPENDENT DOUBLE-WISHBONE (SLA) SUSPENSION CORNER
      // =========================================================================
      const baseH = 0.24;
      const lcaInnerY = baseH;
      const ucaInnerY = baseH + 0.24;
      const frameX = -armLen * 0.5;

      // Reference welded frame pickup tower + upper coilover shock hoop
      const towerGeo = new THREE.BoxGeometry(0.09, 0.58, 0.36);
      disposables.push(towerGeo);
      const tower = new THREE.Mesh(towerGeo, castIronMat);
      tower.position.set(frameX - 0.045, baseH + 0.24, 0);
      tower.castShadow = true;
      tower.receiveShadow = true;
      frameTier.add(tower);

      // Solve true circular-arc kinematics for lower & upper control arms under bumpDroop!
      const clampedDy = THREE.MathUtils.clamp(bumpDroop, -armLen * 0.45, armLen * 0.45);
      const lcaHoriz = Math.sqrt(Math.max(0.04, armLen * armLen - clampedDy * clampedDy));
      const lowerBj = new THREE.Vector3(frameX + lcaHoriz, lcaInnerY + clampedDy, 0);

      // Upper arm is 0.78x lower arm (true SLA geometry -> realistic negative camber gain in bump!)
      const uprightH = 0.25;
      const dynCamber = camberRad - clampedDy * 0.22;
      const upperBj = new THREE.Vector3(
        lowerBj.x + Math.sin(dynCamber) * uprightH,
        lowerBj.y + Math.cos(dynCamber) * uprightH,
        0,
      );

      // Frame inner pivot coordinates (front & rear bushings)
      const lcaFront = new THREE.Vector3(frameX, lcaInnerY, 0.15);
      const lcaRear = new THREE.Vector3(frameX, lcaInnerY, -0.15);
      const ucaFront = new THREE.Vector3(frameX + 0.03, ucaInnerY, 0.12);
      const ucaRear = new THREE.Vector3(frameX + 0.03, ucaInnerY, -0.12);

      // Lower A-Arm tubular V-frame + cross brace + Heim joints + Uniball cup
      addDomTube(armsTier, lcaFront, lowerBj, materials.primary, 1.15);
      addDomTube(armsTier, lcaRear, lowerBj, materials.primary, 1.15);
      addDomTube(
        armsTier,
        lcaFront.clone().lerp(lowerBj, 0.52),
        lcaRear.clone().lerp(lowerBj, 0.52),
        materials.secondary,
        0.85,
      );
      addHeimJoint(armsTier, lcaFront);
      addHeimJoint(armsTier, lcaRear);
      addHeimJoint(armsTier, lowerBj);

      // Upper A-Arm tubular V-frame + Heim joints + Uniball cup
      addDomTube(armsTier, ucaFront, upperBj, materials.primary, 0.92);
      addDomTube(armsTier, ucaRear, upperBj, materials.primary, 0.92);
      addHeimJoint(armsTier, ucaFront);
      addHeimJoint(armsTier, ucaRear);
      addHeimJoint(armsTier, upperBj);

      // Outboard upright carrier spindle block (connects upper & lower ball joints cleanly)
      const uprightBlockGeo = new THREE.BoxGeometry(0.068, uprightH + 0.04, 0.095);
      const spindleStubGeo = new THREE.CylinderGeometry(0.026, 0.028, 0.08, 18);
      spindleStubGeo.rotateZ(Math.PI / 2);
      disposables.push(uprightBlockGeo, spindleStubGeo);

      const carrier = new THREE.Group();
      carrier.position.copy(lowerBj).lerp(upperBj, 0.5);
      carrier.rotation.z = -dynCamber;
      const carrierBody = new THREE.Mesh(uprightBlockGeo, materials.secondary);
      carrierBody.castShadow = true;
      const stub = new THREE.Mesh(spindleStubGeo, chromeShaftMat);
      stub.position.x = 0.06;
      carrier.add(carrierBody, stub);
      frameTier.add(carrier);

      // Coilover Shock Assembly inclined at exact shockAngleRad from LCA shock tab to upper tower!
      const shockBottom = lcaFront.clone().lerp(lowerBj, 0.62);
      shockBottom.z = 0;
      shockBottom.y += 0.028;
      const shockHeightNominal = 0.44;
      const shockTop = new THREE.Vector3(
        frameX + Math.max(0.03, (shockBottom.x - frameX) - Math.sin(shockAngleRad) * shockHeightNominal),
        lcaInnerY + shockHeightNominal * Math.cos(shockAngleRad),
        0,
      );
      addCoiloverAssembly(coiloverTier, shockTop, shockBottom, true);

      // Anti-Roll Sway Bar + Poly D-Bushings + Articulated Heim End Link
      const swayZ = 0.22;
      const swayY = lcaInnerY + 0.14;
      const swayP0 = new THREE.Vector3(frameX - 0.02, swayY, swayZ - 0.36);
      const swayP1 = new THREE.Vector3(frameX + 0.04, swayY, swayZ);
      const swayArmTip = new THREE.Vector3(frameX + armLen * 0.55, swayY + clampedDy * 0.55, swayZ);
      const swayCurve = new THREE.CatmullRomCurve3([swayP0, swayP1, swayArmTip], false, 'centripetal', 0.15);
      const swayGeo = buildBishopTubeGeometry(swayCurve, 26, 10, () => swayBarR);
      const dBushGeo = new THREE.BoxGeometry(0.048, 0.048, 0.042);
      disposables.push(swayGeo, dBushGeo);

      const swayMesh = new THREE.Mesh(swayGeo, materials.secondary);
      swayMesh.name = 'Suspension_SwayBar';
      swayMesh.castShadow = true;
      coiloverTier.add(swayMesh);

      const dBush1 = new THREE.Mesh(dBushGeo, polyMat);
      dBush1.position.set(frameX + 0.01, swayY, swayZ - 0.1);
      const dBush2 = new THREE.Mesh(dBushGeo, polyMat);
      dBush2.position.set(frameX + 0.01, swayY, swayZ - 0.28);
      coiloverTier.add(dBush1, dBush2);

      // Articulated sway-bar end link connecting sway arm tip to lower control arm
      const lcaLinkTab = lcaFront.clone().lerp(lowerBj, 0.58);
      const endLink = new THREE.Mesh(linkGeo, chromeShaftMat);
      endLink.scale.y = Math.max(0.001, alignObjectBetweenPoints(endLink, swayArmTip, lcaLinkTab));
      coiloverTier.add(endLink);
      addHeimJoint(coiloverTier, swayArmTip);
      addHeimJoint(coiloverTier, lcaLinkTab);
    } else {
      // =========================================================================
      // MODE 1: SOLID AXLE HOUSING + 4-LINK BARS + PANHARD TRACK BAR + DUAL COILOVERS
      // =========================================================================
      const halfAxle = armLen * 1.15;
      const axleY = 0.24 + bumpDroop;

      // Cast differential pumpkin housing + bolted cover + pinion yoke + heavy steel axle tubes
      const diffGeo = new THREE.SphereGeometry(0.125, 18, 14);
      const diffCoverGeo = new THREE.CylinderGeometry(0.105, 0.115, 0.042, 16);
      diffCoverGeo.rotateX(Math.PI / 2);
      const axleTubeGeo = new THREE.CylinderGeometry(0.044, 0.044, halfAxle * 2, 18);
      axleTubeGeo.rotateZ(Math.PI / 2);
      const hubFlangeGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.028, 22);
      hubFlangeGeo.rotateZ(Math.PI / 2);
      disposables.push(diffGeo, diffCoverGeo, axleTubeGeo, hubFlangeGeo);

      const diffX = -halfAxle * 0.12;
      const diffMesh = new THREE.Mesh(diffGeo, castIronMat);
      diffMesh.position.set(diffX, axleY, 0);
      diffMesh.castShadow = true;
      const diffCover = new THREE.Mesh(diffCoverGeo, materials.accent);
      diffCover.position.set(diffX, axleY, 0.115);
      const axleTube = new THREE.Mesh(axleTubeGeo, castIronMat);
      axleTube.position.set(0, axleY, 0);
      axleTube.castShadow = true;
      frameTier.add(diffMesh, diffCover, axleTube);

      for (const side of [-1, 1]) {
        const fl = new THREE.Mesh(hubFlangeGeo, materials.secondary);
        fl.position.set(side * (halfAxle + 0.014), axleY, 0);
        frameTier.add(fl);
      }

      // Reference chassis crossmember beam forward of axle (z = -0.58)
      const frameZ = -0.58;
      const crossGeo = new THREE.BoxGeometry(halfAxle * 1.65, 0.085, 0.09);
      disposables.push(crossGeo);
      const frameCross = new THREE.Mesh(crossGeo, castIronMat);
      frameCross.position.set(0, 0.28, frameZ);
      frameTier.add(frameCross);

      // 4-Link Bars (2 Lower trailing arms + 2 Triangulated Upper link bars with Heim joints)
      for (const side of [-1, 1]) {
        const loFrame = new THREE.Vector3(side * halfAxle * 0.62, 0.24, frameZ);
        const loAxle = new THREE.Vector3(side * halfAxle * 0.68, axleY - 0.05, -0.02);
        addDomTube(armsTier, loFrame, loAxle, materials.primary, 1.15);
        addHeimJoint(armsTier, loFrame);
        addHeimJoint(armsTier, loAxle);

        const upFrame = new THREE.Vector3(side * halfAxle * 0.44, 0.36, frameZ);
        const upAxle = new THREE.Vector3(side * halfAxle * 0.24, axleY + 0.1, -0.02);
        addDomTube(armsTier, upFrame, upAxle, materials.primary, 0.92);
        addHeimJoint(armsTier, upFrame);
        addHeimJoint(armsTier, upAxle);

        // Twin hydraulic coilovers mounted atop axle spring perches
        const perch = new THREE.Vector3(side * halfAxle * 0.72, axleY + 0.055, 0.03);
        const shockTop = new THREE.Vector3(
          side * (halfAxle * 0.72 - Math.sin(shockAngleRad) * 0.36),
          0.66,
          0.03,
        );
        addCoiloverAssembly(coiloverTier, shockTop, perch, false);
      }

      // Diagonal Panhard Track Bar (lateral axle locator)
      const panhardFrame = new THREE.Vector3(-halfAxle * 0.78, 0.44, -0.08);
      const panhardAxle = new THREE.Vector3(halfAxle * 0.66, axleY + 0.04, -0.08);
      addDomTube(armsTier, panhardFrame, panhardAxle, materials.accent, 0.95);
      addHeimJoint(armsTier, panhardFrame);
      addHeimJoint(armsTier, panhardAxle);

      // Rear Anti-Roll Sway Bar + End Links
      const sbY = 0.46;
      const sbZ = -0.22;
      const sbGeo = new THREE.CylinderGeometry(swayBarR, swayBarR, halfAxle * 1.45, 12);
      sbGeo.rotateZ(Math.PI / 2);
      disposables.push(sbGeo);
      const sbMesh = new THREE.Mesh(sbGeo, materials.secondary);
      sbMesh.position.set(0, sbY, sbZ);
      coiloverTier.add(sbMesh);
      for (const side of [-1, 1]) {
        const sbTip = new THREE.Vector3(side * halfAxle * 0.72, sbY, sbZ + 0.16);
        addDomTube(coiloverTier, new THREE.Vector3(side * halfAxle * 0.72, sbY, sbZ), sbTip, materials.secondary, 0.75);
        const axTab = new THREE.Vector3(side * halfAxle * 0.72, axleY + 0.04, -0.04);
        const link = new THREE.Mesh(linkGeo, chromeShaftMat);
        link.scale.y = Math.max(0.001, alignObjectBetweenPoints(link, sbTip, axTab));
        coiloverTier.add(link);
        addHeimJoint(coiloverTier, sbTip);
      }
    }

    flushHeimJoints();
    root.add(frameTier, armsTier, coiloverTier);

    const applyExplode = (explodeM: number) => {
      armsTier.position.z = explodeM * 0.65;
      coiloverTier.position.y = explodeM * 0.95;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Kinematic Double-Wishbone / Solid Axle Suspension + Coilover
  const isSolidAxle = Math.round(params.suspStyle ?? 0) >= 1;
  const armLen = params.armLength ?? 0.52;
  const bumpDroop = THREE.MathUtils.clamp(params.bumpDroop ?? 0.02, -0.16, 0.16);
  const springCoils = Math.max(5, Math.min(16, Math.round(params.springCoils ?? 10)));
  const springWireR = (params.springWire ?? 0.013) * 0.5;
  const shockAngleRad = THREE.MathUtils.degToRad(params.shockAngle ?? 18);
  const camberRad = THREE.MathUtils.degToRad(params.camberDeg ?? -1.5);

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.1, metalness: 0.98 });
  const shockMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.28, metalness: 0.88 });
  disposables.push(chromeMat, shockMat);

  const tubeGeo = new THREE.CylinderGeometry(0.015, 0.015, 1, 12);
  disposables.push(tubeGeo);
  const align = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
    const d = new THREE.Vector3().subVectors(b, a);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.set(1, Math.max(0.001, d.length()), 1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };

  if (!isSolidAxle) {
    const baseH = 0.24;
    const frameX = -armLen * 0.5;
    const horiz = Math.sqrt(Math.max(0.04, armLen * armLen - bumpDroop * bumpDroop));
    const lowerBj = new THREE.Vector3(frameX + horiz, baseH + bumpDroop, 0);
    const dynCamber = camberRad - bumpDroop * 0.22;
    const upperBj = new THREE.Vector3(lowerBj.x + Math.sin(dynCamber) * 0.25, lowerBj.y + Math.cos(dynCamber) * 0.25, 0);

    for (const [a, b] of [
      [new THREE.Vector3(frameX, baseH, 0.15), lowerBj],
      [new THREE.Vector3(frameX, baseH, -0.15), lowerBj],
      [new THREE.Vector3(frameX + 0.03, baseH + 0.24, 0.12), upperBj],
      [new THREE.Vector3(frameX + 0.03, baseH + 0.24, -0.12), upperBj],
    ] as [THREE.Vector3, THREE.Vector3][]) {
      const m = new THREE.Mesh(tubeGeo, primaryMat);
      align(m, a, b);
      root.add(m);
    }

    // Coilover body + damper shaft + helical coil spring
    const shockBot = new THREE.Vector3(frameX + horiz * 0.62, baseH + bumpDroop * 0.62 + 0.03, 0);
    const shockTop = new THREE.Vector3(frameX + 0.08, baseH + 0.44 * Math.cos(shockAngleRad), 0);
    const body = new THREE.Mesh(tubeGeo, shockMat);
    align(body, shockTop, shockTop.clone().lerp(shockBot, 0.58));
    body.scale.x = body.scale.z = 1.65;
    const shaft = new THREE.Mesh(tubeGeo, chromeMat);
    align(shaft, shockTop.clone().lerp(shockBot, 0.5), shockBot);
    shaft.scale.x = shaft.scale.z = 0.65;
    root.add(body, shaft);

    const sPts: THREE.Vector3[] = [];
    const sAxis = new THREE.Vector3().subVectors(shockBot, shockTop);
    const sDir = sAxis.clone().normalize();
    const uV = new THREE.Vector3().crossVectors(sDir, new THREE.Vector3(0, 0, 1)).normalize();
    const vV = new THREE.Vector3().crossVectors(sDir, uV).normalize();
    for (let i = 0; i <= springCoils * 12; i++) {
      const t = i / (springCoils * 12);
      const a = t * springCoils * Math.PI * 2;
      sPts.push(
        shockTop
          .clone()
          .addScaledVector(sAxis, 0.14 + t * 0.72)
          .addScaledVector(uV, Math.cos(a) * 0.038)
          .addScaledVector(vV, Math.sin(a) * 0.038),
      );
    }
    const springGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sPts), springCoils * 12, springWireR, 8, false);
    disposables.push(springGeo);
    root.add(new THREE.Mesh(springGeo, accentMat));
  } else {
    const axleGeo = new THREE.CylinderGeometry(0.044, 0.044, armLen * 2.3, 18);
    axleGeo.rotateZ(Math.PI / 2);
    const diffGeo = new THREE.SphereGeometry(0.125, 16, 12);
    disposables.push(axleGeo, diffGeo);
    const axle = new THREE.Mesh(axleGeo, secondaryMat);
    axle.position.y = 0.24 + bumpDroop;
    const diff = new THREE.Mesh(diffGeo, primaryMat);
    diff.position.set(-armLen * 0.12, 0.24 + bumpDroop, 0);
    root.add(axle, diff);
  }

  const update = (_dt: number, _elapsed: number) => {};`,
};
