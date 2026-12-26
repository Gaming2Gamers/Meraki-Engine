import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { PlanterVesselRig } from './planterVessel';
import { createPlanterTextureSuite } from './planterTextures';
import { mergeStaticGeometries } from './mergeHelper';
import { makeCustomRecipe } from './recipeHelper';
import { buildBishopTubeGeometry, computeBishopFrames } from '../utils/geometryMath';
import { hash01 } from '../utils/hash';
import { VrmAnchor } from '../types/recipe';

const GOLDEN_ANGLE = 2.399963229728653;

export interface PlanterFloralPalette {
  heroPetalHex: string;
  accentPetalHex: string;
  spirePetalHex: string;
  stamenHex: string;
  foliageDeepHex: string;
  foliageBrightHex: string;
  stemHex: string;
}

export function getPlanterFloralPalette(vesselStyle: number, baseAccentHex?: string): PlanterFloralPalette {
  const style = Math.max(0, Math.min(3, Math.round(vesselStyle)));
  if (style === 0) {
    // Tuscan Terracotta Meadow: Coral-rose dahlias, ivory-gold chamomile daisies, Tuscan lavender spires
    return {
      heroPetalHex: baseAccentHex && baseAccentHex !== '#3f3b36' ? baseAccentHex : '#e15b64',
      accentPetalHex: '#fff4d2',
      spirePetalHex: '#8d6fd1',
      stamenHex: '#f0b323',
      foliageDeepHex: '#2f5a2d',
      foliageBrightHex: '#517e3c',
      stemHex: '#3e6931',
    };
  }
  if (style === 1) {
    // Corten Architectural Trough: Vibrant marigold-orange hero blooms, golden cosmos, cobalt-violet salvia spires
    return {
      heroPetalHex: baseAccentHex && baseAccentHex !== '#252930' ? baseAccentHex : '#ee7f22',
      accentPetalHex: '#ffd147',
      spirePetalHex: '#5664c9',
      stamenHex: '#5a3214',
      foliageDeepHex: '#2c5332',
      foliageBrightHex: '#5f8743',
      stemHex: '#3c6334',
    };
  }
  if (style === 2) {
    // Kyoto Celadon Lotus Bowl: Blush cherry-camellia blooms, pure ivory lotus accents, pale wisteria spires
    return {
      heroPetalHex: baseAccentHex && baseAccentHex !== '#4a3222' ? baseAccentHex : '#f3a4b6',
      accentPetalHex: '#fff9f2',
      spirePetalHex: '#c6a4e8',
      stamenHex: '#f2bd36',
      foliageDeepHex: '#244d31',
      foliageBrightHex: '#437444',
      stemHex: '#335c37',
    };
  }
  // Mid-Century Brass Pedestal: Deep velvet crimson-rose blooms, warm apricot-cream daisies, dusty plum spikes
  return {
    heroPetalHex: baseAccentHex && baseAccentHex !== '#cfa44e' ? baseAccentHex : '#c9384d',
    accentPetalHex: '#ffe3c4',
    spirePetalHex: '#9d5a8a',
    stamenHex: '#f4be3c',
    foliageDeepHex: '#1f4a32',
    foliageBrightHex: '#3f7646',
    stemHex: '#2f5d38',
  };
}

/**
 * Pure organic double-curved cupped flower petal BufferGeometry.
 * Attachment claw sits at (0, 0, 0), blade extends along +Z (v: 0..1),
 * transverse cupping curls upward along +Y, and optional tip reflex arches gracefully.
 */
export function buildCurvedPetalGeo(
  lengthM: number,
  widthM: number,
  cupDepthM: number,
  reflexCurve = 0.22,
  segmentsU = 5,
  segmentsV = 5,
  roundedTip = true,
): THREE.BufferGeometry {
  const cols = segmentsU + 1;
  const rows = segmentsV + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv < rows; iv++) {
    const v = iv / segmentsV;
    // Broad rounded obovate rose/peony petal silhouette (plump upper lobe, soft rounded tip — zero pointy spikes!)
    const widthProfile = roundedTip
      ? Math.pow(Math.sin(Math.PI * Math.pow(v, 0.56)), 0.54)
      : Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.78);
    const halfW = widthM * 0.5 * (v < 0.08 ? 0.16 + widthProfile * 0.84 : Math.max(0.06, widthProfile));
    // Deep cupped upward spoon-like arch with subtle velvety lip curl at the very tip
    const archY = Math.sin(v * Math.PI * 0.90) * lengthM * 0.24 - Math.pow(v, 2.8) * reflexCurve * lengthM;
    const zBase = v * lengthM;

    for (let iu = 0; iu < cols; iu++) {
      const uFrac = iu / segmentsU;
      const u = uFrac * 2 - 1; // -1 .. +1
      const x = u * halfW;
      // Transverse bowl cupping: edges curl gracefully inward (+Y) forming a lush 3D cup
      const cup = (u * u) * cupDepthM * Math.sin(Math.PI * Math.min(1, v * 1.05));
      // Gentle velvety petal rim ruffle along outer margin
      const ruffle = Math.cos(u * Math.PI * 1.5) * 0.0014 * Math.pow(v, 1.5);
      const y = archY + cup + ruffle;
      // Round the petal tip smoothly in Z as well (semi-circular apex instead of flat horizontal chop!)
      const apexRoundZ = roundedTip ? -(u * u) * widthM * 0.16 * Math.pow(v, 1.6) : -(u * u) * widthM * 0.08 * v;
      const z = zBase + apexRoundZ;

      positions.push(x, y, z);
      uvs.push(uFrac, v);
    }
  }

  for (let iv = 0; iv < segmentsV; iv++) {
    for (let iu = 0; iu < segmentsU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      // Outward +Y winding
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pure sculpted pinnate-veined botanical leaf BufferGeometry with central V-fold midrib,
 * natural downward arch, wavy margin micro-undulation, and optional cordate (heart-shaped) base.
 */
export function buildSculptedLeafGeo(
  lengthM: number,
  widthM: number,
  archDropM: number,
  midribFold = 0.012,
  heartBase = false,
  segmentsU = 4,
  segmentsV = 6,
): THREE.BufferGeometry {
  const cols = segmentsU + 1;
  const rows = segmentsV + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv < rows; iv++) {
    const v = iv / segmentsV;
    // Cordate ivy/pothos heart leaf: plump rounded basal shoulders sweeping cleanly to a soft drip-tip!
    const widthProfile = heartBase
      ? Math.pow(Math.sin(Math.PI * Math.pow(v, 0.48)), 0.62) * (1.0 + 0.22 * Math.exp(-Math.pow((v - 0.24) / 0.18, 2)))
      : Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.76);
    const halfW = widthM * 0.5 * Math.max(0.03, widthProfile);
    // Natural botanical arch: lifts slightly out of petiole, then bows gracefully downward
    const archY = Math.sin(v * Math.PI * 0.65) * lengthM * 0.14 - Math.pow(v, 1.85) * archDropM;
    const zBase = v * lengthM;

    for (let iu = 0; iu < cols; iu++) {
      const uFrac = iu / segmentsU;
      const u = uFrac * 2 - 1;
      const absU = Math.abs(u);
      const x = u * halfW;
      // Central midrib crease + slight gentle margin wave
      const foldY = absU * midribFold * Math.sin(Math.PI * v);
      const waveY = Math.sin(v * Math.PI * 3.0) * absU * widthM * 0.022;
      // Distinct smooth heart cleft at petiole base (lobes curve gently backward around attachment point)
      const cordatePull = heartBase
        ? -Math.sin(Math.PI * absU) * Math.exp(-v * 6.5) * lengthM * 0.22
        : 0;
      const y = archY + foldY + waveY;
      const z = zBase + cordatePull;

      positions.push(x, y, z);
      uvs.push(uFrac, v);
    }
  }

  for (let iv = 0; iv < segmentsV; iv++) {
    for (let iu = 0; iu < segmentsU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Slender graceful arching grass / ornamental sedge blade geometry.
 */
function buildGrassBladeGeo(lengthM: number, baseWidthM: number, archDropM: number): THREE.BufferGeometry {
  return buildSculptedLeafGeo(lengthM, baseWidthM, archDropM, baseWidthM * 0.25, false, 2, 6);
}

/**
 * Helper to transform a cloned BufferGeometry into world/group orientation given origin + look direction.
 */
function orientGeometryAt(
  baseGeo: THREE.BufferGeometry,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  rollRad = 0,
  scale = 1,
): THREE.BufferGeometry {
  const g = baseGeo.clone();
  const zAxis = dir.clone().normalize();
  const refUp = Math.abs(zAxis.y) > 0.94 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3().crossVectors(refUp, zAxis).normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();

  const rotMat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  if (Math.abs(rollRad) > 1e-5) {
    rotMat.multiply(new THREE.Matrix4().makeRotationZ(rollRad));
  }
  const xform = new THREE.Matrix4()
    .makeTranslation(origin.x, origin.y, origin.z)
    .multiply(rotMat)
    .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));

  g.applyMatrix4(xform);
  return g;
}

/**
 * Samples a soil planting coordinate strictly inside the planter's inner cavity.
 */
function sampleSoilPoint(
  vesselRig: PlanterVesselRig,
  angle: number,
  radiusFrac: number,
  seed: number,
  key: string,
): THREE.Vector3 {
  const rClamped = THREE.MathUtils.clamp(radiusFrac, 0.04, 0.84);
  if (vesselRig.isRectangular) {
    const ux = (hash01(`${key}_rx`, seed) * 2 - 1) * rClamped;
    const uz = (hash01(`${key}_rz`, seed) * 2 - 1) * rClamped;
    const x = ux * vesselRig.innerRimRadiusX;
    const z = uz * vesselRig.innerRimRadiusZ;
    const crown = Math.max(0, 1 - (ux * ux * 0.55 + uz * uz * 0.55)) * 0.022;
    return new THREE.Vector3(x, vesselRig.soilSurfaceY + crown - 0.014, z);
  }
  const x = Math.cos(angle) * vesselRig.innerRimRadiusX * rClamped;
  const z = Math.sin(angle) * vesselRig.innerRimRadiusZ * rClamped;
  const crown = Math.max(0, 1 - rClamped * rClamped) * 0.025;
  return new THREE.Vector3(x, vesselRig.soilSurfaceY + crown - 0.014, z);
}

/**
 * Computes a guaranteed zero-clipping rim-draping trailing vine spline that:
 * 1) Anchors inside the soil near the inner rim
 * 2) Arches cleanly UP over the vessel lip (rimHeightM + 0.042m)
 * 3) Clears the exterior wall by >= 3.0cm
 * 4) Cascades gracefully downward while staying >= 4.5cm above y = 0!
 */
export function buildTrailingVineSpline(
  vesselRig: PlanterVesselRig,
  vineIndex: number,
  vineCount: number,
  seed: number,
): THREE.CatmullRomCurve3 {
  const jitter = (hash01(`vn_ang_${vineIndex}`, seed) - 0.5) * 0.36;
  const baseAngle = (vineIndex / Math.max(1, vineCount)) * Math.PI * 2 + 0.35 + jitter;

  let rootPt: THREE.Vector3;
  let rimCrestPt: THREE.Vector3;
  let outerDropTopPt: THREE.Vector3;
  let outNormal: THREE.Vector3;

  if (vesselRig.isRectangular) {
    // Distribute trailing vines along the long front (+Z) & back (-Z) faces and ends
    const perimeterSlot = vineIndex % 4;
    const along = (hash01(`vn_sl_${vineIndex}`, seed) * 2 - 1) * 0.72;
    if (perimeterSlot === 0 || perimeterSlot === 1) {
      const sz = perimeterSlot === 0 ? 1 : -1;
      const x = along * vesselRig.innerRimRadiusX;
      outNormal = new THREE.Vector3(0, 0, sz);
      rootPt = new THREE.Vector3(x, vesselRig.soilSurfaceY - 0.010, sz * vesselRig.innerRimRadiusZ * 0.76);
      rimCrestPt = new THREE.Vector3(x, vesselRig.rimHeightM + 0.036, sz * (vesselRig.outerRimRadiusZ + 0.004));
      outerDropTopPt = new THREE.Vector3(x, vesselRig.rimHeightM - 0.018, sz * (vesselRig.outerRimRadiusZ + 0.036));
    } else {
      const sx = perimeterSlot === 2 ? 1 : -1;
      const z = along * vesselRig.innerRimRadiusZ * 0.72;
      outNormal = new THREE.Vector3(sx, 0, 0);
      rootPt = new THREE.Vector3(sx * vesselRig.innerRimRadiusX * 0.78, vesselRig.soilSurfaceY - 0.010, z);
      rimCrestPt = new THREE.Vector3(sx * (vesselRig.outerRimRadiusX + 0.004), vesselRig.rimHeightM + 0.036, z);
      outerDropTopPt = new THREE.Vector3(sx * (vesselRig.outerRimRadiusX + 0.036), vesselRig.rimHeightM - 0.018, z);
    }
  } else {
    const dirX = Math.cos(baseAngle);
    const dirZ = Math.sin(baseAngle);
    outNormal = new THREE.Vector3(dirX, 0, dirZ);
    rootPt = new THREE.Vector3(
      dirX * vesselRig.innerRimRadiusX * 0.74,
      vesselRig.soilSurfaceY - 0.010,
      dirZ * vesselRig.innerRimRadiusZ * 0.74,
    );
    rimCrestPt = new THREE.Vector3(
      dirX * (vesselRig.outerRimRadiusX + 0.004),
      vesselRig.rimHeightM + 0.038,
      dirZ * (vesselRig.outerRimRadiusZ + 0.004),
    );
    outerDropTopPt = new THREE.Vector3(
      dirX * (vesselRig.outerRimRadiusX + 0.036),
      vesselRig.rimHeightM - 0.022,
      dirZ * (vesselRig.outerRimRadiusZ + 0.036),
    );
  }

  const tang = new THREE.Vector3(-outNormal.z, 0, outNormal.x);
  const availDrop = Math.max(0.11, vesselRig.rimHeightM - 0.065);
  const dropLen = availDrop * (0.48 + hash01(`vn_dr_${vineIndex}`, seed) * 0.44);
  const swayAmp = 0.022 + hash01(`vn_sw_${vineIndex}`, seed) * 0.024;
  const swaySign = vineIndex % 2 === 0 ? 1 : -1;

  const mid1Y = Math.max(0.055, vesselRig.rimHeightM - dropLen * 0.42);
  const mid2Y = Math.max(0.050, vesselRig.rimHeightM - dropLen * 0.76);
  const tipY = Math.max(0.045, vesselRig.rimHeightM - dropLen);

  const mid1 = outerDropTopPt
    .clone()
    .setY(mid1Y)
    .addScaledVector(outNormal, 0.014)
    .addScaledVector(tang, swayAmp * swaySign);
  const mid2 = outerDropTopPt
    .clone()
    .setY(mid2Y)
    .addScaledVector(outNormal, 0.022)
    .addScaledVector(tang, -swayAmp * 0.8 * swaySign);
  const tip = outerDropTopPt
    .clone()
    .setY(tipY)
    .addScaledVector(outNormal, 0.030)
    .addScaledVector(tang, swayAmp * 0.55 * swaySign);

  return new THREE.CatmullRomCurve3([rootPt, rimCrestPt, outerDropTopPt, mid1, mid2, tip]);
}

export interface PlanterBotanyRig {
  floraGroup: THREE.Group;
  canopySwayGroup: THREE.Group;
  vineGroup: THREE.Group;
  flowerCount: number;
  vineCount: number;
  updateSway: (elapsedSec: number, wind: THREE.Vector3, pokeAmp: number, pokePhase: number) => void;
}

/**
 * Builds the complete lush botanical arrangement rooted inside the vessel's soil substrate:
 * - Multi-layered basal foliage rosette & arching ornamental blades (deep shade + bright crown greens)
 * - Fibonacci golden-angle layered Rosette / Rose / Dahlia hero blooms with calyx sepals & stamens
 * - Radiating Daisy / Cosmos / Chamomile secondary blooms
 * - Upright architectural Lavender / Salvia floret spires
 * - Rim-draping trailing ivy/pothos vines with alternating cordate heart leaves (zero vessel clipping!)
 */
export function buildPlanterBotanyAssembly(options: {
  vesselRig: PlanterVesselRig;
  vesselStyle: number;
  plantHeightScale: number;
  bloomDensity: number;
  foliageFullness: number;
  trailingVines: number;
  seed: number;
  palette: PlanterFloralPalette;
  leafMap: THREE.CanvasTexture | null;
  leafNormalMap: THREE.CanvasTexture | null;
  petalMap: THREE.CanvasTexture | null;
  disposables: Array<{ dispose: () => void }>;
}): PlanterBotanyRig {
  const {
    vesselRig,
    vesselStyle,
    plantHeightScale,
    bloomDensity,
    foliageFullness,
    trailingVines,
    seed,
    palette,
    leafMap,
    leafNormalMap,
    petalMap,
    disposables,
  } = options;

  const hScale = THREE.MathUtils.clamp(plantHeightScale, 0.55, 1.55);
  const bDens = THREE.MathUtils.clamp(bloomDensity, 0.25, 1.0);
  const fFull = THREE.MathUtils.clamp(foliageFullness, 0.35, 1.0);
  const vineCount = Math.max(0, Math.min(8, Math.round(trailingVines)));
  const spanRef = Math.min(0.65, Math.max(0.28, (vesselRig.innerRimRadiusX + vesselRig.innerRimRadiusZ)));

  // PBR Botanical Materials (WebGPU-safe MeshPhysicalMaterial with DoubleSide for paper-thin curling petals/leaves!)
  const stemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette.stemHex),
    roughness: 0.66,
    metalness: 0.0,
  });
  const foliageDeepMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.foliageDeepHex),
    map: leafMap,
    normalMap: leafNormalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.48,
    metalness: 0.0,
    clearcoat: 0.16,
    clearcoatRoughness: 0.42,
    side: THREE.DoubleSide,
  });
  const foliageBrightMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.foliageBrightHex),
    map: leafMap,
    normalMap: leafNormalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.44,
    metalness: 0.0,
    clearcoat: 0.20,
    clearcoatRoughness: 0.38,
    side: THREE.DoubleSide,
  });
  const heroPetalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.heroPetalHex),
    map: petalMap,
    roughness: 0.44,
    metalness: 0.0,
    sheen: 0.42,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(palette.heroPetalHex).lerp(new THREE.Color(0xffffff), 0.45),
    clearcoat: 0.08,
    clearcoatRoughness: 0.5,
    side: THREE.DoubleSide,
  });
  const accentPetalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.accentPetalHex),
    map: petalMap,
    roughness: 0.46,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0xffffff),
    side: THREE.DoubleSide,
  });
  const spirePetalMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(palette.spirePetalHex),
    map: petalMap,
    roughness: 0.52,
    metalness: 0.0,
    sheen: 0.38,
    sheenRoughness: 0.55,
    side: THREE.DoubleSide,
  });
  const stamenMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette.stamenHex),
    roughness: 0.78,
    metalness: 0.02,
  });
  disposables.push(
    stemMat,
    foliageDeepMat,
    foliageBrightMat,
    heroPetalMat,
    accentPetalMat,
    spirePetalMat,
    stamenMat,
  );

  // Reusable canonical petal & leaf geometry prototypes (broad rounded rose petals + lush cordate ivy leaves!)
  const heroOuterPetalProto = buildCurvedPetalGeo(0.054, 0.056, 0.014, 0.22, 5, 5, true);
  const heroMidPetalProto = buildCurvedPetalGeo(0.044, 0.046, 0.014, 0.10, 5, 5, true);
  const heroInnerPetalProto = buildCurvedPetalGeo(0.032, 0.034, 0.012, 0.02, 4, 4, true);
  const heroHeartPetalProto = buildCurvedPetalGeo(0.022, 0.024, 0.010, -0.04, 3, 4, true);
  const calyxSepalProto = buildCurvedPetalGeo(0.028, 0.013, 0.004, 0.34, 2, 3, false);
  const daisyPetalProto = buildCurvedPetalGeo(0.038, 0.014, 0.003, 0.14, 3, 4, true);
  const spireFloretProto = buildCurvedPetalGeo(0.024, 0.015, 0.006, 0.10, 2, 3, true);
  const broadLeafProto = buildSculptedLeafGeo(0.145, 0.072, 0.046, 0.011, vesselStyle === 3, 4, 6);
  const stemLeafProto = buildSculptedLeafGeo(0.068, 0.036, 0.018, 0.006, false, 3, 4);
  const grassBladeProto = buildGrassBladeGeo(0.24, 0.015, 0.088);
  const heartVineLeafProto = buildSculptedLeafGeo(0.060, 0.056, 0.015, 0.008, true, 5, 6);

  const stemParts: THREE.BufferGeometry[] = [];
  const deepFoliageParts: THREE.BufferGeometry[] = [];
  const brightFoliageParts: THREE.BufferGeometry[] = [];
  const heroPetalParts: THREE.BufferGeometry[] = [];
  const accentPetalParts: THREE.BufferGeometry[] = [];
  const spireFloretParts: THREE.BufferGeometry[] = [];
  const stamenParts: THREE.BufferGeometry[] = [];

  const vineStemParts: THREE.BufferGeometry[] = [];
  const vineLeafParts: THREE.BufferGeometry[] = [];

  // Pivot origin for canopy sway sits right at the soil surface center
  const canopyOrigin = new THREE.Vector3(0, vesselRig.soilSurfaceY, 0);
  const toCanopyLocal = (pt: THREE.Vector3) => pt.clone().sub(canopyOrigin);

  // 1. LUSH BASAL FOLIAGE CROWN (Broad veined leaves + arching ornamental grass blades)
  const broadLeafCount = Math.round(14 + fFull * 18);
  for (let i = 0; i < broadLeafCount; i++) {
    const ringLayer = i < broadLeafCount * 0.55 ? 0 : 1; // 0 = outer wide shade ring, 1 = inner uplifted bright ring
    const ang = (i * GOLDEN_ANGLE) + hash01(`lf_a_${i}`, seed) * 0.35;
    const radFrac = ringLayer === 0 ? 0.32 + hash01(`lf_r_${i}`, seed) * 0.44 : 0.08 + hash01(`lf_r_${i}`, seed) * 0.34;
    const rootWorld = sampleSoilPoint(vesselRig, ang, radFrac, seed, `lf_${i}`);
    const origin = toCanopyLocal(rootWorld);

    const outDir = new THREE.Vector3(
      Math.cos(ang) * (ringLayer === 0 ? 0.88 : 0.65),
      ringLayer === 0 ? 0.42 + hash01(`lf_p_${i}`, seed) * 0.35 : 0.78 + hash01(`lf_p_${i}`, seed) * 0.45,
      Math.sin(ang) * (ringLayer === 0 ? 0.88 : 0.65),
    ).normalize();

    const leafScale = (0.78 + hash01(`lf_s_${i}`, seed) * 0.56) * (0.75 + spanRef * 0.72) * (0.78 + hScale * 0.28);
    const roll = (hash01(`lf_rl_${i}`, seed) - 0.5) * 0.42;
    const leafGeo = orientGeometryAt(broadLeafProto, origin, outDir, roll, leafScale);
    if (ringLayer === 0) {
      deepFoliageParts.push(leafGeo);
    } else {
      brightFoliageParts.push(leafGeo);
    }
  }

  // Graceful arching grass / fern blades radiating from the crown
  const bladeCount = Math.round((vesselStyle === 1 || vesselStyle === 2 ? 18 : 11) * fFull);
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / Math.max(1, bladeCount)) * Math.PI * 2 + hash01(`gr_a_${i}`, seed) * 0.45;
    const radFrac = 0.14 + hash01(`gr_r_${i}`, seed) * 0.54;
    const origin = toCanopyLocal(sampleSoilPoint(vesselRig, ang, radFrac, seed, `gr_${i}`));
    const outDir = new THREE.Vector3(
      Math.cos(ang) * 0.52,
      0.86 + hash01(`gr_y_${i}`, seed) * 0.45,
      Math.sin(ang) * 0.52,
    ).normalize();
    const s = (0.72 + hash01(`gr_s_${i}`, seed) * 0.58) * hScale;
    const blade = orientGeometryAt(grassBladeProto, origin, outDir, (hash01(`gr_rl_${i}`, seed) - 0.5) * 0.4, s);
    (i % 2 === 0 ? brightFoliageParts : deepFoliageParts).push(blade);
  }

  // Helper to assemble a multi-whorl Fibonacci Rosette / Rose / Dahlia hero bloom at headPos facing headDir
  const addHeroRosetteBloom = (
    headPos: THREE.Vector3,
    headDir: THREE.Vector3,
    bloomScale: number,
    bloomIdx: number,
  ) => {
    const upAxis = headDir.clone().normalize();
    const ref = Math.abs(upAxis.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const tangentX = new THREE.Vector3().crossVectors(ref, upAxis).normalize();
    const tangentZ = new THREE.Vector3().crossVectors(upAxis, tangentX).normalize();
    const basis = new THREE.Matrix4().makeBasis(tangentX, upAxis, tangentZ);

    // Receptacle cup + 5 radiating green calyx sepals underneath the bloom
    const cup = new THREE.SphereGeometry(0.014 * bloomScale, 8, 6);
    cup.scale(1.0, 0.78, 1.0);
    cup.applyMatrix4(new THREE.Matrix4().makeTranslation(headPos.x, headPos.y, headPos.z));
    stemParts.push(cup);

    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2 + bloomIdx * 0.4;
      const localDir = new THREE.Vector3(Math.cos(a) * 0.94, -0.34, Math.sin(a) * 0.94).normalize();
      localDir.applyMatrix4(basis).normalize();
      const sepPos = headPos.clone().addScaledVector(upAxis, -0.005 * bloomScale);
      deepFoliageParts.push(orientGeometryAt(calyxSepalProto, sepPos, localDir, 0, bloomScale));
    }

    // 4 concentric deeply cupped Fibonacci rose/peony/camellia petal whorls
    const whorls: Array<{
      count: number;
      proto: THREE.BufferGeometry;
      pitchRad: number;
      lift: number;
      radOff: number;
      scaleMul: number;
    }> = [
      { count: 4, proto: heroHeartPetalProto, pitchRad: 0.26, lift: 0.013, radOff: 0.004, scaleMul: 0.92 },
      { count: 6, proto: heroInnerPetalProto, pitchRad: 0.54, lift: 0.010, radOff: 0.007, scaleMul: 0.98 },
      { count: 8, proto: heroMidPetalProto, pitchRad: 0.84, lift: 0.006, radOff: 0.011, scaleMul: 1.04 },
      { count: 9, proto: heroOuterPetalProto, pitchRad: 1.08, lift: 0.001, radOff: 0.014, scaleMul: 1.08 },
    ];

    let pCounter = 0;
    for (const w of whorls) {
      for (let k = 0; k < w.count; k++) {
        pCounter++;
        const theta = pCounter * GOLDEN_ANGLE + bloomIdx * 1.17;
        const jitterPitch = (hash01(`hp_${bloomIdx}_${pCounter}`, seed) - 0.5) * 0.14;
        const pitch = w.pitchRad + jitterPitch;
        const horiz = Math.sin(pitch);
        const vert = Math.cos(pitch);
        const localDir = new THREE.Vector3(Math.cos(theta) * horiz, vert, Math.sin(theta) * horiz).normalize();
        const worldDir = localDir.clone().applyMatrix4(basis).normalize();
        const localOff = new THREE.Vector3(
          Math.cos(theta) * w.radOff * bloomScale,
          w.lift * bloomScale,
          Math.sin(theta) * w.radOff * bloomScale,
        ).applyMatrix4(basis);
        const pOrigin = headPos.clone().add(localOff);
        heroPetalParts.push(
          orientGeometryAt(w.proto, pOrigin, worldDir, 0, bloomScale * w.scaleMul),
        );
      }
    }

    // Golden-ochre stamen cushion + tiny radiating pollen nubs in the flower center
    const core = new THREE.SphereGeometry(0.015 * bloomScale, 10, 7);
    core.scale(1.0, 0.58, 1.0);
    core.applyMatrix4(basis);
    core.translate(
      headPos.x + upAxis.x * 0.014 * bloomScale,
      headPos.y + upAxis.y * 0.014 * bloomScale,
      headPos.z + upAxis.z * 0.014 * bloomScale,
    );
    stamenParts.push(core);
  };

  // Helper to assemble a radiating Daisy / Cosmos / Chamomile secondary bloom
  const addDaisyBloom = (
    headPos: THREE.Vector3,
    headDir: THREE.Vector3,
    bloomScale: number,
    daisyIdx: number,
  ) => {
    const upAxis = headDir.clone().normalize();
    const ref = Math.abs(upAxis.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const tangentX = new THREE.Vector3().crossVectors(ref, upAxis).normalize();
    const tangentZ = new THREE.Vector3().crossVectors(upAxis, tangentX).normalize();
    const basis = new THREE.Matrix4().makeBasis(tangentX, upAxis, tangentZ);

    const calyx = new THREE.SphereGeometry(0.010 * bloomScale, 8, 6);
    calyx.scale(1.0, 0.65, 1.0);
    calyx.translate(headPos.x, headPos.y, headPos.z);
    stemParts.push(calyx);

    const rayCount = 12;
    for (let r = 0; r < rayCount; r++) {
      const a = (r / rayCount) * Math.PI * 2 + daisyIdx * 0.53;
      const pitch = 1.24 + (hash01(`dp_${daisyIdx}_${r}`, seed) - 0.5) * 0.16;
      const localDir = new THREE.Vector3(
        Math.cos(a) * Math.sin(pitch),
        Math.cos(pitch),
        Math.sin(a) * Math.sin(pitch),
      ).normalize();
      const worldDir = localDir.clone().applyMatrix4(basis).normalize();
      const offset = new THREE.Vector3(Math.cos(a) * 0.008 * bloomScale, 0.003 * bloomScale, Math.sin(a) * 0.008 * bloomScale)
        .applyMatrix4(basis);
      accentPetalParts.push(orientGeometryAt(daisyPetalProto, headPos.clone().add(offset), worldDir, 0, bloomScale));
    }

    const disk = new THREE.SphereGeometry(0.013 * bloomScale, 10, 7);
    disk.scale(1.0, 0.56, 1.0);
    disk.applyMatrix4(basis);
    disk.translate(
      headPos.x + upAxis.x * 0.007 * bloomScale,
      headPos.y + upAxis.y * 0.007 * bloomScale,
      headPos.z + upAxis.z * 0.007 * bloomScale,
    );
    stamenParts.push(disk);
  };

  let flowerCount = 0;

  // 2. HERO ROSETTE BLOOMS ON ARCHING BISHOP-FRAME STEMS
  const heroCount = Math.max(3, Math.round(3 + bDens * 5)); // 3..8 lush hero roses/dahlias/camellias
  for (let i = 0; i < heroCount; i++) {
    const isCenterCrown = i === 0;
    const ang = isCenterCrown ? hash01('hc_a', seed) * Math.PI * 2 : ((i - 1) / Math.max(1, heroCount - 1)) * Math.PI * 2 + 0.25 + (hash01(`hb_a_${i}`, seed) - 0.5) * 0.42;
    const radFrac = isCenterCrown ? 0.08 : 0.22 + hash01(`hb_r_${i}`, seed) * 0.44;
    const rootLocal = toCanopyLocal(sampleSoilPoint(vesselRig, ang, radFrac, seed, `hb_${i}`));

    const stemH = (isCenterCrown ? 0.30 : 0.19 + hash01(`hb_h_${i}`, seed) * 0.14) * hScale;
    const reachOut = (isCenterCrown ? 0.025 : 0.065 + hash01(`hb_o_${i}`, seed) * 0.085) * (0.75 + spanRef * 0.55);
    const outX = Math.cos(ang);
    const outZ = Math.sin(ang);

    const midPt = rootLocal
      .clone()
      .add(new THREE.Vector3(outX * reachOut * 0.45, stemH * 0.56, outZ * reachOut * 0.45));
    const headPt = rootLocal
      .clone()
      .add(new THREE.Vector3(outX * reachOut, stemH, outZ * reachOut));

    const stemCurve = new THREE.CatmullRomCurve3([rootLocal, midPt, headPt]);
    stemParts.push(buildBishopTubeGeometry(stemCurve, 9, 6, (u) => THREE.MathUtils.lerp(0.0052, 0.0034, u)));

    // Add 2 alternating stem leaves along the lower-mid stem
    for (let l = 0; l < 2; l++) {
      const t = 0.32 + l * 0.26;
      const pOnStem = stemCurve.getPoint(t);
      const lAng = ang + (l === 0 ? 1.15 : -1.15);
      const lDir = new THREE.Vector3(Math.cos(lAng) * 0.86, 0.48, Math.sin(lAng) * 0.86).normalize();
      brightFoliageParts.push(orientGeometryAt(stemLeafProto, pOnStem, lDir, 0, 0.92));
    }

    // Face bloom naturally upward and slightly outward toward the viewer
    const headDir = new THREE.Vector3(outX * 0.42, 0.91, outZ * 0.42).normalize();
    const bloomScale = (isCenterCrown ? 1.16 : 0.86 + hash01(`hb_sc_${i}`, seed) * 0.32) * (0.85 + spanRef * 0.35);
    addHeroRosetteBloom(headPt, headDir, bloomScale, i);
    flowerCount++;
  }

  // 3. SECONDARY RADIATING DAISY / COSMOS / CHAMOMILE BLOOMS
  const daisyCount = Math.max(4, Math.round(4 + bDens * 6)); // 4..10 bright accent blooms
  for (let i = 0; i < daisyCount; i++) {
    const ang = (i / daisyCount) * Math.PI * 2 + 0.68 + (hash01(`db_a_${i}`, seed) - 0.5) * 0.38;
    const radFrac = 0.24 + hash01(`db_r_${i}`, seed) * 0.52;
    const rootLocal = toCanopyLocal(sampleSoilPoint(vesselRig, ang, radFrac, seed, `db_${i}`));

    const stemH = (0.16 + hash01(`db_h_${i}`, seed) * 0.16) * hScale;
    const reachOut = (0.085 + hash01(`db_o_${i}`, seed) * 0.095) * (0.72 + spanRef * 0.6);
    const outX = Math.cos(ang);
    const outZ = Math.sin(ang);

    const midPt = rootLocal
      .clone()
      .add(new THREE.Vector3(outX * reachOut * 0.42, stemH * 0.62, outZ * reachOut * 0.42));
    const headPt = rootLocal
      .clone()
      .add(new THREE.Vector3(outX * reachOut, stemH, outZ * reachOut));

    const stemCurve = new THREE.CatmullRomCurve3([rootLocal, midPt, headPt]);
    stemParts.push(buildBishopTubeGeometry(stemCurve, 8, 5, (u) => THREE.MathUtils.lerp(0.0036, 0.0022, u)));

    const headDir = new THREE.Vector3(outX * 0.56, 0.82, outZ * 0.56).normalize();
    const bloomScale = (0.82 + hash01(`db_sc_${i}`, seed) * 0.34);
    addDaisyBloom(headPt, headDir, bloomScale, i);
    flowerCount++;
  }

  // 4. UPRIGHT ARCHITECTURAL LAVENDER / SALVIA FLORET SPIRES ("Thrillers")
  const spireCount = Math.max(2, Math.round(2 + bDens * 4)); // 2..6 vertical floral spikes
  for (let i = 0; i < spireCount; i++) {
    const ang = (i / spireCount) * Math.PI * 2 + 1.05 + (hash01(`sp_a_${i}`, seed) - 0.5) * 0.42;
    const radFrac = 0.10 + hash01(`sp_r_${i}`, seed) * 0.36;
    const rootLocal = toCanopyLocal(sampleSoilPoint(vesselRig, ang, radFrac, seed, `sp_${i}`));

    const spireH = (0.31 + hash01(`sp_h_${i}`, seed) * 0.14) * hScale;
    const leanOut = (0.045 + hash01(`sp_l_${i}`, seed) * 0.065);
    const outX = Math.cos(ang);
    const outZ = Math.sin(ang);

    const midPt = rootLocal.clone().add(new THREE.Vector3(outX * leanOut * 0.45, spireH * 0.52, outZ * leanOut * 0.45));
    const tipPt = rootLocal.clone().add(new THREE.Vector3(outX * leanOut, spireH, outZ * leanOut));
    const spireCurve = new THREE.CatmullRomCurve3([rootLocal, midPt, tipPt]);
    stemParts.push(buildBishopTubeGeometry(spireCurve, 9, 5, (u) => THREE.MathUtils.lerp(0.0035, 0.0015, u)));

    // Plump whorled lavender/salvia florets clustering richly up the upper 56% of the spire
    const floretSteps = 22;
    for (let f = 0; f < floretSteps; f++) {
      const frac = f / (floretSteps - 1);
      const t = 0.42 + frac * 0.56;
      const p = spireCurve.getPoint(t);
      const theta = f * GOLDEN_ANGLE + i * 1.4;
      const flScale = THREE.MathUtils.lerp(1.18, 0.52, frac);
      const flDir = new THREE.Vector3(Math.cos(theta) * 0.88, 0.42 + frac * 0.40, Math.sin(theta) * 0.88).normalize();
      spireFloretParts.push(orientGeometryAt(spireFloretProto, p, flDir, 0, flScale));
    }
    flowerCount++;
  }

  // 5. ZERO-CLIP RIM-DRAPING TRAILING VINES ("Spillers")
  const vineOrigin = new THREE.Vector3(0, vesselRig.rimHeightM, 0);
  const toVineLocal = (pt: THREE.Vector3) => pt.clone().sub(vineOrigin);

  for (let v = 0; v < vineCount; v++) {
    const worldCurve = buildTrailingVineSpline(vesselRig, v, vineCount, seed);
    const localPts = worldCurve.points.map((pt) => toVineLocal(pt));
    const localCurve = new THREE.CatmullRomCurve3(localPts);

    vineStemParts.push(buildBishopTubeGeometry(localCurve, 18, 6, (u) => THREE.MathUtils.lerp(0.0042, 0.0018, u)));

    // Attach alternating cordate ivy/pothos heart leaves strictly on the exterior cascade portion (u >= 0.28)
    const frames = computeBishopFrames(localCurve, 18);
    const leafPairs = 8;
    for (let lp = 0; lp < leafPairs; lp++) {
      const u = 0.28 + (lp / (leafPairs - 1)) * 0.68;
      const frameIdx = Math.min(frames.length - 1, Math.round(u * (frames.length - 1)));
      const fr = frames[frameIdx];
      const sideSign = lp % 2 === 0 ? 1 : -1;

      // Push leaf orientation outward away from vessel center so leaves never intersect the pot wall!
      const radialOut = new THREE.Vector3(fr.position.x, 0, fr.position.z);
      if (radialOut.lengthSq() < 1e-6) radialOut.set(1, 0, 0);
      radialOut.normalize();

      const sideVec = new THREE.Vector3().crossVectors(fr.tangent, radialOut).normalize();
      const leafDir = radialOut
        .clone()
        .multiplyScalar(0.58)
        .addScaledVector(sideVec, sideSign * 0.64)
        .add(new THREE.Vector3(0, -0.45, 0))
        .normalize();

      const leafScale = THREE.MathUtils.lerp(1.04, 0.56, lp / Math.max(1, leafPairs - 1));
      const leafPos = fr.position.clone().addScaledVector(radialOut, 0.004);
      vineLeafParts.push(orientGeometryAt(heartVineLeafProto, leafPos, leafDir, sideSign * 0.25, leafScale));
    }
  }

  // Dispose temporary geometry prototypes
  [
    heroOuterPetalProto,
    heroMidPetalProto,
    heroInnerPetalProto,
    heroHeartPetalProto,
    calyxSepalProto,
    daisyPetalProto,
    spireFloretProto,
    broadLeafProto,
    stemLeafProto,
    grassBladeProto,
    heartVineLeafProto,
  ].forEach((g) => g.dispose());

  // Assemble merged meshes inside canopySwayGroup and vineGroup for ultra-clean draw-call budget
  const floraGroup = new THREE.Group();
  floraGroup.name = 'planter_botanical_flora_tier';

  const canopySwayGroup = new THREE.Group();
  canopySwayGroup.name = 'planter_canopy_sway_pivot';
  canopySwayGroup.position.copy(canopyOrigin);

  const addMergedBucket = (
    parts: THREE.BufferGeometry[],
    mat: THREE.Material,
    parent: THREE.Group,
    name: string,
  ) => {
    if (parts.length === 0) return;
    const merged = mergeStaticGeometries(parts);
    disposables.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
  };

  addMergedBucket(stemParts, stemMat, canopySwayGroup, 'botanical_stems');
  addMergedBucket(deepFoliageParts, foliageDeepMat, canopySwayGroup, 'botanical_foliage_deep');
  addMergedBucket(brightFoliageParts, foliageBrightMat, canopySwayGroup, 'botanical_foliage_bright');
  addMergedBucket(heroPetalParts, heroPetalMat, canopySwayGroup, 'botanical_hero_petals');
  addMergedBucket(accentPetalParts, accentPetalMat, canopySwayGroup, 'botanical_accent_petals');
  addMergedBucket(spireFloretParts, spirePetalMat, canopySwayGroup, 'botanical_spire_florets');
  addMergedBucket(stamenParts, stamenMat, canopySwayGroup, 'botanical_stamen_cores');

  const vineGroup = new THREE.Group();
  vineGroup.name = 'planter_trailing_vines_pivot';
  vineGroup.position.copy(vineOrigin);
  addMergedBucket(vineStemParts, stemMat, vineGroup, 'trailing_vine_stems');
  addMergedBucket(vineLeafParts, foliageBrightMat, vineGroup, 'trailing_vine_leaves');

  floraGroup.add(canopySwayGroup, vineGroup);

  const updateSway = (elapsedSec: number, wind?: THREE.Vector3, pokeAmp = 0, pokePhase = 0) => {
    const wx = wind?.x ?? 0;
    const wz = wind?.z ?? 0;
    const windMag = Math.min(3.0, Math.hypot(wx, wz));
    const breeze = 0.014 + windMag * 0.018;
    const windBiasX = THREE.MathUtils.clamp(wx * 0.025, -0.09, 0.09);
    const windBiasZ = THREE.MathUtils.clamp(wz * 0.025, -0.09, 0.09);
    const poke = Math.sin(pokePhase) * pokeAmp;

    canopySwayGroup.rotation.z =
      -windBiasX + Math.sin(elapsedSec * 1.45) * breeze + Math.sin(elapsedSec * 2.85 + 0.7) * breeze * 0.32 + poke;
    canopySwayGroup.rotation.x =
      windBiasZ + Math.cos(elapsedSec * 1.18 + 0.5) * breeze * 0.85 + poke * 0.65;

    // Gentle subtle vine shimmer without rotating vines inward into the pot wall
    vineGroup.rotation.y = Math.sin(elapsedSec * 1.3 + 1.1) * (0.012 + windMag * 0.010) + poke * 0.35;
  };

  return {
    floraGroup,
    canopySwayGroup,
    vineGroup,
    flowerCount,
    vineCount,
    updateSway,
  };
}

/**
 * STANDALONE SUB-PART: Botanical Flower Bouquet & Moss Kokedama Rootball
 */
export const PLANTER_BOTANICAL_BOUQUET_SUBPART: CustomParametricAssetDefinition = {
  id: 'planter_botanical_bouquet',
  shortLabel: 'Botanical Bouquet & Vines',
  name: 'Parametric Multi-Species Botanical Arrangement & Kokedama Rootball',
  category: 'Architecture & Botanicals',
  description:
    'Standalone sculptural floral arrangement with Fibonacci layered rosettes, radiating cosmos daisies, lavender spires, pinnate-veined foliage, and Bishop-frame trailing vines rooted in a mossy kokedama rootball.',
  sliders: [
    { key: 'paletteStyle', label: 'Palette (0=Tuscan 1=Marigold 2=Kyoto 3=Crimson)', min: 0, max: 3, step: 1 },
    { key: 'plantHeightScale', label: 'Arrangement Height Scale', min: 0.65, max: 1.45, step: 0.05, unit: '×' },
    { key: 'bloomDensity', label: 'Bloom Density', min: 0.35, max: 1.0, step: 0.05 },
    { key: 'foliageFullness', label: 'Foliage Fullness', min: 0.40, max: 1.0, step: 0.05 },
    { key: 'trailingVines', label: 'Trailing Ivy Vines', min: 0, max: 6, step: 1 },
  ],
  presets: [
    {
      id: 'bouquet_tuscan_rose',
      label: 'Tuscan Rose & Lavender',
      recipe: makeCustomRecipe({
        customAssetId: 'planter_botanical_bouquet',
        presetId: 'bouquet_tuscan_rose',
        name: 'Tuscan Rose, Chamomile & Lavender Bouquet',
        seed: 7201,
        geometryParams: {
          paletteStyle: 0,
          plantHeightScale: 1.05,
          bloomDensity: 0.85,
          foliageFullness: 0.85,
          trailingVines: 4,
        },
        baseColor: '#456b2e',
        accentColor: '#e15b64',
        roughness: 0.55,
        metalness: 0.0,
        clearcoat: 0.12,
        colliderStrategy: 'convex_hull',
        massKg: 2.8,
        foleyProfile: 'soft_cloth',
      }),
    },
    {
      id: 'bouquet_marigold_salvia',
      label: 'Sunburst Marigold & Salvia',
      recipe: makeCustomRecipe({
        customAssetId: 'planter_botanical_bouquet',
        presetId: 'bouquet_marigold_salvia',
        name: 'Sunburst Marigold & Cobalt Salvia Bouquet',
        seed: 7202,
        geometryParams: {
          paletteStyle: 1,
          plantHeightScale: 1.12,
          bloomDensity: 0.90,
          foliageFullness: 0.82,
          trailingVines: 3,
        },
        baseColor: '#3c6334',
        accentColor: '#ee7f22',
        roughness: 0.55,
        metalness: 0.0,
        clearcoat: 0.10,
        colliderStrategy: 'convex_hull',
        massKg: 2.6,
        foleyProfile: 'soft_cloth',
      }),
    },
    {
      id: 'bouquet_kyoto_camellia',
      label: 'Kyoto Camellia Kokedama',
      recipe: makeCustomRecipe({
        customAssetId: 'planter_botanical_bouquet',
        presetId: 'bouquet_kyoto_camellia',
        name: 'Kyoto Blush Camellia & Moss Kokedama',
        seed: 7203,
        geometryParams: {
          paletteStyle: 2,
          plantHeightScale: 0.95,
          bloomDensity: 0.80,
          foliageFullness: 0.92,
          trailingVines: 4,
        },
        baseColor: '#3a5d32',
        accentColor: '#f3a4b6',
        roughness: 0.52,
        metalness: 0.0,
        clearcoat: 0.14,
        colliderStrategy: 'convex_hull',
        massKg: 3.1,
        foleyProfile: 'soft_cloth',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const style = Math.max(0, Math.min(3, Math.round(g.paletteStyle ?? 0)));
    const hScale = THREE.MathUtils.clamp(g.plantHeightScale ?? 1.05, 0.65, 1.45);
    const bloomDensity = THREE.MathUtils.clamp(g.bloomDensity ?? 0.85, 0.35, 1.0);
    const foliageFullness = THREE.MathUtils.clamp(g.foliageFullness ?? 0.85, 0.4, 1.0);
    const trailingVines = Math.max(0, Math.min(6, Math.round(g.trailingVines ?? 4)));

    const disposables: Array<{ dispose: () => void }> = [];
    const tex = createPlanterTextureSuite({
      seed: recipe.seed,
      vesselStyle: style,
      vesselColorHex: '#456b2e',
      patinaStrength: 0.5,
      disposables,
    });

    // Grounded moss-wrapped kokedama rootball resting cleanly at y = 0
    const rootBallR = 0.145;
    const rootBallH = 0.17;
    const ballGeo = new THREE.SphereGeometry(rootBallR, 20, 14);
    ballGeo.scale(1.0, 0.72, 1.0);
    ballGeo.translate(0, rootBallR * 0.72, 0);
    disposables.push(ballGeo);
    const mossMat = new THREE.MeshStandardMaterial({
      color: tex.soilMap ? 0x6f8b58 : 0x3e622b,
      map: tex.soilMap,
      normalMap: tex.soilNormalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.94,
      metalness: 0.0,
    });
    disposables.push(mossMat);

    const kokedamaGroup = new THREE.Group();
    kokedamaGroup.name = 'kokedama_rootball_tier';
    const ballMesh = new THREE.Mesh(ballGeo, mossMat);
    ballMesh.castShadow = true;
    ballMesh.receiveShadow = true;
    kokedamaGroup.add(ballMesh);

    // Virtual vessel rig matching the kokedama rootball
    const virtualRig: PlanterVesselRig = {
      vesselGroup: new THREE.Group(),
      saucerStandGroup: new THREE.Group(),
      gravelLayerGroup: new THREE.Group(),
      soilMoundGroup: kokedamaGroup,
      rimHeightM: rootBallH,
      soilSurfaceY: rootBallH - 0.015,
      isRectangular: false,
      halfWidthX: rootBallR,
      halfDepthZ: rootBallR,
      innerRimRadiusX: rootBallR * 0.85,
      innerRimRadiusZ: rootBallR * 0.85,
      outerRimRadiusX: rootBallR * 1.04,
      outerRimRadiusZ: rootBallR * 1.04,
      vrmAnchors: [],
    };

    const palette = getPlanterFloralPalette(style, recipe.materialParams.accentColor);
    const botany = buildPlanterBotanyAssembly({
      vesselRig: virtualRig,
      vesselStyle: style,
      plantHeightScale: hScale,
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
    root.name = 'planter_botanical_bouquet_root';
    root.add(kokedamaGroup, botany.floraGroup);

    let pokeAmp = 0;
    let pokePhase = 0;

    const vrmAnchors: VrmAnchor[] = [
      { id: 'bouquet_grip_l', role: 'hand_grip_l', position: [0.14, 0.11, 0], rotationEuler: [0, 0, Math.PI * 0.5] },
      { id: 'bouquet_grip_r', role: 'hand_grip_r', position: [-0.14, 0.11, 0], rotationEuler: [0, 0, -Math.PI * 0.5] },
      { id: 'bouquet_look', role: 'look_target', position: [0, Number((0.34 * hScale).toFixed(4)), 0], rotationEuler: [0, 0, 0] },
    ];

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: true,
      update: (dt, elapsed, explodeM, wind) => {
        botany.floraGroup.position.y = explodeM * 0.75;
        if (pokeAmp > 0.0005) {
          pokePhase += dt * 11.5;
          pokeAmp *= Math.exp(-dt * 3.8);
        } else {
          pokeAmp = 0;
        }
        botany.updateSway(elapsed, wind, pokeAmp, pokePhase);
      },
      applyImpulse: () => {
        pokeAmp = Math.min(0.16, pokeAmp + 0.09);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },
  generateThreeModuleBody(recipe) {
    const h = THREE.MathUtils.clamp(recipe.geometryParams.plantHeightScale ?? 1.05, 0.65, 1.45);
    return `
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 12), primaryMat);
  ball.scale.set(1, 0.72, 1);
  ball.position.y = 0.10;
  const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(${(0.22 * h).toFixed(3)}, 1), accentMat);
  crown.position.y = ${(0.28 * h).toFixed(3)};
  root.add(ball, crown);`;
  },
};
