import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  buildBishopTube,
  createBedNursePanelTexture,
  createBedRemoteTexture,
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createClinicalLabelTexture,
  createMedicalMaterials,
  groundMedicalGroup,
} from './medicalShared';

/**
 * 1. HOSPITAL BED (med_hospital_bed_v1) — Kuraplan #14 (Med Hospital Bed)
 * Archetype 0: Articulated ICU Hospital Bed (flat/gentle elevation)
 * Archetype 1: Elevated Fowler's Position (45° backrest + raised knee gatch)
 * Archetype 2: Compact Ward / ER Transport Stretcher
 */
export function buildHospitalBedAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const backrestDeg = THREE.MathUtils.clamp(g.backrestDeg ?? (archetype === 1 ? 46 : 14), 0, 68);
  const kneeDeg = THREE.MathUtils.clamp(g.kneeDeg ?? (archetype === 1 ? 24 : 0), 0, 38);
  const deckHeightM = THREE.MathUtils.clamp(g.deckHeightM ?? (archetype === 2 ? 0.68 : 0.62), 0.5, 0.84);
  const railsUp = (g.railsUp ?? 1) >= 0.5;
  const remoteOut = (g.remoteOut ?? 0) >= 0.5;
  const liveMotion = (g.liveMotion ?? 1) >= 0.5;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const mats = createMedicalMaterials(
    recipe.materialParams.baseColor || '#f1f5f9',
    recipe.materialParams.accentColor || '#0284c7',
    disposables,
  );

  const root = new THREE.Group();
  root.name = 'med_hospital_bed_root';

  const bedLen = archetype === 2 ? 1.88 : 2.12;
  const bedW = archetype === 2 ? 0.78 : 0.96;
  const deckY = deckHeightM;

  // 1. Wheeled Undercarriage & 4 Instanced Locking Medical Casters (saves 9 draw calls!)
  const baseGroup = new THREE.Group();
  baseGroup.name = 'bed_undercarriage_casters';
  const casterGeo = track(createChamferedCylinderGeometry(0.062, 0.062, 0.036, 18, 0.006));
  casterGeo.rotateZ(Math.PI * 0.5);
  const hubGeo = track(createChamferedCylinderGeometry(0.026, 0.026, 0.044, 12, 0.004)).rotateZ(Math.PI * 0.5);
  const casterYokeGeo = track(createChamferedBoxGeometry(0.052, 0.075, 0.065, 0.008, 1));
  const casterOffsets: Array<[number, number]> = [
    [-bedW * 0.36, -bedLen * 0.38],
    [bedW * 0.36, -bedLen * 0.38],
    [-bedW * 0.36, bedLen * 0.38],
    [bedW * 0.36, bedLen * 0.38],
  ];
  const wheelsInst = new THREE.InstancedMesh(casterGeo, mats.darkRubber, 4);
  const hubsInst = new THREE.InstancedMesh(hubGeo, mats.chrome, 4);
  const yokesInst = new THREE.InstancedMesh(casterYokeGeo, mats.chrome, 4);
  wheelsInst.castShadow = true;
  const tmpObj = new THREE.Object3D();
  casterOffsets.forEach(([cx, cz], idx) => {
    tmpObj.position.set(cx, 0.062, cz);
    tmpObj.rotation.set(0, 0, 0);
    tmpObj.updateMatrix();
    wheelsInst.setMatrixAt(idx, tmpObj.matrix);
    hubsInst.setMatrixAt(idx, tmpObj.matrix);
    tmpObj.position.set(cx, 0.12, cz);
    tmpObj.updateMatrix();
    yokesInst.setMatrixAt(idx, tmpObj.matrix);
  });
  wheelsInst.instanceMatrix.needsUpdate = true;
  hubsInst.instanceMatrix.needsUpdate = true;
  yokesInst.instanceMatrix.needsUpdate = true;
  baseGroup.add(wheelsInst, hubsInst, yokesInst);

  // H-Frame lower base + telescoping hydraulic Hi-Lo twin lift columns
  const baseRailLong = track(createChamferedBoxGeometry(0.055, 0.055, bedLen * 0.78, 0.008, 1));
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(baseRailLong, mats.whiteAbs);
    rail.position.set(sx * bedW * 0.36, 0.165, 0);
    rail.castShadow = true;
    baseGroup.add(rail);
  }
  const baseCross = track(createChamferedBoxGeometry(bedW * 0.78, 0.055, 0.06, 0.008, 1));
  for (const cz of [-bedLen * 0.28, bedLen * 0.28]) {
    const cross = new THREE.Mesh(baseCross, mats.whiteAbs);
    cross.position.set(0, 0.165, cz);
    baseGroup.add(cross);
  }
  const liftSpan = Math.max(0.24, deckY - 0.18);
  const liftColGeo = track(createChamferedCylinderGeometry(0.048, 0.058, liftSpan, 16, 0.008));
  for (const cz of [-bedLen * 0.24, bedLen * 0.24]) {
    const col = new THREE.Mesh(liftColGeo, mats.chrome);
    col.position.set(0, 0.18 + liftSpan * 0.5, cz);
    col.castShadow = true;
    baseGroup.add(col);
  }
  // Red central brake pedal bar at foot end + chrome brake actuator linkage rod to rear crossmember
  const brakeLinkLen = bedLen * 0.13 + 0.04;
  const brakeLink = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.012, 0.012, brakeLinkLen, 10, 0.002).rotateX(Math.PI * 0.5)),
    mats.chrome,
  );
  brakeLink.position.set(0, 0.155, -bedLen * 0.34);
  baseGroup.add(brakeLink);
  const brakeBar = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.18, 0.028, 0.06, 0.006, 1)),
    mats.redCross,
  );
  brakeBar.position.set(0, 0.145, -bedLen * 0.4);
  baseGroup.add(brakeBar);
  root.add(baseGroup);

  // 2. Main Articulated Steel Bed Frame Deck
  const frameDeck = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW, 0.068, bedLen, 0.012, 2)),
    mats.whiteAbs,
  );
  frameDeck.position.set(0, deckY, 0);
  frameDeck.castShadow = true;
  frameDeck.receiveShadow = true;
  root.add(frameDeck);

  // Corner bumper rollers (instanced — 1 draw call!)
  const bumperGeo = track(createChamferedCylinderGeometry(0.042, 0.042, 0.026, 14, 0.005));
  const bumpersInst = new THREE.InstancedMesh(bumperGeo, mats.accentMedical, 4);
  let bIdx = 0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      tmpObj.position.set(sx * (bedW * 0.5 + 0.01), deckY, sz * (bedLen * 0.5 + 0.01));
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.updateMatrix();
      bumpersInst.setMatrixAt(bIdx++, tmpObj.matrix);
    }
  }
  bumpersInst.instanceMatrix.needsUpdate = true;
  root.add(bumpersInst);

  // 3. Articulated Thigh/Knee Gatch Section + Calf Section + Hinged Backrest + Pillow
  const mattH = 0.145;
  const lowerLen = bedLen * 0.54;
  const hingeZ = -bedLen * 0.5 + lowerLen + 0.04;
  const thighLen = lowerLen * 0.48;
  const calfLen = lowerLen - thighLen - 0.01;
  const kneeRad = THREE.MathUtils.degToRad(kneeDeg);

  const kneePivot = new THREE.Group();
  kneePivot.name = 'bed_articulated_knee_gatch';
  kneePivot.position.set(0, deckY + 0.036, hingeZ - 0.01);
  kneePivot.rotation.x = kneeRad; // raises thigh section toward knee peak

  const thighMatt = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW - 0.06, mattH, thighLen, 0.026, 2)),
    mats.mattressFabric,
  );
  thighMatt.position.set(0, mattH * 0.5, -thighLen * 0.5);
  thighMatt.castShadow = true;
  thighMatt.receiveShadow = true;
  kneePivot.add(thighMatt);

  // Calf section hinged from the knee crest staying gently leveled over foot end
  const calfPivot = new THREE.Group();
  calfPivot.position.set(0, 0, -thighLen);
  calfPivot.rotation.x = -kneeRad * 0.92;
  const calfMatt = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW - 0.06, mattH, calfLen, 0.026, 2)),
    mats.mattressFabric,
  );
  calfMatt.position.set(0, mattH * 0.5, -calfLen * 0.5);
  calfMatt.castShadow = true;
  calfMatt.receiveShadow = true;
  calfPivot.add(calfMatt);

  // Folded teal/blue hospital blanket draped neatly over foot/calf half of mattress
  const blanket = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW - 0.045, mattH * 0.55, calfLen * 0.92, 0.022, 2)),
    mats.accentMedical,
  );
  blanket.position.set(0, mattH * 0.78, -calfLen * 0.5);
  blanket.castShadow = true;
  calfPivot.add(blanket);
  kneePivot.add(calfPivot);
  root.add(kneePivot);

  const backrestPivot = new THREE.Group();
  backrestPivot.name = 'bed_articulated_backrest';
  backrestPivot.position.set(0, deckY + 0.036, hingeZ);
  const backLen = bedLen - lowerLen - 0.09;
  const backPan = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW - 0.08, 0.026, backLen, 0.006, 1)),
    mats.chrome,
  );
  backPan.position.set(0, 0.013, backLen * 0.5);
  backrestPivot.add(backPan);
  const upperMatt = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW - 0.06, mattH, backLen, 0.028, 2)),
    mats.mattressFabric,
  );
  upperMatt.position.set(0, 0.024 + mattH * 0.5, backLen * 0.5);
  upperMatt.castShadow = true;
  upperMatt.receiveShadow = true;
  backrestPivot.add(upperMatt);

  // Plump sculpted hospital pillow resting atop upper mattress
  const pillow = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW * 0.68, 0.11, 0.36, 0.04, 3)),
    mats.whiteAbs,
  );
  pillow.position.set(0, 0.024 + mattH + 0.048, backLen - 0.22);
  pillow.castShadow = true;
  backrestPivot.add(pillow);

  const baseBackRad = -THREE.MathUtils.degToRad(backrestDeg);
  backrestPivot.rotation.x = baseBackRad;
  root.add(backrestPivot);

  // 4. Headboard & Footboard Panels + Integrated Nurse Master Control Console on Footboard
  const headH = 0.54;
  const footH = 0.42;
  const headPanel = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW + 0.02, headH, 0.046, 0.014, 2)),
    mats.whiteAbs,
  );
  headPanel.position.set(0, deckY + headH * 0.5 - 0.04, bedLen * 0.5 + 0.01);
  headPanel.castShadow = true;
  root.add(headPanel);
  const headAccent = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW * 0.72, 0.07, 0.054, 0.01, 1)),
    mats.accentMedical,
  );
  headAccent.position.set(0, deckY + headH - 0.11, bedLen * 0.5 + 0.01);
  root.add(headAccent);

  const footPanel = new THREE.Mesh(
    track(createChamferedBoxGeometry(bedW + 0.02, footH, 0.046, 0.014, 2)),
    mats.whiteAbs,
  );
  footPanel.position.set(0, deckY + footH * 0.5 - 0.04, -bedLen * 0.5 - 0.01);
  footPanel.castShadow = true;
  root.add(footPanel);

  // Backlit Clinical Nurse Control Membrane Material (shared across footboard & side-rail pods!)
  const nurseTex = createBedNursePanelTexture(disposables);
  const nursePanelMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: nurseTex ?? null,
    emissive: '#38bdf8',
    emissiveMap: nurseTex ?? null,
    emissiveIntensity: 0.42,
    roughness: 0.28,
  });
  disposables.push(nursePanelMat);

  // Footboard Master Nurse Control Console Pod (facing outward at -Z)
  const footCtrlHousing = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.32, 0.16, 0.032, 0.008, 2)),
    mats.darkRubber,
  );
  footCtrlHousing.name = 'bed_footboard_nurse_panel';
  footCtrlHousing.position.set(0, deckY + footH * 0.54, -bedLen * 0.5 - 0.036);
  footCtrlHousing.rotation.x = 0.22;
  root.add(footCtrlHousing);
  const footCtrlFace = new THREE.Mesh(track(new THREE.PlaneGeometry(0.28, 0.135)), nursePanelMat);
  footCtrlFace.position.set(0, 0, -0.0172);
  footCtrlFace.rotation.y = Math.PI;
  footCtrlHousing.add(footCtrlFace);

  // 5. Folding Safety Side Rails + Integrated Side-Rail Bed Control Panels
  const railHeight = railsUp ? 0.34 : 0.09;
  const railPostGeo = track(createChamferedCylinderGeometry(0.012, 0.012, railHeight, 10, 0.002));
  const railPostsInst = new THREE.InstancedMesh(railPostGeo, mats.chrome, 6);
  let pIdx = 0;

  for (const sx of [-1, 1]) {
    const rx = sx * (bedW * 0.5 + 0.022);
    const railTopBar = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.032, 0.038, bedLen * 0.62, 0.01, 2)),
      mats.whiteAbs,
    );
    railTopBar.position.set(rx, deckY + railHeight, 0.06);
    railTopBar.castShadow = true;
    root.add(railTopBar);
    const railMidBar = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.012, 0.012, bedLen * 0.58, 10, 0.003)).rotateX(Math.PI * 0.5),
      mats.chrome,
    );
    railMidBar.position.set(rx, deckY + railHeight * 0.55, 0.06);
    root.add(railMidBar);

    for (const pz of [-0.46, 0.06, 0.56]) {
      tmpObj.position.set(rx, deckY + railHeight * 0.5, pz);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.updateMatrix();
      railPostsInst.setMatrixAt(pIdx++, tmpObj.matrix);
    }

    // Integrated Side-Rail Control Pod (angled outward + upward for easy clinician/patient reach)
    const sidePod = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.034, 0.115, 0.22, 0.008, 2)),
      mats.whiteAbs,
    );
    sidePod.name = sx > 0 ? 'bed_side_rail_control_starboard' : 'bed_side_rail_control_port';
    sidePod.position.set(rx + sx * 0.014, deckY + Math.max(0.09, railHeight - 0.075), 0.34);
    sidePod.castShadow = true;
    root.add(sidePod);

    const sideFace = new THREE.Mesh(track(new THREE.PlaneGeometry(0.185, 0.088)), nursePanelMat);
    sideFace.position.set(sx * 0.0182, 0, 0);
    sideFace.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    sidePod.add(sideFace);
  }
  railPostsInst.instanceMatrix.needsUpdate = true;
  root.add(railPostsInst);

  // 6. Tethered Patient Handset Remote Pendant + Helical Coiled Bishop Cord!
  const remoteGroup = new THREE.Group();
  remoteGroup.name = 'bed_patient_remote_handset';
  const remoteTex = createBedRemoteTexture(disposables);
  const remoteFaceMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: remoteTex ?? null,
    emissive: '#e0f2fe',
    emissiveMap: remoteTex ?? null,
    emissiveIntensity: 0.22,
    roughness: 0.3,
  });
  disposables.push(remoteFaceMat);

  const remoteBody = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.082, 0.19, 0.028, 0.008, 2)),
    mats.whiteAbs,
  );
  remoteBody.castShadow = true;
  remoteGroup.add(remoteBody);
  const remoteFace = new THREE.Mesh(track(new THREE.PlaneGeometry(0.068, 0.168)), remoteFaceMat);
  remoteFace.position.z = 0.015;
  remoteGroup.add(remoteFace);
  // Top hanging hook loop on back of handset
  const remoteClip = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.03, 0.04, 0.02, 0.004, 1)),
    mats.accentMedical,
  );
  remoteClip.position.set(0, 0.072, -0.017);
  remoteGroup.add(remoteClip);

  const starX = bedW * 0.5 + 0.022;
  let remoteCordStart: THREE.Vector3;
  const kneeLiftY = Math.sin(kneeRad) * 0.22;
  if (remoteOut) {
    // Prominently resting on the starboard side of the thigh/blanket crest facing the 3/4 camera!
    remoteGroup.position.set(bedW * 0.34, deckY + 0.034 + mattH + kneeLiftY + 0.045, -0.22);
    remoteGroup.rotation.set(-0.92, 0.48, -0.22);
    remoteCordStart = new THREE.Vector3(bedW * 0.42, deckY + 0.034 + mattH + kneeLiftY + 0.01, -0.28);
  } else {
    // Holstered cleanly on starboard safety rail facing outward so every button is visible!
    remoteGroup.position.set(starX + 0.042, deckY + Math.max(0.12, railHeight - 0.08), -0.1);
    remoteGroup.rotation.set(0, Math.PI * 0.5, 0.06);
    remoteCordStart = new THREE.Vector3(starX + 0.042, deckY + Math.max(0.03, railHeight - 0.175), -0.1);
  }
  root.add(remoteGroup);

  // Coiled helical twist-free Bishop cable connecting patient handset to frame junction box
  const cordAnchor = new THREE.Vector3(starX + 0.02, deckY - 0.01, -0.06);
  const cordPts: THREE.Vector3[] = [];
  const coilTurns = 6;
  const coilSteps = 36;
  for (let i = 0; i <= coilSteps; i++) {
    const t = i / coilSteps;
    const baseP = new THREE.Vector3().lerpVectors(remoteCordStart, cordAnchor, t);
    // Natural gravity catenary drape over the starboard rail + helical telephone coil loops
    const sag = remoteOut ? -Math.sin(t * Math.PI) * 0.06 : Math.sin(t * Math.PI) * 0.14;
    const outBow = remoteOut ? Math.sin(t * Math.PI) * 0.15 : Math.sin(t * Math.PI) * 0.03;
    const env = Math.sin(t * Math.PI);
    const coilR = 0.013 * env;
    const theta = t * coilTurns * Math.PI * 2;
    baseP.y -= sag;
    baseP.x += outBow + Math.cos(theta) * coilR;
    baseP.z += Math.sin(theta) * coilR;
    cordPts.push(baseP);
  }
  const remoteCord = new THREE.Mesh(
    track(buildBishopTube(cordPts, 0.0052, 44, 8, true)),
    mats.darkRubber,
  );
  remoteCord.castShadow = true;
  root.add(remoteCord);

  // Integrated headboard IV socket receiver
  const ivCollar = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.024, 0.026, 0.075, 14, 0.004)),
    mats.chrome,
  );
  ivCollar.position.set(bedW * 0.44, deckY + 0.04, bedLen * 0.45);
  root.add(ivCollar);

  groundMedicalGroup(root);

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'VRM_Sit_Target',
      role: 'sit_bone',
      label: 'Patient Bed Mattress',
      position: [0, deckY + 0.034 + mattH, 0.04],
      rotationEuler: [0, Math.PI, 0],
    },
    {
      id: 'VRM_Hand_Grip_L',
      role: 'hand_grip_l',
      label: 'Bed Safety Side Rail',
      position: [-bedW * 0.5 - 0.02, deckY + railHeight, 0.12],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'VRM_Hand_Grip_R',
      role: 'hand_grip_r',
      label: 'Patient Handset Remote',
      position: [remoteGroup.position.x, remoteGroup.position.y, remoteGroup.position.z],
      rotationEuler: [0, 0, 0],
    },
  ];

  const partSockets: PartSocket[] = [
    {
      id: 'med_bed_iv_mount',
      socketId: 'med_bed_iv_mount',
      role: 'receptacle',
      label: 'Hospital Bed IV Pole Mount',
      protocol: 'Bedside Saline & Infusion Therapy Pair',
      position: [bedW * 0.44, deckY + 0.08, bedLen * 0.45],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'med_iv_drip_v1',
    },
    {
      id: 'med_bed_side_monitor',
      socketId: 'med_bed_side_monitor',
      role: 'receptacle',
      label: 'Bedside Patient Care Zone',
      protocol: 'Bedside Patient Vitals Monitoring',
      position: [bedW * 0.65, 0, 0.2],
      axis: [1, 0, 0],
      rotationEuler: [0, Math.PI / 2, 0],
      connectsToId: 'med_bp_thermometer_v1',
    },
    {
      id: 'med_davinci_or_table_dock',
      socketId: 'med_davinci_or_table_dock',
      role: 'receptacle',
      label: 'Robotic Surgical Dock Zone',
      protocol: 'da Vinci Patient-Side Surgical Cart Docking',
      position: [0, 0, 0],
      axis: [-1, 0, 0],
      rotationEuler: [0, -Math.PI / 2, 0],
      connectsToId: 'med_davinci_robot_v1',
    },
  ];

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: liveMotion,
    update: (_dt, elapsed) => {
      if (!liveMotion) return;
      backrestPivot.rotation.x = baseBackRad + Math.sin(elapsed * 0.75) * 0.055;
      kneePivot.rotation.x = kneeRad + Math.sin(elapsed * 0.75 + 0.6) * 0.035;
      calfPivot.rotation.x = -kneePivot.rotation.x * 0.92;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 2. WHEELCHAIR & CRUTCHES (med_wheelchair_v1)
 * Archetype 0: Standard Hospital Wheelchair — Kuraplan #10 (Med Wheelchair)
 * Archetype 1: Ergonomic Aluminum Underarm Crutches Pair — Kuraplan #12 (Med Crutches Pair)
 * Archetype 2: Active Lightweight Sport Wheelchair
 */
export function buildWheelchairCrutchesAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const rolling = (g.rolling ?? 1) >= 0.5;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const mats = createMedicalMaterials(
    recipe.materialParams.baseColor || '#1e3a5f',
    recipe.materialParams.accentColor || '#0ea5e9',
    disposables,
  );

  const root = new THREE.Group();
  root.name = archetype === 1 ? 'med_crutches_pair_root' : 'med_wheelchair_root';

  if (archetype === 1) {
    // === ARCHETYPE 1: UNDERARM CRUTCHES PAIR (Kuraplan #12) ===
    const crutchH = 1.28;
    const gripY = 0.74;
    const forkY = 0.42;

    for (const sx of [-1, 1]) {
      const cGroup = new THREE.Group();
      cGroup.name = sx < 0 ? 'crutch_left' : 'crutch_right';

      // Non-slip ribbed rubber floor ferrule
      const tip = new THREE.Mesh(
        track(createChamferedCylinderGeometry(0.022, 0.032, 0.068, 16, 0.005)),
        mats.darkRubber,
      );
      tip.position.set(0, 0.034, 0);
      tip.castShadow = true;
      cGroup.add(tip);

      // Lower telescopic anodized aluminum leg with spring-button height holes
      const lowerShaft = new THREE.Mesh(
        track(createChamferedCylinderGeometry(0.013, 0.013, forkY - 0.04, 14, 0.002)),
        mats.chrome,
      );
      lowerShaft.position.set(0, 0.06 + (forkY - 0.04) * 0.5, 0);
      lowerShaft.castShadow = true;
      cGroup.add(lowerShaft);

      // Wing-nut adjustment collar
      const collar = new THREE.Mesh(
        track(createChamferedCylinderGeometry(0.022, 0.022, 0.045, 14, 0.004)),
        mats.darkRubber,
      );
      collar.position.set(0, forkY, 0);
      cGroup.add(collar);

      // Twin gracefully curved side bows rising to the underarm axillary pad
      for (const sz of [-1, 1]) {
        const bowPts = [
          new THREE.Vector3(0, forkY, sz * 0.014),
          new THREE.Vector3(0, gripY, sz * 0.056),
          new THREE.Vector3(0, crutchH - 0.04, sz * 0.095),
        ];
        const bow = new THREE.Mesh(track(buildBishopTube(bowPts, 0.011, 18, 10, true)), mats.chrome);
        bow.castShadow = true;
        cGroup.add(bow);
      }

      // Contoured cushioned rubber handgrip + wingbolt
      const handGrip = new THREE.Mesh(
        track(createChamferedCylinderGeometry(0.021, 0.021, 0.125, 16, 0.007)).rotateX(Math.PI * 0.5),
        mats.darkRubber,
      );
      handGrip.position.set(0, gripY, 0);
      handGrip.castShadow = true;
      cGroup.add(handGrip);

      // Arched ergonomic padded axillary underarm rest
      const padPts = [
        new THREE.Vector3(0, crutchH - 0.048, -0.105),
        new THREE.Vector3(0, crutchH - 0.012, 0),
        new THREE.Vector3(0, crutchH - 0.048, 0.105),
      ];
      const pad = new THREE.Mesh(track(buildBishopTube(padPts, 0.028, 18, 12, true)), mats.darkRubber);
      pad.castShadow = true;
      cGroup.add(pad);

      cGroup.position.set(sx * 0.18, 0, 0);
      cGroup.rotation.z = sx * -0.05;
      cGroup.rotation.y = sx * 0.16;
      root.add(cGroup);
    }

    groundMedicalGroup(root);
    return {
      root,
      vrmAnchors: [
        { id: 'VRM_Hand_Grip_L', role: 'hand_grip_l', label: 'Left Crutch Grip', position: [-0.18, gripY, 0], rotationEuler: [0, 0, 0] },
        { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Right Crutch Grip', position: [0.18, gripY, 0], rotationEuler: [0, 0, 0] },
      ],
      partSockets: [
        {
          id: 'med_wheelchair_push_bar',
          socketId: 'med_wheelchair_push_bar',
          role: 'plug',
          label: 'Crutch Mobility Transfer Zone',
          protocol: 'Patient Transfer & Ward Mobility Workflow',
          position: [0, 0, 0],
          axis: [0, -1, 0],
          rotationEuler: [Math.PI / 2, 0, 0],
          connectsToId: 'med_hospital_bed_v1',
        },
      ],
      needsContinuousLoop: false,
      update: () => {},
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  // === ARCHETYPE 0 & 2: ARTICULATING 17-PART HOSPITAL / SPORT WHEELCHAIR ===
  const isSport = archetype === 2;
  const leftLegDeg = THREE.MathUtils.clamp(g.leftLegDeg ?? 10, 0, 75);
  const rightLegDeg = THREE.MathUtils.clamp(g.rightLegDeg ?? 10, 0, 75);
  const riggingSwingDeg = THREE.MathUtils.clamp(g.riggingSwingDeg ?? 0, 0, 80);
  const footplateFlipDeg = THREE.MathUtils.clamp(g.footplateFlipDeg ?? 0, 0, 86);
  const brakesLocked = (g.brakesLocked ?? 0) >= 0.5;
  const effectiveRolling = rolling && !brakesLocked;

  const seatW = 0.46;
  const seatY = 0.49;
  const rearWheelR = 0.305;
  const frontCasterR = 0.095;
  const rearWheels: THREE.Group[] = [];
  const frontWheelGroups: THREE.Group[] = [];
  const tmpObj = new THREE.Object3D();

  const frameMat = isSport ? mats.accentMedical : mats.chrome;
  // Upholstery uses recipe baseColor (clinical sage-green #a3c9a0 for standard hospital wheelchair, charcoal for sport)
  const upholsteryMat = new THREE.MeshStandardMaterial({
    color: isSport ? '#1e293b' : recipe.materialParams.baseColor || '#a3c9a0',
    roughness: 0.62,
    metalness: 0.04,
  });
  disposables.push(upholsteryMat);

  const skirtMat = new THREE.MeshStandardMaterial({
    color: isSport ? '#334155' : '#cbd5e1',
    roughness: 0.24,
    metalness: 0.86,
  });
  disposables.push(skirtMat);

  // 11 & 12. Dual 24-inch spoked Rear Wheels + concentric chrome Push Handrims + rear axle hubs
  const tireGeo = track(new THREE.TorusGeometry(rearWheelR - 0.022, 0.022, 12, 32));
  tireGeo.rotateY(Math.PI * 0.5);
  const rimGeo = track(new THREE.TorusGeometry(rearWheelR - 0.044, 0.011, 10, 32));
  rimGeo.rotateY(Math.PI * 0.5);
  const pushRimGeo = track(new THREE.TorusGeometry(rearWheelR - 0.056, 0.0085, 10, 28));
  pushRimGeo.rotateY(Math.PI * 0.5);
  const spokeGeo = track(new THREE.CylinderGeometry(0.0026, 0.0026, (rearWheelR - 0.05) * 2, 6));
  const hubGeo = track(
    createChamferedCylinderGeometry(0.028, 0.028, 0.055, 14, 0.004).rotateZ(Math.PI * 0.5),
  );

  for (const sx of [-1, 1]) {
    const wg = new THREE.Group();
    wg.name = sx < 0 ? 'wheelchair_rear_wheel_L' : 'wheelchair_rear_wheel_R';
    wg.position.set(sx * (seatW * 0.5 + 0.075), rearWheelR, -0.14);
    if (isSport) wg.rotation.z = sx * 0.08;

    const tire = new THREE.Mesh(tireGeo, mats.darkRubber);
    tire.castShadow = true;
    wg.add(tire);
    wg.add(new THREE.Mesh(rimGeo, mats.chrome));
    const pushRim = new THREE.Mesh(pushRimGeo, mats.chrome);
    pushRim.name = sx < 0 ? 'wheelchair_handrim_L' : 'wheelchair_handrim_R';
    pushRim.position.x = sx * 0.028;
    wg.add(pushRim);
    wg.add(new THREE.Mesh(hubGeo, mats.chrome));

    // 12 radial spokes (6 through-diameters) + 4 handrim standoffs packed into 1 InstancedMesh per wheel!
    const spokesInst = new THREE.InstancedMesh(spokeGeo, mats.chrome, 6);
    for (let s = 0; s < 6; s++) {
      tmpObj.position.set(0, 0, 0);
      tmpObj.rotation.set((s / 6) * Math.PI, 0, 0);
      tmpObj.scale.set(1, 1, 1);
      tmpObj.updateMatrix();
      spokesInst.setMatrixAt(s, tmpObj.matrix);
    }
    spokesInst.instanceMatrix.needsUpdate = true;
    wg.add(spokesInst);

    root.add(wg);
    rearWheels.push(wg);
  }

  // 16. Front Swiveling 8" Caster Wheels (spoked wheels + curved steering C-forks)
  const casterTireGeo = track(new THREE.TorusGeometry(frontCasterR - 0.014, 0.014, 10, 22));
  casterTireGeo.rotateY(Math.PI * 0.5);
  const casterRimGeo = track(new THREE.TorusGeometry(frontCasterR - 0.028, 0.007, 8, 20));
  casterRimGeo.rotateY(Math.PI * 0.5);
  const casterSpokeGeo = track(new THREE.CylinderGeometry(0.003, 0.003, (frontCasterR - 0.026) * 2, 6));
  const forkGeo = track(createChamferedBoxGeometry(0.044, 0.14, 0.036, 0.008, 1));
  const forksInst = new THREE.InstancedMesh(forkGeo, mats.chrome, 2);

  for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
    const sx = sideIdx === 0 ? -1 : 1;
    const cx = sx * (seatW * 0.5 + 0.02);
    const cz = 0.27;
    const cwGroup = new THREE.Group();
    cwGroup.name = sx < 0 ? 'wheelchair_caster_L' : 'wheelchair_caster_R';
    cwGroup.position.set(cx, frontCasterR, cz);

    const cwTire = new THREE.Mesh(casterTireGeo, mats.darkRubber);
    cwTire.castShadow = true;
    cwGroup.add(cwTire);
    cwGroup.add(new THREE.Mesh(casterRimGeo, mats.chrome));

    const cSpokes = new THREE.InstancedMesh(casterSpokeGeo, mats.chrome, 3);
    for (let k = 0; k < 3; k++) {
      tmpObj.position.set(0, 0, 0);
      tmpObj.rotation.set((k / 3) * Math.PI, 0, 0);
      tmpObj.scale.set(1, 1, 1);
      tmpObj.updateMatrix();
      cSpokes.setMatrixAt(k, tmpObj.matrix);
    }
    cSpokes.instanceMatrix.needsUpdate = true;
    cwGroup.add(cSpokes);
    root.add(cwGroup);
    frontWheelGroups.push(cwGroup);

    tmpObj.position.set(cx, frontCasterR + 0.08, cz);
    tmpObj.rotation.set(0, 0, 0);
    tmpObj.scale.set(1, 1, 1);
    tmpObj.updateMatrix();
    forksInst.setMatrixAt(sideIdx, tmpObj.matrix);
  }
  forksInst.instanceMatrix.needsUpdate = true;
  root.add(forksInst);

  // 4, 6, 7, 9, 13, 14, 15, 17: Batched Tubular Frame Hardware (well within 48 draw-call budget!)
  const pushGripGeo = track(
    createChamferedCylinderGeometry(0.018, 0.018, 0.115, 12, 0.006).rotateX(Math.PI * 0.5),
  );
  const pushGripsInst = new THREE.InstancedMesh(pushGripGeo, mats.darkRubber, 2);

  const lowerRailGeo = track(
    createChamferedCylinderGeometry(0.013, 0.013, 0.64, 10, 0.002).rotateX(Math.PI * 0.5),
  );
  const lowerRailsInst = new THREE.InstancedMesh(lowerRailGeo, frameMat, 2);

  const tippingCapGeo = track(
    createChamferedCylinderGeometry(0.016, 0.016, 0.085, 12, 0.005).rotateX(Math.PI * 0.5),
  );
  const tippingCapsInst = new THREE.InstancedMesh(tippingCapGeo, mats.darkRubber, 2);

  const antiTipGeo = track(
    createChamferedCylinderGeometry(0.028, 0.028, 0.018, 14, 0.004).rotateZ(Math.PI * 0.5),
  );
  const antiTipsInst = new THREE.InstancedMesh(antiTipGeo, mats.darkRubber, 2);
  const antiTipStrutGeo = track(createChamferedCylinderGeometry(0.009, 0.009, 0.2, 10, 0.002));
  const antiTipStrutsInst = new THREE.InstancedMesh(antiTipStrutGeo, frameMat, 2);

  const armPadGeo = track(createChamferedBoxGeometry(0.056, 0.032, 0.34, 0.012, 2));
  const armPadsInst = new THREE.InstancedMesh(armPadGeo, upholsteryMat, 2);

  const armPostGeo = track(createChamferedCylinderGeometry(0.011, 0.011, 0.21, 10, 0.002));
  const armPostsInst = new THREE.InstancedMesh(armPostGeo, frameMat, 4);

  const skirtGeo = track(createChamferedBoxGeometry(0.012, 0.165, 0.31, 0.004, 1));
  const skirtsInst = new THREE.InstancedMesh(skirtGeo, skirtMat, 2);
  skirtsInst.name = 'wheelchair_metal_skirts';

  // 13. Push-to-Lock Wheel Brakes (clamp housings + toggle levers clamping rear tires!)
  const brakeBoxGeo = track(createChamferedBoxGeometry(0.032, 0.095, 0.068, 0.005, 1));
  const brakeBoxesInst = new THREE.InstancedMesh(brakeBoxGeo, mats.chrome, 2);
  brakeBoxesInst.name = 'wheelchair_brakes';
  const brakeLeverGeo = track(createChamferedCylinderGeometry(0.007, 0.007, 0.125, 10, 0.002));
  const brakeLeversInst = new THREE.InstancedMesh(brakeLeverGeo, mats.darkRubber, 2);

  for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
    const sx = sideIdx === 0 ? -1 : 1;
    const fx = sx * (seatW * 0.5 + 0.02);

    // 4. Continuous Tubular Chrome Side Frame (front down-tube -> seat rail -> tall rear cane -> push handle)
    const sidePts = [
      new THREE.Vector3(fx, 0.22, 0.27),
      new THREE.Vector3(fx, seatY, 0.26),
      new THREE.Vector3(fx, seatY, -0.22),
      new THREE.Vector3(fx, 0.94, -0.26),
      new THREE.Vector3(fx, 0.94, -0.41),
    ];
    const sideTube = new THREE.Mesh(track(buildBishopTube(sidePts, 0.014, 24, 10, true)), frameMat);
    sideTube.castShadow = true;
    root.add(sideTube);

    // 9. Rear Push Handle Rubber Grip
    tmpObj.position.set(fx, 0.94, -0.375);
    tmpObj.rotation.set(0, 0, 0);
    tmpObj.scale.set(1, 1, 1);
    tmpObj.updateMatrix();
    pushGripsInst.setMatrixAt(sideIdx, tmpObj.matrix);

    // Lower Wheelbase Rail extending rearward into 14. Tipping Lever!
    tmpObj.position.set(fx, 0.24, -0.04);
    tmpObj.rotation.set(0, 0, 0);
    tmpObj.updateMatrix();
    lowerRailsInst.setMatrixAt(sideIdx, tmpObj.matrix);

    // 14. Tipping Lever Rubber Stepper Cap extending behind the rear wheel
    tmpObj.position.set(fx, 0.24, -0.38);
    tmpObj.updateMatrix();
    tippingCapsInst.setMatrixAt(sideIdx, tmpObj.matrix);

    // 17. Rear Anti-Tip Stabilizer Roller Wheel + vertical drop tube welded to lower rail
    tmpObj.position.set(fx, 0.045, -0.35);
    tmpObj.updateMatrix();
    antiTipsInst.setMatrixAt(sideIdx, tmpObj.matrix);

    tmpObj.position.set(fx, 0.142, -0.35);
    tmpObj.updateMatrix();
    antiTipStrutsInst.setMatrixAt(sideIdx, tmpObj.matrix);

    // 7. Padded Armrest + Front/Rear Chrome Posts + 6. Brushed Metal Clothing Guard Skirt
    if (!isSport) {
      tmpObj.position.set(fx, seatY + 0.215, 0.01);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.scale.set(1, 1, 1);
      tmpObj.updateMatrix();
      armPadsInst.setMatrixAt(sideIdx, tmpObj.matrix);

      tmpObj.position.set(fx, seatY + 0.105, 0.155);
      tmpObj.updateMatrix();
      armPostsInst.setMatrixAt(sideIdx * 2, tmpObj.matrix);

      tmpObj.position.set(fx, seatY + 0.105, -0.13);
      tmpObj.updateMatrix();
      armPostsInst.setMatrixAt(sideIdx * 2 + 1, tmpObj.matrix);

      tmpObj.position.set(fx - sx * 0.008, seatY + 0.095, 0.01);
      tmpObj.updateMatrix();
      skirtsInst.setMatrixAt(sideIdx, tmpObj.matrix);
    }

    // 13. Wheel Brake Clamp Box & Push-to-Lock Lever flush against the front edge of the 24" rear tire
    tmpObj.position.set(fx + sx * 0.028, seatY - 0.055, 0.165);
    tmpObj.rotation.set(0, 0, 0);
    tmpObj.scale.set(1, 1, 1);
    tmpObj.updateMatrix();
    brakeBoxesInst.setMatrixAt(sideIdx, tmpObj.matrix);

    // Brake lever swings forward when locked (`brakesLocked`), upright/back when unlocked
    tmpObj.position.set(fx + sx * 0.044, seatY + 0.01, brakesLocked ? 0.19 : 0.155);
    tmpObj.rotation.set(brakesLocked ? 0.58 : -0.32, 0, -sx * 0.28);
    tmpObj.updateMatrix();
    brakeLeversInst.setMatrixAt(sideIdx, tmpObj.matrix);
  }

  pushGripsInst.instanceMatrix.needsUpdate = true;
  lowerRailsInst.instanceMatrix.needsUpdate = true;
  tippingCapsInst.instanceMatrix.needsUpdate = true;
  antiTipsInst.instanceMatrix.needsUpdate = true;
  antiTipStrutsInst.instanceMatrix.needsUpdate = true;
  brakeBoxesInst.instanceMatrix.needsUpdate = true;
  brakeLeversInst.instanceMatrix.needsUpdate = true;
  root.add(
    pushGripsInst,
    lowerRailsInst,
    tippingCapsInst,
    antiTipsInst,
    antiTipStrutsInst,
    brakeBoxesInst,
    brakeLeversInst,
  );

  if (!isSport) {
    armPadsInst.instanceMatrix.needsUpdate = true;
    armPostsInst.instanceMatrix.needsUpdate = true;
    skirtsInst.instanceMatrix.needsUpdate = true;
    root.add(armPadsInst, armPostsInst, skirtsInst);
  }

  // 15. Folding Center X-Brace Crossbars underneath seat (batched into 1 InstancedMesh!)
  const xBraceGeo = track(createChamferedCylinderGeometry(0.011, 0.011, 0.56, 10, 0.002));
  const xBraceInst = new THREE.InstancedMesh(xBraceGeo, mats.chrome, 2);
  xBraceInst.name = 'wheelchair_x_crossbars';
  [-1, 1].forEach((dir, idx) => {
    tmpObj.position.set(0, 0.36, 0.02);
    tmpObj.rotation.set(0, 0, dir * 0.94);
    tmpObj.scale.set(1, 1, 1);
    tmpObj.updateMatrix();
    xBraceInst.setMatrixAt(idx, tmpObj.matrix);
  });
  xBraceInst.instanceMatrix.needsUpdate = true;
  root.add(xBraceInst);

  // 1, 2, 3. ARTICULATING SWING-AWAY FRONT RIGGING + ELEVATING LEGRESTS + FLIP-UP FOOTRESTS!
  const riggingSwingRad = THREE.MathUtils.degToRad(riggingSwingDeg);
  const footplateFlipRad = THREE.MathUtils.degToRad(footplateFlipDeg);
  const calfPadGeo = track(createChamferedBoxGeometry(0.155, 0.135, 0.028, 0.01, 2));
  const calfShellGeo = track(createChamferedBoxGeometry(0.162, 0.14, 0.012, 0.004, 1));
  const footPlateGeo = track(createChamferedBoxGeometry(0.165, 0.018, 0.175, 0.006, 2));
  const ratchetGeo = track(createChamferedBoxGeometry(0.012, 0.018, 0.24, 0.003, 1));
  const footAnchors: Array<[number, number, number]> = [];

  for (const sx of [-1, 1]) {
    const isLeft = sx < 0;
    const legDeg = isLeft ? leftLegDeg : rightLegDeg;
    const legElevRad = THREE.MathUtils.degToRad(legDeg);
    const fx = sx * (seatW * 0.5 + 0.02);

    // Outer Pivot: Swing-Away Front Rigging Hanger (swings outward around vertical frame pin!)
    const swingPivot = new THREE.Group();
    swingPivot.name = isLeft ? 'wheelchair_front_rigging_L' : 'wheelchair_front_rigging_R';
    swingPivot.position.set(fx, seatY - 0.025, 0.265);
    swingPivot.rotation.y = sx * riggingSwingRad;

    // Inner Pivot: Elevating Legrest Articulation (tilts legrest & footrest upward from 0° to 75°!)
    const elevPivot = new THREE.Group();
    elevPivot.name = isLeft ? 'wheelchair_elevating_legrest_L' : 'wheelchair_elevating_legrest_R';
    elevPivot.rotation.x = -legElevRad;

    // 3. Curved Tubular Chrome Front Rigging Hanger Bar
    const rigPts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.04, 0.085),
      new THREE.Vector3(0, -0.22, 0.13),
      new THREE.Vector3(-sx * 0.02, -0.365, 0.155),
    ];
    const rigTube = new THREE.Mesh(track(buildBishopTube(rigPts, 0.0115, 16, 10, true)), frameMat);
    rigTube.castShadow = true;
    elevPivot.add(rigTube);

    // Steel notched elevation ratchet strut tucked cleanly beneath the front rigging tube
    const ratchetBar = new THREE.Mesh(ratchetGeo, mats.chrome);
    ratchetBar.position.set(-sx * 0.015, -0.115, 0.055);
    ratchetBar.rotation.x = -0.58;
    elevPivot.add(ratchetBar);

    // 2. Contoured Padded Calf Legrest Panel (with curved brushed backing shell + upholstery cushion)
    const calfGroup = new THREE.Group();
    calfGroup.name = isLeft ? 'wheelchair_legrest_pad_L' : 'wheelchair_legrest_pad_R';
    calfGroup.position.set(-sx * 0.095, -0.2, 0.11);
    calfGroup.rotation.x = -0.32;
    const calfPad = new THREE.Mesh(calfPadGeo, upholsteryMat);
    calfPad.castShadow = true;
    calfGroup.add(calfPad);
    const calfShell = new THREE.Mesh(calfShellGeo, skirtMat);
    calfShell.position.z = -0.016;
    calfGroup.add(calfShell);
    elevPivot.add(calfGroup);

    // 1. Flip-Up Textured Footrest Plate hinged at the bottom of the front rigging!
    const footPivot = new THREE.Group();
    footPivot.name = isLeft ? 'wheelchair_footrest_L' : 'wheelchair_footrest_R';
    footPivot.position.set(-sx * 0.018, -0.365, 0.155);
    footPivot.rotation.z = -sx * footplateFlipRad;

    const footPlate = new THREE.Mesh(footPlateGeo, skirtMat);
    footPlate.position.set(-sx * 0.082, 0, 0.045);
    footPlate.rotation.x = 0.08;
    footPlate.castShadow = true;
    footPivot.add(footPlate);

    elevPivot.add(footPivot);
    swingPivot.add(elevPivot);
    root.add(swingPivot);

    // Compute exact VRM foot-rest anchor in root coordinates
    root.updateMatrixWorld(true);
    const footWorld = new THREE.Vector3(-sx * 0.082, 0.02, 0.045);
    footPivot.localToWorld(footWorld);
    footAnchors.push([footWorld.x, footWorld.y, footWorld.z]);
  }

  // 5 & 8. Contoured Padded Sling Seat & Tall Backrest Upholstery (matching clinical sage diagram!)
  const seatCushion = new THREE.Mesh(
    track(createChamferedBoxGeometry(seatW, 0.048, 0.44, 0.018, 2)),
    upholsteryMat,
  );
  seatCushion.name = 'wheelchair_seat';
  seatCushion.position.set(0, seatY + 0.018, 0.02);
  seatCushion.castShadow = true;
  seatCushion.receiveShadow = true;
  root.add(seatCushion);

  const backCushion = new THREE.Mesh(
    track(createChamferedBoxGeometry(seatW, 0.44, 0.036, 0.014, 2)),
    upholsteryMat,
  );
  backCushion.name = 'wheelchair_backrest';
  backCushion.position.set(0, seatY + 0.25, -0.235);
  backCushion.rotation.x = -0.09;
  backCushion.castShadow = true;
  root.add(backCushion);

  groundMedicalGroup(root);

  return {
    root,
    vrmAnchors: [
      { id: 'VRM_Sit_Target', role: 'sit_bone', label: 'Wheelchair Seat Cushion', position: [0, seatY + 0.046, 0.02], rotationEuler: [0, 0, 0] },
      { id: 'VRM_Hand_Grip_L', role: 'hand_grip_l', label: 'Left Push Handrim', position: [-(seatW * 0.5 + 0.1), rearWheelR + 0.18, -0.02], rotationEuler: [0, 0, 0] },
      { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Right Push Handrim', position: [seatW * 0.5 + 0.1, rearWheelR + 0.18, -0.02], rotationEuler: [0, 0, 0] },
      { id: 'VRM_Foot_Rest_L', role: 'foot_rest_l', label: 'Left Articulating Footrest', position: footAnchors[0] ?? [-0.12, 0.14, 0.45], rotationEuler: [0, 0, 0] },
      { id: 'VRM_Foot_Rest_R', role: 'foot_rest_r', label: 'Right Articulating Footrest', position: footAnchors[1] ?? [0.12, 0.14, 0.45], rotationEuler: [0, 0, 0] },
    ],
    partSockets: [
      {
        id: 'med_wheelchair_push_bar',
        socketId: 'med_wheelchair_push_bar',
        role: 'receptacle',
        label: 'Wheelchair Push Handle Socket',
        protocol: 'Patient Transfer & Ward Mobility Workflow',
        position: [0, 0.94, -0.38],
        axis: [0, 0, -1],
        rotationEuler: [0, Math.PI, 0],
        connectsToId: 'med_hospital_bed_v1',
      },
    ],
    needsContinuousLoop: effectiveRolling,
    update: (_dt, elapsed) => {
      if (!effectiveRolling) return;
      const spin = elapsed * 1.4;
      for (const w of rearWheels) w.rotation.x = spin;
      for (const fw of frontWheelGroups) fw.rotation.x = spin * 3.1;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 3. DENTIST CHAIR & DENTAL MIRROR (med_dentist_chair_v1)
 * Archetype 0: Full Hydraulic Dental Operatory Chair — Kuraplan #20 (Med Dentist Chair)
 * Archetype 1: Precision Intraoral Dental Mirror & Explorer Kit — Kuraplan #19 (Med Dental Mirror)
 * Archetype 2: Reclined Dental Operatory Mode
 */
export function buildDentistChairAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const lampOn = (g.lampOn ?? 1) >= 0.5;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const mats = createMedicalMaterials(
    recipe.materialParams.baseColor || '#f1f5f9',
    recipe.materialParams.accentColor || '#06b6d4',
    disposables,
  );
  const mirrorMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.03,
    metalness: 0.99,
  });
  disposables.push(mirrorMat);

  const root = new THREE.Group();
  root.name = archetype === 1 ? 'med_dental_mirror_root' : 'med_dentist_chair_root';

  if (archetype === 1) {
    // === ARCHETYPE 1: DENTAL MIRROR & EXPLORER ON STERILE KIDNEY TRAY (Kuraplan #19) ===
    // Sterile stainless instrument tray
    const tray = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.24, 0.018, 0.14, 0.008, 2)),
      mats.chrome,
    );
    tray.position.set(0, 0.009, 0);
    tray.receiveShadow = true;
    root.add(tray);

    // Hero Dental Mouth Mirror resting cleanly elevated on silicone instrument rest
    const rest = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.032, 0.018, 0.1, 0.005, 1)),
      mats.accentMedical,
    );
    rest.position.set(-0.04, 0.024, 0);
    root.add(rest);

    const mirrorGroup = new THREE.Group();
    mirrorGroup.name = 'dental_mouth_mirror';
    // Octagonal knurled handle
    const handle = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0058, 0.0058, 0.135, 8, 0.002)).rotateZ(Math.PI * 0.5),
      mats.chrome,
    );
    handle.position.set(-0.03, 0, 0);
    handle.castShadow = true;
    mirrorGroup.add(handle);
    // Color-coded grip ring
    const gripBand = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0066, 0.0066, 0.022, 14, 0.002)).rotateZ(Math.PI * 0.5),
      mats.accentMedical,
    );
    gripBand.position.set(0.02, 0, 0);
    mirrorGroup.add(gripBand);
    // Tapered angled stem + circular 45° mirror head
    const stemPts = [
      new THREE.Vector3(0.036, 0, 0),
      new THREE.Vector3(0.072, 0.004, 0),
      new THREE.Vector3(0.092, 0.014, 0),
    ];
    mirrorGroup.add(new THREE.Mesh(track(buildBishopTube(stemPts, 0.0024, 12, 8, true)), mats.chrome));

    const headGroup = new THREE.Group();
    headGroup.position.set(0.098, 0.018, 0);
    headGroup.rotation.z = 0.55;
    const bezel = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.014, 0.013, 0.0045, 22, 0.0012)),
      mats.chrome,
    );
    headGroup.add(bezel);
    const glassDisk = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0122, 0.0122, 0.0016, 22)),
      mirrorMat,
    );
    glassDisk.position.y = 0.0022;
    headGroup.add(glassDisk);
    mirrorGroup.add(headGroup);

    mirrorGroup.position.set(0, 0.038, -0.02);
    mirrorGroup.rotation.y = 0.12;
    root.add(mirrorGroup);

    // Companion sickle dental explorer probe
    const probePts = [
      new THREE.Vector3(-0.095, 0.036, 0.028),
      new THREE.Vector3(0.045, 0.036, 0.028),
      new THREE.Vector3(0.078, 0.042, 0.022),
      new THREE.Vector3(0.094, 0.05, 0.036),
      new THREE.Vector3(0.088, 0.048, 0.045),
    ];
    const probe = new THREE.Mesh(track(buildBishopTube(probePts, 0.0032, 20, 8, true)), mats.chrome);
    probe.castShadow = true;
    root.add(probe);

    groundMedicalGroup(root);
    return {
      root,
      vrmAnchors: [
        { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Dental Mirror Handle', position: [-0.03, 0.042, -0.02], rotationEuler: [0, 0, 0] },
      ],
      partSockets: [
        {
          id: 'med_display_wall_mount',
          socketId: 'med_display_wall_mount',
          role: 'plug',
          label: 'Dental Instrument Tray Mount',
          protocol: 'Clinical Operatory Diagnostic Imaging Wall',
          position: [0, 0, 0],
          axis: [0, -1, 0],
          rotationEuler: [Math.PI / 2, 0, 0],
          connectsToId: 'med_clinical_displays_v1',
        },
      ],
      needsContinuousLoop: false,
      update: () => {},
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  // === ARCHETYPE 0 & 2: FULL DENTAL OPERATORY CHAIR UNIT (Kuraplan #20) ===
  const reclineRad = archetype === 2 ? -0.95 : -0.34;
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: lampOn ? '#fef3c7' : '#000000',
    emissiveIntensity: lampOn ? 2.4 : 0,
    roughness: 0.15,
  });
  disposables.push(lampGlowMat);

  // Heavy cast-metal floor baseplate + hydraulic pantograph lift pedestal
  const basePlate = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.64, 0.05, 1.02, 0.018, 2)),
    mats.whiteAbs,
  );
  basePlate.position.set(0, 0.025, 0);
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  root.add(basePlate);

  const liftPedestal = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.28, 0.44, 0.42, 0.024, 2)),
    mats.whiteAbs,
  );
  liftPedestal.position.set(0, 0.26, -0.05);
  liftPedestal.castShadow = true;
  root.add(liftPedestal);

  // Contoured Dental Patient Chair (Seat + Leg Rest + Reclining Backrest + Headrest + Armrests)
  const seatY = 0.56;
  const seatCush = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.56, 0.11, 0.52, 0.036, 3)),
    mats.accentMedical,
  );
  seatCush.position.set(0, seatY, 0.05);
  seatCush.castShadow = true;
  root.add(seatCush);

  const legRest = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.5, 0.095, 0.52, 0.032, 2)),
    mats.accentMedical,
  );
  legRest.position.set(0, seatY - 0.14, 0.48);
  legRest.rotation.x = archetype === 2 ? 0.22 : 0.65;
  legRest.castShadow = true;
  root.add(legRest);

  const backGroup = new THREE.Group();
  backGroup.position.set(0, seatY + 0.02, -0.18);
  backGroup.rotation.x = reclineRad;
  const backrest = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.52, 0.68, 0.1, 0.034, 3)),
    mats.accentMedical,
  );
  backrest.position.set(0, 0.34, -0.03);
  backrest.castShadow = true;
  backGroup.add(backrest);
  const headrestStem = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.05, 0.14, 0.024, 0.005, 1)),
    mats.chrome,
  );
  headrestStem.position.set(0, 0.72, -0.04);
  backGroup.add(headrestStem);
  const headrest = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.24, 0.15, 0.095, 0.032, 2)),
    mats.accentMedical,
  );
  headrest.position.set(0, 0.83, -0.01);
  headrest.castShadow = true;
  backGroup.add(headrest);
  root.add(backGroup);

  // Curved patient armrests + chrome L-support stanchions into seat chassis
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.085, 0.065, 0.44, 0.02, 2)),
      mats.whiteAbs,
    );
    arm.position.set(sx * 0.33, seatY + 0.14, 0.04);
    arm.castShadow = true;
    root.add(arm);

    const armStanchionPts = [
      new THREE.Vector3(sx * 0.23, seatY - 0.01, -0.04),
      new THREE.Vector3(sx * 0.33, seatY + 0.02, -0.04),
      new THREE.Vector3(sx * 0.33, seatY + 0.12, -0.04),
    ];
    root.add(new THREE.Mesh(track(buildBishopTube(armStanchionPts, 0.015, 10, 8, true)), mats.chrome));
  }

  // Side Dental Cuspidor Unit cantilevered off chair pedestal + Articulating Overhead LED Operatory Lamp
  const cuspidorMountBeam = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.46, 0.068, 0.11, 0.012, 1)),
    mats.chrome,
  );
  cuspidorMountBeam.position.set(-0.24, 0.32, 0.04);
  root.add(cuspidorMountBeam);

  const sidePod = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.26, 0.56, 0.38, 0.026, 2)),
    mats.whiteAbs,
  );
  sidePod.position.set(-0.5, 0.54, 0.04);
  sidePod.castShadow = true;
  root.add(sidePod);

  // Glass cuspidor spittoon bowl
  const bowl = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.115, 0.065, 0.11, 20, 0.012)),
    mats.clearGlass,
  );
  bowl.position.set(-0.5, 0.86, 0.08);
  root.add(bowl);

  // Overhead articulated lamp post & continuous swinging arm + yoke knuckle
  const lampMast = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.026, 0.03, 1.05, 14, 0.004)),
    mats.chrome,
  );
  lampMast.position.set(-0.5, 1.32, -0.04);
  root.add(lampMast);

  const lampArmGroup = new THREE.Group();
  lampArmGroup.position.set(-0.5, 1.82, -0.04);
  const mastKnuckle = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.034, 0.034, 0.072, 14, 0.005)),
    mats.whiteAbs,
  );
  mastKnuckle.position.set(0, 0.015, 0);
  lampArmGroup.add(mastKnuckle);

  const upperArm = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.59, 0.046, 0.046, 0.01, 1)),
    mats.whiteAbs,
  );
  upperArm.position.set(0.26, 0.02, 0.11);
  upperArm.rotation.y = -Math.atan2(0.22, 0.52);
  lampArmGroup.add(upperArm);

  const headYokeStem = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.018, 0.018, 0.092, 12, 0.003)),
    mats.chrome,
  );
  headYokeStem.position.set(0.52, -0.02, 0.22);
  lampArmGroup.add(headYokeStem);

  const lampHead = new THREE.Group();
  lampHead.position.set(0.52, -0.06, 0.22);
  lampHead.rotation.x = 0.42;
  const lampShell = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.28, 0.095, 0.2, 0.026, 2)),
    mats.whiteAbs,
  );
  lampShell.castShadow = true;
  lampHead.add(lampShell);
  const lampLens = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.2, 0.02, 0.13, 0.005, 1)),
    lampGlowMat,
  );
  lampLens.position.set(0, -0.046, 0);
  lampHead.add(lampLens);
  for (const sx of [-1, 1]) {
    const lh = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.009, 0.009, 0.1, 10, 0.002)).rotateX(Math.PI * 0.5),
      mats.chrome,
    );
    lh.position.set(sx * 0.16, -0.01, 0.02);
    lampHead.add(lh);
  }
  lampArmGroup.add(lampHead);
  root.add(lampArmGroup);

  // Swinging instrument delivery tray on starboard side
  const trayArmPts = [
    new THREE.Vector3(-0.38, 0.72, 0.16),
    new THREE.Vector3(0.05, 0.86, 0.42),
    new THREE.Vector3(0.42, 0.86, 0.34),
  ];
  root.add(new THREE.Mesh(track(buildBishopTube(trayArmPts, 0.016, 18, 10, true)), mats.whiteAbs));
  const deliveryTray = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.34, 0.032, 0.24, 0.008, 2)),
    mats.whiteAbs,
  );
  deliveryTray.position.set(0.46, 0.88, 0.32);
  deliveryTray.castShadow = true;
  root.add(deliveryTray);

  // Foot control pedal on floor + reinforced floor umbilical cord to chair base
  const pedalCordPts = [
    new THREE.Vector3(0.18, 0.014, -0.14),
    new THREE.Vector3(0.36, 0.009, -0.22),
    new THREE.Vector3(0.52, 0.014, -0.18),
  ];
  root.add(new THREE.Mesh(track(buildBishopTube(pedalCordPts, 0.006, 12, 8, true)), mats.darkRubber));
  const pedal = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.085, 0.095, 0.036, 18, 0.008)),
    mats.darkRubber,
  );
  pedal.position.set(0.54, 0.018, -0.18);
  root.add(pedal);

  groundMedicalGroup(root);

  return {
    root,
    vrmAnchors: [
      { id: 'VRM_Sit_Target', role: 'sit_bone', label: 'Dental Chair Seat', position: [0, seatY + 0.06, 0.05], rotationEuler: [0, 0, 0] },
    ],
    partSockets: [
      {
        id: 'med_display_wall_mount',
        socketId: 'med_display_wall_mount',
        role: 'receptacle',
        label: 'Operatory Diagnostic Wall Pairing',
        protocol: 'Clinical Operatory Diagnostic Imaging Wall',
        position: [0.46, 0.9, 0.32],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        connectsToId: 'med_clinical_displays_v1',
      },
    ],
    needsContinuousLoop: true,
    update: (_dt, elapsed) => {
      lampArmGroup.rotation.y = Math.sin(elapsed * 0.6) * 0.06;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 4. IV DRIP STAND & SALINE INFUSION (med_iv_drip_v1) — Kuraplan #21 (Med IV Drip)
 * Archetype 0: Standard Rolling 5-Caster IV Drip Pole & 1000mL Saline Bag
 * Archetype 1: Smart Digital Infusion Pump IV Tower
 * Archetype 2: Dual-Bag ICU Plasma & Saline Stand
 */
export function buildIvDripAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const dripActive = (g.dripActive ?? 1) >= 0.5;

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

  const root = new THREE.Group();
  root.name = 'med_iv_drip_root';

  const poleH = 1.92;

  // 1. 5-Spoke Star Rolling Base + 5 Dual-Wheel Casters
  const hubBase = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.055, 0.062, 0.065, 18, 0.008)),
    mats.chrome,
  );
  hubBase.position.set(0, 0.095, 0);
  hubBase.castShadow = true;
  root.add(hubBase);

  const casterGeo = track(createChamferedCylinderGeometry(0.028, 0.028, 0.026, 14, 0.004)).rotateZ(Math.PI * 0.5);
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const legR = 0.27;
    const leg = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.028, 0.026, legR, 0.006, 1)),
      mats.chrome,
    );
    leg.position.set(Math.sin(ang) * legR * 0.5, 0.088, Math.cos(ang) * legR * 0.5);
    leg.rotation.y = ang;
    leg.castShadow = true;
    root.add(leg);

    const caster = new THREE.Mesh(casterGeo, mats.darkRubber);
    caster.position.set(Math.sin(ang) * legR, 0.028, Math.cos(ang) * legR);
    caster.rotation.y = ang;
    root.add(caster);
    const stem = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.009, 0.009, 0.055, 8, 0.002)),
      mats.chrome,
    );
    stem.position.set(Math.sin(ang) * legR, 0.058, Math.cos(ang) * legR);
    root.add(stem);
  }

  // 2. Telescoping Stainless Steel Mast & Knurled Height Collar
  const lowerMast = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.016, 0.017, 1.12, 16, 0.003)),
    mats.chrome,
  );
  lowerMast.position.set(0, 0.12 + 0.56, 0);
  lowerMast.castShadow = true;
  root.add(lowerMast);

  const collar = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.024, 0.024, 0.065, 16, 0.005)),
    mats.darkRubber,
  );
  collar.position.set(0, 1.24, 0);
  root.add(collar);

  const upperMast = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.011, 0.011, poleH - 1.24, 14, 0.002)),
    mats.chrome,
  );
  upperMast.position.set(0, 1.24 + (poleH - 1.24) * 0.5, 0);
  upperMast.castShadow = true;
  root.add(upperMast);

  // Dual Ram's-Horn Stainless Bag Hooks at Top
  for (const sx of [-1, 1]) {
    const hookPts = [
      new THREE.Vector3(0, poleH - 0.02, 0),
      new THREE.Vector3(sx * 0.08, poleH + 0.035, 0),
      new THREE.Vector3(sx * 0.13, poleH + 0.01, 0),
      new THREE.Vector3(sx * 0.125, poleH - 0.035, 0),
      new THREE.Vector3(sx * 0.145, poleH - 0.022, 0),
    ];
    root.add(new THREE.Mesh(track(buildBishopTube(hookPts, 0.005, 16, 8, true)), mats.chrome));
  }

  // 3. Hanging Translucent 1000mL Saline Bag(s), Murphy Drip Chamber & Animated Falling Droplets
  const droplets: THREE.Mesh[] = [];
  const bagSides = archetype === 2 ? [-1, 1] : [1];
  const salineLabelTex = createClinicalLabelTexture('0.9% NaCl SALINE', '1000 mL · IV INFUSION', '#0284c7', disposables);
  const labelMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: salineLabelTex ?? null,
    roughness: 0.45,
  });
  disposables.push(labelMat);

  for (const sx of bagSides) {
    const bx = sx * 0.128;
    const bagTopY = poleH - 0.04;
    const bagH = 0.25;

    // Molded top hanger eyelet tab hooking physically over ram's-horn hook
    const bagHangerTab = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.034, 0.036, 0.012, 0.004, 1)),
      mats.clearGlass,
    );
    bagHangerTab.position.set(bx, bagTopY + 0.012, 0);
    root.add(bagHangerTab);

    // Outer flexible clear PVC bag
    const bagOuter = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.115, bagH, 0.056, 0.022, 2)),
      mats.clearGlass,
    );
    bagOuter.position.set(bx, bagTopY - bagH * 0.5, 0);
    root.add(bagOuter);

    // Internal saline fluid fill (78% full)
    const fluidFill = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.1, bagH * 0.72, 0.044, 0.016, 2)),
      sx < 0 ? mats.amberGlass : mats.salineLiquid,
    );
    fluidFill.position.set(bx, bagTopY - bagH + bagH * 0.36 + 0.008, 0);
    root.add(fluidFill);

    // Front clinical label strip
    const lbl = new THREE.Mesh(track(new THREE.PlaneGeometry(0.088, 0.1)), labelMat);
    lbl.position.set(bx, bagTopY - bagH * 0.45, 0.029);
    root.add(lbl);

    // Molded bottom IV spike port stem bridging PVC bag into Murphy drip chamber
    const spikePort = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.008, 0.009, 0.034, 10, 0.002)),
      mats.whiteAbs,
    );
    spikePort.position.set(bx, bagTopY - bagH - 0.014, 0);
    root.add(spikePort);

    // Clear Murphy Drip Chamber underneath bag
    const chamberY = bagTopY - bagH - 0.068;
    const chamber = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.014, 0.014, 0.088, 14, 0.004)),
      mats.clearGlass,
    );
    chamber.position.set(bx, chamberY, 0);
    root.add(chamber);

    // Animated falling saline droplet inside chamber
    const drop = new THREE.Mesh(track(new THREE.SphereGeometry(0.0055, 10, 10)), mats.salineLiquid);
    drop.position.set(bx, chamberY + 0.025, 0);
    drop.userData = { topY: chamberY + 0.028, botY: chamberY - 0.032, phase: sx < 0 ? 0.5 : 0 };
    root.add(drop);
    droplets.push(drop);

    // Smooth twist-free Bishop IV infusion tubing with roller clamp
    const tubePts = [
      new THREE.Vector3(bx, chamberY - 0.045, 0),
      new THREE.Vector3(bx * 0.85, 1.24, 0.07),
      new THREE.Vector3(bx * 0.55, 0.96, 0.12),
      new THREE.Vector3(bx * 0.9, 0.76, 0.06),
      new THREE.Vector3(bx * 1.3, 0.84, -0.02),
    ];
    root.add(new THREE.Mesh(track(buildBishopTube(tubePts, 0.0042, 28, 8, true)), mats.clearGlass));

    // Roller flow clamp
    const clampBlock = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.018, 0.046, 0.022, 0.004, 1)),
      mats.accentMedical,
    );
    clampBlock.position.set(bx * 0.85, 1.24, 0.07);
    root.add(clampBlock);
  }

  // Optional Smart Digital Infusion Pump clamped onto pole (Archetype 1)
  if (archetype === 1) {
    const pump = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.22, 0.16, 0.13, 0.016, 2)),
      mats.whiteAbs,
    );
    pump.position.set(0.02, 1.18, 0.06);
    pump.castShadow = true;
    root.add(pump);
    const pumpScreenMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    disposables.push(pumpScreenMat);
    const screen = new THREE.Mesh(track(new THREE.PlaneGeometry(0.13, 0.08)), pumpScreenMat);
    screen.position.set(0.02, 1.2, 0.126);
    root.add(screen);
  }

  groundMedicalGroup(root);

  return {
    root,
    vrmAnchors: [
      { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'IV Pole Grip', position: [0.02, 1.12, 0.02], rotationEuler: [0, 0, 0] },
    ],
    partSockets: [
      {
        id: 'med_bed_iv_mount',
        socketId: 'med_bed_iv_mount',
        role: 'plug',
        label: 'IV Stand Bedside Mount',
        protocol: 'Bedside Saline & Infusion Therapy Pair',
        position: [0, 0, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'med_hospital_bed_v1',
      },
    ],
    needsContinuousLoop: dripActive,
    update: (_dt, elapsed) => {
      if (!dripActive) return;
      for (const drop of droplets) {
        const { topY, botY, phase } = drop.userData as { topY: number; botY: number; phase: number };
        const t = (elapsed * 0.9 + phase) % 1;
        drop.position.y = THREE.MathUtils.lerp(topY, botY, t * t);
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
