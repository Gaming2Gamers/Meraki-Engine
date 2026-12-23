import * as THREE from 'three';
import { alignObjectBetweenPoints } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';

function createAccordionBootGeo(length: number, rSmall: number, rLarge: number, pleats: number, isSoftwareGl: boolean): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const samples = Math.max(16, pleats * 4);
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const y = t * length;
    const baseR = THREE.MathUtils.lerp(rLarge, rSmall, t);
    const wave = i === 0 || i === samples ? 0 : Math.sin(t * pleats * Math.PI * 2) * (rLarge - rSmall) * 0.42;
    pts.push(new THREE.Vector2(Math.max(0.008, baseR + wave), y));
  }
  const geo = new THREE.LatheGeometry(pts, isSoftwareGl ? 16 : 24);
  geo.computeVertexNormals();
  return geo;
}

export const STEERING_RACK_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'steering_rack',
  shortLabel: 'Steering Rack',
  name: 'Rack-and-Pinion Steering Assembly',
  category: 'Steering, Brakes & Drivetrain',
  description:
    'Cast aluminum steering rack housing with true bolt-hole mounting ears, ribbed accordion rack boots, inner and outer tie-rods with jam nuts and spherical Heim joints, plus splined input pinion stub and double-cardan U-joint shaft.',
  sliders: [
    {
      key: 'assistStyle',
      label: 'Assist Spec',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Manual' },
        { value: 1, label: 'Hydraulic' },
        { value: 2, label: 'EPAS Motor' },
      ],
    },
    { key: 'rackWidth', label: 'Rack Width', min: 0.72, max: 1.48, step: 0.04, unit: 'm' },
    { key: 'steerTravel', label: 'Steer / Toe Throw', min: -0.09, max: 0.09, step: 0.01, unit: 'm' },
    { key: 'bootPleats', label: 'Boot Pleat Count', min: 4, max: 12, step: 1 },
    { key: 'tieRodDia', label: 'Tie-Rod Dia', min: 0.012, max: 0.028, step: 0.002, unit: 'm' },
    { key: 'pinionAngle', label: 'Pinion Input Tilt', min: 15, max: 60, step: 3, unit: '°' },
  ],
  presets: [
    {
      id: 'rack_baja_billet',
      label: 'Baja Billet Rack',
      recipe: {
        version: '1.0.0',
        name: 'Baja Billet Rack-and-Pinion Steering',
        seed: 2104,
        family: 'custom_asset',
        customAssetId: 'steering_rack',
        presetId: 'rack_baja_billet',
        geometryParams: {
          rackWidth: 1.16,
          steerTravel: 0.0,
          bootPleats: 8,
          tieRodDia: 0.02,
          pinionAngle: 36,
          shaftLength: 0.28,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#a8b2c0',
          accentColor: '#e59a38',
          roughness: 0.26,
          metalness: 0.9,
          clearcoat: 0.32,
          normalStrength: 0.55,
          wear: 0.18,
          emissiveIntensity: 0.05,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
        physicsParams: { massKg: 12.5, friction: 0.58, restitution: 0.18, windStrength: 0, damping: 0.25 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 510, resonance: 0.78, decaySec: 0.55 },
        vrmAnchors: [
          { id: 'pinion_input', role: 'hand_grip_l', position: [-0.14, 0.28, -0.18], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'rack_gt_quick',
      label: 'Quick-Ratio GT Rack',
      recipe: {
        version: '1.0.0',
        name: 'Quick-Ratio GT Aluminum Steering Rack',
        seed: 2219,
        family: 'custom_asset',
        customAssetId: 'steering_rack',
        presetId: 'rack_gt_quick',
        geometryParams: {
          rackWidth: 0.96,
          steerTravel: 0.06,
          bootPleats: 10,
          tieRodDia: 0.016,
          pinionAngle: 48,
          shaftLength: 0.24,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.005, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#cad2de',
          accentColor: '#d93838',
          roughness: 0.18,
          metalness: 0.94,
          clearcoat: 0.58,
          normalStrength: 0.45,
          wear: 0.1,
          emissiveIntensity: 0.04,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.008, autoGround: true },
        physicsParams: { massKg: 8.6, friction: 0.54, restitution: 0.22, windStrength: 0, damping: 0.22 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 620, resonance: 0.84, decaySec: 0.6 },
        vrmAnchors: [
          { id: 'pinion_input', role: 'hand_grip_l', position: [-0.12, 0.26, -0.16], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'rack_crawler_hd',
      label: 'Heavy Crawler Rack',
      recipe: {
        version: '1.0.0',
        name: 'Heavy-Duty Rock-Crawler Steering Rack',
        seed: 2388,
        family: 'custom_asset',
        customAssetId: 'steering_rack',
        presetId: 'rack_crawler_hd',
        geometryParams: {
          rackWidth: 1.38,
          steerTravel: -0.05,
          bootPleats: 6,
          tieRodDia: 0.026,
          pinionAngle: 27,
          shaftLength: 0.34,
        },
        constructionTiers: { explodeM: 0.08, wallThicknessM: 0.008, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#3a414c',
          accentColor: '#e59a38',
          roughness: 0.42,
          metalness: 0.8,
          clearcoat: 0.24,
          normalStrength: 0.72,
          wear: 0.32,
          emissiveIntensity: 0.04,
          patternScale: 3.5,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 17.8, friction: 0.64, restitution: 0.14, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 390, resonance: 0.72, decaySec: 0.48 },
        vrmAnchors: [
          { id: 'pinion_input', role: 'hand_grip_l', position: [-0.16, 0.3, -0.2], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_SteeringRack_Asset';

    const g = recipe.geometryParams;
    const rackWidth = THREE.MathUtils.clamp(g.rackWidth ?? 1.16, 0.68, 1.56);
    const steerTravel = THREE.MathUtils.clamp(g.steerTravel ?? 0, -0.1, 0.1);
    const bootPleats = Math.max(4, Math.min(14, Math.round(g.bootPleats ?? 8)));
    const tieRodR = THREE.MathUtils.clamp(g.tieRodDia ?? 0.02, 0.01, 0.032) * 0.5;
    const pinionAngleRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.pinionAngle ?? 36, 12, 65));
    const shaftLen = THREE.MathUtils.clamp(g.shaftLength ?? 0.28, 0.14, 0.48);

    const housingLen = rackWidth * 0.44;
    const halfHouse = housingLen * 0.5;
    const halfTotal = rackWidth * 0.5;
    const rackY = 0.085;

    const disposables: Array<{ dispose: () => void }> = [];

    const bootRubberMat = new THREE.MeshStandardMaterial({ color: 0x1e2127, roughness: 0.86, metalness: 0.04 });
    const chromeSteelMat = new THREE.MeshStandardMaterial({ color: 0xe3e8ef, roughness: 0.14, metalness: 0.96 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.42, metalness: 0.84 });
    disposables.push(bootRubberMat, chromeSteelMat, darkSteelMat);

    // =========================================================================
    // SUB-GROUP 1: STATIC CAST ALUMINUM RACK HOUSING + MOUNTING EARS
    // =========================================================================
    const rackHousing = new THREE.Group();
    rackHousing.name = 'rack_housing';

    const tubeGeo = new THREE.CylinderGeometry(0.032, 0.032, housingLen, isSoftwareGl ? 16 : 24);
    tubeGeo.rotateZ(Math.PI / 2);
    const ribRingGeo = new THREE.CylinderGeometry(0.037, 0.037, 0.016, 18);
    ribRingGeo.rotateZ(Math.PI / 2);
    disposables.push(tubeGeo, ribRingGeo);

    const mainTube = new THREE.Mesh(tubeGeo, materials.primary);
    mainTube.position.y = rackY;
    mainTube.castShadow = true;
    mainTube.receiveShadow = true;
    rackHousing.add(mainTube);

    // Cast structural stiffening rings along rack tube (instanced)
    const ringCount = 6;
    const ringInst = new THREE.InstancedMesh(ribRingGeo, materials.primary, ringCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ringCount; i++) {
      const t = (i / (ringCount - 1)) * 0.84 - 0.42;
      dummy.position.set(t * housingLen, rackY, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ringInst.setMatrixAt(i, dummy.matrix);
    }
    ringInst.instanceMatrix.needsUpdate = true;
    rackHousing.add(ringInst);

    // True shape.holes CNC mounting ears (left & right clevis brackets)
    const earShape = new THREE.Shape();
    earShape.moveTo(-0.028, -0.045);
    earShape.lineTo(0.028, -0.045);
    earShape.lineTo(0.024, 0.038);
    earShape.quadraticCurveTo(0, 0.056, -0.024, 0.038);
    earShape.closePath();
    const earHole = new THREE.Path();
    earHole.absarc(0, 0.026, 0.01, 0, Math.PI * 2, true);
    earShape.holes.push(earHole);

    const earGeo = new THREE.ExtrudeGeometry(earShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1,
    });
    earGeo.translate(0, 0, -0.011);
    earGeo.rotateY(Math.PI / 2);
    earGeo.computeVertexNormals();
    disposables.push(earGeo);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, materials.primary);
      ear.position.set(side * (halfHouse * 0.72), rackY - 0.022, 0);
      ear.rotation.x = Math.PI;
      ear.castShadow = true;
      rackHousing.add(ear);
    }

    // Cast Pinion Valve Tower mounted offset on driver side
    const pinionX = -halfHouse * 0.42;
    const pinionTowerGroup = new THREE.Group();
    pinionTowerGroup.position.set(pinionX, rackY + 0.01, 0.012);
    pinionTowerGroup.rotation.x = -pinionAngleRad;
    pinionTowerGroup.rotation.z = 0.12;

    const towerGeo = new THREE.CylinderGeometry(0.034, 0.038, 0.11, 20);
    const sealCapGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.016, 20);
    disposables.push(towerGeo, sealCapGeo);
    const towerMesh = new THREE.Mesh(towerGeo, materials.primary);
    towerMesh.position.y = 0.055;
    towerMesh.castShadow = true;
    const sealCap = new THREE.Mesh(sealCapGeo, materials.accent);
    sealCap.position.y = 0.112;
    pinionTowerGroup.add(towerMesh, sealCap);

    // Selectable Steering Assist Hardware: Hydraulic Hardlines (1) | Brushless EPAS Electric Motor (2) | Clean Manual (0)
    const assistStyle = Math.max(0, Math.min(2, Math.round(g.assistStyle ?? 1)));
    if (assistStyle === 1) {
      const lineGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 1, 8);
      disposables.push(lineGeo);
      for (const side of [-1, 1]) {
        const lStart = new THREE.Vector3(pinionX + side * 0.025, rackY + 0.048, 0.038);
        const lEnd = new THREE.Vector3(side * (halfHouse * 0.85), rackY + 0.032, 0.024);
        const hardLine = new THREE.Mesh(lineGeo, materials.accent);
        hardLine.scale.y = Math.max(0.001, alignObjectBetweenPoints(hardLine, lStart, lEnd));
        rackHousing.add(hardLine);
      }
    } else if (assistStyle === 2) {
      // Brushless EPAS Electric Power-Steering Motor + Belt-Drive Gear Box + Weatherpack Plug
      const epasMotorGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.145, 18);
      epasMotorGeo.rotateZ(Math.PI / 2);
      const epasGearGeo = new THREE.BoxGeometry(0.042, 0.095, 0.088);
      const epasPlugGeo = new THREE.BoxGeometry(0.034, 0.026, 0.028);
      disposables.push(epasMotorGeo, epasGearGeo, epasPlugGeo);

      const epasMotor = new THREE.Mesh(epasMotorGeo, darkSteelMat);
      epasMotor.position.set(halfHouse * 0.34, rackY + 0.026, -0.068);
      epasMotor.castShadow = true;
      const epasGear = new THREE.Mesh(epasGearGeo, materials.primary);
      epasGear.position.set(halfHouse * 0.62, rackY + 0.015, -0.034);
      const epasPlug = new THREE.Mesh(epasPlugGeo, materials.accent);
      epasPlug.position.set(halfHouse * 0.14, rackY + 0.056, -0.068);
      rackHousing.add(epasMotor, epasGear, epasPlug);
    }

    // =========================================================================
    // SUB-GROUP 2: SPLINED INPUT PINION STUB + DOUBLE-CARDAN U-JOINT SHAFT
    // =========================================================================
    const pinionSpin = new THREE.Group();
    pinionSpin.name = 'pinion_input_spin';
    pinionSpin.position.set(0, 0.12, 0);
    // Rotate pinion proportionally to linear rack travel!
    pinionSpin.rotation.y = (steerTravel / 0.025) * Math.PI * 0.7;

    const splineGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.055, 16);
    const yokeGeo = new THREE.BoxGeometry(0.032, 0.034, 0.024);
    const crossPinGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.038, 10);
    crossPinGeo.rotateZ(Math.PI / 2);
    const shaftGeo = new THREE.CylinderGeometry(0.011, 0.011, shaftLen, 14);
    disposables.push(splineGeo, yokeGeo, crossPinGeo, shaftGeo);

    const splineStub = new THREE.Mesh(splineGeo, chromeSteelMat);
    splineStub.position.y = 0.022;
    pinionSpin.add(splineStub);

    // Lower Cardan U-Joint
    const uJoint1 = new THREE.Group();
    uJoint1.position.y = 0.062;
    const yoke1A = new THREE.Mesh(yokeGeo, darkSteelMat);
    const pin1A = new THREE.Mesh(crossPinGeo, materials.accent);
    const pin1B = new THREE.Mesh(crossPinGeo, materials.accent);
    pin1B.rotation.y = Math.PI / 2;
    uJoint1.add(yoke1A, pin1A, pin1B);
    pinionSpin.add(uJoint1);

    // Double-cardan intermediate splined shaft angled upward toward firewall
    const upperShaftGroup = new THREE.Group();
    upperShaftGroup.position.y = 0.075;
    upperShaftGroup.rotation.x = 0.28;
    const mainShaft = new THREE.Mesh(shaftGeo, chromeSteelMat);
    mainShaft.position.y = shaftLen * 0.5;
    mainShaft.castShadow = true;
    const upperYoke = new THREE.Mesh(yokeGeo, darkSteelMat);
    upperYoke.position.y = shaftLen + 0.012;
    const upperPin = new THREE.Mesh(crossPinGeo, materials.accent);
    upperPin.position.y = shaftLen + 0.012;
    upperShaftGroup.add(mainShaft, upperYoke, upperPin);
    pinionSpin.add(upperShaftGroup);

    pinionTowerGroup.add(pinionSpin);
    rackHousing.add(pinionTowerGroup);

    // =========================================================================
    // SUB-GROUP 3: SLIDING TOOTHED RACK BAR, RIBBED BOOTS & TIE-RODS + HEIMS
    // =========================================================================
    const rackSlideGroup = new THREE.Group();
    rackSlideGroup.name = 'rack_slide_bar';
    rackSlideGroup.position.x = steerTravel;

    const innerRackGeo = new THREE.CylinderGeometry(0.016, 0.016, housingLen + 0.14, 16);
    innerRackGeo.rotateZ(Math.PI / 2);
    disposables.push(innerRackGeo);
    const innerRackBar = new THREE.Mesh(innerRackGeo, chromeSteelMat);
    innerRackBar.position.y = rackY;
    rackSlideGroup.add(innerRackBar);

    const bootGroup = new THREE.Group();
    bootGroup.name = 'rack_boots_tier';
    const tieRodsGroup = new THREE.Group();
    tieRodsGroup.name = 'tie_rods_assembly';

    const bootBaseLen = Math.max(0.11, (halfTotal - halfHouse) * 0.48);
    const jamNutGeo = new THREE.CylinderGeometry(tieRodR * 1.75, tieRodR * 1.75, 0.016, 6);
    jamNutGeo.rotateZ(Math.PI / 2);
    const heimRingGeo = new THREE.TorusGeometry(0.018, 0.006, 8, 18);
    heimRingGeo.rotateX(Math.PI / 2);
    const heimBallGeo = new THREE.SphereGeometry(0.014, 12, 10);
    const heimBoltGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.056, 10);
    const tieRodUnitGeo = new THREE.CylinderGeometry(tieRodR, tieRodR, 1, 14);
    disposables.push(jamNutGeo, heimRingGeo, heimBallGeo, heimBoltGeo, tieRodUnitGeo);

    for (const side of [-1, 1]) {
      // Accordion rubber boot stretches/compresses live with steerTravel!
      const stretchLen = Math.max(0.06, bootBaseLen + side * steerTravel * 0.72);
      const bootGeo = createAccordionBootGeo(stretchLen, tieRodR + 0.008, 0.032, bootPleats, isSoftwareGl);
      disposables.push(bootGeo);
      const bootMesh = new THREE.Mesh(bootGeo, bootRubberMat);
      bootMesh.position.set(side * halfHouse, rackY, 0);
      bootMesh.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      bootMesh.castShadow = true;
      bootGroup.add(bootMesh);

      // Stainless boot clamps at inner & outer neck
      const clampGeo = new THREE.TorusGeometry(0.032, 0.003, 6, 18);
      clampGeo.rotateY(Math.PI / 2);
      disposables.push(clampGeo);
      const clampIn = new THREE.Mesh(clampGeo, chromeSteelMat);
      clampIn.position.set(side * (halfHouse + 0.008), rackY, 0);
      bootGroup.add(clampIn);

      // Outer Tie-Rod shaft + hex jam nut + spherical Heim joint
      const rodStartX = side * (halfHouse + bootBaseLen * 0.85) + steerTravel;
      const rodEndX = side * halfTotal + steerTravel;
      const rodA = new THREE.Vector3(rodStartX, rackY, 0);
      const rodB = new THREE.Vector3(rodEndX, rackY, 0);
      const tieRodMesh = new THREE.Mesh(tieRodUnitGeo, materials.secondary);
      tieRodMesh.scale.y = Math.max(0.001, alignObjectBetweenPoints(tieRodMesh, rodA, rodB));
      tieRodMesh.castShadow = true;
      tieRodsGroup.add(tieRodMesh);

      const jamNut = new THREE.Mesh(jamNutGeo, materials.accent);
      jamNut.position.set(rodEndX - side * 0.032, rackY, 0);
      tieRodsGroup.add(jamNut);

      // Spherical outer tie-rod Heim joint + tapered vertical stud
      const heimGroup = new THREE.Group();
      heimGroup.position.set(rodEndX, rackY, 0);
      const ring = new THREE.Mesh(heimRingGeo, materials.accent);
      const ball = new THREE.Mesh(heimBallGeo, chromeSteelMat);
      const stud = new THREE.Mesh(heimBoltGeo, darkSteelMat);
      stud.position.y = -0.012;
      heimGroup.add(ring, ball, stud);
      tieRodsGroup.add(heimGroup);
    }

    root.add(rackHousing, rackSlideGroup, bootGroup, tieRodsGroup);

    const applyExplode = (explodeM: number) => {
      pinionSpin.position.y = 0.12 + explodeM * 0.85;
      bootGroup.position.z = explodeM * 0.45;
      tieRodsGroup.position.z = explodeM * 0.95;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Rack-and-Pinion Steering Assembly
  const rackWidth = params.rackWidth ?? 1.16;
  const steerTravel = params.steerTravel ?? 0;
  const tieRodR = (params.tieRodDia ?? 0.02) * 0.5;
  const pinionAngleRad = THREE.MathUtils.degToRad(params.pinionAngle ?? 36);
  const shaftLen = params.shaftLength ?? 0.28;
  const housingLen = rackWidth * 0.44;
  const rackY = 0.085;

  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e2127, roughness: 0.86, metalness: 0.04 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe3e8ef, roughness: 0.14, metalness: 0.96 });
  disposables.push(bootMat, chromeMat);

  const rackHousing = new THREE.Group();
  rackHousing.name = 'rack_housing';
  const tubeGeo = new THREE.CylinderGeometry(0.032, 0.032, housingLen, 20);
  tubeGeo.rotateZ(Math.PI / 2);
  const towerGeo = new THREE.CylinderGeometry(0.034, 0.038, 0.11, 18);
  const shaftGeo = new THREE.CylinderGeometry(0.011, 0.011, shaftLen, 14);
  const rodGeo = new THREE.CylinderGeometry(tieRodR, tieRodR, rackWidth, 14);
  rodGeo.rotateZ(Math.PI / 2);
  disposables.push(tubeGeo, towerGeo, shaftGeo, rodGeo);

  const mainTube = new THREE.Mesh(tubeGeo, primaryMat);
  mainTube.position.y = rackY;
  rackHousing.add(mainTube);

  const pinionSpin = new THREE.Group();
  pinionSpin.name = 'pinion_input_spin';
  pinionSpin.position.set(-housingLen * 0.21, rackY + 0.01, 0.012);
  pinionSpin.rotation.x = -pinionAngleRad;
  const tower = new THREE.Mesh(towerGeo, primaryMat);
  tower.position.y = 0.055;
  const shaft = new THREE.Mesh(shaftGeo, chromeMat);
  shaft.position.y = 0.12 + shaftLen * 0.5;
  pinionSpin.add(tower, shaft);
  rackHousing.add(pinionSpin);

  const tieRods = new THREE.Group();
  tieRods.name = 'tie_rods_assembly';
  const bar = new THREE.Mesh(rodGeo, secondaryMat);
  bar.position.set(steerTravel, rackY, 0);
  tieRods.add(bar);

  root.add(rackHousing, tieRods);
  const update = (_dt: number, _elapsed: number) => {};`,
};
