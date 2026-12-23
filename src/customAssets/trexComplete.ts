import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { buildBishopTubeGeometry, computeBishopFrames } from '../utils/geometryMath';
import {
  AnatomicalCrossStation,
  buildLoftedAnatomicalShell,
  buildTrexSkullAndJaw,
} from './trexSkullJaw';
import { createTrexSkinTextureSuite } from './trexTextures';
import {
  buildCurvedPlumeFeatherGeo,
  buildTrexForelimbPair,
  buildTrexHindlimbPairRigs,
  buildTrexTailAssembly,
} from './trexLimbsTail';
import { hash01 } from '../utils/hash';
import { makeCustomRecipe } from './recipeHelper';
import { VrmAnchor } from '../types/recipe';

/**
 * MAIN OBJECT: Procedural Tyrannosaurus Rex (Apex Theropod Creature & Analytical Digitigrade IK Rig)
 * Built to Meraki Genesis Forge three@0.187.0 AAA Creature & Biomechanical CAD specification:
 * - 100% deterministic (`hash01` + `tileableFbm2D`, zero `Math.random()`) with 512px normal-mapped
 *   paleoart PBR reptilian skin texture suite (dual-scale Voronoi + dermal rosette normal map,
 *   tiger-striped dorsal albedo, high-contrast leather roughness, ribbed ventral normal map,
 *   avian scutella shin/toe normal map, radial fibrous golden-amber iris, & weathered root-to-tip teeth).
 * - Vertex-sculpted binocular tyrannosaurid cranium with carved antorbital cheek hollows, integral
 *   swept lacrimal brow crests, domed planar-UV amber slit-pupil eyes, 52 heterodont serrated teeth,
 *   ridged wet oxblood palate, lingual-grooved tongue & live stretching M. adductor mandibulae.
 * - Vertex-sculpted ribcage/scapular/paraspinal torso, dermal-folded S-neck, analytical Z-folded
 *   digitigrade hindlimbs with muscle-carved thighs & dual-head calves, arched gripping tridactyl feet,
 *   long counter-balancing caudofemoralis tail, curved Yutyrannus quill plumes, and brass-studded
 *   expedition saddle with skull-mounted bridle & VRM rider/scout anchors.
 */
export const TREX_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'trex_creature_v2',
  shortLabel: 'Procedural T-Rex',
  name: 'Procedural Tyrannosaurus Rex (Digitigrade IK, Articulated Serrated Jaw & Tail)',
  category: 'Creatures & Biomechanics',
  description:
    'Museum-sculpted procedural Tyrannosaurus Rex with 512px normal-mapped reptilian pebble & rosette scales, carved antorbital cheek hollows & intercostal ribcage, domed fibrous amber slit-pupil eyes, 52 weathered enamel banana teeth, muscle-carved analytical Z-folded digitigrade hindlimbs, arched taloned feet, curved Yutyrannus proto-feather plumes, and brass-studded expedition saddle with VRM anchors.',
  sliders: [
    {
      key: 'lineageMode',
      label: 'Lineage (0=Apex 1=Feathered 2=Alpha Obsidian 3=Saddled Mount)',
      min: 0,
      max: 3,
      step: 1,
      unit: '',
    },
    { key: 'bodyLengthM', label: 'Snout-to-Tail Length', min: 3.0, max: 4.9, step: 0.1, unit: 'm' },
    { key: 'muscleBulk', label: 'Muscle Girth & Haunch Bulk', min: 0.8, max: 1.3, step: 0.04, unit: '×' },
    { key: 'jawRoarOpen', label: 'Jaw Roar Opening', min: 0.0, max: 1.0, step: 0.02, unit: '' },
    { key: 'bodyPitchDeg', label: 'Stance Pitch (-10=Stalk +16=Roar)', min: -10, max: 16, step: 1, unit: '°' },
    { key: 'tailCurl', label: 'Tail Wild S-Whip', min: -1.0, max: 1.0, step: 0.05, unit: '' },
    { key: 'osteodermScale', label: 'Brow Crests & Dorsal Scutes', min: 0.45, max: 1.6, step: 0.05, unit: '×' },
    { key: 'gaitSpeed', label: 'Bipedal Stride Speed', min: 0.0, max: 2.2, step: 0.1, unit: 'Hz' },
  ],
  presets: [
    {
      id: 'trex_apex_creta',
      label: 'Apex Cretaceous T-Rex',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_creature_v2',
        presetId: 'trex_apex_creta',
        name: 'Tyrannosaurus Rex — Hell Creek Apex Predator',
        seed: 9521,
        geometryParams: {
          lineageMode: 0,
          bodyLengthM: 4.2,
          muscleBulk: 1.04,
          jawRoarOpen: 0.36,
          bodyPitchDeg: 3,
          tailCurl: 0.62,
          osteodermScale: 1.12,
          gaitSpeed: 0.0,
        },
        baseColor: '#4c563a',
        accentColor: '#e2a23b',
        roughness: 0.78,
        metalness: 0.03,
        clearcoat: 0.04,
        colliderStrategy: 'convex_hull',
        massKg: 4200,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'trex_bellowing_alpha',
      label: 'Bellowing Alpha Roar',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_creature_v2',
        presetId: 'trex_bellowing_alpha',
        name: 'Scarred Obsidian Alpha T-Rex — Full Territorial Roar',
        seed: 9522,
        geometryParams: {
          lineageMode: 2,
          bodyLengthM: 4.5,
          muscleBulk: 1.16,
          jawRoarOpen: 0.92,
          bodyPitchDeg: 13,
          tailCurl: -0.78,
          osteodermScale: 1.45,
          gaitSpeed: 0.0,
        },
        baseColor: '#272b33',
        accentColor: '#f97316',
        roughness: 0.72,
        metalness: 0.06,
        clearcoat: 0.06,
        colliderStrategy: 'convex_hull',
        massKg: 5100,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'trex_feathered_boreal',
      label: 'Feathered Yutyrannus',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_creature_v2',
        presetId: 'trex_feathered_boreal',
        name: 'Feathered Boreal Tyrannosaur (Dorsal & Caudal Plumage)',
        seed: 9523,
        geometryParams: {
          lineageMode: 1,
          bodyLengthM: 4.1,
          muscleBulk: 1.0,
          jawRoarOpen: 0.28,
          bodyPitchDeg: 1,
          tailCurl: 0.68,
          osteodermScale: 0.98,
          gaitSpeed: 0.9,
        },
        baseColor: '#4a5866',
        accentColor: '#d17f3a',
        roughness: 0.82,
        metalness: 0.02,
        clearcoat: 0.03,
        colliderStrategy: 'convex_hull',
        massKg: 3800,
        foleyProfile: 'soft_cloth',
      }),
    },
    {
      id: 'trex_dino_rider_mount',
      label: 'Saddled Expedition Mount',
      recipe: makeCustomRecipe({
        customAssetId: 'trex_creature_v2',
        presetId: 'trex_dino_rider_mount',
        name: 'Armored Expedition T-Rex Mount with Rider & Scout Saddle',
        seed: 9524,
        geometryParams: {
          lineageMode: 3,
          bodyLengthM: 4.3,
          muscleBulk: 1.08,
          jawRoarOpen: 0.22,
          bodyPitchDeg: 3,
          tailCurl: 0.48,
          osteodermScale: 1.18,
          gaitSpeed: 1.1,
        },
        baseColor: '#5c4e3a',
        accentColor: '#d9a441',
        roughness: 0.76,
        metalness: 0.04,
        clearcoat: 0.05,
        colliderStrategy: 'convex_hull',
        massKg: 4500,
        foleyProfile: 'hollow_wood',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const lineage = THREE.MathUtils.clamp(Math.round(g.lineageMode ?? 0), 0, 3);
    const bodyLengthM = THREE.MathUtils.clamp(g.bodyLengthM ?? 4.2, 3.0, 4.9);
    const muscleBulk = THREE.MathUtils.clamp(g.muscleBulk ?? 1.04, 0.8, 1.3);
    const jawRoarOpen = THREE.MathUtils.clamp(g.jawRoarOpen ?? 0.36, 0, 1);
    const bodyPitchDeg = THREE.MathUtils.clamp(g.bodyPitchDeg ?? 3, -10, 16);
    const tailCurl = THREE.MathUtils.clamp(g.tailCurl ?? 0.62, -1.0, 1.0);
    const osteodermScale = THREE.MathUtils.clamp(g.osteodermScale ?? 1.05, 0.45, 1.6);
    const gaitSpeed = THREE.MathUtils.clamp(g.gaitSpeed ?? 0.0, 0, 2.2);

    const S = bodyLengthM / 4.2;
    const isFeathered = lineage === 1;
    const isAlphaObsidian = lineage === 2;
    const hasSaddle = lineage === 3;

    const disposables: Array<{ dispose: () => void }> = [];
    const baseHex = recipe.materialParams.baseColor || '#4c563a';
    const accentHex = recipe.materialParams.accentColor || '#e2a23b';

    // Synchronized 512px Paleoart Normal-Mapped PBR Reptilian Texture Suite
    const texSuite = createTrexSkinTextureSuite({
      seed: recipe.seed,
      baseColorHex: baseHex,
      accentColorHex: accentHex,
      stripeIntensity: isAlphaObsidian ? 0.94 : 0.88,
      isAlphaObsidian,
      disposables,
    });

    const baseCol = new THREE.Color(baseHex);
    const accentCol = new THREE.Color(accentHex);
    const ventralCol = isAlphaObsidian
      ? baseCol.clone().lerp(new THREE.Color('#6b5344'), 0.36)
      : baseCol.clone().lerp(new THREE.Color('#ccb689'), 0.48);
    const scuteLegCol = baseCol.clone().multiplyScalar(0.76).lerp(new THREE.Color('#3b3529'), 0.34);
    const keratinCol = isAlphaObsidian
      ? new THREE.Color('#131418')
      : baseCol.clone().lerp(new THREE.Color('#1b1814'), 0.62);
    const plumageCol = accentCol.clone().lerp(baseCol, 0.28);

    const dorsalHideMat = new THREE.MeshPhysicalMaterial({
      color: texSuite.dorsalMap ? 0xffffff : baseCol,
      map: texSuite.dorsalMap,
      normalMap: texSuite.dorsalNormalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughness: texSuite.roughnessMap ? 1.0 : (recipe.materialParams.roughness ?? 0.78),
      roughnessMap: texSuite.roughnessMap,
      metalness: 0.03,
      clearcoat: 0.04,
    });
    const ventralSkinMat = new THREE.MeshStandardMaterial({
      color: texSuite.ventralMap ? 0xffffff : ventralCol,
      map: texSuite.ventralMap,
      normalMap: texSuite.ventralNormalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.84,
      metalness: 0.02,
    });
    const scuteLegMat = new THREE.MeshStandardMaterial({
      color: texSuite.scuteLegMap ? 0xffffff : scuteLegCol,
      map: texSuite.scuteLegMap,
      normalMap: texSuite.scuteLegNormalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.74,
      metalness: 0.04,
    });
    const keratinMat = new THREE.MeshPhysicalMaterial({
      color: keratinCol,
      normalMap: texSuite.dorsalNormalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughness: 0.34,
      metalness: 0.08,
      clearcoat: 0.56,
    });
    const plumageMat = new THREE.MeshStandardMaterial({
      color: plumageCol,
      roughness: 0.88,
      metalness: 0.02,
    });
    const toothEnamelMat = new THREE.MeshPhysicalMaterial({
      color: texSuite.toothMap ? 0xffffff : 0xede5ce,
      map: texSuite.toothMap,
      roughness: 0.17,
      metalness: 0.04,
      clearcoat: 0.92,
    });
    const oralGumMat = new THREE.MeshPhysicalMaterial({
      color: isAlphaObsidian ? 0x451319 : 0x3b1219,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.82,
    });
    const eyeIrisMat = new THREE.MeshPhysicalMaterial({
      color: texSuite.irisMap ? 0xffffff : accentCol,
      map: texSuite.irisMap,
      emissive: accentCol,
      emissiveMap: texSuite.irisMap,
      emissiveIntensity: isAlphaObsidian ? 0.56 : 0.34,
      roughness: 0.05,
      clearcoat: 1.0,
    });
    const pupilDarkMat = new THREE.MeshStandardMaterial({
      color: 0x07080a,
      roughness: 0.24,
    });
    const saddleLeatherMat = new THREE.MeshStandardMaterial({
      color: 0x542f1a,
      normalMap: texSuite.ventralNormalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.58,
      metalness: 0.06,
    });
    const saddleCanvasMat = new THREE.MeshStandardMaterial({
      color: 0x8f8268,
      roughness: 0.88,
      metalness: 0.02,
    });
    const saddleBrassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a243,
      roughness: 0.22,
      metalness: 0.88,
    });

    disposables.push(
      dorsalHideMat,
      ventralSkinMat,
      scuteLegMat,
      keratinMat,
      plumageMat,
      toothEnamelMat,
      oralGumMat,
      eyeIrisMat,
      pupilDarkMat,
      saddleLeatherMat,
      saddleCanvasMat,
      saddleBrassMat,
    );

    const root = new THREE.Group();
    root.name = 'trex_creature_v2_root';

    // Athletic Pelvic Acetabulum Pivot height & Z center
    const hipY = 1.24 * S;
    const hipZ = -0.02 * S;
    const hipHalfSpanX = 0.182 * S * Math.sqrt(muscleBulk);

    const bodyPivot = new THREE.Group();
    bodyPivot.name = 'trex_pelvis_body_pivot';
    bodyPivot.position.set(0, hipY, hipZ);

    // =========================================================================
    // 1. VERTEX-SCULPTED BARREL RIBCAGE, ILIAC HIPS, SCAPULA & GASTRALIA
    // =========================================================================
    const torsoTier = new THREE.Group();
    torsoTier.name = 'trex_torso_pelvis_tier';

    const torsoDorsalParts: THREE.BufferGeometry[] = [];
    const torsoVentralParts: THREE.BufferGeometry[] = [];
    const torsoKeratinParts: THREE.BufferGeometry[] = [];
    const torsoFeatherParts: THREE.BufferGeometry[] = [];

    // 11-Station Sculpted Theropod Spine Silhouette with intercostal ribcage, scapular hump & flank creases
    const torsoStations: AnatomicalCrossStation[] = [
      { z: -0.52 * S, yCenter: 0.02 * S, halfWidth: 0.165 * S * muscleBulk, halfHeightTop: 0.21 * S * muscleBulk, halfHeightBottom: 0.19 * S * muscleBulk, boxiness: 0.20, dorsalRidge: 0.018 * S },
      { z: -0.32 * S, yCenter: 0.036 * S, halfWidth: 0.214 * S * muscleBulk, halfHeightTop: 0.256 * S * muscleBulk, halfHeightBottom: 0.236 * S * muscleBulk, boxiness: 0.24, dorsalRidge: 0.026 * S, browSpread: 0.08 },
      { z: -0.14 * S, yCenter: 0.045 * S, halfWidth: 0.246 * S * muscleBulk, halfHeightTop: 0.284 * S * muscleBulk, halfHeightBottom: 0.275 * S * muscleBulk, boxiness: 0.27, dorsalRidge: 0.032 * S, browSpread: 0.12 },
      // Integrated Muscular Iliac Hip Socket & Ventral Pubic Boot Keel
      { z: 0.02 * S, yCenter: 0.047 * S, halfWidth: 0.258 * S * muscleBulk, halfHeightTop: 0.292 * S * muscleBulk, halfHeightBottom: 0.298 * S * muscleBulk, boxiness: 0.28, dorsalRidge: 0.034 * S, browSpread: 0.14 },
      // Athletic Pre-Pelvic Waist Hollow before ribcage swells
      { z: 0.18 * S, yCenter: 0.039 * S, halfWidth: 0.246 * S * muscleBulk, halfHeightTop: 0.282 * S * muscleBulk, halfHeightBottom: 0.304 * S * muscleBulk, boxiness: 0.24, dorsalRidge: 0.030 * S, cheekPinch: 0.09 },
      // Deep Barreled Thoracic Ribcage (widest & deepest at mid-chest!)
      { z: 0.34 * S, yCenter: 0.034 * S, halfWidth: 0.276 * S * muscleBulk, halfHeightTop: 0.290 * S * muscleBulk, halfHeightBottom: 0.322 * S * muscleBulk, boxiness: 0.24, dorsalRidge: 0.028 * S, cheekPinch: 0.06 },
      { z: 0.50 * S, yCenter: 0.035 * S, halfWidth: 0.280 * S * muscleBulk, halfHeightTop: 0.290 * S * muscleBulk, halfHeightBottom: 0.318 * S * muscleBulk, boxiness: 0.24, dorsalRidge: 0.026 * S, cheekPinch: 0.04 },
      { z: 0.65 * S, yCenter: 0.048 * S, halfWidth: 0.256 * S * muscleBulk, halfHeightTop: 0.274 * S * muscleBulk, halfHeightBottom: 0.284 * S * muscleBulk, boxiness: 0.24, dorsalRidge: 0.024 * S },
      // Muscular Scapular Shoulder Hump flowing smoothly into cervical neck base
      { z: 0.78 * S, yCenter: 0.066 * S, halfWidth: 0.224 * S * muscleBulk, halfHeightTop: 0.250 * S * muscleBulk, halfHeightBottom: 0.236 * S * muscleBulk, boxiness: 0.22, dorsalRidge: 0.022 * S },
      { z: 0.88 * S, yCenter: 0.088 * S, halfWidth: 0.190 * S * muscleBulk, halfHeightTop: 0.218 * S * muscleBulk, halfHeightBottom: 0.198 * S * muscleBulk, boxiness: 0.20, dorsalRidge: 0.018 * S },
      { z: 0.95 * S, yCenter: 0.106 * S, halfWidth: 0.162 * S * muscleBulk, halfHeightTop: 0.190 * S * muscleBulk, halfHeightBottom: 0.170 * S * muscleBulk, boxiness: 0.18, dorsalRidge: 0.014 * S },
    ];

    const torsoSculpt = (x: number, _y: number, z: number, _u: number, theta: number) => {
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const side = x >= 0 ? 1 : -1;
      const zn = z / S;
      let dx = 0;
      let dy = 0;

      // A. Subtle Diagonal Intercostal Ribcage Undulations across thoracic flanks (zn in 0.18..0.68)
      const ribZ = THREE.MathUtils.smoothstep(zn, 0.16, 0.26) * (1 - THREE.MathUtils.smoothstep(zn, 0.60, 0.72));
      const ribBand = Math.exp(-Math.pow((cosT - 0.05) / 0.36, 2)) * Math.abs(sinT);
      const ribWave = Math.sin((zn * 24.0 - cosT * 2.4) * Math.PI);
      dx += side * 0.0085 * S * muscleBulk * ribZ * ribBand * ribWave;

      // B. Muscular Scapular Shoulder Blade Hump anchoring forelimbs (zn around 0.68..0.82)
      const scapZ = Math.exp(-Math.pow((zn - 0.72) / 0.095, 2));
      const scapBand = Math.exp(-Math.pow((cosT - 0.30) / 0.26, 2)) * Math.abs(sinT);
      dx += side * 0.018 * S * muscleBulk * scapZ * scapBand;
      dy += 0.012 * S * muscleBulk * scapZ * scapBand;

      // C. Epaxial Paraspinal Muscle Ridges flanking the dorsal vertebral midline
      const spineZ = THREE.MathUtils.smoothstep(zn, -0.45, -0.25) * (1 - THREE.MathUtils.smoothstep(zn, 0.76, 0.92));
      const epaxial = Math.exp(-Math.pow((cosT - 0.84) / 0.11, 2)) * Math.abs(sinT);
      dy += 0.013 * S * muscleBulk * spineZ * epaxial;

      // D. Subtle Pre-Femoral Flank Crease ahead of the iliac hip
      const hipCreaseZ = Math.exp(-Math.pow((zn - 0.14) / 0.055, 2));
      const hipCreaseBand = Math.exp(-Math.pow((cosT + 0.18) / 0.28, 2)) * Math.abs(sinT);
      dx -= side * 0.014 * S * muscleBulk * hipCreaseZ * hipCreaseBand;

      return { dx, dy };
    };

    torsoDorsalParts.push(buildLoftedAnatomicalShell(torsoStations, 28, torsoSculpt));

    // Continuous Sculpted Ventral Gastralia Belly & Sternum Keel
    const bellyStations: AnatomicalCrossStation[] = [
      { z: -0.22 * S, yCenter: -0.175 * S * muscleBulk, halfWidth: 0.125 * S * muscleBulk, halfHeightTop: 0.055 * S, halfHeightBottom: 0.068 * S, boxiness: 0.18 },
      { z: 0.06 * S, yCenter: -0.225 * S * muscleBulk, halfWidth: 0.165 * S * muscleBulk, halfHeightTop: 0.065 * S, halfHeightBottom: 0.088 * S, boxiness: 0.22 },
      { z: 0.36 * S, yCenter: -0.248 * S * muscleBulk, halfWidth: 0.188 * S * muscleBulk, halfHeightTop: 0.072 * S, halfHeightBottom: 0.095 * S, boxiness: 0.22 },
      { z: 0.64 * S, yCenter: -0.212 * S * muscleBulk, halfWidth: 0.158 * S * muscleBulk, halfHeightTop: 0.062 * S, halfHeightBottom: 0.078 * S, boxiness: 0.20 },
      { z: 0.86 * S, yCenter: -0.125 * S * muscleBulk, halfWidth: 0.105 * S * muscleBulk, halfHeightTop: 0.048 * S, halfHeightBottom: 0.058 * S, boxiness: 0.16 },
    ];
    torsoVentralParts.push(buildLoftedAnatomicalShell(bellyStations, 16));

    // Sleek Swept-Back Dorsal Osteoderm Spine Ridge (+ Tapered Curved Boreal Proto-Feather Cape!)
    const backScuteCount = 13;
    for (let bs = 0; bs < backScuteCount; bs++) {
      const f = bs / (backScuteCount - 1);
      const sz = THREE.MathUtils.lerp(-0.42 * S, 0.82 * S, f);
      const archY = (0.282 + Math.sin(Math.PI * f) * 0.048) * S * muscleBulk;
      const sh = (0.032 + Math.sin(Math.PI * f) * 0.020) * S * osteodermScale * (0.88 + 0.24 * hash01(`bsc_${bs}`, recipe.seed));

      const scute = new THREE.ConeGeometry(sh * 0.48, sh * 1.28, 5);
      scute.scale(0.46, 0.92, 1.85);
      scute.rotateX(-0.52);
      scute.translate(0, archY + sh * 0.26, sz);
      torsoKeratinParts.push(scute);

      // Subtle low dermal flank osteoderm beads nestled flush along upper dorsolateral ridge
      if (bs % 2 === 1 && bs > 1 && bs < backScuteCount - 1) {
        for (const side of [-1, 1]) {
          const latStud = new THREE.DodecahedronGeometry(sh * 0.30, 0);
          latStud.scale(0.55, 0.48, 1.35);
          latStud.translate(side * 0.168 * S * muscleBulk, archY - 0.062 * S, sz);
          torsoKeratinParts.push(latStud);
        }
      }

      if (isFeathered) {
        for (const side of [-1, 0, 1]) {
          const plumeLen = (0.22 + Math.sin(Math.PI * f) * 0.07) * S;
          const plume = buildCurvedPlumeFeatherGeo(
            plumeLen,
            0.028 * S,
            -0.045 * S,
            side * 0.055 * S,
          );
          plume.rotateX(0.24);
          plume.translate(side * 0.075 * S * muscleBulk, archY + 0.015 * S, sz + 0.02 * S);
          torsoFeatherParts.push(plume);
        }
      }
    }

    const torsoDorsalGeo = mergeStaticGeometries(torsoDorsalParts);
    const torsoVentralGeo = mergeStaticGeometries(torsoVentralParts);
    const torsoKeratinGeo = mergeStaticGeometries(torsoKeratinParts);
    disposables.push(torsoDorsalGeo, torsoVentralGeo, torsoKeratinGeo);

    const torsoMesh = new THREE.Mesh(torsoDorsalGeo, dorsalHideMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    const bellyMesh = new THREE.Mesh(torsoVentralGeo, ventralSkinMat);
    bellyMesh.receiveShadow = true;
    const backScuteMesh = new THREE.Mesh(torsoKeratinGeo, keratinMat);
    backScuteMesh.castShadow = true;
    torsoTier.add(torsoMesh, bellyMesh, backScuteMesh);

    if (torsoFeatherParts.length > 0) {
      const fGeo = mergeStaticGeometries(torsoFeatherParts);
      disposables.push(fGeo);
      const fMesh = new THREE.Mesh(fGeo, plumageMat);
      fMesh.castShadow = true;
      torsoTier.add(fMesh);
    }

    // Optional Brass-Studded Dino-Rider Expedition Saddle, Saddlebags, Bedroll & Girth Cinch
    if (hasSaddle) {
      const leatherParts: THREE.BufferGeometry[] = [];
      const canvasParts: THREE.BufferGeometry[] = [];
      const brassParts: THREE.BufferGeometry[] = [];

      const saddleZ = 0.34 * S;
      const saddleY = 0.312 * S * muscleBulk;

      const blanket = makeChamferedBoxGeo(0.54 * S * muscleBulk, 0.058 * S, 0.72 * S, 0.016 * S, 1);
      blanket.translate(0, saddleY, saddleZ);
      leatherParts.push(blanket);

      // Decorative brass rivet studs along both sides of the saddle blanket edge
      for (const side of [-1, 1]) {
        for (let r = 0; r < 5; r++) {
          const rz = saddleZ + THREE.MathUtils.lerp(-0.28, 0.28, r / 4) * S;
          const rivet = new THREE.SphereGeometry(0.011 * S, 6, 6);
          rivet.translate(side * 0.268 * S * muscleBulk, saddleY + 0.012 * S, rz);
          brassParts.push(rivet);
        }
      }

      const cantle = makeChamferedBoxGeo(0.42 * S, 0.138 * S, 0.11 * S, 0.02 * S, 1);
      cantle.rotateX(-0.24);
      cantle.translate(0, saddleY + 0.075 * S, saddleZ - 0.13 * S);
      leatherParts.push(cantle);

      const scoutPad = makeChamferedBoxGeo(0.38 * S, 0.055 * S, 0.25 * S, 0.014 * S, 1);
      scoutPad.translate(0, saddleY + 0.025 * S, saddleZ - 0.28 * S);
      leatherParts.push(scoutPad);

      // Rolled expedition canvas bedroll + twin leather cinch straps behind the scout cantle!
      const bedroll = new THREE.CylinderGeometry(0.056 * S, 0.056 * S, 0.44 * S, 12);
      bedroll.rotateZ(Math.PI / 2);
      bedroll.translate(0, saddleY + 0.078 * S, saddleZ - 0.37 * S);
      canvasParts.push(bedroll);

      for (const sx of [-0.14, 0.14]) {
        const rollStrap = new THREE.TorusGeometry(0.060 * S, 0.008 * S, 6, 14);
        rollStrap.rotateY(Math.PI / 2);
        rollStrap.translate(sx * S, saddleY + 0.078 * S, saddleZ - 0.37 * S);
        leatherParts.push(rollStrap);
      }

      const pommel = makeChamferedBoxGeo(0.34 * S, 0.115 * S, 0.10 * S, 0.02 * S, 1);
      pommel.rotateX(0.2);
      pommel.translate(0, saddleY + 0.066 * S, saddleZ + 0.23 * S);
      leatherParts.push(pommel);

      const grabBar = new THREE.CylinderGeometry(0.014 * S, 0.014 * S, 0.36 * S, 10);
      grabBar.rotateZ(Math.PI / 2);
      grabBar.translate(0, saddleY + 0.138 * S, saddleZ + 0.24 * S);
      brassParts.push(grabBar);

      // Twin ribcage girth cinch belts + brass underside cinch buckles + neck collar
      for (const gz of [saddleZ - 0.12 * S, saddleZ + 0.16 * S]) {
        const girth = new THREE.TorusGeometry(0.305 * S * muscleBulk, 0.018 * S, 8, 24);
        girth.scale(0.95, 1.06, 1.0);
        girth.translate(0, 0.01 * S, gz);
        leatherParts.push(girth);
      }

      const neckCollar = new THREE.TorusGeometry(0.195 * S * Math.sqrt(muscleBulk), 0.018 * S, 8, 20);
      neckCollar.rotateX(0.42);
      neckCollar.translate(0, 0.28 * S, 1.08 * S);
      leatherParts.push(neckCollar);

      for (const side of [-1, 1]) {
        // Side expedition leather saddlebag pannier with brass clasp & corner studs
        const bag = makeChamferedBoxGeo(0.098 * S, 0.165 * S, 0.23 * S, 0.014 * S, 1);
        bag.rotateZ(-side * 0.16);
        bag.translate(side * 0.296 * S * muscleBulk, saddleY - 0.08 * S, saddleZ - 0.18 * S);
        leatherParts.push(bag);

        const clasp = makeChamferedBoxGeo(0.022 * S, 0.038 * S, 0.038 * S, 0.004 * S, 1);
        clasp.translate(side * 0.344 * S * muscleBulk, saddleY - 0.07 * S, saddleZ - 0.18 * S);
        brassParts.push(clasp);

        const stirrupStrap = makeChamferedBoxGeo(0.016 * S, 0.36 * S, 0.042 * S, 0.004 * S, 1);
        stirrupStrap.translate(side * 0.295 * S * muscleBulk, saddleY - 0.18 * S, saddleZ + 0.06 * S);
        leatherParts.push(stirrupStrap);

        const stirrupRing = new THREE.TorusGeometry(0.048 * S, 0.01 * S, 7, 14);
        stirrupRing.rotateY(Math.PI / 2);
        stirrupRing.translate(side * 0.302 * S * muscleBulk, saddleY - 0.38 * S, saddleZ + 0.06 * S);
        brassParts.push(stirrupRing);

        // Braided leather harness rein running forward from pommel to neck bridle collar
        const reinCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.16 * S, saddleY + 0.12 * S, saddleZ + 0.24 * S),
          new THREE.Vector3(side * 0.198 * S * muscleBulk, saddleY + 0.06 * S, 0.86 * S),
          new THREE.Vector3(side * 0.182 * S * Math.sqrt(muscleBulk), 0.29 * S, 1.10 * S),
        ]);
        leatherParts.push(buildBishopTubeGeometry(reinCurve, 10, 6, () => 0.011 * S));
      }

      const saddleLeatherGeo = mergeStaticGeometries(leatherParts);
      const saddleCanvasGeo = mergeStaticGeometries(canvasParts);
      const saddleBrassGeo = mergeStaticGeometries(brassParts);
      disposables.push(saddleLeatherGeo, saddleCanvasGeo, saddleBrassGeo);

      const saddleGroup = new THREE.Group();
      saddleGroup.name = 'trex_expedition_saddle';
      const lMesh = new THREE.Mesh(saddleLeatherGeo, saddleLeatherMat);
      lMesh.castShadow = true;
      const cMesh = new THREE.Mesh(saddleCanvasGeo, saddleCanvasMat);
      cMesh.castShadow = true;
      const bMesh = new THREE.Mesh(saddleBrassGeo, saddleBrassMat);
      bMesh.castShadow = true;
      saddleGroup.add(lMesh, cMesh, bMesh);
      torsoTier.add(saddleGroup);
    }

    // =========================================================================
    // 2. MASSIVE S-CURVED CERVICAL NECK WITH DERMAL FOLDS & SCULPTED SKULL
    // =========================================================================
    const neckHeadTier = new THREE.Group();
    neckHeadTier.name = 'trex_neck_head_tier';

    const neckEnd = new THREE.Vector3(0, 0.36 * S, 1.24 * S);
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.06 * S, 0.68 * S),
      new THREE.Vector3(0, 0.14 * S, 0.88 * S),
      new THREE.Vector3(0, 0.29 * S, 1.06 * S),
      new THREE.Vector3(0, 0.36 * S, 1.24 * S),
      new THREE.Vector3(0, 0.37 * S, 1.32 * S),
    ]);

    const neckSkinGeo = buildBishopTubeGeometry(neckCurve, 22, 18, (u, theta) => {
      const nuchalBulge = Math.exp(-Math.pow((u - 0.72) / 0.28, 2)) * 0.032;
      const baseR = (THREE.MathUtils.lerp(0.225, 0.172, u) + nuchalBulge) * S * Math.sqrt(muscleBulk);
      const vertOval = 1 + 0.22 * Math.cos(theta * 2);
      const dorsalHump = Math.cos(theta) > 0.25 ? 1 + 0.15 * Math.cos(theta) * Math.sin(Math.PI * u) : 1;
      // Subtle organic cervical dermal tension creases along lower-lateral neck
      const foldFade = Math.sin(Math.PI * THREE.MathUtils.clamp(u, 0, 1));
      const dermalFold = 1 + 0.028 * Math.sin(u * 28.0) * foldFade * (Math.cos(theta) < 0.2 ? 1.0 : 0.35);
      return baseR * vertOval * dorsalHump * dermalFold;
    });
    // Normalize neck UV scale so 512px reptilian scales match skull & torso scale density seamlessly!
    const neckUv = neckSkinGeo.getAttribute('uv');
    if (neckUv) {
      for (let i = 0; i < neckUv.count; i++) {
        neckUv.setX(i, neckUv.getX(i) * 0.28);
      }
      neckUv.needsUpdate = true;
    }
    disposables.push(neckSkinGeo);
    const neckMesh = new THREE.Mesh(neckSkinGeo, dorsalHideMat);
    neckMesh.castShadow = true;
    neckMesh.receiveShadow = true;
    neckHeadTier.add(neckMesh);

    // Continuous counter-shaded ventral throat pouch with sculpted dermal throat folds!
    const throatCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.11 * S * muscleBulk, 0.74 * S),
      new THREE.Vector3(0, -0.02 * S, 0.94 * S),
      new THREE.Vector3(0, 0.14 * S, 1.14 * S),
      new THREE.Vector3(0, 0.25 * S, 1.28 * S),
    ]);
    const throatGeo = buildBishopTubeGeometry(throatCurve, 16, 12, (u, theta) => {
      const base = THREE.MathUtils.lerp(0.116, 0.088, u) * S * Math.sqrt(muscleBulk);
      const throatFold = 1 + 0.055 * Math.sin(u * 24.0) * Math.sin(Math.PI * u) * (Math.cos(theta) < 0 ? 1.0 : 0.3);
      return base * throatFold;
    });
    disposables.push(throatGeo);
    const throatMesh = new THREE.Mesh(throatGeo, ventralSkinMat);
    throatMesh.receiveShadow = true;
    neckHeadTier.add(throatMesh);

    // Cervical osteoderm ridge (+ tapered curved Yutyrannus feathered nape mane!) along neck frames
    const neckFrames = computeBishopFrames(neckCurve, 11);
    const neckScutes: THREE.BufferGeometry[] = [];
    const neckFeathers: THREE.BufferGeometry[] = [];
    for (let nf = 1; nf < neckFrames.length - 2; nf++) {
      const u = nf / (neckFrames.length - 1);
      const fr = neckFrames[nf];
      const rad = THREE.MathUtils.lerp(0.225, 0.178, u) * S * Math.sqrt(muscleBulk) * 1.24;
      const sh = 0.030 * S * osteodermScale;

      const sc = new THREE.ConeGeometry(sh * 0.46, sh * 1.22, 5);
      sc.scale(0.48, 0.9, 1.75);
      sc.rotateX(-0.55);
      sc.translate(
        fr.position.x + fr.normal.x * rad * 0.94,
        fr.position.y + fr.normal.y * rad * 0.94,
        fr.position.z + fr.normal.z * rad * 0.94,
      );
      neckScutes.push(sc);

      if (isFeathered) {
        for (const side of [-1, 0, 1]) {
          const manePlume = buildCurvedPlumeFeatherGeo(
            0.20 * S,
            0.025 * S,
            -0.04 * S,
            side * 0.048 * S,
          );
          manePlume.rotateX(0.35);
          manePlume.translate(fr.position.x + side * rad * 0.38, fr.position.y + rad * 0.90, fr.position.z + 0.01 * S);
          neckFeathers.push(manePlume);
        }
      }
    }
    if (neckScutes.length > 0) {
      const nsGeo = mergeStaticGeometries(neckScutes);
      disposables.push(nsGeo);
      const nsMesh = new THREE.Mesh(nsGeo, keratinMat);
      nsMesh.castShadow = true;
      neckHeadTier.add(nsMesh);
    }
    if (neckFeathers.length > 0) {
      const nfGeo = mergeStaticGeometries(neckFeathers);
      disposables.push(nfGeo);
      const nfMesh = new THREE.Mesh(nfGeo, plumageMat);
      nfMesh.castShadow = true;
      neckHeadTier.add(nfMesh);
    }

    // Build Vertex-Sculpted Binocular T-Rex Skull & Serrated Mandible locked onto neck occiput!
    const skullLengthM = 0.88 * S;
    const baseJawDeg = jawRoarOpen * 52;
    const skull = buildTrexSkullAndJaw({
      skullLengthM,
      snoutWidthRatio: 1.04 * Math.sqrt(muscleBulk),
      hornBossScale: osteodermScale,
      toothScale: isAlphaObsidian ? 1.18 : 1.06,
      jawOpenDeg: baseJawDeg,
      scarWear: isAlphaObsidian ? 0.78 : 0.18,
      seed: recipe.seed,
      dorsalHideMat,
      ventralSkinMat,
      keratinHornMat: keratinMat,
      toothEnamelMat,
      oralGumMat,
      eyeIrisMat,
      pupilDarkMat,
    });
    disposables.push(...skull.disposables);
    skull.jawPivot.name = 'trex_jaw_pivot';

    // Optional skull-hugging leather expedition bridle headstall & brass cheek rings!
    if (hasSaddle) {
      const bridleLeather: THREE.BufferGeometry[] = [];
      const bridleBrass: THREE.BufferGeometry[] = [];
      const wSk = 1.04 * Math.sqrt(muscleBulk);

      // Snout noseband hugging the upper maxilla cleanly behind the nostrils
      const noseBand = new THREE.TorusGeometry(0.165 * skullLengthM * wSk, 0.012 * skullLengthM, 7, 20);
      noseBand.scale(0.98, 1.08, 1.0);
      noseBand.translate(0, 0.105 * skullLengthM, 0.62 * skullLengthM);
      bridleLeather.push(noseBand);

      // Crown browband wrapping behind the orbital brow crests
      const crownBand = new THREE.TorusGeometry(0.245 * skullLengthM * wSk, 0.013 * skullLengthM, 7, 22);
      crownBand.scale(1.12, 0.86, 1.0);
      crownBand.rotateX(0.32);
      crownBand.translate(0, 0.125 * skullLengthM, 0.14 * skullLengthM);
      bridleLeather.push(crownBand);

      for (const side of [-1, 1]) {
        // Lateral cheekpiece strap linking noseband -> brass cheek ring -> crownband
        const cheekCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.165 * skullLengthM * wSk, 0.10 * skullLengthM, 0.62 * skullLengthM),
          new THREE.Vector3(side * 0.215 * skullLengthM * wSk, 0.075 * skullLengthM, 0.36 * skullLengthM),
          new THREE.Vector3(side * 0.275 * skullLengthM * wSk, 0.115 * skullLengthM, 0.14 * skullLengthM),
        ]);
        bridleLeather.push(buildBishopTubeGeometry(cheekCurve, 8, 6, () => 0.011 * skullLengthM));

        // Heavy brass bridle cheek ring for expedition reins
        const bitRing = new THREE.TorusGeometry(0.036 * skullLengthM, 0.008 * skullLengthM, 7, 14);
        bitRing.rotateY(Math.PI / 2);
        bitRing.translate(side * 0.265 * skullLengthM * wSk, 0.068 * skullLengthM, 0.22 * skullLengthM);
        bridleBrass.push(bitRing);
      }

      const bLeatherGeo = mergeStaticGeometries(bridleLeather);
      const bBrassGeo = mergeStaticGeometries(bridleBrass);
      disposables.push(bLeatherGeo, bBrassGeo);
      const blMesh = new THREE.Mesh(bLeatherGeo, saddleLeatherMat);
      blMesh.castShadow = true;
      const bbMesh = new THREE.Mesh(bBrassGeo, saddleBrassMat);
      bbMesh.castShadow = true;
      skull.craniumTier.add(blMesh, bbMesh);
    }

    const headPivot = new THREE.Group();
    headPivot.name = 'trex_head_occiput_pivot';
    headPivot.position.copy(neckEnd);
    const baseHeadPitch = 0.12 - jawRoarOpen * 0.24;
    headPivot.rotation.set(baseHeadPitch, 0, 0);
    headPivot.add(skull.headRoot);
    neckHeadTier.add(headPivot);

    // =========================================================================
    // 3. DIDACTYL 2-FINGERED FORELIMBS & LONG COUNTER-BALANCING TAIL
    // =========================================================================
    const forelimbs = buildTrexForelimbPair({
      scale: S,
      shoulderPosLeft: new THREE.Vector3(0.205 * S * muscleBulk, -0.088 * S, 0.73 * S),
      dorsalHideMat,
      keratinClawMat: keratinMat,
      disposables,
    });

    const tail = buildTrexTailAssembly({
      tailLengthM: 2.34 * S,
      baseRadiusM: 0.215 * S * muscleBulk,
      tailCurl,
      osteodermScale,
      featheredPlumage: isFeathered,
      seed: recipe.seed,
      dorsalHideMat,
      keratinScuteMat: keratinMat,
      plumageMat,
      disposables,
    });
    tail.tailPivot.position.set(0, 0.02 * S, -0.44 * S);

    bodyPivot.add(torsoTier, neckHeadTier, forelimbs.forelimbsGroup, tail.tailPivot);

    // =========================================================================
    // 4. BILATERAL ANALYTICAL Z-FOLDED DIGITIGRADE HINDLIMBS (`trex_hindlimbs_ik_tier`)
    // =========================================================================
    const hindlimbsTier = new THREE.Group();
    hindlimbsTier.name = 'trex_hindlimbs_ik_tier';

    const [rightLeg, leftLeg] = buildTrexHindlimbPairRigs({
      legScale: S,
      muscleBulk,
      talonScale: isAlphaObsidian ? 1.25 : 1.12,
      toeSplayDeg: 27,
      sides: [-1, 1],
      dorsalHideMat,
      scuteLegMat,
      keratinClawMat: keratinMat,
      disposables,
    });
    hindlimbsTier.add(rightLeg.rootGroup, leftLeg.rootGroup);

    root.add(bodyPivot, hindlimbsTier);

    // Scratch vectors for zero-GC live locomotion & IK update loop
    const hipLeftLocal = new THREE.Vector3(hipHalfSpanX, -0.02 * S, -0.01 * S);
    const hipRightLocal = new THREE.Vector3(-hipHalfSpanX, -0.02 * S, -0.01 * S);
    const hipLeftWorld = new THREE.Vector3();
    const hipRightWorld = new THREE.Vector3();
    const footTargetLeft = new THREE.Vector3();
    const footTargetRight = new THREE.Vector3();

    const basePitchRad = -THREE.MathUtils.degToRad(bodyPitchDeg);
    const stanceFootX = hipHalfSpanX + 0.055 * S;

    const applyCreaturePose = (elapsedSec: number, explodeM: number) => {
      const isWalking = gaitSpeed > 0.04;
      const walkPhase = elapsedSec * gaitSpeed * Math.PI * 2;

      const bobY = isWalking
        ? Math.sin(walkPhase * 2 - Math.PI * 0.25) * 0.032 * S
        : Math.sin(elapsedSec * 1.5) * 0.008 * S;
      const breathPitch = Math.sin(elapsedSec * 1.5) * 0.012;
      const rollZ = isWalking ? Math.cos(walkPhase) * 0.045 : 0;
      const yawY = isWalking ? -Math.cos(walkPhase) * 0.035 : Math.sin(elapsedSec * 0.7) * 0.012;

      bodyPivot.position.set(0, hipY + bobY + explodeM * 0.36, hipZ);
      bodyPivot.rotation.set(basePitchRad + breathPitch, yawY, rollZ);
      bodyPivot.updateMatrix();

      // Multi-tier anatomical explode offsets (0.00m .. 0.35m)
      neckHeadTier.position.set(0, explodeM * 0.24, explodeM * 0.48);
      tail.tailPivot.position.set(0, 0.02 * S + explodeM * 0.12, -0.44 * S - explodeM * 0.52);
      forelimbs.leftArmPivot.position.x = 0.205 * S * muscleBulk + explodeM * 0.32;
      forelimbs.rightArmPivot.position.x = -0.205 * S * muscleBulk - explodeM * 0.32;

      // Wild 2-segment phase-lagged traveling S-wave predatory whip kinematics!
      // Keep the proximal hip root locked smoothly into the sacrum while concentrating the wild lash in the distal whip!
      const whipPhase = isWalking ? walkPhase : elapsedSec * (1.75 + jawRoarOpen * 1.15);
      const baseAmpY = isWalking ? 0.15 : 0.09 + jawRoarOpen * 0.06;
      if (elapsedSec === 0) {
        tail.tailPivot.rotation.set(0, 0, 0);
        tail.tailWhipPivot.rotation.set(0, 0, 0);
      } else {
        tail.tailPivot.rotation.y = Math.sin(whipPhase) * baseAmpY;
        tail.tailPivot.rotation.x = Math.cos(whipPhase * 0.85) * (0.035 + jawRoarOpen * 0.025);
        tail.tailPivot.rotation.z = Math.sin(whipPhase * 0.5) * 0.035;

        // Distal whip snaps with phase lag and amplified predatory lash!
        tail.tailWhipPivot.rotation.y = Math.sin(whipPhase - 1.15) * (baseAmpY * 2.2);
        tail.tailWhipPivot.rotation.x = Math.sin(whipPhase * 1.25 - 0.85) * (0.12 + jawRoarOpen * 0.08);
        tail.tailWhipPivot.rotation.z = Math.cos(whipPhase - 0.7) * 0.11;
      }

      headPivot.rotation.x = baseHeadPitch - breathPitch * 0.65;
      headPivot.rotation.y = isWalking ? -yawY * 0.8 : Math.sin(elapsedSec * 0.85) * 0.03;
      const liveJawDeg =
        elapsedSec === 0
          ? baseJawDeg
          : THREE.MathUtils.clamp(baseJawDeg + Math.sin(elapsedSec * 2.1) * (2.2 + jawRoarOpen * 2.5), 0, 55);
      skull.applyJawAngleDeg(liveJawDeg, elapsedSec);

      const armTwitch = Math.sin(elapsedSec * 2.1) * 0.08 + jawRoarOpen * 0.18;
      forelimbs.leftArmPivot.rotation.x = -armTwitch;
      forelimbs.rightArmPivot.rotation.x = -armTwitch;

      hipLeftWorld.copy(hipLeftLocal).applyMatrix4(bodyPivot.matrix);
      hipRightWorld.copy(hipRightLocal).applyMatrix4(bodyPivot.matrix);
      hipLeftWorld.x += explodeM * 0.28;
      hipRightWorld.x -= explodeM * 0.28;

      if (!isWalking || elapsedSec === 0) {
        // Athletic staggered hunter stance at t = 0 (both heavy 3-toed taloned feet planted flush at y = 0!)
        footTargetLeft.set(stanceFootX + explodeM * 0.28, 0, hipZ + 0.17 * S);
        footTargetRight.set(-stanceFootX - explodeM * 0.28, 0, hipZ - 0.14 * S);
        leftLeg.updatePose(hipLeftWorld, footTargetLeft, 0);
        rightLeg.updatePose(hipRightWorld, footTargetRight, 0);
      } else {
        const strideAmpZ = 0.28 * S;
        const stepLiftH = 0.14 * S;

        const swingL = Math.sin(walkPhase);
        const liftL01 = Math.max(0, Math.cos(walkPhase));
        footTargetLeft.set(
          stanceFootX + explodeM * 0.28,
          liftL01 * stepLiftH,
          hipZ + 0.02 * S + swingL * strideAmpZ,
        );
        leftLeg.updatePose(hipLeftWorld, footTargetLeft, liftL01);

        const phaseR = walkPhase + Math.PI;
        const swingR = Math.sin(phaseR);
        const liftR01 = Math.max(0, Math.cos(phaseR));
        footTargetRight.set(
          -stanceFootX - explodeM * 0.28,
          liftR01 * stepLiftH,
          hipZ + 0.02 * S + swingR * strideAmpZ,
        );
        rightLeg.updatePose(hipRightWorld, footTargetRight, liftR01);
      }
    };

    applyCreaturePose(0, recipe.constructionTiers.explodeM);

    const toRootPos = (lx: number, ly: number, lz: number): [number, number, number] => {
      const v = new THREE.Vector3(lx, ly, lz).applyMatrix4(bodyPivot.matrix);
      return [Number(v.x.toFixed(4)), Number(v.y.toFixed(4)), Number(v.z.toFixed(4))];
    };

    const saddleSurfaceY = (0.312 * muscleBulk + (hasSaddle ? 0.055 : 0.015)) * S;
    const vrmAnchors: VrmAnchor[] = [
      {
        id: 'trex_dorsal_rider_seat',
        role: 'sit_bone',
        occupant: 'rider',
        position: toRootPos(0, saddleSurfaceY, 0.36 * S),
        rotationEuler: [Number(basePitchRad.toFixed(4)), 0, 0],
      },
      {
        id: 'trex_rear_scout_seat',
        role: 'passenger_sit_bone',
        occupant: 'pillion',
        position: toRootPos(0, saddleSurfaceY - 0.01 * S, 0.05 * S),
        rotationEuler: [Number(basePitchRad.toFixed(4)), 0, 0],
      },
      {
        id: 'trex_rein_grip_l',
        role: 'hand_grip_l',
        occupant: 'rider',
        position: toRootPos(0.16 * S, saddleSurfaceY + 0.1 * S, 0.58 * S),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'trex_rein_grip_r',
        role: 'hand_grip_r',
        occupant: 'rider',
        position: toRootPos(-0.16 * S, saddleSurfaceY + 0.1 * S, 0.58 * S),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'trex_stirrup_foot_l',
        role: 'foot_rest_l',
        occupant: 'rider',
        position: toRootPos(0.302 * S * muscleBulk, saddleSurfaceY - 0.42 * S, 0.40 * S),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'trex_stirrup_foot_r',
        role: 'foot_rest_r',
        occupant: 'rider',
        position: toRootPos(-0.302 * S * muscleBulk, saddleSurfaceY - 0.42 * S, 0.40 * S),
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'trex_predator_gaze_target',
        role: 'look_target',
        position: toRootPos(0, 0.48 * S, 2.08 * S),
        rotationEuler: [0, 0, 0],
      },
    ];

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        applyCreaturePose(elapsed, explodeM);
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const len = THREE.MathUtils.clamp(recipe.geometryParams.bodyLengthM ?? 4.2, 3.0, 4.9);
    const S = len / 4.2;
    return `
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(${(0.28 * S).toFixed(3)}, ${(0.95 * S).toFixed(3)}, 8, 16), primaryMat);
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, ${(1.28 * S).toFixed(3)}, ${(0.25 * S).toFixed(3)});
  root.add(torso);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(${(0.36 * S).toFixed(3)}, ${(0.32 * S).toFixed(3)}, ${(0.86 * S).toFixed(3)}), primaryMat);
  skull.position.set(0, ${(1.68 * S).toFixed(3)}, ${(1.52 * S).toFixed(3)});
  root.add(skull);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(${(0.22 * S).toFixed(3)}, ${(2.28 * S).toFixed(3)}, 14), primaryMat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, ${(1.24 * S).toFixed(3)}, ${(-1.45 * S).toFixed(3)});
  root.add(tail);
  for (const sgn of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(${(0.14 * S).toFixed(3)}, ${(0.96 * S).toFixed(3)}, 6, 12), secondaryMat);
    leg.position.set(sgn * ${(0.28 * S).toFixed(3)}, ${(0.62 * S).toFixed(3)}, 0);
    root.add(leg);
  }`;
  },
};
