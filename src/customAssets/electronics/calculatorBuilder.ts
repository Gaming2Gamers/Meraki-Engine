import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { foleySynth } from '../../audio/foleySynth';
import { CalculatorOverlaySnapshot, GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { computeSolidAssetBox } from '../../physics/colliders';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { makeChamferedBoxGeo } from '../heavyEquipmentMath';
import {
  CalcKeyId,
  CalculatorState,
  createInitialCalculatorState,
  mapKeyboardKeyToCalcKey,
  stepCalculatorState,
} from './calculatorMath';

const MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY = '__MGF_SKIP_PROCEDURAL_TEXTURES__';
const MAX_KEYCAP_ATLAS_CACHE_SIZE = 16;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 4;
const ATLAS_TILE_PX = 128;
const ATLAS_WIDTH_PX = ATLAS_COLS * ATLAS_TILE_PX; // 1024
const ATLAS_HEIGHT_PX = ATLAS_ROWS * ATLAS_TILE_PX; // 512
const VERTS_PER_KEY = 24;
const TRIS_PER_KEY = 12;

interface CachedKeycapAtlasEntry {
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
}

const _keycapAtlasCache = new Map<string, CachedKeycapAtlasEntry>();

/**
 * Returns the current number of cached calculator keycap sprite-sheet atlases (bounded <= 16).
 */
export function getCalculatorKeycapAtlasCacheSize(): number {
  return _keycapAtlasCache.size;
}

function groundChassisBottomCenter(root: THREE.Group, chassisGroup: THREE.Group): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = computeSolidAssetBox(root);
  if (!box.isEmpty()) {
    const dx = -(box.min.x + box.max.x) * 0.5;
    const dy = -box.min.y;
    const dz = -(box.min.z + box.max.z) * 0.5;
    if (
      (Number.isFinite(dx) && Math.abs(dx) > 1e-6) ||
      (Number.isFinite(dy) && Math.abs(dy) > 1e-6) ||
      (Number.isFinite(dz) && Math.abs(dz) > 1e-6)
    ) {
      chassisGroup.position.x += Number.isFinite(dx) ? dx : 0;
      chassisGroup.position.y += Number.isFinite(dy) ? dy : 0;
      chassisGroup.position.z += Number.isFinite(dz) ? dz : 0;
      root.updateMatrixWorld(true);
      return computeSolidAssetBox(root);
    }
  }
  return box;
}

interface MergePartSpec {
  geo: THREE.BufferGeometry;
  colorHex?: string;
}

function mergePartsToBufferGeometry(
  parts: MergePartSpec[],
  withVertexColors = false,
): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  const tmpColor = new THREE.Color();

  for (let i = 0; i < parts.length; i++) {
    const raw = parts[i].geo;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();

    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute('position');
    const normAttr = g.getAttribute('normal');
    const vCount = posAttr.count;

    for (let v = 0; v < normAttr.count; v++) {
      const nx = normAttr.getX(v);
      const ny = normAttr.getY(v);
      const nz = normAttr.getZ(v);
      const len = Math.hypot(nx, ny, nz);
      if (Number.isFinite(len) && len > 1e-6) {
        if (Math.abs(len - 1) > 1e-4) {
          normAttr.setXYZ(v, nx / len, ny / len, nz / len);
        }
      } else {
        normAttr.setXYZ(v, 0, 1, 0);
      }
    }

    if (!g.getAttribute('uv')) {
      const uvs = new Float32Array(vCount * 2);
      for (let v = 0; v < vCount; v++) {
        const px = posAttr.getX(v);
        const py = posAttr.getY(v);
        const pz = posAttr.getZ(v);
        const ax = Math.abs(normAttr.getX(v));
        const ay = Math.abs(normAttr.getY(v));
        const az = Math.abs(normAttr.getZ(v));
        if (ax >= ay && ax >= az) {
          uvs[v * 2] = pz * 2.0;
          uvs[v * 2 + 1] = py * 2.0;
        } else if (ay >= az) {
          uvs[v * 2] = px * 2.0;
          uvs[v * 2 + 1] = pz * 2.0;
        } else {
          uvs[v * 2] = px * 2.0;
          uvs[v * 2 + 1] = py * 2.0;
        }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }

    if (withVertexColors) {
      tmpColor.set(parts[i].colorHex ?? '#ffffff');
      const colors = new Float32Array(vCount * 3);
      for (let v = 0; v < vCount; v++) {
        colors[v * 3] = tmpColor.r;
        colors[v * 3 + 1] = tmpColor.g;
        colors[v * 3 + 2] = tmpColor.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }

    for (const attrName of Object.keys(g.attributes)) {
      if (
        attrName !== 'position' &&
        attrName !== 'normal' &&
        attrName !== 'uv' &&
        !(withVertexColors && attrName === 'color')
      ) {
        g.deleteAttribute(attrName);
      }
    }
    prepared.push(g);
  }

  const merged = mergeGeometries(prepared, false);
  for (let i = 0; i < prepared.length; i++) {
    prepared[i].dispose();
  }
  if (!merged) {
    return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

interface KeyDef {
  id: CalcKeyId;
  label: string;
  col: number;
  row: number;
  colSpan?: number;
  rowSpan?: number;
  tone: 'digit' | 'op' | 'clear' | 'eq' | 'fn';
}

const DESKTOP_KEYS: KeyDef[] = [
  // Row 0 (top function row)
  { id: 'MC', label: 'MC', col: 0, row: 0, tone: 'fn' },
  { id: 'MR', label: 'MR', col: 1, row: 0, tone: 'fn' },
  { id: 'M-', label: 'M-', col: 2, row: 0, tone: 'fn' },
  { id: 'M+', label: 'M+', col: 3, row: 0, tone: 'fn' },
  { id: '÷', label: '÷', col: 4, row: 0, tone: 'op' },
  // Row 1
  { id: '±', label: '±', col: 0, row: 1, tone: 'fn' },
  { id: '7', label: '7', col: 1, row: 1, tone: 'digit' },
  { id: '8', label: '8', col: 2, row: 1, tone: 'digit' },
  { id: '9', label: '9', col: 3, row: 1, tone: 'digit' },
  { id: '×', label: '×', col: 4, row: 1, tone: 'op' },
  // Row 2
  { id: '√', label: '√', col: 0, row: 2, tone: 'fn' },
  { id: '4', label: '4', col: 1, row: 2, tone: 'digit' },
  { id: '5', label: '5', col: 2, row: 2, tone: 'digit' },
  { id: '6', label: '6', col: 3, row: 2, tone: 'digit' },
  { id: '-', label: '-', col: 4, row: 2, tone: 'op' },
  // Row 3
  { id: '%', label: '%', col: 0, row: 3, tone: 'fn' },
  { id: '1', label: '1', col: 1, row: 3, tone: 'digit' },
  { id: '2', label: '2', col: 2, row: 3, tone: 'digit' },
  { id: '3', label: '3', col: 3, row: 3, tone: 'digit' },
  { id: '+', label: '+', col: 4, row: 3, tone: 'op' },
  // Row 4 (bottom row)
  { id: 'AC', label: 'AC', col: 0, row: 4, tone: 'clear' },
  { id: '0', label: '0', col: 1, row: 4, tone: 'digit' },
  { id: '00', label: '00', col: 2, row: 4, tone: 'digit' },
  { id: '.', label: '.', col: 3, row: 4, tone: 'digit' },
  { id: '=', label: '=', col: 4, row: 4, tone: 'eq' },
];

const SCIENTIFIC_KEYS: KeyDef[] = [
  // Row 0: Scientific Trig & Log
  { id: 'sin', label: 'sin', col: 0, row: 0, tone: 'fn' },
  { id: 'cos', label: 'cos', col: 1, row: 0, tone: 'fn' },
  { id: 'tan', label: 'tan', col: 2, row: 0, tone: 'fn' },
  { id: 'log', label: 'log', col: 3, row: 0, tone: 'fn' },
  { id: 'π', label: 'π', col: 4, row: 0, tone: 'fn' },
  // Row 1: Powers & Memory
  { id: 'x²', label: 'x²', col: 0, row: 1, tone: 'fn' },
  { id: '√', label: '√', col: 1, row: 1, tone: 'fn' },
  { id: '1/x', label: '1/x', col: 2, row: 1, tone: 'fn' },
  { id: 'CE', label: 'CE', col: 3, row: 1, tone: 'clear' },
  { id: 'AC', label: 'AC', col: 4, row: 1, tone: 'clear' },
  // Row 2
  { id: '7', label: '7', col: 0, row: 2, tone: 'digit' },
  { id: '8', label: '8', col: 1, row: 2, tone: 'digit' },
  { id: '9', label: '9', col: 2, row: 2, tone: 'digit' },
  { id: 'BKSP', label: '⌫', col: 3, row: 2, tone: 'fn' },
  { id: '÷', label: '÷', col: 4, row: 2, tone: 'op' },
  // Row 3
  { id: '4', label: '4', col: 0, row: 3, tone: 'digit' },
  { id: '5', label: '5', col: 1, row: 3, tone: 'digit' },
  { id: '6', label: '6', col: 2, row: 3, tone: 'digit' },
  { id: '×', label: '×', col: 3, row: 3, tone: 'op' },
  { id: '-', label: '-', col: 4, row: 3, tone: 'op' },
  // Row 4
  { id: '1', label: '1', col: 0, row: 4, tone: 'digit' },
  { id: '2', label: '2', col: 1, row: 4, tone: 'digit' },
  { id: '3', label: '3', col: 2, row: 4, tone: 'digit' },
  { id: '+', label: '+', col: 3, row: 4, tone: 'op' },
  { id: '%', label: '%', col: 4, row: 4, tone: 'op' },
  // Row 5
  { id: '0', label: '0', col: 0, row: 5, tone: 'digit' },
  { id: '.', label: '.', col: 1, row: 5, tone: 'digit' },
  { id: '±', label: '±', col: 2, row: 5, tone: 'digit' },
  { id: 'MR', label: 'MR', col: 3, row: 5, tone: 'fn' },
  { id: '=', label: '=', col: 4, row: 5, tone: 'eq' },
];

function resolveKeyToneStyle(
  tone: KeyDef['tone'],
  isVintage: boolean,
  accentHex: string,
): { bg: string; fg: string } {
  if (tone === 'clear') return { bg: isVintage ? '#b91c1c' : '#ea580c', fg: '#ffffff' };
  if (tone === 'eq') return { bg: accentHex, fg: '#ffffff' };
  if (tone === 'op') return { bg: isVintage ? '#475569' : '#334155', fg: '#f8fafc' };
  if (tone === 'fn') {
    return {
      bg: isVintage ? '#d6cdbc' : '#1e2633',
      fg: isVintage ? '#1f242c' : '#cbd5e1',
    };
  }
  return {
    bg: isVintage ? '#f5f0e4' : '#394352',
    fg: isVintage ? '#1e2430' : '#f8fafc',
  };
}

function getOrCreateKeycapAtlasEntry(
  archetype: number,
  keys: readonly KeyDef[],
  isVintage: boolean,
  accentHex: string,
): CachedKeycapAtlasEntry | null {
  if (typeof document === 'undefined') return null;
  if (Boolean((globalThis as Record<string, unknown>)[MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY])) {
    return null;
  }

  const normalizedAccent = String(accentHex || '#14b8a6').trim().toLowerCase();
  const cacheKey = `${archetype}|${isVintage ? 'v' : 'm'}|${normalizedAccent}`;
  const cached = _keycapAtlasCache.get(cacheKey);
  if (cached) {
    _keycapAtlasCache.delete(cacheKey);
    _keycapAtlasCache.set(cacheKey, cached);
    return cached;
  }

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_WIDTH_PX;
  canvas.height = ATLAS_HEIGHT_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = isVintage ? '#2d2926' : '#1e2633';
  ctx.fillRect(0, 0, ATLAS_WIDTH_PX, ATLAS_HEIGHT_PX);

  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const style = resolveKeyToneStyle(k.tone, isVintage, normalizedAccent);
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    const px = col * ATLAS_TILE_PX;
    const py = row * ATLAS_TILE_PX;

    // Full tile background (outer 8px margin also serves solid-color side/bottom keycap UVs)
    ctx.fillStyle = style.bg;
    ctx.fillRect(px, py, ATLAS_TILE_PX, ATLAS_TILE_PX);

    // Sculpted keycap top bevel rim inset cleanly inside tile
    ctx.strokeStyle = isVintage ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(px + 10, py + 10, ATLAS_TILE_PX - 20, ATLAS_TILE_PX - 20);

    // Crisp keycap glyph typography
    ctx.fillStyle = style.fg;
    const fontSize = k.label.length >= 3 ? 38 : k.label.length === 2 ? 48 : 60;
    ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(k.label, px + ATLAS_TILE_PX * 0.5, py + ATLAS_TILE_PX * 0.52);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData = {
    _mgfSharedTex: true,
    _mgfSharedTexCache: true,
  };
  texture.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: texture,
    roughness: 0.35,
    metalness: 0.05,
  });
  material.name = `MGF_CalcKeycapAtlas_${cacheKey}`;
  material.userData = {
    __merakiHyperReal: true,
    _mgfWebGpuSafe: true,
    _mgfSharedPool: true,
  };

  if (_keycapAtlasCache.size >= MAX_KEYCAP_ATLAS_CACHE_SIZE) {
    const oldestKey = _keycapAtlasCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = _keycapAtlasCache.get(oldestKey);
      _keycapAtlasCache.delete(oldestKey);
      evicted?.material.dispose();
      evicted?.texture.dispose();
    }
  }

  const entry: CachedKeycapAtlasEntry = { texture, material };
  _keycapAtlasCache.set(cacheKey, entry);
  return entry;
}

function createLiveLcdCanvas(
  archetype: number,
  disposables: Array<{ dispose: () => void }>,
) {
  if (
    typeof document === 'undefined' ||
    Boolean((globalThis as Record<string, unknown>)[MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY])
  ) {
    return {
      texture: null as THREE.CanvasTexture | null,
      redraw: (_state: CalculatorState) => {},
    };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      texture: null as THREE.CanvasTexture | null,
      redraw: (_state: CalculatorState) => {},
    };
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  disposables.push(texture);

  const redraw = (state: CalculatorState) => {
    const isVfd = archetype === 2; // Glowing cyan-green vacuum fluorescent display for Vintage Printing Machine
    const isSci = archetype === 1;
    const bg = isVfd ? '#081b18' : isSci ? '#9db09a' : '#a7b69b';
    const fg = isVfd ? '#45f7cf' : '#141d15';
    const ghost = isVfd ? 'rgba(69, 247, 207, 0.08)' : 'rgba(20, 29, 21, 0.08)';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 176);

    // Subtle LCD bezel inner shadow frame
    ctx.strokeStyle = isVfd ? 'rgba(69,247,207,0.22)' : 'rgba(15,24,18,0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 160);

    // Status tags (M, DEG, SOLAR / VFD)
    ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = state.memory !== 0 ? fg : ghost;
    ctx.fillText('M', 24, 18);

    ctx.fillStyle = isSci ? fg : ghost;
    ctx.fillText('DEG', 56, 18);

    ctx.fillStyle = state.error ? '#ef4444' : fg;
    ctx.globalAlpha = 0.72;
    ctx.textAlign = 'right';
    ctx.fillText(
      state.expressionLine || (isVfd ? 'PRINT READY' : isSci ? 'SCIENTIFIC' : '12-DIGIT SOLAR'),
      488,
      18,
    );
    ctx.globalAlpha = 1.0;

    // Ghost 8888888888 unlit segments behind live digits for authentic LCD feel
    ctx.font = '700 84px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = ghost;
    ctx.fillText('8888888888', 488, 154);

    // Crisp live numeric readout
    ctx.fillStyle = state.error ? '#dc2626' : fg;
    if (isVfd) {
      ctx.shadowColor = '#2dd4bf';
      ctx.shadowBlur = 10;
    }
    const text = state.display.slice(0, 12);
    const digitFontSize = text.length > 9 ? 62 : text.length > 7 ? 72 : 84;
    ctx.font = `700 ${digitFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(text, 488, 152);
    ctx.shadowBlur = 0;

    texture.needsUpdate = true;
  };

  return { texture, redraw };
}

function createReceiptTapeCanvas(disposables: Array<{ dispose: () => void }>) {
  if (
    typeof document === 'undefined' ||
    Boolean((globalThis as Record<string, unknown>)[MERAKI_SKIP_PROCEDURAL_TEXTURES_KEY])
  ) {
    return {
      texture: null as THREE.CanvasTexture | null,
      redraw: (_lines: string[]) => {},
    };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      texture: null as THREE.CanvasTexture | null,
      redraw: (_lines: string[]) => {},
    };
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  disposables.push(texture);

  const redraw = (lines: string[]) => {
    // Top y in [0..16] stays pure cream paper (#f8f5ec) so the merged paper-roll cylinder UVs stay unprinted
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 0, 256, 512);

    // Subtle paper grain & side margin perforation lines
    ctx.strokeStyle = 'rgba(180, 165, 140, 0.35)';
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(14, 18);
    ctx.lineTo(14, 512);
    ctx.moveTo(242, 18);
    ctx.lineTo(242, 512);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#252936';
    ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MERAKI ADDING TAPE', 128, 40);

    ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    const visible = lines.slice(-11);
    visible.forEach((line, idx) => {
      const y = 80 + idx * 36;
      const isNegative = line.includes('ERR') || line.includes('-');
      ctx.fillStyle = isNegative && line.includes('ERR') ? '#b91c1c' : '#1e2430';
      ctx.fillText(line.slice(0, 21), 234, y);
    });
    texture.needsUpdate = true;
  };

  return { texture, redraw };
}

/**
 * INTERACTIVE 3D DESK, SCIENTIFIC & PRINTING CALCULATOR (elec_calculator_v1)
 * Archetype 0: 12-Digit Desktop Solar Calculator
 * Archetype 1: Scientific Engineering Calculator (trig, log, π, x², 1/x)
 * Archetype 2: Vintage Printing Adding Machine (green VFD + live curling receipt paper roll)
 *
 * Wave 4B Optimization:
 * - Packs all 25–30 keycap glyphs & side tones into ONE shared LRU-cached sprite-sheet
 *   `CanvasTexture` (`_mgfSharedTexCache = true`) and merges the entire 3D keypad into
 *   ONE single `THREE.Mesh` (`calc_keypad_matrix`, `<= 8` total draws & `<= 10` materials).
 * - Preserves `faceIndex` (`Math.floor(faceIndex / 12)`) + world-point + key-anchor hit-testing
 *   and per-key vertex spring depression during `update(dt)`.
 */
export function buildCalculatorAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const tiltDeg = THREE.MathUtils.clamp(g.tiltAngle ?? (archetype === 1 ? 8 : 16), 0, 32);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const isSci = archetype === 1;
  const isVintage = archetype === 2;

  const bodyW = isSci ? 0.092 : isVintage ? 0.165 : 0.132;
  const bodyD = isSci ? 0.166 : isVintage ? 0.225 : 0.178;
  const bodyH = isSci ? 0.019 : isVintage ? 0.044 : 0.024;

  const baseShellHex =
    recipe.materialParams.baseColor || (isSci ? '#1e293b' : isVintage ? '#e8e0cf' : '#262d38');
  const accentHex =
    recipe.materialParams.accentColor || (isVintage ? '#c2410c' : isSci ? '#38bdf8' : '#14b8a6');

  const shellMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: isVintage ? 0.42 : 0.34,
      metalness: isSci ? 0.18 : 0.08,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    }),
  );
  const bezelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isVintage ? '#2d2926' : '#11161f',
      roughness: 0.24,
      metalness: 0.26,
    }),
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isSci ? '#94a3b8' : '#cbd5e1',
      roughness: 0.22,
      metalness: 0.88,
    }),
  );
  const pcbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.24,
    }),
  );

  // Live Calculator Logic State
  let calcState: CalculatorState = createInitialCalculatorState(isSci ? '3.14159265' : '1234.50');
  calcState.expressionLine = isSci ? 'π ≈' : 'READY';
  const lcd = createLiveLcdCanvas(archetype, disposables);
  lcd.redraw(calcState);

  const receipt = isVintage ? createReceiptTapeCanvas(disposables) : null;
  receipt?.redraw(calcState.tapeLines);

  const lcdMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: lcd.texture ? '#ffffff' : isVintage ? '#0d2924' : '#9fb098',
      map: lcd.texture ?? null,
      emissive: isVintage ? new THREE.Color('#2dd4bf') : new THREE.Color('#000000'),
      emissiveMap: isVintage && lcd.texture ? lcd.texture : null,
      emissiveIntensity: isVintage ? 0.65 : 0.0,
      roughness: 0.18,
      metalness: 0.06,
    }),
  );

  const root = new THREE.Group();
  root.name = 'elec_calculator_root';

  // Tilted Chassis Assembly
  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'calculator_chassis_assembly';
  chassisGroup.rotation.x = THREE.MathUtils.degToRad(tiltDeg);
  root.add(chassisGroup);

  // 1. Lower base housing + 4 rubber desk feet (merged into 1 draw call via vertexColors)
  const lowerParts: MergePartSpec[] = [];
  const lowerBoxGeo = makeChamferedBoxGeo(bodyW, bodyH * 0.56, bodyD, 0.004);
  lowerBoxGeo.translate(0, bodyH * 0.28, 0);
  lowerParts.push({ geo: lowerBoxGeo, colorHex: baseShellHex });

  for (const fx of [-bodyW * 0.4, bodyW * 0.4]) {
    for (const fz of [-bodyD * 0.4, bodyD * 0.4]) {
      const footGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.003, 12);
      footGeo.translate(fx, 0.001, fz);
      lowerParts.push({ geo: footGeo, colorHex: '#151921' });
    }
  }
  const lowerShell = new THREE.Mesh(
    trackGeo(mergePartsToBufferGeometry(lowerParts, true)),
    shellMat,
  );
  lowerShell.name = 'calc_lower_housing';
  lowerShell.castShadow = true;
  lowerShell.receiveShadow = true;
  chassisGroup.add(lowerShell);

  // 2. Internal Logic PCB + Epoxy COB Chip + CR2032 Coin Battery (1 draw call, lifts on explodeM)
  const pcbGroup = new THREE.Group();
  pcbGroup.name = 'calc_internal_logic_pcb';
  pcbGroup.position.y = bodyH * 0.52;

  const pcbPlateGeo = new THREE.BoxGeometry(bodyW * 0.86, 0.0022, bodyD * 0.84);
  const cobBlobGeo = new THREE.CylinderGeometry(0.011, 0.013, 0.004, 16);
  cobBlobGeo.translate(0, 0.003, -bodyD * 0.14);
  const coinBatteryGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.0032, 20);
  coinBatteryGeo.translate(bodyW * 0.24, 0.003, -bodyD * 0.25);

  const pcbAssemblyMesh = new THREE.Mesh(
    trackGeo(
      mergePartsToBufferGeometry(
        [
          { geo: pcbPlateGeo, colorHex: '#13533a' },
          { geo: cobBlobGeo, colorHex: '#151921' },
          { geo: coinBatteryGeo, colorHex: '#cbd5e1' },
        ],
        true,
      ),
    ),
    pcbMat,
  );
  pcbAssemblyMesh.name = 'calc_internal_pcb_mesh';
  pcbGroup.add(pcbAssemblyMesh);

  const coinBatteryAnchor = new THREE.Object3D();
  coinBatteryAnchor.name = 'cr2032_coin_battery';
  coinBatteryAnchor.position.set(bodyW * 0.24, 0.003, -bodyD * 0.25);
  pcbGroup.add(coinBatteryAnchor);
  chassisGroup.add(pcbGroup);

  // 3. Upper Faceplate Group (explodes upward to expose internal PCB!)
  const upperGroup = new THREE.Group();
  upperGroup.name = 'calc_upper_faceplate';
  chassisGroup.add(upperGroup);

  const upperDeckRaw = makeChamferedBoxGeo(bodyW, bodyH * 0.48, bodyD, 0.004);
  upperDeckRaw.translate(0, bodyH * 0.78, 0);
  const upperDeck = new THREE.Mesh(
    trackGeo(mergePartsToBufferGeometry([{ geo: upperDeckRaw, colorHex: baseShellHex }], true)),
    shellMat,
  );
  upperDeck.name = 'calc_upper_deck';
  upperDeck.castShadow = true;
  upperDeck.receiveShadow = true;
  upperGroup.add(upperDeck);

  // Raised Tilted Display Hood geometry frames
  const displayHood = new THREE.Group();
  displayHood.name = 'calc_lcd_display_hood';
  const hoodW = bodyW * 0.88;
  const hoodD = bodyD * 0.24;
  const hoodH = isSci ? 0.012 : isVintage ? 0.022 : 0.016;
  const hoodPos = new THREE.Vector3(0, bodyH + hoodH * 0.45, -bodyD * 0.34);
  const hoodRotX = isSci ? 0.04 : 0.16;
  displayHood.position.copy(hoodPos);
  displayHood.rotation.x = hoodRotX;
  const hoodToUpperMat = new THREE.Matrix4().makeRotationX(hoodRotX).setPosition(hoodPos);

  const faceTrimGeo = makeChamferedBoxGeo(bodyW * 0.92, 0.0024, bodyD * 0.92, 0.002);
  faceTrimGeo.translate(0, bodyH + 0.0008, 0);

  const hoodBezelGeo = makeChamferedBoxGeo(hoodW, hoodH, hoodD, 0.003);
  hoodBezelGeo.applyMatrix4(hoodToUpperMat);

  if (!isVintage) {
    // Merge 4-cell amorphous silicon solar cell recess into hood bezel (1 draw)
    // and merge 3 silver solar divider lines into brushed aluminum faceplate trim (1 draw)
    const solarW = hoodW * 0.36;
    const solarD = hoodD * 0.18;
    const solarCellGeo = new THREE.BoxGeometry(solarW, 0.002, solarD);
    solarCellGeo.translate(hoodW * 0.25, hoodH * 0.5 + 0.0006, -hoodD * 0.36);
    solarCellGeo.applyMatrix4(hoodToUpperMat);

    const hoodBezelMesh = new THREE.Mesh(
      trackGeo(mergePartsToBufferGeometry([{ geo: hoodBezelGeo }, { geo: solarCellGeo }])),
      bezelMat,
    );
    hoodBezelMesh.name = 'calc_hood_bezel';
    hoodBezelMesh.castShadow = true;
    upperGroup.add(hoodBezelMesh);

    const trimParts: MergePartSpec[] = [{ geo: faceTrimGeo }];
    for (let s = 1; s <= 3; s++) {
      const divGeo = new THREE.BoxGeometry(0.0008, 0.0024, solarD * 0.92);
      divGeo.translate(
        hoodW * 0.25 - solarW * 0.5 + (solarW * s) / 4,
        hoodH * 0.5 + 0.0008,
        -hoodD * 0.36,
      );
      divGeo.applyMatrix4(hoodToUpperMat);
      trimParts.push({ geo: divGeo });
    }
    const faceTrimMesh = new THREE.Mesh(
      trackGeo(mergePartsToBufferGeometry(trimParts)),
      trimMat,
    );
    faceTrimMesh.name = 'calc_faceplate_trim';
    upperGroup.add(faceTrimMesh);
  } else {
    // Vintage: merge dark faceplate bezel + hood bezel into 1 draw
    const vintageBezelMesh = new THREE.Mesh(
      trackGeo(mergePartsToBufferGeometry([{ geo: faceTrimGeo }, { geo: hoodBezelGeo }])),
      bezelMat,
    );
    vintageBezelMesh.name = 'calc_hood_bezel';
    vintageBezelMesh.castShadow = true;
    upperGroup.add(vintageBezelMesh);
  }

  // Live CanvasTexture LCD screen surface
  const screenW = hoodW * 0.88;
  const screenD = hoodD * 0.68;
  const screenPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(screenW, screenD)), lcdMat);
  screenPlane.name = 'calc_live_lcd_screen';
  screenPlane.rotation.x = -Math.PI / 2;
  screenPlane.position.set(0, hoodH * 0.5 + 0.0008, isVintage ? 0 : hoodD * 0.06);
  displayHood.add(screenPlane);
  upperGroup.add(displayHood);

  // 4. Vintage Printing Adding Machine Rear Paper Roll Spindle + Live Printed Receipt Tape (2 draws)
  let paperRollGroup: THREE.Group | null = null;
  if (isVintage && receipt) {
    paperRollGroup = new THREE.Group();
    paperRollGroup.name = 'calc_paper_tape_roll';
    paperRollGroup.position.set(-bodyW * 0.14, bodyH + 0.022, -bodyD * 0.52);

    const tapeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: receipt.texture ? '#ffffff' : '#f8f5ec',
        map: receipt.texture ?? null,
        roughness: 0.86,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );

    // Merge both metal spindle arms + serrated chrome tear bar into 1 draw
    const spindleParts: MergePartSpec[] = [];
    for (const sx of [-0.032, 0.032]) {
      const armGeo = makeChamferedBoxGeo(0.005, 0.042, 0.048, 0.001);
      armGeo.translate(sx, 0.012, -0.01);
      spindleParts.push({ geo: armGeo });
    }
    const tearBarGeo = new THREE.BoxGeometry(0.064, 0.004, 0.006);
    tearBarGeo.translate(0, 0.006, 0.035);
    spindleParts.push({ geo: tearBarGeo });

    const spindleMesh = new THREE.Mesh(
      trackGeo(mergePartsToBufferGeometry(spindleParts)),
      trimMat,
    );
    spindleMesh.name = 'calc_paper_spindle';
    paperRollGroup.add(spindleMesh);

    // Paper roll cylinder UVs address the clean unprinted cream-paper top band of receipt.texture
    const rollCylGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.058, 22);
    rollCylGeo.rotateZ(Math.PI / 2);
    rollCylGeo.translate(0, 0.022, -0.02);
    const rollUv = rollCylGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < rollUv.count; i++) {
      rollUv.setXY(i, 0.15 + rollUv.getX(i) * 0.7, 0.978 + rollUv.getY(i) * 0.016);
    }

    // Gently curving printed paper tape ribbon rising above the slot
    const tapeGeo = new THREE.PlaneGeometry(0.056, 0.105, 1, 14);
    const pos = tapeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i); // -0.0525 to +0.0525
      const t = (y + 0.0525) / 0.105;
      const curveZ = -Math.sin(t * Math.PI * 0.55) * 0.022;
      const curveY = t * 0.095;
      pos.setY(i, curveY);
      pos.setZ(i, curveZ);
    }
    tapeGeo.computeVertexNormals();
    tapeGeo.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.26).setPosition(0, 0.004, 0.024));

    const tapeRibbon = new THREE.Mesh(
      trackGeo(mergePartsToBufferGeometry([{ geo: rollCylGeo }, { geo: tapeGeo }])),
      tapeMat,
    );
    tapeRibbon.name = 'calc_live_receipt_tape';
    tapeRibbon.castShadow = true;
    paperRollGroup.add(tapeRibbon);

    upperGroup.add(paperRollGroup);
  }

  // 5. Merged 1-Draw Interactive 3D Keycap Matrix + Shared Cached Sprite-Sheet CanvasTexture!
  const keys = isSci ? SCIENTIFIC_KEYS : DESKTOP_KEYS;
  const cols = 5;
  const rows = isSci ? 6 : 5;
  const padW = bodyW * 0.84;
  const padD = bodyD * 0.58;
  const cellW = padW / cols;
  const cellD = padD / rows;
  const keyW = cellW * 0.82;
  const keyD = cellD * 0.78;
  const keyH = isVintage ? 0.011 : isSci ? 0.0052 : 0.0068;
  const padStartZ = -bodyD * 0.12;
  const baseKeyY = bodyH + keyH * 0.5 + 0.0018;

  const atlasEntry = getOrCreateKeycapAtlasEntry(archetype, keys, isVintage, accentHex);
  const keypadMat =
    atlasEntry?.material ??
    trackMat(
      new THREE.MeshStandardMaterial({
        color: isVintage ? '#f5f0e4' : '#394352',
        roughness: 0.36,
        metalness: 0.05,
      }),
    );

  const keyEntries: Array<{
    id: CalcKeyId;
    keyIdx: number;
    vStart: number;
    vEnd: number;
    kx: number;
    kz: number;
    anchor: THREE.Object3D;
    baseAnchorY: number;
    press01: number;
    appliedPress01: number;
  }> = [];
  const keyAnchorMap = new Map<THREE.Object3D, CalcKeyId>();
  const keyBoxGeos: THREE.BufferGeometry[] = [];

  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    const px0 = col * ATLAS_TILE_PX;
    const px1 = px0 + ATLAS_TILE_PX;
    const py0 = row * ATLAS_TILE_PX;
    const py1 = py0 + ATLAS_TILE_PX;

    // Inset top-face UVs by 1.5px to prevent cross-tile mipmap bleed; map side/bottom faces to solid bg margin
    const u0 = (px0 + 1.5) / ATLAS_WIDTH_PX;
    const u1 = (px1 - 1.5) / ATLAS_WIDTH_PX;
    const vTop = 1 - (py0 + 1.5) / ATLAS_HEIGHT_PX;
    const vBot = 1 - (py1 - 1.5) / ATLAS_HEIGHT_PX;

    const su0 = (px0 + 3) / ATLAS_WIDTH_PX;
    const su1 = (px0 + 6) / ATLAS_WIDTH_PX;
    const svTop = 1 - (py0 + 3) / ATLAS_HEIGHT_PX;
    const svBot = 1 - (py0 + 6) / ATLAS_HEIGHT_PX;

    const boxGeo = new THREE.BoxGeometry(keyW, keyH, keyD);
    const normAttr = boxGeo.getAttribute('normal') as THREE.BufferAttribute;
    const uvAttr = boxGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let v = 0; v < uvAttr.count; v++) {
      const du = uvAttr.getX(v);
      const dv = uvAttr.getY(v);
      if (normAttr.getY(v) > 0.5) {
        uvAttr.setXY(v, u0 + du * (u1 - u0), vBot + dv * (vTop - vBot));
      } else {
        uvAttr.setXY(v, su0 + du * (su1 - su0), svBot + dv * (svTop - svBot));
      }
    }

    const kx = -padW * 0.5 + (k.col + 0.5) * cellW;
    const kz = padStartZ + (k.row + 0.5) * cellD;
    boxGeo.translate(kx, baseKeyY, kz);
    keyBoxGeos.push(boxGeo);

    // Zero-draw Object3D anchor preserving `calc_key_<id>` scene-graph lookup & direct hit-test compatibility
    const keyAnchor = new THREE.Object3D();
    keyAnchor.name = `calc_key_${k.id}`;
    keyAnchor.position.set(kx, baseKeyY, kz);
    upperGroup.add(keyAnchor);
    keyAnchorMap.set(keyAnchor, k.id);

    keyEntries.push({
      id: k.id,
      keyIdx: i,
      vStart: i * VERTS_PER_KEY,
      vEnd: (i + 1) * VERTS_PER_KEY,
      kx,
      kz,
      anchor: keyAnchor,
      baseAnchorY: baseKeyY,
      press01: 0,
      appliedPress01: 0,
    });
  }

  const keypadGeo = trackGeo(
    mergeGeometries(keyBoxGeos, false) ?? new THREE.BoxGeometry(keyW, keyH, keyD),
  );
  for (let i = 0; i < keyBoxGeos.length; i++) {
    keyBoxGeos[i].dispose();
  }
  keypadGeo.computeBoundingBox();
  keypadGeo.computeBoundingSphere();

  const keypadPosAttr = keypadGeo.getAttribute('position') as THREE.BufferAttribute;
  const restKeypadY = new Float32Array(keypadPosAttr.count);
  for (let v = 0; v < keypadPosAttr.count; v++) {
    restKeypadY[v] = keypadPosAttr.getY(v);
  }

  const keypadMesh = new THREE.Mesh(keypadGeo, keypadMat);
  keypadMesh.name = 'calc_keypad_matrix';
  keypadMesh.castShadow = true;
  keypadMesh.receiveShadow = true;
  upperGroup.add(keypadMesh);

  const groundedBox = groundChassisBottomCenter(root, chassisGroup);

  const applyKeyDepression = (entry: (typeof keyEntries)[number]) => {
    const dy = -entry.press01 * keyH * 0.55;
    const maxV = Math.min(entry.vEnd, keypadPosAttr.count);
    for (let v = entry.vStart; v < maxV; v++) {
      keypadPosAttr.setY(v, restKeypadY[v] + dy);
    }
    entry.anchor.position.y = entry.baseAnchorY + dy;
    entry.appliedPress01 = entry.press01;
  };

  const pressKey = (keyId: CalcKeyId) => {
    calcState = stepCalculatorState(calcState, keyId);
    lcd.redraw(calcState);
    receipt?.redraw(calcState.tapeLines);
    const entry = keyEntries.find((e) => e.id === keyId);
    if (entry) {
      entry.press01 = 1.0;
      applyKeyDepression(entry);
      keypadPosAttr.needsUpdate = true;
    }
    if (typeof window !== 'undefined') {
      foleySynth.playUiTone(
        keyId === '=' ? 980 : keyId === 'AC' ? 620 : 820,
        0.055,
        'triangle',
        0.11,
      );
    }
  };

  const getOverlaySnapshot = (): CalculatorOverlaySnapshot => ({
    kind: 'calculator',
    modelName: isVintage
      ? 'Vintage Printing Adding Machine'
      : isSci
        ? 'Scientific Engineering Calculator'
        : '12-Digit Solar Desk Calculator',
    archetype: isVintage ? 'printing' : isSci ? 'scientific' : 'desktop',
    display: calcState.display,
    expressionLine: calcState.expressionLine,
    memory: calcState.memory,
    error: calcState.error,
    degMode: calcState.degMode,
    lastKey: calcState.lastKey,
    tapeLines: calcState.tapeLines,
  });

  const coinCellWorldPos = new THREE.Vector3();
  coinBatteryAnchor.getWorldPosition(coinCellWorldPos);

  const topY = groundedBox.isEmpty() ? bodyH + 0.02 : groundedBox.max.y;
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'calc_hold_left',
      role: 'hand_grip_l',
      label: 'Calculator Palm Cradle',
      position: [
        Number((-bodyW * 0.45).toFixed(4)),
        Number(Math.max(0.012, topY * 0.45).toFixed(4)),
        0.02,
      ],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'calc_key_poke_r',
      role: 'hand_grip_r',
      label: 'Keypad Index Finger Zone',
      position: [
        Number((bodyW * 0.15).toFixed(4)),
        Number((topY + 0.015).toFixed(4)),
        Number((bodyD * 0.14).toFixed(4)),
      ],
      rotationEuler: [0, 0, 0],
    },
  ];

  const partSockets: PartSocket[] = [
    {
      id: 'calc_desk_footprint',
      socketId: 'calc_desk_footprint',
      label: 'Rubberized Desk Footplane',
      role: 'flange',
      protocol: 'Desktop Workstation Placement',
      position: [0, 0, 0],
      axis: [0, -1, 0],
      rotationEuler: [Math.PI / 2, 0, 0],
      interfaceSpec: { widthM: bodyW, thicknessM: 0.003 },
      connectsToId: 'table_desk_standing',
    },
    {
      id: 'calc_coin_cell_bay',
      socketId: 'calc_coin_cell_bay',
      label: 'CR2032 Dual-Power Cell Bay',
      role: 'receptacle',
      protocol: '3V Lithium Coin Cell Bay',
      position: [
        Number(coinCellWorldPos.x.toFixed(4)),
        Number(coinCellWorldPos.y.toFixed(4)),
        Number(coinCellWorldPos.z.toFixed(4)),
      ],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      interfaceSpec: { boreDiameterM: 0.02, thicknessM: 0.0032 },
      connectsToId: 'pcb_board_maker_v1',
    },
  ];

  const basePcbY = pcbGroup.position.y;
  const baseUpperY = upperGroup.position.y;
  const _hitLocalScratch = new THREE.Vector3();

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    interactiveBridge: {
      getState: getOverlaySnapshot,
      dispatchAction: (action, payload) => {
        if (action === 'press_key' && payload) {
          pressKey(payload as CalcKeyId);
          return;
        }
        if (action === 'toggle_deg') {
          calcState = { ...calcState, degMode: !calcState.degMode };
          lcd.redraw(calcState);
          return { toast: calcState.degMode ? 'Angle mode: Degrees' : 'Angle mode: Radians' };
        }
        if (action === 'demo_pi') {
          pressKey('AC');
          pressKey('π');
          pressKey('×');
          pressKey('2');
          pressKey('=');
          return { toast: 'Computed 2π on 3D LCD' };
        }
      },
      handlePointerHit: (hit) => {
        // 1. Fast triangle faceIndex resolution on the 1-draw merged keypad mesh (12 triangles per key)
        if (hit.object === keypadMesh) {
          if (typeof hit.faceIndex === 'number' && Number.isFinite(hit.faceIndex) && hit.faceIndex >= 0) {
            const keyIdx = Math.floor(hit.faceIndex / TRIS_PER_KEY);
            if (keyIdx >= 0 && keyIdx < keyEntries.length) {
              const kId = keyEntries[keyIdx].id;
              pressKey(kId);
              return { handled: true, toast: `Key ${kId} → ${calcState.display}` };
            }
          }
          // Fallback world-point nearest-cell lookup when faceIndex is omitted
          if (hit.point) {
            upperGroup.updateMatrixWorld(true);
            _hitLocalScratch.copy(hit.point);
            upperGroup.worldToLocal(_hitLocalScratch);
            let bestEntry: (typeof keyEntries)[number] | null = null;
            let bestDistSq = Infinity;
            const maxSnapX = cellW * 0.6;
            const maxSnapZ = cellD * 0.6;
            for (let i = 0; i < keyEntries.length; i++) {
              const e = keyEntries[i];
              const dx = Math.abs(_hitLocalScratch.x - e.kx);
              const dz = Math.abs(_hitLocalScratch.z - e.kz);
              if (dx <= maxSnapX && dz <= maxSnapZ) {
                const d2 = dx * dx + dz * dz;
                if (d2 < bestDistSq) {
                  bestDistSq = d2;
                  bestEntry = e;
                }
              }
            }
            if (bestEntry) {
              pressKey(bestEntry.id);
              return { handled: true, toast: `Key ${bestEntry.id} → ${calcState.display}` };
            }
          }
        }

        // 2. Named key anchor lookup (`calc_key_<id>`) for direct object-targeted tests
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          const kId = keyAnchorMap.get(obj);
          if (kId) {
            pressKey(kId);
            return { handled: true, toast: `Key ${kId} → ${calcState.display}` };
          }
          obj = obj.parent;
        }
        return { handled: false };
      },
      handleKeyDown: (rawKey) => {
        const mapped = mapKeyboardKeyToCalcKey(rawKey);
        if (!mapped) return { handled: false };
        pressKey(mapped);
        return { handled: true };
      },
    },
    update: (dt, _elapsed, explodeM) => {
      // Smooth spring return of depressed 3D keycap vertices inside merged `calc_keypad_matrix`
      let keypadDirty = false;
      for (let i = 0; i < keyEntries.length; i++) {
        const entry = keyEntries[i];
        if (entry.press01 > 0.001) {
          entry.press01 = Math.max(0, entry.press01 - dt * 7.5);
        } else {
          entry.press01 = 0;
        }
        if (Math.abs(entry.press01 - entry.appliedPress01) > 1e-6) {
          applyKeyDepression(entry);
          keypadDirty = true;
        }
      }
      if (keypadDirty) {
        keypadPosAttr.needsUpdate = true;
      }

      pcbGroup.position.y = basePcbY + explodeM * 0.14;
      upperGroup.position.y = baseUpperY + explodeM * 0.28;
      if (paperRollGroup) {
        paperRollGroup.position.z = -bodyD * 0.52 - explodeM * 0.12;
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
