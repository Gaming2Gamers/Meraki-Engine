import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WalkableZone } from '../../physics/walkableSurface';
import { ConstructionBatcher, CONSTRUCTION_UV_PER_METER, HOUSE_DIMS } from './constructionCommon';
import {
  HouseActiveFloorView,
  HousePlacedHeavyItem,
  HouseRoomSlotSpec,
  HouseRoomType,
  HouseStoryCount,
  HouseWindowStyle,
  HouseWingMode,
  LoadBearingStudRecord,
  sampleStudStressColorRgb,
  StudStressSample,
} from './houseBuilderSim';

export const HOUSE_STORY_PITCH_M = 2.62; // 2.44m 8ft wall + 0.18m 2x10 inter-floor joist & subfloor assembly
export const HOUSE_JOIST_DECK_M = 0.18;

const _studM4 = new THREE.Matrix4();
const _studPos = new THREE.Vector3();
const _studQuat = new THREE.Quaternion();
const _studEuler = new THREE.Euler();
const _studScale = new THREE.Vector3(1, 1, 1);

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

interface StudVertexSlice {
  vStart: number;
  vCount: number;
  roleTint: number;
}

/**
 * Collects individual 2×4 load-bearing studs, king/jack rough-opening trimmers, and opening headers
 * on Floors 1 & 2 into a single merged PBR vertex-colored mesh + a single merged additive hotspot
 * glow shell (zero ShaderMaterial / RawShaderMaterial / onBeforeCompile — 100% WebGPU Stage-06 safe).
 */
export class BearingStudCollector {
  public readonly records: LoadBearingStudRecord[] = [];
  private readonly studGeos: THREE.BufferGeometry[] = [];
  private readonly glowGeos: THREE.BufferGeometry[] = [];
  private readonly slices: StudVertexSlice[] = [];
  private readonly yNormChunks: Float32Array[] = [];
  private totalVertices = 0;

  private vertexYNorm: Float32Array | null = null;
  private bearingColorAttr: THREE.BufferAttribute | null = null;
  private glowColorAttr: THREE.BufferAttribute | null = null;
  public bearingMesh: THREE.Mesh | null = null;
  public glowMesh: THREE.Mesh | null = null;

  public addBearingMember(
    floor: 1 | 2 | 3,
    wx: number,
    wy: number,
    wz: number,
    w: number,
    h: number,
    d: number,
    rotY: number,
    role: 'stud' | 'king_jack' | 'header',
  ): void {
    const id = this.records.length;
    this.records.push({
      id,
      floor,
      x: wx,
      yCenter: wy,
      z: wz,
      height: h,
      role,
    });

    const rawBox = new THREE.BoxGeometry(w, h, d, 1, 3, 1);
    const baseGeo = rawBox.index ? rawBox.toNonIndexed() : rawBox;
    if (rawBox.index) rawBox.dispose();

    const pos = baseGeo.getAttribute('position');
    const vCount = pos.count;
    const yNorms = new Float32Array(vCount);
    const invH = h > 1e-4 ? 1 / h : 1;
    for (let i = 0; i < vCount; i++) {
      yNorms[i] = Math.max(0, Math.min(1, pos.getY(i) * invH + 0.5));
    }

    _studEuler.set(0, rotY, 0);
    _studQuat.setFromEuler(_studEuler);
    _studPos.set(wx, wy, wz);
    _studM4.compose(_studPos, _studQuat, _studScale);
    baseGeo.applyMatrix4(_studM4);

    // Project real-world meter-scale triplanar UVs so vertical studs & headers show authentic wood grain
    const norm = baseGeo.getAttribute('normal');
    const studUvs = new Float32Array(vCount * 2);
    for (let i = 0; i < vCount; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const anx = norm ? Math.abs(norm.getX(i)) : 0;
      const any = norm ? Math.abs(norm.getY(i)) : 1;
      const anz = norm ? Math.abs(norm.getZ(i)) : 0;
      if (any >= anx && any >= anz) {
        studUvs[i * 2] = px * CONSTRUCTION_UV_PER_METER;
        studUvs[i * 2 + 1] = pz * CONSTRUCTION_UV_PER_METER;
      } else if (anx >= anz) {
        studUvs[i * 2] = pz * CONSTRUCTION_UV_PER_METER;
        studUvs[i * 2 + 1] = py * CONSTRUCTION_UV_PER_METER;
      } else {
        studUvs[i * 2] = px * CONSTRUCTION_UV_PER_METER;
        studUvs[i * 2 + 1] = py * CONSTRUCTION_UV_PER_METER;
      }
    }
    baseGeo.setAttribute('uv', new THREE.BufferAttribute(studUvs, 2));

    const roleTint = role === 'header' ? 0.87 : role === 'king_jack' ? 0.92 : 1.0;
    const baseWoodLinR = srgbChannelToLinear(0.82 * roleTint);
    const baseWoodLinG = srgbChannelToLinear(0.667 * roleTint);
    const baseWoodLinB = srgbChannelToLinear(0.463 * roleTint);
    const baseColors = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      baseColors[i * 3] = baseWoodLinR;
      baseColors[i * 3 + 1] = baseWoodLinG;
      baseColors[i * 3 + 2] = baseWoodLinB;
    }
    baseGeo.setAttribute('color', new THREE.BufferAttribute(baseColors, 3));
    for (const attr of Object.keys(baseGeo.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'color') {
        baseGeo.deleteAttribute(attr);
      }
    }

    const rawGlow = new THREE.BoxGeometry(w + 0.008, h + 0.004, d + 0.008, 1, 3, 1);
    const glowGeo = rawGlow.index ? rawGlow.toNonIndexed() : rawGlow;
    if (rawGlow.index) rawGlow.dispose();
    glowGeo.applyMatrix4(_studM4);
    const glowColors = new Float32Array(vCount * 3);
    glowGeo.setAttribute('color', new THREE.BufferAttribute(glowColors, 3));
    for (const attr of Object.keys(glowGeo.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'color') {
        glowGeo.deleteAttribute(attr);
      }
    }

    this.slices.push({
      vStart: this.totalVertices,
      vCount,
      roleTint,
    });
    this.yNormChunks.push(yNorms);
    this.totalVertices += vCount;
    this.studGeos.push(baseGeo);
    this.glowGeos.push(glowGeo);
  }

  public buildMeshes(
    bearingMat: THREE.Material,
    glowMat: THREE.Material,
    disposableOut: THREE.BufferGeometry[],
  ): { bearingMesh: THREE.Mesh | null; glowMesh: THREE.Mesh | null } {
    if (this.studGeos.length === 0) {
      return { bearingMesh: null, glowMesh: null };
    }

    const mergedBearing = mergeGeometries(this.studGeos, false);
    const mergedGlow = mergeGeometries(this.glowGeos, false);
    for (const g of this.studGeos) g.dispose();
    for (const g of this.glowGeos) g.dispose();
    this.studGeos.length = 0;
    this.glowGeos.length = 0;

    if (!mergedBearing || !mergedGlow) {
      mergedBearing?.dispose();
      mergedGlow?.dispose();
      return { bearingMesh: null, glowMesh: null };
    }

    disposableOut.push(mergedBearing, mergedGlow);

    const flatYNorm = new Float32Array(this.totalVertices);
    let cursor = 0;
    for (const chunk of this.yNormChunks) {
      flatYNorm.set(chunk, cursor);
      cursor += chunk.length;
    }
    this.yNormChunks.length = 0;
    this.vertexYNorm = flatYNorm;

    this.bearingColorAttr = mergedBearing.getAttribute('color') as THREE.BufferAttribute;
    this.glowColorAttr = mergedGlow.getAttribute('color') as THREE.BufferAttribute;

    const bearingMesh = new THREE.Mesh(mergedBearing, bearingMat);
    bearingMesh.name = 'house_load_bearing_studs';
    bearingMesh.castShadow = true;
    bearingMesh.receiveShadow = true;

    const glowMesh = new THREE.Mesh(mergedGlow, glowMat);
    glowMesh.name = 'house_stud_stress_glow';
    glowMesh.visible = false;
    glowMesh.renderOrder = 4;
    glowMesh.userData.ignoreCollider = true;

    this.bearingMesh = bearingMesh;
    this.glowMesh = glowMesh;
    return { bearingMesh, glowMesh };
  }

  public applyStressSamples(samples: readonly StudStressSample[], pulse01 = 1.0): void {
    const bAttr = this.bearingColorAttr;
    const gAttr = this.glowColorAttr;
    const yNorms = this.vertexYNorm;
    if (!bAttr || !gAttr || !yNorms) return;

    const bArr = bAttr.array as Float32Array;
    const gArr = gAttr.array as Float32Array;
    const count = Math.min(this.slices.length, samples.length);
    let anyGlow = false;

    for (let i = 0; i < count; i++) {
      const sl = this.slices[i]!;
      const samp = samples[i]!;
      const baseS = samp.stress01;
      const baseG = samp.glow01;
      const tint = sl.roleTint;
      if (baseG > 0.002) anyGlow = true;

      const vEnd = sl.vStart + sl.vCount;
      for (let v = sl.vStart; v < vEnd; v++) {
        const yn = yNorms[v]!;
        const endHotspot = 0.84 + 0.34 * Math.abs(yn * 2 - 1);
        const localS = baseS > 0.001 ? Math.min(1, baseS * endHotspot) : 0;
        const [sr, sg, sb] = sampleStudStressColorRgb(localS);
        const blendTint = tint + (1 - tint) * Math.min(1, localS * 1.6);

        const idx = v * 3;
        bArr[idx] = srgbChannelToLinear(sr * blendTint);
        bArr[idx + 1] = srgbChannelToLinear(sg * blendTint);
        bArr[idx + 2] = srgbChannelToLinear(sb * blendTint);

        if (baseG > 0.002) {
          const gAmp = Math.min(1.25, baseG * endHotspot * pulse01);
          gArr[idx] = gAmp * 0.96;
          gArr[idx + 1] = gAmp * Math.max(0.08, 0.52 - 0.36 * localS);
          gArr[idx + 2] = gAmp * (0.03 + 0.07 * localS * localS);
        } else {
          gArr[idx] = 0;
          gArr[idx + 1] = 0;
          gArr[idx + 2] = 0;
        }
      }
    }

    bAttr.needsUpdate = true;
    gAttr.needsUpdate = true;
    if (this.glowMesh) {
      this.glowMesh.visible = anyGlow;
    }
  }
}

/**
 * Positive-determinant (`det = +1`) vertical wall plate with true rectangular `CW` `shape.holes` apertures.
 */
export function makeWallWithHolesGeo(
  width: number,
  height: number,
  thickness: number,
  openings: Array<{ cx: number; cy: number; w: number; h: number }>,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, 0);
  shape.lineTo(width * 0.5, 0);
  shape.lineTo(width * 0.5, height);
  shape.lineTo(-width * 0.5, height);
  shape.closePath();

  for (const op of openings) {
    const hole = new THREE.Path();
    hole.moveTo(op.cx - op.w * 0.5, op.cy - op.h * 0.5);
    hole.lineTo(op.cx - op.w * 0.5, op.cy + op.h * 0.5);
    hole.lineTo(op.cx + op.w * 0.5, op.cy + op.h * 0.5);
    hole.lineTo(op.cx + op.w * 0.5, op.cy - op.h * 0.5);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

/**
 * Positive-determinant (`det = +1`) horizontal floor/subfloor deck plate with true `CW` stairwell holes!
 * Sketched in `(x_2d = +X, y_2d = -Z)` and rotated via `geo.rotateX(-Math.PI / 2)` so bottom sits at `y = 0`
 * and top sits at `y = +thickness` with outward normals guaranteed.
 */
export function makeHorizontalPlateWithHolesGeo(
  width: number,
  depth: number,
  thickness: number,
  holes: Array<{ cx: number; cz: number; w: number; d: number }>,
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  for (const h of holes) {
    const hx = h.cx;
    const hy = -h.cz;
    const x0 = hx - h.w * 0.5;
    const x1 = hx + h.w * 0.5;
    const y0 = hy - h.d * 0.5;
    const y1 = hy + h.d * 0.5;
    const hole = new THREE.Path();
    // Clockwise winding in 2D `(x_2d, y_2d)`
    hole.moveTo(x0, y0);
    hole.lineTo(x0, y1);
    hole.lineTo(x1, y1);
    hole.lineTo(x1, y0);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateX(-Math.PI * 0.5);
  return geo;
}

/**
 * Framed 2x4 stud wall segment (sole plate, double top plate, 16" OC studs,
 * optional window or door rough opening with king/jack studs & double 2x6 header).
 */
export function addFramedStudWall(
  b: ConstructionBatcher,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  rotY: number,
  opening?: { kind: 'door' | 'window'; cx: number; w: number; h: number; sillY?: number },
  studCollector?: BearingStudCollector,
  floor: 1 | 2 | 3 = 1,
): void {
  const woodHex = '#d1aa76';
  const studDark = '#be9562';
  const st = HOUSE_DIMS.studThickM;
  const sd = HOUSE_DIMS.studDepthM;
  const trackBearing = Boolean(studCollector) && (floor === 1 || floor === 2);

  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const putPlate = (lx: number, ly: number, lz: number, w: number, h: number, d: number, col = woodHex) => {
    const wx = x + lx * cos + lz * sin;
    const wz = z - lx * sin + lz * cos;
    b.addBox('wood', col, w, h, d, wx, y + ly, wz, 0, rotY, 0);
  };
  const putStud = (
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    role: 'stud' | 'king_jack' | 'header',
    col = woodHex,
  ) => {
    const wx = x + lx * cos + lz * sin;
    const wz = z - lx * sin + lz * cos;
    if (trackBearing && studCollector) {
      studCollector.addBearingMember(floor, wx, y + ly, wz, w, h, d, rotY, role);
    } else {
      b.addBox('wood', col, w, h, d, wx, y + ly, wz, 0, rotY, 0);
    }
  };

  putPlate(0, st * 0.5, 0, width, st, sd, studDark);
  putPlate(0, height - st * 1.5, 0, width, st, sd, studDark);
  putPlate(0, height - st * 0.5, 0, width, st, sd, studDark);

  const innerH = height - st * 3;
  const innerY = st + innerH * 0.5;
  const halfW = width * 0.5;

  const opMin = opening ? opening.cx - opening.w * 0.5 : Infinity;
  const opMax = opening ? opening.cx + opening.w * 0.5 : -Infinity;
  const opSill = opening?.kind === 'window' ? (opening.sillY ?? HOUSE_DIMS.windowSillM) : 0;
  const opTop = opening ? (opening.kind === 'window' ? opSill + opening.h : opening.h) : 0;

  const studCount = Math.max(2, Math.round(width / HOUSE_DIMS.studSpacingM));
  for (let i = 0; i <= studCount; i++) {
    const lx = -halfW + st * 0.5 + (i / studCount) * (width - st);
    if (opening && lx > opMin - st && lx < opMax + st) {
      if (opening.kind === 'window' && opSill > st * 2) {
        const ch = opSill - st * 2;
        putStud(lx, st + ch * 0.5, 0, st, ch, sd, 'stud');
      }
      if (height - st * 2 - (opTop + 0.14) > 0.05) {
        const ch = height - st * 2 - (opTop + 0.14);
        putStud(lx, opTop + 0.14 + ch * 0.5, 0, st, ch, sd, 'stud');
      }
      continue;
    }
    putStud(lx, innerY, 0, st, innerH, sd, 'stud');
  }

  if (opening) {
    putStud(opMin - st * 1.1, innerY, 0, st, innerH, sd, 'king_jack', studDark);
    putStud(opMax + st * 1.1, innerY, 0, st, innerH, sd, 'king_jack', studDark);
    const jackH = Math.max(0.2, opTop - st);
    putStud(opMin - st * 0.25, st + jackH * 0.5, 0, st, jackH, sd, 'king_jack');
    putStud(opMax + st * 0.25, st + jackH * 0.5, 0, st, jackH, sd, 'king_jack');
    putStud(opening.cx, opTop + 0.07, 0, opening.w + st * 1.6, 0.14, sd, 'header', '#b88b55');
    if (opening.kind === 'window') {
      putPlate(opening.cx, opSill - st * 0.5, 0, opening.w + st, st, sd, studDark);
    }
  }
}

/**
 * Exact node-to-node Fink W-Web + King-Post timber roof truss centered at `(cx, baseY, cz)` spanning `span` along X.
 * Every internal web member connects chord-centerline to chord-centerline so ZERO struts ever poke below `baseY`
 * or terminate in mid-air, and top rafters meet flush at the ridge gusset plate with zero V-gap.
 */
export function addTimberRoofTruss(
  b: ConstructionBatcher,
  cx: number,
  baseY: number,
  cz: number,
  span: number,
  rise: number,
  woodHex = '#cda46d',
  overhangM = 0.36,
): void {
  const half = span * 0.5;
  const chordH = 0.088;
  const d = 0.088;
  const webT = 0.054;

  const addStrut2D = (
    mat: 'wood' | 'metal',
    col: string,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    thick: number,
    depth: number,
  ) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return;
    b.addBox(mat, col, len, thick, depth, (x0 + x1) * 0.5, (y0 + y1) * 0.5, cz, 0, 0, Math.atan2(dy, dx));
  };

  // Horizontal bottom tie chord strictly within [baseY, baseY + chordH]
  const yBot = baseY + chordH * 0.5;
  b.addBox('wood', woodHex, span, chordH, d, cx, yBot, cz);

  // Sloped top rafters meeting flush at ridge peak (cx, yApex)
  const yHeel = baseY + chordH * 0.56;
  const yApex = baseY + rise - chordH * 0.46;
  const rafterSlope = (yApex - yHeel) / Math.max(0.2, half);
  const pitchAngle = Math.atan(rafterSlope);
  const yRafterAt = (absDx: number) => yHeel + (half - absDx) * rafterSlope;

  addStrut2D(
    'wood',
    woodHex,
    cx - half - overhangM,
    yHeel - overhangM * rafterSlope,
    cx + 0.018,
    yApex + 0.018 * rafterSlope,
    chordH,
    d,
  );
  addStrut2D(
    'wood',
    woodHex,
    cx - 0.018,
    yApex + 0.018 * rafterSlope,
    cx + half + overhangM,
    yHeel - overhangM * rafterSlope,
    chordH,
    d,
  );

  // Central vertical King Post strictly bounded inside [yBot + 0.018, yApex - 0.026]
  const kingH = Math.max(0.12, yApex - 0.026 - (yBot + 0.018));
  b.addBox('wood', '#b98f58', webT * 1.1, kingH, d * 0.84, cx, yBot + 0.018 + kingH * 0.5, cz);

  // Symmetric Fink W-Web triangulated internal struts
  for (const side of [-1, 1] as const) {
    const bxInner = cx + side * half * 0.34;
    const byInner = yBot + 0.018;
    const rxMid = cx + side * half * 0.52;
    const ryMid = yRafterAt(half * 0.52) - 0.022;
    const bxOuter = cx + side * half * 0.68;

    // Inner diagonal tension web (bottom third -> ridge peak)
    addStrut2D('wood', '#b98f58', bxInner, byInner, cx + side * 0.024, yApex - 0.036, webT, d * 0.84);
    // Primary diagonal compression strut (bottom third -> mid-rafter)
    addStrut2D('wood', '#b98f58', bxInner, byInner, rxMid, ryMid, webT, d * 0.84);
    // Secondary outer Fink web (outer bottom -> mid-rafter)
    addStrut2D('wood', '#b98f58', bxOuter, byInner, rxMid, ryMid, webT * 0.92, d * 0.82);

    // Galvanized gang-nail gusset plates at heel, bottom W-nodes, and mid-rafter joint
    b.addBox('metal', '#b8c0c8', 0.20, 0.082, d + 0.012, cx + side * (half - 0.13), baseY + 0.056, cz);
    b.addBox('metal', '#b8c0c8', 0.15, 0.072, d + 0.012, bxInner, baseY + 0.052, cz);
    b.addBox('metal', '#b8c0c8', 0.13, 0.068, d + 0.012, bxOuter, baseY + 0.050, cz);
    b.addBox(
      'metal',
      '#b8c0c8',
      0.16,
      0.082,
      d + 0.012,
      rxMid,
      ryMid + 0.012,
      cz,
      0,
      0,
      -side * pitchAngle,
    );
  }

  // Ridge peak & bottom-center gang-nail gusset plates
  b.addBox('metal', '#b8c0c8', 0.24, 0.125, d + 0.012, cx, yApex - 0.022, cz);
  b.addBox('metal', '#b8c0c8', 0.15, 0.074, d + 0.012, cx, baseY + 0.052, cz);
}

/**
 * Stick-built gable-end vertical `2×4` stud framing at `16" OC` clipped cleanly under the gable rafters.
 * Supports `'west_half'` (`x <= 0`) so cutaway mode frames the front `-X` half-gable while leaving `+X` open.
 */
export function addGableEndStudFraming(
  b: ConstructionBatcher,
  cx: number,
  baseY: number,
  cz: number,
  span: number,
  rise: number,
  mode: 'full' | 'west_half' = 'full',
  woodHex = '#c89e67',
): void {
  const half = span * 0.5;
  const st = HOUSE_DIMS.studThickM;
  const sd = HOUSE_DIMS.studDepthM;
  const chordH = 0.084;
  const overhangM = 0.36;

  // Bottom gable plate (full width or -X half)
  if (mode === 'west_half') {
    b.addBox('wood', '#be9562', half, st, sd, cx - half * 0.5, baseY + st * 0.5, cz);
  } else {
    b.addBox('wood', '#be9562', span, st, sd, cx, baseY + st * 0.5, cz);
  }

  const yHeel = baseY + chordH * 0.56;
  const yApex = baseY + rise - chordH * 0.46;
  const rafterSlope = (yApex - yHeel) / Math.max(0.2, half);
  const addRafter = (x0: number, y0: number, x1: number, y1: number) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    b.addBox(
      'wood',
      woodHex,
      Math.hypot(dx, dy),
      chordH,
      sd,
      (x0 + x1) * 0.5,
      (y0 + y1) * 0.5,
      cz,
      0,
      0,
      Math.atan2(dy, dx),
    );
  };

  addRafter(cx - half - overhangM, yHeel - overhangM * rafterSlope, cx, yApex);
  if (mode === 'full') {
    addRafter(cx, yApex, cx + half + overhangM, yHeel - overhangM * rafterSlope);
  }

  // Vertical 16"-OC gable studs trimmed to underside of gable rafter
  const maxLx = mode === 'west_half' ? 0.01 : half - 0.28;
  for (let lx = -half + 0.32; lx <= maxLx; lx += HOUSE_DIMS.studSpacingM) {
    const underY = yHeel + (half - Math.abs(lx)) * rafterSlope - chordH * 0.55;
    const studH = underY - (baseY + st);
    if (studH > 0.08) {
      b.addBox('wood', woodHex, st, studH, sd, cx + lx, baseY + st + studH * 0.5, cz);
    }
  }
}

/** Cased Vinyl Window Assembly supporting Double-Hung (0), Casement Crank (1), and Craftsman Prairie (2). */
export function addCasedWindowAssembly(
  batch: ConstructionBatcher,
  cx: number,
  cy: number,
  cz: number,
  winW: number,
  winH: number,
  rotY: number,
  casingHex: string,
  winStyle: HouseWindowStyle = 0,
): void {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const put = (
    mat: 'matte' | 'wood' | 'metal' | 'glass',
    col: string,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const wx = cx + lx * cos + lz * sin;
    const wz = cz - lx * sin + lz * cos;
    batch.addBox(mat, col, w, h, d, wx, cy + ly, wz, 0, rotY, 0);
  };
  const sashHex = winStyle === 1 ? '#1e252e' : '#2c343d';
  const vinylHex = winStyle === 1 ? '#323a45' : '#f1f4f7';
  const ct = 0.085;
  const wt = HOUSE_DIMS.wallThicknessM;

  put('matte', casingHex, 0, winH * 0.5 + ct * 0.5, wt * 0.5 + 0.015, winW + ct * 2.2, ct, 0.045);
  put('matte', casingHex, 0, winH * 0.5 + ct + 0.018, wt * 0.5 + 0.028, winW + ct * 2.5, 0.028, 0.068);
  // Galvalume exterior head drip-cap flashing lip above head crown
  put('metal', '#646e78', 0, winH * 0.5 + ct + 0.036, wt * 0.5 + 0.036, winW + ct * 2.58, 0.009, 0.082);
  put('matte', casingHex, -winW * 0.5 - ct * 0.5, 0, wt * 0.5 + 0.015, ct, winH, 0.042);
  put('matte', casingHex, winW * 0.5 + ct * 0.5, 0, wt * 0.5 + 0.015, ct, winH, 0.042);
  put('matte', casingHex, 0, -winH * 0.5 - 0.024, wt * 0.5 + 0.032, winW + ct * 2.4, 0.048, 0.095);
  put('matte', casingHex, 0, -winH * 0.5 - 0.072, wt * 0.5 + 0.014, winW + ct * 1.8, 0.055, 0.036);
  // Interior wood window stool & apron trim on room side (-Z local)
  put('wood', casingHex, 0, -winH * 0.5 - 0.016, -wt * 0.5 - 0.024, winW + ct * 1.9, 0.026, 0.074);
  put('matte', casingHex, 0, -winH * 0.5 - 0.052, -wt * 0.5 - 0.01, winW + ct * 1.5, 0.046, 0.024);

  put('matte', sashHex, 0, winH * 0.5 - 0.022, 0, winW, 0.044, wt + 0.01);
  put('matte', sashHex, 0, -winH * 0.5 + 0.022, 0, winW, 0.044, wt + 0.01);
  put('matte', sashHex, -winW * 0.5 + 0.022, 0, 0, 0.044, winH, wt + 0.01);
  put('matte', sashHex, winW * 0.5 - 0.022, 0, 0, 0.044, winH, wt + 0.01);
  // Warm-edge brushed-aluminum IGU double-pane perimeter spacer bar
  put('metal', '#94a3b8', 0, winH * 0.5 - 0.048, -0.006, winW - 0.082, 0.012, 0.022);
  put('metal', '#94a3b8', 0, -winH * 0.5 + 0.048, -0.006, winW - 0.082, 0.012, 0.022);

  if (winStyle === 1) {
    const sideX = winW * 0.27;
    put('matte', vinylHex, -sideX, 0, 0.01, 0.038, winH - 0.06, 0.042);
    put('matte', vinylHex, sideX, 0, 0.01, 0.038, winH - 0.06, 0.042);
    put('metal', '#b68b4c', -winW * 0.38, -winH * 0.5 + 0.045, 0.042, 0.065, 0.022, 0.036);
    put('metal', '#b68b4c', winW * 0.38, -winH * 0.5 + 0.045, 0.042, 0.065, 0.022, 0.036);
    put('metal', '#b68b4c', -sideX + 0.025, 0.04, 0.034, 0.016, 0.062, 0.024);
    put('metal', '#b68b4c', sideX - 0.025, 0.04, 0.034, 0.016, 0.062, 0.024);
  } else if (winStyle === 2) {
    const transomY = winH * 0.16;
    put('matte', vinylHex, 0, transomY, 0.01, winW - 0.06, 0.042, 0.042);
    const upperH = winH * 0.5 - 0.04 - transomY;
    const upperMidY = transomY + upperH * 0.5;
    put('matte', vinylHex, -winW * 0.17, upperMidY, 0.01, 0.022, upperH, 0.028);
    put('matte', vinylHex, winW * 0.17, upperMidY, 0.01, 0.022, upperH, 0.028);
    put('matte', vinylHex, -winW * 0.34, -winH * 0.16, 0.008, 0.016, winH * 0.58, 0.022);
    put('matte', vinylHex, winW * 0.34, -winH * 0.16, 0.008, 0.016, winH * 0.58, 0.022);
    put('matte', vinylHex, 0, -winH * 0.36, 0.008, winW - 0.08, 0.016, 0.022);
  } else {
    put('matte', vinylHex, 0, 0, 0.008, winW - 0.06, 0.038, 0.038);
    put('matte', vinylHex, 0, 0, 0.008, 0.024, winH - 0.06, 0.03);
    put('matte', vinylHex, 0, winH * 0.25, 0.008, winW - 0.06, 0.018, 0.024);
    put('matte', vinylHex, 0, -winH * 0.25, 0.008, winW - 0.06, 0.018, 0.024);
    put('metal', '#cbd5e1', 0, 0.022, 0.028, 0.056, 0.016, 0.022);
  }
  put('glass', '#9fd0ec', 0, 0, -0.006, winW - 0.08, winH - 0.08, 0.018);
}

/** Framed & drywalled interior room partition wall with cased doorway & slightly ajar 6-panel Shaker door. */
function addInteriorPartitionWall(
  frameBatch: ConstructionBatcher,
  finBatch: ConstructionBatcher,
  stage: number,
  x: number,
  floorY: number,
  z: number,
  width: number,
  height: number,
  rotY: number,
  doorCx?: number,
  studCollector?: BearingStudCollector,
  floor: 1 | 2 | 3 = 1,
): void {
  if (stage >= 2) {
    addFramedStudWall(
      frameBatch,
      x,
      floorY,
      z,
      width,
      height,
      rotY,
      doorCx !== undefined
        ? { kind: 'door', cx: doorCx, w: 0.82, h: 2.0 }
        : undefined,
      studCollector,
      floor,
    );
  }
  if (stage < 5) return;

  const dryThick = 0.115;
  const openings =
    doorCx !== undefined ? [{ cx: doorCx, cy: 0.99, w: 0.8, h: 1.98 }] : [];
  const wallGeo = makeWallWithHolesGeo(width, height - 0.03, dryThick, openings);
  const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, floorY + 0.015, z);
  finBatch.addGeo('matte', wallGeo, '#f3efe8', m);

  // Baseboard trim along partition
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const putFin = (
    mat: 'matte' | 'wood' | 'metal',
    col: string,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    extraRy = 0,
  ) => {
    const wx = x + lx * cos + lz * sin;
    const wz = z - lx * sin + lz * cos;
    finBatch.addBox(mat, col, w, h, d, wx, floorY + ly, wz, 0, rotY + extraRy, 0);
  };

  if (doorCx !== undefined) {
    // Door jamb casing, routed ogee header pediment & 24-deg ajar interior CNC-routed raised-panel Shaker door
    putFin('matte', '#faf8f4', doorCx, 2.02, 0, 0.92, 0.07, dryThick + 0.025);
    const hdrWx = x + doorCx * cos + (dryThick * 0.5 + 0.022) * sin;
    const hdrWz = z - doorCx * sin + (dryThick * 0.5 + 0.022) * cos;
    finBatch.addRoutedCrownMolding('matte', '#ffffff', 0.96, 0.036, 0.028, hdrWx, floorY + 2.07, hdrWz, rotY);
    putFin('matte', '#faf8f4', doorCx - 0.43, 1.0, 0, 0.065, 2.0, dryThick + 0.025);
    putFin('matte', '#faf8f4', doorCx + 0.43, 1.0, 0, 0.065, 2.0, dryThick + 0.025);
    const openAngle = 0.42;
    const hingeX = doorCx - 0.38;
    const leafLx = hingeX + Math.cos(openAngle) * 0.37;
    const leafLz = Math.sin(openAngle) * 0.37;
    const leafWx = x + leafLx * cos + leafLz * sin;
    const leafWz = z - leafLx * sin + leafLz * cos;
    finBatch.addRoutedShakerDoor(
      'wood',
      '#f7f5f0',
      '#ebe6dc',
      0.75,
      1.95,
      0.038,
      0.088,
      leafWx,
      floorY + 0.99,
      leafWz,
      0,
      rotY - openAngle,
      0,
      true,
    );
    putFin(
      'metal',
      '#2c333c',
      hingeX + Math.cos(openAngle) * 0.66,
      0.94,
      Math.sin(openAngle) * 0.66,
      0.03,
      0.03,
      0.09,
      -openAngle,
    );
  } else {
    // Routed ogee baseboard molding along full partition wall face
    const bbWx = x + (dryThick * 0.5 + 0.011) * sin;
    const bbWz = z + (dryThick * 0.5 + 0.011) * cos;
    finBatch.addRoutedCrownMolding('matte', '#faf8f4', width - 0.04, 0.11, 0.022, bbWx, floorY + 0.056, bbWz, rotY, true);
  }
}

/** Framed interior staircase flight (12 solid oak treads, risers, stringers, and inner Craftsman guardrail). */
function addInteriorStaircaseFlight(
  frameBatch: ConstructionBatcher,
  finBatch: ConstructionBatcher,
  stage: number,
  floorY: number,
  pitchH: number,
  stairX: number,
  zStart: number,
  zEnd: number,
): void {
  const steps = 12;
  const runTotal = Math.abs(zEnd - zStart);
  const treadD = runTotal / steps;
  const riserH = pitchH / steps;
  const stairW = 0.90;
  const slopeLen = Math.hypot(runTotal, pitchH);
  const slopePitch = Math.atan2(pitchH, runTotal);
  const zMid = (zStart + zEnd) * 0.5;

  if (stage >= 2) {
    // Twin 2x12 structural timber stair stringers
    for (const sx of [-stairW * 0.44, stairW * 0.44]) {
      frameBatch.addBox(
        'wood',
        '#c49860',
        0.045,
        0.22,
        slopeLen,
        stairX + sx,
        floorY + pitchH * 0.5 - 0.08,
        zMid,
        slopePitch,
        0,
        0,
      );
    }
    for (let s = 0; s < steps; s++) {
      const sy = floorY + (s + 1) * riserH;
      const sz = zStart - (s + 0.5) * treadD;
      if (stage < 5) {
        frameBatch.addBox('wood', '#d3ab76', stairW, 0.036, treadD + 0.02, stairX, sy - 0.018, sz);
      }
    }
  }

  if (stage >= 5) {
    for (let s = 0; s < steps; s++) {
      const sy = floorY + (s + 1) * riserH;
      const sz = zStart - (s + 0.5) * treadD;
      // White painted riser board + bullnose red-oak tread
      finBatch.addBox('matte', '#f6f4ef', stairW - 0.02, riserH - 0.02, 0.02, stairX, sy - riserH * 0.5, sz + treadD * 0.48);
      finBatch.addBox('wood', '#a57444', stairW + 0.02, 0.036, treadD + 0.028, stairX, sy - 0.018, sz);
      if (s % 2 === 0) {
        // Wrought-iron stair balusters along inner -X edge
        finBatch.addBox('metal', '#222830', 0.018, 0.84, 0.018, stairX - stairW * 0.46, sy + 0.42, sz);
      }
    }
    // 45-deg chamfered Craftsman oak newel post at bottom & sloped chamfered oak handrail
    finBatch.addChamferBox('wood', '#8a5a30', 0.088, 1.02, 0.088, 0.008, stairX - stairW * 0.46, floorY + 0.51, zStart + 0.04);
    finBatch.addChamferBox('wood', '#754a24', 0.106, 0.032, 0.106, 0.006, stairX - stairW * 0.46, floorY + 1.032, zStart + 0.04);
    finBatch.addChamferBox(
      'wood',
      '#8a5a30',
      0.055,
      0.048,
      slopeLen + 0.08,
      0.006,
      stairX - stairW * 0.46,
      floorY + pitchH * 0.5 + 0.84,
      zMid,
      slopePitch,
      0,
      0,
    );
  }
}

/** Upper-floor L-shaped oak & wrought-iron guardrail protecting the open stairwell perimeter. */
function addUpperStairwellGuardrail(
  finBatch: ConstructionBatcher,
  upperFloorY: number,
  stairMinX: number,
  stairMaxX: number,
  holeMinZ: number,
  holeMaxZ: number,
): void {
  const railH = 0.94;
  const sideLen = holeMaxZ - holeMinZ;
  const sideMidZ = (holeMinZ + holeMaxZ) * 0.5;
  // Side rail along x = stairMinX - 0.04
  const rx = stairMinX - 0.04;
  finBatch.addChamferBox('wood', '#8a5a30', 0.082, railH + 0.06, 0.082, 0.007, rx, upperFloorY + (railH + 0.06) * 0.5, holeMinZ);
  finBatch.addChamferBox('wood', '#8a5a30', 0.082, railH + 0.06, 0.082, 0.007, rx, upperFloorY + (railH + 0.06) * 0.5, holeMaxZ);
  finBatch.addChamferBox('wood', '#8a5a30', 0.055, 0.048, sideLen + 0.06, 0.006, rx, upperFloorY + railH, sideMidZ);
  const sideBalusters = 9;
  for (let i = 1; i < sideBalusters; i++) {
    const bz = holeMinZ + (i / sideBalusters) * sideLen;
    finBatch.addBox('metal', '#222830', 0.018, railH - 0.04, 0.018, rx, upperFloorY + (railH - 0.04) * 0.5 + 0.02, bz);
  }
  // Front end rail along z = holeMaxZ + 0.03
  const endW = stairMaxX - rx;
  const endMidX = (rx + stairMaxX) * 0.5;
  finBatch.addBox('wood', '#8a5a30', endW + 0.06, 0.048, 0.055, endMidX, upperFloorY + railH, holeMaxZ);
  for (let i = 1; i <= 4; i++) {
    const bx = rx + (i / 5) * endW;
    finBatch.addBox('metal', '#222830', 0.018, railH - 0.04, 0.018, bx, upperFloorY + (railH - 0.04) * 0.5 + 0.02, holeMaxZ);
  }
}

/**
 * Populates composite multi-part 3D furnishings for each of the 9 modular room programs.
 * Uses disjoint Y-offsets (>= 0.022m) for rugs so coplanar faces never Z-fight.
 */
function addModularRoomFurnishings(
  finBatch: ConstructionBatcher,
  roomType: HouseRoomType,
  cx: number,
  floorY: number,
  cz: number,
  availW: number,
  availD: number,
  rotY = 0,
  skipBuiltInHearthOrKitchen = false,
): void {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const put = (
    mat: 'matte' | 'wood' | 'metal' | 'glass' | 'emissive',
    col: string,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const wx = cx + lx * cos + lz * sin;
    const wz = cz - lx * sin + lz * cos;
    finBatch.addBox(mat, col, w, h, d, wx, floorY + ly, wz, rx, rotY + ry, rz);
  };
  const putCyl = (
    mat: 'matte' | 'wood' | 'metal' | 'glass' | 'emissive',
    col: string,
    rT: number,
    rB: number,
    h: number,
    lx: number,
    ly: number,
    lz: number,
  ) => {
    const wx = cx + lx * cos + lz * sin;
    const wz = cz - lx * sin + lz * cos;
    finBatch.addCylinder(mat, col, rT, rB, h, 14, wx, floorY + ly, wz);
  };
  const putChamfer = (
    mat: 'matte' | 'wood' | 'metal' | 'glass' | 'emissive',
    col: string,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    chamfer: number,
    ry = 0,
  ) => {
    const wx = cx + lx * cos + lz * sin;
    const wz = cz - lx * sin + lz * cos;
    finBatch.addChamferBox(mat, col, w, h, d, chamfer, wx, floorY + ly, wz, 0, rotY + ry, 0);
  };
  const putShaker = (
    mat: 'matte' | 'wood' | 'metal',
    frameCol: string,
    panelCol: string,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    thick: number,
    stileW: number,
    ry = 0,
    raised = false,
  ) => {
    const wx = cx + lx * cos + lz * sin;
    const wz = cz - lx * sin + lz * cos;
    finBatch.addRoutedShakerDoor(mat, frameCol, panelCol, w, h, thick, stileW, wx, floorY + ly, wz, 0, rotY + ry, 0, raised);
  };
  const putOgee = (
    mat: 'matte' | 'wood' | 'metal',
    col: string,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    profDepth = 0.012,
  ) => {
    const wx = cx + lx * cos + lz * sin;
    const wz = cz - lx * sin + lz * cos;
    finBatch.addRoutedOgeeSlab(mat, col, w, h, d, profDepth, wx, floorY + ly, wz, rotY);
  };
  const putHookup = (
    lineCol: string,
    fitCol: string,
    pts: Array<[number, number, number]>,
    radius: number,
  ) => {
    const worldPts: Array<[number, number, number]> = pts.map(([lx, ly, lz]) => [
      cx + lx * cos + lz * sin,
      floorY + ly,
      cz - lx * sin + lz * cos,
    ]);
    finBatch.addRoutedHookupLine('metal', lineCol, fitCol, worldPts, radius, 12);
  };

  if (roomType === 'living') {
    const rugW = Math.min(2.1, availW * 0.72);
    const rugD = Math.min(1.55, availD * 0.62);
    put('matte', '#dfd7c8', 0, 0.024, 0.05, rugW, 0.012, rugD);
    put('matte', '#8c6d53', 0, 0.027, 0.05, rugW - 0.22, 0.01, rugD - 0.22);
    // 3-seat upholstered linen sofa + cushions + routed ogee walnut coffee table
    const sofaW = Math.min(1.86, availW * 0.68);
    put('wood', '#5c3c24', 0, 0.12, -0.46, sofaW, 0.12, 0.78);
    put('matte', '#4b5866', 0, 0.28, -0.44, sofaW, 0.22, 0.74);
    put('matte', '#3d4854', 0, 0.56, -0.74, sofaW, 0.44, 0.16);
    put('matte', '#3d4854', -sofaW * 0.5 + 0.09, 0.44, -0.44, 0.16, 0.34, 0.74);
    put('matte', '#3d4854', sofaW * 0.5 - 0.09, 0.44, -0.44, 0.16, 0.34, 0.74);
    put('matte', '#c97a4b', -sofaW * 0.32, 0.48, -0.55, 0.28, 0.24, 0.12, -0.2, 0, 0);
    put('matte', '#d6cfc2', sofaW * 0.30, 0.48, -0.55, 0.26, 0.22, 0.12, -0.18, 0, 0);
    // Routed Ogee Walnut coffee table + ceramic tray & art book
    const ctW = Math.min(1.06, sofaW * 0.62);
    putOgee('wood', '#6e472b', 0, 0.39, 0.24, ctW, 0.048, 0.50, 0.012);
    put('matte', '#e2dcd2', -0.14, 0.427, 0.24, 0.26, 0.025, 0.19);
    for (const [lx, lz] of [[-0.40, 0.05], [0.40, 0.05], [-0.40, 0.43], [0.40, 0.43]]) {
      putChamfer('metal', '#222830', lx, 0.19, lz, 0.032, 0.36, 0.032, 0.004);
    }
    // Low-profile walnut media console w/ routed Shaker doors + 65" OLED smart TV + soundbar along +Z focal zone
    if (!skipBuiltInHearthOrKitchen && availD >= 2.2) {
      const tvZ = Math.min(availD * 0.5 - 0.24, 0.92);
      const credW = Math.min(1.46, availW * 0.54);
      putChamfer('wood', '#5c3b22', 0, 0.24, tvZ, credW, 0.38, 0.38, 0.008);
      putShaker('wood', '#734b2c', '#53351e', -credW * 0.24, 0.24, tvZ - 0.195, credW * 0.44, 0.30, 0.022, 0.042);
      putShaker('wood', '#734b2c', '#53351e', credW * 0.24, 0.24, tvZ - 0.195, credW * 0.44, 0.30, 0.022, 0.042);
      putChamfer('metal', '#14181f', 0, 0.46, tvZ - 0.04, 0.68, 0.048, 0.08, 0.006); // Dolby soundbar
      putChamfer('metal', '#181e26', 0, 0.86, tvZ + 0.04, Math.min(1.24, credW * 0.9), 0.70, 0.034, 0.005);
      put('emissive', '#38bdf8', 0, 0.86, tvZ + 0.018, Math.min(1.18, credW * 0.86), 0.64, 0.01);
    }
    // Cognac leather accent lounge armchair when room width allows
    if (availW >= 3.1) {
      const ax = Math.min(availW * 0.5 - 0.46, sofaW * 0.5 + 0.56);
      put('wood', '#5c3c24', ax, 0.18, 0.16, 0.66, 0.12, 0.64, 0, -0.38, 0);
      put('matte', '#9a5833', ax, 0.34, 0.16, 0.62, 0.20, 0.60, 0, -0.38, 0);
      put('matte', '#844827', ax + 0.08, 0.58, 0.34, 0.62, 0.38, 0.14, 0, -0.38, 0);
    }
    // Warm brass floor lamp
    putCyl('metal', '#c79a42', 0.14, 0.15, 0.025, -sofaW * 0.5 - 0.22, 0.035, -0.52);
    putCyl('metal', '#c79a42', 0.016, 0.016, 1.32, -sofaW * 0.5 - 0.22, 0.70, -0.52);
    putCyl('emissive', '#ffe8ad', 0.16, 0.21, 0.24, -sofaW * 0.5 - 0.22, 1.42, -0.52);
    return;
  }

  if (roomType === 'kitchen' || roomType === 'kitchen_island') {
    const hasFridge = availW >= 2.15;
    const fridgeW = 0.74;
    const cabW = Math.min(hasFridge ? 1.72 : 2.05, availW - (hasFridge ? fridgeW + 0.36 : 0.34));
    const cabShiftX = hasFridge ? fridgeW * 0.48 : 0;
    const backZ = -availD * 0.5 + 0.36;
    if (hasFridge) {
      const fx = cabShiftX - cabW * 0.5 - fridgeW * 0.5 - 0.05;
      // 36" Chamfered Stainless French-Door Refrigerator + freezer drawer + ice/water alcove
      put('metal', '#94a3b8', fx, 0.88, backZ + 0.04, fridgeW, 1.76, 0.68);
      putChamfer('metal', '#cbd5e1', fx - 0.18, 1.18, backZ + 0.39, 0.34, 1.06, 0.028, 0.005);
      putChamfer('metal', '#cbd5e1', fx + 0.18, 1.18, backZ + 0.39, 0.34, 1.06, 0.028, 0.005);
      putChamfer('metal', '#cbd5e1', fx, 0.32, backZ + 0.39, 0.70, 0.58, 0.028, 0.005);
      put('matte', '#1e293b', fx - 0.18, 1.14, backZ + 0.405, 0.14, 0.24, 0.012);
      put('metal', '#475569', fx - 0.03, 1.18, backZ + 0.42, 0.018, 0.56, 0.026);
      put('metal', '#475569', fx + 0.03, 1.18, backZ + 0.42, 0.018, 0.56, 0.026);
    }
    put('wood', '#eae5dc', cabShiftX, 0.44, backZ, cabW, 0.88, 0.58);
    for (let cd = -1; cd <= 1; cd++) {
      putShaker('wood', '#e3ddd2', '#cfc8bb', cabShiftX + cd * (cabW * 0.31), 0.40, backZ + 0.30, cabW * 0.28, 0.62, 0.024, 0.044);
      put('metal', '#2a3038', cabShiftX + cd * (cabW * 0.31), 0.74, backZ + 0.318, 0.13, 0.018, 0.024);
    }
    putOgee('matte', '#eceff3', cabShiftX, 0.90, backZ, cabW + 0.06, 0.048, 0.62, 0.012);
    put('matte', '#f4f6f9', cabShiftX, 1.16, backZ - 0.28, cabW + 0.04, 0.46, 0.024);
    // Stainless slide-in range, pyramidal range hood & sink on perimeter wall
    const sinkX = cabShiftX + (cabW > 1.25 ? -cabW * 0.24 : 0);
    put('metal', '#cbd2d9', sinkX, 0.93, backZ, 0.46, 0.052, 0.38);
    putCyl('metal', '#cbd2d9', 0.014, 0.014, 0.24, sinkX, 1.05, backZ - 0.16);
    if (cabW > 1.25) {
      const rngX = cabShiftX + cabW * 0.26;
      putChamfer('metal', '#64748b', rngX, 0.46, backZ + 0.02, 0.58, 0.90, 0.60, 0.008);
      put('matte', '#181e26', rngX, 0.93, backZ + 0.02, 0.52, 0.022, 0.48);
      for (const [bx, bz] of [[-0.13, -0.10], [0.13, -0.10], [-0.13, 0.12], [0.13, 0.12]]) {
        putCyl('metal', '#334155', 0.072, 0.072, 0.014, rngX + bx, 0.945, backZ + 0.02 + bz);
      }
      // Yellow CSST gas flex whip behind range
      putHookup('#eab308', '#d4a64a', [
        [rngX - 0.14, 0.22, backZ - 0.29],
        [rngX + 0.02, 0.42, backZ - 0.28],
        [rngX + 0.14, 0.62, backZ - 0.29],
      ], 0.009);
      // Chamfered stainless canopy range hood + chimney duct cover + routed Shaker upper cabinet
      putChamfer('metal', '#cbd5e1', rngX, 1.56, backZ - 0.02, 0.60, 0.11, 0.46, 0.006);
      put('metal', '#94a3b8', rngX, 1.92, backZ - 0.13, 0.24, 0.62, 0.22);
      put('wood', '#eae5dc', cabShiftX - cabW * 0.22, 1.74, backZ - 0.13, cabW * 0.52, 0.62, 0.32);
      putShaker('wood', '#f2ede4', '#ded8cc', cabShiftX - cabW * 0.22, 1.74, backZ + 0.036, cabW * 0.50, 0.58, 0.022, 0.048);
    } else {
      put('wood', '#eae5dc', cabShiftX, 1.74, backZ - 0.13, cabW, 0.62, 0.32);
    }

    if (roomType === 'kitchen_island') {
      // Centerpiece Routed Ogee Calacatta Waterfall Quartz Kitchen Island + Routed Shaker Doors + Barstools + Brass Pendant Duo
      const islW = Math.min(1.52, availW - 0.42);
      const islD = Math.min(0.60, availD * 0.28);
      const islZ = backZ + 1.08;
      put('wood', '#223247', 0, 0.43, islZ - 0.03, islW - 0.08, 0.86, islD - 0.08);
      for (const px of [-islW * 0.24, islW * 0.24]) {
        putShaker('wood', '#283b54', '#1a2738', px, 0.44, islZ - islD * 0.5 + 0.014, islW * 0.38, 0.66, 0.022, 0.046);
        put('metal', '#d4a64a', px, 0.72, islZ - islD * 0.5 - 0.005, 0.16, 0.02, 0.025);
      }
      putOgee('matte', '#f6f8fb', 0, 0.885, islZ, islW, 0.052, islD + 0.08, 0.013);
      putChamfer('matte', '#f6f8fb', -islW * 0.5 + 0.024, 0.455, islZ, 0.048, 0.91, islD + 0.08, 0.005);
      putChamfer('matte', '#f6f8fb', islW * 0.5 - 0.024, 0.455, islZ, 0.048, 0.91, islD + 0.08, 0.005);
      put('matte', '#1e293b', -islW * 0.16, 0.914, islZ - 0.04, Math.min(0.46, islW * 0.34), 0.012, 0.32);
      const stoolCount = islW >= 1.32 ? 3 : 2;
      for (let s = 0; s < stoolCount; s++) {
        const sx = stoolCount === 3 ? (s - 1) * (islW * 0.31) : (s - 0.5) * (islW * 0.46);
        const sz = islZ + islD * 0.5 + 0.18;
        put('wood', '#9a5b32', sx, 0.63, sz, 0.32, 0.055, 0.30);
        put('wood', '#844b26', sx, 0.75, sz + 0.12, 0.30, 0.20, 0.045);
        for (const [lx, lz] of [[-0.12, -0.11], [0.12, -0.11], [-0.12, 0.11], [0.12, 0.11]]) {
          put('metal', '#1f242c', sx + lx, 0.31, sz + lz, 0.026, 0.60, 0.026);
        }
      }
      for (const lx of [-islW * 0.26, islW * 0.26]) {
        putCyl('metal', '#222830', 0.048, 0.048, 0.018, lx, 2.385, islZ);
        putCyl('metal', '#222830', 0.004, 0.004, 0.49, lx, 2.135, islZ);
        putCyl('metal', '#d4a64a', 0.04, 0.14, 0.13, lx, 1.84, islZ);
        putCyl('emissive', '#ffe8ad', 0.11, 0.11, 0.04, lx, 1.77, islZ);
      }
    }
    return;
  }

  if (roomType === 'bath') {
    const backZ = -availD * 0.5 + 0.36;
    // Porcelain toilet + braided stainless cold supply line
    put('matte', '#f8fafc', -availW * 0.24, 0.205, backZ + 0.12, 0.39, 0.41, 0.56);
    putChamfer('matte', '#f8fafc', -availW * 0.24, 0.55, backZ - 0.12, 0.37, 0.35, 0.18, 0.008);
    putHookup('#cbd5e1', '#d4a64a', [
      [-availW * 0.24 - 0.16, 0.18, backZ - 0.20],
      [-availW * 0.24 - 0.15, 0.28, backZ - 0.15],
      [-availW * 0.24 - 0.13, 0.39, backZ - 0.12],
    ], 0.007);
    // Routed Shaker Vanity + Ogee Quartz top + framed mirror + warm vanity sconce bar
    put('wood', '#3d4856', availW * 0.18, 0.40, backZ, 0.74, 0.80, 0.46);
    putShaker('wood', '#465363', '#313b47', availW * 0.18 - 0.18, 0.40, backZ + 0.238, 0.33, 0.64, 0.022, 0.042);
    putShaker('wood', '#465363', '#313b47', availW * 0.18 + 0.18, 0.40, backZ + 0.238, 0.33, 0.64, 0.022, 0.042);
    putOgee('matte', '#f8fafc', availW * 0.18, 0.822, backZ, 0.78, 0.042, 0.49, 0.011);
    putCyl('metal', '#cbd2d9', 0.012, 0.012, 0.15, availW * 0.18, 0.90, backZ - 0.14);
    put('metal', '#e2e8f0', availW * 0.18, 1.32, backZ - 0.21, 0.62, 0.64, 0.018);
    put('emissive', '#fff1c2', availW * 0.18, 1.70, backZ - 0.19, 0.52, 0.045, 0.05);
    // Alcove soaking tub + frameless tempered-glass shower screen + chrome rain showerhead + towel bar
    const tubX = -availW * 0.5 + 0.46;
    const tubD = Math.min(1.32, availD * 0.56);
    put('matte', '#f8fafc', tubX, 0.23, 0.26, 0.70, 0.46, tubD);
    put('matte', '#dbe4ee', tubX, 0.445, 0.26, 0.54, 0.045, Math.min(1.14, availD * 0.48));
    put('glass', '#bae6fd', tubX + 0.34, 1.16, 0.26 - tubD * 0.22, 0.016, 1.38, tubD * 0.52);
    putCyl('metal', '#cbd5e1', 0.012, 0.012, 1.05, tubX - 0.26, 1.38, 0.26 - tubD * 0.42);
    putCyl('metal', '#e2e8f0', 0.11, 0.11, 0.022, tubX - 0.12, 1.94, 0.26 - tubD * 0.42);
    // Chrome towel bar + folded white bath towel
    put('metal', '#cbd5e1', availW * 0.44, 1.12, 0.28, 0.04, 0.022, 0.52);
    put('matte', '#f1f5f9', availW * 0.43, 0.96, 0.28, 0.05, 0.32, 0.44);
    return;
  }

  if (roomType === 'primary_bed' || roomType === 'bedroom') {
    const isPrimary = roomType === 'primary_bed';
    const bedW = isPrimary ? Math.min(1.56, availW * 0.56) : Math.min(1.14, availW * 0.52);
    const bedD = Math.min(1.90, availD * 0.70);
    const headZ = -bedD * 0.42;
    put('matte', isPrimary ? '#dcd4c6' : '#cbd5e1', 0, 0.024, 0.08, Math.min(availW * 0.8, bedW + 0.65), 0.012, Math.min(availD * 0.78, bedD + 0.25));
    put('wood', '#6e472b', 0, 0.18, 0.04, bedW + 0.08, 0.24, bedD);
    put('matte', '#f8fafc', 0, 0.39, 0.05, bedW, 0.20, bedD - 0.08);
    put('matte', isPrimary ? '#35546e' : '#2f6f6d', 0, 0.42, 0.34, bedW + 0.03, 0.18, bedD * 0.54);
    put('wood', '#5a3820', 0, 0.62, headZ - 0.04, bedW + 0.12, 0.94, 0.09);
    if (isPrimary) {
      put('matte', '#e2dcd2', -bedW * 0.24, 0.53, headZ + 0.22, bedW * 0.38, 0.11, 0.32, 0.18, 0, 0);
      put('matte', '#e2dcd2', bedW * 0.24, 0.53, headZ + 0.22, bedW * 0.38, 0.11, 0.32, 0.18, 0, 0);
      // Terracotta velvet lumbar bolster pillow & folded bouclé throw blanket across foot of bed
      put('matte', '#b86245', 0, 0.52, headZ + 0.40, bedW * 0.46, 0.09, 0.16, 0.12, 0, 0);
      put('matte', '#dfd5c5', 0, 0.515, bedD * 0.30, bedW + 0.05, 0.042, 0.36);
      for (const side of [-1, 1]) {
        const nx = side * (bedW * 0.5 + 0.27);
        if (Math.abs(nx) + 0.20 < availW * 0.5) {
          put('wood', '#6e472b', nx, 0.26, headZ + 0.14, 0.38, 0.48, 0.36);
          putCyl('metal', '#d4a64a', 0.055, 0.075, 0.04, nx, 0.52, headZ + 0.14);
          putCyl('emissive', '#ffe8ad', 0.09, 0.12, 0.18, nx, 0.63, headZ + 0.14);
        }
      }
      if (availD >= 2.25) {
        put('wood', '#5c3c24', 0, 0.20, bedD * 0.5 + 0.18, bedW * 0.78, 0.26, 0.32);
        put('matte', '#d6cfc2', 0, 0.35, bedD * 0.5 + 0.18, bedW * 0.76, 0.08, 0.30);
      }
    } else {
      put('matte', '#e2dcd2', 0, 0.53, headZ + 0.22, bedW * 0.58, 0.11, 0.32, 0.18, 0, 0);
      put('matte', '#dfd5c5', 0, 0.515, bedD * 0.28, bedW + 0.04, 0.038, 0.32);
    }
    // Tall CNC-Routed Shaker wardrobe armoire along -X perimeter when width permits
    if (availW >= 2.35) {
      const wx = -availW * 0.5 + 0.28;
      putChamfer('wood', '#eae5dc', wx, 0.94, 0.38, 0.44, 1.88, 0.76, 0.008);
      putShaker('wood', '#f2ede4', '#ded8cc', wx + 0.228, 0.94, 0.19, 0.36, 1.74, 0.022, 0.048, Math.PI * 0.5);
      putShaker('wood', '#f2ede4', '#ded8cc', wx + 0.228, 0.94, 0.57, 0.36, 1.74, 0.022, 0.048, Math.PI * 0.5);
      put('metal', '#d4a64a', wx + 0.244, 0.98, 0.33, 0.018, 0.18, 0.02);
      put('metal', '#d4a64a', wx + 0.244, 0.98, 0.43, 0.018, 0.18, 0.02);
    }
    return;
  }

  if (roomType === 'office') {
    const deskW = Math.min(1.52, availW * 0.64);
    const deskZ = -availD * 0.28;
    putOgee('wood', '#6c4529', 0, 0.74, deskZ, deskW, 0.048, 0.66, 0.013);
    putChamfer('metal', '#222830', -deskW * 0.44, 0.37, deskZ, 0.045, 0.72, 0.58, 0.005);
    putChamfer('metal', '#222830', deskW * 0.44, 0.37, deskZ, 0.045, 0.72, 0.58, 0.005);
    // Under-desk braided DisplayPort & power cable whip routed into rear J-channel tray
    putHookup('#1e293b', '#d4a64a', [
      [-0.24, 0.72, deskZ - 0.18],
      [0, 0.64, deskZ - 0.24],
      [0.24, 0.72, deskZ - 0.18],
    ], 0.009);
    for (const mx of [-0.28, 0.28]) {
      put('metal', '#181e26', mx, 1.02, deskZ - 0.14, 0.50, 0.31, 0.028, 0, mx > 0 ? -0.14 : 0.14, 0);
      put('emissive', '#38bdf8', mx, 1.02, deskZ - 0.122, 0.46, 0.27, 0.01, 0, mx > 0 ? -0.14 : 0.14, 0);
      put('metal', '#334155', mx, 0.82, deskZ - 0.16, 0.06, 0.14, 0.08);
    }
    // Felt desk mat, anodized aluminum mechanical keyboard, wireless mouse & brass architect desk lamp
    put('matte', '#27303b', 0, 0.768, deskZ + 0.11, 0.68, 0.006, 0.28);
    put('metal', '#cbd5e1', -0.05, 0.776, deskZ + 0.12, 0.32, 0.014, 0.115);
    put('metal', '#94a3b8', 0.20, 0.776, deskZ + 0.12, 0.062, 0.018, 0.105);
    putCyl('metal', '#d4a64a', 0.065, 0.075, 0.018, deskW * 0.38, 0.774, deskZ - 0.12);
    putCyl('metal', '#d4a64a', 0.008, 0.008, 0.34, deskW * 0.38, 0.94, deskZ - 0.12);
    putCyl('emissive', '#ffe8ad', 0.05, 0.085, 0.07, deskW * 0.34, 1.09, deskZ - 0.08);
    putCyl('metal', '#222830', 0.03, 0.03, 0.38, 0, 0.22, deskZ + 0.56);
    put('matte', '#2b3440', 0, 0.44, deskZ + 0.56, 0.48, 0.07, 0.46);
    put('matte', '#2b3440', 0, 0.72, deskZ + 0.76, 0.44, 0.50, 0.07);
    const bkX = -availW * 0.5 + 0.24;
    putChamfer('wood', '#5a3921', bkX, 0.86, 0.18, 0.32, 1.68, Math.min(1.1, availD * 0.46), 0.008);
    put('matte', '#c2593f', bkX + 0.03, 1.18, 0.08, 0.22, 0.24, 0.36);
    put('matte', '#3b6e8c', bkX + 0.03, 0.76, 0.24, 0.22, 0.24, 0.42);
    return;
  }

  if (roomType === 'dining') {
    const tblW = Math.min(1.56, availW * 0.62);
    const tblD = Math.min(0.92, availD * 0.48);
    put('matte', '#dcd3c4', 0, 0.024, 0, Math.min(availW * 0.78, tblW + 0.64), 0.012, Math.min(availD * 0.76, tblD + 0.64));
    putOgee('wood', '#8c5e35', 0, 0.75, 0, tblW, 0.052, tblD, 0.014);
    // Linen table runner & ceramic centerpiece bowl
    put('matte', '#ebe5d8', 0, 0.780, 0, tblW * 0.76, 0.006, 0.26);
    putCyl('matte', '#f8fafc', 0.13, 0.07, 0.065, 0, 0.814, 0);
    for (const [lx, lz] of [
      [-tblW * 0.42, -tblD * 0.4],
      [tblW * 0.42, -tblD * 0.4],
      [-tblW * 0.42, tblD * 0.4],
      [tblW * 0.42, tblD * 0.4],
    ]) {
      putChamfer('wood', '#734b28', lx, 0.37, lz, 0.062, 0.72, 0.062, 0.007);
    }
    for (const cxOff of [-tblW * 0.25, tblW * 0.25]) {
      for (const side of [-1, 1]) {
        const chZ = side * (tblD * 0.5 + 0.22);
        put('wood', '#6e472b', cxOff, 0.44, chZ, 0.42, 0.045, 0.40);
        put('wood', '#6e472b', cxOff, 0.22, chZ, 0.38, 0.40, 0.36);
        put('wood', '#5c3a21', cxOff, 0.70, chZ + side * 0.18, 0.40, 0.48, 0.045);
      }
    }
    // Ceiling canopy + twin brass suspension rods supporting linear dining chandelier
    put('metal', '#222830', 0, 2.385, 0, tblW * 0.44, 0.02, 0.08);
    putCyl('metal', '#d4a64a', 0.005, 0.005, 0.47, -tblW * 0.18, 2.14, 0);
    putCyl('metal', '#d4a64a', 0.005, 0.005, 0.47, tblW * 0.18, 2.14, 0);
    put('metal', '#d4a64a', 0, 1.915, 0, tblW * 0.64, 0.026, 0.105);
    put('emissive', '#ffe9ad', 0, 1.88, 0, tblW * 0.62, 0.048, 0.095);
    return;
  }

  if (roomType === 'garage') {
    put('matte', '#8b929a', 0, 0.012, 0, availW - 0.18, 0.018, availD - 0.18);
    const backZ = -availD * 0.5 + 0.38;
    put('metal', '#262d36', -0.35, 0.44, backZ, 1.48, 0.86, 0.56);
    putOgee('wood', '#b98952', -0.35, 0.89, backZ, 1.56, 0.055, 0.62, 0.013);
    putChamfer('matte', '#b91c1c', 0.88, 0.48, backZ + 0.04, 0.76, 0.92, 0.50, 0.008);
    for (let dr = 0; dr < 4; dr++) {
      put('metal', '#cbd5e1', 0.88, 0.22 + dr * 0.20, backZ + 0.30, 0.64, 0.022, 0.02);
    }
    put('wood', '#8c6b48', -0.35, 1.38, backZ - 0.25, 1.44, 0.68, 0.03);
    return;
  }

  if (roomType === 'laundry') {
    const backZ = -availD * 0.5 + 0.36;
    put('matte', '#64748b', 0, 0.024, backZ + 0.52, Math.min(1.68, availW * 0.72), 0.012, 0.56);
    const hasSink = availW >= 2.05;
    const pairCenterX = hasSink ? -0.26 : 0;
    for (const side of [-1, 1]) {
      const mx = pairCenterX + side * 0.325;
      putChamfer('matte', '#f1f5f9', mx, 0.42, backZ, 0.61, 0.84, 0.58, 0.010);
      put('metal', '#1e293b', mx, 0.76, backZ + 0.295, 0.58, 0.12, 0.02);
      put('emissive', '#38bdf8', mx + 0.16, 0.76, backZ + 0.308, 0.11, 0.045, 0.01);
      put('metal', '#475569', mx, 0.40, backZ + 0.295, 0.38, 0.38, 0.028);
      put('glass', '#7dd3fc', mx, 0.40, backZ + 0.312, 0.28, 0.28, 0.016);
    }
    // 4" Rigid aluminum dryer exhaust duct & braided hot/cold washer hoses routed behind machines
    putHookup('#cbd5e1', '#94a3b8', [
      [pairCenterX + 0.32, 0.24, backZ - 0.30],
      [pairCenterX + 0.34, 0.58, backZ - 0.29],
      [pairCenterX + 0.28, 0.96, backZ - 0.30],
    ], 0.036);
    const counterW = hasSink ? 1.82 : 1.30;
    putOgee('wood', '#b68652', hasSink ? 0.02 : 0, 0.865, backZ, counterW, 0.050, 0.62, 0.013);
    if (hasSink) {
      const sx = 0.64;
      put('wood', '#eae5dc', sx, 0.42, backZ, 0.52, 0.84, 0.58);
      putShaker('wood', '#f2ede4', '#ded8cc', sx, 0.40, backZ + 0.298, 0.46, 0.64, 0.022, 0.044);
      put('matte', '#f8fafc', sx, 0.896, backZ, 0.42, 0.05, 0.42);
      putCyl('metal', '#cbd5e1', 0.012, 0.012, 0.20, sx, 1.00, backZ - 0.14);
    }
    put('wood', '#eae5dc', hasSink ? 0.02 : 0, 1.70, backZ - 0.13, counterW, 0.60, 0.32);
    putCyl('wood', '#a97c50', 0.20, 0.16, 0.44, Math.min(availW * 0.36, 0.78), 0.22, 0.42);
    return;
  }

  if (roomType === 'sunroom') {
    put('matte', '#e4dccb', 0, 0.024, 0, availW * 0.74, 0.012, availD * 0.68);
    put('wood', '#a97c50', 0, 0.24, -0.36, Math.min(1.48, availW * 0.58), 0.34, 0.68);
    put('matte', '#f4f1ea', 0, 0.42, -0.34, Math.min(1.40, availW * 0.54), 0.14, 0.62);
    putCyl('wood', '#9c6f44', 0.38, 0.32, 0.42, 0, 0.22, 0.36);
    putCyl('glass', '#bae6fd', 0.46, 0.46, 0.028, 0, 0.44, 0.36);
    for (const px of [-availW * 0.34, availW * 0.34]) {
      putCyl('matte', '#b4532a', 0.19, 0.14, 0.34, px, 0.18, 0.52);
      putCyl('matte', '#2f6b3c', 0.26, 0.10, 0.56, px, 0.58, 0.52);
    }
    return;
  }

  if (roomType === 'theater') {
    // Dolby Home Theater Cinema: Acoustic charcoal carpet, 85" cinema screen, dual subwoofers/towers, acoustic wall panels & tiered leather recliners
    const scrZ = -availD * 0.5 + 0.18;
    const scrW = Math.min(1.88, availW * 0.74);
    put('matte', '#1f242d', 0, 0.024, 0.04, availW * 0.84, 0.014, availD * 0.80);
    // 85" Widescreen cinema frame + warm ambient bias glow + walnut A/V rack
    put('metal', '#111827', 0, 1.24, scrZ, scrW, 0.96, 0.036);
    put('emissive', '#60a5fa', 0, 1.24, scrZ + 0.022, scrW - 0.08, 0.88, 0.012);
    put('wood', '#4a301d', 0, 0.25, scrZ + 0.22, Math.min(1.36, scrW * 0.82), 0.38, 0.38);
    put('metal', '#1e293b', 0, 0.47, scrZ + 0.24, 0.54, 0.08, 0.16); // center channel speaker
    for (const side of [-1, 1]) {
      const spX = side * Math.min(availW * 0.40, scrW * 0.5 + 0.18);
      put('metal', '#181e26', spX, 0.48, scrZ + 0.20, 0.22, 0.88, 0.26);
      putCyl('metal', '#b45309', 0.068, 0.068, 0.02, spX, 0.68, scrZ + 0.335);
      putCyl('metal', '#b45309', 0.078, 0.078, 0.02, spX, 0.36, scrZ + 0.335);
      // Ribbed acoustic wall panels
      put('matte', '#334155', side * (availW * 0.5 - 0.05), 1.24, 0.06, 0.035, 0.92, Math.min(1.2, availD * 0.5));
    }
    // Tiered plush cognac leather theater recliner row (+ rear riser row when room depth >= 2.15m)
    const seatCount = availW >= 2.45 ? 3 : 2;
    const rows = availD >= 2.15 ? [0.16, 0.84] : [0.36];
    rows.forEach((rzOff, rIdx) => {
      const baseH = rIdx === 1 ? 0.14 : 0;
      if (rIdx === 1) {
        put('matte', '#161b22', 0, 0.08, rzOff, Math.min(availW * 0.8, seatCount * 0.66 + 0.2), 0.14, 0.72);
      }
      for (let s = 0; s < seatCount; s++) {
        const sx = (s - (seatCount - 1) * 0.5) * 0.62;
        put('matte', '#5c341e', sx, baseH + 0.24, rzOff, 0.54, 0.26, 0.56);
        put('matte', '#6e3f24', sx, baseH + 0.56, rzOff + 0.20, 0.52, 0.46, 0.14, -0.14, 0, 0);
        put('matte', '#4a2917', sx - 0.26, baseH + 0.36, rzOff, 0.08, 0.24, 0.54);
        put('matte', '#4a2917', sx + 0.26, baseH + 0.36, rzOff, 0.08, 0.24, 0.54);
        putCyl('metal', '#cbd5e1', 0.032, 0.032, 0.015, sx + 0.26, baseH + 0.49, rzOff - 0.16);
      }
    });
    return;
  }

  if (roomType === 'gym') {
    // Fitness & Power Rack Gym: Rubber gym tiles, steel power squat rack + loaded Olympic barbell, weight bench, motorized treadmill & mirror
    put('matte', '#22272f', 0, 0.020, 0, availW * 0.84, 0.014, availD * 0.82);
    const rackX = -Math.min(0.62, availW * 0.24);
    const rackZ = -availD * 0.22;
    const rw = Math.min(1.06, availW * 0.42);
    // 4 heavy steel uprights + pull-up crossbars + base skids
    for (const sx of [-rw * 0.5, rw * 0.5]) {
      put('metal', '#1e242c', rackX + sx, 0.05, rackZ, 0.06, 0.06, 0.88);
      for (const sz of [-0.38, 0.38]) {
        put('metal', '#1e242c', rackX + sx, 0.98, rackZ + sz, 0.055, 1.88, 0.055);
      }
      put('metal', '#dc2626', rackX + sx, 0.62, rackZ, 0.05, 0.05, 0.74); // safety spotter arms
    }
    put('metal', '#dc2626', rackX, 1.88, rackZ - 0.38, rw + 0.06, 0.05, 0.05);
    put('metal', '#1e242c', rackX, 1.88, rackZ + 0.38, rw + 0.06, 0.05, 0.05);
    // Chrome Olympic barbell + cast-iron bumper plates
    const barW = Math.min(1.56, availW * 0.64);
    put('metal', '#cbd5e1', rackX, 1.18, rackZ + 0.41, barW, 0.028, 0.028);
    for (const side of [-1, 1]) {
      put('matte', '#111827', rackX + side * (rw * 0.5 + 0.10), 1.18, rackZ + 0.41, 0.042, 0.36, 0.36);
      put('matte', '#b91c1c', rackX + side * (rw * 0.5 + 0.155), 1.18, rackZ + 0.41, 0.032, 0.28, 0.28);
    }
    // Padded adjustable weight bench
    put('metal', '#1e242c', rackX, 0.20, rackZ + 0.36, 0.28, 0.34, 0.88);
    put('matte', '#1f2937', rackX, 0.40, rackZ + 0.36, 0.30, 0.07, 0.92);
    // Motorized treadmill on +X side
    const tmX = Math.min(0.68, availW * 0.26);
    const tmZ = 0.12;
    put('metal', '#334155', tmX, 0.09, tmZ, 0.68, 0.12, 1.32);
    put('matte', '#111827', tmX, 0.16, tmZ + 0.04, 0.52, 0.025, 1.14);
    put('metal', '#1e242c', tmX - 0.29, 0.62, tmZ - 0.52, 0.045, 1.04, 0.055, -0.14, 0, 0);
    put('metal', '#1e242c', tmX + 0.29, 0.62, tmZ - 0.52, 0.045, 1.04, 0.055, -0.14, 0, 0);
    put('metal', '#1e293b', tmX, 1.12, tmZ - 0.46, 0.64, 0.22, 0.24, -0.35, 0, 0);
    put('emissive', '#38bdf8', tmX, 1.14, tmZ - 0.43, 0.26, 0.11, 0.02, -0.35, 0, 0);
    // Full-length fitness wall mirror along rear wall
    put('glass', '#bae6fd', 0, 1.18, -availD * 0.5 + 0.08, Math.min(1.6, availW * 0.62), 1.32, 0.018);
    return;
  }

  if (roomType === 'bunk_room') {
    // Kids Timber Bunk Bedroom: Twin-over-twin solid pine bunk bed with guardrails & climbing ladder, cubby storage & study desk
    put('matte', '#dbeafe', 0, 0.024, 0.08, availW * 0.76, 0.012, availD * 0.72);
    const bunkW = Math.min(1.04, availW * 0.46);
    const bunkD = Math.min(1.82, availD * 0.74);
    const bunkX = -availW * 0.5 + bunkW * 0.5 + 0.20;
    // 4 solid pine corner posts
    for (const [px, pz] of [
      [-bunkW * 0.5 + 0.04, -bunkD * 0.5 + 0.04],
      [bunkW * 0.5 - 0.04, -bunkD * 0.5 + 0.04],
      [-bunkW * 0.5 + 0.04, bunkD * 0.5 - 0.04],
      [bunkW * 0.5 - 0.04, bunkD * 0.5 - 0.04],
    ]) {
      put('wood', '#c49660', bunkX + px, 0.86, pz, 0.068, 1.72, 0.068);
    }
    // Lower & upper bunk bed frames, mattresses, duvets & pillows
    for (const [lvlY, quiltHex] of [
      [0.30, '#2563eb'],
      [1.24, '#0d9488'],
    ] as const) {
      put('wood', '#b98952', bunkX, lvlY, 0, bunkW, 0.09, bunkD);
      put('matte', '#f8fafc', bunkX, lvlY + 0.11, 0, bunkW - 0.08, 0.14, bunkD - 0.08);
      put('matte', quiltHex, bunkX, lvlY + 0.13, 0.22, bunkW - 0.06, 0.13, bunkD * 0.56);
      put('matte', '#fef3c7', bunkX, lvlY + 0.21, -bunkD * 0.34, bunkW * 0.56, 0.08, 0.26, 0.15, 0, 0);
    }
    // Upper safety guardrails + 4-rung hooked climbing ladder
    put('wood', '#c49660', bunkX + bunkW * 0.5 - 0.03, 1.54, -0.22, 0.035, 0.055, bunkD * 0.68);
    put('wood', '#c49660', bunkX, 1.54, -bunkD * 0.5 + 0.03, bunkW, 0.055, 0.035);
    const ladZ = bunkD * 0.28;
    put('wood', '#a97942', bunkX + bunkW * 0.5 + 0.04, 0.78, ladZ - 0.16, 0.036, 1.48, 0.045);
    put('wood', '#a97942', bunkX + bunkW * 0.5 + 0.04, 0.78, ladZ + 0.16, 0.036, 1.48, 0.045);
    for (let r = 0; r < 4; r++) {
      put('wood', '#a97942', bunkX + bunkW * 0.5 + 0.04, 0.30 + r * 0.32, ladZ, 0.036, 0.034, 0.30);
    }
    // Kids study desk, chair & colorful toy cubby organizer on +X side
    const deskX = Math.min(availW * 0.5 - 0.44, bunkX + bunkW * 0.5 + 0.68);
    put('wood', '#eae5dc', deskX, 0.66, -availD * 0.24, 0.78, 0.042, 0.48);
    put('wood', '#c49660', deskX - 0.34, 0.33, -availD * 0.24, 0.045, 0.64, 0.44);
    put('wood', '#c49660', deskX + 0.34, 0.33, -availD * 0.24, 0.045, 0.64, 0.44);
    putCyl('emissive', '#fde68a', 0.09, 0.09, 0.16, deskX + 0.22, 0.78, -availD * 0.28);
    put('wood', '#eae5dc', deskX, 0.42, availD * 0.26, 0.72, 0.78, 0.34);
    put('matte', '#f97316', deskX - 0.18, 0.26, availD * 0.27, 0.26, 0.24, 0.30);
    put('matte', '#3b82f6', deskX + 0.18, 0.60, availD * 0.27, 0.26, 0.24, 0.30);
    return;
  }

  if (roomType === 'pantry') {
    // Butler Pantry & Mudroom: Slate runner, built-in Shaker hall-tree coat cubbies & oak boot bench, stocked pantry shelves & glass beverage cooler
    const backZ = -availD * 0.5 + 0.34;
    put('matte', '#475569', 0, 0.022, 0.18, availW * 0.74, 0.012, availD * 0.58);
    // Shaker Mudroom Hall-Tree Bench on -X half
    const mudW = Math.min(1.02, availW * 0.44);
    const mudX = -availW * 0.24;
    put('wood', '#f1efe9', mudX, 0.96, backZ - 0.12, mudW, 1.88, 0.16);
    put('wood', '#f1efe9', mudX, 0.22, backZ + 0.06, mudW, 0.42, 0.46);
    putShaker('wood', '#f6f4ee', '#e3dfd6', mudX - mudW * 0.24, 0.22, backZ + 0.298, mudW * 0.44, 0.34, 0.020, 0.038);
    putShaker('wood', '#f6f4ee', '#e3dfd6', mudX + mudW * 0.24, 0.22, backZ + 0.298, mudW * 0.44, 0.34, 0.020, 0.038);
    putOgee('wood', '#9f6e3c', mudX, 0.45, backZ + 0.07, mudW + 0.04, 0.046, 0.48, 0.011); // solid routed ogee oak boot bench seat
    for (const hx of [-mudW * 0.3, 0, mudW * 0.3]) {
      put('metal', '#1e242c', mudX + hx, 1.34, backZ - 0.02, 0.026, 0.08, 0.05); // forged coat hooks
    }
    // Butler's Pantry Shelving, Routed Ogee Quartz Prep Counter & Glass-Door Wine/Beverage Cooler on +X half
    const panW = Math.min(1.06, availW * 0.44);
    const panX = availW * 0.24;
    put('wood', '#334155', panX - panW * 0.24, 0.43, backZ + 0.04, panW * 0.48, 0.86, 0.54);
    putShaker('wood', '#3d4c60', '#293545', panX - panW * 0.24, 0.43, backZ + 0.318, panW * 0.44, 0.68, 0.022, 0.042);
    // Undercounter chamfered stainless & tinted-glass beverage chiller
    putChamfer('metal', '#64748b', panX + panW * 0.25, 0.43, backZ + 0.04, panW * 0.48, 0.86, 0.54, 0.008);
    put('glass', '#38bdf8', panX + panW * 0.25, 0.43, backZ + 0.315, panW * 0.40, 0.72, 0.018);
    putOgee('matte', '#f8fafc', panX, 0.885, backZ + 0.04, panW + 0.04, 0.046, 0.58, 0.012);
    // Open walnut pantry shelves stocked with canisters, mason jars & woven baskets
    for (const sy of [1.24, 1.56, 1.86]) {
      put('wood', '#7c4e29', panX, sy, backZ - 0.05, panW, 0.034, 0.32);
    }
    putCyl('glass', '#fde68a', 0.065, 0.065, 0.18, panX - 0.26, 1.35, backZ - 0.04);
    putCyl('matte', '#e2e8f0', 0.07, 0.07, 0.20, panX - 0.06, 1.36, backZ - 0.04);
    put('wood', '#a97c50', panX + 0.22, 1.35, backZ - 0.04, 0.28, 0.18, 0.24);
    put('matte', '#c2410c', panX - 0.18, 1.67, backZ - 0.04, 0.24, 0.19, 0.22);
    putCyl('matte', '#f8fafc', 0.068, 0.068, 0.19, panX + 0.16, 1.67, backZ - 0.04);
  }
}

export interface MultiFloorBuildConfig {
  stage: number;
  style: number;
  storyCount: HouseStoryCount;
  activeFloorView: HouseActiveFloorView;
  wingMode: HouseWingMode;
  roomSchedule: HouseRoomSlotSpec[];
  hasCustomRoomOverrides: boolean;
  windowStyle: HouseWindowStyle;
  isCutaway: boolean;
  includeCutawayWallWindow: boolean;
  patioPergolaInstalled?: boolean;
  atticLadderOpen?: boolean;
  yardLandscapeInstalled?: boolean;
  studCollector?: BearingStudCollector;
  slabBatch: ConstructionBatcher;
  frameBatch: ConstructionBatcher;
  shellBatch: ConstructionBatcher;
  cutawayBatch: ConstructionBatcher;
  roofOverloadBatch: ConstructionBatcher;
  mepBatch: ConstructionBatcher;
  finBatch: ConstructionBatcher;
}

/**
 * Populates upper floors (`F2`, `F3`), stairwell `shape.holes` subfloor & drywall ceiling plates, framed staircases,
 * modular East (`+X`) and Rear (`-Z`) wings, elevated roof/gable framing/MEP risers, 12 modular room programs,
 * and optional backyard pergola/BBQ, fold-down attic ladder, and yard fence/planter packages.
 * All geometry streams into the shared tier batchers so total draw calls stay strictly `<= 17`!
 */
export function buildMultiFloorAndWingsGeometry(cfg: MultiFloorBuildConfig): void {
  const {
    stage,
    style,
    storyCount,
    activeFloorView,
    wingMode,
    roomSchedule,
    hasCustomRoomOverrides,
    windowStyle,
    isCutaway,
    includeCutawayWallWindow,
    patioPergolaInstalled = false,
    atticLadderOpen = false,
    yardLandscapeInstalled = false,
    studCollector,
    slabBatch,
    frameBatch,
    shellBatch,
    cutawayBatch,
    roofOverloadBatch,
    mepBatch,
    finBatch,
  } = cfg;

  const W = HOUSE_DIMS.slabWidthM; // 6.4
  const D = HOUSE_DIMS.slabDepthM; // 5.2
  const slabH = HOUSE_DIMS.slabHeightM; // 0.16
  const wallH = HOUSE_DIMS.wallHeightM; // 2.44
  const wt = HOUSE_DIMS.wallThicknessM; // 0.14
  const rise = 1.56;

  const hasEast = wingMode === 1 || wingMode === 3;
  const hasRear = wingMode === 2 || wingMode === 3;
  const maxVisibleFloor =
    activeFloorView === 'all' ? storyCount : (Math.min(storyCount, activeFloorView) as 1 | 2 | 3);
  const showTopRoof = activeFloorView === 'all';
  const isBaseline1F = storyCount === 1 && wingMode === 0 && !hasCustomRoomOverrides;

  const sidingCol = style === 2 ? '#4d6473' : '#e5e0d5';
  const sidShadow = style === 2 ? '#3b4e5a' : '#d6d0c4';
  const trimCol = '#f8f6f2';
  const roofCol = style === 2 ? '#2c333c' : '#3a3f47';
  const shingleAlt = style === 2 ? '#222830' : '#464d56';
  const deckCol = '#9b6b43';

  const slotOf = (id: string): HouseRoomType =>
    roomSchedule.find((s) => s.slotId === id)?.roomType ?? 'living';

  // Stairwell opening coordinates in core (+X rear-center bay, clear of F1 East/Rear doorways & front window)
  const stairHole = { cx: 2.38, cz: -0.52, w: 1.02, d: 2.24 };
  const floorBaseY = (f: 1 | 2 | 3) => slabH + (f - 1) * HOUSE_STORY_PITCH_M;

  // ---------------------------------------------------------------------------
  // 1. MULTI-STORY CHIMNEY EXTENSION & UPPER CORE STORIES (F2, F3)
  // ---------------------------------------------------------------------------
  if (stage >= 3 && (storyCount > 1 || !showTopRoof)) {
    // Extend masonry chimney stack up to the top visible story (or above elevated roof ridge)
    const topWallTopY = floorBaseY(maxVisibleFloor) + wallH;
    const targetTopY = showTopRoof ? floorBaseY(storyCount) + wallH + rise + 0.42 : topWallTopY + 0.25;
    const base1FTopY = slabH + wallH + rise + 0.42;
    if (targetTopY > base1FTopY + 0.05) {
      const extH = targetTopY - (slabH + wallH);
      const chX = -W * 0.5 - 0.18;
      const chZ = 1.28;
      const brickCol = style === 2 ? '#6e7378' : '#8e4a3b';
      const brickAlt = style === 2 ? '#5a6066' : '#7b3e31';
      slabBatch.addBox('masonry', brickCol, 0.58, extH, 0.72, chX, slabH + wallH + extH * 0.5, chZ);
      slabBatch.addBox('masonry', brickAlt, 0.64, 0.10, 0.78, chX, targetTopY - 0.08, chZ);
      slabBatch.addBox('masonry', '#b5babf', 0.68, 0.06, 0.82, chX, targetTopY + 0.02, chZ);
      slabBatch.addCylinder('masonry', '#9b5946', 0.12, 0.12, 0.18, 12, chX, targetTopY + 0.13, chZ);
    }
  }

  // Interior staircase flights (`F1->F2` shown when Floor 2+ visible; `F2->F3` shown when Floor 3 visible)
  if (storyCount >= 2 && maxVisibleFloor >= 2) {
    addInteriorStaircaseFlight(
      frameBatch,
      finBatch,
      stage,
      floorBaseY(1),
      HOUSE_STORY_PITCH_M,
      stairHole.cx,
      stairHole.cz + stairHole.d * 0.5 - 0.06,
      stairHole.cz - stairHole.d * 0.5 + 0.06,
    );
  }
  if (storyCount >= 3 && maxVisibleFloor >= 3) {
    addInteriorStaircaseFlight(
      frameBatch,
      finBatch,
      stage,
      floorBaseY(2),
      HOUSE_STORY_PITCH_M,
      stairHole.cx,
      stairHole.cz + stairHole.d * 0.5 - 0.06,
      stairHole.cz - stairHole.d * 0.5 + 0.06,
    );
  }

  // Upper Core Floors (`f = 2..maxVisibleFloor`)
  for (let f = 2 as 2 | 3; f <= maxVisibleFloor; f = (f + 1) as 2 | 3) {
    const fY = floorBaseY(f);
    const joistBottomY = fY - HOUSE_JOIST_DECK_M;
    const hasRearOnThisFloor = hasRear && f === 2;
    const hasEastTerraceDoor = hasEast && f === 2;

    // 2x10 Inter-floor joists & rim joists with stairwell trimmer framing
    if (stage >= 2) {
      const joistH = 0.14;
      const jy = joistBottomY + joistH * 0.5;
      frameBatch.addBox('wood', '#b98e58', W - 0.08, joistH, 0.045, 0, jy, D * 0.5 - 0.06);
      frameBatch.addBox('wood', '#b98e58', W - 0.08, joistH, 0.045, 0, jy, -D * 0.5 + 0.06);
      for (let jz = -D * 0.5 + 0.42; jz <= D * 0.5 - 0.42; jz += 0.44) {
        const inHoleZ =
          jz > stairHole.cz - stairHole.d * 0.5 - 0.04 &&
          jz < stairHole.cz + stairHole.d * 0.5 + 0.04;
        if (inHoleZ) {
          const spanW = stairHole.cx - stairHole.w * 0.5 - (-W * 0.5 + 0.08);
          frameBatch.addBox(
            'wood',
            '#caa06a',
            spanW,
            joistH,
            0.042,
            -W * 0.5 + 0.08 + spanW * 0.5,
            jy,
            jz,
          );
        } else {
          frameBatch.addBox('wood', '#caa06a', W - 0.16, joistH, 0.042, 0, jy, jz);
        }
      }
      // Upper story 2x4 exterior stud walls (drop camera-facing +Z / +X walls to 0.88m dollhouse sill when isolating this floor!)
      const isPlanCutFloor = activeFloorView === f;
      const frontEastH = isPlanCutFloor ? 0.88 : wallH;
      addFramedStudWall(
        frameBatch,
        -1.5,
        fY,
        D * 0.5 - 0.07,
        3.3,
        frontEastH,
        0,
        isPlanCutFloor
          ? undefined
          : {
              kind: 'window',
              cx: -0.1,
              w: HOUSE_DIMS.windowWidthM,
              h: 1.16,
            },
        studCollector,
        f,
      );
      addFramedStudWall(
        frameBatch,
        1.65,
        fY,
        D * 0.5 - 0.07,
        3.0,
        frontEastH,
        0,
        isPlanCutFloor
          ? undefined
          : {
              kind: 'window',
              cx: 0.1,
              w: HOUSE_DIMS.windowWidthM,
              h: 1.16,
            },
        studCollector,
        f,
      );
      addFramedStudWall(
        frameBatch,
        0,
        fY,
        -D * 0.5 + 0.07,
        W - 0.08,
        wallH,
        0,
        hasRearOnThisFloor
          ? { kind: 'door', cx: 0.52, w: 1.44, h: 2.04 }
          : { kind: 'window', cx: -1.4, w: HOUSE_DIMS.windowWidthM, h: 0.96, sillY: 1.06 },
        studCollector,
        f,
      );
      addFramedStudWall(
        frameBatch,
        -W * 0.5 + 0.07,
        fY,
        0,
        D - 0.16,
        wallH,
        Math.PI * 0.5,
        {
          kind: 'window',
          cx: 0,
          w: 1.2,
          h: 1.15,
        },
        studCollector,
        f,
      );
      if (!isCutaway) {
        addFramedStudWall(
          frameBatch,
          W * 0.5 - 0.07,
          fY,
          0,
          D - 0.16,
          frontEastH,
          -Math.PI * 0.5,
          isPlanCutFloor
            ? undefined
            : hasEastTerraceDoor
              ? { kind: 'door', cx: 1.36, w: 0.92, h: 2.04 }
              : { kind: 'window', cx: 0, w: 1.2, h: 1.15 },
          studCollector,
          f,
        );
      }
    }

    // Subfloor structural plate with TRUE positive-determinant `shape.holes` stairwell opening + exterior siding
    const isPlanCutFloor = activeFloorView === f;
    const frontEastWallH = isPlanCutFloor ? 0.88 : wallH;
    if (stage >= 3) {
      const subDeckGeo = makeHorizontalPlateWithHolesGeo(W - 0.06, D - 0.06, 0.045, [stairHole]);
      shellBatch.addGeo('matte', subDeckGeo, '#dfd8cb', new THREE.Matrix4().makeTranslation(0, fY - 0.045, 0));

      // Crisp architectural belly-band trim separating stories
      shellBatch.addBox('matte', trimCol, W + 0.10, 0.16, 0.04, 0, fY - 0.08, D * 0.5 + 0.018);
      shellBatch.addBox('matte', trimCol, W + 0.10, 0.16, 0.04, 0, fY - 0.08, -D * 0.5 - 0.018);
      shellBatch.addBox('matte', trimCol, 0.04, 0.16, D + 0.10, -W * 0.5 - 0.018, fY - 0.08, 0);
      if (!isCutaway) {
        cutawayBatch.addBox('matte', trimCol, 0.04, 0.16, D + 0.10, W * 0.5 + 0.018, fY - 0.08, 0);
      }

      // Upper Front Wall (+Z) — full wall with twin windows, or 0.88m dollhouse plan sill when isolating this floor
      const upFrontOpenings = isPlanCutFloor
        ? []
        : [
            { cx: -1.6, cy: HOUSE_DIMS.windowSillM + 0.58, w: HOUSE_DIMS.windowWidthM, h: 1.16 },
            { cx: 1.75, cy: HOUSE_DIMS.windowSillM + 0.58, w: HOUSE_DIMS.windowWidthM, h: 1.16 },
          ];
      const upFrontGeo = makeWallWithHolesGeo(W, frontEastWallH, wt, upFrontOpenings);
      shellBatch.addGeo('matte', upFrontGeo, sidingCol, new THREE.Matrix4().makeTranslation(0, fY, D * 0.5 - wt * 0.5));
      if (isPlanCutFloor) {
        shellBatch.addBox('matte', trimCol, W + 0.06, 0.045, wt + 0.04, 0, fY + frontEastWallH + 0.02, D * 0.5 - wt * 0.5);
      }

      // Upper Back Wall (-Z)
      const upBackOpenings = hasRearOnThisFloor
        ? [
            { cx: -1.95, cy: 1.06 + 0.48, w: 0.96, h: 0.96 },
            { cx: 0.52, cy: 1.02, w: 1.44, h: 2.04 },
          ]
        : [
            { cx: -1.4, cy: 1.06 + 0.48, w: HOUSE_DIMS.windowWidthM, h: 0.96 },
            { cx: 1.1, cy: 1.06 + 0.48, w: 1.04, h: 0.96 },
          ];
      const upBackGeo = makeWallWithHolesGeo(W, wallH, wt, upBackOpenings);
      shellBatch.addGeo('matte', upBackGeo, sidingCol, new THREE.Matrix4().makeTranslation(0, fY, -D * 0.5 + wt * 0.5));

      // Upper West Wall (-X)
      const upRightGeo = makeWallWithHolesGeo(D, wallH, wt, [
        { cx: 0, cy: HOUSE_DIMS.windowSillM + 0.575, w: 1.2, h: 1.15 },
      ]);
      shellBatch.addGeo(
        'matte',
        upRightGeo,
        sidingCol,
        new THREE.Matrix4().makeRotationY(Math.PI * 0.5).setPosition(-W * 0.5 + wt * 0.5, fY, 0),
      );

      // Upper East Wall (+X) — peelable with cutaway, or 0.88m dollhouse plan sill when isolating this floor
      if (!isCutaway) {
        const upLeftOpenings = isPlanCutFloor
          ? []
          : hasEastTerraceDoor
            ? [
                { cx: 1.36, cy: 1.01, w: 0.92, h: 2.02 },
                { cx: -1.15, cy: HOUSE_DIMS.windowSillM + 0.575, w: 1.08, h: 1.15 },
              ]
            : [{ cx: 0, cy: HOUSE_DIMS.windowSillM + 0.575, w: 1.2, h: 1.15 }];
        const upLeftGeo = makeWallWithHolesGeo(D, frontEastWallH, wt, upLeftOpenings);
        cutawayBatch.addGeo(
          'matte',
          upLeftGeo,
          sidingCol,
          new THREE.Matrix4().makeRotationY(-Math.PI * 0.5).setPosition(W * 0.5 - wt * 0.5, fY, 0),
        );
        if (isPlanCutFloor) {
          cutawayBatch.addBox('matte', trimCol, wt + 0.04, 0.045, D + 0.06, W * 0.5 - wt * 0.5, fY + frontEastWallH + 0.02, 0);
        }
      }

      // Corner trim boards & subtle clapboard shadow lines
      for (const [cx, cz] of [
        [-W * 0.5, D * 0.5],
        [W * 0.5, D * 0.5],
        [-W * 0.5, -D * 0.5],
        [W * 0.5, -D * 0.5],
      ]) {
        if (isCutaway && cx > 0 && cz > 0) continue;
        const cornerH = isPlanCutFloor && (cx > 0 || cz > 0) ? frontEastWallH : wallH;
        const target = !isCutaway && cx > 0 ? cutawayBatch : shellBatch;
        target.addBox('matte', trimCol, 0.16, cornerH + 0.04, 0.16, cx, fY + cornerH * 0.5, cz);
      }
      if (style !== 2) {
        for (let r = 0; r < 10; r++) {
          const rowOff = 0.16 + r * 0.24;
          if (!isPlanCutFloor || rowOff < frontEastWallH - 0.06) {
            shellBatch.addBox('matte', sidShadow, W - 0.08, 0.022, 0.02, 0, fY + rowOff, D * 0.5 + 0.011);
          }
          shellBatch.addBox('matte', sidShadow, W - 0.08, 0.022, 0.02, 0, fY + rowOff, -D * 0.5 - 0.011);
          shellBatch.addBox('matte', sidShadow, 0.02, 0.022, D - 0.08, -W * 0.5 - 0.011, fY + rowOff, 0);
          if (!isCutaway && (!isPlanCutFloor || rowOff < frontEastWallH - 0.06)) {
            cutawayBatch.addBox('matte', sidShadow, 0.02, 0.022, D - 0.08, W * 0.5 + 0.011, fY + rowOff, 0);
          }
        }
      }
    }

    // Extend MEP wet-wall PVC & PEX risers up into upper stories
    if (stage >= 4) {
      mepBatch.addCylinder('metal', '#f1f5f9', 0.042, 0.042, HOUSE_STORY_PITCH_M, 10, -2.1, fY + wallH * 0.45, -0.58);
      mepBatch.addCylinder('metal', '#dc2626', 0.016, 0.016, 1.9, 8, -1.94, fY + 0.9, -0.58);
      mepBatch.addCylinder('metal', '#2563eb', 0.016, 0.016, 1.9, 8, -1.86, fY + 0.9, -0.58);
      mepBatch.addBox('metal', '#eab308', 4.4, 0.018, 0.018, -0.35, fY + 2.22, -D * 0.5 + 0.2);
    }

    // Upper finished hardwood floor with TRUE stairwell cutout, guardrail, windows & ceiling lights
    if (stage >= 5) {
      const finFloorGeo = makeHorizontalPlateWithHolesGeo(W - 0.26, D - 0.26, 0.028, [stairHole]);
      finBatch.addGeo('wood', finFloorGeo, '#b58856', new THREE.Matrix4().makeTranslation(0, fY, 0));

      addUpperStairwellGuardrail(
        finBatch,
        fY + 0.028,
        stairHole.cx - stairHole.w * 0.5,
        stairHole.cx + stairHole.w * 0.5,
        stairHole.cz - stairHole.d * 0.5,
        stairHole.cz + stairHole.d * 0.5,
      );

      // Upper vinyl windows (skip front & east windows when front/east walls are dropped for floor-plan cutaway)
      if (!isPlanCutFloor) {
        addCasedWindowAssembly(finBatch, -1.6, fY + HOUSE_DIMS.windowSillM + 0.58, D * 0.5 - wt * 0.5, HOUSE_DIMS.windowWidthM, 1.16, 0, trimCol, windowStyle);
        addCasedWindowAssembly(finBatch, 1.75, fY + HOUSE_DIMS.windowSillM + 0.58, D * 0.5 - wt * 0.5, HOUSE_DIMS.windowWidthM, 1.16, 0, trimCol, windowStyle);
      }
      addCasedWindowAssembly(
        finBatch,
        hasRearOnThisFloor ? -1.95 : -1.4,
        fY + 1.06 + 0.48,
        -D * 0.5 + wt * 0.5,
        hasRearOnThisFloor ? 0.96 : HOUSE_DIMS.windowWidthM,
        0.96,
        Math.PI,
        trimCol,
        windowStyle,
      );
      if (!hasRearOnThisFloor) {
        addCasedWindowAssembly(finBatch, 1.1, fY + 1.06 + 0.48, -D * 0.5 + wt * 0.5, 1.04, 0.96, Math.PI, trimCol, windowStyle);
      }
      addCasedWindowAssembly(finBatch, -W * 0.5 + wt * 0.5, fY + HOUSE_DIMS.windowSillM + 0.575, 0, 1.2, 1.15, -Math.PI * 0.5, trimCol, windowStyle);
      if (includeCutawayWallWindow && !isPlanCutFloor) {
        if (hasEastTerraceDoor) {
          // Glazed French balcony door opening onto 2F East Wing Terrace (proper perimeter casing + sky-blue glass + muntins!)
          const dZ = 1.36;
          finBatch.addBox('matte', trimCol, 0.055, 0.085, 1.08, W * 0.5 + 0.012, fY + 2.06, dZ);
          finBatch.addBox('matte', trimCol, 0.055, 2.06, 0.08, W * 0.5 + 0.012, fY + 1.03, dZ - 0.50);
          finBatch.addBox('matte', trimCol, 0.055, 2.06, 0.08, W * 0.5 + 0.012, fY + 1.03, dZ + 0.50);
          finBatch.addBox('matte', '#2c343d', 0.052, 1.98, 0.08, W * 0.5 - 0.03, fY + 1.00, dZ - 0.40);
          finBatch.addBox('matte', '#2c343d', 0.052, 1.98, 0.08, W * 0.5 - 0.03, fY + 1.00, dZ + 0.40);
          finBatch.addBox('matte', '#2c343d', 0.052, 0.10, 0.86, W * 0.5 - 0.03, fY + 1.94, dZ);
          finBatch.addBox('matte', '#2c343d', 0.052, 0.28, 0.86, W * 0.5 - 0.03, fY + 0.16, dZ);
          finBatch.addBox('glass', '#9fd0ec', 0.024, 1.60, 0.72, W * 0.5 - 0.022, fY + 1.10, dZ);
          finBatch.addBox('matte', trimCol, 0.036, 1.60, 0.022, W * 0.5 - 0.016, fY + 1.10, dZ);
          finBatch.addBox('matte', trimCol, 0.036, 0.022, 0.72, W * 0.5 - 0.016, fY + 1.10, dZ);
          finBatch.addBox('metal', '#d4a64a', 0.065, 0.14, 0.03, W * 0.5 + 0.008, fY + 0.98, dZ + 0.34);
          addCasedWindowAssembly(finBatch, W * 0.5 - wt * 0.5, fY + HOUSE_DIMS.windowSillM + 0.575, -1.15, 1.08, 1.15, Math.PI * 0.5, trimCol, windowStyle);
        } else {
          addCasedWindowAssembly(finBatch, W * 0.5 - wt * 0.5, fY + HOUSE_DIMS.windowSillM + 0.575, 0, 1.2, 1.15, Math.PI * 0.5, trimCol, windowStyle);
        }
      }

      if (!isPlanCutFloor) {
        // Flush ceiling-mounted brass & LED dome fixture (seated squarely against the drywall ceiling underside)
        finBatch.addCylinder('metal', '#d4a64a', 0.19, 0.17, 0.036, 16, -1.4, fY + wallH - 0.042, 0.9);
        finBatch.addCylinder('emissive', '#fff1c2', 0.15, 0.15, 0.022, 16, -1.4, fY + wallH - 0.064, 0.9);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. ELEVATED MAIN GABLE ROOF, GABLE STUD FRAMING, ATTIC LADDER & FLASHED MEP
  // ---------------------------------------------------------------------------
  const atticHatchHole = { cx: -0.25, cz: 0.15, w: 0.68, d: 1.24 };
  if (showTopRoof) {
    const roofBaseY = floorBaseY(storyCount) + wallH;
    const pitch = Math.atan2(rise, W * 0.5);
    const halfSpan = W * 0.5 + 0.42;
    const slopeLen = Math.hypot(halfSpan, rise + 0.18);
    const roofMidY = roofBaseY + rise * 0.5 + 0.08;
    const roofMidX = halfSpan * 0.48;

    if (stage >= 2) {
      // Rear (-Z) gable-end 16" OC vertical stud framing
      addGableEndStudFraming(frameBatch, 0, roofBaseY, -D * 0.5 + 0.08, W + 0.08, rise, 'full');
      // Interior Fink W-web roof trusses (`i = 1..5`; peel `+Z` cutaway trusses cleanly in cutaway mode)
      for (let i = 1; i <= 5; i++) {
        const tz = -D * 0.5 + 0.15 + (i / 6) * (D - 0.3);
        if (isCutaway && tz > 0.65) continue;
        addTimberRoofTruss(frameBatch, 0, roofBaseY, tz, W + 0.08, rise);
      }
      // Front (+Z) gable-end framing: half-gable on `-X` when cutaway so front roof slope rests on real framing!
      addGableEndStudFraming(
        frameBatch,
        0,
        roofBaseY,
        D * 0.5 - 0.08,
        W + 0.08,
        rise,
        isCutaway ? 'west_half' : 'full',
      );
      // Continuous 2x8 structural ridge board
      frameBatch.addBox('wood', '#b58b56', 0.048, 0.16, D + 0.2, 0, roofBaseY + rise - 0.10, 0);

      // Optional Fold-Down 3-Section Timber Attic Ladder, OSB Attic Catwalk Decking & Storage Totes
      if (atticLadderOpen) {
        const deckY = roofBaseY + 0.098;
        // OSB catwalk storage deck across truss bottom chords (leaving hatch opening unobstructed)
        frameBatch.addBox('wood', '#c49a63', 1.32, 0.024, 1.56, -0.25, deckY, -1.32);
        frameBatch.addBox('wood', '#c49a63', 0.88, 0.024, 2.84, 0.96, deckY, -0.58);
        // Heavy-duty lidded attic storage totes (charcoal base + yellow snap lids)
        for (const [tx, tz] of [
          [-0.44, -1.48],
          [0.06, -1.52],
          [0.98, -1.24],
        ] as const) {
          finBatch.addBox('matte', '#1f242c', 0.44, 0.28, 0.58, tx, deckY + 0.15, tz);
          finBatch.addBox('matte', '#eab308', 0.46, 0.045, 0.60, tx, deckY + 0.30, tz);
        }
        // Attic safety guardrail around hatch perimeter
        frameBatch.addBox('wood', '#b98e58', 0.045, 0.72, 0.045, -0.62, deckY + 0.36, -0.48);
        frameBatch.addBox('wood', '#b98e58', 0.045, 0.72, 0.045, 0.12, deckY + 0.36, -0.48);
        frameBatch.addBox('wood', '#b98e58', 0.78, 0.045, 0.045, -0.25, deckY + 0.70, -0.48);

        // Unfolded 3-section pine attic access ladder dropping through `atticHatchHole` to top story floor
        const topFloorY = floorBaseY(storyCount) + 0.028;
        const ladTopY = roofBaseY - 0.01;
        const ladTopZ = atticHatchHole.cz - atticHatchHole.d * 0.5 + 0.12; // -0.35
        const ladBotZ = ladTopZ + 1.18; // +0.83
        const ladRise = ladTopY - topFloorY;
        const ladRun = ladBotZ - ladTopZ;
        const ladLen = Math.hypot(ladRun, ladRise);
        const ladPitch = Math.atan2(ladRise, ladRun); // climbs toward -Z (same sign convention as addInteriorStaircaseFlight)
        const ladMidY = (topFloorY + ladTopY) * 0.5;
        const ladMidZ = (ladTopZ + ladBotZ) * 0.5;
        const ladW = 0.48;
        for (const sx of [-ladW * 0.5, ladW * 0.5]) {
          frameBatch.addBox('wood', '#d1aa76', 0.032, 0.092, ladLen, atticHatchHole.cx + sx, ladMidY, ladMidZ, ladPitch, 0, 0);
          // Red powder-coated steel folding hinge brackets & spring arms
          frameBatch.addBox('metal', '#dc2626', 0.042, 0.11, 0.12, atticHatchHole.cx + sx, topFloorY + ladRise * 0.34, ladBotZ - ladRun * 0.34, ladPitch, 0, 0);
          frameBatch.addBox('metal', '#dc2626', 0.042, 0.11, 0.12, atticHatchHole.cx + sx, topFloorY + ladRise * 0.67, ladBotZ - ladRun * 0.67, ladPitch, 0, 0);
          frameBatch.addBox('metal', '#475569', 0.018, 0.52, 0.024, atticHatchHole.cx + sx, ladTopY - 0.18, ladTopZ + 0.22, -0.45, 0, 0);
        }
        // Steel safety handrail along right stringer + 10 grooved pine ladder treads
        frameBatch.addBox('metal', '#dc2626', 0.026, 0.026, ladLen * 0.58, atticHatchHole.cx + ladW * 0.5 + 0.03, ladMidY + 0.34, ladMidZ - 0.14, ladPitch, 0, 0);
        const rungs = 10;
        for (let r = 1; r <= rungs; r++) {
          const t = r / (rungs + 1);
          const ry = topFloorY + t * ladRise;
          const rz = ladBotZ - t * ladRun;
          frameBatch.addBox('wood', '#b5844e', ladW - 0.02, 0.026, 0.095, atticHatchHole.cx, ry, rz);
        }
        // Dropped insulated hatch door leaf hanging open parallel to ladder upper back
        finBatch.addBox('matte', '#f7f5f0', atticHatchHole.w - 0.04, 0.032, atticHatchHole.d - 0.06, atticHatchHole.cx, ladTopY - 0.42, ladTopZ + 0.38, ladPitch, 0, 0);
      }
    }

    if (stage >= 3) {
      // Rear (-Z) full gable siding + rear louvered attic gable vent
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-W * 0.5, 0);
      gableShape.lineTo(W * 0.5, 0);
      gableShape.lineTo(0, rise);
      gableShape.closePath();
      shellBatch.addExtrude('matte', sidingCol, gableShape, wt, 0, roofBaseY, -D * 0.5 + wt * 0.5);
      shellBatch.addBox('matte', trimCol, 0.58, 0.40, 0.045, 0, roofBaseY + 0.72, -D * 0.5 - 0.015);
      shellBatch.addBox('matte', '#2e353d', 0.44, 0.28, 0.036, 0, roofBaseY + 0.72, -D * 0.5 - 0.026);
      for (let lv = -2; lv <= 2; lv++) {
        shellBatch.addBox('matte', trimCol, 0.42, 0.018, 0.044, 0, roofBaseY + 0.72 + lv * 0.052, -D * 0.5 - 0.03, -0.35, 0, 0);
      }

      // Front (+Z) gable: `-X` half-triangle ALWAYS clads `shellBatch` so front `-X` roof slope never overhangs empty air!
      const westHalfGable = new THREE.Shape();
      westHalfGable.moveTo(-W * 0.5, 0);
      westHalfGable.lineTo(0, 0);
      westHalfGable.lineTo(0, rise);
      westHalfGable.closePath();
      shellBatch.addExtrude('matte', sidingCol, westHalfGable, wt, 0, roofBaseY, D * 0.5 - wt * 0.5);

      if (!isCutaway) {
        const eastHalfGable = new THREE.Shape();
        eastHalfGable.moveTo(0, 0);
        eastHalfGable.lineTo(W * 0.5, 0);
        eastHalfGable.lineTo(0, rise);
        eastHalfGable.closePath();
        cutawayBatch.addExtrude('matte', sidingCol, eastHalfGable, wt, 0, roofBaseY, D * 0.5 - wt * 0.5);
        cutawayBatch.addBox('matte', trimCol, 0.62, 0.44, 0.05, 0, roofBaseY + 0.72, D * 0.5 + 0.015);
        cutawayBatch.addBox('matte', '#2e353d', 0.48, 0.30, 0.04, 0, roofBaseY + 0.72, D * 0.5 + 0.028);
        for (let lv = -2; lv <= 2; lv++) {
          cutawayBatch.addBox('matte', trimCol, 0.46, 0.02, 0.048, 0, roofBaseY + 0.72 + lv * 0.055, D * 0.5 + 0.032, 0.35, 0, 0);
        }
      }

      shellBatch.addBox('matte', roofCol, slopeLen * 0.52, 0.09, D + 0.68, -roofMidX - Math.cos(pitch) * slopeLen * 0.24, roofMidY - Math.sin(pitch) * slopeLen * 0.24, 0, 0, 0, pitch);
      roofOverloadBatch.addBox('matte', roofCol, slopeLen * 0.48, 0.09, D + 0.68, -roofMidX + Math.cos(pitch) * slopeLen * 0.26, roofMidY + Math.sin(pitch) * slopeLen * 0.26, 0, 0, 0, pitch);
      const numCourses = 11;
      for (let c = 0; c < numCourses; c++) {
        const f = -0.46 + (c / (numCourses - 1)) * 0.92;
        const dx = Math.cos(pitch) * (f * slopeLen);
        const dy = Math.sin(pitch) * (f * slopeLen);
        const nx = -Math.sin(pitch) * 0.052;
        const ny = Math.cos(pitch) * 0.052;
        const targetRoofBatch = c >= 5 ? roofOverloadBatch : shellBatch;
        targetRoofBatch.addBox(
          'matte',
          c % 2 === 0 ? shingleAlt : roofCol,
          (slopeLen / numCourses) * 0.88,
          0.026,
          D + 0.66,
          -roofMidX + dx + nx,
          roofMidY + dy + ny,
          0,
          0,
          0,
          pitch,
        );
      }

      const rearLeftD = isCutaway ? D * 0.42 : (D + 0.68) * 0.42;
      const rearLeftZ = isCutaway ? -D * 0.30 : -(D + 0.68) * 0.29;
      shellBatch.addBox('matte', roofCol, slopeLen, 0.09, rearLeftD, roofMidX, roofMidY, rearLeftZ, 0, 0, -pitch);
      for (let c = 0; c < numCourses; c++) {
        const f = -0.46 + (c / (numCourses - 1)) * 0.92;
        const dx = Math.cos(-pitch) * (f * slopeLen);
        const dy = Math.sin(-pitch) * (f * slopeLen);
        const nx = -Math.sin(-pitch) * 0.052;
        const ny = Math.cos(-pitch) * 0.052;
        shellBatch.addBox(
          'matte',
          c % 2 === 0 ? shingleAlt : roofCol,
          (slopeLen / numCourses) * 0.88,
          0.026,
          rearLeftD - 0.02,
          roofMidX + dx + nx,
          roofMidY + dy + ny,
          rearLeftZ,
          0,
          0,
          -pitch,
        );
      }
      if (!isCutaway) {
        const frontLeftD = (D + 0.68) * 0.58;
        const frontLeftZ = (D + 0.68) * 0.21;
        cutawayBatch.addBox('matte', roofCol, slopeLen, 0.09, frontLeftD, roofMidX, roofMidY, frontLeftZ, 0, 0, -pitch);
        for (let c = 0; c < numCourses; c++) {
          const f = -0.46 + (c / (numCourses - 1)) * 0.92;
          const dx = Math.cos(-pitch) * (f * slopeLen);
          const dy = Math.sin(-pitch) * (f * slopeLen);
          const nx = -Math.sin(-pitch) * 0.052;
          const ny = Math.cos(-pitch) * 0.052;
          cutawayBatch.addBox(
            'matte',
            c % 2 === 0 ? shingleAlt : roofCol,
            (slopeLen / numCourses) * 0.88,
            0.026,
            frontLeftD - 0.02,
            roofMidX + dx + nx,
            roofMidY + dy + ny,
            frontLeftZ,
            0,
            0,
            -pitch,
          );
        }
      }

      const fullDownspoutH = roofBaseY - slabH - 0.04;
      roofOverloadBatch.addBox('matte', '#4b535e', 0.28, 0.095, D + 0.72, 0, roofBaseY + rise + 0.135, 0);
      // Individual lapped architectural ridge-cap saddle tiles + baffled ridge vent shadow line
      const ridgeLen = D + 0.70;
      const ridgeTiles = 14;
      const tileD = ridgeLen / ridgeTiles;
      for (let rt = 0; rt < ridgeTiles; rt++) {
        const rz = -ridgeLen * 0.5 + (rt + 0.5) * tileD;
        roofOverloadBatch.addBox(
          'matte',
          rt % 2 === 0 ? shingleAlt : '#3d4550',
          0.31,
          0.028,
          tileD * 0.90,
          0,
          roofBaseY + rise + 0.194 + (rt % 2) * 0.004,
          rz,
        );
      }
      // -X eave fascia, horizontal vented soffit board, K-style gutter, hanger brackets & strapped downspout
      shellBatch.addBox('matte', trimCol, 0.08, 0.14, D + 0.72, -halfSpan - 0.01, roofBaseY - 0.12, 0);
      shellBatch.addBox('matte', trimCol, 0.42, 0.026, D + 0.64, -W * 0.5 - 0.21, roofBaseY - 0.18, 0);
      shellBatch.addBox('matte', '#2a3038', 0.10, 0.095, D + 0.74, -halfSpan - 0.06, roofBaseY - 0.16, 0);
      for (let gb = -3; gb <= 3; gb++) {
        shellBatch.addBox('matte', '#586575', 0.115, 0.016, 0.024, -halfSpan - 0.06, roofBaseY - 0.108, gb * 0.88);
      }
      shellBatch.addBox('matte', '#2a3038', 0.068, fullDownspoutH, 0.068, -W * 0.5 - 0.07, slabH + fullDownspoutH * 0.5, D * 0.5 - 0.14);
      for (const strapFrac of [0.22, 0.54, 0.86]) {
        shellBatch.addBox('matte', '#475569', 0.084, 0.024, 0.084, -W * 0.5 - 0.066, slabH + fullDownspoutH * strapFrac, D * 0.5 - 0.14);
      }
      shellBatch.addBox('matte', '#2a3038', 0.18, 0.068, 0.068, -W * 0.5 - 0.16, 0.07, D * 0.5 - 0.14, 0, 0, 0.25);
      // Symmetric +X eave fascia, soffit & gutter when envelope is closed
      if (!isCutaway && !(hasEast && storyCount === 1)) {
        cutawayBatch.addBox('matte', trimCol, 0.08, 0.14, D + 0.72, halfSpan + 0.01, roofBaseY - 0.12, 0);
        cutawayBatch.addBox('matte', trimCol, 0.42, 0.026, D + 0.64, W * 0.5 + 0.21, roofBaseY - 0.18, 0);
        cutawayBatch.addBox('matte', '#2a3038', 0.10, 0.095, D + 0.74, halfSpan + 0.06, roofBaseY - 0.16, 0);
        for (let gb = -3; gb <= 3; gb++) {
          cutawayBatch.addBox('matte', '#586575', 0.115, 0.016, 0.024, halfSpan + 0.06, roofBaseY - 0.108, gb * 0.88);
        }
      }

      // Rear (-Z) rake trim boards + Front (+Z) `-X` rake trim board ALWAYS present; `+X` front rake on `cutawayBatch`
      shellBatch.addBox('matte', trimCol, slopeLen + 0.06, 0.13, 0.045, -roofMidX, roofMidY - 0.01, -D * 0.5 - 0.32, 0, 0, pitch);
      shellBatch.addBox('matte', trimCol, slopeLen + 0.06, 0.13, 0.045, roofMidX, roofMidY - 0.01, -D * 0.5 - 0.32, 0, 0, -pitch);
      shellBatch.addBox('matte', trimCol, slopeLen + 0.06, 0.13, 0.045, -roofMidX, roofMidY - 0.01, D * 0.5 + 0.32, 0, 0, pitch);
      if (!isCutaway) {
        cutawayBatch.addBox('matte', trimCol, slopeLen + 0.06, 0.13, 0.045, roofMidX, roofMidY - 0.01, D * 0.5 + 0.32, 0, 0, -pitch);
      }
    }

    // Attic HVAC trapeze hanger straps, branch flex-ducts & roof-flashed 3" PVC DWV plumbing vent stack
    if (stage >= 4) {
      const hvacY = roofBaseY + 0.26;
      const rafterUnderAt40 = roofBaseY + rise * (1 - 0.4 / (W * 0.5)) - 0.06;
      const strapH = Math.max(0.18, rafterUnderAt40 - (hvacY + 0.11));
      // Galvanized trapeze hanger straps & crossbar cradles suspending attic HVAC trunk from rafters
      for (const hz of [-1.75, -0.85, 0.05, 0.95]) {
        mepBatch.addBox('metal', '#94a3b8', 0.44, 0.022, 0.032, 0.4, hvacY - 0.13, hz);
        for (const sx of [0.20, 0.60]) {
          mepBatch.addBox('metal', '#94a3b8', 0.018, strapH, 0.024, sx, hvacY + 0.11 + strapH * 0.5, hz);
        }
        // Sheet-metal standing Pittsburgh duct seam flange
        mepBatch.addBox('metal', '#cbd5e1', 0.385, 0.265, 0.018, 0.4, hvacY, hz);
      }
      // Insulated cylindrical flex-duct branches curving from trunk plenum down into ceiling supply register boots
      const ductTargets: Array<[number, number]> = [
        [-1.15, 0.65],
        [1.25, 0.75],
        [-1.45, -1.25],
      ];
      for (const [rx, rz] of ductTargets) {
        const sideSign = rx < 0.4 ? -1 : 1;
        const startX = 0.4 + sideSign * 0.19;
        const startZ = Math.max(-2.0, Math.min(1.2, rz * 0.65));
        mepBatch.addTube(
          'metal',
          '#9ca3af',
          [
            [startX, hvacY, startZ],
            [startX + sideSign * 0.38, hvacY - 0.03, (startZ + rz) * 0.5],
            [rx, roofBaseY + 0.13, rz],
            [rx, roofBaseY + 0.03, rz],
          ],
          0.072,
          12,
          8,
        );
        // Galvanized ceiling diffuser boot sitting flush atop ceiling drywall
        mepBatch.addBox('metal', '#64748b', 0.24, 0.07, 0.24, rx, roofBaseY + 0.035, rz);
      }

      // Continuous 3" PVC DWV plumbing vent stack penetrating through `-X` roof slope + black EPDM flashing boot
      const ventX = -2.1;
      const ventZ = -0.58;
      const ventRoofSurfY = roofBaseY + rise * (1 - Math.abs(ventX) / (W * 0.5)) + 0.10;
      const ventTopY = ventRoofSurfY + 0.34;
      const atticVentH = ventTopY - (roofBaseY - 0.15);
      mepBatch.addCylinder('metal', '#f1f5f9', 0.044, 0.044, atticVentH, 12, ventX, roofBaseY - 0.15 + atticVentH * 0.5, ventZ);
      // Sloped neoprene/lead roof jack flashing plate + storm collar
      shellBatch.addBox('matte', '#1e242c', 0.34, 0.022, 0.34, ventX, ventRoofSurfY + 0.015, ventZ, 0, 0, pitch);
      mepBatch.addCylinder('metal', '#1e242c', 0.056, 0.095, 0.11, 12, ventX, ventRoofSurfY + 0.065, ventZ);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. MODULAR EAST WING (`+X`, Garage / Sunroom / Suite + 2F Walk-Out Terrace)
  // ---------------------------------------------------------------------------
  if (hasEast) {
    const ewW = 3.20;
    const ewD = 4.56;
    const ewX = W * 0.5 + ewW * 0.5; // 4.80m
    const ewZ = -0.08;
    const eastType = slotOf('f1_east_wing');

    // East wing concrete slab & driveway apron
    slabBatch.addBox('masonry', '#989ea4', ewW + 0.16, slabH, ewD + 0.20, ewX, slabH * 0.5, ewZ);
    slabBatch.addBox('masonry', '#7f868d', ewW + 0.22, 0.035, ewD + 0.26, ewX, 0.0175, ewZ);
    if (eastType === 'garage') {
      slabBatch.addBox('masonry', '#a5abb2', 2.68, 0.055, 0.96, ewX, 0.0275, ewZ + ewD * 0.5 + 0.48);
    }

    const isF1PlanCut = activeFloorView === 1;
    const ewFrontEastH = isF1PlanCut ? 0.88 : wallH;

    if (stage >= 2) {
      addFramedStudWall(
        frameBatch,
        ewX,
        slabH,
        ewZ + ewD * 0.5 - 0.07,
        ewW - 0.08,
        ewFrontEastH,
        0,
        isF1PlanCut
          ? undefined
          : eastType === 'garage'
            ? { kind: 'door', cx: 0, w: 2.44, h: 2.10 }
            : { kind: 'window', cx: 0, w: eastType === 'sunroom' ? 2.10 : 1.22, h: eastType === 'sunroom' ? 1.44 : 1.22, sillY: eastType === 'sunroom' ? 0.62 : 0.92 },
        studCollector,
        1,
      );
      addFramedStudWall(
        frameBatch,
        ewX,
        slabH,
        ewZ - ewD * 0.5 + 0.07,
        ewW - 0.08,
        wallH,
        0,
        {
          kind: 'window',
          cx: 0,
          w: eastType === 'sunroom' ? 1.96 : 1.12,
          h: eastType === 'sunroom' ? 1.38 : 0.96,
          sillY: eastType === 'sunroom' ? 0.64 : 1.06,
        },
        studCollector,
        1,
      );
      if (!isCutaway) {
        addFramedStudWall(
          frameBatch,
          ewX + ewW * 0.5 - 0.07,
          slabH,
          ewZ,
          ewD - 0.16,
          ewFrontEastH,
          -Math.PI * 0.5,
          isF1PlanCut
            ? undefined
            : {
                kind: 'window',
                cx: 0,
                w: eastType === 'sunroom' ? 2.50 : 1.22,
                h: eastType === 'sunroom' ? 1.44 : 1.15,
                sillY: eastType === 'sunroom' ? 0.62 : 0.92,
              },
          studCollector,
          1,
        );
      }
      if (storyCount === 1 && showTopRoof) {
        for (let k = 0; k < 4; k++) {
          const tz = ewZ - ewD * 0.5 + 0.25 + (k / 3) * (ewD - 0.5);
          addTimberRoofTruss(frameBatch, ewX, slabH + wallH, tz, ewW + 0.04, 1.02);
        }
      }
    }

    if (stage >= 3) {
      const ewFrontOpenings = isF1PlanCut
        ? []
        : eastType === 'garage'
          ? [{ cx: 0, cy: 1.05, w: 2.44, h: 2.10 }]
          : eastType === 'sunroom'
            ? [{ cx: 0, cy: 1.34, w: 2.10, h: 1.44 }]
            : [{ cx: 0, cy: HOUSE_DIMS.windowSillM + 0.61, w: 1.22, h: 1.22 }];
      const ewFrontGeo = makeWallWithHolesGeo(ewW, ewFrontEastH, wt, ewFrontOpenings);
      shellBatch.addGeo('matte', ewFrontGeo, sidingCol, new THREE.Matrix4().makeTranslation(ewX, slabH, ewZ + ewD * 0.5 - wt * 0.5));
      if (isF1PlanCut) {
        shellBatch.addBox('matte', trimCol, ewW + 0.06, 0.045, wt + 0.04, ewX, slabH + ewFrontEastH + 0.02, ewZ + ewD * 0.5 - wt * 0.5);
      }

      const ewBackOpenings =
        eastType === 'sunroom'
          ? [{ cx: 0, cy: 1.33, w: 1.96, h: 1.38 }]
          : [{ cx: 0, cy: 1.06 + 0.48, w: 1.12, h: 0.96 }];
      const ewBackGeo = makeWallWithHolesGeo(ewW, wallH, wt, ewBackOpenings);
      shellBatch.addGeo('matte', ewBackGeo, sidingCol, new THREE.Matrix4().makeTranslation(ewX, slabH, ewZ - ewD * 0.5 + wt * 0.5));

      if (!isCutaway) {
        const ewSideOpenings = isF1PlanCut
          ? []
          : eastType === 'sunroom'
            ? [{ cx: 0, cy: 1.34, w: 2.50, h: 1.44 }]
            : [{ cx: 0, cy: HOUSE_DIMS.windowSillM + 0.575, w: 1.22, h: 1.15 }];
        const ewSideGeo = makeWallWithHolesGeo(ewD, ewFrontEastH, wt, ewSideOpenings);
        cutawayBatch.addGeo(
          'matte',
          ewSideGeo,
          sidingCol,
          new THREE.Matrix4().makeRotationY(-Math.PI * 0.5).setPosition(ewX + ewW * 0.5 - wt * 0.5, slabH, ewZ),
        );
        if (isF1PlanCut) {
          cutawayBatch.addBox('matte', trimCol, wt + 0.04, 0.045, ewD + 0.06, ewX + ewW * 0.5 - wt * 0.5, slabH + ewFrontEastH + 0.02, ewZ);
        }
      }

      shellBatch.addBox('matte', trimCol, 0.15, ewFrontEastH + 0.04, 0.15, ewX + ewW * 0.5, slabH + ewFrontEastH * 0.5, ewZ + ewD * 0.5);
      shellBatch.addBox('matte', trimCol, 0.15, ewFrontEastH + 0.04, 0.15, ewX + ewW * 0.5, slabH + ewFrontEastH * 0.5, ewZ - ewD * 0.5);

      if (storyCount === 1 && showTopRoof) {
        // Shed-to-gable East Wing roof tying cleanly into the main house eave
        const ewRise = 0.98;
        const ewSlopeLen = Math.hypot(ewW + 0.36, ewRise);
        const ewPitch = Math.atan2(ewRise, ewW + 0.36);
        shellBatch.addBox(
          'matte',
          roofCol,
          ewSlopeLen,
          0.085,
          ewD + 0.48,
          W * 0.5 + (ewW + 0.32) * 0.5,
          slabH + wallH + ewRise * 0.5 + 0.05,
          ewZ,
          0,
          0,
          -ewPitch,
        );
        shellBatch.addBox('matte', trimCol, ewSlopeLen + 0.04, 0.12, 0.045, W * 0.5 + (ewW + 0.32) * 0.5, slabH + wallH + ewRise * 0.5 + 0.04, ewZ + ewD * 0.5 + 0.23, 0, 0, -ewPitch);
        shellBatch.addBox('matte', trimCol, ewSlopeLen + 0.04, 0.12, 0.045, W * 0.5 + (ewW + 0.32) * 0.5, slabH + wallH + ewRise * 0.5 + 0.04, ewZ - ewD * 0.5 - 0.23, 0, 0, -ewPitch);
      } else if (storyCount >= 2 && maxVisibleFloor >= 2) {
        // 2nd-Floor Walk-Out Cedar Roof Terrace atop East Wing (hidden during F1 cutaway so East Wing rooms are open from above!)
        const terY = floorBaseY(2);
        shellBatch.addBox('matte', trimCol, ewW + 0.14, 0.20, ewD + 0.18, ewX, terY - 0.10, ewZ);
        for (let p = 0; p < 14; p++) {
            slabBatch.addBox(
              'wood',
              p % 2 === 0 ? deckCol : '#8c5d38',
              ewW - 0.12,
              0.032,
              ewD / 14 - 0.02,
              ewX,
              terY + 0.016,
              ewZ - ewD * 0.5 + 0.16 + p * (ewD / 14),
            );
          }
          // Terrace perimeter white corner posts & black architectural railing
          const railY = terY + 0.96;
          shellBatch.addBox('matte', '#222830', ewW + 0.04, 0.045, 0.045, ewX, railY, ewZ + ewD * 0.5 - 0.04);
          shellBatch.addBox('matte', '#222830', ewW + 0.04, 0.045, 0.045, ewX, railY, ewZ - ewD * 0.5 + 0.04);
          shellBatch.addBox('matte', '#222830', 0.045, 0.045, ewD, ewX + ewW * 0.5 - 0.04, railY, ewZ);
          for (let b = 0; b <= 10; b++) {
            const bx = W * 0.5 + 0.18 + (b / 10) * (ewW - 0.26);
            shellBatch.addBox('matte', '#222830', 0.022, 0.92, 0.022, bx, terY + 0.48, ewZ + ewD * 0.5 - 0.04);
            shellBatch.addBox('matte', '#222830', 0.022, 0.92, 0.022, bx, terY + 0.48, ewZ - ewD * 0.5 + 0.04);
          }
          for (let b = 0; b <= 12; b++) {
            const bz = ewZ - ewD * 0.5 + 0.14 + (b / 12) * (ewD - 0.28);
            shellBatch.addBox('matte', '#222830', 0.022, 0.92, 0.022, ewX + ewW * 0.5 - 0.04, terY + 0.48, bz);
          }
      }
    }

    if (stage >= 5) {
      if (eastType !== 'garage') {
        finBatch.addBox('wood', '#b58856', ewW - 0.20, 0.028, ewD - 0.22, ewX, slabH + 0.014, ewZ);
      }
      if (!isF1PlanCut) {
        if (eastType === 'garage') {
          // 8'×7' Insulated Carriage Sectional Overhead Garage Door + Upper 4-Lite Glass Panels + Hardware
          const gZ = ewZ + ewD * 0.5 - 0.04;
          finBatch.addBox('matte', trimCol, 2.64, 0.10, 0.06, ewX, slabH + 2.15, gZ + 0.02);
          finBatch.addBox('matte', trimCol, 0.10, 2.14, 0.06, ewX - 1.27, slabH + 1.07, gZ + 0.02);
          finBatch.addBox('matte', trimCol, 0.10, 2.14, 0.06, ewX + 1.27, slabH + 1.07, gZ + 0.02);
          for (let sec = 0; sec < 4; sec++) {
            const sy = slabH + 0.26 + sec * 0.52;
            finBatch.addBox('matte', '#f8fafc', 2.40, 0.49, 0.048, ewX, sy, gZ);
            if (sec < 3) {
              for (const px of [-0.82, -0.28, 0.28, 0.82]) {
                finBatch.addBox('matte', '#e2e8f0', 0.42, 0.34, 0.062, ewX + px, sy, gZ);
              }
            } else {
              // Top carriage section with 4 glass lites
              for (const px of [-0.82, -0.28, 0.28, 0.82]) {
                finBatch.addBox('glass', '#bae6fd', 0.42, 0.28, 0.056, ewX + px, sy + 0.02, gZ);
              }
            }
          }
          // Forged iron carriage garage hinges & pull handles
          for (const hx of [-1.12, 1.12]) {
            finBatch.addBox('metal', '#1e242c', 0.14, 0.032, 0.065, ewX + hx, slabH + 1.04, gZ + 0.01);
            finBatch.addBox('metal', '#1e242c', 0.14, 0.032, 0.065, ewX + hx, slabH + 1.56, gZ + 0.01);
          }
          finBatch.addBox('metal', '#1e242c', 0.032, 0.16, 0.07, ewX, slabH + 0.96, gZ + 0.015);
        } else {
          const fw = eastType === 'sunroom' ? 2.10 : 1.22;
          const fh = eastType === 'sunroom' ? 1.44 : 1.22;
          const fcy = eastType === 'sunroom' ? slabH + 1.34 : slabH + HOUSE_DIMS.windowSillM + 0.61;
          addCasedWindowAssembly(finBatch, ewX, fcy, ewZ + ewD * 0.5 - wt * 0.5, fw, fh, 0, trimCol, windowStyle);
        }
      }
      addCasedWindowAssembly(
        finBatch,
        ewX,
        eastType === 'sunroom' ? slabH + 1.33 : slabH + 1.06 + 0.48,
        ewZ - ewD * 0.5 + wt * 0.5,
        eastType === 'sunroom' ? 1.96 : 1.12,
        eastType === 'sunroom' ? 1.38 : 0.96,
        Math.PI,
        trimCol,
        windowStyle,
      );
      if (includeCutawayWallWindow && !isF1PlanCut) {
        addCasedWindowAssembly(
          finBatch,
          ewX + ewW * 0.5 - wt * 0.5,
          eastType === 'sunroom' ? slabH + 1.34 : slabH + HOUSE_DIMS.windowSillM + 0.575,
          ewZ,
          eastType === 'sunroom' ? 2.50 : 1.22,
          eastType === 'sunroom' ? 1.44 : 1.15,
          Math.PI * 0.5,
          trimCol,
          windowStyle,
        );
      }
      addModularRoomFurnishings(finBatch, eastType, ewX, slabH + 0.028, ewZ, ewW - 0.3, ewD - 0.3);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. MODULAR REAR WING (`-Z`, 1–2 Story Dining / Suite / Sunroom Addition)
  // ---------------------------------------------------------------------------
  if (hasRear) {
    const rwW = 4.36;
    const rwD = 2.60;
    const rwX = 0.52;
    const rwZ = -D * 0.5 - rwD * 0.5; // -3.90m
    const rearTotalStories = Math.min(storyCount, 2) as 1 | 2;
    const rearVisStories = Math.min(maxVisibleFloor, rearTotalStories) as 1 | 2;

    slabBatch.addBox('masonry', '#989ea4', rwW + 0.18, slabH, rwD + 0.16, rwX, slabH * 0.5, rwZ);
    slabBatch.addBox('masonry', '#7f868d', rwW + 0.24, 0.035, rwD + 0.22, rwX, 0.0175, rwZ);

    for (let rf = 1 as 1 | 2; rf <= rearVisStories; rf = (rf + 1) as 1 | 2) {
      const rfY = floorBaseY(rf);
      const rType = slotOf(`f${rf}_rear_wing`);

      if (stage >= 2) {
        if (rf === 2) {
          for (let jx = rwX - rwW * 0.5 + 0.2; jx <= rwX + rwW * 0.5 - 0.2; jx += 0.44) {
            frameBatch.addBox('wood', '#caa06a', 0.042, 0.14, rwD - 0.12, jx, rfY - 0.11, rwZ);
          }
        }
        addFramedStudWall(
          frameBatch,
          rwX,
          rfY,
          rwZ - rwD * 0.5 + 0.07,
          rwW - 0.08,
          wallH,
          0,
          {
            kind: 'window',
            cx: 0,
            w: rType === 'sunroom' ? 2.4 : 1.56,
            h: 1.18,
          },
          studCollector,
          rf,
        );
        addFramedStudWall(
          frameBatch,
          rwX - rwW * 0.5 + 0.07,
          rfY,
          rwZ,
          rwD - 0.14,
          wallH,
          Math.PI * 0.5,
          {
            kind: 'window',
            cx: 0,
            w: 1.04,
            h: 1.08,
          },
          studCollector,
          rf,
        );
        if (!isCutaway) {
          addFramedStudWall(
            frameBatch,
            rwX + rwW * 0.5 - 0.07,
            rfY,
            rwZ,
            rwD - 0.14,
            wallH,
            -Math.PI * 0.5,
            {
              kind: 'window',
              cx: 0,
              w: 1.04,
              h: 1.08,
            },
            studCollector,
            rf,
          );
        }
      }

      if (stage >= 3) {
        if (rf === 2) {
          shellBatch.addBox('matte', '#dfd8cb', rwW - 0.06, 0.045, rwD - 0.06, rwX, rfY - 0.045, rwZ);
          shellBatch.addBox('matte', trimCol, rwW + 0.08, 0.15, 0.04, rwX, rfY - 0.08, rwZ - rwD * 0.5 - 0.018);
        }
        const rwBackW = rType === 'sunroom' ? 2.4 : 1.56;
        const rwBackGeo = makeWallWithHolesGeo(rwW, wallH, wt, [
          { cx: 0, cy: HOUSE_DIMS.windowSillM + 0.59, w: rwBackW, h: 1.18 },
        ]);
        shellBatch.addGeo('matte', rwBackGeo, sidingCol, new THREE.Matrix4().makeTranslation(rwX, rfY, rwZ - rwD * 0.5 + wt * 0.5));

        const rwSideGeo = makeWallWithHolesGeo(rwD, wallH, wt, [
          { cx: 0, cy: HOUSE_DIMS.windowSillM + 0.54, w: 1.04, h: 1.08 },
        ]);
        shellBatch.addGeo(
          'matte',
          rwSideGeo,
          sidingCol,
          new THREE.Matrix4().makeRotationY(Math.PI * 0.5).setPosition(rwX - rwW * 0.5 + wt * 0.5, rfY, rwZ),
        );
        if (!isCutaway) {
          const rwEastGeo = makeWallWithHolesGeo(rwD, wallH, wt, [
            { cx: 0, cy: HOUSE_DIMS.windowSillM + 0.54, w: 1.04, h: 1.08 },
          ]);
          cutawayBatch.addGeo(
            'matte',
            rwEastGeo,
            sidingCol,
            new THREE.Matrix4().makeRotationY(-Math.PI * 0.5).setPosition(rwX + rwW * 0.5 - wt * 0.5, rfY, rwZ),
          );
        }
        shellBatch.addBox('matte', trimCol, 0.15, wallH + 0.04, 0.15, rwX - rwW * 0.5, rfY + wallH * 0.5, rwZ - rwD * 0.5);
        shellBatch.addBox('matte', trimCol, 0.15, wallH + 0.04, 0.15, rwX + rwW * 0.5, rfY + wallH * 0.5, rwZ - rwD * 0.5);
      }

      if (stage >= 5) {
        finBatch.addBox('wood', '#b58856', rwW - 0.22, 0.028, rwD - 0.16, rwX, rfY + 0.014, rwZ);
        // Cased architectural portal connecting Core `-Z` wall into Rear Wing
        finBatch.addBox('matte', trimCol, 1.62, 0.08, wt + 0.05, rwX, rfY + 2.06, -D * 0.5);
        finBatch.addBox('matte', trimCol, 0.08, 2.06, wt + 0.05, rwX - 0.76, rfY + 1.03, -D * 0.5);
        finBatch.addBox('matte', trimCol, 0.08, 2.06, wt + 0.05, rwX + 0.76, rfY + 1.03, -D * 0.5);

        addCasedWindowAssembly(
          finBatch,
          rwX,
          rfY + HOUSE_DIMS.windowSillM + 0.59,
          rwZ - rwD * 0.5 + wt * 0.5,
          rType === 'sunroom' ? 2.4 : 1.56,
          1.18,
          Math.PI,
          trimCol,
          windowStyle,
        );
        addCasedWindowAssembly(finBatch, rwX - rwW * 0.5 + wt * 0.5, rfY + HOUSE_DIMS.windowSillM + 0.54, rwZ, 1.04, 1.08, -Math.PI * 0.5, trimCol, windowStyle);
        if (includeCutawayWallWindow) {
          addCasedWindowAssembly(finBatch, rwX + rwW * 0.5 - wt * 0.5, rfY + HOUSE_DIMS.windowSillM + 0.54, rwZ, 1.04, 1.08, Math.PI * 0.5, trimCol, windowStyle);
        }
        addModularRoomFurnishings(finBatch, rType, rwX, rfY + 0.028, rwZ, rwW - 0.36, rwD - 0.30);
      }
    }

    // Rear Wing Cross-Gable Roof when `showTopRoof` (or 3F Rear Balcony Railing on 3-Story Estate)
    if (stage >= 3 && (showTopRoof || storyCount === 3)) {
      const rwTopY = floorBaseY(rearTotalStories) + wallH;
      if (storyCount <= 2 && showTopRoof) {
        const rwRise = 0.96;
        const rwHalf = rwW * 0.5 + 0.28;
        const rwSlope = Math.hypot(rwHalf, rwRise);
        const rwPitch = Math.atan2(rwRise, rwHalf);
        const rwGable = new THREE.Shape();
        rwGable.moveTo(-rwW * 0.5, 0);
        rwGable.lineTo(rwW * 0.5, 0);
        rwGable.lineTo(0, rwRise);
        rwGable.closePath();
        shellBatch.addExtrude('matte', sidingCol, rwGable, wt, rwX, rwTopY, rwZ - rwD * 0.5 + wt * 0.5);
        shellBatch.addBox('matte', roofCol, rwSlope, 0.085, rwD + 0.36, rwX - rwHalf * 0.5, rwTopY + rwRise * 0.5 + 0.04, rwZ, 0, 0, rwPitch);
        shellBatch.addBox('matte', roofCol, rwSlope, 0.085, rwD + 0.36, rwX + rwHalf * 0.5, rwTopY + rwRise * 0.5 + 0.04, rwZ, 0, 0, -rwPitch);
      } else if (storyCount === 3 && maxVisibleFloor >= 3) {
        // 3rd-Floor Rear Sundeck atop 2F Rear Wing!
        const ter3Y = floorBaseY(3);
        for (let p = 0; p < 8; p++) {
          slabBatch.addBox('wood', p % 2 === 0 ? deckCol : '#8c5d38', rwW - 0.14, 0.032, rwD / 8 - 0.02, rwX, ter3Y + 0.016, rwZ - rwD * 0.5 + 0.18 + p * (rwD / 8));
        }
        shellBatch.addBox('matte', '#222830', rwW, 0.045, 0.045, rwX, ter3Y + 0.96, rwZ - rwD * 0.5 + 0.05);
        shellBatch.addBox('matte', '#222830', 0.045, 0.045, rwD, rwX - rwW * 0.5 + 0.05, ter3Y + 0.96, rwZ);
        shellBatch.addBox('matte', '#222830', 0.045, 0.045, rwD, rwX + rwW * 0.5 - 0.05, ter3Y + 0.96, rwZ);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5. DRYWALL CEILINGS, ATTIC HATCH, PARTITIONS & 12 MODULAR ROOM FURNISHINGS
  // ---------------------------------------------------------------------------
  for (let f = 1 as 1 | 2 | 3; f <= maxVisibleFloor; f = (f + 1) as 1 | 2 | 3) {
    const fY = floorBaseY(f);
    const wfType = slotOf(`f${f}_west_front`);
    const efType = slotOf(`f${f}_east_front`);
    const wrType = slotOf(`f${f}_west_rear`);
    const erType = slotOf(`f${f}_east_rear`);

    // Finished 1/2" Gypsum Drywall Ceiling Plate (with TRUE stairwell & attic-ladder holes!)
    // Omitted only when `activeFloorView === f` so top-down floor-plan inspection stays open from above.
    if (stage >= 5 && activeFloorView !== f) {
      const ceilHoles: Array<{ cx: number; cz: number; w: number; d: number }> = [];
      if (f < storyCount) {
        ceilHoles.push(stairHole);
      }
      if (f === storyCount && atticLadderOpen) {
        ceilHoles.push(atticHatchHole);
      }
      const ceilY = fY + wallH - 0.024;
      const ceilGeo = makeHorizontalPlateWithHolesGeo(W - 0.16, D - 0.16, 0.024, ceilHoles);
      finBatch.addGeo('matte', ceilGeo, '#f7f5f0', new THREE.Matrix4().makeTranslation(0, ceilY, 0));

      // Attic hatch casing trim around opening (or closed insulated hatch door + brass pull ring)
      if (f === storyCount) {
        const hx = atticHatchHole.cx;
        const hz = atticHatchHole.cz;
        const hw = atticHatchHole.w;
        const hd = atticHatchHole.d;
        finBatch.addBox('matte', trimCol, hw + 0.10, 0.026, 0.055, hx, ceilY + 0.004, hz - hd * 0.5 - 0.02);
        finBatch.addBox('matte', trimCol, hw + 0.10, 0.026, 0.055, hx, ceilY + 0.004, hz + hd * 0.5 + 0.02);
        finBatch.addBox('matte', trimCol, 0.055, 0.026, hd + 0.04, hx - hw * 0.5 - 0.02, ceilY + 0.004, hz);
        finBatch.addBox('matte', trimCol, 0.055, 0.026, hd + 0.04, hx + hw * 0.5 + 0.02, ceilY + 0.004, hz);
        if (!atticLadderOpen) {
          finBatch.addBox('matte', '#efece4', hw - 0.02, 0.018, hd - 0.02, hx, ceilY - 0.004, hz);
          finBatch.addCylinder('metal', '#d4a64a', 0.018, 0.018, 0.024, 10, hx, ceilY - 0.022, hz + hd * 0.34);
        }
      }

      // Recessed 2700K architectural LED wafer downlights & white louvered HVAC ceiling supply diffusers
      for (const [lx, lz] of [
        [-1.65, 1.15],
        [-1.85, -1.45],
        [1.15, -1.35],
      ] as const) {
        finBatch.addCylinder('matte', trimCol, 0.095, 0.095, 0.012, 14, lx, ceilY - 0.004, lz);
        finBatch.addCylinder('emissive', '#fff1c2', 0.072, 0.072, 0.012, 14, lx, ceilY - 0.008, lz);
      }
      for (const [dxReg, dzReg] of [
        [-1.15, 0.65],
        [1.25, 0.75],
      ] as const) {
        finBatch.addBox('matte', trimCol, 0.24, 0.014, 0.24, dxReg, ceilY - 0.005, dzReg);
        finBatch.addBox('metal', '#cbd5e1', 0.18, 0.012, 0.18, dxReg, ceilY - 0.009, dzReg);
      }

      // Wing drywall ceilings when active on this story
      if (f === 1 && hasEast) {
        finBatch.addBox('matte', '#f7f5f0', 3.04, 0.024, 4.40, W * 0.5 + 1.60, ceilY + 0.012, -0.08);
        finBatch.addCylinder('emissive', '#fff1c2', 0.085, 0.085, 0.016, 14, W * 0.5 + 1.60, ceilY - 0.006, -0.08);
      }
      if (hasRear && f <= Math.min(storyCount, 2)) {
        finBatch.addBox('matte', '#f7f5f0', 4.20, 0.024, 2.44, 0.52, ceilY + 0.012, -D * 0.5 - 1.30);
        finBatch.addCylinder('emissive', '#fff1c2', 0.085, 0.085, 0.016, 14, 0.52, ceilY - 0.006, -D * 0.5 - 1.30);
      }
    }

    if (f === 1) {
      // Coherent Floor 1 Interior Enclosures:
      // (1) Front Bathroom Wall along `z = -0.45` (`x in [-3.13, -0.58]`, flush to `-X` wall with cased ajar door!)
      addInteriorPartitionWall(frameBatch, finBatch, stage, -1.855, fY, -0.45, 2.55, wallH, 0, 0.52, studCollector, 1);
      // (2) Wet-Wall Divider along `x = -0.58` (`z in [-2.53, -0.45]`) separating Full Bath (`f1_west_rear`) from Chef Kitchen (`f1_east_rear`)
      addInteriorPartitionWall(
        frameBatch,
        finBatch,
        stage,
        -0.58,
        fY,
        -1.49,
        2.08,
        wallH,
        Math.PI * 0.5,
        undefined,
        studCollector,
        1,
      );
      // (3) If Front-West and Front-East have DIFFERENT room programs, insert center front partition wall (`x = 0.18`)
      if (wfType !== efType) {
        addInteriorPartitionWall(frameBatch, finBatch, stage, 0.18, fY, 1.05, 2.85, wallH, Math.PI * 0.5, 0.15, studCollector, 1);
      }
      if (stage >= 5) {
        if (wfType === 'living' && efType === 'living') {
          addModularRoomFurnishings(finBatch, 'living', -0.45, fY + 0.028, 1.05, 3.8, 2.5);
        } else {
          addModularRoomFurnishings(finBatch, wfType, -1.55, fY + 0.028, 1.12, 2.7, 2.4, 0, true);
          addModularRoomFurnishings(finBatch, efType, 1.65, fY + 0.028, 1.12, 2.6, 2.4, 0, true);
        }
        if (!isBaseline1F) {
          if (wrType !== 'bath') {
            addModularRoomFurnishings(finBatch, wrType, -1.85, fY + 0.028, -1.52, 2.3, 1.95);
          }
          if (erType !== 'kitchen' && erType !== 'kitchen_island') {
            addModularRoomFurnishings(finBatch, erType, 0.55, fY + 0.028, -1.52, 2.3, 1.95);
          }
        }
      }
    } else {
      // Upper Floor (`F2` / `F3`) 4-Bay Architectural Hall & Room Partitions (clear of `x in [1.86, 2.90]` stairwell!)
      addInteriorPartitionWall(frameBatch, finBatch, stage, -0.72, fY, -0.32, 4.86, wallH, 0, 1.35, studCollector, f);
      if (!(wfType === 'living' && efType === 'living')) {
        addInteriorPartitionWall(frameBatch, finBatch, stage, 0.08, fY, 1.12, 2.76, wallH, Math.PI * 0.5, -0.62, studCollector, f);
      }
      addInteriorPartitionWall(frameBatch, finBatch, stage, -0.58, fY, -1.46, 2.16, wallH, Math.PI * 0.5, 0.44, studCollector, f);

      if (stage >= 5) {
        if (wfType === 'living' && efType === 'living') {
          addModularRoomFurnishings(finBatch, 'living', -0.15, fY + 0.028, 1.12, 4.6, 2.5);
        } else {
          addModularRoomFurnishings(finBatch, wfType, -1.52, fY + 0.028, 1.16, 2.75, 2.5);
          addModularRoomFurnishings(finBatch, efType, 1.62, fY + 0.028, 1.48, 2.55, 1.85);
        }
        addModularRoomFurnishings(finBatch, wrType, -1.88, fY + 0.028, -1.48, 2.3, 2.0);
        addModularRoomFurnishings(finBatch, erType, 0.62, fY + 0.028, -1.48, 2.15, 2.0);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 6. OPTIONAL EXTERIOR LIVING & LOT LANDSCAPE PACKAGES (0 Extra Draw Calls!)
  // ---------------------------------------------------------------------------
  if (patioPergolaInstalled) {
    // Backyard Western Red Cedar Pergola, Stacked-Stone 4-Burner Stainless BBQ Kitchen Island & Teak Patio Dining
    const pW = 3.68;
    const pD = 2.56;
    const pX = 0.25;
    const pZ = (hasRear ? -D * 0.5 - 2.60 : -D * 0.5) - pD * 0.5 - 0.14;
    const patioTopY = 0.10;
    // Travertine flagstone patio pad
    slabBatch.addBox('masonry', '#b5ada0', pW + 0.24, patioTopY, pD + 0.22, pX, patioTopY * 0.5, pZ);
    slabBatch.addBox('masonry', '#8c857b', pW + 0.30, 0.03, pD + 0.28, pX, 0.015, pZ);

    if (stage >= 2) {
      const postH = 2.28;
      const cedarCol = '#9a5b32';
      const cedarLight = '#b36e3e';
      // 4 6x6 cedar posts on Simpson galvanized standoff bases + diagonal knee braces
      for (const [ox, oz] of [
        [-pW * 0.45, -pD * 0.44],
        [pW * 0.45, -pD * 0.44],
        [-pW * 0.45, pD * 0.44],
        [pW * 0.45, pD * 0.44],
      ] as const) {
        frameBatch.addBox('metal', '#2a3038', 0.16, 0.08, 0.16, pX + ox, patioTopY + 0.04, pZ + oz);
        frameBatch.addBox('wood', cedarCol, 0.135, postH, 0.135, pX + ox, patioTopY + postH * 0.5, pZ + oz);
        frameBatch.addBox('wood', cedarCol, 0.08, 0.42, 0.08, pX + ox - Math.sign(ox) * 0.16, patioTopY + postH - 0.22, pZ + oz, 0, 0, Math.sign(ox) * 0.72);
      }
      // Twin 2x10 carrying girder beams + 9 notched pergola rafters + top shade purlin slats
      const beamY = patioTopY + postH + 0.06;
      for (const bz of [-pD * 0.44, pD * 0.44]) {
        frameBatch.addBox('wood', cedarCol, pW + 0.36, 0.16, 0.095, pX, beamY, pZ + bz);
      }
      for (let r = -4; r <= 4; r++) {
        frameBatch.addBox('wood', cedarLight, 0.06, 0.13, pD + 0.38, pX + r * (pW / 8.4), beamY + 0.13, pZ);
      }
      for (let s = -3; s <= 3; s++) {
        frameBatch.addBox('wood', cedarLight, pW + 0.32, 0.036, 0.048, pX, beamY + 0.21, pZ + s * (pD / 6.8));
      }

      if (stage >= 5) {
        // Warm Edison festoon string lights draped under pergola rafters
        for (let b = -3; b <= 3; b++) {
          finBatch.addCylinder('emissive', '#ffe49e', 0.026, 0.02, 0.055, 8, pX + b * 0.48, beamY - 0.05, pZ);
        }
        // Stacked-stone outdoor BBQ kitchen island on -X side of patio
        const bbqX = pX - pW * 0.30;
        const bbqZ = pZ - pD * 0.24;
        slabBatch.addBox('masonry', '#777e86', 1.34, 0.86, 0.64, bbqX, patioTopY + 0.43, bbqZ);
        finBatch.addBox('matte', '#2a3038', 1.40, 0.048, 0.70, bbqX, patioTopY + 0.884, bbqZ); // honed granite counter
        finBatch.addBox('metal', '#cbd5e1', 0.74, 0.24, 0.52, bbqX - 0.18, patioTopY + 1.01, bbqZ); // 4-burner stainless grill hood
        finBatch.addBox('metal', '#475569', 0.70, 0.03, 0.04, bbqX - 0.18, patioTopY + 1.04, bbqZ + 0.29); // hood handle
        finBatch.addBox('metal', '#94a3b8', 0.68, 0.52, 0.025, bbqX - 0.18, patioTopY + 0.44, bbqZ + 0.33); // double access doors
        for (let kn = -2; kn <= 1; kn++) {
          finBatch.addCylinder('metal', '#1e242c', 0.018, 0.018, 0.025, 8, bbqX - 0.18 + kn * 0.13 + 0.06, patioTopY + 0.84, bbqZ + 0.34, Math.PI * 0.5, 0, 0);
        }
        // Teak outdoor dining table + 4 patio chairs on +X side of patio
        const dtX = pX + pW * 0.22;
        const dtZ = pZ + 0.16;
        finBatch.addBox('wood', '#8c5a32', 1.18, 0.045, 0.76, dtX, patioTopY + 0.74, dtZ);
        for (const [lx, lz] of [
          [-0.50, -0.30],
          [0.50, -0.30],
          [-0.50, 0.30],
          [0.50, 0.30],
        ] as const) {
          finBatch.addBox('metal', '#222830', 0.04, 0.72, 0.04, dtX + lx, patioTopY + 0.36, dtZ + lz);
        }
        for (const side of [-1, 1] as const) {
          for (const cxOff of [-0.28, 0.28]) {
            const czChair = dtZ + side * 0.56;
            finBatch.addBox('wood', '#9a6338', 0.40, 0.04, 0.38, dtX + cxOff, patioTopY + 0.44, czChair);
            finBatch.addBox('metal', '#222830', 0.38, 0.42, 0.36, dtX + cxOff, patioTopY + 0.22, czChair);
            finBatch.addBox('wood', '#8c5a32', 0.40, 0.40, 0.04, dtX + cxOff, patioTopY + 0.66, czChair + side * 0.17);
          }
        }
      }
    }
  }

  if (yardLandscapeInstalled) {
    // Cedar Horizontal-Slat Privacy Wing Fences + Solar Post Lanterns + Stacked-Stone Boxwood Planters + Curbside Mailbox
    const westEdgeX = -W * 0.5 - 0.88;
    const eastEdgeX = (hasEast ? W * 0.5 + 3.20 : W * 0.5) + 0.88;
    const fenceH = 1.56;
    const cedarFence = '#a66b3f';
    const postDark = '#6e4526';

    // Flanking side cedar privacy wing fences (`z in [-2.6, 0.6]`) with solar lantern post caps
    for (const fx of [westEdgeX, eastEdgeX]) {
      for (let p = 0; p < 3; p++) {
        const pz = -2.4 + p * 1.45;
        frameBatch.addBox('wood', postDark, 0.10, fenceH + 0.08, 0.10, fx, (fenceH + 0.08) * 0.5, pz);
        finBatch.addBox('metal', '#1f242c', 0.13, 0.035, 0.13, fx, fenceH + 0.10, pz);
        finBatch.addBox('emissive', '#ffe49e', 0.085, 0.065, 0.085, fx, fenceH + 0.15, pz);
        finBatch.addBox('metal', '#1f242c', 0.14, 0.03, 0.14, fx, fenceH + 0.195, pz);
      }
      for (let sl = 0; sl < 7; sl++) {
        frameBatch.addBox('wood', sl % 2 === 0 ? cedarFence : '#965d34', 0.032, 0.16, 2.86, fx, 0.22 + sl * 0.195, -0.95);
      }
    }

    // Front architectural stacked-stone planter beds with mulch & sculpted evergreen boxwood shrubs
    const plZ = D * 0.5 + 0.42;
    const planterZones: Array<[number, number]> = [
      [-2.48, 1.26],
      [1.82, 2.08],
    ];
    for (const [px, pw] of planterZones) {
      slabBatch.addBox('masonry', '#7c838b', pw, 0.34, 0.62, px, 0.17, plZ);
      slabBatch.addBox('masonry', '#9ca3af', pw + 0.06, 0.045, 0.68, px, 0.35, plZ);
      finBatch.addBox('wood', '#4a3221', pw - 0.12, 0.04, 0.50, px, 0.33, plZ); // dark bark mulch
      const shrubCount = pw > 1.6 ? 3 : 2;
      for (let s = 0; s < shrubCount; s++) {
        const sx = px + (s - (shrubCount - 1) * 0.5) * (pw / (shrubCount + 0.2));
        finBatch.addSphere('matte', s % 2 === 0 ? '#2d6a3e' : '#387d49', 0.24, 10, 8, sx, 0.52, plZ);
      }
    }

    // Front walkway stepping pavers + classic timber-post matte-black curbside mailbox with red flag
    for (let st = 0; st < 3; st++) {
      slabBatch.addBox('masonry', '#a3aab2', 0.88, 0.042, 0.38, -0.5, 0.021, D * 0.5 + 1.82 + st * 0.52);
    }
    const mbX = 0.68;
    const mbZ = D * 0.5 + 2.65;
    frameBatch.addBox('wood', '#8c5a32', 0.10, 1.08, 0.10, mbX, 0.54, mbZ);
    frameBatch.addBox('wood', '#8c5a32', 0.10, 0.09, 0.44, mbX, 0.98, mbZ + 0.14);
    finBatch.addBox('metal', '#1f242c', 0.22, 0.20, 0.48, mbX, 1.12, mbZ + 0.16);
    finBatch.addCylinder('metal', '#1f242c', 0.11, 0.11, 0.48, 12, mbX, 1.22, mbZ + 0.16, Math.PI * 0.5, 0, 0);
    finBatch.addBox('matte', '#dc2626', 0.016, 0.16, 0.055, mbX + 0.125, 1.22, mbZ + 0.28); // red mail flag
  }
}

/**
 * Renders composite multi-part 3D models for heavy upper-floor loads (`F2` and `F3`) along with
 * a crisp tributary load-transfer floor deck & rim frame so load paths read clearly even in Framing Stress X-Ray view.
 */
export function buildUpperFloorHeavyItemsGeometry(
  heavyBatch: ConstructionBatcher,
  items: readonly HousePlacedHeavyItem[],
  maxVisibleFloor: 1 | 2 | 3,
): void {
  const slabH = HOUSE_DIMS.slabHeightM;
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx]!;
    if (item.floor > maxVisibleFloor) continue;
    const fY = slabH + (item.floor - 1) * HOUSE_STORY_PITCH_M + 0.028;
    const cx = item.x;
    const cz = item.z;

    // Grounded OSB subfloor tributary bearing pad & fiery amber perimeter load-footprint frame
    heavyBatch.addBox('wood', '#c49a63', 1.48, 0.024, 1.04, cx, fY - 0.012, cz);
    heavyBatch.addBox('emissive', '#ff6a00', 1.52, 0.008, 0.036, cx, fY + 0.004, cz + 0.52);
    heavyBatch.addBox('emissive', '#ff6a00', 1.52, 0.008, 0.036, cx, fY + 0.004, cz - 0.52);
    heavyBatch.addBox('emissive', '#ff6a00', 0.036, 0.008, 1.04, cx - 0.74, fY + 0.004, cz);
    heavyBatch.addBox('emissive', '#ff6a00', 0.036, 0.008, 1.04, cx + 0.74, fY + 0.004, cz);

    switch (item.itemId) {
      case 'cast_iron_tub': {
        for (const [fx, fz] of [
          [-0.56, -0.30],
          [0.56, -0.30],
          [-0.56, 0.30],
          [0.56, 0.30],
        ]) {
          heavyBatch.addBox('metal', '#d4a64a', 0.08, 0.11, 0.08, cx + fx, fY + 0.055, cz + fz);
        }
        heavyBatch.addBevelBox('matte', '#f8fafc', 1.42, 0.48, 0.76, 0.035, cx, fY + 0.34, cz);
        heavyBatch.addBevelBox('matte', '#cbd5e1', 1.48, 0.055, 0.82, 0.02, cx, fY + 0.58, cz);
        heavyBatch.addBox('glass', '#38bdf8', 1.28, 0.04, 0.62, cx, fY + 0.53, cz);
        heavyBatch.addCylinder('metal', '#d4a64a', 0.02, 0.024, 0.72, 10, cx - 0.66, fY + 0.36, cz);
        heavyBatch.addBox('metal', '#d4a64a', 0.18, 0.032, 0.035, cx - 0.58, fY + 0.71, cz);
        heavyBatch.addBox('metal', '#d4a64a', 0.04, 0.035, 0.18, cx - 0.66, fY + 0.64, cz);
        break;
      }
      case 'quartz_island_safe': {
        heavyBatch.addBox('wood', '#293241', 0.96, 0.84, 0.68, cx - 0.22, fY + 0.42, cz);
        heavyBatch.addBevelBox('matte', '#f8fafc', 1.06, 0.065, 0.76, 0.012, cx - 0.22, fY + 0.87, cz);
        heavyBatch.addBevelBox('matte', '#f1f5f9', 0.065, 0.90, 0.76, 0.01, cx - 0.72, fY + 0.45, cz);
        heavyBatch.addBevelBox('metal', '#1e293b', 0.48, 0.76, 0.48, 0.018, cx + 0.48, fY + 0.38, cz);
        heavyBatch.addBox('metal', '#334155', 0.40, 0.66, 0.03, cx + 0.48, fY + 0.38, cz + 0.24);
        heavyBatch.addCylinder('metal', '#d4a64a', 0.065, 0.065, 0.035, 14, cx + 0.46, fY + 0.42, cz + 0.265, Math.PI * 0.5, 0, 0);
        heavyBatch.addCylinder('metal', '#94a3b8', 0.018, 0.018, 0.11, 8, cx + 0.66, fY + 0.58, cz + 0.25);
        heavyBatch.addCylinder('metal', '#94a3b8', 0.018, 0.018, 0.11, 8, cx + 0.66, fY + 0.20, cz + 0.25);
        break;
      }
      case 'cmu_pallet_skid': {
        for (const sz of [-0.38, 0, 0.38]) {
          heavyBatch.addBox('wood', '#9a6b3e', 1.18, 0.085, 0.09, cx, fY + 0.042, cz + sz);
        }
        for (let s = -2; s <= 2; s++) {
          heavyBatch.addBox('wood', '#b98956', 0.19, 0.024, 0.92, cx + s * 0.23, fY + 0.096, cz);
        }
        for (let row = 0; row < 3; row++) {
          const by = fY + 0.11 + row * 0.195 + 0.095;
          for (const bxOff of [-0.36, 0, 0.36]) {
            for (const bzOff of [-0.21, 0.21]) {
              heavyBatch.addBevelBox(
                'masonry',
                (row + (bxOff === 0 ? 1 : 0)) % 2 === 0 ? '#9299a1' : '#7f868e',
                0.33,
                0.185,
                0.38,
                0.008,
                cx + bxOff,
                by,
                cz + bzOff,
              );
              if (row === 2) {
                heavyBatch.addBox('matte', '#2a3038', 0.11, 0.022, 0.13, cx + bxOff - 0.075, by + 0.088, cz + bzOff);
                heavyBatch.addBox('matte', '#2a3038', 0.11, 0.022, 0.13, cx + bxOff + 0.075, by + 0.088, cz + bzOff);
              }
            }
          }
        }
        for (const sx of [-0.34, 0.34]) {
          heavyBatch.addBox('matte', '#f97316', 0.026, 0.62, 0.86, cx + sx, fY + 0.39, cz);
        }
        break;
      }
      case 'grand_piano_rack': {
        for (const [lx, lz] of [
          [-0.48, 0.34],
          [0.24, 0.34],
          [-0.14, -0.36],
        ]) {
          heavyBatch.addCylinder('matte', '#151921', 0.042, 0.026, 0.56, 10, cx + lx, fY + 0.28, cz + lz);
          heavyBatch.addCylinder('metal', '#d4a64a', 0.045, 0.045, 0.025, 10, cx + lx, fY + 0.015, cz + lz);
        }
        heavyBatch.addBevelBox('matte', '#151921', 0.92, 0.24, 0.84, 0.025, cx - 0.12, fY + 0.66, cz);
        heavyBatch.addBox('matte', '#f8fafc', 0.78, 0.045, 0.15, cx - 0.12, fY + 0.64, cz + 0.43);
        heavyBatch.addBox('matte', '#1c222d', 0.88, 0.028, 0.78, cx - 0.12, fY + 0.92, cz - 0.02, 0, 0, 0.32);
        heavyBatch.addCylinder('metal', '#d4a64a', 0.01, 0.01, 0.36, 6, cx + 0.24, fY + 0.86, cz + 0.18, 0, 0, -0.22);
        heavyBatch.addBox('metal', '#334155', 0.06, 0.76, 0.44, cx + 0.54, fY + 0.38, cz);
        for (const py of [0.28, 0.58]) {
          heavyBatch.addCylinder('metal', '#1e293b', 0.19, 0.19, 0.048, 16, cx + 0.54, fY + py, cz, 0, 0, Math.PI * 0.5);
        }
        break;
      }
      case 'hvac_water_heater': {
        heavyBatch.addCylinder('metal', '#94a3b8', 0.34, 0.34, 0.05, 18, cx - 0.32, fY + 0.025, cz);
        heavyBatch.addCylinder('metal', '#cbd5e1', 0.29, 0.29, 1.32, 20, cx - 0.32, fY + 0.70, cz);
        heavyBatch.addCylinder('matte', '#1e293b', 0.285, 0.29, 0.26, 20, cx - 0.32, fY + 1.48, cz);
        heavyBatch.addCylinder('metal', '#dc2626', 0.016, 0.016, 0.24, 8, cx - 0.40, fY + 1.70, cz);
        heavyBatch.addCylinder('metal', '#2563eb', 0.016, 0.016, 0.24, 8, cx - 0.24, fY + 1.70, cz);
        heavyBatch.addBevelBox('matte', '#f1f5f9', 0.64, 0.84, 0.66, 0.02, cx + 0.32, fY + 0.42, cz);
        heavyBatch.addCylinder('metal', '#334155', 0.21, 0.21, 0.04, 18, cx + 0.32, fY + 0.42, cz + 0.33, Math.PI * 0.5, 0, 0);
        heavyBatch.addCylinder('glass', '#38bdf8', 0.16, 0.16, 0.045, 16, cx + 0.32, fY + 0.42, cz + 0.335, Math.PI * 0.5, 0, 0);
        break;
      }
    }
  }
}

/**
 * Synthesizes grounded multi-story & multi-wing `WalkableZone`s including sloped interior stairs
 * (`floorYAtMinZ` / `floorYAtMaxZ`) so the 1.70m VRM avatar and First-Person Walkthrough climb between stories!
 */
export function buildMultiFloorWalkableZones(
  storyCount: HouseStoryCount,
  wingMode: HouseWingMode,
  bx: number,
  by: number,
  bz: number,
): WalkableZone[] {
  const W = HOUSE_DIMS.slabWidthM;
  const D = HOUSE_DIMS.slabDepthM;
  const slabH = HOUSE_DIMS.slabHeightM;
  const wallH = HOUSE_DIMS.wallHeightM;
  const hasEast = wingMode === 1 || wingMode === 3;
  const hasRear = wingMode === 2 || wingMode === 3;

  const r3 = (v: number) => Number(v.toFixed(3));
  const zones: WalkableZone[] = [
    {
      id: 'house_porch_step',
      label: 'Front Porch Masonry Step',
      minX: r3(-1.32 + bx),
      maxX: r3(0.32 + bx),
      minZ: r3(D * 0.5 + 1.18 + bz),
      maxZ: r3(D * 0.5 + 1.62 + bz),
      floorY: r3(slabH * 0.48 + by),
      priority: 2,
    },
    {
      id: 'house_porch_deck',
      label: 'Covered Front Porch Deck',
      minX: r3(-1.78 + bx),
      maxX: r3(0.78 + bx),
      minZ: r3(D * 0.5 - 0.04 + bz),
      maxZ: r3(D * 0.5 + 1.22 + bz),
      floorY: r3(slabH + 0.028 + by),
      ceilingY: r3(slabH + wallH - 0.08 + by),
      spawnPoint: [r3(-0.5 + bx), r3(slabH + 0.028 + by), r3(D * 0.5 + 0.92 + bz)],
      spawnYawRad: Math.PI,
      priority: 3,
    },
    {
      id: 'house_interior_floor',
      label: 'Floor 1 Interior Rooms',
      minX: r3(-W * 0.5 + 0.24 + bx),
      maxX: r3((hasEast ? W * 0.5 + 2.96 : W * 0.5 - 0.24) + bx),
      minZ: r3((hasRear ? -D * 0.5 - 2.36 : -D * 0.5 + 0.24) + bz),
      maxZ: r3(D * 0.5 - 0.02 + bz),
      floorY: r3(slabH + 0.03 + by),
      ceilingY: r3(slabH + wallH - 0.06 + by),
      isInterior: true,
      priority: 4,
    },
  ];

  if (storyCount >= 2) {
    const f1Y = slabH + 0.03 + by;
    const f2Y = slabH + HOUSE_STORY_PITCH_M + 0.03 + by;
    zones.push({
      id: 'house_stair_f1_f2',
      label: 'Interior Staircase (F1 → F2)',
      minX: r3(1.88 + bx),
      maxX: r3(2.88 + bx),
      minZ: r3(-1.64 + bz),
      maxZ: r3(0.60 + bz),
      floorY: r3((f1Y + f2Y) * 0.5),
      floorYAtMinZ: r3(f2Y),
      floorYAtMaxZ: r3(f1Y),
      isInterior: true,
      priority: 6,
    });
    zones.push({
      id: 'house_floor_2',
      label: 'Floor 2 Upper Rooms',
      minX: r3(-W * 0.5 + 0.24 + bx),
      maxX: r3(W * 0.5 - 0.24 + bx),
      minZ: r3((hasRear ? -D * 0.5 - 2.36 : -D * 0.5 + 0.24) + bz),
      maxZ: r3(D * 0.5 - 0.24 + bz),
      floorY: r3(f2Y),
      ceilingY: r3(f2Y + wallH - 0.06),
      isInterior: true,
      priority: 5,
    });
    if (hasEast) {
      zones.push({
        id: 'house_terrace_f2',
        label: 'Floor 2 Walk-Out Roof Terrace',
        minX: r3(W * 0.5 - 0.05 + bx),
        maxX: r3(W * 0.5 + 3.02 + bx),
        minZ: r3(-2.22 + bz),
        maxZ: r3(2.06 + bz),
        floorY: r3(f2Y),
        priority: 5,
      });
    }
  }

  if (storyCount >= 3) {
    const f2Y = slabH + HOUSE_STORY_PITCH_M + 0.03 + by;
    const f3Y = slabH + HOUSE_STORY_PITCH_M * 2 + 0.03 + by;
    zones.push({
      id: 'house_stair_f2_f3',
      label: 'Upper Staircase (F2 → F3)',
      minX: r3(1.88 + bx),
      maxX: r3(2.88 + bx),
      minZ: r3(-1.64 + bz),
      maxZ: r3(0.60 + bz),
      floorY: r3((f2Y + f3Y) * 0.5),
      floorYAtMinZ: r3(f3Y),
      floorYAtMaxZ: r3(f2Y),
      isInterior: true,
      priority: 8,
    });
    zones.push({
      id: 'house_floor_3',
      label: 'Floor 3 Penthouse Level',
      minX: r3(-W * 0.5 + 0.24 + bx),
      maxX: r3(W * 0.5 - 0.24 + bx),
      minZ: r3(-D * 0.5 + 0.24 + bz),
      maxZ: r3(D * 0.5 - 0.24 + bz),
      floorY: r3(f3Y),
      ceilingY: r3(f3Y + wallH - 0.06),
      isInterior: true,
      priority: 7,
    });
  }

  return zones;
}
