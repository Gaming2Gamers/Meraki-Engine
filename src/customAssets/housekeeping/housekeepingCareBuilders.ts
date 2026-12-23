import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { makeChamferedBoxGeo } from '../heavyEquipmentMath';

function groundGroupToZero(group: THREE.Group): THREE.Box3 {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 1e-5) {
    group.position.y -= box.min.y;
    group.updateMatrixWorld(true);
    box.setFromObject(group);
  }
  return box;
}

function makeTubeFromPoints(
  pts: THREE.Vector3[],
  radius: number,
  tubularSegments = 24,
  radialSegments = 10,
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

function createQuiltedFabricTexture(
  baseHex: string,
  stripeHex: string,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle quilted diamond stitch + pinstripe weave
  ctx.strokeStyle = stripeHex;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 3;
  for (let i = -256; i < 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  for (let x = 16; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * Helper to build a detailed sculpted Steam Iron (used standalone or perched on the ironing board rest)
 */
function buildSteamIronGroup(
  accentMat: THREE.Material,
  shellMat: THREE.Material,
  soleplateMat: THREE.Material,
  waterTankMat: THREE.Material,
  rubberMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(geo: T) => T,
): THREE.Group {
  const iron = new THREE.Group();
  iron.name = 'steam_iron_unit';

  // Teardrop/pointed stainless steel soleplate (CCW planar extrusion rotated -PI/2 around X:
  // y_2d = -0.14 maps to +Z pointed nose; y_2d = +0.128 maps to -Z flat rear heel!)
  const spShape = new THREE.Shape();
  spShape.moveTo(0, -0.14);
  spShape.quadraticCurveTo(-0.062, -0.04, -0.064, 0.09);
  spShape.quadraticCurveTo(-0.062, 0.125, -0.042, 0.128);
  spShape.lineTo(0.042, 0.128);
  spShape.quadraticCurveTo(0.062, 0.125, 0.064, 0.09);
  spShape.quadraticCurveTo(0.062, -0.04, 0, -0.14);

  const soleGeo = trackGeo(
    new THREE.ExtrudeGeometry(spShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.0025,
      bevelSegments: 2,
    }),
  );
  soleGeo.rotateX(-Math.PI / 2);
  const soleMesh = new THREE.Mesh(soleGeo, soleplateMat);
  soleMesh.name = 'iron_ceramic_soleplate';
  soleMesh.position.y = 0.003;
  soleMesh.castShadow = true;
  iron.add(soleMesh);

  // Translucent water reservoir body
  const tankGeo = trackGeo(
    new THREE.ExtrudeGeometry(spShape, {
      depth: 0.046,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.005,
      bevelSegments: 3,
    }),
  );
  tankGeo.rotateX(-Math.PI / 2);
  tankGeo.scale(0.88, 1.0, 0.88);
  const tankMesh = new THREE.Mesh(tankGeo, waterTankMat);
  tankMesh.name = 'iron_water_reservoir';
  tankMesh.position.set(0, 0.022, -0.004);
  tankMesh.castShadow = true;
  iron.add(tankMesh);

  // Upper sculpted white/accent saddle + ergonomic arched grip handle
  const saddle = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.088, 0.032, 0.16, 0.009)), shellMat);
  saddle.position.set(0, 0.082, 0.01);
  saddle.castShadow = true;
  iron.add(saddle);

  const handlePts = [
    new THREE.Vector3(0, 0.075, -0.088),
    new THREE.Vector3(0, 0.132, -0.052),
    new THREE.Vector3(0, 0.146, 0.025),
    new THREE.Vector3(0, 0.118, 0.085),
    new THREE.Vector3(0, 0.082, 0.095),
  ];
  const handleArch = new THREE.Mesh(trackGeo(makeTubeFromPoints(handlePts, 0.015, 22, 10)), accentMat);
  handleArch.castShadow = true;
  iron.add(handleArch);

  // Temperature fabric dial underneath handle arch
  const tempDial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.016, 18)), rubberMat);
  tempDial.name = 'iron_temp_dial';
  tempDial.position.set(0, 0.104, -0.008);
  iron.add(tempDial);

  // Burst-of-steam twin push buttons
  for (const side of [-1, 1]) {
    const btn = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.01, 0.012, 12)), shellMat);
    btn.position.set(side * 0.014, 0.148, 0.042);
    iron.add(btn);
  }

  // Rear heel rest bumper + swivel cord strain relief
  const heel = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.096, 0.075, 0.022, 0.006)), rubberMat);
  heel.position.set(0, 0.056, -0.108);
  iron.add(heel);

  const cordBoot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.011, 0.048, 10)), rubberMat);
  cordBoot.rotation.x = Math.PI * 0.35;
  cordBoot.position.set(0, 0.072, -0.135);
  iron.add(cordBoot);

  return iron;
}

/**
 * 4. STEAM IRON & FOLDING IRONING BOARD (hk_iron_board_v1)
 * Archetype 0: Full Folding X-Leg Ironing Board + Quilted Cover + Steam Iron on Wire Rest
 * Archetype 1: Hero Standalone Steam Iron (with internal copper heating coil on explode)
 * Archetype 2: Upright Garment Steamer with Telescopic Pole, Hanger & Braided Steam Hose
 */
export function buildIronBoardAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const boardHeightM = THREE.MathUtils.clamp(g.boardHeightM ?? 0.86, 0.72, 0.96);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const quiltTex = createQuiltedFabricTexture(
    recipe.materialParams.baseColor || '#e2e8f0',
    recipe.materialParams.accentColor || '#0d9488',
    disposables,
  );
  const coverMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: quiltTex ?? undefined,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.45,
      sheenRoughness: 0.78,
    }),
  );
  const frameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d4dce6',
      roughness: 0.24,
      metalness: 0.86,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#0d9488'),
      roughness: 0.26,
      metalness: 0.16,
      clearcoat: 0.6,
    }),
  );
  const shellMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.55,
    }),
  );
  const soleplateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#dce4ee',
      roughness: 0.14,
      metalness: 0.96,
    }),
  );
  const waterTankMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.1,
      metalness: 0.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.55 : 0.62,
      transmission: isSoftwareGl ? 0 : 0.6,
      ior: 1.45,
      depthWrite: false,
    }),
  );
  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b2029',
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d97742',
      roughness: 0.24,
      metalness: 0.92,
    }),
  );

  const root = new THREE.Group();
  root.name = 'hk_iron_board_root';

  let ironUnit: THREE.Group | null = null;
  let boardDeckGroup: THREE.Group | null = null;
  let heatingCoil: THREE.Object3D | null = null;
  const vrmAnchors: VrmAnchor[] = [];
  const partSockets: PartSocket[] = [];

  if (archetype === 0) {
    // ── ARCHETYPE 0: FOLDING IRONING BOARD + STEAM IRON ON CRADLE ──
    boardDeckGroup = new THREE.Group();
    boardDeckGroup.name = 'ironing_board_deck';

    // Tapered ironing board planar contour (CCW in 2D, rotated -PI/2 around X)
    const deckShape = new THREE.Shape();
    deckShape.moveTo(-0.56, -0.185);
    deckShape.lineTo(0.28, -0.185);
    deckShape.quadraticCurveTo(0.56, -0.17, 0.64, 0);
    deckShape.quadraticCurveTo(0.56, 0.17, 0.28, 0.185);
    deckShape.lineTo(-0.56, 0.185);
    deckShape.quadraticCurveTo(-0.61, 0.18, -0.61, 0.13);
    deckShape.lineTo(-0.61, -0.13);
    deckShape.quadraticCurveTo(-0.61, -0.18, -0.56, -0.185);

    const deckGeo = trackGeo(
      new THREE.ExtrudeGeometry(deckShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 3,
      }),
    );
    deckGeo.rotateX(-Math.PI / 2);
    const deckMesh = new THREE.Mesh(deckGeo, coverMat);
    deckMesh.position.y = boardHeightM;
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    boardDeckGroup.add(deckMesh);

    // Welded steel wire iron rest tray at the left tail (-X)
    const restTray = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.24, 0.012, 0.30, 0.004)), frameMat);
    restTray.name = 'iron_rest_tray';
    restTray.position.set(-0.72, boardHeightM + 0.016, 0);
    restTray.castShadow = true;
    boardDeckGroup.add(restTray);

    // Silicone rest bars on tray
    for (const sz of [-0.075, 0.075]) {
      const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.006, 0.016)), rubberMat);
      bar.position.set(-0.72, boardHeightM + 0.024, sz);
      boardDeckGroup.add(bar);
    }
    root.add(boardDeckGroup);

    // Folding X-Frame Tubular Steel Legs + Non-Slip Rubber Feet
    const halfSpanX = 0.42;
    const halfSpanZ = 0.175;
    for (const side of [-1, 1]) {
      const legA = makeTubeFromPoints(
        [new THREE.Vector3(-halfSpanX, 0.02, side * halfSpanZ), new THREE.Vector3(halfSpanX * 0.85, boardHeightM, side * halfSpanZ * 0.72)],
        0.013,
        12,
        10,
      );
      const legB = makeTubeFromPoints(
        [new THREE.Vector3(halfSpanX, 0.02, side * halfSpanZ), new THREE.Vector3(-halfSpanX * 0.85, boardHeightM, side * halfSpanZ * 0.72)],
        0.013,
        12,
        10,
      );
      const mA = new THREE.Mesh(trackGeo(legA), frameMat);
      const mB = new THREE.Mesh(trackGeo(legB), frameMat);
      mA.castShadow = true;
      mB.castShadow = true;
      root.add(mA, mB);
    }
    // Cross-bars & rubber floor caps
    for (const endX of [-halfSpanX, halfSpanX]) {
      const footBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, halfSpanZ * 2.15, 14)), frameMat);
      footBar.rotation.x = Math.PI / 2;
      footBar.position.set(endX, 0.02, 0);
      root.add(footBar);
      for (const side of [-1, 1]) {
        const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.022, 0.036, 14)), rubberMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(endX, 0.02, side * halfSpanZ * 1.08);
        root.add(cap);
      }
    }
    // Center scissor pivot bolt
    const pivotRod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, halfSpanZ * 1.85, 12)), rubberMat);
    pivotRod.rotation.x = Math.PI / 2;
    pivotRod.position.set(0, boardHeightM * 0.51, 0);
    root.add(pivotRod);

    // Steam Iron parked neatly on the iron rest cradle!
    ironUnit = buildSteamIronGroup(accentMat, shellMat, soleplateMat, waterTankMat, rubberMat, trackGeo);
    ironUnit.position.set(-0.72, boardHeightM + 0.028, 0);
    ironUnit.rotation.y = Math.PI / 2;
    root.add(ironUnit);

    vrmAnchors.push(
      { id: 'iron_handle_grip', role: 'hand_grip_r', label: 'Steam Iron Handle', position: [-0.71, boardHeightM + 0.16, 0], rotationEuler: [0, Math.PI / 2, 0] },
      { id: 'board_garment_hold', role: 'hand_grip_l', label: 'Garment Hold Zone', position: [0.15, boardHeightM + 0.05, 0.04], rotationEuler: [0, 0, 0] },
    );
    partSockets.push(
      {
        id: 'iron_rest_cradle_socket',
        socketId: 'iron_rest_cradle_socket',
        label: 'Silicone Steam Iron Rest Cradle',
        role: 'receptacle',
        protocol: '260°C Silicone Soleplate Rest',
        position: [-0.72, boardHeightM + 0.028, 0],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        interfaceSpec: { widthM: 0.24 },
        connectsToId: 'hk_laundry_trash_v1',
      },
      {
        id: 'iron_power_cord_plug',
        socketId: 'iron_power_cord_plug',
        label: '120V 1800W Braided Cord Plug',
        role: 'plug',
        protocol: 'NEMA 5-15P 120V 15A',
        position: [-0.86, boardHeightM + 0.08, 0],
        axis: [-1, 0, 0],
        rotationEuler: [0, -Math.PI / 2, 0],
        connectsToId: 'elec_service_panel_200a_v1',
      },
    );
  } else if (archetype === 1) {
    // ── ARCHETYPE 1: STANDALONE HERO STEAM IRON (with internal copper heating element!) ──
    ironUnit = buildSteamIronGroup(accentMat, shellMat, soleplateMat, waterTankMat, rubberMat, trackGeo);
    ironUnit.scale.setScalar(1.35);

    // Internal U-shaped copper heating coil revealed when exploded!
    const coilPts = [
      new THREE.Vector3(-0.025, 0.02, -0.075),
      new THREE.Vector3(-0.036, 0.02, 0.02),
      new THREE.Vector3(0, 0.02, 0.095),
      new THREE.Vector3(0.036, 0.02, 0.02),
      new THREE.Vector3(0.025, 0.02, -0.075),
    ];
    heatingCoil = new THREE.Mesh(trackGeo(makeTubeFromPoints(coilPts, 0.006, 24, 10)), copperMat);
    heatingCoil.name = 'iron_copper_heating_coil';
    ironUnit.add(heatingCoil);

    root.add(ironUnit);
    vrmAnchors.push({
      id: 'standalone_iron_grip',
      role: 'hand_grip_r',
      label: 'Steam Iron Ergonomic Grip',
      position: [0, 0.19, 0.03],
      rotationEuler: [0, 0, 0],
    });
    partSockets.push({
      id: 'iron_soleplate_dock',
      socketId: 'iron_rest_cradle_socket',
      label: 'Soleplate Cradle Interface',
      role: 'plug',
      protocol: 'Ceramic Soleplate Rest Interface',
      position: [0, 0.0, 0],
      axis: [0, -1, 0],
      rotationEuler: [Math.PI / 2, 0, 0],
      connectsToId: 'hk_laundry_trash_v1',
    });
  } else {
    // ── ARCHETYPE 2: UPRIGHT GARMENT STEAMER ──
    const baseTank = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.32, 0.22, 0.24, 0.028)), shellMat);
    baseTank.name = 'steamer_boiler_base';
    baseTank.position.set(0, 0.135, 0);
    baseTank.castShadow = true;
    root.add(baseTank);

    const waterTank = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.13, 0.18, 0.18, 0.018)), waterTankMat);
    waterTank.name = 'steamer_removable_tank';
    waterTank.position.set(-0.085, 0.175, 0);
    root.add(waterTank);

    // 4 low-profile wheels
    for (const sx of [-0.11, 0.11]) {
      for (const sz of [-0.08, 0.08]) {
        const wheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 14)), rubberMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx, 0.024, sz);
        root.add(wheel);
      }
    }

    // Telescopic chrome pole + integrated hanger crossbar
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.018, 1.32, 16)), frameMat);
    pole.position.set(0.04, 0.88, -0.02);
    pole.castShadow = true;
    root.add(pole);

    const hangerPts = [
      new THREE.Vector3(-0.21, 1.48, -0.02),
      new THREE.Vector3(-0.08, 1.55, -0.02),
      new THREE.Vector3(0.04, 1.56, -0.02),
      new THREE.Vector3(0.16, 1.55, -0.02),
      new THREE.Vector3(0.29, 1.48, -0.02),
    ];
    const hanger = new THREE.Mesh(trackGeo(makeTubeFromPoints(hangerPts, 0.011, 20, 10)), accentMat);
    root.add(hanger);

    // Braided steam hose + angled nozzle head docked at top
    const hosePts = [
      new THREE.Vector3(0.09, 0.24, 0.04),
      new THREE.Vector3(0.22, 0.62, 0.12),
      new THREE.Vector3(0.24, 1.05, 0.1),
      new THREE.Vector3(0.12, 1.38, 0.04),
    ];
    const steamHose = new THREE.Mesh(trackGeo(makeTubeFromPoints(hosePts, 0.015, 28, 10)), rubberMat);
    steamHose.castShadow = true;
    root.add(steamHose);

    const nozzle = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.12, 0.052, 0.068, 0.01)), accentMat);
    nozzle.name = 'steamer_nozzle_head';
    nozzle.position.set(0.11, 1.44, 0.055);
    nozzle.rotation.x = 0.25;
    root.add(nozzle);

    const nozzleFace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.105, 0.042, 0.008)), soleplateMat);
    nozzleFace.position.set(0.11, 1.44, 0.092);
    nozzleFace.rotation.x = 0.25;
    root.add(nozzleFace);

    vrmAnchors.push({
      id: 'steamer_nozzle_grip',
      role: 'hand_grip_r',
      label: 'Steam Wand Handle',
      position: [0.12, 1.35, 0.05],
      rotationEuler: [0, 0, 0],
    });
    partSockets.push({
      id: 'steamer_hanger_hook',
      socketId: 'iron_rest_cradle_socket',
      label: 'Garment Hanger Cradle',
      role: 'receptacle',
      protocol: 'Vertical Garment Steaming Bar',
      position: [0.04, 1.56, -0.02],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'hk_laundry_trash_v1',
    });
  }

  groundGroupToZero(root);
  const baseIronPos = ironUnit?.position.clone() ?? null;
  const baseDeckY = boardDeckGroup?.position.y ?? 0;

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      if (ironUnit && baseIronPos) {
        ironUnit.position.set(baseIronPos.x, baseIronPos.y + explodeM * 0.45, baseIronPos.z);
      }
      if (boardDeckGroup) {
        boardDeckGroup.position.y = baseDeckY + explodeM * 0.22;
      }
      if (heatingCoil) {
        heatingCoil.position.y = explodeM * 0.32;
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 5. CLEANING CADDY & SPRAY KIT (hk_cleaning_caddy_v1)
 * Archetype 0: Divided Carry Tote Caddy + Trigger Spray Bottle + Scrub Sponge + Microfiber Stack + Squeegee
 * Archetype 1: Hero Trigger Spray Bottle + Folded Microfiber Cloth
 * Archetype 2: Brass Window Squeegee + Beechwood Scrub Brush
 */
export function buildCleaningCaddyAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const toteMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#334155'),
      roughness: 0.44,
      metalness: 0.06,
      clearcoat: 0.25,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#14b8a6'),
      roughness: 0.3,
      metalness: 0.08,
      clearcoat: 0.5,
    }),
  );
  const bottleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.12,
      metalness: 0.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.56 : 0.62,
      transmission: isSoftwareGl ? 0 : 0.65,
      ior: 1.48,
      depthWrite: false,
    }),
  );
  const liquidMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#0ea5e9',
      roughness: 0.1,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const spongeYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const scourGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#15803d',
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  const clothMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.9,
      metalness: 0.0,
      sheen: 0.65,
      sheenRoughness: 0.8,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d4a648',
      roughness: 0.22,
      metalness: 0.92,
    }),
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c2935b',
      roughness: 0.56,
      metalness: 0.02,
    }),
  );
  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#171b22',
      roughness: 0.85,
      metalness: 0.04,
    }),
  );

  const buildSprayBottle = (scale = 1.0): THREE.Group => {
    const grp = new THREE.Group();
    grp.name = 'trigger_spray_bottle';
    const profile = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.042, 0),
      new THREE.Vector2(0.044, 0.095),
      new THREE.Vector2(0.032, 0.135),
      new THREE.Vector2(0.022, 0.165),
      new THREE.Vector2(0.017, 0.195),
    ];
    const body = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(profile, 22)), bottleMat);
    body.castShadow = true;
    grp.add(body);

    const liquid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.088, 18)), liquidMat);
    liquid.position.y = 0.048;
    grp.add(liquid);

    const dipTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0025, 0.0025, 0.185, 8)), bottleMat);
    dipTube.position.y = 0.10;
    grp.add(dipTube);

    const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 16)), accentMat);
    collar.position.y = 0.204;
    grp.add(collar);

    const shroud = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.034, 0.038, 0.088, 0.008)), accentMat);
    shroud.position.set(0, 0.232, 0.012);
    grp.add(shroud);

    const nozzleTip = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.018, 0.018, 0.018, 0.003)), rubberMat);
    nozzleTip.position.set(0, 0.234, 0.062);
    grp.add(nozzleTip);

    const trigger = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.014, 0.048, 0.016, 0.003)), rubberMat);
    trigger.position.set(0, 0.20, 0.036);
    trigger.rotation.x = 0.35;
    grp.add(trigger);

    grp.scale.setScalar(scale);
    return grp;
  };

  const root = new THREE.Group();
  root.name = 'hk_cleaning_caddy_root';

  let bottleUnit: THREE.Group | null = null;
  let clothUnit: THREE.Group | null = null;
  let squeegeeUnit: THREE.Group | null = null;
  const vrmAnchors: VrmAnchor[] = [];
  const partSockets: PartSocket[] = [];

  if (archetype === 0) {
    // ── ARCHETYPE 0: ALL-PURPOSE DIVIDED CLEANING CADDY ──
    const caddy = new THREE.Group();
    caddy.name = 'cleaning_caddy_tote';

    const floor = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.36, 0.014, 0.24, 0.006)), toteMat);
    floor.position.y = 0.007;
    floor.receiveShadow = true;
    caddy.add(floor);

    // 4 real perimeter walls (true hollow compartments!)
    for (const sz of [-0.114, 0.114]) {
      const longWall = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.36, 0.135, 0.012, 0.004)), toteMat);
      longWall.position.set(0, 0.072, sz);
      longWall.castShadow = true;
      caddy.add(longWall);
    }
    for (const sx of [-0.174, 0.174]) {
      const endWall = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.012, 0.135, 0.236, 0.004)), toteMat);
      endWall.position.set(sx, 0.072, 0);
      endWall.castShadow = true;
      caddy.add(endWall);
    }
    // Center divider spine + integrated raised carry bridge handle
    const divider = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.348, 0.135, 0.014, 0.004)), toteMat);
    divider.position.set(0, 0.072, 0);
    caddy.add(divider);

    const handleBridge = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.24, 0.024, 0.028, 0.008)), accentMat);
    handleBridge.name = 'caddy_carry_handle';
    handleBridge.position.set(0, 0.215, 0);
    handleBridge.castShadow = true;
    caddy.add(handleBridge);
    for (const sx of [-0.12, 0.12]) {
      const post = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.022, 0.092, 0.022, 0.004)), toteMat);
      post.position.set(sx, 0.172, 0);
      caddy.add(post);
    }
    root.add(caddy);

    // Spray Bottle seated in front-left bay
    bottleUnit = buildSprayBottle(1.0);
    bottleUnit.position.set(-0.095, 0.016, 0.056);
    bottleUnit.rotation.y = 0.35;
    root.add(bottleUnit);

    // Dual-Layer Scrub Sponge in front-right bay
    const spongeGroup = new THREE.Group();
    spongeGroup.name = 'cellulose_scrub_sponge';
    spongeGroup.position.set(0.085, 0.016, 0.056);
    const spongeFoam = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.115, 0.026, 0.072, 0.005)), spongeYellowMat);
    spongeFoam.position.y = 0.013;
    spongeGroup.add(spongeFoam);
    const scourPad = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.115, 0.009, 0.072, 0.003)), scourGreenMat);
    scourPad.position.y = 0.03;
    spongeGroup.add(scourPad);
    root.add(spongeGroup);

    // Folded Microfiber Cloth Stack in rear-right bay
    clothUnit = new THREE.Group();
    clothUnit.name = 'microfiber_cloth_stack';
    clothUnit.position.set(0.085, 0.016, -0.056);
    for (let layer = 0; layer < 3; layer++) {
      const fold = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.13, 0.022, 0.086, 0.008)), clothMat);
      fold.position.y = 0.012 + layer * 0.024;
      fold.rotation.y = (layer - 1) * 0.06;
      clothUnit.add(fold);
    }
    root.add(clothUnit);

    // Window Squeegee resting neatly in rear-left bay
    squeegeeUnit = new THREE.Group();
    squeegeeUnit.name = 'window_squeegee';
    squeegeeUnit.position.set(-0.085, 0.02, -0.056);
    squeegeeUnit.rotation.z = 0.06;
    const sqHandle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.012, 0.15, 12)), rubberMat);
    sqHandle.position.y = 0.08;
    squeegeeUnit.add(sqHandle);
    const sqChannel = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.145, 0.016, 0.012, 0.002)), brassMat);
    sqChannel.position.y = 0.16;
    squeegeeUnit.add(sqChannel);
    const sqBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.152, 0.018, 0.004)), rubberMat);
    sqBlade.position.y = 0.172;
    squeegeeUnit.add(sqBlade);
    root.add(squeegeeUnit);

    vrmAnchors.push({
      id: 'caddy_top_carry',
      role: 'hand_grip_r',
      label: 'Caddy Center Handle',
      position: [0, 0.22, 0],
      rotationEuler: [0, 0, 0],
    });
    partSockets.push(
      {
        id: 'caddy_bottle_compartment',
        socketId: 'caddy_bottle_compartment',
        label: 'Spray Bottle Bay (95mm)',
        role: 'receptacle',
        protocol: '95mm Spray Bottle Compartment',
        position: [-0.095, 0.02, 0.056],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        interfaceSpec: { boreDiameterM: 0.095 },
        connectsToId: 'hk_mop_bucket_v1',
      },
      {
        id: 'caddy_squeegee_bay',
        socketId: 'vac_crevice_dock',
        label: 'Tool & Squeegee Bay',
        role: 'receptacle',
        protocol: 'Housekeeping Tool & Brush Compartment',
        position: [-0.085, 0.02, -0.056],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        connectsToId: 'hk_vacuum_cleaner_v1',
      },
    );
  } else if (archetype === 1) {
    // ── ARCHETYPE 1: HERO TRIGGER SPRAY BOTTLE + MICROFIBER CLOTH ──
    bottleUnit = buildSprayBottle(1.32);
    bottleUnit.position.set(-0.045, 0, 0);
    root.add(bottleUnit);

    clothUnit = new THREE.Group();
    clothUnit.name = 'microfiber_towel_pair';
    clothUnit.position.set(0.088, 0, 0.015);
    for (let i = 0; i < 2; i++) {
      const towel = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.14, 0.022, 0.14, 0.008)), clothMat);
      towel.position.y = 0.011 + i * 0.024;
      towel.rotation.y = i * 0.12;
      clothUnit.add(towel);
    }
    root.add(clothUnit);

    vrmAnchors.push({
      id: 'spray_bottle_trigger',
      role: 'hand_grip_r',
      label: 'Spray Bottle Neck & Trigger',
      position: [-0.045, 0.25, 0.03],
      rotationEuler: [0, 0, 0],
    });
    partSockets.push({
      id: 'spray_nozzle_28_400',
      socketId: 'caddy_bottle_compartment',
      label: '28-400 Threaded Spray Neck',
      role: 'receptacle',
      protocol: '28-400 Industrial Trigger Thread',
      position: [-0.045, 0.268, 0],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      interfaceSpec: { threadSpec: '28-400 Neck', outerDiameterM: 0.028 },
      connectsToId: 'hk_mop_bucket_v1',
    });
  } else {
    // ── ARCHETYPE 2: BRASS WINDOW SQUEEGEE + BEECHWOOD SCRUB BRUSH ──
    squeegeeUnit = new THREE.Group();
    squeegeeUnit.name = 'brass_window_squeegee';
    squeegeeUnit.position.set(-0.06, 0.015, 0);
    const grip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 14)), rubberMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0, 0.016, -0.08);
    squeegeeUnit.add(grip);
    const neck = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.042, 0.024, 0.036, 0.004)), brassMat);
    neck.position.set(0, 0.02, 0.01);
    squeegeeUnit.add(neck);
    const channel = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.28, 0.016, 0.014, 0.002)), brassMat);
    channel.position.set(0, 0.02, 0.032);
    channel.castShadow = true;
    squeegeeUnit.add(channel);
    const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.292, 0.005, 0.024)), rubberMat);
    blade.position.set(0, 0.02, 0.048);
    squeegeeUnit.add(blade);
    root.add(squeegeeUnit);

    const brush = new THREE.Group();
    brush.name = 'beechwood_scrub_brush';
    brush.position.set(0.11, 0, -0.02);
    const back = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.072, 0.024, 0.155, 0.014)), woodMat);
    back.position.y = 0.042;
    back.castShadow = true;
    brush.add(back);
    const bristleBlock = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.064, 0.03, 0.145, 0.006)), spongeYellowMat);
    bristleBlock.position.y = 0.015;
    brush.add(bristleBlock);
    root.add(brush);

    vrmAnchors.push({
      id: 'squeegee_handle_grip',
      role: 'hand_grip_r',
      label: 'Squeegee Handle',
      position: [-0.06, 0.03, -0.08],
      rotationEuler: [0, 0, 0],
    });
    partSockets.push({
      id: 'squeegee_pole_cone',
      socketId: 'vac_crevice_dock',
      label: 'Tapered Extension Pole Socket',
      role: 'receptacle',
      protocol: '22mm Tapered Pole Cone',
      position: [-0.06, 0.03, -0.16],
      axis: [0, 0, -1],
      rotationEuler: [0, Math.PI, 0],
      interfaceSpec: { boreDiameterM: 0.022 },
      connectsToId: 'hk_vacuum_cleaner_v1',
    });
  }

  groundGroupToZero(root);
  const baseBottlePos = bottleUnit?.position.clone() ?? null;
  const baseClothPos = clothUnit?.position.clone() ?? null;
  const baseSqueegeePos = squeegeeUnit?.position.clone() ?? null;

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      if (bottleUnit && baseBottlePos) {
        bottleUnit.position.set(baseBottlePos.x, baseBottlePos.y + explodeM * 0.42, baseBottlePos.z);
      }
      if (clothUnit && baseClothPos) {
        clothUnit.position.set(baseClothPos.x + explodeM * 0.22, baseClothPos.y + explodeM * 0.25, baseClothPos.z);
      }
      if (squeegeeUnit && baseSqueegeePos) {
        squeegeeUnit.position.set(baseSqueegeePos.x - explodeM * 0.18, baseSqueegeePos.y + explodeM * 0.35, baseSqueegeePos.z);
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 6. LAUNDRY HAMPER & STEP TRASH BIN (hk_laundry_trash_v1)
 * Archetype 0: Brushed Stainless Step Trash Bin (hollow body, removable black inner pail, foot pedal & animated lid)
 * Archetype 1: Woven Ventilated Laundry Basket with Folded Bath Towel Stack
 * Archetype 2: Dual-Compartment Trash & Recycling Sort Station
 */
export function buildLaundryTrashAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const lidOpen01 = THREE.MathUtils.clamp(g.lidOpen ?? 0.25, 0, 1);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const stainlessMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#d4dce6'),
      roughness: 0.24,
      metalness: 0.88,
      clearcoat: 0.3,
      clearcoatRoughness: 0.22,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#0284c7'),
      roughness: 0.36,
      metalness: 0.1,
      clearcoat: 0.35,
    }),
  );
  const linerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b2029',
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  const wovenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c9a678',
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const towelMatA = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      roughness: 0.92,
      sheen: 0.65,
      sheenRoughness: 0.82,
    }),
  );
  const towelMatB = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#5eead4',
      roughness: 0.92,
      sheen: 0.65,
      sheenRoughness: 0.82,
    }),
  );

  const root = new THREE.Group();
  root.name = 'hk_laundry_trash_root';

  let lidPivot: THREE.Group | null = null;
  let lidPivotB: THREE.Group | null = null;
  let innerPail: THREE.Object3D | null = null;
  let towelStack: THREE.Group | null = null;
  const vrmAnchors: VrmAnchor[] = [];
  const partSockets: PartSocket[] = [];

  if (archetype === 0) {
    // ── ARCHETYPE 0: BRUSHED STAINLESS STEP TRASH BIN ──
    const r = 0.185;
    const h = 0.62;
    const wall = 0.01;
    const outerProfile = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(r, 0),
      new THREE.Vector2(r, h),
      new THREE.Vector2(r - wall, h),
      new THREE.Vector2(r - wall, wall),
      new THREE.Vector2(0.001, wall),
    ];
    const shell = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(outerProfile, 32)), stainlessMat);
    shell.name = 'trash_stainless_shell';
    shell.castShadow = true;
    shell.receiveShadow = true;
    root.add(shell);

    // Non-skid rubber base ring + upper black rim collar
    const baseRing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r + 0.005, r + 0.006, 0.024, 32)), linerMat);
    baseRing.position.y = 0.012;
    root.add(baseRing);
    const rimCollar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(r - 0.004, 0.009, 10, 32)), linerMat);
    rimCollar.rotation.x = Math.PI / 2;
    rimCollar.position.y = h;
    root.add(rimCollar);

    // Removable black inner liner bucket (lifts upward on explode!)
    const linerProfile = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(r - 0.022, 0),
      new THREE.Vector2(r - 0.018, h - 0.04),
      new THREE.Vector2(r - 0.026, h - 0.04),
      new THREE.Vector2(r - 0.028, 0.01),
      new THREE.Vector2(0.001, 0.01),
    ];
    innerPail = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(linerProfile, 26)), linerMat);
    innerPail.name = 'trash_removable_liner_pail';
    innerPail.position.y = 0.022;
    root.add(innerPail);

    // Steel foot pedal at front (+Z)
    const pedal = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.115, 0.018, 0.062, 0.005)), stainlessMat);
    pedal.name = 'trash_step_pedal';
    pedal.position.set(0, 0.032 - lidOpen01 * 0.016, r + 0.024);
    pedal.rotation.x = 0.12 + lidOpen01 * 0.16;
    pedal.castShadow = true;
    root.add(pedal);

    // Hinged Domed Stainless Lid (opens around rear hinge -Z)
    lidPivot = new THREE.Group();
    lidPivot.name = 'trash_hinged_lid';
    lidPivot.position.set(0, h + 0.006, -r + 0.008);
    const lidDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r - 0.006, r + 0.003, 0.026, 32)), stainlessMat);
    lidDisc.position.set(0, 0.013, r - 0.008);
    lidDisc.castShadow = true;
    lidPivot.add(lidDisc);
    const lidDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(r - 0.008, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.22)),
      stainlessMat,
    );
    lidDome.scale.y = 0.34;
    lidDome.position.set(0, -0.018, r - 0.008);
    lidPivot.add(lidDome);
    lidPivot.rotation.x = -lidOpen01 * 1.25;
    root.add(lidPivot);

    vrmAnchors.push(
      { id: 'bin_rear_carry', role: 'hand_grip_r', label: 'Rear Carry Hinge Handle', position: [0, h - 0.04, -r - 0.02], rotationEuler: [0, 0, 0] },
      { id: 'bin_pedal_foot', role: 'foot_rest_r', label: 'Step Foot Pedal', position: [0, 0.04, r + 0.03], rotationEuler: [0, 0, 0] },
    );
    partSockets.push({
      id: 'bin_liner_rim_socket',
      socketId: 'bin_liner_rim_socket',
      label: 'Removable 45L Liner Rim',
      role: 'receptacle',
      protocol: '45L / 13-Gallon Liner Collar',
      position: [0, h, 0],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      interfaceSpec: { boreDiameterM: 0.345 },
      connectsToId: 'hk_broom_dustpan_v1',
    });
  } else if (archetype === 1) {
    // ── ARCHETYPE 1: WOVEN LAUNDRY HAMPER + FOLDED TOWELS ──
    const rBot = 0.21;
    const rTop = 0.255;
    const h = 0.44;
    const wall = 0.014;
    const profile = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(rBot, 0),
      new THREE.Vector2(rTop, h),
      new THREE.Vector2(rTop + 0.008, h + 0.016),
      new THREE.Vector2(rTop - wall, h + 0.016),
      new THREE.Vector2(rBot - wall, wall),
      new THREE.Vector2(0.001, wall),
    ];
    const basket = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(profile, 32)), wovenMat);
    basket.name = 'woven_laundry_hamper';
    basket.scale.set(1.18, 1.0, 0.84);
    basket.castShadow = true;
    basket.receiveShadow = true;
    root.add(basket);

    // Woven horizontal rib bands
    for (let ring = 0; ring < 5; ring++) {
      const ty = 0.06 + ring * 0.082;
      const tr = rBot + (rTop - rBot) * (ty / h) + 0.004;
      const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(tr, 0.006, 8, 32)), wovenMat);
      band.rotation.x = Math.PI / 2;
      band.scale.set(1.18, 0.84, 1.0);
      band.position.y = ty;
      root.add(band);
    }

    // Ergonomic side carry handles (L & R)
    for (const side of [-1, 1]) {
      const hGrip = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.022, 0.028, 0.12, 0.008)), accentMat);
      hGrip.position.set(side * (rTop * 1.18 + 0.006), h + 0.01, 0);
      root.add(hGrip);
    }

    // Stack of softly folded bath towels tucked inside (lifts on explode!)
    towelStack = new THREE.Group();
    towelStack.name = 'folded_towels_stack';
    for (let t = 0; t < 4; t++) {
      const towel = new THREE.Mesh(
        trackGeo(makeChamferedBoxGeo(0.32, 0.058, 0.24, 0.02)),
        t % 2 === 0 ? towelMatA : towelMatB,
      );
      towel.position.set(0, 0.24 + t * 0.062, 0);
      towel.rotation.y = (t - 1.5) * 0.08;
      towel.castShadow = true;
      towelStack.add(towel);
    }
    root.add(towelStack);

    vrmAnchors.push(
      { id: 'hamper_grip_r', role: 'hand_grip_r', label: 'Hamper Right Handle', position: [rTop * 1.2, h + 0.01, 0], rotationEuler: [0, 0, 0] },
      { id: 'hamper_grip_l', role: 'hand_grip_l', label: 'Hamper Left Handle', position: [-rTop * 1.2, h + 0.01, 0], rotationEuler: [0, 0, 0] },
    );
    partSockets.push({
      id: 'hamper_laundry_load',
      socketId: 'iron_rest_cradle_socket',
      label: '60L Laundry Basket Cavity',
      role: 'receptacle',
      protocol: 'Ventilated Linen & Towel Hamper',
      position: [0, h * 0.72, 0],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'hk_iron_board_v1',
    });
  } else {
    // ── ARCHETYPE 2: DUAL RECYCLING & TRASH SORT STATION (true hollow dual-chamber cavities!) ──
    const binFloor = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.54, 0.024, 0.34, 0.008)), linerMat);
    binFloor.position.y = 0.012;
    root.add(binFloor);
    for (const sz of [-0.162, 0.162]) {
      const fbWall = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.54, 0.60, 0.016, 0.006)), stainlessMat);
      fbWall.position.set(0, 0.312, sz);
      fbWall.castShadow = true;
      fbWall.receiveShadow = true;
      root.add(fbWall);
    }
    for (const sx of [-0.262, 0, 0.262]) {
      const sideWall = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.016, 0.60, 0.324, 0.006)), sx === 0 ? linerMat : stainlessMat);
      sideWall.position.set(sx, 0.312, 0);
      sideWall.castShadow = true;
      root.add(sideWall);
    }
    // Dark inner liner buckets inside each chamber (visible when split lids swing open!)
    for (const [xOff, mat] of [
      [-0.132, linerMat],
      [0.132, accentMat],
    ] as const) {
      const rim = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.23, 0.028, 0.29, 0.004)), mat);
      rim.position.set(xOff, 0.59, 0);
      root.add(rim);
      const darkVoid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.54, 0.27)), linerMat);
      darkVoid.position.set(xOff, 0.295, 0);
      root.add(darkVoid);
    }

    const makeSplitLid = (xOff: number, mat: THREE.Material, openAmt: number): THREE.Group => {
      const piv = new THREE.Group();
      piv.position.set(xOff, 0.622, -0.155);
      const lid = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.248, 0.022, 0.31, 0.008)), mat);
      lid.position.set(0, 0.011, 0.155);
      lid.castShadow = true;
      piv.add(lid);
      piv.rotation.x = -openAmt * 1.2;
      return piv;
    };

    lidPivot = makeSplitLid(-0.132, linerMat, lidOpen01);
    lidPivotB = makeSplitLid(0.132, accentMat, lidOpen01 * 0.5);
    root.add(lidPivot, lidPivotB);

    // Dual front color-coded step pedals
    for (const [xOff, mat] of [
      [-0.132, linerMat],
      [0.132, accentMat],
    ] as const) {
      const pedal = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.11, 0.018, 0.056, 0.004)), mat);
      pedal.position.set(xOff, 0.028, 0.19);
      root.add(pedal);
    }

    vrmAnchors.push({
      id: 'recycle_pedal_foot',
      role: 'foot_rest_r',
      label: 'Recycling Bin Pedal',
      position: [0.132, 0.04, 0.19],
      rotationEuler: [0, 0, 0],
    });
    partSockets.push({
      id: 'dual_recycle_bays',
      socketId: 'bin_liner_rim_socket',
      label: 'Dual 30L+30L Sort Bays',
      role: 'receptacle',
      protocol: 'Dual Landfill / Recycling Bins',
      position: [0, 0.62, 0],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'hk_broom_dustpan_v1',
    });
  }

  groundGroupToZero(root);
  const basePailY = innerPail?.position.y ?? 0;
  const baseTowelY = towelStack?.position.y ?? 0;

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      if (lidPivot) lidPivot.rotation.x = -Math.min(1.4, lidOpen01 * 1.25 + explodeM * 0.65);
      if (lidPivotB) lidPivotB.rotation.x = -Math.min(1.4, lidOpen01 * 0.5 + explodeM * 0.55);
      if (innerPail) innerPail.position.y = basePailY + explodeM * 0.62;
      if (towelStack) towelStack.position.y = baseTowelY + explodeM * 0.42;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
