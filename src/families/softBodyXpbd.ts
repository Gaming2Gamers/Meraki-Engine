import * as THREE from 'three';
import { MaterialBundle } from '../materials/pbrForge';
import { hash01, hashRange, hashSigned } from '../utils/hash';
import { FamilyGeneratorFn } from './types';

interface XpbdConstraint {
  a: number;
  b: number;
  restLen: number;
  compliance: number;
}

interface ShardBody {
  mesh: THREE.Mesh;
  restPos: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  rot: THREE.Euler;
}

/**
 * Family 3: Soft-Body, Cloth & Buoyancy (XPBD)
 * Real-time Extended Position-Based Dynamics solver across 3 modes:
 * - Mode 0: Wind-reactive ceremonial studio banner suspended on machined crossbar & stanchion
 * - Mode 1: Pressurized foil cushion / buoyancy pod with live radial inflation & poke denting
 * - Mode 2: Pre-scored Voronoi fracture monolith whose shards shatter on Drop Test / Poke!
 */
export const generateSoftBodyXpbd: FamilyGeneratorFn = (recipe, materials) => {
  const root = new THREE.Group();
  root.name = 'SoftBody_XPBD_Asset';

  const g = recipe.geometryParams;
  const mode = Math.round(g.mode ?? 0) % 3;
  const width = g.width ?? 0.88;
  const height = g.height ?? 1.48;
  const stiffness = THREE.MathUtils.clamp(g.stiffness ?? 0.68, 0.1, 1.0);
  const pressure = THREE.MathUtils.clamp(g.pressure ?? 0.25, 0.0, 1.0);
  const shardCount = Math.max(6, Math.round(g.shards ?? 12));
  const seed = recipe.seed;

  const disposables: Array<{ dispose: () => void }> = [];

  if (mode === 0) {
    // MODE 0: XPBD Ceremonial Cloth Banner on Architectural Stand
    const baseGeo = new THREE.CylinderGeometry(width * 0.36, width * 0.42, 0.05, 24);
    const poleGeo = new THREE.CylinderGeometry(0.022, 0.026, height + 0.14, 16);
    const crossbarGeo = new THREE.CylinderGeometry(0.018, 0.018, width + 0.18, 16);
    crossbarGeo.rotateZ(Math.PI / 2);
    const finialGeo = new THREE.OctahedronGeometry(0.044, 0);
    disposables.push(baseGeo, poleGeo, crossbarGeo, finialGeo);

    const base = new THREE.Mesh(baseGeo, materials.secondary);
    base.position.set(0, 0.025, -0.08);
    base.castShadow = true;
    base.receiveShadow = true;
    const pole = new THREE.Mesh(poleGeo, materials.secondary);
    pole.position.set(0, (height + 0.14) * 0.5, -0.08);
    pole.castShadow = true;
    const crossbar = new THREE.Mesh(crossbarGeo, materials.accent);
    crossbar.position.set(0, height + 0.06, -0.02);
    crossbar.castShadow = true;
    const finL = new THREE.Mesh(finialGeo, materials.accent);
    finL.position.set(-(width * 0.5 + 0.1), height + 0.06, -0.02);
    const finR = new THREE.Mesh(finialGeo, materials.accent);
    finR.position.set(width * 0.5 + 0.1, height + 0.06, -0.02);
    root.add(base, pole, crossbar, finL, finR);

    // XPBD Cloth Grid (14 x 18 vertices)
    const cols = 13;
    const rows = 17;
    const clothH = height * 0.78;
    const clothGeo = new THREE.PlaneGeometry(width, clothH, cols - 1, rows - 1);
    const clothMat = materials.primary.clone();
    clothMat.side = THREE.DoubleSide;
    disposables.push(clothGeo, clothMat);

    const posAttr = clothGeo.getAttribute('position') as THREE.BufferAttribute;
    const count = posAttr.count;
    const curr = new Float32Array(count * 3);
    const prev = new Float32Array(count * 3);
    const invMass = new Float32Array(count);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = (c / (cols - 1) - 0.5) * width;
        const y = height + 0.04 - (r / (rows - 1)) * clothH;
        const z = 0.02 + Math.sin(c * 0.65 + r * 0.35) * 0.015;
        curr[i * 3] = x;
        curr[i * 3 + 1] = y;
        curr[i * 3 + 2] = z;
        prev[i * 3] = x;
        prev[i * 3 + 1] = y;
        prev[i * 3 + 2] = z;
        posAttr.setXYZ(i, x, y, z);
        // Pin top row to the brass crossbar
        invMass[i] = r === 0 ? 0 : 1;
      }
    }
    clothGeo.computeVertexNormals();

    // Build structural + shear + bend XPBD distance constraints
    const constraints: XpbdConstraint[] = [];
    const addEdge = (a: number, b: number, compliance: number) => {
      const dx = curr[a * 3] - curr[b * 3];
      const dy = curr[a * 3 + 1] - curr[b * 3 + 1];
      const dz = curr[a * 3 + 2] - curr[b * 3 + 2];
      constraints.push({ a, b, restLen: Math.hypot(dx, dy, dz), compliance });
    };

    const structComp = (1.05 - stiffness) * 0.002;
    const bendComp = (1.05 - stiffness) * 0.015;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (c + 1 < cols) addEdge(i, i + 1, structComp);
        if (r + 1 < rows) addEdge(i, i + cols, structComp);
        if (c + 1 < cols && r + 1 < rows) {
          addEdge(i, i + cols + 1, structComp * 1.4);
          addEdge(i + 1, i + cols, structComp * 1.4);
        }
        if (c + 2 < cols) addEdge(i, i + 2, bendComp);
        if (r + 2 < rows) addEdge(i, i + cols * 2, bendComp);
      }
    }

    const clothMesh = new THREE.Mesh(clothGeo, clothMat);
    clothMesh.name = 'XPBD_BannerCloth';
    clothMesh.castShadow = true;
    clothMesh.receiveShadow = true;
    root.add(clothMesh);

    const stepXpbd = (dt: number, elapsed: number, wind: THREE.Vector3) => {
      const subDt = Math.min(dt, 0.032) / 2;
      const dtSq = subDt * subDt;
      const damp = 0.988;

      for (let step = 0; step < 2; step++) {
        for (let i = 0; i < count; i++) {
          if (invMass[i] === 0) continue;
          const ix = i * 3;
          const vx = (curr[ix] - prev[ix]) * damp;
          const vy = (curr[ix + 1] - prev[ix + 1]) * damp;
          const vz = (curr[ix + 2] - prev[ix + 2]) * damp;

          prev[ix] = curr[ix];
          prev[ix + 1] = curr[ix + 1];
          prev[ix + 2] = curr[ix + 2];

          const wave = Math.sin(elapsed * 3.1 + curr[ix] * 4.2 + curr[ix + 1] * 2.5);
          const wx = wind.x * 1.6 + wave * (0.4 + pressure * 1.1);
          const wz = (wind.z + 1.2 + wind.x * 0.85) * (0.65 + 0.45 * wave);

          curr[ix] += vx + wx * dtSq;
          curr[ix + 1] += vy + (-9.81 + wind.y * 1.5) * dtSq;
          curr[ix + 2] += vz + wz * dtSq;

          // Keep cloth above ground y = 0.04
          if (curr[ix + 1] < 0.04) curr[ix + 1] = 0.04;
        }

        // XPBD constraint projection iterations
        for (let iter = 0; iter < 5; iter++) {
          for (let k = 0; k < constraints.length; k++) {
            const con = constraints[k];
            const wa = invMass[con.a];
            const wb = invMass[con.b];
            const wSum = wa + wb;
            if (wSum === 0) continue;

            const ia = con.a * 3;
            const ib = con.b * 3;
            const dx = curr[ia] - curr[ib];
            const dy = curr[ia + 1] - curr[ib + 1];
            const dz = curr[ia + 2] - curr[ib + 2];
            const dist = Math.hypot(dx, dy, dz);
            if (dist < 1e-6) continue;

            const alpha = con.compliance / dtSq;
            const lambda = -(dist - con.restLen) / (wSum + alpha);
            const corrX = (dx / dist) * lambda;
            const corrY = (dy / dist) * lambda;
            const corrZ = (dz / dist) * lambda;

            if (wa > 0) {
              curr[ia] += corrX * wa;
              curr[ia + 1] += corrY * wa;
              curr[ia + 2] += corrZ * wa;
            }
            if (wb > 0) {
              curr[ib] -= corrX * wb;
              curr[ib + 1] -= corrY * wb;
              curr[ib + 2] -= corrZ * wb;
            }
          }
        }
      }

      for (let i = 0; i < count; i++) {
        posAttr.setXYZ(i, curr[i * 3], curr[i * 3 + 1], curr[i * 3 + 2]);
      }
      posAttr.needsUpdate = true;
      clothGeo.computeVertexNormals();
    };

    return {
      root,
      needsContinuousLoop: true,
      update: (dt, elapsed, _explodeM, wind) => stepXpbd(dt, elapsed, wind),
      applyImpulse: (_type, point, force) => {
        for (let i = 0; i < count; i++) {
          if (invMass[i] === 0) continue;
          const ix = i * 3;
          const dist = Math.hypot(curr[ix] - point.x, curr[ix + 1] - point.y, curr[ix + 2] - point.z);
          if (dist < 0.45) {
            const falloff = 1 - dist / 0.45;
            curr[ix] += force.x * 0.04 * falloff;
            curr[ix + 1] += force.y * 0.03 * falloff;
            curr[ix + 2] += (force.z + 1.2) * 0.05 * falloff;
          }
        }
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  } else if (mode === 1) {
    // MODE 1: Pressurized Foil Cushion / Buoyancy Pod with tethered mooring anchor
    const tetherBaseGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.055, 20);
    const ringGeo = new THREE.TorusGeometry(0.055, 0.012, 10, 20);
    const cableGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.28, 10);
    disposables.push(tetherBaseGeo, ringGeo, cableGeo);

    const tetherBase = new THREE.Mesh(tetherBaseGeo, materials.secondary);
    tetherBase.position.y = 0.0275;
    tetherBase.castShadow = true;
    const mooringRing = new THREE.Mesh(ringGeo, materials.accent);
    mooringRing.position.y = 0.075;
    const cable = new THREE.Mesh(cableGeo, materials.secondary);
    cable.position.y = 0.21;
    root.add(tetherBase, mooringRing, cable);

    const podRadius = width * 0.46;
    const podGeo = new THREE.IcosahedronGeometry(podRadius, 4);
    disposables.push(podGeo);

    const posAttr = podGeo.getAttribute('position') as THREE.BufferAttribute;
    const restVerts = new Float32Array(posAttr.array.length);
    const vels = new Float32Array(posAttr.array.length);
    for (let i = 0; i < posAttr.count; i++) {
      // Sculpt pillow-like pressurized seam profile
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const seam = 1 + 0.14 * Math.cos(Math.atan2(z, x) * 6) * Math.exp(-Math.abs(y) * 4);
      const sx = x * seam;
      const sy = y * (height / Math.max(0.4, width)) * 0.85;
      const sz = z * seam;
      posAttr.setXYZ(i, sx, sy, sz);
      restVerts[i * 3] = sx;
      restVerts[i * 3 + 1] = sy;
      restVerts[i * 3 + 2] = sz;
    }
    podGeo.computeVertexNormals();

    const podMesh = new THREE.Mesh(podGeo, materials.primary);
    podMesh.name = 'XPBD_PressurizedFoilPod';
    podMesh.position.y = 0.32 + podRadius * (height / Math.max(0.4, width)) * 0.85;
    podMesh.castShadow = true;
    podMesh.receiveShadow = true;
    root.add(podMesh);

    // Equator tension belt
    const beltGeo = new THREE.TorusGeometry(podRadius * 1.03, 0.016, 12, 36);
    beltGeo.rotateX(Math.PI / 2);
    disposables.push(beltGeo);
    const belt = new THREE.Mesh(beltGeo, materials.accent);
    belt.position.copy(podMesh.position);
    root.add(belt);

    return {
      root,
      needsContinuousLoop: true,
      update: (dt, elapsed, _explodeM, wind) => {
        const clamped = Math.min(dt, 0.035);
        const breathe = 1 + pressure * 0.08 * Math.sin(elapsed * 2.4);
        const kSpring = 28 + stiffness * 65;
        const kDamp = Math.exp(-5.5 * clamped);

        for (let i = 0; i < posAttr.count; i++) {
          const ix = i * 3;
          const tx = restVerts[ix] * breathe;
          const ty = restVerts[ix + 1] * breathe;
          const tz = restVerts[ix + 2] * breathe;

          const cx = posAttr.getX(i);
          const cy = posAttr.getY(i);
          const cz = posAttr.getZ(i);

          vels[ix] = (vels[ix] + (tx - cx) * kSpring * clamped) * kDamp;
          vels[ix + 1] = (vels[ix + 1] + (ty - cy) * kSpring * clamped) * kDamp;
          vels[ix + 2] = (vels[ix + 2] + (tz - cz) * kSpring * clamped) * kDamp;

          posAttr.setXYZ(i, cx + vels[ix] * clamped, cy + vels[ix + 1] * clamped, cz + vels[ix + 2] * clamped);
        }
        posAttr.needsUpdate = true;
        podGeo.computeVertexNormals();

        // Buoyancy gentle hover sway
        const swayX = wind.x * 0.045 + Math.sin(elapsed * 1.5) * 0.025;
        podMesh.position.x = swayX;
        belt.position.x = swayX;
      },
      applyImpulse: (_type, point, force) => {
        const localPt = podMesh.worldToLocal(point.clone());
        for (let i = 0; i < posAttr.count; i++) {
          const cx = posAttr.getX(i);
          const cy = posAttr.getY(i);
          const cz = posAttr.getZ(i);
          const d = Math.hypot(cx - localPt.x, cy - localPt.y, cz - localPt.z);
          if (d < 0.35) {
            const w = (1 - d / 0.35) * 3.8;
            vels[i * 3] += force.x * w - cx * 1.8 * w;
            vels[i * 3 + 1] += force.y * w - cy * 1.8 * w;
            vels[i * 3 + 2] += force.z * w - cz * 1.8 * w;
          }
        }
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  } else {
    // MODE 2: Pre-Scored Voronoi Fracture Monolith (shatters dynamically on Drop / Poke)
    const plinthGeo = new THREE.BoxGeometry(width * 1.05, 0.07, width * 0.86);
    disposables.push(plinthGeo);
    const plinth = new THREE.Mesh(plinthGeo, materials.secondary);
    plinth.position.y = 0.035;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    root.add(plinth);

    // Glowing Kintsugi core pillar revealed when shards fracture or explode
    const coreGeo = new THREE.CylinderGeometry(width * 0.14, width * 0.18, height * 0.82, 12);
    disposables.push(coreGeo);
    const core = new THREE.Mesh(coreGeo, materials.emissive);
    core.position.y = 0.07 + height * 0.42;
    root.add(core);

    const shards: ShardBody[] = [];
    const cols = Math.max(2, Math.round(Math.sqrt(shardCount)));
    const rows = Math.ceil(shardCount / cols);
    const cellW = (width * 0.84) / cols;
    const cellH = (height * 0.86) / rows;
    const cellD = width * 0.52;

    for (let idx = 0; idx < shardCount; idx++) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const sx = cellW * hashRange(`sw_${idx}`, seed, 0.84, 1.04);
      const sy = cellH * hashRange(`sh_${idx}`, seed, 0.84, 1.04);
      const sz = cellD * hashRange(`sd_${idx}`, seed, 0.75, 1.05);

      const sGeo = new THREE.BoxGeometry(sx, sy, sz, 2, 2, 2);
      // Facet vertices deterministically into Voronoi-like polyhedral chunks
      const pAttr = sGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let v = 0; v < pAttr.count; v++) {
        const vx = pAttr.getX(v);
        const vy = pAttr.getY(v);
        const vz = pAttr.getZ(v);
        const key = `${idx}_${Math.round(vx * 50)}_${Math.round(vy * 50)}_${Math.round(vz * 50)}`;
        pAttr.setXYZ(
          v,
          vx + hashSigned(`jx_${key}`, seed) * sx * 0.14,
          vy + hashSigned(`jy_${key}`, seed) * sy * 0.14,
          vz + hashSigned(`jz_${key}`, seed) * sz * 0.14,
        );
      }
      sGeo.computeVertexNormals();
      disposables.push(sGeo);

      const mesh = new THREE.Mesh(sGeo, idx % 4 === 0 ? materials.accent : materials.primary);
      mesh.name = `Voronoi_Shard_${idx}`;
      const rx = (c - (cols - 1) * 0.5) * cellW + hashSigned(`px_${idx}`, seed) * 0.012;
      const ry = 0.07 + cellH * 0.5 + r * cellH;
      const rz = hashSigned(`pz_${idx}`, seed) * 0.03;
      const restPos = new THREE.Vector3(rx, ry, rz);
      mesh.position.copy(restPos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);

      shards.push({
        mesh,
        restPos,
        pos: restPos.clone(),
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        rot: new THREE.Euler(),
      });
    }

    let fractured = false;
    let reassembleTimer = 0;

    return {
      root,
      needsContinuousLoop: true,
      update: (dt, _elapsed, explodeM) => {
        const clamped = Math.min(dt, 0.035);
        if (fractured) {
          reassembleTimer -= clamped;
          for (const s of shards) {
            if (reassembleTimer > 0) {
              s.vel.y -= 9.81 * clamped;
              s.pos.addScaledVector(s.vel, clamped);
              s.rot.x += s.angVel.x * clamped;
              s.rot.y += s.angVel.y * clamped;
              s.rot.z += s.angVel.z * clamped;
              if (s.pos.y < 0.08) {
                s.pos.y = 0.08;
                s.vel.y = Math.abs(s.vel.y) * 0.35;
                s.vel.x *= 0.82;
                s.vel.z *= 0.82;
                s.angVel.multiplyScalar(0.8);
              }
            } else {
              // Smoothly magnetically reassemble back to pre-scored monolith
              const k = 1 - Math.exp(-5.5 * clamped);
              s.pos.lerp(s.restPos, k);
              s.rot.x = THREE.MathUtils.lerp(s.rot.x, 0, k);
              s.rot.y = THREE.MathUtils.lerp(s.rot.y, 0, k);
              s.rot.z = THREE.MathUtils.lerp(s.rot.z, 0, k);
            }
            s.mesh.position.copy(s.pos);
            s.mesh.rotation.copy(s.rot);
          }
          if (reassembleTimer < -1.8) fractured = false;
        } else {
          // Respond to Explode Construction Tiers slider
          for (let i = 0; i < shards.length; i++) {
            const s = shards[i];
            const outDir = s.restPos.clone().sub(new THREE.Vector3(0, height * 0.45, 0)).normalize();
            s.mesh.position.copy(s.restPos).addScaledVector(outDir, explodeM * 1.35);
            s.mesh.rotation.set(0, 0, 0);
          }
        }
      },
      applyImpulse: (type, _point, force) => {
        if (type === 'drop_impact' || type === 'poke') {
          fractured = true;
          reassembleTimer = 2.6;
          shards.forEach((s, idx) => {
            const radial = s.restPos.clone().sub(new THREE.Vector3(0, height * 0.4, 0)).normalize();
            const spd = 1.6 + Math.min(3.5, force.length() * 0.45) + hash01(`fs_${idx}`, seed) * 1.4;
            s.vel.copy(radial).multiplyScalar(spd);
            s.vel.y = Math.abs(s.vel.y) + 1.2;
            s.angVel.set(
              hashSigned(`ax_${idx}`, seed) * 6,
              hashSigned(`ay_${idx}`, seed) * 6,
              hashSigned(`az_${idx}`, seed) * 6,
            );
          });
        }
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }
};
