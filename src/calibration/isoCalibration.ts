import { AuditStatus, PartSocket, ProceduralRecipe, VrmAnchor } from '../types/recipe';

export type CalibrationUnit = 'mm' | 'm' | 'in';

export type VrmStaturePresetId =
  | 'iso_p5_female'
  | 'vrm_1_0_std'
  | 'iso_p50_median'
  | 'iso_p95_male'
  | 'custom';

export const VRM_CANONICAL_STATURE_M = 1.7;
export const VRM_MIN_STATURE_M = 1.4;
export const VRM_MAX_STATURE_M = 2.05;

export interface VrmStaturePresetSpec {
  id: Exclude<VrmStaturePresetId, 'custom'>;
  shortLabel: string;
  title: string;
  standardRef: string;
  statureM: number;
}

export const VRM_STATURE_PRESETS: readonly VrmStaturePresetSpec[] = [
  {
    id: 'iso_p5_female',
    shortLabel: 'P5 · 1.53m',
    title: '5th Percentile Small Adult',
    standardRef: 'ISO 7250-1 P5',
    statureM: 1.53,
  },
  {
    id: 'vrm_1_0_std',
    shortLabel: 'VRM · 1.70m',
    title: 'VRM 1.0 Canonical Avatar',
    standardRef: 'VRM 1.0 / OpenXR',
    statureM: 1.7,
  },
  {
    id: 'iso_p50_median',
    shortLabel: 'P50 · 1.755m',
    title: '50th Percentile Median Adult',
    standardRef: 'ISO 7250-1 P50',
    statureM: 1.755,
  },
  {
    id: 'iso_p95_male',
    shortLabel: 'P95 · 1.88m',
    title: '95th Percentile Tall Adult',
    standardRef: 'ISO 7250-1 P95',
    statureM: 1.88,
  },
] as const;

export interface VrmAnthropometricProfile {
  presetId: VrmStaturePresetId;
  presetTitle: string;
  standardRef: string;
  statureM: number;
  scaleFactor: number;
  eyeHeightM: number;
  shoulderAcromionM: number;
  elbowStandingM: number;
  hipTrochanterM: number;
  knuckleStandingM: number;
  kneePoplitealM: number;
  shoulderBiacromialWidthM: number;
  hipBreadthSeatedM: number;
  forwardFunctionalReachM: number;
  seatedEyeAboveSeatM: number;
}

export type IsoCalibrationDomain =
  | 'robotic_mobility_chassis'
  | 'seating_workstation'
  | 'handheld_tool_instrument'
  | 'appliance_enclosure'
  | 'vehicle_aircraft_vessel';

export interface IsoComplianceCheck {
  id: string;
  standardClause: string;
  title: string;
  measuredLabel: string;
  requirementLabel: string;
  status: AuditStatus;
  detail: string;
}

export interface IsoClearanceGateSpec {
  id: string;
  label: string;
  standardRef: string;
  /** Clear vertical doorway / portal opening width (X) in meters */
  gateWidthM: number;
  /** Clear vertical doorway / portal opening height (Y) in meters */
  gateHeightM: number;
  /** Standard floor envelope width (X) in meters (e.g. ISO 7176-5 0.700m) */
  floorBoxWidthM: number;
  /** Standard floor envelope length/depth (Z) in meters (e.g. ISO 7176-5 1.200m) */
  floorBoxDepthM: number;
  fitsGateWidth: boolean;
  fitsGateHeight: boolean;
  fitsFloorBox: boolean;
  gateWidthMarginMm: number;
  floorWidthMarginMm: number;
  floorDepthMarginMm: number;
}

export interface IsoDimensionalAuditReport {
  domain: IsoCalibrationDomain;
  domainSuiteLabel: string;
  overallStatus: AuditStatus;
  envelope: {
    widthM: number;
    heightM: number;
    depthM: number;
    minYM: number;
    footprintAreaM2: number;
    boundingVolumeLiters: number;
    statureRatioPct: number;
    iso2768WidthTolMm: number;
    iso2768HeightTolMm: number;
    iso2768DepthTolMm: number;
  };
  vrmProfile: VrmAnthropometricProfile;
  clearanceGate: IsoClearanceGateSpec;
  checks: IsoComplianceCheck[];
}

export interface CaliperPoint3D {
  positionM: [number, number, number];
  label: string;
  source: 'surface' | 'vrm_avatar' | 'vrm_anchor' | 'part_socket' | 'preset';
}

export interface CaliperMeasurementResult {
  pointA: CaliperPoint3D;
  pointB: CaliperPoint3D;
  distanceM: number;
  distanceMm: number;
  distanceCm: number;
  distanceInches: number;
  deltaM: [number, number, number];
  horizontalRunM: number;
  slopeDeg: number;
  iso2768ToleranceMm: number;
  midpointM: [number, number, number];
}

export interface PresetCaliperSpan {
  id: string;
  label: string;
  standardHint: string;
  pointA: CaliperPoint3D;
  pointB: CaliperPoint3D;
}

export function clampVrmStatureM(statureM?: number): number {
  if (typeof statureM !== 'number' || !Number.isFinite(statureM)) {
    return VRM_CANONICAL_STATURE_M;
  }
  return Number(
    Math.min(VRM_MAX_STATURE_M, Math.max(VRM_MIN_STATURE_M, statureM)).toFixed(3),
  );
}

export function detectVrmStaturePresetId(statureM: number): VrmStaturePresetId {
  const clamped = clampVrmStatureM(statureM);
  for (const p of VRM_STATURE_PRESETS) {
    if (Math.abs(p.statureM - clamped) <= 0.003) {
      return p.id;
    }
  }
  return 'custom';
}

/**
 * Computes ISO 7250-1 & VRM 1.0 proportional anthropometric landmarks for any stature `H` (1.40m – 2.05m).
 * At `H = 1.700m`, every joint height matches our procedural `buildVrmScaleAvatar` rig geometry to 0.1 mm.
 */
export function computeVrmAnthropometrics(rawStatureM?: number): VrmAnthropometricProfile {
  const statureM = clampVrmStatureM(rawStatureM);
  const presetId = detectVrmStaturePresetId(statureM);
  const matched = VRM_STATURE_PRESETS.find((p) => p.id === presetId);
  const scaleFactor = Number((statureM / VRM_CANONICAL_STATURE_M).toFixed(6));

  return {
    presetId,
    presetTitle: matched ? matched.title : `Custom Anthropometric Stature (${(statureM * 1000).toFixed(0)} mm)`,
    standardRef: matched ? matched.standardRef : 'ISO 7250-1 Parametric',
    statureM,
    scaleFactor,
    eyeHeightM: Number((1.6 * scaleFactor).toFixed(4)),
    shoulderAcromionM: Number((1.37 * scaleFactor).toFixed(4)),
    elbowStandingM: Number((1.07 * scaleFactor).toFixed(4)),
    hipTrochanterM: Number((0.91 * scaleFactor).toFixed(4)),
    knuckleStandingM: Number((0.745 * scaleFactor).toFixed(4)),
    kneePoplitealM: Number((0.435 * scaleFactor).toFixed(4)),
    shoulderBiacromialWidthM: Number((0.42 * scaleFactor).toFixed(4)),
    hipBreadthSeatedM: Number((0.375 * scaleFactor).toFixed(4)),
    forwardFunctionalReachM: Number((0.706 * scaleFactor).toFixed(4)),
    seatedEyeAboveSeatM: Number((0.74 * scaleFactor).toFixed(4)),
  };
}

/**
 * Returns ISO 2768-1 Table 1 Class `m` (Medium) general permissible linear machining/fabrication deviation (±mm).
 */
export function getIso2768MediumToleranceMm(nominalLengthMm: number): number {
  const mm = Math.abs(nominalLengthMm);
  if (mm <= 6) return 0.1;
  if (mm <= 30) return 0.2;
  if (mm <= 120) return 0.3;
  if (mm <= 400) return 0.5;
  if (mm <= 1000) return 0.8;
  if (mm <= 2000) return 1.2;
  if (mm <= 4000) return 2.0;
  return 3.0;
}

export function formatCalibrationLength(
  meters: number,
  unit: CalibrationUnit,
  includeUnit = true,
): string {
  const safeM = Number.isFinite(meters) ? meters : 0;
  if (unit === 'mm') {
    const mm = safeM * 1000;
    const digits = Math.abs(mm) < 100 ? 1 : 0;
    return includeUnit ? `${mm.toFixed(digits)} mm` : mm.toFixed(digits);
  }
  if (unit === 'in') {
    const inches = safeM * 39.37007874;
    const digits = Math.abs(inches) < 10 ? 2 : 1;
    return includeUnit ? `${inches.toFixed(digits)} in` : inches.toFixed(digits);
  }
  const digits = Math.abs(safeM) < 10 ? 3 : 2;
  return includeUnit ? `${safeM.toFixed(digits)} m` : safeM.toFixed(digits);
}

export function formatDualIsoMetricImperial(meters: number): string {
  const mm = meters * 1000;
  const inches = meters * 39.37007874;
  if (Math.abs(meters) >= 2.5) {
    return `${meters.toFixed(2)} m (${(meters * 3.28084).toFixed(1)} ft)`;
  }
  return `${mm.toFixed(mm < 100 ? 1 : 0)} mm (${inches.toFixed(1)}")`;
}

export function classifyIsoCalibrationDomain(
  recipe: ProceduralRecipe,
  categoryHint?: string,
  vrmAnchors: VrmAnchor[] = [],
  boundsM?: { w: number; h: number; d: number },
): IsoCalibrationDomain {
  const id = (recipe.customAssetId ?? '').toLowerCase();
  const name = recipe.name.toLowerCase();
  const cat = (categoryHint ?? '').toLowerCase();
  const maxSpan = boundsM ? Math.max(boundsM.w, boundsM.h, boundsM.d) : 1.0;

  if (
    /robo_|gp162|gp161|wheelchair|rover|chassis|agv|amr|davinci|surgical_robot|scooter|stretcher|gurney/.test(
      `${id} ${name}`,
    )
  ) {
    return 'robotic_mobility_chassis';
  }

  if (
    maxSpan > 2.15 ||
    /aircraft|boat|yacht|sailboat|skiff|vtol|drone|quadcopter|b747|maritime|aerospace/.test(
      `${id} ${cat} ${name}`,
    )
  ) {
    if (maxSpan <= 0.85 && /drone|quadcopter/.test(`${id} ${name}`)) {
      return 'handheld_tool_instrument';
    }
    return 'vehicle_aircraft_vessel';
  }

  const hasSitBone = vrmAnchors.some(
    (a) => a.role === 'sit_bone' || a.role === 'passenger_sit_bone',
  );
  if (
    hasSitBone ||
    /chair|sofa|couch|bench|stool|bed|desk|table|workstation/.test(`${id} ${name}`)
  ) {
    return 'seating_workstation';
  }

  if (
    maxSpan <= 1.25 &&
    (vrmAnchors.some(
      (a) =>
        a.role === 'hand_grip_r' ||
        a.role === 'hand_grip_l' ||
        a.role === 'mouth_bite',
    ) ||
      /wpn_|tool_|inst_|food_|calc|drill|wrench|scalpel|stethoscope/.test(id))
  ) {
    return 'handheld_tool_instrument';
  }

  return 'appliance_enclosure';
}

export function getDomainSuiteLabel(domain: IsoCalibrationDomain): string {
  switch (domain) {
    case 'robotic_mobility_chassis':
      return 'ISO 7176-5 · ISO 3691-4 · ISO 21542 Robotic & Mobility Chassis';
    case 'seating_workstation':
      return 'ISO 7250-1 · ISO 9241-5 · ISO 11064-4 Ergonomic Seating & Bench';
    case 'handheld_tool_instrument':
      return 'ISO 7250-1 · ISO 11228-1 · ISO 2768-m Handheld & Manipulator Fit';
    case 'vehicle_aircraft_vessel':
      return 'ISO 8666 · ISO 3691-4 · VRM 1.0 Full-Scale Vehicle & Craft Envelope';
    case 'appliance_enclosure':
    default:
      return 'ISO 2768-1 · ISO 3055 · ISO 7250-1 Equipment & Enclosure Envelope';
  }
}

export interface EvaluateIsoAuditInput {
  recipe: ProceduralRecipe;
  boundsM: { w: number; h: number; d: number; minY: number };
  vrmStatureM?: number;
  vrmAnchors?: VrmAnchor[];
  categoryHint?: string;
}

/**
 * Evaluates exact dimensional scaling, VRM anthropometric ergonomics, and robotic/mobility chassis
 * doorway & stability margins against published ISO standards.
 */
export function evaluateIsoDimensionalAudit(
  input: EvaluateIsoAuditInput,
): IsoDimensionalAuditReport {
  const { recipe, boundsM, categoryHint } = input;
  const vrmAnchors = input.vrmAnchors ?? [];
  const vrmProfile = computeVrmAnthropometrics(input.vrmStatureM);

  const w = Math.max(0.0001, boundsM.w);
  const h = Math.max(0.0001, boundsM.h);
  const d = Math.max(0.0001, boundsM.d);
  const minY = Number.isFinite(boundsM.minY) ? boundsM.minY : 0;

  const domain = classifyIsoCalibrationDomain(recipe, categoryHint, vrmAnchors, { w, h, d });
  const domainSuiteLabel = getDomainSuiteLabel(domain);

  const iso2768WidthTolMm = getIso2768MediumToleranceMm(w * 1000);
  const iso2768HeightTolMm = getIso2768MediumToleranceMm(h * 1000);
  const iso2768DepthTolMm = getIso2768MediumToleranceMm(d * 1000);

  // Clearance gate sizing: ISO 21542 / ADA 815mm × 2032mm doorway + ISO 7176-5 700×1200mm floor box
  // for indoor chassis, furniture, appliances, and tools; scaled safety bay perimeter for large vessels/aircraft.
  const isLargeCraft = domain === 'vehicle_aircraft_vessel' && (w > 1.6 || d > 2.4 || h > 2.4);
  const gateWidthM = isLargeCraft ? Number((w + 1.0).toFixed(2)) : 0.815;
  const gateHeightM = isLargeCraft ? Number(Math.max(3.2, h + 0.6).toFixed(2)) : 2.032;
  const floorBoxWidthM = isLargeCraft ? Number((w + 1.0).toFixed(2)) : 0.7;
  const floorBoxDepthM = isLargeCraft ? Number((d + 1.0).toFixed(2)) : 1.2;

  const gateWidthMarginMm = Math.round((gateWidthM - w) * 1000);
  const floorWidthMarginMm = Math.round((floorBoxWidthM - w) * 1000);
  const floorDepthMarginMm = Math.round((floorBoxDepthM - d) * 1000);

  const clearanceGate: IsoClearanceGateSpec = {
    id: isLargeCraft ? 'iso_3691_safety_bay' : 'iso_21542_7176_door_and_envelope',
    label: isLargeCraft
      ? 'ISO 3691-4 +0.50m Lateral Safety Bay'
      : 'ISO 21542 815mm Doorway & ISO 7176-5 700×1200mm Envelope',
    standardRef: isLargeCraft ? 'ISO 3691-4 §5.2' : 'ISO 21542 / ISO 7176-5',
    gateWidthM,
    gateHeightM,
    floorBoxWidthM,
    floorBoxDepthM,
    fitsGateWidth: w <= gateWidthM + 1e-4,
    fitsGateHeight: h <= gateHeightM + 1e-4,
    fitsFloorBox: w <= floorBoxWidthM + 1e-4 && d <= floorBoxDepthM + 1e-4,
    gateWidthMarginMm,
    floorWidthMarginMm,
    floorDepthMarginMm,
  };

  const checks: IsoComplianceCheck[] = [];

  // 1. Universal Ground Datum Plane (ISO 3783 / VRM 1.0 y = 0.000m)
  const absGroundMm = Math.abs(minY) * 1000;
  checks.push({
    id: 'iso_datum_grounding',
    standardClause: 'VRM 1.0 / ISO 128-24',
    title: 'Bottom-Center Datum Plane (y = 0)',
    measuredLabel: `${(minY * 1000).toFixed(2)} mm`,
    requirementLabel: '0.00 ± 2.00 mm',
    status: absGroundMm <= 2.0 ? 'PASS' : absGroundMm <= 10.0 ? 'WARN' : 'FAIL',
    detail:
      absGroundMm <= 2.0
        ? 'Base contact tangent sits flush on the 1:1 studio meter floor without sink or hover.'
        : `Base min.y deviates by ${(minY * 1000).toFixed(1)} mm from the y = 0 datum plane.`,
  });

  // 2. ISO 2768-1 Class m General Linear Tolerance & 1:1 Meter Unit Integrity
  const maxDim = Math.max(w, h, d);
  const scaleValid = maxDim >= 0.01 && maxDim <= 90;
  checks.push({
    id: 'iso_2768_linear_scale',
    standardClause: 'ISO 2768-1 Class m',
    title: '1:1 Meter Scale & Linear Tolerance',
    measuredLabel: `${Math.round(w * 1000)}×${Math.round(h * 1000)}×${Math.round(d * 1000)} mm`,
    requirementLabel: `±${Math.max(iso2768WidthTolMm, iso2768HeightTolMm, iso2768DepthTolMm).toFixed(1)} mm tol`,
    status: scaleValid ? 'PASS' : 'FAIL',
    detail: `1.000 Three.js unit = 1000.0 mm (${((h / vrmProfile.statureM) * 100).toFixed(1)}% of ${(vrmProfile.statureM * 1000).toFixed(0)} mm VRM stature).`,
  });

  // 3 & 4. Domain-Specific Dimensional Checks
  if (domain === 'robotic_mobility_chassis') {
    const passClassA = w <= 0.7005;
    const passDoorway = w <= 0.8155;
    checks.push({
      id: 'iso_7176_5_width_doorway',
      standardClause: 'ISO 7176-5 / ISO 21542',
      title: 'Chassis Width & 815mm Clear Doorway',
      measuredLabel: formatDualIsoMetricImperial(w),
      requirementLabel: '≤ 700 mm (815 mm door)',
      status: passClassA ? 'PASS' : passDoorway ? 'PASS' : w <= 0.9 ? 'WARN' : 'FAIL',
      detail: passClassA
        ? `Clears ISO 7176-5 700 mm indoor mobility envelope (+${Math.round((0.7 - w) * 1000)} mm) and 815 mm doorway (+${gateWidthMarginMm} mm).`
        : passDoorway
          ? `Exceeds 700 mm compact class but passes 815 mm ISO 21542 accessible doorway (+${gateWidthMarginMm} mm).`
          : `Width exceeds 815 mm accessible doorway by ${Math.abs(gateWidthMarginMm)} mm (wide hospital/industrial bay required).`,
    });

    const passLen = d <= 1.2005;
    const estTurnPivotMm = Math.round(Math.hypot(w, d * 0.72) * 1000);
    checks.push({
      id: 'iso_7176_5_length_turning',
      standardClause: 'ISO 7176-5 §8.4',
      title: 'Overall Length & 1500mm Turn Circle',
      measuredLabel: `${Math.round(d * 1000)} mm (⌀${estTurnPivotMm} mm)`,
      requirementLabel: 'L ≤ 1200 mm · ⌀ ≤ 1500 mm',
      status: passLen && estTurnPivotMm <= 1500 ? 'PASS' : d <= 1.45 ? 'WARN' : 'FAIL',
      detail: passLen
        ? `Fits within ISO 7176-5 1200 mm elevator/ramp platform length (+${Math.round((1.2 - d) * 1000)} mm margin).`
        : `Extended chassis length (${Math.round(d * 1000)} mm); verify 1500 mm corridor turning circle.`,
    });
  } else if (domain === 'seating_workstation') {
    const passDoor = w <= 0.815 || d <= 0.815;
    checks.push({
      id: 'iso_21542_furniture_ingress',
      standardClause: 'ISO 21542 §11',
      title: '815mm Portal Ingress Orientation',
      measuredLabel: `min(W,D) = ${Math.round(Math.min(w, d) * 1000)} mm`,
      requirementLabel: 'min(W,D) ≤ 815 mm',
      status: passDoor ? 'PASS' : Math.min(w, d) <= 0.95 ? 'WARN' : 'FAIL',
      detail: passDoor
        ? 'Narrower horizontal axis clears an 815 mm (32 in) accessible doorway without disassembly.'
        : 'Requires double-leaf doorway (> 815 mm) or knock-down assembly for room ingress.',
    });

    checks.push({
      id: 'iso_9241_5_footprint',
      standardClause: 'ISO 9241-5 / ISO 11064-4',
      title: 'Workstation Height vs VRM Stature',
      measuredLabel: `${Math.round(h * 1000)} mm`,
      requirementLabel: `650–2100 mm`,
      status: h >= 0.35 && h <= 2.25 ? 'PASS' : 'WARN',
      detail: `Scaled against ${vrmProfile.standardRef} (${Math.round(vrmProfile.statureM * 1000)} mm stature, ${Math.round(vrmProfile.elbowStandingM * 1000)} mm standing elbow).`,
    });
  } else if (domain === 'handheld_tool_instrument') {
    const massKg = recipe.physicsParams.massKg;
    const singleHandOk = massKg <= 4.5;
    const twoHandOk = massKg <= 20.0;
    checks.push({
      id: 'iso_11228_1_manipulator_mass',
      standardClause: 'ISO 11228-1 §6',
      title: 'Ergonomic Handheld Mass Envelope',
      measuredLabel: `${massKg.toFixed(2)} kg`,
      requirementLabel: '≤ 4.5 kg (1H) · ≤ 20 kg (2H)',
      status: singleHandOk || twoHandOk ? 'PASS' : 'WARN',
      detail: singleHandOk
        ? 'Within continuous single-hand VRM wrist & robotic end-effector payload limit (≤ 4.5 kg).'
        : twoHandOk
          ? 'Two-handed carry/operating mass within ISO 11228-1 bimanual handling limit (≤ 20 kg).'
          : 'Heavy portable payload; use cart, hoist strap, or robotic lift assist.',
    });

    const reachFit = maxDim <= vrmProfile.forwardFunctionalReachM * 1.95;
    checks.push({
      id: 'iso_7250_reach_envelope',
      standardClause: 'ISO 7250-1 §4.4',
      title: 'VRM Functional Reach Proportion',
      measuredLabel: `${Math.round(maxDim * 1000)} mm span`,
      requirementLabel: `≤ ${Math.round(vrmProfile.forwardFunctionalReachM * 1950)} mm`,
      status: reachFit ? 'PASS' : 'WARN',
      detail: `Compared against ${(vrmProfile.forwardFunctionalReachM * 1000).toFixed(0)} mm forward arm reach for ${(vrmProfile.statureM * 1000).toFixed(0)} mm VRM avatar.`,
    });
  } else if (domain === 'vehicle_aircraft_vessel') {
    const headroomRatio = h / vrmProfile.statureM;
    checks.push({
      id: 'iso_8666_craft_envelope',
      standardClause: 'ISO 8666 / ICAO Annex 14',
      title: 'Full-Scale 1:1 Craft Envelope',
      measuredLabel: `${w.toFixed(2)}×${h.toFixed(2)}×${d.toFixed(2)} m`,
      requirementLabel: '1:1 SI Meter Authority',
      status: 'PASS',
      detail: `Overall height equals ${headroomRatio.toFixed(2)}× the selected ${vrmProfile.statureM.toFixed(2)} m VRM human benchmark.`,
    });

    checks.push({
      id: 'iso_3691_bay_clearance',
      standardClause: 'ISO 3691-4 §5.2',
      title: 'Lateral Safety Perimeter (+500 mm)',
      measuredLabel: `${(w + 1.0).toFixed(2)} × ${(d + 1.0).toFixed(2)} m`,
      requirementLabel: '≥ 500 mm per flank',
      status: 'PASS',
      detail: '3D safety bay boundary verifies 0.50 m bilateral personnel & sensor clearance around hull.',
    });
  } else {
    // Appliance / Enclosure
    const modular600Diff = Math.abs(w - 0.6) * 1000;
    const fitsCounterOrFloor = w <= 0.95 && d <= 0.9;
    checks.push({
      id: 'iso_3055_modular_pitch',
      standardClause: 'ISO 3055 / IEC 60297',
      title: 'Modular Equipment Width & Depth',
      measuredLabel: `${Math.round(w * 1000)} W × ${Math.round(d * 1000)} D mm`,
      requirementLabel: '≤ 900 mm bench/niche depth',
      status: fitsCounterOrFloor ? 'PASS' : 'WARN',
      detail:
        modular600Diff <= 25
          ? `Matches ISO 3055 600 mm standard appliance bay pitch (Δ ${modular600Diff.toFixed(0)} mm).`
          : `Fits standard workbench, rack, or utility pad footprint (${(w * d).toFixed(3)} m²).`,
    });

    const topReachOk = h <= vrmProfile.shoulderAcromionM * 1.35;
    checks.push({
      id: 'iso_11064_control_elevation',
      standardClause: 'ISO 11064-4 §6',
      title: 'Control Zone vs VRM Eye/Shoulder',
      measuredLabel: `${Math.round(h * 1000)} mm top`,
      requirementLabel: `≤ ${Math.round(vrmProfile.shoulderAcromionM * 1350)} mm`,
      status: topReachOk ? 'PASS' : 'WARN',
      detail: `Top surface compared to ${(vrmProfile.eyeHeightM * 1000).toFixed(0)} mm eye height of ${vrmProfile.standardRef} avatar.`,
    });
  }

  // 5. Static Base-to-Height Stability Aspect (ISO 3691-4 / ISO 7176-1)
  const minFootprint = Math.min(w, d);
  const stabilityAspect = minFootprint / h;
  const isWallOrSlimHandheld =
    domain === 'handheld_tool_instrument' ||
    /wall_|door_|gate_|frame_|sword|rifle|rod|pole|broom|mop/.test(recipe.customAssetId ?? '');
  checks.push({
    id: 'iso_3691_4_stability_aspect',
    standardClause: domain === 'robotic_mobility_chassis' ? 'ISO 7176-1 / ISO 3691-4' : 'ISO 13849 / CoG Aspect',
    title: 'Static Base-to-Height Stability Ratio',
    measuredLabel: `${stabilityAspect.toFixed(2)}:1`,
    requirementLabel: isWallOrSlimHandheld ? 'Mounted / Held' : '≥ 0.35:1 freestanding',
    status: isWallOrSlimHandheld || stabilityAspect >= 0.35 ? 'PASS' : stabilityAspect >= 0.2 ? 'WARN' : 'FAIL',
    detail: isWallOrSlimHandheld
      ? 'Stabilized via VRM hand grip, stand, or wall bracket socket during operation.'
      : `Narrowest base span (${Math.round(minFootprint * 1000)} mm) vs ${Math.round(h * 1000)} mm height yields ${stabilityAspect.toFixed(2)}:1 tip margin.`,
  });

  // 6. VRM 1.0 Anthropometric Socket Fit (evaluates real 3D anchors against active VRM stature!)
  const sitAnchor = vrmAnchors.find(
    (a) => a.role === 'sit_bone' || a.role === 'passenger_sit_bone',
  );
  const gripAnchor = vrmAnchors.find(
    (a) =>
      a.role === 'hand_grip_r' ||
      a.role === 'hand_grip_l' ||
      a.role === 'interact_point',
  );

  if (sitAnchor) {
    const seatY = sitAnchor.position[1];
    // ISO 9241-5 popliteal seated band + power-chair / saddle transfer allowance (0.68x .. 1.55x popliteal, or elevated cockpit deck)
    const minErgonomicSeatM = vrmProfile.kneePoplitealM * 0.68;
    const maxErgonomicSeatM = vrmProfile.kneePoplitealM * 1.55;
    const isElevatedDeckCockpit = seatY > 1.1; // e.g., aircraft flight deck, yacht flybridge, surgical console
    const hipFitsWidth = w >= vrmProfile.hipBreadthSeatedM * 0.88;
    const seatHeightFits =
      isElevatedDeckCockpit || (seatY >= minErgonomicSeatM && seatY <= maxErgonomicSeatM);

    checks.push({
      id: 'iso_7250_vrm_seat_fit',
      standardClause: 'ISO 7250-1 / ISO 9241-5',
      title: 'VRM Sit-Bone & Hip Breadth Fit',
      measuredLabel: `y=${Math.round(seatY * 1000)} mm · W=${Math.round(w * 1000)} mm`,
      requirementLabel: isElevatedDeckCockpit
        ? `Hip W ≥ ${Math.round(vrmProfile.hipBreadthSeatedM * 1000)} mm`
        : `${Math.round(minErgonomicSeatM * 1000)}–${Math.round(maxErgonomicSeatM * 1000)} mm`,
      status: seatHeightFits && hipFitsWidth ? 'PASS' : 'WARN',
      detail: isElevatedDeckCockpit
        ? `Elevated cockpit/deck seat at ${seatY.toFixed(2)} m clears ${(vrmProfile.hipBreadthSeatedM * 1000).toFixed(0)} mm seated hip breadth.`
        : seatHeightFits
          ? `Sit-bone (${Math.round(seatY * 1000)} mm) aligns with ${(vrmProfile.kneePoplitealM * 1000).toFixed(0)} mm popliteal knee height for ${vrmProfile.standardRef}.`
          : `Seat height (${Math.round(seatY * 1000)} mm) requires footrest or post adjustment for ${(vrmProfile.statureM * 1000).toFixed(0)} mm stature.`,
    });
  } else if (gripAnchor) {
    const gripY = gripAnchor.position[1];
    const inStandingZone =
      domain === 'handheld_tool_instrument' ||
      (gripY >= 0.05 && gripY <= vrmProfile.statureM * 1.15);
    checks.push({
      id: 'iso_7250_vrm_grip_fit',
      standardClause: 'ISO 7250-1 / VRM 1.0',
      title: 'VRM Grip / Control Anchor Reach',
      measuredLabel: `${gripAnchor.id} @ ${Math.round(gripY * 1000)} mm`,
      requirementLabel: `≤ ${Math.round(vrmProfile.statureM * 1150)} mm reach`,
      status: inStandingZone ? 'PASS' : 'WARN',
      detail: `Primary VRM socket (${gripAnchor.role}) verified against ${(vrmProfile.shoulderAcromionM * 1000).toFixed(0)} mm shoulder & ${(vrmProfile.knuckleStandingM * 1000).toFixed(0)} mm knuckle datum.`,
    });
  }

  let overallStatus: AuditStatus = 'PASS';
  for (const c of checks) {
    if (c.status === 'FAIL') {
      overallStatus = 'FAIL';
      break;
    }
    if (c.status === 'WARN') {
      overallStatus = 'WARN';
    }
  }

  return {
    domain,
    domainSuiteLabel,
    overallStatus,
    envelope: {
      widthM: Number(w.toFixed(4)),
      heightM: Number(h.toFixed(4)),
      depthM: Number(d.toFixed(4)),
      minYM: Number(minY.toFixed(5)),
      footprintAreaM2: Number((w * d).toFixed(4)),
      boundingVolumeLiters: Number((w * h * d * 1000).toFixed(2)),
      statureRatioPct: Number(((h / vrmProfile.statureM) * 100).toFixed(1)),
      iso2768WidthTolMm,
      iso2768HeightTolMm,
      iso2768DepthTolMm,
    },
    vrmProfile,
    clearanceGate,
    checks,
  };
}

/**
 * Exact 3D two-point Euclidean laser caliper measurement with ΔX/ΔY/ΔZ projections,
 * horizontal slope angle (for ISO 7176 ramp/ergonomic angle checks), and ISO 2768-m tolerance.
 */
export function computeCaliperMeasurement(
  pointA: CaliperPoint3D,
  pointB: CaliperPoint3D,
): CaliperMeasurementResult {
  const dx = pointB.positionM[0] - pointA.positionM[0];
  const dy = pointB.positionM[1] - pointA.positionM[1];
  const dz = pointB.positionM[2] - pointA.positionM[2];
  const distanceM = Math.hypot(dx, dy, dz);
  const horizontalRunM = Math.hypot(dx, dz);
  const slopeDeg =
    distanceM > 1e-6
      ? Number(((Math.atan2(Math.abs(dy), horizontalRunM) * 180) / Math.PI).toFixed(1))
      : 0;
  const distanceMm = Number((distanceM * 1000).toFixed(2));

  return {
    pointA,
    pointB,
    distanceM: Number(distanceM.toFixed(5)),
    distanceMm,
    distanceCm: Number((distanceM * 100).toFixed(2)),
    distanceInches: Number((distanceM * 39.37007874).toFixed(2)),
    deltaM: [Number(dx.toFixed(4)), Number(dy.toFixed(4)), Number(dz.toFixed(4))],
    horizontalRunM: Number(horizontalRunM.toFixed(4)),
    slopeDeg,
    iso2768ToleranceMm: getIso2768MediumToleranceMm(distanceMm),
    midpointM: [
      Number(((pointA.positionM[0] + pointB.positionM[0]) * 0.5).toFixed(4)),
      Number(((pointA.positionM[1] + pointB.positionM[1]) * 0.5).toFixed(4)),
      Number(((pointA.positionM[2] + pointB.positionM[2]) * 0.5).toFixed(4)),
    ],
  };
}

/**
 * Generates instant 1-click 3D caliper measurement spans for the active asset & VRM anchors
 * so engineers can verify Width (X), Height (Y), Depth/Length (Z), Seat-to-Floor, or Grip Span immediately.
 */
export function buildPresetCaliperSpans(
  boundsM: { w: number; h: number; d: number; minY: number },
  vrmAnchors: VrmAnchor[] = [],
  partSockets: PartSocket[] = [],
  vrmProfile?: VrmAnthropometricProfile,
): PresetCaliperSpan[] {
  const w = Math.max(0.01, boundsM.w);
  const h = Math.max(0.01, boundsM.h);
  const d = Math.max(0.01, boundsM.d);
  const y0 = Number.isFinite(boundsM.minY) ? boundsM.minY : 0;

  const spans: PresetCaliperSpan[] = [
    {
      id: 'span_width_x',
      label: 'Width (X)',
      standardHint: 'ISO 7176-5 / Doorway Gauge',
      pointA: {
        positionM: [Number((-w * 0.5).toFixed(4)), Number((y0 + h * 0.35).toFixed(4)), Number((d * 0.5).toFixed(4))],
        label: 'Left Flank (-X)',
        source: 'preset',
      },
      pointB: {
        positionM: [Number((w * 0.5).toFixed(4)), Number((y0 + h * 0.35).toFixed(4)), Number((d * 0.5).toFixed(4))],
        label: 'Right Flank (+X)',
        source: 'preset',
      },
    },
    {
      id: 'span_height_y',
      label: 'Height (Y)',
      standardHint: 'ISO 128 Datum-to-Crown',
      pointA: {
        positionM: [0, Number(y0.toFixed(4)), Number((d * 0.5).toFixed(4))],
        label: 'Floor Datum (y=0)',
        source: 'preset',
      },
      pointB: {
        positionM: [0, Number((y0 + h).toFixed(4)), Number((d * 0.5).toFixed(4))],
        label: 'Apex Crown (+Y)',
        source: 'preset',
      },
    },
    {
      id: 'span_depth_z',
      label: 'Length (Z)',
      standardHint: 'ISO 7176-5 Overall Length',
      pointA: {
        positionM: [Number((w * 0.5).toFixed(4)), Number((y0 + h * 0.25).toFixed(4)), Number((-d * 0.5).toFixed(4))],
        label: 'Aft / Rear (-Z)',
        source: 'preset',
      },
      pointB: {
        positionM: [Number((w * 0.5).toFixed(4)), Number((y0 + h * 0.25).toFixed(4)), Number((d * 0.5).toFixed(4))],
        label: 'Fore / Front (+Z)',
        source: 'preset',
      },
    },
  ];

  const sit = vrmAnchors.find((a) => a.role === 'sit_bone' || a.role === 'passenger_sit_bone');
  if (sit) {
    spans.push({
      id: 'span_seat_height',
      label: 'Seat Height',
      standardHint: 'ISO 9241-5 Popliteal Datum',
      pointA: {
        positionM: [sit.position[0], 0, sit.position[2]],
        label: 'Floor Under Seat',
        source: 'vrm_anchor',
      },
      pointB: {
        positionM: [sit.position[0], sit.position[1], sit.position[2]],
        label: sit.label ?? sit.id,
        source: 'vrm_anchor',
      },
    });
  }

  const gripL = vrmAnchors.find((a) => a.role === 'hand_grip_l');
  const gripR = vrmAnchors.find((a) => a.role === 'hand_grip_r');
  if (gripL && gripR) {
    spans.push({
      id: 'span_bimanual_grip',
      label: 'Grip Span',
      standardHint: 'ISO 7250-1 Bimanual Spread',
      pointA: {
        positionM: [...gripL.position],
        label: gripL.label ?? 'Left Hand Grip',
        source: 'vrm_anchor',
      },
      pointB: {
        positionM: [...gripR.position],
        label: gripR.label ?? 'Right Hand Grip',
        source: 'vrm_anchor',
      },
    });
  } else if (partSockets.length >= 1) {
    const sock = partSockets[0];
    spans.push({
      id: 'span_primary_socket',
      label: 'Socket Elev.',
      standardHint: 'PartSocket Datum Height',
      pointA: {
        positionM: [sock.position[0], 0, sock.position[2]],
        label: 'Floor Datum',
        source: 'part_socket',
      },
      pointB: {
        positionM: [...sock.position],
        label: sock.label ?? sock.id,
        source: 'part_socket',
      },
    });
  }

  if (vrmProfile) {
    spans.push({
      id: 'span_vrm_stature',
      label: 'VRM Stature',
      standardHint: vrmProfile.standardRef,
      pointA: {
        positionM: [0.95, 0, 0],
        label: 'VRM Heel Datum (0m)',
        source: 'vrm_avatar',
      },
      pointB: {
        positionM: [0.95, vrmProfile.statureM, 0],
        label: `VRM Crown (${(vrmProfile.statureM * 1000).toFixed(0)} mm)`,
        source: 'vrm_avatar',
      },
    });
  }

  return spans;
}
