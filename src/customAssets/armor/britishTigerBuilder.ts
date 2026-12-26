import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { foleySynth } from '../../audio/foleySynth';
import { getDefaultKinematicConstraint } from '../../config/vrmKinematics';
import { tagInteractivePart } from '../../export/elysiumSchema';
import {
  BritishTigerOverlaySnapshot,
  GeneratedAssetHandle,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { computeSolidAssetBox } from '../../physics/colliders';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  BRITISH_TIGER_AMMO,
  BRITISH_TIGER_DETAILS,
  BRITISH_TIGER_LIVERIES,
  BritishTigerLiverySpec,
  computeCutawayWeights,
  createInitialBritishTigerState,
  dispatchBritishTigerAction,
  resolveBritishTigerLivery,
  sampleTrackLoopPoint,
  stepBritishTigerSim,
  TIGER_BRITISH_DIMS,
} from './britishTigerMath';

/** Normalize geometry attributes so mergeGeometries never fails or produces invalid normals. */
function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const pos = g.getAttribute('position');
  if (!g.getAttribute('uv')) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

class ArmorBatcher {
  private buckets = new Map<string, THREE.BufferGeometry[]>();

  add(bucket: string, raw: THREE.BufferGeometry, matrix?: THREE.Matrix4): void {
    const g = normalizeGeo(raw);
    if (matrix) g.applyMatrix4(matrix);
    raw.dispose();
    const arr = this.buckets.get(bucket);
    if (arr) arr.push(g);
    else this.buckets.set(bucket, [g]);
  }

  addBox(
    bucket: string,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const geo = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    this.add(bucket, geo, m);
  }

  addCylinder(
    bucket: string,
    rt: number,
    rb: number,
    h: number,
    segs: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const geo = new THREE.CylinderGeometry(rt, rb, h, segs);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    this.add(bucket, geo, m);
  }

  flush(
    parent: THREE.Group,
    materials: Record<string, THREE.Material>,
    disposables: THREE.BufferGeometry[],
    prefix: string,
    castShadow = true,
  ): THREE.Mesh[] {
    const MATTE_VC_KEYS = new Set([
      'armor',
      'armorDark',
      'fenderDust',
      'interiorCream',
      'interiorFloor',
      'woodHandle',
      'seatLeather',
      'rubber',
      'cutEdgeRed',
    ]);
    const METAL_VC_KEYS = new Set([
      'gunMetal',
      'machinedSteel',
      'trackSteel',
      'meteorAlloy',
      'meteorCamCover',
      'copperRadiator',
      'exhaustHeader',
      'brassAmmo',
    ]);

    const matteGeos: THREE.BufferGeometry[] = [];
    const metalGeos: THREE.BufferGeometry[] = [];
    const out: THREE.Mesh[] = [];

    const stampColor = (g: THREE.BufferGeometry, hexColor: THREE.Color): void => {
      const count = g.getAttribute('position').count;
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        arr[i * 3] = hexColor.r;
        arr[i * 3 + 1] = hexColor.g;
        arr[i * 3 + 2] = hexColor.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    };

    const emitMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material, suffix: string): void => {
      if (geos.length === 0) return;
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) return;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      disposables.push(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = `${prefix}_${suffix}`;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      out.push(mesh);
    };

    for (const [key, geos] of this.buckets.entries()) {
      const mat = materials[key];
      if (!mat || geos.length === 0) {
        geos.forEach((g) => g.dispose());
        continue;
      }
      if (MATTE_VC_KEYS.has(key) && materials.vcMattePbr && (mat as THREE.MeshStandardMaterial).color) {
        const col = (mat as THREE.MeshStandardMaterial).color;
        geos.forEach((g) => {
          stampColor(g, col);
          matteGeos.push(g);
        });
      } else if (METAL_VC_KEYS.has(key) && materials.vcMetalPbr && (mat as THREE.MeshStandardMaterial).color) {
        const col = (mat as THREE.MeshStandardMaterial).color;
        geos.forEach((g) => {
          stampColor(g, col);
          metalGeos.push(g);
        });
      } else {
        emitMerged(geos, mat, key);
      }
    }

    if (materials.vcMattePbr) emitMerged(matteGeos, materials.vcMattePbr, 'matte_pbr');
    if (materials.vcMetalPbr) emitMerged(metalGeos, materials.vcMetalPbr, 'metal_pbr');

    this.buckets.clear();
    return out;
  }
}

// ============================================================================
// PROCEDURAL CANVAS TEXTURES (100% DETERMINISTIC, ZERO 404s)
// ============================================================================

function createRhaArmorBumpTexture(seed: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = hash01(`rha_x_${i}`, seed) * 256;
    const y = hash01(`rha_y_${i}`, seed) * 256;
    const s = 1 + hash01(`rha_s_${i}`, seed) * 3.5;
    const v = Math.round(108 + hash01(`rha_v_${i}`, seed) * 40);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createGlacisStarTexture(livery: BritishTigerLiverySpec): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = livery.baseHex;
  ctx.fillRect(0, 0, 512, 512);
  // Subtle bolted plate seams
  ctx.strokeStyle = 'rgba(20, 24, 16, 0.32)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 476, 476);

  // Authentic WWII Allied 5-point Recognition Star-in-Circle
  const cx = 256;
  const cy = 266;
  ctx.strokeStyle = '#e8e4d4';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, 152, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#e8e4d4';
  ctx.beginPath();
  const outerR = 132;
  const innerR = 52;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHullSideStencilsTexture(livery: BritishTigerLiverySpec): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = livery.baseHex;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle vertical weld seams & mud dust gradient near bottom
  const grad = ctx.createLinearGradient(0, 180, 0, 256);
  grad.addColorStop(0, 'rgba(65, 62, 46, 0)');
  grad.addColorStop(1, 'rgba(56, 52, 38, 0.36)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 180, 1024, 76);

  ctx.strokeStyle = 'rgba(20, 24, 16, 0.28)';
  ctx.lineWidth = 3;
  for (const sx of [210, 520, 790]) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, 256);
    ctx.stroke();
  }

  // Authentic WD census number (mid-hull) & Tank Name (rear hull)
  ctx.fillStyle = '#ece9da';
  ctx.font = 'bold 34px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(livery.censusNumber, 512, 138);
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(livery.tankName, 886, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTurretSquareTexture(livery: BritishTigerLiverySpec): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = livery.baseHex;
  ctx.fillRect(0, 0, 512, 256);

  // British Armoured Regiment "A Squadron" Hollow Yellow Square tactical sign!
  ctx.strokeStyle = livery.squadronYellowHex;
  ctx.lineWidth = 24;
  ctx.strokeRect(210, 54, 146, 146);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAos52Texture(livery: BritishTigerLiverySpec): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 116, 116);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 68px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(livery.aosNumber, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWirelessNo19Texture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#27302a';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#6b7280';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);
  // Set A & Set B glowing frequency vernier dials
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(68, 56, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bbf7d0';
  ctx.beginPath();
  ctx.arc(182, 56, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SET A', 68, 60);
  ctx.fillText('SET B', 182, 60);
  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('WIRELESS SET NO. 19 MK.III', 128, 110);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// SHARED PROCEDURAL GEOMETRY BUILDERS (FOR COMPLETE TANK + 4 SUB-PARTS!)
// ============================================================================

/** Builds a detailed British Christie rubber-rimmed dished road wheel with 12 rim bolts. */
function buildChristieRoadWheelGeo(radiusM: number, isSoftwareGl: boolean): THREE.BufferGeometry {
  const segs = isSoftwareGl ? 20 : 32;
  const parts: THREE.BufferGeometry[] = [];
  // Outer vulcanized rubber tire band
  const tire = new THREE.CylinderGeometry(radiusM, radiusM, 0.24, segs);
  tire.rotateZ(Math.PI / 2);
  parts.push(normalizeGeo(tire));
  tire.dispose();
  // Recessed steel wheel dish
  const dish = new THREE.CylinderGeometry(radiusM * 0.83, radiusM * 0.86, 0.255, segs);
  dish.rotateZ(Math.PI / 2);
  parts.push(normalizeGeo(dish));
  dish.dispose();
  // Raised hubcap + grease boss
  const hub = new THREE.CylinderGeometry(radiusM * 0.26, radiusM * 0.30, 0.30, 14);
  hub.rotateZ(Math.PI / 2);
  parts.push(normalizeGeo(hub));
  hub.dispose();
  // 10 perimeter lug bolts on outer face
  const boltCount = 10;
  for (let b = 0; b < boltCount; b++) {
    const ang = (b / boltCount) * Math.PI * 2;
    const bolt = new THREE.CylinderGeometry(0.022, 0.022, 0.28, 6);
    bolt.rotateZ(Math.PI / 2);
    bolt.translate(0, Math.cos(ang) * radiusM * 0.66, Math.sin(ang) * radiusM * 0.66);
    parts.push(normalizeGeo(bolt));
    bolt.dispose();
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.CylinderGeometry(radiusM, radiusM, 0.24, 20);
}

/** Builds a toothed drive sprocket with 14 engagement teeth. */
function buildDriveSprocketGeo(radiusM: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const drum = new THREE.CylinderGeometry(radiusM * 0.86, radiusM * 0.86, 0.44, 18);
  drum.rotateZ(Math.PI / 2);
  parts.push(normalizeGeo(drum));
  drum.dispose();
  for (const offsetX of [-0.18, 0.18]) {
    const ring = new THREE.CylinderGeometry(radiusM * 0.94, radiusM * 0.94, 0.06, 18);
    ring.rotateZ(Math.PI / 2);
    ring.translate(offsetX, 0, 0);
    parts.push(normalizeGeo(ring));
    ring.dispose();
    for (let t = 0; t < 14; t++) {
      const ang = (t / 14) * Math.PI * 2;
      const tooth = new THREE.BoxGeometry(0.055, 0.095, 0.055);
      tooth.translate(0, radiusM * 0.98, 0);
      tooth.rotateX(ang);
      tooth.translate(offsetX, 0, 0);
      parts.push(normalizeGeo(tooth));
      tooth.dispose();
    }
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.CylinderGeometry(radiusM, radiusM, 0.42, 16);
}

/** Builds a cast-manganese steel track link shoe with twin grouser bars & guide horn. */
function buildTrackLinkGeo(trackWidthM: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Main flat track plate
  const plate = new THREE.BoxGeometry(trackWidthM, 0.048, 0.145);
  parts.push(normalizeGeo(plate));
  plate.dispose();
  // Twin traction grouser chevrons
  for (const gz of [-0.04, 0.04]) {
    const bar = new THREE.BoxGeometry(trackWidthM * 0.96, 0.032, 0.026);
    bar.translate(0, 0.036, gz);
    parts.push(normalizeGeo(bar));
    bar.dispose();
  }
  // Center guide horn (faces inward toward road wheels)
  const horn = new THREE.BoxGeometry(0.055, 0.075, 0.095);
  horn.translate(0, -0.055, 0);
  parts.push(normalizeGeo(horn));
  horn.dispose();
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.BoxGeometry(trackWidthM, 0.06, 0.15);
}

/** Builds a gleaming brass-cased QF 17-Pounder fixed round (case + sabot/APDS projectile). */
function build17PdrShellGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Tapered brass cartridge case (0.58 m long)
  const casing = new THREE.CylinderGeometry(0.048, 0.054, 0.54, 10);
  casing.rotateX(Math.PI / 2);
  casing.translate(0, 0, -0.14);
  parts.push(normalizeGeo(casing));
  casing.dispose();
  // Rim flange
  const rim = new THREE.CylinderGeometry(0.060, 0.060, 0.022, 10);
  rim.rotateX(Math.PI / 2);
  rim.translate(0, 0, -0.415);
  parts.push(normalizeGeo(rim));
  rim.dispose();
  // Projectile body & ballistic cap
  const proj = new THREE.CylinderGeometry(0.022, 0.046, 0.24, 10);
  proj.rotateX(Math.PI / 2);
  proj.translate(0, 0, 0.24);
  parts.push(normalizeGeo(proj));
  proj.dispose();
  const tip = new THREE.ConeGeometry(0.022, 0.09, 10);
  tip.rotateX(Math.PI / 2);
  tip.translate(0, 0, 0.405);
  parts.push(normalizeGeo(tip));
  tip.dispose();
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.CylinderGeometry(0.048, 0.052, 0.82, 10);
}

/** Shared material bundle factory for both full British Tiger I and standalone modular sub-parts. */
function createBritishTigerMaterials(
  livery: BritishTigerLiverySpec,
  seed: number,
  disposablesMat: THREE.Material[],
  disposablesTex: THREE.Texture[],
): Record<string, THREE.MeshStandardMaterial> {
  const rhaBump = createRhaArmorBumpTexture(seed);
  const glacisTex = createGlacisStarTexture(livery);
  const hullSideTex = createHullSideStencilsTexture(livery);
  const turretSqTex = createTurretSquareTexture(livery);
  const aosTex = createAos52Texture(livery);
  const radioTex = createWirelessNo19Texture();
  [rhaBump, glacisTex, hullSideTex, turretSqTex, aosTex, radioTex].forEach((t) => {
    if (t) disposablesTex.push(t);
  });

  const mats: Record<string, THREE.MeshStandardMaterial> = {
    armor: new THREE.MeshStandardMaterial({
      color: new THREE.Color(livery.baseHex),
      metalness: 0.26,
      roughness: 0.72,
      bumpMap: rhaBump ?? undefined,
      bumpScale: 0.015,
    }),
    armorDark: new THREE.MeshStandardMaterial({
      color: new THREE.Color(livery.darkArmorHex),
      metalness: 0.34,
      roughness: 0.68,
      bumpMap: rhaBump ?? undefined,
      bumpScale: 0.014,
    }),
    fenderDust: new THREE.MeshStandardMaterial({
      color: new THREE.Color(livery.fenderDustHex),
      metalness: 0.2,
      roughness: 0.82,
    }),
    glacisStar: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: glacisTex ?? undefined,
      metalness: 0.22,
      roughness: 0.74,
    }),
    hullSideDecal: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: hullSideTex ?? undefined,
      metalness: 0.24,
      roughness: 0.72,
    }),
    turretSquareDecal: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: turretSqTex ?? undefined,
      metalness: 0.24,
      roughness: 0.72,
    }),
    aos52: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: aosTex ?? undefined,
      metalness: 0.15,
      roughness: 0.62,
    }),
    gunMetal: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3b4039'),
      metalness: 0.76,
      roughness: 0.34,
    }),
    machinedSteel: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#aeb8c4'),
      metalness: 0.9,
      roughness: 0.22,
    }),
    trackSteel: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4a433b'),
      metalness: 0.64,
      roughness: 0.62,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1c1e21'),
      metalness: 0.06,
      roughness: 0.88,
    }),
    woodHandle: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8c5f36'),
      metalness: 0.05,
      roughness: 0.76,
    }),
    // Authentic WWII British interior cream-silver enamel so cutaway innards pop!
    interiorCream: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e2dfd2'),
      metalness: 0.12,
      roughness: 0.56,
    }),
    interiorFloor: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5a5f58'),
      metalness: 0.45,
      roughness: 0.66,
    }),
    // Rolls-Royce Meteor Mk. IVB V12 Engine Materials
    meteorAlloy: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9ea9b5'),
      metalness: 0.82,
      roughness: 0.30,
    }),
    meteorCamCover: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#27313d'),
      metalness: 0.65,
      roughness: 0.36,
    }),
    copperRadiator: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c26e38'),
      metalness: 0.86,
      roughness: 0.28,
    }),
    exhaustHeader: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6b4d3e'),
      metalness: 0.74,
      roughness: 0.48,
    }),
    brassAmmo: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#dfb048'),
      metalness: 0.9,
      roughness: 0.2,
    }),
    seatLeather: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5c3422'),
      metalness: 0.08,
      roughness: 0.74,
    }),
    wirelessFace: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: radioTex ?? undefined,
      emissive: new THREE.Color('#4ade80'),
      emissiveIntensity: 0.24,
      metalness: 0.22,
      roughness: 0.42,
    }),
    glassOptic: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1e3a4c'),
      metalness: 0.18,
      roughness: 0.08,
      transparent: true,
      opacity: 0.72,
    }),
    headlampLens: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fef9c3'),
      emissive: new THREE.Color('#fde047'),
      emissiveIntensity: 1.55,
      roughness: 0.15,
    }),
    muzzleFlash: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fffbeb'),
      emissive: new THREE.Color('#ff8c1a'),
      emissiveIntensity: 5.5,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
    cutEdgeRed: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b91c1c'),
      metalness: 0.35,
      roughness: 0.45,
    }),
    vcMattePbr: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      vertexColors: true,
      metalness: 0.24,
      roughness: 0.72,
      bumpMap: rhaBump ?? undefined,
      bumpScale: 0.014,
    }),
    vcMetalPbr: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      vertexColors: true,
      metalness: 0.82,
      roughness: 0.3,
    }),
  };

  Object.values(mats).forEach((m) => disposablesMat.push(m));
  return mats;
}

/** Builds a positive-determinant watertight hollow cylindrical arc wall (true armor thickness!). */
function buildHollowArcWallGeo(
  outerR: number,
  innerR: number,
  height: number,
  startAng: number,
  endAng: number,
  segs: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, startAng, endAng, false);
  shape.lineTo(Math.cos(endAng) * innerR, Math.sin(endAng) * innerR);
  shape.absarc(0, 0, innerR, endAng, startAng, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: segs,
  });
  geo.rotateX(-Math.PI / 2); // (x_2d -> +X, y_2d -> -Z, depth -> +Y), det = +1
  return geo;
}

/**
 * Adds the complete Rolls-Royce Meteor Mk. IVB 27-Litre 60° V12 engine + twin copper radiators
 * + exhaust manifolds into `batch`, and returns the two spinning fan meshes added to `parent`.
 * When `leftRadiatorCutBatch` is supplied (full-tank cutaway), the left (+X) radiator & fuel cell
 * peel away with the engine deck so the entire 60° V12 bank, cam covers & exhaust stubs shine unobstructed!
 */
function buildMeteorV12Interior(
  batch: ArmorBatcher,
  parent: THREE.Group,
  mats: Record<string, THREE.MeshStandardMaterial>,
  disposablesGeo: THREE.BufferGeometry[],
  centerX: number,
  baseY: number,
  centerZ: number,
  leftRadiatorCutBatch?: ArmorBatcher,
): THREE.Group[] {
  // Cast aluminium lower crankcase & oil sump
  batch.addBox('meteorAlloy', 0.72, 0.36, 1.58, centerX, baseY + 0.22, centerZ);
  // Twin 60° V-bank cylinder blocks + dark wrinkle-finish ROLLS-ROYCE OHC valve covers + machined silver fin strips
  for (const side of [-1, 1]) {
    const tilt = side * 0.52; // 30° from vertical -> 60° included V12 angle!
    batch.addBox('meteorAlloy', 0.30, 0.52, 1.50, centerX + side * 0.29, baseY + 0.60, centerZ, 0, 0, -tilt);
    batch.addBox('meteorCamCover', 0.26, 0.15, 1.52, centerX + side * 0.44, baseY + 0.86, centerZ, 0, 0, -tilt);
    batch.addBox('machinedSteel', 0.08, 0.03, 1.44, centerX + side * 0.48, baseY + 0.94, centerZ, 0, 0, -tilt);
    // 6 individual exhaust stub manifolds per bank
    for (let c = 0; c < 6; c++) {
      const cz = centerZ - 0.58 + c * 0.23;
      batch.addCylinder('exhaustHeader', 0.038, 0.038, 0.34, 8, centerX + side * 0.56, baseY + 0.66, cz, 0, 0, side * 1.15);
    }
    // Collector exhaust pipe running aft to twin rear silencers
    batch.addCylinder('exhaustHeader', 0.058, 0.058, 1.64, 10, centerX + side * 0.68, baseY + 0.58, centerZ - 0.14, Math.PI / 2, 0, 0);
  }
  // Central intake plenum + twin SU carburettors & brass fuel rail
  batch.addBox('meteorAlloy', 0.28, 0.24, 1.28, centerX, baseY + 0.76, centerZ);
  batch.addCylinder('brassAmmo', 0.09, 0.09, 0.28, 12, centerX, baseY + 0.96, centerZ + 0.32);
  batch.addCylinder('brassAmmo', 0.09, 0.09, 0.28, 12, centerX, baseY + 0.96, centerZ - 0.32);
  batch.addCylinder('brassAmmo', 0.025, 0.025, 1.18, 8, centerX, baseY + 0.94, centerZ, Math.PI / 2, 0, 0);
  // Flywheel & forward driveshaft flange toward Merritt-Brown gearbox
  batch.addCylinder('machinedSteel', 0.28, 0.28, 0.16, 16, centerX, baseY + 0.36, centerZ + 0.86, Math.PI / 2, 0, 0);

  // Twin side-flanking Copper Radiators + Armoured Fuel Cells
  for (const side of [-1, 1]) {
    const targetBatch = side === 1 && leftRadiatorCutBatch ? leftRadiatorCutBatch : batch;
    targetBatch.addBox('copperRadiator', 0.24, 0.68, 1.22, centerX + side * 0.90, baseY + 0.48, centerZ - 0.08);
    targetBatch.addBox('armorDark', 0.28, 0.10, 1.26, centerX + side * 0.90, baseY + 0.84, centerZ - 0.08);
    targetBatch.addBox('armorDark', 0.34, 0.62, 0.52, centerX + side * 0.90, baseY + 0.42, centerZ - 1.02);
    // Low cutaway radiator collector sump stays visible on left side so copper detail still gleams without hiding V12!
    if (side === 1 && leftRadiatorCutBatch) {
      batch.addBox('copperRadiator', 0.22, 0.20, 1.16, centerX + 0.90, baseY + 0.16, centerZ - 0.08);
    }
  }

  // Twin animated overhead cooling fans visible through circular rear deck louvres & cutaway (1 mesh per fan!)
  const fanParts: THREE.BufferGeometry[] = [normalizeGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10))];
  for (let b = 0; b < 4; b++) {
    const bg = normalizeGeo(new THREE.BoxGeometry(0.56, 0.018, 0.11));
    bg.rotateX(0.25);
    bg.rotateY((b / 4) * Math.PI);
    fanParts.push(bg);
  }
  const mergedFanGeo = mergeGeometries(fanParts, false)!;
  fanParts.forEach((p) => p.dispose());
  mergedFanGeo.computeBoundingBox();
  mergedFanGeo.computeBoundingSphere();
  disposablesGeo.push(mergedFanGeo);

  const fanGroups: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const fg = new THREE.Group();
    fg.name = `meteor_cooling_fan_${side > 0 ? 'l' : 'r'}`;
    fg.position.set(centerX + side * 0.76, baseY + 0.98, centerZ - 0.12);
    const fanMesh = new THREE.Mesh(mergedFanGeo, mats.brassAmmo);
    fg.add(fanMesh);
    parent.add(fg);
    fanGroups.push(fg);
  }
  return fanGroups;
}

/**
 * Adds the complete British Tiger Turret (horseshoe profile, rear Wireless Set No. 19 bustle,
 * spare track racks, commander's cupola, twin aerials, 17-pounder breech/recoil cradle/barrel,
 * coaxial Besa MG, crew seats, and progressive left-side cutaway cheek/roof) to `turretPivot`.
 */
function buildBritishTigerTurretAssembly(
  turretPivot: THREE.Group,
  cutawayTurretGroup: THREE.Group,
  mats: Record<string, THREE.MeshStandardMaterial>,
  disposablesGeo: THREE.BufferGeometry[],
  isSoftwareGl: boolean,
): {
  gunPivot: THREE.Group;
  recoilGroup: THREE.Group;
  muzzleFlashMesh: THREE.Mesh;
} {
  const staticBatch = new ArmorBatcher();
  const cutBatch = new ArmorBatcher();

  const turH = TIGER_BRITISH_DIMS.turretHeightM; // 0.86 m
  const turW = 2.08;
  const turL = 2.28;

  // Turret ring race & rotating interior fighting floor basket (painted British cream enamel)
  staticBatch.addCylinder('machinedSteel', 0.98, 0.98, 0.08, isSoftwareGl ? 20 : 32, 0, -0.02, 0);
  staticBatch.addCylinder('interiorFloor', 0.88, 0.88, 0.06, isSoftwareGl ? 20 : 28, 0, -0.82, 0);
  // 3 vertical basket stanchions connecting turret ring to rotating floor
  for (const [sx, sz] of [
    [-0.78, -0.32],
    [-0.78, 0.38],
    [0.0, -0.84],
  ]) {
    staticBatch.addCylinder('interiorCream', 0.032, 0.032, 0.80, 8, sx, -0.42, sz);
  }

  // Front turret mantlet collar: Right + Center always solid, Left cheek (+X) in cutaway!
  staticBatch.addBox('armor', turW * 0.78, turH, 0.16, -turW * 0.11, turH * 0.5, turL * 0.5 - 0.08);
  cutBatch.addBox('armor', turW * 0.24, turH, 0.16, turW * 0.38, turH * 0.5, turL * 0.5 - 0.08);
  // Right turret flank (-X) — solid with hollow yellow squadron square decal!
  staticBatch.addBox('armor', 0.12, turH, turL * 0.88, -turW * 0.5 + 0.06, turH * 0.5, -0.08);
  staticBatch.addBox('turretSquareDecal', 0.025, turH * 0.82, turL * 0.72, -turW * 0.5 - 0.008, turH * 0.5, -0.14);

  // TRUE HOLLOW HORSESHOE REAR WALL (0.12 m thick curved RHA armor split cleanly at x = 0!)
  const horseshoeZ = -turL * 0.36;
  const arcSegs = isSoftwareGl ? 10 : 16;
  const rightHorseshoeGeo = buildHollowArcWallGeo(turW * 0.5, turW * 0.5 - 0.12, turH, Math.PI * 0.5, Math.PI, arcSegs);
  staticBatch.add('armor', rightHorseshoeGeo, new THREE.Matrix4().makeTranslation(0, 0, horseshoeZ));
  // British cream-silver interior enamel lining inside right curved wall!
  const rightCreamGeo = buildHollowArcWallGeo(turW * 0.5 - 0.12, turW * 0.5 - 0.15, turH - 0.08, Math.PI * 0.5, Math.PI, arcSegs);
  staticBatch.add('interiorCream', rightCreamGeo, new THREE.Matrix4().makeTranslation(0, 0.04, horseshoeZ));
  // Left-side (+X) curved horseshoe quarter-wall goes into cutawayTurretGroup so it peels completely open!
  const leftHorseshoeGeo = buildHollowArcWallGeo(turW * 0.5, turW * 0.5 - 0.12, turH, 0, Math.PI * 0.5, arcSegs);
  cutBatch.add('armor', leftHorseshoeGeo, new THREE.Matrix4().makeTranslation(0, 0, horseshoeZ));
  // Curved roof caps for right (solid) and left (cutaway) horseshoe rear sections
  const rightCapGeo = buildHollowArcWallGeo(turW * 0.5, 0.02, 0.09, Math.PI * 0.5, Math.PI, arcSegs);
  staticBatch.add('armor', rightCapGeo, new THREE.Matrix4().makeTranslation(0, turH - 0.01, horseshoeZ));
  const leftCapGeo = buildHollowArcWallGeo(turW * 0.5, 0.02, 0.09, 0, Math.PI * 0.5, arcSegs);
  cutBatch.add('armor', leftCapGeo, new THREE.Matrix4().makeTranslation(0, turH - 0.01, horseshoeZ));

  // British Rear Turret Bustle Stowage & Wireless Set No. 19 Radio Box (split right solid, left cutaway lid)
  staticBatch.addBox('armor', 0.82, 0.62, 0.58, -0.25, turH * 0.5 + 0.02, -turL * 0.5 - 0.44);
  cutBatch.addBox('armor', 0.52, 0.62, 0.58, 0.40, turH * 0.5 + 0.02, -turL * 0.5 - 0.44);
  staticBatch.addBox('armorDark', 0.86, 0.06, 0.62, -0.25, turH * 0.5 + 0.34, -turL * 0.5 - 0.44);
  cutBatch.addBox('armorDark', 0.54, 0.06, 0.62, 0.40, turH * 0.5 + 0.34, -turL * 0.5 - 0.44);

  // LEFT TURRET FLANK (+X, faces camera!) & LEFT ROOF HALF -> placed in cutawayTurretGroup!
  cutBatch.addBox('armor', 0.12, turH, turL * 0.66, turW * 0.5 - 0.06, turH * 0.5, 0.22);
  // Prominent Yellow Hollow Squadron Square on left turret cheek (matches screenshot!)
  cutBatch.addBox('turretSquareDecal', 0.025, turH * 0.82, turL * 0.72, turW * 0.5 + 0.008, turH * 0.5, -0.18);
  // Spare Cast Track Links mounted vertically in twin steel brackets on forward left turret cheek (iconic detail in screenshot!)
  for (const tz of [0.34, 0.68]) {
    cutBatch.addBox('armorDark', 0.08, 0.74, 0.24, turW * 0.5 + 0.04, turH * 0.5, tz);
    for (let lk = 0; lk < 4; lk++) {
      cutBatch.addBox('trackSteel', 0.05, 0.14, 0.22, turW * 0.5 + 0.08, 0.16 + lk * 0.18, tz);
    }
  }
  // Cut-edge crimson engineering highlight strip on inner edge of cutaway roof seam & rear vertical cut
  staticBatch.addBox('cutEdgeRed', 0.035, 0.07, turL * 0.94, 0.02, turH + 0.02, -0.06);
  staticBatch.addBox('cutEdgeRed', 0.04, turH, 0.08, 0.02, turH * 0.5, horseshoeZ - turW * 0.5 + 0.06);

  // Turret Roof: Right half always solid (supports Commander's Cupola & twin aerials), Left half in cutawayTurretGroup!
  staticBatch.addBox('armor', turW * 0.52, 0.09, turL * 0.76, -turW * 0.25, turH + 0.03, 0.18);
  cutBatch.addBox('armor', turW * 0.50, 0.09, turL * 0.76, turW * 0.25, turH + 0.03, 0.18);

  // British All-Round Vision Commander's Cupola (on right-rear roof, matches screenshot!)
  staticBatch.addCylinder('armorDark', 0.36, 0.39, 0.20, 16, -0.44, turH + 0.16, -0.46);
  staticBatch.addCylinder('armor', 0.34, 0.34, 0.06, 16, -0.44, turH + 0.28, -0.46);
  // 6 armored periscope prism blocks around cupola rim
  for (let p = 0; p < 6; p++) {
    const a = (p / 6) * Math.PI * 2;
    staticBatch.addBox('glassOptic', 0.09, 0.06, 0.05, -0.44 + Math.cos(a) * 0.35, turH + 0.20, -0.46 + Math.sin(a) * 0.35, 0, -a, 0);
  }
  // 2-inch Bomb Thrower / Smoke Discharger & Roof Ventilator Dome
  staticBatch.addCylinder('gunMetal', 0.055, 0.055, 0.22, 10, -0.62, turH + 0.16, 0.48, 0.42, 0, 0.25);
  staticBatch.addCylinder('armorDark', 0.14, 0.16, 0.09, 12, -0.14, turH + 0.10, 0.44);
  // Twin tall British Wireless No. 19 whip aerials mounted atop rear turret
  staticBatch.addCylinder('rubber', 0.035, 0.045, 0.16, 8, -0.52, turH + 0.14, -1.04);
  staticBatch.addCylinder('machinedSteel', 0.008, 0.014, 1.55, 6, -0.52, turH + 0.96, -1.04);
  cutBatch.addCylinder('rubber', 0.035, 0.045, 0.16, 8, 0.34, turH + 0.14, -1.08);
  cutBatch.addCylinder('machinedSteel', 0.008, 0.012, 1.18, 6, 0.34, turH + 0.78, -1.08);

  // ============================================================================
  // TURRET INTERIOR ANATOMY (Cream Enamel + Wireless No. 19 + Crew + Ready Rack)
  // ============================================================================
  // Interior cream lining on solid right/rear turret walls
  staticBatch.addBox('interiorCream', 0.04, turH - 0.08, turL * 0.82, -turW * 0.5 + 0.15, turH * 0.5, -0.08);
  // Wireless Set No. 19 Mk. III mounted on rear turret bulkhead facing forward into turret!
  staticBatch.addBox('armorDark', 0.74, 0.34, 0.36, -0.10, turH * 0.62, -0.84);
  staticBatch.addBox('wirelessFace', 0.70, 0.30, 0.03, -0.10, turH * 0.62, -0.65);
  // Commander's padded leather seat (-X rear), Gunner's seat (-X front), Loader's folding seat (+X)
  staticBatch.addBox('seatLeather', 0.36, 0.09, 0.36, -0.52, -0.22, -0.44);
  staticBatch.addBox('seatLeather', 0.36, 0.38, 0.08, -0.52, -0.02, -0.60);
  staticBatch.addBox('seatLeather', 0.36, 0.09, 0.36, -0.52, -0.34, 0.24);
  staticBatch.addBox('seatLeather', 0.32, 0.08, 0.32, 0.56, -0.32, -0.12);
  // Gunner's No. 43 telescope sight + traverse & elevation brass handwheels
  staticBatch.addCylinder('machinedSteel', 0.035, 0.035, 0.42, 8, -0.44, 0.46, 0.68, Math.PI / 2, 0, 0);
  staticBatch.addCylinder('brassAmmo', 0.11, 0.11, 0.03, 12, -0.42, 0.16, 0.64, 0, 0, Math.PI / 2);
  staticBatch.addCylinder('brassAmmo', 0.10, 0.10, 0.03, 12, -0.30, 0.28, 0.56, Math.PI / 2, 0, 0);

  // Ready-Use Turret 17-Pounder Brass Shell Rack (8 gleaming upright rounds inside turret basket!)
  staticBatch.addBox('interiorCream', 0.66, 0.18, 0.24, 0.05, -0.66, -0.58);
  const shellGeo = build17PdrShellGeo();
  shellGeo.rotateX(-Math.PI / 2); // stand upright
  for (let s = 0; s < 6; s++) {
    const m = new THREE.Matrix4().makeTranslation(-0.22 + s * 0.12, -0.32, -0.58);
    staticBatch.add('brassAmmo', shellGeo.clone(), m);
  }
  shellGeo.dispose();

  staticBatch.flush(turretPivot, mats, disposablesGeo, 'tiger_turret');
  cutBatch.flush(cutawayTurretGroup, mats, disposablesGeo, 'tiger_turret_cut');

  // ============================================================================
  // ORDNANCE QF 17-POUNDER (76.2 mm L/55) ELEVATION & RECOIL ASSEMBLY
  // ============================================================================
  const gunPivot = new THREE.Group();
  gunPivot.name = 'tiger_17pdr_gun_pivot';
  gunPivot.position.set(0, 0.44, 0.96);
  turretPivot.add(gunPivot);

  // Heavy external Tiger-pattern mantlet with trunnion bosses & coaxial 7.92mm Besa MG barrel
  const mantletBatch = new ArmorBatcher();
  mantletBatch.addBox('armor', 1.56, 0.58, 0.34, 0, 0, 0.12);
  mantletBatch.addCylinder('armorDark', 0.24, 0.28, 0.42, 16, 0, 0, 0.36, Math.PI / 2, 0, 0);
  // Coaxial 7.92mm Besa MG armoured jacket + internal receiver
  mantletBatch.addCylinder('gunMetal', 0.032, 0.036, 0.52, 10, -0.38, -0.02, 0.36, Math.PI / 2, 0, 0);
  mantletBatch.addBox('gunMetal', 0.10, 0.14, 0.54, -0.38, -0.02, -0.26);
  // Hydropneumatic Recoil Recuperator Cradle (stays fixed to trunnions while barrel + breech slide back!)
  mantletBatch.addBox('armorDark', 0.38, 0.18, 1.08, 0, -0.14, -0.32);
  mantletBatch.addCylinder('machinedSteel', 0.055, 0.055, 0.96, 10, -0.14, -0.14, -0.26, Math.PI / 2, 0, 0);
  mantletBatch.addCylinder('machinedSteel', 0.055, 0.055, 0.96, 10, 0.14, -0.14, -0.26, Math.PI / 2, 0, 0);
  mantletBatch.flush(gunPivot, mats, disposablesGeo, 'tiger_mantlet');

  // Recoiling Group: 17-pdr Tapered Barrel + Twin-Baffle British Muzzle Brake + Internal Sliding-Wedge Breech Block!
  const recoilGroup = new THREE.Group();
  recoilGroup.name = 'tiger_17pdr_recoil_group';
  gunPivot.add(recoilGroup);

  const gunBatch = new ArmorBatcher();
  // Heavy stepped British 17-pounder 76.2 mm L/55 barrel (4.22 m total length!)
  gunBatch.addCylinder('armor', 0.115, 0.145, 1.15, 18, 0, 0, 0.98, Math.PI / 2, 0, 0);
  gunBatch.addCylinder('armor', 0.088, 0.112, 1.65, 18, 0, 0, 2.32, Math.PI / 2, 0, 0);
  gunBatch.addCylinder('armor', 0.072, 0.086, 1.08, 18, 0, 0, 3.64, Math.PI / 2, 0, 0);

  // Iconic British QF 17-Pounder Twin-Baffle Rectangular-Oval Muzzle Brake (with twin circular blast ports!)
  const mbZ = 4.34;
  gunBatch.addBox('armorDark', 0.24, 0.24, 0.44, 0, 0, mbZ);
  gunBatch.addCylinder('armor', 0.11, 0.11, 0.46, 14, 0, 0, mbZ, Math.PI / 2, 0, 0);
  // Twin recessed circular baffle bores on left & right faces + dark muzzle bore
  for (const pz of [mbZ - 0.10, mbZ + 0.10]) {
    gunBatch.addCylinder('rubber', 0.068, 0.068, 0.255, 12, 0, 0, pz, 0, 0, Math.PI / 2);
  }
  gunBatch.addCylinder('rubber', 0.048, 0.048, 0.06, 12, 0, 0, mbZ + 0.21, Math.PI / 2, 0, 0);

  // Internal 17-Pounder Horizontal Sliding-Wedge Breech Block + Brass Breech Guard + Recoil Guard!
  gunBatch.addBox('machinedSteel', 0.34, 0.34, 0.46, 0, 0.02, -0.78);
  gunBatch.addBox('gunMetal', 0.28, 0.24, 0.14, 0, 0.02, -1.04);
  gunBatch.addBox('brassAmmo', 0.08, 0.26, 0.32, 0.20, 0.02, -0.76); // breech operating lever block
  // Curved protective steel breech guard tray catching ejected brass casings
  gunBatch.addBox('interiorCream', 0.34, 0.04, 0.56, 0, -0.18, -1.14);
  gunBatch.addBox('interiorCream', 0.04, 0.34, 0.54, 0.20, -0.02, -1.14);
  gunBatch.flush(recoilGroup, mats, disposablesGeo, 'tiger_17pdr_gun');

  // Attached multi-plume 17-pounder muzzle blast (core fireball + forward lance + twin side-baffle brake jets!)
  const flashCore = normalizeGeo(new THREE.SphereGeometry(0.18, 10, 8));
  flashCore.scale(1.0, 1.0, 1.5);
  flashCore.translate(0, 0, mbZ + 0.30);
  const flashForward = normalizeGeo(new THREE.ConeGeometry(0.19, 0.88, 10));
  flashForward.rotateX(Math.PI / 2); // base seated at muzzle, tip forward along +Z
  flashForward.translate(0, 0, mbZ + 0.68);
  const flashPortL = normalizeGeo(new THREE.ConeGeometry(0.14, 0.62, 8));
  flashPortL.rotateZ(-Math.PI / 2); // shoots outward +X from left twin baffle!
  flashPortL.translate(0.42, 0, mbZ);
  const flashPortR = normalizeGeo(new THREE.ConeGeometry(0.14, 0.62, 8));
  flashPortR.rotateZ(Math.PI / 2); // shoots outward -X from right twin baffle!
  flashPortR.translate(-0.42, 0, mbZ);
  const flashGeo = mergeGeometries([flashCore, flashForward, flashPortL, flashPortR], false)!;
  flashCore.dispose();
  flashForward.dispose();
  flashPortL.dispose();
  flashPortR.dispose();
  disposablesGeo.push(flashGeo);
  const muzzleFlashMesh = new THREE.Mesh(flashGeo, mats.muzzleFlash);
  muzzleFlashMesh.name = 'tiger_17pdr_muzzle_flash';
  muzzleFlashMesh.visible = false;
  muzzleFlashMesh.userData.ignoreCollider = true;
  recoilGroup.add(muzzleFlashMesh);

  return { gunPivot, recoilGroup, muzzleFlashMesh };
}

// ============================================================================
// MAIN GENERATOR: COMPLETE BRITISH-BUILT TIGER I ("DAUNTLESS" T.352617)
// ============================================================================

export function generateBritishTigerTank(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const gp = recipe.geometryParams;
  const liveryId = resolveBritishTigerLivery(gp.livery);
  const livery = BRITISH_TIGER_LIVERIES[liveryId];
  const initCutawayPct = Math.max(0, Math.min(100, gp.cutawayPct ?? (liveryId === 'cutaway_museum' ? 100 : 0)));
  const initTurretDeg = Math.max(-180, Math.min(180, gp.turretDeg ?? 0));
  const initGunDeg = Math.max(TIGER_BRITISH_DIMS.minGunDeg, Math.min(TIGER_BRITISH_DIMS.maxGunDeg, gp.gunDeg ?? 0));

  const root = new THREE.Group();
  root.name = 'tank_tiger_british_root';
  const tankGroup = new THREE.Group();
  tankGroup.name = 'tank_tiger_british_body';
  root.add(tankGroup);

  const disposablesGeo: THREE.BufferGeometry[] = [];
  const disposablesMat: THREE.Material[] = [];
  const disposablesTex: THREE.Texture[] = [];

  const mats = createBritishTigerMaterials(livery, recipe.seed, disposablesMat, disposablesTex);

  // Separate hierarchical groups for progressive left-side cutaway (0..100%) and turret/gun animation!
  const cutawayFenderGroup = new THREE.Group();
  cutawayFenderGroup.name = 'tiger_cutaway_fender_l';
  const cutawayHullSideGroup = new THREE.Group();
  cutawayHullSideGroup.name = 'tiger_cutaway_hull_l';
  const cutawayEngineDeckGroup = new THREE.Group();
  cutawayEngineDeckGroup.name = 'tiger_cutaway_engine_deck_l';
  tankGroup.add(cutawayFenderGroup, cutawayHullSideGroup, cutawayEngineDeckGroup);

  const hullBatch = new ArmorBatcher();
  const fenderCutBatch = new ArmorBatcher();
  const hullCutBatch = new ArmorBatcher();
  const engineDeckCutBatch = new ArmorBatcher();

  const H = TIGER_BRITISH_DIMS;
  const hullHalfL = H.hullLengthM * 0.5; // 3.14 m
  const coreW = H.hullCoreWidthM; // 2.24 m
  const sponsonW = H.hullWidthM; // 3.56 m
  const botY = H.hullBottomY; // 0.44 m
  const topY = H.hullTopY; // 1.72 m
  const sponsonFloorY = 1.18;

  // ============================================================================
  // 1. LOWER HULL TUB, FRONT GLACIS, REAR ARMOUR & SOLID RIGHT SIDE (-X)
  // ============================================================================
  // Belly floor plate & interior deck
  hullBatch.addBox('armorDark', coreW, 0.12, H.hullLengthM - 0.36, 0, botY + 0.06, -0.04);
  hullBatch.addBox('interiorFloor', coreW - 0.16, 0.05, H.hullLengthM - 0.62, 0, botY + 0.14, -0.04);
  // Lower vertical hull sides (inside tracks)
  hullBatch.addBox('armorDark', 0.12, 0.78, H.hullLengthM - 0.48, -coreW * 0.5 + 0.06, botY + 0.46, -0.06);
  hullBatch.addBox('armorDark', 0.12, 0.52, H.hullLengthM - 0.48, coreW * 0.5 - 0.06, botY + 0.32, -0.06);
  // Sloped lower front nose glacis (100 mm RHA) + tow clevises
  hullBatch.addBox('armor', coreW, 0.58, 0.14, 0, botY + 0.32, hullHalfL - 0.16, 0.38, 0, 0);
  for (const tx of [-0.74, 0.74]) {
    hullBatch.addBox('armorDark', 0.12, 0.24, 0.34, tx, botY + 0.56, hullHalfL + 0.06);
    hullBatch.addCylinder('machinedSteel', 0.04, 0.04, 0.18, 8, tx, botY + 0.56, hullHalfL + 0.18, 0, 0, Math.PI / 2);
  }
  // Upper sloped front glacis deck WITH painted Allied 5-point Star-in-Circle!
  hullBatch.addBox('armor', sponsonW - 0.18, 0.12, 1.38, 0, 1.24, hullHalfL - 0.82, 0.19, 0, 0);
  hullBatch.addBox('glacisStar', 1.56, 0.025, 1.24, 0, 1.315, hullHalfL - 0.82, 0.19, 0, 0);

  // Vertical 100 mm Tiger I Driver's Front Superstructure Plate (faces +Z!)
  const frontWallZ = hullHalfL - 1.48; // +1.66 m
  hullBatch.addBox('armor', sponsonW - 0.16, 0.54, 0.14, 0, 1.47, frontWallZ);
  // Right-Hand Driver's Armoured Visor Slit (-X side, matching reference screenshot!)
  hullBatch.addBox('armorDark', 0.56, 0.20, 0.18, -0.66, 1.50, frontWallZ + 0.08);
  hullBatch.addBox('glassOptic', 0.38, 0.06, 0.06, -0.66, 1.50, frontWallZ + 0.16);
  // Left-Hand Bow 7.92mm Besa Machine Gun Kugelblende Ball Mount (+X side, matching screenshot!)
  hullBatch.addCylinder('armorDark', 0.20, 0.22, 0.18, 16, 0.66, 1.48, frontWallZ + 0.08, Math.PI / 2, 0, 0);
  hullBatch.addCylinder('gunMetal', 0.030, 0.034, 0.36, 10, 0.66, 1.48, frontWallZ + 0.26, Math.PI / 2, 0, 0);

  // Solid Right Sponson Wall (-X) & Sponson Floor + Full Decal Stencils
  hullBatch.addBox('armor', 0.68, 0.08, H.hullLengthM - 1.54, -(coreW * 0.5 + 0.32), sponsonFloorY, -0.74);
  hullBatch.addBox('armor', 0.10, 0.56, H.hullLengthM - 1.54, -sponsonW * 0.5 + 0.08, 1.46, -0.74);
  hullBatch.addBox('hullSideDecal', 0.024, 0.50, H.hullLengthM - 1.62, -sponsonW * 0.5 + 0.02, 1.46, -0.74);
  // Rear Engine Bulkhead Plate (-Z) + Twin British Armoured Exhaust Silencers & Rear Stowage
  hullBatch.addBox('armor', sponsonW - 0.16, 1.24, 0.14, 0, 1.10, -hullHalfL + 0.08);
  for (const ex of [-0.54, 0.54]) {
    hullBatch.addCylinder('exhaustHeader', 0.13, 0.13, 0.88, 14, ex, 1.18, -hullHalfL - 0.14);
    hullBatch.addBox('armorDark', 0.34, 0.84, 0.26, ex, 1.18, -hullHalfL - 0.12);
  }
  hullBatch.addBox('armorDark', 0.66, 0.34, 0.28, -1.16, 1.38, -hullHalfL - 0.14);
  hullBatch.addBox('armorDark', 0.66, 0.34, 0.28, 1.16, 1.38, -hullHalfL - 0.14);

  // Hull Roof Deck: Solid Right Half (-X) + Center Turret Collar; Left Half (+X) in Cutaway Groups!
  hullBatch.addBox('armor', sponsonW * 0.52, 0.08, 3.04, -sponsonW * 0.24, topY, 0.16);
  hullBatch.addBox('armor', sponsonW * 0.52, 0.08, 1.88, -sponsonW * 0.24, topY - 0.03, -2.24);
  // Recessed circular engine radiator grille on right deck (-X) with louver bars!
  hullBatch.addCylinder('armorDark', 0.56, 0.58, 0.10, 20, -0.82, topY + 0.02, -2.18);
  for (let lb = -3; lb <= 3; lb++) {
    hullBatch.addBox('gunMetal', 0.88, 0.04, 0.05, -0.82, topY + 0.06, -2.18 + lb * 0.13);
  }
  // Right-side Driver's Circular Roof Hatch & Periscope Hood
  hullBatch.addCylinder('armorDark', 0.28, 0.28, 0.08, 16, -0.68, topY + 0.05, 1.24);
  // Right Mudguard / Track Fender (-X, always solid!) + Iconic Red Arm-of-Service "52" Square!
  hullBatch.addBox('fenderDust', 0.72, 0.06, H.hullLengthM + 0.18, -H.trackCenterX, 1.18, 0.0);
  hullBatch.addBox('fenderDust', 0.72, 0.34, 0.06, -H.trackCenterX, 1.04, hullHalfL + 0.16, -0.52, 0, 0);
  hullBatch.addBox('aos52', 0.26, 0.24, 0.03, -H.trackCenterX - 0.06, 1.05, hullHalfL + 0.22, -0.52, 0, 0);
  // Right British WD Armored Headlamp on front fender
  hullBatch.addCylinder('armorDark', 0.095, 0.105, 0.18, 12, -1.16, 1.38, hullHalfL - 0.34, Math.PI / 2, 0, 0);
  hullBatch.addCylinder('headlampLens', 0.075, 0.075, 0.03, 12, -1.16, 1.38, hullHalfL - 0.24, Math.PI / 2, 0, 0);

  // ============================================================================
  // 2. REMOVABLE LEFT-SIDE CUTAWAY ARMOUR (+X, FACES CAMERA!)
  // ============================================================================
  // Layer A: Left Track Mudguard/Fender + Front Flap + WD Headlamp + Pioneer Tools (fenderCutBatch)
  fenderCutBatch.addBox('fenderDust', 0.72, 0.06, H.hullLengthM + 0.18, H.trackCenterX, 1.18, 0.0);
  fenderCutBatch.addBox('fenderDust', 0.72, 0.34, 0.06, H.trackCenterX, 1.04, hullHalfL + 0.16, -0.52, 0, 0);
  fenderCutBatch.addBox('fenderDust', 0.05, 0.22, H.hullLengthM - 0.65, H.trackCenterX + 0.35, 1.08, -0.05);
  // Left WD Armored Headlamp
  fenderCutBatch.addCylinder('armorDark', 0.095, 0.105, 0.18, 12, 1.16, 1.38, hullHalfL - 0.34, Math.PI / 2, 0, 0);
  fenderCutBatch.addCylinder('headlampLens', 0.075, 0.075, 0.03, 12, 1.16, 1.38, hullHalfL - 0.24, Math.PI / 2, 0, 0);
  // Tow cable along upper hull lip & wooden-handled pickaxe positioned cleanly forward of "T.352617" & "DAUNTLESS"!
  fenderCutBatch.addCylinder('woodHandle', 0.024, 0.024, 1.06, 8, sponsonW * 0.5 + 0.05, 1.38, 0.62, Math.PI / 2, 0, 0);
  fenderCutBatch.addBox('gunMetal', 0.05, 0.14, 0.34, sponsonW * 0.5 + 0.06, 1.38, 1.18);
  fenderCutBatch.addCylinder('machinedSteel', 0.020, 0.020, 2.55, 8, sponsonW * 0.5 + 0.04, 1.66, -0.35, Math.PI / 2, 0, 0);

  // Layer B: Left Hull Sponson Wall ("T.352617" + "DAUNTLESS") & Forward Left Roof Deck (hullCutBatch)
  hullCutBatch.addBox('armor', 0.10, 0.56, H.hullLengthM - 1.54, sponsonW * 0.5 - 0.08, 1.46, -0.74);
  hullCutBatch.addBox('hullSideDecal', 0.024, 0.50, H.hullLengthM - 1.62, sponsonW * 0.5 - 0.02, 1.46, -0.74);
  hullCutBatch.addBox('armor', sponsonW * 0.48, 0.08, 3.04, sponsonW * 0.24, topY, 0.16);
  hullCutBatch.addCylinder('armorDark', 0.28, 0.28, 0.08, 16, 0.68, topY + 0.05, 1.24);

  // Layer C: Left Rear Engine Deck & Circular Radiator Louvre (engineDeckCutBatch)
  engineDeckCutBatch.addBox('armor', sponsonW * 0.48, 0.08, 1.88, sponsonW * 0.24, topY - 0.03, -2.24);
  engineDeckCutBatch.addCylinder('armorDark', 0.56, 0.58, 0.10, 20, 0.82, topY + 0.02, -2.18);
  for (let lb = -3; lb <= 3; lb++) {
    engineDeckCutBatch.addBox('gunMetal', 0.88, 0.04, 0.05, 0.82, topY + 0.06, -2.18 + lb * 0.13);
  }

  // ============================================================================
  // 3. COMPLETE WALK-IN / CUTAWAY BRITISH HULL INTERIOR!
  // ============================================================================
  // Interior British Cream-Silver Enamel Firewall Bulkhead separating fighting compartment from Meteor V12!
  hullBatch.addBox('interiorCream', coreW - 0.12, 1.18, 0.12, 0, botY + 0.72, -1.24);
  hullBatch.addBox('interiorCream', 0.05, 1.12, 2.75, -coreW * 0.5 + 0.15, botY + 0.72, 0.22);
  // Crimson cutaway section paint edge along left hull deck border
  hullBatch.addBox('cutEdgeRed', 0.03, 0.06, H.hullLengthM - 1.56, 0.01, topY + 0.01, -0.74);

  // FORWARD DRIVER & BOW GUNNER STATION + MERRITT-BROWN Z51R TRIPLE-DIFFERENTIAL GEARBOX!
  // Merritt-Brown Z51R Gearbox cast housing right up front between driver and bow gunner
  hullBatch.addBox('meteorAlloy', 0.72, 0.56, 0.86, 0, botY + 0.44, 2.28);
  hullBatch.addCylinder('machinedSteel', 0.14, 0.14, 2.26, 12, 0, botY + 0.44, 2.52, 0, 0, Math.PI / 2); // final drive cross-shaft!
  hullBatch.addBox('meteorCamCover', 0.56, 0.12, 0.68, 0, botY + 0.75, 2.28);
  // Driver's padded leather seat (-X), twin steering tillers, gear lever & instrument binnacle
  hullBatch.addBox('seatLeather', 0.44, 0.12, 0.44, -0.66, botY + 0.38, 1.38);
  hullBatch.addBox('seatLeather', 0.44, 0.52, 0.10, -0.66, botY + 0.66, 1.16);
  hullBatch.addCylinder('machinedSteel', 0.022, 0.022, 0.54, 8, -0.52, botY + 0.58, 1.78, -0.26, 0, 0);
  hullBatch.addCylinder('machinedSteel', 0.022, 0.022, 0.54, 8, -0.80, botY + 0.58, 1.78, -0.26, 0, 0);
  hullBatch.addBox('wirelessFace', 0.42, 0.18, 0.08, -0.66, botY + 0.92, 1.86);
  // Bow Gunner's seat (+X) + internal 7.92mm Besa MG breech & ammo drum
  hullBatch.addBox('seatLeather', 0.42, 0.12, 0.42, 0.66, botY + 0.38, 1.24);
  hullBatch.addBox('seatLeather', 0.42, 0.48, 0.10, 0.66, botY + 0.62, 1.02);
  hullBatch.addBox('gunMetal', 0.14, 0.18, 0.56, 0.66, 1.42, frontWallZ - 0.32);

  // LEFT & RIGHT SPONSON ARMOURED 17-POUNDER AMMUNITION BINS (28 visible brass rounds via InstancedMesh!)
  hullBatch.addBox('interiorCream', 0.58, 0.10, 2.16, 1.28, sponsonFloorY + 0.04, -0.08);
  hullBatch.addBox('armorDark', 0.58, 0.38, 0.08, 1.28, sponsonFloorY + 0.24, 0.98);
  hullBatch.addBox('armorDark', 0.58, 0.38, 0.08, 1.28, sponsonFloorY + 0.24, -1.14);

  const sponsonShellMatrices: THREE.Matrix4[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 10; col++) {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(1.18 + row * 0.14, sponsonFloorY + 0.18 + row * 0.13, -0.92 + col * 0.19),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)),
        new THREE.Vector3(0.86, 0.86, 0.86),
      );
      sponsonShellMatrices.push(m);
    }
  }
  const ammoShellGeo = build17PdrShellGeo();
  disposablesGeo.push(ammoShellGeo);
  const ammoInst = new THREE.InstancedMesh(ammoShellGeo, mats.brassAmmo, sponsonShellMatrices.length);
  ammoInst.name = 'tiger_hull_17pdr_ammo_rack';
  ammoInst.castShadow = true;
  sponsonShellMatrices.forEach((m, idx) => ammoInst.setMatrixAt(idx, m));
  ammoInst.instanceMatrix.needsUpdate = true;
  ammoInst.computeBoundingBox();
  ammoInst.computeBoundingSphere();
  tankGroup.add(ammoInst);

  // REAR ENGINE BAY: ROLLS-ROYCE METEOR Mk. IVB 27-LITRE V12 + TWIN RADIATORS + COOLING FANS!
  const engineBayGroup = new THREE.Group();
  engineBayGroup.name = 'tiger_meteor_v12_bay';
  tankGroup.add(engineBayGroup);
  const engineBatch = new ArmorBatcher();
  const coolingFanGroups = buildMeteorV12Interior(
    engineBatch,
    engineBayGroup,
    mats,
    disposablesGeo,
    0,
    botY + 0.16,
    -2.16,
    engineDeckCutBatch,
  );
  engineBatch.flush(engineBayGroup, mats, disposablesGeo, 'tiger_meteor_v12');

  // Christie internal coil spring suspension housings along lower hull sides
  const wheelZs = [1.96, 0.98, 0.0, -0.98, -1.96];
  for (const side of [-1, 1]) {
    for (const wz of wheelZs) {
      hullBatch.addBox('armorDark', 0.24, 0.16, 0.22, side * (coreW * 0.5 + 0.06), 0.56, wz);
      hullBatch.addCylinder('machinedSteel', 0.075, 0.075, 0.44, 10, side * (coreW * 0.5 - 0.14), 0.78, wz);
    }
  }

  hullBatch.flush(tankGroup, mats, disposablesGeo, 'tiger_hull');
  fenderCutBatch.flush(cutawayFenderGroup, mats, disposablesGeo, 'tiger_fender_cut');
  hullCutBatch.flush(cutawayHullSideGroup, mats, disposablesGeo, 'tiger_hull_cut');
  engineDeckCutBatch.flush(cutawayEngineDeckGroup, mats, disposablesGeo, 'tiger_engine_cut');

  // ============================================================================
  // 4. CHRISTIE 5-WHEEL RUNNING GEAR + SPROCKETS + LIVE ARTICULATED TRACK BELTS!
  // ============================================================================
  const wheelGeo = buildChristieRoadWheelGeo(H.roadWheelRadiusM, isSoftwareGl);
  const sprocketGeo = buildDriveSprocketGeo(H.sprocketRadiusM);
  const idlerGeo = buildChristieRoadWheelGeo(H.idlerRadiusM, isSoftwareGl);
  const trackLinkGeo = buildTrackLinkGeo(H.trackWidthM);
  disposablesGeo.push(wheelGeo, sprocketGeo, idlerGeo, trackLinkGeo);

  // 10 Christie road wheels (5 per side) — InstancedMesh (1 draw call!)
  const roadWheelsInst = new THREE.InstancedMesh(wheelGeo, mats.armor, 10);
  roadWheelsInst.name = 'tiger_christie_road_wheels';
  roadWheelsInst.castShadow = true;
  roadWheelsInst.receiveShadow = true;
  tankGroup.add(roadWheelsInst);

  // Outer rubber tire rings so rubber vs olive-drab dish has crisp material contrast!
  const tireBandGeo = new THREE.TorusGeometry(H.roadWheelRadiusM - 0.032, 0.042, 8, isSoftwareGl ? 18 : 28);
  tireBandGeo.rotateY(Math.PI / 2);
  disposablesGeo.push(tireBandGeo);
  const roadTiresInst = new THREE.InstancedMesh(tireBandGeo, mats.rubber, 20);
  roadTiresInst.name = 'tiger_christie_rubber_tires';
  tankGroup.add(roadTiresInst);

  // 2 Front toothed drive sprockets (+Z) & 2 Rear tension idlers (-Z)
  const sprocketMeshes: THREE.Mesh[] = [];
  const idlerMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const sm = new THREE.Mesh(sprocketGeo, mats.armorDark);
    sm.position.set(side * H.trackCenterX, 0.72, 2.66);
    sm.castShadow = true;
    tankGroup.add(sm);
    sprocketMeshes.push(sm);

    const im = new THREE.Mesh(idlerGeo, mats.armorDark);
    im.position.set(side * H.trackCenterX, 0.72, -2.66);
    im.castShadow = true;
    tankGroup.add(im);
    idlerMeshes.push(im);
  }

  // 168 Articulated Cast-Steel Track Links (84 left + 84 right) in 1 single InstancedMesh!
  const linksPerSide = H.trackLinkCount;
  const tracksInst = new THREE.InstancedMesh(trackLinkGeo, mats.trackSteel, linksPerSide * 2);
  tracksInst.name = 'tiger_articulated_tracks';
  tracksInst.castShadow = true;
  tracksInst.receiveShadow = true;
  tankGroup.add(tracksInst);

  // ============================================================================
  // 5. ROTATING TURRET & QF 17-POUNDER ELEVATION/RECOIL RIG
  // ============================================================================
  const turretPivot = new THREE.Group();
  turretPivot.name = 'tiger_turret_pivot';
  turretPivot.position.set(0, H.turretRingY, 0.14);
  tankGroup.add(turretPivot);

  const cutawayTurretGroup = new THREE.Group();
  cutawayTurretGroup.name = 'tiger_cutaway_turret_l';
  turretPivot.add(cutawayTurretGroup);

  const { gunPivot, recoilGroup, muzzleFlashMesh } = buildBritishTigerTurretAssembly(
    turretPivot,
    cutawayTurretGroup,
    mats,
    disposablesGeo,
    isSoftwareGl,
  );

  // Tag interactive parts for 3D click inspection
  tagInteractivePart(turretPivot, {
    partId: 'tiger_turret_qf17pdr',
    label: 'British Tiger Turret & QF 17-Pounder',
    roleSummary: 'Horseshoe 100 mm turret re-armed with Ordnance QF 17-pdr (76.2 mm L/55), twin-baffle muzzle brake, coaxial Besa MG & Wireless Set No. 19.',
    materialSpec: 'Rolled Homogeneous Armour (SCC 15 Olive Drab) + Cream Interior Enamel',
    loadOrRatingSpec: 'APDS 1,204 m/s · 208 mm RHA @ 1,000 m · 360° Traverse',
    proceduralGeometryNote: 'Interactive rotating turret with recoil-damped breech & progressive left cutaway.',
    realWorldMechanismNote: 'Click in viewport to fire the QF 17-pounder with live recoil & breech kick.',
    joint: {
      jointId: 'tiger_17pdr_fire',
      kind: 'slide',
      axis: [0, 0, -1],
      pivotLocal: [0, 0.44, 0.96],
      minLimit: 0,
      maxLimit: 0.34,
      currentValue: 0,
      dispatchActionId: 'fire_17pdr',
      actionLabel: 'Fire QF 17-Pounder',
    },
  });

  // ============================================================================
  // 6. INITIAL WHEEL/TRACK POSE BEFORE PRECISE GROUNDING AT y = 0, x = 0, z = 0
  // ============================================================================
  const tempMat = new THREE.Matrix4();
  const tempPos = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const tempScale = new THREE.Vector3(1, 1, 1);
  const xAxis = new THREE.Vector3(1, 0, 0);

  const updateTracksAndWheels = (trackPhase01: number, wheelAngleRad: number): void => {
    // Update 10 Christie road wheels + 20 rubber tire bands
    tempQuat.setFromAxisAngle(xAxis, wheelAngleRad);
    let wIdx = 0;
    let tIdx = 0;
    for (const side of [-1, 1]) {
      for (const wz of wheelZs) {
        tempPos.set(side * H.trackCenterX, H.roadWheelRadiusM + 0.045, wz);
        tempMat.compose(tempPos, tempQuat, tempScale);
        roadWheelsInst.setMatrixAt(wIdx++, tempMat);

        for (const ox of [-0.085, 0.085]) {
          tempPos.set(side * H.trackCenterX + ox, H.roadWheelRadiusM + 0.045, wz);
          tempMat.compose(tempPos, tempQuat, tempScale);
          roadTiresInst.setMatrixAt(tIdx++, tempMat);
        }
      }
    }
    roadWheelsInst.instanceMatrix.needsUpdate = true;
    roadTiresInst.instanceMatrix.needsUpdate = true;

    sprocketMeshes.forEach((m) => {
      m.rotation.x = wheelAngleRad * (H.roadWheelRadiusM / H.sprocketRadiusM);
    });
    idlerMeshes.forEach((m) => {
      m.rotation.x = wheelAngleRad * (H.roadWheelRadiusM / H.idlerRadiusM);
    });

    // Update 168 articulated steel track links along exact closed track loop
    let linkIdx = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < linksPerSide; i++) {
        const s01 = (i / linksPerSide + trackPhase01) % 1;
        const sample = sampleTrackLoopPoint(s01);
        tempPos.set(side * H.trackCenterX, sample.y, sample.z);
        tempQuat.setFromAxisAngle(xAxis, sample.pitchRad);
        tempMat.compose(tempPos, tempQuat, tempScale);
        tracksInst.setMatrixAt(linkIdx++, tempMat);
      }
    }
    tracksInst.instanceMatrix.needsUpdate = true;
  };

  updateTracksAndWheels(0, 0);
  roadWheelsInst.computeBoundingBox();
  roadWheelsInst.computeBoundingSphere();
  roadTiresInst.computeBoundingBox();
  roadTiresInst.computeBoundingSphere();
  tracksInst.computeBoundingBox();
  tracksInst.computeBoundingSphere();

  // ============================================================================
  // 7. LIVE SIMULATION STATE & PROGRESSIVE CUTAWAY / WIREFRAME / RECOIL
  // ============================================================================
  let simState = createInitialBritishTigerState(liveryId, initCutawayPct);
  simState.turretTargetDeg = initTurretDeg;
  simState.turretCurrentDeg = initTurretDeg;
  simState.gunTargetDeg = initGunDeg;
  simState.gunCurrentDeg = initGunDeg;

  const applyVisualState = (elapsed: number, explodeM: number): void => {
    // 1. Turret traverse & QF 17-pdr elevation + recoil kick
    turretPivot.rotation.y = THREE.MathUtils.degToRad(simState.turretCurrentDeg);
    turretPivot.position.y = H.turretRingY + explodeM * 1.65;
    gunPivot.rotation.x = -THREE.MathUtils.degToRad(simState.gunCurrentDeg);
    recoilGroup.position.z = -simState.recoilStrokeM;

    // 2. Hull pitch recoil kick & subtle Meteor V12 idle vibration
    const engineVib = simState.engineRunning ? Math.sin(elapsed * 42) * 0.0018 : 0;
    tankGroup.rotation.x = simState.hullPitchKickRad;
    engineBayGroup.position.y = engineVib + explodeM * 1.15;

    // 3. Muzzle flash visibility & burst scale
    if (simState.muzzleFlashSec > 0) {
      muzzleFlashMesh.visible = true;
      const t = simState.muzzleFlashSec / 0.14;
      muzzleFlashMesh.scale.set(0.6 + t * 0.65, 0.6 + t * 0.65, 0.5 + t * 0.9);
      muzzleFlashMesh.rotation.z = elapsed * 24;
    } else {
      muzzleFlashMesh.visible = false;
    }

    // 4. Spinning Meteor V12 radiator cooling fans
    for (const fg of coolingFanGroups) {
      fg.rotation.y = simState.coolingFanAngleRad;
    }

    // 5. Rolling Christie road wheels, sprockets & 168 articulated track links!
    updateTracksAndWheels(simState.trackPhase01, simState.wheelAngleRad);

    // 6. Progressive Left-Side Cutaway (0% -> 100%) + Explode Tiers
    const w = computeCutawayWeights(simState.cutawayCurrentPct);
    const applyCutLayer = (grp: THREE.Group, peel: number, dirX: number, dirY: number): void => {
      if (explodeM > 0.02) {
        grp.visible = true;
        grp.position.set(dirX * (explodeM * 1.55 + peel * 0.6), dirY * (explodeM * 1.25 + peel * 0.45), 0);
      } else if (peel >= 0.42) {
        grp.visible = false;
        grp.position.set(0, 0, 0);
      } else {
        grp.visible = true;
        grp.position.set(dirX * peel * 0.35, dirY * peel * 0.22, 0);
      }
    };
    applyCutLayer(cutawayFenderGroup, w.fenderPeel01, 1.0, 0.25);
    applyCutLayer(cutawayTurretGroup, w.turretPeel01, 0.85, 0.65);
    applyCutLayer(cutawayHullSideGroup, w.hullSidePeel01, 1.0, 0.45);
    applyCutLayer(cutawayEngineDeckGroup, w.engineDeckPeel01, 0.45, 1.0);

    // 7. Wireframe toggle across all tank materials
    for (const m of Object.values(mats)) {
      if (m !== mats.muzzleFlash && m.wireframe !== simState.wireframe) {
        m.wireframe = simState.wireframe;
      }
    }
  };

  // Apply initial preset pose BEFORE grounding so XZ center & minY are 0.00 mm on every preset!
  applyVisualState(0, 0);
  root.updateMatrixWorld(true);
  const solidBox = new THREE.Box3();
  tankGroup.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.userData.ignoreCollider) {
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        const im = obj as THREE.InstancedMesh;
        im.computeBoundingBox();
        if (im.boundingBox) solidBox.union(im.boundingBox.clone().applyMatrix4(im.matrixWorld));
      } else {
        const m = obj as THREE.Mesh;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) solidBox.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
      }
    }
  });
  const boxCenter = new THREE.Vector3();
  solidBox.getCenter(boxCenter);
  const shiftX = -boxCenter.x;
  const shiftY = -solidBox.min.y;
  const shiftZ = -boxCenter.z;
  tankGroup.position.set(shiftX, shiftY, shiftZ);
  root.updateMatrixWorld(true);

  const shiftPt = (p: [number, number, number]): [number, number, number] => [
    Number((p[0] + shiftX).toFixed(4)),
    Number((p[1] + shiftY).toFixed(4)),
    Number((p[2] + shiftZ).toFixed(4)),
  ];

  // ============================================================================
  // 8. VRM 1.0 CREW ANCHORS & 4 MODULAR PART SOCKETS
  // ============================================================================
  const rawAnchors: VrmAnchor[] = [
    {
      id: 'tiger_commander_sit',
      role: 'sit_bone',
      label: 'Commander Cupola Seat',
      position: shiftPt([-0.52, 1.56, -0.30]),
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'tiger_driver_sit',
      role: 'passenger_sit_bone',
      label: 'Driver Merritt-Brown Seat',
      position: shiftPt([-0.66, 0.96, 1.38]),
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'tiger_tiller_l',
      role: 'hand_grip_l',
      label: 'Left Steering Tiller',
      position: shiftPt([-0.52, 1.24, 1.78]),
      rotationEuler: [0, 0, 0],
      gripPose: 'power_grip',
    },
    {
      id: 'tiger_tiller_r',
      role: 'hand_grip_r',
      label: 'Right Steering Tiller',
      position: shiftPt([-0.80, 1.24, 1.78]),
      rotationEuler: [0, 0, 0],
      gripPose: 'power_grip',
    },
    {
      id: 'tiger_sight_look',
      role: 'look_target',
      label: 'QF 17-pdr Sightline Target',
      position: shiftPt([0, 2.25, 6.5]),
      rotationEuler: [0, 0, 0],
    },
  ];
  const vrmAnchors: VrmAnchor[] = rawAnchors.map((a) => ({
    ...a,
    kinematicConstraint: getDefaultKinematicConstraint(a.role, a.gripPose),
  }));

  const partSockets: PartSocket[] = [
    {
      id: 'tiger_turret_ring_socket',
      socketId: 'tank_turret_ring_2m',
      role: 'receptacle',
      label: '1.85 m Ball-Race Turret Ring',
      protocol: 'British Heavy Cruiser Turret Ring Mount (2.0 m OD)',
      position: shiftPt([0, H.turretRingY, 0.14]),
      axis: [0, 1, 0],
      rotationEuler: [0, 0, 0],
      connectsToId: 'tank_qf17pdr_turret_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
    {
      id: 'tiger_engine_bay_socket',
      socketId: 'rr_meteor_engine_mount',
      role: 'receptacle',
      label: 'Rear Rolls-Royce Meteor V12 Bay',
      protocol: 'Rolls-Royce Meteor Mk. IVB 4-Point Engine Cradle',
      position: shiftPt([0, botY + 0.16, -2.16]),
      axis: [0, 1, 0],
      rotationEuler: [0, 0, 0],
      connectsToId: 'tank_rr_meteor_v12_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
    {
      id: 'tiger_suspension_left_socket',
      socketId: 'christie_track_rail',
      role: 'receptacle',
      label: 'Left Christie 5-Wheel Suspension Rail',
      protocol: 'British Christie 5-Wheel Track Pod Mount',
      position: shiftPt([H.trackCenterX, 0.56, 0]),
      axis: [1, 0, 0],
      rotationEuler: [0, 0, 0],
      connectsToId: 'tank_christie_running_gear_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
    {
      id: 'tiger_ammo_bay_socket',
      socketId: 'qf17pdr_sponson_bin',
      role: 'receptacle',
      label: 'Left Sponson 17-pdr Ammo & Wireless Rack',
      protocol: 'QF 17-Pounder Honeycomb Stowage & Radio Mount',
      position: shiftPt([1.28, sponsonFloorY + 0.04, -0.08]),
      axis: [0, 1, 0],
      rotationEuler: [0, 0, 0],
      connectsToId: 'tank_17pdr_ammo_rack_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
  ];

  const getOverlaySnapshot = (): BritishTigerOverlaySnapshot => {
    const ammo = BRITISH_TIGER_AMMO[simState.ammoType];
    const detail = BRITISH_TIGER_DETAILS.find((d) => d.id === simState.selectedDetail) ?? BRITISH_TIGER_DETAILS[0];
    return {
      kind: 'british_tiger_tank',
      title: `Tiger I (British Pattern) — "${livery.tankName}"`,
      censusNumber: livery.censusNumber,
      liveryLabel: livery.label,
      turretDeg: Math.round(simState.turretTargetDeg),
      gunDeg: Math.round(simState.gunTargetDeg),
      cutawayPct: Math.round(simState.cutawayTargetPct),
      wireframe: simState.wireframe,
      engineRunning: simState.engineRunning,
      driving: simState.driving,
      meteorRpm: Math.round(simState.meteorRpm),
      speedKmh: Math.round(simState.speedKmh),
      ammoType: simState.ammoType,
      ammoLabel: ammo.shortLabel,
      muzzleVelocityMs: ammo.velocityMs,
      penetrationMm: ammo.penMm1km,
      roundsRemaining: simState.roundsRemaining,
      shotsFired: simState.shotsFired,
      selectedDetailId: detail.id,
      selectedDetailTitle: detail.title,
      selectedDetailSummary: detail.britishChangeSummary,
      selectedDetailSpec: detail.specLine,
      details: BRITISH_TIGER_DETAILS.map((d) => ({ id: d.id, shortLabel: d.shortLabel })),
      lastEvent: simState.lastEvent,
    };
  };

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    interactiveBridge: {
      getState: getOverlaySnapshot,
      dispatchAction: (action: string, payload?: string) => {
        const res = dispatchBritishTigerAction(simState, action, payload);
        simState = res.next;
        if (res.triggerCannon) {
          foleySynth.playTankCannonBoom();
        }
        if (res.triggerEngineChirp) {
          foleySynth.playMeteorV12Start();
        }
        applyVisualState(0.05, 0);
        return res.toast ? { toast: res.toast } : undefined;
      },
      handlePointerHit: (hit: THREE.Intersection) => {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          const action = obj.userData?.interactivePart?.joint?.dispatchActionId as string | undefined;
          if (action) {
            const res = dispatchBritishTigerAction(simState, action);
            simState = res.next;
            if (res.triggerCannon) foleySynth.playTankCannonBoom();
            return { handled: true, toast: res.toast };
          }
          obj = obj.parent;
        }
        return { handled: false };
      },
      handleKeyDown: (key: string) => {
        if (key === ' ' || key === 'f' || key === 'F') {
          const res = dispatchBritishTigerAction(simState, 'fire_17pdr');
          simState = res.next;
          if (res.triggerCannon) foleySynth.playTankCannonBoom();
          return { handled: true, toast: res.toast };
        }
        return { handled: false };
      },
    },
    update: (dt: number, elapsed: number, explodeM: number) => {
      stepBritishTigerSim(simState, dt);
      applyVisualState(elapsed, explodeM);
    },
    dispose: () => {
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
      disposablesTex.forEach((t) => t.dispose());
    },
  };
}

// ============================================================================
// STANDALONE SNAP-IN MODULAR SUB-PARTS (4 HERO ENGINEERING ASSEMBLIES!)
// ============================================================================

function groundSubpartRoot(root: THREE.Group, child: THREE.Group): [number, number, number] {
  const box = computeSolidAssetBox(root);
  const c = new THREE.Vector3();
  box.getCenter(c);
  const sx = -c.x;
  const sy = -box.min.y;
  const sz = -c.z;
  child.position.set(sx, sy, sz);
  root.updateMatrixWorld(true);
  return [sx, sy, sz];
}

/** Sub-Part 1: British Tiger Turret & Ordnance QF 17-Pounder Complete Assembly */
export function generateBritishTigerTurretSubpart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const livery = BRITISH_TIGER_LIVERIES[resolveBritishTigerLivery(recipe.geometryParams.livery)];
  const cutOpen = (recipe.geometryParams.cutaway ?? 0.5) >= 0.5;
  const root = new THREE.Group();
  root.name = 'tank_qf17pdr_turret_root';
  const body = new THREE.Group();
  root.add(body);
  const cutawayGrp = new THREE.Group();
  body.add(cutawayGrp);

  const dGeo: THREE.BufferGeometry[] = [];
  const dMat: THREE.Material[] = [];
  const dTex: THREE.Texture[] = [];
  const mats = createBritishTigerMaterials(livery, recipe.seed, dMat, dTex);

  const { gunPivot } = buildBritishTigerTurretAssembly(body, cutawayGrp, mats, dGeo, isSoftwareGl);
  gunPivot.rotation.x = -THREE.MathUtils.degToRad(recipe.geometryParams.gunDeg ?? 4);
  cutawayGrp.visible = !cutOpen;

  const [sx, sy, sz] = groundSubpartRoot(root, body);
  const partSockets: PartSocket[] = [
    {
      id: 'turret_ring_plug',
      socketId: 'tank_turret_ring_2m',
      role: 'plug',
      label: 'Turret Ring Ball-Race Plug',
      protocol: 'British Heavy Cruiser Turret Ring Mount (2.0 m OD)',
      position: [Number(sx.toFixed(4)), Number(sy.toFixed(4)), Number(sz.toFixed(4))],
      axis: [0, -1, 0],
      rotationEuler: [0, 0, 0],
      connectsToId: 'tank_tiger_british_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
  ];
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'turret_commander_sit',
      role: 'sit_bone',
      label: 'Commander Turret Seat',
      position: [Number((-0.52 + sx).toFixed(4)), Number((-0.18 + sy).toFixed(4)), Number((-0.44 + sz).toFixed(4))],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('sit_bone'),
    },
  ];

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      cutawayGrp.position.set(explodeM * 0.85, explodeM * 0.65, 0);
      cutawayGrp.visible = !cutOpen || explodeM > 0.02;
    },
    dispose: () => {
      dGeo.forEach((g) => g.dispose());
      dMat.forEach((m) => m.dispose());
      dTex.forEach((t) => t.dispose());
    },
  };
}

/** Sub-Part 2: Rolls-Royce Meteor Mk. IVB 27-Litre V12 Powerpack & Twin Radiators */
export function generateMeteorV12Subpart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const livery = BRITISH_TIGER_LIVERIES.scc15_normandy;
  const root = new THREE.Group();
  root.name = 'tank_rr_meteor_v12_root';
  const body = new THREE.Group();
  root.add(body);

  const dGeo: THREE.BufferGeometry[] = [];
  const dMat: THREE.Material[] = [];
  const dTex: THREE.Texture[] = [];
  const mats = createBritishTigerMaterials(livery, recipe.seed, dMat, dTex);

  const batch = new ArmorBatcher();
  // Heavy tubular steel test cradle beneath powerpack
  batch.addBox('armorDark', 2.04, 0.10, 1.92, 0, 0.05, 0);
  const fans = buildMeteorV12Interior(batch, body, mats, dGeo, 0, 0.12, 0);
  batch.flush(body, mats, dGeo, 'subpart_meteor_v12');

  const [sx, sy, sz] = groundSubpartRoot(root, body);
  const partSockets: PartSocket[] = [
    {
      id: 'meteor_cradle_plug',
      socketId: 'rr_meteor_engine_mount',
      role: 'plug',
      label: 'Meteor V12 4-Point Engine Cradle',
      protocol: 'Rolls-Royce Meteor Mk. IVB 4-Point Engine Cradle',
      position: [Number(sx.toFixed(4)), Number((0.05 + sy).toFixed(4)), Number(sz.toFixed(4))],
      axis: [0, -1, 0],
      rotationEuler: [0, 0, 0],
      connectsToId: 'tank_tiger_british_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
  ];
  const rpmScale = Math.max(0.2, Math.min(2.5, recipe.geometryParams.rpmScale ?? 1.0));

  return {
    root,
    vrmAnchors: [],
    partSockets,
    needsContinuousLoop: true,
    update: (dt, elapsed, explodeM) => {
      fans.forEach((f) => {
        f.rotation.y += dt * 11.5 * rpmScale;
        f.position.y = 1.06 + explodeM * 0.45;
      });
      body.position.y = sy + Math.sin(elapsed * 45) * 0.002;
    },
    dispose: () => {
      dGeo.forEach((g) => g.dispose());
      dMat.forEach((m) => m.dispose());
      dTex.forEach((t) => t.dispose());
    },
  };
}

/** Sub-Part 3: Christie 5-Wheel Suspension & Articulated Cast-Steel Track Pod */
export function generateChristieRunningGearSubpart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const livery = BRITISH_TIGER_LIVERIES[resolveBritishTigerLivery(recipe.geometryParams.livery)];
  const root = new THREE.Group();
  root.name = 'tank_christie_running_gear_root';
  const body = new THREE.Group();
  root.add(body);

  const dGeo: THREE.BufferGeometry[] = [];
  const dMat: THREE.Material[] = [];
  const dTex: THREE.Texture[] = [];
  const mats = createBritishTigerMaterials(livery, recipe.seed, dMat, dTex);

  const H = TIGER_BRITISH_DIMS;
  const wheelZs = [1.96, 0.98, 0.0, -0.98, -1.96];
  const frameBatch = new ArmorBatcher();
  frameBatch.addBox('armorDark', 0.22, 0.42, 5.15, -0.26, 0.68, 0);
  for (const wz of wheelZs) {
    frameBatch.addCylinder('machinedSteel', 0.075, 0.075, 0.46, 10, -0.26, 0.96, wz);
  }
  frameBatch.flush(body, mats, dGeo, 'subpart_christie_frame');

  const wheelGeo = buildChristieRoadWheelGeo(H.roadWheelRadiusM, isSoftwareGl);
  const sprocketGeo = buildDriveSprocketGeo(H.sprocketRadiusM);
  const idlerGeo = buildChristieRoadWheelGeo(H.idlerRadiusM, isSoftwareGl);
  const linkGeo = buildTrackLinkGeo(H.trackWidthM);
  dGeo.push(wheelGeo, sprocketGeo, idlerGeo, linkGeo);

  const wheelsInst = new THREE.InstancedMesh(wheelGeo, mats.armor, 5);
  wheelsInst.castShadow = true;
  body.add(wheelsInst);

  const sprocket = new THREE.Mesh(sprocketGeo, mats.armorDark);
  sprocket.position.set(0, 0.72, 2.66);
  const idler = new THREE.Mesh(idlerGeo, mats.armorDark);
  idler.position.set(0, 0.72, -2.66);
  body.add(sprocket, idler);

  const linksInst = new THREE.InstancedMesh(linkGeo, mats.trackSteel, H.trackLinkCount);
  linksInst.castShadow = true;
  body.add(linksInst);

  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3(1, 1, 1);
  const xAxis = new THREE.Vector3(1, 0, 0);

  const posePod = (phase01: number, wheelAng: number): void => {
    quat.setFromAxisAngle(xAxis, wheelAng);
    wheelZs.forEach((wz, i) => {
      pos.set(0, H.roadWheelRadiusM + 0.045, wz);
      m4.compose(pos, quat, scl);
      wheelsInst.setMatrixAt(i, m4);
    });
    wheelsInst.instanceMatrix.needsUpdate = true;
    sprocket.rotation.x = wheelAng * (H.roadWheelRadiusM / H.sprocketRadiusM);
    idler.rotation.x = wheelAng * (H.roadWheelRadiusM / H.idlerRadiusM);

    for (let i = 0; i < H.trackLinkCount; i++) {
      const sample = sampleTrackLoopPoint((i / H.trackLinkCount + phase01) % 1);
      pos.set(0, sample.y, sample.z);
      quat.setFromAxisAngle(xAxis, sample.pitchRad);
      m4.compose(pos, quat, scl);
      linksInst.setMatrixAt(i, m4);
    }
    linksInst.instanceMatrix.needsUpdate = true;
  };

  posePod(0, 0);
  wheelsInst.computeBoundingBox();
  wheelsInst.computeBoundingSphere();
  linksInst.computeBoundingBox();
  linksInst.computeBoundingSphere();

  const [sx, sy, sz] = groundSubpartRoot(root, body);
  const partSockets: PartSocket[] = [
    {
      id: 'christie_rail_plug',
      socketId: 'christie_track_rail',
      role: 'plug',
      label: 'Christie Suspension Rail Mount',
      protocol: 'British Christie 5-Wheel Track Pod Mount',
      position: [Number((-0.34 + sx).toFixed(4)), Number((0.68 + sy).toFixed(4)), Number(sz.toFixed(4))],
      axis: [-1, 0, 0],
      rotationEuler: [0, 0, 0],
      connectsToId: 'tank_tiger_british_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
  ];
  let phase = 0;
  let wAng = 0;
  const driveSpeed = Math.max(0, Math.min(2, recipe.geometryParams.driveSpeed ?? 0.6));

  return {
    root,
    vrmAnchors: [],
    partSockets,
    needsContinuousLoop: driveSpeed > 0.01,
    update: (dt) => {
      if (driveSpeed > 0.01) {
        const v = driveSpeed * 3.2;
        phase = (phase + (v * dt) / 13.6) % 1;
        wAng += (v * dt) / H.roadWheelRadiusM;
        posePod(phase, wAng);
      }
    },
    dispose: () => {
      dGeo.forEach((g) => g.dispose());
      dMat.forEach((m) => m.dispose());
      dTex.forEach((t) => t.dispose());
    },
  };
}

/** Sub-Part 4: QF 17-Pounder Armoured Ammo Bin, Wireless Set No. 19 & Merritt-Brown Steering Kit */
export function generateTigerAmmoRadioSubpart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const livery = BRITISH_TIGER_LIVERIES.scc15_normandy;
  const root = new THREE.Group();
  root.name = 'tank_17pdr_ammo_rack_root';
  const body = new THREE.Group();
  root.add(body);

  const dGeo: THREE.BufferGeometry[] = [];
  const dMat: THREE.Material[] = [];
  const dTex: THREE.Texture[] = [];
  const mats = createBritishTigerMaterials(livery, recipe.seed, dMat, dTex);

  const batch = new ArmorBatcher();
  // Cream-enamel armored fighting compartment sub-deck
  batch.addBox('interiorFloor', 1.65, 0.06, 1.38, 0, 0.03, 0);
  // Armoured honeycomb 17-pounder stowage rack
  batch.addBox('interiorCream', 0.92, 0.56, 0.86, -0.28, 0.34, 0.14);
  batch.addBox('armorDark', 0.96, 0.06, 0.90, -0.28, 0.64, 0.14);
  // Wireless Set No. 19 Mk. III transceiver mounted atop steel shelf
  batch.addBox('armorDark', 0.78, 0.38, 0.40, 0.32, 0.86, -0.26);
  batch.addBox('wirelessFace', 0.72, 0.32, 0.03, 0.32, 0.86, -0.04);
  // Merritt-Brown steering console + dual levers beside rack
  batch.addBox('meteorAlloy', 0.44, 0.36, 0.42, 0.46, 0.24, 0.32);
  batch.addCylinder('machinedSteel', 0.02, 0.02, 0.52, 8, 0.36, 0.56, 0.36, -0.22, 0, 0);
  batch.addCylinder('machinedSteel', 0.02, 0.02, 0.52, 8, 0.56, 0.56, 0.36, -0.22, 0, 0);
  batch.flush(body, mats, dGeo, 'subpart_ammo_radio');

  // 16 gleaming brass 17-pdr APDS/HE rounds seated in rack
  const shellGeo = build17PdrShellGeo();
  dGeo.push(shellGeo);
  const inst = new THREE.InstancedMesh(shellGeo, mats.brassAmmo, 16);
  const m = new THREE.Matrix4();
  let idx = 0;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      m.makeTranslation(-0.66 + c * 0.11, 0.24 + r * 0.22, 0.14);
      inst.setMatrixAt(idx++, m);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingBox();
  inst.computeBoundingSphere();
  body.add(inst);

  const [sx, sy, sz] = groundSubpartRoot(root, body);
  const partSockets: PartSocket[] = [
    {
      id: 'ammo_rack_plug',
      socketId: 'qf17pdr_sponson_bin',
      role: 'plug',
      label: '17-pdr Sponson Stowage Base',
      protocol: 'QF 17-Pounder Honeycomb Stowage & Radio Mount',
      position: [Number(sx.toFixed(4)), Number(sy.toFixed(4)), Number(sz.toFixed(4))],
      axis: [0, -1, 0],
      rotationEuler: [0, 0, 0],
      connectsToId: 'tank_tiger_british_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
  ];

  return {
    root,
    vrmAnchors: [],
    partSockets,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      inst.position.z = explodeM * 0.55;
    },
    dispose: () => {
      dGeo.forEach((g) => g.dispose());
      dMat.forEach((m) => m.dispose());
      dTex.forEach((t) => t.dispose());
    },
  };
}
