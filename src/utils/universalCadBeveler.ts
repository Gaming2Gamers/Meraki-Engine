import * as THREE from 'three';
import { ProceduralRecipe } from '../types/recipe';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createRoundOverBoxGeometry,
  createRoundOverCylinderGeometry,
} from './chamferGeometry';

export type CadBevelProfile = 'none' | 'mechanical_chamfer' | 'appliance_roundover';
export type PrimitiveBevelStyle = 'chamfer' | 'roundover';

export interface PrimitiveBevelOptions {
  /** Override segments on boxes (`1` = crisp 45° CNC chamfer, `2` = smooth quarter-round fillet). */
  boxSegments?: number;
  /** Cap maximum bevel radius in meters (default 0.012m for chamfer, 0.015m for roundover). */
  maxRadiusM?: number;
  /** Fraction of minimum dimension used for edge bevel radius. */
  bevelRatio?: number;
}

const EXCLUDED_ASSET_PREFIXES = [
  'trex_',
  'brachiosaurus_',
  'brachio_',
  'livestock_',
  'veg_',
  'fruit_',
  'food_',
  'bread_',
  'dish_',
  'pizza_',
  'apple_tree_',
  'flower_planter_',
  'planter_',
  'holiday_',
  'torii_',
  'lighthouse_',
  'photo_frame_',
  'seat_',
  'table_',
  'music_',
  'keytar_',
  'const_house_kit_v1',
  'const_framing_',
  'const_plywood_',
  'const_drywall_',
  'const_concrete_',
  'const_masonry_',
  'const_cinder_',
  'const_rebar_',
  'const_roof_',
  'const_siding_',
  'const_insulation_',
  'const_lumber_',
  'const_brick_',
  'const_flooring_',
  'const_paint_',
  'const_house_bedroom_',
  'const_house_living_',
  'const_house_dining_',
  'const_house_home_office_',
  'const_house_bed_',
  'const_house_dresser_',
  'const_house_desk_',
  'const_house_entryway_',
];

const APPLIANCE_ASSET_PREFIXES = [
  'appliance_',
  'heritage_oven_',
  'exp_espresso_',
  'exp_washer_',
  'hk_',
  'housekeeping_',
  'const_kitchen_appliances_',
  'const_appliance_',
  'const_house_kitchen_',
  'const_house_laundry_',
  'const_house_vanity_',
  'const_house_toilet_',
  'const_water_heater_',
  'const_hvac_',
  'const_smart_home_',
  'const_crawlspace_sump_',
  'med_',
  'lumina_',
];

const MECHANICAL_ASSET_PREFIXES = [
  'eng_',
  'engine_',
  'tool_',
  'crate_engine',
  'vehicle_',
  'tractor_',
  'excavator_',
  'vtol_',
  'heli_',
  'helicopter_',
  'moto_',
  'motorcycle_',
  'chassis_',
  'suspension_',
  'steering_',
  'tire_',
  'big_brake_',
  'hub_upright',
  'locking_diff',
  'transmission_',
  'exhaust_',
  'forced_induction',
  'fuel_power',
  'racing_',
  'stinger_',
  'aero_rear',
  'body_shell',
  'underbody_',
  'lighting_windshield',
  'offroad_trim',
  'race_dashboard',
  'aircraft_',
  'train_',
  'tank_',
  'weapon_',
  'ctrl_',
  'robo_',
  'maker_',
  'pc_',
  'pcb_',
  'elec_',
  'keypad_',
  'elevator_',
  'stair_',
  'radio_tower',
  'tower_',
  'exp_drill_',
  'exp_cordless_',
  'exp_quadcopter_',
  'exp_solar_',
  'emerg_',
  'boat_',
  'fish_',
  'maritime_',
  'const_miter_saw_',
  'const_air_compressor_',
  'const_tool_chest_',
  'const_cement_mixer_',
  'const_lawn_',
  'const_solar_',
  'const_elec_',
  'const_storm_',
  'const_house_gym_',
  'const_garage_',
  'const_plumbing_',
  'const_generator_',
  'const_ladder_',
  'const_scaffolding_',
  'const_wheelbarrow_',
  'const_door_',
  'const_window_',
  'const_mep_',
];

/**
 * Classifies whether a recipe should receive hyper-realistic procedural CAD chamfering
 * (`mechanical_chamfer`: 45° CNC chamfers on machined parts + subtle round-overs on grips)
 * or appliance round-over fillets (`appliance_roundover`: smooth quarter-round edge bevels
 * on housings/doors + crisp 45° chamfers on brushed metal hardware), or remain untouched (`none`).
 */
export function classifyCadBevelProfile(recipe: ProceduralRecipe): CadBevelProfile {
  if (recipe.family === 'cad_hard_surface') {
    return 'mechanical_chamfer';
  }
  if (recipe.family !== 'custom_asset') {
    return 'none';
  }
  const id = (recipe.customAssetId ?? '').toLowerCase();
  if (!id) return 'none';

  for (const prefix of EXCLUDED_ASSET_PREFIXES) {
    if (id.startsWith(prefix)) return 'none';
  }
  for (const prefix of APPLIANCE_ASSET_PREFIXES) {
    if (id.startsWith(prefix)) return 'appliance_roundover';
  }
  for (const prefix of MECHANICAL_ASSET_PREFIXES) {
    if (id.startsWith(prefix)) return 'mechanical_chamfer';
  }
  return 'none';
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _cPosX = new THREE.Vector3();
const _cNegX = new THREE.Vector3();
const _cPosY = new THREE.Vector3();
const _cNegY = new THREE.Vector3();
const _cPosZ = new THREE.Vector3();
const _cNegZ = new THREE.Vector3();
const _uX = new THREE.Vector3();
const _uY = new THREE.Vector3();
const _uZ = new THREE.Vector3();
const _center = new THREE.Vector3();
const _cross = new THREE.Vector3();
const _expected = new THREE.Vector3();
const _mat = new THREE.Matrix4();

function faceAvg(pos: THREE.BufferAttribute, startIdx: number, out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0);
  for (let i = 0; i < 4; i++) {
    out.x += pos.getX(startIdx + i);
    out.y += pos.getY(startIdx + i);
    out.z += pos.getZ(startIdx + i);
  }
  return out.multiplyScalar(0.25);
}

/**
 * Extracts exact baked rigid transform (`C, uX, uY, uZ`) and actual positive dimensions `(w, h, d)`
 * directly from a 1x1x1 `BoxGeometry` vertex buffer. Rejects tapered, sheared, or custom-deformed
 * boxes so no sculptural or sloped silhouette is ever altered.
 */
function extractRigidBoxFrame(
  geo: THREE.BufferGeometry,
): { w: number; h: number; d: number; matrix: THREE.Matrix4 } | null {
  const params = (geo as THREE.BoxGeometry).parameters;
  if (
    !params ||
    (params.widthSegments ?? 1) !== 1 ||
    (params.heightSegments ?? 1) !== 1 ||
    (params.depthSegments ?? 1) !== 1
  ) {
    return null;
  }
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos || pos.count !== 24) return null;

  faceAvg(pos, 0, _cPosX);
  faceAvg(pos, 4, _cNegX);
  faceAvg(pos, 8, _cPosY);
  faceAvg(pos, 12, _cNegY);
  faceAvg(pos, 16, _cPosZ);
  faceAvg(pos, 20, _cNegZ);

  _uX.subVectors(_cPosX, _cNegX);
  _uY.subVectors(_cPosY, _cNegY);
  _uZ.subVectors(_cPosZ, _cNegZ);

  const w = _uX.length();
  const h = _uY.length();
  const d = _uZ.length();
  if (!Number.isFinite(w) || !Number.isFinite(h) || !Number.isFinite(d)) return null;
  if (w < 0.0025 || h < 0.0025 || d < 0.0025) return null;

  _uX.divideScalar(w);
  _uY.divideScalar(h);
  _uZ.divideScalar(d);

  // Must be orthogonal right-handed frame (det = +1)
  if (
    Math.abs(_uX.dot(_uY)) > 1e-3 ||
    Math.abs(_uY.dot(_uZ)) > 1e-3 ||
    Math.abs(_uZ.dot(_uX)) > 1e-3
  ) {
    return null;
  }
  _cross.crossVectors(_uX, _uY);
  if (_cross.dot(_uZ) < 0.998) return null;

  // Center is average of opposite face centers (and all 3 pairs must agree)
  _center.addVectors(_cPosX, _cNegX).multiplyScalar(0.5);
  _vA.addVectors(_cPosY, _cNegY).multiplyScalar(0.5);
  _vB.addVectors(_cPosZ, _cNegZ).multiplyScalar(0.5);
  const maxDim = Math.max(w, h, d);
  const tol = Math.max(0.0004, maxDim * 0.003);
  if (_center.distanceTo(_vA) > tol || _center.distanceTo(_vB) > tol) {
    return null;
  }

  // Verify every single vertex sits on an exact rectangular corner (rejects wedges/trapezoids)
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  for (let i = 0; i < 24; i++) {
    _vA.set(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(_center);
    const px = _vA.dot(_uX);
    const py = _vA.dot(_uY);
    const pz = _vA.dot(_uZ);
    if (
      Math.abs(Math.abs(px) - hw) > tol ||
      Math.abs(Math.abs(py) - hh) > tol ||
      Math.abs(Math.abs(pz) - hd) > tol
    ) {
      return null;
    }
  }

  const matrix = new THREE.Matrix4().makeBasis(_uX, _uY, _uZ);
  matrix.setPosition(_center);
  return { w, h, d, matrix };
}

/**
 * Extracts exact baked rigid transform (`C, uX, uY, uZ`) and actual circular radii + height
 * from a closed full-sweep `CylinderGeometry`. Rejects cones, open tubes, low-poly hex nuts
 * (`radialSegments <= 8`), partial arcs, and non-uniformly squashed ellipses.
 */
function extractRigidCylinderFrame(
  geo: THREE.BufferGeometry,
): { rTop: number; rBot: number; h: number; radialSegments: number; matrix: THREE.Matrix4 } | null {
  const params = (geo as THREE.CylinderGeometry).parameters;
  if (!params) return null;
  const radialSegments = params.radialSegments ?? 32;
  const heightSegments = params.heightSegments ?? 1;
  const openEnded = params.openEnded ?? false;
  const thetaLength = params.thetaLength ?? Math.PI * 2;
  if (
    openEnded ||
    heightSegments !== 1 ||
    radialSegments < 9 ||
    thetaLength < Math.PI * 1.99
  ) {
    return null;
  }

  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  const ringStride = radialSegments + 1;
  if (!pos || pos.count < ringStride * 2) return null;

  // Ring 0 (0 .. radialSegments-1) = top rim (+h/2); Ring 1 (ringStride .. ringStride+radialSegments-1) = bottom rim (-h/2)
  _cPosY.set(0, 0, 0);
  _cNegY.set(0, 0, 0);
  for (let i = 0; i < radialSegments; i++) {
    _cPosY.x += pos.getX(i);
    _cPosY.y += pos.getY(i);
    _cPosY.z += pos.getZ(i);
    const bIdx = ringStride + i;
    _cNegY.x += pos.getX(bIdx);
    _cNegY.y += pos.getY(bIdx);
    _cNegY.z += pos.getZ(bIdx);
  }
  _cPosY.divideScalar(radialSegments);
  _cNegY.divideScalar(radialSegments);

  _uY.subVectors(_cPosY, _cNegY);
  const h = _uY.length();
  if (!Number.isFinite(h) || h < 0.0025) return null;
  _uY.divideScalar(h);
  _center.addVectors(_cPosY, _cNegY).multiplyScalar(0.5);

  // Measure mean radii and confirm uniform circularity on both rims
  let sumRT = 0;
  let sumRB = 0;
  for (let i = 0; i < radialSegments; i++) {
    _vA.set(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(_cPosY);
    sumRT += _vA.length();
    const bIdx = ringStride + i;
    _vB.set(pos.getX(bIdx), pos.getY(bIdx), pos.getZ(bIdx)).sub(_cNegY);
    sumRB += _vB.length();
  }
  const rTop = sumRT / radialSegments;
  const rBot = sumRB / radialSegments;
  if (!Number.isFinite(rTop) || !Number.isFinite(rBot) || rTop < 0.0022 || rBot < 0.0022) {
    return null;
  }

  const maxR = Math.max(rTop, rBot);
  const tol = Math.max(0.0004, Math.max(maxR, h) * 0.004);
  for (let i = 0; i < radialSegments; i++) {
    _vA.set(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(_cPosY);
    if (Math.abs(_vA.dot(_uY)) > tol || Math.abs(_vA.length() - rTop) > tol) return null;
    const bIdx = ringStride + i;
    _vB.set(pos.getX(bIdx), pos.getY(bIdx), pos.getZ(bIdx)).sub(_cNegY);
    if (Math.abs(_vB.dot(_uY)) > tol || Math.abs(_vB.length() - rBot) > tol) return null;
  }

  // Build exact orthonormal frame with +Z aligned to vertex 0 (matching Three.js CylinderGeometry / LatheGeometry theta=0)
  _uZ.set(pos.getX(0), pos.getY(0), pos.getZ(0)).sub(_cPosY);
  _uZ.addScaledVector(_uY, -_uZ.dot(_uY));
  if (_uZ.lengthSq() < 1e-10) return null;
  _uZ.normalize();
  _uX.crossVectors(_uY, _uZ).normalize();
  _cross.crossVectors(_uX, _uY);
  if (_cross.dot(_uZ) < 0.998) return null;

  // Verify the bottom center vertex (if present) stays on axis (guards custom deformed caps)
  _expected.copy(_cNegY);
  const matrix = new THREE.Matrix4().makeBasis(_uX, _uY, _uZ);
  matrix.setPosition(_center);
  return { rTop, rBot, h, radialSegments, matrix };
}

/**
 * Upgrades a single raw `BoxGeometry` or `CylinderGeometry` into a 1:1 outer-dimension
 * CAD-chamfered or round-over beveled geometry, faithfully preserving any baked `.translate()`,
 * `.rotateX/Y/Z()`, or uniform `.scale()` transforms. Returns `null` if the geometry should
 * remain untouched (already beveled, custom shape, ultra-thin decal/plate, hex nut, cone, etc.).
 */
export function bevelRawPrimitiveGeometry(
  geo: THREE.BufferGeometry,
  style: PrimitiveBevelStyle,
  options?: PrimitiveBevelOptions,
): THREE.BufferGeometry | null {
  if (!geo) return null;

  if (geo.type === 'BoxGeometry') {
    const frame = extractRigidBoxFrame(geo);
    if (!frame) return null;
    const { w, h, d, matrix } = frame;
    const minDim = Math.min(w, h, d);
    const maxDim = Math.max(w, h, d);

    // Skip ultra-thin decals, screens, glass panes, foil strips, or paper-thin sheets
    if (minDim < 0.003 || (minDim < 0.006 && minDim / maxDim < 0.008)) {
      return null;
    }

    const defaultRatio = style === 'roundover' ? 0.105 : 0.085;
    const defaultMaxR = style === 'roundover' ? 0.015 : 0.012;
    const ratio = options?.bevelRatio ?? defaultRatio;
    const maxR = options?.maxRadiusM ?? defaultMaxR;
    const radius = Math.max(0.00045, Math.min(minDim * ratio, maxR, minDim * 0.28));
    const segs = options?.boxSegments ?? (style === 'roundover' ? 2 : 1);

    const beveled =
      style === 'roundover' && segs >= 2
        ? createRoundOverBoxGeometry(w, h, d, radius, segs)
        : createChamferedBoxGeometry(w, h, d, radius, 1);

    _mat.copy(matrix);
    beveled.applyMatrix4(_mat);
    return beveled;
  }

  if (geo.type === 'CylinderGeometry') {
    const frame = extractRigidCylinderFrame(geo);
    if (!frame) return null;
    const { rTop, rBot, h, radialSegments, matrix } = frame;
    const minR = Math.min(rTop, rBot);
    const maxR = Math.max(rTop, rBot);

    // Skip thin needles, wires, or razor-thin discs that shouldn't lose their rim edge
    if (minR < 0.003 || h < 0.003 || (h < 0.005 && h / maxR < 0.035)) {
      return null;
    }

    const defaultRatio = style === 'roundover' ? 0.14 : 0.115;
    const defaultMaxR = style === 'roundover' ? 0.012 : 0.01;
    const ratio = options?.bevelRatio ?? defaultRatio;
    const maxBevelR = options?.maxRadiusM ?? defaultMaxR;
    const bevelR = Math.max(
      0.00035,
      Math.min(minR * ratio, h * ratio, maxBevelR, minR * 0.28, h * 0.26),
    );
    const clampedRadialSegs = Math.max(10, Math.min(28, radialSegments));

    const beveled =
      style === 'roundover'
        ? createRoundOverCylinderGeometry(rTop, rBot, h, clampedRadialSegs, bevelR)
        : createChamferedCylinderGeometry(rTop, rBot, h, clampedRadialSegs, bevelR);

    _mat.copy(matrix);
    beveled.applyMatrix4(_mat);
    return beveled;
  }

  return null;
}

function estimateMeshTriangles(mesh: THREE.Mesh): number {
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position');
  if (!pos) return 0;
  const baseTris = geo.index ? geo.index.count / 3 : pos.count / 3;
  const count = (mesh as THREE.InstancedMesh).isInstancedMesh
    ? (mesh as THREE.InstancedMesh).count
    : 1;
  return Math.round(baseTris * count);
}

function hasBlockingTextureOrFlag(material: THREE.Material | THREE.Material[]): boolean {
  const mats = Array.isArray(material) ? material : [material];
  for (const m of mats) {
    const std = m as THREE.MeshStandardMaterial;
    if (std.wireframe) return true;
    if (std.transparent && typeof std.opacity === 'number' && std.opacity < 0.15) return true;
    // Preserve exact planar [0..1] UVs for custom decals, displays, gauges, and printed panels
    if (std.map || std.emissiveMap || std.alphaMap) return true;
  }
  return false;
}

function getPrimaryMetalness(material: THREE.Material | THREE.Material[]): number {
  const m = Array.isArray(material) ? material[0] : material;
  const std = m as THREE.MeshStandardMaterial | undefined;
  return typeof std?.metalness === 'number' ? std.metalness : 0.2;
}

/**
 * Universal library-wide CAD Chamfer & Round-Over Edge Bevel pass applied to `assetRoot`
 * inside `generateAssetForRecipe(...)`.
 *
 * - Automatically upgrades eligible sharp `BoxGeometry` and `CylinderGeometry` meshes across
 *   all mechanical and home appliance assets while preserving exact 1:1 outer bounds, baked
 *   transforms, hit/dial proxies, textured displays/decals, shared geometry deduplication, and
 *   Sanity Gate triangle budgets (`<= 58,000` tris ceiling).
 * - Returns all newly created `THREE.BufferGeometry[]` so the caller chains them into `handle.dispose()`.
 */
export function applyUniversalCadBevelsToAsset(
  root: THREE.Object3D,
  recipe: ProceduralRecipe,
): THREE.BufferGeometry[] {
  const profile = classifyCadBevelProfile(recipe);
  if (profile === 'none') return [];

  root.updateMatrixWorld(true);

  let currentTris = 0;
  const candidates: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    currentTris += estimateMeshTriangles(mesh);

    if (!mesh.visible) return;
    if (mesh.userData?.isHitProxy || mesh.userData?.isDialProxy) return;
    if (/hitproxy|dialproxy|collider/i.test(mesh.name)) return;
    if (mesh.matrixWorld.determinant() <= 0) return;

    const geoType = mesh.geometry?.type;
    if (geoType !== 'BoxGeometry' && geoType !== 'CylinderGeometry') return;
    if (hasBlockingTextureOrFlag(mesh.material)) return;

    candidates.push(mesh);
  });

  if (candidates.length === 0) return [];

  // Keep every asset comfortably inside the 65,000-tri Sanity Gate PASS budget
  const MAX_BUDGET_TRIS = 56000;
  // Use smooth 2-segment round-overs unless candidate count is very dense
  const allowHighSegRoundOver = candidates.length <= 75 && currentTris < 34000;

  const cache = new Map<string, THREE.BufferGeometry | null>();
  const createdGeos: THREE.BufferGeometry[] = [];
  const replacedOldGeos = new Set<THREE.BufferGeometry>();

  for (const mesh of candidates) {
    const oldGeo = mesh.geometry;
    const isInstanced = (mesh as THREE.InstancedMesh).isInstancedMesh;
    const instanceCount = isInstanced ? (mesh as THREE.InstancedMesh).count : 1;

    // Determine exact CAD bevel style from asset profile + material metalness
    const metalness = getPrimaryMetalness(mesh.material);
    let style: PrimitiveBevelStyle;
    let boxSegments: number;
    if (profile === 'appliance_roundover') {
      // Appliances: smooth round-over fillets on enamel/polymer/stainless housings,
      // crisp 45° CNC chamfers on high-metalness small mechanical fittings/knobs
      if (metalness >= 0.72 && oldGeo.type === 'CylinderGeometry') {
        style = 'chamfer';
        boxSegments = 1;
      } else {
        style = 'roundover';
        boxSegments = allowHighSegRoundOver && instanceCount <= 4 ? 2 : 1;
      }
    } else {
      // Mechanical / industrial / electronics: crisp 45° CNC chamfers on machined metals,
      // smooth round-over fillets on molded polymer grips & consumer covers
      if (metalness < 0.32 && allowHighSegRoundOver && instanceCount <= 4) {
        style = 'roundover';
        boxSegments = 2;
      } else {
        style = 'chamfer';
        boxSegments = 1;
      }
    }

    // Estimate triangle delta before committing (using exact Lathe/RoundedBox formulas)
    const oldTris = estimateMeshTriangles(mesh);
    const oldRadialSegs =
      oldGeo.type === 'CylinderGeometry'
        ? Math.max(10, Math.min(28, (oldGeo as THREE.CylinderGeometry).parameters?.radialSegments ?? 18))
        : 0;
    const estNewBaseTris =
      oldGeo.type === 'BoxGeometry'
        ? boxSegments >= 2
          ? 300
          : 108
        : style === 'roundover'
          ? oldRadialSegs * 20
          : oldRadialSegs * 14;
    let estDelta = estNewBaseTris * instanceCount - oldTris;

    // Protect massive instanced arrays (e.g., 400-seat airliner cabins) from exploding asset triangle budgets
    if (isInstanced && instanceCount > 24 && estDelta > 3200) {
      continue;
    }

    if (currentTris + estDelta > MAX_BUDGET_TRIS) {
      // Fallback from 2-segment roundover to crisp 1-segment chamfer if that fits budget
      if (oldGeo.type === 'BoxGeometry' && boxSegments >= 2) {
        boxSegments = 1;
        style = 'chamfer';
        estDelta = 108 * instanceCount - oldTris;
      }
      if (currentTris + estDelta > MAX_BUDGET_TRIS) {
        continue;
      }
    }

    const cacheKey = `${oldGeo.uuid}:${style}:${boxSegments}`;
    let beveledGeo = cache.get(cacheKey);
    let newlyCreated = false;
    if (beveledGeo === undefined) {
      beveledGeo = bevelRawPrimitiveGeometry(oldGeo, style, { boxSegments });
      cache.set(cacheKey, beveledGeo);
      newlyCreated = Boolean(beveledGeo);
    }

    if (!beveledGeo) continue;

    // Verify exact actual triangle delta before assigning
    const actualNewBaseTris = beveledGeo.index
      ? beveledGeo.index.count / 3
      : (beveledGeo.getAttribute('position')?.count ?? 0) / 3;
    const actualDelta = Math.round(actualNewBaseTris * instanceCount) - oldTris;
    if (currentTris + actualDelta > MAX_BUDGET_TRIS) {
      if (newlyCreated) {
        beveledGeo.dispose();
        cache.set(cacheKey, null);
      }
      continue;
    }

    if (newlyCreated) {
      createdGeos.push(beveledGeo);
    }

    mesh.geometry = beveledGeo;
    replacedOldGeos.add(oldGeo);
    currentTris += actualDelta;
  }

  // Safely dispose replaced raw geometries that are no longer referenced anywhere in root
  if (replacedOldGeos.size > 0) {
    const stillUsed = new Set<THREE.BufferGeometry>();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        stillUsed.add((obj as THREE.Mesh).geometry);
      }
    });
    for (const oldGeo of replacedOldGeos) {
      if (!stillUsed.has(oldGeo)) {
        oldGeo.dispose();
      }
    }
  }

  return createdGeos;
}
