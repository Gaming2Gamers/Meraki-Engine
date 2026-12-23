import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { buildPlanterVesselAssembly } from './planterVessel';
import { buildPlanterBotanyAssembly, getPlanterFloralPalette } from './planterBotany';
import { createPlanterTextureSuite } from './planterTextures';
import { makeCustomRecipe } from './recipeHelper';

/**
 * COMPLETE HERO ASSET (#17): Procedural Architectural Flower Planter
 * Combines 4 architectural vessel archetypes with true hollow interiors, drainage apertures,
 * multi-tier explodeM internal construction (Stand/Saucer -> Hollow Vessel -> Hydro-Clay Gravel
 * -> Sculpted Loam + Pebbles + Moss -> Organic Multi-Species Botanicals), live wind breeze sway,
 * poke impulse recoil, and VRM human/robot carry anchors.
 */
export const FLOWER_PLANTER_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'flower_planter_v2',
  shortLabel: 'Procedural Flower Planter',
  name: 'Parametric Architectural Flower Planter & Botanical Engine',
  category: 'Architecture & Botanicals',
  description:
    'Game-ready procedural architectural flower planter across 4 vessel archetypes (Tuscan Fluted Terracotta Urn, Corten Steel Trough, Kyoto Celadon Lotus Bowl, Mid-Century Brass Pedestal) with true hollow wall anatomy, multi-tier drainage & loam explode layers, Fibonacci-layered floral blooms, and zero-clip rim-draping Bishop trailing vines.',
  sliders: [
    { key: 'vesselStyle', label: 'Vessel (0=Terracotta 1=Corten 2=Celadon 3=Pedestal)', min: 0, max: 3, step: 1 },
    { key: 'vesselWidthM', label: 'Vessel Width / Diameter', min: 0.30, max: 0.64, step: 0.02, unit: 'm' },
    { key: 'vesselHeightM', label: 'Vessel Height', min: 0.24, max: 0.52, step: 0.02, unit: 'm' },
    { key: 'plantHeightScale', label: 'Botanical Height Scale', min: 0.65, max: 1.45, step: 0.05, unit: '×' },
    { key: 'bloomDensity', label: 'Bloom Density', min: 0.35, max: 1.0, step: 0.05 },
    { key: 'foliageFullness', label: 'Foliage Fullness', min: 0.40, max: 1.0, step: 0.05 },
    { key: 'trailingVines', label: 'Rim-Draping Trailing Vines', min: 0, max: 8, step: 1 },
    { key: 'patinaStrength', label: 'Kiln Patina & Weathering', min: 0.0, max: 1.0, step: 0.05 },
  ],
  presets: [
    {
      id: 'planter_tuscan_terracotta',
      label: 'Tuscan Terracotta Meadow',
      recipe: makeCustomRecipe({
        customAssetId: 'flower_planter_v2',
        presetId: 'planter_tuscan_terracotta',
        name: 'Tuscan Terracotta Meadow Planter',
        seed: 7301,
        geometryParams: {
          vesselStyle: 0,
          vesselWidthM: 0.46,
          vesselHeightM: 0.38,
          plantHeightScale: 1.05,
          bloomDensity: 0.85,
          foliageFullness: 0.85,
          trailingVines: 5,
          patinaStrength: 0.68,
        },
        baseColor: '#b96543',
        accentColor: '#e15b64',
        roughness: 0.84,
        metalness: 0.02,
        clearcoat: 0.03,
        colliderStrategy: 'convex_hull',
        massKg: 16.5,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'planter_corten_trough',
      label: 'Corten Architectural Trough',
      recipe: makeCustomRecipe({
        customAssetId: 'flower_planter_v2',
        presetId: 'planter_corten_trough',
        name: 'Corten Steel Architectural Flower Trough',
        seed: 7302,
        geometryParams: {
          vesselStyle: 1,
          vesselWidthM: 0.48,
          vesselHeightM: 0.36,
          plantHeightScale: 1.10,
          bloomDensity: 0.90,
          foliageFullness: 0.88,
          trailingVines: 6,
          patinaStrength: 0.84,
        },
        baseColor: '#7c3d22',
        accentColor: '#ee7f22',
        roughness: 0.72,
        metalness: 0.45,
        clearcoat: 0.04,
        colliderStrategy: 'compound_boxes',
        massKg: 28.0,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'planter_kyoto_celadon',
      label: 'Kyoto Celadon Lotus Bowl',
      recipe: makeCustomRecipe({
        customAssetId: 'flower_planter_v2',
        presetId: 'planter_kyoto_celadon',
        name: 'Kyoto Glazed Celadon Camellia Basin',
        seed: 7303,
        geometryParams: {
          vesselStyle: 2,
          vesselWidthM: 0.50,
          vesselHeightM: 0.30,
          plantHeightScale: 0.96,
          bloomDensity: 0.80,
          foliageFullness: 0.92,
          trailingVines: 4,
          patinaStrength: 0.58,
        },
        baseColor: '#7a9e8b',
        accentColor: '#f3a4b6',
        roughness: 0.22,
        metalness: 0.04,
        clearcoat: 0.88,
        colliderStrategy: 'convex_hull',
        massKg: 18.4,
        foleyProfile: 'glass_clink',
      }),
    },
    {
      id: 'planter_midcentury_brass',
      label: 'Mid-Century Brass Pedestal',
      recipe: makeCustomRecipe({
        customAssetId: 'flower_planter_v2',
        presetId: 'planter_midcentury_brass',
        name: 'Mid-Century Speckled Stoneware & Brass Pedestal Planter',
        seed: 7304,
        geometryParams: {
          vesselStyle: 3,
          vesselWidthM: 0.42,
          vesselHeightM: 0.40,
          plantHeightScale: 1.02,
          bloomDensity: 0.82,
          foliageFullness: 0.88,
          trailingVines: 5,
          patinaStrength: 0.52,
        },
        baseColor: '#e9e2d2',
        accentColor: '#c9384d',
        roughness: 0.64,
        metalness: 0.04,
        clearcoat: 0.14,
        colliderStrategy: 'convex_hull',
        massKg: 15.2,
        foleyProfile: 'stone_crunch',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const vesselStyle = Math.max(0, Math.min(3, Math.round(g.vesselStyle ?? 0)));
    const widthM = THREE.MathUtils.clamp(g.vesselWidthM ?? 0.46, 0.30, 0.64);
    const heightM = THREE.MathUtils.clamp(g.vesselHeightM ?? 0.38, 0.24, 0.52);
    const plantHeightScale = THREE.MathUtils.clamp(g.plantHeightScale ?? 1.05, 0.65, 1.45);
    const bloomDensity = THREE.MathUtils.clamp(g.bloomDensity ?? 0.85, 0.35, 1.0);
    const foliageFullness = THREE.MathUtils.clamp(g.foliageFullness ?? 0.85, 0.40, 1.0);
    const trailingVines = Math.max(0, Math.min(8, Math.round(g.trailingVines ?? 5)));
    const patinaStrength = THREE.MathUtils.clamp(g.patinaStrength ?? 0.65, 0.0, 1.0);

    const disposables: Array<{ dispose: () => void }> = [];
    const vesselHex = recipe.materialParams.baseColor || '#b96543';

    const tex = createPlanterTextureSuite({
      seed: recipe.seed,
      vesselStyle,
      vesselColorHex: vesselHex,
      patinaStrength,
      disposables,
    });

    const vesselMat = new THREE.MeshPhysicalMaterial({
      color: tex.vesselMap ? 0xffffff : new THREE.Color(vesselHex),
      map: tex.vesselMap,
      normalMap: tex.vesselNormalMap,
      normalScale: new THREE.Vector2(vesselStyle === 2 ? 0.55 : 0.92, vesselStyle === 2 ? 0.55 : 0.92),
      roughness: tex.vesselRoughnessMap ? 1.0 : recipe.materialParams.roughness,
      roughnessMap: tex.vesselRoughnessMap,
      metalness: vesselStyle === 1 ? 0.42 : 0.03,
      clearcoat: vesselStyle === 2 ? 0.88 : vesselStyle === 3 ? 0.14 : 0.04,
      clearcoatRoughness: vesselStyle === 2 ? 0.12 : 0.55,
    });

    const trimColor =
      vesselStyle === 3 ? 0xd2a84e : vesselStyle === 2 ? 0x452d1d : vesselStyle === 1 ? 0x262a31 : 0x5c4738;
    const trimMat = new THREE.MeshStandardMaterial({
      color: trimColor,
      roughness: vesselStyle === 3 ? 0.24 : vesselStyle === 2 ? 0.48 : 0.52,
      metalness: vesselStyle === 3 ? 0.88 : vesselStyle === 1 ? 0.72 : 0.08,
    });

    const soilMat = new THREE.MeshStandardMaterial({
      color: tex.soilMap ? 0xffffff : 0x302116,
      map: tex.soilMap,
      normalMap: tex.soilNormalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.94,
      metalness: 0.0,
    });

    const pebbleMat = new THREE.MeshStandardMaterial({
      color: vesselStyle === 2 ? 0x4b4f52 : 0x67625c,
      roughness: vesselStyle === 2 ? 0.36 : 0.72,
      metalness: 0.05,
    });

    const mossMat = new THREE.MeshStandardMaterial({
      color: vesselStyle === 2 ? 0x355e24 : 0x42662b,
      normalMap: tex.soilNormalMap,
      normalScale: new THREE.Vector2(2.0, 2.0),
      roughness: 0.96,
      metalness: 0.0,
    });

    disposables.push(vesselMat, trimMat, soilMat, pebbleMat, mossMat);

    const vesselRig = buildPlanterVesselAssembly({
      vesselStyle,
      widthM,
      heightM,
      wallThicknessM: recipe.constructionTiers.wallThicknessM || 0.026,
      seed: recipe.seed,
      vesselMat,
      trimMat,
      soilMat,
      pebbleMat,
      mossMat,
      disposables,
    });

    const palette = getPlanterFloralPalette(vesselStyle, recipe.materialParams.accentColor);
    const botanyRig = buildPlanterBotanyAssembly({
      vesselRig,
      vesselStyle,
      plantHeightScale,
      bloomDensity,
      foliageFullness,
      trailingVines,
      seed: recipe.seed,
      palette,
      leafMap: tex.leafMap,
      leafNormalMap: tex.leafNormalMap,
      petalMap: tex.petalMap,
      disposables,
    });

    const root = new THREE.Group();
    root.name = 'flower_planter_complete_root';
    root.add(
      vesselRig.saucerStandGroup,
      vesselRig.vesselGroup,
      vesselRig.gravelLayerGroup,
      vesselRig.soilMoundGroup,
      botanyRig.floraGroup,
    );

    const applyExplode = (explodeM: number) => {
      vesselRig.saucerStandGroup.position.y = 0;
      vesselRig.vesselGroup.position.y = explodeM * 0.42;
      vesselRig.gravelLayerGroup.position.y = explodeM * 0.88;
      vesselRig.soilMoundGroup.position.y = explodeM * 1.38;
      botanyRig.floraGroup.position.y = explodeM * 1.88;
    };
    applyExplode(recipe.constructionTiers.explodeM);

    let pokeAmp = 0;
    let pokePhase = 0;

    return {
      root,
      vrmAnchors: vesselRig.vrmAnchors,
      needsContinuousLoop: true,
      update: (dt, elapsed, explodeM, wind) => {
        applyExplode(explodeM);
        if (pokeAmp > 0.0005) {
          pokePhase += dt * 11.0;
          pokeAmp *= Math.exp(-dt * 3.6);
        } else {
          pokeAmp = 0;
        }
        botanyRig.updateSway(elapsed, wind, pokeAmp, pokePhase);
      },
      applyImpulse: (type) => {
        const boost = type === 'drop_impact' ? 0.14 : 0.095;
        pokeAmp = Math.min(0.18, pokeAmp + boost);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },
  generateThreeModuleBody(recipe) {
    const w = THREE.MathUtils.clamp(recipe.geometryParams.vesselWidthM ?? 0.46, 0.30, 0.64);
    const h = THREE.MathUtils.clamp(recipe.geometryParams.vesselHeightM ?? 0.38, 0.24, 0.52);
    const ph = THREE.MathUtils.clamp(recipe.geometryParams.plantHeightScale ?? 1.05, 0.65, 1.45);
    return `
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(${(w * 0.5).toFixed(3)}, ${(w * 0.34).toFixed(3)}, ${h.toFixed(3)}, 28), primaryMat);
  pot.position.y = ${(h * 0.5).toFixed(3)};
  const bouquet = new THREE.Mesh(new THREE.DodecahedronGeometry(${(w * 0.46 * ph).toFixed(3)}, 1), accentMat);
  bouquet.position.y = ${(h + w * 0.32 * ph).toFixed(3)};
  root.add(pot, bouquet);`;
  },
};
