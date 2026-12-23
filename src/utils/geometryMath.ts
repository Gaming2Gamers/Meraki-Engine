import * as THREE from 'three';
import { fbm2D } from './hash';

export interface BishopFrame {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  binormal: THREE.Vector3;
}

/**
 * Parallel-Transport (Bishop) frames along any 3D curve.
 * Eliminates Frenet frame inflection-point twisting and seam popping.
 */
export function computeBishopFrames(curve: THREE.Curve<THREE.Vector3>, segments: number): BishopFrame[] {
  const frames: BishopFrame[] = [];
  const count = Math.max(2, segments);

  const p0 = curve.getPointAt(0);
  const t0 = curve.getTangentAt(0).normalize();

  // Choose an initial reference normal orthogonal to t0
  const ref = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const b0 = new THREE.Vector3().crossVectors(t0, ref).normalize();
  const n0 = new THREE.Vector3().crossVectors(b0, t0).normalize();

  frames.push({
    position: p0,
    tangent: t0,
    normal: n0,
    binormal: b0,
  });

  const axis = new THREE.Vector3();
  const rotQ = new THREE.Quaternion();

  for (let i = 1; i <= count; i++) {
    const u = i / count;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const prev = frames[i - 1];

    const normal = prev.normal.clone();
    axis.crossVectors(prev.tangent, tangent);
    const axisLen = axis.length();

    if (axisLen > 1e-6) {
      axis.divideScalar(axisLen);
      const dot = THREE.MathUtils.clamp(prev.tangent.dot(tangent), -1, 1);
      const angle = Math.acos(dot);
      rotQ.setFromAxisAngle(axis, angle);
      normal.applyQuaternion(rotQ);
    }

    // Re-orthonormalize via Gram-Schmidt to prevent floating-point drift
    normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
    const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();

    frames.push({
      position: pos,
      tangent,
      normal,
      binormal,
    });
  }

  return frames;
}

/**
 * Builds a twist-free organic tapered tube along Bishop frames with closed end caps.
 */
export function buildBishopTubeGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (u: number, theta: number) => number,
): THREE.BufferGeometry {
  const frames = computeBishopFrames(curve, tubularSegments);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringStride = radialSegments + 1;

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    const f = frames[i];
    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const r = Math.max(0.001, radiusFn(u, theta));
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const px = f.position.x + (f.normal.x * cos + f.binormal.x * sin) * r;
      const py = f.position.y + (f.normal.y * cos + f.binormal.y * sin) * r;
      const pz = f.position.z + (f.normal.z * cos + f.binormal.z * sin) * r;

      positions.push(px, py, pz);
      uvs.push(u * 4, v);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      // Verify outward winding: (b-a) x (d-a) points along +radial
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Cap start (outward normal = -tangent) and end (outward normal = +tangent)
  const addCap = (frameIdx: number, outwardSign: 1 | -1) => {
    const f = frames[frameIdx];
    const centerIdx = positions.length / 3;
    positions.push(f.position.x, f.position.y, f.position.z);
    uvs.push(0.5, 0.5);

    const ringBase = positions.length / 3;
    const u = frameIdx / tubularSegments;
    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const r = Math.max(0.001, radiusFn(u, theta));
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      positions.push(
        f.position.x + (f.normal.x * cos + f.binormal.x * sin) * r,
        f.position.y + (f.normal.y * cos + f.binormal.y * sin) * r,
        f.position.z + (f.normal.z * cos + f.binormal.z * sin) * r,
      );
      uvs.push(0.5 + cos * 0.5, 0.5 + sin * 0.5);
    }

    const outN = f.tangent.clone().multiplyScalar(outwardSign);
    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();

    for (let j = 0; j < radialSegments; j++) {
      const i0 = centerIdx;
      let i1 = ringBase + j;
      let i2 = ringBase + j + 1;

      v0.fromArray(positions, i0 * 3);
      v1.fromArray(positions, i1 * 3);
      v2.fromArray(positions, i2 * 3);
      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      if (e1.cross(e2).dot(outN) < 0) {
        const tmp = i1;
        i1 = i2;
        i2 = tmp;
      }
      indices.push(i0, i1, i2);
    }
  };

  addCap(0, -1);
  addCap(tubularSegments, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Hard-crease swept profile along Parallel-Transport Bishop frames.
 * Emits unshared per-facet quad strips to preserve sharp 90° creases,
 * and triangulates arbitrary (including concave) end caps via ShapeUtils.triangulateShape
 * enforcing (v1 - v0).cross(v2 - v0).dot(capOutwardNormal) > 0.
 */
export function buildHardCreaseSweepGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  profile2D: THREE.Vector2[],
  tubularSegments: number,
  scaleFn: (u: number) => number = () => 1,
): THREE.BufferGeometry {
  const frames = computeBishopFrames(curve, tubularSegments);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const nPts = profile2D.length;
  const evalPt = (frame: BishopFrame, p2: THREE.Vector2, s: number): THREE.Vector3 => {
    return new THREE.Vector3()
      .copy(frame.position)
      .addScaledVector(frame.normal, p2.x * s)
      .addScaledVector(frame.binormal, p2.y * s);
  };

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ua: [number, number], ub: [number, number], uc: [number, number], expectedOutward?: THREE.Vector3) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac);
    if (n.lengthSq() < 1e-14) return;
    n.normalize();

    let pB = b;
    let pC = c;
    let uB = ub;
    let uC = uc;
    if (expectedOutward && n.dot(expectedOutward) < 0) {
      pB = c;
      pC = b;
      uB = uc;
      uC = ub;
      n.negate();
    }

    positions.push(a.x, a.y, a.z, pB.x, pB.y, pB.z, pC.x, pC.y, pC.z);
    normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    uvs.push(ua[0], ua[1], uB[0], uB[1], uC[0], uC[1]);
  };

  // Emit unshared per-facet quads for sharp hard-surface creases
  for (let i = 0; i < tubularSegments; i++) {
    const u0 = i / tubularSegments;
    const u1 = (i + 1) / tubularSegments;
    const f0 = frames[i];
    const f1 = frames[i + 1];
    const s0 = scaleFn(u0);
    const s1 = scaleFn(u1);

    for (let j = 0; j < nPts; j++) {
      const jNext = (j + 1) % nPts;
      const p00 = evalPt(f0, profile2D[j], s0);
      const p01 = evalPt(f0, profile2D[jNext], s0);
      const p10 = evalPt(f1, profile2D[j], s1);
      const p11 = evalPt(f1, profile2D[jNext], s1);

      const midCenter = new THREE.Vector3().addVectors(f0.position, f1.position).multiplyScalar(0.5);
      const midFace = new THREE.Vector3().add(p00).add(p01).add(p10).add(p11).multiplyScalar(0.25);
      const expectedOut = midFace.sub(midCenter).normalize();

      const v0 = j / nPts;
      const v1 = (j + 1) / nPts;
      pushTri(p00, p10, p11, [u0 * 3, v0], [u1 * 3, v0], [u1 * 3, v1], expectedOut);
      pushTri(p00, p11, p01, [u0 * 3, v0], [u1 * 3, v1], [u0 * 3, v1], expectedOut);
    }
  }

  // Concave-safe end-cap triangulation with strict outward winding enforcement
  const capTris = THREE.ShapeUtils.triangulateShape(profile2D, []);
  const emitCap = (frameIdx: number, outwardSign: 1 | -1) => {
    const f = frames[frameIdx];
    const s = scaleFn(frameIdx / tubularSegments);
    const outN = f.tangent.clone().multiplyScalar(outwardSign);
    const pts3 = profile2D.map((p) => evalPt(f, p, s));

    for (const [i0, i1, i2] of capTris) {
      const a = pts3[i0];
      const b = pts3[i1];
      const c = pts3[i2];
      pushTri(
        a,
        b,
        c,
        [profile2D[i0].x * 4 + 0.5, profile2D[i0].y * 4 + 0.5],
        [profile2D[i1].x * 4 + 0.5, profile2D[i1].y * 4 + 0.5],
        [profile2D[i2].x * 4 + 0.5, profile2D[i2].y * 4 + 0.5],
        outN,
      );
    }
  };

  emitCap(0, -1);
  emitCap(tubularSegments, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Positive-determinant (det = +1) planar footprint extrusion:
 * Sketch in (x_2d = +X, y_2d = -Z), extrude along +Z, then rotateX(-Math.PI/2) so depth runs along +Y.
 */
export function extrudePlanarFootprint(
  shape: THREE.Shape,
  options: THREE.ExtrudeGeometryOptions,
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, options);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Positive-determinant (det = +1) side profile extrusion:
 * Sketch in (x_2d = +Z, y_2d = +Y), center along Z, then rotateY(-Math.PI/2).
 */
export function extrudeSideProfile(
  shape: THREE.Shape,
  options: THREE.ExtrudeGeometryOptions,
): THREE.ExtrudeGeometry {
  const depth = options.depth ?? 0.1;
  const geo = new THREE.ExtrudeGeometry(shape, options);
  geo.translate(0, 0, -depth * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Safe X-mirrored BufferGeometry for InstancedMesh (det > 0 protection).
 * Negates X vertex coordinates AND swaps triangle winding (i0, i2, i1) so normals remain outward.
 */
export function createMirroredGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = source.clone();
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, -pos.getX(i));
  }
  pos.needsUpdate = true;

  if (geo.index) {
    const arr = geo.index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      (arr as Uint16Array | Uint32Array)[i + 1] = arr[i + 2];
      (arr as Uint16Array | Uint32Array)[i + 2] = tmp;
    }
    geo.index.needsUpdate = true;
  } else {
    // Non-indexed: swap vertices (i+1) and (i+2) across all attributes
    const attrs = Object.values(geo.attributes);
    for (let i = 0; i < pos.count; i += 3) {
      for (const attr of attrs) {
        const size = attr.itemSize;
        for (let k = 0; k < size; k++) {
          const v1 = attr.array[(i + 1) * size + k];
          const v2 = attr.array[(i + 2) * size + k];
          (attr.array as Float32Array)[(i + 1) * size + k] = v2;
          (attr.array as Float32Array)[(i + 2) * size + k] = v1;
        }
        attr.needsUpdate = true;
      }
    }
  }

  const norm = geo.getAttribute('normal');
  if (norm && norm.count === pos.count) {
    for (let i = 0; i < norm.count; i++) {
      const nx = -norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-6) {
        norm.setXYZ(i, nx / len, ny / len, nz / len);
      } else {
        norm.setXYZ(i, 0, 1, 0);
      }
    }
    norm.needsUpdate = true;
  } else {
    geo.computeVertexNormals();
  }
  return geo;
}

/**
 * Exact 2-bone analytical law-of-cosines IK solver in 3D space.
 * Returns the world-space knee joint position and clamped end effector position.
 */
export function solveTwoBoneIK(
  hip: THREE.Vector3,
  target: THREE.Vector3,
  lenUpper: number,
  lenLower: number,
  poleDirection: THREE.Vector3,
): { knee: THREE.Vector3; foot: THREE.Vector3; reachable: boolean } {
  const toTarget = new THREE.Vector3().subVectors(target, hip);
  const rawDist = toTarget.length();
  const minDist = Math.abs(lenUpper - lenLower) + 0.002;
  const maxDist = lenUpper + lenLower - 0.002;
  const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);
  const reachable = rawDist >= minDist && rawDist <= maxDist;

  const dir = rawDist > 1e-6 ? toTarget.clone().divideScalar(rawDist) : new THREE.Vector3(0, -1, 0);
  const foot = hip.clone().addScaledVector(dir, dist);

  // Law of cosines for angle at hip
  const cosAngle = THREE.MathUtils.clamp(
    (lenUpper * lenUpper + dist * dist - lenLower * lenLower) / (2 * lenUpper * dist),
    -1,
    1,
  );
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));

  // Orthonormal bend axis projected from poleDirection perpendicular to dir
  const bendDir = poleDirection.clone().addScaledVector(dir, -poleDirection.dot(dir));
  if (bendDir.lengthSq() < 1e-6) {
    bendDir.set(0, 1, 0).addScaledVector(dir, -dir.y);
  }
  bendDir.normalize();

  const knee = hip
    .clone()
    .addScaledVector(dir, lenUpper * cosAngle)
    .addScaledVector(bendDir, lenUpper * sinAngle);

  return { knee, foot, reachable };
}

/**
 * Exact 3-bone analytical IK solver (coxa -> femur -> tibia -> foot).
 */
export function solveThreeBoneIK(
  root: THREE.Vector3,
  target: THREE.Vector3,
  lenCoxa: number,
  lenFemur: number,
  lenTibia: number,
  poleUp: THREE.Vector3 = new THREE.Vector3(0, 1, 0),
): { hip: THREE.Vector3; knee: THREE.Vector3; foot: THREE.Vector3 } {
  const flatDir = new THREE.Vector3(target.x - root.x, 0, target.z - root.z);
  if (flatDir.lengthSq() < 1e-6) {
    flatDir.set(1, 0, 0);
  } else {
    flatDir.normalize();
  }
  const hip = root.clone().addScaledVector(flatDir, lenCoxa);
  const { knee, foot } = solveTwoBoneIK(hip, target, lenFemur, lenTibia, poleUp);
  return { hip, knee, foot };
}

/**
 * Aligns a Y-up cylinder or limb segment between point A and point B using unit-vector quaternions.
 */
export function alignObjectBetweenPoints(
  obj: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  upAxis: THREE.Vector3 = new THREE.Vector3(0, 1, 0),
): number {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  obj.position.addVectors(a, b).multiplyScalar(0.5);
  if (len > 1e-6) {
    dir.divideScalar(len);
    obj.quaternion.setFromUnitVectors(upAxis, dir);
  }
  return len;
}

export interface TerrainHeightConfig {
  seed: number;
  radius: number;
  elevation: number;
  ruggedness: number;
}

/**
 * Deterministic terrain height query shared by Biome Terrain, IK foot-stepping, and Heightfield colliders.
 * Outside the terrain radius it returns 0 (studio cyclorama floor).
 */
export function groundHeightAt(x: number, z: number, config?: TerrainHeightConfig | null): number {
  if (!config) return 0;
  const r = Math.hypot(x, z);
  const normR = r / Math.max(0.1, config.radius);
  if (normR >= 1.0) return 0;

  // Smooth radial falloff to 0 at perimeter so terrain blends cleanly to y=0
  const edgeFalloff = Math.pow(Math.max(0, 1 - normR * normR), 1.45);
  const n1 = fbm2D(x * 1.4 + 13.7, z * 1.4 - 7.3, config.seed, 4);
  const n2 = fbm2D(x * 3.1 - 4.1, z * 3.1 + 9.2, config.seed + 313, 3);
  const ridge = 1 - Math.abs(n2 * 2 - 1);

  // Crater / caldera depression near center + rocky rim around normR ~ 0.52
  const rimProfile = Math.exp(-Math.pow((normR - 0.54) / 0.28, 2));
  const basinCut = Math.exp(-Math.pow(normR / 0.34, 2)) * 0.45;

  const h =
    edgeFalloff *
    config.elevation *
    Math.max(0.02, 0.28 + rimProfile * 0.85 - basinCut + (n1 - 0.45) * 0.55 + ridge * config.ruggedness * 0.42);

  return Math.max(0, h);
}

/**
 * Computes deterministic test-bump height for IK creature stepping demonstration.
 */
export function creatureTestFloorHeightAt(x: number, z: number): number {
  const b1 = Math.exp(-((x - 0.34) ** 2 + (z - 0.22) ** 2) / 0.055) * 0.085;
  const b2 = Math.exp(-((x + 0.36) ** 2 + (z + 0.25) ** 2) / 0.065) * 0.075;
  return b1 + b2;
}
