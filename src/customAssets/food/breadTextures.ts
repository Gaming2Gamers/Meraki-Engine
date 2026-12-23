import * as THREE from 'three';
import { hash01 } from '../../utils/hash';
import {
  BAGEL_TOPPING_META,
  BagelToppingId,
  BREAD_STYLE_META,
  BreadSpreadId,
  BreadStyleId,
  computeMaillardToastPalette,
} from './breadMath';

export interface BreadCrumbTextureHandle {
  texture: THREE.CanvasTexture | null;
  redraw: (opts: {
    style: BreadStyleId;
    toast01: number;
    spread: BreadSpreadId;
    butterMelt01: number;
    isBagelCutFace?: boolean;
  }) => void;
}

/**
 * Procedural 256×256 bread crumb & live Maillard toasting CanvasTexture.
 * Uses stateless `hash01(id, seed)` so cellular crumb holes (alveoli), whole-grain flecks,
 * radial toasting gradients, and melted butter/jam/cream-cheese spreads are 100% deterministic.
 */
export function createBreadCrumbTexture(
  seed: number,
  initial: {
    style: BreadStyleId;
    toast01: number;
    spread: BreadSpreadId;
    butterMelt01: number;
    isBagelCutFace?: boolean;
  },
  disposables: Array<{ dispose: () => void }>,
): BreadCrumbTextureHandle {
  if (typeof document === 'undefined') {
    return { texture: null, redraw: () => {} };
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { texture: null, redraw: () => {} };

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  disposables.push(texture);

  const redraw: BreadCrumbTextureHandle['redraw'] = ({
    style,
    toast01,
    spread,
    butterMelt01,
    isBagelCutFace = false,
  }) => {
    const t = Math.max(0, Math.min(1, toast01));
    const palette = computeMaillardToastPalette(style, t);
    const meta = BREAD_STYLE_META[style];

    // 1. Base porous crumb fill
    ctx.fillStyle = palette.crumbHex;
    ctx.fillRect(0, 0, 256, 256);

    // 2. Subtle warm radiant Maillard browning gradient (center browns fastest inside toaster coils)
    if (t > 0.04) {
      const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 152);
      const centerAlpha = Math.min(0.68, t * 0.62);
      const edgeAlpha = Math.min(0.32, t * 0.28);
      grad.addColorStop(0, `rgba(118, 54, 14, ${centerAlpha.toFixed(3)})`);
      grad.addColorStop(0.68, `rgba(148, 78, 26, ${(centerAlpha * 0.55).toFixed(3)})`);
      grad.addColorStop(1, `rgba(74, 38, 16, ${edgeAlpha.toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // Subtle toaster cage vertical scorch stripes when well-toasted
      if (t > 0.35 && !isBagelCutFace) {
        ctx.fillStyle = `rgba(68, 30, 10, ${((t - 0.35) * 0.14).toFixed(3)})`;
        for (const x of [52, 104, 152, 204]) {
          ctx.fillRect(x - 3, 14, 6, 228);
        }
      }
    }

    // 3. Deterministic cellular crumb alveoli (pores)
    const poreCount = isBagelCutFace
      ? 110
      : Math.round(135 + meta.alveoliDensity * 120);
    for (let i = 0; i < poreCount; i++) {
      const px = hash01(i * 11 + 1, seed) * 256;
      const py = hash01(i * 11 + 2, seed) * 256;
      const rBase =
        style === 'country_sourdough' && !isBagelCutFace
          ? 2.2 + hash01(i * 11 + 3, seed) * 7.8
          : 1.2 + hash01(i * 11 + 3, seed) * 3.4;
      const aspect = 0.65 + hash01(i * 11 + 4, seed) * 0.7;
      const rot = hash01(i * 11 + 5, seed) * Math.PI;
      const depthAlpha = 0.14 + hash01(i * 11 + 6, seed) * 0.22;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = `rgba(92, 58, 28, ${depthAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rBase, rBase * aspect, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny highlight lip around larger sourdough air bubbles
      if (rBase > 4.2) {
        ctx.strokeStyle = `rgba(255, 246, 226, ${(0.22 * (1 - t * 0.7)).toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Multigrain seeds & bran flecks
    if (style === 'multigrain_wheat') {
      for (let i = 0; i < 85; i++) {
        const sx = hash01(i * 17 + 901, seed) * 256;
        const sy = hash01(i * 17 + 902, seed) * 256;
        const sr = 1.1 + hash01(i * 17 + 903, seed) * 1.9;
        ctx.fillStyle = i % 3 === 0 ? '#5c3c20' : i % 3 === 1 ? '#8b633c' : '#d6b47e';
        ctx.beginPath();
        ctx.ellipse(sx, sy, sr * 1.35, sr * 0.7, hash01(i * 17 + 904, seed) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. High-heat crispy char speckles
    if (t > 0.72) {
      const speckCount = Math.round((t - 0.72) * 340);
      for (let i = 0; i < speckCount; i++) {
        const cx = hash01(i * 13 + 3001, seed) * 256;
        const cy = hash01(i * 13 + 3002, seed) * 256;
        const cr = 1.4 + hash01(i * 13 + 3003, seed) * 3.8;
        ctx.fillStyle = `rgba(28, 16, 10, ${(0.35 + (t - 0.72) * 1.4).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Spread overlays (Melted golden butter sheen, ruby strawberry jam, or cream cheese schmear)
    if (spread === 'butter') {
      const melt = Math.max(0.15, Math.min(1, butterMelt01));
      const poolR = 38 + melt * 62;
      const bGrad = ctx.createRadialGradient(128, 128, 8, 128, 128, poolR);
      bGrad.addColorStop(0, `rgba(252, 224, 118, ${(0.52 + melt * 0.26).toFixed(3)})`);
      bGrad.addColorStop(0.65, `rgba(244, 198, 72, ${(0.38 + melt * 0.22).toFixed(3)})`);
      bGrad.addColorStop(1, 'rgba(230, 174, 48, 0)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(128, 128, poolR, 0, Math.PI * 2);
      ctx.fill();
    } else if (spread === 'strawberry_jam') {
      const jGrad = ctx.createRadialGradient(128, 128, 12, 128, 128, 92);
      jGrad.addColorStop(0, 'rgba(176, 22, 46, 0.86)');
      jGrad.addColorStop(0.72, 'rgba(198, 32, 54, 0.76)');
      jGrad.addColorStop(1, 'rgba(198, 32, 54, 0)');
      ctx.fillStyle = jGrad;
      ctx.beginPath();
      ctx.arc(128, 128, 92, 0, Math.PI * 2);
      ctx.fill();
      // Strawberry seed flecks & gloss highlights
      for (let i = 0; i < 28; i++) {
        const ang = hash01(i * 7 + 501, seed) * Math.PI * 2;
        const rad = 12 + hash01(i * 7 + 502, seed) * 62;
        ctx.fillStyle = '#f6d690';
        ctx.beginPath();
        ctx.arc(128 + Math.cos(ang) * rad, 128 + Math.sin(ang) * rad, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (spread === 'cream_cheese') {
      const ccGrad = ctx.createRadialGradient(128, 128, 16, 128, 128, 108);
      ccGrad.addColorStop(0, 'rgba(254, 252, 245, 0.94)');
      ccGrad.addColorStop(0.8, 'rgba(245, 240, 228, 0.88)');
      ccGrad.addColorStop(1, 'rgba(245, 240, 228, 0)');
      ctx.fillStyle = ccGrad;
      ctx.beginPath();
      ctx.arc(128, 128, 108, 0, Math.PI * 2);
      ctx.fill();
    }

    texture.needsUpdate = true;
  };

  redraw(initial);
  return { texture, redraw };
}

/**
 * Procedural 256×256 baked crust CanvasTexture (flour-dusted sourdough, warm golden Pullman,
 * or seeded boiled bagel crust).
 */
export function createBreadCrustTexture(
  seed: number,
  opts: { style?: BreadStyleId; bagelTopping?: BagelToppingId; toast01?: number; flourDust?: boolean },
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const style = opts.style ?? 'country_sourdough';
  const toast01 = opts.toast01 ?? 0;

  if (opts.bagelTopping) {
    const [r, g, b] = BAGEL_TOPPING_META[opts.bagelTopping].crustRgb;
    const dark = 1 - toast01 * 0.3;
    ctx.fillStyle = `rgb(${Math.round(r * dark)}, ${Math.round(g * dark)}, ${Math.round(b * dark)})`;
  } else {
    ctx.fillStyle = computeMaillardToastPalette(style, toast01).crustHex;
  }
  ctx.fillRect(0, 0, 256, 256);

  // Subtle oven-blister mottling
  for (let i = 0; i < 160; i++) {
    const x = hash01(i * 9 + 11, seed) * 256;
    const y = hash01(i * 9 + 12, seed) * 256;
    const r = 3 + hash01(i * 9 + 13, seed) * 14;
    const dark = hash01(i * 9 + 14, seed) > 0.45;
    ctx.fillStyle = dark ? 'rgba(62, 28, 8, 0.14)' : 'rgba(246, 206, 146, 0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Artisan flour dusting on sourdough boule crust
  if (opts.flourDust) {
    for (let i = 0; i < 120; i++) {
      const fx = hash01(i * 13 + 77, seed) * 256;
      const fy = hash01(i * 13 + 78, seed) * 256;
      const fr = 4 + hash01(i * 13 + 79, seed) * 18;
      ctx.fillStyle = 'rgba(248, 244, 232, 0.16)';
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bagel toppings (sesame, poppy, dried garlic/onion, flaky salt, or cinnamon raisins)
  if (opts.bagelTopping && opts.bagelTopping !== 'plain') {
    const count = opts.bagelTopping === 'cinnamon_raisin' ? 42 : 165;
    for (let i = 0; i < count; i++) {
      const sx = hash01(i * 19 + 401, seed) * 256;
      const sy = hash01(i * 19 + 402, seed) * 256;
      const ang = hash01(i * 19 + 403, seed) * Math.PI;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      if (opts.bagelTopping === 'cinnamon_raisin') {
        ctx.fillStyle = '#3b2019';
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.2, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (opts.bagelTopping === 'sesame') {
        ctx.fillStyle = i % 4 === 0 ? '#d8a65c' : '#f2dfba';
        ctx.beginPath();
        ctx.ellipse(0, 0, 3.4, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Everything seasoning: sesame + black poppy + toasted garlic + white sea salt
        const mod = i % 4;
        ctx.fillStyle =
          mod === 0 ? '#1b1d24' : mod === 1 ? '#f0deb8' : mod === 2 ? '#c79652' : '#f8fafc';
        ctx.beginPath();
        ctx.ellipse(0, 0, mod === 0 ? 1.5 : 3.0, mod === 0 ? 1.5 : 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  disposables.push(tex);
  return tex;
}
