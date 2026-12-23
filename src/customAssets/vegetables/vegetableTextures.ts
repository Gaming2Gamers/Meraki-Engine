import * as THREE from 'three';
import { tileableFbm2D } from '../../utils/hash';

export type VegSkinPattern =
  | 'root_rings'
  | 'potato_earth'
  | 'onion_papery'
  | 'glossy_smooth'
  | 'gourd_ribbed'
  | 'gourd_speckled'
  | 'leaf_veined'
  | 'floret_micro'
  | 'corn_kernels'
  | 'stalk_fibrous'
  | 'mushroom_cap'
  | 'pod_seam'
  | 'garden_soil'
  | 'mossy_oak_log'
  | 'bamboo_stake';

export interface VegTexturePair {
  albedoMap: THREE.CanvasTexture | null;
  normalMap: THREE.CanvasTexture | null;
}

function buildSobelNormalMap(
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
 * Deterministic procedural Canvas PBR skin & botanical surface generator for all 47 vegetables.
 * Emits sRGB albedo + linear Sobel normal map (zero external assets, 100% seed-reproducible).
 */
export function createVegetableSkinTextures(options: {
  pattern: VegSkinPattern;
  primaryHex: string;
  secondaryHex: string;
  crownHex?: string;
  seed: number;
  disposables: Array<{ dispose: () => void }>;
}): VegTexturePair {
  const { pattern, primaryHex, secondaryHex, crownHex, seed, disposables } = options;

  if (typeof document === 'undefined') {
    return { albedoMap: null, normalMap: null };
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { albedoMap: null, normalMap: null };

  const img = ctx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  const c1 = new THREE.Color(primaryHex);
  const c2 = new THREE.Color(secondaryHex);
  const cCrown = new THREE.Color(crownHex ?? secondaryHex);
  const col = new THREE.Color();

  let normalStrength = 2.0;
  let repX = 1;
  let repY = 1;

  for (let y = 0; y < size; y++) {
    const v = y / size; // 0 = top/base depending on UV, 1 = other end
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0.5;
      col.copy(c1);

      if (pattern === 'root_rings') {
        // Crisp horizontal lenticel rings & subtle shoulder tint (carrots, parsnips, turnips, beets, radishes)
        const n = tileableFbm2D(u * 4, v * 12, 8, seed + 11, 3);
        const rings = 0.5 + 0.5 * Math.sin((v * 20 + n * 0.85) * Math.PI * 2);
        const scar = Math.pow(rings, 6.0) * 0.16;
        h = THREE.MathUtils.clamp(0.55 - scar + (n - 0.5) * 0.08, 0, 1);
        col.copy(c1).lerp(c2, scar * 0.34 + n * 0.08);
        if (crownHex && v < 0.18) {
          const shoulder = Math.pow(1 - v / 0.18, 1.6);
          col.lerp(cCrown, shoulder * 0.52);
        }
        normalStrength = 0.85;
      } else if (pattern === 'potato_earth') {
        // Clean warm earthy skin with fine netted texture & subtle shallow tuber eye dimples
        const base = tileableFbm2D(u * 5, v * 5, 8, seed + 23, 3);
        const fine = tileableFbm2D(u * 14, v * 14, 16, seed + 37, 2);
        const eyeNoise = tileableFbm2D(u * 3.5, v * 3.5, 6, seed + 91, 2);
        const eyeDip = eyeNoise < 0.18 ? (0.18 - eyeNoise) * 1.45 : 0;
        h = THREE.MathUtils.clamp(0.52 + (base - 0.5) * 0.28 + (fine - 0.5) * 0.2 - eyeDip, 0, 1);
        col.copy(c1).lerp(c2, fine * 0.22 + eyeDip * 0.28);
        normalStrength = 1.45;
      } else if (pattern === 'onion_papery') {
        // Silky longitudinal papery veins with clean golden/purple/white sheen
        const vein = Math.pow(0.5 + 0.5 * Math.sin((u * 22 + tileableFbm2D(u * 3, v * 3, 6, seed + 17, 2) * 0.55) * Math.PI * 2), 3.0);
        const paper = tileableFbm2D(u * 6, v * 2.5, 8, seed + 53, 3);
        h = THREE.MathUtils.clamp(0.48 + vein * 0.26 + (paper - 0.5) * 0.12, 0, 1);
        col.copy(c1).lerp(c2, vein * 0.28 + paper * 0.14);
        if (crownHex && v > 0.78) {
          col.lerp(cCrown, ((v - 0.78) / 0.22) * 0.42);
        }
        normalStrength = 1.15;
      } else if (pattern === 'glossy_smooth') {
        // Fresh waxy unblemished pericarp (bell peppers, chilies, tomatoes, eggplants) with soft sunlit blush
        const blush = tileableFbm2D(u * 2.2, v * 2.2, 6, seed + 61, 3);
        const micro = tileableFbm2D(u * 8, v * 8, 10, seed + 79, 2);
        h = THREE.MathUtils.clamp(0.5 + (blush - 0.5) * 0.08 + (micro - 0.5) * 0.04, 0, 1);
        col.copy(c1).lerp(c2, THREE.MathUtils.clamp((blush - 0.52) * 0.36, 0, 0.22));
        if (crownHex && v < 0.16) {
          col.lerp(cCrown, (1 - v / 0.16) * 0.24);
        }
        normalStrength = 0.45;
      } else if (pattern === 'gourd_ribbed') {
        // Fresh smooth pumpkin & winter squash rind with clean soft rib shading (zero dark rot speckles)
        const ribs = 0.5 + 0.5 * Math.cos(u * 10 * Math.PI * 2);
        const mottle = tileableFbm2D(u * 4.5, v * 4.5, 6, seed + 101, 3);
        h = THREE.MathUtils.clamp(0.4 + ribs * 0.36 + (mottle - 0.5) * 0.14, 0, 1);
        col.copy(c1).lerp(c2, THREE.MathUtils.clamp((1 - ribs) * 0.24 + (mottle - 0.48) * 0.16, 0, 0.36));
        normalStrength = 1.25;
      } else if (pattern === 'gourd_speckled') {
        // Crisp striped garden cucumber, zucchini & okra skin with delicate pale flecks
        const stripe = 0.5 + 0.5 * Math.cos(u * 12 * Math.PI * 2);
        const fleck = tileableFbm2D(u * 11, v * 12, 12, seed + 127, 3);
        const bump = Math.max(0, fleck - 0.72) * 1.1;
        h = THREE.MathUtils.clamp(0.48 + stripe * 0.12 + bump * 0.22, 0, 1);
        col.copy(c1).lerp(c2, THREE.MathUtils.clamp(stripe * 0.22 + Math.max(0, fleck - 0.6) * 0.48, 0, 0.48));
        normalStrength = 1.15;
      } else if (pattern === 'leaf_veined') {
        // Vibrant sunlit botanical pinnate venation + crisp leaf surface (cabbage, lettuce, kale, spinach, chard)
        const midribDist = Math.abs(u - 0.5);
        const midrib = Math.exp(-midribDist * 26);
        const sideVein =
          Math.pow(0.5 + 0.5 * Math.sin((v * 10 - midribDist * 7) * Math.PI * 2), 6.0) *
          Math.exp(-midribDist * 2.5);
        const crinkle = tileableFbm2D(u * 8, v * 8, 10, seed + 139, 3);
        h = THREE.MathUtils.clamp(0.44 + midrib * 0.34 + sideVein * 0.2 + (crinkle - 0.5) * 0.18, 0, 1);
        col.copy(c1).lerp(c2, THREE.MathUtils.clamp(midrib * 0.68 + sideVein * 0.34 + crinkle * 0.1, 0, 0.82));
        if (crownHex && v > 0.74) {
          col.lerp(cCrown, ((v - 0.74) / 0.26) * 0.62);
        }
        normalStrength = 1.35;
      } else if (pattern === 'floret_micro') {
        // Fresh crisp beaded floret buds (broccoli, cauliflower, romanesco) keeping bright primary tones dominant
        const beadsA = tileableFbm2D(u * 18, v * 18, 18, seed + 151, 3);
        const beadsB = 0.5 + 0.5 * Math.sin(u * 38 * Math.PI) * Math.sin(v * 38 * Math.PI);
        h = THREE.MathUtils.clamp(beadsA * 0.52 + beadsB * 0.48, 0, 1);
        col.copy(c1).lerp(c2, THREE.MathUtils.clamp((1 - Math.pow(h, 0.72)) * 0.42, 0, 0.45));
        normalStrength = 1.95;
      } else if (pattern === 'corn_kernels') {
        // Plump glossy staggered rows of buttery fresh sweet-corn kernels!
        const cols = 16;
        const rows = 26;
        const rowIdx = Math.floor(v * rows);
        const cu = (u * cols + (rowIdx % 2) * 0.5) % 1;
        const cv = (v * rows) % 1;
        const dx = (cu - 0.5) * 2;
        const dy = (cv - 0.5) * 2;
        const dome = Math.max(0, 1 - (dx * dx * 0.9 + dy * dy * 1.02));
        const kernelVar = tileableFbm2D(Math.floor(u * cols) / cols, rowIdx / rows, 8, seed + 163, 2);
        h = Math.pow(dome, 0.55);
        col.copy(c2).lerp(c1, THREE.MathUtils.clamp(0.58 + dome * 0.42, 0, 1));
        if (crownHex && (dome > 0.55 || kernelVar > 0.62)) {
          col.lerp(cCrown, Math.min(0.65, Math.max(0, dome - 0.52) * 0.7 + Math.max(0, kernelVar - 0.62) * 1.2));
        }
        normalStrength = 1.65;
      } else if (pattern === 'stalk_fibrous') {
        // Crisp vertical vascular ridges + clean root-to-tip green gradient (celery, leek, scallion, asparagus)
        const ribs = 0.5 + 0.5 * Math.cos(u * 20 * Math.PI * 2);
        const fiber = tileableFbm2D(u * 14, v * 2.5, 10, seed + 179, 2);
        h = THREE.MathUtils.clamp(0.4 + ribs * 0.34 + (fiber - 0.5) * 0.14, 0, 1);
        const grad = THREE.MathUtils.smoothstep(v, 0.12, 0.72);
        col.copy(c2).lerp(c1, grad);
        col.offsetHSL(0, 0, (ribs - 0.5) * 0.05);
        normalStrength = 1.35;
      } else if (pattern === 'mushroom_cap') {
        // Clean velvety fresh mushroom cap with gentle organic shading (zero moldy speckles)
        const mottle = tileableFbm2D(u * 4.5, v * 4.5, 8, seed + 193, 3);
        const silky = tileableFbm2D(u * 12, v * 12, 12, seed + 211, 2);
        h = THREE.MathUtils.clamp(0.5 + (mottle - 0.5) * 0.16 + (silky - 0.5) * 0.08, 0, 1);
        col.copy(c1).lerp(c2, THREE.MathUtils.clamp((mottle - 0.32) * 0.32 + (silky - 0.5) * 0.08, 0, 0.34));
        normalStrength = 0.95;
      } else if (pattern === 'garden_soil') {
        // Rich dark moist tilled organic garden loam with fine humic clods & subtle mineral flecks
        const clod = tileableFbm2D(u * 7, v * 7, 8, seed + 241, 3);
        const grit = tileableFbm2D(u * 22, v * 22, 24, seed + 257, 2);
        const pebble = grit > 0.8 ? (grit - 0.8) * 3.2 : 0;
        h = THREE.MathUtils.clamp(clod * 0.62 + grit * 0.28 + pebble * 0.2, 0, 1);
        col.copy(c1).lerp(c2, THREE.MathUtils.clamp(clod * 0.65 + grit * 0.22, 0, 1));
        if (pebble > 0.15) {
          col.lerp(cCrown, Math.min(0.45, pebble * 0.55));
        }
        normalStrength = 2.4;
      } else if (pattern === 'mossy_oak_log') {
        // Furrowed woodland hardwood oak bark with lush emerald moss cushions
        const bark = tileableFbm2D(u * 4, v * 16, 12, seed + 269, 3);
        const ridge = 0.5 + 0.5 * Math.sin((u * 14 + bark * 2.2) * Math.PI * 2);
        const moss = tileableFbm2D(u * 3.5, v * 3.5, 6, seed + 281, 3);
        const mossMask = THREE.MathUtils.smoothstep(moss, 0.56, 0.74);
        h = THREE.MathUtils.clamp(ridge * 0.48 + bark * 0.42 + mossMask * 0.15, 0, 1);
        col.copy(c1).lerp(c2, ridge * 0.52 + bark * 0.22);
        col.lerp(cCrown, mossMask * 0.82);
        normalStrength = 2.6;
      } else if (pattern === 'bamboo_stake') {
        // Natural tan bamboo cane with vertical fibers and periodic culm node rings
        const fiber = tileableFbm2D(u * 18, v * 2.5, 10, seed + 293, 2);
        const nodeDist = Math.abs(((v * 4) % 1) - 0.5);
        const nodeRing = Math.exp(-nodeDist * 48);
        h = THREE.MathUtils.clamp(0.46 + fiber * 0.18 + nodeRing * 0.32, 0, 1);
        col.copy(c1).lerp(c2, fiber * 0.26 + nodeRing * 0.42);
        normalStrength = 1.3;
      } else {
        // pod_seam (green beans, snow peas, edamame)
        const fuzz = tileableFbm2D(u * 10, v * 10, 12, seed + 223, 2);
        const seam = Math.exp(-Math.abs(u - 0.5) * 24) * 0.28;
        h = THREE.MathUtils.clamp(0.5 + (fuzz - 0.5) * 0.14 + seam, 0, 1);
        col.copy(c1).lerp(c2, seam * 0.65 + fuzz * 0.14);
        normalStrength = 0.95;
      }

      heights[y * size + x] = h;
      // Convert THREE.Color (Linear) back to sRGB bytes before writing to sRGB CanvasTexture!
      col.convertLinearToSRGB();
      const o = (y * size + x) * 4;
      img.data[o] = Math.round(THREE.MathUtils.clamp(col.r, 0, 1) * 255);
      img.data[o + 1] = Math.round(THREE.MathUtils.clamp(col.g, 0, 1) * 255);
      img.data[o + 2] = Math.round(THREE.MathUtils.clamp(col.b, 0, 1) * 255);
      img.data[o + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const albedoMap = new THREE.CanvasTexture(canvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.repeat.set(repX, repY);
  albedoMap.anisotropy = 4;
  albedoMap.needsUpdate = true;
  disposables.push(albedoMap);

  const normalMap = buildSobelNormalMap(heights, size, normalStrength, repX, repY, disposables);
  return { albedoMap, normalMap };
}
