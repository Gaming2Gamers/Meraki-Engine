import * as THREE from 'three';
import type {
  KinematicConstraintSpec,
  KinematicConstraintType,
  VrmAnchor,
  VrmAnchorRole,
  VrmGripPose,
} from '../types/recipe';

export type { KinematicConstraintSpec, KinematicConstraintType };

export interface SolvedVrmConstraintResult {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  snapped: boolean;
  locked: boolean;
  exceededBreakForce: boolean;
  clampedAxes: string[];
  positionErrorM: number;
  angularErrorDeg: number;
  constraintType: KinematicConstraintType;
}

const r4 = (v: number): number => Number((Number.isFinite(v) ? v : 0).toFixed(4));
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function safeUnitAxis(axis: [number, number, number]): THREE.Vector3 {
  const v = new THREE.Vector3(axis[0], axis[1], axis[2]);
  if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z) || v.lengthSq() < 1e-8) {
    return new THREE.Vector3(0, 1, 0);
  }
  return v.normalize();
}

function wrapSignedAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Returns biomechanically grounded default physical joint limits & snap-lock rules
 * for every VRM 1.0 interaction socket role (zero gimbal lock, real-world meters & degrees).
 */
export function getDefaultKinematicConstraint(
  role: VrmAnchorRole,
  gripPose?: VrmGripPose,
): KinematicConstraintSpec {
  switch (role) {
    case 'hand_grip_r':
    case 'hand_grip_l': {
      // Firearms/tools with pistol or foregrip pose lock firmly inside the palm;
      // steering wheels/reins/cradles allow ergonomic human wrist ROM (ball-socket cone + twist).
      const isRigidWeaponGrip =
        gripPose === 'pistol' || gripPose === 'rifle_foregrip' || gripPose === 'pinch';
      if (isRigidWeaponGrip) {
        return {
          type: 'fixed_lock',
          axis: [0, 0, 1],
          swingLimitDeg: 0,
          twistLimitDeg: [0, 0],
          linearLimitM: [0, 0],
          snapToleranceM: 0.08,
          autoLock: true,
          stiffness: 1.0,
          damping: 0.9,
          breakForceN: 260,
        };
      }
      return {
        type: 'ball_socket_3dof',
        axis: [0, 1, 0],
        swingLimitDeg: 55,
        twistLimitDeg: [-85, 85],
        linearLimitM: [0, 0],
        snapToleranceM: 0.12,
        autoLock: true,
        stiffness: 0.92,
        damping: 0.65,
        breakForceN: 220,
      };
    }

    case 'sit_bone':
    case 'passenger_sit_bone':
      // Pelvis locked flush to seat cushion; spine/torso hinges forward/back within natural seated lean.
      return {
        type: 'hinge_1dof',
        axis: [1, 0, 0],
        hingeLimitsDeg: [-18, 28],
        linearLimitM: [0, 0],
        snapToleranceM: 0.25,
        autoLock: true,
        stiffness: 1.0,
        damping: 0.85,
      };

    case 'foot_rest_l':
    case 'foot_rest_r':
      // Ankle plantarflexion / dorsiflexion hinge locked on footpeg/pedal/stirrup.
      return {
        type: 'hinge_1dof',
        axis: [1, 0, 0],
        hingeLimitsDeg: [-25, 35],
        linearLimitM: [0, 0],
        snapToleranceM: 0.18,
        autoLock: true,
        stiffness: 0.95,
        damping: 0.72,
      };

    case 'shoulder_weld':
      // Rigid rifle stock-to-shoulder pocket weld with small damped recoil slide envelope.
      return {
        type: 'prismatic_slide',
        axis: [0, 0, -1],
        linearLimitM: [0, 0.028],
        snapToleranceM: 0.14,
        autoLock: true,
        stiffness: 0.88,
        damping: 0.82,
        breakForceN: 320,
      };

    case 'holster_mount':
    case 'strap_mount':
      // Compliant elastic sling/holster retention tether.
      return {
        type: 'spring_tether',
        axis: [0, -1, 0],
        linearLimitM: [0, 0.045],
        swingLimitDeg: 28,
        twistLimitDeg: [-22, 22],
        snapToleranceM: 0.18,
        autoLock: true,
        stiffness: 0.72,
        damping: 0.58,
        breakForceN: 180,
      };

    case 'mag_grab':
      // Linear ejection/insertion along magazine well axis; rotation strictly locked.
      return {
        type: 'prismatic_slide',
        axis: [0, -1, 0],
        linearLimitM: [0, 0.22],
        snapToleranceM: 0.09,
        autoLock: true,
        stiffness: 0.95,
        damping: 0.78,
        breakForceN: 140,
      };

    case 'interact_point':
      // Tactile button/lever press stroke clamped to 4cm travel.
      return {
        type: 'prismatic_slide',
        axis: [0, 0, -1],
        linearLimitM: [0, 0.04],
        snapToleranceM: 0.1,
        autoLock: false,
        stiffness: 0.85,
        damping: 0.7,
      };

    case 'mouth_bite':
      // Jaw approach hinge limited to ergonomic bite arc.
      return {
        type: 'hinge_1dof',
        axis: [1, 0, 0],
        hingeLimitsDeg: [-30, 20],
        linearLimitM: [0, 0],
        snapToleranceM: 0.12,
        autoLock: true,
        stiffness: 0.9,
        damping: 0.7,
      };

    case 'ads_eye':
    case 'look_target':
      // Cervical neck/head ball-socket limits (natural sightline envelope).
      return {
        type: 'ball_socket_3dof',
        axis: [0, 1, 0],
        swingLimitDeg: 45,
        twistLimitDeg: [-70, 70],
        linearLimitM: [0, 0],
        snapToleranceM: 0.22,
        autoLock: false,
        stiffness: 0.8,
        damping: 0.65,
      };

    case 'carry_center':
    case 'muzzle_tip':
    default:
      // Zero-drift rigid frame lock.
      return {
        type: 'fixed_lock',
        axis: [0, 0, 1],
        swingLimitDeg: 0,
        twistLimitDeg: [0, 0],
        linearLimitM: [0, 0],
        snapToleranceM: 0.06,
        autoLock: true,
        stiffness: 1.0,
        damping: 1.0,
      };
  }
}

/**
 * Gimbal-lock-free swing-twist quaternion decomposition & clamping around `primaryAxis`.
 * Guarantees the resulting unit quaternion satisfies both cone half-angle <= `swingLimitRad`
 * and twist angle in `[twistMinRad, twistMaxRad]`.
 */
export function clampQuaternionToConeTwist(
  qInput: THREE.Quaternion,
  primaryAxis: THREE.Vector3,
  swingLimitRad: number,
  twistMinRad: number,
  twistMaxRad: number,
): { quaternion: THREE.Quaternion; clampedSwing: boolean; clampedTwist: boolean } {
  const q = qInput.clone().normalize();
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);

  const axis = primaryAxis.clone().normalize();
  const r = new THREE.Vector3(q.x, q.y, q.z);
  const proj = axis.clone().multiplyScalar(r.dot(axis));

  const twist = new THREE.Quaternion(proj.x, proj.y, proj.z, q.w);
  const twistLen = twist.length();
  if (twistLen < 1e-8) {
    twist.identity();
  } else {
    twist.normalize();
  }

  // swing = q * twist^-1
  const swing = q.clone().multiply(twist.clone().invert()).normalize();
  if (swing.w < 0) swing.set(-swing.x, -swing.y, -swing.z, -swing.w);

  // Extract signed twist angle around `axis`
  const twistAxisDot = twist.x * axis.x + twist.y * axis.y + twist.z * axis.z;
  const rawTwistAngle = wrapSignedAngle(2 * Math.atan2(twistAxisDot, twist.w));
  const clampedTwistAngle = THREE.MathUtils.clamp(rawTwistAngle, twistMinRad, twistMaxRad);
  const clampedTwist = Math.abs(clampedTwistAngle - rawTwistAngle) > 1e-5;
  const finalTwist = new THREE.Quaternion().setFromAxisAngle(axis, clampedTwistAngle);

  // Extract swing cone angle (strictly >= 0 since swing.w >= 0)
  const rawSwingAngle = 2 * Math.acos(THREE.MathUtils.clamp(swing.w, -1, 1));
  let finalSwing = swing;
  let clampedSwing = false;
  if (rawSwingAngle > swingLimitRad && rawSwingAngle > 1e-6) {
    clampedSwing = true;
    const sVec = new THREE.Vector3(swing.x, swing.y, swing.z);
    if (sVec.lengthSq() > 1e-10) {
      sVec.normalize();
      finalSwing = new THREE.Quaternion().setFromAxisAngle(sVec, Math.max(0, swingLimitRad));
    } else {
      finalSwing = new THREE.Quaternion();
    }
  }

  const out = finalSwing.multiply(finalTwist).normalize();
  return { quaternion: out, clampedSwing, clampedTwist };
}

/**
 * Pure deterministic kinematic constraint solver for any VRM interaction socket.
 * Snaps an attached object/limb transform onto the anchor and enforces exact
 * translational and rotational joint limits with zero drift.
 */
export function solveVrmSocketConstraint(
  anchor: VrmAnchor,
  currentLocalPos: [number, number, number],
  currentLocalQuat: [number, number, number, number],
  appliedForceN = 0,
): SolvedVrmConstraintResult {
  const spec = anchor.kinematicConstraint ?? getDefaultKinematicConstraint(anchor.role, anchor.gripPose);
  const targetPos = new THREE.Vector3(...anchor.position);
  const targetEuler = new THREE.Euler(...anchor.rotationEuler, 'XYZ');
  const targetQuat = new THREE.Quaternion().setFromEuler(targetEuler);

  const curPos = new THREE.Vector3(...currentLocalPos);
  const curQuat = new THREE.Quaternion(...currentLocalQuat).normalize();
  const localAxis = safeUnitAxis(spec.axis);

  const exceededBreakForce =
    spec.breakForceN !== undefined && Number.isFinite(appliedForceN) && appliedForceN > spec.breakForceN;

  const clampedAxes: string[] = [];

  // Express current offset in anchor local frame so limits stay axis-aligned under rotated sockets
  const invTargetQuat = targetQuat.clone().invert();
  const relPos = curPos.clone().sub(targetPos).applyQuaternion(invTargetQuat);
  const relQuat = invTargetQuat.clone().multiply(curQuat).normalize();
  if (relQuat.w < 0) relQuat.set(-relQuat.x, -relQuat.y, -relQuat.z, -relQuat.w);

  const preDist = relPos.length();
  const snapped = !exceededBreakForce && (spec.autoLock || preDist <= spec.snapToleranceM);

  if (exceededBreakForce) {
    return {
      position: [r4(curPos.x), r4(curPos.y), r4(curPos.z)],
      quaternion: [r4(curQuat.x), r4(curQuat.y), r4(curQuat.z), r4(curQuat.w)],
      snapped: false,
      locked: false,
      exceededBreakForce: true,
      clampedAxes: [],
      positionErrorM: Number(preDist.toFixed(5)),
      angularErrorDeg: Number((targetQuat.angleTo(curQuat) * RAD2DEG).toFixed(3)),
      constraintType: spec.type,
    };
  }

  const outRelPos = relPos.clone();
  let outRelQuat = relQuat.clone();

  switch (spec.type) {
    case 'fixed_lock': {
      if (preDist > 1e-6) clampedAxes.push('tx', 'ty', 'tz');
      outRelPos.set(0, 0, 0);
      if (relQuat.angleTo(new THREE.Quaternion()) > 1e-5) clampedAxes.push('rx', 'ry', 'rz');
      outRelQuat.identity();
      break;
    }

    case 'hinge_1dof': {
      if (preDist > 1e-6) clampedAxes.push('tx', 'ty', 'tz');
      outRelPos.set(0, 0, 0);
      const [minDeg, maxDeg] = spec.hingeLimitsDeg ?? [-45, 45];
      const dec = clampQuaternionToConeTwist(
        relQuat,
        localAxis,
        0,
        minDeg * DEG2RAD,
        maxDeg * DEG2RAD,
      );
      if (dec.clampedSwing) clampedAxes.push('hinge_off_axis');
      if (dec.clampedTwist) clampedAxes.push('hinge_limit');
      outRelQuat = dec.quaternion;
      break;
    }

    case 'ball_socket_3dof': {
      if (preDist > 1e-6) clampedAxes.push('tx', 'ty', 'tz');
      outRelPos.set(0, 0, 0);
      const swingDeg = spec.swingLimitDeg ?? 55;
      const [twMin, twMax] = spec.twistLimitDeg ?? [-80, 80];
      const dec = clampQuaternionToConeTwist(
        relQuat,
        localAxis,
        swingDeg * DEG2RAD,
        twMin * DEG2RAD,
        twMax * DEG2RAD,
      );
      if (dec.clampedSwing) clampedAxes.push('swing_cone');
      if (dec.clampedTwist) clampedAxes.push('twist_limit');
      outRelQuat = dec.quaternion;
      break;
    }

    case 'prismatic_slide': {
      const [minM, maxM] = spec.linearLimitM ?? [0, 0.2];
      const proj = relPos.dot(localAxis);
      const perp = relPos.clone().sub(localAxis.clone().multiplyScalar(proj));
      if (perp.lengthSq() > 1e-8) clampedAxes.push('slide_lateral');
      const clampedProj = THREE.MathUtils.clamp(proj, minM, maxM);
      if (Math.abs(clampedProj - proj) > 1e-6) clampedAxes.push('slide_limit');
      outRelPos.copy(localAxis).multiplyScalar(clampedProj);
      if (relQuat.angleTo(new THREE.Quaternion()) > 1e-5) clampedAxes.push('rx', 'ry', 'rz');
      outRelQuat.identity();
      break;
    }

    case 'planar_2dof': {
      const [hw, hd] = spec.planarHalfExtentsM ?? [0.25, 0.25];
      const rawY = relPos.dot(localAxis);
      if (Math.abs(rawY) > 1e-6) clampedAxes.push('plane_normal');
      outRelPos.set(
        THREE.MathUtils.clamp(relPos.x, -hw, hw),
        0,
        THREE.MathUtils.clamp(relPos.z, -hd, hd),
      );
      if (Math.abs(relPos.x) > hw) clampedAxes.push('plane_x');
      if (Math.abs(relPos.z) > hd) clampedAxes.push('plane_z');
      const dec = clampQuaternionToConeTwist(relQuat, localAxis, 0, -Math.PI, Math.PI);
      if (dec.clampedSwing) clampedAxes.push('plane_tilt');
      outRelQuat = dec.quaternion;
      break;
    }

    case 'spring_tether': {
      const maxR = Math.max(0, spec.linearLimitM?.[1] ?? 0.05);
      if (preDist > maxR + 1e-6) {
        clampedAxes.push('tether_radius');
        outRelPos.normalize().multiplyScalar(maxR);
      }
      const swingDeg = spec.swingLimitDeg ?? 30;
      const [twMin, twMax] = spec.twistLimitDeg ?? [-25, 25];
      const dec = clampQuaternionToConeTwist(
        relQuat,
        localAxis,
        swingDeg * DEG2RAD,
        twMin * DEG2RAD,
        twMax * DEG2RAD,
      );
      if (dec.clampedSwing) clampedAxes.push('tether_swing');
      if (dec.clampedTwist) clampedAxes.push('tether_twist');
      outRelQuat = dec.quaternion;
      break;
    }
  }

  const finalWorldPos = outRelPos.clone().applyQuaternion(targetQuat).add(targetPos);
  const finalWorldQuat = targetQuat.clone().multiply(outRelQuat).normalize();

  return {
    position: [r4(finalWorldPos.x), r4(finalWorldPos.y), r4(finalWorldPos.z)],
    quaternion: [
      r4(finalWorldQuat.x),
      r4(finalWorldQuat.y),
      r4(finalWorldQuat.z),
      r4(finalWorldQuat.w),
    ],
    snapped,
    locked: snapped && spec.autoLock,
    exceededBreakForce: false,
    clampedAxes,
    positionErrorM: Number(finalWorldPos.distanceTo(curPos).toFixed(5)),
    angularErrorDeg: Number((finalWorldQuat.angleTo(curQuat) * RAD2DEG).toFixed(3)),
    constraintType: spec.type,
  };
}

/**
 * Runtime Three.js helper that snaps and clamps an attached Object3D to a VRM anchor
 * directly inside the anchor's parent frame.
 */
export function applyVrmSocketConstraintToObject(
  attachedObject: THREE.Object3D,
  anchor: VrmAnchor,
  appliedForceN = 0,
): SolvedVrmConstraintResult {
  const result = solveVrmSocketConstraint(
    anchor,
    [attachedObject.position.x, attachedObject.position.y, attachedObject.position.z],
    [
      attachedObject.quaternion.x,
      attachedObject.quaternion.y,
      attachedObject.quaternion.z,
      attachedObject.quaternion.w,
    ],
    appliedForceN,
  );
  attachedObject.position.set(result.position[0], result.position[1], result.position[2]);
  attachedObject.quaternion.set(
    result.quaternion[0],
    result.quaternion[1],
    result.quaternion[2],
    result.quaternion[3],
  );
  attachedObject.updateMatrix();
  return result;
}

/**
 * Builds lightweight 3D wireframe limit envelopes (hinge arc fan, cone-twist funnel,
 * prismatic rail bar, fixed lock collar) rendered inside `contextRoot` only.
 */
export function buildVrmConstraintEnvelopeMesh(
  anchor: VrmAnchor,
  gizmoScale: number,
): THREE.Object3D | null {
  const spec = anchor.kinematicConstraint ?? getDefaultKinematicConstraint(anchor.role, anchor.gripPose);
  const axis = safeUnitAxis(spec.axis);
  const pivot = new THREE.Group();
  pivot.name = `constraint_env_${anchor.id}`;
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  pivot.quaternion.copy(quat);

  if (spec.type === 'hinge_1dof') {
    const [minDeg, maxDeg] = spec.hingeLimitsDeg ?? [-30, 30];
    const spanRad = Math.max(0.1, (maxDeg - minDeg) * DEG2RAD);
    const arcGeo = new THREE.TorusGeometry(0.085 * gizmoScale, 0.003 * gizmoScale, 4, 18, spanRad);
    const arc = new THREE.Mesh(
      arcGeo,
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.72 }),
    );
    arc.rotation.y = Math.PI * 0.5;
    arc.rotation.z = minDeg * DEG2RAD;
    pivot.add(arc);
    return pivot;
  }

  if (spec.type === 'ball_socket_3dof') {
    const swingRad = (spec.swingLimitDeg ?? 50) * DEG2RAD;
    const h = 0.09 * gizmoScale;
    const r = Math.min(h * 1.4, Math.tan(Math.min(swingRad, 1.1)) * h);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(r, h, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.48,
      }),
    );
    cone.rotation.x = Math.PI;
    cone.position.y = h * 0.5;
    pivot.add(cone);
    return pivot;
  }

  if (spec.type === 'prismatic_slide') {
    const [minM, maxM] = spec.linearLimitM ?? [0, 0.08];
    const len = Math.max(0.03, (maxM - minM) * Math.max(0.75, gizmoScale));
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004 * gizmoScale, 0.004 * gizmoScale, len, 6),
      new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.85 }),
    );
    rail.position.y = (minM + maxM) * 0.5 * Math.max(0.75, gizmoScale);
    pivot.add(rail);
    return pivot;
  }

  if (spec.type === 'fixed_lock') {
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(0.048 * gizmoScale, 0.048 * gizmoScale, 0.048 * gizmoScale),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        wireframe: true,
        transparent: true,
        opacity: 0.72,
      }),
    );
    pivot.add(cube);
    return pivot;
  }

  if (spec.type === 'spring_tether') {
    const r = Math.max(0.025, spec.linearLimitM?.[1] ?? 0.045);
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(r, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xf472b6,
        wireframe: true,
        transparent: true,
        opacity: 0.4,
      }),
    );
    pivot.add(sphere);
    return pivot;
  }

  return null;
}

/**
 * Validates kinematic constraint specs on VRM anchors for Sanity Gate auditing.
 */
export function auditVrmKinematicConstraints(
  anchors: VrmAnchor[],
): { ok: boolean; warn: boolean; detail: string } {
  let count = 0;
  for (const a of anchors) {
    const c = a.kinematicConstraint;
    if (!c) continue;
    count++;
    const axisLen = Math.hypot(c.axis[0], c.axis[1], c.axis[2]);
    if (
      !Number.isFinite(axisLen) ||
      axisLen < 0.9 ||
      axisLen > 1.1 ||
      !Number.isFinite(c.snapToleranceM) ||
      c.snapToleranceM < 0
    ) {
      return { ok: false, warn: false, detail: `Invalid kinematic axis or snapTolerance on ${a.id}` };
    }
    if (c.hingeLimitsDeg && c.hingeLimitsDeg[0] > c.hingeLimitsDeg[1]) {
      return { ok: false, warn: false, detail: `Inverted hinge limits on ${a.id}` };
    }
    if (c.twistLimitDeg && c.twistLimitDeg[0] > c.twistLimitDeg[1]) {
      return { ok: false, warn: false, detail: `Inverted twist limits on ${a.id}` };
    }
    if (c.linearLimitM && c.linearLimitM[0] > c.linearLimitM[1]) {
      return { ok: false, warn: false, detail: `Inverted linear slide limits on ${a.id}` };
    }
    if (c.swingLimitDeg !== undefined && (c.swingLimitDeg < 0 || c.swingLimitDeg > 180)) {
      return { ok: true, warn: true, detail: `Out-of-range swingLimitDeg on ${a.id}` };
    }
  }
  return {
    ok: true,
    warn: false,
    detail: count > 0 ? `${count} kinematic joints verified` : 'default constraints ready',
  };
}
