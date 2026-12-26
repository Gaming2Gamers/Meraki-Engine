import * as THREE from 'three';
import { hash01, tileableFbm2D } from '../utils/hash';

export interface TrexSkinTextureSuite {
  dorsalMap: THREE.CanvasTexture | null;
  dorsalNormalMap: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
  ventralMap: THREE.CanvasTexture | null;
  ventralNormalMap: THREE.CanvasTexture | null;
  scuteLegMap: THREE.CanvasTexture | null;
  scuteLegNormalMap: THREE.CanvasTexture | null;
  irisMap: THREE.CanvasTexture | null;
  toothMap: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null; // Backward-compatible alias
}

const MAX_TREX_TEXTURE_CACHE = 32;
const MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY = '__MGF_SKIP_PROCEDURAL_TEXTURES__';
const _trexTextureCache = new Map<string, TrexSkinTextureSuite>();

function isSkipProceduralTexturesActive(): boolean {
  return Boolean((globalThis as Record<string, unknown>)[MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY]);
}

function stampSharedTexCache(tex: THREE.Texture | null): void {
  if (!tex) return;
  tex.userData = { ...(tex.userData ?? {}), _mgfSharedTexCache: true };
}

function makeNullTrexTextureSuite(): TrexSkinTextureSuite {
  return {
    dorsalMap: null,
    dorsalNormalMap: null,
    roughnessMap: null,
    ventralMap: null,
    ventralNormalMap: null,
    scuteLegMap: null,
    scuteLegNormalMap: null,
    irisMap: null,
    toothMap: null,
    bumpMap: null,
  };
}

function disposeTrexTextureSuite(suite: TrexSkinTextureSuite | undefined): void {
  if (!suite) return;
  const unique = new Set<THREE.Texture>();
  for (const tex of [
    suite.dorsalMap,
    suite.dorsalNormalMap,
    suite.roughnessMap,
    suite.ventralMap,
    suite.ventralNormalMap,
    suite.scuteLegMap,
    suite.scuteLegNormalMap,
    suite.irisMap,
    suite.toothMap,
    suite.bumpMap,
  ]) {
    if (tex) unique.add(tex);
  }
  for (const tex of unique) {
    tex.dispose();
  }
}

function putTrexTextureCache(key: string, suite: TrexSkinTextureSuite): TrexSkinTextureSuite {
  if (_trexTextureCache.has(key)) {
    _trexTextureCache.delete(key);
  } else if (_trexTextureCache.size >= MAX_TREX_TEXTURE_CACHE) {
    const oldestKey = _trexTextureCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = _trexTextureCache.get(oldestKey);
      _trexTextureCache.delete(oldestKey);
      disposeTrexTextureSuite(evicted);
    }
  }
  _trexTextureCache.set(key, suite);
  return suite;
}

export function getTrexTextureCacheSize(): number {
  return _trexTextureCache.size;
}

/**
 * Converts a tileable grayscale heightfield Float32Array [0..1] into a crisp
 * tangent-space RGB normal map via 3x3 Sobel gradients (wraps cleanly across tile edges).
 */
function buildNormalMapFromHeightfield(
  height: Float32Array,
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const o = (y * size + x) * 4;
      img.data[o] = THREE.MathUtils.clamp(Math.round((nx * 0.5 + 0.5) * 255), 0, 255);
      img.data[o + 1] = THREE.MathUtils.clamp(Math.round((ny * 0.5 + 0.5) * 255), 0, 255);
      img.data[o + 2] = THREE.MathUtils.clamp(Math.round((nz * 0.5 + 0.5) * 255), 0, 255);
      img.data[o + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  stampSharedTexCache(tex);
  return tex;
}

/**
 * Generates a high-definition 512x512 synchronized Paleoart Reptilian PBR Texture Suite:
 * - Multi-scale Voronoi pebble scales + larger interspersed dermal rosette scales + skin tension creases
 * - True Tangent-Space Normal Map (`dorsalNormalMap`) via Sobel filter for razor-sharp raking light!
 * - Organic Stan-Winston / Prehistoric-Planet mottled tiger-bar predator coloration (`dorsalMap`)
 * - High-contrast leather roughness map (`roughnessMap`: dusty matte creases vs burnished scale crowns)
 * - Overlapping horizontal avian scutella shin/toe plates (`scuteLegMap` + `scuteLegNormalMap`)
 * - Fibrous golden-amber predator eye iris with dark limbal ring & razor vertical slit pupil (`irisMap`)
 * - Root-to-crown weathered ivory enamel tooth gradient (`toothMap`)
 * 100% deterministic via `hash01` + `tileableFbm2D` (zero `Math.random()`, zero external files).
 */
export function createTrexSkinTextureSuite(options: {
  seed: number;
  baseColorHex: string;
  accentColorHex: string;
  stripeIntensity?: number;
  isAlphaObsidian?: boolean;
  isFossilBone?: boolean;
  disposables: Array<{ dispose: () => void }>;
}): TrexSkinTextureSuite {
  if (isSkipProceduralTexturesActive() || typeof document === 'undefined') {
    return makeNullTrexTextureSuite();
  }

  const {
    seed,
    baseColorHex,
    accentColorHex,
    stripeIntensity = 0.88,
    isAlphaObsidian = false,
    isFossilBone = false,
  } = options;

  const cacheKey = `${seed}|${String(baseColorHex || '#495338').trim().toLowerCase()}|${String(accentColorHex || '#e2a23b').trim().toLowerCase()}|${Number(stripeIntensity).toFixed(4)}|${isAlphaObsidian ? 1 : 0}|${isFossilBone ? 1 : 0}`;
  const cached = _trexTextureCache.get(cacheKey);
  if (cached) {
    _trexTextureCache.delete(cacheKey);
    _trexTextureCache.set(cacheKey, cached);
    return cached;
  }

  const size = 512;
  const baseCol = new THREE.Color(baseColorHex || '#495338');
  const accentCol = new THREE.Color(accentColorHex || '#e2a23b');
  const darkStripeCol = isFossilBone
    ? baseCol.clone().multiplyScalar(0.64)
    : isAlphaObsidian
      ? new THREE.Color('#090a0e')
      : baseCol.clone().multiplyScalar(0.28).lerp(new THREE.Color('#17140f'), 0.52);
  const warmHighlightCol = isFossilBone
    ? baseCol.clone().lerp(new THREE.Color('#efe4cd'), 0.48)
    : isAlphaObsidian
      ? baseCol.clone().lerp(accentCol, 0.24)
      : baseCol.clone().lerp(accentCol, 0.34).lerp(new THREE.Color('#b89a60'), 0.28);
  const russetSpotCol = isFossilBone
    ? baseCol.clone().multiplyScalar(0.86)
    : isAlphaObsidian
      ? new THREE.Color('#4a271b')
      : new THREE.Color('#6b482c').lerp(baseCol, 0.35);
  const bellyCol = isFossilBone
    ? baseCol.clone().lerp(new THREE.Color('#dfd0b3'), 0.35)
    : isAlphaObsidian
      ? baseCol.clone().lerp(new THREE.Color('#5a473c'), 0.42)
      : baseCol.clone().lerp(new THREE.Color('#ceb88b'), 0.58);

  // 1. Dual-Scale Tileable Voronoi Grids: Fine pebble scales (34x34) + Larger dermal rosette osteoderms (12x12)
  const fineN = 34;
  const fineX = new Float32Array(fineN * fineN);
  const fineY = new Float32Array(fineN * fineN);
  const fineV = new Float32Array(fineN * fineN);
  for (let gy = 0; gy < fineN; gy++) {
    for (let gx = 0; gx < fineN; gx++) {
      const idx = gy * fineN + gx;
      fineX[idx] = gx + 0.16 + hash01(`fx_${gx}_${gy}`, seed) * 0.68;
      fineY[idx] = gy + 0.16 + hash01(`fy_${gx}_${gy}`, seed) * 0.68;
      fineV[idx] = hash01(`fv_${gx}_${gy}`, seed);
    }
  }

  const macroN = 12;
  const macroX = new Float32Array(macroN * macroN);
  const macroY = new Float32Array(macroN * macroN);
  const macroHasBoss = new Float32Array(macroN * macroN);
  for (let gy = 0; gy < macroN; gy++) {
    for (let gx = 0; gx < macroN; gx++) {
      const idx = gy * macroN + gx;
      macroX[idx] = gx + 0.2 + hash01(`mx_${gx}_${gy}`, seed + 51) * 0.6;
      macroY[idx] = gy + 0.2 + hash01(`my_${gx}_${gy}`, seed + 51) * 0.6;
      macroHasBoss[idx] = hash01(`mb_${gx}_${gy}`, seed + 51) > 0.58 ? 1.0 : 0.0;
    }
  }

  const dorsalCanvas = document.createElement('canvas');
  dorsalCanvas.width = size;
  dorsalCanvas.height = size;
  const dCtx = dorsalCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const dorsalHeight = new Float32Array(size * size);

  if (!dCtx || !rCtx) {
    return {
      dorsalMap: null,
      dorsalNormalMap: null,
      roughnessMap: null,
      ventralMap: null,
      ventralNormalMap: null,
      scuteLegMap: null,
      scuteLegNormalMap: null,
      irisMap: null,
      toothMap: null,
      bumpMap: null,
    };
  }

  const dImg = dCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const tmpCol = new THREE.Color();

  for (let py = 0; py < size; py++) {
    const v = py / size; // 0 & 1 = dorsal spine top, 0.5 = ventral belly underside
    const dorsalMask = Math.pow(Math.max(0, Math.cos(v * Math.PI * 2) * 0.5 + 0.5), 0.78);
    const lateralBand = Math.exp(-Math.pow((Math.abs(v - 0.5) - 0.25) / 0.14, 2));

    for (let px = 0; px < size; px++) {
      const u = px / size;

      // Fine Voronoi tuberculate pebble scales
      const fx = u * fineN;
      const fy = v * fineN;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);

      let d1 = 9.0;
      let d2 = 9.0;
      let cellTone = 0.5;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = (iy + oy + fineN) % fineN;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = (ix + ox + fineN) % fineN;
          const idx = ny * fineN + nx;
          let dx = fineX[idx] - fx;
          let dy = fineY[idx] - fy;
          if (dx > fineN * 0.5) dx -= fineN;
          if (dx < -fineN * 0.5) dx += fineN;
          if (dy > fineN * 0.5) dy -= fineN;
          if (dy < -fineN * 0.5) dy += fineN;
          const dist = Math.hypot(dx, dy);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            cellTone = fineV[idx];
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }
      const fineEdge = THREE.MathUtils.clamp((d2 - d1) * 2.6, 0, 1);
      const fineCrown = Math.pow(fineEdge, 0.48) * (0.76 + 0.24 * cellTone);

      // Interspersed larger armored dermal rosette bosses (strongest on dorsal & upper flanks!)
      const mx = u * macroN;
      const my = v * macroN;
      const mix = Math.floor(mx);
      const miy = Math.floor(my);
      let rosetteBoss = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = (miy + oy + macroN) % macroN;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = (mix + ox + macroN) % macroN;
          const idx = ny * macroN + nx;
          if (macroHasBoss[idx] < 0.5) continue;
          let dx = macroX[idx] - mx;
          let dy = macroY[idx] - my;
          if (dx > macroN * 0.5) dx -= macroN;
          if (dx < -macroN * 0.5) dx += macroN;
          if (dy > macroN * 0.5) dy -= macroN;
          if (dy < -macroN * 0.5) dy += macroN;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.34) {
            const dome = Math.cos((dist / 0.34) * Math.PI * 0.5);
            rosetteBoss = Math.max(rosetteBoss, dome * dome);
          }
        }
      }
      rosetteBoss *= dorsalMask;

      // Multi-octave tileable organic camouflage & skin-fold wrinkles
      const nMacro = tileableFbm2D(u, v, 4, seed + 17, 3);
      const nMid = tileableFbm2D(u, v, 8, seed + 73, 3);
      const nMicro = tileableFbm2D(u, v, 16, seed + 131, 2);

      // Transverse skin creases along torso/neck
      const skinWrinkle = Math.pow(Math.sin((u * 18 + (nMacro - 0.5) * 1.8) * Math.PI * 2) * 0.5 + 0.5, 1.4);

      // Broken predatory dorsal tiger-stripes tapering down flanks (classic Jurassic T-Rex banding!)
      const warpU = u * 6.0 + (nMacro - 0.5) * 1.15 + (nMid - 0.5) * 0.42;
      const stripeWave = Math.sin(warpU * Math.PI * 2);
      const stripeMask =
        THREE.MathUtils.smoothstep(stripeWave, 0.12, 0.68) *
        THREE.MathUtils.clamp(dorsalMask * 1.38 - 0.22, 0, 1) *
        stripeIntensity;

      // Subtle mottled crocodile/leopard flank dappling
      const flankMottle = THREE.MathUtils.smoothstep(nMid, 0.54, 0.80) * lateralBand * 0.52;

      // Compose natural predator color
      tmpCol.copy(bellyCol).lerp(baseCol, THREE.MathUtils.smoothstep(dorsalMask, 0.12, 0.56));
      tmpCol.lerp(russetSpotCol, THREE.MathUtils.smoothstep(nMacro, 0.42, 0.72) * dorsalMask * 0.36);
      tmpCol.lerp(warmHighlightCol, flankMottle + rosetteBoss * 0.28);
      tmpCol.lerp(darkStripeCol, stripeMask * 0.82);

      // Crisp crevice ambient occlusion + subtle scale peak highlighting
      const combinedHeight = THREE.MathUtils.clamp(
        fineCrown * 0.58 + rosetteBoss * 0.32 + skinWrinkle * 0.14 + nMicro * 0.08,
        0,
        1,
      );
      dorsalHeight[py * size + px] = combinedHeight;

      const aoShade = (0.76 + 0.28 * fineCrown) * (0.92 + 0.10 * skinWrinkle) * (1.0 + rosetteBoss * 0.14);
      const o = (py * size + px) * 4;
      dImg.data[o] = THREE.MathUtils.clamp(Math.round(tmpCol.r * aoShade * 255), 0, 255);
      dImg.data[o + 1] = THREE.MathUtils.clamp(Math.round(tmpCol.g * aoShade * 255), 0, 255);
      dImg.data[o + 2] = THREE.MathUtils.clamp(Math.round(tmpCol.b * aoShade * 255), 0, 255);
      dImg.data[o + 3] = 255;

      // Roughness: dusty matte crevices (0.94) vs naturally burnished reptile scale crowns & osteoderms (0.54)
      const roughVal = THREE.MathUtils.clamp(
        Math.round((0.94 - fineCrown * 0.28 - rosetteBoss * 0.14 - (isAlphaObsidian ? 0.07 : 0)) * 255),
        104,
        246,
      );
      rImg.data[o] = roughVal;
      rImg.data[o + 1] = roughVal;
      rImg.data[o + 2] = roughVal;
      rImg.data[o + 3] = 255;
    }
  }

  dCtx.putImageData(dImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const dorsalMap = new THREE.CanvasTexture(dorsalCanvas);
  dorsalMap.colorSpace = THREE.SRGBColorSpace;
  dorsalMap.wrapS = THREE.RepeatWrapping;
  dorsalMap.wrapT = THREE.RepeatWrapping;
  dorsalMap.repeat.set(2, 1);
  dorsalMap.anisotropy = 8;
  dorsalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 1);
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  const dorsalNormalMap = buildNormalMapFromHeightfield(dorsalHeight, size, 2.15, 2, 1);
  stampSharedTexCache(dorsalMap);
  stampSharedTexCache(roughnessMap);

  // 2. Ventral Ribbed Throat/Gastralia Scale Map + Normal Map (256x256)
  const vSize = 256;
  const ventralCanvas = document.createElement('canvas');
  ventralCanvas.width = vSize;
  ventralCanvas.height = vSize;
  const vCtx = ventralCanvas.getContext('2d');
  const vHeight = new Float32Array(vSize * vSize);
  let ventralMap: THREE.CanvasTexture | null = null;
  let ventralNormalMap: THREE.CanvasTexture | null = null;

  if (vCtx) {
    const vImg = vCtx.createImageData(vSize, vSize);
    const vBands = 16;
    for (let y = 0; y < vSize; y++) {
      const v = y / vSize;
      const bandPhase = (v * vBands) % 1;
      const plateArch = Math.sin(bandPhase * Math.PI);
      const plateRidge = Math.pow(plateArch, 0.55);
      for (let x = 0; x < vSize; x++) {
        const u = x / vSize;
        const n = tileableFbm2D(u, v, 8, seed + 211, 2);
        const h = THREE.MathUtils.clamp(plateRidge * 0.78 + n * 0.22, 0, 1);
        vHeight[y * vSize + x] = h;
        const shade = 0.74 + 0.34 * plateRidge + (n - 0.5) * 0.14;
        const o = (y * vSize + x) * 4;
        vImg.data[o] = THREE.MathUtils.clamp(Math.round(bellyCol.r * shade * 255), 0, 255);
        vImg.data[o + 1] = THREE.MathUtils.clamp(Math.round(bellyCol.g * shade * 255), 0, 255);
        vImg.data[o + 2] = THREE.MathUtils.clamp(Math.round(bellyCol.b * shade * 255), 0, 255);
        vImg.data[o + 3] = 255;
      }
    }
    vCtx.putImageData(vImg, 0, 0);
    ventralMap = new THREE.CanvasTexture(ventralCanvas);
    ventralMap.colorSpace = THREE.SRGBColorSpace;
    ventralMap.wrapS = THREE.RepeatWrapping;
    ventralMap.wrapT = THREE.RepeatWrapping;
    ventralMap.repeat.set(3, 2);
    ventralMap.anisotropy = 8;
    ventralMap.needsUpdate = true;
    stampSharedTexCache(ventralMap);
    ventralNormalMap = buildNormalMapFromHeightfield(vHeight, vSize, 2.8, 3, 2);
  }

  // 3. Weathered Overlapping Avian/Theropod Scutella Leg & Foot Armor Map + Normal Map (256x256)
  const lSize = 256;
  const legCanvas = document.createElement('canvas');
  legCanvas.width = lSize;
  legCanvas.height = lSize;
  const lCtx = legCanvas.getContext('2d');
  const lHeight = new Float32Array(lSize * lSize);
  let scuteLegMap: THREE.CanvasTexture | null = null;
  let scuteLegNormalMap: THREE.CanvasTexture | null = null;

  if (lCtx) {
    const legBase = baseCol.clone().multiplyScalar(0.68).lerp(new THREE.Color('#3a3326'), 0.38);
    const legCrown = legBase.clone().lerp(warmHighlightCol, 0.36);
    const lImg = lCtx.createImageData(lSize, lSize);
    const rows = 14;
    const cols = 5;

    for (let y = 0; y < lSize; y++) {
      const v = y / lSize;
      const rIdx = Math.floor(v * rows);
      const rFrac = (v * rows) - rIdx;
      const imbricate = Math.pow(Math.sin(rFrac * Math.PI), 0.45);
      for (let x = 0; x < lSize; x++) {
        const u = x / lSize;
        const cCoord = (u * cols + (rIdx % 2) * 0.5) % 1;
        const seamX = Math.pow(Math.sin(cCoord * Math.PI), 0.32);
        const n = tileableFbm2D(u, v, 8, seed + 307, 2);
        const plateH = THREE.MathUtils.clamp(imbricate * seamX * 0.85 + n * 0.15, 0, 1);
        lHeight[y * lSize + x] = plateH;

        tmpCol.copy(legBase).lerp(legCrown, plateH * 0.65);
        const shade = 0.62 + 0.46 * plateH;
        const o = (y * lSize + x) * 4;
        lImg.data[o] = THREE.MathUtils.clamp(Math.round(tmpCol.r * shade * 255), 0, 255);
        lImg.data[o + 1] = THREE.MathUtils.clamp(Math.round(tmpCol.g * shade * 255), 0, 255);
        lImg.data[o + 2] = THREE.MathUtils.clamp(Math.round(tmpCol.b * shade * 255), 0, 255);
        lImg.data[o + 3] = 255;
      }
    }
    lCtx.putImageData(lImg, 0, 0);
    scuteLegMap = new THREE.CanvasTexture(legCanvas);
    scuteLegMap.colorSpace = THREE.SRGBColorSpace;
    scuteLegMap.wrapS = THREE.RepeatWrapping;
    scuteLegMap.wrapT = THREE.RepeatWrapping;
    scuteLegMap.repeat.set(2, 3);
    scuteLegMap.anisotropy = 8;
    scuteLegMap.needsUpdate = true;
    stampSharedTexCache(scuteLegMap);
    scuteLegNormalMap = buildNormalMapFromHeightfield(lHeight, lSize, 3.6, 2, 3);
  }

  // 4. Hyper-Detailed Radial Reptilian Predator Eye Iris Texture (128x128)
  const eyeCanvas = document.createElement('canvas');
  eyeCanvas.width = 128;
  eyeCanvas.height = 128;
  const eCtx = eyeCanvas.getContext('2d');
  let irisMap: THREE.CanvasTexture | null = null;
  if (eCtx) {
    const cx = 64;
    const cy = 64;
    const outerCol = isAlphaObsidian ? '#691908' : '#57360d';
    const midCol = `#${accentCol.getHexString()}`;
    const innerGlow = isAlphaObsidian ? '#ffd05c' : '#fff0a8';

    const grad = eCtx.createRadialGradient(cx, cy, 4, cx, cy, 62);
    grad.addColorStop(0.0, innerGlow);
    grad.addColorStop(0.42, midCol);
    grad.addColorStop(0.76, outerCol);
    grad.addColorStop(0.92, '#140c06');
    grad.addColorStop(1.0, '#090706');
    eCtx.fillStyle = grad;
    eCtx.fillRect(0, 0, 128, 128);

    // Radial iris collagen fibers
    for (let f = 0; f < 64; f++) {
      const ang = (f / 64) * Math.PI * 2;
      const alpha = 0.14 + hash01(`ir_${f}`, seed) * 0.24;
      eCtx.strokeStyle = f % 2 === 0 ? `rgba(255, 240, 180, ${alpha})` : `rgba(45, 20, 4, ${alpha})`;
      eCtx.lineWidth = 1.4;
      eCtx.beginPath();
      eCtx.moveTo(cx + Math.cos(ang) * 14, cy + Math.sin(ang) * 14);
      eCtx.lineTo(cx + Math.cos(ang) * 56, cy + Math.sin(ang) * 56);
      eCtx.stroke();
    }

    // Razor-sharp vertical black predator slit pupil painted cleanly into center
    eCtx.fillStyle = '#050608';
    eCtx.beginPath();
    eCtx.ellipse(cx, cy, 9, 44, 0, 0, Math.PI * 2);
    eCtx.fill();

    // Subtle crisp catchlight glint
    eCtx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    eCtx.beginPath();
    eCtx.arc(cx - 14, cy - 16, 5.5, 0, Math.PI * 2);
    eCtx.fill();

    irisMap = new THREE.CanvasTexture(eyeCanvas);
    irisMap.colorSpace = THREE.SRGBColorSpace;
    irisMap.needsUpdate = true;
    stampSharedTexCache(irisMap);
  }

  // 5. Realistic Root-to-Tip Enamel Tooth Gradient Texture (128x128)
  // On buildBishopTubeGeometry: u runs 0..4 along tooth length (0=root at gum, 4=tip), so wrapS=ClampToEdge!
  const tCanvas = document.createElement('canvas');
  tCanvas.width = 128;
  tCanvas.height = 64;
  const tCtx = tCanvas.getContext('2d');
  let toothMap: THREE.CanvasTexture | null = null;
  if (tCtx) {
    const tGrad = tCtx.createLinearGradient(0, 0, 128, 0);
    tGrad.addColorStop(0.0, '#6a4b32'); // Dark blood/tartar gumline root collar
    tGrad.addColorStop(0.24, '#b89f78'); // Weathered dentin base
    tGrad.addColorStop(0.55, '#dfd4ba'); // Aged cream bone enamel
    tGrad.addColorStop(1.0, '#f3eee0'); // Polished ivory cutting crown tip
    tCtx.fillStyle = tGrad;
    tCtx.fillRect(0, 0, 128, 64);

    // Fine longitudinal enamel micro-striations
    for (let s = 0; s < 24; s++) {
      const y = (s / 24) * 64;
      tCtx.fillStyle = `rgba(90, 72, 48, ${0.06 + hash01(`ts_${s}`, seed) * 0.08})`;
      tCtx.fillRect(0, y, 128, 1.2);
    }

    toothMap = new THREE.CanvasTexture(tCanvas);
    toothMap.colorSpace = THREE.SRGBColorSpace;
    toothMap.wrapS = THREE.ClampToEdgeWrapping;
    toothMap.wrapT = THREE.RepeatWrapping;
    toothMap.repeat.set(0.25, 1); // Map u in 0..4 cleanly across 0..1!
    toothMap.needsUpdate = true;
    stampSharedTexCache(toothMap);
  }

  return putTrexTextureCache(cacheKey, {
    dorsalMap,
    dorsalNormalMap,
    roughnessMap,
    ventralMap,
    ventralNormalMap,
    scuteLegMap,
    scuteLegNormalMap,
    irisMap,
    toothMap,
    bumpMap: dorsalNormalMap,
  });
}
