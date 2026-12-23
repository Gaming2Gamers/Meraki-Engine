import * as THREE from 'three';
import { hash01 } from '../../utils/hash';
import {
  computeImageDrawRect,
  PhotoFitMode,
  PhotoPaperLook,
} from './framePhotoMath';

export interface UploadedPhotoSlot {
  /** Original uploaded filename (null when showing a built-in household sample) */
  fileName: string | null;
  /** Decoded browser image element (null in headless Node unit tests or when using sample) */
  image: HTMLImageElement | null;
  /** Data URL stored for switching frames seamlessly without re-uploading */
  dataUrl: string | null;
  naturalWidth: number;
  naturalHeight: number;
  /** User-applied 90-degree clockwise rotations (0, 1, 2, 3) */
  rotationQuarterTurns: number;
  /** Built-in household sample photo index (0..4) when no user photo is uploaded */
  sampleIndex: number;
}

export interface PhotoFrameStoreState {
  slots: [UploadedPhotoSlot, UploadedPhotoSlot, UploadedPhotoSlot];
  activeSlot: number;
  fitMode: PhotoFitMode;
  paperLook: PhotoPaperLook;
  version: number;
}

export const HOUSEHOLD_SAMPLE_NAMES = [
  'Golden Hour Beach',
  'Sunlit Autumn Park',
  'Alpine Lake Cabin',
  'Botanical Vase Still Life',
  'Warm Coastal Cottage',
] as const;

function createDefaultSlot(sampleIndex: number): UploadedPhotoSlot {
  return {
    fileName: null,
    image: null,
    dataUrl: null,
    naturalWidth: 1000,
    naturalHeight: 1250, // Classic 8×10" household portrait default
    rotationQuarterTurns: 0,
    sampleIndex: sampleIndex % HOUSEHOLD_SAMPLE_NAMES.length,
  };
}

class PhotoFrameStore {
  private state: PhotoFrameStoreState = {
    slots: [createDefaultSlot(0), createDefaultSlot(1), createDefaultSlot(2)],
    activeSlot: 0,
    fitMode: 'auto_frame',
    paperLook: 'home_print',
    version: 1,
  };

  private listeners = new Set<() => void>();

  public getState(): PhotoFrameStoreState {
    return this.state;
  }

  public getSlot(slotIndex: number): UploadedPhotoSlot {
    const idx = Math.max(0, Math.min(2, Math.floor(slotIndex)));
    return this.state.slots[idx];
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.state = { ...this.state, version: this.state.version + 1 };
    for (const fn of this.listeners) fn();
  }

  public setActiveSlot(slotIndex: number): void {
    const idx = Math.max(0, Math.min(2, Math.floor(slotIndex)));
    if (this.state.activeSlot === idx) return;
    this.state.activeSlot = idx;
    this.emit();
  }

  public setFitMode(mode: PhotoFitMode): void {
    if (this.state.fitMode === mode) return;
    this.state.fitMode = mode;
    this.emit();
  }

  public setPaperLook(look: PhotoPaperLook): void {
    if (this.state.paperLook === look) return;
    this.state.paperLook = look;
    this.emit();
  }

  public rotateSlot90(slotIndex = this.state.activeSlot): { effectiveW: number; effectiveH: number } {
    const idx = Math.max(0, Math.min(2, Math.floor(slotIndex)));
    const slot = this.state.slots[idx];
    slot.rotationQuarterTurns = (slot.rotationQuarterTurns + 1) % 4;
    this.emit();
    return this.getEffectiveDimensions(idx);
  }

  public cycleSample(slotIndex = this.state.activeSlot): string {
    const idx = Math.max(0, Math.min(2, Math.floor(slotIndex)));
    const slot = this.state.slots[idx];
    slot.fileName = null;
    slot.image = null;
    slot.dataUrl = null;
    slot.rotationQuarterTurns = 0;
    slot.sampleIndex = (slot.sampleIndex + 1) % HOUSEHOLD_SAMPLE_NAMES.length;
    slot.naturalWidth = slot.sampleIndex === 2 ? 1400 : slot.sampleIndex === 4 ? 1200 : 1000;
    slot.naturalHeight = slot.sampleIndex === 2 ? 1000 : slot.sampleIndex === 4 ? 1200 : 1250;
    this.emit();
    return HOUSEHOLD_SAMPLE_NAMES[slot.sampleIndex];
  }

  public clearUploadedPhoto(slotIndex = this.state.activeSlot): void {
    const idx = Math.max(0, Math.min(2, Math.floor(slotIndex)));
    const prevSample = this.state.slots[idx].sampleIndex;
    this.state.slots[idx] = createDefaultSlot(prevSample);
    this.emit();
  }

  public getEffectiveDimensions(slotIndex = this.state.activeSlot): { effectiveW: number; effectiveH: number } {
    const slot = this.getSlot(slotIndex);
    const swapped = slot.rotationQuarterTurns % 2 === 1;
    return {
      effectiveW: swapped ? slot.naturalHeight : slot.naturalWidth,
      effectiveH: swapped ? slot.naturalWidth : slot.naturalHeight,
    };
  }

  /**
   * Decodes a user-uploaded Data URL (from FileReader) and assigns it to the target slot.
   * Returns exact natural pixel dimensions so the caller can auto-size the 3D frame immediately!
   */
  public loadUploadedDataUrl(
    dataUrl: string,
    fileName: string,
    slotIndex = this.state.activeSlot,
  ): Promise<{ width: number; height: number; fileName: string; slotIndex: number }> {
    const idx = Math.max(0, Math.min(2, Math.floor(slotIndex)));
    if (typeof Image === 'undefined') {
      // Headless Node unit test fallback
      this.state.slots[idx] = {
        fileName,
        image: null,
        dataUrl,
        naturalWidth: 1600,
        naturalHeight: 1066,
        rotationQuarterTurns: 0,
        sampleIndex: this.state.slots[idx].sampleIndex,
      };
      this.emit();
      return Promise.resolve({ width: 1600, height: 1066, fileName, slotIndex: idx });
    }

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const width = img.naturalWidth || img.width || 1000;
        const height = img.naturalHeight || img.height || 1000;
        this.state.slots[idx] = {
          fileName,
          image: img,
          dataUrl,
          naturalWidth: width,
          naturalHeight: height,
          rotationQuarterTurns: 0,
          sampleIndex: this.state.slots[idx].sampleIndex,
        };
        this.emit();
        resolve({ width, height, fileName, slotIndex: idx });
      };
      img.onerror = () => reject(new Error('Could not decode uploaded image file'));
      img.src = dataUrl;
    });
  }

  public resetAll(): void {
    this.state = {
      slots: [createDefaultSlot(0), createDefaultSlot(1), createDefaultSlot(2)],
      activeSlot: 0,
      fitMode: 'auto_frame',
      paperLook: 'home_print',
      version: this.state.version + 1,
    };
    for (const fn of this.listeners) fn();
  }
}

export const photoFrameStore = new PhotoFrameStore();

/**
 * Paints rich, warm, authentic-looking household photographs procedurally on an HTML5 Canvas
 * so every frame looks like a cherished home print right out of the box before upload.
 */
function paintHouseholdSamplePhoto(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sampleIndex: number,
  seed: number,
): void {
  const sIdx = ((sampleIndex % 5) + 5) % 5;

  if (sIdx === 0) {
    // 1. Golden Hour Family Beach Sunset
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#3a5d8c');
    sky.addColorStop(0.42, '#d68362');
    sky.addColorStop(0.78, '#f6be7a');
    sky.addColorStop(1, '#fce7b2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.64);

    // Warm sun glow
    const sunX = w * 0.62;
    const sunY = h * 0.54;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, w * 0.02, sunX, sunY, w * 0.34);
    sunGrad.addColorStop(0, 'rgba(255,250,224,0.96)');
    sunGrad.addColorStop(0.28, 'rgba(255,212,138,0.68)');
    sunGrad.addColorStop(1, 'rgba(255,180,108,0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h * 0.72);

    // Distant coastal headland
    ctx.fillStyle = '#5c4b5c';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.58);
    ctx.quadraticCurveTo(w * 0.22, h * 0.48, w * 0.44, h * 0.58);
    ctx.lineTo(0, h * 0.6);
    ctx.closePath();
    ctx.fill();

    // Sunlit ocean with shimmering water path
    const sea = ctx.createLinearGradient(0, h * 0.58, 0, h * 0.82);
    sea.addColorStop(0, '#4d6a87');
    sea.addColorStop(0.55, '#3b5c78');
    sea.addColorStop(1, '#688394');
    ctx.fillStyle = sea;
    ctx.fillRect(0, h * 0.58, w, h * 0.24);

    // Golden sun reflection ripples
    for (let i = 0; i < 42; i++) {
      const t = i / 42;
      const ry = h * (0.59 + t * 0.22);
      const rw = w * (0.04 + t * 0.22) * (0.65 + hash01(i * 11, seed) * 0.6);
      const rx = sunX + (hash01(i * 17, seed) - 0.5) * w * 0.08 * (1 + t);
      ctx.fillStyle = `rgba(255, 224, 152, ${(0.55 - t * 0.32).toFixed(2)})`;
      ctx.fillRect(rx - rw * 0.5, ry, rw, Math.max(2, h * 0.004));
    }

    // Warm sandy beach & gentle surf foam
    const sand = ctx.createLinearGradient(0, h * 0.78, 0, h);
    sand.addColorStop(0, '#d7b58a');
    sand.addColorStop(1, '#a98258');
    ctx.fillStyle = sand;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.79);
    ctx.quadraticCurveTo(w * 0.48, h * 0.75, w, h * 0.83);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 248, 232, 0.72)';
    ctx.lineWidth = Math.max(3, h * 0.009);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.79);
    ctx.quadraticCurveTo(w * 0.48, h * 0.75, w, h * 0.83);
    ctx.stroke();

    // Warm sunlit family silhouettes walking by the shoreline
    const drawPerson = (px: number, py: number, scale: number) => {
      ctx.fillStyle = '#3d2c2e';
      // Soft ground shadow
      ctx.fillStyle = 'rgba(42, 28, 26, 0.28)';
      ctx.beginPath();
      ctx.ellipse(px - scale * 18, py + 2, scale * 22, scale * 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3c2a2c';
      // Head
      ctx.beginPath();
      ctx.arc(px, py - scale * 54, scale * 8.5, 0, Math.PI * 2);
      ctx.fill();
      // Torso & legs
      ctx.beginPath();
      ctx.roundRect(px - scale * 9, py - scale * 44, scale * 18, scale * 26, scale * 5);
      ctx.fill();
      ctx.fillRect(px - scale * 7, py - scale * 19, scale * 5.5, scale * 20);
      ctx.fillRect(px + scale * 1.5, py - scale * 19, scale * 5.5, scale * 20);
    };
    const sc = Math.min(w, h) / 420;
    drawPerson(w * 0.38, h * 0.85, sc * 1.05);
    drawPerson(w * 0.47, h * 0.855, sc * 0.94);
    drawPerson(w * 0.545, h * 0.865, sc * 0.62);
  } else if (sIdx === 1) {
    // 2. Sunlit Autumn Park Path with Golden Foliage & Soft Bokeh
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#a8c6df');
    bg.addColorStop(0.35, '#f2d399');
    bg.addColorStop(0.65, '#c47b3b');
    bg.addColorStop(1, '#5d4732');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Sunlit winding park path
    const pathGrad = ctx.createLinearGradient(0, h * 0.56, 0, h);
    pathGrad.addColorStop(0, '#e3c79b');
    pathGrad.addColorStop(1, '#9c7a52');
    ctx.fillStyle = pathGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.45, h * 0.56);
    ctx.quadraticCurveTo(w * 0.55, h * 0.72, w * 0.86, h);
    ctx.lineTo(w * 0.14, h);
    ctx.quadraticCurveTo(w * 0.36, h * 0.74, w * 0.45, h * 0.56);
    ctx.closePath();
    ctx.fill();

    // Tree trunks flanking the path
    const trunks = [
      { x: 0.14, w: 0.055, y0: 0.18, y1: 0.88 },
      { x: 0.83, w: 0.06, y0: 0.12, y1: 0.92 },
      { x: 0.31, w: 0.032, y0: 0.28, y1: 0.68 },
      { x: 0.67, w: 0.035, y0: 0.25, y1: 0.71 },
    ];
    ctx.fillStyle = '#4a3527';
    for (const tr of trunks) {
      ctx.fillRect(w * tr.x, h * tr.y0, w * tr.w, h * (tr.y1 - tr.y0));
    }

    // Golden-amber & crimson autumn leaf canopy clusters + sunlit bokeh
    const leafColors = ['#e08e2c', '#c85024', '#f2bd44', '#a83c20', '#d87628'];
    for (let i = 0; i < 160; i++) {
      const lx = hash01(i * 19 + 1, seed) * w;
      const ly = hash01(i * 23 + 2, seed) * h * 0.62;
      const lr = (0.025 + hash01(i * 29 + 3, seed) * 0.06) * Math.min(w, h);
      ctx.fillStyle = leafColors[i % leafColors.length];
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fallen autumn leaves on path
    for (let i = 0; i < 95; i++) {
      const lx = hash01(i * 31 + 7, seed) * w;
      const ly = h * (0.62 + hash01(i * 37 + 9, seed) * 0.38);
      ctx.fillStyle = leafColors[(i + 2) % leafColors.length];
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.ellipse(lx, ly, w * 0.012, h * 0.006, hash01(i, seed) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (sIdx === 2) {
    // 3. Alpine Lake & Cozy Timber Cabin Reflection
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
    sky.addColorStop(0, '#5a82ad');
    sky.addColorStop(0.6, '#b5cfe0');
    sky.addColorStop(1, '#f4dfc2');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.58);

    // Snow-capped mountain ridge
    ctx.fillStyle = '#5c6f82';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    ctx.lineTo(w * 0.18, h * 0.29);
    ctx.lineTo(w * 0.36, h * 0.44);
    ctx.lineTo(w * 0.58, h * 0.21);
    ctx.lineTo(w * 0.82, h * 0.41);
    ctx.lineTo(w, h * 0.31);
    ctx.lineTo(w, h * 0.58);
    ctx.closePath();
    ctx.fill();

    // Snow highlights on peaks
    ctx.fillStyle = '#f2f5f8';
    ctx.beginPath();
    ctx.moveTo(w * 0.58, h * 0.21);
    ctx.lineTo(w * 0.51, h * 0.31);
    ctx.lineTo(w * 0.57, h * 0.29);
    ctx.lineTo(w * 0.65, h * 0.32);
    ctx.closePath();
    ctx.fill();

    // Evergreen pine tree line
    ctx.fillStyle = '#254231';
    for (let i = 0; i < 48; i++) {
      const px = (i / 47) * w;
      const ph = h * (0.07 + hash01(i * 13, seed) * 0.09);
      ctx.beginPath();
      ctx.moveTo(px, h * 0.57 - ph);
      ctx.lineTo(px - w * 0.025, h * 0.57);
      ctx.lineTo(px + w * 0.025, h * 0.57);
      ctx.closePath();
      ctx.fill();
    }

    // Mirror turquoise alpine lake
    const lake = ctx.createLinearGradient(0, h * 0.57, 0, h);
    lake.addColorStop(0, '#447082');
    lake.addColorStop(0.5, '#2f5d70');
    lake.addColorStop(1, '#1d3c4a');
    ctx.fillStyle = lake;
    ctx.fillRect(0, h * 0.57, w, h * 0.43);

    // Subtle reflected mountain silhouette & warm cabin window glow
    ctx.fillStyle = 'rgba(244, 223, 194, 0.22)';
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.58);
    ctx.lineTo(w * 0.58, h * 0.88);
    ctx.lineTo(w * 0.76, h * 0.58);
    ctx.closePath();
    ctx.fill();

    // Cozy timber cabin on right bank with glowing golden window
    const cx = w * 0.72;
    const cy = h * 0.53;
    ctx.fillStyle = '#5c3c28';
    ctx.fillRect(cx, cy, w * 0.13, h * 0.065);
    ctx.fillStyle = '#3b2419';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.015, cy);
    ctx.lineTo(cx + w * 0.065, cy - h * 0.048);
    ctx.lineTo(cx + w * 0.145, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd670';
    ctx.fillRect(cx + w * 0.032, cy + h * 0.02, w * 0.028, h * 0.024);
    ctx.fillStyle = 'rgba(255, 214, 112, 0.36)';
    ctx.fillRect(cx + w * 0.028, h * 0.61, w * 0.036, h * 0.14);
  } else if (sIdx === 3) {
    // 4. Sunlit Botanical Ceramic Vase Still Life
    const wall = ctx.createLinearGradient(0, 0, w, h);
    wall.addColorStop(0, '#ebe3d5');
    wall.addColorStop(0.65, '#dcd0bd');
    wall.addColorStop(1, '#c8b8a2');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);

    // Diagonal window sunlight beam
    ctx.fillStyle = 'rgba(255, 250, 238, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.08);
    ctx.lineTo(w * 0.72, 0);
    ctx.lineTo(w * 0.32, h);
    ctx.lineTo(0, h * 0.72);
    ctx.closePath();
    ctx.fill();

    // Wooden tabletop
    ctx.fillStyle = '#8b6343';
    ctx.fillRect(0, h * 0.74, w, h * 0.26);

    // Soft cast shadow on table
    ctx.fillStyle = 'rgba(56, 36, 22, 0.26)';
    ctx.beginPath();
    ctx.ellipse(w * 0.55, h * 0.81, w * 0.19, h * 0.038, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eucalyptus & olive stems
    ctx.strokeStyle = '#486342';
    ctx.lineWidth = Math.max(3, w * 0.007);
    const stems = [
      [0.5, 0.56, 0.32, 0.24],
      [0.5, 0.56, 0.44, 0.16],
      [0.5, 0.56, 0.59, 0.19],
      [0.5, 0.56, 0.7, 0.28],
    ];
    for (const [x0, y0, x1, y1] of stems) {
      ctx.beginPath();
      ctx.moveTo(w * x0, h * y0);
      ctx.quadraticCurveTo(w * ((x0 + x1) * 0.5), h * (y0 - 0.16), w * x1, h * y1);
      ctx.stroke();
    }
    // Blossoms & leaves
    const blooms = [
      { x: 0.34, y: 0.29, r: 0.052, c: '#d87a56' },
      { x: 0.46, y: 0.22, r: 0.06, c: '#f2eadc' },
      { x: 0.59, y: 0.26, r: 0.056, c: '#e5a454' },
      { x: 0.67, y: 0.35, r: 0.048, c: '#c95e4a' },
      { x: 0.42, y: 0.38, r: 0.045, c: '#5c7d54' },
      { x: 0.56, y: 0.39, r: 0.046, c: '#4d6f49' },
    ];
    for (const b of blooms) {
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.arc(w * b.x, h * b.y, Math.min(w, h) * b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hand-thrown terracotta ceramic vase
    const vaseGrad = ctx.createLinearGradient(w * 0.36, 0, w * 0.64, 0);
    vaseGrad.addColorStop(0, '#9c5238');
    vaseGrad.addColorStop(0.38, '#d4825c');
    vaseGrad.addColorStop(1, '#783a26');
    ctx.fillStyle = vaseGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.44, h * 0.52);
    ctx.bezierCurveTo(w * 0.33, h * 0.62, w * 0.36, h * 0.78, w * 0.42, h * 0.81);
    ctx.lineTo(w * 0.58, h * 0.81);
    ctx.bezierCurveTo(w * 0.64, h * 0.78, w * 0.67, h * 0.62, w * 0.56, h * 0.52);
    ctx.closePath();
    ctx.fill();
  } else {
    // 5. Warm Coastal Cottage & Wildflower Meadow
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.54);
    sky.addColorStop(0, '#6a98c4');
    sky.addColorStop(1, '#e8eef0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.55);

    // Rolling sunlit green meadow
    const hill = ctx.createLinearGradient(0, h * 0.52, 0, h);
    hill.addColorStop(0, '#6e9450');
    hill.addColorStop(1, '#446834');
    ctx.fillStyle = hill;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    ctx.quadraticCurveTo(w * 0.5, h * 0.46, w, h * 0.58);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Whitewashed cottage with terracotta roof
    ctx.fillStyle = '#f2ede4';
    ctx.fillRect(w * 0.36, h * 0.44, w * 0.28, h * 0.16);
    ctx.fillStyle = '#b45a3c';
    ctx.beginPath();
    ctx.moveTo(w * 0.33, h * 0.445);
    ctx.lineTo(w * 0.5, h * 0.34);
    ctx.lineTo(w * 0.67, h * 0.445);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4c6d85';
    ctx.fillRect(w * 0.47, h * 0.51, w * 0.06, h * 0.09);
    ctx.fillStyle = '#f2c86c';
    ctx.fillRect(w * 0.4, h * 0.49, w * 0.045, h * 0.045);
    ctx.fillRect(w * 0.555, h * 0.49, w * 0.045, h * 0.045);

    // Wildflowers dotting the foreground
    const flowerCols = ['#f7e38c', '#f5f5f2', '#e88b7a', '#b9a6e8'];
    for (let i = 0; i < 120; i++) {
      const fx = hash01(i * 17 + 4, seed) * w;
      const fy = h * (0.62 + hash01(i * 29 + 5, seed) * 0.36);
      ctx.fillStyle = flowerCols[i % flowerCols.length];
      ctx.beginPath();
      ctx.arc(fx, fy, Math.max(2, w * 0.007), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Renders either a user-uploaded photo OR a built-in household photo onto a high-res
 * Three.js CanvasTexture with authentic silver-halide/lustre household photo toning,
 * subtle inner mat-bevel contact shadow, and realistic fine paper grain.
 */
export function buildHouseholdPhotoTexture(params: {
  slot: UploadedPhotoSlot;
  openingAspect: number;
  fitMode: PhotoFitMode;
  paperLook: PhotoPaperLook;
  hasMatBevel: boolean;
  seed: number;
  maxAnisotropy?: number;
  disposables: Array<{ dispose: () => void }>;
}): THREE.Texture {
  const aspect = Math.max(0.45, Math.min(2.2, params.openingAspect));
  // Crisp high-res texture matching opening aspect ratio (up to 1024px long side)
  const longSide = 1024;
  const cw = aspect >= 1 ? longSide : Math.max(256, Math.round(longSide * aspect));
  const ch = aspect >= 1 ? Math.max(256, Math.round(longSide / aspect)) : longSide;

  if (typeof document === 'undefined') {
    // Headless Node unit test fallback: deterministic 4x4 sRGB DataTexture
    const data = new Uint8Array(4 * 4 * 4);
    for (let i = 0; i < 16; i++) {
      data[i * 4] = 216;
      data[i * 4 + 1] = 198;
      data[i * 4 + 2] = 176;
      data[i * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, 4, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    params.disposables.push(tex);
    return tex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;

  // 1. Warm archival photo paper base (shows through when Border Fit mode is selected)
  ctx.fillStyle = params.paperLook === 'vintage_film' ? '#f5ecd9' : '#f9f7f2';
  ctx.fillRect(0, 0, cw, ch);

  // 2. Draw user-uploaded photo (handling 90° rotation + auto-fit/cover/border crop) OR procedural household photo
  const { slot, fitMode, paperLook } = params;
  if (slot.image && slot.naturalWidth > 0 && slot.naturalHeight > 0) {
    const qTurns = ((slot.rotationQuarterTurns % 4) + 4) % 4;
    let srcCanvas: HTMLImageElement | HTMLCanvasElement = slot.image;
    let srcW = slot.naturalWidth;
    let srcH = slot.naturalHeight;

    if (qTurns !== 0) {
      const rotCanvas = document.createElement('canvas');
      const swap = qTurns % 2 === 1;
      rotCanvas.width = swap ? srcH : srcW;
      rotCanvas.height = swap ? srcW : srcH;
      const rctx = rotCanvas.getContext('2d')!;
      rctx.translate(rotCanvas.width * 0.5, rotCanvas.height * 0.5);
      rctx.rotate((qTurns * Math.PI) / 2);
      rctx.drawImage(slot.image, -srcW * 0.5, -srcH * 0.5, srcW, srcH);
      srcCanvas = rotCanvas;
      srcW = rotCanvas.width;
      srcH = rotCanvas.height;
    }

    const rect = computeImageDrawRect(srcW, srcH, cw, ch, fitMode);
    ctx.save();
    if (paperLook === 'heirloom_bw') {
      ctx.filter = 'grayscale(100%) contrast(1.06) sepia(12%)';
    } else if (paperLook === 'vintage_film') {
      ctx.filter = 'sepia(24%) saturate(0.92) contrast(0.96) brightness(1.03)';
    } else if (paperLook === 'home_print') {
      // Gentle living-room lustre photo paper warmth & natural highlight rolloff
      ctx.filter = 'contrast(0.98) saturate(0.97) sepia(6%)';
    }
    ctx.drawImage(srcCanvas, rect.sx, rect.sy, rect.sw, rect.sh, rect.dx, rect.dy, rect.dw, rect.dh);
    ctx.restore();

    if (rect.borderPx > 0) {
      // Hairline silver-halide photo edge shadow around inset print
      ctx.strokeStyle = 'rgba(40, 34, 28, 0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(rect.dx, rect.dy, rect.dw, rect.dh);
    }
  } else {
    ctx.save();
    if (paperLook === 'heirloom_bw') {
      ctx.filter = 'grayscale(100%) contrast(1.06) sepia(12%)';
    } else if (paperLook === 'vintage_film') {
      ctx.filter = 'sepia(24%) saturate(0.92) contrast(0.96) brightness(1.03)';
    }
    if (fitMode === 'border_fit') {
      const b = Math.round(Math.min(cw, ch) * 0.055);
      ctx.save();
      ctx.beginPath();
      ctx.rect(b, b, cw - b * 2, ch - b * 2);
      ctx.clip();
      ctx.translate(b, b);
      paintHouseholdSamplePhoto(ctx, cw - b * 2, ch - b * 2, slot.sampleIndex, params.seed);
      ctx.restore();
      ctx.strokeStyle = 'rgba(40, 34, 28, 0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(b, b, cw - b * 2, ch - b * 2);
    } else {
      paintHouseholdSamplePhoto(ctx, cw, ch, slot.sampleIndex, params.seed);
    }
    ctx.restore();
  }

  // 3. Household Photo Paper Finishing: subtle warm lustre lift, paper micro-grain & mat bevel contact shadow
  if (paperLook === 'home_print' || paperLook === 'vintage_film') {
    // Subtle lifted matte/lustre ink shadow floor so photos feel physically printed on paper, not backlit screens
    ctx.fillStyle = paperLook === 'vintage_film' ? 'rgba(248, 232, 200, 0.06)' : 'rgba(252, 246, 236, 0.035)';
    ctx.fillRect(0, 0, cw, ch);
  }

  // Ultra-subtle deterministic lustre photo paper grain
  const grainAlpha = paperLook === 'vintage_film' ? 0.055 : paperLook === 'original' ? 0.012 : 0.024;
  ctx.fillStyle = `rgba(32, 28, 24, ${grainAlpha})`;
  for (let i = 0; i < 900; i++) {
    const gx = hash01(i * 13 + 3, params.seed) * cw;
    const gy = hash01(i * 19 + 7, params.seed) * ch;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Real physical contact shadow cast onto the print perimeter by the recessed beveled matboard/rabbet
  const edgeDepth = Math.round(Math.min(cw, ch) * (params.hasMatBevel ? 0.042 : 0.025));
  const topGrad = ctx.createLinearGradient(0, 0, 0, edgeDepth * 1.35);
  topGrad.addColorStop(0, 'rgba(18, 14, 10, 0.32)');
  topGrad.addColorStop(1, 'rgba(18, 14, 10, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, cw, edgeDepth * 1.35);

  const leftGrad = ctx.createLinearGradient(0, 0, edgeDepth, 0);
  leftGrad.addColorStop(0, 'rgba(18, 14, 10, 0.24)');
  leftGrad.addColorStop(1, 'rgba(18, 14, 10, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, edgeDepth, ch);

  const rightGrad = ctx.createLinearGradient(cw, 0, cw - edgeDepth * 0.75, 0);
  rightGrad.addColorStop(0, 'rgba(18, 14, 10, 0.14)');
  rightGrad.addColorStop(1, 'rgba(18, 14, 10, 0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(cw - edgeDepth * 0.75, 0, edgeDepth * 0.75, ch);

  const botGrad = ctx.createLinearGradient(0, ch, 0, ch - edgeDepth * 0.7);
  botGrad.addColorStop(0, 'rgba(18, 14, 10, 0.14)');
  botGrad.addColorStop(1, 'rgba(18, 14, 10, 0)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, ch - edgeDepth * 0.7, cw, edgeDepth * 0.7);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = params.maxAnisotropy ?? 8;
  tex.needsUpdate = true;
  params.disposables.push(tex);
  return tex;
}
