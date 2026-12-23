import * as THREE from 'three';

function makeSafeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

/**
 * Procedural 256x256 rotary browning dial bezel plate (1 to 6 shade scale + tactile ticks).
 */
export function createToasterDialBezelTexture(
  shadeLevel: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  const c = makeSafeCanvas(256, 256);
  if (!c) return null;
  const { canvas, ctx } = c;

  ctx.fillStyle = '#151922';
  ctx.fillRect(0, 0, 256, 256);

  // Brushed metallic dial surround ring
  const grad = ctx.createRadialGradient(128, 128, 36, 128, 128, 124);
  grad.addColorStop(0, '#1e2430');
  grad.addColorStop(0.76, '#141922');
  grad.addColorStop(0.88, '#2b3242');
  grad.addColorStop(1, '#10141c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  // Shade arc from light golden (1) to deep toast (6)
  for (let i = 0; i < 6; i++) {
    const shade = i + 1;
    const t = i / 5;
    // Sweep -135 deg to +135 deg (top-oriented clockwise)
    const ang = -Math.PI * 0.5 + (-130 + t * 260) * (Math.PI / 180);
    const active = shade === shadeLevel;

    // Tick mark
    const r0 = 76;
    const r1 = active ? 91 : 86;
    ctx.strokeStyle = active ? '#f59e0b' : '#94a3b8';
    ctx.lineWidth = active ? 4 : 2.5;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(ang) * r0, 128 + Math.sin(ang) * r0);
    ctx.lineTo(128 + Math.cos(ang) * r1, 128 + Math.sin(ang) * r1);
    ctx.stroke();

    // Number label
    const rx = 128 + Math.cos(ang) * 107;
    const ry = 128 + Math.sin(ang) * 107;
    ctx.fillStyle = active ? '#fbbf24' : '#e2e8f0';
    ctx.font = active ? 'bold 23px sans-serif' : '600 19px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(shade), rx, ry);
  }

  // Bottom SHADE caption
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SHADE', 128, 224);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  return tex;
}

/**
 * Procedural 512x192 backlit toaster fascia legend plate (BAGEL / DEFROST / CANCEL + status bar).
 */
export interface ToasterFasciaTextureHandle {
  texture: THREE.CanvasTexture | null;
  redraw: (state: {
    shadeLevel: number;
    bagelMode: boolean;
    defrostMode: boolean;
    isToasting: boolean;
    progress01: number;
  }) => void;
}

export function createToasterFasciaTexture(
  disposables: Array<{ dispose: () => void }>,
): ToasterFasciaTextureHandle {
  const c = makeSafeCanvas(512, 160);
  if (!c) {
    return { texture: null, redraw: () => {} };
  }
  const { canvas, ctx } = c;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);

  const redraw: ToasterFasciaTextureHandle['redraw'] = ({
    shadeLevel,
    bagelMode,
    defrostMode,
    isToasting,
    progress01,
  }) => {
    ctx.fillStyle = '#0d1118';
    ctx.fillRect(0, 0, 512, 160);

    ctx.strokeStyle = '#293244';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 152);

    // Brand crest + shade readout
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('MERAKI CULINARY', 22, 34);

    ctx.fillStyle = isToasting ? '#fb923c' : '#94a3b8';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      isToasting ? `TOASTING ${Math.round(progress01 * 100)}%` : `READY · SHADE ${shadeLevel}`,
      490,
      34,
    );

    // Progress LED bar
    ctx.fillStyle = '#1b2230';
    ctx.fillRect(22, 48, 468, 12);
    const barW = Math.max(0, Math.min(1, progress01)) * 468;
    if (barW > 1) {
      const barGrad = ctx.createLinearGradient(22, 0, 490, 0);
      barGrad.addColorStop(0, '#f59e0b');
      barGrad.addColorStop(1, '#ef4444');
      ctx.fillStyle = barGrad;
      ctx.fillRect(22, 48, barW, 12);
    }

    // Mode legend tiles aligned under the 3 backlit physical push-buttons
    const labels: Array<{ text: string; active: boolean; color: string; x: number }> = [
      { text: 'BAGEL', active: bagelMode, color: '#f59e0b', x: 96 },
      { text: 'DEFROST', active: defrostMode, color: '#38bdf8', x: 256 },
      { text: 'CANCEL', active: isToasting, color: '#f43f5e', x: 416 },
    ];
    for (const item of labels) {
      ctx.fillStyle = item.active ? '#1d2433' : '#121620';
      ctx.fillRect(item.x - 66, 82, 132, 54);
      ctx.strokeStyle = item.active ? item.color : '#2b3446';
      ctx.lineWidth = item.active ? 3 : 2;
      ctx.strokeRect(item.x - 66, 82, 132, 54);
      ctx.fillStyle = item.active ? item.color : '#94a3b8';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.text, item.x, 110);
    }

    tex.needsUpdate = true;
  };

  redraw({ shadeLevel: 3, bagelMode: false, defrostMode: false, isToasting: false, progress01: 0 });
  return { texture: tex, redraw };
}

/**
 * Procedural stamped aluminum embossed nameplate (`MERAKI · 120V ~ 60Hz`).
 */
export function createToasterBadgeTexture(
  slotCount: 2 | 4,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  const c = makeSafeCanvas(256, 80);
  if (!c) return null;
  const { canvas, ctx } = c;

  const grad = ctx.createLinearGradient(0, 0, 256, 80);
  grad.addColorStop(0, '#d8dee9');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(1, '#9aa5b6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 80);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, 246, 70);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MERAKI FORGE', 128, 31);

  ctx.fillStyle = '#475569';
  ctx.font = '600 13px monospace';
  ctx.fillText(
    slotCount === 4 ? 'WIDE-SLOT 4 · 1500W' : 'WIDE-SLOT 2 · 900W',
    128,
    56,
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  return tex;
}
