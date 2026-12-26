import * as THREE from 'three';
import {
  CUSTOM_PARAMETRIC_ASSETS,
  getDefaultCustomAssetRecipe,
} from '../customAssets';
import { getAssetRelationships } from './objectRelationships';
import {
  checkPartSocketCompatibility,
  computePartSocketSnapTransform,
  resolvePartSockets,
} from './partSockets';
import type { PatentReferenceProfile } from './patentReferences';
import { AssetQuickTrick, getAssetQuickTricks } from './quickTricks';
import type {
  AssetSimulationProfile,
  LiveSimulationReadout,
  SimulationConditionInputs,
  UsageIntensity,
} from './simulationData';
import type { PartSocket, ProceduralRecipe, VrmAnchor } from '../types/recipe';

export interface AttachedAssemblyChild {
  attachmentId: string;
  childAssetId: string;
  childLabel: string;
  hostSocketId: string;
  hostSocketName: string;
  childSocketId: string;
  childSocketName: string;
  socketTypeId: string;
  protocol: string;
  seed: number;
  positionM: [number, number, number];
  quaternion: [number, number, number, number];
  axis: [number, number, number];
  distanceErrorM: number;
  compatible: boolean;
  summary: string;
  placementMode?: 'socket' | 'lot_grid';
  lotPositionM?: [number, number, number];
  lotYawDeg?: number;
  customRecipe?: ProceduralRecipe;
  skuNumber?: string;
  priceUsd?: number;
}

export interface CompatibleMateCandidate {
  targetId: string;
  targetLabel: string;
  hostSocketId: string;
  hostSocketName: string;
  childSocketId: string;
  childSocketName: string;
  socketTypeId: string;
  protocol: string;
  summary: string;
  relation: string;
  exactSocketMatch: boolean;
  alreadyAttachedCount: number;
}

export interface AttachedChildTransformResult {
  compatible: boolean;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  axis: [number, number, number];
  axisAlignmentDot: number;
  distanceErrorM: number;
  separationM: number;
}

export interface SimVisualEffectsState {
  enabled: boolean;
  ageProgress01: number;
  ambientTempC: number;
  usage: UsageIntensity;
  estimatedSurfaceTempC: number;
  wearBlend01: number;
  roughnessDelta: number;
  metalnessAttenuation: number;
  patinaHex: string;
  spoilageBlend01: number;
  heatGlowIntensity: number;
  heatGlowHex: string;
  frostIntensity01: number;
  badgeLabel: string;
  badgeTone: 'neutral' | 'aged' | 'hot' | 'cold' | 'spoil';
}

export interface MachineAssemblyManifest {
  schema: 'MERAKI_ROBOT_ASSEMBLY_v1.0';
  units: 'meters_y_up';
  coordinateSystem: 'right_handed_threejs';
  generatedAtIso: string;
  host: {
    assetId: string;
    name: string;
    seed: number;
    family: string;
    explodeM: number;
    partSockets: PartSocket[];
    vrmKinematicSockets: VrmAnchor[];
  };
  attachments: Array<{
    attachmentId: string;
    childAssetId: string;
    childLabel: string;
    hostSocketId: string;
    childSocketId: string;
    socketTypeId: string;
    protocol: string;
    seed: number;
    positionM: [number, number, number];
    quaternionXYZW: [number, number, number, number];
    coaxialAxis: [number, number, number];
    distanceErrorM: number;
    compatible: boolean;
    placementMode: 'socket' | 'lot_grid';
    skuNumber?: string;
  }>;
  simulation: {
    domainLabel: string;
    realWorldMassKg: number;
    maxSafeLoadKg: number;
    carryClass: string;
    idealAmbientRangeC: [number, number];
    activeOperatingTempC: number;
    damageOrSpoilTempC: number;
    activePeakWatts: number;
    activePeakDb: number;
  };
  patentBenchmark: {
    primaryPatentId: string;
    engineeringStandard: string;
    fidelityScorePct: number;
    keyDimensionsSpec: string;
  };
  quickTricks: AssetQuickTrick[];
}

const r4 = (v: number): number => Number((Number.isFinite(v) ? v : 0).toFixed(4));

function normalizeVec3(axis?: [number, number, number]): [number, number, number] {
  const v = axis
    ? new THREE.Vector3(axis[0], axis[1], axis[2])
    : new THREE.Vector3(0, 0, 1);
  if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z) || v.lengthSq() < 1e-8) {
    return [0, 0, 1];
  }
  v.normalize();
  return [r4(v.x), r4(v.y), r4(v.z)];
}

/**
 * Pure deterministic solver for placing a child asset onto a host socket with optional
 * coaxial separation driven by `explodeM` along the host socket's outward mechanical axis.
 */
export function computeAttachedChildTransform(
  hostSocket: PartSocket,
  childSocket: PartSocket,
  explodeM = 0,
): AttachedChildTransformResult {
  const base = computePartSocketSnapTransform(hostSocket, childSocket);
  const axis = normalizeVec3(hostSocket.axis);
  const separationM = r4(Math.max(0, Number.isFinite(explodeM) ? explodeM : 0) * 0.45);
  const pos: [number, number, number] = [
    r4(base.position[0] + axis[0] * separationM),
    r4(base.position[1] + axis[1] * separationM),
    r4(base.position[2] + axis[2] * separationM),
  ];

  return {
    compatible: base.compatible,
    position: pos,
    quaternion: base.quaternion,
    axis,
    axisAlignmentDot: base.axisAlignmentDot,
    distanceErrorM: base.distanceErrorM,
    separationM,
  };
}

const CATALOG_ID_SET = new Set(CUSTOM_PARAMETRIC_ASSETS.map((a) => a.id));

/**
 * Finds all ready-to-snap 3D mate candidates for the active host asset by merging
 * resolved host `PartSocket`s with `objectRelationships.ts` and child catalog sockets.
 */
export function findCompatibleMatesForAsset(
  hostRecipe: ProceduralRecipe,
  hostSockets: PartSocket[],
  attachedChildren: AttachedAssemblyChild[] = [],
): CompatibleMateCandidate[] {
  const hostId = hostRecipe.customAssetId ?? '';
  const rels = hostId ? getAssetRelationships(hostId) : [];

  // Collect candidate target IDs from relationships and explicit socket `connectsToId`
  const targetMeta = new Map<
    string,
    { label: string; protocol: string; summary: string; relation: string; preferredSocketType?: string }
  >();

  for (const rel of rels) {
    if (!CATALOG_ID_SET.has(rel.targetId) || rel.targetId === hostId) continue;
    if (!targetMeta.has(rel.targetId)) {
      targetMeta.set(rel.targetId, {
        label: rel.targetLabel,
        protocol: rel.protocol,
        summary: rel.summary,
        relation: rel.relation,
        preferredSocketType: rel.socketId,
      });
    }
  }

  for (const hs of hostSockets) {
    if (!hs.connectsToId || !CATALOG_ID_SET.has(hs.connectsToId) || hs.connectsToId === hostId) continue;
    if (!targetMeta.has(hs.connectsToId)) {
      const def = CUSTOM_PARAMETRIC_ASSETS.find((a) => a.id === hs.connectsToId);
      targetMeta.set(hs.connectsToId, {
        label: def?.shortLabel ?? def?.name ?? hs.connectsToId,
        protocol: hs.protocol ?? hs.socketId,
        summary: `Mates directly to ${hs.label ?? hs.id}`,
        relation: 'accepts_part',
        preferredSocketType: hs.socketId,
      });
    }
  }

  const candidates: CompatibleMateCandidate[] = [];
  const seenKey = new Set<string>();

  for (const [targetId, meta] of targetMeta.entries()) {
    const childRecipe = getDefaultCustomAssetRecipe(targetId);
    const childSockets = resolvePartSockets(childRecipe);

    let bestHostSocket: PartSocket | null = null;
    let bestChildSocket: PartSocket | null = null;
    let exactMatch = false;

    // 1. Exact compatibility match (matching socketId + complementary role + dimensions)
    outer: for (const hs of hostSockets) {
      for (const cs of childSockets) {
        const res = checkPartSocketCompatibility(hs, cs);
        if (res.compatible) {
          // Prefer sockets explicitly linked to this target when multiple match
          const directHit = hs.connectsToId === targetId || cs.connectsToId === hostId;
          bestHostSocket = hs;
          bestChildSocket = cs;
          exactMatch = true;
          if (directHit) break outer;
        }
      }
    }

    // 2. Socket type ID match or direct connectsToId match
    if (!bestHostSocket || !bestChildSocket) {
      for (const hs of hostSockets) {
        for (const cs of childSockets) {
          if (
            hs.socketId === cs.socketId ||
            hs.connectsToId === targetId ||
            cs.connectsToId === hostId
          ) {
            bestHostSocket = hs;
            bestChildSocket = cs;
            exactMatch = checkPartSocketCompatibility(hs, cs).compatible;
            break;
          }
        }
        if (bestHostSocket) break;
      }
    }

    // 3. Fallback: pair primary sockets when relationship exists in objectRelationships.ts
    if (!bestHostSocket && hostSockets.length > 0) {
      bestHostSocket =
        hostSockets.find((s) => s.socketId === meta.preferredSocketType) ?? hostSockets[0];
    }
    if (!bestChildSocket && childSockets.length > 0) {
      bestChildSocket =
        childSockets.find((s) => s.socketId === (bestHostSocket?.socketId ?? meta.preferredSocketType)) ??
        childSockets[0];
    }

    if (!bestHostSocket || !bestChildSocket) continue;

    const dedupe = `${targetId}::${bestHostSocket.id}`;
    if (seenKey.has(dedupe)) continue;
    seenKey.add(dedupe);

    const alreadyAttachedCount = attachedChildren.filter(
      (c) => c.childAssetId === targetId && c.hostSocketId === bestHostSocket!.id,
    ).length;

    candidates.push({
      targetId,
      targetLabel: meta.label,
      hostSocketId: bestHostSocket.id,
      hostSocketName: bestHostSocket.label ?? bestHostSocket.id,
      childSocketId: bestChildSocket.id,
      childSocketName: bestChildSocket.label ?? bestChildSocket.id,
      socketTypeId: bestHostSocket.socketId,
      protocol: bestHostSocket.protocol ?? meta.protocol,
      summary: meta.summary,
      relation: meta.relation,
      exactSocketMatch: exactMatch,
      alreadyAttachedCount,
    });
  }

  // Sort exact mechanical socket matches first, then alphabetically by targetLabel
  candidates.sort((a, b) => {
    if (a.exactSocketMatch !== b.exactSocketMatch) return a.exactSocketMatch ? -1 : 1;
    return a.targetLabel.localeCompare(b.targetLabel);
  });

  return candidates;
}

/**
 * Pure deterministic solver converting live Simulation Data + Condition Inputs into
 * physically grounded 3D viewport PBR material modulation parameters (aging patina,
 * organic spoilage, thermal glow, and sub-zero frost sheen).
 */
export function computeSimVisualEffects(
  simProfile: AssetSimulationProfile,
  readout: LiveSimulationReadout,
  inputs: SimulationConditionInputs,
  enabled: boolean,
): SimVisualEffectsState {
  const age = Math.max(0, Math.min(1, Number.isFinite(inputs.ageProgress01) ? inputs.ageProgress01 : 0));
  const ambient = Number.isFinite(inputs.ambientTempC) ? inputs.ambientTempC : 22;
  const surfaceTempC = Number.isFinite(readout.estimatedSurfaceTempC)
    ? readout.estimatedSurfaceTempC
    : ambient;

  if (!enabled) {
    return {
      enabled: false,
      ageProgress01: age,
      ambientTempC: ambient,
      usage: inputs.usage,
      estimatedSurfaceTempC: surfaceTempC,
      wearBlend01: 0,
      roughnessDelta: 0,
      metalnessAttenuation: 0,
      patinaHex: '#4a3d31',
      spoilageBlend01: 0,
      heatGlowIntensity: 0,
      heatGlowHex: '#ff5a1f',
      frostIntensity01: 0,
      badgeLabel: '3D Sim FX Off',
      badgeTone: 'neutral',
    };
  }

  const isPerishable = simProfile.thermal.flammability === 'spoilage_sensitive';

  // 1. Aging patina / organic spoilage wear
  const spoilageBlend01 = isPerishable ? r4(age * 0.78) : 0;
  const wearBlend01 = isPerishable ? 0 : r4(age * 0.68);
  const patinaHex = isPerishable ? '#665032' : '#4b3d2f';
  const roughnessDelta = r4(age * (isPerishable ? 0.28 : 0.34));
  const metalnessAttenuation = isPerishable ? 0 : r4(age * 0.26);

  // 2. Thermal glow (engines, brakes, weapons, ovens, overstressed electronics, critical heat)
  let heatGlowIntensity = 0;
  let heatGlowHex = '#c2410c';
  const heatLimit = Math.max(40, simProfile.thermal.damageOrSpoilTempC);
  const warmThreshold = Math.min(58, Math.max(36, heatLimit * 0.62));
  const thermalHot =
    readout.thermalStatus === 'critical' ||
    readout.thermalStatus === 'warm_stress' ||
    (inputs.usage === 'heavy' && surfaceTempC >= warmThreshold) ||
    surfaceTempC >= Math.max(68, heatLimit * 0.72);

  if (thermalHot && !isPerishable) {
    const excessRatio = Math.max(
      0,
      (surfaceTempC - warmThreshold) / Math.max(25, heatLimit - warmThreshold + 35),
    );
    const stressBonus =
      readout.thermalStatus === 'critical'
        ? 0.45
        : readout.thermalStatus === 'warm_stress'
          ? 0.22
          : inputs.usage === 'heavy'
            ? 0.16
            : 0;
    heatGlowIntensity = r4(Math.min(1.25, 0.14 + excessRatio * 0.75 + stressBonus));
    if (heatGlowIntensity >= 0.85 || surfaceTempC >= 160) {
      heatGlowHex = '#ff6b1a'; // Molten amber-orange
    } else if (heatGlowIntensity >= 0.45 || surfaceTempC >= 95) {
      heatGlowHex = '#ea580c'; // Cherry-orange
    } else {
      heatGlowHex = '#b91c1c'; // Warm deep crimson
    }
  } else if (isPerishable && (readout.thermalStatus === 'critical' || readout.thermalStatus === 'warm_stress')) {
    // Perishable heat stress manifests as warm wilt/browning rather than incandescent glow
    heatGlowIntensity = 0;
  }

  // 3. Sub-zero frost sheen
  let frostIntensity01 = 0;
  if (ambient <= 0 || readout.thermalStatus === 'cold_stress') {
    const coldDepth = Math.max(0, (2 - ambient) / 22);
    frostIntensity01 = r4(
      Math.min(0.72, 0.14 + coldDepth * 0.52 + (readout.thermalStatus === 'cold_stress' ? 0.12 : 0)),
    );
  }

  // 4. Dominant live badge
  let badgeLabel = 'Factory Fresh';
  let badgeTone: SimVisualEffectsState['badgeTone'] = 'neutral';
  if (heatGlowIntensity >= 0.2) {
    badgeLabel = `Thermal Glow ${Math.round(surfaceTempC)}°C`;
    badgeTone = 'hot';
  } else if (frostIntensity01 >= 0.18) {
    badgeLabel = `Frost Sheen ${Math.round(ambient)}°C`;
    badgeTone = 'cold';
  } else if (spoilageBlend01 >= 0.08) {
    badgeLabel = `Bio Aging ${Math.round(age * 100)}%`;
    badgeTone = 'spoil';
  } else if (wearBlend01 >= 0.06) {
    badgeLabel = `Aged Patina ${Math.round(age * 100)}%`;
    badgeTone = 'aged';
  }

  return {
    enabled: true,
    ageProgress01: age,
    ambientTempC: ambient,
    usage: inputs.usage,
    estimatedSurfaceTempC: surfaceTempC,
    wearBlend01,
    roughnessDelta,
    metalnessAttenuation,
    patinaHex,
    spoilageBlend01,
    heatGlowIntensity,
    heatGlowHex,
    frostIntensity01,
    badgeLabel,
    badgeTone,
  };
}

/**
 * Builds the deterministic "Everyone and Every Robot" JSON Assembly & Telemetry Graph
 * so robotics pipelines, game engines, and human engineers share one exact meter-scale contract.
 */
export function buildMachineAssemblyManifest(
  hostRecipe: ProceduralRecipe,
  hostSockets: PartSocket[],
  vrmAnchors: VrmAnchor[],
  attachedChildren: AttachedAssemblyChild[],
  simProfile: AssetSimulationProfile,
  patentRef: PatentReferenceProfile,
  categoryHint?: string,
): MachineAssemblyManifest {
  return {
    schema: 'MERAKI_ROBOT_ASSEMBLY_v1.0',
    units: 'meters_y_up',
    coordinateSystem: 'right_handed_threejs',
    generatedAtIso: new Date().toISOString(),
    host: {
      assetId: hostRecipe.customAssetId ?? hostRecipe.family,
      name: hostRecipe.name,
      seed: hostRecipe.seed,
      family: hostRecipe.family,
      explodeM: r4(hostRecipe.constructionTiers.explodeM ?? 0),
      partSockets: hostSockets,
      vrmKinematicSockets: vrmAnchors,
    },
    attachments: attachedChildren.map((c) => ({
      attachmentId: c.attachmentId,
      childAssetId: c.childAssetId,
      childLabel: c.childLabel,
      hostSocketId: c.hostSocketId,
      childSocketId: c.childSocketId,
      socketTypeId: c.socketTypeId,
      protocol: c.protocol,
      seed: c.seed,
      positionM: c.positionM,
      quaternionXYZW: c.quaternion,
      coaxialAxis: c.axis,
      distanceErrorM: c.distanceErrorM,
      compatible: c.compatible,
      placementMode: c.placementMode ?? 'socket',
      ...(c.skuNumber ? { skuNumber: c.skuNumber } : {}),
    })),
    simulation: {
      domainLabel: simProfile.domainLabel,
      realWorldMassKg: simProfile.structural.realWorldMassKg,
      maxSafeLoadKg: simProfile.structural.maxSafeLoadKg,
      carryClass: simProfile.structural.carryClass,
      idealAmbientRangeC: simProfile.thermal.idealAmbientRangeC,
      activeOperatingTempC: simProfile.thermal.activeOperatingTempC,
      damageOrSpoilTempC: simProfile.thermal.damageOrSpoilTempC,
      activePeakWatts: simProfile.energy.activePeakWatts,
      activePeakDb: simProfile.acoustics.activePeakDb,
    },
    patentBenchmark: {
      primaryPatentId: patentRef.primaryPatentId,
      engineeringStandard: patentRef.engineeringStandard,
      fidelityScorePct: patentRef.fidelityScorePct,
      keyDimensionsSpec: patentRef.keyDimensionsSpec,
    },
    quickTricks: getAssetQuickTricks(hostRecipe, categoryHint),
  };
}
