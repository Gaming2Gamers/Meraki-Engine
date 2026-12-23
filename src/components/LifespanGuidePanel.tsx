import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Clock,
  Copy,
  Crosshair,
  Droplets,
  FileCheck2,
  Flame,
  Leaf,
  Lightbulb,
  Link2,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import {
  AttachedAssemblyChild,
  CompatibleMateCandidate,
  computeSimVisualEffects,
  SimVisualEffectsState,
} from '../config/assemblyEngine';
import {
  ObjectRelationKind,
  ObjectRelationshipLink,
} from '../config/objectRelationships';
import {
  AssetLifespanProfile,
  ConsumableKind,
} from '../config/consumableLifespans';
import {
  applyPlantFeeding,
  applyPlantWatering,
  createInitialLivingPlantState,
  LivingPlantState,
  PlantHorticultureProfile,
  stepLivingPlantDays,
} from '../config/plantGrowSim';
import {
  AssetSimulationProfile,
  formatUsdRange,
  simulateAssetConditions,
  UsageIntensity,
} from '../config/simulationData';
import {
  computeAssetEngineeringTidbits,
  formatKinematicConstraintSummary,
  formatPartSocketSpecSummary,
} from '../config/inspectorTidbits';
import {
  getAssetPatentReference,
  PatentReferenceCategory,
} from '../config/patentReferences';
import {
  getAssetQuickTricks,
  QUICK_TRICK_TAG_META,
} from '../config/quickTricks';
import type {
  PartSocket,
  PartSocketRole,
  ProceduralRecipe,
  SanityGateReport,
  SynthesizedColliderSet,
  VrmAnchor,
} from '../types/recipe';
import type { PizzaProcessOverlaySnapshot } from '../families/types';
import { PizzaMacronutrientChart } from './PizzaMacronutrientChart';

export type InspectorPanelTabId = 'grow' | 'lifespan' | 'tricks' | 'sim_data' | 'patents' | 'sockets' | 'links';

type PanelTabId = InspectorPanelTabId;

const PATENT_CATEGORY_LABELS: Record<PatentReferenceCategory, { text: string; colorClass: string }> = {
  utility_patent: { text: 'Utility Patent', colorClass: 'text-[#38bdf8]' },
  industrial_standard: { text: 'Eng. Standard', colorClass: 'text-[#34d399]' },
  botanical_cultivar: { text: 'Cultivar / Bio', colorClass: 'text-[#a3e635]' },
  museum_holotype: { text: 'Holotype Spec', colorClass: 'text-[#f0c06d]' },
  speculative_concept: { text: 'Concept Spec', colorClass: 'text-[#c4b5fd]' },
};

const PART_ROLE_COLORS: Record<PartSocketRole, string> = {
  plug: 'text-[#fbbf24]',
  receptacle: 'text-[#38bdf8]',
  flange: 'text-[#34d399]',
  hinge: 'text-[#c084fc]',
  pivot: 'text-[#a78bfa]',
};

const RELATION_LABELS: Record<ObjectRelationKind, { text: string; colorClass: string }> = {
  accepts_part: { text: 'Accepts Part', colorClass: 'text-[#34d399]' },
  inserts_into: { text: 'Inserts Into', colorClass: 'text-[#38bdf8]' },
  powers: { text: 'Powers', colorClass: 'text-[#fbbf24]' },
  powered_by: { text: 'Powered By', colorClass: 'text-[#f59e0b]' },
  cooks: { text: 'Cooks', colorClass: 'text-[#fb923c]' },
  cooked_on: { text: 'Cooked On', colorClass: 'text-[#f97316]' },
  pairs_with: { text: 'Pairs With', colorClass: 'text-[#a78bfa]' },
  mounts_to: { text: 'Mounts To', colorClass: 'text-[#60a5fa]' },
  produces: { text: 'Produces', colorClass: 'text-[#84cc16]' },
  companion_of: { text: 'Companion', colorClass: 'text-[#c084fc]' },
};

interface LifespanGuidePanelProps {
  open: boolean;
  assetKey: string;
  assetName: string;
  profile: AssetLifespanProfile;
  simProfile: AssetSimulationProfile;
  categoryHint?: string;
  plantProfile: PlantHorticultureProfile | null;
  relationships?: ObjectRelationshipLink[];
  recipe?: ProceduralRecipe;
  sanityReport?: SanityGateReport | null;
  colliders?: SynthesizedColliderSet | null;
  partSockets?: PartSocket[];
  vrmAnchors?: VrmAnchor[];
  compatibleMates?: CompatibleMateCandidate[];
  attachedChildren?: AttachedAssemblyChild[];
  requestedTab?: { tab: InspectorPanelTabId; seq: number } | null;
  simFxEnabled?: boolean;
  onToggleSimFx?: () => void;
  onSimVisualFxChange?: (fx: SimVisualEffectsState) => void;
  onSnapMate?: (candidate: CompatibleMateCandidate) => void;
  onDetachMate?: (attachmentId: string) => void;
  onClearAttachedMates?: () => void;
  onCopyRobotSpec?: () => void;
  showPartSockets?: boolean;
  showVrmAnchors?: boolean;
  onTogglePartSockets?: () => void;
  onToggleVrmAnchors?: () => void;
  currentGrowthStage?: number;
  hasGrowthStageParam?: boolean;
  shiftRightForLibrary?: boolean;
  pizzaState?: PizzaProcessOverlaySnapshot | null;
  onDispatchInteractive?: (action: string, payload?: string) => void;
  onSyncPlantGrowthStage?: (nextGrowthStage01: number) => void;
  onSelectCustomAsset?: (assetId: string) => void;
  onClose: () => void;
}

const KIND_LABELS: Record<ConsumableKind, { text: string; colorClass: string }> = {
  shelf_life: { text: 'Shelf Life', colorClass: 'text-[#84cc16]' },
  wear_part: { text: 'Wear Part', colorClass: 'text-[#f59e0b]' },
  battery_fluid: { text: 'Battery / Fluid', colorClass: 'text-[#38bdf8]' },
  inspection: { text: 'Inspection', colorClass: 'text-[#c084fc]' },
  care_cycle: { text: 'Care Cycle', colorClass: 'text-[#34d399]' },
};

const CARRY_LABELS: Record<AssetSimulationProfile['structural']['carryClass'], string> = {
  pocket: 'Pocket / EDC',
  one_hand: 'One-Hand Carry',
  two_hand: 'Two-Hand Carry',
  two_person: 'Two-Person Lift',
  rideable_or_wheeled: 'Rideable / Wheeled',
  fixed_or_heavy: 'Fixed / Heavy Rig',
};

const WATER_LABELS: Record<AssetSimulationProfile['thermal']['waterResistance'], string> = {
  waterproof_ip67: 'IP67 Waterproof',
  weather_resistant_ip55: 'IP55 Weatherproof',
  splash_safe: 'Splash Safe',
  indoor_dry: 'Indoor Dry',
  washable_foodsafe: 'Food-Safe / Rinse',
  living_outdoor: 'Outdoor Living',
};

const FLAM_LABELS: Record<AssetSimulationProfile['thermal']['flammability'], string> = {
  non_combustible: 'Non-Combustible',
  slow_burn: 'Slow Burn',
  flammable: 'Combustible / Fuel',
  spoilage_sensitive: 'Perishable / Bio',
};

function formatWatts(w: number): string {
  if (w <= 0) return '0 W';
  if (w >= 1_000_000) return `${(w / 1_000_000).toFixed(2)} MW`;
  if (w >= 1000) return `${(w / 1000).toFixed(2)} kW`;
  return `${w < 10 ? w.toFixed(1) : Math.round(w)} W`;
}

export function LifespanGuidePanel({
  open,
  assetKey,
  assetName,
  profile,
  simProfile,
  categoryHint,
  plantProfile,
  relationships = [],
  recipe,
  sanityReport,
  colliders,
  partSockets = [],
  vrmAnchors = [],
  compatibleMates = [],
  attachedChildren = [],
  requestedTab = null,
  simFxEnabled = true,
  onToggleSimFx,
  onSimVisualFxChange,
  onSnapMate,
  onDetachMate,
  onClearAttachedMates,
  onCopyRobotSpec,
  showPartSockets = false,
  showVrmAnchors = false,
  onTogglePartSockets,
  onToggleVrmAnchors,
  currentGrowthStage,
  hasGrowthStageParam = false,
  shiftRightForLibrary = false,
  pizzaState = null,
  onDispatchInteractive,
  onSyncPlantGrowthStage,
  onSelectCustomAsset,
  onClose,
}: LifespanGuidePanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTabId>(plantProfile ? 'grow' : 'lifespan');
  const [ageProgress01, setAgeProgress01] = useState(0);
  const [ambientTempC, setAmbientTempC] = useState(22);
  const [usage, setUsage] = useState<UsageIntensity>('normal');

  // Jump directly to a requested tab when parent asks (e.g. clicking Pro Assembly Bay)
  useEffect(() => {
    if (!requestedTab) return;
    if (requestedTab.tab === 'grow' && !plantProfile) {
      setActiveTab('lifespan');
    } else {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab, plantProfile]);

  // Living plant state (resets cleanly whenever user switches to a different plant asset)
  const [plantState, setPlantState] = useState<LivingPlantState | null>(() =>
    plantProfile ? createInitialLivingPlantState(plantProfile, currentGrowthStage ?? 0.16) : null,
  );
  const [autoGrowPlaying, setAutoGrowPlaying] = useState(false);

  // Sync tab & state cleanly when switching assets
  useEffect(() => {
    setAgeProgress01(0);
    setUsage('normal');
    setAutoGrowPlaying(false);
    const idealMid = Math.round(
      (simProfile.thermal.idealAmbientRangeC[0] + simProfile.thermal.idealAmbientRangeC[1]) * 0.5,
    );
    setAmbientTempC(Math.max(-10, Math.min(35, idealMid)));

    if (plantProfile) {
      setPlantState(createInitialLivingPlantState(plantProfile, currentGrowthStage ?? 0.16));
      setActiveTab((prev) =>
        prev === 'sim_data' || prev === 'patents' || prev === 'links' || prev === 'sockets' ? prev : 'grow',
      );
    } else {
      setPlantState(null);
      setActiveTab((prev) => (prev === 'grow' ? 'lifespan' : prev));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetKey]);

  // Live Auto-Grow loop for living plants (advances 1 virtual day every 850ms & updates 3D plant!)
  useEffect(() => {
    if (!open || !autoGrowPlaying || !plantProfile) return;
    const timer = window.setInterval(() => {
      setPlantState((prev) => {
        if (!prev) return prev;
        const stepped = stepLivingPlantDays(prev, plantProfile, 1);
        if (hasGrowthStageParam && onSyncPlantGrowthStage) {
          onSyncPlantGrowthStage(stepped.growthStage01);
        }
        // Auto-pause when ripe or critically dry so the user experiences caring for the plant
        if (stepped.growthStage01 >= 1 || stepped.soilMoisturePct < 18) {
          setAutoGrowPlaying(false);
        }
        return stepped;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [open, autoGrowPlaying, plantProfile, hasGrowthStageParam, onSyncPlantGrowthStage]);

  const simReadout = useMemo(
    () =>
      simulateAssetConditions(simProfile, profile, {
        ageProgress01,
        ambientTempC,
        usage,
      }),
    [simProfile, profile, ageProgress01, ambientTempC, usage],
  );

  const liveSimFx = useMemo(
    () =>
      computeSimVisualEffects(
        simProfile,
        simReadout,
        { ageProgress01, ambientTempC, usage },
        simFxEnabled,
      ),
    [simProfile, simReadout, ageProgress01, ambientTempC, usage, simFxEnabled],
  );

  useEffect(() => {
    if (!open) return;
    onSimVisualFxChange?.(liveSimFx);
  }, [open, liveSimFx, onSimVisualFxChange]);

  const engTidbits = useMemo(
    () => (recipe ? computeAssetEngineeringTidbits(recipe, simProfile, sanityReport, colliders) : null),
    [recipe, simProfile, sanityReport, colliders],
  );

  const patentRef = useMemo(
    () => (recipe ? getAssetPatentReference(recipe, simProfile, categoryHint) : null),
    [recipe, simProfile, categoryHint],
  );

  const quickTricks = useMemo(
    () => (recipe ? getAssetQuickTricks(recipe, categoryHint) : []),
    [recipe, categoryHint],
  );

  if (!open) return null;

  const handleWaterPlant = () => {
    if (!plantProfile || !plantState) return;
    setPlantState(applyPlantWatering(plantState, plantProfile));
  };

  const handleFeedPlant = () => {
    if (!plantProfile || !plantState) return;
    setPlantState(applyPlantFeeding(plantState, plantProfile, 32));
  };

  const handleStepPlant = (days: number) => {
    if (!plantProfile || !plantState) return;
    const next = stepLivingPlantDays(plantState, plantProfile, days);
    setPlantState(next);
    if (hasGrowthStageParam && onSyncPlantGrowthStage) {
      onSyncPlantGrowthStage(next.growthStage01);
    }
  };

  const handleReplantSeedling = () => {
    if (!plantProfile) return;
    setAutoGrowPlaying(false);
    const fresh = createInitialLivingPlantState(plantProfile, 0.06);
    setPlantState(fresh);
    if (hasGrowthStageParam && onSyncPlantGrowthStage) {
      onSyncPlantGrowthStage(fresh.growthStage01);
    }
  };

  const thermalToneClass =
    simReadout.thermalStatus === 'critical'
      ? 'text-[#f87171]'
      : simReadout.thermalStatus === 'warm_stress'
        ? 'text-[#f59e0b]'
        : simReadout.thermalStatus === 'cold_stress'
          ? 'text-[#38bdf8]'
          : 'text-[#34d399]';

  const plantToneClass =
    plantState?.statusTone === 'critical'
      ? 'text-[#f87171]'
      : plantState?.statusTone === 'warn'
        ? 'text-[#f59e0b]'
        : plantState?.statusTone === 'harvest'
          ? 'text-[#84cc16]'
          : 'text-[#34d399]';

  return (
    <aside
      aria-label="Simulation Data, Living Plant Grower and Lifespan Inspector"
      data-testid="lifespan-guide-panel"
      className={`fixed top-[66px] ${
        shiftRightForLibrary ? 'left-[370px]' : 'left-4'
      } z-20 w-[392px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-380px)] flex flex-col bg-[#12161f] border border-[#2a3345] rounded-lg shadow-2xl overflow-hidden text-[#eceef2]`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 px-3.5 pt-2.5 pb-2 border-b border-[#222a3a] bg-[#161b25]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e59a38]">
            {activeTab === 'grow' ? (
              <Leaf className="w-3.5 h-3.5 shrink-0 text-[#84cc16]" />
            ) : activeTab === 'tricks' ? (
              <Lightbulb className="w-3.5 h-3.5 shrink-0 text-[#fde047]" />
            ) : activeTab === 'sim_data' ? (
              <Activity className="w-3.5 h-3.5 shrink-0 text-[#38bdf8]" />
            ) : activeTab === 'patents' ? (
              <FileCheck2 className="w-3.5 h-3.5 shrink-0 text-[#fbbf24]" />
            ) : activeTab === 'sockets' ? (
              <Crosshair className="w-3.5 h-3.5 shrink-0 text-[#34d399]" />
            ) : activeTab === 'links' ? (
              <Link2 className="w-3.5 h-3.5 shrink-0 text-[#a78bfa]" />
            ) : (
              <Clock className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {activeTab === 'grow'
                ? 'Living Plant Grow Lab'
                : activeTab === 'tricks'
                  ? 'Quick Tricks & Real-World Hacks'
                  : activeTab === 'sim_data'
                    ? 'Real-World Simulation & Engineering'
                    : activeTab === 'patents'
                      ? 'Patent & Standards Benchmark'
                      : activeTab === 'sockets'
                        ? 'Sockets & Kinematic Limits'
                        : activeTab === 'links'
                          ? 'Connected Ecosystem Objects'
                          : 'Lifespan & Consumables'}
            </span>
          </div>
          <h3 className="text-xs font-semibold text-[#f5f7fb] truncate mt-0.5">
            {assetName}
          </h3>
          <p
            data-testid="lifespan-overall-life"
            className="text-[11px] text-[#98a4b8] mt-0.5 leading-snug truncate"
          >
            {activeTab === 'grow' && plantProfile
              ? `${plantProfile.daysToMaturity} days to maturity · ${plantProfile.npkRatio}`
              : activeTab === 'tricks'
                ? `${quickTricks.length} practical safety, ergonomics & pro tricks`
                : activeTab === 'sim_data'
                  ? `${simProfile.domainLabel}${recipe ? ` · Seed #${recipe.seed}` : ''}`
                  : activeTab === 'patents' && patentRef
                    ? `${patentRef.primaryPatentId} (${patentRef.filingYear}) · ${patentRef.fidelityScorePct}% match`
                    : activeTab === 'sockets'
                      ? `${partSockets.length} part snap${partSockets.length === 1 ? '' : 's'} · ${vrmAnchors.length} VRM joint${vrmAnchors.length === 1 ? '' : 's'}`
                      : activeTab === 'links'
                        ? `${relationships.length} compatible link${relationships.length === 1 ? '' : 's'} · click to jump`
                        : profile.overallServiceLife}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          data-testid="lifespan-guide-close"
          aria-label="Close Simulation & Lifespan Inspector"
          className="p-1 rounded text-[#8a96ac] hover:text-white hover:bg-[#232b3c] transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Segmented Interactive Mode Tabs */}
      <div
        role="tablist"
        aria-label="Simulation Inspector Views"
        className="flex items-center gap-1 px-2.5 py-1.5 bg-[#141923] border-b border-[#222a3a] overflow-x-auto"
      >
        {plantProfile && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'grow'}
            data-testid="sim-tab-grow"
            onClick={() => setActiveTab('grow')}
            className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1 text-[10.5px] font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'grow'
                ? 'bg-[#22331b] text-[#a3e635] border border-[#4d7c0f]/60'
                : 'text-[#9aa6bc] hover:text-white hover:bg-[#1e2534]'
            }`}
          >
            <Leaf className="w-3 h-3 shrink-0" />
            <span>Grow</span>
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'lifespan'}
          data-testid="sim-tab-lifespan"
          onClick={() => setActiveTab('lifespan')}
          className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1 text-[10.5px] font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === 'lifespan'
              ? 'bg-[#2b2217] text-[#f0c06d] border border-[#e59a38]/50'
              : 'text-[#9aa6bc] hover:text-white hover:bg-[#1e2534]'
          }`}
        >
          <Clock className="w-3 h-3 shrink-0" />
          <span>Life</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'tricks'}
          data-testid="sim-tab-tricks"
          onClick={() => setActiveTab('tricks')}
          className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1 text-[10.5px] font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === 'tricks'
              ? 'bg-[#2f2913] text-[#fde047] border border-[#eab308]/50'
              : 'text-[#9aa6bc] hover:text-white hover:bg-[#1e2534]'
          }`}
        >
          <Lightbulb className="w-3 h-3 shrink-0" />
          <span>Tricks</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sim_data'}
          data-testid="sim-tab-data"
          onClick={() => setActiveTab('sim_data')}
          className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1 text-[10.5px] font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === 'sim_data'
              ? 'bg-[#172838] text-[#7dd3fc] border border-[#38bdf8]/50'
              : 'text-[#9aa6bc] hover:text-white hover:bg-[#1e2534]'
          }`}
        >
          <Activity className="w-3 h-3 shrink-0" />
          <span>Sim</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'patents'}
          data-testid="sim-tab-patents"
          onClick={() => setActiveTab('patents')}
          className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1 text-[10.5px] font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === 'patents'
              ? 'bg-[#2e2412] text-[#fbbf24] border border-[#f59e0b]/50'
              : 'text-[#9aa6bc] hover:text-white hover:bg-[#1e2534]'
          }`}
        >
          <FileCheck2 className="w-3 h-3 shrink-0" />
          <span>Patents</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sockets'}
          data-testid="sim-tab-sockets"
          onClick={() => setActiveTab('sockets')}
          className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1 text-[10.5px] font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === 'sockets'
              ? 'bg-[#122b23] text-[#34d399] border border-[#10b981]/50'
              : 'text-[#9aa6bc] hover:text-white hover:bg-[#1e2534]'
          }`}
        >
          <Crosshair className="w-3 h-3 shrink-0" />
          <span>Sockets{attachedChildren.length > 0 ? ` (${attachedChildren.length})` : ''}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'links'}
          data-testid="sim-tab-links"
          onClick={() => setActiveTab('links')}
          className={`flex-1 flex items-center justify-center gap-1 px-1.5 py-1 text-[10.5px] font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeTab === 'links'
              ? 'bg-[#251f38] text-[#c4b5fd] border border-[#a78bfa]/50'
              : 'text-[#9aa6bc] hover:text-white hover:bg-[#1e2534]'
          }`}
        >
          <Link2 className="w-3 h-3 shrink-0" />
          <span>Links{relationships.length > 0 ? ` (${relationships.length})` : ''}</span>
        </button>
      </div>

      {/* TAB 1: LIVING PLANT GROW LAB */}
      {activeTab === 'grow' && plantProfile && plantState && (
        <div
          data-testid="live-plant-grow-panel"
          className="flex-1 overflow-y-auto forge-scroll px-3.5 py-2.5 space-y-3"
        >
          {/* Live Day, Stage & Status Summary */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span
                data-testid="plant-day-readout"
                className="text-xs font-mono tabular-nums font-semibold text-[#f5f7fb]"
              >
                Day {plantState.dayCount} / {plantProfile.daysToMaturity}
              </span>
              <span
                data-testid="plant-status-label"
                className={`text-[11px] font-semibold ${plantToneClass}`}
              >
                {plantState.statusLabel}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#98a4b8]">
              <span>{plantState.stageLabel}</span>
              <span className="font-mono tabular-nums">
                Health {plantState.healthPct}% · pH {plantState.soilPh.toFixed(1)}
              </span>
            </div>

            {/* Growth Progress Bar */}
            <div className="w-full h-1.5 bg-[#1e2533] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#84cc16] transition-all duration-200"
                style={{ width: `${Math.round(plantState.growthStage01 * 100)}%` }}
              />
            </div>
          </div>

          {/* Soil Moisture & Nutrients Gauges */}
          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#202736]">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#9aa6bc]">Soil Moisture</span>
                <span
                  data-testid="plant-moisture-readout"
                  className="font-mono tabular-nums font-semibold text-[#38bdf8]"
                >
                  {Math.round(plantState.soilMoisturePct)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#1e2533] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#38bdf8] transition-all duration-200"
                  style={{ width: `${Math.round(plantState.soilMoisturePct)}%` }}
                />
              </div>
              <div className="text-[10px] text-[#7f8ba1] font-mono tabular-nums">
                Ideal {plantProfile.idealMoisturePct[0]}–{plantProfile.idealMoisturePct[1]}%
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#9aa6bc]">Nutrients</span>
                <span
                  data-testid="plant-nutrients-readout"
                  className="font-mono tabular-nums font-semibold text-[#f59e0b]"
                >
                  {Math.round(plantState.soilNutrientsPct)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#1e2533] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#f59e0b] transition-all duration-200"
                  style={{ width: `${Math.round(plantState.soilNutrientsPct)}%` }}
                />
              </div>
              <div className="text-[10px] text-[#7f8ba1] font-mono tabular-nums">
                Ideal pH {plantProfile.idealSoilPh[0]}–{plantProfile.idealSoilPh[1]}
              </div>
            </div>
          </div>

          {/* Hands-On Virtual Grower Actions */}
          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#202736]">
            <button
              type="button"
              data-testid="plant-water-btn"
              onClick={handleWaterPlant}
              className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded bg-[#153147] hover:bg-[#1c405c] text-[#7dd3fc] border border-[#38bdf8]/40 transition-colors cursor-pointer"
            >
              <Droplets className="w-3.5 h-3.5 shrink-0" />
              <span>Water Soil</span>
            </button>
            <button
              type="button"
              data-testid="plant-feed-btn"
              onClick={handleFeedPlant}
              className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded bg-[#332614] hover:bg-[#44331b] text-[#fbbf24] border border-[#f59e0b]/40 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Feed Compost</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="plant-step-1d"
              onClick={() => handleStepPlant(1)}
              className="px-2 py-1.5 text-[11px] font-medium rounded bg-[#1b2230] hover:bg-[#252e40] text-[#e5eaf4] border border-[#2d374c] transition-colors cursor-pointer"
            >
              +1 Day
            </button>
            <button
              type="button"
              data-testid="plant-step-7d"
              onClick={() => handleStepPlant(7)}
              className="px-2 py-1.5 text-[11px] font-medium rounded bg-[#1b2230] hover:bg-[#252e40] text-[#e5eaf4] border border-[#2d374c] transition-colors cursor-pointer"
            >
              +7 Days
            </button>
            <button
              type="button"
              data-testid="plant-autoplay-btn"
              onClick={() => setAutoGrowPlaying((p) => !p)}
              className={`flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                autoGrowPlaying
                  ? 'bg-[#2a3b1a] text-[#a3e635] border-[#84cc16]/60'
                  : 'bg-[#1b2230] hover:bg-[#252e40] text-[#a3e635] border-[#3c5223]'
              }`}
            >
              {autoGrowPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{autoGrowPlaying ? 'Pause' : 'Grow'}</span>
            </button>
          </div>

          {/* Interactive Environment Sliders (Temp & Sunlight) */}
          <div className="space-y-2 pt-2 border-t border-[#202736]">
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 text-[#9aa6bc]">
                  <Thermometer className="w-3 h-3 text-[#f59e0b]" />
                  <span>Grow Temp</span>
                </span>
                <span className="font-mono tabular-nums text-[#eceef2]">
                  {plantState.ambientTempC}°C{' '}
                  <span className="text-[#7f8ba1]">
                    (ideal {plantProfile.idealTempC[0]}–{plantProfile.idealTempC[1]}°C)
                  </span>
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={plantState.ambientTempC}
                data-testid="plant-temp-slider"
                onChange={(e) => {
                  const nextTemp = Number(e.target.value);
                  setPlantState((prev) => (prev ? { ...prev, ambientTempC: nextTemp } : prev));
                }}
                className="w-full accent-[#84cc16] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 text-[#9aa6bc]">
                  <Sun className="w-3 h-3 text-[#facc15]" />
                  <span>Daily Sunlight</span>
                </span>
                <span className="font-mono tabular-nums text-[#eceef2]">
                  {plantState.sunlightHrs} hrs/day{' '}
                  <span className="text-[#7f8ba1]">
                    (ideal {plantProfile.idealSunHrs[0]}–{plantProfile.idealSunHrs[1]})
                  </span>
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={12}
                step={0.5}
                value={plantState.sunlightHrs}
                data-testid="plant-sun-slider"
                onChange={(e) => {
                  const nextSun = Number(e.target.value);
                  setPlantState((prev) => (prev ? { ...prev, sunlightHrs: nextSun } : prev));
                }}
                className="w-full accent-[#facc15] cursor-pointer"
              />
            </label>
          </div>

          {/* Grower Coach Feedback + Reset */}
          <div className="pt-2 border-t border-[#202736] space-y-2">
            <p
              data-testid="plant-coach-advice"
              className="text-[11px] text-[#c7d1e3] leading-relaxed"
            >
              <span className="text-[#84cc16] font-medium">Grow Coach: </span>
              {plantState.lastAdvice}
            </p>
            <div className="flex items-center justify-between text-[10.5px] text-[#7f8ba1]">
              <span>
                {plantProfile.frostHardy ? 'Frost hardy' : 'Frost sensitive'} · Watered{' '}
                {plantState.wateringsCount}× · Fed {plantState.feedingsCount}×
              </span>
              <button
                type="button"
                data-testid="plant-reseed-btn"
                onClick={handleReplantSeedling}
                className="flex items-center gap-1 text-[#9aa6bc] hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>New Seed</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LIFESPAN & CONSUMABLES + LIVE AGING SCRUBBER */}
      {activeTab === 'lifespan' && (
        <div className="flex-1 overflow-y-auto forge-scroll px-3.5">
          {pizzaState && (
            <div className="mt-2.5">
              <PizzaMacronutrientChart
                simState={{
                  stage: pizzaState.stageId,
                  tomatoCultivarId: pizzaState.tomatoCultivarId,
                  saucePrepId: pizzaState.saucePrepId,
                  cowBreedId: pizzaState.cowBreedId,
                  mozzarellaStyle: pizzaState.mozzarellaStyle,
                  toppingStyleId: pizzaState.toppingStyleId,
                  sizeInches: pizzaState.sizeInches,
                  bakeProgress01: pizzaState.bakeProgress01,
                  showOneTomatoCoverage: pizzaState.showOneTomatoCoverage,
                  pulledSliceIndex: pizzaState.pulledSliceIndex,
                  slicePull01: pizzaState.pulledSliceIndex >= 0 ? 1 : 0,
                  eatenSlices: pizzaState.eatenSlices,
                }}
                scope={pizzaState.macroScope}
                focusId={pizzaState.macroFocusId}
                onChangeScope={
                  onDispatchInteractive
                    ? (nextScope) => onDispatchInteractive('set_macro_scope', nextScope)
                    : undefined
                }
                onChangeFocus={
                  onDispatchInteractive
                    ? (nextFocus) => onDispatchInteractive('set_macro_focus', nextFocus)
                    : undefined
                }
                variant="inspector"
              />
            </div>
          )}

          {/* Featured #1 Quick Trick Spotlight */}
          {quickTricks.length > 0 && (
            <div
              data-testid="featured-quick-trick-banner"
              className="mt-2.5 p-2.5 rounded-md bg-[#1a202d] border border-[#eab308]/35 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[10.5px] font-semibold text-[#fde047]">
                  <Lightbulb className="w-3 h-3 shrink-0" />
                  <span>Quick Trick</span>
                </span>
                <button
                  type="button"
                  data-testid="featured-quick-trick-all-btn"
                  onClick={() => setActiveTab('tricks')}
                  className="text-[10.5px] font-medium text-[#fde68a] hover:text-white transition-colors cursor-pointer"
                >
                  All {quickTricks.length} tricks →
                </button>
              </div>
              <div className="text-[11.5px] font-semibold text-[#f8fafc] leading-snug">
                {quickTricks[0].title}
              </div>
              <p className="text-[11px] text-[#c3cede] leading-snug">
                {quickTricks[0].tip}
              </p>
            </div>
          )}

          {/* Interactive Aging / Lifecycle Scrubber */}
          <div className="py-2.5 border-b border-[#202736] space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#9aa6bc] font-medium">Simulate Wear / Age</span>
              <span
                data-testid="sim-age-readout"
                className="font-mono tabular-nums text-[#f0c06d] font-semibold"
              >
                {simReadout.elapsedFormatted} · {simReadout.overallHealthPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={ageProgress01}
              data-testid="sim-age-slider"
              aria-label="Simulate elapsed age and consumable wear"
              onChange={(e) => setAgeProgress01(Number(e.target.value))}
              className="w-full accent-[#e59a38] cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10.5px] text-[#8390a6] font-mono tabular-nums">
              <span>
                Rate {simReadout.wearRateMultiplier}×
                {simReadout.alertsCount > 0 ? ` · ${simReadout.alertsCount} service alert${simReadout.alertsCount > 1 ? 's' : ''}` : ''}
              </span>
              <span>
                Est. upkeep ${simReadout.cumulativeUpkeepUsd.toLocaleString('en-US')}
              </span>
            </div>
          </div>

          <div className="divide-y divide-[#202736]">
            {profile.items.map((item) => {
              const kindMeta = KIND_LABELS[item.kind];
              const simItem = simReadout.itemStatuses.find((s) => s.id === item.id);
              const remPct = simItem?.remainingPct ?? 100;
              const statusText =
                simItem?.status === 'replace_now'
                  ? 'Replace Now'
                  : simItem?.status === 'service_soon'
                    ? 'Service Soon'
                    : 'Healthy';
              const statusColor =
                simItem?.status === 'replace_now'
                  ? 'text-[#f87171]'
                  : simItem?.status === 'service_soon'
                    ? 'text-[#f59e0b]'
                    : 'text-[#34d399]';
              const barColor =
                simItem?.status === 'replace_now'
                  ? 'bg-[#ef4444]'
                  : simItem?.status === 'service_soon'
                    ? 'bg-[#f59e0b]'
                    : 'bg-[#34d399]';

              return (
                <div
                  key={item.id}
                  data-testid={`lifespan-item-${item.id}`}
                  className="py-2.5 space-y-1"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-[#f1f4f9] leading-snug">
                      {item.partName}
                    </span>
                    <span className={`text-[10px] font-medium shrink-0 ${kindMeta.colorClass}`}>
                      {kindMeta.text}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11.5px] font-mono tabular-nums">
                    <span className="text-[#f0c06d] font-medium">Avg: {item.averageLifespan}</span>
                    {ageProgress01 > 0 && (
                      <span className={`text-[10.5px] font-semibold ${statusColor}`}>
                        {remPct}% · {statusText}
                      </span>
                    )}
                  </div>

                  {ageProgress01 > 0 && (
                    <div className="w-full h-1 bg-[#1e2533] rounded-full overflow-hidden">
                      <div
                        className={`h-full ${barColor} transition-all duration-150`}
                        style={{ width: `${remPct}%` }}
                      />
                    </div>
                  )}

                  <p className="text-[11px] text-[#b9c4d6] leading-snug">
                    <span className="text-[#8692a8]">When to replace: </span>
                    {item.replacementCue}
                  </p>

                  <p className="text-[11px] text-[#9aa6bc] leading-snug">
                    <span className="text-[#7d899e]">Care / storage: </span>
                    {item.storageOrCareTip}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2B: QUICK TRICKS & REAL-WORLD HACKS */}
      {activeTab === 'tricks' && (
        <div
          data-testid="quick-tricks-panel"
          className="flex-1 overflow-y-auto forge-scroll px-3.5 py-2.5 space-y-2.5"
        >
          {quickTricks.map((trick, idx) => {
            const meta = QUICK_TRICK_TAG_META[trick.tag];
            return (
              <div
                key={trick.id}
                data-testid={`quick-trick-card-${trick.id}`}
                className="p-2.5 rounded-md bg-[#171d29] border border-[#263144] space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-[11.5px] font-semibold text-[#f5f7fb] leading-snug">
                    <span className="text-[#94a3b8] font-mono mr-1">{idx + 1}.</span>
                    {trick.title}
                  </h4>
                  <span
                    className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded border shrink-0 ${meta.bgClass} ${meta.colorClass}`}
                  >
                    {meta.label}
                  </span>
                </div>
                <p className="text-[11px] text-[#d5deec] leading-relaxed">
                  {trick.tip}
                </p>
                <p className="text-[10.5px] text-[#94a3b8] leading-snug pt-1 border-t border-[#222b3d]">
                  <span className="text-[#fde68a] font-medium">Why it works: </span>
                  {trick.whyItWorks}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: REAL-WORLD SIMULATION DATA & ENVIRONMENT STRESS */}
      {activeTab === 'sim_data' && (
        <div
          data-testid="sim-data-panel"
          className="flex-1 overflow-y-auto forge-scroll px-3.5 divide-y divide-[#202736]"
        >
          {/* Live Environment & Load Stress Controls */}
          <div className="py-2.5 space-y-2">
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#9aa6bc]">Ambient Temp</span>
                <span
                  data-testid="sim-thermal-status"
                  className={`font-mono tabular-nums font-semibold ${thermalToneClass}`}
                >
                  {ambientTempC}°C · {simReadout.thermalStatusLabel}
                </span>
              </div>
              <input
                type="range"
                min={-20}
                max={50}
                step={1}
                value={ambientTempC}
                data-testid="sim-temp-slider"
                aria-label="Simulated ambient temperature in Celsius"
                onChange={(e) => setAmbientTempC(Number(e.target.value))}
                className="w-full accent-[#38bdf8] cursor-pointer"
              />
            </label>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#9aa6bc]">Load Profile</span>
              <div className="flex items-center gap-1 bg-[#181e2b] p-0.5 rounded border border-[#263044]">
                {(['idle', 'normal', 'heavy'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    data-testid={`sim-usage-${lvl}`}
                    onClick={() => setUsage(lvl)}
                    className={`px-2 py-0.5 text-[10.5px] font-medium rounded capitalize transition-colors cursor-pointer ${
                      usage === lvl
                        ? 'bg-[#2a384f] text-white'
                        : 'text-[#8e9bb2] hover:text-white'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {/* Live 3D Mesh Visual FX Coupling Strip */}
            <div className="pt-1.5 border-t border-[#1f2634] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="toggle-3d-sim-fx"
                  aria-pressed={simFxEnabled}
                  onClick={() => onToggleSimFx?.()}
                  className={`flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold rounded border transition-colors cursor-pointer ${
                    simFxEnabled
                      ? 'bg-[#2a1f14] text-[#fbbf24] border-[#f59e0b]/60'
                      : 'bg-[#181e2b] text-[#9aa6bc] border-[#263044] hover:text-white'
                  }`}
                >
                  <Flame className="w-3 h-3 shrink-0" />
                  <span>3D Mesh FX: {simFxEnabled ? 'ON' : 'OFF'}</span>
                </button>
                <span
                  data-testid="sim-fx-status-badge"
                  className={`text-[10.5px] font-mono font-semibold ${
                    liveSimFx.badgeTone === 'hot'
                      ? 'text-[#fb923c]'
                      : liveSimFx.badgeTone === 'cold'
                        ? 'text-[#7dd3fc]'
                        : liveSimFx.badgeTone === 'aged' || liveSimFx.badgeTone === 'spoil'
                          ? 'text-[#f0c06d]'
                          : 'text-[#8e9bb2]'
                  }`}
                >
                  {liveSimFx.badgeLabel}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  data-testid="sim-preset-fresh"
                  onClick={() => {
                    setAgeProgress01(0);
                    setAmbientTempC(22);
                    setUsage('normal');
                  }}
                  className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#181e2b] hover:bg-[#232c3f] text-[#cdd5e3] border border-[#263044] cursor-pointer"
                >
                  Fresh
                </button>
                <button
                  type="button"
                  data-testid="sim-preset-aged"
                  onClick={() => {
                    setAgeProgress01(0.75);
                    setAmbientTempC(24);
                    setUsage('normal');
                  }}
                  className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#261f16] hover:bg-[#352a1c] text-[#f0c06d] border border-[#614a29] cursor-pointer"
                >
                  Aged 75%
                </button>
                <button
                  type="button"
                  data-testid="sim-preset-hot"
                  onClick={() => {
                    setAgeProgress01(0.35);
                    setAmbientTempC(48);
                    setUsage('heavy');
                  }}
                  className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#2d1814] hover:bg-[#3f2019] text-[#fb923c] border border-[#8a3a22] cursor-pointer"
                >
                  Hot Stress
                </button>
                <button
                  type="button"
                  data-testid="sim-preset-frost"
                  onClick={() => {
                    setAgeProgress01(0.15);
                    setAmbientTempC(-15);
                    setUsage('idle');
                  }}
                  className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#132535] hover:bg-[#1a344a] text-[#7dd3fc] border border-[#25557a] cursor-pointer"
                >
                  Frost -15°C
                </button>
              </div>
            </div>

            {/* Live Computed Telemetry Strip */}
            <div
              data-testid="sim-live-metrics"
              className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono tabular-nums"
            >
              <div>
                <div className="text-[10px] text-[#7f8ba1]">Surface</div>
                <div className="text-[#f1f4f9] font-semibold">{simReadout.estimatedSurfaceTempC}°C</div>
              </div>
              <div>
                <div className="text-[10px] text-[#7f8ba1]">Wear Rate</div>
                <div className="text-[#f0c06d] font-semibold">{simReadout.wearRateMultiplier}×</div>
              </div>
              <div>
                <div className="text-[10px] text-[#7f8ba1]">Live Sound</div>
                <div className="text-[#7dd3fc] font-semibold">
                  {simReadout.activeNoiseDb} dB
                  {simReadout.effectiveAudibleRadiusM > 0 ? ` · ${simReadout.effectiveAudibleRadiusM}m` : ''}
                </div>
              </div>
            </div>
          </div>

          {/* 1. Thermal & Weather Envelope */}
          <div className="py-2.5 space-y-1">
            <div className="text-[11px] font-semibold text-[#e2e8f4]">Thermodynamics &amp; Weather</div>
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#b9c4d6]">
              <span>Ideal {simProfile.thermal.idealAmbientRangeC[0]} to {simProfile.thermal.idealAmbientRangeC[1]}°C</span>
              <span>Limit {simProfile.thermal.damageOrSpoilTempC}°C</span>
            </div>
            <div className="text-[10.5px] text-[#8a96ac]">
              {WATER_LABELS[simProfile.thermal.waterResistance]} · {FLAM_LABELS[simProfile.thermal.flammability]} ·{' '}
              <span className="font-mono tabular-nums">{simProfile.thermal.specificHeatJPerKgK} J/kg·K</span>
            </div>
          </div>

          {/* 2. Energy, Power & Metabolism */}
          <div className="py-2.5 space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#e2e8f4]">Energy &amp; Metabolism</span>
              <span className="text-[10.5px] font-mono tabular-nums text-[#7dd3fc]">
                {simProfile.energy.kcalPerServing
                  ? `${simProfile.energy.kcalPerServing} kcal`
                  : `Active ${formatWatts(simReadout.activePowerWatts)}`}
              </span>
            </div>
            <div className="text-[11px] text-[#c7d1e3] leading-snug">
              {simProfile.energy.storedEnergyLabel}
            </div>
            <div className="text-[10.5px] text-[#8a96ac] leading-snug">
              {simProfile.energy.energySummary}
            </div>
          </div>

          {/* 3. Structural Load, Carry & Drop Survival */}
          <div className="py-2.5 space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#e2e8f4]">Load, Carry &amp; Impact</span>
              <span className="text-[10.5px] text-[#f0c06d]">
                {CARRY_LABELS[simProfile.structural.carryClass]}
              </span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#b9c4d6]">
              Mass {simProfile.structural.realWorldMassKg.toLocaleString('en-US')} kg · Max Load{' '}
              {simProfile.structural.maxSafeLoadKg.toLocaleString('en-US')} kg
            </div>
            <div className="text-[10.5px] text-[#8a96ac] leading-snug">
              Water: {simProfile.structural.buoyancy} · Drop safe to{' '}
              <span className="font-mono tabular-nums">{simProfile.structural.dropSurvivalM} m</span> ·{' '}
              {simProfile.structural.structuralNote}
            </div>
          </div>

          {/* 4. Acoustics & Audible Signature */}
          <div className="py-2.5 space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#e2e8f4]">Acoustics &amp; Audibility</span>
              <span className="text-[10.5px] font-mono tabular-nums text-[#b9c4d6]">
                {simProfile.acoustics.idleDb}–{simProfile.acoustics.activePeakDb} dB · {simProfile.acoustics.audibleRadiusM} m
              </span>
            </div>
            <div className="text-[10.5px] text-[#8a96ac] leading-snug">
              {simProfile.acoustics.soundCharacter}
            </div>
          </div>

          {/* 5. Economics & Sustainability */}
          <div className="py-2.5 space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#e2e8f4]">Cost &amp; Footprint</span>
              <span className="text-[10.5px] font-mono tabular-nums text-[#34d399]">
                {formatUsdRange(simProfile.economics.unitCostUsd)}
              </span>
            </div>
            <div className="text-[10.5px] text-[#8a96ac] font-mono tabular-nums">
              Upkeep ~${simProfile.economics.annualUpkeepUsd.toLocaleString('en-US')}/yr ·{' '}
              {simProfile.economics.carbonFootprintKgCo2e} kg CO₂e · {simProfile.economics.recyclabilityPct}% recyclable
            </div>
          </div>

          {/* 6. Engineering Scale, Stability, Acoustics & Engine Budget Tidbits */}
          {engTidbits && (
            <>
              <div data-testid="sim-engineering-tidbits" className="py-2.5 space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#e2e8f4]">Scale, Density &amp; Balance</span>
                  <span className="text-[10.5px] font-medium text-[#34d399]">
                    {engTidbits.stabilityLabel} · {engTidbits.tipAngleDeg}° tip
                  </span>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#c7d1e3]">
                  {engTidbits.metricDimsLabel}{' '}
                  <span className="text-[#8a96ac]">({engTidbits.imperialDimsLabel})</span>
                </div>
                <div className="text-[10.5px] text-[#8a96ac] font-mono tabular-nums leading-snug">
                  {engTidbits.humanScaleNote} · CoM {engTidbits.comHeightCm} cm · Floor{' '}
                  {engTidbits.groundPressureKpa} kPa ({engTidbits.groundPressurePsi} PSI)
                </div>
                <div className="text-[10.5px] text-[#8a96ac] font-mono tabular-nums">
                  Footprint {engTidbits.footprintM2} m² · Vol {engTidbits.volumeLiters} L · Density{' '}
                  {engTidbits.bulkDensityKgM3.toLocaleString('en-US')} kg/m³
                </div>
              </div>

              <div className="py-2.5 space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#e2e8f4]">Foley, Physics &amp; Export</span>
                  <span className="text-[10.5px] font-mono tabular-nums text-[#f0c06d]">
                    Note {engTidbits.nearestMusicalNote}
                  </span>
                </div>
                <div className="text-[10.5px] text-[#b9c4d6] font-mono tabular-nums leading-snug">
                  {engTidbits.foleySummary}
                </div>
                <div className="text-[10.5px] text-[#8a96ac] font-mono tabular-nums leading-snug">
                  {engTidbits.physicsSummary}
                </div>
                <div className="text-[10.5px] text-[#7dd3fc] font-mono tabular-nums">
                  {engTidbits.budgetSummary}
                </div>
              </div>
            </>
          )}
          {patentRef && (
            <button
              type="button"
              onClick={() => setActiveTab('patents')}
              className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#1a202e] -mx-3.5 px-3.5 w-[calc(100%+28px)] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#fbbf24]">
                  Patent Benchmark · {patentRef.primaryPatentId}
                </div>
                <div className="text-[11px] text-[#b9c4d6] truncate">
                  {patentRef.engineeringStandard} ({patentRef.fidelityScorePct}% match)
                </div>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
            </button>
          )}
        </div>
      )}

      {/* TAB 3B: REAL-WORLD PATENT & ENGINEERING STANDARDS BENCHMARK */}
      {activeTab === 'patents' && patentRef && (
        <div
          data-testid="sim-patents-panel"
          className="flex-1 overflow-y-auto forge-scroll px-3.5 divide-y divide-[#202736]"
        >
          {/* Primary Patent / Standard Citation Header */}
          <div className="py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span
                data-testid="patent-primary-id"
                className="text-xs font-mono font-semibold text-[#fbbf24]"
              >
                {patentRef.primaryPatentId}
              </span>
              <span
                className={`text-[10px] font-semibold uppercase tracking-wide ${PATENT_CATEGORY_LABELS[patentRef.referenceCategory].colorClass}`}
              >
                {PATENT_CATEGORY_LABELS[patentRef.referenceCategory].text} · {patentRef.filingYear}
              </span>
            </div>
            <div className="text-[12px] font-semibold text-[#f5f7fb] leading-snug">
              {patentRef.patentTitle}
            </div>
            <div className="text-[11px] text-[#9aa6bc]">
              {patentRef.assigneeOrInventor}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 text-[10.5px]">
              <span className="font-mono text-[#7dd3fc] truncate">{patentRef.engineeringStandard}</span>
              <span className="font-mono tabular-nums font-semibold text-[#34d399] shrink-0">
                {patentRef.fidelityScorePct}% fidelity
              </span>
            </div>
            <div className="text-[10.5px] text-[#8a96ac] font-mono leading-snug">
              Spec: {patentRef.keyDimensionsSpec}
            </div>
          </div>

          {/* Side-by-Side Patent Target vs Live Studio Simulation Anchors */}
          <div className="py-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#38bdf8]">Patent Target vs Live Sim Data</span>
              <span className="text-[10px] font-mono text-[#8a96ac]">
                {patentRef.simulationAnchors.filter((a) => a.status === 'verified').length}/
                {patentRef.simulationAnchors.length} verified
              </span>
            </div>
            <div className="space-y-1.5">
              {patentRef.simulationAnchors.map((anchor) => (
                <div
                  key={anchor.parameter}
                  className="p-2 rounded bg-[#161c28] border border-[#232c3d] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#e6ebf5]">
                      {anchor.parameter}
                    </span>
                    <span
                      className={`text-[10px] font-mono uppercase font-semibold ${
                        anchor.status === 'verified' ? 'text-[#34d399]' : 'text-[#f59e0b]'
                      }`}
                    >
                      {anchor.status === 'verified' ? 'Verified' : 'Scaled'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[10.5px] font-mono tabular-nums pt-0.5">
                    <div className="min-w-0">
                      <div className="text-[9.5px] text-[#7f8ba1] uppercase">Patent / Std</div>
                      <div className="text-[#c7d1e3] truncate" title={anchor.patentTargetValue}>
                        {anchor.patentTargetValue}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[9.5px] text-[#7f8ba1] uppercase">Studio Sim</div>
                      <div className="text-[#7dd3fc] truncate" title={anchor.studioSimValue}>
                        {anchor.studioSimValue}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Matched Patent Claims & Mechanisms */}
          <div className="py-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-[#34d399]">
              Patent Claims Matched in 3D Procedural
            </div>
            <ul className="space-y-1 text-[11px] text-[#c7d1e3] leading-snug">
              {patentRef.patentClaimsMatched.map((claim, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-[#34d399] font-mono shrink-0">+</span>
                  <span>{claim}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Honest Procedural Simplifications */}
          <div className="py-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-[#f0c06d]">
              Procedural Abstractions (Game-Asset Budget)
            </div>
            <ul className="space-y-1 text-[11px] text-[#9aa6bc] leading-snug">
              {patentRef.proceduralSimplifications.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-[#f0c06d] font-mono shrink-0">~</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* TAB 4: 3D PART SNAP SOCKETS & VRM KINEMATIC JOINT LIMITS */}
      {activeTab === 'sockets' && (
        <div
          data-testid="sim-sockets-panel"
          className="flex-1 overflow-y-auto forge-scroll px-3.5 divide-y divide-[#202736]"
        >
          {/* Quick 3D Viewport Gizmo Toggles */}
          {(onTogglePartSockets || onToggleVrmAnchors) && (
            <div className="py-2 flex items-center gap-1.5">
              {onTogglePartSockets && (
                <button
                  type="button"
                  onClick={onTogglePartSockets}
                  className={`flex-1 px-2 py-1 text-[10.5px] font-semibold rounded border transition-colors cursor-pointer ${
                    showPartSockets
                      ? 'bg-[#10b981] text-[#09120e] border-[#10b981]'
                      : 'bg-[#181e2b] text-[#c7d1e3] border-[#263044] hover:border-[#10b981]'
                  }`}
                >
                  3D Part Gizmos: {showPartSockets ? 'ON' : 'OFF'}
                </button>
              )}
              {onToggleVrmAnchors && (
                <button
                  type="button"
                  onClick={onToggleVrmAnchors}
                  className={`flex-1 px-2 py-1 text-[10.5px] font-semibold rounded border transition-colors cursor-pointer ${
                    showVrmAnchors
                      ? 'bg-[#e59a38] text-[#111317] border-[#e59a38]'
                      : 'bg-[#181e2b] text-[#c7d1e3] border-[#263044] hover:border-[#e59a38]'
                  }`}
                >
                  VRM Limit Gizmos: {showVrmAnchors ? 'ON' : 'OFF'}
                </button>
              )}
            </div>
          )}

          {/* Section 0: Live Multi-Asset 3D Assembly & Compatible Mates */}
          <div className="py-2.5 space-y-2" data-testid="live-assembly-section">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-1 font-semibold text-[#34d399]">
                <Magnet className="w-3.5 h-3.5 shrink-0" />
                <span>Live 3D Socket Assembly</span>
              </span>
              <div className="flex items-center gap-1.5">
                {attachedChildren.length > 0 && onClearAttachedMates && (
                  <button
                    type="button"
                    data-testid="clear-attached-mates"
                    onClick={onClearAttachedMates}
                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#f87171] hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear ({attachedChildren.length})</span>
                  </button>
                )}
                {onCopyRobotSpec && (
                  <button
                    type="button"
                    data-testid="inspector-copy-robot-spec"
                    onClick={onCopyRobotSpec}
                    title="Copy deterministic MERAKI_ROBOT_ASSEMBLY_v1.0 JSON graph"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#182233] text-[#7dd3fc] border border-[#2a4263] hover:border-[#38bdf8] cursor-pointer"
                  >
                    <Copy className="w-2.5 h-2.5" />
                    <span>Robot JSON</span>
                  </button>
                )}
              </div>
            </div>

            {attachedChildren.length > 0 && (
              <div className="space-y-1.5" data-testid="active-attached-list">
                {attachedChildren.map((child) => (
                  <div
                    key={child.attachmentId}
                    data-testid={`attached-child-${child.childAssetId}`}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-[#10261e] border border-[#1d5e46]"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#ecfdf5] truncate">
                        {child.childLabel}
                      </div>
                      <div className="text-[10px] font-mono text-[#6ee7b7] truncate">
                        Snapped → {child.hostSocketName} · {(child.distanceErrorM * 1000).toFixed(2)}mm err
                      </div>
                    </div>
                    {onDetachMate && (
                      <button
                        type="button"
                        data-testid={`detach-mate-${child.childAssetId}`}
                        onClick={() => onDetachMate(child.attachmentId)}
                        className="px-2 py-0.5 text-[10px] font-semibold rounded bg-[#1f2937] hover:bg-[#7f1d1d] text-[#f3f4f6] border border-[#374151] shrink-0 cursor-pointer"
                      >
                        Detach
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {compatibleMates.length > 0 && onSnapMate ? (
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wide text-[#8a96ac]">
                  Compatible 3D Mates ({compatibleMates.length})
                </div>
                {compatibleMates.map((cand) => {
                  const existing = attachedChildren.find(
                    (c) => c.childAssetId === cand.targetId && c.hostSocketId === cand.hostSocketId,
                  );
                  return (
                    <div
                      key={`${cand.targetId}-${cand.hostSocketId}`}
                      className="flex items-center justify-between gap-2 p-2 rounded bg-[#161c28] border border-[#232c3d]"
                    >
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-semibold text-[#f1f4f9] truncate">
                          {cand.targetLabel}
                        </div>
                        <div className="text-[10px] font-mono text-[#7dd3fc] truncate">
                          {cand.hostSocketName} · {cand.protocol}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {existing && onDetachMate ? (
                          <button
                            type="button"
                            data-testid={`snap-mate-${cand.targetId}`}
                            onClick={() => onDetachMate(existing.attachmentId)}
                            className="px-2 py-1 text-[10.5px] font-semibold rounded bg-[#14392b] text-[#6ee7b7] border border-[#10b981]/60 hover:bg-[#3f1d24] hover:text-[#fca5a5] hover:border-[#ef4444]/60 transition-colors cursor-pointer"
                          >
                            Snapped ✓
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid={`snap-mate-${cand.targetId}`}
                            onClick={() => onSnapMate(cand)}
                            className="px-2 py-1 text-[10.5px] font-semibold rounded bg-[#10b981] text-[#07140f] hover:bg-[#34d399] transition-colors cursor-pointer"
                          >
                            Snap 3D
                          </button>
                        )}
                        {onSelectCustomAsset && (
                          <button
                            type="button"
                            title={`Switch host to ${cand.targetLabel}`}
                            onClick={() => onSelectCustomAsset(cand.targetId)}
                            className="p-1 rounded bg-[#1c2333] text-[#9aa6bc] hover:text-white border border-[#2b354a] cursor-pointer"
                          >
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-[#7f8ba1]">
                No compatible cross-asset mates registered for this standalone prop.
              </p>
            )}
          </div>

          {/* Section A: Part-to-Part Mechanical & Electrical Snap Sockets */}
          <div className="py-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#34d399]">Part-to-Part Snap Sockets</span>
              <span className="font-mono tabular-nums text-[#8a96ac]">{partSockets.length}</span>
            </div>
            {partSockets.length === 0 ? (
              <p className="text-[11px] text-[#7f8ba1]">
                Standalone prop · no mechanical mating flanges registered.
              </p>
            ) : (
              <div className="space-y-2">
                {partSockets.map((s) => (
                  <div
                    key={s.id}
                    data-testid={`inspector-part-socket-${s.id}`}
                    className="p-2 rounded bg-[#161c28] border border-[#232c3d] space-y-1"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-[#f1f4f9] truncate">
                        {s.label ?? s.id}
                      </span>
                      <span
                        className={`text-[10px] font-mono uppercase shrink-0 ${PART_ROLE_COLORS[s.role]}`}
                      >
                        {s.role}
                      </span>
                    </div>
                    <div className="text-[10.5px] font-mono tabular-nums text-[#7dd3fc]">
                      {formatPartSocketSpecSummary(s)}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[#8a96ac]">
                      <span>
                        ({s.position[0].toFixed(2)}, {s.position[1].toFixed(2)}, {s.position[2].toFixed(2)}) m
                      </span>
                      {s.connectsToId && onSelectCustomAsset && (
                        <button
                          type="button"
                          onClick={() => onSelectCustomAsset(s.connectsToId!)}
                          className="inline-flex items-center gap-0.5 text-[#c4b5fd] hover:text-white cursor-pointer"
                        >
                          <span>Jump</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section B: VRM 1.0 Interaction Sockets & Kinematic Joint Limits */}
          <div className="py-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#f0c06d]">VRM 1.0 Kinematic Joints</span>
              <span className="font-mono tabular-nums text-[#8a96ac]">{vrmAnchors.length}</span>
            </div>
            {vrmAnchors.length === 0 ? (
              <p className="text-[11px] text-[#7f8ba1]">No VRM interaction anchors resolved.</p>
            ) : (
              <div className="space-y-2">
                {vrmAnchors.map((a) => (
                  <div
                    key={a.id}
                    data-testid={`inspector-vrm-socket-${a.id}`}
                    className="p-2 rounded bg-[#161c28] border border-[#232c3d] space-y-1"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-[#f1f4f9] truncate">
                        {a.label ?? a.id}
                      </span>
                      <span className="text-[10px] font-mono text-[#f0c06d] shrink-0">
                        {a.vrmBone ?? a.role}
                      </span>
                    </div>
                    <div className="text-[10.5px] font-mono tabular-nums text-[#34d399]">
                      {formatKinematicConstraintSummary(a.kinematicConstraint)}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-[#8a96ac]">
                      Pose: {a.gripPose ?? 'default'} · ({a.position[0].toFixed(2)}, {a.position[1].toFixed(2)},{' '}
                      {a.position[2].toFixed(2)}) m
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CONNECTED OBJECTS & COMPATIBILITY GRAPH */}
      {activeTab === 'links' && (
        <div
          data-testid="sim-links-panel"
          className="flex-1 overflow-y-auto forge-scroll px-3.5 divide-y divide-[#202736]"
        >
          {relationships.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <p className="text-xs font-medium text-[#c7d1e3]">Standalone Asset</p>
              <p className="text-[11px] text-[#7f8ba1] leading-relaxed">
                No cross-object socket links registered for this item yet.
              </p>
            </div>
          ) : (
            relationships.map((link) => {
              const relMeta = RELATION_LABELS[link.relation];
              const canJump = Boolean(onSelectCustomAsset);
              const mateCandidate = compatibleMates.find((m) => m.targetId === link.targetId);
              const attached = mateCandidate
                ? attachedChildren.find(
                    (c) =>
                      c.childAssetId === mateCandidate.targetId &&
                      c.hostSocketId === mateCandidate.hostSocketId,
                  )
                : undefined;
              return (
                <div
                  key={`${link.targetId}-${link.socketId}`}
                  data-testid={`object-link-${link.targetId}`}
                  className="py-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!canJump}
                      onClick={() => onSelectCustomAsset?.(link.targetId)}
                      className={`text-xs font-semibold text-left text-[#f1f4f9] truncate ${
                        canJump ? 'hover:text-white cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      {link.targetLabel}
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-[10px] font-medium ${relMeta.colorClass}`}>
                        {relMeta.text}
                      </span>
                      {mateCandidate && onSnapMate && (
                        attached && onDetachMate ? (
                          <button
                            type="button"
                            data-testid={`link-snap-mate-${link.targetId}`}
                            onClick={() => onDetachMate(attached.attachmentId)}
                            className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#14392b] text-[#6ee7b7] border border-[#10b981]/60 hover:bg-[#3f1d24] hover:text-[#fca5a5] cursor-pointer"
                          >
                            Detach
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid={`link-snap-mate-${link.targetId}`}
                            onClick={() => onSnapMate(mateCandidate)}
                            className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#10b981] text-[#07140f] hover:bg-[#34d399] cursor-pointer"
                          >
                            Snap 3D
                          </button>
                        )
                      )}
                      {canJump && (
                        <button
                          type="button"
                          title={`Open ${link.targetLabel}`}
                          onClick={() => onSelectCustomAsset?.(link.targetId)}
                          className="text-[#7f8ba1] hover:text-[#c4b5fd] transition-colors cursor-pointer"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-[10.5px] font-mono text-[#7dd3fc] truncate">
                    {link.socketId} · {link.protocol}
                  </div>
                  <p className="text-[11px] text-[#9aa6bc] leading-snug">
                    {link.summary}
                  </p>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Quiet Footer */}
      <div className="px-3.5 py-1.5 border-t border-[#222a3a] bg-[#141923] text-[10.5px] text-[#7f8ba1]">
        Real-world patent & simulation profile · Embedded in ELYSIUM exports
      </div>
    </aside>
  );
}
