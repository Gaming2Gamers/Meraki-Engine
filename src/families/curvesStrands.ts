import * as THREE from 'three';
import { MaterialBundle } from '../materials/pbrForge';
import {
  buildBishopTubeGeometry,
  buildHardCreaseSweepGeometry,
  computeBishopFrames,
  createMirroredGeometry,
} from '../utils/geometryMath';
import { hash01, hashRange, hashSigned } from '../utils/hash';
import { FamilyGeneratorFn } from './types';

/**
 * Family 2: Material-Locked Curves & Organic Strands
 * Uses twist-free Parallel-Transport (Bishop) frames along curves across 4 modes:
 * - Mode 0: Multi-strand braided industrial cable/rope with machined flange couplers
 * - Mode 1: Hard-crease swept octagonal conduit with sharp 90° edges & concave-safe end caps
 * - Mode 2: Organic tapered vine / tentacle sculpture with sucker rings
 * - Mode 3: Recursive branching bonsai tree with det > 0 X-mirrored InstancedMesh foliage clusters
 */
export const generateCurvesStrands: FamilyGeneratorFn = (recipe, materials) => {
  const root = new THREE.Group();
  root.name = 'Curves_Strands_Asset';

  const g = recipe.geometryParams;
  const mode = Math.round(g.mode ?? 0) % 4;
  const radius = g.radius ?? 0.05;
  const turns = g.turns ?? 3.0;
  const height = g.height ?? 1.1;
  const strands = Math.max(2, Math.round(g.strands ?? 4));
  const taper = g.taper ?? 0.85;
  const seed = recipe.seed;

  const disposables: Array<{ dispose: () => void }> = [];
  const animatedSubParts: THREE.Object3D[] = [];

  // Grounding machined pedestal / root collar
  const pedestalGeo = new THREE.CylinderGeometry(radius * 3.1, radius * 3.6, 0.055, 24);
  disposables.push(pedestalGeo);
  const pedestal = new THREE.Mesh(pedestalGeo, materials.secondary);
  pedestal.name = 'Strand_AnchorPedestal';
  pedestal.position.y = 0.0275;
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  root.add(pedestal);

  if (mode === 0) {
    // MODE 0: Braided Rope / High-Voltage Conduit using Parallel-Transport Bishop frames
    const spinePts: THREE.Vector3[] = [];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const swayX = Math.sin(t * Math.PI * 1.6 + hash01('sx', seed) * 2) * (0.24 * Math.sin(t * Math.PI));
      const swayZ = Math.cos(t * Math.PI * 1.4 + hash01('sz', seed) * 2) * (0.2 * Math.sin(t * Math.PI));
      spinePts.push(new THREE.Vector3(swayX, 0.05 + t * height, swayZ));
    }
    const spineCurve = new THREE.CatmullRomCurve3(spinePts);
    const spineFrames = computeBishopFrames(spineCurve, 64);

    // Inner core cable
    const coreGeo = buildBishopTubeGeometry(spineCurve, 56, 12, (u) => radius * 0.65 * (1 - (1 - taper) * u * 0.4));
    disposables.push(coreGeo);
    const coreMesh = new THREE.Mesh(coreGeo, materials.secondary);
    coreMesh.name = 'Strand_CoreCable';
    coreMesh.castShadow = true;
    root.add(coreMesh);

    // Helical braided outer strands locked to Bishop frames (zero twist popping)
    for (let s = 0; s < strands; s++) {
      const phase = (s / strands) * Math.PI * 2;
      const braidPts: THREE.Vector3[] = [];
      for (let i = 0; i < spineFrames.length; i++) {
        const u = i / (spineFrames.length - 1);
        const f = spineFrames[i];
        const angle = phase + u * Math.PI * 2 * turns;
        const orbitR = radius * 0.92 * (1 - (1 - taper) * u * 0.35);
        const p = f.position
          .clone()
          .addScaledVector(f.normal, Math.cos(angle) * orbitR)
          .addScaledVector(f.binormal, Math.sin(angle) * orbitR);
        braidPts.push(p);
      }
      const strandCurve = new THREE.CatmullRomCurve3(braidPts);
      const strandGeo = buildBishopTubeGeometry(
        strandCurve,
        64,
        10,
        (u) => radius * 0.42 * (1 - (1 - taper) * u * 0.35),
      );
      disposables.push(strandGeo);
      const strandMesh = new THREE.Mesh(strandGeo, s % 2 === 0 ? materials.primary : materials.accent);
      strandMesh.name = `Strand_Braid_${s}`;
      strandMesh.castShadow = true;
      strandMesh.receiveShadow = true;
      root.add(strandMesh);
    }

    // Precision clamping collars along the braid
    const collarGeo = new THREE.TorusGeometry(radius * 1.48, radius * 0.24, 12, 24);
    disposables.push(collarGeo);
    [0.12, 0.5, 0.88].forEach((u, idx) => {
      const f = spineFrames[Math.round(u * (spineFrames.length - 1))];
      const collar = new THREE.Mesh(collarGeo, materials.accent);
      collar.name = `Strand_ClampCollar_${idx}`;
      collar.position.copy(f.position);
      collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), f.tangent);
      collar.castShadow = true;
      root.add(collar);
    });
  } else if (mode === 1) {
    // MODE 1: Hard-Crease Swept Pipe / Conduit with sharp 90° edges & concave L-flange profile
    const pipePts = [
      new THREE.Vector3(-0.22, 0.05, 0.0),
      new THREE.Vector3(-0.22, height * 0.38, 0.06),
      new THREE.Vector3(0.02, height * 0.54, 0.14),
      new THREE.Vector3(0.24, height * 0.62, -0.06),
      new THREE.Vector3(0.18, height * 0.94, -0.14),
    ];
    const pipeCurve = new THREE.CatmullRomCurve3(pipePts);

    // Concave ribbed industrial duct cross-section (tests ShapeUtils.triangulateShape + outward cap winding)
    const r = radius;
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(-r, -r),
      new THREE.Vector2(-r * 0.35, -r),
      new THREE.Vector2(-r * 0.35, -r * 0.62),
      new THREE.Vector2(r * 0.35, -r * 0.62),
      new THREE.Vector2(r * 0.35, -r),
      new THREE.Vector2(r, -r),
      new THREE.Vector2(r, r),
      new THREE.Vector2(r * 0.35, r),
      new THREE.Vector2(r * 0.35, r * 0.62),
      new THREE.Vector2(-r * 0.35, r * 0.62),
      new THREE.Vector2(-r * 0.35, r),
      new THREE.Vector2(-r, r),
    ];

    const ductGeo = buildHardCreaseSweepGeometry(pipeCurve, profile, 44, (u) => 1 - (1 - taper) * u * 0.3);
    disposables.push(ductGeo);
    const ductMesh = new THREE.Mesh(ductGeo, materials.primary);
    ductMesh.name = 'Strand_HardCreaseConduit';
    ductMesh.castShadow = true;
    ductMesh.receiveShadow = true;
    root.add(ductMesh);

    // Auxiliary pressure pipes sweeping parallel
    const frames = computeBishopFrames(pipeCurve, 36);
    for (let s = 0; s < Math.min(3, strands); s++) {
      const ang = (s / 3) * Math.PI * 2 + 0.5;
      const auxPts = frames.map((f) =>
        f.position
          .clone()
          .addScaledVector(f.normal, Math.cos(ang) * r * 1.48)
          .addScaledVector(f.binormal, Math.sin(ang) * r * 1.48),
      );
      const auxCurve = new THREE.CatmullRomCurve3(auxPts);
      const auxGeo = buildBishopTubeGeometry(auxCurve, 40, 10, () => r * 0.24);
      disposables.push(auxGeo);
      const auxMesh = new THREE.Mesh(auxGeo, s === 0 ? materials.accent : materials.secondary);
      auxMesh.castShadow = true;
      root.add(auxMesh);
    }
  } else if (mode === 2) {
    // MODE 2: Organic Tapered Vines / Tentacles with Bishop-frame node rings
    for (let s = 0; s < strands; s++) {
      const baseAngle = (s / strands) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const spread = 0.08 + u * 0.32;
        const curl = baseAngle + u * turns * 1.15;
        pts.push(
          new THREE.Vector3(
            Math.cos(curl) * spread + hashSigned(`tx_${s}_${i}`, seed) * 0.03,
            0.05 + u * height * (0.78 + hash01(`th_${s}`, seed) * 0.28),
            Math.sin(curl) * spread + hashSigned(`tz_${s}_${i}`, seed) * 0.03,
          ),
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = buildBishopTubeGeometry(
        curve,
        52,
        12,
        (u, theta) => radius * (1 - u * (1 - taper * 0.25)) * (1 + 0.09 * Math.sin(theta * 5 + u * 12)),
      );
      disposables.push(geo);
      const mesh = new THREE.Mesh(geo, s % 2 === 0 ? materials.primary : materials.secondary);
      mesh.name = `Strand_OrganicTendril_${s}`;
      mesh.castShadow = true;
      root.add(mesh);
      animatedSubParts.push(mesh);

      // Bioluminescent accent nodes along outer curve
      const frames = computeBishopFrames(curve, 14);
      const nodeGeo = new THREE.SphereGeometry(radius * 0.32, 10, 8);
      disposables.push(nodeGeo);
      for (let k = 2; k < frames.length - 1; k += 2) {
        const f = frames[k];
        const u = k / (frames.length - 1);
        const node = new THREE.Mesh(nodeGeo, materials.accent);
        node.position.copy(f.position).addScaledVector(f.normal, radius * (1 - u * 0.7) * 0.95);
        node.scale.setScalar(1 - u * 0.55);
        root.add(node);
      }
    }
  } else {
    // MODE 3: Recursive Branching Botanical Tree with det > 0 mirrored foliage InstancedMesh
    const trunkPts = [
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(hashSigned('tr1', seed) * 0.08, height * 0.28, hashSigned('tz1', seed) * 0.08),
      new THREE.Vector3(hashSigned('tr2', seed) * 0.14, height * 0.56, hashSigned('tz2', seed) * 0.1),
      new THREE.Vector3(hashSigned('tr3', seed) * 0.08, height * 0.78, hashSigned('tz3', seed) * 0.08),
    ];
    const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
    const trunkGeo = buildBishopTubeGeometry(trunkCurve, 36, 12, (u) => radius * 1.45 * (1 - u * (1 - taper * 0.5)));
    disposables.push(trunkGeo);
    const trunk = new THREE.Mesh(trunkGeo, materials.primary);
    trunk.name = 'Tree_MainTrunk';
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    root.add(trunk);

    const canopyPoints: THREE.Vector3[] = [];
    for (let b = 0; b < strands; b++) {
      const startU = 0.42 + (b / strands) * 0.52;
      const startPt = trunkCurve.getPointAt(Math.min(0.98, startU));
      const az = (b / strands) * Math.PI * 2 + hashRange(`az_${b}`, seed, -0.35, 0.35);
      const reach = 0.28 + hashRange(`rc_${b}`, seed, 0.08, 0.28);
      const midPt = startPt.clone().add(new THREE.Vector3(Math.cos(az) * reach * 0.55, 0.14, Math.sin(az) * reach * 0.55));
      const tipPt = startPt.clone().add(new THREE.Vector3(Math.cos(az) * reach, 0.2 + hashRange(`ty_${b}`, seed, 0.04, 0.18), Math.sin(az) * reach));

      const bCurve = new THREE.CatmullRomCurve3([startPt, midPt, tipPt]);
      const bGeo = buildBishopTubeGeometry(bCurve, 20, 8, (u) => radius * 0.62 * (1 - u * 0.72));
      disposables.push(bGeo);
      const bMesh = new THREE.Mesh(bGeo, materials.primary);
      bMesh.name = `Tree_Branch_${b}`;
      bMesh.castShadow = true;
      root.add(bMesh);
      canopyPoints.push(midPt, tipPt);
    }

    // Foliage leaf blades: split into base geometry + X-mirrored det>0 geometry (NEVER scale(-1,1,1))
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.06, 0.05, 0.02, 0.14);
    leafShape.quadraticCurveTo(-0.04, 0.07, 0, 0);
    const leafGeoA = new THREE.ExtrudeGeometry(leafShape, { depth: 0.012, bevelEnabled: false });
    leafGeoA.computeVertexNormals();
    const leafGeoB = createMirroredGeometry(leafGeoA);
    disposables.push(leafGeoA, leafGeoB);

    const leafMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      roughness: 0.68,
      metalness: 0.04,
    });
    disposables.push(leafMat);

    const leavesPerCluster = 14;
    const totalHalf = Math.ceil((canopyPoints.length * leavesPerCluster) / 2);
    const instA = new THREE.InstancedMesh(leafGeoA, leafMat, totalHalf);
    const instB = new THREE.InstancedMesh(leafGeoB, leafMat, totalHalf);
    disposables.push(instA, instB);
    instA.name = 'Tree_FoliageCluster_A';
    instB.name = 'Tree_FoliageCluster_B';

    const dummy = new THREE.Object3D();
    const baseAccent = new THREE.Color(materials.accent.color);
    const tint = new THREE.Color();
    let idxA = 0;
    let idxB = 0;

    canopyPoints.forEach((pt, ci) => {
      for (let k = 0; k < leavesPerCluster; k++) {
        const key = ci * 100 + k;
        const rad = hashRange(`lr_${key}`, seed, 0.02, 0.18);
        const th = hashRange(`lt_${key}`, seed, 0, Math.PI * 2);
        const ph = hashRange(`lp_${key}`, seed, -0.5, 0.8);
        dummy.position.set(
          pt.x + Math.cos(th) * rad,
          pt.y + ph * 0.12,
          pt.z + Math.sin(th) * rad,
        );
        dummy.rotation.set(
          hashRange(`rx_${key}`, seed, -0.9, 0.9),
          hashRange(`ry_${key}`, seed, 0, Math.PI * 2),
          hashRange(`rz_${key}`, seed, -0.6, 0.6),
        );
        const sc = hashRange(`sc_${key}`, seed, 0.85, 1.25);
        dummy.scale.set(sc, sc, sc); // strictly positive det > 0!
        dummy.updateMatrix();

        tint.copy(baseAccent).offsetHSL(
          hashSigned(`ch_${key}`, seed) * 0.04,
          hashSigned(`cs_${key}`, seed) * 0.08,
          hashSigned(`cl_${key}`, seed) * 0.1,
        );

        if (k % 2 === 0 && idxA < totalHalf) {
          instA.setMatrixAt(idxA, dummy.matrix);
          instA.setColorAt(idxA, tint);
          idxA++;
        } else if (idxB < totalHalf) {
          instB.setMatrixAt(idxB, dummy.matrix);
          instB.setColorAt(idxB, tint);
          idxB++;
        }
      }
    });

    instA.count = idxA;
    instB.count = idxB;
    instA.instanceMatrix.needsUpdate = true;
    instB.instanceMatrix.needsUpdate = true;
    if (instA.instanceColor) instA.instanceColor.needsUpdate = true;
    if (instB.instanceColor) instB.instanceColor.needsUpdate = true;
    instA.computeBoundingSphere();
    instB.computeBoundingSphere();
    instA.castShadow = true;
    instB.castShadow = true;
    root.add(instA, instB);
  }

  return {
    root,
    needsContinuousLoop: mode === 2,
    update: (_dt, elapsed, _explodeM, wind) => {
      const windMag = wind.length();
      animatedSubParts.forEach((part, idx) => {
        part.rotation.z = Math.sin(elapsed * 1.4 + idx) * (0.025 + windMag * 0.02);
      });
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
};
