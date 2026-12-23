import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeCustomRecipe } from './recipeHelper';
import { makeBoltedFlangeRingGeo, makeChamferedBoxGeo } from './heavyEquipmentMath';
import { createNacaAirfoilShape } from './vtolHardpoints';

export interface HeliRotorParts {
  mastAndServosGeo: THREE.BufferGeometry;
  swashFixedGeo: THREE.BufferGeometry;
  swashRotatingGeo: THREE.BufferGeometry;
  hubHardwareGeo: THREE.BufferGeometry;
  bladesPrimaryGeo: THREE.BufferGeometry;
  bladeTipsAccentGeo: THREE.BufferGeometry;
  upperHubHardwareGeo: THREE.BufferGeometry | null;
  upperBladesPrimaryGeo: THREE.BufferGeometry | null;
  upperBladeTipsAccentGeo: THREE.BufferGeometry | null;
  rotorDiscGeo: THREE.BufferGeometry;
  swashBaseY: number;
  hubY: number;
  upperHubY: number;
}

/**
 * Builds a NACA-2412 cambered helicopter main rotor blade extending radially along +X
 * with root cuff, elastomeric damper lug, and anhedral / parabolic tip.
 */
function buildHeliBladePair(
  radius: number,
  chord: number,
  rootOffset: number,
  tipStyle: number, // 0 = Parabolic swept, 1 = BERP paddle, 2 = Straight military
  pitchDeg: number,
  coningDeg: number,
): { bodyGeo: THREE.BufferGeometry; tipGeo: THREE.BufferGeometry } {
  const mainSpan = radius * 0.84 - rootOffset;
  const tipSpan = radius * 0.16;

  const airfoil = createNacaAirfoilShape(chord, 0.125, 0.02, 10);
  const bodyGeo = new THREE.ExtrudeGeometry(airfoil, {
    depth: Math.max(0.15, mainSpan),
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 1,
    curveSegments: 8,
  });
  // Extrude is along +Z -> rotateY(Math.PI/2) puts span along +X, chord along -Z/+Z, thickness along +Y
  bodyGeo.rotateY(Math.PI / 2);
  bodyGeo.translate(rootOffset, 0, 0);

  const tipChord = tipStyle === 1 ? chord * 1.24 : tipStyle === 0 ? chord * 0.72 : chord * 0.94;
  const tipAirfoil = createNacaAirfoilShape(tipChord, 0.11, 0.015, 8);
  const tipGeo = new THREE.ExtrudeGeometry(tipAirfoil, {
    depth: tipSpan,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 1,
    curveSegments: 6,
  });
  tipGeo.rotateY(Math.PI / 2);
  if (tipStyle === 0) {
    // Swept anhedral tip
    tipGeo.rotateY(-0.18);
    tipGeo.rotateZ(-0.08);
  }
  tipGeo.translate(rootOffset + mainSpan - 0.004, 0, 0);

  // Collective pitch + subtle lift coning
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
  const coneRad = THREE.MathUtils.degToRad(coningDeg);
  bodyGeo.rotateX(pitchRad);
  tipGeo.rotateX(pitchRad);
  bodyGeo.rotateZ(coneRad);
  tipGeo.rotateZ(coneRad);

  return { bodyGeo, tipGeo };
}

/**
 * Reusable Helicopter Main Rotor Head & Swashplate Builder (Single or Coaxial Contra-Rotating Stack).
 * Includes:
 *  - Splined main mast + 3 cyclic/collective hydraulic servo actuators (120° spacing)
 *  - Beveled stationary lower swashplate + rotating upper swashplate + scissor drive links
 *  - Spherical pitch links (90° phase advance), pitch horns, elastomeric flap/lag hinges
 *  - NACA-2412 cambered composite blades with high-vis yellow tips + optional Coaxial upper rotor head
 */
export function buildHeliRotorSwashplateParts(opts: {
  rotorRadius: number;
  bladeCount: number;
  chordM: number;
  isCoaxial: boolean;
  coaxialGapM: number;
  collectivePitch: number; // 0..1
  cyclicTiltDeg: number; // -10..+10
  tipStyle?: number;
  scale?: number;
}): HeliRotorParts {
  const s = opts.scale ?? 1.0;
  const R = opts.rotorRadius * s;
  const N = Math.round(THREE.MathUtils.clamp(opts.bladeCount, 2, 5));
  const chord = opts.chordM * s;
  const collHeave = THREE.MathUtils.clamp(opts.collectivePitch, 0, 1) * 0.055 * s;
  const cyclicRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(opts.cyclicTiltDeg, -12, 12));
  const tipStyle = opts.tipStyle ?? 0;

  const mastParts: THREE.BufferGeometry[] = [];
  const swashFixedParts: THREE.BufferGeometry[] = [];
  const swashRotParts: THREE.BufferGeometry[] = [];
  const hubParts: THREE.BufferGeometry[] = [];
  const bladeParts: THREE.BufferGeometry[] = [];
  const tipParts: THREE.BufferGeometry[] = [];

  const mastH = (opts.isCoaxial ? 0.30 : 0.28) * s;
  const swashBaseY = 0.11 * s + collHeave;
  const hubY = mastH;
  const upperHubY = opts.isCoaxial ? hubY + opts.coaxialGapM * s : hubY;

  // 1. Transmission Deck Base Flange + Splined Mast + 3 Cyclic/Collective Hydraulic Servos (0°, 120°, 240°)
  const basePlate = new THREE.CylinderGeometry(0.11 * s, 0.13 * s, 0.035 * s, 18);
  basePlate.translate(0, 0.0175 * s, 0);
  mastParts.push(basePlate);

  const baseBolts = makeBoltedFlangeRingGeo(0.105 * s, 8, 0.007 * s, 0.042 * s, 'y');
  baseBolts.translate(0, 0.02 * s, 0);
  mastParts.push(baseBolts);

  const mastTube = new THREE.CylinderGeometry(0.032 * s, 0.036 * s, mastH + (opts.isCoaxial ? opts.coaxialGapM * s : 0), 16);
  mastTube.translate(0, (mastH + (opts.isCoaxial ? opts.coaxialGapM * s : 0)) * 0.5, 0);
  mastParts.push(mastTube);

  if (opts.isCoaxial) {
    // Inner contra-rotating coaxial shaft sheath
    const innerMast = new THREE.CylinderGeometry(0.021 * s, 0.023 * s, upperHubY + 0.04 * s, 14);
    innerMast.translate(0, (upperHubY + 0.04 * s) * 0.5, 0);
    mastParts.push(innerMast);
  }

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const sx = Math.cos(a) * 0.088 * s;
    const sz = Math.sin(a) * 0.088 * s;
    const servoBody = new THREE.CylinderGeometry(0.014 * s, 0.016 * s, 0.08 * s, 10);
    servoBody.translate(sx, 0.055 * s, sz);
    mastParts.push(servoBody);

    const servoRod = new THREE.CylinderGeometry(0.0065 * s, 0.0065 * s, Math.max(0.04, swashBaseY - 0.04 * s), 8);
    servoRod.translate(sx, 0.055 * s + (swashBaseY - 0.055 * s) * 0.5, sz);
    mastParts.push(servoRod);
  }

  // 2. Stationary Lower Swashplate (tilts with cyclic, heaves with collective) + Uniball Gimbal Boot
  const uniball = new THREE.SphereGeometry(0.048 * s, 14, 10);
  uniball.translate(0, swashBaseY, 0);
  swashFixedParts.push(uniball);

  const fixedPlate = new THREE.CylinderGeometry(0.105 * s, 0.112 * s, 0.020 * s, 20);
  fixedPlate.rotateX(cyclicRad);
  fixedPlate.translate(0, swashBaseY - 0.01 * s, 0);
  swashFixedParts.push(fixedPlate);

  // Anti-rotation stationary scissor link
  const antiRot = makeChamferedBoxGeo(0.018 * s, 0.07 * s, 0.014 * s, 0.003 * s, 1);
  antiRot.translate(0, swashBaseY - 0.045 * s, -0.095 * s);
  swashFixedParts.push(antiRot);

  // 3. Rotating Upper Swashplate + Drive Scissors + Pitch Links (90° phase advance!)
  const rotPlate = new THREE.CylinderGeometry(0.102 * s, 0.104 * s, 0.018 * s, 20);
  rotPlate.rotateX(cyclicRad);
  rotPlate.translate(0, swashBaseY + 0.014 * s, 0);
  swashRotParts.push(rotPlate);

  for (let i = 0; i < 2; i++) {
    const sa = i * Math.PI + 0.4;
    const sc = makeChamferedBoxGeo(0.016 * s, (hubY - swashBaseY) * 0.72, 0.012 * s, 0.0025 * s, 1);
    sc.translate(Math.cos(sa) * 0.072 * s, swashBaseY + (hubY - swashBaseY) * 0.44, Math.sin(sa) * 0.072 * s);
    swashRotParts.push(sc);
  }

  // 4. Lower/Main Titanium Rotor Hub Spider + Pitch Horns + Elastomeric Dampers + N Blades
  const buildRotorStage = (
    stageY: number,
    stageHubParts: THREE.BufferGeometry[],
    stageBladeParts: THREE.BufferGeometry[],
    stageTipParts: THREE.BufferGeometry[],
    includeLinks: boolean,
    bladeSign: 1 | -1,
  ) => {
    const hubCap = new THREE.CylinderGeometry(0.088 * s, 0.102 * s, 0.046 * s, 18);
    hubCap.translate(0, stageY, 0);
    stageHubParts.push(hubCap);

    const beanie = new THREE.SphereGeometry(0.086 * s, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    beanie.scale(1, 0.52, 1);
    beanie.translate(0, stageY + 0.018 * s, 0);
    stageHubParts.push(beanie);

    const hubBolts = makeBoltedFlangeRingGeo(0.068 * s, N * 2, 0.006 * s, 0.054 * s, 'y');
    hubBolts.translate(0, stageY, 0);
    stageHubParts.push(hubBolts);

    const pitchDeg = bladeSign * (6 + opts.collectivePitch * 10);
    const coningDeg = 2.5 + opts.collectivePitch * 3.5;

    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      // Blade grip yoke + feathering spindle + elastomeric lag damper
      const grip = makeChamferedBoxGeo(0.11 * s, 0.032 * s, 0.056 * s, 0.004 * s, 1);
      grip.translate(0.115 * s, stageY, 0);
      grip.rotateY(a);
      stageHubParts.push(grip);

      const damper = new THREE.CylinderGeometry(0.011 * s, 0.011 * s, 0.065 * s, 8);
      damper.rotateX(Math.PI / 2);
      damper.translate(0.095 * s, stageY - 0.006 * s, 0.038 * s);
      damper.rotateY(a);
      stageHubParts.push(damper);

      // Pitch horn + spherical pitch link down to rotating swashplate
      if (includeLinks) {
        const horn = makeChamferedBoxGeo(0.018 * s, 0.014 * s, 0.044 * s, 0.0025 * s, 1);
        horn.translate(0.098 * s, stageY - 0.01 * s, -0.034 * s);
        horn.rotateY(a);
        stageHubParts.push(horn);

        const linkLen = Math.max(0.05, stageY - swashBaseY - 0.02 * s);
        const link = new THREE.CylinderGeometry(0.0055 * s, 0.0055 * s, linkLen, 6);
        link.translate(0.096 * s, swashBaseY + 0.014 * s + linkLen * 0.5, -0.048 * s);
        link.rotateY(a);
        stageHubParts.push(link);
      }

      const { bodyGeo, tipGeo } = buildHeliBladePair(R, chord, 0.145 * s, tipStyle, pitchDeg, coningDeg);
      bodyGeo.translate(0, stageY, 0);
      tipGeo.translate(0, stageY, 0);
      bodyGeo.rotateY(a);
      tipGeo.rotateY(a);
      stageBladeParts.push(bodyGeo);
      stageTipParts.push(tipGeo);
    }
  };

  buildRotorStage(hubY, hubParts, bladeParts, tipParts, true, 1);

  let upperHubHardwareGeo: THREE.BufferGeometry | null = null;
  let upperBladesPrimaryGeo: THREE.BufferGeometry | null = null;
  let upperBladeTipsAccentGeo: THREE.BufferGeometry | null = null;

  if (opts.isCoaxial) {
    const uHub: THREE.BufferGeometry[] = [];
    const uBlades: THREE.BufferGeometry[] = [];
    const uTips: THREE.BufferGeometry[] = [];

    // Coaxial upper coupling swashplate
    const uSwash = new THREE.CylinderGeometry(0.068 * s, 0.072 * s, 0.018 * s, 16);
    uSwash.translate(0, upperHubY - 0.075 * s, 0);
    uHub.push(uSwash);

    buildRotorStage(upperHubY, uHub, uBlades, uTips, false, -1);
    upperHubHardwareGeo = mergeStaticGeometries(uHub);
    upperBladesPrimaryGeo = mergeStaticGeometries(uBlades);
    upperBladeTipsAccentGeo = mergeStaticGeometries(uTips);
  }

  // Subtle translucent rotor-blur motion disc
  const rotorDiscGeo = new THREE.RingGeometry(0.18 * s, R * 0.99, 36);
  rotorDiscGeo.rotateX(-Math.PI / 2);
  rotorDiscGeo.translate(0, hubY + 0.025 * s, 0);

  return {
    mastAndServosGeo: mergeStaticGeometries(mastParts),
    swashFixedGeo: mergeStaticGeometries(swashFixedParts),
    swashRotatingGeo: mergeStaticGeometries(swashRotParts),
    hubHardwareGeo: mergeStaticGeometries(hubParts),
    bladesPrimaryGeo: mergeStaticGeometries(bladeParts),
    bladeTipsAccentGeo: mergeStaticGeometries(tipParts),
    upperHubHardwareGeo,
    upperBladesPrimaryGeo,
    upperBladeTipsAccentGeo,
    rotorDiscGeo,
    swashBaseY,
    hubY,
    upperHubY,
  };
}

/**
 * Standalone Helicopter Sub-Part 1: Main Rotor Head, 3-Servo Swashplate & NACA Blades (Single or Coaxial)
 */
export const HELI_ROTOR_SWASHPLATE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'heli_rotor_swashplate',
  shortLabel: 'Main Rotor & Swashplate',
  name: 'Helicopter Main Rotor Head, Swashplate & Blades',
  category: 'Rotorcraft & Helicopter',
  description:
    'Articulated main rotor mast with 3 hydraulic cyclic/collective servos, tilting fixed/rotating swashplates, scissor drive links, pitch horns, elastomeric lag dampers, and NACA-2412 blades (single or coaxial contra-rotating).',
  sliders: [
    { key: 'coaxial', label: 'Head (0=Single 1=Coaxial Twin)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'bladeCount', label: 'Blade Count', min: 2, max: 5, step: 1, unit: '' },
    { key: 'rotorDiamM', label: 'Rotor Diameter', min: 2.2, max: 3.6, step: 0.1, unit: 'm' },
    { key: 'collective', label: 'Collective Pitch', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'cyclicDeg', label: 'Cyclic Swash Tilt', min: -10, max: 10, step: 1, unit: '°' },
    { key: 'rpm', label: 'Rotor Spin Speed', min: 0, max: 45, step: 5, unit: 'rpm' },
  ],
  presets: [
    {
      id: 'heli_rotor_4blade_bearingless',
      label: '4-Blade Bearingless Head',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_rotor_swashplate',
        presetId: 'heli_rotor_4blade_bearingless',
        name: '4-Blade Bearingless Main Rotor & Swashplate',
        seed: 9101,
        geometryParams: { coaxial: 0, bladeCount: 4, rotorDiamM: 2.8, collective: 0.45, cyclicDeg: 6, rpm: 20 },
        baseColor: '#2c3340',
        accentColor: '#eab308',
        colliderStrategy: 'convex_hull',
        massKg: 265,
      }),
    },
    {
      id: 'heli_rotor_coaxial_twin',
      label: 'Coaxial Contra-Rotating Stack',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_rotor_swashplate',
        presetId: 'heli_rotor_coaxial_twin',
        name: 'Coaxial Contra-Rotating Twin-Rotor Head',
        seed: 9102,
        geometryParams: { coaxial: 1, bladeCount: 3, rotorDiamM: 2.9, collective: 0.55, cyclicDeg: -5, rpm: 22 },
        baseColor: '#3a4236',
        accentColor: '#f59e0b',
        colliderStrategy: 'convex_hull',
        massKg: 420,
      }),
    },
    {
      id: 'heli_rotor_5blade_whisper',
      label: '5-Blade Whisper Anhedral',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_rotor_swashplate',
        presetId: 'heli_rotor_5blade_whisper',
        name: '5-Blade Low-Noise Swept Tip Rotor',
        seed: 9103,
        geometryParams: { coaxial: 0, bladeCount: 5, rotorDiamM: 3.0, collective: 0.6, cyclicDeg: 4, rpm: 25 },
        baseColor: '#1e242d',
        accentColor: '#38bdf8',
        colliderStrategy: 'convex_hull',
        massKg: 310,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const isCoaxial = Math.round(gp.coaxial ?? 0) === 1;
    const bladeCount = Math.round(gp.bladeCount ?? 4);
    const rotorRadius = (gp.rotorDiamM ?? 2.8) * 0.5;
    const collective = gp.collective ?? 0.45;
    const cyclicDeg = gp.cyclicDeg ?? 6;
    const rpm = gp.rpm ?? 20;

    const parts = buildHeliRotorSwashplateParts({
      rotorRadius,
      bladeCount,
      chordM: 0.115,
      isCoaxial,
      coaxialGapM: 0.30,
      collectivePitch: collective,
      cyclicTiltDeg: cyclicDeg,
      tipStyle: bladeCount >= 5 ? 0 : isCoaxial ? 2 : 1,
      scale: 1.0,
    });

    const mastMat = new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.34, metalness: 0.82 });
    const swashMat = new THREE.MeshStandardMaterial({ color: 0xd8b24c, roughness: 0.24, metalness: 0.88 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.16, metalness: 0.94 });
    const bladeMat = new THREE.MeshPhysicalMaterial({ color: 0x202630, roughness: 0.38, metalness: 0.24, clearcoat: 0.35 });
    const tipMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(recipe.materialParams.accentColor || '#eab308'), roughness: 0.28, metalness: 0.22 });
    const discMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false });

    const standGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.12, 18);
    standGeo.translate(0, 0.06, 0);

    const disposables: Array<{ dispose: () => void }> = [
      parts.mastAndServosGeo, parts.swashFixedGeo, parts.swashRotatingGeo, parts.hubHardwareGeo,
      parts.bladesPrimaryGeo, parts.bladeTipsAccentGeo, parts.rotorDiscGeo, standGeo,
      mastMat, swashMat, chromeMat, bladeMat, tipMat, discMat,
    ];
    if (parts.upperHubHardwareGeo) disposables.push(parts.upperHubHardwareGeo);
    if (parts.upperBladesPrimaryGeo) disposables.push(parts.upperBladesPrimaryGeo);
    if (parts.upperBladeTipsAccentGeo) disposables.push(parts.upperBladeTipsAccentGeo);

    const root = new THREE.Group();
    root.name = 'heli_rotor_swashplate_root';

    const baseGroup = new THREE.Group();
    baseGroup.name = 'heli_swashplate_servos';
    baseGroup.add(new THREE.Mesh(standGeo, mastMat));

    const mastWrap = new THREE.Group();
    mastWrap.position.y = 0.12;
    mastWrap.add(
      new THREE.Mesh(parts.mastAndServosGeo, mastMat),
      new THREE.Mesh(parts.swashFixedGeo, swashMat),
    );
    baseGroup.add(mastWrap);

    const lowerSpin = new THREE.Group();
    lowerSpin.name = 'heli_main_rotor_spin';
    lowerSpin.position.y = 0.12;
    lowerSpin.add(
      new THREE.Mesh(parts.swashRotatingGeo, chromeMat),
      new THREE.Mesh(parts.hubHardwareGeo, chromeMat),
      new THREE.Mesh(parts.bladesPrimaryGeo, bladeMat),
      new THREE.Mesh(parts.bladeTipsAccentGeo, tipMat),
    );
    const discMesh = new THREE.Mesh(parts.rotorDiscGeo, discMat);
    discMesh.userData.ignoreCollider = true;
    lowerSpin.add(discMesh);

    const upperSpin = new THREE.Group();
    upperSpin.name = 'heli_coaxial_upper_spin';
    upperSpin.position.y = 0.12;
    if (parts.upperHubHardwareGeo && parts.upperBladesPrimaryGeo && parts.upperBladeTipsAccentGeo) {
      upperSpin.add(
        new THREE.Mesh(parts.upperHubHardwareGeo, chromeMat),
        new THREE.Mesh(parts.upperBladesPrimaryGeo, bladeMat),
        new THREE.Mesh(parts.upperBladeTipsAccentGeo, tipMat),
      );
    }

    root.add(baseGroup, lowerSpin, upperSpin);

    return {
      root,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        lowerSpin.position.y = 0.12 + explodeM * 0.25;
        upperSpin.position.y = 0.12 + explodeM * 0.55;
        if (rpm > 0) {
          const ang = elapsed * (rpm / 60) * Math.PI * 2 * 4;
          lowerSpin.rotation.y = ang;
          upperSpin.rotation.y = -ang;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const blades = Math.round(recipe.geometryParams.bladeCount ?? 4);
    const r = ((recipe.geometryParams.rotorDiamM ?? 2.8) * 0.5).toFixed(2);
    return `
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.34, 14), primaryMat);
  mast.position.y = 0.17;
  root.add(mast);
  const swash = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 18), accentMat);
  swash.position.y = 0.16;
  root.add(swash);
  for (let i = 0; i < ${blades}; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(${r}, 0.018, 0.10), primaryMat);
    const a = (i / ${blades}) * Math.PI * 2;
    b.position.set(Math.cos(a) * (${r} * 0.5), 0.34, Math.sin(a) * (${r} * 0.5));
    b.rotation.y = -a;
    root.add(b);
  }`;
  },
};
