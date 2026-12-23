import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash01 } from '../../utils/hash';

function makeDataTextureFallback(hex: string, size = 8, linear = false): THREE.DataTexture {
  const c = new THREE.Color(hex);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const jitter = (hash01(i, 901) - 0.5) * 16;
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

export type WeaponSurfaceKind =
  | 'gunmetal'
  | 'polymer_fde'
  | 'bakelite_wood'
  | 'kintsugi_obsidian'
  | 'forged_steel'
  | 'astral_parchment'
  | 'goauld_bronze';

export interface WeaponPbrTextureSet {
  map: THREE.Texture;
  bumpMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

/**
 * Generates paired procedural PBR textures (`map` in sRGB, `bumpMap` + `roughnessMap` in Linear)
 * so every gunmetal facet, polymer grip, Bakelite guard, and kintsugi blade catches rich studio
 * micro-specular breakup with zero external assets and full Node headless test safety.
 */
export function createWeaponPbrTextureSet(
  kind: WeaponSurfaceKind,
  baseHex: string,
  seed: number,
  disposables: Array<{ dispose: () => void }>,
): WeaponPbrTextureSet {
  if (typeof document === 'undefined') {
    const map = makeDataTextureFallback(baseHex, 8, false);
    const bumpMap = makeDataTextureFallback('#808080', 8, true);
    const roughnessMap = makeDataTextureFallback('#b0b0b0', 8, true);
    disposables.push(map, bumpMap, roughnessMap);
    return { map, bumpMap, roughnessMap };
  }

  const size = 256;
  const cAlbedo = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cAlbedo.width = cBump.width = cRough.width = size;
  cAlbedo.height = cBump.height = cRough.height = size;

  const ctxA = cAlbedo.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const ctxR = cRough.getContext('2d');
  if (!ctxA || !ctxB || !ctxR) {
    const map = makeDataTextureFallback(baseHex, 8, false);
    const bumpMap = makeDataTextureFallback('#808080', 8, true);
    const roughnessMap = makeDataTextureFallback('#b0b0b0', 8, true);
    disposables.push(map, bumpMap, roughnessMap);
    return { map, bumpMap, roughnessMap };
  }

  const col = new THREE.Color(baseHex);
  ctxA.fillStyle = `rgb(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)})`;
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = 'rgb(128,128,128)';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = kind === 'polymer_fde' || kind === 'bakelite_wood' ? 'rgb(185,185,185)' : 'rgb(112,112,112)';
  ctxR.fillRect(0, 0, size, size);

  if (kind === 'gunmetal' || kind === 'forged_steel') {
    // Directional CNC mill brushing + subtle edge-burnished micro-scratches
    for (let i = 0; i < 620; i++) {
      const y = hash01(i * 3, seed) * size;
      const h = 0.7 + hash01(i * 11, seed) * 1.4;
      const isHighlight = hash01(i * 7, seed) > 0.45;
      const alpha = 0.03 + hash01(i * 5, seed) * 0.08;
      ctxA.fillStyle = `rgba(${isHighlight ? 255 : 8},${isHighlight ? 255 : 10},${isHighlight ? 255 : 14},${alpha.toFixed(3)})`;
      ctxA.fillRect(0, y, size, h);
      const bv = isHighlight ? 148 : 108;
      ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
      ctxB.fillRect(0, y, size, h);
      const rv = isHighlight ? 82 : 145;
      ctxR.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
      ctxR.fillRect(0, y, size, h);
    }
    // Fine subtle machining scuff marks
    for (let s = 0; s < 32; s++) {
      const x = hash01(s * 17, seed) * size;
      const y = hash01(s * 19, seed) * size;
      const len = 12 + hash01(s * 23, seed) * 34;
      const ang = (hash01(s * 29, seed) - 0.5) * 0.5;
      ctxA.strokeStyle = 'rgba(220,232,248,0.09)';
      ctxA.lineWidth = 1;
      ctxA.beginPath();
      ctxA.moveTo(x, y);
      ctxA.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctxA.stroke();
      ctxR.strokeStyle = 'rgba(65,65,65,0.45)';
      ctxR.beginPath();
      ctxR.moveTo(x, y);
      ctxR.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctxR.stroke();
    }
    if (kind === 'forged_steel') {
      // Folded Damascus ripples + crisp bright hamon temper wave near cutting edge
      for (let w = 0; w < 14; w++) {
        ctxA.strokeStyle = w % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(20,28,38,0.12)';
        ctxA.lineWidth = 2;
        ctxA.beginPath();
        for (let x = 0; x <= size; x += 8) {
          const y = (w / 14) * size + Math.sin(x * 0.08 + w * 1.1) * 5;
          if (x === 0) ctxA.moveTo(x, y);
          else ctxA.lineTo(x, y);
        }
        ctxA.stroke();
      }
      ctxA.strokeStyle = 'rgba(248, 250, 255, 0.34)';
      ctxA.lineWidth = 4;
      ctxA.beginPath();
      for (let x = 0; x <= size; x += 6) {
        const y = size * 0.72 + Math.sin(x * 0.11 + seed) * 9 + Math.cos(x * 0.27) * 3;
        if (x === 0) ctxA.moveTo(x, y);
        else ctxA.lineTo(x, y);
      }
      ctxA.stroke();
    }
  } else if (kind === 'polymer_fde') {
    // Rich tactical micro-stipple pebbling (real Magpul/FN glass-filled satin polymer grain)
    for (let i = 0; i < 4200; i++) {
      const x = hash01(i * 2, seed) * size;
      const y = hash01(i * 3 + 1, seed) * size;
      const v = hash01(i * 5 + 2, seed);
      const bright = v > 0.5;
      ctxA.fillStyle = `rgba(${bright ? 210 : 12},${bright ? 204 : 10},${bright ? 192 : 8},${bright ? '0.026' : '0.042'})`;
      ctxA.fillRect(x, y, 1.5, 1.5);
      const bv = bright ? 152 : 104;
      ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.48)`;
      ctxB.fillRect(x, y, 1.5, 1.5);
      const rv = bright ? 196 : 168;
      ctxR.fillStyle = `rgba(${rv},${rv},${rv},0.34)`;
      ctxR.fillRect(x, y, 1.5, 1.5);
    }
    // Subtle molded diamond checkering micro-grid
    ctxB.strokeStyle = 'rgba(92,92,92,0.16)';
    ctxB.lineWidth = 1;
    for (let g = -size; g < size * 2; g += 16) {
      ctxB.beginPath();
      ctxB.moveTo(g, 0);
      ctxB.lineTo(g + size, size);
      ctxB.stroke();
      ctxB.beginPath();
      ctxB.moveTo(g, size);
      ctxB.lineTo(g + size, 0);
      ctxB.stroke();
    }
  } else if (kind === 'bakelite_wood') {
    // Warm Soviet laminate Bakelite & walnut grain waves
    for (let i = 0; i < 190; i++) {
      const y = hash01(i * 3, seed) * size;
      const dark = i % 2 === 0;
      ctxA.strokeStyle = dark ? 'rgba(28,10,4,0.28)' : 'rgba(215,126,64,0.18)';
      ctxA.lineWidth = 1.1 + hash01(i * 7, seed) * 2.4;
      const c1 = y + (hash01(i * 13, seed) - 0.5) * 16;
      const c2 = y + (hash01(i * 17, seed) - 0.5) * 16;
      ctxA.beginPath();
      ctxA.moveTo(0, y);
      ctxA.bezierCurveTo(size * 0.33, c1, size * 0.66, c2, size, y);
      ctxA.stroke();
      ctxB.strokeStyle = dark ? 'rgba(96,96,96,0.4)' : 'rgba(154,154,154,0.35)';
      ctxB.lineWidth = 1.4;
      ctxB.beginPath();
      ctxB.moveTo(0, y);
      ctxB.bezierCurveTo(size * 0.33, c1, size * 0.66, c2, size, y);
      ctxB.stroke();
    }
  } else if (kind === 'kintsugi_obsidian') {
    // Deep volcanic obsidian lacquer veined with branching molten gold cracks!
    ctxA.fillStyle = '#0f1018';
    ctxA.fillRect(0, 0, size, size);
    ctxR.fillStyle = 'rgb(62,62,62)';
    ctxR.fillRect(0, 0, size, size);
    for (let v = 0; v < 11; v++) {
      let x = hash01(v * 11, seed) * size;
      let y = hash01(v * 13, seed) * size;
      const width = v % 3 === 0 ? 3.2 : 1.9;
      ctxA.strokeStyle = v % 3 === 0 ? '#ffe58f' : '#d49d2d';
      ctxA.lineWidth = width;
      ctxB.strokeStyle = 'rgb(218,218,218)';
      ctxB.lineWidth = width + 1;
      ctxR.strokeStyle = 'rgb(28,28,28)';
      ctxR.lineWidth = width + 1;
      ctxA.beginPath();
      ctxB.beginPath();
      ctxR.beginPath();
      ctxA.moveTo(x, y);
      ctxB.moveTo(x, y);
      ctxR.moveTo(x, y);
      for (let seg = 0; seg < 7; seg++) {
        x += (hash01(v * 23 + seg * 3, seed) - 0.45) * 52;
        y += (hash01(v * 29 + seg * 5, seed) - 0.45) * 52;
        ctxA.lineTo(x, y);
        ctxB.lineTo(x, y);
        ctxR.lineTo(x, y);
      }
      ctxA.stroke();
      ctxB.stroke();
      ctxR.stroke();
    }
  } else if (kind === 'goauld_bronze') {
    // Ornate hammered Goa'uld serpent scales + tarnished crevice AO
    const step = 28;
    for (let gy = 0; gy < size + step; gy += step * 0.56) {
      const off = (Math.round(gy / (step * 0.56)) % 2) * (step * 0.5);
      for (let gx = -step; gx < size + step; gx += step) {
        ctxA.strokeStyle = 'rgba(255, 224, 150, 0.28)';
        ctxA.lineWidth = 1.6;
        ctxA.beginPath();
        ctxA.arc(gx + off, gy, step * 0.48, 0, Math.PI, false);
        ctxA.stroke();
        ctxB.strokeStyle = 'rgba(195,195,195,0.6)';
        ctxB.lineWidth = 2.0;
        ctxB.beginPath();
        ctxB.arc(gx + off, gy, step * 0.48, 0, Math.PI, false);
        ctxB.stroke();
      }
    }
  } else if (kind === 'astral_parchment') {
    // Illuminated antique spellbook vellum with crisp gold constellation diagrams & runes
    ctxA.fillStyle = '#f3e9d3';
    ctxA.fillRect(0, 0, size, size);
    ctxA.strokeStyle = '#9b7b38';
    ctxA.lineWidth = 3;
    ctxA.strokeRect(12, 12, size - 24, size - 24);
    ctxA.strokeStyle = '#c5922b';
    ctxA.lineWidth = 1.6;
    ctxA.strokeRect(18, 18, size - 36, size - 36);
    ctxA.beginPath();
    ctxA.arc(size * 0.5, size * 0.42, 58, 0, Math.PI * 2);
    ctxA.stroke();
    ctxA.beginPath();
    ctxA.arc(size * 0.5, size * 0.42, 38, 0, Math.PI * 2);
    ctxA.stroke();
    ctxA.beginPath();
    ctxA.arc(size * 0.5, size * 0.42, 16, 0, Math.PI * 2);
    ctxA.stroke();
    // Constellation spokes & luminous nodes
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctxA.strokeStyle = 'rgba(197, 146, 43, 0.45)';
      ctxA.lineWidth = 1;
      ctxA.beginPath();
      ctxA.moveTo(size * 0.5 + Math.cos(a) * 16, size * 0.42 + Math.sin(a) * 16);
      ctxA.lineTo(size * 0.5 + Math.cos(a) * 58, size * 0.42 + Math.sin(a) * 58);
      ctxA.stroke();
      if (i % 2 === 0) {
        ctxA.fillStyle = '#0ea5e9';
        ctxA.beginPath();
        ctxA.arc(
          size * 0.5 + Math.cos(a + 0.15) * (28 + (i % 4) * 7),
          size * 0.42 + Math.sin(a + 0.15) * (28 + (i % 4) * 7),
          3.4,
          0,
          Math.PI * 2,
        );
        ctxA.fill();
      }
    }
    ctxA.fillStyle = 'rgba(72, 52, 28, 0.62)';
    for (let line = 0; line < 7; line++) {
      ctxA.fillRect(30, 178 + line * 9, (size - 60) * (0.62 + hash01(line, seed) * 0.34), 2.4);
    }
  }

  const wrap = (canvas: HTMLCanvasElement, isLinear: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    disposables.push(tex);
    return tex;
  };

  return {
    map: wrap(cAlbedo, false),
    bumpMap: wrap(cBump, true),
    roughnessMap: wrap(cRough, true),
  };
}

/** Backwards-compatible albedo helper */
export function createWeaponSurfaceTexture(
  kind: WeaponSurfaceKind,
  baseHex: string,
  seed: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  return createWeaponPbrTextureSet(kind, baseHex, seed, disposables).map;
}

/**
 * Ensures finite outward normals on any procedural geometry.
 */
export function ensureWeaponNormals(geo: THREE.BufferGeometry): void {
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const n = geo.getAttribute('normal');
  for (let i = 0; i < n.count; i++) {
    const nx = n.getX(i);
    const ny = n.getY(i);
    const nz = n.getZ(i);
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) {
      n.setXYZ(i, 0, 1, 0);
    }
  }
}

/**
 * Normalizes any BufferGeometry (indexed or non-indexed, with or without uv) so
 * `mergeGeometries` can fuse dozens of high-detail mechanical parts into 1 crisp draw call!
 */
function normalizeForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  ensureWeaponNormals(g);
  const pos = g.getAttribute('position');
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  // Strip any extra incompatible attributes (e.g. tangent/color)
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  raw.dispose();
  return g;
}

/**
 * Collects high-detail static geometries per material and flushes each bucket
 * into a single merged Mesh — unlocking AAA rivets, vents, rails, fins, guards,
 * bolts, and contoured bevels while keeping draw calls ultra-low!
 */
export class WeaponMeshBatcher {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geo: THREE.BufferGeometry, mat: THREE.Material, matrix?: THREE.Matrix4): void {
    const norm = normalizeForMerge(geo);
    if (matrix) norm.applyMatrix4(matrix);
    const list = this.buckets.get(mat);
    if (list) list.push(norm);
    else this.buckets.set(mat, [norm]);
  }

  flush(
    parent: THREE.Object3D,
    namePrefix: string,
    disposables: Array<{ dispose: () => void }>,
    castShadow = true,
  ): void {
    let idx = 0;
    for (const [mat, list] of this.buckets.entries()) {
      if (list.length === 0) continue;
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (list.length > 1) list.forEach((g) => g.dispose());
      if (!merged) continue;
      ensureWeaponNormals(merged);
      disposables.push(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = `${namePrefix}_${idx++}`;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.buckets.clear();
  }
}

function makeCCWShapeFromZY(ptsZY: Array<[number, number]>): THREE.Shape {
  const shape = new THREE.Shape();
  let signedArea = 0;
  for (let i = 0; i < ptsZY.length; i++) {
    const [x0, y0] = ptsZY[i];
    const [x1, y1] = ptsZY[(i + 1) % ptsZY.length];
    signedArea += x0 * y1 - x1 * y0;
  }
  const ordered = signedArea >= 0 ? ptsZY : [...ptsZY].reverse();
  shape.moveTo(ordered[0][0], ordered[0][1]);
  for (let i = 1; i < ordered.length; i++) {
    shape.lineTo(ordered[i][0], ordered[i][1]);
  }
  shape.closePath();
  return shape;
}

function makeCWPathFromZY(ptsZY: Array<[number, number]>): THREE.Path {
  const path = new THREE.Path();
  let signedArea = 0;
  for (let i = 0; i < ptsZY.length; i++) {
    const [x0, y0] = ptsZY[i];
    const [x1, y1] = ptsZY[(i + 1) % ptsZY.length];
    signedArea += x0 * y1 - x1 * y0;
  }
  const ordered = signedArea <= 0 ? ptsZY : [...ptsZY].reverse();
  path.moveTo(ordered[0][0], ordered[0][1]);
  for (let i = 1; i < ordered.length; i++) {
    path.lineTo(ordered[i][0], ordered[i][1]);
  }
  path.closePath();
  return path;
}

/**
 * Positive-determinant side-profile extrusion with optional TRUE `CW` `shape.holes` cutouts
 * (for P90 thumbholes, sniper stock cutouts, trigger guards, and receiver lightning slots!).
 */
export function extrudeSideProfileWithHoles(
  outerZY: Array<[number, number]>,
  holesZY: Array<Array<[number, number]>>,
  thicknessX: number,
  bevel = 0.0028,
  bevelSegments = 2,
): THREE.BufferGeometry {
  const shape = makeCCWShapeFromZY(outerZY);
  for (const h of holesZY) {
    shape.holes.push(makeCWPathFromZY(h));
  }
  const innerDepth = Math.max(0.003, thicknessX - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments: 10,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  ensureWeaponNormals(geo);
  return geo;
}

export function extrudeSideProfile(
  ptsZY: Array<[number, number]>,
  thicknessX: number,
  bevel = 0.0025,
  bevelSegments = 2,
): THREE.BufferGeometry {
  return extrudeSideProfileWithHoles(ptsZY, [], thicknessX, bevel, bevelSegments);
}

/**
 * Helper to add a realistic hollow trigger guard loop (`shape.holes`) + curved trigger blade!
 */
export function addTriggerAssembly(
  batcher: WeaponMeshBatcher,
  guardMat: THREE.Material,
  bladeMat: THREE.Material,
  centerZ: number,
  topY: number,
): void {
  const guardGeo = extrudeSideProfileWithHoles(
    [
      [centerZ - 0.044, topY],
      [centerZ + 0.042, topY],
      [centerZ + 0.036, topY - 0.046],
      [centerZ - 0.038, topY - 0.046],
    ],
    [
      [
        [centerZ - 0.03, topY - 0.008],
        [centerZ + 0.028, topY - 0.008],
        [centerZ + 0.023, topY - 0.036],
        [centerZ - 0.025, topY - 0.036],
      ],
    ],
    0.016,
    0.0018,
    1,
  );
  batcher.add(guardGeo, guardMat);

  // Curved steel trigger blade suspended cleanly inside guard loop
  const bladeGeo = extrudeSideProfile(
    [
      [centerZ - 0.004, topY - 0.006],
      [centerZ + 0.004, topY - 0.006],
      [centerZ - 0.002, topY - 0.028],
      [centerZ - 0.01, topY - 0.026],
    ],
    0.006,
    0.001,
    1,
  );
  batcher.add(bladeGeo, bladeMat);
}

/**
 * Adds a sleek machined barrel with dark recessed muzzle bore so barrels look hollow and real!
 */
export function addCrownedBarrel(
  batcher: WeaponMeshBatcher,
  barrelMat: THREE.Material,
  boreMat: THREE.Material,
  zStart: number,
  length: number,
  yCenter: number,
  rRear: number,
  rFront: number,
): void {
  const bGeo = new THREE.CylinderGeometry(rFront, rRear, length, 20);
  bGeo.rotateX(Math.PI * 0.5);
  bGeo.translate(0, yCenter, zStart + length * 0.5);
  batcher.add(bGeo, barrelMat);

  // Recessed black muzzle bore cap inside front face
  const boreGeo = new THREE.CylinderGeometry(rFront * 0.62, rFront * 0.62, 0.012, 14);
  boreGeo.rotateX(Math.PI * 0.5);
  boreGeo.translate(0, yCenter, zStart + length - 0.004);
  batcher.add(boreGeo, boreMat);
}

/**
 * Builds a sleek, minimal twin-cradle dark obsidian display stand grounded squarely at `y = 0`
 * inside `assetRoot` so rifles and heavy weapons present cleanly like an armory showcase.
 */
export function addWeaponArmoryStand(
  parent: THREE.Object3D,
  rearZ: number,
  frontZ: number,
  rearCradleY: number,
  frontCradleY: number,
  widthM: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const standGroup = new THREE.Group();
  standGroup.name = 'armory_display_stand';

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    roughness: 0.44,
    metalness: 0.72,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x9c8248,
    roughness: 0.36,
    metalness: 0.84,
  });
  disposables.push(baseMat, padMat);

  const railLen = Math.max(0.24, Math.abs(frontZ - rearZ) + 0.14);
  const centerZ = (rearZ + frontZ) * 0.5;
  const plinthGeo = new THREE.BoxGeometry(widthM, 0.012, railLen);
  const plinth = new THREE.Mesh(plinthGeo, baseMat);
  plinth.position.set(0, 0.006, centerZ);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  standGroup.add(plinth);
  disposables.push(plinthGeo);

  // Thin subtle brass bottom bevel rim (keeps full focus on the weapon)
  const stripeGeo = new THREE.BoxGeometry(widthM + 0.004, 0.0025, railLen + 0.004);
  const stripe = new THREE.Mesh(stripeGeo, padMat);
  stripe.position.set(0, 0.0015, centerZ);
  standGroup.add(stripe);
  disposables.push(stripeGeo);

  for (const [zPos, topY, label] of [
    [rearZ, rearCradleY, 'rear'],
    [frontZ, frontCradleY, 'front'],
  ] as const) {
    const h = Math.max(0.03, topY - 0.012);
    const postGeo = new THREE.CylinderGeometry(0.0055, 0.0065, h, 10);
    const post = new THREE.Mesh(postGeo, baseMat);
    post.position.set(0, 0.012 + h * 0.5, zPos);
    post.castShadow = true;
    post.receiveShadow = true;
    post.name = `stand_post_${label}`;
    standGroup.add(post);

    const yokeGeo = new THREE.BoxGeometry(0.036, 0.006, 0.018);
    const yoke = new THREE.Mesh(yokeGeo, padMat);
    yoke.position.set(0, topY + 0.001, zPos);
    standGroup.add(yoke);
    disposables.push(postGeo, yokeGeo);
  }

  parent.add(standGroup);
  return standGroup;
}
