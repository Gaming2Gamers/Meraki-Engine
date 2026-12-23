import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Stateless 32-bit avalanche hash returning a deterministic value in [0, 1).
 */
export function hash01(id: number, seed: number): number {
  let h = (id | 0) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes a watertight, positive-volume signed volume check and ensures outward winding
 * on a closed indexed BufferGeometry built from lofted rings.
 */
export function ensureOutwardWinding(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const idx = geo.getIndex();
  if (!pos || !idx) {
    geo.computeVertexNormals();
    return geo;
  }
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let signedVol = 0;
  const arr = idx.array;
  for (let i = 0; i < arr.length; i += 3) {
    a.fromBufferAttribute(pos, arr[i]);
    b.fromBufferAttribute(pos, arr[i + 1]);
    c.fromBufferAttribute(pos, arr[i + 2]);
    cross.crossVectors(b, c);
    signedVol += a.dot(cross) / 6;
  }
  if (signedVol < 0) {
    const newArr = new Uint32Array(arr.length);
    for (let i = 0; i < arr.length; i += 3) {
      newArr[i] = arr[i];
      newArr[i + 1] = arr[i + 2];
      newArr[i + 2] = arr[i + 1];
    }
    geo.setIndex(new THREE.BufferAttribute(newArr, 1));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Safely merges static BufferGeometries into a single draw call while keeping
 * smooth normals and normalizing attributes.
 */
export function safeMergeGeos(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const normalized: THREE.BufferGeometry[] = [];
  for (const raw of parts) {
    if (!raw.getAttribute('normal')) raw.computeVertexNormals();
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const cnt = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        g.deleteAttribute(k);
      }
    }
    normalized.push(g);
    raw.dispose();
  }
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  return merged ?? null;
}

/**
 * Shifts root children vertically so the bounding box bottom rests precisely at y = 0
 * and horizontal center rests at x = 0, z = 0.
 */
export function groundGroupToZero(root: THREE.Group, centerXZ = false): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (!box.isEmpty()) {
    const dy = -box.min.y;
    const dx = centerXZ ? -(box.min.x + box.max.x) * 0.5 : 0;
    const dz = centerXZ ? -(box.min.z + box.max.z) * 0.5 : 0;
    for (const child of root.children) {
      child.position.x += dx;
      child.position.y += dy;
      child.position.z += dz;
    }
    root.updateMatrixWorld(true);
    box.setFromObject(root);
  }
  return box;
}

/**
 * Builds a twist-free Parallel-Transport (Bishop) frame tube along a curve.
 * Preserves sharp inflection stability without Frenet flipping.
 */
export function buildParallelTransportTube(
  points: THREE.Vector3[],
  radiusFn: (t: number) => number,
  radialSegs = 12,
  capEnds = true,
): THREE.BufferGeometry {
  const n = points.length;
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    tangents.push(new THREE.Vector3().subVectors(next, prev).normalize());
  }

  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  const initUp =
    Math.abs(tangents[0].y) < 0.92
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0);
  const n0 = new THREE.Vector3().crossVectors(tangents[0], initUp).normalize();
  const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  const q = new THREE.Quaternion();
  for (let i = 1; i < n; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i]);
    const ni = normals[i - 1].clone().applyQuaternion(q).normalize();
    const bi = new THREE.Vector3().crossVectors(tangents[i], ni).normalize();
    ni.crossVectors(bi, tangents[i]).normalize();
    normals.push(ni);
    binormals.push(bi);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const r = Math.max(0.0005, radiusFn(t));
    const p = points[i];
    const ni = normals[i];
    const bi = binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const ang = u * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      positions.push(
        p.x + (ni.x * ca + bi.x * sa) * r,
        p.y + (ni.y * ca + bi.y * sa) * r,
        p.z + (ni.z * ca + bi.z * sa) * r,
      );
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  if (capEnds && n >= 2) {
    const startIdx = positions.length / 3;
    positions.push(points[0].x, points[0].y, points[0].z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(startIdx, j + 1, j);
    }
    const endIdx = positions.length / 3;
    const ep = points[n - 1];
    positions.push(ep.x, ep.y, ep.z);
    uvs.push(0.5, 1);
    const lastRing = (n - 1) * stride;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(endIdx, lastRing + j, lastRing + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return ensureOutwardWinding(geo);
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Deterministic planked teak / cedar hull texture (no-op null in headless node tests).
 */
export function createPlankWoodTexture(
  baseHex: string,
  seamHex: string,
  seed: number,
  planks = 12,
): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 512);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const shade = (hash01(p * 17 + 3, seed) - 0.5) * 0.16;
    const col = new THREE.Color(baseHex);
    col.offsetHSL(0, 0, shade);
    ctx.fillStyle = `#${col.getHexString()}`;
    ctx.fillRect(0, p * plankH, 512, plankH - 2);

    // Subtle grain streaks
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 6; g++) {
      const gy = p * plankH + (g + 0.5) * (plankH / 6);
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 32) {
        const wob = Math.sin(x * 0.03 + hash01(p * 31 + g, seed) * 6.28) * 2.2;
        if (x === 0) ctx.moveTo(x, gy + wob);
        else ctx.lineTo(x, gy + wob);
      }
      ctx.stroke();
    }

    ctx.fillStyle = seamHex;
    ctx.fillRect(0, (p + 1) * plankH - 2, 512, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Deterministic cork grip texture for fishing rods and reel knobs.
 */
export function createCorkTexture(seed: number): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#c9a273';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 620; i++) {
    const x = hash01(i * 3 + 1, seed) * 256;
    const y = hash01(i * 3 + 2, seed) * 256;
    const r = 1.5 + hash01(i * 3 + 3, seed) * 4.2;
    const dark = hash01(i * 7 + 5, seed) > 0.4;
    ctx.fillStyle = dark ? 'rgba(92,62,32,0.28)' : 'rgba(235,208,168,0.26)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.4, r * 0.75, hash01(i, seed + 9) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Deterministic braided fishing line spooling texture.
 */
export function createBraidedLineTexture(colorHex: string): THREE.CanvasTexture | null {
  const c = makeCanvas(256, 128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1.5;
  for (let y = 2; y < 128; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  for (let y = 1; y < 128; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Deterministic iridescent fish skin + scale texture tailored per species.
 */
export function createFishSkinTexture(
  species: 0 | 1 | 2 | 3,
  seed: number,
): THREE.CanvasTexture | null {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Vertical UV goes from ventral belly (bottom) to dorsal back (top)
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (species === 0) {
    // Rainbow Trout
    grad.addColorStop(0.0, '#2e5544');
    grad.addColorStop(0.28, '#4e7e67');
    grad.addColorStop(0.48, '#e36f8a');
    grad.addColorStop(0.65, '#c7d2d4');
    grad.addColorStop(1.0, '#eff4f5');
  } else if (species === 1) {
    // Largemouth Bass
    grad.addColorStop(0.0, '#253924');
    grad.addColorStop(0.35, '#466138');
    grad.addColorStop(0.55, '#7e9363');
    grad.addColorStop(0.75, '#cfd6bc');
    grad.addColorStop(1.0, '#f1f2e6');
  } else if (species === 2) {
    // Calico Koi
    grad.addColorStop(0.0, '#f5f2eb');
    grad.addColorStop(0.5, '#f7f5f0');
    grad.addColorStop(1.0, '#ebe6da');
  } else {
    // Blue Marlin
    grad.addColorStop(0.0, '#0d2b5c');
    grad.addColorStop(0.3, '#174f9e');
    grad.addColorStop(0.56, '#629ed1');
    grad.addColorStop(0.78, '#d4e2ee');
    grad.addColorStop(1.0, '#f4f8fc');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Species markings
  if (species === 0) {
    // Trout dorsal speckles
    ctx.fillStyle = 'rgba(22, 34, 28, 0.72)';
    for (let i = 0; i < 180; i++) {
      const x = hash01(i * 3, seed) * 512;
      const y = hash01(i * 3 + 1, seed) * 120;
      const r = 1.4 + hash01(i * 3 + 2, seed) * 2.8;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === 1) {
    // Bass lateral blotches
    ctx.fillStyle = 'rgba(28, 42, 24, 0.65)';
    for (let i = 0; i < 16; i++) {
      const x = 32 + i * 29 + (hash01(i, seed) - 0.5) * 12;
      const y = 112 + (hash01(i + 40, seed) - 0.5) * 18;
      ctx.beginPath();
      ctx.ellipse(x, y, 12 + hash01(i + 80, seed) * 8, 18 + hash01(i + 90, seed) * 12, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === 2) {
    // Koi vermilion & sumi ink patches
    for (let i = 0; i < 10; i++) {
      const x = hash01(i * 5 + 1, seed) * 480 + 16;
      const y = hash01(i * 5 + 2, seed) * 160 + 20;
      const rx = 28 + hash01(i * 5 + 3, seed) * 44;
      const ry = 18 + hash01(i * 5 + 4, seed) * 32;
      ctx.fillStyle = i % 3 === 0 ? '#1b1d22' : '#e84c1c';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, hash01(i, seed + 12) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Marlin electric vertical bars
    ctx.strokeStyle = 'rgba(130, 210, 255, 0.55)';
    ctx.lineWidth = 6;
    for (let x = 40; x < 480; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, 22);
      ctx.quadraticCurveTo(x - 6, 95, x + 4, 155);
      ctx.stroke();
    }
  }

  // Fine overlapping scale arcs
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  const stepX = 14;
  const stepY = 12;
  for (let row = 0; row < 256 / stepY; row++) {
    const offX = (row % 2) * (stepX * 0.5);
    for (let col = -1; col < 512 / stepX + 1; col++) {
      ctx.beginPath();
      ctx.arc(col * stepX + offX, row * stepY, stepX * 0.54, -Math.PI * 0.4, Math.PI * 0.4);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
