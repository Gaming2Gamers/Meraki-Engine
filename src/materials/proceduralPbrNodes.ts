/**
 * Clean-Room Pure-TypeScript Procedural PBR Node Graph Baker for Meraki Genesis Forge ∞
 *
 * Inspired by MIT `RodZill4/material-maker` node-graph procedural synthesis.
 * Zero DOM/Canvas dependencies: runs identically in WebGPU/WebGL browsers, Web Workers,
 * and headless Node verification pipelines.
 *
 * Provides deterministic, toroidally tileable 2D procedural node primitives
 * (`fbmNoise`, `voronoiCracks`, `brushedAnisotropic`, `hexGrid`, `twillWeave`,
 * `heightToNormalMap`, `blendMasks`) compiling into matched RGBA `Uint8Array` PBR
 * channels (`albedo`, `normal`, `roughness`, `metallic`, `emissive`) plus a
 * `THREE.DataTexture` factory with deterministic `.dispose()` bundle cleanup.
 */

import * as THREE from 'three';

export type ProceduralPbrPresetId =
  | 'obsidian_kintsugi_gold'
  | 'brushed_titanium_cnc'
  | 'carbon_weave_robotics'
  | 'anodized_cyan_alloy';

export type MaskBlendMode =
  | 'mix'
  | 'add'
  | 'multiply'
  | 'screen'
  | 'max'
  | 'min'
  | 'subtract'
  | 'overlay';

export interface FbmNoiseOptions {
  width: number;
  height?: number;
  /** Integer base tiling period across [0, 1) UV span (default 4) */
  period?: number;
  /** Number of FBM octaves (default 4, clamped 1..8) */
  octaves?: number;
  /** Amplitude persistence per octave (default 0.5) */
  persistence?: number;
  /** Deterministic uint32 seed (default 1337) */
  seed?: number;
  /** When true, computes ridged multifractal `1 - |2n - 1|` */
  ridge?: boolean;
}

export interface VoronoiCracksOptions {
  width: number;
  height?: number;
  /** Integer cell count across U/V for seamless toroidal tiling (default 6) */
  cells?: number;
  /** Cell jitter in [0, 1] (default 0.85) */
  jitter?: number;
  /** Normalized F2-F1 crack width threshold (default 0.055) */
  crackWidth?: number;
  /** Softness feather around crack edge (default 0.03) */
  crackSoftness?: number;
  /** Optional tileable FBM domain warp amplitude in UV space (default 0.05) */
  warpAmount?: number;
  /** Domain warp period (default 3) */
  warpPeriod?: number;
  /** Deterministic uint32 seed (default 4201) */
  seed?: number;
}

export interface VoronoiCracksResult {
  /** Exact toroidal F2 - F1 distance to nearest Voronoi border, normalized [0, 1] */
  edgeDistance: Float32Array;
  /** Deterministic per-cell ID hash in [0, 1] */
  cellId: Float32Array;
  /** Smooth crack highlight mask in [0, 1] (1.0 along fracture centerline) */
  crackMask: Float32Array;
}

export interface BrushedAnisotropicOptions {
  width: number;
  height?: number;
  /** Streak orientation: 'horizontal' (U) or 'vertical' (V) for exact periodic wrapping */
  direction?: 'horizontal' | 'vertical';
  /** Fine streak density across the perpendicular axis (default 64) */
  streakDensity?: number;
  /** Longitudinal variation frequency along the brush axis (default 4) */
  streakLengthFreq?: number;
  /** Satin micro-grain blend [0, 1] (default 0.18) */
  grainAmount?: number;
  /** Deterministic uint32 seed (default 7711) */
  seed?: number;
}

export interface HexGridOptions {
  width: number;
  height?: number;
  /** Integer horizontal hex columns (default 8) */
  cols?: number;
  /** Even integer vertical hex rows for seamless toroidal tiling (default 8) */
  rows?: number;
  /** Bevel/mortar border thickness relative to cell radius [0.01, 0.45] (default 0.11) */
  borderWidth?: number;
  /** Deterministic uint32 seed (default 9001) */
  seed?: number;
}

export interface HexGridResult {
  /** Recessed seam / mortar mask in [0, 1] (1.0 in groove, 0.0 on flat hex face) */
  edgeMask: Float32Array;
  /** Raised beveled hex cell height in [0, 1] */
  cellHeight: Float32Array;
  /** Deterministic per-cell ID hash in [0, 1] */
  cellId: Float32Array;
}

export interface TwillWeaveOptions {
  width: number;
  height?: number;
  /** Integer number of 4-strand 2x2 twill tiles per UV span (default 6 -> 24 yarns) */
  tiles?: number;
  /** Deterministic micro-fiber roughness variation seed (default 31337) */
  seed?: number;
}

export interface TwillWeaveResult {
  height: Float32Array;
  /** 1.0 on warp (horizontal) yarn crown, 0.0 on weft (vertical) yarn crown */
  warpMask: Float32Array;
}

export interface BakePbrPresetOptions {
  /** Texture resolution (width === height when height omitted, default 128) */
  size?: number;
  width?: number;
  height?: number;
  /** Deterministic uint32 seed override */
  seed?: number;
  /** Surface normal relief intensity multiplier (default preset-tuned) */
  normalStrength?: number;
  /** Optional wear / patina intensity [0, 1] */
  wear?: number;
}

export interface BakedPbrChannels {
  width: number;
  height: number;
  preset: ProceduralPbrPresetId | 'custom';
  seed: number;
  /** RGBA sRGB albedo bytes (`width * height * 4`) */
  albedo: Uint8Array;
  /** RGBA tangent-space unit normal bytes (`width * height * 4`) */
  normal: Uint8Array;
  /** RGBA linear roughness bytes (`width * height * 4`, R=G=B) */
  roughness: Uint8Array;
  /** RGBA linear metallic bytes (`width * height * 4`, R=G=B) */
  metallic: Uint8Array;
  /** RGBA sRGB emissive mask bytes (`width * height * 4`) */
  emissive: Uint8Array;
  /** Scalar normalized surface heightfield (`width * height`, [0, 1]) */
  heightMap: Float32Array;
}

export interface ProceduralPbrTextureBundle {
  readonly preset: ProceduralPbrPresetId | 'custom';
  readonly width: number;
  readonly height: number;
  readonly channels: BakedPbrChannels;
  readonly albedoMap: THREE.DataTexture;
  readonly normalMap: THREE.DataTexture;
  readonly roughnessMap: THREE.DataTexture;
  readonly metallicMap: THREE.DataTexture;
  readonly emissiveMap: THREE.DataTexture;
  readonly isDisposed: boolean;
  createStandardMaterial: (overrides?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  dispose: () => void;
}

export interface ProceduralPbrPresetMeta {
  id: ProceduralPbrPresetId;
  label: string;
  description: string;
  baseHex: string;
  accentHex: string;
  defaultSeed: number;
  defaultNormalStrength: number;
  hasEmissiveAccent: boolean;
}

export const PROCEDURAL_PBR_PRESETS: Readonly<Record<ProceduralPbrPresetId, ProceduralPbrPresetMeta>> = {
  obsidian_kintsugi_gold: {
    id: 'obsidian_kintsugi_gold',
    label: 'Obsidian Kintsugi Gold',
    description: 'Deep satin obsidian ceramic (#0b0d19) fractured with lustrous metallic gold veins (#d4af37) and warm emissive seams.',
    baseHex: '#0b0d19',
    accentHex: '#d4af37',
    defaultSeed: 0x0b0d19d4,
    defaultNormalStrength: 2.6,
    hasEmissiveAccent: true,
  },
  brushed_titanium_cnc: {
    id: 'brushed_titanium_cnc',
    label: 'Brushed Titanium CNC',
    description: 'Grade-5 Ti-6Al-4V precision milled titanium with anisotropic hairline brush grain and satin toolpath relief.',
    baseHex: '#98a3b0',
    accentHex: '#cfd7e0',
    defaultSeed: 0x717a1005,
    defaultNormalStrength: 1.9,
    hasEmissiveAccent: false,
  },
  carbon_weave_robotics: {
    id: 'carbon_weave_robotics',
    label: 'Carbon Weave Robotics',
    description: 'Aerospace 2×2 twill carbon fiber laminate reinforced with subtle hex subsurface weave for Gemmai chassis shells.',
    baseHex: '#151924',
    accentHex: '#2a3245',
    defaultSeed: 0xc4b02026,
    defaultNormalStrength: 2.8,
    hasEmissiveAccent: false,
  },
  anodized_cyan_alloy: {
    id: 'anodized_cyan_alloy',
    label: 'Anodized Cyan Alloy',
    description: 'Bead-blasted electric cyan anodized aluminum (#0095ff) with precision hex micro-knurling and recessed telemetry traces.',
    baseHex: '#0095ff',
    accentHex: '#5ce1ff',
    defaultSeed: 0x0095ff42,
    defaultNormalStrength: 2.3,
    hasEmissiveAccent: true,
  },
};

export const PROCEDURAL_PBR_PRESET_IDS: readonly ProceduralPbrPresetId[] = [
  'obsidian_kintsugi_gold',
  'brushed_titanium_cnc',
  'carbon_weave_robotics',
  'anodized_cyan_alloy',
];

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
  if (!Number.isFinite(v)) return 0;
  const r = Math.round(v);
  return r < 0 ? 0 : r > 255 ? 255 : r;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function quinticFade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function avalanche32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function hash2D01(ix: number, iy: number, seed: number): number {
  const h = avalanche32(
    Math.imul(ix | 0, 0x27d4eb2d) ^
      Math.imul(iy | 0, 0x165667b1) ^
      Math.imul((seed | 0) ^ 0x9e3779b9, 0x7feb352d),
  );
  return h / 4294967296;
}

function wrapInt(i: number, period: number): number {
  const m = i % period;
  return m < 0 ? m + period : m;
}

function resolveDims(width: number, height?: number): { w: number; h: number } {
  const w = Math.max(4, Math.min(2048, Math.round(Number.isFinite(width) ? width : 128)));
  const h = Math.max(4, Math.min(2048, Math.round(Number.isFinite(height ?? width) ? (height ?? width) : w)));
  return { w, h };
}

function hexToRgbBytes(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 6) {
    const n = Number.parseInt(clean, 16);
    if (Number.isFinite(n)) {
      return [(n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
    }
  }
  const c = new THREE.Color(hex);
  return [clampByte(c.r * 255), clampByte(c.g * 255), clampByte(c.b * 255)];
}

/**
 * Evaluates a single toroidally tileable value-noise sample at normalized UV `(u, v)`
 * with integer periods `(periodX, periodY)`.
 */
function samplePeriodicValueNoise(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const px = Math.max(1, Math.round(periodX));
  const py = Math.max(1, Math.round(periodY));
  const x = u * px;
  const y = v * py;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = quinticFade(x - xi);
  const fy = quinticFade(y - yi);

  const x0 = wrapInt(xi, px);
  const x1 = (x0 + 1) % px;
  const y0 = wrapInt(yi, py);
  const y1 = (y0 + 1) % py;

  const c00 = hash2D01(x0, y0, seed);
  const c10 = hash2D01(x1, y0, seed);
  const c01 = hash2D01(x0, y1, seed);
  const c11 = hash2D01(x1, y1, seed);

  const nx0 = c00 + (c10 - c00) * fx;
  const nx1 = c01 + (c11 - c01) * fx;
  return nx0 + (nx1 - nx0) * fy;
}

/**
 * Node Primitive 1: Toroidally tileable multi-octave 2D Fractal Brownian Motion noise.
 * Guarantees exact seamless wrap across U and V boundaries and outputs strictly in [0, 1].
 */
export function fbmNoise(options: FbmNoiseOptions): Float32Array<ArrayBuffer> {
  const { w, h } = resolveDims(options.width, options.height);
  const basePeriod = Math.max(1, Math.round(options.period ?? 4));
  const octaves = Math.max(1, Math.min(8, Math.round(options.octaves ?? 4)));
  const persistence = clamp01(options.persistence ?? 0.5);
  const seed = (options.seed ?? 1337) >>> 0;
  const ridge = Boolean(options.ridge);

  const out = new Float32Array(w * h);

  for (let y = 0; y < h; y += 1) {
    const v = y / h;
    for (let x = 0; x < w; x += 1) {
      const u = x / w;
      let sum = 0;
      let amp = 1.0;
      let norm = 0;
      let p = basePeriod;

      for (let o = 0; o < octaves; o += 1) {
        let n = samplePeriodicValueNoise(u, v, p, p, (seed + Math.imul(o, 7919)) >>> 0);
        if (ridge) {
          n = 1.0 - Math.abs(n * 2.0 - 1.0);
        }
        sum += n * amp;
        norm += amp;
        amp *= persistence;
        p *= 2;
      }

      out[y * w + x] = norm > 0 ? clamp01(sum / norm) : 0;
    }
  }

  return out;
}

/**
 * Node Primitive 2: Toroidally tileable Voronoi Crack / Fracture generator (`F2 - F1` edge distance).
 * Supports periodic FBM domain warping for authentic organic Kintsugi gold ceramic fractures.
 */
export function voronoiCracks(options: VoronoiCracksOptions): VoronoiCracksResult {
  const { w, h } = resolveDims(options.width, options.height);
  const cells = Math.max(2, Math.min(64, Math.round(options.cells ?? 6)));
  const jitter = clamp01(options.jitter ?? 0.85);
  const crackWidth = Math.max(0.002, Math.min(0.45, options.crackWidth ?? 0.055));
  const crackSoftness = Math.max(0.001, Math.min(0.25, options.crackSoftness ?? 0.03));
  const warpAmount = Math.max(0, Math.min(0.35, options.warpAmount ?? 0.05));
  const warpPeriod = Math.max(1, Math.round(options.warpPeriod ?? 3));
  const seed = (options.seed ?? 4201) >>> 0;

  const total = w * h;
  const edgeDistance = new Float32Array(total);
  const cellId = new Float32Array(total);
  const crackMask = new Float32Array(total);

  // Precompute deterministic cell site offsets in [0, 1)^2 for fast 3x3 periodic lookup
  const siteX = new Float32Array(cells * cells);
  const siteY = new Float32Array(cells * cells);
  const siteHash = new Float32Array(cells * cells);
  const halfMargin = (1.0 - jitter) * 0.5;

  for (let cy = 0; cy < cells; cy += 1) {
    for (let cx = 0; cx < cells; cx += 1) {
      const ci = cy * cells + cx;
      siteX[ci] = halfMargin + hash2D01(cx, cy, seed ^ 0x11111111) * jitter;
      siteY[ci] = halfMargin + hash2D01(cx, cy, seed ^ 0x22222222) * jitter;
      siteHash[ci] = hash2D01(cx, cy, seed ^ 0x33333333);
    }
  }

  for (let y = 0; y < h; y += 1) {
    const v0 = y / h;
    for (let x = 0; x < w; x += 1) {
      const u0 = x / w;

      let u = u0;
      let v = v0;
      if (warpAmount > 0) {
        const wx =
          samplePeriodicValueNoise(u0, v0, warpPeriod, warpPeriod, seed ^ 0x44444444) * 0.65 +
          samplePeriodicValueNoise(u0, v0, warpPeriod * 2, warpPeriod * 2, seed ^ 0x55555555) * 0.35;
        const wy =
          samplePeriodicValueNoise(u0, v0, warpPeriod, warpPeriod, seed ^ 0x66666666) * 0.65 +
          samplePeriodicValueNoise(u0, v0, warpPeriod * 2, warpPeriod * 2, seed ^ 0x77777777) * 0.35;
        u = (u0 + (wx - 0.5) * 2 * warpAmount + 10) % 1;
        v = (v0 + (wy - 0.5) * 2 * warpAmount + 10) % 1;
      }

      const gx = u * cells;
      const gy = v * cells;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const fx = gx - ix;
      const fy = gy - iy;

      let f1Sq = Number.POSITIVE_INFINITY;
      let f2Sq = Number.POSITIVE_INFINITY;
      let bestCellHash = 0;

      for (let oy = -1; oy <= 1; oy += 1) {
        const ny = wrapInt(iy + oy, cells);
        for (let ox = -1; ox <= 1; ox += 1) {
          const nx = wrapInt(ix + ox, cells);
          const ci = ny * cells + nx;
          const dx = ox + siteX[ci] - fx;
          const dy = oy + siteY[ci] - fy;
          const dSq = dx * dx + dy * dy;

          if (dSq < f1Sq) {
            f2Sq = f1Sq;
            f1Sq = dSq;
            bestCellHash = siteHash[ci];
          } else if (dSq < f2Sq) {
            f2Sq = dSq;
          }
        }
      }

      const borderDist = Math.max(0, Math.sqrt(f2Sq) - Math.sqrt(f1Sq));
      const idx = y * w + x;
      edgeDistance[idx] = clamp01(borderDist);
      cellId[idx] = bestCellHash;
      crackMask[idx] = 1.0 - smoothstep(crackWidth, crackWidth + crackSoftness, borderDist);
    }
  }

  return { edgeDistance, cellId, crackMask };
}

/**
 * Node Primitive 3: Toroidally tileable directional anisotropic brushed metal streaks
 * with subtle bead-blasted satin micro-grain.
 */
export function brushedAnisotropic(options: BrushedAnisotropicOptions): Float32Array<ArrayBuffer> {
  const { w, h } = resolveDims(options.width, options.height);
  const direction = options.direction ?? 'horizontal';
  const streakDensity = Math.max(4, Math.min(512, Math.round(options.streakDensity ?? 64)));
  const streakLengthFreq = Math.max(1, Math.min(32, Math.round(options.streakLengthFreq ?? 4)));
  const grainAmount = clamp01(options.grainAmount ?? 0.18);
  const seed = (options.seed ?? 7711) >>> 0;

  const out = new Float32Array(w * h);

  const pxPrimary = direction === 'horizontal' ? streakLengthFreq : streakDensity;
  const pyPrimary = direction === 'horizontal' ? streakDensity : streakLengthFreq;
  const pxFine = direction === 'horizontal' ? streakLengthFreq * 2 : streakDensity * 2;
  const pyFine = direction === 'horizontal' ? streakDensity * 2 : streakLengthFreq * 2;

  for (let y = 0; y < h; y += 1) {
    const v = y / h;
    for (let x = 0; x < w; x += 1) {
      const u = x / w;
      const coarseStreak = samplePeriodicValueNoise(u, v, pxPrimary, pyPrimary, seed ^ 0x1010101);
      const fineStreak = samplePeriodicValueNoise(u, v, pxFine, pyFine, seed ^ 0x2020202);
      const longBand = samplePeriodicValueNoise(
        u,
        v,
        direction === 'horizontal' ? 2 : Math.max(4, Math.round(streakDensity * 0.25)),
        direction === 'horizontal' ? Math.max(4, Math.round(streakDensity * 0.25)) : 2,
        seed ^ 0x3030303,
      );
      const microGrain = samplePeriodicValueNoise(u, v, Math.min(w, 64), Math.min(h, 64), seed ^ 0x4040404);

      const brushed = coarseStreak * 0.5 + fineStreak * 0.32 + longBand * 0.18;
      out[y * w + x] = clamp01(lerp(brushed, microGrain, grainAmount));
    }
  }

  return out;
}

/**
 * Node Primitive 4: Toroidally tileable hexagonal lattice grid.
 * Uses staggered periodic brick-hex packing (`rows` forced even) so U and V wrap seamlessly.
 */
export function hexGrid(options: HexGridOptions): HexGridResult {
  const { w, h } = resolveDims(options.width, options.height);
  const cols = Math.max(2, Math.min(64, Math.round(options.cols ?? 8)));
  const rawRows = Math.max(2, Math.min(64, Math.round(options.rows ?? 8)));
  const rows = rawRows % 2 === 0 ? rawRows : rawRows + 1;
  const borderWidth = Math.max(0.01, Math.min(0.45, options.borderWidth ?? 0.11));
  const seed = (options.seed ?? 9001) >>> 0;

  const total = w * h;
  const edgeMask = new Float32Array(total);
  const cellHeight = new Float32Array(total);
  const cellId = new Float32Array(total);

  // Two staggered rectangular sub-lattices form a periodic hex Voronoi tessellation
  // Scale V by sqrt(3)/2 in metric distance so cells have regular hexagonal geometry
  const rowAspect = 0.8660254037844386;

  for (let y = 0; y < h; y += 1) {
    const v = y / h;
    const gy = v * rows;
    const baseRow = Math.floor(gy);

    for (let x = 0; x < w; x += 1) {
      const u = x / w;
      const gx = u * cols;

      let d1 = Number.POSITIVE_INFINITY;
      let d2 = Number.POSITIVE_INFINITY;
      let bestCol = 0;
      let bestRow = 0;

      for (let ro = -1; ro <= 2; ro += 1) {
        const rr = baseRow + ro;
        const wrappedRow = wrapInt(rr, rows);
        const shiftX = (wrappedRow & 1) === 1 ? 0.5 : 0.0;
        const localBaseCol = Math.floor(gx - shiftX);
        const cy = rr + 0.5;
        const dy = (gy - cy) * rowAspect;

        for (let co = -1; co <= 2; co += 1) {
          const cc = localBaseCol + co;
          const cx = cc + shiftX + 0.5;
          const dx = gx - cx;
          const dist = Math.hypot(dx, dy);

          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            bestCol = wrapInt(cc, cols);
            bestRow = wrappedRow;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }

      // Distance from exact hex border is proportional to (d2 - d1)
      const borderDist = Math.max(0, (d2 - d1) * 1.15);
      const mask = 1.0 - smoothstep(borderWidth * 0.55, borderWidth * 1.25, borderDist);
      const bevel = smoothstep(borderWidth * 0.35, borderWidth * 1.9, borderDist);

      const idx = y * w + x;
      edgeMask[idx] = clamp01(mask);
      cellHeight[idx] = clamp01(0.18 + bevel * 0.82);
      cellId[idx] = hash2D01(bestCol, bestRow, seed);
    }
  }

  return { edgeMask, cellHeight, cellId };
}

/**
 * Helper Procedural Node: Seamless 2×2 Aerospace Twill Carbon Fiber Weave.
 */
export function twillWeave(options: TwillWeaveOptions): TwillWeaveResult {
  const { w, h } = resolveDims(options.width, options.height);
  const tiles = Math.max(1, Math.min(64, Math.round(options.tiles ?? 6)));
  const yarns = tiles * 4;
  const seed = (options.seed ?? 31337) >>> 0;

  const total = w * h;
  const height = new Float32Array(total);
  const warpMask = new Float32Array(total);

  for (let y = 0; y < h; y += 1) {
    const v = y / h;
    const cy = v * yarns;
    const iy = Math.floor(cy);
    const fy = cy - iy;

    for (let x = 0; x < w; x += 1) {
      const u = x / w;
      const cx = u * yarns;
      const ix = Math.floor(cx);
      const fx = cx - ix;

      const isWarp = ((ix + iy) & 3) < 2;
      // Crown profile along and across the carbon tow bundle
      const along = isWarp ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
      const across = isWarp ? Math.sin(fy * Math.PI) : Math.sin(fx * Math.PI);
      const towCrown = Math.pow(Math.max(0, along), 0.55) * (0.55 + 0.45 * Math.pow(Math.max(0, across), 0.45));
      const fiberStrands = Math.sin((isWarp ? fy : fx) * Math.PI * 6) * 0.035;
      const micro = (samplePeriodicValueNoise(u, v, yarns * 2, yarns * 2, seed) - 0.5) * 0.04;

      const idx = y * w + x;
      height[idx] = clamp01(0.22 + towCrown * 0.72 + fiberStrands + micro);
      warpMask[idx] = isWarp ? 1.0 : 0.0;
    }
  }

  return { height, warpMask };
}

/**
 * Node Primitive 5: Composable scalar mask blender operating element-wise in [0, 1].
 */
export function blendMasks(
  a: Float32Array,
  b: Float32Array,
  mode: MaskBlendMode,
  factor = 0.5,
): Float32Array<ArrayBuffer> {
  const len = Math.min(a.length, b.length);
  const out = new Float32Array(len);
  const f = clamp01(factor);

  for (let i = 0; i < len; i += 1) {
    const va = clamp01(a[i]);
    const vb = clamp01(b[i]);
    let blended: number;

    switch (mode) {
      case 'mix':
        blended = lerp(va, vb, f);
        break;
      case 'add':
        blended = va + vb * f;
        break;
      case 'multiply':
        blended = lerp(va, va * vb, f);
        break;
      case 'screen':
        blended = lerp(va, 1.0 - (1.0 - va) * (1.0 - vb), f);
        break;
      case 'max':
        blended = lerp(va, Math.max(va, vb), f);
        break;
      case 'min':
        blended = lerp(va, Math.min(va, vb), f);
        break;
      case 'subtract':
        blended = va - vb * f;
        break;
      case 'overlay': {
        const ov = va < 0.5 ? 2 * va * vb : 1 - 2 * (1 - va) * (1 - vb);
        blended = lerp(va, ov, f);
        break;
      }
    }

    out[i] = clamp01(blended);
  }

  return out;
}

/**
 * Node Primitive 6: Toroidal 3×3 Sobel heightfield-to-tangent-space Normal map baker.
 * Emits RGBA `Uint8Array` (`width * height * 4`) encoding strictly unit-length outward
 * tangent-space normals (`nz > 0`, R/G/B in [0..255], A = 255).
 */
export function heightToNormalMap(
  heightMap: Float32Array,
  width: number,
  height: number,
  strength = 2.4,
): Uint8Array<ArrayBuffer> {
  const { w, h } = resolveDims(width, height);
  const safeStrength = Math.max(0.01, Math.min(32, Number.isFinite(strength) ? strength : 2.4));
  const out = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number): number => {
    const wx = wrapInt(x, w);
    const wy = wrapInt(y, h);
    const idx = wy * w + wx;
    const val = idx < heightMap.length ? heightMap[idx] : 0.5;
    return Number.isFinite(val) ? val : 0.5;
  };

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * safeStrength;
      let ny = -dY * safeStrength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p4 = (y * w + x) * 4;
      out[p4] = clampByte((nx * 0.5 + 0.5) * 255);
      out[p4 + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      out[p4 + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      out[p4 + 3] = 255;
    }
  }

  return out;
}

/**
 * Computes subtle toroidal cavity ambient occlusion from a heightfield to enrich
 * albedo contrast and crease roughness without DOM dependencies.
 */
function computeToroidalCavityAo(heightMap: Float32Array, w: number, h: number): Float32Array<ArrayBuffer> {
  const ao = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const ym = wrapInt(y - 1, h);
    const yp = wrapInt(y + 1, h);
    for (let x = 0; x < w; x += 1) {
      const xm = wrapInt(x - 1, w);
      const xp = wrapInt(x + 1, w);
      const idx = y * w + x;
      const c = heightMap[idx];
      const avg =
        (heightMap[ym * w + xm] +
          heightMap[ym * w + x] +
          heightMap[ym * w + xp] +
          heightMap[y * w + xm] +
          heightMap[y * w + xp] +
          heightMap[yp * w + xm] +
          heightMap[yp * w + x] +
          heightMap[yp * w + xp]) *
        0.125;
      const cavity = Math.max(-0.4, Math.min(0.4, c - avg));
      ao[idx] = clamp01(0.88 + cavity * 2.1 + (c - 0.5) * 0.18);
    }
  }
  return ao;
}

/**
 * Compiles one of the 4 bespoke Meraki Genesis Forge ∞ procedural PBR presets
 * into matched, toroidally tileable RGBA `Uint8Array` maps (`albedo`, `normal`,
 * `roughness`, `metallic`, `emissive`).
 */
export function bakeProceduralPbrPreset(
  preset: ProceduralPbrPresetId,
  options?: BakePbrPresetOptions,
): BakedPbrChannels {
  const meta = PROCEDURAL_PBR_PRESETS[preset];
  const { w, h } = resolveDims(options?.width ?? options?.size ?? 128, options?.height ?? options?.size);
  const seed = (options?.seed ?? meta.defaultSeed) >>> 0;
  const wear = clamp01(options?.wear ?? 0.25);
  const normalStrength = options?.normalStrength ?? meta.defaultNormalStrength;

  const total = w * h;
  const albedo = new Uint8Array(total * 4);
  const roughness = new Uint8Array(total * 4);
  const metallic = new Uint8Array(total * 4);
  const emissive = new Uint8Array(total * 4);
  let heightMap: Float32Array<ArrayBuffer>;

  if (preset === 'obsidian_kintsugi_gold') {
    const [obsR, obsG, obsB] = hexToRgbBytes('#0b0d19');
    const [goldR, goldG, goldB] = hexToRgbBytes('#d4af37');

    const surfaceGrain = fbmNoise({ width: w, height: h, period: 6, octaves: 4, seed: seed ^ 0x11 });
    const finePitting = fbmNoise({ width: w, height: h, period: 16, octaves: 3, seed: seed ^ 0x22 });
    const cracksPrimary = voronoiCracks({
      width: w,
      height: h,
      cells: 5,
      jitter: 0.88,
      crackWidth: 0.036 + wear * 0.022,
      crackSoftness: 0.028,
      warpAmount: 0.065,
      warpPeriod: 3,
      seed: seed ^ 0x33,
    });
    const cracksFine = voronoiCracks({
      width: w,
      height: h,
      cells: 11,
      jitter: 0.82,
      crackWidth: 0.02 + wear * 0.014,
      crackSoftness: 0.02,
      warpAmount: 0.04,
      warpPeriod: 5,
      seed: seed ^ 0x44,
    });

    const combinedVein = blendMasks(cracksPrimary.crackMask, cracksFine.crackMask, 'max', 0.45);
    const baseHeight = blendMasks(surfaceGrain, finePitting, 'mix', 0.35);
    heightMap = blendMasks(baseHeight, combinedVein, 'add', 0.42);
    const ao = computeToroidalCavityAo(heightMap, w, h);

    for (let i = 0; i < total; i += 1) {
      const p4 = i * 4;
      const vein = combinedVein[i];
      const grain = surfaceGrain[i];
      const cellTint = 0.88 + cracksPrimary.cellId[i] * 0.24;
      const shade = (0.82 + ao[i] * 0.26) * cellTint;

      const ar = lerp(obsR * shade + grain * 6, goldR * (0.9 + grain * 0.16), vein);
      const ag = lerp(obsG * shade + grain * 7, goldG * (0.9 + grain * 0.16), vein);
      const ab = lerp(obsB * shade + grain * 10, goldB * (0.88 + grain * 0.18), vein);

      albedo[p4] = clampByte(ar);
      albedo[p4 + 1] = clampByte(ag);
      albedo[p4 + 2] = clampByte(ab);
      albedo[p4 + 3] = 255;

      // Obsidian is satin-matte dielectric; Kintsugi gold lacquer is smooth metallic
      const rVal = clamp01(lerp(0.56 + (1 - grain) * 0.18 + (1 - ao[i]) * 0.14, 0.15 + finePitting[i] * 0.08, vein));
      const mVal = clamp01(lerp(0.08, 0.95, smoothstep(0.15, 0.72, vein)));
      const rByte = clampByte(rVal * 255);
      const mByte = clampByte(mVal * 255);

      roughness[p4] = rByte;
      roughness[p4 + 1] = rByte;
      roughness[p4 + 2] = rByte;
      roughness[p4 + 3] = 255;

      metallic[p4] = mByte;
      metallic[p4 + 1] = mByte;
      metallic[p4 + 2] = mByte;
      metallic[p4 + 3] = 255;

      // Warm #d4af37 emissive vein mask concentrated along fracture centerline
      const glow = smoothstep(0.22, 0.92, vein);
      emissive[p4] = clampByte(goldR * glow);
      emissive[p4 + 1] = clampByte(goldG * glow);
      emissive[p4 + 2] = clampByte(goldB * glow);
      emissive[p4 + 3] = 255;
    }
  } else if (preset === 'brushed_titanium_cnc') {
    const [tiBaseR, tiBaseG, tiBaseB] = hexToRgbBytes('#98a3b0');
    const [tiHiR, tiHiG, tiHiB] = hexToRgbBytes('#cfd7e0');

    const brush = brushedAnisotropic({
      width: w,
      height: h,
      direction: 'horizontal',
      streakDensity: Math.max(24, Math.min(96, Math.round(h * 0.5))),
      streakLengthFreq: 4,
      grainAmount: 0.14,
      seed: seed ^ 0x101,
    });
    const toolpath = fbmNoise({ width: w, height: h, period: 8, octaves: 3, seed: seed ^ 0x202 });
    const wearNoise = fbmNoise({ width: w, height: h, period: 4, octaves: 4, ridge: true, seed: seed ^ 0x303 });

    heightMap = blendMasks(brush, toolpath, 'mix', 0.22);
    const ao = computeToroidalCavityAo(heightMap, w, h);

    for (let i = 0; i < total; i += 1) {
      const p4 = i * 4;
      const b = brush[i];
      const scuff = smoothstep(0.68, 0.94, wearNoise[i]) * wear;
      const blend = clamp01(b * 0.65 + scuff * 0.35);
      const shade = 0.86 + ao[i] * 0.18;

      albedo[p4] = clampByte(lerp(tiBaseR, tiHiR, blend) * shade);
      albedo[p4 + 1] = clampByte(lerp(tiBaseG, tiHiG, blend) * shade);
      albedo[p4 + 2] = clampByte(lerp(tiBaseB, tiHiB, blend) * shade);
      albedo[p4 + 3] = 255;

      const rVal = clamp01(0.21 + (1 - b) * 0.16 + scuff * 0.14);
      const mVal = clamp01(0.94 - scuff * 0.1);
      const rByte = clampByte(rVal * 255);
      const mByte = clampByte(mVal * 255);

      roughness[p4] = rByte;
      roughness[p4 + 1] = rByte;
      roughness[p4 + 2] = rByte;
      roughness[p4 + 3] = 255;

      metallic[p4] = mByte;
      metallic[p4 + 1] = mByte;
      metallic[p4 + 2] = mByte;
      metallic[p4 + 3] = 255;

      emissive[p4] = 0;
      emissive[p4 + 1] = 0;
      emissive[p4 + 2] = 0;
      emissive[p4 + 3] = 255;
    }
  } else if (preset === 'carbon_weave_robotics') {
    const [warpR, warpG, warpB] = hexToRgbBytes('#141824');
    const [weftR, weftG, weftB] = hexToRgbBytes('#283145');

    const weave = twillWeave({ width: w, height: h, tiles: 6, seed: seed ^ 0x501 });
    const hex = hexGrid({ width: w, height: h, cols: 6, rows: 6, borderWidth: 0.08, seed: seed ^ 0x502 });
    const resinMicro = fbmNoise({ width: w, height: h, period: 10, octaves: 3, seed: seed ^ 0x503 });

    heightMap = blendMasks(weave.height, hex.cellHeight, 'multiply', 0.18);
    const ao = computeToroidalCavityAo(heightMap, w, h);

    for (let i = 0; i < total; i += 1) {
      const p4 = i * 4;
      const isWarp = weave.warpMask[i];
      const crown = weave.height[i];
      const hexRim = hex.edgeMask[i] * 0.15;
      const shade = (0.72 + crown * 0.42) * (0.85 + ao[i] * 0.2);

      const ar = lerp(weftR, warpR, isWarp) * shade + hexRim * 18;
      const ag = lerp(weftG, warpG, isWarp) * shade + hexRim * 22;
      const ab = lerp(weftB, warpB, isWarp) * shade + hexRim * 30;

      albedo[p4] = clampByte(ar);
      albedo[p4 + 1] = clampByte(ag);
      albedo[p4 + 2] = clampByte(ab);
      albedo[p4 + 3] = 255;

      const rVal = clamp01(0.24 + (1 - crown) * 0.2 + resinMicro[i] * 0.08 + wear * 0.1);
      const mVal = clamp01(0.14 + crown * 0.16 + isWarp * 0.05);
      const rByte = clampByte(rVal * 255);
      const mByte = clampByte(mVal * 255);

      roughness[p4] = rByte;
      roughness[p4 + 1] = rByte;
      roughness[p4 + 2] = rByte;
      roughness[p4 + 3] = 255;

      metallic[p4] = mByte;
      metallic[p4 + 1] = mByte;
      metallic[p4 + 2] = mByte;
      metallic[p4 + 3] = 255;

      emissive[p4] = 0;
      emissive[p4 + 1] = 0;
      emissive[p4 + 2] = 0;
      emissive[p4 + 3] = 255;
    }
  } else {
    // 'anodized_cyan_alloy' (#0095ff bespoke aerospace anodized aluminum + hex knurling)
    const [cyanR, cyanG, cyanB] = hexToRgbBytes('#0095ff');
    const [grooveR, grooveG, grooveB] = hexToRgbBytes('#0b1f36');
    const [hiR, hiG, hiB] = hexToRgbBytes('#66ccff');

    const hex = hexGrid({ width: w, height: h, cols: 8, rows: 8, borderWidth: 0.12, seed: seed ^ 0x701 });
    const brush = brushedAnisotropic({
      width: w,
      height: h,
      direction: 'vertical',
      streakDensity: Math.max(20, Math.min(80, Math.round(w * 0.45))),
      streakLengthFreq: 4,
      grainAmount: 0.24,
      seed: seed ^ 0x702,
    });
    const beadBlast = fbmNoise({ width: w, height: h, period: 12, octaves: 3, seed: seed ^ 0x703 });

    const microRelief = blendMasks(brush, beadBlast, 'mix', 0.4);
    heightMap = blendMasks(hex.cellHeight, microRelief, 'mix', 0.28);
    const ao = computeToroidalCavityAo(heightMap, w, h);

    for (let i = 0; i < total; i += 1) {
      const p4 = i * 4;
      const groove = hex.edgeMask[i];
      const cellTone = 0.88 + hex.cellId[i] * 0.2;
      const chamferHi = smoothstep(0.18, 0.52, groove) * (1 - smoothstep(0.52, 0.85, groove));
      const shade = (0.82 + ao[i] * 0.22) * cellTone;

      let ar = lerp(cyanR * shade, grooveR, groove * 0.88);
      let ag = lerp(cyanG * shade, grooveG, groove * 0.88);
      let ab = lerp(cyanB * shade, grooveB, groove * 0.88);
      ar = lerp(ar, hiR, chamferHi * 0.35);
      ag = lerp(ag, hiG, chamferHi * 0.35);
      ab = lerp(ab, hiB, chamferHi * 0.35);

      albedo[p4] = clampByte(ar);
      albedo[p4 + 1] = clampByte(ag);
      albedo[p4 + 2] = clampByte(ab);
      albedo[p4 + 3] = 255;

      const rVal = clamp01(lerp(0.28 + microRelief[i] * 0.14 + wear * 0.08, 0.62, groove));
      const mVal = clamp01(lerp(0.86, 0.28, groove));
      const rByte = clampByte(rVal * 255);
      const mByte = clampByte(mVal * 255);

      roughness[p4] = rByte;
      roughness[p4 + 1] = rByte;
      roughness[p4 + 2] = rByte;
      roughness[p4 + 3] = 255;

      metallic[p4] = mByte;
      metallic[p4 + 1] = mByte;
      metallic[p4 + 2] = mByte;
      metallic[p4 + 3] = 255;

      // Subtle #0095ff emissive telemetry glow strictly inside deepest hex seams
      const traceGlow = smoothstep(0.62, 0.96, groove) * 0.45;
      emissive[p4] = clampByte(cyanR * traceGlow);
      emissive[p4 + 1] = clampByte(cyanG * traceGlow);
      emissive[p4 + 2] = clampByte(cyanB * traceGlow);
      emissive[p4 + 3] = 255;
    }
  }

  const normal = heightToNormalMap(heightMap, w, h, normalStrength);

  return {
    width: w,
    height: h,
    preset,
    seed,
    albedo,
    normal,
    roughness,
    metallic,
    emissive,
    heightMap,
  };
}

function buildDataTexture(
  data: Uint8Array,
  width: number,
  height: number,
  isColor: boolean,
  maxAnisotropy: number,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(
    data,
    width,
    height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.flipY = false;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Wraps baked RGBA `Uint8Array` PBR channels (or a preset name) into GPU-ready
 * Three.js `DataTexture` maps with idempotent `.dispose()` lifecycle cleanup.
 */
export function createProceduralPbrTextureBundle(
  presetOrChannels: ProceduralPbrPresetId | BakedPbrChannels,
  options?: BakePbrPresetOptions & { maxAnisotropy?: number },
): ProceduralPbrTextureBundle {
  const channels =
    typeof presetOrChannels === 'string'
      ? bakeProceduralPbrPreset(presetOrChannels, options)
      : presetOrChannels;
  const aniso = Math.max(1, options?.maxAnisotropy ?? 4);

  const albedoMap = buildDataTexture(channels.albedo, channels.width, channels.height, true, aniso);
  const normalMap = buildDataTexture(channels.normal, channels.width, channels.height, false, aniso);
  const roughnessMap = buildDataTexture(channels.roughness, channels.width, channels.height, false, aniso);
  const metallicMap = buildDataTexture(channels.metallic, channels.width, channels.height, false, aniso);
  const emissiveMap = buildDataTexture(channels.emissive, channels.width, channels.height, true, aniso);

  let disposed = false;

  return {
    preset: channels.preset,
    width: channels.width,
    height: channels.height,
    channels,
    albedoMap,
    normalMap,
    roughnessMap,
    metallicMap,
    emissiveMap,
    get isDisposed(): boolean {
      return disposed;
    },
    createStandardMaterial(overrides?: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
      const hasEmissive =
        channels.preset === 'obsidian_kintsugi_gold' || channels.preset === 'anodized_cyan_alloy';
      return new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: albedoMap,
        normalMap,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughnessMap,
        roughness: 1.0,
        metalnessMap: metallicMap,
        metalness: 1.0,
        emissive: new THREE.Color(hasEmissive ? '#ffffff' : '#000000'),
        emissiveMap,
        emissiveIntensity: hasEmissive ? 0.65 : 0.0,
        ...overrides,
      });
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      metallicMap.dispose();
      emissiveMap.dispose();
    },
  };
}
