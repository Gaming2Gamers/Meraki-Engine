import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  PrusaMk4sOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
} from '../../utils/chamferGeometry';
import { bevelRawPrimitiveGeometry } from '../../utils/universalCadBeveler';
import {
  createInitialPrusaMk4sState,
  dispatchPrusaMk4sAction,
  evaluatePrusaToolpathKinematics,
  getPrusaModelSpec,
  PRUSA_FILAMENT_SPECS,
  PRUSA_MK4S_SPECS,
  PRUSA_PEI_SHEETS,
  PrusaMk4sSimState,
  PrusaPrintModelId,
  stepPrusaMk4sSim,
} from './prusaMk4sMath';

const _filamentPts = [
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
];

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
      ? createChamferedBoxGeometry(w, h, d, Math.min(0.0026, minDim * 0.16), 1)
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
    minR >= 0.009 && h >= 0.006
      ? createChamferedCylinderGeometry(rt, rb, h, segs, Math.min(0.0018, minR * 0.12, h * 0.18))
      : new THREE.CylinderGeometry(rt, rb, h, segs);
  if (rx || ry || rz) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  }
  g.translate(x, y, z);
  bucket.push(g);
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
 * Adds a CW hexagonal hole inside a CCW THREE.Shape (`det = +1` positive-determinant aperture law).
 */
function addCwHexHole(shape: THREE.Shape, cx: number, cy: number, radius: number, rotOffset = 0): void {
  const hole = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    // Negative angle step -> strictly Clockwise (CW) winding for interior hole
    const a = rotOffset - (i / 6) * Math.PI * 2;
    const px = cx + Math.cos(a) * radius;
    const py = cy + Math.sin(a) * radius;
    if (i === 0) hole.moveTo(px, py);
    else hole.lineTo(px, py);
  }
  hole.closePath();
  shape.holes.push(hole);
}

/**
 * Builds a Prusament 1kg Honeycomb Spool flange geometry with true CW hexagonal cutouts
 * oriented with its axle along X (normal along ±X, centered at origin).
 */
function createPrusamentHoneycombFlangeGeo(outerRadius = 0.1, boreRadius = 0.026, thickness = 0.0042): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false); // CCW outer perimeter

  // CW 52 mm center spindle bore
  const bore = new THREE.Path();
  bore.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  // Inner ring of 10 true CW honeycomb hex apertures
  const ring1R = 0.049;
  const hex1R = 0.0102;
  for (let i = 0; i < 10; i++) {
    const theta = (i / 10) * Math.PI * 2;
    addCwHexHole(shape, Math.cos(theta) * ring1R, Math.sin(theta) * ring1R, hex1R, theta);
  }

  // Outer ring of 16 true CW honeycomb hex apertures (leaving 1 solid QR-label sector at i=0)
  const ring2R = 0.075;
  const hex2R = 0.0108;
  for (let i = 0; i < 16; i++) {
    if (i === 0 || i === 1) continue; // Solid Prusament QR batch label land!
    const theta = (i / 16) * Math.PI * 2;
    addCwHexHole(shape, Math.cos(theta) * ring2R, Math.sin(theta) * ring2R, hex2R, theta);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.0006,
    bevelSize: 0.0006,
    bevelSegments: 1,
    curveSegments: 28,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateY(Math.PI / 2); // Orient flange axle along X (det = +1)
  return sanitizeUnitNormals(geo);
}

/**
 * Builds a complete Prusament 1kg Honeycomb Spool sub-assembly centered at `(0, 0, 0)` with axle along X.
 */
function buildPrusamentSpoolGroup(
  fillRatio: number,
  flangeMat: THREE.Material,
  coreMat: THREE.Material,
  filamentMat: THREE.Material,
  labelMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'PrusamentSpoolAssembly';

  const flangeOffset = 0.031; // 68 mm total spool width
  const flangeTemplate = createPrusamentHoneycombFlangeGeo(0.1, 0.026, 0.0042);
  const leftFlangeGeo = flangeTemplate.clone();
  leftFlangeGeo.translate(-flangeOffset, 0, 0);
  const rightFlangeGeo = flangeTemplate.clone();
  rightFlangeGeo.translate(flangeOffset, 0, 0);
  flangeTemplate.dispose();
  const flangesMerged = safeMerge([leftFlangeGeo, rightFlangeGeo]);
  if (flangesMerged) {
    disposables.push(flangesMerged);
    group.add(new THREE.Mesh(flangesMerged, flangeMat));
  }

  // Inner cardboard/polymer winding barrel (hollow tube between flanges: OD 58 mm, ID 52 mm)
  const coreShape = new THREE.Shape();
  coreShape.absarc(0, 0, 0.0295, 0, Math.PI * 2, false);
  const coreBore = new THREE.Path();
  coreBore.absarc(0, 0, 0.026, 0, Math.PI * 2, true);
  coreShape.holes.push(coreBore);
  const coreGeo = new THREE.ExtrudeGeometry(coreShape, {
    depth: flangeOffset * 2 - 0.002,
    bevelEnabled: false,
    curveSegments: 24,
  });
  coreGeo.translate(0, 0, -(flangeOffset - 0.001));
  coreGeo.rotateY(Math.PI / 2);
  sanitizeUnitNormals(coreGeo);
  disposables.push(coreGeo);
  group.add(new THREE.Mesh(coreGeo, coreMat));

  // Precision-wound 1.75 mm filament coils (±0.02mm Prusament winding look via multi-ridge Torus/Cylinder bands)
  const clampedFill = Math.max(0.12, Math.min(1, fillRatio));
  const outerFilR = 0.031 + clampedFill * 0.062; // Up to R = 93 mm
  const filBuckets: THREE.BufferGeometry[] = [];
  addCylinder(filBuckets, outerFilR, outerFilR, flangeOffset * 2 - 0.0084, 32, 0, 0, 0, 0, 0, Math.PI / 2);

  // Individual 1.75 mm outer strand ridges across the spool width for authentic precision-wound Prusament texture
  const strandCount = 15;
  const usableW = flangeOffset * 2 - 0.011;
  for (let i = 0; i < strandCount; i++) {
    const sx = -usableW * 0.5 + (i / (strandCount - 1)) * usableW;
    const strandTorus = new THREE.TorusGeometry(outerFilR - 0.0004, 0.0016, 7, 30);
    strandTorus.rotateY(Math.PI / 2);
    strandTorus.translate(sx, 0, 0);
    filBuckets.push(strandTorus);
  }
  const filMerged = safeMerge(filBuckets);
  if (filMerged) {
    disposables.push(filMerged);
    group.add(new THREE.Mesh(filMerged, filamentMat));
  }

  // Prusament QR Verify ±0.02 mm batch sticker on the solid sector of both outer flanges
  const labelGeoR = new THREE.PlaneGeometry(0.028, 0.018);
  labelGeoR.rotateY(Math.PI / 2);
  labelGeoR.translate(flangeOffset + 0.0029, 0.016, 0.073);
  const labelGeoL = new THREE.PlaneGeometry(0.028, 0.018);
  labelGeoL.rotateY(-Math.PI / 2);
  labelGeoL.translate(-(flangeOffset + 0.0029), 0.016, 0.073);
  const labelsMerged = safeMerge([labelGeoR, labelGeoL]);
  if (labelsMerged) {
    disposables.push(labelsMerged);
    group.add(new THREE.Mesh(labelsMerged, labelMat));
  }

  return group;
}

function createPrusamentQrStickerTexture(accentHex: string, materialTag: string): THREE.CanvasTexture | null {
  const res = createCanvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#11151c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('PRUSAMENT', 16, 36);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(materialTag, 16, 66);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px monospace';
    ctx.fillText('1.75mm ±0.02mm', 16, 94);
    ctx.fillText('1.0 kg · MADE IN CZ', 16, 118);

    // Deterministic mini QR code block on right
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w - 78, 22, 60, 60);
    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        if ((r * 7 + c * 11) % 3 !== 0 || (r === 0 || r === 5 || c === 0 || c === 5)) {
          ctx.fillRect(w - 74 + c * 9, 26 + r * 9, 7, 7);
        }
      }
    }
  });
  return res?.tex ?? null;
}

/**
 * Creates the signature Prusa MK4S 6 mm Black Aluminum Z-Gantry Portal Arch
 * with central rectangular opening AND subtle laser/milled hexagonal honeycomb pockets.
 */
function createMk4sZPortalArchGeometry(): THREE.BufferGeometry {
  // Outer span: X ∈ [-0.186, +0.186] (372 mm), Y ∈ [0.012, 0.398] (386 mm tall), thickness 6.5 mm
  const outerW = 0.186;
  const botY = 0.012;
  const topY = 0.398;
  const cornerR = 0.016;

  const shape = new THREE.Shape();
  // CCW outer arch perimeter
  shape.moveTo(-outerW, botY);
  shape.lineTo(-0.128, botY);
  shape.lineTo(-0.128, 0.056);
  shape.lineTo(0.128, 0.056);
  shape.lineTo(0.128, botY);
  shape.lineTo(outerW, botY);
  shape.lineTo(outerW, topY - cornerR);
  shape.quadraticCurveTo(outerW, topY, outerW - cornerR, topY);
  shape.lineTo(-outerW + cornerR, topY);
  shape.quadraticCurveTo(-outerW, topY, -outerW, topY - cornerR);
  shape.closePath();

  // Central CW rectangular portal window: X ∈ [-0.128, +0.128] (256 mm clear), Y ∈ [0.062, 0.340]
  const winL = -0.128;
  const winR = 0.128;
  const winB = 0.062;
  const winT = 0.340;
  const winHole = new THREE.Path();
  // Clockwise winding: bottom-left -> top-left -> top-right -> bottom-right
  winHole.moveTo(winL, winB);
  winHole.lineTo(winL, winT);
  winHole.lineTo(winR, winT);
  winHole.lineTo(winR, winB);
  winHole.closePath();
  shape.holes.push(winHole);

  // Signature MK4S hex honeycomb cutouts along left & right vertical columns
  const hexYs = [0.105, 0.145, 0.185, 0.225, 0.265, 0.305];
  for (const hy of hexYs) {
    addCwHexHole(shape, -0.157, hy, 0.0105, Math.PI / 6);
    addCwHexHole(shape, 0.157, hy, 0.0105, Math.PI / 6);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0065,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 1,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.00325);
  return sanitizeUnitNormals(geo);
}

/**
 * Creates front/rear machined aluminum Y-chassis end-plate with CW hex weight-relief cutouts.
 */
function createYChassisEndPlateGeometry(): THREE.BufferGeometry {
  const halfW = 0.155;
  const botY = 0.012;
  const topY = 0.066;
  const r = 0.008;

  const shape = new THREE.Shape();
  shape.moveTo(-halfW + r, botY);
  shape.lineTo(halfW - r, botY);
  shape.quadraticCurveTo(halfW, botY, halfW, botY + r);
  shape.lineTo(halfW, topY - r);
  shape.quadraticCurveTo(halfW, topY, halfW - r, topY);
  shape.lineTo(-halfW + r, topY);
  shape.quadraticCurveTo(-halfW, topY, -halfW, topY - r);
  shape.lineTo(-halfW, botY + r);
  shape.quadraticCurveTo(-halfW, botY, -halfW + r, botY);
  shape.closePath();

  // CW hex cutouts on left and right wings (leaving center clear for Y belt tensioner / Y motor)
  for (const hx of [-0.112, -0.072, 0.072, 0.112]) {
    addCwHexHole(shape, hx, 0.039, 0.011, 0);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.0007,
    bevelSize: 0.0007,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.003);
  return sanitizeUnitNormals(geo);
}

/**
 * Creates the 3 iconic printable 3D models (`#3DBenchy`, `Planetary Hex Gear`, `75° Overhang Arch`)
 * grounded with `y = 0` at their first layer so vertical `scale.y` / layer-reveal grows cleanly!
 */
function buildPrintableModelGeometries(
  disposables: Array<{ dispose: () => void }>,
): Record<PrusaPrintModelId, THREE.BufferGeometry> {
  // 1. #3DBenchy Tugboat (60 mm long along X, 31 mm beam along Z, 48 mm tall along Y)
  const benchyGeos: THREE.BufferGeometry[] = [];
  addBox(benchyGeos, 0.044, 0.016, 0.028, -0.005, 0.008, 0);
  addBox(benchyGeos, 0.022, 0.017, 0.022, 0.019, 0.0095, 0, 0, Math.PI / 4, 0.18);
  addBox(benchyGeos, 0.052, 0.004, 0.031, -0.001, 0.017, 0);
  addBox(benchyGeos, 0.014, 0.007, 0.020, -0.018, 0.021, 0);
  addBox(benchyGeos, 0.0035, 0.017, 0.0035, -0.006, 0.027, -0.0095);
  addBox(benchyGeos, 0.0035, 0.017, 0.0035, -0.006, 0.027, 0.0095);
  addBox(benchyGeos, 0.0035, 0.017, 0.0035, 0.010, 0.027, -0.0095);
  addBox(benchyGeos, 0.0035, 0.017, 0.0035, 0.010, 0.027, 0.0095);
  addBox(benchyGeos, 0.003, 0.007, 0.022, 0.010, 0.021, 0);
  addBox(benchyGeos, 0.023, 0.0038, 0.025, 0.002, 0.037, 0, 0, 0, -0.06);
  addCylinder(benchyGeos, 0.0042, 0.0036, 0.011, 14, -0.002, 0.0425, 0, 0, 0, -0.22);
  addCylinder(benchyGeos, 0.0050, 0.0050, 0.0025, 14, -0.0032, 0.047, 0, 0, 0, -0.22);
  const benchyGeo = safeMerge(benchyGeos) ?? sanitizeUnitNormals(new THREE.BoxGeometry(0.05, 0.04, 0.03));
  disposables.push(benchyGeo);

  // 2. Planetary Herringbone Gear Bearing (Ø68 mm × 24 mm tall)
  const gearGeos: THREE.BufferGeometry[] = [];
  const ringShape = new THREE.Shape();
  ringShape.absarc(0, 0, 0.034, 0, Math.PI * 2, false);
  const ringHole = new THREE.Path();
  ringHole.absarc(0, 0, 0.025, 0, Math.PI * 2, true);
  ringShape.holes.push(ringHole);
  const ringGeo = new THREE.ExtrudeGeometry(ringShape, { depth: 0.024, bevelEnabled: false, curveSegments: 28 });
  ringGeo.rotateX(-Math.PI / 2);
  gearGeos.push(ringGeo);
  const sunShape = new THREE.Shape();
  sunShape.absarc(0, 0, 0.011, 0, Math.PI * 2, false);
  addCwHexHole(sunShape, 0, 0, 0.0052, 0);
  const sunGeo = new THREE.ExtrudeGeometry(sunShape, { depth: 0.024, bevelEnabled: false, curveSegments: 20 });
  sunGeo.rotateX(-Math.PI / 2);
  gearGeos.push(sunGeo);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const pr = 0.018;
    addCylinder(gearGeos, 0.0064, 0.0064, 0.024, 12, Math.cos(a) * pr, 0.012, Math.sin(a) * pr);
  }
  const gearGeo = safeMerge(gearGeos) ?? sanitizeUnitNormals(new THREE.CylinderGeometry(0.034, 0.034, 0.024, 24));
  disposables.push(gearGeo);

  // 3. MK4S 75° 360°-Cooling Overhang Arch Monument (58 × 36 × 56 mm)
  const caliGeos: THREE.BufferGeometry[] = [];
  addBox(caliGeos, 0.036, 0.004, 0.028, 0, 0.002, 0);
  addBox(caliGeos, 0.010, 0.046, 0.018, -0.015, 0.025, 0, 0, 0, 0.36);
  addBox(caliGeos, 0.010, 0.046, 0.018, 0.015, 0.025, 0, 0, 0, -0.36);
  addBox(caliGeos, 0.056, 0.006, 0.018, 0, 0.048, 0);
  addCylinder(caliGeos, 0.0015, 0.005, 0.007, 12, 0, 0.0535, 0);
  const caliGeo = safeMerge(caliGeos) ?? sanitizeUnitNormals(new THREE.BoxGeometry(0.056, 0.055, 0.024));
  disposables.push(caliGeo);

  return {
    benchy: benchyGeo,
    hex_gear: gearGeo,
    cali_tower: caliGeo,
  };
}

function drawXlcdScreen(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: PrusaMk4sSimState,
  currentLayer: number,
  totalLayers: number,
): void {
  const model = getPrusaModelSpec(state.modelId);
  const pct = Math.round(state.printProgress01 * 100);

  // Crisp dark charcoal Prusa xLCD OS background
  ctx.fillStyle = '#0e131b';
  ctx.fillRect(0, 0, w, h);

  // Top Prusa Orange header bar
  ctx.fillStyle = '#f96515';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('ORIGINAL PRUSA MK4S', 12, 23);
  ctx.font = 'bold 15px monospace';
  ctx.fillText(state.mode === 'probing_loadcell' ? 'MBL 25pt' : 'HF0.4 IS', w - 92, 23);

  // File & Status title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(model.gcodeFile.slice(0, 24), 14, 64);

  ctx.fillStyle = state.rgbStatusHex;
  ctx.font = 'bold 15px monospace';
  ctx.fillText(state.rgbStatusLabel, 14, 88);

  // Big progress readout + progress bar
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px monospace';
  ctx.fillText(`${pct}%`, 14, 140);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px monospace';
  ctx.fillText(`Layer ${currentLayer}/${totalLayers}`, 138, 120);
  ctx.fillText(`CHT ${state.chtFlowMm3s.toFixed(1)} mm³/s`, 138, 142);

  // Progress track
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(14, 154, w - 28, 14);
  ctx.fillStyle = state.mode === 'sheet_flex_complete' ? '#22c55e' : '#f96515';
  ctx.fillRect(14, 154, Math.max(6, ((w - 28) * pct) / 100), 14);

  // Bottom telemetry footer: Nozzle | Heatbed | 360° Fan
  ctx.fillStyle = '#161e2b';
  ctx.fillRect(0, h - 56, w, 56);
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = '#fb923c';
  ctx.fillText(`NOZ ${Math.round(state.nozzleTempC)}/${state.nozzleTargetC}°`, 12, h - 30);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`BED ${Math.round(state.bedTempC)}/${state.bedTargetC}°`, 146, h - 30);
  ctx.fillStyle = '#a7f3d0';
  ctx.fillText(`360° FAN ${state.fan360Pct}%  ·  LC ${state.loadcellForceGrams}g`, 12, h - 10);
}

function createMk52PeiGridTexture(baseHex: string, lineHex: string): THREE.CanvasTexture | null {
  const res = createCanvasTexture(512, 430, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle powder-coated satin sparkle grain
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 420; i++) {
      const gx = (i * 97) % w;
      const gy = (i * 61) % h;
      ctx.fillRect(gx, gy, 2, 2);
    }

    // 5×4 major 50mm silkscreen grid + dashed 10mm subdivisions
    ctx.strokeStyle = lineHex;
    ctx.lineWidth = 2;
    const marginX = 24;
    const marginY = 24;
    const gridW = w - marginX * 2;
    const gridH = h - marginY * 2;
    ctx.strokeRect(marginX, marginY, gridW, gridH);

    ctx.lineWidth = 1.2;
    for (let c = 1; c < 5; c++) {
      const x = marginX + (c / 5) * gridW;
      ctx.beginPath();
      ctx.moveTo(x, marginY);
      ctx.lineTo(x, marginY + gridH);
      ctx.stroke();
    }
    for (let r = 1; r < 4; r++) {
      const y = marginY + (r / 4) * gridH;
      ctx.beginPath();
      ctx.moveTo(marginX, y);
      ctx.lineTo(marginX + gridW, y);
      ctx.stroke();
    }

    // Bottom silkscreen legend matching real Prusa MK52 PEI sheet
    ctx.fillStyle = lineHex;
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('ORIGINAL PRUSA · HEATBED MK52 24V', marginX + 6, h - 7);
  });
  return res?.tex ?? null;
}

function createZArchHeaderBannerTexture(accentHex: string): THREE.CanvasTexture | null {
  const res = createCanvasTexture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = '#14181f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ORIGINAL PRUSA', w * 0.43, 42);
    ctx.fillStyle = accentHex;
    ctx.fillText('MK4S', w * 0.82, 42);
  });
  return res?.tex ?? null;
}

/**
 * Companion Main Asset Generator: `maker_prusament_spool_v1` — Prusament 1kg Honeycomb Filament Spool
 * Snaps directly onto the Original Prusa MK4S right-hand T-bar spool holder (`prusament_spool_holder`)!
 */
export function buildPrusamentSpoolAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'PrusamentHoneycombSpool';
  const disposables: Array<{ dispose: () => void }> = [];

  const gp = recipe.geometryParams ?? {};
  const fillRatio = Math.max(0.15, Math.min(1, Number(gp.fillRatio ?? 0.92)));
  const hideDisplayStand = Number(gp.hideDisplayStand ?? 0) >= 0.5;
  const filColorHex = recipe.materialParams?.accentColor || '#f96515';

  const flangeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(recipe.materialParams?.baseColor || '#1b2028'),
    roughness: 0.36,
    metalness: 0.08,
    clearcoat: 0.15,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x6e5842,
    roughness: 0.82,
    metalness: 0.02,
  });
  const filamentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(filColorHex),
    roughness: 0.28,
    metalness: 0.06,
    clearcoat: 0.32,
    clearcoatRoughness: 0.22,
  });
  const stickerTex = createPrusamentQrStickerTexture(filColorHex, 'PLA / PETG');
  if (stickerTex) disposables.push(stickerTex);
  const labelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: stickerTex,
    roughness: 0.35,
    metalness: 0.04,
  });
  disposables.push(flangeMat, coreMat, filamentMat, labelMat);

  // Tier 1: Spool Flanges & Wound Filament Core
  const spoolCenterY = hideDisplayStand ? 0.1 : 0.112;
  const tierSpool = new THREE.Group();
  tierSpool.name = 'HoneycombFlangesAndCore';
  const spoolAssembly = buildPrusamentSpoolGroup(
    fillRatio,
    flangeMat,
    coreMat,
    filamentMat,
    labelMat,
    disposables,
  );
  spoolAssembly.position.set(0, spoolCenterY, 0);
  tierSpool.add(spoolAssembly);
  root.add(tierSpool);

  // Tier 2: Optional Bench Roller Display Stand (omitted cleanly when snapped onto MK4S T-bar!)
  const tierStand = new THREE.Group();
  tierStand.name = 'BenchRollerCradle';
  if (!hideDisplayStand) {
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x202632,
      roughness: 0.45,
      metalness: 0.55,
    });
    const bearingMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.88,
    });
    disposables.push(standMat, bearingMat);

    const standGeos: THREE.BufferGeometry[] = [];
    addBox(standGeos, 0.096, 0.01, 0.15, 0, 0.005, 0);
    addBox(standGeos, 0.01, 0.022, 0.136, -0.041, 0.018, 0);
    addBox(standGeos, 0.01, 0.022, 0.136, 0.041, 0.018, 0);
    const standMerged = safeMerge(standGeos);
    if (standMerged) {
      disposables.push(standMerged);
      tierStand.add(new THREE.Mesh(standMerged, standMat));
    }

    const rollerGeos: THREE.BufferGeometry[] = [];
    addCylinder(rollerGeos, 0.009, 0.009, 0.092, 16, 0, 0.022, -0.048, 0, 0, Math.PI / 2);
    addCylinder(rollerGeos, 0.009, 0.009, 0.092, 16, 0, 0.022, 0.048, 0, 0, Math.PI / 2);
    const rollerMerged = safeMerge(rollerGeos);
    if (rollerMerged) {
      disposables.push(rollerMerged);
      tierStand.add(new THREE.Mesh(rollerMerged, bearingMat));
    }
  }
  root.add(tierStand);

  const partSockets: PartSocket[] = [
    {
      id: 'spool_center_bore_plug',
      socketId: 'prusament_spool_holder',
      role: 'plug',
      label: 'Ø52mm Prusament Spool Bore',
      protocol: 'Prusa MK4S T-Bar Spool Spindle (Ø30–52mm)',
      position: [0, spoolCenterY, 0],
      axis: [-1, 0, 0],
      rotationEuler: [0, -Math.PI / 2, 0],
      connectsToId: 'maker_prusa_mk4s_v1',
      interfaceSpec: {
        boreDiameterM: 0.052,
        shaftDiameterM: 0.03,
        clearanceM: 0.004,
      },
    },
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'spool_grip_r',
      role: 'hand_grip_r',
      label: 'Right Rim Grip',
      position: [0.032, spoolCenterY, 0.088],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'spool_grip_l',
      role: 'hand_grip_l',
      label: 'Left Rim Grip',
      position: [-0.032, spoolCenterY, 0.088],
      rotationEuler: [0, 0, 0],
    },
  ];

  return {
    root,
    partSockets,
    vrmAnchors,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      tierSpool.position.y = explodeM * 0.25;
      tierStand.position.y = 0;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Hero Asset Generator: `maker_prusa_mk4s_v1` — Original Prusa MK4S Open-Frame i3 3D Printer
 * Features:
 *  - Open-frame i3 Cartesian Bed-Slinger (500 × 550 × 400 mm frame, 250 × 210 × 220 mm build volume)
 *  - Hex-patterned black aluminum Z-arch with "ORIGINAL PRUSA MK4S" silkscreen
 *  - Front 3.5" Graphic Color xLCD with live CanvasTexture readout, RGB status bar & click-wheel
 *  - MK52 24V Magnetic Heatbed + removable flexing PEI sheet + live layer-by-layer growing 3D prints
 *  - MK4S Nextruder with 10:1 planetary gearbox, angled high-output front radial blower turbine & 360° cooling shroud
 *  - Double-arm T-bar spool holder with live-unreeling Prusament spool on left + snap-ready right spindle!
 */
export function buildPrusaMk4sAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'OriginalPrusaMK4S';
  const disposables: Array<{ dispose: () => void }> = [];

  let simState = createInitialPrusaMk4sState(recipe);
  const printedPartsAccentHex = recipe.materialParams?.accentColor || '#f96515';
  const frameBaseHex = recipe.materialParams?.baseColor || '#181c22';

  // Core calibrated PBR material palette (varied roughness >= 0.25 across adjacent components)
  const zFrameBlackMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(frameBaseHex),
    roughness: 0.56,
    metalness: 0.62,
    clearcoat: 0.12,
  });
  const extrusionMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e232c,
    roughness: 0.38,
    metalness: 0.84,
    anisotropy: 0.65,
    clearcoat: 0.08,
  });
  const prusaPrintedMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(printedPartsAccentHex),
    roughness: 0.44,
    metalness: 0.06,
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
  });
  const stealthPetgMat = new THREE.MeshPhysicalMaterial({
    color: 0x1b1f27,
    roughness: 0.48,
    metalness: 0.08,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
  });
  const chromeRodMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.11,
    metalness: 0.97,
    anisotropy: 0.72,
  });
  const brassNozzleMat = new THREE.MeshPhysicalMaterial({
    color: 0xd99b26,
    roughness: 0.2,
    metalness: 0.94,
    anisotropy: 0.55,
    clearcoat: 0.25,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.88,
    metalness: 0.02,
  });
  const psuBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x151921,
    roughness: 0.34,
    metalness: 0.72,
    clearcoat: 0.14,
    anisotropy: 0.45,
  });
  const redSwitchMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x450a0a,
    roughness: 0.35,
  });
  const activeFilamentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(PRUSA_FILAMENT_SPECS[simState.filamentId].colorHex),
    roughness: 0.26,
    metalness: 0.06,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
  });
  const rgbLedBarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(simState.rgbStatusHex),
    emissive: new THREE.Color(simState.rgbStatusHex),
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const nozzleBeadMat = new THREE.MeshStandardMaterial({
    color: 0xff8c38,
    emissive: 0xf97316,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });

  disposables.push(
    zFrameBlackMat,
    extrusionMat,
    prusaPrintedMat,
    stealthPetgMat,
    chromeRodMat,
    brassNozzleMat,
    rubberMat,
    psuBlackMat,
    redSwitchMat,
    activeFilamentMat,
    rgbLedBarMat,
    nozzleBeadMat,
  );

  // Key reference coordinates (real-world meters, bottom-center grounded at y = 0)
  // Bed home center sits at X = 0, Z = +0.018 (so ±0.105 m Y-travel spans Z ∈ [-0.087, +0.123])
  const bedCenterZ0 = 0.018;
  const peiSurfaceY = 0.098; // Top of removable spring-steel PEI sheet at Y = 98 mm
  const zArchPlaneZ = -0.022; // Stationary Z-portal arch plane (Nextruder nozzle aligns over bedCenterZ0!)

  // =========================================================================
  // TIER 1: Y-CHASSIS, 30x30 EXTRUSIONS, 250W PSU, xBUDDY & 3.5" COLOR xLCD
  // =========================================================================
  const tierBase = new THREE.Group();
  tierBase.name = 'YChassisAndPowerBase';

  // 4 Anti-vibration Sorbothane rubber feet grounded cleanly at y = 0..0.014 m
  const rubberGeos: THREE.BufferGeometry[] = [];
  for (const fx of [-0.132, 0.132]) {
    for (const fz of [-0.188, 0.194]) {
      addCylinder(rubberGeos, 0.016, 0.018, 0.014, 16, fx, 0.007, fz);
    }
  }
  // Y-axis GT2 timing belt loop between front idler (z=+0.205) and rear Y-stepper (z=-0.195)
  addBox(rubberGeos, 0.006, 0.0018, 0.395, 0, 0.056, 0.005);
  addBox(rubberGeos, 0.006, 0.0018, 0.395, 0, 0.043, 0.005);
  // Braided heatbed & Nextruder textile cable sleeves
  const bedCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.145, 0.095, -0.145),
    new THREE.Vector3(-0.09, 0.078, -0.235),
    new THREE.Vector3(-0.02, 0.084, -0.125),
  ]);
  rubberGeos.push(new THREE.TubeGeometry(bedCableCurve, 16, 0.0055, 7, false));
  const rubberMerged = safeMerge(rubberGeos);
  if (rubberMerged) {
    disposables.push(rubberMerged);
    tierBase.add(new THREE.Mesh(rubberMerged, rubberMat));
  }

  // Twin longitudinal 30×30 T-slot aluminum extrusions + cross-tie
  const extGeos: THREE.BufferGeometry[] = [];
  for (const ex of [-0.118, 0.118]) {
    addBox(extGeos, 0.03, 0.03, 0.404, ex, 0.037, 0.004);
    // Longitudinal T-slot channel shadow grooves
    addBox(extGeos, 0.0315, 0.006, 0.402, ex, 0.037, 0.004);
  }
  // Rear NEMA 17 Y-stepper motor body
  addBox(extGeos, 0.042, 0.042, 0.038, 0, 0.048, -0.214);
  const extMerged = safeMerge(extGeos);
  if (extMerged) {
    disposables.push(extMerged);
    tierBase.add(new THREE.Mesh(extMerged, extrusionMat));
  }

  // Front & rear machined anthracite aluminum Y-chassis plates with CW hex relief pockets
  const yPlateTemplate = createYChassisEndPlateGeometry();
  const frontPlateGeo = yPlateTemplate.clone();
  frontPlateGeo.translate(0, 0, 0.209);
  const rearPlateGeo = yPlateTemplate.clone();
  rearPlateGeo.translate(0, 0, -0.201);
  yPlateTemplate.dispose();
  const yPlatesMerged = safeMerge([frontPlateGeo, rearPlateGeo]);
  if (yPlatesMerged) {
    disposables.push(yPlatesMerged);
    tierBase.add(new THREE.Mesh(yPlatesMerged, zFrameBlackMat));
  }

  // Twin Ø10 mm hardened-steel Y smooth rods
  const yRodGeos: THREE.BufferGeometry[] = [];
  for (const rx of [-0.085, 0.085]) {
    addCylinder(yRodGeos, 0.005, 0.005, 0.404, 14, rx, 0.072, 0.004, Math.PI / 2, 0, 0);
  }
  // Y-idler & motor pulley shafts
  addCylinder(yRodGeos, 0.0065, 0.0065, 0.012, 14, 0, 0.0495, 0.204, 0, 0, Math.PI / 2);
  addCylinder(yRodGeos, 0.0065, 0.0065, 0.012, 14, 0, 0.0495, -0.192, 0, 0, Math.PI / 2);
  const yRodMerged = safeMerge(yRodGeos);
  if (yRodMerged) {
    disposables.push(yRodMerged);
    tierBase.add(new THREE.Mesh(yRodMerged, chromeRodMat));
  }

  // Front Angled 3.5" Graphic Color xLCD Module + RGB Status Under-Bar + Rotary Click-Wheel + USB-A Stick
  const xlcdGroup = new THREE.Group();
  xlcdGroup.name = 'FrontXlcdConsole';
  xlcdGroup.position.set(0, 0.042, 0.246);
  xlcdGroup.rotation.x = -0.56; // Ergonomic upward tilt toward operator
  const xlcdMatrix = new THREE.Matrix4().compose(
    xlcdGroup.position,
    new THREE.Quaternion().setFromEuler(xlcdGroup.rotation),
    new THREE.Vector3(1, 1, 1),
  );

  // Prusa Orange/Accent front Y-belt tensioner, Y-rod holders, xLCD side wings & USB-A stick (merged into 1 draw call)
  const yPrintedGeos: THREE.BufferGeometry[] = [];
  addBox(yPrintedGeos, 0.036, 0.026, 0.022, 0, 0.049, 0.218);
  for (const rx of [-0.085, 0.085]) {
    addBox(yPrintedGeos, 0.022, 0.018, 0.016, rx, 0.071, 0.203);
    addBox(yPrintedGeos, 0.022, 0.018, 0.016, rx, 0.071, -0.195);
  }
  const xlcdLocalAccents: THREE.BufferGeometry[] = [];
  addBox(xlcdLocalAccents, 0.016, 0.018, 0.042, -0.052, -0.012, -0.026);
  addBox(xlcdLocalAccents, 0.016, 0.018, 0.042, 0.052, -0.012, -0.026);
  addCylinder(xlcdLocalAccents, 0.0035, 0.0035, 0.006, 12, 0.052, -0.023, 0.012, Math.PI / 2, 0, 0);
  addBox(xlcdLocalAccents, 0.022, 0.012, 0.007, 0.083, 0.012, 0);
  for (const lg of xlcdLocalAccents) {
    lg.applyMatrix4(xlcdMatrix);
    yPrintedGeos.push(lg);
  }
  const yPrintedMerged = safeMerge(yPrintedGeos);
  if (yPrintedMerged) {
    disposables.push(yPrintedMerged);
    tierBase.add(new THREE.Mesh(yPrintedMerged, prusaPrintedMat));
  }

  // Right-Rear Black 24V 250W Delta PSU + Power Panic + Left-Rear xBuddy + Front xLCD Bezel (merged dark casing)
  const psuGeos: THREE.BufferGeometry[] = [];
  addBox(psuGeos, 0.056, 0.218, 0.106, 0.172, 0.145, -0.092);
  addBox(psuGeos, 0.058, 0.048, 0.11, 0.172, 0.048, -0.092);
  addBox(psuGeos, 0.056, 0.156, 0.108, -0.168, 0.116, -0.094);
  addBox(psuGeos, 0.014, 0.026, 0.044, -0.184, 0.202, -0.098);
  const xlcdBezelGeo = createChamferedBoxGeometry(0.148, 0.078, 0.022, 0.0035, 1);
  xlcdBezelGeo.applyMatrix4(xlcdMatrix);
  psuGeos.push(xlcdBezelGeo);
  const psuMerged = safeMerge(psuGeos);
  if (psuMerged) {
    disposables.push(psuMerged);
    tierBase.add(new THREE.Mesh(psuMerged, psuBlackMat));
  }

  const redSwitchMesh = new THREE.Mesh(
    sanitizeUnitNormals(createChamferedBoxGeometry(0.008, 0.022, 0.015, 0.0015, 1)),
    redSwitchMat,
  );
  disposables.push(redSwitchMesh.geometry);
  redSwitchMesh.position.set(0.201, 0.052, -0.068);
  tierBase.add(redSwitchMesh);

  // Live 3.5" Color TFT Screen CanvasTexture
  const xlcdSurface = createCanvasTexture(320, 210, (ctx, w, h) => {
    drawXlcdScreen(ctx, w, h, simState, 140, 240);
  });
  if (xlcdSurface) disposables.push(xlcdSurface.tex);
  const xlcdScreenMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: xlcdSurface?.tex ?? null,
  });
  disposables.push(xlcdScreenMat);
  const xlcdScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.058), xlcdScreenMat);
  disposables.push(xlcdScreenMesh.geometry);
  xlcdScreenMesh.name = 'xLCD_TouchScreen';
  xlcdScreenMesh.position.set(-0.016, 0.002, 0.0116);
  xlcdScreenMesh.userData = { prusaControl: 'screen_cycle_model' };
  xlcdGroup.add(xlcdScreenMesh);

  // Physical Rotary Click-Wheel Knob (clickable in 3D!)
  const knobMesh = new THREE.Mesh(
    sanitizeUnitNormals(createChamferedCylinderGeometry(0.0125, 0.0135, 0.014, 20, 0.002)),
    zFrameBlackMat,
  );
  disposables.push(knobMesh.geometry);
  knobMesh.rotation.x = Math.PI / 2;
  knobMesh.position.set(0.052, 0.006, 0.016);
  knobMesh.name = 'xLCD_RotaryClickWheel';
  knobMesh.userData = { prusaControl: 'knob_toggle_pause' };
  xlcdGroup.add(knobMesh);

  // Glowing RGB Status LED Under-Bar along bottom edge of xLCD
  const rgbBarMesh = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.0045, 0.006), rgbLedBarMat);
  disposables.push(rgbBarMesh.geometry);
  rgbBarMesh.position.set(0, -0.038, 0.010);
  xlcdGroup.add(rgbBarMesh);

  tierBase.add(xlcdGroup);
  root.add(tierBase);

  // =========================================================================
  // TIER 2: MOVING Y-CARRIAGE, MK52 MAGNETIC HEATBED, PEI SHEET & LIVE PRINT
  // =========================================================================
  const tierBed = new THREE.Group();
  tierBed.name = 'MagneticHeatbedAndPrint';
  const yBedSlingerGroup = new THREE.Group();
  yBedSlingerGroup.name = 'YBedslingerCarriage';
  yBedSlingerGroup.position.z = bedCenterZ0;

  // Cast aluminum Y-carriage spider + 3 LM10UU bearing housings + MK52 PCB heatbed base (254 × 214 mm)
  const bedFrameGeos: THREE.BufferGeometry[] = [];
  addBox(bedFrameGeos, 0.21, 0.0045, 0.175, 0, 0.082, 0);
  // LM10UU linear bearing blocks clamping onto X = ±0.085 Y-rods
  addBox(bedFrameGeos, 0.022, 0.018, 0.034, -0.085, 0.072, -0.055);
  addBox(bedFrameGeos, 0.022, 0.018, 0.034, -0.085, 0.072, 0.055);
  addBox(bedFrameGeos, 0.022, 0.018, 0.034, 0.085, 0.072, 0);
  // 9 N52 high-Curie neodymium magnet pockets + MK52 24V PCB plate
  addBox(bedFrameGeos, 0.254, 0.004, 0.214, 0, 0.094, 0);
  const bedFrameMerged = safeMerge(bedFrameGeos);
  if (bedFrameMerged) {
    disposables.push(bedFrameMerged);
    yBedSlingerGroup.add(new THREE.Mesh(bedFrameMerged, zFrameBlackMat));
  }

  // Rear heatbed power cable cover (Prusa Orange / Accent)
  const bedCoverMesh = new THREE.Mesh(
    createChamferedBoxGeometry(0.038, 0.012, 0.036, 0.002, 1),
    prusaPrintedMat,
  );
  disposables.push(bedCoverMesh.geometry);
  bedCoverMesh.position.set(-0.088, 0.096, -0.118);
  yBedSlingerGroup.add(bedCoverMesh);

  // Removable Double-Sided Spring-Steel PEI Sheet (pivots at rear for flex-pop animation!)
  const peiSheetGroup = new THREE.Group();
  peiSheetGroup.name = 'RemovableSpringSteelPeiSheet';
  peiSheetGroup.position.set(0, peiSurfaceY - 0.0012, 0);

  const initSheetSpec = PRUSA_PEI_SHEETS[simState.peiSheetId];
  const peiGridTex = createMk52PeiGridTexture(
    initSheetSpec.baseHex,
    simState.peiSheetId === 'textured_gold' ? '#fef3c7' : '#cbd5e1',
  );
  if (peiGridTex) disposables.push(peiGridTex);
  const peiSheetMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: peiGridTex,
    roughness: initSheetSpec.roughness,
    metalness: initSheetSpec.metalness,
  });
  disposables.push(peiSheetMat);

  const peiGeos: THREE.BufferGeometry[] = [];
  // 252 × 212 × 1.6 mm spring-steel sheet + front ergonomic finger pull-tabs + rear alignment notches
  addBox(peiGeos, 0.252, 0.0016, 0.212, 0, 0.0008, 0);
  addBox(peiGeos, 0.048, 0.0016, 0.014, -0.082, 0.0008, 0.111);
  addBox(peiGeos, 0.048, 0.0016, 0.014, 0.082, 0.0008, 0.111);
  const peiMerged = safeMerge(peiGeos);
  if (peiMerged) {
    disposables.push(peiMerged);
    const sheetMesh = new THREE.Mesh(peiMerged, peiSheetMat);
    sheetMesh.name = 'SpringSteelPeiPlate';
    sheetMesh.userData = { prusaControl: 'sheet_flex_pop' };
    peiSheetGroup.add(sheetMesh);
  }

  // Front-left Loadcell Nozzle-Tap Purge Strip on the PEI sheet front border
  const purgeStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.068, 0.0009, 0.0024),
    activeFilamentMat,
  );
  disposables.push(purgeStrip.geometry);
  purgeStrip.position.set(-0.078, 0.0020, 0.098);
  peiSheetGroup.add(purgeStrip);

  // Live Layer-by-Layer Growing 3D Print Model anchored at PEI top surface (local y = 0.0016)
  // Single active mesh swaps BufferGeometry cleanly so GLB export never leaks hidden models!
  const printRoot = new THREE.Group();
  printRoot.name = 'LiveGrowing3DPrint';
  printRoot.position.set(0, 0.0016, 0);
  const printGeometries = buildPrintableModelGeometries(disposables);
  const activePrintMesh = new THREE.Mesh(printGeometries[simState.modelId], activeFilamentMat);
  activePrintMesh.name = 'ActiveGrowingPrintMesh';
  printRoot.add(activePrintMesh);
  peiSheetGroup.add(printRoot);

  yBedSlingerGroup.add(peiSheetGroup);
  tierBed.add(yBedSlingerGroup);
  root.add(tierBed);

  // =========================================================================
  // TIER 3: HEX-PATTERNED ALUMINUM Z-GANTRY ARCH, DUAL Z-MOTORS & SPOOL ARCH
  // =========================================================================
  const tierZArch = new THREE.Group();
  tierZArch.name = 'ZGantryAndSpoolArch';

  const zPortalGeo = createMk4sZPortalArchGeometry();
  disposables.push(zPortalGeo);
  const zPortalMesh = new THREE.Mesh(zPortalGeo, zFrameBlackMat);
  zPortalMesh.position.z = zArchPlaneZ;
  tierZArch.add(zPortalMesh);

  // Top "ORIGINAL PRUSA MK4S" header silkscreen plaque on Z-arch lintel
  const bannerTex = createZArchHeaderBannerTexture(printedPartsAccentHex);
  if (bannerTex) disposables.push(bannerTex);
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: bannerTex,
    roughness: 0.4,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(bannerMat);
  const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.03), bannerMat);
  disposables.push(bannerMesh.geometry);
  bannerMesh.position.set(0, 0.369, zArchPlaneZ + 0.0042);
  tierZArch.add(bannerMesh);

  // Twin Bottom Z NEMA 17 Stepper Motors (X = ±0.155)
  const zMotorGeos: THREE.BufferGeometry[] = [];
  for (const zx of [-0.155, 0.155]) {
    addBox(zMotorGeos, 0.042, 0.044, 0.042, zx, 0.036, zArchPlaneZ + 0.022);
  }
  const zMotorMerged = safeMerge(zMotorGeos);
  if (zMotorMerged) {
    disposables.push(zMotorMerged);
    tierZArch.add(new THREE.Mesh(zMotorMerged, extrusionMat));
  }

  // Twin Ø10 mm Z Hardened Smooth Rods + Twin TR8×4 Trapezoidal Leadscrews
  const zRodsGeos: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    // Outer smooth rod at X = ±0.165, inner leadscrew at X = ±0.145
    addCylinder(zRodsGeos, 0.005, 0.005, 0.334, 14, sign * 0.165, 0.222, zArchPlaneZ + 0.022);
    addCylinder(zRodsGeos, 0.004, 0.004, 0.326, 12, sign * 0.145, 0.218, zArchPlaneZ + 0.022);
  }
  const zRodsMerged = safeMerge(zRodsGeos);
  if (zRodsMerged) {
    disposables.push(zRodsMerged);
    tierZArch.add(new THREE.Mesh(zRodsMerged, chromeRodMat));
  }

  // Z-Bottom & Z-Top Printed Brackets (Prusa Orange / Accent)
  const zBracketsGeos: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    addBox(zBracketsGeos, 0.052, 0.016, 0.046, sign * 0.155, 0.062, zArchPlaneZ + 0.018);
    addBox(zBracketsGeos, 0.052, 0.018, 0.044, sign * 0.155, 0.389, zArchPlaneZ + 0.016);
  }
  const zBracketsMerged = safeMerge(zBracketsGeos);
  if (zBracketsMerged) {
    disposables.push(zBracketsMerged);
    tierZArch.add(new THREE.Mesh(zBracketsMerged, prusaPrintedMat));
  }

  // Top Double-Arm Injection-Molded T-Bar Spool Holder (mounts onto top of Z-arch with >=26 mm spool clearance)
  const spoolArmY = 0.524;
  const spoolArmZ = -0.056;
  const tBarGeos: THREE.BufferGeometry[] = [];
  // Clamp saddle straddling Z-arch top rail (y = 0.398 m, z = -0.022 m)
  addBox(tBarGeos, 0.048, 0.026, 0.028, 0, 0.395, zArchPlaneZ);
  // Continuous swept vertical stalk connecting clamp saddle cleanly into central T-crosshead hub
  addBox(tBarGeos, 0.028, 0.146, 0.022, 0, 0.460, -0.039, -0.26, 0, 0);
  // Central injection-molded T-crosshead hub welding vertical stalk to both horizontal spindles
  addBox(tBarGeos, 0.052, 0.034, 0.032, 0, spoolArmY, spoolArmZ);
  // Continuous Left & Right Ø28 mm horizontal T-bar spool spindles overlapping deep inside T-crosshead + retention lips
  addCylinder(tBarGeos, 0.014, 0.014, 0.128, 18, -0.084, spoolArmY, spoolArmZ, 0, 0, Math.PI / 2);
  addCylinder(tBarGeos, 0.0185, 0.0185, 0.006, 18, -0.148, spoolArmY, spoolArmZ, 0, 0, Math.PI / 2);
  addCylinder(tBarGeos, 0.014, 0.014, 0.128, 18, 0.084, spoolArmY, spoolArmZ, 0, 0, Math.PI / 2);
  addCylinder(tBarGeos, 0.0185, 0.0185, 0.006, 18, 0.148, spoolArmY, spoolArmZ, 0, 0, Math.PI / 2);
  // Snap-on Z-arch top-rail filament guide clip & eyelet loop (physically clamped to Z-arch clear of spool flanges)
  addBox(tBarGeos, 0.016, 0.018, 0.018, -0.052, 0.395, zArchPlaneZ);
  addBox(tBarGeos, 0.012, 0.010, 0.038, -0.052, 0.406, -0.001, -0.22, 0, 0);
  const guideEyelet = new THREE.TorusGeometry(0.0055, 0.002, 8, 16);
  guideEyelet.rotateX(Math.PI / 2 - 0.25);
  guideEyelet.translate(-0.052, 0.413, 0.016);
  tBarGeos.push(guideEyelet);
  const tBarMerged = safeMerge(tBarGeos);
  if (tBarMerged) {
    disposables.push(tBarMerged);
    tierZArch.add(new THREE.Mesh(tBarMerged, stealthPetgMat));
  }

  // Live-Rotating Left-Arm 1kg Prusament Honeycomb Spool (Right arm stays open for snapping a 2nd spool!)
  const spoolFlangeMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a1f28,
    roughness: 0.36,
    metalness: 0.08,
  });
  const spoolCoreMat = new THREE.MeshStandardMaterial({ color: 0x6e5842, roughness: 0.82 });
  const spoolStickerTex = createPrusamentQrStickerTexture(printedPartsAccentHex, 'PLA 1.75');
  if (spoolStickerTex) disposables.push(spoolStickerTex);
  const spoolLabelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: spoolStickerTex,
    roughness: 0.35,
  });
  disposables.push(spoolFlangeMat, spoolCoreMat, spoolLabelMat);

  const mountedLeftSpool = buildPrusamentSpoolGroup(
    0.86,
    spoolFlangeMat,
    spoolCoreMat,
    activeFilamentMat,
    spoolLabelMat,
    disposables,
  );
  mountedLeftSpool.position.set(-0.095, spoolArmY, spoolArmZ);
  tierZArch.add(mountedLeftSpool);

  root.add(tierZArch);

  // =========================================================================
  // TIER 4: X-GANTRY & MK4S NEXTRUDER WITH 360° BLOWER TURBINE COOLING SHROUD
  // =========================================================================
  const tierNextruder = new THREE.Group();
  tierNextruder.name = 'XCarriageAndNextruder360';

  // Vertical Z-climbing X-gantry group: at gantryHeightY = 0, nozzle tip touches PEI surface (Y = peiSurfaceY)
  const xGantryGroup = new THREE.Group();
  xGantryGroup.name = 'XGantryRisingBridge';
  xGantryGroup.position.y = peiSurfaceY;

  // Left X-end motor mount + X NEMA 17 stepper + Right X-end belt tensioner + Twin Ø10 mm X smooth rods
  const xEndsPrintedGeos: THREE.BufferGeometry[] = [];
  // Nozzle tip sits at local y = 0; X smooth rods sit at local y = +0.044 and +0.089 along Z = zArchPlaneZ + 0.022
  addBox(xEndsPrintedGeos, 0.046, 0.068, 0.042, -0.155, 0.066, zArchPlaneZ + 0.022);
  addBox(xEndsPrintedGeos, 0.044, 0.068, 0.04, 0.155, 0.066, zArchPlaneZ + 0.022);
  const xEndsMerged = safeMerge(xEndsPrintedGeos);
  if (xEndsMerged) {
    disposables.push(xEndsMerged);
    xGantryGroup.add(new THREE.Mesh(xEndsMerged, prusaPrintedMat));
  }

  const xMotorMesh = new THREE.Mesh(
    createChamferedBoxGeometry(0.042, 0.042, 0.038, 0.002, 1),
    extrusionMat,
  );
  disposables.push(xMotorMesh.geometry);
  xMotorMesh.position.set(-0.162, 0.066, zArchPlaneZ - 0.014);
  xGantryGroup.add(xMotorMesh);

  const xRodsGeos: THREE.BufferGeometry[] = [];
  addCylinder(xRodsGeos, 0.005, 0.005, 0.312, 14, 0, 0.044, zArchPlaneZ + 0.022, 0, 0, Math.PI / 2);
  addCylinder(xRodsGeos, 0.005, 0.005, 0.312, 14, 0, 0.089, zArchPlaneZ + 0.022, 0, 0, Math.PI / 2);
  const xRodsMerged = safeMerge(xRodsGeos);
  if (xRodsMerged) {
    disposables.push(xRodsMerged);
    xGantryGroup.add(new THREE.Mesh(xRodsMerged, chromeRodMat));
  }

  // X-axis GT2 timing belt loop
  const xBeltGeos: THREE.BufferGeometry[] = [];
  addBox(xBeltGeos, 0.296, 0.002, 0.006, 0, 0.072, zArchPlaneZ + 0.012);
  addBox(xBeltGeos, 0.296, 0.002, 0.006, 0, 0.058, zArchPlaneZ + 0.012);
  const xBeltMerged = safeMerge(xBeltGeos);
  if (xBeltMerged) {
    disposables.push(xBeltMerged);
    xGantryGroup.add(new THREE.Mesh(xBeltMerged, rubberMat));
  }

  // Moving Nextruder Toolhead Carriage (nozzle tip centered at local x = 0, y = 0, z = bedCenterZ0!)
  const nextruderHead = new THREE.Group();
  nextruderHead.name = 'MK4S_Nextruder360_Toolhead';

  const nzZ = bedCenterZ0; // +0.018 m — directly over MK52 bed center!

  // 1. Nextruder Rear X-Carriage Bearing Backplate, Heatsink/Loadcell Stem & Pancake Stepper
  const nxMetalGeos: THREE.BufferGeometry[] = [];
  // Aluminum Loadcell heatsink block & fin stack
  addBox(nxMetalGeos, 0.038, 0.048, 0.024, 0, 0.052, nzZ - 0.004);
  for (let f = 0; f < 5; f++) {
    addBox(nxMetalGeos, 0.042, 0.0022, 0.026, 0, 0.034 + f * 0.0065, nzZ - 0.004);
  }
  // Rear pancake extruder stepper
  addCylinder(nxMetalGeos, 0.019, 0.019, 0.022, 18, 0, 0.072, nzZ - 0.024, Math.PI / 2, 0, 0);
  // Quick-swap High-Flow thumbscrews on left side of heatsink
  addCylinder(nxMetalGeos, 0.0032, 0.0032, 0.010, 10, -0.023, 0.038, nzZ, 0, 0, Math.PI / 2);
  addCylinder(nxMetalGeos, 0.0032, 0.0032, 0.010, 10, -0.023, 0.049, nzZ, 0, 0, Math.PI / 2);
  const nxMetalMerged = safeMerge(nxMetalGeos);
  if (nxMetalMerged) {
    disposables.push(nxMetalMerged);
    nextruderHead.add(new THREE.Mesh(nxMetalMerged, extrusionMat));
  }

  // 2. High-Flow CHT Brass Nozzle (tip precisely at local y = 0.000!) + Heater Block + Silicone Sock
  const nozzleGeos: THREE.BufferGeometry[] = [];
  // Conical CHT nozzle tip from y = 0.000 to y = 0.007 + hex wrench flats
  addCylinder(nozzleGeos, 0.0038, 0.0008, 0.007, 12, 0, 0.0035, nzZ);
  addCylinder(nozzleGeos, 0.0045, 0.0045, 0.004, 6, 0, 0.009, nzZ);
  const nozzleMerged = safeMerge(nozzleGeos);
  if (nozzleMerged) {
    disposables.push(nozzleMerged);
    nextruderHead.add(new THREE.Mesh(nozzleMerged, brassNozzleMat));
  }

  // Black Silicone Heater-Block Sock + LoveBoard Top Breakout Cover + Angled Radial Blower Turbine!
  const nxBlackGeos: THREE.BufferGeometry[] = [];
  // Rear X-carriage clamp around twin X-rods (z = zArchPlaneZ + 0.022 = 0.000)
  addBox(nxBlackGeos, 0.056, 0.068, 0.024, 0, 0.066, zArchPlaneZ + 0.022);
  // Silicone sock around heater block (y = 0.011 .. 0.025)
  addBox(nxBlackGeos, 0.020, 0.014, 0.022, 0, 0.018, nzZ);
  // Top LoveBoard PCB shroud & PG7 umbilical gland + top PTFE filament inlet funnel
  addBox(nxBlackGeos, 0.042, 0.026, 0.028, 0.004, 0.104, nzZ - 0.006);
  addCylinder(nxBlackGeos, 0.005, 0.004, 0.016, 12, 0, 0.118, nzZ);
  // Left 30×30 cold-end heatsink axial fan housing
  addBox(nxBlackGeos, 0.012, 0.036, 0.036, -0.027, 0.054, nzZ - 0.002);

  // ★ SIGNATURE MK4S HIGH-OUTPUT ANGLED FRONT RADIAL BLOWER TURBINE ★
  // Coaxial outward normal N = (0, sin(0.34), cos(0.34)) facing forward (+Z) & tilted 19.5° upward (+Y)
  const blowerTiltRad = 0.34;
  const blowerSin = Math.sin(blowerTiltRad);
  const blowerCos = Math.cos(blowerTiltRad);
  const blowerCenterY = 0.056;
  const blowerCenterZ = nzZ + 0.028;
  addCylinder(
    nxBlackGeos,
    0.026,
    0.026,
    0.020,
    24,
    0.004,
    blowerCenterY,
    blowerCenterZ,
    Math.PI / 2 - blowerTiltRad,
    0,
    0,
  );
  // Volute exit throat channeling massive airflow downward into the 360° dual-horn plenum
  addBox(nxBlackGeos, 0.026, 0.028, 0.018, 0, 0.033, nzZ + 0.024, -0.28, 0, 0);

  // ★ SIGNATURE MK4S 360° WRAP-AROUND DUAL-HORN PART-COOLING SHROUD ★
  // Surrounds the CHT nozzle from front, left, right, and rear-angled vents at y = 0.007..0.021!
  addBox(nxBlackGeos, 0.056, 0.013, 0.014, 0, 0.015, nzZ + 0.022); // Front plenum manifold
  addBox(nxBlackGeos, 0.012, 0.012, 0.044, -0.022, 0.013, nzZ + 0.002, 0, 0.08, -0.14); // Left 360° horn
  addBox(nxBlackGeos, 0.012, 0.012, 0.044, 0.022, 0.013, nzZ + 0.002, 0, -0.08, 0.14); // Right 360° horn
  addBox(nxBlackGeos, 0.036, 0.010, 0.010, 0, 0.012, nzZ - 0.019); // Rear bridge completing 360° airflow ring!

  const nxBlackMerged = safeMerge(nxBlackGeos);
  if (nxBlackMerged) {
    disposables.push(nxBlackMerged);
    nextruderHead.add(new THREE.Mesh(nxBlackMerged, stealthPetgMat));
  }

  // 3. Prusa Orange/Accent Nextruder Idler Lever, Planetary Gearbox Ring & MK4S Turbine Intake Guard
  const nxAccentGeos: THREE.BufferGeometry[] = [];
  // Top twin-spring filament idler latch lever on right of Nextruder
  addBox(nxAccentGeos, 0.012, 0.030, 0.020, 0.023, 0.092, nzZ);
  // Signature circular 10:1 Planetary Gearbox inspection medallion behind upper front cowling
  addCylinder(nxAccentGeos, 0.017, 0.017, 0.008, 20, 0, 0.084, nzZ + 0.015, Math.PI / 2, 0, 0);
  // MK4S coaxial orange intake guard ring flush on the front face of the angled blower turbine
  const intakeRing = new THREE.TorusGeometry(0.0185, 0.0024, 10, 24);
  intakeRing.rotateX(-blowerTiltRad);
  intakeRing.translate(
    0.004,
    blowerCenterY + blowerSin * 0.0104,
    blowerCenterZ + blowerCos * 0.0104,
  );
  nxAccentGeos.push(intakeRing);
  const nxAccentMerged = safeMerge(nxAccentGeos);
  if (nxAccentMerged) {
    disposables.push(nxAccentMerged);
    nextruderHead.add(new THREE.Mesh(nxAccentMerged, prusaPrintedMat));
  }

  // Spinning Radial Blower Impeller Hub coaxially seated inside front turbine intake
  const blowerRotor = new THREE.Group();
  blowerRotor.position.set(
    0.004,
    blowerCenterY + blowerSin * 0.0086,
    blowerCenterZ + blowerCos * 0.0086,
  );
  blowerRotor.rotation.x = -blowerTiltRad;
  const rotorGeos: THREE.BufferGeometry[] = [];
  addCylinder(rotorGeos, 0.006, 0.006, 0.006, 12, 0, 0, 0, Math.PI / 2, 0, 0);
  for (let b = 0; b < 7; b++) {
    const ba = (b / 7) * Math.PI * 2;
    addBox(
      rotorGeos,
      0.0022,
      0.014,
      0.004,
      Math.cos(ba) * 0.009,
      Math.sin(ba) * 0.009,
      0,
      0,
      0,
      ba + 0.45,
    );
  }
  const rotorMerged = safeMerge(rotorGeos);
  if (rotorMerged) {
    disposables.push(rotorMerged);
    blowerRotor.add(new THREE.Mesh(rotorMerged, chromeRodMat));
  }
  nextruderHead.add(blowerRotor);

  // Tiny glowing molten extrusion/loadcell-tap indicator bead right at nozzle tip
  const nozzleBead = new THREE.Mesh(new THREE.SphereGeometry(0.0017, 10, 8), nozzleBeadMat);
  disposables.push(nozzleBead.geometry);
  nozzleBead.position.set(0, 0.0005, nzZ);
  nextruderHead.add(nozzleBead);

  xGantryGroup.add(nextruderHead);
  tierNextruder.add(xGantryGroup);

  // Live Flexible 1.75 mm Filament Strand unwinding tangentially off front of wound coil clear of both flanges!
  const initCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.088, spoolArmY - 0.016, spoolArmZ + 0.083),
    new THREE.Vector3(-0.082, 0.448, 0.026),
    new THREE.Vector3(-0.052, 0.413, 0.016),
    new THREE.Vector3(-0.022, 0.315, 0.019),
    new THREE.Vector3(0, peiSurfaceY + 0.122, nzZ),
  ]);
  const filamentTubeMesh = new THREE.Mesh(
    new THREE.TubeGeometry(initCurve, 18, 0.0014, 6, false),
    activeFilamentMat,
  );
  disposables.push(filamentTubeMesh.geometry);
  tierNextruder.add(filamentTubeMesh);

  root.add(tierNextruder);

  // =========================================================================
  // DYNAMIC SYNC: TOOLPATH KINEMATICS, LAYER GROWTH, xLCD CANVAS & SOCKETS
  // =========================================================================
  let lastLcdRedrawSec = -10;
  let lastPose = evaluatePrusaToolpathKinematics(simState, 0);

  const syncVisualState = (elapsed: number, forceLcd: boolean) => {
    const pose = evaluatePrusaToolpathKinematics(simState, elapsed);
    lastPose = pose;

    // 1. Open-frame i3 Cartesian Bed-Slinger motion
    yBedSlingerGroup.position.z = bedCenterZ0 + pose.bedOffsetZ;
    nextruderHead.position.x = pose.headOffsetX;
    xGantryGroup.position.y = peiSurfaceY + pose.gantryHeightY;

    // 2. Top Prusament spool rotation & 360° radial turbine spin
    mountedLeftSpool.rotation.x = simState.spoolAngleRad;
    blowerRotor.rotation.z = elapsed * (pose.blowerRpm > 0 ? 18 : 0);
    nozzleBead.visible = simState.mode === 'printing' || pose.isLoadcellTapContact;

    // 3. Removable Spring-Steel PEI Sheet magnetic flex-pop arch
    peiSheetGroup.position.y = peiSurfaceY - 0.0012 + pose.sheetFlex01 * 0.010;
    peiSheetGroup.rotation.x = -pose.sheetFlex01 * 0.11;

    // 4. Active growing 3D print model selection & progressive vertical layer build
    const activeModelSpec = getPrusaModelSpec(simState.modelId);
    const targetPrintGeo = printGeometries[simState.modelId];
    if (activePrintMesh.geometry !== targetPrintGeo) {
      activePrintMesh.geometry = targetPrintGeo;
    }
    activePrintMesh.visible = simState.mode !== 'probing_loadcell' && simState.printProgress01 > 0.01;
    if (activePrintMesh.visible) {
      const sy = Math.max(0.03, simState.printProgress01);
      activePrintMesh.scale.set(1, sy, 1);
      // Pop completed print slightly above flexed PEI sheet!
      activePrintMesh.position.y = pose.sheetFlex01 * 0.006;
    }

    // 5. Update dynamic filament strand from top spool to moving Nextruder inlet (throttled to ~15Hz to keep GC minimal)
    if (forceLcd || Math.abs(elapsed - lastLcdRedrawSec) >= 0.08) {
      const headWorldX = pose.headOffsetX;
      const headInletY = peiSurfaceY + pose.gantryHeightY + 0.122;
      _filamentPts[0].set(-0.088, spoolArmY - 0.016, spoolArmZ + 0.083);
      _filamentPts[1].set(-0.082, 0.448, 0.026);
      _filamentPts[2].set(-0.052, 0.413, 0.016);
      _filamentPts[3].set(headWorldX * 0.55 - 0.012, (0.413 + headInletY) * 0.5 + 0.022, 0.019);
      _filamentPts[4].set(headWorldX, headInletY, nzZ);

      const nextTube = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(_filamentPts),
        16,
        0.0014,
        6,
        false,
      );
      filamentTubeMesh.geometry.dispose();
      filamentTubeMesh.geometry = nextTube;
    }

    // 6. RGB status bar & filament color sync + xLCD redraw (~5Hz or immediate on user click)
    rgbLedBarMat.color.set(simState.rgbStatusHex);
    rgbLedBarMat.emissive.set(simState.rgbStatusHex);
    activeFilamentMat.color.set(PRUSA_FILAMENT_SPECS[simState.filamentId].colorHex);

    if (xlcdSurface && (forceLcd || elapsed - lastLcdRedrawSec >= 0.22)) {
      lastLcdRedrawSec = elapsed;
      drawXlcdScreen(
        xlcdSurface.ctx,
        xlcdSurface.canvas.width,
        xlcdSurface.canvas.height,
        simState,
        pose.currentLayer,
        activeModelSpec.totalLayers,
      );
      xlcdSurface.tex.needsUpdate = true;
    }
  };

  const refreshPeiSheetSurface = () => {
    const sheetSpec = PRUSA_PEI_SHEETS[simState.peiSheetId];
    peiSheetMat.roughness = sheetSpec.roughness;
    peiSheetMat.metalness = sheetSpec.metalness;
    const nextTex = createMk52PeiGridTexture(
      sheetSpec.baseHex,
      simState.peiSheetId === 'textured_gold' ? '#fef3c7' : '#cbd5e1',
    );
    if (nextTex) {
      disposables.push(nextTex);
      peiSheetMat.map = nextTex;
      peiSheetMat.needsUpdate = true;
    }
  };

  syncVisualState(0, true);

  // =========================================================================
  // INTERACTIVE BRIDGE (HUD + 3D xLCD CLICK-WHEEL / TOUCHSCREEN / PEI SHEET)
  // =========================================================================
  const buildSnapshot = (): PrusaMk4sOverlaySnapshot => {
    const fil = PRUSA_FILAMENT_SPECS[simState.filamentId];
    const model = getPrusaModelSpec(simState.modelId);
    const sheet = PRUSA_PEI_SHEETS[simState.peiSheetId];
    return {
      kind: 'prusa_mk4s',
      printerName: recipe.name || 'Original Prusa MK4S',
      mode: simState.mode,
      filamentId: simState.filamentId,
      filamentLabel: fil.label,
      filamentColorHex: fil.colorHex,
      modelId: simState.modelId,
      modelLabel: model.label,
      gcodeFile: model.gcodeFile,
      peiSheetLabel: sheet.shortLabel,
      printProgressPct: Math.round(simState.printProgress01 * 100),
      currentLayer: lastPose.currentLayer,
      totalLayers: model.totalLayers,
      estMinutesMk4s: model.estMinutesMk4s,
      speedMultiplier: simState.speedMultiplier,
      nozzleTempC: Math.round(simState.nozzleTempC),
      nozzleTargetC: simState.nozzleTargetC,
      bedTempC: Math.round(simState.bedTempC),
      bedTargetC: simState.bedTargetC,
      fan360Pct: simState.fan360Pct,
      chtFlowMm3s: simState.chtFlowMm3s,
      probePointDisplay:
        simState.mode === 'probing_loadcell'
          ? `${simState.probeIndex + 1} / ${PRUSA_MK4S_SPECS.loadcellTotalPoints}`
          : '25 / 25 PASS',
      loadcellForceGrams: simState.loadcellForceGrams,
      spoolRemainingPct: Math.round(simState.spoolRemainingPct),
      rgbStatusHex: simState.rgbStatusHex,
      rgbStatusLabel: simState.rgbStatusLabel,
      lastEvent: simState.lastEvent,
    };
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: buildSnapshot,
    dispatchAction: (action: string, payload?: string) => {
      const prevSheet = simState.peiSheetId;
      const res = dispatchPrusaMk4sAction(simState, action, payload);
      simState = res.next;
      if (simState.peiSheetId !== prevSheet) {
        refreshPeiSheetSurface();
      }
      syncVisualState(lastLcdRedrawSec + 0.3, true);
      return { toast: res.toast };
    },
    handlePointerHit: (hit: THREE.Intersection) => {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        const ctrl = cur.userData?.prusaControl as string | undefined;
        if (ctrl === 'knob_toggle_pause') {
          const res = dispatchPrusaMk4sAction(simState, 'toggle_pause');
          simState = res.next;
          syncVisualState(lastLcdRedrawSec + 0.3, true);
          return { handled: true, toast: `xLCD Click-Wheel: ${res.toast}` };
        }
        if (ctrl === 'screen_cycle_model') {
          const res = dispatchPrusaMk4sAction(simState, 'cycle_model');
          simState = res.next;
          syncVisualState(lastLcdRedrawSec + 0.3, true);
          return { handled: true, toast: `xLCD Touch: ${res.toast}` };
        }
        if (ctrl === 'sheet_flex_pop') {
          const res = dispatchPrusaMk4sAction(simState, 'flex_pop_sheet');
          simState = res.next;
          syncVisualState(lastLcdRedrawSec + 0.3, true);
          return { handled: true, toast: res.toast };
        }
        cur = cur.parent;
      }
      return { handled: false };
    },
  };

  // =========================================================================
  // MECHANICAL PART SOCKETS & VRM HUMAN ERGONOMIC ANCHORS
  // =========================================================================
  const partSockets: PartSocket[] = [
    {
      id: 'mk4s_right_spool_spindle',
      socketId: 'prusament_spool_holder',
      role: 'receptacle',
      label: 'Right T-Bar Spool Spindle (Ø30mm)',
      protocol: 'Prusa MK4S T-Bar Spool Spindle (Ø30–52mm)',
      position: [0.095, spoolArmY, spoolArmZ],
      axis: [1, 0, 0],
      rotationEuler: [0, Math.PI / 2, 0],
      connectsToId: 'maker_prusament_spool_v1',
      interfaceSpec: {
        shaftDiameterM: 0.03,
        boreDiameterM: 0.052,
        clearanceM: 0.004,
      },
    },
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'mk4s_xlcd_dial_poke',
      role: 'interact_point',
      label: 'xLCD Touch & Click-Wheel',
      position: [0.052, 0.05, 0.262],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'mk4s_z_arch_carry_l',
      role: 'hand_grip_l',
      label: 'Left Z-Arch Carry Handle',
      position: [-0.155, 0.382, zArchPlaneZ],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'mk4s_z_arch_carry_r',
      role: 'hand_grip_r',
      label: 'Right Z-Arch Carry Handle',
      position: [0.155, 0.382, zArchPlaneZ],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'mk4s_nozzle_sightline',
      role: 'look_target',
      label: 'Nextruder CHT First-Layer Sightline',
      position: [0, peiSurfaceY + 0.025, bedCenterZ0],
      rotationEuler: [0, 0, 0],
    },
  ];

  return {
    root,
    interactiveBridge,
    partSockets,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, elapsed, explodeM) => {
      if (dt > 0) {
        simState = stepPrusaMk4sSim(simState, dt);
      }
      syncVisualState(elapsed, false);

      // 4-tier exploded anatomy along clean non-colliding vectors
      tierBase.position.set(0, 0, 0);
      tierBed.position.set(0, explodeM * 0.22, explodeM * 0.38);
      tierZArch.position.set(0, explodeM * 0.48, -explodeM * 0.16);
      tierNextruder.position.set(0, explodeM * 0.78, explodeM * 0.26);
    },
    dispose: () => {
      filamentTubeMesh.geometry.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
