import * as THREE from 'three';
import { hash01 } from '../../utils/hash';

export type SeatingSurfacePattern =
  | 'linen_weave'
  | 'velvet_plush'
  | 'boucle_tweed'
  | 'corduroy_rib'
  | 'leather_grain'
  | 'leather_ribbed'
  | 'tufted_diamond'
  | 'ergo_mesh'
  | 'wood_grain'
  | 'rattan_weave';

export interface SeatingTextureBundle {
  albedoMap: THREE.DataTexture | null;
  normalMap: THREE.DataTexture | null;
  roughnessMap: THREE.DataTexture | null;
}

const MAX_SEATING_TEXTURE_CACHE = 32;
const MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY = '__MGF_SKIP_PROCEDURAL_TEXTURES__';
const _seatingTextureCache = new Map<string, SeatingTextureBundle>();

function isSkipProceduralTexturesActive(): boolean {
  return Boolean((globalThis as Record<string, unknown>)[MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY]);
}

function stampSharedTexCache(tex: THREE.Texture | null): void {
  if (!tex) return;
  tex.userData = { ...(tex.userData ?? {}), _mgfSharedTexCache: true };
}

function disposeSeatingTextureBundle(bundle: SeatingTextureBundle | undefined): void {
  if (!bundle) return;
  const unique = new Set<THREE.Texture>();
  if (bundle.albedoMap) unique.add(bundle.albedoMap);
  if (bundle.normalMap) unique.add(bundle.normalMap);
  if (bundle.roughnessMap) unique.add(bundle.roughnessMap);
  for (const tex of unique) {
    tex.dispose();
  }
}

function putSeatingTextureCache(key: string, bundle: SeatingTextureBundle): SeatingTextureBundle {
  if (_seatingTextureCache.has(key)) {
    _seatingTextureCache.delete(key);
  } else if (_seatingTextureCache.size >= MAX_SEATING_TEXTURE_CACHE) {
    const oldestKey = _seatingTextureCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = _seatingTextureCache.get(oldestKey);
      _seatingTextureCache.delete(oldestKey);
      disposeSeatingTextureBundle(evicted);
    }
  }
  _seatingTextureCache.set(key, bundle);
  return bundle;
}

export function getSeatingTextureCacheSize(): number {
  return _seatingTextureCache.size;
}

function fbm2D(x: number, y: number, seed: number): number {
  const hash = (ix: number, iy: number) => hash01(`st_${ix}_${iy}`, seed);
  const sample = (sx: number, sy: number) => {
    const ix = Math.floor(sx);
    const iy = Math.floor(sy);
    const fx = sx - ix;
    const fy = sy - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy);
    const b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1);
    const d = hash(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  return (
    sample(x, y) * 0.55 +
    sample(x * 2.03 + 11.7, y * 2.03 + 5.1) * 0.30 +
    sample(x * 4.11 + 23.4, y * 4.11 + 17.9) * 0.15
  );
}

/**
 * Generates sRGB-accurate procedural PBR Albedo, Sobel Normal, and Roughness DataTextures
 * for designer upholstery fabrics, supple full-grain leather, tufted quilting, breathable
 * ergonomic office mesh, sculpted wood veneer, and woven rattan cane.
 *
 * CRITICAL COLOR LAW: THREE.Color stores Linear RGB internally; every pixel is converted
 * via `col.convertLinearToSRGB()` prior to byte quantization so `SRGBColorSpace` never
 * double-darkens fabrics, leathers, or woods.
 */
export function createSeatingSurfaceTextures(options: {
  pattern: SeatingSurfacePattern;
  primaryHex: string;
  secondaryHex: string;
  seed: number;
  repeatU?: number;
  repeatV?: number;
  disposables: Array<{ dispose: () => void }>;
}): SeatingTextureBundle {
  const repeatU = options.repeatU ?? 2;
  const repeatV = options.repeatV ?? 2;
  const primNorm = String(options.primaryHex || '#808080').trim().toLowerCase();
  const secNorm = String(options.secondaryHex || '#404040').trim().toLowerCase();

  if (isSkipProceduralTexturesActive()) {
    const fastKey = `fast|${primNorm}|${repeatU}|${repeatV}`;
    const fastHit = _seatingTextureCache.get(fastKey);
    if (fastHit) {
      _seatingTextureCache.delete(fastKey);
      _seatingTextureCache.set(fastKey, fastHit);
      return fastHit;
    }
    const cFast = new THREE.Color(options.primaryHex || '#808080').convertLinearToSRGB();
    const fastData = new Uint8Array([
      Math.round(THREE.MathUtils.clamp(cFast.r, 0, 1) * 255),
      Math.round(THREE.MathUtils.clamp(cFast.g, 0, 1) * 255),
      Math.round(THREE.MathUtils.clamp(cFast.b, 0, 1) * 255),
      255,
    ]);
    const fastAlbedo = new THREE.DataTexture(fastData, 1, 1, THREE.RGBAFormat);
    fastAlbedo.colorSpace = THREE.SRGBColorSpace;
    fastAlbedo.wrapS = THREE.RepeatWrapping;
    fastAlbedo.wrapT = THREE.RepeatWrapping;
    fastAlbedo.repeat.set(repeatU, repeatV);
    fastAlbedo.needsUpdate = true;
    stampSharedTexCache(fastAlbedo);
    return putSeatingTextureCache(fastKey, {
      albedoMap: fastAlbedo,
      normalMap: null,
      roughnessMap: null,
    });
  }

  const cacheKey = `full|${options.pattern}|${primNorm}|${secNorm}|${options.seed}|${repeatU}|${repeatV}`;
  const cached = _seatingTextureCache.get(cacheKey);
  if (cached) {
    _seatingTextureCache.delete(cacheKey);
    _seatingTextureCache.set(cacheKey, cached);
    return cached;
  }

  const size = 256;
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const heightField = new Float32Array(size * size);

  const cPrim = new THREE.Color(options.primaryHex);
  const cSec = new THREE.Color(options.secondaryHex);
  const cWork = new THREE.Color();

  const { pattern, seed } = options;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const idx = py * size + px;

      let blend = 0;
      let h = 0.5;
      let rough = 0.85;

      if (pattern === 'linen_weave') {
        const warp = Math.sin(u * Math.PI * 52) * 0.5 + 0.5;
        const weft = Math.sin(v * Math.PI * 52) * 0.5 + 0.5;
        const checker = ((Math.floor(u * 26) + Math.floor(v * 26)) & 1) === 0;
        const slub = fbm2D(u * 14, v * 14, seed);
        const thread = checker ? warp * 0.72 + weft * 0.28 : weft * 0.72 + warp * 0.28;
        blend = THREE.MathUtils.clamp((1 - thread) * 0.42 + (slub - 0.5) * 0.24, 0, 1);
        h = 0.35 + thread * 0.48 + (slub - 0.5) * 0.14;
        rough = 0.86 + (1 - thread) * 0.08;
      } else if (pattern === 'velvet_plush') {
        const nap = fbm2D(u * 6.5, v * 4.5, seed);
        const fine = fbm2D(u * 38, v * 38, seed + 17);
        const sheenBand = Math.sin(v * Math.PI * 2 + nap * 2.4) * 0.5 + 0.5;
        blend = THREE.MathUtils.clamp(sheenBand * 0.35 + (fine - 0.5) * 0.18, 0, 1);
        h = 0.45 + nap * 0.26 + fine * 0.16;
        rough = 0.78 + fine * 0.14;
      } else if (pattern === 'boucle_tweed') {
        const loop = fbm2D(u * 28, v * 28, seed);
        const knot = Math.pow(Math.abs(Math.sin(u * Math.PI * 30 + loop * 4.2) * Math.cos(v * Math.PI * 30 - loop * 3.8)), 0.7);
        blend = THREE.MathUtils.clamp(knot * 0.62 + (loop - 0.5) * 0.34, 0, 1);
        h = 0.25 + knot * 0.62 + loop * 0.14;
        rough = 0.88 + (1 - knot) * 0.08;
      } else if (pattern === 'corduroy_rib') {
        const wale = Math.sin(u * Math.PI * 36) * 0.5 + 0.5;
        const rib = Math.pow(wale, 0.55);
        const pile = fbm2D(u * 24, v * 40, seed);
        blend = THREE.MathUtils.clamp((1 - rib) * 0.65 + (pile - 0.5) * 0.16, 0, 1);
        h = 0.18 + rib * 0.72 + pile * 0.1;
        rough = 0.82 + (1 - rib) * 0.12;
      } else if (pattern === 'leather_grain') {
        const pebble = fbm2D(u * 34, v * 34, seed);
        const crease = fbm2D(u * 7.5, v * 9.5, seed + 41);
        const pore = Math.abs(pebble - 0.5) * 2.0;
        blend = THREE.MathUtils.clamp((1 - crease) * 0.38 + (1 - pore) * 0.18, 0, 1);
        h = 0.42 + pore * 0.28 + crease * 0.24;
        rough = 0.36 + (1 - pore) * 0.16 + (1 - crease) * 0.08;
      } else if (pattern === 'leather_ribbed') {
        const channel = Math.abs(Math.sin(v * Math.PI * 7));
        const puff = Math.pow(channel, 0.36);
        const grain = fbm2D(u * 30, v * 30, seed);
        const stitchLine = Math.exp(-Math.pow(channel, 2) * 90);
        blend = THREE.MathUtils.clamp((1 - puff) * 0.58 + (grain - 0.5) * 0.14 + stitchLine * 0.28, 0, 1);
        h = 0.15 + puff * 0.75 + grain * 0.08;
        rough = 0.34 + stitchLine * 0.38 + (1 - grain) * 0.1;
      } else if (pattern === 'tufted_diamond') {
        const diagA = Math.abs(Math.sin((u * 4 + v * 4) * Math.PI));
        const diagB = Math.abs(Math.sin((u * 4 - v * 4) * Math.PI));
        const crease = Math.min(diagA, diagB);
        const puff = Math.pow(THREE.MathUtils.clamp(crease, 0, 1), 0.42);
        const buttonDist = Math.hypot(
          ((u * 4 + 0.5) % 1) - 0.5,
          ((v * 4 + 0.5) % 1) - 0.5,
        );
        const dimple = THREE.MathUtils.smoothstep(buttonDist, 0.04, 0.26);
        const fabric = fbm2D(u * 26, v * 26, seed);
        const hVal = puff * (0.45 + 0.55 * dimple);
        blend = THREE.MathUtils.clamp((1 - hVal) * 0.62 + (fabric - 0.5) * 0.12, 0, 1);
        h = 0.14 + hVal * 0.78 + fabric * 0.06;
        rough = 0.58 + (1 - hVal) * 0.24;
      } else if (pattern === 'ergo_mesh') {
        const cellX = Math.sin(u * Math.PI * 44) * 0.5 + 0.5;
        const cellY = Math.sin(v * Math.PI * 44) * 0.5 + 0.5;
        const hole = cellX * cellY;
        const strand = hole < 0.34 ? 0.12 : 0.88;
        blend = THREE.MathUtils.clamp(1 - strand, 0, 1);
        h = strand * 0.8 + 0.1;
        rough = strand > 0.5 ? 0.54 : 0.92;
      } else if (pattern === 'wood_grain') {
        const warp = fbm2D(u * 3.5, v * 1.4, seed) * 0.35;
        const ring = Math.sin((u * 14 + warp * 9.5) * Math.PI) * 0.5 + 0.5;
        const streak = fbm2D(u * 36, v * 6, seed + 13);
        blend = THREE.MathUtils.clamp(ring * 0.62 + streak * 0.26, 0, 1);
        h = 0.38 + ring * 0.36 + streak * 0.18;
        rough = 0.36 + (1 - ring) * 0.16;
      } else {
        // rattan_weave
        const gx = Math.floor(u * 16);
        const gy = Math.floor(v * 16);
        const fx = (u * 16) % 1;
        const fy = (v * 16) % 1;
        const over = ((gx + gy) & 1) === 0;
        const band = over ? Math.sin(fy * Math.PI) : Math.sin(fx * Math.PI);
        const gap = Math.min(Math.sin(fx * Math.PI), Math.sin(fy * Math.PI)) < 0.2 ? 0.15 : 1.0;
        const cane = band * gap;
        blend = THREE.MathUtils.clamp(1 - cane * 0.85, 0, 1);
        h = 0.15 + cane * 0.78;
        rough = 0.56 + (1 - cane) * 0.32;
      }

      heightField[idx] = h;
      cWork.copy(cPrim).lerp(cSec, blend);
      // Slight ambient micro-cavity darkening in deep seams
      const ao = 0.86 + 0.18 * h;
      cWork.multiplyScalar(ao);
      cWork.convertLinearToSRGB();

      const o = idx * 4;
      albedoData[o] = Math.round(THREE.MathUtils.clamp(cWork.r, 0, 1) * 255);
      albedoData[o + 1] = Math.round(THREE.MathUtils.clamp(cWork.g, 0, 1) * 255);
      albedoData[o + 2] = Math.round(THREE.MathUtils.clamp(cWork.b, 0, 1) * 255);
      albedoData[o + 3] = 255;

      const rByte = Math.round(THREE.MathUtils.clamp(rough, 0.08, 0.98) * 255);
      roughData[o] = rByte;
      roughData[o + 1] = rByte;
      roughData[o + 2] = rByte;
      roughData[o + 3] = 255;
    }
  }

  // Sobel normal map derivation
  const normalData = new Uint8Array(size * size * 4);
  const strength = pattern === 'tufted_diamond' || pattern === 'leather_ribbed' || pattern === 'corduroy_rib' ? 3.2 : 2.1;
  for (let py = 0; py < size; py++) {
    const ym = (py - 1 + size) % size;
    const yp = (py + 1) % size;
    for (let px = 0; px < size; px++) {
      const xm = (px - 1 + size) % size;
      const xp = (px + 1) % size;
      const hL = heightField[py * size + xm];
      const hR = heightField[py * size + xp];
      const hD = heightField[yp * size + px];
      const hU = heightField[ym * size + px];
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const o = (py * size + px) * 4;
      normalData[o] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normalData[o + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normalData[o + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[o + 3] = 255;
    }
  }

  const albedoMap = new THREE.DataTexture(albedoData, size, size, THREE.RGBAFormat);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.repeat.set(repeatU, repeatV);
  albedoMap.needsUpdate = true;

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatU, repeatV);
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatU, repeatV);
  roughnessMap.needsUpdate = true;

  stampSharedTexCache(albedoMap);
  stampSharedTexCache(normalMap);
  stampSharedTexCache(roughnessMap);

  return putSeatingTextureCache(cacheKey, { albedoMap, normalMap, roughnessMap });
}
