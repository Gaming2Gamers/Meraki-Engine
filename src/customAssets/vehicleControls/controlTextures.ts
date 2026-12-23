import * as THREE from 'three';
import { tileableFbm2D } from '../../utils/hash';

export type ControlSurfacePattern =
  | 'brushed_billet'
  | 'carbon_twill'
  | 'knurled_diamond'
  | 'sport_leather'
  | 'matte_polymer';

export interface ControlTexturePair {
  albedoMap: THREE.CanvasTexture | null;
  normalMap: THREE.CanvasTexture | null;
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
 * Generates sRGB-accurate procedural automotive cockpit PBR surfaces (brushed billet aluminum,
 * 2x2 carbon fiber twill, diamond knurling, perforated sport leather, tactile soft-touch polymer).
 */
export function createControlSurfaceTextures(options: {
  pattern: ControlSurfacePattern;
  primaryHex: string;
  secondaryHex: string;
  seed: number;
  disposables: Array<{ dispose: () => void }>;
}): ControlTexturePair {
  const { pattern, primaryHex, secondaryHex, seed, disposables } = options;
  if (typeof document === 'undefined') return { albedoMap: null, normalMap: null };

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
  const col = new THREE.Color();

  let normalStrength = 2.2;
  let repX = 1;
  let repY = 1;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0.5;
      col.copy(c1);

      if (pattern === 'brushed_billet') {
        const streak = tileableFbm2D(u * 2, v * 48, 12, seed + 5, 3);
        col.lerp(c2, (streak - 0.5) * 0.16 + 0.08);
        h = 0.5 + (streak - 0.5) * 0.18;
        normalStrength = 0.65;
        repX = 3;
        repY = 3;
      } else if (pattern === 'carbon_twill') {
        // Fine diagonal 2x2 motorsport carbon fiber weave
        const cellX = Math.floor(u * 32);
        const cellY = Math.floor(v * 32);
        const phase = (cellX + cellY) % 4;
        const fx = (u * 32) % 1;
        const fy = (v * 32) % 1;
        const isWarp = phase < 2;
        const arch = isWarp ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
        col.lerp(c2, isWarp ? 0.14 + arch * 0.18 : 0.36 - arch * 0.10);
        h = 0.40 + arch * 0.22;
        normalStrength = 0.95;
        repX = 5;
        repY = 5;
      } else if (pattern === 'knurled_diamond') {
        // Precision CNC diamond knurl grip ridges
        const dA = Math.abs(((u * 20 + v * 20) % 1) - 0.5) * 2;
        const dB = Math.abs(((u * 20 - v * 20 + 20) % 1) - 0.5) * 2;
        const pyramid = Math.min(dA, dB);
        col.lerp(c2, (1 - pyramid) * 0.32);
        h = 0.15 + pyramid * 0.78;
        normalStrength = 4.4;
      } else if (pattern === 'sport_leather') {
        const grain = tileableFbm2D(u * 22, v * 22, 12, seed + 21, 3);
        const fine = tileableFbm2D(u * 48, v * 48, 16, seed + 33, 2);
        col.lerp(c2, grain * 0.34);
        h = 0.35 + grain * 0.36 + fine * 0.2;
        normalStrength = 2.4;
      } else {
        // matte_polymer micro-pebble dash texture
        const pebble = tileableFbm2D(u * 36, v * 36, 16, seed + 41, 2);
        col.lerp(c2, pebble * 0.2);
        h = 0.42 + pebble * 0.22;
        normalStrength = 1.6;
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

  const normalMap = buildSobelNormal(heights, size, normalStrength, repX, repY, disposables);
  return { albedoMap, normalMap };
}

/**
 * Generates crisp laser-etched cockpit graphic legend plates (START ENGINE, H-Pattern numbers,
 * Drive Mode ring labels, Hazard triangle, E-STOP ring) with zero external PNGs.
 */
export function createCockpitLegendTexture(options: {
  title: string;
  subtitle?: string;
  bgHex: string;
  fgHex: string;
  accentHex?: string;
  shape?: 'circle' | 'plate';
  ringLabels?: string[];
  disposables: Array<{ dispose: () => void }>;
}): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = options.bgHex;
  ctx.fillRect(0, 0, size, size);

  if (options.shape === 'circle') {
    ctx.strokeStyle = options.accentHex ?? options.fgHex;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = options.accentHex ?? '#454e60';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, size - 16, size - 16);
  }

  if (options.ringLabels && options.ringLabels.length > 0) {
    ctx.fillStyle = options.fgHex;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const n = options.ringLabels.length;
    for (let i = 0; i < n; i++) {
      const deg = -135 + (i / Math.max(1, n - 1)) * 270;
      const rad = ((deg - 90) * Math.PI) / 180;
      const rx = size / 2 + Math.cos(rad) * size * 0.34;
      const ry = size / 2 + Math.sin(rad) * size * 0.34;
      ctx.fillText(options.ringLabels[i], rx, ry);
    }
  }

  if (options.title) {
    ctx.fillStyle = options.fgHex;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.title, size / 2, options.subtitle ? size * 0.42 : size * 0.5);
  }
  if (options.subtitle) {
    ctx.fillStyle = options.accentHex ?? options.fgHex;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.subtitle, size / 2, size * 0.62);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  options.disposables.push(tex);
  return tex;
}
