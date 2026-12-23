import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { AppleVarietyId, createAppleOrchardController } from './appleTreeLogic';
import { createAppleTreeTextureSuite } from './appleTreeTextures';
import { buildCurvedPetalGeo, buildSculptedLeafGeo } from './planterBotany';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { makeCustomRecipe } from './recipeHelper';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import { hash01 } from '../utils/hash';
import { foleySynth } from '../audio/foleySynth';
import { VrmAnchor } from '../types/recipe';

const VARIETY_BY_STYLE: AppleVarietyId[] = [
  'honeycrisp',
  'granny_smith',
  'golden_delicious',
  'crimson_heirloom',
];

/**
 * Builds a realistic dimpled pomiform Apple BufferGeometry (LatheGeometry with recessed top
 * stem basin and subtle bottom calyx depression, centered at origin with radius ~ radiusM).
 */
export function buildSculptedAppleGeo(radiusM: number, radialSegs = 20): THREE.BufferGeometry {
  const r = radiusM;
  const pts = [
    new THREE.Vector2(0.001, -r * 0.72), // Recessed bottom calyx dimple
    new THREE.Vector2(r * 0.30, -r * 0.88),
    new THREE.Vector2(r * 0.66, -r * 0.82),
    new THREE.Vector2(r * 0.92, -r * 0.44),
    new THREE.Vector2(r * 1.02, 0.04 * r), // Plump rounded mid-belly
    new THREE.Vector2(r * 0.96, r * 0.56), // High shoulder
    new THREE.Vector2(r * 0.68, r * 0.90),
    new THREE.Vector2(r * 0.32, r * 0.94), // Rim of stem cavity
    new THREE.Vector2(r * 0.14, r * 0.72), // Deep sunken stem basin
    new THREE.Vector2(0.001, r * 0.66),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  // Subtle organic 5-lobed apple rib irregularity
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const rad = Math.hypot(x, z);
    if (rad > r * 0.15) {
      const ang = Math.atan2(z, x);
      const lobe = 1.0 + 0.042 * Math.cos(ang * 5.0) * Math.max(0, 1 - Math.abs(y / r) * 0.6);
      pos.setX(i, x * lobe);
      pos.setZ(i, z * lobe);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a small curved woody apple stem + attached tiny green-leaf silhouette for InstancedMesh pairing.
 */
function buildAppleStemAndLeafGeo(radiusM: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, radiusM * 0.62, 0),
    new THREE.Vector3(radiusM * 0.08, radiusM * 1.05, radiusM * 0.04),
    new THREE.Vector3(radiusM * 0.24, radiusM * 1.32, radiusM * 0.10),
  ]);
  const stem = buildBishopTubeGeometry(curve, 6, 5, (u) => THREE.MathUtils.lerp(radiusM * 0.075, radiusM * 0.095, u));
  const tinyLeaf = buildSculptedLeafGeo(radiusM * 0.85, radiusM * 0.44, radiusM * 0.18, radiusM * 0.06, false, 3, 4);
  tinyLeaf.rotateZ(-0.35);
  tinyLeaf.rotateY(0.6);
  tinyLeaf.translate(radiusM * 0.12, radiusM * 1.08, radiusM * 0.05);
  return mergeStaticGeometries([stem, tinyLeaf]);
}

function orientLeaf(
  proto: THREE.BufferGeometry,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  roll: number,
  scale: number,
): THREE.BufferGeometry {
  const g = proto.clone();
  const zAxis = dir.clone().normalize();
  const up = Math.abs(zAxis.y) > 0.94 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3().crossVectors(up, zAxis).normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  if (Math.abs(roll) > 1e-4) basis.multiply(new THREE.Matrix4().makeRotationZ(roll));
  g.applyMatrix4(
    new THREE.Matrix4()
      .makeTranslation(origin.x, origin.y, origin.z)
      .multiply(basis)
      .multiply(new THREE.Matrix4().makeScale(scale, scale, scale)),
  );
  return g;
}

/**
 * COMPLETE HERO ASSET (#19): Procedural Orchard Apple Tree with Falling Collectible Apples
 * - Twist-free Parallel-Transport Bishop-frame trunk, flared buttress roots, scaffold boughs & twigs
 * - Multi-layered sunlit/mid/deep botanical leaf canopy + optional spring apple blossoms
 * - Real-time gravity & bounce physics for ripe apples dropping to the mossy orchard ground
 * - Click tree to shake down apples; click any fallen (or hanging!) apple to collect as Food (+kcal!)
 * - Ultra-low draw calls via InstancedMesh for all 18-26 interactive apples + stems + pickup rings!
 */
export const APPLE_TREE_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'apple_tree_v2',
  shortLabel: 'Orchard Apple Tree',
  name: 'Parametric Interactive Apple Tree & Collectible Fruit Harvest',
  category: 'Architecture & Botanicals',
  description:
    'Living procedural orchard apple tree with Bishop-frame gnarled trunk & scaffold boughs, multi-tone veined leaf canopy, glossy dimpled apples across 4 varieties, gravity-driven apple drops on shake/wind, and click-to-collect food inventory.',
  sliders: [
    { key: 'treeStyle', label: 'Variety (0=Honeycrisp 1=Granny 2=Golden 3=Blossom)', min: 0, max: 3, step: 1 },
    { key: 'treeHeightM', label: 'Tree Height', min: 2.2, max: 4.2, step: 0.1, unit: 'm' },
    { key: 'canopySpread', label: 'Canopy Spread Scale', min: 0.75, max: 1.35, step: 0.05, unit: '×' },
    { key: 'appleCount', label: 'Ripe Apples in Orchard', min: 10, max: 26, step: 2 },
    { key: 'foliageDensity', label: 'Foliage Density', min: 0.55, max: 1.0, step: 0.05 },
    { key: 'autoDropSec', label: 'Natural Ripe Drop Interval (0=Shake Only)', min: 0, max: 16, step: 2, unit: 's' },
  ],
  presets: [
    {
      id: 'apple_honeycrisp_orchard',
      label: 'Honeycrisp Heritage',
      recipe: makeCustomRecipe({
        customAssetId: 'apple_tree_v2',
        presetId: 'apple_honeycrisp_orchard',
        name: 'Honeycrisp Heritage Orchard Apple Tree',
        seed: 8201,
        geometryParams: {
          treeStyle: 0,
          treeHeightM: 3.1,
          canopySpread: 1.05,
          appleCount: 18,
          foliageDensity: 0.88,
          autoDropSec: 8,
        },
        baseColor: '#5c4433',
        accentColor: '#cc242a',
        roughness: 0.82,
        metalness: 0.02,
        clearcoat: 0.12,
        colliderStrategy: 'capsules',
        massKg: 180,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'apple_granny_smith',
      label: 'Granny Smith Patio',
      recipe: makeCustomRecipe({
        customAssetId: 'apple_tree_v2',
        presetId: 'apple_granny_smith',
        name: 'Granny Smith Dwarf Orchard Tree',
        seed: 8202,
        geometryParams: {
          treeStyle: 1,
          treeHeightM: 2.5,
          canopySpread: 0.92,
          appleCount: 16,
          foliageDensity: 0.85,
          autoDropSec: 8,
        },
        baseColor: '#66503c',
        accentColor: '#5cb82c',
        roughness: 0.80,
        metalness: 0.02,
        clearcoat: 0.15,
        colliderStrategy: 'capsules',
        massKg: 120,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'apple_golden_delicious',
      label: 'Golden Delicious Sunlit',
      recipe: makeCustomRecipe({
        customAssetId: 'apple_tree_v2',
        presetId: 'apple_golden_delicious',
        name: 'Golden Delicious Sunlit Orchard Tree',
        seed: 8203,
        geometryParams: {
          treeStyle: 2,
          treeHeightM: 3.4,
          canopySpread: 1.15,
          appleCount: 22,
          foliageDensity: 0.90,
          autoDropSec: 6,
        },
        baseColor: '#5a4331',
        accentColor: '#e8bc35',
        roughness: 0.82,
        metalness: 0.02,
        clearcoat: 0.14,
        colliderStrategy: 'capsules',
        massKg: 210,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'apple_blossom_harvest',
      label: 'Blossom & Heirloom',
      recipe: makeCustomRecipe({
        customAssetId: 'apple_tree_v2',
        presetId: 'apple_blossom_harvest',
        name: 'Blossom & Crimson Heirloom Apple Tree',
        seed: 8204,
        geometryParams: {
          treeStyle: 3,
          treeHeightM: 3.0,
          canopySpread: 1.08,
          appleCount: 16,
          foliageDensity: 0.86,
          autoDropSec: 10,
        },
        baseColor: '#4e3a2d',
        accentColor: '#a81c26',
        roughness: 0.84,
        metalness: 0.02,
        clearcoat: 0.12,
        colliderStrategy: 'capsules',
        massKg: 175,
        foleyProfile: 'hollow_wood',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const style = Math.max(0, Math.min(3, Math.round(g.treeStyle ?? 0)));
    const treeH = THREE.MathUtils.clamp(g.treeHeightM ?? 3.1, 2.2, 4.2);
    const spread = THREE.MathUtils.clamp(g.canopySpread ?? 1.05, 0.75, 1.35);
    const appleCount = Math.max(10, Math.min(26, Math.round(g.appleCount ?? 18)));
    const foliageDensity = THREE.MathUtils.clamp(g.foliageDensity ?? 0.88, 0.55, 1.0);
    const autoDropSec = Math.max(0, Math.min(16, Math.round(g.autoDropSec ?? 8)));
    const seed = recipe.seed;

    const disposables: Array<{ dispose: () => void }> = [];
    const tex = createAppleTreeTextureSuite({ seed, treeStyle: style, disposables });

    const barkMat = new THREE.MeshStandardMaterial({
      color: tex.barkMap ? 0xffffff : 0x5c4433,
      map: tex.barkMap,
      normalMap: tex.barkNormalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughness: 0.90,
      metalness: 0.0,
    });
    const turfMat = new THREE.MeshStandardMaterial({
      color: tex.turfMap ? 0xffffff : 0x3b6327,
      map: tex.turfMap,
      normalMap: tex.turfNormalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.94,
      metalness: 0.0,
    });
    const leafDeepMat = new THREE.MeshPhysicalMaterial({
      color: style === 2 ? 0x3c6925 : 0x265424,
      map: tex.leafMap,
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.14,
      side: THREE.DoubleSide,
    });
    const leafMidMat = new THREE.MeshPhysicalMaterial({
      color: style === 2 ? 0x5c8b2c : style === 1 ? 0x3e7d2e : 0x3b722b,
      map: tex.leafMap,
      roughness: 0.46,
      metalness: 0.0,
      clearcoat: 0.18,
      side: THREE.DoubleSide,
    });
    const leafSunMat = new THREE.MeshPhysicalMaterial({
      color: style === 2 ? 0x89ab36 : 0x669b3a,
      map: tex.leafMap,
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: 0.22,
      side: THREE.DoubleSide,
    });
    const appleMat = new THREE.MeshPhysicalMaterial({
      color: tex.appleSkinMap ? 0xffffff : style === 1 ? 0x5cb82c : style === 2 ? 0xe8bc35 : 0xcc242a,
      map: tex.appleSkinMap,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    });
    const stemLeafMat = new THREE.MeshStandardMaterial({
      color: 0x4b5c28,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const blossomMat = new THREE.MeshPhysicalMaterial({
      color: 0xffdfe8,
      roughness: 0.45,
      metalness: 0.0,
      sheen: 0.4,
      side: THREE.DoubleSide,
    });
    const pickupRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    disposables.push(
      barkMat,
      turfMat,
      leafDeepMat,
      leafMidMat,
      leafSunMat,
      appleMat,
      stemLeafMat,
      blossomMat,
      pickupRingMat,
    );

    const S = treeH / 3.1;
    const appleRadiusM = 0.072 * Math.max(0.88, Math.min(1.18, S)); // Crisp game-readable orchard apples (~14cm hero scale)

    // TIER 1: Grounded Mossy Orchard Mound Turf Disc (y = 0)
    const groundGroup = new THREE.Group();
    groundGroup.name = 'apple_tree_ground_mound_tier';
    const moundR = 1.25 * spread * Math.max(0.85, S * 0.92);
    const moundGeo = new THREE.CylinderGeometry(moundR * 0.88, moundR, 0.075, 32, 2);
    const mPos = moundGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < mPos.count; i++) {
      const mx = mPos.getX(i);
      const my = mPos.getY(i);
      const mz = mPos.getZ(i);
      if (my > 0) {
        const nr = Math.hypot(mx, mz) / moundR;
        const crown = Math.max(0, 1 - nr * nr) * 0.085;
        mPos.setY(i, my + crown);
      }
    }
    moundGeo.computeVertexNormals();
    moundGeo.translate(0, 0.0375, 0);
    disposables.push(moundGeo);
    const moundMesh = new THREE.Mesh(moundGeo, turfMat);
    moundMesh.receiveShadow = true;
    groundGroup.add(moundMesh);

    // TIER 2: Gnarled Bishop-Frame Trunk, Flared Buttress Roots & Scaffold Boughs
    const woodGroup = new THREE.Group();
    woodGroup.name = 'apple_tree_trunk_boughs_tier';
    const barkParts: THREE.BufferGeometry[] = [];

    const trunkH = treeH * 0.44;
    const trunkBaseR = 0.21 * S;
    const trunkTopR = 0.125 * S;
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, 0),
      new THREE.Vector3(0.05 * S, trunkH * 0.35, -0.03 * S),
      new THREE.Vector3(-0.04 * S, trunkH * 0.72, 0.04 * S),
      new THREE.Vector3(0.02 * S, trunkH, 0.01 * S),
    ]);
    barkParts.push(
      buildBishopTubeGeometry(trunkCurve, 14, 12, (u, theta) => {
        const flare = Math.exp(-u * 6.0) * 0.085 * S;
        const gnarl = 1.0 + 0.08 * Math.sin(theta * 5 + u * 4.0) * Math.exp(-u * 2.5);
        return (THREE.MathUtils.lerp(trunkBaseR, trunkTopR, u) + flare) * gnarl;
      }),
    );

    // 5 Flared Organic Buttress Roots gripping the grassy mound
    for (let r = 0; r < 5; r++) {
      const ang = (r / 5) * Math.PI * 2 + hash01(`rt_a_${r}`, seed) * 0.45;
      const rootLen = (0.48 + hash01(`rt_l_${r}`, seed) * 0.28) * S;
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * trunkBaseR * 0.55, 0.26 * S, Math.sin(ang) * trunkBaseR * 0.55),
        new THREE.Vector3(Math.cos(ang) * rootLen * 0.52, 0.12 * S, Math.sin(ang) * rootLen * 0.52),
        new THREE.Vector3(Math.cos(ang) * rootLen, 0.025, Math.sin(ang) * rootLen),
      ]);
      barkParts.push(
        buildBishopTubeGeometry(rootCurve, 8, 7, (u) => THREE.MathUtils.lerp(0.085 * S, 0.024 * S, u)),
      );
    }

    // 6 Primary Arching Scaffold Boughs + 14 Secondary Forked Fruit-Bearing Twigs
    const canopyCenters: Array<{ pos: THREE.Vector3; radius: number }> = [];
    const fruitAnchorPool: Array<[number, number, number]> = [];
    const trunkCrown = trunkCurve.getPoint(1);
    const boughCount = 6;

    for (let b = 0; b < boughCount; b++) {
      const ang = (b / boughCount) * Math.PI * 2 + (hash01(`bg_a_${b}`, seed) - 0.5) * 0.35;
      const bLen = (0.85 + hash01(`bg_l_${b}`, seed) * 0.38) * spread * S;
      const bRise = (0.78 + hash01(`bg_h_${b}`, seed) * 0.42) * S;
      const startPt = trunkCurve.getPoint(0.84 + hash01(`bg_st_${b}`, seed) * 0.16);
      const midPt = startPt.clone().add(new THREE.Vector3(Math.cos(ang) * bLen * 0.55, bRise * 0.62, Math.sin(ang) * bLen * 0.55));
      const tipPt = startPt.clone().add(new THREE.Vector3(Math.cos(ang) * bLen, bRise, Math.sin(ang) * bLen));

      const bCurve = new THREE.CatmullRomCurve3([startPt, midPt, tipPt]);
      barkParts.push(
        buildBishopTubeGeometry(bCurve, 10, 8, (u) => THREE.MathUtils.lerp(trunkTopR * 0.66, 0.026 * S, u)),
      );
      canopyCenters.push({ pos: tipPt.clone(), radius: (0.48 + hash01(`cr_${b}`, seed) * 0.14) * spread * S });

      // Two secondary forked twigs per primary bough
      for (let sub = 0; sub < 2; sub++) {
        const subOrigin = bCurve.getPoint(0.48 + sub * 0.28);
        const subAng = ang + (sub === 0 ? 0.68 : -0.68) + (hash01(`sa_${b}_${sub}`, seed) - 0.5) * 0.3;
        const subLen = (0.46 + hash01(`sl_${b}_${sub}`, seed) * 0.26) * spread * S;
        const subRise = (0.28 + hash01(`sh_${b}_${sub}`, seed) * 0.34) * S;
        const subMid = subOrigin.clone().add(new THREE.Vector3(Math.cos(subAng) * subLen * 0.55, subRise * 0.65, Math.sin(subAng) * subLen * 0.55));
        const subTip = subOrigin.clone().add(new THREE.Vector3(Math.cos(subAng) * subLen, subRise, Math.sin(subAng) * subLen));
        const subCurve = new THREE.CatmullRomCurve3([subOrigin, subMid, subTip]);
        barkParts.push(
          buildBishopTubeGeometry(subCurve, 7, 6, (u) => THREE.MathUtils.lerp(0.040 * S, 0.015 * S, u)),
        );
        canopyCenters.push({ pos: subTip.clone(), radius: 0.40 * spread * S });

        // Hang ripe apple anchor slots neatly beneath the outer fruiting twigs (so apples dangle visibly!)
        for (let fa = 0; fa < 2; fa++) {
          const p = subCurve.getPoint(0.62 + fa * 0.32);
          fruitAnchorPool.push([
            p.x + (hash01(`fax_${b}_${sub}_${fa}`, seed) - 0.5) * 0.16,
            Math.max(1.25 * S, p.y - appleRadiusM * 1.45),
            p.z + (hash01(`faz_${b}_${sub}_${fa}`, seed) - 0.5) * 0.16,
          ]);
        }
      }
      // Also hang an apple near the main bough outer rim
      fruitAnchorPool.push([
        tipPt.x * 0.92,
        Math.max(1.32 * S, tipPt.y - appleRadiusM * 1.55),
        tipPt.z * 0.92,
      ]);
    }

    // Central high leader crown bough + 3 upper dome clusters for a full, rounded orchard silhouette!
    const crownTop = trunkCrown.clone().add(new THREE.Vector3(0.02 * S, 1.24 * S, -0.02 * S));
    const leaderCurve = new THREE.CatmullRomCurve3([
      trunkCrown,
      trunkCrown.clone().add(new THREE.Vector3(-0.06 * S, 0.62 * S, 0.05 * S)),
      crownTop,
    ]);
    barkParts.push(buildBishopTubeGeometry(leaderCurve, 9, 8, (u) => THREE.MathUtils.lerp(trunkTopR * 0.62, 0.022 * S, u)));
    canopyCenters.push({ pos: crownTop.clone(), radius: 0.62 * spread * S });
    for (let u = 0; u < 3; u++) {
      const ua = (u / 3) * Math.PI * 2 + 0.55;
      canopyCenters.push({
        pos: trunkCrown.clone().add(new THREE.Vector3(Math.cos(ua) * 0.44 * spread * S, 0.96 * S, Math.sin(ua) * 0.44 * spread * S)),
        radius: 0.52 * spread * S,
      });
    }

    const barkMerged = mergeStaticGeometries(barkParts);
    disposables.push(barkMerged);
    const barkMesh = new THREE.Mesh(barkMerged, barkMat);
    barkMesh.castShadow = true;
    barkMesh.receiveShadow = true;
    woodGroup.add(barkMesh);

    // TIER 3: Lush Volumetric Multi-Tone Sculpted Leaf Canopy (+ Optional Apple Blossoms)
    const canopyGroup = new THREE.Group();
    canopyGroup.name = 'apple_tree_canopy_foliage_tier';
    canopyGroup.position.set(0, trunkH * 0.95, 0);
    const toCanopyLocal = (p: THREE.Vector3) => p.clone().sub(canopyGroup.position);

    const leafProto = buildSculptedLeafGeo(0.25 * S, 0.175 * S, 0.058 * S, 0.018 * S, false, 3, 4);
    const blossomPetalProto = buildCurvedPetalGeo(0.048 * S, 0.038 * S, 0.010 * S, 0.14, 3, 3, true);

    const deepLeaves: THREE.BufferGeometry[] = [];
    const midLeaves: THREE.BufferGeometry[] = [];
    const sunLeaves: THREE.BufferGeometry[] = [];
    const blossomParts: THREE.BufferGeometry[] = [];

    const leavesPerCluster = Math.round(16 + foliageDensity * 16);
    canopyCenters.forEach((cluster, cIdx) => {
      const cLocal = toCanopyLocal(cluster.pos);
      for (let i = 0; i < leavesPerCluster; i++) {
        // Fibonacci sphere shell around each bough cluster for lush, airy, natural leaf sprays!
        const yUnit = 1 - ((i + 0.5) / leavesPerCluster) * 1.75; // Slightly denser on upper dome
        const rXZ = Math.sqrt(Math.max(0.02, 1 - yUnit * yUnit));
        const theta = i * 2.399963 + cIdx * 1.7;
        const radScale = (0.45 + hash01(`lr_${cIdx}_${i}`, seed) * 0.68) * cluster.radius;

        const dir = new THREE.Vector3(Math.cos(theta) * rXZ, yUnit * 0.72 + 0.18, Math.sin(theta) * rXZ).normalize();
        const origin = cLocal.clone().addScaledVector(dir, radScale * 0.72);
        const lScale = 0.74 + hash01(`ls_${cIdx}_${i}`, seed) * 0.56;
        const roll = (hash01(`lrl_${cIdx}_${i}`, seed) - 0.5) * 0.85;
        const leafGeo = orientLeaf(leafProto, origin, dir, roll, lScale);

        if (yUnit > 0.32) {
          sunLeaves.push(leafGeo);
        } else if (yUnit > -0.25) {
          midLeaves.push(leafGeo);
        } else {
          deepLeaves.push(leafGeo);
        }
      }

      // Delicate 5-petal spring apple blossoms on Style 3 (Blossom & Heirloom) and lightly on Style 0
      const blossomCount = style === 3 ? 7 : style === 0 ? 1 : 0;
      for (let bl = 0; bl < blossomCount; bl++) {
        const bAng = (bl / Math.max(1, blossomCount)) * Math.PI * 2 + cIdx * 0.9;
        const bDir = new THREE.Vector3(Math.cos(bAng) * 0.85, 0.35 + hash01(`bly_${cIdx}_${bl}`, seed) * 0.45, Math.sin(bAng) * 0.85).normalize();
        const bOrigin = cLocal.clone().addScaledVector(bDir, cluster.radius * 0.86);
        for (let p = 0; p < 5; p++) {
          const pa = (p / 5) * Math.PI * 2 + bl;
          const pDir = bDir
            .clone()
            .add(new THREE.Vector3(Math.cos(pa) * 0.75, 0.25, Math.sin(pa) * 0.75))
            .normalize();
          blossomParts.push(orientLeaf(blossomPetalProto, bOrigin, pDir, 0, 1.0));
        }
      }
    });

    leafProto.dispose();
    blossomPetalProto.dispose();

    const addBucket = (parts: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
      if (parts.length === 0) return;
      const merged = mergeStaticGeometries(parts);
      disposables.push(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      canopyGroup.add(mesh);
    };

    addBucket(deepLeaves, leafDeepMat, 'apple_canopy_leaves_deep');
    addBucket(midLeaves, leafMidMat, 'apple_canopy_leaves_mid');
    addBucket(sunLeaves, leafSunMat, 'apple_canopy_leaves_sun');
    addBucket(blossomParts, blossomMat, 'apple_spring_blossoms');

    // TIER 4: Instanced Collectible Ripe Apples (2 draw calls total for ALL apples + stems!)
    const selectedAnchors: Array<[number, number, number]> = [];
    for (let i = 0; i < appleCount; i++) {
      const base = fruitAnchorPool[i % fruitAnchorPool.length];
      const jitter = i >= fruitAnchorPool.length ? 0.18 : 0.04;
      selectedAnchors.push([
        base[0] + (hash01(`axj_${i}`, seed) - 0.5) * jitter,
        base[1] + (hash01(`ayj_${i}`, seed) - 0.5) * jitter * 0.5,
        base[2] + (hash01(`azj_${i}`, seed) - 0.5) * jitter,
      ]);
    }

    const controller = createAppleOrchardController({
      anchorPositions: selectedAnchors,
      appleRadiusM,
      variety: VARIETY_BY_STYLE[style],
      seed,
      initialGroundedCount: 3, // Start with 3 ripe freshly-fallen apples on the grass ready to collect!
      autoDropIntervalSec: autoDropSec,
    });

    const applesGroup = new THREE.Group();
    applesGroup.name = 'apple_tree_fruit_harvest_tier';

    const appleGeo = buildSculptedAppleGeo(appleRadiusM, 18);
    const stemGeo = buildAppleStemAndLeafGeo(appleRadiusM);
    const ringGeo = new THREE.RingGeometry(appleRadiusM * 1.15, appleRadiusM * 1.55, 20);
    ringGeo.rotateX(-Math.PI / 2);
    disposables.push(appleGeo, stemGeo, ringGeo);

    const appleInstanced = new THREE.InstancedMesh(appleGeo, appleMat, appleCount);
    appleInstanced.name = 'collectible_apples_instanced';
    appleInstanced.castShadow = true;
    appleInstanced.receiveShadow = true;
    appleInstanced.userData.isCollectibleApples = true;

    const stemInstanced = new THREE.InstancedMesh(stemGeo, stemLeafMat, appleCount);
    stemInstanced.name = 'collectible_apple_stems_instanced';
    stemInstanced.userData.isCollectibleApples = true;

    const pickupRingInstanced = new THREE.InstancedMesh(ringGeo, pickupRingMat, appleCount);
    pickupRingInstanced.name = 'collectible_apple_pickup_rings';
    pickupRingInstanced.userData.isCollectibleApples = true;

    applesGroup.add(appleInstanced, stemInstanced, pickupRingInstanced);

    const root = new THREE.Group();
    root.name = 'apple_tree_complete_root';
    root.add(groundGroup, woodGroup, canopyGroup, applesGroup);

    // Scratch objects for zero-GC per-frame InstancedMesh matrix updates
    // Use strictly positive-determinant micro-scale hidden matrix (never singular scale(0,0,0)!)
    const dummy = new THREE.Object3D();
    const hiddenMatrix = new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.02, 0),
      new THREE.Quaternion(),
      new THREE.Vector3(1e-4, 1e-4, 1e-4),
    );
    let shakeAmp = 0;
    let shakePhase = 0;

    const syncAppleInstances = (elapsedSec: number, explodeM: number) => {
      const apples = controller.getApples();
      for (let i = 0; i < apples.length; i++) {
        const a = apples[i];
        if (a.state === 'collected') {
          appleInstanced.setMatrixAt(i, hiddenMatrix);
          stemInstanced.setMatrixAt(i, hiddenMatrix);
          pickupRingInstanced.setMatrixAt(i, hiddenMatrix);
          continue;
        }

        const isAttached = a.state === 'attached';
        const swayX = isAttached ? Math.sin(elapsedSec * 2.1 + a.swayPhase) * (0.014 + shakeAmp * 0.42) : 0;
        const swayZ = isAttached ? Math.cos(elapsedSec * 1.8 + a.swayPhase) * (0.012 + shakeAmp * 0.35) : 0;
        const explodeLift = isAttached ? explodeM * 1.35 : 0;

        dummy.position.set(a.pos[0] + swayX, a.pos[1] + explodeLift, a.pos[2] + swayZ);
        dummy.rotation.set(a.rot[0], a.rot[1], a.rot[2]);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();

        appleInstanced.setMatrixAt(i, dummy.matrix);
        stemInstanced.setMatrixAt(i, dummy.matrix);

        if (a.state === 'grounded') {
          const pulse = 0.92 + Math.sin(elapsedSec * 3.8 + a.swayPhase) * 0.14;
          dummy.position.set(a.pos[0], 0.012, a.pos[2]);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(pulse);
          dummy.updateMatrix();
          pickupRingInstanced.setMatrixAt(i, dummy.matrix);
        } else {
          pickupRingInstanced.setMatrixAt(i, hiddenMatrix);
        }
      }
      appleInstanced.instanceMatrix.needsUpdate = true;
      stemInstanced.instanceMatrix.needsUpdate = true;
      pickupRingInstanced.instanceMatrix.needsUpdate = true;
      appleInstanced.computeBoundingSphere();
      pickupRingInstanced.computeBoundingSphere();
    };

    const applyExplode = (explodeM: number) => {
      woodGroup.position.y = explodeM * 0.35;
      canopyGroup.position.y = trunkH * 0.95 + explodeM * 1.05;
    };
    applyExplode(recipe.constructionTiers.explodeM);
    syncAppleInstances(0, recipe.constructionTiers.explodeM);

    const triggerShake = (count = 4) => {
      shakeAmp = Math.min(0.22, shakeAmp + 0.14);
      const res = controller.shakeTree(count);
      if (res.dropped > 0) {
        foleySynth.playAppleSound('drop');
        root.userData.isAnimating = true;
      }
      return res;
    };

    // VRM human & robot harvesting anchors (reaching trunk/low branch & looking into apple crown)
    const vrmAnchors: VrmAnchor[] = [
      { id: 'orchard_shake_grip_l', role: 'hand_grip_l', position: [Number((trunkBaseR + 0.04).toFixed(4)), 1.15, 0.08], rotationEuler: [0, 0, Math.PI * 0.5] },
      { id: 'orchard_shake_grip_r', role: 'hand_grip_r', position: [Number(-(trunkBaseR + 0.04).toFixed(4)), 1.15, 0.08], rotationEuler: [0, 0, -Math.PI * 0.5] },
      { id: 'orchard_crown_look', role: 'look_target', position: [0, Number((treeH * 0.65).toFixed(4)), 0], rotationEuler: [0, 0, 0] },
    ];

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: true,
      interactiveBridge: {
        getState: () => controller.getSnapshot(),
        dispatchAction: (action) => {
          if (action === 'shake_tree') {
            const res = triggerShake(4);
            syncAppleInstances(0, recipe.constructionTiers.explodeM);
            return { toast: res.toast };
          }
          if (action === 'collect_all') {
            const res = controller.collectAllFallen();
            if (res.collected > 0) foleySynth.playAppleSound('collect');
            syncAppleInstances(0, recipe.constructionTiers.explodeM);
            return { toast: res.toast };
          }
          if (action === 'eat_apple') {
            const res = controller.eatApple();
            if (res.eaten) foleySynth.playAppleSound('eat');
            return { toast: res.toast };
          }
          if (action === 'regrow_apples') {
            const res = controller.regrowApples();
            foleySynth.playAppleSound('collect');
            syncAppleInstances(0, recipe.constructionTiers.explodeM);
            return { toast: res.toast };
          }
          return undefined;
        },
        handlePointerHit: (hit) => {
          // Clicking any fallen OR hanging apple collects it directly into the Food Bag!
          if (hit.object?.userData?.isCollectibleApples && typeof hit.instanceId === 'number') {
            const res = controller.collectApple(hit.instanceId);
            if (res.collected) {
              foleySynth.playAppleSound('collect');
              syncAppleInstances(0, recipe.constructionTiers.explodeM);
              return { handled: true, toast: res.toast };
            }
          }
          // Clicking the tree trunk or leafy canopy shakes down ripe apples!
          if (
            hit.object === barkMesh ||
            hit.object.name.startsWith('apple_canopy')
          ) {
            const res = triggerShake(3);
            return { handled: true, toast: res.toast };
          }
          return { handled: false };
        },
      },
      update: (dt, elapsed, explodeM, wind) => {
        applyExplode(explodeM);
        if (shakeAmp > 0.001) {
          shakePhase += dt * 15.0;
          shakeAmp *= Math.exp(-dt * 3.4);
        } else {
          shakeAmp = 0;
        }
        const windMag = Math.min(3.0, Math.hypot(wind.x, wind.z));
        const sway = 0.012 + windMag * 0.016;
        canopyGroup.rotation.z =
          Math.sin(elapsed * 1.35) * sway + Math.sin(shakePhase) * shakeAmp * 0.45;
        canopyGroup.rotation.x =
          Math.cos(elapsed * 1.05) * sway * 0.8 + Math.cos(shakePhase * 1.1) * shakeAmp * 0.3;

        const stepRes = controller.step(dt, wind.x, wind.z);
        if (stepRes.landedNow > 0) {
          foleySynth.playAppleSound('drop');
        }
        syncAppleInstances(elapsed, explodeM);
        root.userData.isAnimating = stepRes.isAnimating || shakeAmp > 0.002;
      },
      applyImpulse: (type) => {
        if (type === 'drop_impact' || type === 'poke' || type === 'wind') {
          triggerShake(type === 'wind' ? 5 : 3);
        }
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },
  generateThreeModuleBody(recipe) {
    const h = THREE.MathUtils.clamp(recipe.geometryParams.treeHeightM ?? 3.1, 2.2, 4.2);
    return `
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, ${(h * 0.48).toFixed(2)}, 12), primaryMat);
  trunk.position.y = ${(h * 0.24).toFixed(2)};
  const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(${(h * 0.38).toFixed(2)}, 1), accentMat);
  crown.position.y = ${(h * 0.68).toFixed(2)};
  root.add(trunk, crown);`;
  },
};

/**
 * STANDALONE SUB-PART: Wooden Orchard Harvest Crate Filled with Collectible Apples
 */
export const APPLE_HARVEST_CRATE_SUBPART: CustomParametricAssetDefinition = {
  id: 'apple_harvest_crate',
  shortLabel: 'Orchard Apple Crate',
  name: 'Parametric Slatted Cedar Orchard Harvest Crate & Apples',
  category: 'Architecture & Botanicals',
  description:
    'Standalone slatted wooden orchard harvest crate brimming with sculpted glossy Honeycrisp, Granny Smith, or Golden Delicious apples.',
  sliders: [
    { key: 'varietyStyle', label: 'Variety (0=Honeycrisp 1=Granny 2=Golden 3=Heirloom)', min: 0, max: 3, step: 1 },
    { key: 'crateWidthM', label: 'Crate Width', min: 0.34, max: 0.56, step: 0.02, unit: 'm' },
    { key: 'appleFillCount', label: 'Apples in Crate', min: 8, max: 20, step: 2 },
  ],
  presets: [
    {
      id: 'crate_honeycrisp',
      label: 'Honeycrisp Bushel Crate',
      recipe: makeCustomRecipe({
        customAssetId: 'apple_harvest_crate',
        presetId: 'crate_honeycrisp',
        name: 'Honeycrisp Orchard Harvest Crate',
        seed: 8211,
        geometryParams: { varietyStyle: 0, crateWidthM: 0.44, appleFillCount: 16 },
        baseColor: '#9e754b',
        accentColor: '#cc242a',
        roughness: 0.78,
        metalness: 0.02,
        clearcoat: 0.08,
        colliderStrategy: 'compound_boxes',
        massKg: 9.5,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'crate_granny_smith',
      label: 'Granny Smith Harvest Crate',
      recipe: makeCustomRecipe({
        customAssetId: 'apple_harvest_crate',
        presetId: 'crate_granny_smith',
        name: 'Granny Smith Crisp Orchard Crate',
        seed: 8212,
        geometryParams: { varietyStyle: 1, crateWidthM: 0.44, appleFillCount: 16 },
        baseColor: '#8d6a46',
        accentColor: '#5cb82c',
        roughness: 0.78,
        metalness: 0.02,
        clearcoat: 0.08,
        colliderStrategy: 'compound_boxes',
        massKg: 9.2,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'crate_golden_delicious',
      label: 'Golden Delicious Crate',
      recipe: makeCustomRecipe({
        customAssetId: 'apple_harvest_crate',
        presetId: 'crate_golden_delicious',
        name: 'Golden Delicious Sunlit Harvest Crate',
        seed: 8213,
        geometryParams: { varietyStyle: 2, crateWidthM: 0.46, appleFillCount: 18 },
        baseColor: '#a37b4e',
        accentColor: '#e8bc35',
        roughness: 0.76,
        metalness: 0.02,
        clearcoat: 0.08,
        colliderStrategy: 'compound_boxes',
        massKg: 10.1,
        foleyProfile: 'hollow_wood',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const style = Math.max(0, Math.min(3, Math.round(g.varietyStyle ?? 0)));
    const W = THREE.MathUtils.clamp(g.crateWidthM ?? 0.44, 0.34, 0.56);
    const D = W * 0.74;
    const H = 0.24;
    const count = Math.max(8, Math.min(20, Math.round(g.appleFillCount ?? 16)));
    const seed = recipe.seed;

    const disposables: Array<{ dispose: () => void }> = [];
    const tex = createAppleTreeTextureSuite({ seed, treeStyle: style, disposables });

    const woodMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#9e754b'),
      normalMap: tex.barkNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.80,
      metalness: 0.02,
    });
    const appleMat = new THREE.MeshPhysicalMaterial({
      color: tex.appleSkinMap ? 0xffffff : 0xcc242a,
      map: tex.appleSkinMap,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b5c28, roughness: 0.72, side: THREE.DoubleSide });
    disposables.push(woodMat, appleMat, stemMat);

    // Slatted wooden orchard crate (corner posts + bottom planks + 3 side slat rails!)
    const woodParts: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = makeChamferedBoxGeo(0.028, H, 0.028, 0.003);
        post.translate(sx * (W * 0.5 - 0.016), H * 0.5, sz * (D * 0.5 - 0.016));
        woodParts.push(post);
      }
    }
    // Bottom floor slats
    for (let b = 0; b < 4; b++) {
      const z = THREE.MathUtils.lerp(-D * 0.36, D * 0.36, b / 3);
      const plank = makeChamferedBoxGeo(W - 0.01, 0.014, D * 0.20, 0.002);
      plank.translate(0, 0.012, z);
      woodParts.push(plank);
    }
    // Perimeter side slats (3 horizontal tiers)
    for (let t = 0; t < 3; t++) {
      const y = 0.042 + t * 0.076;
      for (const sz of [-1, 1]) {
        const slat = makeChamferedBoxGeo(W, 0.052, 0.014, 0.002);
        slat.translate(0, y, sz * (D * 0.5 - 0.007));
        woodParts.push(slat);
      }
      for (const sx of [-1, 1]) {
        const slat = makeChamferedBoxGeo(0.014, 0.052, D, 0.002);
        slat.translate(sx * (W * 0.5 - 0.007), y, 0);
        woodParts.push(slat);
      }
    }
    const crateGeo = mergeStaticGeometries(woodParts);
    disposables.push(crateGeo);
    const crateMesh = new THREE.Mesh(crateGeo, woodMat);
    crateMesh.castShadow = true;
    crateMesh.receiveShadow = true;

    // Stacked sculpted apples inside the crate (2 layers!)
    const r = 0.048;
    const appleGeo = buildSculptedAppleGeo(r, 16);
    const stemGeo = buildAppleStemAndLeafGeo(r);
    disposables.push(appleGeo, stemGeo);

    const aInst = new THREE.InstancedMesh(appleGeo, appleMat, count);
    const sInst = new THREE.InstancedMesh(stemGeo, stemMat, count);
    aInst.castShadow = true;
    aInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const layer = i < 10 ? 0 : 1;
      const idxInLayer = layer === 0 ? i : i - 10;
      const cols = layer === 0 ? 5 : 4;
      const rows = 2;
      const col = idxInLayer % cols;
      const row = Math.floor(idxInLayer / cols) % rows;
      const x = THREE.MathUtils.lerp(-W * 0.34, W * 0.34, cols > 1 ? col / (cols - 1) : 0.5) + (hash01(`cx_${i}`, seed) - 0.5) * 0.025;
      const z = THREE.MathUtils.lerp(-D * 0.24, D * 0.24, row) + (hash01(`cz_${i}`, seed) - 0.5) * 0.025;
      const y = (layer === 0 ? 0.072 : 0.148) + hash01(`cy_${i}`, seed) * 0.014;
      dummy.position.set(x, y, z);
      dummy.rotation.set(
        (hash01(`crx_${i}`, seed) - 0.5) * 0.55,
        hash01(`cry_${i}`, seed) * Math.PI * 2,
        (hash01(`crz_${i}`, seed) - 0.5) * 0.55,
      );
      dummy.scale.setScalar(0.92 + hash01(`cs_${i}`, seed) * 0.18);
      dummy.updateMatrix();
      aInst.setMatrixAt(i, dummy.matrix);
      sInst.setMatrixAt(i, dummy.matrix);
    }
    aInst.instanceMatrix.needsUpdate = true;
    sInst.instanceMatrix.needsUpdate = true;

    const fruitGroup = new THREE.Group();
    fruitGroup.name = 'crate_apples_tier';
    fruitGroup.add(aInst, sInst);

    const root = new THREE.Group();
    root.name = 'apple_harvest_crate_root';
    root.add(crateMesh, fruitGroup);

    return {
      root,
      vrmAnchors: [
        { id: 'crate_grip_l', role: 'hand_grip_l', position: [Number((W * 0.52).toFixed(4)), 0.16, 0], rotationEuler: [0, 0, Math.PI * 0.5] },
        { id: 'crate_grip_r', role: 'hand_grip_r', position: [Number((-W * 0.52).toFixed(4)), 0.16, 0], rotationEuler: [0, 0, -Math.PI * 0.5] },
      ],
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        fruitGroup.position.y = explodeM * 0.85;
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },
  generateThreeModuleBody() {
    return `
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.32), primaryMat);
  crate.position.y = 0.12;
  root.add(crate);`;
  },
};
