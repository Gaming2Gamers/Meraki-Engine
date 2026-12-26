import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { foleySynth } from '../../audio/foleySynth';
import { tagInteractivePart } from '../../export/elysiumSchema';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  ToasterApplianceOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import {
  buildToasterFoodSlotSpecs,
  clampShadeLevel,
  clampToasterSlotCount,
  computeToasterCycleSpec,
  computeToasterDimensions,
  STANDARD_BREAD_SLICE_ENVELOPE_M,
} from './toasterMath';
import {
  createToasterBadgeTexture,
  createToasterDialBezelTexture,
  createToasterFasciaTexture,
} from './toasterTextures';
import {
  buildProceduralBagelHalfMesh,
  buildProceduralBreadSliceMesh,
  LiveBagelHalfInstance,
  LiveBreadSliceInstance,
} from '../food/breadGeometry';

/**
 * Helper: builds a CCW rounded-rectangle `THREE.Shape` centered at (cx, cy).
 */
function makeRoundedRectShape(w: number, h: number, r: number, cx = 0, cy = 0): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const rr = Math.min(r, hw * 0.95, hh * 0.95);
  const s = new THREE.Shape();
  s.moveTo(cx - hw + rr, cy - hh);
  s.lineTo(cx + hw - rr, cy - hh);
  s.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh + rr);
  s.lineTo(cx + hw, cy + hh - rr);
  s.quadraticCurveTo(cx + hw, cy + hh, cx + hw - rr, cy + hh);
  s.lineTo(cx - hw + rr, cy + hh);
  s.quadraticCurveTo(cx - hw, cy + hh, cx - hw, cy + hh - rr);
  s.lineTo(cx - hw, cy - hh + rr);
  s.quadraticCurveTo(cx - hw, cy - hh, cx - hw + rr, cy - hh);
  s.closePath();
  return s;
}

/**
 * Helper: builds a **clockwise (CW)** rounded-rectangle `THREE.Path` hole centered at (cx, cy)
 * for true `shape.holes` apertures (`det = +1` outward winding).
 */
function makeRoundedRectHoleCW(w: number, h: number, r: number, cx = 0, cy = 0): THREE.Path {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const rr = Math.min(r, hw * 0.95, hh * 0.95);
  const p = new THREE.Path();
  // Clockwise winding: bottom-left -> top-left -> top-right -> bottom-right
  p.moveTo(cx - hw + rr, cy - hh);
  p.quadraticCurveTo(cx - hw, cy - hh, cx - hw, cy - hh + rr);
  p.lineTo(cx - hw, cy + hh - rr);
  p.quadraticCurveTo(cx - hw, cy + hh, cx - hw + rr, cy + hh);
  p.lineTo(cx + hw - rr, cy + hh);
  p.quadraticCurveTo(cx + hw, cy + hh, cx + hw, cy + hh - rr);
  p.lineTo(cx + hw, cy - hh + rr);
  p.quadraticCurveTo(cx + hw, cy - hh, cx + hw - rr, cy - hh);
  p.closePath();
  return p;
}

/**
 * Builds the Countertop Pop-Up Toaster (`appliance_toaster_v1`) in true 1:1 real-world meter scale.
 * Features:
 *  - True `CW` `shape.holes` bread-slot apertures through the polished chrome top deck (2-Slice or 4-Slice)
 *  - Bread-compatible `FOOD_SOCKET_BREAD_SLOT_1..N` Object3D sockets parented inside `BreadCarriagePivot`
 *  - Self-centering spring wire cages that squeeze inward as the carriage lowers
 *  - Live glowing Nichrome 80/20 heating ribbons with authentic Bagel mode (inner cut-side high, outer crust-side low)
 *  - Electromagnet hold-down latch + Bishop-frame helical return spring + removable rear Crumb Tray
 *  - Interactive 3D clicking + floating engineering/procedural teaching callouts + ELYSIUM Multi-LOD & VRM hand-grip sockets
 */
export function buildCountertopToasterAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;

  const slotCount = clampToasterSlotCount(gp.slotCount);
  const finishStyleIdx = Math.round(gp.finishStyle ?? 0); // 0=Retro Chrome, 1=Matte Sage, 2=Matte Obsidian
  const dims = computeToasterDimensions(slotCount);
  const foodSlots = buildToasterFoodSlotSpecs(slotCount);

  // Interactive runtime state initialized from deterministic recipe params
  let shadeLevel = clampShadeLevel(gp.shadeLevel ?? 3);
  let bagelMode = (gp.bagelMode ?? 0) >= 0.5;
  let defrostMode = (gp.defrostMode ?? 0) >= 0.5;
  let isToasting = (gp.leverDown01 ?? 0) >= 0.5;
  let highLiftActive = (gp.highLift01 ?? 0) >= 0.5 && !isToasting;
  let crumbTrayOut01 = Math.max(0, Math.min(1, gp.crumbTrayOut01 ?? 0));
  let housingCutaway01 = Math.max(0, Math.min(1, gp.housingCutaway01 ?? 0));
  let showBreadGuide = (gp.showBreadGuide ?? 0) >= 0.5;
  let loadedBreadMode: 'empty' | 'pullman_white' | 'country_sourdough' | 'bagel_half' = 'empty';
  let loadedBreadFrontToast01 = 0;
  let loadedBreadBackToast01 = 0;
  let loadedBreadToastRedrawAccum = 0;

  let toastProgress01 = isToasting ? 0.25 : 0;
  let completedCycles = 0;
  let popBounceVel = 0;
  let popBounceOffset = 0;
  let lastEvent = isToasting
    ? `Toasting active at Shade ${shadeLevel} — press Cancel or wait for spring pop-up.`
    : 'Ready for bread — click the front lever, shade dial, mode buttons, or rear crumb tray in 3D.';

  // Smooth kinematic animation state
  let animCarriage01 = isToasting ? 1 : highLiftActive ? -0.25 : 0; // 0=rest, +1=down, -0.25=high-lift
  let animTray01 = crumbTrayOut01;
  let animHeat01 = isToasting ? 0.85 : 0;
  let animDialRad = ((shadeLevel - 1) / 5) * (260 * Math.PI / 180) - (130 * Math.PI / 180);

  const root = new THREE.Group();
  root.name = 'CountertopToasterRoot';

  // --- Materials (calibrated roughness delta >= 0.25 across metal, Bakelite, mica, chrome, cord) ---
  const shellColorHex =
    finishStyleIdx === 1
      ? '#7c9a8b' // Artisan Matte Sage Enamel
      : finishStyleIdx === 2
        ? '#1d222b' // Matte Obsidian Espresso
        : '#dfe6ef'; // Retro Mirror Chrome

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(shellColorHex),
    metalness: finishStyleIdx === 0 ? 0.94 : 0.32,
    roughness: finishStyleIdx === 0 ? 0.12 : 0.42,
    clearcoat: finishStyleIdx === 0 ? 0.85 : 0.45,
    clearcoatRoughness: finishStyleIdx === 0 ? 0.08 : 0.26,
  });
  const chromeTrimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(finishStyleIdx === 1 ? '#e0c68c' : '#e5edf7'),
    metalness: 0.96,
    roughness: 0.11,
    clearcoat: 0.9,
  });
  const bakeliteMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(finishStyleIdx === 0 ? '#181a20' : finishStyleIdx === 1 ? '#2c2623' : '#12151b'),
    metalness: 0.06,
    roughness: 0.62,
  });
  const rubberFootMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#14171d'),
    metalness: 0.02,
    roughness: 0.92,
  });
  const cavityMetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#747f8f'),
    metalness: 0.84,
    roughness: 0.34,
  });
  const micaBoardMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9e9585'),
    metalness: 0.12,
    roughness: 0.78,
  });
  const innerCoilMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a6270'),
    emissive: new THREE.Color('#ff4d0a'),
    emissiveIntensity: 0,
    metalness: 0.72,
    roughness: 0.36,
  });
  const outerCoilMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a6270'),
    emissive: new THREE.Color('#ff4d0a'),
    emissiveIntensity: 0,
    metalness: 0.72,
    roughness: 0.36,
  });
  const copperMagnetMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c8763a'),
    metalness: 0.88,
    roughness: 0.24,
  });
  const braidedCordMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#20242c'),
    metalness: 0.04,
    roughness: 0.88,
  });
  const bagelLedMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#272e3b'),
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: bagelMode ? 1.4 : 0.05,
    metalness: 0.2,
    roughness: 0.35,
  });
  const defrostLedMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#272e3b'),
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: defrostMode ? 1.4 : 0.05,
    metalness: 0.2,
    roughness: 0.35,
  });
  const cancelLedMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#272e3b'),
    emissive: new THREE.Color('#f43f5e'),
    emissiveIntensity: isToasting ? 1.5 : 0.08,
    metalness: 0.2,
    roughness: 0.35,
  });
  const guideWireMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8'),
    wireframe: true,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const guideFillMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8'),
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });

  const fasciaHandle = createToasterFasciaTexture(disposables);
  const fasciaMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: fasciaHandle.texture ?? null,
    roughness: 0.28,
    metalness: 0.12,
  });
  const dialBezelTex = createToasterDialBezelTexture(shadeLevel, disposables);
  const dialBezelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: dialBezelTex ?? null,
    roughness: 0.32,
    metalness: 0.22,
  });
  const badgeTex = createToasterBadgeTexture(slotCount, disposables);
  const badgeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: badgeTex ?? null,
    roughness: 0.22,
    metalness: 0.75,
  });

  disposables.push(
    shellMat,
    chromeTrimMat,
    bakeliteMat,
    rubberFootMat,
    cavityMetalMat,
    micaBoardMat,
    innerCoilMat,
    outerCoilMat,
    copperMagnetMat,
    braidedCordMat,
    bagelLedMat,
    defrostLedMat,
    cancelLedMat,
    guideWireMat,
    guideFillMat,
    fasciaMat,
    dialBezelMat,
    badgeMat,
  );

  // =========================================================================
  // TIER 0: Base Plinth, Non-Slip Feet, Slide-Out Crumb Tray & Braided Cord
  // =========================================================================
  const tier0 = new THREE.Group();
  tier0.name = 'Tier0_BasePlinthAndCrumbTray';

  const footH = 0.014;
  const plinthY = footH;
  const plinthH = 0.022;
  const bodyBottomY = plinthY + plinthH; // 0.036 m
  const bodyShellH = dims.topDeckYM - bodyBottomY; // ~0.158 m
  const halfW = dims.bodyWidthM * 0.5;
  const halfD = dims.bodyDepthM * 0.5;
  const slotCenterX = -0.018;

  // 4 Cylindrical Non-Slip Rubber Feet resting exactly at y = 0.000 m (merged into 1 draw call)
  const footParts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const g = new THREE.CylinderGeometry(0.016, 0.019, footH, 14);
      g.translate(sx * (halfW - 0.034), footH * 0.5, sz * (halfD - 0.028));
      footParts.push(g);
    }
  }
  const mergedFeetGeo = mergeGeometries(footParts, false)!;
  footParts.forEach((g) => g.dispose());
  disposables.push(mergedFeetGeo);
  const feetMesh = new THREE.Mesh(mergedFeetGeo, rubberFootMat);
  feetMesh.name = 'NonSlipRubberFeet';
  feetMesh.castShadow = true;
  feetMesh.receiveShadow = true;
  tier0.add(feetMesh);

  // Sculpted Bakelite Base Plinth (planar footprint det = +1 via rotateX(-PI/2))
  const plinthShape = makeRoundedRectShape(dims.bodyWidthM + 0.006, dims.bodyDepthM + 0.006, 0.028);
  const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, {
    depth: plinthH,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  plinthGeo.rotateX(-Math.PI / 2);
  plinthGeo.computeVertexNormals();
  disposables.push(plinthGeo);
  const plinthMesh = new THREE.Mesh(plinthGeo, bakeliteMat);
  plinthMesh.name = 'BakeliteBasePlinth';
  plinthMesh.position.y = plinthY;
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  tier0.add(plinthMesh);

  // Slide-Out Galvanized Crumb Tray (`CrumbTrayPivot`) exiting rear (-X)
  const crumbTrayPivot = new THREE.Group();
  crumbTrayPivot.name = 'CrumbTrayPivot';
  crumbTrayPivot.position.set(0, plinthY + 0.009, 0);

  const trayW = dims.bodyWidthM - 0.038;
  const trayD = dims.bodyDepthM - 0.044;
  const trayParts: THREE.BufferGeometry[] = [];
  const trayPanBase = new THREE.BoxGeometry(trayW, 0.008, trayD);
  trayPanBase.translate(-0.006, 0, 0);
  trayParts.push(trayPanBase);
  // Stamped longitudinal stiffener ribs merged with tray pan (1 draw call)
  for (const rz of [-trayD * 0.25, 0, trayD * 0.25]) {
    const ribG = new THREE.BoxGeometry(trayW - 0.025, 0.003, 0.006);
    ribG.translate(-0.006, 0.005, rz);
    trayParts.push(ribG);
  }
  const mergedTrayPanGeo = mergeGeometries(trayParts, false)!;
  trayParts.forEach((g) => g.dispose());
  const trayHandleGeo = new THREE.BoxGeometry(0.018, 0.014, Math.min(0.095, trayD * 0.65));
  disposables.push(mergedTrayPanGeo, trayHandleGeo);

  const trayPan = new THREE.Mesh(mergedTrayPanGeo, cavityMetalMat);
  crumbTrayPivot.add(trayPan);

  const trayPull = new THREE.Mesh(trayHandleGeo, chromeTrimMat);
  trayPull.position.set(-halfW - 0.004, 0, 0);
  crumbTrayPivot.add(trayPull);

  tagInteractivePart(crumbTrayPivot, {
    partId: 'toaster_crumb_tray',
    label: 'Slide-Out Galvanized Crumb Tray',
    roleSummary: 'Removable bottom catch pan beneath all bread slots for quick cleaning.',
    materialSpec: 'Stamped galvanized sheet steel + brushed chrome rear finger pull',
    loadOrRatingSpec: '13.5 cm rear slide travel along -X · clears all heating chambers',
    proceduralGeometryNote: 'Kinematic sliding sub-group (`CrumbTrayPivot`) translating along local -X with stamped stiffening ribs.',
    realWorldMechanismNote: 'Catches dry toast crumbs falling past the open bottom of the bread carriage to prevent scorching inside the heating bay.',
    joint: {
      jointId: 'toaster_crumb_tray_slide',
      kind: 'slide',
      axis: [-1, 0, 0],
      pivotLocal: [0, plinthY + 0.009, 0],
      minLimit: 0,
      maxLimit: 0.135,
      currentValue: crumbTrayOut01 * 0.135,
      recipeParamKey: 'crumbTrayOut01',
      dispatchActionId: 'toaster_toggle_crumb_tray',
      actionLabel: 'Slide Crumb Tray In / Out',
    },
  });
  tier0.add(crumbTrayPivot);

  // Rear Strain-Relief Collar + Twist-Free Parallel-Transport Braided Power Cord
  const collarGeo = new THREE.CylinderGeometry(0.009, 0.012, 0.022, 14);
  collarGeo.rotateZ(Math.PI / 2);
  disposables.push(collarGeo);
  const strainCollar = new THREE.Mesh(collarGeo, rubberFootMat);
  strainCollar.position.set(-halfW - 0.008, plinthY + 0.012, halfD * 0.42);
  tier0.add(strainCollar);

  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-halfW - 0.014, plinthY + 0.012, halfD * 0.42),
    new THREE.Vector3(-halfW - 0.055, 0.014, halfD * 0.56),
    new THREE.Vector3(-halfW - 0.095, 0.008, halfD * 0.25),
    new THREE.Vector3(-halfW - 0.072, 0.008, -halfD * 0.18),
    new THREE.Vector3(-halfW - 0.032, 0.008, -halfD * 0.35),
  ]);
  const cordGeo = buildBishopTubeGeometry(cordCurve, 28, 10, () => 0.0042);
  disposables.push(cordGeo);
  const cordMesh = new THREE.Mesh(cordGeo, braidedCordMat);
  cordMesh.name = 'BraidedPowerCord';
  cordMesh.castShadow = true;
  tier0.add(cordMesh);

  // Molded 2-Prong NEMA Plug Head at end of cord stub
  const plugBodyGeo = new THREE.BoxGeometry(0.026, 0.018, 0.024);
  const prongParts: THREE.BufferGeometry[] = [];
  for (const pz of [-0.006, 0.006]) {
    const pg = new THREE.BoxGeometry(0.014, 0.002, 0.006);
    pg.translate(0.019, 0, pz);
    prongParts.push(pg);
  }
  const mergedProngsGeo = mergeGeometries(prongParts, false)!;
  prongParts.forEach((g) => g.dispose());
  disposables.push(plugBodyGeo, mergedProngsGeo);
  const plugGroup = new THREE.Group();
  plugGroup.position.set(-halfW - 0.024, 0.011, -halfD * 0.36);
  plugGroup.rotation.y = 0.28;
  plugGroup.add(new THREE.Mesh(plugBodyGeo, rubberFootMat));
  plugGroup.add(new THREE.Mesh(mergedProngsGeo, chromeTrimMat));
  tier0.add(plugGroup);
  root.add(tier0);

  // =========================================================================
  // TIER 1: Internal Heating Core, Mica Boards, Nichrome Ribbons, Electromagnet & Bread Carriage
  // =========================================================================
  const tier1 = new THREE.Group();
  tier1.name = 'Tier1_InternalHeatingAndCarriageCore';

  // Inner Structural Aluminized Reflector Frame (merged into 1 draw call)
  const bulkheadParts: THREE.BufferGeometry[] = [];
  const rearWallG = new THREE.BoxGeometry(0.006, bodyShellH - 0.014, dims.bodyDepthM - 0.034);
  rearWallG.translate(-halfW + 0.036, bodyBottomY + (bodyShellH - 0.014) * 0.5, 0);
  const frontWallG = new THREE.BoxGeometry(0.006, bodyShellH - 0.014, dims.bodyDepthM - 0.034);
  frontWallG.translate(halfW - 0.068, bodyBottomY + (bodyShellH - 0.014) * 0.5, 0);
  bulkheadParts.push(rearWallG, frontWallG);
  const mergedBulkheadGeo = mergeGeometries(bulkheadParts, false)!;
  bulkheadParts.forEach((g) => g.dispose());
  disposables.push(mergedBulkheadGeo);
  const bulkheadMesh = new THREE.Mesh(mergedBulkheadGeo, cavityMetalMat);
  bulkheadMesh.name = 'InternalReflectorBulkheads';
  tier1.add(bulkheadMesh);

  // Mica Insulator Boards + Glowing Nichrome 80/20 Heating Wire Arrays
  const heaterCoreGroup = new THREE.Group();
  heaterCoreGroup.name = 'NichromeElementArray';

  const micaW = dims.slotLengthM + 0.008;
  const micaH = 0.118;
  const micaY = bodyBottomY + 0.072;

  // Place heating walls on both sides of every bread slot (sharing center mica between adjacent slots)
  // Identify inner vs outer boards so authentic Bagel Mode dims outer crust-side elements!
  const wallSpecs: Array<{ z: number; isInnerFace: boolean }> = [];
  for (let i = 0; i < dims.slotCenterZs.length; i++) {
    const zc = dims.slotCenterZs[i];
    const halfSlot = dims.slotWidthM * 0.5 + 0.005;
    const zNeg = zc - halfSlot;
    const zPos = zc + halfSlot;
    const isOuterLeft = i === 0;
    const isOuterRight = i === dims.slotCenterZs.length - 1;
    wallSpecs.push({ z: zNeg, isInnerFace: !isOuterLeft });
    wallSpecs.push({ z: zPos, isInnerFace: !isOuterRight });
  }
  // Deduplicate closely spaced shared middle walls (within 10 mm)
  const uniqueWalls: Array<{ z: number; isInnerFace: boolean }> = [];
  for (const w of wallSpecs) {
    const existing = uniqueWalls.find((u) => Math.abs(u.z - w.z) < 0.011);
    if (existing) {
      existing.isInnerFace = existing.isInnerFace || w.isInnerFace;
    } else {
      uniqueWalls.push({ ...w });
    }
  }

  // Merge all mica boards (1 draw call), all inner nichrome ribbons (1 draw call), and all outer nichrome ribbons (1 draw call)
  const micaParts: THREE.BufferGeometry[] = [];
  const innerCoilParts: THREE.BufferGeometry[] = [];
  const outerCoilParts: THREE.BufferGeometry[] = [];

  for (const wall of uniqueWalls) {
    const mg = new THREE.BoxGeometry(micaW, micaH, 0.0025);
    mg.translate(slotCenterX, micaY, wall.z);
    micaParts.push(mg);

    const targetList = wall.isInnerFace ? innerCoilParts : outerCoilParts;
    for (let r = 0; r < 7; r++) {
      const ry = micaY - micaH * 0.4 + (r / 6) * (micaH * 0.8);
      for (const side of [-0.0022, 0.0022]) {
        const sg = new THREE.CylinderGeometry(0.0009, 0.0009, micaW - 0.012, 6);
        sg.rotateZ(Math.PI / 2);
        sg.translate(slotCenterX, ry, wall.z + side);
        targetList.push(sg);
      }
    }
  }

  if (micaParts.length > 0) {
    const mergedMica = mergeGeometries(micaParts, false)!;
    micaParts.forEach((g) => g.dispose());
    disposables.push(mergedMica);
    const micaMesh = new THREE.Mesh(mergedMica, micaBoardMat);
    micaMesh.name = 'MicaInsulatorArray';
    heaterCoreGroup.add(micaMesh);
  }
  if (innerCoilParts.length > 0) {
    const mergedInner = mergeGeometries(innerCoilParts, false)!;
    innerCoilParts.forEach((g) => g.dispose());
    disposables.push(mergedInner);
    const innerMesh = new THREE.Mesh(mergedInner, innerCoilMat);
    innerMesh.name = 'NichromeInnerCutSideCoils';
    heaterCoreGroup.add(innerMesh);
  }
  if (outerCoilParts.length > 0) {
    const mergedOuter = mergeGeometries(outerCoilParts, false)!;
    outerCoilParts.forEach((g) => g.dispose());
    disposables.push(mergedOuter);
    const outerMesh = new THREE.Mesh(mergedOuter, outerCoilMat);
    outerMesh.name = 'NichromeOuterCrustSideCoils';
    heaterCoreGroup.add(outerMesh);
  }

  tagInteractivePart(heaterCoreGroup, {
    partId: 'toaster_nichrome_elements',
    label: 'Mica Boards & Nichrome 80/20 Heating Elements',
    roleSummary: 'High-resistance nickel-chromium ribbons delivering radiant infrared browning.',
    materialSpec: 'Phlogopite mica insulator sheets + 80% Ni / 20% Cr resistance ribbon',
    loadOrRatingSpec: slotCount === 4 ? '1,500 W @ 120V AC · ~650°C glow' : '900 W @ 120V AC · ~650°C glow',
    proceduralGeometryNote: 'Multi-wall heating chamber with separate inner/outer emissive material groups so Bagel Mode dims outer crust-side elements in real time.',
    realWorldMechanismNote: 'In Bagel Mode, the controller cuts power to outer elements so the sliced inner face crisps while the chewy exterior only warms gently.',
    joint: {
      jointId: 'toaster_bagel_heat_zone',
      kind: 'static',
      axis: [0, 1, 0],
      pivotLocal: [slotCenterX, micaY, 0],
      minLimit: 0,
      maxLimit: 1,
      currentValue: bagelMode ? 1 : 0,
      recipeParamKey: 'bagelMode',
      dispatchActionId: 'toaster_toggle_bagel',
      actionLabel: 'Toggle Bagel Heat Zone',
    },
  });
  tier1.add(heaterCoreGroup);

  // Electromagnet Hold-Down Latch + Vertical Carriage Guide Rod + Helical Return Spring (front bay)
  const guideRailX = halfW - 0.044;
  const guideRodGeo = new THREE.CylinderGeometry(0.0038, 0.0038, bodyShellH - 0.022, 12);
  disposables.push(guideRodGeo);
  const guideRod = new THREE.Mesh(guideRodGeo, chromeTrimMat);
  guideRod.position.set(guideRailX, bodyBottomY + (bodyShellH - 0.022) * 0.5, 0);
  tier1.add(guideRod);

  // Bishop-frame Helical Return Spring coiled around the vertical guide rod
  const springPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const ang = t * Math.PI * 2 * 7.5;
    springPts.push(new THREE.Vector3(Math.cos(ang) * 0.0082, t * 0.095, Math.sin(ang) * 0.0082));
  }
  const returnSpringGeo = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(springPts), 40, 6, () => 0.0014);
  disposables.push(returnSpringGeo);
  const returnSpringMesh = new THREE.Mesh(returnSpringGeo, chromeTrimMat);
  returnSpringMesh.name = 'CarriageReturnSpring';
  returnSpringMesh.position.set(guideRailX, bodyBottomY + 0.024, 0);
  tier1.add(returnSpringMesh);

  // 12V Electromagnet Hold-Down Solenoid Coil at bottom of guide track
  const magnetGroup = new THREE.Group();
  magnetGroup.name = 'ElectromagnetLatchAssembly';
  magnetGroup.position.set(guideRailX, bodyBottomY + 0.016, 0);
  const coilBobbinGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.024, 18);
  const poleCoreGeo = new THREE.BoxGeometry(0.022, 0.028, 0.014);
  disposables.push(coilBobbinGeo, poleCoreGeo);
  magnetGroup.add(new THREE.Mesh(coilBobbinGeo, copperMagnetMat));
  const poleCore = new THREE.Mesh(poleCoreGeo, cavityMetalMat);
  poleCore.position.x = -0.008;
  magnetGroup.add(poleCore);

  tagInteractivePart(magnetGroup, {
    partId: 'toaster_electromagnet_latch',
    label: '12V Electromagnet Hold-Down Latch',
    roleSummary: 'Locks the spring-loaded bread carriage down until the timing microchip cuts current.',
    materialSpec: 'Enameled copper magnet wire coil + laminated silicon-steel U-core',
    loadOrRatingSpec: '12V DC hold coil · instant zero-current fail-safe pop-up on Cancel or completion',
    proceduralGeometryNote: 'Coaxial wound copper solenoid paired with a Bishop-frame helical return spring that compresses with carriage travel.',
    realWorldMechanismNote: 'Pushing the lever down closes the main heater switch and pulls a steel keeper plate onto this electromagnet; when the timer ends or Cancel is pressed, the coil de-energizes and the return spring pops the toast up.',
  });
  tier1.add(magnetGroup);

  // Self-Centering Wire Guides inside every slot (merged into 2 moving draw calls: -Z walls & +Z walls!)
  const centeringCages: Array<{ mesh: THREE.Object3D; baseZ: number; dirSign: number }> = [];
  for (const dirSign of [-1, 1]) {
    const wallSideParts: THREE.BufferGeometry[] = [];
    for (const zc of dims.slotCenterZs) {
      const zOff = zc + dirSign * (dims.slotWidthM * 0.5 - 0.0025);
      for (const bx of [-0.048, -0.016, 0.016, 0.048]) {
        const bg = new THREE.CylinderGeometry(0.0011, 0.0011, 0.108, 6);
        bg.translate(bx, 0, zOff);
        wallSideParts.push(bg);
      }
      for (const cy of [-0.046, 0.046]) {
        const cg = new THREE.CylinderGeometry(0.0011, 0.0011, dims.slotLengthM - 0.016, 6);
        cg.rotateZ(Math.PI / 2);
        cg.translate(0, cy, zOff);
        wallSideParts.push(cg);
      }
    }
    const mergedSideGeo = mergeGeometries(wallSideParts, false)!;
    wallSideParts.forEach((g) => g.dispose());
    disposables.push(mergedSideGeo);
    const cageMesh = new THREE.Mesh(mergedSideGeo, chromeTrimMat);
    cageMesh.name = dirSign < 0 ? 'SelfCenteringWireCagesNegZ' : 'SelfCenteringWireCagesPosZ';
    cageMesh.position.set(slotCenterX, bodyBottomY + 0.072, 0);
    tier1.add(cageMesh);
    centeringCages.push({ mesh: cageMesh, baseZ: 0, dirSign });
  }

  // =========================================================================
  // KINEMATIC BREAD CARRIAGE (`BreadCarriagePivot`) + FUTURE BREAD SOCKETS!
  // =========================================================================
  const breadCarriagePivot = new THREE.Group();
  breadCarriagePivot.name = 'BreadCarriagePivot';
  breadCarriagePivot.position.set(0, 0, 0);

  // Merge carriage crossbar + all per-slot lifter bars into 1 steel frame draw call
  const carriageSteelParts: THREE.BufferGeometry[] = [];
  const spineG = new THREE.BoxGeometry(0.016, 0.012, dims.bodyDepthM - 0.052);
  spineG.translate(guideRailX - 0.012, dims.lifterRestYM, 0);
  carriageSteelParts.push(spineG);
  for (const slotSpec of foodSlots) {
    const [sx, sy, sz] = slotSpec.restOriginLocalM;
    const barG = new THREE.BoxGeometry(dims.slotLengthM - 0.018, 0.005, 0.016);
    barG.translate(sx, sy, sz);
    carriageSteelParts.push(barG);
  }
  const mergedCarriageSteelGeo = mergeGeometries(carriageSteelParts, false)!;
  carriageSteelParts.forEach((g) => g.dispose());
  disposables.push(mergedCarriageSteelGeo);
  const carriageSteelMesh = new THREE.Mesh(mergedCarriageSteelGeo, cavityMetalMat);
  carriageSteelMesh.name = 'BreadCarriageLiftersFrame';
  breadCarriagePivot.add(carriageSteelMesh);

  // Ergonomic Front Push-Down Lever Handle (chrome arm + cap merged into 1 draw call)
  const leverChromeParts: THREE.BufferGeometry[] = [];
  const armG = new THREE.BoxGeometry(0.056, 0.008, 0.018);
  armG.translate(halfW - 0.004, dims.lifterRestYM + 0.022, 0);
  const capG = new THREE.BoxGeometry(0.014, 0.003, 0.036);
  capG.translate(halfW + 0.02, dims.lifterRestYM + 0.034, 0);
  leverChromeParts.push(armG, capG);
  const mergedLeverChromeGeo = mergeGeometries(leverChromeParts, false)!;
  leverChromeParts.forEach((g) => g.dispose());
  disposables.push(mergedLeverChromeGeo);
  breadCarriagePivot.add(new THREE.Mesh(mergedLeverChromeGeo, chromeTrimMat));

  const leverKnobShape = makeRoundedRectShape(0.026, 0.046, 0.008);
  const leverKnobGeo = new THREE.ExtrudeGeometry(leverKnobShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  leverKnobGeo.rotateX(-Math.PI / 2);
  leverKnobGeo.computeVertexNormals();
  disposables.push(leverKnobGeo);
  const leverKnob = new THREE.Mesh(leverKnobGeo, bakeliteMat);
  leverKnob.name = 'CarriageLeverKnob';
  leverKnob.position.set(halfW + 0.02, dims.lifterRestYM + 0.014, 0);
  leverKnob.castShadow = true;
  breadCarriagePivot.add(leverKnob);

  // Per-slot Bread Compatibility Sockets (`FOOD_SOCKET_BREAD_SLOT_1..N`) + optional Ghost Bread Fit Guides
  const foodSocketNodes: Array<{
    node: THREE.Object3D;
    slotIndex: number;
    innerSideSign: 1 | -1;
  }> = [];
  const breadGuideMeshes: THREE.Object3D[] = [];
  const breadSliceGuideGeo = new THREE.BoxGeometry(
    STANDARD_BREAD_SLICE_ENVELOPE_M.lengthX,
    STANDARD_BREAD_SLICE_ENVELOPE_M.heightY,
    STANDARD_BREAD_SLICE_ENVELOPE_M.thicknessZ,
  );
  disposables.push(breadSliceGuideGeo);

  for (const slotSpec of foodSlots) {
    const [sx, sy, sz] = slotSpec.restOriginLocalM;

    // Zero-geometry bread-attachment socket node preserved in ELYSIUM Multi-LOD GLB & Three.js Port!
    const foodSocketNode = new THREE.Object3D();
    foodSocketNode.name = slotSpec.socketId;
    foodSocketNode.position.set(sx, sy + 0.003, sz);
    foodSocketNode.userData = {
      foodSlot: {
        ...slotSpec,
        slotOccupied: false,
      },
    };
    breadCarriagePivot.add(foodSocketNode);
    const innerSideSign: 1 | -1 = slotSpec.radiantHeaterSides.bagel[0] === 'front_z_pos' ? 1 : -1;
    foodSocketNodes.push({ node: foodSocketNode, slotIndex: slotSpec.slotIndex, innerSideSign });

    // Optional Ghost Bread-Fit Clearance Guide (11.6 × 11.8 × 1.8 cm slice envelope)
    // Marked `isHitProxy = true` and `ignoreCollider = true` so it NEVER leaks into GLB exports or colliders!
    const guideGroup = new THREE.Group();
    guideGroup.name = `BreadFitClearanceGuide_${slotSpec.slotIndex}`;
    guideGroup.position.set(sx, sy + 0.003 + STANDARD_BREAD_SLICE_ENVELOPE_M.heightY * 0.5, sz);
    guideGroup.visible = showBreadGuide;
    guideGroup.userData.isHitProxy = true;
    guideGroup.userData.ignoreCollider = true;

    const guideFill = new THREE.Mesh(breadSliceGuideGeo, guideFillMat);
    guideFill.userData.isHitProxy = true;
    guideFill.userData.ignoreCollider = true;
    const guideWire = new THREE.Mesh(breadSliceGuideGeo, guideWireMat);
    guideWire.userData.isHitProxy = true;
    guideWire.userData.ignoreCollider = true;
    guideGroup.add(guideFill, guideWire);

    breadCarriagePivot.add(guideGroup);
    breadGuideMeshes.push(guideGroup);
  }

  // Live mounted bread slice/bagel instances riding inside `FOOD_SOCKET_BREAD_SLOT_1..N`
  let mountedBreadDisposables: Array<{ dispose: () => void }> = [];
  let mountedBreadHandles: Array<
    | { kind: 'slice'; inst: LiveBreadSliceInstance; innerSideSign: 1 | -1 }
    | { kind: 'bagel'; inst: LiveBagelHalfInstance; innerSideSign: 1 | -1 }
  > = [];

  const clearMountedBread = () => {
    for (const s of foodSocketNodes) {
      while (s.node.children.length > 0) {
        s.node.remove(s.node.children[0]);
      }
      if (s.node.userData?.foodSlot) {
        s.node.userData.foodSlot.slotOccupied = false;
      }
    }
    mountedBreadDisposables.forEach((d) => d.dispose());
    mountedBreadDisposables = [];
    mountedBreadHandles = [];
  };

  const mountBreadIntoSockets = (mode: 'empty' | 'pullman_white' | 'country_sourdough' | 'bagel_half') => {
    clearMountedBread();
    loadedBreadMode = mode;
    loadedBreadFrontToast01 = 0;
    loadedBreadBackToast01 = 0;
    if (mode === 'empty') return;

    for (const s of foodSocketNodes) {
      if (mode === 'bagel_half') {
        const bagelInst = buildProceduralBagelHalfMesh(
          {
            seed: recipe.seed + s.slotIndex * 19,
            topping: 'everything',
            cutToast01: 0,
            spread: 'none',
            butterMelt01: 0,
            cutSideSign: s.innerSideSign,
          },
          mountedBreadDisposables,
        );
        // Center bagel half slightly toward its domed back so it clears the 36mm slot cleanly
        bagelInst.group.position.z = s.innerSideSign * 0.005;
        s.node.add(bagelInst.group);
        mountedBreadHandles.push({ kind: 'bagel', inst: bagelInst, innerSideSign: s.innerSideSign });
      } else {
        const sliceInst = buildProceduralBreadSliceMesh(
          {
            seed: recipe.seed + s.slotIndex * 17,
            style: mode,
            thicknessM: STANDARD_BREAD_SLICE_ENVELOPE_M.thicknessZ,
            frontToast01: 0,
            backToast01: 0,
            spread: 'none',
            butterMelt01: 0,
            includeButterPat: false,
          },
          mountedBreadDisposables,
        );
        s.node.add(sliceInst.group);
        mountedBreadHandles.push({ kind: 'slice', inst: sliceInst, innerSideSign: s.innerSideSign });
      }
      if (s.node.userData?.foodSlot) {
        s.node.userData.foodSlot.slotOccupied = true;
      }
    }
  };

  const applyToastToMountedBread = () => {
    for (const h of mountedBreadHandles) {
      if (h.kind === 'bagel') {
        // Bagel cut face always faces the inner center coil
        h.inst.setToastLevel(loadedBreadFrontToast01);
      } else {
        // Map inner vs outer coil browning onto +Z (front) and -Z (back) faces accurately
        const posZToast = h.innerSideSign > 0 ? loadedBreadFrontToast01 : loadedBreadBackToast01;
        const negZToast = h.innerSideSign > 0 ? loadedBreadBackToast01 : loadedBreadFrontToast01;
        h.inst.setToastLevels(posZToast, negZToast);
      }
    }
  };

  tagInteractivePart(breadCarriagePivot, {
    partId: 'toaster_bread_carriage_lever',
    label: `Spring-Loaded Bread Carriage & ${slotCount} Bread Sockets`,
    roleSummary: 'Lowers mounted bread/bagels into the heating bay and spring-pops upward on completion.',
    materialSpec: 'Stamped stainless steel lifter bars + Bakelite grip handle + chrome insert',
    loadOrRatingSpec: `72 mm drop · +18 mm High-Lift peek · ${slotCount}× FOOD_SOCKET_BREAD_SLOT (max 13.4×12.4×3.2 cm)`,
    proceduralGeometryNote: `Kinematic slide group (\`BreadCarriagePivot\`) parenting ${slotCount} zero-geometry \`FOOD_SOCKET_BREAD_SLOT_N\` nodes so future procedural bread rides automatically.`,
    realWorldMechanismNote: 'Depressing the front lever compresses the helical return spring, closes the self-centering wire cages around any slice thickness, and latches onto the 12V electromagnet.',
    joint: {
      jointId: 'toaster_carriage_slide',
      kind: 'slide',
      axis: [0, -1, 0],
      pivotLocal: [0, 0, 0],
      minLimit: -dims.highLiftM,
      maxLimit: dims.carriageDropM,
      currentValue: isToasting ? dims.carriageDropM : 0,
      recipeParamKey: 'leverDown01',
      dispatchActionId: 'toaster_toggle_toast',
      actionLabel: isToasting ? 'Cancel & Pop Up Carriage' : 'Push Lever & Start Toasting',
    },
  });

  tier1.add(breadCarriagePivot);
  root.add(tier1);

  // =========================================================================
  // TIER 2: Sculpted Outer Shell, True-Aperture Chrome Top Deck & Control Fascia
  // =========================================================================
  const tier2 = new THREE.Group();
  tier2.name = 'Tier2_OuterShellAndControlFascia';

  // Top Polished Chrome Deck with TRUE CW `shape.holes` Bread Slot Apertures!
  const deckShape = makeRoundedRectShape(dims.bodyWidthM - 0.012, dims.bodyDepthM - 0.012, 0.024);
  for (const zc of dims.slotCenterZs) {
    // Remember planar footprint mapping: (x_2d = +X, y_2d = -Z) -> after rotateX(-PI/2), world Z = -y_2d
    deckShape.holes.push(
      makeRoundedRectHoleCW(dims.slotLengthM, dims.slotWidthM, 0.009, slotCenterX, -zc),
    );
  }
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 3,
  });
  deckGeo.rotateX(-Math.PI / 2);
  deckGeo.computeVertexNormals();
  disposables.push(deckGeo);
  const topDeckMesh = new THREE.Mesh(deckGeo, chromeTrimMat);
  topDeckMesh.name = 'ToasterTopDeckWithTrueSlots';
  topDeckMesh.position.y = dims.topDeckYM - 0.012;
  topDeckMesh.castShadow = true;
  topDeckMesh.receiveShadow = true;

  tagInteractivePart(topDeckMesh, {
    partId: 'toaster_top_deck_slots',
    label: `Polished Chrome Top Deck (${slotCount} Extra-Wide 36 mm Slots)`,
    roleSummary: 'True-aperture bread entry deck with rounded stadium rims to guide slices cleanly.',
    materialSpec: '304 mirror-polished stainless steel top plate with rolled slot lips',
    loadOrRatingSpec: `${slotCount}× 142 × 36 mm wide slots — fits sandwich bread, sourdough, waffles & bagels`,
    proceduralGeometryNote: `Planar CCW rounded-rect \`THREE.Shape\` with ${slotCount} true clockwise (\`CW\`) \`shape.holes\` extruded with det = +1 (\`rotateX(-PI/2)\`).`,
    realWorldMechanismNote: 'Wide 36 mm slot apertures accommodate thick artisanal slices and halved bagels without snagging on the upper bezel lip.',
  });
  tier2.add(topDeckMesh);

  // Side Housing Panels (Left -Z static rear shell + Right +Z cutaway-capable hero side shell!)
  const wallThickness = 0.012;
  const sideProfileShape = makeRoundedRectShape(dims.bodyWidthM - 0.014, bodyShellH - 0.006, 0.02);
  const sideWallGeo = new THREE.ExtrudeGeometry(sideProfileShape, {
    depth: wallThickness,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  sideWallGeo.translate(0, 0, -wallThickness * 0.5);
  sideWallGeo.computeVertexNormals();
  disposables.push(sideWallGeo);

  const rearSideShell = new THREE.Mesh(sideWallGeo, shellMat);
  rearSideShell.name = 'RearSideHousingShell';
  rearSideShell.position.set(0, bodyBottomY + bodyShellH * 0.5, -halfD + wallThickness * 0.5 + 0.003);
  rearSideShell.castShadow = true;
  rearSideShell.receiveShadow = true;
  tier2.add(rearSideShell);

  const frontSideShellGroup = new THREE.Group();
  frontSideShellGroup.name = 'FrontCutawaySideShell';
  frontSideShellGroup.position.set(0, bodyBottomY + bodyShellH * 0.5, halfD - wallThickness * 0.5 - 0.003);

  const frontSideShell = new THREE.Mesh(sideWallGeo, shellMat);
  frontSideShell.castShadow = true;
  frontSideShell.receiveShadow = true;
  frontSideShellGroup.add(frontSideShell);

  // Stamped Meraki Forge Emblem Plate mounted atop the front bevel (`wallThickness*0.5 + bevelThickness + 0.001`)
  const badgeGeo = new THREE.BoxGeometry(0.088, 0.026, 0.003);
  disposables.push(badgeGeo);
  const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
  badgeMesh.position.set(-0.016, -0.024, wallThickness * 0.5 + 0.005);
  frontSideShellGroup.add(badgeMesh);

  // Retro Chrome Horizontal Speed-Line Ribbing (merged into 1 draw call per side)
  const frontRibParts: THREE.BufferGeometry[] = [];
  const rearRibParts: THREE.BufferGeometry[] = [];
  for (const ry of [0.032, 0.018]) {
    const fg = new THREE.BoxGeometry(dims.bodyWidthM - 0.056, 0.0045, 0.004);
    fg.translate(0, ry, wallThickness * 0.5 + 0.004);
    frontRibParts.push(fg);
    const rg = new THREE.BoxGeometry(dims.bodyWidthM - 0.056, 0.0045, 0.004);
    rg.translate(0, ry, -wallThickness * 0.5 - 0.004);
    rearRibParts.push(rg);
  }
  const frontRibGeo = mergeGeometries(frontRibParts, false)!;
  const rearRibGeo = mergeGeometries(rearRibParts, false)!;
  frontRibParts.forEach((g) => g.dispose());
  rearRibParts.forEach((g) => g.dispose());
  disposables.push(frontRibGeo, rearRibGeo);
  frontSideShellGroup.add(new THREE.Mesh(frontRibGeo, chromeTrimMat));
  rearSideShell.add(new THREE.Mesh(rearRibGeo, chromeTrimMat));
  tier2.add(frontSideShellGroup);

  // Rear (-X) End Wall with Retro Bakelite Carry Handle
  const endWallProfile = makeRoundedRectShape(dims.bodyDepthM - 0.016, bodyShellH - 0.006, 0.02);
  const rearEndGeo = new THREE.ExtrudeGeometry(endWallProfile, {
    depth: wallThickness,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  rearEndGeo.translate(0, 0, -wallThickness * 0.5);
  rearEndGeo.rotateY(-Math.PI / 2); // Side-profile det = +1 law
  rearEndGeo.computeVertexNormals();
  disposables.push(rearEndGeo);

  const rearEndWall = new THREE.Mesh(rearEndGeo, shellMat);
  rearEndWall.name = 'RearEndHousingWall';
  rearEndWall.position.set(-halfW + wallThickness * 0.5 + 0.003, bodyBottomY + bodyShellH * 0.5, 0);
  rearEndWall.castShadow = true;
  rearEndWall.receiveShadow = true;
  tier2.add(rearEndWall);

  // Front (+X) Control Fascia End Wall with TRUE CW Vertical Lever Track Aperture (`shape.holes`)!
  const frontWallProfile = makeRoundedRectShape(dims.bodyDepthM - 0.016, bodyShellH - 0.006, 0.02);
  // Cut true vertical slot hole centered at z=0 (x_2d=0), y_2d offset matching lever travel
  const leverSlotMidY = dims.lifterRestYM + 0.022 - dims.carriageDropM * 0.5 - (bodyBottomY + bodyShellH * 0.5);
  frontWallProfile.holes.push(
    makeRoundedRectHoleCW(0.022, dims.carriageDropM + dims.highLiftM + 0.022, 0.008, 0, leverSlotMidY),
  );
  const frontEndGeo = new THREE.ExtrudeGeometry(frontWallProfile, {
    depth: wallThickness,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  frontEndGeo.translate(0, 0, -wallThickness * 0.5);
  frontEndGeo.rotateY(-Math.PI / 2); // det = +1
  frontEndGeo.computeVertexNormals();
  disposables.push(frontEndGeo);

  const frontEndWall = new THREE.Mesh(frontEndGeo, shellMat);
  frontEndWall.name = 'FrontControlFasciaWall';
  frontEndWall.position.set(halfW - wallThickness * 0.5 - 0.003, bodyBottomY + bodyShellH * 0.5, 0);
  frontEndWall.castShadow = true;
  frontEndWall.receiveShadow = true;
  tier2.add(frontEndWall);

  // =========================================================================
  // FRONT CONTROL PANEL (+X Face): Browning Shade Dial (1–6), Mode Fascia & 3 Backlit Buttons
  // =========================================================================
  const frontFaceX = halfW + 0.002; // Offset cleanly past bevelThickness so nothing is buried!

  // Live Status Fascia Display Plate mounted on the lower +X face
  const fasciaW = Math.min(0.132, dims.bodyDepthM - 0.036);
  const fasciaGeo = new THREE.BoxGeometry(0.004, 0.042, fasciaW);
  disposables.push(fasciaGeo);
  const fasciaMesh = new THREE.Mesh(fasciaGeo, fasciaMat);
  fasciaMesh.name = 'ToasterFasciaStatusPlate';
  fasciaMesh.position.set(frontFaceX, bodyBottomY + 0.028, 0);
  tier2.add(fasciaMesh);

  // Rotary Browning Shade Dial (1–6) (`BrowningDialPivot`) positioned on the -Z side of the front fascia
  const dialZ = -Math.min(0.054, dims.bodyDepthM * 0.28);
  const dialY = bodyBottomY + 0.095;

  const dialBezelGeo = new THREE.CylinderGeometry(0.024, 0.025, 0.005, 24);
  dialBezelGeo.rotateZ(-Math.PI / 2);
  disposables.push(dialBezelGeo);
  const dialBezelMesh = new THREE.Mesh(dialBezelGeo, [bakeliteMat, dialBezelMat, bakeliteMat]);
  dialBezelMesh.position.set(frontFaceX + 0.001, dialY, dialZ);
  tier2.add(dialBezelMesh);

  const browningDialPivot = new THREE.Group();
  browningDialPivot.name = 'BrowningDialPivot';
  browningDialPivot.position.set(frontFaceX + 0.005, dialY, dialZ);

  const knobDrumGeo = new THREE.CylinderGeometry(0.0155, 0.017, 0.016, 20);
  knobDrumGeo.rotateZ(-Math.PI / 2);
  const knobPointerGeo = new THREE.BoxGeometry(0.019, 0.014, 0.0035);
  disposables.push(knobDrumGeo, knobPointerGeo);
  const knobDrum = new THREE.Mesh(knobDrumGeo, chromeTrimMat);
  knobDrum.position.x = 0.007;
  const knobPointer = new THREE.Mesh(knobPointerGeo, bakeliteMat);
  knobPointer.position.set(0.009, 0.007, 0);
  browningDialPivot.add(knobDrum, knobPointer);

  tagInteractivePart(browningDialPivot, {
    partId: 'toaster_browning_shade_dial',
    label: '6-Level Rotary Browning Shade Dial',
    roleSummary: 'Potentiometer timing dial setting toast darkness from Light (1) to Deep Crisp (6).',
    materialSpec: 'Knurled chrome-plated knob + 256px procedural 1–6 scale bezel',
    loadOrRatingSpec: '6 detents · scales cycle time from 70s (Shade 1) to 195s (Shade 6)',
    proceduralGeometryNote: 'Rotary pivot (`BrowningDialPivot`) rotating around local +X across 260° arc, synced with HUD & bottom-dock slider.',
    realWorldMechanismNote: 'Adjusts the resistance entering the RC/microcontroller timer that determines how long the 12V electromagnet holds the carriage down.',
    joint: {
      jointId: 'toaster_browning_dial_twist',
      kind: 'twist',
      axis: [1, 0, 0],
      pivotLocal: [frontFaceX + 0.005, dialY, dialZ],
      minLimit: -2.27,
      maxLimit: 2.27,
      currentValue: animDialRad,
      recipeParamKey: 'shadeLevel',
      dispatchActionId: 'toaster_cycle_shade',
      actionLabel: 'Step Browning Shade (1–6)',
    },
  });
  tier2.add(browningDialPivot);

  // 3 Backlit Physical Push-Buttons on +Z side of front fascia: Bagel, Defrost, Cancel
  const btnZ = Math.min(0.054, dims.bodyDepthM * 0.28);
  const btnGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.012, 18);
  btnGeo.rotateZ(-Math.PI / 2);
  const btnRingGeo = new THREE.TorusGeometry(0.0125, 0.0018, 8, 20);
  btnRingGeo.rotateY(Math.PI / 2);
  disposables.push(btnGeo, btnRingGeo);

  const makeModeButton = (opts: {
    pivotName: string;
    partId: string;
    label: string;
    roleSummary: string;
    yPos: number;
    ledMat: THREE.MeshStandardMaterial;
    actionId: string;
    actionLabel: string;
    paramKey: string;
    mechNote: string;
  }) => {
    const pivot = new THREE.Group();
    pivot.name = opts.pivotName;
    pivot.position.set(frontFaceX + 0.003, opts.yPos, btnZ);

    const cap = new THREE.Mesh(btnGeo, chromeTrimMat);
    cap.position.x = 0.004;
    const ledRing = new THREE.Mesh(btnRingGeo, opts.ledMat);
    ledRing.position.x = 0.002;
    pivot.add(cap, ledRing);

    tagInteractivePart(pivot, {
      partId: opts.partId,
      label: opts.label,
      roleSummary: opts.roleSummary,
      materialSpec: 'Brushed chrome micro-switch plunger + translucent LED halo bezel',
      loadOrRatingSpec: 'Tactile 2.2 N momentary micro-switch · 3 mm travel',
      proceduralGeometryNote: `Push-button plunger (\`${opts.pivotName}\`) translating along -X on actuation with synced LED emissive feedback.`,
      realWorldMechanismNote: opts.mechNote,
      joint: {
        jointId: `${opts.partId}_press`,
        kind: 'spring',
        axis: [-1, 0, 0],
        pivotLocal: [frontFaceX + 0.003, opts.yPos, btnZ],
        minLimit: 0,
        maxLimit: 0.003,
        currentValue: 0,
        recipeParamKey: opts.paramKey,
        dispatchActionId: opts.actionId,
        actionLabel: opts.actionLabel,
      },
    });
    tier2.add(pivot);
    return pivot;
  };

  const bagelBtnPivot = makeModeButton({
    pivotName: 'BagelButtonPivot',
    partId: 'toaster_bagel_button',
    label: 'Bagel Mode Button (Inner-Only Heat)',
    roleSummary: 'Toasts cut interior faces at full power while gently warming outer crusts.',
    yPos: bodyBottomY + 0.124,
    ledMat: bagelLedMat,
    actionId: 'toaster_toggle_bagel',
    actionLabel: 'Toggle Bagel Mode',
    paramKey: 'bagelMode',
    mechNote: 'Switches a relay disconnecting the outer mica heating panels so sliced bagels crisp inside without burning the crust.',
  });

  const defrostBtnPivot = makeModeButton({
    pivotName: 'DefrostButtonPivot',
    partId: 'toaster_defrost_button',
    label: 'Defrost Mode Button (+25% Cycle)',
    roleSummary: 'Extends heating time by 25% to thaw frozen bread or waffles before browning.',
    yPos: bodyBottomY + 0.094,
    ledMat: defrostLedMat,
    actionId: 'toaster_toggle_defrost',
    actionLabel: 'Toggle Defrost Mode',
    paramKey: 'defrostMode',
    mechNote: 'Adds a calibrated pre-thaw interval before the normal shade browning curve so frozen slices finish golden rather than pale.',
  });

  const cancelBtnPivot = makeModeButton({
    pivotName: 'CancelButtonPivot',
    partId: 'toaster_cancel_button',
    label: 'Cancel / Instant Eject Button',
    roleSummary: 'Immediately interrupts the electromagnet latch to pop the carriage up.',
    yPos: bodyBottomY + 0.064,
    ledMat: cancelLedMat,
    actionId: 'toaster_cancel',
    actionLabel: 'Cancel & Pop Up Toast',
    paramKey: 'leverDown01',
    mechNote: 'Cuts DC power to the 12V hold-down solenoid and AC mains to the nichrome ribbons, letting the helical return spring eject the bread immediately.',
  });

  root.add(tier2);

  // =========================================================================
  // KINEMATIC & THERMAL SYNCHRONIZATION
  // =========================================================================
  const syncToasterVisuals = () => {
    const cycle = computeToasterCycleSpec({
      slotCount,
      shadeLevel,
      bagelMode,
      defrostMode,
      isToasting,
    });

    // Bread carriage vertical translation (positive animCarriage01 = down into heating chamber)
    const carriageY = -animCarriage01 * dims.carriageDropM + popBounceOffset;
    breadCarriagePivot.position.y = carriageY;

    // Return spring compresses linearly with carriage drop
    const compress01 = Math.max(0, animCarriage01);
    returnSpringMesh.scale.y = Math.max(0.32, 1.0 - compress01 * 0.62);

    // Self-centering wire cages squeeze inward by 4 mm when carriage lowers!
    for (const c of centeringCages) {
      c.mesh.position.z = c.baseZ - c.dirSign * compress01 * 0.0042;
    }

    // Crumb tray slides out rear (-X)
    crumbTrayPivot.position.x = -animTray01 * 0.135;

    // Side shell X-Ray cutaway slides/opens smoothly along +Z and fades slightly when open
    frontSideShellGroup.position.z =
      halfD - wallThickness * 0.5 - 0.003 + housingCutaway01 * 0.145;
    frontSideShellGroup.visible = housingCutaway01 < 0.92;

    // Dial rotation & backlit button states
    browningDialPivot.rotation.x = -animDialRad;
    bagelBtnPivot.position.x = frontFaceX + (bagelMode ? 0.001 : 0.003);
    defrostBtnPivot.position.x = frontFaceX + (defrostMode ? 0.001 : 0.003);
    cancelBtnPivot.position.x = frontFaceX + (isToasting ? 0.002 : 0.003);

    bagelLedMat.emissiveIntensity = bagelMode ? 1.55 : 0.06;
    defrostLedMat.emissiveIntensity = defrostMode ? 1.55 : 0.06;
    cancelLedMat.emissiveIntensity = isToasting ? 1.65 : 0.08;

    // Live glowing Nichrome coils (inner vs outer for authentic Bagel Mode!)
    const innerGlow = animHeat01 * cycle.innerCoilHeat01;
    const outerGlow = animHeat01 * cycle.outerCoilHeat01;
    innerCoilMat.emissiveIntensity = innerGlow * 3.1;
    outerCoilMat.emissiveIntensity = outerGlow * 3.1;

    // Toggle Bread Fit Clearance Guides
    for (const g of breadGuideMeshes) {
      g.visible = showBreadGuide;
    }

    // Expose live toaster telemetry directly on root.userData for future bread props & ELYSIUM scripts
    root.userData.toasterState = {
      slotCount,
      shadeLevel,
      bagelMode,
      defrostMode,
      isToasting,
      highLiftActive,
      toastProgress01: Number(toastProgress01.toFixed(3)),
      innerCoilHeat01: Number(innerGlow.toFixed(3)),
      outerCoilHeat01: Number(outerGlow.toFixed(3)),
      carriageDropM: Number((-carriageY).toFixed(4)),
      foodSocketIds: foodSlots.map((s) => s.socketId),
    };
  };

  syncToasterVisuals();

  // =========================================================================
  // VRM 1.0 HAND-GRIP & LOOK-TARGET ANCHORS
  // =========================================================================
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'toaster_lever_grip_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [halfW + 0.032, dims.lifterRestYM + 0.02, 0],
      rotationEuler: [0, -Math.PI / 2, 0],
    },
    {
      id: 'toaster_dial_grip_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      position: [frontFaceX + 0.022, dialY, dialZ],
      rotationEuler: [0, -Math.PI / 2, 0],
    },
    {
      id: 'toaster_slots_look_target',
      role: 'look_target',
      position: [slotCenterX, dims.topDeckYM + 0.015, 0],
      rotationEuler: [0, 0, 0],
    },
  ];

  // =========================================================================
  // INTERACTIVE BRIDGE (HUD + 3D CLICK + KEYBOARD)
  // =========================================================================
  const triggerToasterFoley = (freqHz: number, vel = 2.8) => {
    foleySynth.triggerImpact(vel, 0.85, {
      profile: 'metal_clang',
      baseFreqHz: freqHz,
      resonance: 0.72,
      decaySec: 0.24,
    });
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): ToasterApplianceOverlaySnapshot => {
      const cycle = computeToasterCycleSpec({
        slotCount,
        shadeLevel,
        bagelMode,
        defrostMode,
        isToasting,
      });
      return {
        kind: 'toaster_appliance',
        toasterName:
          slotCount === 4 ? 'Countertop Pop-Up Toaster (4-Slice)' : 'Countertop Pop-Up Toaster (2-Slice)',
        slotCount,
        shadeLevel,
        bagelMode,
        defrostMode,
        isToasting,
        highLiftActive,
        crumbTrayOut: crumbTrayOut01 > 0.5,
        cutawayOpen: housingCutaway01 > 0.45,
        showBreadGuide,
        loadedBreadMode,
        loadedBreadToast01: Number(Math.max(loadedBreadFrontToast01, loadedBreadBackToast01).toFixed(2)),
        toastProgress01: Number(toastProgress01.toFixed(3)),
        powerWatts: cycle.powerWatts,
        realWorldDurationSec: cycle.realWorldDurationSec,
        completedCycles,
        foodSocketIds: foodSlots.map((s) => s.socketId),
        slotClearanceLabel: `${Math.round(dims.slotLengthM * 1000)}×${Math.round(dims.slotWidthM * 1000)} mm wide-slot`,
        lastEvent,
      };
    },
    dispatchAction: (action: string, payload?: string) => {
      if (action === 'toaster_toggle_toast' || action === 'toaster_start_toast' || action === 'toaster_push_lever') {
        if (isToasting && action === 'toaster_toggle_toast') {
          isToasting = false;
          toastProgress01 = 0;
          popBounceVel = 0.24;
          triggerToasterFoley(840, 3.2);
          lastEvent = 'Cancelled — electromagnet released and carriage spring-popped up.';
        } else {
          isToasting = true;
          highLiftActive = false;
          toastProgress01 = 0;
          triggerToasterFoley(520, 2.2);
          lastEvent = `Lever latched down — toasting at Shade ${shadeLevel}${bagelMode ? ' (Bagel: inner coils high)' : ''}${defrostMode ? ' + Defrost' : ''}.`;
        }
        fasciaHandle.redraw({ shadeLevel, bagelMode, defrostMode, isToasting, progress01: toastProgress01 });
        syncToasterVisuals();
        return { toast: lastEvent };
      }

      if (action === 'toaster_cancel') {
        if (isToasting) {
          isToasting = false;
          toastProgress01 = 0;
          popBounceVel = 0.28;
          triggerToasterFoley(880, 3.4);
          lastEvent = 'Cancel pressed — 12V latch cut & carriage popped up.';
        } else {
          highLiftActive = false;
          lastEvent = 'Toaster already idle at rest.';
        }
        fasciaHandle.redraw({ shadeLevel, bagelMode, defrostMode, isToasting, progress01: toastProgress01 });
        syncToasterVisuals();
        return { toast: lastEvent };
      }

      if (action === 'toaster_toggle_bagel') {
        bagelMode = !bagelMode;
        triggerToasterFoley(680, 1.5);
        lastEvent = bagelMode
          ? 'Bagel Mode ON — inner cut-side nichrome coils full power, outer crust coils dimmed.'
          : 'Bagel Mode OFF — balanced dual-sided radiant heating.';
        fasciaHandle.redraw({ shadeLevel, bagelMode, defrostMode, isToasting, progress01: toastProgress01 });
        syncToasterVisuals();
        return { toast: lastEvent };
      }

      if (action === 'toaster_toggle_defrost') {
        defrostMode = !defrostMode;
        triggerToasterFoley(720, 1.5);
        lastEvent = defrostMode
          ? 'Defrost Mode ON — cycle extended +25% for frozen bread & waffles.'
          : 'Defrost Mode OFF — standard room-temperature cycle.';
        fasciaHandle.redraw({ shadeLevel, bagelMode, defrostMode, isToasting, progress01: toastProgress01 });
        syncToasterVisuals();
        return { toast: lastEvent };
      }

      if (action === 'toaster_cycle_shade' || action === 'toaster_set_shade') {
        const parsed = payload ? Number(payload) : NaN;
        shadeLevel = Number.isFinite(parsed) ? clampShadeLevel(parsed) : (shadeLevel % 6) + 1;
        triggerToasterFoley(600 + shadeLevel * 45, 1.4);
        lastEvent = `Browning dial set to Shade ${shadeLevel} of 6.`;
        fasciaHandle.redraw({ shadeLevel, bagelMode, defrostMode, isToasting, progress01: toastProgress01 });
        syncToasterVisuals();
        return { toast: lastEvent };
      }

      if (action === 'toaster_toggle_high_lift' || action === 'toaster_high_lift') {
        if (isToasting) {
          lastEvent = 'Cancel toasting first before engaging High-Lift peek.';
          return { toast: lastEvent };
        }
        highLiftActive = !highLiftActive;
        triggerToasterFoley(640, 1.6);
        lastEvent = highLiftActive
          ? 'High-Lift engaged (+18 mm above rest) for grabbing small muffins or pastries.'
          : 'Carriage returned to normal rest position.';
        syncToasterVisuals();
        return { toast: lastEvent };
      }

      if (action === 'toaster_toggle_crumb_tray') {
        crumbTrayOut01 = crumbTrayOut01 > 0.5 ? 0 : 1;
        triggerToasterFoley(440, 1.8);
        lastEvent = crumbTrayOut01 > 0.5
          ? 'Rear galvanized crumb tray slid out 13.5 cm for cleaning.'
          : 'Crumb tray latched flush into base plinth.';
        syncToasterVisuals();
        return { toast: lastEvent };
      }

      if (action === 'toaster_toggle_cutaway') {
        housingCutaway01 = housingCutaway01 > 0.45 ? 0 : 0.88;
        lastEvent = housingCutaway01 > 0.45
          ? 'Side shell X-Ray cutaway opened — inspect mica coils, return spring & 12V electromagnet.'
          : 'Outer shell closed.';
        syncToasterVisuals();
        return { toast: lastEvent };
      }

      if (action === 'toaster_toggle_bread_guide') {
        showBreadGuide = !showBreadGuide;
        lastEvent = showBreadGuide
          ? `Bread Fit Guide ON — showing ${slotCount}× FOOD_SOCKET_BREAD_SLOT clearance envelopes (11.6×11.8×1.8 cm slice).`
          : 'Bread Fit Guide hidden (clean empty slots).';
        syncToasterVisuals();
        return { toast: lastEvent };
      }

      if (action === 'toaster_set_bread') {
        const nextMode =
          payload === 'pullman_white' || payload === 'country_sourdough' || payload === 'bagel_half'
            ? payload
            : 'empty';
        mountBreadIntoSockets(nextMode);
        if (nextMode !== 'empty') {
          showBreadGuide = false;
          if (nextMode === 'bagel_half' && !bagelMode) {
            bagelMode = true;
          }
        }
        const label =
          nextMode === 'empty'
            ? 'Slots cleared (empty).'
            : nextMode === 'bagel_half'
              ? `Loaded ${slotCount} halved Everything Bagels into FOOD_SOCKET_BREAD_SLOT_1..${slotCount} (Bagel Mode auto-enabled!).`
              : `Loaded ${slotCount} fresh ${nextMode === 'country_sourdough' ? 'Country Sourdough' : 'Pullman White'} slices into FOOD_SOCKET_BREAD_SLOT_1..${slotCount}!`;
        lastEvent = label;
        triggerToasterFoley(520, 1.4);
        fasciaHandle.redraw({ shadeLevel, bagelMode, defrostMode, isToasting, progress01: toastProgress01 });
        syncToasterVisuals();
        return { toast: lastEvent };
      }
    },
  };

  let fasciaTimer = 0;

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, _elapsed: number, explodeM: number) => {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      const k = 1 - Math.exp(-11 * safeDt);

      // Advance live toasting cycle and auto-pop when 100% reached
      if (isToasting) {
        const cycle = computeToasterCycleSpec({
          slotCount,
          shadeLevel,
          bagelMode,
          defrostMode,
          isToasting: true,
        });
        toastProgress01 = Math.min(1, toastProgress01 + safeDt / cycle.simDurationSec);
        // Live Maillard browning on any bread slices/bagels mounted inside FOOD_SOCKET_BREAD_SLOT_1..N!
        if (mountedBreadHandles.length > 0) {
          const stepDelta = (safeDt / cycle.simDurationSec) * cycle.targetBrownness01;
          loadedBreadFrontToast01 = Math.min(1, loadedBreadFrontToast01 + stepDelta * cycle.innerCoilHeat01);
          loadedBreadBackToast01 = Math.min(1, loadedBreadBackToast01 + stepDelta * cycle.outerCoilHeat01);
          loadedBreadToastRedrawAccum += safeDt;
          if (loadedBreadToastRedrawAccum >= 0.22) {
            loadedBreadToastRedrawAccum = 0;
            applyToastToMountedBread();
          }
        }
        if (toastProgress01 >= 1) {
          isToasting = false;
          completedCycles += 1;
          toastProgress01 = 0;
          popBounceVel = 0.34;
          if (mountedBreadHandles.length > 0) {
            applyToastToMountedBread();
          }
          triggerToasterFoley(940, 4.0);
          lastEvent =
            mountedBreadHandles.length > 0
              ? `POP! Cycle #${completedCycles} complete — toast browned to ${Math.round(loadedBreadFrontToast01 * 100)}% and popped up!`
              : `POP! Cycle #${completedCycles} complete (Shade ${shadeLevel}) — bread sockets launched to rest height!`;
          fasciaHandle.redraw({ shadeLevel, bagelMode, defrostMode, isToasting, progress01: 0 });
        } else {
          fasciaTimer += safeDt;
          if (fasciaTimer >= 0.14) {
            fasciaTimer = 0;
            fasciaHandle.redraw({ shadeLevel, bagelMode, defrostMode, isToasting, progress01: toastProgress01 });
          }
        }
      }

      // Smooth damped carriage, spring pop-up overshoot bounce, tray slide, dial rotation & coil glow
      const targetCarriage01 = isToasting ? 1.0 : highLiftActive ? -(dims.highLiftM / dims.carriageDropM) : 0.0;
      animCarriage01 = THREE.MathUtils.lerp(animCarriage01, targetCarriage01, k);

      if (Math.abs(popBounceVel) > 0.001 || Math.abs(popBounceOffset) > 0.0004) {
        popBounceOffset += popBounceVel * safeDt;
        popBounceVel -= popBounceOffset * 180 * safeDt;
        popBounceVel *= Math.exp(-10 * safeDt);
        if (Math.abs(popBounceOffset) < 0.0003 && Math.abs(popBounceVel) < 0.002) {
          popBounceOffset = 0;
          popBounceVel = 0;
        }
      }

      animTray01 = THREE.MathUtils.lerp(animTray01, crumbTrayOut01, k);
      const targetHeat = isToasting ? 1.0 : 0.0;
      animHeat01 = THREE.MathUtils.lerp(animHeat01, targetHeat, 1 - Math.exp(-(isToasting ? 4.5 : 2.8) * safeDt));

      const targetDialRad = ((shadeLevel - 1) / 5) * (260 * Math.PI / 180) - (130 * Math.PI / 180);
      animDialRad = THREE.MathUtils.lerp(animDialRad, targetDialRad, k);

      // Multi-tier construction explode separation
      tier1.position.y = explodeM * 0.45;
      tier2.position.y = explodeM * 0.95;

      // Mark active animation flag so software WebGL finishes transitions smoothly without spinning idle
      root.userData.isAnimating =
        isToasting ||
        Math.abs(animCarriage01 - targetCarriage01) > 0.004 ||
        Math.abs(animTray01 - crumbTrayOut01) > 0.004 ||
        Math.abs(animHeat01 - targetHeat) > 0.008 ||
        Math.abs(popBounceOffset) > 0.0005;

      syncToasterVisuals();
      if (!isSoftwareGl && isToasting) {
        // Subtle 60Hz filament shimmer on GPU
        innerCoilMat.emissiveIntensity *= 0.96 + 0.04 * Math.sin(_elapsed * 18);
      }
    },
    dispose: () => {
      clearMountedBread();
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
