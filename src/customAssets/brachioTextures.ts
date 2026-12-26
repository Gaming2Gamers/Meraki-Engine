import * as THREE from 'three';
import { hash01, tileableFbm2D } from '../utils/hash';

export interface BrachioSkinTextureSuite {
  dorsalMap: THREE.CanvasTexture | null;
  dorsalNormalMap: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
  legHideMap: THREE.CanvasTexture | null;
  legHideNormalMap: THREE.CanvasTexture | null;
  irisMap: THREE.CanvasTexture | null;
}

const MAX_BRACHIO_TEXTURE_CACHE = 32;
const MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY = '__MGF_SKIP_PROCEDURAL_TEXTURES__';
const _brachioTextureCache = new Map<string, BrachioSkinTextureSuite>();

function isSkipProceduralTexturesActive(): boolean {
  return Boolean((globalThis as Record<string, unknown>)[MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY]);
}

function stampSharedTexCache(tex: THREE.Texture | null): void {
  if (!tex) return;
  tex.userData = { ...(tex.userData ?? {}), _mgfSharedTexCache: true };
}

function makeNullBrachioTextureSuite(): BrachioSkinTextureSuite {
  return {
    dorsalMap: null,
    dorsalNormalMap: null,
    roughnessMap: null,
    legHideMap: null,
    legHideNormalMap: null,
    irisMap: null,
  };
}

function disposeBrachioTextureSuite(suite: BrachioSkinTextureSuite | undefined): void {
  if (!suite) return;
  const unique = new Set<THREE.Texture>();
  for (const tex of [
    suite.dorsalMap,
    suite.dorsalNormalMap,
    suite.roughnessMap,
    suite.legHideMap,
    suite.legHideNormalMap,
    suite.irisMap,
  ]) {
    if (tex) unique.add(tex);
  }
  for (const tex of unique) {
    tex.dispose();
  }
}

function putBrachioTextureCache(
  key: string,
  suite: BrachioSkinTextureSuite,
): BrachioSkinTextureSuite {
  if (_brachioTextureCache.has(key)) {
    _brachioTextureCache.delete(key);
  } else if (_brachioTextureCache.size >= MAX_BRACHIO_TEXTURE_CACHE) {
    const oldestKey = _brachioTextureCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = _brachioTextureCache.get(oldestKey);
      _brachioTextureCache.delete(oldestKey);
      disposeBrachioTextureSuite(evicted);
    }
  }
  _brachioTextureCache.set(key, suite);
  return suite;
}

export function getBrachioTextureCacheSize(): number {
  return _brachioTextureCache.size;
}

/**
 * Converts a tileable grayscale heightfield Float32Array [0..1] into a crisp
 * tangent-space RGB normal map via 3x3 Sobel gradients (wraps seamlessly across tile edges).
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
 * Generates a high-definition 512x512 Sauropod Elephantine Hide PBR Texture Suite
 * inspired by the Prime 1 Studio Jurassic Park Brachiosaurus sculpture:
 * - Organic reticulated cracked elephantine hide (`26x26` fine pebble leather + `11x11` macro
 *   cracked hide patches) overlaid with soft FBM-warped transverse skin folds!
 * - True Tangent-Space Normal Map (`dorsalNormalMap`) via Sobel filter calibrated for natural
 *   museum lighting (crisp tactile leather relief without over-darkened corduroy banding).
 * - Sun-warmed stone-grey / olive-taupe dorsal hide smoothly counter-shading to dusty sandy
 *   parchment along the ventral throat, brisket & belly (`dorsalMap`).
 * - Seamlessly matched cracked elephantine hide for columnar legs (`legHideMap` + `legHideNormalMap`)
 *   with subtle organic joint creases (never uniform corrugated rings!).
 * - Gentle herbivore warm dark-brown/hazel eye iris with a soft round pupil (`irisMap`).
 * 100% deterministic via `hash01` + `tileableFbm2D` (zero `Math.random()`).
 */
export function createBrachioSkinTextureSuite(options: {
  seed: number;
  baseColorHex: string;
  bellyColorHex: string;
  mottleIntensity?: number;
  disposables: Array<{ dispose: () => void }>;
}): BrachioSkinTextureSuite {
  if (isSkipProceduralTexturesActive() || typeof document === 'undefined') {
    return makeNullBrachioTextureSuite();
  }

  const {
    seed,
    baseColorHex,
    bellyColorHex,
    mottleIntensity = 0.68,
  } = options;

  const cacheKey = `${seed}|${String(baseColorHex || '#736d5e').trim().toLowerCase()}|${String(bellyColorHex || '#cfc3a8').trim().toLowerCase()}|${Number(mottleIntensity).toFixed(4)}`;
  const cached = _brachioTextureCache.get(cacheKey);
  if (cached) {
    _brachioTextureCache.delete(cacheKey);
    _brachioTextureCache.set(cacheKey, cached);
    return cached;
  }

  const size = 512;
  const baseCol = new THREE.Color(baseColorHex || '#736d5e');
  const bellyCol = new THREE.Color(bellyColorHex || '#cfc3a8');
  const darkMottleCol = baseCol.clone().multiplyScalar(0.56).lerp(new THREE.Color('#343028'), 0.36);
  const warmSunCol = baseCol.clone().lerp(new THREE.Color('#c2b494'), 0.42);
  const dustyCreviceCol = baseCol.clone().multiplyScalar(0.46).lerp(new THREE.Color('#2c2821'), 0.42);

  // Dual-scale Voronoi leather grids: Fine supple sauropod hide pebbles (36x36) + Soft weathered leather patches (15x15)
  const fineN = 36;
  const fineX = new Float32Array(fineN * fineN);
  const fineY = new Float32Array(fineN * fineN);
  const fineV = new Float32Array(fineN * fineN);
  for (let gy = 0; gy < fineN; gy++) {
    for (let gx = 0; gx < fineN; gx++) {
      const idx = gy * fineN + gx;
      fineX[idx] = gx + 0.14 + hash01(`bfx_${gx}_${gy}`, seed) * 0.72;
      fineY[idx] = gy + 0.14 + hash01(`bfy_${gx}_${gy}`, seed) * 0.72;
      fineV[idx] = hash01(`bfv_${gx}_${gy}`, seed);
    }
  }

  const macroN = 15;
  const macroX = new Float32Array(macroN * macroN);
  const macroY = new Float32Array(macroN * macroN);
  const macroV = new Float32Array(macroN * macroN);
  for (let gy = 0; gy < macroN; gy++) {
    for (let gx = 0; gx < macroN; gx++) {
      const idx = gy * macroN + gx;
      macroX[idx] = gx + 0.16 + hash01(`bmx_${gx}_${gy}`, seed + 43) * 0.68;
      macroY[idx] = gy + 0.16 + hash01(`bmy_${gx}_${gy}`, seed + 43) * 0.68;
      macroV[idx] = hash01(`bmv_${gx}_${gy}`, seed + 43);
    }
  }

  const evalVoronoi = (
    wu: number,
    wv: number,
    gridN: number,
    gxArr: Float32Array,
    gyArr: Float32Array,
    gvArr: Float32Array,
  ) => {
    const fx = wu * gridN;
    const fy = wv * gridN;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    let d1 = 9.0;
    let d2 = 9.0;
    let tone = 0.5;
    for (let oy = -1; oy <= 1; oy++) {
      const ny = (iy + oy + gridN) % gridN;
      for (let ox = -1; ox <= 1; ox++) {
        const nx = (ix + ox + gridN) % gridN;
        const idx = ny * gridN + nx;
        let dx = gxArr[idx] - fx;
        let dy = gyArr[idx] - fy;
        if (dx > gridN * 0.5) dx -= gridN;
        if (dx < -gridN * 0.5) dx += gridN;
        if (dy > gridN * 0.5) dy -= gridN;
        if (dy < -gridN * 0.5) dy += gridN;
        const dist = Math.hypot(dx, dy);
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
          tone = gvArr[idx];
        } else if (dist < d2) {
          d2 = dist;
        }
      }
    }
    return { edge: d2 - d1, tone };
  };

  const dorsalCanvas = document.createElement('canvas');
  dorsalCanvas.width = size;
  dorsalCanvas.height = size;
  const dCtx = dorsalCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (!dCtx || !rCtx) {
    return {
      dorsalMap: null,
      dorsalNormalMap: null,
      roughnessMap: null,
      legHideMap: null,
      legHideNormalMap: null,
      irisMap: null,
    };
  }

  const dorsalHeight = new Float32Array(size * size);
  const dImg = dCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const tmpCol = new THREE.Color();

  for (let py = 0; py < size; py++) {
    const v = py / size; // 0 & 1 = dorsal ridge, 0.5 = ventral belly/throat
    const dorsalMask = Math.pow(Math.max(0, Math.cos(v * Math.PI * 2) * 0.5 + 0.5), 0.78);
    const flankMask = Math.exp(-Math.pow((Math.abs(v - 0.5) - 0.24) / 0.16, 2));

    for (let px = 0; px < size; px++) {
      const u = px / size;

      const nMacro = tileableFbm2D(u, v, 4, seed + 19, 3);
      const nMid = tileableFbm2D(u, v, 8, seed + 71, 3);
      const nMicro = tileableFbm2D(u, v, 16, seed + 127, 2);

      const wu = (u + (nMid - 0.5) * 0.024 + 1.0) % 1.0;
      const wv = (v + (nMacro - 0.5) * 0.024 + 1.0) % 1.0;

      const fine = evalVoronoi(wu, wv, fineN, fineX, fineY, fineV);
      const fineCrack = THREE.MathUtils.clamp(fine.edge * 3.0, 0, 1);
      const finePlate = Math.pow(fineCrack, 0.45) * (0.82 + 0.18 * fine.tone);

      const macro = evalVoronoi(wu, wv, macroN, macroX, macroY, macroV);
      const macroCrack = THREE.MathUtils.clamp(macro.edge * 4.0, 0, 1);
      const macroPad = Math.pow(macroCrack, 0.38);

      // Gentle, organically broken elephantine transverse skin creases (never rigid dark corduroy!)
      const foldWarp = (nMacro - 0.5) * 2.2 + (nMid - 0.5) * 0.85;
      const softFold = Math.sin((u * 12.0 + foldWarp) * Math.PI * 2) * 0.5 + 0.5;
      const skinFoldH = Math.pow(softFold, 0.9) * 0.55 + nMid * 0.45;

      const combinedH = THREE.MathUtils.clamp(
        finePlate * 0.36 + macroPad * 0.36 + skinFoldH * 0.20 + nMicro * 0.08,
        0,
        1,
      );
      dorsalHeight[py * size + px] = combinedH;

      // Soft natural counter-shading: stone-grey / olive-taupe dorsal blending smoothly to warm parchment throat/belly
      const dorsalBlend = THREE.MathUtils.smoothstep(dorsalMask, 0.10, 0.58);
      tmpCol.copy(bellyCol).lerp(baseCol, dorsalBlend);

      // Subtle weathered charcoal-olive mottling across upper back & shoulders
      const mottlePatch =
        THREE.MathUtils.smoothstep(nMacro * 0.68 + nMid * 0.32, 0.50, 0.80) *
        (0.30 + 0.70 * dorsalMask) *
        mottleIntensity;
      tmpCol.lerp(darkMottleCol, mottlePatch * 0.46);

      // Warm sunlit dry highlights on raised flank leather pads
      const sunHighlight =
        (flankMask * 0.38 + (1 - dorsalMask) * 0.22) *
        THREE.MathUtils.smoothstep(skinFoldH * 0.5 + macro.tone * 0.5, 0.48, 0.88);
      tmpCol.lerp(warmSunCol, sunHighlight * 0.40);

      // Soft supple crevice shading inside fine leather grain (never harsh dark cobblestones!)
      const crackAO = THREE.MathUtils.clamp(0.79 + 0.21 * Math.min(macroCrack * 1.4, 1.0), 0.79, 1.0);
      const foldAO = 0.90 + 0.10 * skinFoldH;
      const pebbleAO = 0.91 + 0.10 * finePlate;
      const totalAO = crackAO * foldAO * pebbleAO;

      if (macroCrack < 0.14) {
        tmpCol.lerp(dustyCreviceCol, (0.14 - macroCrack) * 1.25);
      }

      const o = (py * size + px) * 4;
      dImg.data[o] = THREE.MathUtils.clamp(Math.round(tmpCol.r * totalAO * 255), 0, 255);
      dImg.data[o + 1] = THREE.MathUtils.clamp(Math.round(tmpCol.g * totalAO * 255), 0, 255);
      dImg.data[o + 2] = THREE.MathUtils.clamp(Math.round(tmpCol.b * totalAO * 255), 0, 255);
      dImg.data[o + 3] = 255;

      // Roughness: dusty matte cracks (0.94) vs sunlit weathered leather pads (0.62)
      const roughVal = THREE.MathUtils.clamp(
        Math.round((0.94 - finePlate * 0.15 - macroPad * 0.12 - skinFoldH * 0.06) * 255),
        142,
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

  const dorsalNormalMap = buildNormalMapFromHeightfield(dorsalHeight, size, 1.02, 2, 1);
  stampSharedTexCache(dorsalMap);
  stampSharedTexCache(roughnessMap);

  // 2. Columnar Elephantine Leg Hide — Seamless Cracked Leather Matching Torso + Soft Organic Joint Creases (256x256)
  const lSize = 256;
  const legCanvas = document.createElement('canvas');
  legCanvas.width = lSize;
  legCanvas.height = lSize;
  const lCtx = legCanvas.getContext('2d');
  const lHeight = new Float32Array(lSize * lSize);
  let legHideMap: THREE.CanvasTexture | null = null;
  let legHideNormalMap: THREE.CanvasTexture | null = null;

  if (lCtx) {
    const legCol = baseCol.clone().multiplyScalar(0.92).lerp(new THREE.Color('#5a5447'), 0.22);
    const legWarm = legCol.clone().lerp(bellyCol, 0.26);
    const lImg = lCtx.createImageData(lSize, lSize);

    for (let y = 0; y < lSize; y++) {
      const v = y / lSize;
      for (let x = 0; x < lSize; x++) {
        const u = x / lSize;
        const n1 = tileableFbm2D(u, v, 4, seed + 313, 3);
        const n2 = tileableFbm2D(u, v, 10, seed + 409, 2);

        const wu = (u + (n2 - 0.5) * 0.025 + 1.0) % 1.0;
        const wv = (v + (n1 - 0.5) * 0.025 + 1.0) % 1.0;

        // Matching cracked elephantine polygonal leather cells on legs (zero synthetic corrugated rings!)
        const lf = evalVoronoi(wu, wv, fineN, fineX, fineY, fineV);
        const lm = evalVoronoi(wu, wv, macroN, macroX, macroY, macroV);
        const fPlate = Math.pow(THREE.MathUtils.clamp(lf.edge * 2.8, 0, 1), 0.45);
        const mCrack = THREE.MathUtils.clamp(lm.edge * 3.8, 0, 1);
        const mPad = Math.pow(mCrack, 0.40);

        // Gentle irregular horizontal elephantine knee/ankle hide folds (low frequency + warped!)
        const gentleCrease = Math.pow(Math.sin((v * 5.0 + (n1 - 0.5) * 1.8) * Math.PI * 2) * 0.5 + 0.5, 0.85);
        const h = THREE.MathUtils.clamp(fPlate * 0.34 + mPad * 0.38 + gentleCrease * 0.18 + n2 * 0.10, 0, 1);
        lHeight[y * lSize + x] = h;

        tmpCol.copy(legCol).lerp(legWarm, THREE.MathUtils.smoothstep(n1, 0.44, 0.78) * 0.38);
        tmpCol.lerp(darkMottleCol, THREE.MathUtils.smoothstep(n2, 0.54, 0.84) * 0.32);
        const shade = (0.82 + 0.20 * h) * (0.85 + 0.15 * Math.min(mCrack * 1.4, 1.0));
        const o = (y * lSize + x) * 4;
        lImg.data[o] = THREE.MathUtils.clamp(Math.round(tmpCol.r * shade * 255), 0, 255);
        lImg.data[o + 1] = THREE.MathUtils.clamp(Math.round(tmpCol.g * shade * 255), 0, 255);
        lImg.data[o + 2] = THREE.MathUtils.clamp(Math.round(tmpCol.b * shade * 255), 0, 255);
        lImg.data[o + 3] = 255;
      }
    }

    lCtx.putImageData(lImg, 0, 0);
    legHideMap = new THREE.CanvasTexture(legCanvas);
    legHideMap.colorSpace = THREE.SRGBColorSpace;
    legHideMap.wrapS = THREE.RepeatWrapping;
    legHideMap.wrapT = THREE.RepeatWrapping;
    legHideMap.repeat.set(1.5, 1.5);
    legHideMap.anisotropy = 8;
    legHideMap.needsUpdate = true;
    stampSharedTexCache(legHideMap);
    legHideNormalMap = buildNormalMapFromHeightfield(lHeight, lSize, 0.92, 1.5, 1.5);
  }

  // 3. Gentle Herbivore Sauropod Eye Iris (Warm Dark Hazel/Amber with Soft Round Pupil — 128x128)
  const eyeCanvas = document.createElement('canvas');
  eyeCanvas.width = 128;
  eyeCanvas.height = 128;
  const eCtx = eyeCanvas.getContext('2d');
  let irisMap: THREE.CanvasTexture | null = null;
  if (eCtx) {
    const cx = 64;
    const cy = 64;
    const grad = eCtx.createRadialGradient(cx, cy, 10, cx, cy, 62);
    grad.addColorStop(0.0, '#9c6e32');
    grad.addColorStop(0.42, '#6b4720');
    grad.addColorStop(0.76, '#362312');
    grad.addColorStop(0.92, '#160f09');
    grad.addColorStop(1.0, '#090705');
    eCtx.fillStyle = grad;
    eCtx.fillRect(0, 0, 128, 128);

    for (let f = 0; f < 56; f++) {
      const ang = (f / 56) * Math.PI * 2;
      const alpha = 0.16 + hash01(`bir_${f}`, seed) * 0.26;
      eCtx.strokeStyle = f % 2 === 0 ? `rgba(218, 166, 92, ${alpha})` : `rgba(24, 14, 8, ${alpha})`;
      eCtx.lineWidth = 1.6;
      eCtx.beginPath();
      eCtx.moveTo(cx + Math.cos(ang) * 20, cy + Math.sin(ang) * 20);
      eCtx.lineTo(cx + Math.cos(ang) * 56, cy + Math.sin(ang) * 56);
      eCtx.stroke();
    }

    eCtx.fillStyle = '#050507';
    eCtx.beginPath();
    eCtx.arc(cx, cy, 22, 0, Math.PI * 2);
    eCtx.fill();

    eCtx.fillStyle = 'rgba(255, 250, 238, 0.85)';
    eCtx.beginPath();
    eCtx.arc(cx - 12, cy - 13, 6.5, 0, Math.PI * 2);
    eCtx.fill();
    eCtx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    eCtx.beginPath();
    eCtx.arc(cx + 10, cy + 12, 2.8, 0, Math.PI * 2);
    eCtx.fill();

    irisMap = new THREE.CanvasTexture(eyeCanvas);
    irisMap.colorSpace = THREE.SRGBColorSpace;
    irisMap.needsUpdate = true;
    stampSharedTexCache(irisMap);
  }

  return putBrachioTextureCache(cacheKey, {
    dorsalMap,
    dorsalNormalMap,
    roughnessMap,
    legHideMap,
    legHideNormalMap,
    irisMap,
  });
}
