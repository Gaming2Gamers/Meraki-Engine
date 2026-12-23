import * as THREE from 'three';
import { hash01 } from '../../utils/hash';

export type TableSurfacePattern =
  | 'oak_plank'
  | 'walnut_slab'
  | 'butcher_block'
  | 'carrara_marble'
  | 'travertine_stone'
  | 'patio_teak'
  | 'terrazzo_concrete'
  | 'umbrella_canvas';

export interface TableTextureSet {
  albedoMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

function fbm2D(x: number, y: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const ix = Math.floor(x * freq);
    const iy = Math.floor(y * freq);
    const fx = x * freq - ix;
    const fy = y * freq - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const s = seed + o * 1013;
    const h00 = hash01(ix * 73856093 ^ iy * 19349663, s);
    const h10 = hash01((ix + 1) * 73856093 ^ iy * 19349663, s);
    const h01 = hash01(ix * 73856093 ^ (iy + 1) * 19349663, s);
    const h11 = hash01((ix + 1) * 73856093 ^ (iy + 1) * 19349663, s);
    const a = h00 + (h10 - h00) * u;
    const b = h01 + (h11 - h01) * u;
    sum += (a + (b - a) * v) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / Math.max(1e-5, norm);
}

/**
 * Generates deterministic, sRGB-correct procedural PBR texture maps (albedo, Sobel normal,
 * roughness) for indoor/outdoor tabletops: planked oak, walnut slabs, end-grain butcher block,
 * veined Carrara marble, porous travertine, slatted patio teak, speckled terrazzo, and sunbrella canvas.
 */
export function createTableSurfaceTextures(options: {
  pattern: TableSurfacePattern;
  primaryHex: string;
  secondaryHex: string;
  seed: number;
  repeatU?: number;
  repeatV?: number;
  disposables: Array<{ dispose: () => void }>;
}): TableTextureSet {
  const size = 128;
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const heightField = new Float32Array(size * size);

  const c1 = new THREE.Color(options.primaryHex);
  const c2 = new THREE.Color(options.secondaryHex);
  const tmp = new THREE.Color();

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      let mixT = 0.5;
      let h = 0.5;
      let rough = 0.45;

      if (options.pattern === 'oak_plank' || options.pattern === 'walnut_slab' || options.pattern === 'patio_teak') {
        const plankCount = options.pattern === 'patio_teak' ? 6 : 4;
        const plankIdx = Math.floor(v * plankCount);
        const plankLocalV = (v * plankCount) % 1;
        const seam = plankLocalV < 0.032 || plankLocalV > 0.968 ? 1 : 0;
        const plankShift = hash01(plankIdx + 17, options.seed) * 0.22 - 0.11;
        const warp = fbm2D(u * 4 + plankIdx * 3.1, v * 10, options.seed + 19, 3);
        const grainWave = Math.sin((v * 26 + warp * 5.2 + plankIdx * 1.7) * Math.PI);
        const fineFiber = fbm2D(u * 24, v * 3.5 + plankIdx * 7, options.seed + 53, 2);

        mixT = THREE.MathUtils.clamp(0.42 + grainWave * 0.24 + (fineFiber - 0.5) * 0.22 + plankShift, 0, 1);
        if (seam) mixT = Math.max(0.05, mixT * 0.35);
        h = seam ? 0.14 : 0.52 + grainWave * 0.08 + (fineFiber - 0.5) * 0.06;
        rough = options.pattern === 'patio_teak' ? (seam ? 0.85 : 0.60) : seam ? 0.78 : 0.38 + (1 - mixT) * 0.12;
      } else if (options.pattern === 'butcher_block') {
        const rows = 8;
        const rowIdx = Math.floor(v * rows);
        const cols = 4;
        const staggerU = (u + (rowIdx % 2) * 0.5) % 1;
        const colIdx = Math.floor(staggerU * cols);
        const cellU = (staggerU * cols) % 1;
        const cellV = (v * rows) % 1;
        const border = cellU < 0.035 || cellU > 0.965 || cellV < 0.05 || cellV > 0.95;
        const tone = hash01(rowIdx * 31 + colIdx * 17, options.seed + 7);
        const fine = fbm2D(u * 22, v * 8, options.seed + 41, 2);
        mixT = border ? 0.18 : THREE.MathUtils.clamp(0.15 + tone * 0.72 + (fine - 0.5) * 0.14, 0, 1);
        h = border ? 0.34 : 0.54 + (fine - 0.5) * 0.06;
        rough = border ? 0.58 : 0.34 + (1 - tone) * 0.12;
      } else if (options.pattern === 'carrara_marble') {
        const warp1 = fbm2D(u * 3.8, v * 3.8, options.seed + 11, 4);
        const warp2 = fbm2D(u * 7.5 + warp1 * 1.4, v * 7.5 - warp1 * 1.2, options.seed + 29, 3);
        const veinRaw = Math.abs(Math.sin((u * 3.2 + v * 2.4 + warp1 * 2.6 + warp2 * 0.8) * Math.PI));
        const vein = Math.pow(Math.max(0, 1 - veinRaw), 5.5);
        const cloud = fbm2D(u * 2.4, v * 2.4, options.seed + 71, 3);
        mixT = THREE.MathUtils.clamp(0.08 + cloud * 0.24 + vein * 0.72, 0, 1);
        h = 0.55 - vein * 0.06;
        rough = 0.14 + vein * 0.12;
      } else if (options.pattern === 'travertine_stone') {
        const strata = fbm2D(u * 3.2, v * 12.5, options.seed + 37, 4);
        const pores = fbm2D(u * 24, v * 18, options.seed + 83, 2);
        const pit = pores < 0.28 ? (0.28 - pores) * 2.4 : 0;
        mixT = THREE.MathUtils.clamp(0.25 + strata * 0.55 - pit * 0.35, 0, 1);
        h = 0.56 + (strata - 0.5) * 0.14 - pit * 0.32;
        rough = THREE.MathUtils.clamp(0.56 + pit * 0.32, 0.38, 0.92);
      } else if (options.pattern === 'terrazzo_concrete') {
        const baseNoise = fbm2D(u * 7, v * 7, options.seed + 61, 3);
        const gx = Math.floor(u * 14);
        const gy = Math.floor(v * 14);
        const fx = (u * 14) % 1 - 0.5;
        const fy = (v * 14) % 1 - 0.5;
        const chipChance = hash01(gx * 47 ^ gy * 89, options.seed + 109);
        const chipR = 0.14 + hash01(gx * 13 ^ gy * 29, options.seed + 131) * 0.18;
        const inChip = chipChance > 0.58 && Math.hypot(fx, fy) < chipR;
        mixT = inChip ? (chipChance > 0.78 ? 0.92 : 0.12) : THREE.MathUtils.clamp(0.38 + baseNoise * 0.24, 0, 1);
        h = inChip ? 0.58 : 0.48 + (baseNoise - 0.5) * 0.10;
        rough = inChip ? 0.28 : 0.62 + (baseNoise - 0.5) * 0.14;
      } else {
        // Outdoor weatherproof umbrella_canvas weave
        const warp = Math.sin(u * Math.PI * 52);
        const weft = Math.sin(v * Math.PI * 52);
        const stripe = Math.floor(u * 4) % 2 === 0 ? 0.08 : -0.06;
        const weave = (warp * weft) * 0.14;
        mixT = THREE.MathUtils.clamp(0.45 + weave + stripe, 0, 1);
        h = 0.5 + weave * 0.35;
        rough = 0.84;
      }

      heightField[idx] = h;
      tmp.copy(c1).lerp(c2, mixT);
      // Critical sRGB conversion for DataTexture with SRGBColorSpace!
      tmp.convertLinearToSRGB();

      albedoData[idx * 4] = Math.round(THREE.MathUtils.clamp(tmp.r, 0, 1) * 255);
      albedoData[idx * 4 + 1] = Math.round(THREE.MathUtils.clamp(tmp.g, 0, 1) * 255);
      albedoData[idx * 4 + 2] = Math.round(THREE.MathUtils.clamp(tmp.b, 0, 1) * 255);
      albedoData[idx * 4 + 3] = 255;

      const rByte = Math.round(THREE.MathUtils.clamp(rough, 0.08, 0.96) * 255);
      roughData[idx * 4] = rByte;
      roughData[idx * 4 + 1] = rByte;
      roughData[idx * 4 + 2] = rByte;
      roughData[idx * 4 + 3] = 255;
    }
  }

  // Sobel normal map from heightField
  const normalData = new Uint8Array(size * size * 4);
  const strength = 2.6;
  const sampleH = (xx: number, yy: number) => heightField[((yy + size) % size) * size + ((xx + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;

      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const setupTex = (data: Uint8Array, isSrgb: boolean) => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(options.repeatU ?? 2, options.repeatV ?? 2);
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    options.disposables.push(tex);
    return tex;
  };

  return {
    albedoMap: setupTex(albedoData, true),
    normalMap: setupTex(normalData, false),
    roughnessMap: setupTex(roughData, false),
  };
}
