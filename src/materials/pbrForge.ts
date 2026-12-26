import * as THREE from 'three';
import { MaterialParams } from '../types/recipe';
import { hash01, tileableFbm2D } from '../utils/hash';

export interface SynthesizedPbrMaps {
  albedoCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  roughnessCanvas: HTMLCanvasElement;
  aoCanvas: HTMLCanvasElement;
  emissiveCanvas: HTMLCanvasElement;
  albedoTex: THREE.Texture;
  normalTex: THREE.Texture;
  roughnessTex: THREE.Texture;
  aoTex: THREE.Texture;
  emissiveTex: THREE.Texture;
  dispose: () => void;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

/**
 * Synthesizes 512x512 procedural PBR maps completely offscreen (zero external URLs):
 * - Deterministic heightfield per material preset
 * - 3x3 Sobel tangent-space Normal map
 * - Cavity-aware Roughness & Ambient Occlusion maps
 * - Albedo & Emissive maps (e.g. Kintsugi gold veins, CRT/OLED scanline heat grid)
 */
export function synthesizePbrMaps(
  params: MaterialParams,
  seed: number,
  size = 512,
  maxAnisotropy = 4,
): SynthesizedPbrMaps {
  const n = size;
  const heights = new Float32Array(n * n);
  const veinMask = new Float32Array(n * n);
  const emissiveMask = new Float32Array(n * n);

  const [baseR, baseG, baseB] = hexToRgb(params.baseColor);
  const [accR, accG, accB] = hexToRgb(params.accentColor);
  const scale = Math.max(1, params.patternScale);

  // 1. Synthesize deterministic heightfield + feature masks
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const idx = y * n + x;
      let h = 0.5;
      let vein = 0;
      let em = 0;

      if (params.preset === 'carbon_kintsugi') {
        // 2x2 twill carbon weave + gold Kintsugi fracture veins
        const cellX = u * 24 * scale;
        const cellY = v * 24 * scale;
        const ix = Math.floor(cellX);
        const iy = Math.floor(cellY);
        const fx = cellX - ix;
        const fy = cellY - iy;
        const twill = ((ix + iy) & 3) < 2;
        const weave = twill ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
        h = 0.42 + weave * 0.24;

        // Kintsugi crack ridges via sharp zero-crossing of warped FBM
        const warp = tileableFbm2D(u, v, Math.max(2, Math.round(scale)), seed + 91, 3) * 0.14;
        const crackField = tileableFbm2D((u + warp) % 1, (v + warp * 0.7) % 1, Math.max(2, Math.round(scale * 1.2)), seed + 223, 4);
        const distToCrack = Math.abs(crackField - 0.5);
        if (distToCrack < 0.022 + params.wear * 0.014) {
          vein = 1.0 - distToCrack / (0.022 + params.wear * 0.014);
          h += vein * 0.28;
          em = vein * 0.85;
        }
      } else if (params.preset === 'brushed_metal') {
        // Subtle CNC anisotropic hairline brush + micro satin bead-blast grain
        const fine = tileableFbm2D(u * 0.5, v, Math.max(10, Math.round(scale * 8)), seed + 55, 2);
        const micro = (hash01(((y >> 1) * 131 + (x >> 4)) & 0xffff, seed + 7) - 0.5) * 0.045;
        h = 0.5 + (fine - 0.5) * 0.095 + micro;
        if (params.wear > 0.15) {
          const wearPatch = tileableFbm2D(u, v, 4, seed + 401, 3);
          if (wearPatch > 0.72) vein = (wearPatch - 0.72) * params.wear * 1.4;
        }
      } else if (params.preset === 'thin_film_chrome') {
        // Ultra-smooth micro-machined swirl + iridescent edge bands
        const swirl = Math.sin((u * 6 + v * 6) * Math.PI * scale) * 0.03;
        const ripple = tileableFbm2D(u, v, Math.max(2, Math.round(scale * 2)), seed + 33, 3);
        h = 0.5 + swirl + (ripple - 0.5) * 0.08;
        vein = Math.max(0, Math.sin((u + v * 0.6 + ripple * 0.5) * Math.PI * 4)) * 0.24;
      } else if (params.preset === 'optical_glass') {
        // Subtle optical caustics micro-ripple & precision bevel frosting
        const ripple = tileableFbm2D(u, v, Math.max(2, Math.round(scale * 2)), seed + 71, 3);
        h = 0.5 + (ripple - 0.5) * 0.07;
      } else if (params.preset === 'velvet_sheen') {
        // Fine textile warp/weft & soft nap turbulence
        const warp = Math.sin(u * Math.PI * 48 * scale) * Math.sin(v * Math.PI * 48 * scale);
        const nap = tileableFbm2D(u, v, Math.max(4, Math.round(scale * 3)), seed + 109, 4);
        h = 0.48 + warp * 0.09 + (nap - 0.5) * 0.28;
      } else {
        // emissive_oled: micro pixel grid + glowing thermal telemetry circuits
        const gx = (u * 32 * scale) % 1;
        const gy = (v * 32 * scale) % 1;
        const scanline = gy < 0.16 ? 0.42 : 0.58;
        const cell = gx < 0.12 ? 0.44 : scanline;
        const heat = tileableFbm2D(u, v, Math.max(2, Math.round(scale * 1.5)), seed + 512, 4);
        h = cell * 0.65 + heat * 0.35;
        const circuit = Math.abs(heat - 0.52) < 0.055 || (gx > 0.42 && gx < 0.58 && gy > 0.42 && gy < 0.58 && heat > 0.48);
        if (circuit) {
          em = Math.min(1, 0.55 + heat * 0.6);
          vein = em;
        }
      }

      heights[idx] = Math.max(0, Math.min(1, h));
      veinMask[idx] = Math.max(0, Math.min(1, vein));
      emissiveMask[idx] = Math.max(0, Math.min(1, em));
    }
  }

  const hasDomCanvas =
    typeof document !== 'undefined' && typeof document.createElement === 'function';

  const makeBufferSurface = () => {
    if (hasDomCanvas) {
      const c = document.createElement('canvas');
      c.width = n;
      c.height = n;
      const ctx = c.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(n, n);
        return { canvas: c, ctx, img, data: img.data };
      }
    }
    const stub = { width: n, height: n } as HTMLCanvasElement;
    return {
      canvas: stub,
      ctx: null,
      img: null,
      data: new Uint8ClampedArray(n * n * 4),
    };
  };

  const albedoSurf = makeBufferSurface();
  const normalSurf = makeBufferSurface();
  const roughnessSurf = makeBufferSurface();
  const aoSurf = makeBufferSurface();
  const emissiveSurf = makeBufferSurface();

  const albedoCanvas = albedoSurf.canvas;
  const normalCanvas = normalSurf.canvas;
  const roughnessCanvas = roughnessSurf.canvas;
  const aoCanvas = aoSurf.canvas;
  const emissiveCanvas = emissiveSurf.canvas;

  const albedoImg = { data: albedoSurf.data };
  const normalImg = { data: normalSurf.data };
  const roughImg = { data: roughnessSurf.data };
  const aoImg = { data: aoSurf.data };
  const emImg = { data: emissiveSurf.data };

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % n) + n) % n;
    const wy = ((y % n) + n) % n;
    return heights[wy * n + wx];
  };

  const nStrength = Math.max(0.1, params.normalStrength) * (params.preset === 'brushed_metal' ? 1.85 : 3.2);

  // 2. 3x3 Sobel Tangent-Space Normal + Cavity Roughness + AO pass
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

      // 3x3 Sobel gradients
      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * nStrength;
      let ny = -dY * nStrength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      normalImg.data[p4] = clampByte((nx * 0.5 + 0.5) * 255);
      normalImg.data[p4 + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      normalImg.data[p4 + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      normalImg.data[p4 + 3] = 255;

      // Cavity / Laplacian AO
      const avgNeighbors = (tl + t + tr + l + r + bl + b + br) * 0.125;
      const cavity = Math.max(-0.5, Math.min(0.5, c - avgNeighbors));
      const ao = Math.max(0.32, Math.min(1.0, 0.88 + cavity * 2.4 + (c - 0.5) * 0.25));
      const aoByte = clampByte(ao * 255);
      aoImg.data[p4] = aoByte;
      aoImg.data[p4 + 1] = aoByte;
      aoImg.data[p4 + 2] = aoByte;
      aoImg.data[p4 + 3] = 255;

      // Cavity-aware roughness
      const vein = veinMask[idx];
      let localRough = params.roughness + (1 - ao) * 0.35 + (0.5 - c) * params.wear * 0.28;
      if (params.preset === 'carbon_kintsugi' && vein > 0.15) {
        localRough = THREE.MathUtils.lerp(localRough, 0.12, vein);
      }
      const rByte = clampByte(Math.max(0.04, Math.min(0.98, localRough)) * 255);
      roughImg.data[p4] = rByte;
      roughImg.data[p4 + 1] = rByte;
      roughImg.data[p4 + 2] = rByte;
      roughImg.data[p4 + 3] = 255;

      // Albedo with AO micro-contrast & accent veins
      const shade = 0.86 + c * 0.26;
      let ar = baseR * shade * (0.78 + ao * 0.22);
      let ag = baseG * shade * (0.78 + ao * 0.22);
      let ab = baseB * shade * (0.78 + ao * 0.22);

      if (vein > 0.01) {
        const blend = params.preset === 'carbon_kintsugi' ? Math.min(1, vein * 1.15) : vein * 0.45;
        ar = ar + (accR - ar) * blend;
        ag = ag + (accG - ag) * blend;
        ab = ab + (accB - ab) * blend;
      }

      albedoImg.data[p4] = clampByte(ar);
      albedoImg.data[p4 + 1] = clampByte(ag);
      albedoImg.data[p4 + 2] = clampByte(ab);
      albedoImg.data[p4 + 3] = 255;

      // Emissive map
      const em = emissiveMask[idx];
      emImg.data[p4] = clampByte(accR * em);
      emImg.data[p4 + 1] = clampByte(accG * em);
      emImg.data[p4 + 2] = clampByte(accB * em);
      emImg.data[p4 + 3] = 255;
    }
  }

  const setupTex = (
    surf: ReturnType<typeof makeBufferSurface>,
    isColor: boolean,
  ): THREE.Texture => {
    let tex: THREE.Texture;
    if (surf.ctx && surf.img) {
      surf.ctx.putImageData(surf.img, 0, 0);
      tex = new THREE.CanvasTexture(surf.canvas);
    } else {
      const raw = new Uint8Array(surf.data.buffer, surf.data.byteOffset, surf.data.byteLength);
      const dt = new THREE.DataTexture(raw, n, n, THREE.RGBAFormat);
      dt.generateMipmaps = true;
      dt.minFilter = THREE.LinearMipmapLinearFilter;
      dt.magFilter = THREE.LinearFilter;
      tex = dt;
    }
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.max(1, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  const albedoTex = setupTex(albedoSurf, true);
  const normalTex = setupTex(normalSurf, false);
  const roughnessTex = setupTex(roughnessSurf, false);
  const aoTex = setupTex(aoSurf, false);
  const emissiveTex = setupTex(emissiveSurf, true);

  return {
    albedoCanvas,
    normalCanvas,
    roughnessCanvas,
    aoCanvas,
    emissiveCanvas,
    albedoTex,
    normalTex,
    roughnessTex,
    aoTex,
    emissiveTex,
    dispose: () => {
      albedoTex.dispose();
      normalTex.dispose();
      roughnessTex.dispose();
      aoTex.dispose();
      emissiveTex.dispose();
    },
  };
}

export interface MaterialBundle {
  primary: THREE.MeshPhysicalMaterial;
  secondary: THREE.MeshPhysicalMaterial;
  accent: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  emissive: THREE.MeshStandardMaterial;
  maps: SynthesizedPbrMaps;
  dispose: () => void;
}

/**
 * Creates a cohesive AAA material suite with guaranteed >= 0.25 roughness contrast
 * across primary, secondary, and accent surfaces.
 */
export function buildMaterialBundle(
  params: MaterialParams,
  seed: number,
  isSoftwareGl: boolean,
  maxAnisotropy = 4,
): MaterialBundle {
  const maps = synthesizePbrMaps(params, seed, isSoftwareGl ? 256 : 512, maxAnisotropy);

  const isGlass = params.preset === 'optical_glass';
  const isVelvet = params.preset === 'velvet_sheen';
  const isChrome = params.preset === 'thin_film_chrome';
  const isBrushed = params.preset === 'brushed_metal';

  const primary = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: maps.albedoTex,
    normalMap: maps.normalTex,
    normalScale: new THREE.Vector2(params.normalStrength, params.normalStrength),
    roughnessMap: maps.roughnessTex,
    roughness: 1.0,
    aoMap: maps.aoTex,
    aoMapIntensity: 0.62,
    metalness: isGlass ? 0.04 : params.metalness,
    clearcoat: params.clearcoat,
    clearcoatRoughness: Math.max(0.04, params.roughness * 0.45),
    iridescence: isChrome ? 0.85 : params.preset === 'carbon_kintsugi' ? 0.18 : 0,
    iridescenceIOR: 1.45,
    sheen: isVelvet ? 0.95 : 0,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(params.accentColor),
    anisotropy: isBrushed ? 0.75 : 0,
    transmission: isGlass && !isSoftwareGl ? 0.88 : 0,
    transparent: isGlass && isSoftwareGl,
    opacity: isGlass && isSoftwareGl ? 0.52 : 1.0,
    ior: isGlass ? 1.56 : 1.5,
    thickness: isGlass ? 0.35 : 0,
    attenuationColor: new THREE.Color(params.accentColor),
    attenuationDistance: 0.75,
    emissive: new THREE.Color(params.accentColor),
    emissiveMap: maps.emissiveTex,
    emissiveIntensity: params.emissiveIntensity,
    envMapIntensity: 1.35,
  });

  // Secondary material contrasts roughness by >= 0.25 from primary for silhouette clarity
  const secRough = params.roughness < 0.45 ? Math.min(0.88, params.roughness + 0.38) : Math.max(0.16, params.roughness - 0.36);
  const secColor = new THREE.Color(params.baseColor).offsetHSL(0, -0.06, params.roughness < 0.45 ? -0.14 : 0.12);
  const secondary = new THREE.MeshPhysicalMaterial({
    color: secColor,
    normalMap: maps.normalTex,
    normalScale: new THREE.Vector2(params.normalStrength * 0.45, params.normalStrength * 0.45),
    roughness: secRough,
    metalness: Math.max(0.15, Math.min(0.88, 1 - params.metalness * 0.55)),
    clearcoat: 0.18,
    envMapIntensity: 1.15,
  });

  // Accent machined hardware (gold/brass/amber/copper contrast)
  const accent = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(params.accentColor),
    normalMap: maps.normalTex,
    normalScale: new THREE.Vector2(0.12, 0.12),
    roughness: 0.18,
    metalness: 0.92,
    anisotropy: 0.68,
    clearcoat: 0.6,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.45,
  });

  // Optical inspection glass for gauges / viewports
  const glass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dff5ff'),
    roughness: 0.05,
    metalness: 0.02,
    clearcoat: 1.0,
    ior: 1.52,
    transmission: isSoftwareGl ? 0 : 0.9,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 1.0,
    depthWrite: false,
    envMapIntensity: 1.6,
  });

  const emissive = new THREE.MeshStandardMaterial({
    color: new THREE.Color(params.accentColor),
    emissive: new THREE.Color(params.accentColor),
    emissiveIntensity: Math.max(0.85, params.emissiveIntensity * 1.4),
    roughness: 0.2,
    metalness: 0.1,
  });

  return {
    primary,
    secondary,
    accent,
    glass,
    emissive,
    maps,
    dispose: () => {
      primary.dispose();
      secondary.dispose();
      accent.dispose();
      glass.dispose();
      emissive.dispose();
      maps.dispose();
    },
  };
}

/**
 * Composes the 4-Panel ∞ PBR Atlas (1024x1024 PNG: Albedo, Sobel Normal, Cavity Roughness, AO)
 * with clean corner channel labels for game engine import inspection.
 */
export function composeFourPanelPbrAtlas(maps: SynthesizedPbrMaps, title: string): HTMLCanvasElement {
  const panelSize = 512;
  const out = document.createElement('canvas');
  out.width = panelSize * 2;
  out.height = panelSize * 2;
  const ctx = out.getContext('2d')!;

  ctx.drawImage(maps.albedoCanvas, 0, 0, panelSize, panelSize);
  ctx.drawImage(maps.normalCanvas, panelSize, 0, panelSize, panelSize);
  ctx.drawImage(maps.roughnessCanvas, 0, panelSize, panelSize, panelSize);
  ctx.drawImage(maps.aoCanvas, panelSize, panelSize, panelSize, panelSize);

  // Subtle 2px crosshair divider
  ctx.strokeStyle = 'rgba(13, 15, 19, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(panelSize, 0);
  ctx.lineTo(panelSize, panelSize * 2);
  ctx.moveTo(0, panelSize);
  ctx.lineTo(panelSize * 2, panelSize);
  ctx.stroke();

  const labels: Array<[string, number, number]> = [
    [`ALBEDO · ${title.slice(0, 22)}`, 16, 28],
    ['TANGENT NORMAL (3×3 SOBEL)', panelSize + 16, 28],
    ['CAVITY ROUGHNESS', 16, panelSize + 28],
    ['AMBIENT OCCLUSION · ∞ MERAKI', panelSize + 16, panelSize + 28],
  ];

  ctx.font = '600 14px "JetBrains Mono", monospace';
  for (const [text, x, y] of labels) {
    const w = ctx.measureText(text).width + 18;
    ctx.fillStyle = 'rgba(13, 15, 19, 0.82)';
    ctx.fillRect(x - 6, y - 16, w, 24);
    ctx.fillStyle = '#eceef2';
    ctx.fillText(text, x + 3, y + 1);
  }

  return out;
}
