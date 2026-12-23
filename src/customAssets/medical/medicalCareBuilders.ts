import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe } from '../../types/recipe';
import {
  buildBishopTube,
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createClinicalLabelTexture,
  createHandXrayTexture,
  createMedicalMaterials,
  createSnellenChartTexture,
  groundMedicalGroup,
} from './medicalShared';

/**
 * 7. FIRST AID KIT & BANDAGES (med_first_aid_bandages_v1)
 * Archetype 0: First Aid Kit Closed — Kuraplan #1 (Med First Aid Kit Closed)
 * Archetype 1: First Aid Kit Open (Tray + Gauze + Antiseptic + Shears) — Kuraplan #5 (Med First Aid Kit Open)
 * Archetype 2: Sterile Rolled Gauze Bandage & Clip — Kuraplan #4 (Med Bandage Roll)
 * Archetype 3: Adhesive Plaster Band-Aid — Kuraplan #2 (Med Plaster Bandaid)
 */
export function buildFirstAidBandagesAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 3));
  const lidOpen = THREE.MathUtils.clamp(g.lidOpen ?? (archetype === 1 ? 1 : 0), 0, 1);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const mats = createMedicalMaterials(
    recipe.materialParams.baseColor || '#f8fafc',
    recipe.materialParams.accentColor || '#dc2626',
    disposables,
  );

  const root = new THREE.Group();
  root.name = 'med_first_aid_bandages_root';

  if (archetype === 0 || archetype === 1) {
    // === ARCHETYPE 0 & 1: FIRST AID KIT CLOSED / OPEN (Kuraplan #1 & #5) ===
    const kitW = 0.28;
    const kitH = 0.11;
    const kitD = 0.21;

    // Lower molded ABS case shell with hollow recessed interior walls
    const bottomFloor = new THREE.Mesh(
      track(createChamferedBoxGeometry(kitW, 0.016, kitD, 0.006, 2)),
      mats.whiteAbs,
    );
    bottomFloor.position.set(0, 0.008, 0);
    bottomFloor.castShadow = true;
    bottomFloor.receiveShadow = true;
    root.add(bottomFloor);

    const wallH = kitH * 0.56;
    const wallT = 0.012;
    const frontWall = new THREE.Mesh(
      track(createChamferedBoxGeometry(kitW, wallH, wallT, 0.004, 1)),
      mats.whiteAbs,
    );
    frontWall.position.set(0, wallH * 0.5 + 0.008, kitD * 0.5 - wallT * 0.5);
    frontWall.castShadow = true;
    root.add(frontWall);
    const backWall = new THREE.Mesh(
      track(createChamferedBoxGeometry(kitW, wallH, wallT, 0.004, 1)),
      mats.whiteAbs,
    );
    backWall.position.set(0, wallH * 0.5 + 0.008, -kitD * 0.5 + wallT * 0.5);
    root.add(backWall);
    for (const sx of [-1, 1]) {
      const sideW = new THREE.Mesh(
        track(createChamferedBoxGeometry(wallT, wallH, kitD - wallT * 1.4, 0.004, 1)),
        mats.whiteAbs,
      );
      sideW.position.set(sx * (kitW * 0.5 - wallT * 0.5), wallH * 0.5 + 0.008, 0);
      sideW.castShadow = true;
      root.add(sideW);

      // Dual front red snap latches
      const latch = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.036, 0.036, 0.016, 0.004, 1)),
        mats.redCross,
      );
      latch.position.set(sx * 0.088, wallH + 0.006, kitD * 0.5 + 0.004);
      root.add(latch);
    }

    // Ergonomic molded red carrying handle on front face
    const handlePts = [
      new THREE.Vector3(-0.056, 0.048, kitD * 0.5),
      new THREE.Vector3(-0.048, 0.048, kitD * 0.5 + 0.036),
      new THREE.Vector3(0.048, 0.048, kitD * 0.5 + 0.036),
      new THREE.Vector3(0.056, 0.048, kitD * 0.5),
    ];
    root.add(new THREE.Mesh(track(buildBishopTube(handlePts, 0.009, 18, 10, true)), mats.redCross));

    // Organized Medical Interior Contents (visible when open!)
    const divider1 = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.008, wallH * 0.72, kitD - 0.028, 0.002, 1)),
      mats.redCross,
    );
    divider1.position.set(-0.02, wallH * 0.42, 0);
    root.add(divider1);
    const divider2 = new THREE.Mesh(
      track(createChamferedBoxGeometry(kitW * 0.48, wallH * 0.72, 0.008, 0.002, 1)),
      mats.redCross,
    );
    divider2.position.set(0.055, wallH * 0.42, 0);
    root.add(divider2);

    // Sterile gauze pads stack
    const gauzePack = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.085, 0.032, 0.085, 0.006, 1)),
      mats.mattressFabric,
    );
    gauzePack.position.set(-0.075, 0.032, -0.035);
    root.add(gauzePack);
    // Mini rolled gauze bandage inside kit
    const miniRoll = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.022, 0.022, 0.052, 18, 0.004)).rotateZ(Math.PI * 0.5),
      mats.whiteAbs,
    );
    miniRoll.position.set(-0.075, 0.036, 0.046);
    root.add(miniRoll);
    // Antiseptic amber bottle inside kit
    const antiBottle = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.018, 0.018, 0.068, 16, 0.004)).rotateZ(Math.PI * 0.5),
      mats.amberGlass,
    );
    antiBottle.position.set(0.058, 0.034, -0.045);
    root.add(antiBottle);
    // Tan Band-Aid strips neatly tucked in right-front bay
    for (let i = 0; i < 3; i++) {
      const strip = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.072, 0.005, 0.022, 0.002, 1)),
        mats.tanBandage,
      );
      strip.position.set(0.058, 0.022 + i * 0.007, 0.045);
      strip.rotation.y = (i - 1) * 0.08;
      root.add(strip);
    }

    // Hinged Clamshell Top Lid + Bold Raised Red Cross Emblem
    const lidPivot = new THREE.Group();
    lidPivot.name = 'first_aid_hinged_lid';
    lidPivot.position.set(0, wallH + 0.008, -kitD * 0.5 + 0.006);

    const lidH = kitH * 0.44;
    const lidShell = new THREE.Mesh(
      track(createChamferedBoxGeometry(kitW, lidH, kitD, 0.01, 2)),
      mats.whiteAbs,
    );
    lidShell.position.set(0, lidH * 0.5, kitD * 0.5 - 0.006);
    lidShell.castShadow = true;
    lidShell.receiveShadow = true;
    lidPivot.add(lidShell);

    // Raised Red Cross Emblem on top of lid
    const crossV = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.034, 0.008, 0.1, 0.002, 1)),
      mats.redCross,
    );
    crossV.position.set(0, lidH + 0.003, kitD * 0.5 - 0.006);
    lidPivot.add(crossV);
    const crossH = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.1, 0.008, 0.034, 0.002, 1)),
      mats.redCross,
    );
    crossH.position.set(0, lidH + 0.003, kitD * 0.5 - 0.006);
    lidPivot.add(crossH);

    // Apply open angle (closed = 0 rad, open = -1.85 rad ≈ 106°)
    const targetOpenRad = -lidOpen * 1.85;
    lidPivot.rotation.x = targetOpenRad;
    root.add(lidPivot);

    groundMedicalGroup(root);
    return {
      root,
      vrmAnchors: [
        { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'First Aid Carry Handle', position: [0, 0.048, kitD * 0.5 + 0.036], rotationEuler: [0, 0, 0] },
      ],
      partSockets: [
        {
          id: 'med_syringe_vial_tray',
          socketId: 'med_syringe_vial_tray',
          role: 'receptacle',
          label: 'Immunization & Dressing Bay',
          protocol: 'Clinical Immunization & Injection Dressing',
          position: [0.058, 0.04, 0],
          axis: [0, 1, 0],
          rotationEuler: [-Math.PI / 2, 0, 0],
          connectsToId: 'med_syringe_vial_v1',
        },
        {
          id: 'med_pharmacy_ppe_base',
          socketId: 'med_pharmacy_ppe_base',
          role: 'receptacle',
          label: 'Sterile Supply & PPE Pairing',
          protocol: 'Sterile Wound Care & Infection Control',
          position: [-0.075, 0.04, 0],
          axis: [0, 1, 0],
          rotationEuler: [-Math.PI / 2, 0, 0],
          connectsToId: 'med_pharmacy_ppe_v1',
        },
      ],
      needsContinuousLoop: archetype === 1,
      update: (_dt, elapsed) => {
        if (archetype === 1) {
          lidPivot.rotation.x = targetOpenRad + Math.sin(elapsed * 1.2) * 0.05;
        }
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  if (archetype === 2) {
    // === ARCHETYPE 2: STERILE BANDAGE ROLL (Kuraplan #4) ===
    const rollR = 0.044;
    const rollW = 0.082;
    const coreR = 0.016;

    // Outer sterile woven gauze cylinder with concentric layer rings
    const rollMesh = new THREE.Mesh(
      track(createChamferedCylinderGeometry(rollR, rollR, rollW, 28, 0.005)).rotateX(Math.PI * 0.5),
      mats.mattressFabric,
    );
    rollMesh.position.set(-0.025, rollR, 0);
    rollMesh.castShadow = true;
    rollMesh.receiveShadow = true;
    root.add(rollMesh);

    // Hollow cardboard inner tube core visible at both ends
    const coreMesh = new THREE.Mesh(
      track(new THREE.CylinderGeometry(coreR, coreR, rollW + 0.003, 18)).rotateX(Math.PI * 0.5),
      mats.birchWood,
    );
    coreMesh.position.set(-0.025, rollR, 0);
    root.add(coreMesh);
    const coreHole = new THREE.Mesh(
      track(new THREE.CylinderGeometry(coreR * 0.78, coreR * 0.78, rollW + 0.005, 16)).rotateX(Math.PI * 0.5),
      mats.darkRubber,
    );
    coreHole.position.set(-0.025, rollR, 0);
    root.add(coreHole);

    // Unfurling bandage tail draping smoothly onto tabletop
    const tailShape = new THREE.Shape();
    tailShape.moveTo(-0.025, 0.002);
    tailShape.quadraticCurveTo(0.035, 0.004, 0.075, 0.012);
    tailShape.quadraticCurveTo(0.115, 0.018, 0.145, 0.004);
    tailShape.lineTo(0.145, 0);
    tailShape.quadraticCurveTo(0.115, 0.013, 0.075, 0.007);
    tailShape.quadraticCurveTo(0.035, 0, -0.025, 0);
    tailShape.closePath();
    const tailGeo = track(
      new THREE.ExtrudeGeometry(tailShape, { depth: rollW - 0.006, bevelEnabled: false }),
    );
    tailGeo.translate(0, 0, -(rollW - 0.006) * 0.5);
    const tailMesh = new THREE.Mesh(tailGeo, mats.mattressFabric);
    tailMesh.castShadow = true;
    tailMesh.receiveShadow = true;
    root.add(tailMesh);

    // Metallic aluminum bandage fastening clip resting on the unfurled strip
    const clip = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.026, 0.004, 0.018, 0.001, 1)),
      mats.chrome,
    );
    clip.position.set(0.072, 0.014, 0);
    root.add(clip);

    groundMedicalGroup(root);
    return {
      root,
      vrmAnchors: [
        { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Bandage Roll Core', position: [-0.025, rollR, 0], rotationEuler: [0, 0, 0] },
      ],
      partSockets: [
        {
          id: 'med_pharmacy_ppe_base',
          socketId: 'med_pharmacy_ppe_base',
          role: 'receptacle',
          label: 'Sterile Bandage Roll Base',
          protocol: 'Sterile Wound Care & Infection Control',
          position: [0, 0, 0],
          axis: [0, 1, 0],
          rotationEuler: [-Math.PI / 2, 0, 0],
          connectsToId: 'med_pharmacy_ppe_v1',
        },
      ],
      needsContinuousLoop: false,
      update: () => {},
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  // === ARCHETYPE 3: ADHESIVE PLASTER BAND-AID (Kuraplan #2) ===
  const buildPlasterStrip = (): THREE.Group => {
    const strip = new THREE.Group();
    const len = 0.092;
    const w = 0.026;
    const r = w * 0.5;
    const straight = len - w;
    const s = new THREE.Shape();
    s.absarc(-straight * 0.5, 0, r, Math.PI * 0.5, Math.PI * 1.5, false);
    s.absarc(straight * 0.5, 0, r, -Math.PI * 0.5, Math.PI * 0.5, false);
    s.closePath();

    const stripGeo = track(
      new THREE.ExtrudeGeometry(s, {
        depth: 0.0022,
        bevelEnabled: true,
        bevelThickness: 0.0007,
        bevelSize: 0.0007,
        bevelSegments: 2,
      }),
    );
    stripGeo.rotateX(-Math.PI * 0.5);
    const backing = new THREE.Mesh(stripGeo, mats.tanBandage);
    backing.castShadow = true;
    backing.receiveShadow = true;
    strip.add(backing);

    // Central sterile white quilted absorbent gauze pad
    const pad = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.028, 0.0032, 0.019, 0.001, 1)),
      mats.whiteAbs,
    );
    pad.position.set(0, 0.0026, 0);
    strip.add(pad);

    // Subtle breathable ventilation micro-perforations on left & right wings
    const dotGeo = track(new THREE.CylinderGeometry(0.001, 0.001, 0.0034, 8));
    for (const sx of [-1, 1]) {
      for (let ix = 0; ix < 3; ix++) {
        for (let iz = -1; iz <= 1; iz++) {
          const dot = new THREE.Mesh(dotGeo, mats.birchWood);
          dot.position.set(sx * (0.022 + ix * 0.007), 0.0014, iz * 0.006);
          strip.add(dot);
        }
      }
    }
    return strip;
  };

  // Crisp sterile adhesive bandage carton + classic crossed pair of Band-Aid strips!
  const carton = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.118, 0.036, 0.072, 0.004, 2)),
    mats.whiteAbs,
  );
  carton.position.set(0, 0.018, -0.042);
  carton.castShadow = true;
  carton.receiveShadow = true;
  root.add(carton);
  const cartonStripe = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.12, 0.012, 0.074, 0.002, 1)),
    mats.redCross,
  );
  cartonStripe.position.set(0, 0.024, -0.042);
  root.add(cartonStripe);

  const stripA = buildPlasterStrip();
  stripA.position.set(0, 0.002, 0.035);
  stripA.rotation.y = 0.58;
  root.add(stripA);

  const stripB = buildPlasterStrip();
  stripB.position.set(0, 0.0065, 0.035);
  stripB.rotation.y = -0.58;
  root.add(stripB);

  groundMedicalGroup(root);
  return {
    root,
    vrmAnchors: [
      { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Adhesive Plaster Strip', position: [0, 0.008, 0], rotationEuler: [0, 0, 0] },
    ],
    partSockets: [
      {
        id: 'med_syringe_vial_tray',
        socketId: 'med_syringe_vial_tray',
        role: 'receptacle',
        label: 'Post-Injection Dressing Strip',
        protocol: 'Clinical Immunization & Injection Dressing',
        position: [0, 0, 0],
        axis: [0, 1, 0],
        rotationEuler: [-Math.PI / 2, 0, 0],
        connectsToId: 'med_syringe_vial_v1',
      },
    ],
    needsContinuousLoop: false,
    update: () => {},
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 8. SYRINGE & VACCINE VIAL (med_syringe_vial_v1)
 * Archetype 0: Paired Syringe & Vaccine Vial Clinical Set
 * Archetype 1: Hero 10mL Hypodermic Syringe — Kuraplan #8 (Med Syringe)
 * Archetype 2: Hero Multi-Dose Vaccine Vial — Kuraplan #16 (Med Vaccine Vial)
 */
export function buildSyringeVialAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const dosePct = THREE.MathUtils.clamp(g.dosePct ?? 0.65, 0.1, 0.95);
  const animatePlunger = (g.animatePlunger ?? 1) >= 0.5;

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
  root.name = 'med_syringe_vial_root';

  let plungerGroup: THREE.Group | null = null;
  let fluidMesh: THREE.Mesh | null = null;

  const addSyringe = (offsetX: number, tiltZ: number) => {
    const syr = new THREE.Group();
    syr.name = 'hypodermic_syringe';

    // Crystal-clear graduated barrel (length 0.088m)
    const barrelLen = 0.088;
    const barrel = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0092, 0.0092, barrelLen, 22, 0.0018)),
      mats.clearGlass,
    );
    barrel.position.set(0, barrelLen * 0.5, 0);
    barrel.castShadow = true;
    syr.add(barrel);

    // Graduated volume markings along barrel
    for (let i = 1; i <= 9; i++) {
      const tick = new THREE.Mesh(
        track(new THREE.BoxGeometry(i % 2 === 0 ? 0.007 : 0.004, 0.0009, 0.001)),
        mats.darkRubber,
      );
      tick.position.set(0, i * 0.0085, 0.0094);
      syr.add(tick);
    }

    // Oval finger flange at bottom of barrel
    const flange = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.032, 0.0036, 0.02, 0.0012, 1)),
      mats.whiteAbs,
    );
    flange.position.set(0, 0.002, 0);
    syr.add(flange);

    // Translucent azure vaccine fluid inside upper half of barrel
    fluidMesh = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0078, 0.0078, barrelLen * 0.84, 18)),
      mats.salineLiquid,
    );
    fluidMesh.position.set(0, barrelLen - (barrelLen * 0.84 * dosePct) * 0.5 - 0.003, 0);
    fluidMesh.scale.y = dosePct;
    syr.add(fluidMesh);

    // Reciprocating plunger rod + dual-ring rubber piston + thumb rest
    plungerGroup = new THREE.Group();
    const stopperY = barrelLen - barrelLen * 0.84 * dosePct - 0.005;
    const stopper = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0082, 0.0082, 0.011, 18, 0.002)),
      mats.darkRubber,
    );
    stopper.position.y = 0;
    plungerGroup.add(stopper);
    const stemA = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.008, 0.088, 0.0026, 0.0006, 1)),
      mats.accentMedical,
    );
    stemA.position.y = -0.044;
    plungerGroup.add(stemA);
    const stemB = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.0026, 0.088, 0.008, 0.0006, 1)),
      mats.accentMedical,
    );
    stemB.position.y = -0.044;
    plungerGroup.add(stemB);
    const thumbPad = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.011, 0.011, 0.004, 18, 0.0014)),
      mats.accentMedical,
    );
    thumbPad.position.y = -0.089;
    plungerGroup.add(thumbPad);
    plungerGroup.position.y = stopperY;
    syr.add(plungerGroup);

    // Luer-lock tapered hub + color-coded needle collar + gleaming beveled stainless needle
    const luer = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0045, 0.0068, 0.012, 16, 0.0012)),
      mats.whiteAbs,
    );
    luer.position.set(0, barrelLen + 0.006, 0);
    syr.add(luer);
    const needleHub = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0038, 0.0052, 0.014, 16, 0.0012)),
      mats.accentMedical,
    );
    needleHub.position.set(0, barrelLen + 0.018, 0);
    syr.add(needleHub);
    const needle = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.00055, 0.0008, 0.044, 10)),
      mats.chrome,
    );
    needle.position.set(0, barrelLen + 0.046, 0);
    syr.add(needle);

    syr.position.set(offsetX, 0.095, 0);
    syr.rotation.z = tiltZ;
    root.add(syr);
  };

  const addVaccineVial = (offsetX: number) => {
    const vial = new THREE.Group();
    vial.name = 'vaccine_glass_vial';

    // Borosilicate glass vial body + tapered neck shoulder
    const body = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.018, 0.018, 0.052, 24, 0.0035)),
      mats.clearGlass,
    );
    body.position.set(0, 0.026, 0);
    body.castShadow = true;
    vial.add(body);

    const neck = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.011, 0.014, 0.012, 20, 0.002)),
      mats.clearGlass,
    );
    neck.position.set(0, 0.056, 0);
    vial.add(neck);

    // Translucent vaccine liquid meniscus inside vial
    const liquid = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0155, 0.0155, 0.032, 20)),
      mats.salineLiquid,
    );
    liquid.position.set(0, 0.019, 0);
    vial.add(liquid);

    // Wrap-around clinical dose label
    const vTex = createClinicalLabelTexture('VACCINE 0.5 mL', 'MULTI-DOSE · IM/SC', '#0ea5e9', disposables);
    const vLblMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: vTex ?? undefined,
      roughness: 0.42,
    });
    disposables.push(vLblMat);
    const labelWrap = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0184, 0.0184, 0.03, 24, 1, true)),
      vLblMat,
    );
    labelWrap.position.set(0, 0.027, 0);
    vial.add(labelWrap);

    // Crimped brushed-aluminum seal + teal flip-off cap
    const crimp = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0125, 0.0125, 0.009, 20, 0.0016)),
      mats.chrome,
    );
    crimp.position.set(0, 0.064, 0);
    vial.add(crimp);
    const flipCap = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0132, 0.0132, 0.005, 20, 0.0015)),
      mats.accentMedical,
    );
    flipCap.position.set(0, 0.071, 0);
    vial.add(flipCap);

    vial.position.set(offsetX, 0, 0);
    root.add(vial);
  };

  if (archetype === 0) {
    // Paired clinical tray with both Syringe & Vaccine Vial
    const tray = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.22, 0.01, 0.11, 0.004, 1)),
      mats.whiteAbs,
    );
    tray.position.set(0, 0.005, 0);
    tray.receiveShadow = true;
    root.add(tray);
    addSyringe(-0.025, -Math.PI * 0.46);
    addVaccineVial(0.068);
  } else if (archetype === 1) {
    addSyringe(0, -Math.PI * 0.44);
  } else {
    // Multi-dose cold-chain clinical tray holding 3 borosilicate vaccine vials
    const vialTray = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.145, 0.014, 0.068, 0.004, 2)),
      mats.whiteAbs,
    );
    vialTray.position.set(0, 0.007, 0);
    vialTray.castShadow = true;
    vialTray.receiveShadow = true;
    root.add(vialTray);
    addVaccineVial(-0.046);
    addVaccineVial(0);
    addVaccineVial(0.046);
  }

  groundMedicalGroup(root);
  return {
    root,
    vrmAnchors: [
      { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Syringe Barrel Grip', position: [0, 0.05, 0], rotationEuler: [0, 0, 0] },
    ],
    partSockets: [
      {
        id: 'med_syringe_vial_tray',
        socketId: 'med_syringe_vial_tray',
        role: 'plug',
        label: 'Immunization Kit Base',
        protocol: 'Clinical Immunization & Injection Dressing',
        position: [0, 0, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'med_first_aid_bandages_v1',
      },
    ],
    needsContinuousLoop: animatePlunger && Boolean(plungerGroup),
    update: (_dt, elapsed) => {
      if (!animatePlunger || !plungerGroup || !fluidMesh) return;
      const frac = 0.25 + (Math.sin(elapsed * 1.6) * 0.5 + 0.5) * 0.65;
      const barrelLen = 0.088;
      fluidMesh.scale.y = frac;
      fluidMesh.position.y = barrelLen - (barrelLen * 0.84 * frac) * 0.5 - 0.003;
      plungerGroup.position.y = barrelLen - barrelLen * 0.84 * frac - 0.005;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 9. PHARMACY & SURGICAL PPE (med_pharmacy_ppe_v1)
 * Archetype 0: Amber Pharmacy Pill Bottle + Capsules — Kuraplan #6 (Med Pill Bottle)
 * Archetype 1: Hero Two-Tone Gelatin Capsules — Kuraplan #11 (Med Capsule)
 * Archetype 2: 3-Ply Pleated Surgical Face Mask — Kuraplan #7 (Med Surgical Mask)
 * Archetype 3: Anatomical Nitrile Surgical Gloves Pair — Kuraplan #15 (Med Surgical Gloves)
 */
export function buildPharmacyPpeAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 3));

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
  root.name = 'med_pharmacy_ppe_root';

  const makeCapsuleMesh = (radius: number, halfLen: number, capMat: THREE.Material): THREE.Group => {
    const cap = new THREE.Group();
    const topGeo = track(new THREE.CapsuleGeometry(radius * 1.04, halfLen, 10, 18));
    const topHalf = new THREE.Mesh(topGeo, capMat);
    topHalf.position.y = halfLen * 0.45;
    topHalf.castShadow = true;
    cap.add(topHalf);
    const botGeo = track(new THREE.CapsuleGeometry(radius * 0.96, halfLen, 10, 18));
    const botHalf = new THREE.Mesh(botGeo, mats.whiteAbs);
    botHalf.position.y = -halfLen * 0.45;
    botHalf.castShadow = true;
    cap.add(botHalf);
    return cap;
  };

  if (archetype === 0) {
    // === ARCHETYPE 0: AMBER PRESCRIPTION PILL BOTTLE (Kuraplan #6) ===
    const bottle = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.026, 0.025, 0.088, 26, 0.004)),
      mats.amberGlass,
    );
    bottle.position.set(0, 0.044, 0);
    bottle.castShadow = true;
    root.add(bottle);

    // Fluted white child-resistant push-and-turn safety cap
    const cap = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.029, 0.029, 0.02, 24, 0.0035)),
      mats.whiteAbs,
    );
    cap.position.set(0, 0.095, 0);
    cap.castShadow = true;
    root.add(cap);

    // Crisp wrap-around pharmacy Rx label canvas
    const rxTex = createClinicalLabelTexture('AMOXICILLIN 500mg', 'TAKE 1 CAPSULE Q8H · #30', '#dc2626', disposables);
    const rxMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: rxTex ?? undefined,
      roughness: 0.45,
    });
    disposables.push(rxMat);
    const label = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0265, 0.0265, 0.056, 24, 1, true)),
      rxMat,
    );
    label.position.set(0, 0.045, 0);
    root.add(label);

    // Capsules visible inside bottom of amber bottle + 2 capsules resting beside bottle
    for (let i = 0; i < 4; i++) {
      const cIn = makeCapsuleMesh(0.0046, 0.008, i % 2 === 0 ? mats.redCross : mats.accentMedical);
      cIn.position.set(Math.cos(i * 1.6) * 0.009, 0.012 + (i % 2) * 0.007, Math.sin(i * 1.6) * 0.009);
      cIn.rotation.set(0.9, i * 1.1, 0.6);
      root.add(cIn);
    }
    const cOut1 = makeCapsuleMesh(0.0055, 0.01, mats.redCross);
    cOut1.position.set(0.046, 0.006, 0.014);
    cOut1.rotation.set(Math.PI * 0.5, 0, 0.45);
    root.add(cOut1);
    const cOut2 = makeCapsuleMesh(0.0055, 0.01, mats.accentMedical);
    cOut2.position.set(0.042, 0.006, -0.014);
    cOut2.rotation.set(Math.PI * 0.5, 0, -0.58);
    root.add(cOut2);

    groundMedicalGroup(root);
  } else if (archetype === 1) {
    // === ARCHETYPE 1: HERO MEDICINE CAPSULES & FOIL BLISTER PACK (Kuraplan #11) ===
    // Metallic pharmacy blister foil strip with embossed dome pockets
    const blisterCard = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.118, 0.003, 0.062, 0.001, 1)),
      mats.chrome,
    );
    blisterCard.position.set(-0.008, 0.0015, -0.024);
    blisterCard.rotation.y = -0.14;
    blisterCard.receiveShadow = true;
    root.add(blisterCard);
    for (let ix = -1; ix <= 1; ix++) {
      for (const iz of [-0.014, 0.014]) {
        const dome = new THREE.Mesh(
          track(new THREE.CapsuleGeometry(0.0075, 0.011, 8, 12)).rotateZ(Math.PI * 0.5),
          mats.clearGlass,
        );
        dome.position.set(-0.008 + ix * 0.032, 0.008, -0.024 + iz);
        dome.rotation.y = -0.14;
        root.add(dome);
      }
    }

    const c1 = makeCapsuleMesh(0.014, 0.025, mats.redCross);
    c1.position.set(-0.026, 0.015, 0.034);
    c1.rotation.set(Math.PI * 0.5, 0, 0.55);
    root.add(c1);

    const c2 = makeCapsuleMesh(0.014, 0.025, mats.accentMedical);
    c2.position.set(0.028, 0.022, 0.022);
    c2.rotation.set(0.55, 0.4, -0.65);
    root.add(c2);

    // Classic scored white round compressed tablet beside capsules
    const tablet = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.014, 0.014, 0.007, 24, 0.0022)),
      mats.whiteAbs,
    );
    tablet.position.set(0.004, 0.004, 0.044);
    tablet.castShadow = true;
    root.add(tablet);

    groundMedicalGroup(root);
  } else if (archetype === 2) {
    // === ARCHETYPE 2: 3-PLY PLEATED SURGICAL MASK (Kuraplan #7) ===
    const maskGroup = new THREE.Group();
    const maskW = 0.175;
    const maskH = 0.095;

    // Sculpted gently curved 3-ply body with 3 horizontal pleats
    const pleatYs = [-0.028, 0, 0.028];
    for (let i = 0; i < pleatYs.length; i++) {
      const strip = new THREE.Mesh(
        track(createChamferedBoxGeometry(maskW, 0.032, 0.0045, 0.0018, 1)),
        mats.nitrileBlue,
      );
      strip.position.set(0, pleatYs[i], i === 1 ? 0.004 : 0.001);
      strip.rotation.x = i === 0 ? 0.16 : i === 2 ? -0.16 : 0;
      strip.castShadow = true;
      strip.receiveShadow = true;
      maskGroup.add(strip);
    }

    // Welded white perimeter binding + moldable aluminum nose-bridge wire
    const topBind = new THREE.Mesh(
      track(createChamferedBoxGeometry(maskW + 0.004, 0.008, 0.006, 0.002, 1)),
      mats.whiteAbs,
    );
    topBind.position.set(0, maskH * 0.46, 0.002);
    maskGroup.add(topBind);
    const botBind = new THREE.Mesh(
      track(createChamferedBoxGeometry(maskW + 0.004, 0.008, 0.006, 0.002, 1)),
      mats.whiteAbs,
    );
    botBind.position.set(0, -maskH * 0.46, 0.002);
    maskGroup.add(botBind);
    const noseWire = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.075, 0.0045, 0.007, 0.001, 1)),
      mats.chrome,
    );
    noseWire.position.set(0, maskH * 0.44, 0.004);
    maskGroup.add(noseWire);

    for (const sx of [-1, 1]) {
      const sideBind = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.008, maskH, 0.006, 0.002, 1)),
        mats.whiteAbs,
      );
      sideBind.position.set(sx * maskW * 0.5, 0, 0.002);
      maskGroup.add(sideBind);

      // Smooth twist-free white elastic ear loop
      const loopPts = [
        new THREE.Vector3(sx * maskW * 0.49, maskH * 0.4, 0),
        new THREE.Vector3(sx * (maskW * 0.5 + 0.048), maskH * 0.25, -0.015),
        new THREE.Vector3(sx * (maskW * 0.5 + 0.056), 0, -0.022),
        new THREE.Vector3(sx * (maskW * 0.5 + 0.048), -maskH * 0.25, -0.015),
        new THREE.Vector3(sx * maskW * 0.49, -maskH * 0.4, 0),
      ];
      const loop = new THREE.Mesh(track(buildBishopTube(loopPts, 0.0022, 20, 8, true)), mats.whiteAbs);
      loop.castShadow = true;
      maskGroup.add(loop);
    }

    // Rest mask neatly inclined for crisp studio visibility
    maskGroup.rotation.x = -Math.PI * 0.42;
    maskGroup.position.set(0, 0.032, 0);
    root.add(maskGroup);
    groundMedicalGroup(root);
  } else {
    // === ARCHETYPE 3: ANATOMICAL NITRILE SURGICAL GLOVES PAIR (Kuraplan #15) ===
    const buildGlove = (mirror: -1 | 1): THREE.Group => {
      const glove = new THREE.Group();
      // Rolled beaded wrist cuff
      const cuff = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.082, 0.014, 0.072, 0.005, 2)),
        mats.nitrileBlue,
      );
      cuff.position.set(0, 0.008, -0.078);
      cuff.castShadow = true;
      glove.add(cuff);
      const cuffBead = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.086, 0.016, 0.008, 0.004, 1)),
        mats.nitrileBlue,
      );
      cuffBead.position.set(0, 0.008, -0.114);
      glove.add(cuffBead);

      // Contoured palm
      const palm = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.086, 0.018, 0.088, 0.008, 2)),
        mats.nitrileBlue,
      );
      palm.position.set(0, 0.01, -0.006);
      palm.castShadow = true;
      glove.add(palm);

      // 4 Articulated tapered fingers (index, middle, ring, pinky)
      const fingerSpecs: Array<{ x: number; len: number; r: number }> = [
        { x: -0.031, len: 0.072, r: 0.0082 },
        { x: -0.01, len: 0.082, r: 0.0085 },
        { x: 0.012, len: 0.075, r: 0.0082 },
        { x: 0.032, len: 0.058, r: 0.0072 },
      ];
      for (const f of fingerSpecs) {
        const fg = new THREE.Mesh(
          track(new THREE.CapsuleGeometry(f.r, f.len - f.r * 2, 8, 14)).rotateX(Math.PI * 0.5),
          mats.nitrileBlue,
        );
        fg.position.set(mirror * f.x, 0.01, 0.036 + f.len * 0.5);
        fg.castShadow = true;
        glove.add(fg);
      }

      // Opposable thumb angled outward
      const thumb = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.009, 0.044, 8, 14)).rotateX(Math.PI * 0.5),
        mats.nitrileBlue,
      );
      thumb.position.set(mirror * -0.058, 0.01, 0.006);
      thumb.rotation.y = mirror * -0.62;
      thumb.castShadow = true;
      glove.add(thumb);

      return glove;
    };

    const leftG = buildGlove(1);
    leftG.position.set(-0.072, 0, 0);
    leftG.rotation.y = 0.08;
    root.add(leftG);

    const rightG = buildGlove(-1);
    rightG.position.set(0.072, 0, 0);
    rightG.rotation.y = -0.08;
    root.add(rightG);

    groundMedicalGroup(root);
  }

  return {
    root,
    vrmAnchors: [
      { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Pharmacy / PPE Pick Target', position: [0, 0.03, 0], rotationEuler: [0, 0, 0] },
    ],
    partSockets: [
      {
        id: 'med_pharmacy_ppe_base',
        socketId: 'med_pharmacy_ppe_base',
        role: 'plug',
        label: 'Clinical Supply Tray Base',
        protocol: 'Sterile Wound Care & Infection Control',
        position: [0, 0, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'med_first_aid_bandages_v1',
      },
    ],
    needsContinuousLoop: false,
    update: () => {},
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 10. CLINICAL DISPLAYS: HAND X-RAY LIGHTBOX & SNELLEN EYE CHART (med_clinical_displays_v1)
 * Archetype 0: Illuminated Hand X-Ray Radiograph Lightbox — Kuraplan #17 (Med Xray Hand)
 * Archetype 1: Clinical Snellen Visual Acuity Eye Chart — Kuraplan #13 (Med Eye Chart Snellen)
 * Archetype 2: Dual Exam-Room Diagnostic Wall (Hand X-Ray + Snellen Eye Chart)
 */
export function buildClinicalDisplaysAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const backlightOn = (g.backlightOn ?? 1) >= 0.5;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const mats = createMedicalMaterials(
    recipe.materialParams.baseColor || '#e2e8f0',
    recipe.materialParams.accentColor || '#0ea5e9',
    disposables,
  );

  const root = new THREE.Group();
  root.name = 'med_clinical_displays_root';

  const xrayTex = createHandXrayTexture(disposables);
  const xrayMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: xrayTex ?? undefined,
    emissive: backlightOn ? '#bae6fd' : '#000000',
    emissiveMap: xrayTex ?? undefined,
    emissiveIntensity: backlightOn ? 1.15 : 0,
    roughness: 0.22,
  });
  disposables.push(xrayMat);

  const snellenTex = createSnellenChartTexture(disposables);
  const snellenMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: snellenTex ?? undefined,
    emissive: backlightOn ? '#f8fafc' : '#000000',
    emissiveMap: snellenTex ?? undefined,
    emissiveIntensity: backlightOn ? 0.22 : 0,
    roughness: 0.35,
  });
  disposables.push(snellenMat);

  const buildLightboxPanel = (
    offsetX: number,
    panelW: number,
    panelH: number,
    faceMat: THREE.Material,
    isXray: boolean,
  ) => {
    const unit = new THREE.Group();
    const depth = 0.068;

    // Brushed aluminum / clinical white lightbox housing
    const cabinet = new THREE.Mesh(
      track(createChamferedBoxGeometry(panelW, panelH, depth, 0.012, 2)),
      isXray ? mats.chrome : mats.whiteAbs,
    );
    cabinet.position.set(0, panelH * 0.5 + 0.055, 0);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    unit.add(cabinet);

    // Recessed matte bezel border + illuminated clinical face
    const screen = new THREE.Mesh(track(new THREE.PlaneGeometry(panelW - 0.052, panelH - 0.068)), faceMat);
    screen.position.set(0, panelH * 0.5 + 0.055, depth * 0.5 + 0.002);
    unit.add(screen);

    // Spring-steel top film clips for radiograph lightbox
    if (isXray) {
      for (const sx of [-1, 1]) {
        const clip = new THREE.Mesh(
          track(createChamferedBoxGeometry(0.036, 0.022, 0.014, 0.003, 1)),
          mats.darkRubber,
        );
        clip.position.set(sx * panelW * 0.28, panelH + 0.032, depth * 0.5 + 0.005);
        unit.add(clip);
      }
      // Illuminated rocker switch on bottom frame rail
      const sw = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.022, 0.016, 0.012, 0.002, 1)),
        mats.redCross,
      );
      sw.position.set(panelW * 0.38, 0.076, depth * 0.5 + 0.004);
      unit.add(sw);
    }

    // Stable clinical desk/easel feet so it stands grounded cleanly on y = 0
    for (const sx of [-1, 1]) {
      const foot = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.042, 0.056, 0.22, 0.008, 1)),
        mats.darkRubber,
      );
      foot.position.set(sx * (panelW * 0.34), 0.028, -0.02);
      foot.castShadow = true;
      unit.add(foot);
    }

    unit.position.set(offsetX, 0, 0);
    root.add(unit);
  };

  if (archetype === 0) {
    buildLightboxPanel(0, 0.44, 0.56, xrayMat, true);
  } else if (archetype === 1) {
    buildLightboxPanel(0, 0.42, 0.64, snellenMat, false);
  } else {
    buildLightboxPanel(-0.26, 0.44, 0.56, xrayMat, true);
    buildLightboxPanel(0.26, 0.42, 0.64, snellenMat, false);
  }

  groundMedicalGroup(root);
  return {
    root,
    vrmAnchors: [
      { id: 'VRM_Inspect_Target', role: 'look_target', label: 'Radiograph / Acuity Chart View', position: [0, 0.34, 0.05], rotationEuler: [0, 0, 0] },
    ],
    partSockets: [
      {
        id: 'med_display_wall_mount',
        socketId: 'med_display_wall_mount',
        role: 'plug',
        label: 'Exam Room Wall / Desk Display Base',
        protocol: 'Clinical Operatory Diagnostic Imaging Wall',
        position: [0, 0, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'med_dentist_chair_v1',
      },
    ],
    needsContinuousLoop: backlightOn,
    update: (_dt, elapsed) => {
      if (!backlightOn) return;
      xrayMat.emissiveIntensity = 1.05 + Math.sin(elapsed * 2.0) * 0.08;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
