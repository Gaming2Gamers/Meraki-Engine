import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeCustomRecipe } from './recipeHelper';
import { solveHeliHardpoints } from './heliHardpoints';
import { buildHeliRotorSwashplateParts } from './heliRotorSwashplate';
import { buildHeliTailAntiTorqueParts } from './heliTailAntiTorque';
import { buildHeliCabinFuselageParts, buildHeliSkidsMissionParts } from './heliFuselageSkids';
import { createVtolAvionicsTexture } from './vtolFuselageWing';

/**
 * Parametric Helicopter — Complete assembled rotorcraft studio rig uniting all 4 modular sub-assemblies:
 *  1. Aerodynamic cabin fuselage, chin-glass cockpit, sliding doors, glowing MFD & X-Ray twin-turboshaft deck
 *  2. Main rotor head, 3-servo cyclic/collective swashplate, pitch links & NACA blades (single or coaxial stack)
 *  3. Tapered tailboom with swappable anti-torque (H135 Fenestron, Open 90° Tail Rotor, NOTAR Coanda, Coaxial Twin-Fin)
 *  4. Tubular utility skids w/ bear-paws or wheeled oleo sponsons + SAR rescue hoist / tactical 4-pylon stub wings
 *  + Full Pilot + Copilot + 2 Cabin Passenger VRM IK anchors + Roof Hoist strap anchor!
 */
export const HELICOPTER_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'helicopter_complete_v2',
  shortLabel: 'Parametric Helicopter',
  name: 'Parametric Rotorcraft Helicopter (Fenestron / Coaxial / Open TR / NOTAR)',
  category: 'Rotorcraft & Helicopter',
  description:
    'Complete modular helicopter uniting 3-servo swashplate & NACA blades (single or coaxial), swappable Fenestron/Open-TR/NOTAR tailboom, sliding-door glass cockpit with Pilot + Copilot + Passenger VRM anchors, and skids/sponsons + SAR/tactical kits.',
  sliders: [
    {
      key: 'archetype',
      label: 'Rotorcraft Class',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'Ducted' },
        { value: 1, label: 'Coaxial' },
        { value: 2, label: 'Open TR' },
        { value: 3, label: 'NOTAR' },
      ],
    },
    { key: 'bladeCount', label: 'Main Rotor Blades', min: 2, max: 5, step: 1, unit: '' },
    { key: 'collective', label: 'Collective Pitch Heave', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'cyclicDeg', label: 'Cyclic Swashplate Tilt', min: -10, max: 10, step: 1, unit: '°' },
    { key: 'doorOpen', label: 'Cabin / Canopy Doors', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'fuselageXray', label: 'Hull X-Ray Cutaway', min: 0, max: 1, step: 0.1, unit: 'x' },
    {
      key: 'liveryTone',
      label: 'Livery',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: 'SAR Red' },
        { value: 1, label: 'Olive' },
        { value: 2, label: 'Slate' },
        { value: 3, label: 'Stealth' },
      ],
    },
    { key: 'rotorRpm', label: 'Main Rotor Spin', min: 0, max: 50, step: 5, unit: 'rpm' },
  ],
  presets: [
    {
      id: 'heli_h135_sar_fenestron',
      label: 'H135 Medevac Fenestron',
      recipe: makeCustomRecipe({
        customAssetId: 'helicopter_complete_v2',
        presetId: 'heli_h135_sar_fenestron',
        name: 'H135 Medevac SAR Fenestron Helicopter',
        seed: 9201,
        geometryParams: {
          archetype: 0,
          bladeCount: 4,
          collective: 0.45,
          cyclicDeg: 4,
          doorOpen: 0.75,
          fuselageXray: 0,
          liveryTone: 0,
          rotorRpm: 24,
        },
        baseColor: '#dc2626',
        accentColor: '#facc15',
        colliderStrategy: 'convex_hull',
        massKg: 2980,
        paddingM: 0.015,
        vrmAnchors: solveHeliHardpoints({ archetype: 0, rotorDiamM: 3.1, bladeCount: 4, gearMode: 0 }).vrmAnchors,
      }),
    },
    {
      id: 'heli_coaxial_gunship',
      label: 'Gunship Coaxial Ka-Spec',
      recipe: makeCustomRecipe({
        customAssetId: 'helicopter_complete_v2',
        presetId: 'heli_coaxial_gunship',
        name: 'Contra-Rotating Coaxial Assault Helicopter',
        seed: 9202,
        geometryParams: {
          archetype: 1,
          bladeCount: 3,
          collective: 0.55,
          cyclicDeg: -5,
          doorOpen: 0.80,
          fuselageXray: 0,
          liveryTone: 1,
          rotorRpm: 22,
        },
        baseColor: '#4b5643',
        accentColor: '#eab308',
        colliderStrategy: 'convex_hull',
        massKg: 9800,
        paddingM: 0.015,
        vrmAnchors: solveHeliHardpoints({ archetype: 1, rotorDiamM: 3.2, bladeCount: 3, gearMode: 1 }).vrmAnchors,
      }),
    },
    {
      id: 'heli_utility_open_tr',
      label: 'Utility Open-Tail Twin',
      recipe: makeCustomRecipe({
        customAssetId: 'helicopter_complete_v2',
        presetId: 'heli_utility_open_tr',
        name: 'Utility Twin-Turbine Open Tail Rotor Helicopter',
        seed: 9203,
        geometryParams: {
          archetype: 2,
          bladeCount: 4,
          collective: 0.4,
          cyclicDeg: 3,
          doorOpen: 0.90,
          fuselageXray: 0,
          liveryTone: 2,
          rotorRpm: 25,
        },
        baseColor: '#3b4454',
        accentColor: '#f59e0b',
        colliderStrategy: 'convex_hull',
        massKg: 4200,
        paddingM: 0.015,
        vrmAnchors: solveHeliHardpoints({ archetype: 2, rotorDiamM: 3.1, bladeCount: 4, gearMode: 0 }).vrmAnchors,
      }),
    },
    {
      id: 'heli_notar_whisper_xray',
      label: 'Stealth NOTAR Whisper',
      recipe: makeCustomRecipe({
        customAssetId: 'helicopter_complete_v2',
        presetId: 'heli_notar_whisper_xray',
        name: 'NOTAR Coanda Stealth Helicopter (X-Ray)',
        seed: 9204,
        geometryParams: {
          archetype: 3,
          bladeCount: 5,
          collective: 0.5,
          cyclicDeg: 5,
          doorOpen: 0.35,
          fuselageXray: 0.35,
          liveryTone: 3,
          rotorRpm: 28,
        },
        baseColor: '#1f252e',
        accentColor: '#38bdf8',
        colliderStrategy: 'convex_hull',
        massKg: 2450,
        paddingM: 0.015,
        vrmAnchors: solveHeliHardpoints({ archetype: 3, rotorDiamM: 3.0, bladeCount: 5, gearMode: 0 }).vrmAnchors,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const archetype = Math.round(gp.archetype ?? 0);
    const bladeCount = Math.round(gp.bladeCount ?? 4);
    const collective = THREE.MathUtils.clamp(gp.collective ?? 0.45, 0, 1);
    const cyclicDeg = THREE.MathUtils.clamp(gp.cyclicDeg ?? 4, -10, 10);
    const doorOpen = THREE.MathUtils.clamp(gp.doorOpen ?? 0.75, 0, 1);
    const xray = THREE.MathUtils.clamp(gp.fuselageXray ?? 0, 0, 1);
    const liveryTone = Math.round(gp.liveryTone ?? 0);
    const rotorRpm = gp.rotorRpm ?? 24;

    const gearMode = archetype === 1 ? 1 : 0;
    const missionKit = archetype === 1 ? 1 : archetype === 3 ? 2 : 0;
    const rotorDiamM = archetype === 1 ? 3.2 : archetype === 3 ? 3.0 : 3.1;

    const hp = solveHeliHardpoints({
      archetype,
      rotorDiamM,
      bladeCount,
      gearMode,
    });

    const disposables: Array<{ dispose: () => void }> = [];
    const mfdTex = createVtolAvionicsTexture(disposables);

    // Build all 4 modular rotorcraft sub-assemblies from shared hardpoint sockets
    const cabin = buildHeliCabinFuselageParts(hp.cabinLen, hp.cabinWidth, hp.cabinHeight, archetype === 1);
    const d = cabin.doors;
    const rotor = buildHeliRotorSwashplateParts({
      rotorRadius: hp.rotorRadius,
      bladeCount: hp.bladeCount,
      chordM: 0.108,
      isCoaxial: hp.isCoaxial,
      coaxialGapM: hp.coaxialGapM,
      collectivePitch: collective,
      cyclicTiltDeg: cyclicDeg,
      tipStyle: hp.bladeCount >= 5 ? 0 : hp.isCoaxial ? 2 : 1,
      scale: 1.0,
    });
    const tail = buildHeliTailAntiTorqueParts({
      antiTorqueMode: hp.antiTorqueMode,
      boomRoot: hp.tailBoomRoot,
      boomTip: hp.tailBoomTip,
      scale: 1.0,
    });
    const skids = buildHeliSkidsMissionParts({
      gearMode,
      missionKit,
      skidWidth: hp.skidWidth,
      skidLength: hp.skidLength,
      bellyY: hp.bellyY,
      roofHoistPos: hp.roofHoistPos,
      chinSensorPos: hp.chinSensorPos,
      stubWingRootPos: hp.stubWingRootPos,
    });

    // Livery Palettes: 0=SAR Hi-Vis Red, 1=CARC Olive, 2=Marine Slate, 3=Stealth Carbon
    const hullColors = [0xdc2626, 0x4b5643, 0x3b4454, 0x1f252e];
    const accentColors = [0xfacc15, 0xeab308, 0xf59e0b, 0x38bdf8];
    const isGloss = liveryTone === 0;

    const hullMat = new THREE.MeshPhysicalMaterial({
      color: hullColors[liveryTone] ?? 0xdc2626,
      roughness: isGloss ? 0.24 : 0.46,
      metalness: isGloss ? 0.22 : 0.48,
      clearcoat: isGloss ? 0.78 : 0.22,
      transparent: xray > 0.04,
      opacity: 1 - xray * 0.68,
    });
    const solidHullMat = new THREE.MeshPhysicalMaterial({
      color: hullColors[liveryTone] ?? 0xdc2626,
      roughness: isGloss ? 0.24 : 0.46,
      metalness: isGloss ? 0.22 : 0.48,
      clearcoat: isGloss ? 0.78 : 0.22,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.38, metalness: 0.78 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x2a323f, roughness: 0.74, metalness: 0.16 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce4ef, roughness: 0.16, metalness: 0.94 });
    const swashGoldMat = new THREE.MeshStandardMaterial({ color: 0xd8b24c, roughness: 0.24, metalness: 0.88 });
    const bladeMat = new THREE.MeshPhysicalMaterial({ color: 0x1c2129, roughness: 0.40, metalness: 0.24, clearcoat: 0.32 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.88, metalness: 0.04 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColors[liveryTone] ?? 0xfacc15, roughness: 0.28, metalness: 0.28 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0a1c2e, roughness: 0.08, metalness: 0.16, clearcoat: 1.0, transparent: true, opacity: 0.44 });
    const inconelMat = new THREE.MeshStandardMaterial({ color: 0x7c6c60, roughness: 0.28, metalness: 0.90 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: mfdTex ?? null, emissive: 0x18a0c8, emissiveMap: mfdTex ?? null, emissiveIntensity: 1.35 });
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x0b3a5c, emissive: 0x38bdf8, emissiveIntensity: 0.65, roughness: 0.06, clearcoat: 1.0 });
    const strobeMat = new THREE.MeshStandardMaterial({ color: 0xff2b1f, emissive: 0xff2200, emissiveIntensity: 2.2 });
    const discMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false });

    const cabinInconelMerged = mergeStaticGeometries([cabin.exhaustInconelGeo, cabin.turbineBayCoreGeo]);
    const rotorHubMerged = mergeStaticGeometries([rotor.swashRotatingGeo, rotor.hubHardwareGeo]);

    disposables.push(
      cabin.hullGeo, cabin.canopyGlassGeo, cabin.trimDarkGeo, cabin.interiorSeatsGeo, cabin.mfdScreenGeo, cabin.accentStripeGeo,
      cabinInconelMerged,
      d.slidingDoorFrameGeo, d.slidingDoorGlassGeo, d.slidingDoorTrimGeo,
      d.frontDoorFrameGeo, d.frontDoorGlassGeo,
      d.gullwingPortFrameGeo, d.gullwingPortGlassGeo, d.gullwingStbdFrameGeo, d.gullwingStbdGlassGeo,
      rotor.mastAndServosGeo, rotor.swashFixedGeo, rotorHubMerged, rotor.bladesPrimaryGeo, rotor.bladeTipsAccentGeo, rotor.rotorDiscGeo,
      tail.boomSkinGeo, tail.trimMechGeo, tail.accentFinGeo, tail.strobeGeo,
      skids.skidStructureGeo, skids.rubberTiresGeo, skids.missionPodsGeo, skids.accentTrimGeo, skids.lensGeo,
      hullMat, solidHullMat, trimMat, seatMat, chromeMat, swashGoldMat, bladeMat, rubberMat, accentMat,
      glassMat, inconelMat, screenMat, lensMat, strobeMat, discMat,
    );
    if (rotor.upperHubHardwareGeo) disposables.push(rotor.upperHubHardwareGeo);
    if (rotor.upperBladesPrimaryGeo) disposables.push(rotor.upperBladesPrimaryGeo);
    if (rotor.upperBladeTipsAccentGeo) disposables.push(rotor.upperBladeTipsAccentGeo);
    if (tail.tailRotorSpinGeo) disposables.push(tail.tailRotorSpinGeo);

    const root = new THREE.Group();
    root.name = 'helicopter_complete_v2_root';

    // Tier 1: Open-Aperture Cabin Fuselage, Glass Cockpit & Articulated Sliding / Hinged / Gullwing Doors
    const cabinTier = new THREE.Group();
    cabinTier.name = 'heli_cabin_tier';
    cabinTier.position.y = hp.bellyY;
    const cabinMesh = new THREE.Mesh(cabin.hullGeo, hullMat);
    cabinMesh.castShadow = true;
    cabinMesh.receiveShadow = true;
    cabinTier.add(
      cabinMesh,
      new THREE.Mesh(cabin.trimDarkGeo, trimMat),
      new THREE.Mesh(cabin.interiorSeatsGeo, seatMat),
      new THREE.Mesh(cabinInconelMerged, inconelMat),
      new THREE.Mesh(cabin.accentStripeGeo, accentMat),
      new THREE.Mesh(cabin.mfdScreenGeo, screenMat),
      new THREE.Mesh(cabin.canopyGlassGeo, glassMat),
    );

    const doorsTier = new THREE.Group();
    doorsTier.name = 'heli_doors_tier';
    const portSlide = new THREE.Group();
    const stbdSlide = new THREE.Group();
    const portFront = new THREE.Group();
    const stbdFront = new THREE.Group();
    const portGull = new THREE.Group();
    const stbdGull = new THREE.Group();

    const syncDoors = (explodeM: number) => {
      if (d.isGunshipGullwing) {
        const gullAng = doorOpen * 1.48;
        portGull.position.set(d.gullwingHingeX + explodeM * 0.24, d.gullwingHingeY + explodeM * 0.18, d.gullwingHingeZ);
        portGull.rotation.z = gullAng;
        stbdGull.position.set(-d.gullwingHingeX - explodeM * 0.24, d.gullwingHingeY + explodeM * 0.18, d.gullwingHingeZ);
        stbdGull.rotation.z = -gullAng;
      } else {
        const outStep = THREE.MathUtils.smoothstep(doorOpen, 0, 0.14) * 0.028 + explodeM * 0.28;
        const aftSlide = -doorOpen * d.slidingMaxTravelZ;
        portSlide.position.set(d.slidingBaseX + outStep, 0, aftSlide);
        stbdSlide.position.set(-(d.slidingBaseX + outStep), 0, aftSlide);

        const swing = doorOpen * 1.05;
        portFront.position.set(d.frontDoorHingeX + explodeM * 0.22, 0, d.frontDoorHingeZ);
        portFront.rotation.y = -swing;
        stbdFront.position.set(-d.frontDoorHingeX - explodeM * 0.22, 0, d.frontDoorHingeZ);
        stbdFront.rotation.y = swing;
      }
    };

    if (d.isGunshipGullwing) {
      portGull.add(new THREE.Mesh(d.gullwingPortFrameGeo, solidHullMat), new THREE.Mesh(d.gullwingPortGlassGeo, glassMat));
      stbdGull.add(new THREE.Mesh(d.gullwingStbdFrameGeo, solidHullMat), new THREE.Mesh(d.gullwingStbdGlassGeo, glassMat));
      doorsTier.add(portGull, stbdGull);
    } else {
      portSlide.add(
        new THREE.Mesh(d.slidingDoorFrameGeo, solidHullMat),
        new THREE.Mesh(d.slidingDoorGlassGeo, glassMat),
        new THREE.Mesh(d.slidingDoorTrimGeo, trimMat),
      );
      stbdSlide.add(
        new THREE.Mesh(d.slidingDoorFrameGeo, solidHullMat),
        new THREE.Mesh(d.slidingDoorGlassGeo, glassMat),
        new THREE.Mesh(d.slidingDoorTrimGeo, trimMat),
      );
      portFront.add(new THREE.Mesh(d.frontDoorFrameGeo, solidHullMat), new THREE.Mesh(d.frontDoorGlassGeo, glassMat));
      stbdFront.add(new THREE.Mesh(d.frontDoorFrameGeo, solidHullMat), new THREE.Mesh(d.frontDoorGlassGeo, glassMat));
      doorsTier.add(portSlide, stbdSlide, portFront, stbdFront);
    }
    syncDoors(0);
    cabinTier.add(doorsTier);

    // Tier 2: Main Rotor Mast, 3-Servo Swashplate & Spinning NACA Blades (Single or Coaxial)
    const rotorTier = new THREE.Group();
    rotorTier.name = 'heli_main_rotor_tier';
    rotorTier.position.copy(hp.mastPos);
    rotorTier.add(
      new THREE.Mesh(rotor.mastAndServosGeo, trimMat),
      new THREE.Mesh(rotor.swashFixedGeo, swashGoldMat),
    );

    const mainRotorSpin = new THREE.Group();
    mainRotorSpin.name = 'heli_main_rotor_spin';
    const bMesh = new THREE.Mesh(rotor.bladesPrimaryGeo, bladeMat);
    bMesh.castShadow = true;
    mainRotorSpin.add(
      new THREE.Mesh(rotorHubMerged, chromeMat),
      bMesh,
      new THREE.Mesh(rotor.bladeTipsAccentGeo, accentMat),
    );
    const discMesh = new THREE.Mesh(rotor.rotorDiscGeo, discMat);
    discMesh.userData.ignoreCollider = true;
    mainRotorSpin.add(discMesh);
    rotorTier.add(mainRotorSpin);

    const upperRotorSpin = new THREE.Group();
    upperRotorSpin.name = 'heli_coaxial_upper_spin';
    if (rotor.upperHubHardwareGeo && rotor.upperBladesPrimaryGeo && rotor.upperBladeTipsAccentGeo) {
      upperRotorSpin.add(
        new THREE.Mesh(rotor.upperHubHardwareGeo, chromeMat),
        new THREE.Mesh(rotor.upperBladesPrimaryGeo, bladeMat),
        new THREE.Mesh(rotor.upperBladeTipsAccentGeo, accentMat),
      );
      rotorTier.add(upperRotorSpin);
    }

    // Tier 3: Tail Boom & Anti-Torque Module
    const tailTier = new THREE.Group();
    tailTier.name = 'heli_tail_antitorque_tier';
    const tailMesh = new THREE.Mesh(tail.boomSkinGeo, solidHullMat);
    tailMesh.castShadow = true;
    tailTier.add(
      tailMesh,
      new THREE.Mesh(tail.trimMechGeo, trimMat),
      new THREE.Mesh(tail.accentFinGeo, accentMat),
      new THREE.Mesh(tail.strobeGeo, strobeMat),
    );

    const tailRotorSpin = new THREE.Group();
    tailRotorSpin.name = 'heli_tail_rotor_spin';
    tailRotorSpin.position.copy(tail.tailRotorPivot);
    if (tail.tailRotorSpinGeo) {
      tailRotorSpin.add(new THREE.Mesh(tail.tailRotorSpinGeo, trimMat));
    }
    tailTier.add(tailRotorSpin);

    // Tier 4: Landing Skids / Oleo Sponsons & SAR / Tactical Mission Hardpoints
    const skidsTier = new THREE.Group();
    skidsTier.name = 'heli_skids_mission_tier';
    const sMesh = new THREE.Mesh(skids.skidStructureGeo, trimMat);
    sMesh.castShadow = true;
    skidsTier.add(
      sMesh,
      new THREE.Mesh(skids.rubberTiresGeo, rubberMat),
      new THREE.Mesh(skids.missionPodsGeo, solidHullMat),
      new THREE.Mesh(skids.accentTrimGeo, accentMat),
      new THREE.Mesh(skids.lensGeo, lensMat),
    );

    root.add(cabinTier, rotorTier, tailTier, skidsTier);

    const baseMastY = hp.mastPos.y;

    return {
      root,
      vrmAnchors: hp.vrmAnchors,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        rotorTier.position.y = baseMastY + explodeM * 0.78;
        tailTier.position.z = -explodeM * 0.72;
        skidsTier.position.y = -explodeM * 0.45;
        syncDoors(explodeM);
        if (rotorRpm > 0) {
          const ang = elapsed * (rotorRpm / 60) * Math.PI * 2 * 4.5;
          mainRotorSpin.rotation.y = ang;
          upperRotorSpin.rotation.y = -ang;
          if (tail.tailRotorSpinGeo) {
            tailRotorSpin.rotation.x = ang * 3.8;
          }
        }
        const strobe = Math.pow(Math.max(0, Math.sin(elapsed * 4.6)), 8);
        strobeMat.emissiveIntensity = 0.4 + strobe * 3.4;
      },
      dispose() {
        disposables.forEach((dItem) => dItem.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const blades = Math.round(recipe.geometryParams.bladeCount ?? 4);
    return `
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 1.74), primaryMat);
  cabin.position.y = 0.68;
  root.add(cabin);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.14, 1.7, 12), primaryMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 0.84, -1.52);
  root.add(boom);
  for (let i = 0; i < ${blades}; i++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.018, 0.10), accentMat);
    const a = (i / ${blades}) * Math.PI * 2;
    bl.position.set(Math.cos(a) * 0.78, 1.44, Math.sin(a) * 0.78 + 0.10);
    bl.rotation.y = -a;
    root.add(bl);
  }`;
  },
};
