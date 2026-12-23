import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash01 } from '../../utils/hash';

export function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const prepared = geos.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    raw.dispose();
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged;
}

export function addBox(
  bucket: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx || ry || rz) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  }
  g.translate(x, y, z);
  bucket.push(g);
}

export function addCylinder(
  bucket: THREE.BufferGeometry[],
  rt: number,
  rb: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx || ry || rz) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  }
  g.translate(x, y, z);
  bucket.push(g);
}

export function addTube(
  bucket: THREE.BufferGeometry[],
  pts: THREE.Vector3[],
  radius: number,
  tubularSegs = 24,
  radialSegs = 8,
): void {
  const curve = new THREE.CatmullRomCurve3(pts);
  bucket.push(new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false));
}

export function createWoodGrainTexture(
  baseHex: string,
  grainHex: string,
  seed: number,
): THREE.CanvasTexture | null {
  return createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    // Subtle warm/cool plank tonal band gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(255,240,215,0.06)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.0)');
    grad.addColorStop(1, 'rgba(15,8,4,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Rich cathedral hardwood grain ribbons
    ctx.strokeStyle = grainHex;
    for (let i = 0; i < 110; i++) {
      const yBase = hash01(i * 3, seed) * h;
      const amp = 2 + hash01(i * 5 + 1, seed) * 10;
      const freq = 0.012 + hash01(i * 7 + 2, seed) * 0.028;
      const phase = hash01(i * 17 + 9, seed) * Math.PI * 2;
      ctx.globalAlpha = 0.1 + hash01(i * 11 + 3, seed) * 0.28;
      ctx.lineWidth = 0.8 + hash01(i * 13 + 4, seed) * 3.0;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 6) {
        const y = yBase + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3 + i) * (amp * 0.25);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Fine open wood pores
    ctx.fillStyle = grainHex;
    for (let p = 0; p < 280; p++) {
      const px = hash01(p * 19 + 1, seed) * w;
      const py = hash01(p * 23 + 2, seed) * h;
      const pw = 4 + hash01(p * 29 + 3, seed) * 14;
      ctx.globalAlpha = 0.08 + hash01(p * 31 + 4, seed) * 0.12;
      ctx.fillRect(px, py, pw, 1);
    }
    ctx.globalAlpha = 1;
  });
}

export function createVinylGrooveTexture(seed: number): THREE.CanvasTexture | null {
  return createCanvasTexture(512, 512, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = '#0c0d12';
    ctx.fillRect(0, 0, w, h);

    // Classic vinyl anisotropic bowtie specular sheen baked subtly into albedo
    for (let a = 0; a < 2; a++) {
      const angle = a * Math.PI + 0.65;
      const g = ctx.createRadialGradient(
        cx + Math.cos(angle) * 60,
        cy + Math.sin(angle) * 60,
        24,
        cx,
        cy,
        w * 0.5,
      );
      g.addColorStop(0, 'rgba(220,232,255,0.14)');
      g.addColorStop(0.55, 'rgba(130,145,175,0.03)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // Dense concentric microgrooves + track divider dead-bands
    for (let r = 86; r < 252; r += 2) {
      const isTrackGap = r === 132 || r === 174 || r === 216 || r === 242;
      const shimmer = hash01(r * 7, seed) * 0.14;
      ctx.strokeStyle = isTrackGap ? 'rgba(8,9,12,0.95)' : `rgba(195,205,224,${0.06 + shimmer})`;
      ctx.lineWidth = isTrackGap ? 2.4 : 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

export function createSheetMusicTexture(): THREE.CanvasTexture | null {
  return createCanvasTexture(256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#faf5e6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 16px serif';
    ctx.textAlign = 'center';
    ctx.fillText('NOCTURNE IN E♭', w / 2, 34);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    for (let s = 0; s < 5; s++) {
      const sy = 64 + s * 48;
      for (let l = 0; l < 5; l++) {
        ctx.beginPath();
        ctx.moveTo(22, sy + l * 6);
        ctx.lineTo(w - 22, sy + l * 6);
        ctx.stroke();
      }
      for (let n = 0; n < 7; n++) {
        const nx = 36 + n * 28;
        const ny = sy + ((n * 3 + s * 2) % 5) * 6;
        ctx.beginPath();
        ctx.ellipse(nx, ny, 4, 2.8, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(nx + 3.8, ny);
        ctx.lineTo(nx + 3.8, ny - 18);
        ctx.stroke();
      }
    }
  });
}
