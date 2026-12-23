import type { AssetSimulationProfile } from './simulationData';
import type {
  KinematicConstraintSpec,
  PartSocket,
  ProceduralRecipe,
  SanityGateReport,
  SynthesizedColliderSet,
  VrmAnchor,
} from '../types/recipe';

export interface AssetEngineeringTidbits {
  metricDimsLabel: string;
  imperialDimsLabel: string;
  footprintM2: number;
  volumeLiters: number;
  bulkDensityKgM3: number;
  humanScaleNote: string;
  comHeightCm: number;
  tipAngleDeg: number;
  stabilityLabel: 'Rock-Solid' | 'Stable' | 'Tall / Narrow';
  groundPressureKpa: number;
  groundPressurePsi: number;
  nearestMusicalNote: string;
  foleySummary: string;
  physicsSummary: string;
  estimatedGlbKb: number;
  budgetSummary: string;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export function frequencyToMusicalNote(hz: number): string {
  if (!Number.isFinite(hz) || hz <= 16) return 'Sub-20Hz';
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  const clamped = Math.max(0, Math.min(127, midi));
  const name = NOTE_NAMES[clamped % 12];
  const octave = Math.floor(clamped / 12) - 1;
  return `${name}${octave}`;
}

export function formatMetersAsImperial(m: number): string {
  const totalIn = Math.max(0, m * 39.3701);
  if (totalIn < 24) {
    return `${totalIn.toFixed(1)}"`;
  }
  const ft = Math.floor(totalIn / 12);
  const remIn = Math.round(totalIn - ft * 12);
  if (remIn === 12) return `${ft + 1}'0"`;
  return `${ft}'${remIn}"`;
}

/**
 * Computes real-world engineering, stability, acoustics, and game-engine tidbits
 * directly from the live grounded asset bounds, collider set, recipe, and sim profile.
 */
export function computeAssetEngineeringTidbits(
  recipe: ProceduralRecipe,
  simProfile: AssetSimulationProfile,
  sanityReport?: SanityGateReport | null,
  colliders?: SynthesizedColliderSet | null,
): AssetEngineeringTidbits {
  const w = Math.max(0.01, sanityReport?.boundsM.w ?? 0.6);
  const h = Math.max(0.01, sanityReport?.boundsM.h ?? 0.6);
  const d = Math.max(0.01, sanityReport?.boundsM.d ?? 0.6);

  const footprintM2 = Number((w * d).toFixed(3));
  const bboxVolM3 = Math.max(0.0001, w * h * d);
  const effectiveVolM3 = Math.max(
    0.0001,
    colliders?.totalColliderVolumeM3 && colliders.totalColliderVolumeM3 > 0
      ? colliders.totalColliderVolumeM3
      : bboxVolM3 * 0.55,
  );
  const volumeLiters = Number((effectiveVolM3 * 1000).toFixed(effectiveVolM3 < 0.02 ? 2 : 1));

  const massKg = Math.max(0.005, simProfile.structural.realWorldMassKg || recipe.physicsParams.massKg);
  const bulkDensityKgM3 = Math.round(massKg / effectiveVolM3);

  const humanRatio = h / 1.7;
  const humanScaleNote =
    Math.max(w, h, d) < 0.16
      ? 'Palm-sized handheld'
      : humanRatio < 0.35
        ? `${Math.round(humanRatio * 100)}% of 1.70m human height`
        : humanRatio < 1.15
          ? `${humanRatio.toFixed(2)}× 1.70m human height`
          : `${humanRatio.toFixed(1)}× human height (tall rig)`;

  const comHeightM = h * 0.44;
  const comHeightCm = Number((comHeightM * 100).toFixed(1));
  const minBaseHalf = Math.min(w, d) * 0.5;
  const tipAngleDeg = Math.round(Math.atan2(minBaseHalf, Math.max(0.01, comHeightM)) * (180 / Math.PI));
  const stabilityLabel: AssetEngineeringTidbits['stabilityLabel'] =
    tipAngleDeg >= 38 ? 'Rock-Solid' : tipAngleDeg >= 20 ? 'Stable' : 'Tall / Narrow';

  const contactAreaM2 = Math.max(0.0025, footprintM2 * 0.35);
  const groundPressureKpa = Number(((massKg * 9.81) / contactAreaM2 / 1000).toFixed(1));
  const groundPressurePsi = Number((groundPressureKpa * 0.145038).toFixed(2));

  const hz = recipe.audioParams.baseFreqHz;
  const nearestMusicalNote = frequencyToMusicalNote(hz);
  const foleySummary = `${Math.round(hz)} Hz (${nearestMusicalNote}) · Q ${recipe.audioParams.resonance.toFixed(2)} · ${recipe.audioParams.decaySec.toFixed(2)}s decay`;
  const physicsSummary = `μ ${recipe.physicsParams.friction.toFixed(2)} friction · e ${recipe.physicsParams.restitution.toFixed(2)} bounce · ${recipe.physicsParams.damping.toFixed(2)} damp`;

  const tris = sanityReport?.triangles ?? 0;
  const draws = sanityReport?.drawCalls ?? 0;
  const tightness = sanityReport?.tightnessRatioPct ?? colliders?.tightnessRatioPct ?? 0;
  const estimatedGlbKb = Math.max(12, Math.round((tris * 44 + draws * 1200) / 1024));
  const budgetSummary = `${tris.toLocaleString()} tris · ${draws} draws · ${tightness}% collider fit · ~${estimatedGlbKb} KB GLB`;

  return {
    metricDimsLabel: `${w.toFixed(2)} × ${h.toFixed(2)} × ${d.toFixed(2)} m`,
    imperialDimsLabel: `${formatMetersAsImperial(w)} × ${formatMetersAsImperial(h)} × ${formatMetersAsImperial(d)}`,
    footprintM2,
    volumeLiters,
    bulkDensityKgM3,
    humanScaleNote,
    comHeightCm,
    tipAngleDeg,
    stabilityLabel,
    groundPressureKpa,
    groundPressurePsi,
    nearestMusicalNote,
    foleySummary,
    physicsSummary,
    estimatedGlbKb,
    budgetSummary,
  };
}

export function formatPartSocketSpecSummary(socket: PartSocket): string {
  const sp = socket.interfaceSpec;
  const parts: string[] = [];
  if (sp?.boltCount) parts.push(`${sp.boltCount}-lug`);
  if (sp?.boltCircleM) parts.push(`Ø${(sp.boltCircleM * 1000).toFixed(1)}mm PCD`);
  if (sp?.boreDiameterM) parts.push(`Ø${(sp.boreDiameterM * 1000).toFixed(1)}mm bore`);
  if (sp?.shaftDiameterM) parts.push(`Ø${(sp.shaftDiameterM * 1000).toFixed(1)}mm shaft`);
  if (sp?.outerDiameterM && !sp.boltCircleM) parts.push(`Ø${(sp.outerDiameterM * 1000).toFixed(1)}mm OD`);
  if (sp?.widthM) parts.push(`${(sp.widthM * 1000).toFixed(0)}mm slot`);
  if (sp?.clearanceM) parts.push(`±${(sp.clearanceM * 1000).toFixed(1)}mm tol`);
  return parts.length > 0 ? parts.join(' · ') : `axis (${socket.axis.map((v) => v.toFixed(1)).join(', ')})`;
}

export function formatKinematicConstraintSummary(spec?: KinematicConstraintSpec): string {
  if (!spec) return 'Free mount';
  const snapCm = Math.round(spec.snapToleranceM * 100);
  const lockStr = spec.autoLock ? `Lock ±${snapCm}cm` : `Snap ±${snapCm}cm`;
  const breakStr = spec.breakForceN ? ` · Break ${spec.breakForceN}N` : '';

  switch (spec.type) {
    case 'fixed_lock':
      return `Fixed 0-DOF · ${lockStr}${breakStr}`;
    case 'hinge_1dof': {
      const [lo, hi] = spec.hingeLimitsDeg ?? [-45, 45];
      return `Hinge 1-DOF · ${lo}°..${hi}° · ${lockStr}${breakStr}`;
    }
    case 'ball_socket_3dof': {
      const sw = spec.swingLimitDeg ?? 55;
      const [t0, t1] = spec.twistLimitDeg ?? [-80, 80];
      return `Ball 3-DOF · ${sw}° cone / ${t0}°..${t1}° twist · ${lockStr}${breakStr}`;
    }
    case 'prismatic_slide': {
      const [m0, m1] = spec.linearLimitM ?? [0, 0.1];
      return `Slide 1-DOF · ${(m0 * 100).toFixed(1)}–${(m1 * 100).toFixed(1)}cm · ${lockStr}${breakStr}`;
    }
    case 'planar_2dof': {
      const [hx, hz] = spec.planarHalfExtentsM ?? [0.2, 0.2];
      return `Planar 2-DOF · ±${Math.round(hx * 100)}×${Math.round(hz * 100)}cm · ${lockStr}`;
    }
    case 'spring_tether': {
      const rCm = ((spec.linearLimitM?.[1] ?? 0.05) * 100).toFixed(1);
      return `Spring Tether · ${rCm}cm / ${spec.swingLimitDeg ?? 28}° · ${lockStr}${breakStr}`;
    }
  }
}

/**
 * Matches relevant part sockets and VRM kinematic anchors to a clicked 3D sub-part
 * using deterministic token overlap so the Sub-Part Inspector shows live socket specs.
 */
export function matchSocketsForSubPart(
  partLabel: string,
  partId: string,
  partSockets: PartSocket[] = [],
  vrmAnchors: VrmAnchor[] = [],
): { matchedPartSockets: PartSocket[]; matchedVrmAnchors: VrmAnchor[] } {
  const haystack = `${partLabel} ${partId}`.toLowerCase();
  const tokens = haystack
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !['mesh', 'part', 'tier', 'group', 'main', 'unit', 'body'].includes(t));

  const scoreText = (text: string): number => {
    const low = text.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (low.includes(tok)) score += 1;
    }
    return score;
  };

  const matchedPartSockets = partSockets
    .filter((s) => scoreText(`${s.id} ${s.socketId} ${s.label ?? ''} ${s.protocol ?? ''}`) > 0)
    .slice(0, 2);

  const matchedVrmAnchors = vrmAnchors
    .filter((a) => scoreText(`${a.id} ${a.role} ${a.label ?? ''} ${a.gripPose ?? ''}`) > 0)
    .slice(0, 2);

  return { matchedPartSockets, matchedVrmAnchors };
}
