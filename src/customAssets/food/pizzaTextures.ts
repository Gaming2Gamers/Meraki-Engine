import * as THREE from 'three';
import { hash01 } from '../../utils/hash';

/**
 * Headless-safe (`DataTexture` fallback when `document` is absent in `node:test`)
 * procedural `SRGBColorSpace` textures for `food_artisan_pizza_v1` and sub-parts:
 *   1. Leopard-spotted wood-fired cornicione crust & toasted Tipo 00 dough
 *   2. Crushed ruby/heirloom tomato passata sauce with olive-oil sheen & herb flecks
 *   3. Blistered melted pasta-filata mozzarella cheese
 *   4. Radial tomato cross-section (locular seed chambers + pericarp wall thickness)
 */

function makeFallbackDataTexture(
  r: number,
  g: number,
  b: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.DataTexture {
  const data = new Uint8Array([
    r, g, b, 255,
    Math.max(0, r - 14), Math.max(0, g - 12), Math.max(0, b - 10), 255,
    Math.min(255, r + 10), Math.min(255, g + 8), Math.min(255, b + 6), 255,
    r, g, b, 255,
  ]);
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

export function createLeopardCrustTexture(
  seed: number,
  bake01: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  const b = Math.max(0, Math.min(1, bake01));
  if (typeof document === 'undefined') {
    const r = Math.round(238 - b * 52);
    const g = Math.round(224 - b * 92);
    const bl = Math.round(192 - b * 120);
    return makeFallbackDataTexture(r, g, bl, disposables);
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackDataTexture(205, 145, 82, disposables);

  // Base dough -> golden Maillard crust gradient
  const baseR = Math.round(241 - b * 42);
  const baseG = Math.round(228 - b * 86);
  const baseB = Math.round(198 - b * 122);
  ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
  ctx.fillRect(0, 0, size, size);

  // Warm toasted blisters
  for (let i = 0; i < 110; i++) {
    const x = hash01(i * 3 + 1, seed) * size;
    const y = hash01(i * 3 + 2, seed) * size;
    const rad = 5 + hash01(i * 3 + 3, seed) * 18;
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
    const alpha = 0.08 + b * 0.34;
    g.addColorStop(0, `rgba(155, 82, 24, ${alpha.toFixed(3)})`);
    g.addColorStop(1, 'rgba(155, 82, 24, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Authentic Neapolitan 450°C leopard char spots + Tipo 00 flour dusting
  if (b > 0.32) {
    const charIntensity = Math.min(1, (b - 0.32) / 0.58);
    const spotCount = Math.round(24 + charIntensity * 38);
    for (let i = 0; i < spotCount; i++) {
      const x = hash01(500 + i * 5, seed) * size;
      const y = hash01(501 + i * 5, seed) * size;
      const rx = 2.5 + hash01(502 + i * 5, seed) * 7.5;
      const ry = 2.0 + hash01(503 + i * 5, seed) * 5.5;
      const rot = hash01(504 + i * 5, seed) * Math.PI;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = `rgba(34, 18, 10, ${(0.35 + charIntensity * 0.52).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Fine semolina / Tipo 00 flour speckles
  for (let i = 0; i < 90; i++) {
    const x = hash01(900 + i * 2, seed) * size;
    const y = hash01(901 + i * 2, seed) * size;
    ctx.fillStyle = 'rgba(252, 247, 235, 0.24)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  disposables.push(tex);
  return tex;
}

export function createCrushedTomatoSauceTexture(
  seed: number,
  baseHex: string,
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  const c = new THREE.Color(baseHex);
  if (typeof document === 'undefined') {
    return makeFallbackDataTexture(
      Math.round(c.r * 255),
      Math.round(c.g * 255),
      Math.round(c.b * 255),
      disposables,
    );
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackDataTexture(186, 32, 24, disposables);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Spiral ladle ridges + crushed tomato pulp chunks
  const cx = size / 2;
  const cy = size / 2;
  for (let r = 18; r < size * 0.48; r += 16) {
    ctx.strokeStyle = 'rgba(95, 10, 8, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let i = 0; i < 140; i++) {
    const x = hash01(1200 + i * 3, seed) * size;
    const y = hash01(1201 + i * 3, seed) * size;
    const rad = 2 + hash01(1202 + i * 3, seed) * 6;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(235, 68, 44, 0.34)' : 'rgba(122, 14, 12, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Torn basil / oregano micro-flecks & golden EVOO droplets
  for (let i = 0; i < 55; i++) {
    const x = hash01(1700 + i * 2, seed) * size;
    const y = hash01(1701 + i * 2, seed) * size;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(234, 188, 52, 0.42)' : 'rgba(34, 92, 28, 0.55)';
    ctx.fillRect(x, y, 2.5, 2.0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  return tex;
}

export function createMeltedMozzarellaTexture(
  seed: number,
  bake01: number,
  isGoldenJersey: boolean,
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  const b = Math.max(0, Math.min(1, bake01));
  if (typeof document === 'undefined') {
    return makeFallbackDataTexture(248, isGoldenJersey ? 236 : 243, isGoldenJersey ? 202 : 224, disposables);
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackDataTexture(248, 242, 222, disposables);

  ctx.fillStyle = isGoldenJersey ? '#fbf1d4' : '#fcf8ec';
  ctx.fillRect(0, 0, size, size);

  // Creamy pasta-filata strands & golden toasted casein blisters
  for (let i = 0; i < 75; i++) {
    const x = hash01(2100 + i * 4, seed) * size;
    const y = hash01(2101 + i * 4, seed) * size;
    const rad = 4 + hash01(2102 + i * 4, seed) * 13;
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
    if (b > 0.48 && i % 3 === 0) {
      const blisterA = Math.min(0.75, (b - 0.48) * 1.3);
      g.addColorStop(0, `rgba(168, 92, 26, ${blisterA.toFixed(3)})`);
      g.addColorStop(0.65, `rgba(218, 152, 62, ${(blisterA * 0.55).toFixed(3)})`);
      g.addColorStop(1, 'rgba(218, 152, 62, 0)');
    } else {
      g.addColorStop(0, 'rgba(238, 224, 186, 0.45)');
      g.addColorStop(1, 'rgba(238, 224, 186, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  disposables.push(tex);
  return tex;
}

export function createTomatoCrossSectionTexture(
  seed: number,
  skinHex: string,
  chamberCount: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  const c = new THREE.Color(skinHex);
  if (typeof document === 'undefined') {
    return makeFallbackDataTexture(
      Math.round(c.r * 255),
      Math.round(c.g * 255),
      Math.round(c.b * 255),
      disposables,
    );
  }

  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackDataTexture(205, 38, 28, disposables);

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.47;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
  grad.addColorStop(0, '#f48778');
  grad.addColorStop(0.56, '#df382c');
  grad.addColorStop(0.92, skinHex);
  grad.addColorStop(1, '#681210');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  const locs = Math.max(2, chamberCount);
  for (let i = 0; i < locs; i++) {
    const a = (i / locs) * Math.PI * 2 + hash01(3000 + i, seed) * 0.12;
    const gx = cx + Math.cos(a) * r * 0.46;
    const gy = cy + Math.sin(a) * r * 0.46;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(105, 14, 14, 0.56)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.19, r * (locs <= 3 ? 0.18 : 0.10), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8df9c';
    ctx.beginPath();
    ctx.ellipse(r * 0.04, 0, 3.2, 1.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  return tex;
}
