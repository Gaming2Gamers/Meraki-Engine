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
import {
  BAGEL_TOPPING_META,
  BagelToppingId,
  BREAD_STYLE_META,
  BreadSpreadId,
  BreadStyleId,
  computeBreadNutrition,
  computeMaillardToastPalette,
  SPREAD_KCAL,
  verifyBreadToasterCompatibility,
} from './breadMath';
import {
  buildProceduralBagelHalfMesh,
  buildProceduralBreadSliceMesh,
  makeBreadSliceShape,
} from './breadGeometry';
import { createBreadCrumbTexture, createBreadCrustTexture } from './breadTextures';

const STYLE_LIST: BreadStyleId[] = ['pullman_white', 'country_sourdough', 'multigrain_wheat'];
const BAGEL_TOPPINGS: BagelToppingId[] = ['plain', 'sesame', 'everything', 'cinnamon_raisin'];
const SPREAD_LIST: BreadSpreadId[] = ['none', 'butter', 'strawberry_jam', 'cream_cheese'];

function resolveBreadStyle(idx: number | undefined): BreadStyleId {
  return STYLE_LIST[Math.max(0, Math.min(STYLE_LIST.length - 1, Math.round(idx ?? 0)))];
}

function resolveBagelTopping(idx: number | undefined): BagelToppingId {
  return BAGEL_TOPPINGS[Math.max(0, Math.min(BAGEL_TOPPINGS.length - 1, Math.round(idx ?? 2)))];
}

function resolveSpread(idx: number | undefined): BreadSpreadId {
  return SPREAD_LIST[Math.max(0, Math.min(SPREAD_LIST.length - 1, Math.round(idx ?? 0)))];
}

/**
 * 1. TOASTER-READY SANDWICH & SOURDOUGH BREAD SLICE (`food_bread_slice`)
 * Exact 11.6 × 11.8 × 1.8 cm real-world slice verified against `FOOD_SOCKET_BREAD_SLOT_1..4`.
 */
export function buildBreadSliceAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;

  const style = resolveBreadStyle(gp.breadStyle);
  const thicknessM = Math.max(0.012, Math.min(0.03, (gp.thicknessMm ?? 18) / 1000));
  let toast01 = Math.max(0, Math.min(1, gp.toastLevel01 ?? 0));
  let spread: BreadSpreadId = resolveSpread(gp.spreadType);
  let butterMelt01 = Math.max(0, Math.min(1, gp.butterMelt01 ?? (toast01 > 0.3 ? 0.7 : 0.15)));
  let bitesTaken = Math.max(0, Math.min(4, Math.round(gp.bitesTaken ?? 0)));
  let platedFlat = (gp.platedFlat ?? 0) >= 0.5;
  let animFlat01 = platedFlat ? 1 : 0;
  let animMelt01 = butterMelt01;
  let lastEvent = 'Toaster-ready slice — toast live, melt butter, add strawberry jam, or take a bite.';

  const root = new THREE.Group();
  root.name = 'FoodBreadSliceRoot';

  const compat = verifyBreadToasterCompatibility('bread_slice', thicknessM);

  // Subtle matte stoneware coaster plate (only visible when Plated mode is toggled on)
  const plateGeo = new THREE.CylinderGeometry(0.088, 0.068, 0.009, 28);
  const plateMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6e2d8'),
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.35,
  });
  disposables.push(plateGeo, plateMat);
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.name = 'CeramicToastPlate';
  plateMesh.position.y = 0.0045;
  plateMesh.receiveShadow = true;
  plateMesh.visible = platedFlat;
  root.add(plateMesh);

  // Kinematic Slice Pivot (`BreadSlicePivot`) — stands upright at y = 0 for toaster loading or lays on plate
  const slicePivot = new THREE.Group();
  slicePivot.name = 'BreadSlicePivot';

  const sliceInst = buildProceduralBreadSliceMesh(
    {
      seed: recipe.seed,
      style,
      thicknessM,
      frontToast01: toast01,
      backToast01: toast01,
      spread,
      butterMelt01,
      bitesTaken,
      includeButterPat: true,
    },
    disposables,
  );
  slicePivot.add(sliceInst.group);

  // Attach reusable ELYSIUM food item compatibility metadata directly on the slice
  slicePivot.userData.foodItem = {
    foodCategory: 'bread_slice',
    style,
    dimensionsM: compat.itemBoundsM,
    fitsToasterWideSlot: compat.fitsWideSlot,
    mountOriginLocalM: [0, 0, 0],
  };

  tagInteractivePart(slicePivot, {
    partId: 'food_bread_slice_crumb',
    label: `${BREAD_STYLE_META[style].label} Slice (${Math.round(thicknessM * 1000)} mm)`,
    roleSummary: 'Toaster-socket compatible bread slice with live Maillard browning & melting butter.',
    materialSpec: `${BREAD_STYLE_META[style].label} porous alveoli crumb + baked outer crust`,
    loadOrRatingSpec: `${compat.summary} · ${BREAD_STYLE_META[style].kcalPerSlice} kcal base`,
    proceduralGeometryNote: 'Beveled mushroom-domed `THREE.Shape` extrusion with separate crust rim and dual independent cellular `CanvasTexture` crumb faces.',
    realWorldMechanismNote: 'Radiant heat triggers the Maillard amino-sugar reaction (~140–175°C), caramelizing the surface crumb from plush matte to crisp golden-amber.',
    joint: {
      jointId: 'bread_slice_plate_tilt',
      kind: 'hinge',
      axis: [1, 0, 0],
      pivotLocal: [0, 0, 0],
      minLimit: 0,
      maxLimit: Math.PI / 2,
      currentValue: platedFlat ? Math.PI / 2 : 0,
      recipeParamKey: 'platedFlat',
      dispatchActionId: 'food_toast_step',
      actionLabel: 'Toast +20% (Maillard Browning)',
    },
  });

  root.add(slicePivot);

  const syncVisuals = () => {
    sliceInst.setToastLevels(toast01, toast01);
    sliceInst.setSpreadAndMelt(spread, animMelt01);
    plateMesh.visible = animFlat01 > 0.08;
    // Smoothly lay slice flat on ceramic plate when Plated mode is active
    slicePivot.rotation.x = -animFlat01 * (Math.PI / 2);
    slicePivot.position.y = animFlat01 * (0.009 + thicknessM * 0.5);
    slicePivot.position.z = animFlat01 * 0.056;
    // Shrink gently if all 4 bites eaten
    const eatenScale = bitesTaken >= 4 ? 0.18 : 1 - bitesTaken * 0.11;
    sliceInst.group.scale.setScalar(eatenScale);
  };
  syncVisuals();

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'bread_slice_hand_grip_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [0.052, 0.052, 0],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'bread_slice_look_target',
      role: 'look_target',
      position: [0, 0.06, 0],
      rotationEuler: [0, 0, 0],
    },
  ];

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): FoodBakeryOverlaySnapshot => {
      const pal = computeMaillardToastPalette(style, toast01);
      const nutr = computeBreadNutrition({
        kind: 'bread_slice',
        style,
        spread,
        bitesTaken,
        maxBites: 4,
      });
      return {
        kind: 'food_bakery',
        foodKind: 'bread_slice',
        itemName: `${BREAD_STYLE_META[style].label} Slice`,
        styleLabel: BREAD_STYLE_META[style].label,
        toasterCompatLabel: compat.summary,
        fitsToasterSlot: compat.fitsWideSlot,
        toastLevel01: Number(toast01.toFixed(2)),
        maillardStage: pal.stageLabel,
        spreadLabel: SPREAD_KCAL[spread].label,
        spreadId: spread,
        butterMelt01: Number(butterMelt01.toFixed(2)),
        bitesTaken,
        maxBites: 4,
        slicesCut: 0,
        maxSlices: 0,
        bagelHalved: false,
        platedFlat,
        remainingKcal: nutr.remainingKcal,
        totalKcal: nutr.totalKcal,
        macroLine: `${nutr.carbsG}g Carbs · ${nutr.proteinG}g Protein · ${nutr.fatG}g Fat`,
        lastEvent,
      };
    },
    dispatchAction: (action: string, payload?: string) => {
      if (action === 'food_toast_step') {
        toast01 = toast01 >= 0.96 ? 0 : Math.min(1, Number((toast01 + 0.22).toFixed(2)));
        if (spread === 'butter' && toast01 > 0.25) {
          butterMelt01 = Math.min(1, Math.max(butterMelt01, toast01 * 0.95));
        }
        const pal = computeMaillardToastPalette(style, toast01);
        foleySynth.triggerImpact(1.4, 0.4, { profile: 'hollow_wood', baseFreqHz: 520, resonance: 0.2, decaySec: 0.08 });
        lastEvent = `Toasted to ${Math.round(toast01 * 100)}% (${pal.stageLabel})${spread === 'butter' ? ' — butter melting!' : ''}.`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_reset_fresh') {
        toast01 = 0;
        bitesTaken = 0;
        butterMelt01 = 0.12;
        lastEvent = 'Fresh soft slice replenished.';
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_set_spread') {
        const next = (payload as BreadSpreadId) || 'none';
        spread = SPREAD_LIST.includes(next) ? next : 'none';
        if (spread === 'butter') {
          butterMelt01 = toast01 > 0.25 ? Math.max(0.65, toast01) : 0.15;
        }
        lastEvent = spread === 'none' ? 'Spread cleared (plain bread).' : `Applied ${SPREAD_KCAL[spread].label}.`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_melt_butter') {
        if (spread !== 'butter') spread = 'butter';
        butterMelt01 = butterMelt01 >= 0.95 ? 0.1 : Math.min(1, butterMelt01 + 0.35);
        lastEvent = `Butter melt at ${Math.round(butterMelt01 * 100)}%.`;
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_toggle_plate') {
        platedFlat = !platedFlat;
        lastEvent = platedFlat
          ? 'Plated flat on stoneware breakfast plate.'
          : 'Standing upright at 1:1 toaster-socket orientation.';
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'food_take_bite') {
        if (bitesTaken < 4) {
          bitesTaken += 1;
          foleySynth.triggerImpact(2.2, 0.5, { profile: 'hollow_wood', baseFreqHz: 660, resonance: 0.35, decaySec: 0.12 });
          lastEvent = bitesTaken >= 4 ? 'All crumbs finished! Click Fresh Reset for another slice.' : `Crunch! Bite ${bitesTaken}/4 taken.`;
        } else {
          bitesTaken = 0;
          lastEvent = 'Replenished with a fresh slice.';
        }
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
    update: (dt: number, _elapsed: number, explodeM: number) => {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      const k = 1 - Math.exp(-9 * safeDt);
      const targetFlat = platedFlat ? 1 : 0;
      animFlat01 = THREE.MathUtils.lerp(animFlat01, targetFlat, k);
      animMelt01 = THREE.MathUtils.lerp(animMelt01, butterMelt01, k * 0.7);
      plateMesh.position.y = 0.0045 - explodeM * 0.15;
      root.userData.isAnimating =
        Math.abs(animFlat01 - targetFlat) > 0.005 || Math.abs(animMelt01 - butterMelt01) > 0.005;
      syncVisuals();
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * 2. ARTISAN BREAD LOAF & WALNUT SLICING BOARD (`food_artisan_loaf`)
 * Whole scored Sourdough Boule, Classic Pullman Loaf, or Crusty French Baguette
 * with live animated slicing into real 18 mm toaster-ready slices!
 */
export function buildArtisanLoafAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;

  const style = resolveBreadStyle(gp.breadStyle ?? 1);
  let slicesCut = Math.max(0, Math.min(5, Math.round(gp.slicesCut ?? 2)));
  let animSlices = slicesCut;
  let knifeDip01 = 0;
  let lastEvent = 'Click "Slice Loaf +1" or the serrated knife to cut fresh 18 mm toaster slices.';

  const root = new THREE.Group();
  root.name = 'FoodArtisanLoafRoot';

  const compat = verifyBreadToasterCompatibility('artisan_loaf');

  // --- Tier 0: Oiled American Walnut Slicing Board + Brass Hang Ring ---
  const tier0 = new THREE.Group();
  tier0.name = 'Tier0_WalnutBreadboard';

  const boardW = 0.36;
  const boardH = 0.022;
  const boardD = 0.22;
  const boardMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6b4428'),
    roughness: 0.56,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2a64c'),
    metalness: 0.88,
    roughness: 0.24,
  });
  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dce3ec'),
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.6,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c1e16'),
    roughness: 0.62,
    metalness: 0.08,
  });
  disposables.push(boardMat, brassMat, bladeMat, handleMat);

  const boardGeo = new THREE.BoxGeometry(boardW, boardH, boardD);
  const handleTabGeo = new THREE.BoxGeometry(0.052, boardH * 0.88, 0.068);
  handleTabGeo.translate(-boardW * 0.5 - 0.022, 0, 0);
  const mergedBoardGeo = mergeGeometries([boardGeo, handleTabGeo], false)!;
  boardGeo.dispose();
  handleTabGeo.dispose();
  disposables.push(mergedBoardGeo);
  const boardMesh = new THREE.Mesh(mergedBoardGeo, boardMat);
  boardMesh.name = 'WalnutCuttingBoard';
  boardMesh.position.y = boardH * 0.5;
  boardMesh.castShadow = true;
  boardMesh.receiveShadow = true;
  tier0.add(boardMesh);

  const ringGeo = new THREE.TorusGeometry(0.014, 0.0025, 8, 18);
  ringGeo.rotateX(Math.PI / 2);
  disposables.push(ringGeo);
  const ringMesh = new THREE.Mesh(ringGeo, brassMat);
  ringMesh.position.set(-boardW * 0.5 - 0.045, boardH * 0.5, 0);
  tier0.add(ringMesh);
  root.add(tier0);

  // --- Tier 1: Whole Loaf Body + 5 Live-Separating 18 mm Toaster-Ready Slices ---
  const tier1 = new THREE.Group();
  tier1.name = 'Tier1_ArtisanLoafAndSlices';

  const loafBaseY = boardH;
  const sliceShape = makeBreadSliceShape(style, 0.116, 0.114, 0);
  const loafBodyLen = 0.145;
  const loafGeo = new THREE.ExtrudeGeometry(sliceShape, {
    depth: loafBodyLen,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 16,
  });
  // Align loaf along X axis (`rotateY(PI/2)` preserves det = +1!)
  loafGeo.rotateY(Math.PI / 2);
  loafGeo.computeVertexNormals();
  disposables.push(loafGeo);

  const crustTex = createBreadCrustTexture(
    recipe.seed + 5,
    { style, toast01: 0.05, flourDust: style === 'country_sourdough' },
    disposables,
  );
  const loafCrustMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: crustTex ?? null,
    roughness: 0.84,
    metalness: 0.02,
  });

  const cutFaceGeo = new THREE.ShapeGeometry(sliceShape, 16);
  const pAttr = cutFaceGeo.attributes.position;
  const uvs = new Float32Array(pAttr.count * 2);
  for (let i = 0; i < pAttr.count; i++) {
    uvs[i * 2] = (pAttr.getX(i) + 0.058) / 0.116;
    uvs[i * 2 + 1] = pAttr.getY(i) / 0.114;
  }
  cutFaceGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  cutFaceGeo.rotateY(Math.PI / 2);
  cutFaceGeo.computeVertexNormals();
  disposables.push(cutFaceGeo);

  const crumbTex = createBreadCrumbTexture(
    recipe.seed + 7,
    { style, toast01: 0, spread: 'none', butterMelt01: 0 },
    disposables,
  );
  const crumbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: crumbTex.texture ?? null,
    roughness: 0.88,
    metalness: 0.02,
  });
  disposables.push(loafCrustMat, crumbMat);

  const loafGroup = new THREE.Group();
  loafGroup.name = 'ArtisanLoafMainBody';
  loafGroup.position.set(-0.135, loafBaseY, -0.015);
  const loafMesh = new THREE.Mesh(loafGeo, loafCrustMat);
  loafMesh.castShadow = true;
  loafMesh.receiveShadow = true;
  loafGroup.add(loafMesh);

  // Fresh open-crumb cut face on the right (+X) face of the loaf
  const loafCutFace = new THREE.Mesh(cutFaceGeo, crumbMat);
  loafCutFace.position.set(loafBodyLen + 0.0122, 0.002, 0);
  loafCutFace.scale.set(1, 0.94, 0.94);
  loafGroup.add(loafCutFace);

  // Artisan Baker's Scoring Ear / Diagonal Slashes along the top crown
  const scoreParts: THREE.BufferGeometry[] = [];
  for (let s = 0; s < 3; s++) {
    const sg = new THREE.BoxGeometry(0.024, 0.004, 0.055);
    sg.rotateY(0.45);
    sg.translate(0.032 + s * 0.042, 0.119, 0);
    scoreParts.push(sg);
  }
  const mergedScoreGeo = mergeGeometries(scoreParts, false)!;
  scoreParts.forEach((g) => g.dispose());
  disposables.push(mergedScoreGeo);
  const scoreMesh = new THREE.Mesh(mergedScoreGeo, crumbMat);
  scoreMesh.name = 'BakersScoringEar';
  loafGroup.add(scoreMesh);

  tagInteractivePart(loafGroup, {
    partId: 'food_artisan_loaf_body',
    label: `${BREAD_STYLE_META[style].label} Loaf`,
    roleSummary: 'Crusty hearth-baked bread loaf producing exact 18 mm toaster-compatible slices.',
    materialSpec: `${BREAD_STYLE_META[style].label} flour-dusted blistered crust + open-crumb interior`,
    loadOrRatingSpec: `${compat.summary} · ~12 slices per loaf`,
    proceduralGeometryNote: 'Beveled 2D Pullman/Sourdough `THREE.Shape` extruded along +X (`rotateY(PI/2)`, `det = +1`) with scored crown slashes and cellular crumb cross-section.',
    realWorldMechanismNote: 'Scoring the proofed dough with a baker’s lame controls oven spring so steam escapes cleanly along the ear without tearing the sides.',
    joint: {
      jointId: 'loaf_slice_action',
      kind: 'slide',
      axis: [1, 0, 0],
      pivotLocal: [0.02, loafBaseY, -0.015],
      minLimit: 0,
      maxLimit: 5,
      currentValue: slicesCut,
      recipeParamKey: 'slicesCut',
      dispatchActionId: 'food_slice_loaf',
      actionLabel: 'Slice Loaf (+1 Toaster Slice)',
    },
  });
  tier1.add(loafGroup);

  // 5 Dynamic Separable 18 mm Toaster Slices fanning cleanly onto the board
  const sliceGroups: THREE.Group[] = [];
  const sliceGeoSingle = new THREE.ExtrudeGeometry(sliceShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.0018,
    bevelSegments: 2,
    curveSegments: 14,
  });
  sliceGeoSingle.rotateY(Math.PI / 2);
  sliceGeoSingle.computeVertexNormals();
  disposables.push(sliceGeoSingle);

  for (let i = 0; i < 5; i++) {
    const sg = new THREE.Group();
    sg.name = `CutBreadSlice_${i + 1}`;
    const body = new THREE.Mesh(sliceGeoSingle, loafCrustMat);
    body.castShadow = true;
    const faceR = new THREE.Mesh(cutFaceGeo, crumbMat);
    faceR.position.set(0.0162, 0.002, 0);
    faceR.scale.set(1, 0.94, 0.94);
    const faceL = new THREE.Mesh(cutFaceGeo, crumbMat);
    faceL.rotation.y = Math.PI;
    faceL.position.set(-0.0022, 0.002, 0);
    faceL.scale.set(1, 0.94, 0.94);
    sg.add(body, faceR, faceL);
    tier1.add(sg);
    sliceGroups.push(sg);
  }

  // --- Tier 2: Serrated Bread Knife (`BreadKnifePivot`) ---
  const knifePivot = new THREE.Group();
  knifePivot.name = 'BreadKnifePivot';
  knifePivot.position.set(0.01, boardH + 0.008, 0.078);

  const bladeGeo = new THREE.BoxGeometry(0.185, 0.0025, 0.022);
  bladeGeo.translate(0.05, 0, 0);
  const bolsterGeo = new THREE.BoxGeometry(0.012, 0.012, 0.02);
  bolsterGeo.translate(-0.044, 0, 0);
  const mergedBladeGeo = mergeGeometries([bladeGeo, bolsterGeo], false)!;
  bladeGeo.dispose();
  bolsterGeo.dispose();
  const kHandleGeo = new THREE.BoxGeometry(0.095, 0.016, 0.022);
  disposables.push(mergedBladeGeo, kHandleGeo);

  const bladeMesh = new THREE.Mesh(mergedBladeGeo, bladeMat);
  bladeMesh.castShadow = true;
  const kHandleMesh = new THREE.Mesh(kHandleGeo, handleMat);
  kHandleMesh.position.set(-0.095, 0, 0);
  kHandleMesh.castShadow = true;
  knifePivot.add(bladeMesh, kHandleMesh);

  tagInteractivePart(knifePivot, {
    partId: 'food_serrated_bread_knife',
    label: 'Forged Serrated Bread Knife',
    roleSummary: 'Scalloped stainless blade that saws cleanly through crisp crust without crushing soft crumb.',
    materialSpec: 'High-carbon stainless blade + riveted walnut handle',
    loadOrRatingSpec: '18.5 cm serrated edge · calibrated 18 mm toaster-slice cut guide',
    proceduralGeometryNote: 'Kinematic `BreadKnifePivot` performing a damped slicing motion whenever a new slice is cut.',
    realWorldMechanismNote: 'Serrated gullets grip blistered sourdough crust at low downward force so the delicate air bubbles inside stay lofty.',
    joint: {
      jointId: 'bread_knife_cut',
      kind: 'hinge',
      axis: [0, 0, 1],
      pivotLocal: [0.01, boardH + 0.008, 0.078],
      minLimit: -0.35,
      maxLimit: 0.2,
      currentValue: 0,
      dispatchActionId: 'food_slice_loaf',
      actionLabel: 'Cut Another 18 mm Slice',
    },
  });

  tier1.add(knifePivot);
  root.add(tier1);

  const syncSlices = () => {
    for (let i = 0; i < sliceGroups.length; i++) {
      const sg = sliceGroups[i];
      const cutFrac = Math.max(0, Math.min(1, animSlices - i));
      sg.visible = cutFrac > 0.02;
      const baseX = -0.135 + loafBodyLen + 0.014 + i * 0.021;
      // Cut slices fan slightly outward and lean gently right as they separate
      sg.position.set(baseX + cutFrac * 0.018, loafBaseY, -0.015 + cutFrac * (i * 0.003));
      sg.rotation.z = -cutFrac * (0.14 + i * 0.065);
    }
    knifePivot.position.y = boardH + 0.008 + knifeDip01 * 0.032;
    knifePivot.rotation.z = -knifeDip01 * 0.22;
  };
  syncSlices();

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'bread_knife_grip_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [-0.085, boardH + 0.018, 0.078],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'bread_loaf_hold_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      position: [-0.07, loafBaseY + 0.09, -0.015],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'bread_board_look_target',
      role: 'look_target',
      position: [0, loafBaseY + 0.07, 0],
      rotationEuler: [0, 0, 0],
    },
  ];

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): FoodBakeryOverlaySnapshot => {
      const nutr = computeBreadNutrition({
        kind: 'artisan_loaf',
        style,
        spread: 'none',
        bitesTaken: 0,
        slicesPerLoaf: 12,
      });
      return {
        kind: 'food_bakery',
        foodKind: 'artisan_loaf',
        itemName: `${BREAD_STYLE_META[style].label} Loaf & Board`,
        styleLabel: BREAD_STYLE_META[style].label,
        toasterCompatLabel: compat.summary,
        fitsToasterSlot: compat.fitsWideSlot,
        toastLevel01: 0,
        maillardStage: 'Fresh Soft',
        spreadLabel: 'Fresh Baked',
        spreadId: 'none',
        butterMelt01: 0,
        bitesTaken: 0,
        maxBites: 0,
        slicesCut,
        maxSlices: 5,
        bagelHalved: false,
        platedFlat: false,
        remainingKcal: nutr.remainingKcal,
        totalKcal: nutr.totalKcal,
        macroLine: `${nutr.servingLabel} · ${slicesCut}/5 cut`,
        lastEvent,
      };
    },
    dispatchAction: (action: string) => {
      if (action === 'food_slice_loaf') {
        slicesCut = slicesCut >= 5 ? 0 : slicesCut + 1;
        knifeDip01 = 1;
        foleySynth.triggerImpact(2.0, 0.55, { profile: 'hollow_wood', baseFreqHz: 320, resonance: 0.25, decaySec: 0.14 });
        lastEvent =
          slicesCut === 0
            ? 'Loaf reassembled on the walnut cutting board.'
            : `Sliced ${slicesCut} fresh 18 mm toaster-ready slice${slicesCut > 1 ? 's' : ''}!`;
        syncSlices();
        return { toast: lastEvent };
      }
      if (action === 'food_reset_fresh') {
        slicesCut = 0;
        lastEvent = 'Fresh uncut loaf ready on walnut board.';
        syncSlices();
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, _elapsed: number, explodeM: number) => {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      const k = 1 - Math.exp(-10 * safeDt);
      animSlices = THREE.MathUtils.lerp(animSlices, slicesCut, k);
      knifeDip01 = Math.max(0, knifeDip01 - safeDt * 3.2);
      tier1.position.y = explodeM * 0.4;
      knifePivot.position.z = 0.078 + explodeM * 0.22;
      root.userData.isAnimating = Math.abs(animSlices - slicesCut) > 0.01 || knifeDip01 > 0.01;
      syncSlices();
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * 3. ARTISAN BOILED BAGEL — WHOLE & TOASTER-HALVED (`food_artisan_bagel`)
 * Exact 11.0 × 11.0 × 2.4 cm halved dimensions matching the 36 mm wide toaster slot in Bagel Mode!
 */
export function buildArtisanBagelAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;

  const topping = resolveBagelTopping(gp.bagelTopping ?? 2);
  let bagelHalved = (gp.bagelHalved ?? 1) >= 0.5;
  let toast01 = Math.max(0, Math.min(1, gp.toastLevel01 ?? 0.35));
  let spread: BreadSpreadId = resolveSpread(gp.spreadType ?? 3); // Default Whipped Cream Cheese!
  let butterMelt01 = Math.max(0, Math.min(1, gp.butterMelt01 ?? 0.55));
  let bitesTaken = Math.max(0, Math.min(4, Math.round(gp.bitesTaken ?? 0)));
  let animHalved01 = bagelHalved ? 1 : 0;
  let lastEvent = 'Toaster-halved NY boiled bagel — toggle Cream Cheese, Butter, Toast, or Whole/Halved.';

  const root = new THREE.Group();
  root.name = 'FoodArtisanBagelRoot';

  const compat = verifyBreadToasterCompatibility('artisan_bagel', 0.024);

  // Subtle parchment-lined deli board coaster
  const coasterGeo = new THREE.CylinderGeometry(0.115, 0.105, 0.008, 28);
  const coasterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d8cab0'),
    roughness: 0.72,
    metalness: 0.02,
  });
  disposables.push(coasterGeo, coasterMat);
  const coaster = new THREE.Mesh(coasterGeo, coasterMat);
  coaster.name = 'DeliParchmentCoaster';
  coaster.position.y = 0.004;
  coaster.receiveShadow = true;
  root.add(coaster);

  // Bottom Bagel Half (lying cut-face UP on coaster)
  const bottomPivot = new THREE.Group();
  bottomPivot.name = 'BagelBottomHalfPivot';
  const bottomHalf = buildProceduralBagelHalfMesh(
    {
      seed: recipe.seed + 1,
      topping,
      cutToast01: toast01,
      spread,
      butterMelt01,
      cutSideSign: 1,
    },
    disposables,
  );
  // Orient torus lying flat with cut face facing +Y
  bottomHalf.group.rotation.x = -Math.PI / 2;
  bottomHalf.group.position.set(0, 0.024, 0.055);
  bottomPivot.add(bottomHalf.group);
  root.add(bottomPivot);

  // Top Bagel Half (hinges & slides open beside bottom half when halved for toasting!)
  const topPivot = new THREE.Group();
  topPivot.name = 'BagelTopHalfPivot';
  const topHalf = buildProceduralBagelHalfMesh(
    {
      seed: recipe.seed + 2,
      topping,
      cutToast01: toast01,
      spread: spread === 'cream_cheese' ? 'none' : spread,
      butterMelt01,
      cutSideSign: -1,
    },
    disposables,
  );
  topHalf.group.rotation.x = -Math.PI / 2;
  topHalf.group.position.set(0, 0, 0.055);
  topPivot.add(topHalf.group);
  root.add(topPivot);

  tagInteractivePart(bottomPivot, {
    partId: 'food_bagel_bottom_half',
    label: `${BAGEL_TOPPING_META[topping].label} Bagel (Toaster-Halved)`,
    roleSummary: 'Malted boiled NY bagel sliced into two 24 mm toaster-compatible halves.',
    materialSpec: `Kettle-boiled glossy crust (${BAGEL_TOPPING_META[topping].label}) + dense chewy crumb`,
    loadOrRatingSpec: `${compat.summary} · ${BAGEL_TOPPING_META[topping].kcalPerBagel} kcal`,
    proceduralGeometryNote: 'Custom half-flattened `TorusGeometry` boiled dome paired with UV-mapped `RingGeometry` cut crumb face & 3D cream cheese schmear torus.',
    realWorldMechanismNote: 'Boiling bagel dough briefly in malt water gelatinizes surface starches before baking, producing the signature chewy snap and glossy golden crust.',
    joint: {
      jointId: 'bagel_slice_open',
      kind: 'hinge',
      axis: [0, 0, 1],
      pivotLocal: [0, 0.032, 0],
      minLimit: 0,
      maxLimit: Math.PI,
      currentValue: bagelHalved ? Math.PI : 0,
      recipeParamKey: 'bagelHalved',
      dispatchActionId: 'food_toggle_bagel_half',
      actionLabel: 'Toggle Whole / Toaster-Halved',
    },
  });

  const syncBagel = () => {
    bottomHalf.setToastLevel(toast01);
    bottomHalf.setSpread(spread, butterMelt01);
    topHalf.setToastLevel(toast01);
    topHalf.setSpread(spread === 'cream_cheese' ? 'none' : spread, butterMelt01);

    // Whole (0): stacked cleanly on top of bottom half; Halved (1): flipped open side-by-side showing both cut faces!
    bottomPivot.position.set(-animHalved01 * 0.048, 0.008, 0);
    topPivot.position.set(animHalved01 * 0.058, 0.008 + 0.025 + Math.sin(animHalved01 * Math.PI) * 0.035, 0);
    topPivot.rotation.z = -animHalved01 * Math.PI;
    topPivot.position.y -= animHalved01 * 0.001;

    const biteScale = bitesTaken >= 4 ? 0.25 : 1 - bitesTaken * 0.1;
    bottomPivot.scale.setScalar(biteScale);
    topPivot.scale.setScalar(biteScale);
  };
  syncBagel();

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'bagel_hand_grip_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [0.05, 0.03, 0],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'bagel_look_target',
      role: 'look_target',
      position: [0, 0.032, 0],
      rotationEuler: [0, 0, 0],
    },
  ];

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): FoodBakeryOverlaySnapshot => {
      const pal = computeMaillardToastPalette('pullman_white', toast01);
      const nutr = computeBreadNutrition({
        kind: 'artisan_bagel',
        style: 'pullman_white',
        bagelTopping: topping,
        spread,
        bitesTaken,
        maxBites: 4,
      });
      return {
        kind: 'food_bakery',
        foodKind: 'artisan_bagel',
        itemName: `${BAGEL_TOPPING_META[topping].label} Bagel`,
        styleLabel: BAGEL_TOPPING_META[topping].label,
        toasterCompatLabel: compat.summary,
        fitsToasterSlot: compat.fitsWideSlot,
        toastLevel01: Number(toast01.toFixed(2)),
        maillardStage: pal.stageLabel,
        spreadLabel: SPREAD_KCAL[spread].label,
        spreadId: spread,
        butterMelt01: Number(butterMelt01.toFixed(2)),
        bitesTaken,
        maxBites: 4,
        slicesCut: 0,
        maxSlices: 0,
        bagelHalved,
        platedFlat: false,
        remainingKcal: nutr.remainingKcal,
        totalKcal: nutr.totalKcal,
        macroLine: `${nutr.carbsG}g Carbs · ${nutr.proteinG}g Protein · ${nutr.fatG}g Fat`,
        lastEvent,
      };
    },
    dispatchAction: (action: string, payload?: string) => {
      if (action === 'food_toggle_bagel_half') {
        bagelHalved = !bagelHalved;
        lastEvent = bagelHalved
          ? 'Halved open (24 mm each) — fits wide toaster slot in Bagel Mode!'
          : 'Closed back into a whole kettle-boiled bagel.';
        syncBagel();
        return { toast: lastEvent };
      }
      if (action === 'food_toast_step') {
        toast01 = toast01 >= 0.96 ? 0 : Math.min(1, Number((toast01 + 0.22).toFixed(2)));
        const pal = computeMaillardToastPalette('pullman_white', toast01);
        lastEvent = `Bagel cut face toasted to ${Math.round(toast01 * 100)}% (${pal.stageLabel}).`;
        syncBagel();
        return { toast: lastEvent };
      }
      if (action === 'food_set_spread') {
        const next = (payload as BreadSpreadId) || 'none';
        spread = SPREAD_LIST.includes(next) ? next : 'none';
        if (spread === 'cream_cheese' && !bagelHalved) bagelHalved = true;
        lastEvent = spread === 'none' ? 'Spread cleared.' : `Spread ${SPREAD_KCAL[spread].label} on bagel.`;
        syncBagel();
        return { toast: lastEvent };
      }
      if (action === 'food_take_bite') {
        bitesTaken = bitesTaken >= 4 ? 0 : bitesTaken + 1;
        foleySynth.triggerImpact(2.0, 0.45, { profile: 'hollow_wood', baseFreqHz: 540, resonance: 0.25, decaySec: 0.1 });
        lastEvent = bitesTaken === 0 ? 'Fresh bagel replenished.' : `Bite ${bitesTaken}/4 taken!`;
        syncBagel();
        return { toast: lastEvent };
      }
      if (action === 'food_reset_fresh') {
        toast01 = 0;
        bitesTaken = 0;
        lastEvent = 'Fresh untoasted bagel ready.';
        syncBagel();
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, _elapsed: number, explodeM: number) => {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      const k = 1 - Math.exp(-9 * safeDt);
      const targetH = bagelHalved ? 1 : 0;
      animHalved01 = THREE.MathUtils.lerp(animHalved01, targetH, k);
      coaster.position.y = 0.004 - explodeM * 0.15;
      root.userData.isAnimating = Math.abs(animHalved01 - targetH) > 0.005;
      syncBagel();
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
