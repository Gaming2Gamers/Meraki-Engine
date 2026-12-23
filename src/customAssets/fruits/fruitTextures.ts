import * as THREE from 'three';
import { tileableFbm2D } from '../../utils/hash';

export type FruitSkinPattern =
  | 'pome_blush'
  | 'citrus_dimpled'
  | 'berry_bloom'
  | 'strawberry_achenes'
  | 'melon_striped'
  | 'melon_netted'
  | 'pineapple_scales'
  | 'dragonfruit_scales'
  | 'kiwi_fuzzy'
  | 'tropical_smooth'
  | 'coconut_husk'
  | 'pomegranate_leather'
  | 'orchard_bark'
  | 'garden_soil'
  | 'botanical_leaf';

export interface FruitTexturePair {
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
 * Deterministic procedural Canvas PBR fruit skin & orchard botanical surface generator.
 * Always writes true sRGB (`convertLinearToSRGB()`) so ripe fruits look crisp, glossy, and vibrant.
 */
export function createFruitSkinTextures(options: {
  pattern: FruitSkinPattern;
  primaryHex: string;
  secondaryHex: string;
  accentHex?: string;
  seed: number;
  disposables: Array<{ dispose: () => void }>;
}): FruitTexturePair {
  const { pattern, primaryHex, secondaryHex, accentHex, seed, disposables } = options;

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
  const cAcc = new THREE.Color(accentHex ?? secondaryHex);
  const col = new THREE.Color();

  let normalStrength = 1.8;
  let repX = 1;
  let repY = 1;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0.5;
      col.copy(c1);

      if (pattern === 'pome_blush') {
        // Sun-ripened orchard blush + crisp micro-lenticel speckles (apple, pear, peach, apricot, mango)
        const blush = Math.pow(Math.max(0, Math.sin(u * Math.PI * 2 + 0.5) * 0.5 + 0.5), 1.4);
        const streak = tileableFbm2D(u * 10, v * 3, 8, seed + 13, 3);
        const lenticel = tileableFbm2D(u * 26, v * 26, 12, seed + 29, 2);
        col.lerp(c2, THREE.MathUtils.clamp(blush * 0.45 + streak * 0.25, 0, 0.72));
        if (lenticel > 0.76) {
          col.lerp(cAcc, 0.28);
        }
        h = 0.5 + streak * 0.08 + (lenticel - 0.5) * 0.06;
        normalStrength = 0.9;
      } else if (pattern === 'citrus_dimpled') {
        // Authentic oil-gland dimpled citrus zest (orange, lemon, lime, grapefruit, yuzu)
        const cellX = u * 24;
        const cellY = v * 24;
        const gx = Math.floor(cellX);
        const gy = Math.floor(cellY);
        const fx = cellX - gx - 0.5;
        const fy = cellY - gy - 0.5;
        const jitter = tileableFbm2D(u * 8, v * 8, 8, seed + 17, 2) * 0.22 - 0.11;
        const dist = Math.hypot(fx + jitter, fy - jitter);
        const pore = Math.max(0, 1 - dist * 3.1);
        const toneVar = tileableFbm2D(u * 5, v * 5, 6, seed + 5, 2);
        col.lerp(c2, pore * 0.24 + toneVar * 0.18);
        h = 0.62 - pore * 0.34;
        normalStrength = 2.6;
      } else if (pattern === 'berry_bloom') {
        // Velvety waxy bloom sheen on dark berries, grapes, plums, cherries
        const n = tileableFbm2D(u * 6, v * 6, 8, seed + 23, 3);
        const bloom = Math.pow(Math.max(0, n - 0.32), 1.3) * 0.42;
        col.lerp(c2, bloom);
        h = 0.5 + (n - 0.5) * 0.08;
        normalStrength = 0.8;
      } else if (pattern === 'strawberry_achenes') {
        // Glossy crimson strawberry skin with neatly spaced golden seed achenes in dimples
        const sx = u * 16;
        const sy = v * 12;
        const rowShift = Math.floor(sy) % 2 === 0 ? 0 : 0.5;
        const fx = ((sx + rowShift) % 1) - 0.5;
        const fy = (sy % 1) - 0.5;
        const d = Math.hypot(fx * 1.1, fy * 1.35);
        const dimple = Math.max(0, 1 - d * 2.4);
        const seedDot = d < 0.14 ? 1 : 0;
        col.lerp(c2, Math.max(0, v - 0.72) * 0.45);
        if (seedDot > 0) {
          col.copy(cAcc);
        }
        h = 0.55 - dimple * 0.28 + seedDot * 0.22;
        normalStrength = 2.8;
      } else if (pattern === 'melon_striped') {
        // Bold jagged dark-emerald & spring-jade watermelon rind stripes
        const wobble = tileableFbm2D(u * 12, v * 6, 8, seed + 41, 3) * 0.38;
        const band = Math.sin((u * 11 + wobble) * Math.PI * 2);
        const stripeMask = THREE.MathUtils.smoothstep(band, -0.15, 0.35);
        col.lerp(c2, stripeMask);
        const fine = tileableFbm2D(u * 18, v * 18, 10, seed + 51, 2);
        col.offsetHSL(0, 0, (fine - 0.5) * 0.04);
        h = 0.5 + stripeMask * 0.1 + (fine - 0.5) * 0.08;
        normalStrength = 1.4;
      } else if (pattern === 'melon_netted') {
        // Corky raised diamond netting over warm cantaloupe/honeydew skin
        const n1 = tileableFbm2D(u * 14, v * 14, 10, seed + 61, 3);
        const netA = Math.abs(Math.sin((u * 14 + v * 14 + n1 * 1.1) * Math.PI));
        const netB = Math.abs(Math.sin((u * 14 - v * 14 + n1 * 1.1) * Math.PI));
        const ridge = Math.max(
          THREE.MathUtils.smoothstep(0.16, 0.0, netA),
          THREE.MathUtils.smoothstep(0.16, 0.0, netB),
        );
        col.lerp(c2, ridge * 0.78);
        h = 0.42 + ridge * 0.48;
        normalStrength = 3.2;
      } else if (pattern === 'pineapple_scales') {
        // Crisp Fibonacci hexagonal golden pineapple eyes with warm amber bevels
        const sx = u * 11;
        const sy = v * 9;
        const diagA = (sx + sy) % 1;
        const diagB = (sx - sy + 16) % 1;
        const edgeA = Math.min(diagA, 1 - diagA);
        const edgeB = Math.min(diagB, 1 - diagB);
        const groove = Math.min(edgeA, edgeB);
        const eyeDome = THREE.MathUtils.smoothstep(0.04, 0.24, groove);
        col.copy(c2).lerp(c1, eyeDome);
        if (groove > 0.36) col.lerp(cAcc, 0.35);
        h = 0.2 + eyeDome * 0.72;
        normalStrength = 3.8;
      } else if (pattern === 'dragonfruit_scales') {
        // Vibrant magenta pitaya skin with overlapping lime-tipped scalloped scales
        const sx = u * 8;
        const sy = v * 7;
        const shift = Math.floor(sy) % 2 === 0 ? 0 : 0.5;
        const fx = ((sx + shift) % 1) - 0.5;
        const fy = sy % 1;
        const scaleArc = fy - fx * fx * 1.3;
        const tip = scaleArc > 0.72 && Math.abs(fx) < 0.24 ? 1 : 0;
        col.lerp(c2, Math.max(0, 1 - scaleArc) * 0.32);
        if (tip > 0) col.lerp(cAcc, 0.85);
        h = 0.38 + THREE.MathUtils.clamp(scaleArc, 0, 1) * 0.45;
        normalStrength = 2.8;
      } else if (pattern === 'kiwi_fuzzy') {
        // Fine warm golden-brown downy kiwi fur micro-texture
        const fuzz = tileableFbm2D(u * 34, v * 34, 16, seed + 77, 3);
        col.lerp(c2, fuzz * 0.48);
        h = 0.3 + fuzz * 0.55;
        normalStrength = 2.6;
      } else if (pattern === 'coconut_husk') {
        // Fibrous longitudinal coconut coir strands
        const fibers = tileableFbm2D(u * 26, v * 5, 12, seed + 83, 3);
        const grain = 0.5 + 0.5 * Math.sin((u * 32 + fibers * 2.2) * Math.PI * 2);
        col.lerp(c2, grain * 0.44 + fibers * 0.22);
        h = 0.35 + grain * 0.38;
        normalStrength = 3.0;
      } else if (pattern === 'pomegranate_leather') {
        // Smooth leathery ruby-crimson peel with subtle warm golden-rose sheen
        const n = tileableFbm2D(u * 7, v * 7, 8, seed + 91, 3);
        col.lerp(c2, n * 0.38);
        col.lerp(cAcc, Math.max(0, n - 0.68) * 0.35);
        h = 0.48 + n * 0.14;
        normalStrength = 1.4;
      } else if (pattern === 'orchard_bark') {
        // Furrowed natural orchard wood bark
        const n = tileableFbm2D(u * 12, v * 4, 8, seed + 101, 3);
        const furrow = Math.pow(0.5 + 0.5 * Math.sin((u * 16 + n * 1.9) * Math.PI * 2), 1.5);
        col.lerp(c2, furrow * 0.62);
        h = 0.22 + furrow * 0.64;
        normalStrength = 3.6;
        repX = 1;
        repY = 2;
      } else if (pattern === 'garden_soil') {
        // Rich dark tilled orchard loam with warm humus crumbs
        const n1 = tileableFbm2D(u * 16, v * 16, 12, seed + 111, 3);
        const n2 = tileableFbm2D(u * 36, v * 36, 16, seed + 123, 2);
        col.lerp(c2, n1 * 0.55 + n2 * 0.25);
        h = 0.2 + n1 * 0.45 + n2 * 0.35;
        normalStrength = 3.4;
        repX = 2;
        repY = 2;
      } else if (pattern === 'botanical_leaf') {
        // Crisp midrib + feather lateral leaf venation
        const midrib = Math.exp(-Math.pow((u - 0.5) * 18, 2));
        const lat = Math.pow(0.5 + 0.5 * Math.sin(((v * 10 - Math.abs(u - 0.5) * 5)) * Math.PI * 2), 4);
        const vein = Math.min(1, midrib * 0.85 + lat * 0.3);
        col.lerp(c2, vein * 0.5);
        h = 0.44 + vein * 0.36;
        normalStrength = 2.0;
      } else {
        // tropical_smooth (banana, avocado, papaya, guava, starfruit, lychee, passionfruit)
        const n = tileableFbm2D(u * 7, v * 7, 8, seed + 67, 3);
        const grad = THREE.MathUtils.smoothstep(v, 0.1, 0.9);
        col.lerp(c2, grad * 0.32 + (n - 0.5) * 0.18);
        h = 0.5 + (n - 0.5) * 0.1;
        normalStrength = 1.1;
      }

      heights[y * size + x] = h;
      const srgb = col.clone().convertLinearToSRGB();
      const o = (y * size + x) * 4;
      img.data[o] = Math.round(THREE.MathUtils.clamp(srgb.r, 0, 1) * 255);
      img.data[o + 1] = Math.round(THREE.MathUtils.clamp(srgb.g, 0, 1) * 255);
      img.data[o + 2] = Math.round(THREE.MathUtils.clamp(srgb.b, 0, 1) * 255);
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
