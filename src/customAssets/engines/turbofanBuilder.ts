import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bevelRawPrimitiveGeometry } from '../../utils/universalCadBeveler';

export interface TurbofanBuildParts {
  axisY: number;
  crankShaft: THREE.Group;
  hpSpool: THREE.Group;
  combustorMat: THREE.MeshStandardMaterial;
  flameCoreMat: THREE.MeshStandardMaterial;
  cutawayCaps: THREE.Group;
  statorFlashUpdate?: (crankRad: number) => void;
}

function mergeGeosLocal(
  geos: THREE.BufferGeometry[],
  disposables: Array<{ dispose: () => void }>,
): THREE.BufferGeometry {
  let addedTris = 0;
  const maxAddedTris = 3600;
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
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  prepared.forEach((g) => g.dispose());
  geos.forEach((g) => g.dispose());
  if (!merged) throw new Error('Failed to merge turbofan geometries');
  disposables.push(merged);
  return merged;
}

function makeMat(
  disposables: Array<{ dispose: () => void }>,
  opts: THREE.MeshPhysicalMaterialParameters,
): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial(opts);
  disposables.push(m);
  return m;
}

/**
 * Generates an SSR-safe procedural spiral safety swirl texture for the N1 spinner cone.
 * Makes rotation direction and slow-mo spool speed unmistakably readable.
 */
function createSpinnerSwirlTexture(disposables: Array<{ dispose: () => void }>): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#18202c';
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric lathe-turned metallic sheen bands
  for (let y = 0; y < size; y += 2) {
    const v = 22 + Math.round(Math.sin(y * 0.25) * 6);
    ctx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 18})`;
    ctx.fillRect(0, y, size, 2);
  }

  // Iconic painted white safety spiral wrapping around U as V travels tip -> base
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 42;
  ctx.lineCap = 'round';
  for (const offset of [-size, 0, size]) {
    ctx.beginPath();
    ctx.moveTo(offset - 120, size * 0.14);
    ctx.bezierCurveTo(
      offset + size * 0.28,
      size * 0.32,
      offset + size * 0.62,
      size * 0.62,
      offset + size * 0.94,
      size * 0.90,
    );
    ctx.stroke();
  }

  // Painted cyan-silver accent ring near the fan hub base
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, size * 0.92, size, size * 0.08);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  disposables.push(tex);
  return tex;
}

/**
 * Generates an SSR-safe perforated dilution-hole texture for the annular combustor liner.
 */
function createCombustorLinerTexture(disposables: Array<{ dispose: () => void }>): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#4a3d35';
  ctx.fillRect(0, 0, w, h);

  // Heat-tinted axial bands (hotter toward turbine outlet)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#57483e');
  grad.addColorStop(0.5, '#6b4730');
  grad.addColorStop(1, '#3b3330');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Cooling louver seam lines
  ctx.fillStyle = 'rgba(20, 14, 12, 0.55)';
  for (let row = 0; row < 5; row++) {
    ctx.fillRect(0, row * 50 + 22, w, 4);
  }

  // Glowing perforated dilution air holes letting flame shine through
  for (let row = 0; row < 4; row++) {
    const ry = 42 + row * 54;
    const cols = row === 1 || row === 2 ? 18 : 24;
    const r = row === 1 || row === 2 ? 7 : 4.5;
    for (let c = 0; c < cols; c++) {
      const rx = ((c + (row % 2) * 0.5) / cols) * w;
      const holeGrad = ctx.createRadialGradient(rx, ry, 1, rx, ry, r);
      holeGrad.addColorStop(0, '#fff7ed');
      holeGrad.addColorStop(0.45, '#f97316');
      holeGrad.addColorStop(0.85, '#1c120d');
      holeGrad.addColorStop(1, 'rgba(28, 18, 13, 0)');
      ctx.fillStyle = holeGrad;
      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  disposables.push(tex);
  return tex;
}

/**
 * Generates an SSR-safe micro-perforated acoustic honeycomb liner texture for the fan intake duct.
 */
function createAcousticHoneycombTexture(disposables: Array<{ dispose: () => void }>): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#39414d';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#181e27';
  const step = 8;
  for (let y = 0; y < size; y += step) {
    const off = (Math.floor(y / step) % 2) * (step / 2);
    for (let x = 0; x < size; x += step) {
      ctx.beginPath();
      ctx.arc(x + off, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  disposables.push(tex);
  return tex;
}

/**
 * Builds a thick double-walled cutaway revolved shell along +Z using LatheGeometry,
 * PLUS exact triangulated CNC cross-section end caps at phiStart & phiStart + phiLength
 * with verified outward winding.
 */
function buildThickCutawayShell(
  profileRZ: Array<[number, number]>,
  segments: number,
  phiStart: number,
  phiLength: number,
  disposables: Array<{ dispose: () => void }>,
): { shellGeo: THREE.BufferGeometry; capsGeo: THREE.BufferGeometry } {
  // Reverse profile order so LatheGeometry + rotateX(+PI/2) emits 100% outward-pointing
  // normals on both outer fairing wall and inner duct wall (solid watertight shell!).
  const closed = [...profileRZ, profileRZ[0]!].reverse();
  const lathePts = closed.map(([r, z]) => new THREE.Vector2(Math.max(0.002, r), z));
  const shellGeo = new THREE.LatheGeometry(lathePts, segments, phiStart, phiLength);
  shellGeo.rotateX(Math.PI * 0.5);
  shellGeo.computeVertexNormals();
  disposables.push(shellGeo);

  // Build planar triangulated section caps at both cutaway angles
  const shape2D = profileRZ.map(([r, z]) => new THREE.Vector2(r, z));
  const tris = THREE.ShapeUtils.triangulateShape(shape2D, []);

  const capPositions: number[] = [];
  const capNormals: number[] = [];
  const capUvs: number[] = [];

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const faceN = new THREE.Vector3();
  const targetN = new THREE.Vector3();

  const emitCap = (phi: number, sideSign: 1 | -1) => {
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    // Tangent of increasing phi on (sin p, -cos p, 0) is (cos p, sin p, 0)
    // Outward normal at phiStart points toward -phi (sideSign = -1), at phiEnd toward +phi (sideSign = +1)
    targetN.set(sideSign * cosP, sideSign * sinP, 0).normalize();

    for (const [ia, ib, ic] of tris) {
      const a = profileRZ[ia]!;
      const b = profileRZ[ib]!;
      const c = profileRZ[ic]!;
      v0.set(a[0] * sinP, -a[0] * cosP, a[1]);
      v1.set(b[0] * sinP, -b[0] * cosP, b[1]);
      v2.set(c[0] * sinP, -c[0] * cosP, c[1]);
      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      faceN.crossVectors(e1, e2);

      const verts = faceN.dot(targetN) >= 0 ? [v0, v1, v2] : [v0, v2, v1];
      for (const vv of verts) {
        capPositions.push(vv.x, vv.y, vv.z);
        capNormals.push(targetN.x, targetN.y, targetN.z);
        capUvs.push(vv.z, Math.hypot(vv.x, vv.y));
      }
    }
  };

  emitCap(phiStart, -1);
  emitCap(phiStart + phiLength, 1);

  const capsGeo = new THREE.BufferGeometry();
  capsGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPositions, 3));
  capsGeo.setAttribute('normal', new THREE.Float32BufferAttribute(capNormals, 3));
  capsGeo.setAttribute('uv', new THREE.Float32BufferAttribute(capUvs, 2));
  disposables.push(capsGeo);

  return { shellGeo, capsGeo };
}

/**
 * Builds a cambered, twisted, swept 3D airfoil blade spanning from +Y = rInner to +Y = rOuter
 * around the hub center, with optional leading-edge erosion sheath strip.
 */
function buildTwistedAirfoilBlade(
  rInner: number,
  rOuter: number,
  chordRoot: number,
  chordTip: number,
  thicknessRoot: number,
  thicknessTip: number,
  twistRootRad: number,
  twistTipRad: number,
  sweepAmount: number,
  camber: number,
  spanSegs: number,
  profileSegs: number,
  disposables: Array<{ dispose: () => void }>,
  onlyLeadingEdge = false,
): THREE.BufferGeometry {
  // Build closed loop of 2D airfoil offsets around chord u in [-0.5, +0.5]
  const pts2D: Array<{ u: number; v: number }> = [];
  if (onlyLeadingEdge) {
    // Sleek titanium sheath wrapping the front 18% of the blade chord
    const uSteps = [0.5, 0.44, 0.34, 0.44, 0.5];
    const sSigns = [0, 1, 1, -1, -1];
    for (let k = 0; k < uSteps.length; k++) {
      const u = uSteps[k]!;
      const tNorm = 0.5 - u; // 0 at leading edge
      const halfT = 0.62 * Math.sqrt(Math.max(0.01, tNorm)) * (1 - tNorm * 0.4);
      const camOff = camber * (1 - 4 * u * u);
      pts2D.push({ u: u + 0.004, v: camOff + sSigns[k]! * halfT });
    }
  } else {
    // Upper surface LE -> TE
    for (let k = 0; k <= profileSegs; k++) {
      const frac = k / profileSegs; // 0=LE, 1=TE
      const u = 0.5 - frac;
      const halfT = Math.max(0.08, Math.sin(Math.pow(frac, 0.65) * Math.PI) * 0.5);
      const camOff = camber * (1 - 4 * u * u);
      pts2D.push({ u, v: camOff + halfT });
    }
    // Lower surface TE -> LE
    for (let k = profileSegs - 1; k >= 1; k--) {
      const frac = k / profileSegs;
      const u = 0.5 - frac;
      const halfT = Math.max(0.08, Math.sin(Math.pow(frac, 0.65) * Math.PI) * 0.5);
      const camOff = camber * (1 - 4 * u * u);
      pts2D.push({ u, v: camOff - halfT });
    }
  }

  const ringCount = pts2D.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= spanSegs; s++) {
    const t = s / spanSegs;
    const r = rInner + (rOuter - rInner) * t;
    const chord = chordRoot + (chordTip - chordRoot) * (t < 0.72 ? t / 0.72 : 1 - (t - 0.72) * 0.25);
    const thick = thicknessRoot + (thicknessTip - thicknessRoot) * t;
    const twist = twistRootRad + (twistTipRad - twistRootRad) * t;
    const sweepZ = Math.sin(t * Math.PI) * sweepAmount - t * sweepAmount * 0.35;
    const leanX = Math.sin(t * Math.PI) * sweepAmount * 0.45;
    const cosTw = Math.cos(twist);
    const sinTw = Math.sin(twist);

    for (let k = 0; k < ringCount; k++) {
      const p = pts2D[k]!;
      const localZ = p.u * chord;
      const localX = p.v * thick;
      // Rotate chord/thickness cross-section around radial span axis (+Y)
      const rx = localX * cosTw + localZ * sinTw + leanX;
      const rz = -localX * sinTw + localZ * cosTw + sweepZ;
      positions.push(rx, r, rz);
      uvs.push(k / ringCount, t);
    }
  }

  // Quad strips between span rings
  for (let s = 0; s < spanSegs; s++) {
    const a0 = s * ringCount;
    const b0 = (s + 1) * ringCount;
    for (let k = 0; k < ringCount; k++) {
      const kn = (k + 1) % ringCount;
      indices.push(a0 + k, a0 + kn, b0 + kn);
      indices.push(a0 + k, b0 + kn, b0 + k);
    }
  }

  // Tip cap at s = spanSegs so blade tip gleams cleanly when viewed through cutaway
  const tipBase = spanSegs * ringCount;
  for (let k = 1; k < ringCount - 1; k++) {
    indices.push(tipBase, tipBase + k, tipBase + k + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  disposables.push(geo);
  return geo;
}

/**
 * Builds the iconic Boeing 787 / GEnx-style serrated chevron exhaust nozzle shroud.
 */
function buildChevronNozzleGeo(
  rFront: number,
  rRear: number,
  zFront: number,
  zRear: number,
  chevronCount: number,
  chevronDepth: number,
  radialSegs: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const axialRings = 4;

  for (let a = 0; a <= axialRings; a++) {
    const t = a / axialRings;
    for (let i = 0; i <= radialSegs; i++) {
      const u = i / radialSegs;
      const phi = u * Math.PI * 2;
      const scallop = Math.pow(0.5 + 0.5 * Math.cos(phi * chevronCount), 1.35);
      const zEnd = zRear - scallop * chevronDepth;
      const rEnd = rRear - scallop * 0.008;
      const r = rFront + (rEnd - rFront) * t;
      const z = zFront + (zEnd - zFront) * t;
      positions.push(Math.sin(phi) * r, -Math.cos(phi) * r, z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let a = 0; a < axialRings; a++) {
    for (let i = 0; i < radialSegs; i++) {
      const i0 = a * stride + i;
      const i1 = i0 + 1;
      const i2 = i0 + stride;
      const i3 = i2 + 1;
      indices.push(i0, i2, i3);
      indices.push(i0, i3, i1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  disposables.push(geo);
  return geo;
}

/**
 * Adds a museum-grade dual-yoke steel dyno cradle with curved arc saddles matching
 * the exact outer radius of the turbofan nacelle bottom.
 */
function addTurbofanCradleStand(
  root: THREE.Group,
  axisY: number,
  disposables: Array<{ dispose: () => void }>,
): void {
  const stand = new THREE.Group();
  stand.name = 'engine_dyno_stand';

  const baseMat = makeMat(disposables, { color: 0x151922, roughness: 0.44, metalness: 0.72 });
  const trimMat = makeMat(disposables, { color: 0xd9a441, roughness: 0.25, metalness: 0.92 });
  const steelMat = makeMat(disposables, { color: 0x2c3444, roughness: 0.32, metalness: 0.88 });
  const padMat = makeMat(disposables, { color: 0x1a1e24, roughness: 0.85, metalness: 0.08 });

  // Heavy bevel-framed steel dyno baseplate
  const baseGeo = new THREE.BoxGeometry(0.50, 0.024, 0.78);
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.set(0, 0.012, -0.02);
  base.receiveShadow = true;
  base.castShadow = true;
  stand.add(base);

  // Brass perimeter rail bars
  const trimGeos: THREE.BufferGeometry[] = [];
  for (const sz of [-0.405, 0.365]) {
    const g = new THREE.BoxGeometry(0.508, 0.005, 0.014);
    g.translate(0, 0.024, sz);
    trimGeos.push(g);
  }
  const plaque = new THREE.BoxGeometry(0.14, 0.004, 0.044);
  plaque.translate(0, 0.025, 0.335);
  trimGeos.push(plaque);
  stand.add(new THREE.Mesh(mergeGeosLocal(trimGeos, disposables), trimMat));

  // Dual curved yoke cradles resting flush beneath the nacelle front & rear
  const frameGeos: THREE.BufferGeometry[] = [];
  const padGeos: THREE.BufferGeometry[] = [];
  const cradles: Array<{ z: number; r: number }> = [
    { z: 0.22, r: 0.244 },
    { z: -0.14, r: 0.228 },
  ];

  for (const cr of cradles) {
    // Twin vertical angled stanchions + gussets
    for (const sx of [-1, 1]) {
      const px = sx * (cr.r * 0.62);
      const topY = axisY - Math.sqrt(Math.max(0.01, cr.r * cr.r - px * px));
      const postH = Math.max(0.04, topY - 0.022);
      const pg = new THREE.CylinderGeometry(0.013, 0.018, postH, 12);
      pg.translate(px, 0.022 + postH * 0.5, cr.z);
      frameGeos.push(pg);

      const foot = new THREE.CylinderGeometry(0.028, 0.032, 0.012, 12);
      foot.translate(px, 0.028, cr.z);
      frameGeos.push(foot);
    }

    // Curved arc saddle cradling the nacelle belly
    const arcShape = new THREE.Shape();
    const arcSpan = 0.78;
    const innerR = cr.r + 0.004;
    const outerR = cr.r + 0.022;
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI * 0.5 - arcSpan + (i / steps) * (arcSpan * 2);
      const x = Math.cos(a) * outerR;
      const y = axisY + Math.sin(a) * outerR;
      if (i === 0) arcShape.moveTo(x, y);
      else arcShape.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const a = -Math.PI * 0.5 - arcSpan + (i / steps) * (arcSpan * 2);
      arcShape.lineTo(Math.cos(a) * innerR, axisY + Math.sin(a) * innerR);
    }
    arcShape.closePath();
    const arcGeo = new THREE.ExtrudeGeometry(arcShape, { depth: 0.034, bevelEnabled: false });
    arcGeo.translate(0, 0, cr.z - 0.017);
    frameGeos.push(arcGeo);

    // Dark matte elastomeric pad lining the curved cradle
    const padShape = new THREE.Shape();
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI * 0.5 - arcSpan * 0.94 + (i / steps) * (arcSpan * 1.88);
      const x = Math.cos(a) * (cr.r + 0.005);
      const y = axisY + Math.sin(a) * (cr.r + 0.005);
      if (i === 0) padShape.moveTo(x, y);
      else padShape.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const a = -Math.PI * 0.5 - arcSpan * 0.94 + (i / steps) * (arcSpan * 1.88);
      padShape.lineTo(Math.cos(a) * (cr.r - 0.001), axisY + Math.sin(a) * (cr.r - 0.001));
    }
    padShape.closePath();
    const pGeo = new THREE.ExtrudeGeometry(padShape, { depth: 0.038, bevelEnabled: false });
    pGeo.translate(0, 0, cr.z - 0.019);
    padGeos.push(pGeo);
  }

  // Lower longitudinal brace rod linking front & rear stanchions
  for (const sx of [-0.145, 0.145]) {
    const brace = new THREE.CylinderGeometry(0.009, 0.009, 0.36, 10);
    brace.rotateX(Math.PI * 0.5);
    brace.translate(sx, 0.044, 0.04);
    frameGeos.push(brace);
  }

  const frameMesh = new THREE.Mesh(mergeGeosLocal(frameGeos, disposables), steelMat);
  frameMesh.castShadow = true;
  stand.add(frameMesh);
  stand.add(new THREE.Mesh(mergeGeosLocal(padGeos, disposables), padMat));
  disposables.push(baseGeo);
  root.add(stand);
}

/**
 * Helper to create a multi-stage InstancedMesh of axial airfoil blades mounted around Z.
 */
function buildMultiStageBladeRing(
  bladeGeo: THREE.BufferGeometry,
  material: THREE.Material,
  stages: Array<{ z: number; count: number; scaleY: number; scaleZ: number; phaseRad: number }>,
  name: string,
): THREE.InstancedMesh {
  const total = stages.reduce((acc, s) => acc + s.count, 0);
  const inst = new THREE.InstancedMesh(bladeGeo, material, total);
  inst.name = name;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();

  let idx = 0;
  for (const st of stages) {
    for (let i = 0; i < st.count; i++) {
      const a = st.phaseRad + (i / st.count) * Math.PI * 2;
      q.setFromAxisAngle(zAxis, a);
      pos.set(0, 0, st.z);
      scl.set(1, st.scaleY, st.scaleZ);
      m.compose(pos, q, scl);
      inst.setMatrixAt(idx++, m);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  return inst;
}

export function buildMuseumTurbofan(
  root: THREE.Group,
  blockTier: THREE.Group,
  crankTier: THREE.Group,
  pistonsTier: THREE.Group,
  headTier: THREE.Group,
  manifoldsTier: THREE.Group,
  shroudShell: THREE.Group,
  baseColorHex: string,
  accentColorHex: string,
  disposables: Array<{ dispose: () => void }>,
): TurbofanBuildParts {
  const axisY = 0.285;
  addTurbofanCradleStand(root, axisY, disposables);

  // Rich aerospace PBR palette (contrasting matte/satin/polished/heat-tinted metals)
  const cowlMat = makeMat(disposables, {
    color: baseColorHex,
    roughness: 0.28,
    metalness: 0.84,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
  });
  const titaniumMat = makeMat(disposables, {
    color: 0xd9e0e8,
    roughness: 0.17,
    metalness: 0.96,
  });
  const fanBladeMat = makeMat(disposables, {
    color: 0x3b4454,
    roughness: 0.28,
    metalness: 0.88,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });
  const accentMat = makeMat(disposables, {
    color: accentColorHex,
    roughness: 0.32,
    metalness: 0.72,
    clearcoat: 0.42,
  });
  const darkIronMat = makeMat(disposables, {
    color: 0x2e3540,
    roughness: 0.44,
    metalness: 0.84,
  });
  const inconelMat = makeMat(disposables, {
    color: 0x7a6552,
    roughness: 0.34,
    metalness: 0.92,
  });
  const copperMat = makeMat(disposables, {
    color: 0xc97b42,
    roughness: 0.26,
    metalness: 0.92,
  });
  const cutPaintMat = makeMat(disposables, {
    color: 0xc22727,
    roughness: 0.48,
    metalness: 0.22,
  });
  const blueTiMat = makeMat(disposables, {
    color: 0x2b6cb0,
    roughness: 0.24,
    metalness: 0.9,
  });

  // Procedural SSR-safe canvas textures
  const spinnerTex = createSpinnerSwirlTexture(disposables);
  const combustorTex = createCombustorLinerTexture(disposables);
  const honeycombTex = createAcousticHoneycombTexture(disposables);

  // Open upper-right (+X, +Y) cutaway window aimed right at the hero camera!
  const phiStart = Math.PI * 0.96;
  const phiLength = Math.PI * 1.42;

  // =========================================================================
  // 1) TIER_BLOCK: Double-walled Lathe Nacelle + Core Casing + OGVs
  // =========================================================================
  const outerProfile: Array<[number, number]> = [
    // Outer aerodynamic fairing (front intake lip -> rear bypass nozzle)
    [0.214, 0.415],
    [0.225, 0.422],
    [0.239, 0.414],
    [0.249, 0.382],
    [0.252, 0.300],
    [0.246, 0.160],
    [0.234, 0.020],
    [0.218, -0.105],
    [0.194, -0.185],
    // Inner bypass exhaust lip returning forward
    [0.182, -0.185],
    [0.200, -0.105],
    [0.212, 0.020],
    [0.220, 0.160],
    [0.222, 0.275],
    [0.218, 0.340],
    [0.211, 0.398],
  ];
  const outerNacelle = buildThickCutawayShell(outerProfile, 44, phiStart, phiLength, disposables);
  const nacelleMesh = new THREE.Mesh(outerNacelle.shellGeo, cowlMat);
  nacelleMesh.position.y = axisY;
  nacelleMesh.castShadow = true;
  nacelleMesh.receiveShadow = true;
  blockTier.add(nacelleMesh);

  // Cutaway crimson section caps (only visible when cutaway window is OPEN!)
  const cutawayCaps = new THREE.Group();
  cutawayCaps.name = 'turbofan_cutaway_caps';
  blockTier.add(cutawayCaps);

  const nacelleCaps = new THREE.Mesh(outerNacelle.capsGeo, cutPaintMat);
  nacelleCaps.position.y = axisY;
  cutawayCaps.add(nacelleCaps);

  // Removable cutaway cover patch (visible when Cutaway is OFF -> full whole engine!)
  const patchPhiStart = Math.PI * 0.38;
  const patchPhiLength = Math.PI * 0.58;
  const patchNacelle = buildThickCutawayShell(outerProfile, 24, patchPhiStart, patchPhiLength, disposables);
  const patchMesh = new THREE.Mesh(patchNacelle.shellGeo, cowlMat);
  patchMesh.position.y = axisY;
  patchMesh.castShadow = true;
  shroudShell.add(patchMesh);

  // Acoustic honeycomb dark inner intake barrel ring right ahead of fan blades
  const acousticGeo = new THREE.CylinderGeometry(0.216, 0.219, 0.09, 40, 1, true, phiStart, phiLength);
  acousticGeo.rotateX(Math.PI * 0.5);
  const acousticMat = makeMat(disposables, {
    color: 0xffffff,
    ...(honeycombTex ? { map: honeycombTex } : {}),
    roughness: 0.65,
    metalness: 0.45,
    side: THREE.DoubleSide,
  });
  const acousticRing = new THREE.Mesh(acousticGeo, acousticMat);
  acousticRing.position.set(0, axisY, 0.355);
  blockTier.add(acousticRing);
  const acousticPatchGeo = new THREE.CylinderGeometry(0.216, 0.219, 0.09, 20, 1, true, patchPhiStart, patchPhiLength);
  acousticPatchGeo.rotateX(Math.PI * 0.5);
  const acousticPatch = new THREE.Mesh(acousticPatchGeo, acousticMat);
  acousticPatch.position.set(0, axisY, 0.355);
  shroudShell.add(acousticPatch);
  disposables.push(acousticGeo, acousticPatchGeo);

  // Double-walled thick inner core casing enclosing booster -> HP compressor -> combustor -> turbines
  const coreProfile: Array<[number, number]> = [
    // Splitter lip nose -> outer core fairing -> rear turbine casing
    [0.106, 0.228],
    [0.118, 0.222],
    [0.130, 0.145],
    [0.124, 0.025],
    [0.128, -0.095],
    [0.132, -0.205],
    [0.126, -0.320],
    [0.118, -0.422],
    // Inner casing wall returning forward
    [0.106, -0.422],
    [0.112, -0.320],
    [0.114, -0.205],
    [0.108, -0.095],
    [0.096, 0.025],
    [0.108, 0.145],
    [0.102, 0.220],
  ];
  const coreShell = buildThickCutawayShell(coreProfile, 36, phiStart, phiLength, disposables);
  const coreMesh = new THREE.Mesh(coreShell.shellGeo, darkIronMat);
  coreMesh.position.y = axisY;
  coreMesh.castShadow = true;
  blockTier.add(coreMesh);

  const coreCaps = new THREE.Mesh(coreShell.capsGeo, cutPaintMat);
  coreCaps.position.y = axisY;
  cutawayCaps.add(coreCaps);

  // Full closure patch for core casing (seals rear turbines, HP compressor & combustor when whole!)
  const corePatch = buildThickCutawayShell(coreProfile, 22, patchPhiStart, patchPhiLength, disposables);
  const corePatchMesh = new THREE.Mesh(corePatch.shellGeo, darkIronMat);
  corePatchMesh.position.y = axisY;
  corePatchMesh.castShadow = true;
  shroudShell.add(corePatchMesh);

  // Machined titanium flange ribs wrapping flush onto the nacelle & core casing
  const flangeSpecs: Array<[number, number, number]> = [
    [0.249, 0.382, 0.011],
    [0.247, 0.162, 0.011],
    [0.221, -0.095, 0.011],
    [0.128, 0.09, 0.009],
    [0.132, -0.095, 0.009],
    [0.134, -0.205, 0.009],
    [0.126, -0.325, 0.009],
  ];
  const flangeGeos: THREE.BufferGeometry[] = [];
  const flangePatchGeos: THREE.BufferGeometry[] = [];
  for (const [r, z, th] of flangeSpecs) {
    const fg = new THREE.TorusGeometry(r, th * 0.52, 8, 38, phiLength);
    fg.rotateZ(phiStart - Math.PI * 0.5);
    fg.translate(0, 0, z);
    flangeGeos.push(fg);

    const fp = new THREE.TorusGeometry(r, th * 0.52, 8, 20, patchPhiLength);
    fp.rotateZ(patchPhiStart - Math.PI * 0.5);
    fp.translate(0, 0, z);
    flangePatchGeos.push(fp);
  }
  const flangesMesh = new THREE.Mesh(mergeGeosLocal(flangeGeos, disposables), titaniumMat);
  flangesMesh.position.y = axisY;
  blockTier.add(flangesMesh);

  const flangesPatchMesh = new THREE.Mesh(mergeGeosLocal(flangePatchGeos, disposables), titaniumMat);
  flangesPatchMesh.position.y = axisY;
  shroudShell.add(flangesPatchMesh);

  // 20 Curved Bypass Outlet Guide Vanes (OGVs) bridging core splitter to outer nacelle duct
  const ogvGeo = buildTwistedAirfoilBlade(0.118, 0.219, 0.048, 0.056, 0.009, 0.007, 0.16, 0.04, 0.006, 0.12, 5, 6, disposables);
  const ogvAngles: number[] = [];
  const ogvPatchAngles: number[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const bx = -Math.sin(a);
    const by = Math.cos(a);
    let phi = Math.atan2(bx, -by);
    if (phi < 0) phi += Math.PI * 2;
    if (phi > Math.PI * 0.36 && phi < Math.PI * 0.98) {
      ogvPatchAngles.push(a);
    } else {
      ogvAngles.push(a);
    }
  }
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const ogvInst = new THREE.InstancedMesh(ogvGeo, titaniumMat, ogvAngles.length);
  ogvInst.name = 'turbofan_ogv_vanes';
  ogvAngles.forEach((a, idx) => {
    tmpQ.setFromAxisAngle(zAxis, a);
    tmpM.compose(new THREE.Vector3(0, axisY, 0.175), tmpQ, new THREE.Vector3(1, 1, 1));
    ogvInst.setMatrixAt(idx, tmpM);
  });
  ogvInst.instanceMatrix.needsUpdate = true;
  blockTier.add(ogvInst);

  if (ogvPatchAngles.length > 0) {
    const ogvPatchInst = new THREE.InstancedMesh(ogvGeo, titaniumMat, ogvPatchAngles.length);
    ogvPatchInst.name = 'turbofan_ogv_patch_vanes';
    ogvPatchAngles.forEach((a, idx) => {
      tmpQ.setFromAxisAngle(zAxis, a);
      tmpM.compose(new THREE.Vector3(0, axisY, 0.175), tmpQ, new THREE.Vector3(1, 1, 1));
      ogvPatchInst.setMatrixAt(idx, tmpM);
    });
    ogvPatchInst.instanceMatrix.needsUpdate = true;
    shroudShell.add(ogvPatchInst);
  }

  // =========================================================================
  // 2) TIER_CRANK: N1 Spool (Spiral Spinner + Wide-Chord Fan + LP Booster + LP Turbine)
  // =========================================================================
  const crankShaft = new THREE.Group();
  crankShaft.name = 'turbofan_n1_spool';
  crankShaft.position.set(0, axisY, 0);
  crankTier.add(crankShaft);

  // Iconic painted spiral spinner cone (ordered base -> tip for outward normals!)
  const spinnerPts = [
    new THREE.Vector2(0.069, 0.308),
    new THREE.Vector2(0.069, 0.314),
    new THREE.Vector2(0.059, 0.340),
    new THREE.Vector2(0.039, 0.381),
    new THREE.Vector2(0.018, 0.424),
    new THREE.Vector2(0.002, 0.456),
  ];
  const spinnerGeo = new THREE.LatheGeometry(spinnerPts, 32);
  spinnerGeo.rotateX(Math.PI * 0.5);
  const spinnerMat = makeMat(disposables, {
    color: 0xffffff,
    ...(spinnerTex ? { map: spinnerTex } : {}),
    roughness: 0.24,
    metalness: 0.42,
    clearcoat: 0.65,
  });
  crankShaft.add(new THREE.Mesh(spinnerGeo, spinnerMat));
  disposables.push(spinnerGeo);

  // Concentric inner N1 LP shaft + recessed fan hub + booster spacer drum
  const n1HubGeos: THREE.BufferGeometry[] = [];
  const fanHub = new THREE.CylinderGeometry(0.068, 0.071, 0.066, 28);
  fanHub.rotateX(Math.PI * 0.5);
  fanHub.translate(0, 0, 0.278);
  n1HubGeos.push(fanHub);

  const lpShaft = new THREE.CylinderGeometry(0.022, 0.022, 0.80, 18);
  lpShaft.rotateX(Math.PI * 0.5);
  lpShaft.translate(0, 0, -0.055);
  n1HubGeos.push(lpShaft);

  // 3 LP booster drum rings
  for (const bz of [0.205, 0.168, 0.132]) {
    const bd = new THREE.CylinderGeometry(0.068, 0.068, 0.024, 24);
    bd.rotateX(Math.PI * 0.5);
    bd.translate(0, 0, bz);
    n1HubGeos.push(bd);
  }
  crankShaft.add(new THREE.Mesh(mergeGeosLocal(n1HubGeos, disposables), accentMat));

  // 22 Wide-Chord Swept & Twisted Composite Fan Blades (single InstancedMesh!)
  const fanBladeGeo = buildTwistedAirfoilBlade(
    0.064,
    0.211,
    0.068,
    0.088,
    0.014,
    0.006,
    0.42,
    0.96,
    0.026,
    0.16,
    8,
    8,
    disposables,
    false,
  );
  const fanBladesInst = buildMultiStageBladeRing(
    fanBladeGeo,
    fanBladeMat,
    [{ z: 0.295, count: 22, scaleY: 1, scaleZ: 1, phaseRad: 0 }],
    'turbofan_n1_blades',
  );
  crankShaft.add(fanBladesInst);

  // Matching Titanium Leading-Edge Erosion Strips (iconic gleaming silver edge!)
  const fanEdgeGeo = buildTwistedAirfoilBlade(
    0.064,
    0.2115,
    0.068,
    0.088,
    0.014,
    0.006,
    0.42,
    0.96,
    0.026,
    0.16,
    8,
    4,
    disposables,
    true,
  );
  crankShaft.add(
    buildMultiStageBladeRing(
      fanEdgeGeo,
      titaniumMat,
      [{ z: 0.295, count: 22, scaleY: 1, scaleZ: 1, phaseRad: 0 }],
      'turbofan_n1_leading_edges',
    ),
  );

  // 3-Stage LP Booster Blades (N1 spool, 84 instanced airfoil blades!)
  const boosterBladeGeo = buildTwistedAirfoilBlade(
    0.066,
    0.105,
    0.020,
    0.018,
    0.004,
    0.003,
    0.45,
    0.72,
    0.003,
    0.14,
    3,
    5,
    disposables,
  );
  crankShaft.add(
    buildMultiStageBladeRing(
      boosterBladeGeo,
      titaniumMat,
      [
        { z: 0.205, count: 28, scaleY: 1.0, scaleZ: 1.0, phaseRad: 0.0 },
        { z: 0.168, count: 28, scaleY: 0.96, scaleZ: 0.92, phaseRad: 0.11 },
        { z: 0.132, count: 28, scaleY: 0.92, scaleZ: 0.85, phaseRad: 0.22 },
      ],
      'turbofan_lp_booster_blades',
    ),
  );

  // 3-Stage Blued-Titanium LP Turbine (rear N1 spool)
  const lpDiscGeos: THREE.BufferGeometry[] = [];
  for (const [tz, rad] of [
    [-0.312, 0.094],
    [-0.352, 0.100],
    [-0.394, 0.106],
  ] as Array<[number, number]>) {
    const ld = new THREE.CylinderGeometry(rad, rad * 0.96, 0.019, 28);
    ld.rotateX(Math.PI * 0.5);
    ld.translate(0, 0, tz);
    lpDiscGeos.push(ld);
  }
  crankShaft.add(new THREE.Mesh(mergeGeosLocal(lpDiscGeos, disposables), blueTiMat));

  const lpTurbBladeGeo = buildTwistedAirfoilBlade(
    0.088,
    0.113,
    0.021,
    0.019,
    0.004,
    0.003,
    -0.55,
    -0.82,
    -0.002,
    -0.18,
    3,
    5,
    disposables,
  );
  crankShaft.add(
    buildMultiStageBladeRing(
      lpTurbBladeGeo,
      blueTiMat,
      [
        { z: -0.312, count: 28, scaleY: 0.94, scaleZ: 0.92, phaseRad: 0.0 },
        { z: -0.352, count: 30, scaleY: 0.98, scaleZ: 0.98, phaseRad: 0.12 },
        { z: -0.394, count: 32, scaleY: 1.02, scaleZ: 1.05, phaseRad: 0.24 },
      ],
      'turbofan_lp_turbine_blades',
    ),
  );

  // =========================================================================
  // 3) TIER_PISTONS: N2 Spool (6-Stage HP Compressor + 2-Stage HP Turbine, 1.48x!)
  // =========================================================================
  const hpSpool = new THREE.Group();
  hpSpool.name = 'turbofan_n2_spool';
  hpSpool.position.set(0, axisY, 0);
  pistonsTier.add(hpSpool);

  const hpDrumGeos: THREE.BufferGeometry[] = [];
  const hpStages: Array<{ z: number; count: number; scaleY: number; scaleZ: number; phaseRad: number }> = [];
  const stageCount = 6;
  for (let i = 0; i < stageCount; i++) {
    const t = i / (stageCount - 1);
    const z = 0.086 - t * 0.155;
    const hubR = 0.056 + t * 0.012;
    const disc = new THREE.CylinderGeometry(hubR + 0.004, hubR + 0.006, 0.016, 26);
    disc.rotateX(Math.PI * 0.5);
    disc.translate(0, 0, z);
    hpDrumGeos.push(disc);
    hpStages.push({
      z,
      count: 26 + Math.floor(i * 1.2),
      scaleY: 1.0 - t * 0.09,
      scaleZ: 1.0 - t * 0.26,
      phaseRad: i * 0.17,
    });
  }
  // Tapered HP shaft sleeve bridging compressor to HP turbine
  const hpSleeve = new THREE.CylinderGeometry(0.036, 0.036, 0.36, 20);
  hpSleeve.rotateX(Math.PI * 0.5);
  hpSleeve.translate(0, 0, -0.10);
  hpDrumGeos.push(hpSleeve);

  hpSpool.add(new THREE.Mesh(mergeGeosLocal(hpDrumGeos, disposables), titaniumMat));

  const hpCompBladeGeo = buildTwistedAirfoilBlade(
    0.058,
    0.099,
    0.016,
    0.014,
    0.0035,
    0.0025,
    0.52,
    0.85,
    0.002,
    0.16,
    3,
    4,
    disposables,
  );
  hpSpool.add(
    buildMultiStageBladeRing(
      hpCompBladeGeo,
      titaniumMat,
      hpStages,
      'turbofan_hp_compressor_blades',
    ),
  );

  // 2-Stage Inconel/Bronze HP Turbine (mounted right behind combustor outlet!)
  const hpTurbDiscGeos: THREE.BufferGeometry[] = [];
  for (const [tz, rad] of [
    [-0.232, 0.082],
    [-0.268, 0.086],
  ] as Array<[number, number]>) {
    const d = new THREE.CylinderGeometry(rad, rad * 0.96, 0.020, 26);
    d.rotateX(Math.PI * 0.5);
    d.translate(0, 0, tz);
    hpTurbDiscGeos.push(d);
  }
  hpSpool.add(new THREE.Mesh(mergeGeosLocal(hpTurbDiscGeos, disposables), inconelMat));

  const hpTurbBladeGeo = buildTwistedAirfoilBlade(
    0.074,
    0.108,
    0.020,
    0.018,
    0.004,
    0.003,
    -0.58,
    -0.88,
    -0.002,
    -0.22,
    3,
    5,
    disposables,
  );
  hpSpool.add(
    buildMultiStageBladeRing(
      hpTurbBladeGeo,
      copperMat,
      [
        { z: -0.232, count: 28, scaleY: 0.96, scaleZ: 0.96, phaseRad: 0.0 },
        { z: -0.268, count: 30, scaleY: 1.0, scaleZ: 1.0, phaseRad: 0.14 },
      ],
      'turbofan_hp_turbine_blades',
    ),
  );

  // =========================================================================
  // 4) TIER_HEAD: Perforated Annular Combustor, Dual Plasma Core & Fuel Injectors
  // =========================================================================
  const linerProfile: Array<[number, number]> = [
    [0.095, -0.098],
    [0.103, -0.118],
    [0.105, -0.168],
    [0.098, -0.204],
    [0.092, -0.204],
    [0.098, -0.168],
    [0.096, -0.118],
    [0.089, -0.098],
  ];
  const linerShell = buildThickCutawayShell(linerProfile, 32, phiStart, phiLength, disposables);
  const linerMat = makeMat(disposables, {
    color: 0xffffff,
    ...(combustorTex ? { map: combustorTex, emissiveMap: combustorTex } : {}),
    emissive: 0xf97316,
    emissiveIntensity: 0.72,
    roughness: 0.52,
    metalness: 0.68,
  });
  const linerMesh = new THREE.Mesh(linerShell.shellGeo, linerMat);
  linerMesh.position.y = axisY;
  headTier.add(linerMesh);
  const linerPatchShell = buildThickCutawayShell(linerProfile, 16, patchPhiStart, patchPhiLength, disposables);
  const linerPatchMesh = new THREE.Mesh(linerPatchShell.shellGeo, linerMat);
  linerPatchMesh.position.y = axisY;
  shroudShell.add(linerPatchMesh);

  // Dual-layer animated combustion plasma glow inside the cutaway flame tube
  const combustorMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.86,
    roughness: 0.18,
  });
  disposables.push(combustorMat);
  const outerFlameGeo = new THREE.TorusGeometry(0.081, 0.021, 14, 36);
  const outerFlame = new THREE.Mesh(outerFlameGeo, combustorMat);
  outerFlame.position.set(0, axisY, -0.155);
  headTier.add(outerFlame);
  disposables.push(outerFlameGeo);

  // Secondary stoichiometric flame ring closer to the fuel injectors (hot gold/blue-white core!)
  const flameCoreMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 2.2,
    transparent: true,
    opacity: 0.92,
    roughness: 0.1,
  });
  disposables.push(flameCoreMat);
  const innerFlameGeo = new THREE.TorusGeometry(0.081, 0.011, 10, 32);
  const innerFlame = new THREE.Mesh(innerFlameGeo, flameCoreMat);
  innerFlame.position.set(0, axisY, -0.122);
  headTier.add(innerFlame);
  disposables.push(innerFlameGeo);

  // External copper fuel manifold ring + 12 conical fuel-swirl burner cups + dual high-energy igniter plugs (merged, 0 extra draw calls!)
  const fuelManifoldGeos: THREE.BufferGeometry[] = [];
  const mfRing = new THREE.TorusGeometry(0.138, 0.006, 8, 36);
  fuelManifoldGeos.push(mfRing);
  const feedPipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, -0.115, 0.02),
    new THREE.Vector3(-0.115, -0.112, -0.05),
    new THREE.Vector3(-0.136, -0.02, -0.098),
  ]);
  fuelManifoldGeos.push(new THREE.TubeGeometry(feedPipeCurve, 14, 0.0055, 8, false));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const swirlCup = new THREE.ConeGeometry(0.012, 0.018, 10, 1, true);
    swirlCup.rotateX(-Math.PI * 0.5);
    swirlCup.translate(Math.cos(a) * 0.081, Math.sin(a) * 0.081, -0.012);
    fuelManifoldGeos.push(swirlCup);
  }
  for (const igAng of [Math.PI * 0.22, Math.PI * 0.78]) {
    const igniter = new THREE.CylinderGeometry(0.007, 0.0085, 0.042, 10);
    igniter.rotateZ(igAng - Math.PI * 0.5);
    igniter.translate(Math.cos(igAng) * 0.125, Math.sin(igAng) * 0.125, -0.036);
    fuelManifoldGeos.push(igniter);
  }
  const mfMesh = new THREE.Mesh(mergeGeosLocal(fuelManifoldGeos, disposables), copperMat);
  mfMesh.position.set(0, axisY, -0.098);
  headTier.add(mfMesh);

  // Stationary HP Turbine Nozzle Guide Vanes (NGV stator ring) right at combustor exit z = -0.208
  const ngvBladeGeo = buildTwistedAirfoilBlade(
    0.078,
    0.106,
    0.018,
    0.017,
    0.004,
    0.003,
    0.62,
    0.88,
    0.002,
    0.20,
    3,
    4,
    disposables,
  );
  const ngvRing = buildMultiStageBladeRing(
    ngvBladeGeo,
    inconelMat,
    [{ z: -0.208, count: 24, scaleY: 1.0, scaleZ: 1.0, phaseRad: 0.08 }],
    'turbofan_hpt_nozzle_guide_vanes',
  );
  ngvRing.position.y = axisY;
  headTier.add(ngvRing);

  // 12 Radial brass fuel swirl injector nozzles protruding into the combustor dome
  const nozBodyGeo = new THREE.CylinderGeometry(0.0055, 0.0075, 0.048, 8);
  nozBodyGeo.translate(0, 0.112, 0);
  const injectorInst = new THREE.InstancedMesh(nozBodyGeo, copperMat, 12);
  injectorInst.name = 'turbofan_fuel_injectors';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    tmpQ.setFromAxisAngle(zAxis, a);
    tmpM.compose(new THREE.Vector3(0, axisY, -0.104), tmpQ, new THREE.Vector3(1, 1, 1));
    injectorInst.setMatrixAt(i, tmpM);
  }
  injectorInst.instanceMatrix.needsUpdate = true;
  headTier.add(injectorInst);
  disposables.push(nozBodyGeo);

  // =========================================================================
  // 5) TIER_MANIFOLDS: Chevron Exhaust Nozzle, Stepped Plug Cone & External Plumbing
  // =========================================================================
  const chevronNozzleGeo = buildChevronNozzleGeo(
    0.116,
    0.092,
    -0.415,
    -0.548,
    14,
    0.032,
    70,
    disposables,
  );
  const chevronMat = makeMat(disposables, {
    color: 0x3b424f,
    roughness: 0.34,
    metalness: 0.9,
    side: THREE.DoubleSide,
  });
  const chevronMesh = new THREE.Mesh(chevronNozzleGeo, chevronMat);
  chevronMesh.position.y = axisY;
  chevronMesh.castShadow = true;
  manifoldsTier.add(chevronMesh);

  // Stepped heat-tinted Inconel exhaust plug cone
  const plugPts = [
    new THREE.Vector2(0.002, -0.622),
    new THREE.Vector2(0.022, -0.575),
    new THREE.Vector2(0.046, -0.520),
    new THREE.Vector2(0.064, -0.468),
    new THREE.Vector2(0.072, -0.422),
  ];
  const plugGeo = new THREE.LatheGeometry(plugPts, 28);
  plugGeo.rotateX(Math.PI * 0.5);
  const plugMesh = new THREE.Mesh(plugGeo, inconelMat);
  plugMesh.position.y = axisY;
  plugMesh.castShadow = true;
  manifoldsTier.add(plugMesh);
  disposables.push(plugGeo);

  // Routed stainless steel pneumatic & bleed-air plumbing wrapping lower core casing
  const pipeGeos: THREE.BufferGeometry[] = [];
  const pipeRoutes = [
    [
      new THREE.Vector3(-0.132, -0.02, 0.08),
      new THREE.Vector3(-0.146, -0.04, -0.04),
      new THREE.Vector3(-0.144, -0.03, -0.22),
      new THREE.Vector3(-0.134, -0.01, -0.34),
    ],
    [
      new THREE.Vector3(-0.11, -0.085, 0.12),
      new THREE.Vector3(-0.128, -0.098, -0.02),
      new THREE.Vector3(-0.126, -0.095, -0.26),
    ],
    [
      new THREE.Vector3(0.02, -0.135, 0.08),
      new THREE.Vector3(0.04, -0.142, -0.08),
      new THREE.Vector3(0.03, -0.138, -0.26),
    ],
  ];
  for (const pts of pipeRoutes) {
    pipeGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.0055, 8, false));
  }
  const pipesMesh = new THREE.Mesh(mergeGeosLocal(pipeGeos, disposables), titaniumMat);
  pipesMesh.position.y = axisY;
  manifoldsTier.add(pipesMesh);

  // Accessory gearbox + oil cooler block tucked under the lower nacelle belly
  const agbGeos: THREE.BufferGeometry[] = [];
  const agb = new THREE.BoxGeometry(0.115, 0.046, 0.14);
  agb.translate(-0.02, -0.156, 0.06);
  agbGeos.push(agb);
  const oilTank = new THREE.CylinderGeometry(0.024, 0.024, 0.075, 14);
  oilTank.rotateZ(Math.PI * 0.5);
  oilTank.translate(-0.085, -0.145, 0.03);
  agbGeos.push(oilTank);
  const agbMesh = new THREE.Mesh(mergeGeosLocal(agbGeos, disposables), darkIronMat);
  agbMesh.position.y = axisY;
  manifoldsTier.add(agbMesh);

  return {
    axisY,
    crankShaft,
    hpSpool,
    combustorMat,
    flameCoreMat,
    cutawayCaps,
  };
}
