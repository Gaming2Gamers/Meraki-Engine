import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { foleySynth } from '../../audio/foleySynth';
import { tagInteractivePart as elysiumTagPart } from '../../export/elysiumSchema';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  PizzaProcessOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import { CowBreedId } from '../livestock/cowMath';
import {
  computeCowToCheeseYield,
  computeDoughFormula,
  computePizzaMacronutrientBreakdown,
  computePizzaNutritionAndBake,
  computeTomatoSauceYield,
  createInitialPizzaSimState,
  MozzarellaStyleId,
  nextPizzaStage,
  PIZZA_PROCESS_STAGES,
  PIZZA_SIZE_SPECS,
  PIZZA_TOPPING_STYLES,
  PizzaIngredientFocusId,
  PizzaInteractiveSimState,
  PizzaMacroScope,
  PizzaProcessStageId,
  PizzaSizeInches,
  PizzaToppingStyleId,
  resolvePizzaIngredientFromPartId,
  SaucePreparationId,
  stepPullOrEatPizzaSlice,
  TOMATO_SAUCE_CULTIVARS,
  TomatoCultivarSpec,
  TomatoSauceCultivarId,
} from './pizzaMath';
import {
  createCrushedTomatoSauceTexture,
  createLeopardCrustTexture,
  createMeltedMozzarellaTexture,
  createTomatoCrossSectionTexture,
} from './pizzaTextures';

function tagInteractivePart(
  obj: THREE.Object3D,
  meta: {
    partId: string;
    label: string;
    teachingSummary: string;
    interactionHint?: string;
  },
): void {
  elysiumTagPart(obj, {
    partId: meta.partId,
    label: meta.label,
    roleSummary: meta.teachingSummary,
    materialSpec: 'Artisan Culinary / Food-Grade Dairy & Passata Assembly',
    loadOrRatingSpec: '450°C Wood-Fired Neapolitan / 82°C Pasta-Filata Thermal Cycle',
    proceduralGeometryNote: 'Positive-determinant (det = +1) meter-scale culinary geometry',
    realWorldMechanismNote:
      meta.interactionHint ??
      'Farm-to-Zaa pipeline component linking dairy cow coagulation, single-tomato passata milling, and cold-fermented Tipo 00 dough.',
  });
}

function playPizzaClickTone(intensity = 0.35): void {
  foleySynth.playUiTone(480 + intensity * 320, 0.055, 'triangle', 0.11);
}

function sanitizeGeometryNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const norm = geo.getAttribute('normal');
  if (norm) {
    for (let i = 0; i < norm.count; i++) {
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(len) || len < 1e-4) {
        norm.setXYZ(i, 0, 1, 0);
      } else if (Math.abs(len - 1) > 0.02) {
        norm.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }
    norm.needsUpdate = true;
  }
  return geo;
}

/** Safely normalize and merge multiple BufferGeometries into a single draw call. */
function mergeParts(
  geos: THREE.BufferGeometry[],
  disposables: Array<{ dispose: () => void }>,
): THREE.BufferGeometry {
  if (geos.length === 0) {
    const empty = new THREE.BoxGeometry(0.002, 0.002, 0.002);
    disposables.push(empty);
    return empty;
  }
  const normalized = geos.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    if (!nonIdx.getAttribute('uv')) {
      const count = nonIdx.getAttribute('position').count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(nonIdx.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        nonIdx.deleteAttribute(key);
      }
    }
    g.dispose();
    return nonIdx;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    const fallback = new THREE.BoxGeometry(0.01, 0.01, 0.01);
    disposables.push(fallback);
    return fallback;
  }
  merged.computeVertexNormals();
  sanitizeGeometryNormals(merged);
  disposables.push(merged);
  return merged;
}

/** Gently cupped Bezier sweet basil leaf (`det = +1` horizontal orientation). */
function createBasilLeafGeo(len: number, wid: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(wid * 0.68, len * 0.2, wid * 0.58, len * 0.74, 0, len);
  shape.bezierCurveTo(-wid * 0.58, len * 0.74, -wid * 0.68, len * 0.2, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0014,
    bevelEnabled: true,
    bevelThickness: 0.0005,
    bevelSize: 0.0005,
    bevelSegments: 1,
    curveSegments: 7,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const cup = (x * x) / Math.max(0.0001, wid * wid) * 0.0038 + Math.sin((-z / len) * Math.PI) * 0.0024;
    pos.setY(i, y + cup);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Positive-determinant (`det = +1`) wooden pizza peel with tapered launch lip and
 * true `shape.holes` circular leather-strap hanging aperture in the handle.
 */
function buildWoodenPizzaPeelGeo(
  paddleRadiusM: number,
  thicknessM: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.BufferGeometry {
  const r = paddleRadiusM;
  const hw = r * 0.21;
  const handleEnd = r + 0.165;
  // Sketch in (x_2d = +X, y_2d = -Z) CCW, then rotateX(-Math.PI / 2) -> bottom at y = 0!
  const shape = new THREE.Shape();
  const arcSegs = 28;
  const startAngle = Math.asin(Math.min(0.8, hw / r));
  // Start on right handle neck (-Z_3d -> +Y_2d? Let's place handle along +Z_3d -> y_2d = -Z_3d = negative!)
  // Putting handle at +Z_3d (front/operator side): y_2d = -handleEnd .. -r
  for (let i = 0; i <= arcSegs; i++) {
    // Sweep from angle (-Math.PI/2 + startAngle) CCW around to (-Math.PI/2 - startAngle + 2*PI)
    const a = -Math.PI / 2 + startAngle + (i / arcSegs) * (Math.PI * 2 - startAngle * 2);
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  // Left handle side down to tip at y_2d = -handleEnd (+Z_3d = +handleEnd)
  shape.lineTo(-hw, -handleEnd + 0.022);
  shape.quadraticCurveTo(-hw, -handleEnd, 0, -handleEnd);
  shape.quadraticCurveTo(hw, -handleEnd, hw, -handleEnd + 0.022);
  shape.closePath();

  // True CW aperture hole through peel handle (`shape.holes`)
  const holeR = 0.011;
  const holeCy = -handleEnd + 0.028;
  const holePath = new THREE.Path();
  const holeSegs = 16;
  for (let i = 0; i <= holeSegs; i++) {
    // CW winding in 2D
    const a = -(i / holeSegs) * Math.PI * 2;
    const hx = Math.cos(a) * holeR;
    const hy = holeCy + Math.sin(a) * holeR;
    if (i === 0) holePath.moveTo(hx, hy);
    else holePath.lineTo(hx, hy);
  }
  shape.holes.push(holePath);

  const bevel = 0.0022;
  const coreDepth = Math.max(0.004, thicknessM - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  // Shift up by bevel so bottom face sits at y = 0.000m
  geo.translate(0, bevel, 0);

  // Subtle tapered launch bevel on leading front edge (-Z_3d)
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    if (z < -r * 0.62 && y > 0.002) {
      const t = Math.min(1, (-z - r * 0.62) / (r * 0.38));
      pos.setY(i, y * (1 - t * 0.58));
    }
  }
  geo.computeVertexNormals();
  disposables.push(geo);
  return geo;
}

/**
 * Builds a single pizza dough wedge + puffed outer cornicione rim (`det = +1`).
 * Angles `a0..a1` are in the XZ plane (`x = cos(a)*r, z = sin(a)*r`).
 */
function buildPizzaSliceCrustGeo(
  a0: number,
  a1: number,
  outerRadiusM: number,
  rimWidthM: number,
  bake01: number,
  seed: number,
  sliceIdx: number,
): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];
  const gapRad = 0.012; // subtle cut kerf between slices
  const s0 = a0 + gapRad;
  const s1 = a1 - gapRad;
  const innerTipR = 0.006;
  const flatR = outerRadiusM - rimWidthM * 0.45;

  // Sketch in 2D `(x_2d = +X, y_2d = -Z)`: for 3D `(cos(a)*r, 0, sin(a)*r)`, `y_2d = -sin(a)*r`.
  // Note: as `a` decreases from `s1` down to `s0`, `(cos(a), -sin(a))` winds CCW!
  const shape = new THREE.Shape();
  shape.moveTo(Math.cos((s0 + s1) * 0.5) * innerTipR, -Math.sin((s0 + s1) * 0.5) * innerTipR);
  const segs = 10;
  for (let i = 0; i <= segs; i++) {
    const a = s1 - (i / segs) * (s1 - s0);
    shape.lineTo(Math.cos(a) * flatR, -Math.sin(a) * flatR);
  }
  shape.closePath();

  const deckThick = 0.0055 + bake01 * 0.0018;
  const wedgeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: deckThick,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0012,
    bevelSegments: 1,
  });
  wedgeGeo.rotateX(-Math.PI / 2);
  wedgeGeo.translate(0, 0.0012, 0);
  geos.push(wedgeGeo);

  // Puffed outer cornicione crust arc along `s0..s1` via TubeGeometry
  const puffScale = 0.72 + bake01 * 0.42;
  const rimTubeR = rimWidthM * 0.52 * puffScale;
  const rimCenterR = outerRadiusM - rimWidthM * 0.5;
  const arcPts: THREE.Vector3[] = [];
  const arcSteps = 10;
  for (let i = 0; i <= arcSteps; i++) {
    const t = i / arcSteps;
    const a = s0 + t * (s1 - s0);
    const blister = (hash01(sliceIdx * 31 + i, seed) - 0.5) * 0.0024 * (0.4 + bake01);
    const rr = rimCenterR + blister;
    arcPts.push(new THREE.Vector3(Math.cos(a) * rr, rimTubeR * 0.86, Math.sin(a) * rr));
  }
  const curve = new THREE.CatmullRomCurve3(arcPts);
  const rimGeo = new THREE.TubeGeometry(curve, 12, rimTubeR, 10, false);
  // Slightly flatten bottom of cornicione so it sits flush on peel
  const rPos = rimGeo.getAttribute('position');
  for (let i = 0; i < rPos.count; i++) {
    const y = rPos.getY(i);
    if (y < 0.0005) rPos.setY(i, 0.0005);
  }
  rimGeo.computeVertexNormals();
  geos.push(rimGeo);

  // Rounded end-caps on the sliced cornicione ends so interior crumb looks clean when pulled
  for (const endPt of [arcPts[0], arcPts[arcPts.length - 1]]) {
    const cap = new THREE.SphereGeometry(rimTubeR * 0.94, 8, 6);
    cap.scale(1, 0.82, 1);
    cap.translate(endPt.x, Math.max(rimTubeR * 0.82, endPt.y), endPt.z);
    geos.push(cap);
  }

  return geos;
}

/** Builds a thin cylindrical wedge sector for tomato sauce or 1-tomato highlight (`det = +1`). */
function buildSauceSectorGeo(
  a0: number,
  a1: number,
  maxRadiusM: number,
  thicknessM: number,
  yBaseM: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const innerR = 0.007;
  const mid = (a0 + a1) * 0.5;
  shape.moveTo(Math.cos(mid) * innerR, -Math.sin(mid) * innerR);
  const segs = Math.max(8, Math.ceil(((a1 - a0) / (Math.PI * 2)) * 40));
  for (let i = 0; i <= segs; i++) {
    const a = a1 - (i / segs) * (a1 - a0);
    shape.lineTo(Math.cos(a) * maxRadiusM, -Math.sin(a) * maxRadiusM);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessM,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.001,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBaseM, 0);
  return geo;
}

/** Builds a cultivar-accurate 3D tomato (plum San Marzano/Roma, ribbed Beefsteak, or spherical Cherry). */
function buildCultivarTomatoGeo(
  spec: TomatoCultivarSpec,
  scale = 1.0,
): { body: THREE.BufferGeometry; calyx: THREE.BufferGeometry } {
  // Base radius from mass: V = 4/3 π r^3 * aspectY => r = cbrt(massG / (1.02 * 4/3 * π * aspectY)) in cm -> m
  const volM3 = (spec.singleTomatoMassG / 1000) / 980;
  const rBase = Math.cbrt((3 * volM3) / (4 * Math.PI * spec.shapeAspectY)) * scale;

  const body = new THREE.SphereGeometry(rBase, 20, 14);
  const pos = body.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const rib =
      spec.ribbedCount >= 4
        ? 1 + Math.cos(ang * spec.ribbedCount) * 0.085
        : spec.shapeAspectY > 1.2
          ? 1 - Math.max(0, -y / rBase) * 0.16 // plum taper toward blossom tip
          : 1;
    // Slight stem dimple at top
    const topDimple = y > rBase * 0.65 ? -0.14 * rBase * ((y - rBase * 0.65) / (rBase * 0.35)) : 0;
    pos.setXYZ(i, x * rib, y * spec.shapeAspectY + topDimple, z * rib);
  }
  body.translate(0, rBase * spec.shapeAspectY, 0);
  body.computeVertexNormals();

  // 5-pointed green sepal calyx + stem pedicel
  const calyxParts: THREE.BufferGeometry[] = [];
  const topY = rBase * spec.shapeAspectY * 1.92;
  const stem = new THREE.CylinderGeometry(rBase * 0.07, rBase * 0.1, rBase * 0.42, 7);
  stem.rotateZ(0.16);
  stem.translate(0, topY + rBase * 0.16, 0);
  calyxParts.push(stem);

  for (let s = 0; s < 5; s++) {
    const sa = (s / 5) * Math.PI * 2;
    const sepal = createBasilLeafGeo(rBase * 0.56, rBase * 0.18);
    sepal.rotateX(0.28);
    sepal.rotateY(sa);
    sepal.translate(Math.cos(sa) * rBase * 0.08, topY - rBase * 0.02, Math.sin(sa) * rBase * 0.08);
    calyxParts.push(sepal);
  }
  const normalized = calyxParts.map((g) => (g.index ? g.toNonIndexed() : g));
  const calyx = mergeGeometries(normalized, false) ?? stem;
  calyx.computeVertexNormals();

  return { body, calyx };
}

/** Cup-and-char pepperoni medallion (`LatheGeometry` that curls upward as `bake01` increases). */
function buildCupPepperoniGeo(radiusM: number, bake01: number): THREE.BufferGeometry {
  const cupHeight = 0.0014 + bake01 * 0.0042;
  const pts = [
    new THREE.Vector2(0.0004, 0),
    new THREE.Vector2(radiusM * 0.55, cupHeight * 0.22),
    new THREE.Vector2(radiusM * 0.88, cupHeight * 0.68),
    new THREE.Vector2(radiusM, cupHeight),
    new THREE.Vector2(radiusM * 0.94, cupHeight + 0.0012),
    new THREE.Vector2(radiusM * 0.52, cupHeight * 0.22 + 0.0015),
    new THREE.Vector2(0.0004, 0.0015),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.computeVertexNormals();
  return geo;
}

export interface BuildPizzaAssetOptions {
  mode: 'full_pizza_studio' | 'cow_cheese_vat_only' | 'tomato_sauce_mill_only';
}

function resolveInitialStateFromRecipe(
  recipe: ProceduralRecipe,
  mode: BuildPizzaAssetOptions['mode'],
): PizzaInteractiveSimState {
  const gp = recipe.geometryParams ?? {};
  if (mode === 'cow_cheese_vat_only') {
    const breedIdx = Math.round(Number(gp.cowBreed ?? 0));
    const breeds: CowBreedId[] = ['holstein', 'jersey', 'highland', 'hereford'];
    return createInitialPizzaSimState({
      stage: 'cow_to_cheese',
      cowBreedId: breeds[breedIdx] ?? 'holstein',
      mozzarellaStyle: Number(gp.mozzarellaStyle ?? 0) >= 0.5 ? 'low_moisture_aged' : 'fior_di_latte',
    });
  }
  if (mode === 'tomato_sauce_mill_only') {
    const tomIdx = Math.round(Number(gp.tomatoCultivar ?? 0));
    const cultivars: TomatoSauceCultivarId[] = [
      'san_marzano',
      'roma_paste',
      'heirloom_beefsteak',
      'sweet_cherry',
    ];
    return createInitialPizzaSimState({
      stage: 'tomato_to_sauce',
      tomatoCultivarId: cultivars[tomIdx] ?? 'san_marzano',
    });
  }

  const stageIdx = Math.round(Number(gp.processStage ?? 4));
  const stageMap: PizzaProcessStageId[] = [
    'cow_to_cheese',
    'tomato_to_sauce',
    'dough_stretch',
    'sauce_and_cheese',
    'baked_zaa',
    'full_farm_to_zaa',
  ];
  const tomIdx = Math.round(Number(gp.tomatoCultivar ?? 0));
  const cultivars: TomatoSauceCultivarId[] = [
    'san_marzano',
    'roma_paste',
    'heirloom_beefsteak',
    'sweet_cherry',
  ];
  const breedIdx = Math.round(Number(gp.cowBreed ?? 0));
  const breeds: CowBreedId[] = ['holstein', 'jersey', 'highland', 'hereford'];
  const styleIdx = Math.round(Number(gp.toppingStyle ?? 0));
  const styles: PizzaToppingStyleId[] = [
    'margherita_dop',
    'cup_char_pepperoni',
    'garden_harvest',
    'quattro_formaggi',
  ];
  const sizeVal = Math.round(Number(gp.pizzaDiameterIn ?? 12));
  const sizeInches: PizzaSizeInches = sizeVal <= 10 ? 10 : sizeVal >= 15 ? 16 : 12;
  const bakeProgress01 = Math.max(0, Math.min(1, Number(gp.bakeLevel ?? 0.78)));
  const showOneTomatoCoverage = Number(gp.showOneTomatoGauge ?? 0) >= 0.5;
  const initialPull = Number(gp.pullFirstSlice ?? 0) >= 0.5;

  return createInitialPizzaSimState({
    stage: stageMap[Math.max(0, Math.min(stageMap.length - 1, stageIdx))] ?? 'baked_zaa',
    tomatoCultivarId: cultivars[Math.max(0, Math.min(3, tomIdx))] ?? 'san_marzano',
    cowBreedId: breeds[Math.max(0, Math.min(3, breedIdx))] ?? 'holstein',
    toppingStyleId: styles[Math.max(0, Math.min(3, styleIdx))] ?? 'margherita_dop',
    sizeInches,
    bakeProgress01,
    showOneTomatoCoverage,
    pulledSliceIndex: initialPull ? 0 : -1,
    slicePull01: initialPull ? 1 : 0,
  });
}

/**
 * Builds the 3D Cow-Milk-to-Mozzarella Cheesemaking Station (`pizza_cow_cheese_vat` or pipeline sub-group),
 * grounded cleanly at `y = baseY`.
 */
function buildCowToCheeseStationGroup(
  state: PizzaInteractiveSimState,
  seed: number,
  baseY: number,
  offsetX: number,
  offsetZ: number,
  scaleFactor: number,
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'CowToMozzarellaCheeseStation';
  group.position.set(offsetX, baseY, offsetZ);

  const cowReport = computeCowToCheeseYield(
    state.cowBreedId,
    state.mozzarellaStyle,
    state.sizeInches,
  );
  const s = scaleFactor;

  const stainlessMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8dee6,
    metalness: 0.85,
    roughness: 0.24,
    clearcoat: 0.3,
  });
  const copperMat = new THREE.MeshPhysicalMaterial({
    color: 0xc86d3b,
    metalness: 0.82,
    roughness: 0.28,
    clearcoat: 0.4,
  });
  const breedCollarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cowReport.breed.patchHex),
    roughness: 0.55,
  });
  const wheyMat = new THREE.MeshPhysicalMaterial({
    color: 0xe7efc2,
    roughness: 0.16,
    transparent: true,
    opacity: isSoftwareGl ? 0.82 : 0.76,
    clearcoat: 0.85,
  });
  const mozzarellaTex = createMeltedMozzarellaTexture(
    seed,
    0.05,
    state.cowBreedId === 'jersey',
    disposables,
  );
  const curdCheeseMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: mozzarellaTex,
    roughness: 0.26,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
  });
  const woodPaddleMat = new THREE.MeshStandardMaterial({
    color: 0xb98552,
    roughness: 0.68,
  });
  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f1ea,
    roughness: 0.2,
    clearcoat: 0.7,
  });
  disposables.push(
    stainlessMat,
    copperMat,
    breedCollarMat,
    wheyMat,
    curdCheeseMat,
    woodPaddleMat,
    porcelainMat,
  );

  // 1. Stainless Dairy Farm Milk Can (left rear of station)
  const canGeos: THREE.BufferGeometry[] = [];
  const canProfile: Array<[number, number]> = [
    [0.001, 0],
    [0.052 * s, 0],
    [0.055 * s, 0.012 * s],
    [0.055 * s, 0.125 * s],
    [0.036 * s, 0.155 * s],
    [0.036 * s, 0.182 * s],
    [0.044 * s, 0.192 * s],
    [0.031 * s, 0.192 * s],
    [0.031 * s, 0.155 * s],
    [0.001, 0.145 * s],
  ];
  const canLathe = new THREE.LatheGeometry(
    canProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    22,
  );
  canLathe.translate(-0.095 * s, 0, -0.045 * s);
  canGeos.push(canLathe);

  // Side carry handles on milk can + whey drain spigot on copper kettle
  for (const side of [-1, 1]) {
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3((-0.095 + side * 0.05) * s, 0.13 * s, -0.045 * s),
      new THREE.Vector3((-0.095 + side * 0.068) * s, 0.148 * s, -0.045 * s),
      new THREE.Vector3((-0.095 + side * 0.042) * s, 0.162 * s, -0.045 * s),
    ]);
    canGeos.push(new THREE.TubeGeometry(hCurve, 8, 0.0038 * s, 6, false));
  }
  const spigot = new THREE.CylinderGeometry(0.005 * s, 0.004 * s, 0.024 * s, 10);
  spigot.rotateX(Math.PI / 2);
  spigot.translate(0.01 * s, 0.032 * s, 0.094 * s);
  canGeos.push(spigot);

  const milkCanMesh = new THREE.Mesh(mergeParts(canGeos, disposables), stainlessMat);
  milkCanMesh.castShadow = true;
  milkCanMesh.receiveShadow = true;
  tagInteractivePart(milkCanMesh, {
    partId: 'dairy_cow_milk_can',
    label: `${cowReport.breed.label} Raw Milk Can (${cowReport.milkLitersForOnePizza} L / Pizza)`,
    teachingSummary: `${cowReport.cowToCheeseHeadline}. Higher butterfat (${cowReport.breed.butterfatPct}%) & casein micelles yield ${cowReport.cheeseGramsPerLiterMilk}g mozzarella per liter.`,
    interactionHint: 'Select Cow Breed in the HUD to compare Holstein (32 L/day) vs rich Jersey (5.2% butterfat) cheese yields.',
  });
  group.add(milkCanMesh);

  // Cow breed identification collar band on milk can neck
  const collarGeo = new THREE.CylinderGeometry(0.0385 * s, 0.0385 * s, 0.016 * s, 20);
  collarGeo.translate(-0.095 * s, 0.168 * s, -0.045 * s);
  disposables.push(collarGeo);
  const collarMesh = new THREE.Mesh(collarGeo, breedCollarMat);
  group.add(collarMesh);

  // 2. Hammered Copper Cheesemaker's Curd & Pasta-Filata Kettle (center of station)
  const vatProfile: Array<[number, number]> = [
    [0.001, 0],
    [0.072 * s, 0],
    [0.088 * s, 0.028 * s],
    [0.092 * s, 0.096 * s],
    [0.098 * s, 0.104 * s],
    [0.084 * s, 0.104 * s],
    [0.080 * s, 0.014 * s],
    [0.001, 0.014 * s],
  ];
  const vatGeo = new THREE.LatheGeometry(
    vatProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    26,
  );
  vatGeo.translate(0.01 * s, 0, 0.005 * s);
  disposables.push(vatGeo);
  const vatMesh = new THREE.Mesh(vatGeo, copperMat);
  vatMesh.castShadow = true;
  vatMesh.receiveShadow = true;
  tagInteractivePart(vatMesh, {
    partId: 'copper_rennet_curd_kettle',
    label: 'Copper Coagulation & 82°C Pasta-Filata Kettle',
    teachingSummary: `Chymosin rennet (${cowReport.rennetMlForOnePizza} mL) cleaves kappa-casein at 36°C, separating solid curd from ${cowReport.wheyByproductLitersPerPizza} L of sweet liquid whey per pizza.`,
  });
  group.add(vatMesh);

  // Translucent sweet yellow-green whey bath inside copper kettle
  const wheyGeo = new THREE.CylinderGeometry(0.082 * s, 0.075 * s, 0.068 * s, 22);
  wheyGeo.translate(0.01 * s, 0.052 * s, 0.005 * s);
  disposables.push(wheyGeo);
  const wheyMesh = new THREE.Mesh(wheyGeo, wheyMat);
  group.add(wheyMesh);

  // 3. Wooden Pasta-Filata Stretching Paddle + Porcelain Mozzarella Dish
  const woodGeos: THREE.BufferGeometry[] = [];
  const paddleShaft = new THREE.CylinderGeometry(0.006 * s, 0.007 * s, 0.23 * s, 10);
  paddleShaft.rotateZ(-0.38);
  paddleShaft.translate(0.045 * s, 0.165 * s, 0.005 * s);
  woodGeos.push(paddleShaft);
  const paddleBlade = new THREE.BoxGeometry(0.036 * s, 0.055 * s, 0.007 * s);
  paddleBlade.rotateZ(-0.38);
  paddleBlade.translate(0.006 * s, 0.095 * s, 0.005 * s);
  woodGeos.push(paddleBlade);
  const woodMesh = new THREE.Mesh(mergeParts(woodGeos, disposables), woodPaddleMat);
  woodMesh.castShadow = true;
  group.add(woodMesh);

  const dishProfile: Array<[number, number]> = [
    [0.001, 0],
    [0.052 * s, 0],
    [0.066 * s, 0.018 * s],
    [0.058 * s, 0.018 * s],
    [0.046 * s, 0.006 * s],
    [0.001, 0.006 * s],
  ];
  const dishGeo = new THREE.LatheGeometry(
    dishProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    22,
  );
  dishGeo.translate(0.118 * s, 0, 0.068 * s);
  disposables.push(dishGeo);
  const dishMesh = new THREE.Mesh(dishGeo, porcelainMat);
  dishMesh.receiveShadow = true;
  group.add(dishMesh);

  // 4. Floating Rennet Curds + Stretched Pasta-Filata Ribbon + Finished Fior di Latte Balls (1 merged draw call!)
  const cheeseGeos: THREE.BufferGeometry[] = [];
  // Floating curd cubes inside kettle
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const rad = (0.022 + (i % 2) * 0.024) * s;
    const cube = new THREE.BoxGeometry(0.018 * s, 0.014 * s, 0.018 * s);
    cube.rotateY(a * 0.7);
    cube.translate(
      (0.01 + Math.cos(a) * rad / s) * s,
      0.087 * s,
      (0.005 + Math.sin(a) * rad / s) * s,
    );
    cheeseGeos.push(cube);
  }
  // Glossy stretched mozzarella ribbon draping over the wooden paddle!
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.018 * s, 0.085 * s, 0.002 * s),
    new THREE.Vector3(0.008 * s, 0.145 * s, 0.008 * s),
    new THREE.Vector3(0.036 * s, 0.132 * s, 0.014 * s),
    new THREE.Vector3(0.032 * s, 0.084 * s, -0.006 * s),
  ]);
  cheeseGeos.push(new THREE.TubeGeometry(ribbonCurve, 18, 0.011 * s, 10, false));

  // Finished plump fior di latte balls resting in porcelain dish
  const ballOffsets: Array<[number, number, number, number]> = [
    [0.105, 0.026, 0.058, 0.024],
    [0.136, 0.023, 0.076, 0.021],
    [0.114, 0.021, 0.092, 0.018],
  ];
  for (const [bx, by, bz, br] of ballOffsets) {
    const ball = new THREE.SphereGeometry(br * s, 14, 10);
    ball.scale(1.08, 0.84, 1.04);
    ball.translate(bx * s, by * s, bz * s);
    cheeseGeos.push(ball);
  }

  const cheeseMesh = new THREE.Mesh(mergeParts(cheeseGeos, disposables), curdCheeseMat);
  cheeseMesh.castShadow = true;
  tagInteractivePart(cheeseMesh, {
    partId: 'pasta_filata_mozzarella_curd',
    label: `${cowReport.mozzarellaStyleLabel} (${cowReport.pizzaSize.mozzarellaTargetG}g Crown)`,
    teachingSummary: `At pH 5.2 in 82°C water, calcium-phosphate bridges realign into elastic protein fibers so the cheese stretches into long strands on hot zaa instead of turning grainy.`,
  });
  group.add(cheeseMesh);

  return group;
}

/**
 * Builds the 3D Vine-Tomato-to-Sauce Food Mill & Single-Tomato Yield Beaker Station
 * (`pizza_tomato_sauce_mill` or pipeline sub-group), grounded cleanly at `y = baseY`.
 */
function buildTomatoToSauceStationGroup(
  state: PizzaInteractiveSimState,
  seed: number,
  baseY: number,
  offsetX: number,
  offsetZ: number,
  scaleFactor: number,
  isSoftwareGl: boolean,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'TomatoToSauceYieldStation';
  group.position.set(offsetX, baseY, offsetZ);

  const tomReport = computeTomatoSauceYield(
    state.tomatoCultivarId,
    state.saucePrepId,
    state.sizeInches,
  );
  const s = scaleFactor;

  const stainlessMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbe2ea,
    metalness: 0.86,
    roughness: 0.22,
    clearcoat: 0.35,
  });
  const tomatoSkinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(tomReport.cultivar.skinColorHex),
    roughness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const calyxGreenMat = new THREE.MeshStandardMaterial({
    color: 0x2d6e28,
    roughness: 0.58,
  });
  const crossTex = createTomatoCrossSectionTexture(
    seed,
    tomReport.cultivar.skinColorHex,
    tomReport.cultivar.ribbedCount >= 4 ? 7 : 2,
    disposables,
  );
  const crossMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: crossTex,
    roughness: 0.32,
  });
  const sauceTex = createCrushedTomatoSauceTexture(
    seed,
    tomReport.cultivar.sauceColorHex,
    disposables,
  );
  const sauceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: sauceTex,
    roughness: 0.24,
    clearcoat: 0.7,
  });
  const beakerGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef6ff,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.88,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 1,
    ior: 1.48,
    depthWrite: false,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4a448,
    metalness: 0.82,
    roughness: 0.26,
  });
  disposables.push(
    stainlessMat,
    tomatoSkinMat,
    calyxGreenMat,
    crossMat,
    sauceMat,
    beakerGlassMat,
    brassMat,
  );

  // 1. Stainless Catch Bowl + Rotary Passaverdure Food Mill Hopper + Hand Crank
  const millGeos: THREE.BufferGeometry[] = [];
  // Catch bowl grounded at y = 0
  const bowlProfile: Array<[number, number]> = [
    [0.001, 0],
    [0.056 * s, 0],
    [0.076 * s, 0.055 * s],
    [0.072 * s, 0.055 * s],
    [0.052 * s, 0.006 * s],
    [0.001, 0.006 * s],
  ];
  const bowlGeo = new THREE.LatheGeometry(
    bowlProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    24,
  );
  millGeos.push(bowlGeo);

  // Conical food-mill hopper resting atop bowl
  const hopperProfile: Array<[number, number]> = [
    [0.044 * s, 0.048 * s],
    [0.084 * s, 0.112 * s],
    [0.088 * s, 0.116 * s],
    [0.079 * s, 0.116 * s],
    [0.040 * s, 0.052 * s],
  ];
  millGeos.push(
    new THREE.LatheGeometry(
      hopperProfile.map(([r, y]) => new THREE.Vector2(r, y)),
      24,
    ),
  );
  // Crossbar bridge + vertical spindle + crank arm
  const bridge = new THREE.BoxGeometry(0.172 * s, 0.006 * s, 0.014 * s);
  bridge.translate(0, 0.118 * s, 0);
  millGeos.push(bridge);

  const spindle = new THREE.CylinderGeometry(0.004 * s, 0.004 * s, 0.095 * s, 10);
  spindle.translate(0, 0.105 * s, 0);
  millGeos.push(spindle);

  const crankArm = new THREE.BoxGeometry(0.068 * s, 0.005 * s, 0.01 * s);
  crankArm.translate(0.032 * s, 0.152 * s, 0);
  millGeos.push(crankArm);

  const millMesh = new THREE.Mesh(mergeParts(millGeos, disposables), stainlessMat);
  millMesh.castShadow = true;
  millMesh.receiveShadow = true;
  tagInteractivePart(millMesh, {
    partId: 'passaverdure_tomato_food_mill',
    label: 'Rotary Passaverdure Tomato Mill (Skin & Seed Separator)',
    teachingSummary: `Milling 1 ${tomReport.cultivar.label} (${tomReport.cultivar.singleTomatoMassG}g) removes ${tomReport.skinSeedPomacePerTomatoG}g of tough skin & bitter seeds so the sauce stays silky without bitter tannins.`,
  });
  group.add(millMesh);

  // Brass crank knob + brass 1-pizza target gauge collar on graduated beaker
  const brassGeos: THREE.BufferGeometry[] = [];
  const knob = new THREE.CylinderGeometry(0.009 * s, 0.007 * s, 0.024 * s, 12);
  knob.translate(0.062 * s, 0.166 * s, 0);
  brassGeos.push(knob);

  // Brass target ring around the 1-Tomato Yield Beaker showing exact 1-Pizza Sauce Target height!
  const beakerX = 0.125 * s;
  const beakerZ = 0.045 * s;
  const beakerMaxMl = 160;
  const beakerInnerH = 0.105 * s;
  const targetRingY =
    (0.008 + Math.min(0.96, tomReport.pizzaSize.sauceTargetG / 1.04 / beakerMaxMl) * 0.098) * s;
  const targetRing = new THREE.TorusGeometry(0.0355 * s, 0.0018 * s, 8, 22);
  targetRing.rotateX(Math.PI / 2);
  targetRing.translate(beakerX, targetRingY, beakerZ);
  brassGeos.push(targetRing);

  const brassMesh = new THREE.Mesh(mergeParts(brassGeos, disposables), brassMat);
  group.add(brassMesh);

  // 2. Whole Reference Tomatoes + Vine Cluster of Selected Cultivar
  const tomBodyGeos: THREE.BufferGeometry[] = [];
  const tomCalyxGeos: THREE.BufferGeometry[] = [];
  const countToShow = tomReport.cultivar.id === 'sweet_cherry' ? 5 : 2;
  for (let i = 0; i < countToShow; i++) {
    const a = -2.35 + i * 0.55;
    const dist = (tomReport.cultivar.id === 'heirloom_beefsteak' ? 0.132 : 0.115) * s;
    const { body, calyx } = buildCultivarTomatoGeo(tomReport.cultivar, s);
    body.translate(Math.cos(a) * dist, 0, Math.sin(a) * dist);
    calyx.translate(Math.cos(a) * dist, 0, Math.sin(a) * dist);
    tomBodyGeos.push(body);
    tomCalyxGeos.push(calyx);
  }
  // One tomato inside the food mill hopper being crushed
  const inMill = buildCultivarTomatoGeo(tomReport.cultivar, s * 0.85);
  inMill.body.translate(-0.018 * s, 0.068 * s, 0.012 * s);
  inMill.calyx.translate(-0.018 * s, 0.068 * s, 0.012 * s);
  tomBodyGeos.push(inMill.body);
  tomCalyxGeos.push(inMill.calyx);

  const tomBodiesMesh = new THREE.Mesh(mergeParts(tomBodyGeos, disposables), tomatoSkinMat);
  tomBodiesMesh.castShadow = true;
  tagInteractivePart(tomBodiesMesh, {
    partId: 'sauce_cultivar_tomatoes',
    label: `${tomReport.cultivar.label} (${tomReport.cultivar.singleTomatoMassG}g each · ${tomReport.cultivar.brixDeg}° Brix)`,
    teachingSummary: `${tomReport.oneTomatoHeadline}. Needs ${tomReport.tomatoesNeededForOnePizza} tomatoes for a full ${tomReport.pizzaSize.inches}" pizza (${tomReport.pizzaSize.sauceTargetG}g sauce).`,
    interactionHint: 'Switch Tomato Sauce Option in the HUD to compare San Marzano, Roma, Beefsteak, and Sweet Cherry yields.',
  });
  group.add(tomBodiesMesh);

  const tomCalyxMesh = new THREE.Mesh(mergeParts(tomCalyxGeos, disposables), calyxGreenMat);
  group.add(tomCalyxMesh);

  // Halved Tomato Cross-Section showing pericarp flesh thickness vs seed gel chambers
  const halfR =
    (tomReport.cultivar.id === 'heirloom_beefsteak'
      ? 0.04
      : tomReport.cultivar.id === 'sweet_cherry'
        ? 0.016
        : 0.025) * s;
  const halfDome = new THREE.SphereGeometry(halfR, 18, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  halfDome.translate(-0.025 * s, halfR, 0.115 * s);
  disposables.push(halfDome);
  group.add(new THREE.Mesh(halfDome, tomatoSkinMat));

  const cutFace = new THREE.CircleGeometry(halfR, 20);
  cutFace.rotateX(-Math.PI / 2);
  cutFace.translate(-0.025 * s, halfR + 0.0005 * s, 0.115 * s);
  disposables.push(cutFace);
  const cutFaceMesh = new THREE.Mesh(cutFace, crossMat);
  tagInteractivePart(cutFaceMesh, {
    partId: 'tomato_pericarp_cross_section',
    label: `${tomReport.cultivar.shortLabel} Pericarp & Locular Chamber Cutaway`,
    teachingSummary: `Pectin rating: ${tomReport.cultivar.pectinRating}. ${tomReport.cultivar.culinaryNote}`,
  });
  group.add(cutFaceMesh);

  // 3. Graduated Glass "1-Tomato Sauce Yield" Beaker + Live Dynamic Sauce Fill Height!
  const sauceGeos: THREE.BufferGeometry[] = [];
  // Sauce pool inside mill catch bowl
  const millPool = new THREE.CylinderGeometry(0.064 * s, 0.052 * s, 0.026 * s, 20);
  millPool.translate(0, 0.021 * s, 0);
  sauceGeos.push(millPool);

  // Dynamic fill column inside the 1-Tomato Yield Beaker proportional to `saucePerSingleTomatoMl`!
  const fillFraction = Math.max(0.08, Math.min(0.98, tomReport.saucePerSingleTomatoMl / beakerMaxMl));
  const fillH = fillFraction * beakerInnerH;
  const beakerSauce = new THREE.CylinderGeometry(0.031 * s, 0.031 * s, fillH, 20);
  beakerSauce.translate(beakerX, 0.006 * s + fillH * 0.5, beakerZ);
  sauceGeos.push(beakerSauce);

  const sauceMesh = new THREE.Mesh(mergeParts(sauceGeos, disposables), sauceMat);
  tagInteractivePart(sauceMesh, {
    partId: 'single_tomato_yield_column',
    label: `1-Tomato Yield Beaker: ${tomReport.saucePerSingleTomatoG}g (${tomReport.saucePerSingleTomatoMl} mL)`,
    teachingSummary: `Liquid column shows exact sauce from 1 ${tomReport.cultivar.shortLabel}; brass collar marks the ${tomReport.pizzaSize.sauceTargetG}g target for 1 full ${tomReport.pizzaSize.inches}" pizza.`,
  });
  group.add(sauceMesh);

  // Outer graduated glass beaker shell (`renderOrder = 4, depthWrite = false`)
  const beakerProfile: Array<[number, number]> = [
    [0.001, 0],
    [0.035 * s, 0],
    [0.035 * s, 0.114 * s],
    [0.038 * s, 0.118 * s],
    [0.0325 * s, 0.118 * s],
    [0.0325 * s, 0.005 * s],
    [0.001, 0.005 * s],
  ];
  const beakerGeo = new THREE.LatheGeometry(
    beakerProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    22,
  );
  beakerGeo.translate(beakerX, 0, beakerZ);
  disposables.push(beakerGeo);
  const beakerMesh = new THREE.Mesh(beakerGeo, beakerGlassMat);
  beakerMesh.renderOrder = 4;
  group.add(beakerMesh);

  return group;
}

/**
 * Builds the 3D Fermented Dough Proofing Box & Tipo 00 Dough Ball sub-assembly.
 */
function buildDoughBallSubGroup(
  sizeInches: PizzaSizeInches,
  baseY: number,
  offsetX: number,
  offsetZ: number,
  scaleFactor: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Tipo00DoughFermentStation';
  group.position.set(offsetX, baseY, offsetZ);

  const formula = computeDoughFormula(sizeInches);
  const s = scaleFactor;

  const trayMat = new THREE.MeshStandardMaterial({
    color: 0xe6e2d8,
    roughness: 0.45,
  });
  const doughMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4ead2,
    roughness: 0.62,
    clearcoat: 0.12,
  });
  disposables.push(trayMat, doughMat);

  // Proofing tray with recessed floor (`shape.holes` rim + solid base)
  const trayGeos: THREE.BufferGeometry[] = [];
  const trayBase = new THREE.BoxGeometry(0.18 * s, 0.006 * s, 0.15 * s);
  trayBase.translate(0, 0.003 * s, 0);
  trayGeos.push(trayBase);

  const wallShape = new THREE.Shape();
  const hw = 0.09 * s;
  const hd = 0.075 * s;
  wallShape.moveTo(-hw, -hd);
  wallShape.lineTo(hw, -hd);
  wallShape.lineTo(hw, hd);
  wallShape.lineTo(-hw, hd);
  wallShape.closePath();

  const innerHole = new THREE.Path();
  const iw = hw - 0.008 * s;
  const id = hd - 0.008 * s;
  innerHole.moveTo(-iw, -id);
  innerHole.lineTo(-iw, id);
  innerHole.lineTo(iw, id);
  innerHole.lineTo(iw, -id);
  innerHole.closePath();
  wallShape.holes.push(innerHole);

  const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
    depth: 0.028 * s,
    bevelEnabled: false,
  });
  wallGeo.rotateX(-Math.PI / 2);
  wallGeo.translate(0, 0.006 * s, 0);
  trayGeos.push(wallGeo);

  const trayMesh = new THREE.Mesh(mergeParts(trayGeos, disposables), trayMat);
  trayMesh.castShadow = true;
  trayMesh.receiveShadow = true;
  group.add(trayMesh);

  // Plump 72h cold-fermented Tipo 00 dough ball
  const ballR = (0.048 + (sizeInches - 10) * 0.003) * s;
  const ballGeo = new THREE.SphereGeometry(ballR, 20, 14);
  ballGeo.scale(1.12, 0.68, 1.08);
  ballGeo.translate(0, 0.006 * s + ballR * 0.64, 0);
  disposables.push(ballGeo);
  const ballMesh = new THREE.Mesh(ballGeo, doughMat);
  ballMesh.castShadow = true;
  tagInteractivePart(ballMesh, {
    partId: 'tipo00_fermented_dough_ball',
    label: `72h Cold-Fermented Tipo 00 Dough Ball (${formula.doughBallG}g · ${formula.hydrationPct}% Hydration)`,
    teachingSummary: `${formula.tipo00FlourG}g Tipo 00 flour + ${formula.waterMl} mL water + ${formula.seaSaltG}g sea salt + ${formula.freshYeastG}g yeast. Slow 4°C enzymatic fermentation breaks starches into simple sugars for 450°C leopard blistering.`,
  });
  group.add(ballMesh);

  return group;
}

/**
 * Builds the 3D Artisan Pizza on its Wooden Peel (for `dough_stretch`, `sauce_and_cheese`,
 * `baked_zaa`, or `full_farm_to_zaa`), including 8 slice wedges, 1-tomato sauce coverage gauge,
 * and dynamic pulled hot slice with 3D stretched melted mozzarella strands!
 */
function buildPizzaOnPeelGroup(
  state: PizzaInteractiveSimState,
  seed: number,
  baseY: number,
  offsetX: number,
  offsetZ: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ArtisanPizzaOnPeel';
  group.position.set(offsetX, baseY, offsetZ);

  const sizeSpec = PIZZA_SIZE_SPECS[state.sizeInches] ?? PIZZA_SIZE_SPECS[12];
  const tomReport = computeTomatoSauceYield(
    state.tomatoCultivarId,
    state.saucePrepId,
    state.sizeInches,
  );
  const cowReport = computeCowToCheeseYield(
    state.cowBreedId,
    state.mozzarellaStyle,
    state.sizeInches,
  );
  const toppingSpec =
    PIZZA_TOPPING_STYLES[state.toppingStyleId] ?? PIZZA_TOPPING_STYLES.margherita_dop;

  const isBaked = state.stage === 'baked_zaa' || state.stage === 'full_farm_to_zaa';
  const hasSauceAndCheese = isBaked || state.stage === 'sauce_and_cheese';
  const effectiveBake01 = isBaked ? state.bakeProgress01 : 0.04;

  const pizzaRadiusM = sizeSpec.diameterM * 0.5;
  const peelRadiusM = pizzaRadiusM + 0.022;
  const peelThickM = 0.012;
  const pizzaBaseY = peelThickM;

  // 1. Hardwood Pizzaiolo Peel with true handle hanging-hole aperture
  const peelGeo = buildWoodenPizzaPeelGeo(peelRadiusM, peelThickM, disposables);
  const peelMat = new THREE.MeshStandardMaterial({
    color: 0xa67344,
    roughness: 0.64,
    metalness: 0.02,
  });
  disposables.push(peelMat);
  const peelMesh = new THREE.Mesh(peelGeo, peelMat);
  peelMesh.castShadow = true;
  peelMesh.receiveShadow = true;
  tagInteractivePart(peelMesh, {
    partId: 'artisan_wooden_pizza_peel',
    label: 'Tapered Hardwood Launch & Serving Peel',
    teachingSummary:
      'Dusted lightly with semolina so hydrated dough glides smoothly onto a 450°C refractory stone with a brisk wrist jiggle.',
  });
  group.add(peelMesh);

  // Materials for crust, sauce, mozzarella, and toppings
  const crustTex = createLeopardCrustTexture(seed, effectiveBake01, disposables);
  const crustMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: crustTex,
    roughness: 0.78 - effectiveBake01 * 0.14,
  });

  const sauceTex = createCrushedTomatoSauceTexture(
    seed,
    tomReport.cultivar.sauceColorHex,
    disposables,
  );
  const sauceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: sauceTex,
    roughness: isBaked ? 0.34 : 0.22,
    clearcoat: isBaked ? 0.45 : 0.72,
  });

  const mozzTex = createMeltedMozzarellaTexture(
    seed,
    effectiveBake01,
    state.cowBreedId === 'jersey',
    disposables,
  );
  const mozzMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: mozzTex,
    roughness: isBaked ? 0.24 : 0.32,
    clearcoat: isBaked ? 0.68 : 0.45,
    clearcoatRoughness: 0.18,
  });

  const pepMat = new THREE.MeshPhysicalMaterial({
    color: effectiveBake01 > 0.55 ? 0x9b1f18 : 0xb82b22,
    roughness: 0.32,
    clearcoat: 0.6,
  });
  const mushroomMat = new THREE.MeshStandardMaterial({
    color: 0x8b6f56,
    roughness: 0.72,
  });
  const oliveMat = new THREE.MeshPhysicalMaterial({
    color: 0x221e24,
    roughness: 0.25,
    clearcoat: 0.6,
  });
  const basilMat = new THREE.MeshStandardMaterial({
    color: effectiveBake01 > 0.7 ? 0x255e22 : 0x2f7d2a,
    roughness: 0.45,
  });
  disposables.push(crustMat, sauceMat, mozzMat, pepMat, mushroomMat, oliveMat, basilMat);

  const sliceCount = sizeSpec.sliceCount;
  const sauceMaxR = pizzaRadiusM - sizeSpec.crustRimWidthM * 0.88;
  const deckTopY = pizzaBaseY + 0.0068 + effectiveBake01 * 0.0018;

  const mainCrustGeos: THREE.BufferGeometry[] = [];
  const mainSauceGeos: THREE.BufferGeometry[] = [];
  const mainMozzGeos: THREE.BufferGeometry[] = [];
  const mainPepGeos: THREE.BufferGeometry[] = [];
  const mainMushGeos: THREE.BufferGeometry[] = [];
  const mainOliveGeos: THREE.BufferGeometry[] = [];
  const mainBasilGeos: THREE.BufferGeometry[] = [];

  const pulledCrustGeos: THREE.BufferGeometry[] = [];
  const pulledSauceGeos: THREE.BufferGeometry[] = [];
  const pulledMozzGeos: THREE.BufferGeometry[] = [];
  const pulledPepGeos: THREE.BufferGeometry[] = [];
  const pulledBasilGeos: THREE.BufferGeometry[] = [];

  for (let i = 0; i < sliceCount; i++) {
    if (isBaked && state.eatenSlices[i]) continue;

    const a0 = (i / sliceCount) * Math.PI * 2;
    const a1 = ((i + 1) / sliceCount) * Math.PI * 2;
    const midA = (a0 + a1) * 0.5;
    const isPulled = isBaked && state.pulledSliceIndex === i && state.slicePull01 > 0.01;

    const pullDist = isPulled ? 0.056 * state.slicePull01 : 0;
    const pullLiftY = isPulled ? 0.024 * state.slicePull01 : 0;
    const dx = Math.cos(midA) * pullDist;
    const dz = Math.sin(midA) * pullDist;

    // Slice crust + cornicione
    const sliceCrust = buildPizzaSliceCrustGeo(
      isPulled || isBaked ? a0 : a0 - 0.012,
      isPulled || isBaked ? a1 : a1 + 0.012,
      pizzaRadiusM,
      sizeSpec.crustRimWidthM,
      effectiveBake01,
      seed,
      i,
    );
    for (const g of sliceCrust) {
      g.translate(dx, pizzaBaseY + pullLiftY, dz);
      (isPulled ? pulledCrustGeos : mainCrustGeos).push(g);
    }

    if (!hasSauceAndCheese) continue;

    // Tomato sauce bed (if style uses tomato sauce)
    if (toppingSpec.hasTomatoSauce) {
      const sGeo = buildSauceSectorGeo(
        a0 + 0.016,
        a1 - 0.016,
        sauceMaxR,
        0.0022,
        deckTopY + pullLiftY,
      );
      sGeo.translate(dx, 0, dz);
      (isPulled ? pulledSauceGeos : mainSauceGeos).push(sGeo);
    }

    // Melted fior di latte / low-moisture mozzarella islands on this slice
    const cheeseSpots = state.toppingStyleId === 'quattro_formaggi' ? 4 : 3;
    for (let c = 0; c < cheeseSpots; c++) {
      const fracR = 0.28 + c * 0.22 + (hash01(i * 19 + c, seed) - 0.5) * 0.06;
      const rr = sauceMaxR * Math.min(0.9, fracR);
      const aa = midA + (hash01(i * 23 + c, seed) - 0.5) * ((a1 - a0) * 0.52);
      const blobR = (0.019 + hash01(i * 29 + c, seed) * 0.011) * (pizzaRadiusM / 0.1525);
      const blob = new THREE.SphereGeometry(blobR, 12, 8);
      // Unbaked fior di latte sits plump; baked mozzarella melts into wide blistered pools
      const meltY = isBaked ? 0.14 + (1 - effectiveBake01) * 0.16 : 0.42;
      const meltXZ = isBaked ? 1.24 + effectiveBake01 * 0.18 : 0.88;
      blob.scale(meltXZ, meltY, meltXZ * 0.94);
      blob.rotateY(aa);
      blob.translate(
        Math.cos(aa) * rr + dx,
        deckTopY + 0.0024 + pullLiftY,
        Math.sin(aa) * rr + dz,
      );
      (isPulled ? pulledMozzGeos : mainMozzGeos).push(blob);
    }

    // Stretchy melted pasta-filata mozzarella strands bridging the pulled hot slice back to the pie!
    if (isPulled) {
      for (let st = 0; st < 5; st++) {
        const edgeSide = st % 2 === 0 ? a0 + 0.04 : a1 - 0.04;
        const rBridge = sauceMaxR * (0.24 + st * 0.14);
        const pPie = new THREE.Vector3(
          Math.cos(edgeSide) * rBridge,
          deckTopY + 0.003,
          Math.sin(edgeSide) * rBridge,
        );
        const pSlice = new THREE.Vector3(
          Math.cos(edgeSide) * rBridge + dx,
          deckTopY + 0.003 + pullLiftY,
          Math.sin(edgeSide) * rBridge + dz,
        );
        const pMid = pPie.clone().lerp(pSlice, 0.5);
        pMid.y -= 0.0055; // gravity catenary sag
        const strandCurve = new THREE.CatmullRomCurve3([pPie, pMid, pSlice]);
        pulledMozzGeos.push(new THREE.TubeGeometry(strandCurve, 10, 0.0018, 6, false));
      }
    }

    // Toppings by style
    if (state.toppingStyleId === 'cup_char_pepperoni') {
      for (let p = 0; p < 3; p++) {
        const rr = sauceMaxR * (0.32 + p * 0.24);
        const aa = midA + (p === 1 ? 0.13 : -0.11);
        const pep = buildCupPepperoniGeo(0.0175 * (pizzaRadiusM / 0.1525), effectiveBake01);
        pep.translate(
          Math.cos(aa) * rr + dx,
          deckTopY + 0.0042 + pullLiftY,
          Math.sin(aa) * rr + dz,
        );
        (isPulled ? pulledPepGeos : mainPepGeos).push(pep);
      }
    } else if (state.toppingStyleId === 'garden_harvest') {
      // Mushroom T-slice + black olive ring + basil
      const mr = sauceMaxR * 0.56;
      const cap = new THREE.BoxGeometry(0.024, 0.0025, 0.013);
      cap.rotateY(midA + 0.4);
      cap.translate(
        Math.cos(midA + 0.1) * mr + dx,
        deckTopY + 0.0048 + pullLiftY,
        Math.sin(midA + 0.1) * mr + dz,
      );
      mainMushGeos.push(cap);

      const or = sauceMaxR * 0.74;
      const olive = new THREE.TorusGeometry(0.0075, 0.0028, 7, 14);
      olive.rotateX(Math.PI / 2);
      olive.translate(
        Math.cos(midA - 0.14) * or + dx,
        deckTopY + 0.0048 + pullLiftY,
        Math.sin(midA - 0.14) * or + dz,
      );
      mainOliveGeos.push(olive);
    }

    // Fresh sweet basil leaf on Margherita / Garden / 4-Cheese
    if (state.toppingStyleId !== 'cup_char_pepperoni' || i % 2 === 0) {
      const br = sauceMaxR * (0.42 + (i % 2) * 0.24);
      const leaf = createBasilLeafGeo(0.032, 0.018);
      leaf.rotateY(-midA + hash01(i * 41, seed) * 1.4);
      leaf.translate(
        Math.cos(midA) * br + dx,
        deckTopY + 0.0048 + pullLiftY,
        Math.sin(midA) * br + dz,
      );
      (isPulled ? pulledBasilGeos : mainBasilGeos).push(leaf);
    }
  }

  if (mainCrustGeos.length > 0) {
    const crustMesh = new THREE.Mesh(mergeParts(mainCrustGeos, disposables), crustMat);
    crustMesh.castShadow = true;
    crustMesh.receiveShadow = true;
    tagInteractivePart(crustMesh, {
      partId: 'pizza_leopard_cornicione_crust',
      label: `${sizeSpec.label} Leopard-Spotted Cornicione Crust`,
      teachingSummary: `Stretched from a ${sizeSpec.doughBallG}g 65%-hydration Tipo 00 dough ball; 450°C oven spring puffs trapped CO₂ into an airy blistered rim.`,
    });
    group.add(crustMesh);
  }
  if (mainSauceGeos.length > 0) {
    const sMesh = new THREE.Mesh(mergeParts(mainSauceGeos, disposables), sauceMat);
    tagInteractivePart(sMesh, {
      partId: 'pizza_tomato_sauce_spiral',
      label: `${tomReport.cultivar.label} Sauce Spiral (${sizeSpec.sauceTargetG}g = ${tomReport.tomatoesNeededForOnePizza} Tomatoes)`,
      teachingSummary: tomReport.oneTomatoHeadline,
    });
    group.add(sMesh);
  }
  if (mainMozzGeos.length > 0) {
    const mMesh = new THREE.Mesh(mergeParts(mainMozzGeos, disposables), mozzMat);
    tagInteractivePart(mMesh, {
      partId: 'pizza_melted_mozzarella_crown',
      label: `${cowReport.mozzarellaStyleLabel} (${sizeSpec.mozzarellaTargetG}g from ${cowReport.milkLitersForOnePizza} L ${cowReport.breed.label} Milk)`,
      teachingSummary: cowReport.cowToCheeseHeadline,
    });
    group.add(mMesh);
  }
  if (mainPepGeos.length > 0) {
    const pMesh = new THREE.Mesh(mergeParts(mainPepGeos, disposables), pepMat);
    pMesh.castShadow = true;
    tagInteractivePart(pMesh, {
      partId: 'pizza_cup_char_pepperoni',
      label: 'Natural-Casing Cup-and-Char Pepperoni Medallions',
      teachingSummary:
        'Differential collagen shrinkage between the natural casing and center meat curls each slice into a crispy chalice at 450°C.',
    });
    group.add(pMesh);
  }
  if (mainMushGeos.length > 0) {
    group.add(new THREE.Mesh(mergeParts(mainMushGeos, disposables), mushroomMat));
  }
  if (mainOliveGeos.length > 0) {
    group.add(new THREE.Mesh(mergeParts(mainOliveGeos, disposables), oliveMat));
  }
  if (mainBasilGeos.length > 0) {
    group.add(new THREE.Mesh(mergeParts(mainBasilGeos, disposables), basilMat));
  }

  // Pulled hot slice meshes
  if (pulledCrustGeos.length > 0) {
    const pcMesh = new THREE.Mesh(mergeParts(pulledCrustGeos, disposables), crustMat);
    pcMesh.castShadow = true;
    tagInteractivePart(pcMesh, {
      partId: 'pizza_pulled_hot_slice',
      label: `Hot Pulled Slice #${state.pulledSliceIndex + 1} with Stretchy Pasta-Filata Cheese`,
      teachingSummary:
        'Click the slice or "Eat Pulled Slice" in the HUD to take a bite, or pull the next hot wedge!',
    });
    group.add(pcMesh);
  }
  if (pulledSauceGeos.length > 0) {
    group.add(new THREE.Mesh(mergeParts(pulledSauceGeos, disposables), sauceMat));
  }
  if (pulledMozzGeos.length > 0) {
    const pmMesh = new THREE.Mesh(mergeParts(pulledMozzGeos, disposables), mozzMat);
    pmMesh.castShadow = true;
    group.add(pmMesh);
  }
  if (pulledPepGeos.length > 0) {
    group.add(new THREE.Mesh(mergeParts(pulledPepGeos, disposables), pepMat));
  }
  if (pulledBasilGeos.length > 0) {
    group.add(new THREE.Mesh(mergeParts(pulledBasilGeos, disposables), basilMat));
  }

  // 2. "1-Tomato Sauce Coverage" 3D Visual Sector Gauge + Companion Single Tomato!
  if (state.showOneTomatoCoverage) {
    const arcRad = tomReport.oneTomatoCoverageArcRad;
    const isFullCircle = tomReport.pizzaFractionFromOneTomato >= 0.995;
    const gaugeMat = new THREE.MeshPhysicalMaterial({
      color: 0xb91c1c,
      emissive: 0x6b0f08,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      clearcoat: 0.75,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const rimArcMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.35,
      metalness: 0.45,
      roughness: 0.28,
    });
    const refTomMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(tomReport.cultivar.skinColorHex),
      roughness: 0.18,
      clearcoat: 0.85,
    });
    disposables.push(gaugeMat, rimArcMat, refTomMat);

    const gaugeSector = buildSauceSectorGeo(
      0.01,
      Math.max(0.08, arcRad - 0.01),
      sauceMaxR * 1.005,
      0.0022,
      deckTopY + 0.0072,
    );
    disposables.push(gaugeSector);
    const gaugeMesh = new THREE.Mesh(gaugeSector, gaugeMat);
    tagInteractivePart(gaugeMesh, {
      partId: 'one_tomato_coverage_gauge',
      label: `1-Tomato Coverage Arc: ${Math.round(tomReport.pizzaFractionFromOneTomato * 100)}% (${tomReport.slicesCoveredByOneTomato}/${sliceCount} Slices)`,
      teachingSummary: tomReport.oneTomatoHeadline,
    });
    group.add(gaugeMesh);

    // Golden outer boundary arc rail + radial start/end spokes marking exact angular extent of 1 single tomato
    const railGeos: THREE.BufferGeometry[] = [];
    const railPts: THREE.Vector3[] = [];
    const railSteps = 28;
    const railY = deckTopY + 0.0105;
    const railR = sauceMaxR + 0.003;
    for (let k = 0; k <= railSteps; k++) {
      const a = (k / railSteps) * arcRad;
      railPts.push(new THREE.Vector3(Math.cos(a) * railR, railY, Math.sin(a) * railR));
    }
    railGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 28, 0.0026, 8, false));
    if (!isFullCircle) {
      const centerPt = new THREE.Vector3(0, railY, 0);
      const startPt = new THREE.Vector3(railR, railY, 0);
      const endPt = new THREE.Vector3(Math.cos(arcRad) * railR, railY, Math.sin(arcRad) * railR);
      railGeos.push(
        new THREE.TubeGeometry(new THREE.LineCurve3(centerPt, startPt), 4, 0.0022, 8, false),
      );
      railGeos.push(
        new THREE.TubeGeometry(new THREE.LineCurve3(centerPt, endPt), 4, 0.0022, 8, false),
      );
    }
    const mergedRail = mergeParts(railGeos, disposables);
    group.add(new THREE.Mesh(mergedRail, rimArcMat));

    // Place 1 reference 3D tomato on the unobstructed front-left of the peel so scale comparison is immediate!
    const refTom = buildCultivarTomatoGeo(tomReport.cultivar, 1.0);
    const refX = -peelRadiusM - 0.055;
    const refZ = 0.07;
    refTom.body.translate(refX, 0, refZ);
    refTom.calyx.translate(refX, 0, refZ);
    disposables.push(refTom.body, refTom.calyx);
    const refTomMesh = new THREE.Mesh(refTom.body, refTomMat);
    refTomMesh.castShadow = true;
    tagInteractivePart(refTomMesh, {
      partId: 'one_reference_tomato',
      label: `1 Single ${tomReport.cultivar.label} (${tomReport.cultivar.singleTomatoMassG}g Raw → ${tomReport.saucePerSingleTomatoG}g Sauce)`,
      teachingSummary: tomReport.oneTomatoHeadline,
    });
    group.add(refTomMesh);
    group.add(new THREE.Mesh(refTom.calyx, basilMat));
  }

  return group;
}

/**
 * Universal Farm-to-Zaa Procedural 3D Builder (`food_artisan_pizza_v1`,
 * `pizza_cow_cheese_vat`, and `pizza_tomato_sauce_mill`).
 */
export function buildArtisanPizzaStudioAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
  options: BuildPizzaAssetOptions = { mode: 'full_pizza_studio' },
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = `${recipe.customAssetId ?? 'food_artisan_pizza_v1'}_Root`;

  const stageGroup = new THREE.Group();
  stageGroup.name = 'FarmToZaaDynamicScene';
  root.add(stageGroup);

  const staticDisposables: Array<{ dispose: () => void }> = [];
  let dynamicDisposables: Array<{ dispose: () => void }> = [];

  let simState = resolveInitialStateFromRecipe(recipe, options.mode);
  let macroScope: PizzaMacroScope =
    options.mode === 'full_pizza_studio' ? 'per_slice' : 'whole_pie';
  let macroFocusId: PizzaIngredientFocusId =
    options.mode === 'cow_cheese_vat_only'
      ? 'cheese'
      : options.mode === 'tomato_sauce_mill_only'
        ? 'single_tomato'
        : simState.stage === 'cow_to_cheese'
          ? 'cheese'
          : simState.stage === 'tomato_to_sauce'
            ? 'single_tomato'
            : simState.stage === 'dough_stretch'
              ? 'dough'
              : 'all';
  let lastEvent =
    options.mode === 'cow_cheese_vat_only'
      ? 'Cow-to-Mozzarella Kettle ready — select cow breed to compare milk-to-cheese yield.'
      : options.mode === 'tomato_sauce_mill_only'
        ? 'Tomato-to-Sauce Passaverdure Mill ready — compare how much sauce 1 single tomato makes.'
        : 'Farm-to-Zaa Studio ready — inspect cow-to-cheese, 1-tomato sauce coverage, or pull a hot slice!';

  const clearDynamicScene = () => {
    while (stageGroup.children.length > 0) {
      stageGroup.remove(stageGroup.children[0]);
    }
    for (const d of dynamicDisposables) {
      d.dispose();
    }
    dynamicDisposables = [];
  };

  const rebuildScene = () => {
    clearDynamicScene();
    const seed = recipe.seed ?? 7450;

    if (options.mode === 'cow_cheese_vat_only' || simState.stage === 'cow_to_cheese') {
      stageGroup.add(
        buildCowToCheeseStationGroup(
          simState,
          seed,
          0,
          0,
          0,
          1.18,
          isSoftwareGl,
          dynamicDisposables,
        ),
      );
    } else if (options.mode === 'tomato_sauce_mill_only' || simState.stage === 'tomato_to_sauce') {
      stageGroup.add(
        buildTomatoToSauceStationGroup(
          simState,
          seed,
          0,
          0,
          0,
          1.18,
          isSoftwareGl,
          dynamicDisposables,
        ),
      );
    } else if (simState.stage === 'dough_stretch') {
      stageGroup.add(buildDoughBallSubGroup(simState.sizeInches, 0, -0.24, -0.06, 1.0, dynamicDisposables));
      stageGroup.add(buildPizzaOnPeelGroup(simState, seed, 0, 0.07, 0, dynamicDisposables));
    } else if (simState.stage === 'sauce_and_cheese' || simState.stage === 'baked_zaa') {
      stageGroup.add(buildPizzaOnPeelGroup(simState, seed, 0, 0, 0, dynamicDisposables));
    } else {
      // Stage 6: `full_farm_to_zaa` — Complete Artisan Farm-to-Zaa Workbench!
      const boardW = 0.88;
      const boardD = 0.62;
      const boardH = 0.022;
      const boardGeo = new THREE.BoxGeometry(boardW, boardH, boardD);
      boardGeo.translate(0, boardH * 0.5, 0.02);
      const boardMat = new THREE.MeshStandardMaterial({
        color: 0x7c5536,
        roughness: 0.72,
      });
      dynamicDisposables.push(boardGeo, boardMat);
      const boardMesh = new THREE.Mesh(boardGeo, boardMat);
      boardMesh.receiveShadow = true;
      boardMesh.castShadow = true;
      tagInteractivePart(boardMesh, {
        partId: 'farm_to_zaa_pizzaiolo_bench',
        label: 'End-to-End Farm-to-Zaa Culinary Supply-Chain Bench',
        teachingSummary:
          'Left-front: Cow Milk → Rennet Curd → Stretched Mozzarella; Left-rear: Vine Tomato → Mill → 1-Tomato Yield Beaker; Center-rear: 72h Tipo 00 Dough Ball; Right: 450°C Baked Zaa on Peel.',
      });
      stageGroup.add(boardMesh);

      // 1. Cow -> Mozzarella Kettle (front-left)
      stageGroup.add(
        buildCowToCheeseStationGroup(
          simState,
          seed,
          boardH,
          -0.27,
          0.11,
          0.86,
          isSoftwareGl,
          dynamicDisposables,
        ),
      );
      // 2. Vine Tomato -> Sauce Mill & 1-Tomato Beaker (back-left)
      stageGroup.add(
        buildTomatoToSauceStationGroup(
          simState,
          seed,
          boardH,
          -0.26,
          -0.16,
          0.86,
          isSoftwareGl,
          dynamicDisposables,
        ),
      );
      // 3. 72h Fermented Tipo 00 Dough Ball (back-right)
      stageGroup.add(
        buildDoughBallSubGroup(
          simState.sizeInches,
          boardH,
          0.02,
          -0.19,
          0.82,
          dynamicDisposables,
        ),
      );
      // 4. Hot Leopard-Spotted Baked Zaa on Peel (center-right hero, clear of right HUD)
      stageGroup.add(
        buildPizzaOnPeelGroup(
          simState,
          seed,
          boardH,
          0.11,
          0.05,
          dynamicDisposables,
        ),
      );
    }

    stageGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        sanitizeGeometryNormals((obj as THREE.Mesh).geometry);
      }
    });

    root.userData.pizzaSupplyChain = {
      stage: simState.stage,
      tomatoYield: computeTomatoSauceYield(
        simState.tomatoCultivarId,
        simState.saucePrepId,
        simState.sizeInches,
      ),
      cowToCheese: computeCowToCheeseYield(
        simState.cowBreedId,
        simState.mozzarellaStyle,
        simState.sizeInches,
      ),
      macroBreakdown: computePizzaMacronutrientBreakdown(simState, macroScope, macroFocusId),
    };
  };

  rebuildScene();

  const buildSnapshot = (): PizzaProcessOverlaySnapshot => {
    const stageSpec =
      PIZZA_PROCESS_STAGES.find((s) => s.id === simState.stage) ?? PIZZA_PROCESS_STAGES[4];
    const sizeSpec = PIZZA_SIZE_SPECS[simState.sizeInches] ?? PIZZA_SIZE_SPECS[12];
    const toppingSpec =
      PIZZA_TOPPING_STYLES[simState.toppingStyleId] ?? PIZZA_TOPPING_STYLES.margherita_dop;
    const tom = computeTomatoSauceYield(
      simState.tomatoCultivarId,
      simState.saucePrepId,
      simState.sizeInches,
    );
    const cow = computeCowToCheeseYield(
      simState.cowBreedId,
      simState.mozzarellaStyle,
      simState.sizeInches,
    );
    const dough = computeDoughFormula(simState.sizeInches);
    const nut = computePizzaNutritionAndBake(simState);

    return {
      kind: 'pizza_process',
      itemName:
        options.mode === 'cow_cheese_vat_only'
          ? 'Cow-to-Mozzarella Cheese Kettle'
          : options.mode === 'tomato_sauce_mill_only'
            ? 'Tomato-to-Sauce Yield Mill'
            : `${sizeSpec.inches}" ${toppingSpec.label} Zaa`,
      stageId: simState.stage,
      stageStepNumber: stageSpec.stepNumber,
      stageTitle: stageSpec.title,
      stageTempLabel: stageSpec.tempLabel,
      stageSummary: stageSpec.summary,
      sizeInches: simState.sizeInches,
      sizeLabel: sizeSpec.label,
      toppingStyleId: simState.toppingStyleId,
      toppingStyleLabel: toppingSpec.shortLabel,
      hasTomatoSauce: toppingSpec.hasTomatoSauce,
      tomatoCultivarId: simState.tomatoCultivarId,
      tomatoCultivarLabel: tom.cultivar.shortLabel,
      singleTomatoRawG: tom.cultivar.singleTomatoMassG,
      saucePrepId: simState.saucePrepId,
      saucePrepLabel: tom.prep.shortLabel,
      saucePerSingleTomatoG: tom.saucePerSingleTomatoG,
      saucePerSingleTomatoMl: tom.saucePerSingleTomatoMl,
      saucePerSingleTomatoTbsp: tom.saucePerSingleTomatoTbsp,
      skinSeedPomacePerTomatoG: tom.skinSeedPomacePerTomatoG,
      pizzaPctFromOneTomato: Math.round(tom.pizzaFractionFromOneTomato * 100),
      slicesCoveredByOneTomato: tom.slicesCoveredByOneTomato,
      tomatoesNeededForOnePizza: tom.tomatoesNeededForOnePizza,
      sauceTargetG: sizeSpec.sauceTargetG,
      oneTomatoHeadline: tom.oneTomatoHeadline,
      showOneTomatoCoverage: simState.showOneTomatoCoverage,
      cowBreedId: simState.cowBreedId,
      cowBreedLabel: cow.breed.label,
      cowButterfatPct: cow.breed.butterfatPct,
      cowDailyYieldLiters: cow.breed.dailyYieldLiters,
      mozzarellaStyle: simState.mozzarellaStyle,
      mozzarellaStyleLabel:
        simState.mozzarellaStyle === 'low_moisture_aged' ? 'Low-Moisture NY' : 'Fresh Fior di Latte',
      mozzarellaTargetG: sizeSpec.mozzarellaTargetG,
      cheeseGramsPerLiterMilk: cow.cheeseGramsPerLiterMilk,
      milkLitersForOnePizza: cow.milkLitersForOnePizza,
      wheyByproductLitersPerPizza: cow.wheyByproductLitersPerPizza,
      pizzasPerCowPerDay: cow.pizzasPerCowPerDay,
      cowToCheeseHeadline: cow.cowToCheeseHeadline,
      doughBallG: dough.doughBallG,
      tipo00FlourG: dough.tipo00FlourG,
      hydrationPct: dough.hydrationPct,
      fermentHours: dough.fermentHours,
      bakeProgress01: simState.bakeProgress01,
      bakeStageLabel: nut.bakeStageLabel,
      deckTempC: nut.deckTempC,
      sliceCount: nut.sliceCount,
      slicesRemaining: nut.slicesRemaining,
      pulledSliceIndex: simState.pulledSliceIndex,
      eatenSlices: [...simState.eatenSlices],
      kcalPerSlice: nut.kcalPerSlice,
      remainingKcal: nut.remainingKcal,
      totalPieKcal: nut.totalPieKcal,
      proteinG: nut.proteinG,
      carbsG: nut.carbsG,
      fatG: nut.fatG,
      sodiumMg: nut.sodiumMg,
      sodiumPerSliceMg: nut.sodiumPerSliceMg,
      macroScope,
      macroFocusId,
      macroLine: `${nut.kcalPerSlice} kcal/slice · ${nut.proteinG}g P · ${nut.carbsG}g C · ${nut.fatG}g F · ${nut.sodiumMg}mg Na`,
      lastEvent,
    };
  };

  const syncFocusWithStage = (stage: PizzaProcessStageId) => {
    if (stage === 'cow_to_cheese') macroFocusId = 'cheese';
    else if (stage === 'tomato_to_sauce') macroFocusId = 'single_tomato';
    else if (stage === 'dough_stretch') macroFocusId = 'dough';
    else macroFocusId = 'all';
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: buildSnapshot,
    dispatchAction: (action: string, payload?: string) => {
      if (action === 'set_macro_scope' && payload) {
        if (payload === 'per_slice' || payload === 'whole_pie' || payload === 'remaining_pie') {
          macroScope = payload;
          const mb = computePizzaMacronutrientBreakdown(simState, macroScope, macroFocusId);
          lastEvent = `D3 Macros (${mb.scopeLabel}): ${mb.proteinG}g P · ${mb.carbsG}g C · ${mb.fatG}g F · ${mb.sodiumMg}mg Na`;
          playPizzaClickTone(0.28);
          return { toast: lastEvent };
        }
      }
      if (action === 'set_macro_focus' && payload) {
        if (
          payload === 'all' ||
          payload === 'dough' ||
          payload === 'sauce' ||
          payload === 'cheese' ||
          payload === 'toppings' ||
          payload === 'single_tomato' ||
          payload === 'raw_milk'
        ) {
          macroFocusId = payload;
          const mb = computePizzaMacronutrientBreakdown(simState, macroScope, macroFocusId);
          lastEvent = `Inspecting ${mb.focusLabel}: ${mb.proteinG}g Protein · ${mb.carbsG}g Carbs · ${mb.fatG}g Fat · ${mb.sodiumMg}mg Sodium`;
          playPizzaClickTone(0.3);
          return { toast: lastEvent };
        }
      }
      if (action === 'set_stage' && payload) {
        const valid = PIZZA_PROCESS_STAGES.find((s) => s.id === payload);
        if (valid) {
          simState = {
            ...simState,
            stage: valid.id,
          };
          syncFocusWithStage(valid.id);
          lastEvent = `Stage ${valid.stepNumber}/6: ${valid.title}`;
          playPizzaClickTone(0.35);
          rebuildScene();
          return { toast: lastEvent };
        }
      }
      if (action === 'advance_stage') {
        const next = nextPizzaStage(simState.stage);
        const spec = PIZZA_PROCESS_STAGES.find((s) => s.id === next)!;
        simState = { ...simState, stage: next };
        syncFocusWithStage(next);
        lastEvent = `Advanced to Stage ${spec.stepNumber}/6: ${spec.shortLabel}`;
        playPizzaClickTone(0.38);
        rebuildScene();
        return { toast: lastEvent };
      }
      if (action === 'set_tomato_cultivar' && payload) {
        if (payload in TOMATO_SAUCE_CULTIVARS) {
          const cid = payload as TomatoSauceCultivarId;
          simState = { ...simState, tomatoCultivarId: cid };
          const rep = computeTomatoSauceYield(cid, simState.saucePrepId, simState.sizeInches);
          lastEvent = rep.oneTomatoHeadline;
          playPizzaClickTone(0.35);
          rebuildScene();
          return { toast: lastEvent };
        }
      }
      if (action === 'set_sauce_prep' && payload) {
        if (
          payload === 'raw_neapolitan' ||
          payload === 'simmered_marinara' ||
          payload === 'thick_ny_reduction'
        ) {
          simState = { ...simState, saucePrepId: payload as SaucePreparationId };
          const rep = computeTomatoSauceYield(
            simState.tomatoCultivarId,
            simState.saucePrepId,
            simState.sizeInches,
          );
          lastEvent = `${rep.prep.label}: 1 tomato makes ${rep.saucePerSingleTomatoG}g (${rep.slicesCoveredByOneTomato} slices)`;
          playPizzaClickTone(0.32);
          rebuildScene();
          return { toast: lastEvent };
        }
      }
      if (action === 'toggle_one_tomato_coverage') {
        const nextShow = !simState.showOneTomatoCoverage;
        // Ensure pizza is visible when toggling the 1-tomato dough coverage gauge
        const nextStage: PizzaProcessStageId =
          simState.stage === 'cow_to_cheese' ||
          simState.stage === 'tomato_to_sauce' ||
          simState.stage === 'dough_stretch'
            ? 'sauce_and_cheese'
            : simState.stage;
        simState = {
          ...simState,
          stage: nextStage,
          showOneTomatoCoverage: nextShow,
        };
        const rep = computeTomatoSauceYield(
          simState.tomatoCultivarId,
          simState.saucePrepId,
          simState.sizeInches,
        );
        lastEvent = nextShow
          ? `Showing 1-Tomato Sauce Arc on 3D Zaa: ${rep.oneTomatoHeadline}`
          : '1-Tomato Sauce Coverage overlay hidden';
        playPizzaClickTone(0.4);
        rebuildScene();
        return { toast: lastEvent };
      }
      if (action === 'set_cow_breed' && payload) {
        if (
          payload === 'holstein' ||
          payload === 'jersey' ||
          payload === 'highland' ||
          payload === 'hereford'
        ) {
          simState = { ...simState, cowBreedId: payload as CowBreedId };
          const rep = computeCowToCheeseYield(
            simState.cowBreedId,
            simState.mozzarellaStyle,
            simState.sizeInches,
          );
          lastEvent = rep.cowToCheeseHeadline;
          playPizzaClickTone(0.35);
          rebuildScene();
          return { toast: lastEvent };
        }
      }
      if (action === 'toggle_mozzarella_style') {
        const nextStyle: MozzarellaStyleId =
          simState.mozzarellaStyle === 'fior_di_latte' ? 'low_moisture_aged' : 'fior_di_latte';
        simState = { ...simState, mozzarellaStyle: nextStyle };
        const rep = computeCowToCheeseYield(simState.cowBreedId, nextStyle, simState.sizeInches);
        lastEvent = `${rep.mozzarellaStyleLabel}: ${rep.cheeseGramsPerLiterMilk}g/L (${rep.milkLitersForOnePizza} L milk/zaa)`;
        playPizzaClickTone(0.32);
        rebuildScene();
        return { toast: lastEvent };
      }
      if (action === 'set_topping_style' && payload) {
        if (payload in PIZZA_TOPPING_STYLES) {
          const tid = payload as PizzaToppingStyleId;
          simState = { ...simState, toppingStyleId: tid };
          lastEvent = `Style: ${PIZZA_TOPPING_STYLES[tid].label}`;
          playPizzaClickTone(0.34);
          rebuildScene();
          return { toast: lastEvent };
        }
      }
      if (action === 'set_pizza_size' && payload) {
        const sz = Number(payload);
        if (sz === 10 || sz === 12 || sz === 16) {
          const newCount = PIZZA_SIZE_SPECS[sz].sliceCount;
          simState = {
            ...simState,
            sizeInches: sz,
            pulledSliceIndex: -1,
            slicePull01: 0,
            eatenSlices: new Array(newCount).fill(false),
          };
          const tom = computeTomatoSauceYield(simState.tomatoCultivarId, simState.saucePrepId, sz);
          lastEvent = `${PIZZA_SIZE_SPECS[sz].label}: needs ${tom.tomatoesNeededForOnePizza} ${tom.cultivar.shortLabel}s & ${PIZZA_SIZE_SPECS[sz].mozzarellaTargetG}g mozzarella`;
          playPizzaClickTone(0.35);
          rebuildScene();
          return { toast: lastEvent };
        }
      }
      if (action === 'bake_450c') {
        const targetStage: PizzaProcessStageId =
          simState.stage === 'full_farm_to_zaa' ? 'full_farm_to_zaa' : 'baked_zaa';
        const nextBake =
          simState.stage !== 'baked_zaa' && simState.stage !== 'full_farm_to_zaa'
            ? 0.78
            : simState.bakeProgress01 >= 0.94
              ? 0.25
              : Math.min(1, Number((simState.bakeProgress01 + 0.22).toFixed(2)));
        simState = {
          ...simState,
          stage: targetStage,
          bakeProgress01: nextBake,
        };
        const nut = computePizzaNutritionAndBake(simState);
        lastEvent = `450°C Deck Bake: ${nut.bakeStageLabel} (${Math.round(nextBake * 100)}%)`;
        playPizzaClickTone(0.45);
        rebuildScene();
        return { toast: lastEvent };
      }
      if (action === 'pull_or_eat_slice') {
        const res = stepPullOrEatPizzaSlice(simState);
        simState = res.next;
        lastEvent = res.event;
        playPizzaClickTone(0.42);
        rebuildScene();
        return { toast: lastEvent };
      }
      if (action === 'reset_zaa') {
        simState = resolveInitialStateFromRecipe(recipe, options.mode);
        macroScope = options.mode === 'full_pizza_studio' ? 'per_slice' : 'whole_pie';
        syncFocusWithStage(simState.stage);
        lastEvent = 'Fresh Farm-to-Zaa pie & ingredients reset!';
        playPizzaClickTone(0.35);
        rebuildScene();
        return { toast: lastEvent };
      }
    },
    handlePointerHit: (hit: THREE.Intersection) => {
      let cur: THREE.Object3D | null = hit?.object ?? null;
      let hitPartId: string | null = null;
      while (cur) {
        const pid = cur.userData?.interactivePart?.partId;
        if (typeof pid === 'string') {
          hitPartId = pid;
          break;
        }
        cur = cur.parent;
      }

      const mappedFocus = resolvePizzaIngredientFromPartId(hitPartId);
      const isUpstreamStationPart =
        hitPartId === 'dairy_cow_milk_can' ||
        hitPartId === 'copper_rennet_curd_kettle' ||
        hitPartId === 'pasta_filata_mozzarella_curd' ||
        hitPartId === 'passaverdure_tomato_food_mill' ||
        hitPartId === 'sauce_cultivar_tomatoes' ||
        hitPartId === 'tomato_pericarp_cross_section' ||
        hitPartId === 'single_tomato_yield_column' ||
        hitPartId === 'one_reference_tomato' ||
        hitPartId === 'one_tomato_coverage_gauge' ||
        hitPartId === 'tipo00_fermented_dough_ball';

      if (isUpstreamStationPart && mappedFocus) {
        macroFocusId = mappedFocus;
        const mb = computePizzaMacronutrientBreakdown(simState, macroScope, macroFocusId);
        lastEvent = `Inspected ${mb.focusLabel}: ${mb.proteinG}g P · ${mb.carbsG}g C · ${mb.fatG}g F · ${mb.sodiumMg}mg Na`;
        playPizzaClickTone(0.33);
        return { handled: true, toast: lastEvent };
      }

      if (options.mode !== 'full_pizza_studio') {
        if (mappedFocus) {
          macroFocusId = mappedFocus;
          playPizzaClickTone(0.3);
          return { handled: true };
        }
        return { handled: false };
      }

      if (mappedFocus) {
        macroFocusId = mappedFocus;
      }
      const res = stepPullOrEatPizzaSlice(simState);
      simState = res.next;
      lastEvent = res.event;
      playPizzaClickTone(0.42);
      rebuildScene();
      return { handled: true, toast: lastEvent };
    },
  };

  const sizeSpec = PIZZA_SIZE_SPECS[simState.sizeInches] ?? PIZZA_SIZE_SPECS[12];
  const peelR = sizeSpec.diameterM * 0.5 + 0.022;

  const vrmAnchors: VrmAnchor[] =
    options.mode === 'cow_cheese_vat_only'
      ? [
          {
            id: 'cheese_paddle_grip_r',
            role: 'hand_grip_r',
            vrmBone: 'rightHand',
            label: 'Pasta-Filata Stretching Paddle Grip',
            gripPose: 'power_grip',
            position: [0.06, 0.22, 0.01],
            rotationEuler: [0, 0, -0.38],
          },
          {
            id: 'milk_can_grip_l',
            role: 'hand_grip_l',
            vrmBone: 'leftHand',
            label: 'Dairy Milk Can Handle Grip',
            gripPose: 'power_grip',
            position: [-0.16, 0.17, -0.05],
            rotationEuler: [0, 0, 0],
          },
        ]
      : options.mode === 'tomato_sauce_mill_only'
        ? [
            {
              id: 'mill_crank_grip_r',
              role: 'hand_grip_r',
              vrmBone: 'rightHand',
              label: 'Food Mill Rotary Crank Knob',
              gripPose: 'pinch',
              position: [0.07, 0.19, 0],
              rotationEuler: [0, 0, 0],
            },
            {
              id: 'mill_bowl_grip_l',
              role: 'hand_grip_l',
              vrmBone: 'leftHand',
              label: 'Passaverdure Rim Stabilizer Grip',
              gripPose: 'cradle',
              position: [-0.1, 0.13, 0],
              rotationEuler: [0, 0, 0],
            },
          ]
        : [
            {
              id: 'pizza_peel_handle_grip_r',
              role: 'hand_grip_r',
              vrmBone: 'rightHand',
              label: 'Pizza Peel Handle Launch Grip',
              gripPose: 'power_grip',
              position: [0, 0.014, peelR + 0.11],
              rotationEuler: [0, 0, 0],
            },
            {
              id: 'pizza_slice_pinch_l',
              role: 'hand_grip_l',
              vrmBone: 'leftHand',
              label: 'Hot Cornicione Slice Fold Grip',
              gripPose: 'pinch',
              position: [sizeSpec.diameterM * 0.42, 0.028, 0.06],
              rotationEuler: [0, 0, 0],
            },
            {
              id: 'pizza_slice_mouth_bite',
              role: 'mouth_bite',
              vrmBone: 'head',
              label: 'Hot Zaa Slice Tip Bite Point',
              position: [0.04, 0.032, 0.02],
              rotationEuler: [0, 0, 0],
            },
          ];

  const partSockets: PartSocket[] =
    options.mode === 'cow_cheese_vat_only'
      ? [
          {
            id: 'pizza_dairy_milk_supply_plug',
            socketId: 'dairy_mozzarella_chain',
            role: 'plug',
            label: 'Raw Cow Milk → Rennet Curd Intake',
            protocol: '36°C Raw Milk Coagulation & 82°C Pasta-Filata Stretch',
            position: [-0.11, 0.19, -0.05],
            axis: [0, 1, 0],
            rotationEuler: [0, 0, 0],
            connectsToId: 'livestock_cow_v1',
            interfaceSpec: { outerDiameterM: 0.088, clearanceM: 0.004 },
          },
          {
            id: 'pizza_curd_to_zaa_plug',
            socketId: 'pizza_cheese_station_mount',
            role: 'plug',
            label: 'Drained Fior di Latte → Pizzaiolo Bench',
            protocol: '125g Mozzarella Crown Supply',
            position: [0, 0, 0],
            axis: [0, -1, 0],
            rotationEuler: [Math.PI, 0, 0],
            connectsToId: 'food_artisan_pizza_v1',
            interfaceSpec: { widthM: 0.24, clearanceM: 0.004 },
          },
        ]
      : options.mode === 'tomato_sauce_mill_only'
        ? [
            {
              id: 'pizza_tomato_harvest_receptacle',
              socketId: 'tomato_passata_mill',
              role: 'receptacle',
              label: 'Vine Tomato Hopper Intake',
              protocol: 'Passaverdure Skin & Bitter-Seed Separation',
              position: [0, 0.13, 0],
              axis: [0, 1, 0],
              rotationEuler: [0, 0, 0],
              connectsToId: 'veg_tomato',
              interfaceSpec: { outerDiameterM: 0.18, clearanceM: 0.004 },
            },
            {
              id: 'pizza_sauce_to_zaa_plug',
              socketId: 'pizza_sauce_station_mount',
              role: 'plug',
              label: '1-Tomato Graduated Passata → Pizzaiolo Bench',
              protocol: '90g Ladled Pizza Sauce Spiral',
              position: [0, 0, 0],
              axis: [0, -1, 0],
              rotationEuler: [Math.PI, 0, 0],
              connectsToId: 'food_artisan_pizza_v1',
              interfaceSpec: { widthM: 0.24, clearanceM: 0.004 },
            },
          ]
        : [
            {
              id: 'pizza_oven_deck_plug',
              socketId: 'oven_bake_rack',
              role: 'plug',
              label: 'Pizza Peel Bottom Launch Foot',
              protocol: '450°C Stone Deck / Convection Rack Bake',
              position: [0, 0, 0],
              axis: [0, -1, 0],
              rotationEuler: [Math.PI, 0, 0],
              connectsToId: 'heritage_oven_feast_v2',
              interfaceSpec: { outerDiameterM: sizeSpec.diameterM + 0.04, clearanceM: 0.004 },
            },
            {
              id: 'pizza_dairy_chain_receptacle',
              socketId: 'dairy_mozzarella_chain',
              role: 'plug',
              label: 'Cow-Milk Pasta-Filata Mozzarella Crown',
              protocol: 'Raw Cow Milk → Rennet Curd → Stretched Mozzarella',
              position: [-0.08, 0.025, 0],
              axis: [0, 1, 0],
              rotationEuler: [0, 0, 0],
              connectsToId: 'livestock_cow_v1',
              interfaceSpec: { outerDiameterM: 0.14, clearanceM: 0.004 },
            },
            {
              id: 'pizza_tomato_chain_receptacle',
              socketId: 'tomato_passata_mill',
              role: 'receptacle',
              label: 'Single-Tomato Passata Sauce Bed',
              protocol: 'Vine Tomato → Passaverdure Mill → Pizza Sauce Spiral',
              position: [0.08, 0.022, 0],
              axis: [0, 1, 0],
              rotationEuler: [0, 0, 0],
              connectsToId: 'veg_tomato',
              interfaceSpec: { outerDiameterM: 0.22, clearanceM: 0.004 },
            },
          ];

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt: number, _elapsed: number, explodeM: number) => {
      if (explodeM <= 0.0005) {
        stageGroup.children.forEach((c) => {
          if (c.userData.__baseY !== undefined) {
            c.position.y = c.userData.__baseY;
          }
        });
        return;
      }
      stageGroup.children.forEach((c, idx) => {
        if (c.userData.__baseY === undefined) {
          c.userData.__baseY = c.position.y;
        }
        c.position.y = (c.userData.__baseY as number) + idx * explodeM * 0.28;
      });
    },
    dispose: () => {
      clearDynamicScene();
      for (const d of staticDisposables) {
        d.dispose();
      }
    },
  };
}
