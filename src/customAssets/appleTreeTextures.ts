import * as THREE from 'three';
import { hash01, tileableFbm2D } from '../utils/hash';

export interface AppleTreeTextureSuite {
  barkMap: THREE.CanvasTexture | null;
  barkNormalMap: THREE.CanvasTexture | null;
  turfMap: THREE.CanvasTexture | null;
  turfNormalMap: THREE.CanvasTexture | null;
  appleSkinMap: THREE.CanvasTexture | null;
  leafMap: THREE.CanvasTexture | null;
}

function buildSobelNormal(
  heights: Float32Array,
  size: number,
  strength: number,
  repX: number,
  repY: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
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
      const inv = 1 / Math.hypot(dx, dy, 1);
      const o = (y * size + x) * 4;
      img.data[o] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      img.data[o + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      img.data[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * Generates deterministic procedural PBR CanvasTextures for the Orchard Apple Tree:
 * - Furrowed warm orchard bark albedo + Sobel normal map
 * - Lush mossy orchard grass turf albedo + normal map
 * - Glossy variety-specific apple skin (Honeycrisp crimson-gold stripes, Granny Smith emerald, Golden Delicious blush, Heirloom crimson)
 * - Pinnate-veined crisp apple leaf albedo
 */
export function createAppleTreeTextureSuite(options: {
  seed: number;
  treeStyle: number;
  disposables: Array<{ dispose: () => void }>;
}): AppleTreeTextureSuite {
  const { seed, treeStyle, disposables } = options;

  if (typeof document === 'undefined') {
    return {
      barkMap: null,
      barkNormalMap: null,
      turfMap: null,
      turfNormalMap: null,
      appleSkinMap: null,
      leafMap: null,
    };
  }

  // 1. Furrowed Apple Bark (256x256)
  const bSize = 256;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = bSize;
  bCanvas.height = bSize;
  const bCtx = bCanvas.getContext('2d');
  let barkMap: THREE.CanvasTexture | null = null;
  let barkNormalMap: THREE.CanvasTexture | null = null;

  if (bCtx) {
    const img = bCtx.createImageData(bSize, bSize);
    const heights = new Float32Array(bSize * bSize);
    const darkBark = new THREE.Color(0x30231a);
    const warmBark = new THREE.Color(0x69503d);
    const lichen = new THREE.Color(0x6d7d57);
    const col = new THREE.Color();

    for (let y = 0; y < bSize; y++) {
      const v = y / bSize;
      for (let x = 0; x < bSize; x++) {
        const u = x / bSize;
        // Longitudinal bark ridges aligned with Bishop tube U=length, V=circumference!
        const ridge = tileableFbm2D(u * 0.85, v * 5.2, 6, seed + 13, 3);
        const flake = tileableFbm2D(u * 2.8, v * 2.2, 12, seed + 47, 2);
        const h = THREE.MathUtils.clamp(ridge * 0.74 + flake * 0.26, 0, 1);
        heights[y * bSize + x] = h;

        col.copy(darkBark).lerp(warmBark, Math.pow(h, 0.85));
        if (flake > 0.72 && ridge > 0.54) {
          col.lerp(lichen, (flake - 0.72) * 1.4);
        }
        const o = (y * bSize + x) * 4;
        img.data[o] = Math.round(col.r * 255);
        img.data[o + 1] = Math.round(col.g * 255);
        img.data[o + 2] = Math.round(col.b * 255);
        img.data[o + 3] = 255;
      }
    }
    bCtx.putImageData(img, 0, 0);
    barkMap = new THREE.CanvasTexture(bCanvas);
    barkMap.colorSpace = THREE.SRGBColorSpace;
    barkMap.wrapS = THREE.RepeatWrapping;
    barkMap.wrapT = THREE.RepeatWrapping;
    barkMap.repeat.set(2, 3);
    barkMap.anisotropy = 4;
    barkMap.needsUpdate = true;
    disposables.push(barkMap);
    barkNormalMap = buildSobelNormal(heights, bSize, 1.55, 2, 3, disposables);
  }

  // 2. Lush Mossy Orchard Grass Mound Texture (192x192)
  const tSize = 192;
  const tCanvas = document.createElement('canvas');
  tCanvas.width = tSize;
  tCanvas.height = tSize;
  const tCtx = tCanvas.getContext('2d');
  let turfMap: THREE.CanvasTexture | null = null;
  let turfNormalMap: THREE.CanvasTexture | null = null;

  if (tCtx) {
    const img = tCtx.createImageData(tSize, tSize);
    const heights = new Float32Array(tSize * tSize);
    const deepGrass = new THREE.Color(0x2d4e21);
    const sunGrass = new THREE.Color(0x5c8434);
    const clover = new THREE.Color(0x7ca342);
    const earth = new THREE.Color(0x4b3826);
    const col = new THREE.Color();

    for (let y = 0; y < tSize; y++) {
      const v = y / tSize;
      for (let x = 0; x < tSize; x++) {
        const u = x / tSize;
        const n1 = tileableFbm2D(u, v, 8, seed + 121, 3);
        const n2 = tileableFbm2D(u, v, 24, seed + 179, 2);
        const h = THREE.MathUtils.clamp(n1 * 0.55 + n2 * 0.45, 0, 1);
        heights[y * tSize + x] = h;

        col.copy(deepGrass).lerp(sunGrass, h);
        if (n2 > 0.68) col.lerp(clover, (n2 - 0.68) * 1.4);
        if (n1 < 0.25) col.lerp(earth, (0.25 - n1) * 2.2);

        const o = (y * tSize + x) * 4;
        img.data[o] = Math.round(col.r * 255);
        img.data[o + 1] = Math.round(col.g * 255);
        img.data[o + 2] = Math.round(col.b * 255);
        img.data[o + 3] = 255;
      }
    }
    tCtx.putImageData(img, 0, 0);
    turfMap = new THREE.CanvasTexture(tCanvas);
    turfMap.colorSpace = THREE.SRGBColorSpace;
    turfMap.wrapS = THREE.RepeatWrapping;
    turfMap.wrapT = THREE.RepeatWrapping;
    turfMap.repeat.set(3, 3);
    turfMap.needsUpdate = true;
    disposables.push(turfMap);
    turfNormalMap = buildSobelNormal(heights, tSize, 1.35, 3, 3, disposables);
  }

  // 3. Glossy Variety-Specific Apple Skin Texture (192x192)
  const aSize = 192;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = aSize;
  aCanvas.height = aSize;
  const aCtx = aCanvas.getContext('2d');
  let appleSkinMap: THREE.CanvasTexture | null = null;

  if (aCtx) {
    const img = aCtx.createImageData(aSize, aSize);
    const col = new THREE.Color();
    const style = Math.max(0, Math.min(3, Math.round(treeStyle)));

    const cBase =
      style === 1
        ? new THREE.Color(0x52a829) // Granny Smith crisp emerald
        : style === 2
          ? new THREE.Color(0xe6bc37) // Golden Delicious honey-gold
          : style === 3
            ? new THREE.Color(0x9b1822) // Crimson Heirloom deep red
            : new THREE.Color(0xc92228); // Honeycrisp ruby red

    const cBlush =
      style === 1
        ? new THREE.Color(0x92d44c)
        : style === 2
          ? new THREE.Color(0xf0784e) // Warm sunlit rose cheek
          : style === 3
            ? new THREE.Color(0xd9383a)
            : new THREE.Color(0xf0be48); // Honeycrisp golden vertical mottling

    const cCavity = new THREE.Color(0x6b7a2c); // Green-russet stem basin
    const cLenticel = new THREE.Color(0xf4ebc8);

    for (let y = 0; y < aSize; y++) {
      const v = y / aSize; // 0=bottom calyx, 1=top stem cavity
      for (let x = 0; x < aSize; x++) {
        const u = x / aSize;
        // Characteristic vertical apple skin striations + sun-side cheek blush
        const stripe = Math.sin(u * Math.PI * 26 + tileableFbm2D(u, v, 4, seed + 251, 2) * 3.0) * 0.5 + 0.5;
        const sunSide = Math.sin(u * Math.PI * 2) * 0.5 + 0.5;
        const nPatch = tileableFbm2D(u, v, 5, seed + 293, 2);

        col.copy(cBase);
        const blushMix =
          style === 0
            ? THREE.MathUtils.clamp((1 - sunSide) * 0.55 + stripe * 0.25 + (nPatch - 0.5) * 0.3, 0, 0.72)
            : style === 2
              ? THREE.MathUtils.clamp(sunSide * 0.45 * Math.sin(v * Math.PI), 0, 0.55)
              : THREE.MathUtils.clamp(stripe * 0.28 + nPatch * 0.25, 0, 0.45);
        col.lerp(cBlush, blushMix);

        // Russeted green-gold dimple shading at stem top (v > 0.86) and calyx bottom (v < 0.14)
        if (v > 0.84) col.lerp(cCavity, THREE.MathUtils.smoothstep(v, 0.84, 0.99) * 0.75);
        if (v < 0.14) col.lerp(cCavity, (1 - v / 0.14) * 0.55);

        // Tiny authentic pale apple skin lenticel freckles
        if (hash01(`ln_${x}_${y}`, seed + 331) > 0.992) {
          col.lerp(cLenticel, 0.65);
        }

        const o = (y * aSize + x) * 4;
        img.data[o] = THREE.MathUtils.clamp(Math.round(col.r * 255), 0, 255);
        img.data[o + 1] = THREE.MathUtils.clamp(Math.round(col.g * 255), 0, 255);
        img.data[o + 2] = THREE.MathUtils.clamp(Math.round(col.b * 255), 0, 255);
        img.data[o + 3] = 255;
      }
    }
    aCtx.putImageData(img, 0, 0);
    appleSkinMap = new THREE.CanvasTexture(aCanvas);
    appleSkinMap.colorSpace = THREE.SRGBColorSpace;
    appleSkinMap.wrapS = THREE.RepeatWrapping;
    appleSkinMap.wrapT = THREE.ClampToEdgeWrapping;
    appleSkinMap.anisotropy = 4;
    appleSkinMap.needsUpdate = true;
    disposables.push(appleSkinMap);
  }

  // 4. Crisp Pinnate-Veined Apple Leaf Texture (128x128)
  const lSize = 128;
  const lCanvas = document.createElement('canvas');
  lCanvas.width = lSize;
  lCanvas.height = lSize;
  const lCtx = lCanvas.getContext('2d');
  let leafMap: THREE.CanvasTexture | null = null;

  if (lCtx) {
    const img = lCtx.createImageData(lSize, lSize);
    for (let y = 0; y < lSize; y++) {
      const v = y / lSize;
      for (let x = 0; x < lSize; x++) {
        const u = x / lSize;
        const dx = Math.abs(u - 0.5);
        const midrib = Math.exp(-Math.pow(dx / 0.036, 2)) * (1 - v * 0.4);
        const lateral = Math.pow(Math.max(0, Math.sin((v * 10 - dx * 6) * Math.PI * 2)), 7) * 0.35;
        const shade = 0.72 + v * 0.25 + midrib * 0.18 + lateral * 0.10 - dx * 0.10;
        const o = (y * lSize + x) * 4;
        img.data[o] = THREE.MathUtils.clamp(Math.round(shade * 222), 0, 255);
        img.data[o + 1] = THREE.MathUtils.clamp(Math.round(shade * 252), 0, 255);
        img.data[o + 2] = THREE.MathUtils.clamp(Math.round(shade * 204), 0, 255);
        img.data[o + 3] = 255;
      }
    }
    lCtx.putImageData(img, 0, 0);
    leafMap = new THREE.CanvasTexture(lCanvas);
    leafMap.colorSpace = THREE.SRGBColorSpace;
    leafMap.needsUpdate = true;
    disposables.push(leafMap);
  }

  return {
    barkMap,
    barkNormalMap,
    turfMap,
    turfNormalMap,
    appleSkinMap,
    leafMap,
  };
}
