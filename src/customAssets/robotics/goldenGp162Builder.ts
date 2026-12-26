import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  GoldenGp162OverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
} from '../../utils/chamferGeometry';
import { bevelRawPrimitiveGeometry } from '../../utils/universalCadBeveler';
import {
  createInitialGoldenGp162State,
  dispatchGoldenGp162Action,
  evaluateNvr2DisplayAndSafety,
  GOLDEN_MODEL_SPECS,
  GoldenGp162SimState,
  NVR2_BATTERY_LED_HEX,
  solveGoldenDifferentialDrive,
  stepGoldenGp162Sim,
} from './goldenGp162Math';

function sanitizeUnitNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  let norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!norm) {
    geo.computeVertexNormals();
    norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  }
  if (norm) {
    for (let i = 0; i < norm.count; i++) {
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(len) || len < 1e-4) {
        norm.setXYZ(i, 0, 1, 0);
      } else if (Math.abs(len - 1) > 1e-3) {
        norm.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }
  }
  return geo;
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
    sanitizeUnitNormals(g);
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    raw.dispose();
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged ? sanitizeUnitNormals(merged) : null;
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
    minDim >= 0.005
      ? createChamferedBoxGeometry(w, h, d, Math.min(0.003, minDim * 0.16), 1)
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
    minR >= 0.008 && h >= 0.006
      ? createChamferedCylinderGeometry(rt, rb, h, segs, Math.min(0.002, minR * 0.12, h * 0.18))
      : new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx || ry || rz) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  }
  g.translate(x, y, z);
  bucket.push(g);
}

function addTube(
  bucket: THREE.BufferGeometry[],
  points: Array<[number, number, number]>,
  radius: number,
  tubularSegments = 28,
  radialSegments = 12,
): void {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    false,
    'catmullrom',
    0.38,
  );
  const g = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  bucket.push(sanitizeUnitNormals(g));
}

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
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
  return { tex, canvas, ctx };
}

/**
 * Adds a strictly Clockwise (CW) rectangular slot hole inside a CCW THREE.Shape (`det = +1` law).
 */
function addCwRectHole(shape: THREE.Shape, cx: number, cy: number, w: number, h: number): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hole = new THREE.Path();
  // CW order: top-left -> top-right -> bottom-right -> bottom-left
  hole.moveTo(cx - hw, cy + hh);
  hole.lineTo(cx + hw, cy + hh);
  hole.lineTo(cx + hw, cy - hh);
  hole.lineTo(cx - hw, cy - hh);
  hole.closePath();
  shape.holes.push(hole);
}

/**
 * Builds a Foam-Filled Flat-Free 5-Spoke Wheel (tire + 5-window pierced rim) centered at origin, axle along X.
 */
function buildFlatFreeWheelMeshes(
  outerRadiusM: number,
  widthM: number,
  tireBucket: THREE.BufferGeometry[],
  rimBucket: THREE.BufferGeometry[],
  xOffset = 0,
): void {
  const rimOuterR = outerRadiusM * 0.64;
  const hubR = outerRadiusM * 0.22;

  // Molded flat-free tire carcass (torus crown + shoulder cylinders + lug blocks)
  const tireWall = new THREE.CylinderGeometry(outerRadiusM * 0.96, outerRadiusM * 0.96, widthM * 0.92, 24);
  tireWall.rotateZ(Math.PI / 2);
  tireWall.translate(xOffset, 0, 0);
  tireBucket.push(tireWall);

  const crown = new THREE.TorusGeometry(outerRadiusM * 0.84, outerRadiusM * 0.165, 10, 26);
  crown.rotateY(Math.PI / 2);
  crown.scale(widthM / (outerRadiusM * 0.36), 1, 1);
  crown.translate(xOffset, 0, 0);
  tireBucket.push(crown);

  const lugCount = outerRadiusM >= 0.09 ? 16 : 10;
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const lug = new THREE.BoxGeometry(widthM * 0.84, outerRadiusM * 0.055, outerRadiusM * 0.11);
    lug.rotateX(-a);
    lug.translate(xOffset, Math.cos(a) * (outerRadiusM * 0.975), Math.sin(a) * (outerRadiusM * 0.975));
    tireBucket.push(lug);
  }

  // 5-Spoke Pierced Alloy-Style Rim (CCW outer circle + 5 CW sector window holes, extruded & rotated to X axle)
  const rimShape = new THREE.Shape();
  rimShape.absarc(0, 0, rimOuterR, 0, Math.PI * 2, false);
  if (outerRadiusM >= 0.065) {
    for (let s = 0; s < 5; s++) {
      const a0 = (s / 5) * Math.PI * 2 + 0.16;
      const a1 = ((s + 1) / 5) * Math.PI * 2 - 0.16;
      const rIn = hubR * 1.25;
      const rOut = rimOuterR * 0.8;
      // CW loop inside 2D plane: outer arc CCW? Wait: in polar (r, theta), going from a1 down to a0 along rOut, then a0 up to a1 along rIn encloses area in CW order!
      const win = new THREE.Path();
      win.moveTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
      const midA = (a0 + a1) * 0.5;
      win.lineTo(Math.cos(midA) * rOut, Math.sin(midA) * rOut);
      win.lineTo(Math.cos(a0) * rOut, Math.sin(a0) * rOut);
      win.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      win.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
      win.closePath();
      rimShape.holes.push(win);
    }
  }

  const rimDepth = widthM * 0.72;
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: rimDepth,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.0018,
    bevelSegments: 1,
    curveSegments: 20,
  });
  rimGeo.translate(0, 0, -rimDepth * 0.5);
  rimGeo.rotateY(-Math.PI / 2); // Positive determinant side-profile law
  rimGeo.translate(xOffset, 0, 0);
  rimBucket.push(sanitizeUnitNormals(rimGeo));

  // Center axle cap + 5 lug bolts
  addCylinder(rimBucket, hubR * 0.62, hubR * 0.62, widthM * 0.86, 12, xOffset, 0, 0, 0, 0, Math.PI / 2);
}

/**
 * Builds a pierced Slotted Under-Seat Basket wall panel with true CW vertical slots (`det = +1`).
 */
function buildSlottedBasketWall(
  widthM: number,
  heightM: number,
  thicknessM: number,
  slotCount: number,
  twoRows: boolean,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = widthM * 0.5;
  const hh = heightM * 0.5;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const usableW = widthM * 0.82;
  const slotW = Math.min(0.0085, (usableW / Math.max(2, slotCount)) * 0.44);
  if (twoRows) {
    const slotH = heightM * 0.25;
    for (let i = 0; i < slotCount; i++) {
      const cx = -usableW * 0.5 + (slotCount === 1 ? 0 : (i / (slotCount - 1)) * usableW);
      // Leave center solid medallion zone on front panel
      if (Math.abs(cx) < 0.028) continue;
      addCwRectHole(shape, cx, heightM * 0.17, slotW, slotH);
      addCwRectHole(shape, cx, -heightM * 0.17, slotW, slotH);
    }
  } else {
    const slotH = heightM * 0.52;
    for (let i = 0; i < slotCount; i++) {
      const cx = -usableW * 0.5 + (slotCount === 1 ? 0 : (i / (slotCount - 1)) * usableW);
      addCwRectHole(shape, cx, 0.004, slotW, slotH);
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessM,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -thicknessM * 0.5);
  return sanitizeUnitNormals(geo);
}

/**
 * Draws the live PG Drives nVR2 50A Remote Faceplate (10-LED Battery/Diagnostic Gauge + 5-LED Speed Scale + Keys).
 */
function paintNvr2FaceplateCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: GoldenGp162SimState,
  elapsedSec: number,
): void {
  const evalLeds = evaluateNvr2DisplayAndSafety(state, elapsedSec);

  ctx.fillStyle = '#141820';
  ctx.fillRect(0, 0, w, h);

  // Outer silver/slate bezel outline
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(10, 10, w - 20, h - 20, 38);
  ctx.stroke();

  // Top curved 10-LED Battery Charge & Diagnostic Array (3 Red, 4 Amber, 3 Green)
  const cx = w * 0.5;
  const arcCy = 132;
  const arcR = 92;
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const angle = Math.PI * (1.16 - t * 0.32) - Math.PI * 0.5;
    // Spread from left (-52 deg) to right (+52 deg) across top arc
    const theta = -Math.PI * 0.5 + (t - 0.5) * 1.18;
    const lx = cx + Math.sin(theta) * arcR;
    const ly = arcCy - Math.cos(theta) * (arcR * 0.58);
    const bright = evalLeds.batteryLeds[i];
    const baseHex = NVR2_BATTERY_LED_HEX[i];
    void angle;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(theta * 0.65);
    ctx.fillStyle = bright > 0.35 ? baseHex : '#1e2634';
    if (bright > 0.55) {
      ctx.shadowColor = baseHex;
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.roundRect(-8, -11, 16, 22, 4);
    ctx.fill();
    ctx.restore();
  }

  // Power On/Off pill button (Teal outline with I/O icon)
  ctx.fillStyle = state.powerOn ? '#0f2f38' : '#1b2230';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(cx - 42, 74, 84, 34, 17);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = state.powerOn ? '#7dd3fc' : '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, 91, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, 81);
  ctx.lineTo(cx, 96);
  ctx.stroke();

  // Horn button (Coral/Orange outline)
  ctx.fillStyle = state.hornTimerSec > 0 ? '#7c2d12' : '#1b2230';
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx - 50, 118, 100, 32, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fda4af';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HORN', cx, 139);

  // 5-LED Maximum Speed / Profile Indicator Scale
  for (let s = 0; s < 5; s++) {
    const sx = cx - 44 + s * 22;
    const sy = 169;
    const b = evalLeds.speedLeds[s];
    ctx.fillStyle = b > 0.35 ? '#fbbf24' : '#222b3a';
    if (b > 0.55) {
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 10;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.beginPath();
    ctx.arc(sx, sy, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Speed SLOWER (Left Half-Oval Turtle) & Speed FASTER (Right Half-Oval Rabbit)
  ctx.fillStyle = '#1b2434';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx - 64, 186, 54, 48, 20);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(cx + 10, 186, 54, 48, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#bae6fd';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('SLOW', cx - 37, 215);
  ctx.fillText('FAST', cx + 37, 215);

  // Bottom Diagnostic Readout Strip
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px monospace';
  const footer =
    evalLeds.activeFaultCode > 0
      ? `TRIP: ${evalLeds.activeFaultCode} LED`
      : state.electronicLocked
        ? 'nVR2 LOCKED'
        : state.oonapuActive
          ? 'OONAPU'
          : `PG nVR2 · 50A`;
  ctx.fillText(footer, cx, h - 18);
}

interface GoldenSharedMaterials {
  framePaint: THREE.MeshPhysicalMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  chromeSteel: THREE.MeshStandardMaterial;
  absBlack: THREE.MeshStandardMaterial;
  rubberTire: THREE.MeshStandardMaterial;
  vinylSeat: THREE.MeshPhysicalMaterial;
  yellowLever: THREE.MeshStandardMaterial;
  goldCrest: THREE.MeshStandardMaterial;
  safetyOrange: THREE.MeshStandardMaterial;
  roverAnodized: THREE.MeshPhysicalMaterial;
  lidarGlass: THREE.MeshPhysicalMaterial;
  chargerLedGreen: THREE.MeshStandardMaterial;
  chargerLedRed: THREE.MeshStandardMaterial;
  goldenSideBadgeMat: THREE.MeshStandardMaterial;
  pinchLabelMat: THREE.MeshStandardMaterial;
  nvr2ScreenMat: THREE.MeshStandardMaterial;
  nvr2CanvasHandle: { tex: THREE.CanvasTexture; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null;
  disposeAll: () => void;
}

function createGoldenMaterials(
  recipe: ProceduralRecipe,
  defaultFrameHex: string,
  isSoftwareGl: boolean,
  initialState: GoldenGp162SimState,
): GoldenSharedMaterials {
  const accentHex = recipe.materialParams?.accentColor || defaultFrameHex;
  const framePaint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.28,
    metalness: 0.62,
    clearcoat: isSoftwareGl ? 0 : 0.7,
    clearcoatRoughness: 0.18,
  });
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x222832,
    roughness: 0.48,
    metalness: 0.78,
  });
  const chromeSteel = new THREE.MeshStandardMaterial({
    color: 0xd8e0ea,
    roughness: 0.22,
    metalness: 0.9,
  });
  const absBlack = new THREE.MeshStandardMaterial({
    color: 0x2a313e,
    roughness: 0.44,
    metalness: 0.16,
  });
  const rubberTire = new THREE.MeshStandardMaterial({
    color: 0x13161c,
    roughness: 0.91,
    metalness: 0.03,
  });
  const vinylSeat = new THREE.MeshPhysicalMaterial({
    color: 0x1b1f27,
    roughness: 0.46,
    metalness: 0.06,
    clearcoat: isSoftwareGl ? 0 : 0.24,
    clearcoatRoughness: 0.48,
  });
  const yellowLever = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.36,
    metalness: 0.1,
  });
  const goldCrest = new THREE.MeshStandardMaterial({
    color: 0xe5a93c,
    roughness: 0.28,
    metalness: 0.82,
  });
  const safetyOrange = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.45,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const roverAnodized = new THREE.MeshPhysicalMaterial({
    color: 0x1c2432,
    roughness: 0.34,
    metalness: 0.84,
  });
  const lidarGlass = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.15,
    metalness: 0.15,
    transparent: true,
    opacity: 0.72,
  });
  const chargerLedGreen = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  const chargerLedRed = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });

  const badgeCanvas = createCanvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#11141a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e5a93c';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#e5a93c';
    ctx.beginPath();
    ctx.arc(34, h * 0.5, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#11141a';
    ctx.font = 'bold 18px serif';
    ctx.textAlign = 'center';
    ctx.fillText('G', 34, h * 0.5 + 6);
    ctx.fillStyle = '#f5c45e';
    ctx.font = 'bold 26px serif';
    ctx.textAlign = 'left';
    ctx.fillText('GOLDEN', 60, 36);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('LITERIDER ENVY · 24V RWD', 61, 52);
  });

  const goldenSideBadgeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: badgeCanvas?.tex ?? null,
    roughness: 0.35,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const pinchCanvas = createCanvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('! WARNING', w * 0.5, 19);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('PINCH POINT', w * 0.5, 54);
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('DRIVE ↑  |  FREEWHEEL ↓', w * 0.5, 80);
  });

  const pinchLabelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pinchCanvas?.tex ?? null,
    roughness: 0.4,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const nvr2CanvasHandle = createCanvasTexture(256, 268, (ctx, w, h) => {
    paintNvr2FaceplateCanvas(ctx, w, h, initialState, 0);
  });

  const nvr2ScreenMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: nvr2CanvasHandle?.tex ?? null,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: nvr2CanvasHandle?.tex ?? null,
    emissiveIntensity: 0.42,
    roughness: 0.3,
    metalness: 0.08,
  });

  const allMats: THREE.Material[] = [
    framePaint,
    darkSteel,
    chromeSteel,
    absBlack,
    rubberTire,
    vinylSeat,
    yellowLever,
    goldCrest,
    safetyOrange,
    roverAnodized,
    lidarGlass,
    chargerLedGreen,
    chargerLedRed,
    goldenSideBadgeMat,
    pinchLabelMat,
    nvr2ScreenMat,
  ];
  const allTex: Array<THREE.Texture | undefined> = [
    badgeCanvas?.tex,
    pinchCanvas?.tex,
    nvr2CanvasHandle?.tex,
  ];

  return {
    framePaint,
    darkSteel,
    chromeSteel,
    absBlack,
    rubberTire,
    vinylSeat,
    yellowLever,
    goldCrest,
    safetyOrange,
    roverAnodized,
    lidarGlass,
    chargerLedGreen,
    chargerLedRed,
    goldenSideBadgeMat,
    pinchLabelMat,
    nvr2ScreenMat,
    nvr2CanvasHandle,
    disposeAll: () => {
      for (const m of allMats) m.dispose();
      for (const t of allTex) t?.dispose();
    },
  };
}

/**
 * Tier 1 Builder: Rear 24V Transaxle Drive Train Half (Motors, Gearboxes, Electromagnetic Brakes,
 * Yellow Freewheel Levers, Pinch-Point Label, Rear Grab Loop, Anti-Tip Wheels & 8"/9" Drive Wheels).
 */
function buildRearTransaxleTier(
  mats: GoldenSharedMaterials,
  rearWheelRadiusM: number,
  antiTipRadiusM: number,
  axleZ: number,
  disposables: THREE.BufferGeometry[],
): {
  group: THREE.Group;
  leftWheelGroup: THREE.Group;
  rightWheelGroup: THREE.Group;
  leftBrakeLeverPivot: THREE.Group;
  rightBrakeLeverPivot: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'RearTransaxleDriveTrain';

  const steelGeos: THREE.BufferGeometry[] = [];
  const chromeGeos: THREE.BufferGeometry[] = [];
  const antiTipTireGeos: THREE.BufferGeometry[] = [];

  const axleY = rearWheelRadiusM;
  const trackHalfX = 0.236; // Overall width = 2 * (0.236 + 0.048) = 0.568m (~22.5")

  // Cross-transaxle bridge beam, central frame interlock cradle, and twin 24V DC motor/gearbox cans
  addBox(steelGeos, 0.36, 0.052, 0.068, 0, axleY + 0.012, axleZ);
  addBox(steelGeos, 0.11, 0.048, 0.11, 0, axleY + 0.048, axleZ + 0.028); // Frame latch receiver hook

  for (const side of [-1, 1] as const) {
    // Cast gearbox housing near wheel hub
    addBox(chromeGeos, 0.058, 0.092, 0.088, side * 0.165, axleY + 0.008, axleZ);
    // Transverse 24V brushed permanent-magnet DC motor can
    addCylinder(
      steelGeos,
      0.036,
      0.036,
      0.115,
      16,
      side * 0.095,
      axleY + 0.014,
      axleZ - 0.018,
      0,
      0,
      Math.PI / 2,
    );
    // Inboard electromagnetic parking brake bell housing
    addCylinder(
      chromeGeos,
      0.031,
      0.031,
      0.026,
      14,
      side * 0.038,
      axleY + 0.014,
      axleZ - 0.018,
      0,
      0,
      Math.PI / 2,
    );
    // Axle spindle shaft
    addCylinder(
      chromeGeos,
      0.013,
      0.013,
      0.075,
      12,
      side * 0.205,
      axleY,
      axleZ,
      0,
      0,
      Math.PI / 2,
    );

    // Tubular rear anti-tip fork + 2"/3" anti-tip wheel (hovering 14mm above y=0 per anti-tip clearance)
    const antiY = antiTipRadiusM + 0.014;
    const antiZ = axleZ - rearWheelRadiusM - 0.026;
    addTube(
      steelGeos,
      [
        [side * 0.125, axleY + 0.005, axleZ - 0.032],
        [side * 0.125, antiY + 0.026, antiZ + 0.025],
        [side * 0.125, antiY, antiZ],
      ],
      0.0095,
      12,
      8,
    );
    addBox(steelGeos, 0.034, 0.032, 0.028, side * 0.125, antiY + 0.006, antiZ);
    buildFlatFreeWheelMeshes(antiTipRadiusM, 0.022, antiTipTireGeos, steelGeos, side * 0.125);
    // Translate the anti-tip wheel geometries just added
    const lastTireCount = 12; // 1 wall + 1 crown + 10 lugs
    for (let k = antiTipTireGeos.length - lastTireCount; k < antiTipTireGeos.length; k++) {
      antiTipTireGeos[k].translate(0, antiY, antiZ);
    }
    for (let k = steelGeos.length - 2; k < steelGeos.length; k++) {
      steelGeos[k].translate(0, antiY, antiZ);
    }
  }

  // Rear wire grab handle loop (Fig. 15)
  addTube(
    steelGeos,
    [
      [-0.062, axleY - 0.008, axleZ - 0.04],
      [-0.068, axleY - 0.014, axleZ - 0.115],
      [0, axleY - 0.014, axleZ - 0.122],
      [0.068, axleY - 0.014, axleZ - 0.115],
      [0.062, axleY - 0.008, axleZ - 0.04],
    ],
    0.0065,
    18,
    8,
  );

  // Motor terminal junction block
  addBox(steelGeos, 0.078, 0.034, 0.042, 0, axleY + 0.042, axleZ - 0.022);

  const mergedSteel = safeMerge(steelGeos);
  if (mergedSteel) {
    disposables.push(mergedSteel);
    group.add(new THREE.Mesh(mergedSteel, mats.darkSteel));
  }
  const mergedChrome = safeMerge(chromeGeos);
  if (mergedChrome) {
    disposables.push(mergedChrome);
    group.add(new THREE.Mesh(mergedChrome, mats.chromeSteel));
  }
  const mergedAntiTire = safeMerge(antiTipTireGeos);
  if (mergedAntiTire) {
    disposables.push(mergedAntiTire);
    group.add(new THREE.Mesh(mergedAntiTire, mats.rubberTire));
  }

  // Orange WARNING PINCH POINT rear label plate (Fig. 15)
  const pinchGeo = sanitizeUnitNormals(new THREE.PlaneGeometry(0.068, 0.026));
  pinchGeo.rotateY(Math.PI);
  pinchGeo.translate(0, axleY + 0.066, axleZ - 0.056);
  disposables.push(pinchGeo);
  group.add(new THREE.Mesh(pinchGeo, mats.pinchLabelMat));

  // Yellow Freewheel Mode Levers (Fig. 15: Pull UP = Drive, Push DOWN = Freewheel — coaxial X pivot)
  const brakeLeversPivot = new THREE.Group();
  brakeLeversPivot.position.set(0, axleY + 0.022, axleZ - 0.045);
  const leverGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    addCylinder(leverGeos, 0.0045, 0.0045, 0.036, 8, side * 0.078, 0.016, -0.012, -0.35, 0, 0);
    addCylinder(leverGeos, 0.011, 0.009, 0.024, 12, side * 0.078, 0.032, -0.02, -0.35, 0, 0);
  }
  const lg = safeMerge(leverGeos);
  if (lg) {
    disposables.push(lg);
    brakeLeversPivot.add(new THREE.Mesh(lg, mats.yellowLever));
  }
  group.add(brakeLeversPivot);
  const leftBrakeLeverPivot = brakeLeversPivot;
  const rightBrakeLeverPivot = brakeLeversPivot;

  // Left & Right 8"/9" Flat-Free Rear Drive Wheels (individually rotatable for live differential drive!)
  const makeDriveWheel = (side: -1 | 1): THREE.Group => {
    const wGroup = new THREE.Group();
    wGroup.position.set(side * trackHalfX, axleY, axleZ);
    const tGeos: THREE.BufferGeometry[] = [];
    const rGeos: THREE.BufferGeometry[] = [];
    buildFlatFreeWheelMeshes(rearWheelRadiusM, 0.066, tGeos, rGeos, 0);
    const mt = safeMerge(tGeos);
    const mr = safeMerge(rGeos);
    if (mt) {
      disposables.push(mt);
      wGroup.add(new THREE.Mesh(mt, mats.rubberTire));
    }
    if (mr) {
      disposables.push(mr);
      wGroup.add(new THREE.Mesh(mr, mats.absBlack));
    }
    group.add(wGroup);
    return wGroup;
  };
  const leftWheelGroup = makeDriveWheel(-1);
  const rightWheelGroup = makeDriveWheel(1);

  return {
    group,
    leftWheelGroup,
    rightWheelGroup,
    leftBrakeLeverPivot,
    rightBrakeLeverPivot,
  };
}

/**
 * Tier 2 Builder: Tubular Steel Perimeter Front Frame, Slotted Under-Seat Basket,
 * 2-Position Center Seat Post Receiver (17mm/8mm), Pivoting Front Caster Beam + 6" Casters,
 * and Flip-Up Height/Angle-Adjustable Footplate.
 */
function buildFrontFrameBasketTier(
  mats: GoldenSharedMaterials,
  wheelbaseLenM: number,
  casterRadiusM: number,
  axleRearZ: number,
  disposables: THREE.BufferGeometry[],
): {
  group: THREE.Group;
  seatPostInnerMesh: THREE.Mesh;
  leftCasterSwivel: THREE.Group;
  rightCasterSwivel: THREE.Group;
  footplateHinge: THREE.Group;
  seatPostBaseY: number;
  seatPostZ: number;
} {
  const group = new THREE.Group();
  group.name = 'TubularFrameBasketAndCasters';

  const framePaintGeos: THREE.BufferGeometry[] = [];
  const steelGeos: THREE.BufferGeometry[] = [];
  const chromeGeos: THREE.BufferGeometry[] = [];
  const basketAbsGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];

  const frontCasterZ = axleRearZ + wheelbaseLenM * 0.64;
  const seatPostZ = axleRearZ + wheelbaseLenM * 0.25;
  const rearHoopZ = axleRearZ - 0.085;
  const tubeR = 0.0175;

  // Signature Golden Technologies LiteRider Envy Swept Tubular Steel Perimeter Hoop
  // Rear U-hoop wrapping behind the battery box -> climbing diagonally forward along both flanks -> meeting at the center seat-post cross-bridge!
  addTube(
    framePaintGeos,
    [
      [-0.195, 0.275, seatPostZ + 0.06],
      [-0.205, 0.24, axleRearZ + 0.02],
      [-0.185, 0.225, rearHoopZ],
      [0, 0.222, rearHoopZ - 0.018],
      [0.185, 0.225, rearHoopZ],
      [0.205, 0.24, axleRearZ + 0.02],
      [0.195, 0.275, seatPostZ + 0.06],
    ],
    tubeR,
    36,
    12,
  );

  // Upper cross-arch uniting left & right perimeter rails through the center seat-post collar (Fig. 1 & Fig. 7)
  addTube(
    framePaintGeos,
    [
      [-0.195, 0.275, seatPostZ + 0.06],
      [-0.12, 0.305, seatPostZ + 0.015],
      [0, 0.312, seatPostZ],
      [0.12, 0.305, seatPostZ + 0.015],
      [0.195, 0.275, seatPostZ + 0.06],
    ],
    tubeR * 0.96,
    24,
    12,
  );

  // Lower S-curved side stringers descending from rear drivetrain latch down to front caster beam (with GOLDEN side plate!)
  for (const side of [-1, 1] as const) {
    addTube(
      framePaintGeos,
      [
        [side * 0.175, 0.19, axleRearZ + 0.01],
        [side * 0.185, 0.135, seatPostZ + 0.03],
        [side * 0.165, 0.098, frontCasterZ - 0.045],
        [side * 0.222, 0.168, frontCasterZ],
      ],
      tubeR * 0.92,
      24,
      10,
    );
  }

  // Lower central spine keel + battery tray floor + frame-split locking handle (Fig. 6)
  addBox(steelGeos, 0.22, 0.022, wheelbaseLenM * 0.56, 0, 0.092, seatPostZ + 0.04);
  addBox(steelGeos, 0.25, 0.018, 0.17, 0, 0.145, axleRearZ + 0.055); // Battery drop tray floor
  // Frame-split release handle behind seat post (Fig. 6)
  addTube(
    steelGeos,
    [
      [-0.045, 0.16, axleRearZ + 0.12],
      [-0.045, 0.205, axleRearZ + 0.13],
      [0.045, 0.205, axleRearZ + 0.13],
      [0.045, 0.16, axleRearZ + 0.12],
    ],
    0.006,
    14,
    8,
  );

  // Pivoting Front Caster Cross-Beam + Headtubes
  addTube(
    framePaintGeos,
    [
      [-0.228, 0.172, frontCasterZ],
      [-0.11, 0.115, frontCasterZ - 0.01],
      [0, 0.108, frontCasterZ - 0.012],
      [0.11, 0.115, frontCasterZ - 0.01],
      [0.228, 0.172, frontCasterZ],
    ],
    0.016,
    22,
    10,
  );
  for (const side of [-1, 1] as const) {
    addCylinder(framePaintGeos, 0.022, 0.022, 0.068, 14, side * 0.228, 0.176, frontCasterZ);
    addCylinder(absGeosBucket(basketAbsGeos), 0.0235, 0.0235, 0.012, 14, side * 0.228, 0.214, frontCasterZ);
  }

  // Center Seat-Post Outer Receiver Sleeve + 17mm Lock Nut + Washer + 8mm Allen Cross-Bolt (Fig. 7)
  const seatPostBaseY = 0.312;
  addCylinder(framePaintGeos, 0.025, 0.026, 0.17, 16, 0, 0.255, seatPostZ);
  // 17mm hex lock nut & 8mm Allen bolt across receiver collar
  addCylinder(steelGeos, 0.01, 0.01, 0.064, 6, 0, 0.292, seatPostZ, 0, 0, Math.PI / 2);

  // Front Shroud & Footplate Height Bracket (10mm lock nuts + 4mm Allen bolts, Fig. 11)
  addBox(basketAbsGeos, 0.095, 0.062, 0.075, 0, 0.124, frontCasterZ + 0.012);
  addBox(steelGeos, 0.044, 0.078, 0.048, 0, 0.092, frontCasterZ + 0.045);
  addCylinder(steelGeos, 0.0055, 0.0055, 0.056, 6, 0, 0.106, frontCasterZ + 0.045, 0, 0, Math.PI / 2);
  addCylinder(steelGeos, 0.0055, 0.0055, 0.056, 6, 0, 0.082, frontCasterZ + 0.045, 0, 0, Math.PI / 2);

  // Slotted Under-the-Seat Storage Basket (true CW pierced apertures + Golden front crest, Figs. 1 & 34)
  const basketCenterZ = seatPostZ + 0.125;
  const basketY = 0.195;
  const basketW = 0.315;
  const basketD = 0.235;
  const basketH = 0.155;

  // Basket floor + upper rim collar
  addBox(basketAbsGeos, basketW - 0.016, 0.008, basketD - 0.016, 0, basketY - basketH * 0.5 + 0.004, basketCenterZ);

  const frontWall = buildSlottedBasketWall(basketW, basketH, 0.007, 13, true);
  frontWall.translate(0, basketY, basketCenterZ + basketD * 0.5);
  basketAbsGeos.push(frontWall);

  const backWall = buildSlottedBasketWall(basketW, basketH * 0.85, 0.007, 9, false);
  backWall.translate(0, basketY - 0.01, basketCenterZ - basketD * 0.5);
  basketAbsGeos.push(backWall);

  for (const side of [-1, 1] as const) {
    const sideWall = buildSlottedBasketWall(basketD, basketH, 0.007, 9, true);
    sideWall.rotateY(Math.PI / 2);
    sideWall.translate(side * (basketW * 0.5), basketY, basketCenterZ);
    basketAbsGeos.push(sideWall);
  }

  // Front Golden round crest medallion on basket
  addCylinder(goldGeos, 0.016, 0.016, 0.006, 16, 0, basketY + 0.005, basketCenterZ + basketD * 0.5 + 0.004, Math.PI / 2, 0, 0);

  // Side diagonal GOLDEN badge plates along lower S-frame rails
  const badgeGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const plate = sanitizeUnitNormals(new THREE.PlaneGeometry(0.145, 0.034));
    plate.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
    plate.rotateZ(side > 0 ? -0.44 : 0.44);
    plate.translate(side * 0.194, 0.152, seatPostZ + 0.01);
    badgeGeos.push(plate);
  }

  for (const g of chromeGeos) g.dispose();
  const mPaint = safeMerge(framePaintGeos);
  if (mPaint) {
    disposables.push(mPaint);
    group.add(new THREE.Mesh(mPaint, mats.framePaint));
  }
  const mSteel = safeMerge(steelGeos);
  if (mSteel) {
    disposables.push(mSteel);
    group.add(new THREE.Mesh(mSteel, mats.darkSteel));
  }
  const mBasket = safeMerge(basketAbsGeos);
  if (mBasket) {
    disposables.push(mBasket);
    group.add(new THREE.Mesh(mBasket, mats.absBlack));
  }
  const mGold = safeMerge(goldGeos);
  if (mGold) {
    disposables.push(mGold);
    group.add(new THREE.Mesh(mGold, mats.goldCrest));
  }
  const mBadge = safeMerge(badgeGeos);
  if (mBadge) {
    disposables.push(mBadge);
    group.add(new THREE.Mesh(mBadge, mats.goldenSideBadgeMat));
  }

  // Telescoping Inner Seat Post with Stop Collar (shifts +0.0254m = 1.0" between 21.5" and 22.5" positions, Fig. 7)
  const postGeos: THREE.BufferGeometry[] = [];
  addCylinder(postGeos, 0.019, 0.019, 0.145, 16, 0, 0.065, 0);
  addCylinder(postGeos, 0.032, 0.032, 0.022, 16, 0, 0.122, 0); // Stop & Thrust Collar
  addBox(postGeos, 0.018, 0.018, 0.044, 0, 0.122, 0.024); // Rotation Stop Tab
  const mPost = safeMerge(postGeos)!;
  disposables.push(mPost);
  const seatPostInnerMesh = new THREE.Mesh(mPost, mats.darkSteel);
  seatPostInnerMesh.position.set(0, seatPostBaseY, seatPostZ);
  group.add(seatPostInnerMesh);

  // Left & Right 6" Swivel Front Casters (touching y = 0)
  const makeCaster = (side: -1 | 1): THREE.Group => {
    const swivel = new THREE.Group();
    swivel.position.set(side * 0.228, casterRadiusM, frontCasterZ);
    const forkGeos: THREE.BufferGeometry[] = [];
    const tireGeos: THREE.BufferGeometry[] = [];
    const trailZ = -0.018;
    // Swivel stem + crown + twin fork legs
    addCylinder(forkGeos, 0.012, 0.012, 0.065, 12, 0, 0.142 - casterRadiusM, 0);
    addBox(forkGeos, 0.064, 0.016, 0.042, 0, casterRadiusM * 0.36 + 0.045, trailZ * 0.5);
    addBox(forkGeos, 0.008, casterRadiusM * 0.95, 0.026, -0.026, 0.024, trailZ * 0.6, 0.2, 0, 0);
    addBox(forkGeos, 0.008, casterRadiusM * 0.95, 0.026, 0.026, 0.024, trailZ * 0.6, 0.2, 0, 0);

    buildFlatFreeWheelMeshes(casterRadiusM, 0.038, tireGeos, forkGeos, 0);
    for (const tg of tireGeos) tg.translate(0, 0, trailZ);
    // Offset rim parts (last 2 geometries in forkGeos)
    forkGeos[forkGeos.length - 1].translate(0, 0, trailZ);
    forkGeos[forkGeos.length - 2].translate(0, 0, trailZ);

    const mf = safeMerge(forkGeos);
    const mt = safeMerge(tireGeos);
    if (mf) {
      disposables.push(mf);
      swivel.add(new THREE.Mesh(mf, mats.absBlack));
    }
    if (mt) {
      disposables.push(mt);
      swivel.add(new THREE.Mesh(mt, mats.rubberTire));
    }
    group.add(swivel);
    return swivel;
  };
  const leftCasterSwivel = makeCaster(-1);
  const rightCasterSwivel = makeCaster(1);

  // Flip-Up Height & Angle-Adjustable Footplate with Front Handle Cutout (CW hole!) + 17mm/8mm Angle Stop Bolt (Fig. 10)
  const footplateHinge = new THREE.Group();
  footplateHinge.position.set(0, 0.078, frontCasterZ + 0.056);

  const fpAbsGeos: THREE.BufferGeometry[] = [];
  const fpChromeGeos: THREE.BufferGeometry[] = [];

  // Planar footprint in CCW (x_2d = +X, y_2d = -Z) then rotateX(-Math.PI / 2) (`det = +1` law)
  const fpShape = new THREE.Shape();
  fpShape.moveTo(-0.115, 0);
  fpShape.lineTo(-0.132, -0.145);
  fpShape.lineTo(-0.085, -0.205);
  fpShape.lineTo(0.085, -0.205);
  fpShape.lineTo(0.132, -0.145);
  fpShape.lineTo(0.115, 0);
  fpShape.closePath();
  // True CW front hand-grip cutout aperture
  addCwRectHole(fpShape, 0, -0.168, 0.078, 0.026);

  const fpGeo = new THREE.ExtrudeGeometry(fpShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 1,
  });
  fpGeo.rotateX(-Math.PI / 2);
  fpAbsGeos.push(sanitizeUnitNormals(fpGeo));

  // Non-slip tread ribs atop footplate
  for (let r = 0; r < 5; r++) {
    addBox(fpAbsGeos, 0.19, 0.003, 0.008, 0, 0.019, 0.032 + r * 0.024);
  }
  // Underside 17mm Jam Nut + 8mm Allen Angle Adjustment Bolt (black-oxide steel hardware, Fig. 10)
  for (const g of fpChromeGeos) g.dispose();
  addCylinder(fpAbsGeos, 0.009, 0.009, 0.01, 6, 0, -0.008, 0.018, 0.45, 0, 0);
  addCylinder(fpAbsGeos, 0.005, 0.005, 0.028, 8, 0, -0.016, 0.012, 0.45, 0, 0);

  const mFpAbs = safeMerge(fpAbsGeos);
  if (mFpAbs) {
    disposables.push(mFpAbs);
    footplateHinge.add(new THREE.Mesh(mFpAbs, mats.absBlack));
  }
  group.add(footplateHinge);

  return {
    group,
    seatPostInnerMesh,
    leftCasterSwivel,
    rightCasterSwivel,
    footplateHinge,
    seatPostBaseY,
    seatPostZ,
  };
}

function absGeosBucket(b: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  return b;
}

/**
 * Tier 3 Builder: 24V Quick-Drop AGM/Gel Battery Pack (Carry Handle Aperture, Side Main Circuit Breaker Reset Button,
 * Bottom 3-Pin XLR Charger Port, 2 Removable Shipping Deactivate Blocks, and Off-Board 24V XLR Charger).
 */
function buildBatteryPackTier(
  mats: GoldenSharedMaterials,
  is22Ah: boolean,
  axleRearZ: number,
  disposables: THREE.BufferGeometry[],
): {
  group: THREE.Group;
  deactivateBlocksMesh: THREE.Mesh;
  offboardChargerGroup: THREE.Group;
  breakerButtonMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = 'QuickDrop24VBatteryPack';

  const boxW = is22Ah ? 0.242 : 0.228;
  const boxH = is22Ah ? 0.215 : 0.198;
  const boxD = is22Ah ? 0.176 : 0.162;
  const packCenterZ = axleRearZ + 0.032;
  const packBaseY = 0.156;

  const absGeos: THREE.BufferGeometry[] = [];
  const chromeGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];

  // Main molded lower battery enclosure
  addBox(absGeos, boxW, boxH * 0.64, boxD, 0, packBaseY + boxH * 0.32, packCenterZ);
  // Sloped upper hood with true CW pass-through carry handle aperture (Figs. 2, 17, 18)
  const handleArchShape = new THREE.Shape();
  const hw = boxW * 0.42;
  const hh = boxH * 0.36;
  handleArchShape.moveTo(-hw, 0);
  handleArchShape.lineTo(hw, 0);
  handleArchShape.lineTo(hw * 0.84, hh);
  handleArchShape.lineTo(-hw * 0.84, hh);
  handleArchShape.closePath();
  addCwRectHole(handleArchShape, 0, hh * 0.56, hw * 0.96, hh * 0.44);

  const handleDepth = 0.064;
  const handleGeo = new THREE.ExtrudeGeometry(handleArchShape, {
    depth: handleDepth,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 1,
  });
  handleGeo.translate(0, packBaseY + boxH * 0.62, packCenterZ - handleDepth * 0.5 - 0.014);
  absGeos.push(sanitizeUnitNormals(handleGeo));

  // Sloped forward ramp shroud behind seat post (matches Fig. 2 & Fig. 16)
  addBox(
    absGeos,
    boxW * 0.84,
    boxH * 0.34,
    boxD * 0.52,
    0,
    packBaseY + boxH * 0.66,
    packCenterZ + boxD * 0.22,
    0.42,
    0,
    0,
  );

  // Rear-bottom Alternate 3-Pin XLR Charger Port & Swing Cover (Fig. 18)
  for (const g of chromeGeos) g.dispose();
  addCylinder(
    absGeos,
    0.013,
    0.013,
    0.012,
    14,
    0,
    packBaseY + 0.032,
    packCenterZ - boxD * 0.5 - 0.004,
    Math.PI / 2,
    0,
    0,
  );
  for (const px of [-0.0045, 0, 0.0045]) {
    addCylinder(
      goldGeos,
      0.0014,
      0.0014,
      0.014,
      6,
      px,
      packBaseY + 0.032 + (px === 0 ? 0.003 : -0.002),
      packCenterZ - boxD * 0.5 - 0.005,
      Math.PI / 2,
      0,
      0,
    );
  }

  const mAbs = safeMerge(absGeos);
  if (mAbs) {
    disposables.push(mAbs);
    group.add(new THREE.Mesh(mAbs, mats.absBlack));
  }
  const mGold = safeMerge(goldGeos);
  if (mGold) {
    disposables.push(mGold);
    group.add(new THREE.Mesh(mGold, mats.goldCrest));
  }

  // Main Circuit Breaker Push-to-Reset Button under handle on right flank (Fig. 16)
  const breakerGeos: THREE.BufferGeometry[] = [];
  addCylinder(breakerGeos, 0.009, 0.011, 0.016, 12, 0, 0, 0, 0, 0, Math.PI / 2);
  const mBreaker = safeMerge(breakerGeos)!;
  disposables.push(mBreaker);
  const breakerButtonMesh = new THREE.Mesh(mBreaker, mats.chromeSteel);
  breakerButtonMesh.position.set(boxW * 0.5 + 0.006, packBaseY + boxH * 0.56, packCenterZ - 0.015);
  breakerButtonMesh.userData = { gp162Action: 'trip_or_reset_breaker' };
  group.add(breakerButtonMesh);

  // 2 Removable Shipping Deactivate Blocks ("Remove to activate", Fig. 2A) under the battery pack (mounted only when installed/exploded)
  const blockGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    addBox(blockGeos, 0.036, 0.022, 0.048, side * 0.068, packBaseY - 0.008, packCenterZ);
  }
  const mBlocks = safeMerge(blockGeos)!;
  disposables.push(mBlocks);
  const deactivateBlocksMesh = new THREE.Mesh(mBlocks, mats.safetyOrange);

  // Off-Board Automatic 24V Battery Charger Brick + Red Power LED + Green Charge LED + XLR Cord (Figs. 17–18, mounted only when plugged in)
  const offboardChargerGroup = new THREE.Group();
  offboardChargerGroup.name = 'OffBoardXlrCharger';
  const chgBodyGeos: THREE.BufferGeometry[] = [];
  const chgX = 0.215;
  const chgY = 0.024;
  const chgZ = packCenterZ - 0.11;

  // Charger ventilated brick sitting cleanly on floor (minY >= 0.002m so it never dips below y=0!)
  addBox(chgBodyGeos, 0.086, 0.044, 0.148, chgX, chgY + 0.002, chgZ);
  for (let fin = -2; fin <= 2; fin++) {
    addBox(chgBodyGeos, 0.072, 0.003, 0.008, chgX, chgY + 0.026, chgZ + fin * 0.022);
  }
  // Cord from charger brick up to battery pack 3-pin XLR port
  addTube(
    chgBodyGeos,
    [
      [chgX - 0.042, chgY + 0.012, chgZ + 0.05],
      [0.085, 0.085, packCenterZ - boxD * 0.5 - 0.055],
      [0, packBaseY + 0.032, packCenterZ - boxD * 0.5 - 0.026],
    ],
    0.0045,
    16,
    8,
  );
  // 3-pin XLR barrel plug
  addCylinder(
    chgBodyGeos,
    0.011,
    0.011,
    0.036,
    12,
    0,
    packBaseY + 0.032,
    packCenterZ - boxD * 0.5 - 0.02,
    Math.PI / 2,
    0,
    0,
  );

  const mChgBody = safeMerge(chgBodyGeos);
  if (mChgBody) {
    disposables.push(mChgBody);
    offboardChargerGroup.add(new THREE.Mesh(mChgBody, mats.absBlack));
  }

  const redLedGeo = sanitizeUnitNormals(new THREE.SphereGeometry(0.004, 8, 8));
  redLedGeo.translate(chgX - 0.018, chgY + 0.026, chgZ + 0.056);
  const grnLedGeo = sanitizeUnitNormals(new THREE.SphereGeometry(0.004, 8, 8));
  grnLedGeo.translate(chgX + 0.018, chgY + 0.026, chgZ + 0.056);
  disposables.push(redLedGeo, grnLedGeo);
  offboardChargerGroup.add(new THREE.Mesh(redLedGeo, mats.chargerLedRed));
  offboardChargerGroup.add(new THREE.Mesh(grnLedGeo, mats.chargerLedGreen));

  return {
    group,
    deactivateBlocksMesh,
    offboardChargerGroup,
    breakerButtonMesh,
  };
}

/**
 * Tier 4 Builder: PG Drives nVR2 50A Remote Joystick Controller Pod, Sliding Bracket,
 * Knurled Adjustment Knob, Front 3-Pin XLR Charge Port, Gaiter Boot, Gimbal Stick & Yellow T-Connector Harness.
 */
function buildNvr2JoystickTier(
  mats: GoldenSharedMaterials,
  disposables: THREE.BufferGeometry[],
): {
  group: THREE.Group;
  podMountGroup: THREE.Group;
  stickPivot: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'Nvr2ControllerAndHarness';

  const podMountGroup = new THREE.Group();
  group.add(podMountGroup);

  const absGeos: THREE.BufferGeometry[] = [];
  const steelGeos: THREE.BufferGeometry[] = [];
  const chromeGeos: THREE.BufferGeometry[] = [];
  const yellowTGeos: THREE.BufferGeometry[] = [];

  // Under-armrest / side-rail square receiver clamp + 2 × 5mm Allen bolts + knurled length thumb screw (Figs. 12–13)
  for (const g of chromeGeos) g.dispose();
  addBox(steelGeos, 0.032, 0.034, 0.072, 0, -0.022, -0.145);
  addCylinder(absGeos, 0.013, 0.009, 0.018, 12, 0, -0.048, -0.145); // Thumb adjustment knob
  addCylinder(steelGeos, 0.004, 0.004, 0.026, 8, 0, -0.036, -0.145);
  // Square sliding extension tube + cable clip
  addBox(steelGeos, 0.018, 0.018, 0.21, 0, -0.022, -0.055);

  // Sculpted ergonomic nVR2 50A pod shell (tilted upward slightly for natural thumb/palm rest)
  addBox(absGeos, 0.088, 0.052, 0.175, 0, 0.012, 0.025, -0.16, 0, 0);
  addCylinder(absGeos, 0.042, 0.044, 0.052, 18, 0, 0.022, 0.085, -0.16, 0, 0);
  addCylinder(absGeos, 0.042, 0.036, 0.048, 18, 0, 0.002, -0.045, -0.16, 0, 0);

  // Front 3-Pin XLR Charging Socket beneath nose of nVR2 pod (Fig. 17)
  addCylinder(steelGeos, 0.012, 0.012, 0.018, 14, 0, 0.004, 0.126, Math.PI / 2 - 0.16, 0, 0);

  // Coiled control harness + signature Yellow T-Connector (Fig. 2B)
  addTube(
    absGeos,
    [
      [0, -0.012, -0.03],
      [-0.012, -0.022, -0.13],
      [-0.025, -0.095, -0.21],
      [-0.045, -0.21, -0.24],
    ],
    0.0048,
    18,
    8,
  );
  // Yellow T-Connector coupling body along harness (Fig. 2B)
  addCylinder(yellowTGeos, 0.01, 0.01, 0.028, 12, -0.034, -0.152, -0.225, 0.35, 0, 0.22);
  addBox(yellowTGeos, 0.024, 0.012, 0.012, -0.034, -0.152, -0.225);

  const mAbs = safeMerge(absGeos);
  if (mAbs) {
    disposables.push(mAbs);
    const mesh = new THREE.Mesh(mAbs, mats.absBlack);
    mesh.userData = { gp162Action: 'toggle_power' };
    podMountGroup.add(mesh);
  }
  const mSteel = safeMerge(steelGeos);
  if (mSteel) {
    disposables.push(mSteel);
    podMountGroup.add(new THREE.Mesh(mSteel, mats.darkSteel));
  }
  const mYellow = safeMerge(yellowTGeos);
  if (mYellow) {
    disposables.push(mYellow);
    podMountGroup.add(new THREE.Mesh(mYellow, mats.yellowLever));
  }

  // Live 10-LED + 5-LED nVR2 Display Faceplate Plane
  const screenGeo = sanitizeUnitNormals(new THREE.PlaneGeometry(0.068, 0.088));
  screenGeo.rotateX(-Math.PI / 2 - 0.16);
  screenGeo.translate(0, 0.049, 0.062);
  disposables.push(screenGeo);
  const screenMesh = new THREE.Mesh(screenGeo, mats.nvr2ScreenMat);
  screenMesh.userData = { gp162Action: 'sound_horn' };
  podMountGroup.add(screenMesh);

  // 3-Bellows Rubber Gaiter Boot + Tilting Proportional Gimbal Stick
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, 0.032, -0.016);
  const stickGeos: THREE.BufferGeometry[] = [];
  addCylinder(stickGeos, 0.022, 0.025, 0.008, 16, 0, 0.004, 0);
  addCylinder(stickGeos, 0.017, 0.021, 0.008, 16, 0, 0.013, 0);
  addCylinder(stickGeos, 0.013, 0.016, 0.008, 16, 0, 0.022, 0);
  addCylinder(stickGeos, 0.006, 0.006, 0.034, 12, 0, 0.04, 0);
  addCylinder(stickGeos, 0.013, 0.01, 0.024, 16, 0, 0.056, 0);
  const mStick = safeMerge(stickGeos)!;
  disposables.push(mStick);
  const stickMesh = new THREE.Mesh(mStick, mats.absBlack);
  stickMesh.userData = { gp162Action: 'toggle_cruise' };
  stickPivot.add(stickMesh);
  podMountGroup.add(stickPivot);

  return {
    group,
    podMountGroup,
    stickPivot,
  };
}

/**
 * Tier 5A Builder: GP162 Robotic Rover Extrusion Payload Deck (mounts onto the center 1" incremental seat post,
 * adds CNC 6061 aluminum mounting plate with CW T-slot cutouts, 24V->12V/5V CAN bridge, RGB-D camera bar,
 * spinning 360° Solid-State LiDAR dome, and E-Stop mushroom switch).
 */
function buildRoboticRoverPayloadGroup(
  mats: GoldenSharedMaterials,
  disposables: THREE.BufferGeometry[],
): {
  group: THREE.Group;
  lidarRotorMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = 'RoboticRoverPayloadDeck';

  const anodizedGeos: THREE.BufferGeometry[] = [];
  const chromeGeos: THREE.BufferGeometry[] = [];
  const absGeos: THREE.BufferGeometry[] = [];
  const redEstopGeos: THREE.BufferGeometry[] = [];

  // Center seat-post drop pin + heavy flange collar mating with Golden seat post receiver
  for (const g of chromeGeos) g.dispose();
  addCylinder(anodizedGeos, 0.016, 0.016, 0.075, 14, 0, -0.034, 0);
  addCylinder(anodizedGeos, 0.046, 0.054, 0.024, 16, 0, 0.008, 0);

  // CNC 6061 Aluminum Top Payload Plate (380mm W × 440mm L) with true CW weight-relief & M6 T-slot apertures
  const deckShape = new THREE.Shape();
  const hw = 0.19;
  const hd = 0.22;
  const ch = 0.036;
  deckShape.moveTo(-hw + ch, hd);
  deckShape.lineTo(hw - ch, hd);
  deckShape.lineTo(hw, hd - ch);
  deckShape.lineTo(hw, -hd + ch);
  deckShape.lineTo(hw - ch, -hd);
  deckShape.lineTo(-hw + ch, -hd);
  deckShape.lineTo(-hw, -hd + ch);
  deckShape.lineTo(-hw, hd - ch);
  deckShape.closePath();

  for (const sx of [-0.115, 0.115]) {
    addCwRectHole(deckShape, sx, -0.08, 0.022, 0.11);
    addCwRectHole(deckShape, sx, 0.08, 0.022, 0.11);
  }

  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  deckGeo.rotateX(-Math.PI / 2);
  deckGeo.translate(0, 0.02, 0.02);
  anodizedGeos.push(sanitizeUnitNormals(deckGeo));

  // Perimeter 2020 Aluminum T-Slot Side Rails
  for (const side of [-1, 1] as const) {
    addBox(anodizedGeos, 0.02, 0.02, 0.36, side * 0.172, 0.044, 0.02);
    addCylinder(anodizedGeos, 0.006, 0.006, 0.014, 10, side * 0.172, 0.033, -0.13);
    addCylinder(anodizedGeos, 0.006, 0.006, 0.014, 10, side * 0.172, 0.033, 0.17);
  }

  // 24V -> 12V/5V CAN-to-nVR2 Robotics Telemetry Bridge Box + Heatsink Fins
  addBox(absGeos, 0.145, 0.046, 0.125, 0, 0.055, -0.075);
  for (let f = -3; f <= 3; f++) {
    addBox(anodizedGeos, 0.128, 0.006, 0.005, 0, 0.081, -0.075 + f * 0.014);
  }

  // Front Stereo RGB-D Vision Bar + LiDAR Riser Pedestal
  addBox(anodizedGeos, 0.155, 0.032, 0.034, 0, 0.056, 0.205);
  addCylinder(absGeos, 0.01, 0.01, 0.008, 14, -0.048, 0.056, 0.223, Math.PI / 2, 0, 0);
  addCylinder(absGeos, 0.01, 0.01, 0.008, 14, 0.048, 0.056, 0.223, Math.PI / 2, 0, 0);
  addCylinder(anodizedGeos, 0.038, 0.044, 0.045, 18, 0, 0.054, 0.115);
  addCylinder(anodizedGeos, 0.042, 0.042, 0.012, 18, 0, 0.118, 0.115); // LiDAR top cap

  // Rear Red Emergency-Stop Mushroom Switch (yellow collar + red mushroom cap)
  addCylinder(absGeos, 0.022, 0.024, 0.016, 14, -0.115, 0.04, -0.155);
  addCylinder(redEstopGeos, 0.02, 0.015, 0.018, 16, -0.115, 0.057, -0.155);

  const mAnod = safeMerge(anodizedGeos);
  if (mAnod) {
    disposables.push(mAnod);
    group.add(new THREE.Mesh(mAnod, mats.roverAnodized));
  }
  const mAbs = safeMerge(absGeos);
  if (mAbs) {
    disposables.push(mAbs);
    group.add(new THREE.Mesh(mAbs, mats.absBlack));
  }
  const mRed = safeMerge(redEstopGeos);
  if (mRed) {
    disposables.push(mRed);
    const estop = new THREE.Mesh(mRed, mats.chargerLedRed);
    estop.userData = { gp162Action: 'toggle_power' };
    group.add(estop);
  }

  // Spinning 360° Optical LiDAR Window Turret
  const lidarGeos: THREE.BufferGeometry[] = [];
  addCylinder(lidarGeos, 0.04, 0.04, 0.036, 20, 0, 0, 0);
  addBox(lidarGeos, 0.024, 0.022, 0.076, 0, 0, 0);
  const mLidar = safeMerge(lidarGeos)!;
  disposables.push(mLidar);
  const lidarRotorMesh = new THREE.Mesh(mLidar, mats.lidarGlass);
  lidarRotorMesh.position.set(0, 0.095, 0.115);
  group.add(lidarRotorMesh);

  return { group, lidarRotorMesh };
}

/**
 * Tier 5B Builder: 17" × 16" Black Vinyl Stadium Seat, 16" Folding Backrest with Gold Crest,
 * Seat Rotation Lock Lever (Fig. 3), 4mm Allen Width-Adjustable Receiver Bar (Figs. 4 & 8),
 * Left & Right Flip-Up Angle-Adjustable Armrests (Fig. 9), and Left-Rear Safety Flag (Fig. 4).
 */
function buildStadiumSeatTierGroup(
  mats: GoldenSharedMaterials,
  disposables: THREE.BufferGeometry[],
): {
  group: THREE.Group;
  leftArmrestHinge: THREE.Group;
  rightArmrestHinge: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'StadiumSeatAndRigging';

  const vinylGeos: THREE.BufferGeometry[] = [];
  const steelGeos: THREE.BufferGeometry[] = [];
  const chromeGeos: THREE.BufferGeometry[] = [];
  const goldGeos: THREE.BufferGeometry[] = [];
  const flagOrangeGeos: THREE.BufferGeometry[] = [];

  // Exact manual seat dimensions: 17" W (0.432m) × 16" D (0.406m), 16" Backrest (0.406m)
  const seatW = 0.432;
  const seatD = 0.406;
  const backH = 0.406;

  // Underside Swivel Turntable Plate, Center Drop Pin & Seat Rotation Lever (Fig. 3)
  for (const g of chromeGeos) g.dispose();
  addCylinder(steelGeos, 0.016, 0.016, 0.075, 14, 0, -0.035, 0);
  addBox(steelGeos, 0.18, 0.026, 0.19, 0, 0.015, 0);
  // Seat rotation paddle lever extending out right-rear (Fig. 3)
  addCylinder(steelGeos, 0.005, 0.005, 0.165, 8, 0.11, 0.012, -0.065, 0, -0.35, Math.PI / 2);
  addBox(steelGeos, 0.034, 0.014, 0.024, 0.188, 0.012, -0.092, 0, -0.35, 0);

  // Rear Armrest Width-Adjustment Square Receiver Tube + 2 × 4mm Allen thumb/set screws (Figs. 4 & 8) + Fixed L-Bars
  addBox(steelGeos, 0.34, 0.028, 0.028, 0, 0.028, -0.145);
  for (const side of [-1, 1] as const) {
    addCylinder(steelGeos, 0.006, 0.006, 0.018, 6, side * 0.125, 0.008, -0.145);
    const armX = side * 0.258;
    addTube(
      steelGeos,
      [
        [side * 0.14, 0.028, -0.145],
        [armX, 0.028, -0.145],
        [armX, 0.075, -0.145],
        [armX, 0.245, -0.145],
      ],
      0.0125,
      18,
      10,
    );
  }

  // Sculpted 17" × 16" Black Vinyl Stadium Seat Cushion with Plush Rounded Upholstery Bevels
  const seatPanCushion = createChamferedBoxGeometry(seatW, 0.082, seatD, 0.02, 2);
  seatPanCushion.translate(0, 0.068, 0.02);
  vinylGeos.push(sanitizeUnitNormals(seatPanCushion));
  const leftBolster = createChamferedBoxGeometry(0.078, 0.024, seatD * 0.86, 0.008, 2);
  leftBolster.rotateZ(-0.14);
  leftBolster.translate(-seatW * 0.39, 0.106, 0.02);
  vinylGeos.push(sanitizeUnitNormals(leftBolster));
  const rightBolster = createChamferedBoxGeometry(0.078, 0.024, seatD * 0.86, 0.008, 2);
  rightBolster.rotateZ(0.14);
  rightBolster.translate(seatW * 0.39, 0.106, 0.02);
  vinylGeos.push(sanitizeUnitNormals(rightBolster));

  // Folding Backrest Side Hinge Plates
  for (const side of [-1, 1] as const) {
    addBox(steelGeos, 0.012, 0.125, 0.048, side * (seatW * 0.48), 0.122, -0.155, -0.14, 0, 0);
  }

  // 16" Tall Black Vinyl Folding Stadium Backrest + Plush Contour + Sewn Left-Rear Flag Pocket (Fig. 4)
  const backTilt = -0.14;
  const backrestMain = createChamferedBoxGeometry(seatW * 0.96, backH, 0.078, 0.022, 2);
  backrestMain.rotateX(backTilt);
  backrestMain.translate(0, 0.295, -0.175);
  vinylGeos.push(sanitizeUnitNormals(backrestMain));
  const backrestInsert = createChamferedBoxGeometry(seatW * 0.72, backH * 0.56, 0.016, 0.006, 2);
  backrestInsert.rotateX(backTilt);
  backrestInsert.translate(0, 0.285, -0.133);
  vinylGeos.push(sanitizeUnitNormals(backrestInsert));
  // Sewn left-rear vertical flag pocket sleeve (Fig. 4: "Insert Flag Here")
  addBox(vinylGeos, 0.032, 0.145, 0.018, -0.135, 0.265, -0.218, backTilt, 0, 0);

  // Gold Golden Crest Emblem embossed near top center of backrest (Cover & Page 34)
  addCylinder(goldGeos, 0.024, 0.024, 0.006, 18, 0, 0.445, -0.154, Math.PI / 2 + backTilt, 0, 0);

  // 2-Piece Fiberglass Safety Whip Pole + High-Vis Orange Safety Pennant in Left-Rear Pocket (Fig. 4)
  addCylinder(steelGeos, 0.0038, 0.0045, 0.34, 8, -0.135, 0.44, -0.225);
  addCylinder(steelGeos, 0.0055, 0.0055, 0.022, 8, -0.135, 0.49, -0.225); // 2-piece slide coupler
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(-0.115, 0.036);
  flagShape.lineTo(0, 0.074);
  flagShape.closePath();
  const flagGeo = new THREE.ExtrudeGeometry(flagShape, { depth: 0.003, bevelEnabled: false });
  flagGeo.translate(-0.137, 0.532, -0.2265);
  flagOrangeGeos.push(sanitizeUnitNormals(flagGeo));

  const mVinyl = safeMerge(vinylGeos);
  if (mVinyl) {
    disposables.push(mVinyl);
    group.add(new THREE.Mesh(mVinyl, mats.vinylSeat));
  }
  const mSteel = safeMerge(steelGeos);
  if (mSteel) {
    disposables.push(mSteel);
    group.add(new THREE.Mesh(mSteel, mats.darkSteel));
  }
  const mGold = safeMerge(goldGeos);
  if (mGold) {
    disposables.push(mGold);
    group.add(new THREE.Mesh(mGold, mats.goldCrest));
  }
  const mFlag = safeMerge(flagOrangeGeos);
  if (mFlag) {
    disposables.push(mFlag);
    group.add(new THREE.Mesh(mFlag, mats.safetyOrange));
  }

  // Left & Right Flip-Up Angle-Adjustable Armrests (5mm Allen + 14mm Jam Nut, Fig. 9)
  const makeArmrest = (side: -1 | 1): THREE.Group => {
    const armX = side * 0.258;
    const hinge = new THREE.Group();
    hinge.position.set(armX, 0.252, -0.145);

    const armSteelGeos: THREE.BufferGeometry[] = [];
    const armPadGeos: THREE.BufferGeometry[] = [];

    // Upper armrest beam + 14mm jam nut & 5mm Allen angle stop bolt (Fig. 9)
    addBox(armSteelGeos, 0.026, 0.026, 0.295, 0, 0.008, 0.135);
    addCylinder(armSteelGeos, 0.007, 0.007, 0.008, 6, 0, -0.012, 0.012); // 14mm jam nut
    addCylinder(armSteelGeos, 0.0045, 0.0045, 0.018, 8, 0, -0.018, 0.012); // 5mm Allen angle bolt
    // Padded sculpted PU armrest pad facing forward (Fig. 5)
    addBox(armPadGeos, 0.056, 0.028, 0.315, 0, 0.032, 0.145);

    const mas = safeMerge(armSteelGeos);
    const map = safeMerge(armPadGeos);
    if (mas) {
      disposables.push(mas);
      hinge.add(new THREE.Mesh(mas, mats.darkSteel));
    }
    if (map) {
      disposables.push(map);
      const padMesh = new THREE.Mesh(map, mats.vinylSeat);
      padMesh.userData = { gp162Action: 'toggle_armrests_flip' };
      hinge.add(padMesh);
    }
    group.add(hinge);
    return hinge;
  };

  const leftArmrestHinge = makeArmrest(-1);
  const rightArmrestHinge = makeArmrest(1);

  return {
    group,
    leftArmrestHinge,
    rightArmrestHinge,
  };
}

/**
 * Hero Asset Generator: `robo_golden_gp162_chassis_v1`
 * Golden Technologies LiteRider Envy (GP162) / Envy Lite (GP161) Power Chair & 24V Robotic Rover Chassis.
 */
export function buildGoldenGp162ChassisAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'GoldenGp162ChassisRoot';
  const disposables: THREE.BufferGeometry[] = [];

  const gp = recipe.geometryParams ?? {};
  let simState = createInitialGoldenGp162State({
    variantIndex: gp.variantMode ?? 0,
    speedSetting: gp.speedSetting ?? 3,
    seatHeightSlot: gp.seatHeightSlot ?? 0,
    joystickSide: gp.joystickSide ?? 0,
  });
  if (Math.round(gp.showChargerBrick ?? 0) === 1) {
    simState = { ...simState, chargerConnected: true, chargerRestartRequired: true, demoCruiseActive: false, joystickForward01: 0 };
  }

  const initialVariantId = simState.variantId;
  const baseSpecs = GOLDEN_MODEL_SPECS[simState.variantId];
  const mats = createGoldenMaterials(recipe, baseSpecs.frameColorHex, isSoftwareGl, simState);

  const wheelbaseLenM = baseSpecs.lengthM;
  const rearWheelR = baseSpecs.tires.rearDriveRadiusM;
  const casterR = baseSpecs.tires.frontCasterRadiusM;
  const antiTipR = baseSpecs.tires.antiTipRadiusM;
  const axleRearZ = -wheelbaseLenM * 0.28;

  // 1. Rear 24V Transaxle Drive Train Half
  const tier1 = buildRearTransaxleTier(mats, rearWheelR, antiTipR, axleRearZ, disposables);
  // 2. Tubular Steel Front Frame, Slotted Basket, 6" Casters & Footplate
  const tier2 = buildFrontFrameBasketTier(mats, wheelbaseLenM, casterR, axleRearZ, disposables);
  // 3. 24V Quick-Drop Battery Pack, Deactivate Blocks & Off-Board XLR Charger
  const tier3 = buildBatteryPackTier(mats, baseSpecs.batteryAmpHours === 22, axleRearZ, disposables);
  // 4. PG Drives nVR2 50A Remote Joystick Controller & Harness
  const tier4 = buildNvr2JoystickTier(mats, disposables);
  // 5. Swappable Top Tier (Robotic Rover Extrusion Deck OR Stadium Seat & Safety Flag — mount active module only)
  const topTierGroup = new THREE.Group();
  topTierGroup.name = 'TopPayloadDeckOrStadiumSeat';
  const roverDeck = buildRoboticRoverPayloadGroup(mats, disposables);
  const stadiumSeat = buildStadiumSeatTierGroup(mats, disposables);

  root.add(tier1.group, tier2.group, tier3.group, tier4.group, topTierGroup);

  let lastCanvasPaintSec = -1;

  const setMounted = (parent: THREE.Object3D, child: THREE.Object3D, mounted: boolean) => {
    if (mounted) {
      if (child.parent !== parent) parent.add(child);
    } else if (child.parent === parent) {
      parent.remove(child);
    }
  };

  const syncPoseFromSim = (elapsedSec: number, explodeM: number) => {
    const activeSpecs = GOLDEN_MODEL_SPECS[simState.variantId];
    const seatIncrementM = simState.seatHeightSlot * 0.0254; // Exact 1.0 in. increment (21.5" -> 22.5")
    const topMountY = tier2.seatPostBaseY + 0.138 + seatIncrementM;

    // Mount Robotic Rover Payload Deck OR 17"x16" Black Vinyl Stadium Seat cleanly without leaking inactive meshes
    setMounted(topTierGroup, roverDeck.group, activeSpecs.hasRoboticPayloadDeck);
    setMounted(topTierGroup, stadiumSeat.group, activeSpecs.hasStadiumSeat);

    // Update frame paint tint smoothly if user switched GP161 Silver vs GP162 Envy Red via HUD
    if (simState.variantId !== initialVariantId || !recipe.materialParams?.accentColor) {
      mats.framePaint.color.set(activeSpecs.frameColorHex);
    }

    // Center seat post 1" adjustment
    tier2.seatPostInnerMesh.position.y = tier2.seatPostBaseY + seatIncrementM;

    // 5-Part Tool-Less Disassembly Explode Kinematics (matching Manual Fig. 6!)
    tier1.group.position.set(0, 0, -explodeM * 0.65);
    tier2.group.position.set(0, 0, explodeM * 0.25);
    tier3.group.position.set(0, explodeM * 0.72, -explodeM * 0.18);
    topTierGroup.position.set(0, topMountY + explodeM * 1.15, tier2.seatPostZ + explodeM * 0.25);

    // Position nVR2 50A Joystick Pod on Left or Right Armrest (Seated) or Side Extrusion Rail (Rover)
    const joySide = simState.joystickLeftHanded ? 1 : -1;
    const armMountX = joySide * (activeSpecs.hasStadiumSeat ? 0.258 : 0.188);
    const armMountY = activeSpecs.hasStadiumSeat
      ? topMountY + 0.268 + explodeM * 1.15
      : topMountY + 0.048 + explodeM * 1.15;
    const armMountZ = tier2.seatPostZ + (activeSpecs.hasStadiumSeat ? 0.175 : 0.155) + explodeM * 0.25;
    tier4.podMountGroup.position.set(armMountX + joySide * explodeM * 0.55, armMountY, armMountZ);

    // Live Differential-Drive Wheel Rotation & Front Swivel Caster Yaw
    tier1.leftWheelGroup.rotation.x = simState.leftWheelAngleRad;
    tier1.rightWheelGroup.rotation.x = simState.rightWheelAngleRad;
    tier2.leftCasterSwivel.rotation.y = simState.frontCasterYawRad;
    tier2.rightCasterSwivel.rotation.y = simState.frontCasterYawRad;

    // Yellow Freewheel Levers (Fig. 15: UP = Drive, DOWN = Freewheel)
    const leverPitch = simState.freewheelDisengaged ? 0.92 : 0;
    tier1.leftBrakeLeverPivot.rotation.x = leverPitch;
    tier1.rightBrakeLeverPivot.rotation.x = leverPitch;

    // Flip-Up Armrests (78°) & Fold-Up Footplate (82°)
    const armRotX = simState.armrestsFlippedUp ? -1.36 : 0;
    stadiumSeat.leftArmrestHinge.rotation.x = armRotX;
    stadiumSeat.rightArmrestHinge.rotation.x = armRotX;
    tier2.footplateHinge.rotation.x = simState.footplateFoldedUp ? -1.43 : 0;

    // Joystick Gimbal Tilt
    tier4.stickPivot.rotation.x = simState.joystickForward01 * 0.34;
    tier4.stickPivot.rotation.z = -simState.joystickTurn01 * 0.34;

    // Battery Deactivate Blocks, Circuit Breaker Pop-Out & Off-Board XLR Charger Mounting
    setMounted(tier3.group, tier3.deactivateBlocksMesh, simState.deactivateBlocksInstalled || explodeM > 0.08);
    setMounted(tier3.group, tier3.offboardChargerGroup, simState.chargerConnected);
    tier3.breakerButtonMesh.position.x =
      (baseSpecs.batteryAmpHours === 22 ? 0.242 : 0.228) * 0.5 + (simState.circuitBreakerTripped ? 0.014 : 0.006);

    // Rover 360° LiDAR Turret Spin
    if (activeSpecs.hasRoboticPayloadDeck && simState.powerOn && !simState.deactivateBlocksInstalled) {
      roverDeck.lidarRotorMesh.rotation.y = (elapsedSec * 7.5) % (Math.PI * 2);
    }

    // Repaint nVR2 10-LED + 5-LED Canvas at ~12 Hz so LED animations (step-up, ripple, fault blink) run zero-GC smoothly
    if (mats.nvr2CanvasHandle && (lastCanvasPaintSec < 0 || Math.abs(elapsedSec - lastCanvasPaintSec) >= 0.08)) {
      lastCanvasPaintSec = elapsedSec;
      paintNvr2FaceplateCanvas(
        mats.nvr2CanvasHandle.ctx,
        mats.nvr2CanvasHandle.canvas.width,
        mats.nvr2CanvasHandle.canvas.height,
        simState,
        elapsedSec,
      );
      mats.nvr2CanvasHandle.tex.needsUpdate = true;
    }
  };

  // Initial pose at t=0, explode=0 so bounding box & grounding are 100% deterministic
  syncPoseFromSim(0, 0);

  const partSockets: PartSocket[] = [
    {
      id: 'gp162_center_seat_post_socket',
      socketId: 'gp162_center_seat_post',
      role: 'receptacle',
      label: 'Center 2-Position Seat / Payload Post (21.5"–22.5")',
      protocol: 'Golden GP161/GP162 Center Post Pin & 17mm/8mm Cross-Bolt',
      position: [0, tier2.seatPostBaseY + 0.138, tier2.seatPostZ],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'gp162_stadium_seat_rigging',
      interfaceSpec: { boreDiameterM: 0.032, shaftDiameterM: 0.032, clearanceM: 0.002 },
    },
    {
      id: 'gp162_battery_drop_cradle',
      socketId: 'gp162_battery_cradle',
      role: 'receptacle',
      label: '24V AGM/Gel Quick-Drop Battery Bay',
      protocol: 'Golden 24V Drop-In Battery Cradle (18Ah / 22Ah)',
      position: [0, 0.156, axleRearZ + 0.032],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'gp162_battery_charger_pack',
      interfaceSpec: { widthM: 0.242, clearanceM: 0.003 },
    },
    {
      id: 'gp162_transaxle_latch_socket',
      socketId: 'gp162_frame_transaxle_latch',
      role: 'receptacle',
      label: 'Tool-Less Frame-to-Transaxle Interlock Latch',
      protocol: 'Golden GP161/GP162 Split-Frame Quick Hook (Fig. 6)',
      position: [0, rearWheelR + 0.048, axleRearZ + 0.028],
      axis: [0, 0, -1],
      rotationEuler: [0, Math.PI, 0],
      connectsToId: 'gp162_rear_drivetrain',
      interfaceSpec: { widthM: 0.11, clearanceM: 0.003 },
    },
    {
      id: 'gp162_nvr2_arm_bracket_socket',
      socketId: 'gp162_nvr2_arm_rail',
      role: 'receptacle',
      label: 'Reversible Left/Right nVR2 50A Joystick Tube Receiver',
      protocol: 'Golden Square Joystick Tube + Yellow T-Connector Bus',
      position: [-0.258, tier2.seatPostBaseY + 0.406, tier2.seatPostZ + 0.175],
      axis: [0, 0, 1],
      rotationEuler: [0, 0, 0],
      connectsToId: 'gp162_nvr2_joystick_pod',
      interfaceSpec: { widthM: 0.018, clearanceM: 0.002 },
    },
    {
      id: 'gp162_rover_top_pcb_socket',
      socketId: 'pcb_enclosure_standoff',
      role: 'receptacle',
      label: 'Rover Extrusion Deck M3/M6 Compute & PCB Mount',
      protocol: '3D-Printed Custom Enclosure & M3 Brass Heat-Set Standoffs',
      position: [0, tier2.seatPostBaseY + 0.172, tier2.seatPostZ + 0.02],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'pcb_board_maker_v1',
      interfaceSpec: { clearanceM: 0.003 },
    },
  ];

  const topSeatCushionY = tier2.seatPostBaseY + 0.246;
  const frontFpZ = axleRearZ + wheelbaseLenM * 0.64 + 0.145;
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'gp162_vrm_sit_bone',
      role: 'sit_bone',
      occupant: 'rider',
      label: 'Stadium Seat / Rover Center Post Rider Hip',
      position: [0, topSeatCushionY, tier2.seatPostZ + 0.02],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'gp162_vrm_hand_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      label: 'Right Armrest / nVR2 50A Gimbal Grip',
      position: [-0.258, topSeatCushionY + 0.21, tier2.seatPostZ + 0.16],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'gp162_vrm_hand_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      label: 'Left Flip-Up Armrest Grip',
      position: [0.258, topSeatCushionY + 0.19, tier2.seatPostZ + 0.12],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'gp162_vrm_foot_r',
      role: 'foot_rest_r',
      occupant: 'rider',
      label: 'Right Height/Angle-Adjustable Footplate Pad',
      position: [-0.068, 0.098, frontFpZ],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'gp162_vrm_foot_l',
      role: 'foot_rest_l',
      occupant: 'rider',
      label: 'Left Height/Angle-Adjustable Footplate Pad',
      position: [0.068, 0.098, frontFpZ],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'gp162_vrm_look',
      role: 'look_target',
      occupant: 'rider',
      label: 'Forward 6° Max-Incline Sightline',
      position: [0, topSeatCushionY + 0.58, tier2.seatPostZ + 1.2],
      rotationEuler: [0, 0, 0],
    },
  ];

  let latestElapsedSec = 0;

  const buildSnapshot = (): GoldenGp162OverlaySnapshot => {
    const sp = GOLDEN_MODEL_SPECS[simState.variantId];
    const leds = evaluateNvr2DisplayAndSafety(simState, latestElapsedSec);
    const kin = solveGoldenDifferentialDrive(simState);
    return {
      kind: 'golden_gp162',
      variantId: simState.variantId,
      modelCode: sp.modelCode,
      displayName: sp.displayName,
      shortLabel: sp.shortLabel,
      powerOn: simState.powerOn,
      electronicLocked: simState.electronicLocked,
      speedSetting: simState.speedSetting,
      batterySocPct: Math.round(simState.batterySoc01 * 100),
      batteryConfigLabel: sp.batteryConfigLabel,
      batteryLeds: leds.batteryLeds,
      speedLeds: leds.speedLeds,
      gaugeAnimation: leds.gaugeAnimation,
      speedAnimation: leds.speedAnimation,
      drivePermitted: leds.drivePermitted,
      inhibitReason: leds.inhibitReason,
      activeFaultCode: leds.activeFaultCode,
      activeFaultTitle: leds.activeFaultSpec?.shortTitle ?? null,
      activeFaultAction: leds.activeFaultSpec?.selfHelpAction ?? null,
      freewheelDisengaged: simState.freewheelDisengaged,
      chargerConnected: simState.chargerConnected,
      deactivateBlocksInstalled: simState.deactivateBlocksInstalled,
      circuitBreakerTripped: simState.circuitBreakerTripped,
      thermalRollbackActive: simState.thermalRollbackActive,
      oonapuActive: simState.oonapuActive,
      demoCruiseActive: simState.demoCruiseActive,
      seatHeightInches: simState.seatHeightSlot === 0 ? 21.5 : 22.5,
      armrestsFlippedUp: simState.armrestsFlippedUp,
      footplateFoldedUp: simState.footplateFoldedUp,
      joystickLeftHanded: simState.joystickLeftHanded,
      hornActive: simState.hornTimerSec > 0,
      linearSpeedMph: kin.linearSpeedMph,
      motorCurrentAmps: kin.motorCurrentAmps,
      controllerTempC: Math.round(simState.controllerTempC),
      specsSummary: {
        weightCapacityLbs: sp.weightCapacityLbs,
        operatingRangeMiles: sp.operatingRangeMiles,
        turningRadiusInches: sp.turningRadiusInches,
        groundClearanceInches: sp.groundClearanceInches,
        maxInclineDeg: sp.maxSafeInclineDeg,
        maxCurbInches: sp.maxStepCurbInches,
        dimensionsInchesLabel: `${sp.lengthInches}" L × ${sp.widthInches}" W × ${sp.overallHeightInchesRange[0]}–${sp.overallHeightInchesRange[1]}" H`,
        assembledWeightLbs: sp.assembledWeightLbs,
        partWeightsLabel: `Front ${sp.partWeightsLbs.frontHalf} · Rear ${sp.partWeightsLbs.rearHalf} · Top ${sp.partWeightsLbs.seatWithArmsOrDeck} · Batt ${sp.partWeightsLbs.batteryPack} lbs`,
        tiresLabel: `${sp.tires.rearDriveDiameterInches}" Rear · ${sp.tires.frontCasterDiameterInches}" Caster · ${sp.tires.antiTipDiameterInches}" Anti-Tip (Flat-Free)`,
        emiImmunityVm: sp.emiImmunityVm,
      },
      lastEvent: simState.lastEvent,
    };
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: buildSnapshot,
    dispatchAction: (action: string, payload?: string) => {
      const res = dispatchGoldenGp162Action(simState, action, payload);
      simState = res.next;
      lastCanvasPaintSec = -1;
      syncPoseFromSim(latestElapsedSec, 0);
      return res.toast ? { toast: res.toast } : undefined;
    },
    handlePointerHit: (hit: THREE.Intersection) => {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        const act = cur.userData?.gp162Action as string | undefined;
        if (act) {
          const res = dispatchGoldenGp162Action(simState, act);
          simState = res.next;
          lastCanvasPaintSec = -1;
          syncPoseFromSim(latestElapsedSec, 0);
          return { handled: true, toast: res.toast };
        }
        cur = cur.parent;
      }
      return { handled: false };
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    update: (dt: number, elapsed: number, explodeM: number) => {
      latestElapsedSec = elapsed;
      simState = stepGoldenGp162Sim(simState, dt, elapsed);
      syncPoseFromSim(elapsed, explodeM);
    },
    dispose: () => {
      for (const g of disposables) g.dispose();
      mats.disposeAll();
    },
  };
}

/**
 * Sub-Part 1 Generator: `gp162_rear_drivetrain`
 * Rear 24V Transaxle, Electromagnetic Parking Brakes, Freewheel Levers, Anti-Tip & 8"/9" Drive Wheels.
 */
export function buildGp162RearDrivetrainPart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'Gp162RearDrivetrainPartRoot';
  const disposables: THREE.BufferGeometry[] = [];
  const isGp161 = Math.round(recipe.geometryParams?.wheelSizeMode ?? 0) === 1;
  const spec = isGp161 ? GOLDEN_MODEL_SPECS.gp161_envy_lite : GOLDEN_MODEL_SPECS.gp162_envy;
  const mats = createGoldenMaterials(recipe, spec.frameColorHex, isSoftwareGl, createInitialGoldenGp162State());

  const tier = buildRearTransaxleTier(
    mats,
    spec.tires.rearDriveRadiusM,
    spec.tires.antiTipRadiusM,
    0,
    disposables,
  );
  const freewheelDown = Math.round(recipe.geometryParams?.freewheelLeversDown ?? 0) === 1;
  tier.leftBrakeLeverPivot.rotation.x = freewheelDown ? 0.92 : 0;
  tier.rightBrakeLeverPivot.rotation.x = freewheelDown ? 0.92 : 0;
  root.add(tier.group);

  const partSockets: PartSocket[] = [
    {
      id: 'gp162_rear_half_latch_plug',
      socketId: 'gp162_frame_transaxle_latch',
      role: 'plug',
      label: 'Transaxle-to-Frame Quick Interlock Cradle',
      protocol: 'Golden GP161/GP162 Split-Frame Quick Hook (Fig. 6)',
      position: [0, spec.tires.rearDriveRadiusM + 0.048, 0.028],
      axis: [0, 0, 1],
      rotationEuler: [0, 0, 0],
      connectsToId: 'robo_golden_gp162_chassis_v1',
      interfaceSpec: { widthM: 0.11, clearanceM: 0.003 },
    },
  ];

  return {
    root,
    partSockets,
    needsContinuousLoop: true,
    update: (_dt: number, elapsed: number) => {
      if (!freewheelDown) {
        tier.leftWheelGroup.rotation.x = elapsed * 2.2;
        tier.rightWheelGroup.rotation.x = elapsed * 2.2;
      }
    },
    dispose: () => {
      for (const g of disposables) g.dispose();
      mats.disposeAll();
    },
  };
}

/**
 * Sub-Part 2 Generator: `gp162_front_frame_basket`
 * Tubular Steel Front Frame, Slotted Under-Seat Basket, 2-Position Center Post, 6" Casters & Flip-Up Footplate.
 */
export function buildGp162FrontFrameBasketPart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'Gp162FrontFrameBasketPartRoot';
  const disposables: THREE.BufferGeometry[] = [];
  const isGp161 = Math.round(recipe.geometryParams?.frameFinishMode ?? 0) === 1;
  const spec = isGp161 ? GOLDEN_MODEL_SPECS.gp161_envy_lite : GOLDEN_MODEL_SPECS.gp162_envy;
  const mats = createGoldenMaterials(recipe, spec.frameColorHex, isSoftwareGl, createInitialGoldenGp162State());

  const tier = buildFrontFrameBasketTier(
    mats,
    spec.lengthM,
    spec.tires.frontCasterRadiusM,
    -spec.lengthM * 0.28,
    disposables,
  );
  const folded = Math.round(recipe.geometryParams?.footplateFolded ?? 0) === 1;
  tier.footplateHinge.rotation.x = folded ? -1.43 : 0;
  const postHigh = Math.round(recipe.geometryParams?.seatHeightSlot ?? 0) >= 1;
  tier.seatPostInnerMesh.position.y = tier.seatPostBaseY + (postHigh ? 0.0254 : 0);
  root.add(tier.group);

  const partSockets: PartSocket[] = [
    {
      id: 'gp162_front_frame_post_receptacle',
      socketId: 'gp162_center_seat_post',
      role: 'receptacle',
      label: 'Center 2-Position Seat / Payload Post (17mm + 8mm Allen)',
      protocol: 'Golden GP161/GP162 Center Post Pin & 17mm/8mm Cross-Bolt',
      position: [0, tier.seatPostBaseY + 0.138 + (postHigh ? 0.0254 : 0), tier.seatPostZ],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      connectsToId: 'robo_golden_gp162_chassis_v1',
      interfaceSpec: { boreDiameterM: 0.032, shaftDiameterM: 0.032, clearanceM: 0.002 },
    },
  ];

  return {
    root,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt: number, _elapsed: number, explodeM: number) => {
      tier.seatPostInnerMesh.position.y = tier.seatPostBaseY + (postHigh ? 0.0254 : 0) + explodeM * 0.45;
    },
    dispose: () => {
      for (const g of disposables) g.dispose();
      mats.disposeAll();
    },
  };
}

/**
 * Sub-Part 3 Generator: `gp162_battery_charger_pack`
 * 24V AGM/Gel Quick-Drop Battery Pack (18Ah/22Ah), Push-to-Reset Breaker, 2 Deactivate Blocks & Off-Board XLR Charger.
 */
export function buildGp162BatteryChargerPart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'Gp162BatteryChargerPartRoot';
  const disposables: THREE.BufferGeometry[] = [];
  const is22Ah = Math.round(recipe.geometryParams?.capacityMode ?? 0) === 0;
  const mats = createGoldenMaterials(recipe, '#b91c1c', isSoftwareGl, createInitialGoldenGp162State());

  const tier = buildBatteryPackTier(mats, is22Ah, -0.032, disposables);
  // Shift battery pack down so it grounds cleanly on floor alongside its Off-Board XLR Charger
  tier.group.position.y = -0.156;
  const showCharger = Math.round(recipe.geometryParams?.includeOffboardCharger ?? 1) === 1;
  const showBlocks = Math.round(recipe.geometryParams?.showDeactivateBlocks ?? 0) === 1;
  if (showCharger) {
    tier.offboardChargerGroup.position.y = 0.156; // Keep charger resting on same y=0 floor plane
    tier.group.add(tier.offboardChargerGroup);
  }
  if (showBlocks) {
    // Stage the 2 removed shipping blocks neatly in front of the battery box on the bench!
    tier.deactivateBlocksMesh.position.set(0, 0.022, 0.145);
    tier.group.add(tier.deactivateBlocksMesh);
  }
  root.add(tier.group);

  const partSockets: PartSocket[] = [
    {
      id: 'gp162_battery_base_plug',
      socketId: 'gp162_battery_cradle',
      role: 'plug',
      label: '24V AGM/Gel Battery Drop-In Contact Base',
      protocol: 'Golden 24V Drop-In Battery Cradle (18Ah / 22Ah)',
      position: [0, 0.01, 0],
      axis: [0, -1, 0],
      rotationEuler: [Math.PI / 2, 0, 0],
      connectsToId: 'robo_golden_gp162_chassis_v1',
      interfaceSpec: { widthM: is22Ah ? 0.242 : 0.228, clearanceM: 0.003 },
    },
  ];

  return {
    root,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt: number, _elapsed: number, explodeM: number) => {
      tier.offboardChargerGroup.position.x = explodeM * 0.45;
    },
    dispose: () => {
      for (const g of disposables) g.dispose();
      mats.disposeAll();
    },
  };
}

/**
 * Sub-Part 4 Generator: `gp162_nvr2_joystick_pod`
 * PG Drives nVR2 50A Remote Joystick Controller, 10-LED/5-LED Display, Bracket & Yellow T-Connector Harness.
 */
export function buildGp162Nvr2JoystickPart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'Gp162Nvr2JoystickPartRoot';
  const disposables: THREE.BufferGeometry[] = [];
  const faultPreview = Math.round(recipe.geometryParams?.diagnosticMode ?? 0) as
    | 0
    | 1
    | 2
    | 3
    | 4
    | 5
    | 6
    | 7
    | 8
    | 9
    | 10;
  const initSim: GoldenGp162SimState = {
    ...createInitialGoldenGp162State({ speedSetting: recipe.geometryParams?.speedSetting ?? 4 }),
    injectedFaultCode: faultPreview,
  };
  const mats = createGoldenMaterials(recipe, '#b91c1c', isSoftwareGl, initSim);

  const tier = buildNvr2JoystickTier(mats, disposables);
  tier.podMountGroup.position.set(0, 0.23, 0.04);
  root.add(tier.group);

  const partSockets: PartSocket[] = [
    {
      id: 'gp162_nvr2_tube_plug',
      socketId: 'gp162_nvr2_arm_rail',
      role: 'plug',
      label: 'nVR2 Square Mounting Tube & Yellow T-Connector',
      protocol: 'Golden Square Joystick Tube + Yellow T-Connector Bus',
      position: [0, 0.208, -0.115],
      axis: [0, 0, -1],
      rotationEuler: [0, Math.PI, 0],
      connectsToId: 'robo_golden_gp162_chassis_v1',
      interfaceSpec: { widthM: 0.018, clearanceM: 0.002 },
    },
  ];

  let lastPaint = -1;
  return {
    root,
    partSockets,
    needsContinuousLoop: faultPreview > 0,
    update: (_dt: number, elapsed: number) => {
      if (mats.nvr2CanvasHandle && (lastPaint < 0 || Math.abs(elapsed - lastPaint) >= 0.1)) {
        lastPaint = elapsed;
        paintNvr2FaceplateCanvas(
          mats.nvr2CanvasHandle.ctx,
          mats.nvr2CanvasHandle.canvas.width,
          mats.nvr2CanvasHandle.canvas.height,
          initSim,
          elapsed,
        );
        mats.nvr2CanvasHandle.tex.needsUpdate = true;
      }
    },
    dispose: () => {
      for (const g of disposables) g.dispose();
      mats.disposeAll();
    },
  };
}

/**
 * Sub-Part 5 Generator: `gp162_stadium_seat_rigging`
 * 17" × 16" Black Vinyl Stadium Seat, 16" Folding Backrest, Flip-Up Width/Angle Armrests, Swivel Lever & Safety Flag.
 */
export function buildGp162StadiumSeatPart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'Gp162StadiumSeatPartRoot';
  const disposables: THREE.BufferGeometry[] = [];
  const mats = createGoldenMaterials(recipe, '#b91c1c', isSoftwareGl, createInitialGoldenGp162State());

  const seat = buildStadiumSeatTierGroup(mats, disposables);
  seat.group.position.y = 0.075;
  const armsUp = Math.round(recipe.geometryParams?.armrestsFlipped ?? 0) === 1;
  seat.leftArmrestHinge.rotation.x = armsUp ? -1.36 : 0;
  seat.rightArmrestHinge.rotation.x = armsUp ? -1.36 : 0;
  root.add(seat.group);

  const partSockets: PartSocket[] = [
    {
      id: 'gp162_seat_swivel_pin_plug',
      socketId: 'gp162_center_seat_post',
      role: 'plug',
      label: 'Stadium Seat Center Swivel Pin (Fig. 3)',
      protocol: 'Golden GP161/GP162 Center Post Pin & 17mm/8mm Cross-Bolt',
      position: [0, 0.005, 0],
      axis: [0, -1, 0],
      rotationEuler: [Math.PI / 2, 0, 0],
      connectsToId: 'robo_golden_gp162_chassis_v1',
      interfaceSpec: { shaftDiameterM: 0.032, boreDiameterM: 0.032, clearanceM: 0.002 },
    },
  ];

  return {
    root,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt: number, _elapsed: number, explodeM: number) => {
      seat.leftArmrestHinge.position.x = -0.258 - explodeM * 0.35;
      seat.rightArmrestHinge.position.x = 0.258 + explodeM * 0.35;
    },
    dispose: () => {
      for (const g of disposables) g.dispose();
      mats.disposeAll();
    },
  };
}
