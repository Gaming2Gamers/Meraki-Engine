import * as THREE from 'three';
import {
  alignObjectBetweenPoints,
  creatureTestFloorHeightAt,
  solveThreeBoneIK,
} from '../utils/geometryMath';
import { VrmAnchor } from '../types/recipe';
import { FamilyGeneratorFn } from './types';

interface LegRig {
  side: -1 | 1;
  pairIndex: number;
  phaseOffset: number;
  localRoot: THREE.Vector3;
  restFootOffset: THREE.Vector3;
  coxaMesh: THREE.Mesh;
  femurMesh: THREE.Mesh;
  tibiaMesh: THREE.Mesh;
  hipJoint: THREE.Mesh;
  kneeJoint: THREE.Mesh;
  footPad: THREE.Mesh;
  lenCoxa: number;
  lenFemur: number;
  lenTibia: number;
}

/**
 * Family 4: Procedural Creatures & Analytical IK
 * Modular 4/6/8-legged biomechanical recon walkers using exact 3-bone analytical
 * law-of-cosines IK, phase-offset tripod/trot gait oscillators, and live
 * groundHeightAt(x, z) foot-stepping over sculpted test terrain bumps.
 */
export const generateCreatureIk: FamilyGeneratorFn = (recipe, materials) => {
  const root = new THREE.Group();
  root.name = 'Creature_AnalyticalIK_Asset';

  const g = recipe.geometryParams;
  const legPairs = Math.max(2, Math.min(4, Math.round(g.legPairs ?? 3)));
  const bodyLength = g.bodyLength ?? 0.62;
  const stanceRadius = g.stanceRadius ?? 0.58;
  const bodyHeight = g.bodyHeight ?? 0.42;
  const gaitSpeed = g.gaitSpeed ?? 1.5;
  const stepHeight = g.stepHeight ?? 0.09;

  const disposables: Array<{ dispose: () => void }> = [];

  // Circular sculpted stepping test-bump disc underneath so IK foot-stepping over uneven ground is clean & sleek
  const padRadius = stanceRadius * 1.18;
  const padGeo = new THREE.CircleGeometry(padRadius, 40);
  padGeo.rotateX(-Math.PI / 2);
  // Add subtle concentric inner ring vertices via Polar Cylinder top surface
  const discGeo = new THREE.CylinderGeometry(padRadius, padRadius * 1.03, 0.012, 40, 1);
  const discPos = discGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < discPos.count; i++) {
    const x = discPos.getX(i);
    const y = discPos.getY(i);
    const z = discPos.getZ(i);
    if (y > 0) {
      const r = Math.hypot(x, z) / padRadius;
      const fade = Math.max(0, 1 - r * r);
      const h = creatureTestFloorHeightAt(x, z) * fade;
      discPos.setY(i, 0.006 + h);
    } else {
      discPos.setY(i, 0);
    }
  }
  discGeo.computeVertexNormals();
  padGeo.dispose();
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x262b35,
    roughness: 0.78,
    metalness: 0.22,
  });
  disposables.push(discGeo, padMat);
  const testPad = new THREE.Mesh(discGeo, padMat);
  testPad.name = 'IK_TestTerrainBumpPad';
  testPad.receiveShadow = true;
  root.add(testPad);

  // --- Articulated Thorax Chassis Group ---
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'Creature_ThoraxChassis';
  bodyGroup.position.set(0, bodyHeight, 0);
  root.add(bodyGroup);

  const thoraxW = bodyLength * 0.48;
  const thoraxH = bodyLength * 0.24;

  // Main sculpted carapace shell
  const hullGeo = new THREE.CapsuleGeometry(thoraxW * 0.5, bodyLength * 0.55, 8, 18);
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.scale(1.0, thoraxH / (thoraxW * 0.5), 1.0);
  disposables.push(hullGeo);
  const hullMesh = new THREE.Mesh(hullGeo, materials.primary);
  hullMesh.name = 'Creature_CarapaceHull';
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // Dorsal spine ridge & battery saddle pack
  const spineGeo = new THREE.BoxGeometry(thoraxW * 0.52, thoraxH * 0.65, bodyLength * 0.62);
  disposables.push(spineGeo);
  const spineMesh = new THREE.Mesh(spineGeo, materials.secondary);
  spineMesh.name = 'Creature_DorsalSaddle';
  spineMesh.position.set(0, thoraxH * 0.52, -bodyLength * 0.04);
  spineMesh.castShadow = true;
  bodyGroup.add(spineMesh);

  // Forward optical sensor head + glowing scanning visor
  const headGeo = new THREE.CylinderGeometry(thoraxW * 0.3, thoraxW * 0.36, bodyLength * 0.24, 16);
  headGeo.rotateX(Math.PI / 2);
  const visorGeo = new THREE.CylinderGeometry(thoraxW * 0.22, thoraxW * 0.22, 0.025, 16);
  visorGeo.rotateX(Math.PI / 2);
  const eyeRingGeo = new THREE.TorusGeometry(thoraxW * 0.24, 0.012, 10, 22);
  disposables.push(headGeo, visorGeo, eyeRingGeo);

  const headMesh = new THREE.Mesh(headGeo, materials.secondary);
  headMesh.name = 'Creature_SensorHead';
  headMesh.position.set(0, thoraxH * 0.1, bodyLength * 0.46);
  headMesh.castShadow = true;
  const visor = new THREE.Mesh(visorGeo, materials.emissive);
  visor.position.set(0, thoraxH * 0.1, bodyLength * 0.58);
  const eyeRing = new THREE.Mesh(eyeRingGeo, materials.accent);
  eyeRing.position.set(0, thoraxH * 0.1, bodyLength * 0.57);
  bodyGroup.add(headMesh, visor, eyeRing);

  // Twin rear cooling fins / antenna masts
  const mastGeo = new THREE.CylinderGeometry(0.008, 0.012, bodyLength * 0.34, 10);
  disposables.push(mastGeo);
  [-1, 1].forEach((side) => {
    const mast = new THREE.Mesh(mastGeo, materials.accent);
    mast.position.set(side * thoraxW * 0.34, thoraxH * 0.9, -bodyLength * 0.26);
    mast.rotation.x = -0.28;
    mast.rotation.z = -side * 0.16;
    bodyGroup.add(mast);
  });

  // --- Procedural 3-Bone Analytical IK Legs ---
  const lenCoxa = stanceRadius * 0.24;
  const lenFemur = stanceRadius * 0.56;
  const lenTibia = stanceRadius * 0.72;

  const coxaGeo = new THREE.CylinderGeometry(0.026, 0.024, lenCoxa, 12);
  const femurGeo = new THREE.CylinderGeometry(0.024, 0.018, lenFemur, 12);
  const tibiaGeo = new THREE.CylinderGeometry(0.018, 0.009, lenTibia, 12);
  const jointGeo = new THREE.SphereGeometry(0.032, 12, 10);
  const footGeo = new THREE.CylinderGeometry(0.024, 0.034, 0.022, 12);
  disposables.push(coxaGeo, femurGeo, tibiaGeo, jointGeo, footGeo);

  const legs: LegRig[] = [];
  const upVec = new THREE.Vector3(0, 1, 0);

  for (let p = 0; p < legPairs; p++) {
    const frac = legPairs === 1 ? 0 : p / (legPairs - 1) - 0.5;
    const zAttach = frac * bodyLength * 0.72;
    const zFoot = frac * (bodyLength * 1.15);

    for (const side of [-1, 1] as const) {
      // Alternating tripod / trot phase offsets
      const phaseOffset = ((p + (side === 1 ? 1 : 0)) % 2) * Math.PI + p * 0.35;

      const coxaMesh = new THREE.Mesh(coxaGeo, materials.secondary);
      const femurMesh = new THREE.Mesh(femurGeo, materials.primary);
      const tibiaMesh = new THREE.Mesh(tibiaGeo, materials.secondary);
      const hipJoint = new THREE.Mesh(jointGeo, materials.accent);
      const kneeJoint = new THREE.Mesh(jointGeo, materials.accent);
      const footPad = new THREE.Mesh(footGeo, materials.accent);

      coxaMesh.castShadow = true;
      femurMesh.castShadow = true;
      tibiaMesh.castShadow = true;
      footPad.castShadow = true;

      root.add(coxaMesh, femurMesh, tibiaMesh, hipJoint, kneeJoint, footPad);

      legs.push({
        side,
        pairIndex: p,
        phaseOffset,
        localRoot: new THREE.Vector3(side * thoraxW * 0.45, -thoraxH * 0.08, zAttach),
        restFootOffset: new THREE.Vector3(side * stanceRadius, 0, zFoot),
        coxaMesh,
        femurMesh,
        tibiaMesh,
        hipJoint,
        kneeJoint,
        footPad,
        lenCoxa,
        lenFemur,
        lenTibia,
      });
    }
  }

  const rootWorld = new THREE.Vector3();
  const targetPos = new THREE.Vector3();

  const updateIkPose = (elapsed: number, explodeM: number) => {
    const bob = Math.sin(elapsed * gaitSpeed * 2.0) * 0.022;
    const pitch = Math.sin(elapsed * gaitSpeed) * 0.04;
    const roll = Math.cos(elapsed * gaitSpeed) * 0.035;

    bodyGroup.position.set(0, bodyHeight + bob + explodeM * 0.55, 0);
    bodyGroup.rotation.set(pitch, 0, roll);
    bodyGroup.updateMatrix();

    const strideAmp = gaitSpeed > 0.05 ? 0.13 : 0;

    for (const leg of legs) {
      rootWorld.copy(leg.localRoot).applyMatrix4(bodyGroup.matrix);
      rootWorld.x += leg.side * explodeM * 0.35;

      const phase = elapsed * gaitSpeed * Math.PI + leg.phaseOffset;
      const swing = Math.sin(phase);
      const lift = Math.max(0, Math.cos(phase)) * stepHeight * (gaitSpeed > 0.05 ? 1 : 0);

      const fx = leg.restFootOffset.x + leg.side * explodeM * 0.25;
      const fz = leg.restFootOffset.z + swing * strideAmp;
      const groundY = creatureTestFloorHeightAt(fx, fz);
      targetPos.set(fx, groundY + 0.011 + lift, fz);

      const { hip, knee, foot } = solveThreeBoneIK(
        rootWorld,
        targetPos,
        leg.lenCoxa,
        leg.lenFemur,
        leg.lenTibia,
        upVec,
      );

      alignObjectBetweenPoints(leg.coxaMesh, rootWorld, hip, upVec);
      alignObjectBetweenPoints(leg.femurMesh, hip, knee, upVec);
      alignObjectBetweenPoints(leg.tibiaMesh, knee, foot, upVec);

      leg.hipJoint.position.copy(hip);
      leg.kneeJoint.position.copy(knee);
      leg.footPad.position.set(foot.x, Math.max(0.011, foot.y), foot.z);
    }
  };

  // Initialize deterministic pose at t = 0 so grounding & audit immediately match
  updateIkPose(0, recipe.constructionTiers.explodeM);

  // Dynamic VRM Rider Rig mounted flush atop Creature_DorsalSaddle
  const saddleTopY = bodyHeight + thoraxH * 0.85;
  const saddleZ = -bodyLength * 0.04;
  const gripX = thoraxW * 0.36;
  const gripY = saddleTopY + thoraxH * 0.55;
  const gripZ = saddleZ + bodyLength * 0.24;
  const footX = thoraxW * 0.54;
  const footY = Math.max(0.08, bodyHeight - thoraxH * 0.12);
  const footZ = saddleZ + bodyLength * 0.06;

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'creature_saddle_seat',
      role: 'sit_bone',
      occupant: 'rider',
      position: [0, Number(saddleTopY.toFixed(4)), Number(saddleZ.toFixed(4))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'creature_handle_grip_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      position: [Number(gripX.toFixed(4)), Number(gripY.toFixed(4)), Number(gripZ.toFixed(4))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'creature_handle_grip_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [Number((-gripX).toFixed(4)), Number(gripY.toFixed(4)), Number(gripZ.toFixed(4))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'creature_stirrup_foot_l',
      role: 'foot_rest_l',
      occupant: 'rider',
      position: [Number(footX.toFixed(4)), Number(footY.toFixed(4)), Number(footZ.toFixed(4))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'creature_stirrup_foot_r',
      role: 'foot_rest_r',
      occupant: 'rider',
      position: [Number((-footX).toFixed(4)), Number(footY.toFixed(4)), Number(footZ.toFixed(4))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'creature_visor_look_target',
      role: 'look_target',
      position: [0, Number((bodyHeight + thoraxH * 0.15).toFixed(4)), Number((bodyLength * 0.62).toFixed(4))],
      rotationEuler: [0, 0, 0],
    },
  ];

  return {
    root,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (_dt, elapsed, explodeM) => {
      updateIkPose(elapsed, explodeM);
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
};
