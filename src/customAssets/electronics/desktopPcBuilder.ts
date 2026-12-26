import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AssetInteractiveBridge,
  DesktopPcOverlaySnapshot,
  GeneratedAssetHandle,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
} from '../../utils/chamferGeometry';
import { bevelRawPrimitiveGeometry } from '../../utils/universalCadBeveler';
import {
  computeDesktopPcSpecs,
  createInitialDesktopPcSimState,
  DESKTOP_PC_RGB_MODES,
  DesktopPcFanCurve,
  DesktopPcPowerMode,
  stepDesktopPcPhysics,
  triggerDesktopPcPowerButton,
} from './desktopPcMath';

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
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
  return tex;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  let addedTris = 0;
  const maxAddedTris = 4200;
  const prepared = geos.map((raw) => {
    let source = raw;
    if (addedTris < maxAddedTris && (raw.type === 'BoxGeometry' || raw.type === 'CylinderGeometry')) {
      const beveled = bevelRawPrimitiveGeometry(raw, 'chamfer', { boxSegments: 1 });
      if (beveled) {
        const oldTris = raw.index
          ? raw.index.count / 3
          : (raw.getAttribute('position')?.count ?? 0) / 3;
        const newTris = beveled.index
          ? beveled.index.count / 3
          : (beveled.getAttribute('position')?.count ?? 0) / 3;
        if (addedTris + Math.max(0, newTris - oldTris) <= maxAddedTris) {
          addedTris += Math.max(0, newTris - oldTris);
          source = beveled;
        } else {
          beveled.dispose();
        }
      }
    }
    const g = source.index ? source.toNonIndexed() : source.clone();
    if (source !== raw) source.dispose();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    raw.dispose();
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged;
}

function addBox(
  bucket: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const minDim = Math.min(Math.abs(w), Math.abs(h), Math.abs(d));
  const g =
    minDim >= 0.006
      ? createChamferedBoxGeometry(w, h, d, Math.min(0.0042, minDim * 0.16), 1)
      : new THREE.BoxGeometry(w, h, d);
  if (rx || ry || rz) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  }
  g.translate(x, y, z);
  bucket.push(g);
}

function addCylinder(
  bucket: THREE.BufferGeometry[],
  rt: number,
  rb: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const minR = Math.min(rt, rb);
  const g =
    minR >= 0.012 && h >= 0.008
      ? createChamferedCylinderGeometry(rt, rb, h, segs, Math.min(0.003, minR * 0.12, h * 0.18))
      : new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx || ry || rz) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  }
  g.translate(x, y, z);
  bucket.push(g);
}

function addTube(
  bucket: THREE.BufferGeometry[],
  pts: THREE.Vector3[],
  radius: number,
  tubularSegs = 20,
  radialSegs = 6,
): void {
  const curve = new THREE.CatmullRomCurve3(pts);
  bucket.push(new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false));
}

/**
 * True circular-aperture fan shroud using a CCW rounded-square THREE.Shape
 * with a CW circular THREE.Path hole so spinning blades stay 100% visible!
 */
function addFanFrameShroud(
  bucket: THREE.BufferGeometry[],
  outerSize: number,
  holeRadius: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  axis: 'z' | 'y',
): void {
  const h = outerSize * 0.5;
  const r = Math.min(0.008, outerSize * 0.1);
  const shape = new THREE.Shape();
  shape.moveTo(-h + r, -h);
  shape.lineTo(h - r, -h);
  shape.quadraticCurveTo(h, -h, h, -h + r);
  shape.lineTo(h, h - r);
  shape.quadraticCurveTo(h, h, h - r, h);
  shape.lineTo(-h + r, h);
  shape.quadraticCurveTo(-h, h, -h, h - r);
  shape.lineTo(-h, -h + r);
  shape.quadraticCurveTo(-h, -h, -h + r, -h);

  const hole = new THREE.Path();
  hole.absarc(0, 0, Math.min(holeRadius, h - 0.004), 0, Math.PI * 2, true); // CW hole
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 16,
  });
  geo.translate(0, 0, -depth * 0.5);
  if (axis === 'y') {
    geo.rotateX(-Math.PI / 2);
  }
  geo.translate(x, y, z);
  bucket.push(geo);
}

/**
 * Builds a twist-free 7-blade axial fan rotor centered at origin, rotating around +Z.
 */
function buildFanRotorGeometry(outerRadius: number, depth: number, bladeCount = 7): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const hubRadius = outerRadius * 0.32;
  const hub = new THREE.CylinderGeometry(hubRadius, hubRadius, depth * 0.92, 14);
  hub.rotateX(Math.PI / 2);
  parts.push(hub);

  const bladeLen = outerRadius * 0.65;
  const bladeWidth = outerRadius * 0.38;
  const bladeThick = Math.max(0.0014, depth * 0.09);
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2;
    const b = new THREE.BoxGeometry(bladeLen, bladeWidth, bladeThick);
    b.rotateX(0.5); // aerodynamic pitch
    b.translate(hubRadius + bladeLen * 0.42, 0, 0);
    b.rotateZ(ang);
    parts.push(b);
  }
  return safeMerge(parts) ?? new THREE.CylinderGeometry(outerRadius, outerRadius, depth, 12);
}

function createMeshGrillTexture(dark: boolean): THREE.CanvasTexture | null {
  return createCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = dark ? '#1a202a' : '#c8bea7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = dark ? '#05070a' : '#7a725e';
    const step = 12;
    for (let y = 0; y < h; y += step) {
      const offset = (Math.floor(y / step) % 2) * (step / 2);
      for (let x = -step; x < w + step; x += step) {
        ctx.beginPath();
        ctx.arc(x + offset, y, 4.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function createWalnutTexture(seed: number): THREE.CanvasTexture | null {
  return createCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#664329';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) {
      const x = hash01(i * 3, seed) * w;
      const bw = 2 + hash01(i * 7 + 1, seed) * 10;
      const tone = 0.72 + hash01(i * 11 + 2, seed) * 0.36;
      ctx.fillStyle = `rgba(${Math.round(98 * tone)},${Math.round(64 * tone)},${Math.round(40 * tone)},0.5)`;
      ctx.fillRect(x, 0, bw, h);
    }
  });
}

function createMotherboardTexture(isRetro: boolean, seed: number): THREE.CanvasTexture | null {
  return createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = isRetro ? '#1b6d42' : '#18202c';
    ctx.fillRect(0, 0, w, h);

    // Subtle matte armor zones
    if (!isRetro) {
      ctx.fillStyle = '#11161f';
      ctx.fillRect(28, 28, 120, 220);
      ctx.fillRect(190, 270, 290, 120);
    }

    // Crisp copper/silver PCB traces
    ctx.strokeStyle = isRetro ? 'rgba(130,220,140,0.42)' : 'rgba(90,125,168,0.46)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 46; i++) {
      const y = 24 + hash01(i * 5, seed) * (h - 48);
      const x0 = 20 + hash01(i * 5 + 1, seed) * 110;
      const x1 = x0 + 60 + hash01(i * 5 + 2, seed) * 260;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1 * 0.65, y);
      ctx.lineTo(x1 * 0.65 + 16, y + (i % 2 === 0 ? 16 : -16));
      ctx.lineTo(Math.min(w - 20, x1), y + (i % 2 === 0 ? 16 : -16));
      ctx.stroke();
    }

    // Audio isolation line (bottom-rear glow strip)
    ctx.strokeStyle = isRetro ? 'rgba(220,220,180,0.5)' : 'rgba(245,158,11,0.48)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(22, h - 160);
    ctx.lineTo(118, h - 160);
    ctx.lineTo(118, h - 22);
    ctx.stroke();

    // Silk-screen outlines
    ctx.strokeStyle = isRetro ? 'rgba(245,245,220,0.55)' : 'rgba(176,192,214,0.38)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.strokeRect(128, 86, 134, 144); // CPU socket outline
    ctx.strokeRect(306, 56, 86, 224); // DIMM silkscreen outline

    // Gold ATX mounting holes
    const holes = [
      [26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26],
      [w / 2, 26], [w / 2, h - 26], [26, h / 2], [w - 26, h / 2],
    ];
    for (const [hx, hy] of holes) {
      ctx.fillStyle = '#d4a84f';
      ctx.beginPath();
      ctx.arc(hx, hy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090b10';
      ctx.beginPath();
      ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Silkscreen badge
    ctx.fillStyle = isRetro ? '#f8fafc' : '#cbd5e1';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(isRetro ? 'MERAKI 440BX-AT' : 'MERAKI Z890-PRO', 142, h - 46);
    ctx.font = '14px monospace';
    ctx.fillStyle = isRetro ? '#d1fae5' : '#64748b';
    ctx.fillText(isRetro ? 'ATX v1.0 · PCI / ISA' : 'ATX 3.0 · PCIe 5.0 · DDR5', 142, h - 24);
  });
}

function createPsuLabelTexture(watts: number, isRetro: boolean): THREE.CanvasTexture | null {
  return createCanvasTexture(320, 140, (ctx, w, h) => {
    ctx.fillStyle = isRetro ? '#a6aeb7' : '#12161e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = isRetro ? '#475569' : '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    // Accent bar
    ctx.fillStyle = isRetro ? '#3b82f6' : '#e59a38';
    ctx.fillRect(14, 14, 10, h - 28);
    ctx.fillStyle = isRetro ? '#0f172a' : '#f8fafc';
    ctx.font = 'bold 44px monospace';
    ctx.fillText(`${watts}W`, 38, 60);
    ctx.fillStyle = isRetro ? '#334155' : '#e59a38';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(isRetro ? 'AT/ATX SUPPLY' : '80+ PLATINUM', 38, 92);
    ctx.font = '13px monospace';
    ctx.fillStyle = isRetro ? '#475569' : '#94a3b8';
    ctx.fillText('ATX 3.0 · FULL MODULAR · +12V', 38, 118);
  });
}

function createPostCodeCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return { canvas, ctx, tex };
}

function drawPostCode(
  handle: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture } | null,
  code: string,
  colorHex: string,
): void {
  if (!handle) return;
  const { ctx, canvas, tex } = handle;
  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
  ctx.fillStyle = colorHex;
  ctx.font = 'bold 48px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, canvas.width / 2, canvas.height / 2 + 2);
  tex.needsUpdate = true;
}

export function buildDesktopPcAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const specs = computeDesktopPcSpecs(recipe.geometryParams);
  const arch = specs.archetype;
  const seed = recipe.seed;
  const isRetro = arch.isRetro;

  const W = specs.widthM;
  const H = specs.heightM;
  const D = specs.depthM;
  const footH = specs.footHeightM;
  const bodyH = specs.bodyHeightM;
  const t = arch.wallThicknessM;
  const bodyCenterY = footH + bodyH * 0.5;
  const shroudTopY = footH + specs.psuHeightM + 0.024;

  const root = new THREE.Group();
  root.name = `DesktopPc_${arch.id}`;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Materials — intentional value contrast between chassis, tray, aluminum, RAM armor, & PCB
  const caseMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? arch.caseColorHex : recipe.materialParams.baseColor || arch.caseColorHex,
      roughness: arch.roughness,
      metalness: arch.metalness,
    }),
  );
  const interiorMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? '#737982' : '#181d26',
      roughness: 0.54,
      metalness: 0.36,
    }),
  );
  const aluMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? '#bec4cd' : '#b2bcc9',
      roughness: 0.25,
      metalness: 0.88,
    }),
  );
  const ramArmorMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? '#1e6b3f' : '#8e9bab',
      roughness: isRetro ? 0.45 : 0.28,
      metalness: isRetro ? 0.14 : 0.82,
    }),
  );
  const latchMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? '#dfd7c5' : '#4a5568',
      roughness: 0.52,
      metalness: 0.12,
    }),
  );
  const copperMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cf7d44',
      roughness: 0.24,
      metalness: 0.92,
    }),
  );
  const gpuMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? '#285239' : '#2a323f',
      roughness: 0.36,
      metalness: 0.55,
    }),
  );
  const cableMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? '#b53f34' : '#2d3544',
      roughness: 0.78,
      metalness: 0.08,
    }),
  );
  const rgbEmissiveMat = track(
    new THREE.MeshStandardMaterial({
      color: specs.rgbHex,
      emissive: new THREE.Color(specs.rgbHex),
      emissiveIntensity: specs.rgbMode === 'off' ? 0 : 2.15,
      roughness: 0.2,
      metalness: 0.08,
    }),
  );
  const pwrRingMat = track(
    new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: new THREE.Color(isRetro ? '#22c55e' : '#38bdf8'),
      emissiveIntensity: 2.0,
      roughness: 0.22,
      metalness: 0.2,
    }),
  );
  const hddLedMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 1.5,
      roughness: 0.25,
    }),
  );
  const fanBladeMat = track(
    new THREE.MeshStandardMaterial({
      color: specs.rgbMode === 'off' ? '#495261' : '#d6dee9',
      roughness: 0.34,
      metalness: 0.22,
    }),
  );

  // Mesh grill texture
  const meshTex = createMeshGrillTexture(!isRetro);
  if (meshTex) {
    meshTex.wrapS = THREE.RepeatWrapping;
    meshTex.wrapT = THREE.RepeatWrapping;
    meshTex.repeat.set(2.2, 4.0);
    track(meshTex);
  }
  const meshMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? '#bfb69f' : '#2e3543',
      ...(meshTex ? { map: meshTex } : {}),
      roughness: 0.58,
      metalness: isRetro ? 0.1 : 0.65,
    }),
  );

  // Static merged geometry buckets
  const caseGeos: THREE.BufferGeometry[] = [];
  const interiorGeos: THREE.BufferGeometry[] = [];
  const aluGeos: THREE.BufferGeometry[] = [];
  const ramArmorGeos: THREE.BufferGeometry[] = [];
  const latchGeos: THREE.BufferGeometry[] = [];
  const copperGeos: THREE.BufferGeometry[] = [];
  const cableGeos: THREE.BufferGeometry[] = [];
  const rgbGeos: THREE.BufferGeometry[] = [];

  // ── 1. CHASSIS SHELL & RUBBER/ALUMINUM FEET ──
  const footR = Math.min(0.022, W * 0.095);
  const fx = W * 0.5 - footR - 0.018;
  const fz = D * 0.5 - footR - 0.028;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addCylinder(interiorGeos, footR, footR * 1.04, footH * 0.68, 12, sx * fx, footH * 0.34, sz * fz);
      addCylinder(aluGeos, footR * 1.03, footR * 1.03, footH * 0.32, 12, sx * fx, footH * 0.84, sz * fz);
    }
  }

  // Hollow steel chassis tub
  addBox(caseGeos, W, t * 2.2, D, 0, footH + t * 1.1, 0);
  addBox(caseGeos, W, t * 2.6, D, 0, H - t * 1.3, 0);
  addBox(caseGeos, W, bodyH, t * 2.0, 0, bodyCenterY, -D * 0.5 + t);

  // +X showcase window perimeter rails
  const rail = 0.014;
  addBox(caseGeos, t * 2, rail, D, W * 0.5 - t, H - rail * 0.5, 0);
  addBox(caseGeos, t * 2, rail, D, W * 0.5 - t, footH + rail * 0.5, 0);
  addBox(caseGeos, t * 2, bodyH, rail, W * 0.5 - t, bodyCenterY, D * 0.5 - rail * 0.5);
  addBox(caseGeos, t * 2, bodyH, rail, W * 0.5 - t, bodyCenterY, -D * 0.5 + rail * 0.5);

  // Rear PCIe expansion brackets (real 18.42mm PCI-SIG pitch!)
  const slotCount = arch.id === 'sff_itx_cube' ? 3 : 7;
  for (let i = 0; i < slotCount; i++) {
    const sy = shroudTopY + 0.036 + i * 0.01842;
    if (sy < H - 0.14) {
      addBox(aluGeos, W * 0.42, 0.013, 0.006, -W * 0.12, sy, -D * 0.5 - 0.002);
    }
  }
  // Rear PSU AC C14 socket + rocker switch
  addBox(interiorGeos, 0.038, 0.026, 0.008, -0.022, footH + specs.psuHeightM * 0.5, -D * 0.5 - 0.003);
  addBox(aluGeos, 0.016, 0.012, 0.006, 0.028, footH + specs.psuHeightM * 0.5, -D * 0.5 - 0.002);

  // Motherboard tray (near -X)
  const trayX = -W * 0.5 + 0.026;
  addBox(interiorGeos, 0.004, bodyH - t * 5, D - 0.024, trayX - 0.004, bodyCenterY, 0);

  // PSU shroud deck with side window cutout so PSU label actually shines through!
  const shroudDepth = D * 0.72;
  const shroudZ = -D * 0.5 + shroudDepth * 0.5 + 0.006;
  addBox(interiorGeos, W - 0.034, 0.004, shroudDepth, 0.014, shroudTopY, shroudZ);
  // Front-half side wall ONLY (leaves rear PSU label cutout wide open!)
  const frontShroudLen = shroudDepth * 0.36;
  addBox(
    interiorGeos,
    0.004,
    shroudTopY - footH,
    frontShroudLen,
    W * 0.5 - 0.012,
    (shroudTopY + footH) * 0.5,
    shroudZ + shroudDepth * 0.5 - frontShroudLen * 0.5,
  );
  // Machined aluminum trim rail along top edge of PSU shroud
  addBox(aluGeos, 0.005, 0.006, shroudDepth * 0.94, W * 0.5 - 0.013, shroudTopY - 0.003, shroudZ);

  // ── 2. REAL ATX / E-ATX / MINI-ITX MOTHERBOARD & COMPONENT ANATOMY ──
  const moboZCenter = -D * 0.5 + specs.moboWidthM * 0.5 + 0.024;
  const moboYCenter = Math.min(H - specs.moboHeightM * 0.5 - 0.036, shroudTopY + specs.moboHeightM * 0.5 + 0.016);
  const moboX = trayX + 0.01;
  const moboFrontEdgeZ = moboZCenter + specs.moboWidthM * 0.5;

  // Rubber cable-management grommets just in front of motherboard edge
  for (const gy of [moboYCenter + specs.moboHeightM * 0.14, moboYCenter - specs.moboHeightM * 0.2]) {
    const gz = Math.min(D * 0.5 - 0.088, moboFrontEdgeZ + 0.024);
    addBox(interiorGeos, 0.008, 0.072, 0.026, trayX + 0.002, gy, gz);
    addBox(latchGeos, 0.009, 0.062, 0.005, trayX + 0.003, gy, gz);
  }

  // Brass ATX standoffs
  for (const sz of [-0.42, 0, 0.42]) {
    for (const sy of [-0.42, 0.42]) {
      addCylinder(
        copperGeos,
        0.0032,
        0.0032,
        0.01,
        6,
        trayX + 0.005,
        moboYCenter + sy * specs.moboHeightM,
        moboZCenter + sz * specs.moboWidthM,
        0,
        0,
        Math.PI / 2,
      );
    }
  }

  // Rear I/O aluminum armor block (real ATX 158.75 × 44.45mm ratio!)
  const cpuY = moboYCenter + specs.moboHeightM * 0.2;
  const cpuZ = moboZCenter - specs.moboWidthM * 0.14;
  addBox(aluGeos, 0.044, Math.min(0.158, specs.moboHeightM * 0.54), 0.036, moboX + 0.022, cpuY - 0.01, -D * 0.5 + 0.022);
  // VRM heatsinks + solid SMD capacitors row
  addBox(aluGeos, 0.032, specs.moboHeightM * 0.34, 0.024, moboX + 0.018, cpuY, cpuZ - 0.056);
  addBox(aluGeos, 0.03, 0.024, specs.moboWidthM * 0.34, moboX + 0.018, cpuY + 0.056, cpuZ - 0.002);
  for (let i = 0; i < 6; i++) {
    addCylinder(
      aluGeos,
      0.0038,
      0.0038,
      0.01,
      8,
      moboX + 0.009,
      cpuY - 0.042 + i * 0.016,
      cpuZ - 0.036,
      0,
      0,
      Math.PI / 2,
    );
  }

  // Armored stainless steel PCIe x16 primary slot & secondary x4 slot
  const gpuY = moboYCenter - specs.moboHeightM * 0.14;
  addBox(aluGeos, 0.012, 0.012, 0.092, moboX + 0.008, gpuY + 0.014, moboZCenter - 0.02);
  if (arch.id !== 'sff_itx_cube') {
    addBox(latchGeos, 0.011, 0.011, 0.09, moboX + 0.008, gpuY - 0.068, moboZCenter - 0.02);
  }
  // M.2 NVMe armored heatsink shield
  addBox(aluGeos, 0.009, 0.024, 0.088, moboX + 0.009, moboYCenter - 0.002, moboZCenter + 0.006);
  // Chipset brushed heatsink
  addBox(aluGeos, 0.012, 0.054, 0.064, moboX + 0.009, moboYCenter - specs.moboHeightM * 0.27, moboZCenter + specs.moboWidthM * 0.22);
  // Silver CR2032 CMOS coin cell battery in socket holder
  addCylinder(aluGeos, 0.01, 0.01, 0.005, 16, moboX + 0.006, moboYCenter - specs.moboHeightM * 0.1, moboZCenter + 0.022, 0, 0, Math.PI / 2);

  // 24-pin ATX power socket & 8-pin EPS CPU socket + SATA stack
  addBox(latchGeos, 0.014, 0.056, 0.014, moboX + 0.009, moboYCenter + 0.016, moboFrontEdgeZ - 0.014);
  addBox(latchGeos, 0.014, 0.014, 0.026, moboX + 0.009, moboYCenter + specs.moboHeightM * 0.44, cpuZ - 0.026);
  for (let i = 0; i < 2; i++) {
    addBox(interiorGeos, 0.014, 0.022, 0.018, moboX + 0.009, moboYCenter - specs.moboHeightM * 0.22 - i * 0.026, moboFrontEdgeZ - 0.012);
  }

  // ── 3. SCULPTED JEDEC DDR5 RAM BANK (REAL 133.35mm HEIGHT + 9.4mm PITCH + LATCHES!) ──
  const slotCountMax = arch.id === 'sff_itx_cube' ? 2 : 4;
  const dimmPitch = 0.0094; // JEDEC ~9.4mm slot-to-slot spacing
  const dimmH = Math.min(0.13335, specs.moboHeightM * 0.48); // real 133.35mm DDR5 height
  const dimmDepth = 0.04; // heatsink + RGB bar depth extending along +X from mobo
  // Generous clearance right of CPU socket so air-tower fan NEVER blocks RAM!
  const ramClearanceOffset = arch.id === 'sff_itx_cube' ? 0.052 : 0.068;
  const ramZStart = Math.min(
    moboFrontEdgeZ - 0.026 - (slotCountMax - 1) * dimmPitch,
    cpuZ + ramClearanceOffset,
  );
  // Real dual-channel rule: populate slots [1, 3] (A2 & B2) when 2 sticks in a 4-slot board
  const populatedSlots: number[] =
    specs.ramSticks >= slotCountMax
      ? Array.from({ length: slotCountMax }, (_, i) => i)
      : slotCountMax === 4
        ? [1, 3]
        : [0, 1];

  const ramGroup = new THREE.Group();
  ramGroup.name = 'Ddr5RamBank';
  for (let s = 0; s < slotCountMax; s++) {
    const rz = ramZStart + s * dimmPitch;
    // Empty/populated DIMM socket rail + top/bottom flip retention clips
    addBox(latchGeos, 0.011, dimmH + 0.01, 0.0056, moboX + 0.007, cpuY, rz);
    addBox(aluGeos, 0.015, 0.009, 0.006, moboX + 0.01, cpuY + dimmH * 0.5 + 0.007, rz);
    addBox(aluGeos, 0.015, 0.009, 0.006, moboX + 0.01, cpuY - dimmH * 0.5 - 0.007, rz);

    if (populatedSlots.includes(s)) {
      // Exposed green/gold PCB strip edge peeking out of DIMM socket
      addBox(copperGeos, 0.006, dimmH - 0.012, 0.0024, moboX + 0.012, cpuY, rz);
      // Brushed titanium sculpted heatspreader body (high visibility against dark PCB!)
      addBox(ramArmorGeos, dimmDepth, dimmH - 0.004, 0.0064, moboX + 0.014 + dimmDepth * 0.5, cpuY, rz);
      // Upper chamfered fin ridge accent
      addBox(aluGeos, 0.007, dimmH * 0.88, 0.0072, moboX + 0.014 + dimmDepth * 0.72, cpuY, rz);
      // Glowing DDR5 top lightbar (or brushed aluminum bar when Stealth / Retro)
      if (!isRetro && specs.rgbMode !== 'off') {
        addBox(rgbGeos, 0.0085, dimmH - 0.01, 0.0062, moboX + 0.016 + dimmDepth, cpuY, rz);
      } else {
        addBox(aluGeos, 0.007, dimmH - 0.01, 0.006, moboX + 0.016 + dimmDepth, cpuY, rz);
      }
    }
  }
  root.add(ramGroup);

  // Motherboard PCB textured panel
  const moboTex = createMotherboardTexture(isRetro, seed);
  if (moboTex) track(moboTex);
  const moboMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? '#1f7a49' : '#1b2431',
      ...(moboTex ? { map: moboTex } : {}),
      roughness: 0.44,
      metalness: 0.14,
    }),
  );
  const moboMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.004, specs.moboHeightM, specs.moboWidthM)), moboMat);
  moboMesh.name = 'MotherboardPCB';
  moboMesh.position.set(moboX + 0.002, moboYCenter, moboZCenter);
  root.add(moboMesh);

  // Live 2-digit 7-segment POST code LED display
  const postHandle = createPostCodeCanvas();
  if (postHandle) track(postHandle.tex);
  drawPostCode(postHandle, 'AA', '#22d3ee');
  const postMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0b0e14',
      ...(postHandle ? { map: postHandle.tex, emissiveMap: postHandle.tex } : {}),
      emissive: new THREE.Color('#22d3ee'),
      emissiveIntensity: isRetro ? 0 : 1.7,
      roughness: 0.2,
    }),
  );
  const postMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(0.028, 0.018)), postMat);
  postMesh.name = 'PostCodeDisplay';
  postMesh.rotation.y = Math.PI / 2;
  postMesh.position.set(moboX + 0.006, moboYCenter + specs.moboHeightM * 0.36, moboFrontEdgeZ - 0.02);
  if (!isRetro) root.add(postMesh);

  // PSU visible unit with glowing crisp wattage label facing straight out the +X shroud cutout!
  const psuTex = createPsuLabelTexture(arch.psuRatedWatts, isRetro);
  if (psuTex) track(psuTex);
  const psuBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: isRetro ? '#b5bac2' : '#1b2029',
      roughness: 0.48,
      metalness: 0.25,
    }),
  );
  const psuCenterZ = -D * 0.5 + specs.psuLengthM * 0.5 + 0.012;
  const psuCenterY = footH + specs.psuHeightM * 0.5 + 0.008;
  const psuW = W - 0.068;
  const psuMesh = new THREE.Mesh(track(new THREE.BoxGeometry(psuW, specs.psuHeightM, specs.psuLengthM)), psuBodyMat);
  psuMesh.name = 'PowerSupplyUnit';
  psuMesh.position.set(-0.006, psuCenterY, psuCenterZ);
  root.add(psuMesh);

  const psuLabelMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      ...(psuTex ? { map: psuTex } : {}),
      roughness: 0.42,
      metalness: 0.12,
    }),
  );
  const psuLabel = new THREE.Mesh(track(new THREE.PlaneGeometry(specs.psuLengthM * 0.9, specs.psuHeightM * 0.78)), psuLabelMat);
  psuLabel.rotation.y = Math.PI / 2;
  psuLabel.position.set(-0.006 + psuW * 0.5 + 0.002, psuCenterY, psuCenterZ);
  root.add(psuLabel);

  // ── 4. CPU COOLING (AIR TOWER vs. AIO LIQUID) — ZERO RAM OVERLAP! ──
  const coolerX = moboX + 0.004;
  let towerFanAnchor: THREE.Vector3 | null = null;
  let towerFanRadius = 0.042;

  if (specs.coolerType === 'air_tower') {
    const towerH = Math.min(0.112, specs.moboHeightM * 0.4);
    const towerZ = 0.052;
    const towerD = Math.min(0.122, W * 0.52);
    // Copper cold plate
    addBox(copperGeos, 0.014, 0.046, 0.046, coolerX + 0.007, cpuY, cpuZ);
    // 6 curved copper heatpipes
    for (const row of [-0.015, 0, 0.015]) {
      for (const side of [-1, 1]) {
        addTube(
          copperGeos,
          [
            new THREE.Vector3(coolerX + 0.01, cpuY + row, cpuZ + side * 0.012),
            new THREE.Vector3(coolerX + towerD * 0.5, cpuY + row * 1.4, cpuZ + side * 0.016),
            new THREE.Vector3(coolerX + towerD - 0.008, cpuY + row * 1.6, cpuZ + side * 0.012),
          ],
          0.0032,
          14,
          6,
        );
      }
    }
    // Stacked brushed aluminum cooling fins
    const finCount = 12;
    for (let i = 0; i < finCount; i++) {
      const fxPos = coolerX + 0.026 + (i / (finCount - 1)) * (towerD - 0.036);
      addBox(aluGeos, 0.0022, towerH, towerZ, fxPos, cpuY, cpuZ);
    }
    // Stealth top cap
    addBox(interiorGeos, 0.007, towerH + 0.004, towerZ + 0.004, coolerX + towerD - 0.002, cpuY, cpuZ);
    // True-aperture tower fan shroud mounted on the REAR side (-Z) for maximum RAM showcase!
    const tFanZ = cpuZ + towerZ * 0.5 + 0.011;
    addFanFrameShroud(interiorGeos, towerH * 0.86, towerH * 0.37, 0.018, coolerX + towerD * 0.5, cpuY, tFanZ, 'z');
    towerFanAnchor = new THREE.Vector3(coolerX + towerD * 0.5, cpuY, tFanZ);
    towerFanRadius = Math.min(0.04, towerH * 0.35);
  } else {
    // Sleek AIO liquid pump block with machined bezel + RGB infinity ring
    addCylinder(interiorGeos, 0.034, 0.036, 0.046, 20, coolerX + 0.023, cpuY, cpuZ, 0, 0, Math.PI / 2);
    addCylinder(aluGeos, 0.031, 0.031, 0.006, 20, coolerX + 0.046, cpuY, cpuZ, 0, 0, Math.PI / 2);
    addCylinder(rgbGeos, 0.023, 0.023, 0.004, 20, coolerX + 0.049, cpuY, cpuZ, 0, 0, Math.PI / 2);
    // Top-mounted radiator core
    const radLen = Math.min(D * 0.72, arch.topFanCount >= 3 ? 0.36 : 0.25);
    addBox(interiorGeos, 0.122, 0.026, radLen, 0.01, H - 0.028, 0.01);
    addBox(aluGeos, 0.11, 0.022, radLen - 0.014, 0.01, H - 0.028, 0.01);
    // Braided AIO hoses arcing above the RAM bank so sticks remain fully visible
    const radEndZ = 0.01 + radLen * 0.44;
    addTube(
      cableGeos,
      [
        new THREE.Vector3(coolerX + 0.03, cpuY + 0.024, cpuZ + 0.016),
        new THREE.Vector3(coolerX + 0.088, H - 0.085, cpuZ + 0.06),
        new THREE.Vector3(coolerX + 0.082, H - 0.068, radEndZ - 0.03),
        new THREE.Vector3(0.024, H - 0.038, radEndZ),
      ],
      0.0062,
      20,
      7,
    );
    addTube(
      cableGeos,
      [
        new THREE.Vector3(coolerX + 0.03, cpuY + 0.008, cpuZ + 0.028),
        new THREE.Vector3(coolerX + 0.095, H - 0.096, cpuZ + 0.088),
        new THREE.Vector3(coolerX + 0.088, H - 0.072, radEndZ - 0.01),
        new THREE.Vector3(-0.006, H - 0.038, radEndZ),
      ],
      0.0062,
      20,
      7,
    );
  }

  // ── 5. GPU ASSEMBLY + FIN-STACK + ANTI-SAG SUPPORT PILLAR ──
  const gpuGroup = new THREE.Group();
  gpuGroup.name = 'GpuAssembly';
  const gpuGeos: THREE.BufferGeometry[] = [];
  const gpuAluGeos: THREE.BufferGeometry[] = [];
  const gpuRgbGeos: THREE.BufferGeometry[] = [];

  const gpuThick = specs.gpuTier === 2 ? 0.066 : specs.gpuTier === 1 ? 0.052 : 0.04;
  const gpuWidth = specs.gpuTier === 2 ? 0.128 : specs.gpuTier === 1 ? 0.118 : 0.105;
  const gpuZCenter = -D * 0.5 + 0.026 + specs.gpuLengthM * 0.5;
  const gpuXCenter = moboX + gpuWidth * 0.5 + 0.004;

  // Main shroud body + recessed side bezel ribs + aluminum backplate
  addBox(gpuGeos, gpuWidth, gpuThick, specs.gpuLengthM, gpuXCenter, gpuY, gpuZCenter);
  addBox(gpuAluGeos, gpuWidth - 0.002, 0.005, specs.gpuLengthM - 0.002, gpuXCenter, gpuY + gpuThick * 0.5 + 0.0025, gpuZCenter);
  // Side parallel heatsink fin-stack ribs visible through glass
  const finRibCount = 9;
  for (let i = 0; i < finRibCount; i++) {
    const fzPos = gpuZCenter + ((i / (finRibCount - 1)) - 0.5) * (specs.gpuLengthM * 0.84);
    addBox(gpuAluGeos, 0.005, gpuThick * 0.58, 0.006, gpuXCenter + gpuWidth * 0.5 + 0.002, gpuY - 0.004, fzPos);
  }
  if (!isRetro) {
    addBox(gpuRgbGeos, 0.0055, 0.007, specs.gpuLengthM * 0.54, gpuXCenter + gpuWidth * 0.5 + 0.0025, gpuY + gpuThick * 0.28, gpuZCenter + 0.01);
  }
  // 12VHPWR power header + vertical anti-sag GPU support pillar to PSU shroud
  addBox(gpuGeos, 0.018, 0.014, 0.022, gpuXCenter + gpuWidth * 0.36, gpuY + gpuThick * 0.5 + 0.008, gpuZCenter + specs.gpuLengthM * 0.16);
  const gpuBottomY = gpuY - gpuThick * 0.5;
  const pillarH = Math.max(0.01, gpuBottomY - shroudTopY);
  if (pillarH > 0.015 && specs.gpuTier >= 1) {
    addCylinder(gpuAluGeos, 0.006, 0.009, pillarH, 10, gpuXCenter + gpuWidth * 0.38, shroudTopY + pillarH * 0.5, gpuZCenter + specs.gpuLengthM * 0.44);
  }

  const gpuBodyGeo = safeMerge(gpuGeos);
  if (gpuBodyGeo) {
    const m = new THREE.Mesh(track(gpuBodyGeo), gpuMat);
    m.name = 'GpuShroud';
    gpuGroup.add(m);
  }
  const gpuAluGeo = safeMerge(gpuAluGeos);
  if (gpuAluGeo) gpuGroup.add(new THREE.Mesh(track(gpuAluGeo), aluMat));
  const gpuRgbGeo = safeMerge(gpuRgbGeos);
  if (gpuRgbGeo) gpuGroup.add(new THREE.Mesh(track(gpuRgbGeo), rgbEmissiveMat));

  // Spinning GPU fans under shroud
  const gpuFanCount = specs.gpuTier === 0 ? 2 : 3;
  const gpuFanRadius = Math.min(gpuWidth * 0.38, (specs.gpuLengthM * 0.82) / (gpuFanCount * 2.1));
  const gpuFanGeo = track(buildFanRotorGeometry(gpuFanRadius, 0.008, 7));
  const gpuFanInst = new THREE.InstancedMesh(gpuFanGeo, fanBladeMat, gpuFanCount);
  gpuFanInst.name = 'GpuFanRotors';
  const gpuFanCenters: THREE.Vector3[] = [];
  for (let i = 0; i < gpuFanCount; i++) {
    const frac = (i + 0.5) / gpuFanCount - 0.5;
    gpuFanCenters.push(
      new THREE.Vector3(gpuXCenter, gpuY - gpuThick * 0.5 - 0.0025, gpuZCenter + frac * specs.gpuLengthM * 0.84),
    );
  }
  gpuGroup.add(gpuFanInst);
  root.add(gpuGroup);

  // Braided PSU cables with parallel sleeved strands into the rubber grommets!
  const grommetZ = Math.min(D * 0.5 - 0.088, moboFrontEdgeZ + 0.024);
  for (const dy of [-0.012, -0.004, 0.004, 0.012]) {
    addTube(
      cableGeos,
      [
        new THREE.Vector3(trayX + 0.003, moboYCenter + 0.016 + dy, grommetZ),
        new THREE.Vector3(moboX + 0.032, moboYCenter + 0.016 + dy, grommetZ - 0.004),
        new THREE.Vector3(moboX + 0.012, moboYCenter + 0.016 + dy, moboFrontEdgeZ - 0.012),
      ],
      0.0034,
      14,
      6,
    );
  }
  addTube(
    cableGeos,
    [
      new THREE.Vector3(gpuXCenter + gpuWidth * 0.36, gpuY + gpuThick * 0.5 + 0.012, gpuZCenter + specs.gpuLengthM * 0.16),
      new THREE.Vector3(gpuXCenter + gpuWidth * 0.55, gpuY - 0.022, gpuZCenter + specs.gpuLengthM * 0.22),
      new THREE.Vector3(gpuXCenter + gpuWidth * 0.18, shroudTopY - 0.004, gpuZCenter + specs.gpuLengthM * 0.24),
    ],
    0.0074,
    16,
    7,
  );

  // ── 6. TRUE-APERTURE CHASSIS FANS (SPINNING BLADES 100% VISIBLE!) ──
  const frontFanR = Math.min(0.056, (bodyH - 0.08) / (Math.max(1, arch.frontFanCount) * 2.15), W * 0.28);
  const frontFanCenters: THREE.Vector3[] = [];
  const frontFanZ = D * 0.5 - 0.044;
  if (arch.frontFanCount > 0) {
    const span = bodyH - 0.11;
    const startY = isRetro ? footH + 0.09 : footH + 0.075 + frontFanR;
    for (let i = 0; i < arch.frontFanCount; i++) {
      const fy = arch.frontFanCount === 1
        ? startY
        : startY + (i / (arch.frontFanCount - 1)) * Math.max(0.05, span - frontFanR * 2);
      const centerY = Math.min(H - frontFanR - 0.032, fy);
      frontFanCenters.push(new THREE.Vector3(0.004, centerY, frontFanZ));
      addFanFrameShroud(interiorGeos, frontFanR * 2.08, frontFanR * 0.94, 0.024, 0.004, centerY, frontFanZ, 'z');
      if (!isRetro && specs.rgbMode !== 'off') {
        const ring = new THREE.TorusGeometry(frontFanR * 0.93, 0.0038, 6, 22);
        ring.translate(0.004, centerY, frontFanZ + 0.011);
        rgbGeos.push(ring);
      }
    }
  }

  // Rear exhaust fan with real circular aperture
  const rearFanR = Math.min(0.052, W * 0.26);
  const rearFanCenter = new THREE.Vector3(0.014, Math.min(H - rearFanR - 0.036, cpuY + 0.005), -D * 0.5 + 0.026);
  addFanFrameShroud(interiorGeos, rearFanR * 2.06, rearFanR * 0.93, 0.022, rearFanCenter.x, rearFanCenter.y, rearFanCenter.z, 'z');
  if (!isRetro && specs.rgbMode !== 'off') {
    const rRing = new THREE.TorusGeometry(rearFanR * 0.92, 0.0036, 6, 20);
    rRing.translate(rearFanCenter.x, rearFanCenter.y, rearFanCenter.z + 0.01);
    rgbGeos.push(rRing);
  }

  // Top exhaust fans with real circular apertures
  const topFanCenters: THREE.Vector3[] = [];
  const topFanR = Math.min(0.05, W * 0.24);
  if (arch.topFanCount > 0) {
    const tSpan = Math.min(D * 0.62, arch.topFanCount * topFanR * 2.12);
    const tY = specs.coolerType === 'aio_liquid' ? H - 0.052 : H - 0.024;
    for (let i = 0; i < arch.topFanCount; i++) {
      const frac = arch.topFanCount === 1 ? 0 : i / (arch.topFanCount - 1) - 0.5;
      const tz = frac * tSpan;
      topFanCenters.push(new THREE.Vector3(0.01, tY, tz));
      addFanFrameShroud(interiorGeos, topFanR * 2.04, topFanR * 0.93, 0.02, 0.01, tY, tz, 'y');
      if (!isRetro && specs.rgbMode !== 'off') {
        const tRing = new THREE.TorusGeometry(topFanR * 0.92, 0.0034, 6, 20);
        tRing.rotateX(Math.PI / 2);
        tRing.translate(0.01, tY - 0.01, tz);
        rgbGeos.push(tRing);
      }
    }
  }

  // Spinning InstancedMesh fan rotors
  const frontFanInst = frontFanCenters.length > 0
    ? new THREE.InstancedMesh(track(buildFanRotorGeometry(frontFanR * 0.88, 0.016, 7)), fanBladeMat, frontFanCenters.length)
    : null;
  if (frontFanInst) {
    frontFanInst.name = 'FrontFanRotors';
    root.add(frontFanInst);
  }
  const rearFanMesh = new THREE.Mesh(track(buildFanRotorGeometry(rearFanR * 0.88, 0.015, 7)), fanBladeMat);
  rearFanMesh.name = 'RearFanRotor';
  rearFanMesh.position.copy(rearFanCenter);
  root.add(rearFanMesh);

  const topFanInst = topFanCenters.length > 0
    ? new THREE.InstancedMesh(track(buildFanRotorGeometry(topFanR * 0.88, 0.015, 7)), fanBladeMat, topFanCenters.length)
    : null;
  if (topFanInst) {
    topFanInst.name = 'TopFanRotors';
    root.add(topFanInst);
  }
  const towerFanMesh = towerFanAnchor
    ? new THREE.Mesh(track(buildFanRotorGeometry(towerFanRadius, 0.015, 7)), fanBladeMat)
    : null;
  if (towerFanMesh && towerFanAnchor) {
    towerFanMesh.name = 'CpuTowerFanRotor';
    towerFanMesh.position.copy(towerFanAnchor);
    root.add(towerFanMesh);
  }

  // Top front-panel I/O ports (USB-A, USB-C, Audio)
  if (!isRetro) {
    const ioZ = D * 0.38;
    addBox(aluGeos, 0.014, 0.005, 0.007, W * 0.02, H + 0.002, ioZ); // USB-A
    addBox(aluGeos, 0.014, 0.005, 0.007, W * 0.1, H + 0.002, ioZ); // USB-A
    addBox(interiorGeos, 0.009, 0.004, 0.004, W * -0.06, H + 0.002, ioZ); // USB-C
    addCylinder(aluGeos, 0.0045, 0.0045, 0.004, 10, W * -0.14, H + 0.002, ioZ); // 3.5mm audio
  }

  // Merge static buckets
  const addMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material, name: string, shadow = false) => {
    const merged = safeMerge(geos);
    if (!merged) return;
    const m = new THREE.Mesh(track(merged), mat);
    m.name = name;
    if (shadow) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    root.add(m);
  };
  addMerged(caseGeos, caseMat, 'ChassisFrame', true);
  addMerged(interiorGeos, interiorMat, 'ChassisInterior');
  addMerged(aluGeos, aluMat, 'AluminumHardware');
  addMerged(ramArmorGeos, ramArmorMat, 'Ddr5Heatspreaders');
  addMerged(latchGeos, latchMat, 'SocketsAndLatches');
  addMerged(copperGeos, copperMat, 'CopperCooling');
  addMerged(cableGeos, cableMat, 'BraidedPsuCables');
  addMerged(rgbGeos, rgbEmissiveMat, 'RgbDiffusers');

  // ── 7. FRONT FASCIA PANEL (SLIDES +Z ON EXPLODE) ──
  const frontGroup = new THREE.Group();
  frontGroup.name = 'FrontFasciaGroup';
  const bezelThick = 0.022;
  const fZ = D * 0.5 + bezelThick * 0.5;
  const fBorder = 0.016;
  const frontBezelGeos: THREE.BufferGeometry[] = [];
  addBox(frontBezelGeos, W, fBorder, bezelThick, 0, H - fBorder * 0.5, fZ);
  addBox(frontBezelGeos, W, fBorder, bezelThick, 0, footH + fBorder * 0.5, fZ);
  addBox(frontBezelGeos, fBorder, bodyH, bezelThick, -W * 0.5 + fBorder * 0.5, bodyCenterY, fZ);
  addBox(frontBezelGeos, fBorder, bodyH, bezelThick, W * 0.5 - fBorder * 0.5, bodyCenterY, fZ);
  const frontBezelGeo = safeMerge(frontBezelGeos);
  if (frontBezelGeo) {
    const fm = new THREE.Mesh(track(frontBezelGeo), caseMat);
    fm.castShadow = true;
    frontGroup.add(fm);
  }

  if (isRetro) {
    const retroGeos: THREE.BufferGeometry[] = [];
    const innerW = W - fBorder * 2;
    const innerH = bodyH - fBorder * 2;
    addBox(retroGeos, innerW, innerH, 0.016, 0, bodyCenterY, fZ - 0.002);
    for (let i = 0; i < 2; i++) {
      addBox(retroGeos, innerW * 0.88, 0.038, 0.012, 0, H - 0.072 - i * 0.048, fZ + 0.009);
    }
    addBox(retroGeos, innerW * 0.62, 0.026, 0.01, -0.006, H - 0.175, fZ + 0.008);
    const rg = safeMerge(retroGeos);
    if (rg) frontGroup.add(new THREE.Mesh(track(rg), caseMat));
    const slotGeos: THREE.BufferGeometry[] = [];
    addBox(slotGeos, innerW * 0.46, 0.004, 0.006, -0.006, H - 0.175, fZ + 0.013);
    addBox(slotGeos, innerW * 0.72, 0.003, 0.004, 0, H - 0.076, fZ + 0.014);
    addBox(slotGeos, innerW * 0.72, 0.003, 0.004, 0, H - 0.124, fZ + 0.014);
    for (let i = 0; i < 7; i++) {
      addBox(slotGeos, innerW * 0.78, 0.006, 0.006, 0, footH + 0.042 + i * 0.016, fZ + 0.007);
    }
    const sg = safeMerge(slotGeos);
    if (sg) frontGroup.add(new THREE.Mesh(track(sg), interiorMat));
    const hddLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.008, 0.005, 0.005)), hddLedMat);
    hddLed.position.set(0.038, H - 0.228, fZ + 0.011);
    frontGroup.add(hddLed);
  } else if (specs.frontStyle === 'wood_slats') {
    const backMesh = new THREE.Mesh(track(new THREE.BoxGeometry(W - fBorder * 2, bodyH - fBorder * 2, 0.005)), meshMat);
    backMesh.position.set(0, bodyCenterY, fZ - 0.004);
    frontGroup.add(backMesh);

    const walnutTex = createWalnutTexture(seed);
    if (walnutTex) track(walnutTex);
    const walnutMat = track(
      new THREE.MeshStandardMaterial({
        color: '#845938',
        ...(walnutTex ? { map: walnutTex } : {}),
        roughness: 0.56,
        metalness: 0.02,
      }),
    );
    const slatCount = 10;
    const innerW = W - fBorder * 2 - 0.008;
    const slatW = (innerW / slatCount) * 0.54;
    const slatGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < slatCount; i++) {
      const sx = -innerW * 0.5 + (i + 0.5) * (innerW / slatCount);
      addBox(slatGeos, slatW, bodyH - fBorder * 2 - 0.006, 0.01, sx, bodyCenterY, fZ + 0.005);
    }
    const mergedSlats = safeMerge(slatGeos);
    if (mergedSlats) {
      const sm = new THREE.Mesh(track(mergedSlats), walnutMat);
      sm.name = 'WalnutFrontSlats';
      sm.castShadow = true;
      frontGroup.add(sm);
    }
  } else if (specs.frontStyle === 'solid_glass') {
    const fGlassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: '#1b2633',
        transparent: true,
        opacity: isSoftwareGl ? 0.28 : 0.2,
        roughness: 0.05,
        metalness: 0.12,
        clearcoat: 1.0,
        depthWrite: false,
      }),
    );
    const fg = new THREE.Mesh(track(new THREE.BoxGeometry(W - fBorder * 2, bodyH - fBorder * 2, 0.005)), fGlassMat);
    fg.position.set(0, bodyCenterY, fZ + 0.004);
    frontGroup.add(fg);
  } else {
    const mg = new THREE.Mesh(track(new THREE.BoxGeometry(W - fBorder * 2, bodyH - fBorder * 2, 0.005)), meshMat);
    mg.position.set(0, bodyCenterY, fZ + 0.003);
    frontGroup.add(mg);
  }
  root.add(frontGroup);

  // ── 8. TOP DUST FILTER & CLICKABLE POWER BUTTON ──
  const topFilter = new THREE.Mesh(track(new THREE.BoxGeometry(W * 0.72, 0.004, D * 0.7)), meshMat);
  topFilter.name = 'TopDustFilter';
  topFilter.position.set(-0.004, H + 0.002, -0.024);
  root.add(topFilter);

  const pwrBtnPos = isRetro
    ? new THREE.Vector3(0.056, H - 0.228, fZ + 0.012)
    : new THREE.Vector3(W * 0.24, H + 0.004, D * 0.38);
  const pwrBtn = new THREE.Mesh(
    track(isRetro ? new THREE.BoxGeometry(0.022, 0.022, 0.012) : new THREE.CylinderGeometry(0.011, 0.011, 0.007, 16)),
    pwrRingMat,
  );
  pwrBtn.name = 'PcPowerButton';
  pwrBtn.userData.interactivePart = 'power_button';
  pwrBtn.position.copy(pwrBtnPos);
  root.add(pwrBtn);

  // ── 9. RIGHT SIDE STEEL PANEL (-X) ──
  const rightPanel = new THREE.Mesh(track(new THREE.BoxGeometry(t * 1.8, bodyH - 0.004, D - 0.004)), caseMat);
  rightPanel.name = 'RightCablePanel';
  rightPanel.position.set(-W * 0.5 + t * 0.9, bodyCenterY, 0);
  rightPanel.castShadow = true;
  rightPanel.receiveShadow = true;
  root.add(rightPanel);

  // ── 10. SHOWCASE TEMPERED GLASS SIDE PANEL (+X, CLICKABLE) ──
  const sidePanelGroup = new THREE.Group();
  sidePanelGroup.name = 'GlassSidePanel';
  const sideX = W * 0.5 + 0.002;
  if (specs.hasGlassPanel) {
    const gFrameGeos: THREE.BufferGeometry[] = [];
    const fr = 0.014;
    addBox(gFrameGeos, 0.006, fr, D - 0.008, sideX, H - fr * 0.5 - 0.004, 0);
    addBox(gFrameGeos, 0.006, fr, D - 0.008, sideX, footH + fr * 0.5 + 0.004, 0);
    addBox(gFrameGeos, 0.006, bodyH - 0.008, fr, sideX, bodyCenterY, D * 0.5 - fr * 0.5 - 0.004);
    addBox(gFrameGeos, 0.006, bodyH - 0.008, fr, sideX, bodyCenterY, -D * 0.5 + fr * 0.5 + 0.004);
    for (const sy of [footH + 0.022, H - 0.022]) {
      for (const sz of [-D * 0.5 + 0.022, D * 0.5 - 0.022]) {
        addCylinder(gFrameGeos, 0.0055, 0.0055, 0.009, 10, sideX + 0.005, sy, sz, 0, 0, Math.PI / 2);
      }
    }
    const gFrameGeo = safeMerge(gFrameGeos);
    if (gFrameGeo) {
      const gfm = new THREE.Mesh(track(gFrameGeo), interiorMat);
      gfm.userData.interactivePart = 'side_panel';
      sidePanelGroup.add(gfm);
    }
    const glassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: '#b8d4e8',
        transparent: true,
        opacity: isSoftwareGl ? 0.16 : 0.12,
        roughness: 0.04,
        metalness: 0.08,
        clearcoat: 1.0,
        depthWrite: false,
      }),
    );
    const glassPane = new THREE.Mesh(track(new THREE.BoxGeometry(0.004, bodyH - fr * 2 - 0.008, D - fr * 2 - 0.008)), glassMat);
    glassPane.userData.interactivePart = 'side_panel';
    glassPane.position.set(sideX, bodyCenterY, 0);
    sidePanelGroup.add(glassPane);
  } else {
    const retroCover = new THREE.Mesh(track(new THREE.BoxGeometry(0.005, bodyH - 0.004, D - 0.004)), caseMat);
    retroCover.userData.interactivePart = 'side_panel';
    retroCover.position.set(sideX, bodyCenterY, 0);
    retroCover.castShadow = true;
    sidePanelGroup.add(retroCover);
  }
  root.add(sidePanelGroup);

  // ── 11. SIMULATION & ANIMATION LOOP ──
  let simState = createInitialDesktopPcSimState(specs, (recipe.geometryParams.glassSideOpen ?? 0) >= 0.5);
  let openAnim01 = simState.sidePanelOpen ? 1 : 0;
  let lastPostCodeDrawn = 'AA';
  let lastPostColor = '#22d3ee';
  const dummyMat4 = new THREE.Matrix4();
  const rotMat4 = new THREE.Matrix4();
  const transMat4 = new THREE.Matrix4();
  const xRot90 = new THREE.Matrix4().makeRotationX(Math.PI / 2);

  const updateFanRotors = () => {
    const a = simState.fanAngleRad;
    if (frontFanInst) {
      rotMat4.makeRotationZ(a);
      for (let i = 0; i < frontFanCenters.length; i++) {
        const c = frontFanCenters[i];
        transMat4.makeTranslation(c.x, c.y, c.z);
        dummyMat4.multiplyMatrices(transMat4, rotMat4);
        frontFanInst.setMatrixAt(i, dummyMat4);
      }
      frontFanInst.instanceMatrix.needsUpdate = true;
    }
    rearFanMesh.rotation.z = -a * 1.05;
    if (topFanInst) {
      rotMat4.makeRotationZ(a * 0.92);
      for (let i = 0; i < topFanCenters.length; i++) {
        const c = topFanCenters[i];
        transMat4.makeTranslation(c.x, c.y, c.z);
        dummyMat4.multiplyMatrices(transMat4, xRot90);
        dummyMat4.multiply(rotMat4);
        topFanInst.setMatrixAt(i, dummyMat4);
      }
      topFanInst.instanceMatrix.needsUpdate = true;
    }
    if (towerFanMesh) towerFanMesh.rotation.z = a * 1.15;
    const gpuSpin = simState.powerMode === 'idle' ? a * 0.25 : a * 1.25;
    rotMat4.makeRotationZ(gpuSpin);
    for (let i = 0; i < gpuFanCenters.length; i++) {
      const c = gpuFanCenters[i];
      transMat4.makeTranslation(c.x, c.y, c.z);
      dummyMat4.multiplyMatrices(transMat4, xRot90);
      dummyMat4.multiply(rotMat4);
      gpuFanInst.setMatrixAt(i, dummyMat4);
    }
    gpuFanInst.instanceMatrix.needsUpdate = true;
  };
  updateFanRotors();

  const applyVisualState = (elapsed: number, explodeM: number) => {
    const rgbDef = DESKTOP_PC_RGB_MODES[simState.rgbModeIndex];
    const poweredOn = simState.powerMode !== 'off';
    const isSleep = simState.powerMode === 'sleep';
    if (!poweredOn || rgbDef.id === 'off') {
      rgbEmissiveMat.emissiveIntensity = 0;
      rgbEmissiveMat.color.set('#333c4d');
    } else if (rgbDef.id === 'prism_wave') {
      const col = new THREE.Color().setHSL((elapsed * 0.16) % 1, 0.85, 0.56);
      rgbEmissiveMat.color.copy(col);
      rgbEmissiveMat.emissive.copy(col);
      rgbEmissiveMat.emissiveIntensity = isSleep ? 0.35 + Math.sin(elapsed * 2.2) * 0.25 : 2.15;
    } else {
      const col = new THREE.Color(rgbDef.hex);
      rgbEmissiveMat.color.copy(col);
      rgbEmissiveMat.emissive.copy(col);
      rgbEmissiveMat.emissiveIntensity = isSleep ? 0.35 + Math.sin(elapsed * 2.2) * 0.25 : 2.15;
    }

    pwrRingMat.emissiveIntensity = !poweredOn ? 0.08 : isSleep ? 0.4 + Math.sin(elapsed * 2.4) * 0.35 : 2.2;
    hddLedMat.emissiveIntensity = poweredOn && !isSleep ? 0.4 + (Math.sin(elapsed * 19.0) > 0.3 ? 1.8 : 0.1) : 0;

    const desiredPostColor = simState.powerMode === 'rendering' && simState.cpuTempC >= 88
      ? '#ef4444'
      : simState.powerMode === 'booting'
        ? '#f59e0b'
        : simState.powerMode === 'sleep'
          ? '#64748b'
          : '#22d3ee';
    if (simState.postCode !== lastPostCodeDrawn || desiredPostColor !== lastPostColor) {
      drawPostCode(postHandle, simState.postCode, desiredPostColor);
      postMat.emissive.set(desiredPostColor);
      postMat.emissiveIntensity = poweredOn ? 1.7 : 0;
      lastPostCodeDrawn = simState.postCode;
      lastPostColor = desiredPostColor;
    }

    const targetOpen = simState.sidePanelOpen ? 1 : 0;
    openAnim01 += (targetOpen - openAnim01) * 0.18;
    sidePanelGroup.position.set(explodeM * 0.95 + openAnim01 * 0.14, 0, openAnim01 * 0.06);
    sidePanelGroup.rotation.y = openAnim01 * 0.28;
    rightPanel.position.x = -W * 0.5 + t * 0.9 - explodeM * 0.55;
    frontGroup.position.z = explodeM * 0.72;
    topFilter.position.y = H + 0.002 + explodeM * 0.45;
    gpuGroup.position.x = explodeM * 0.28;
  };

  const getOverlayState = (): DesktopPcOverlaySnapshot => {
    const rgbDef = DESKTOP_PC_RGB_MODES[simState.rgbModeIndex];
    return {
      kind: 'desktop_pc',
      archetypeId: arch.id,
      shortLabel: arch.shortLabel,
      moboStandard: arch.moboStandard,
      dimensionsMm: `${Math.round(W * 1000)}×${Math.round(H * 1000)}×${Math.round(D * 1000)}mm`,
      volumeLiters: specs.volumeLiters,
      powerMode: simState.powerMode,
      fanCurve: simState.fanCurve,
      rgbLabel: rgbDef.label,
      rgbHex: rgbDef.hex,
      sidePanelOpen: simState.sidePanelOpen,
      hasGlassPanel: specs.hasGlassPanel,
      cpuTempC: simState.cpuTempC,
      gpuTempC: simState.gpuTempC,
      wattageW: simState.wattageW,
      psuRatedWatts: arch.psuRatedWatts,
      psuLoadPct: Math.min(100, Math.round((simState.wattageW / arch.psuRatedWatts) * 100)),
      fanRpm: simState.fanRpm,
      airflowCfm: simState.airflowCfm,
      noiseDbA: simState.noiseDbA,
      postCode: simState.postCode,
      lastEvent: simState.lastEvent,
    };
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlayState,
    dispatchAction: (action: string, payload?: string) => {
      switch (action) {
        case 'pc_power':
          simState = triggerDesktopPcPowerButton(simState);
          return { toast: simState.lastEvent };
        case 'pc_set_mode': {
          const mode = payload as DesktopPcPowerMode;
          if (['idle', 'gaming', 'rendering', 'sleep', 'off'].includes(mode)) {
            simState = {
              ...simState,
              powerMode: mode,
              postCode: mode === 'off' ? '--' : mode === 'sleep' ? 'S3' : 'AA',
              lastEvent: `Workload → ${mode.toUpperCase()}`,
            };
          }
          return { toast: simState.lastEvent };
        }
        case 'pc_toggle_panel':
          simState = {
            ...simState,
            sidePanelOpen: !simState.sidePanelOpen,
            lastEvent: simState.sidePanelOpen ? 'Side panel closed' : 'Side panel opened for airflow & access',
          };
          return { toast: simState.lastEvent };
        case 'pc_cycle_rgb': {
          const nextIdx = ((simState.rgbModeIndex + 1) % DESKTOP_PC_RGB_MODES.length) as 0 | 1 | 2 | 3;
          simState = { ...simState, rgbModeIndex: nextIdx, lastEvent: `Lighting → ${DESKTOP_PC_RGB_MODES[nextIdx].label}` };
          return { toast: simState.lastEvent };
        }
        case 'pc_set_fan_curve': {
          const curve = payload as DesktopPcFanCurve;
          if (['silent', 'balanced', 'turbo'].includes(curve)) {
            simState = { ...simState, fanCurve: curve, lastEvent: `Fan curve → ${curve.toUpperCase()}` };
          }
          return { toast: simState.lastEvent };
        }
        case 'pc_reset':
          simState = createInitialDesktopPcSimState(specs, false);
          return { toast: 'Desktop PC reset to idle' };
        default:
          return undefined;
      }
    },
    handlePointerHit: (hit: THREE.Intersection) => {
      const part = hit.object.userData?.interactivePart;
      if (part === 'power_button') {
        simState = triggerDesktopPcPowerButton(simState);
        return { handled: true, toast: simState.lastEvent };
      }
      if (part === 'side_panel') {
        simState = {
          ...simState,
          sidePanelOpen: !simState.sidePanelOpen,
          lastEvent: simState.sidePanelOpen ? 'Side panel closed' : 'Side panel opened',
        };
        return { handled: true, toast: simState.lastEvent };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'pc_power_button',
      role: 'hand_grip_r',
      vrmBone: 'rightHand',
      label: 'Power Button',
      gripPose: 'pinch',
      position: [pwrBtnPos.x, pwrBtnPos.y + 0.01, pwrBtnPos.z],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'pc_chassis_carry',
      role: 'hand_grip_l',
      vrmBone: 'leftHand',
      label: 'Top Carry Rim',
      gripPose: 'power_grip',
      position: [0, H, 0],
      rotationEuler: [0, Math.PI / 2, 0],
    },
  ];

  applyVisualState(0, recipe.constructionTiers.explodeM ?? 0);

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, elapsed: number, explodeM: number) => {
      simState = stepDesktopPcPhysics(simState, specs, dt);
      updateFanRotors();
      applyVisualState(elapsed, explodeM);
    },
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
