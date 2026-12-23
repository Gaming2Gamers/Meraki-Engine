import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { foleySynth } from '../../audio/foleySynth';
import { tagInteractivePart } from '../../export/elysiumSchema';
import {
  AssetInteractiveBridge,
  FoodBakeryOverlaySnapshot,
  GeneratedAssetHandle,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import { buildProceduralBreadSliceMesh } from './breadGeometry';
import {
  computeDishNutrition,
  computeRoastStageLabel,
  CULINARY_DISH_SPECS,
  CulinaryDishId,
} from './culinaryDishesMath';

/** Safely normalize and merge multiple BufferGeometries into a single draw call. */
function mergeParts(geos: THREE.BufferGeometry[], disposables: Array<{ dispose: () => void }>): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    if (!nonIdx.getAttribute('uv')) {
      const count = nonIdx.getAttribute('position').count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip extra attributes like tangent/color if inconsistent across primitives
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
    const fallback = new THREE.BoxGeometry(0.05, 0.05, 0.05);
    disposables.push(fallback);
    return fallback;
  }
  merged.computeVertexNormals();
  disposables.push(merged);
  return merged;
}

/** Build a stoneware ceramic bowl or dinner plate via LatheGeometry grounded at y = 0. */
function createLatheVesselGeometry(
  profile: Array<[number, number]>,
  segments: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  disposables.push(geo);
  return geo;
}

/** Build a gently cupped botanical herb leaf (basil or mint). */
function createHerbLeafGeometry(len: number, wid: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(wid * 0.65, len * 0.18, wid * 0.58, len * 0.72, 0, len);
  shape.bezierCurveTo(-wid * 0.58, len * 0.72, -wid * 0.65, len * 0.18, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0014,
    bevelEnabled: true,
    bevelThickness: 0.0006,
    bevelSize: 0.0006,
    bevelSegments: 1,
    curveSegments: 8,
  });
  // Lay leaf horizontally (+X/+Z) and gently cup upward
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const cup = (x * x) / Math.max(0.0001, wid * wid) * 0.0045 + Math.sin((-z / len) * Math.PI) * 0.003;
    pos.setY(i, y + cup);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Generate a procedural radial heirloom tomato slice CanvasTexture (seed gel chambers + fleshy pericarp). */
function createTomatoSliceTexture(
  seed: number,
  heirloomVariant: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.47;

  // 0 = Ruby Beefsteak, 1 = Golden Sunburst, 2 = Cherokee Purple
  const skinColor = heirloomVariant === 1 ? '#e29f1a' : heirloomVariant === 2 ? '#7c2432' : '#c9231f';
  const fleshColor = heirloomVariant === 1 ? '#f5b82e' : heirloomVariant === 2 ? '#a12d3b' : '#df342c';
  const coreColor = heirloomVariant === 1 ? '#fbe088' : heirloomVariant === 2 ? '#d66f73' : '#f2796e';

  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
  grad.addColorStop(0, coreColor);
  grad.addColorStop(0.55, fleshColor);
  grad.addColorStop(0.92, skinColor);
  grad.addColorStop(1, '#5a1414');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // 6 locular seed gel chambers + pale teardrop seeds
  const chambers = 6;
  for (let i = 0; i < chambers; i++) {
    const a = (i / chambers) * Math.PI * 2 + hash01(i, seed) * 0.25;
    const gx = cx + Math.cos(a) * r * 0.48;
    const gy = cy + Math.sin(a) * r * 0.48;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(a);
    ctx.fillStyle = heirloomVariant === 1 ? 'rgba(196, 128, 12, 0.55)' : 'rgba(110, 12, 16, 0.58)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.21, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f6e7b8';
    for (let s = 0; s < 4; s++) {
      const sx = (hash01(i * 11 + s, seed + 3) - 0.5) * r * 0.26;
      const sy = (hash01(i * 13 + s, seed + 9) - 0.5) * r * 0.11;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4.5, 2.5, hash01(s, seed) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/** Generate a speckled stoneware glaze CanvasTexture for authentic ceramic plates & bowls. */
function createStonewareTexture(
  seed: number,
  baseHex: string,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle kiln-fired iron speckles and throwing rings
  for (let y = 0; y < size; y += 6) {
    ctx.fillStyle = `rgba(90, 78, 66, ${(0.018 + hash01(y, seed) * 0.024).toFixed(3)})`;
    ctx.fillRect(0, y, size, 2);
  }
  for (let i = 0; i < 180; i++) {
    const x = hash01(i * 2, seed + 17) * size;
    const y = hash01(i * 2 + 1, seed + 23) * size;
    const rad = 0.7 + hash01(i * 3, seed + 31) * 1.4;
    ctx.fillStyle = 'rgba(72, 58, 46, 0.26)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/** Helper to construct a standard FoodBakeryOverlaySnapshot for any of the 5 culinary dishes. */
function makeCulinaryDishSnapshot(opts: {
  dishId: CulinaryDishId;
  styleLabel: string;
  cook01: number;
  garnishActive: boolean;
  bitesTaken: number;
  lastEvent: string;
}): FoodBakeryOverlaySnapshot {
  const spec = CULINARY_DISH_SPECS[opts.dishId];
  const nutr = computeDishNutrition({
    dishId: opts.dishId,
    garnishEnabled: opts.garnishActive,
    bitesTaken: opts.bitesTaken,
  });
  return {
    kind: 'food_bakery',
    foodKind: 'culinary_dish',
    itemName: spec.shortLabel,
    styleLabel: opts.styleLabel,
    toasterCompatLabel: `${spec.shortLabel} · Hand-Plated Fresh`,
    fitsToasterSlot: false,
    toastLevel01: Number(opts.cook01.toFixed(2)),
    maillardStage: computeRoastStageLabel(opts.cook01),
    spreadLabel: opts.garnishActive ? spec.garnishName : 'No Glaze / Garnish',
    spreadId: 'none',
    butterMelt01: opts.garnishActive ? 1 : 0,
    bitesTaken: opts.bitesTaken,
    maxBites: spec.maxPortions,
    slicesCut: 0,
    maxSlices: 0,
    bagelHalved: false,
    platedFlat: true,
    remainingKcal: nutr.remainingKcal,
    totalKcal: nutr.totalKcal,
    macroLine: nutr.macroLine,
    ingredientsSummary: spec.ingredientsSummary,
    dishPrimaryActionLabel: spec.primaryActionLabel,
    dishSecondaryActionLabel: spec.secondaryActionLabel,
    dishGarnishActive: opts.garnishActive,
    lastEvent: opts.lastEvent,
  };
}

/**
 * 1. HEIRLOOM TOMATO & BASIL CAPRESE SALAD (`food_caprese_salad`)
 * Shallow speckled stoneware bowl with shingled ruby/golden/purple heirloom tomato slices,
 * creamy buffalo mozzarella rounds, emerald basil leaves, and toggleable balsamic reduction drizzle.
 */
export function buildCapreseSaladAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;
  const heirloomMode = Math.max(0, Math.min(2, Math.round(gp.heirloomMix ?? 1))); // 0 Ruby, 1 Mixed Heirloom, 2 Golden
  let glazeOn = (gp.balsamicGlaze ?? 1) >= 0.5;
  let bitesTaken = 0;
  let lastEvent = 'Shingled heirloom tomato & buffalo mozzarella Caprese — toggle balsamic glaze or take a bite.';

  const root = new THREE.Group();
  root.name = 'FoodCapreseSaladRoot';

  // Shallow speckled ceramic pasta/salad bowl grounded cleanly at y = 0
  const bowlProfile: Array<[number, number]> = [
    [0.001, 0.0],
    [0.088, 0.0],
    [0.095, 0.008],
    [0.128, 0.036],
    [0.132, 0.044],
    [0.125, 0.046],
    [0.118, 0.035],
    [0.084, 0.012],
    [0.001, 0.011],
  ];
  const bowlGeo = createLatheVesselGeometry(bowlProfile, 36, disposables);
  const bowlTex = createStonewareTexture(recipe.seed + 11, '#efeae0', disposables);
  const bowlMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: bowlTex ?? null,
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.62,
    clearcoatRoughness: 0.16,
  });
  disposables.push(bowlMat);
  const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat);
  bowlMesh.name = 'StonewareSaladBowl';
  bowlMesh.castShadow = true;
  bowlMesh.receiveShadow = true;
  root.add(bowlMesh);

  const saladGroup = new THREE.Group();
  saladGroup.name = 'CapreseIngredientsLayer';

  // Build 7 shingled heirloom tomato slices arranged in a golden rosette
  const rubyGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];
  const mozzGeos: THREE.BufferGeometry[] = [];
  const basilGeos: THREE.BufferGeometry[] = [];

  const sliceCount = 7;
  for (let i = 0; i < sliceCount; i++) {
    const a = (i / sliceCount) * Math.PI * 2;
    const rad = 0.062;
    const tx = Math.cos(a) * rad;
    const tz = Math.sin(a) * rad;

    const tGeo = new THREE.CylinderGeometry(0.036, 0.037, 0.009, 22);
    tGeo.rotateZ(0.28);
    tGeo.rotateY(-a + 0.35);
    tGeo.translate(tx, 0.026 + (i % 2) * 0.002, tz);
    if (heirloomMode === 2 || (heirloomMode === 1 && i % 2 === 1)) {
      goldGeos.push(tGeo);
    } else {
      rubyGeos.push(tGeo);
    }

    // Creamy fresh buffalo mozzarella medallion interleaved between tomato slices
    const ma = a + Math.PI / sliceCount;
    const mx = Math.cos(ma) * (rad - 0.008);
    const mz = Math.sin(ma) * (rad - 0.008);
    const mGeo = new THREE.CylinderGeometry(0.029, 0.03, 0.011, 20);
    mGeo.scale(1, 0.85, 1.04);
    mGeo.rotateZ(0.22);
    mGeo.rotateY(-ma + 0.25);
    mGeo.translate(mx, 0.029, mz);
    mozzGeos.push(mGeo);

    // Emerald sweet basil leaf tucked around the ring + center crown
    const lGeo = createHerbLeafGeometry(0.044, 0.028);
    lGeo.rotateX(-0.22);
    lGeo.rotateY(-ma + Math.PI * 0.55);
    lGeo.translate(Math.cos(ma) * 0.034, 0.037, Math.sin(ma) * 0.034);
    basilGeos.push(lGeo);
  }

  // Center centerpiece mozzarella burrata dome + 3 crown basil leaves
  const centerMozz = new THREE.SphereGeometry(0.028, 20, 14);
  centerMozz.scale(1.15, 0.65, 1.15);
  centerMozz.translate(0, 0.032, 0);
  mozzGeos.push(centerMozz);

  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * Math.PI * 2 + 0.4;
    const lg = createHerbLeafGeometry(0.036, 0.024);
    lg.rotateX(-0.38);
    lg.rotateY(ba);
    lg.translate(0, 0.046, 0);
    basilGeos.push(lg);
  }

  const rubyTex = createTomatoSliceTexture(recipe.seed + 1, 0, disposables);
  const goldTex = createTomatoSliceTexture(recipe.seed + 2, 1, disposables);
  const rubyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: rubyTex ?? null,
    roughness: 0.22,
    metalness: 0.0,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: goldTex ?? null,
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.68,
    clearcoatRoughness: 0.2,
  });
  const mozzMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#fbf7ec'),
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.25,
  });
  const basilMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2d7a36'),
    roughness: 0.68,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  disposables.push(rubyMat, goldMat, mozzMat, basilMat);

  if (rubyGeos.length > 0) {
    const rubyMesh = new THREE.Mesh(mergeParts(rubyGeos, disposables), rubyMat);
    rubyMesh.name = 'HeirloomRubyTomatoes';
    rubyMesh.castShadow = true;
    rubyMesh.receiveShadow = true;
    saladGroup.add(rubyMesh);
  }
  if (goldGeos.length > 0) {
    const goldMesh = new THREE.Mesh(mergeParts(goldGeos, disposables), goldMat);
    goldMesh.name = 'HeirloomGoldenTomatoes';
    goldMesh.castShadow = true;
    goldMesh.receiveShadow = true;
    saladGroup.add(goldMesh);
  }
  const mozzMesh = new THREE.Mesh(mergeParts(mozzGeos, disposables), mozzMat);
  mozzMesh.name = 'BuffaloMozzarellaRounds';
  mozzMesh.castShadow = true;
  mozzMesh.receiveShadow = true;
  saladGroup.add(mozzMesh);

  const basilMesh = new THREE.Mesh(mergeParts(basilGeos, disposables), basilMat);
  basilMesh.name = 'SweetBasilLeaves';
  basilMesh.castShadow = true;
  saladGroup.add(basilMesh);

  // Glossy Aged Balsamic Reduction ribbon spiral (toggleable)
  const drizzlePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 42; i++) {
    const t = i / 42;
    const ang = t * Math.PI * 5.2;
    const rad = 0.015 + t * 0.074;
    drizzlePts.push(new THREE.Vector3(Math.cos(ang) * rad, 0.044 - t * 0.007, Math.sin(ang) * rad));
  }
  const drizzleCurve = new THREE.CatmullRomCurve3(drizzlePts);
  const drizzleGeo = new THREE.TubeGeometry(drizzleCurve, 56, 0.0022, 6, false);
  const drizzleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#230c0b'),
    roughness: 0.1,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  disposables.push(drizzleGeo, drizzleMat);
  const drizzleMesh = new THREE.Mesh(drizzleGeo, drizzleMat);
  drizzleMesh.name = 'AgedBalsamicDrizzle';
  drizzleMesh.visible = glazeOn;
  saladGroup.add(drizzleMesh);

  tagInteractivePart(saladGroup, {
    partId: 'food_caprese_rosette',
    label: 'Heirloom Tomato, Mozzarella & Basil Rosette',
    roleSummary: 'Classic Italian tricolor salad pairing sweet tomatoes, fresh buffalo mozzarella, and aromatic basil.',
    materialSpec: 'Glossy cut heirloom tomato flesh (roughness 0.22) + creamy mozzarella + matte sweet basil',
    loadOrRatingSpec: '265 kcal base · +35 kcal aged balsamic reduction',
    proceduralGeometryNote: 'Lathe-turned speckled stoneware bowl holding shingled tomato cylinders with radial seed-chamber `CanvasTexture`, cupped Bezier basil leaves, and `TubeGeometry` balsamic spiral.',
    realWorldMechanismNote: 'Salting ripe tomatoes draws out excess water while olive oil and balsamic reduction emulsify fat-soluble lycopene and basil aromatics.',
    joint: {
      jointId: 'caprese_balsamic_toggle',
      kind: 'slide',
      axis: [0, 1, 0],
      pivotLocal: [0, 0.04, 0],
      minLimit: 0,
      maxLimit: 1,
      currentValue: glazeOn ? 1 : 0,
      recipeParamKey: 'balsamicGlaze',
      dispatchActionId: 'food_dish_primary',
      actionLabel: 'Toggle Aged Balsamic Glaze',
    },
  });
  root.add(saladGroup);

  const vrmAnchors: VrmAnchor[] = [
    { id: 'caprese_hand_l', role: 'hand_grip_l', occupant: 'rider', position: [-0.125, 0.035, 0], rotationEuler: [0, 0, 0] },
    { id: 'caprese_hand_r', role: 'hand_grip_r', occupant: 'rider', position: [0.125, 0.035, 0], rotationEuler: [0, 0, 0] },
    { id: 'caprese_look', role: 'look_target', position: [0, 0.04, 0], rotationEuler: [0, 0, 0] },
  ];

  const syncVisuals = () => {
    drizzleMesh.visible = glazeOn;
    const scale = bitesTaken >= 5 ? 0.25 : 1 - bitesTaken * 0.13;
    saladGroup.scale.set(scale, Math.max(0.4, scale), scale);
  };
  syncVisuals();

  const styleLabels = ['Ruby Beefsteak', 'Mixed Heirloom', 'Golden Sunburst'];
  const interactiveBridge: AssetInteractiveBridge = {
    getState: () =>
      makeCulinaryDishSnapshot({
        dishId: 'food_caprese_salad',
        styleLabel: styleLabels[heirloomMode],
        cook01: 0,
        garnishActive: glazeOn,
        bitesTaken,
        lastEvent,
      }),
    dispatchAction: (action: string) => {
      if (action === 'food_dish_primary') {
        glazeOn = !glazeOn;
        lastEvent = glazeOn ? 'Drizzled aged Modena balsamic reduction.' : 'Balsamic glaze cleared (pure olive oil & sea salt).';
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_dish_secondary' || action === 'food_take_bite') {
        bitesTaken = bitesTaken >= 5 ? 0 : bitesTaken + 1;
        foleySynth.triggerImpact(1.4, 0.35, { profile: 'hollow_wood', baseFreqHz: 920, resonance: 0.28, decaySec: 0.1 });
        lastEvent = bitesTaken === 0 ? 'Fresh Caprese salad replenished.' : `Crisp bite ${bitesTaken}/5 taken!`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_reset_fresh') {
        bitesTaken = 0;
        glazeOn = true;
        lastEvent = 'Fresh heirloom Caprese plated.';
        syncVisuals();
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      saladGroup.position.y = explodeM * 0.22;
      drizzleMesh.position.y = explodeM * 0.14;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 2. SIZZLING GARDEN VEGGIE SKILLET STIR-FRY (`food_garden_veggie_stirfry`)
 * Seasoned matte cast-iron skillet with carrot coins, red & yellow bell pepper strips,
 * broccoli florets, cremini mushrooms, sweet corn kernels, and scallion rings + live sear & toss!
 */
export function buildGardenVeggieStirfryAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;
  let sear01 = Math.max(0, Math.min(1, gp.searLevel01 ?? 0.38));
  let bitesTaken = 0;
  let tossAnim01 = 0;
  let lastEvent = 'Sizzling cast-iron vegetable medley — sear & toss to caramelize or serve a scoop.';

  const root = new THREE.Group();
  root.name = 'FoodGardenVeggieStirfryRoot';

  // Cast-iron skillet pan (smooth 48-seg Lathe bowl + sculpted rounded handle + helper loop, all merged)
  const panProfile: Array<[number, number]> = [
    [0.001, 0.0],
    [0.104, 0.0],
    [0.118, 0.01],
    [0.128, 0.042],
    [0.135, 0.048],
    [0.125, 0.05],
    [0.115, 0.013],
    [0.098, 0.009],
    [0.001, 0.009],
  ];
  const panBody = new THREE.LatheGeometry(
    panProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    48,
  );
  const handleShaft = new THREE.CylinderGeometry(0.01, 0.014, 0.125, 14);
  handleShaft.scale(1.0, 1.0, 0.52);
  handleShaft.rotateZ(Math.PI / 2 - 0.16);
  handleShaft.translate(0.18, 0.056, 0);
  const handleRing = new THREE.TorusGeometry(0.011, 0.0042, 8, 16);
  handleRing.rotateX(Math.PI / 2);
  handleRing.rotateZ(0.16);
  handleRing.translate(0.242, 0.066, 0);
  const helperLoop = new THREE.TorusGeometry(0.018, 0.0055, 8, 16, Math.PI);
  helperLoop.rotateX(Math.PI / 2);
  helperLoop.rotateZ(Math.PI / 2);
  helperLoop.translate(-0.128, 0.044, 0);
  const skilletGeo = mergeParts([panBody, handleShaft, handleRing, helperLoop], disposables);

  const castIronMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#202226'),
    roughness: 0.72,
    metalness: 0.56,
  });
  disposables.push(castIronMat);

  const skilletMesh = new THREE.Mesh(skilletGeo, castIronMat);
  skilletMesh.name = 'SeasonedCastIronSkillet';
  skilletMesh.castShadow = true;
  skilletMesh.receiveShadow = true;
  root.add(skilletMesh);

  // Veggie stir-fry toss layer — abundant crisp wok-seared vegetables + fresh scallions & sesame
  const veggieLayer = new THREE.Group();
  veggieLayer.name = 'StirFryVeggieMedley';

  const carrotGeos: THREE.BufferGeometry[] = [];
  const redPepperGeos: THREE.BufferGeometry[] = [];
  const yellowCornGeos: THREE.BufferGeometry[] = [];
  const broccoliGeos: THREE.BufferGeometry[] = [];
  const mushroomGeos: THREE.BufferGeometry[] = [];
  const scallionGeos: THREE.BufferGeometry[] = [];

  for (let i = 0; i < 72; i++) {
    const ang = hash01(i * 3, recipe.seed + 5) * Math.PI * 2;
    const rad = Math.sqrt(hash01(i * 3 + 1, recipe.seed + 11)) * 0.098;
    const px = Math.cos(ang) * rad;
    const pz = Math.sin(ang) * rad;
    const py = 0.014 + (1 - rad / 0.115) * 0.022 + hash01(i * 3 + 2, recipe.seed + 17) * 0.013;
    const rx = (hash01(i, recipe.seed + 29) - 0.5) * 0.95;
    const ry = hash01(i, recipe.seed + 37) * Math.PI * 2;
    const rz = (hash01(i, recipe.seed + 41) - 0.5) * 0.95;

    const bucket = i % 6;
    if (bucket === 0) {
      // Bias-cut carrot medallions
      const cg = new THREE.CylinderGeometry(0.013, 0.012, 0.0055, 14);
      cg.scale(1.22, 1.0, 0.88);
      cg.rotateX(rx);
      cg.rotateY(ry);
      cg.rotateZ(rz);
      cg.translate(px, py, pz);
      carrotGeos.push(cg);
    } else if (bucket === 1) {
      // Curved crimson bell pepper strips (arched torus segment!)
      const pg = new THREE.TorusGeometry(0.02, 0.0042, 7, 10, Math.PI * 0.55);
      pg.scale(1.0, 1.0, 1.6);
      pg.rotateX(Math.PI / 2 + rx * 0.6);
      pg.rotateY(ry);
      pg.rotateZ(rz * 0.6);
      pg.translate(px, py + 0.005, pz);
      redPepperGeos.push(pg);
    } else if (bucket === 2) {
      // Broccoli florets (multi-bud cluster + tender stalk)
      const stalk = new THREE.CylinderGeometry(0.0045, 0.006, 0.014, 7);
      stalk.translate(0, -0.006, 0);
      const crownA = new THREE.SphereGeometry(0.012, 10, 8);
      crownA.scale(1.15, 0.78, 1.08);
      crownA.translate(0, 0.005, 0);
      const crownB = new THREE.SphereGeometry(0.0085, 8, 6);
      crownB.translate(0.007, 0.004, 0.004);
      for (const part of [stalk, crownA, crownB]) {
        part.rotateX(rx * 0.5);
        part.rotateY(ry);
        part.rotateZ(rz * 0.5);
        part.translate(px, py + 0.007, pz);
        broccoliGeos.push(part);
      }
    } else if (bucket === 3) {
      // Sliced cremini mushrooms (rounded cap + short stipe)
      const cap = new THREE.SphereGeometry(0.0145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
      cap.scale(1.15, 0.66, 0.78);
      cap.rotateX(rx);
      cap.rotateY(ry);
      cap.translate(px, py + 0.004, pz);
      mushroomGeos.push(cap);
    } else if (bucket === 4) {
      // Golden sweet corn kernels & yellow pepper dices
      const kg = new THREE.SphereGeometry(0.0078, 8, 6);
      kg.scale(1.22, 0.72, 0.92);
      kg.translate(px, py + 0.004, pz);
      yellowCornGeos.push(kg);
    } else {
      // Fresh emerald sliced scallion rings scattered over the top
      const sc = new THREE.TorusGeometry(0.0052, 0.0018, 6, 10);
      sc.rotateX(Math.PI / 2 + rx * 0.5);
      sc.rotateY(ry);
      sc.translate(px, py + 0.012, pz);
      scallionGeos.push(sc);
    }
  }

  // Rich recessed dark soy-sesame glossy glaze sitting cleanly on the pan bottom
  const oilGeo = new THREE.CylinderGeometry(0.106, 0.097, 0.0025, 36);
  oilGeo.translate(0, 0.0105, 0);
  const oilMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#3b1d09'),
    roughness: 0.08,
    clearcoat: 1.0,
    metalness: 0.05,
  });
  const carrotMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#ec741e'), roughness: 0.28, clearcoat: 0.48 });
  const pepperMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#d22620'), roughness: 0.22, clearcoat: 0.62 });
  const broccoliMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#276e2c'), roughness: 0.74, metalness: 0.02 });
  const mushroomMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#9e8268'), roughness: 0.58, metalness: 0.02 });
  const cornMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#f4c42a'), roughness: 0.26, clearcoat: 0.54 });
  const scallionMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#5cb83b'), roughness: 0.34, clearcoat: 0.35 });
  disposables.push(oilGeo, oilMat, carrotMat, pepperMat, broccoliMat, mushroomMat, cornMat, scallionMat);

  const oilMesh = new THREE.Mesh(oilGeo, oilMat);
  const carrotMesh = new THREE.Mesh(mergeParts(carrotGeos, disposables), carrotMat);
  const pepperMesh = new THREE.Mesh(mergeParts(redPepperGeos, disposables), pepperMat);
  const broccoliMesh = new THREE.Mesh(mergeParts(broccoliGeos, disposables), broccoliMat);
  const mushroomMesh = new THREE.Mesh(mergeParts(mushroomGeos, disposables), mushroomMat);
  const cornMesh = new THREE.Mesh(mergeParts(yellowCornGeos, disposables), cornMat);
  const scallionMesh = new THREE.Mesh(mergeParts(scallionGeos, disposables), scallionMat);
  for (const m of [carrotMesh, pepperMesh, broccoliMesh, mushroomMesh, cornMesh, scallionMesh]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  veggieLayer.add(oilMesh, carrotMesh, pepperMesh, broccoliMesh, mushroomMesh, cornMesh, scallionMesh);

  tagInteractivePart(veggieLayer, {
    partId: 'food_stirfry_medley',
    label: 'Garden Veggie Stir-Fry Medley',
    roleSummary: 'High-heat seared carrots, bell peppers, broccoli florets, mushrooms, and sweet corn in cast iron.',
    materialSpec: 'Seasoned matte cast iron (roughness 0.72) + sesame-glazed crisp vegetables',
    loadOrRatingSpec: '290 kcal · live Maillard blister caramelization & wok toss',
    proceduralGeometryNote: '5 merged deterministic `hash01` ingredient meshes inside a `LatheGeometry` cast-iron skillet keeping total draw calls <= 8.',
    realWorldMechanismNote: 'High radiant mass in cast iron prevents temperature drop when cold vegetables hit the oil, creating wok-hei caramelization instead of steaming.',
    joint: {
      jointId: 'stirfry_sear_toss',
      kind: 'slide',
      axis: [0, 1, 0],
      pivotLocal: [0, 0.03, 0],
      minLimit: 0,
      maxLimit: 1,
      currentValue: sear01,
      recipeParamKey: 'searLevel01',
      dispatchActionId: 'food_dish_primary',
      actionLabel: 'Sear & Toss (+25%)',
    },
  });
  root.add(veggieLayer);

  const vrmAnchors: VrmAnchor[] = [
    { id: 'skillet_handle_r', role: 'hand_grip_r', occupant: 'rider', position: [0.185, 0.056, 0], rotationEuler: [0, 0, 0] },
    { id: 'skillet_helper_l', role: 'hand_grip_l', occupant: 'rider', position: [-0.135, 0.048, 0], rotationEuler: [0, 0, 0] },
    { id: 'skillet_look', role: 'look_target', position: [0, 0.038, 0], rotationEuler: [0, 0, 0] },
  ];

  const syncVisuals = () => {
    const darken = 1 - sear01 * 0.34;
    carrotMat.color.set('#ec741e').multiplyScalar(darken);
    pepperMat.color.set('#d22620').multiplyScalar(darken);
    broccoliMat.color.set('#2f7c33').multiplyScalar(0.95 - sear01 * 0.28);
    mushroomMat.color.set('#9a7b60').multiplyScalar(0.95 - sear01 * 0.42);
    cornMat.color.set('#f4c42a').multiplyScalar(1 - sear01 * 0.25);

    const remScale = bitesTaken >= 5 ? 0.28 : 1 - bitesTaken * 0.13;
    veggieLayer.scale.set(remScale, Math.max(0.45, remScale), remScale);
  };
  syncVisuals();

  const interactiveBridge: AssetInteractiveBridge = {
    getState: () =>
      makeCulinaryDishSnapshot({
        dishId: 'food_garden_veggie_stirfry',
        styleLabel: 'Cast-Iron Skillet',
        cook01: sear01,
        garnishActive: sear01 >= 0.25,
        bitesTaken,
        lastEvent,
      }),
    dispatchAction: (action: string) => {
      if (action === 'food_dish_primary') {
        sear01 = sear01 >= 0.95 ? 0.05 : Math.min(1, Number((sear01 + 0.25).toFixed(2)));
        tossAnim01 = 1;
        foleySynth.triggerImpact(1.8, 0.5, { profile: 'metal_clang', baseFreqHz: 340, resonance: 0.22, decaySec: 0.14 });
        lastEvent = `Tossed skillet — sear at ${Math.round(sear01 * 100)}% (${computeRoastStageLabel(sear01)}).`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_dish_secondary' || action === 'food_take_bite') {
        bitesTaken = bitesTaken >= 5 ? 0 : bitesTaken + 1;
        lastEvent = bitesTaken === 0 ? 'Skillet refilled with fresh garden veggies.' : `Served scoop ${bitesTaken}/5.`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_reset_fresh') {
        sear01 = 0.25;
        bitesTaken = 0;
        lastEvent = 'Fresh garden vegetables loaded in skillet.';
        syncVisuals();
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, _elapsed, explodeM) => {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      tossAnim01 = Math.max(0, tossAnim01 - safeDt * 2.8);
      const hop = Math.sin(tossAnim01 * Math.PI) * 0.036;
      veggieLayer.position.y = explodeM * 0.26 + hop;
      veggieLayer.rotation.z = Math.sin(tossAnim01 * Math.PI * 2) * 0.08;
      root.userData.isAnimating = tossAnim01 > 0.01;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 3. ARTISAN BERRY & ORCHARD FRUIT PARFAIT BOWL (`food_berry_fruit_parfait`)
 * Fluted matte stoneware coupe bowl filled with velvety Greek yogurt, toasted oat granola ring,
 * sliced strawberries, plump blueberries, banana coins, mango cubes, golden honey drizzle & mint.
 */
export function buildBerryFruitParfaitAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;
  let honeyOn = (gp.honeyDrizzle ?? 1) >= 0.5;
  let bitesTaken = 0;
  let lastEvent = 'Orchard berry & Greek yogurt parfait — drizzle wildflower honey or take a spoonful.';

  const root = new THREE.Group();
  root.name = 'FoodBerryFruitParfaitRoot';

  // Deep artisan ceramic breakfast bowl grounded at y = 0
  const bowlProfile: Array<[number, number]> = [
    [0.001, 0.0],
    [0.058, 0.0],
    [0.068, 0.012],
    [0.098, 0.048],
    [0.104, 0.072],
    [0.098, 0.075],
    [0.092, 0.066],
    [0.064, 0.016],
    [0.001, 0.014],
  ];
  const bowlGeo = createLatheVesselGeometry(bowlProfile, 36, disposables);
  const bowlTex = createStonewareTexture(recipe.seed + 41, '#d8dfd8', disposables);
  const bowlMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: bowlTex ?? null,
    roughness: 0.3,
    metalness: 0.02,
    clearcoat: 0.55,
  });
  disposables.push(bowlMat);
  const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat);
  bowlMesh.name = 'SageStonewareParfaitBowl';
  bowlMesh.castShadow = true;
  bowlMesh.receiveShadow = true;
  root.add(bowlMesh);

  const parfaitLayer = new THREE.Group();
  parfaitLayer.name = 'ParfaitFruitToppingsLayer';

  // Velvety Greek Yogurt bed with soft swirl dome
  const yogurtGeo = new THREE.CylinderGeometry(0.091, 0.068, 0.042, 28);
  yogurtGeo.translate(0, 0.042, 0);
  const yogurtMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#fcf9f2'),
    roughness: 0.24,
    clearcoat: 0.52,
    clearcoatRoughness: 0.2,
  });
  disposables.push(yogurtGeo, yogurtMat);
  const yogurtMesh = new THREE.Mesh(yogurtGeo, yogurtMat);
  yogurtMesh.receiveShadow = true;
  parfaitLayer.add(yogurtMesh);

  // Fruit clusters (merged by material for crisp colors & <= 9 draw calls)
  const strawberryGeos: THREE.BufferGeometry[] = [];
  const blueberryGeos: THREE.BufferGeometry[] = [];
  const bananaGeos: THREE.BufferGeometry[] = [];
  const mangoGeos: THREE.BufferGeometry[] = [];
  const granolaGeos: THREE.BufferGeometry[] = [];
  const mintGeos: THREE.BufferGeometry[] = [];

  // 7 glossy ruby strawberries fanned on the left arc
  for (let i = 0; i < 7; i++) {
    const a = -2.4 + (i / 6) * 1.85;
    const rad = 0.056;
    const sg = new THREE.ConeGeometry(0.014, 0.028, 12);
    sg.scale(1, 0.9, 0.72);
    sg.rotateZ(Math.PI * 0.42);
    sg.rotateY(-a);
    sg.translate(Math.cos(a) * rad, 0.068 + (i % 2) * 0.003, Math.sin(a) * rad);
    strawberryGeos.push(sg);
  }

  // 14 plump blueberries nestled in the front-center pocket
  for (let i = 0; i < 14; i++) {
    const a = 0.55 + hash01(i * 2, recipe.seed + 51) * 1.45;
    const rad = 0.022 + hash01(i * 2 + 1, recipe.seed + 55) * 0.055;
    const bg = new THREE.SphereGeometry(0.0072 + hash01(i, recipe.seed + 59) * 0.0018, 10, 8);
    bg.scale(1, 0.85, 1);
    bg.translate(Math.cos(a) * rad, 0.067 + hash01(i, recipe.seed + 63) * 0.006, Math.sin(a) * rad);
    blueberryGeos.push(bg);
  }

  // 6 creamy banana coins on the right arc
  for (let i = 0; i < 6; i++) {
    const a = -0.3 + (i / 5) * 1.05;
    const rad = 0.058;
    const ban = new THREE.CylinderGeometry(0.014, 0.014, 0.0055, 14);
    ban.rotateZ(-0.24);
    ban.rotateY(-a);
    ban.translate(Math.cos(a) * rad, 0.066 + (i % 2) * 0.002, Math.sin(a) * rad);
    bananaGeos.push(ban);
  }

  // 8 diced golden mango cubes near the crown
  for (let i = 0; i < 8; i++) {
    const a = -0.95 + hash01(i * 3, recipe.seed + 71) * 1.1;
    const rad = 0.015 + hash01(i * 3 + 1, recipe.seed + 73) * 0.042;
    const mg = new THREE.BoxGeometry(0.013, 0.011, 0.013);
    mg.rotateY(hash01(i, recipe.seed + 77) * Math.PI);
    mg.rotateX(0.18);
    mg.translate(Math.cos(a) * rad, 0.068, Math.sin(a) * rad);
    mangoGeos.push(mg);
  }

  // 22 toasted oat & almond granola clusters along the back crescent
  for (let i = 0; i < 22; i++) {
    const a = 2.0 + hash01(i * 2, recipe.seed + 81) * 1.6;
    const rad = 0.025 + hash01(i * 2 + 1, recipe.seed + 83) * 0.056;
    const gg = new THREE.DodecahedronGeometry(0.0055 + hash01(i, recipe.seed + 87) * 0.0035, 0);
    gg.translate(Math.cos(a) * rad, 0.065 + hash01(i, recipe.seed + 89) * 0.006, Math.sin(a) * rad);
    granolaGeos.push(gg);
  }

  // 3 fresh mint garnish leaves at the center
  for (let m = 0; m < 3; m++) {
    const lg = createHerbLeafGeometry(0.028, 0.018);
    lg.rotateX(-0.42);
    lg.rotateY((m / 3) * Math.PI * 2 + 0.3);
    lg.translate(0, 0.074, 0);
    mintGeos.push(lg);
  }

  const strawberryMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#c81e2c'), roughness: 0.22, clearcoat: 0.72 });
  const blueberryMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#324472'), roughness: 0.36, clearcoat: 0.35 });
  const bananaMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#f4e2a4'), roughness: 0.56 });
  const mangoMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#f5a61c'), roughness: 0.24, clearcoat: 0.68 });
  const granolaMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#a46a34'), roughness: 0.86 });
  const mintMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#2d8a46'), roughness: 0.65, side: THREE.DoubleSide });
  disposables.push(strawberryMat, blueberryMat, bananaMat, mangoMat, granolaMat, mintMat);

  parfaitLayer.add(
    new THREE.Mesh(mergeParts(strawberryGeos, disposables), strawberryMat),
    new THREE.Mesh(mergeParts(blueberryGeos, disposables), blueberryMat),
    new THREE.Mesh(mergeParts(bananaGeos, disposables), bananaMat),
    new THREE.Mesh(mergeParts(mangoGeos, disposables), mangoMat),
    new THREE.Mesh(mergeParts(granolaGeos, disposables), granolaMat),
    new THREE.Mesh(mergeParts(mintGeos, disposables), mintMat),
  );
  parfaitLayer.children.forEach((c) => {
    c.castShadow = true;
    c.receiveShadow = true;
  });

  // Golden Wildflower Honey Ribbon Drizzle (toggleable)
  const honeyPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const x = -0.068 + t * 0.136;
    const z = Math.sin(t * Math.PI * 5) * 0.036;
    honeyPts.push(new THREE.Vector3(x, 0.074 - Math.abs(x) * 0.06, z));
  }
  const honeyGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(honeyPts), 44, 0.002, 6, false);
  const honeyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e29a18'),
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  disposables.push(honeyGeo, honeyMat);
  const honeyMesh = new THREE.Mesh(honeyGeo, honeyMat);
  honeyMesh.name = 'WildflowerHoneyDrizzle';
  honeyMesh.visible = honeyOn;
  parfaitLayer.add(honeyMesh);

  tagInteractivePart(parfaitLayer, {
    partId: 'food_parfait_fruit_crown',
    label: 'Orchard Berry, Mango & Granola Parfait',
    roleSummary: 'Layered Greek yogurt breakfast bowl topped with 4 fresh fruits, toasted oat granola, and honey.',
    materialSpec: 'Glossy cut fruit & amber honey (roughness 0.08–0.24) vs. toasted matte granola (0.86)',
    loadOrRatingSpec: '340 kcal base · 16g protein · +60 kcal wildflower honey',
    proceduralGeometryNote: 'Lathe coupe bowl with 6 merged deterministic fruit/granola clusters and curved `TubeGeometry` honey stream.',
    realWorldMechanismNote: 'Keeping crisp granola clustered on one side preserves its crunch against the moisture of strained Greek yogurt.',
    joint: {
      jointId: 'parfait_honey_toggle',
      kind: 'slide',
      axis: [0, 1, 0],
      pivotLocal: [0, 0.07, 0],
      minLimit: 0,
      maxLimit: 1,
      currentValue: honeyOn ? 1 : 0,
      recipeParamKey: 'honeyDrizzle',
      dispatchActionId: 'food_dish_primary',
      actionLabel: 'Toggle Wildflower Honey',
    },
  });
  root.add(parfaitLayer);

  const vrmAnchors: VrmAnchor[] = [
    { id: 'parfait_hand_l', role: 'hand_grip_l', occupant: 'rider', position: [-0.098, 0.048, 0], rotationEuler: [0, 0, 0] },
    { id: 'parfait_hand_r', role: 'hand_grip_r', occupant: 'rider', position: [0.098, 0.048, 0], rotationEuler: [0, 0, 0] },
    { id: 'parfait_look', role: 'look_target', position: [0, 0.065, 0], rotationEuler: [0, 0, 0] },
  ];

  const syncVisuals = () => {
    honeyMesh.visible = honeyOn;
    const remScale = bitesTaken >= 5 ? 0.35 : 1 - bitesTaken * 0.12;
    parfaitLayer.scale.set(remScale, Math.max(0.55, remScale), remScale);
  };
  syncVisuals();

  const interactiveBridge: AssetInteractiveBridge = {
    getState: () =>
      makeCulinaryDishSnapshot({
        dishId: 'food_berry_fruit_parfait',
        styleLabel: 'Greek Yogurt & Orchard Fruit',
        cook01: 0,
        garnishActive: honeyOn,
        bitesTaken,
        lastEvent,
      }),
    dispatchAction: (action: string) => {
      if (action === 'food_dish_primary') {
        honeyOn = !honeyOn;
        lastEvent = honeyOn ? 'Drizzled golden wildflower honey over fruit & granola.' : 'Wildflower honey removed.';
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_dish_secondary' || action === 'food_take_bite') {
        bitesTaken = bitesTaken >= 5 ? 0 : bitesTaken + 1;
        foleySynth.triggerImpact(1.2, 0.3, { profile: 'hollow_wood', baseFreqHz: 1120, resonance: 0.25, decaySec: 0.09 });
        lastEvent = bitesTaken === 0 ? 'Fresh berry parfait bowl served.' : `Spoonful ${bitesTaken}/5 enjoyed!`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_reset_fresh') {
        bitesTaken = 0;
        honeyOn = true;
        lastEvent = 'Fresh orchard parfait bowl plated.';
        syncVisuals();
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      parfaitLayer.position.y = explodeM * 0.22;
      honeyMesh.position.y = explodeM * 0.12;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 4. SMASHED AVOCADO & HEIRLOOM TOMATO SOURDOUGH TOAST (`food_avocado_toast`)
 * Reuses our exact toaster-compatible `buildProceduralBreadSliceMesh` Country Sourdough slice
 * plated flat on speckled stoneware, crowned with chunky smashed avocado, halved cherry tomatoes,
 * microgreens, flaky sea salt, and a toggleable soft-poached egg!
 */
export function buildAvocadoToastAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;
  let toast01 = Math.max(0, Math.min(1, gp.toastLevel01 ?? 0.56));
  let poachedEggOn = (gp.poachedEgg ?? 1) >= 0.5;
  let bitesTaken = 0;
  let lastEvent = 'Toasted Country Sourdough with smashed avocado, cherry tomatoes & soft-poached egg.';

  const root = new THREE.Group();
  root.name = 'FoodAvocadoToastRoot';

  // Flat-rimmed ceramic cafe brunch plate grounded at y = 0
  const plateProfile: Array<[number, number]> = [
    [0.001, 0.0],
    [0.088, 0.0],
    [0.094, 0.006],
    [0.126, 0.016],
    [0.129, 0.021],
    [0.122, 0.022],
    [0.09, 0.01],
    [0.001, 0.009],
  ];
  const plateGeo = createLatheVesselGeometry(plateProfile, 36, disposables);
  const plateTex = createStonewareTexture(recipe.seed + 91, '#ede8de', disposables);
  const plateMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: plateTex ?? null,
    roughness: 0.25,
    clearcoat: 0.58,
  });
  disposables.push(plateMat);
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.name = 'CeramicCafeBrunchPlate';
  plateMesh.castShadow = true;
  plateMesh.receiveShadow = true;
  root.add(plateMesh);

  // Reused toaster-compatible Country Sourdough slice laid flat on the plate!
  const toastStack = new THREE.Group();
  toastStack.name = 'AvocadoToastAssembly';

  const sliceInst = buildProceduralBreadSliceMesh(
    {
      seed: recipe.seed + 3,
      style: 'country_sourdough',
      thicknessM: 0.02,
      frontToast01: toast01,
      backToast01: toast01,
      spread: 'none',
      butterMelt01: 0,
      bitesTaken: 0,
      includeButterPat: false,
    },
    disposables,
  );
  sliceInst.group.rotation.x = -Math.PI / 2;
  sliceInst.group.position.set(0, 0.0195, 0.057);
  toastStack.add(sliceInst.group);

  // Chunky Smashed Hass Avocado spread layer + fanned slices
  const avoGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) {
    const gx = (hash01(i * 2, recipe.seed + 101) - 0.5) * 0.082;
    const gz = (hash01(i * 2 + 1, recipe.seed + 103) - 0.5) * 0.078;
    const blob = new THREE.SphereGeometry(0.018 + hash01(i, recipe.seed + 107) * 0.007, 10, 8);
    blob.scale(1.2, 0.34, 1.15);
    blob.translate(gx, 0.032 + hash01(i, recipe.seed + 109) * 0.004, gz);
    avoGeos.push(blob);
  }
  const avoMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7ca236'),
    roughness: 0.62,
    metalness: 0.02,
  });
  disposables.push(avoMat);
  const avoMesh = new THREE.Mesh(mergeParts(avoGeos, disposables), avoMat);
  avoMesh.name = 'SmashedHassAvocado';
  avoMesh.castShadow = true;
  avoMesh.receiveShadow = true;
  toastStack.add(avoMesh);

  // 6 Halved Ruby Cherry Tomatoes + Chili Flakes + Microgreen Sprouts
  const cherryGeos: THREE.BufferGeometry[] = [];
  const herbGeos: THREE.BufferGeometry[] = [];
  const cherryOffsets: Array<[number, number]> = [
    [-0.032, -0.022],
    [0.031, -0.025],
    [-0.036, 0.018],
    [0.034, 0.016],
    [0.004, -0.036],
    [-0.006, 0.034],
  ];
  for (let i = 0; i < cherryOffsets.length; i++) {
    const [cx, cz] = cherryOffsets[i];
    const cg = new THREE.SphereGeometry(0.0115, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    cg.rotateX(Math.PI);
    cg.rotateZ((hash01(i, recipe.seed + 121) - 0.5) * 0.45);
    cg.translate(cx, 0.044, cz);
    cherryGeos.push(cg);

    const lg = createHerbLeafGeometry(0.022, 0.012);
    lg.rotateY(hash01(i, recipe.seed + 127) * Math.PI * 2);
    lg.translate(cx * 0.72, 0.041, cz * 0.72);
    herbGeos.push(lg);
  }

  const cherryMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#cf241f'), roughness: 0.18, clearcoat: 0.78 });
  const microMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#3b8a36'), roughness: 0.7, side: THREE.DoubleSide });
  disposables.push(cherryMat, microMat);
  const cherryMesh = new THREE.Mesh(mergeParts(cherryGeos, disposables), cherryMat);
  const microMesh = new THREE.Mesh(mergeParts(herbGeos, disposables), microMat);
  cherryMesh.castShadow = true;
  toastStack.add(cherryMesh, microMesh);

  // Toggleable Soft-Poached Egg (silky albumen skirt + glossy golden yolk dome)
  const eggGroup = new THREE.Group();
  eggGroup.name = 'SoftPoachedEggCrown';
  const whiteGeo = new THREE.SphereGeometry(0.026, 18, 12);
  whiteGeo.scale(1.18, 0.36, 1.05);
  whiteGeo.translate(0, 0.042, 0);
  const yolkGeo = new THREE.SphereGeometry(0.0135, 16, 12);
  yolkGeo.scale(1.0, 0.65, 1.0);
  yolkGeo.translate(0, 0.05, 0);
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#fbfaf6'), roughness: 0.22, clearcoat: 0.65 });
  const yolkMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#f59e0b'), roughness: 0.1, clearcoat: 1.0 });
  disposables.push(whiteGeo, yolkGeo, whiteMat, yolkMat);
  const whiteMesh = new THREE.Mesh(whiteGeo, whiteMat);
  const yolkMesh = new THREE.Mesh(yolkGeo, yolkMat);
  whiteMesh.castShadow = true;
  yolkMesh.castShadow = true;
  eggGroup.add(whiteMesh, yolkMesh);
  eggGroup.visible = poachedEggOn;
  toastStack.add(eggGroup);

  tagInteractivePart(toastStack, {
    partId: 'food_avocado_toast_crown',
    label: 'Smashed Avocado & Sourdough Toast',
    roleSummary: 'Country sourdough toast built on the exact toaster-compatible bread slice mesh, topped with smashed avocado & poached egg.',
    materialSpec: 'Toasted open-crumb sourdough + velvety Hass avocado + glossy poached yolk (roughness 0.10)',
    loadOrRatingSpec: '310 kcal base · +72 kcal soft-poached egg (15g protein)',
    proceduralGeometryNote: 'Reuses `buildProceduralBreadSliceMesh` with live Maillard toast browning underneath merged avocado & halved cherry tomatoes.',
    realWorldMechanismNote: 'Toasting sturdy country sourdough to ~55% Maillard crispness creates a rigid moisture barrier so mashed avocado never makes the crumb soggy.',
    joint: {
      jointId: 'avocado_toast_egg_toggle',
      kind: 'slide',
      axis: [0, 1, 0],
      pivotLocal: [0, 0.048, 0],
      minLimit: 0,
      maxLimit: 1,
      currentValue: poachedEggOn ? 1 : 0,
      recipeParamKey: 'poachedEgg',
      dispatchActionId: 'food_dish_secondary',
      actionLabel: 'Toggle Soft-Poached Egg',
    },
  });
  root.add(toastStack);

  const vrmAnchors: VrmAnchor[] = [
    { id: 'avotoast_hand_r', role: 'hand_grip_r', occupant: 'rider', position: [0.12, 0.022, 0], rotationEuler: [0, 0, 0] },
    { id: 'avotoast_look', role: 'look_target', position: [0, 0.045, 0], rotationEuler: [0, 0, 0] },
  ];

  const syncVisuals = () => {
    sliceInst.setToastLevels(toast01, toast01);
    eggGroup.visible = poachedEggOn;
    const remScale = bitesTaken >= 4 ? 0.25 : 1 - bitesTaken * 0.15;
    toastStack.scale.set(remScale, Math.max(0.5, remScale), remScale);
  };
  syncVisuals();

  const interactiveBridge: AssetInteractiveBridge = {
    getState: () =>
      makeCulinaryDishSnapshot({
        dishId: 'food_avocado_toast',
        styleLabel: poachedEggOn ? 'Sourdough + Poached Egg' : 'Vegan Sourdough',
        cook01: toast01,
        garnishActive: poachedEggOn,
        bitesTaken,
        lastEvent,
      }),
    dispatchAction: (action: string) => {
      if (action === 'food_dish_primary') {
        toast01 = toast01 >= 0.94 ? 0.1 : Math.min(1, Number((toast01 + 0.25).toFixed(2)));
        lastEvent = `Sourdough toasted to ${Math.round(toast01 * 100)}% (${computeRoastStageLabel(toast01)}).`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_dish_secondary') {
        poachedEggOn = !poachedEggOn;
        lastEvent = poachedEggOn ? 'Crowned with a warm soft-poached egg (+6g protein).' : 'Removed poached egg (plant-based avocado toast).';
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_take_bite') {
        bitesTaken = bitesTaken >= 4 ? 0 : bitesTaken + 1;
        foleySynth.triggerImpact(1.7, 0.4, { profile: 'hollow_wood', baseFreqHz: 600, resonance: 0.28, decaySec: 0.1 });
        lastEvent = bitesTaken === 0 ? 'Fresh Avocado Toast served.' : `Crunch! Bite ${bitesTaken}/4 taken.`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_reset_fresh') {
        toast01 = 0.56;
        poachedEggOn = true;
        bitesTaken = 0;
        lastEvent = 'Fresh Avocado Toast replenished.';
        syncVisuals();
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      toastStack.position.y = explodeM * 0.18;
      eggGroup.position.y = explodeM * 0.16;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 5. AUTUMN ROASTED ROOT & SQUASH MEDLEY (`food_roasted_harvest_medley`)
 * Enameled cast-iron roasting dish filled with caramelized butternut squash cubes,
 * roasted sweet potato wedges, heirloom carrots, red onion petals, whole roasted garlic bulb,
 * sweet corn rounds, and fragrant rosemary sprigs.
 */
export function buildRoastedHarvestMedleyAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;
  let roast01 = Math.max(0, Math.min(1, gp.roastLevel01 ?? 0.58));
  let bitesTaken = 0;
  let lastEvent = 'Enameled Dutch-oven harvest roast — caramelize further or serve a hearty scoop.';

  const root = new THREE.Group();
  root.name = 'FoodRoastedHarvestMedleyRoot';

  // Oval-inspired Enameled Cast-Iron Braiser Dish (glossy deep sage/burgundy exterior + cream interior)
  const panOuterProfile: Array<[number, number]> = [
    [0.001, 0.0],
    [0.108, 0.0],
    [0.128, 0.016],
    [0.136, 0.052],
    [0.142, 0.056],
    [0.132, 0.057],
    [0.123, 0.018],
    [0.104, 0.011],
    [0.001, 0.011],
  ];
  const dishBody = new THREE.LatheGeometry(
    panOuterProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    36,
  );
  dishBody.scale(1.16, 1, 0.88);
  const handleL = new THREE.TorusGeometry(0.02, 0.0055, 8, 16, Math.PI);
  handleL.rotateZ(Math.PI / 2);
  handleL.translate(-0.162, 0.048, 0);
  const handleR = new THREE.TorusGeometry(0.02, 0.0055, 8, 16, Math.PI);
  handleR.rotateZ(-Math.PI / 2);
  handleR.translate(0.162, 0.048, 0);
  const dishGeo = mergeParts([dishBody, handleL, handleR], disposables);

  const enamelColor = Math.round(gp.enamelFinish ?? 0) === 1 ? '#29574b' : '#8f2424';
  const dishMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(enamelColor),
    roughness: 0.18,
    metalness: 0.14,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
  });
  disposables.push(dishMat);
  const dishMesh = new THREE.Mesh(dishGeo, dishMat);
  dishMesh.name = 'EnameledCastIronRoaster';
  dishMesh.castShadow = true;
  dishMesh.receiveShadow = true;
  root.add(dishMesh);

  // Cream interior ceramic liner disc so roasted veggies pop vividly
  const linerGeo = new THREE.CylinderGeometry(0.118, 0.105, 0.004, 30);
  linerGeo.scale(1.14, 1, 0.86);
  linerGeo.translate(0, 0.013, 0);
  const linerMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#f1ead8'), roughness: 0.28, clearcoat: 0.45 });
  disposables.push(linerGeo, linerMat);
  const linerMesh = new THREE.Mesh(linerGeo, linerMat);
  linerMesh.receiveShadow = true;
  root.add(linerMesh);

  const roastLayer = new THREE.Group();
  roastLayer.name = 'RoastedRootHarvestLayer';

  const squashGeos: THREE.BufferGeometry[] = [];
  const sweetPotGeos: THREE.BufferGeometry[] = [];
  const onionGeos: THREE.BufferGeometry[] = [];
  const cornRoundGeos: THREE.BufferGeometry[] = [];
  const garlicGeos: THREE.BufferGeometry[] = [];
  const herbGeos: THREE.BufferGeometry[] = [];

  for (let i = 0; i < 34; i++) {
    const a = hash01(i * 3, recipe.seed + 201) * Math.PI * 2;
    const rad = Math.sqrt(hash01(i * 3 + 1, recipe.seed + 205)) * 0.098;
    const px = Math.cos(a) * rad * 1.12;
    const pz = Math.sin(a) * rad * 0.82;
    const py = 0.022 + (1 - rad / 0.11) * 0.022 + hash01(i * 3 + 2, recipe.seed + 209) * 0.01;
    const rx = (hash01(i, recipe.seed + 211) - 0.5) * 0.9;
    const ry = hash01(i, recipe.seed + 213) * Math.PI * 2;

    const bucket = i % 4;
    if (bucket === 0) {
      // Butternut squash chunks
      const sq = new THREE.BoxGeometry(0.024, 0.018, 0.022);
      sq.rotateX(rx);
      sq.rotateY(ry);
      sq.translate(px, py, pz);
      squashGeos.push(sq);
    } else if (bucket === 1) {
      // Sweet potato wedges & thick heirloom carrot batons
      const sp = new THREE.CylinderGeometry(0.011, 0.015, 0.036, 8);
      sp.rotateZ(Math.PI * 0.45);
      sp.rotateY(ry);
      sp.translate(px, py, pz);
      sweetPotGeos.push(sp);
    } else if (bucket === 2) {
      // Roasted purple-red onion petals
      const on = new THREE.SphereGeometry(0.018, 10, 8, 0, Math.PI, 0, Math.PI * 0.55);
      on.rotateX(rx);
      on.rotateY(ry);
      on.translate(px, py + 0.004, pz);
      onionGeos.push(on);
    } else {
      // Sweet corn cobettes / thick rounds
      const cn = new THREE.CylinderGeometry(0.017, 0.017, 0.024, 14);
      cn.rotateX(0.6 + rx * 0.4);
      cn.rotateY(ry);
      cn.translate(px, py + 0.006, pz);
      cornRoundGeos.push(cn);
    }
  }

  // Centerpiece halved whole roasted garlic bulb (6 cloves clustered)
  for (let c = 0; c < 6; c++) {
    const ca = (c / 6) * Math.PI * 2;
    const clove = new THREE.SphereGeometry(0.009, 10, 8);
    clove.scale(0.85, 1.25, 0.85);
    clove.translate(Math.cos(ca) * 0.011, 0.046, Math.sin(ca) * 0.011);
    garlicGeos.push(clove);
  }

  // 2 Rosemary sprigs draped across the top
  for (let s = 0; s < 2; s++) {
    const sign = s === 0 ? 1 : -1;
    for (let n = 0; n < 7; n++) {
      const needle = createHerbLeafGeometry(0.018, 0.0045);
      needle.rotateY(sign * (0.4 + n * 0.35));
      needle.translate(-0.04 * sign + n * 0.012 * sign, 0.052, (n % 2 === 0 ? 0.014 : -0.014) + s * 0.01);
      herbGeos.push(needle);
    }
  }

  const squashMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#ee9322'), roughness: 0.36, clearcoat: 0.35 });
  const sweetPotMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#d45b20'), roughness: 0.42, clearcoat: 0.3 });
  const onionMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#8e325c'), roughness: 0.32, clearcoat: 0.48 });
  const cornMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#f4c42a'), roughness: 0.34, clearcoat: 0.42 });
  const garlicMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#e8d9b4'), roughness: 0.66 });
  const herbMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#356838'), roughness: 0.72, side: THREE.DoubleSide });
  disposables.push(squashMat, sweetPotMat, onionMat, cornMat, garlicMat, herbMat);

  roastLayer.add(
    new THREE.Mesh(mergeParts(squashGeos, disposables), squashMat),
    new THREE.Mesh(mergeParts(sweetPotGeos, disposables), sweetPotMat),
    new THREE.Mesh(mergeParts(onionGeos, disposables), onionMat),
    new THREE.Mesh(mergeParts(cornRoundGeos, disposables), cornMat),
    new THREE.Mesh(mergeParts(garlicGeos, disposables), garlicMat),
    new THREE.Mesh(mergeParts(herbGeos, disposables), herbMat),
  );
  roastLayer.children.forEach((c) => {
    c.castShadow = true;
    c.receiveShadow = true;
  });

  tagInteractivePart(roastLayer, {
    partId: 'food_harvest_roast_medley',
    label: 'Autumn Roasted Root & Squash Medley',
    roleSummary: 'Oven-caramelized butternut squash, sweet potato, red onion, sweet corn, and roasted garlic in an enameled braiser.',
    materialSpec: 'Glossy vitrified enamel roaster (roughness 0.18) + herb-glazed roasted roots',
    loadOrRatingSpec: '365 kcal base · live caramelization slider from Fresh Crisp to Deep Charred Sear',
    proceduralGeometryNote: 'Oval-scaled `LatheGeometry` enameled roaster with dual `TorusGeometry` loop handles and 6 merged vegetable groups.',
    realWorldMechanismNote: 'Roasting dense root vegetables at 220°C converts complex starches into sweet caramelized sugars along exposed corners.',
    joint: {
      jointId: 'harvest_roast_caramelize',
      kind: 'slide',
      axis: [0, 1, 0],
      pivotLocal: [0, 0.04, 0],
      minLimit: 0,
      maxLimit: 1,
      currentValue: roast01,
      recipeParamKey: 'roastLevel01',
      dispatchActionId: 'food_dish_primary',
      actionLabel: 'Caramelize (+25%)',
    },
  });
  root.add(roastLayer);

  const vrmAnchors: VrmAnchor[] = [
    { id: 'roaster_handle_l', role: 'hand_grip_l', occupant: 'rider', position: [-0.165, 0.05, 0], rotationEuler: [0, 0, 0] },
    { id: 'roaster_handle_r', role: 'hand_grip_r', occupant: 'rider', position: [0.165, 0.05, 0], rotationEuler: [0, 0, 0] },
    { id: 'roaster_look', role: 'look_target', position: [0, 0.05, 0], rotationEuler: [0, 0, 0] },
  ];

  const syncVisuals = () => {
    const shade = 1 - roast01 * 0.36;
    squashMat.color.set('#ee9322').multiplyScalar(shade);
    sweetPotMat.color.set('#d45b20').multiplyScalar(shade);
    onionMat.color.set('#8e325c').multiplyScalar(1 - roast01 * 0.3);
    cornMat.color.set('#f4c42a').multiplyScalar(1 - roast01 * 0.25);
    garlicMat.color.set('#e8d9b4').multiplyScalar(1 - roast01 * 0.28);
    const remScale = bitesTaken >= 5 ? 0.3 : 1 - bitesTaken * 0.13;
    roastLayer.scale.set(remScale, Math.max(0.5, remScale), remScale);
  };
  syncVisuals();

  const interactiveBridge: AssetInteractiveBridge = {
    getState: () =>
      makeCulinaryDishSnapshot({
        dishId: 'food_roasted_harvest_medley',
        styleLabel: Math.round(gp.enamelFinish ?? 0) === 1 ? 'Forest Sage Roaster' : 'Bordeaux Enamel Roaster',
        cook01: roast01,
        garnishActive: roast01 >= 0.35,
        bitesTaken,
        lastEvent,
      }),
    dispatchAction: (action: string) => {
      if (action === 'food_dish_primary') {
        roast01 = roast01 >= 0.94 ? 0.1 : Math.min(1, Number((roast01 + 0.25).toFixed(2)));
        lastEvent = `Roasted to ${Math.round(roast01 * 100)}% (${computeRoastStageLabel(roast01)}).`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_dish_secondary' || action === 'food_take_bite') {
        bitesTaken = bitesTaken >= 5 ? 0 : bitesTaken + 1;
        lastEvent = bitesTaken === 0 ? 'Roasting dish replenished with fresh autumn harvest.' : `Served hearty scoop ${bitesTaken}/5.`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_reset_fresh') {
        roast01 = 0.58;
        bitesTaken = 0;
        lastEvent = 'Fresh roasted harvest medley ready.';
        syncVisuals();
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      roastLayer.position.y = explodeM * 0.24;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
