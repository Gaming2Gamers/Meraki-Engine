import * as THREE from 'three';
import { hash01 } from '../../utils/hash';

export interface BbqTexturePack {
  thermometerDialTex: THREE.Texture;
  brushedSteelTex: THREE.Texture;
  emberBedTex: THREE.Texture;
  woodShelfTex: THREE.Texture;
  dispose: () => void;
}

/**
 * Generates crisp procedural canvas textures for the BBQ Lid Bi-Metal Thermometer Dial,
 * brushed 304 stainless steel grain, glowing hardwood charcoal ember bed, and butcher-block side shelf.
 */
export function createBbqTexturePack(seed: number): BbqTexturePack {
  const makeCanvas = (w: number, h: number) => {
    if (typeof document === 'undefined') {
      return null;
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  const makeTexture = (canvas: HTMLCanvasElement | null, repeat = false): THREE.Texture => {
    const tex: THREE.Texture = canvas
      ? new THREE.CanvasTexture(canvas)
      : new THREE.DataTexture(new Uint8Array([180, 180, 180, 255, 180, 180, 180, 255, 180, 180, 180, 255, 180, 180, 180, 255]), 2, 2);
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  // 1. Classic Analog Bi-Metal Lid Thermometer Gauge (100°F - 700°F with SMOKE / BBQ / SEAR zones)
  const dialCanvas = makeCanvas(256, 256);
  if (dialCanvas) {
    const ctx = dialCanvas.getContext('2d')!;
    const cx = 128;
    const cy = 128;
    ctx.fillStyle = '#f5f2ea';
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();

    // Colored heat-zone arcs (SMOKE amber, BBQ/ROAST orange, SEAR crimson)
    const arc = (startDeg: number, endDeg: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, 94, (startDeg * Math.PI) / 180, (endDeg * Math.PI) / 180);
      ctx.stroke();
    };
    arc(140, 210, '#38bdf8'); // Warm
    arc(210, 275, '#f59e0b'); // Smoke 225-325°F
    arc(275, 340, '#ea580c'); // Roast 325-475°F
    arc(340, 400, '#dc2626'); // Sear 475-700°F

    // Tick marks & numbers
    ctx.strokeStyle = '#181c24';
    ctx.fillStyle = '#181c24';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labels = ['100', '200', '300', '400', '500', '600', '700'];
    for (let i = 0; i < labels.length; i++) {
      const a = ((140 + (i / (labels.length - 1)) * 260) * Math.PI) / 180;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + cos * 82, cy + sin * 82);
      ctx.lineTo(cx + cos * 105, cy + sin * 105);
      ctx.stroke();
      ctx.fillText(labels[i], cx + cos * 64, cy + sin * 64);
    }

    ctx.font = 'bold 14px sans-serif';
    ctx.fillStyle = '#525866';
    ctx.fillText('°F · PIT TEMP', cx, cy + 46);
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('MERAKI GRILL', cx, cy + 68);
  }
  const thermometerDialTex = makeTexture(dialCanvas, false);

  // 2. Brushed 304 Stainless Steel horizontal hairlines
  const steelCanvas = makeCanvas(256, 256);
  if (steelCanvas) {
    const ctx = steelCanvas.getContext('2d')!;
    ctx.fillStyle = '#d3dae3';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const n = hash01(y * 17, seed + 11);
      const alpha = 0.03 + n * 0.09;
      ctx.fillStyle = n > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(40,48,60,${alpha})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const brushedSteelTex = makeTexture(steelCanvas, true);

  // 3. Glowing Hardwood Charcoal & White Ash Ember Bed Texture
  const emberCanvas = makeCanvas(256, 256);
  if (emberCanvas) {
    const ctx = emberCanvas.getContext('2d')!;
    ctx.fillStyle = '#1b1414';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 240; i++) {
      const x = hash01(i * 3, seed + 29) * 256;
      const y = hash01(i * 3 + 1, seed + 29) * 256;
      const r = 4 + hash01(i * 3 + 2, seed + 29) * 14;
      const hot = hash01(i * 7, seed + 53);
      if (hot > 0.62) {
        ctx.fillStyle = hot > 0.85 ? '#ff9d2e' : '#ea3e15';
      } else if (hot > 0.35) {
        ctx.fillStyle = '#5c1f16';
      } else {
        ctx.fillStyle = '#2d292a';
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const emberBedTex = makeTexture(emberCanvas, true);

  // 4. Butcher-block Oak / Cedar Prep Shelf Wood Grain
  const woodCanvas = makeCanvas(256, 256);
  if (woodCanvas) {
    const ctx = woodCanvas.getContext('2d')!;
    const staves = 6;
    const sh = 256 / staves;
    for (let s = 0; s < staves; s++) {
      const tone = hash01(s * 19, seed + 71);
      const r = Math.round(138 + tone * 34);
      const g = Math.round(88 + tone * 26);
      const b = Math.round(48 + tone * 18);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, s * sh, 256, sh);
      ctx.fillStyle = 'rgba(42,22,10,0.38)';
      ctx.fillRect(0, s * sh, 256, 1.5);
      for (let gLine = 0; gLine < 10; gLine++) {
        const gy = s * sh + hash01(s * 31 + gLine, seed + 97) * sh;
        ctx.fillStyle = 'rgba(65,34,14,0.14)';
        ctx.fillRect(0, gy, 256, 1);
      }
    }
  }
  const woodShelfTex = makeTexture(woodCanvas, true);

  return {
    thermometerDialTex,
    brushedSteelTex,
    emberBedTex,
    woodShelfTex,
    dispose: () => {
      thermometerDialTex.dispose();
      brushedSteelTex.dispose();
      emberBedTex.dispose();
      woodShelfTex.dispose();
    },
  };
}
