import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeCustomRecipe } from './recipeHelper';
import {
  getVtolHullEnvelopeStations,
  sampleVtolHullAtZ,
  solveVtolHardpoints,
} from './vtolHardpoints';
import {
  buildVtolFuselageParts,
  buildVtolWingEmpennageParts,
  createVtolAvionicsTexture,
} from './vtolFuselageWing';
import {
  buildVtolLandingGearParts,
  buildVtolTiltNacelleParts,
} from './vtolNacelleGear';
import {
  buildVtolMissionPodParts,
  buildVtolTurbineCoreParts,
} from './vtolCoreMission';

/**
 * Parametric VTOL Aircraft — Complete assembled aerospace studio rig uniting all 6 modular sub-assemblies:
 *  1. Multi-station stealth composite fuselage, glass MFD cockpit & hydraulic cargo ramp
 *  2. NACA-2412 swept main wing box, flaperons, optional forward canards & V/T/H-Tail empennage
 *  3. Synchronized vectoring Tilt-Rotor / Shrouded Ducted-Fan Nacelles (0° Cruise -> 90° Vertical Hover)
 *  4. Retractable Tricycle Oleo-Pneumatic Shock Landing Gear or Swept Carbon Utility Skids
 *  5. Internal Twin-Turboshaft / 800V Hybrid Interconnect Power Core (revealed in X-Ray / Explode)
 *  6. Chin EO/IR FLIR Gimbal Turret, Dorsal SATCOM Radome & Mission Payload Pylons
 */
export const VTOL_AIRCRAFT_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'vtol_aircraft_v2',
  shortLabel: 'Parametric VTOL Aircraft',
  name: 'Parametric Tilt-Rotor / Ducted-Fan VTOL Aircraft',
  category: 'Aerospace & VTOL',
  description:
    'Complete modular VTOL aircraft assembling composite fuselage & cargo ramp, NACA-2412 wings & V/T/H-tail, vectoring tilt-nacelles (ducted fan or open proprotor), retractable oleo shock landing gear, internal turboshaft/hybrid core, and FLIR mission pods.',
  sliders: [
    {
      key: 'airframeStyle',
      label: 'Airframe Class',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Tiltfan' },
        { value: 1, label: 'eVTOL' },
        { value: 2, label: 'Tiltrotor' },
        { value: 3, label: 'STOVL' },
      ],
    },
    { key: 'nacelleTiltDeg', label: 'Nacelle / 3BSM Tilt (0=Cruise 90=Hover)', min: 0, max: 95, step: 5, unit: '°' },
    {
      key: 'tailConfig',
      label: 'Tail Configuration',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'V-Tail' },
        { value: 1, label: 'T-Tail' },
        { value: 2, label: 'H-Tail' },
      ],
    },
    {
      key: 'liveryTone',
      label: 'Livery',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Slate' },
        { value: 1, label: 'White' },
        { value: 2, label: 'Olive' },
        { value: 3, label: 'SAR' },
      ],
    },
    { key: 'gearDeploy', label: 'Landing Gear Deploy', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'rampOpen', label: 'Cargo Ramp / LiftFan Door', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'fuselageXray', label: 'Hull X-Ray Cutaway', min: 0, max: 1, step: 0.1, unit: 'x' },
    { key: 'rotorRpm', label: 'Rotor / LiftFan Spin', min: 0, max: 60, step: 5, unit: 'rpm' },
  ],
  presets: [
    {
      id: 'vtol_tactical_tiltfan',
      label: 'Tactical Twin-Tiltfan',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_aircraft_v2',
        presetId: 'vtol_tactical_tiltfan',
        name: 'Tactical Twin-Tiltfan VTOL Dropship',
        seed: 9001,
        geometryParams: {
          airframeStyle: 0,
          nacelleTiltDeg: 75,
          tailConfig: 0,
          liveryTone: 0,
          gearDeploy: 1.0,
          rampOpen: 0.78,
          fuselageXray: 0,
          rotorRpm: 35,
        },
        baseColor: '#3c4554',
        accentColor: '#f59e0b',
        colliderStrategy: 'convex_hull',
        massKg: 6400,
        paddingM: 0.015,
        vrmAnchors: solveVtolHardpoints({
          airframeStyle: 0,
          wingspanM: 2.74,
          fuselageLenM: 2.76,
          tailConfig: 0,
          gearMode: 0,
          gearDeploy: 1.0,
        }).vrmAnchors,
      }),
    },
    {
      id: 'vtol_quad_evtol',
      label: 'Urban Quad eVTOL',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_aircraft_v2',
        presetId: 'vtol_quad_evtol',
        name: 'Urban Quad-Tilt eVTOL Air Taxi',
        seed: 9002,
        geometryParams: {
          airframeStyle: 1,
          nacelleTiltDeg: 85,
          tailConfig: 1,
          liveryTone: 1,
          gearDeploy: 1.0,
          rampOpen: 0.0,
          fuselageXray: 0,
          rotorRpm: 40,
        },
        baseColor: '#edf2f8',
        accentColor: '#2563eb',
        colliderStrategy: 'convex_hull',
        massKg: 2650,
        paddingM: 0.015,
        vrmAnchors: solveVtolHardpoints({
          airframeStyle: 1,
          wingspanM: 2.68,
          fuselageLenM: 2.52,
          tailConfig: 1,
          gearMode: 1,
          gearDeploy: 1.0,
        }).vrmAnchors,
      }),
    },
    {
      id: 'vtol_heavy_gunship',
      label: 'Heavy Assault Tiltrotor',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_aircraft_v2',
        presetId: 'vtol_heavy_gunship',
        name: 'Heavy Assault Proprotor VTOL',
        seed: 9003,
        geometryParams: {
          airframeStyle: 2,
          nacelleTiltDeg: 90,
          tailConfig: 2,
          liveryTone: 2,
          gearDeploy: 1.0,
          rampOpen: 0.75,
          fuselageXray: 0.3,
          rotorRpm: 30,
        },
        baseColor: '#4b5643',
        accentColor: '#eab308',
        colliderStrategy: 'convex_hull',
        massKg: 9800,
        paddingM: 0.015,
        vrmAnchors: solveVtolHardpoints({
          airframeStyle: 2,
          wingspanM: 2.86,
          fuselageLenM: 2.94,
          tailConfig: 2,
          gearMode: 0,
          gearDeploy: 1.0,
        }).vrmAnchors,
      }),
    },
    {
      id: 'vtol_stovl_3bsm_jet',
      label: 'STOVL 3BSM LiftFan Jet',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_aircraft_v2',
        presetId: 'vtol_stovl_3bsm_jet',
        name: 'STOVL 3BSM Swivel-Nozzle & LiftFan Jet',
        seed: 9004,
        geometryParams: {
          airframeStyle: 3,
          nacelleTiltDeg: 85,
          tailConfig: 0,
          liveryTone: 0,
          gearDeploy: 1.0,
          rampOpen: 0.9,
          fuselageXray: 0,
          rotorRpm: 45,
        },
        baseColor: '#2c333f',
        accentColor: '#f97316',
        colliderStrategy: 'convex_hull',
        massKg: 14700,
        paddingM: 0.015,
        vrmAnchors: solveVtolHardpoints({
          airframeStyle: 3,
          wingspanM: 2.48,
          fuselageLenM: 3.04,
          tailConfig: 0,
          gearMode: 0,
          gearDeploy: 1.0,
        }).vrmAnchors,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const airframeStyle = Math.round(gp.airframeStyle ?? 0); // 0=Tiltfan, 1=Quad eVTOL, 2=Heavy Gunship, 3=STOVL 3BSM
    const nacelleTiltDeg = gp.nacelleTiltDeg ?? 75;
    const tailConfig = Math.round(gp.tailConfig ?? 0);
    const liveryTone = Math.round(gp.liveryTone ?? 0);
    const gearDeploy = THREE.MathUtils.clamp(gp.gearDeploy ?? 1.0, 0, 1);
    const rampOpen = THREE.MathUtils.clamp(gp.rampOpen ?? 0.78, 0, 1);
    const fuselageXray = THREE.MathUtils.clamp(gp.fuselageXray ?? 0, 0, 1);
    const rotorRpm = gp.rotorRpm ?? 35;

    const disposables: Array<{ dispose: () => void }> = [];

    const gearMode = airframeStyle === 1 ? 1 : 0;
    const wingspanM = airframeStyle === 3 ? 2.48 : airframeStyle === 1 ? 2.68 : airframeStyle === 2 ? 2.86 : 2.74;
    const fuselageLenM = airframeStyle === 3 ? 3.04 : airframeStyle === 1 ? 2.52 : airframeStyle === 2 ? 2.94 : 2.76;

    const hp = solveVtolHardpoints({
      airframeStyle,
      wingspanM,
      fuselageLenM,
      tailConfig,
      gearMode,
      gearDeploy,
    });

    const fuselage = buildVtolFuselageParts(hp.fuselageLen, hp.fuselageWidth, hp.fuselageHeight, airframeStyle);
    const tipCutbackM = airframeStyle === 3 ? 0 : airframeStyle === 1 ? 0.21 : airframeStyle === 2 ? 0.13 : 0.25;
    const wingTail = buildVtolWingEmpennageParts({
      halfSpan: hp.halfSpan,
      wingRootY: hp.wingRootY,
      wingRootZ: hp.wingRootZ,
      rootChord: hp.wingChordRoot,
      tipChord: hp.wingChordTip,
      sweepZ: hp.wingSweepZ,
      dihedralDeg: hp.dihedralDeg,
      tailConfig,
      tailRootZ: hp.tailRootZ,
      tailRootY: hp.tailRootY,
      includeCanards: airframeStyle === 1,
      canardSpan: hp.canardSpan,
      canardY: hp.canardY,
      canardZ: hp.canardZ,
      tipCutbackM,
      canardTipCutbackM: airframeStyle === 1 ? 0.21 : 0,
    });
    const gear = buildVtolLandingGearParts({
      gearMode,
      nosePos: hp.noseGearPos,
      mainLeftPos: hp.mainGearLeftPos,
      mainRightPos: hp.mainGearRightPos,
      legHeight: hp.gearLegHeight,
      gearDeploy,
      oleoCompress: 0.14,
    });
    const core = buildVtolTurbineCoreParts({
      powerMode: airframeStyle === 1 ? 1 : airframeStyle === 2 ? 2 : 0,
      wingSpanSyncM: hp.fuselageWidth * 0.88,
      scale: 0.34,
    });
    const mission = buildVtolMissionPodParts({
      payloadMode: liveryTone === 3 ? 0 : airframeStyle === 2 ? 2 : 1,
      chinPos: hp.chinTurretPos,
      satcomPos: hp.dorsalSatcomPos,
      pylonLeftPos: hp.pylonLeftPos,
      pylonRightPos: hp.pylonRightPos,
      pylonStrutHeight: hp.pylonStrutHeight,
      turretYawDeg: 14,
      scale: 0.88,
    });

    const nacellePropMode = airframeStyle === 2 ? 1 : 0;
    const nacelleSpecScale = airframeStyle === 1 ? 0.78 : airframeStyle === 2 ? 0.96 : 0.94;
    const nacelleParts = buildVtolTiltNacelleParts({
      propMode: nacellePropMode,
      bladeCount: nacellePropMode === 1 ? 3 : 7,
      scale: nacelleSpecScale,
      showPlume: rotorRpm > 0,
    });

    const mfdTex = createVtolAvionicsTexture(disposables);

    const hullPalette = [0x3b4454, 0xedf2f8, 0x4b5643, 0xe8edf4];
    const accentPalette = [0xf59e0b, 0x2563eb, 0xeab308, 0xdc2626];
    const isGlossy = liveryTone === 1 || liveryTone === 3;

    const hullMat = new THREE.MeshPhysicalMaterial({
      color: airframeStyle === 3 ? 0x2d3440 : hullPalette[liveryTone] ?? 0x3b4454,
      roughness: airframeStyle === 3 ? 0.56 : isGlossy ? 0.24 : 0.44,
      metalness: airframeStyle === 3 ? 0.46 : isGlossy ? 0.24 : 0.56,
      clearcoat: airframeStyle === 3 ? 0.18 : isGlossy ? 0.72 : 0.28,
      transparent: fuselageXray > 0.04,
      opacity: 1 - fuselageXray * 0.68,
    });
    const wingMat = new THREE.MeshPhysicalMaterial({
      color: airframeStyle === 3 ? 0x2d3440 : liveryTone === 3 ? 0xdc2626 : hullPalette[liveryTone] ?? 0x3b4454,
      roughness: airframeStyle === 3 ? 0.56 : isGlossy ? 0.26 : 0.44,
      metalness: airframeStyle === 3 ? 0.46 : isGlossy ? 0.24 : 0.54,
      clearcoat: airframeStyle === 3 ? 0.18 : isGlossy ? 0.65 : 0.28,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.36, metalness: 0.78 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2eaf4, roughness: 0.14, metalness: 0.96 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x191c22, roughness: 0.86, metalness: 0.05 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentPalette[liveryTone] ?? 0xf59e0b, roughness: 0.30, metalness: 0.38 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0a1929, roughness: 0.08, metalness: 0.16, clearcoat: 1.0, transparent: true, opacity: 0.56 });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x28303b, roughness: 0.68, metalness: 0.32 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: mfdTex ?? null, emissive: 0x18a0c8, emissiveMap: mfdTex ?? null, emissiveIntensity: 1.35, roughness: 0.18 });
    const portLightMat = new THREE.MeshStandardMaterial({ color: 0xff2828, emissive: 0xff1c1c, emissiveIntensity: 2.2 });
    const stbdLightMat = new THREE.MeshStandardMaterial({ color: 0x22e568, emissive: 0x10d85a, emissiveIntensity: 2.2 });
    const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff2c1a, emissive: 0xff2200, emissiveIntensity: 2.2 });
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x0a2e4a, emissive: 0x0ea5e9, emissiveIntensity: 0.45, roughness: 0.06, clearcoat: 1.0 });
    const satcomMat = new THREE.MeshPhysicalMaterial({ color: 0xe6ecf5, roughness: 0.26, metalness: 0.12, clearcoat: 0.5 });
    const inconelMat = new THREE.MeshStandardMaterial({ color: 0x7a6b60, roughness: 0.28, metalness: 0.90 });
    const hvMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.34, metalness: 0.25 });
    const plumeMat = new THREE.MeshBasicMaterial({
      color: airframeStyle === 3 ? 0xf97316 : airframeStyle === 1 ? 0x38bdf8 : 0x60a5fa,
      transparent: true,
      opacity: airframeStyle === 3 ? 0.22 : nacellePropMode === 1 ? 0.11 : 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const wingTrimMerged = mergeStaticGeometries([wingTail.controlSurfaceGeo, wingTail.structuralGeo]);
    const gearChromeMerged = mergeStaticGeometries([gear.chromeOleoGeo, gear.rimBrakeGeo]);

    disposables.push(
      fuselage.hullGeo, fuselage.trimDarkGeo, fuselage.canopyGlassGeo, fuselage.cockpitInteriorGeo,
      wingTrimMerged, gearChromeMerged,
      fuselage.avionicsScreenGeo, fuselage.rampGeo, fuselage.rampHullGeo, fuselage.accentStripeGeo, fuselage.beaconGeo,
      wingTail.wingSkinGeo, wingTail.controlSurfaceGeo, wingTail.structuralGeo, wingTail.portStrobeGeo, wingTail.stbdStrobeGeo,
      gear.strutHousingGeo, gear.chromeOleoGeo, gear.tireRubberGeo, gear.rimBrakeGeo,
      core.casingGeo, core.gearboxMetalGeo, core.exhaustInconelGeo, core.hvAccentGeo,
      core.compressorShaftLeftGeo, core.compressorShaftRightGeo,
      mission.turretBodyGeo, mission.lensSapphireGeo, mission.satcomRadomeGeo, mission.payloadPodGeo, mission.accentGeo,
      nacelleParts.shroudGeo, nacelleParts.darkMechGeo, nacelleParts.accentRingGeo, nacelleParts.rotorBladeGeo, nacelleParts.rotorHubGeo,
      hullMat, wingMat, trimMat, chromeMat, tireMat, accentMat, glassMat, interiorMat, screenMat,
      portLightMat, stbdLightMat, beaconMat, lensMat, satcomMat, inconelMat, hvMat, plumeMat,
    );
    if (nacelleParts.plumeGeo) disposables.push(nacelleParts.plumeGeo);

    const root = new THREE.Group();
    root.name = 'vtol_aircraft_v2_root';

    // Tier 1: Composite Fuselage, Glass Cockpit, Open Walk-In Cargo Hold & Articulated Hydraulic Ramp
    const fuselageTier = new THREE.Group();
    fuselageTier.name = 'vtol_fuselage_tier';
    fuselageTier.position.y = hp.bellyY;
    const fHullMesh = new THREE.Mesh(fuselage.hullGeo, hullMat);
    fHullMesh.castShadow = true;
    fHullMesh.receiveShadow = true;
    fuselageTier.add(
      fHullMesh,
      new THREE.Mesh(fuselage.trimDarkGeo, trimMat),
      new THREE.Mesh(fuselage.cockpitInteriorGeo, interiorMat),
      new THREE.Mesh(fuselage.accentStripeGeo, accentMat),
      new THREE.Mesh(fuselage.canopyGlassGeo, glassMat),
      new THREE.Mesh(fuselage.avionicsScreenGeo, screenMat),
      new THREE.Mesh(fuselage.beaconGeo, beaconMat),
    );

    const rampGroup = new THREE.Group();
    rampGroup.name = 'vtol_cargo_ramp_hinge';
    rampGroup.position.copy(fuselage.rampPivot);
    if (airframeStyle !== 3) {
      const rampOuterMesh = new THREE.Mesh(fuselage.rampHullGeo, hullMat);
      const rampMesh = new THREE.Mesh(fuselage.rampGeo, trimMat);
      rampOuterMesh.castShadow = true;
      rampMesh.castShadow = true;
      rampGroup.add(rampOuterMesh, rampMesh);
      const rampAngle = THREE.MathUtils.lerp(fuselage.rampClosedAngleRad, fuselage.rampOpenAngleRad, rampOpen);
      rampGroup.rotation.x = rampAngle;

      // Twin telescoping chrome hydraulic ramp actuator cylinders linking cargo portal jambs to ramp rails
      if (rampOpen > 0.04) {
        const actParts: THREE.BufferGeometry[] = [];
        const attachDist = 0.28;
        const railY = fuselage.rampPivot.y + 0.02 * Math.cos(rampAngle) + attachDist * Math.sin(rampAngle);
        const railZ = fuselage.rampPivot.z + 0.02 * Math.sin(rampAngle) - attachDist * Math.cos(rampAngle);
        for (const sgn of [-1, 1]) {
          const pJamb = new THREE.Vector3(sgn * (hp.fuselageWidth * 0.31), hp.fuselageHeight * 0.72, fuselage.rampPivot.z + 0.02);
          const pRail = new THREE.Vector3(sgn * (hp.fuselageWidth * 0.33), railY, railZ);
          const dir = new THREE.Vector3().subVectors(pRail, pJamb);
          const mid = new THREE.Vector3().addVectors(pJamb, pRail).multiplyScalar(0.5);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
          const cyl = new THREE.CylinderGeometry(0.010, 0.014, dir.length(), 8);
          cyl.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
          actParts.push(cyl);
        }
        const actGeo = mergeStaticGeometries(actParts);
        disposables.push(actGeo);
        fuselageTier.add(new THREE.Mesh(actGeo, chromeMat));
      }
    }
    fuselageTier.add(rampGroup);

    // Tier 2: Swept NACA Wing Box, Flaperons & Empennage Tail
    const wingTier = new THREE.Group();
    wingTier.name = 'vtol_wing_empennage_tier';
    const wMesh = new THREE.Mesh(wingTail.wingSkinGeo, wingMat);
    wMesh.castShadow = true;
    wMesh.receiveShadow = true;
    wingTier.add(
      wMesh,
      new THREE.Mesh(wingTrimMerged, trimMat),
      new THREE.Mesh(wingTail.portStrobeGeo, portLightMat),
      new THREE.Mesh(wingTail.stbdStrobeGeo, stbdLightMat),
    );

    // Tier 3: Vectoring Tilt-Nacelles OR STOVL Dorsal LiftFan + 3BSM Swivel Nozzle + Roll Posts
    const nacelleTier = new THREE.Group();
    nacelleTier.name = 'vtol_tilt_nacelles_tier';
    const nacellePivots: Array<{ group: THREE.Group; basePos: THREE.Vector3; side: 1 | -1 }> = [];
    const rotorSpins: Array<{ group: THREE.Group; side: 1 | -1 }> = [];
    let stovlLiftFanRotor: THREE.Group | null = null;
    const tiltRad = -THREE.MathUtils.degToRad(nacelleTiltDeg);

    if (airframeStyle === 3) {
      // STOVL F-35B-class 3-Point Thrust Tripod: Dorsal Contra-Rotating LiftFan + 3-Bearing Swivel Nozzle + Wing Roll Posts
      const liftFanGroup = new THREE.Group();
      liftFanGroup.name = 'stovl_liftfan_assembly';
      liftFanGroup.position.set(hp.liftFanPos.x, hp.bellyY + hp.fuselageHeight * 1.03, hp.liftFanPos.z + 0.08);

      const lfRing = new THREE.TorusGeometry(0.23, 0.032, 10, 24);
      lfRing.rotateX(Math.PI / 2);
      const lfWell = new THREE.CylinderGeometry(0.22, 0.21, 0.08, 22);
      lfWell.translate(0, -0.04, 0);
      const lfMechParts: THREE.BufferGeometry[] = [lfRing, lfWell];

      // Auxiliary Twin-Engine Air Inlet Louver Vanes & Hydraulic Scoop Actuator Struts
      const openDeg = 14 + rampOpen * 52;
      const openRad = THREE.MathUtils.degToRad(openDeg);
      for (const sgn of [-1, 1]) {
        const louver = new THREE.BoxGeometry(0.08, 0.016, 0.34);
        louver.rotateZ(-sgn * (0.25 + rampOpen * 0.55));
        louver.translate(sgn * 0.255, 0.025 + rampOpen * 0.02, -0.34);
        lfMechParts.push(louver);

        if (rampOpen > 0.05) {
          const strutLen = 0.08 + rampOpen * 0.24;
          const strut = new THREE.CylinderGeometry(0.008, 0.011, strutLen, 8);
          strut.rotateX(-openRad * 0.45);
          strut.translate(sgn * 0.19, 0.02 + strutLen * 0.42, 0.05);
          lfMechParts.push(strut);
        }
      }
      const lfRingMerged = mergeStaticGeometries(lfMechParts);

      // Forward-hinged dorsal LiftFan scoop door (positive rotateX swings -Z leaf cleanly UPWARD into the airflow!)
      const lfDoor = new THREE.BoxGeometry(0.46, 0.024, 0.48);
      lfDoor.translate(0, 0, -0.24);
      const lfDoorMesh = new THREE.Mesh(lfDoor, hullMat);
      lfDoorMesh.position.set(0, 0.035, 0.24);
      lfDoorMesh.rotation.x = openRad;

      // Contra-rotating LiftFan blades (bright titanium clearly visible inside open dorsal intake!)
      const lfBladeParts: THREE.BufferGeometry[] = [];
      for (let b = 0; b < 9; b++) {
        const ang = (b / 9) * Math.PI * 2;
        const bl = new THREE.BoxGeometry(0.055, 0.012, 0.19);
        bl.rotateZ(0.32);
        bl.translate(0, 0.008, 0.105);
        bl.rotateY(ang);
        lfBladeParts.push(bl);
      }
      const lfHub = new THREE.CylinderGeometry(0.052, 0.064, 0.07, 14);
      lfHub.translate(0, 0.012, 0);
      lfBladeParts.push(lfHub);
      const lfRotorGeo = mergeStaticGeometries(lfBladeParts);

      const lfRotor = new THREE.Group();
      lfRotor.add(new THREE.Mesh(lfRotorGeo, chromeMat));
      stovlLiftFanRotor = lfRotor;

      // 3-Bearing Swivel Module (3BSM) Articulating Exhaust Nozzle (0°..95°) with serrated stealth petals
      const nozzleGroup = new THREE.Group();
      nozzleGroup.name = 'stovl_3bsm_nozzle';
      nozzleGroup.position.copy(hp.nozzle3bsmPos);
      const swivRad = THREE.MathUtils.degToRad(nacelleTiltDeg);
      const seg1 = new THREE.CylinderGeometry(0.165, 0.185, 0.20, 18);
      seg1.rotateX(Math.PI / 2);
      const seg2 = new THREE.CylinderGeometry(0.145, 0.168, 0.20, 18);
      seg2.rotateX(Math.PI / 2);
      const seg2Pivot = new THREE.Group();
      seg2Pivot.position.set(0, 0, -0.09);
      seg2Pivot.rotation.x = -swivRad * 0.5;
      const seg2Mesh = new THREE.Mesh(seg2, inconelMat);
      seg2Mesh.position.set(0, 0, -0.09);
      seg2Pivot.add(seg2Mesh);

      const seg3Pivot = new THREE.Group();
      seg3Pivot.position.set(0, 0, -0.18);
      seg3Pivot.rotation.x = -swivRad * 0.5;
      const seg3Parts: THREE.BufferGeometry[] = [];
      const seg3Core = new THREE.CylinderGeometry(0.122, 0.148, 0.18, 16);
      seg3Core.rotateX(Math.PI / 2);
      seg3Core.translate(0, 0, -0.09);
      seg3Parts.push(seg3Core);
      for (let p = 0; p < 12; p++) {
        const pa = (p / 12) * Math.PI * 2;
        const petal = new THREE.BoxGeometry(0.044, 0.010, 0.09);
        petal.rotateX(0.16);
        petal.translate(0, 0.128, -0.16);
        petal.rotateZ(pa);
        seg3Parts.push(petal);
      }
      const seg3 = mergeStaticGeometries(seg3Parts);
      seg3Pivot.add(new THREE.Mesh(seg3, trimMat));

      const jetPlume = new THREE.ConeGeometry(0.125, 0.34, 16, 1, true);
      jetPlume.rotateX(-Math.PI / 2);
      jetPlume.translate(0, 0, -0.34);
      const jetPlumeMesh = new THREE.Mesh(jetPlume, plumeMat);
      jetPlumeMesh.userData.ignoreCollider = true;
      seg3Pivot.add(jetPlumeMesh);
      seg2Pivot.add(seg3Pivot);

      // Wing-root roll-post stabilization nozzles embedded directly into lower wing skin
      const rollPostParts: THREE.BufferGeometry[] = [];
      const rpX = hp.fuselageWidth * 0.5 + 0.38;
      const rpWingY = hp.wingRootY + hp.dihedralY * (rpX / hp.halfSpan);
      for (const sgn of [-1, 1]) {
        const rp = new THREE.CylinderGeometry(0.042, 0.056, 0.16, 12);
        rp.translate(sgn * rpX, rpWingY - 0.06, hp.wingRootZ - 0.08);
        rollPostParts.push(rp);
      }
      const rollPostsGeo = mergeStaticGeometries(rollPostParts);

      disposables.push(lfRingMerged, lfDoor, lfRotorGeo, seg1, seg2, seg3, jetPlume, rollPostsGeo);

      liftFanGroup.add(new THREE.Mesh(lfRingMerged, trimMat), lfDoorMesh, lfRotor);
      nozzleGroup.add(new THREE.Mesh(seg1, inconelMat), seg2Pivot);
      nacelleTier.add(liftFanGroup, nozzleGroup, new THREE.Mesh(rollPostsGeo, inconelMat));
    } else {
      for (const mount of hp.nacelleMounts) {
        const pivot = new THREE.Group();
        pivot.name = mount.id;
        pivot.position.copy(mount.position);
        pivot.rotation.x = tiltRad;

        const nShroud = new THREE.Mesh(nacelleParts.shroudGeo, wingMat);
        nShroud.castShadow = true;
        pivot.add(
          nShroud,
          new THREE.Mesh(nacelleParts.darkMechGeo, trimMat),
          new THREE.Mesh(nacelleParts.accentRingGeo, accentMat),
        );

        const rSpin = new THREE.Group();
        rSpin.name = `${mount.id}_rotor`;
        rSpin.position.z = nacelleParts.rotorCenterZ;
        rSpin.add(
          new THREE.Mesh(nacelleParts.rotorBladeGeo, tireMat),
          new THREE.Mesh(nacelleParts.rotorHubGeo, chromeMat),
        );
        pivot.add(rSpin);
        rotorSpins.push({ group: rSpin, side: mount.side });

        if (nacelleParts.plumeGeo) {
          const pm = new THREE.Mesh(nacelleParts.plumeGeo, plumeMat);
          pm.userData.ignoreCollider = true;
          pivot.add(pm);
        }

        nacelleTier.add(pivot);
        nacellePivots.push({ group: pivot, basePos: mount.position.clone(), side: mount.side });
      }
    }

    // Tier 4: Retractable Tricycle Oleo Landing Gear / Carbon Skids
    const gearTier = new THREE.Group();
    gearTier.name = 'vtol_landing_gear_tier';
    const gStrut = new THREE.Mesh(gear.strutHousingGeo, trimMat);
    const gTire = new THREE.Mesh(gear.tireRubberGeo, tireMat);
    gStrut.castShadow = true;
    gTire.castShadow = true;
    gearTier.add(gStrut, new THREE.Mesh(gearChromeMerged, chromeMat), gTire);

    // Tier 5: Internal Twin-Turboshaft / Hybrid Power Core (visible through X-Ray & Explode!)
    const coreTier = new THREE.Group();
    coreTier.name = 'vtol_turbine_core_tier';
    coreTier.position.copy(hp.turbineBayPos);
    coreTier.add(
      new THREE.Mesh(core.casingGeo, chromeMat),
      new THREE.Mesh(core.gearboxMetalGeo, trimMat),
      new THREE.Mesh(core.exhaustInconelGeo, inconelMat),
      new THREE.Mesh(core.hvAccentGeo, hvMat),
    );
    const shaftL = new THREE.Mesh(core.compressorShaftLeftGeo, chromeMat);
    shaftL.position.x = core.shaftOffsetX;
    const shaftR = new THREE.Mesh(core.compressorShaftRightGeo, chromeMat);
    shaftR.position.x = -core.shaftOffsetX;
    coreTier.add(shaftL, shaftR);

    // Tier 6: Chin EO/IR FLIR Gimbal, Dorsal SATCOM & Mission Payload Pods
    const missionTier = new THREE.Group();
    missionTier.name = 'vtol_mission_avionics_tier';
    if (airframeStyle === 3) {
      // STOVL jet carries conformal faceted chin EOTS sapphire sensor prism embedded flush into forward nose chin
      const stovlStations = getVtolHullEnvelopeStations(hp.fuselageLen, hp.fuselageWidth, hp.fuselageHeight, 3);
      const eotsZ = hp.fuselageLen * 0.37;
      const eotsChinY = sampleVtolHullAtZ(eotsZ, stovlStations, hp.bellyY).yBottom;
      const eotsPrism = new THREE.ConeGeometry(0.056, 0.13, 4);
      eotsPrism.rotateX(Math.PI * 0.55);
      eotsPrism.rotateY(Math.PI * 0.25);
      eotsPrism.translate(0, eotsChinY + 0.015, eotsZ);
      disposables.push(eotsPrism);
      missionTier.add(new THREE.Mesh(eotsPrism, lensMat));
    } else if (airframeStyle !== 1 || liveryTone === 3) {
      missionTier.add(
        new THREE.Mesh(mission.turretBodyGeo, trimMat),
        new THREE.Mesh(mission.lensSapphireGeo, lensMat),
        new THREE.Mesh(mission.satcomRadomeGeo, satcomMat),
        new THREE.Mesh(mission.payloadPodGeo, hullMat),
        new THREE.Mesh(mission.accentGeo, accentMat),
      );
    } else {
      missionTier.add(new THREE.Mesh(mission.satcomRadomeGeo, satcomMat));
    }

    root.add(fuselageTier, wingTier, nacelleTier, gearTier, coreTier, missionTier);

    const baseCoreY = hp.turbineBayPos.y;

    return {
      root,
      vrmAnchors: hp.vrmAnchors,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        wingTier.position.y = explodeM * 0.72;
        coreTier.position.y = baseCoreY + explodeM * 1.15;
        gearTier.position.y = -explodeM * 0.55;
        missionTier.position.y = -explodeM * 0.25;
        for (const np of nacellePivots) {
          np.group.position.set(
            np.basePos.x + np.side * explodeM * 0.85,
            np.basePos.y + explodeM * 0.72,
            np.basePos.z,
          );
        }
        if (rotorRpm > 0) {
          const ang = elapsed * (rotorRpm / 60) * Math.PI * 2 * 6;
          for (const rs of rotorSpins) {
            rs.group.rotation.z = rs.side * ang;
          }
          if (stovlLiftFanRotor) {
            stovlLiftFanRotor.rotation.y = ang * 1.2;
          }
          shaftL.rotation.z = ang * 1.4;
          shaftR.rotation.z = -ang * 1.4;
        }
        const strobe = Math.pow(Math.max(0, Math.sin(elapsed * 4.4)), 8);
        beaconMat.emissiveIntensity = 0.35 + strobe * 3.6;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const style = Math.round(recipe.geometryParams.airframeStyle ?? 0);
    const span = style === 1 ? 2.68 : 2.76;
    return `
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.58, 2.72), primaryMat);
  fuselage.position.y = 0.64;
  root.add(fuselage);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(${span.toFixed(2)}, 0.08, 0.48), primaryMat);
  wing.position.set(0, 0.86, 0.04);
  root.add(wing);
  for (const sx of [-1, 1]) {
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.38, 18, 1, true), accentMat);
    duct.position.set(sx * ${(span * 0.5).toFixed(2)}, 0.88, -0.14);
    root.add(duct);
  }`;
  },
};
