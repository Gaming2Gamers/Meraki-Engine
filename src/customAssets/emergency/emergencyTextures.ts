import * as THREE from 'three';

function createSolidFallbackTexture(hex: string): THREE.DataTexture {
  const c = new THREE.Color(hex).convertLinearToSRGB();
  const data = new Uint8Array([
    Math.round(c.r * 255),
    Math.round(c.g * 255),
    Math.round(c.b * 255),
    255,
  ]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export type AedRhythmStage = 0 | 1 | 2 | 3;

export interface AedEcgTextureHandle {
  texture: THREE.Texture;
  redraw: (stage: AedRhythmStage, phaseSec: number) => void;
}

/**
 * Live 256x128 AED Cardiac Rhythm & Voice-Prompt Screen Texture (SRGBColorSpace).
 * Safely falls back to DataTexture in headless Node.js unit tests (`tsx --test`).
 */
export function createAedEcgScreenTexture(initialStage: AedRhythmStage = 0): AedEcgTextureHandle {
  if (typeof document === 'undefined') {
    const tex = createSolidFallbackTexture('#0b1d28');
    return { texture: tex, redraw: () => {} };
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const redraw = (stage: AedRhythmStage, phaseSec: number) => {
    if (!ctx) return;
    ctx.fillStyle = '#07131c';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle ECG millimeter grid
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.14)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < 256; gx += 16) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, 128);
      ctx.stroke();
    }
    for (let gy = 0; gy < 128; gy += 16) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(256, gy);
      ctx.stroke();
    }

    // Header banner
    const headerColors: Record<AedRhythmStage, string> = {
      0: '#0f293a',
      1: '#3b2f0b',
      2: '#521515',
      3: '#0b3622',
    };
    const statusLabels: Record<AedRhythmStage, string> = {
      0: 'APPLY PADS TO BARE CHEST',
      1: 'ANALYZING — DO NOT TOUCH',
      2: 'SHOCK ADVISED — STAND CLEAR',
      3: 'SHOCK 150J DELIVERED · CPR',
    };
    const accentColors: Record<AedRhythmStage, string> = {
      0: '#38bdf8',
      1: '#fbbf24',
      2: '#f87171',
      3: '#34d399',
    };

    ctx.fillStyle = headerColors[stage];
    ctx.fillRect(0, 0, 256, 26);
    ctx.fillStyle = accentColors[stage];
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(statusLabels[stage], 8, 17);

    // ECG waveform trace
    ctx.strokeStyle = accentColors[stage];
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const midY = 72;
    for (let x = 0; x < 256; x += 2) {
      const t = x * 0.055 + phaseSec * 4.2;
      let y = midY;
      if (stage === 0) {
        // Flat baseline awaiting pad impedance contact
        y = midY + Math.sin(t * 0.8) * 1.5;
      } else if (stage === 1 || stage === 2) {
        // Coarse Ventricular Fibrillation (shockable chaotic multi-harmonic wave)
        y =
          midY +
          Math.sin(t * 3.1) * 14 +
          Math.cos(t * 5.7 + 0.8) * 10 +
          Math.sin(t * 8.9) * 6;
      } else {
        // Organized normal sinus P-QRS-T rhythm post-defibrillation
        const beat = ((t * 0.55) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        const pWave = Math.exp(-Math.pow((beat - 1.2) / 0.24, 2)) * -7;
        const qDip = Math.exp(-Math.pow((beat - 2.05) / 0.09, 2)) * 8;
        const rPeak = Math.exp(-Math.pow((beat - 2.22) / 0.1, 2)) * -32;
        const sDip = Math.exp(-Math.pow((beat - 2.4) / 0.1, 2)) * 10;
        const tWave = Math.exp(-Math.pow((beat - 3.35) / 0.36, 2)) * -11;
        y = midY + pWave + qDip + rPeak + sDip + tWave;
      }
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Footer telemetry
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px monospace';
    const footer =
      stage === 0
        ? 'PADS: OPEN · ADULT 150J BIPHASIC'
        : stage === 1
          ? 'IMPEDANCE: 72 OHM · ANALYZING ECG'
          : stage === 2
            ? 'CHARGED 150J · PRESS ORANGE SHOCK'
            : 'HR: 76 BPM · START 30:2 COMPRESSIONS';
    ctx.fillText(footer, 8, 118);

    tex.needsUpdate = true;
  };

  redraw(initialStage, 0);
  return { texture: tex, redraw };
}

/**
 * ISO 7010 Overhead Green AED Wall Placard Sign Texture.
 */
export function createAedWallSignTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return createSolidFallbackTexture('#057a44');
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#057a44';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 112);

    // Heart + lightning symbol
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(54, 48, 16, Math.PI, 0, false);
    ctx.arc(82, 48, 16, Math.PI, 0, false);
    ctx.lineTo(98, 54);
    ctx.lineTo(68, 92);
    ctx.lineTo(38, 54);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#057a44';
    ctx.beginPath();
    ctx.moveTo(71, 40);
    ctx.lineTo(59, 61);
    ctx.lineTo(69, 61);
    ctx.lineTo(64, 80);
    ctx.lineTo(79, 57);
    ctx.lineTo(69, 57);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText('AED', 118, 66);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('DEFIBRILLATOR', 118, 90);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 256x256 Fire Extinguisher Bourdon Pressure Gauge Dial Texture (`195 PSI` Green Zone).
 */
export function createExtinguisherGaugeTexture(pressurePsi: number): THREE.Texture {
  if (typeof document === 'undefined') {
    return createSolidFallbackTexture('#1e293b');
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 128;
    const cy = 128;
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 256, 256);

    ctx.beginPath();
    ctx.arc(cx, cy, 116, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    // Red RECHARGE arc (left), Green 195 PSI OPERABLE arc (top), Red OVERCHARGED arc (right)
    const drawZone = (a0: number, a1: number, color: string) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 88, a0, a1, false);
      ctx.strokeStyle = color;
      ctx.lineWidth = 22;
      ctx.stroke();
    };
    drawZone(Math.PI * 0.82, Math.PI * 1.34, '#dc2626');
    drawZone(Math.PI * 1.35, Math.PI * 1.65, '#16a34a');
    drawZone(Math.PI * 1.66, Math.PI * 2.18, '#dc2626');

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('195 PSI', cx, 88);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('DRY CHEM ABC', cx, 182);
    ctx.fillStyle = pressurePsi >= 175 && pressurePsi <= 215 ? '#15803d' : '#b91c1c';
    ctx.fillText(`${Math.round(pressurePsi)} PSI`, cx, 204);

    // Needle angle mapped across 0..300 PSI
    const norm = THREE.MathUtils.clamp(pressurePsi / 300, 0.05, 0.95);
    const angle = Math.PI * (0.82 + norm * 1.36);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.lineTo(92, 0);
    ctx.lineTo(-18, 4);
    ctx.closePath();
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#b45309';
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Fire Extinguisher PASS Operating Instructions Decal Texture.
 */
export function createExtinguisherPassLabelTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return createSolidFallbackTexture('#f8fafc');
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, 256, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('INSTRUCTIONS · P.A.S.S.', 14, 29);

    const rows = [
      ['P', 'PULL SAFETY PIN & SEAL'],
      ['A', 'AIM AT BASE OF FIRE'],
      ['S', 'SQUEEZE OPERATING LEVER'],
      ['S', 'SWEEP SIDE TO SIDE'],
    ];
    rows.forEach(([letter, desc], idx) => {
      const y = 72 + idx * 44;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(14, y - 20, 28, 28);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 18px monospace';
      ctx.fillText(letter, 22, y);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(desc, 52, y - 1);
    });

    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(14, 224, 228, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('CLASS A · B · C  10 LB RATED', 24, 239);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Auto-Injector Trainer Barrel Decal (`TRAINER — NO NEEDLE · OUTER THIGH 90°`).
 */
export function createAutoInjectorTrainerLabelTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return createSolidFallbackTexture('#e2e8f0');
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 256, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('TRAINER DEVICE', 16, 26);
    ctx.font = 'bold 12px monospace';
    ctx.fillText('NO NEEDLE · NO MEDICATION', 16, 44);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('1. PULL BLUE SAFETY RELEASE', 14, 88);
    ctx.fillText('2. PLACE ORANGE TIP AT 90°', 14, 118);
    ctx.fillText('   TO OUTER MID-THIGH', 14, 138);
    ctx.fillText('3. PRESS FIRMLY UNTIL CLICK', 14, 168);
    ctx.fillText('   & HOLD 3–10 SECONDS', 14, 188);

    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 212, 256, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('▼ ORANGE TIP DOWN ▼', 34, 240);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tempered vs. Laminated Automotive Safety Glass Coupon Texture.
 */
export function createSafetyGlassSampleTexture(kind: 'tempered' | 'laminated', crazed: boolean): THREE.Texture {
  if (typeof document === 'undefined') {
    return createSolidFallbackTexture(kind === 'tempered' ? '#7dd3fc' : '#6ee7b7');
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = kind === 'tempered' ? '#123142' : '#12382f';
    ctx.fillRect(0, 0, 256, 256);

    if (kind === 'tempered') {
      // Corner target marker + hexagonal diced pebble fracture lines when crazed
      ctx.strokeStyle = crazed ? 'rgba(224, 242, 254, 0.88)' : 'rgba(125, 211, 252, 0.28)';
      ctx.lineWidth = crazed ? 1.8 : 1.0;
      const hitX = 204;
      const hitY = 52;
      for (let r = 14; r < 290; r += 20) {
        ctx.beginPath();
        ctx.arc(hitX, hitY, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let a = 0; a < 18; a++) {
        const ang = (a / 18) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(hitX, hitY);
        ctx.lineTo(hitX + Math.cos(ang) * 300, hitY + Math.sin(ang) * 300);
        ctx.stroke();
      }
      // Corner strike reticle
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(hitX, hitY, 16, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, 206, 240, 42);
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('TEMPERED SIDE GLASS', 16, 224);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '11px monospace';
      ctx.fillText(crazed ? 'SHATTERED INTO PEBBLES' : 'STRIKE CORNER TO SHATTER', 16, 241);
    } else {
      // Laminated PVB interlayer sandwich cross-hatching (localized star only, holds together)
      ctx.strokeStyle = 'rgba(167, 243, 208, 0.24)';
      ctx.lineWidth = 1.2;
      for (let i = -256; i < 256; i += 24) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 256, 256);
        ctx.stroke();
      }
      if (crazed) {
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.75)';
        ctx.lineWidth = 1.6;
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(128, 112);
          ctx.lineTo(128 + Math.cos(ang) * 34, 112 + Math.sin(ang) * 34);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, 206, 240, 42);
      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('LAMINATED WINDSHIELD', 16, 224);
      ctx.fillStyle = '#fca5a5';
      ctx.font = '11px monospace';
      ctx.fillText('PVB LAYER RESISTS PUNCH', 16, 241);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
