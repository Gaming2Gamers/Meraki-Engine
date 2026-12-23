import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeStaticGeometries } from './mergeHelper';

const _PLUS_Y = new THREE.Vector3(0, 1, 0);
const _wPinA = new THREE.Vector3();
const _wPinB = new THREE.Vector3();
const _lPinA = new THREE.Vector3();
const _lPinB = new THREE.Vector3();
const _cDelta = new THREE.Vector3();
const _cDirBA = new THREE.Vector3();

/**
 * Creates a cleanly chamfered/beveled box geometry (positive determinant, analytical outward normals)
 * that automatically clamps bevel radius to prevent degenerate geometry on thin plates.
 * Use segments = 1 for crisp 45-degree machined chamfers (~108 tris) or segments = 2 for smooth automotive fillets (~300 tris).
 */
export function makeChamferedBoxGeo(
  width: number,
  height: number,
  depth: number,
  bevel?: number,
  segments = 1,
): THREE.BufferGeometry {
  const minDim = Math.max(0.002, Math.min(Math.abs(width), Math.abs(height), Math.abs(depth)));
  const defaultBevel = Math.min(0.024, minDim * 0.22);
  const safeBevel = THREE.MathUtils.clamp(bevel ?? defaultBevel, 0.001, minDim * 0.42);
  return new RoundedBoxGeometry(width, height, depth, Math.max(1, Math.round(segments)), safeBevel);
}

/**
 * Positive-determinant (det = +1) side-profile extrusion authored in (x2d = +Z forward, y2d = +Y up),
 * centered symmetrically on X = 0, with smooth multi-segment studio chamfers.
 */
export function extrudeSideProfileYZ(
  shape: THREE.Shape,
  widthX: number,
  bevel = 0.016,
  curveSegs = 20,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: widthX,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: curveSegs,
  });
  geo.translate(0, 0, -widthX * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Connects two 3D points with a chamfered square structural ROPS/cage strut geometry (positive determinant).
 */
export function makeSquareStrutGeo(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  halfWidth: number,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = Math.max(0.01, dir.length());
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const geo = makeChamferedBoxGeo(halfWidth * 2, len, halfWidth * 2, halfWidth * 0.34, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(_PLUS_Y, dir.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

/**
 * Exact Ackermann steering geometry solver for inner/outer front wheel knuckle angles (radians).
 */
export function solveAckermannAngles(
  centerSteerDeg: number,
  wheelbaseM: number,
  trackWidthM: number,
): { leftRad: number; rightRad: number } {
  const steerRad = THREE.MathUtils.degToRad(centerSteerDeg);
  if (Math.abs(steerRad) < 0.002) {
    return { leftRad: 0, rightRad: 0 };
  }
  const L = Math.max(0.5, wheelbaseM);
  const T = Math.max(0.4, trackWidthM);
  const turnR = L / Math.tan(Math.abs(steerRad));
  const innerAng = Math.atan2(L, Math.max(0.35, turnR - T * 0.5));
  const outerAng = Math.atan2(L, turnR + T * 0.5);
  const sgn = Math.sign(steerRad);
  return {
    leftRad: sgn > 0 ? innerAng : -outerAng,
    rightRad: sgn > 0 ? outerAng : -innerAng,
  };
}

export interface FourBarInput {
  stickLen: number;
  guideBaseY: number;
  guideBaseZ: number;
  guideLen: number;
  dogboneLen: number;
  earLocalY: number;
  earLocalZ: number;
  bucketRotX: number;
}

export interface FourBarSolution {
  earY: number;
  earZ: number;
  kneeY: number;
  kneeZ: number;
}

/**
 * Exact 2-circle intersection solver for an excavator 4-bar bucket dogbone linkage in the stick (Y, Z) plane.
 */
export function solveFourBarDogboneLinkage(input: FourBarInput): FourBarSolution {
  const cB = Math.cos(input.bucketRotX);
  const sB = Math.sin(input.bucketRotX);
  const earY = input.earLocalY * cB - input.earLocalZ * sB;
  const earZ = input.stickLen + input.earLocalY * sB + input.earLocalZ * cB;

  const dy = earY - input.guideBaseY;
  const dz = earZ - input.guideBaseZ;
  const dRaw = Math.hypot(dy, dz) || 0.001;
  const minD = Math.abs(input.guideLen - input.dogboneLen) + 0.015;
  const maxD = input.guideLen + input.dogboneLen - 0.012;
  const d = THREE.MathUtils.clamp(dRaw, minD, maxD);

  const a = (input.guideLen * input.guideLen - input.dogboneLen * input.dogboneLen + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, input.guideLen * input.guideLen - a * a));

  const ym = input.guideBaseY + (a / dRaw) * dy;
  const zm = input.guideBaseZ + (a / dRaw) * dz;
  const sgnOut = dz >= 0 ? 1 : -1;
  const kneeY = ym + sgnOut * h * (dz / dRaw);
  const kneeZ = zm - sgnOut * h * (dy / dRaw);

  return { earY, earZ, kneeY, kneeZ };
}

export interface TrackStadiumPose {
  y: number;
  z: number;
  rotX: number;
}

/**
 * Evaluates a continuous stadium-oval crawler track shoe pose with subtle upper carrier-roller arch.
 */
export function evaluateTrackStadiumPose(
  uNorm: number,
  halfStraightZ: number,
  sprocketR: number,
  centerY: number,
): TrackStadiumPose {
  const u = ((uNorm % 1) + 1) % 1;
  const straightLen = halfStraightZ * 2;
  const arcLen = Math.PI * sprocketR;
  const totalPerim = straightLen * 2 + arcLen * 2;
  const s = u * totalPerim;

  if (s < straightLen) {
    const frac = s / straightLen;
    const carrierArch = Math.sin(frac * Math.PI) * 0.032;
    return {
      y: centerY + sprocketR + carrierArch,
      z: -halfStraightZ + s,
      rotX: 0,
    };
  }
  if (s < straightLen + arcLen) {
    const ang = ((s - straightLen) / arcLen) * Math.PI;
    return {
      y: centerY + Math.cos(ang) * sprocketR,
      z: halfStraightZ + Math.sin(ang) * sprocketR,
      rotX: ang,
    };
  }
  if (s < straightLen * 2 + arcLen) {
    const d = s - (straightLen + arcLen);
    return {
      y: centerY - sprocketR,
      z: halfStraightZ - d,
      rotX: Math.PI,
    };
  }
  const ang = Math.PI + ((s - (straightLen * 2 + arcLen)) / arcLen) * Math.PI;
  return {
    y: centerY + Math.cos(ang) * sprocketR,
    z: -halfStraightZ + Math.sin(ang) * sprocketR,
    rotX: ang,
  };
}

export interface HydraulicCylinderLink {
  barrelPivot: THREE.Group;
  barrelMesh: THREE.Mesh;
  glandCap: THREE.Mesh;
  rodPivot: THREE.Group;
  rodMesh: THREE.Mesh;
  mountParent: THREE.Object3D;
  pinA: THREE.Object3D;
  pinB: THREE.Object3D;
}

/**
 * Creates a zero-drift local-space coaxial hydraulic cylinder assembly (barrel + gland seal + chrome rod).
 */
export function createHydraulicCylinderPair(
  barrelR: number,
  barrelMat: THREE.Material,
  sealMat: THREE.Material,
  chromeMat: THREE.Material,
  mountParent: THREE.Object3D,
  pinA: THREE.Object3D,
  pinB: THREE.Object3D,
  disposables: Array<{ dispose: () => void }>,
): HydraulicCylinderLink {
  const barrelPivot = new THREE.Group();
  const baseClevisGeo = new THREE.CylinderGeometry(barrelR * 1.32, barrelR * 1.32, barrelR * 2.9, 12);
  baseClevisGeo.rotateZ(Math.PI / 2);
  const barrelGeo = new THREE.CylinderGeometry(barrelR, barrelR, 1.0, 14);
  const glandGeo = new THREE.CylinderGeometry(barrelR * 1.18, barrelR * 1.18, barrelR * 1.1, 14);

  const rodPivot = new THREE.Group();
  const rodEyeGeo = new THREE.CylinderGeometry(barrelR * 1.22, barrelR * 1.22, barrelR * 2.6, 12);
  rodEyeGeo.rotateZ(Math.PI / 2);
  const rodGeo = new THREE.CylinderGeometry(barrelR * 0.60, barrelR * 0.60, 1.0, 14);

  disposables.push(baseClevisGeo, barrelGeo, glandGeo, rodEyeGeo, rodGeo);

  barrelPivot.add(new THREE.Mesh(baseClevisGeo, barrelMat));
  const barrelMesh = new THREE.Mesh(barrelGeo, barrelMat);
  barrelMesh.castShadow = true;
  barrelPivot.add(barrelMesh);
  const glandCap = new THREE.Mesh(glandGeo, sealMat);
  barrelPivot.add(glandCap);

  rodPivot.add(new THREE.Mesh(rodEyeGeo, barrelMat));
  const rodMesh = new THREE.Mesh(rodGeo, chromeMat);
  rodMesh.castShadow = true;
  rodPivot.add(rodMesh);

  mountParent.add(barrelPivot, rodPivot);
  return { barrelPivot, barrelMesh, glandCap, rodPivot, rodMesh, mountParent, pinA, pinB };
}

/**
 * Updates a coaxial hydraulic cylinder link in mountParent local space with zero heap allocations.
 */
export function solveHydraulicCylinderLink(link: HydraulicCylinderLink): void {
  link.pinA.getWorldPosition(_wPinA);
  link.pinB.getWorldPosition(_wPinB);
  _lPinA.copy(_wPinA);
  _lPinB.copy(_wPinB);
  link.mountParent.worldToLocal(_lPinA);
  link.mountParent.worldToLocal(_lPinB);

  _cDelta.subVectors(_lPinB, _lPinA);
  const dist = Math.max(0.14, _cDelta.length());
  _cDelta.multiplyScalar(1 / dist);

  link.barrelPivot.position.copy(_lPinA);
  link.barrelPivot.quaternion.setFromUnitVectors(_PLUS_Y, _cDelta);
  const bLen = dist * 0.56;
  link.barrelMesh.scale.set(1, bLen, 1);
  link.barrelMesh.position.set(0, bLen * 0.5, 0);
  link.glandCap.position.set(0, bLen, 0);

  _cDirBA.copy(_cDelta).negate();
  link.rodPivot.position.copy(_lPinB);
  link.rodPivot.quaternion.setFromUnitVectors(_PLUS_Y, _cDirBA);
  const rLen = dist * 0.58;
  link.rodMesh.scale.set(1, rLen, 1);
  link.rodMesh.position.set(0, rLen * 0.5, 0);
}

/**
 * Builds an upgraded 3-draw-call R-1 Agricultural Herringbone Lug Tire + Concave Dish Rim + 8-Lug Hub.
 * Merging lugs & carcass keeps draw calls tiny even on dual-rear-wheel tractors!
 */
export function buildMergedAgTireParts(
  diameter: number,
  width: number,
  lugPairs: number,
): {
  rubberGeo: THREE.BufferGeometry;
  rimGeo: THREE.BufferGeometry;
  hubGeo: THREE.BufferGeometry;
} {
  const outerR = diameter * 0.5;
  const carcassR = outerR * 0.915;
  const rimR = outerR * 0.56;
  const halfW = width * 0.46;

  const rubberParts: THREE.BufferGeometry[] = [];
  const rimParts: THREE.BufferGeometry[] = [];
  const hubParts: THREE.BufferGeometry[] = [];

  // 1. Bulged Toroidal Rubber Carcass
  const prof = [
    new THREE.Vector2(rimR * 0.94, -halfW * 0.86),
    new THREE.Vector2(rimR + (carcassR - rimR) * 0.52, -halfW * 1.04),
    new THREE.Vector2(carcassR * 0.985, -halfW * 0.94),
    new THREE.Vector2(carcassR, -halfW * 0.55),
    new THREE.Vector2(carcassR * 1.005, 0),
    new THREE.Vector2(carcassR, halfW * 0.55),
    new THREE.Vector2(carcassR * 0.985, halfW * 0.94),
    new THREE.Vector2(rimR + (carcassR - rimR) * 0.52, halfW * 1.04),
    new THREE.Vector2(rimR * 0.94, halfW * 0.86),
  ];
  const tireGeo = new THREE.LatheGeometry(prof, 24);
  tireGeo.rotateZ(-Math.PI / 2);
  rubberParts.push(tireGeo);

  // Staggered 42° Herringbone R-1 Chevron Traction Lugs
  const lugH = outerR - carcassR + 0.016;
  const lugLen = width * 0.46;
  const lugThick = outerR * 0.105;
  const lugMat = new THREE.Matrix4();
  const pivotQ = new THREE.Quaternion();
  const localQ = new THREE.Quaternion();
  const localEuler = new THREE.Euler();
  const localPos = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i < lugPairs; i++) {
    for (const side of [-1, 1]) {
      const ang = ((i + (side > 0 ? 0.5 : 0)) / lugPairs) * Math.PI * 2;
      const bar = new THREE.BoxGeometry(lugLen, lugH, lugThick);
      localEuler.set(0, side * 0.54, -side * 0.08);
      localQ.setFromEuler(localEuler);
      localPos.set(side * width * 0.21, carcassR + lugH * 0.35, 0);
      lugMat.compose(localPos, localQ, new THREE.Vector3(1, 1, 1));
      bar.applyMatrix4(lugMat);
      pivotQ.setFromAxisAngle(xAxis, ang);
      bar.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(pivotQ));
      rubberParts.push(bar);
    }
  }

  // 1b. Molded Tire Sidewall Shoulder Buttress Ribs
  for (let i = 0; i < lugPairs; i++) {
    const ang = (i / lugPairs) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const rib = new THREE.BoxGeometry(width * 0.06, outerR * 0.14, outerR * 0.045);
      rib.translate(side * (halfW * 1.03), rimR + (carcassR - rimR) * 0.62, 0);
      rib.rotateX(ang);
      rubberParts.push(rib);
    }
  }

  // 2. Stepped Concave Steel Wheel Dish Rim + Outer Bead Lips + Valve Guard Boss
  const barrel = new THREE.CylinderGeometry(rimR, rimR, width * 0.84, 24);
  barrel.rotateZ(Math.PI / 2);
  rimParts.push(barrel);

  for (const sgn of [-1, 1]) {
    const lip = new THREE.TorusGeometry(rimR, outerR * 0.026, 8, 24);
    lip.rotateY(Math.PI / 2);
    lip.translate(sgn * width * 0.41, 0, 0);
    rimParts.push(lip);

    // Welded inner rim reinforcement bead flange
    const innerRing = new THREE.TorusGeometry(rimR * 0.72, outerR * 0.018, 6, 20);
    innerRing.rotateY(Math.PI / 2);
    innerRing.translate(sgn * width * 0.12, 0, 0);
    rimParts.push(innerRing);
  }
  const dish = new THREE.CylinderGeometry(rimR * 0.92, rimR * 0.70, width * 0.14, 22);
  dish.rotateZ(Math.PI / 2);
  rimParts.push(dish);

  const valveGuard = new THREE.BoxGeometry(width * 0.14, outerR * 0.05, outerR * 0.05);
  valveGuard.translate(width * 0.24, rimR * 0.82, 0);
  rimParts.push(valveGuard);

  // 3. Cast-Iron Planetary Reduction Hub + 8 Lug Studs & Washers + Outer Planetary End-Cap Bolts
  const hub = new THREE.CylinderGeometry(rimR * 0.30, rimR * 0.36, width * 0.98, 16);
  hub.rotateZ(Math.PI / 2);
  hubParts.push(hub);

  const hubCap = new THREE.CylinderGeometry(rimR * 0.22, rimR * 0.25, width * 1.04, 14);
  hubCap.rotateZ(Math.PI / 2);
  hubParts.push(hubCap);

  const boltRingR = rimR * 0.52;
  for (let b = 0; b < 8; b++) {
    const ba = (b / 8) * Math.PI * 2;
    const bolt = new THREE.CylinderGeometry(outerR * 0.024, outerR * 0.024, width * 0.98, 6);
    bolt.rotateZ(Math.PI / 2);
    bolt.translate(0, Math.cos(ba) * boltRingR, Math.sin(ba) * boltRingR);
    hubParts.push(bolt);

    const washer = new THREE.CylinderGeometry(outerR * 0.038, outerR * 0.038, width * 0.16, 8);
    washer.rotateZ(Math.PI / 2);
    washer.translate(0, Math.cos(ba) * boltRingR, Math.sin(ba) * boltRingR);
    rimParts.push(washer);
  }
  const capRingR = rimR * 0.16;
  for (let c = 0; c < 6; c++) {
    const ca = (c / 6) * Math.PI * 2;
    const capBolt = new THREE.CylinderGeometry(outerR * 0.012, outerR * 0.012, width * 1.07, 6);
    capBolt.rotateZ(Math.PI / 2);
    capBolt.translate(0, Math.cos(ca) * capRingR, Math.sin(ca) * capRingR);
    hubParts.push(capBolt);
  }

  return {
    rubberGeo: mergeStaticGeometries(rubberParts),
    rimGeo: mergeStaticGeometries(rimParts),
    hubGeo: mergeStaticGeometries(hubParts),
  };
}

/**
 * Generates a braided flexible rubber hydraulic jumper hose along a 3D spline with crimped steel end ferrules.
 */
export function makeHydraulicHoseGeo(
  points: THREE.Vector3[],
  radius = 0.016,
  tubularSegs = 14,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, tubularSegs, radius, 7, false);
}

/**
 * Builds a circular pattern of hex fastener bolt heads on X, Y, or Z plane for flanges, slew rings & covers.
 */
export function makeBoltedFlangeRingGeo(
  ringRadius: number,
  boltCount: number,
  boltRadius: number,
  boltHeight: number,
  axis: 'x' | 'y' | 'z' = 'y',
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < boltCount; i++) {
    const a = (i / boltCount) * Math.PI * 2;
    const b = new THREE.CylinderGeometry(boltRadius, boltRadius, boltHeight, 6);
    if (axis === 'x') {
      b.rotateZ(Math.PI / 2);
      b.translate(0, Math.cos(a) * ringRadius, Math.sin(a) * ringRadius);
    } else if (axis === 'z') {
      b.rotateX(Math.PI / 2);
      b.translate(Math.cos(a) * ringRadius, Math.sin(a) * ringRadius, 0);
    } else {
      b.translate(Math.cos(a) * ringRadius, 0, Math.sin(a) * ringRadius);
    }
    parts.push(b);
  }
  return mergeStaticGeometries(parts);
}

export interface HeavyEquipmentTexturePack {
  enamelBump: THREE.CanvasTexture | null;
  diamondBump: THREE.CanvasTexture | null;
  grilleMap: THREE.CanvasTexture | null;
  chevronMap: THREE.CanvasTexture | null;
}

/**
 * Deterministic procedural CanvasTexture pack for heavy machinery:
 * industrial powder-coat micro-pebble & panel seams, diamond-plate anti-slip tread,
 * perforated intake louver grille, and black/yellow counterweight hazard chevrons.
 * Safely returns null textures in headless Node test environments.
 */
export function createHeavyEquipmentTextures(
  seed: number,
  disposables: Array<{ dispose: () => void }>,
): HeavyEquipmentTexturePack {
  if (typeof document === 'undefined') {
    return { enamelBump: null, diamondBump: null, grilleMap: null, chevronMap: null };
  }

  const makeTex = (
    w: number,
    h: number,
    repX: number,
    repY: number,
    srgb: boolean,
    draw: (ctx: CanvasRenderingContext2D) => void,
  ): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) draw(ctx);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    disposables.push(tex);
    return tex;
  };

  // Deterministic LCG hash for grain noise (never uses Math.random)
  const grain = (i: number) => {
    let x = ((i ^ (seed * 2654435761)) >>> 0) || 1;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  };

  // 1. Industrial Enamel Micro-Pebble + Welded Panel Seam & Rivet Bump Map
  const enamelBump = makeTex(256, 256, 2, 2, false, (ctx) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const gx = Math.floor(grain(i * 3) * 256);
      const gy = Math.floor(grain(i * 3 + 1) * 256);
      const v = 112 + Math.floor(grain(i * 3 + 2) * 32);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(gx, gy, 2, 2);
    }
    ctx.strokeStyle = '#484848';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, 248, 248);
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();
    ctx.fillStyle = '#cfcfcf';
    for (let r = 16; r < 256; r += 32) {
      for (const ry of [12, 120, 136, 244]) {
        ctx.beginPath();
        ctx.arc(r, ry, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });

  // 2. Diamond-Plate Anti-Slip Deck / Sand-Cast Iron Bump Map
  const diamondBump = makeTex(128, 128, 6, 6, false, (ctx) => {
    ctx.fillStyle = '#5a5a5a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#dcdcdc';
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        const horiz = ((x / 32 + y / 32) & 1) === 0;
        ctx.save();
        ctx.translate(x + 16, y + 16);
        ctx.rotate(horiz ? Math.PI * 0.25 : -Math.PI * 0.25);
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  });

  // 3. Perforated Engine Intake / Radiator Mesh Louver Map
  const grilleMap = makeTex(128, 128, 4, 3, true, (ctx) => {
    ctx.fillStyle = '#1c2128';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#07090d';
    for (let y = 6; y < 128; y += 16) {
      ctx.fillRect(6, y, 116, 9);
    }
    ctx.fillStyle = '#333b46';
    for (let y = 4; y < 128; y += 16) {
      ctx.fillRect(6, y, 116, 2);
    }
  });

  // 4. High-Vis Black & Industrial Yellow Safety Hazard Chevron Stripe
  const chevronMap = makeTex(256, 64, 3, 1, true, (ctx) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#11161f';
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 24, 64);
      ctx.lineTo(x + 56, 0);
      ctx.lineTo(x + 32, 0);
      ctx.closePath();
      ctx.fill();
    }
  });

  return { enamelBump, diamondBump, grilleMap, chevronMap };
}

