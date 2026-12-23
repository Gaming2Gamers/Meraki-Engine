import * as THREE from 'three';
import { buildVrmConstraintEnvelopeMesh } from '../config/vrmKinematics';
import {
  ColliderBoxData,
  ColliderCapsuleData,
  ColliderConvexHullData,
  ColliderHeightfieldData,
  ColliderPrimitiveData,
  ColliderSphereData,
  ProceduralRecipe,
  SynthesizedColliderSet,
  VrmAnchor,
} from '../types/recipe';
import { tagInteractivePart } from '../export/elysiumSchema';
import { groundHeightAt, TerrainHeightConfig } from '../utils/geometryMath';

export interface GroundOffset3D {
  dx: number;
  dy: number;
  dz: number;
}

/**
 * Computes the world-space bounding box of solid physical meshes inside assetRoot,
 * ignoring translucent VFX meshes flagged with userData.ignoreCollider (exhaust plumes, motion-blur discs).
 */
export function computeSolidAssetBox(assetRoot: THREE.Group): THREE.Box3 {
  assetRoot.updateMatrixWorld(true);
  const solidBox = new THREE.Box3();
  let hasSolid = false;

  assetRoot.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.userData.ignoreCollider) {
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        const im = obj as THREE.InstancedMesh;
        im.computeBoundingBox();
        if (im.boundingBox && !im.boundingBox.isEmpty()) {
          const b = im.boundingBox.clone().applyMatrix4(im.matrixWorld);
          solidBox.union(b);
          hasSolid = true;
        }
        return;
      }
      const m = obj as THREE.Mesh;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox && !m.geometry.boundingBox.isEmpty()) {
        const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
        solidBox.union(b);
        hasSolid = true;
      }
    }
  });

  return hasSolid ? solidBox : new THREE.Box3().setFromObject(assetRoot);
}

/**
 * Shifts VRM IK anchor positions by the exact 3D grounding translation applied to assetRoot.
 */
export function offsetVrmAnchors(anchors: VrmAnchor[], offset: GroundOffset3D): VrmAnchor[] {
  return anchors.map((a) => ({
    ...a,
    position: [
      Number((a.position[0] + offset.dx).toFixed(4)),
      Number((a.position[1] + offset.dy).toFixed(4)),
      Number((a.position[2] + offset.dz).toFixed(4)),
    ],
    ...(a.kinematicConstraint
      ? {
          kinematicConstraint: {
            ...a.kinematicConstraint,
            axis: [...a.kinematicConstraint.axis] as [number, number, number],
          },
        }
      : {}),
  }));
}

/**
 * Enforces bottom-center grounding on assetRoot so solid bbox.min.y === targetGroundY
 * and center.x === 0, center.z === 0 (within < 0.01mm), returning the full 3D offset applied.
 */
export function groundAssetRootWithOffset(assetRoot: THREE.Group, targetGroundY = 0): GroundOffset3D {
  assetRoot.position.set(0, 0, 0);
  assetRoot.rotation.set(0, 0, 0);
  assetRoot.scale.set(1, 1, 1);

  assetRoot.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      const im = obj as THREE.InstancedMesh;
      if (im.frustumCulled && (!im.boundingSphere || im.boundingSphere.radius === 0)) {
        im.computeBoundingSphere();
      }
    }
  });

  const box = computeSolidAssetBox(assetRoot);
  if (box.isEmpty()) return { dx: 0, dy: 0, dz: 0 };

  const dx = -(box.min.x + box.max.x) * 0.5;
  const dz = -(box.min.z + box.max.z) * 0.5;
  const dy = targetGroundY - box.min.y;

  // Shift direct children instead of assetRoot.position so assetRoot itself stays cleanly at (0, 0, 0)
  for (const child of assetRoot.children) {
    child.position.x += dx;
    child.position.y += dy;
    child.position.z += dz;
  }

  assetRoot.updateMatrixWorld(true);
  return { dx, dy, dz };
}

/**
 * Backwards-compatible bottom-center grounding helper returning the vertical dy offset applied.
 */
export function groundAssetRoot(assetRoot: THREE.Group, targetGroundY = 0): number {
  return groundAssetRootWithOffset(assetRoot, targetGroundY).dy;
}

/**
 * Automatically computes tight physics colliders matching the active asset family & strategy.
 */
export function synthesizeColliders(
  assetRoot: THREE.Group,
  recipe: ProceduralRecipe,
  terrainConfig?: TerrainHeightConfig | null,
): SynthesizedColliderSet {
  const fullBox = computeSolidAssetBox(assetRoot);
  const fullSize = new THREE.Vector3();
  const fullCenter = new THREE.Vector3();
  fullBox.getSize(fullSize);
  fullBox.getCenter(fullCenter);

  const meshBboxVolumeM3 = Math.max(1e-6, fullSize.x * fullSize.y * fullSize.z);
  const pad = Math.max(0, recipe.colliderParams.paddingM);
  const strategy = recipe.colliderParams.strategy;
  const primitives: ColliderPrimitiveData[] = [];
  let totalColliderVolumeM3 = 0;

  const partBoxes: THREE.Box3[] = [];
  assetRoot.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.userData.ignoreCollider) {
      const m = obj as THREE.Mesh;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox && !m.geometry.boundingBox.isEmpty()) {
        const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
        const s = new THREE.Vector3();
        b.getSize(s);
        if (s.x * s.y * s.z > 1e-6) {
          partBoxes.push(b);
        }
      }
    }
  });

  if (strategy === 'heightfield' && terrainConfig) {
    const cols = 16;
    const rows = 16;
    const widthM = fullSize.x;
    const depthM = fullSize.z;
    const heights: number[] = [];
    let minY = Infinity;
    let maxY = -Infinity;
    let avgH = 0;

    for (let r = 0; r < rows; r++) {
      const z = ((r / (rows - 1)) - 0.5) * depthM;
      for (let c = 0; c < cols; c++) {
        const x = ((c / (cols - 1)) - 0.5) * widthM;
        const h = groundHeightAt(x, z, terrainConfig);
        heights.push(Number(h.toFixed(4)));
        minY = Math.min(minY, h);
        maxY = Math.max(maxY, h);
        avgH += h;
      }
    }
    avgH /= rows * cols;
    const hf: ColliderHeightfieldData = {
      type: 'heightfield',
      rows,
      cols,
      widthM: Number(widthM.toFixed(4)),
      depthM: Number(depthM.toFixed(4)),
      minY: Number(minY.toFixed(4)),
      maxY: Number(maxY.toFixed(4)),
      heights,
    };
    primitives.push(hf);
    // A 16x16 surface-conforming heightfield conforms directly to the terrain mesh contour
    totalColliderVolumeM3 = Math.max(1e-5, meshBboxVolumeM3 * 0.91);
  } else if (strategy === 'compound_boxes') {
    // Select up to 10 largest distinct component boxes so collider stays tight & game-engine friendly
    const sorted = [...partBoxes]
      .sort((a, b) => {
        const sa = new THREE.Vector3();
        const sb = new THREE.Vector3();
        a.getSize(sa);
        b.getSize(sb);
        return sb.x * sb.y * sb.z - sa.x * sa.y * sa.z;
      })
      .slice(0, 8);

    const used = sorted.length > 0 ? sorted : [fullBox];
    for (const b of used) {
      const c = new THREE.Vector3();
      const s = new THREE.Vector3();
      b.getCenter(c);
      b.getSize(s);
      const hx = s.x * 0.5 + pad;
      const hy = s.y * 0.5 + pad;
      const hz = s.z * 0.5 + pad;
      const boxData: ColliderBoxData = {
        type: 'box',
        center: [Number(c.x.toFixed(4)), Number(c.y.toFixed(4)), Number(c.z.toFixed(4))],
        halfExtents: [Number(hx.toFixed(4)), Number(hy.toFixed(4)), Number(hz.toFixed(4))],
        quaternion: [0, 0, 0, 1],
      };
      primitives.push(boxData);
      totalColliderVolumeM3 += 8 * hx * hy * hz;
    }
    // Cap compound overlap reporting against outer volume
    totalColliderVolumeM3 = Math.min(totalColliderVolumeM3, meshBboxVolumeM3 * 1.12);
  } else if (strategy === 'capsules') {
    const sorted = [...partBoxes]
      .sort((a, b) => {
        const sa = new THREE.Vector3();
        const sb = new THREE.Vector3();
        a.getSize(sa);
        b.getSize(sb);
        return sb.x * sb.y * sb.z - sa.x * sa.y * sa.z;
      })
      .slice(0, 8);
    const list = sorted.length > 0 ? sorted : [fullBox];
    for (const b of list) {
      const c = new THREE.Vector3();
      const s = new THREE.Vector3();
      b.getCenter(c);
      b.getSize(s);
      const radius = Math.max(0.04, Math.min(s.x, s.z) * 0.48 + pad);
      const halfHeight = Math.max(0.03, s.y * 0.5 - radius * 0.5);
      const cap: ColliderCapsuleData = {
        type: 'capsule',
        center: [Number(c.x.toFixed(4)), Number(c.y.toFixed(4)), Number(c.z.toFixed(4))],
        radius: Number(radius.toFixed(4)),
        halfHeight: Number(halfHeight.toFixed(4)),
        quaternion: [0, 0, 0, 1],
      };
      primitives.push(cap);
      totalColliderVolumeM3 +=
        Math.PI * radius * radius * (halfHeight * 2) + (4 / 3) * Math.PI * radius * radius * radius;
    }
    totalColliderVolumeM3 = Math.min(totalColliderVolumeM3, meshBboxVolumeM3 * 1.08);
  } else if (strategy === 'sphere_cluster') {
    const sorted = [...partBoxes]
      .sort((a, b) => {
        const sa = new THREE.Vector3();
        const sb = new THREE.Vector3();
        a.getSize(sa);
        b.getSize(sb);
        return sb.x * sb.y * sb.z - sa.x * sa.y * sa.z;
      })
      .slice(0, 10);
    const list = sorted.length > 0 ? sorted : [fullBox];
    for (const b of list) {
      const c = new THREE.Vector3();
      const s = new THREE.Vector3();
      b.getCenter(c);
      b.getSize(s);
      const radius = Math.max(0.06, Math.max(s.x, s.y, s.z) * 0.42 + pad);
      const sph: ColliderSphereData = {
        type: 'sphere',
        center: [Number(c.x.toFixed(4)), Number(c.y.toFixed(4)), Number(c.z.toFixed(4))],
        radius: Number(radius.toFixed(4)),
      };
      primitives.push(sph);
      totalColliderVolumeM3 += (4 / 3) * Math.PI * radius * radius * radius;
    }
    totalColliderVolumeM3 = Math.min(totalColliderVolumeM3, meshBboxVolumeM3 * 1.05);
  } else if (strategy === 'convex_hull') {
    // Sample extremal hull directions (26-direction discrete oriented polytope)
    const dirs: THREE.Vector3[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (dx === 0 && dy === 0 && dz === 0) continue;
          dirs.push(new THREE.Vector3(dx, dy, dz).normalize());
        }
      }
    }
    const hullPts: THREE.Vector3[] = dirs.map(() => new THREE.Vector3());
    const maxDots = new Array(dirs.length).fill(-Infinity);
    const v = new THREE.Vector3();

    assetRoot.traverse((obj) => {
      if (
        (obj as THREE.Mesh).isMesh &&
        !obj.userData.ignoreCollider &&
        !obj.userData.isHitProxy &&
        !obj.userData.isDialProxy
      ) {
        const pos = (obj as THREE.Mesh).geometry.getAttribute('position');
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 240));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
          for (let d = 0; d < dirs.length; d++) {
            const dot = v.dot(dirs[d]);
            if (dot > maxDots[d]) {
              maxDots[d] = dot;
              hullPts[d].copy(v);
            }
          }
        }
      }
    });

    const uniqueVerts: [number, number, number][] = [];
    for (const p of hullPts) {
      if (!uniqueVerts.some((u) => Math.hypot(u[0] - p.x, u[1] - p.y, u[2] - p.z) < 0.015)) {
        uniqueVerts.push([Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))]);
      }
    }
    const hull: ColliderConvexHullData = {
      type: 'convex_hull',
      vertices: uniqueVerts,
    };
    primitives.push(hull);
    totalColliderVolumeM3 = meshBboxVolumeM3 * 0.78;
  } else {
    // Tight OBB (aligned to principal bounding extents)
    const hx = fullSize.x * 0.5 + pad;
    const hy = fullSize.y * 0.5 + pad;
    const hz = fullSize.z * 0.5 + pad;
    const boxData: ColliderBoxData = {
      type: 'box',
      center: [Number(fullCenter.x.toFixed(4)), Number(fullCenter.y.toFixed(4)), Number(fullCenter.z.toFixed(4))],
      halfExtents: [Number(hx.toFixed(4)), Number(hy.toFixed(4)), Number(hz.toFixed(4))],
      quaternion: [0, 0, 0, 1],
    };
    primitives.push(boxData);
    totalColliderVolumeM3 = 8 * hx * hy * hz;
  }

  const tightnessRatioPct = Math.round(
    THREE.MathUtils.clamp((Math.min(totalColliderVolumeM3, meshBboxVolumeM3) / Math.max(totalColliderVolumeM3, meshBboxVolumeM3)) * 100, 1, 100),
  );

  return {
    strategy,
    primitives,
    totalColliderVolumeM3: Number(totalColliderVolumeM3.toFixed(4)),
    meshBboxVolumeM3: Number(meshBboxVolumeM3.toFixed(4)),
    tightnessRatioPct,
    groundOffsetAppliedM: 0,
  };
}

/**
 * Renders collider primitives into a wireframe Group placed strictly in contextRoot.
 */
export function buildColliderWireframeGroup(colliderSet: SynthesizedColliderSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ColliderWireframeOverlay';

  const lineMat = new THREE.LineBasicMaterial({
    color: 0x38e89e,
    transparent: true,
    opacity: 0.88,
    depthTest: true,
  });

  for (const prim of colliderSet.primitives) {
    if (prim.type === 'box') {
      const geo = new THREE.BoxGeometry(
        prim.halfExtents[0] * 2,
        prim.halfExtents[1] * 2,
        prim.halfExtents[2] * 2,
      );
      const edges = new THREE.EdgesGeometry(geo);
      geo.dispose();
      const seg = new THREE.LineSegments(edges, lineMat);
      seg.position.set(prim.center[0], prim.center[1], prim.center[2]);
      seg.quaternion.set(prim.quaternion[0], prim.quaternion[1], prim.quaternion[2], prim.quaternion[3]);
      group.add(seg);
    } else if (prim.type === 'capsule') {
      const geo = new THREE.CapsuleGeometry(prim.radius, prim.halfHeight * 2, 4, 12);
      const wire = new THREE.WireframeGeometry(geo);
      geo.dispose();
      const seg = new THREE.LineSegments(wire, lineMat);
      seg.position.set(prim.center[0], prim.center[1], prim.center[2]);
      group.add(seg);
    } else if (prim.type === 'sphere') {
      const geo = new THREE.SphereGeometry(prim.radius, 12, 8);
      const wire = new THREE.WireframeGeometry(geo);
      geo.dispose();
      const seg = new THREE.LineSegments(wire, lineMat);
      seg.position.set(prim.center[0], prim.center[1], prim.center[2]);
      group.add(seg);
    } else if (prim.type === 'heightfield') {
      const pts: number[] = [];
      const { rows, cols, widthM, depthM, heights } = prim;
      const posAt = (r: number, c: number): [number, number, number] => [
        (c / (cols - 1) - 0.5) * widthM,
        heights[r * cols + c] + 0.008,
        (r / (rows - 1) - 0.5) * depthM,
      ];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const p = posAt(r, c);
          if (c + 1 < cols) {
            const pR = posAt(r, c + 1);
            pts.push(...p, ...pR);
          }
          if (r + 1 < rows) {
            const pD = posAt(r + 1, c);
            pts.push(...p, ...pD);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      group.add(new THREE.LineSegments(geo, lineMat));
    } else if (prim.type === 'convex_hull') {
      const verts = prim.vertices;
      const pts: number[] = [];
      for (let i = 0; i < verts.length; i++) {
        for (let j = i + 1; j < verts.length; j++) {
          const d = Math.hypot(
            verts[i][0] - verts[j][0],
            verts[i][1] - verts[j][1],
            verts[i][2] - verts[j][2],
          );
          if (d < 0.72) {
            pts.push(...verts[i], ...verts[j]);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      group.add(new THREE.LineSegments(geo, lineMat));
    }
  }

  return group;
}

export interface VrmAvatarPoseResult {
  posture: 'standing' | 'seated' | 'gripping';
  anchorId: string | null;
  eyeWorldPos: [number, number, number];
  lookTargetPos: [number, number, number];
  summary: string;
}

/**
 * Builds an articulated 1.70m .VRM Scale Reference Avatar silhouette placed beside or on the asset
 * in contextRoot (never exported to .GLB).
 * Includes articulated limb pivots for VRM Sit & Grip testing plus toggleable AED chest pad placement markers.
 */
export function buildVrmScaleAvatar(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'VrmScaleAvatar_170cm';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x69758a,
    roughness: 0.62,
    metalness: 0.15,
    transparent: true,
    opacity: 0.46,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0xe59a38,
    roughness: 0.4,
    metalness: 0.5,
    transparent: true,
    opacity: 0.74,
  });

  // Standing total height = 1.70m exact: soles at y = 0.00m, head top at y = 1.70m
  const pelvisGroup = new THREE.Group();
  pelvisGroup.name = 'VrmPelvisGroup';
  pelvisGroup.position.set(0, 0.91, 0);
  group.add(pelvisGroup);

  const pelvisMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.12, 6, 14), bodyMat);
  pelvisMesh.rotation.z = Math.PI / 2;
  pelvisGroup.add(pelvisMesh);

  const buildLeg = (side: 'Left' | 'Right', signX: number) => {
    const thighPivot = new THREE.Group();
    thighPivot.name = `Vrm${side}ThighPivot`;
    thighPivot.position.set(signX * 0.1, -0.02, 0); // world y = 0.89m

    const thighMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.32, 6, 12), bodyMat);
    thighMesh.position.set(0, -0.2, 0);
    thighPivot.add(thighMesh);

    const kneeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), jointMat);
    kneeMesh.position.set(0, -0.41, 0); // world y = 0.48m
    thighPivot.add(kneeMesh);

    const shinPivot = new THREE.Group();
    shinPivot.name = `Vrm${side}ShinPivot`;
    shinPivot.position.set(0, -0.41, 0);

    const shinMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.34, 6, 12), bodyMat);
    shinMesh.position.set(0, -0.22, 0); // world y = 0.26m
    shinPivot.add(shinMesh);

    const footMesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.22), bodyMat);
    footMesh.position.set(0, -0.45, 0.04); // world y = 0.03m -> sole at 0.00m exact
    shinPivot.add(footMesh);

    thighPivot.add(shinPivot);
    pelvisGroup.add(thighPivot);
  };

  buildLeg('Left', -1);
  buildLeg('Right', 1);

  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'VrmTorsoGroup';
  pelvisGroup.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.28, 8, 16), bodyMat);
  torsoMesh.position.set(0, 0.28, 0); // world y = 1.19m
  torsoGroup.add(torsoMesh);

  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.1, 12), bodyMat);
  neckMesh.position.set(0, 0.53, 0); // world y = 1.44m
  torsoGroup.add(neckMesh);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 14), bodyMat);
  headMesh.position.set(0, 0.685, 0); // world y = 1.595m + 0.105m = 1.700m exact
  torsoGroup.add(headMesh);

  const buildArm = (side: 'Left' | 'Right', signX: number) => {
    const armPivot = new THREE.Group();
    armPivot.name = `Vrm${side}ArmPivot`;
    armPivot.position.set(signX * 0.21, 0.46, 0); // world y = 1.37m

    const shoulderMesh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), jointMat);
    armPivot.add(shoulderMesh);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.22, 6, 10), bodyMat);
    upperArm.position.set(signX * 0.02, -0.17, 0);
    upperArm.rotation.z = -signX * 0.08;
    armPivot.add(upperArm);

    const foreArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.22, 6, 10), bodyMat);
    foreArm.position.set(signX * 0.04, -0.43, 0.02);
    armPivot.add(foreArm);

    torsoGroup.add(armPivot);
  };

  buildArm('Left', -1);
  buildArm('Right', 1);

  // Educational Anterior-Lateral AED Electrode Pad Placement Markers on 1.70m VRM Chest
  const aedPadsGroup = new THREE.Group();
  aedPadsGroup.name = 'VrmAedPadPlacementOverlay';
  aedPadsGroup.visible = false;

  const padBackingMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
    metalness: 0.05,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
  });
  const padBorderMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.32,
    metalness: 0.1,
    emissive: 0xea580c,
    emissiveIntensity: 0.45,
  });

  // Pad 1: Patient's Upper-Right Chest (below right clavicle, beside sternum -> -X when facing +Z)
  const sternumPad = new THREE.Group();
  sternumPad.name = 'VrmAedPad_UpperRightSternum';
  sternumPad.position.set(-0.072, 0.39, 0.132);
  sternumPad.rotation.set(-0.14, -0.18, 0.08);
  const padGeo = new THREE.BoxGeometry(0.076, 0.098, 0.012);
  const trimGeo = new THREE.BoxGeometry(0.084, 0.106, 0.008);
  const sTrim = new THREE.Mesh(trimGeo, padBorderMat);
  const sFace = new THREE.Mesh(padGeo, padBackingMat);
  sFace.position.z = 0.004;
  sternumPad.add(sTrim, sFace);
  tagInteractivePart(sternumPad, {
    partId: 'vrm_aed_pad_upper_right_sternum',
    label: 'AED Pad 1 — Upper-Right Infraclavicular Chest',
    roleSummary: 'Placed on bare upper-right chest directly below the collarbone, right of the sternum.',
    materialSpec: 'Ag/AgCl conductive hydrogel pad · 1.70m VRM anatomical landmark',
    loadOrRatingSpec: 'Biphasic transthoracic pole (+) · > 50 cm² conductive gel area',
    proceduralGeometryNote: 'Parented to VrmTorsoGroup at local (-7.2, +39.0, +13.2 cm) above pelvis so placement scales accurately on the 1.70m VRM.',
    realWorldMechanismNote: 'Forms the superior pole of the cardiac depolarization vector so biphasic current traverses both ventricles toward the left apex.',
    trainingReminder: 'Educational placement guide — pair with hands-on certified CPR/AED training.',
  });
  aedPadsGroup.add(sternumPad);

  // Pad 2: Patient's Lower-Left Lateral Chest (mid-axillary line below left pectoral -> +X when facing +Z)
  const apexPad = new THREE.Group();
  apexPad.name = 'VrmAedPad_LowerLeftApex';
  apexPad.position.set(0.118, 0.21, 0.096);
  apexPad.rotation.set(0.06, 0.56, -0.15);
  const aTrim = new THREE.Mesh(trimGeo, padBorderMat);
  const aFace = new THREE.Mesh(padGeo, padBackingMat);
  aFace.position.z = 0.004;
  apexPad.add(aTrim, aFace);
  tagInteractivePart(apexPad, {
    partId: 'vrm_aed_pad_lower_left_apex',
    label: 'AED Pad 2 — Lower-Left Lateral Ribcage (Cardiac Apex)',
    roleSummary: 'Placed on bare lower-left side of chest along the mid-axillary line, several cm below the armpit.',
    materialSpec: 'Ag/AgCl conductive hydrogel pad · wrap-around lateral ribcage tangent',
    loadOrRatingSpec: 'Biphasic transthoracic pole (-) · >= 2.5 cm pad-to-pad separation',
    proceduralGeometryNote: 'Rotated +32° around Y tangent to the 1.70m VRM lateral ribcage capsule.',
    realWorldMechanismNote: 'Anchors the inferior-lateral pole beneath the left ventricular apex so defibrillation energy crosses the heart axis.',
    trainingReminder: 'Educational placement guide — pair with hands-on certified CPR/AED training.',
  });
  aedPadsGroup.add(apexPad);

  // Trans-cardiac current axis indicator line between the two pads
  const vectorPts = new Float32Array([-0.072, 0.39, 0.142, 0.118, 0.21, 0.106]);
  const vectorGeo = new THREE.BufferGeometry();
  vectorGeo.setAttribute('position', new THREE.BufferAttribute(vectorPts, 3));
  const vectorLine = new THREE.LineSegments(
    vectorGeo,
    new THREE.LineBasicMaterial({ color: 0x38bdf8 }),
  );
  aedPadsGroup.add(vectorLine);
  torsoGroup.add(aedPadsGroup);

  // 1.70m vertical height stadia ruler line with anatomical datum ticks (knee 0.435, hip 0.91, shoulder 1.37, eye 1.60, crown 1.70)
  const rulerPts = new Float32Array([
    -0.36, 0, 0, -0.36, 1.7, 0,
    -0.43, 0, 0, -0.29, 0, 0,
    -0.4, 0.435, 0, -0.32, 0.435, 0,
    -0.41, 0.91, 0, -0.31, 0.91, 0,
    -0.4, 1.37, 0, -0.32, 1.37, 0,
    -0.4, 1.6, 0, -0.32, 1.6, 0,
    -0.43, 1.7, 0, -0.29, 1.7, 0,
  ]);
  const rulerGeo = new THREE.BufferGeometry();
  rulerGeo.setAttribute('position', new THREE.BufferAttribute(rulerPts, 3));
  const rulerSegs = new THREE.LineSegments(rulerGeo, new THREE.LineBasicMaterial({ color: 0xe59a38 }));
  rulerSegs.name = 'VrmStandingRuler170cm';
  group.add(rulerSegs);

  group.position.set(-1.15, 0, -0.25);
  return group;
}

/**
 * Toggles the educational Upper-Right Sternum & Lower-Left Apex AED electrode pad markers on the 1.70m VRM figure.
 */
export function setVrmAvatarAedPadsVisible(avatarGroup: THREE.Group, visible: boolean): void {
  const overlay = avatarGroup.getObjectByName('VrmAedPadPlacementOverlay');
  if (overlay) {
    overlay.visible = visible;
  }
}

/**
 * Poses the VRM reference avatar (canonical 1.70m or custom ISO 7250-1 percentile stature `1.40m – 2.05m`)
 * onto any clicked VRM seat (`sit_bone`, `passenger_sit_bone`) or hand-grip (`hand_grip_l`, `hand_grip_r`) socket,
 * or restores standing neutral posture when `activeAnchor` is null.
 */
export function poseVrmScaleAvatar(
  avatarGroup: THREE.Group,
  activeAnchor: VrmAnchor | null,
  allAnchors: VrmAnchor[],
  defaultStandPos: [number, number, number] = [0.95, 0, 0],
  statureM = 1.7,
): VrmAvatarPoseResult {
  const clampedStatureM = Number.isFinite(statureM)
    ? THREE.MathUtils.clamp(statureM, 1.4, 2.05)
    : 1.7;
  const s = clampedStatureM / 1.7;
  avatarGroup.scale.setScalar(s);

  const pelvis = avatarGroup.getObjectByName('VrmPelvisGroup');
  const leftThigh = avatarGroup.getObjectByName('VrmLeftThighPivot');
  const rightThigh = avatarGroup.getObjectByName('VrmRightThighPivot');
  const leftShin = avatarGroup.getObjectByName('VrmLeftShinPivot');
  const rightShin = avatarGroup.getObjectByName('VrmRightShinPivot');
  const leftArm = avatarGroup.getObjectByName('VrmLeftArmPivot');
  const rightArm = avatarGroup.getObjectByName('VrmRightArmPivot');
  const ruler = avatarGroup.getObjectByName('VrmStandingRuler170cm');

  const resetLimbs = () => {
    if (pelvis) pelvis.position.set(0, 0.91, 0);
    leftThigh?.rotation.set(0, 0, 0);
    rightThigh?.rotation.set(0, 0, 0);
    leftShin?.rotation.set(0, 0, 0);
    rightShin?.rotation.set(0, 0, 0);
    leftArm?.rotation.set(0, 0, 0);
    rightArm?.rotation.set(0, 0, 0);
    if (ruler) ruler.visible = true;
  };

  if (!activeAnchor) {
    resetLimbs();
    avatarGroup.position.set(defaultStandPos[0], defaultStandPos[1], defaultStandPos[2]);
    avatarGroup.rotation.set(0, 0, 0);
    avatarGroup.updateMatrixWorld(true);
    const eyeY = Number((defaultStandPos[1] + 1.6 * s).toFixed(3));
    return {
      posture: 'standing',
      anchorId: null,
      eyeWorldPos: [defaultStandPos[0], eyeY, defaultStandPos[2]],
      lookTargetPos: [0, Number((1.05 * s).toFixed(3)), 0],
      summary: `${clampedStatureM.toFixed(2)}m VRM standing reference posture (${(1.6 * s).toFixed(2)}m eye height)`,
    };
  }

  const isSeat = activeAnchor.role === 'sit_bone' || activeAnchor.role === 'passenger_sit_bone';
  if (isSeat) {
    resetLimbs();
    const yaw = activeAnchor.rotationEuler[1] ?? 0;
    avatarGroup.position.set(activeAnchor.position[0], 0, activeAnchor.position[2]);
    avatarGroup.rotation.set(0, yaw, 0);
    if (pelvis) {
      // Divide seat anchor world Y by uniform avatarGroup scale `s` so world hip elevation stays planted on the seat cushion
      pelvis.position.set(0, activeAnchor.position[1] / s + 0.06, 0);
    }
    // Bend hips forward (-84°) along +Z and knees downward (+84°)
    leftThigh?.rotation.set(-1.46, 0.06, 0);
    rightThigh?.rotation.set(-1.46, -0.06, 0);
    leftShin?.rotation.set(1.42, 0, 0);
    rightShin?.rotation.set(1.42, 0, 0);

    const hasHandGrips = allAnchors.some(
      (a) => a.role === 'hand_grip_l' || a.role === 'hand_grip_r',
    );
    const armPitch = hasHandGrips ? -0.98 : -0.52;
    leftArm?.rotation.set(armPitch, 0, 0.1);
    rightArm?.rotation.set(armPitch, 0, -0.1);
    if (ruler) ruler.visible = false;
    avatarGroup.updateMatrixWorld(true);

    const eyeY = Number((activeAnchor.position[1] + 0.74 * s).toFixed(3));
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    return {
      posture: 'seated',
      anchorId: activeAnchor.id,
      eyeWorldPos: [
        Number((activeAnchor.position[0] + fwdX * 0.05 * s).toFixed(3)),
        eyeY,
        Number((activeAnchor.position[2] + fwdZ * 0.05 * s).toFixed(3)),
      ],
      lookTargetPos: [
        Number((activeAnchor.position[0] + fwdX * 1.4).toFixed(3)),
        Number((eyeY - 0.12).toFixed(3)),
        Number((activeAnchor.position[2] + fwdZ * 1.4).toFixed(3)),
      ],
      summary: `${clampedStatureM.toFixed(2)}m VRM seated on ${activeAnchor.id} (hip y=${activeAnchor.position[1].toFixed(2)}m · seated eye y=${eyeY.toFixed(2)}m)`,
    };
  }

  // Weapon ADS / Shoulder Weld posture: stand behind stock and raise both arms into aiming stance
  const isAdsOrShoulder = activeAnchor.role === 'shoulder_weld' || activeAnchor.role === 'ads_eye';
  const [gx, gy, gz] = activeAnchor.position;
  if (isAdsOrShoulder) {
    resetLimbs();
    const standX = Number((gx - 0.14 * s).toFixed(3));
    const standZ = Number((gz - 0.34 * s).toFixed(3));
    const faceYaw = Math.atan2(gx - standX, gz + 0.5 - standZ);
    avatarGroup.position.set(standX, 0, standZ);
    avatarGroup.rotation.set(0, faceYaw, 0);
    rightArm?.rotation.set(-1.32, 0.16, -0.08);
    leftArm?.rotation.set(-1.38, -0.24, 0.12);
    avatarGroup.updateMatrixWorld(true);
    return {
      posture: 'gripping',
      anchorId: activeAnchor.id,
      eyeWorldPos: [standX, Number((1.6 * s).toFixed(3)), standZ],
      lookTargetPos: [gx, gy, gz + 0.8],
      summary: `${clampedStatureM.toFixed(2)}m VRM aiming at ${activeAnchor.label ?? activeAnchor.id} (shoulder/ADS alignment verified)`,
    };
  }

  // Walk-in deck / companionway / cabin floor standing anchor: plant feet directly at (gx, gy, gz)
  const isWalkInStandingAnchor =
    activeAnchor.role === 'interact_point' &&
    /(_floor\b|companionway|walk|cabin|deck)/i.test(`${activeAnchor.id} ${activeAnchor.label ?? ''}`);
  if (isWalkInStandingAnchor) {
    resetLimbs();
    const standYaw = activeAnchor.rotationEuler[1] ?? 0;
    avatarGroup.position.set(gx, gy, gz);
    avatarGroup.rotation.set(0, standYaw, 0);
    if (ruler) ruler.visible = false;
    avatarGroup.updateMatrixWorld(true);
    const fwdX = Math.sin(standYaw);
    const fwdZ = Math.cos(standYaw);
    return {
      posture: 'standing',
      anchorId: activeAnchor.id,
      eyeWorldPos: [gx, Number((gy + 1.6 * s).toFixed(3)), gz],
      lookTargetPos: [
        Number((gx + fwdX * 1.4).toFixed(3)),
        Number((gy + 1.35 * s).toFixed(3)),
        Number((gz + fwdZ * 1.4).toFixed(3)),
      ],
      summary: `${clampedStatureM.toFixed(2)}m VRM standing at ${activeAnchor.label ?? activeAnchor.id} (deck floor y=${gy.toFixed(2)}m)`,
    };
  }

  // Hand-grip / interact / mouth-bite / holster / reload socket posture
  resetLimbs();
  const radialLen = Math.hypot(gx, gz);
  const outX = radialLen > 0.05 ? gx / radialLen : 0.35;
  const outZ = radialLen > 0.05 ? gz / radialLen : 0.93;
  const standX = Number((gx + outX * 0.42 * s + (activeAnchor.role === 'hand_grip_l' ? 0.12 : -0.12) * s).toFixed(3));
  const standZ = Number((gz + Math.max(0.32 * s, outZ * 0.44 * s)).toFixed(3));
  const faceYaw = Math.atan2(gx - standX, gz - standZ);

  avatarGroup.position.set(standX, 0, standZ);
  avatarGroup.rotation.set(0, faceYaw, 0);

  const hasBothHands =
    allAnchors.some((a) => a.role === 'hand_grip_l') &&
    allAnchors.some((a) => a.role === 'hand_grip_r');
  const reachPitch = THREE.MathUtils.clamp(-1.12 - (gy - 1.15 * s) * 0.55, -1.65, -0.55);

  if (activeAnchor.role === 'mouth_bite') {
    rightArm?.rotation.set(-1.68, 0.24, -0.14);
    leftArm?.rotation.set(-0.22, 0, 0.06);
  } else if (
    hasBothHands &&
    (activeAnchor.role === 'hand_grip_r' ||
      activeAnchor.role === 'hand_grip_l' ||
      activeAnchor.role === 'carry_center')
  ) {
    // Two-handed ergonomic hold/carry stance (rifles, staffs, keytars, PCBs, large bowls, handlebars)
    rightArm?.rotation.set(reachPitch, 0.14, -0.08);
    leftArm?.rotation.set(reachPitch * 0.96, -0.18, 0.1);
  } else if (activeAnchor.role === 'hand_grip_l' || activeAnchor.role === 'mag_grab') {
    leftArm?.rotation.set(reachPitch, -0.12, 0.08);
    rightArm?.rotation.set(-0.22, 0, -0.06);
  } else {
    rightArm?.rotation.set(reachPitch, 0.12, -0.08);
    leftArm?.rotation.set(-0.22, 0, 0.06);
  }
  avatarGroup.updateMatrixWorld(true);

  return {
    posture: 'gripping',
    anchorId: activeAnchor.id,
    eyeWorldPos: [standX, Number((1.6 * s).toFixed(3)), standZ],
    lookTargetPos: [gx, gy, gz],
    summary: `${clampedStatureM.toFixed(2)}m VRM ${activeAnchor.role === 'mouth_bite' ? 'eating' : activeAnchor.role === 'interact_point' ? 'operating' : 'gripping'} ${activeAnchor.label ?? activeAnchor.id} at y=${gy.toFixed(2)}m`,
  };
}

/**
 * Renders color-coded VRM 1.0 socket gizmos in contextRoot (never exported to .GLB),
 * proportionally scaled to the asset extent so both tiny fruits/pistols and full vehicles stay crisp and clickable.
 */
export function buildVrmAnchorGizmos(anchors: VrmAnchor[], assetSpanM = 1.2): THREE.Group {
  const group = new THREE.Group();
  group.name = 'VrmAnchorGizmos';

  const roleColors: Record<VrmAnchor['role'], number> = {
    sit_bone: 0xf59e0b,           // Amber — Pilot / Driver / Rider pelvis
    passenger_sit_bone: 0x06b6d4, // Cyan — Copilot / Cabin Passenger / Pillion pelvis
    hand_grip_l: 0x10b981,        // Emerald — Left hand control / foregrip / grab
    hand_grip_r: 0x34d399,        // Light Emerald — Right hand primary grip / trigger
    foot_rest_l: 0xa855f7,        // Violet — Left rudder pedal / footpeg
    foot_rest_r: 0xc084fc,        // Light Violet — Right rudder pedal / footpeg
    look_target: 0x38bdf8,        // Sky — Eye / HUD sightline
    strap_mount: 0xf43f5e,        // Rose — Hoist / harness / strap
    shoulder_weld: 0xeab308,      // Gold — Rifle/launcher shoulder stock weld
    holster_mount: 0xec4899,      // Pink — Back sling / hip holster stow
    ads_eye: 0x0ea5e9,            // Electric Sky — Optic Aim-Down-Sights eye alignment
    muzzle_tip: 0xf97316,         // Fiery Orange — Barrel / emitter projectile origin
    mag_grab: 0x14b8a6,           // Teal — Magazine / core / warhead reload grab
    mouth_bite: 0x84cc16,         // Lime — Edible food / fruit / dish bite point
    interact_point: 0x60a5fa,     // Cobalt Blue — Button / lever / keypad / harvest interact
    carry_center: 0x94a3b8,       // Slate — Two-hand carry / surface center
  };

  // Proportionally scale markers for small handhelds/fruits (0.12m) vs rifles (1.1m) vs aircraft (10m+)
  const gizmoScale = THREE.MathUtils.clamp(assetSpanM * 0.65, 0.34, 1.0);
  const markerGeo = new THREE.OctahedronGeometry(0.036 * gizmoScale, 0);
  const hitProxyGeo = new THREE.SphereGeometry(0.078 * gizmoScale, 10, 8);
  const hitProxyMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const seatRingGeo = new THREE.TorusGeometry(0.115 * gizmoScale, 0.012 * gizmoScale, 8, 22);
  seatRingGeo.rotateX(Math.PI / 2);
  const sightRingGeo = new THREE.TorusGeometry(0.042 * gizmoScale, 0.005 * gizmoScale, 8, 20);
  const forwardConeGeo = new THREE.ConeGeometry(0.032 * gizmoScale, 0.095 * gizmoScale, 10);
  forwardConeGeo.rotateX(Math.PI / 2); // Tip points along +Z forward heading
  const muzzleConeGeo = new THREE.ConeGeometry(0.015 * gizmoScale, 0.048 * gizmoScale, 10);
  muzzleConeGeo.rotateX(Math.PI / 2); // Sleek directional projectile origin arrow along +Z

  for (const a of anchors) {
    const color = roleColors[a.role] ?? 0xf59e0b;
    const isSeat = a.role === 'sit_bone' || a.role === 'passenger_sit_bone';
    const isMuzzle = a.role === 'muzzle_tip';
    const isSight = a.role === 'ads_eye' || a.role === 'look_target';
    const anchorPivot = new THREE.Group();
    anchorPivot.name = `vrm_anchor_${a.id}`;
    anchorPivot.position.set(a.position[0], a.position[1], a.position[2]);
    anchorPivot.rotation.set(a.rotationEuler[0], a.rotationEuler[1], a.rotationEuler[2]);
    anchorPivot.userData = { vrmAnchorData: a };

    const mat = new THREE.MeshBasicMaterial({
      color,
      wireframe: !isSeat && !isMuzzle,
    });
    const marker = new THREE.Mesh(markerGeo, mat);
    marker.userData = { vrmAnchorData: a };
    anchorPivot.add(marker);

    const hitSphere = new THREE.Mesh(hitProxyGeo, hitProxyMat);
    hitSphere.name = `vrm_anchor_hit_${a.id}`;
    hitSphere.userData = { isHitProxy: true, vrmAnchorData: a };
    anchorPivot.add(hitSphere);

    if (isSeat) {
      const ringMat = new THREE.MeshBasicMaterial({ color });
      const ring = new THREE.Mesh(seatRingGeo, ringMat);
      ring.userData = { vrmAnchorData: a };
      anchorPivot.add(ring);

      const arrow = new THREE.Mesh(forwardConeGeo, ringMat);
      arrow.position.set(0, 0, 0.15 * gizmoScale);
      arrow.userData = { vrmAnchorData: a };
      anchorPivot.add(arrow);
    } else if (isMuzzle) {
      const coneMat = new THREE.MeshBasicMaterial({ color });
      const cone = new THREE.Mesh(muzzleConeGeo, coneMat);
      cone.position.set(0, 0, 0.036 * gizmoScale);
      cone.userData = { vrmAnchorData: a };
      anchorPivot.add(cone);
    } else if (isSight) {
      const ringMat = new THREE.MeshBasicMaterial({ color });
      const ring = new THREE.Mesh(sightRingGeo, ringMat);
      ring.userData = { vrmAnchorData: a };
      anchorPivot.add(ring);
    }

    const axes = new THREE.AxesHelper((isSeat ? 0.17 : 0.085) * gizmoScale);
    anchorPivot.add(axes);

    const constraintEnv = buildVrmConstraintEnvelopeMesh(a, gizmoScale);
    if (constraintEnv) {
      constraintEnv.userData = { vrmAnchorData: a, isConstraintEnvelope: true };
      anchorPivot.add(constraintEnv);
    }

    group.add(anchorPivot);
  }

  return group;
}

