import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  FileArchive,
  FlaskConical,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  StepForward,
  Upload,
  Volume2,
  VolumeX,
  Waves,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { foleySynth } from '../audio/foleySynth';
import {
  createDualTraceRunner,
  createEmptyTraceRingSummary,
  createSyntheticFrictionResidualSafetensors,
  deriveFmuArchiveDofDescriptors,
  FMU_DEFAULT_FIXED_STEP_SIZE,
  FMU_PHYSICS_PRESETS,
  FMU_VR,
  FmuTraceRingBuffer,
  formatFmiPinDisplayLabel,
  formatFmuTraceRingCsv,
  formatFmuTraceRingJson,
  getVrUTargetPos,
  getVrUTorque,
  isPlaceholderKernelBytes,
  resolveFmiVariablePhysicalUnit,
  unpackAndValidateFmuArchive,
  verifyFmuRoundtrip,
  type DualTraceRunner,
  type DualTraceStepView,
  type Fmi3ModelVariable,
  type FmuDofDescriptor,
  type FmuPhysicsPresetId,
  type FmuRoundtripReport,
  type FmuTraceRingSummary,
  type TrainedFmuPresetMeta,
  type UnpackedFmuArchive,
} from '../fmu';
import type { ProceduralRecipe } from '../types/recipe';
import type { FmuMountVisualHint } from '../viewport/fmuDigitalTwins';

export interface IncomingFmuPayload {
  bytes: Uint8Array;
  filename: string;
  seq: number;
}

export interface ExternalGlbMountStats {
  meshCount: number;
  jointCount: number;
  usedProceduralFallback: boolean;
  boundsM: { w: number; h: number; d: number };
}

function disposeDualTraceRunnerSafe(runner: DualTraceRunner | null): void {
  if (!runner) return;
  try {
    if (!runner.analytical.isTerminated && !runner.analytical.isFreed) {
      runner.analytical.terminate();
    }
  } catch {
    // Safe cleanup
  }
  try {
    if (!runner.hybrid.isTerminated && !runner.hybrid.isFreed) {
      runner.hybrid.terminate();
    }
  } catch {
    // Safe cleanup
  }
  try {
    runner.dispose();
  } catch {
    try {
      if (!runner.analytical.isFreed) {
        runner.analytical.free();
      }
    } catch {
      // Safe fallback cleanup
    }
    try {
      if (!runner.hybrid.isFreed) {
        runner.hybrid.free();
      }
    } catch {
      // Safe fallback cleanup
    }
  }
}

interface FmuCoSimInspectorDrawerProps {
  open: boolean;
  recipe: ProceduralRecipe;
  muted: boolean;
  incomingPayload: IncomingFmuPayload | null;
  onClose: () => void;
  onBuildCurrentAssetFmu: (options: {
    preset?: FmuPhysicsPresetId;
    useSyntheticResidual?: boolean;
    download?: boolean;
  }) => Promise<{ bytes: Uint8Array; filename: string; packagingMs: number }>;
  onMountExternalGlb: (
    glbBytes: Uint8Array,
    label?: string,
    fmuHint?: FmuMountVisualHint,
  ) => Promise<ExternalGlbMountStats>;
  onUnloadExternalGlb: () => void;
  onApplyLivePose: (qPos: ArrayLike<number>, qVel: ArrayLike<number>, impulse?: number) => void;
  onToggleMute: () => void;
  onToast: (msg: string) => void;
}

type TraceChannel = 'q_pos' | 'q_vel' | 'residual_delta';

const TRACE_BUFFER_CAPACITY = 260;
const UI_SYNC_INTERVAL_MS = 33; // ~30 Hz decoupled HUD numeric readout updates
const SPARKLINE_REDRAW_INTERVAL_MS = 16.6; // ~60 Hz throttled Canvas2D sparkline redraw
const FOLEY_COOLDOWN_MS = 140;

const KINTSUGI_DIVIDER_STYLE: React.CSSProperties = {
  background:
    'linear-gradient(90deg, rgba(212,175,55,0.08) 0%, #d4af37 22%, rgba(212,175,55,0.32) 52%, #d4af37 82%, rgba(212,175,55,0.08) 100%)',
};

function computeSliderBounds(v: Fmi3ModelVariable): { min: number; max: number; step: number } {
  const start = Number.isFinite(v.start) ? (v.start as number) : 0;
  let min = typeof v.min === 'number' && Number.isFinite(v.min) ? v.min : start - 10;
  let max = typeof v.max === 'number' && Number.isFinite(v.max) ? v.max : start + 10;

  if (v.name.startsWith('param_mass_')) {
    min = Math.max(0.05, min);
    max = Math.max(max, Math.max(25, start * 3));
  } else if (v.name.startsWith('param_inertia_')) {
    min = Math.max(0.002, min);
    max = Math.max(max, Math.max(4, start * 4));
  } else if (
    v.name.startsWith('param_damping_') ||
    v.name.startsWith('param_coulomb_friction_') ||
    v.name.startsWith('param_viscous_friction_')
  ) {
    min = Math.max(0, min);
    max = Math.max(max, Math.max(12, start * 4));
  } else if (v.name.startsWith('param_stiffness_')) {
    min = Math.max(0, min);
    max = Math.max(max, Math.max(80, start * 3));
  } else if (v.name.startsWith('param_q_min_')) {
    min = Math.min(-Math.PI * 2, start - 1.5);
    max = Math.max(0, start + 1.5);
  } else if (v.name.startsWith('param_q_max_')) {
    min = Math.min(0, start - 1.5);
    max = Math.max(Math.PI * 2, start + 1.5);
  } else if (v.name.startsWith('u_torque_')) {
    const lim = Math.max(10, Math.abs(max), Math.abs(min));
    min = -lim;
    max = lim;
  } else if (v.name.startsWith('u_target_pos_')) {
    if (max <= min) {
      min = -Math.PI;
      max = Math.PI;
    }
  }

  if (max <= min) {
    max = min + 1;
  }
  const span = max - min;
  const step = span <= 2 ? 0.01 : span <= 20 ? 0.05 : span <= 100 ? 0.1 : 0.5;
  return { min, max, step };
}

function triggerClientTextDownload(content: string, filename: string, mimeType: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function hasNonZeroResidualWeights(unpacked: UnpackedFmuArchive): boolean {
  const fc3w = unpacked.neuralResidual.tensors['fc3.weight'];
  const fc3b = unpacked.neuralResidual.tensors['fc3.bias'];
  if (fc3w) {
    for (let i = 0; i < fc3w.data.length; i += 1) {
      if (Math.abs(fc3w.data[i]) > 1e-8) return true;
    }
  }
  if (fc3b) {
    for (let i = 0; i < fc3b.data.length; i += 1) {
      if (Math.abs(fc3b.data[i]) > 1e-8) return true;
    }
  }
  return false;
}

interface FmuTrainedPresetsSectionProps {
  trainedPresets: readonly TrainedFmuPresetMeta[];
  isFetchingPresets: boolean;
  presetsChecked: boolean;
  hasUnpacked: boolean;
  loadedFilename: string;
  isLoadingFmu: boolean;
  loadingPresetFilename: string | null;
  onRefresh: () => void;
  onLoadPreset: (preset: TrainedFmuPresetMeta) => void;
}

/**
 * Memoized preset card list isolated from 30 Hz telemetry updates so 144 Hz
 * playback never re-renders the 4 GPU-trained Gemmai ∞ Hardware `.FMU` cards.
 */
const FmuTrainedPresetsSection = React.memo(function FmuTrainedPresetsSection({
  trainedPresets,
  isFetchingPresets,
  presetsChecked,
  hasUnpacked,
  loadedFilename,
  isLoadingFmu,
  loadingPresetFilename,
  onRefresh,
  onLoadPreset,
}: FmuTrainedPresetsSectionProps) {
  return (
    <div
      data-testid="fmu-trained-presets-bar"
      className="rounded-lg bg-[#0d1122] border border-[#d4af37]/50 p-3 space-y-2 shadow-[inset_0_0_20px_rgba(0,149,255,0.06)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Cpu className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#f3e5b8] truncate">
            Gemmai ∞ Trained Hardware .FMU Presets
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="px-1.5 py-0.5 rounded font-mono-tabular text-[9.5px] font-semibold bg-[#091529] border border-[#0095ff]/50 text-[#72c8ff]">
            {isFetchingPresets && !presetsChecked ? 'SCANNING' : `${trainedPresets.length} ON DISK`}
          </span>
          <button
            type="button"
            data-testid="fmu-presets-refresh-btn"
            disabled={isFetchingPresets}
            onClick={onRefresh}
            title="Rescan exports/fmu/ for GPU-trained NeuralFMU presets"
            aria-label="Rescan exports/fmu/ for trained hardware FMU presets"
            className="p-1 rounded bg-[#070912] border border-[#263252] text-[#9eb0cc] hover:text-white hover:border-[#0095ff] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-3 h-3 ${isFetchingPresets ? 'animate-spin text-[#0095ff]' : ''}`}
            />
          </button>
        </div>
      </div>

      {isFetchingPresets && !presetsChecked ? (
        <div className="flex items-center gap-2 rounded-md bg-[#070912] border border-[#222d4a] px-2.5 py-2 text-[10.5px] font-mono-tabular text-[#8da2c6]">
          <Loader2 className="w-3.5 h-3.5 text-[#0095ff] animate-spin shrink-0" />
          <span>Scanning exports/fmu/ for GPU-trained Gemmai ∞ NeuralFMUs…</span>
        </div>
      ) : trainedPresets.length === 0 ? (
        <div
          data-testid="fmu-trained-presets-empty"
          className="rounded-md bg-[#070912] border border-dashed border-[#d4af37]/30 px-2.5 py-2 text-[10.5px] text-[#8d9cb8] leading-snug"
        >
          No GPU-trained <code className="font-mono-tabular text-[#d4af37]">.fmu</code> archives detected in{' '}
          <code className="font-mono-tabular text-[#5cc2ff]">exports/fmu/</code>. Drop any{' '}
          <code className="font-mono-tabular text-[#d4af37]">.fmu</code> below or forge the active studio asset.
        </div>
      ) : (
        <div className="space-y-1.5">
          {trainedPresets.map((preset) => {
            const isActive = hasUnpacked && loadedFilename === preset.filename;
            const isThisLoading = isLoadingFmu && loadingPresetFilename === preset.filename;
            const sizeKb = (preset.sizeBytes / 1024).toFixed(1);
            const showPeakGravityGain =
              preset.category === 'humanoid' &&
              preset.peakJointPosRmseReductionPct !== null &&
              preset.peakJointPosRmseReductionPct > (preset.posRmseReductionPct ?? 0) + 5;
            return (
              <button
                key={preset.filename}
                type="button"
                data-testid={`fmu-trained-preset-${preset.filename}`}
                data-preset-filename={preset.filename}
                disabled={isThisLoading}
                title={`${preset.description} (${preset.filename})`}
                onClick={() => onLoadPreset(preset)}
                className={`w-full text-left rounded-md border px-2.5 py-2 transition-all cursor-pointer disabled:opacity-70 ${
                  isActive
                    ? 'bg-[#0c1d38] border-[#0095ff] shadow-[0_0_14px_rgba(0,149,255,0.24)]'
                    : 'bg-[#070912] border-[#263252] hover:border-[#d4af37] hover:bg-[#10162c]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isActive
                          ? 'bg-[#0095ff] shadow-[0_0_6px_#0095ff]'
                          : preset.trained
                            ? 'bg-[#d4af37]'
                            : 'bg-[#64748b]'
                      }`}
                    />
                    <span className="text-[11.5px] font-semibold text-[#f7f2df] truncate">
                      {preset.label}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono-tabular text-[9.5px] font-semibold shrink-0 border ${
                      isThisLoading
                        ? 'bg-[#0d1f3a] border-[#0095ff]/70 text-[#72c8ff]'
                        : isActive
                          ? 'bg-[#0095ff] border-[#0095ff] text-[#0b0d19]'
                          : 'bg-[#10182f] border-[#0095ff]/45 text-[#66c2ff]'
                    }`}
                  >
                    {isThisLoading ? (
                      <>
                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                        <span>Loading…</span>
                      </>
                    ) : isActive ? (
                      <span>ACTIVE · {preset.wasmHz || 144} Hz</span>
                    ) : (
                      <span>Load {preset.wasmHz || 144} Hz</span>
                    )}
                  </span>
                </div>

                {preset.architectureSummary && (
                  <div className="mt-0.5 pl-3 text-[9.5px] text-[#8fa4c9] truncate">
                    {preset.architectureSummary}
                  </div>
                )}

                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-3 font-mono-tabular text-[9.5px] text-[#8fa1c2]">
                  {preset.dof !== null && (
                    <span className="px-1 py-px rounded bg-[#101933] border border-[#0095ff]/35 text-[#8fd4ff] font-semibold">
                      {preset.dof}-DOF
                    </span>
                  )}
                  <span
                    className={
                      preset.posRmseReductionPct !== null
                        ? 'text-[#3dd68c] font-semibold'
                        : 'text-[#d4af37]'
                    }
                  >
                    {preset.badge}
                  </span>
                  {showPeakGravityGain && preset.peakJointPosRmseReductionPct !== null && (
                    <span className="text-[#5cc2ff]">
                      up to -{preset.peakJointPosRmseReductionPct.toFixed(1)}% {preset.peakJointLabel ?? 'gravity'}
                    </span>
                  )}
                  {preset.spectralBound !== null && (
                    <span className="text-[#d4af37] font-semibold">
                      L={preset.spectralBound.toFixed(2)}
                    </span>
                  )}
                  <span className="text-[#72c8ff]">{preset.wasmHz || 144} Hz WASM</span>
                  <span>{sizeKb} KB</span>
                  {preset.gpu && <span className="text-[#6f83a8]">{preset.gpu}</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});

interface FmuQuickPresetSwitcherStripProps {
  trainedPresets: readonly TrainedFmuPresetMeta[];
  loadedFilename: string;
  isLoadingFmu: boolean;
  loadingPresetFilename: string | null;
  onLoadPreset: (preset: TrainedFmuPresetMeta) => void;
}

/**
 * Inline 1-click Quick Preset Switcher rendered right above the active live Co-Sim
 * sparkline whenever an archive is mounted — enables instant hot-swapping across all
 * 4 GPU-trained Gemmai ∞ `.FMU` archives without unloading or scrolling back up.
 */
const FmuQuickPresetSwitcherStrip = React.memo(function FmuQuickPresetSwitcherStrip({
  trainedPresets,
  loadedFilename,
  isLoadingFmu,
  loadingPresetFilename,
  onLoadPreset,
}: FmuQuickPresetSwitcherStripProps) {
  if (trainedPresets.length === 0) return null;
  return (
    <div
      data-testid="fmu-quick-preset-switcher"
      className="rounded-lg bg-[#0c1123] border border-[#d4af37]/50 px-2.5 py-2 space-y-1.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#f3e5b8] flex items-center gap-1.5">
          <Cpu className="w-3 h-3 text-[#d4af37]" />
          <span>Quick Preset Hot-Swap</span>
        </span>
        <span className="font-mono-tabular text-[9.5px] text-[#72c8ff]">
          1-Click · Zero Unload
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {trainedPresets.map((preset) => {
          const isActive = loadedFilename === preset.filename;
          const isThisLoading = isLoadingFmu && loadingPresetFilename === preset.filename;
          return (
            <button
              key={preset.filename}
              type="button"
              data-testid={`fmu-quick-switch-${preset.filename}`}
              disabled={isThisLoading}
              title={`Instant hot-swap to ${preset.label} (${preset.filename})`}
              onClick={() => onLoadPreset(preset)}
              className={`flex items-center justify-between gap-1.5 rounded px-2 py-1 text-left transition-all cursor-pointer disabled:opacity-65 border ${
                isActive
                  ? 'bg-[#0095ff] border-[#0095ff] text-[#0b0d19] font-bold shadow-[0_0_10px_rgba(0,149,255,0.35)]'
                  : 'bg-[#070912] border-[#253252] text-[#dce6f7] hover:border-[#d4af37] hover:text-white'
              }`}
            >
              <span className="text-[10px] truncate">
                {preset.shortLabel || preset.label}
              </span>
              <span
                className={`font-mono-tabular text-[9px] px-1 py-px rounded shrink-0 ${
                  isActive
                    ? 'bg-[#0b0d19]/20 text-[#0b0d19] font-bold'
                    : 'bg-[#10182f] text-[#72c8ff]'
                }`}
              >
                {isThisLoading ? (
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                ) : preset.dof !== null ? (
                  `${preset.dof}D`
                ) : (
                  'FMU'
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
});

interface FmuPinSlidersSectionProps {
  dof: number;
  dofDescriptors: readonly FmuDofDescriptor[];
  pinTab: 'inputs' | 'parameters';
  autoExcite: boolean;
  selectedDof: number;
  showAllDofs: boolean;
  inputPins: readonly Fmi3ModelVariable[];
  parameterPins: readonly Fmi3ModelVariable[];
  visibleInputPins: readonly Fmi3ModelVariable[];
  visibleParameterPins: readonly Fmi3ModelVariable[];
  sliderBoundsByVr: ReadonlyMap<number, { min: number; max: number; step: number }>;
  pinValues: Readonly<Record<number, number>>;
  onChangePinTab: (tab: 'inputs' | 'parameters') => void;
  onToggleAutoExcite: () => void;
  onSelectDof: (dofIdx: number) => void;
  onToggleShowAllDofs: () => void;
  onPinSliderChange: (variable: Fmi3ModelVariable, nextVal: number) => void;
}

/**
 * Memoized FMI 3.0 Input & Tunable Parameter slider rack isolated from 30 Hz
 * telemetry updates so 17-DOF and 23-DOF pins never churn during 144 Hz playback.
 */
const FmuPinSlidersSection = React.memo(function FmuPinSlidersSection({
  dof,
  dofDescriptors,
  pinTab,
  autoExcite,
  selectedDof,
  showAllDofs,
  inputPins,
  parameterPins,
  visibleInputPins,
  visibleParameterPins,
  sliderBoundsByVr,
  pinValues,
  onChangePinTab,
  onToggleAutoExcite,
  onSelectDof,
  onToggleShowAllDofs,
  onPinSliderChange,
}: FmuPinSlidersSectionProps) {
  const activePins = pinTab === 'inputs' ? visibleInputPins : visibleParameterPins;
  const activeDesc = dofDescriptors[Math.min(selectedDof, Math.max(0, dofDescriptors.length - 1))];
  return (
    <div className="rounded-lg bg-[#0e1224] border border-[#263354] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1" role="tablist" aria-label="FMU Variable Pins">
          <button
            type="button"
            role="tab"
            aria-selected={pinTab === 'inputs'}
            data-testid="fmu-tab-inputs"
            onClick={() => onChangePinTab('inputs')}
            className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border cursor-pointer ${
              pinTab === 'inputs'
                ? 'bg-[#0d2240] text-[#5cc2ff] border-[#0095ff]'
                : 'bg-[#070912] text-[#8d9cb8] border-[#222d4a] hover:text-white'
            }`}
          >
            <Zap className="w-3 h-3" />
            <span>Inputs ({inputPins.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pinTab === 'parameters'}
            data-testid="fmu-tab-parameters"
            onClick={() => onChangePinTab('parameters')}
            className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border cursor-pointer ${
              pinTab === 'parameters'
                ? 'bg-[#211b10] text-[#f3df98] border-[#d4af37]'
                : 'bg-[#070912] text-[#8d9cb8] border-[#222d4a] hover:text-white'
            }`}
          >
            <Sliders className="w-3 h-3" />
            <span>Tunable Params ({parameterPins.length})</span>
          </button>
        </div>

        <button
          type="button"
          data-testid="fmu-auto-excite-toggle"
          aria-pressed={autoExcite}
          onClick={onToggleAutoExcite}
          className={`px-2 py-1 text-[10px] font-mono-tabular font-semibold rounded border cursor-pointer ${
            autoExcite
              ? 'bg-[#0c263f] border-[#0095ff] text-[#66c2ff]'
              : 'bg-[#070912] border-[#2a3656] text-[#8c9cb8] hover:text-white'
          }`}
        >
          {autoExcite ? 'Drive: Auto Sine' : 'Drive: Manual'}
        </button>
      </div>

      {/* Physical Coordinate Header + Multi-DOF Selector Bar */}
      {activeDesc && (
        <div className="flex items-center justify-between gap-2 rounded bg-[#080b16] border border-[#1f2b49] px-2 py-1 text-[10px] font-mono-tabular">
          <span className="text-[#dce6f7] truncate">
            <span className="text-[#d4af37] font-semibold">J{activeDesc.dofIndex}:</span>{' '}
            {showAllDofs ? `Showing All ${dof} DOFs` : activeDesc.labelWithUnit}
          </span>
          <span
            className={`px-1.5 py-px rounded border shrink-0 font-semibold ${
              activeDesc.isLinear
                ? 'bg-[#211b10] border-[#d4af37]/65 text-[#f3df98]'
                : 'bg-[#09182e] border-[#0095ff]/55 text-[#72c8ff]'
            }`}
          >
            {activeDesc.isLinear ? 'Prismatic · m' : 'Revolute · rad'}
          </span>
        </div>
      )}

      {dof > 1 && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {dofDescriptors.map((desc) => (
            <button
              key={desc.dofIndex}
              type="button"
              data-testid={`fmu-dof-pill-${desc.dofIndex}`}
              title={`${desc.labelWithUnit} [${desc.rawJointName}]`}
              onClick={() => onSelectDof(desc.dofIndex)}
              className={`px-1.5 py-0.5 text-[9.5px] font-mono-tabular rounded border cursor-pointer ${
                !showAllDofs && selectedDof === desc.dofIndex
                  ? 'bg-[#0095ff] text-[#0b0d19] border-[#0095ff] font-bold'
                  : desc.isLinear
                    ? 'bg-[#15120c] text-[#f3df98] border-[#d4af37]/45 hover:border-[#d4af37]'
                    : 'bg-[#070912] text-[#9eb0cc] border-[#253252] hover:text-white'
              }`}
            >
              {dof <= 7
                ? `J${desc.dofIndex} · ${desc.shortLabelWithUnit}`
                : `J${desc.dofIndex} (${desc.posUnit})`}
            </button>
          ))}
          <button
            type="button"
            onClick={onToggleShowAllDofs}
            className={`ml-auto px-2 py-0.5 text-[10px] font-mono-tabular rounded border cursor-pointer ${
              showAllDofs
                ? 'bg-[#d4af37] text-[#0b0d19] border-[#d4af37] font-bold'
                : 'bg-[#070912] text-[#d4af37] border-[#d4af37]/45 hover:border-[#d4af37]'
            }`}
          >
            {showAllDofs ? 'All DOFs' : 'Show All'}
          </button>
        </div>
      )}

      {/* Sliders List */}
      <div className="space-y-2.5 max-h-[240px] overflow-y-auto forge-scroll pr-1">
        {activePins.map((v) => {
          const bounds = sliderBoundsByVr.get(v.valueReference) ?? computeSliderBounds(v);
          const currentVal = pinValues[v.valueReference] ?? v.start ?? 0;
          const isParam = v.causality === 'parameter';
          const resolvedUnit = resolveFmiVariablePhysicalUnit(v, dofDescriptors);
          return (
            <div key={v.valueReference} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <label
                  htmlFor={`fmu-vr-${v.valueReference}`}
                  className="text-[#c5d1e6] font-mono-tabular truncate"
                  title={v.description ?? v.name}
                >
                  <span className="text-[#697b9e] mr-1">[{v.valueReference}]</span>
                  {formatFmiPinDisplayLabel(v, dofDescriptors)}
                </label>
                <span
                  className={`font-mono-tabular font-semibold shrink-0 ${
                    isParam ? 'text-[#f3df98]' : 'text-[#5cc2ff]'
                  }`}
                >
                  {currentVal.toFixed(bounds.step < 0.05 ? 3 : 2)}
                  {resolvedUnit ? ` ${resolvedUnit}` : ''}
                </span>
              </div>
              <input
                id={`fmu-vr-${v.valueReference}`}
                data-testid={`fmu-slider-${v.name}`}
                type="range"
                min={bounds.min}
                max={bounds.max}
                step={bounds.step}
                value={Math.min(bounds.max, Math.max(bounds.min, currentVal))}
                onChange={(e) => onPinSliderChange(v, parseFloat(e.target.value))}
                className={`w-full h-1.5 rounded-lg appearance-none bg-[#070912] cursor-pointer ${
                  isParam ? 'accent-[#d4af37]' : 'accent-[#0095ff]'
                }`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
});

export function FmuCoSimInspectorDrawer({
  open,
  recipe,
  muted,
  incomingPayload,
  onClose,
  onBuildCurrentAssetFmu,
  onMountExternalGlb,
  onUnloadExternalGlb,
  onApplyLivePose,
  onToggleMute,
  onToast,
}: FmuCoSimInspectorDrawerProps) {
  const [selectedPreset, setSelectedPreset] = useState<FmuPhysicsPresetId>('custom_recipe');
  const [useSyntheticDemoWeights, setUseSyntheticDemoWeights] = useState<boolean>(false);
  const [isDragHover, setIsDragHover] = useState(false);
  const [isLoadingFmu, setIsLoadingFmu] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedFilename, setLoadedFilename] = useState<string>('');
  const [unpacked, setUnpacked] = useState<UnpackedFmuArchive | null>(null);
  const [mountStats, setMountStats] = useState<ExternalGlbMountStats | null>(null);
  const [fmiRuntimeVersion, setFmiRuntimeVersion] = useState<string>('3.0');
  const [isPlaceholderKernel, setIsPlaceholderKernel] = useState<boolean>(false);
  const [injectedDemoResidual, setInjectedDemoResidual] = useState<boolean>(false);

  const [isRunning, setIsRunning] = useState(true);
  const [autoExcite, setAutoExcite] = useState(true);
  const [alpha, setAlpha] = useState<number>(1.0);
  const [traceChannel, setTraceChannel] = useState<TraceChannel>('q_pos');
  const [selectedDof, setSelectedDof] = useState<number>(0);
  const [showAllDofs, setShowAllDofs] = useState<boolean>(false);
  const [pinTab, setPinTab] = useState<'inputs' | 'parameters'>('inputs');
  const [pinValues, setPinValues] = useState<Record<number, number>>({});

  const [liveTelemetry, setLiveTelemetry] = useState<{
    time: number;
    analyticalQPos: number;
    hybridQPos: number;
    analyticalQVel: number;
    hybridQVel: number;
    residualDelta: number;
    maxResidualDelta: number;
    contactImpulseFoley: number;
    measuredHz: number;
    rmsPosDivergence: number;
    peakPosDivergence: number;
    peakResidualDelta: number;
    ringSampleCount: number;
    ringWindowSec: number;
  }>({
    time: 0,
    analyticalQPos: 0,
    hybridQPos: 0,
    analyticalQVel: 0,
    hybridQVel: 0,
    residualDelta: 0,
    maxResidualDelta: 0,
    contactImpulseFoley: 0,
    measuredHz: 144,
    rmsPosDivergence: 0,
    peakPosDivergence: 0,
    peakResidualDelta: 0,
    ringSampleCount: 0,
    ringWindowSec: 0,
  });

  const [isRunningSelfTest, setIsRunningSelfTest] = useState(false);
  const [roundtripReport, setRoundtripReport] = useState<FmuRoundtripReport | null>(null);
  const [trainedPresets, setTrainedPresets] = useState<TrainedFmuPresetMeta[]>([]);
  const [isFetchingPresets, setIsFetchingPresets] = useState(false);
  const [presetsChecked, setPresetsChecked] = useState(false);
  const [loadingPresetFilename, setLoadingPresetFilename] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sparklineCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sparklineGradCacheRef = useRef<{
    ctx: CanvasRenderingContext2D;
    padT: number;
    plotH: number;
    grad: CanvasGradient;
  } | null>(null);
  const runnerRef = useRef<DualTraceRunner | null>(null);
  const traceRingRef = useRef<FmuTraceRingBuffer>(new FmuTraceRingBuffer(TRACE_BUFFER_CAPACITY));
  const ringSummaryScratchRef = useRef<FmuTraceRingSummary>(createEmptyTraceRingSummary());
  const activeDofDescriptorRef = useRef<FmuDofDescriptor | null>(null);
  const exciteVrsRef = useRef<Uint32Array>(new Uint32Array(0));
  const exciteValsRef = useRef<Float64Array>(new Float64Array(0));
  const loadGenerationRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);
  const openRef = useRef<boolean>(open);
  const presetListAbortRef = useRef<AbortController | null>(null);
  const presetDownloadAbortRef = useRef<AbortController | null>(null);
  const lastIncomingSeqRef = useRef<number>(-1);
  const wasOpenRef = useRef<boolean>(false);
  const isRunningRef = useRef<boolean>(isRunning);
  const autoExciteRef = useRef<boolean>(autoExcite);
  const selectedDofRef = useRef<number>(selectedDof);
  const traceChannelRef = useRef<TraceChannel>(traceChannel);
  const alphaRef = useRef<number>(alpha);
  const mutedRef = useRef<boolean>(muted);
  const lastFoleyTriggerMsRef = useRef<number>(0);
  const onApplyLivePoseRef = useRef(onApplyLivePose);
  const onUnloadExternalGlbRef = useRef(onUnloadExternalGlb);

  openRef.current = open;
  isRunningRef.current = isRunning;
  autoExciteRef.current = autoExcite;
  selectedDofRef.current = selectedDof;
  traceChannelRef.current = traceChannel;
  alphaRef.current = alpha;
  mutedRef.current = muted;
  onApplyLivePoseRef.current = onApplyLivePose;
  onUnloadExternalGlbRef.current = onUnloadExternalGlb;

  const ensureExciteBuffers = useCallback((dof: number) => {
    const needed = dof * 2;
    if (exciteVrsRef.current.length !== needed) {
      const vrs = new Uint32Array(needed);
      for (let i = 0; i < dof; i += 1) {
        vrs[i] = getVrUTorque(i);
        vrs[dof + i] = getVrUTargetPos(i);
      }
      exciteVrsRef.current = vrs;
      exciteValsRef.current = new Float64Array(needed);
    }
  }, []);

  const disposeActiveRunner = useCallback((invalidatePendingLoads = false) => {
    if (invalidatePendingLoads) {
      loadGenerationRef.current += 1;
      presetDownloadAbortRef.current?.abort();
      presetDownloadAbortRef.current = null;
    }
    const activeRunner = runnerRef.current;
    runnerRef.current = null;
    disposeDualTraceRunnerSafe(activeRunner);
    traceRingRef.current.clear();
  }, []);

  const fetchTrainedPresets = useCallback(async () => {
    presetListAbortRef.current?.abort();
    const controller = new AbortController();
    presetListAbortRef.current = controller;
    setIsFetchingPresets(true);
    try {
      const resp = await fetch('/api/fmu/presets', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const contentType = (resp.headers.get('content-type') ?? '').toLowerCase();
      if (!resp.ok || !contentType.includes('application/json')) {
        if (!controller.signal.aborted && mountedRef.current) {
          setTrainedPresets([]);
          setPresetsChecked(true);
        }
        return;
      }
      const payload = (await resp.json()) as { presets?: unknown };
      const list = Array.isArray(payload.presets)
        ? (payload.presets as TrainedFmuPresetMeta[]).filter(
            (item) =>
              item &&
              typeof item === 'object' &&
              typeof item.filename === 'string' &&
              typeof item.label === 'string',
          )
        : [];
      if (!controller.signal.aborted && mountedRef.current) {
        setTrainedPresets(list);
        setPresetsChecked(true);
      }
    } catch {
      if (!controller.signal.aborted && mountedRef.current) {
        setTrainedPresets([]);
        setPresetsChecked(true);
      }
    } finally {
      if (!controller.signal.aborted && mountedRef.current) {
        setIsFetchingPresets(false);
      }
    }
  }, []);

  const drawSparkline = useCallback(() => {
    const canvas = sparklineCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || 412;
    const cssH = canvas.clientHeight || 138;
    const targetW = Math.max(100, Math.round(cssW * dpr));
    const targetH = Math.max(60, Math.round(cssH * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      sparklineGradCacheRef.current = null;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Deep obsidian sparkline well
    ctx.fillStyle = '#070912';
    ctx.fillRect(0, 0, cssW, cssH);

    const padL = 8;
    const padR = 8;
    const padT = 14;
    const padB = 18;
    const plotW = Math.max(10, cssW - padL - padR);
    const plotH = Math.max(10, cssH - padT - padB);

    // Subtle 24k gold Kintsugi gridlines
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g += 1) {
      const y = padT + (plotH * g) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
    }

    const ring = traceRingRef.current;
    const sampleCount = ring.length;
    const channel = traceChannelRef.current;

    if (sampleCount < 2) {
      ctx.fillStyle = 'rgba(180, 196, 224, 0.55)';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillText('Awaiting 144 Hz fmi3DoStep stream...', padL + 8, padT + plotH * 0.54);
      ctx.restore();
      return;
    }

    const analyticalArr =
      channel === 'q_pos' ? ring.analyticalQPos : ring.analyticalQVel;
    const hybridArr =
      channel === 'q_pos'
        ? ring.hybridQPos
        : channel === 'q_vel'
          ? ring.hybridQVel
          : ring.residualDelta;

    let minVal = Infinity;
    let maxVal = -Infinity;
    if (channel === 'residual_delta') {
      minVal = 0;
      for (let i = 0; i < sampleCount; i += 1) {
        const hv = hybridArr[ring.slotAt(i)];
        if (hv > maxVal) maxVal = hv;
      }
    } else {
      for (let i = 0; i < sampleCount; i += 1) {
        const slot = ring.slotAt(i);
        const av = analyticalArr[slot];
        const hv = hybridArr[slot];
        if (av < minVal) minVal = av;
        if (av > maxVal) maxVal = av;
        if (hv < minVal) minVal = hv;
        if (hv > maxVal) maxVal = hv;
      }
    }

    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
      minVal = -1;
      maxVal = 1;
    }
    if (channel === 'residual_delta') {
      minVal = 0;
      maxVal = Math.max(0.25, maxVal * 1.2);
    } else {
      const range = Math.max(0.2, maxVal - minVal);
      const margin = range * 0.16;
      minVal -= margin;
      maxVal += margin;
    }

    const invSpan = 1 / Math.max(1e-6, maxVal - minVal);
    const xStep = plotW / Math.max(1, sampleCount - 1);

    // Zero-axis Kintsugi reference hairline when 0 is within range
    if (minVal < 0 && maxVal > 0) {
      const y0 = padT + (1 - (0 - minVal) * invSpan) * plotH;
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.34)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(padL, y0);
      ctx.lineTo(padL + plotW, y0);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 1. Pure Analytical Trace (alpha = 0.0) — Dashed 24k Gold (#d4af37)
    if (channel !== 'residual_delta') {
      ctx.save();
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let i = 0; i < sampleCount; i += 1) {
        const v = analyticalArr[ring.slotAt(i)];
        const x = padL + i * xStep;
        const y = padT + (1 - (v - minVal) * invSpan) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 2. Hybrid NeuralFMU Trace (live alpha) — Glowing Electric Cyan (#0095ff)
    ctx.save();
    let gradCache = sparklineGradCacheRef.current;
    if (!gradCache || gradCache.ctx !== ctx || gradCache.padT !== padT || gradCache.plotH !== plotH) {
      const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      grad.addColorStop(0, 'rgba(0, 149, 255, 0.24)');
      grad.addColorStop(1, 'rgba(0, 149, 255, 0.01)');
      gradCache = { ctx, padT, plotH, grad };
      sparklineGradCacheRef.current = gradCache;
    }

    ctx.beginPath();
    for (let i = 0; i < sampleCount; i += 1) {
      const v = hybridArr[ring.slotAt(i)];
      const x = padL + i * xStep;
      const y = padT + (1 - (v - minVal) * invSpan) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(padL + (sampleCount - 1) * xStep, padT + plotH);
    ctx.lineTo(padL, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = gradCache.grad;
    ctx.fill();

    ctx.strokeStyle = '#0095ff';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(0, 149, 255, 0.72)';
    ctx.shadowBlur = 7;
    ctx.beginPath();
    for (let i = 0; i < sampleCount; i += 1) {
      const v = hybridArr[ring.slotAt(i)];
      const x = padL + i * xStep;
      const y = padT + (1 - (v - minVal) * invSpan) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Glowing terminal telemetry bead
    const lastSlot = ring.lastSlot();
    const lastVal = lastSlot >= 0 ? hybridArr[lastSlot] : 0;
    const lastX = padL + (sampleCount - 1) * xStep;
    const lastY = padT + (1 - (lastVal - minVal) * invSpan) * plotH;
    ctx.fillStyle = '#66c2ff';
    ctx.beginPath();
    ctx.arc(lastX, lastY, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Range, physical unit & channel labels
    const activeDofDesc = activeDofDescriptorRef.current;
    const channelUnit =
      channel === 'q_vel'
        ? (activeDofDesc?.velUnit ?? 'rad/s')
        : channel === 'residual_delta'
          ? (activeDofDesc?.accUnit ?? 'rad/s²')
          : (activeDofDesc?.posUnit ?? 'rad');

    ctx.fillStyle = 'rgba(212, 175, 55, 0.85)';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(`max ${maxVal.toFixed(2)} ${channelUnit}`, padL + 3, padT + 9);
    ctx.fillText(`min ${minVal.toFixed(2)} ${channelUnit}`, padL + 3, cssH - 5);

    if (activeDofDesc) {
      const dofTag = activeDofDesc.shortLabelWithUnit;
      const dtw = ctx.measureText(dofTag).width;
      ctx.fillStyle = 'rgba(196, 214, 242, 0.82)';
      ctx.fillText(dofTag, cssW - padR - dtw - 2, padT + 9);
    }

    const lastTime = lastSlot >= 0 ? ring.times[lastSlot] : 0;
    const tLabel = `t=${lastTime.toFixed(2)}s · α=${alphaRef.current.toFixed(2)}`;
    const tw = ctx.measureText(tLabel).width;
    ctx.fillStyle = '#5cc2ff';
    ctx.fillText(tLabel, cssW - padR - tw - 2, cssH - 5);

    ctx.restore();
  }, []);

  const loadFmuArchiveBytes = useCallback(
    async (fmuBytes: Uint8Array, filename: string, existingLoadGen?: number) => {
      const loadGen = existingLoadGen ?? ++loadGenerationRef.current;
      if (existingLoadGen === undefined) {
        presetDownloadAbortRef.current?.abort();
        presetDownloadAbortRef.current = null;
        setLoadingPresetFilename(null);
      }
      setIsLoadingFmu(true);
      setLoadError(null);
      disposeActiveRunner(false);

      let createdRunner: DualTraceRunner | null = null;
      try {
        const parsed = unpackAndValidateFmuArchive(fmuBytes);
        if (loadGen !== loadGenerationRef.current || !mountedRef.current || !openRef.current) {
          return;
        }
        setUnpacked(parsed);
        setLoadedFilename(filename);
        setSelectedDof(0);
        selectedDofRef.current = 0;
        setInjectedDemoResidual(false);

        const initialPins: Record<number, number> = {};
        for (const v of parsed.modelDescription.variables) {
          if (typeof v.start === 'number' && Number.isFinite(v.start)) {
            initialPins[v.valueReference] = v.start;
          }
        }
        setPinValues(initialPins);

        const stats = await onMountExternalGlb(parsed.glbBytes, parsed.modelIdentifier, {
          dof: parsed.physicsParams.dof,
          jointNames: parsed.physicsParams.jointNames,
          preset: parsed.physicsParams.preset,
        });
        if (loadGen !== loadGenerationRef.current || !mountedRef.current || !openRef.current) {
          if (!mountedRef.current || !openRef.current) {
            onUnloadExternalGlbRef.current();
          }
          return;
        }
        setMountStats(stats);

        const placeholder = isPlaceholderKernelBytes(parsed.wasmBytes);
        setIsPlaceholderKernel(placeholder);
        if (placeholder) {
          setLoadError(
            'This .fmu contains the placeholder WASM header; compile src/fmu/kernel to run live 144 Hz fmi3DoStep.',
          );
          setIsRunning(false);
          onToast(`Loaded ${filename} (GLB mounted; awaiting compiled WASM kernel)`);
          return;
        }

        createdRunner = await createDualTraceRunner(
          {
            wasmBytes: parsed.wasmBytes,
            physicsParamsJson: parsed.physicsParamsJson,
            physicsParams: parsed.physicsParams,
            neuralResidualBytes: parsed.neuralResidualBytes,
            modelIdentifier: parsed.modelIdentifier,
            instantiationToken: parsed.modelDescription.instantiationToken,
            startTime: 0,
          },
          alphaRef.current,
        );

        if (loadGen !== loadGenerationRef.current || !mountedRef.current || !openRef.current) {
          disposeDualTraceRunnerSafe(createdRunner);
          createdRunner = null;
          if (!mountedRef.current || !openRef.current) {
            onUnloadExternalGlbRef.current();
          }
          return;
        }

        // Guarantee previous runner is terminated & freed before installing new runner
        if (runnerRef.current) {
          disposeDualTraceRunnerSafe(runnerRef.current);
          runnerRef.current = null;
        }
        runnerRef.current = createdRunner;
        const runner = createdRunner;
        createdRunner = null;
        ensureExciteBuffers(runner.dof);
        setFmiRuntimeVersion(runner.hybrid.fmiVersion);

        const snap = runner.readSnapshotsInPlace();
        const ring = traceRingRef.current;
        ring.clear();
        ring.push(
          snap.time,
          snap.analytical.qPos[0] ?? 0,
          snap.hybrid.qPos[0] ?? 0,
          snap.analytical.qVel[0] ?? 0,
          snap.hybrid.qVel[0] ?? 0,
          snap.hybrid.residualDelta[0] ?? 0,
          snap.contactImpulseFoley,
        );
        const initSummary = ring.computeSummaryInto(ringSummaryScratchRef.current);

        setLiveTelemetry({
          time: snap.time,
          analyticalQPos: snap.analytical.qPos[0] ?? 0,
          hybridQPos: snap.hybrid.qPos[0] ?? 0,
          analyticalQVel: snap.analytical.qVel[0] ?? 0,
          hybridQVel: snap.hybrid.qVel[0] ?? 0,
          residualDelta: snap.hybrid.residualDelta[0] ?? 0,
          maxResidualDelta: snap.maxResidualDelta,
          contactImpulseFoley: snap.contactImpulseFoley,
          measuredHz: Math.round(1 / (parsed.physicsParams.fixedInternalStepSize || FMU_DEFAULT_FIXED_STEP_SIZE)),
          rmsPosDivergence: initSummary.rmsPosDivergence,
          peakPosDivergence: initSummary.peakPosDivergence,
          peakResidualDelta: initSummary.peakResidualDelta,
          ringSampleCount: initSummary.sampleCount,
          ringWindowSec: initSummary.windowDurationSec,
        });

        setIsRunning(true);
        setAutoExcite(true);
        onApplyLivePoseRef.current(snap.hybrid.qPos, snap.hybrid.qVel, snap.contactImpulseFoley);
        drawSparkline();

        onToast(
          `Mounted ${filename} · FMI ${runner.hybrid.fmiVersion} · ${parsed.physicsParams.dof}-DOF (${stats.meshCount} meshes)`,
        );
      } catch (err) {
        if (createdRunner) {
          disposeDualTraceRunnerSafe(createdRunner);
          createdRunner = null;
        }
        if (loadGen === loadGenerationRef.current && mountedRef.current) {
          const msg = err instanceof Error ? err.message : String(err);
          setLoadError(msg);
          onToast(`FMU load failed: ${msg}`);
        }
      } finally {
        if (loadGen === loadGenerationRef.current && mountedRef.current) {
          setIsLoadingFmu(false);
          setLoadingPresetFilename(null);
        }
      }
    },
    [disposeActiveRunner, drawSparkline, ensureExciteBuffers, onMountExternalGlb, onToast],
  );

  const handleLoadTrainedPreset = useCallback(
    async (preset: TrainedFmuPresetMeta) => {
      const loadGen = ++loadGenerationRef.current;
      presetDownloadAbortRef.current?.abort();
      const controller = new AbortController();
      presetDownloadAbortRef.current = controller;
      setLoadingPresetFilename(preset.filename);
      setIsLoadingFmu(true);
      setLoadError(null);
      disposeActiveRunner(false);

      try {
        const resp = await fetch(preset.downloadUrl, {
          method: 'GET',
          signal: controller.signal,
        });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status} while fetching ${preset.filename}`);
        }
        const buf = await resp.arrayBuffer();
        if (
          controller.signal.aborted ||
          loadGen !== loadGenerationRef.current ||
          !mountedRef.current ||
          !openRef.current
        ) {
          return;
        }
        const bytes = new Uint8Array(buf);
        if (bytes.byteLength < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
          throw new Error(`Preset "${preset.filename}" did not return a valid .FMU ZIP archive`);
        }
        await loadFmuArchiveBytes(bytes, preset.filename, loadGen);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        if (loadGen === loadGenerationRef.current && mountedRef.current) {
          const msg = err instanceof Error ? err.message : String(err);
          setLoadError(msg);
          setIsLoadingFmu(false);
          setLoadingPresetFilename(null);
          onToast(`Trained preset load failed: ${msg}`);
        }
      }
    },
    [disposeActiveRunner, loadFmuArchiveBytes, onToast],
  );

  // Discover GPU-trained Gemmai Hardware .FMU presets whenever drawer opens
  useEffect(() => {
    if (!open) return;
    void fetchTrainedPresets();
    return () => {
      presetListAbortRef.current?.abort();
      presetListAbortRef.current = null;
    };
  }, [open, fetchTrainedPresets]);

  // React to incoming payloads from global drag-and-drop or "Inspect in Live Co-Sim"
  useEffect(() => {
    if (!open || !incomingPayload) return;
    if (incomingPayload.seq === lastIncomingSeqRef.current) return;
    lastIncomingSeqRef.current = incomingPayload.seq;
    void loadFmuArchiveBytes(incomingPayload.bytes, incomingPayload.filename);
  }, [open, incomingPayload, loadFmuArchiveBytes]);

  // Dispose WASM runner & restore forged studio asset cleanly when drawer closes or unmounts
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      disposeActiveRunner(true);
      setUnpacked(null);
      setMountStats(null);
      setLoadedFilename('');
      setLoadError(null);
      setLoadingPresetFilename(null);
      setIsLoadingFmu(false);
      setInjectedDemoResidual(false);
      onUnloadExternalGlbRef.current();
    }
  }, [open, disposeActiveRunner]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      presetListAbortRef.current?.abort();
      presetListAbortRef.current = null;
      disposeActiveRunner(true);
      onUnloadExternalGlbRef.current();
    };
  }, [disposeActiveRunner]);

  // 144 Hz Lockstep Accumulator Loop tied to requestAnimationFrame
  useEffect(() => {
    if (!open || !unpacked || isPlaceholderKernel) return;
    const dtFixed =
      unpacked.physicsParams.fixedInternalStepSize > 1e-6
        ? unpacked.physicsParams.fixedInternalStepSize
        : FMU_DEFAULT_FIXED_STEP_SIZE;

    ensureExciteBuffers(unpacked.physicsParams.dof);

    let rafId = 0;
    let lastFrameMs = performance.now();
    let accumulator = 0;
    let lastUiSyncMs = 0;
    let lastSparklineDrawMs = 0;
    let sparklineDirty = false;
    let stepCounter = 0;
    let hzWindowStartMs = performance.now();
    let measuredHz = Math.round(1 / dtFixed);

    const applyAutoExcitationBatch = (runner: DualTraceRunner, tNow: number) => {
      const p = runner.physicsParams;
      const dof = runner.dof;
      const vrs = exciteVrsRef.current;
      const vals = exciteValsRef.current;
      if (vrs.length !== dof * 2 || vals.length !== dof * 2) {
        return;
      }
      const twoPiTarget = 2 * Math.PI * 0.65 * tNow;
      const twoPiTorque = 2 * Math.PI * 0.95 * tNow;
      for (let i = 0; i < dof; i += 1) {
        const qMin = p.qMin[i] ?? -Math.PI;
        const qMax = p.qMax[i] ?? Math.PI;
        const qInit = p.qPosInit[i] ?? 0;
        const maxTorque = p.maxTorque[i] ?? 40;
        const span = Math.max(0.2, qMax - qMin);
        const margin = 0.06 * span;
        const rawTarget = qInit + 0.24 * span * Math.sin(twoPiTarget + i * 0.55);
        const clampedTarget = Math.min(qMax - margin, Math.max(qMin + margin, rawTarget));
        const driveTorque =
          Math.min(4.5, 0.22 * maxTorque) * Math.sin(twoPiTorque + i * 0.35);

        vals[i] = driveTorque;
        vals[dof + i] = clampedTarget;
      }
      runner.setInputsBatch(vrs, vals);
    };

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);
      const runner = runnerRef.current;
      if (!runner) return;

      const frameDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      if (!isRunningRef.current) {
        return;
      }

      accumulator += frameDt;
      let latestStep: DualTraceStepView | null = null;
      let subSteps = 0;
      const maxSubStepsPerFrame = 8;
      const dofIdx = Math.min(selectedDofRef.current, runner.dof - 1);
      const ring = traceRingRef.current;

      // 144 Hz WASM Co-Sim lockstep physics loop — ZERO heap allocations & ZERO React setState
      while (accumulator >= dtFixed && subSteps < maxSubStepsPerFrame) {
        if (autoExciteRef.current) {
          applyAutoExcitationBatch(runner, runner.getTime());
        }
        latestStep = runner.stepInPlace(dtFixed);
        accumulator -= dtFixed;
        subSteps += 1;
        stepCounter += 1;

        ring.push(
          latestStep.time,
          latestStep.analytical.qPos[dofIdx] ?? 0,
          latestStep.hybrid.qPos[dofIdx] ?? 0,
          latestStep.analytical.qVel[dofIdx] ?? 0,
          latestStep.hybrid.qVel[dofIdx] ?? 0,
          latestStep.hybrid.residualDelta[dofIdx] ?? 0,
          latestStep.contactImpulseFoley,
        );
      }

      if (accumulator > dtFixed * maxSubStepsPerFrame) {
        accumulator = 0;
      }

      if (latestStep) {
        sparklineDirty = true;
        onApplyLivePoseRef.current(
          latestStep.hybrid.qPos,
          latestStep.hybrid.qVel,
          latestStep.contactImpulseFoley,
        );

        // Subtle tactile foley feedback when contact_impulse_foley spikes & audio is unmuted
        if (
          !mutedRef.current &&
          latestStep.contactImpulseFoley > 0.08 &&
          nowMs - lastFoleyTriggerMsRef.current >= FOLEY_COOLDOWN_MS
        ) {
          lastFoleyTriggerMsRef.current = nowMs;
          const massKg = runner.physicsParams.mass[dofIdx] ?? 1.5;
          foleySynth.triggerImpact(
            Math.min(5.2, 0.85 + latestStep.contactImpulseFoley * 0.35),
            massKg,
            {
              profile: 'metal_clang',
              baseFreqHz: 620,
              resonance: 0.52,
              decaySec: 0.16,
            },
          );
        }

        const hzElapsed = nowMs - hzWindowStartMs;
        if (hzElapsed >= 500) {
          measuredHz = Math.round((stepCounter * 1000) / hzElapsed);
          stepCounter = 0;
          hzWindowStartMs = nowMs;
        }

        // Throttled ~60 Hz Canvas2D sparkline redraw (decoupled from 144 Hz WASM steps)
        if (sparklineDirty && nowMs - lastSparklineDrawMs >= SPARKLINE_REDRAW_INTERVAL_MS) {
          lastSparklineDrawMs = nowMs;
          sparklineDirty = false;
          drawSparkline();
        }

        // Throttled ~30 Hz HUD numeric readout update (zero slider/preset re-renders via React.memo)
        if (nowMs - lastUiSyncMs >= UI_SYNC_INTERVAL_MS) {
          lastUiSyncMs = nowMs;
          const summary = ring.computeSummaryInto(ringSummaryScratchRef.current);
          setLiveTelemetry({
            time: latestStep.time,
            analyticalQPos: latestStep.analytical.qPos[dofIdx] ?? 0,
            hybridQPos: latestStep.hybrid.qPos[dofIdx] ?? 0,
            analyticalQVel: latestStep.analytical.qVel[dofIdx] ?? 0,
            hybridQVel: latestStep.hybrid.qVel[dofIdx] ?? 0,
            residualDelta: latestStep.hybrid.residualDelta[dofIdx] ?? 0,
            maxResidualDelta: latestStep.maxResidualDelta,
            contactImpulseFoley: latestStep.contactImpulseFoley,
            measuredHz,
            rmsPosDivergence: summary.rmsPosDivergence,
            peakPosDivergence: summary.peakPosDivergence,
            peakResidualDelta: summary.peakResidualDelta,
            ringSampleCount: summary.sampleCount,
            ringWindowSec: summary.windowDurationSec,
          });
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [open, unpacked, isPlaceholderKernel, drawSparkline, ensureExciteBuffers]);

  // Redraw sparkline immediately when channel, alpha, or selected DOF updates while paused
  useEffect(() => {
    drawSparkline();
  }, [traceChannel, alpha, selectedDof, drawSparkline]);

  const handleAlphaChange = useCallback((nextAlpha: number) => {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(nextAlpha) ? nextAlpha : 0));
    setAlpha(clamped);
    alphaRef.current = clamped;
    if (runnerRef.current) {
      runnerRef.current.setAlpha(clamped);
    }
    setPinValues((prev) => ({ ...prev, [FMU_VR.NEURAL_RESIDUAL_ALPHA]: clamped }));
  }, []);

  const handlePinSliderChange = useCallback((variable: Fmi3ModelVariable, nextVal: number) => {
    setPinValues((prev) => ({ ...prev, [variable.valueReference]: nextVal }));
    if (variable.causality === 'input' && variable.valueReference !== FMU_VR.NEURAL_RESIDUAL_ALPHA) {
      setAutoExcite(false);
      autoExciteRef.current = false;
    }
    if (!runnerRef.current) return;
    if (variable.causality === 'input') {
      runnerRef.current.setInput(variable.valueReference, nextVal);
    } else if (variable.causality === 'parameter') {
      runnerRef.current.setParameter(variable.valueReference, nextVal);
    }
  }, []);

  const handleSingleStep = useCallback(() => {
    const runner = runnerRef.current;
    if (!runner || !unpacked) return;
    setIsRunning(false);
    isRunningRef.current = false;
    const dt =
      unpacked.physicsParams.fixedInternalStepSize > 1e-6
        ? unpacked.physicsParams.fixedInternalStepSize
        : FMU_DEFAULT_FIXED_STEP_SIZE;
    const stepRes = runner.stepInPlace(dt);
    const dofIdx = Math.min(selectedDofRef.current, runner.dof - 1);
    const ring = traceRingRef.current;
    ring.push(
      stepRes.time,
      stepRes.analytical.qPos[dofIdx] ?? 0,
      stepRes.hybrid.qPos[dofIdx] ?? 0,
      stepRes.analytical.qVel[dofIdx] ?? 0,
      stepRes.hybrid.qVel[dofIdx] ?? 0,
      stepRes.hybrid.residualDelta[dofIdx] ?? 0,
      stepRes.contactImpulseFoley,
    );
    const summary = ring.computeSummaryInto(ringSummaryScratchRef.current);
    onApplyLivePoseRef.current(stepRes.hybrid.qPos, stepRes.hybrid.qVel, stepRes.contactImpulseFoley);
    setLiveTelemetry((prev) => ({
      ...prev,
      time: stepRes.time,
      analyticalQPos: stepRes.analytical.qPos[dofIdx] ?? 0,
      hybridQPos: stepRes.hybrid.qPos[dofIdx] ?? 0,
      analyticalQVel: stepRes.analytical.qVel[dofIdx] ?? 0,
      hybridQVel: stepRes.hybrid.qVel[dofIdx] ?? 0,
      residualDelta: stepRes.hybrid.residualDelta[dofIdx] ?? 0,
      maxResidualDelta: stepRes.maxResidualDelta,
      contactImpulseFoley: stepRes.contactImpulseFoley,
      rmsPosDivergence: summary.rmsPosDivergence,
      peakPosDivergence: summary.peakPosDivergence,
      peakResidualDelta: summary.peakResidualDelta,
      ringSampleCount: summary.sampleCount,
      ringWindowSec: summary.windowDurationSec,
    }));
    drawSparkline();
  }, [unpacked, drawSparkline]);

  const handleResetSimulation = useCallback(() => {
    const runner = runnerRef.current;
    if (!runner) return;
    runner.reset();
    const ring = traceRingRef.current;
    ring.clear();
    const snap = runner.readSnapshotsInPlace();
    const dofIdx = Math.min(selectedDofRef.current, runner.dof - 1);
    ring.push(
      snap.time,
      snap.analytical.qPos[dofIdx] ?? 0,
      snap.hybrid.qPos[dofIdx] ?? 0,
      snap.analytical.qVel[dofIdx] ?? 0,
      snap.hybrid.qVel[dofIdx] ?? 0,
      snap.hybrid.residualDelta[dofIdx] ?? 0,
      snap.contactImpulseFoley,
    );
    const summary = ring.computeSummaryInto(ringSummaryScratchRef.current);
    onApplyLivePoseRef.current(snap.hybrid.qPos, snap.hybrid.qVel, snap.contactImpulseFoley);
    setLiveTelemetry((prev) => ({
      ...prev,
      time: snap.time,
      analyticalQPos: snap.analytical.qPos[dofIdx] ?? 0,
      hybridQPos: snap.hybrid.qPos[dofIdx] ?? 0,
      analyticalQVel: snap.analytical.qVel[dofIdx] ?? 0,
      hybridQVel: snap.hybrid.qVel[dofIdx] ?? 0,
      residualDelta: snap.hybrid.residualDelta[dofIdx] ?? 0,
      maxResidualDelta: snap.maxResidualDelta,
      contactImpulseFoley: snap.contactImpulseFoley,
      rmsPosDivergence: summary.rmsPosDivergence,
      peakPosDivergence: summary.peakPosDivergence,
      peakResidualDelta: summary.peakResidualDelta,
      ringSampleCount: summary.sampleCount,
      ringWindowSec: summary.windowDurationSec,
    }));
    drawSparkline();
    onToast('FMU state restored via fmi3SetFMUState');
  }, [drawSparkline, onToast]);

  const handleLoadCurrentForgedAsset = useCallback(
    async (download = false) => {
      const loadGen = ++loadGenerationRef.current;
      presetDownloadAbortRef.current?.abort();
      presetDownloadAbortRef.current = null;
      setLoadingPresetFilename(null);
      setIsLoadingFmu(true);
      setLoadError(null);
      try {
        const built = await onBuildCurrentAssetFmu({
          preset: selectedPreset,
          useSyntheticResidual: useSyntheticDemoWeights,
          download,
        });
        if (loadGen !== loadGenerationRef.current || !mountedRef.current || !openRef.current) {
          return;
        }
        await loadFmuArchiveBytes(built.bytes, built.filename, loadGen);
        if (download && loadGen === loadGenerationRef.current && mountedRef.current) {
          onToast(
            `Exported & mounted ${built.filename} in ${built.packagingMs.toFixed(1)} ms`,
          );
        }
      } catch (err) {
        if (loadGen === loadGenerationRef.current && mountedRef.current) {
          const msg = err instanceof Error ? err.message : String(err);
          setLoadError(msg);
          setIsLoadingFmu(false);
          onToast(`FMU build failed: ${msg}`);
        }
      }
    },
    [
      loadFmuArchiveBytes,
      onBuildCurrentAssetFmu,
      onToast,
      selectedPreset,
      useSyntheticDemoWeights,
    ],
  );

  const handleInjectSyntheticResidualDemo = useCallback(async () => {
    if (!unpacked) return;
    const loadGen = ++loadGenerationRef.current;
    let nextRunner: DualTraceRunner | null = null;
    try {
      const synthBytes = createSyntheticFrictionResidualSafetensors(
        unpacked.physicsParams.dof,
        1.15,
        0.55,
      );
      nextRunner = await createDualTraceRunner(
        {
          wasmBytes: unpacked.wasmBytes,
          physicsParamsJson: unpacked.physicsParamsJson,
          physicsParams: unpacked.physicsParams,
          neuralResidualBytes: synthBytes,
          modelIdentifier: unpacked.modelIdentifier,
          instantiationToken: unpacked.modelDescription.instantiationToken,
          startTime: 0,
        },
        alphaRef.current,
      );
      if (loadGen !== loadGenerationRef.current || !mountedRef.current || !openRef.current) {
        disposeDualTraceRunnerSafe(nextRunner);
        nextRunner = null;
        return;
      }
      disposeActiveRunner(false);
      runnerRef.current = nextRunner;
      ensureExciteBuffers(nextRunner.dof);
      nextRunner = null;
      setInjectedDemoResidual(true);
      setAlpha(1.0);
      alphaRef.current = 1.0;
      runnerRef.current.setAlpha(1.0);
      setIsRunning(true);
      setAutoExcite(true);
      onToast('Injected synthetic friction residual weights (α=1.0 vs α=0.0 live)');
    } catch (err) {
      if (nextRunner) {
        disposeDualTraceRunnerSafe(nextRunner);
      }
      if (loadGen === loadGenerationRef.current && mountedRef.current) {
        onToast(err instanceof Error ? err.message : 'Failed to inject synthetic residual');
      }
    }
  }, [disposeActiveRunner, onToast, unpacked]);

  const handleRunVerifyRoundtrip = useCallback(async () => {
    setIsRunningSelfTest(true);
    try {
      const report = await verifyFmuRoundtrip();
      setRoundtripReport(report);
      onToast(
        report.passed
          ? `verifyFmuRoundtrip() PASS · ${report.packagingMs.toFixed(1)}ms · ${report.stepsExecuted} steps · Δq=${report.positionDivergence.toFixed(5)}`
          : `verifyFmuRoundtrip() FAIL (${report.errors.length} error(s))`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setRoundtripReport({
        passed: false,
        fmiVersion: '3.0',
        modelIdentifier: 'verify_error',
        packagingMs: 0,
        entryPaths: [],
        stepsExecuted: 0,
        simulatedSeconds: 0,
        analyticalFinalQPos: 0,
        hybridFinalQPos: 0,
        analyticalFinalQVel: 0,
        hybridFinalQVel: 0,
        maxResidualDelta: 0,
        positionDivergence: 0,
        stateReplayExactMatch: false,
        errors: [msg],
      });
    } finally {
      setIsRunningSelfTest(false);
    }
  }, [onToast]);

  const handleFileInput = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      const buf = await file.arrayBuffer();
      await loadFmuArchiveBytes(new Uint8Array(buf), file.name);
    },
    [loadFmuArchiveBytes],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragHover(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        void handleFileInput(file);
      }
    },
    [handleFileInput],
  );

  const inputPins = useMemo(() => {
    if (!unpacked) return [];
    return unpacked.modelDescription.variables.filter(
      (v) => v.causality === 'input' && v.valueReference !== FMU_VR.NEURAL_RESIDUAL_ALPHA,
    );
  }, [unpacked]);

  const parameterPins = useMemo(() => {
    if (!unpacked) return [];
    return unpacked.modelDescription.variables.filter(
      (v) => v.causality === 'parameter' && v.variability === 'tunable',
    );
  }, [unpacked]);

  const dofDescriptors = useMemo(
    () => (unpacked ? deriveFmuArchiveDofDescriptors(unpacked) : []),
    [unpacked],
  );

  const clampedSelectedDof =
    dofDescriptors.length > 0 ? Math.min(selectedDof, dofDescriptors.length - 1) : 0;
  const activeDofDescriptor: FmuDofDescriptor | null =
    dofDescriptors[clampedSelectedDof] ?? dofDescriptors[0] ?? null;
  activeDofDescriptorRef.current = activeDofDescriptor;

  const visibleInputPins = useMemo(() => {
    if (!unpacked || unpacked.physicsParams.dof <= 1 || showAllDofs) return inputPins;
    return inputPins.filter((v) => (v.dofIndex ?? 0) === clampedSelectedDof);
  }, [clampedSelectedDof, inputPins, showAllDofs, unpacked]);

  const visibleParameterPins = useMemo(() => {
    if (!unpacked || unpacked.physicsParams.dof <= 1 || showAllDofs) return parameterPins;
    return parameterPins.filter((v) => (v.dofIndex ?? 0) === clampedSelectedDof);
  }, [clampedSelectedDof, parameterPins, showAllDofs, unpacked]);

  const sliderBoundsByVr = useMemo(() => {
    const map = new Map<number, { min: number; max: number; step: number }>();
    if (!unpacked) return map;
    for (const v of unpacked.modelDescription.variables) {
      map.set(v.valueReference, computeSliderBounds(v));
    }
    return map;
  }, [unpacked]);

  const handleRefreshPresets = useCallback(() => {
    void fetchTrainedPresets();
  }, [fetchTrainedPresets]);

  const handleTriggerLoadPreset = useCallback(
    (preset: TrainedFmuPresetMeta) => {
      void handleLoadTrainedPreset(preset);
    },
    [handleLoadTrainedPreset],
  );

  const handleToggleAutoExcite = useCallback(() => {
    setAutoExcite((v) => !v);
  }, []);

  const handleSelectDof = useCallback((idx: number) => {
    setShowAllDofs(false);
    setSelectedDof(idx);
    selectedDofRef.current = idx;
    const ring = traceRingRef.current;
    ring.clear();
    const runner = runnerRef.current;
    if (runner) {
      const snap = runner.readSnapshotsInPlace();
      const safeIdx = Math.min(idx, runner.dof - 1);
      ring.push(
        snap.time,
        snap.analytical.qPos[safeIdx] ?? 0,
        snap.hybrid.qPos[safeIdx] ?? 0,
        snap.analytical.qVel[safeIdx] ?? 0,
        snap.hybrid.qVel[safeIdx] ?? 0,
        snap.hybrid.residualDelta[safeIdx] ?? 0,
        snap.contactImpulseFoley,
      );
      const summary = ring.computeSummaryInto(ringSummaryScratchRef.current);
      setLiveTelemetry((prev) => ({
        ...prev,
        time: snap.time,
        analyticalQPos: snap.analytical.qPos[safeIdx] ?? 0,
        hybridQPos: snap.hybrid.qPos[safeIdx] ?? 0,
        analyticalQVel: snap.analytical.qVel[safeIdx] ?? 0,
        hybridQVel: snap.hybrid.qVel[safeIdx] ?? 0,
        residualDelta: snap.hybrid.residualDelta[safeIdx] ?? 0,
        maxResidualDelta: snap.maxResidualDelta,
        contactImpulseFoley: snap.contactImpulseFoley,
        rmsPosDivergence: summary.rmsPosDivergence,
        peakPosDivergence: summary.peakPosDivergence,
        peakResidualDelta: summary.peakResidualDelta,
        ringSampleCount: summary.sampleCount,
        ringWindowSec: summary.windowDurationSec,
      }));
    }
  }, []);

  const handleToggleShowAllDofs = useCallback(() => {
    setShowAllDofs((v) => !v);
  }, []);

  const handleExportTelemetry = useCallback(
    (format: 'json' | 'csv') => {
      if (!unpacked || !activeDofDescriptor) {
        onToast('Mount an .FMU archive first to export Co-Sim telemetry');
        return;
      }
      const ring = traceRingRef.current;
      if (ring.length === 0) {
        onToast('Telemetry ring buffer is empty — step or run Co-Sim first');
        return;
      }
      const exportOpts = {
        modelIdentifier: unpacked.modelIdentifier,
        modelName: unpacked.modelDescription.modelName || unpacked.modelIdentifier,
        fmiVersion: fmiRuntimeVersion,
        modelVersion: unpacked.modelDescription.version || '1.0.0',
        totalDof: unpacked.physicsParams.dof,
        activeDofIndex: activeDofDescriptor.dofIndex,
        dofDescriptor: activeDofDescriptor,
        alpha: alphaRef.current,
        measuredHz: liveTelemetry.measuredHz,
      };
      const baseSlug = `${unpacked.modelIdentifier}_dof${activeDofDescriptor.dofIndex}_telemetry`;
      if (format === 'json') {
        const jsonText = formatFmuTraceRingJson(ring, exportOpts);
        triggerClientTextDownload(jsonText, `${baseSlug}.json`, 'application/json;charset=utf-8');
      } else {
        const csvText = formatFmuTraceRingCsv(ring, exportOpts);
        triggerClientTextDownload(csvText, `${baseSlug}.csv`, 'text/csv;charset=utf-8');
      }
      const summary = ring.computeSummaryInto(ringSummaryScratchRef.current);
      onToast(
        `Exported ${ring.length} samples (${activeDofDescriptor.shortLabelWithUnit}) · RMS Δq=${summary.rmsPosDivergence.toFixed(4)} ${activeDofDescriptor.posUnit} (.${format.toUpperCase()})`,
      );
    },
    [
      activeDofDescriptor,
      fmiRuntimeVersion,
      liveTelemetry.measuredHz,
      onToast,
      unpacked,
    ],
  );

  const hasTrainedResidual = useMemo(
    () => injectedDemoResidual || (unpacked ? hasNonZeroResidualWeights(unpacked) : false),
    [injectedDemoResidual, unpacked],
  );

  if (!open) return null;

  const divergenceAbs = Math.abs(liveTelemetry.hybridQPos - liveTelemetry.analyticalQPos);
  const foleyPct = Math.min(100, Math.round(Math.min(1, liveTelemetry.contactImpulseFoley / 4.0) * 100));

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="Drop .FMU / Gemmai ∞ Neural Co-Sim Inspector"
      data-testid="fmu-cosim-inspector-drawer"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragHover(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragHover(false);
      }}
      onDrop={handleDrop}
      style={{ backgroundColor: '#0b0d19' }}
      className={`fixed top-[58px] right-3 bottom-[54px] z-40 w-[min(468px,calc(100vw-24px))] flex flex-col rounded-xl border shadow-[0_18px_60px_rgba(0,0,0,0.78),0_0_24px_rgba(0,149,255,0.16)] overflow-hidden transition-colors ${
        isDragHover ? 'border-[#0095ff]' : 'border-[#d4af37]/65'
      }`}
    >
      {/* Top 24k Gold Kintsugi Header Seam */}
      <div className="h-[2px] w-full shrink-0" style={KINTSUGI_DIVIDER_STYLE} />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#0b0d19]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#10162b] border border-[#d4af37]/65 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(0,149,255,0.22)]">
            <Cpu className="w-4 h-4 text-[#0095ff]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[13px] font-bold tracking-tight text-[#f7f2df] truncate flex items-center gap-1.5">
              <span>Gemmai ∞ NeuralFMU Co-Sim</span>
              <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-[#0e1930] border border-[#0095ff]/55 text-[#5cc2ff]">
                FMI {fmiRuntimeVersion}
              </span>
            </h2>
            <p className="text-[10.5px] text-[#8d9cb8] truncate">
              Meraki Genesis Forge ∞ · FMI-LS-WASM · 144 Hz Lockstep
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute Co-Sim foley feedback' : 'Mute Co-Sim foley feedback'}
            title={muted ? 'Unmute tactile contact foley' : 'Mute tactile contact foley'}
            className="p-1.5 rounded-md bg-[#111528] border border-[#242c47] text-[#9eb0cc] hover:text-white hover:border-[#0095ff] transition-colors cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5 text-[#f46b6b]" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#0095ff]" />
            )}
          </button>
          <button
            type="button"
            data-testid="close-fmu-inspector-button"
            onClick={onClose}
            aria-label="Close FMU Co-Sim Inspector and restore forged asset"
            className="p-1.5 rounded-md bg-[#111528] border border-[#242c47] text-[#9eb0cc] hover:text-white hover:border-[#d4af37] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 24k Gold Kintsugi Seam Divider */}
      <div className="h-[1px] w-full shrink-0" style={KINTSUGI_DIVIDER_STYLE} />

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto forge-scroll p-3.5 space-y-3.5">
        {/* Gemmai ∞ Trained Hardware .FMU Presets Quick-Load Bar (Obsidian · 24k Gold · Electric Cyan) */}
        <FmuTrainedPresetsSection
          trainedPresets={trainedPresets}
          isFetchingPresets={isFetchingPresets}
          presetsChecked={presetsChecked}
          hasUnpacked={Boolean(unpacked)}
          loadedFilename={loadedFilename}
          isLoadingFmu={isLoadingFmu}
          loadingPresetFilename={loadingPresetFilename}
          onRefresh={handleRefreshPresets}
          onLoadPreset={handleTriggerLoadPreset}
        />

        {/* Drop .FMU Zone + 1-Click Forge & Verify Controls */}
        <div
          data-testid="fmu-dropzone"
          className={`rounded-lg border border-dashed p-3 transition-colors ${
            isDragHover
              ? 'bg-[#0e1b35] border-[#0095ff]'
              : 'bg-[#0e1223] border-[#d4af37]/45 hover:border-[#0095ff]/75'
          }`}
        >
          <input
            ref={fileInputRef}
            data-testid="fmu-file-input"
            type="file"
            accept=".fmu,.zip,application/octet-stream"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleFileInput(f);
            }}
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileArchive className="w-4 h-4 text-[#d4af37] shrink-0" />
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-[#f3ead0] truncate">
                  {loadedFilename || 'Drop any .FMU archive here'}
                </div>
                <div className="text-[10px] text-[#8394b5] truncate">
                  Unpacks in memory · mounts <code className="font-mono-tabular text-[#5cc2ff]">resources/*.glb</code> + WASM
                </div>
              </div>
            </div>
            <button
              type="button"
              data-testid="fmu-browse-file-button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#111936] border border-[#0095ff]/60 text-[#72c8ff] hover:bg-[#16234d] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Pick .FMU</span>
            </button>
          </div>

          {/* Preset Selector for Forging Current Meraki Asset */}
          <div className="mt-2.5 pt-2.5 border-t border-[#d4af37]/20 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="fmu-physics-preset" className="text-[10.5px] font-medium text-[#b5c2db] whitespace-nowrap">
                Gemmai Physics Profile:
              </label>
              <select
                id="fmu-physics-preset"
                data-testid="fmu-physics-preset-select"
                value={selectedPreset}
                onChange={(e) => setSelectedPreset(e.target.value as FmuPhysicsPresetId)}
                className="flex-1 bg-[#070912] border border-[#2a3554] focus:border-[#0095ff] rounded px-2 py-1 text-[11px] text-[#e8eef8] outline-none cursor-pointer"
              >
                {FMU_PHYSICS_PRESETS.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#0b0d19] text-[#f2f5fb]">
                    {p.label} ({p.dof}-DOF)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="fmu-load-current-asset-btn"
                disabled={isLoadingFmu}
                onClick={() => void handleLoadCurrentForgedAsset(false)}
                className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#0095ff] text-[#0b0d19] hover:bg-[#33abff] disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isLoadingFmu ? 'Packaging…' : 'Load Current Forged Asset as .FMU'}</span>
              </button>

              <button
                type="button"
                data-testid="fmu-drawer-export-btn"
                disabled={isLoadingFmu}
                onClick={() => void handleLoadCurrentForgedAsset(true)}
                title={`Package & download ${recipe.name} as .FMU`}
                className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#12162b] border border-[#d4af37]/75 text-[#f5e6b3] hover:border-[#0095ff] hover:text-white disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Export .FMU</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="flex items-center gap-1.5 text-[10.5px] text-[#9eb0cc] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useSyntheticDemoWeights}
                  onChange={(e) => setUseSyntheticDemoWeights(e.target.checked)}
                  className="accent-[#0095ff]"
                />
                <span>Seed synthetic friction weights (demo α divergence)</span>
              </label>

              <button
                type="button"
                data-testid="fmu-verify-roundtrip-btn"
                disabled={isRunningSelfTest}
                onClick={() => void handleRunVerifyRoundtrip()}
                className="flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold rounded bg-[#11172d] border border-[#d4af37]/50 text-[#f2df9e] hover:border-[#0095ff] hover:text-white disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FlaskConical className="w-3 h-3 text-[#d4af37]" />
                <span>{isRunningSelfTest ? 'Running…' : 'Run verifyFmuRoundtrip()'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {loadError && (
          <div
            role="alert"
            data-testid="fmu-load-error"
            className="flex items-start gap-2 rounded-lg bg-[#231018] border border-[#f46b6b]/55 px-3 py-2 text-[11px] text-[#ffb8be]"
          >
            <AlertTriangle className="w-4 h-4 text-[#f46b6b] shrink-0 mt-0.5" />
            <div className="min-w-0 break-words">{loadError}</div>
          </div>
        )}

        {/* verifyFmuRoundtrip() Self-Test Report Card */}
        {roundtripReport && (
          <div
            data-testid="fmu-roundtrip-report"
            className={`rounded-lg border p-2.5 text-[11px] ${
              roundtripReport.passed
                ? 'bg-[#091826] border-[#0095ff]/60'
                : 'bg-[#221118] border-[#f46b6b]/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#d4af37]/25">
              <span className="font-semibold flex items-center gap-1.5 text-[#f4ebd0]">
                {roundtripReport.passed ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#3dd68c]" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-[#f46b6b]" />
                )}
                <span>verifyFmuRoundtrip(): {roundtripReport.passed ? 'PASS' : 'FAIL'}</span>
              </span>
              <span className="font-mono-tabular text-[10px] text-[#5cc2ff]">
                {roundtripReport.packagingMs.toFixed(2)} ms · {roundtripReport.stepsExecuted} steps
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono-tabular text-[10.5px] text-[#b8c7e0]">
              <span>FMI: {roundtripReport.fmiVersion}</span>
              <span>Replay: {roundtripReport.stateReplayExactMatch ? 'EXACT' : 'DIFF'}</span>
              <span>Δq(α=1 vs 0): {roundtripReport.positionDivergence.toFixed(5)}</span>
              <span>Max |f_NN|: {roundtripReport.maxResidualDelta.toFixed(4)}</span>
            </div>
            {roundtripReport.errors.length > 0 && (
              <ul className="mt-1.5 space-y-0.5 text-[10px] text-[#fda4af] list-disc pl-4">
                {roundtripReport.errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Active Unpacked FMU Validation Badges + Controls */}
        {unpacked && (
          <>
            {/* FMI 3.0 + FMI-LS-WASM Validation Card */}
            <div
              data-testid="fmu-validation-badges"
              className="rounded-lg bg-[#0e1224] border border-[#d4af37]/40 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#f3e5b8] uppercase tracking-wider">
                  FMI 3.0 Archive Validation
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono-tabular text-[10px] font-semibold border ${
                    unpacked.valid
                      ? 'bg-[#092120] border-[#3dd68c]/55 text-[#3dd68c]'
                      : 'bg-[#261217] border-[#f46b6b]/55 text-[#f46b6b]'
                  }`}
                >
                  {unpacked.valid ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" />
                  )}
                  <span>{unpacked.valid ? 'SPEC VALID' : `${unpacked.validationErrors.length} ISSUE(S)`}</span>
                </span>
              </div>

              {/* Metadata Pills */}
              <div className="flex flex-wrap gap-1.5 font-mono-tabular text-[10px]">
                <span className="px-2 py-0.5 rounded bg-[#091529] border border-[#0095ff]/55 text-[#72c8ff]">
                  fmiVersion {unpacked.modelDescription.fmiVersion}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#181523] border border-[#d4af37]/60 text-[#f3df98]">
                  v{unpacked.modelDescription.version}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#091529] border border-[#0095ff]/45 text-[#9fd8ff]">
                  {unpacked.manifest.fmiLsName} {unpacked.manifest.fmiLsVersion}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#10162c] border border-[#2a385c] text-[#cfd8ea]">
                  {unpacked.physicsParams.dof}-DOF · {unpacked.physicsParams.integrator.toUpperCase()}
                </span>
                {mountStats && (
                  <span className="px-2 py-0.5 rounded bg-[#10162c] border border-[#2a385c] text-[#8be3c1]">
                    GLB {mountStats.meshCount}m · {mountStats.jointCount}j
                  </span>
                )}
              </div>

              <div className="space-y-1 text-[10.5px] font-mono-tabular text-[#8fa1c2] pt-1 border-t border-[#d4af37]/20">
                <div className="truncate" title={unpacked.modelDescription.generationTool}>
                  <span className="text-[#d4af37]">Tool:</span>{' '}
                  <span className="text-[#dce5f5]">{unpacked.modelDescription.generationTool}</span>
                </div>
                <div className="truncate" title={unpacked.modelDescription.instantiationToken}>
                  <span className="text-[#d4af37]">Token:</span>{' '}
                  <span className="text-[#a8c4e8]">{unpacked.modelDescription.instantiationToken}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="text-[#d4af37]">Weights:</span>{' '}
                    <span className={hasTrainedResidual ? 'text-[#5cc2ff] font-semibold' : 'text-[#9aa8c4]'}>
                      {hasTrainedResidual ? 'Trained Neural Residual' : 'Zero-Init (Analytical Parity)'}
                    </span>
                  </span>
                  {unpacked.neuralResidual.metadata.spectral_bound && (
                    <span className="text-[10px] text-[#d4af37] shrink-0">
                      L≤{Number(unpacked.neuralResidual.metadata.spectral_bound).toFixed(2)}
                    </span>
                  )}
                </div>
              </div>

              {!hasTrainedResidual && !isPlaceholderKernel && (
                <button
                  type="button"
                  data-testid="fmu-inject-demo-weights-btn"
                  onClick={() => void handleInjectSyntheticResidualDemo()}
                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[10.5px] font-semibold rounded-md bg-[#111932] border border-[#0095ff]/50 text-[#72c8ff] hover:bg-[#162244] hover:text-white transition-colors cursor-pointer"
                >
                  <Zap className="w-3 h-3 text-[#d4af37]" />
                  <span>Inject Synthetic Friction Weights (Preview α=0 vs α=1 Divergence)</span>
                </button>
              )}

              {unpacked.validationErrors.length > 0 && (
                <ul className="space-y-0.5 text-[10px] text-[#fca5a5] list-disc pl-4 pt-1 border-t border-[#522426]">
                  {unpacked.validationErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* 24k Gold Kintsugi Seam */}
            <div className="h-[1px] w-full" style={KINTSUGI_DIVIDER_STYLE} />

            {/* Inline Quick Preset Hot-Swap Strip (1-Click switching across all 4 trained Gemmai ∞ .FMU archives without unloading) */}
            <FmuQuickPresetSwitcherStrip
              trainedPresets={trainedPresets}
              loadedFilename={loadedFilename}
              isLoadingFmu={isLoadingFmu}
              loadingPresetFilename={loadingPresetFilename}
              onLoadPreset={handleTriggerLoadPreset}
            />

            {/* HERO: Neural Residual Blend (alpha: 0.0 -> 1.0) + Live Dual-Trace Sparkline */}
            <div
              data-testid="fmu-neural-blend-card"
              className="rounded-lg bg-[#0e1326] border border-[#0095ff]/55 p-3 space-y-2.5 shadow-[inset_0_0_24px_rgba(0,149,255,0.08)]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Waves className="w-4 h-4 text-[#0095ff]" />
                  <span className="text-xs font-bold text-[#f7f2df]">
                    Neural Residual Blend (α)
                  </span>
                </div>
                <span
                  data-testid="fmu-alpha-value"
                  className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-[#070912] border border-[#0095ff]/60 text-[#5cc2ff]"
                >
                  α = {alpha.toFixed(2)}
                </span>
              </div>

              {/* Active Physical Coordinate & Unit Selector (`rad` vs `m`) */}
              {activeDofDescriptor && (
                <div
                  data-testid="fmu-active-dof-bar"
                  className="flex items-center justify-between gap-2 rounded-md bg-[#080c18] border border-[#d4af37]/35 px-2.5 py-1.5"
                >
                  {dofDescriptors.length > 1 ? (
                    <select
                      aria-label="Select physical DOF coordinate for live Dual-Trace telemetry"
                      data-testid="fmu-active-dof-select"
                      value={clampedSelectedDof}
                      onChange={(e) => handleSelectDof(Number(e.target.value))}
                      className="flex-1 min-w-0 bg-transparent text-[11px] font-mono-tabular font-semibold text-[#f7f2df] outline-none cursor-pointer truncate"
                    >
                      {dofDescriptors.map((desc) => (
                        <option
                          key={desc.dofIndex}
                          value={desc.dofIndex}
                          className="bg-[#0b0d19] text-[#f7f2df]"
                        >
                          J{desc.dofIndex} · {desc.labelWithUnit}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      data-testid="fmu-active-dof-badge"
                      className="text-[11px] font-mono-tabular font-semibold text-[#f7f2df] truncate"
                    >
                      {activeDofDescriptor.labelWithUnit}
                    </span>
                  )}
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono-tabular text-[9.5px] font-bold shrink-0 border ${
                      activeDofDescriptor.isLinear
                        ? 'bg-[#221b0e] border-[#d4af37]/70 text-[#f3df98]'
                        : 'bg-[#09182f] border-[#0095ff]/60 text-[#72c8ff]'
                    }`}
                  >
                    {activeDofDescriptor.posUnit} · {activeDofDescriptor.velUnit}
                  </span>
                </div>
              )}

              {/* Alpha Slider + Instant 0.0 / 0.5 / 1.0 Pills */}
              <div className="space-y-1.5">
                <input
                  type="range"
                  aria-label="Neural Residual Blend alpha"
                  data-testid="fmu-alpha-slider"
                  min={0}
                  max={1}
                  step={0.01}
                  value={alpha}
                  onChange={(e) => handleAlphaChange(parseFloat(e.target.value))}
                  className="w-full h-1.5 rounded-lg appearance-none bg-[#17213d] accent-[#0095ff] cursor-pointer"
                />
                <div className="flex items-center justify-between gap-1.5">
                  {(
                    [
                      { val: 0.0, label: '0.0 · Pure ODE', testId: 'fmu-alpha-pill-0' },
                      { val: 0.5, label: '0.5 · Blend', testId: 'fmu-alpha-pill-05' },
                      { val: 1.0, label: '1.0 · Full Neural', testId: 'fmu-alpha-pill-1' },
                    ] as const
                  ).map((pill) => {
                    const active = Math.abs(alpha - pill.val) < 0.015;
                    return (
                      <button
                        key={pill.val}
                        type="button"
                        data-testid={pill.testId}
                        aria-pressed={active}
                        onClick={() => handleAlphaChange(pill.val)}
                        className={`flex-1 py-1 px-1.5 text-[10.5px] font-mono-tabular font-semibold rounded border transition-colors cursor-pointer ${
                          active
                            ? pill.val === 0
                              ? 'bg-[#d4af37] text-[#0b0d19] border-[#d4af37]'
                              : 'bg-[#0095ff] text-[#0b0d19] border-[#0095ff]'
                            : 'bg-[#070912] text-[#a9b9d6] border-[#263252] hover:border-[#0095ff] hover:text-white'
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sparkline Channel & DOF Selector + Transport Bar */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                <div className="flex items-center gap-1" role="group" aria-label="Sparkline Channel">
                  {(
                    [
                      {
                        id: 'q_pos',
                        label: `q_pos (${activeDofDescriptor?.posUnit ?? 'rad'})`,
                      },
                      {
                        id: 'q_vel',
                        label: `q_vel (${activeDofDescriptor?.velUnit ?? 'rad/s'})`,
                      },
                      {
                        id: 'residual_delta',
                        label: `|α·f_NN| (${activeDofDescriptor?.accUnit ?? 'rad/s²'})`,
                      },
                    ] as const
                  ).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      data-testid={`fmu-trace-channel-${ch.id}`}
                      onClick={() => setTraceChannel(ch.id)}
                      className={`px-2 py-0.5 text-[10px] font-mono-tabular font-semibold rounded border transition-colors cursor-pointer ${
                        traceChannel === ch.id
                          ? 'bg-[#0e2444] text-[#5cc2ff] border-[#0095ff]'
                          : 'bg-[#070912] text-[#8b9bb8] border-[#222c47] hover:text-white'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="fmu-toggle-play-btn"
                    onClick={() => setIsRunning((v) => !v)}
                    title={isRunning ? 'Pause 144 Hz Co-Sim' : 'Resume 144 Hz Co-Sim'}
                    className={`flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded border cursor-pointer ${
                      isRunning
                        ? 'bg-[#0e2640] border-[#0095ff] text-[#66c2ff]'
                        : 'bg-[#1a1829] border-[#d4af37] text-[#f3df98]'
                    }`}
                  >
                    {isRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{isRunning ? `${liveTelemetry.measuredHz} Hz` : 'Paused'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSingleStep}
                    title="Step single fmi3DoStep (6.94 ms)"
                    className="p-1 rounded bg-[#070912] border border-[#25314f] text-[#9eb0cc] hover:text-white hover:border-[#0095ff] cursor-pointer"
                  >
                    <StepForward className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    data-testid="fmu-reset-state-btn"
                    onClick={handleResetSimulation}
                    title="Reset FMU state (fmi3SetFMUState)"
                    className="p-1 rounded bg-[#070912] border border-[#25314f] text-[#9eb0cc] hover:text-white hover:border-[#d4af37] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Dual-Trace Sparkline Canvas */}
              <div className="rounded-md overflow-hidden border border-[#d4af37]/40 bg-[#070912]">
                <canvas
                  ref={sparklineCanvasRef}
                  data-testid="fmu-dual-trace-canvas"
                  className="w-full h-[138px] block"
                />
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#0a0d1b] border-t border-[#d4af37]/25 text-[10px] font-mono-tabular">
                  <span className="flex items-center gap-1.5 text-[#d4af37]">
                    <span className="inline-block w-3.5 border-t-2 border-dashed border-[#d4af37]" />
                    <span>
                      {traceChannel === 'q_vel'
                        ? `Analytical α=0.0 (${liveTelemetry.analyticalQVel.toFixed(3)} ${activeDofDescriptor?.velUnit ?? 'rad/s'})`
                        : traceChannel === 'residual_delta'
                          ? `Analytical α=0.0 (0.000 ${activeDofDescriptor?.accUnit ?? 'rad/s²'})`
                          : `Analytical α=0.0 (${liveTelemetry.analyticalQPos.toFixed(3)} ${activeDofDescriptor?.posUnit ?? 'rad'})`}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[#5cc2ff]">
                    <span className="inline-block w-3.5 h-[2px] bg-[#0095ff] shadow-[0_0_6px_#0095ff]" />
                    <span>
                      {traceChannel === 'q_vel'
                        ? `Hybrid α=${alpha.toFixed(2)} (${liveTelemetry.hybridQVel.toFixed(3)} ${activeDofDescriptor?.velUnit ?? 'rad/s'})`
                        : traceChannel === 'residual_delta'
                          ? `|α·f_NN| (${liveTelemetry.residualDelta.toFixed(4)} ${activeDofDescriptor?.accUnit ?? 'rad/s²'})`
                          : `Hybrid α=${alpha.toFixed(2)} (${liveTelemetry.hybridQPos.toFixed(3)} ${activeDofDescriptor?.posUnit ?? 'rad'})`}
                    </span>
                  </span>
                </div>
              </div>

              {/* Instantaneous Telemetry KPI Strip */}
              <div className="grid grid-cols-3 gap-1.5 font-mono-tabular text-[10px]">
                <div className="rounded bg-[#070912] border border-[#1e2945] px-2 py-1.5">
                  <div className="text-[#8193b5]">
                    |Δq| ({activeDofDescriptor?.posUnit ?? 'rad'})
                  </div>
                  <div className="text-[#5cc2ff] font-bold text-[11px]">
                    {divergenceAbs.toFixed(4)}
                  </div>
                </div>
                <div className="rounded bg-[#070912] border border-[#1e2945] px-2 py-1.5">
                  <div className="text-[#8193b5]">
                    |α·f_NN| ({activeDofDescriptor?.accUnit ?? 'rad/s²'})
                  </div>
                  <div className="text-[#f3df98] font-bold text-[11px]">
                    {liveTelemetry.residualDelta.toFixed(4)}
                  </div>
                </div>
                <div className="rounded bg-[#070912] border border-[#1e2945] px-2 py-1.5">
                  <div className="text-[#8193b5]">
                    q_vel ({activeDofDescriptor?.velUnit ?? 'rad/s'})
                  </div>
                  <div className="text-[#e6edf8] font-bold text-[11px]">
                    {liveTelemetry.hybridQVel.toFixed(3)}
                  </div>
                </div>
              </div>

              {/* Zero-GC Ring-Buffer Window RMS / Peak Summary + 1-Click Export Telemetry (.JSON / .CSV) */}
              <div
                data-testid="fmu-ring-summary-strip"
                className="rounded-md bg-[#080c18] border border-[#d4af37]/35 px-2.5 py-2 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[10px]">
                  <span className="text-[#8fa4c9]">
                    Window ({liveTelemetry.ringSampleCount}/{TRACE_BUFFER_CAPACITY} ·{' '}
                    {liveTelemetry.ringWindowSec.toFixed(2)}s)
                  </span>
                  <div className="flex items-center gap-2">
                    <span data-testid="fmu-rms-divergence-value" className="text-[#72c8ff]">
                      RMS Δq{' '}
                      <strong className="text-[#f7f2df]">
                        {liveTelemetry.rmsPosDivergence.toFixed(4)}{' '}
                        {activeDofDescriptor?.posUnit ?? 'rad'}
                      </strong>
                    </span>
                    <span data-testid="fmu-peak-residual-value" className="text-[#f3df98]">
                      Peak |α·f_NN|{' '}
                      <strong className="text-[#f7f2df]">
                        {liveTelemetry.peakResidualDelta.toFixed(3)}{' '}
                        {activeDofDescriptor?.accUnit ?? 'rad/s²'}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="fmu-export-telemetry-json-btn"
                    onClick={() => handleExportTelemetry('json')}
                    title="Export live zero-GC ring buffer as structured Sim-to-Real .JSON telemetry"
                    className="flex-1 flex items-center justify-center gap-1 px-2 py-1 text-[10.5px] font-semibold rounded bg-[#0c1e38] border border-[#0095ff]/60 text-[#72c8ff] hover:bg-[#112a4e] hover:text-white transition-colors cursor-pointer"
                  >
                    <Download className="w-3 h-3 text-[#0095ff]" />
                    <span>Export Telemetry (.JSON)</span>
                  </button>
                  <button
                    type="button"
                    data-testid="fmu-export-telemetry-csv-btn"
                    onClick={() => handleExportTelemetry('csv')}
                    title="Export live zero-GC ring buffer as RFC 4180 .CSV telemetry for gemmai_neural_fmu_trainer.py"
                    className="flex-1 flex items-center justify-center gap-1 px-2 py-1 text-[10.5px] font-semibold rounded bg-[#151320] border border-[#d4af37]/60 text-[#f3df98] hover:border-[#0095ff] hover:text-white transition-colors cursor-pointer"
                  >
                    <Download className="w-3 h-3 text-[#d4af37]" />
                    <span>Export Telemetry (.CSV)</span>
                  </button>
                </div>
              </div>

              {/* Contact Impulse Foley Meter */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                  <span className="text-[#b6c3db] flex items-center gap-1">
                    <Activity className="w-3 h-3 text-[#d4af37]" />
                    <span>contact_impulse_foley (VR 1)</span>
                  </span>
                  <span className={foleyPct > 5 ? 'text-[#d4af37] font-bold' : 'text-[#7c8eae]'}>
                    {liveTelemetry.contactImpulseFoley.toFixed(3)} N·s
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#070912] border border-[#243050] overflow-hidden">
                  <div
                    data-testid="fmu-foley-impulse-bar"
                    className="h-full transition-all duration-75"
                    style={{
                      width: `${foleyPct}%`,
                      background: 'linear-gradient(90deg, #0095ff 0%, #d4af37 100%)',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* 24k Gold Kintsugi Seam */}
            <div className="h-[1px] w-full" style={KINTSUGI_DIVIDER_STYLE} />

            {/* Live FMI 3.0 Input & Tunable Parameter Sliders (Memoized against 30 Hz HUD telemetry) */}
            <FmuPinSlidersSection
              dof={unpacked.physicsParams.dof}
              dofDescriptors={dofDescriptors}
              pinTab={pinTab}
              autoExcite={autoExcite}
              selectedDof={clampedSelectedDof}
              showAllDofs={showAllDofs}
              inputPins={inputPins}
              parameterPins={parameterPins}
              visibleInputPins={visibleInputPins}
              visibleParameterPins={visibleParameterPins}
              sliderBoundsByVr={sliderBoundsByVr}
              pinValues={pinValues}
              onChangePinTab={setPinTab}
              onToggleAutoExcite={handleToggleAutoExcite}
              onSelectDof={handleSelectDof}
              onToggleShowAllDofs={handleToggleShowAllDofs}
              onPinSliderChange={handlePinSliderChange}
            />
          </>
        )}
      </div>

      {/* Footer 24k Gold Kintsugi Seam & Unload Action */}
      <div className="h-[1px] w-full shrink-0" style={KINTSUGI_DIVIDER_STYLE} />
      <div className="flex items-center justify-between gap-2 px-4 py-2 bg-[#080a14] text-[10.5px] text-[#8394b5]">
        <span className="truncate font-mono-tabular">
          {unpacked
            ? `${unpacked.modelIdentifier}.fmu · ${unpacked.entryPaths.length} entries`
            : 'Gemmai ∞ Browser Co-Sim Ready'}
        </span>
        {unpacked && (
          <button
            type="button"
            data-testid="fmu-unload-restore-btn"
            onClick={() => {
              disposeActiveRunner(true);
              setUnpacked(null);
              setMountStats(null);
              setLoadedFilename('');
              setLoadingPresetFilename(null);
              setIsLoadingFmu(false);
              onUnloadExternalGlb();
              onToast('Unloaded .FMU and restored forged Meraki asset');
            }}
            className="px-2 py-0.5 text-[10.5px] font-semibold rounded bg-[#14192f] border border-[#d4af37]/50 text-[#f3df98] hover:border-[#0095ff] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            Unload &amp; Restore Asset
          </button>
        )}
      </div>
    </aside>
  );
}
