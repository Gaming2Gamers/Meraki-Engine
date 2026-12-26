import * as THREE from 'three';
import { hash01, tileableFbm2D } from '../utils/hash';

export type MicroSurfaceKind =
  | 'machined_metal'
  | 'satin_polymer'
  | 'organic_fibrous'
  | 'mineral_ceramic';

interface CachedMicroSurfaceMaps {
  normalTex: THREE.Texture;
  roughnessTex: THREE.Texture;
}

const MICRO_MAP_SIZE = 256;
const ROUGHNESS_MEAN_COMPENSATION = 0.93;

const _surfaceCache = new Map<MicroSurfaceKind, CachedMicroSurfaceMaps>();
const _hslScratch = { h: 0, s: 0, l: 0 };

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function buildRgbaTexture(bytes: Uint8ClampedArray, size: number): THREE.Texture {
  const hasDomCanvas =
    typeof document !== 'undefined' && typeof document.createElement === 'function';
  let tex: THREE.Texture;
  if (hasDomCanvas) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      img.data.set(bytes);
      ctx.putImageData(img, 0, 0);
      tex = new THREE.CanvasTexture(canvas);
    } else {
      const dt = new THREE.DataTexture(
        new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength),
        size,
        size,
        THREE.RGBAFormat,
      );
      dt.generateMipmaps = true;
      dt.minFilter = THREE.LinearMipmapLinearFilter;
      dt.magFilter = THREE.LinearFilter;
      tex = dt;
    }
  } else {
    const dt = new THREE.DataTexture(
      new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      size,
      size,
      THREE.RGBAFormat,
    );
    dt.generateMipmaps = true;
    dt.minFilter = THREE.LinearMipmapLinearFilter;
    dt.magFilter = THREE.LinearFilter;
    tex = dt;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function getMicroSurfaceMaps(kind: MicroSurfaceKind): CachedMicroSurfaceMaps {
  const existing = _surfaceCache.get(kind);
  if (existing) return existing;

  const n = MICRO_MAP_SIZE;
  const heights = new Float32Array(n * n);

  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const idx = y * n + x;
      let h = 0.5;

      if (kind === 'machined_metal') {
        // Directional CNC anisotropic hairline brush + fine bead-blast micro-grain
        const streak = tileableFbm2D(u * 0.25, v, 18, 701, 2);
        const cross = tileableFbm2D(u, v, 6, 709, 2);
        const grain = (hash01(((y * 197 + (x >> 3)) & 0xffff) + 11, 719) - 0.5) * 0.06;
        h = 0.5 + (streak - 0.5) * 0.16 + (cross - 0.5) * 0.06 + grain;
      } else if (kind === 'satin_polymer') {
        // Injection-molded VDI-24 micro-stipple & fine satin mold texture
        const fbm = tileableFbm2D(u, v, 12, 811, 3);
        const stipple = (hash01(((y * 257 + x * 17) & 0xffff) + 29, 823) - 0.5) * 0.09;
        h = 0.5 + (fbm - 0.5) * 0.14 + stipple;
      } else if (kind === 'organic_fibrous') {
        // Elongated wood-pore / leather / woven biological cellular grain
        const fiber = tileableFbm2D(u * 0.45, v, 14, 907, 3);
        const pore = tileableFbm2D(u, v, 7, 919, 3);
        const weave = Math.sin(u * Math.PI * 36) * Math.sin(v * Math.PI * 36) * 0.028;
        h = 0.5 + (fiber - 0.5) * 0.22 + (pore - 0.5) * 0.1 + weave;
      } else {
        // Mineral / ceramic / stone / masonry crystalline micro-pitting
        const macro = tileableFbm2D(u, v, 8, 1013, 4);
        const grit = (hash01(((y * 313 + x * 37) & 0xffff) + 43, 1021) - 0.5) * 0.1;
        h = 0.5 + (macro - 0.5) * 0.24 + grit;
      }

      heights[idx] = Math.max(0, Math.min(1, h));
    }
  }

  const normalBytes = new Uint8ClampedArray(n * n * 4);
  const roughBytes = new Uint8ClampedArray(n * n * 4);

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % n) + n) % n;
    const wy = ((y % n) + n) % n;
    return heights[wy * n + wx];
  };

  const sobelGain = kind === 'machined_metal' ? 1.65 : kind === 'satin_polymer' ? 1.5 : 2.1;

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const idx = y * n + x;
      const p4 = idx * 4;

      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const c = heights[idx];
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * sobelGain;
      let ny = -dY * sobelGain;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      normalBytes[p4] = clampByte((nx * 0.5 + 0.5) * 255);
      normalBytes[p4 + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      normalBytes[p4 + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      normalBytes[p4 + 3] = 255;

      // Normalized [0.82..1.00] cavity-aware roughness multiplier (mean ~0.93)
      // so multiplying material.roughness preserves macroscopic finish while breaking up flat speculars
      const avgNeighbors = (tl + t + tr + l + r + bl + b + br) * 0.125;
      const cavity = Math.max(-0.25, Math.min(0.25, avgNeighbors - c));
      const mult = Math.max(0.82, Math.min(1.0, 0.92 + cavity * 0.45 + (0.5 - c) * 0.14));
      const rByte = clampByte(mult * 255);
      roughBytes[p4] = rByte;
      roughBytes[p4 + 1] = rByte;
      roughBytes[p4 + 2] = rByte;
      roughBytes[p4 + 3] = 255;
    }
  }

  const created: CachedMicroSurfaceMaps = {
    normalTex: buildRgbaTexture(normalBytes, n),
    roughnessTex: buildRgbaTexture(roughBytes, n),
  };
  _surfaceCache.set(kind, created);
  return created;
}

function classifyMaterialSurface(mat: THREE.MeshStandardMaterial): MicroSurfaceKind {
  if (mat.metalness >= 0.5) {
    return 'machined_metal';
  }
  const phys = mat instanceof THREE.MeshPhysicalMaterial ? mat : null;
  if ((phys && phys.sheen > 0.08) || mat.roughness >= 0.66) {
    mat.color.getHSL(_hslScratch);
    if (_hslScratch.s >= 0.1 && _hslScratch.h >= 0.02 && _hslScratch.h <= 0.46) {
      return 'organic_fibrous';
    }
    return 'mineral_ceramic';
  }
  return 'satin_polymer';
}

function hasDegenerateOrMissingUvs(geo: THREE.BufferGeometry): boolean {
  const uv = geo.getAttribute('uv');
  const pos = geo.getAttribute('position');
  if (!pos || pos.count < 3) return false;
  if (!uv) return true;
  const sampleCount = Math.min(uv.count, 48);
  const step = Math.max(1, Math.floor(uv.count / sampleCount));
  for (let i = 0; i < uv.count; i += step) {
    if (Math.abs(uv.getX(i)) > 1e-5 || Math.abs(uv.getY(i)) > 1e-5) {
      return false;
    }
  }
  return true;
}

function projectMeterScaleBoxUvs(geo: THREE.BufferGeometry, uvScale = 1.6): void {
  const posAttr = geo.getAttribute('position');
  if (!posAttr) return;
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const normAttr = geo.getAttribute('normal');
  const count = posAttr.count;
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    const nx = normAttr ? Math.abs(normAttr.getX(i)) : 0;
    const ny = normAttr ? Math.abs(normAttr.getY(i)) : 1;
    const nz = normAttr ? Math.abs(normAttr.getZ(i)) : 0;
    if (nx >= ny && nx >= nz) {
      uvs[i * 2] = pz * uvScale;
      uvs[i * 2 + 1] = py * uvScale;
    } else if (ny >= nz) {
      uvs[i * 2] = px * uvScale;
      uvs[i * 2 + 1] = pz * uvScale;
    } else {
      uvs[i * 2] = px * uvScale;
      uvs[i * 2 + 1] = py * uvScale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'bumpMap',
  'alphaMap',
] as const;

function sanitizeMaterialUndefinedMaps(mat: THREE.Material): void {
  const rec = mat as unknown as Record<string, unknown>;
  for (const key of TEXTURE_SLOTS) {
    if (key in rec && rec[key] === undefined) {
      rec[key] = null;
    }
  }
}

function enhanceSinglePbrMaterialInPlace(mat: THREE.Material): void {
  sanitizeMaterialUndefinedMaps(mat);

  if (!(mat instanceof THREE.MeshStandardMaterial)) return;
  if (mat.userData?.__merakiHyperReal === true) return;
  if (mat.wireframe) return;

  // Preserve pure self-illuminated LEDs/screens (non-black emissive color!) and delicate translucent glass/liquids/FX
  const emissiveLum = mat.emissive.r + mat.emissive.g + mat.emissive.b;
  if (emissiveLum > 0.15 && mat.emissiveIntensity >= 0.85 && !mat.map) {
    mat.userData = { ...mat.userData, __merakiHyperReal: true };
    return;
  }
  if (mat.transparent && mat.opacity < 0.88) {
    mat.userData = { ...mat.userData, __merakiHyperReal: true };
    return;
  }
  if (mat instanceof THREE.MeshPhysicalMaterial && mat.transmission > 0.15) {
    mat.userData = { ...mat.userData, __merakiHyperReal: true };
    return;
  }

  const kind = classifyMaterialSurface(mat);
  const maps = getMicroSurfaceMaps(kind);
  let mutated = false;

  if (!mat.normalMap && !mat.bumpMap) {
    mat.normalMap = maps.normalTex;
    let ns = 0.08;
    if (mat.roughness < 0.14) {
      ns = 0.032;
    } else if (kind === 'machined_metal') {
      ns = 0.062 + mat.roughness * 0.11;
    } else if (kind === 'satin_polymer') {
      ns = 0.052 + mat.roughness * 0.1;
    } else {
      ns = 0.105 + mat.roughness * 0.1;
    }
    mat.normalScale.set(Number(ns.toFixed(4)), Number(ns.toFixed(4)));
    mutated = true;
  }

  if (!mat.roughnessMap && mat.roughness >= 0.08 && mat.roughness <= 0.96) {
    mat.roughnessMap = maps.roughnessTex;
    mat.roughness = Math.min(1.0, Number((mat.roughness / ROUGHNESS_MEAN_COMPENSATION).toFixed(4)));
    mutated = true;
  }

  if (mat.envMapIntensity === 1) {
    if (mat.metalness >= 0.58) {
      mat.envMapIntensity = 1.22;
      mutated = true;
    } else if (mat.roughness <= 0.45) {
      mat.envMapIntensity = 1.12;
      mutated = true;
    }
  }

  if (mat instanceof THREE.MeshPhysicalMaterial) {
    if (mat.metalness >= 0.62 && mat.roughness >= 0.11 && mat.roughness <= 0.56 && mat.anisotropy === 0) {
      mat.anisotropy = 0.48;
      mutated = true;
    } else if (
      mat.metalness <= 0.15 &&
      mat.roughness >= 0.18 &&
      mat.roughness <= 0.48 &&
      mat.clearcoat === 0 &&
      mat.sheen === 0 &&
      mat.transmission === 0
    ) {
      mat.clearcoat = 0.12;
      mat.clearcoatRoughness = Math.min(0.65, Number((mat.roughness * 0.85).toFixed(3)));
      mutated = true;
    } else if (
      mat.metalness <= 0.08 &&
      mat.roughness >= 0.72 &&
      mat.sheen === 0 &&
      mat.clearcoat === 0 &&
      mat.transmission === 0
    ) {
      mat.sheen = 0.18;
      mat.sheenRoughness = 0.75;
      mat.sheenColor = mat.color.clone().lerp(new THREE.Color(0xffffff), 0.35);
      mutated = true;
    }
  }

  mat.userData = { ...mat.userData, __merakiHyperReal: true, __merakiSurfaceKind: kind };
  if (mutated) {
    mat.needsUpdate = true;
  }
}

/**
 * In-place universal PBR surface enhancer applied to every generated asset in the library:
 * - Preserves exact material object references (zero extra draw calls, zero broken animation closures)
 * - Synthesizes meter-scale box-projected UVs on raw geometries that lacked UVs
 * - Binds cached 256x256 3x3 Sobel micro-normal & cavity-aware micro-roughness maps across metals,
 *   polymers, woods/organics, and masonry/ceramics (100% WebGPU Stage-06 & headless-Node safe)
 */
export function enhanceAssetPbrRealism(root: THREE.Object3D): void {
  const checkedGeos = new Set<THREE.BufferGeometry>();

  root.traverse((obj) => {
    if (
      obj.userData?.isHitProxy === true ||
      obj.userData?.isDialProxy === true ||
      obj.name.includes('HitProxy')
    ) {
      return;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    if (!checkedGeos.has(mesh.geometry)) {
      checkedGeos.add(mesh.geometry);
      const hasCustomColorOrEmissiveMap = mats.some((m) => {
        const std = m as THREE.MeshStandardMaterial;
        return Boolean(std.map || std.emissiveMap || std.alphaMap);
      });
      if (!hasCustomColorOrEmissiveMap && hasDegenerateOrMissingUvs(mesh.geometry)) {
        projectMeterScaleBoxUvs(mesh.geometry);
      }
      const needsUv2 = mats.some((m) => Boolean((m as THREE.MeshStandardMaterial).aoMap));
      if (needsUv2 && !mesh.geometry.getAttribute('uv2') && mesh.geometry.getAttribute('uv')) {
        mesh.geometry.setAttribute('uv2', mesh.geometry.getAttribute('uv'));
      }
    }

    for (const mat of mats) {
      if (mat) {
        enhanceSinglePbrMaterialInPlace(mat);
      }
    }
  });
}
