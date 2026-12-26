import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AssetInteractiveBridge, GeneratedAssetHandle } from '../../families/types';
import { computeSolidAssetBox } from '../../physics/colliders';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createRoundOverBoxGeometry,
  createRoundOverCylinderGeometry,
} from '../../utils/chamferGeometry';
import { hash01 } from '../../utils/hash';

/**
 * Shared real-world metric dimensions (1 unit = 1 m) for modular house building.
 * Every Home Depot component shares these nominal studs, plate heights, and bay modules
 * so parts mate cleanly on the 3D viewport and in ELYSIUM / PRISM exports.
 */
export const HOUSE_DIMS = {
  slabWidthM: 6.4, // ~21 ft wide (X)
  slabDepthM: 5.2, // ~17 ft deep (Z)
  slabHeightM: 0.16, // 6.3 in poured concrete pad
  wallHeightM: 2.44, // standard 8 ft wall plate-to-plate
  wallThicknessM: 0.14, // 2x4 stud (0.089m) + sheathing + siding/drywall
  studThickM: 0.038, // 1.5 in nominal 2x
  studDepthM: 0.089, // 3.5 in nominal x4
  studSpacingM: 0.406, // 16 in on center
  panelWidthM: 2.44, // 8 ft modular wall panel
  doorWidthM: 0.914, // 36 in entry door
  doorHeightM: 2.032, // 80 in entry door
  windowWidthM: 1.22, // 48 in window
  windowHeightM: 1.22, // 48 in window
  windowSillM: 0.92, // 36 in above finished floor
  ridgeHeightM: 4.18, // slab + wall + gable peak
  porchDepthM: 1.52, // 5 ft front porch deck
  garageW: 2.44, // 8 ft single-bay garage door
  garageH: 2.13, // 7 ft garage door height
} as const;

export type ConstructionMatKey =
  | 'matte'
  | 'wood'
  | 'metal'
  | 'masonry'
  | 'glass'
  | 'emissive';

export interface ConstructionMaterialSet {
  matte: THREE.MeshPhysicalMaterial;
  wood: THREE.MeshPhysicalMaterial;
  metal: THREE.MeshPhysicalMaterial;
  masonry: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  emissive: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
  dispose: () => void;
}

type PbrBucketKind = 'matte' | 'wood' | 'metal' | 'masonry';

interface CachedPbrCanvases {
  albedoCanvas: HTMLCanvasElement | null;
  normalCanvas: HTMLCanvasElement;
  roughnessCanvas: HTMLCanvasElement;
}

const _pbrCanvasCache = new Map<string, CachedPbrCanvases>();

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Tileable deterministic value noise & 3-octave FBM for seamless 512×512 procedural PBR synthesis.
 */
function tileValueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const p = Math.max(1, freq);
  const x0 = ((ix % p) + p) % p;
  const x1 = (x0 + 1) % p;
  const y0 = ((iy % p) + p) % p;
  const y1 = (y0 + 1) % p;
  const n00 = hash01(y0 * 4099 + x0, seed);
  const n10 = hash01(y0 * 4099 + x1, seed);
  const n01 = hash01(y1 * 4099 + x0, seed);
  const n11 = hash01(y1 * 4099 + x1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u: number, v: number, baseFreq: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += tileValueNoise(u, v, freq, seed + o * 137) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return norm > 0 ? sum / norm : 0.5;
}

/**
 * Synthesizes (and caches offscreen `<canvas>` sources by bucket + quantized seed)
 * 512×512 seamless Albedo, 3×3 Sobel Tangent-Space Normal, and Cavity Roughness maps.
 * Guarded by `typeof document !== 'undefined'` for instant headless Node/Vitest runs.
 */
function getOrBuildPbrCanvases(kind: PbrBucketKind, seed: number): CachedPbrCanvases | null {
  if (typeof document === 'undefined') return null;
  const key = `${kind}_${seed & 3}`;
  const hit = _pbrCanvasCache.get(key);
  if (hit) return hit;

  const n = 512;
  const heights = new Float32Array(n * n);
  const roughField = new Float32Array(n * n);
  const tintField = new Float32Array(n * n);

  const sBase = (seed & 3) * 977 + 31;

  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const idx = y * n + x;

      if (kind === 'wood') {
        // Multi-harmonic cathedral-arch heartwood/sapwood rings + fine vascular pores
        const warp = tileFbm(u, v, 4, sBase + 11, 3) * 0.42;
        const arch = Math.sin(u * Math.PI * 2) * 0.18 + u * 2.4;
        const ringPhase = (arch + warp + Math.sin(v * Math.PI * 2) * 0.08) * Math.PI * 11.0;
        const latewood = 0.5 + 0.5 * Math.sin(ringPhase);
        const sharpRing = Math.pow(latewood, 1.65);
        // High-frequency longitudinal vessel pores along V
        const poreNoise = hash01(((x * 73) ^ ((y >> 2) * 193)) & 0x3ffff, sBase + 53);
        const poreDip = poreNoise > 0.86 ? (poreNoise - 0.86) * 1.9 : 0;
        const rayFleck = tileValueNoise(u, v, 24, sBase + 79) * 0.08;
        const h = 0.52 + sharpRing * 0.22 - poreDip * 0.28 + rayFleck;
        heights[idx] = Math.max(0, Math.min(1, h));
        // Latewood bands are denser & smoother; earlywood pores are rougher
        roughField[idx] = 0.56 - sharpRing * 0.14 + poreDip * 0.22;
        tintField[idx] = 0.968 - sharpRing * 0.052 - poreDip * 0.042;
      } else if (kind === 'masonry') {
        // Multi-scale mineral aggregate, troweled micro-pores & subtle crystalline quartz veining
        const macro = tileFbm(u, v, 6, sBase + 101, 4);
        const grit = tileValueNoise(u, v, 48, sBase + 149);
        const microPit = hash01((y * 521 + x * 37) & 0x7ffff, sBase + 173);
        const pit = microPit < 0.045 ? (0.045 - microPit) * 3.4 : 0;
        // Subtle natural mineral/quartz vein zero-crossing
        const veinWarp = tileFbm(u, v, 3, sBase + 211, 3) * 0.22;
        const veinField = tileFbm((u + veinWarp) % 1, (v + veinWarp * 0.7) % 1, 4, sBase + 257, 3);
        const veinDist = Math.abs(veinField - 0.5);
        const vein = veinDist < 0.022 ? 1 - veinDist / 0.022 : 0;

        const h = 0.50 + (macro - 0.5) * 0.20 + (grit - 0.5) * 0.11 - pit * 0.24 + vein * 0.045;
        heights[idx] = Math.max(0, Math.min(1, h));
        roughField[idx] = 0.74 + (0.5 - macro) * 0.12 + pit * 0.14 - vein * 0.14;
        tintField[idx] = 0.964 + (macro - 0.5) * 0.072 + (grit - 0.5) * 0.036 - pit * 0.065 - vein * 0.055;
      } else if (kind === 'metal') {
        // CNC directional hairline brushed metal + fine bead-blasted satin micro-grain
        const streak = tileValueNoise(u * 0.125, v, 64, sBase + 307);
        const fineBrush = hash01((((y * 257) + (x >> 4) * 13)) & 0x3ffff, sBase + 331);
        const satin = tileFbm(u, v, 8, sBase + 359, 2);
        const h = 0.5 + (streak - 0.5) * 0.09 + (fineBrush - 0.5) * 0.05 + (satin - 0.5) * 0.04;
        heights[idx] = Math.max(0, Math.min(1, h));
        roughField[idx] = 0.19 + (1 - streak) * 0.042 + (fineBrush - 0.5) * 0.024;
        tintField[idx] = 1.0;
      } else {
        // matte: Architectural eggshell plaster / painted millwork / subtle woven bouclé micro-stipple
        const plaster = tileFbm(u, v, 10, sBase + 409, 3);
        const weave = Math.sin(u * Math.PI * 64) * Math.sin(v * Math.PI * 64) * 0.035;
        const stipple = (hash01((y * 517 + x * 19) & 0x7ffff, sBase + 439) - 0.5) * 0.07;
        const h = 0.5 + (plaster - 0.5) * 0.18 + weave + stipple;
        heights[idx] = Math.max(0, Math.min(1, h));
        roughField[idx] = 0.64 + (0.5 - plaster) * 0.14 - weave * 0.4;
        tintField[idx] = 1.0;
      }
    }
  }

  const makeCanvas = (): HTMLCanvasElement | null => {
    const c = document.createElement('canvas');
    c.width = n;
    c.height = n;
    return c.getContext('2d') ? c : null;
  };

  const needAlbedo = kind === 'wood' || kind === 'masonry';
  const albedoCanvas = needAlbedo ? makeCanvas() : null;
  const normalCanvas = makeCanvas();
  const roughnessCanvas = makeCanvas();
  if (!normalCanvas || !roughnessCanvas || (needAlbedo && !albedoCanvas)) return null;

  const albedoCtx = albedoCanvas ? albedoCanvas.getContext('2d') : null;
  const normalCtx = normalCanvas.getContext('2d');
  const roughCtx = roughnessCanvas.getContext('2d');
  if (!normalCtx || !roughCtx) return null;

  const albedoImg = albedoCtx ? albedoCtx.createImageData(n, n) : null;
  const normalImg = normalCtx.createImageData(n, n);
  const roughImg = roughCtx.createImageData(n, n);

  const sampleH = (px: number, py: number): number => {
    const wx = ((px % n) + n) % n;
    const wy = ((py % n) + n) % n;
    return heights[wy * n + wx]!;
  };

  const nStrength =
    kind === 'masonry' ? 2.35 : kind === 'wood' ? 2.05 : kind === 'metal' ? 1.45 : 1.15;

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const idx = y * n + x;
      const p4 = idx * 4;

      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const c = heights[idx]!;
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * nStrength;
      let ny = -dY * nStrength;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;

      normalImg.data[p4] = clampByte((nx * 0.5 + 0.5) * 255);
      normalImg.data[p4 + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      normalImg.data[p4 + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      normalImg.data[p4 + 3] = 255;

      const avg = (tl + t + tr + l + r + bl + b + br) * 0.125;
      const cavity = Math.max(-0.35, Math.min(0.35, c - avg));
      const ao = Math.max(0.72, Math.min(1.04, 0.96 + cavity * 1.45));

      const rVal = Math.max(0.06, Math.min(0.97, roughField[idx]! + (1 - ao) * 0.22));
      const rByte = clampByte(rVal * 255);
      roughImg.data[p4] = rByte;
      roughImg.data[p4 + 1] = rByte;
      roughImg.data[p4 + 2] = rByte;
      roughImg.data[p4 + 3] = 255;

      if (albedoImg) {
        const baseLum = tintField[idx]! * ao;
        if (kind === 'wood') {
          albedoImg.data[p4] = clampByte(baseLum * 255);
          albedoImg.data[p4 + 1] = clampByte(baseLum * 250);
          albedoImg.data[p4 + 2] = clampByte(baseLum * 242);
        } else {
          albedoImg.data[p4] = clampByte(baseLum * 252);
          albedoImg.data[p4 + 1] = clampByte(baseLum * 253);
          albedoImg.data[p4 + 2] = clampByte(baseLum * 255);
        }
        albedoImg.data[p4 + 3] = 255;
      }
    }
  }

  if (albedoCtx && albedoImg) albedoCtx.putImageData(albedoImg, 0, 0);
  normalCtx.putImageData(normalImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const built: CachedPbrCanvases = {
    albedoCanvas,
    normalCanvas,
    roughnessCanvas,
  };
  _pbrCanvasCache.set(key, built);
  return built;
}

function wrapPbrTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  texturesOut: THREE.Texture[],
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  texturesOut.push(tex);
  return tex;
}

/**
 * Shared 6-material hyper-real PBR palette per asset (stays far below ELYSIUM's Stage-06 WGSL limit
 * while delivering 512px Sobel normals, cavity roughness, anisotropic brushed metal, clearcoat wood/stone,
 * soft sheen upholstery/millwork, tinted optical glass, and true-hue emissive lighting).
 */
export function createConstructionMaterials(seed: number): ConstructionMaterialSet {
  const textures: THREE.Texture[] = [];

  const matteSrc = getOrBuildPbrCanvases('matte', seed + 1);
  const woodSrc = getOrBuildPbrCanvases('wood', seed + 3);
  const metalSrc = getOrBuildPbrCanvases('metal', seed + 7);
  const masonrySrc = getOrBuildPbrCanvases('masonry', seed + 11);

  const matteNormal = matteSrc ? wrapPbrTexture(matteSrc.normalCanvas, false, textures) : null;
  const matteRough = matteSrc ? wrapPbrTexture(matteSrc.roughnessCanvas, false, textures) : null;

  const woodAlbedo =
    woodSrc && woodSrc.albedoCanvas ? wrapPbrTexture(woodSrc.albedoCanvas, true, textures) : null;
  const woodNormal = woodSrc ? wrapPbrTexture(woodSrc.normalCanvas, false, textures) : null;
  const woodRough = woodSrc ? wrapPbrTexture(woodSrc.roughnessCanvas, false, textures) : null;

  const metalNormal = metalSrc ? wrapPbrTexture(metalSrc.normalCanvas, false, textures) : null;
  const metalRough = metalSrc ? wrapPbrTexture(metalSrc.roughnessCanvas, false, textures) : null;

  const masonryAlbedo =
    masonrySrc && masonrySrc.albedoCanvas
      ? wrapPbrTexture(masonrySrc.albedoCanvas, true, textures)
      : null;
  const masonryNormal = masonrySrc ? wrapPbrTexture(masonrySrc.normalCanvas, false, textures) : null;
  const masonryRough = masonrySrc
    ? wrapPbrTexture(masonrySrc.roughnessCanvas, false, textures)
    : null;

  const matte = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    vertexColors: true,
    ...(matteNormal ? { normalMap: matteNormal, normalScale: new THREE.Vector2(0.16, 0.16) } : {}),
    ...(matteRough ? { roughnessMap: matteRough, roughness: 1.0 } : { roughness: 0.64 }),
    metalness: 0.04,
    clearcoat: 0.09,
    clearcoatRoughness: 0.52,
    sheen: 0.22,
    sheenRoughness: 0.66,
    sheenColor: new THREE.Color('#f5f2eb'),
    envMapIntensity: 1.08,
  });

  const wood = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    vertexColors: true,
    ...(woodAlbedo ? { map: woodAlbedo } : {}),
    ...(woodNormal ? { normalMap: woodNormal, normalScale: new THREE.Vector2(0.20, 0.20) } : {}),
    ...(woodRough ? { roughnessMap: woodRough, roughness: 1.0 } : { roughness: 0.56 }),
    metalness: 0.03,
    clearcoat: 0.18,
    clearcoatRoughness: 0.40,
    sheen: 0.12,
    sheenRoughness: 0.7,
    envMapIntensity: 1.16,
  });

  const metal = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    vertexColors: true,
    ...(metalNormal ? { normalMap: metalNormal, normalScale: new THREE.Vector2(0.085, 0.085) } : {}),
    ...(metalRough ? { roughnessMap: metalRough, roughness: 1.0 } : { roughness: 0.20 }),
    metalness: 0.91,
    anisotropy: 0.72,
    clearcoat: 0.28,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.48,
  });

  const masonry = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    vertexColors: true,
    ...(masonryAlbedo ? { map: masonryAlbedo } : {}),
    ...(masonryNormal
      ? { normalMap: masonryNormal, normalScale: new THREE.Vector2(0.21, 0.21) }
      : {}),
    ...(masonryRough ? { roughnessMap: masonryRough, roughness: 1.0 } : { roughness: 0.78 }),
    metalness: 0.02,
    clearcoat: 0.12,
    clearcoatRoughness: 0.44,
    envMapIntensity: 1.12,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.05,
    metalness: 0.04,
    ior: 1.52,
    reflectivity: 0.92,
    transparent: true,
    opacity: 0.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.85,
    depthWrite: false,
  });

  const emissive = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    emissive: new THREE.Color('#fff5e2'),
    emissiveIntensity: 0.62,
    roughness: 0.16,
    metalness: 0.04,
  });

  return {
    matte,
    wood,
    metal,
    masonry,
    glass,
    emissive,
    textures,
    dispose: () => {
      matte.dispose();
      wood.dispose();
      metal.dispose();
      masonry.dispose();
      glass.dispose();
      emissive.dispose();
      textures.forEach((t) => t.dispose());
    },
  };
}

/** Real-world meter-scale UV density (`1.25 tiles/m` => `0.80m × 0.80m` seamless PBR tile). */
export const CONSTRUCTION_UV_PER_METER = 1.25;

function normalizeAndColor(
  raw: THREE.BufferGeometry,
  hexColor: string,
  matrix?: THREE.Matrix4,
): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const pos = g.getAttribute('position');
  const norm = g.getAttribute('normal');
  const count = pos.count;

  // Seamless real-world meter-scale triplanar UV projection (eliminates stretched BoxGeometry [0..1] UVs)
  const uvs = new Float32Array(count * 2);
  const c = new THREE.Color(hexColor);
  const colors = new Float32Array(count * 3);

  // Subtle deterministic per-element tonal micro-variation (±1.4%) from part world origin
  const elemSalt = matrix
    ? Math.round((matrix.elements[12] * 37 + matrix.elements[13] * 73 + matrix.elements[14] * 131) * 100)
    : 0;
  const partVar = 1.0 + (hash01(elemSalt & 0xffff, 913) - 0.5) * 0.028;

  for (let i = 0; i < count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = norm ? norm.getX(i) : 0;
    const ny = norm ? norm.getY(i) : 1;
    const nz = norm ? norm.getZ(i) : 0;
    const anx = Math.abs(nx);
    const any = Math.abs(ny);
    const anz = Math.abs(nz);

    if (any >= anx && any >= anz) {
      uvs[i * 2] = px * CONSTRUCTION_UV_PER_METER;
      uvs[i * 2 + 1] = pz * CONSTRUCTION_UV_PER_METER;
    } else if (anx >= anz) {
      uvs[i * 2] = pz * CONSTRUCTION_UV_PER_METER;
      uvs[i * 2 + 1] = py * CONSTRUCTION_UV_PER_METER;
    } else {
      uvs[i * 2] = px * CONSTRUCTION_UV_PER_METER;
      uvs[i * 2 + 1] = py * CONSTRUCTION_UV_PER_METER;
    }

    // Physical micro-crevice & directional sky/ground AO shading (clamped strictly to [0.91, 1.04])
    const skyShade = ny > 0.45 ? 1.028 : ny < -0.35 ? 0.945 : 0.99 + ny * 0.025;
    const groundAo = py >= 0 && py < 0.14 ? 0.962 + (py / 0.14) * 0.038 : 1.0;
    const shade = Math.max(0.91, Math.min(1.04, skyShade * groundAo * partVar));

    colors[i * 3] = Math.min(1, c.r * shade);
    colors[i * 3 + 1] = Math.min(1, c.g * shade);
    colors[i * 3 + 2] = Math.min(1, c.b * shade);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'color') {
      g.deleteAttribute(attr);
    }
  }
  raw.dispose();
  return g;
}

const _m4 = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3(1, 1, 1);

/**
 * High-speed deterministic batcher emitting at most 1 mesh per PBR material bucket (<= 6 draw calls total!).
 */
export type ConstructionBevelMode = 'none' | 'chamfer' | 'roundover';

export class ConstructionBatcher {
  private bevelMode: ConstructionBevelMode;
  private bevelTrisAdded = 0;
  private readonly maxBevelTris = 15000;

  constructor(bevelMode: ConstructionBevelMode = 'none') {
    this.bevelMode = bevelMode;
  }

  private buckets: Record<ConstructionMatKey, THREE.BufferGeometry[]> = {
    matte: [],
    wood: [],
    metal: [],
    masonry: [],
    glass: [],
    emissive: [],
  };

  addGeo(mat: ConstructionMatKey, raw: THREE.BufferGeometry, color: string, matrix?: THREE.Matrix4): void {
    this.buckets[mat].push(normalizeAndColor(raw, color, matrix));
  }

  addBox(
    mat: ConstructionMatKey,
    color: string,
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
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);

    const minDim = Math.min(Math.abs(w), Math.abs(h), Math.abs(d));
    const maxDim = Math.max(Math.abs(w), Math.abs(h), Math.abs(d));
    let geo: THREE.BufferGeometry;
    if (
      this.bevelMode !== 'none' &&
      mat !== 'glass' &&
      mat !== 'emissive' &&
      this.bevelTrisAdded < this.maxBevelTris &&
      minDim >= 0.008 &&
      (minDim >= 0.015 || minDim / Math.max(0.001, maxDim) >= 0.016)
    ) {
      const useRoundOver =
        this.bevelMode === 'roundover' && mat !== 'metal' && this.bevelTrisAdded < 9000;
      const radius = Math.max(
        0.0008,
        Math.min(minDim * (useRoundOver ? 0.1 : 0.08), useRoundOver ? 0.014 : 0.011, minDim * 0.26),
      );
      if (useRoundOver) {
        geo = createRoundOverBoxGeometry(w, h, d, radius, 2);
        this.bevelTrisAdded += 288;
      } else {
        geo = createChamferedBoxGeometry(w, h, d, radius, 1);
        this.bevelTrisAdded += 96;
      }
    } else {
      geo = new THREE.BoxGeometry(w, h, d);
    }
    this.addGeo(mat, geo, color, _m4);
  }

  addRoundOverBox(
    mat: ConstructionMatKey,
    color: string,
    w: number,
    h: number,
    d: number,
    radius: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    segments = 2,
  ): void {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, createRoundOverBoxGeometry(w, h, d, radius, segments), color, _m4);
  }

  addCylinder(
    mat: ConstructionMatKey,
    color: string,
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);

    const minR = Math.min(Math.abs(rTop), Math.abs(rBot));
    const absH = Math.abs(h);
    let geo: THREE.BufferGeometry;
    if (
      this.bevelMode !== 'none' &&
      mat !== 'glass' &&
      mat !== 'emissive' &&
      this.bevelTrisAdded < this.maxBevelTris &&
      segs >= 9 &&
      minR >= 0.006 &&
      absH >= 0.006
    ) {
      const clampedSegs = Math.max(10, Math.min(24, segs));
      const useRoundOver = this.bevelMode === 'roundover' && this.bevelTrisAdded < 10500;
      const r = Math.max(
        0.0006,
        Math.min(minR * 0.12, absH * 0.12, useRoundOver ? 0.011 : 0.009),
      );
      if (useRoundOver) {
        geo = createRoundOverCylinderGeometry(rTop, rBot, h, clampedSegs, r);
        this.bevelTrisAdded += clampedSegs * 14;
      } else {
        geo = createChamferedCylinderGeometry(rTop, rBot, h, clampedSegs, r);
        this.bevelTrisAdded += clampedSegs * 10;
      }
    } else {
      geo = new THREE.CylinderGeometry(rTop, rBot, h, segs);
    }
    this.addGeo(mat, geo, color, _m4);
  }

  addChamferCylinder(
    mat: ConstructionMatKey,
    color: string,
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    chamfer: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, createChamferedCylinderGeometry(rTop, rBot, h, segs, chamfer), color, _m4);
  }

  addRoundOverCylinder(
    mat: ConstructionMatKey,
    color: string,
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    radius: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, createRoundOverCylinderGeometry(rTop, rBot, h, segs, radius), color, _m4);
  }

  addTorus(
    mat: ConstructionMatKey,
    color: string,
    radius: number,
    tube: number,
    rSegs: number,
    tSegs: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, new THREE.TorusGeometry(radius, tube, rSegs, tSegs), color, _m4);
  }

  /** Extrudes a 2D shape in XY with positive determinant (`depth -> +Z` centered, or rotated). */
  addExtrude(
    mat: ConstructionMatKey,
    color: string,
    shape: THREE.Shape,
    depth: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    bevelThickness = 0,
  ): void {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevelThickness > 0,
      bevelThickness,
      bevelSize: bevelThickness * 0.75,
      bevelSegments: bevelThickness > 0 ? 1 : 0,
    });
    geo.translate(0, 0, -depth * 0.5);
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, geo, color, _m4);
  }

  addCone(
    mat: ConstructionMatKey,
    color: string,
    r: number,
    h: number,
    segs: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, new THREE.ConeGeometry(r, h, segs), color, _m4);
  }

  addSphere(
    mat: ConstructionMatKey,
    color: string,
    radius: number,
    wSegs: number,
    hSegs: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, new THREE.SphereGeometry(radius, wSegs, hSegs), color, _m4);
  }

  /** Sculpted revolved profile (toilets, mixer drums, buckets, tanks, hard hats). */
  addLathe(
    mat: ConstructionMatKey,
    color: string,
    profile: Array<[number, number]>,
    segs: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const pts = profile.map(([r, py]) => new THREE.Vector2(Math.max(0.0005, r), py));
    const geo = new THREE.LatheGeometry(pts, segs);
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, geo, color, _m4);
  }

  /** Smooth curved pipe, gooseneck faucet, coiled pneumatic hose or wire bail handle. */
  addTube(
    mat: ConstructionMatKey,
    color: string,
    points: Array<[number, number, number]>,
    radius: number,
    tubularSegs = 24,
    radialSegs = 10,
    closed = false,
  ): void {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([px, py, pz]) => new THREE.Vector3(px, py, pz)),
      closed,
      'centripetal',
    );
    const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, closed);
    this.addGeo(mat, geo, color);
  }

  /** Beveled rounded-rectangle prism (stitched concrete bags, tank lids, soft housings). */
  addBevelBox(
    mat: ConstructionMatKey,
    color: string,
    w: number,
    h: number,
    d: number,
    bevel: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const hw = Math.max(0.005, w * 0.5 - bevel);
    const hh = Math.max(0.005, h * 0.5 - bevel);
    const r = Math.min(bevel * 1.1, hw * 0.5, hh * 0.5);
    const s = new THREE.Shape();
    s.moveTo(-hw + r, -hh);
    s.lineTo(hw - r, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + r);
    s.lineTo(hw, hh - r);
    s.quadraticCurveTo(hw, hh, hw - r, hh);
    s.lineTo(-hw + r, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - r);
    s.lineTo(-hw, -hh + r);
    s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    const coreD = Math.max(0.004, d - bevel * 2);
    this.addExtrude(mat, color, s, coreD, x, y, z, rx, ry, rz, bevel);
  }

  /**
   * Crisp 45-degree machined chamfered prism (cabinet stiles, stainless appliance doors,
   * steel uprights, posts & mantels). Uses a straight octagonal CCW contour + 1-segment bevel
   * so all 12 edges catch sharp specular highlights at ultra-low triangle count.
   */
  addChamferBox(
    mat: ConstructionMatKey,
    color: string,
    w: number,
    h: number,
    d: number,
    chamfer: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const c = Math.max(0.001, Math.min(chamfer, w * 0.28, h * 0.28, d * 0.28));
    const hw = Math.max(0.003, w * 0.5 - c * 0.75);
    const hh = Math.max(0.003, h * 0.5 - c * 0.75);
    const ch = Math.min(c, hw * 0.6, hh * 0.6);
    const s = new THREE.Shape();
    s.moveTo(-hw + ch, -hh);
    s.lineTo(hw - ch, -hh);
    s.lineTo(hw, -hh + ch);
    s.lineTo(hw, hh - ch);
    s.lineTo(hw - ch, hh);
    s.lineTo(-hw + ch, hh);
    s.lineTo(-hw, hh - ch);
    s.lineTo(-hw, -hh + ch);
    s.closePath();
    const coreD = Math.max(0.003, d - c * 2);
    this.addExtrude(mat, color, s, coreD, x, y, z, rx, ry, rz, c);
  }

  /**
   * True 3D CNC-routed Shaker or Raised-Panel cabinet/interior door & wainscot assembly (`det = +1`).
   * Cuts a real `CW` `shape.holes` aperture inside the chamfered stile-and-rail outer frame, nests a
   * stepped 45-degree routed cove/chamfer inner profile collar, and seats a recessed or raised chamfered panel.
   * All geometry merges into `mat` with ZERO extra draw calls!
   */
  addRoutedShakerDoor(
    mat: ConstructionMatKey,
    frameColor: string,
    panelColor: string,
    w: number,
    h: number,
    thick: number,
    stileW: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    raisedCenter = false,
  ): void {
    const sw = Math.max(0.018, Math.min(stileW, w * 0.32, h * 0.32));
    const hw = w * 0.5;
    const hh = h * 0.5;
    const ch = Math.min(0.0035, thick * 0.22);

    // 1. Chamfered outer stile & rail frame with true CW center aperture
    const outer = new THREE.Shape();
    outer.moveTo(-hw + ch, -hh);
    outer.lineTo(hw - ch, -hh);
    outer.lineTo(hw, -hh + ch);
    outer.lineTo(hw, hh - ch);
    outer.lineTo(hw - ch, hh);
    outer.lineTo(-hw + ch, hh);
    outer.lineTo(-hw, hh - ch);
    outer.lineTo(-hw, -hh + ch);
    outer.closePath();

    const iw = Math.max(0.016, hw - sw);
    const ih = Math.max(0.016, hh - sw);
    const hole = new THREE.Path();
    hole.moveTo(-iw, -ih);
    hole.lineTo(-iw, ih);
    hole.lineTo(iw, ih);
    hole.lineTo(iw, -ih);
    hole.closePath();
    outer.holes.push(hole);

    this.addExtrude(mat, frameColor, outer, Math.max(0.006, thick - ch * 2), x, y, z, rx, ry, rz, ch);

    // 2. Stepped CNC router-bit inner ogee/chamfer lip collar
    const lipPad = Math.min(0.011, iw * 0.35, ih * 0.35);
    if (lipPad > 0.0025) {
      const collar = new THREE.Shape();
      collar.moveTo(-iw - 0.002, -ih - 0.002);
      collar.lineTo(iw + 0.002, -ih - 0.002);
      collar.lineTo(iw + 0.002, ih + 0.002);
      collar.lineTo(-iw - 0.002, ih + 0.002);
      collar.closePath();

      const i2w = Math.max(0.008, iw - lipPad);
      const i2h = Math.max(0.008, ih - lipPad);
      const cHole = new THREE.Path();
      cHole.moveTo(-i2w, -i2h);
      cHole.lineTo(-i2w, i2h);
      cHole.lineTo(i2w, i2h);
      cHole.lineTo(i2w, -i2h);
      cHole.closePath();
      collar.holes.push(cHole);

      this.addExtrude(mat, panelColor, collar, thick * 0.64, x, y, z, rx, ry, rz, Math.min(0.0025, thick * 0.14));
    }

    // 3. Recessed Shaker flat panel OR chamfered raised center fielding panel
    if (raisedCenter) {
      const rw = Math.max(0.02, (iw - lipPad * 0.7) * 2);
      const rh = Math.max(0.02, (ih - lipPad * 0.7) * 2);
      this.addChamferBox(mat, frameColor, rw, rh, thick * 0.88, Math.min(0.010, rw * 0.16, rh * 0.16), x, y, z, rx, ry, rz);
    } else {
      this.addBox(mat, panelColor, iw * 2 + 0.006, ih * 2 + 0.006, thick * 0.44, x, y, z, rx, ry, rz);
    }
  }

  /**
   * CNC-routed Ogee / Bullnose Countertop, Tabletop, Vanity Top, or Mantel Slab (`det = +1`).
   * Combines a stepped lower cove drip-lip, bullnose/chamfered main core, and upper ogee shoulder
   * with optional true `CW` `shape.holes` undermount sink/cooktop cutouts!
   */
  addRoutedOgeeSlab(
    mat: ConstructionMatKey,
    color: string,
    w: number,
    h: number,
    d: number,
    profileDepth: number,
    x: number,
    y: number,
    z: number,
    ry = 0,
    cutouts?: Array<{ cx: number; cz: number; w: number; d: number }>,
  ): void {
    const pd = Math.max(0.003, Math.min(profileDepth, h * 0.36, w * 0.12, d * 0.12));
    const buildPlanarShape = (sw: number, sd: number, ch: number): THREE.Shape => {
      const hw = Math.max(0.01, sw * 0.5);
      const hd = Math.max(0.01, sd * 0.5);
      const c = Math.min(ch, hw * 0.35, hd * 0.35);
      const s = new THREE.Shape();
      s.moveTo(-hw + c, -hd);
      s.lineTo(hw - c, -hd);
      s.lineTo(hw, -hd + c);
      s.lineTo(hw, hd - c);
      s.lineTo(hw - c, hd);
      s.lineTo(-hw + c, hd);
      s.lineTo(-hw, hd - c);
      s.lineTo(-hw, -hd + c);
      s.closePath();

      if (cutouts) {
        for (const holeSpec of cutouts) {
          const x0 = holeSpec.cx - holeSpec.w * 0.5;
          const x1 = holeSpec.cx + holeSpec.w * 0.5;
          // In `(x_2d = +X, y_2d = -Z)` rotated by `rx = -PI/2`, `y_2d = -cz`
          const y0 = -holeSpec.cz - holeSpec.d * 0.5;
          const y1 = -holeSpec.cz + holeSpec.d * 0.5;
          const hole = new THREE.Path();
          hole.moveTo(x0, y0);
          hole.lineTo(x0, y1);
          hole.lineTo(x1, y1);
          hole.lineTo(x1, y0);
          hole.closePath();
          s.holes.push(hole);
        }
      }
      return s;
    };

    const lowerH = h * 0.28;
    const midH = h * 0.46;
    const topH = h * 0.26;

    // Lower recessed drip-cove tier (`y - h*0.5 .. y - h*0.22`)
    const lowerGeo = new THREE.ExtrudeGeometry(buildPlanarShape(w - pd * 1.6, d - pd * 1.6, pd * 0.8), {
      depth: lowerH,
      bevelEnabled: false,
    });
    lowerGeo.rotateX(-Math.PI * 0.5);
    lowerGeo.translate(0, -h * 0.5, 0);

    // Full-width bullnose/chamfered belly tier
    const midGeo = new THREE.ExtrudeGeometry(buildPlanarShape(w, d, pd * 1.25), {
      depth: midH,
      bevelEnabled: true,
      bevelThickness: Math.min(0.0025, midH * 0.2),
      bevelSize: Math.min(0.0025, pd * 0.35),
      bevelSegments: 1,
    });
    midGeo.rotateX(-Math.PI * 0.5);
    midGeo.translate(0, -h * 0.5 + lowerH, 0);

    // Upper ogee setback crown tier (`top sits flush at y + h*0.5`)
    const topGeo = new THREE.ExtrudeGeometry(buildPlanarShape(w - pd * 1.1, d - pd * 1.1, pd * 0.9), {
      depth: topH,
      bevelEnabled: false,
    });
    topGeo.rotateX(-Math.PI * 0.5);
    topGeo.translate(0, h * 0.5 - topH, 0);

    _e.set(0, ry, 0);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, lowerGeo, color, _m4);
    this.addGeo(mat, midGeo, color, _m4);
    this.addGeo(mat, topGeo, color, _m4);
  }

  /**
   * Positive-determinant (`det = +1`) CNC-routed Ogee Crown, Stepped Baseboard, or Chair-Rail Molding.
   * Side profile is sketched `CCW` in `(x_2d = +Z, y_2d = +Y)` (`back wall = 0 -> front projection = +proj`),
   * extruded along `length`, centered, and rotated by `geo.rotateY(Math.PI * 0.5)` so local length runs along `X`,
   * height along `+Y`, and routed ogee relief faces `+Z`!
   */
  addRoutedCrownMolding(
    mat: ConstructionMatKey,
    color: string,
    length: number,
    height: number,
    projection: number,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    invertForBaseboard = false,
  ): void {
    const h = Math.max(0.02, height);
    const p = Math.max(0.012, projection);
    const hh = h * 0.5;
    const hp = p * 0.5;
    const prof = new THREE.Shape();

    if (invertForBaseboard) {
      // Baseboard profile (`y = -hh` floor shoe -> tall flat skirt -> top ogee cyma-reversa cap at `+hh`)
      prof.moveTo(-hp, -hh);
      prof.lineTo(hp, -hh);
      prof.lineTo(hp, -hh + h * 0.16);
      prof.lineTo(hp * 0.58, -hh + h * 0.24);
      prof.lineTo(hp * 0.58, hh - h * 0.28);
      prof.quadraticCurveTo(hp * 0.56, hh - h * 0.14, hp * 0.12, hh - h * 0.08);
      prof.lineTo(-hp * 0.35, hh);
      prof.lineTo(-hp, hh);
      prof.closePath();
    } else {
      // Classical Ogee Crown profile (`y = -hh` bottom fillet -> cove -> cyma-recta swell -> top fascia at `+hh`)
      prof.moveTo(-hp, -hh);
      prof.lineTo(-hp * 0.32, -hh);
      prof.lineTo(-hp * 0.32, -hh + h * 0.16);
      prof.quadraticCurveTo(-hp * 0.05, -hh + h * 0.32, hp * 0.22, 0);
      prof.quadraticCurveTo(hp * 0.62, h * 0.24, hp * 0.88, hh - h * 0.16);
      prof.lineTo(hp, hh - h * 0.16);
      prof.lineTo(hp, hh);
      prof.lineTo(-hp, hh);
      prof.closePath();
    }

    // In THREE.Shape (XY), rotateY(+PI/2) maps `(x_2d -> -Z, y_2d -> +Y, +Z_extrude -> +X)`.
    // Using `rotateY(-PI/2)` maps `(x_2d -> +Z, y_2d -> +Y, +Z_extrude -> -X)` with `det = +1`!
    const geo = new THREE.ExtrudeGeometry(prof, {
      depth: length,
      bevelEnabled: false,
      curveSegments: 5,
    });
    geo.translate(0, 0, -length * 0.5);
    geo.rotateY(-Math.PI * 0.5);

    _e.set(0, rotY, 0);
    _q.setFromEuler(_e);
    _v.set(x, y, z);
    _m4.compose(_v, _q, _s);
    this.addGeo(mat, geo, color, _m4);
  }

  /**
   * Physical MEP / Appliance & Cable Hookup Routing (`addRoutedHookupLine`):
   * Emits a smooth centripetal spline hose/conduit/duct with hex compression nut collars at both ends.
   */
  addRoutedHookupLine(
    lineMat: ConstructionMatKey,
    lineColor: string,
    fittingColor: string,
    points: Array<[number, number, number]>,
    radius: number,
    tubularSegs = 18,
  ): void {
    if (points.length < 2) return;
    this.addTube(lineMat, lineColor, points, radius, tubularSegs, 8, false);
    for (const idx of [0, points.length - 1]) {
      const pt = points[idx]!;
      const adj = points[idx === 0 ? 1 : points.length - 2]!;
      const dir = new THREE.Vector3(adj[0] - pt[0], adj[1] - pt[1], adj[2] - pt[2]);
      if (dir.lengthSq() < 1e-8) continue;
      dir.normalize();
      _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      _v.set(pt[0], pt[1], pt[2]);
      _m4.compose(_v, _q, _s);
      this.addGeo('metal', new THREE.CylinderGeometry(radius * 1.48, radius * 1.48, radius * 2.2, 6), fittingColor, _m4);
    }
  }

  flush(
    parent: THREE.Group,
    mats: ConstructionMaterialSet,
    disposablesGeo: THREE.BufferGeometry[],
    prefix: string,
  ): void {
    (Object.keys(this.buckets) as ConstructionMatKey[]).forEach((key) => {
      const list = this.buckets[key];
      if (list.length === 0) return;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      this.buckets[key] = [];
      if (!merged) return;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      disposablesGeo.push(merged);
      const mesh = new THREE.Mesh(merged, mats[key]);
      mesh.name = `${prefix}_${key}`;
      mesh.castShadow = key !== 'glass';
      mesh.receiveShadow = key !== 'glass';
      if (key === 'glass') {
        mesh.userData.ignoreCollider = true;
      }
      parent.add(mesh);
    });
  }
}

/**
 * Grounds a constructed `body` group inside `root` using `computeSolidAssetBox` so Sanity Gate
 * always reports `minY = 0.00mm` and `XZ drift = 0.0mm`. Returns exact shift vector.
 */
export function groundConstructionRoot(
  root: THREE.Group,
  body: THREE.Group,
): [number, number, number] {
  const box = computeSolidAssetBox(root);
  const center = new THREE.Vector3();
  box.getCenter(center);
  const sx = -center.x;
  const sy = -box.min.y;
  const sz = -center.z;
  body.position.set(sx, sy, sz);
  root.updateMatrixWorld(true);
  return [sx, sy, sz];
}

export function makeDefaultEulerForAxis(axis: [number, number, number]): [number, number, number] {
  const v = new THREE.Vector3(axis[0], axis[1], axis[2]).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), v);
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  return [Number(e.x.toFixed(4)), Number(e.y.toFixed(4)), Number(e.z.toFixed(4))];
}

export function makeSocket(
  id: string,
  socketId: string,
  role: PartSocket['role'],
  label: string,
  protocol: string,
  pos: [number, number, number],
  axis: [number, number, number],
  connectsToId?: string,
): PartSocket {
  return {
    id,
    socketId,
    role,
    label,
    protocol,
    position: [Number(pos[0].toFixed(4)), Number(pos[1].toFixed(4)), Number(pos[2].toFixed(4))],
    axis,
    rotationEuler: makeDefaultEulerForAxis(axis),
    connectsToId,
    interfaceSpec: { clearanceM: 0.02 },
  };
}

export function finalizeConstructionAsset(
  root: THREE.Group,
  body: THREE.Group,
  mats: ConstructionMaterialSet,
  disposablesGeo: THREE.BufferGeometry[],
  sockets: PartSocket[],
  vrmAnchors: VrmAnchor[] = [],
  updateFn?: (dt: number, elapsed: number, explodeM: number) => void,
  needsContinuousLoop = false,
  interactiveBridge?: AssetInteractiveBridge,
): GeneratedAssetHandle {
  const [sx, sy, sz] = groundConstructionRoot(root, body);
  const shiftedSockets: PartSocket[] = sockets.map((s) => ({
    ...s,
    position: [
      Number((s.position[0] + sx).toFixed(4)),
      Number((s.position[1] + sy).toFixed(4)),
      Number((s.position[2] + sz).toFixed(4)),
    ],
  }));
  const shiftedAnchors: VrmAnchor[] = vrmAnchors.map((a) => ({
    ...a,
    position: [
      Number((a.position[0] + sx).toFixed(4)),
      Number((a.position[1] + sy).toFixed(4)),
      Number((a.position[2] + sz).toFixed(4)),
    ],
  }));

  return {
    root,
    interactiveBridge,
    vrmAnchors: shiftedAnchors,
    partSockets: shiftedSockets,
    needsContinuousLoop,
    update: (dt, elapsed, explodeM) => {
      if (updateFn) updateFn(dt, elapsed, explodeM);
    },
    dispose: () => {
      disposablesGeo.forEach((g) => g.dispose());
      mats.dispose();
    },
  };
}

export type ConstructionBuilderFn = (
  recipe: ProceduralRecipe,
  _materials: unknown,
  isSoftwareGl: boolean,
) => GeneratedAssetHandle;
