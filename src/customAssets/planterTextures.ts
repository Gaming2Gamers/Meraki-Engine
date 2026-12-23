import * as THREE from 'three';
import { hash01, tileableFbm2D } from '../utils/hash';

export interface PlanterTextureSuite {
  vesselMap: THREE.CanvasTexture | null;
  vesselNormalMap: THREE.CanvasTexture | null;
  vesselRoughnessMap: THREE.CanvasTexture | null;
  soilMap: THREE.CanvasTexture | null;
  soilNormalMap: THREE.CanvasTexture | null;
  leafMap: THREE.CanvasTexture | null;
  leafNormalMap: THREE.CanvasTexture | null;
  petalMap: THREE.CanvasTexture | null;
}

function buildSobelNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const sample = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];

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

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const o = (y * size + x) * 4;
      img.data[o] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      img.data[o + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      img.data[o + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * Generates deterministic 512px tileable PBR texture suites for the Procedural Flower Planter:
 * - Vessel material tailored to vesselStyle (0=Terracotta Clay, 1=Corten/Timber, 2=Celadon Crackle Glaze, 3=Speckled Ceramic)
 * - Organic dark loam potting soil with perlite specks & granular Sobel bump
 * - Botanical pinnate-veined leaf albedo + normal map
 * - Soft radial-veined velvety flower petal albedo map
 */
export function createPlanterTextureSuite(options: {
  seed: number;
  vesselStyle: number;
  vesselColorHex: string;
  patinaStrength: number;
  disposables: Array<{ dispose: () => void }>;
}): PlanterTextureSuite {
  const { seed, vesselStyle, vesselColorHex, patinaStrength, disposables } = options;

  if (typeof document === 'undefined') {
    return {
      vesselMap: null,
      vesselNormalMap: null,
      vesselRoughnessMap: null,
      soilMap: null,
      soilNormalMap: null,
      leafMap: null,
      leafNormalMap: null,
      petalMap: null,
    };
  }

  const size = 256;
  const baseCol = new THREE.Color(vesselColorHex);
  const tmpCol = new THREE.Color();

  // 1. Vessel Albedo + Roughness + Heightfield for Normal Map
  const vCanvas = document.createElement('canvas');
  vCanvas.width = size;
  vCanvas.height = size;
  const vCtx = vCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');

  let vesselMap: THREE.CanvasTexture | null = null;
  let vesselNormalMap: THREE.CanvasTexture | null = null;
  let vesselRoughnessMap: THREE.CanvasTexture | null = null;

  if (vCtx && rCtx) {
    const vImg = vCtx.createImageData(size, size);
    const rImg = rCtx.createImageData(size, size);
    const vHeights = new Float32Array(size * size);

    const efflorescenceCol = new THREE.Color(0xdcd3c1);
    const darkCreviceCol = baseCol.clone().multiplyScalar(0.58);
    const rustAccentCol = new THREE.Color(0x9a441e);
    const glazeRimCol = new THREE.Color(0xc8d8cb);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const nMacro = tileableFbm2D(u, v, 4, seed + 11, 3);
        const nMid = tileableFbm2D(u, v, 10, seed + 37, 3);
        const nFine = tileableFbm2D(u, v, 24, seed + 83, 2);

        let h = 0.5;
        let rough = 0.78;
        tmpCol.copy(baseCol);

        if (vesselStyle === 0) {
          // Kiln-fired Tuscan terracotta clay: gentle wheel-throwing grooves + fine mineral sand + soft mineral patina
          const wheelRing = Math.sin(v * Math.PI * 34 + nMacro * 0.9) * 0.5 + 0.5;
          const fineGrain = (hash01(`tg_${x}_${y}`, seed + 17) - 0.5) * 0.14;
          h = THREE.MathUtils.clamp(0.48 + wheelRing * 0.18 + (nMid - 0.5) * 0.16 + fineGrain, 0, 1);

          const saltBand = Math.pow(THREE.MathUtils.clamp((nMacro * 0.65 + nMid * 0.35 - 0.44) * 2.1, 0, 1), 1.5);
          const dampBase = Math.exp(-Math.pow((v - 0.10) / 0.16, 2)) * 0.24;
          tmpCol.lerp(darkCreviceCol, dampBase + (1 - h) * 0.18);
          tmpCol.lerp(efflorescenceCol, saltBand * patinaStrength * 0.38);
          rough = THREE.MathUtils.clamp(0.76 + (1 - wheelRing) * 0.12 + saltBand * 0.10, 0.58, 0.95);
        } else if (vesselStyle === 1) {
          // Architectural Corten Steel / Cedar slat grain: oxidized rust mottling + warm directional streak
          const grain = tileableFbm2D(u * 0.5, v * 3.0, 8, seed + 109, 3);
          const rustBloom = THREE.MathUtils.clamp((nMacro * 0.6 + nMid * 0.4 - 0.32) * 1.8, 0, 1);
          h = THREE.MathUtils.clamp(0.4 + grain * 0.32 + nFine * 0.28, 0, 1);
          tmpCol.lerp(rustAccentCol, rustBloom * patinaStrength * 0.62);
          tmpCol.lerp(darkCreviceCol, (1 - h) * 0.28);
          rough = THREE.MathUtils.clamp(0.58 + rustBloom * 0.28 + (1 - nFine) * 0.08, 0.35, 0.94);
        } else if (vesselStyle === 2) {
          // Kyoto Celadon Ceramic Glaze: glossy kiln gradient + subtle ice-crackle crazing network
          const cracklePhaseA = Math.abs(Math.sin((u * 9 + v * 7 + nMacro * 1.8) * Math.PI));
          const cracklePhaseB = Math.abs(Math.sin((u * 6 - v * 11 + nMid * 1.5) * Math.PI));
          const crackleLine = Math.min(cracklePhaseA, cracklePhaseB) < 0.045 ? 1 : 0;
          const kilnDrift = THREE.MathUtils.smoothstep(v, 0.15, 0.92);
          h = THREE.MathUtils.clamp(0.58 + (nMacro - 0.5) * 0.14 - crackleLine * 0.32, 0, 1);
          tmpCol.lerp(glazeRimCol, kilnDrift * 0.26);
          tmpCol.lerp(darkCreviceCol, crackleLine * patinaStrength * 0.36 + (1 - kilnDrift) * 0.18);
          rough = THREE.MathUtils.clamp(0.14 + crackleLine * 0.35 + nMid * 0.10, 0.08, 0.62);
        } else {
          // Mid-Century Speckled Matte Stoneware: warm cream clay with crisp fine kiln-toasted iron speckles
          const speck = hash01(`sp_${x}_${y}`, seed + 211) > 0.982 ? 1 : 0;
          const fineTurn = Math.sin(v * Math.PI * 42) * 0.5 + 0.5;
          h = THREE.MathUtils.clamp(0.5 + fineTurn * 0.08 + (nFine - 0.5) * 0.10 - speck * 0.12, 0, 1);
          tmpCol.lerp(darkCreviceCol, speck * (0.42 + patinaStrength * 0.30) + (1 - h) * 0.08);
          rough = THREE.MathUtils.clamp(0.60 + nMid * 0.15 + speck * 0.12, 0.45, 0.90);
        }

        vHeights[y * size + x] = h;
        const o = (y * size + x) * 4;
        vImg.data[o] = THREE.MathUtils.clamp(Math.round(tmpCol.r * 255), 0, 255);
        vImg.data[o + 1] = THREE.MathUtils.clamp(Math.round(tmpCol.g * 255), 0, 255);
        vImg.data[o + 2] = THREE.MathUtils.clamp(Math.round(tmpCol.b * 255), 0, 255);
        vImg.data[o + 3] = 255;

        const rv = THREE.MathUtils.clamp(Math.round(rough * 255), 0, 255);
        rImg.data[o] = rv;
        rImg.data[o + 1] = rv;
        rImg.data[o + 2] = rv;
        rImg.data[o + 3] = 255;
      }
    }

    vCtx.putImageData(vImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const repX = vesselStyle === 3 ? 3 : 2;
    const repY = vesselStyle === 3 ? 2 : 1;
    vesselMap = new THREE.CanvasTexture(vCanvas);
    vesselMap.colorSpace = THREE.SRGBColorSpace;
    vesselMap.wrapS = THREE.RepeatWrapping;
    vesselMap.wrapT = THREE.RepeatWrapping;
    vesselMap.repeat.set(repX, repY);
    vesselMap.anisotropy = 4;
    vesselMap.needsUpdate = true;

    vesselRoughnessMap = new THREE.CanvasTexture(rCanvas);
    vesselRoughnessMap.wrapS = THREE.RepeatWrapping;
    vesselRoughnessMap.wrapT = THREE.RepeatWrapping;
    vesselRoughnessMap.repeat.set(repX, repY);
    vesselRoughnessMap.anisotropy = 4;
    vesselRoughnessMap.needsUpdate = true;

    disposables.push(vesselMap, vesselRoughnessMap);
    const nStrength = vesselStyle === 2 ? 0.48 : vesselStyle === 3 ? 0.38 : vesselStyle === 0 ? 0.52 : 0.95;
    vesselNormalMap = buildSobelNormalTexture(vHeights, size, nStrength, repX, repY, disposables);
  }

  // 2. Organic Potting Soil Loam + Perlite Flecks Texture
  const sSize = 192;
  const sCanvas = document.createElement('canvas');
  sCanvas.width = sSize;
  sCanvas.height = sSize;
  const sCtx = sCanvas.getContext('2d');
  let soilMap: THREE.CanvasTexture | null = null;
  let soilNormalMap: THREE.CanvasTexture | null = null;

  if (sCtx) {
    const sImg = sCtx.createImageData(sSize, sSize);
    const sHeights = new Float32Array(sSize * sSize);
    const loamDark = new THREE.Color(0x211811);
    const loamWarm = new THREE.Color(0x463222);
    const perlite = new THREE.Color(0xcbc4b4);
    const mossTint = new THREE.Color(0x3a5228);

    for (let y = 0; y < sSize; y++) {
      const v = y / sSize;
      for (let x = 0; x < sSize; x++) {
        const u = x / sSize;
        const clod = tileableFbm2D(u, v, 10, seed + 301, 3);
        const grit = tileableFbm2D(u, v, 28, seed + 349, 2);
        const h = THREE.MathUtils.clamp(clod * 0.58 + grit * 0.42, 0, 1);
        sHeights[y * sSize + x] = h;

        const isPerlite = hash01(`prl_${x}_${y}`, seed + 373) > 0.986 ? 1 : 0;
        const mossPatch = vesselStyle === 2 && clod > 0.58 ? (clod - 0.58) * 2.0 : 0;

        tmpCol.copy(loamDark).lerp(loamWarm, h);
        if (mossPatch > 0) tmpCol.lerp(mossTint, Math.min(0.75, mossPatch));
        if (isPerlite) tmpCol.lerp(perlite, 0.78);

        const o = (y * sSize + x) * 4;
        sImg.data[o] = THREE.MathUtils.clamp(Math.round(tmpCol.r * 255), 0, 255);
        sImg.data[o + 1] = THREE.MathUtils.clamp(Math.round(tmpCol.g * 255), 0, 255);
        sImg.data[o + 2] = THREE.MathUtils.clamp(Math.round(tmpCol.b * 255), 0, 255);
        sImg.data[o + 3] = 255;
      }
    }
    sCtx.putImageData(sImg, 0, 0);
    soilMap = new THREE.CanvasTexture(sCanvas);
    soilMap.colorSpace = THREE.SRGBColorSpace;
    soilMap.wrapS = THREE.RepeatWrapping;
    soilMap.wrapT = THREE.RepeatWrapping;
    soilMap.repeat.set(2.5, 2.5);
    soilMap.needsUpdate = true;
    disposables.push(soilMap);
    soilNormalMap = buildSobelNormalTexture(sHeights, sSize, 1.85, 2.5, 2.5, disposables);
  }

  // 3. Pinnate-Veined Botanical Leaf Texture (128x128)
  const lSize = 128;
  const lCanvas = document.createElement('canvas');
  lCanvas.width = lSize;
  lCanvas.height = lSize;
  const lCtx = lCanvas.getContext('2d');
  let leafMap: THREE.CanvasTexture | null = null;
  let leafNormalMap: THREE.CanvasTexture | null = null;

  if (lCtx) {
    const lImg = lCtx.createImageData(lSize, lSize);
    const lHeights = new Float32Array(lSize * lSize);
    for (let y = 0; y < lSize; y++) {
      const v = y / lSize; // 0 = leaf base, 1 = leaf tip
      for (let x = 0; x < lSize; x++) {
        const u = x / lSize; // 0.5 = central midrib
        const dx = Math.abs(u - 0.5);
        const midrib = Math.exp(-Math.pow(dx / 0.032, 2)) * (1 - v * 0.45);
        const veinWave = Math.sin((v * 11.0 - dx * 6.5) * Math.PI * 2);
        const lateralVein = Math.pow(Math.max(0, veinWave), 8) * Math.exp(-dx * 2.0) * 0.45;
        const h = THREE.MathUtils.clamp(0.42 + midrib * 0.45 + lateralVein * 0.25, 0, 1);
        lHeights[y * lSize + x] = h;

        // Subtle rich botanical leaf gradient (darker base -> bright sunlit edge & veins)
        const shade = 0.72 + v * 0.26 + midrib * 0.16 + lateralVein * 0.10 - dx * 0.12;
        const o = (y * lSize + x) * 4;
        lImg.data[o] = THREE.MathUtils.clamp(Math.round(shade * 226), 0, 255);
        lImg.data[o + 1] = THREE.MathUtils.clamp(Math.round(shade * 252), 0, 255);
        lImg.data[o + 2] = THREE.MathUtils.clamp(Math.round(shade * 212), 0, 255);
        lImg.data[o + 3] = 255;
      }
    }
    lCtx.putImageData(lImg, 0, 0);
    leafMap = new THREE.CanvasTexture(lCanvas);
    leafMap.colorSpace = THREE.SRGBColorSpace;
    leafMap.needsUpdate = true;
    disposables.push(leafMap);
    leafNormalMap = buildSobelNormalTexture(lHeights, lSize, 0.95, 1, 1, disposables);
  }

  // 4. Velvety Radial-Veined Flower Petal Gradient Texture (128x128, white-tinted so material color drives hue!)
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 128;
  pCanvas.height = 128;
  const pCtx = pCanvas.getContext('2d');
  let petalMap: THREE.CanvasTexture | null = null;

  if (pCtx) {
    const grad = pCtx.createLinearGradient(0, 128, 0, 0);
    grad.addColorStop(0.0, '#c6b092'); // Warm deeper petal throat at attachment base
    grad.addColorStop(0.28, '#f0e8e2');
    grad.addColorStop(0.75, '#ffffff');
    grad.addColorStop(1.0, '#fffaf6'); // Sunlit soft translucent tip
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, 128, 128);

    // Subtle delicate radial petal striations
    pCtx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    pCtx.lineWidth = 1.2;
    for (let i = -5; i <= 5; i++) {
      pCtx.beginPath();
      pCtx.moveTo(64 + i * 3, 128);
      pCtx.quadraticCurveTo(64 + i * 9, 64, 64 + i * 13, 0);
      pCtx.stroke();
    }

    petalMap = new THREE.CanvasTexture(pCanvas);
    petalMap.colorSpace = THREE.SRGBColorSpace;
    petalMap.needsUpdate = true;
    disposables.push(petalMap);
  }

  return {
    vesselMap,
    vesselNormalMap,
    vesselRoughnessMap,
    soilMap,
    soilNormalMap,
    leafMap,
    leafNormalMap,
    petalMap,
  };
}
