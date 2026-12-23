import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { makeCustomRecipe } from './recipeHelper';

export interface VtolTiltNacelleParts {
  shroudGeo: THREE.BufferGeometry;
  darkMechGeo: THREE.BufferGeometry;
  accentRingGeo: THREE.BufferGeometry;
  rotorBladeGeo: THREE.BufferGeometry;
  rotorHubGeo: THREE.BufferGeometry;
  rotorCenterZ: number;
  plumeGeo: THREE.BufferGeometry | null;
}

/**
 * Builds a single VTOL Tilt-Nacelle centered on its tilt trunnion axis (0, 0, 0).
 * Local +Z = Forward Cruise Intake/Thrust Axis. Rotating pivot.rotation.x = -degToRad(tiltDeg)
 * transitions smoothly from 0° Horizontal Cruise (+Z) to 90° Vertical VTOL Hover (+Y).
 */
export function buildVtolTiltNacelleParts(opts: {
  propMode: number; // 0 = Shrouded Ducted Fan, 1 = Open Tilt-Proprotor
  bladeCount: number;
  scale: number;
  showPlume: boolean;
}): VtolTiltNacelleParts {
  const shroudParts: THREE.BufferGeometry[] = [];
  const mechParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];
  const bladeParts: THREE.BufferGeometry[] = [];
  const hubParts: THREE.BufferGeometry[] = [];
  const plumeParts: THREE.BufferGeometry[] = [];

  const S = opts.scale;
  const isDucted = opts.propMode === 0;
  const blades = Math.max(3, Math.min(9, Math.round(opts.bladeCount)));

  if (isDucted) {
    // 1. Shrouded Ducted-Fan Nacelle with Aerodynamic Bellmouth Inlet & Exhaust Diffuser
    const R = 0.25 * S;
    const len = 0.44 * S;

    // Lathe airfoil ring cross-section revolved around Y, then rotated to align with +Z!
    const ductProf = [
      new THREE.Vector2(R * 0.90, len * 0.50), // Leading lip inner
      new THREE.Vector2(R * 0.98, len * 0.52), // Bellmouth crest
      new THREE.Vector2(R * 1.14, len * 0.36), // Outer max thickness
      new THREE.Vector2(R * 1.12, -len * 0.14), // Outer body
      new THREE.Vector2(R * 0.98, -len * 0.50), // Aft nozzle outer edge
      new THREE.Vector2(R * 0.86, -len * 0.50), // Aft nozzle inner edge
      new THREE.Vector2(R * 0.87, len * 0.30), // Inner shroud bore
      new THREE.Vector2(R * 0.90, len * 0.50),
    ];
    const ductGeo = new THREE.LatheGeometry(ductProf, 24);
    ductGeo.rotateX(Math.PI / 2);
    shroudParts.push(ductGeo);

    // High-visibility safety caution ring around forward intake lip
    const lipRing = new THREE.TorusGeometry(R * 1.04, 0.014 * S, 8, 24);
    lipRing.translate(0, 0, len * 0.44);
    accentParts.push(lipRing);

    // Side trunnion pivot hub housing + servo actuator pods
    for (const sgn of [-1, 1]) {
      const pod = makeChamferedBoxGeo(0.08 * S, 0.12 * S, 0.26 * S, 0.015 * S, 1);
      pod.translate(sgn * (R * 1.14), 0, 0);
      mechParts.push(pod);
    }

    // Central electric/turboshaft motor bullet pod & 6 radial stator struts
    const statorPod = new THREE.CylinderGeometry(R * 0.22, R * 0.26, len * 0.84, 14);
    statorPod.rotateX(Math.PI / 2);
    statorPod.translate(0, 0, -len * 0.04);
    mechParts.push(statorPod);

    for (let st = 0; st < 6; st++) {
      const a = (st / 6) * Math.PI * 2;
      const vane = makeChamferedBoxGeo(R * 0.58, 0.012 * S, 0.060 * S, 0.002 * S, 1);
      vane.translate(R * 0.48, 0, -len * 0.16);
      vane.rotateZ(a);
      mechParts.push(vane);
    }

    // Aft thrust-vectoring louver vanes across exhaust diffuser
    for (const ly of [-R * 0.40, 0, R * 0.40]) {
      const w = Math.sqrt(Math.max(0.02, (R * 0.78) ** 2 - ly * ly)) * 1.62;
      const louver = makeChamferedBoxGeo(w, 0.012 * S, 0.048 * S, 0.002 * S, 1);
      louver.rotateX(0.16);
      louver.translate(0, ly, -len * 0.44);
      mechParts.push(louver);
    }

    // Rotating Fan Hub Spinner + Swept Carbon Fan Blades (centered at rotorCenterZ)
    const rotorCenterZ = len * 0.16;
    const spinner = new THREE.ConeGeometry(R * 0.24, 0.14 * S, 14);
    spinner.rotateX(Math.PI / 2);
    spinner.translate(0, 0, 0.06 * S);
    hubParts.push(spinner);

    for (let b = 0; b < blades; b++) {
      const ang = (b / blades) * Math.PI * 2;
      const bLen = R * 0.72;
      const blade = makeChamferedBoxGeo(bLen, 0.062 * S, 0.012 * S, 0.003 * S, 1);
      blade.rotateX(0.46); // aerodynamic pitch twist
      blade.translate(R * 0.16 + bLen * 0.48, 0, 0);
      blade.rotateZ(ang);
      bladeParts.push(blade);
    }

    if (opts.showPlume) {
      const pLen = 0.46 * S;
      const plume = new THREE.ConeGeometry(R * 0.78, pLen, 16, 1, true);
      // Cone apex at +Y -> rotateX(+PI/2) puts apex at +Z (downstream) and wide mouth at -Z;
      // We want wide mouth at exhaust (-len*0.5) tapering to apex downstream (-len*0.5 - pLen)!
      plume.rotateX(-Math.PI / 2);
      plume.translate(0, 0, -len * 0.5 - pLen * 0.48);
      plumeParts.push(plume);
    }

    return {
      shroudGeo: mergeStaticGeometries(shroudParts),
      darkMechGeo: mergeStaticGeometries(mechParts),
      accentRingGeo: mergeStaticGeometries(accentParts),
      rotorBladeGeo: mergeStaticGeometries(bladeParts),
      rotorHubGeo: mergeStaticGeometries(hubParts),
      rotorCenterZ,
      plumeGeo: plumeParts.length > 0 ? mergeStaticGeometries(plumeParts) : null,
    };
  } else {
    // 2. Heavy Open Tilt-Proprotor Turboshaft Nacelle (V-22 Osprey / Assault VTOL style!)
    const nacR = 0.15 * S;
    const nacLen = 0.68 * S;

    const nacProf = [
      new THREE.Vector2(nacR * 0.55, nacLen * 0.52),
      new THREE.Vector2(nacR * 0.96, nacLen * 0.36),
      new THREE.Vector2(nacR * 1.06, 0),
      new THREE.Vector2(nacR * 0.92, -nacLen * 0.32),
      new THREE.Vector2(nacR * 0.62, -nacLen * 0.52),
      new THREE.Vector2(0.01, -nacLen * 0.54),
    ];
    const cowling = new THREE.LatheGeometry(nacProf, 18);
    cowling.rotateX(Math.PI / 2);
    shroudParts.push(cowling);

    // Side air-intake scoop & twin aft IR-suppressed turboshaft exhaust nozzles
    const scoop = makeChamferedBoxGeo(nacR * 0.85, nacR * 0.62, nacLen * 0.36, 0.014 * S, 1);
    scoop.translate(0, -nacR * 0.98, nacLen * 0.12);
    shroudParts.push(scoop);

    const intakeDark = makeChamferedBoxGeo(nacR * 0.66, nacR * 0.42, 0.04 * S, 0.006 * S, 1);
    intakeDark.translate(0, -nacR * 0.98, nacLen * 0.29);
    mechParts.push(intakeDark);

    for (const sgn of [-1, 1]) {
      const exhaust = new THREE.CylinderGeometry(nacR * 0.28, nacR * 0.34, 0.16 * S, 10);
      exhaust.rotateX(Math.PI / 2);
      exhaust.translate(sgn * (nacR * 0.64), 0, -nacLen * 0.46);
      mechParts.push(exhaust);
    }

    // Swashplate & rotor mast collar protruding forward
    const mast = new THREE.CylinderGeometry(0.042 * S, 0.052 * S, 0.16 * S, 12);
    mast.rotateX(Math.PI / 2);
    mast.translate(0, 0, nacLen * 0.54);
    mechParts.push(mast);

    const swashRing = new THREE.TorusGeometry(0.075 * S, 0.012 * S, 8, 16);
    swashRing.translate(0, 0, nacLen * 0.56);
    accentParts.push(swashRing);

    const rotorCenterZ = nacLen * 0.62;
    const spinner = new THREE.ConeGeometry(0.088 * S, 0.16 * S, 14);
    spinner.rotateX(Math.PI / 2);
    spinner.translate(0, 0, 0.07 * S);
    hubParts.push(spinner);

    // Wide-chord tapered composite proprotor blades with yellow tip caution bands
    const rotorBlades = Math.max(3, Math.min(5, blades));
    const bladeR = 0.52 * S;
    for (let b = 0; b < rotorBlades; b++) {
      const ang = (b / rotorBlades) * Math.PI * 2;
      const blade = makeChamferedBoxGeo(bladeR, 0.056 * S, 0.011 * S, 0.003 * S, 1);
      blade.rotateX(0.32);
      blade.translate(0.055 * S + bladeR * 0.48, 0, 0);
      blade.rotateZ(ang);
      bladeParts.push(blade);

      // Pitch-link cuff at root
      const cuff = new THREE.CylinderGeometry(0.022 * S, 0.026 * S, 0.08 * S, 8);
      cuff.rotateZ(Math.PI / 2);
      cuff.translate(0.07 * S, 0, 0);
      cuff.rotateZ(ang);
      hubParts.push(cuff);
    }

    if (opts.showPlume) {
      const disc = new THREE.RingGeometry(0.10 * S, (bladeR + 0.04 * S), 28);
      disc.translate(0, 0, rotorCenterZ - 0.01 * S);
      plumeParts.push(disc);
    }

    return {
      shroudGeo: mergeStaticGeometries(shroudParts),
      darkMechGeo: mergeStaticGeometries(mechParts),
      accentRingGeo: mergeStaticGeometries(accentParts),
      rotorBladeGeo: mergeStaticGeometries(bladeParts),
      rotorHubGeo: mergeStaticGeometries(hubParts),
      rotorCenterZ,
      plumeGeo: plumeParts.length > 0 ? mergeStaticGeometries(plumeParts) : null,
    };
  }
}

export interface VtolLandingGearParts {
  strutHousingGeo: THREE.BufferGeometry;
  chromeOleoGeo: THREE.BufferGeometry;
  tireRubberGeo: THREE.BufferGeometry;
  rimBrakeGeo: THREE.BufferGeometry;
}

/**
 * Builds either:
 *  - Mode 0: Tricycle Oleo-Pneumatic Shock-Strut Landing Gear (nose twin-wheel + dual-bogie mains,
 *    telescoping chrome oleo pistons, articulated scissor torque links, drag braces, wheel-well doors)
 *  - Mode 1: Swept Carbon-Composite Utility Landing Skids with cross-tube shock absorbers.
 * Positioned in aircraft coordinates with wheel/skid bottoms touching local Y = 0 when gearDeploy = 1!
 */
export function buildVtolLandingGearParts(opts: {
  gearMode: number; // 0 = Tricycle Oleo Shocks, 1 = Carbon Utility Skids
  nosePos: THREE.Vector3;
  mainLeftPos: THREE.Vector3;
  mainRightPos: THREE.Vector3;
  legHeight: number;
  gearDeploy: number; // 0..1
  oleoCompress: number; // 0..1
}): VtolLandingGearParts {
  const strutParts: THREE.BufferGeometry[] = [];
  const chromeParts: THREE.BufferGeometry[] = [];
  const tireParts: THREE.BufferGeometry[] = [];
  const rimParts: THREE.BufferGeometry[] = [];

  const deploy = THREE.MathUtils.clamp(opts.gearDeploy, 0, 1);
  const comp = THREE.MathUtils.clamp(opts.oleoCompress, 0, 1);

  if (opts.gearMode === 1) {
    // Swept Carbon Utility Landing Skids with struts extending directly up into forward & aft fuselage keel!
    const skidX = Math.max(0.36, Math.abs(opts.mainLeftPos.x));
    const skidLen = Math.max(1.35, opts.nosePos.z - opts.mainLeftPos.z + 0.52);
    const skidMidZ = (opts.nosePos.z + opts.mainLeftPos.z) * 0.5;
    const skidR = 0.022;
    const botY = skidR;

    const rearMountZ = opts.mainLeftPos.z + 0.04;
    const frontMountZ = opts.nosePos.z - 0.16;
    const rearTopY = opts.mainLeftPos.y + 0.03;
    const frontTopY = THREE.MathUtils.lerp(opts.mainLeftPos.y, opts.nosePos.y, 0.72) + 0.02;

    for (const side of [1, -1]) {
      // Main ground runner tube
      const runner = new THREE.CylinderGeometry(skidR, skidR, skidLen, 10);
      runner.rotateX(Math.PI / 2);
      runner.translate(side * skidX, botY, skidMidZ);
      strutParts.push(runner);

      // Upturned forward snow/ground tip
      const tip = new THREE.CylinderGeometry(skidR * 0.85, skidR, 0.22, 10);
      tip.rotateX(Math.PI / 2 - 0.56);
      tip.translate(side * skidX, botY + 0.055, skidMidZ + skidLen * 0.5 + 0.085);
      strutParts.push(tip);

      // Anti-wear rubber skid shoes touching y = 0
      for (const sz of [skidMidZ - skidLen * 0.34, skidMidZ + skidLen * 0.32]) {
        const shoe = makeChamferedBoxGeo(0.056, 0.022, 0.14, 0.004, 1);
        shoe.translate(side * skidX, 0.011, sz);
        tireParts.push(shoe);
      }

      // 2 Angled Shock-Absorber Strut Legs anchored solidly into the fuselage keel / sponson
      for (const [lz, topY] of [
        [rearMountZ, rearTopY],
        [frontMountZ, frontTopY],
      ] as const) {
        const pBot = new THREE.Vector3(side * skidX, botY + 0.006, lz);
        const pTop = new THREE.Vector3(side * (skidX * 0.42), topY, lz);
        const dir = new THREE.Vector3().subVectors(pTop, pBot);
        const legLen = dir.length();
        const mid = new THREE.Vector3().addVectors(pBot, pTop).multiplyScalar(0.5);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());

        const leg = new THREE.CylinderGeometry(0.018, 0.022, legLen, 8);
        leg.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
        strutParts.push(leg);

        // Chrome shock damper collar mid-leg
        const collar = new THREE.CylinderGeometry(0.026, 0.026, legLen * 0.24, 10);
        collar.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
        chromeParts.push(collar);
      }
    }

    // Transverse stiffening cross-bars passing directly through lower fuselage belly structure
    for (const [lz, topY] of [
      [rearMountZ, rearTopY],
      [frontMountZ, frontTopY],
    ] as const) {
      const bar = new THREE.CylinderGeometry(0.016, 0.016, skidX * 0.88, 8);
      bar.rotateZ(Math.PI / 2);
      bar.translate(0, topY - 0.015, lz);
      rimParts.push(bar);
    }

    return {
      strutHousingGeo: mergeStaticGeometries(strutParts),
      chromeOleoGeo: mergeStaticGeometries(chromeParts),
      tireRubberGeo: mergeStaticGeometries(tireParts),
      rimBrakeGeo: mergeStaticGeometries(rimParts),
    };
  }

  // Mode 0: Tricycle Retractable Oleo-Pneumatic Shock-Strut Landing Gear
  const buildOleoLeg = (
    mount: THREE.Vector3,
    wheelRadius: number,
    wheelWidth: number,
    dualWheel: boolean,
    sideSign: number, // 0 = nose, +1 = port, -1 = starboard
  ) => {
    const legRetractRotX = (1 - deploy) * (sideSign === 0 ? -1.42 : 1.38);
    // When deployed (deploy = 1), span exact distance from embedded mount.y down to ground y = 0.00m!
    // When standalone sub-part inspector passes mount.y <= wheelRadius, fall back to opts.legHeight.
    const targetSpan = mount.y > wheelRadius + 0.08 ? mount.y : Math.max(wheelRadius + 0.08, opts.legHeight * (1 - comp * 0.18));
    const activeH = targetSpan;
    const upperLen = activeH * 0.58;
    const pistonLen = activeH * 0.48;

    const legXform = new THREE.Matrix4().compose(
      mount,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(legRetractRotX, 0, 0)),
      new THREE.Vector3(1, 1, 1),
    );

    const pushLocal = (geo: THREE.BufferGeometry, target: THREE.BufferGeometry[]) => {
      geo.applyMatrix4(legXform);
      target.push(geo);
    };

    // Upper machined titanium shock cylinder housing extending +0.03m UP inside the wheel well
    const upperCyl = new THREE.CylinderGeometry(0.028, 0.026, upperLen + 0.03, 12);
    upperCyl.translate(0, -upperLen * 0.5 + 0.015, 0);
    pushLocal(upperCyl, strutParts);

    // Top trunnion yoke embedded solidly into the hull/sponson wheel-well roof
    const trunnion = makeChamferedBoxGeo(0.098, 0.056, 0.085, 0.008, 1);
    trunnion.translate(0, 0.006, 0);
    pushLocal(trunnion, strutParts);

    if (deploy > 0.25) {
      // Hinged wheel-well bay door flap + twin hinge arms anchored directly into wheel-well rim!
      const doorX = (sideSign === 0 ? 1 : sideSign) * 0.064;
      const bayDoor = makeChamferedBoxGeo(0.014, 0.16, 0.22, 0.003, 1);
      bayDoor.translate(doorX, -0.055, -0.01);
      pushLocal(bayDoor, strutParts);

      for (const hz of [-0.07, 0.05]) {
        const hingeArm = makeChamferedBoxGeo(0.048, 0.018, 0.018, 0.003, 1);
        hingeArm.translate(doorX * 0.62, 0.012, hz);
        pushLocal(hingeArm, strutParts);
      }
    }

    // Telescoping polished chrome oleo-pneumatic shock piston rod
    const piston = new THREE.CylinderGeometry(0.018, 0.018, pistonLen, 12);
    piston.translate(0, -upperLen - pistonLen * 0.30, 0);
    pushLocal(piston, chromeParts);

    // Articulated Scissor Torque Links (anti-shimmy knee behind the oleo strut)
    const kneeY = -upperLen * 0.92;
    const kneeZ = -0.068 - comp * 0.025;
    const upperLink = makeChamferedBoxGeo(0.022, 0.016, 0.085, 0.003, 1);
    upperLink.rotateX(0.55);
    upperLink.translate(0, kneeY + 0.035, kneeZ * 0.52);
    pushLocal(upperLink, strutParts);

    const lowerLink = makeChamferedBoxGeo(0.022, 0.016, 0.085, 0.003, 1);
    lowerLink.rotateX(-0.55);
    lowerLink.translate(0, kneeY - 0.035, kneeZ * 0.52);
    pushLocal(lowerLink, strutParts);

    // Exact Point-to-Point Angled Folding Drag Brace Strut: welded to lower housing & embedded into wheel-well bulkhead!
    const pBraceBot = new THREE.Vector3(0, -upperLen * 0.72, 0);
    const pBraceTop = new THREE.Vector3(0, 0.025, sideSign === 0 ? -0.14 : 0.13);
    const braceDir = new THREE.Vector3().subVectors(pBraceTop, pBraceBot);
    const braceMid = new THREE.Vector3().addVectors(pBraceBot, pBraceTop).multiplyScalar(0.5);
    const braceQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), braceDir.clone().normalize());
    const brace = new THREE.CylinderGeometry(0.011, 0.013, braceDir.length(), 8);
    brace.applyMatrix4(new THREE.Matrix4().compose(braceMid, braceQ, new THREE.Vector3(1, 1, 1)));
    pushLocal(brace, strutParts);

    // Axle beam & Aircraft Rubber Tires + CNC Rims + Brake Calipers
    const axleY = -activeH + wheelRadius;
    const wheelOffsets = dualWheel ? [-wheelWidth * 0.78, wheelWidth * 0.78] : [0];
    const axle = new THREE.CylinderGeometry(0.016, 0.016, dualWheel ? wheelWidth * 2.2 : wheelWidth * 1.4, 10);
    axle.rotateZ(Math.PI / 2);
    axle.translate(0, axleY, 0);
    pushLocal(axle, chromeParts);

    for (const wx of wheelOffsets) {
      const tire = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 18);
      tire.rotateZ(Math.PI / 2);
      tire.translate(wx, axleY, 0);
      pushLocal(tire, tireParts);

      const rim = new THREE.CylinderGeometry(wheelRadius * 0.56, wheelRadius * 0.56, wheelWidth * 1.08, 14);
      rim.rotateZ(Math.PI / 2);
      rim.translate(wx, axleY, 0);
      pushLocal(rim, rimParts);
    }
  };

  buildOleoLeg(opts.nosePos, 0.072, 0.044, true, 0);
  buildOleoLeg(opts.mainLeftPos, 0.095, 0.058, true, 1);
  buildOleoLeg(opts.mainRightPos, 0.095, 0.058, true, -1);

  return {
    strutHousingGeo: mergeStaticGeometries(strutParts),
    chromeOleoGeo: mergeStaticGeometries(chromeParts),
    tireRubberGeo: mergeStaticGeometries(tireParts),
    rimBrakeGeo: mergeStaticGeometries(rimParts),
  };
}

export const VTOL_TILT_NACELLE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'vtol_tilt_nacelle',
  shortLabel: 'Tilt-Rotor / Ducted Fan',
  name: 'VTOL Vectoring Tilt-Nacelle, Ducted Fan & Open Proprotor',
  category: 'Aerospace & VTOL',
  description:
    'Vectoring VTOL propulsion nacelle supporting Shrouded Ducted Fan (bellmouth shroud, stator vanes, thrust-vectoring louvers) and Open Tilt-Proprotor modes with live 0°–90° hover tilt, spinning blades, and thruster plume.',
  sliders: [
    { key: 'propMode', label: 'Mode (0=Ducted Fan 1=Proprotor)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'tiltDeg', label: 'Nacelle Tilt (0=Cruise 90=Hover)', min: 0, max: 95, step: 5, unit: '°' },
    { key: 'bladeCount', label: 'Rotor Blades', min: 3, max: 9, step: 1, unit: 'blades' },
    { key: 'rotorRpm', label: 'Rotor Spin Speed', min: 0, max: 60, step: 5, unit: 'rpm' },
    { key: 'showPlume', label: 'Thruster Plume / Disc', min: 0, max: 1, step: 1, unit: '' },
    { key: 'nacelleScale', label: 'Display Scale', min: 1.0, max: 2.0, step: 0.1, unit: 'x' },
  ],
  presets: [
    {
      id: 'vtol_nacelle_ducted_hover',
      label: 'Ducted Fan (90° Hover)',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_tilt_nacelle',
        presetId: 'vtol_nacelle_ducted_hover',
        name: 'Shrouded Ducted Fan VTOL Nacelle',
        seed: 9201,
        geometryParams: { propMode: 0, tiltDeg: 65, bladeCount: 7, rotorRpm: 35, showPlume: 1, nacelleScale: 1.6 },
        baseColor: '#3f4959',
        accentColor: '#f59e0b',
        colliderStrategy: 'convex_hull',
        massKg: 240,
        paddingM: 0.01,
      }),
    },
    {
      id: 'vtol_nacelle_proprotor',
      label: 'Osprey Open Proprotor',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_tilt_nacelle',
        presetId: 'vtol_nacelle_proprotor',
        name: 'Open Tilt-Proprotor Turboshaft Nacelle',
        seed: 9202,
        geometryParams: { propMode: 1, tiltDeg: 85, bladeCount: 3, rotorRpm: 30, showPlume: 1, nacelleScale: 1.4 },
        baseColor: '#4c5744',
        accentColor: '#eab308',
        colliderStrategy: 'convex_hull',
        massKg: 310,
        paddingM: 0.01,
      }),
    },
    {
      id: 'vtol_nacelle_cruise_evtol',
      label: 'Ceramic eVTOL Cruise Duct',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_tilt_nacelle',
        presetId: 'vtol_nacelle_cruise_evtol',
        name: 'Ceramic eVTOL Forward-Cruise Duct',
        seed: 9203,
        geometryParams: { propMode: 0, tiltDeg: 10, bladeCount: 6, rotorRpm: 40, showPlume: 1, nacelleScale: 1.6 },
        baseColor: '#edf2f8',
        accentColor: '#2563eb',
        colliderStrategy: 'convex_hull',
        massKg: 145,
        paddingM: 0.01,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const propMode = Math.round(gp.propMode ?? 0);
    const tiltDeg = gp.tiltDeg ?? 65;
    const bladeCount = Math.round(gp.bladeCount ?? 7);
    const rotorRpm = gp.rotorRpm ?? 35;
    const showPlume = (gp.showPlume ?? 1) >= 0.5;
    const scale = gp.nacelleScale ?? 1.6;

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildVtolTiltNacelleParts({ propMode, bladeCount, scale, showPlume });

    // Wingtip test-stand pedestal so standalone nacelle sits cleanly grounded on studio floor!
    const standGeo = makeChamferedBoxGeo(0.24 * scale, 0.08 * scale, 0.24 * scale, 0.012 * scale, 1);
    const standArm = new THREE.CylinderGeometry(0.036 * scale, 0.044 * scale, 0.52 * scale, 12);
    standArm.translate(-0.28 * scale, 0.26 * scale, 0);
    const standCross = new THREE.CylinderGeometry(0.032 * scale, 0.032 * scale, 0.30 * scale, 12);
    standCross.rotateZ(Math.PI / 2);
    standCross.translate(-0.14 * scale, 0.50 * scale, 0);
    standGeo.translate(-0.28 * scale, 0.04 * scale, 0);
    const pedestalGeo = mergeStaticGeometries([standGeo, standArm, standCross]);

    const shroudMat = new THREE.MeshPhysicalMaterial({ color: recipe.materialParams.baseColor, roughness: 0.32, metalness: 0.56, clearcoat: 0.42 });
    const mechMat = new THREE.MeshStandardMaterial({ color: 0x222833, roughness: 0.36, metalness: 0.80 });
    const accentMat = new THREE.MeshStandardMaterial({ color: recipe.materialParams.accentColor, roughness: 0.28, metalness: 0.45 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x161a21, roughness: 0.26, metalness: 0.52 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd6, roughness: 0.20, metalness: 0.90 });
    const plumeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });

    disposables.push(
      built.shroudGeo, built.darkMechGeo, built.accentRingGeo, built.rotorBladeGeo, built.rotorHubGeo, pedestalGeo,
      shroudMat, mechMat, accentMat, bladeMat, hubMat, plumeMat,
    );
    if (built.plumeGeo) disposables.push(built.plumeGeo);

    const root = new THREE.Group();
    root.name = 'vtol_tilt_nacelle_root';

    const standMesh = new THREE.Mesh(pedestalGeo, mechMat);
    standMesh.castShadow = true;
    root.add(standMesh);

    const pivot = new THREE.Group();
    pivot.name = 'nacelle_tilt_pivot';
    pivot.position.set(0, 0.50 * scale, 0);
    pivot.rotation.x = -THREE.MathUtils.degToRad(tiltDeg);

    const shroudMesh = new THREE.Mesh(built.shroudGeo, shroudMat);
    shroudMesh.castShadow = true;
    pivot.add(shroudMesh, new THREE.Mesh(built.darkMechGeo, mechMat), new THREE.Mesh(built.accentRingGeo, accentMat));

    const rotorSpin = new THREE.Group();
    rotorSpin.name = 'nacelle_rotor_spin';
    rotorSpin.position.z = built.rotorCenterZ;
    rotorSpin.add(new THREE.Mesh(built.rotorBladeGeo, bladeMat), new THREE.Mesh(built.rotorHubGeo, hubMat));
    pivot.add(rotorSpin);

    if (built.plumeGeo) {
      const pm = new THREE.Mesh(built.plumeGeo, plumeMat);
      pm.userData.ignoreCollider = true;
      pivot.add(pm);
    }

    root.add(pivot);

    return {
      root,
      needsContinuousLoop: rotorRpm > 0,
      update(_dt, elapsed, explodeM) {
        pivot.position.x = explodeM * 0.65;
        rotorSpin.position.z = built.rotorCenterZ + explodeM * 0.55;
        if (rotorRpm > 0) {
          rotorSpin.rotation.z = elapsed * (rotorRpm / 60) * Math.PI * 2 * 6;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const s = recipe.geometryParams.nacelleScale ?? 1.6;
    return `
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(${(0.25 * s).toFixed(2)}, ${(0.25 * s).toFixed(2)}, ${(0.42 * s).toFixed(2)}, 22, 1, true), primaryMat);
  shroud.position.y = ${(0.45 * s).toFixed(2)};
  root.add(shroud);
  const hub = new THREE.Mesh(new THREE.ConeGeometry(${(0.07 * s).toFixed(2)}, ${(0.18 * s).toFixed(2)}, 14), accentMat);
  hub.position.y = ${(0.55 * s).toFixed(2)};
  root.add(hub);`;
  },
};

export const VTOL_LANDING_GEAR_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'vtol_landing_gear',
  shortLabel: 'Oleo Landing Gear',
  name: 'VTOL Retractable Oleo-Pneumatic Landing Gear & Carbon Skids',
  category: 'Aerospace & VTOL',
  description:
    'Aerospace tricolor landing gear assembly featuring twin-wheel nose & dual-bogie main oleo-pneumatic shock struts, scissor torque links, folding drag braces, treaded rubber tires, or swept carbon utility skids.',
  sliders: [
    { key: 'gearMode', label: 'Type (0=Oleo Shocks 1=Carbon Skids)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'gearDeploy', label: 'Deploy / Retract', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'oleoCompress', label: 'Oleo Shock Travel', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'trackWidth', label: 'Main Gear Track', min: 0.72, max: 1.32, step: 0.04, unit: 'm' },
    { key: 'wheelbaseM', label: 'Gear Wheelbase', min: 0.96, max: 1.60, step: 0.04, unit: 'm' },
    { key: 'legHeight', label: 'Oleo Strut Height', min: 0.30, max: 0.56, step: 0.02, unit: 'm' },
  ],
  presets: [
    {
      id: 'vtol_gear_tricycle_oleo',
      label: 'Tricycle Oleo Shocks',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_landing_gear',
        presetId: 'vtol_gear_tricycle_oleo',
        name: 'Tricycle Oleo-Pneumatic VTOL Gear',
        seed: 9251,
        geometryParams: { gearMode: 0, gearDeploy: 1.0, oleoCompress: 0.15, trackWidth: 1.04, wheelbaseM: 1.28, legHeight: 0.42 },
        baseColor: '#667080',
        accentColor: '#e2e8f0',
        colliderStrategy: 'convex_hull',
        massKg: 185,
        paddingM: 0.01,
      }),
    },
    {
      id: 'vtol_gear_compressed_touchdown',
      label: 'Touchdown Compressed',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_landing_gear',
        presetId: 'vtol_gear_compressed_touchdown',
        name: 'Touchdown Oleo-Compressed VTOL Gear',
        seed: 9252,
        geometryParams: { gearMode: 0, gearDeploy: 1.0, oleoCompress: 0.85, trackWidth: 1.12, wheelbaseM: 1.32, legHeight: 0.44 },
        baseColor: '#4c5564',
        accentColor: '#f59e0b',
        colliderStrategy: 'convex_hull',
        massKg: 195,
        paddingM: 0.01,
      }),
    },
    {
      id: 'vtol_gear_carbon_skids',
      label: 'Carbon Utility Skids',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_landing_gear',
        presetId: 'vtol_gear_carbon_skids',
        name: 'Swept Carbon Utility Landing Skids',
        seed: 9253,
        geometryParams: { gearMode: 1, gearDeploy: 1.0, oleoCompress: 0.0, trackWidth: 1.06, wheelbaseM: 1.36, legHeight: 0.36 },
        baseColor: '#252c36',
        accentColor: '#2563eb',
        colliderStrategy: 'convex_hull',
        massKg: 92,
        paddingM: 0.01,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const gearMode = Math.round(gp.gearMode ?? 0);
    const gearDeploy = gp.gearDeploy ?? 1.0;
    const oleoCompress = gp.oleoCompress ?? 0.15;
    const trackWidth = gp.trackWidth ?? 1.04;
    const wheelbaseM = gp.wheelbaseM ?? 1.28;
    const legHeight = gp.legHeight ?? 0.42;

    const disposables: Array<{ dispose: () => void }> = [];
    const nosePos = new THREE.Vector3(0, legHeight, wheelbaseM * 0.52);
    const mainLeftPos = new THREE.Vector3(trackWidth * 0.5, legHeight, -wheelbaseM * 0.48);
    const mainRightPos = new THREE.Vector3(-trackWidth * 0.5, legHeight, -wheelbaseM * 0.48);

    const built = buildVtolLandingGearParts({
      gearMode,
      nosePos,
      mainLeftPos,
      mainRightPos,
      legHeight,
      gearDeploy,
      oleoCompress,
    });

    // Machined belly keel mounting sub-frame tying nose & main gear stations together
    const keelParts: THREE.BufferGeometry[] = [];
    const keelBeam = makeChamferedBoxGeo(0.12, 0.055, wheelbaseM + 0.14, 0.008, 1);
    keelBeam.translate(0, legHeight + 0.028, 0.02);
    keelParts.push(keelBeam);

    const mainBulkhead = makeChamferedBoxGeo(trackWidth + 0.08, 0.055, 0.14, 0.008, 1);
    mainBulkhead.translate(0, legHeight + 0.028, -wheelbaseM * 0.48);
    keelParts.push(mainBulkhead);
    const keelGeo = mergeStaticGeometries(keelParts);

    const strutMat = new THREE.MeshStandardMaterial({ color: 0x5c6676, roughness: 0.36, metalness: 0.78 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.12, metalness: 0.96 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.86, metalness: 0.06 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xaab4c2, roughness: 0.28, metalness: 0.86 });
    const keelMat = new THREE.MeshStandardMaterial({ color: 0x2e3542, roughness: 0.44, metalness: 0.72 });

    disposables.push(
      built.strutHousingGeo, built.chromeOleoGeo, built.tireRubberGeo, built.rimBrakeGeo, keelGeo,
      strutMat, chromeMat, tireMat, rimMat, keelMat,
    );

    const root = new THREE.Group();
    root.name = 'vtol_landing_gear_root';

    const keelTier = new THREE.Group();
    keelTier.name = 'gear_keel_bulkhead';
    keelTier.add(new THREE.Mesh(keelGeo, keelMat));

    const gearTier = new THREE.Group();
    gearTier.name = 'gear_oleo_bogies';
    const sm = new THREE.Mesh(built.strutHousingGeo, strutMat);
    const tm = new THREE.Mesh(built.tireRubberGeo, tireMat);
    sm.castShadow = true;
    tm.castShadow = true;
    gearTier.add(sm, new THREE.Mesh(built.chromeOleoGeo, chromeMat), tm, new THREE.Mesh(built.rimBrakeGeo, rimMat));

    root.add(keelTier, gearTier);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        keelTier.position.y = explodeM * 0.55;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const track = recipe.geometryParams.trackWidth ?? 1.04;
    const h = recipe.geometryParams.legHeight ?? 0.42;
    return `
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 1.3), secondaryMat);
  keel.position.y = ${h.toFixed(2)};
  root.add(keel);
  for (const sx of [${(-track * 0.5).toFixed(2)}, ${(track * 0.5).toFixed(2)}]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, ${h.toFixed(2)}, 10), primaryMat);
    leg.position.set(sx, ${(h * 0.5).toFixed(2)}, -0.58);
    root.add(leg);
  }`;
  },
};
