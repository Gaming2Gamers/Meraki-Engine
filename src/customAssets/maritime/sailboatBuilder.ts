import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { WalkableZone } from '../../physics/walkableSurface';
import { ProceduralRecipe } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createCrownedYachtRoofGeometry,
} from '../../utils/chamferGeometry';
import {
  clamp,
  createPlankWoodTexture,
  ensureOutwardWinding,
  groundGroupToZero,
  lerp,
  safeMergeGeos,
} from './maritimeShared';

interface SailHullModel {
  length: number;
  beam: number;
  depth: number;
  wallThick: number;
  zAt: (s: number) => number;
  halfWidthAt: (s: number) => number;
  sheerYAt: (s: number) => number;
  keelYAt: (s: number) => number;
  innerHalfWidthAtY: (s: number, y: number) => number;
}

function makeSailHullModel(
  length: number,
  beam: number,
  depth: number,
  wallThick: number,
  sternWidth: number,
  bowSharp: number,
  deadrise: number,
): SailHullModel {
  const halfWidthAt = (s: number): number => {
    const sc = clamp(s, 0, 1);
    if (sc < 0.44) {
      return beam * 0.5 * lerp(sternWidth, 1.0, Math.sin((sc / 0.44) * Math.PI * 0.5));
    }
    const t = (sc - 0.44) / 0.56;
    return beam * 0.5 * Math.pow(Math.max(0, 1 - Math.pow(t, bowSharp)), 0.76);
  };
  const sheerYAt = (s: number): number => {
    const sc = clamp(s, 0, 1);
    return (
      depth +
      Math.pow(Math.max(0, 1 - sc * 2.2), 2) * depth * 0.11 +
      Math.pow(Math.max(0, (sc - 0.42) / 0.58), 1.85) * depth * 0.34
    );
  };
  const keelYAt = (s: number): number => {
    const sc = clamp(s, 0, 1);
    return (
      Math.pow(Math.max(0, (sc - 0.66) / 0.34), 1.95) * depth * 0.4 +
      Math.pow(Math.max(0, (0.24 - sc) / 0.24), 1.85) * depth * 0.13
    );
  };
  const innerHalfWidthAtY = (s: number, y: number): number => {
    const hw = Math.max(0.015, halfWidthAt(s));
    const innerHw = Math.max(0.008, hw - wallThick);
    const sheerY = sheerYAt(s);
    const innerKeel = keelYAt(s) + wallThick * 1.15;
    if (y <= innerKeel) return 0;
    const frac = clamp((y - innerKeel) / Math.max(0.04, sheerY - innerKeel), 0, 1);
    const au = Math.pow(frac, 1 / (deadrise * 1.05));
    return au * innerHw * Math.pow(Math.max(0.001, au), 0.06);
  };
  return {
    length,
    beam,
    depth,
    wallThick,
    zAt: (s: number) => (clamp(s, 0, 1) - 0.5) * length,
    halfWidthAt,
    sheerYAt,
    keelYAt,
    innerHalfWidthAtY,
  };
}

/**
 * Deterministic procedural woven Dacron sailcloth canvas texture with horizontal broadseam
 * panels, faint ripstop weave, and reinforced corner patches (head, tack, clew).
 */
function createSailclothTexture(
  baseHex: string,
  seamHex: string,
  seed: number,
  isDarkCarbon = false,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Base cream/off-white woven Dacron fill with subtle top-to-bottom warm light gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(0.55, isDarkCarbon ? '#232934' : '#f7f1e6');
  grad.addColorStop(1, isDarkCarbon ? '#191e27' : '#eee5d5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle deterministic Dacron cloth weave / ripstop micro-grid
  ctx.strokeStyle = isDarkCarbon ? 'rgba(255,255,255,0.04)' : 'rgba(130,115,96,0.055)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }

  // Horizontal stitched sailcloth broadseams (7 crisp panels)
  const panels = 7;
  for (let p = 1; p < panels; p++) {
    const py = Math.round((p / panels) * h);
    // Subtle translucent panel shade variation
    const toneDelta = (hash01(p * 17 + 3, seed) - 0.5) * 0.035;
    ctx.fillStyle =
      toneDelta > 0
        ? `rgba(255,250,242,${Math.abs(toneDelta).toFixed(3)})`
        : `rgba(110,94,76,${Math.abs(toneDelta).toFixed(3)})`;
    ctx.fillRect(0, py, w, Math.ceil(h / panels));

    // Double-stitched seam band
    ctx.fillStyle = isDarkCarbon ? 'rgba(255,255,255,0.08)' : 'rgba(135,118,98,0.18)';
    ctx.fillRect(0, py - 2, w, 4);
    ctx.strokeStyle = seamHex;
    ctx.globalAlpha = isDarkCarbon ? 0.25 : 0.32;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Radial reinforced corner patches (tack at bottom-left, clew at bottom-right, head at top-left)
  const drawPatch = (cx: number, cy: number, r: number) => {
    const rg = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    rg.addColorStop(0, isDarkCarbon ? 'rgba(10,12,16,0.55)' : 'rgba(175,160,140,0.34)');
    rg.addColorStop(0.75, isDarkCarbon ? 'rgba(20,24,30,0.3)' : 'rgba(185,170,150,0.18)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawPatch(0, h, 88);
  drawPatch(w, h, 96);
  drawPatch(0, 0, 72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Classic yacht teak-and-holly striped cabin sole floorboards (warm teak planks separated by
 * narrow cream maple/holly pinstripes, matching the companionway interior reference photo).
 */
function createTeakHollySoleTexture(seed: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#6f3e1b';
  ctx.fillRect(0, 0, w, h);

  const stripes = 14;
  const step = w / stripes;
  for (let i = 0; i < stripes; i++) {
    const x = i * step;
    const tone = Math.round((hash01(i * 19 + 5, seed) - 0.5) * 18);
    ctx.fillStyle = `rgb(${112 + tone}, ${62 + Math.round(tone * 0.6)}, ${28 + Math.round(tone * 0.35)})`;
    ctx.fillRect(x, 0, step - 2.6, h);
    // Crisp cream holly inlay pinstripe
    ctx.fillStyle = '#e7d8b5';
    ctx.fillRect(x + step - 2.6, 0, 2.2, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 2.2);
  tex.anisotropy = 4;
  return tex;
}

function buildWatertightHull(h: SailHullModel, deadrise: number): THREE.BufferGeometry {
  const stations = 28;
  const profPts = 15;
  const ringPts = profPts * 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= stations; i++) {
    const s = i / stations;
    const z = h.zAt(s);
    const hw = Math.max(0.014, h.halfWidthAt(s));
    const sheerY = h.sheerYAt(s);
    const keelY = h.keelYAt(s);
    const spanY = Math.max(0.08, sheerY - keelY);

    for (let j = 0; j < profPts; j++) {
      const u = (j / (profPts - 1)) * 2 - 1;
      const au = Math.abs(u);
      positions.push(
        u * hw * Math.pow(Math.max(0.0001, au), 0.06),
        keelY + spanY * Math.pow(au, deadrise),
        z,
      );
      uvs.push(s * 2.5, (u + 1) * 0.5);
    }
    const innerHw = Math.max(0.008, hw - h.wallThick);
    const innerKeel = keelY + h.wallThick * 1.15;
    const innerSpan = Math.max(0.04, sheerY - innerKeel);
    for (let j = profPts - 1; j >= 0; j--) {
      const u = (j / (profPts - 1)) * 2 - 1;
      const au = Math.abs(u);
      positions.push(
        u * innerHw * Math.pow(Math.max(0.0001, au), 0.06),
        innerKeel + innerSpan * Math.pow(au, deadrise * 1.05),
        z,
      );
      uvs.push(s * 2.5, (u + 1) * 0.5);
    }
  }
  for (let i = 0; i < stations; i++) {
    const r0 = i * ringPts;
    const r1 = (i + 1) * ringPts;
    for (let j = 0; j < ringPts; j++) {
      const jn = (j + 1) % ringPts;
      indices.push(r0 + j, r1 + j, r0 + jn, r0 + jn, r1 + j, r1 + jn);
    }
  }
  for (let j = 0; j < profPts - 1; j++) {
    indices.push(j, j + 1, ringPts - 1 - j, j + 1, ringPts - 2 - j, ringPts - 1 - j);
  }
  const bowOff = stations * ringPts;
  for (let j = 0; j < profPts - 1; j++) {
    indices.push(
      bowOff + j,
      bowOff + ringPts - 1 - j,
      bowOff + j + 1,
      bowOff + j + 1,
      bowOff + ringPts - 1 - j,
      bowOff + ringPts - 2 - j,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return ensureOutwardWinding(geo);
}

/**
 * Builds a sleek exterior antifouling bottom-paint band hugging the lower hull waterline
 * so the coastal sloop matches the reference yacht's crisp navy lower hull + white topsides.
 * Outward-wound so exterior normals face away from the hull cleanly.
 */
function buildAntifoulingBottomBand(
  h: SailHullModel,
  deadrise: number,
  maxU = 0.66,
): THREE.BufferGeometry {
  const stations = 26;
  const profPts = 15;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= stations; i++) {
    const s = i / stations;
    const z = h.zAt(s);
    const hw = Math.max(0.015, h.halfWidthAt(s)) + 0.012;
    const sheerY = h.sheerYAt(s);
    const keelY = h.keelYAt(s) - 0.008;
    const spanY = Math.max(0.08, sheerY - keelY);

    for (let j = 0; j < profPts; j++) {
      const u = lerp(-maxU, maxU, j / (profPts - 1));
      const au = Math.abs(u);
      positions.push(
        u * hw * Math.pow(Math.max(0.0001, au), 0.06),
        keelY + spanY * Math.pow(au, deadrise),
        z,
      );
      uvs.push(s, j / (profPts - 1));
    }
  }
  for (let i = 0; i < stations; i++) {
    const r0 = i * profPts;
    const r1 = (i + 1) * profPts;
    for (let j = 0; j < profPts - 1; j++) {
      // Outward-facing winding matching exterior surface normal away from hull centerline
      indices.push(r0 + j, r0 + j + 1, r1 + j, r0 + j + 1, r1 + j + 1, r1 + j);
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
 * Builds a hull-hugging curved cockpit coaming or seat rail following the tapering hull interior
 * so coamings never poke outside the stern hull sheer.
 */
function buildCurvedCockpitStrip(
  h: SailHullModel,
  sx: -1 | 1,
  sStart: number,
  sEnd: number,
  yBottom: number,
  height: number,
  radialInsetOuter: number,
  width: number,
): THREE.BufferGeometry {
  const segs = 12;
  const outerPts: Array<[number, number]> = [];
  const innerPts: Array<[number, number]> = [];
  for (let i = 0; i <= segs; i++) {
    const s = lerp(sStart, sEnd, i / segs);
    const z = h.zAt(s);
    const innerHull = Math.max(0.14, h.innerHalfWidthAtY(s, yBottom + height * 0.5));
    const xOut = sx * Math.max(0.08, innerHull - radialInsetOuter);
    const xIn = sx * Math.max(0.04, innerHull - radialInsetOuter - width);
    outerPts.push([xOut, -z]);
    innerPts.push([xIn, -z]);
  }
  const shape = new THREE.Shape();
  if (sx > 0) {
    shape.moveTo(innerPts[0][0], innerPts[0][1]);
    for (let i = 1; i < innerPts.length; i++) shape.lineTo(innerPts[i][0], innerPts[i][1]);
    for (let i = outerPts.length - 1; i >= 0; i--) shape.lineTo(outerPts[i][0], outerPts[i][1]);
  } else {
    shape.moveTo(outerPts[0][0], outerPts[0][1]);
    for (let i = 1; i < outerPts.length; i++) shape.lineTo(outerPts[i][0], outerPts[i][1]);
    for (let i = innerPts.length - 1; i >= 0; i--) shape.lineTo(innerPts[i][0], innerPts[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBottom, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Positive-determinant swept hydrodynamic fin keel extruded cleanly from side profile.
 */
function buildSweptFinKeel(rootChord: number, tipChord: number, depth: number, thickness: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-rootChord * 0.5, 0);
  s.lineTo(rootChord * 0.5, 0);
  s.lineTo(tipChord * 0.42, -depth);
  s.lineTo(-tipChord * 0.58, -depth);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildSolidTransom(h: SailHullModel, deadrise: number, thickness: number): THREE.BufferGeometry {
  const s = 0.008;
  const hw = h.halfWidthAt(s);
  const sheerY = h.sheerYAt(s);
  const keelY = h.keelYAt(s);
  const spanY = sheerY - keelY;
  const shape = new THREE.Shape();
  const segs = 20;
  for (let j = 0; j <= segs; j++) {
    const u = (j / segs) * 2 - 1;
    const au = Math.abs(u);
    const x = u * (hw - 0.004) * Math.pow(Math.max(0.0001, au), 0.06);
    const y = keelY + 0.004 + spanY * Math.pow(au, deadrise);
    if (j === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -h.length * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function buildFittedDeck(
  h: SailHullModel,
  s0: number,
  s1: number,
  yTop: number,
  thickness: number,
  inset = 0.012,
): THREE.BufferGeometry {
  const segs = 16;
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];
  for (let i = 0; i <= segs; i++) {
    const s = lerp(s0, s1, i / segs);
    const hw = Math.max(0.02, h.innerHalfWidthAtY(s, yTop - thickness * 0.5) + inset);
    const z = h.zAt(s);
    right.push([hw, -z]);
    left.push([-hw, -z]);
  }
  const shape = new THREE.Shape();
  shape.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < left.length; i++) shape.lineTo(left[i][0], left[i][1]);
  for (let i = right.length - 1; i >= 0; i--) shape.lineTo(right[i][0], right[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yTop - thickness, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds port or starboard teak side walkway deck strictly OUTSIDE `innerBoundX`
 * so the central cabin well & companionway stairway remain 100% open with zero blocking slab!
 */
function buildSideWalkwayDeck(
  h: SailHullModel,
  sx: -1 | 1,
  s0: number,
  s1: number,
  yTop: number,
  thickness: number,
  innerBoundX: number,
  inset = 0.008,
): THREE.BufferGeometry {
  const segs = 14;
  const outerPts: Array<[number, number]> = [];
  const innerPts: Array<[number, number]> = [];
  for (let i = 0; i <= segs; i++) {
    const s = lerp(s0, s1, i / segs);
    const z = h.zAt(s);
    const hullHw = Math.max(innerBoundX + 0.03, h.innerHalfWidthAtY(s, yTop - thickness * 0.5) + inset);
    outerPts.push([sx * hullHw, -z]);
    innerPts.push([sx * innerBoundX, -z]);
  }
  const shape = new THREE.Shape();
  if (sx > 0) {
    shape.moveTo(innerPts[0][0], innerPts[0][1]);
    for (let i = 1; i < innerPts.length; i++) shape.lineTo(innerPts[i][0], innerPts[i][1]);
    for (let i = outerPts.length - 1; i >= 0; i--) shape.lineTo(outerPts[i][0], outerPts[i][1]);
  } else {
    shape.moveTo(outerPts[0][0], outerPts[0][1]);
    for (let i = 1; i < outerPts.length; i++) shape.lineTo(outerPts[i][0], outerPts[i][1]);
    for (let i = innerPts.length - 1; i >= 0; i--) shape.lineTo(innerPts[i][0], innerPts[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yTop - thickness, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a hull-hugging interior cabinet or settee base whose outer profile tapers inward
 * along the curved lower hull bilge so zero interior wood ever pokes outside the hull skin!
 */
function buildHullFittedCabinet(
  h: SailHullModel,
  sx: -1 | 1,
  zMin: number,
  zMax: number,
  yBot: number,
  yTop: number,
  innerAbsX: number,
  maxOuterAbsX: number,
): THREE.BufferGeometry {
  const sMin = clamp(zMin / h.length + 0.5, 0.05, 0.95);
  const sMax = clamp(zMax / h.length + 0.5, 0.05, 0.95);
  const safeOuter = (y: number): number => {
    const w0 = h.innerHalfWidthAtY(sMin, y);
    const wMid = h.innerHalfWidthAtY((sMin + sMax) * 0.5, y);
    const w1 = h.innerHalfWidthAtY(sMax, y);
    return clamp(Math.min(w0, wMid, w1) - 0.04, innerAbsX + 0.06, maxOuterAbsX);
  };
  const yMid = lerp(yBot, yTop, 0.5);
  const oBot = safeOuter(yBot);
  const oMid = safeOuter(yMid);
  const oTop = safeOuter(yTop);

  const shape = new THREE.Shape();
  if (sx > 0) {
    shape.moveTo(innerAbsX, yBot);
    shape.lineTo(oBot, yBot);
    shape.lineTo(oMid, yMid);
    shape.lineTo(oTop, yTop);
    shape.lineTo(innerAbsX, yTop);
  } else {
    shape.moveTo(-oBot, yBot);
    shape.lineTo(-innerAbsX, yBot);
    shape.lineTo(-innerAbsX, yTop);
    shape.lineTo(-oTop, yTop);
    shape.lineTo(-oMid, yMid);
  }
  shape.closePath();
  const lenZ = Math.max(0.05, zMax - zMin);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: lenZ, bevelEnabled: false });
  geo.translate(0, 0, zMin);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a hull-contoured interior transverse bulkhead wall (follows curved inner V-hull
 * below deck and rises cleanly to cabin ceiling with zero exterior poke-through).
 */
function buildHullFittedBulkhead(
  h: SailHullModel,
  zPos: number,
  yBot: number,
  yDeck: number,
  yTop: number,
  cabinHalfW: number,
  thickness: number,
): THREE.BufferGeometry {
  const s = clamp(zPos / h.length + 0.5, 0.05, 0.95);
  const steps = 6;
  const rightPts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const y = lerp(yBot, yDeck, i / steps);
    const hw = clamp(h.innerHalfWidthAtY(s, y) - 0.035, 0.12, cabinHalfW - 0.05);
    rightPts.push([hw, y]);
  }
  rightPts.push([cabinHalfW - 0.05, yTop]);

  const shape = new THREE.Shape();
  shape.moveTo(-rightPts[0][0], rightPts[0][1]);
  for (let i = 0; i < rightPts.length; i++) shape.lineTo(rightPts[i][0], rightPts[i][1]);
  for (let i = rightPts.length - 1; i >= 0; i--) shape.lineTo(-rightPts[i][0], rightPts[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, zPos - thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Exact coaxial rigging wire connecting 3D point A to point B (stays, shrouds, halyards, sheets).
 */
function buildWireGeo(a: THREE.Vector3, b: THREE.Vector3, radius: number): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.005, dir.length());
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize(),
  );
  geo.applyQuaternion(quat);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  geo.translate(mid.x, mid.y, mid.z);
  return geo;
}

/**
 * Builds a high-craft parametric billowing Bermudan mainsail (luff along +Y at z=0, foot along -Z)
 * with smooth airfoil camber peaking at 36% chord, parabolic roach curve, clean 0..1 Dacron UVs,
 * and matching 3D horizontal batten pocket ribs!
 */
function buildBattenedMainsail(
  footLen: number,
  luffH: number,
  bellyDepth: number,
  squareTopRatio = 0.045,
  battenFracs: number[] = [0.22, 0.44, 0.66, 0.84],
): { sailGeo: THREE.BufferGeometry; battenGeo: THREE.BufferGeometry | null } {
  const cols = 16;
  const rows = 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const chordAtV = (v: number): number => {
    const baseChord = lerp(footLen, footLen * squareTopRatio, v);
    // Graceful cruising roach fullness along mid-leech
    const roach = Math.sin(v * Math.PI) * footLen * 0.095;
    return Math.max(0.03, baseChord + roach);
  };

  const samplePoint = (u: number, v: number): THREE.Vector3 => {
    const chord = chordAtV(v);
    const z = -u * chord;
    const y = v * luffH;
    // Authentic yacht foil camber peaking near 36% chord, tapering gently to boom & head
    const uFoil = Math.sin(Math.pow(u, 0.78) * Math.PI);
    const vEnvelope = Math.sin(clamp(v * 0.92 + 0.06, 0, 1) * Math.PI);
    const x = uFoil * vEnvelope * bellyDepth;
    return new THREE.Vector3(x, y, z);
  };

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const pt = samplePoint(u, v);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, 1 - v);
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  sailGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  sailGeo.setIndex(indices);
  sailGeo.computeVertexNormals();

  // Build crisp 3D horizontal batten pockets following the exact cambered airfoil contour!
  const battenGeos: THREE.BufferGeometry[] = [];
  for (const vFrac of battenFracs) {
    const pts: THREE.Vector3[] = [];
    const uStart = vFrac > 0.6 ? 0.06 : 0.34; // Full upper battens + leech battens like photo!
    for (let k = 0; k <= 10; k++) {
      const u = lerp(uStart, 0.985, k / 10);
      pts.push(samplePoint(u, vFrac));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    battenGeos.push(new THREE.TubeGeometry(curve, 12, 0.011, 5, false));
  }

  return {
    sailGeo,
    battenGeo: safeMergeGeos(battenGeos),
  };
}

/**
 * Builds a true forestay-attached Bermudan jib / headsail spanning exact 3D points:
 *   tack (at bow stemhead), head (at masthead forestay toggle), and clew (aft toward mast/deck)
 * with wind-filled airfoil belly matching the photo's classic twin-sail sloop silhouette!
 */
function buildForestayJibSail(
  tackPos: THREE.Vector3,
  headPos: THREE.Vector3,
  clewPos: THREE.Vector3,
  bellyDepth: number,
): THREE.BufferGeometry {
  const cols = 14;
  const rows = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const luffPt = new THREE.Vector3();
  const leechPt = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 = foot (tack->clew), 1 = head
    luffPt.lerpVectors(tackPos, headPos, v);
    leechPt.lerpVectors(clewPos, headPos, v);
    // Slight inward hollow along jib leech for crisp cruising silhouette
    const hollow = Math.sin(v * Math.PI) * 0.06;
    leechPt.lerp(luffPt, hollow);

    for (let c = 0; c <= cols; c++) {
      const u = c / cols; // 0 = forestay luff, 1 = leech
      pt.lerpVectors(luffPt, leechPt, u);
      const uFoil = Math.sin(Math.pow(u, 0.76) * Math.PI);
      const vEnvelope = Math.sin(clamp(v * 0.9 + 0.08, 0, 1) * Math.PI);
      pt.x += uFoil * vEnvelope * bellyDepth;
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, 1 - v);
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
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
 * Positive-determinant hollow sculpted trunk cabin side wall with TWO TRUE window cutout holes
 * (`shape.holes`) so you can see right into the furnished below-deck cabin interior from outside.
 */
function buildHollowCabinSideWall(
  cabinLen: number,
  cabinH: number,
  wallThick: number,
  winW: number,
  winH: number,
  winYLocal: number,
  winLocalZs: [number, number],
): THREE.BufferGeometry {
  const halfL = cabinLen * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-halfL, 0);
  s.lineTo(halfL, 0);
  s.lineTo(halfL - cabinLen * 0.14, cabinH * 0.92);
  s.quadraticCurveTo(halfL - cabinLen * 0.18, cabinH, halfL - cabinLen * 0.28, cabinH);
  s.lineTo(-halfL + 0.06, cabinH * 0.99);
  s.quadraticCurveTo(-halfL, cabinH * 0.98, -halfL, cabinH * 0.9);
  s.closePath();

  // Cut two true CW rectangular portlight window apertures through the cabin side wall
  for (const wz of winLocalZs) {
    const hole = new THREE.Path();
    const z0 = wz - winW * 0.5;
    const z1 = wz + winW * 0.5;
    const y0 = winYLocal - winH * 0.5;
    const y1 = winYLocal + winH * 0.5;
    hole.moveTo(z0, y0);
    hole.lineTo(z0, y1);
    hole.lineTo(z1, y1);
    hole.lineTo(z1, y0);
    hole.closePath();
    s.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: wallThick,
    bevelEnabled: false,
    curveSegments: 8,
  });
  geo.translate(0, 0, -wallThick * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single merged bronze/brass self-tailing sheet winch with CNC-chamfered rims.
 */
function buildCockpitWinchGeo(x: number, y: number, z: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = createChamferedCylinderGeometry(0.056, 0.072, 0.032, 16, 0.004);
  base.translate(x, y + 0.016, z);
  parts.push(base);

  const drum = createChamferedCylinderGeometry(0.044, 0.048, 0.085, 16, 0.004);
  drum.translate(x, y + 0.074, z);
  parts.push(drum);

  const crown = createChamferedCylinderGeometry(0.06, 0.048, 0.026, 16, 0.004);
  crown.translate(x, y + 0.126, z);
  parts.push(crown);

  const cap = createChamferedCylinderGeometry(0.022, 0.022, 0.014, 12, 0.0025);
  cap.translate(x, y + 0.144, z);
  parts.push(cap);

  return safeMergeGeos(parts) ?? base;
}

export function buildSailboatAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'TallMastSailboat';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const gp = recipe.geometryParams;
  const archetype = Math.round(clamp(gp.archetype ?? 0, 0, 2)); // 0=Coastal Sloop, 1=Classic Schooner, 2=Racing Catamaran
  const lengthM = clamp(gp.lengthM ?? (archetype === 1 ? 6.4 : archetype === 2 ? 5.8 : 5.8), 4.0, 7.6);
  const mastScale = clamp(gp.mastScale ?? 1.0, 0.75, 1.35);
  const sailTrimDeg = clamp(gp.sailTrim ?? 12, 0, 55);
  const sailRad = THREE.MathUtils.degToRad(sailTrimDeg);
  const windLevel = clamp(gp.wind ?? 0.55, 0, 1);

  const hullColor = recipe.materialParams.baseColor;
  const accentColor = recipe.materialParams.accentColor;

  const woodTex =
    archetype === 1 ? createPlankWoodTexture(hullColor, '#3b2312', recipe.seed, 12) : null;
  if (woodTex) track(woodTex);
  const teakTex = createPlankWoodTexture('#b68149', '#3f2814', recipe.seed + 51, 18);
  if (teakTex) track(teakTex);
  const mahoganyTex = createPlankWoodTexture('#7c421c', '#2d1407', recipe.seed + 91, 12);
  if (mahoganyTex) track(mahoganyTex);
  const soleTex = createTeakHollySoleTexture(recipe.seed + 177);
  if (soleTex) track(soleTex);
  const sailTex = createSailclothTexture(
    archetype === 2 ? '#1f2530' : archetype === 1 ? '#f4ebd4' : '#fbf6ec',
    archetype === 2 ? '#475569' : '#9c8b76',
    recipe.seed + 131,
    archetype === 2,
  );
  if (sailTex) track(sailTex);

  const hullMat = track(
    new THREE.MeshPhysicalMaterial({
      color: archetype === 1 && woodTex ? '#ffffff' : hullColor,
      ...(woodTex ? { map: woodTex } : {}),
      roughness: archetype === 1 ? 0.34 : 0.14,
      metalness: archetype === 2 ? 0.16 : 0.04,
      clearcoat: archetype === 1 ? 0.68 : 0.95,
      clearcoatRoughness: 0.1,
    }),
  );
  const antifoulMat = track(
    new THREE.MeshPhysicalMaterial({
      color: archetype === 1 ? '#4a1b1b' : '#0f233c',
      roughness: 0.32,
      metalness: 0.08,
      clearcoat: 0.45,
    }),
  );
  const deckMat = track(
    new THREE.MeshPhysicalMaterial({
      color: teakTex ? '#ffffff' : '#b27d47',
      ...(teakTex ? { map: teakTex } : {}),
      roughness: 0.46,
      clearcoat: 0.28,
    }),
  );
  const soleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: soleTex ? '#ffffff' : '#6f3e1b',
      ...(soleTex ? { map: soleTex } : {}),
      roughness: 0.28,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
    }),
  );
  const cushionMat = track(
    new THREE.MeshStandardMaterial({ color: '#e9e2d4', roughness: 0.86, metalness: 0.0 }),
  );
  const cabinLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#fff6de',
      emissive: new THREE.Color('#ffca7a'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  const mahoganyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: mahoganyTex ? '#ffffff' : '#7b411c',
      ...(mahoganyTex ? { map: mahoganyTex } : {}),
      roughness: 0.24,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
    }),
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.24, metalness: 0.22 }),
  );
  const cabinMat = track(
    new THREE.MeshPhysicalMaterial({
      color: archetype === 1 ? '#6e4526' : '#f6f8fa',
      roughness: 0.2,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#172a3a',
      roughness: 0.06,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.44,
    }),
  );
  const frameMat = track(
    new THREE.MeshStandardMaterial({ color: '#1b2029', roughness: 0.42, metalness: 0.55 }),
  );
  const mastMat = track(
    new THREE.MeshStandardMaterial({
      color: archetype === 2 ? '#1a1e26' : archetype === 1 ? '#8c5a32' : '#d6dfe8',
      roughness: archetype === 1 ? 0.36 : 0.22,
      metalness: archetype === 1 ? 0.08 : 0.88,
    }),
  );
  const wireMat = track(
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.92 }),
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: '#d4a346', roughness: 0.22, metalness: 0.92 }),
  );
  const keelMat = track(
    new THREE.MeshStandardMaterial({ color: '#1a222d', roughness: 0.44, metalness: 0.72 }),
  );
  const battenMat = track(
    new THREE.MeshStandardMaterial({
      color: archetype === 2 ? '#334155' : '#cdc2b0',
      roughness: 0.55,
      metalness: 0.05,
    }),
  );
  const sailMat = track(
    new THREE.MeshPhysicalMaterial({
      color: sailTex ? '#ffffff' : archetype === 2 ? '#1f242e' : archetype === 1 ? '#f4ead2' : '#fbf6ec',
      ...(sailTex ? { map: sailTex } : {}),
      roughness: 0.68,
      metalness: archetype === 2 ? 0.12 : 0.01,
      sheen: 0.55,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(archetype === 2 ? '#94a3b8' : '#fff4db'),
      transmission: isSoftwareGl || archetype === 2 ? 0 : 0.14,
      thickness: isSoftwareGl ? 0 : 0.03,
      side: THREE.DoubleSide,
    }),
  );
  const jibMat = track(
    new THREE.MeshPhysicalMaterial({
      color:
        archetype === 2
          ? accentColor
          : sailTex
            ? '#ffffff'
            : '#fbf6ec',
      ...(archetype !== 2 && sailTex ? { map: sailTex } : {}),
      roughness: 0.66,
      sheen: 0.55,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color(archetype === 2 ? '#fed7aa' : '#fff3d6'),
      transmission: isSoftwareGl || archetype === 2 ? 0 : 0.16,
      thickness: isSoftwareGl ? 0 : 0.025,
      side: THREE.DoubleSide,
    }),
  );
  const trampMat = track(
    new THREE.MeshStandardMaterial({ color: '#212630', roughness: 0.9, side: THREE.DoubleSide }),
  );
  const pennantMat = track(
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.62, side: THREE.DoubleSide }),
  );

  const boatRig = new THREE.Group();
  boatRig.name = 'SailboatRig';
  root.add(boatRig);

  const hullGroup = new THREE.Group();
  hullGroup.name = 'HullAndKeel';
  const deckGroup = new THREE.Group();
  deckGroup.name = 'DeckAndCabin';
  const rigGroup = new THREE.Group();
  rigGroup.name = 'MastAndSails';
  boatRig.add(hullGroup, deckGroup, rigGroup);

  let deckTopY = 0.86;
  const mastBaseZ = archetype === 2 ? lengthM * 0.08 : archetype === 1 ? lengthM * 0.1 : lengthM * 0.125;
  const mainMastH = (archetype === 2 ? lengthM * 1.12 : lengthM * 1.06) * mastScale;
  const boomY = deckTopY + (archetype === 2 ? 0.62 : 0.84);
  const beamM = archetype === 2 ? 2.85 : archetype === 1 ? 2.18 : 2.16;

  const boomPivots: THREE.Group[] = [];
  let pennantMesh: THREE.Mesh | null = null;
  let helmWheel: THREE.Group | null = null;
  // Angle ~41° outboard (+X) & aft (-Z) over the open stern wake, completely clear of backstay, boom & shrouds
  const rodHolderAxisVec = new THREE.Vector3(0.52, 0.74, -0.425).normalize();
  const rodHolderTopLocal = new THREE.Vector3(0.74, 0.86, -lengthM * 0.41);

  function addFlushRodHolderMesh(
    targetGroup: THREE.Group,
    mountPos: THREE.Vector3,
    axisDir: THREE.Vector3,
  ): void {
    const holderGrp = new THREE.Group();
    holderGrp.name = 'GunwaleRodHolder';
    holderGrp.position.copy(mountPos);

    // Oval 316-stainless deck flange flush on cockpit gunwale coaming
    const flange = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.048, 0.052, 0.014, 16)),
      wireMat,
    );
    flange.scale.set(1.0, 1.0, 1.35);
    holderGrp.add(flange);

    // Angled stainless rod tube extending slightly above flange and recessed cleanly into coaming
    const tubePivot = new THREE.Group();
    tubePivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axisDir);
    const tube = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.025, 0.023, 0.24, 14)),
      wireMat,
    );
    tube.position.y = -0.075;
    tube.castShadow = true;
    tubePivot.add(tube);

    // Black protective gimbal liner ring at top mouth
    const liner = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.025, 0.0055, 8, 16)),
      keelMat,
    );
    liner.rotation.x = Math.PI * 0.5;
    liner.position.y = 0.044;
    tubePivot.add(liner);

    holderGrp.add(tubePivot);
    targetGroup.add(holderGrp);

    // Exact socket mouth position right at the top opening of the stainless tube
    rodHolderTopLocal.copy(mountPos).addScaledVector(axisDir, 0.044);
  }

  if (archetype === 2) {
    // ── RACING CATAMARAN (twin wave-piercing hulls + tramp net + rotating wing mast) ──
    const amaModel = makeSailHullModel(lengthM, 0.54, 0.62, 0.036, 0.68, 1.55, 1.45);
    deckTopY = 0.72;
    const amaSpread = 1.08;
    for (const sx of [-1, 1]) {
      const hGeo = track(buildWatertightHull(amaModel, 1.45));
      const hm = new THREE.Mesh(hGeo, hullMat);
      hm.position.x = sx * amaSpread;
      hm.castShadow = true;
      hm.receiveShadow = true;
      hullGroup.add(hm);

      const tr = new THREE.Mesh(track(buildSolidTransom(amaModel, 1.45, 0.05)), hullMat);
      tr.position.x = sx * amaSpread;
      hullGroup.add(tr);

      const dagger = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.045, 0.62, 0.28, 0.008, 1)),
        keelMat,
      );
      dagger.position.set(sx * amaSpread, -0.22, 0.15);
      hullGroup.add(dagger);
      const rud = new THREE.Mesh(
        track(createChamferedBoxGeometry(0.035, 0.58, 0.22, 0.007, 1)),
        keelMat,
      );
      rud.position.set(sx * amaSpread, 0.06, -lengthM * 0.52);
      hullGroup.add(rud);
    }

    for (const bz of [-lengthM * 0.26, lengthM * 0.2]) {
      const beamCyl = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.052, 0.052, amaSpread * 2 + 0.2, 12)),
        mastMat,
      );
      beamCyl.rotation.z = Math.PI * 0.5;
      beamCyl.position.set(0, 0.68, bz);
      beamCyl.castShadow = true;
      deckGroup.add(beamCyl);
    }
    const tramp = new THREE.Mesh(
      track(new THREE.PlaneGeometry(amaSpread * 1.92, lengthM * 0.45)),
      trampMat,
    );
    tramp.rotation.x = -Math.PI * 0.5;
    tramp.position.set(0, 0.72, -lengthM * 0.03);
    deckGroup.add(tramp);

    // Flush-mount stainless trolling rod holder on starboard aft hull gunwale
    addFlushRodHolderMesh(
      deckGroup,
      new THREE.Vector3(amaSpread + 0.14, 0.72, -lengthM * 0.3),
      rodHolderAxisVec,
    );

    const mastTopY = 0.7 + mainMastH;
    const wingMast = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.09, mainMastH, 0.24, 0.016, 2)),
      mastMat,
    );
    wingMast.position.set(0, 0.7 + mainMastH * 0.5, mastBaseZ);
    wingMast.castShadow = true;
    rigGroup.add(wingMast);

    const wireGeos: THREE.BufferGeometry[] = [];
    const bowTip = new THREE.Vector3(0, 0.72, lengthM * 0.48);
    wireGeos.push(buildWireGeo(new THREE.Vector3(0, mastTopY - 0.18, mastBaseZ), bowTip, 0.008));
    for (const sx of [-1, 1]) {
      wireGeos.push(
        buildWireGeo(
          new THREE.Vector3(0, mastTopY * 0.85, mastBaseZ),
          new THREE.Vector3(sx * amaSpread, 0.66, -lengthM * 0.12),
          0.008,
        ),
      );
    }
    const wMerged = safeMergeGeos(wireGeos);
    if (wMerged) rigGroup.add(new THREE.Mesh(track(wMerged), wireMat));

    const mainPivot = new THREE.Group();
    mainPivot.position.set(0, 0.7 + 0.62, mastBaseZ);
    const boomLen = lengthM * 0.48;
    const boom = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.038, boomLen, 10)), mastMat);
    boom.rotation.x = Math.PI * 0.5;
    boom.position.set(0, 0, -boomLen * 0.5);
    mainPivot.add(boom);

    const builtMain = buildBattenedMainsail(
      boomLen * 0.96,
      mainMastH * 0.84,
      0.22 + windLevel * 0.24,
      0.28,
    );
    const mainSail = new THREE.Mesh(track(builtMain.sailGeo), sailMat);
    mainSail.position.set(0, 0.04, 0);
    mainSail.castShadow = true;
    mainPivot.add(mainSail);
    if (builtMain.battenGeo) {
      const bat = new THREE.Mesh(track(builtMain.battenGeo), battenMat);
      bat.position.set(0, 0.04, 0);
      mainPivot.add(bat);
    }
    mainPivot.rotation.y = sailRad;
    rigGroup.add(mainPivot);
    boomPivots.push(mainPivot);

    // True forestay-attached racing jib
    const jibGeo = track(
      buildForestayJibSail(
        new THREE.Vector3(0, 0.8, lengthM * 0.46),
        new THREE.Vector3(0, mastTopY - 0.35, mastBaseZ + 0.08),
        new THREE.Vector3(Math.sin(sailRad * 0.8) * 0.42, 0.86, mastBaseZ + 0.14),
        0.16 + windLevel * 0.18,
      ),
    );
    const jibSail = new THREE.Mesh(jibGeo, jibMat);
    jibSail.castShadow = true;
    rigGroup.add(jibSail);

    const penGeo = track(new THREE.PlaneGeometry(0.55, 0.14));
    penGeo.translate(-0.28, 0, 0);
    penGeo.rotateY(Math.PI * 0.5);
    pennantMesh = new THREE.Mesh(penGeo, pennantMat);
    pennantMesh.position.set(0, mastTopY + 0.08, mastBaseZ);
    rigGroup.add(pennantMesh);
  } else {
    // ── MONOHULL: COASTAL CRUISING SLOOP (0 — Photo Match) OR CLASSIC DOUBLE-MAST SCHOONER (1) ──
    const depthM = archetype === 1 ? 0.9 : 0.84;
    const hullModel = makeSailHullModel(
      lengthM,
      beamM,
      depthM,
      0.052,
      archetype === 1 ? 0.56 : 0.64,
      archetype === 1 ? 1.65 : 1.72,
      1.52,
    );
    deckTopY = depthM * 0.95;

    // 1. Watertight Hull + Transom + Lower Navy Antifouling Boot-Stripe
    const hGeo = track(buildWatertightHull(hullModel, 1.52));
    const hm = new THREE.Mesh(hGeo, hullMat);
    hm.castShadow = true;
    hm.receiveShadow = true;
    hullGroup.add(hm);

    const trGeo = track(buildSolidTransom(hullModel, 1.52, 0.075));
    const tr = new THREE.Mesh(trGeo, hullMat);
    tr.castShadow = true;
    hullGroup.add(tr);

    const antifoulGeo = track(buildAntifoulingBottomBand(hullModel, 1.52, 0.66));
    const antifoulMesh = new THREE.Mesh(antifoulGeo, antifoulMat);
    antifoulMesh.receiveShadow = true;
    hullGroup.add(antifoulMesh);

    // Swept hydrodynamic fin keel + sleek torpedo lead bulb
    const keelDepth = archetype === 1 ? 0.74 : 0.84;
    const keelFinGeo = track(
      buildSweptFinKeel(lengthM * 0.25, lengthM * 0.16, keelDepth, 0.068),
    );
    const keelFin = new THREE.Mesh(keelFinGeo, keelMat);
    keelFin.position.set(0, 0.05, lengthM * 0.02);
    keelFin.castShadow = true;
    hullGroup.add(keelFin);

    const bulbGeo = track(new THREE.CylinderGeometry(0.072, 0.048, lengthM * 0.24, 14));
    bulbGeo.rotateX(Math.PI * 0.5);
    const bulb = new THREE.Mesh(bulbGeo, keelMat);
    bulb.position.set(0, -keelDepth + 0.05, lengthM * 0.01);
    bulb.castShadow = true;
    hullGroup.add(bulb);

    // Stern spade rudder + stainless rudder stock anchored cleanly into hull
    const rudderZ = -lengthM * 0.42;
    const rudder = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.048, 0.62, 0.3, 0.01, 2)),
      keelMat,
    );
    rudder.position.set(0, -0.18, rudderZ);
    rudder.castShadow = true;
    hullGroup.add(rudder);

    const rudderStockTop = hullModel.keelYAt(0.07) + 0.24;
    const rudderStockBot = -0.16;
    const rudderStockLen = rudderStockTop - rudderStockBot;
    const rudderStock = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.026, 0.026, rudderStockLen, 10)),
      wireMat,
    );
    rudderStock.position.set(0, rudderStockBot + rudderStockLen * 0.5, rudderZ + 0.04);
    hullGroup.add(rudderStock);

    // Signature royal-blue sheer cove stripe (hugging cleanly beneath the gunwale lip, matching photo!)
    const stripeGeos: THREE.BufferGeometry[] = [];
    const toeRailGeos: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const covePts: THREE.Vector3[] = [];
      const railPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 22; i++) {
        const s = i / 22;
        const z = hullModel.zAt(s);
        const keelY = hullModel.keelYAt(s);
        const sheerY = hullModel.sheerYAt(s);
        const hw = hullModel.halfWidthAt(s);
        covePts.push(new THREE.Vector3(sx * (hw * 0.992 + 0.004), lerp(keelY, sheerY, 0.85), z));
        railPts.push(new THREE.Vector3(sx * (hw - 0.015), sheerY + 0.032, z));
      }
      stripeGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(covePts), 28, 0.024, 6, false));
      toeRailGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 28, 0.034, 6, false));
    }
    const stMerged = safeMergeGeos(stripeGeos);
    if (stMerged) hullGroup.add(new THREE.Mesh(track(stMerged), accentMat));
    const cabinShellPreGeos: THREE.BufferGeometry[] = [...toeRailGeos];

    // 2. Laid Teak Foredeck (strictly ahead of cabin), Side Walkways (outside cabin walls -> 100% OPEN cabin well!) & Recessed Aft Cockpit Sole
    const sternDeckY = deckTopY - 0.14;
    const cabinLen = lengthM * 0.37;
    const cabinW = beamM * 0.64;
    const cabinHalfW = cabinW * 0.5;
    const cabinH = 0.64;
    const roofCrownH = 0.085;
    const roofEaveDrop = 0.032;
    const cabinCenterZ = lengthM * 0.085;
    const cabinBackZ = cabinCenterZ - cabinLen * 0.5;
    const cabinFrontZ = cabinCenterZ + cabinLen * 0.5;
    const sCabinBack = clamp(cabinBackZ / lengthM + 0.5, 0.25, 0.55);
    const sCabinFront = clamp(cabinFrontZ / lengthM + 0.5, 0.62, 0.88);
    const compHalfW = 0.37; // 0.74m wide open walk-in companionway doorway!
    const hatchCutoutLen = 0.62; // open sky headroom directly over companionway stairs while keeping full crowned roof!
    const cabinFloorY = 0.28; // teak-and-holly cabin sole fitted cleanly inside curved hull bilge!

    const teakDeckGeos: THREE.BufferGeometry[] = [
      // Solid foredeck strictly forward of the cabin nose bulkhead
      buildFittedDeck(hullModel, sCabinFront - 0.032, 0.99, deckTopY, 0.048, 0.008),
      // Port & starboard teak side walkways outside the cabin walls (zero deck slab across companionway!)
      buildSideWalkwayDeck(hullModel, -1, sCabinBack - 0.015, sCabinFront, deckTopY, 0.048, cabinHalfW - 0.03, 0.008),
      buildSideWalkwayDeck(hullModel, 1, sCabinBack - 0.015, sCabinFront, deckTopY, 0.048, cabinHalfW - 0.03, 0.008),
      // Recessed aft cockpit sole stopping cleanly right at the companionway threshold sill
      buildFittedDeck(hullModel, 0.012, sCabinBack + 0.004, sternDeckY, 0.044, 0.006),
    ];

    // Hull-hugging curved port & starboard cockpit coamings + teak cockpit seat benches (zero stern poke-through!)
    const coamGeos: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1] as const) {
      coamGeos.push(
        buildCurvedCockpitStrip(hullModel, sx, 0.025, sCabinBack + 0.008, sternDeckY, 0.18, 0.01, 0.095),
      );
      teakDeckGeos.push(
        buildCurvedCockpitStrip(hullModel, sx, 0.04, sCabinBack - 0.005, sternDeckY + 0.11, 0.042, 0.085, 0.23),
      );
    }
    const sternCap = createChamferedBoxGeometry(hullModel.halfWidthAt(0.02) * 1.84, 0.038, 0.08, 0.009, 1);
    sternCap.translate(0, hullModel.sheerYAt(0.02) + 0.022, -lengthM * 0.49);
    teakDeckGeos.push(sternCap);

    const coamMerged = safeMergeGeos(coamGeos);
    if (coamMerged) cabinShellPreGeos.push(coamMerged);
    const teakDeckMerged = safeMergeGeos(teakDeckGeos);
    if (teakDeckMerged) {
      const teakMesh = new THREE.Mesh(track(teakDeckMerged), deckMat);
      teakMesh.castShadow = true;
      teakMesh.receiveShadow = true;
      deckGroup.add(teakMesh);
    }

    // Flush-mount 316-stainless cockpit gunwale rod holder on open stern-quarter coaming (aft of sheet winch)
    const rodS = 0.08;
    const rodMountX = Math.max(0.35, hullModel.innerHalfWidthAtY(rodS, sternDeckY + 0.09) - 0.042);
    const rodMountY = sternDeckY + 0.182;
    const rodMountZ = hullModel.zAt(rodS);
    addFlushRodHolderMesh(
      deckGroup,
      new THREE.Vector3(rodMountX, rodMountY, rodMountZ),
      rodHolderAxisVec,
    );

    // 3. TRUE HOLLOW WALK-IN TRUNK CABIN WITH CROWNED FIBERGLASS COACHROOF + OPEN COMPANIONWAY + 3-STEP TEAK LADDER!
    const cabinWallThick = 0.044;
    const winW = cabinLen * 0.25;
    const winH = 0.165;
    const winYLocal = 0.26;
    const winLocalZs: [number, number] = [-cabinLen * 0.17, cabinLen * 0.15];

    const cabinShellGeos: THREE.BufferGeometry[] = [...cabinShellPreGeos];
    for (const sx of [-1, 1]) {
      const sideWall = buildHollowCabinSideWall(
        cabinLen,
        cabinH,
        cabinWallThick,
        winW,
        winH,
        winYLocal,
        winLocalZs,
      );
      sideWall.translate(sx * (cabinHalfW - cabinWallThick * 0.5), deckTopY - 0.02, cabinCenterZ);
      cabinShellGeos.push(sideWall);

      // Open aft cabin bulkhead cheeks framing the 0.74m central companionway doorway (chamfered vertical edge!)
      const cheekW = Math.max(0.08, cabinHalfW - compHalfW);
      const aftCheek = createChamferedBoxGeometry(cheekW, cabinH + 0.14, cabinWallThick, 0.008, 1);
      aftCheek.translate(
        sx * (compHalfW + cheekW * 0.5),
        sternDeckY + (cabinH + 0.14) * 0.5,
        cabinBackZ + cabinWallThick * 0.5,
      );
      cabinShellGeos.push(aftCheek);
    }

    // Sloped forward cabin windscreen / nose bulkhead with rounded chamfered shoulders
    const fwdSlopeLen = Math.hypot(cabinLen * 0.15, cabinH * 0.94);
    const fwdAngle = Math.atan2(cabinLen * 0.15, cabinH * 0.94);
    const fwdBulkhead = createChamferedBoxGeometry(cabinW, fwdSlopeLen, cabinWallThick, 0.012, 2);
    fwdBulkhead.rotateX(-fwdAngle);
    fwdBulkhead.translate(0, deckTopY + cabinH * 0.45, cabinFrontZ - cabinLen * 0.08);
    cabinShellGeos.push(fwdBulkhead);

    // CROWNED / CAMBERED MOLDED FIBERGLASS COACHROOF (smooth parabolic arch + rolled eaves + open aft hatchway!)
    const roofW = cabinW + 0.06;
    const roofHalfW = roofW * 0.5;
    const roofAftLocal = -cabinLen * 0.5 - 0.028; // sleek aft overhang matching yacht photo
    const roofFwdLocal = cabinLen * 0.5 - cabinLen * 0.165;
    const roofBaseY = deckTopY + cabinH - 0.005;
    // Exact evaluator matching createCrownedYachtRoofGeometry surface height so deck hardware seats 100% flush!
    const evalRoofTopY = (x: number, zLocal: number): number => {
      const u = clamp(x / Math.max(0.001, roofHalfW), -1, 1);
      const v = clamp((zLocal - roofAftLocal) / Math.max(0.001, roofFwdLocal - roofAftLocal), 0, 1);
      const arch = (1 - u * u) * roofCrownH;
      const edgeT = Math.max(0, (Math.abs(u) - 0.82) / 0.18);
      const rolledEave = -(edgeT * edgeT) * roofEaveDrop;
      const fwdTaper = -Math.pow(Math.max(0, v - 0.62) / 0.38, 1.8) * (roofCrownH * 0.55);
      return roofBaseY + arch + rolledEave + fwdTaper;
    };

    const crownedRoofGeo = createCrownedYachtRoofGeometry(
      roofW,
      roofAftLocal,
      roofFwdLocal,
      0.048,
      roofCrownH,
      roofEaveDrop,
      { halfW: compHalfW, zEnd: -cabinLen * 0.5 + hatchCutoutLen },
    );
    crownedRoofGeo.translate(0, roofBaseY, cabinCenterZ);
    cabinShellGeos.push(crownedRoofGeo);

    // Crowned fiberglass sliding hatch lid slid cleanly forward over the coachroof on its mahogany slide rails
    // (100% open companionway sky slot behind it — ZERO floating bridge bar across the doorway!)
    const railX = compHalfW + 0.024;
    const railRoofY = evalRoofTopY(railX, -cabinLen * 0.5 + hatchCutoutLen * 0.5);
    const slidingHatchGeo = createCrownedYachtRoofGeometry(
      compHalfW * 2 + 0.095,
      -cabinLen * 0.5 + hatchCutoutLen - 0.015,
      -cabinLen * 0.5 + hatchCutoutLen + 0.5,
      0.036,
      0.038,
      0.009,
    );
    slidingHatchGeo.translate(0, railRoofY + 0.042, cabinCenterZ);
    cabinShellGeos.push(slidingHatchGeo);

    const cabinShellMerged = safeMergeGeos(cabinShellGeos);
    if (cabinShellMerged) {
      const cabinShellMesh = new THREE.Mesh(track(cabinShellMerged), cabinMat);
      cabinShellMesh.castShadow = true;
      cabinShellMesh.receiveShadow = true;
      deckGroup.add(cabinShellMesh);
    }

    // Slim open perimeter black frames + translucent tinted marine glass panes inside the TRUE window cutouts!
    const winGlassGeos: THREE.BufferGeometry[] = [];
    const winFrameGeos: THREE.BufferGeometry[] = [];
    const winWorldY = deckTopY - 0.02 + winYLocal;
    for (const sx of [-1, 1]) {
      const faceX = sx * (cabinHalfW - cabinWallThick * 0.5);
      for (const wzLocal of winLocalZs) {
        const wz = cabinCenterZ + wzLocal;
        const barT = 0.018;
        const barD = cabinWallThick + 0.014;
        const topBar = createChamferedBoxGeometry(barD, barT, winW + barT * 2, 0.003, 1);
        topBar.translate(faceX, winWorldY + winH * 0.5 + barT * 0.5, wz);
        const botBar = createChamferedBoxGeometry(barD, barT, winW + barT * 2, 0.003, 1);
        botBar.translate(faceX, winWorldY - winH * 0.5 - barT * 0.5, wz);
        const aftBar = createChamferedBoxGeometry(barD, winH, barT, 0.003, 1);
        aftBar.translate(faceX, winWorldY, wz - winW * 0.5 - barT * 0.5);
        const fwdBar = createChamferedBoxGeometry(barD, winH, barT, 0.003, 1);
        fwdBar.translate(faceX, winWorldY, wz + winW * 0.5 + barT * 0.5);
        winFrameGeos.push(topBar, botBar, aftBar, fwdBar);

        const pane = new THREE.BoxGeometry(0.01, winH, winW);
        pane.translate(faceX, winWorldY, wz);
        winGlassGeos.push(pane);
      }
    }
    // Chamfered forward deck ventilation hatch on foredeck
    const fwdHatchFrame = createChamferedBoxGeometry(0.46, 0.048, 0.42, 0.01, 2);
    fwdHatchFrame.translate(0, deckTopY + 0.024, lengthM * 0.34);
    winFrameGeos.push(fwdHatchFrame);
    const fwdHatchGlass = createChamferedBoxGeometry(0.39, 0.056, 0.35, 0.008, 1);
    fwdHatchGlass.translate(0, deckTopY + 0.026, lengthM * 0.34);
    winGlassGeos.push(fwdHatchGlass);

    const wfMerged = safeMergeGeos(winFrameGeos);
    if (wfMerged) deckGroup.add(new THREE.Mesh(track(wfMerged), frameMat));
    const wgMerged = safeMergeGeos(winGlassGeos);
    if (wgMerged) deckGroup.add(new THREE.Mesh(track(wgMerged), glassMat));

    // 3B. FURNISHED BELOW-DECK YACHT CABIN INTERIOR + 3-STEP TEAK COMPANIONWAY LADDER + OPEN MAHOGANY DOORS!
    const fwdDoorZ = cabinFrontZ - 0.3;
    const sFwdDoor = clamp(fwdDoorZ / lengthM + 0.5, sCabinBack + 0.15, sCabinFront - 0.02);
    const cabinSole = new THREE.Mesh(
      track(buildFittedDeck(hullModel, sCabinBack + 0.005, sFwdDoor, cabinFloorY, 0.032, -0.028)),
      soleMat,
    );
    cabinSole.receiveShadow = true;
    deckGroup.add(cabinSole);

    const compWoodGeos: THREE.BufferGeometry[] = [];
    // Companionway varnished mahogany surround: chamfered sill, mitered twin jambs, flush-seated hatch slide rails
    // & sliding-hatch aft mahogany pull-trim bar (matching real open companionway with unobstructed overhead hatch slot!)
    const sill = createChamferedBoxGeometry(compHalfW * 2 + 0.1, 0.052, 0.1, 0.008, 1);
    sill.translate(0, sternDeckY + 0.026, cabinBackZ - 0.01);
    compWoodGeos.push(sill);

    // Mahogany aft leading-edge trim / pull handle mounted cleanly across the slid-forward hatch lid
    const hatchAftTrim = createChamferedBoxGeometry(compHalfW * 2 + 0.06, 0.038, 0.042, 0.007, 1);
    hatchAftTrim.translate(0, railRoofY + 0.052, cabinBackZ + hatchCutoutLen - 0.016);
    compWoodGeos.push(hatchAftTrim);

    const jambTopY = railRoofY + 0.04;
    const jambH = Math.max(0.5, jambTopY - sternDeckY);
    for (const sx of [-1, 1]) {
      const jamb = createChamferedBoxGeometry(0.056, jambH, 0.1, 0.007, 1);
      jamb.translate(sx * railX, sternDeckY + jambH * 0.5, cabinBackZ - 0.004);
      compWoodGeos.push(jamb);
      // Companionway roof hatch slide rails embedded 2.4cm into the crowned fiberglass roof thickness -> ZERO gap!
      const slideRailLen = hatchCutoutLen + 0.54;
      const slideRail = createChamferedBoxGeometry(0.052, 0.068, slideRailLen, 0.007, 1);
      slideRail.translate(sx * railX, railRoofY + 0.01, cabinBackZ + slideRailLen * 0.5 - 0.016);
      compWoodGeos.push(slideRail);
    }

    // 3-Step Varnished Teak Companionway Ladder with bullnose-chamfered treads descending cleanly to cabin sole!
    const stepSpecs = [
      { y: lerp(sternDeckY, cabinFloorY, 0.25), z: cabinBackZ + 0.15 },
      { y: lerp(sternDeckY, cabinFloorY, 0.55), z: cabinBackZ + 0.36 },
      { y: lerp(sternDeckY, cabinFloorY, 0.84), z: cabinBackZ + 0.57 },
    ];
    for (const st of stepSpecs) {
      const tread = createChamferedBoxGeometry(compHalfW * 1.84, 0.032, 0.195, 0.007, 2);
      tread.translate(0, st.y, st.z);
      compWoodGeos.push(tread);
      const riser = new THREE.BoxGeometry(compHalfW * 1.8, 0.095, 0.018);
      riser.translate(0, st.y - 0.055, st.z - 0.072);
      compWoodGeos.push(riser);
    }
    // Diagonal varnished mahogany stair stringers on port & starboard of companionway steps
    const stairRun = 0.62;
    const stairRise = sternDeckY - cabinFloorY;
    const stringerLen = Math.hypot(stairRun, stairRise);
    const stringerTilt = Math.atan2(stairRise, stairRun);
    for (const sx of [-1, 1]) {
      const stringer = createChamferedBoxGeometry(0.032, 0.11, stringerLen, 0.006, 1);
      stringer.rotateX(stringerTilt);
      stringer.translate(sx * (compHalfW - 0.024), (sternDeckY + cabinFloorY) * 0.5, cabinBackZ + 0.34);
      compWoodGeos.push(stringer);
    }

    // Hull-Hugging Starboard Settee Berth Base + Port Compact Yacht Galley Cabinet (ZERO hull poke-through!)
    const cabZStart = cabinBackZ + 0.64;
    const cabZEnd = fwdDoorZ - 0.04;
    const aisleHalfW = 0.23; // crisp 0.46m teak-and-holly walkway aisle down center!
    compWoodGeos.push(
      buildHullFittedCabinet(
        hullModel,
        1,
        cabZStart,
        cabZEnd,
        cabinFloorY,
        cabinFloorY + 0.26,
        aisleHalfW,
        cabinHalfW - 0.055,
      ),
    );
    compWoodGeos.push(
      buildHullFittedCabinet(
        hullModel,
        -1,
        cabZStart,
        cabZEnd - 0.06,
        cabinFloorY,
        cabinFloorY + 0.42,
        aisleHalfW + 0.02,
        cabinHalfW - 0.055,
      ),
    );

    // Hull-Contoured Forward Mahogany V-Berth Bulkhead Wall & Chamfered Framed Cabin Door!
    compWoodGeos.push(
      buildHullFittedBulkhead(
        hullModel,
        fwdDoorZ,
        cabinFloorY,
        deckTopY,
        deckTopY + cabinH - 0.01,
        cabinHalfW,
        0.042,
      ),
    );
    const vDoorFrame = createChamferedBoxGeometry(0.44, 0.88, 0.056, 0.008, 1);
    vDoorFrame.translate(0, cabinFloorY + 0.46, fwdDoorZ - 0.01);
    compWoodGeos.push(vDoorFrame);

    // Chamfered teak coachroof handrails seated 100% flush into the crowned fiberglass coachroof arch!
    for (const sx of [-1, 1]) {
      const rx = sx * (cabinHalfW - 0.12);
      const grabLen = cabinLen * 0.58;
      const grabMidLocalZ = -0.08;
      const grabTopY = evalRoofTopY(rx, grabMidLocalZ) + 0.044;
      const railBar = createChamferedBoxGeometry(0.036, 0.032, grabLen, 0.008, 2);
      railBar.translate(rx, grabTopY, cabinCenterZ + grabMidLocalZ);
      compWoodGeos.push(railBar);
      for (const pz of [-0.24, 0, 0.24]) {
        const postLocalZ = grabMidLocalZ + pz * cabinLen;
        const surfY = evalRoofTopY(rx, postLocalZ);
        const postBotY = surfY - 0.024; // firmly embedded 2.4cm into fiberglass roof thickness (no air gap!)
        const postTopY = grabTopY;
        const postH = Math.max(0.04, postTopY - postBotY);
        const post = createChamferedBoxGeometry(0.03, postH, 0.038, 0.006, 1);
        post.translate(rx, (postBotY + postTopY) * 0.5, cabinCenterZ + postLocalZ);
        compWoodGeos.push(post);
      }
    }
    const cwMerged = safeMergeGeos(compWoodGeos);
    if (cwMerged) {
      const cwMesh = new THREE.Mesh(track(cwMerged), mahoganyMat);
      cwMesh.castShadow = true;
      cwMesh.receiveShadow = true;
      deckGroup.add(cwMesh);
    }

    // Hull-fitted Starboard rounded cream settee cushions + backrest + chamfered Port galley counter & recessed stainless sink
    const cushionGeos: THREE.BufferGeometry[] = [];
    const cabLen = Math.max(0.45, cabZEnd - cabZStart);
    const cabMidZ = (cabZStart + cabZEnd) * 0.5;
    const sCabEnd = clamp(cabZEnd / lengthM + 0.5, 0.45, 0.85);
    const safeSeatOuterX = Math.min(
      cabinHalfW - 0.06,
      hullModel.innerHalfWidthAtY(sCabEnd, cabinFloorY + 0.28) - 0.04,
    );
    const seatW = Math.max(0.22, safeSeatOuterX - aisleHalfW);
    const seatCenterX = aisleHalfW + seatW * 0.5;
    const seatCush = createChamferedBoxGeometry(seatW, 0.075, cabLen - 0.04, 0.018, 2);
    seatCush.translate(seatCenterX, cabinFloorY + 0.298, cabMidZ);
    const backCush = createChamferedBoxGeometry(0.068, 0.28, cabLen - 0.04, 0.016, 2);
    backCush.translate(safeSeatOuterX - 0.034, cabinFloorY + 0.47, cabMidZ);

    const safeGalleyOuterX = Math.min(
      cabinHalfW - 0.06,
      hullModel.innerHalfWidthAtY(sCabEnd, cabinFloorY + 0.44) - 0.04,
    );
    const galleyW = Math.max(0.24, safeGalleyOuterX - (aisleHalfW + 0.02));
    const galleyCenterX = -(aisleHalfW + 0.02 + galleyW * 0.5);
    const galleyCounter = createChamferedBoxGeometry(galleyW, 0.032, cabLen - 0.08, 0.007, 2);
    galleyCounter.translate(galleyCenterX, cabinFloorY + 0.435, cabMidZ - 0.03);
    cushionGeos.push(seatCush, backCush, galleyCounter);
    const cushMerged = safeMergeGeos(cushionGeos);
    if (cushMerged) deckGroup.add(new THREE.Mesh(track(cushMerged), cushionMat));

    // Recessed stainless galley sink basin + warm overhead cabin dome light
    const sinkBasin = new THREE.Mesh(
      track(createChamferedBoxGeometry(Math.min(0.2, galleyW * 0.68), 0.036, 0.26, 0.008, 1)),
      wireMat,
    );
    sinkBasin.position.set(galleyCenterX, cabinFloorY + 0.44, cabMidZ - 0.06);
    deckGroup.add(sinkBasin);

    const cabinDomeLight = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.08, 0.095, 0.028, 14, 0.005)),
      cabinLightMat,
    );
    cabinDomeLight.position.set(0, deckTopY + cabinH + roofCrownH - 0.055, cabMidZ + 0.06);
    deckGroup.add(cabinDomeLight);

    // Twin Varnished Mahogany Companionway Double Doors folded CLEANLY (~168°) flat against the white aft bulkhead cheeks (matches stern photo!)
    for (const sx of [-1, 1]) {
      const doorLeaf = new THREE.Group();
      const leafW = Math.min(compHalfW - 0.03, Math.max(0.24, cabinHalfW - compHalfW - 0.02));
      const leafH = cabinH + 0.08;
      const leafParts: THREE.BufferGeometry[] = [];
      const hingeStile = createChamferedBoxGeometry(0.036, leafH, 0.028, 0.005, 1);
      hingeStile.translate(-sx * 0.018, 0, 0);
      const meetStile = createChamferedBoxGeometry(0.036, leafH, 0.028, 0.005, 1);
      meetStile.translate(-sx * (leafW - 0.018), 0, 0);
      const topRail = createChamferedBoxGeometry(leafW, 0.046, 0.028, 0.005, 1);
      topRail.translate(-sx * leafW * 0.5, leafH * 0.5 - 0.023, 0);
      const botRail = createChamferedBoxGeometry(leafW, 0.056, 0.028, 0.005, 1);
      botRail.translate(-sx * leafW * 0.5, -leafH * 0.5 + 0.028, 0);
      leafParts.push(hingeStile, meetStile, topRail, botRail);
      for (let sl = 0; sl < 7; sl++) {
        const slat = new THREE.BoxGeometry(leafW - 0.058, 0.018, 0.032);
        slat.rotateX(0.36);
        slat.translate(-sx * leafW * 0.5, lerp(-leafH * 0.32, leafH * 0.34, sl / 6), 0);
        leafParts.push(slat);
      }
      const leafMerged = safeMergeGeos(leafParts);
      if (leafMerged) {
        const leafMesh = new THREE.Mesh(track(leafMerged), mahoganyMat);
        leafMesh.castShadow = true;
        doorLeaf.add(leafMesh);
        doorLeaf.position.set(sx * (compHalfW + 0.012), sternDeckY + leafH * 0.5 + 0.05, cabinBackZ - 0.048);
        // Folded 168° outward flat against the aft cabin cheeks — crisp, authentic & wide open for VRM walk-in!
        doorLeaf.rotation.y = sx * -(Math.PI - 0.21);
        deckGroup.add(doorLeaf);
      }
    }

    // 4. Twin Polished Bronze Primary Sheet Winches mounted cleanly on curved cockpit coamings (Photo Detail!)
    const brassHardwareGeos: THREE.BufferGeometry[] = [];
    const winchS = 0.26;
    const winchZ = hullModel.zAt(winchS);
    const winchX = Math.max(0.42, hullModel.innerHalfWidthAtY(winchS, sternDeckY + 0.15) - 0.06);
    for (const sx of [-1, 1]) {
      brassHardwareGeos.push(buildCockpitWinchGeo(sx * winchX, sternDeckY + 0.18, winchZ));
      // Stainless/brass mooring cleats fore & aft
      const cleatAft = new THREE.BoxGeometry(0.024, 0.028, 0.14);
      cleatAft.translate(sx * (hullModel.halfWidthAt(0.08) - 0.06), hullModel.sheerYAt(0.08) + 0.055, hullModel.zAt(0.08));
      brassHardwareGeos.push(cleatAft);
    }
    // Forward v-berth door brass handle
    const vDoorHandle = new THREE.BoxGeometry(0.08, 0.02, 0.04);
    vDoorHandle.translate(0.14, cabinFloorY + 0.45, fwdDoorZ - 0.045);
    brassHardwareGeos.push(vDoorHandle);

    const brassHardwareMerged = safeMergeGeos(brassHardwareGeos);
    if (brassHardwareMerged) {
      const bm = new THREE.Mesh(track(brassHardwareMerged), brassMat);
      bm.castShadow = true;
      deckGroup.add(bm);
    }

    // 5. Aft Steering Pedestal + Stainless Binnacle Guard Rail + Compass + Teak-Rim Spoked Ship's Wheel
    const pedZ = archetype === 1 ? -lengthM * 0.32 : -lengthM * 0.3;
    const pedH = 0.72;
    const wheelY = sternDeckY + pedH - 0.08;
    const wheelZ = pedZ - 0.135;

    const pedBaseGeo = new THREE.CylinderGeometry(0.115, 0.138, 0.036, 16);
    pedBaseGeo.translate(0, sternDeckY + 0.018, pedZ);
    const pedColGeo = new THREE.CylinderGeometry(0.072, 0.095, pedH, 16);
    pedColGeo.translate(0, sternDeckY + pedH * 0.5, pedZ);
    const pedMerged = safeMergeGeos([pedBaseGeo, pedColGeo]);
    if (pedMerged) {
      const pedMesh = new THREE.Mesh(track(pedMerged), cabinMat);
      pedMesh.castShadow = true;
      pedMesh.receiveShadow = true;
      deckGroup.add(pedMesh);
    }

    // Binnacle compass housing cap + stainless U-shaped binnacle guard bar
    const binnacleCollarGeo = new THREE.CylinderGeometry(0.088, 0.082, 0.042, 16);
    binnacleCollarGeo.translate(0, sternDeckY + pedH + 0.016, pedZ);
    const shaftCollarGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.028, 14);
    shaftCollarGeo.rotateX(Math.PI * 0.5);
    shaftCollarGeo.translate(0, wheelY, pedZ - 0.07);
    const collarsMerged = safeMergeGeos([binnacleCollarGeo, shaftCollarGeo]);
    if (collarsMerged) deckGroup.add(new THREE.Mesh(track(collarsMerged), brassMat));

    const binnacleDome = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.078, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      glassMat,
    );
    binnacleDome.position.set(0, sternDeckY + pedH + 0.032, pedZ);
    deckGroup.add(binnacleDome);

    const guardPts = [
      new THREE.Vector3(-0.145, sternDeckY + 0.02, pedZ + 0.05),
      new THREE.Vector3(-0.145, sternDeckY + pedH + 0.14, pedZ + 0.05),
      new THREE.Vector3(0, sternDeckY + pedH + 0.17, pedZ + 0.05),
      new THREE.Vector3(0.145, sternDeckY + pedH + 0.14, pedZ + 0.05),
      new THREE.Vector3(0.145, sternDeckY + 0.02, pedZ + 0.05),
    ];
    const guardTubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(guardPts), 24, 0.014, 8, false);
    const shaftLen = Math.abs(pedZ - wheelZ) + 0.02;
    const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, shaftLen, 12);
    shaftGeo.rotateX(Math.PI * 0.5);
    shaftGeo.translate(0, wheelY, (pedZ + wheelZ) * 0.5);
    const guardAndShaftMerged = safeMergeGeos([guardTubeGeo, shaftGeo]);
    if (guardAndShaftMerged) deckGroup.add(new THREE.Mesh(track(guardAndShaftMerged), wireMat));

    helmWheel = new THREE.Group();
    helmWheel.position.set(0, wheelY, wheelZ);
    const wheelHub = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.046, 0.046, 0.052, 14)),
      brassMat,
    );
    wheelHub.rotation.x = Math.PI * 0.5;
    helmWheel.add(wheelHub);

    const hubNut = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.024, 0.028, 0.024, 12)),
      wireMat,
    );
    hubNut.rotation.x = Math.PI * 0.5;
    hubNut.position.z = -0.03;
    helmWheel.add(hubNut);

    // Classic varnished teak wheel rim + 6 brass/teak spokes & king-spoke handles (matches photo!)
    const wheelRim = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.31, 0.018, 10, 28)),
      mahoganyMat,
    );
    helmWheel.add(wheelRim);
    const spokeGeos: THREE.BufferGeometry[] = [];
    const gripGeos: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const sp = new THREE.CylinderGeometry(0.009, 0.011, 0.31, 6);
      sp.rotateZ(ang - Math.PI * 0.5);
      sp.translate(Math.cos(ang) * 0.155, Math.sin(ang) * 0.155, 0);
      spokeGeos.push(sp);

      const grip = new THREE.CylinderGeometry(0.011, 0.015, 0.074, 8);
      grip.rotateZ(ang - Math.PI * 0.5);
      grip.translate(Math.cos(ang) * 0.34, Math.sin(ang) * 0.34, 0);
      gripGeos.push(grip);
    }
    const spMerged = safeMergeGeos(spokeGeos);
    if (spMerged) helmWheel.add(new THREE.Mesh(track(spMerged), brassMat));
    const grMerged = safeMergeGeos(gripGeos);
    if (grMerged) helmWheel.add(new THREE.Mesh(track(grMerged), mahoganyMat));
    deckGroup.add(helmWheel);

    // 6. Bow Stemhead Roller Fitting (or Bowsprit for Classic Schooner)
    let jibBowZ = lengthM * 0.51;
    let jibBowY = hullModel.sheerYAt(0.99) + 0.04;
    if (archetype === 1) {
      const bowsprit = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.036, 0.054, 1.35, 10)),
        mastMat,
      );
      bowsprit.rotation.x = Math.PI * 0.5 - 0.18;
      bowsprit.position.set(0, hullModel.sheerYAt(0.96) + 0.08, lengthM * 0.56);
      rigGroup.add(bowsprit);
      jibBowZ = lengthM * 0.67;
      jibBowY = hullModel.sheerYAt(0.96) + 0.2;
    } else {
      // Stainless bow stemhead / anchor roller extending crisply past the stem (visible in photo!)
      const stemFitting = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.09, 0.052, 0.26)),
        wireMat,
      );
      stemFitting.position.set(0, hullModel.sheerYAt(0.98) + 0.03, lengthM * 0.505);
      rigGroup.add(stemFitting);
    }

    // 7. TALL MAIN MAST (DECK-STEPPED ON CROWNED CABIN ROOF SO INTERIOR CABIN AISLE IS 100% CLEAR!)
    const mastStepY = deckTopY + cabinH + roofCrownH - 0.01;
    const mastTopY = deckTopY + mainMastH;
    const mastSparLen = Math.max(1.2, mastTopY - mastStepY);
    const mast = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.034, 0.066, mastSparLen, 14)),
      mastMat,
    );
    mast.position.set(0, mastStepY + mastSparLen * 0.5, mastBaseZ);
    mast.castShadow = true;
    rigGroup.add(mast);

    // Mast boot collar stepped solidly onto crowned cabin coachroof
    const mastBoot = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.076, 0.106, 0.09, 14, 0.008)),
      keelMat,
    );
    mastBoot.position.set(0, mastStepY + 0.03, mastBaseZ);
    rigGroup.add(mastBoot);

    // Gooseneck + Masthead Crane + Windex Wind Vane + VHF Whip Antenna (distinctive masthead detail!)
    const gooseneck = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.062, 0.066, 0.09, 12)),
      keelMat,
    );
    gooseneck.position.set(0, boomY, mastBaseZ);
    rigGroup.add(gooseneck);

    const spreaderAndRigHardware: THREE.BufferGeometry[] = [];
    // Masthead crane plate + VHF whip + anemometer bar
    const crane = new THREE.BoxGeometry(0.05, 0.035, 0.22);
    crane.translate(0, mastTopY + 0.01, mastBaseZ - 0.02);
    spreaderAndRigHardware.push(crane);
    const vhfWhip = new THREE.CylinderGeometry(0.004, 0.006, 0.42, 6);
    vhfWhip.translate(0, mastTopY + 0.22, mastBaseZ - 0.04);
    spreaderAndRigHardware.push(vhfWhip);
    const anemoArm = new THREE.CylinderGeometry(0.005, 0.005, 0.24, 6);
    anemoArm.rotateX(Math.PI * 0.5);
    anemoArm.translate(0, mastTopY + 0.08, mastBaseZ + 0.06);
    spreaderAndRigHardware.push(anemoArm);

    // Single primary + upper swept-back aluminum spreaders
    const spLowY = deckTopY + mainMastH * 0.46;
    const spHighY = deckTopY + mainMastH * 0.74;
    const spLowHalf = beamM * 0.42;
    const spHighHalf = beamM * 0.27;
    for (const [sy, halfW] of [
      [spLowY, spLowHalf],
      [spHighY, spHighHalf],
    ] as const) {
      for (const sx of [-1, 1]) {
        spreaderAndRigHardware.push(
          buildWireGeo(
            new THREE.Vector3(0, sy, mastBaseZ),
            new THREE.Vector3(sx * halfW, sy + 0.03, mastBaseZ - 0.08),
            0.016,
          ),
        );
      }
    }
    const spHwMerged = safeMergeGeos(spreaderAndRigHardware);
    if (spHwMerged) rigGroup.add(new THREE.Mesh(track(spHwMerged), mastMat));

    // Exact point-to-point Standing Rigging: Forestay, Split Y-Backstay, Upper Cap Shrouds, Lower Shrouds, Boom Vang
    const wireGeos: THREE.BufferGeometry[] = [];
    const mastHead = new THREE.Vector3(0, mastTopY - 0.06, mastBaseZ);
    const bowAttach = new THREE.Vector3(0, jibBowY, jibBowZ);
    wireGeos.push(buildWireGeo(mastHead, bowAttach, 0.0085));

    // Split Y-backstay to port & starboard stern quarters (positioned cleanly aft at transom so cockpit walk-in view is 100% unobstructed!)
    const backstayYoke = new THREE.Vector3(0, deckTopY + 1.85, -lengthM * 0.465);
    wireGeos.push(buildWireGeo(new THREE.Vector3(0, mastTopY - 0.02, mastBaseZ - 0.08), backstayYoke, 0.0075));
    for (const sx of [-1, 1]) {
      const qPt = new THREE.Vector3(
        sx * (hullModel.halfWidthAt(0.02) - 0.07),
        hullModel.sheerYAt(0.02) + 0.03,
        hullModel.zAt(0.02),
      );
      wireGeos.push(buildWireGeo(backstayYoke, qPt, 0.0065));
    }

    // Port & Starboard Upper Cap Shrouds + Lower Shrouds
    for (const sx of [-1, 1]) {
      const chainS = 0.54;
      const chainPt = new THREE.Vector3(
        sx * (hullModel.halfWidthAt(chainS) - 0.035),
        hullModel.sheerYAt(chainS) + 0.02,
        hullModel.zAt(chainS),
      );
      const spTipLow = new THREE.Vector3(sx * spLowHalf, spLowY + 0.03, mastBaseZ - 0.08);
      const spTipHigh = new THREE.Vector3(sx * spHighHalf, spHighY + 0.03, mastBaseZ - 0.08);
      wireGeos.push(buildWireGeo(mastHead, spTipHigh, 0.0065));
      wireGeos.push(buildWireGeo(spTipHigh, spTipLow, 0.007));
      wireGeos.push(buildWireGeo(spTipLow, chainPt, 0.008));
      // Lower shroud from lower spreader root to chainplate
      wireGeos.push(
        buildWireGeo(
          new THREE.Vector3(0, spLowY - 0.02, mastBaseZ),
          new THREE.Vector3(chainPt.x, chainPt.y, chainPt.z - 0.14),
          0.0065,
        ),
      );
    }

    // 8. Main Boom + Rigid Boom Vang + Full-Roach Battened Mainsail + Mainsheet Tackle
    const mainPivot = new THREE.Group();
    mainPivot.position.set(0, boomY, mastBaseZ);
    const boomLen = archetype === 1 ? lengthM * 0.36 : lengthM * 0.49;
    const boom = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.028, 0.038, boomLen, 10)),
      mastMat,
    );
    boom.rotation.x = Math.PI * 0.5;
    boom.position.set(0, 0, -boomLen * 0.5);
    boom.castShadow = true;
    mainPivot.add(boom);

    // Rigid boom vang strut angled from boom down to mast base
    const vangGeo = track(
      buildWireGeo(
        new THREE.Vector3(0, -0.02, -boomLen * 0.28),
        new THREE.Vector3(0, deckTopY + cabinH + 0.02 - boomY, 0),
        0.016,
      ),
    );
    mainPivot.add(new THREE.Mesh(vangGeo, keelMat));

    const builtMain = buildBattenedMainsail(
      boomLen * 0.96,
      mainMastH - (boomY - deckTopY) - 0.22,
      0.22 + windLevel * 0.26,
      0.042,
      [0.24, 0.48, 0.72, 0.87],
    );
    const mainSail = new THREE.Mesh(track(builtMain.sailGeo), sailMat);
    mainSail.position.set(0, 0.035, -0.04);
    mainSail.castShadow = true;
    mainPivot.add(mainSail);
    if (builtMain.battenGeo) {
      const battens = new THREE.Mesh(track(builtMain.battenGeo), battenMat);
      battens.position.set(0, 0.035, -0.04);
      mainPivot.add(battens);
    }
    mainPivot.rotation.y = sailRad;
    rigGroup.add(mainPivot);
    boomPivots.push(mainPivot);

    // Mainsheet tackle dropping from boom end to stern cockpit traveler
    const boomEndWorld = new THREE.Vector3(
      -Math.sin(sailRad) * boomLen * 0.9,
      boomY - 0.02,
      mastBaseZ - Math.cos(sailRad) * boomLen * 0.9,
    );
    wireGeos.push(
      buildWireGeo(boomEndWorld, new THREE.Vector3(0, sternDeckY + 0.16, -lengthM * 0.44), 0.007),
    );

    // 9. TRUE FORESTAY-ATTACHED JIB / HEADSAIL (Matches Reference Photo Twin-Sail Geometry 1:1!)
    const jibTack = new THREE.Vector3(0, jibBowY + 0.07, jibBowZ - 0.04);
    const jibHead = new THREE.Vector3(0, mastTopY - 0.14, mastBaseZ + 0.05);
    const jibClewY = deckTopY + cabinH + 0.22;
    const jibClewZ = mastBaseZ + 0.12;
    const jibClewX = Math.sin(sailRad * 0.85) * 0.34;
    const jibClew = new THREE.Vector3(jibClewX, jibClewY, jibClewZ);
    const jibGeo = track(
      buildForestayJibSail(jibTack, jibHead, jibClew, 0.18 + windLevel * 0.22),
    );
    const jibSail = new THREE.Mesh(jibGeo, jibMat);
    jibSail.castShadow = true;
    rigGroup.add(jibSail);

    // Jib sheet line leading from jib clew back to starboard/leeward cockpit winch!
    wireGeos.push(
      buildWireGeo(
        jibClew,
        new THREE.Vector3(
          (jibClewX >= 0 ? 1 : -1) * winchX,
          sternDeckY + 0.27,
          winchZ,
        ),
        0.006,
      ),
    );

    // Bow roller-furler drum grounding forestay & jib tack to the bow fitting
    const furler = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.038, 0.046, 0.13, 12)),
      keelMat,
    );
    furler.position.set(0, jibBowY + 0.01, jibBowZ);
    rigGroup.add(furler);

    // Second Mizzen Mast & Sail for Classic Schooner (1)
    if (archetype === 1) {
      const mizZ = -lengthM * 0.24;
      const mizH = mainMastH * 0.7 + (deckTopY - sternDeckY);
      const mizMast = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.028, 0.052, mizH, 12)),
        mastMat,
      );
      mizMast.position.set(0, sternDeckY + mizH * 0.5, mizZ);
      mizMast.castShadow = true;
      rigGroup.add(mizMast);

      const mizBoot = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.062, 0.088, 0.08, 12)),
        keelMat,
      );
      mizBoot.position.set(0, sternDeckY + 0.04, mizZ);
      rigGroup.add(mizBoot);

      wireGeos.push(buildWireGeo(mastHead, new THREE.Vector3(0, sternDeckY + mizH - 0.1, mizZ), 0.007));

      const mizPivot = new THREE.Group();
      mizPivot.position.set(0, boomY - 0.08, mizZ);
      const mBoomLen = lengthM * 0.26;
      const mBoom = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.024, 0.028, mBoomLen, 8)),
        mastMat,
      );
      mBoom.rotation.x = Math.PI * 0.5;
      mBoom.position.set(0, 0, -mBoomLen * 0.5);
      mizPivot.add(mBoom);
      const builtMiz = buildBattenedMainsail(
        mBoomLen * 0.96,
        mizH * 0.72,
        0.15 + windLevel * 0.16,
        0.045,
        [0.32, 0.64],
      );
      const mizSail = new THREE.Mesh(track(builtMiz.sailGeo), sailMat);
      mizSail.castShadow = true;
      mizPivot.add(mizSail);
      if (builtMiz.battenGeo) {
        mizPivot.add(new THREE.Mesh(track(builtMiz.battenGeo), battenMat));
      }
      mizPivot.rotation.y = sailRad * 0.9;
      rigGroup.add(mizPivot);
      boomPivots.push(mizPivot);
    }

    const wMerged = safeMergeGeos(wireGeos);
    if (wMerged) rigGroup.add(new THREE.Mesh(track(wMerged), wireMat));

    // Masthead Wind Pennant / Windex Vane
    const penGeo = track(new THREE.PlaneGeometry(0.38, 0.09));
    penGeo.translate(-0.19, 0, 0);
    penGeo.rotateY(Math.PI * 0.5);
    pennantMesh = new THREE.Mesh(penGeo, pennantMat);
    pennantMesh.position.set(0, mastTopY + 0.12, mastBaseZ);
    rigGroup.add(pennantMesh);
  }

  groundGroupToZero(root, true);
  const rigBaseY = boatRig.position.y;

  const sternDeckWorldY = rigBaseY + (deckTopY - 0.14);
  const cabinFloorWorldY = rigBaseY + 0.28;
  const cabinCeilWorldY = rigBaseY + deckTopY + 0.68;
  const cabinCenterZRef = lengthM * 0.085;
  const cabinLenRef = lengthM * 0.37;
  const cabinBackZRef = cabinCenterZRef - cabinLenRef * 0.5;

  // Walkable Zones: Cockpit -> Sloped 3-Step Companionway Ladder -> Furnished Below-Deck Cabin Sole -> Foredeck!
  const walkableZones: WalkableZone[] =
    archetype === 2
      ? [
          {
            id: 'cat_trampoline',
            label: 'Catamaran Trampoline Deck',
            minX: -1.0,
            maxX: 1.0,
            minZ: -lengthM * 0.25,
            maxZ: lengthM * 0.2,
            floorY: rigBaseY + 0.72,
            priority: 1,
            spawnPoint: [0, rigBaseY + 0.72, -lengthM * 0.16],
            spawnYawRad: 0,
          },
        ]
      : [
          {
            id: 'cockpit_sole',
            label: 'Aft Cockpit Deck',
            minX: -0.68,
            maxX: 0.68,
            minZ: -lengthM * 0.46,
            maxZ: cabinBackZRef + 0.04,
            floorY: sternDeckWorldY,
            priority: 1,
            // Spawn VRM right inside the cockpit facing forward (+Z) straight into the open companionway!
            spawnPoint: [0, sternDeckWorldY, cabinBackZRef - 0.58],
            spawnYawRad: 0,
          },
          {
            id: 'companionway_stairs',
            label: 'Companionway Ladder Steps',
            minX: -0.36,
            maxX: 0.36,
            minZ: cabinBackZRef - 0.02,
            maxZ: cabinBackZRef + 0.66,
            floorY: (sternDeckWorldY + cabinFloorWorldY) * 0.5,
            floorYAtMinZ: sternDeckWorldY,
            floorYAtMaxZ: cabinFloorWorldY,
            priority: 4,
            isInterior: true,
          },
          {
            id: 'cabin_interior_sole',
            label: 'Below-Deck Cabin Interior',
            minX: -0.44,
            maxX: 0.44,
            minZ: cabinBackZRef + 0.62,
            maxZ: cabinCenterZRef + cabinLenRef * 0.5 - 0.36,
            floorY: cabinFloorWorldY,
            ceilingY: cabinCeilWorldY,
            priority: 3,
            isInterior: true,
          },
          {
            id: 'foredeck_walkway',
            label: 'Teak Foredeck',
            minX: -0.65,
            maxX: 0.65,
            minZ: cabinCenterZRef + cabinLenRef * 0.5 - 0.05,
            maxZ: lengthM * 0.44,
            floorY: rigBaseY + deckTopY,
            priority: 1,
          },
        ];
  root.userData.walkableZones = walkableZones;

  const vrmAnchors =
    archetype === 2
      ? [
          {
            id: 'anchor_sailboat_helm',
            role: 'sit_bone' as const,
            position: [0.6, rigBaseY + 0.74, -lengthM * 0.22] as [number, number, number],
            rotationEuler: [0, 0, 0] as [number, number, number],
            occupant: 'driver' as const,
            label: 'Catamaran Helm Seat',
          },
          {
            id: 'anchor_sailboat_mast',
            role: 'strap_mount' as const,
            position: [0, rigBaseY + 1.4, mastBaseZ] as [number, number, number],
            rotationEuler: [0, 0, 0] as [number, number, number],
            label: 'Wing Mast Halyard Cleat',
          },
        ]
      : [
          {
            id: 'anchor_sailboat_helm',
            role: 'sit_bone' as const,
            position: [0, Number((sternDeckWorldY + 0.16).toFixed(4)), Number((-lengthM * 0.38).toFixed(4))] as [
              number,
              number,
              number,
            ],
            rotationEuler: [0, 0, 0] as [number, number, number],
            occupant: 'driver' as const,
            label: 'Helm Cockpit Seat',
          },
          {
            id: 'anchor_sailboat_companionway_floor',
            role: 'interact_point' as const,
            position: [0, Number(sternDeckWorldY.toFixed(4)), Number((cabinBackZRef - 0.38).toFixed(4))] as [
              number,
              number,
              number,
            ],
            rotationEuler: [0, 0, 0] as [number, number, number],
            label: 'Stand at Companionway Entry',
          },
          {
            id: 'anchor_sailboat_cabin_floor',
            role: 'interact_point' as const,
            position: [0, Number(cabinFloorWorldY.toFixed(4)), Number((cabinBackZRef + 0.62).toFixed(4))] as [
              number,
              number,
              number,
            ],
            rotationEuler: [0, 0, 0] as [number, number, number],
            label: 'Walk Inside Cabin Floor',
          },
          {
            id: 'anchor_sailboat_cabin_settee',
            role: 'passenger_sit_bone' as const,
            position: [
              Number((beamM * 0.64 * 0.5 - 0.24).toFixed(4)),
              Number((cabinFloorWorldY + 0.36).toFixed(4)),
              Number((cabinCenterZRef + 0.24).toFixed(4)),
            ] as [number, number, number],
            rotationEuler: [0, -Math.PI * 0.5, 0] as [number, number, number],
            occupant: 'passenger_1' as const,
            label: 'Inside Cabin Settee Berth',
          },
          {
            id: 'anchor_sailboat_bow',
            role: 'passenger_sit_bone' as const,
            position: [0, Number((rigBaseY + deckTopY + 0.04).toFixed(4)), Number((lengthM * 0.34).toFixed(4))] as [
              number,
              number,
              number,
            ],
            rotationEuler: [0, Math.PI, 0] as [number, number, number],
            occupant: 'passenger_2' as const,
            label: 'Foredeck Seat',
          },
          {
            id: 'anchor_sailboat_mast',
            role: 'strap_mount' as const,
            position: [0, Number((rigBaseY + deckTopY + 0.95).toFixed(4)), Number(mastBaseZ.toFixed(4))] as [
              number,
              number,
              number,
            ],
            rotationEuler: [0, 0, 0] as [number, number, number],
            label: 'Mast Winch & Halyard Cleat',
          },
        ];

  const r4 = (v: number): number => Number(v.toFixed(4));
  root.updateMatrixWorld(true);
  const rodHolderTopRoot = rodHolderTopLocal.clone();
  deckGroup.localToWorld(rodHolderTopRoot);
  root.worldToLocal(rodHolderTopRoot);
  const rodHolderWorldSocket = {
    id: 'sailboat_rod_holder',
    socketId: 'boat_rod_holder',
    role: 'receptacle' as const,
    label: 'Starboard Cockpit Rod Holder',
    protocol: 'Stainless 30° Gunwale Rod Holder Tube',
    position: [
      r4(rodHolderTopRoot.x),
      r4(rodHolderTopRoot.y),
      r4(rodHolderTopRoot.z),
    ] as [number, number, number],
    axis: [
      r4(rodHolderAxisVec.x),
      r4(rodHolderAxisVec.y),
      r4(rodHolderAxisVec.z),
    ] as [number, number, number],
    rotationEuler: [0, 0, 0] as [number, number, number],
    connectsToId: 'fish_rod_pole_v1',
    interfaceSpec: { boreDiameterM: 0.044, clearanceM: 0.004 },
  };

  const safetyRailSocket = {
    id: 'sailboat_safety_rail_mount',
    socketId: 'boat_safety_locker',
    role: 'receptacle' as const,
    label: 'Stern Pushpit Rail Quick-Release Safety Mount',
    protocol: 'USCG Quick-Release Cockpit Rail Safety Mount',
    position: [
      r4(archetype === 2 ? -0.92 : -beamM * 0.28),
      r4(rigBaseY + (archetype === 2 ? 1.18 : deckTopY + 0.34)),
      r4(-lengthM * 0.455),
    ] as [number, number, number],
    axis: [0, 0, -1] as [number, number, number],
    rotationEuler: [0, Math.PI, 0] as [number, number, number],
    connectsToId: 'safety_life_vest_v1',
    interfaceSpec: { clearanceM: 0.004 },
  };

  const partSockets =
    archetype === 2
      ? [
          rodHolderWorldSocket,
          safetyRailSocket,
          {
            id: 'cat_mast_step',
            socketId: 'sailboat_mast_step',
            role: 'receptacle' as const,
            label: 'Wing Mast Step Ball',
            protocol: 'Rotating Mast Ball Socket',
            position: [0, Number((rigBaseY + 0.7).toFixed(4)), Number(mastBaseZ.toFixed(4))] as [
              number,
              number,
              number,
            ],
            axis: [0, 1, 0] as [number, number, number],
            rotationEuler: [-Math.PI / 2, 0, 0] as [number, number, number],
            interfaceSpec: { boreDiameterM: 0.09, clearanceM: 0.003 },
          },
        ]
      : [
          rodHolderWorldSocket,
          safetyRailSocket,
          {
            id: 'sailboat_helm_shaft',
            socketId: 'helm_steering_shaft',
            role: 'plug' as const,
            label: 'Helm Pedestal Steering Shaft',
            protocol: '22mm Tapered Keyed Steering Shaft',
            position: [
              0,
              Number((rigBaseY + (deckTopY - 0.14) + 0.64).toFixed(4)),
              Number(((archetype === 1 ? -lengthM * 0.32 : -lengthM * 0.3) - 0.135).toFixed(4)),
            ] as [number, number, number],
            axis: [0, 0, -1] as [number, number, number],
            rotationEuler: [0, Math.PI, 0] as [number, number, number],
            interfaceSpec: { shaftDiameterM: 0.022, shaftLengthM: 0.155, clearanceM: 0.002 },
          },
          {
            id: 'sailboat_mast_step',
            socketId: 'sailboat_mast_step',
            role: 'receptacle' as const,
            label: 'Cabin Roof Mast Boot',
            protocol: 'Deck-Stepped Aluminum Mast Collar',
            position: [0, Number((rigBaseY + deckTopY + 0.62).toFixed(4)), Number(mastBaseZ.toFixed(4))] as [
              number,
              number,
              number,
            ],
            axis: [0, 1, 0] as [number, number, number],
            rotationEuler: [-Math.PI / 2, 0, 0] as [number, number, number],
            interfaceSpec: { boreDiameterM: 0.136, clearanceM: 0.004 },
          },
          {
            id: 'sailboat_boom_gooseneck',
            socketId: 'sailboat_boom_gooseneck',
            role: 'hinge' as const,
            label: 'Main Boom Gooseneck',
            protocol: 'Dual-Axis Mast Gooseneck Toggle',
            position: [0, Number((rigBaseY + boomY).toFixed(4)), Number(mastBaseZ.toFixed(4))] as [
              number,
              number,
              number,
            ],
            axis: [0, 0, -1] as [number, number, number],
            rotationEuler: [0, Math.PI, 0] as [number, number, number],
            interfaceSpec: { shaftDiameterM: 0.018, clearanceM: 0.002 },
          },
          {
            id: 'sailboat_rudder_stock',
            socketId: 'sailboat_rudder_stock',
            role: 'pivot' as const,
            label: 'Rudder Stock Bearing',
            protocol: '56mm Stainless Spade Rudder Tube',
            position: [0, Number((rigBaseY + 0.08).toFixed(4)), Number((-lengthM * 0.43 + 0.04).toFixed(4))] as [
              number,
              number,
              number,
            ],
            axis: [0, -1, 0] as [number, number, number],
            rotationEuler: [Math.PI / 2, 0, 0] as [number, number, number],
            interfaceSpec: { shaftDiameterM: 0.056, clearanceM: 0.003 },
          },
        ];

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    update: (_dt, elapsed, explodeM) => {
      const ex = clamp(explodeM, 0, 0.45);
      deckGroup.position.y = ex * 0.55;
      rigGroup.position.y = ex * 1.45;

      // Zero-at-rest sine phases so elapsed=0 sits dead flat at y=0.00mm
      const heel = Math.sin(elapsed * 0.72) * (0.018 + windLevel * 0.048);
      boatRig.position.y = rigBaseY + Math.sin(elapsed * 1.15) * 0.018;
      boatRig.rotation.z = heel;
      boatRig.rotation.x = Math.sin(elapsed * 0.6) * 0.014;

      if (pennantMesh) {
        pennantMesh.rotation.y = Math.sin(elapsed * (3.2 + windLevel * 4.5)) * 0.22;
      }
      if (helmWheel) {
        helmWheel.rotation.z = Math.sin(elapsed * 0.72) * 0.22;
      }
      boomPivots.forEach((bp, i) => {
        if (i === 0 || bp.name === '') {
          bp.rotation.y = sailRad + Math.sin(elapsed * 0.9 + i * 0.4) * (0.04 + windLevel * 0.05);
        }
      });
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
