/**
 * Stateless 32-bit avalanche hashing (Murmur3 / fmix32 style).
 * Guarantees 100% deterministic generation across all passes, scatter, and wear.
 * Never uses Math.random().
 */

export function fnv1a32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function avalanche32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function hash32(elementId: number | string, seed: number): number {
  const idHash = typeof elementId === 'string' ? fnv1a32(elementId) : (elementId | 0) >>> 0;
  const s = (seed | 0) >>> 0;
  return avalanche32(idHash ^ Math.imul(s ^ 0x9e3779b9, 0x7feb352d));
}

export function hash01(elementId: number | string, seed: number): number {
  return hash32(elementId, seed) / 4294967296;
}

export function hashRange(elementId: number | string, seed: number, min: number, max: number): number {
  return min + hash01(elementId, seed) * (max - min);
}

export function hashSigned(elementId: number | string, seed: number): number {
  return hash01(elementId, seed) * 2 - 1;
}

export function hashInt(elementId: number | string, seed: number, minInclusive: number, maxInclusive: number): number {
  const span = maxInclusive - minInclusive + 1;
  return minInclusive + (hash32(elementId, seed) % Math.max(1, span));
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function valueNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = fade(xf);
  const v = fade(yf);

  const n00 = hash01((xi * 73856093) ^ (yi * 19349663), seed);
  const n10 = hash01(((xi + 1) * 73856093) ^ (yi * 19349663), seed);
  const n01 = hash01((xi * 73856093) ^ ((yi + 1) * 19349663), seed);
  const n11 = hash01(((xi + 1) * 73856093) ^ ((yi + 1) * 19349663), seed);

  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

export function fbm2D(x: number, y: number, seed: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, y * freq, seed + i * 1013);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return norm > 0 ? value / norm : 0;
}

export function tileableFbm2D(
  u: number,
  v: number,
  period: number,
  seed: number,
  octaves = 4,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = Math.max(1, Math.round(period));

  for (let o = 0; o < octaves; o++) {
    const x = u * p;
    const y = v * p;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const fx = fade(xf);
    const fy = fade(yf);

    const x0 = ((xi % p) + p) % p;
    const x1 = (x0 + 1) % p;
    const y0 = ((yi % p) + p) % p;
    const y1 = (y0 + 1) % p;

    const s = seed + o * 7919;
    const c00 = hash01(x0 + y0 * 4099, s);
    const c10 = hash01(x1 + y0 * 4099, s);
    const c01 = hash01(x0 + y1 * 4099, s);
    const c11 = hash01(x1 + y1 * 4099, s);

    const nx0 = c00 + (c10 - c00) * fx;
    const nx1 = c01 + (c11 - c01) * fx;
    sum += (nx0 + (nx1 - nx0) * fy) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }

  return norm > 0 ? sum / norm : 0;
}
