import * as THREE from 'three';
import {
  getSpatialRealitySpec,
  quantizeHexToRobloxBrickColor,
  SpatialRealitySpec,
} from '../config/spatialRealities';
import {
  SpatialEnclosureMode,
  SpatialRealityId,
  SpatialRealitySelection,
} from '../types/recipe';
import { StudioRig } from './lookdev';

interface OutlineBinding {
  source: THREE.Mesh;
  outline: THREE.Mesh;
}

const NOOP_RAYCAST = () => {};

function disableRaycastTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    obj.raycast = NOOP_RAYCAST;
  });
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const inst = obj as THREE.InstancedMesh;
    if (inst.isInstancedMesh && typeof inst.dispose === 'function') {
      inst.dispose();
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh || (obj as THREE.LineSegments).isLineSegments) {
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        });
      } else if (mat && !disposedMats.has(mat)) {
        disposedMats.add(mat);
        mat.dispose();
      }
    }
  });
}

/**
 * Generates a crisp 16×16 procedural pixel-art CanvasTexture with NearestFilter (zero blur).
 */
function createPixel16Texture(
  drawFn: (ctx: CanvasRenderingContext2D) => void,
  repeat = 1,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  drawFn(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMinecraftAssetPixelOverlayTexture(): THREE.CanvasTexture {
  return createPixel16Texture((ctx) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        // Deterministic 16x16 pixel variation (no Math.random)
        const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        const v = 212 + (h % 40);
        const border = x === 0 || y === 0 ? -18 : x === 15 || y === 15 ? -10 : 0;
        const c = Math.max(175, Math.min(255, v + border));
        ctx.fillStyle = `rgb(${c},${c},${c})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }, 3);
}

function createMinecraftGrassTexture(): THREE.CanvasTexture {
  return createPixel16Texture((ctx) => {
    const palette = ['#5b9b3a', '#4f8c31', '#67a944', '#467e2b', '#74b54f'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const idx = (((x * 37 + y * 91) ^ (x * y + 13)) >>> 0) % palette.length;
        ctx.fillStyle = palette[idx];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }, 1);
}

function createMinecraftDiamondOreTexture(): THREE.CanvasTexture {
  return createPixel16Texture((ctx) => {
    const stone = ['#7d7d7d', '#707070', '#8a8a8a', '#686868'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const idx = (((x * 29 + y * 61) ^ (x * 7)) >>> 0) % stone.length;
        ctx.fillStyle = stone[idx];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    const gems: Array<[number, number]> = [
      [3, 4], [4, 4], [4, 5],
      [10, 3], [11, 3], [11, 4],
      [6, 10], [7, 10], [7, 11], [8, 11],
      [12, 12], [13, 12],
    ];
    for (const [gx, gy] of gems) {
      ctx.fillStyle = (gx + gy) % 2 === 0 ? '#4aedec' : '#25c4c7';
      ctx.fillRect(gx, gy, 1, 1);
    }
  }, 1);
}

function createMinecraftTntTexture(): THREE.CanvasTexture {
  return createPixel16Texture((ctx) => {
    ctx.fillStyle = '#cc2e22';
    ctx.fillRect(0, 0, 16, 16);
    for (let x = 0; x < 16; x += 2) {
      ctx.fillStyle = x % 4 === 0 ? '#b22319' : '#db3a2d';
      ctx.fillRect(x, 0, 1, 16);
    }
    ctx.fillStyle = '#ececec';
    ctx.fillRect(0, 5, 16, 6);
    ctx.fillStyle = '#181818';
    // T N T pixel glyphs
    ctx.fillRect(1, 6, 3, 1); ctx.fillRect(2, 7, 1, 3);
    ctx.fillRect(6, 6, 1, 4); ctx.fillRect(7, 7, 1, 1); ctx.fillRect(8, 8, 1, 1); ctx.fillRect(9, 6, 1, 4);
    ctx.fillRect(12, 6, 3, 1); ctx.fillRect(13, 7, 1, 3);
  }, 1);
}

function createRobloxStudBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const cell = size / 4;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = (col + 0.5) * cell;
      const cy = (row + 0.5) * cell;
      const r = cell * 0.31;
      const grad = ctx.createRadialGradient(cx - 1.5, cy - 1.5, r * 0.2, cx, cy, r);
      grad.addColorStop(0.0, '#d8d8d8');
      grad.addColorStop(0.75, '#b8b8b8');
      grad.addColorStop(1.0, '#606060');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

function createHexWallTexture(accentHex: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Subtle vertical energy wash
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, `${accentHex}08`);
  grad.addColorStop(0.5, `${accentHex}24`);
  grad.addColorStop(1.0, `${accentHex}42`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Hexagonal honeycomb lattice
  ctx.strokeStyle = `${accentHex}cc`;
  ctx.lineWidth = 2;
  const r = 22;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSynthwaveGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0e0620';
  ctx.fillRect(0, 0, size, size);

  // Magenta & Cyan XZ synthwave grid
  const step = 32;
  for (let i = 0; i <= size; i += step) {
    const major = i % 128 === 0;
    ctx.strokeStyle = major ? 'rgba(0, 240, 255, 0.85)' : 'rgba(255, 43, 214, 0.45)';
    ctx.lineWidth = major ? 2.5 : 1.25;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Concentric neon contour rings around center
  const cx = size / 2;
  const cy = size / 2;
  for (let r = 64; r <= 230; r += 56) {
    ctx.strokeStyle = r % 112 === 0 ? 'rgba(0, 240, 255, 0.55)' : 'rgba(255, 43, 214, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCyberMatrixGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#050912';
  ctx.fillRect(0, 0, size, size);

  const step = 32;
  for (let i = 0; i <= size; i += step) {
    const isGold = i % 128 === 0;
    ctx.strokeStyle = isGold ? 'rgba(255, 215, 0, 0.55)' : 'rgba(0, 149, 255, 0.52)';
    ctx.lineWidth = isGold ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared vertex shader snippet supporting both regular Mesh and InstancedMesh!
 */
const INSTANCING_VERTEX_HEADER = `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 localPos = vec4(position, 1.0);
    vec3 localNormal = normal;
    #ifdef USE_INSTANCING
      localPos = instanceMatrix * localPos;
      localNormal = mat3(instanceMatrix) * localNormal;
    #endif
    vec4 worldPos = modelMatrix * localPos;
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNormal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const sampledMapColorCache = new WeakMap<THREE.Texture, THREE.Color>();

/**
 * Samples a representative linear color from a Canvas/Image albedo map so Minecraft & Roblox
 * material quantization preserves real asset colors even when orig.color is #ffffff.
 */
function sampleRepresentativeTextureColor(tex: THREE.Texture | null): THREE.Color | null {
  if (!tex || !tex.image) return null;
  const cached = sampledMapColorCache.get(tex);
  if (cached) return cached.clone();

  try {
    const img = tex.image as HTMLCanvasElement | HTMLImageElement | ImageBitmap;
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img as CanvasImageSource, 0, 0, 8, 8);
    const data = ctx.getImageData(0, 0, 8, 8).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 20) continue;
      rSum += data[i];
      gSum += data[i + 1];
      bSum += data[i + 2];
      count++;
    }
    if (count === 0) return null;
    const col = new THREE.Color().setRGB(
      rSum / (count * 255),
      gSum / (count * 255),
      bSum / (count * 255),
      THREE.SRGBColorSpace,
    );
    sampledMapColorCache.set(tex, col);
    return col.clone();
  } catch {
    return null;
  }
}

function extractBaseColorAndMap(orig: THREE.Material): {
  color: THREE.Color;
  sampledColor: THREE.Color;
  map: THREE.Texture | null;
  roughness: number;
  metalness: number;
  transparent: boolean;
  opacity: number;
  side: THREE.Side;
} {
  const std = orig as THREE.MeshStandardMaterial;
  const color = std.color ? std.color.clone() : new THREE.Color(0xcbd2dc);
  const map = std.map ?? null;
  const mapSample = sampleRepresentativeTextureColor(map);
  const sampledColor = mapSample ? color.clone().multiply(mapSample) : color.clone();
  const roughness = typeof std.roughness === 'number' ? std.roughness : 0.45;
  const metalness = typeof std.metalness === 'number' ? std.metalness : 0.25;
  const transparent = Boolean(orig.transparent);
  const opacity = typeof orig.opacity === 'number' ? orig.opacity : 1.0;
  const side = orig.side ?? THREE.FrontSide;
  return { color, sampledColor, map, roughness, metalness, transparent, opacity, side };
}

function createAnimeToonMaterial(orig: THREE.Material): THREE.ShaderMaterial {
  const { color, map, transparent, opacity, side } = extractBaseColorAndMap(orig);
  return new THREE.ShaderMaterial({
    transparent,
    side,
    uniforms: {
      uColor: { value: color },
      uMap: { value: map },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uOpacity: { value: opacity },
      uLightDir: { value: new THREE.Vector3(0.55, 0.72, 0.45).normalize() },
    },
    vertexShader: INSTANCING_VERTEX_HEADER,
    fragmentShader: `
      uniform vec3 uColor;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uOpacity;
      uniform vec3 uLightDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec3 base = uColor;
        if (uHasMap > 0.5) {
          base *= texture2D(uMap, vUv).rgb;
        }
        // Lift & saturate cleanly in linear space for crisp Studio Ghibli / Anime cel tones
        float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
        base = mix(vec3(lum), base, 1.32);
        base = max(base, vec3(0.035, 0.04, 0.075));

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);
        float ndl = dot(N, L) * 0.5 + 0.5;

        // 3-band stepped cel shading with cool indigo shadow shift
        vec3 shadowCol = mix(base * 0.52, vec3(0.11, 0.14, 0.42), 0.42);
        vec3 midCol = base * 1.08;
        vec3 litCol = min(base * 1.48 + vec3(0.04, 0.035, 0.03), vec3(1.15));

        vec3 col = ndl < 0.44 ? shadowCol : (ndl < 0.74 ? midCol : litCol);

        // Crisp stepped anime specular chip
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 28.0);
        col += step(0.42, spec) * vec3(0.36, 0.38, 0.44);

        // Dual sakura pink + electric cyan Fresnel rim kickers
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
        float rimMask = smoothstep(0.32, 0.56, fresnel);
        vec3 rimTint = N.y >= 0.1 ? vec3(1.0, 0.44, 0.76) : vec3(0.16, 0.9, 1.0);
        col += rimTint * rimMask * 0.78;

        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createCyber2080Material(orig: THREE.Material): THREE.ShaderMaterial {
  const { sampledColor, transparent, opacity, side } = extractBaseColorAndMap(orig);
  return new THREE.ShaderMaterial({
    transparent,
    side,
    uniforms: {
      uColor: { value: sampledColor },
      uOpacity: { value: opacity },
      uLightDir: { value: new THREE.Vector3(-0.35, 0.75, 0.55).normalize() },
    },
    vertexShader: INSTANCING_VERTEX_HEADER,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform vec3 uLightDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndl = max(dot(N, normalize(uLightDir)), 0.0);

        // Obsidian armor substrate retaining a subtle hint of original albedo
        vec3 obsidian = mix(vec3(0.015, 0.025, 0.055), uColor * 0.16, 0.3);
        vec3 col = obsidian * (0.7 + 0.8 * ndl);

        // #0095ff Cyan world-space topographic scan lines & matrix grid
        float topoY = abs(fract(vWorldPos.y * 12.0) - 0.5);
        float gridX = abs(fract(vWorldPos.x * 8.0) - 0.5);
        float gridZ = abs(fract(vWorldPos.z * 8.0) - 0.5);
        float topoLine = 1.0 - smoothstep(0.0, 0.055, topoY);
        float matrixGrid = (1.0 - smoothstep(0.0, 0.035, min(gridX, gridZ))) * 0.42;
        vec3 cyanGlow = vec3(0.0, 0.45, 1.0);
        col += cyanGlow * max(topoLine * 0.95, matrixGrid);

        // #ffd700 Gold Kintsugi seam & grazing bevel edge highlight
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);
        float crease = 1.0 - smoothstep(0.0, 0.045, abs(fract((vWorldPos.x + vWorldPos.y * 1.4 - vWorldPos.z) * 4.5) - 0.5));
        float kintsugi = max(smoothstep(0.42, 0.78, fresnel), crease * fresnel * 1.5);
        vec3 goldKintsugi = vec3(1.0, 0.72, 0.02);
        col += goldKintsugi * kintsugi * 1.25;

        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createComicHalftoneMaterial(orig: THREE.Material): THREE.ShaderMaterial {
  const { color, map, transparent, opacity, side } = extractBaseColorAndMap(orig);
  return new THREE.ShaderMaterial({
    transparent,
    side,
    uniforms: {
      uColor: { value: color },
      uMap: { value: map },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uOpacity: { value: opacity },
      uLightDir: { value: new THREE.Vector3(0.55, 0.72, 0.45).normalize() },
    },
    vertexShader: INSTANCING_VERTEX_HEADER,
    fragmentShader: `
      uniform vec3 uColor;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uOpacity;
      uniform vec3 uLightDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec3 base = uColor;
        if (uHasMap > 0.5) {
          base *= texture2D(uMap, vUv).rgb;
        }
        // Punchy Spider-Verse CMYK posterization in sRGB-like space
        vec3 srgbBase = pow(max(base, vec3(0.02)), vec3(1.0 / 2.2));
        float lum = dot(srgbBase, vec3(0.299, 0.587, 0.114));
        srgbBase = mix(vec3(lum), srgbBase, 1.42);
        srgbBase = floor(clamp(srgbBase, 0.0, 1.0) * 4.5 + 0.5) / 4.5;
        vec3 posterLinear = pow(max(srgbBase, vec3(0.05)), vec3(2.2));

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndl = dot(N, normalize(uLightDir)) * 0.5 + 0.5;

        // Rotated 45-degree Ben-Day halftone screen-space dot pattern
        float angle = 0.785398;
        float ca = cos(angle);
        float sa = sin(angle);
        vec2 rotCoord = vec2(
          gl_FragCoord.x * ca - gl_FragCoord.y * sa,
          gl_FragCoord.x * sa + gl_FragCoord.y * ca
        ) / 6.5;
        vec2 cell = fract(rotCoord) - 0.5;
        float dotDist = length(cell);

        // Bold halftone dots across midtones & shadow transitions
        float dotRadius = mix(0.44, 0.08, smoothstep(0.22, 0.8, ndl));
        float inDot = 1.0 - smoothstep(dotRadius - 0.05, dotRadius + 0.05, dotDist);

        vec3 paperLit = posterLinear * 1.42 + vec3(0.05, 0.04, 0.015);
        vec3 midTone = posterLinear * 1.02;
        vec3 inkShadow = mix(posterLinear * 0.22, vec3(0.03, 0.035, 0.08), 0.55);

        vec3 col = ndl > 0.78 ? paperLit : mix(midTone, inkShadow, inDot * 0.82);
        if (ndl < 0.34) {
          col = mix(inkShadow, vec3(0.015, 0.015, 0.03), inDot * 0.7);
        }

        // Comic specular rim highlight
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col += step(0.5, fresnel) * vec3(1.0, 0.85, 0.28) * 0.35;

        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createNeonSynthwaveMaterial(orig: THREE.Material): THREE.ShaderMaterial {
  const { sampledColor, transparent, opacity, side } = extractBaseColorAndMap(orig);
  return new THREE.ShaderMaterial({
    transparent,
    side,
    uniforms: {
      uColor: { value: sampledColor },
      uOpacity: { value: opacity },
      uKeyDir: { value: new THREE.Vector3(0.65, 0.55, 0.5).normalize() },
      uFillDir: { value: new THREE.Vector3(-0.7, 0.45, -0.55).normalize() },
    },
    vertexShader: INSTANCING_VERTEX_HEADER,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform vec3 uKeyDir;
      uniform vec3 uFillDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 R = reflect(-V, N);

        float keyL = max(dot(N, normalize(uKeyDir)), 0.0);
        float fillL = max(dot(N, normalize(uFillDir)), 0.0);

        vec3 magenta = vec3(1.0, 0.08, 0.68);
        vec3 cyan = vec3(0.0, 0.86, 1.0);
        vec3 midnight = vec3(0.03, 0.012, 0.09);

        // Sleek dark synthwave chrome substrate with horizon reflection band
        float horizonBand = smoothstep(-0.1, 0.04, R.y) * (1.0 - smoothstep(0.06, 0.38, R.y));
        vec3 envRefl = mix(midnight, mix(magenta, cyan, smoothstep(-0.45, 0.45, R.x)), horizonBand * 0.95);

        vec3 base = mix(midnight, uColor * 0.22, 0.45);
        vec3 col = base * 0.35 + magenta * pow(keyL, 2.4) * 0.36 + cyan * pow(fillL, 2.0) * 0.36 + envRefl * 0.58;

        // Sharp dual-tone neon Fresnel edge kickers
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
        col += mix(cyan, magenta, smoothstep(-0.2, 0.35, N.y)) * fresnel * 1.25;

        gl_FragColor = vec4(col, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createOutlineMaterial(colorHex: number, thicknessM: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: true,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uThickness: { value: thicknessM },
    },
    vertexShader: `
      uniform float uThickness;
      void main() {
        float nLen = length(normal);
        vec3 safeN = nLen > 0.0001 ? (normal / nLen) : vec3(0.0);
        vec3 displaced = position + safeN * uThickness;
        vec4 localPos = vec4(displaced, 1.0);
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * localPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Manages live non-destructive preview of Elysium's 9 Spatial Reality Styles (IDs 0–8)
 * plus optional SPHERE Dome / 6-sided WandaVision HEX_PRISM boundary walls in contextRoot.
 * Never leaks helper meshes or shader overrides into assetRoot or GLB exports.
 */
export class SpatialRealityPreviewManager {
  private contextGroup: THREE.Group;
  private stagePropsGroup: THREE.Group;
  private enclosureGroup: THREE.Group;
  private outlineGroup: THREE.Group;

  private originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private overrideMaterialPool: THREE.Material[] = [];
  private ownedStageTextures: THREE.Texture[] = [];
  private outlineBindings: OutlineBinding[] = [];
  private outlineMaterial: THREE.ShaderMaterial | null = null;

  private activeSelection: SpatialRealitySelection = 'studio';
  private activeEnclosure: SpatialEnclosureMode = 'none';
  private activeStageScale = 1.0;

  // Shared cached procedural textures (disposed once on unmount)
  private mcPixelTex: THREE.CanvasTexture;
  private mcGrassTex: THREE.CanvasTexture;
  private mcDiamondTex: THREE.CanvasTexture;
  private mcTntTex: THREE.CanvasTexture;
  private robloxStudTex: THREE.CanvasTexture;
  private synthGridTex: THREE.CanvasTexture;
  private cyberGridTex: THREE.CanvasTexture;
  private hexWallTextures = new Map<string, THREE.CanvasTexture>();

  constructor(studioContextRoot: THREE.Group) {
    this.contextGroup = new THREE.Group();
    this.contextGroup.name = 'ElysiumSpatialRealityPreviewRoot';

    this.stagePropsGroup = new THREE.Group();
    this.stagePropsGroup.name = 'RealityStageProps';
    this.enclosureGroup = new THREE.Group();
    this.enclosureGroup.name = 'RealityEnclosureBoundary';
    this.outlineGroup = new THREE.Group();
    this.outlineGroup.name = 'RealityInkOutlines';

    this.contextGroup.add(this.stagePropsGroup, this.enclosureGroup, this.outlineGroup);
    studioContextRoot.add(this.contextGroup);

    this.mcPixelTex = createMinecraftAssetPixelOverlayTexture();
    this.mcGrassTex = createMinecraftGrassTexture();
    this.mcDiamondTex = createMinecraftDiamondOreTexture();
    this.mcTntTex = createMinecraftTntTexture();
    this.robloxStudTex = createRobloxStudBumpTexture();
    this.synthGridTex = createSynthwaveGridTexture();
    this.cyberGridTex = createCyberMatrixGridTexture();
  }

  public getActiveSelection(): SpatialRealitySelection {
    return this.activeSelection;
  }

  private clearOutlineGroup(): void {
    for (const binding of this.outlineBindings) {
      this.outlineGroup.remove(binding.outline);
      const inst = binding.outline as THREE.InstancedMesh;
      if (inst.isInstancedMesh && typeof inst.dispose === 'function') {
        inst.dispose();
      }
    }
    this.outlineBindings = [];
    if (this.outlineMaterial) {
      this.outlineMaterial.dispose();
      this.outlineMaterial = null;
    }
  }

  private clearOverridePool(): void {
    for (const m of this.overrideMaterialPool) {
      m.dispose();
    }
    this.overrideMaterialPool = [];
  }

  private clearStageProps(): void {
    while (this.stagePropsGroup.children.length > 0) {
      const child = this.stagePropsGroup.children[0];
      this.stagePropsGroup.remove(child);
      disposeObjectSubtree(child);
    }
    for (const tex of this.ownedStageTextures) {
      tex.dispose();
    }
    this.ownedStageTextures = [];
  }

  private clearEnclosure(): void {
    while (this.enclosureGroup.children.length > 0) {
      const child = this.enclosureGroup.children[0];
      this.enclosureGroup.remove(child);
      disposeObjectSubtree(child);
    }
  }

  public restore(assetRoot: THREE.Group): void {
    assetRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const orig = this.originalMaterials.get(mesh);
        if (orig) {
          mesh.material = orig;
        }
      }
    });
    this.originalMaterials.clear();
    this.clearOverridePool();
    this.clearOutlineGroup();
  }

  private buildStagePropsForReality(spec: SpatialRealitySpec): void {
    this.clearStageProps();
    const s = this.activeStageScale;

    if (spec.id === 2) {
      // Minecraft Reality: 1.0 m instanced voxel grass/stone baseplate + Slime Jump Pad + Diamond Ore + TNT
      const group = new THREE.Group();
      const blockSize = 0.5 * s;
      const boxGeo = new THREE.BoxGeometry(blockSize, blockSize, blockSize);
      const grassMat = new THREE.MeshLambertMaterial({ map: this.mcGrassTex });
      const gridN = 9;
      const half = Math.floor(gridN / 2);
      const grassInst = new THREE.InstancedMesh(boxGeo, grassMat, gridN * gridN);
      const m4 = new THREE.Matrix4();
      let idx = 0;
      for (let gz = -half; gz <= half; gz++) {
        for (let gx = -half; gx <= half; gx++) {
          m4.makeTranslation(gx * blockSize, -blockSize * 0.5 + 0.002, gz * blockSize);
          grassInst.setMatrixAt(idx++, m4);
        }
      }
      grassInst.instanceMatrix.needsUpdate = true;
      grassInst.computeBoundingSphere();
      group.add(grassInst);

      // Reference Minecraft blocks behind asset (Diamond Ore, Slime Jump Pad, TNT)
      const oreMesh = new THREE.Mesh(
        new THREE.BoxGeometry(blockSize, blockSize, blockSize),
        new THREE.MeshLambertMaterial({ map: this.mcDiamondTex }),
      );
      oreMesh.position.set(-2.2 * blockSize, blockSize * 0.5, -2.5 * blockSize);
      group.add(oreMesh);

      const slimeMesh = new THREE.Mesh(
        new THREE.BoxGeometry(blockSize, blockSize * 0.92, blockSize),
        new THREE.MeshPhysicalMaterial({
          color: 0x76e85a,
          roughness: 0.25,
          transparent: true,
          opacity: 0.86,
          clearcoat: 0.5,
        }),
      );
      slimeMesh.position.set(0, blockSize * 0.46, -3.0 * blockSize);
      group.add(slimeMesh);

      const tntMesh = new THREE.Mesh(
        new THREE.BoxGeometry(blockSize, blockSize, blockSize),
        new THREE.MeshLambertMaterial({ map: this.mcTntTex }),
      );
      tntMesh.position.set(2.2 * blockSize, blockSize * 0.5, -2.5 * blockSize);
      group.add(tntMesh);

      disableRaycastTree(group);
      this.stagePropsGroup.add(group);
    } else if (spec.id === 4) {
      // Cyber Wireframe / Cyberpunk 2080: Obsidian cyan/gold floor matrix + distant Arcology Sky-Towers + Cyber-Boost Hoop
      const group = new THREE.Group();
      const floorPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(14 * s, 14 * s),
        new THREE.MeshBasicMaterial({
          map: this.cyberGridTex,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
      floorPlane.rotation.x = -Math.PI / 2;
      floorPlane.position.y = 0.004;
      group.add(floorPlane);

      // Distant Arcology Sky-Towers around outer horizon ring
      const towerMat = new THREE.MeshBasicMaterial({ color: 0x091122 });
      const towerEdgeMat = new THREE.LineBasicMaterial({ color: 0x0095ff, transparent: true, opacity: 0.55 });
      const towerPositions: Array<[number, number, number, number]> = [
        [-4.6, -5.2, 1.1, 4.8],
        [-2.4, -6.4, 0.9, 6.2],
        [0.4, -7.0, 1.3, 5.4],
        [3.1, -6.0, 1.0, 6.8],
        [5.2, -4.5, 1.1, 4.2],
      ];
      for (const [tx, tz, tw, th] of towerPositions) {
        const g = new THREE.BoxGeometry(tw * s, th * s, tw * s);
        const m = new THREE.Mesh(g, towerMat);
        m.position.set(tx * s, (th * s) / 2, tz * s);
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g), towerEdgeMat);
        m.add(edges);
        group.add(m);
      }

      // Glowing gold/cyan Cyber-Boost Jump Hoop in rear-right backdrop
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(0.72 * s, 0.035 * s, 10, 32),
        new THREE.MeshBasicMaterial({ color: 0xffd700 }),
      );
      hoop.position.set(2.4 * s, 1.25 * s, -3.4 * s);
      hoop.rotation.y = -0.35;
      group.add(hoop);

      disableRaycastTree(group);
      this.stagePropsGroup.add(group);
    } else if (spec.id === 7) {
      // Neon Synthwave: Glowing magenta/cyan XZ grid + contour rings + retro sliced sun
      const group = new THREE.Group();
      const gridFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(15 * s, 15 * s),
        new THREE.MeshBasicMaterial({
          map: this.synthGridTex,
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
      gridFloor.rotation.x = -Math.PI / 2;
      gridFloor.position.y = 0.004;
      group.add(gridFloor);

      // Outrun sunset disc behind horizon
      const sunCanvas = document.createElement('canvas');
      sunCanvas.width = 256;
      sunCanvas.height = 256;
      const sctx = sunCanvas.getContext('2d')!;
      const sgrad = sctx.createLinearGradient(0, 0, 0, 256);
      sgrad.addColorStop(0.0, '#ffe45e');
      sgrad.addColorStop(0.45, '#ff52a8');
      sgrad.addColorStop(1.0, '#8d1bff');
      sctx.fillStyle = sgrad;
      sctx.beginPath();
      sctx.arc(128, 128, 120, 0, Math.PI * 2);
      sctx.fill();
      sctx.globalCompositeOperation = 'destination-out';
      for (let y = 140; y < 245; y += 16) {
        sctx.fillRect(0, y, 256, Math.min(9, (y - 125) * 0.09));
      }
      const sunTex = new THREE.CanvasTexture(sunCanvas);
      sunTex.colorSpace = THREE.SRGBColorSpace;
      this.ownedStageTextures.push(sunTex);
      const sunMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8 * s, 3.8 * s),
        new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false }),
      );
      sunMesh.position.set(0, 2.1 * s, -7.8 * s);
      group.add(sunMesh);

      disableRaycastTree(group);
      this.stagePropsGroup.add(group);
    } else if (spec.id === 8) {
      // Roblox Reality: Raised 4×4 studded ABS plastic baseplate + floating Neon Rainbow Obby Jump Pads
      const group = new THREE.Group();
      const plateSize = 5.4 * s;
      const plateMat = new THREE.MeshPhysicalMaterial({
        color: 0x4b974b,
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14,
      });
      const baseplate = new THREE.Mesh(
        new THREE.BoxGeometry(plateSize, 0.16 * s, plateSize),
        plateMat,
      );
      baseplate.position.set(0, -0.08 * s + 0.002, 0);
      group.add(baseplate);

      // Instanced 12x12 raised ABS cylindrical studs across the baseplate
      const studsPerSide = 12;
      const studSpacing = plateSize / studsPerSide;
      const studGeo = new THREE.CylinderGeometry(studSpacing * 0.3, studSpacing * 0.3, 0.036 * s, 12);
      const studInst = new THREE.InstancedMesh(studGeo, plateMat.clone(), studsPerSide * studsPerSide);
      const m4 = new THREE.Matrix4();
      let idx = 0;
      for (let rz = 0; rz < studsPerSide; rz++) {
        for (let rx = 0; rx < studsPerSide; rx++) {
          const x = (rx - (studsPerSide - 1) / 2) * studSpacing;
          const z = (rz - (studsPerSide - 1) / 2) * studSpacing;
          m4.makeTranslation(x, 0.018 * s, z);
          studInst.setMatrixAt(idx++, m4);
        }
      }
      studInst.instanceMatrix.needsUpdate = true;
      studInst.computeBoundingSphere();
      group.add(studInst);

      // Floating Neon Rainbow Obby Jump Pads stepping up cleanly in the background
      const rainbowHexes = [0xff3b30, 0xff9500, 0xffd60a, 0x34c759, 0x0a84ff];
      for (let i = 0; i < rainbowHexes.length; i++) {
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(0.55 * s, 0.1 * s, 0.55 * s),
          new THREE.MeshBasicMaterial({ color: rainbowHexes[i] }),
        );
        pad.position.set((-1.5 + i * 0.75) * s, (0.35 + i * 0.22) * s, -2.5 * s);
        group.add(pad);
      }

      disableRaycastTree(group);
      this.stagePropsGroup.add(group);
    }
  }

  private buildEnclosureBoundary(mode: SpatialEnclosureMode, accentHex: string): void {
    this.clearEnclosure();
    if (mode === 'none') return;

    const s = this.activeStageScale;
    const radius = Math.max(3.6, 4.4 * s);
    const color = new THREE.Color(accentHex);

    if (mode === 'sphere') {
      const sphereGroup = new THREE.Group();
      const domeGeo = new THREE.IcosahedronGeometry(radius, 2);
      const wire = new THREE.LineSegments(
        new THREE.WireframeGeometry(domeGeo),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.34 }),
      );
      wire.position.y = radius * 0.32;
      sphereGroup.add(wire);

      const shell = new THREE.Mesh(
        domeGeo,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.06,
          side: THREE.BackSide,
          depthWrite: false,
        }),
      );
      shell.position.y = radius * 0.32;
      sphereGroup.add(shell);

      // Ground dome footprint ring
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.94, radius * 0.98, 48),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.008;
      sphereGroup.add(ring);

      disableRaycastTree(sphereGroup);
      this.enclosureGroup.add(sphereGroup);
    } else {
      // 6-sided vertical WandaVision HEX_PRISM wall
      const hexGroup = new THREE.Group();
      const height = 4.4 * s;
      let hexTex = this.hexWallTextures.get(accentHex);
      if (!hexTex) {
        hexTex = createHexWallTexture(accentHex);
        this.hexWallTextures.set(accentHex, hexTex);
      }

      const prismGeo = new THREE.CylinderGeometry(radius, radius, height, 6, 1, true);
      const wallMesh = new THREE.Mesh(
        prismGeo,
        new THREE.MeshBasicMaterial({
          map: hexTex,
          transparent: true,
          opacity: 0.56,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      wallMesh.position.y = height * 0.5;
      hexGroup.add(wallMesh);

      const edgeLines = new THREE.LineSegments(
        new THREE.EdgesGeometry(prismGeo),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.78 }),
      );
      edgeLines.position.y = height * 0.5;
      hexGroup.add(edgeLines);

      disableRaycastTree(hexGroup);
      this.enclosureGroup.add(hexGroup);
    }
  }

  private buildMaterialOverride(orig: THREE.Material, realityId: SpatialRealityId): THREE.Material {
    const info = extractBaseColorAndMap(orig);

    if (realityId === 1) {
      // Hyper-Realistic (Hyper-PBR): enhanced clearcoat Fresnel sheen, cavity contrast & normal pop
      const mat = new THREE.MeshPhysicalMaterial({
        color: info.color.clone().multiplyScalar(0.95),
        map: info.map,
        roughness: Math.max(0.08, info.roughness * 0.9),
        metalness: info.metalness,
        clearcoat: Math.max((orig as THREE.MeshPhysicalMaterial).clearcoat ?? 0, 0.42),
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.35,
        transparent: info.transparent,
        opacity: info.opacity,
        side: info.side,
      });
      const std = orig as THREE.MeshStandardMaterial;
      if (std.normalMap) {
        mat.normalMap = std.normalMap;
        mat.normalScale.set(1.35, 1.35);
      }
      if (std.roughnessMap) mat.roughnessMap = std.roughnessMap;
      if (std.aoMap) {
        mat.aoMap = std.aoMap;
        mat.aoMapIntensity = 1.4;
      }
      if (std.emissive) {
        mat.emissive.copy(std.emissive);
        mat.emissiveIntensity = std.emissiveIntensity;
      }
      return mat;
    }

    if (realityId === 2) {
      // Minecraft Reality: flat-shaded 16×16 nearest-neighbor pixel-textured voxel aesthetic preserving true albedo
      return new THREE.MeshLambertMaterial({
        color: info.sampledColor,
        map: this.mcPixelTex,
        flatShading: true,
        transparent: info.transparent,
        opacity: info.opacity,
        side: info.side,
      });
    }

    if (realityId === 3) {
      return createAnimeToonMaterial(orig);
    }

    if (realityId === 4) {
      return createCyber2080Material(orig);
    }

    if (realityId === 5) {
      // WandaVision 1950s CRT: silver-gelatin luminance floor lift so dark finishes keep readable forms
      const lifted = info.color.clone();
      const lum = 0.2126 * lifted.r + 0.7152 * lifted.g + 0.0722 * lifted.b;
      if (lum < 0.16) {
        lifted.offsetHSL(0, 0, 0.12);
      }
      const mat = new THREE.MeshStandardMaterial({
        color: lifted,
        map: info.map,
        roughness: Math.min(0.85, info.roughness + 0.06),
        metalness: info.metalness * 0.75,
        transparent: info.transparent,
        opacity: info.opacity,
        side: info.side,
      });
      return mat;
    }

    if (realityId === 6) {
      return createComicHalftoneMaterial(orig);
    }

    if (realityId === 7) {
      return createNeonSynthwaveMaterial(orig);
    }

    if (realityId === 8) {
      // Roblox Reality: quantized BrickColor glossy ABS plastic preserving baked texture colors + raised 4×4 stud micro-bump
      const brick = quantizeHexToRobloxBrickColor(`#${info.sampledColor.getHexString()}`);
      return new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(brick.hex),
        roughness: 0.22,
        metalness: 0.04,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
        bumpMap: this.robloxStudTex,
        bumpScale: 0.008,
        transparent: info.transparent,
        opacity: info.opacity,
        side: info.side,
      });
    }

    // ID 0 Classic Elysium uses original PBR materials cleanly
    return orig;
  }

  private isEffectivelyVisible(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  private buildOutlines(assetRoot: THREE.Group, colorHex: number, thicknessM: number): void {
    this.clearOutlineGroup();
    const outlineMat = createOutlineMaterial(colorHex, thicknessM);
    this.outlineMaterial = outlineMat;

    assetRoot.updateMatrixWorld(true);
    assetRoot.traverse((obj) => {
      if (obj.userData.isDialProxy || obj.userData.isHitProxy) return;
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const orig = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (orig && (orig.transparent || orig.blending === THREE.AdditiveBlending || (orig.opacity ?? 1) < 0.85)) {
        return;
      }

      let outlineMesh: THREE.Mesh;
      if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) {
        const inst = mesh as unknown as THREE.InstancedMesh;
        const instOutline = new THREE.InstancedMesh(inst.geometry, outlineMat, inst.count);
        instOutline.instanceMatrix.copy(inst.instanceMatrix);
        instOutline.instanceMatrix.needsUpdate = true;
        outlineMesh = instOutline;
      } else {
        outlineMesh = new THREE.Mesh(mesh.geometry, outlineMat);
      }
      outlineMesh.visible = this.isEffectivelyVisible(mesh);
      outlineMesh.matrixAutoUpdate = false;
      outlineMesh.matrix.copy(mesh.matrixWorld);
      outlineMesh.matrixWorld.copy(mesh.matrixWorld);
      outlineMesh.frustumCulled = false;
      outlineMesh.raycast = NOOP_RAYCAST;

      this.outlineGroup.add(outlineMesh);
      this.outlineBindings.push({ source: mesh, outline: outlineMesh });
    });
  }

  public syncOutlines(): void {
    if (this.outlineBindings.length === 0) return;
    for (const binding of this.outlineBindings) {
      const vis = this.isEffectivelyVisible(binding.source);
      binding.outline.visible = vis;
      if (!vis) continue;
      binding.source.updateMatrixWorld(false);
      binding.outline.matrix.copy(binding.source.matrixWorld);
      binding.outline.matrixWorld.copy(binding.source.matrixWorld);
      if ((binding.source as unknown as THREE.InstancedMesh).isInstancedMesh) {
        const srcInst = binding.source as unknown as THREE.InstancedMesh;
        const dstInst = binding.outline as unknown as THREE.InstancedMesh;
        dstInst.instanceMatrix.copy(srcInst.instanceMatrix);
        dstInst.instanceMatrix.needsUpdate = true;
      }
    }
  }

  public fitToAssetBounds(maxExtent: number): void {
    const nextScale = maxExtent > 2.2 ? Math.max(1.4, maxExtent / 1.85) : 1.0;
    if (Math.abs(nextScale - this.activeStageScale) > 0.01) {
      this.activeStageScale = nextScale;
      const spec = getSpatialRealitySpec(this.activeSelection);
      if (spec) {
        this.buildStagePropsForReality(spec);
      }
      const accent = spec ? spec.accentHex : '#e59a38';
      this.buildEnclosureBoundary(this.activeEnclosure, accent);
    }
  }

  public apply(
    selection: SpatialRealitySelection,
    enclosure: SpatialEnclosureMode,
    assetRoot: THREE.Group,
    scene: THREE.Scene,
    studioRig: StudioRig,
    renderer: THREE.WebGLRenderer | unknown,
    canvas: HTMLCanvasElement,
    options?: {
      aovBeautyActive?: boolean;
      spatialBubbleHidden?: boolean;
      maxAssetExtent?: number;
    },
  ): void {
    this.restore(assetRoot);
    this.activeSelection = selection;
    this.activeEnclosure = enclosure;

    const maxExt = options?.maxAssetExtent ?? 1.2;
    this.activeStageScale = maxExt > 2.2 ? Math.max(1.4, maxExt / 1.85) : 1.0;

    const spec = getSpatialRealitySpec(selection);
    if (!spec) {
      this.clearStageProps();
      this.buildEnclosureBoundary(enclosure, '#e59a38');
      return;
    }

    // 1. Apply stage backdrop, lighting & tone-mapping for the selected Spatial Reality
    const cycMat = studioRig.cycloramaMesh.material as THREE.MeshStandardMaterial;
    if (!options?.spatialBubbleHidden) {
      scene.background = new THREE.Color(spec.backgroundHex);
      scene.fog = new THREE.Fog(spec.fogHex, 26 * this.activeStageScale, 54 * this.activeStageScale);
      cycMat.color.setHex(spec.floorHex);
      // Hide default studio floor grid on custom-floored realities (Minecraft, Cyber, Synthwave, Roblox)
      studioRig.floorGrid.visible = spec.id !== 2 && spec.id !== 4 && spec.id !== 7 && spec.id !== 8;
    }

    studioRig.keyLight.color.setHex(spec.keyColorHex);
    studioRig.keyLight.intensity = spec.keyIntensity;
    studioRig.fillLight.color.setHex(spec.fillColorHex);
    studioRig.fillLight.intensity = spec.fillIntensity;
    studioRig.rimLight.color.setHex(spec.rimColorHex);
    studioRig.rimLight.intensity = spec.rimIntensity;
    studioRig.hemiLight.color.setHex(spec.hemiSkyHex);
    studioRig.hemiLight.groundColor.setHex(spec.hemiGroundHex);
    studioRig.hemiLight.intensity = spec.hemiIntensity;
    if ('environmentIntensity' in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity =
        spec.environmentIntensity;
    }

    // Special photographic look overrides (Hyper-PBR ACES contrast & WandaVision 1950s Silver-Gelatin CRT)
    const r = renderer as { toneMapping?: THREE.ToneMapping; toneMappingExposure?: number };
    if (spec.id === 1) {
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.12;
      canvas.style.filter = 'contrast(1.09) saturate(1.06)';
    } else if (spec.id === 5) {
      r.toneMapping = THREE.AgXToneMapping;
      r.toneMappingExposure = 1.08;
      canvas.style.filter = 'grayscale(1) contrast(1.26) sepia(0.08)';
    } else if (spec.id === 6) {
      r.toneMapping = THREE.AgXToneMapping;
      r.toneMappingExposure = 1.06;
      canvas.style.filter = 'contrast(1.08) saturate(1.12)';
    }

    // 2. Build reality-native stage props & Dome/Hex boundary wall inside contextRoot
    if (!options?.spatialBubbleHidden) {
      this.buildStagePropsForReality(spec);
    } else {
      this.clearStageProps();
    }
    this.buildEnclosureBoundary(enclosure, spec.accentHex);

    // 3. Apply non-destructive asset shader/material overrides (only when AOV is Beauty PBR)
    const aovBeauty = options?.aovBeautyActive !== false;
    if (!aovBeauty || spec.id === 0) return;

    const cache = new Map<THREE.Material, THREE.Material>();
    assetRoot.traverse((obj) => {
      if (obj.userData.isDialProxy || obj.userData.isHitProxy) return;
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      this.originalMaterials.set(mesh, mesh.material);

      const mapOne = (m: THREE.Material): THREE.Material => {
        if (m.blending === THREE.AdditiveBlending || (m.transparent && (m.opacity ?? 1) < 0.08)) {
          return m;
        }
        let override = cache.get(m);
        if (!override) {
          override = this.buildMaterialOverride(m, spec.id);
          cache.set(m, override);
          this.overrideMaterialPool.push(override);
        }
        return override;
      };

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(mapOne);
      } else if (mesh.material) {
        mesh.material = mapOne(mesh.material);
      }
    });

    // 4. Add inverted-hull ink outlines in contextRoot for Anime Toon (ID 3) & Comic Halftone (ID 6)
    if (spec.id === 3 || spec.id === 6) {
      const outlineThickness = Math.max(0.0016, Math.min(0.016, maxExt * (spec.id === 6 ? 0.0032 : 0.0022)));
      this.buildOutlines(assetRoot, spec.id === 3 ? 0x161932 : 0x0b0b10, outlineThickness);
    }
  }

  public dispose(): void {
    this.clearOverridePool();
    this.clearOutlineGroup();
    this.clearStageProps();
    this.clearEnclosure();
    this.mcPixelTex.dispose();
    this.mcGrassTex.dispose();
    this.mcDiamondTex.dispose();
    this.mcTntTex.dispose();
    this.robloxStudTex.dispose();
    this.synthGridTex.dispose();
    this.cyberGridTex.dispose();
    this.hexWallTextures.forEach((tex) => tex.dispose());
    this.hexWallTextures.clear();
    this.contextGroup.parent?.remove(this.contextGroup);
  }
}
