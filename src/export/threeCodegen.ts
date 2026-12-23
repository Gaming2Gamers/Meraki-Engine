import { getCustomParametricAsset, getDefaultCustomAssetRecipe } from '../customAssets';
import {
  AssetFamilyId,
  cloneRecipe,
  FAMILY_DEFINITIONS,
  getDefaultRecipe,
  ProceduralRecipe,
  SanityGateReport,
  SynthesizedColliderSet,
} from '../types/recipe';
import { convertCollidersToElysiumRapier } from './elysiumSchema';

export interface SavedKitBlueprint {
  id: string;
  savedAtIso: string;
  recipe: ProceduralRecipe;
  colliders: SynthesizedColliderSet | null;
  boundsLabel: string;
  triangles: number;
  sanityOverall: SanityGateReport['overall'];
}

export function slugifyFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'meraki_asset'
  );
}

export function toPascalIdentifier(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');
  if (!cleaned) return 'MerakiAsset';
  return /^[0-9]/.test(cleaned) ? `Asset${cleaned}` : cleaned;
}

export function triggerTextDownload(content: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const SHARED_HASH_BLOCK = `function hash32(id: string, seed: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

function hash01(id: string, seed: number): number {
  return hash32(id, seed) / 4294967296;
}

function hashRange(id: string, seed: number, min: number, max: number): number {
  return min + hash01(id, seed) * (max - min);
}

function groundGroupAtZero(group: THREE.Group): void {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return;
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  const dy = -box.min.y;
  for (const child of group.children) {
    child.position.x -= cx;
    child.position.y += dy;
    child.position.z -= cz;
  }
  group.updateMatrixWorld(true);
}`;

function buildFamilyGeneratorSnippet(family: AssetFamilyId): string {
  switch (family) {
    case 'cad_hard_surface':
      return `  // Family: Hard-Surface & Multi-Tier Construction CAD (det = +1 extrusions + true CW shape.holes)
  const w = params.width ?? 0.74;
  const h = params.height ?? 0.56;
  const d = params.depth ?? 0.44;
  const bevel = Math.min(params.bevel ?? 0.022, Math.min(w, h, d) * 0.14);
  const gearTeeth = Math.max(8, Math.round(params.gearTeeth ?? 16));
  const dialAngleRad = THREE.MathUtils.degToRad(params.dialAngle ?? -28);

  const shellShape = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(0.06, Math.min(w, h) * 0.16);
  shellShape.moveTo(-hw + cr, -hh);
  shellShape.lineTo(hw - cr, -hh);
  shellShape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shellShape.lineTo(hw, hh - cr);
  shellShape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shellShape.lineTo(-hw + cr, hh);
  shellShape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shellShape.lineTo(-hw, -hh + cr);
  shellShape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);

  // True CW recessed aperture well
  const wellW = w * 0.48;
  const wellH = h * 0.34;
  const wellPath = new THREE.Path();
  wellPath.moveTo(-wellW * 0.5, wellH * 0.5 + hh * 0.14);
  wellPath.lineTo(wellW * 0.5, wellH * 0.5 + hh * 0.14);
  wellPath.lineTo(wellW * 0.5, -wellH * 0.5 + hh * 0.14);
  wellPath.lineTo(-wellW * 0.5, -wellH * 0.5 + hh * 0.14);
  wellPath.closePath();
  shellShape.holes.push(wellPath);

  const outerGeo = new THREE.ExtrudeGeometry(shellShape, {
    depth: d,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  outerGeo.translate(0, 0, -d * 0.5);
  outerGeo.computeVertexNormals();
  disposables.push(outerGeo);

  const chassisTier = new THREE.Group();
  chassisTier.name = 'Tier0_OuterChassis';
  const chassisMesh = new THREE.Mesh(outerGeo, primaryMat);
  chassisMesh.position.y = hh + bevel;
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  chassisTier.add(chassisMesh);
  root.add(chassisTier);

  // Internal sub-frame & PCB ribs (revealed by explodeM)
  const coreTier = new THREE.Group();
  coreTier.name = 'Tier1_InternalSubFrame';
  const backGeo = new THREE.BoxGeometry(w * 0.86, h * 0.84, Math.max(0.02, d * 0.2));
  disposables.push(backGeo);
  const backPlate = new THREE.Mesh(backGeo, secondaryMat);
  backPlate.position.set(0, hh + bevel, -d * 0.25);
  coreTier.add(backPlate);

  const pcbGeo = new THREE.BoxGeometry(wellW * 0.9, wellH * 0.86, 0.018);
  disposables.push(pcbGeo);
  const pcbMesh = new THREE.Mesh(pcbGeo, accentMat);
  pcbMesh.position.set(0, hh + bevel + hh * 0.14, 0.04);
  coreTier.add(pcbMesh);
  root.add(coreTier);

  // Front valve gear & Lathe collar mounted cleanly at z = d * 0.5 + bevel
  const hardwareTier = new THREE.Group();
  hardwareTier.name = 'Tier2_FrontValveHardware';
  const faceZ = d * 0.5 + bevel;

  const gearShape = new THREE.Shape();
  const rOut = Math.min(w, h) * 0.17;
  const rIn = rOut * 0.78;
  for (let i = 0; i < gearTeeth * 2; i++) {
    const ang = (i / (gearTeeth * 2)) * Math.PI * 2;
    const rad = i % 2 === 0 ? rOut : rIn;
    const gx = Math.cos(ang) * rad;
    const gy = Math.sin(ang) * rad;
    if (i === 0) gearShape.moveTo(gx, gy);
    else gearShape.lineTo(gx, gy);
  }
  gearShape.closePath();
  const gearGeo = new THREE.ExtrudeGeometry(gearShape, { depth: 0.026, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 });
  gearGeo.computeVertexNormals();
  disposables.push(gearGeo);

  const gearMesh = new THREE.Mesh(gearGeo, accentMat);
  gearMesh.position.set(0, hh + bevel - h * 0.22, faceZ + 0.004);
  gearMesh.rotation.z = dialAngleRad;
  gearMesh.castShadow = true;
  hardwareTier.add(gearMesh);

  const collarPts = [
    new THREE.Vector2(0.014, 0),
    new THREE.Vector2(rIn * 0.72, 0),
    new THREE.Vector2(rIn * 0.62, 0.026),
    new THREE.Vector2(rIn * 0.44, 0.046),
    new THREE.Vector2(0.014, 0.046),
  ];
  const collarGeo = new THREE.LatheGeometry(collarPts, 28);
  collarGeo.rotateX(Math.PI / 2);
  collarGeo.computeVertexNormals();
  disposables.push(collarGeo);

  const collarMesh = new THREE.Mesh(collarGeo, secondaryMat);
  collarMesh.position.set(0, hh + bevel - h * 0.22, faceZ + 0.022);
  hardwareTier.add(collarMesh);

  // Corner bolts (deterministic positions)
  const boltGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.014, 6);
  boltGeo.rotateX(Math.PI / 2);
  disposables.push(boltGeo);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const bolt = new THREE.Mesh(boltGeo, accentMat);
      bolt.position.set(sx * (hw - 0.055), hh + bevel + sy * (hh - 0.055), faceZ + 0.004);
      hardwareTier.add(bolt);
    }
  }
  root.add(hardwareTier);

  const applyExplode = (explodeM: number) => {
    coreTier.position.z = -explodeM * 0.75;
    hardwareTier.position.z = explodeM;
  };
  applyExplode(recipe.constructionTiers.explodeM);

  const update = (_dt: number, _elapsed: number) => {
    // Drive explodeM or dial rotation from your game state as needed
  };`;

    case 'curves_strands':
      return `  // Family: Material-Locked Curves & Organic Strands (Parallel-Transport Bishop frames)
  const coreRadius = params.radius ?? 0.048;
  const turns = params.turns ?? 3.5;
  const span = params.height ?? 1.05;
  const strandCount = Math.max(2, Math.round(params.strands ?? 4));
  const taper = params.taper ?? 0.85;

  const buildBishopTube = (pts: THREE.Vector3[], radStart: number, radEnd: number, radialSegs = 12): THREE.BufferGeometry => {
    const n = pts.length;
    const tangents: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(n - 1, i + 1)];
      tangents.push(new THREE.Vector3().subVectors(next, prev).normalize());
    }
    const ref = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const normals: THREE.Vector3[] = [new THREE.Vector3().crossVectors(tangents[0], ref).normalize()];
    const binormals: THREE.Vector3[] = [new THREE.Vector3().crossVectors(tangents[0], normals[0]).normalize()];
    const q = new THREE.Quaternion();
    for (let i = 1; i < n; i++) {
      q.setFromUnitVectors(tangents[i - 1], tangents[i]);
      const nVec = normals[i - 1].clone().applyQuaternion(q).normalize();
      nVec.addScaledVector(tangents[i], -nVec.dot(tangents[i])).normalize();
      normals.push(nVec);
      binormals.push(new THREE.Vector3().crossVectors(tangents[i], nVec).normalize());
    }

    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const v = i / (n - 1);
      const r = THREE.MathUtils.lerp(radStart, radEnd, v);
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const th = u * Math.PI * 2;
        const c = Math.cos(th);
        const s = Math.sin(th);
        const px = pts[i].x + (normals[i].x * c + binormals[i].x * s) * r;
        const py = pts[i].y + (normals[i].y * c + binormals[i].y * s) * r;
        const pz = pts[i].z + (normals[i].z * c + binormals[i].z * s) * r;
        pos.push(px, py, pz);
        uv.push(u, v * 4);
      }
    }
    const stride = radialSegs + 1;
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const dIdx = c + 1;
        idx.push(a, c, b, b, c, dIdx);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  for (let s = 0; s < strandCount; s++) {
    const phase = (s / strandCount) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    const samples = 56;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const arch = Math.sin(t * Math.PI) * span * 0.45;
      const cx = (t - 0.5) * span;
      const cy = 0.08 + arch;
      const cz = Math.sin(t * Math.PI * 2) * 0.08;
      const ang = phase + t * turns * Math.PI * 2;
      const orbit = coreRadius * 0.72 * (1 - (1 - taper) * t * 0.35);
      pts.push(new THREE.Vector3(cx, cy + Math.cos(ang) * orbit, cz + Math.sin(ang) * orbit));
    }
    const tubeGeo = buildBishopTube(pts, coreRadius * 0.48, coreRadius * 0.48 * taper, 12);
    disposables.push(tubeGeo);
    const mesh = new THREE.Mesh(tubeGeo, s % 2 === 0 ? primaryMat : accentMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  const update = (_dt: number, _elapsed: number) => {};`;

    case 'soft_body_xpbd':
      return `  // Family: Soft-Body, Cloth & Buoyancy (XPBD Distance-Constraint Cloth Banner)
  const w = params.width ?? 0.92;
  const h = params.height ?? 1.24;
  const stiffness = params.stiffness ?? 0.78;
  const cols = 14;
  const rows = 18;
  const standH = h + 0.24;

  const poleGeo = new THREE.CylinderGeometry(0.022, 0.026, standH, 16);
  const barGeo = new THREE.CylinderGeometry(0.016, 0.016, w + 0.16, 14);
  barGeo.rotateZ(Math.PI / 2);
  disposables.push(poleGeo, barGeo);

  const pole = new THREE.Mesh(poleGeo, secondaryMat);
  pole.position.set(-w * 0.5 - 0.08, standH * 0.5, 0);
  const bar = new THREE.Mesh(barGeo, accentMat);
  bar.position.set(0, standH - 0.05, 0);
  root.add(pole, bar);

  const clothGeo = new THREE.PlaneGeometry(w, h, cols, rows);
  clothGeo.translate(0, standH - 0.08 - h * 0.5, 0);
  disposables.push(clothGeo);

  const clothMat = primaryMat.clone();
  clothMat.side = THREE.DoubleSide;
  disposables.push(clothMat);
  const clothMesh = new THREE.Mesh(clothGeo, clothMat);
  clothMesh.castShadow = true;
  clothMesh.receiveShadow = true;
  root.add(clothMesh);

  const posAttr = clothGeo.getAttribute('position') as THREE.BufferAttribute;
  const count = posAttr.count;
  const basePos = new Float32Array(posAttr.array);
  const prevPos = new Float32Array(posAttr.array);
  const currPos = new Float32Array(posAttr.array);
  const invMass = new Float32Array(count).fill(1);
  for (let c = 0; c <= cols; c++) invMass[c] = 0; // Pin top edge

  const constraints: Array<[number, number, number]> = [];
  const stride = cols + 1;
  const addEdge = (a: number, b: number) => {
    const dx = basePos[b * 3] - basePos[a * 3];
    const dy = basePos[b * 3 + 1] - basePos[a * 3 + 1];
    const dz = basePos[b * 3 + 2] - basePos[a * 3 + 2];
    constraints.push([a, b, Math.hypot(dx, dy, dz)]);
  };
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const i = r * stride + c;
      if (c < cols) addEdge(i, i + 1);
      if (r < rows) addEdge(i, i + stride);
    }
  }

  const update = (dt: number, elapsed: number) => {
    const stepDt = Math.min(dt, 0.025);
    const windZ = Math.sin(elapsed * 2.1) * 1.8 + 1.4;
    for (let i = 0; i < count; i++) {
      if (invMass[i] === 0) continue;
      const ix = i * 3;
      const vx = (currPos[ix] - prevPos[ix]) * 0.985;
      const vy = (currPos[ix + 1] - prevPos[ix + 1]) * 0.985;
      const vz = (currPos[ix + 2] - prevPos[ix + 2]) * 0.985;
      prevPos[ix] = currPos[ix];
      prevPos[ix + 1] = currPos[ix + 1];
      prevPos[ix + 2] = currPos[ix + 2];
      currPos[ix] += vx;
      currPos[ix + 1] += vy - 9.81 * stepDt * stepDt;
      currPos[ix + 2] += vz + (windZ + Math.sin(elapsed * 4 + basePos[ix] * 5) * 0.7) * stepDt * stepDt;
    }
    for (let iter = 0; iter < 4; iter++) {
      for (const [a, b, rest] of constraints) {
        const wa = invMass[a];
        const wb = invMass[b];
        const wSum = wa + wb;
        if (wSum === 0) continue;
        const ax = currPos[a * 3], ay = currPos[a * 3 + 1], az = currPos[a * 3 + 2];
        const bx = currPos[b * 3], by = currPos[b * 3 + 1], bz = currPos[b * 3 + 2];
        const dx = bx - ax, dy = by - ay, dz = bz - az;
        const dist = Math.hypot(dx, dy, dz) || 1e-6;
        const corr = ((dist - rest) / dist) * stiffness / wSum;
        currPos[a * 3] += dx * corr * wa;
        currPos[a * 3 + 1] += dy * corr * wa;
        currPos[a * 3 + 2] += dz * corr * wa;
        currPos[b * 3] -= dx * corr * wb;
        currPos[b * 3 + 1] -= dy * corr * wb;
        currPos[b * 3 + 2] -= dz * corr * wb;
      }
    }
    posAttr.array.set(currPos);
    posAttr.needsUpdate = true;
    clothGeo.computeVertexNormals();
  };`;

    case 'creature_ik':
      return `  // Family: Procedural Creatures & Analytical 3-Bone IK Walker
  const legPairs = Math.max(2, Math.min(4, Math.round(params.legPairs ?? 3)));
  const bodyLen = params.bodyLength ?? 0.56;
  const bodyHeight = params.bodyHeight ?? 0.36;
  const legReach = params.legReach ?? 0.48;
  const gaitSpeed = params.gaitSpeed ?? 2.4;
  const stepHeight = params.stepHeight ?? 0.095;

  const bodyGeo = new THREE.CapsuleGeometry(0.13, bodyLen * 0.65, 10, 18);
  bodyGeo.rotateX(Math.PI / 2);
  const eyeGeo = new THREE.CylinderGeometry(0.068, 0.075, 0.055, 20);
  eyeGeo.rotateX(Math.PI / 2);
  disposables.push(bodyGeo, eyeGeo);

  const chassis = new THREE.Group();
  chassis.position.y = bodyHeight;
  const bodyMesh = new THREE.Mesh(bodyGeo, primaryMat);
  bodyMesh.castShadow = true;
  chassis.add(bodyMesh);
  const eye = new THREE.Mesh(eyeGeo, accentMat);
  eye.position.set(0, 0.01, bodyLen * 0.48);
  chassis.add(eye);
  root.add(chassis);

  const segGeo = new THREE.CylinderGeometry(0.018, 0.022, 1, 10);
  const jointGeo = new THREE.SphereGeometry(0.026, 12, 10);
  disposables.push(segGeo, jointGeo);

  const alignLimb = (mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = Math.max(0.001, dir.length());
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  };

  interface LegRig {
    side: number;
    hipLocal: THREE.Vector3;
    restFoot: THREE.Vector3;
    phase: number;
    upper: THREE.Mesh;
    lower: THREE.Mesh;
    kneeJoint: THREE.Mesh;
    footJoint: THREE.Mesh;
  }
  const legs: LegRig[] = [];
  const l1 = legReach * 0.56;
  const l2 = legReach * 0.64;

  for (let p = 0; p < legPairs; p++) {
    const zFrac = legPairs === 1 ? 0 : (p / (legPairs - 1) - 0.5) * 2;
    const zOff = zFrac * bodyLen * 0.36;
    for (const side of [-1, 1]) {
      const upper = new THREE.Mesh(segGeo, secondaryMat);
      const lower = new THREE.Mesh(segGeo, primaryMat);
      const kneeJoint = new THREE.Mesh(jointGeo, accentMat);
      const footJoint = new THREE.Mesh(jointGeo, accentMat);
      upper.castShadow = lower.castShadow = true;
      root.add(upper, lower, kneeJoint, footJoint);
      legs.push({
        side,
        hipLocal: new THREE.Vector3(side * 0.14, 0, zOff),
        restFoot: new THREE.Vector3(side * (0.14 + legReach * 0.78), 0.02, zOff * 1.15),
        phase: ((p + (side > 0 ? 1 : 0)) % 2) * Math.PI,
        upper,
        lower,
        kneeJoint,
        footJoint,
      });
    }
  }

  const solveTwoBone = (hip: THREE.Vector3, target: THREE.Vector3, pole: THREE.Vector3): THREE.Vector3 => {
    const toTarget = new THREE.Vector3().subVectors(target, hip);
    const dist = THREE.MathUtils.clamp(toTarget.length(), Math.abs(l1 - l2) + 0.005, l1 + l2 - 0.005);
    const dir = toTarget.clone().normalize();
    const cosA = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
    const bendDir = new THREE.Vector3().subVectors(pole, hip);
    bendDir.addScaledVector(dir, -bendDir.dot(dir)).normalize();
    return hip
      .clone()
      .addScaledVector(dir, l1 * cosA)
      .addScaledVector(bendDir, l1 * Math.sqrt(Math.max(0, 1 - cosA * cosA)));
  };

  const update = (_dt: number, elapsed: number) => {
    chassis.position.y = bodyHeight + Math.sin(elapsed * gaitSpeed * 2) * 0.012;
    for (const leg of legs) {
      const cycle = elapsed * gaitSpeed + leg.phase;
      const swing = Math.max(0, Math.sin(cycle));
      const stride = Math.cos(cycle) * 0.085;
      const hip = leg.hipLocal.clone().add(chassis.position);
      const foot = leg.restFoot.clone();
      foot.z += stride;
      foot.y = 0.02 + swing * stepHeight;
      const pole = hip.clone().add(new THREE.Vector3(leg.side * 0.25, 0.32, 0));
      const knee = solveTwoBone(hip, foot, pole);
      alignLimb(leg.upper, hip, knee);
      alignLimb(leg.lower, knee, foot);
      leg.kneeJoint.position.copy(knee);
      leg.footJoint.position.copy(foot);
    }
  };
  update(0, 0);`;

    case 'biome_terrain':
      return `  // Family: Biomes, Terrain & Stylized Fluids (Circular Heightfield + det > 0 Mirrored InstancedMesh)
  const radius = params.radius ?? 1.25;
  const elevation = params.elevation ?? 0.58;
  const ruggedness = params.ruggedness ?? 0.68;
  const waterLevel = params.waterLevel ?? 0.19;
  const rockCount = Math.max(4, Math.round(params.rockCount ?? 11));

  const heightAt = (x: number, z: number): number => {
    const r = Math.hypot(x, z) / Math.max(0.1, radius);
    if (r >= 1) return 0;
    const falloff = Math.pow(1 - r * r, 1.5);
    const rim = Math.exp(-Math.pow((r - 0.52) / 0.24, 2));
    const crater = Math.exp(-Math.pow(r / 0.34, 2)) * 0.45;
    const n = (Math.sin(x * 4.2 + seed) * Math.cos(z * 4.6 - seed * 0.5) * 0.5 + 0.5) * ruggedness * 0.28;
    return Math.max(0, (rim * elevation + n * falloff - crater * elevation * 0.55) * falloff);
  };

  const rings = 26;
  const sectors = 42;
  const positions: number[] = [];
  const indices: number[] = [];
  positions.push(0, heightAt(0, 0), 0);
  for (let r = 1; r <= rings; r++) {
    const rad = (r / rings) * radius;
    for (let s = 0; s < sectors; s++) {
      const ang = (s / sectors) * Math.PI * 2;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      positions.push(x, heightAt(x, z), z);
    }
  }
  for (let s = 0; s < sectors; s++) {
    indices.push(0, 1 + ((s + 1) % sectors), 1 + s);
  }
  for (let r = 1; r < rings; r++) {
    const iB = 1 + (r - 1) * sectors;
    const oB = 1 + r * sectors;
    for (let s = 0; s < sectors; s++) {
      const nS = (s + 1) % sectors;
      indices.push(iB + s, iB + nS, oB + nS, iB + s, oB + nS, oB + s);
    }
  }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  terrainGeo.setIndex(indices);
  terrainGeo.computeVertexNormals();
  disposables.push(terrainGeo);
  const terrainMesh = new THREE.Mesh(terrainGeo, primaryMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  root.add(terrainMesh);

  const waterGeo = new THREE.CircleGeometry(radius * 0.68, 36);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(recipe.materialParams.accentColor),
    roughness: 0.08,
    metalness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.8,
  });
  disposables.push(waterGeo, waterMat);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = Math.max(0.03, waterLevel);
  root.add(waterMesh);

  const rockGeo = new THREE.DodecahedronGeometry(0.11, 1);
  disposables.push(rockGeo);
  const rockInst = new THREE.InstancedMesh(rockGeo, secondaryMat, rockCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockCount; i++) {
    const ang = (i / rockCount) * Math.PI * 2 + hashRange(\`ra_\${i}\`, seed, -0.25, 0.25);
    const dist = radius * hashRange(\`rd_\${i}\`, seed, 0.36, 0.74);
    const rx = Math.cos(ang) * dist;
    const rz = Math.sin(ang) * dist;
    const sc = hashRange(\`rs_\${i}\`, seed, 0.7, 1.35);
    dummy.position.set(rx, heightAt(rx, rz) + 0.02 * sc, rz);
    dummy.rotation.set(0, hashRange(\`rry_\${i}\`, seed, 0, Math.PI * 2), 0);
    dummy.scale.set(sc * 1.1, sc * 0.8, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  root.add(rockInst);

  const update = (_dt: number, elapsed: number) => {
    waterMesh.position.y = Math.max(0.03, waterLevel + Math.sin(elapsed * 1.8) * 0.004);
  };`;

    case 'material_forge':
    default:
      return `  // Family: Procedural Material Calibration Shader Orb & Lathe Plinth
  const orbRadius = params.orbRadius ?? 0.28;
  const ringCount = Math.max(0, Math.min(3, Math.round(params.ringCount ?? 2)));
  const plinthHeight = params.plinthHeight ?? 0.14;

  const plinthPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(orbRadius * 1.15, 0),
    new THREE.Vector2(orbRadius * 1.05, plinthHeight * 0.45),
    new THREE.Vector2(orbRadius * 0.78, plinthHeight),
    new THREE.Vector2(0.01, plinthHeight),
  ];
  const plinthGeo = new THREE.LatheGeometry(plinthPts, 36);
  plinthGeo.computeVertexNormals();
  const orbGeo = new THREE.SphereGeometry(orbRadius, 48, 36);
  disposables.push(plinthGeo, orbGeo);

  const plinthMesh = new THREE.Mesh(plinthGeo, secondaryMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  root.add(plinthMesh);

  const orbMesh = new THREE.Mesh(orbGeo, primaryMat);
  orbMesh.position.y = plinthHeight + orbRadius + 0.06;
  orbMesh.castShadow = true;
  root.add(orbMesh);

  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < ringCount; i++) {
    const rGeo = new THREE.TorusGeometry(orbRadius + 0.055 + i * 0.036, 0.011, 16, 48);
    disposables.push(rGeo);
    const ring = new THREE.Mesh(rGeo, i % 2 === 0 ? accentMat : secondaryMat);
    ring.position.copy(orbMesh.position);
    ring.rotation.set(0.45 + i * 0.6, i * 0.9, 0.3);
    root.add(ring);
    rings.push(ring);
  }

  const update = (dt: number, _elapsed: number) => {
    orbMesh.rotation.y += dt * 0.35;
    rings.forEach((r, idx) => {
      r.rotation.y += dt * (idx % 2 === 0 ? 0.5 : -0.38);
      r.rotation.x += dt * 0.22;
    });
  };`;
  }
}

/**
 * Generates a self-contained, pure-Three.js TypeScript module for the current parametric asset
 * that drops straight into any Three.js game engine (zero Meraki runtime dependency).
 */
export function generateStandaloneThreeModule(
  recipe: ProceduralRecipe,
  colliders: SynthesizedColliderSet | null,
): string {
  const fnName = `create${toPascalIdentifier(recipe.name)}`;
  const assetSlug = `${slugifyFilename(recipe.name)}_seed${recipe.seed}`;
  const serializedRecipe = JSON.stringify(recipe, null, 2);
  const serializedColliders = JSON.stringify(colliders?.primitives ?? [], null, 2);
  const rapierColliders = colliders ? convertCollidersToElysiumRapier(colliders, recipe) : [];
  const serializedRapier = JSON.stringify(rapierColliders, null, 2);
  const sceneTemplate = {
    instanceId: `${assetSlug}_01`,
    assetSlug,
    glbUri: `./assets/${assetSlug}_elysium_lods.glb`,
    recipeName: recipe.name,
    seed: recipe.seed,
    positionM: [0, 0, 0],
    rotationEulerRad: [0, 0, 0],
    scale: [1, 1, 1],
    vrmSocketIds: recipe.vrmAnchors.map((a) => `VRM_ANCHOR_${a.id}`),
  };
  const serializedSceneTemplate = JSON.stringify(sceneTemplate, null, 2);
  const familyBody =
    recipe.family === 'custom_asset'
      ? getCustomParametricAsset(recipe.customAssetId).generateThreeModuleBody(recipe)
      : buildFamilyGeneratorSnippet(recipe.family);

  return `/**
 * Meraki Genesis Forge ∞ — ELYSIUM-Ready Standalone Three.js Parametric Asset Module
 * Asset: ${recipe.name}
 * Family: ${recipe.family} | Seed: ${recipe.seed} | Units: 1.0 = 1.0 meter (Y-up, grounded at y = 0)
 * Target Runtime: Three.js + WebGPU + @dimforge/rapier3d + VRM 1.0
 *
 * Drop straight into ELYSIUM or any Three.js game engine:
 *   import { ${fnName}, EXPORTED_RAPIER_COLLIDERS } from './${slugifyFilename(recipe.name)}';
 *   const asset = ${fnName}({ seed: ${recipe.seed} });
 *   scene.add(asset.root);
 *   // VRM sit/grip Object3D sockets live under asset.vrmSocketsGroup ('VRM_ANCHOR_<id>')
 *   //Kinematic joints discovered automatically in asset.kinematicJoints
 *   // In your game loop: asset.update(dt, elapsed);
 *   // On cleanup: asset.dispose();
 */
import * as THREE from 'three';

export interface ParametricOverrides {
  seed?: number;
  geometryParams?: Record<string, number>;
  materialParams?: Partial<typeof DEFAULT_RECIPE.materialParams>;
  explodeM?: number;
}

export interface KinematicJointNode {
  jointId: string;
  kind: string;
  node: THREE.Object3D;
  axis: [number, number, number];
  minLimit: number;
  maxLimit: number;
}

export interface ParametricAssetInstance {
  root: THREE.Group;
  vrmSocketsGroup: THREE.Group;
  kinematicJoints: KinematicJointNode[];
  recipe: typeof DEFAULT_RECIPE;
  colliders: typeof EXPORTED_COLLIDERS;
  rapierColliders: typeof EXPORTED_RAPIER_COLLIDERS;
  vrmAnchors: typeof DEFAULT_RECIPE.vrmAnchors;
  sceneItemTemplate: typeof ELYSIUM_SCENE_ITEM_TEMPLATE;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export const DEFAULT_RECIPE = ${serializedRecipe} as const;

export const EXPORTED_COLLIDERS = ${serializedColliders} as const;

export const EXPORTED_RAPIER_COLLIDERS = ${serializedRapier} as const;

export const EXPORTED_VRM_SOCKETS = DEFAULT_RECIPE.vrmAnchors;

export const ELYSIUM_SCENE_ITEM_TEMPLATE = ${serializedSceneTemplate} as const;

${SHARED_HASH_BLOCK}

export function ${fnName}(overrides: ParametricOverrides = {}): ParametricAssetInstance {
  const seed = overrides.seed ?? DEFAULT_RECIPE.seed;
  const params: Record<string, number> = {
    ...DEFAULT_RECIPE.geometryParams,
    ...(overrides.geometryParams ?? {}),
  };
  const matCfg = {
    ...DEFAULT_RECIPE.materialParams,
    ...(overrides.materialParams ?? {}),
  };
  const recipe = {
    ...DEFAULT_RECIPE,
    seed,
    geometryParams: params,
    materialParams: matCfg,
    constructionTiers: {
      ...DEFAULT_RECIPE.constructionTiers,
      explodeM: overrides.explodeM ?? DEFAULT_RECIPE.constructionTiers.explodeM,
    },
  };

  const root = new THREE.Group();
  root.name = '${toPascalIdentifier(recipe.name)}_AssetRoot';

  const disposables: Array<{ dispose: () => void }> = [];

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(matCfg.baseColor),
    roughness: matCfg.roughness,
    metalness: matCfg.metalness,
    clearcoat: matCfg.clearcoat,
    clearcoatRoughness: Math.max(0.06, matCfg.roughness * 0.5),
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(matCfg.baseColor).multiplyScalar(0.55),
    roughness: Math.min(0.92, matCfg.roughness + 0.2),
    metalness: Math.min(0.95, matCfg.metalness * 0.85),
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(matCfg.accentColor),
    roughness: 0.24,
    metalness: 0.82,
    emissive: new THREE.Color(matCfg.accentColor),
    emissiveIntensity: matCfg.emissiveIntensity * 0.25,
  });
  disposables.push(primaryMat, secondaryMat, accentMat);

${familyBody}

  groundGroupAtZero(root);

  // Attach zero-geometry VRM 1.0 Sit & Hand-Grip Object3D sockets
  const vrmSocketsGroup = new THREE.Group();
  vrmSocketsGroup.name = 'VRM_Anchors';
  for (const a of DEFAULT_RECIPE.vrmAnchors) {
    const socket = new THREE.Object3D();
    socket.name = \`VRM_ANCHOR_\${a.id}\`;
    socket.position.set(a.position[0], a.position[1], a.position[2]);
    socket.rotation.set(a.rotationEuler[0], a.rotationEuler[1], a.rotationEuler[2]);
    socket.userData = { vrmAnchor: true, id: a.id, role: a.role };
    vrmSocketsGroup.add(socket);
  }
  root.add(vrmSocketsGroup);

  // Collect any tagged kinematic hinge/slide/twist pivot nodes
  const kinematicJoints: KinematicJointNode[] = [];
  root.traverse((node) => {
    const kj = node.userData?.kinematicJoint;
    if (kj && typeof kj.jointId === 'string') {
      kinematicJoints.push({
        jointId: kj.jointId,
        kind: kj.kind ?? 'hinge',
        node,
        axis: kj.axis ?? [0, 1, 0],
        minLimit: kj.minLimit ?? 0,
        maxLimit: kj.maxLimit ?? 1,
      });
    }
  });

  root.userData.elysium = {
    rapierColliders: EXPORTED_RAPIER_COLLIDERS,
    vrmSockets: EXPORTED_VRM_SOCKETS,
    sceneItemTemplate: ELYSIUM_SCENE_ITEM_TEMPLATE,
  };

  return {
    root,
    vrmSocketsGroup,
    kinematicJoints,
    recipe,
    colliders: EXPORTED_COLLIDERS,
    rapierColliders: EXPORTED_RAPIER_COLLIDERS,
    vrmAnchors: DEFAULT_RECIPE.vrmAnchors,
    sceneItemTemplate: ELYSIUM_SCENE_ITEM_TEMPLATE,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
`;
}

/**
 * Generates the reusable pure-Three.js Core Parametric Math & Geometry Primitives Toolbox
 * (`merakiPrimitives.ts`) for dropping directly into any Three.js game engine.
 */
export function generateCorePrimitivesModule(): string {
  return `/**
 * Meraki Genesis Forge ∞ — Core Three.js Parametric Primitives Toolbox
 * Pure Three.js (r187+) reusable math, deterministic hashing, twist-free Bishop sweeps,
 * positive-determinant extrusions, mirrored geometry winding protection, and 2-bone IK.
 */
import * as THREE from 'three';

${SHARED_HASH_BLOCK}

export { hash32, hash01, hashRange, groundGroupAtZero };

/** Positive-determinant planar footprint extrusion (XZ plane, +Y up). */
export function extrudePlanarFootprint(
  shape: THREE.Shape,
  options: THREE.ExtrudeGeometryOptions,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, options);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Positive-determinant side-profile extrusion (centered along X). */
export function extrudeSideProfile(
  shape: THREE.Shape,
  options: THREE.ExtrudeGeometryOptions,
): THREE.BufferGeometry {
  const depth = options.depth ?? 0.1;
  const geo = new THREE.ExtrudeGeometry(shape, options);
  geo.translate(0, 0, -depth * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** X-mirrored BufferGeometry with swapped triangle winding (i0, i2, i1) so det > 0 PBR normals stay valid. */
export function createMirroredGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = source.clone();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, -pos.getX(i));
  }
  pos.needsUpdate = true;

  const index = geo.getIndex();
  if (index) {
    const arr = index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      (arr as Uint16Array | Uint32Array)[i + 1] = arr[i + 2];
      (arr as Uint16Array | Uint32Array)[i + 2] = tmp;
    }
    index.needsUpdate = true;
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
      pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
      pos.setXYZ(i + 2, x1, y1, z1);
    }
    pos.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

/** Twist-free Parallel-Transport (Bishop) frames along a polyline. */
export function computeBishopFrames(points: THREE.Vector3[]): {
  tangents: THREE.Vector3[];
  normals: THREE.Vector3[];
  binormals: THREE.Vector3[];
} {
  const n = points.length;
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    tangents.push(new THREE.Vector3().subVectors(next, prev).normalize());
  }
  const ref = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const normals: THREE.Vector3[] = [new THREE.Vector3().crossVectors(tangents[0], ref).normalize()];
  const binormals: THREE.Vector3[] = [new THREE.Vector3().crossVectors(tangents[0], normals[0]).normalize()];
  const q = new THREE.Quaternion();
  for (let i = 1; i < n; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i]);
    const nVec = normals[i - 1].clone().applyQuaternion(q).normalize();
    nVec.addScaledVector(tangents[i], -nVec.dot(tangents[i])).normalize();
    normals.push(nVec);
    binormals.push(new THREE.Vector3().crossVectors(tangents[i], nVec).normalize());
  }
  return { tangents, normals, binormals };
}

/** Analytical Law-of-Cosines 2-Bone IK solver returning the exact knee/elbow joint world position. */
export function solveTwoBoneIK(
  rootPos: THREE.Vector3,
  targetPos: THREE.Vector3,
  polePos: THREE.Vector3,
  upperLen: number,
  lowerLen: number,
): THREE.Vector3 {
  const toTarget = new THREE.Vector3().subVectors(targetPos, rootPos);
  const dist = THREE.MathUtils.clamp(toTarget.length(), Math.abs(upperLen - lowerLen) + 1e-4, upperLen + lowerLen - 1e-4);
  const dir = toTarget.clone().normalize();
  const cosAngle = THREE.MathUtils.clamp(
    (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist),
    -1,
    1,
  );
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));
  const bendDir = new THREE.Vector3().subVectors(polePos, rootPos);
  bendDir.addScaledVector(dir, -bendDir.dot(dir)).normalize();
  return rootPos
    .clone()
    .addScaledVector(dir, upperLen * cosAngle)
    .addScaledVector(bendDir, upperLen * sinAngle);
}
`;
}

/**
 * Generates a multi-asset Engine Kit manifest & TypeScript registry from saved blueprints.
 */
export function generateEngineKitBundle(blueprints: SavedKitBlueprint[]): {
  tsCode: string;
  jsonManifest: string;
} {
  const manifest = {
    exporter: 'MERAKI_GENESIS_FORGE_ENGINE_KIT_v1.0',
    exportedAtIso: new Date().toISOString(),
    units: 'meters_y_up',
    count: blueprints.length,
    assets: blueprints.map((bp) => ({
      id: bp.id,
      slug: slugifyFilename(bp.recipe.name),
      exportFactoryName: `create${toPascalIdentifier(bp.recipe.name)}`,
      recipe: bp.recipe,
      colliders: bp.colliders,
    })),
  };

  const entries = blueprints
    .map(
      (bp) =>
        `  ${JSON.stringify(slugifyFilename(bp.recipe.name))}: ${JSON.stringify(bp.recipe, null, 2).replace(/\n/g, '\n  ')},`,
    )
    .join('\n');

  const tsCode = `/**
 * Meraki Genesis Forge ∞ — Three.js Game-Engine Parametric Kit Registry
 * Contains ${blueprints.length} deterministic asset recipe(s) ready to hydrate in your Three.js engine.
 */
export const MERAKI_ASSET_KIT = {
${entries}
} as const;

export type MerakiAssetKey = keyof typeof MERAKI_ASSET_KIT;
`;

  return {
    tsCode,
    jsonManifest: JSON.stringify(manifest, null, 2),
  };
}

/**
 * Safely parses & normalizes pasted Recipe JSON OR a `.meraki.json` sidecar payload.
 */
export function parseImportedRecipeJson(rawText: string): { recipe?: ProceduralRecipe; error?: string } {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const candidate = (
      parsed && typeof parsed === 'object' && 'recipe' in parsed && parsed.recipe && typeof parsed.recipe === 'object'
        ? parsed.recipe
        : parsed
    ) as Record<string, unknown>;

    const validFamilies = new Set<string>(['custom_asset', ...FAMILY_DEFINITIONS.map((f) => f.id)]);
    const family = candidate.family as AssetFamilyId;
    if (!validFamilies.has(family)) {
      return { error: `Unknown or missing "family" field. Expected one of: ${[...validFamilies].join(', ')}` };
    }

    const base =
      family === 'custom_asset'
        ? getDefaultCustomAssetRecipe(typeof candidate.customAssetId === 'string' ? candidate.customAssetId : undefined)
        : getDefaultRecipe(family);
    const merged: ProceduralRecipe = cloneRecipe(base);

    if (typeof candidate.name === 'string' && candidate.name.trim()) {
      merged.name = candidate.name.trim();
    }
    if (typeof candidate.seed === 'number' && Number.isFinite(candidate.seed)) {
      merged.seed = Math.max(1, Math.round(candidate.seed));
    }
    if (candidate.geometryParams && typeof candidate.geometryParams === 'object') {
      for (const [k, v] of Object.entries(candidate.geometryParams as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          merged.geometryParams[k] = v;
        }
      }
    }
    if (candidate.constructionTiers && typeof candidate.constructionTiers === 'object') {
      merged.constructionTiers = {
        ...merged.constructionTiers,
        ...(candidate.constructionTiers as Partial<ProceduralRecipe['constructionTiers']>),
      };
    }
    if (candidate.materialParams && typeof candidate.materialParams === 'object') {
      merged.materialParams = {
        ...merged.materialParams,
        ...(candidate.materialParams as Partial<ProceduralRecipe['materialParams']>),
      };
    }
    if (candidate.colliderParams && typeof candidate.colliderParams === 'object') {
      merged.colliderParams = {
        ...merged.colliderParams,
        ...(candidate.colliderParams as Partial<ProceduralRecipe['colliderParams']>),
      };
    }
    if (candidate.physicsParams && typeof candidate.physicsParams === 'object') {
      merged.physicsParams = {
        ...merged.physicsParams,
        ...(candidate.physicsParams as Partial<ProceduralRecipe['physicsParams']>),
      };
    }
    if (candidate.audioParams && typeof candidate.audioParams === 'object') {
      merged.audioParams = {
        ...merged.audioParams,
        ...(candidate.audioParams as Partial<ProceduralRecipe['audioParams']>),
      };
    }
    if (Array.isArray(candidate.vrmAnchors)) {
      merged.vrmAnchors = candidate.vrmAnchors as ProceduralRecipe['vrmAnchors'];
    }

    return { recipe: merged };
  } catch (err) {
    return { error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON payload' };
  }
}
