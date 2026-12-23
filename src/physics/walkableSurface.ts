import * as THREE from 'three';
import { GroundOffset3D } from './colliders';

/**
 * Axis-aligned walkable floor or sloped staircase zone in asset-local meters (post-grounding).
 * Any walk-in asset (sailboats, aircraft cabins, buildings, vehicles) can attach an array of
 * WalkableZone objects to `assetRoot.userData.walkableZones` so the 1.70m VRM avatar can walk
 * aboard, climb/descend stairs, and explore interiors smoothly.
 */
export interface WalkableZone {
  id: string;
  label: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Constant floor Y (meters) when flat, or fallback if slope bounds are omitted. */
  floorY: number;
  /** Optional sloped floor Y at z = minZ (for stairs/ramps like a sailboat companionway). */
  floorYAtMinZ?: number;
  /** Optional sloped floor Y at z = maxZ. */
  floorYAtMaxZ?: number;
  /** Optional interior ceiling Y (meters) so the VRM ducks gracefully under low deck beams. */
  ceilingY?: number;
  /** Higher priority wins when zones overlap (e.g. companionway steps over deck). */
  priority?: number;
  /** Optional default VRM spawn point [x, y, z] and facing yaw (rad) when boarding this asset. */
  spawnPoint?: [number, number, number];
  spawnYawRad?: number;
  /** Marks below-deck / enclosed interior space for telemetry & camera framing. */
  isInterior?: boolean;
}

export interface WalkableSample {
  found: boolean;
  zoneId: string | null;
  zoneLabel: string;
  floorY: number;
  ceilingY: number | null;
  /** Recommended VRM eye Y (meters), ducking smoothly if headroom < 1.65m. */
  eyeY: number;
  /** 0 = upright standing (1.70m), up to 1 = crouched for tight headroom. */
  crouch01: number;
  isInterior: boolean;
}

export function offsetWalkableZones(
  zones: WalkableZone[] | undefined,
  offset: GroundOffset3D,
): WalkableZone[] {
  if (!zones || zones.length === 0) return [];
  return zones.map((z) => ({
    ...z,
    minX: Number((z.minX + offset.dx).toFixed(4)),
    maxX: Number((z.maxX + offset.dx).toFixed(4)),
    minZ: Number((z.minZ + offset.dz).toFixed(4)),
    maxZ: Number((z.maxZ + offset.dz).toFixed(4)),
    floorY: Number((z.floorY + offset.dy).toFixed(4)),
    ...(z.floorYAtMinZ !== undefined
      ? { floorYAtMinZ: Number((z.floorYAtMinZ + offset.dy).toFixed(4)) }
      : {}),
    ...(z.floorYAtMaxZ !== undefined
      ? { floorYAtMaxZ: Number((z.floorYAtMaxZ + offset.dy).toFixed(4)) }
      : {}),
    ...(z.ceilingY !== undefined
      ? { ceilingY: Number((z.ceilingY + offset.dy).toFixed(4)) }
      : {}),
    ...(z.spawnPoint
      ? {
          spawnPoint: [
            Number((z.spawnPoint[0] + offset.dx).toFixed(4)),
            Number((z.spawnPoint[1] + offset.dy).toFixed(4)),
            Number((z.spawnPoint[2] + offset.dz).toFixed(4)),
          ] as [number, number, number],
        }
      : {}),
  }));
}

function evaluateZoneFloorY(zone: WalkableZone, z: number): number {
  if (zone.floorYAtMinZ !== undefined && zone.floorYAtMaxZ !== undefined) {
    const span = Math.max(1e-4, zone.maxZ - zone.minZ);
    const t = Math.min(1, Math.max(0, (z - zone.minZ) / span));
    return zone.floorYAtMinZ + (zone.floorYAtMaxZ - zone.floorYAtMinZ) * t;
  }
  return zone.floorY;
}

/**
 * Deterministically samples the exact walkable floor height, headroom, and crouch factor
 * at world position (x, z) across all declared WalkableZone surfaces.
 */
export function sampleWalkableFloor(
  x: number,
  z: number,
  zones: WalkableZone[],
  fallbackFloorY = 0,
  currentFloorY?: number,
): WalkableSample {
  const candidates: WalkableZone[] = [];
  for (const zone of zones) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      candidates.push(zone);
    }
  }

  let pool = candidates;
  if (currentFloorY !== undefined && candidates.length > 1) {
    const reachable = candidates.filter(
      (zone) => Math.abs(evaluateZoneFloorY(zone, z) - currentFloorY) <= 0.95,
    );
    if (reachable.length > 0) {
      pool = reachable;
    }
  }

  let best: WalkableZone | null = null;
  let bestPriority = -Infinity;
  for (const zone of pool) {
    const prio = zone.priority ?? 0;
    if (!best || prio > bestPriority) {
      best = zone;
      bestPriority = prio;
    }
  }

  if (!best) {
    return {
      found: false,
      zoneId: null,
      zoneLabel: 'Studio Floor',
      floorY: fallbackFloorY,
      ceilingY: null,
      eyeY: fallbackFloorY + 1.6,
      crouch01: 0,
      isInterior: false,
    };
  }

  const floorY = evaluateZoneFloorY(best, z);
  const ceilingY = best.ceilingY ?? null;
  let eyeHeightOffset = 1.6;
  let crouch01 = 0;

  if (ceilingY !== null) {
    const headroom = Math.max(0.75, ceilingY - floorY);
    if (headroom < 1.72) {
      // Smooth realistic yacht-cabin duck so eyes & crown stay cleanly below the deckhead
      const targetCrown = Math.max(1.02, headroom - 0.08);
      eyeHeightOffset = Math.min(1.6, Math.max(0.92, targetCrown - 0.1));
      crouch01 = Math.min(1, Math.max(0, (1.72 - headroom) / 0.55));
    }
  }

  return {
    found: true,
    zoneId: best.id,
    zoneLabel: best.label,
    floorY,
    ceilingY,
    eyeY: floorY + eyeHeightOffset,
    crouch01,
    isInterior: Boolean(best.isInterior),
  };
}

/**
 * Picks the primary boarding spawn point from an asset's walkable zones (preferring any zone
 * with an explicit `spawnPoint`, e.g., cockpit facing the open companionway).
 */
export function getPrimaryWalkSpawn(
  zones: WalkableZone[],
): { position: [number, number, number]; yawRad: number; zoneLabel: string } | null {
  for (const zone of zones) {
    if (zone.spawnPoint) {
      return {
        position: zone.spawnPoint,
        yawRad: zone.spawnYawRad ?? 0,
        zoneLabel: zone.label,
      };
    }
  }
  return null;
}

/**
 * Animates the 1.70m VRM figure's walking stride & headroom crouch deterministically in place.
 */
export function animateVrmWalkStride(
  avatarGroup: THREE.Group,
  stridePhaseRad: number,
  speed01: number,
  crouch01 = 0,
): void {
  const pelvis = avatarGroup.getObjectByName('VrmPelvisGroup');
  const leftThigh = avatarGroup.getObjectByName('VrmLeftThighPivot');
  const rightThigh = avatarGroup.getObjectByName('VrmRightThighPivot');
  const leftShin = avatarGroup.getObjectByName('VrmLeftShinPivot');
  const rightShin = avatarGroup.getObjectByName('VrmRightShinPivot');
  const leftArm = avatarGroup.getObjectByName('VrmLeftArmPivot');
  const rightArm = avatarGroup.getObjectByName('VrmRightArmPivot');
  const ruler = avatarGroup.getObjectByName('VrmStandingRuler170cm');

  const s = Math.min(1, Math.max(0, speed01));
  const c = Math.min(1, Math.max(0, crouch01));
  const swing = Math.sin(stridePhaseRad) * 0.42 * s;
  const bob = Math.abs(Math.cos(stridePhaseRad)) * 0.025 * s;

  if (pelvis) {
    pelvis.position.set(0, 0.91 - c * 0.24 + bob, 0);
  }
  const crouchHip = -c * 0.48;
  const crouchKnee = c * 0.88;
  if (leftThigh) leftThigh.rotation.set(crouchHip + swing, 0, 0);
  if (rightThigh) rightThigh.rotation.set(crouchHip - swing, 0, 0);
  if (leftShin) leftShin.rotation.set(crouchKnee + Math.max(0, -swing * 0.85), 0, 0);
  if (rightShin) rightShin.rotation.set(crouchKnee + Math.max(0, swing * 0.85), 0, 0);
  if (leftArm) leftArm.rotation.set(-swing * 0.65 - c * 0.12, 0, 0.06);
  if (rightArm) rightArm.rotation.set(swing * 0.65 - c * 0.12, 0, -0.06);
  if (ruler) ruler.visible = false;
}
