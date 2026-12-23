import * as THREE from 'three';
import { alignObjectBetweenPoints, buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { DEFAULT_VEHICLE_HARDPOINTS } from './vehicleHardpoints';

export const UNDERBODY_ARMOR_SWAY_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'underbody_armor_sway',
  shortLabel: 'Skid Pan & Sway Bars',
  name: 'Underbody Skid Plates, Sway Bars & Steering U-Joint Shaft',
  category: 'Chassis & Suspension',
  description:
    'Armored dimple-die front/belly/rear skid plates or flat aero undertray with true drainage cutouts (shape.holes), tubular front & rear sway bars with anodized blade arms, pillow-block bushings & spherical heim end-links, plus an articulated dual U-joint intermediate steering column shaft bridging pedal box to steering rack.',
  sliders: [
    {
      key: 'armorStyle',
      label: 'Underbody Spec',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Off-Road Skid' },
        { value: 1, label: 'Flat Aero Pan' },
      ],
    },
    {
      key: 'swaySpec',
      label: 'Anti-Roll Bars',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Front + Rear' },
        { value: 1, label: 'Front Only' },
      ],
    },
    {
      key: 'steeringShaft',
      label: 'Steering Link',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: '+ U-Joint Shaft' },
        { value: 1, label: 'Armor Only' },
      ],
    },
    { key: 'panWidth', label: 'Belly Pan Width', min: 0.88, max: 1.52, step: 0.04, unit: 'm' },
    { key: 'panLength', label: 'Underbody Length', min: 1.25, max: 2.25, step: 0.05, unit: 'm' },
    { key: 'swayBarDia', label: 'Sway Bar Diameter', min: 0.022, max: 0.038, step: 0.002, unit: 'm' },
  ],
  presets: [
    {
      id: 'underbody_baja_skid',
      label: 'Baja Skid Plates + Sway Bars',
      recipe: {
        version: '1.0.0',
        name: 'Baja Dimple-Die Skid Plates, Dual Sway Bars & Steering U-Joint Shaft',
        seed: 4410,
        family: 'custom_asset',
        customAssetId: 'underbody_armor_sway',
        presetId: 'underbody_baja_skid',
        geometryParams: {
          armorStyle: 0,
          swaySpec: 0,
          steeringShaft: 0,
          panWidth: 1.18,
          panLength: 1.85,
          swayBarDia: 0.032,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#98a2b0',
          accentColor: '#e59a38',
          roughness: 0.34,
          metalness: 0.88,
          clearcoat: 0.22,
          normalStrength: 0.6,
          wear: 0.28,
          emissiveIntensity: 0.03,
          patternScale: 3.3,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 46, friction: 0.52, restitution: 0.12, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 215, resonance: 0.74, decaySec: 0.52 },
        vrmAnchors: [
          {
            id: 'steering_firewall_exit',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.drivetrainSockets.steeringColumnFirewallExit,
            rotationEuler: [0, 0, 0],
          },
          {
            id: 'steering_rack_pinion',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.drivetrainSockets.steeringRackPinionInput,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'underbody_gt_flatpan',
      label: 'GT Flat Carbon Belly Pan',
      recipe: {
        version: '1.0.0',
        name: 'GT Flat Aero Carbon Belly Pan, Blade Sway Bars & Steering Column Link',
        seed: 4458,
        family: 'custom_asset',
        customAssetId: 'underbody_armor_sway',
        presetId: 'underbody_gt_flatpan',
        geometryParams: {
          armorStyle: 1,
          swaySpec: 0,
          steeringShaft: 0,
          panWidth: 1.44,
          panLength: 2.1,
          swayBarDia: 0.028,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.005, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#232830',
          accentColor: '#d42228',
          roughness: 0.3,
          metalness: 0.45,
          clearcoat: 0.68,
          normalStrength: 0.52,
          wear: 0.1,
          emissiveIntensity: 0.04,
          patternScale: 4.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 28, friction: 0.48, restitution: 0.14, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 270, resonance: 0.76, decaySec: 0.48 },
        vrmAnchors: [
          {
            id: 'steering_rack_pinion',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.drivetrainSockets.steeringRackPinionInput,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
    {
      id: 'underbody_crawler_hd',
      label: 'Rock-Crawler Heavy Belly',
      recipe: {
        version: '1.0.0',
        name: 'Rock-Crawler Boat-Side UHMW/Steel Skid Pan & Heavy Torsion Sway Bar',
        seed: 4495,
        family: 'custom_asset',
        customAssetId: 'underbody_armor_sway',
        presetId: 'underbody_crawler_hd',
        geometryParams: {
          armorStyle: 0,
          swaySpec: 1,
          steeringShaft: 0,
          panWidth: 1.02,
          panLength: 1.6,
          swayBarDia: 0.036,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.008, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#565f6e',
          accentColor: '#2596be',
          roughness: 0.44,
          metalness: 0.84,
          clearcoat: 0.18,
          normalStrength: 0.66,
          wear: 0.34,
          emissiveIntensity: 0.03,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.014, autoGround: true },
        physicsParams: { massKg: 58, friction: 0.44, restitution: 0.1, windStrength: 0, damping: 0.32 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 195, resonance: 0.7, decaySec: 0.54 },
        vrmAnchors: [
          {
            id: 'steering_rack_pinion',
            role: 'strap_mount',
            position: DEFAULT_VEHICLE_HARDPOINTS.drivetrainSockets.steeringRackPinionInput,
            rotationEuler: [0, 0, 0],
          },
        ],
      },
    },
  ],

  generate: (recipe, materials) => {
    const root = new THREE.Group();
    root.name = 'Custom_UnderbodyArmorSway_Asset';
    root.userData.vehicleHardpoints = DEFAULT_VEHICLE_HARDPOINTS;

    const g = recipe.geometryParams;
    const isAeroPan = Math.round(g.armorStyle ?? 0) >= 1;
    const hasRearSway = Math.round(g.swaySpec ?? 0) === 0;
    const hasSteeringShaft = Math.round(g.steeringShaft ?? 0) === 0;
    const panW = THREE.MathUtils.clamp(g.panWidth ?? 1.18, 0.82, 1.6);
    const panL = THREE.MathUtils.clamp(g.panLength ?? 1.85, 1.18, 2.35);
    const swayR = THREE.MathUtils.clamp(g.swayBarDia ?? 0.032, 0.018, 0.042) * 0.5;

    const disposables: Array<{ dispose: () => void }> = [];

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x2b313c, roughness: 0.44, metalness: 0.84 });
    const billetMat = new THREE.MeshStandardMaterial({ color: 0xd8dfe9, roughness: 0.18, metalness: 0.94 });
    const swayCoatMat = new THREE.MeshStandardMaterial({ color: 0xd63620, roughness: 0.34, metalness: 0.55 });
    disposables.push(steelMat, billetMat, swayCoatMat);

    // =========================================================================
    // TIER 0: ARMORED SKID PLATES / FLAT AERO BELLY PAN (`shape.holes` DRAIN SLOTS)
    // =========================================================================
    const panTier = new THREE.Group();
    panTier.name = 'skid_belly_pan_tier';

    const halfW = panW * 0.5;
    const halfL = panL * 0.5;

    // Planar main belly pan with true CW drainage/service cutouts (CCW outer -> CW holes)
    const panShape = new THREE.Shape();
    panShape.moveTo(-halfW, -halfL);
    panShape.lineTo(halfW, -halfL);
    panShape.lineTo(halfW * 0.92, halfL);
    panShape.lineTo(-halfW * 0.92, halfL);
    panShape.closePath();

    for (const hx of [-halfW * 0.46, 0, halfW * 0.46]) {
      for (const hz of [-halfL * 0.45, halfL * 0.45]) {
        const hole = new THREE.Path();
        hole.absarc(hx, hz, isAeroPan ? 0.032 : 0.052, 0, Math.PI * 2, true);
        panShape.holes.push(hole);
      }
    }
    const bellyGeo = new THREE.ExtrudeGeometry(panShape, { depth: 0.012, bevelEnabled: false });
    bellyGeo.rotateX(-Math.PI / 2);
    bellyGeo.translate(0, 0.02, 0);

    const armorParts: THREE.BufferGeometry[] = [bellyGeo];

    // Front angled bash skid plate rising up toward bumper
    const frontBash = new THREE.BoxGeometry(panW * 0.84, 0.014, 0.38);
    frontBash.rotateX(-0.46);
    frontBash.translate(0, 0.1, halfL + 0.16);
    armorParts.push(frontBash);

    // Side boat-side / aero edge strake rails
    for (const side of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.045, isAeroPan ? 0.045 : 0.095, panL * 0.94);
      rail.rotateZ(side * (isAeroPan ? 0 : 0.35));
      rail.translate(side * (halfW + 0.018), isAeroPan ? 0.036 : 0.055, 0);
      armorParts.push(rail);
    }

    // Rear diffuser strake tunnels (Flat Aero Pan) OR rear diff bash skid (Off-Road)
    if (isAeroPan) {
      for (const sx of [-halfW * 0.6, -halfW * 0.22, halfW * 0.22, halfW * 0.6]) {
        const strake = new THREE.BoxGeometry(0.012, 0.072, 0.44);
        strake.translate(sx, 0.052, -halfL - 0.16);
        armorParts.push(strake);
      }
    } else {
      const rearSkid = new THREE.BoxGeometry(panW * 0.72, 0.014, 0.3);
      rearSkid.rotateX(0.38);
      rearSkid.translate(0, 0.075, -halfL - 0.12);
      armorParts.push(rearSkid);
    }

    const panMergedGeo = mergeStaticGeometries(armorParts);
    disposables.push(panMergedGeo);
    const panMesh = new THREE.Mesh(panMergedGeo, materials.primary);
    panMesh.castShadow = true;
    panMesh.receiveShadow = true;
    panTier.add(panMesh);

    // =========================================================================
    // TIER 1: TUBULAR SWAY BARS (ANTI-ROLL BARS), BUSHINGS & HEIM END LINKS
    // =========================================================================
    const swayTier = new THREE.Group();
    swayTier.name = 'sway_bar_tier';

    const swayZList = hasRearSway ? [halfL * 0.74, -halfL * 0.74] : [halfL * 0.74];
    const barParts: THREE.BufferGeometry[] = [];
    const hardwareParts: THREE.BufferGeometry[] = [];

    for (const sz of swayZList) {
      const dir = sz > 0 ? -1 : 1;
      const barW = halfW * 0.88;
      const barY = 0.22;
      const barCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-barW, barY, sz + dir * 0.22),
        new THREE.Vector3(-barW, barY, sz),
        new THREE.Vector3(-barW * 0.5, barY, sz),
        new THREE.Vector3(barW * 0.5, barY, sz),
        new THREE.Vector3(barW, barY, sz),
        new THREE.Vector3(barW, barY, sz + dir * 0.22),
      ]);
      barParts.push(buildBishopTubeGeometry(barCurve, 28, 10, () => swayR));

      // Billet Pillow-Block Chassis Bushings + Adjustable End Links with Heim Joints
      for (const side of [-1, 1]) {
        const bush = new THREE.BoxGeometry(0.056, 0.058, 0.058);
        bush.translate(side * (barW * 0.56), barY, sz);
        hardwareParts.push(bush);

        // End link vertical rod + upper/lower spherical heim eyes
        const linkRod = new THREE.CylinderGeometry(0.008, 0.008, 0.15, 10);
        linkRod.translate(side * barW, barY - 0.075, sz + dir * 0.22);
        hardwareParts.push(linkRod);
        for (const hy of [barY, barY - 0.15]) {
          const eye = new THREE.TorusGeometry(0.016, 0.006, 8, 14);
          eye.rotateY(Math.PI / 2);
          eye.translate(side * barW, hy, sz + dir * 0.22);
          hardwareParts.push(eye);
        }
      }
    }

    const swayBarsGeo = mergeStaticGeometries(barParts);
    const swayHwGeo = mergeStaticGeometries(hardwareParts);
    disposables.push(swayBarsGeo, swayHwGeo);
    const swayBarsMesh = new THREE.Mesh(swayBarsGeo, swayCoatMat);
    swayBarsMesh.castShadow = true;
    swayTier.add(swayBarsMesh, new THREE.Mesh(swayHwGeo, billetMat));

    // =========================================================================
    // TIER 2: ARTICULATED DUAL U-JOINT INTERMEDIATE STEERING COLUMN SHAFT
    // Bridging Pedal Box Firewall Exit -> Steering Rack Input Pinion!
    // =========================================================================
    const steeringShaftGroup = new THREE.Group();
    steeringShaftGroup.name = 'steering_shaft_spin';

    if (hasSteeringShaft) {
      const pTop = new THREE.Vector3(-halfW * 0.42, 0.54, halfL * 0.18);
      const pMid = new THREE.Vector3(-halfW * 0.34, 0.34, halfL * 0.52);
      const pBot = new THREE.Vector3(-halfW * 0.24, 0.2, halfL * 0.8);

      const segUnitGeo = new THREE.CylinderGeometry(0.014, 0.014, 1, 14);
      const ujointBoxGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.068, 12);
      disposables.push(segUnitGeo, ujointBoxGeo);

      const upperSeg = new THREE.Mesh(segUnitGeo, billetMat);
      upperSeg.scale.y = Math.max(0.001, alignObjectBetweenPoints(upperSeg, pTop, pMid));
      const lowerSeg = new THREE.Mesh(segUnitGeo, billetMat);
      lowerSeg.scale.y = Math.max(0.001, alignObjectBetweenPoints(lowerSeg, pMid, pBot));

      const ujUpper = new THREE.Mesh(ujointBoxGeo, materials.accent);
      ujUpper.position.copy(pTop);
      ujUpper.rotation.x = 0.7;
      const ujMid = new THREE.Mesh(ujointBoxGeo, materials.accent);
      ujMid.position.copy(pMid);
      ujMid.rotation.x = 0.85;
      const ujLower = new THREE.Mesh(ujointBoxGeo, steelMat);
      ujLower.position.copy(pBot);
      ujLower.rotation.x = 0.55;

      steeringShaftGroup.add(upperSeg, lowerSeg, ujUpper, ujMid, ujLower);
    }

    root.add(panTier, swayTier, steeringShaftGroup);

    root.userData.stepBenchSpin = (_dt: number, elapsed: number) => {
      swayTier.rotation.z = Math.sin(elapsed * 2.2) * 0.045;
      steeringShaftGroup.rotation.z = Math.sin(elapsed * 2.4) * 0.06;
    };

    const applyExplode = (explodeM: number) => {
      swayTier.position.y = explodeM * 0.65;
      steeringShaftGroup.position.y = explodeM * 0.95;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Underbody Skid Plates, Sway Bars & Steering U-Joint Shaft
  const panW = params.panWidth ?? 1.18;
  const panL = params.panLength ?? 1.85;

  const panGeo = new THREE.BoxGeometry(panW, 0.016, panL);
  const barGeo = new THREE.CylinderGeometry(0.016, 0.016, panW * 0.88, 12);
  barGeo.rotateZ(Math.PI / 2);
  disposables.push(panGeo, barGeo);

  const panTier = new THREE.Group();
  panTier.name = 'skid_belly_pan_tier';
  const pan = new THREE.Mesh(panGeo, primaryMat);
  pan.position.y = 0.02;
  panTier.add(pan);

  const swayTier = new THREE.Group();
  swayTier.name = 'sway_bar_tier';
  const bar = new THREE.Mesh(barGeo, accentMat);
  bar.position.set(0, 0.22 + recipe.constructionTiers.explodeM * 0.65, panL * 0.36);
  swayTier.add(bar);

  root.add(panTier, swayTier);
  const update = (_dt: number, _elapsed: number) => {};`,
};
