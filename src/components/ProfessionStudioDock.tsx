import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Footprints,
  Grid2x2,
  Layers,
  Leaf,
  Lightbulb,
  Magnet,
  Move3d,
  Palette,
  Pin,
  Play,
  RotateCcw,
  Ruler,
  Scissors,
  Sliders,
  Square,
  Sun,
  X,
} from 'lucide-react';
import type {
  AttachedAssemblyChild,
  CompatibleMateCandidate,
} from '../config/assemblyEngine';
import type { AssetQuickTrick } from '../config/quickTricks';
import { ProfessionProfile } from '../config/professions';
import { getCustomParametricAsset } from '../customAssets';
import {
  CycloramaPresetId,
  getFamilyDefinition,
  LookDevState,
  MATERIAL_PRESET_META,
  MaterialPresetId,
  ProceduralRecipe,
} from '../types/recipe';

export type EasyConditionPresetId = 'fresh' | 'aged' | 'hot' | 'frost';

interface ProfessionStudioDockProps {
  profession: ProfessionProfile;
  recipe: ProceduralRecipe;
  lookDev: LookDevState;
  collapsed: boolean;
  benchTest: boolean;
  lifespanGuideOpen?: boolean;
  isoCalibrationOpen?: boolean;
  isLivingPlant?: boolean;
  spatialPlaceArmed?: boolean;
  pinnedAssetIds?: string[];
  compatibleMates?: CompatibleMateCandidate[];
  attachedChildren?: AttachedAssemblyChild[];
  activeConditionPreset?: EasyConditionPresetId;
  topQuickTrick?: AssetQuickTrick | null;
  quickTrickCount?: number;
  onOpenQuickTricks?: () => void;
  onSelectConditionPreset?: (preset: EasyConditionPresetId) => void;
  onSnapMate?: (candidate: CompatibleMateCandidate) => void;
  onDetachMate?: (attachmentId: string) => void;
  onToggleCollapse: () => void;
  onToggleBenchTest: () => void;
  onToggleLifespanGuide?: () => void;
  onToggleIsoCalibration?: () => void;
  onToggleSpatialPlace?: () => void;
  onSelectCustomAsset: (assetId: string) => void;
  onOpenLibrary: () => void;
  onSelectPreset: (presetId: string) => void;
  onChangeGeometryParam: (key: string, value: number) => void;
  onChangeExplodeM: (explodeM: number) => void;
  onChangeMaterialPreset: (preset: MaterialPresetId) => void;
  onChangeMaterialField: <K extends keyof ProceduralRecipe['materialParams']>(
    field: K,
    value: ProceduralRecipe['materialParams'][K],
  ) => void;
  onChangeLookDev: (patch: Partial<LookDevState>) => void;
  onResetCamera: () => void;
  onSwitchToProMode: () => void;
}

const STAGE_CYCLE: Array<{ id: CycloramaPresetId; label: string }> = [
  { id: 'bright_editorial', label: 'Bright Studio' },
  { id: 'neutral_studio', label: 'Neutral Light' },
  { id: 'dark_broadcast', label: 'Dark Stage' },
  { id: 'outdoor_sky', label: 'Daylight Sky' },
];

export function ProfessionStudioDock({
  profession,
  recipe,
  lookDev,
  collapsed,
  benchTest,
  lifespanGuideOpen = false,
  isoCalibrationOpen = false,
  isLivingPlant = false,
  spatialPlaceArmed = false,
  pinnedAssetIds = [],
  compatibleMates = [],
  attachedChildren = [],
  activeConditionPreset = 'fresh',
  topQuickTrick = null,
  quickTrickCount = 0,
  onOpenQuickTricks,
  onSelectConditionPreset,
  onSnapMate,
  onDetachMate,
  onToggleCollapse,
  onToggleBenchTest,
  onToggleLifespanGuide,
  onToggleIsoCalibration,
  onToggleSpatialPlace,
  onSelectCustomAsset,
  onOpenLibrary,
  onSelectPreset,
  onChangeGeometryParam,
  onChangeExplodeM,
  onChangeMaterialPreset,
  onChangeMaterialField,
  onChangeLookDev,
  onResetCamera,
  onSwitchToProMode,
}: ProfessionStudioDockProps) {
  const [showFinishes, setShowFinishes] = useState(false);
  const [showAllSliders, setShowAllSliders] = useState(false);
  const [moreToolsOpen, setMoreToolsOpen] = useState(false);

  const isCustomAsset = recipe.family === 'custom_asset';
  const customAssetDef = isCustomAsset ? getCustomParametricAsset(recipe.customAssetId) : null;
  const familyDef = getFamilyDefinition(recipe.family);
  const activePresets = customAssetDef ? customAssetDef.presets : familyDef.presets;
  const activeSliders = customAssetDef ? customAssetDef.sliders : familyDef.sliders;
  const visibleSliders = showAllSliders ? activeSliders.slice(0, 6) : activeSliders.slice(0, 3);
  const hiddenSliderCount = Math.max(0, Math.min(6, activeSliders.length) - visibleSliders.length);
  const currentStage = STAGE_CYCLE.find((s) => s.id === lookDev.cyclorama) ?? STAGE_CYCLE[0];

  const activeEasyToolsCount = [
    Boolean(lookDev.cutawayEnabled),
    Boolean(lookDev.vrmWalkMode || lookDev.showVrmAvatar),
    Boolean(lifespanGuideOpen),
    Boolean(isoCalibrationOpen),
    Boolean(spatialPlaceArmed),
  ].filter(Boolean).length;

  const cycleStageLighting = () => {
    const idx = STAGE_CYCLE.findIndex((s) => s.id === lookDev.cyclorama);
    const next = STAGE_CYCLE[(idx + 1) % STAGE_CYCLE.length];
    onChangeLookDev({ cyclorama: next.id });
  };

  return (
    <section
      aria-label={`${profession.label} Workspace Controls`}
      data-testid="profession-studio-dock"
      className="fixed bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(960px,calc(100vw-16px))] transition-all duration-200 ease-out pointer-events-none"
    >
      {/* Unified Centered Easy Studio Capsule */}
      <div
        className={`relative mx-auto w-fit max-w-full flex items-center gap-1 bg-[#12161e] border border-[#283040] rounded-xl px-2 py-1.5 shadow-2xl pointer-events-auto ${
          collapsed ? 'mb-0' : 'mb-2'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setMoreToolsOpen(false);
            onToggleCollapse();
          }}
          aria-expanded={!collapsed}
          data-testid="toggle-dock-button"
          className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            !collapsed
              ? 'bg-[#222938] text-white border border-[#3a465e]'
              : 'text-[#e2e7f0] hover:bg-[#1a202c] border border-transparent'
          }`}
        >
          {collapsed ? (
            <ChevronUp className="w-3.5 h-3.5" style={{ color: profession.accentHex }} />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" style={{ color: profession.accentHex }} />
          )}
          <span>{collapsed ? 'Bench' : 'Hide'}</span>
          <span className="hidden md:inline font-mono-tabular text-[10px] text-[#8d96a8]">H</span>
        </button>

        <span aria-hidden="true" className="h-4 w-px bg-[#262e3e] mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={cycleStageLighting}
          data-testid="profession-lighting-cycle"
          title="Switch studio lighting & backdrop"
          className="hidden sm:flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-[#cdd4e2] hover:text-white hover:bg-[#1a202c] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sun className="w-3 h-3" style={{ color: profession.accentHex }} />
          <span>{currentStage.label}</span>
        </button>

        {profession.quickTools.showBenchSpin && isCustomAsset && (
          <button
            type="button"
            onClick={onToggleBenchTest}
            aria-pressed={benchTest}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              benchTest
                ? 'bg-[#e59a38] text-[#111317] font-semibold'
                : 'text-[#dce2ee] hover:text-white hover:bg-[#1a202c]'
            }`}
          >
            {benchTest ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" style={{ color: profession.accentHex }} />}
            <span className="hidden sm:inline">{benchTest ? 'Stop' : 'Spin'}</span>
          </button>
        )}

        {profession.quickTools.showExplode && (
          <button
            type="button"
            onClick={() => onChangeExplodeM(recipe.constructionTiers.explodeM > 0.02 ? 0 : 0.16)}
            aria-pressed={recipe.constructionTiers.explodeM > 0.02}
            data-testid="profession-explode-toggle"
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              recipe.constructionTiers.explodeM > 0.02
                ? 'bg-[#252d3e] text-white font-semibold'
                : 'text-[#dce2ee] hover:text-white hover:bg-[#1a202c]'
            }`}
          >
            <Layers className="w-3 h-3" style={{ color: profession.accentHex }} />
            <span className="hidden sm:inline">
              {recipe.constructionTiers.explodeM > 0.02 ? 'Reassemble' : 'Explode'}
            </span>
          </button>
        )}

        <span aria-hidden="true" className="h-4 w-px bg-[#262e3e] mx-0.5 shrink-0" />

        <div className="relative">
          <button
            type="button"
            data-testid="easy-more-tools-button"
            aria-expanded={moreToolsOpen}
            onClick={() => setMoreToolsOpen((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              moreToolsOpen || activeEasyToolsCount > 0
                ? 'bg-[#1f2738] text-white border-[#485778]'
                : 'text-[#dce2ee] hover:text-white hover:bg-[#1a202c] border-transparent'
            }`}
          >
            <Sliders className="w-3 h-3" style={{ color: profession.accentHex }} />
            <span>Tools</span>
            {activeEasyToolsCount > 0 && (
              <span className="font-mono-tabular text-[10px] font-semibold" style={{ color: profession.accentHex }}>
                {activeEasyToolsCount}
              </span>
            )}
            <ChevronUp className={`w-3 h-3 opacity-75 transition-transform ${moreToolsOpen ? 'rotate-180' : ''}`} />
          </button>

          {moreToolsOpen && (
            <div className="fixed sm:absolute bottom-14 sm:bottom-full left-1/2 -translate-x-1/2 sm:mb-2.5 w-[min(324px,calc(100vw-24px))] bg-[#141820] border border-[#2b3344] rounded-xl p-2.5 shadow-2xl z-40">
              <div className="grid grid-cols-2 gap-1.5">
                {profession.quickTools.showCutaway && (
                  <button
                    type="button"
                    onClick={() => onChangeLookDev({ cutawayEnabled: !lookDev.cutawayEnabled })}
                    aria-pressed={Boolean(lookDev.cutawayEnabled)}
                    data-testid="toolbar-cutaway-button"
                    className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      lookDev.cutawayEnabled
                        ? 'bg-[#b91c1c] text-white border-[#ef4444] font-semibold'
                        : 'bg-[#181d27] text-[#dce2ee] border-[#272f3f] hover:text-white'
                    }`}
                  >
                    <Scissors className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Look Inside</span>
                  </button>
                )}

                {profession.quickTools.showPersonScale && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextWalk = !lookDev.vrmWalkMode;
                      onChangeLookDev(
                        nextWalk
                          ? { vrmWalkMode: true, showVrmAvatar: true, showVrmAnchors: true }
                          : { vrmWalkMode: false, showVrmAvatar: false, showVrmAnchors: false },
                      );
                    }}
                    aria-pressed={Boolean(lookDev.vrmWalkMode || lookDev.showVrmAvatar)}
                    data-testid="vrm-walk-mode-toggle"
                    className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      lookDev.vrmWalkMode || lookDev.showVrmAvatar
                        ? 'bg-[#0e7490] text-white border-[#22d3ee] font-semibold'
                        : 'bg-[#181d27] text-[#dce2ee] border-[#272f3f] hover:text-white'
                    }`}
                  >
                    <Footprints className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{profession.quickTools.personScaleLabel}</span>
                  </button>
                )}

                {onToggleLifespanGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreToolsOpen(false);
                      onToggleLifespanGuide();
                    }}
                    aria-pressed={lifespanGuideOpen}
                    data-testid="toggle-lifespan-guide"
                    className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      lifespanGuideOpen
                        ? 'bg-[#222e18] text-[#bef264] border-[#84cc16] font-semibold'
                        : 'bg-[#181d27] text-[#dce2ee] border-[#272f3f] hover:text-white'
                    }`}
                  >
                    {isLivingPlant ? (
                      <Leaf className="w-3.5 h-3.5 text-[#84cc16] shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-[#84cc16] shrink-0" />
                    )}
                    <span className="truncate">{isLivingPlant ? 'Live Grow' : 'Sim & Life'}</span>
                  </button>
                )}

                {onToggleIsoCalibration && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreToolsOpen(false);
                      onToggleIsoCalibration();
                    }}
                    aria-pressed={isoCalibrationOpen}
                    data-testid="toggle-iso-calibration"
                    className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      isoCalibrationOpen
                        ? 'bg-[#172c3d] text-[#7dd3fc] border-[#38bdf8] font-semibold'
                        : 'bg-[#181d27] text-[#dce2ee] border-[#272f3f] hover:text-white'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                    <span className="truncate">ISO Measure</span>
                  </button>
                )}

                {onToggleSpatialPlace && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreToolsOpen(false);
                      onToggleSpatialPlace();
                    }}
                    aria-pressed={spatialPlaceArmed}
                    data-testid="toggle-spatial-place"
                    className={`col-span-2 flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      spatialPlaceArmed
                        ? 'bg-[#0e7490] text-white border-[#38bdf8] font-semibold'
                        : 'bg-[#181d27] text-[#dce2ee] border-[#272f3f] hover:text-white'
                    }`}
                  >
                    <Move3d className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                    <span className="truncate">{spatialPlaceArmed ? 'Drag Object…' : 'Place in Bubble'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <span aria-hidden="true" className="h-4 w-px bg-[#262e3e] mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={onResetCamera}
          aria-label="Reset View"
          title="Reset studio camera"
          className="flex items-center gap-1 px-2 py-1 text-[11px] text-[#b4bece] hover:text-white hover:bg-[#1a202c] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Reset</span>
        </button>
      </div>

      {/* Main Simplified Immersive Bench Container */}
      <div
        className={`bg-[#12161e] border border-[#283040] rounded-lg shadow-2xl pointer-events-auto overflow-hidden ${
          collapsed ? 'hidden' : 'block'
        }`}
      >
        {/* Row 1: Curated Profession Bench Strip */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#222937] bg-[#161b25]">
          <div
            className="flex items-center gap-1.5 overflow-x-auto forge-scroll pb-0.5 min-w-0 flex-1"
            role="list"
            aria-label={`${profession.label} Quick Bench`}
          >
            {pinnedAssetIds
              .filter((pid) => !profession.featuredAssets.some((fa) => fa.assetId === pid))
              .map((pid) => {
                const def = getCustomParametricAsset(pid);
                if (!def) return null;
                const active = isCustomAsset && recipe.customAssetId === pid;
                return (
                  <button
                    key={`pinned-${pid}`}
                    type="button"
                    data-testid={`profession-pinned-${pid}`}
                    onClick={() => onSelectCustomAsset(pid)}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-[#111317] font-semibold border-transparent'
                        : 'bg-[#182233] text-[#d6e4f7] border-[#2f4566] hover:border-[#557bb3] hover:text-white'
                    }`}
                    style={active ? { backgroundColor: profession.accentHex } : undefined}
                  >
                    <Pin className="w-3 h-3 shrink-0 opacity-80" />
                    <span>{def.shortLabel}</span>
                  </button>
                );
              })}
            {profession.featuredAssets.map((item) => {
              const active = isCustomAsset && recipe.customAssetId === item.assetId;
              const isPinned = pinnedAssetIds.includes(item.assetId);
              return (
                <button
                  key={item.assetId}
                  type="button"
                  data-testid={`profession-item-${item.assetId}`}
                  onClick={() => onSelectCustomAsset(item.assetId)}
                  className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#111317] font-semibold border-transparent'
                      : 'bg-[#1a202c] text-[#cfd6e4] border-[#2b3446] hover:border-[#495772] hover:text-white'
                  }`}
                  style={active ? { backgroundColor: profession.accentHex } : undefined}
                >
                  {isPinned && <Pin className="w-2.5 h-2.5 shrink-0 opacity-75" />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pl-2 border-l border-[#262e3e]">
            <button
              type="button"
              onClick={onOpenLibrary}
              data-testid="profession-browse-more"
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-[#323d52] bg-[#131822] text-[#dce2ee] hover:border-[#607396] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Grid2x2 className="w-3 h-3" style={{ color: profession.accentHex }} />
              <span>{profession.browseLabel}</span>
            </button>
            {profession.quickTools.showMaterialQuickBar && (
              <button
                type="button"
                onClick={() => setShowFinishes((v) => !v)}
                aria-expanded={showFinishes}
                className={`hidden md:flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                  showFinishes
                    ? 'bg-[#252d3e] text-white border-[#4f5f7e]'
                    : 'bg-[#161b25] text-[#a7b2c6] border-[#283142] hover:text-white'
                }`}
              >
                <Palette className="w-3 h-3" style={{ color: profession.accentHex }} />
                <span>Finishes</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSwitchToProMode}
              title="Open full engineering, shader, AOV & physics controls"
              className="hidden md:flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border bg-[#161b25] text-[#98a3b8] border-[#283142] hover:text-white transition-colors whitespace-nowrap"
            >
              <Sliders className="w-3 h-3" />
              <span>Pro Forge</span>
            </button>
          </div>
        </div>

        {/* Row 2: Active Style Presets + 1-Click Snap Mates + Easy Object Controls */}
        <div className="px-3.5 py-2.5 space-y-2 max-h-[210px] overflow-y-auto forge-scroll">
          {/* Style Presets & 1-Click Condition Look */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {activePresets.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-[#8d97aa] mr-0.5">Style:</span>
                {activePresets.map((p) => {
                  const selected = recipe.presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPreset(p.id)}
                      className={`px-2.5 py-1 text-[11px] rounded border transition-colors whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'bg-[#252e40] text-white font-semibold'
                          : 'bg-[#171c26] text-[#a7b1c4] border-[#283142] hover:text-white'
                      }`}
                      style={selected ? { borderColor: profession.accentHex } : undefined}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            )}

            {onSelectConditionPreset && (
              <div
                className="flex items-center gap-1 ml-auto"
                role="group"
                aria-label="Quick surface condition"
                data-testid="easy-condition-strip"
              >
                <Flame className="w-3 h-3 text-[#f59e0b] shrink-0 mr-0.5" />
                {(
                  [
                    { id: 'fresh', label: 'New' },
                    { id: 'aged', label: 'Weathered' },
                    { id: 'hot', label: 'Hot' },
                    { id: 'frost', label: 'Frost' },
                  ] as const
                ).map((cond) => {
                  const active = activeConditionPreset === cond.id;
                  return (
                    <button
                      key={cond.id}
                      type="button"
                      data-testid={`easy-cond-${cond.id}`}
                      aria-pressed={active}
                      onClick={() => onSelectConditionPreset(cond.id)}
                      className={`px-2 py-0.5 text-[10.5px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#2a2318] text-[#fbbf24] border-[#f59e0b]/70 font-semibold'
                          : 'bg-[#161b25] text-[#9aa6bc] border-[#262f40] hover:text-white'
                      }`}
                    >
                      {cond.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 1-Click Snap Mate Quick-Attach Strip (Plain Human Language, Zero Jargon) */}
          {compatibleMates.length > 0 && onSnapMate && (
            <div
              data-testid="easy-snap-mate-strip"
              className="flex items-center gap-1.5 flex-wrap pt-1.5 border-t border-[#202736]"
            >
              <span className="flex items-center gap-1 text-[11px] font-medium text-[#34d399] mr-0.5">
                <Magnet className="w-3 h-3 shrink-0" />
                <span>Snap On:</span>
              </span>
              {compatibleMates.slice(0, 4).map((cand) => {
                const existing = attachedChildren.find(
                  (c) => c.childAssetId === cand.targetId && c.hostSocketId === cand.hostSocketId,
                );
                return existing && onDetachMate ? (
                  <button
                    key={`${cand.targetId}-${cand.hostSocketId}`}
                    type="button"
                    data-testid={`easy-snap-mate-${cand.targetId}`}
                    onClick={() => onDetachMate(existing.attachmentId)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded border bg-[#123326] text-[#6ee7b7] border-[#10b981]/60 hover:bg-[#3a1c22] hover:text-[#fca5a5] hover:border-[#ef4444]/60 transition-colors cursor-pointer"
                  >
                    <span>✓ {cand.targetLabel}</span>
                    <X className="w-3 h-3 opacity-80" />
                  </button>
                ) : (
                  <button
                    key={`${cand.targetId}-${cand.hostSocketId}`}
                    type="button"
                    data-testid={`easy-snap-mate-${cand.targetId}`}
                    onClick={() => onSnapMate(cand)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium rounded border bg-[#162621] text-[#a7f3d0] border-[#1f5642] hover:bg-[#10b981] hover:text-[#07140f] transition-colors cursor-pointer"
                  >
                    <span>+ {cand.targetLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 1-Line Quick Trick Preview Strip (opens full Tricks guide on click) */}
          {topQuickTrick && onOpenQuickTricks && (
            <button
              type="button"
              data-testid="easy-quick-trick-btn"
              onClick={onOpenQuickTricks}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1 text-left rounded bg-[#181d27] hover:bg-[#1f2634] border border-[#2d3444] hover:border-[#eab308]/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5 min-w-0 text-[11px]">
                <Lightbulb className="w-3.5 h-3.5 text-[#fde047] shrink-0" />
                <span className="font-semibold text-[#fde68a] shrink-0">Quick Trick:</span>
                <span className="text-[#dce4f0] truncate">{topQuickTrick.title}</span>
              </span>
              <span className="text-[10.5px] font-medium text-[#9aa6bc] shrink-0 whitespace-nowrap">
                {quickTrickCount > 1 ? `All ${quickTrickCount} tricks →` : 'Read →'}
              </span>
            </button>
          )}

          {/* Optional Quick Finish Swatches (Interior Designers, Mechanics, Pilots) */}
          {showFinishes && (
            <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#222937]">
              {(Object.keys(MATERIAL_PRESET_META) as MaterialPresetId[]).map((presetKey) => {
                const meta = MATERIAL_PRESET_META[presetKey];
                const active = recipe.materialParams.preset === presetKey;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => onChangeMaterialPreset(presetKey)}
                    className={`flex items-center gap-1.5 px-2 py-1 text-[11px] rounded border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#252d3e] text-white border-[#e59a38]'
                        : 'bg-[#161b25] text-[#a7b2c6] border-[#283142] hover:text-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm border border-white/20 shrink-0"
                      style={{ backgroundColor: meta.swatch }}
                    />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
              <label className="flex items-center gap-1.5 px-2 py-1 text-[11px] text-[#a7b2c6] bg-[#161b25] border border-[#283142] rounded ml-auto cursor-pointer">
                <span>Tint</span>
                <input
                  type="color"
                  aria-label="Surface color tint"
                  value={recipe.materialParams.baseColor}
                  onChange={(e) => onChangeMaterialField('baseColor', e.target.value)}
                  className="w-5 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>
          )}

          {/* Object-Specific Controls (Top 3 Clean Controls by Default, Expandable) */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-2">
              {visibleSliders.map((s) => {
              const val = recipe.geometryParams[s.key] ?? s.min;
              if (s.options && s.options.length > 0) {
                return (
                  <div key={s.key} className="space-y-1">
                    <div className="text-[11px] text-[#a7b2c6] truncate">{s.label}</div>
                    <div
                      role="group"
                      aria-label={s.label}
                      className="grid gap-1"
                      style={{ gridTemplateColumns: `repeat(${s.options.length}, minmax(0, 1fr))` }}
                    >
                      {s.options.map((opt) => {
                        const active = Math.round(val) === opt.value;
                        const dense = (s.options?.length ?? 0) >= 6;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            title={opt.label}
                            aria-pressed={active}
                            onClick={() => onChangeGeometryParam(s.key, opt.value)}
                            className={`${dense ? 'px-1 text-[10px]' : 'px-1.5 text-[10.5px]'} py-1 font-medium rounded border transition-colors truncate cursor-pointer ${
                              active
                                ? 'text-[#111317] font-semibold border-transparent'
                                : 'bg-[#171c26] text-[#b4bece] border-[#283142] hover:border-[#4d5b76] hover:text-white'
                            }`}
                            style={active ? { backgroundColor: profession.accentHex } : undefined}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }
              return (
                <div key={s.key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor={`simple-slider-${s.key}`} className="text-[#a7b2c6] truncate">
                      {s.label}
                    </label>
                    <span className="font-mono-tabular text-[#eef1f7]">
                      {s.step >= 1 ? Math.round(val) : val.toFixed(s.step < 0.01 ? 3 : 2)}
                      {s.unit ?? ''}
                    </span>
                  </div>
                  <input
                    id={`simple-slider-${s.key}`}
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={val}
                    onChange={(e) => onChangeGeometryParam(s.key, parseFloat(e.target.value))}
                    className="forge-slider"
                  />
                </div>
              );
            })}
            </div>
            {(hiddenSliderCount > 0 || showAllSliders) && activeSliders.length > 3 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  data-testid="easy-toggle-more-sliders"
                  onClick={() => setShowAllSliders((v) => !v)}
                  className="text-[10.5px] font-medium text-[#8d97aa] hover:text-white transition-colors cursor-pointer"
                >
                  {showAllSliders ? 'Show fewer options' : `More options (+${hiddenSliderCount})`}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
