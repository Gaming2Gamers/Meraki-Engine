import * as THREE from 'three';
import { hash01 } from '../../utils/hash';
import type { WeaponPbrTextureSet } from './weaponTextures';

export type WeaponSkinId =
  | 'factory_default'
  | 'multicam_arid'
  | 'woodland_m81'
  | 'arctic_digital'
  | 'tiger_stripe'
  | 'carbon_kevlar'
  | 'case_hardened'
  | 'gold_filigree'
  | 'kintsugi_jade';

export interface WeaponSkinSpec {
  id: WeaponSkinId;
  label: string;
  shortLabel: string;
  swatchHex: string;
  accentHex: string;
  coatingNote: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  bumpScale: number;
  /** True when the skin uses metallic bare substrate (wear darkens/scuffs instead of exposing bright steel) */
  isBareMetal: boolean;
}

export const WEAPON_SKIN_SPECS: WeaponSkinSpec[] = [
  {
    id: 'factory_default',
    label: 'Factory Issue',
    shortLabel: 'Factory',
    swatchHex: '#7d6e58',
    accentHex: '#4b5563',
    coatingNote: 'OEM anodized receiver & satin glass-filled polymer grain.',
    roughness: 0.56,
    metalness: 0.45,
    clearcoat: 0.1,
    clearcoatRoughness: 0.25,
    bumpScale: 0.0032,
    isBareMetal: false,
  },
  {
    id: 'multicam_arid',
    label: 'Multicam Arid',
    shortLabel: 'Multicam',
    swatchHex: '#b99f72',
    accentHex: '#6c5a3f',
    coatingNote: 'Cerakote H-Series polymer-ceramic · NIR low-reflectance desert breakup.',
    roughness: 0.78,
    metalness: 0.06,
    clearcoat: 0.02,
    clearcoatRoughness: 0.5,
    bumpScale: 0.0035,
    isBareMetal: false,
  },
  {
    id: 'woodland_m81',
    label: 'M81 Woodland',
    shortLabel: 'Woodland',
    swatchHex: '#4e5d3a',
    accentHex: '#2f2920',
    coatingNote: 'MIL-DTL-53039 CARC urethane · matte forest-canopy disruptive camo.',
    roughness: 0.82,
    metalness: 0.04,
    clearcoat: 0.0,
    clearcoatRoughness: 0.6,
    bumpScale: 0.0034,
    isBareMetal: false,
  },
  {
    id: 'arctic_digital',
    label: 'Arctic Digital',
    shortLabel: 'Arctic',
    swatchHex: '#cfd8e3',
    accentHex: '#475569',
    coatingNote: 'Hydro-dipped digital micro-pattern · snow/urban glare diffusion.',
    roughness: 0.72,
    metalness: 0.08,
    clearcoat: 0.05,
    clearcoatRoughness: 0.4,
    bumpScale: 0.0028,
    isBareMetal: false,
  },
  {
    id: 'tiger_stripe',
    label: 'Tiger Stripe',
    shortLabel: 'Tiger',
    swatchHex: '#5a5038',
    accentHex: '#1c1d18',
    coatingNote: 'Airbrushed Duracoat enamel · high-contrast horizontal shadow bands.',
    roughness: 0.74,
    metalness: 0.07,
    clearcoat: 0.04,
    clearcoatRoughness: 0.45,
    bumpScale: 0.0032,
    isBareMetal: false,
  },
  {
    id: 'carbon_kevlar',
    label: 'Forged Carbon',
    shortLabel: 'Carbon',
    swatchHex: '#262932',
    accentHex: '#4a5568',
    coatingNote: '2×2 twill prepreg CFRP weave sealed under satin epoxy clearcoat.',
    roughness: 0.34,
    metalness: 0.22,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    bumpScale: 0.0044,
    isBareMetal: false,
  },
  {
    id: 'case_hardened',
    label: 'Case-Hardened',
    shortLabel: 'Case-Hard',
    swatchHex: '#3f76b8',
    accentHex: '#d49448',
    coatingNote: 'Pack-carburized quench steel · thermal interference blue/amber oxide.',
    roughness: 0.24,
    metalness: 0.94,
    clearcoat: 0.55,
    clearcoatRoughness: 0.12,
    bumpScale: 0.0026,
    isBareMetal: true,
  },
  {
    id: 'gold_filigree',
    label: '24K Gilded Gold',
    shortLabel: 'Gilded',
    swatchHex: '#e3b341',
    accentHex: '#92641a',
    coatingNote: 'PVD titanium-nitride gold plating with laser-etched scroll chevrons.',
    roughness: 0.22,
    metalness: 0.96,
    clearcoat: 0.48,
    clearcoatRoughness: 0.1,
    bumpScale: 0.0038,
    isBareMetal: true,
  },
  {
    id: 'kintsugi_jade',
    label: 'Imperial Jade',
    shortLabel: 'Jade',
    swatchHex: '#155e55',
    accentHex: '#f5c75d',
    coatingNote: 'Urushi mineral-jade lacquer repaired with dusted 23K gold kintsugi veins.',
    roughness: 0.26,
    metalness: 0.24,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    bumpScale: 0.0034,
    isBareMetal: false,
  },
];

export function getWeaponSkinSpec(idOrIndex: WeaponSkinId | number | undefined): WeaponSkinSpec {
  if (typeof idOrIndex === 'number') {
    const idx = ((Math.round(idOrIndex) % WEAPON_SKIN_SPECS.length) + WEAPON_SKIN_SPECS.length) % WEAPON_SKIN_SPECS.length;
    return WEAPON_SKIN_SPECS[idx]!;
  }
  return WEAPON_SKIN_SPECS.find((s) => s.id === idOrIndex) ?? WEAPON_SKIN_SPECS[0]!;
}

export interface WearConditionInfo {
  code: 'FN' | 'MW' | 'FT' | 'WW' | 'BS';
  label: string;
}

export function getWearConditionInfo(wear01: number): WearConditionInfo {
  const w = Math.max(0, Math.min(1, wear01));
  if (w < 0.07) return { code: 'FN', label: 'Factory New' };
  if (w < 0.15) return { code: 'MW', label: 'Minimal Wear' };
  if (w < 0.38) return { code: 'FT', label: 'Field-Tested' };
  if (w < 0.55) return { code: 'WW', label: 'Well-Worn' };
  return { code: 'BS', label: 'Battle-Scarred' };
}

function makeSkinDataFallback(hex: string, size = 8, linear = false, seed = 1): THREE.DataTexture {
  const c = new THREE.Color(hex);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const jitter = (hash01(i, seed) - 0.5) * 20;
    data[i * 4] = THREE.MathUtils.clamp(Math.round(c.r * 255 + jitter), 0, 255);
    data[i * 4 + 1] = THREE.MathUtils.clamp(Math.round(c.g * 255 + jitter), 0, 255);
    data[i * 4 + 2] = THREE.MathUtils.clamp(Math.round(c.b * 255 + jitter), 0, 255);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function paintOrganicBlotch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  fill: string,
  seed: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = fill;
  ctx.beginPath();
  const lobes = 10;
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const radScale = 0.72 + hash01(i * 11, seed) * 0.56;
    const x = Math.cos(a) * rx * radScale;
    const y = Math.sin(a) * ry * radScale;
    if (i === 0) ctx.moveTo(x, y);
    else {
      const prevA = ((i - 0.5) / lobes) * Math.PI * 2;
      const midR = 0.76 + hash01(i * 19, seed) * 0.5;
      ctx.quadraticCurveTo(Math.cos(prevA) * rx * midR, Math.sin(prevA) * ry * midR, x, y);
    }
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Generates deterministic paired PBR CanvasTextures (`map` sRGB, `bumpMap` + `roughnessMap` Linear)
 * for any weapon skin + wear float + pattern seed. Safe in headless Node tests.
 */
export function createWeaponSkinTextureSet(
  skinId: WeaponSkinId,
  wear01: number,
  patternSeed: number,
  fallbackBaseHex = '#7d6e58',
): WeaponPbrTextureSet {
  const spec = getWeaponSkinSpec(skinId);
  const clampedWear = Math.max(0, Math.min(1, wear01));
  const seed = Math.round(patternSeed) || 1;

  if (typeof document === 'undefined') {
    const map = makeSkinDataFallback(skinId === 'factory_default' ? fallbackBaseHex : spec.swatchHex, 8, false, seed);
    const bumpMap = makeSkinDataFallback('#808080', 8, true, seed + 7);
    const rv = Math.round(THREE.MathUtils.clamp(spec.roughness + clampedWear * 0.14, 0.1, 0.96) * 255);
    const rHex = `#${rv.toString(16).padStart(2, '0').repeat(3)}`;
    const roughnessMap = makeSkinDataFallback(rHex, 8, true, seed + 13);
    return { map, bumpMap, roughnessMap };
  }

  const size = 512;
  const cAlbedo = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cAlbedo.width = cBump.width = cRough.width = size;
  cAlbedo.height = cBump.height = cRough.height = size;

  const ctxA = cAlbedo.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;

  const baseR = Math.round(spec.roughness * 255);
  ctxB.fillStyle = 'rgb(128,128,128)';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
  ctxR.fillRect(0, 0, size, size);

  if (skinId === 'multicam_arid') {
    const bgGrad = ctxA.createLinearGradient(0, 0, size, size);
    bgGrad.addColorStop(0, '#cbb78e');
    bgGrad.addColorStop(0.5, '#bda67c');
    bgGrad.addColorStop(1, '#ccb992');
    ctxA.fillStyle = bgGrad;
    ctxA.fillRect(0, 0, size, size);
    const layers: Array<{ color: string; count: number; minR: number; maxR: number; rough: number; shadow?: boolean }> = [
      { color: '#a89165', count: 24, minR: 36, maxR: 94, rough: 204 },
      { color: '#7e6c47', count: 20, minR: 24, maxR: 70, rough: 214, shadow: true },
      { color: '#5b4a32', count: 18, minR: 16, maxR: 52, rough: 222, shadow: true },
      { color: '#dfd1b2', count: 16, minR: 12, maxR: 36, rough: 194 },
      { color: '#382d1f', count: 12, minR: 10, maxR: 30, rough: 230 },
    ];
    layers.forEach((l, li) => {
      for (let i = 0; i < l.count; i++) {
        const s = seed + li * 131 + i * 17;
        const cx = hash01(i * 3, s) * size;
        const cy = hash01(i * 5 + 1, s) * size;
        const rx = l.minR + hash01(i * 7, s) * (l.maxR - l.minR);
        const ry = rx * (0.45 + hash01(i * 9, s) * 0.55);
        const rot = hash01(i * 13, s) * Math.PI;
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            if (cx + ox > -120 && cx + ox < size + 120 && cy + oy > -120 && cy + oy < size + 120) {
              if (l.shadow) {
                paintOrganicBlotch(ctxA, cx + ox + 2.5, cy + oy + 2.5, rx * 1.04, ry * 1.04, rot, 'rgba(38,30,20,0.22)', s);
              }
              paintOrganicBlotch(ctxA, cx + ox, cy + oy, rx, ry, rot, l.color, s);
              paintOrganicBlotch(ctxR, cx + ox, cy + oy, rx, ry, rot, `rgb(${l.rough},${l.rough},${l.rough})`, s);
            }
          }
        }
      }
    });
  } else if (skinId === 'woodland_m81') {
    ctxA.fillStyle = '#506039';
    ctxA.fillRect(0, 0, size, size);
    const bands: Array<{ color: string; count: number; minR: number; maxR: number; rough: number }> = [
      { color: '#94815a', count: 16, minR: 36, maxR: 96, rough: 206 },
      { color: '#5c402b', count: 20, minR: 32, maxR: 86, rough: 215 },
      { color: '#1d1e1a', count: 24, minR: 22, maxR: 64, rough: 226 },
    ];
    bands.forEach((b, bi) => {
      for (let i = 0; i < b.count; i++) {
        const s = seed + bi * 197 + i * 23;
        const cx = hash01(i * 5, s) * size;
        const cy = hash01(i * 7 + 3, s) * size;
        const rx = b.minR + hash01(i * 11, s) * (b.maxR - b.minR);
        const ry = rx * (0.38 + hash01(i * 13, s) * 0.46);
        const rot = (hash01(i * 17, s) - 0.5) * 1.4;
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            if (cx + ox > -128 && cx + ox < size + 128 && cy + oy > -128 && cy + oy < size + 128) {
              paintOrganicBlotch(ctxA, cx + ox, cy + oy, rx, ry, rot, b.color, s);
              paintOrganicBlotch(ctxR, cx + ox, cy + oy, rx, ry, rot, `rgb(${b.rough},${b.rough},${b.rough})`, s);
            }
          }
        }
      }
    });
  } else if (skinId === 'arctic_digital') {
    ctxA.fillStyle = '#e1e8f2';
    ctxA.fillRect(0, 0, size, size);
    const cell = 8;
    const cols = size / cell;
    const palette = ['#e1e8f2', '#bccad9', '#7d91a9', '#3d4c5f', '#1c2531'];
    for (let gy = 0; gy < cols; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        // Multi-scale blocky hash so pixels cluster into crisp 512px MARPAT digital islands
        const coarse = hash01(Math.floor(gx / 6) * 31 + Math.floor(gy / 6) * 97, seed);
        const med = hash01(Math.floor(gx / 3) * 17 + Math.floor(gy / 3) * 53, seed + 19);
        const fine = hash01(gx * 7 + gy * 41, seed + 43);
        const val = coarse * 0.50 + med * 0.32 + fine * 0.18;
        const pi = val < 0.34 ? 0 : val < 0.55 ? 1 : val < 0.72 ? 2 : val < 0.87 ? 3 : 4;
        ctxA.fillStyle = palette[pi]!;
        ctxA.fillRect(gx * cell, gy * cell, cell, cell);
        const bv = 120 + pi * 6;
        ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
        ctxB.fillRect(gx * cell, gy * cell, cell, cell);
        const rv = 172 + pi * 10;
        ctxR.fillStyle = `rgb(${rv},${rv},${rv})`;
        ctxR.fillRect(gx * cell, gy * cell, cell, cell);
      }
    }
  } else if (skinId === 'tiger_stripe') {
    ctxA.fillStyle = '#61573e';
    ctxA.fillRect(0, 0, size, size);
    // Warm olive-tan airbrushed mid-stripes
    for (let i = 0; i < 28; i++) {
      const y = (i / 28) * size + (hash01(i * 3, seed) - 0.5) * 24;
      ctxA.strokeStyle = i % 2 === 0 ? '#807550' : '#39422a';
      ctxA.lineWidth = 10 + hash01(i * 11, seed) * 22;
      ctxA.lineCap = 'round';
      ctxA.beginPath();
      ctxA.moveTo(-16, y);
      for (let x = 0; x <= size + 32; x += 36) {
        const dy = Math.sin(x * 0.02 + i * 1.3 + seed * 0.1) * 18 + (hash01(x + i * 37, seed) - 0.5) * 12;
        ctxA.lineTo(x, y + dy);
      }
      ctxA.stroke();
    }
    // Signature razor-sharp dark charcoal tiger bands with tapered tips
    for (let i = 0; i < 20; i++) {
      const y = (i / 20) * size + hash01(i * 17, seed) * 26;
      const xStart = hash01(i * 23, seed) * size * 0.4 - 40;
      const xEnd = xStart + 220 + hash01(i * 29, seed) * 280;
      ctxA.strokeStyle = '#151612';
      ctxA.lineWidth = 8 + hash01(i * 13, seed) * 14;
      ctxA.lineCap = 'round';
      ctxA.beginPath();
      ctxA.moveTo(xStart, y);
      for (let x = xStart; x <= xEnd; x += 32) {
        const dy = (hash01(Math.round(x) + i * 51, seed) - 0.5) * 22;
        ctxA.lineTo(x, y + dy);
      }
      ctxA.stroke();
    }
  } else if (skinId === 'carbon_kevlar') {
    ctxA.fillStyle = '#12151b';
    ctxA.fillRect(0, 0, size, size);
    const tile = 16;
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const phase = ((x / tile + y / tile) % 4 + 4) % 4;
        const isWarp = phase < 2;
        const g = isWarp
          ? ctxA.createLinearGradient(x, y, x + tile, y)
          : ctxA.createLinearGradient(x, y, x, y + tile);
        g.addColorStop(0, '#0f1218');
        g.addColorStop(0.22, isWarp ? '#2d3442' : '#212732');
        g.addColorStop(0.5, isWarp ? '#545f73' : '#384150');
        g.addColorStop(0.78, isWarp ? '#2d3442' : '#212732');
        g.addColorStop(1, '#0f1218');
        ctxA.fillStyle = g;
        ctxA.fillRect(x, y, tile, tile);

        // Micro carbon-tow filament striations inside each 2x2 twill cell
        ctxA.fillStyle = 'rgba(255,255,255,0.055)';
        for (let f = 2; f < tile; f += 4) {
          if (isWarp) ctxA.fillRect(x, y + f, tile, 1);
          else ctxA.fillRect(x + f, y, 1, tile);
        }

        ctxB.fillStyle = isWarp ? 'rgb(172,172,172)' : 'rgb(96,96,96)';
        ctxB.fillRect(x + 1, y + 1, tile - 2, tile - 2);
        ctxR.fillStyle = isWarp ? 'rgb(56,56,56)' : 'rgb(112,112,112)';
        ctxR.fillRect(x, y, tile, tile);
      }
    }
  } else if (skinId === 'case_hardened') {
    // Pack-carburized quenched titanium-steel base + physical thin-film interference oxide heat zones
    const steelGrad = ctxA.createLinearGradient(0, 0, size, size);
    steelGrad.addColorStop(0, '#b4becb');
    steelGrad.addColorStop(0.5, '#99a3b3');
    steelGrad.addColorStop(1, '#b0bac8');
    ctxA.fillStyle = steelGrad;
    ctxA.fillRect(0, 0, size, size);

    // Subtle oil-quench warm amber/charcoal mottling across the steel substrate
    for (let m = 0; m < 28; m++) {
      const ms = seed + m * 73;
      const mx = hash01(m * 3, ms) * size;
      const my = hash01(m * 5, ms) * size;
      const mrx = 42 + hash01(m * 7, ms) * 86;
      const mry = mrx * (0.5 + hash01(m * 11, ms) * 0.55);
      const col = m % 2 === 0 ? 'rgba(212, 152, 58, 0.34)' : 'rgba(74, 82, 96, 0.28)';
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (mx + ox > -150 && mx + ox < size + 150 && my + oy > -150 && my + oy < size + 150) {
            paintOrganicBlotch(ctxA, mx + ox, my + oy, mrx, mry, hash01(m * 13, ms) * Math.PI, col, ms);
          }
        }
      }
    }

    // Feathered thermal-oxide interference islands (Straw Gold -> Violet-Purple -> Royal Blue -> Cyan Blue-Gem core)
    for (let i = 0; i < 32; i++) {
      const s = seed + 311 + i * 37;
      const cx = hash01(i * 3, s) * size;
      const cy = hash01(i * 7 + 2, s) * size;
      const rOuter = 44 + hash01(i * 11, s) * 98;
      const stretchX = 0.72 + hash01(i * 13, s) * 0.65;
      const stretchY = 0.62 + hash01(i * 17, s) * 0.62;
      const rot = hash01(i * 19, s) * Math.PI;
      const isBlueGemCore = hash01(i * 23, s) > 0.28;

      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = cx + ox;
          const py = cy + oy;
          if (px < -160 || px > size + 160 || py < -160 || py > size + 160) continue;

          ctxA.save();
          ctxA.translate(px, py);
          ctxA.rotate(rot);
          ctxA.scale(stretchX, stretchY);
          const rg = ctxA.createRadialGradient(0, 0, rOuter * 0.06, 0, 0, rOuter);
          if (isBlueGemCore) {
            rg.addColorStop(0, 'rgba(64, 202, 255, 0.88)');
            rg.addColorStop(0.32, 'rgba(25, 102, 232, 0.84)');
            rg.addColorStop(0.60, 'rgba(132, 46, 162, 0.68)');
            rg.addColorStop(0.84, 'rgba(217, 152, 46, 0.52)');
            rg.addColorStop(1, 'rgba(217, 152, 46, 0.0)');
          } else {
            rg.addColorStop(0, 'rgba(232, 168, 52, 0.82)');
            rg.addColorStop(0.55, 'rgba(164, 88, 42, 0.52)');
            rg.addColorStop(0.82, 'rgba(116, 48, 136, 0.34)');
            rg.addColorStop(1, 'rgba(116, 48, 136, 0.0)');
          }
          ctxA.fillStyle = rg;
          ctxA.beginPath();
          ctxA.arc(0, 0, rOuter, 0, Math.PI * 2);
          ctxA.fill();
          ctxA.restore();

          if (isBlueGemCore) {
            paintOrganicBlotch(ctxR, px, py, rOuter * 0.58 * stretchX, rOuter * 0.58 * stretchY, rot, 'rgb(44,44,44)', s);
          }
        }
      }
    }

    // Fine CNC machined steel directional brush lines
    for (let i = 0; i < 680; i++) {
      const y = hash01(i * 5, seed) * size;
      ctxA.fillStyle = hash01(i * 11, seed) > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(12,15,22,0.07)';
      ctxA.fillRect(0, y, size, 1);
    }
  } else if (skinId === 'gold_filigree') {
    const grad = ctxA.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#f7d674');
    grad.addColorStop(0.35, '#dca12c');
    grad.addColorStop(0.7, '#f5ce62');
    grad.addColorStop(1, '#cf9422');
    ctxA.fillStyle = grad;
    ctxA.fillRect(0, 0, size, size);
    // Crisp brushed directional 24K gold satin sheen
    for (let i = 0; i < 720; i++) {
      const y = hash01(i * 3, seed) * size;
      ctxA.fillStyle = hash01(i * 7, seed) > 0.5 ? 'rgba(255,250,218,0.12)' : 'rgba(116,72,10,0.10)';
      ctxA.fillRect(0, y, size, 1);
    }
    // Double-line baroque diamond & scroll rosette filigree with raised burnished highlights + recessed dark relief
    const step = 64;
    const drawLattice = (ctx: CanvasRenderingContext2D, stroke: string, lw: number, offset = 0) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      for (let gy = 0; gy <= size + step; gy += step) {
        for (let gx = 0; gx <= size + step; gx += step) {
          const cx = gx + offset;
          const cy = gy + offset;
          // Outer diamond frame
          ctx.beginPath();
          ctx.moveTo(cx, cy - step * 0.44);
          ctx.lineTo(cx + step * 0.44, cy);
          ctx.lineTo(cx, cy + step * 0.44);
          ctx.lineTo(cx - step * 0.44, cy);
          ctx.closePath();
          ctx.stroke();
          // Inner parallel filigree diamond
          ctx.beginPath();
          ctx.moveTo(cx, cy - step * 0.28);
          ctx.lineTo(cx + step * 0.28, cy);
          ctx.lineTo(cx, cy + step * 0.28);
          ctx.lineTo(cx - step * 0.28, cy);
          ctx.closePath();
          ctx.stroke();
          // Central rosette & 4 baroque scroll curls
          ctx.beginPath();
          ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
          ctx.stroke();
          for (let q = 0; q < 4; q++) {
            const a = q * Math.PI * 0.5 + Math.PI * 0.25;
            const sx = cx + Math.cos(a) * step * 0.21;
            const sy = cy + Math.sin(a) * step * 0.21;
            ctx.beginPath();
            ctx.arc(sx, sy, 6.2, a - 0.6, a + Math.PI * 1.15);
            ctx.stroke();
          }
        }
      }
    };
    drawLattice(ctxA, 'rgba(98,60,8,0.65)', 2.4, 0);
    drawLattice(ctxA, 'rgba(255,247,205,0.52)', 1.2, -1.2);
    drawLattice(ctxB, 'rgb(64,64,64)', 3.0, 0);
    drawLattice(ctxB, 'rgb(206,206,206)', 1.5, -1.2);
    drawLattice(ctxR, 'rgb(138,138,138)', 2.8, 0);
    drawLattice(ctxR, 'rgb(34,34,34)', 1.4, -1.2);
  } else if (skinId === 'kintsugi_jade') {
    const jGrad = ctxA.createRadialGradient(size * 0.35, size * 0.35, 32, size * 0.5, size * 0.5, size * 0.82);
    jGrad.addColorStop(0, '#279687');
    jGrad.addColorStop(0.52, '#135c53');
    jGrad.addColorStop(1, '#093430');
    ctxA.fillStyle = jGrad;
    ctxA.fillRect(0, 0, size, size);
    // Soft translucent nephrite mineral clouds
    for (let i = 0; i < 24; i++) {
      const s = seed + i * 31;
      paintOrganicBlotch(
        ctxA,
        hash01(i * 3, s) * size,
        hash01(i * 5, s) * size,
        46 + hash01(i * 7, s) * 90,
        32 + hash01(i * 9, s) * 62,
        hash01(i * 11, s) * Math.PI,
        i % 2 === 0 ? 'rgba(110, 242, 222, 0.15)' : 'rgba(5, 36, 32, 0.26)',
        s,
      );
    }
    // Branching molten 23K gold kintsugi urushi repair veins
    for (let v = 0; v < 15; v++) {
      let x = hash01(v * 13, seed) * size;
      let y = hash01(v * 17, seed) * size;
      const w = v % 3 === 0 ? 5.2 : 2.8;
      const pts: Array<[number, number]> = [[x, y]];
      for (let seg = 0; seg < 8; seg++) {
        x += (hash01(v * 23 + seg * 3, seed) - 0.44) * 96;
        y += (hash01(v * 29 + seg * 5, seed) - 0.44) * 96;
        pts.push([x, y]);
      }
      const strokePath = (ctx: CanvasRenderingContext2D, style: string, lw: number) => {
        ctx.strokeStyle = style;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0]![0], pts[0]![1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k]![0], pts[k]![1]);
        ctx.stroke();
      };
      // Warm golden urushi lacquer border + bright 23K gold core
      strokePath(ctxA, 'rgba(146, 92, 18, 0.55)', w + 3.2);
      strokePath(ctxA, v % 3 === 0 ? '#fef08a' : '#e4ae36', w);
      strokePath(ctxB, 'rgb(226,226,226)', w + 2.0);
      strokePath(ctxR, 'rgb(26,26,26)', w + 2.0);
    }
  } else {
    ctxA.fillStyle = fallbackBaseHex;
    ctxA.fillRect(0, 0, size, size);
  }

  // Apply deterministic real-world wear / condition scratches & chipped bare steel (scaled for 512px)
  if (clampedWear > 0.01) {
    const scratchCount = Math.round(clampedWear * 340);
    for (let s = 0; s < scratchCount; s++) {
      const ws = seed + 4099 + s * 13;
      const x = hash01(s * 3, ws) * size;
      const y = hash01(s * 5 + 1, ws) * size;
      const len = 8 + hash01(s * 7, ws) * (28 + clampedWear * 68);
      const ang = (hash01(s * 11, ws) - 0.5) * 1.1;
      const alpha = 0.26 + clampedWear * 0.56;
      ctxA.strokeStyle = spec.isBareMetal
        ? `rgba(28,32,40,${(alpha * 0.65).toFixed(2)})`
        : `rgba(202,210,220,${alpha.toFixed(2)})`;
      ctxA.lineWidth = 1.1 + hash01(s * 17, ws) * (2.0 + clampedWear * 2.4);
      ctxA.beginPath();
      ctxA.moveTo(x, y);
      ctxA.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctxA.stroke();

      ctxB.strokeStyle = 'rgba(70,70,70,0.78)';
      ctxB.lineWidth = ctxA.lineWidth + 0.9;
      ctxB.beginPath();
      ctxB.moveTo(x, y);
      ctxB.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctxB.stroke();

      ctxR.strokeStyle = spec.isBareMetal ? 'rgba(158,158,158,0.68)' : 'rgba(90,90,90,0.68)';
      ctxR.lineWidth = ctxA.lineWidth + 0.9;
      ctxR.beginPath();
      ctxR.moveTo(x, y);
      ctxR.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctxR.stroke();
    }

    // Chipped paint patches exposing raw dark-grey gunmetal at higher wear (FT / WW / BS)
    const chipCount = Math.round(clampedWear * clampedWear * 68);
    for (let c = 0; c < chipCount; c++) {
      const cs = seed + 8191 + c * 29;
      const cx = hash01(c * 3, cs) * size;
      const cy = hash01(c * 7, cs) * size;
      const rx = 5 + hash01(c * 11, cs) * (16 + clampedWear * 24);
      const ry = rx * (0.4 + hash01(c * 13, cs) * 0.5);
      paintOrganicBlotch(
        ctxA,
        cx,
        cy,
        rx,
        ry,
        hash01(c * 17, cs) * Math.PI,
        spec.isBareMetal ? 'rgba(34,38,46,0.54)' : 'rgba(116,124,136,0.80)',
        cs,
      );
      paintOrganicBlotch(
        ctxR,
        cx,
        cy,
        rx,
        ry,
        hash01(c * 17, cs) * Math.PI,
        spec.isBareMetal ? 'rgb(168,168,168)' : 'rgb(108,108,108)',
        cs,
      );
    }
  }

  const configure = (canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.2, 3.2);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configure(cAlbedo, true),
    bumpMap: configure(cBump, false),
    roughnessMap: configure(cRough, false),
  };
}
