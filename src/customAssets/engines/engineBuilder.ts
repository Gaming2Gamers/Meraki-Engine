import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bevelRawPrimitiveGeometry } from '../../utils/universalCadBeveler';
import {
  EngineId,
  EngineSpec,
  evaluateFourStroke,
  getEngineSpec,
  sampleEpitrochoidPoints,
  sampleWankelRotorPoints,
  solveSliderCrank,
  StrokePhase,
} from './engineMath';
import { buildMuseumTurbofan } from './turbofanBuilder';

export interface BuildEngineResult {
  root: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
  applyExplode: (explodeM: number) => void;
  updateMotion: (
    dt: number,
    crankAngleRad: number,
    redlineRatio: number,
    ignitionOn: boolean,
    cutawayOpen: boolean,
    highlightedTier: string | null,
  ) => { cyl1Phase?: StrokePhase };
}

function makeMat(
  disposables: Array<{ dispose: () => void }>,
  opts: THREE.MeshPhysicalMaterialParameters,
): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial(opts);
  disposables.push(m);
  return m;
}

function mergeGeos(
  geos: THREE.BufferGeometry[],
  disposables: Array<{ dispose: () => void }>,
): THREE.BufferGeometry {
  let addedTris = 0;
  const maxAddedTris = 3800;
  const prepared = geos.map((raw) => {
    let source = raw;
    if (addedTris < maxAddedTris && (raw.type === 'BoxGeometry' || raw.type === 'CylinderGeometry')) {
      const beveled = bevelRawPrimitiveGeometry(raw, 'chamfer', { boxSegments: 1 });
      if (beveled) {
        const oldTris = raw.index
          ? raw.index.count / 3
          : (raw.getAttribute('position')?.count ?? 0) / 3;
        const newTris = beveled.index
          ? beveled.index.count / 3
          : (beveled.getAttribute('position')?.count ?? 0) / 3;
        if (addedTris + Math.max(0, newTris - oldTris) <= maxAddedTris) {
          addedTris += Math.max(0, newTris - oldTris);
          source = beveled;
        } else {
          beveled.dispose();
        }
      }
    }
    const g = source.index ? source.toNonIndexed() : source.clone();
    if (source !== raw) source.dispose();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  prepared.forEach((g) => g.dispose());
  geos.forEach((g) => g.dispose());
  if (!merged) {
    throw new Error('Failed to merge engine static BufferGeometries');
  }
  disposables.push(merged);
  return merged;
}

function addStand(
  root: THREE.Group,
  halfSpanZ: number,
  topY: number,
  baseHalfWidthX: number,
  disposables: Array<{ dispose: () => void }>,
  postHalfWidthX?: number,
): void {
  const stand = new THREE.Group();
  stand.name = 'engine_dyno_stand';
  const baseMat = makeMat(disposables, { color: 0x161a22, roughness: 0.48, metalness: 0.72 });
  const trimMat = makeMat(disposables, { color: 0xd9a441, roughness: 0.28, metalness: 0.92 });
  const postMat = makeMat(disposables, { color: 0x2c3442, roughness: 0.35, metalness: 0.85 });

  const baseW = Math.max(0.42, baseHalfWidthX * 2.1);
  const baseD = halfSpanZ * 2.3;
  const baseGeo = new THREE.BoxGeometry(baseW, 0.022, baseD);
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.011;
  base.receiveShadow = true;
  base.castShadow = true;
  stand.add(base);

  const railGeo = new THREE.BoxGeometry(baseW + 0.008, 0.004, 0.012);
  const rails = new THREE.InstancedMesh(railGeo, trimMat, 2);
  const m = new THREE.Matrix4();
  [-1, 1].forEach((sz, idx) => {
    m.makeTranslation(0, 0.022, sz * (baseD * 0.49));
    rails.setMatrixAt(idx, m);
  });
  rails.instanceMatrix.needsUpdate = true;
  stand.add(rails);

  const pX = postHalfWidthX ?? Math.max(0.08, baseHalfWidthX * 0.42);
  const pZ = halfSpanZ * 0.72;
  const postH = Math.max(0.04, topY - 0.02);
  const frameGeos: THREE.BufferGeometry[] = [];
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const pg = new THREE.CylinderGeometry(0.014, 0.019, postH, 12);
      pg.translate(sx * pX, 0.02 + postH * 0.5, sz * pZ);
      frameGeos.push(pg);
    }
    const cg = new THREE.BoxGeometry(pX * 2 + 0.036, 0.014, 0.032);
    cg.translate(0, topY, sz * pZ);
    frameGeos.push(cg);
  }
  const standFrame = new THREE.Mesh(mergeGeos(frameGeos, disposables), postMat);
  standFrame.castShadow = true;
  stand.add(standFrame);

  disposables.push(baseGeo, railGeo);
  root.add(stand);
}

function makeClosedShape(pts: Array<[number, number]>): THREE.Shape {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => {
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  });
  s.closePath();
  return s;
}

export function buildProceduralCutawayEngine(engineId: EngineId): BuildEngineResult {
  const spec: EngineSpec = getEngineSpec(engineId);
  const disposables: Array<{ dispose: () => void }> = [];

  const root = new THREE.Group();
  root.name = `engine_${engineId}`;
  const pivot = new THREE.Group();
  pivot.name = 'engine_body_pivot';
  root.add(pivot);

  const blockTier = new THREE.Group();
  blockTier.name = 'tier_block';
  const crankTier = new THREE.Group();
  crankTier.name = 'tier_crank';
  const pistonsTier = new THREE.Group();
  pistonsTier.name = 'tier_pistons';
  const headTier = new THREE.Group();
  headTier.name = 'tier_head';
  const manifoldsTier = new THREE.Group();
  manifoldsTier.name = 'tier_manifolds';
  pivot.add(blockTier, crankTier, pistonsTier, headTier, manifoldsTier);

  // Shared museum-cutaway PBR palette
  const castAlumMat = makeMat(disposables, { color: spec.baseColorHex, roughness: 0.42, metalness: 0.78 });
  const darkIronMat = makeMat(disposables, { color: 0x353b45, roughness: 0.46, metalness: 0.84 });
  const machinedSteelMat = makeMat(disposables, { color: 0xd4dae2, roughness: 0.18, metalness: 0.96 });
  const accentMat = makeMat(disposables, { color: spec.accentColorHex, roughness: 0.34, metalness: 0.62, clearcoat: 0.4 });
  const cutPaintMat = makeMat(disposables, { color: 0xc22727, roughness: 0.52, metalness: 0.25 }); // Classic museum cutaway red!
  const copperMat = makeMat(disposables, { color: 0xc97b42, roughness: 0.28, metalness: 0.92 });
  const bronzeMat = makeMat(disposables, { color: 0x9b7a42, roughness: 0.32, metalness: 0.9 });
  const shroudShell = new THREE.Group();
  shroudShell.name = 'cutaway_removable_cover';
  blockTier.add(shroudShell);
  const cutawayCaps = new THREE.Group();
  cutawayCaps.name = 'cutaway_crimson_caps';
  blockTier.add(cutawayCaps);

  // Dynamic visual bindings
  interface PistonRig {
    piston: THREE.Group;
    rod: THREE.Group;
    chamberMat: THREE.MeshStandardMaterial;
    intakeValve?: THREE.Mesh;
    exhaustValve?: THREE.Mesh;
    phaseOffsetDeg: number;
    crankPhaseRad: number;
    bankAngleRad: number;
    baseZ: number;
    crankRadius: number;
    rodLength: number;
    boreTopLocalY: number;
    baseIntakeY: number;
    baseExhaustY: number;
  }
  const pistonRigs: PistonRig[] = [];
  const camShafts: THREE.Object3D[] = [];
  let v8AuxPulleyInst: THREE.InstancedMesh | null = null;
  let v8AuxPulleyDefs: Array<{ x: number; y: number; r: number; ratio: number }> = [];
  let v8PistonInst: THREE.InstancedMesh | null = null;
  let v8RodInst: THREE.InstancedMesh | null = null;
  interface InstancedV8PistonRig {
    index: number;
    chamberMat: THREE.MeshStandardMaterial;
    phaseOffsetDeg: number;
    crankPhaseRad: number;
    bankAngleRad: number;
    baseZ: number;
    crankY: number;
    crankRadius: number;
    rodLength: number;
  }
  const v8InstancedPistonRigs: InstancedV8PistonRig[] = [];
  let v8CutawayIntakeValves: THREE.InstancedMesh | null = null;
  let v8CutawayExhaustValves: THREE.InstancedMesh | null = null;
  let v8ValveZOffsets: number[] = [];
  let v8RightBankCycles: number[] = [];
  let crankShaft: THREE.Object3D | null = null;
  let hpSpool: THREE.Object3D | null = null;
  const rotaryRotors: Array<{ group: THREE.Group; eccentricOffset: number; phase: number; sparkMat: THREE.MeshStandardMaterial }> = [];
  let combustorMat: THREE.MeshStandardMaterial | null = null;
  let flameCoreMat: THREE.MeshStandardMaterial | null = null;
  let centerAxisY = 0.26;

  // =========================================================================
  // 1) INLINE-4 DOHC 16V CUTAWAY ENGINE
  // =========================================================================
  if (engineId === 'eng_inline_4_dohc') {
    const crankY = 0.19;
    centerAxisY = crankY + 0.1;
    const crankR = 0.044;
    const rodL = 0.125;
    const cylSpacing = 0.112;
    const zOffsets = [-1.5 * cylSpacing, -0.5 * cylSpacing, 0.5 * cylSpacing, 1.5 * cylSpacing];
    // Flat-plane 180° throws & 1-3-4-2 4-stroke cycle offsets (deg)
    const crankPhases = [0, Math.PI, Math.PI, 0];
    const cycleOffsets = [0, 540, 180, 360]; // 1-3-4-2 firing order!

    addStand(root, 0.24, crankY - 0.125, 0.21, disposables, 0.068);

    // Oil pan sump
    const panGeo = new THREE.BoxGeometry(0.185, 0.06, 0.49);
    const pan = new THREE.Mesh(panGeo, darkIronMat);
    pan.position.set(0, crankY - 0.095, 0);
    pan.castShadow = true;
    blockTier.add(pan);
    disposables.push(panGeo);

    // Half-cutaway cast aluminum cylinder block (rear wall + end bulkheads merged!)
    const rearWallGeo = new THREE.BoxGeometry(0.085, 0.21, 0.475);
    rearWallGeo.translate(-0.068, crankY + 0.11, 0);
    const bulkL = new THREE.BoxGeometry(0.185, 0.21, 0.022);
    bulkL.translate(-0.01, crankY + 0.11, -0.235);
    const bulkR = new THREE.BoxGeometry(0.185, 0.21, 0.022);
    bulkR.translate(-0.01, crankY + 0.11, 0.235);
    const blockMergedGeo = mergeGeos([rearWallGeo, bulkL, bulkR], disposables);
    const blockMesh = new THREE.Mesh(blockMergedGeo, castAlumMat);
    blockMesh.castShadow = true;
    blockTier.add(blockMesh);

    // Red machined cutaway trim strips (only visible when Cutaway is OPEN!)
    const cutL = new THREE.BoxGeometry(0.008, 0.205, 0.014);
    cutL.translate(0.082, crankY + 0.11, -0.228);
    const cutR = new THREE.BoxGeometry(0.008, 0.205, 0.014);
    cutR.translate(0.082, crankY + 0.11, 0.228);
    const cutMergedGeo = mergeGeos([cutL, cutR], disposables);
    cutawayCaps.add(new THREE.Mesh(cutMergedGeo, cutPaintMat));

    // Full whole-engine front closure (ribbed cast-aluminum block + freeze plugs + head deck + ribbed red DOHC valve cover)
    const blockCoverParts: THREE.BufferGeometry[] = [];
    const blockCover = new THREE.BoxGeometry(0.095, 0.215, 0.45);
    blockCover.translate(0.052, crankY + 0.11, 0);
    blockCoverParts.push(blockCover);
    // Horizontal die-cast structural stiffening ribs along block exterior
    for (const ry of [-0.045, 0.005, 0.055]) {
      const rib = new THREE.BoxGeometry(0.012, 0.011, 0.435);
      rib.translate(0.101, crankY + 0.11 + ry, 0);
      blockCoverParts.push(rib);
    }
    // 4 machined freeze plug bosses along outer water jacket
    for (const fz of zOffsets) {
      const plug = new THREE.CylinderGeometry(0.016, 0.017, 0.012, 14);
      plug.rotateZ(Math.PI * 0.5);
      plug.translate(0.102, crankY + 0.145, fz);
      blockCoverParts.push(plug);
    }
    // Front timing belt sprocket hubs (crankshaft + twin cam gears + water pump idler) seated inside z=+0.258 belt loop
    const pulleyDefs: Array<[number, number, number]> = [
      [0, crankY + 0.006, 0.026],
      [-0.038, crankY + 0.268, 0.028],
      [0.036, crankY + 0.268, 0.028],
      [0.018, crankY + 0.125, 0.02],
    ];
    for (const [px, py, pr] of pulleyDefs) {
      const p = new THREE.CylinderGeometry(pr, pr, 0.018, 18);
      p.rotateX(Math.PI * 0.5);
      p.translate(px, py, 0.258);
      blockCoverParts.push(p);
    }
    const headCover = new THREE.BoxGeometry(0.078, 0.046, 0.468);
    headCover.translate(0.056, crankY + 0.236, 0);
    blockCoverParts.push(headCover);
    const coverMesh = new THREE.Mesh(mergeGeos(blockCoverParts, disposables), castAlumMat);
    coverMesh.castShadow = true;
    shroudShell.add(coverMesh);

    // Sculpted red DOHC valve cover with twin cam humps + oil filler cap + 4 coil-pack bosses
    const valveParts: THREE.BufferGeometry[] = [];
    const vcBase = new THREE.BoxGeometry(0.118, 0.034, 0.466);
    vcBase.translate(0.014, crankY + 0.275, 0);
    valveParts.push(vcBase);
    for (const hx of [-0.024, 0.048]) {
      const hump = new THREE.BoxGeometry(0.04, 0.018, 0.456);
      hump.translate(hx, crankY + 0.296, 0);
      valveParts.push(hump);
    }
    for (const cz of zOffsets) {
      const coil = new THREE.CylinderGeometry(0.014, 0.016, 0.02, 12);
      coil.translate(0.012, crankY + 0.302, cz);
      valveParts.push(coil);
    }
    const oilCap = new THREE.CylinderGeometry(0.02, 0.022, 0.022, 16);
    oilCap.translate(0.048, crankY + 0.314, 0.165);
    valveParts.push(oilCap);
    const valveCap = new THREE.Mesh(mergeGeos(valveParts, disposables), accentMat);
    valveCap.castShadow = true;
    shroudShell.add(valveCap);

    // Half-cutaway cylinder sleeves (1 InstancedMesh!) + combustion discs + pistons + H-beam rods
    const sleeveGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.148, 22, 1, true, Math.PI * 0.55, Math.PI * 1.15);
    const sleeveMat = makeMat(disposables, { color: 0x677180, roughness: 0.26, metalness: 0.92, side: THREE.DoubleSide });
    const sleeveInst = new THREE.InstancedMesh(sleeveGeo, sleeveMat, 4);
    const tmpM = new THREE.Matrix4();
    const tmpQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 0.48);
    const tmpS = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < 4; i++) {
      tmpM.compose(new THREE.Vector3(0, crankY + 0.132, zOffsets[i]!), tmpQ, tmpS);
      sleeveInst.setMatrixAt(i, tmpM);
    }
    sleeveInst.instanceMatrix.needsUpdate = true;
    blockTier.add(sleeveInst);

    const pistonGeo = new THREE.CylinderGeometry(0.0405, 0.0405, 0.048, 22);
    const rTop = new THREE.TorusGeometry(0.041, 0.0022, 6, 22);
    rTop.rotateX(Math.PI * 0.5);
    rTop.translate(0, 0.016, 0);
    const rBot = new THREE.TorusGeometry(0.041, 0.0022, 6, 22);
    rBot.rotateX(Math.PI * 0.5);
    rBot.translate(0, 0.007, 0);
    const ringPairGeo = mergeGeos([rTop, rBot], disposables);

    const rodStem = new THREE.BoxGeometry(0.014, rodL, 0.018);
    rodStem.translate(0, rodL * 0.5, 0);
    const bigEndGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.022, 12);
    bigEndGeo.rotateX(Math.PI * 0.5);
    const forgedRodGeo = mergeGeos([rodStem, bigEndGeo], disposables);
    const glowGeo = new THREE.CylinderGeometry(0.039, 0.039, 0.028, 18);
    const valveGeo = new THREE.CylinderGeometry(0.011, 0.003, 0.052, 12);
    disposables.push(sleeveGeo, pistonGeo, glowGeo, valveGeo);

    crankShaft = new THREE.Group();
    crankShaft.name = 'inline4_crankshaft';
    crankShaft.position.set(0, crankY, 0);
    crankTier.add(crankShaft);

    const crankSteelParts: THREE.BufferGeometry[] = [];
    const journalGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.52, 16);
    journalGeo.rotateX(Math.PI * 0.5);
    crankSteelParts.push(journalGeo);

    const pinGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.038, 12);
    pinGeo.rotateX(Math.PI * 0.5);
    const pinGeos: THREE.BufferGeometry[] = [];

    for (let i = 0; i < 4; i++) {
      const z = zOffsets[i]!;
      const cp = crankPhases[i]!;
      const web = new THREE.BoxGeometry(0.034, 0.09, 0.014);
      web.translate(0, -0.012, 0);
      web.rotateZ(-cp);
      web.translate(0, 0, z);
      crankSteelParts.push(web);

      const pin = pinGeo.clone();
      pin.translate(0, crankR, 0);
      pin.rotateZ(-cp);
      pin.translate(0, 0, z);
      pinGeos.push(pin);
    }
    pinGeo.dispose();
    const mergedCrankSteel = mergeGeos(crankSteelParts, disposables);
    crankShaft.add(new THREE.Mesh(mergedCrankSteel, machinedSteelMat));
    const mergedPins = mergeGeos(pinGeos, disposables);
    crankShaft.add(new THREE.Mesh(mergedPins, bronzeMat));

    // Heavy toothed flywheel at rear end (-Z)
    const fwGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.024, 28);
    fwGeo.rotateX(Math.PI * 0.5);
    const fw = new THREE.Mesh(fwGeo, darkIronMat);
    fw.position.z = -0.265;
    crankShaft.add(fw);
    const fwRimGeo = new THREE.TorusGeometry(0.115, 0.008, 8, 32);
    const fwRim = new THREE.Mesh(fwRimGeo, copperMat);
    fwRim.position.z = -0.265;
    crankShaft.add(fwRim);
    disposables.push(fwGeo, fwRimGeo);

    for (let i = 0; i < 4; i++) {
      const z = zOffsets[i]!;
      const cp = crankPhases[i]!;

      // Piston + merged compression ring pair
      const pGrp = new THREE.Group();
      pGrp.position.set(0, crankY + 0.12, z);
      pGrp.add(new THREE.Mesh(pistonGeo, machinedSteelMat));
      pGrp.add(new THREE.Mesh(ringPairGeo, darkIronMat));
      pistonsTier.add(pGrp);

      // Connecting rod pivoted at crankpin (single merged forged rod + big-end collar!)
      const rGrp = new THREE.Group();
      rGrp.position.set(0, crankY, z);
      rGrp.add(new THREE.Mesh(forgedRodGeo, copperMat));
      pistonsTier.add(rGrp);

      // Live 4-stroke combustion chamber glow disc
      const cMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.65,
        roughness: 0.2,
      });
      disposables.push(cMat);
      const glow = new THREE.Mesh(glowGeo, cMat);
      glow.position.set(0, crankY + 0.205, z);
      pistonsTier.add(glow);

      // Intake & exhaust valves
      const iValve = new THREE.Mesh(valveGeo, machinedSteelMat);
      iValve.position.set(-0.022, crankY + 0.236, z);
      iValve.rotation.z = -0.18;
      const eValve = new THREE.Mesh(valveGeo, copperMat);
      eValve.position.set(0.022, crankY + 0.236, z);
      eValve.rotation.z = 0.18;
      headTier.add(iValve, eValve);

      pistonRigs.push({
        piston: pGrp,
        rod: rGrp,
        chamberMat: cMat,
        intakeValve: iValve,
        exhaustValve: eValve,
        phaseOffsetDeg: cycleOffsets[i]!,
        crankPhaseRad: cp,
        bankAngleRad: 0,
        baseZ: z,
        crankRadius: crankR,
        rodLength: rodL,
        boreTopLocalY: crankY + 0.205,
        baseIntakeY: crankY + 0.236,
        baseExhaustY: crankY + 0.236,
      });
    }

    // DOHC head + twin camshafts (merged cam lobes per shaft!)
    const headBaseGeo = new THREE.BoxGeometry(0.145, 0.045, 0.47);
    const headBase = new THREE.Mesh(headBaseGeo, castAlumMat);
    headBase.position.set(-0.022, crankY + 0.236, 0);
    headTier.add(headBase);
    const coverGeo = new THREE.BoxGeometry(0.088, 0.036, 0.465);
    const cover = new THREE.Mesh(coverGeo, accentMat);
    cover.position.set(-0.048, crankY + 0.278, 0);
    cover.castShadow = true;
    headTier.add(cover);
    const camGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.49, 12);
    camGeo.rotateX(Math.PI * 0.5);
    for (const sx of [-0.036, 0.032]) {
      const cam = new THREE.Group();
      cam.position.set(sx, crankY + 0.278, 0);
      cam.add(new THREE.Mesh(camGeo, machinedSteelMat));
      const lobeGeos: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 4; i++) {
        const lobe = new THREE.CylinderGeometry(0.015, 0.012, 0.014, 10);
        lobe.rotateX(Math.PI * 0.5);
        lobe.translate(0, 0.008, 0);
        lobe.rotateZ(cycleOffsets[i]! * (Math.PI / 360));
        lobe.translate(0, 0, zOffsets[i]!);
        lobeGeos.push(lobe);
      }
      cam.add(new THREE.Mesh(mergeGeos(lobeGeos, disposables), copperMat));
      headTier.add(cam);
      camShafts.push(cam);
    }
    disposables.push(headBaseGeo, coverGeo, camGeo);

    // Swept 4-into-1 tubular exhaust headers merged into 1 draw call!
    const pipeMat = makeMat(disposables, { color: 0xb9956b, roughness: 0.26, metalness: 0.9 });
    const headerGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const z = zOffsets[i]!;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.095, crankY + 0.228, z),
        new THREE.Vector3(-0.185, crankY + 0.215, z * 0.85),
        new THREE.Vector3(-0.195, crankY + 0.085, z * 0.35),
        new THREE.Vector3(-0.185, crankY + 0.01, -0.06),
      ]);
      headerGeos.push(new THREE.TubeGeometry(curve, 16, 0.015, 8, false));
    }
    const headersMesh = new THREE.Mesh(mergeGeos(headerGeos, disposables), pipeMat);
    headersMesh.castShadow = true;
    manifoldsTier.add(headersMesh);

    const plenumParts: THREE.BufferGeometry[] = [];
    const plenumGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.41, 16);
    plenumGeo.rotateX(Math.PI * 0.5);
    plenumGeo.translate(-0.145, crankY + 0.305, 0);
    plenumParts.push(plenumGeo);
    // Front machined throttle body housing & TPS flange on Inline-4 intake plenum
    const i4Tb = new THREE.CylinderGeometry(0.028, 0.033, 0.052, 16);
    i4Tb.rotateX(Math.PI * 0.5);
    i4Tb.translate(-0.145, crankY + 0.305, 0.228);
    plenumParts.push(i4Tb);
    // Billet fuel rail + 4 injector bosses along intake runners
    const i4Rail = new THREE.CylinderGeometry(0.0085, 0.0085, 0.40, 10);
    i4Rail.rotateX(Math.PI * 0.5);
    i4Rail.translate(-0.092, crankY + 0.276, 0);
    plenumParts.push(i4Rail);
    for (let i = 0; i < 4; i++) {
      const z = zOffsets[i]!;
      const runCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.145, crankY + 0.295, z),
        new THREE.Vector3(-0.115, crankY + 0.268, z),
        new THREE.Vector3(-0.075, crankY + 0.242, z),
      ]);
      plenumParts.push(new THREE.TubeGeometry(runCurve, 8, 0.016, 10, false));
      const inj = new THREE.CylinderGeometry(0.0055, 0.0055, 0.032, 8);
      inj.rotateZ(-0.45);
      inj.translate(-0.084, crankY + 0.260, z);
      plenumParts.push(inj);
    }
    const intakeMesh = new THREE.Mesh(mergeGeos(plenumParts, disposables), castAlumMat);
    intakeMesh.castShadow = true;
    manifoldsTier.add(intakeMesh);

    // Front timing sprockets & belt connecting crankshaft to twin overhead cams (+Z end)
    const beltPts = [
      new THREE.Vector2(-0.03, crankY - 0.01),
      new THREE.Vector2(0.03, crankY - 0.01),
      new THREE.Vector2(0.056, crankY + 0.285),
      new THREE.Vector2(-0.06, crankY + 0.285),
    ];
    const beltShape = new THREE.Shape(beltPts);
    const beltHole = new THREE.Path([
      new THREE.Vector2(-0.018, crankY + 0.005),
      new THREE.Vector2(-0.044, crankY + 0.268),
      new THREE.Vector2(0.04, crankY + 0.268),
      new THREE.Vector2(0.018, crankY + 0.005),
    ]);
    beltShape.holes.push(beltHole);
    const beltGeo = new THREE.ExtrudeGeometry(beltShape, { depth: 0.014, bevelEnabled: false });
    beltGeo.translate(0, 0, 0.252);
    disposables.push(beltGeo);
    crankTier.add(new THREE.Mesh(beltGeo, darkIronMat));

  // =========================================================================
  // 2) 90° CROSSPLANE V8 CUTAWAY ENGINE
  // =========================================================================
  } else if (engineId === 'eng_v8_crossplane') {
    const crankY = 0.21;
    centerAxisY = crankY + 0.08;
    const crankR = 0.04;
    const rodL = 0.115;
    const cylSpacing = 0.108;
    const zOffsets = [-1.5 * cylSpacing, -0.5 * cylSpacing, 0.5 * cylSpacing, 1.5 * cylSpacing];
    const crankPhases = [0, Math.PI * 0.5, Math.PI * 1.5, Math.PI]; // Iconic 90° crossplane!

    addStand(root, 0.24, crankY - 0.123, 0.28, disposables, 0.098);

    // Finned cast-iron deep-sump oil pan + sump drain flange (merged into 1 draw call)
    const sumpParts: THREE.BufferGeometry[] = [];
    const panMain = new THREE.BoxGeometry(0.24, 0.056, 0.485);
    panMain.translate(0, crankY - 0.088, 0);
    sumpParts.push(panMain);
    const panFlange = new THREE.BoxGeometry(0.268, 0.012, 0.502);
    panFlange.translate(0, crankY - 0.058, 0);
    sumpParts.push(panFlange);
    for (let f = -3; f <= 3; f++) {
      const fin = new THREE.BoxGeometry(0.21, 0.008, 0.008);
      fin.translate(0, crankY - 0.118, f * 0.062);
      sumpParts.push(fin);
    }
    const panMesh = new THREE.Mesh(mergeGeos(sumpParts, disposables), darkIronMat);
    panMesh.castShadow = true;
    blockTier.add(panMesh);

    // Sculpted cast-aluminum V-block core (port cylinder bank casing + valley web + rear bellhousing flange)
    const v8BlockCoreParts: THREE.BufferGeometry[] = [];
    const valleyGeo = new THREE.BoxGeometry(0.096, 0.092, 0.445);
    valleyGeo.translate(0, crankY + 0.095, -0.005);
    v8BlockCoreParts.push(valleyGeo);
    // Solid port (-X) outer cylinder bank jacket with cast ribs & freeze plugs
    const portBankJacket = new THREE.BoxGeometry(0.072, 0.185, 0.458);
    portBankJacket.rotateZ(-Math.PI * 0.25);
    portBankJacket.translate(-0.118, crankY + 0.112, -0.012);
    v8BlockCoreParts.push(portBankJacket);
    for (const fz of zOffsets) {
      const plug = new THREE.CylinderGeometry(0.015, 0.016, 0.014, 12);
      plug.rotateZ(-Math.PI * 0.25);
      plug.translate(-0.146, crankY + 0.088, fz - 0.012);
      v8BlockCoreParts.push(plug);
    }
    // Rear bellhousing mounting arch
    const bellArch = new THREE.CylinderGeometry(0.142, 0.152, 0.024, 24, 1, false, -Math.PI * 0.6, Math.PI * 1.2);
    bellArch.rotateZ(Math.PI * 0.5);
    bellArch.rotateX(Math.PI * 0.5);
    bellArch.translate(0, crankY + 0.01, -0.242);
    v8BlockCoreParts.push(bellArch);
    // Alternator & accessory mounting bracket on upper-front port bank
    const altBody = new THREE.CylinderGeometry(0.040, 0.040, 0.072, 16);
    altBody.rotateX(Math.PI * 0.5);
    altBody.translate(-0.128, crankY + 0.175, 0.212);
    v8BlockCoreParts.push(altBody);
    const v8CoreMesh = new THREE.Mesh(mergeGeos(v8BlockCoreParts, disposables), castAlumMat);
    v8CoreMesh.castShadow = true;
    blockTier.add(v8CoreMesh);

    // Removable Whole-Engine Starboard (+X) Bank Closure & Front Timing Cover (hidden when Cutaway is OPEN!)
    const v8CoverParts: THREE.BufferGeometry[] = [];
    const frontTimingCover = new THREE.BoxGeometry(0.22, 0.21, 0.026);
    frontTimingCover.translate(0, crankY + 0.055, 0.232);
    v8CoverParts.push(frontTimingCover);
    const stbdBankWall = new THREE.BoxGeometry(0.074, 0.188, 0.458);
    stbdBankWall.rotateZ(Math.PI * 0.25);
    stbdBankWall.translate(0.118, crankY + 0.112, 0.012);
    v8CoverParts.push(stbdBankWall);
    for (const fz of zOffsets) {
      const plug = new THREE.CylinderGeometry(0.015, 0.016, 0.014, 12);
      plug.rotateZ(Math.PI * 0.25);
      plug.translate(0.146, crankY + 0.088, fz + 0.012);
      v8CoverParts.push(plug);
    }
    const v8CloseMesh = new THREE.Mesh(mergeGeos(v8CoverParts, disposables), castAlumMat);
    v8CloseMesh.castShadow = true;
    shroudShell.add(v8CloseMesh);

    // Removable outer half of the starboard finned valve cover (seals starboard head in Whole-Engine mode!)
    const stbdVcCloseParts: THREE.BufferGeometry[] = [];
    const stbdVcOuter = new THREE.BoxGeometry(0.064, 0.044, 0.454);
    stbdVcOuter.translate(0.026, 0.252, 0.012);
    stbdVcCloseParts.push(stbdVcOuter);
    for (const fx of [0.006, 0.024, 0.042]) {
      const fin = new THREE.BoxGeometry(0.007, 0.010, 0.444);
      fin.translate(fx, 0.278, 0.012);
      stbdVcCloseParts.push(fin);
    }
    for (let k = 0; k < stbdVcCloseParts.length; k++) {
      stbdVcCloseParts[k]!.rotateZ(-Math.PI * 0.25);
      stbdVcCloseParts[k]!.translate(0, crankY, 0);
    }
    const stbdVcCloseMesh = new THREE.Mesh(mergeGeos(stbdVcCloseParts, disposables), accentMat);
    stbdVcCloseMesh.castShadow = true;
    shroudShell.add(stbdVcCloseMesh);

    // Crimson museum cutaway section caps along starboard block deck & cutaway valve cover rim (visible when Cutaway is OPEN!)
    const v8CutCapParts: THREE.BufferGeometry[] = [];
    for (const sz of [-0.214, 0.238]) {
      const endRim = new THREE.BoxGeometry(0.078, 0.185, 0.010);
      endRim.rotateZ(Math.PI * 0.25);
      endRim.translate(0.112, crankY + 0.112, sz);
      v8CutCapParts.push(endRim);
    }
    const deckRim = new THREE.BoxGeometry(0.014, 0.016, 0.452);
    deckRim.rotateZ(-Math.PI * 0.25);
    deckRim.translate(0.172, crankY + 0.185, 0.012);
    v8CutCapParts.push(deckRim);
    const vcCutRim = new THREE.BoxGeometry(0.010, 0.044, 0.452);
    vcCutRim.translate(-0.004, 0.252, 0.012);
    vcCutRim.rotateZ(-Math.PI * 0.25);
    vcCutRim.translate(0, crankY, 0);
    v8CutCapParts.push(vcCutRim);
    cutawayCaps.add(new THREE.Mesh(mergeGeos(v8CutCapParts, disposables), cutPaintMat));

    // Crossplane Forged Crankshaft + Teardrop Counterweights + Bronze Crankpins + Front Harmonic Balancer
    crankShaft = new THREE.Group();
    crankShaft.name = 'v8_crossplane_crankshaft';
    crankShaft.position.set(0, crankY, 0);
    crankTier.add(crankShaft);

    const v8SteelParts: THREE.BufferGeometry[] = [];
    const jGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.56, 16);
    jGeo.rotateX(Math.PI * 0.5);
    v8SteelParts.push(jGeo);
    // Front machined ribbed harmonic balancer crank pulley (+Z = +0.268)
    const damperHub = new THREE.CylinderGeometry(0.048, 0.048, 0.024, 24);
    damperHub.rotateX(Math.PI * 0.5);
    damperHub.translate(0, 0, 0.268);
    v8SteelParts.push(damperHub);
    // Spoke windows on harmonic balancer so rotation is visually crisp
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.BoxGeometry(0.072, 0.012, 0.028);
      spoke.rotateZ((s * Math.PI) / 4);
      spoke.translate(0, 0, 0.268);
      v8SteelParts.push(spoke);
    }

    const v8PinGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const z = zOffsets[i]!;
      const cp = crankPhases[i]!;
      for (const wz of [-0.022, 0.022]) {
        const cw = new THREE.CylinderGeometry(0.046, 0.046, 0.011, 14, 1, false, 0, Math.PI * 1.15);
        cw.rotateX(Math.PI * 0.5);
        cw.rotateZ(-cp + Math.PI * 0.42);
        cw.translate(0, 0, z + wz);
        v8SteelParts.push(cw);
      }
      const web = new THREE.BoxGeometry(0.032, 0.076, 0.016);
      web.translate(0, 0.014, 0);
      web.rotateZ(-cp);
      web.translate(0, 0, z);
      v8SteelParts.push(web);

      const pin = new THREE.CylinderGeometry(0.0145, 0.0145, 0.046, 12);
      pin.rotateX(Math.PI * 0.5);
      pin.translate(0, crankR, 0);
      pin.rotateZ(-cp);
      pin.translate(0, 0, z);
      v8PinGeos.push(pin);
    }
    // Merge brass flywheel starter ring gear into v8PinGeos (bronzeMat) to save 1 draw call!
    const fwRimGeo = new THREE.TorusGeometry(0.125, 0.009, 8, 32);
    fwRimGeo.translate(0, 0, -0.268);
    v8PinGeos.push(fwRimGeo);

    crankShaft.add(new THREE.Mesh(mergeGeos(v8SteelParts, disposables), machinedSteelMat));
    crankShaft.add(new THREE.Mesh(mergeGeos(v8PinGeos, disposables), bronzeMat));

    const fwGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.024, 28);
    fwGeo.rotateX(Math.PI * 0.5);
    const fw = new THREE.Mesh(fwGeo, darkIronMat);
    fw.position.z = -0.268;
    crankShaft.add(fw);
    disposables.push(fwGeo);

    // Front Serpentine Accessory Pulleys (Water Pump, Alternator, Idler Tensioner) batched in 1 InstancedMesh!
    v8AuxPulleyDefs = [
      { x: 0, y: crankY + 0.112, r: 0.036, ratio: 1.35 }, // Water pump pulley
      { x: -0.128, y: crankY + 0.175, r: 0.028, ratio: 2.2 }, // Alternator pulley
      { x: 0.088, y: crankY + 0.145, r: 0.024, ratio: -1.8 }, // Tensioner idler pulley
    ];
    const sharedPulleyGeo = new THREE.CylinderGeometry(1, 1, 0.020, 18);
    sharedPulleyGeo.rotateX(Math.PI * 0.5);
    const crossBar = new THREE.BoxGeometry(1.75, 0.24, 0.024);
    const pulleyVisualGeo = mergeGeos([sharedPulleyGeo, crossBar], disposables);
    v8AuxPulleyInst = new THREE.InstancedMesh(pulleyVisualGeo, machinedSteelMat, v8AuxPulleyDefs.length);
    v8AuxPulleyInst.frustumCulled = false;
    const initPulleyM = new THREE.Matrix4();
    const initPulleyQ = new THREE.Quaternion();
    v8AuxPulleyDefs.forEach((pd, idx) => {
      initPulleyM.compose(
        new THREE.Vector3(pd.x, pd.y, 0.268),
        initPulleyQ,
        new THREE.Vector3(pd.r, pd.r, 1),
      );
      v8AuxPulleyInst!.setMatrixAt(idx, initPulleyM);
    });
    v8AuxPulleyInst.instanceMatrix.needsUpdate = true;
    crankTier.add(v8AuxPulleyInst);

    // CNC Lathe-Turned Piston with 3 Machined Compression/Oil Ring Grooves (bottom-to-top outer wall for outward +r/+y normals!)
    const pistonProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, 0.012),
      new THREE.Vector2(0.034, 0.012),
      new THREE.Vector2(0.034, -0.022),
      new THREE.Vector2(0.039, -0.022),
      new THREE.Vector2(0.039, 0.001),
      new THREE.Vector2(0.035, 0.001), // Oil control ring groove
      new THREE.Vector2(0.035, 0.004),
      new THREE.Vector2(0.039, 0.004),
      new THREE.Vector2(0.039, 0.008),
      new THREE.Vector2(0.0355, 0.008), // Second scraper ring groove
      new THREE.Vector2(0.0355, 0.0105),
      new THREE.Vector2(0.039, 0.0105),
      new THREE.Vector2(0.039, 0.0145),
      new THREE.Vector2(0.0355, 0.0145), // Top compression ring groove
      new THREE.Vector2(0.0355, 0.017),
      new THREE.Vector2(0.039, 0.017),
      new THREE.Vector2(0.039, 0.022),
      new THREE.Vector2(0.034, 0.024),
      new THREE.Vector2(0.001, 0.024),
    ];
    const pGeo = new THREE.LatheGeometry(pistonProfile, 22);
    pGeo.computeVertexNormals();

    // Forged H-Beam Connecting Rod + Big-End Bearing Cap + Small-End Wrist Pin Boss (merged into 1 mesh!)
    const rodBeam = new THREE.BoxGeometry(0.014, rodL, 0.016);
    rodBeam.translate(0, rodL * 0.5, 0);
    const rodWebRecess = new THREE.BoxGeometry(0.007, rodL * 0.68, 0.020);
    rodWebRecess.translate(0, rodL * 0.5, 0);
    const rodBigEnd = new THREE.CylinderGeometry(0.020, 0.020, 0.020, 14);
    rodBigEnd.rotateX(Math.PI * 0.5);
    const rodSmallEnd = new THREE.CylinderGeometry(0.013, 0.013, 0.018, 12);
    rodSmallEnd.rotateX(Math.PI * 0.5);
    rodSmallEnd.translate(0, rodL, 0);
    const rGeo = mergeGeos([rodBeam, rodWebRecess, rodBigEnd, rodSmallEnd], disposables);

    const glowGeo = new THREE.CylinderGeometry(0.037, 0.037, 0.024, 16);
    // Open half-cylinder cutaway sleeve: solid wall on valley/back (0.85*PI .. 1.85*PI), 100% WIDE OPEN toward (+X, +Z) hero camera!
    const sleeveRightGeo = new THREE.CylinderGeometry(0.043, 0.043, 0.136, 20, 1, true, Math.PI * 0.88, Math.PI * 0.98);
    const sleeveLeftGeo = new THREE.CylinderGeometry(0.043, 0.043, 0.136, 20, 1, true, Math.PI * 0.15, Math.PI * 1.15);
    const sleeveMat = makeMat(disposables, { color: 0x677180, roughness: 0.24, metalness: 0.92, side: THREE.DoubleSide });
    disposables.push(pGeo, glowGeo, sleeveRightGeo, sleeveLeftGeo);

    // Build Left (-45°, Port) and Right (+45°, Starboard Cutaway) cylinder banks
    const bankAngles = [-Math.PI * 0.25, Math.PI * 0.25];
    const bankCycles = [
      [0, 540, 270, 90],
      [450, 180, 630, 360],
    ];
    v8RightBankCycles = bankCycles[1]!;
    const allHeaderGeos: THREE.BufferGeometry[] = [];

    // Batch all 8 V8 pistons into 1 InstancedMesh and all 8 forged connecting rods into 1 InstancedMesh (saves 14 draw calls!)
    v8PistonInst = new THREE.InstancedMesh(pGeo, machinedSteelMat, 8);
    v8PistonInst.frustumCulled = false;
    v8RodInst = new THREE.InstancedMesh(rGeo, copperMat, 8);
    v8RodInst.frustumCulled = false;
    pistonsTier.add(v8PistonInst, v8RodInst);

    for (let b = 0; b < 2; b++) {
      const bankAng = bankAngles[b]!;
      const zShift = b === 1 ? 0.012 : -0.012;
      const bankGrp = new THREE.Group();
      bankGrp.position.set(0, crankY, 0);
      bankGrp.rotation.z = -bankAng;
      headTier.add(bankGrp);

      // Machined aluminum cylinder head deck + 4 spark plug porcelain boots
      const headDeckParts: THREE.BufferGeometry[] = [];
      const deckBase = new THREE.BoxGeometry(0.112, 0.036, 0.456);
      deckBase.translate(0, 0.214, zShift);
      headDeckParts.push(deckBase);
      for (let i = 0; i < 4; i++) {
        const plug = new THREE.CylinderGeometry(0.007, 0.0085, 0.038, 10);
        plug.rotateZ(b === 1 ? -0.65 : 0.65);
        plug.translate(b === 1 ? 0.066 : -0.066, 0.220, zOffsets[i]! + zShift);
        headDeckParts.push(plug);
      }
      const headDeckMesh = new THREE.Mesh(mergeGeos(headDeckParts, disposables), castAlumMat);
      headDeckMesh.castShadow = true;
      bankGrp.add(headDeckMesh);

      // Finned Cast-Magnesium Racing Valve Cover:
      // Port bank (b=0) gets full finned cover + oil cap + bolts; Starboard bank (b=1) gets inner cutaway half so cam & valves show when Cutaway is OPEN!
      const vcParts: THREE.BufferGeometry[] = [];
      if (b === 0) {
        const vcBody = new THREE.BoxGeometry(0.114, 0.044, 0.454);
        vcBody.translate(0, 0.252, zShift);
        vcParts.push(vcBody);
        for (const fx of [-0.040, -0.020, 0, 0.020, 0.040]) {
          const fin = new THREE.BoxGeometry(0.007, 0.010, 0.444);
          fin.translate(fx, 0.278, zShift);
          vcParts.push(fin);
        }
        const oilCap = new THREE.CylinderGeometry(0.020, 0.022, 0.020, 14);
        oilCap.translate(-0.018, 0.286, 0.155);
        vcParts.push(oilCap);
      } else {
        const vcInnerHalf = new THREE.BoxGeometry(0.052, 0.044, 0.454);
        vcInnerHalf.translate(-0.032, 0.252, zShift);
        vcParts.push(vcInnerHalf);
        for (const fx of [-0.044, -0.024]) {
          const fin = new THREE.BoxGeometry(0.007, 0.010, 0.444);
          fin.translate(fx, 0.278, zShift);
          vcParts.push(fin);
        }
      }
      const vcMesh = new THREE.Mesh(mergeGeos(vcParts, disposables), accentMat);
      vcMesh.castShadow = true;
      bankGrp.add(vcMesh);

      // Spinning Overhead Camshaft WITH 8 Machined Cam Lobes merged onto the shaft!
      const camParts: THREE.BufferGeometry[] = [];
      const camShaftBar = new THREE.CylinderGeometry(0.009, 0.009, 0.47, 12);
      camShaftBar.rotateX(Math.PI * 0.5);
      camParts.push(camShaftBar);
      // Front cam sprocket gear
      const camGear = new THREE.CylinderGeometry(0.026, 0.026, 0.012, 16);
      camGear.rotateX(Math.PI * 0.5);
      camGear.translate(0, 0, 0.238);
      camParts.push(camGear);
      for (let i = 0; i < 4; i++) {
        const cz = zOffsets[i]! + zShift;
        const lobeAng = bankCycles[b]![i]! * (Math.PI / 360);
        for (const lz of [-0.014, 0.014]) {
          const lobe = new THREE.CylinderGeometry(0.015, 0.011, 0.011, 10);
          lobe.rotateX(Math.PI * 0.5);
          lobe.translate(0, 0.007, 0);
          lobe.rotateZ(lobeAng + (lz > 0 ? 0.9 : 0));
          lobe.translate(0, 0, cz + lz);
          camParts.push(lobe);
        }
      }
      const camMesh = new THREE.Mesh(mergeGeos(camParts, disposables), machinedSteelMat);
      camMesh.position.set(0.008, 0.242, 0);
      bankGrp.add(camMesh);
      camShafts.push(camMesh);

      // Live reciprocating Intake & Exhaust Valves on the starboard cutaway cylinder head (2 InstancedMeshes = 2 draw calls!)
      if (b === 1) {
        const vStem = new THREE.CylinderGeometry(0.0032, 0.0032, 0.044, 8);
        const vHead = new THREE.CylinderGeometry(0.0125, 0.0035, 0.007, 12);
        vHead.translate(0, -0.021, 0);
        const vSpring = new THREE.CylinderGeometry(0.0085, 0.0085, 0.022, 10, 1, true);
        vSpring.translate(0, 0.006, 0);
        const fullValveGeo = mergeGeos([vStem, vHead, vSpring], disposables);

        v8CutawayIntakeValves = new THREE.InstancedMesh(fullValveGeo, machinedSteelMat, 4);
        v8CutawayExhaustValves = new THREE.InstancedMesh(fullValveGeo, copperMat, 4);
        v8CutawayIntakeValves.frustumCulled = false;
        v8CutawayExhaustValves.frustumCulled = false;
        v8ValveZOffsets = zOffsets.map((zo) => zo + zShift);
        const initM = new THREE.Matrix4();
        for (let i = 0; i < 4; i++) {
          initM.makeTranslation(-0.010, 0.220, v8ValveZOffsets[i]! - 0.014);
          v8CutawayIntakeValves.setMatrixAt(i, initM);
          initM.makeTranslation(0.018, 0.220, v8ValveZOffsets[i]! + 0.014);
          v8CutawayExhaustValves.setMatrixAt(i, initM);
        }
        v8CutawayIntakeValves.instanceMatrix.needsUpdate = true;
        v8CutawayExhaustValves.instanceMatrix.needsUpdate = true;
        bankGrp.add(v8CutawayIntakeValves, v8CutawayExhaustValves);
      }

      // Cutaway sleeves (1 InstancedMesh per bank!) + combustion chambers inside bank-local rotated frame
      const pBankPivot = new THREE.Group();
      pBankPivot.position.set(0, crankY, 0);
      pBankPivot.rotation.z = -bankAng;
      pistonsTier.add(pBankPivot);

      const bankSleeves = new THREE.InstancedMesh(b === 1 ? sleeveRightGeo : sleeveLeftGeo, sleeveMat, 4);
      const sQ = new THREE.Quaternion();
      const sM = new THREE.Matrix4();
      const sScale = new THREE.Vector3(1, 1, 1);

      for (let i = 0; i < 4; i++) {
        const z = zOffsets[i]! + zShift;
        sM.compose(new THREE.Vector3(0, 0.132, z), sQ, sScale);
        bankSleeves.setMatrixAt(i, sM);

        const cMat = new THREE.MeshStandardMaterial({
          color: 0xf97316,
          emissive: 0xf97316,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.65,
        });
        disposables.push(cMat);
        const gl = new THREE.Mesh(glowGeo, cMat);
        gl.position.set(0, 0.196, z);
        pBankPivot.add(gl);

        const instIdx = b * 4 + i;
        v8InstancedPistonRigs.push({
          index: instIdx,
          chamberMat: cMat,
          phaseOffsetDeg: bankCycles[b]![i]!,
          crankPhaseRad: crankPhases[i]! - bankAng,
          bankAngleRad: bankAng,
          baseZ: z,
          crankY,
          crankRadius: crankR,
          rodLength: rodL,
        });
      }
      bankSleeves.instanceMatrix.needsUpdate = true;
      pBankPivot.add(bankSleeves);

      // Swept 4-into-1 tubular exhaust headers with collector cone bolted flush into cylinder heads
      const sx = b === 0 ? -1 : 1;
      for (let i = 0; i < 4; i++) {
        const z = zOffsets[i]! + zShift;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.155, crankY + 0.148, z),
          new THREE.Vector3(sx * 0.255, crankY + 0.105, z * 0.80),
          new THREE.Vector3(sx * 0.268, crankY + 0.015, z * 0.30 - 0.04),
          new THREE.Vector3(sx * 0.245, crankY - 0.025, -0.14),
        ]);
        allHeaderGeos.push(new THREE.TubeGeometry(curve, 14, 0.0145, 8, false));
      }
      const collector = new THREE.CylinderGeometry(0.022, 0.028, 0.11, 12);
      collector.rotateX(Math.PI * 0.5);
      collector.translate(sx * 0.245, crankY - 0.025, -0.185);
      allHeaderGeos.push(collector);
    }
    manifoldsTier.add(new THREE.Mesh(mergeGeos(allHeaderGeos, disposables), copperMat));

    // Sculpted Cross-Ram V8 Intake Plenum + 8 Curved Runners + Front Serpentine Belt Loop (merged into 1 darkIronMat mesh!)
    const v8IntakeParts: THREE.BufferGeometry[] = [];
    const plenumUpper = new THREE.CylinderGeometry(0.056, 0.064, 0.39, 18);
    plenumUpper.rotateX(Math.PI * 0.5);
    plenumUpper.scale(1.18, 0.62, 1);
    plenumUpper.translate(0, crankY + 0.242, 0);
    v8IntakeParts.push(plenumUpper);
    // Longitudinal plenum velocity ribs
    for (const rx of [-0.032, 0, 0.032]) {
      const rib = new THREE.BoxGeometry(0.008, 0.010, 0.375);
      rib.translate(rx, crankY + 0.281, 0);
      v8IntakeParts.push(rib);
    }
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = zOffsets[i]! + (sx > 0 ? 0.012 : -0.012);
        const runner = new THREE.BoxGeometry(0.082, 0.024, 0.032);
        runner.rotateZ(sx * 0.38);
        runner.translate(sx * 0.086, crankY + 0.214, z);
        v8IntakeParts.push(runner);
        // Ignition coil-on-plug pack mounted along inner valley edge
        const coil = new THREE.BoxGeometry(0.024, 0.020, 0.026);
        coil.translate(sx * 0.112, crankY + 0.258, z);
        v8IntakeParts.push(coil);
      }
    }
    // Positive-determinant serpentine belt loop wrapping Crank -> Tensioner -> Water Pump -> Alternator at z = +0.260
    const v8BeltOuter = new THREE.Shape([
      new THREE.Vector2(-0.048, crankY - 0.038),
      new THREE.Vector2(0.048, crankY - 0.038),
      new THREE.Vector2(0.114, crankY + 0.145),
      new THREE.Vector2(0.022, crankY + 0.148),
      new THREE.Vector2(-0.128, crankY + 0.205),
      new THREE.Vector2(-0.156, crankY + 0.168),
    ]);
    const v8BeltInner = new THREE.Path([
      new THREE.Vector2(-0.140, crankY + 0.166),
      new THREE.Vector2(-0.122, crankY + 0.190),
      new THREE.Vector2(0.018, crankY + 0.134),
      new THREE.Vector2(0.098, crankY + 0.138),
      new THREE.Vector2(0.036, crankY - 0.026),
      new THREE.Vector2(-0.036, crankY - 0.026),
    ]);
    v8BeltOuter.holes.push(v8BeltInner);
    const v8BeltGeo = new THREE.ExtrudeGeometry(v8BeltOuter, { depth: 0.016, bevelEnabled: false });
    v8BeltGeo.translate(0, 0, 0.260);
    v8IntakeParts.push(v8BeltGeo);
    manifoldsTier.add(new THREE.Mesh(mergeGeos(v8IntakeParts, disposables), darkIronMat));

    // Twin Billet Aluminum Fuel Rails + 8 Angled Injectors + Dual-Bore Throttle Body & Brass Butterfly Linkage (1 mesh!)
    const fuelAndTbParts: THREE.BufferGeometry[] = [];
    const tbFlange = new THREE.BoxGeometry(0.094, 0.056, 0.016);
    tbFlange.translate(0, crankY + 0.244, 0.202);
    fuelAndTbParts.push(tbFlange);
    for (const bx of [-0.022, 0.022]) {
      const bore = new THREE.CylinderGeometry(0.021, 0.022, 0.048, 16);
      bore.rotateX(Math.PI * 0.5);
      bore.translate(bx, crankY + 0.244, 0.228);
      fuelAndTbParts.push(bore);
    }
    for (const sx of [-1, 1]) {
      const rail = new THREE.CylinderGeometry(0.009, 0.009, 0.41, 12);
      rail.rotateX(Math.PI * 0.5);
      rail.translate(sx * 0.082, crankY + 0.246, 0);
      fuelAndTbParts.push(rail);
      for (let i = 0; i < 4; i++) {
        const z = zOffsets[i]! + (sx > 0 ? 0.012 : -0.012);
        const inj = new THREE.CylinderGeometry(0.0055, 0.006, 0.034, 8);
        inj.rotateZ(sx * 0.35);
        inj.translate(sx * 0.088, crankY + 0.228, z);
        fuelAndTbParts.push(inj);
      }
    }
    const tbAndRailsMesh = new THREE.Mesh(mergeGeos(fuelAndTbParts, disposables), machinedSteelMat);
    tbAndRailsMesh.castShadow = true;
    manifoldsTier.add(tbAndRailsMesh);

  // =========================================================================
  // 3) TWIN-ROTOR WANKEL 13B CUTAWAY ROTARY ENGINE
  // =========================================================================
  } else if (engineId === 'eng_wankel_rotary') {
    const shaftY = 0.24;
    centerAxisY = shaftY;
    const ecc = 0.022;
    const R = 0.148;
    const outerPts = sampleEpitrochoidPoints(ecc, R + 0.038, 96);
    const innerHolePts = sampleEpitrochoidPoints(ecc, R + 0.004, 96);
    const rotorPts = sampleWankelRotorPoints(R, ecc, 12);

    addStand(root, 0.22, shaftY - 0.155, 0.23, disposables, 0.095);

    const outerShape = makeClosedShape(outerPts);
    const holePath = new THREE.Path();
    [...innerHolePts].reverse().forEach(([x, y], i) => {
      if (i === 0) holePath.moveTo(x, y);
      else holePath.lineTo(x, y);
    });
    holePath.closePath();
    outerShape.holes.push(holePath);

    const housingGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: 0.088,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 3,
    });
    housingGeo.translate(0, 0, -0.044);

    // Triangular Reuleaux rotor with true central internal-gear bore aperture + 3 flank combustion pockets!
    const rotorShape = makeClosedShape(rotorPts);
    const rotorGearBore = new THREE.Path();
    const boreSegs = 28;
    for (let i = boreSegs; i >= 0; i--) {
      const a = (i / boreSegs) * Math.PI * 2;
      const br = 0.052 + (i % 2 === 0 ? 0.0035 : -0.002);
      const bx = Math.cos(a) * br;
      const by = Math.sin(a) * br;
      if (i === boreSegs) rotorGearBore.moveTo(bx, by);
      else rotorGearBore.lineTo(bx, by);
    }
    rotorGearBore.closePath();
    rotorShape.holes.push(rotorGearBore);

    const baseRotorExtrude = new THREE.ExtrudeGeometry(rotorShape, {
      depth: 0.078,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    baseRotorExtrude.translate(0, 0, -0.039);
    // Add 3 machined flank combustion bathtub depressions & rotor bearing journal ring
    const rotorParts: THREE.BufferGeometry[] = [baseRotorExtrude];
    const bearingRing = new THREE.CylinderGeometry(0.051, 0.051, 0.072, 24, 1, true);
    bearingRing.rotateX(Math.PI * 0.5);
    rotorParts.push(bearingRing);
    for (const flankA of [Math.PI / 3, Math.PI, (5 * Math.PI) / 3]) {
      const pocket = new THREE.BoxGeometry(0.012, 0.052, 0.046);
      pocket.rotateZ(flankA);
      pocket.translate(Math.cos(flankA) * (R * 0.54), Math.sin(flankA) * (R * 0.54), 0);
      rotorParts.push(pocket);
    }
    const rotorGeo = mergeGeos(rotorParts, disposables);

    // Center & rear cast-iron intermediate/end housings with perimeter tension-bolt bosses
    const plateParts: THREE.BufferGeometry[] = [];
    const baseDisc = new THREE.CylinderGeometry(0.186, 0.186, 0.018, 32);
    baseDisc.rotateX(Math.PI * 0.5);
    plateParts.push(baseDisc);
    for (let b = 0; b < 10; b++) {
      const ba = (b / 10) * Math.PI * 2;
      const boss = new THREE.CylinderGeometry(0.009, 0.009, 0.022, 8);
      boss.rotateX(Math.PI * 0.5);
      boss.translate(Math.cos(ba) * 0.172, Math.sin(ba) * 0.172, 0);
      plateParts.push(boss);
    }
    const plateGeo = mergeGeos(plateParts, disposables);
    disposables.push(housingGeo);

    // Center & rear divider iron plates (front left open for full cutaway view when Cutaway is OPEN!)
    const midPlate = new THREE.Mesh(plateGeo, darkIronMat);
    midPlate.position.set(0, shaftY, 0);
    blockTier.add(midPlate);
    const rearPlate = new THREE.Mesh(plateGeo, darkIronMat);
    rearPlate.position.set(0, shaftY, -0.145);
    blockTier.add(rearPlate);

    // Crimson cutaway rim along front epitrochoid face (shown only when Cutaway is OPEN!)
    const frontRimShape = makeClosedShape(sampleEpitrochoidPoints(ecc, R + 0.024, 72));
    const frontRimHole = new THREE.Path();
    [...innerHolePts].reverse().forEach(([x, y], i) => {
      if (i === 0) frontRimHole.moveTo(x, y);
      else frontRimHole.lineTo(x, y);
    });
    frontRimHole.closePath();
    frontRimShape.holes.push(frontRimHole);
    const frontCutRimGeo = new THREE.ExtrudeGeometry(frontRimShape, { depth: 0.004, bevelEnabled: false });
    frontCutRimGeo.translate(0, shaftY, 0.116);
    disposables.push(frontCutRimGeo);
    cutawayCaps.add(new THREE.Mesh(frontCutRimGeo, cutPaintMat));

    // Complete front housing plate + water pump neck + eccentric shaft oil-seal boss (shown when Cutaway is OFF)
    const frontPlateGeo = plateGeo.clone();
    frontPlateGeo.translate(0, shaftY, 0.145);
    const bossGeo = new THREE.CylinderGeometry(0.056, 0.064, 0.028, 22);
    bossGeo.rotateX(Math.PI * 0.5);
    bossGeo.translate(0, shaftY, 0.162);
    const frontClosed = new THREE.Mesh(mergeGeos([frontPlateGeo, bossGeo], disposables), castAlumMat);
    frontClosed.castShadow = true;
    shroudShell.add(frontClosed);

    // Eccentric shaft + dual eccentric lobes + front/rear dynamic balance counterweights + toothed flywheel
    crankShaft = new THREE.Group();
    crankShaft.name = 'wankel_eccentric_shaft';
    crankShaft.position.set(0, shaftY, 0);
    crankTier.add(crankShaft);

    const shaftParts: THREE.BufferGeometry[] = [];
    const shaftMain = new THREE.CylinderGeometry(0.021, 0.021, 0.46, 16);
    shaftMain.rotateX(Math.PI * 0.5);
    shaftParts.push(shaftMain);
    // Two 180°-opposed eccentric rotor journals
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const ez = rIdx === 0 ? 0.068 : -0.068;
      const sgn = rIdx === 0 ? 1 : -1;
      const lobe = new THREE.CylinderGeometry(0.044, 0.044, 0.064, 20);
      lobe.rotateX(Math.PI * 0.5);
      lobe.translate(sgn * ecc, 0, ez);
      shaftParts.push(lobe);
    }
    // Front pulley at z = +0.215
    const frontPulley = new THREE.CylinderGeometry(0.042, 0.042, 0.018, 20);
    frontPulley.rotateX(Math.PI * 0.5);
    frontPulley.translate(0, 0, 0.215);
    shaftParts.push(frontPulley);
    crankShaft.add(new THREE.Mesh(mergeGeos(shaftParts, disposables), machinedSteelMat));

    const fwParts: THREE.BufferGeometry[] = [];
    const fwMain = new THREE.CylinderGeometry(0.128, 0.128, 0.022, 28);
    fwMain.rotateX(Math.PI * 0.5);
    fwMain.translate(0, 0, -0.212);
    fwParts.push(fwMain);
    // Front & rear half-moon dynamic counterweights opposing the 180° eccentric rotors
    const cwFront = new THREE.CylinderGeometry(0.068, 0.068, 0.014, 16, 1, false, Math.PI * 0.5, Math.PI);
    cwFront.rotateX(Math.PI * 0.5);
    cwFront.translate(0, 0, 0.188);
    fwParts.push(cwFront);
    const cwRear = new THREE.CylinderGeometry(0.072, 0.072, 0.014, 16, 1, false, -Math.PI * 0.5, Math.PI);
    cwRear.rotateX(Math.PI * 0.5);
    cwRear.translate(0, 0, -0.182);
    fwParts.push(cwRear);
    crankShaft.add(new THREE.Mesh(mergeGeos(fwParts, disposables), bronzeMat));

    // 18-Tooth Stationary Timing Spur Gear Geometry (2:3 phasing gear!)
    const gearParts: THREE.BufferGeometry[] = [];
    const gearHub = new THREE.TorusGeometry(0.036, 0.006, 8, 24);
    gearParts.push(gearHub);
    for (let t = 0; t < 18; t++) {
      const ta = (t / 18) * Math.PI * 2;
      const tooth = new THREE.BoxGeometry(0.006, 0.009, 0.016);
      tooth.rotateZ(ta);
      tooth.translate(-Math.sin(ta) * 0.043, Math.cos(ta) * 0.043, 0);
      gearParts.push(tooth);
    }
    const statGearGeo = mergeGeos(gearParts, disposables);

    const zRotors = [0.068, -0.068];
    const sparkGeo = new THREE.SphereGeometry(0.028, 12, 10);
    const ceramicMat = makeMat(disposables, { color: 0xf1f5f9, roughness: 0.22, metalness: 0.08, clearcoat: 0.6 });
    const plugBodyParts: THREE.BufferGeometry[] = [];
    const plugInsulatorParts: THREE.BufferGeometry[] = [];
    disposables.push(sparkGeo);

    // Pre-merge all 3 apex seals into 1 geometry per rotor (saves 4 draw calls!)
    const apexSealsParts: THREE.BufferGeometry[] = [];
    for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
      const seal = new THREE.BoxGeometry(0.009, 0.009, 0.088);
      seal.rotateZ(a);
      seal.translate(Math.cos(a) * (R - ecc * 0.14), Math.sin(a) * (R - ecc * 0.14), 0);
      apexSealsParts.push(seal);
    }
    const mergedApexSealsGeo = mergeGeos(apexSealsParts, disposables);

    zRotors.forEach((z, idx) => {
      const h = new THREE.Mesh(housingGeo, idx === 0 ? castAlumMat : accentMat);
      h.position.set(0, shaftY, z);
      h.castShadow = true;
      blockTier.add(h);

      // Leading (lower) & Trailing (upper) spark plug hex bases + ribbed white ceramic insulators
      for (const py of [0.036, -0.040]) {
        const hexBase = new THREE.CylinderGeometry(0.012, 0.012, 0.028, 6);
        hexBase.rotateZ(Math.PI * 0.5);
        hexBase.translate(R + 0.042, shaftY + py, z);
        plugBodyParts.push(hexBase);

        const ceramic = new THREE.CylinderGeometry(0.0085, 0.0095, 0.036, 12);
        ceramic.rotateZ(Math.PI * 0.5);
        ceramic.translate(R + 0.072, shaftY + py, z);
        plugInsulatorParts.push(ceramic);
      }

      const statGear = new THREE.Mesh(statGearGeo, bronzeMat);
      statGear.position.set(0, shaftY, z + (idx === 0 ? 0.036 : -0.036));
      headTier.add(statGear);

      const sMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.78,
      });
      disposables.push(sMat);
      const spark = new THREE.Mesh(sparkGeo, sMat);
      spark.position.set(R - 0.02, shaftY, z);
      headTier.add(spark);

      const rGrp = new THREE.Group();
      rGrp.position.set(0, shaftY, z);
      rGrp.add(new THREE.Mesh(rotorGeo, machinedSteelMat));
      rGrp.add(new THREE.Mesh(mergedApexSealsGeo, cutPaintMat));
      pistonsTier.add(rGrp);
      rotaryRotors.push({
        group: rGrp,
        eccentricOffset: ecc,
        phase: idx * Math.PI,
        sparkMat: sMat,
      });
    });

    headTier.add(new THREE.Mesh(mergeGeos(plugBodyParts, disposables), copperMat));
    headTier.add(new THREE.Mesh(mergeGeos(plugInsulatorParts, disposables), ceramicMat));

    // Mazda 13B-REW Style Cast-Aluminum Upper Dynamic Intake Chamber + Twin Curved Runners + Peripheral Exhaust Flanges
    const wankelExhaustParts: THREE.BufferGeometry[] = [];
    const wankelIntakeParts: THREE.BufferGeometry[] = [];
    for (const z of zRotors) {
      const exPipe = new THREE.CylinderGeometry(0.026, 0.030, 0.095, 14);
      exPipe.rotateZ(Math.PI * 0.5);
      exPipe.translate(-(R + 0.068), shaftY - 0.038, z);
      wankelExhaustParts.push(exPipe);
      const exFlange = new THREE.BoxGeometry(0.012, 0.072, 0.072);
      exFlange.translate(-(R + 0.112), shaftY - 0.038, z);
      wankelExhaustParts.push(exFlange);

      const inCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-(R + 0.025), shaftY + 0.085, z),
        new THREE.Vector3(-(R + 0.085), shaftY + 0.155, z),
        new THREE.Vector3(-0.045, shaftY + 0.215, z * 0.72),
      ]);
      wankelIntakeParts.push(new THREE.TubeGeometry(inCurve, 12, 0.021, 10, false));
    }
    const dynamicChamber = new THREE.BoxGeometry(0.115, 0.048, 0.235);
    dynamicChamber.translate(-0.035, shaftY + 0.222, 0);
    wankelIntakeParts.push(dynamicChamber);
    const wankelTb = new THREE.CylinderGeometry(0.028, 0.030, 0.046, 16);
    wankelTb.rotateX(Math.PI * 0.5);
    wankelTb.translate(-0.035, shaftY + 0.222, 0.138);
    wankelIntakeParts.push(wankelTb);

    manifoldsTier.add(new THREE.Mesh(mergeGeos(wankelExhaustParts, disposables), copperMat));
    const wankelIntakeMesh = new THREE.Mesh(mergeGeos(wankelIntakeParts, disposables), castAlumMat);
    wankelIntakeMesh.castShadow = true;
    manifoldsTier.add(wankelIntakeMesh);

  // =========================================================================
  // 4) HIGH-BYPASS DUAL-SPOOL TURBOFAN JET ENGINE (MUSEUM CUTAWAY)
  // =========================================================================
  } else {
    const tf = buildMuseumTurbofan(
      root,
      blockTier,
      crankTier,
      pistonsTier,
      headTier,
      manifoldsTier,
      shroudShell,
      spec.baseColorHex,
      spec.accentColorHex,
      disposables,
    );
    centerAxisY = tf.axisY;
    crankShaft = tf.crankShaft;
    hpSpool = tf.hpSpool;
    combustorMat = tf.combustorMat;
    flameCoreMat = tf.flameCoreMat;
    cutawayCaps.add(tf.cutawayCaps);
  }

  // Amber X-ray CAD anatomy highlight bracket
  const hlMat = new THREE.LineBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.96,
    depthTest: false,
    depthWrite: false,
  });
  const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  const hlFrame = new THREE.LineSegments(hlGeo, hlMat);
  hlFrame.name = 'engine_anatomy_highlight';
  hlFrame.visible = false;
  hlFrame.renderOrder = 25;
  hlFrame.frustumCulled = false;
  root.add(hlFrame);
  disposables.push(hlMat, hlGeo);

  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();
  const tmpSize = new THREE.Vector3();

  const applyExplode = (explodeM: number) => {
    const e = Math.max(0, Math.min(0.4, explodeM));
    blockTier.position.set(0, 0, -e * 0.05);
    crankTier.position.set(0, -e * 0.28, -e * 0.18);
    pistonsTier.position.set(0, e * 0.12, 0);
    headTier.position.set(0, e * 0.42, 0);
    manifoldsTier.position.set(-e * 0.36, e * 0.05, 0);
  };

  const v8ValveTmpM = new THREE.Matrix4();
  const v8TmpPos = new THREE.Vector3();
  const v8TmpQuat = new THREE.Quaternion();
  const v8TmpScale = new THREE.Vector3(1, 1, 1);
  const zUnitAxis = new THREE.Vector3(0, 0, 1);

  const updateMotion = (
    _dt: number,
    crankAngleRad: number,
    redlineRatio: number,
    ignitionOn: boolean,
    cutawayOpen: boolean,
    highlightedTier: string | null,
  ): { cyl1Phase?: StrokePhase } => {
    shroudShell.visible = !cutawayOpen;
    cutawayCaps.visible = cutawayOpen;
    if (crankShaft) {
      crankShaft.rotation.z = -crankAngleRad;
    }
    if (v8AuxPulleyInst) {
      for (let pi = 0; pi < v8AuxPulleyDefs.length; pi++) {
        const pd = v8AuxPulleyDefs[pi]!;
        v8TmpPos.set(pd.x, pd.y, 0.268);
        v8TmpQuat.setFromAxisAngle(zUnitAxis, -crankAngleRad * pd.ratio);
        v8TmpScale.set(pd.r, pd.r, 1);
        v8ValveTmpM.compose(v8TmpPos, v8TmpQuat, v8TmpScale);
        v8AuxPulleyInst.setMatrixAt(pi, v8ValveTmpM);
      }
      v8AuxPulleyInst.instanceMatrix.needsUpdate = true;
    }
    camShafts.forEach((c) => {
      c.rotation.z = -crankAngleRad * 0.5;
    });
    if (hpSpool) {
      hpSpool.rotation.z = -crankAngleRad * 1.48;
    }
    if (v8CutawayIntakeValves && v8CutawayExhaustValves) {
      for (let vi = 0; vi < 4; vi++) {
        const cyc = ((crankAngleRad * 180) / Math.PI + (v8RightBankCycles[vi] ?? 0)) % 720;
        const st = evaluateFourStroke(cyc);
        const vz = v8ValveZOffsets[vi] ?? 0;
        v8ValveTmpM.makeTranslation(-0.010, 0.220 - st.intakeLift01 * 0.015, vz - 0.014);
        v8CutawayIntakeValves.setMatrixAt(vi, v8ValveTmpM);
        v8ValveTmpM.makeTranslation(0.018, 0.220 - st.exhaustLift01 * 0.015, vz + 0.014);
        v8CutawayExhaustValves.setMatrixAt(vi, v8ValveTmpM);
      }
      v8CutawayIntakeValves.instanceMatrix.needsUpdate = true;
      v8CutawayExhaustValves.instanceMatrix.needsUpdate = true;
    }

    let cyl1Phase: StrokePhase | undefined;
    if (v8PistonInst && v8RodInst && v8InstancedPistonRigs.length > 0) {
      v8TmpScale.set(1, 1, 1);
      for (let i = 0; i < v8InstancedPistonRigs.length; i++) {
        const rig = v8InstancedPistonRigs[i]!;
        const sol = solveSliderCrank(crankAngleRad + rig.crankPhaseRad, rig.crankRadius, rig.rodLength);
        const sinB = Math.sin(rig.bankAngleRad);
        const cosB = Math.cos(rig.bankAngleRad);
        // Bank local -> pistonsTier world: rotation around Z by -bankAngleRad shifted by (0, crankY, 0)
        // x' = x*cos(-B) - y*sin(-B) = x*cosB + y*sinB
        // y' = crankY + x*sin(-B) + y*cos(-B) = crankY - x*sinB + y*cosB
        v8TmpPos.set(sol.pistonY * sinB, rig.crankY + sol.pistonY * cosB, rig.baseZ);
        v8TmpQuat.setFromAxisAngle(zUnitAxis, -rig.bankAngleRad);
        v8ValveTmpM.compose(v8TmpPos, v8TmpQuat, v8TmpScale);
        v8PistonInst.setMatrixAt(rig.index, v8ValveTmpM);

        v8TmpPos.set(
          sol.crankPinX * cosB + sol.crankPinY * sinB,
          rig.crankY - sol.crankPinX * sinB + sol.crankPinY * cosB,
          rig.baseZ,
        );
        v8TmpQuat.setFromAxisAngle(zUnitAxis, -rig.bankAngleRad + sol.rodAngleRad);
        v8ValveTmpM.compose(v8TmpPos, v8TmpQuat, v8TmpScale);
        v8RodInst.setMatrixAt(rig.index, v8ValveTmpM);

        const cycleDeg = ((crankAngleRad * 180) / Math.PI + rig.phaseOffsetDeg) % 720;
        const stroke = evaluateFourStroke(cycleDeg);
        if (i === 0) cyl1Phase = stroke.phase;
        rig.chamberMat.color.set(stroke.glowHex);
        rig.chamberMat.emissive.set(stroke.glowHex);
        rig.chamberMat.emissiveIntensity = ignitionOn ? stroke.glowIntensity : 0.04;
        rig.chamberMat.opacity = ignitionOn ? Math.min(0.85, 0.25 + stroke.glowIntensity * 0.22) : 0.12;
      }
      v8PistonInst.instanceMatrix.needsUpdate = true;
      v8RodInst.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < pistonRigs.length; i++) {
      const rig = pistonRigs[i]!;
      const sol = solveSliderCrank(crankAngleRad + rig.crankPhaseRad, rig.crankRadius, rig.rodLength);
      rig.piston.position.y = sol.pistonY + (rig.bankAngleRad === 0 ? 0.19 : 0);
      rig.rod.position.set(sol.crankPinX, sol.crankPinY + (rig.bankAngleRad === 0 ? 0.19 : 0), rig.baseZ);
      rig.rod.rotation.z = sol.rodAngleRad;

      const cycleDeg = ((crankAngleRad * 180) / Math.PI + rig.phaseOffsetDeg) % 720;
      const stroke = evaluateFourStroke(cycleDeg);
      if (i === 0) cyl1Phase = stroke.phase;

      rig.chamberMat.color.set(stroke.glowHex);
      rig.chamberMat.emissive.set(stroke.glowHex);
      rig.chamberMat.emissiveIntensity = ignitionOn ? stroke.glowIntensity : 0.04;
      rig.chamberMat.opacity = ignitionOn ? Math.min(0.85, 0.25 + stroke.glowIntensity * 0.22) : 0.12;

      if (rig.intakeValve) {
        rig.intakeValve.position.y = rig.baseIntakeY - stroke.intakeLift01 * 0.017;
      }
      if (rig.exhaustValve) {
        rig.exhaustValve.position.y = rig.baseExhaustY - stroke.exhaustLift01 * 0.017;
      }
    }

    for (const rot of rotaryRotors) {
      const ea = crankAngleRad + rot.phase;
      // Eccentric center orbits at shaft speed; rotor turns at -1/3 shaft speed!
      rot.group.position.x = Math.cos(ea) * rot.eccentricOffset;
      rot.group.position.y = centerAxisY + Math.sin(ea) * rot.eccentricOffset;
      rot.group.rotation.z = ea / 3;
      const pulse = Math.pow(Math.max(0, Math.sin(ea * 1.5)), 4);
      rot.sparkMat.emissiveIntensity = ignitionOn ? 0.3 + pulse * 3.2 : 0.05;
      rot.sparkMat.color.set(pulse > 0.6 ? '#fef08a' : '#38bdf8');
      rot.sparkMat.emissive.set(pulse > 0.6 ? '#fb923c' : '#0ea5e9');
    }

    if (combustorMat) {
      const shimmer = 0.94 + Math.sin(crankAngleRad * 3.7) * 0.06;
      const glow = ignitionOn ? (0.9 + redlineRatio * 2.8) * shimmer : 0.04;
      combustorMat.emissiveIntensity = glow;
      const hotCol = redlineRatio > 0.74 ? '#fb923c' : redlineRatio > 0.38 ? '#f97316' : '#ea580c';
      combustorMat.emissive.set(ignitionOn ? hotCol : '#374151');
      combustorMat.color.set(ignitionOn ? hotCol : '#4b5563');
    }
    if (flameCoreMat) {
      const shimmer = 0.92 + Math.cos(crankAngleRad * 5.3) * 0.08;
      flameCoreMat.emissiveIntensity = ignitionOn ? (1.1 + redlineRatio * 3.2) * shimmer : 0.03;
      const coreCol = redlineRatio > 0.74 ? '#bfdbfe' : redlineRatio > 0.42 ? '#fef08a' : '#fdba74';
      flameCoreMat.emissive.set(ignitionOn ? coreCol : '#374151');
      flameCoreMat.color.set(ignitionOn ? coreCol : '#4b5563');
    }

    if (highlightedTier) {
      const target = pivot.getObjectByName(highlightedTier);
      if (target && target.visible) {
        root.updateMatrixWorld(true);
        tmpBox.setFromObject(target);
        if (!tmpBox.isEmpty()) {
          tmpBox.expandByScalar(0.018);
          tmpBox.getCenter(tmpCenter);
          tmpBox.getSize(tmpSize);
          root.worldToLocal(tmpCenter);
          hlFrame.position.copy(tmpCenter);
          hlFrame.scale.set(
            Math.max(0.04, tmpSize.x),
            Math.max(0.04, tmpSize.y),
            Math.max(0.04, tmpSize.z),
          );
          hlFrame.visible = true;
        } else {
          hlFrame.visible = false;
        }
      } else {
        hlFrame.visible = false;
      }
    } else {
      hlFrame.visible = false;
    }

    return { cyl1Phase };
  };

  return { root, disposables, applyExplode, updateMotion };
}
