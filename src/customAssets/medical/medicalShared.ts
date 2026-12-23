import * as THREE from 'three';
import { computeSolidAssetBox } from '../../physics/colliders';
import { createChamferedBoxGeometry, createChamferedCylinderGeometry } from '../../utils/chamferGeometry';

export { createChamferedBoxGeometry, createChamferedCylinderGeometry };

/**
 * Grounds any medical asset group so bbox.min.y === 0.000 exactly (Sanity Gate #1).
 */
export function groundMedicalGroup(group: THREE.Group): THREE.Box3 {
  group.updateMatrixWorld(true);
  const box = computeSolidAssetBox(group);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 1e-5) {
    group.position.y -= box.min.y;
    group.updateMatrixWorld(true);
    return computeSolidAssetBox(group);
  }
  return box;
}

/**
 * Builds a twist-free Parallel-Transport (Bishop) tubular mesh along a CatmullRom spline.
 * Prevents Frenet-frame torsion flips on stethoscope hoses, IV lines, BP cuff tubes & mask ear loops.
 */
export function buildBishopTube(
  points: THREE.Vector3[],
  radius: number,
  tubularSegments = 28,
  radialSegments = 10,
  capEnds = false,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const sampled = curve.getPoints(tubularSegments);
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i <= tubularSegments; i++) {
    tangents.push(curve.getTangent(i / tubularSegments).normalize());
  }

  // Initial normal perpendicular to t0
  const t0 = tangents[0];
  const refUp = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const normals: THREE.Vector3[] = [new THREE.Vector3().crossVectors(t0, refUp).normalize()];
  const binormals: THREE.Vector3[] = [new THREE.Vector3().crossVectors(t0, normals[0]).normalize()];

  const q = new THREE.Quaternion();
  for (let i = 1; i <= tubularSegments; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i]);
    const n = normals[i - 1].clone().applyQuaternion(q).normalize();
    const b = new THREE.Vector3().crossVectors(tangents[i], n).normalize();
    normals.push(n);
    binormals.push(b);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const p = sampled[i];
    const n = normals[i];
    const b = binormals[i];
    const vCoord = i / tubularSegments;
    for (let j = 0; j <= radialSegments; j++) {
      const uCoord = j / radialSegments;
      const theta = uCoord * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const vx = p.x + radius * (cosT * n.x + sinT * b.x);
      const vy = p.y + radius * (cosT * n.y + sinT * b.y);
      const vz = p.z + radius * (cosT * n.z + sinT * b.z);
      positions.push(vx, vy, vz);
      uvs.push(uCoord, vCoord);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  if (capEnds) {
    const startCenterIdx = positions.length / 3;
    positions.push(sampled[0].x, sampled[0].y, sampled[0].z);
    uvs.push(0.5, 0.5);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startCenterIdx, j, j + 1);
    }
    const endCenterIdx = positions.length / 3;
    const endRing = tubularSegments * stride;
    const endP = sampled[tubularSegments];
    positions.push(endP.x, endP.y, endP.z);
    uvs.push(0.5, 0.5);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endCenterIdx, endRing + j + 1, endRing + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Safe procedural canvas texture factory (works cleanly in browser & returns null in headless Node tests).
 */
export function makeCanvasTex(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  disposables: Array<{ dispose: () => void }>,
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
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

export function createSnellenChartTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  return makeCanvasTex(
    512,
    768,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 8;
      ctx.strokeRect(12, 12, w - 24, h - 24);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SNELLEN VISUAL ACUITY CHART · 20 FT (6 M)', w * 0.5, 48);

      const rows: Array<{ text: string; size: number; y: number; acuity: string }> = [
        { text: 'E', size: 120, y: 158, acuity: '20/200' },
        { text: 'F  P', size: 74, y: 244, acuity: '20/100' },
        { text: 'T  O  Z', size: 54, y: 318, acuity: '20/70' },
        { text: 'L  P  E  D', size: 42, y: 382, acuity: '20/50' },
        { text: 'P  E  C  F  D', size: 34, y: 440, acuity: '20/40' },
        { text: 'E  D  F  C  Z  P', size: 28, y: 492, acuity: '20/30' },
        { text: 'F  E  L  O  P  Z  D', size: 22, y: 540, acuity: '20/25' },
        { text: 'D  E  F  P  O  T  E  C', size: 18, y: 584, acuity: '20/20' },
        { text: 'L  E  F  O  D  P  C  T', size: 15, y: 622, acuity: '20/15' },
      ];

      for (const r of rows) {
        ctx.fillStyle = '#090d16';
        ctx.font = `900 ${r.size}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(r.text, w * 0.5, r.y);
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(r.acuity, w - 26, r.y - 4);
      }

      // Clinical green & red color-vision / acuity reference bars
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(54, 456, w - 108, 8);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(54, 554, w - 108, 8);

      ctx.fillStyle = '#475569';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CLINICAL OPTOMETRY STANDARD · ISO 8596', w * 0.5, h - 38);
    },
    disposables,
  );
}

export function createHandXrayTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  return makeCanvasTex(
    512,
    640,
    (ctx, w, h) => {
      // Deep radiological film background with subtle vignette
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.85);
      grad.addColorStop(0, '#0d1b2a');
      grad.addColorStop(1, '#040911');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Soft-tissue ghost silhouette of hand & wrist
      ctx.save();
      ctx.fillStyle = 'rgba(135, 196, 235, 0.14)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.59, 98, 118, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(w * 0.36, h * 0.69, w * 0.28, h * 0.26);
      ctx.restore();

      const drawBone = (x1: number, y1: number, x2: number, y2: number, rStart: number, rEnd: number) => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(x1, y1);
        ctx.rotate(ang);
        ctx.shadowColor = 'rgba(186, 230, 253, 0.65)';
        ctx.shadowBlur = 10;
        // Cortical outer bright bone wall
        ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
        ctx.beginPath();
        ctx.moveTo(0, -rStart);
        ctx.quadraticCurveTo(len * 0.5, -(rStart + rEnd) * 0.34, len, -rEnd);
        ctx.arc(len, 0, rEnd, -Math.PI / 2, Math.PI / 2);
        ctx.quadraticCurveTo(len * 0.5, (rStart + rEnd) * 0.34, 0, rStart);
        ctx.arc(0, 0, rStart, Math.PI / 2, -Math.PI / 2);
        ctx.closePath();
        ctx.fill();
        // Darker medullary marrow canal
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(30, 64, 98, 0.45)';
        ctx.beginPath();
        ctx.ellipse(len * 0.5, 0, len * 0.34, Math.min(rStart, rEnd) * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      // Distal Radius & Ulna (forearm bones)
      drawBone(w * 0.42, h * 0.95, w * 0.43, h * 0.74, 24, 22);
      drawBone(w * 0.58, h * 0.95, w * 0.57, h * 0.75, 17, 15);

      // 8 Carpal wrist bones cluster
      const carpals = [
        [0.41, 0.7, 13],
        [0.47, 0.69, 13],
        [0.53, 0.7, 12],
        [0.58, 0.71, 11],
        [0.42, 0.65, 11],
        [0.48, 0.64, 13],
        [0.54, 0.65, 12],
        [0.59, 0.66, 10],
      ];
      for (const [cx, cy, cr] of carpals) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
        ctx.beginPath();
        ctx.arc(w * cx, h * cy, cr, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5 Finger chains: [metacarpalStart, metacarpalEnd, proxEnd, midEnd, distEnd, width]
      const fingers: Array<Array<[number, number]>> = [
        // Thumb (3 segments)
        [
          [0.39, 0.63],
          [0.27, 0.53],
          [0.19, 0.44],
          [0.15, 0.36],
        ],
        // Index
        [
          [0.43, 0.61],
          [0.37, 0.43],
          [0.34, 0.3],
          [0.32, 0.21],
          [0.31, 0.14],
        ],
        // Middle
        [
          [0.49, 0.6],
          [0.48, 0.41],
          [0.48, 0.27],
          [0.48, 0.17],
          [0.48, 0.1],
        ],
        // Ring
        [
          [0.55, 0.61],
          [0.58, 0.43],
          [0.6, 0.3],
          [0.61, 0.21],
          [0.62, 0.14],
        ],
        // Pinky
        [
          [0.6, 0.63],
          [0.67, 0.47],
          [0.72, 0.37],
          [0.75, 0.29],
          [0.77, 0.23],
        ],
      ];

      fingers.forEach((chain, fi) => {
        const baseR = fi === 0 ? 11 : fi === 4 ? 8.5 : 10;
        for (let s = 0; s < chain.length - 1; s++) {
          const [x1, y1] = chain[s];
          const [x2, y2] = chain[s + 1];
          const rA = baseR * Math.pow(0.84, s);
          const rB = baseR * Math.pow(0.84, s + 0.65);
          // Leave subtle synovial joint gap
          const dx = x2 - x1;
          const dy = y2 - y1;
          drawBone(
            w * (x1 + dx * 0.06),
            h * (y1 + dy * 0.06),
            w * (x2 - dx * 0.06),
            h * (y2 - dy * 0.06),
            rA,
            rB,
          );
        }
      });

      // Radiologist film metadata overlay
      ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
      ctx.font = 'bold 30px monospace';
      ctx.fillText('R', 30, 52);
      ctx.font = 'bold 14px monospace';
      ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
      ctx.fillText('PA HAND · 52 kVp · 2.5 mAs', 30, h - 24);
      ctx.textAlign = 'right';
      ctx.fillText('DICOM 1:1', w - 26, 46);
    },
    disposables,
  );
}

export function createBpDialTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(cx, cy, 122, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 114, 0, Math.PI * 2);
      ctx.stroke();

      // Colored clinical pressure arcs (green normal, amber elevated, red hypertension)
      const drawArcZone = (v0: number, v1: number, col: string) => {
        const a0 = Math.PI * 0.75 + (v0 / 300) * Math.PI * 1.5;
        const a1 = Math.PI * 0.75 + (v1 / 300) * Math.PI * 1.5;
        ctx.strokeStyle = col;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(cx, cy, 98, a0, a1);
        ctx.stroke();
      };
      drawArcZone(60, 120, '#22c55e');
      drawArcZone(120, 150, '#f59e0b');
      drawArcZone(150, 300, '#ef4444');

      // Major & minor graduation ticks
      for (let v = 0; v <= 300; v += 10) {
        const ang = Math.PI * 0.75 + (v / 300) * Math.PI * 1.5;
        const isMaj = v % 20 === 0;
        const rIn = isMaj ? 78 : 86;
        const rOut = 93;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = isMaj ? 2.6 : 1.3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
        ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
        ctx.stroke();
        if (v % 40 === 0) {
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 14px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(v), cx + Math.cos(ang) * 62, cy + Math.sin(ang) * 62);
        }
      }

      ctx.fillStyle = '#334155';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('mmHg', cx, cy + 44);
      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = '#0ea5e9';
      ctx.fillText('ANEROID', cx, cy - 22);
    },
    disposables,
  );
}

export function createClinicalLabelTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  return makeCanvasTex(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, w, 46);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('CLINICAL PHARMACY · Rx', 24, 31);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(title, 24, 108);
      ctx.fillStyle = '#334155';
      ctx.font = '22px monospace';
      ctx.fillText(subtitle, 24, 148);

      // Crisp clinical barcode stripes
      ctx.fillStyle = '#0f172a';
      for (let i = 0; i < 36; i++) {
        const bw = (i * 7 + 3) % 5 === 0 ? 6 : 3;
        ctx.fillRect(24 + i * 9, 178, bw, 46);
      }
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 15px monospace';
      ctx.fillText('STERILE · STORE 15–25°C', 362, 206);
    },
    disposables,
  );
}

export function createThermometerLcdTexture(
  reading: string,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  return makeCanvasTex(
    256,
    96,
    (ctx, w, h) => {
      ctx.fillStyle = '#b9d4c4';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.fillStyle = '#0b1712';
      ctx.font = 'bold 54px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(reading, w * 0.5, h * 0.54);
    },
    disposables,
  );
}

export function createBedRemoteTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  return makeCanvasTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      // Top red/amber Nurse Call priority button
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(30, 26, w - 60, 62);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NURSE CALL', w * 0.5, 65);

      // 3 paired rocker rows: HEAD, KNEE, BED HEIGHT
      const rows = [
        { label: 'HEAD', y: 112, col: '#0284c7' },
        { label: 'KNEE', y: 204, col: '#0d9488' },
        { label: 'BED HI-LO', y: 296, col: '#2563eb' },
      ];
      for (const r of rows) {
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(r.label, w * 0.5, r.y);
        // Up button (left) & Down button (right)
        ctx.fillStyle = r.col;
        ctx.fillRect(28, r.y + 10, 92, 52);
        ctx.fillRect(136, r.y + 10, 92, 52);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText('▲', 74, r.y + 46);
        ctx.fillText('▼', 182, r.y + 46);
      }

      // Bottom utility row: ROOM LIGHT & TV/CH
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(28, 398, 92, 46);
      ctx.fillStyle = '#334155';
      ctx.fillRect(136, 398, 92, 46);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('LIGHT', 74, 427);
      ctx.fillText('TV / VOL', 182, 427);

      ctx.fillStyle = '#475569';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('PATIENT HANDSET · IPX6', w * 0.5, 480);
    },
    disposables,
  );
}

export function createBedNursePanelTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  return makeCanvasTex(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, w - 12, h - 12);

      // Glowing clinical status LCD strip at top
      ctx.fillStyle = '#082f49';
      ctx.fillRect(22, 20, w - 44, 62);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('ICU BED CTRL · 72.4 kg', 34, 48);
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('BRAKE LOCKED · EXIT ALARM ON', 34, 72);

      // Membrane control keys
      const keys = [
        { label: 'HEAD', x: 24, col: '#0284c7' },
        { label: 'KNEE', x: 118, col: '#0d9488' },
        { label: 'HI-LO', x: 212, col: '#2563eb' },
        { label: 'TREND', x: 306, col: '#475569' },
      ];
      for (const k of keys) {
        ctx.fillStyle = k.col;
        ctx.fillRect(k.x, 102, 82, 126);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(k.label, k.x + 41, 126);
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText('▲', k.x + 41, 166);
        ctx.fillText('▼', k.x + 41, 210);
      }

      // Emergency Red CPR Flat button
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(402, 102, 88, 126);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CPR', 446, 158);
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('FLAT', 446, 184);
    },
    disposables,
  );
}

export function createDaVinciMonitorTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  return makeCanvasTex(
    512,
    320,
    (ctx, w, h) => {
      // Deep dark OR surgical monitor background
      ctx.fillStyle = '#071019';
      ctx.fillRect(0, 0, w, h);

      // Endoscopic 3D HD field of view with soft clinical tissue gradient + targeting reticle
      const cx = w * 0.5;
      const cy = h * 0.52;
      const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 185);
      grad.addColorStop(0, '#be4b5a');
      grad.addColorStop(0.55, '#7c2135');
      grad.addColorStop(0.88, '#2b0d19');
      grad.addColorStop(1, '#071019');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 172, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glowing Firefly fluorescence vascular veins
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 110, cy + 55);
      ctx.quadraticCurveTo(cx - 25, cy - 10, cx + 95, cy - 45);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy + 8);
      ctx.quadraticCurveTo(cx + 35, cy + 35, cx + 105, cy + 50);
      ctx.stroke();

      // Cyan surgical targeting HUD crosshair
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 64, cy);
      ctx.lineTo(cx - 26, cy);
      ctx.moveTo(cx + 26, cy);
      ctx.lineTo(cx + 64, cy);
      ctx.moveTo(cx, cy - 64);
      ctx.lineTo(cx, cy - 26);
      ctx.moveTo(cx, cy + 26);
      ctx.lineTo(cx, cy + 64);
      ctx.stroke();

      // Top & bottom telemetry bars
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.fillRect(0, 0, w, 34);
      ctx.fillRect(0, h - 32, w, 32);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('da Vinci Xi · 3D HD 10x · FIREFLY', 14, 22);
      ctx.fillStyle = '#4ade80';
      ctx.textAlign = 'right';
      ctx.fillText('4 ARMS LOCKED', w - 14, 22);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('1:MARYLAND  2:3D-CAM  3:SCISSORS  4:NEEDLE', 14, h - 11);
    },
    disposables,
  );
}

export interface MedicalMaterialSet {
  whiteAbs: THREE.MeshPhysicalMaterial;
  accentMedical: THREE.MeshPhysicalMaterial;
  chrome: THREE.MeshStandardMaterial;
  darkRubber: THREE.MeshStandardMaterial;
  redCross: THREE.MeshPhysicalMaterial;
  clearGlass: THREE.MeshPhysicalMaterial;
  mattressFabric: THREE.MeshStandardMaterial;
  vinylBlue: THREE.MeshPhysicalMaterial;
  amberGlass: THREE.MeshPhysicalMaterial;
  salineLiquid: THREE.MeshPhysicalMaterial;
  birchWood: THREE.MeshStandardMaterial;
  tanBandage: THREE.MeshStandardMaterial;
  nitrileBlue: THREE.MeshPhysicalMaterial;
}

export function createMedicalMaterials(
  baseColor: string,
  accentColor: string,
  disposables: Array<{ dispose: () => void }>,
): MedicalMaterialSet {
  const track = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  return {
    whiteAbs: track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(baseColor || '#f1f5f9'),
        roughness: 0.28,
        metalness: 0.04,
        clearcoat: 0.55,
        clearcoatRoughness: 0.2,
      }),
    ),
    accentMedical: track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(accentColor || '#0ea5e9'),
        roughness: 0.26,
        metalness: 0.12,
        clearcoat: 0.6,
        clearcoatRoughness: 0.18,
      }),
    ),
    chrome: track(
      new THREE.MeshStandardMaterial({
        color: '#dbe4ee',
        roughness: 0.16,
        metalness: 0.92,
      }),
    ),
    darkRubber: track(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.78,
        metalness: 0.04,
      }),
    ),
    redCross: track(
      new THREE.MeshPhysicalMaterial({
        color: '#dc2626',
        roughness: 0.28,
        metalness: 0.08,
        clearcoat: 0.55,
      }),
    ),
    clearGlass: track(
      new THREE.MeshPhysicalMaterial({
        color: '#e6f6ff',
        roughness: 0.08,
        metalness: 0.05,
        transmission: 0.76,
        transparent: true,
        opacity: 0.42,
        ior: 1.48,
      }),
    ),
    mattressFabric: track(
      new THREE.MeshStandardMaterial({
        color: '#e2ecf5',
        roughness: 0.74,
        metalness: 0.02,
      }),
    ),
    vinylBlue: track(
      new THREE.MeshPhysicalMaterial({
        color: '#1d6fa5',
        roughness: 0.42,
        metalness: 0.04,
        clearcoat: 0.25,
      }),
    ),
    amberGlass: track(
      new THREE.MeshPhysicalMaterial({
        color: '#d97706',
        roughness: 0.14,
        metalness: 0.05,
        transparent: true,
        opacity: 0.76,
        clearcoat: 0.85,
      }),
    ),
    salineLiquid: track(
      new THREE.MeshPhysicalMaterial({
        color: '#7dd3fc',
        roughness: 0.12,
        metalness: 0.04,
        transparent: true,
        opacity: 0.68,
        clearcoat: 0.8,
      }),
    ),
    birchWood: track(
      new THREE.MeshStandardMaterial({
        color: '#dfc096',
        roughness: 0.72,
        metalness: 0.02,
      }),
    ),
    tanBandage: track(
      new THREE.MeshStandardMaterial({
        color: '#dfb38c',
        roughness: 0.82,
        metalness: 0.02,
      }),
    ),
    nitrileBlue: track(
      new THREE.MeshPhysicalMaterial({
        color: '#5ca9e6',
        roughness: 0.44,
        metalness: 0.04,
        clearcoat: 0.22,
      }),
    ),
  };
}
