import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { computeSolidAssetBox } from '../../physics/colliders';
import { hash01 } from '../../utils/hash';
import { makeChamferedBoxGeo } from '../heavyEquipmentMath';

function groundGroupToZero(group: THREE.Group): THREE.Box3 {
  group.updateMatrixWorld(true);
  const box = computeSolidAssetBox(group);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 1e-5) {
    group.position.y -= box.min.y;
    group.updateMatrixWorld(true);
    return computeSolidAssetBox(group);
  }
  return box;
}

function makeTubeFromPoints(
  pts: THREE.Vector3[],
  radius: number,
  tubularSegments = 28,
  radialSegments = 10,
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

/**
 * 1. VACUUM CLEANER STUDIO (hk_vacuum_cleaner_v1)
 * Archetype 0: Upright Cyclone Vacuum (wheeled beater head, clear cyclone dustbin, HEPA core, loop handle, cord hooks)
 * Archetype 1: Cordless Stick Vacuum (metallic wand, pistol trigger handle, inline cyclone, laser floor head, wall dock)
 * Archetype 2: Robotic Disc Vacuum (low-profile LiDAR dome, spring bumper arc, spinning 3-arm side brushes, charging pad)
 */
export function buildVacuumCleanerAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const powerOn = (g.powerOn ?? 1) >= 0.5;
  const seed = recipe.seed || 9201;

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const bodyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#1e293b'),
      roughness: 0.34,
      metalness: 0.14,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#14b8a6'),
      roughness: 0.26,
      metalness: 0.22,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
    }),
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cfd8e3',
      roughness: 0.16,
      metalness: 0.92,
    }),
  );
  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#171a21',
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const clearBinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#e2f1f8',
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.34 : 0.38,
      transmission: isSoftwareGl ? 0 : 0.72,
      ior: 1.49,
      thickness: 0.02,
      depthWrite: false,
    }),
  );
  const filterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e8edf2',
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  const bristleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f97316',
      roughness: 0.72,
      metalness: 0.05,
    }),
  );
  const ledMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#34d399',
      emissive: new THREE.Color(powerOn ? '#10b981' : '#1e293b'),
      emissiveIntensity: powerOn ? 1.8 : 0.0,
      roughness: 0.25,
    }),
  );

  const root = new THREE.Group();
  root.name = 'hk_vacuum_cleaner_root';

  const animatedParts: {
    brushroll?: THREE.Object3D;
    sideBrushes: THREE.Object3D[];
    lidarTurret?: THREE.Object3D;
    cycloneCore?: THREE.Object3D;
    explodeCanister?: THREE.Object3D;
    explodeHandle?: THREE.Object3D;
    explodeHead?: THREE.Object3D;
    explodeFilter?: THREE.Object3D;
  } = { sideBrushes: [] };

  const vrmAnchors: VrmAnchor[] = [];
  const partSockets: PartSocket[] = [];

  if (archetype === 0) {
    // ── ARCHETYPE 0: UPRIGHT CYCLONE VACUUM ──
    const headGroup = new THREE.Group();
    headGroup.name = 'vacuum_motorhead';
    animatedParts.explodeHead = headGroup;

    // Low-profile nozzle deck with bumper
    const headDeck = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.32, 0.072, 0.22, 0.012)), bodyMat);
    headDeck.position.set(0, 0.052, 0.04);
    headDeck.castShadow = true;
    headDeck.receiveShadow = true;
    headGroup.add(headDeck);

    // Front rubber bumper strip
    const bumper = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.326, 0.022, 0.026, 0.006)), rubberMat);
    bumper.position.set(0, 0.036, 0.148);
    headGroup.add(bumper);

    // Clear brushroll inspection window
    const brushWindow = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.26, 0.014, 0.068, 0.004)), clearBinMat);
    brushWindow.position.set(0, 0.088, 0.095);
    headGroup.add(brushWindow);

    // Spinning helical beater brushroll inside head
    const brushGroup = new THREE.Group();
    brushGroup.name = 'vacuum_brushroll';
    brushGroup.position.set(0, 0.042, 0.095);
    const rollerShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.255, 14)), chromeMat);
    rollerShaft.rotation.z = Math.PI / 2;
    brushGroup.add(rollerShaft);
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const bx = -0.115 + t * 0.23;
      const angle = t * Math.PI * 3.2;
      const tuft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.036, 0.007)), bristleMat);
      tuft.position.set(bx, 0, 0);
      tuft.rotation.x = angle;
      brushGroup.add(tuft);
    }
    headGroup.add(brushGroup);
    animatedParts.brushroll = brushGroup;

    // Headlight LED bar
    const ledBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.009, 0.008)), ledMat);
    ledBar.position.set(0, 0.066, 0.152);
    headGroup.add(ledBar);

    // Rear rubberized wheels (L & R)
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.032, 22)), rubberMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.174, 0.068, -0.055);
      wheel.castShadow = true;
      headGroup.add(wheel);

      const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.035, 16)), accentMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 0.174, 0.068, -0.055);
      headGroup.add(hub);
    }
    // Pivot knuckle yoke
    const yoke = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.042, 0.11, 16)), accentMat);
    yoke.position.set(0, 0.115, -0.045);
    yoke.rotation.x = -0.18;
    headGroup.add(yoke);
    root.add(headGroup);

    // Spine & Handle Assembly
    const spineGroup = new THREE.Group();
    spineGroup.name = 'vacuum_spine_handle';
    animatedParts.explodeHandle = spineGroup;

    const spinePost = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.088, 0.78, 0.062, 0.01)), bodyMat);
    spinePost.position.set(0, 0.52, -0.095);
    spinePost.rotation.x = -0.11;
    spinePost.castShadow = true;
    spineGroup.add(spinePost);

    // Ergonomic loop handle at top
    const handleCurvePts = [
      new THREE.Vector3(0, 0.89, -0.14),
      new THREE.Vector3(0, 1.02, -0.16),
      new THREE.Vector3(0, 1.09, -0.11),
      new THREE.Vector3(0, 1.04, -0.03),
      new THREE.Vector3(0, 0.91, -0.07),
    ];
    const loopHandle = new THREE.Mesh(trackGeo(makeTubeFromPoints(handleCurvePts, 0.017, 26, 12)), rubberMat);
    loopHandle.castShadow = true;
    spineGroup.add(loopHandle);

    // Power switch thumb slider
    const switchBtn = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.026, 0.044, 0.016, 0.004)), accentMat);
    switchBtn.position.set(0, 0.97, -0.155);
    spineGroup.add(switchBtn);

    // Rear flexible suction hose (parallel-transport tube) + molded intake cuffs
    const hosePts = [
      new THREE.Vector3(0.032, 0.135, -0.055),
      new THREE.Vector3(0.092, 0.34, -0.135),
      new THREE.Vector3(0.078, 0.64, -0.155),
      new THREE.Vector3(0.022, 0.77, -0.115),
    ];
    const flexHose = new THREE.Mesh(trackGeo(makeTubeFromPoints(hosePts, 0.021, 30, 12)), rubberMat);
    flexHose.castShadow = true;
    spineGroup.add(flexHose);
    for (const pt of [hosePts[0], hosePts[hosePts.length - 1]]) {
      const cuff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.027, 0.027, 0.038, 14)), accentMat);
      cuff.position.copy(pt);
      cuff.rotation.z = Math.PI * 0.35;
      spineGroup.add(cuff);
    }

    // Crevice tool docked on left side
    const creviceNozzle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.018, 0.22, 12)), rubberMat);
    creviceNozzle.position.set(-0.072, 0.42, -0.12);
    creviceNozzle.rotation.x = -0.11;
    spineGroup.add(creviceNozzle);

    // Cord wrap hooks + wrapped power cord
    for (const cy of [0.32, 0.74]) {
      const hook = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.018, 0.042, 0.024, 0.004)), accentMat);
      hook.position.set(-0.048, cy, -0.142);
      spineGroup.add(hook);
    }
    const cordPts = [
      new THREE.Vector3(-0.048, 0.32, -0.155),
      new THREE.Vector3(-0.064, 0.53, -0.165),
      new THREE.Vector3(-0.048, 0.74, -0.155),
      new THREE.Vector3(-0.032, 0.53, -0.148),
      new THREE.Vector3(-0.048, 0.32, -0.155),
    ];
    const cordLoop = new THREE.Mesh(trackGeo(makeTubeFromPoints(cordPts, 0.006, 28, 8)), rubberMat);
    spineGroup.add(cordLoop);
    root.add(spineGroup);

    // Clear Cyclonic Dust Canister (Tier 2 - explodes forward!)
    const canisterGroup = new THREE.Group();
    canisterGroup.name = 'vacuum_cyclone_canister';
    canisterGroup.position.set(0, 0.46, 0.015);
    canisterGroup.rotation.x = -0.11;
    animatedParts.explodeCanister = canisterGroup;

    // Hollow outer transparent bin cylinder
    const binWall = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.078, 0.076, 0.34, 24, 1, true)),
      clearBinMat,
    );
    canisterGroup.add(binWall);

    // Bottom hinged dump door & top shroud cap
    const binBottom = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.079, 0.079, 0.024, 24)), bodyMat);
    binBottom.position.y = -0.178;
    canisterGroup.add(binBottom);

    const binTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.048, 24)), accentMat);
    binTop.position.y = 0.184;
    canisterGroup.add(binTop);

    // Inner spinning cyclone separator cone cluster
    const cycloneCore = new THREE.Group();
    cycloneCore.name = 'vacuum_cyclone_separator';
    const centralShroud = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.032, 0.24, 18)), accentMat);
    centralShroud.position.y = 0.02;
    cycloneCore.add(centralShroud);
    for (let c = 0; c < 6; c++) {
      const a = (c / 6) * Math.PI * 2;
      const miniCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.014, 0.09, 10)), chromeMat);
      miniCone.rotation.x = Math.PI;
      miniCone.position.set(Math.cos(a) * 0.046, 0.085, Math.sin(a) * 0.046);
      cycloneCore.add(miniCone);
    }
    canisterGroup.add(cycloneCore);
    animatedParts.cycloneCore = cycloneCore;

    // Pleated HEPA cartridge (explodes upward!)
    const hepaFilter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.055, 20)), filterMat);
    hepaFilter.name = 'vacuum_hepa_filter';
    hepaFilter.position.y = 0.225;
    canisterGroup.add(hepaFilter);
    animatedParts.explodeFilter = hepaFilter;

    root.add(canisterGroup);

    vrmAnchors.push(
      { id: 'vac_handle_grip', role: 'hand_grip_r', label: 'Upright Loop Grip', position: [0, 1.07, -0.09], rotationEuler: [0.3, 0, 0] },
      { id: 'vac_carry_grip', role: 'hand_grip_l', label: 'Canister Carry Handle', position: [0, 0.64, 0.08], rotationEuler: [0, 0, 0] },
    );
    partSockets.push(
      {
        id: 'vac_crevice_dock',
        socketId: 'vac_crevice_dock',
        label: 'Crevice Nozzle Dock (32mm)',
        role: 'receptacle',
        protocol: '32mm Friction-Fit Vacuum Port',
        position: [-0.072, 0.42, -0.12],
        axis: [-1, 0, 0],
        rotationEuler: [0, -Math.PI / 2, 0],
        interfaceSpec: { outerDiameterM: 0.036, boreDiameterM: 0.032 },
        connectsToId: 'hk_cleaning_caddy_v1',
      },
      {
        id: 'vac_power_cord_plug',
        socketId: 'vac_power_cord_plug',
        label: '120V Power Cord Plug',
        role: 'plug',
        protocol: 'NEMA 1-15P 120V 15A',
        position: [-0.048, 0.32, -0.16],
        axis: [0, 0, -1],
        rotationEuler: [0, Math.PI, 0],
        connectsToId: 'elec_service_panel_200a_v1',
      },
    );
  } else if (archetype === 1) {
    // ── ARCHETYPE 1: CORDLESS STICK VACUUM + DOCK ──
    const dockBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.155, 0.024, 24)), bodyMat);
    dockBase.name = 'stick_charging_dock';
    dockBase.position.set(0, 0.012, -0.04);
    dockBase.receiveShadow = true;
    root.add(dockBase);

    const headGroup = new THREE.Group();
    headGroup.name = 'stick_motorhead';
    animatedParts.explodeHead = headGroup;

    const motorHead = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.25, 0.056, 0.16, 0.01)), bodyMat);
    motorHead.position.set(0, 0.052, 0.05);
    motorHead.castShadow = true;
    headGroup.add(motorHead);

    const roller = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 16)), accentMat);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0, 0.048, 0.085);
    headGroup.add(roller);
    animatedParts.brushroll = roller;

    const laserStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.006, 0.008)), ledMat);
    laserStrip.position.set(0, 0.044, 0.132);
    headGroup.add(laserStrip);

    const knuckle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 14, 12)), chromeMat);
    knuckle.position.set(0, 0.072, -0.015);
    headGroup.add(knuckle);
    root.add(headGroup);

    // Metallic anodized wand
    const wand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 16)), accentMat);
    wand.name = 'stick_extension_wand';
    wand.position.set(0, 0.43, -0.04);
    wand.rotation.x = -0.07;
    wand.castShadow = true;
    root.add(wand);

    // Inline Handheld Motor + Cyclone Unit
    const handheld = new THREE.Group();
    handheld.name = 'stick_handheld_core';
    handheld.position.set(0, 0.88, -0.075);
    handheld.rotation.x = -0.08;
    animatedParts.explodeCanister = handheld;

    const bin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.054, 0.054, 0.22, 22)), clearBinMat);
    bin.position.set(0, 0.02, 0.015);
    handheld.add(bin);

    const cyclone = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.022, 0.18, 16)), accentMat);
    cyclone.position.set(0, 0.02, 0.015);
    handheld.add(cyclone);
    animatedParts.cycloneCore = cyclone;

    const hepaCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.046, 0.048, 0.068, 20)), filterMat);
    hepaCap.name = 'stick_hepa_exhaust';
    hepaCap.position.set(0, 0.16, 0.015);
    handheld.add(hepaCap);
    animatedParts.explodeFilter = hepaCap;

    // Pistol grip + battery pack
    const grip = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.036, 0.14, 0.044, 0.008)), rubberMat);
    grip.position.set(0, 0.06, -0.078);
    grip.rotation.x = 0.25;
    handheld.add(grip);

    const battery = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.064, 0.056, 0.105, 0.008)), bodyMat);
    battery.position.set(0, -0.032, -0.062);
    handheld.add(battery);

    const trigger = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.036, 0.016)), bristleMat);
    trigger.position.set(0, 0.082, -0.048);
    handheld.add(trigger);

    root.add(handheld);

    vrmAnchors.push({
      id: 'stick_pistol_grip',
      role: 'hand_grip_r',
      label: 'Trigger Pistol Grip',
      position: [0, 0.94, -0.155],
      rotationEuler: [0.22, 0, 0],
    });
    partSockets.push({
      id: 'stick_dock_pad',
      socketId: 'vac_power_cord_plug',
      label: 'Charging Dock Contact Pad',
      role: 'receptacle',
      protocol: '25.2V Magnetic Li-Ion Dock',
      position: [0, 0.024, -0.04],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'elec_service_panel_200a_v1',
    });
  } else {
    // ── ARCHETYPE 2: ROBOTIC DISC VACUUM + LIDAR TURRET ──
    const discBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.172, 0.175, 0.072, 36)), bodyMat);
    discBody.name = 'robot_chassis_disc';
    discBody.position.set(0, 0.048, 0);
    discBody.castShadow = true;
    discBody.receiveShadow = true;
    root.add(discBody);

    // Top brushed ring + glass accent deck
    const topPlate = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.152, 0.156, 0.012, 32)), accentMat);
    topPlate.position.set(0, 0.086, 0);
    root.add(topPlate);

    // Front 180-degree spring bumper arc
    const bumperArc = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.179, 0.179, 0.056, 28, 1, true, -Math.PI * 0.45, Math.PI * 0.9)),
      rubberMat,
    );
    bumperArc.position.set(0, 0.046, 0.004);
    root.add(bumperArc);

    // LiDAR turret dome on top
    const lidarBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.056, 0.026, 22)), bodyMat);
    lidarBase.position.set(0, 0.103, -0.022);
    root.add(lidarBase);

    const lidarTurret = new THREE.Group();
    lidarTurret.name = 'robot_lidar_turret';
    lidarTurret.position.set(0, 0.104, -0.022);
    const lidarEye = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 12)), ledMat);
    lidarEye.rotation.x = Math.PI / 2;
    lidarEye.position.set(0, 0, 0.046);
    lidarTurret.add(lidarEye);
    root.add(lidarTurret);
    animatedParts.lidarTurret = lidarTurret;

    // Illuminated status ring button
    const statusRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.02, 0.003, 10, 24)), ledMat);
    statusRing.rotation.x = Math.PI / 2;
    statusRing.position.set(0, 0.094, 0.088);
    root.add(statusRing);

    // Removable dustbin cartridge (explodes upward)
    const dustTray = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.14, 0.036, 0.085, 0.006)), clearBinMat);
    dustTray.name = 'robot_dustbin_tray';
    dustTray.position.set(0, 0.055, -0.068);
    root.add(dustTray);
    animatedParts.explodeCanister = dustTray;

    // Dual spinning 3-arm side sweeper brushes
    for (const side of [-1, 1]) {
      const bHub = new THREE.Group();
      bHub.name = `robot_side_brush_${side < 0 ? 'l' : 'r'}`;
      bHub.position.set(side * 0.115, 0.014, 0.11);
      const centerCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12)), accentMat);
      bHub.add(centerCap);
      for (let arm = 0; arm < 3; arm++) {
        const ang = (arm / 3) * Math.PI * 2;
        const bristleArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.006, 0.009)), bristleMat);
        bristleArm.position.set(Math.cos(ang) * 0.036, 0, Math.sin(ang) * 0.036);
        bristleArm.rotation.y = -ang;
        bHub.add(bristleArm);
      }
      root.add(bHub);
      animatedParts.sideBrushes.push(bHub);
    }

    // Drive wheels
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 16)), rubberMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 0.11, 0.034, 0);
      root.add(wheel);
    }

    // Home Charging Dock behind robot
    const dockBack = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.18, 0.10, 0.052, 0.008)), bodyMat);
    dockBack.name = 'robot_home_dock';
    dockBack.position.set(0, 0.05, -0.235);
    dockBack.castShadow = true;
    root.add(dockBack);
    const dockRamp = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.18, 0.012, 0.09, 0.004)), rubberMat);
    dockRamp.position.set(0, 0.006, -0.185);
    root.add(dockRamp);

    vrmAnchors.push({
      id: 'robot_carry_rim',
      role: 'hand_grip_r',
      label: 'Robot Carry Rim',
      position: [0.16, 0.06, 0],
      rotationEuler: [0, 0, 0],
    });
    partSockets.push({
      id: 'robot_charging_contacts',
      socketId: 'vac_power_cord_plug',
      label: 'Auto-Dock Charging Contacts',
      role: 'plug',
      protocol: '19V DC Dock Spring Contacts',
      position: [0, 0.03, -0.175],
      axis: [0, 0, -1],
      rotationEuler: [0, Math.PI, 0],
      connectsToId: 'elec_service_panel_200a_v1',
    });
  }

  groundGroupToZero(root);

  const baseCanisterPos = animatedParts.explodeCanister?.position.clone() ?? null;
  const baseHandlePos = animatedParts.explodeHandle?.position.clone() ?? null;
  const baseHeadPos = animatedParts.explodeHead?.position.clone() ?? null;
  const baseFilterY = animatedParts.explodeFilter?.position.y ?? 0;

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: powerOn,
    update: (dt, _elapsed, explodeM) => {
      if (powerOn) {
        if (animatedParts.brushroll) animatedParts.brushroll.rotation.x += dt * 16.0;
        if (animatedParts.cycloneCore) animatedParts.cycloneCore.rotation.y += dt * 11.0;
        if (animatedParts.lidarTurret) animatedParts.lidarTurret.rotation.y += dt * 6.5;
        animatedParts.sideBrushes.forEach((b, idx) => {
          b.rotation.y += dt * (idx === 0 ? 7.5 : -7.5);
        });
      }
      if (animatedParts.explodeCanister && baseCanisterPos) {
        animatedParts.explodeCanister.position.set(
          baseCanisterPos.x,
          baseCanisterPos.y + explodeM * 0.45,
          baseCanisterPos.z + explodeM * 0.55,
        );
      }
      if (animatedParts.explodeHandle && baseHandlePos) {
        animatedParts.explodeHandle.position.set(
          baseHandlePos.x,
          baseHandlePos.y + explodeM * 0.3,
          baseHandlePos.z - explodeM * 0.28,
        );
      }
      if (animatedParts.explodeHead && baseHeadPos) {
        animatedParts.explodeHead.position.set(baseHeadPos.x, baseHeadPos.y, baseHeadPos.z + explodeM * 0.3);
      }
      if (animatedParts.explodeFilter) {
        animatedParts.explodeFilter.position.y = baseFilterY + explodeM * 0.52;
      }
      void seed;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 2. MOP & WRINGER BUCKET SET (hk_mop_bucket_v1)
 * Archetype 0: Commercial Janitor Wringer Bucket + Cotton Loop Mop
 * Archetype 1: Spin-Mop + Dual-Chamber Centrifuge Bucket
 * Archetype 2: Refillable Flat Microfiber Spray Mop
 */
export function buildMopBucketAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const wringPress01 = THREE.MathUtils.clamp(g.wringPress ?? 0.2, 0, 1);
  const seed = recipe.seed || 9211;

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const bucketMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#eab308'),
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.42,
      clearcoatRoughness: 0.25,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#0f766e'),
      roughness: 0.38,
      metalness: 0.12,
    }),
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.2,
      metalness: 0.9,
    }),
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b88954',
      roughness: 0.56,
      metalness: 0.02,
    }),
  );
  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1f242c',
      roughness: 0.85,
      metalness: 0.04,
    }),
  );
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.52 : 0.58,
      transmission: isSoftwareGl ? 0 : 0.65,
      ior: 1.33,
      depthWrite: false,
    }),
  );
  const cottonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f1ede4',
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.85,
    }),
  );

  const root = new THREE.Group();
  root.name = 'hk_mop_bucket_root';

  let wringerLever: THREE.Object3D | null = null;
  let mopGroup: THREE.Group | null = null;
  let wringerGroup: THREE.Group | null = null;
  let spinBasket: THREE.Object3D | null = null;

  const vrmAnchors: VrmAnchor[] = [];
  const partSockets: PartSocket[] = [];

  if (archetype === 0 || archetype === 1) {
    // Real thick-walled hollow bucket via LatheGeometry (inner cavity + rolled lip + outer shell)
    const rBot = archetype === 0 ? 0.165 : 0.175;
    const rTop = archetype === 0 ? 0.21 : 0.205;
    const h = archetype === 0 ? 0.31 : 0.24;
    const wall = 0.012;
    const profile = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(rBot, 0),
      new THREE.Vector2(rTop, h),
      new THREE.Vector2(rTop + 0.012, h + 0.006),
      new THREE.Vector2(rTop + 0.012, h + 0.018),
      new THREE.Vector2(rTop - wall, h + 0.018),
      new THREE.Vector2(rBot - wall, wall),
      new THREE.Vector2(0.001, wall),
    ];
    const bucketGeo = trackGeo(new THREE.LatheGeometry(profile, 32));
    const bucketMesh = new THREE.Mesh(bucketGeo, bucketMat);
    bucketMesh.name = 'mop_bucket_tub';
    bucketMesh.position.y = archetype === 0 ? 0.056 : 0.012;
    bucketMesh.castShadow = true;
    bucketMesh.receiveShadow = true;
    root.add(bucketMesh);

    // Soapy clean water plane inside hollow cavity
    const waterDisc = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(rBot + (rTop - rBot) * 0.55 - wall, 28)),
      waterMat,
    );
    waterDisc.name = 'bucket_soapy_water';
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.y = bucketMesh.position.y + h * 0.58;
    root.add(waterDisc);

    // Carry bail handle arch
    const bailPts = [
      new THREE.Vector3(-(rTop + 0.01), bucketMesh.position.y + h, 0),
      new THREE.Vector3(-(rTop * 0.72), bucketMesh.position.y + h + 0.14, -0.05),
      new THREE.Vector3(0, bucketMesh.position.y + h + 0.19, -0.07),
      new THREE.Vector3(rTop * 0.72, bucketMesh.position.y + h + 0.14, -0.05),
      new THREE.Vector3(rTop + 0.01, bucketMesh.position.y + h, 0),
    ];
    const bailMesh = new THREE.Mesh(trackGeo(makeTubeFromPoints(bailPts, 0.005, 22, 8)), metalMat);
    root.add(bailMesh);

    if (archetype === 0) {
      // 4 swivel casters beneath commercial janitor bucket
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const cx = Math.cos(ang) * 0.145;
        const cz = Math.sin(ang) * 0.145;
        const fork = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.016, 0.028, 10)), metalMat);
        fork.position.set(cx, 0.044, cz);
        root.add(fork);
        const caster = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.016, 14)), rubberMat);
        caster.rotation.z = Math.PI / 2;
        caster.position.set(cx, 0.024, cz);
        root.add(caster);
      }

      // Clip-on Side-Press Wringer Hopper (true open-top 4-wall hollow cavity!)
      wringerGroup = new THREE.Group();
      wringerGroup.name = 'mop_wringer_hopper';
      wringerGroup.position.set(0, bucketMesh.position.y + h + 0.008, -0.105);

      const hopperBase = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.21, 0.016, 0.17, 0.005)), bucketMat);
      hopperBase.position.y = 0.008;
      wringerGroup.add(hopperBase);
      for (const sx of [-0.098, 0.098]) {
        const sideW = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.014, 0.185, 0.17, 0.004)), bucketMat);
        sideW.position.set(sx, 0.095, 0);
        sideW.castShadow = true;
        wringerGroup.add(sideW);
      }
      for (const sz of [-0.078, 0.078]) {
        const fbW = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.21, 0.185, 0.014, 0.004)), bucketMat);
        fbW.position.set(0, 0.095, sz);
        fbW.castShadow = true;
        wringerGroup.add(fbW);
      }

      const pressPlate = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.168, 0.145, 0.016, 0.004)), accentMat);
      pressPlate.position.set(0, 0.095, 0.036 - wringPress01 * 0.068);
      wringerGroup.add(pressPlate);

      // Wringer lever arm with ergonomic rubber grip
      const leverPivot = new THREE.Group();
      leverPivot.name = 'wringer_lever_arm';
      leverPivot.position.set(0.115, 0.13, -0.02);
      const leverRod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.34, 12)), metalMat);
      leverRod.position.y = 0.17;
      leverPivot.add(leverRod);
      const leverGrip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.11, 14)), rubberMat);
      leverGrip.position.y = 0.33;
      leverPivot.add(leverGrip);
      leverPivot.rotation.x = 0.25 + wringPress01 * 0.85;
      wringerGroup.add(leverPivot);
      wringerLever = leverPivot;
      root.add(wringerGroup);

      // Cotton Loop Mop resting upright beside/in bucket
      mopGroup = new THREE.Group();
      mopGroup.name = 'cotton_loop_mop';
      mopGroup.position.set(0.03, 0.08, 0.055);
      mopGroup.rotation.z = -0.12;
      mopGroup.rotation.x = 0.09;

      const handle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 1.38, 14)), woodMat);
      handle.position.y = 0.78;
      handle.castShadow = true;
      mopGroup.add(handle);

      const hangCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.015, 0.055, 14)), accentMat);
      hangCap.position.y = 1.47;
      mopGroup.add(hangCap);

      const clamp = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.13, 0.042, 0.048, 0.008)), accentMat);
      clamp.position.y = 0.11;
      mopGroup.add(clamp);

      // Layered cotton mop yarn strands (deterministic)
      for (let s = 0; s < 18; s++) {
        const ang = (s / 18) * Math.PI * 2;
        const r = 0.025 + hash01(s + 11, seed) * 0.048;
        const len = 0.14 + hash01(s + 41, seed) * 0.05;
        const strand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.011, len, 8)), cottonMat);
        strand.position.set(Math.cos(ang) * r, 0.03, Math.sin(ang) * r);
        strand.rotation.z = -Math.cos(ang) * 0.35;
        strand.rotation.x = Math.sin(ang) * 0.35;
        mopGroup.add(strand);
      }
      root.add(mopGroup);

      vrmAnchors.push(
        { id: 'mop_upper_grip', role: 'hand_grip_r', label: 'Mop Upper Handle', position: [0.18, 1.28, 0.15], rotationEuler: [0, 0, -0.12] },
        { id: 'mop_lower_grip', role: 'hand_grip_l', label: 'Mop Mid Shaft', position: [0.13, 0.88, 0.12], rotationEuler: [0, 0, -0.12] },
        { id: 'wringer_handle', role: 'interact_point', label: 'Wringer Press Lever', position: [0.12, 0.74, -0.05], rotationEuler: [0, 0, 0] },
      );
      partSockets.push(
        {
          id: 'mop_wringer_seat',
          socketId: 'mop_handle_ferrule',
          label: 'Side-Press Wringer Hopper Seat',
          role: 'receptacle',
          protocol: 'Commercial Wet Mop Wringer Press',
          position: [0, 0.45, -0.105],
          axis: [0, 1, 0],
          rotationEuler: [-Math.PI / 2, 0, 0],
          connectsToId: 'hk_broom_dustpan_v1',
        },
        {
          id: 'mop_handle_ferrule',
          socketId: 'mop_handle_ferrule',
          label: 'ACME 3/4"-5 Mop Clamp Collar',
          role: 'receptacle',
          protocol: '3/4"-5 ACME Handle Thread',
          position: [0.05, 0.22, 0.06],
          axis: [0, 1, 0],
          rotationEuler: [-Math.PI / 2, 0, 0],
          interfaceSpec: { threadSpec: '3/4"-5 ACME', boreDiameterM: 0.025 },
          connectsToId: 'hk_broom_dustpan_v1',
        },
      );
    } else {
      // Archetype 1: Stainless Centrifugal Spin-Mop Basket + Foot Pedal
      const basketGroup = new THREE.Group();
      basketGroup.name = 'spin_centrifuge_basket';
      basketGroup.position.set(0.08, bucketMesh.position.y + h - 0.04, 0);
      const cage = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.115, 0.095, 0.11, 20, 1, true)), metalMat);
      basketGroup.add(cage);
      const cageBottom = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.094, 0.094, 0.012, 20)), metalMat);
      cageBottom.position.y = -0.05;
      basketGroup.add(cageBottom);
      root.add(basketGroup);
      spinBasket = basketGroup;

      // Foot pedal
      const pedal = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.11, 0.022, 0.068, 0.005)), rubberMat);
      pedal.name = 'spin_foot_pedal';
      pedal.position.set(0.18, 0.032, 0.12);
      pedal.rotation.x = 0.22;
      root.add(pedal);

      // Telescoping Spin-Mop seated cleanly inside the stainless centrifuge basket (zero clipping!)
      mopGroup = new THREE.Group();
      mopGroup.name = 'microfiber_spin_mop';
      mopGroup.position.set(0.08, bucketMesh.position.y + h - 0.085, 0);
      mopGroup.rotation.z = 0.04;
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.014, 1.24, 14)), metalMat);
      pole.position.y = 0.66;
      pole.castShadow = true;
      mopGroup.add(pole);
      const topGrip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 14)), accentMat);
      topGrip.position.y = 1.26;
      mopGroup.add(topGrip);
      const discPlate = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.076, 0.082, 0.022, 20)), accentMat);
      discPlate.position.y = 0.042;
      mopGroup.add(discPlate);
      const pad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.094, 0.096, 0.032, 24)), cottonMat);
      pad.position.y = 0.022;
      mopGroup.add(pad);
      root.add(mopGroup);

      vrmAnchors.push(
        { id: 'spin_mop_grip', role: 'hand_grip_r', label: 'Spin-Mop Top Grip', position: [-0.14, 1.28, 0.02], rotationEuler: [0, 0, 0.08] },
        { id: 'spin_bucket_bail', role: 'hand_grip_l', label: 'Bucket Carry Bail', position: [0, 0.44, -0.07], rotationEuler: [0, 0, 0] },
      );
      partSockets.push({
        id: 'spin_basket_hub',
        socketId: 'caddy_bottle_compartment',
        label: 'Centrifuge Spin Basket',
        role: 'receptacle',
        protocol: '900 RPM Foot-Pedal Spin Wringer',
        position: [0.08, 0.25, 0],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        interfaceSpec: { outerDiameterM: 0.23, boreDiameterM: 0.21 },
        connectsToId: 'hk_cleaning_caddy_v1',
      });
    }
  } else {
    // ── ARCHETYPE 2: FLAT SPRAY MOP WITH ONBOARD SOLUTION BOTTLE ──
    mopGroup = new THREE.Group();
    mopGroup.name = 'flat_spray_mop';

    const flatPlate = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.39, 0.018, 0.125, 0.005)), accentMat);
    flatPlate.position.y = 0.026;
    flatPlate.castShadow = true;
    mopGroup.add(flatPlate);

    const microPad = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.42, 0.018, 0.142, 0.006)), cottonMat);
    microPad.name = 'microfiber_velcro_pad';
    microPad.position.y = 0.009;
    mopGroup.add(microPad);

    const knuckle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.022, 0.042, 14)), rubberMat);
    knuckle.position.y = 0.052;
    mopGroup.add(knuckle);

    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.014, 1.24, 16)), metalMat);
    pole.position.y = 0.68;
    pole.castShadow = true;
    mopGroup.add(pole);

    // Refillable cleaning solution bottle snapped onto lower pole
    const bottle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.038, 0.22, 18)), waterMat);
    bottle.name = 'spray_solution_cartridge';
    bottle.position.set(0, 0.34, 0.052);
    mopGroup.add(bottle);

    const bottleCollar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.041, 0.041, 0.036, 18)), accentMat);
    bottleCollar.position.set(0, 0.22, 0.036);
    mopGroup.add(bottleCollar);

    const nozzle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.008, 0.022, 10)), accentMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0.16, 0.032);
    mopGroup.add(nozzle);

    // Ergonomic curved grip + squeeze spray trigger
    const topHandle = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.032, 0.15, 0.042, 0.008)), rubberMat);
    topHandle.position.set(0, 1.32, -0.01);
    mopGroup.add(topHandle);

    const trigger = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.018, 0.085, 0.024, 0.004)), accentMat);
    trigger.position.set(0, 1.29, 0.024);
    trigger.rotation.x = -0.22;
    mopGroup.add(trigger);

    root.add(mopGroup);
    vrmAnchors.push(
      { id: 'spray_mop_trigger_grip', role: 'hand_grip_r', label: 'Spray Trigger Handle', position: [0, 1.31, 0.01], rotationEuler: [0, 0, 0] },
      { id: 'spray_mop_mid', role: 'hand_grip_l', label: 'Mop Shaft Guide', position: [0, 0.88, 0], rotationEuler: [0, 0, 0] },
    );
    partSockets.push({
      id: 'spray_bottle_cartridge_bay',
      socketId: 'caddy_bottle_compartment',
      label: 'Solution Bottle Bay (650mL)',
      role: 'receptacle',
      protocol: 'Quick-Click Refillable Solution Bay',
      position: [0, 0.24, 0.052],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      interfaceSpec: { outerDiameterM: 0.078 },
      connectsToId: 'hk_cleaning_caddy_v1',
    });
  }

  groundGroupToZero(root);
  const baseMopPos = mopGroup?.position.clone() ?? null;
  const baseWringerPos = wringerGroup?.position.clone() ?? null;

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: archetype === 1,
    update: (dt, elapsed, explodeM) => {
      if (spinBasket) {
        spinBasket.rotation.y += dt * (2.5 + wringPress01 * 12.0);
      }
      if (wringerLever) {
        wringerLever.rotation.x = 0.25 + wringPress01 * 0.85 + Math.sin(elapsed * 2.0) * 0.04;
      }
      if (mopGroup && baseMopPos) {
        mopGroup.position.set(baseMopPos.x + explodeM * 0.6, baseMopPos.y + explodeM * 0.25, baseMopPos.z);
      }
      if (wringerGroup && baseWringerPos) {
        wringerGroup.position.set(baseWringerPos.x, baseWringerPos.y + explodeM * 0.45, baseWringerPos.z - explodeM * 0.22);
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 3. BROOM, DUSTPAN & BRUSH KIT (hk_broom_dustpan_v1)
 * Archetype 0: Angle Broom + Clip-On Upright Dustpan
 * Archetype 1: Wide 60cm Push Shop Broom with Twin Steel Braces
 * Archetype 2: Countertop Hand Whisk Brush + Nested Silicone-Lip Dustpan
 */
export function buildBroomDustpanAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const unscrew01 = THREE.MathUtils.clamp(g.unscrewHandle ?? 0, 0, 1);
  const seed = recipe.seed || 9221;

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const handleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#b98952'),
      roughness: 0.48,
      metalness: archetype === 0 ? 0.22 : 0.04,
    }),
  );
  const shroudMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#0d9488'),
      roughness: 0.34,
      metalness: 0.08,
      clearcoat: 0.38,
    }),
  );
  const darkPolyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#222833',
      roughness: 0.62,
      metalness: 0.06,
    }),
  );
  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#141820',
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.9,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d4a648',
      roughness: 0.24,
      metalness: 0.92,
    }),
  );
  const bristleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d8c39e',
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  const root = new THREE.Group();
  root.name = 'hk_broom_dustpan_root';

  let dustpanGroup: THREE.Group | null = null;
  let broomGroup: THREE.Group | null = null;
  let threadedHandleGroup: THREE.Group | null = null;
  const vrmAnchors: VrmAnchor[] = [];
  const partSockets: PartSocket[] = [];

  const addInstancedBristles = (
    parent: THREE.Group,
    countX: number,
    countZ: number,
    spanX: number,
    spanZ: number,
    length: number,
    baseY: number,
    angleTilt = 0,
  ) => {
    const total = countX * countZ;
    const tuftGeo = trackGeo(new THREE.CylinderGeometry(0.0022, 0.0036, length, 5));
    const inst = new THREE.InstancedMesh(tuftGeo, bristleMat, total);
    inst.name = 'broom_bristle_tufts';
    inst.castShadow = true;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let idx = 0;
    for (let ix = 0; ix < countX; ix++) {
      const fx = countX > 1 ? ix / (countX - 1) - 0.5 : 0;
      for (let iz = 0; iz < countZ; iz++) {
        const fz = countZ > 1 ? iz / (countZ - 1) - 0.5 : 0;
        const jitterX = (hash01(idx * 7 + 1, seed) - 0.5) * 0.006;
        const jitterZ = (hash01(idx * 7 + 3, seed) - 0.5) * 0.005;
        const lenScale = 0.94 + hash01(idx * 7 + 5, seed) * 0.12 - (angleTilt ? (fx + 0.5) * 0.18 : 0);
        dummy.position.set(fx * spanX + jitterX, baseY - (length * lenScale) * 0.5, fz * spanZ + jitterZ);
        dummy.rotation.set(fz * 0.14, 0, -fx * 0.16);
        dummy.scale.set(1, lenScale, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        const shade = 0.88 + hash01(idx * 13 + 2, seed) * 0.22;
        color.setRGB(0.84 * shade, 0.74 * shade, 0.58 * shade);
        inst.setColorAt(idx, color);
        idx++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingBox();
    inst.computeBoundingSphere();
    parent.add(inst);
  };

  if (archetype === 0) {
    // ── ARCHETYPE 0: ANGLE BROOM + CLIP-ON DUSTPAN ──
    broomGroup = new THREE.Group();
    broomGroup.name = 'angle_broom_assembly';
    broomGroup.position.set(0, 0, -0.055);

    // Unscrewable Broom Pole with 3/4"-5 ACME threaded ferrule seated inside shroud socket
    const poleSocketCollar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.019, 0.022, 0.045, 16)), shroudMat);
    poleSocketCollar.position.y = 0.205;
    broomGroup.add(poleSocketCollar);

    threadedHandleGroup = new THREE.Group();
    threadedHandleGroup.name = 'broom_unscrewable_handle';
    threadedHandleGroup.position.set(0, 0.19, 0);

    const acmePin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.048, 16)), brassMat);
    acmePin.position.y = 0.018;
    threadedHandleGroup.add(acmePin);
    for (let tr = 0; tr < 4; tr++) {
      const threadRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.012, 0.0022, 6, 16)), brassMat);
      threadRing.rotation.x = Math.PI / 2;
      threadRing.position.y = 0.002 + tr * 0.009;
      threadedHandleGroup.add(threadRing);
    }

    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0125, 0.0125, 1.22, 16)), handleMat);
    pole.position.y = 0.64;
    pole.castShadow = true;
    threadedHandleGroup.add(pole);

    // Ergonomic hang-loop top cap
    const topCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.014, 0.095, 16)), shroudMat);
    topCap.position.y = 1.26;
    threadedHandleGroup.add(topCap);
    const hangEye = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.014, 0.004, 8, 16)), shroudMat);
    hangEye.position.y = 1.32;
    threadedHandleGroup.add(hangEye);
    broomGroup.add(threadedHandleGroup);

    // Sculpted angled polymer broom shroud
    const shroud = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.24, 0.075, 0.044, 0.01)), shroudMat);
    shroud.name = 'broom_head_shroud';
    shroud.position.set(0.012, 0.165, 0);
    shroud.rotation.z = -0.07;
    shroud.castShadow = true;
    broomGroup.add(shroud);

    addInstancedBristles(broomGroup, 18, 4, 0.24, 0.028, 0.145, 0.148, 1);
    root.add(broomGroup);

    // Clip-on Dustpan snapped directly to broom handle!
    dustpanGroup = new THREE.Group();
    dustpanGroup.name = 'clip_on_dustpan';
    dustpanGroup.position.set(0, 0.0, 0.017);

    const panTray = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.255, 0.012, 0.195, 0.003)), darkPolyMat);
    panTray.position.set(0, 0.012, 0.04);
    panTray.castShadow = true;
    dustpanGroup.add(panTray);

    // Raised back & side walls of dustpan (true open front mouth!)
    const backWall = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.255, 0.068, 0.014, 0.004)), shroudMat);
    backWall.position.set(0, 0.044, -0.052);
    dustpanGroup.add(backWall);
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.012, 0.052, 0.18, 0.003)), shroudMat);
      sideWall.position.set(side * 0.122, 0.036, 0.032);
      dustpanGroup.add(sideWall);
    }
    // Rubber floor-seal lip at front
    const rubberLip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 0.006, 0.022)), rubberMat);
    rubberLip.position.set(0, 0.006, 0.145);
    dustpanGroup.add(rubberLip);

    // Dustpan upright stem + ergonomic top grip + solid bridge into snap-clip collar gripping the broom handle
    const panStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.01, 0.80, 12)), metalMat);
    panStem.position.set(0, 0.45, -0.044);
    dustpanGroup.add(panStem);

    const panGrip = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.028, 0.11, 0.028, 0.007)), shroudMat);
    panGrip.position.set(0, 0.88, -0.044);
    dustpanGroup.add(panGrip);

    const clipBridge = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.022, 0.024, 0.036, 0.004)), shroudMat);
    clipBridge.position.set(0, 0.82, -0.056);
    dustpanGroup.add(clipBridge);

    const snapClip = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0155, 0.005, 8, 16, Math.PI * 1.45)), shroudMat);
    snapClip.rotation.x = Math.PI / 2;
    snapClip.rotation.z = -Math.PI * 0.22;
    snapClip.position.set(0, 0.82, -0.072);
    dustpanGroup.add(snapClip);

    root.add(dustpanGroup);

    vrmAnchors.push(
      { id: 'broom_top_grip', role: 'hand_grip_r', label: 'Broom Upper Grip', position: [0, 1.32, -0.055], rotationEuler: [0, 0, 0] },
      { id: 'broom_mid_grip', role: 'hand_grip_l', label: 'Broom Lower Grip', position: [0, 0.92, -0.055], rotationEuler: [0, 0, 0] },
    );
    partSockets.push(
      {
        id: 'broom_handle_clip_socket',
        socketId: 'mop_handle_ferrule',
        label: 'Dustpan Snap-Clip Collar (25mm)',
        role: 'flange',
        protocol: '25mm Snap-Fit Handle Clip',
        position: [0, 0.82, -0.055],
        axis: [0, 0, 1],
        rotationEuler: [0, 0, 0],
        interfaceSpec: { outerDiameterM: 0.025 },
        connectsToId: 'hk_mop_bucket_v1',
      },
      {
        id: 'broom_head_acme_thread',
        socketId: 'mop_handle_ferrule',
        label: 'Broom Head Threaded Ferrule',
        role: 'receptacle',
        protocol: '3/4"-5 ACME Handle Thread',
        position: [0, 0.20, -0.055],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        interfaceSpec: { threadSpec: '3/4"-5 ACME', boreDiameterM: 0.025 },
        connectsToId: 'hk_mop_bucket_v1',
      },
    );
  } else if (archetype === 1) {
    // ── ARCHETYPE 1: 60cm WIDE PUSH SHOP BROOM (coaxial tilted socket + unscrewable ACME thread + twin steel braces) ──
    broomGroup = new THREE.Group();
    broomGroup.name = 'push_shop_broom';

    const woodBlock = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.60, 0.036, 0.074, 0.006)), handleMat);
    woodBlock.name = 'hardwood_broom_block';
    woodBlock.position.set(0, 0.095, 0);
    woodBlock.castShadow = true;
    woodBlock.receiveShadow = true;
    broomGroup.add(woodBlock);

    addInstancedBristles(broomGroup, 30, 5, 0.58, 0.056, 0.088, 0.082, 0);

    // Coaxial tilted socket pivot anchored directly into the top of woodBlock (y = 0.110, z = 0)
    // Negative X rotation tilts local +Y BACKWARD toward -Z cleanly!
    const tiltRad = -0.52;
    const handlePivot = new THREE.Group();
    handlePivot.name = 'push_broom_handle_socket_pivot';
    handlePivot.position.set(0, 0.110, 0);
    handlePivot.rotation.x = tiltRad;

    // Cast steel threaded ferrule collar bolted onto hardwood block
    const flangeBase = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.068, 0.012, 0.058, 0.003)), metalMat);
    flangeBase.position.set(0, 0.004, 0);
    flangeBase.rotation.x = -tiltRad; // flush with top of hardwood block
    handlePivot.add(flangeBase);

    const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.021, 0.025, 0.076, 16)), metalMat);
    collar.name = 'acme_threaded_collar';
    collar.position.set(0, 0.036, 0);
    handlePivot.add(collar);

    // Steel wrap clamp where the twin diagonal braces join the handle shaft
    const braceS = 0.36;
    const braceClamp = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.021, 0.021, 0.034, 16)), metalMat);
    braceClamp.name = 'brace_pole_clamp';
    braceClamp.position.set(0, braceS, 0);
    handlePivot.add(braceClamp);

    // Unscrewable heavy ash handle with gleaming 3/4"-5 ACME machined brass threads!
    threadedHandleGroup = new THREE.Group();
    threadedHandleGroup.name = 'push_broom_unscrewable_handle';

    const brassFerrule = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0135, 0.0135, 0.062, 16)), brassMat);
    brassFerrule.name = 'acme_brass_thread_tip';
    brassFerrule.position.set(0, 0.034, 0);
    threadedHandleGroup.add(brassFerrule);

    for (let tr = 0; tr < 5; tr++) {
      const threadRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0145, 0.0024, 6, 18)), brassMat);
      threadRing.rotation.x = Math.PI / 2;
      threadRing.position.set(0, 0.012 + tr * 0.01, 0);
      threadedHandleGroup.add(threadRing);
    }

    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.38, 16)), handleMat);
    pole.position.set(0, 0.75, 0);
    pole.castShadow = true;
    threadedHandleGroup.add(pole);

    const topRubberGrip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0175, 0.0165, 0.14, 16)), rubberMat);
    topRubberGrip.position.set(0, 1.39, 0);
    threadedHandleGroup.add(topRubberGrip);

    const endCapEye = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.014, 0.004, 8, 16)), shroudMat);
    endCapEye.position.set(0, 1.47, 0);
    threadedHandleGroup.add(endCapEye);

    handlePivot.add(threadedHandleGroup);
    broomGroup.add(handlePivot);

    // Exact world-aligned twin steel diagonal braces meeting woodBlock & braceClamp with zero gap!
    const clampY = 0.110 + braceS * Math.cos(Math.abs(tiltRad));
    const clampZ = -braceS * Math.sin(Math.abs(tiltRad));
    for (const side of [-1, 1]) {
      const bracePts = [
        new THREE.Vector3(side * 0.22, 0.113, 0),
        new THREE.Vector3(side * 0.018, clampY, clampZ),
      ];
      const brace = new THREE.Mesh(trackGeo(makeTubeFromPoints(bracePts, 0.0055, 8, 8)), metalMat);
      brace.castShadow = true;
      broomGroup.add(brace);

      // Hex mounting bolt securing brace foot to hardwood block
      const bolt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.009, 6)), metalMat);
      bolt.position.set(side * 0.22, 0.116, 0);
      broomGroup.add(bolt);
    }

    root.add(broomGroup);
    const upperY = 0.110 + 1.34 * Math.cos(Math.abs(tiltRad));
    const upperZ = -1.34 * Math.sin(Math.abs(tiltRad));
    const lowerY = 0.110 + 0.92 * Math.cos(Math.abs(tiltRad));
    const lowerZ = -0.92 * Math.sin(Math.abs(tiltRad));
    vrmAnchors.push(
      { id: 'push_broom_upper', role: 'hand_grip_r', label: 'Push Broom Upper Grip', position: [0, upperY, upperZ], rotationEuler: [tiltRad, 0, 0] },
      { id: 'push_broom_lower', role: 'hand_grip_l', label: 'Push Broom Lower Grip', position: [0, lowerY, lowerZ], rotationEuler: [tiltRad, 0, 0] },
    );
    partSockets.push({
      id: 'push_broom_brace_mount',
      socketId: 'bin_liner_rim_socket',
      label: 'Twin-Brace Hardwood Head & ACME Socket',
      role: 'flange',
      protocol: '3/4"-5 ACME Unscrewable Socket + Twin Braces',
      position: [0, 0.115, 0],
      axis: [0, Math.cos(Math.abs(tiltRad)), -Math.sin(Math.abs(tiltRad))],
      rotationEuler: [tiltRad, 0, 0],
      interfaceSpec: { boltCount: 2, threadSpec: '3/4"-5 ACME', boreDiameterM: 0.025 },
      connectsToId: 'hk_laundry_trash_v1',
    });
  } else {
    // ── ARCHETYPE 2: HAND WHISK BRUSH + COUNTERTOP DUSTPAN ──
    dustpanGroup = new THREE.Group();
    dustpanGroup.name = 'counter_dustpan';

    const panFloor = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.22, 0.008, 0.19, 0.003)), shroudMat);
    panFloor.position.set(0, 0.008, 0);
    panFloor.castShadow = true;
    dustpanGroup.add(panFloor);

    const back = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.22, 0.044, 0.01, 0.003)), shroudMat);
    back.position.set(0, 0.028, -0.092);
    dustpanGroup.add(back);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.01, 0.036, 0.18, 0.003)), shroudMat);
      wall.position.set(side * 0.106, 0.024, -0.004);
      dustpanGroup.add(wall);
    }
    const lip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.214, 0.005, 0.02)), rubberMat);
    lip.position.set(0, 0.005, 0.102);
    dustpanGroup.add(lip);

    const panHandle = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.032, 0.016, 0.12, 0.005)), shroudMat);
    panHandle.position.set(0, 0.036, -0.15);
    dustpanGroup.add(panHandle);
    root.add(dustpanGroup);

    // Matching Beechwood Counter Whisk Brush nested in tray
    broomGroup = new THREE.Group();
    broomGroup.name = 'hand_whisk_brush';
    broomGroup.position.set(0, 0.026, -0.01);

    const brushBack = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.15, 0.022, 0.04, 0.006)), handleMat);
    brushBack.position.set(0, 0.036, 0.03);
    brushBack.castShadow = true;
    broomGroup.add(brushBack);

    const brushHandle = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.026, 0.018, 0.12, 0.005)), handleMat);
    brushHandle.position.set(0, 0.036, -0.045);
    broomGroup.add(brushHandle);

    addInstancedBristles(broomGroup, 14, 3, 0.135, 0.024, 0.036, 0.028, 0);
    root.add(broomGroup);

    vrmAnchors.push(
      { id: 'whisk_brush_grip', role: 'hand_grip_r', label: 'Whisk Brush Handle', position: [0, 0.06, -0.06], rotationEuler: [0, 0, 0] },
      { id: 'counter_pan_grip', role: 'hand_grip_l', label: 'Dustpan Handle', position: [0, 0.04, -0.16], rotationEuler: [0, 0, 0] },
    );
    partSockets.push({
      id: 'whisk_nest_bay',
      socketId: 'caddy_squeegee_bay',
      label: 'Nested Whisk Storage Snap',
      role: 'receptacle',
      protocol: 'Snap-Lock Whisk Nesting Bay',
      position: [0, 0.04, -0.12],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'hk_cleaning_caddy_v1',
    });
  }

  groundGroupToZero(root);
  const baseDustpanPos = dustpanGroup?.position.clone() ?? null;
  const baseBroomPos = broomGroup?.position.clone() ?? null;
  const baseHandleY = threadedHandleGroup?.position.y ?? 0;

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      const unscrewLift = unscrew01 * 0.14 + explodeM * 0.42;
      if (threadedHandleGroup) {
        threadedHandleGroup.position.y = baseHandleY + unscrewLift;
        // Coaxial threading rotation (~3 full turns while unscrewing out of ACME socket!)
        threadedHandleGroup.rotation.y = unscrewLift * Math.PI * 16;
      }
      if (dustpanGroup && baseDustpanPos) {
        dustpanGroup.position.set(baseDustpanPos.x, baseDustpanPos.y, baseDustpanPos.z + explodeM * 0.55);
      }
      if (broomGroup && baseBroomPos && archetype === 2) {
        broomGroup.position.set(baseBroomPos.x, baseBroomPos.y + explodeM * 0.25, baseBroomPos.z - explodeM * 0.18);
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
