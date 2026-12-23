import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  buildBishopTube,
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createDaVinciMonitorTexture,
  createMedicalMaterials,
  groundMedicalGroup,
} from './medicalShared';

/**
 * 11. da VINCI SURGICAL ROBOT SYSTEM (med_davinci_robot_v1)
 * Archetype 0: da Vinci Xi 4-Arm Patient-Side Surgical Cart (Overhanging Boom + 4 Converging EndoWrist Arms)
 * Archetype 1: Full da Vinci Operating Suite (4-Arm Patient Cart + Surgeon Master Console + Fiber Umbilical)
 * Archetype 2: da Vinci Surgeon Master Console & 3D HD Firefly Vision Cart Tower
 */
export function buildDaVinciRobotAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const boomHeight = THREE.MathUtils.clamp(g.boomHeight ?? 0.55, 0, 1);
  const armSpread = THREE.MathUtils.clamp(g.armSpread ?? 0.5, 0, 1);
  const activeMotion = (g.activeMotion ?? 1) >= 0.5;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const mats = createMedicalMaterials(
    recipe.materialParams.baseColor || '#f1f5f9',
    recipe.materialParams.accentColor || '#0ea5e9',
    disposables,
  );

  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 1.85,
    roughness: 0.16,
    metalness: 0.1,
  });
  disposables.push(cyanGlowMat);

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.28,
    metalness: 0.82,
  });
  disposables.push(titaniumMat);

  const yellowPedalMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.35,
    metalness: 0.1,
  });
  disposables.push(yellowPedalMat);

  const root = new THREE.Group();
  root.name = 'med_davinci_robot_root';

  const animatedArms: Array<{ pivot: THREE.Group; basePitch: number; baseYaw: number; phase: number }> = [];
  const animatedGrips: Array<{ grip: THREE.Group; baseY: number; phase: number }> = [];
  const tmpObj = new THREE.Object3D();

  /**
   * Builds the iconic 4-Arm da Vinci Xi Patient-Side Surgical Cart.
   */
  const addPatientCart = (offsetX: number, offsetZ: number) => {
    const cart = new THREE.Group();
    cart.name = 'davinci_patient_side_cart';
    cart.position.set(offsetX, 0, offsetZ);

    // 1. Heavy sculpted counterbalanced mobile base + 4 instanced locking casters
    const baseChassis = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.82, 0.15, 0.92, 0.036, 2)),
      mats.whiteAbs,
    );
    baseChassis.position.set(0, 0.145, -0.06);
    baseChassis.castShadow = true;
    baseChassis.receiveShadow = true;
    cart.add(baseChassis);

    const bumperSkirt = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.86, 0.055, 0.96, 0.02, 2)),
      mats.darkRubber,
    );
    bumperSkirt.position.set(0, 0.09, -0.06);
    cart.add(bumperSkirt);

    const casterGeo = track(createChamferedCylinderGeometry(0.052, 0.052, 0.044, 16, 0.008)).rotateZ(Math.PI * 0.5);
    const castersInst = new THREE.InstancedMesh(casterGeo, mats.darkRubber, 4);
    const casterPos: Array<[number, number]> = [
      [-0.31, -0.38],
      [0.31, -0.38],
      [-0.31, 0.26],
      [0.31, 0.26],
    ];
    casterPos.forEach(([cx, cz], idx) => {
      tmpObj.position.set(cx, 0.052, cz);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.updateMatrix();
      castersInst.setMatrixAt(idx, tmpObj.matrix);
    });
    castersInst.instanceMatrix.needsUpdate = true;
    cart.add(castersInst);

    // 2. Motorized Rear Vertical Lift Column + Chrome Linear Guide Rail
    const colH = 1.38 + boomHeight * 0.2;
    const columnBody = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.36, colH, 0.34, 0.042, 2)),
      mats.whiteAbs,
    );
    columnBody.position.set(0, 0.21 + colH * 0.5, -0.26);
    columnBody.castShadow = true;
    columnBody.receiveShadow = true;
    cart.add(columnBody);

    const linearRail = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.11, colH - 0.14, 0.05, 0.01, 1)),
      titaniumMat,
    );
    linearRail.position.set(0, 0.21 + colH * 0.5, -0.085);
    cart.add(linearRail);

    // 3. Cantilevered Overhead Boom + Rotating 4-Arm Turret Carousel + Glowing Cyan Halo
    const boomY = 0.21 + colH - 0.06;
    const boomArm = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.24, 0.17, 0.88, 0.032, 2)),
      mats.whiteAbs,
    );
    boomArm.position.set(0, boomY, 0.14);
    boomArm.castShadow = true;
    cart.add(boomArm);

    const turretZ = 0.56;
    const turretHub = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.24, 0.22, 0.13, 28, 0.018)),
      mats.whiteAbs,
    );
    turretHub.position.set(0, boomY - 0.06, turretZ);
    turretHub.castShadow = true;
    cart.add(turretHub);

    const turretHalo = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.232, 0.012, 10, 32)).rotateX(Math.PI * 0.5),
      cyanGlowMat,
    );
    turretHalo.position.set(0, boomY - 0.115, turretZ);
    cart.add(turretHalo);

    // 4. Four Articulated Multi-Joint Robotic Surgical Arms converging to RCM Surgical Target
    const spreadRad = 0.48 + armSpread * 0.44;
    const armAngles = [-spreadRad * 1.15, -spreadRad * 0.38, spreadRad * 0.38, spreadRad * 1.15];
    const rcmTarget = new THREE.Vector3(0, 0.68 + boomHeight * 0.1, turretZ + 0.34);

    // Instanced titanium joint drums & cyan status collars (8 joints = only 2 draw calls!)
    const jointDrumGeo = track(createChamferedCylinderGeometry(0.044, 0.044, 0.095, 16, 0.008));
    const jointGlowGeo = track(new THREE.TorusGeometry(0.046, 0.006, 8, 18)).rotateX(Math.PI * 0.5);
    const jointDrumsInst = new THREE.InstancedMesh(jointDrumGeo, titaniumMat, 8);
    const jointGlowsInst = new THREE.InstancedMesh(jointGlowGeo, cyanGlowMat, 8);
    let jIdx = 0;

    // Shared geometries across all 4 arms
    const upperLinkGeo = track(createChamferedBoxGeometry(0.072, 0.068, 0.34, 0.016, 2));
    const forearmGeo = track(createChamferedBoxGeometry(0.056, 0.36, 0.058, 0.014, 2));
    const carriageGeo = track(createChamferedBoxGeometry(0.044, 0.38, 0.052, 0.01, 2));
    const cannulaGeo = track(new THREE.CylinderGeometry(0.0052, 0.0044, 0.44, 10));
    const wristTipGeo = track(createChamferedBoxGeometry(0.014, 0.032, 0.014, 0.003, 1));

    armAngles.forEach((az, i) => {
      const mountR = 0.2;
      const mx = Math.sin(az) * mountR;
      const mz = turretZ + Math.cos(az) * mountR;
      const my = boomY - 0.12;

      // Record shoulder rotary drum
      tmpObj.position.set(mx, my, mz);
      tmpObj.rotation.set(0, az, 0);
      tmpObj.updateMatrix();
      jointDrumsInst.setMatrixAt(jIdx, tmpObj.matrix);
      jointGlowsInst.setMatrixAt(jIdx, tmpObj.matrix);
      jIdx++;

      // Elbow world position radiating cleanly outward & down
      const elbowR = 0.42 + armSpread * 0.1;
      const ex = Math.sin(az) * elbowR;
      const ez = turretZ + Math.cos(az) * elbowR;
      const ey = my - 0.15;

      tmpObj.position.set(ex, ey, ez);
      tmpObj.rotation.set(0, az, 0);
      tmpObj.updateMatrix();
      jointDrumsInst.setMatrixAt(jIdx, tmpObj.matrix);
      jointGlowsInst.setMatrixAt(jIdx, tmpObj.matrix);
      jIdx++;

      // Upper arm boom link connecting shoulder -> elbow
      const upperMesh = new THREE.Mesh(upperLinkGeo, mats.whiteAbs);
      upperMesh.position.set((mx + ex) * 0.5, (my + ey) * 0.5, (mz + ez) * 0.5);
      upperMesh.lookAt(new THREE.Vector3(offsetX + ex, ey, offsetZ + ez));
      upperMesh.castShadow = true;
      cart.add(upperMesh);

      // Articulated forearm + EndoWrist Instrument Carriage pivot at elbow
      const armPivot = new THREE.Group();
      armPivot.name = `davinci_robotic_arm_${i + 1}`;
      armPivot.position.set(ex, ey, ez);

      // Compute exact convergence vector from elbow down to RCM surgical target
      const wristPos = new THREE.Vector3(ex * 0.72, ey - 0.28, ez + 0.04);
      const forearmMesh = new THREE.Mesh(forearmGeo, mats.whiteAbs);
      forearmMesh.position.set((wristPos.x - ex) * 0.5, -0.15, (wristPos.z - ez) * 0.5);
      forearmMesh.rotation.z = -Math.sin(az) * 0.24;
      forearmMesh.castShadow = true;
      armPivot.add(forearmMesh);

      // Precision sterile EndoWrist insertion carriage aligned cleanly toward RCM surgical port!
      const carriageGroup = new THREE.Group();
      carriageGroup.position.set(wristPos.x - ex, -0.28, wristPos.z - ez);

      const dirToRcm = new THREE.Vector3()
        .subVectors(rcmTarget, new THREE.Vector3(wristPos.x, wristPos.y, wristPos.z))
        .normalize();
      const alignQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dirToRcm);
      carriageGroup.quaternion.copy(alignQ);

      const carriageRail = new THREE.Mesh(carriageGeo, mats.darkRubber);
      carriageRail.position.set(0, 0.06, -0.02);
      carriageRail.castShadow = true;
      carriageGroup.add(carriageRail);

      const cannula = new THREE.Mesh(cannulaGeo, mats.chrome);
      cannula.position.set(0, -0.18, 0.01);
      cannula.castShadow = true;
      carriageGroup.add(cannula);

      // Distinct EndoWrist tip (Arm 2 = glowing 3D HD stereoscopic endoscope, others = articulated surgical jaws)
      const tipMat = i === 1 ? cyanGlowMat : i === 2 ? mats.accentMedical : titaniumMat;
      const tipMesh = new THREE.Mesh(wristTipGeo, tipMat);
      tipMesh.position.set(0, -0.41, 0.01);
      carriageGroup.add(tipMesh);

      armPivot.add(carriageGroup);
      cart.add(armPivot);
      animatedArms.push({
        pivot: armPivot,
        basePitch: armPivot.rotation.x,
        baseYaw: armPivot.rotation.y,
        phase: i * 1.45,
      });
    });

    jointDrumsInst.instanceMatrix.needsUpdate = true;
    jointGlowsInst.instanceMatrix.needsUpdate = true;
    cart.add(jointDrumsInst, jointGlowsInst);

    root.add(cart);
  };

  /**
   * Builds the Ergonomic da Vinci Surgeon Master Console (3D Stereo Viewer + Master Grips + Foot Pedals).
   */
  const addSurgeonConsole = (offsetX: number, offsetZ: number, rotY: number) => {
    const consoleG = new THREE.Group();
    consoleG.name = 'davinci_surgeon_master_console';
    consoleG.position.set(offsetX, 0, offsetZ);
    consoleG.rotation.y = rotY;

    // Contoured floor pedestal + dark recessed footwell
    const baseFoot = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.84, 0.1, 0.86, 0.024, 2)),
      mats.whiteAbs,
    );
    baseFoot.position.set(0, 0.05, 0);
    baseFoot.castShadow = true;
    baseFoot.receiveShadow = true;
    consoleG.add(baseFoot);

    // Side structural pillars + curved rear housing enclosing the ergonomic surgeon bay
    const mainCabinet = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.82, 1.32, 0.44, 0.036, 2)),
      mats.whiteAbs,
    );
    mainCabinet.position.set(0, 0.74, -0.2);
    mainCabinet.castShadow = true;
    mainCabinet.receiveShadow = true;
    consoleG.add(mainCabinet);

    // Dark recessed optical & master-controller interior cavity
    const innerBay = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.66, 0.48, 0.28, 0.02, 2)),
      mats.darkRubber,
    );
    innerBay.position.set(0, 0.94, 0.06);
    consoleG.add(innerBay);

    // Iconic Tilted 3D HD Binocular Stereo Viewer Hood (forehead rest + glowing dual optical eyepieces!)
    const viewerHood = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.54, 0.28, 0.34, 0.036, 2)),
      mats.whiteAbs,
    );
    viewerHood.position.set(0, 1.28, 0.12);
    viewerHood.rotation.x = 0.28;
    viewerHood.castShadow = true;
    consoleG.add(viewerHood);

    const eyepieceGeo = track(createChamferedCylinderGeometry(0.028, 0.032, 0.04, 16, 0.005)).rotateX(Math.PI * 0.5);
    const eyepiecesInst = new THREE.InstancedMesh(eyepieceGeo, cyanGlowMat, 2);
    for (let s = 0; s < 2; s++) {
      tmpObj.position.set(s === 0 ? -0.055 : 0.055, 1.25, 0.28);
      tmpObj.rotation.set(0.28, 0, 0);
      tmpObj.updateMatrix();
      eyepiecesInst.setMatrixAt(s, tmpObj.matrix);
    }
    eyepiecesInst.instanceMatrix.needsUpdate = true;
    consoleG.add(eyepiecesInst);

    // Ergonomic Padded Forearm Rest Bar across front of surgeon console
    const armRestBar = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.76, 0.058, 0.14, 0.022, 2)),
      mats.darkRubber,
    );
    armRestBar.position.set(0, 0.84, 0.28);
    armRestBar.castShadow = true;
    consoleG.add(armRestBar);

    // Twin Articulated Master Telemanipulator Finger-Pinch Grips positioned cleanly above forearm rest
    const gripGeo = track(createChamferedCylinderGeometry(0.02, 0.016, 0.14, 14, 0.005));
    const gimbalRingGeo = track(new THREE.TorusGeometry(0.028, 0.0055, 8, 18));
    for (const sx of [-1, 1]) {
      const mg = new THREE.Group();
      mg.position.set(sx * 0.17, 0.96, 0.24);
      const gripMesh = new THREE.Mesh(gripGeo, mats.chrome);
      gripMesh.rotation.z = sx * 0.42;
      gripMesh.rotation.x = 0.32;
      mg.add(gripMesh);
      const ringMesh = new THREE.Mesh(gimbalRingGeo, cyanGlowMat);
      ringMesh.position.set(sx * 0.018, -0.032, 0.026);
      ringMesh.rotation.y = sx * 0.4;
      mg.add(ringMesh);
      consoleG.add(mg);
      animatedGrips.push({ grip: mg, baseY: 0.96, phase: sx < 0 ? 0 : Math.PI * 0.65 });
    }

    // Surgical Foot-Pedal Array (blue coag + yellow cut + gray camera/clutch pedals)
    const pedalTray = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.62, 0.034, 0.24, 0.008, 1)),
      mats.darkRubber,
    );
    pedalTray.position.set(0, 0.115, 0.24);
    pedalTray.rotation.x = 0.22;
    consoleG.add(pedalTray);

    const bluePedal = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.11, 0.028, 0.15, 0.006, 1)),
      mats.accentMedical,
    );
    bluePedal.position.set(-0.14, 0.14, 0.24);
    bluePedal.rotation.x = 0.25;
    consoleG.add(bluePedal);

    const yellowPedal = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.11, 0.028, 0.15, 0.006, 1)),
      yellowPedalMat,
    );
    yellowPedal.position.set(0.14, 0.14, 0.24);
    yellowPedal.rotation.x = 0.25;
    consoleG.add(yellowPedal);

    root.add(consoleG);
  };

  /**
   * Builds the da Vinci 3D HD Vision Side Cart Tower with glowing endoscopic surgical monitor.
   */
  const addVisionCart = (offsetX: number, offsetZ: number) => {
    const vc = new THREE.Group();
    vc.name = 'davinci_vision_side_cart';
    vc.position.set(offsetX, 0, offsetZ);

    const tower = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.58, 1.24, 0.56, 0.028, 2)),
      mats.whiteAbs,
    );
    tower.position.set(0, 0.68, 0);
    tower.castShadow = true;
    tower.receiveShadow = true;
    vc.add(tower);

    // ESU & Vision Processor Dark Rack Bay + 3 Instanced Surgical Processor Modules & Cyan Status Bars
    const rackBay = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.48, 0.78, 0.04, 0.008, 1)),
      mats.darkRubber,
    );
    rackBay.position.set(0, 0.72, 0.27);
    vc.add(rackBay);

    const modGeo = track(createChamferedBoxGeometry(0.42, 0.16, 0.032, 0.006, 1));
    const modLedGeo = track(createChamferedBoxGeometry(0.14, 0.014, 0.014, 0.003, 1));
    const rackModsInst = new THREE.InstancedMesh(modGeo, titaniumMat, 3);
    const rackLedsInst = new THREE.InstancedMesh(modLedGeo, cyanGlowMat, 3);
    [0.98, 0.74, 0.5].forEach((ry, idx) => {
      tmpObj.position.set(0, ry, 0.285);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.updateMatrix();
      rackModsInst.setMatrixAt(idx, tmpObj.matrix);

      tmpObj.position.set(-0.1, ry + 0.03, 0.302);
      tmpObj.updateMatrix();
      rackLedsInst.setMatrixAt(idx, tmpObj.matrix);
    });
    rackModsInst.instanceMatrix.needsUpdate = true;
    rackLedsInst.instanceMatrix.needsUpdate = true;
    vc.add(rackModsInst, rackLedsInst);

    const ledStrip = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.44, 0.018, 0.02, 0.004, 1)),
      cyanGlowMat,
    );
    ledStrip.position.set(0, 1.18, 0.28);
    vc.add(ledStrip);

    // Overhead Articulated 3D HD Surgical Touchscreen Monitor
    const monArm = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.024, 0.028, 0.36, 12, 0.004)),
      titaniumMat,
    );
    monArm.position.set(0, 1.46, -0.04);
    vc.add(monArm);

    const monBezel = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.68, 0.44, 0.048, 0.014, 2)),
      mats.darkRubber,
    );
    monBezel.position.set(0, 1.66, 0.02);
    monBezel.rotation.x = -0.08;
    monBezel.castShadow = true;
    vc.add(monBezel);

    const monTex = createDaVinciMonitorTexture(disposables);
    const monMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: monTex ?? undefined,
      emissive: '#ffffff',
      emissiveMap: monTex ?? undefined,
      emissiveIntensity: 0.9,
      roughness: 0.18,
    });
    disposables.push(monMat);
    const monScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(0.61, 0.37)), monMat);
    monScreen.position.set(0, 1.662, 0.048);
    monScreen.rotation.x = -0.08;
    vc.add(monScreen);

    root.add(vc);
  };

  if (archetype === 0) {
    addPatientCart(0, 0);
  } else if (archetype === 1) {
    addPatientCart(-0.74, 0);
    addSurgeonConsole(0.76, 0.06, -0.28);
    // Armored fiber-optic umbilical cable linking Patient Cart <-> Surgeon Console
    const umbPts = [
      new THREE.Vector3(-0.4, 0.06, -0.2),
      new THREE.Vector3(-0.08, 0.022, -0.42),
      new THREE.Vector3(0.32, 0.022, -0.34),
      new THREE.Vector3(0.58, 0.06, -0.14),
    ];
    root.add(new THREE.Mesh(track(buildBishopTube(umbPts, 0.018, 24, 10, true)), mats.darkRubber));
  } else {
    addSurgeonConsole(-0.46, 0, 0.12);
    addVisionCart(0.54, -0.08);
  }

  groundMedicalGroup(root);

  const vrmAnchors: VrmAnchor[] =
    archetype === 0
      ? [
          {
            id: 'VRM_Inspect_Target',
            role: 'look_target',
            label: 'RCM Surgical Convergence Field',
            position: [0, 0.92, 0.9],
            rotationEuler: [0, 0, 0],
          },
          {
            id: 'VRM_Hand_Grip_R',
            role: 'hand_grip_r',
            label: 'Patient Cart Positioning Handle',
            position: [0.22, 1.12, -0.44],
            rotationEuler: [0, 0, 0],
          },
        ]
      : [
          {
            id: 'VRM_Sit_Target',
            role: 'sit_bone',
            label: 'Surgeon Console Stool Position',
            position: [archetype === 1 ? 0.88 : -0.42, 0.56, 0.62],
            rotationEuler: [0, Math.PI, 0],
          },
          {
            id: 'VRM_Hand_Grip_L',
            role: 'hand_grip_l',
            label: 'Left Master Telemanipulator Grip',
            position: [archetype === 1 ? 0.6 : -0.62, 0.94, 0.22],
            rotationEuler: [0, 0, 0],
          },
          {
            id: 'VRM_Hand_Grip_R',
            role: 'hand_grip_r',
            label: 'Right Master Telemanipulator Grip',
            position: [archetype === 1 ? 0.92 : -0.3, 0.94, 0.22],
            rotationEuler: [0, 0, 0],
          },
        ];

  const partSockets: PartSocket[] = [
    {
      id: 'med_davinci_or_table_dock',
      socketId: 'med_davinci_or_table_dock',
      role: 'plug',
      label: 'da Vinci OR Bed / Table Docking Zone',
      protocol: 'da Vinci Patient-Side Surgical Cart Docking',
      position: archetype === 2 ? [0.54, 0.12, 0.32] : [archetype === 1 ? -0.68 : 0, 0.12, 0.68],
      axis: [1, 0, 0],
      rotationEuler: [0, Math.PI / 2, 0],
      connectsToId: 'med_hospital_bed_v1',
    },
  ];

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: activeMotion,
    update: (_dt, elapsed) => {
      if (!activeMotion) return;
      for (const a of animatedArms) {
        a.pivot.rotation.x = a.basePitch + Math.sin(elapsed * 1.15 + a.phase) * 0.045;
        a.pivot.rotation.y = a.baseYaw + Math.cos(elapsed * 0.9 + a.phase) * 0.04;
      }
      for (const mg of animatedGrips) {
        mg.grip.position.y = mg.baseY + Math.sin(elapsed * 1.6 + mg.phase) * 0.018;
        mg.grip.rotation.x = Math.cos(elapsed * 1.3 + mg.phase) * 0.16;
      }
      cyanGlowMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 2.2) * 0.28;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
