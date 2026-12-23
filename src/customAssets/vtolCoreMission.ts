import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { makeCustomRecipe } from './recipeHelper';

export interface VtolTurbineCoreParts {
  casingGeo: THREE.BufferGeometry;
  gearboxMetalGeo: THREE.BufferGeometry;
  exhaustInconelGeo: THREE.BufferGeometry;
  hvAccentGeo: THREE.BufferGeometry;
  compressorShaftLeftGeo: THREE.BufferGeometry;
  compressorShaftRightGeo: THREE.BufferGeometry;
  shaftOffsetX: number;
}

/**
 * Builds the internal Twin-Turboshaft / Hybrid-Electric VTOL Powerplant Core:
 * Twin axial compressors, annular combustors, Inconel exhaust nozzles, central cross-shaft
 * interconnect gearbox (syncs Port/Starboard nacelles), and high-voltage solid-state battery modules.
 * Centered at (0, 0, 0) in local bay space.
 */
export function buildVtolTurbineCoreParts(opts: {
  powerMode: number; // 0 = Hybrid Turboshaft + HV, 1 = Pure Solid-State eVTOL Pack, 2 = Twin Heavy Turboshaft
  wingSpanSyncM: number;
  scale: number;
}): VtolTurbineCoreParts {
  const casingParts: THREE.BufferGeometry[] = [];
  const gearboxParts: THREE.BufferGeometry[] = [];
  const exhaustParts: THREE.BufferGeometry[] = [];
  const hvParts: THREE.BufferGeometry[] = [];
  const shaftLeftParts: THREE.BufferGeometry[] = [];
  const shaftRightParts: THREE.BufferGeometry[] = [];

  const S = opts.scale;
  const engOffsetX = 0.165 * S;
  const engLen = 0.64 * S;

  // 1. Central Interconnect Combining Gearbox (links port & starboard tilt-nacelles!)
  const mainBox = makeChamferedBoxGeo(0.24 * S, 0.16 * S, 0.24 * S, 0.018 * S, 1);
  mainBox.translate(0, 0.05 * S, 0.16 * S);
  gearboxParts.push(mainBox);

  // Transverse titanium cross-shaft torque tube spanning out toward wing nacelles
  const crossLen = Math.min(2.4, Math.max(0.75 * S, opts.wingSpanSyncM * 0.72));
  const crossShaft = new THREE.CylinderGeometry(0.022 * S, 0.022 * S, crossLen, 12);
  crossShaft.rotateZ(Math.PI / 2);
  crossShaft.translate(0, 0.08 * S, 0.16 * S);
  gearboxParts.push(crossShaft);

  // Splined coupling collars along interconnect cross-shaft
  for (const cx of [-crossLen * 0.34, 0, crossLen * 0.34]) {
    const collar = new THREE.CylinderGeometry(0.036 * S, 0.036 * S, 0.048 * S, 10);
    collar.rotateZ(Math.PI / 2);
    collar.translate(cx, 0.08 * S, 0.16 * S);
    hvParts.push(collar);
  }

  // 2. Twin Axial Turboshaft Cores (or Twin High-Output eVTOL Inverter/Motor Pods)
  for (const sgn of [-1, 1] as const) {
    const ex = sgn * engOffsetX;
    const shaftTarget = sgn > 0 ? shaftLeftParts : shaftRightParts;

    if (opts.powerMode !== 1) {
      // Sculpted titanium outer turbine casing (can go semi-transparent in X-Ray mode!)
      const casing = new THREE.CylinderGeometry(0.095 * S, 0.105 * S, engLen, 16);
      casing.rotateX(Math.PI / 2);
      casing.translate(ex, 0.04 * S, -0.06 * S);
      casingParts.push(casing);

      // Intake compressor bellmouth flange
      const intakeRing = new THREE.TorusGeometry(0.095 * S, 0.014 * S, 8, 16);
      intakeRing.translate(ex, 0.04 * S, -0.06 * S + engLen * 0.5);
      gearboxParts.push(intakeRing);

      // Heat-blued Inconel angled exhaust diffuser nozzle
      const nozzle = new THREE.CylinderGeometry(0.072 * S, 0.088 * S, 0.22 * S, 14);
      nozzle.rotateX(Math.PI / 2);
      nozzle.rotateY(sgn * 0.22);
      nozzle.translate(ex + sgn * 0.03 * S, 0.04 * S, -0.06 * S - engLen * 0.5 - 0.08 * S);
      exhaustParts.push(nozzle);

      // Internal spinning rotor shaft + 4 axial compressor blisk wheels (centered locally on X=0 for spin!)
      const coreShaft = new THREE.CylinderGeometry(0.018 * S, 0.018 * S, engLen * 0.92, 10);
      coreShaft.rotateX(Math.PI / 2);
      coreShaft.translate(0, 0, -0.06 * S);
      shaftTarget.push(coreShaft);

      for (let st = 0; st < 4; st++) {
        const sz = 0.16 * S - st * 0.13 * S;
        const discR = (0.076 - st * 0.004) * S;
        const disc = new THREE.CylinderGeometry(discR, discR, 0.022 * S, 14);
        disc.rotateX(Math.PI / 2);
        disc.translate(0, 0, sz);
        shaftTarget.push(disc);

        for (let b = 0; b < 6; b++) {
          const a = (b / 6) * Math.PI * 2;
          const fin = makeChamferedBoxGeo(discR * 1.9, 0.010 * S, 0.024 * S, 0.002 * S, 1);
          fin.rotateZ(a);
          fin.translate(0, 0, sz);
          shaftTarget.push(fin);
        }
      }
    } else {
      // Pure eVTOL Dual SiC Power Inverter & Liquid-Cooled Motor Drive Modules
      const inv = makeChamferedBoxGeo(0.18 * S, 0.13 * S, engLen * 0.84, 0.016 * S, 1);
      inv.translate(ex, 0.04 * S, -0.04 * S);
      casingParts.push(inv);

      const coreRotor = new THREE.CylinderGeometry(0.055 * S, 0.055 * S, engLen * 0.55, 12);
      coreRotor.rotateX(Math.PI / 2);
      coreRotor.translate(0, 0, -0.04 * S);
      shaftTarget.push(coreRotor);
    }
  }

  // 3. Solid-State High-Voltage Battery Bank + Orange HV Busbars + Finned Thermal Radiator
  if (opts.powerMode !== 2) {
    const packW = 0.44 * S;
    const packH = 0.10 * S;
    const packL = 0.58 * S;
    const hvPack = makeChamferedBoxGeo(packW, packH, packL, 0.014 * S, 1);
    hvPack.translate(0, -0.10 * S, -0.04 * S);
    gearboxParts.push(hvPack);

    // Dual safety-orange 800V high-voltage armored conduit busbars
    for (const bx of [-0.14 * S, 0.14 * S]) {
      const bus = new THREE.CylinderGeometry(0.014 * S, 0.014 * S, packL * 1.05, 8);
      bus.rotateX(Math.PI / 2);
      bus.translate(bx, -0.04 * S, -0.02 * S);
      hvParts.push(bus);
    }

    // Aluminum thermal cooling radiator fin bank on aft bulkhead
    for (let f = 0; f < 6; f++) {
      const fx = (-0.16 + f * 0.064) * S;
      const fin = makeChamferedBoxGeo(0.014 * S, 0.11 * S, 0.06 * S, 0.002 * S, 1);
      fin.translate(fx, -0.10 * S, -0.35 * S);
      exhaustParts.push(fin);
    }
  } else {
    // Heavy Twin Turboshaft: Auxiliary Titanium Fuel Manifold & Hydraulic Accumulator Spheres
    for (const sgn of [-1, 1]) {
      const accum = new THREE.SphereGeometry(0.075 * S, 14, 10);
      accum.translate(sgn * 0.12 * S, -0.09 * S, -0.10 * S);
      hvParts.push(accum);
    }
    const sump = makeChamferedBoxGeo(0.36 * S, 0.08 * S, 0.48 * S, 0.012 * S, 1);
    sump.translate(0, -0.12 * S, -0.04 * S);
    gearboxParts.push(sump);
  }

  return {
    casingGeo: mergeStaticGeometries(casingParts),
    gearboxMetalGeo: mergeStaticGeometries(gearboxParts),
    exhaustInconelGeo: exhaustParts.length > 0 ? mergeStaticGeometries(exhaustParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004),
    hvAccentGeo: mergeStaticGeometries(hvParts),
    compressorShaftLeftGeo: mergeStaticGeometries(shaftLeftParts),
    compressorShaftRightGeo: mergeStaticGeometries(shaftRightParts),
    shaftOffsetX: engOffsetX,
  };
}

export interface VtolMissionPodParts {
  turretBodyGeo: THREE.BufferGeometry;
  lensSapphireGeo: THREE.BufferGeometry;
  satcomRadomeGeo: THREE.BufferGeometry;
  payloadPodGeo: THREE.BufferGeometry;
  accentGeo: THREE.BufferGeometry;
}

/**
 * Builds the Chin EO/IR FLIR Gimbal Turret, Dorsal SATCOM Radome + Blade Antennas,
 * and Stub Pylon Mission Payloads (0=Rescue Hoist & Medevac, 1=Aux Drop Tanks, 2=Tactical Sensor/Rocket Pods).
 */
export function buildVtolMissionPodParts(opts: {
  payloadMode: number; // 0 = Rescue Hoist & Medevac, 1 = Aux Drop Tanks, 2 = Tactical Pods
  chinPos: THREE.Vector3;
  satcomPos: THREE.Vector3;
  pylonLeftPos: THREE.Vector3;
  pylonRightPos: THREE.Vector3;
  pylonStrutHeight?: number;
  turretYawDeg: number;
  scale: number;
}): VtolMissionPodParts {
  const turretParts: THREE.BufferGeometry[] = [];
  const lensParts: THREE.BufferGeometry[] = [];
  const satcomParts: THREE.BufferGeometry[] = [];
  const payloadParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  const S = opts.scale;
  const yawRad = THREE.MathUtils.degToRad(opts.turretYawDeg);
  const strutH = opts.pylonStrutHeight ?? 0.145;

  // 1. Chin-Mounted 2-Axis EO/IR FLIR Optical Gimbal Ball (tall upper fairing collar embeds deep into sloped nose chin!)
  const tBase = new THREE.CylinderGeometry(0.068 * S, 0.092 * S, 0.115 * S, 14);
  tBase.translate(opts.chinPos.x, opts.chinPos.y + 0.022 * S, opts.chinPos.z);
  turretParts.push(tBase);

  const gimbalXform = new THREE.Matrix4().compose(
    new THREE.Vector3(opts.chinPos.x, opts.chinPos.y - 0.095 * S, opts.chinPos.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawRad, 0)),
    new THREE.Vector3(1, 1, 1),
  );

  const ball = new THREE.SphereGeometry(0.082 * S, 16, 12);
  ball.applyMatrix4(gimbalXform);
  turretParts.push(ball);

  // Side azimuth gimbal yoke arms reaching up into the tBase collar
  for (const sgn of [-1, 1]) {
    const yoke = makeChamferedBoxGeo(0.022 * S, 0.105 * S, 0.048 * S, 0.004 * S, 1);
    yoke.translate(sgn * 0.084 * S, 0.036 * S, 0);
    yoke.applyMatrix4(gimbalXform);
    turretParts.push(yoke);
  }

  // Forward multi-spectral sapphire optical apertures (FLIR + Daylight Telephoto + Laser Designator)
  const apertureSpecs: Array<[number, number, number]> = [
    [-0.026 * S, 0.012 * S, 0.024 * S],
    [0.028 * S, 0.012 * S, 0.020 * S],
    [0, -0.024 * S, 0.015 * S],
  ];
  for (const [lx, ly, lr] of apertureSpecs) {
    const bezel = new THREE.CylinderGeometry(lr * 1.15, lr * 1.2, 0.024 * S, 12);
    bezel.rotateX(Math.PI / 2);
    bezel.translate(lx, ly, 0.074 * S);
    bezel.applyMatrix4(gimbalXform);
    turretParts.push(bezel);

    const lens = new THREE.CylinderGeometry(lr * 0.92, lr * 0.92, 0.012 * S, 12);
    lens.rotateX(Math.PI / 2);
    lens.translate(lx, ly, 0.084 * S);
    lens.applyMatrix4(gimbalXform);
    lensParts.push(lens);
  }

  // 2. Dorsal Conformal SATCOM Radome Blister + Swept VHF/UHF Blade Antennas seated flush into dorsal spine
  const radome = new THREE.SphereGeometry(0.14 * S, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  radome.scale(1.15, 0.46, 1.85);
  radome.translate(opts.satcomPos.x, opts.satcomPos.y, opts.satcomPos.z);
  satcomParts.push(radome);

  for (const azOff of [-0.26 * S, 0.24 * S]) {
    const blade = makeChamferedBoxGeo(0.010 * S, 0.13 * S, 0.065 * S, 0.002 * S, 1);
    blade.rotateX(-0.28);
    blade.translate(opts.satcomPos.x, opts.satcomPos.y + 0.048 * S, opts.satcomPos.z + azOff);
    turretParts.push(blade);
  }

  // 3. Swept Vertical Underwing Stores Pylons + Sway-Brace Racks + Mission Payloads (bolted straight up into main wing!)
  const pylons: Array<{ pos: THREE.Vector3; side: 1 | -1 }> = [
    { pos: opts.pylonLeftPos, side: 1 },
    { pos: opts.pylonRightPos, side: -1 },
  ];

  for (const { pos, side } of pylons) {
    // Vertical aerofoil stores pylon spanning from stores ejector rack up into main wing spar
    const pylonFullH = strutH + 0.022;
    const vPylon = makeChamferedBoxGeo(0.046 * S, pylonFullH, 0.21 * S, 0.010 * S, 1);
    vPylon.translate(pos.x, pos.y + pylonFullH * 0.5, pos.z);
    turretParts.push(vPylon);

    // Stores ejector rack & sway braces
    const rack = makeChamferedBoxGeo(0.068 * S, 0.048 * S, 0.28 * S, 0.008 * S, 1);
    rack.translate(pos.x, pos.y + 0.005 * S, pos.z);
    turretParts.push(rack);

    if (opts.payloadMode === 0) {
      // Rescue Hoist Drum (port) & Medevac Equipment Pod (starboard)
      if (side > 0) {
        const hoistBody = new THREE.CylinderGeometry(0.068 * S, 0.068 * S, 0.28 * S, 14);
        hoistBody.rotateX(Math.PI / 2);
        hoistBody.translate(pos.x, pos.y - 0.07 * S, pos.z);
        payloadParts.push(hoistBody);

        const hookRing = new THREE.TorusGeometry(0.026 * S, 0.007 * S, 6, 14);
        hookRing.translate(pos.x, pos.y - 0.16 * S, pos.z + 0.06 * S);
        accentParts.push(hookRing);
      } else {
        const medPod = makeChamferedBoxGeo(0.14 * S, 0.14 * S, 0.44 * S, 0.028 * S, 2);
        medPod.translate(pos.x, pos.y - 0.08 * S, pos.z);
        payloadParts.push(medPod);

        const stripe = makeChamferedBoxGeo(0.148 * S, 0.032 * S, 0.14 * S, 0.004 * S, 1);
        stripe.translate(pos.x, pos.y - 0.08 * S, pos.z);
        accentParts.push(stripe);
      }
    } else if (opts.payloadMode === 1) {
      // Streamlined Auxiliary Range Fuel Drop Tanks with tail fins
      const tankCyl = new THREE.CylinderGeometry(0.072 * S, 0.072 * S, 0.48 * S, 16);
      tankCyl.rotateX(Math.PI / 2);
      tankCyl.translate(pos.x, pos.y - 0.08 * S, pos.z);
      payloadParts.push(tankCyl);

      const noseCone = new THREE.ConeGeometry(0.072 * S, 0.16 * S, 16);
      noseCone.rotateX(Math.PI / 2);
      noseCone.translate(pos.x, pos.y - 0.08 * S, pos.z + 0.32 * S);
      payloadParts.push(noseCone);

      const tailCone = new THREE.ConeGeometry(0.072 * S, 0.14 * S, 16);
      tailCone.rotateX(-Math.PI / 2);
      tailCone.translate(pos.x, pos.y - 0.08 * S, pos.z - 0.31 * S);
      payloadParts.push(tailCone);

      const band = new THREE.CylinderGeometry(0.075 * S, 0.075 * S, 0.05 * S, 16);
      band.rotateX(Math.PI / 2);
      band.translate(pos.x, pos.y - 0.08 * S, pos.z + 0.12 * S);
      accentParts.push(band);
    } else {
      // Tactical 7-Tube Sensor / Rocket Launch Pod
      const podTube = new THREE.CylinderGeometry(0.088 * S, 0.088 * S, 0.52 * S, 16);
      podTube.rotateX(Math.PI / 2);
      podTube.translate(pos.x, pos.y - 0.08 * S, pos.z);
      payloadParts.push(podTube);

      // Front multi-cell emitter ring
      const frontRing = new THREE.TorusGeometry(0.082 * S, 0.012 * S, 8, 16);
      frontRing.translate(pos.x, pos.y - 0.08 * S, pos.z + 0.255 * S);
      accentParts.push(frontRing);
    }
  }

  return {
    turretBodyGeo: mergeStaticGeometries(turretParts),
    lensSapphireGeo: mergeStaticGeometries(lensParts),
    satcomRadomeGeo: mergeStaticGeometries(satcomParts),
    payloadPodGeo: mergeStaticGeometries(payloadParts),
    accentGeo: accentParts.length > 0 ? mergeStaticGeometries(accentParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004),
  };
}

export const VTOL_TURBINE_CORE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'vtol_turbine_core',
  shortLabel: 'Turboshaft / Hybrid Core',
  name: 'VTOL Twin-Turboshaft Interconnect Gearbox & HV Hybrid Core',
  category: 'Aerospace & VTOL',
  description:
    'Internal VTOL propulsion core with twin axial turboshafts, spinning 4-stage compressor blisks, cross-shaft interconnect gearbox, Inconel exhausts, solid-state 800V battery pack, and semi-transparent X-Ray casing.',
  sliders: [
    { key: 'powerMode', label: 'Core (0=Hybrid 1=eVTOL 2=TwinJet)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'casingXray', label: 'Semi-Transparent Casing', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'spoolRpm', label: 'Turbine Spool Speed', min: 0, max: 60, step: 5, unit: 'krpm' },
    { key: 'crossShaftSpan', label: 'Interconnect Shaft Span', min: 0.9, max: 2.1, step: 0.1, unit: 'm' },
    { key: 'exhaustFinish', label: 'Nozzle (0=Inconel 1=Ti 2=Blued)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'coreScale', label: 'Display Scale', min: 1.0, max: 2.0, step: 0.1, unit: 'x' },
  ],
  presets: [
    {
      id: 'vtol_core_hybrid_xray',
      label: 'Hybrid Core (X-Ray)',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_turbine_core',
        presetId: 'vtol_core_hybrid_xray',
        name: 'Hybrid Turboshaft & 800V VTOL Core',
        seed: 9301,
        geometryParams: { powerMode: 0, casingXray: 0.65, spoolRpm: 35, crossShaftSpan: 1.4, coreScale: 1.6 },
        baseColor: '#7b8798',
        accentColor: '#f97316',
        colliderStrategy: 'convex_hull',
        massKg: 420,
        paddingM: 0.01,
      }),
    },
    {
      id: 'vtol_core_evtol_pack',
      label: 'Pure eVTOL 800V Pack',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_turbine_core',
        presetId: 'vtol_core_evtol_pack',
        name: 'Solid-State 800V eVTOL Power Core',
        seed: 9302,
        geometryParams: { powerMode: 1, casingXray: 0.35, spoolRpm: 25, crossShaftSpan: 1.3, coreScale: 1.6 },
        baseColor: '#cbd5e1',
        accentColor: '#f97316',
        colliderStrategy: 'convex_hull',
        massKg: 510,
        paddingM: 0.01,
      }),
    },
    {
      id: 'vtol_core_heavy_twin',
      label: 'Heavy Twin Turboshaft',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_turbine_core',
        presetId: 'vtol_core_heavy_twin',
        name: 'Heavy Twin-Turboshaft Interconnect Core',
        seed: 9303,
        geometryParams: { powerMode: 2, casingXray: 0.72, spoolRpm: 45, crossShaftSpan: 1.7, coreScale: 1.5 },
        baseColor: '#64748b',
        accentColor: '#eab308',
        colliderStrategy: 'convex_hull',
        massKg: 480,
        paddingM: 0.01,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const powerMode = Math.round(gp.powerMode ?? 0);
    const casingXray = THREE.MathUtils.clamp(gp.casingXray ?? 0.65, 0, 1);
    const spoolRpm = gp.spoolRpm ?? 35;
    const crossShaftSpan = gp.crossShaftSpan ?? 1.4;
    const coreScale = gp.coreScale ?? 1.6;

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildVtolTurbineCoreParts({ powerMode, wingSpanSyncM: crossShaftSpan, scale: coreScale });

    const casingMat = new THREE.MeshPhysicalMaterial({
      color: 0x8b97a8,
      roughness: 0.24,
      metalness: 0.86,
      clearcoat: 0.5,
      transparent: casingXray > 0.04,
      opacity: 1 - casingXray * 0.72,
      depthWrite: casingXray <= 0.04,
    });
    const gearboxMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.36, metalness: 0.82 });
    const exhaustFinish = Math.round(gp.exhaustFinish ?? 0);
    const exhaustColors = [0x7b6d62, 0x9aa4b2, 0x4f6088];
    const inconelMat = new THREE.MeshStandardMaterial({ color: exhaustColors[exhaustFinish] ?? 0x7b6d62, roughness: 0.28, metalness: 0.90 });
    const hvMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.34, metalness: 0.25 });
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xd8e2ef, roughness: 0.16, metalness: 0.95 });

    disposables.push(
      built.casingGeo, built.gearboxMetalGeo, built.exhaustInconelGeo, built.hvAccentGeo,
      built.compressorShaftLeftGeo, built.compressorShaftRightGeo,
      casingMat, gearboxMat, inconelMat, hvMat, shaftMat,
    );

    const root = new THREE.Group();
    root.name = 'vtol_turbine_core_root';

    const coreTier = new THREE.Group();
    coreTier.name = 'turbine_gearbox_block';
    coreTier.position.y = 0.28 * coreScale;
    const gm = new THREE.Mesh(built.gearboxMetalGeo, gearboxMat);
    gm.castShadow = true;
    coreTier.add(gm, new THREE.Mesh(built.exhaustInconelGeo, inconelMat), new THREE.Mesh(built.hvAccentGeo, hvMat));

    const casingTier = new THREE.Group();
    casingTier.name = 'turbine_outer_shroud';
    casingTier.position.y = 0.28 * coreScale;
    casingTier.add(new THREE.Mesh(built.casingGeo, casingMat));

    const shaftLeft = new THREE.Group();
    shaftLeft.name = 'turbine_compressor_port';
    shaftLeft.position.set(built.shaftOffsetX, 0.32 * coreScale, 0);
    shaftLeft.add(new THREE.Mesh(built.compressorShaftLeftGeo, shaftMat));

    const shaftRight = new THREE.Group();
    shaftRight.name = 'turbine_compressor_stbd';
    shaftRight.position.set(-built.shaftOffsetX, 0.32 * coreScale, 0);
    shaftRight.add(new THREE.Mesh(built.compressorShaftRightGeo, shaftMat));

    root.add(coreTier, shaftLeft, shaftRight, casingTier);

    const baseCasingY = casingTier.position.y;

    return {
      root,
      needsContinuousLoop: spoolRpm > 0,
      update(_dt, elapsed, explodeM) {
        casingTier.position.y = baseCasingY + explodeM * 0.65;
        if (spoolRpm > 0) {
          const ang = elapsed * (spoolRpm / 60) * Math.PI * 2 * 5;
          shaftLeft.rotation.z = ang;
          shaftRight.rotation.z = -ang;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const s = recipe.geometryParams.coreScale ?? 1.6;
    return `
  const box = new THREE.Mesh(new THREE.BoxGeometry(${(0.32 * s).toFixed(2)}, ${(0.22 * s).toFixed(2)}, ${(0.56 * s).toFixed(2)}), secondaryMat);
  box.position.y = ${(0.18 * s).toFixed(2)};
  root.add(box);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 10), primaryMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.y = ${(0.28 * s).toFixed(2)};
  root.add(shaft);`;
  },
};

export const VTOL_MISSION_POD_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'vtol_mission_pod',
  shortLabel: 'FLIR Turret & Payload Pods',
  name: 'VTOL EO/IR FLIR Gimbal Turret, SATCOM Radome & Mission Payloads',
  category: 'Aerospace & VTOL',
  description:
    'Modular aerospace mission avionics & payload suite featuring a 2-axis chin EO/IR FLIR optical gimbal ball, dorsal SATCOM radome + VHF blade antennas, and stub-pylon Rescue Hoist / Aux Fuel Tanks / Tactical Pods.',
  sliders: [
    { key: 'payloadMode', label: 'Payload (0=Rescue 1=Tanks 2=Tactical)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'turretYawDeg', label: 'FLIR Gimbal Azimuth', min: -75, max: 75, step: 5, unit: '°' },
    { key: 'pylonSpan', label: 'Pylon Spread', min: 0.36, max: 0.62, step: 0.02, unit: 'm' },
    { key: 'satcomHeight', label: 'SATCOM Radome Lift', min: 0.38, max: 0.56, step: 0.02, unit: 'm' },
    { key: 'podScale', label: 'Display Scale', min: 1.0, max: 2.0, step: 0.1, unit: 'x' },
    { key: 'accentTone', label: 'Accent (0=Rescue 1=Amber 2=Cobalt)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'vtol_mission_rescue',
      label: 'Search & Rescue Suite',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_mission_pod',
        presetId: 'vtol_mission_rescue',
        name: 'VTOL Search & Rescue FLIR + Hoist Suite',
        seed: 9351,
        geometryParams: { payloadMode: 0, turretYawDeg: 20, podScale: 1.5, accentTone: 0 },
        baseColor: '#e2e8f0',
        accentColor: '#dc2626',
        colliderStrategy: 'convex_hull',
        massKg: 140,
        paddingM: 0.01,
      }),
    },
    {
      id: 'vtol_mission_ferry_tanks',
      label: 'Long-Range Ferry Tanks',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_mission_pod',
        presetId: 'vtol_mission_ferry_tanks',
        name: 'VTOL Long-Range Drop Tanks & SATCOM',
        seed: 9352,
        geometryParams: { payloadMode: 1, turretYawDeg: -15, podScale: 1.5, accentTone: 1 },
        baseColor: '#475569',
        accentColor: '#f59e0b',
        colliderStrategy: 'convex_hull',
        massKg: 210,
        paddingM: 0.01,
      }),
    },
    {
      id: 'vtol_mission_tactical',
      label: 'Tactical Recon Pods',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_mission_pod',
        presetId: 'vtol_mission_tactical',
        name: 'VTOL Tactical Recon FLIR & Sensor Pods',
        seed: 9353,
        geometryParams: { payloadMode: 2, turretYawDeg: 0, podScale: 1.5, accentTone: 2 },
        baseColor: '#3f4956',
        accentColor: '#2563eb',
        colliderStrategy: 'convex_hull',
        massKg: 195,
        paddingM: 0.01,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const payloadMode = Math.round(gp.payloadMode ?? 0);
    const turretYawDeg = gp.turretYawDeg ?? 20;
    const pylonSpan = gp.pylonSpan ?? 0.46;
    const satcomHeight = gp.satcomHeight ?? 0.44;
    const scale = gp.podScale ?? 1.5;
    const accentTone = Math.round(gp.accentTone ?? 0);

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildVtolMissionPodParts({
      payloadMode,
      chinPos: new THREE.Vector3(0, 0.24 * scale, 0.42 * scale),
      satcomPos: new THREE.Vector3(0, satcomHeight * scale, -0.18 * scale),
      pylonLeftPos: new THREE.Vector3(pylonSpan * scale, 0.26 * scale, 0),
      pylonRightPos: new THREE.Vector3(-pylonSpan * scale, 0.26 * scale, 0),
      turretYawDeg,
      scale,
    });

    // Display rack frame connecting chin FLIR, dorsal SATCOM, and stub pylons cleanly
    const rackSpine = makeChamferedBoxGeo(0.14 * scale, 0.08 * scale, 0.72 * scale, 0.012 * scale, 1);
    rackSpine.translate(0, 0.28 * scale, 0.12 * scale);
    const rackPillar = makeChamferedBoxGeo(0.12 * scale, 0.18 * scale, 0.18 * scale, 0.012 * scale, 1);
    rackPillar.translate(0, 0.36 * scale, -0.16 * scale);
    const rackGeo = mergeStaticGeometries([rackSpine, rackPillar]);

    const accentColors = [0xdc2626, 0xf59e0b, 0x2563eb];
    const turretMat = new THREE.MeshStandardMaterial({ color: 0x232934, roughness: 0.38, metalness: 0.78 });
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x0a2e4a, emissive: 0x0ea5e9, emissiveIntensity: 0.45, roughness: 0.06, metalness: 0.2, clearcoat: 1.0 });
    const satcomMat = new THREE.MeshPhysicalMaterial({ color: 0xe6ecf5, roughness: 0.26, metalness: 0.12, clearcoat: 0.5 });
    const payloadMat = new THREE.MeshStandardMaterial({ color: recipe.materialParams.baseColor, roughness: 0.36, metalness: 0.52 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColors[accentTone] ?? 0xdc2626, roughness: 0.32, metalness: 0.35 });

    disposables.push(
      built.turretBodyGeo, built.lensSapphireGeo, built.satcomRadomeGeo, built.payloadPodGeo, built.accentGeo, rackGeo,
      turretMat, lensMat, satcomMat, payloadMat, accentMat,
    );

    const root = new THREE.Group();
    root.name = 'vtol_mission_pod_root';

    const avionicsTier = new THREE.Group();
    avionicsTier.name = 'mission_flir_satcom';
    const tm = new THREE.Mesh(built.turretBodyGeo, turretMat);
    tm.castShadow = true;
    avionicsTier.add(tm, new THREE.Mesh(rackGeo, turretMat), new THREE.Mesh(built.lensSapphireGeo, lensMat), new THREE.Mesh(built.satcomRadomeGeo, satcomMat));

    const payloadTier = new THREE.Group();
    payloadTier.name = 'mission_pylon_payloads';
    const pm = new THREE.Mesh(built.payloadPodGeo, payloadMat);
    pm.castShadow = true;
    payloadTier.add(pm, new THREE.Mesh(built.accentGeo, accentMat));

    root.add(avionicsTier, payloadTier);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        payloadTier.position.y = -explodeM * 0.45;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const s = recipe.geometryParams.podScale ?? 1.5;
    return `
  const ball = new THREE.Mesh(new THREE.SphereGeometry(${(0.09 * s).toFixed(2)}, 14, 10), primaryMat);
  ball.position.set(0, ${(0.18 * s).toFixed(2)}, ${(0.36 * s).toFixed(2)});
  root.add(ball);
  for (const sx of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(${(0.08 * s).toFixed(2)}, ${(0.08 * s).toFixed(2)}, ${(0.48 * s).toFixed(2)}, 14), secondaryMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(sx * ${(0.42 * s).toFixed(2)}, ${(0.18 * s).toFixed(2)}, 0);
    root.add(pod);
  }`;
  },
};
