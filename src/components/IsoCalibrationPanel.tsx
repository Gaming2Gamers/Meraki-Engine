import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  DoorOpen,
  Ruler,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  buildPresetCaliperSpans,
  CalibrationUnit,
  CaliperPoint3D,
  clampVrmStatureM,
  computeCaliperMeasurement,
  evaluateIsoDimensionalAudit,
  formatCalibrationLength,
  VRM_MAX_STATURE_M,
  VRM_MIN_STATURE_M,
  VRM_STATURE_PRESETS,
} from '../calibration/isoCalibration';
import {
  LookDevState,
  PartSocket,
  ProceduralRecipe,
  SanityGateReport,
  VrmAnchor,
} from '../types/recipe';

export type IsoCalibrationTabId = 'audit' | 'vrm' | 'caliper';

interface IsoCalibrationPanelProps {
  open: boolean;
  recipe: ProceduralRecipe;
  lookDev: LookDevState;
  sanityReport: SanityGateReport | null;
  vrmAnchors: VrmAnchor[];
  partSockets: PartSocket[];
  categoryHint?: string;
  caliperArmed: boolean;
  caliperPointA: CaliperPoint3D | null;
  caliperPointB: CaliperPoint3D | null;
  shiftRightForLibrary?: boolean;
  dockCollapsed?: boolean;
  onChangeLookDev: (patch: Partial<LookDevState>) => void;
  onToggleCaliperArmed: () => void;
  onApplyCaliperSpan: (pointA: CaliperPoint3D, pointB: CaliperPoint3D) => void;
  onClearCaliper: () => void;
  onClose: () => void;
}

const UNIT_OPTIONS: readonly CalibrationUnit[] = ['mm', 'm', 'in'];

export function IsoCalibrationPanel({
  open,
  recipe,
  lookDev,
  sanityReport,
  vrmAnchors,
  partSockets,
  categoryHint,
  caliperArmed,
  caliperPointA,
  caliperPointB,
  shiftRightForLibrary = false,
  dockCollapsed = true,
  onChangeLookDev,
  onToggleCaliperArmed,
  onApplyCaliperSpan,
  onClearCaliper,
  onClose,
}: IsoCalibrationPanelProps) {
  const [activeTab, setActiveTab] = useState<IsoCalibrationTabId>('audit');

  const unit: CalibrationUnit = lookDev.calibrationUnit ?? 'mm';
  const statureM = clampVrmStatureM(lookDev.vrmStatureM);
  const boundsM = useMemo(
    () =>
      sanityReport?.boundsM ?? {
        w: 0.5,
        h: 0.5,
        d: 0.5,
        minY: 0,
      },
    [sanityReport],
  );

  const report = useMemo(
    () =>
      evaluateIsoDimensionalAudit({
        recipe,
        boundsM,
        vrmStatureM: statureM,
        vrmAnchors,
        categoryHint,
      }),
    [recipe, boundsM, statureM, vrmAnchors, categoryHint],
  );

  const presetSpans = useMemo(
    () => buildPresetCaliperSpans(boundsM, vrmAnchors, partSockets, report.vrmProfile),
    [boundsM, vrmAnchors, partSockets, report.vrmProfile],
  );

  const caliperResult = useMemo(() => {
    if (!caliperPointA || !caliperPointB) return null;
    return computeCaliperMeasurement(caliperPointA, caliperPointB);
  }, [caliperPointA, caliperPointB]);

  if (!open) return null;

  const overallColorClass =
    report.overallStatus === 'PASS'
      ? 'text-[#34d399]'
      : report.overallStatus === 'WARN'
        ? 'text-[#f59e0b]'
        : 'text-[#f87171]';

  const vp = report.vrmProfile;

  return (
    <aside
      aria-label="ISO Dimensional Calibration and VRM Measurement Tool"
      data-testid="iso-calibration-panel"
      className={`fixed top-[66px] ${
        shiftRightForLibrary ? 'left-[370px]' : 'left-4'
      } z-20 w-[396px] max-w-[calc(100vw-32px)] ${
        dockCollapsed ? 'max-h-[calc(100vh-140px)]' : 'max-h-[calc(100vh-368px)]'
      } flex flex-col bg-[#12161f] border border-[#2a3345] rounded-lg shadow-2xl overflow-hidden text-[#eceef2]`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 px-3.5 pt-2.5 pb-2 border-b border-[#222a3a] bg-[#161b25]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Ruler className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
            <h2 className="text-xs font-semibold text-white truncate">
              ISO Dimensional Calibration
            </h2>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#98a3b8] truncate">
            <span className={`inline-flex items-center gap-1 font-semibold ${overallColorClass}`}>
              {report.overallStatus === 'PASS' ? (
                <CheckCircle2 className="w-3 h-3 shrink-0" />
              ) : (
                <AlertTriangle className="w-3 h-3 shrink-0" />
              )}
              <span>ISO {report.overallStatus}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{recipe.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Unit Switcher (mm | m | in) */}
          <div
            role="group"
            aria-label="Measurement display unit"
            className="flex items-center bg-[#0f131b] border border-[#263042] rounded p-0.5"
          >
            {UNIT_OPTIONS.map((u) => {
              const active = unit === u;
              return (
                <button
                  key={u}
                  type="button"
                  data-testid={`iso-unit-${u}`}
                  aria-pressed={active}
                  onClick={() => onChangeLookDev({ calibrationUnit: u })}
                  className={`px-1.5 py-0.5 text-[10.5px] font-mono font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#253044] text-white'
                      : 'text-[#8e9ab0] hover:text-white'
                  }`}
                >
                  {u}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close ISO Calibration"
            data-testid="close-iso-calibration"
            className="p-1 text-[#95a0b5] hover:text-white rounded hover:bg-[#222a3a] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Calibration tool modes"
        className="grid grid-cols-3 gap-1 px-3 py-1.5 bg-[#141923] border-b border-[#222a3a]"
      >
        {(
          [
            { id: 'audit', label: 'ISO Audit' },
            { id: 'vrm', label: `VRM ${(vp.statureM * 100).toFixed(0)}cm` },
            { id: 'caliper', label: caliperArmed ? 'Caliper (Live)' : '3D Caliper' },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid={`iso-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                selected
                  ? 'bg-[#242e42] text-white font-semibold'
                  : 'text-[#9aa6bc] hover:text-white hover:bg-[#1b2230]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="p-3.5 space-y-3 overflow-y-auto forge-scroll text-xs">
        {activeTab === 'audit' && (
          <>
            {/* 3D Bounding Envelope & ISO 2768-m Linear Tolerance */}
            <div className="grid grid-cols-3 gap-2 pb-2.5 border-b border-[#222a3a]">
              <div>
                <div className="text-[10.5px] text-[#f59e0b] font-medium">Width (X)</div>
                <div
                  data-testid="iso-dim-width"
                  className="mt-0.5 font-mono tabular-nums text-[13px] font-semibold text-white"
                >
                  {formatCalibrationLength(report.envelope.widthM, unit)}
                </div>
                <div className="text-[10px] font-mono tabular-nums text-[#8a96ab]">
                  ±{report.envelope.iso2768WidthTolMm.toFixed(1)} mm
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-[#10b981] font-medium">Height (Y)</div>
                <div
                  data-testid="iso-dim-height"
                  className="mt-0.5 font-mono tabular-nums text-[13px] font-semibold text-white"
                >
                  {formatCalibrationLength(report.envelope.heightM, unit)}
                </div>
                <div className="text-[10px] font-mono tabular-nums text-[#8a96ab]">
                  {report.envelope.statureRatioPct}% VRM
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-[#38bdf8] font-medium">Length (Z)</div>
                <div
                  data-testid="iso-dim-depth"
                  className="mt-0.5 font-mono tabular-nums text-[13px] font-semibold text-white"
                >
                  {formatCalibrationLength(report.envelope.depthM, unit)}
                </div>
                <div className="text-[10px] font-mono tabular-nums text-[#8a96ab]">
                  ±{report.envelope.iso2768DepthTolMm.toFixed(1)} mm
                </div>
              </div>
            </div>

            {/* 3D Viewport Calibration Overlay Toggles */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                data-testid="toggle-3d-dim-cage"
                aria-pressed={Boolean(lookDev.showIsoCalibration)}
                onClick={() =>
                  onChangeLookDev({ showIsoCalibration: !lookDev.showIsoCalibration })
                }
                className={`flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                  lookDev.showIsoCalibration
                    ? 'bg-[#1a2c3e] text-[#7dd3fc] border-[#38bdf8]/70 font-semibold'
                    : 'bg-[#161b25] text-[#a7b2c6] border-[#283142] hover:text-white'
                }`}
              >
                <Ruler className="w-3 h-3 shrink-0" />
                <span>3D Cage</span>
              </button>

              <button
                type="button"
                data-testid="toggle-3d-iso-gate"
                aria-pressed={Boolean(lookDev.showIsoClearanceGate)}
                onClick={() =>
                  onChangeLookDev({ showIsoClearanceGate: !lookDev.showIsoClearanceGate })
                }
                className={`flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                  lookDev.showIsoClearanceGate
                    ? 'bg-[#132c24] text-[#6ee7b7] border-[#10b981]/70 font-semibold'
                    : 'bg-[#161b25] text-[#a7b2c6] border-[#283142] hover:text-white'
                }`}
              >
                <DoorOpen className="w-3 h-3 shrink-0" />
                <span>ISO Gate</span>
              </button>

              <button
                type="button"
                data-testid="toggle-3d-vrm-ref"
                aria-pressed={lookDev.showVrmAvatar}
                onClick={() =>
                  onChangeLookDev({
                    showVrmAvatar: !lookDev.showVrmAvatar,
                    showVrmAnchors: !lookDev.showVrmAvatar ? true : lookDev.showVrmAnchors,
                  })
                }
                className={`flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                  lookDev.showVrmAvatar
                    ? 'bg-[#2a2216] text-[#fbbf24] border-[#e59a38]/75 font-semibold'
                    : 'bg-[#161b25] text-[#a7b2c6] border-[#283142] hover:text-white'
                }`}
              >
                <UserCheck className="w-3 h-3 shrink-0" />
                <span>VRM Ref</span>
              </button>
            </div>

            {/* Active Domain Standards Suite Label */}
            <div className="text-[11px] text-[#98a3b8] pt-0.5">
              {report.domainSuiteLabel}
            </div>

            {/* Quantitative ISO Standard Checks */}
            <div className="divide-y divide-[#202736] border-t border-b border-[#202736]">
              {report.checks.map((chk) => {
                const statusClass =
                  chk.status === 'PASS'
                    ? 'text-[#34d399]'
                    : chk.status === 'WARN'
                      ? 'text-[#f59e0b]'
                      : 'text-[#f87171]';
                return (
                  <div key={chk.id} className="py-2 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium text-[#e7ecf5] truncate">
                        {chk.title}
                      </span>
                      <span className={`font-mono tabular-nums text-[10.5px] font-semibold shrink-0 ${statusClass}`}>
                        {chk.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#94a0b6]">
                      <span>{chk.standardClause}</span>
                      <span className="font-mono tabular-nums text-[#cfd7e6]">
                        {chk.measuredLabel} · {chk.requirementLabel}
                      </span>
                    </div>
                    <p className="text-[10.5px] leading-snug text-[#8490a6]">
                      {chk.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {activeTab === 'vrm' && (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#dce2ee]">ISO 7250-1 Anthropometric Presets</span>
                <span className="font-mono tabular-nums text-[#e59a38]">
                  {(vp.scaleFactor * 100).toFixed(1)}% of VRM 1.0
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {VRM_STATURE_PRESETS.map((preset) => {
                  const selected = vp.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`vrm-preset-${preset.id}`}
                      aria-pressed={selected}
                      onClick={() =>
                        onChangeLookDev({
                          vrmStatureM: preset.statureM,
                          showVrmAvatar: true,
                        })
                      }
                      className={`px-2.5 py-1.5 text-left rounded border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#262118] border-[#e59a38] text-white'
                          : 'bg-[#161b25] border-[#273042] text-[#b4bfd2] hover:text-white hover:border-[#465572]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold font-mono tabular-nums">
                        {preset.shortLabel}
                      </div>
                      <div className="text-[10px] text-[#8d99ae] truncate">
                        {preset.standardRef}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Continuous Parametric Stature Slider */}
            <div className="pt-1 pb-2 border-b border-[#222a3a]">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <label htmlFor="iso-vrm-stature-slider" className="text-[#cfd7e6] font-medium">
                  Custom Avatar Stature
                </label>
                <span
                  data-testid="vrm-stature-readout"
                  className="font-mono tabular-nums font-semibold text-white"
                >
                  {formatCalibrationLength(vp.statureM, unit)} ({(vp.statureM * 39.3700787).toFixed(1)} in)
                </span>
              </div>
              <input
                id="iso-vrm-stature-slider"
                type="range"
                min={VRM_MIN_STATURE_M}
                max={VRM_MAX_STATURE_M}
                step={0.005}
                value={vp.statureM}
                onChange={(e) =>
                  onChangeLookDev({
                    vrmStatureM: Number(e.target.value),
                    showVrmAvatar: true,
                  })
                }
                className="w-full accent-[#e59a38] cursor-pointer"
              />
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#7f8ba1] mt-0.5">
                <span>1400 mm</span>
                <span>1700 mm (VRM 1.0)</span>
                <span>2050 mm</span>
              </div>
            </div>

            {!lookDev.showVrmAvatar && (
              <button
                type="button"
                onClick={() => onChangeLookDev({ showVrmAvatar: true, showVrmAnchors: true })}
                className="w-full py-1.5 px-3 rounded border border-[#e59a38]/60 bg-[#241e14] text-[#fbbf24] hover:bg-[#2f2618] text-[11px] font-medium transition-colors cursor-pointer"
              >
                Show Scaled VRM Avatar &amp; Seat/Grip Anchors in 3D
              </button>
            )}

            {/* Anatomical Landmarks Table */}
            <div>
              <div className="text-[11px] font-medium text-[#dce2ee] mb-1.5">
                Scaled Landmarks ({vp.standardRef})
              </div>
              <div className="divide-y divide-[#1e2533] border-t border-b border-[#1e2533] text-[11px]">
                {(
                  [
                    ['Crown Stature', vp.statureM],
                    ['Standing Eye Datum', vp.eyeHeightM],
                    ['Shoulder Acromion', vp.shoulderAcromionM],
                    ['Standing Elbow', vp.elbowStandingM],
                    ['Hip Trochanter', vp.hipTrochanterM],
                    ['Standing Knuckle', vp.knuckleStandingM],
                    ['Popliteal Seat Knee', vp.kneePoplitealM],
                    ['Seated Hip Breadth', vp.hipBreadthSeatedM],
                    ['Forward Arm Reach', vp.forwardFunctionalReachM],
                  ] as const
                ).map(([label, valM]) => (
                  <div key={label} className="flex items-center justify-between py-1.5">
                    <span className="text-[#9aa6bc]">{label}</span>
                    <span className="font-mono tabular-nums font-medium text-[#eceef2]">
                      {formatCalibrationLength(valM, unit)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {activeTab === 'caliper' && (
          <>
            {/* Two-Point 3D Laser Caliper Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="caliper-arm-button"
                aria-pressed={caliperArmed}
                onClick={onToggleCaliperArmed}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  caliperArmed
                    ? 'bg-[#0e7490] text-white border-[#22d3ee] font-semibold'
                    : 'bg-[#161b25] text-[#dce2ee] border-[#2b364a] hover:border-[#22d3ee] hover:text-white'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {caliperArmed
                    ? !caliperPointA
                      ? 'Click Point A in 3D…'
                      : !caliperPointB
                        ? 'Click Point B in 3D…'
                        : 'Click New Point A…'
                    : 'Arm 2-Point 3D Pick'}
                </span>
              </button>

              {(caliperPointA || caliperPointB) && (
                <button
                  type="button"
                  data-testid="caliper-clear-button"
                  onClick={onClearCaliper}
                  title="Clear active 3D caliper measurement"
                  className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded border border-[#2b3446] bg-[#161b25] text-[#a6b1c5] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {/* 1-Click Preset Engineering Spans */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-[#98a3b8]">
                Quick Verification Spans
              </div>
              <div className="flex flex-wrap gap-1.5">
                {presetSpans.map((span) => (
                  <button
                    key={span.id}
                    type="button"
                    data-testid={`caliper-preset-${span.id}`}
                    title={span.standardHint}
                    onClick={() => onApplyCaliperSpan(span.pointA, span.pointB)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-[#2a3446] bg-[#161b25] text-[#cfd7e6] hover:border-[#38bdf8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {span.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Caliper Measurement Readout */}
            {caliperResult ? (
              <div
                data-testid="caliper-result-card"
                className="pt-2.5 border-t border-[#222a3a] space-y-2.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[10.5px] text-[#7dd3fc] font-medium">
                      Euclidean Span (A → B)
                    </div>
                    <div
                      data-testid="caliper-primary-distance"
                      className="font-mono tabular-nums text-lg font-bold text-white"
                    >
                      {formatCalibrationLength(caliperResult.distanceM, unit)}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums text-[10.5px] text-[#98a4b9]">
                    <div>±{caliperResult.iso2768ToleranceMm.toFixed(1)} mm (ISO 2768-m)</div>
                    <div>Slope {caliperResult.slopeDeg.toFixed(1)}°</div>
                  </div>
                </div>

                {/* Multi-unit equivalence line */}
                <div className="text-[11px] font-mono tabular-nums text-[#aeb8cb]">
                  {caliperResult.distanceMm.toFixed(1)} mm · {caliperResult.distanceM.toFixed(4)} m ·{' '}
                  {caliperResult.distanceInches.toFixed(2)} in
                </div>

                {/* Orthogonal ΔX / ΔY / ΔZ projections */}
                <div className="grid grid-cols-3 gap-2 py-2 border-t border-b border-[#202736] font-mono tabular-nums text-[11px]">
                  <div>
                    <span className="text-[#f59e0b]">ΔX </span>
                    <span className="text-white">
                      {formatCalibrationLength(Math.abs(caliperResult.deltaM[0]), unit)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#10b981]">ΔY </span>
                    <span className="text-white">
                      {formatCalibrationLength(Math.abs(caliperResult.deltaM[1]), unit)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#38bdf8]">ΔZ </span>
                    <span className="text-white">
                      {formatCalibrationLength(Math.abs(caliperResult.deltaM[2]), unit)}
                    </span>
                  </div>
                </div>

                {/* Endpoint Coordinate Summary */}
                <div className="space-y-1 text-[10.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#22d3ee] font-medium truncate">
                      A · {caliperResult.pointA.label}
                    </span>
                    <span className="font-mono tabular-nums text-[#9aa6bc] shrink-0">
                      ({caliperResult.pointA.positionM.map((n) => n.toFixed(3)).join(', ')}) m
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#f59e0b] font-medium truncate">
                      B · {caliperResult.pointB.label}
                    </span>
                    <span className="font-mono tabular-nums text-[#9aa6bc] shrink-0">
                      ({caliperResult.pointB.positionM.map((n) => n.toFixed(3)).join(', ')}) m
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="pt-2.5 border-t border-[#222a3a] text-[11px] leading-relaxed text-[#93a0b6]">
                {caliperPointA ? (
                  <div>
                    <span className="text-[#22d3ee] font-medium">
                      Point A locked ({caliperPointA.label})
                    </span>{' '}
                    — click any second surface point, VRM socket, or avatar landmark in the 3D viewport to complete the span.
                  </div>
                ) : (
                  <div>
                    Arm 2-Point Pick to click any two points across the 3D model, robotic chassis, or VRM avatar, or select a Quick Verification Span above.
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
