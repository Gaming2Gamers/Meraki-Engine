import * as THREE from 'three';
import { auditVrmKinematicConstraints } from '../config/vrmKinematics';
import { computeSolidAssetBox } from '../physics/colliders';
import {
  AuditStatus,
  PartSocket,
  ProceduralRecipe,
  SanityCheckItem,
  SanityGateReport,
  SynthesizedColliderSet,
  VrmAnchor,
} from '../types/recipe';

const STANDALONE_SUBPART_PATTERN =
  /(head_neck|skull_jaw|columnar_leg|limbs_tail|hindlimb|talon|wheel|tire|brake|axle|engine|header|radiator|bumper|transmission|fuel|intercooler|forced_induction|plumbing|underbody|dashboard|lighting|body_shell|trim_kit|fel_loader|3pt_pto|track_drive|boom_bucket|fuselage|nacelle|rotor|landing|chassis|fork|swingarm|blade|mast|lantern|range|feast|torii_gate|guardians|stair_flight|mechanisms|optics|doors_cop|hoist)/i;

const RIDEABLE_CREATURE_PATTERN =
  /(\bbrachio|\btrex|\bt-rex|\bdinosaur\b(?!\s+kale)|\bdino\b|\braptor|\bstego|\btrike|\bspino|\bsauropod|\btheropod|\bcreature\b|\bdragon\b|\bmount\b|\bwalker\b|\bhorse\b|\bcow\b|\bbovine\b|\blivestock_cow)/i;

const RIDEABLE_VEHICLE_PATTERN =
  /(offroad_vehicle|tractor_complete|excavator_complete|vtol_complete|helicopter_complete|motorcycle_complete|vehicle_rig|train_locomotive)/i;

/**
 * Engine Law Classifier: determines whether an asset is a rideable dinosaur, creature,
 * or human/robot-piloted mount that MUST expose grounded VRM riding anchors (`sit_bone`,
 * dual hand grips, dual footrests, and look target) for simulation interoperability.
 */
export function getRequiredVrmMountKind(recipe?: ProceduralRecipe): 'creature' | 'vehicle' | 'seating' | null {
  if (!recipe) return null;
  const id = recipe.customAssetId ?? '';
  const name = recipe.name ?? '';

  if (recipe.family === 'creature_ik') return 'creature';
  if (id.startsWith('veg_') || id.startsWith('const_')) return null;
  if (id.startsWith('seat_')) return 'seating';
  if (id && STANDALONE_SUBPART_PATTERN.test(id)) return null;
  if (RIDEABLE_CREATURE_PATTERN.test(id) || RIDEABLE_CREATURE_PATTERN.test(name)) {
    return 'creature';
  }
  if (RIDEABLE_VEHICLE_PATTERN.test(id)) {
    return 'vehicle';
  }
  return null;
}

/**
 * Audits grounded VRM Rider & Robot Simulation Anchors against the asset's real-world meter bounds.
 * Enforces the universal engine rule: every dinosaur / rideable creature MUST expose a valid
 * grounded primary `sit_bone` rider anchor plus hand grips, footrests, and forward look target.
 */
export function auditVrmRidingAnchors(
  vrmAnchors: VrmAnchor[],
  bbox: THREE.Box3,
  recipe?: ProceduralRecipe,
): SanityCheckItem {
  const mountKind = getRequiredVrmMountKind(recipe);
  const sitBones = vrmAnchors.filter((a) => a.role === 'sit_bone');
  const passengerSeats = vrmAnchors.filter((a) => a.role === 'passenger_sit_bone');
  const hasLeftHand = vrmAnchors.some((a) => a.role === 'hand_grip_l');
  const hasRightHand = vrmAnchors.some((a) => a.role === 'hand_grip_r');
  const hasLeftFoot = vrmAnchors.some((a) => a.role === 'foot_rest_l');
  const hasRightFoot = vrmAnchors.some((a) => a.role === 'foot_rest_r');
  const hasLookTarget = vrmAnchors.some((a) => a.role === 'look_target');

  const finiteOk = vrmAnchors.every(
    (a) =>
      a.position.every((n) => Number.isFinite(n)) &&
      a.rotationEuler.every((n) => Number.isFinite(n)),
  );

  // Verify every sit_bone lies within plausible real-world meter envelope above ground (y >= 0.05m)
  const seatsGroundedOk =
    bbox.isEmpty() ||
    sitBones.every((s) => {
      const [sx, sy, sz] = s.position;
      return (
        sy >= Math.max(0.04, bbox.min.y - 0.02) &&
        sy <= bbox.max.y + 0.45 &&
        sx >= bbox.min.x - 0.5 &&
        sx <= bbox.max.x + 0.5 &&
        sz >= bbox.min.z - 0.5 &&
        sz <= bbox.max.z + 0.5
      );
    });

  if (!mountKind) {
    const gripCount = vrmAnchors.filter((a) => a.role === 'hand_grip_l' || a.role === 'hand_grip_r').length;
    const actionCount = vrmAnchors.filter(
      (a) =>
        a.role === 'muzzle_tip' ||
        a.role === 'ads_eye' ||
        a.role === 'mag_grab' ||
        a.role === 'mouth_bite' ||
        a.role === 'interact_point',
    ).length;
    const stowCount = vrmAnchors.filter(
      (a) => a.role === 'holster_mount' || a.role === 'strap_mount' || a.role === 'shoulder_weld',
    ).length;
    const parts: string[] = [];
    if (sitBones.length > 0) parts.push(`${sitBones.length} seat`);
    if (gripCount > 0) parts.push(`${gripCount} grip`);
    if (actionCount > 0) parts.push(`${actionCount} action`);
    if (stowCount > 0) parts.push(`${stowCount} stow/mount`);
    return {
      id: 'vrm_rider',
      label: 'VRM 1.0 Interaction Sockets',
      status: finiteOk ? 'PASS' : 'FAIL',
      detail:
        vrmAnchors.length > 0
          ? `${vrmAnchors.length} VRM sockets (${parts.join(', ') || 'sim ready'})`
          : 'Non-rideable prop · 0 mount anchors required',
    };
  }

  if (!finiteOk || sitBones.length === 0 || !seatsGroundedOk) {
    return {
      id: 'vrm_rider',
      label: 'VRM Rider & Sim Anchors',
      status: 'FAIL',
      detail:
        sitBones.length === 0
          ? `Engine rule: rideable ${mountKind} missing primary rider sit_bone anchor`
          : !finiteOk
            ? 'Invalid non-finite VRM anchor coordinates'
            : 'Rider sit_bone anchor lies outside meter-scale mount envelope',
    };
  }

  const missingExtras: string[] = [];
  if (!hasLeftHand || !hasRightHand) missingExtras.push('hand grips');
  if (!hasLeftFoot || !hasRightFoot) missingExtras.push('footrests');
  if (!hasLookTarget) missingExtras.push('look_target');

  if (missingExtras.length > 0) {
    return {
      id: 'vrm_rider',
      label: 'VRM Rider & Sim Anchors',
      status: 'WARN',
      detail: `${sitBones.length} rider + ${passengerSeats.length} pax seat · missing ${missingExtras.join(', ')}`,
    };
  }

  return {
    id: 'vrm_rider',
    label: 'VRM Rider & Sim Anchors',
    status: 'PASS',
    detail: `${sitBones.length} rider${passengerSeats.length > 0 ? ` + ${passengerSeats.length} pax` : ''} · hands, feet & gaze ready`,
  };
}

export function auditPartSockets(
  partSockets: PartSocket[],
  bbox: THREE.Box3,
): SanityCheckItem {
  if (partSockets.length === 0) {
    return {
      id: 'part_sockets',
      label: 'Part-to-Part Snap Sockets',
      status: 'PASS',
      detail: '0 mechanical mating sockets declared',
    };
  }
  const finiteOk = partSockets.every(
    (s) =>
      s.position.every(Number.isFinite) &&
      s.axis.every(Number.isFinite) &&
      s.rotationEuler.every(Number.isFinite),
  );
  if (!finiteOk) {
    return {
      id: 'part_sockets',
      label: 'Part-to-Part Snap Sockets',
      status: 'FAIL',
      detail: 'Invalid non-finite part socket coordinates or normal axis',
    };
  }
  const normalOk = partSockets.every((s) => {
    const len = Math.hypot(s.axis[0], s.axis[1], s.axis[2]);
    return len > 0.9 && len < 1.1;
  });
  if (!normalOk) {
    return {
      id: 'part_sockets',
      label: 'Part-to-Part Snap Sockets',
      status: 'WARN',
      detail: 'One or more part socket mating normals are not unit-length',
    };
  }
  const expanded = bbox.clone().expandByScalar(0.35);
  const inBounds = partSockets.every((s) =>
    expanded.containsPoint(new THREE.Vector3(s.position[0], s.position[1], s.position[2])),
  );
  if (!inBounds) {
    return {
      id: 'part_sockets',
      label: 'Part-to-Part Snap Sockets',
      status: 'WARN',
      detail: `${partSockets.length} sockets · one or more lie outside part envelope`,
    };
  }
  const roles = Array.from(new Set(partSockets.map((s) => s.role))).join('/');
  return {
    id: 'part_sockets',
    label: 'Part-to-Part Snap Sockets',
    status: 'PASS',
    detail: `${partSockets.length} snap socket${partSockets.length === 1 ? '' : 's'} (${roles}) · envelope & normals verified`,
  };
}

export interface SanityGateAuditOptions {
  recipe?: ProceduralRecipe;
  vrmAnchors?: VrmAnchor[];
  partSockets?: PartSocket[];
}

/**
 * Runs the 6-point Pre-Export Sanity Gate on assetRoot:
 * 1. Bottom-Center y=0 Pivot Grounding (|minY| < 0.1mm)
 * 2. Valid Non-Zero Outward Normals & Positive Winding
 * 3. Real-World Meter Bounding Box (W x H x D m)
 * 4. Triangle & Draw-Call Budget
 * 5. Collider Volume Tightness Ratio (%)
 * 6. VRM Rider & Simulation Anchor Enforcement (Mandatory for all dinosaurs, creatures & rideable mounts)
 */
export function runSanityGateAudit(
  assetRoot: THREE.Group,
  colliders: SynthesizedColliderSet,
  options?: SanityGateAuditOptions,
): SanityGateReport {
  const bbox = computeSolidAssetBox(assetRoot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bbox.getSize(size);
  bbox.getCenter(center);

  const minY = bbox.isEmpty() ? 0 : bbox.min.y;
  const centerRadialErr = Math.hypot(center.x, center.z);

  let triangles = 0;
  let drawCalls = 0;
  let invalidNormals = 0;
  let negativeDetInstances = 0;
  let totalVerticesChecked = 0;

  const tempMat = new THREE.Matrix4();

  assetRoot.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      drawCalls += 1;

      const geo = mesh.geometry;
      const pos = geo.getAttribute('position');
      const norm = geo.getAttribute('normal');
      if (!pos) return;

      const meshTris = geo.index ? geo.index.count / 3 : pos.count / 3;
      const isInstanced = (mesh as THREE.InstancedMesh).isInstancedMesh;
      const instanceCount = isInstanced ? (mesh as THREE.InstancedMesh).count : 1;
      triangles += Math.round(meshTris * instanceCount);

      if (isInstanced) {
        const im = mesh as THREE.InstancedMesh;
        const sampleCount = Math.min(instanceCount, 64);
        for (let i = 0; i < sampleCount; i++) {
          im.getMatrixAt(i, tempMat);
          if (tempMat.determinant() <= 0) negativeDetInstances++;
        }
      } else if (mesh.matrixWorld.determinant() <= 0) {
        negativeDetInstances++;
      }

      if (!norm || norm.count !== pos.count) {
        invalidNormals += pos.count;
      } else {
        const stride = Math.max(1, Math.floor(norm.count / 120));
        for (let i = 0; i < norm.count; i += stride) {
          totalVerticesChecked++;
          const nx = norm.getX(i);
          const ny = norm.getY(i);
          const nz = norm.getZ(i);
          const len = Math.hypot(nx, ny, nz);
          if (!Number.isFinite(len) || len < 0.85 || len > 1.15) {
            invalidNormals++;
          }
        }
      }
    }
  });

  const cid = options?.recipe?.customAssetId ?? '';
  const isModularWingHouse =
    cid === 'const_house_kit_v1' &&
    !bbox.isEmpty() &&
    bbox.min.x <= 0 &&
    bbox.max.x >= 0 &&
    bbox.min.z <= 0 &&
    bbox.max.z >= 0;
  const maxCenterRadialErr = isModularWingHouse ? 2.25 : 0.05;

  // Check 1: Bottom-Center Grounding (|minY| < 0.0001m = 0.1mm)
  const groundStatus: AuditStatus =
    Math.abs(minY) < 0.00015 && centerRadialErr < maxCenterRadialErr
      ? 'PASS'
      : Math.abs(minY) < 0.005
        ? 'WARN'
        : 'FAIL';

  // Check 2: Valid Non-Zero Normals & Positive Winding
  const normalsStatus: AuditStatus =
    invalidNormals === 0 && negativeDetInstances === 0
      ? 'PASS'
      : negativeDetInstances > 0
        ? 'FAIL'
        : 'WARN';

  // Check 3: Real-World Meter Scale Bounds (1:1 widebody aircraft up to 95m; tall-mast sailboats up to 14m; precision PCB electronics down to 40x4mm)
  const maxExtent = Math.max(size.x, size.y, size.z);
  const minExtent = Math.min(size.x, size.y, size.z);
  const isFullScaleAircraft = cid.startsWith('aircraft_');
  const isFullScaleTrain = cid.startsWith('train_');
  const isFullScaleArmor = cid.startsWith('tank_');
  const isFullScaleHouse = cid.startsWith('const_house_');
  const isConstructionAsset = cid.startsWith('const_');
  const isFullScaleSailboat = cid === 'boat_sailboat_v1';
  const isFullScaleYacht = cid === 'boat_gaming2gamers_yacht_v1';
  const isPrecisionPcb = cid === 'pcb_board_maker_v1';
  const isPrecisionThinSheet = cid === 'const_plywood_sheet_v1';
  const maxAllowedExtent = isFullScaleAircraft
    ? 95.0
    : isFullScaleTrain
      ? 55.0
      : isFullScaleYacht
        ? 22.0
        : isFullScaleSailboat
          ? 14.0
          : isFullScaleArmor || isFullScaleHouse
            ? 12.0
            : isConstructionAsset
              ? 11.5
              : 6.5;
  const minAllowedMax = isPrecisionPcb ? 0.04 : 0.08;
  const minAllowedMin = isPrecisionPcb ? 0.0035 : isPrecisionThinSheet ? 0.005 : 0.01;
  const boundsStatus: AuditStatus =
    maxExtent >= minAllowedMax && maxExtent <= maxAllowedExtent && minExtent >= minAllowedMin ? 'PASS' : 'WARN';

  // Check 4: Triangle & Draw-Call Budget (AAA prop target <= 65k tris, <= 48 draw calls)
  const budgetStatus: AuditStatus =
    triangles <= 65000 && drawCalls <= 48
      ? 'PASS'
      : triangles <= 120000 && drawCalls <= 80
        ? 'WARN'
        : 'FAIL';

  // Check 5: Collider Tightness Ratio (%)
  const tightness = colliders.tightnessRatioPct;
  const colliderStatus: AuditStatus =
    colliders.primitives.length > 0 && tightness >= 55
      ? 'PASS'
      : colliders.primitives.length > 0 && tightness >= 30
        ? 'WARN'
        : 'FAIL';

  const checks: SanityCheckItem[] = [
    {
      id: 'grounding',
      label: 'Bottom-Center y = 0 Grounding',
      status: groundStatus,
      detail: `minY ${(minY * 1000).toFixed(2)}mm · XZ drift ${(centerRadialErr * 1000).toFixed(1)}mm`,
    },
    {
      id: 'normals',
      label: 'Outward Normals & det > 0 Winding',
      status: normalsStatus,
      detail:
        invalidNormals === 0 && negativeDetInstances === 0
          ? `${totalVerticesChecked} samples unit-length · 0 neg-det`
          : `${invalidNormals} bad normals · ${negativeDetInstances} neg-det`,
    },
    {
      id: 'bounds',
      label: 'Meter-Scale Bounding Box',
      status: boundsStatus,
      detail: `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`,
    },
    {
      id: 'budget',
      label: 'Triangle & Draw-Call Budget',
      status: budgetStatus,
      detail: `${triangles.toLocaleString()} tris · ${drawCalls} draw calls`,
    },
    {
      id: 'collider',
      label: 'Collider Tightness Ratio',
      status: colliderStatus,
      detail: `${tightness}% tight · ${colliders.primitives.length} ${colliders.strategy.replace('_', ' ')}`,
    },
  ];

  // Check 6: Universal VRM Rider & Simulation Anchor Enforcement (when recipe or anchors are provided)
  if (options?.recipe || options?.vrmAnchors) {
    const resolvedAnchors = options.vrmAnchors ?? options.recipe?.vrmAnchors ?? [];
    checks.push(auditVrmRidingAnchors(resolvedAnchors, bbox, options.recipe));
    const kc = auditVrmKinematicConstraints(resolvedAnchors);
    if (!kc.ok || kc.warn) {
      checks.push({
        id: 'vrm_kinematics',
        label: 'VRM Kinematic Joint Limits',
        status: kc.ok ? 'WARN' : 'FAIL',
        detail: kc.detail,
      });
    }
  }

  // Check 7: Part-to-Part Mechanical Snap Sockets (when explicitly emitted)
  if (options?.partSockets && options.partSockets.length > 0) {
    checks.push(auditPartSockets(options.partSockets, bbox));
  } else if (options?.recipe?.partSockets && options.recipe.partSockets.length > 0) {
    checks.push(auditPartSockets(options.recipe.partSockets, bbox));
  }

  const overall: AuditStatus = checks.some((c) => c.status === 'FAIL')
    ? 'FAIL'
    : checks.some((c) => c.status === 'WARN')
      ? 'WARN'
      : 'PASS';

  return {
    overall,
    boundsM: {
      w: Number(size.x.toFixed(3)),
      h: Number(size.y.toFixed(3)),
      d: Number(size.z.toFixed(3)),
      minY: Number(minY.toFixed(5)),
    },
    triangles,
    drawCalls,
    tightnessRatioPct: tightness,
    checks,
  };
}
