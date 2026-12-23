import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { AnatomicalCrossStation, buildLoftedAnatomicalShell } from './trexSkullJaw';
import { createBrachioSkinTextureSuite } from './brachioTextures';
import { buildBrachioNeckAssembly, buildBrachioSkullAndJaw, smoothResampleStations } from './brachioHeadNeck';
import { buildBrachioColumnarLegRig, buildBrachioTailAssembly } from './brachioLegsTail';
import { makeCustomRecipe } from './recipeHelper';
import { VrmAnchor } from '../types/recipe';

/**
 * MAIN OBJECT: Procedural Brachiosaurus (Towering Jurassic Sauropod & 4-Leg Columnar Quadruped IK)
 * Directly inspired by the classic Jurassic Park Brachiosaurus anatomy & museum sculpture:
 * - Signature giraffe-sloped sauropod silhouette: towering columnar forelimbs dramatically taller
 *   than hindlimbs, creating a steeply downward-sloping dorsal backline (~27° from massive rounded
 *   high shoulder withers down to the lower rounded hips & sacrum).
 * - Massive deep bulging barrel chest & ribcage with sculpted armpit, shoulder, and groin skin folds.
 * - Towering 2-segment S-curved Parallel-Transport Bishop neck with horizontal elephantine throat
 *   rings & soft ventral dewlap, crowned by the iconic high-domed bony nasal crest skull, forward
 *   elliptical nares, blunt spatulate grazing snout, warm round eyes with crinkled eyelids, and
 *   articulated herbivore chewing jaw with peg teeth.
 * - 512px normal-mapped cracked elephantine leather PBR hide (sunlit stone-grey / olive-taupe dorsal
 *   blending to dusty warm parchment throat & belly, dusty matte crevices vs weathered leather pads).
 * - Optional timber-and-brass Saddled Canopy Howdah with twin VRM rider + scout observation anchors!
 */
export const BRACHIOSAURUS_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'brachiosaurus_creature_v2',
  shortLabel: 'Procedural Brachiosaurus',
  name: 'Procedural Brachiosaurus (Towering Sauropod, Domed Crest & 4-Leg Columnar IK)',
  category: 'Creatures & Biomechanics',
  description:
    'Museum-grade procedural Brachiosaurus with 512px cracked elephantine hide normal maps, iconic high-shouldered giraffe-sloped barrel torso, towering 2-segment S-curved wrinkled neck, domed nasal-crest skull with warm round eyes & grazing jaw, 4-leg columnar quadruped analytical IK (single inner thumb claw on forefeet, 3 claws on hindfeet), muscular counterbalancing tail, and optional Saddled Canopy Howdah with VRM anchors.',
  sliders: [
    {
      key: 'lineageMode',
      label: 'Lineage (0=Jurassic Meadow 1=Canopy Ochre 2=Slate Bull 3=Canopy Howdah)',
      min: 0,
      max: 3,
      step: 1,
      unit: '',
    },
    { key: 'totalHeightM', label: 'Head Crown Height', min: 3.6, max: 5.2, step: 0.1, unit: 'm' },
    { key: 'bodyBulk', label: 'Barrel Chest & Hide Bulk', min: 0.85, max: 1.28, step: 0.04, unit: '×' },
    { key: 'neckReachDeg', label: 'Neck Reach (-18=Graze +18=Canopy)', min: -18, max: 18, step: 1, unit: '°' },
    { key: 'neckTurn', label: 'Neck Graceful S-Turn', min: -1.0, max: 1.0, step: 0.05, unit: '' },
    { key: 'jawChewOpen', label: 'Grazing Mouth Opening', min: 0.0, max: 1.0, step: 0.04, unit: '' },
    { key: 'tailSweep', label: 'Tail Counterbalance Sweep', min: -1.0, max: 1.0, step: 0.05, unit: '' },
    { key: 'gaitSpeed', label: 'Quadruped Stride Speed', min: 0.0, max: 1.4, step: 0.08, unit: 'Hz' },
  ],
  presets: [
    {
      id: 'brachio_jp_meadow',
      label: 'Jurassic Park Meadow',
      recipe: makeCustomRecipe({
        customAssetId: 'brachiosaurus_creature_v2',
        presetId: 'brachio_jp_meadow',
        name: 'Brachiosaurus — Jurassic Park Sunlit Meadow',
        seed: 9611,
        geometryParams: {
          lineageMode: 0,
          totalHeightM: 4.65,
          bodyBulk: 1.04,
          neckReachDeg: 4,
          neckTurn: 0.18,
          jawChewOpen: 0.16,
          tailSweep: 0.36,
          gaitSpeed: 0.0,
        },
        baseColor: '#736d5e',
        accentColor: '#cfc3a8',
        roughness: 0.82,
        metalness: 0.02,
        clearcoat: 0.03,
        colliderStrategy: 'convex_hull',
        massKg: 38000,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'brachio_canopy_reacher',
      label: 'Canopy Reacher',
      recipe: makeCustomRecipe({
        customAssetId: 'brachiosaurus_creature_v2',
        presetId: 'brachio_canopy_reacher',
        name: 'Brachiosaurus — High Treetop Canopy Grazer',
        seed: 9612,
        geometryParams: {
          lineageMode: 1,
          totalHeightM: 4.95,
          bodyBulk: 0.98,
          neckReachDeg: 16,
          neckTurn: -0.28,
          jawChewOpen: 0.52,
          tailSweep: -0.45,
          gaitSpeed: 0.0,
        },
        baseColor: '#7a6c52',
        accentColor: '#d4c39f',
        roughness: 0.80,
        metalness: 0.02,
        clearcoat: 0.03,
        colliderStrategy: 'convex_hull',
        massKg: 35500,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'brachio_river_bull',
      label: 'River Crossing Bull',
      recipe: makeCustomRecipe({
        customAssetId: 'brachiosaurus_creature_v2',
        presetId: 'brachio_river_bull',
        name: 'Brachiosaurus — Heavy Weathered Slate Alpha Bull',
        seed: 9613,
        geometryParams: {
          lineageMode: 2,
          totalHeightM: 4.8,
          bodyBulk: 1.16,
          neckReachDeg: -6,
          neckTurn: 0.32,
          jawChewOpen: 0.18,
          tailSweep: 0.55,
          gaitSpeed: 0.64,
        },
        baseColor: '#525754',
        accentColor: '#b4afa0',
        roughness: 0.76,
        metalness: 0.03,
        clearcoat: 0.05,
        colliderStrategy: 'convex_hull',
        massKg: 44000,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'brachio_canopy_howdah',
      label: 'Saddled Canopy Howdah',
      recipe: makeCustomRecipe({
        customAssetId: 'brachiosaurus_creature_v2',
        presetId: 'brachio_canopy_howdah',
        name: 'Brachiosaurus — Expedition Canopy Howdah & Twin VRM Rig',
        seed: 9614,
        geometryParams: {
          lineageMode: 3,
          totalHeightM: 4.7,
          bodyBulk: 1.08,
          neckReachDeg: 6,
          neckTurn: 0.12,
          jawChewOpen: 0.22,
          tailSweep: 0.28,
          gaitSpeed: 0.56,
        },
        baseColor: '#696254',
        accentColor: '#c9b998',
        roughness: 0.80,
        metalness: 0.02,
        clearcoat: 0.04,
        colliderStrategy: 'convex_hull',
        massKg: 41000,
        foleyProfile: 'hollow_wood',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const lineage = THREE.MathUtils.clamp(Math.round(g.lineageMode ?? 0), 0, 3);
    const totalHeightM = THREE.MathUtils.clamp(g.totalHeightM ?? 4.65, 3.6, 5.2);
    const bodyBulk = THREE.MathUtils.clamp(g.bodyBulk ?? 1.04, 0.85, 1.28);
    const neckReachDeg = THREE.MathUtils.clamp(g.neckReachDeg ?? 4, -18, 18);
    const neckTurn = THREE.MathUtils.clamp(g.neckTurn ?? 0.18, -1, 1);
    const jawChewOpen = THREE.MathUtils.clamp(g.jawChewOpen ?? 0.24, 0, 1);
    const tailSweep = THREE.MathUtils.clamp(g.tailSweep ?? 0.36, -1, 1);
    const gaitSpeed = THREE.MathUtils.clamp(g.gaitSpeed ?? 0.0, 0, 1.4);

    const S = totalHeightM / 4.65;
    const hasHowdah = lineage === 3;
    const disposables: Array<{ dispose: () => void }> = [];

    const baseHex = recipe.materialParams.baseColor || '#6f695a';
    const bellyHex = recipe.materialParams.accentColor || '#c7bba0';

    // Synchronized 512px Cracked Elephantine Sauropod Hide PBR Texture Suite
    const tex = createBrachioSkinTextureSuite({
      seed: recipe.seed,
      baseColorHex: baseHex,
      bellyColorHex: bellyHex,
      mottleIntensity: lineage === 2 ? 0.88 : 0.74,
      disposables,
    });

    const dorsalHideMat = new THREE.MeshPhysicalMaterial({
      color: tex.dorsalMap ? 0xffffff : new THREE.Color(baseHex),
      map: tex.dorsalMap,
      normalMap: tex.dorsalNormalMap,
      normalScale: new THREE.Vector2(0.50, 0.50),
      roughness: tex.roughnessMap ? 1.0 : (recipe.materialParams.roughness ?? 0.82),
      roughnessMap: tex.roughnessMap,
      metalness: 0.02,
      clearcoat: 0.03,
    });
    const legHideMat = new THREE.MeshStandardMaterial({
      color: tex.legHideMap ? 0xffffff : new THREE.Color(baseHex).multiplyScalar(0.92),
      map: tex.legHideMap,
      normalMap: tex.legHideNormalMap,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughness: 0.84,
      metalness: 0.02,
    });
    const creviceMat = new THREE.MeshStandardMaterial({ color: 0x1a1714, roughness: 0.94 });
    const keratinMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b352c,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.18,
    });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.34, metalness: 0.04 });
    const mouthMat = new THREE.MeshPhysicalMaterial({ color: 0x8e4c52, roughness: 0.42, clearcoat: 0.38 });
    const eyeIrisMat = new THREE.MeshPhysicalMaterial({
      color: tex.irisMap ? 0xffffff : 0x5c3e20,
      map: tex.irisMap,
      roughness: 0.14,
      clearcoat: 0.85,
    });
    const eyeCorneaMat = new THREE.MeshPhysicalMaterial({
      color: 0x050505,
      transparent: true,
      opacity: 0.06,
      roughness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.72, metalness: 0.04 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x452917, roughness: 0.64, metalness: 0.05 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc99c42, roughness: 0.28, metalness: 0.86 });

    disposables.push(
      dorsalHideMat,
      legHideMat,
      creviceMat,
      keratinMat,
      toothMat,
      mouthMat,
      eyeIrisMat,
      eyeCorneaMat,
      timberMat,
      leatherMat,
      brassMat,
    );

    const root = new THREE.Group();
    root.name = 'brachiosaurus_creature_root';

    // Core world-space skeletal hardpoints matching the iconic giraffe-sloped silhouette!
    // Torso center sits at (0, torsoCenterY, torsoCenterZ)
    const torsoCenterY = 1.62 * S;
    const torsoCenterZ = -0.10 * S;

    const shoulderHalfX = 0.35 * S * bodyBulk;
    const shoulderLocalY = 0.24 * S; // World Y = 1.86 * S (HIGH front shoulders!)
    const shoulderLocalZ = 0.64 * S; // World Z = +0.54 * S

    const hipHalfX = 0.32 * S * bodyBulk;
    const hipLocalY = -0.24 * S; // World Y = 1.38 * S (LOWER hind hips -> dramatic ~27° back slope!)
    const hipLocalZ = -0.72 * S; // World Z = -0.82 * S

    // =========================================================================
    // TIER 1: STEEPLY SLOPED DEEP-BARREL SAUROPOD TORSO & DRAPED SKIN FOLDS
    // =========================================================================
    const bodyPivot = new THREE.Group();
    bodyPivot.name = 'brachio_torso_tier';
    bodyPivot.position.set(0, torsoCenterY, torsoCenterZ);

    // Stations in torsoPivot local space (-Z = rump/sacrum, +Z = high bulging brisket & shoulder withers!)
    const torsoStations: AnatomicalCrossStation[] = [
      // Sacral tail root tucked cleanly inside emerging muscular tail base
      { z: -1.16 * S, yCenter: -0.26 * S, halfWidth: 0.17 * S * bodyBulk, halfHeightTop: 0.17 * S, halfHeightBottom: 0.15 * S, boxiness: 0.14 },
      // Smoothly sloping pelvic haunches flowing tangentially into the tail
      { z: -0.82 * S, yCenter: -0.16 * S, halfWidth: 0.46 * S * bodyBulk, halfHeightTop: 0.40 * S, halfHeightBottom: 0.35 * S, boxiness: 0.20 },
      // Deep sagging hind belly & upward-sloping lumbar spine
      { z: -0.36 * S, yCenter: -0.02 * S, halfWidth: 0.57 * S * bodyBulk, halfHeightTop: 0.56 * S, halfHeightBottom: 0.50 * S, boxiness: 0.24 },
      // MASSIVE DEEP BARREL RIBCAGE (widest & deepest mid-torso!)
      { z: 0.14 * S, yCenter: 0.12 * S, halfWidth: 0.62 * S * bodyBulk, halfHeightTop: 0.68 * S, halfHeightBottom: 0.58 * S, boxiness: 0.25 },
      // TOWERING HIGH MUSCULAR SHOULDER WITHERS & DEEP BRISKET CHEST!
      { z: 0.62 * S, yCenter: 0.26 * S, halfWidth: 0.56 * S * bodyBulk, halfHeightTop: 0.66 * S, halfHeightBottom: 0.56 * S, boxiness: 0.26 },
      // Forward sloping muscular chest prow & neck collar base
      { z: 0.92 * S, yCenter: 0.34 * S, halfWidth: 0.38 * S * bodyBulk, halfHeightTop: 0.44 * S, halfHeightBottom: 0.36 * S, boxiness: 0.20 },
      // Rounded anterior sternum tucked cleanly inside thick muscular neck base
      { z: 1.08 * S, yCenter: 0.40 * S, halfWidth: 0.16 * S * bodyBulk, halfHeightTop: 0.18 * S, halfHeightBottom: 0.15 * S, boxiness: 0.14 },
    ];

    const smoothTorsoStations = smoothResampleStations(torsoStations, 26);
    const torsoGeo = buildLoftedAnatomicalShell(smoothTorsoStations, 36, (vx, _vy, vz, u, theta) => {
      const z = vz / S;
      const absSin = Math.abs(Math.sin(theta));
      const cosT = Math.cos(theta);
      let dx = 0;
      let dy = 0;

      // Smooth muscular withers hump above the front shoulders (z ~ 0.25..0.95, top)
      if (cosT > 0.25 && z > 0.25 && z < 0.95) {
        const wEnv = Math.sin(Math.PI * THREE.MathUtils.clamp((z - 0.25) / 0.70, 0, 1));
        dy += 0.068 * S * wEnv * Math.pow(cosT, 1.5);
      }

      // Soft dorsal spine ridge sloping smoothly down the back
      if (cosT > 0.72) {
        const ridge = Math.pow((cosT - 0.72) / 0.28, 1.6);
        dy += 0.018 * S * ridge * Math.sin(Math.PI * THREE.MathUtils.clamp(u, 0.08, 0.92));
      }

      // Supple draped elephantine skin folds behind the front shoulder & ahead of the hind thigh
      const shoulderFold = Math.exp(-Math.pow((z - 0.34) / 0.18, 2)) * absSin * (cosT < 0.3 ? 1.0 : 0.35);
      const flankFold = Math.exp(-Math.pow((z + 0.42) / 0.20, 2)) * absSin * (cosT < 0.25 ? 1.0 : 0.3);
      dx += Math.sign(vx) * (shoulderFold * 0.020 + flankFold * 0.018) * S;

      // Smooth muscular scapula & pelvic haunch fullness sculpted integrally into torso
      const scapEnv = Math.exp(-Math.pow((z - 0.62) / 0.28, 2)) * Math.exp(-Math.pow((cosT - 0.14) / 0.62, 2));
      const hipEnv = Math.exp(-Math.pow((z + 0.78) / 0.28, 2)) * Math.exp(-Math.pow((cosT + 0.06) / 0.62, 2));
      dx += Math.sign(vx) * (scapEnv * 0.088 + hipEnv * 0.076) * S * bodyBulk;

      return { dx, dy };
    });

    // True 1:1 isotropic leather grain aspect ratio on the deep barrel torso (zero stretched vertical stripes!)
    const tUv = torsoGeo.getAttribute('uv');
    if (tUv) {
      for (let i = 0; i < tUv.count; i++) {
        tUv.setX(i, tUv.getX(i) * 0.42);
      }
      tUv.needsUpdate = true;
    }

    // Use pure organically-sculpted continuous torso shell (zero detached sphere eggs!)
    disposables.push(torsoGeo);
    const torsoMesh = new THREE.Mesh(torsoGeo, dorsalHideMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    bodyPivot.add(torsoMesh);

    // =========================================================================
    // TIER 2: TOWERING 2-SEGMENT S-NECK & ICONIC DOMED-CREST SKULL
    // =========================================================================
    const neckHeadTier = new THREE.Group();
    neckHeadTier.name = 'brachio_neck_head_tier';
    const neckBaseLocal = new THREE.Vector3(0, 0.44 * S, 0.84 * S);

    const neck = buildBrachioNeckAssembly({
      neckLengthM: 2.50 * S,
      baseRadiusM: 0.35 * S * Math.sqrt(bodyBulk),
      reachAngleDeg: neckReachDeg,
      neckTurn,
      seed: recipe.seed,
      dorsalHideMat,
      disposables,
    });
    neck.neckBasePivot.position.copy(neckBaseLocal);

    const skull = buildBrachioSkullAndJaw({
      headScale: 0.85 * S,
      seed: recipe.seed,
      dorsalHideMat,
      creviceMat,
      toothMat,
      mouthMat,
      eyeIrisMat,
      eyeCorneaMat,
      disposables,
    });

    const headPivot = new THREE.Group();
    headPivot.name = 'brachio_head_pivot';
    headPivot.position.copy(neck.headMountPosLocalToUpper);
    headPivot.rotation.set(neck.headMountPitchRad, neck.headMountYawRad, 0);
    headPivot.add(skull.skullGroup);
    neck.neckUpperPivot.add(headPivot);

    neckHeadTier.add(neck.neckBasePivot);
    bodyPivot.add(neckHeadTier);

    // =========================================================================
    // TIER 3: HEAVY MUSCULAR COUNTERBALANCING TAIL (SEAMLESS TANGENTIAL SACRAL FLOW)
    // =========================================================================
    const tail = buildBrachioTailAssembly({
      tailLengthM: 1.84 * S,
      baseRadiusM: 0.25 * S * Math.sqrt(bodyBulk),
      tailSweep,
      dorsalHideMat,
      disposables,
    });
    const tailBaseLocal = new THREE.Vector3(0, -0.24 * S, -0.96 * S);
    tail.tailPivot.position.copy(tailBaseLocal);
    bodyPivot.add(tail.tailPivot);

    // =========================================================================
    // OPTIONAL EXPEDITION CANOPY HOWDAH (Lineage 3)
    // =========================================================================
    const howdahBaseLocal = new THREE.Vector3(0, 0.88 * S, 0.34 * S);
    let howdahGroup: THREE.Group | null = null;
    if (hasHowdah) {
      howdahGroup = new THREE.Group();
      howdahGroup.name = 'brachio_canopy_howdah';
      howdahGroup.position.copy(howdahBaseLocal);

      const woodParts: THREE.BufferGeometry[] = [];
      const leatherParts: THREE.BufferGeometry[] = [];
      const brassParts: THREE.BufferGeometry[] = [];

      // Curved timber deck bolted over padded leather saddle blankets on high shoulder withers
      const deck = makeChamferedBoxGeo(0.76 * S, 0.07 * S, 0.92 * S, 0.015 * S);
      deck.translate(0, 0.08 * S, 0);
      woodParts.push(deck);

      // Front & rear upholstered bench seats inside the howdah
      const frontBench = makeChamferedBoxGeo(0.54 * S, 0.06 * S, 0.24 * S, 0.014 * S);
      frontBench.translate(0, 0.16 * S, 0.22 * S);
      const rearBench = makeChamferedBoxGeo(0.54 * S, 0.06 * S, 0.24 * S, 0.014 * S);
      rearBench.translate(0, 0.16 * S, -0.22 * S);
      leatherParts.push(frontBench, rearBench);

      // Padded leather girth straps wrapping down around the massive barrel chest
      const girthA = new THREE.TorusGeometry(0.56 * S * bodyBulk, 0.032 * S, 8, 22);
      girthA.scale(1.04, 1.18, 0.72);
      girthA.translate(0, -0.56 * S, 0.16 * S);
      const girthB = new THREE.TorusGeometry(0.54 * S * bodyBulk, 0.030 * S, 8, 22);
      girthB.scale(1.04, 1.14, 0.72);
      girthB.translate(0, -0.62 * S, -0.22 * S);
      leatherParts.push(girthA, girthB);

      // 4 corner timber stanchions + brass perimeter observation rail!
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.CylinderGeometry(0.022 * S, 0.026 * S, 0.42 * S, 8);
          post.translate(sx * 0.34 * S, 0.29 * S, sz * 0.42 * S);
          woodParts.push(post);

          const finial = new THREE.SphereGeometry(0.034 * S, 8, 8);
          finial.translate(sx * 0.34 * S, 0.51 * S, sz * 0.42 * S);
          brassParts.push(finial);
        }
        const sideRail = new THREE.CylinderGeometry(0.016 * S, 0.016 * S, 0.86 * S, 8);
        sideRail.rotateX(Math.PI * 0.5);
        sideRail.translate(sx * 0.34 * S, 0.46 * S, 0);
        brassParts.push(sideRail);
      }
      for (const sz of [-1, 1]) {
        const endRail = new THREE.CylinderGeometry(0.016 * S, 0.016 * S, 0.70 * S, 8);
        endRail.rotateZ(Math.PI * 0.5);
        endRail.translate(0, 0.46 * S, sz * 0.42 * S);
        brassParts.push(endRail);
      }

      const wGeo = mergeStaticGeometries(woodParts);
      const lGeo = mergeStaticGeometries(leatherParts);
      const bGeo = mergeStaticGeometries(brassParts);
      disposables.push(wGeo, lGeo, bGeo);

      const wMesh = new THREE.Mesh(wGeo, timberMat);
      wMesh.castShadow = true;
      const lMesh = new THREE.Mesh(lGeo, leatherMat);
      lMesh.castShadow = true;
      const bMesh = new THREE.Mesh(bGeo, brassMat);
      bMesh.castShadow = true;
      howdahGroup.add(wMesh, lMesh, bMesh);
      bodyPivot.add(howdahGroup);
    }

    // =========================================================================
    // TIER 4: 4-LEG COLUMNAR QUADRUPED ANALYTICAL IK RIG (TALL FORE + STOUT HIND)
    // =========================================================================
    const legsTier = new THREE.Group();
    legsTier.name = 'brachio_columnar_legs_tier';

    const footHeightM = 0.16 * S;
    const lenUpperF = 0.88 * S;
    const lenLowerF = 0.88 * S;
    const lenUpperR = 0.66 * S;
    const lenLowerR = 0.62 * S;
    const legBaseR = 0.205 * S * Math.sqrt(bodyBulk);

    const frontLeft = buildBrachioColumnarLegRig({
      name: 'brachio_leg_front_L',
      isFront: true,
      sideSign: 1,
      lenUpper: lenUpperF,
      lenLower: lenLowerF,
      footHeightM,
      baseRadiusM: legBaseR * 1.04,
      legHideMat,
      keratinClawMat: keratinMat,
      disposables,
    });
    const frontRight = buildBrachioColumnarLegRig({
      name: 'brachio_leg_front_R',
      isFront: true,
      sideSign: -1,
      lenUpper: lenUpperF,
      lenLower: lenLowerF,
      footHeightM,
      baseRadiusM: legBaseR * 1.04,
      legHideMat,
      keratinClawMat: keratinMat,
      disposables,
    });
    const rearLeft = buildBrachioColumnarLegRig({
      name: 'brachio_leg_rear_L',
      isFront: false,
      sideSign: 1,
      lenUpper: lenUpperR,
      lenLower: lenLowerR,
      footHeightM,
      baseRadiusM: legBaseR * 0.98,
      legHideMat,
      keratinClawMat: keratinMat,
      disposables,
    });
    const rearRight = buildBrachioColumnarLegRig({
      name: 'brachio_leg_rear_R',
      isFront: false,
      sideSign: -1,
      lenUpper: lenUpperR,
      lenLower: lenLowerR,
      footHeightM,
      baseRadiusM: legBaseR * 0.98,
      legHideMat,
      keratinClawMat: keratinMat,
      disposables,
    });

    legsTier.add(frontLeft.rootGroup, frontRight.rootGroup, rearLeft.rootGroup, rearRight.rootGroup);
    root.add(bodyPivot, legsTier);

    // Zero-GC scratch vectors for live pose & 4-leg analytical IK updates
    const shLeftLocal = new THREE.Vector3(shoulderHalfX, shoulderLocalY, shoulderLocalZ);
    const shRightLocal = new THREE.Vector3(-shoulderHalfX, shoulderLocalY, shoulderLocalZ);
    const hipLeftLocal = new THREE.Vector3(hipHalfX, hipLocalY, hipLocalZ);
    const hipRightLocal = new THREE.Vector3(-hipHalfX, hipLocalY, hipLocalZ);

    const shLeftWorld = new THREE.Vector3();
    const shRightWorld = new THREE.Vector3();
    const hipLeftWorld = new THREE.Vector3();
    const hipRightWorld = new THREE.Vector3();

    const footFL = new THREE.Vector3();
    const footFR = new THREE.Vector3();
    const footRL = new THREE.Vector3();
    const footRR = new THREE.Vector3();

    const baseJawDeg = jawChewOpen * 22;

    const applyCreaturePose = (elapsedSec: number, explodeM: number) => {
      const isWalking = gaitSpeed > 0.04;
      const walkPhase = elapsedSec * gaitSpeed * Math.PI * 2;

      const bobY = isWalking
        ? Math.sin(walkPhase * 2) * 0.022 * S
        : Math.sin(elapsedSec * 0.9) * 0.008 * S;
      const swayX = isWalking ? Math.sin(walkPhase) * 0.028 * S : 0;
      const rollZ = isWalking ? Math.cos(walkPhase) * 0.022 : 0;
      const breathPitch = Math.sin(elapsedSec * 0.9) * 0.008;

      bodyPivot.position.set(swayX, torsoCenterY + bobY + explodeM * 0.34, torsoCenterZ);
      bodyPivot.rotation.set(breathPitch, 0, rollZ);
      bodyPivot.updateMatrix();

      // Clean multi-tier anatomical explode offsets
      neckHeadTier.position.set(0, explodeM * 0.28, explodeM * 0.38);
      tail.tailPivot.position.set(
        tailBaseLocal.x,
        tailBaseLocal.y + explodeM * 0.10,
        tailBaseLocal.z - explodeM * 0.46,
      );
      if (howdahGroup) {
        howdahGroup.position.set(howdahBaseLocal.x, howdahBaseLocal.y + explodeM * 0.42, howdahBaseLocal.z);
      }

      // Majestic slow sinusoidal neck sway & counterbalancing tail sweep on seamless continuous meshes!
      if (elapsedSec === 0) {
        neck.neckBasePivot.rotation.set(0, 0, 0);
        neck.neckUpperPivot.rotation.set(0, 0, 0);
        headPivot.rotation.set(neck.headMountPitchRad, neck.headMountYawRad, 0);
        tail.tailPivot.rotation.set(0, 0, 0);
        tail.tailTipPivot.rotation.set(0, 0, 0);
      } else {
        const neckWave = isWalking ? walkPhase : elapsedSec * 0.72;
        neck.neckBasePivot.rotation.x = Math.sin(neckWave) * 0.038;
        neck.neckBasePivot.rotation.y = Math.cos(neckWave * 0.65) * 0.056;
        neck.neckUpperPivot.rotation.set(0, 0, 0);

        headPivot.rotation.set(
          neck.headMountPitchRad - Math.sin(neckWave - 1.1) * 0.055,
          neck.headMountYawRad + Math.sin(elapsedSec * 0.55) * 0.11,
          0,
        );

        const tailWave = isWalking ? walkPhase + Math.PI * 0.4 : elapsedSec * 0.85;
        tail.tailPivot.rotation.y = Math.sin(tailWave) * (isWalking ? 0.12 : 0.075);
        tail.tailPivot.rotation.x = Math.cos(tailWave * 0.8) * 0.025;
        tail.tailTipPivot.rotation.set(0, 0, 0);
      }

      const liveJaw =
        elapsedSec === 0
          ? baseJawDeg
          : THREE.MathUtils.clamp(baseJawDeg + Math.sin(elapsedSec * 1.9) * (2.6 + jawChewOpen * 2.5), 0, 26);
      skull.applyJawAngleDeg(liveJaw, elapsedSec);

      // Compute world socket positions for all 4 columnar legs
      shLeftWorld.copy(shLeftLocal).applyMatrix4(bodyPivot.matrix);
      shRightWorld.copy(shRightLocal).applyMatrix4(bodyPivot.matrix);
      hipLeftWorld.copy(hipLeftLocal).applyMatrix4(bodyPivot.matrix);
      hipRightWorld.copy(hipRightLocal).applyMatrix4(bodyPivot.matrix);

      shLeftWorld.x += explodeM * 0.30;
      shRightWorld.x -= explodeM * 0.30;
      hipLeftWorld.x += explodeM * 0.30;
      hipRightWorld.x -= explodeM * 0.30;

      const frontX = shoulderHalfX + 0.065 * S + explodeM * 0.30;
      const rearX = hipHalfX + 0.055 * S + explodeM * 0.30;
      const frontBaseZ = torsoCenterZ + shoulderLocalZ;
      const rearBaseZ = torsoCenterZ + hipLocalZ;

      if (!isWalking || elapsedSec === 0) {
        // Museum-statue natural walking-midstride stance (just like the Prime 1 Studio reference photo!)
        // Left foreleg stepped boldly forward, right foreleg solidly planted, hindlegs staggered!
        footFL.set(frontX, 0, frontBaseZ + 0.22 * S);
        footFR.set(-frontX, 0, frontBaseZ - 0.12 * S);
        footRL.set(rearX, 0, rearBaseZ - 0.10 * S);
        footRR.set(-rearX, 0, rearBaseZ + 0.16 * S);

        frontLeft.updatePose(shLeftWorld, footFL, 0);
        frontRight.updatePose(shRightWorld, footFR, 0);
        rearLeft.updatePose(hipLeftWorld, footRL, 0);
        rearRight.updatePose(hipRightWorld, footRR, 0);
      } else {
        // Heavy 4-beat lateral-sequence quadruped sauropod walk (RL -> FL -> RR -> FR)!
        const strideZ = 0.26 * S;
        const stepH = 0.11 * S;
        const evalFoot = (phase: number, out: THREE.Vector3, x: number, baseZ: number) => {
          const swing = Math.sin(phase);
          const lift01 = Math.max(0, Math.cos(phase));
          out.set(x, lift01 * stepH, baseZ + swing * strideZ);
          return lift01;
        };

        const liftFL = evalFoot(walkPhase, footFL, frontX, frontBaseZ);
        const liftRR = evalFoot(walkPhase + Math.PI * 0.5, footRR, -rearX, rearBaseZ);
        const liftFR = evalFoot(walkPhase + Math.PI, footFR, -frontX, frontBaseZ);
        const liftRL = evalFoot(walkPhase + Math.PI * 1.5, footRL, rearX, rearBaseZ);

        frontLeft.updatePose(shLeftWorld, footFL, liftFL);
        frontRight.updatePose(shRightWorld, footFR, liftFR);
        rearLeft.updatePose(hipLeftWorld, footRL, liftRL);
        rearRight.updatePose(hipRightWorld, footRR, liftRR);
      }
    };

    // Apply deterministic t = 0 museum pose before grounding & collider synthesis
    applyCreaturePose(0, 0);

    // Expose complete 7-anchor VRM Rider + Observation Scout rig flush atop the Brachiosaurus shoulder withers
    const riderSeatY = torsoCenterY + howdahBaseLocal.y + (hasHowdah ? 0.24 * S : 0.22 * S);
    const scoutSeatY = torsoCenterY + howdahBaseLocal.y + (hasHowdah ? 0.24 * S : 0.06 * S);
    const riderSeatZ = torsoCenterZ + howdahBaseLocal.z + 0.22 * S;
    const scoutSeatZ = torsoCenterZ + howdahBaseLocal.z - 0.24 * S;
    const footX = (hasHowdah ? 0.30 : 0.62) * S * bodyBulk;
    const footY = hasHowdah ? riderSeatY - 0.14 * S : riderSeatY - 0.44 * S;
    const footZ = riderSeatZ + (hasHowdah ? 0.12 : 0.06) * S;

    const vrmAnchors: VrmAnchor[] = [
      {
        id: 'brachio_mahout_seat',
        role: 'sit_bone',
        occupant: 'rider',
        position: [0, Number(riderSeatY.toFixed(4)), Number(riderSeatZ.toFixed(4))],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'brachio_rail_grip_l',
        role: 'hand_grip_l',
        occupant: 'rider',
        position: [Number((0.32 * S).toFixed(4)), Number((riderSeatY + 0.28 * S).toFixed(4)), Number((riderSeatZ + 0.22 * S).toFixed(4))],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'brachio_rail_grip_r',
        role: 'hand_grip_r',
        occupant: 'rider',
        position: [Number((-0.32 * S).toFixed(4)), Number((riderSeatY + 0.28 * S).toFixed(4)), Number((riderSeatZ + 0.22 * S).toFixed(4))],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'brachio_stirrup_foot_l',
        role: 'foot_rest_l',
        occupant: 'rider',
        position: [Number(footX.toFixed(4)), Number(footY.toFixed(4)), Number(footZ.toFixed(4))],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'brachio_stirrup_foot_r',
        role: 'foot_rest_r',
        occupant: 'rider',
        position: [Number((-footX).toFixed(4)), Number(footY.toFixed(4)), Number(footZ.toFixed(4))],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'brachio_canopy_scout_seat',
        role: 'passenger_sit_bone',
        occupant: 'pillion',
        position: [0, Number(scoutSeatY.toFixed(4)), Number(scoutSeatZ.toFixed(4))],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'brachio_canopy_look_target',
        role: 'look_target',
        position: [0, Number((4.45 * S).toFixed(4)), Number((2.35 * S).toFixed(4))],
        rotationEuler: [0, 0, 0],
      },
    ];

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: true,
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
      update: (_dt, elapsedSec, explodeM) => {
        applyCreaturePose(elapsedSec, explodeM);
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const h = THREE.MathUtils.clamp(recipe.geometryParams.totalHeightM ?? 4.65, 3.6, 5.2);
    const S = h / 4.65;
    return `
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(${(0.56 * S).toFixed(3)}, ${(1.45 * S).toFixed(3)}, 10, 18), primaryMat);
  torso.rotation.x = Math.PI / 2 - 0.36;
  torso.position.set(0, ${(1.62 * S).toFixed(3)}, ${(-0.10 * S).toFixed(3)});
  root.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(${(0.14 * S).toFixed(3)}, ${(0.34 * S).toFixed(3)}, ${(2.55 * S).toFixed(3)}, 16), primaryMat);
  neck.position.set(0, ${(3.12 * S).toFixed(3)}, ${(1.48 * S).toFixed(3)});
  neck.rotation.x = 0.42;
  root.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(${(0.18 * S).toFixed(3)}, ${(0.26 * S).toFixed(3)}, ${(0.52 * S).toFixed(3)}), primaryMat);
  head.position.set(0, ${(4.42 * S).toFixed(3)}, ${(2.24 * S).toFixed(3)});
  root.add(head);
  for (const sgn of [-1, 1]) {
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(${(0.22 * S).toFixed(3)}, ${(0.18 * S).toFixed(3)}, ${(1.86 * S).toFixed(3)}, 12), secondaryMat);
    fl.position.set(sgn * ${(0.42 * S).toFixed(3)}, ${(0.93 * S).toFixed(3)}, ${(0.54 * S).toFixed(3)});
    root.add(fl);
    const rl = new THREE.Mesh(new THREE.CylinderGeometry(${(0.21 * S).toFixed(3)}, ${(0.17 * S).toFixed(3)}, ${(1.38 * S).toFixed(3)}, 12), secondaryMat);
    rl.position.set(sgn * ${(0.39 * S).toFixed(3)}, ${(0.69 * S).toFixed(3)}, ${(-0.82 * S).toFixed(3)});
    root.add(rl);
  }`;
  },
};
