import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe } from '../../types/recipe';
import {
  buildBishopTube,
  createBpDialTexture,
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createMedicalMaterials,
  createThermometerLcdTexture,
  groundMedicalGroup,
} from './medicalShared';

/**
 * 5. STETHOSCOPE & CLINICAL EXAM TOOLS (med_diagnostics_v1)
 * Archetype 0: Acoustic Stethoscope — Kuraplan #3 (Med Stethoscope)
 * Archetype 1: Fiber-Optic Otoscope — Kuraplan #24 (Med Otoscope)
 * Archetype 2: Taylor Neurological Reflex Hammer — Kuraplan #25 (Med Reflex Hammer)
 * Archetype 3: Sterile Birchwood Tongue Depressors — Kuraplan #23 (Med Tongue Depressor)
 */
export function buildDiagnosticsExamAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 3));
  const activeSim = (g.activeSim ?? 1) >= 0.5;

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
  root.name = 'med_diagnostics_root';

  if (archetype === 0) {
    // === ARCHETYPE 0: ACOUSTIC STETHOSCOPE (Kuraplan #3) ===
    // Dual-head machined stainless steel chestpiece (large diaphragm + pediatric bell)
    const chestGroup = new THREE.Group();
    chestGroup.position.set(0.09, 0.015, 0.085);
    const diaphragmHousing = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.025, 0.026, 0.014, 24, 0.003)),
      mats.chrome,
    );
    diaphragmHousing.castShadow = true;
    chestGroup.add(diaphragmHousing);
    // Frosted acoustic diaphragm membrane + chill-free rubber rim
    const chillRim = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.025, 0.003, 10, 28)).rotateX(Math.PI * 0.5),
      mats.darkRubber,
    );
    chillRim.position.y = -0.005;
    chestGroup.add(chillRim);
    const bellTop = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.015, 0.012, 0.011, 20, 0.0025)),
      mats.chrome,
    );
    bellTop.position.y = 0.011;
    chestGroup.add(bellTop);
    const stem = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0045, 0.0045, 0.026, 10, 0.001)).rotateZ(Math.PI * 0.5),
      mats.chrome,
    );
    stem.position.set(-0.024, 0.004, 0);
    chestGroup.add(stem);
    root.add(chestGroup);

    // Smooth coiled parallel-transport PVC acoustic main hose looping from chestpiece to Y-junction
    const mainTubePts = [
      new THREE.Vector3(0.056, 0.019, 0.085),
      new THREE.Vector3(-0.04, 0.016, 0.125),
      new THREE.Vector3(-0.125, 0.014, 0.055),
      new THREE.Vector3(-0.115, 0.015, -0.045),
      new THREE.Vector3(-0.02, 0.02, -0.035),
      new THREE.Vector3(0.0, 0.026, -0.005),
    ];
    const mainTube = new THREE.Mesh(
      track(buildBishopTube(mainTubePts, 0.0056, 36, 10, true)),
      mats.accentMedical,
    );
    mainTube.castShadow = true;
    root.add(mainTube);

    // Y-junction bifurcation yoke
    const yoke = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0085, 0.007, 0.022, 14, 0.0025)).rotateX(Math.PI * 0.5),
      mats.accentMedical,
    );
    yoke.position.set(0, 0.026, -0.008);
    root.add(yoke);

    // Binaural twin Y-arms transitioning to chrome ear-tubes + soft silicone eartips + leaf spring
    for (const sx of [-1, 1]) {
      const flexPts = [
        new THREE.Vector3(0, 0.026, -0.014),
        new THREE.Vector3(sx * 0.038, 0.03, -0.055),
        new THREE.Vector3(sx * 0.064, 0.034, -0.105),
      ];
      root.add(
        new THREE.Mesh(track(buildBishopTube(flexPts, 0.0046, 16, 10, true)), mats.accentMedical),
      );
      const chromeEarPts = [
        new THREE.Vector3(sx * 0.064, 0.034, -0.105),
        new THREE.Vector3(sx * 0.072, 0.038, -0.175),
        new THREE.Vector3(sx * 0.048, 0.04, -0.215),
        new THREE.Vector3(sx * 0.028, 0.04, -0.218),
      ];
      const earTube = new THREE.Mesh(
        track(buildBishopTube(chromeEarPts, 0.0036, 18, 10, true)),
        mats.chrome,
      );
      earTube.castShadow = true;
      root.add(earTube);

      // Soft mushroom silicone ear tip
      const earTip = new THREE.Mesh(
        track(createChamferedCylinderGeometry(0.0068, 0.0052, 0.015, 14, 0.0035)).rotateZ(Math.PI * 0.5),
        mats.darkRubber,
      );
      earTip.position.set(sx * 0.022, 0.04, -0.218);
      root.add(earTip);
    }

    // External chrome binaural U-spring
    const springPts = [
      new THREE.Vector3(-0.068, 0.035, -0.125),
      new THREE.Vector3(-0.04, 0.032, -0.095),
      new THREE.Vector3(0, 0.03, -0.088),
      new THREE.Vector3(0.04, 0.032, -0.095),
      new THREE.Vector3(0.068, 0.035, -0.125),
    ];
    root.add(new THREE.Mesh(track(buildBishopTube(springPts, 0.0022, 16, 8, true)), mats.chrome));

    groundMedicalGroup(root);
    return {
      root,
      vrmAnchors: [
        { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Stethoscope Chestpiece', position: [0.09, 0.02, 0.085], rotationEuler: [0, 0, 0] },
      ],
      partSockets: [
        {
          id: 'med_steth_chestpiece',
          socketId: 'med_steth_chestpiece',
          role: 'plug',
          label: 'Stethoscope Acoustic Diaphragm',
          protocol: 'Auscultatory Korotkoff Blood Pressure Exam',
          position: [0, 0, 0],
          axis: [0, -1, 0],
          rotationEuler: [Math.PI / 2, 0, 0],
          connectsToId: 'med_bp_thermometer_v1',
        },
      ],
      needsContinuousLoop: activeSim,
      update: (_dt, elapsed) => {
        if (!activeSim) return;
        const pulse = 1 + Math.pow(Math.max(0, Math.sin(elapsed * 3.8)), 6) * 0.04;
        chestGroup.scale.setScalar(pulse);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  if (archetype === 1) {
    // === ARCHETYPE 1: FIBER-OPTIC OTOSCOPE (Kuraplan #24) ===
    const otoscopeGroup = new THREE.Group();
    const beamMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: activeSim ? '#fde047' : '#000000',
      emissiveIntensity: activeSim ? 2.6 : 0,
      transparent: true,
      opacity: 0.72,
      roughness: 0.1,
    });
    disposables.push(beamMat);

    // Knurled chrome battery handle
    const handle = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0145, 0.015, 0.145, 22, 0.004)),
      mats.chrome,
    );
    handle.position.set(0, 0.0725, 0);
    handle.castShadow = true;
    otoscopeGroup.add(handle);

    // Knurled grip rings + rotary dimmer rheostat collar
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.0152, 0.0014, 8, 22)).rotateX(Math.PI * 0.5),
        mats.darkRubber,
      );
      ring.position.y = 0.032 + i * 0.016;
      otoscopeGroup.add(ring);
    }
    const rheostat = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0165, 0.0165, 0.018, 20, 0.003)),
      mats.accentMedical,
    );
    rheostat.position.set(0, 0.148, 0);
    otoscopeGroup.add(rheostat);

    // Angled matte-black optical head
    const headBase = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.026, 0.032, 0.038, 0.006, 2)),
      mats.darkRubber,
    );
    headBase.position.set(0, 0.172, 0.006);
    headBase.castShadow = true;
    otoscopeGroup.add(headBase);

    // Circular rear magnifying lens bezel
    const lensBezel = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0145, 0.0145, 0.006, 20, 0.0015)).rotateX(Math.PI * 0.5),
      mats.chrome,
    );
    lensBezel.position.set(0, 0.174, -0.016);
    otoscopeGroup.add(lensBezel);
    const lensGlass = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 18)).rotateX(Math.PI * 0.5),
      mats.clearGlass,
    );
    lensGlass.position.set(0, 0.174, -0.016);
    otoscopeGroup.add(lensGlass);

    // Conical disposable ear speculum + glowing fiber-optic tip
    const speculum = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0038, 0.013, 0.052, 18, 0.0015)).rotateX(Math.PI * 0.5),
      mats.darkRubber,
    );
    speculum.position.set(0, 0.174, 0.048);
    speculum.castShadow = true;
    otoscopeGroup.add(speculum);

    const lightTip = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.012, 0.038, 16)).rotateX(-Math.PI * 0.5),
      beamMat,
    );
    lightTip.position.set(0, 0.174, 0.09);
    otoscopeGroup.add(lightTip);

    root.add(otoscopeGroup);
    groundMedicalGroup(root);
    return {
      root,
      vrmAnchors: [
        { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Otoscope Handle', position: [0, 0.075, 0], rotationEuler: [0, 0, 0] },
      ],
      partSockets: [
        {
          id: 'med_steth_chestpiece',
          socketId: 'med_steth_chestpiece',
          role: 'plug',
          label: 'Otoscope Charging Dock Base',
          protocol: 'Auscultatory Korotkoff Blood Pressure Exam',
          position: [0, 0, 0],
          axis: [0, -1, 0],
          rotationEuler: [Math.PI / 2, 0, 0],
          connectsToId: 'med_bp_thermometer_v1',
        },
      ],
      needsContinuousLoop: activeSim,
      update: (_dt, elapsed) => {
        if (!activeSim) return;
        beamMat.emissiveIntensity = 2.2 + Math.sin(elapsed * 3.0) * 0.45;
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  if (archetype === 2) {
    // === ARCHETYPE 2: TAYLOR NEUROLOGICAL REFLEX HAMMER (Kuraplan #25) ===
    const hammerGroup = new THREE.Group();
    const handle = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0055, 0.0032, 0.185, 16, 0.002)),
      mats.chrome,
    );
    handle.position.set(0, 0.095, 0);
    handle.castShadow = true;
    hammerGroup.add(handle);

    // Triangular Taylor percussion rubber wedge head (extruded beveled triangle!)
    const tri = new THREE.Shape();
    tri.moveTo(-0.022, -0.02);
    tri.lineTo(0.044, 0);
    tri.lineTo(-0.022, 0.02);
    tri.closePath();
    const wedgeGeo = track(
      new THREE.ExtrudeGeometry(tri, {
        depth: 0.015,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      }),
    );
    wedgeGeo.translate(0, 0, -0.0075);
    const rubberHead = new THREE.Mesh(wedgeGeo, mats.redCross);
    rubberHead.position.set(0.004, 0.186, 0);
    rubberHead.castShadow = true;
    hammerGroup.add(rubberHead);

    // Stainless clamping collar around base of rubber triangle
    const clamp = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.024, 0.048, 0.024, 0.004, 1)),
      mats.chrome,
    );
    clamp.position.set(-0.01, 0.186, 0);
    hammerGroup.add(clamp);

    // Rest at an expressive studio presentation angle on a clean circular chrome stand
    const stand = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.036, 0.04, 0.01, 20, 0.003)),
      mats.whiteAbs,
    );
    stand.position.set(0, 0.005, 0);
    root.add(stand);

    hammerGroup.position.set(0, 0.01, 0);
    hammerGroup.rotation.z = -0.14;
    root.add(hammerGroup);
    groundMedicalGroup(root);

    return {
      root,
      vrmAnchors: [
        { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Reflex Hammer Grip', position: [0, 0.08, 0], rotationEuler: [0, 0, 0] },
      ],
      partSockets: [
        {
          id: 'med_steth_chestpiece',
          socketId: 'med_steth_chestpiece',
          role: 'plug',
          label: 'Reflex Hammer Pocket Clip',
          protocol: 'Auscultatory Korotkoff Blood Pressure Exam',
          position: [0, 0, 0],
          axis: [0, -1, 0],
          rotationEuler: [Math.PI / 2, 0, 0],
          connectsToId: 'med_bp_thermometer_v1',
        },
      ],
      needsContinuousLoop: activeSim,
      update: (_dt, elapsed) => {
        if (!activeSim) return;
        hammerGroup.rotation.z = -0.14 + Math.sin(elapsed * 3.2) * 0.22;
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  // === ARCHETYPE 3: STERILE BIRCHWOOD TONGUE DEPRESSORS (Kuraplan #23) ===
  const buildBlade = (len = 0.15, w = 0.019, thick = 0.0026): THREE.BufferGeometry => {
    const r = w * 0.5;
    const straight = len - w;
    const s = new THREE.Shape();
    s.absarc(-straight * 0.5, 0, r, Math.PI * 0.5, Math.PI * 1.5, false);
    s.absarc(straight * 0.5, 0, r, -Math.PI * 0.5, Math.PI * 0.5, false);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: thick,
      bevelEnabled: true,
      bevelThickness: 0.0007,
      bevelSize: 0.0007,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI * 0.5);
    return geo;
  };
  const bladeGeo = track(buildBlade());

  // Cleanly stacked sterile dispenser bundle (12 birchwood blades)
  for (let i = 0; i < 12; i++) {
    const b = new THREE.Mesh(bladeGeo, mats.birchWood);
    b.position.set(0, 0.002 + i * 0.0038, -0.022);
    b.rotation.y = (i % 3 - 1) * 0.015;
    b.castShadow = true;
    b.receiveShadow = true;
    root.add(b);
  }
  // Sterile medical wrap band around stack
  const wrapBand = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.032, 0.048, 0.024, 0.003, 1)),
    mats.accentMedical,
  );
  wrapBand.position.set(0, 0.024, -0.022);
  root.add(wrapBand);

  // Hero single birchwood tongue depressor resting angled in front for clear silhouette
  const heroBlade = new THREE.Mesh(bladeGeo, mats.birchWood);
  heroBlade.position.set(0.01, 0.003, 0.026);
  heroBlade.rotation.y = 0.24;
  heroBlade.castShadow = true;
  root.add(heroBlade);

  const secondBlade = new THREE.Mesh(bladeGeo, mats.birchWood);
  secondBlade.position.set(-0.015, 0.011, 0.018);
  secondBlade.rotation.y = -0.32;
  secondBlade.rotation.z = 0.09;
  secondBlade.castShadow = true;
  root.add(secondBlade);

  groundMedicalGroup(root);
  return {
    root,
    vrmAnchors: [
      { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Tongue Depressor Blade', position: [0.01, 0.01, 0.026], rotationEuler: [0, 0, 0] },
    ],
    partSockets: [
      {
        id: 'med_steth_chestpiece',
        socketId: 'med_steth_chestpiece',
        role: 'plug',
        label: 'Exam Tray Blade Pack',
        protocol: 'Auscultatory Korotkoff Blood Pressure Exam',
        position: [0, 0, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'med_bp_thermometer_v1',
      },
    ],
    needsContinuousLoop: false,
    update: () => {},
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 6. BLOOD PRESSURE CUFF & THERMOMETERS (med_bp_thermometer_v1)
 * Archetype 0: Aneroid Blood Pressure Cuff (Sphygmomanometer) — Kuraplan #18 (Med Blood Pressure Cuff)
 * Archetype 1: Digital Clinical Thermometer — Kuraplan #9 (Med Thermometer Digital)
 * Archetype 2: Traditional Mercury/Glass Thermometer — Kuraplan #22 (Med Thermometer Traditional)
 */
export function buildBpThermometerAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const liveReadout = (g.liveReadout ?? 1) >= 0.5;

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
  root.name = 'med_bp_thermometer_root';

  if (archetype === 0) {
    // === ARCHETYPE 0: BLOOD PRESSURE CUFF / SPHYGMOMANOMETER (Kuraplan #18) ===
    // True hollow rolled nylon upper-arm cuff via CCW Shape + CW Path aperture (det = +1)
    const cuffShape = new THREE.Shape();
    cuffShape.absarc(0, 0, 0.068, 0, Math.PI * 2, false);
    const cuffHole = new THREE.Path();
    cuffHole.absarc(0, 0, 0.052, 0, Math.PI * 2, true);
    cuffShape.holes.push(cuffHole);
    const cuffGeo = track(
      new THREE.ExtrudeGeometry(cuffShape, {
        depth: 0.138,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
        curveSegments: 28,
      }),
    );
    cuffGeo.rotateX(-Math.PI * 0.5);
    const cuffOuter = new THREE.Mesh(cuffGeo, mats.vinylBlue);
    cuffOuter.position.set(-0.075, 0.004, 0);
    cuffOuter.castShadow = true;
    cuffOuter.receiveShadow = true;
    root.add(cuffOuter);

    // Stainless D-ring buckle & Velcro index stripe on cuff exterior
    const velcroTab = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.022, 0.11, 0.048, 0.004, 1)),
      mats.whiteAbs,
    );
    velcroTab.position.set(-0.008, 0.073, 0.028);
    root.add(velcroTab);
    const dRing = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.012, 0.12, 0.014, 0.003, 1)),
      mats.chrome,
    );
    dRing.position.set(-0.008, 0.073, -0.012);
    root.add(dRing);

    // Aneroid Manometer Pressure Dial Gauge (with high-res 0–300 mmHg canvas + animated sweeping needle!)
    const gaugeGroup = new THREE.Group();
    gaugeGroup.position.set(0.075, 0.045, -0.045);
    gaugeGroup.rotation.x = -0.58;
    const gaugeCase = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.036, 0.036, 0.022, 26, 0.005)).rotateX(Math.PI * 0.5),
      mats.chrome,
    );
    gaugeCase.castShadow = true;
    gaugeGroup.add(gaugeCase);

    const dialTex = createBpDialTexture(disposables);
    const dialMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: dialTex ?? undefined,
      roughness: 0.3,
    });
    disposables.push(dialMat);
    const dialFace = new THREE.Mesh(track(new THREE.CircleGeometry(0.032, 26)), dialMat);
    dialFace.position.z = 0.0115;
    gaugeGroup.add(dialFace);

    // Live sweeping aneroid needle
    const needlePivot = new THREE.Group();
    needlePivot.position.set(0, 0, 0.013);
    const needleBlade = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.0028, 0.026, 0.0016, 0.0005, 1)),
      mats.redCross,
    );
    needleBlade.position.y = 0.01;
    needlePivot.add(needleBlade);
    const needleCap = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0035, 0.0035, 0.003, 12)).rotateX(Math.PI * 0.5),
      mats.darkRubber,
    );
    needlePivot.add(needleCap);
    gaugeGroup.add(needlePivot);
    root.add(gaugeGroup);

    // Ribbed oval latex inflation squeeze bulb + knurled chrome air-release valve
    const bulbGroup = new THREE.Group();
    bulbGroup.position.set(0.095, 0.024, 0.068);
    bulbGroup.rotation.y = -0.35;
    const bulbGeo = track(new THREE.SphereGeometry(0.024, 18, 14));
    bulbGeo.scale(1.65, 0.92, 0.92);
    const bulbMesh = new THREE.Mesh(bulbGeo, mats.darkRubber);
    bulbMesh.castShadow = true;
    bulbGroup.add(bulbMesh);
    const releaseValve = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0085, 0.0085, 0.028, 14, 0.002)).rotateZ(Math.PI * 0.5),
      mats.chrome,
    );
    releaseValve.position.set(-0.044, 0, 0);
    bulbGroup.add(releaseValve);
    const thumbScrew = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.006, 0.006, 0.014, 12, 0.002)),
      mats.chrome,
    );
    thumbScrew.position.set(-0.044, 0.012, 0);
    bulbGroup.add(thumbScrew);
    root.add(bulbGroup);

    // Twin twist-free Bishop black rubber air hoses connecting cuff -> gauge & cuff -> bulb
    const hoseGaugePts = [
      new THREE.Vector3(-0.015, 0.022, -0.02),
      new THREE.Vector3(0.025, 0.016, -0.065),
      new THREE.Vector3(0.068, 0.028, -0.058),
    ];
    root.add(new THREE.Mesh(track(buildBishopTube(hoseGaugePts, 0.0042, 18, 8, true)), mats.darkRubber));

    const hoseBulbPts = [
      new THREE.Vector3(-0.015, 0.022, 0.024),
      new THREE.Vector3(0.025, 0.014, 0.075),
      new THREE.Vector3(0.056, 0.022, 0.068),
    ];
    root.add(new THREE.Mesh(track(buildBishopTube(hoseBulbPts, 0.0042, 18, 8, true)), mats.darkRubber));

    groundMedicalGroup(root);
    return {
      root,
      vrmAnchors: [
        { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Inflation Squeeze Bulb', position: [0.095, 0.024, 0.068], rotationEuler: [0, 0, 0] },
      ],
      partSockets: [
        {
          id: 'med_bed_side_monitor',
          socketId: 'med_bed_side_monitor',
          role: 'plug',
          label: 'Sphygmomanometer Bedside Zone',
          protocol: 'Bedside Patient Vitals Monitoring',
          position: [0, 0, 0],
          axis: [-1, 0, 0],
          rotationEuler: [0, -Math.PI / 2, 0],
          connectsToId: 'med_hospital_bed_v1',
        },
        {
          id: 'med_steth_chestpiece',
          socketId: 'med_steth_chestpiece',
          role: 'receptacle',
          label: 'Brachial Auscultation Cuff Pair',
          protocol: 'Auscultatory Korotkoff Blood Pressure Exam',
          position: [-0.075, 0.073, 0],
          axis: [0, 1, 0],
          rotationEuler: [-Math.PI / 2, 0, 0],
          connectsToId: 'med_diagnostics_v1',
        },
      ],
      needsContinuousLoop: liveReadout,
      update: (_dt, elapsed) => {
        if (!liveReadout) return;
        // Realistic systolic/diastolic cuff inflation-deflation sweep (80 -> 140 mmHg)
        const mmHg = 110 + Math.sin(elapsed * 1.1) * 32;
        const frac = mmHg / 300;
        needlePivot.rotation.z = -(Math.PI * 0.75 + frac * Math.PI * 1.5 - Math.PI * 0.5);
        const sq = 1 - Math.max(0, Math.sin(elapsed * 3.4)) * 0.09;
        bulbMesh.scale.set(1, sq, sq);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }

  if (archetype === 1) {
    // === ARCHETYPE 1: DIGITAL CLINICAL THERMOMETER (Kuraplan #9) ===
    const thermGroup = new THREE.Group();
    // Main ergonomic chamfered white ABS body
    const body = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.098, 0.011, 0.022, 0.0042, 2)),
      mats.whiteAbs,
    );
    body.position.set(-0.01, 0.008, 0);
    body.castShadow = true;
    thermGroup.add(body);

    // Tapered probe neck + rounded stainless thermistor tip
    const neck = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0038, 0.0068, 0.042, 16, 0.0015)).rotateZ(Math.PI * 0.5),
      mats.whiteAbs,
    );
    neck.position.set(0.056, 0.008, 0);
    neck.castShadow = true;
    thermGroup.add(neck);

    const probeTip = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.003, 0.0038, 0.016, 16, 0.0018)).rotateZ(Math.PI * 0.5),
      mats.chrome,
    );
    probeTip.position.set(0.083, 0.008, 0);
    thermGroup.add(probeTip);

    // Teal rear battery cap
    const rearCap = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.022, 0.0115, 0.021, 0.004, 2)),
      mats.accentMedical,
    );
    rearCap.position.set(-0.062, 0.008, 0);
    thermGroup.add(rearCap);

    // Tactile raised blue power button
    const btn = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.0044, 0.0046, 0.0035, 14, 0.001)),
      mats.accentMedical,
    );
    btn.position.set(0.026, 0.014, 0);
    thermGroup.add(btn);

    // Recessed LCD bezel + crisp 98.6°F digital readout canvas
    const lcdTex = createThermometerLcdTexture('98.6°F', disposables);
    const lcdMat = new THREE.MeshStandardMaterial({
      color: '#d9eee1',
      map: lcdTex ?? undefined,
      emissive: '#86efac',
      emissiveIntensity: liveReadout ? 0.35 : 0,
      roughness: 0.18,
    });
    disposables.push(lcdMat);
    const lcdBezel = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.044, 0.0025, 0.015, 0.001, 1)),
      mats.darkRubber,
    );
    lcdBezel.position.set(-0.014, 0.0132, 0);
    thermGroup.add(lcdBezel);
    const lcdFace = new THREE.Mesh(track(new THREE.PlaneGeometry(0.039, 0.012)), lcdMat);
    lcdFace.rotation.x = -Math.PI * 0.5;
    lcdFace.position.set(-0.014, 0.0147, 0);
    thermGroup.add(lcdFace);

    root.add(thermGroup);
    groundMedicalGroup(root);
    return {
      root,
      vrmAnchors: [
        { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Digital Thermometer Body', position: [-0.02, 0.008, 0], rotationEuler: [0, 0, 0] },
      ],
      partSockets: [
        {
          id: 'med_bed_side_monitor',
          socketId: 'med_bed_side_monitor',
          role: 'plug',
          label: 'Digital Thermometer Tray Slot',
          protocol: 'Bedside Patient Vitals Monitoring',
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

  // === ARCHETYPE 2: TRADITIONAL GLASS MERCURY/GALLINSTAN THERMOMETER (Kuraplan #22) ===
  const glassGroup = new THREE.Group();
  // Outer crystal-clear rounded glass body
  const outerTube = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.0055, 0.0055, 0.135, 18, 0.003)).rotateZ(Math.PI * 0.5),
    mats.clearGlass,
  );
  outerTube.position.set(-0.005, 0.007, 0);
  outerTube.castShadow = true;
  glassGroup.add(outerTube);

  // Silver metallic reservoir bulb at sensing tip
  const bulb = new THREE.Mesh(
    track(createChamferedCylinderGeometry(0.0046, 0.0046, 0.018, 16, 0.003)).rotateZ(Math.PI * 0.5),
    mats.chrome,
  );
  bulb.position.set(0.068, 0.007, 0);
  glassGroup.add(bulb);

  // Internal white graduated backing card inside clear glass
  const scaleCard = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.11, 0.0018, 0.0068, 0.0005, 1)),
    mats.whiteAbs,
  );
  scaleCard.position.set(-0.008, 0.0062, 0);
  glassGroup.add(scaleCard);

  // Graduation tick marks along the scale card
  const tickGeo = track(new THREE.BoxGeometry(0.0011, 0.0008, 0.0055));
  for (let i = 0; i <= 14; i++) {
    const tick = new THREE.Mesh(tickGeo, i === 7 ? mats.redCross : mats.darkRubber);
    tick.position.set(-0.052 + i * 0.0065, 0.0074, 0);
    glassGroup.add(tick);
  }

  // Animated rising crimson capillary fluid column
  const column = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.0012, 0.0012, 0.095, 10)).rotateZ(Math.PI * 0.5),
    mats.redCross,
  );
  column.position.set(0.012, 0.008, 0);
  glassGroup.add(column);

  // Clean protective clear acrylic desk cradle
  const cradle = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.125, 0.004, 0.022, 0.0015, 1)),
    mats.whiteAbs,
  );
  cradle.position.set(0, 0.002, 0);
  root.add(cradle);
  glassGroup.position.y = 0.004;
  root.add(glassGroup);

  groundMedicalGroup(root);
  return {
    root,
    vrmAnchors: [
      { id: 'VRM_Hand_Grip_R', role: 'hand_grip_r', label: 'Glass Thermometer Stem', position: [-0.02, 0.01, 0], rotationEuler: [0, 0, 0] },
    ],
    partSockets: [
      {
        id: 'med_bed_side_monitor',
        socketId: 'med_bed_side_monitor',
        role: 'plug',
        label: 'Glass Clinical Thermometer Case',
        protocol: 'Bedside Patient Vitals Monitoring',
        position: [0, 0, 0],
        axis: [0, -1, 0],
        rotationEuler: [Math.PI / 2, 0, 0],
        connectsToId: 'med_hospital_bed_v1',
      },
    ],
    needsContinuousLoop: liveReadout,
    update: (_dt, elapsed) => {
      if (!liveReadout) return;
      const sx = 0.65 + (Math.sin(elapsed * 1.4) * 0.5 + 0.5) * 0.35;
      column.scale.x = sx;
      column.position.x = 0.06 - sx * 0.0475;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
