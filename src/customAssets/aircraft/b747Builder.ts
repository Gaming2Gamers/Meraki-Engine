import * as THREE from 'three';
import { mergeStaticGeometries } from '../mergeHelper';
import {
  B747_DIMS,
  B747_LIVERIES,
  B747LiveryId,
  B747ShellMode,
  B747VariantId,
  getB747EngineMounts,
  getB747LandingGearSpecs,
  sampleAirfoilSection,
  sampleB747FuselageStation,
} from './b747Math';
import { createB747Textures } from './b747Textures';

export interface B747BuildOptions {
  liveryId: B747LiveryId;
  variant: B747VariantId;
  gearDeploy: number; // 0 = retracted in wheel wells, 1 = fully extended
  flapsDeg: number; // 0..30° trailing-edge takeoff/landing flaps
  throttlePct: number; // 0..100% N1 fan spin speed
  cabinGlow: number; // 0..1 interior lighting / beacon intensity
}

export interface B747MotionState {
  throttle01: number;
  gearDeploy01: number;
  flapsDeg: number;
  spoilersDeployed: boolean;
  reversersDeployed: boolean;
  doorL1Open: boolean;
  doorL2Open: boolean;
  doorUpperOpen: boolean;
  cargoOpen: boolean;
  cabinLightsOn: boolean;
  navLightsOn: boolean;
  shellMode: B747ShellMode;
}

export interface B747BuildResult {
  root: THREE.Group;
  applyExplode: (explodeM: number) => void;
  updateMotion: (dt: number, elapsed: number, state: B747MotionState) => void;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Ensures any indexed BufferGeometry has unit-length finite normals (zero degenerate seam normals).
 */
function sanitizeNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.computeVertexNormals();
  const norm = geo.getAttribute('normal');
  if (!norm) return geo;
  for (let i = 0; i < norm.count; i++) {
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(len) || len < 0.01) {
      norm.setXYZ(i, 0, 1, 0);
    } else if (Math.abs(len - 1) > 1e-3) {
      norm.setXYZ(i, nx / len, ny / len, nz / len);
    }
  }
  norm.needsUpdate = true;
  return geo;
}

function ensureOutwardWinding(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  if (!pos || !idx) {
    return sanitizeNormals(geo);
  }
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const cr = new THREE.Vector3();
  let signedVol6 = 0;
  for (let i = 0; i < idx.count; i += 3) {
    p0.fromBufferAttribute(pos, idx.getX(i));
    p1.fromBufferAttribute(pos, idx.getX(i + 1));
    p2.fromBufferAttribute(pos, idx.getX(i + 2));
    cr.crossVectors(p1, p2);
    signedVol6 += p0.dot(cr);
  }
  if (signedVol6 < 0) {
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      const c = idx.getX(i + 2);
      idx.setX(i + 1, c);
      idx.setX(i + 2, b);
    }
    idx.needsUpdate = true;
  }
  return sanitizeNormals(geo);
}

function invertWinding(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const idx = geo.getIndex();
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      const c = idx.getX(i + 2);
      idx.setX(i + 1, c);
      idx.setX(i + 2, b);
    }
    idx.needsUpdate = true;
  }
  return sanitizeNormals(geo);
}

/**
 * Lofts a closed multi-station solid mesh with explicit UVs and end caps.
 * Optionally skips doorway quad patches so opened passenger/cargo doors reveal
 * the real 3D multi-deck cabin interior with zero z-fighting!
 */
function buildLoftedSolid(
  rings: THREE.Vector3[][],
  ringUs: number[],
  ringVs: number[],
  skipQuad?: (uMid: number, vMid: number) => boolean,
): THREE.BufferGeometry {
  const nStations = rings.length;
  const nSeg = rings[0]!.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < nStations; i++) {
    const ring = rings[i]!;
    const u = ringUs[i] ?? i / Math.max(1, nStations - 1);
    for (let j = 0; j < nSeg; j++) {
      const p = ring[j]!;
      positions.push(p.x, p.y, p.z);
      uvs.push(u, ringVs[j] ?? j / Math.max(1, nSeg - 1));
    }
  }

  for (let i = 0; i < nStations - 1; i++) {
    const uMid = ((ringUs[i] ?? 0) + (ringUs[i + 1] ?? 0)) * 0.5;
    for (let j = 0; j < nSeg - 1; j++) {
      const vMid = ((ringVs[j] ?? 0) + (ringVs[j + 1] ?? 0)) * 0.5;
      if (skipQuad && skipQuad(uMid, vMid)) continue;
      const a = i * nSeg + j;
      const b = (i + 1) * nSeg + j;
      const c = (i + 1) * nSeg + (j + 1);
      const d = i * nSeg + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  // Cap start station (i = 0)
  const startCenter = new THREE.Vector3();
  for (let j = 0; j < nSeg - 1; j++) startCenter.add(rings[0]![j]!);
  startCenter.divideScalar(nSeg - 1);
  const startIdx = positions.length / 3;
  positions.push(startCenter.x, startCenter.y, startCenter.z);
  uvs.push(ringUs[0] ?? 0, 0.5);
  for (let j = 0; j < nSeg - 1; j++) {
    indices.push(startIdx, j, j + 1);
  }

  // Cap end station (i = nStations - 1)
  const lastBase = (nStations - 1) * nSeg;
  const endCenter = new THREE.Vector3();
  for (let j = 0; j < nSeg - 1; j++) endCenter.add(rings[nStations - 1]![j]!);
  endCenter.divideScalar(nSeg - 1);
  const endIdx = positions.length / 3;
  positions.push(endCenter.x, endCenter.y, endCenter.z);
  uvs.push(ringUs[nStations - 1] ?? 1, 0.5);
  for (let j = 0; j < nSeg - 1; j++) {
    indices.push(endIdx, lastBase + j + 1, lastBase + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return ensureOutwardWinding(geo);
}

/**
 * Builds a thick-lip double-walled aerodynamic turbofan nacelle shell with
 * separate sliding thrust-reverser aft sleeve and radial inlet guide vanes.
 */
function buildThickNacelleLathe(
  outerRadius: number,
  length: number,
  segments = 28,
): {
  cowlGeo: THREE.BufferGeometry;
  reverserGeo: THREE.BufferGeometry;
  lipGeo: THREE.BufferGeometry;
  coreGeo: THREE.BufferGeometry;
} {
  const halfL = length * 0.5;
  const rIn = outerRadius * 0.80;

  // Main fan cowl (forward fixed section)
  const cowlProfile: Array<[number, number]> = [
    [rIn * 0.96, -halfL * 0.18],
    [outerRadius * 0.98, -halfL * 0.18],
    [outerRadius * 1.03, halfL * 0.18],
    [outerRadius * 0.98, halfL * 0.68],
    [outerRadius * 0.88, halfL * 0.96],
    [rIn * 1.04, halfL * 0.92],
    [rIn * 0.98, halfL * 0.52],
    [rIn * 0.96, -halfL * 0.18],
  ].reverse() as Array<[number, number]>;
  const cowlGeo = new THREE.LatheGeometry(
    cowlProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
  cowlGeo.rotateX(Math.PI * 0.5);
  sanitizeNormals(cowlGeo);

  // Translating thrust-reverser aft sleeve (slides aft along -Z to expose cascade vanes!)
  const revProfile: Array<[number, number]> = [
    [rIn * 0.92, -halfL * 0.72],
    [outerRadius * 0.82, -halfL * 0.76],
    [outerRadius * 0.95, -halfL * 0.36],
    [outerRadius * 0.985, -halfL * 0.18],
    [rIn * 0.955, -halfL * 0.18],
    [rIn * 0.92, -halfL * 0.72],
  ].reverse() as Array<[number, number]>;
  const reverserGeo = new THREE.LatheGeometry(
    revProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
  reverserGeo.rotateX(Math.PI * 0.5);
  sanitizeNormals(reverserGeo);

  // Titanium anti-ice leading-edge intake lip + inner acoustic diffuser ring
  const lipProfile: Array<[number, number]> = [
    [rIn * 1.02, halfL * 0.86],
    [outerRadius * 0.895, halfL * 0.955],
    [outerRadius * 0.955, halfL * 0.80],
    [rIn * 1.04, halfL * 0.75],
    [rIn * 1.02, halfL * 0.86],
  ].reverse() as Array<[number, number]>;
  const lipGeo = new THREE.LatheGeometry(
    lipProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
  lipGeo.rotateX(Math.PI * 0.5);
  sanitizeNormals(lipGeo);

  // Exhaust core cowl + central plug cone + radial stator struts (merged for zero extra draw calls!)
  const corePts: THREE.Vector2[] = [
    new THREE.Vector2(0.003, -halfL * 1.44),
    new THREE.Vector2(outerRadius * 0.24, -halfL * 1.08),
    new THREE.Vector2(outerRadius * 0.45, -halfL * 0.82),
    new THREE.Vector2(outerRadius * 0.54, -halfL * 0.48),
  ];
  const plugGeo = new THREE.LatheGeometry(corePts, 20);
  plugGeo.rotateX(Math.PI * 0.5);

  const coreParts: THREE.BufferGeometry[] = [plugGeo];
  // 12 radial outlet guide vanes / cascade blocker bars visible inside intake & when reversers deploy
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const vane = new THREE.BoxGeometry(outerRadius * 0.032, outerRadius * 0.42, length * 0.14);
    vane.translate(0, outerRadius * 0.56, -halfL * 0.22);
    vane.rotateZ(a);
    coreParts.push(vane);
  }
  const coreGeo = sanitizeNormals(mergeStaticGeometries(coreParts));
  coreParts.forEach((g) => g.dispose());

  return { cowlGeo, reverserGeo, lipGeo, coreGeo };
}

function buildN1FanRotorGeo(
  radius: number,
  bladeCount = 22,
): { spinnerGeo: THREE.BufferGeometry; bladesGeo: THREE.BufferGeometry } {
  const spPts = [
    new THREE.Vector2(radius * 0.28, 0.0),
    new THREE.Vector2(radius * 0.24, radius * 0.28),
    new THREE.Vector2(radius * 0.14, radius * 0.56),
    new THREE.Vector2(0.003, radius * 0.78),
  ];
  const spinnerGeo = new THREE.LatheGeometry(spPts, 20);
  spinnerGeo.rotateX(Math.PI * 0.5);
  sanitizeNormals(spinnerGeo);

  const bladeParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < bladeCount; i++) {
    const a = (i / bladeCount) * Math.PI * 2;
    const bGeo = new THREE.BoxGeometry(radius * 0.028, radius * 0.72, radius * 0.24);
    bGeo.rotateY(0.54);
    bGeo.translate(0, radius * 0.54, -radius * 0.04);
    bGeo.rotateZ(a);
    bladeParts.push(bGeo);
  }
  const bladesGeo = sanitizeNormals(mergeStaticGeometries(bladeParts));
  bladeParts.forEach((b) => b.dispose());
  return { spinnerGeo, bladesGeo };
}

/**
 * Multi-part realistic aircraft seat geometry (seat pan + reclined backrest +
 * winged headrest + dual armrests + pedestal base) merged into ONE BufferGeometry
 * so all ~200+ seats render in a SINGLE InstancedMesh draw call!
 */
function buildDetailedSeatGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Cushion pan
  const pan = new THREE.BoxGeometry(0.027, 0.006, 0.026);
  pan.translate(0, 0.017, 0.002);
  parts.push(pan);
  // Under-seat aluminum leg frame
  const legL = new THREE.BoxGeometry(0.003, 0.016, 0.018);
  legL.translate(-0.009, 0.008, -0.002);
  parts.push(legL);
  const legR = new THREE.BoxGeometry(0.003, 0.016, 0.018);
  legR.translate(0.009, 0.008, -0.002);
  parts.push(legR);
  // Reclined padded backrest
  const back = new THREE.BoxGeometry(0.025, 0.036, 0.006);
  back.rotateX(-0.18);
  back.translate(0, 0.036, -0.011);
  parts.push(back);
  // Upper ergonomic headrest bolster + winged side ears
  const head = new THREE.BoxGeometry(0.019, 0.010, 0.008);
  head.translate(0, 0.056, -0.015);
  parts.push(head);
  for (const hx of [-0.0095, 0.0095]) {
    const ear = new THREE.BoxGeometry(0.0032, 0.009, 0.007);
    ear.rotateY(hx < 0 ? 0.32 : -0.32);
    ear.translate(hx, 0.056, -0.0125);
    parts.push(ear);
  }
  // Recessed seatback IFE screen & tray-table relief on rear of backrest
  const ife = new THREE.BoxGeometry(0.016, 0.011, 0.0025);
  ife.rotateX(-0.18);
  ife.translate(0, 0.043, -0.0145);
  parts.push(ife);
  // Dual side armrests
  const armL = new THREE.BoxGeometry(0.0035, 0.0035, 0.020);
  armL.translate(-0.0145, 0.026, 0.001);
  parts.push(armL);
  const armR = new THREE.BoxGeometry(0.0035, 0.0035, 0.020);
  armR.translate(0.0145, 0.026, 0.001);
  parts.push(armR);

  const merged = sanitizeNormals(mergeStaticGeometries(parts, 'none'));
  parts.forEach((p) => p.dispose());
  return merged;
}

function buildHalfWingLoft(side: -1 | 1, variant: B747VariantId): THREE.BufferGeometry {
  const halfSpan = B747_DIMS.halfSpan * (variant === '747_8' ? 1.06 : 1.0);
  const sweepRad = (B747_DIMS.wingSweepDeg * Math.PI) / 180;
  const dihRad = (B747_DIMS.wingDihedralDeg * Math.PI) / 180;
  const airfoil = sampleAirfoilSection(0.118, 0.022, 10);
  const rootChord = B747_DIMS.wingRootChord;
  const tipChord = variant === '747_8' ? 0.125 : B747_DIMS.wingTipChord;

  const xStations = [0.06, 0.19, 0.42, 0.75, 1.18, 1.56, halfSpan];
  const rings: THREE.Vector3[][] = [];
  const us: number[] = [];

  for (let s = 0; s < xStations.length; s++) {
    const absX = xStations[s]!;
    const frac = absX / halfSpan;
    const yehudiFlare = frac < 0.34 ? (0.34 - frac) * 0.48 : 0;
    const chord = rootChord * (1 - frac) + tipChord * frac + yehudiFlare;
    const thickScale = frac < 0.25 ? 1.25 : THREE.MathUtils.lerp(1.05, 0.72, frac);
    const zLe = B747_DIMS.wingRootLeZ - absX * Math.tan(sweepRad);
    const yBase = B747_DIMS.wingRootY + absX * Math.tan(dihRad);
    const twistRad = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(2.2, -1.8, frac));

    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < airfoil.length; j++) {
      const [uC, vT] = airfoil[j]!;
      const localZ = -uC * chord;
      const localY = vT * chord * thickScale;
      const cosT = Math.cos(twistRad);
      const sinT = Math.sin(twistRad);
      ring.push(new THREE.Vector3(side * absX, yBase + (localZ * sinT + localY * cosT), zLe + (localZ * cosT - localY * sinT)));
    }
    rings.push(ring);
    us.push(frac);
  }

  if (variant === '747_400') {
    const tipX = halfSpan;
    const tipY = B747_DIMS.wingRootY + tipX * Math.tan(dihRad);
    const tipZLe = B747_DIMS.wingRootLeZ - tipX * Math.tan(sweepRad);
    const wlChord = 0.095;
    rings.push(
      airfoil.map(
        ([uC, vT]) =>
          new THREE.Vector3(side * (tipX + 0.048), tipY + 0.148, tipZLe - 0.115 - uC * wlChord + vT * wlChord * 0.6),
      ),
    );
    us.push(1.0);
  } else if (variant === '747_8') {
    const extX = halfSpan + 0.088;
    const extY = B747_DIMS.wingRootY + extX * Math.tan(dihRad) + 0.035;
    const extZLe = B747_DIMS.wingRootLeZ - halfSpan * Math.tan(sweepRad) - 0.168;
    const rkChord = 0.052;
    rings.push(airfoil.map(([uC, vT]) => new THREE.Vector3(side * extX, extY + vT * rkChord * 0.5, extZLe - uC * rkChord)));
    us.push(1.0);
  }

  return buildLoftedSolid(rings, us, airfoil.map((a) => a[0]));
}

function buildTailFinLoft(): THREE.BufferGeometry {
  const airfoil = sampleAirfoilSection(0.11, 0, 8);
  const stations = [
    { y: B747_DIMS.vTailBaseY - 0.04, zLe: B747_DIMS.vTailBaseZ + 0.16, chord: B747_DIMS.vTailRootChord + 0.18 },
    { y: B747_DIMS.vTailBaseY + 0.08, zLe: B747_DIMS.vTailBaseZ, chord: B747_DIMS.vTailRootChord },
    { y: (B747_DIMS.vTailBaseY + B747_DIMS.vTailTipY) * 0.52, zLe: -1.43, chord: 0.44 },
    { y: B747_DIMS.vTailTipY, zLe: -1.69, chord: B747_DIMS.vTailTipChord },
  ];
  const rings = stations.map((st) =>
    airfoil.map(([uC, vT]) => new THREE.Vector3(vT * st.chord, st.y, st.zLe - uC * st.chord)),
  );
  return buildLoftedSolid(
    rings,
    stations.map((_, i) => i / (stations.length - 1)),
    airfoil.map((a) => a[0]),
  );
}

function buildHorizontalStabLoft(side: -1 | 1): THREE.BufferGeometry {
  const airfoil = sampleAirfoilSection(0.095, 0, 6);
  const sweepRad = (B747_DIMS.hTailSweepDeg * Math.PI) / 180;
  const dihRad = (B747_DIMS.hTailDihedralDeg * Math.PI) / 180;
  const xs = [0.02, 0.28, B747_DIMS.hTailHalfSpan];
  const rings = xs.map((ax) => {
    const frac = ax / B747_DIMS.hTailHalfSpan;
    const chord = THREE.MathUtils.lerp(B747_DIMS.hTailRootChord, B747_DIMS.hTailTipChord, frac);
    const zLe = B747_DIMS.hTailRootZ - ax * Math.tan(sweepRad);
    const y = B747_DIMS.hTailRootY + ax * Math.tan(dihRad);
    return airfoil.map(([uC, vT]) => new THREE.Vector3(side * ax, y + vT * chord, zLe - uC * chord));
  });
  return buildLoftedSolid(
    rings,
    xs.map((ax) => ax / B747_DIMS.hTailHalfSpan),
    airfoil.map((a) => a[0]),
  );
}

export function buildBoeing747(opts: B747BuildOptions): B747BuildResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const livery = B747_LIVERIES.find((l) => l.id === opts.liveryId) ?? B747_LIVERIES[0]!;
  const tex = createB747Textures(livery);
  disposables.push(tex);

  const root = new THREE.Group();
  root.name = `boeing_747_${opts.variant}`;
  // True 1:1 real-world meters (18 * 1/18 = 1.0 -> ~70.7m long, 64.4m wingspan, 19.4m tall)
  root.scale.setScalar(18);

  const tierExterior = new THREE.Group();
  tierExterior.name = 'tier_fuselage_exterior';
  const tierWings = new THREE.Group();
  tierWings.name = 'tier_wings_empennage';
  const tierEngines = new THREE.Group();
  tierEngines.name = 'tier_turbofan_pods';
  const tierGear = new THREE.Group();
  tierGear.name = 'tier_landing_gear';
  const tierCabin = new THREE.Group();
  tierCabin.name = 'tier_internal_cabin';
  root.add(tierExterior, tierWings, tierEngines, tierGear, tierCabin);

  // Shared High-Contrast PBR Materials
  const fuselageMat = new THREE.MeshPhysicalMaterial({
    color: tex.fuselageMap ? 0xffffff : new THREE.Color(livery.upperHex),
    ...(tex.fuselageMap ? { map: tex.fuselageMap } : {}),
    ...(tex.fuselageRoughMap ? { roughnessMap: tex.fuselageRoughMap } : {}),
    metalness: livery.metalness,
    roughness: livery.roughness,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });
  const cabinLinerMat = new THREE.MeshStandardMaterial({
    color: 0xe6e2d8, // Warm sunlit Boeing interior cream composite sidewall!
    metalness: 0.05,
    roughness: 0.74,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: tex.wingMap ? 0xffffff : new THREE.Color(livery.wingHex),
    ...(tex.wingMap ? { map: tex.wingMap } : {}),
    metalness: 0.36,
    roughness: 0.30,
  });
  const tailMat = new THREE.MeshPhysicalMaterial({
    color: tex.tailMap ? 0xffffff : new THREE.Color(livery.tailHex),
    ...(tex.tailMap ? { map: tex.tailMap } : {}),
    metalness: 0.18,
    roughness: 0.28,
    clearcoat: 0.55,
  });
  const bellyMetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.bellyHex),
    metalness: 0.78,
    roughness: 0.24,
  });
  const nacellePaintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(livery.nacelleHex),
    metalness: 0.22,
    roughness: 0.24,
    clearcoat: 0.68,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xd0d7e2,
    metalness: 0.92,
    roughness: 0.22,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    metalness: 0.75,
    roughness: 0.42,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16191e,
    metalness: 0.06,
    roughness: 0.88,
  });
  const cockpitGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1828,
    metalness: 0.25,
    roughness: 0.05,
    transparent: true,
    opacity: 0.56,
    clearcoat: 1.0,
    reflectivity: 0.95,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const spinnerMat = new THREE.MeshStandardMaterial({
    color: tex.spinnerMap ? 0xffffff : 0x161b22,
    ...(tex.spinnerMap ? { map: tex.spinnerMap } : {}),
    metalness: 0.42,
    roughness: 0.26,
  });
  const cabinFloorMat = new THREE.MeshStandardMaterial({
    color: tex.carpetMap ? 0xffffff : 0x323d52,
    ...(tex.carpetMap ? { map: tex.carpetMap } : {}),
    metalness: 0.08,
    roughness: 0.86,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x1d4d88,
    metalness: 0.06,
    roughness: 0.82,
  });
  const cabinLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: 0xffd594,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  const cockpitPfdMat = new THREE.MeshStandardMaterial({
    color: tex.cockpitPfdMap ? 0xffffff : 0x14263a,
    ...(tex.cockpitPfdMap ? { map: tex.cockpitPfdMap, emissiveMap: tex.cockpitPfdMap } : {}),
    emissive: new THREE.Color(0x9ee8ff),
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  const cargoUldMat = new THREE.MeshStandardMaterial({
    color: 0xb98d4b,
    metalness: 0.55,
    roughness: 0.48,
  });
  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const navGreenMat = new THREE.MeshStandardMaterial({
    color: 0x18e068,
    emissive: 0x10cc55,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });
  const navWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf6faff,
    emissiveIntensity: 1.8,
    roughness: 0.12,
  });
  disposables.push(
    fuselageMat,
    cabinLinerMat,
    wingMat,
    tailMat,
    bellyMetalMat,
    nacellePaintMat,
    titaniumMat,
    darkMetalMat,
    tireMat,
    cockpitGlassMat,
    spinnerMat,
    cabinFloorMat,
    seatMat,
    cabinLightMat,
    cockpitPfdMat,
    cargoUldMat,
    beaconRedMat,
    navGreenMat,
    navWhiteMat,
  );

  // =========================================================================
  // 1) DOUBLE-DECK LOFTED FUSELAGE (with REAL openable door cutout apertures!)
  // =========================================================================
  const tStations = [
    0.0, 0.03, 0.075, 0.13, 0.19, 0.25, 0.31, 0.37, 0.43, 0.49, 0.55, 0.60, 0.645, 0.68, 0.71, 0.738,
    0.768, 0.798, 0.828, 0.858, 0.884, 0.908, 0.932, 0.956, 0.978, 1.0,
  ];
  const circSegs = 40;
  const fuseRings: THREE.Vector3[][] = [];
  const innerRings: THREE.Vector3[][] = [];
  const fuseUs: number[] = [];
  const fuseVs: number[] = [];
  for (let j = 0; j <= circSegs; j++) {
    fuseVs.push(j / circSegs);
  }
  for (const t of tStations) {
    const st = sampleB747FuselageStation(t, opts.variant);
    const ring: THREE.Vector3[] = [];
    const inRing: THREE.Vector3[] = [];
    const wallT = 0.0085; // ~15cm real composite/aluminum fuselage wall thickness
    for (let j = 0; j <= circSegs; j++) {
      const theta = -Math.PI * 0.5 + (j / circSegs) * Math.PI * 2;
      const sx = Math.cos(theta);
      const sy = Math.sin(theta);
      const ry = sy >= 0 ? st.ryTop : st.ryBottom;
      const bulge = sy > 0.2 && st.ryTop > st.ryBottom * 1.15 ? 1.0 - Math.sin((sy - 0.2) * 1.2) * 0.06 : 1.0;
      const ox = sx * st.rx * bulge;
      const oy = st.cy + sy * ry;
      ring.push(new THREE.Vector3(ox, oy, st.z));
      inRing.push(new THREE.Vector3(sx * Math.max(0.005, st.rx * bulge - wallT), st.cy + sy * Math.max(0.005, ry - wallT), st.z));
    }
    fuseRings.push(ring);
    innerRings.push(inRing);
    fuseUs.push(t);
  }

  // Real cutout apertures in BOTH outer skin and inner cabin liner for doors L1, L2, Upper-Deck & Cargo!
  const isDoorCutout = (uMid: number, vMid: number): boolean => {
    const isL1 = !livery.isCargo && uMid > 0.828 && uMid < 0.858 && vMid > 0.70 && vMid < 0.78;
    const isL2 = !livery.isCargo && uMid > 0.710 && uMid < 0.738 && vMid > 0.70 && vMid < 0.78;
    const isUpper = !livery.isCargo && uMid > 0.710 && uMid < 0.738 && vMid > 0.59 && vMid < 0.66;
    const isCargoR = uMid > 0.680 && uMid < 0.712 && vMid > 0.14 && vMid < 0.22;
    return isL1 || isL2 || isUpper || isCargoR;
  };

  const fuseGeo = buildLoftedSolid(fuseRings, fuseUs, fuseVs, isDoorCutout);
  const fuseMesh = new THREE.Mesh(fuseGeo, fuselageMat);
  fuseMesh.name = 'b747_fuselage_shell';
  fuseMesh.castShadow = true;
  fuseMesh.receiveShadow = true;
  tierExterior.add(fuseMesh);
  disposables.push(fuseGeo);

  // Inner cabin wall liner (cream interior skin with matching door cutouts so cabin feels solid inside!)
  const linerGeo = invertWinding(buildLoftedSolid(innerRings, fuseUs, fuseVs, isDoorCutout));
  const linerMesh = new THREE.Mesh(linerGeo, cabinLinerMat);
  linerMesh.name = 'b747_cabin_inner_liner';
  tierCabin.add(linerMesh);
  disposables.push(linerGeo);

  // Belly wing-to-body canoe fairing + SATCOM radome + VHF blade antennas + APU tail exhaust + door jambs
  const extTrimParts: THREE.BufferGeometry[] = [];
  const fairingGeo = new THREE.BoxGeometry(0.365, 0.118, 0.94);
  fairingGeo.translate(0, B747_DIMS.wingRootY + 0.004, 0.24);
  extTrimParts.push(fairingGeo);
  const fNose = new THREE.CylinderGeometry(0.095, 0.17, 0.28, 16);
  fNose.rotateX(Math.PI * 0.5);
  fNose.scale(1.0, 0.36, 1.0);
  fNose.translate(0, B747_DIMS.wingRootY + 0.002, 0.78);
  extTrimParts.push(fNose);
  const fTail = new THREE.CylinderGeometry(0.17, 0.065, 0.36, 16);
  fTail.rotateX(Math.PI * 0.5);
  fTail.scale(1.0, 0.36, 1.0);
  fTail.translate(0, B747_DIMS.wingRootY + 0.006, -0.34);
  extTrimParts.push(fTail);
  // Dorsal Ku-band SATCOM radome blister on upper crown
  const satcom = new THREE.SphereGeometry(0.048, 16, 10);
  satcom.scale(0.62, 0.42, 1.95);
  satcom.translate(0, B747_DIMS.fuselageCenterY + B747_DIMS.fuselageRadiusY + 0.015, -0.18);
  extTrimParts.push(satcom);
  // VHF & GPS blade antennas (dorsal + ventral)
  for (const [ay, az] of [
    [B747_DIMS.fuselageCenterY + B747_DIMS.fuselageRadiusY + B747_DIMS.humpBoost + 0.015, 0.72],
    [B747_DIMS.fuselageCenterY + B747_DIMS.fuselageRadiusY + 0.018, -0.62],
    [B747_DIMS.fuselageCenterY - B747_DIMS.fuselageRadiusY - 0.012, 0.98],
  ]) {
    const blade = new THREE.BoxGeometry(0.005, 0.032, 0.022);
    blade.translate(0, ay!, az!);
    extTrimParts.push(blade);
  }
  // APU tailcone titanium exhaust pipe
  const halfLen = B747_DIMS.halfLen * (opts.variant === '747_8' ? 1.04 : 1.0);
  const apuPipe = new THREE.CylinderGeometry(0.018, 0.025, 0.09, 14);
  apuPipe.rotateX(Math.PI * 0.5);
  apuPipe.translate(0, B747_DIMS.fuselageCenterY + 0.145, -halfLen - 0.015);
  extTrimParts.push(apuPipe);
  // Subtle wheel-well door bay skirts on nose & belly
  const noseBayRim = new THREE.BoxGeometry(0.072, 0.014, 0.17);
  noseBayRim.translate(0, 0.165, 1.44);
  extTrimParts.push(noseBayRim);

  const bellyFairingMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(extTrimParts)), bellyMetalMat);
  bellyFairingMesh.name = 'b747_fairings_antennas';
  bellyFairingMesh.castShadow = true;
  tierExterior.add(bellyFairingMesh);
  extTrimParts.forEach((g) => g.dispose());
  disposables.push(bellyFairingMesh.geometry);

  // Recessed translucent 6-pane flight-deck eyebrow windows + solid metallic window mullions flush to nose slope
  const winZ = halfLen * 0.808;
  const winY = B747_DIMS.fuselageCenterY + B747_DIMS.fuselageRadiusY + 0.032;
  const paneParts: THREE.BufferGeometry[] = [];
  const mullionParts: THREE.BufferGeometry[] = [];
  for (let p = -2.5; p <= 2.5; p += 1) {
    const yaw = p * 0.21;
    const g = new THREE.BoxGeometry(0.044, 0.034, 0.010);
    g.rotateX(-0.60);
    g.translate(0, 0, 0.114);
    g.rotateY(yaw);
    g.translate(0, winY, winZ - 0.072);
    paneParts.push(g);

    const mul = new THREE.BoxGeometry(0.0055, 0.040, 0.015);
    mul.rotateX(-0.60);
    mul.translate(0.022, 0, 0.115);
    mul.rotateY(yaw);
    mul.translate(0, winY, winZ - 0.072);
    mullionParts.push(mul);
  }
  const topBrow = new THREE.BoxGeometry(0.24, 0.007, 0.015);
  topBrow.rotateX(-0.60);
  topBrow.translate(0, winY + 0.019, winZ + 0.033);
  mullionParts.push(topBrow);

  const cockpitMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(paneParts)), cockpitGlassMat);
  cockpitMesh.name = 'b747_flightdeck_windows';
  cockpitMesh.renderOrder = 3;
  tierExterior.add(cockpitMesh);
  paneParts.forEach((g) => g.dispose());
  disposables.push(cockpitMesh.geometry);

  const mullionMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(mullionParts)), darkMetalMat);
  mullionMesh.name = 'b747_cockpit_mullions';
  tierExterior.add(mullionMesh);
  mullionParts.forEach((g) => g.dispose());
  disposables.push(mullionMesh.geometry);

  // =========================================================================
  // 1B) ARTICULATED PLUG DOORS (L1, L2, Upper Deck & Lower Cargo Bay!)
  // =========================================================================
  const makeHingedDoor = (
    name: string,
    tCenter: number,
    vCenter: number,
    widthM: number,
    heightM: number,
    hingeSign: -1 | 1,
    mat: THREE.Material,
  ) => {
    const st = sampleB747FuselageStation(tCenter, opts.variant);
    const theta = -Math.PI * 0.5 + vCenter * Math.PI * 2;
    const sx = Math.cos(theta);
    const sy = Math.sin(theta);
    const ry = sy >= 0 ? st.ryTop : st.ryBottom;
    const bulge = sy > 0.2 && st.ryTop > st.ryBottom * 1.15 ? 1.0 - Math.sin((sy - 0.2) * 1.2) * 0.06 : 1.0;

    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(sx * st.rx * bulge, st.cy + sy * ry, st.z + hingeSign * (widthM * 0.5));
    // Tilt slightly outward to match curved fuselage shoulder on upper deck
    pivot.rotation.z = sy > 0.25 ? -0.35 : 0;

    const doorShape = new THREE.Shape();
    doorShape.moveTo(-widthM * 0.5, -heightM * 0.5);
    doorShape.lineTo(widthM * 0.5, -heightM * 0.5);
    doorShape.lineTo(widthM * 0.5, heightM * 0.5);
    doorShape.lineTo(-widthM * 0.5, heightM * 0.5);
    doorShape.closePath();

    if (name !== 'b747_door_cargo_r') {
      // True CW porthole aperture hole cut directly into the passenger plug door leaf!
      const hw = widthM * 0.14;
      const hh = heightM * 0.14;
      const hy = heightM * 0.14;
      const hole = new THREE.Path();
      hole.moveTo(-hw, hy - hh);
      hole.lineTo(-hw, hy + hh);
      hole.lineTo(hw, hy + hh);
      hole.lineTo(hw, hy - hh);
      hole.closePath();
      doorShape.holes.push(hole);
    }

    const doorGeo = new THREE.ExtrudeGeometry(doorShape, { depth: 0.014, bevelEnabled: false });
    doorGeo.translate(0, 0, -0.007);
    // Align extruded profile to YZ door plane (normal along +X, det = +1)
    doorGeo.rotateY(-Math.PI * 0.5);
    doorGeo.translate(0, 0, -hingeSign * (widthM * 0.5));
    const doorMesh = new THREE.Mesh(sanitizeNormals(doorGeo), mat);
    doorMesh.castShadow = true;
    pivot.add(doorMesh);
    disposables.push(doorGeo);

    tierExterior.add(pivot);
    return pivot;
  };

  // Compute exact aperture center/height directly from the lofted fuselage ring bounds
  const evalAperture = (t0: number, t1: number, vMin: number, vMax: number) => {
    const tMid = (t0 + t1) * 0.5;
    const st0 = sampleB747FuselageStation(t0, opts.variant);
    const st1 = sampleB747FuselageStation(t1, opts.variant);
    const st = sampleB747FuselageStation(tMid, opts.variant);
    const ptAt = (v: number) => {
      const th = -Math.PI * 0.5 + v * Math.PI * 2;
      const sx = Math.cos(th);
      const sy = Math.sin(th);
      const ry = sy >= 0 ? st.ryTop : st.ryBottom;
      const bulge = sy > 0.2 && st.ryTop > st.ryBottom * 1.15 ? 1.0 - Math.sin((sy - 0.2) * 1.2) * 0.06 : 1.0;
      return { x: sx * st.rx * bulge, y: st.cy + sy * ry };
    };
    const pTop = ptAt(vMin);
    const pBot = ptAt(vMax);
    const w = Math.abs(st1.z - st0.z);
    const h = Math.abs(pTop.y - pBot.y);
    return { tMid, vMid: (vMin + vMax) * 0.5, x: (pTop.x + pBot.x) * 0.5, y: (pTop.y + pBot.y) * 0.5, z: st.z, w, h };
  };

  const apL1 = evalAperture(0.828, 0.858, 0.70, 0.775);
  const apL2 = evalAperture(0.710, 0.738, 0.70, 0.775);
  const apUpper = evalAperture(0.710, 0.738, 0.60, 0.65);
  const apCargo = evalAperture(0.680, 0.712, 0.15, 0.225);

  const doorL1Pivot = makeHingedDoor('b747_door_l1', apL1.tMid, apL1.vMid, apL1.w, apL1.h, 1, nacellePaintMat);
  const doorL2Pivot = makeHingedDoor('b747_door_l2', apL2.tMid, apL2.vMid, apL2.w, apL2.h, 1, nacellePaintMat);
  const doorUpperPivot = makeHingedDoor('b747_door_upper_l', apUpper.tMid, apUpper.vMid, apUpper.w, apUpper.h, 1, nacellePaintMat);
  const doorCargoPivot = makeHingedDoor('b747_door_cargo_r', apCargo.tMid, apCargo.vMid, apCargo.w, apCargo.h, 1, bellyMetalMat);

  // Clean structural door-frame jambs, sill thresholds & side pillars flush to exact cutout edges
  const frameParts: THREE.BufferGeometry[] = [];
  const addDoorFrame = (ap: ReturnType<typeof evalAperture>) => {
    const depth = 0.030;
    const thickness = 0.011;
    const sill = new THREE.BoxGeometry(depth, thickness, ap.w + thickness * 1.6);
    sill.translate(ap.x, ap.y - ap.h * 0.5, ap.z);
    frameParts.push(sill);
    const lintel = new THREE.BoxGeometry(depth, thickness, ap.w + thickness * 1.6);
    lintel.translate(ap.x, ap.y + ap.h * 0.5, ap.z);
    frameParts.push(lintel);
    const jambF = new THREE.BoxGeometry(depth, ap.h + thickness, thickness);
    jambF.translate(ap.x, ap.y, ap.z + ap.w * 0.5);
    frameParts.push(jambF);
    const jambA = new THREE.BoxGeometry(depth, ap.h + thickness, thickness);
    jambA.translate(ap.x, ap.y, ap.z - ap.w * 0.5);
    frameParts.push(jambA);
  };
  if (!livery.isCargo) {
    addDoorFrame(apL1);
    addDoorFrame(apL2);
    addDoorFrame(apUpper);
  }
  addDoorFrame(apCargo);
  const doorFramesMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(frameParts)), titaniumMat);
  doorFramesMesh.name = 'b747_door_frames';
  tierExterior.add(doorFramesMesh);
  frameParts.forEach((g) => g.dispose());
  disposables.push(doorFramesMesh.geometry);

  // =========================================================================
  // 2) SWEPT SUPERCRITICAL MAIN WINGS + FLAPS + SPOILERS + EMPENNAGE
  // =========================================================================
  const wingL = buildHalfWingLoft(-1, opts.variant);
  const wingR = buildHalfWingLoft(1, opts.variant);
  const wingMerged = mergeStaticGeometries([wingL, wingR]);
  wingL.dispose();
  wingR.dispose();
  const wingMesh = new THREE.Mesh(wingMerged, wingMat);
  wingMesh.name = 'b747_main_wings';
  wingMesh.castShadow = true;
  wingMesh.receiveShadow = true;
  tierWings.add(wingMesh);
  disposables.push(wingMerged);

  const sweepRad = (B747_DIMS.wingSweepDeg * Math.PI) / 180;
  const dihRad = (B747_DIMS.wingDihedralDeg * Math.PI) / 180;
  const spanUsed = B747_DIMS.halfSpan * (opts.variant === '747_8' ? 1.06 : 1.0);
  const tipC = opts.variant === '747_8' ? 0.125 : B747_DIMS.wingTipChord;
  const wingTePoint = (absX: number): THREE.Vector3 => {
    const f = absX / spanUsed;
    const yeh = f < 0.34 ? (0.34 - f) * 0.48 : 0;
    const ch = B747_DIMS.wingRootChord * (1 - f) + tipC * f + yeh;
    const zLe = B747_DIMS.wingRootLeZ - absX * Math.tan(sweepRad);
    const y = B747_DIMS.wingRootY + absX * Math.tan(dihRad);
    return new THREE.Vector3(absX, y - 0.004, zLe - ch * 0.96);
  };

  // 8 flap-track canoes + wingtip nav housings merged
  const canoeParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    for (const frac of [0.22, 0.36, 0.50, 0.68]) {
      const ax = B747_DIMS.halfSpan * frac;
      const zLe = B747_DIMS.wingRootLeZ - ax * Math.tan(sweepRad);
      const chord = THREE.MathUtils.lerp(B747_DIMS.wingRootChord, B747_DIMS.wingTipChord, frac) + (frac < 0.34 ? (0.34 - frac) * 0.48 : 0);
      const y = B747_DIMS.wingRootY + ax * Math.tan(dihRad) - 0.022;
      const c = new THREE.CylinderGeometry(0.011, 0.017, 0.155, 10);
      c.rotateX(Math.PI * 0.5);
      c.translate(side * ax, y, zLe - chord * 0.92);
      canoeParts.push(c);
    }
  }
  const canoeMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(canoeParts)), bellyMetalMat);
  tierWings.add(canoeMesh);
  canoeParts.forEach((g) => g.dispose());
  disposables.push(canoeMesh.geometry);

  // Articulated Trailing-Edge Flaps & Deployable Upper-Wing Spoilers
  const flapPivots: Array<{ group: THREE.Group }> = [];
  const spoilerPivots: Array<{ group: THREE.Group }> = [];
  const teIn = wingTePoint(0.42);
  const teOut = wingTePoint(1.16);
  const flapSpanLen = teIn.distanceTo(teOut);
  const flapMid = teIn.clone().add(teOut).multiplyScalar(0.5);
  const teYaw = Math.atan2(teOut.z - teIn.z, teOut.x - teIn.x);
  for (const side of [-1, 1] as const) {
    const fGroup = new THREE.Group();
    fGroup.position.set(side * flapMid.x, flapMid.y, flapMid.z);
    fGroup.rotation.order = 'YXZ';
    fGroup.rotation.y = side === 1 ? -teYaw : teYaw;
    fGroup.rotation.z = side * dihRad;
    const fGeo = new THREE.BoxGeometry(flapSpanLen, 0.011, 0.062);
    fGeo.translate(0, 0, -0.031);
    fGroup.add(new THREE.Mesh(fGeo, bellyMetalMat));
    disposables.push(fGeo);
    tierWings.add(fGroup);
    flapPivots.push({ group: fGroup });

    const sGroup = new THREE.Group();
    sGroup.position.set(side * flapMid.x, flapMid.y + 0.032, flapMid.z + 0.095);
    sGroup.rotation.order = 'YXZ';
    sGroup.rotation.y = side === 1 ? -teYaw : teYaw;
    sGroup.rotation.z = side * dihRad;
    const sGeo = new THREE.BoxGeometry(flapSpanLen * 0.85, 0.008, 0.044);
    sGeo.translate(0, 0, -0.022);
    sGroup.add(new THREE.Mesh(sGeo, darkMetalMat));
    disposables.push(sGeo);
    tierWings.add(sGroup);
    spoilerPivots.push({ group: sGroup });
  }

  const vTailGeo = buildTailFinLoft();
  const vTailMesh = new THREE.Mesh(vTailGeo, tailMat);
  vTailMesh.name = 'b747_vertical_tail';
  vTailMesh.castShadow = true;
  tierWings.add(vTailMesh);
  disposables.push(vTailGeo);

  const hStabL = buildHorizontalStabLoft(-1);
  const hStabR = buildHorizontalStabLoft(1);
  const hStabMerged = mergeStaticGeometries([hStabL, hStabR]);
  hStabL.dispose();
  hStabR.dispose();
  const hStabMesh = new THREE.Mesh(hStabMerged, wingMat);
  hStabMesh.name = 'b747_horizontal_stabs';
  hStabMesh.castShadow = true;
  tierWings.add(hStabMesh);
  disposables.push(hStabMerged);

  // =========================================================================
  // 3) 4× UNDERWING HIGH-BYPASS TURBOFAN PODS (Translating Thrust Reversers!)
  // =========================================================================
  const engineMounts = getB747EngineMounts(opts.variant);
  const cowlParts: THREE.BufferGeometry[] = [];
  const reverserParts: THREE.BufferGeometry[] = [];
  const lipCoreParts: THREE.BufferGeometry[] = [];
  const pylonParts: THREE.BufferGeometry[] = [];
  const fanRotors: THREE.Group[] = [];

  for (let i = 0; i < engineMounts.length; i++) {
    const m = engineMounts[i]!;
    const { cowlGeo, reverserGeo, lipGeo, coreGeo } = buildThickNacelleLathe(m.radius, m.length, 28);
    const [mx, my, mz] = m.position;
    cowlGeo.translate(mx, my, mz);
    reverserGeo.translate(mx, my, mz);
    lipGeo.translate(mx, my, mz);
    coreGeo.translate(mx, my, mz);
    cowlParts.push(cowlGeo);
    reverserParts.push(reverserGeo);
    lipCoreParts.push(lipGeo, coreGeo);

    const pyH = Math.max(0.06, m.pylonTopY - (my + m.radius * 0.72));
    const pyGeo = new THREE.BoxGeometry(0.022, pyH + 0.04, m.length * 0.92);
    pyGeo.translate(mx, my + m.radius * 0.72 + pyH * 0.5, mz - 0.08);
    pylonParts.push(pyGeo);

    const rotorGroup = new THREE.Group();
    rotorGroup.name = m.id;
    rotorGroup.position.set(mx, my, mz + m.length * 0.24);
    const { spinnerGeo, bladesGeo } = buildN1FanRotorGeo(m.radius * 0.79, 22);
    rotorGroup.add(new THREE.Mesh(spinnerGeo, spinnerMat));
    rotorGroup.add(new THREE.Mesh(bladesGeo, darkMetalMat));
    disposables.push(spinnerGeo, bladesGeo);
    tierEngines.add(rotorGroup);
    fanRotors.push(rotorGroup);
  }

  const cowlsMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(cowlParts)), nacellePaintMat);
  cowlsMesh.castShadow = true;
  tierEngines.add(cowlsMesh);
  cowlParts.forEach((g) => g.dispose());
  disposables.push(cowlsMesh.geometry);

  const reverserMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(reverserParts)), nacellePaintMat);
  reverserMesh.name = 'b747_thrust_reversers';
  tierEngines.add(reverserMesh);
  reverserParts.forEach((g) => g.dispose());
  disposables.push(reverserMesh.geometry);

  const lipsMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(lipCoreParts)), titaniumMat);
  tierEngines.add(lipsMesh);
  lipCoreParts.forEach((g) => g.dispose());
  disposables.push(lipsMesh.geometry);

  const pylonsMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(pylonParts)), bellyMetalMat);
  tierEngines.add(pylonsMesh);
  pylonParts.forEach((g) => g.dispose());
  disposables.push(pylonsMesh.geometry);

  // =========================================================================
  // 4) 18-WHEEL RETRACTABLE WIDEBODY LANDING GEAR (Oleo Struts + Drag Braces)
  // =========================================================================
  const gSpec = getB747LandingGearSpecs();
  const tireGeo = new THREE.CylinderGeometry(gSpec.wheelRadius, gSpec.wheelRadius, gSpec.wheelWidth, 16);
  tireGeo.rotateZ(Math.PI * 0.5);
  const hubGeo = new THREE.CylinderGeometry(gSpec.wheelRadius * 0.48, gSpec.wheelRadius * 0.48, gSpec.wheelWidth * 1.08, 12);
  hubGeo.rotateZ(Math.PI * 0.5);
  disposables.push(tireGeo, hubGeo);

  const strutRefs: Array<{ pivot: THREE.Group; retractAxis: 'x' | 'z'; retractSign: number }> = [];
  const wheelWorldParents: Array<{ parent: THREE.Group; offset: THREE.Vector3 }> = [];

  const nosePivot = new THREE.Group();
  nosePivot.position.set(gSpec.noseGear.x, gSpec.noseGear.pivotY, gSpec.noseGear.z);
  const noseStrut = new THREE.CylinderGeometry(0.011, 0.009, gSpec.noseGear.strutLen, 10);
  noseStrut.translate(0, -gSpec.noseGear.strutLen * 0.5, 0);
  const noseAxle = new THREE.CylinderGeometry(0.007, 0.007, 0.06, 8);
  noseAxle.rotateZ(Math.PI * 0.5);
  noseAxle.translate(0, -gSpec.noseGear.strutLen, 0);
  const noseBrace = new THREE.BoxGeometry(0.006, gSpec.noseGear.strutLen * 0.72, 0.009);
  noseBrace.rotateX(0.55);
  noseBrace.translate(0, -gSpec.noseGear.strutLen * 0.35, -0.025);
  nosePivot.add(new THREE.Mesh(sanitizeNormals(mergeStaticGeometries([noseStrut, noseAxle, noseBrace])), titaniumMat));
  noseStrut.dispose();
  noseAxle.dispose();
  noseBrace.dispose();
  tierGear.add(nosePivot);
  strutRefs.push({ pivot: nosePivot, retractAxis: 'x', retractSign: 1 });
  for (const wx of gSpec.noseGear.wheelOffsetsX) {
    wheelWorldParents.push({ parent: nosePivot, offset: new THREE.Vector3(wx, -gSpec.noseGear.strutLen, 0) });
  }

  const allBogies = [
    ...gSpec.wingBogies.map((b) => ({ ...b, isWing: true })),
    ...gSpec.bodyBogies.map((b) => ({ ...b, isWing: false })),
  ];
  for (const b of allBogies) {
    const bPivot = new THREE.Group();
    bPivot.position.set(b.x, b.pivotY, b.z);
    const sCyl = new THREE.CylinderGeometry(0.013, 0.011, b.strutLen, 10);
    sCyl.translate(0, -b.strutLen * 0.5, 0);
    const beam = new THREE.BoxGeometry(0.022, 0.018, 0.11);
    beam.translate(0, -b.strutLen, 0);
    const brace = new THREE.BoxGeometry(0.008, b.strutLen * 0.78, 0.012);
    brace.rotateZ(b.x > 0 ? -0.52 : 0.52);
    brace.translate(b.x > 0 ? -0.032 : 0.032, -b.strutLen * 0.35, 0);
    bPivot.add(new THREE.Mesh(sanitizeNormals(mergeStaticGeometries([sCyl, beam, brace])), titaniumMat));
    sCyl.dispose();
    beam.dispose();
    brace.dispose();
    tierGear.add(bPivot);
    strutRefs.push({
      pivot: bPivot,
      retractAxis: b.isWing ? 'z' : 'x',
      retractSign: b.isWing ? (b.x > 0 ? 1 : -1) : -1,
    });
    for (const [wx, wz] of gSpec.bogieWheelOffsets) {
      wheelWorldParents.push({ parent: bPivot, offset: new THREE.Vector3(wx, -b.strutLen, wz) });
    }
  }

  const tireInst = new THREE.InstancedMesh(tireGeo, tireMat, wheelWorldParents.length);
  const hubInst = new THREE.InstancedMesh(hubGeo, titaniumMat, wheelWorldParents.length);
  tireInst.castShadow = true;
  tierGear.add(tireInst, hubInst);

  // =========================================================================
  // 5) FULL MULTI-DECK BOEING 747 INTERIOR (Cockpit, Spiral Stairs, Galleys,
  //    Overhead Bins, Mood-Light Coves, Detailed 3-4-3 & 2-2 Seats, Cargo ULDs)
  // =========================================================================
  const deckParts: THREE.BufferGeometry[] = [];
  const mainFloorY = B747_DIMS.fuselageCenterY - 0.024;
  const upperFloorY = B747_DIMS.fuselageCenterY + 0.125;

  // Main passenger deck carpeted floor slab + nose Door L1 boarding foyer extension
  const mainFloor = new THREE.BoxGeometry(0.32, 0.010, 2.52);
  mainFloor.translate(0, mainFloorY, 0.12);
  deckParts.push(mainFloor);
  const noseFloor = new THREE.BoxGeometry(0.23, 0.010, 0.30);
  noseFloor.translate(0, mainFloorY, 1.49);
  deckParts.push(noseFloor);
  // Upper-deck iconic 747 lounge & flight-deck carpeted floor slab
  const upperFloor = new THREE.BoxGeometry(0.24, 0.010, 1.02);
  upperFloor.translate(0, upperFloorY, 0.94);
  deckParts.push(upperFloor);
  const cabinDecksMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(deckParts)), cabinFloorMat);
  cabinDecksMesh.name = 'b747_cabin_floors';
  tierCabin.add(cabinDecksMesh);
  deckParts.forEach((g) => g.dispose());
  disposables.push(cabinDecksMesh.geometry);

  // Structural ribs, galleys, lavatories, overhead bins, spiral staircase & cockpit monuments
  const archParts: THREE.BufferGeometry[] = [];
  const metalIntParts: THREE.BufferGeometry[] = [];

  // Structural fuselage bulkhead rings along passenger deck (including forward Door L1 foyer arch)
  for (let z = -0.92; z <= 1.46; z += 0.28) {
    const rad = z > 1.25 ? 0.144 : 0.158;
    const rib = new THREE.TorusGeometry(rad, 0.0055, 6, 20, Math.PI * 1.18);
    rib.rotateZ(-Math.PI * 0.09);
    rib.translate(0, B747_DIMS.fuselageCenterY, z);
    metalIntParts.push(rib);
  }
  // Titanium wing carry-through structural spar box beneath main cabin
  const sparBox = new THREE.BoxGeometry(0.34, 0.068, 0.36);
  sparBox.translate(0, B747_DIMS.wingRootY, 0.24);
  metalIntParts.push(sparBox);

  // Iconic Boeing 747 Spiral Staircase connecting Main Deck <-> Upper Deck + balustrade posts!
  const stairX = 0.055;
  const stairZ = 0.62;
  const stairSteps = 12;
  for (let i = 0; i < stairSteps; i++) {
    const frac = i / (stairSteps - 1);
    const angle = frac * Math.PI * 1.65;
    const sx = stairX + Math.sin(angle) * 0.022;
    const sy = mainFloorY + 0.008 + frac * (upperFloorY - mainFloorY);
    const sz = stairZ + Math.cos(angle) * 0.022;
    const step = new THREE.BoxGeometry(0.036, 0.004, 0.016);
    step.rotateY(angle);
    step.translate(sx, sy, sz);
    metalIntParts.push(step);
    if (i % 2 === 0) {
      const post = new THREE.CylinderGeometry(0.0016, 0.0016, 0.038, 6);
      post.translate(stairX + Math.sin(angle) * 0.037, sy + 0.019, stairZ + Math.cos(angle) * 0.037);
      metalIntParts.push(post);
    }
  }
  const stairPole = new THREE.CylinderGeometry(0.005, 0.005, upperFloorY - mainFloorY + 0.04, 8);
  stairPole.translate(stairX, (mainFloorY + upperFloorY) * 0.5, stairZ);
  metalIntParts.push(stairPole);

  // Door L1 Forward Boarding Foyer Waist-High Welcome Bar Counter & Purser Partition (clear sightline into cabin!)
  if (!livery.isCargo) {
    const foyerCredenza = new THREE.BoxGeometry(0.044, 0.046, 0.105);
    foyerCredenza.translate(0.098, mainFloorY + 0.028, apL1.z - 0.01);
    archParts.push(foyerCredenza);
    const foyerCounterTop = new THREE.BoxGeometry(0.050, 0.005, 0.112);
    foyerCounterTop.translate(0.096, mainFloorY + 0.053, apL1.z - 0.01);
    metalIntParts.push(foyerCounterTop);
    const coffeeMaker = new THREE.BoxGeometry(0.020, 0.020, 0.026);
    coffeeMaker.translate(0.102, mainFloorY + 0.065, apL1.z + 0.022);
    metalIntParts.push(coffeeMaker);
    // Low aft purser divider + folded crew jumpseat beside Door L1 aft jamb
    const foyerDivider = new THREE.BoxGeometry(0.058, 0.096, 0.010);
    foyerDivider.translate(-0.098, mainFloorY + 0.052, apL1.z - apL1.w * 0.62);
    archParts.push(foyerDivider);
    const jumpSeatBack = new THREE.BoxGeometry(0.024, 0.042, 0.006);
    jumpSeatBack.translate(-0.094, mainFloorY + 0.042, apL1.z - apL1.w * 0.62 + 0.008);
    metalIntParts.push(jumpSeatBack);

    // Door L2 Mid-Cabin Boarding Welcome Counter opposite Door L2
    const l2Credenza = new THREE.BoxGeometry(0.044, 0.048, 0.092);
    l2Credenza.translate(0.096, mainFloorY + 0.029, apL2.z);
    archParts.push(l2Credenza);
    const l2Top = new THREE.BoxGeometry(0.050, 0.005, 0.098);
    l2Top.translate(0.094, mainFloorY + 0.055, apL2.z);
    metalIntParts.push(l2Top);
  }

  // Interior Cabin Window Bezels along port & starboard Main Deck (including Zone A Nose Suite!) + Upper Deck sidewalls
  if (!livery.isCargo) {
    for (const side of [-1, 1] as const) {
      for (let z = -0.84; z <= 1.56; z += 0.088) {
        if (side === -1 && (Math.abs(z - apL1.z) < 0.095 || Math.abs(z - apL2.z) < 0.095)) continue;
        const st = sampleB747FuselageStation((z + halfLen) / (halfLen * 2), opts.variant);
        const wx = side * Math.max(0.055, st.rx - 0.013);
        const winFrame = new THREE.BoxGeometry(0.005, 0.019, 0.013);
        winFrame.translate(wx, mainFloorY + 0.058, z);
        metalIntParts.push(winFrame);
      }
      for (let z = 0.56; z <= 1.20; z += 0.092) {
        if (side === -1 && Math.abs(z - apUpper.z) < 0.085) continue;
        const winFrameU = new THREE.BoxGeometry(0.005, 0.017, 0.012);
        winFrameU.rotateZ(side * 0.28);
        winFrameU.translate(side * 0.114, upperFloorY + 0.052, z);
        metalIntParts.push(winFrameU);
      }
    }
  }

  // Forward & Mid-Cabin Galleys / Lavatory Bulkhead Monuments + Cockpit Door
  for (const [gx, gz, gw, gd] of [
    [0, 1.48, 0.22, 0.012], // Aft cockpit security bulkhead (upper deck)
    [-0.10, 0.36, 0.09, 0.08], // Mid-cabin port galley
    [0.10, 0.36, 0.09, 0.08], // Mid-cabin stbd lavatory block
    [-0.10, -0.62, 0.09, 0.06], // Aft port galley
    [0.10, -0.62, 0.09, 0.06], // Aft stbd lavatory
  ]) {
    const isUpperWall = gz === 1.48;
    const h = isUpperWall ? 0.095 : 0.112;
    const wall = new THREE.BoxGeometry(gw!, h, gd!);
    wall.translate(gx!, (isUpperWall ? upperFloorY : mainFloorY) + h * 0.5, gz!);
    archParts.push(wall);
  }

  // Curved Overhead Luggage Bins along left & right main deck + upper deck
  for (const side of [-1, 1] as const) {
    const mainBin = new THREE.BoxGeometry(0.056, 0.026, 2.34);
    mainBin.translate(side * 0.120, mainFloorY + 0.098, 0.09);
    archParts.push(mainBin);
    const upperBin = new THREE.BoxGeometry(0.042, 0.022, 0.68);
    upperBin.translate(side * 0.088, upperFloorY + 0.088, 0.86);
    archParts.push(upperBin);
  }

  // Flight Deck Detailed Console: Glare shield, sleek Center Pedestal, 4 compact Throttle Levers, Dual Yokes, Overhead Panel
  const glare = new THREE.BoxGeometry(0.18, 0.012, 0.065);
  glare.translate(0, upperFloorY + 0.056, 1.43);
  metalIntParts.push(glare);
  const pedestal = new THREE.BoxGeometry(0.028, 0.024, 0.09);
  pedestal.translate(0, upperFloorY + 0.016, 1.38);
  metalIntParts.push(pedestal);
  // 4 sleek realistic engine thrust levers on center pedestal
  for (let l = -1.5; l <= 1.5; l += 1) {
    const lever = new THREE.BoxGeometry(0.0028, 0.011, 0.004);
    lever.rotateX(0.28);
    lever.translate(l * 0.0055, upperFloorY + 0.032, 1.375);
    metalIntParts.push(lever);
  }
  // Dual control columns & yokes (Captain L + FO R)
  for (const yx of [-0.048, 0.048]) {
    const col = new THREE.CylinderGeometry(0.0032, 0.0032, 0.038, 8);
    col.translate(yx, upperFloorY + 0.021, 1.385);
    metalIntParts.push(col);
    const yoke = new THREE.BoxGeometry(0.022, 0.012, 0.004);
    yoke.translate(yx, upperFloorY + 0.041, 1.382);
    metalIntParts.push(yoke);
  }
  // Overhead switch breaker panel
  const ohp = new THREE.BoxGeometry(0.12, 0.008, 0.085);
  ohp.rotateX(0.28);
  ohp.translate(0, upperFloorY + 0.092, 1.35);
  metalIntParts.push(ohp);

  const cabinArchMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(archParts)), cabinLinerMat);
  cabinArchMesh.name = 'b747_cabin_monuments';
  tierCabin.add(cabinArchMesh);
  archParts.forEach((g) => g.dispose());
  disposables.push(cabinArchMesh.geometry);

  const cabinMetaMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(metalIntParts)), darkMetalMat);
  cabinMetaMesh.name = 'b747_cabin_structure_cockpit';
  tierCabin.add(cabinMetaMesh);
  metalIntParts.forEach((g) => g.dispose());
  disposables.push(cabinMetaMesh.geometry);

  // Glowing 6-Screen Glass Cockpit Instrument Panel (PFD / ND / EICAS)
  const pfdGeo = new THREE.PlaneGeometry(0.165, 0.036);
  pfdGeo.rotateY(Math.PI);
  pfdGeo.rotateX(-0.18);
  pfdGeo.translate(0, upperFloorY + 0.038, 1.402);
  const cockpitPfdMesh = new THREE.Mesh(pfdGeo, cockpitPfdMat);
  cockpitPfdMesh.name = 'b747_cockpit_displays';
  tierCabin.add(cockpitPfdMesh);
  disposables.push(pfdGeo);

  // Glowing Cabin Ceiling Mood-Light Coves (Main deck + Upper deck + Door L1 & L2 Boarding Welcome Domes)
  const lightStripParts: THREE.BufferGeometry[] = [];
  for (const sx of [-0.048, 0.048]) {
    const ml = new THREE.BoxGeometry(0.012, 0.005, 2.42);
    ml.translate(sx, mainFloorY + 0.112, 0.16);
    lightStripParts.push(ml);
    const ul = new THREE.BoxGeometry(0.010, 0.004, 0.72);
    ul.translate(sx * 0.72, upperFloorY + 0.098, 0.88);
    lightStripParts.push(ul);
  }
  const foyerDomeL1 = new THREE.CylinderGeometry(0.044, 0.052, 0.005, 14);
  foyerDomeL1.translate(0, mainFloorY + 0.108, apL1.z);
  lightStripParts.push(foyerDomeL1);
  const foyerDomeL2 = new THREE.CylinderGeometry(0.042, 0.050, 0.005, 14);
  foyerDomeL2.translate(-0.015, mainFloorY + 0.108, apL2.z);
  lightStripParts.push(foyerDomeL2);
  const cabinLightStripsMesh = new THREE.Mesh(sanitizeNormals(mergeStaticGeometries(lightStripParts)), cabinLightMat);
  cabinLightStripsMesh.name = 'b747_cabin_lighting';
  tierCabin.add(cabinLightStripsMesh);
  lightStripParts.forEach((g) => g.dispose());
  disposables.push(cabinLightStripsMesh.geometry);

  // Detailed multi-part instanced passenger & pilot seats (1 draw call for EVERY seat!)
  const seatGeo = buildDetailedSeatGeo();
  const seatMatrices: THREE.Matrix4[] = [];
  const tmpM = new THREE.Matrix4();
  // Pilot & Copilot seats on Flight Deck!
  for (const sx of [-0.048, 0.048]) {
    tmpM.makeTranslation(sx, upperFloorY + 0.006, 1.325);
    seatMatrices.push(tmpM.clone());
  }
  if (!livery.isCargo) {
    // Upper-deck 2-2 Business Club Lounge
    for (let z = 0.56; z <= 1.20; z += 0.088) {
      for (const sx of [-0.078, -0.044, 0.044, 0.078]) {
        tmpM.makeTranslation(sx, upperFloorY + 0.005, z);
        seatMatrices.push(tmpM.clone());
      }
    }
    // Zone A Iconic 747 Nose First-Class Suites (forward of Door L1, angled slightly toward nose!)
    const rotM = new THREE.Matrix4();
    for (const [sz, spread] of [
      [1.43, 0.074],
      [1.54, 0.056],
    ] as const) {
      for (const side of [-1, 1] as const) {
        tmpM.makeTranslation(side * spread, mainFloorY + 0.005, sz);
        rotM.makeRotationY(side * -0.14);
        tmpM.multiply(rotM);
        seatMatrices.push(tmpM.clone());
      }
    }
    // Main-deck Business Class (2-2 aft of Door L1)
    for (let z = 0.78; z <= 1.26; z += 0.092) {
      for (const sx of [-0.085, -0.046, 0.046, 0.085]) {
        tmpM.makeTranslation(sx, mainFloorY + 0.005, z);
        seatMatrices.push(tmpM.clone());
      }
    }
    // Main-deck 3-4-3 Economy Rows (twin aisles clearly preserved!)
    for (let z = -0.82; z <= 0.62; z += 0.068) {
      if (Math.abs(z - 0.36) < 0.065 || Math.abs(z + 0.62) < 0.055) continue;
      for (const sx of [-0.118, -0.086, -0.018, 0.018, 0.086, 0.118]) {
        tmpM.makeTranslation(sx, mainFloorY + 0.005, z);
        seatMatrices.push(tmpM.clone());
      }
    }
  }
  const seatInst = new THREE.InstancedMesh(seatGeo, seatMat, seatMatrices.length);
  seatInst.name = 'b747_passenger_seats';
  seatMatrices.forEach((m, i) => seatInst.setMatrixAt(i, m));
  seatInst.instanceMatrix.needsUpdate = true;
  tierCabin.add(seatInst);
  disposables.push(seatGeo);

  // Lower-lobe LD3/ULD cargo containers
  const uldGeo = new THREE.BoxGeometry(0.18, 0.066, 0.12);
  const uldZs = [-0.58, -0.42, -0.26, 0.52, 0.68, 0.84, 1.0];
  const uldInst = new THREE.InstancedMesh(uldGeo, cargoUldMat, uldZs.length);
  uldInst.name = 'b747_cargo_ulds';
  uldZs.forEach((uz, i) => {
    tmpM.makeTranslation(0, B747_DIMS.fuselageCenterY - 0.090, uz);
    uldInst.setMatrixAt(i, tmpM);
  });
  uldInst.instanceMatrix.needsUpdate = true;
  tierCabin.add(uldInst);
  disposables.push(uldGeo);

  // =========================================================================
  // 6) NAVIGATION & STROBE ANTI-COLLISION LIGHTS
  // =========================================================================
  const lightGeo = new THREE.SphereGeometry(0.014, 10, 8);
  disposables.push(lightGeo);
  const tipSpan = B747_DIMS.halfSpan * (opts.variant === '747_8' ? 1.06 : 1.0);
  const tipY = B747_DIMS.wingRootY + tipSpan * Math.tan(dihRad);
  const tipZ = B747_DIMS.wingRootLeZ - tipSpan * Math.tan(sweepRad) - 0.06;

  const portNav = new THREE.Mesh(lightGeo, beaconRedMat);
  portNav.position.set(-tipSpan, tipY, tipZ);
  const stbdNav = new THREE.Mesh(lightGeo, navGreenMat);
  stbdNav.position.set(tipSpan, tipY, tipZ);
  const tailStrobe = new THREE.Mesh(lightGeo, navWhiteMat);
  tailStrobe.position.set(0, B747_DIMS.vTailTipY - 0.015, -1.94);
  const dorsalBeacon = new THREE.Mesh(lightGeo, beaconRedMat);
  dorsalBeacon.position.set(0, B747_DIMS.fuselageCenterY + B747_DIMS.fuselageRadiusY + B747_DIMS.humpBoost + 0.012, 0.88);
  tierWings.add(portNav, stbdNav, tailStrobe, dorsalBeacon);

  const syncWheelInstances = () => {
    root.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(tierGear.matrixWorld).invert();
    const localPos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const unitScale = new THREE.Vector3(1, 1, 1);
    const mat = new THREE.Matrix4();
    const gearQ = new THREE.Quaternion();
    for (let i = 0; i < wheelWorldParents.length; i++) {
      const entry = wheelWorldParents[i]!;
      localPos.copy(entry.offset).applyMatrix4(entry.parent.matrixWorld).applyMatrix4(invRoot);
      entry.parent.getWorldQuaternion(gearQ);
      quat.copy(gearQ);
      mat.compose(localPos, quat, unitScale);
      tireInst.setMatrixAt(i, mat);
      hubInst.setMatrixAt(i, mat);
    }
    tireInst.instanceMatrix.needsUpdate = true;
    hubInst.instanceMatrix.needsUpdate = true;
  };

  let curDoorL1 = 0;
  let curDoorL2 = 0;
  let curDoorUpper = 0;
  let curCargo = 0;
  let curSpoiler = 0;
  let curReverser = 0;
  let appliedShellMode: B747ShellMode | '' = '';

  const applyMechanisms = (st: B747MotionState) => {
    const g = THREE.MathUtils.clamp(st.gearDeploy01, 0, 1);
    const retractRad = (1 - g) * (Math.PI * 0.495);
    for (const s of strutRefs) {
      s.pivot.rotation.set(0, 0, 0);
      if (s.retractAxis === 'x') s.pivot.rotation.x = s.retractSign * retractRad;
      else s.pivot.rotation.z = s.retractSign * retractRad;
    }
    const flapRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(st.flapsDeg, 0, 35));
    for (const f of flapPivots) f.group.rotation.x = flapRad;
    for (const sp of spoilerPivots) sp.group.rotation.x = -curSpoiler * 0.85;

    // Swing plug doors OUTWARD & forward (~115° port = +Y, starboard cargo = -Y) so leaves clear doorways!
    doorL1Pivot.rotation.y = curDoorL1 * 2.02;
    doorL2Pivot.rotation.y = curDoorL2 * 2.02;
    doorUpperPivot.rotation.y = curDoorUpper * 1.96;
    doorCargoPivot.rotation.y = -curCargo * 1.96;

    // Translate thrust reverser cowls aft to expose cascade vanes
    reverserMesh.position.z = -curReverser * 0.055;

    // Fuselage shell X-Ray / Cutaway viewing modes so users can inspect the full interior anytime!
    if (st.shellMode !== appliedShellMode) {
      appliedShellMode = st.shellMode;
      if (st.shellMode === 'solid') {
        fuselageMat.transparent = false;
        fuselageMat.opacity = 1.0;
        fuselageMat.depthWrite = true;
        fuseMesh.visible = true;
        linerMesh.visible = true;
      } else if (st.shellMode === 'xray') {
        fuselageMat.transparent = true;
        fuselageMat.opacity = 0.24;
        fuselageMat.depthWrite = false;
        fuseMesh.visible = true;
        linerMesh.visible = false;
      } else {
        fuseMesh.visible = false;
        linerMesh.visible = false;
      }
      fuselageMat.needsUpdate = true;
    }

    // Cabin mood lights & cockpit PFD brightness
    cabinLightMat.emissiveIntensity = st.cabinLightsOn ? 1.55 : 0.04;
    cockpitPfdMat.emissiveIntensity = st.cabinLightsOn ? 1.25 : 0.15;

    syncWheelInstances();
  };

  applyMechanisms({
    throttle01: opts.throttlePct / 100,
    gearDeploy01: opts.gearDeploy,
    flapsDeg: opts.flapsDeg,
    spoilersDeployed: false,
    reversersDeployed: false,
    doorL1Open: false,
    doorL2Open: false,
    doorUpperOpen: false,
    cargoOpen: false,
    cabinLightsOn: true,
    navLightsOn: true,
    shellMode: 'solid',
  });

  return {
    root,
    applyExplode(explodeM: number) {
      const e = Math.max(0, explodeM);
      tierExterior.position.y = e * 0.95;
      tierWings.position.y = -e * 0.15;
      tierEngines.position.y = -e * 0.42;
      tierGear.position.y = -e * 0.72;
      tierCabin.position.y = e * 0.25;
      syncWheelInstances();
    },
    updateMotion(dt: number, elapsed: number, st: B747MotionState) {
      curDoorL1 = THREE.MathUtils.damp(curDoorL1, st.doorL1Open ? 1 : 0, 5.5, dt);
      curDoorL2 = THREE.MathUtils.damp(curDoorL2, st.doorL2Open ? 1 : 0, 5.5, dt);
      curDoorUpper = THREE.MathUtils.damp(curDoorUpper, st.doorUpperOpen ? 1 : 0, 5.5, dt);
      curCargo = THREE.MathUtils.damp(curCargo, st.cargoOpen ? 1 : 0, 5.0, dt);
      curSpoiler = THREE.MathUtils.damp(curSpoiler, st.spoilersDeployed ? 1 : 0, 7.0, dt);
      curReverser = THREE.MathUtils.damp(curReverser, st.reversersDeployed ? 1 : 0, 6.0, dt);

      applyMechanisms(st);

      const omega = 1.6 + THREE.MathUtils.clamp(st.throttle01, 0, 1) * 18.0;
      for (let i = 0; i < fanRotors.length; i++) {
        fanRotors[i]!.rotation.z += dt * omega * (0.94 + i * 0.04);
      }

      if (st.navLightsOn) {
        const beaconPulse = Math.pow(Math.max(0, Math.sin(elapsed * 4.2)), 14);
        dorsalBeacon.scale.setScalar(0.85 + beaconPulse * 0.65);
        const strobePulse = Math.sin(elapsed * 5.8) > 0.92 ? 1.0 : 0.2;
        navWhiteMat.emissiveIntensity = 0.6 + strobePulse * 2.2;
        beaconRedMat.emissiveIntensity = 0.8 + beaconPulse * 2.8;
        navGreenMat.emissiveIntensity = 1.6;
      } else {
        dorsalBeacon.scale.setScalar(0.85);
        navWhiteMat.emissiveIntensity = 0.05;
        beaconRedMat.emissiveIntensity = 0.05;
        navGreenMat.emissiveIntensity = 0.05;
      }
    },
    disposables,
  };
}
