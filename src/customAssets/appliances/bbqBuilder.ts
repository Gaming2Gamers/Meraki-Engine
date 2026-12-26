import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { foleySynth } from '../../audio/foleySynth';
import { tagInteractivePart } from '../../export/elysiumSchema';
import {
  AssetInteractiveBridge,
  BbqGrillOverlaySnapshot,
  GeneratedAssetHandle,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import { hash01 } from '../../utils/hash';
import {
  BbqHeatSetting,
  classifyBbqDoneness,
  computeBbqSearColors,
  computeBbqTargetTelemetry,
  getBbqArchetypeSpec,
  stepBbqFoodCooking,
} from './bbqMath';
import { createBbqTexturePack } from './bbqTextures';

/**
 * Helper: builds a CCW circle Shape with `petalCount` CW teardrop/sector vent holes
 * for an authentic aluminum Daisy-Wheel Damper (`det = +1`).
 */
function buildDaisyWheelGeometry(radius: number, thickness: number, petalCount = 4): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, 0, Math.PI * 2, false);

  for (let i = 0; i < petalCount; i++) {
    const a0 = (i / petalCount) * Math.PI * 2 + 0.18;
    const a1 = a0 + (Math.PI * 2) / petalCount - 0.42;
    const rInner = radius * 0.28;
    const rOuter = radius * 0.78;
    // Clockwise hole winding for outer CCW shape
    const hole = new THREE.Path();
    hole.moveTo(Math.cos(a0) * rInner, Math.sin(a0) * rInner);
    hole.lineTo(Math.cos(a0) * rOuter, Math.sin(a0) * rOuter);
    const segs = 6;
    for (let s = 1; s <= segs; s++) {
      const a = a0 + ((a1 - a0) * s) / segs;
      hole.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
    }
    hole.lineTo(Math.cos(a1) * rInner, Math.sin(a1) * rInner);
    for (let s = segs - 1; s >= 1; s--) {
      const a = a0 + ((a1 - a0) * s) / segs;
      hole.lineTo(Math.cos(a) * rInner, Math.sin(a) * rInner);
    }
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0012,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: builds a side-burner stainless shelf deck with a TRUE CW circular burner cutout (`det = +1`).
 */
function buildSideBurnerDeckGeometry(w: number, d: number, holeRadius: number, thickness: number): THREE.ExtrudeGeometry {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const r = 0.012;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  shape.closePath();

  // Clockwise circular cutout for recessed side burner bowl
  const hole = new THREE.Path();
  hole.absarc(0, 0.01, holeRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: builds a sculpted double-walled curved stainless gas-grill roll-top hood (`det = +1`).
 * Sketched in `(x2d = +Z, y2d = +Y)`, centered along X, rotated `-Math.PI / 2` around Y.
 */
function buildGasHoodShellGeometry(width: number, depth: number, height: number): THREE.ExtrudeGeometry {
  const wall = 0.014;
  const shape = new THREE.Shape();
  // Outer profile in (+Z, +Y) starting from rear hinge (z=0, y=0) going up, arching forward to front lip (z=depth, y=0)
  shape.moveTo(0, 0);
  shape.lineTo(0, height * 0.72);
  shape.quadraticCurveTo(depth * 0.04, height, depth * 0.36, height);
  shape.quadraticCurveTo(depth * 0.88, height * 0.96, depth, height * 0.34);
  shape.lineTo(depth, 0);
  // Inner shell thickness return path
  shape.lineTo(depth - wall, 0);
  shape.lineTo(depth - wall, height * 0.33);
  shape.quadraticCurveTo(depth * 0.84, height * 0.88, depth * 0.36, height - wall);
  shape.quadraticCurveTo(depth * 0.1, height - wall, wall, height * 0.7);
  shape.lineTo(wall, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: builds an organic Ribeye Steak silhouette (`det = +1`).
 */
function buildRibeyeSteakGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.088, -0.024);
  s.bezierCurveTo(-0.095, 0.032, -0.048, 0.068, 0.018, 0.062);
  s.bezierCurveTo(0.082, 0.056, 0.104, 0.014, 0.088, -0.034);
  s.bezierCurveTo(0.072, -0.072, 0.012, -0.062, -0.032, -0.058);
  s.bezierCurveTo(-0.068, -0.054, -0.084, -0.046, -0.088, -0.024);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: builds a reusable analog bi-metal lid thermometer with a live rotating red needle.
 */
function buildAnalogThermometer(
  dialTex: THREE.Texture,
  chromeMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): { group: THREE.Group; needlePivot: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'BbqLidThermometer';

  const bezelGeo = new THREE.CylinderGeometry(0.034, 0.036, 0.014, 24);
  bezelGeo.rotateX(Math.PI / 2);
  const dialGeo = new THREE.CircleGeometry(0.029, 24);
  const dialMat = new THREE.MeshStandardMaterial({
    ...(dialTex ? { map: dialTex } : {}),
    roughness: 0.35,
    metalness: 0.05,
  });
  const glassGeo = new THREE.CircleGeometry(0.03, 24);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.26,
    clearcoat: 1.0,
  });
  const needleGeo = new THREE.BoxGeometry(0.0032, 0.022, 0.0016);
  needleGeo.translate(0, 0.009, 0);
  const needleMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.35,
    metalness: 0.2,
  });
  const pinGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.004, 12);
  pinGeo.rotateX(Math.PI / 2);

  disposables.push(bezelGeo, dialGeo, dialMat, glassGeo, glassMat, needleGeo, needleMat, pinGeo);

  const bezel = new THREE.Mesh(bezelGeo, chromeMat);
  const dial = new THREE.Mesh(dialGeo, dialMat);
  dial.position.z = 0.0074;
  const needlePivot = new THREE.Group();
  needlePivot.position.z = 0.0086;
  const needle = new THREE.Mesh(needleGeo, needleMat);
  const pin = new THREE.Mesh(pinGeo, chromeMat);
  needlePivot.add(needle, pin);
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.z = 0.0102;

  group.add(bezel, dial, needlePivot, glass);
  return { group, needlePivot };
}

/**
 * Helper: builds a reusable spoked wrought-iron wagon wheel for the Texas Offset Smoker.
 */
function buildWagonWheel(
  radius: number,
  ironMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const wheel = new THREE.Group();
  const rimGeo = new THREE.TorusGeometry(radius - 0.012, 0.012, 10, 28);
  const hubGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.034, 16);
  hubGeo.rotateX(Math.PI / 2);
  const spokeGeo = new THREE.CylinderGeometry(0.0055, 0.0055, (radius - 0.022) * 2, 8);
  disposables.push(rimGeo, hubGeo, spokeGeo);

  wheel.add(new THREE.Mesh(rimGeo, ironMat));
  wheel.add(new THREE.Mesh(hubGeo, ironMat));
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(spokeGeo, ironMat);
    spoke.rotation.z = (i * Math.PI) / 4;
    wheel.add(spoke);
  }
  return wheel;
}

interface BbqUtensilSocketCoords {
  tongs: [number, number, number];
  spatula: [number, number, number];
  brush: [number, number, number];
  rotationEuler: [number, number, number];
}

/**
 * Helper: builds a mounted chrome utensil rail with 3 hanging BBQ tools
 * (Spatula, Locking Tongs, and Brass-Bristle Grill Brush) plus exact VRM 1.0 grip coordinates.
 * Shares existing materials so static batching adds 0 extra draw calls!
 */
function buildHangingGrillUtensils(params: {
  parent: THREE.Object3D;
  origin: [number, number, number];
  railYaw: number;
  railLength: number;
  spacing: number;
  standoffDepth: number;
  chromeMat: THREE.Material;
  rubberMat: THREE.Material;
  darkMetalMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): BbqUtensilSocketCoords {
  const {
    parent,
    origin,
    railYaw,
    railLength,
    spacing,
    standoffDepth,
    chromeMat,
    rubberMat,
    darkMetalMat,
    disposables,
  } = params;

  const rack = new THREE.Group();
  rack.name = 'BbqUtensilRack';
  rack.position.set(origin[0], origin[1], origin[2]);
  rack.rotation.y = railYaw;

  const railGeo = new THREE.CylinderGeometry(0.0065, 0.0065, railLength, 10);
  railGeo.rotateZ(Math.PI / 2);
  const standoffGeo = new THREE.CylinderGeometry(0.0055, 0.0055, standoffDepth, 8);
  standoffGeo.rotateX(Math.PI / 2);
  const hookRingGeo = new THREE.TorusGeometry(0.011, 0.0024, 6, 12);
  const toolHandleGeo = new THREE.CylinderGeometry(0.0085, 0.0095, 0.12, 10);
  const toolNeckGeo = new THREE.CylinderGeometry(0.0038, 0.0042, 0.052, 8);
  const spatulaBladeGeo = new THREE.BoxGeometry(0.056, 0.088, 0.0028);
  const tongArmGeo = new THREE.BoxGeometry(0.011, 0.21, 0.0036);
  const tongPadGeo = new THREE.BoxGeometry(0.005, 0.072, 0.01);
  const tongCollarGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.016, 10);
  const brushHeadGeo = new THREE.BoxGeometry(0.052, 0.068, 0.016);
  const brushBristleGeo = new THREE.BoxGeometry(0.044, 0.056, 0.014);
  disposables.push(
    railGeo,
    standoffGeo,
    hookRingGeo,
    toolHandleGeo,
    toolNeckGeo,
    spatulaBladeGeo,
    tongArmGeo,
    tongPadGeo,
    tongCollarGeo,
    brushHeadGeo,
    brushBristleGeo,
  );

  // Horizontal chrome bar + twin mounting standoffs joined flush to shelf/rim
  const railMesh = new THREE.Mesh(railGeo, chromeMat);
  rack.add(railMesh);
  const postOffsetX = Math.max(0.05, railLength * 0.42);
  for (const sx of [-postOffsetX, postOffsetX]) {
    const post = new THREE.Mesh(standoffGeo, darkMetalMat);
    post.position.set(sx, 0, -standoffDepth * 0.5);
    rack.add(post);
  }

  // 1. Slotted Stainless Spatula (left slot)
  const spatX = -spacing;
  const spatGroup = new THREE.Group();
  spatGroup.name = 'BbqToolSpatula';
  spatGroup.position.set(spatX, 0, 0.006);
  const sRing = new THREE.Mesh(hookRingGeo, chromeMat);
  const sHandle = new THREE.Mesh(toolHandleGeo, rubberMat);
  sHandle.position.y = -0.072;
  const sNeck = new THREE.Mesh(toolNeckGeo, chromeMat);
  sNeck.position.set(0, -0.152, 0.004);
  sNeck.rotation.x = 0.14;
  const sBlade = new THREE.Mesh(spatulaBladeGeo, chromeMat);
  sBlade.position.set(0, -0.21, 0.01);
  sBlade.rotation.x = 0.12;
  spatGroup.add(sRing, sHandle, sNeck, sBlade);
  rack.add(spatGroup);

  // 2. Locking Scalloped BBQ Tongs (center slot)
  const tongsX = 0;
  const tongsGroup = new THREE.Group();
  tongsGroup.name = 'BbqToolTongs';
  tongsGroup.position.set(tongsX, 0, 0.006);
  const tRing = new THREE.Mesh(hookRingGeo, chromeMat);
  const tCollar = new THREE.Mesh(tongCollarGeo, darkMetalMat);
  tCollar.position.y = -0.02;
  const tArm1 = new THREE.Mesh(tongArmGeo, chromeMat);
  tArm1.position.set(-0.011, -0.124, 0);
  tArm1.rotation.z = -0.055;
  const tArm2 = new THREE.Mesh(tongArmGeo, chromeMat);
  tArm2.position.set(0.011, -0.124, 0);
  tArm2.rotation.z = 0.055;
  const tPad1 = new THREE.Mesh(tongPadGeo, rubberMat);
  tPad1.position.set(-0.015, -0.088, 0);
  tPad1.rotation.z = -0.055;
  const tPad2 = new THREE.Mesh(tongPadGeo, rubberMat);
  tPad2.position.set(0.015, -0.088, 0);
  tPad2.rotation.z = 0.055;
  tongsGroup.add(tRing, tCollar, tArm1, tArm2, tPad1, tPad2);
  rack.add(tongsGroup);

  // 3. Long-Handle Wire Grill Brush & Scraper (right slot)
  const brushX = spacing;
  const brushGroup = new THREE.Group();
  brushGroup.name = 'BbqToolGrillBrush';
  brushGroup.position.set(brushX, 0, 0.006);
  const bRing = new THREE.Mesh(hookRingGeo, chromeMat);
  const bHandle = new THREE.Mesh(toolHandleGeo, rubberMat);
  bHandle.position.y = -0.072;
  const bNeck = new THREE.Mesh(toolNeckGeo, chromeMat);
  bNeck.position.set(0, -0.152, 0.003);
  bNeck.rotation.x = 0.1;
  const bHead = new THREE.Mesh(brushHeadGeo, darkMetalMat);
  bHead.position.set(0, -0.205, 0.008);
  const bBristles = new THREE.Mesh(brushBristleGeo, chromeMat);
  bBristles.position.set(0, -0.205, 0.02);
  brushGroup.add(bRing, bHandle, bNeck, bHead, bBristles);
  rack.add(brushGroup);

  parent.add(rack);

  // Compute exact handle-grip socket coordinates in grill root local space
  const cosY = Math.cos(railYaw);
  const sinY = Math.sin(railYaw);
  const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    Number((origin[0] + lx * cosY + lz * sinY).toFixed(3)),
    Number((origin[1] + ly).toFixed(3)),
    Number((origin[2] - lx * sinY + lz * cosY).toFixed(3)),
  ];

  return {
    spatula: toWorld(spatX, -0.072, 0.02),
    tongs: toWorld(tongsX, -0.072, 0.02),
    brush: toWorld(brushX, -0.072, 0.02),
    rotationEuler: [0, Number(railYaw.toFixed(4)), 0],
  };
}


/**
 * Merges static, non-instanced, non-interactive descendant `THREE.Mesh` objects inside `container`
 * grouped by `THREE.Material`, preserving any dynamic pivots listed in `skipObjects`.
 * Keeps BBQ archetypes well below the AAA 48 draw-call Sanity Gate budget!
 */
function mergeStaticMeshesByMaterial(
  container: THREE.Object3D,
  skipObjects: Set<THREE.Object3D>,
  disposables: Array<{ dispose: () => void }>,
): void {
  container.updateMatrixWorld(true);
  const invContainer = new THREE.Matrix4().copy(container.matrixWorld).invert();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const toRemove: THREE.Mesh[] = [];

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== container) {
      if (skipObjects.has(cur) || cur.userData?.interactivePart || cur.userData?.kinematicJoint) {
        return true;
      }
      cur = cur.parent;
    }
    return false;
  };

  container.traverse((child) => {
    if (
      child instanceof THREE.Mesh &&
      !(child instanceof THREE.InstancedMesh) &&
      !Array.isArray(child.material) &&
      !isSkipped(child)
    ) {
      const baseGeo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
      // Normalize attributes to (position, normal, uv) so mergeGeometries never rejects mismatched channels
      for (const attrName of Object.keys(baseGeo.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
          baseGeo.deleteAttribute(attrName);
        }
      }
      if (!baseGeo.attributes.normal) {
        baseGeo.computeVertexNormals();
      }
      if (!baseGeo.attributes.uv) {
        const count = baseGeo.attributes.position.count;
        baseGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      const relMatrix = new THREE.Matrix4().multiplyMatrices(invContainer, child.matrixWorld);
      baseGeo.applyMatrix4(relMatrix);

      const list = buckets.get(child.material) ?? [];
      list.push(baseGeo);
      buckets.set(child.material, list);
      toRemove.push(child);
    }
  });

  // Only replace buckets with >= 2 meshes so singletons stay untouched
  const removable = new Set<THREE.Mesh>();
  for (const [mat, geos] of buckets.entries()) {
    if (geos.length < 2) {
      for (const g of geos) g.dispose();
      continue;
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    disposables.push(merged);
    const mergedMesh = new THREE.Mesh(merged, mat);
    mergedMesh.name = `${container.name}_MergedBatch`;
    container.add(mergedMesh);
    for (const m of toRemove) {
      if (m.material === mat) removable.add(m);
    }
  }

  for (const m of removable) {
    m.parent?.remove(m);
  }
}

/**
 * Builds the interactive **Backyard BBQ Grill & Smoker Station (`appliance_bbq_grill_v1`)**
 * across 3 complete procedural archetypes:
 *   0 — 4-Burner Stainless Gas Grill (side burner, LP tank, flavorizer tents, blue flame cones)
 *   1 — 22" Porcelain Charcoal Kettle (glossy enamel dome, CW daisy-wheel damper, glowing lump coal pyramid)
 *   2 — Texas Offset Barrel Smoker (heavy rolled steel drum, bolted firebox, tall exhaust stack, wagon wheels)
 */
export function buildBackyardBbqAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;
  const seed = recipe.seed || 7701;

  const archetypeSpec = getBbqArchetypeSpec(gp.archetype ?? 0);
  const textures = createBbqTexturePack(seed);
  disposables.push(textures);

  // --- Interactive runtime state (initialized deterministically from recipe) ---
  let heatSetting = Math.max(0, Math.min(3, Math.round(gp.heatSetting ?? 2))) as BbqHeatSetting;
  let ignited = heatSetting > 0;
  let lidOpenTarget01 = Math.max(0, Math.min(1, gp.lidOpen01 ?? 0.65));
  let damperOpen01 = Math.max(0, Math.min(1, gp.damperOpen01 ?? 0.75));
  let foodLoaded = (gp.foodLoaded ?? 1) >= 0.5;
  let woodChipsActive = (gp.woodChipsActive ?? (archetypeSpec.index === 2 ? 1 : 0)) >= 0.5;

  const initTelemetry = computeBbqTargetTelemetry({
    archetype: archetypeSpec,
    ignited,
    heatSetting,
    lidOpen01: lidOpenTarget01,
    damperOpen01,
    woodChipsActive,
  });
  let chamberTempF = initTelemetry.chamberTempF;
  let foodInternalTempF = foodLoaded ? (ignited ? 128.0 : 62.0) : 72.0;
  let foodSear01 = foodLoaded ? (ignited ? 0.36 : 0.0) : 0.0;
  let flipCount = 0;
  let servedPlates = 0;
  let flipAnimTimer = 0;
  let flipSpinBase = 0;
  let animLid01 = lidOpenTarget01;
  let animDamper01 = damperOpen01;
  let lastEvent = ignited
    ? `${archetypeSpec.label} lit at ${initTelemetry.chamberTempF}°F — click food to flip, lid to open/close, or knobs to tune heat.`
    : `${archetypeSpec.label} ready — ignite burners or coals to begin grilling.`;

  const root = new THREE.Group();
  root.name = 'BackyardBbqGrillRoot';

  // Explode construction tiers (cleanly separate lid, food, grates, heat bed, and cart chassis)
  const chassisTier = new THREE.Group();
  chassisTier.name = 'BbqChassisTier';
  const heatBedTier = new THREE.Group();
  heatBedTier.name = 'BbqHeatBedTier';
  const grateTier = new THREE.Group();
  grateTier.name = 'BbqGrateTier';
  const foodTier = new THREE.Group();
  foodTier.name = 'BbqFoodTier';
  const lidTier = new THREE.Group();
  lidTier.name = 'BbqLidTier';
  root.add(chassisTier, heatBedTier, grateTier, foodTier, lidTier);

  // --- Calibrated PBR Materials (roughness delta >= 0.25 across stainless, porcelain, cast iron, oak, rubber) ---
  const baseColor = new THREE.Color(recipe.materialParams.baseColor || archetypeSpec.defaultBaseColor);
  const accentColor = new THREE.Color(recipe.materialParams.accentColor || archetypeSpec.defaultAccentColor);

  const stainlessMat = new THREE.MeshPhysicalMaterial({
    color: archetypeSpec.index === 0 ? baseColor : new THREE.Color('#cfd6df'),
    ...(textures.brushedSteelTex ? { map: textures.brushedSteelTex } : {}),
    metalness: 0.9,
    roughness: 0.24,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef4fb'),
    metalness: 0.96,
    roughness: 0.1,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: archetypeSpec.index === 1 ? baseColor : new THREE.Color('#181c24'),
    metalness: 0.18,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    side: THREE.DoubleSide,
  });
  const smokerSteelMat = new THREE.MeshStandardMaterial({
    color: archetypeSpec.index === 2 ? baseColor : new THREE.Color('#20242d'),
    metalness: 0.56,
    roughness: 0.62,
  });
  const castIronMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1c1f25'),
    metalness: 0.42,
    roughness: 0.78,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#252a34'),
    metalness: 0.65,
    roughness: 0.48,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#14171d'),
    metalness: 0.04,
    roughness: 0.92,
  });
  const woodShelfMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2a16e'),
    ...(textures.woodShelfTex ? { map: textures.woodShelfTex } : {}),
    metalness: 0.04,
    roughness: 0.68,
  });
  const propaneWhiteMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e6eaf0'),
    metalness: 0.18,
    roughness: 0.38,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d4a23d'),
    metalness: 0.88,
    roughness: 0.26,
  });
  const accentTrimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.35,
    roughness: 0.32,
  });
  const flavorizerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8c96a4'),
    emissive: new THREE.Color('#ff4500'),
    emissiveIntensity: 0,
    metalness: 0.78,
    roughness: 0.42,
  });
  const emberBedMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#302524'),
    ...(textures.emberBedTex ? { map: textures.emberBedTex, emissiveMap: textures.emberBedTex } : {}),
    emissive: new THREE.Color('#ff4808'),
    emissiveIntensity: 0,
    metalness: 0.08,
    roughness: 0.9,
  });
  const charcoalChunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#232022'),
    emissive: new THREE.Color('#ff4e08'),
    emissiveIntensity: 0,
    metalness: 0.06,
    roughness: 0.92,
  });
  const propaneFlameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8'),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const fireFlameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ff7b1c'),
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  const smokeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d9dfe8'),
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  // Dynamic Maillard food materials
  const steakMat = new THREE.MeshStandardMaterial({ color: '#a84236', roughness: 0.54, metalness: 0.04 });
  const steakFatMat = new THREE.MeshStandardMaterial({ color: '#eedcc4', roughness: 0.45, metalness: 0.02 });
  const burgerMat = new THREE.MeshStandardMaterial({ color: '#9c4234', roughness: 0.68, metalness: 0.04 });
  const cheddarMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.34, metalness: 0.02 });
  const sausageMat = new THREE.MeshStandardMaterial({ color: '#b55434', roughness: 0.38, metalness: 0.05 });
  const cornMat = new THREE.MeshStandardMaterial({ color: '#e8c43a', roughness: 0.44, metalness: 0.02 });
  const huskMat = new THREE.MeshStandardMaterial({ color: '#4d7c3f', roughness: 0.78, metalness: 0.02 });
  const grillMarkMat = new THREE.MeshStandardMaterial({
    color: '#1b0f0a',
    roughness: 0.88,
    metalness: 0.02,
    transparent: true,
    opacity: 0.35,
  });

  disposables.push(
    stainlessMat,
    chromeMat,
    porcelainMat,
    smokerSteelMat,
    castIronMat,
    darkMetalMat,
    rubberMat,
    woodShelfMat,
    propaneWhiteMat,
    brassMat,
    accentTrimMat,
    flavorizerMat,
    emberBedMat,
    charcoalChunkMat,
    propaneFlameMat,
    fireFlameMat,
    smokeMat,
    steakMat,
    steakFatMat,
    burgerMat,
    cheddarMat,
    sausageMat,
    cornMat,
    huskMat,
    grillMarkMat,
  );

  // Tracked animated handles shared across archetypes
  let lidPivot = new THREE.Group();
  let lidOpenMaxRad = -1.28;
  let damperPivot: THREE.Object3D | null = null;
  let stackBafflePivot: THREE.Object3D | null = null;
  const burnerKnobPivots: THREE.Object3D[] = [];
  const thermometerNeedles: THREE.Group[] = [];
  let flameMesh: THREE.InstancedMesh | null = null;
  let flameBaseTransforms: Array<{ x: number; y: number; z: number; baseScale: number; phase: number }> = [];
  let grateSurfaceY = 0.88;
  let grateCenterX = 0;
  let grateCenterZ = 0;
  let grateScaleXZ = 1.0;
  let smokeOrigin = new THREE.Vector3(0, 0.94, 0);
  let smokeSpreadXZ = 0.24;
  let vrmAnchors: VrmAnchor[] = [];

  // ============================================================================
  // ARCHETYPE 0: 4-BURNER STAINLESS GAS GRILL (propane_4burner)
  // ============================================================================
  if (archetypeSpec.index === 0) {
    grateSurfaceY = 0.892;
    grateCenterX = 0;
    grateCenterZ = 0.01;
    grateScaleXZ = 1.0;
    smokeOrigin.set(0, 0.95, 0);
    smokeSpreadXZ = 0.28;
    lidOpenMaxRad = -1.32;

    // 1. Four caster wheels strictly grounded at y = 0
    const wheelR = 0.042;
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.026, 18);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.03, 12);
    hubGeo.rotateZ(Math.PI / 2);
    const forkGeo = new THREE.BoxGeometry(0.036, 0.058, 0.044);
    disposables.push(wheelGeo, hubGeo, forkGeo);
    const wheelCoords: Array<[number, number]> = [
      [-0.34, -0.2],
      [0.34, -0.2],
      [-0.34, 0.2],
      [0.34, 0.2],
    ];
    for (const [wx, wz] of wheelCoords) {
      const wMesh = new THREE.Mesh(wheelGeo, rubberMat);
      wMesh.position.set(wx, wheelR, wz);
      const hMesh = new THREE.Mesh(hubGeo, chromeMat);
      hMesh.position.set(wx, wheelR, wz);
      const fork = new THREE.Mesh(forkGeo, darkMetalMat);
      fork.position.set(wx, wheelR + 0.034, wz);
      chassisTier.add(wMesh, hMesh, fork);
    }

    // 2. Lower stainless cart cabinet & base plinth
    const baseDeckGeo = new THREE.BoxGeometry(0.8, 0.032, 0.52);
    const sideWallGeo = new THREE.BoxGeometry(0.024, 0.64, 0.5);
    const backWallGeo = new THREE.BoxGeometry(0.76, 0.64, 0.02);
    const doorGeo = new THREE.BoxGeometry(0.368, 0.59, 0.022);
    const doorHandleGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.28, 12);
    const standoffGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.028, 10);
    standoffGeo.rotateX(Math.PI / 2);
    disposables.push(baseDeckGeo, sideWallGeo, backWallGeo, doorGeo, doorHandleGeo, standoffGeo);

    const baseDeck = new THREE.Mesh(baseDeckGeo, darkMetalMat);
    baseDeck.position.set(0, 0.105, 0);
    const leftCabWall = new THREE.Mesh(sideWallGeo, stainlessMat);
    leftCabWall.position.set(-0.388, 0.44, 0);
    const rightCabWall = new THREE.Mesh(sideWallGeo, stainlessMat);
    rightCabWall.position.set(0.388, 0.44, 0);
    const backCabWall = new THREE.Mesh(backWallGeo, darkMetalMat);
    backCabWall.position.set(0, 0.44, -0.24);
    chassisTier.add(baseDeck, leftCabWall, rightCabWall, backCabWall);

    // Twin front cabinet doors (slightly recessed so propane tank peeks subtly in explode view)
    for (const side of [-1, 1] as const) {
      const doorGroup = new THREE.Group();
      doorGroup.name = side < 0 ? 'BbqCabinetDoorLeft' : 'BbqCabinetDoorRight';
      doorGroup.position.set(side * 0.19, 0.44, 0.242);
      const door = new THREE.Mesh(doorGeo, stainlessMat);
      const handle = new THREE.Mesh(doorHandleGeo, chromeMat);
      handle.position.set(-side * 0.13, 0.06, 0.032);
      const sTop = new THREE.Mesh(standoffGeo, chromeMat);
      sTop.position.set(-side * 0.13, 0.16, 0.018);
      const sBot = new THREE.Mesh(standoffGeo, chromeMat);
      sBot.position.set(-side * 0.13, -0.04, 0.018);
      doorGroup.add(door, handle, sTop, sBot);
      chassisTier.add(doorGroup);
    }

    // Interior 20 lb LP Propane Tank + brass valve + Bishop-frame fuel hose
    const tankGroup = new THREE.Group();
    tankGroup.name = 'BbqPropaneTank20lb';
    tankGroup.position.set(0.16, 0.122, -0.02);
    const tankFootGeo = new THREE.CylinderGeometry(0.115, 0.125, 0.035, 20);
    const tankBodyGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.28, 22);
    const tankDomeGeo = new THREE.SphereGeometry(0.145, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const tankCollarGeo = new THREE.CylinderGeometry(0.088, 0.095, 0.068, 18, 1, true);
    const valveGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.052, 12);
    const valveWheelGeo = new THREE.TorusGeometry(0.024, 0.005, 8, 16);
    valveWheelGeo.rotateX(Math.PI / 2);
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 0.44, 0.0),
      new THREE.Vector3(-0.08, 0.48, -0.06),
      new THREE.Vector3(-0.14, 0.58, -0.04),
      new THREE.Vector3(-0.16, 0.65, 0.14),
    ]);
    const hoseGeo = buildBishopTubeGeometry(hoseCurve, 18, 8, () => 0.0075);
    disposables.push(tankFootGeo, tankBodyGeo, tankDomeGeo, tankCollarGeo, valveGeo, valveWheelGeo, hoseGeo);

    const tFoot = new THREE.Mesh(tankFootGeo, propaneWhiteMat);
    tFoot.position.y = 0.018;
    const tBody = new THREE.Mesh(tankBodyGeo, propaneWhiteMat);
    tBody.position.y = 0.17;
    const tDome = new THREE.Mesh(tankDomeGeo, propaneWhiteMat);
    tDome.position.y = 0.31;
    const tCollar = new THREE.Mesh(tankCollarGeo, propaneWhiteMat);
    tCollar.position.y = 0.43;
    const tValve = new THREE.Mesh(valveGeo, brassMat);
    tValve.position.y = 0.44;
    const tWheel = new THREE.Mesh(valveWheelGeo, accentTrimMat);
    tWheel.position.y = 0.47;
    const tHose = new THREE.Mesh(hoseGeo, rubberMat);
    tankGroup.add(tFoot, tBody, tDome, tCollar, tValve, tWheel, tHose);
    chassisTier.add(tankGroup);

    // 3. Firebox tub + Front angled stainless control fascia with 4 burner knobs + Piezo igniter
    const tubWallSideGeo = new THREE.BoxGeometry(0.026, 0.16, 0.48);
    const tubWallBackGeo = new THREE.BoxGeometry(0.76, 0.16, 0.024);
    const tubFloorGeo = new THREE.BoxGeometry(0.76, 0.022, 0.46);
    const fasciaGeo = new THREE.BoxGeometry(0.8, 0.14, 0.082);
    const bezelGeo = new THREE.CylinderGeometry(0.028, 0.031, 0.012, 18);
    bezelGeo.rotateX(Math.PI / 2);
    const knobBodyGeo = new THREE.CylinderGeometry(0.021, 0.023, 0.026, 18);
    knobBodyGeo.rotateX(Math.PI / 2);
    const knobFinGeo = new THREE.BoxGeometry(0.008, 0.044, 0.018);
    const knobMarkerGeo = new THREE.BoxGeometry(0.004, 0.014, 0.004);
    const igniterGeo = new THREE.CylinderGeometry(0.013, 0.015, 0.018, 14);
    igniterGeo.rotateX(Math.PI / 2);
    disposables.push(
      tubWallSideGeo,
      tubWallBackGeo,
      tubFloorGeo,
      fasciaGeo,
      bezelGeo,
      knobBodyGeo,
      knobFinGeo,
      knobMarkerGeo,
      igniterGeo,
    );

    const tubLeft = new THREE.Mesh(tubWallSideGeo, castIronMat);
    tubLeft.position.set(-0.388, 0.83, 0);
    const tubRight = new THREE.Mesh(tubWallSideGeo, castIronMat);
    tubRight.position.set(0.388, 0.83, 0);
    const tubBack = new THREE.Mesh(tubWallBackGeo, castIronMat);
    tubBack.position.set(0, 0.83, -0.228);
    const tubFloor = new THREE.Mesh(tubFloorGeo, castIronMat);
    tubFloor.position.set(0, 0.755, 0);
    const fascia = new THREE.Mesh(fasciaGeo, stainlessMat);
    fascia.position.set(0, 0.815, 0.256);
    fascia.rotation.x = -0.18;
    chassisTier.add(tubLeft, tubRight, tubBack, tubFloor, fascia);

    // 4 main burner control knobs + red piezo igniter
    const knobXs = [-0.26, -0.09, 0.09, 0.26];
    knobXs.forEach((kx, idx) => {
      const bezel = new THREE.Mesh(bezelGeo, darkMetalMat);
      bezel.position.set(kx, 0.822, 0.298);
      bezel.rotation.x = -0.18;
      chassisTier.add(bezel);

      const knobPivot = new THREE.Group();
      knobPivot.name = `BbqBurnerKnob_${idx + 1}`;
      knobPivot.position.set(kx, 0.822, 0.304);
      knobPivot.rotation.x = -0.18;
      const kBody = new THREE.Mesh(knobBodyGeo, chromeMat);
      const kFin = new THREE.Mesh(knobFinGeo, chromeMat);
      kFin.position.z = 0.012;
      const kMark = new THREE.Mesh(knobMarkerGeo, accentTrimMat);
      kMark.position.set(0, 0.014, 0.022);
      knobPivot.add(kBody, kFin, kMark);
      tagInteractivePart(knobPivot, {
        partId: `bbq_burner_knob_${idx + 1}`,
        label: `Burner #${idx + 1} Heat Dial`,
        roleSummary: 'Metered propane manifold valve dial controlling burner flame height.',
        materialSpec: 'Die-cast chrome bezel with tactile elastomer grip fin',
        loadOrRatingSpec: '12,000 BTU/hr per main stainless burner',
        proceduralGeometryNote: 'Instanced multi-segment cylinder + beveled control fin',
        realWorldMechanismNote: 'Rotates 270° from Off to Low/Med/High Sear stops.',
        joint: {
          jointId: `bbq_burner_knob_${idx + 1}`,
          kind: 'twist',
          axis: [0, 0, 1],
          pivotLocal: [kx, 0.822, 0.304],
          minLimit: -2.5,
          maxLimit: 0,
          currentValue: -(0.6 + heatSetting * 0.62),
          dispatchActionId: 'bbq_cycle_heat',
          actionLabel: 'Cycle Burner Heat',
        },
      });
      chassisTier.add(knobPivot);
      burnerKnobPivots.push(knobPivot);
    });

    const igniterBtn = new THREE.Mesh(igniterGeo, accentTrimMat);
    igniterBtn.name = 'BbqPiezoIgniter';
    igniterBtn.position.set(-0.352, 0.822, 0.304);
    igniterBtn.rotation.x = -0.18;
    tagInteractivePart(igniterBtn, {
      partId: 'bbq_piezo_igniter',
      label: 'Piezo Spark Igniter',
      roleSummary: 'Spring-hammer piezoelectric spark generator for instant ignition.',
      materialSpec: 'High-temp red polymer cap + ceramic electrode',
      loadOrRatingSpec: '18 kV spark pulse · battery-free',
      proceduralGeometryNote: 'Beveled cylindrical plunger seated on angled control fascia',
      realWorldMechanismNote: 'Clicks to ignite or shut down all 4 stainless manifold burners.',
      joint: {
        jointId: 'bbq_piezo_igniter',
        kind: 'spring',
        axis: [0, 0, -1],
        pivotLocal: [-0.352, 0.822, 0.304],
        minLimit: 0,
        maxLimit: 0.008,
        currentValue: 0,
        dispatchActionId: 'bbq_toggle_ignite',
        actionLabel: 'Ignite / Extinguish',
      },
    });
    chassisTier.add(igniterBtn);

    // 4. Left Butcher-Block Prep Shelf + Hanging Utensil Hooks (Spatula, Tongs & Grill Brush)
    const leftShelfFrameGeo = new THREE.BoxGeometry(0.32, 0.036, 0.48);
    const leftWoodInlayGeo = new THREE.BoxGeometry(0.28, 0.018, 0.42);
    disposables.push(leftShelfFrameGeo, leftWoodInlayGeo);

    const leftShelf = new THREE.Mesh(leftShelfFrameGeo, stainlessMat);
    leftShelf.position.set(-0.558, 0.862, 0.01);
    const leftWood = new THREE.Mesh(leftWoodInlayGeo, woodShelfMat);
    leftWood.position.set(-0.558, 0.876, 0.01);
    chassisTier.add(leftShelf, leftWood);

    const gasToolSockets = buildHangingGrillUtensils({
      parent: chassisTier,
      origin: [-0.558, 0.86, 0.276],
      railYaw: 0,
      railLength: 0.29,
      spacing: 0.092,
      standoffDepth: 0.028,
      chromeMat,
      rubberMat,
      darkMetalMat,
      disposables,
    });

    // 5. Right Side-Burner Console with TRUE CW `shape.holes` recessed burner aperture
    const sideDeckGeo = buildSideBurnerDeckGeometry(0.32, 0.48, 0.095, 0.032);
    const sideBowlGeo = new THREE.CylinderGeometry(0.098, 0.082, 0.048, 22);
    const sideBurnerRingGeo = new THREE.CylinderGeometry(0.044, 0.048, 0.018, 18);
    const spiderBarGeo = new THREE.BoxGeometry(0.21, 0.008, 0.012);
    disposables.push(sideDeckGeo, sideBowlGeo, sideBurnerRingGeo, spiderBarGeo);

    const rightDeck = new THREE.Mesh(sideDeckGeo, stainlessMat);
    rightDeck.position.set(0.558, 0.846, 0.01);
    const sideBowl = new THREE.Mesh(sideBowlGeo, castIronMat);
    sideBowl.position.set(0.558, 0.84, 0.0);
    const sideRing = new THREE.Mesh(sideBurnerRingGeo, brassMat);
    sideRing.position.set(0.558, 0.858, 0.0);
    chassisTier.add(rightDeck, sideBowl, sideRing);
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(spiderBarGeo, castIronMat);
      finger.position.set(0.558, 0.884, 0.0);
      finger.rotation.y = (i * Math.PI) / 4;
      chassisTier.add(finger);
    }

    // 6. Heat Bed Tier: 4 Stainless Tube Burners + 5 Angled V-Shaped Flavorizer Heat Tents + Instanced Blue Flame Cones
    const burnerTubeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.41, 12);
    burnerTubeGeo.rotateX(Math.PI / 2);
    const tentGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.41, 3);
    tentGeo.rotateX(Math.PI / 2);
    disposables.push(burnerTubeGeo, tentGeo);

    for (let i = 0; i < 4; i++) {
      const bx = -0.255 + i * 0.17;
      const bTube = new THREE.Mesh(burnerTubeGeo, stainlessMat);
      bTube.position.set(bx, 0.785, 0);
      heatBedTier.add(bTube);
    }
    for (let i = 0; i < 5; i++) {
      const tx = -0.29 + i * 0.145;
      const tent = new THREE.Mesh(tentGeo, flavorizerMat);
      tent.position.set(tx, 0.835, 0);
      tent.scale.set(1.25, 0.85, 1);
      heatBedTier.add(tent);
    }

    // 32 instanced blue propane flame cones (along 4 burners + side burner)
    const flameGeo = new THREE.ConeGeometry(0.0085, 0.036, 7);
    flameGeo.translate(0, 0.018, 0);
    disposables.push(flameGeo);
    flameBaseTransforms = [];
    for (let b = 0; b < 4; b++) {
      const bx = -0.255 + b * 0.17;
      for (let j = 0; j < 6; j++) {
        const bz = -0.16 + j * 0.064;
        flameBaseTransforms.push({ x: bx, y: 0.798, z: bz, baseScale: 1.0, phase: b * 1.7 + j * 0.9 });
      }
    }
    for (let s = 0; s < 8; s++) {
      const ang = (s / 8) * Math.PI * 2;
      flameBaseTransforms.push({
        x: 0.558 + Math.cos(ang) * 0.046,
        y: 0.866,
        z: Math.sin(ang) * 0.046,
        baseScale: 0.72,
        phase: s * 0.8,
      });
    }
    flameMesh = new THREE.InstancedMesh(flameGeo, propaneFlameMat, flameBaseTransforms.length);
    flameMesh.name = 'BbqPropaneFlames';
    heatBedTier.add(flameMesh);

    // 7. Grate Tier: Instanced Cast-Iron Sear Grate Bars + Upper Chrome Warming Rack
    const barCount = 22;
    const grateBarGeo = new THREE.BoxGeometry(0.012, 0.011, 0.43);
    const grateCrossGeo = new THREE.BoxGeometry(0.73, 0.01, 0.014);
    const warmRackGeo = new THREE.BoxGeometry(0.7, 0.005, 0.12);
    disposables.push(grateBarGeo, grateCrossGeo, warmRackGeo);

    const grateInst = new THREE.InstancedMesh(grateBarGeo, castIronMat, barCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < barCount; i++) {
      const gx = -0.345 + (i / (barCount - 1)) * 0.69;
      dummy.position.set(gx, 0.884, 0.0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      grateInst.setMatrixAt(i, dummy.matrix);
    }
    grateInst.instanceMatrix.needsUpdate = true;
    const crossF = new THREE.Mesh(grateCrossGeo, castIronMat);
    crossF.position.set(0, 0.883, 0.21);
    const crossB = new THREE.Mesh(grateCrossGeo, castIronMat);
    crossB.position.set(0, 0.883, -0.21);
    const warmRack = new THREE.Mesh(warmRackGeo, chromeMat);
    warmRack.position.set(0, 0.99, -0.15);
    grateTier.add(grateInst, crossF, crossB, warmRack);

    // 8. Lid Tier: Curved Double-Wall Roll-Top Stainless Hood (`BbqLidPivot`) + Handle + Live Analog Thermometer
    lidPivot = new THREE.Group();
    lidPivot.name = 'BbqLidPivot';
    lidPivot.position.set(0, 0.905, -0.225);
    lidPivot.userData.kinematicJoint = {
      jointId: 'bbq_lid_hinge',
      kind: 'hinge',
      axis: [1, 0, 0],
      minLimit: lidOpenMaxRad,
      maxLimit: 0,
    };

    const hoodGeo = buildGasHoodShellGeometry(0.748, 0.46, 0.245);
    const capShape = new THREE.Shape();
    capShape.moveTo(0, 0);
    capShape.lineTo(0, 0.245 * 0.72);
    capShape.quadraticCurveTo(0.46 * 0.04, 0.245, 0.46 * 0.36, 0.245);
    capShape.quadraticCurveTo(0.46 * 0.88, 0.245 * 0.96, 0.46, 0.245 * 0.34);
    capShape.lineTo(0.46, 0);
    capShape.closePath();
    const endCapGeo = new THREE.ExtrudeGeometry(capShape, { depth: 0.018, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 });
    endCapGeo.translate(0, 0, -0.009);
    endCapGeo.rotateY(-Math.PI / 2);
    endCapGeo.computeVertexNormals();

    const lidHandleGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.64, 16);
    lidHandleGeo.rotateZ(Math.PI / 2);
    const lidStandoffGeo = new THREE.CylinderGeometry(0.009, 0.012, 0.072, 12);
    lidStandoffGeo.rotateX(Math.PI / 2);
    disposables.push(hoodGeo, endCapGeo, lidHandleGeo, lidStandoffGeo);

    const hoodMesh = new THREE.Mesh(hoodGeo, stainlessMat);
    const leftEndCap = new THREE.Mesh(endCapGeo, castIronMat);
    leftEndCap.position.x = -0.376;
    const rightEndCap = new THREE.Mesh(endCapGeo, castIronMat);
    rightEndCap.position.x = 0.376;

    const lidHandle = new THREE.Mesh(lidHandleGeo, chromeMat);
    lidHandle.position.set(0, 0.045, 0.525);
    const lStand = new THREE.Mesh(lidStandoffGeo, darkMetalMat);
    lStand.position.set(-0.27, 0.045, 0.488);
    const rStand = new THREE.Mesh(lidStandoffGeo, darkMetalMat);
    rStand.position.set(0.27, 0.045, 0.488);

    const thermo = buildAnalogThermometer(textures.thermometerDialTex, chromeMat, disposables);
    thermo.group.position.set(0, 0.195, 0.375);
    thermo.group.rotation.x = -0.58;
    thermometerNeedles.push(thermo.needlePivot);

    lidPivot.add(hoodMesh, leftEndCap, rightEndCap, lidHandle, lStand, rStand, thermo.group);
    tagInteractivePart(lidPivot, {
      partId: 'bbq_hood_lid',
      label: 'Double-Wall Stainless Hood',
      roleSummary: 'Insulated roll-top hood trapping convective & radiant grilling heat.',
      materialSpec: 'Double-walled 304 brushed stainless steel + cast-aluminum end caps',
      loadOrRatingSpec: 'Rated to 700°F continuous sear temp',
      proceduralGeometryNote: 'Positive-determinant curved profile extrusion with live bi-metal dial',
      realWorldMechanismNote: 'Rear counterbalanced hinge swings 76° clear of the warming rack.',
      joint: {
        jointId: 'bbq_lid_hinge',
        kind: 'hinge',
        axis: [1, 0, 0],
        pivotLocal: [0, 0.905, -0.225],
        minLimit: lidOpenMaxRad,
        maxLimit: 0,
        currentValue: animLid01 * lidOpenMaxRad,
        recipeParamKey: 'lidOpen01',
        dispatchActionId: 'bbq_toggle_lid',
        actionLabel: 'Open / Close Lid',
      },
    });
    lidTier.add(lidPivot);

    vrmAnchors = [
      { id: 'hand_grip_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Lid Handle Grip', gripPose: 'power_grip', position: [0.06, 0.95, 0.3], rotationEuler: [0, 0, 0] },
      { id: 'hand_grip_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Left Prep Shelf Grip', gripPose: 'open_palm', position: [-0.558, 0.89, 0.12], rotationEuler: [0, 0, 0] },
      { id: 'interact_point', role: 'interact_point', vrmBone: 'rightHand', label: 'Burner Control Dials', gripPose: 'pinch', position: [-0.09, 0.83, 0.33], rotationEuler: [0, 0, 0] },
      { id: 'bbq_spatula_socket', role: 'interact_point', vrmBone: 'rightHand', label: 'BBQ Spatula Socket (Lift & Turn)', gripPose: 'power_grip', position: gasToolSockets.spatula, rotationEuler: gasToolSockets.rotationEuler },
      { id: 'bbq_tongs_socket', role: 'interact_point', vrmBone: 'rightHand', label: 'BBQ Tongs Socket (Grip & Flip)', gripPose: 'pinch', position: gasToolSockets.tongs, rotationEuler: gasToolSockets.rotationEuler },
      { id: 'bbq_grill_brush_socket', role: 'interact_point', vrmBone: 'rightHand', label: 'Grill Brush Socket (Scrape Grates)', gripPose: 'power_grip', position: gasToolSockets.brush, rotationEuler: gasToolSockets.rotationEuler },
      { id: 'look_target', role: 'look_target', vrmBone: 'head', label: 'Searing Grate Zone', gripPose: 'sightline', position: [0, 0.92, 0.02], rotationEuler: [0, 0, 0] },
      { id: 'carry_center', role: 'carry_center', vrmBone: 'leftHand', label: 'Cart Frame Handle', gripPose: 'power_grip', position: [-0.72, 0.86, 0.01], rotationEuler: [0, 0, 0] },
    ];
  }

  // ============================================================================
  // ARCHETYPE 1: 22" PORCELAIN CHARCOAL KETTLE (charcoal_kettle)
  // ============================================================================
  else if (archetypeSpec.index === 1) {
    grateSurfaceY = 0.788;
    grateCenterX = 0;
    grateCenterZ = 0;
    grateScaleXZ = 0.76;
    smokeOrigin.set(0, 0.84, 0);
    smokeSpreadXZ = 0.18;
    lidOpenMaxRad = -1.16;

    const bowlR = 0.285;
    const rimY = 0.78;
    const wheelR = 0.095;

    // 1. Tripod brushed-aluminum legs + 2 backyard wheels grounded at y = 0 + wire triangle + ash pan
    const legGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.65, 12);
    const footCapGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.024, 12);
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.032, 22);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.036, 16);
    hubGeo.rotateZ(Math.PI / 2);
    const axleGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.48, 10);
    axleGeo.rotateZ(Math.PI / 2);
    const ashPanGeo = new THREE.CylinderGeometry(0.185, 0.145, 0.028, 24);
    disposables.push(legGeo, footCapGeo, wheelGeo, hubGeo, axleGeo, ashPanGeo);

    // Front center leg grounded at y = 0
    const frontLeg = new THREE.Mesh(legGeo, chromeMat);
    frontLeg.position.set(0, 0.33, 0.17);
    frontLeg.rotation.x = -0.14;
    const frontFoot = new THREE.Mesh(footCapGeo, rubberMat);
    frontFoot.position.set(0, 0.012, 0.214);
    chassisTier.add(frontLeg, frontFoot);

    // Rear 2 legs onto axle at y = wheelR
    for (const side of [-1, 1] as const) {
      const rLeg = new THREE.Mesh(legGeo, chromeMat);
      rLeg.position.set(side * 0.16, 0.37, -0.14);
      rLeg.rotation.z = -side * 0.12;
      rLeg.rotation.x = 0.12;
      const wMesh = new THREE.Mesh(wheelGeo, rubberMat);
      wMesh.position.set(side * 0.22, wheelR, -0.18);
      const hMesh = new THREE.Mesh(hubGeo, propaneWhiteMat);
      hMesh.position.set(side * 0.22, wheelR, -0.18);
      chassisTier.add(rLeg, wMesh, hMesh);
    }
    const axle = new THREE.Mesh(axleGeo, chromeMat);
    axle.position.set(0, wheelR, -0.18);
    const ashPan = new THREE.Mesh(ashPanGeo, stainlessMat);
    ashPan.position.set(0, 0.28, 0.0);
    chassisTier.add(axle, ashPan);

    // Lower wire storage triangle
    const triPts = [
      new THREE.Vector3(0, 0.21, 0.18),
      new THREE.Vector3(-0.18, 0.21, -0.14),
      new THREE.Vector3(0.18, 0.21, -0.14),
      new THREE.Vector3(0, 0.21, 0.18),
    ];
    for (let i = 0; i < 3; i++) {
      const a = triPts[i];
      const b = triPts[i + 1];
      const len = a.distanceTo(b);
      const barGeo = new THREE.CylinderGeometry(0.0045, 0.0045, len, 8);
      disposables.push(barGeo);
      const bar = new THREE.Mesh(barGeo, chromeMat);
      bar.position.copy(a).add(b).multiplyScalar(0.5);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      chassisTier.add(bar);
    }

    // 2. Iconic Porcelain-Enamel Kettle Lower Bowl + Rim + Side Carry Handles
    const bowlGeo = new THREE.SphereGeometry(bowlR, 32, 18, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
    const rimGeo = new THREE.TorusGeometry(bowlR, 0.009, 10, 36);
    rimGeo.rotateX(Math.PI / 2);
    const sideHandleGeo = new THREE.BoxGeometry(0.024, 0.018, 0.11);
    disposables.push(bowlGeo, rimGeo, sideHandleGeo);

    const bowl = new THREE.Mesh(bowlGeo, porcelainMat);
    bowl.position.set(0, rimY, 0);
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    rim.position.set(0, rimY, 0);
    const lHandle = new THREE.Mesh(sideHandleGeo, rubberMat);
    lHandle.position.set(-bowlR - 0.022, rimY - 0.03, 0);
    const rHandle = new THREE.Mesh(sideHandleGeo, rubberMat);
    rHandle.position.set(bowlR + 0.022, rimY - 0.03, 0);
    chassisTier.add(bowl, rim, lHandle, rHandle);

    // Side-mounted tool hook bar on left kettle handle (Spatula, Tongs & Grill Brush)
    const kettleToolSockets = buildHangingGrillUtensils({
      parent: chassisTier,
      origin: [-bowlR - 0.056, rimY - 0.035, 0.0],
      railYaw: -Math.PI / 2,
      railLength: 0.24,
      spacing: 0.082,
      standoffDepth: 0.034,
      chromeMat,
      rubberMat,
      darkMetalMat,
      disposables,
    });

    // 3. Heat Bed Tier: Glowing Lump Charcoal Pyramid + Ember Disc + Flickering Orange Fire Tongues
    const emberDiscGeo = new THREE.CylinderGeometry(0.215, 0.185, 0.025, 24);
    const coalChunkGeo = new THREE.DodecahedronGeometry(0.024, 0);
    const flameGeo = new THREE.ConeGeometry(0.015, 0.068, 7);
    flameGeo.translate(0, 0.034, 0);
    disposables.push(emberDiscGeo, coalChunkGeo, flameGeo);

    const emberDisc = new THREE.Mesh(emberDiscGeo, emberBedMat);
    emberDisc.position.set(0, rimY - 0.145, 0);
    heatBedTier.add(emberDisc);

    const coalCount = 54;
    const coalInst = new THREE.InstancedMesh(coalChunkGeo, charcoalChunkMat, coalCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < coalCount; i++) {
      const ang = hash01(i * 5, seed + 13) * Math.PI * 2;
      const rad = Math.sqrt(hash01(i * 5 + 1, seed + 13)) * 0.185;
      const moundY = (1 - rad / 0.21) * 0.048;
      dummy.position.set(Math.cos(ang) * rad, rimY - 0.122 + moundY, Math.sin(ang) * rad);
      dummy.rotation.set(
        hash01(i * 5 + 2, seed + 13) * Math.PI,
        hash01(i * 5 + 3, seed + 13) * Math.PI,
        hash01(i * 5 + 4, seed + 13) * Math.PI,
      );
      const sx = 0.72 + hash01(i * 7, seed + 23) * 0.85;
      const sy = 0.55 + hash01(i * 7 + 1, seed + 23) * 0.65;
      const sz = 0.72 + hash01(i * 7 + 2, seed + 23) * 0.85;
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      coalInst.setMatrixAt(i, dummy.matrix);
    }
    coalInst.instanceMatrix.needsUpdate = true;
    tagInteractivePart(coalInst, {
      partId: 'bbq_charcoal_bed',
      label: 'Hardwood Lump Charcoal Bed',
      roleSummary: 'Glowing oak & hickory lump charcoal pyramid delivering radiant infrared sear.',
      materialSpec: 'Carbonized natural hardwood lump charcoal (29 MJ/kg)',
      loadOrRatingSpec: '32,000 BTU/hr · up to 540°F grate radiant heat',
      proceduralGeometryNote: '54 deterministically hashed InstancedMesh dodecahedra over emissive ember bed',
      realWorldMechanismNote: 'Airflow from lower ash sweeper and top daisy-wheel throttles combustion.',
      joint: {
        jointId: 'bbq_charcoal_bed',
        kind: 'static',
        axis: [0, 1, 0],
        pivotLocal: [0, rimY - 0.12, 0],
        minLimit: 0,
        maxLimit: 1,
        currentValue: heatSetting / 3,
        dispatchActionId: 'bbq_cycle_heat',
        actionLabel: 'Stoke / Dial Coals',
      },
    });
    heatBedTier.add(coalInst);

    flameBaseTransforms = [];
    for (let f = 0; f < 14; f++) {
      const ang = hash01(f * 3, seed + 41) * Math.PI * 2;
      const rad = hash01(f * 3 + 1, seed + 41) * 0.13;
      flameBaseTransforms.push({
        x: Math.cos(ang) * rad,
        y: rimY - 0.088,
        z: Math.sin(ang) * rad,
        baseScale: 0.75 + hash01(f * 3 + 2, seed + 41) * 0.55,
        phase: f * 1.13,
      });
    }
    flameMesh = new THREE.InstancedMesh(flameGeo, fireFlameMat, flameBaseTransforms.length);
    flameMesh.name = 'BbqCharcoalFlames';
    heatBedTier.add(flameMesh);

    // 4. Grate Tier: Circular Chrome Grate Ring + 17 Chord-Clipped Grate Rods
    const grateR = bowlR - 0.015;
    const grateRingGeo = new THREE.TorusGeometry(grateR, 0.0055, 8, 36);
    grateRingGeo.rotateX(Math.PI / 2);
    const unitRodGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 1.0, 8);
    unitRodGeo.rotateX(Math.PI / 2);
    disposables.push(grateRingGeo, unitRodGeo);

    const grateRing = new THREE.Mesh(grateRingGeo, chromeMat);
    grateRing.position.set(0, grateSurfaceY - 0.006, 0);
    const rodCount = 17;
    const rodsInst = new THREE.InstancedMesh(unitRodGeo, chromeMat, rodCount);
    for (let i = 0; i < rodCount; i++) {
      const rx = -grateR * 0.88 + (i / (rodCount - 1)) * (grateR * 1.76);
      const chord = 2 * Math.sqrt(Math.max(0.001, grateR * grateR - rx * rx));
      dummy.position.set(rx, grateSurfaceY - 0.006, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, chord);
      dummy.updateMatrix();
      rodsInst.setMatrixAt(i, dummy.matrix);
    }
    rodsInst.instanceMatrix.needsUpdate = true;
    grateTier.add(grateRing, rodsInst);

    // 5. Lid Tier: Glossy Domed Kettle Lid (`BbqLidPivot`) + Rear Chrome Hinge + CW `shape.holes` Daisy-Wheel Damper
    const hingePinGeo = new THREE.BoxGeometry(0.056, 0.036, 0.022);
    disposables.push(hingePinGeo);
    const rearHingeMount = new THREE.Mesh(hingePinGeo, chromeMat);
    rearHingeMount.position.set(0, rimY, -bowlR - 0.004);
    chassisTier.add(rearHingeMount);

    lidPivot = new THREE.Group();
    lidPivot.name = 'BbqLidPivot';
    lidPivot.position.set(0, rimY + 0.003, -bowlR + 0.004);
    lidPivot.userData.kinematicJoint = {
      jointId: 'bbq_lid_hinge',
      kind: 'hinge',
      axis: [1, 0, 0],
      minLimit: lidOpenMaxRad,
      maxLimit: 0,
    };

    const domeGeo = new THREE.SphereGeometry(bowlR + 0.003, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const domeRimGeo = new THREE.TorusGeometry(bowlR + 0.003, 0.007, 8, 36);
    domeRimGeo.rotateX(Math.PI / 2);
    const lidHandleGeo = new THREE.TorusGeometry(0.068, 0.011, 10, 20, Math.PI);
    const daisyGeo = buildDaisyWheelGeometry(0.048, 0.004, 4);
    const damperTabGeo = new THREE.BoxGeometry(0.032, 0.014, 0.006);
    disposables.push(domeGeo, domeRimGeo, lidHandleGeo, daisyGeo, damperTabGeo);

    const dome = new THREE.Mesh(domeGeo, porcelainMat);
    dome.position.set(0, 0, bowlR - 0.004);
    dome.scale.set(1, 0.72, 1);
    const domeRim = new THREE.Mesh(domeRimGeo, chromeMat);
    domeRim.position.set(0, 0, bowlR - 0.004);
    const lidHingeLeaf = new THREE.Mesh(hingePinGeo, chromeMat);
    lidHingeLeaf.position.set(0, 0.012, -0.006);

    const topHandle = new THREE.Mesh(lidHandleGeo, rubberMat);
    topHandle.position.set(0, 0.198, bowlR - 0.004);

    // Rotating Daisy-Wheel Aluminum Damper (CW shape.holes)
    const daisyGroup = new THREE.Group();
    daisyGroup.name = 'BbqDamperPivot';
    daisyGroup.position.set(0.095, 0.188, bowlR - 0.035);
    daisyGroup.rotation.z = -0.34;
    daisyGroup.userData.kinematicJoint = {
      jointId: 'bbq_daisy_damper',
      kind: 'hinge',
      axis: [0, 1, 0],
      minLimit: 0,
      maxLimit: Math.PI * 0.25,
    };
    const daisyMesh = new THREE.Mesh(daisyGeo, chromeMat);
    const damperTab = new THREE.Mesh(damperTabGeo, accentTrimMat);
    damperTab.position.set(0.048, 0.008, 0);
    daisyGroup.add(daisyMesh, damperTab);
    tagInteractivePart(daisyGroup, {
      partId: 'bbq_daisy_damper',
      label: 'Daisy-Wheel Airflow Damper',
      roleSummary: 'Top exhaust draft regulator controlling charcoal burn temperature & smoke draw.',
      materialSpec: 'Rust-resistant stamped aluminum with cool-touch polymer tab',
      loadOrRatingSpec: '0–100% variable exhaust draft aperture',
      proceduralGeometryNote: 'True CW shape.holes 4-petal ExtrudeGeometry rotated on vertical pivot',
      realWorldMechanismNote: 'Opening widens oxygen draft for searing; choking holds 250°F low-and-slow.',
      joint: {
        jointId: 'bbq_daisy_damper',
        kind: 'twist',
        axis: [0, 1, 0],
        pivotLocal: [0.095, 0.188, bowlR - 0.035],
        minLimit: 0,
        maxLimit: Math.PI * 0.25,
        currentValue: animDamper01 * Math.PI * 0.25,
        recipeParamKey: 'damperOpen01',
        dispatchActionId: 'bbq_cycle_damper',
        actionLabel: 'Adjust Damper',
      },
    });
    damperPivot = daisyGroup;

    const thermo = buildAnalogThermometer(textures.thermometerDialTex, chromeMat, disposables);
    thermo.group.position.set(0, 0.155, bowlR + 0.185);
    thermo.group.rotation.x = -0.68;
    thermometerNeedles.push(thermo.needlePivot);

    lidPivot.add(dome, domeRim, lidHingeLeaf, topHandle, daisyGroup, thermo.group);
    tagInteractivePart(dome, {
      partId: 'bbq_kettle_lid',
      label: 'Porcelain Kettle Dome Lid',
      roleSummary: 'Hemispherical porcelain-enameled dome reflecting radiant heat across the grate.',
      materialSpec: 'Vitreous porcelain enamel fused at 1,500°F onto heavy-gauge steel',
      loadOrRatingSpec: '22-inch diameter · weatherproof & rust-resistant',
      proceduralGeometryNote: 'Clearcoat-1.0 hemisphere with rear hinge pivot & live lid gauge',
      realWorldMechanismNote: 'Swings back on rear hinge to expose circular 363 sq in cooking grate.',
      joint: {
        jointId: 'bbq_lid_hinge',
        kind: 'hinge',
        axis: [1, 0, 0],
        pivotLocal: [0, rimY + 0.005, -bowlR],
        minLimit: lidOpenMaxRad,
        maxLimit: 0,
        currentValue: animLid01 * lidOpenMaxRad,
        recipeParamKey: 'lidOpen01',
        dispatchActionId: 'bbq_toggle_lid',
        actionLabel: 'Open / Close Lid',
      },
    });
    lidTier.add(lidPivot);

    vrmAnchors = [
      { id: 'hand_grip_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Kettle Lid Handle', gripPose: 'power_grip', position: [0.02, 1.0, 0.0], rotationEuler: [0, 0, 0] },
      { id: 'hand_grip_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Kettle Side Grip', gripPose: 'power_grip', position: [-0.31, 0.76, 0.0], rotationEuler: [0, 0, 0] },
      { id: 'interact_point', role: 'interact_point', vrmBone: 'rightHand', label: 'Daisy-Wheel Vent', gripPose: 'pinch', position: [0.1, 0.99, -0.04], rotationEuler: [0, 0, 0] },
      { id: 'bbq_spatula_socket', role: 'interact_point', vrmBone: 'rightHand', label: 'BBQ Spatula Socket (Lift & Turn)', gripPose: 'power_grip', position: kettleToolSockets.spatula, rotationEuler: kettleToolSockets.rotationEuler },
      { id: 'bbq_tongs_socket', role: 'interact_point', vrmBone: 'rightHand', label: 'BBQ Tongs Socket (Grip & Flip)', gripPose: 'pinch', position: kettleToolSockets.tongs, rotationEuler: kettleToolSockets.rotationEuler },
      { id: 'bbq_grill_brush_socket', role: 'interact_point', vrmBone: 'rightHand', label: 'Grill Brush Socket (Scrape Grates)', gripPose: 'power_grip', position: kettleToolSockets.brush, rotationEuler: kettleToolSockets.rotationEuler },
      { id: 'look_target', role: 'look_target', vrmBone: 'head', label: 'Charcoal Grate Center', gripPose: 'sightline', position: [0, 0.81, 0], rotationEuler: [0, 0, 0] },
      { id: 'carry_center', role: 'carry_center', vrmBone: 'rightHand', label: 'Tilt-Roll Handle', gripPose: 'power_grip', position: [0.31, 0.76, 0.0], rotationEuler: [0, 0, 0] },
    ];
  }

  // ============================================================================
  // ARCHETYPE 2: TEXAS OFFSET BARREL SMOKER (offset_smoker)
  // ============================================================================
  else {
    grateSurfaceY = 0.848;
    grateCenterX = -0.1;
    grateCenterZ = 0.0;
    grateScaleXZ = 0.96;
    smokeOrigin.set(-0.52, 1.4, 0);
    smokeSpreadXZ = 0.06;
    lidOpenMaxRad = -1.24;

    const barrelR = 0.245;
    const barrelLen = 0.82;
    const barrelX = -0.1;
    const barrelY = 0.84;
    const wagonR = 0.165;

    // 1. Heavy Pipe Legs + Spoked Wagon Wheels (left) + Rubber Feet (right) + Lower Firewood Rack
    const legGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.68, 12);
    const shortLegGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.56, 12);
    const axleGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.52, 12);
    axleGeo.rotateX(Math.PI / 2);
    const rackGeo = new THREE.BoxGeometry(0.86, 0.016, 0.36);
    const logGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.28, 9);
    logGeo.rotateX(Math.PI / 2);
    disposables.push(legGeo, shortLegGeo, axleGeo, rackGeo, logGeo);

    // Left wheel-mounted legs + 2 wrought-iron wagon wheels strictly grounded at y = 0
    for (const zSide of [-1, 1] as const) {
      const lLeg = new THREE.Mesh(shortLegGeo, smokerSteelMat);
      lLeg.position.set(-0.42, wagonR + 0.28, zSide * 0.19);
      const wheel = buildWagonWheel(wagonR, castIronMat, disposables);
      wheel.position.set(-0.42, wagonR, zSide * 0.23);
      chassisTier.add(lLeg, wheel);

      // Right legs grounded at y = 0
      const rLeg = new THREE.Mesh(legGeo, smokerSteelMat);
      rLeg.position.set(0.36, 0.34, zSide * 0.19);
      const rFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.02, 12), rubberMat);
      rFoot.position.set(0.36, 0.01, zSide * 0.19);
      disposables.push(rFoot.geometry);
      chassisTier.add(rLeg, rFoot);
    }
    const wAxle = new THREE.Mesh(axleGeo, darkMetalMat);
    wAxle.position.set(-0.42, wagonR, 0);
    const woodRack = new THREE.Mesh(rackGeo, castIronMat);
    woodRack.position.set(-0.03, 0.26, 0);
    chassisTier.add(wAxle, woodRack);

    // 6 split post-oak logs neatly stacked on the lower rack
    for (let i = 0; i < 6; i++) {
      const row = i < 4 ? 0 : 1;
      const col = i < 4 ? i : i - 4 + 1;
      const log = new THREE.Mesh(logGeo, woodShelfMat);
      log.position.set(-0.24 + col * 0.11, 0.298 + row * 0.056, (hash01(i, seed + 5) - 0.5) * 0.03);
      log.rotation.z = (hash01(i + 10, seed + 5) - 0.5) * 0.08;
      chassisTier.add(log);
    }

    // 2. Main Horizontal Rolled-Steel Cook Barrel (exact complementary arc matching door seam at theta=0.56*PI)
    const doorThetaStart = 0.06;
    const doorThetaLen = Math.PI * 0.5;
    const hingeTheta = doorThetaStart + doorThetaLen; // 0.56 * PI (top-rear seam)
    const lowerBarrelGeo = new THREE.CylinderGeometry(
      barrelR,
      barrelR,
      barrelLen,
      28,
      1,
      true,
      hingeTheta,
      Math.PI * 2 - doorThetaLen,
    );
    lowerBarrelGeo.rotateZ(Math.PI / 2);
    // Double-sided so interior barrel wall renders cleanly when smoker door opens
    const barrelInteriorMat = smokerSteelMat.clone();
    barrelInteriorMat.side = THREE.DoubleSide;
    const endDiscGeo = new THREE.CylinderGeometry(barrelR, barrelR, 0.018, 28);
    endDiscGeo.rotateZ(Math.PI / 2);
    const frontShelfGeo = new THREE.BoxGeometry(0.74, 0.026, 0.2);
    const bracketGeo = new THREE.BoxGeometry(0.018, 0.09, 0.18);
    disposables.push(lowerBarrelGeo, barrelInteriorMat, endDiscGeo, frontShelfGeo, bracketGeo);

    const lowerBarrel = new THREE.Mesh(lowerBarrelGeo, barrelInteriorMat);
    lowerBarrel.position.set(barrelX, barrelY, 0);
    const leftEnd = new THREE.Mesh(endDiscGeo, smokerSteelMat);
    leftEnd.position.set(barrelX - barrelLen * 0.5, barrelY, 0);
    const rightEnd = new THREE.Mesh(endDiscGeo, smokerSteelMat);
    rightEnd.position.set(barrelX + barrelLen * 0.5, barrelY, 0);

    const frontShelf = new THREE.Mesh(frontShelfGeo, woodShelfMat);
    frontShelf.position.set(barrelX, barrelY - 0.09, barrelR + 0.125);
    for (const bx of [-0.36, 0.16]) {
      const brk = new THREE.Mesh(bracketGeo, darkMetalMat);
      brk.position.set(bx, barrelY - 0.135, barrelR + 0.08);
      chassisTier.add(brk);
    }
    chassisTier.add(lowerBarrel, leftEnd, rightEnd, frontShelf);

    // Front butcher-block shelf utensil rail (Spatula, Tongs & Grill Brush)
    const smokerToolSockets = buildHangingGrillUtensils({
      parent: chassisTier,
      origin: [barrelX, barrelY - 0.098, barrelR + 0.248],
      railYaw: 0,
      railLength: 0.42,
      spacing: 0.135,
      standoffDepth: 0.028,
      chromeMat,
      rubberMat,
      darkMetalMat,
      disposables,
    });

    // 3. Tall Left Exhaust Smokestack + Hinged Baffle Cap
    const stackR = 0.044;
    const stackH = 0.54;
    const stackGeo = new THREE.CylinderGeometry(stackR, stackR, stackH, 18);
    const stackElbowGeo = new THREE.CylinderGeometry(stackR, stackR, 0.14, 16);
    stackElbowGeo.rotateZ(Math.PI / 2);
    const capGeo = new THREE.CylinderGeometry(stackR + 0.008, stackR + 0.008, 0.01, 18);
    disposables.push(stackGeo, stackElbowGeo, capGeo);

    const stackElbow = new THREE.Mesh(stackElbowGeo, smokerSteelMat);
    stackElbow.position.set(barrelX - barrelLen * 0.5 - 0.05, barrelY + 0.06, 0);
    const stackPipe = new THREE.Mesh(stackGeo, smokerSteelMat);
    stackPipe.position.set(barrelX - barrelLen * 0.5 - 0.095, barrelY + 0.06 + stackH * 0.5, 0);
    chassisTier.add(stackElbow, stackPipe);

    const baffleGroup = new THREE.Group();
    baffleGroup.name = 'BbqStackBaffle';
    baffleGroup.position.set(barrelX - barrelLen * 0.5 - 0.095 - stackR, barrelY + 0.06 + stackH + 0.006, 0);
    const capDisc = new THREE.Mesh(capGeo, castIronMat);
    capDisc.position.x = stackR;
    baffleGroup.add(capDisc);
    chassisTier.add(baffleGroup);
    stackBafflePivot = baffleGroup;

    // 4. Bolted Right-Side Offset Firebox + Daisy-Wheel Airflow Intake + Glowing Wood Split Fire
    const fbR = 0.172;
    const fbLen = 0.4;
    const fbX = barrelX + barrelLen * 0.5 + fbLen * 0.5 - 0.02;
    const fbY = barrelY - 0.11;
    const fbGeo = new THREE.CylinderGeometry(fbR, fbR, fbLen, 24);
    fbGeo.rotateZ(Math.PI / 2);
    const fbWarmPlateGeo = new THREE.BoxGeometry(0.28, 0.014, 0.22);
    const fbDaisyGeo = buildDaisyWheelGeometry(0.062, 0.006, 4);
    fbDaisyGeo.rotateZ(-Math.PI / 2);
    disposables.push(fbGeo, fbWarmPlateGeo, fbDaisyGeo);

    const firebox = new THREE.Mesh(fbGeo, smokerSteelMat);
    firebox.position.set(fbX, fbY, 0);
    const fbWarmPlate = new THREE.Mesh(fbWarmPlateGeo, castIronMat);
    fbWarmPlate.position.set(fbX + 0.02, fbY + fbR + 0.005, 0);
    chassisTier.add(firebox, fbWarmPlate);

    const fbDamperGroup = new THREE.Group();
    fbDamperGroup.name = 'BbqDamperPivot';
    fbDamperGroup.position.set(fbX + fbLen * 0.5 + 0.008, fbY - 0.02, 0);
    fbDamperGroup.userData.kinematicJoint = {
      jointId: 'bbq_firebox_damper',
      kind: 'hinge',
      axis: [1, 0, 0],
      minLimit: 0,
      maxLimit: Math.PI * 0.25,
    };
    const fbDaisy = new THREE.Mesh(fbDaisyGeo, chromeMat);
    fbDamperGroup.add(fbDaisy);
    tagInteractivePart(fbDamperGroup, {
      partId: 'bbq_firebox_damper',
      label: 'Offset Firebox Intake Damper',
      roleSummary: 'Side-mounted intake daisy-wheel feeding oxygen to post-oak & hickory logs.',
      materialSpec: 'Stamped steel butterfly plate on welded offset firebox',
      loadOrRatingSpec: '42,000 BTU/hr indirect smoke-convection draw',
      proceduralGeometryNote: 'True CW shape.holes 4-petal damper aligned to side firebox drum',
      realWorldMechanismNote: 'Pairs with the left exhaust stack baffle to dial steady 225–275°F blue smoke.',
      joint: {
        jointId: 'bbq_firebox_damper',
        kind: 'twist',
        axis: [1, 0, 0],
        pivotLocal: [fbX + fbLen * 0.5 + 0.008, fbY - 0.02, 0],
        minLimit: 0,
        maxLimit: Math.PI * 0.25,
        currentValue: animDamper01 * Math.PI * 0.25,
        recipeParamKey: 'damperOpen01',
        dispatchActionId: 'bbq_cycle_damper',
        actionLabel: 'Tune Intake Damper',
      },
    });
    chassisTier.add(fbDamperGroup);
    damperPivot = fbDamperGroup;

    // Heat Bed Tier: Glowing Oak Ember Bed inside Barrel Heat Deflector & Firebox Throat
    const emberTrayGeo = new THREE.BoxGeometry(0.72, 0.022, 0.34);
    const coalChunkGeo = new THREE.DodecahedronGeometry(0.022, 0);
    const flameGeo = new THREE.ConeGeometry(0.016, 0.072, 7);
    flameGeo.translate(0, 0.036, 0);
    disposables.push(emberTrayGeo, coalChunkGeo, flameGeo);

    const emberTray = new THREE.Mesh(emberTrayGeo, emberBedMat);
    emberTray.position.set(barrelX + 0.02, barrelY - 0.13, 0);
    heatBedTier.add(emberTray);

    const coalCount = 32;
    const coalInst = new THREE.InstancedMesh(coalChunkGeo, charcoalChunkMat, coalCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < coalCount; i++) {
      // Concentrated toward the right firebox heat-throat side for authentic offset gradient!
      const cx = barrelX + 0.04 + hash01(i * 4, seed + 61) * 0.32;
      const cz = (hash01(i * 4 + 1, seed + 61) - 0.5) * 0.26;
      dummy.position.set(cx, barrelY - 0.108, cz);
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      dummy.scale.set(1.1, 0.65, 1.0);
      dummy.updateMatrix();
      coalInst.setMatrixAt(i, dummy.matrix);
    }
    coalInst.instanceMatrix.needsUpdate = true;
    heatBedTier.add(coalInst);

    flameBaseTransforms = [];
    for (let f = 0; f < 10; f++) {
      flameBaseTransforms.push({
        x: barrelX + 0.14 + hash01(f * 3, seed + 79) * 0.22,
        y: barrelY - 0.095,
        z: (hash01(f * 3 + 1, seed + 79) - 0.5) * 0.18,
        baseScale: 0.7 + hash01(f * 3 + 2, seed + 79) * 0.55,
        phase: f * 1.3,
      });
    }
    flameMesh = new THREE.InstancedMesh(flameGeo, fireFlameMat, flameBaseTransforms.length);
    flameMesh.name = 'BbqSmokerFlames';
    heatBedTier.add(flameMesh);

    // 5. Grate Tier: Expanded-Steel Barrel Smoking Grates
    const grateBarGeo = new THREE.BoxGeometry(0.011, 0.009, 0.42);
    const barCount = 24;
    disposables.push(grateBarGeo);
    const grateInst = new THREE.InstancedMesh(grateBarGeo, castIronMat, barCount);
    for (let i = 0; i < barCount; i++) {
      const gx = barrelX - 0.36 + (i / (barCount - 1)) * 0.72;
      dummy.position.set(gx, grateSurfaceY - 0.006, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      grateInst.setMatrixAt(i, dummy.matrix);
    }
    grateInst.instanceMatrix.needsUpdate = true;
    grateTier.add(grateInst);

    // 6. Lid Tier: Curved Barrel Smoker Door (`BbqLidPivot`) + Welded Steel Hinge Straps + Spring Handle + Dual Thermometers
    lidPivot = new THREE.Group();
    lidPivot.name = 'BbqLidPivot';
    // Exact cylindrical seam coordinates after rotateZ(PI/2): y = R * sin(theta), z = R * cos(theta)
    const hingeY = barrelY + barrelR * Math.sin(hingeTheta);
    const hingeZ = barrelR * Math.cos(hingeTheta);
    lidPivot.position.set(barrelX, hingeY, hingeZ);
    lidPivot.userData.kinematicJoint = {
      jointId: 'bbq_lid_hinge',
      kind: 'hinge',
      axis: [1, 0, 0],
      minLimit: lidOpenMaxRad,
      maxLimit: 0,
    };

    const doorArcGeo = new THREE.CylinderGeometry(
      barrelR + 0.005,
      barrelR + 0.005,
      barrelLen - 0.04,
      24,
      1,
      true,
      doorThetaStart,
      doorThetaLen,
    );
    doorArcGeo.rotateZ(Math.PI / 2);
    // Offset relative to hinge so cylinder axis remains strictly centered on barrel center!
    doorArcGeo.translate(0, barrelY - hingeY, -hingeZ);
    const hingeBarrelGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.056, 10);
    hingeBarrelGeo.rotateZ(Math.PI / 2);
    const springHandleGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.22, 16);
    springHandleGeo.rotateZ(Math.PI / 2);
    const handleArmGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.075, 10);
    handleArmGeo.rotateX(Math.PI / 2);
    disposables.push(doorArcGeo, hingeBarrelGeo, springHandleGeo, handleArmGeo);

    const doorArc = new THREE.Mesh(doorArcGeo, barrelInteriorMat);
    for (const hx of [-0.26, 0.26]) {
      const hKnuckle = new THREE.Mesh(hingeBarrelGeo, chromeMat);
      hKnuckle.position.set(hx, 0, 0);
      lidPivot.add(hKnuckle);
    }
    const springHandle = new THREE.Mesh(springHandleGeo, chromeMat);
    springHandle.position.set(0, barrelY - hingeY + 0.04, -hingeZ + barrelR + 0.068);
    const armL = new THREE.Mesh(handleArmGeo, darkMetalMat);
    armL.position.set(-0.085, barrelY - hingeY + 0.04, -hingeZ + barrelR + 0.032);
    const armR = new THREE.Mesh(handleArmGeo, darkMetalMat);
    armR.position.set(0.085, barrelY - hingeY + 0.04, -hingeZ + barrelR + 0.032);

    // Dual Pit Thermometers (Cool-Zone Left + Hot-Zone Right)
    for (const tx of [-0.19, 0.19]) {
      const thermo = buildAnalogThermometer(textures.thermometerDialTex, chromeMat, disposables);
      thermo.group.position.set(tx, barrelY - hingeY + 0.155, -hingeZ + barrelR * 0.81);
      thermo.group.rotation.x = -0.68;
      thermometerNeedles.push(thermo.needlePivot);
      lidPivot.add(thermo.group);
    }

    lidPivot.add(doorArc, springHandle, armL, armR);
    tagInteractivePart(lidPivot, {
      partId: 'bbq_smoker_door',
      label: 'Heavy Rolled-Steel Smoker Door',
      roleSummary: 'Curved barrel cook-chamber door with stay-cool chrome spring handle & dual pit gauges.',
      materialSpec: '3 mm rolled carbon steel finished in high-temp matte black',
      loadOrRatingSpec: '740 sq in smoking chamber · dual zone monitoring',
      proceduralGeometryNote: 'Curved cylindrical shell segment pivoted coaxially around rear weld hinge',
      realWorldMechanismNote: 'Seals indirect oak smoke across the meat before exhausting up the left stack.',
      joint: {
        jointId: 'bbq_lid_hinge',
        kind: 'hinge',
        axis: [1, 0, 0],
        pivotLocal: [barrelX, hingeY, hingeZ],
        minLimit: lidOpenMaxRad,
        maxLimit: 0,
        currentValue: animLid01 * lidOpenMaxRad,
        recipeParamKey: 'lidOpen01',
        dispatchActionId: 'bbq_toggle_lid',
        actionLabel: 'Open / Close Door',
      },
    });
    lidTier.add(lidPivot);

    vrmAnchors = [
      { id: 'hand_grip_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Spring Lid Handle', gripPose: 'power_grip', position: [-0.08, 0.88, 0.32], rotationEuler: [0, 0, 0] },
      { id: 'hand_grip_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Butcher-Block Shelf', gripPose: 'open_palm', position: [-0.34, 0.77, 0.37], rotationEuler: [0, 0, 0] },
      { id: 'interact_point', role: 'interact_point', vrmBone: 'rightHand', label: 'Firebox Intake Damper', gripPose: 'pinch', position: [0.7, 0.71, 0.0], rotationEuler: [0, 0, 0] },
      { id: 'bbq_spatula_socket', role: 'interact_point', vrmBone: 'rightHand', label: 'BBQ Spatula Socket (Lift & Turn)', gripPose: 'power_grip', position: smokerToolSockets.spatula, rotationEuler: smokerToolSockets.rotationEuler },
      { id: 'bbq_tongs_socket', role: 'interact_point', vrmBone: 'rightHand', label: 'BBQ Tongs Socket (Grip & Flip)', gripPose: 'pinch', position: smokerToolSockets.tongs, rotationEuler: smokerToolSockets.rotationEuler },
      { id: 'bbq_grill_brush_socket', role: 'interact_point', vrmBone: 'rightHand', label: 'Grill Brush Socket (Scrape Grates)', gripPose: 'power_grip', position: smokerToolSockets.brush, rotationEuler: smokerToolSockets.rotationEuler },
      { id: 'look_target', role: 'look_target', vrmBone: 'head', label: 'Smoker Grate Chamber', gripPose: 'sightline', position: [-0.1, 0.87, 0.0], rotationEuler: [0, 0, 0] },
      { id: 'carry_center', role: 'carry_center', vrmBone: 'rightHand', label: 'Firebox Pull Handle', gripPose: 'power_grip', position: [0.68, 0.88, 0.0], rotationEuler: [0, 0, 0] },
    ];
  }

  // ============================================================================
  // SHARED AAA SIZZLING FOOD LOADOUT (`FOOD_SOCKET_GRILL_ZONE_1..4`)
  // ============================================================================
  const foodItemsGroup = new THREE.Group();
  foodItemsGroup.name = 'BbqFoodLoadoutGroup';
  foodItemsGroup.position.set(grateCenterX, grateSurfaceY, grateCenterZ);
  foodTier.add(foodItemsGroup);

  const flippableFoodPivots: THREE.Group[] = [];
  const cheddarSlices: THREE.Mesh[] = [];
  const foodSocketIds = [
    'FOOD_SOCKET_GRILL_ZONE_1',
    'FOOD_SOCKET_GRILL_ZONE_2',
    'FOOD_SOCKET_GRILL_ZONE_3',
    'FOOD_SOCKET_GRILL_ZONE_4',
  ];

  const sx = grateScaleXZ;
  const socketCoords: Array<[number, number]> = [
    [-0.175 * sx, 0.03 * sx], // Zone 1: Bone-In Ribeye Steak
    [0.055 * sx, 0.075 * sx], // Zone 2: Twin Smash Burgers
    [0.19 * sx, -0.055 * sx], // Zone 3: Curved Smoked Bratwurst
    [-0.145 * sx, -0.105 * sx], // Zone 4: Sweet Corn on the Cob
  ];

  // Create clean Object3D sockets for ELYSIUM food-compatibility metadata
  socketCoords.forEach(([fx, fz], idx) => {
    const socket = new THREE.Object3D();
    socket.name = foodSocketIds[idx];
    socket.position.set(fx, 0.002, fz);
    socket.userData.foodSlot = {
      slotIndex: idx + 1,
      acceptedCategories: ['steak', 'burger_patty', 'sausage', 'corn_cob', 'skewer', 'brisket'],
    };
    foodItemsGroup.add(socket);
  });

  // 1. Sculpted Bone-In Ribeye Steak (Zone 1)
  const steakPivot = new THREE.Group();
  steakPivot.position.set(socketCoords[0][0], 0.015, socketCoords[0][1]);
  const steakGeo = buildRibeyeSteakGeometry();
  const fatStripGeo = new THREE.BoxGeometry(0.11, 0.005, 0.012);
  const searStripeGeo = new THREE.BoxGeometry(0.135, 0.002, 0.006);
  disposables.push(steakGeo, fatStripGeo, searStripeGeo);
  const steakMesh = new THREE.Mesh(steakGeo, steakMat);
  steakMesh.position.y = -0.011;
  steakMesh.scale.setScalar(0.82 * sx + 0.18);
  const fatMarble = new THREE.Mesh(fatStripGeo, steakFatMat);
  fatMarble.position.set(0.012, 0.014, 0.022);
  fatMarble.rotation.y = 0.35;
  steakPivot.add(steakMesh, fatMarble);
  for (let m = -2; m <= 2; m++) {
    const stripeTop = new THREE.Mesh(searStripeGeo, grillMarkMat);
    stripeTop.position.set(0, 0.017, m * 0.02);
    stripeTop.rotation.y = 0.55;
    const stripeBot = new THREE.Mesh(searStripeGeo, grillMarkMat);
    stripeBot.position.set(0, -0.014, m * 0.02);
    stripeBot.rotation.y = 0.55;
    steakPivot.add(stripeTop, stripeBot);
  }
  foodItemsGroup.add(steakPivot);
  flippableFoodPivots.push(steakPivot);

  // 2. Twin Smash Burger Patties + Melting Cheddar Cheese (Zone 2)
  const burgerGeo = new THREE.CylinderGeometry(0.052 * sx, 0.054 * sx, 0.02, 20);
  const cheddarGeo = new THREE.BoxGeometry(0.076 * sx, 0.004, 0.076 * sx);
  const burgerSearGeo = new THREE.BoxGeometry(0.084 * sx, 0.002, 0.005);
  disposables.push(burgerGeo, cheddarGeo, burgerSearGeo);
  for (let b = 0; b < 2; b++) {
    const bPivot = new THREE.Group();
    bPivot.position.set(socketCoords[1][0] + (b === 0 ? -0.058 * sx : 0.064 * sx), 0.011, socketCoords[1][1] + (b === 0 ? 0.025 * sx : -0.025 * sx));
    const patty = new THREE.Mesh(burgerGeo, burgerMat);
    const cheese = new THREE.Mesh(cheddarGeo, cheddarMat);
    cheese.position.y = 0.012;
    cheese.rotation.y = 0.42 + b * 0.5;
    cheese.visible = foodSear01 >= 0.32;
    cheddarSlices.push(cheese);
    bPivot.add(patty, cheese);
    for (let m = -1; m <= 1; m++) {
      const sLine = new THREE.Mesh(burgerSearGeo, grillMarkMat);
      sLine.position.set(0, 0.0108, m * 0.022 * sx);
      sLine.rotation.y = -0.5;
      bPivot.add(sLine);
    }
    foodItemsGroup.add(bPivot);
    flippableFoodPivots.push(bPivot);
  }

  // 3. Curved Smoked Bratwurst Links (Zone 3)
  const bratCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.07 * sx, 0, -0.015 * sx),
    new THREE.Vector3(0, 0, 0.014 * sx),
    new THREE.Vector3(0.07 * sx, 0, -0.015 * sx),
  ]);
  const bratGeo = buildBishopTubeGeometry(
    bratCurve,
    16,
    10,
    (u) => 0.0145 * sx * Math.pow(Math.sin(Math.max(0.06, Math.min(0.94, u)) * Math.PI), 0.32),
  );
  disposables.push(bratGeo);
  for (let w = 0; w < 2; w++) {
    const wPivot = new THREE.Group();
    wPivot.position.set(socketCoords[2][0], 0.015 * sx, socketCoords[2][1] + (w === 0 ? -0.028 * sx : 0.03 * sx));
    wPivot.rotation.y = 0.25 + w * 0.14;
    const brat = new THREE.Mesh(bratGeo, sausageMat);
    wPivot.add(brat);
    foodItemsGroup.add(wPivot);
    flippableFoodPivots.push(wPivot);
  }

  // 4. Sweet Corn on the Cob with Peeled-Back Husks (Zone 4)
  const cornPivot = new THREE.Group();
  cornPivot.position.set(socketCoords[3][0], 0.02 * sx, socketCoords[3][1]);
  cornPivot.rotation.y = -0.22;
  const cobGeo = new THREE.CylinderGeometry(0.019 * sx, 0.023 * sx, 0.145 * sx, 14);
  cobGeo.rotateZ(Math.PI / 2);
  const huskLeafGeo = new THREE.ConeGeometry(0.018 * sx, 0.068 * sx, 6);
  huskLeafGeo.rotateZ(-Math.PI / 2);
  disposables.push(cobGeo, huskLeafGeo);
  const cob = new THREE.Mesh(cobGeo, cornMat);
  const husk1 = new THREE.Mesh(huskLeafGeo, huskMat);
  husk1.position.set(-0.088 * sx, 0.004, 0.008);
  husk1.rotation.y = 0.25;
  const husk2 = new THREE.Mesh(huskLeafGeo, huskMat);
  husk2.position.set(-0.088 * sx, 0.003, -0.009);
  husk2.rotation.y = -0.28;
  cornPivot.add(cob, husk1, husk2);
  foodItemsGroup.add(cornPivot);
  flippableFoodPivots.push(cornPivot);

  tagInteractivePart(foodItemsGroup, {
    partId: 'bbq_sizzling_food',
    label: 'Sizzling BBQ Grate Loadout',
    roleSummary: '4-zone culinary loadout: Bone-In Ribeye, Twin Smash Burgers, Smoked Bratwurst & Sweet Corn.',
    materialSpec: 'Dynamic Maillard sear progression + melted cheddar & grill-mark overlay',
    loadOrRatingSpec: '4× FOOD_SOCKET_GRILL_ZONE_1..4 compatibility anchors',
    proceduralGeometryNote: 'Beveled Ribeye extrusion, Bishop-frame curved bratwurst & flip-arc animation',
    realWorldMechanismNote: 'Click directly on food in 3D to flip all 4 zones and advance Maillard crust.',
    joint: {
      jointId: 'bbq_food_flip',
      kind: 'spring',
      axis: [0, 1, 0],
      pivotLocal: [grateCenterX, grateSurfaceY, grateCenterZ],
      minLimit: 0,
      maxLimit: 0.09,
      currentValue: 0,
      dispatchActionId: 'bbq_flip_food',
      actionLabel: 'Flip Food on Grate',
    },
  });

  // ============================================================================
  // VOLUMETRIC RISING SMOKE WISPS (`InstancedMesh`)
  // ============================================================================
  const smokeCount = 24;
  const smokeGeo = new THREE.IcosahedronGeometry(0.045, 1);
  disposables.push(smokeGeo);
  const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
  smokeInst.name = 'BbqSmokePlume';
  root.add(smokeInst);

  const smokeSeeds = Array.from({ length: smokeCount }, (_, i) => ({
    phase: hash01(i * 7, seed + 131),
    ox: (hash01(i * 7 + 1, seed + 131) - 0.5) * 2,
    oz: (hash01(i * 7 + 2, seed + 131) - 0.5) * 2,
    speed: 0.22 + hash01(i * 7 + 3, seed + 131) * 0.2,
    spin: (hash01(i * 7 + 4, seed + 131) - 0.5) * 1.4,
  }));

  // Batch static sub-meshes by material to stay well below the 48 draw-call AAA budget
  const dynamicSkipSet = new Set<THREE.Object3D>([
    lidPivot,
    ...burnerKnobPivots,
    ...thermometerNeedles,
    ...cheddarSlices,
  ]);
  if (damperPivot) dynamicSkipSet.add(damperPivot);
  if (stackBafflePivot) dynamicSkipSet.add(stackBafflePivot);

  mergeStaticMeshesByMaterial(chassisTier, dynamicSkipSet, disposables);
  mergeStaticMeshesByMaterial(heatBedTier, dynamicSkipSet, disposables);
  mergeStaticMeshesByMaterial(grateTier, dynamicSkipSet, disposables);
  mergeStaticMeshesByMaterial(steakPivot, dynamicSkipSet, disposables);
  for (const fp of flippableFoodPivots) {
    if (fp !== steakPivot) {
      mergeStaticMeshesByMaterial(fp, dynamicSkipSet, disposables);
    }
  }
  // Also merge static parts of lidPivot (end caps, standoffs, bezel/handle) while keeping needles & damper free
  const lidSkipSet = new Set<THREE.Object3D>([...thermometerNeedles]);
  if (damperPivot) lidSkipSet.add(damperPivot);
  mergeStaticMeshesByMaterial(lidPivot, lidSkipSet, disposables);
  // Also merge static parts of each burner knob (body + fin) into clean low-draw-call pivots
  for (const kp of burnerKnobPivots) {
    mergeStaticMeshesByMaterial(kp, new Set<THREE.Object3D>(), disposables);
  }

  // Guarantee strict bottom-center grounding at y = 0
  root.updateMatrixWorld(true);
  const groundBox = new THREE.Box3().setFromObject(chassisTier);
  if (Number.isFinite(groundBox.min.y) && Math.abs(groundBox.min.y) > 0.0005) {
    const dy = -groundBox.min.y;
    chassisTier.position.y += dy;
    heatBedTier.position.y += dy;
    grateTier.position.y += dy;
    foodTier.position.y += dy;
    lidTier.position.y += dy;
    smokeOrigin.y += dy;
  }

  // Helper: sync all visual materials, dials, needles, flames, and smoke cleanly
  const tempDummy = new THREE.Object3D();
  const syncBbqVisuals = (elapsed: number) => {
    const telemetry = computeBbqTargetTelemetry({
      archetype: archetypeSpec,
      ignited,
      heatSetting,
      lidOpen01: animLid01,
      damperOpen01: animDamper01,
      woodChipsActive,
      currentChamberF: chamberTempF,
    });

    // 1. Lid hinge angle
    lidPivot.rotation.x = animLid01 * lidOpenMaxRad;

    // 2. Damper & Stack Baffle
    if (damperPivot) {
      if (archetypeSpec.index === 1) {
        damperPivot.rotation.y = animDamper01 * (Math.PI * 0.25);
      } else if (archetypeSpec.index === 2) {
        damperPivot.rotation.x = animDamper01 * (Math.PI * 0.25);
      }
    }
    if (stackBafflePivot) {
      stackBafflePivot.rotation.z = animDamper01 * 0.95;
    }

    // 3. Gas burner control knobs (Off = 0, Low = -0.9, Med = -1.7, High = -2.4 rad)
    const knobAngle = ignited && heatSetting > 0 ? -(0.6 + heatSetting * 0.62) : 0;
    for (const kPivot of burnerKnobPivots) {
      kPivot.rotation.z = knobAngle;
    }

    // 4. Analog Thermometer Needles (100°F -> +130° left, 700°F -> -130° right around Z)
    const clampedF = Math.max(100, Math.min(700, chamberTempF));
    const tNorm = (clampedF - 100) / 600;
    const needleRad = THREE.MathUtils.degToRad(130 - tNorm * 260);
    for (const needle of thermometerNeedles) {
      needle.rotation.z = needleRad;
    }

    // 5. Ember & Flavorizer Glow
    const pulse = 0.88 + 0.12 * Math.sin(elapsed * 4.2);
    flavorizerMat.emissiveIntensity = telemetry.emberGlow01 * 0.75 * pulse;
    emberBedMat.emissiveIntensity = telemetry.emberGlow01 * 2.15 * pulse;
    charcoalChunkMat.emissiveIntensity = telemetry.emberGlow01 * 1.45 * pulse;

    // 6. Instanced Flame Cones
    if (flameMesh) {
      const fHeight = telemetry.flameHeight01;
      flameMesh.visible = fHeight > 0.02;
      if (flameMesh.visible) {
        for (let i = 0; i < flameBaseTransforms.length; i++) {
          const ft = flameBaseTransforms[i];
          const flicker = 0.78 + 0.34 * Math.sin(elapsed * 16 + ft.phase) * Math.cos(elapsed * 9.5 + ft.phase * 0.5);
          tempDummy.position.set(ft.x, ft.y, ft.z);
          tempDummy.rotation.set(0, ft.phase, 0);
          const s = ft.baseScale * (0.45 + 0.65 * fHeight);
          tempDummy.scale.set(s * 0.95, s * flicker * (0.55 + 0.75 * fHeight), s * 0.95);
          tempDummy.updateMatrix();
          flameMesh.setMatrixAt(i, tempDummy.matrix);
        }
        flameMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // 7. Food Maillard Sear Colors + Cheese Melt + Flip Arc
    foodItemsGroup.visible = foodLoaded;
    if (foodLoaded) {
      const searColors = computeBbqSearColors(foodSear01);
      steakMat.color.set(searColors.steakHex);
      burgerMat.color.set(searColors.burgerHex);
      sausageMat.color.set(searColors.sausageHex);
      cornMat.color.set(searColors.cornHex);
      grillMarkMat.opacity = searColors.grillMarkOpacity;
      const showCheese = foodSear01 >= 0.32 || flipCount > 0;
      for (const ch of cheddarSlices) {
        ch.visible = showCheese;
      }

      const flipDuration = 0.48;
      const u = flipAnimTimer > 0 ? 1 - flipAnimTimer / flipDuration : 0;
      const arcY = flipAnimTimer > 0 ? Math.sin(u * Math.PI) * 0.088 : 0;
      const rollX = flipAnimTimer > 0 ? flipSpinBase + u * Math.PI : flipSpinBase;
      for (let i = 0; i < flippableFoodPivots.length; i++) {
        const p = flippableFoodPivots[i];
        const baseY = i === 0 ? 0.015 : i <= 2 ? 0.011 : i <= 4 ? 0.015 * sx : 0.02 * sx;
        p.position.y = baseY + arcY;
        p.rotation.x = i <= 2 ? rollX : rollX * 0.5;
      }
    }

    // 8. Rising Volumetric Smoke Plumes
    const smokeIntensity = telemetry.smokeIntensity01;
    smokeInst.visible = smokeIntensity > 0.03;
    if (smokeInst.visible) {
      smokeMat.opacity = Math.min(0.42, 0.14 + smokeIntensity * 0.26);
      const emitFromStack = archetypeSpec.index === 2 && animLid01 < 0.25;
      const baseOriginX = emitFromStack ? smokeOrigin.x : grateCenterX;
      const baseOriginY = emitFromStack ? smokeOrigin.y : grateSurfaceY + 0.05;
      const baseOriginZ = emitFromStack ? smokeOrigin.z : grateCenterZ;
      const spread = emitFromStack ? 0.045 : smokeSpreadXZ * (0.45 + animLid01 * 0.55);

      for (let i = 0; i < smokeCount; i++) {
        const ss = smokeSeeds[i];
        const life = (ss.phase + elapsed * ss.speed) % 1;
        const riseY = life * (0.58 + smokeIntensity * 0.35);
        const driftX = Math.sin(elapsed * 1.1 + i) * 0.045 * life + ss.ox * spread * (0.4 + life * 0.9);
        const driftZ = Math.cos(elapsed * 0.9 + i * 1.3) * 0.035 * life + ss.oz * spread * (0.4 + life * 0.9);
        const scale = Math.sin(life * Math.PI) * (0.45 + life * 1.35) * (0.65 + smokeIntensity * 0.55);
        tempDummy.position.set(baseOriginX + driftX, baseOriginY + riseY, baseOriginZ + driftZ);
        tempDummy.rotation.set(elapsed * ss.spin, elapsed * ss.spin * 0.7, 0);
        tempDummy.scale.setScalar(Math.max(0.001, scale));
        tempDummy.updateMatrix();
        smokeInst.setMatrixAt(i, tempDummy.matrix);
      }
      smokeInst.instanceMatrix.needsUpdate = true;
    }
  };

  syncBbqVisuals(0);

  const playBbqClickFoley = (freq = 560, gain = 1.6) => {
    try {
      foleySynth.triggerImpact(gain, 0.82, {
        profile: 'metal_clang',
        baseFreqHz: freq,
        resonance: 0.65,
        decaySec: 0.22,
      });
    } catch {
      // Headless / Node test safe
    }
  };

  const buildSnapshot = (): BbqGrillOverlaySnapshot => {
    const telemetry = computeBbqTargetTelemetry({
      archetype: archetypeSpec,
      ignited,
      heatSetting,
      lidOpen01: lidOpenTarget01,
      damperOpen01,
      woodChipsActive,
      currentChamberF: chamberTempF,
    });
    return {
      kind: 'bbq_grill',
      grillName: archetypeSpec.label,
      archetypeIndex: archetypeSpec.index,
      archetypeId: archetypeSpec.id,
      archetypeShortLabel: archetypeSpec.shortLabel,
      fuelLabel: archetypeSpec.fuelLabel,
      grateAreaSqIn: archetypeSpec.grateAreaSqIn,
      ignited,
      heatSetting,
      lidOpen: lidOpenTarget01 > 0.35,
      damperOpen01: Number(damperOpen01.toFixed(2)),
      woodChipsActive,
      foodLoaded,
      chamberTempF: telemetry.chamberTempF,
      chamberTempC: telemetry.chamberTempC,
      targetChamberF: telemetry.targetChamberF,
      btuPerHr: telemetry.btuPerHr,
      heatBandLabel: telemetry.heatBandLabel,
      foodInternalTempF: Number(foodInternalTempF.toFixed(1)),
      foodSear01: Number(foodSear01.toFixed(2)),
      foodDoneness: foodLoaded ? classifyBbqDoneness(foodInternalTempF) : 'Empty Grate',
      flipCount,
      servedPlates,
      foodSocketIds,
      lastEvent,
    };
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: buildSnapshot,
    handlePointerHit: (hit: THREE.Intersection) => {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        const part = cur.userData?.interactivePart as { joint?: { dispatchActionId?: string } } | undefined;
        const actionId = part?.joint?.dispatchActionId;
        if (actionId) {
          const res = interactiveBridge.dispatchAction(actionId);
          return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
        }
        cur = cur.parent;
      }
      return { handled: false };
    },
    dispatchAction: (action: string, payload?: string) => {
      if (action === 'bbq_toggle_ignite') {
        ignited = !ignited;
        if (ignited && heatSetting === 0) heatSetting = 2;
        if (!ignited) heatSetting = 0;
        playBbqClickFoley(ignited ? 780 : 320, ignited ? 2.4 : 1.5);
        lastEvent = ignited
          ? `Ignited ${archetypeSpec.shortLabel} — pit climbing toward ${computeBbqTargetTelemetry({
              archetype: archetypeSpec,
              ignited,
              heatSetting,
              lidOpen01: lidOpenTarget01,
              damperOpen01,
              woodChipsActive,
            }).targetChamberF}°F.`
          : `${archetypeSpec.shortLabel} burners/coals shut down — cooling down.`;
        return { toast: lastEvent };
      }

      if (action === 'bbq_set_heat' || action === 'bbq_cycle_heat') {
        const parsed = payload !== undefined ? Number(payload) : NaN;
        if (Number.isFinite(parsed)) {
          heatSetting = Math.max(0, Math.min(3, Math.round(parsed))) as BbqHeatSetting;
        } else {
          heatSetting = (((heatSetting + 1) % 4) as BbqHeatSetting);
        }
        ignited = heatSetting > 0;
        const labels = ['OFF', 'LOW / SMOKE', 'MED / ROAST', 'HIGH / SEAR'];
        playBbqClickFoley(440 + heatSetting * 120, 1.8);
        lastEvent = `Heat dialed to ${labels[heatSetting]}.`;
        return { toast: lastEvent };
      }

      if (action === 'bbq_toggle_lid') {
        lidOpenTarget01 = lidOpenTarget01 > 0.35 ? 0 : 0.85;
        playBbqClickFoley(lidOpenTarget01 > 0.35 ? 360 : 240, 2.2);
        lastEvent =
          lidOpenTarget01 > 0.35
            ? 'Lid opened — full access to sizzling grates and food zones.'
            : 'Lid closed — trapping radiant heat & hardwood smoke inside the pit.';
        return { toast: lastEvent };
      }

      if (action === 'bbq_flip_food') {
        if (!foodLoaded) {
          foodLoaded = true;
          foodInternalTempF = 62.0;
          foodSear01 = 0.0;
          flipCount = 0;
          lastEvent = 'Loaded a fresh Ribeye Steak, 2 Smash Burgers, Bratwurst & Sweet Corn onto the grates!';
          playBbqClickFoley(520, 1.5);
          return { toast: lastEvent };
        }
        if (lidOpenTarget01 < 0.35) {
          lidOpenTarget01 = 0.85;
        }
        flipCount += 1;
        flipAnimTimer = 0.48;
        flipSpinBase = (flipCount % 2) * Math.PI;
        if (ignited && chamberTempF > 220) {
          foodSear01 = Math.min(1, foodSear01 + 0.14);
          foodInternalTempF = Math.min(192, foodInternalTempF + 7.5);
        }
        playBbqClickFoley(680, 2.0);
        lastEvent = `Flipped all 4 grate zones (Flip #${flipCount}) — internal temp ${foodInternalTempF.toFixed(0)}°F (${classifyBbqDoneness(foodInternalTempF)}).`;
        return { toast: lastEvent };
      }

      if (action === 'bbq_add_wood_chips') {
        woodChipsActive = !woodChipsActive;
        playBbqClickFoley(woodChipsActive ? 540 : 380, 1.4);
        lastEvent = woodChipsActive
          ? 'Added soaked Hickory & Applewood smoking chips — thick aromatic smoke rolling!'
          : 'Wood-chip smoke box closed.';
        return { toast: lastEvent };
      }

      if (action === 'bbq_cycle_damper') {
        damperOpen01 = damperOpen01 >= 0.9 ? 0.25 : Number(Math.min(1, damperOpen01 + 0.25).toFixed(2));
        playBbqClickFoley(480 + damperOpen01 * 180, 1.5);
        lastEvent = `Airflow damper set to ${Math.round(damperOpen01 * 100)}% open.`;
        return { toast: lastEvent };
      }

      if (action === 'bbq_load_or_serve_food') {
        if (foodLoaded) {
          servedPlates += 1;
          const stage = classifyBbqDoneness(foodInternalTempF);
          foodLoaded = false;
          playBbqClickFoley(820, 1.9);
          lastEvent = `Served Plate #${servedPlates} (${stage} · ${foodInternalTempF.toFixed(0)}°F)! Click Load Fresh Rack for round ${servedPlates + 1}.`;
        } else {
          foodLoaded = true;
          foodInternalTempF = 62.0;
          foodSear01 = 0.0;
          flipCount = 0;
          playBbqClickFoley(520, 1.6);
          lastEvent = 'Loaded fresh Ribeye, Twin Smash Burgers, Bratwurst & Sweet Corn onto FOOD_SOCKET_GRILL_ZONE_1..4.';
        }
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, elapsed: number, explodeM: number) => {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      const k = 1 - Math.exp(-8.5 * safeDt);

      animLid01 = THREE.MathUtils.lerp(animLid01, lidOpenTarget01, k);
      animDamper01 = THREE.MathUtils.lerp(animDamper01, damperOpen01, k);

      if (flipAnimTimer > 0) {
        flipAnimTimer = Math.max(0, flipAnimTimer - safeDt);
      }

      // Advance thermal & cooking physics smoothly
      const nextThermal = computeBbqTargetTelemetry({
        archetype: archetypeSpec,
        ignited,
        heatSetting,
        lidOpen01: animLid01,
        damperOpen01: animDamper01,
        woodChipsActive,
        currentChamberF: chamberTempF,
        dtSec: safeDt,
      });
      chamberTempF = nextThermal.chamberTempF;

      if (foodLoaded) {
        const cooked = stepBbqFoodCooking({
          internalTempF: foodInternalTempF,
          sear01: foodSear01,
          chamberTempF,
          foodLoaded,
          dtSec: safeDt,
        });
        foodInternalTempF = cooked.internalTempF;
        foodSear01 = cooked.sear01;
      }

      // Multi-tier construction explode separation (0.00m -> 0.35m)
      heatBedTier.position.y = explodeM * 0.25;
      grateTier.position.y = explodeM * 0.55;
      foodTier.position.y = explodeM * 0.85;
      lidTier.position.y = explodeM * 1.2;

      root.userData.isAnimating =
        ignited ||
        flipAnimTimer > 0 ||
        Math.abs(animLid01 - lidOpenTarget01) > 0.004 ||
        Math.abs(animDamper01 - damperOpen01) > 0.004 ||
        !isSoftwareGl;

      syncBbqVisuals(elapsed);
    },
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
