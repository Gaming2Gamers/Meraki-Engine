import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe } from '../../types/recipe';
import { createChamferedBoxGeometry } from '../../utils/chamferGeometry';
import {
  buildParallelTransportTube,
  clamp,
  createBraidedLineTexture,
  createCorkTexture,
  groundGroupToZero,
  lerp,
  safeMergeGeos,
} from './maritimeShared';

// ─────────────────────────────────────────────────────────────────────────────
// 1. FISHING POLE / ROD (Spinning, Baitcasting, Fly, Split-Cane Bamboo)
// ─────────────────────────────────────────────────────────────────────────────
export function buildFishingRodAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'FishingRodPole';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const gp = recipe.geometryParams;
  const archetype = Math.round(clamp(gp.archetype ?? 0, 0, 3)); // 0=Spinning,1=Baitcaster,2=Fly,3=Bamboo
  const lengthM = clamp(gp.lengthM ?? (archetype === 2 ? 2.65 : archetype === 3 ? 2.35 : 2.15), 1.6, 3.0);
  const flexBase = clamp(gp.flex ?? 0.28, 0, 1);

  const corkTex = createCorkTexture(recipe.seed);
  if (corkTex) track(corkTex);

  const blankMat = track(
    new THREE.MeshPhysicalMaterial({
      color:
        archetype === 3
          ? '#c4964c'
          : archetype === 2
            ? '#1c3b31'
            : recipe.materialParams.baseColor,
      roughness: archetype === 3 ? 0.24 : 0.28,
      metalness: archetype === 3 ? 0.08 : 0.42,
      clearcoat: 0.85,
    }),
  );

  const corkMat = track(
    new THREE.MeshStandardMaterial({
      color: archetype === 1 ? '#1e2228' : corkTex ? '#ffffff' : '#c9a273',
      ...(archetype !== 1 && corkTex ? { map: corkTex } : {}),
      roughness: archetype === 1 ? 0.84 : 0.78,
    }),
  );

  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: archetype === 3 ? '#c89b42' : '#2c3340',
      roughness: 0.26,
      metalness: 0.88,
    }),
  );

  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: recipe.materialParams.accentColor,
      roughness: 0.24,
      metalness: 0.82,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({ color: '#d8e0eb', roughness: 0.16, metalness: 0.94 }),
  );

  const ceramicMat = track(
    new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.12, metalness: 0.25 }),
  );

  const lineMat = track(
    new THREE.LineBasicMaterial({ color: '#e2f1f8', transparent: true, opacity: 0.92 }),
  );

  const strikeTipMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ff5a1f',
      roughness: 0.24,
      clearcoat: 0.85,
    }),
  );

  const bobberRedMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#ef233c', roughness: 0.16, clearcoat: 0.92 }),
  );
  const bobberWhiteMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.2, clearcoat: 0.88 }),
  );

  const standMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#2b2019', roughness: 0.42, clearcoat: 0.3 }),
  );

  const hideDisplayStand = (gp.hideDisplayStand ?? 0) >= 0.5;

  // Studio display stand grounded at y = 0 (omitted when rod is mounted in a boat rod holder)
  if (!hideDisplayStand) {
    const standGeos: THREE.BufferGeometry[] = [];
    const basePlate = createChamferedBoxGeometry(0.28, 0.024, 0.46, 0.006, 2);
    basePlate.translate(0, 0.012, -0.05);
    standGeos.push(basePlate);
    const rearPost = new THREE.CylinderGeometry(0.013, 0.017, 0.12, 12);
    rearPost.translate(0, 0.08, -0.2);
    standGeos.push(rearPost);
    const frontPost = new THREE.CylinderGeometry(0.011, 0.016, 0.34, 12);
    frontPost.translate(0, 0.19, 0.1);
    standGeos.push(frontPost);
    const sMerged = safeMergeGeos(standGeos);
    if (sMerged) {
      const sm = new THREE.Mesh(track(sMerged), standMat);
      sm.name = 'RodDisplayStand';
      sm.castShadow = true;
      sm.receiveShadow = true;
      root.add(sm);
    }
  }

  // Angled Rod Assembly anchored on stand cradle
  const rodBaseGroup = new THREE.Group();
  rodBaseGroup.name = 'FishingRodRig';
  rodBaseGroup.position.set(0, 0.14, -0.22);
  // Pitch forward & up at a classic presentation angle (approx 50° up)
  rodBaseGroup.rotation.x = -0.68;
  root.add(rodBaseGroup);

  // Handle + Cork Grip + Rounded Gimbal Butt Pommel (explode tier 0 anchor)
  const handleGroup = new THREE.Group();
  handleGroup.name = 'RodHandleGrip';

  const buttCap = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.018, 0.0165, 0.028, 16)),
    seatMat,
  );
  buttCap.rotation.x = Math.PI * 0.5;
  buttCap.position.set(0, 0, 0.015);
  handleGroup.add(buttCap);

  const buttPommel = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.0165, 14, 10)),
    ceramicMat,
  );
  buttPommel.scale.set(1, 1, 0.55);
  buttPommel.position.set(0, 0, 0.001);
  handleGroup.add(buttPommel);

  const gripLen = archetype === 1 ? 0.18 : 0.28;
  const rearGrip = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.0165, 0.0155, gripLen, 16)),
    corkMat,
  );
  rearGrip.rotation.x = Math.PI * 0.5;
  rearGrip.position.set(0, 0, 0.03 + gripLen * 0.5);
  rearGrip.castShadow = true;
  handleGroup.add(rearGrip);

  // Reel Seat (with anodized lock hoods + trigger hook on Baitcaster)
  const seatZ = 0.03 + gripLen + 0.065;
  const reelSeat = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.015, 0.015, 0.13, 16)),
    seatMat,
  );
  reelSeat.rotation.x = Math.PI * 0.5;
  reelSeat.position.set(0, 0, seatZ);
  handleGroup.add(reelSeat);

  for (const dz of [-0.048, 0.048]) {
    const nut = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 14)),
      accentMat,
    );
    nut.rotation.x = Math.PI * 0.5;
    nut.position.set(0, 0, seatZ + dz);
    handleGroup.add(nut);
  }

  if (archetype === 1) {
    // Chamfered Baitcaster finger trigger
    const trigger = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.01, 0.036, 0.016, 0.0025, 1)),
      seatMat,
    );
    trigger.position.set(0, -0.025, seatZ - 0.01);
    trigger.rotation.x = 0.35;
    handleGroup.add(trigger);
  }

  // Compact rigged reel silhouette when mounted into a boat gunwale rod holder so the setup is ready to fish
  if (hideDisplayStand) {
    const mountedReel = new THREE.Group();
    mountedReel.name = 'MountedBoatReel';
    const sideSign = archetype === 1 ? 1 : -1;
    const stem = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.012, 0.052, 0.022, 0.0025, 1)),
      seatMat,
    );
    stem.position.set(0, sideSign * 0.034, seatZ);
    stem.rotation.x = -sideSign * 0.22;
    mountedReel.add(stem);

    const body = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.044, 0.054, 0.068, 0.008, 2)),
      seatMat,
    );
    body.position.set(0, sideSign * 0.066, seatZ - 0.008);
    mountedReel.add(body);

    const spool = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.028, 0.026, 0.052, 16)),
      accentMat,
    );
    spool.rotation.x = Math.PI * 0.5;
    spool.position.set(0, sideSign * 0.068, seatZ + 0.032);
    mountedReel.add(spool);

    const bail = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.033, 0.0024, 8, 18, Math.PI * 1.25)),
      chromeMat,
    );
    bail.position.set(0, sideSign * 0.068, seatZ + 0.038);
    mountedReel.add(bail);

    const crank = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.048, 0.008, 0.01, 0.002, 1)),
      chromeMat,
    );
    crank.position.set(0.036, sideSign * 0.066, seatZ - 0.006);
    mountedReel.add(crank);

    handleGroup.add(mountedReel);
  }

  // Foregrip
  const foreZ = seatZ + 0.105;
  const foreGrip = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.012, 0.015, 0.08, 16)),
    corkMat,
  );
  foreGrip.rotation.x = Math.PI * 0.5;
  foreGrip.position.set(0, 0, foreZ);
  handleGroup.add(foreGrip);

  const windCheck = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.0135, 0.0135, 0.014, 14)),
    accentMat,
  );
  windCheck.rotation.x = Math.PI * 0.5;
  windCheck.position.set(0, 0, foreZ + 0.045);
  handleGroup.add(windCheck);

  rodBaseGroup.add(handleGroup);

  // Parabolic Flexible Blank + Line Guides + Dynamic Fishing Line
  const blankStartZ = foreZ + 0.045;
  const blankLen = lengthM - blankStartZ;
  const curveSamples = 28;
  const guideCount = archetype === 2 ? 9 : 7;

  const blankGroup = new THREE.Group();
  blankGroup.name = 'RodBlankAndGuides';
  rodBaseGroup.add(blankGroup);

  let blankMesh: THREE.Mesh | null = null;
  let strikeTipMesh: THREE.Mesh | null = null;
  const guideGroups: THREE.Group[] = [];
  const linePts = [new THREE.Vector3(), new THREE.Vector3()];
  const lineGeo = track(new THREE.BufferGeometry().setFromPoints(linePts));
  const lineMesh = new THREE.Line(lineGeo, lineMat);
  lineMesh.name = 'FishingLine';
  lineMesh.frustumCulled = false;
  root.add(lineMesh);

  // Classic red/white pear bobber float hanging at end of line
  const bobberGroup = new THREE.Group();
  bobberGroup.name = 'BobberFloat';
  const bTop = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.028, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
    bobberRedMat,
  );
  const bBot = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.028, 16, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)),
    bobberWhiteMat,
  );
  const bStem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.0036, 0.0036, 0.09, 8)),
    strikeTipMat,
  );
  bobberGroup.add(bTop, bBot, bStem);
  root.add(bobberGroup);

  // Pre-build line guides (ceramic ring + wire feet)
  const guidesSide = archetype === 1 ? 1 : -1; // Baitcaster topside (+Y), Spinning/Fly underside (-Y)
  for (let i = 0; i < guideCount; i++) {
    const t = (i + 1) / guideCount;
    const ringR = lerp(archetype === 0 ? 0.017 : 0.01, 0.0042, Math.pow(t, 0.72));
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(ringR, 0.0014, 6, 14)),
      chromeMat,
    );
    const ceramic = new THREE.Mesh(
      track(new THREE.TorusGeometry(ringR * 0.86, 0.0009, 6, 14)),
      ceramicMat,
    );
    const leg = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0014, 0.0014, ringR * 1.45, 6)),
      chromeMat,
    );
    leg.position.y = -guidesSide * ringR * 0.75;
    ring.position.y = guidesSide * ringR * 0.9;
    ceramic.position.y = guidesSide * ringR * 0.9;
    g.add(ring, ceramic, leg);
    blankGroup.add(g);
    guideGroups.push(g);
  }

  let lastFlexBuilt = -1;
  const tipLocalPos = new THREE.Vector3();
  const tipWorldPos = new THREE.Vector3();
  const rootWorldQuat = new THREE.Quaternion();
  const invRootWorldQuat = new THREE.Quaternion();
  const localGravityDir = new THREE.Vector3(0, -1, 0);
  const swayLateralDir = new THREE.Vector3(1, 0, 0);
  const swayForeAftDir = new THREE.Vector3(0, 0, 1);

  function sampleCurvePoint(t: number, flexAmt: number, out: THREE.Vector3): THREE.Vector3 {
    // Smooth parabolic tip droop (downward in rod local Y)
    const bend = flexAmt * 0.62 * Math.pow(t, 2.35);
    out.set(0, -bend * blankLen * 0.62, blankStartZ + t * blankLen * (1 - flexAmt * 0.14 * t));
    return out;
  }

  function rebuildBlankIfNeeded(flexAmt: number): void {
    if (Math.abs(flexAmt - lastFlexBuilt) < 0.008 && blankMesh) return;
    lastFlexBuilt = flexAmt;

    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < curveSamples; i++) {
      pts.push(sampleCurvePoint(i / (curveSamples - 1), flexAmt, new THREE.Vector3()));
    }
    const newGeo = buildParallelTransportTube(
      pts,
      (t) => lerp(0.0098, 0.0033, Math.pow(t, 0.8)),
      10,
      true,
    );
    if (blankMesh) {
      blankMesh.geometry.dispose();
      blankMesh.geometry = newGeo;
    } else {
      blankMesh = new THREE.Mesh(newGeo, blankMat);
      blankMesh.castShadow = true;
      blankGroup.add(blankMesh);
    }

    // High-visibility offshore coral-orange strike-indicator tip wrap on top 14% of blank
    const tipPts: THREE.Vector3[] = [];
    for (let i = 0; i < 7; i++) {
      const tt = lerp(0.86, 1.0, i / 6);
      tipPts.push(sampleCurvePoint(tt, flexAmt, new THREE.Vector3()));
    }
    const tipGeo = buildParallelTransportTube(
      tipPts,
      (u) => lerp(0.0044, 0.0036, u),
      10,
      true,
    );
    if (strikeTipMesh) {
      strikeTipMesh.geometry.dispose();
      strikeTipMesh.geometry = tipGeo;
    } else {
      strikeTipMesh = new THREE.Mesh(tipGeo, strikeTipMat);
      strikeTipMesh.castShadow = true;
      blankGroup.add(strikeTipMesh);
    }

    // Place guides smoothly along the bent blank
    const tmp = new THREE.Vector3();
    for (let i = 0; i < guideGroups.length; i++) {
      const t = (i + 1) / guideGroups.length;
      sampleCurvePoint(t, flexAmt, tmp);
      guideGroups[i].position.copy(tmp);
    }

    sampleCurvePoint(1.0, flexAmt, tipLocalPos);
  }

  function syncLineAndBobber(elapsed: number): void {
    // Keep lineMesh at exact root origin so groundGroupToZero never double-offsets line vertices
    lineMesh.position.set(0, 0, 0);
    root.updateMatrixWorld(true);

    tipWorldPos.copy(tipLocalPos);
    blankGroup.localToWorld(tipWorldPos);
    root.worldToLocal(tipWorldPos);

    // Project true world gravity (0, -1, 0) into root local space so boat-mounted angled rods drop dead-plumb vertical
    root.getWorldQuaternion(rootWorldQuat);
    invRootWorldQuat.copy(rootWorldQuat).invert();
    localGravityDir.set(0, -1, 0).applyQuaternion(invRootWorldQuat).normalize();
    swayLateralDir.set(1, 0, 0).applyQuaternion(invRootWorldQuat);
    swayForeAftDir.set(0, 0, 1).applyQuaternion(invRootWorldQuat);

    const dropSpan = hideDisplayStand ? 0.52 : Math.min(0.58, Math.max(0.22, tipWorldPos.y - 0.18));
    const swayX = Math.sin(elapsed * 1.4) * 0.014;
    const swayZ = Math.cos(elapsed * 1.1) * 0.012;
    const bobPos = tipWorldPos
      .clone()
      .addScaledVector(localGravityDir, dropSpan)
      .addScaledVector(swayLateralDir, swayX)
      .addScaledVector(swayForeAftDir, swayZ);

    const lp = lineGeo.getAttribute('position') as THREE.BufferAttribute;
    lp.setXYZ(0, tipWorldPos.x, tipWorldPos.y, tipWorldPos.z);
    lp.setXYZ(1, bobPos.x, bobPos.y, bobPos.z);
    lp.needsUpdate = true;
    lineGeo.computeBoundingSphere();

    bobberGroup.position.copy(bobPos);
    // Keep red top hemisphere of bobber upright toward world +Y with gentle water/breeze pendulum sway
    bobberGroup.quaternion.copy(invRootWorldQuat);
    bobberGroup.rotateZ(Math.sin(elapsed * 2.0) * 0.07);
  }

  rebuildBlankIfNeeded(flexBase);
  // Position line & bobber cleanly before grounding so rest bounds and static boat-mounted snaps match
  syncLineAndBobber(0);
  groundGroupToZero(root, true);
  syncLineAndBobber(0);

  // Compute exact grounded cork butt-grip plug socket & reel seat receptacle in root space
  root.updateMatrixWorld(true);
  const buttSocketLocal = new THREE.Vector3(0, 0, 0.16); // 16cm up butt so lower cork grip slides cleanly inside 24cm boat holder tube
  rodBaseGroup.localToWorld(buttSocketLocal);
  root.worldToLocal(buttSocketLocal);

  const seatSocketLocal = new THREE.Vector3(0, -0.022, seatZ);
  rodBaseGroup.localToWorld(seatSocketLocal);
  root.worldToLocal(seatSocketLocal);

  const buttOutAxis = new THREE.Vector3(0, -Math.sin(0.68), -Math.cos(0.68)).normalize();
  const r4 = (v: number): number => Number(v.toFixed(4));

  const partSockets = [
    {
      id: 'rod_butt_holder_plug',
      socketId: 'boat_rod_holder',
      role: 'plug' as const,
      label: 'Cork Butt Grip Plug',
      protocol: 'Stainless 30° Gunwale Rod Holder Tube',
      position: [r4(buttSocketLocal.x), r4(buttSocketLocal.y), r4(buttSocketLocal.z)] as [
        number,
        number,
        number,
      ],
      axis: [r4(buttOutAxis.x), r4(buttOutAxis.y), r4(buttOutAxis.z)] as [number, number, number],
      rotationEuler: [0.68, Math.PI, 0] as [number, number, number],
      connectsToId: 'boat_sailboat_v1',
      interfaceSpec: { shaftDiameterM: 0.034, shaftLengthM: 0.16, clearanceM: 0.004 },
    },
    {
      id: 'rod_reel_seat',
      socketId: 'fishing_reel_foot_seat',
      role: 'receptacle' as const,
      label: 'Locking Reel Seat',
      protocol: 'Standard Spin/Cast Reel Foot Hood',
      position: [r4(seatSocketLocal.x), r4(seatSocketLocal.y), r4(seatSocketLocal.z)] as [
        number,
        number,
        number,
      ],
      axis: [0, 0, 1] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      connectsToId: 'fish_reel_unit_v1',
      interfaceSpec: { widthM: 0.018, thicknessM: 0.004, clearanceM: 0.002 },
    },
  ];

  const rodBasePosZ = rodBaseGroup.position.z;
  const vrmAnchors = [
    {
      id: 'anchor_rod_grip_r',
      role: 'hand_grip_r' as const,
      position: [0, 0.25, seatZ * 0.65] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: 'Primary Reel Seat Grip',
    },
    {
      id: 'anchor_rod_grip_l',
      role: 'hand_grip_l' as const,
      position: [0, 0.21, -0.02] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: 'Butt Cast Grip',
    },
  ];

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    update: (_dt, elapsed, explodeM) => {
      const ex = clamp(explodeM, 0, 0.4);
      blankGroup.position.z = ex * 0.45;
      handleGroup.position.z = -ex * 0.25;
      rodBaseGroup.position.z = rodBasePosZ;

      // Subtle living fish-fight tip pulse
      const liveFlex = clamp(flexBase + Math.sin(elapsed * 2.1) * 0.08 + Math.sin(elapsed * 5.2) * 0.02, 0.02, 1);
      rebuildBlankIfNeeded(liveFlex);
      syncLineAndBobber(elapsed);
    },
    dispose: () => {
      if (blankMesh) blankMesh.geometry.dispose();
      if (strikeTipMesh) strikeTipMesh.geometry.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. FISHING REEL (Spinning, Baitcasting, Large-Arbor Fly) with Cutaway Gears
// ─────────────────────────────────────────────────────────────────────────────
export function buildFishingReelAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'FishingReelUnit';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const gp = recipe.geometryParams;
  const archetype = Math.round(clamp(gp.archetype ?? 0, 0, 2)); // 0=Spinning,1=Baitcaster,2=Fly
  const cutaway = (gp.cutaway ?? 0) > 0.5;
  const scaleM = 1.65; // slightly enlarged display specimen scale (still pocket-sized ~0.22m on desk!)

  const lineTex = createBraidedLineTexture(recipe.materialParams.accentColor);
  if (lineTex) track(lineTex);

  const corkTex = createCorkTexture(recipe.seed + 19);
  if (corkTex) track(corkTex);

  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: recipe.materialParams.baseColor,
      roughness: 0.24,
      metalness: 0.78,
      clearcoat: 0.65,
      transparent: cutaway,
      opacity: cutaway ? 0.35 : 1.0,
    }),
  );

  const anodizedMat = track(
    new THREE.MeshStandardMaterial({
      color: recipe.materialParams.accentColor,
      roughness: 0.22,
      metalness: 0.9,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({ color: '#d9e3ed', roughness: 0.14, metalness: 0.96 }),
  );

  const brassGearMat = track(
    new THREE.MeshStandardMaterial({ color: '#d1a243', roughness: 0.24, metalness: 0.92 }),
  );

  const lineMat = track(
    new THREE.MeshStandardMaterial({
      color: lineTex ? '#ffffff' : recipe.materialParams.accentColor,
      ...(lineTex ? { map: lineTex } : {}),
      roughness: 0.52,
      metalness: 0.15,
    }),
  );

  const corkMat = track(
    new THREE.MeshStandardMaterial({
      color: corkTex ? '#ffffff' : '#c9a273',
      ...(corkTex ? { map: corkTex } : {}),
      roughness: 0.76,
    }),
  );

  const standMat = track(
    new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.44, metalness: 0.68 }),
  );

  // Minimal machined display stand grounded at y = 0
  const basePlate = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.068, 0.074, 0.016, 24)),
    standMat,
  );
  basePlate.position.y = 0.008;
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  root.add(basePlate);

  const post = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.009, 0.012, 0.11, 14)),
    chromeMat,
  );
  post.position.y = 0.065;
  root.add(post);

  const reelGroup = new THREE.Group();
  reelGroup.name = 'ReelMechanism';
  reelGroup.scale.setScalar(scaleM);
  reelGroup.position.set(0, 0.135, 0);
  root.add(reelGroup);

  // T-bar Mounting Foot
  const footBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.014, 0.006, 0.068)), bodyMat);
  footBar.position.set(0, 0.052, 0);
  reelGroup.add(footBar);
  const footStem = new THREE.Mesh(track(new THREE.BoxGeometry(0.012, 0.044, 0.014)), bodyMat);
  footStem.position.set(0, 0.032, 0);
  reelGroup.add(footStem);

  // Main Housing Sideplates (explode outward to reveal brass gears!)
  const housingGroup = new THREE.Group();
  housingGroup.name = 'ReelHousing';
  const mainBody = new THREE.Mesh(
    track(
      archetype === 2
        ? new THREE.CylinderGeometry(0.044, 0.044, 0.032, 24)
        : new THREE.BoxGeometry(archetype === 1 ? 0.068 : 0.038, 0.044, archetype === 1 ? 0.058 : 0.062),
    ),
    bodyMat,
  );
  if (archetype === 2) mainBody.rotation.z = Math.PI * 0.5;
  mainBody.castShadow = true;
  housingGroup.add(mainBody);
  reelGroup.add(housingGroup);

  // Internal Cutaway Gears (Brass Main Drive Gear + Pinion)
  const gearGroup = new THREE.Group();
  gearGroup.name = 'CutawayGearTrain';
  const mainGear = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.019, 0.019, 0.008, 18)),
    brassGearMat,
  );
  mainGear.rotation.z = Math.PI * 0.5;
  mainGear.position.set(0.006, -0.004, 0);
  gearGroup.add(mainGear);

  // Gear teeth pegs for mechanical authenticity
  const toothGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const t = new THREE.BoxGeometry(0.008, 0.004, 0.003);
    t.rotateX(a);
    t.translate(0.006, -0.004 + Math.cos(a) * 0.02, Math.sin(a) * 0.02);
    toothGeos.push(t);
  }
  const teethMerged = safeMergeGeos(toothGeos);
  if (teethMerged) gearGroup.add(new THREE.Mesh(track(teethMerged), brassGearMat));

  const pinionGear = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.007, 0.007, 0.024, 12)),
    chromeMat,
  );
  pinionGear.rotation.x = Math.PI * 0.5;
  pinionGear.position.set(0.006, 0.004, 0.02);
  gearGroup.add(pinionGear);
  reelGroup.add(gearGroup);

  // Perforated Anodized Spool wound with braided line
  const spoolGroup = new THREE.Group();
  spoolGroup.name = 'LineSpool';
  if (archetype === 0) {
    spoolGroup.position.set(0, 0, 0.048);
    const lineCore = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.02, 0.02, 0.036, 20)),
      lineMat,
    );
    lineCore.rotation.x = Math.PI * 0.5;
    spoolGroup.add(lineCore);
    for (const dz of [-0.019, 0.019]) {
      const flange = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 24)),
        anodizedMat,
      );
      flange.rotation.x = Math.PI * 0.5;
      flange.position.z = dz;
      spoolGroup.add(flange);
    }
    const dragCap = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.015, 0.017, 0.014, 14)),
      anodizedMat,
    );
    dragCap.rotation.x = Math.PI * 0.5;
    dragCap.position.z = 0.024;
    spoolGroup.add(dragCap);
  } else {
    const spoolR = archetype === 2 ? 0.034 : 0.02;
    const spoolW = archetype === 2 ? 0.022 : 0.034;
    const lineCore = new THREE.Mesh(
      track(new THREE.CylinderGeometry(spoolR * 0.84, spoolR * 0.84, spoolW, 24)),
      lineMat,
    );
    lineCore.rotation.z = Math.PI * 0.5;
    spoolGroup.add(lineCore);
    for (const dx of [-spoolW * 0.5, spoolW * 0.5]) {
      const flange = new THREE.Mesh(
        track(new THREE.CylinderGeometry(spoolR, spoolR, 0.004, 24)),
        anodizedMat,
      );
      flange.rotation.z = Math.PI * 0.5;
      flange.position.x = dx;
      spoolGroup.add(flange);
    }
  }
  reelGroup.add(spoolGroup);

  // Rotating Bail Arm + Rotor Cup + Main Oscillation Spool Shaft (Spinning Reel)
  let bailRotor: THREE.Group | null = null;
  if (archetype === 0) {
    const spoolShaft = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0045, 0.0045, 0.072, 12)),
      chromeMat,
    );
    spoolShaft.rotation.x = Math.PI * 0.5;
    spoolShaft.position.set(0, 0, 0.032);
    reelGroup.add(spoolShaft);

    bailRotor = new THREE.Group();
    bailRotor.position.set(0, 0, 0.034);
    const rotorCup = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.033, 0.018, 0.018, 20)),
      bodyMat,
    );
    rotorCup.rotation.x = Math.PI * 0.5;
    rotorCup.position.set(0, 0, -0.004);
    bailRotor.add(rotorCup);

    const armGeos: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.BoxGeometry(0.007, 0.01, 0.042);
      arm.translate(sx * 0.032, 0, 0.012);
      armGeos.push(arm);
    }
    const mergedArms = safeMergeGeos(armGeos);
    if (mergedArms) bailRotor.add(new THREE.Mesh(track(mergedArms), bodyMat));

    const bailWire = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.034, 0.0022, 8, 24, Math.PI * 1.1)),
      chromeMat,
    );
    bailWire.position.set(0, 0, 0.03);
    bailWire.rotation.z = -0.15;
    bailRotor.add(bailWire);
    reelGroup.add(bailRotor);
  }

  // Swept Crank Arm + Drive-Shaft Boss + Star Drag + Cork Handle Knob
  const crankPivot = new THREE.Group();
  crankPivot.name = 'CrankHandle';
  crankPivot.position.set(archetype === 2 ? 0.022 : 0.038, -0.002, 0);

  const driveShaftLen = archetype === 2 ? 0.022 : 0.036;
  const driveShaft = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.0055, 0.0065, driveShaftLen, 12)),
    chromeMat,
  );
  driveShaft.rotation.z = Math.PI * 0.5;
  driveShaft.position.set(-driveShaftLen * 0.5 + 0.008, 0, 0);
  crankPivot.add(driveShaft);

  if (archetype !== 2) {
    // 4-point star drag wheel
    const starGeos: THREE.BufferGeometry[] = [];
    for (let s = 0; s < 4; s++) {
      const st = new THREE.BoxGeometry(0.004, 0.034, 0.008);
      st.rotateX((s / 4) * Math.PI);
      starGeos.push(st);
    }
    const starMerged = safeMergeGeos(starGeos);
    if (starMerged) {
      const star = new THREE.Mesh(track(starMerged), anodizedMat);
      star.position.x = -0.006;
      crankPivot.add(star);
    }
  }

  const crankArm = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.005, 0.056, 0.01)),
    chromeMat,
  );
  crankArm.position.set(0.006, 0.022, 0);
  crankPivot.add(crankArm);

  const knobPin = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.0038, 0.0038, 0.022, 10)),
    chromeMat,
  );
  knobPin.rotation.z = Math.PI * 0.5;
  knobPin.position.set(0.015, 0.044, 0);
  crankPivot.add(knobPin);

  const knob = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.009, 0.008, 0.028, 12)),
    corkMat,
  );
  knob.rotation.z = Math.PI * 0.5;
  knob.position.set(0.021, 0.044, 0);
  crankPivot.add(knob);

  reelGroup.add(crankPivot);

  groundGroupToZero(root, true);

  const vrmAnchors = [
    {
      id: 'anchor_reel_crank',
      role: 'hand_grip_r' as const,
      position: [0.095, 0.14, 0] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: 'Crank Knob Grip',
    },
    {
      id: 'anchor_reel_seat_foot',
      role: 'strap_mount' as const,
      position: [0, 0.22, 0] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: 'Rod Reel Seat Foot',
    },
  ];

  return {
    root,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (_dt, elapsed, explodeM) => {
      const ex = clamp(explodeM, 0, 0.35);
      housingGroup.position.x = -ex * 0.08;
      spoolGroup.position.z = (archetype === 0 ? 0.048 : 0) + ex * (archetype === 0 ? 0.1 : 0);
      crankPivot.position.x = (archetype === 2 ? 0.022 : 0.038) + ex * 0.11;

      const spinRate = 2.6;
      crankPivot.rotation.x = elapsed * spinRate;
      mainGear.rotation.x = elapsed * spinRate;
      pinionGear.rotation.z = -elapsed * spinRate * 3.1;

      if (bailRotor) {
        bailRotor.rotation.z = elapsed * spinRate * 2.2;
        spoolGroup.position.z =
          (archetype === 0 ? 0.048 : 0) + ex * 0.1 + Math.sin(elapsed * 2.5) * 0.004;
      } else {
        spoolGroup.rotation.x = elapsed * spinRate * 2.8;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
