import { useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  Box,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  Crosshair,
  Download,
  Eye,
  Footprints,
  Glasses,
  Globe,
  Grid2x2,
  Hand,
  Leaf,
  Lightbulb,
  Magnet,
  Move3d,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
  Ruler,
  Scissors,
  Shuffle,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  getCustomParametricAsset,
  getMainCustomAssets,
  getParentMainAssetId,
  getSubPartsForMainAsset,
} from '../customAssets';
import {
  evaluateSpatialRealityProfile,
  getSpatialRealitySpec,
  SPATIAL_REALITY_STYLES,
} from '../config/spatialRealities';
import {
  AovModeId,
  AssetFamilyId,
  ColliderPrimitiveType,
  ColorGradeId,
  CycloramaPresetId,
  FAMILY_DEFINITIONS,
  FoleyProfileId,
  getFamilyDefinition,
  LookDevState,
  MATERIAL_PRESET_META,
  MaterialPresetId,
  ProceduralRecipe,
  SanityGateReport,
  SpatialEnclosureMode,
  StageLightingOverrides,
} from '../types/recipe';
import { RendererCapabilityReport } from '../xr/passiveXr';
import {
  getPresetLightingDefaults,
  getStudioLightingPreset,
  STUDIO_LIGHTING_PRESETS,
} from '../viewport/lookdev';
import { PbrPreviewDataUrls } from './ViewportCanvas';

type DockTabId = 'generator' | 'material' | 'lookdev' | 'realities' | 'physics';

interface ControlDockProps {
  recipe: ProceduralRecipe;
  lookDev: LookDevState;
  collapsed: boolean;
  benchTest: boolean;
  lifespanGuideOpen?: boolean;
  isoCalibrationOpen?: boolean;
  isLivingPlant?: boolean;
  spatialPlaceArmed?: boolean;
  attachedCount?: number;
  compatibleMateCount?: number;
  simFxBadge?: string | null;
  pokeMode: boolean;
  muted: boolean;
  vrActive: boolean;
  capabilities: RendererCapabilityReport | null;
  sanityReport: SanityGateReport | null;
  pbrPreviews: PbrPreviewDataUrls | null;
  onToggleCollapse: () => void;
  onToggleBenchTest: () => void;
  onToggleLifespanGuide?: () => void;
  onToggleIsoCalibration?: () => void;
  onOpenQuickTricks?: () => void;
  onToggleSpatialPlace?: () => void;
  onOpenAssemblyBay?: () => void;
  onCopyRobotSpec?: () => void;
  onDownloadRobotSpec?: () => void;
  onExportFmu?: () => void;
  onOpenFmuInspector?: () => void;
  fmuInspectorOpen?: boolean;
  isExportingFmu?: boolean;
  onSelectFamily: (familyId: AssetFamilyId) => void;
  onSelectCustomAsset: (assetId: string) => void;
  onOpenLibrary: () => void;
  onSelectPreset: (presetId: string) => void;
  onChangeSeed: (seed: number) => void;
  onRandomizeSeed: () => void;
  onChangeGeometryParam: (key: string, value: number) => void;
  onChangeExplodeM: (explodeM: number) => void;
  onChangeMaterialPreset: (preset: MaterialPresetId) => void;
  onChangeMaterialField: <K extends keyof ProceduralRecipe['materialParams']>(
    field: K,
    value: ProceduralRecipe['materialParams'][K],
  ) => void;
  onChangeColliderStrategy: (strategy: ColliderPrimitiveType) => void;
  onChangeLookDev: (patch: Partial<LookDevState>) => void;
  onChangePhysicsField: <K extends keyof ProceduralRecipe['physicsParams']>(
    field: K,
    value: ProceduralRecipe['physicsParams'][K],
  ) => void;
  onChangeFoleyProfile: (profile: FoleyProfileId) => void;
  onTogglePokeMode: () => void;
  onToggleMute: () => void;
  onDropTest: () => void;
  onWindBlast: () => void;
  onResetPhysics: () => void;
  onResetCamera: () => void;
  onAuditionFoley: () => void;
  onToggleVr: () => void;
}

const CYCLORAMA_OPTIONS: Array<{ id: CycloramaPresetId; label: string }> = [
  { id: 'dark_broadcast', label: 'Dark Broadcast' },
  { id: 'neutral_studio', label: 'Neutral Studio' },
  { id: 'bright_editorial', label: 'Editorial White' },
  { id: 'outdoor_sky', label: 'Outdoor Sky' },
];

const COLOR_GRADE_OPTIONS: Array<{ id: ColorGradeId; label: string }> = [
  { id: 'agx', label: 'AgX' },
  { id: 'aces_filmic', label: 'ACES Filmic' },
  { id: 'velvia', label: 'Velvia' },
  { id: 'noir', label: 'Noir' },
];

const AOV_OPTIONS: Array<{ id: AovModeId; label: string }> = [
  { id: 'beauty', label: 'Beauty PBR' },
  { id: 'normals', label: 'Normals' },
  { id: 'wireframe', label: 'Wireframe' },
  { id: 'roughness', label: 'Roughness' },
  { id: 'colliders', label: 'Colliders' },
  { id: 'uv_checker', label: 'UV Checker' },
  { id: 'linear_depth', label: 'Linear Depth' },
];

const FOLEY_OPTIONS: Array<{ id: FoleyProfileId; label: string }> = [
  { id: 'metal_clang', label: 'Metal Clang' },
  { id: 'glass_clink', label: 'Glass Clink' },
  { id: 'hollow_wood', label: 'Hollow Wood' },
  { id: 'stone_crunch', label: 'Stone Crunch' },
  { id: 'soft_cloth', label: 'Soft Cloth' },
];

const COLLIDER_OPTIONS: Array<{ id: ColliderPrimitiveType; label: string }> = [
  { id: 'compound_boxes', label: 'Compound Boxes' },
  { id: 'capsules', label: 'Capsules' },
  { id: 'obb', label: 'Tight OBB' },
  { id: 'convex_hull', label: 'Convex Hull' },
  { id: 'sphere_cluster', label: 'Sphere Cluster' },
  { id: 'heightfield', label: 'Heightfield' },
];

export function ControlDock({
  recipe,
  lookDev,
  collapsed,
  benchTest,
  lifespanGuideOpen = false,
  isoCalibrationOpen = false,
  isLivingPlant = false,
  spatialPlaceArmed = false,
  attachedCount = 0,
  compatibleMateCount = 0,
  simFxBadge = null,
  pokeMode,
  muted,
  vrActive,
  sanityReport,
  pbrPreviews,
  onToggleCollapse,
  onToggleBenchTest,
  onToggleLifespanGuide,
  onToggleIsoCalibration,
  onOpenQuickTricks,
  onToggleSpatialPlace,
  onOpenAssemblyBay,
  onCopyRobotSpec,
  onDownloadRobotSpec,
  onExportFmu,
  onOpenFmuInspector,
  fmuInspectorOpen = false,
  isExportingFmu = false,
  onSelectFamily,
  onSelectCustomAsset,
  onOpenLibrary,
  onSelectPreset,
  onChangeSeed,
  onRandomizeSeed,
  onChangeGeometryParam,
  onChangeExplodeM,
  onChangeMaterialPreset,
  onChangeMaterialField,
  onChangeColliderStrategy,
  onChangeLookDev,
  onChangePhysicsField,
  onChangeFoleyProfile,
  onTogglePokeMode,
  onToggleMute,
  onDropTest,
  onWindBlast,
  onResetPhysics,
  onResetCamera,
  onAuditionFoley,
  onToggleVr,
}: ControlDockProps) {
  const [activeTab, setActiveTab] = useState<DockTabId>('generator');
  const [toolsOpen, setToolsOpen] = useState(false);
  const isCustomAsset = recipe.family === 'custom_asset';
  const customAssetDef = isCustomAsset ? getCustomParametricAsset(recipe.customAssetId) : null;
  const mainCustomAssets = getMainCustomAssets();
  const activeMainAssetId = isCustomAsset
    ? getParentMainAssetId(customAssetDef?.id)
    : mainCustomAssets[0].id;
  const activeMainSubParts = isCustomAsset ? getSubPartsForMainAsset(activeMainAssetId) : [];
  const familyDef = getFamilyDefinition(recipe.family);
  const activePresets = customAssetDef ? customAssetDef.presets : familyDef.presets;
  const activeSliders = customAssetDef ? customAssetDef.sliders : familyDef.sliders;

  const activeSpecialistCount = [
    Boolean(lookDev.showPartSockets),
    Boolean(lookDev.showVrmAnchors),
    Boolean(lookDev.vrmWalkMode),
    Boolean(isoCalibrationOpen),
    Boolean(lifespanGuideOpen),
    Boolean(spatialPlaceArmed),
  ].filter(Boolean).length;

  return (
    <section
      aria-label="Studio Control Dock"
      className="fixed bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(980px,calc(100vw-16px))] transition-all duration-200 ease-out pointer-events-none"
    >
      {/* Unified Grouped Studio Dock Capsule */}
      <div
        className={`relative mx-auto w-fit max-w-full flex items-center gap-0.5 sm:gap-1 bg-[#12151b] border border-[#262b36] rounded-xl px-1.5 sm:px-2 py-1.5 shadow-2xl pointer-events-auto ${
          collapsed ? 'mb-0' : 'mb-2'
        }`}
      >
        {/* Group 1: Inspector Drawer Toggle */}
        <button
          type="button"
          onClick={() => {
            setToolsOpen(false);
            onToggleCollapse();
          }}
          aria-expanded={!collapsed}
          data-testid="toggle-dock-button"
          title="Toggle Studio Inspector Drawer (Shortcut: H)"
          className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            !collapsed
              ? 'bg-[#222836] text-white border border-[#3a455c]'
              : 'text-[#e6eaf2] hover:bg-[#1b202c] border border-transparent'
          }`}
        >
          {collapsed ? (
            <ChevronUp className="w-3.5 h-3.5 text-[#e59a38]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-[#e59a38]" />
          )}
          <span>{collapsed ? 'Controls' : 'Hide'}</span>
          <span className="hidden md:inline font-mono-tabular text-[10px] text-[#8d96a8]">H</span>
        </button>

        <span aria-hidden="true" className="h-4 w-px bg-[#262c38] mx-0.5 shrink-0" />

        {/* Group 2: Primary Stage Motion, Cutaway & Socket Assembly */}
        {isCustomAsset && (
          <button
            type="button"
            onClick={onToggleBenchTest}
            aria-pressed={benchTest}
            title="Run live bench spin test on pulleys, rotors, fans, and axles"
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              benchTest
                ? 'bg-[#e59a38] text-[#111317] font-semibold'
                : 'text-[#d8dde6] hover:text-white hover:bg-[#1b202c]'
            }`}
          >
            {benchTest ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3 text-[#e59a38]" />}
            <span className="hidden sm:inline">{benchTest ? 'Stop' : 'Spin'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onChangeLookDev({ cutawayEnabled: !lookDev.cutawayEnabled })}
          aria-pressed={Boolean(lookDev.cutawayEnabled)}
          data-testid="toolbar-cutaway-button"
          aria-label="Cutaway Section View"
          title="Toggle universal section cutaway plane across any asset"
          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            lookDev.cutawayEnabled
              ? 'bg-[#b91c1c] text-white font-semibold'
              : 'text-[#d8dde6] hover:text-white hover:bg-[#1b202c]'
          }`}
        >
          <Scissors className="w-3 h-3" />
          <span className="hidden sm:inline">Cutaway</span>
        </button>

        {onOpenAssemblyBay && (compatibleMateCount > 0 || attachedCount > 0) && (
          <button
            type="button"
            onClick={() => {
              setToolsOpen(false);
              onOpenAssemblyBay();
            }}
            data-testid="pro-assembly-bay-btn"
            title="Open Live Multi-Asset 3D Socket Assembly Bay"
            className={`hidden sm:flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              attachedCount > 0
                ? 'bg-[#103226] text-[#6ee7b7] border border-[#10b981]/60 font-semibold'
                : 'text-[#d8dde6] hover:text-white hover:bg-[#1b202c]'
            }`}
          >
            <Magnet className="w-3 h-3 text-[#34d399]" />
            <span>Assembly</span>
            <span className="font-mono-tabular text-[10px] text-[#6ee7b7]">
              {attachedCount > 0 ? attachedCount : compatibleMateCount}
            </span>
          </button>
        )}

        <span aria-hidden="true" className="h-4 w-px bg-[#262c38] mx-0.5 shrink-0" />

        {/* Group 3: 1st-Person Walkthrough & Studio Overlays Popover */}
        <button
          type="button"
          onClick={() => {
            const nextFp = !lookDev.firstPersonWalkMode;
            onChangeLookDev(
              nextFp
                ? {
                    firstPersonWalkMode: true,
                    vrmWalkMode: false,
                  }
                : { firstPersonWalkMode: false },
            );
          }}
          aria-pressed={Boolean(lookDev.firstPersonWalkMode)}
          data-testid="toggle-fp-walk"
          aria-label="First-Person Walk"
          title="Toggle 1.62m First-Person Walkthrough (WASD / Arrows to walk, E to open doors, drag to look)"
          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            lookDev.firstPersonWalkMode
              ? 'bg-[#ea580c] text-white font-semibold'
              : 'text-[#d8dde6] hover:text-white hover:bg-[#1b202c]'
          }`}
        >
          <Eye className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          <span className="hidden sm:inline">Walk</span>
        </button>

        <div className="relative">
          <button
            type="button"
            data-testid="dock-tools-button"
            aria-expanded={toolsOpen}
            aria-label="Studio Overlays and Inspection Tools"
            title="Sockets, VRM Avatar, ISO Measure, Lifespan Sim & Quick Tricks"
            onClick={() => setToolsOpen((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              toolsOpen || activeSpecialistCount > 0
                ? 'bg-[#1f2636] text-white border-[#485778]'
                : 'text-[#d8dde6] hover:text-white hover:bg-[#1b202c] border-transparent'
            }`}
          >
            <Sliders className="w-3 h-3 text-[#e59a38]" />
            <span>Tools</span>
            {activeSpecialistCount > 0 && (
              <span className="font-mono-tabular text-[10px] text-[#e59a38] font-semibold">
                {activeSpecialistCount}
              </span>
            )}
            <ChevronUp className={`w-3 h-3 opacity-75 transition-transform ${toolsOpen ? 'rotate-180' : ''}`} />
          </button>

          {toolsOpen && (
            <div
              data-testid="dock-tools-popover"
              className="fixed sm:absolute bottom-14 sm:bottom-full left-1/2 -translate-x-1/2 sm:mb-2.5 w-[min(352px,calc(100vw-24px))] bg-[#141820] border border-[#2b3344] rounded-xl p-2.5 shadow-2xl z-40"
            >
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#232a38]">
                <span className="text-[11px] font-semibold text-[#eef1f7]">
                  Inspection &amp; Spatial Overlays
                </span>
                <span className="text-[10px] text-[#8893a6]">
                  {activeSpecialistCount > 0 ? `${activeSpecialistCount} active` : 'Toggle gizmos'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeLookDev({ showPartSockets: !lookDev.showPartSockets })}
                  aria-pressed={Boolean(lookDev.showPartSockets)}
                  data-testid="toggle-part-sockets-button"
                  className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                    lookDev.showPartSockets
                      ? 'bg-[#103226] text-[#6ee7b7] border-[#10b981] font-semibold'
                      : 'bg-[#181d27] text-[#d8dde6] border-[#272f3f] hover:border-[#3f4d67] hover:text-white'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                  <span className="truncate">Part Sockets</span>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeLookDev({ showVrmAnchors: !lookDev.showVrmAnchors })}
                  aria-pressed={lookDev.showVrmAnchors}
                  data-testid="toggle-vrm-anchors-button"
                  className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                    lookDev.showVrmAnchors
                      ? 'bg-[#2a2113] text-[#f5b95f] border-[#e59a38] font-semibold'
                      : 'bg-[#181d27] text-[#d8dde6] border-[#272f3f] hover:border-[#3f4d67] hover:text-white'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#e59a38] shrink-0" />
                  <span className="truncate">VRM Anchors</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextWalk = !lookDev.vrmWalkMode;
                    onChangeLookDev(
                      nextWalk
                        ? {
                            vrmWalkMode: true,
                            firstPersonWalkMode: false,
                            showVrmAvatar: true,
                            showVrmAnchors: true,
                          }
                        : { vrmWalkMode: false },
                    );
                  }}
                  aria-pressed={Boolean(lookDev.vrmWalkMode)}
                  data-testid="vrm-walk-mode-toggle"
                  className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                    lookDev.vrmWalkMode
                      ? 'bg-[#0f3443] text-[#67e8f9] border-[#22d3ee] font-semibold'
                      : 'bg-[#181d27] text-[#d8dde6] border-[#272f3f] hover:border-[#3f4d67] hover:text-white'
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5 text-[#22d3ee] shrink-0" />
                  <span className="truncate">VRM Walk &amp; Sit</span>
                </button>

                {onToggleIsoCalibration && (
                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen(false);
                      onToggleIsoCalibration();
                    }}
                    aria-pressed={isoCalibrationOpen}
                    data-testid="toggle-iso-calibration"
                    className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      isoCalibrationOpen
                        ? 'bg-[#172c3d] text-[#7dd3fc] border-[#38bdf8] font-semibold'
                        : 'bg-[#181d27] text-[#d8dde6] border-[#272f3f] hover:border-[#3f4d67] hover:text-white'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                    <span className="truncate">ISO Measure</span>
                  </button>
                )}

                {onToggleLifespanGuide && (
                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen(false);
                      onToggleLifespanGuide();
                    }}
                    aria-pressed={lifespanGuideOpen}
                    data-testid="toggle-lifespan-guide"
                    className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      lifespanGuideOpen
                        ? 'bg-[#222e18] text-[#bef264] border-[#84cc16] font-semibold'
                        : 'bg-[#181d27] text-[#d8dde6] border-[#272f3f] hover:border-[#3f4d67] hover:text-white'
                    }`}
                  >
                    {isLivingPlant ? (
                      <Leaf className="w-3.5 h-3.5 text-[#84cc16] shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-[#84cc16] shrink-0" />
                    )}
                    <span className="truncate">
                      {simFxBadge && simFxBadge !== 'Factory Fresh' && simFxBadge !== '3D Sim FX Off'
                        ? simFxBadge
                        : isLivingPlant
                          ? 'Live Grow'
                          : 'Sim & Life'}
                    </span>
                  </button>
                )}

                {onToggleSpatialPlace && (
                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen(false);
                      onToggleSpatialPlace();
                    }}
                    aria-pressed={spatialPlaceArmed}
                    data-testid="toggle-spatial-place"
                    className={`flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      spatialPlaceArmed
                        ? 'bg-[#0e7490] text-white border-[#38bdf8] font-semibold'
                        : 'bg-[#181d27] text-[#d8dde6] border-[#272f3f] hover:border-[#3f4d67] hover:text-white'
                    }`}
                  >
                    <Move3d className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                    <span className="truncate">{spatialPlaceArmed ? 'Drag Object…' : 'Place in Bubble'}</span>
                  </button>
                )}

                {onOpenAssemblyBay && (compatibleMateCount > 0 || attachedCount > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenAssemblyBay();
                    }}
                    className="sm:hidden flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-medium rounded-lg border bg-[#181d27] text-[#d8dde6] border-[#272f3f] hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <Magnet className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                    <span className="truncate">Assembly ({attachedCount || compatibleMateCount})</span>
                  </button>
                )}

                {onOpenQuickTricks && (
                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenQuickTricks();
                    }}
                    data-testid="pro-quick-tricks-btn"
                    className="col-span-2 flex items-center justify-between gap-2 px-2.5 py-2 text-[11px] font-medium rounded-lg border bg-[#181d27] text-[#fde68a] border-[#2d3445] hover:border-[#eab308]/60 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span className="flex items-center gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5 text-[#fde047] shrink-0" />
                      <span>Quick Tricks &amp; Field Tips</span>
                    </span>
                    <span className="text-[10px] text-[#94a3b8]">Open →</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {onOpenFmuInspector && (
          <button
            type="button"
            onClick={() => {
              setToolsOpen(false);
              onOpenFmuInspector();
            }}
            aria-pressed={fmuInspectorOpen}
            data-testid="dock-toolbar-fmu-inspector"
            title="Open Drop .FMU / Live 144 Hz Gemmai ∞ Neural Co-Sim Inspector"
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              fmuInspectorOpen
                ? 'bg-[#0095ff] text-[#0b0d19] border-[#0095ff]'
                : 'bg-[#0b0d19] text-[#bfe5ff] border-[#d4af37]/60 hover:border-[#0095ff] hover:text-white'
            }`}
          >
            <Activity className={`w-3.5 h-3.5 sm:w-3 sm:h-3 ${fmuInspectorOpen ? 'text-[#0b0d19]' : 'text-[#0095ff]'}`} />
            <span className="hidden sm:inline">.FMU Co-Sim</span>
          </button>
        )}

        <span aria-hidden="true" className="h-4 w-px bg-[#262c38] mx-0.5 shrink-0" />

        {/* Group 4: Camera Reset & Passive Valve Index WebXR */}
        <button
          type="button"
          onClick={onResetCamera}
          aria-label="Reset studio camera"
          title="Reset studio camera"
          className="flex items-center gap-1 px-2 py-1 text-[11px] text-[#aeb6c6] hover:text-white hover:bg-[#1b202c] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Reset</span>
        </button>

        <button
          type="button"
          onClick={onToggleVr}
          data-testid="enter-vr-button"
          aria-label={vrActive ? 'Exit VR Stage' : 'Enter VR'}
          title="Passive WebXR 1:1 meter inspection (Valve Index / OpenXR)"
          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            vrActive
              ? 'bg-[#e59a38] text-[#111317] border-[#e59a38]'
              : 'bg-[#171c26] text-[#eceef2] border-[#2d3544] hover:border-[#e59a38]'
          }`}
        >
          <Glasses className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{vrActive ? 'Exit VR' : 'VR'}</span>
        </button>
      </div>

      {/* Main Dock Container */}
      <div
        className={`bg-[#12151b] border border-[#262b36] rounded-lg shadow-2xl pointer-events-auto overflow-hidden ${
          collapsed ? 'hidden' : 'block'
        }`}
      >
        {/* Dock Tab Bar */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#222732] bg-[#151921] overflow-x-auto forge-scroll">
          <div className="flex items-center gap-1" role="tablist" aria-label="Studio Inspector Tabs">
            {(
              [
                { id: 'generator', label: 'Generator', icon: Sliders },
                { id: 'material', label: 'Material Forge', icon: Palette },
                { id: 'lookdev', label: 'Look-Dev & AOV', icon: Eye },
                { id: 'realities', label: '9 Realities', icon: Globe },
                { id: 'physics', label: 'Physics & XR', icon: Box },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#222836] text-[#f4f6fa] border border-[#364054]'
                      : 'text-[#8e97a8] hover:text-[#e6eaf0] border border-transparent'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#e59a38]' : ''}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Explode Construction Tiers Slider always accessible on the right of the tab bar */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0 pl-3 border-l border-[#252b36]">
            <label htmlFor="quick-explode" className="text-[11px] font-medium text-[#9aa3b4] whitespace-nowrap">
              Explode Tiers
            </label>
            <input
              id="quick-explode"
              type="range"
              min={0}
              max={0.3}
              step={0.005}
              value={recipe.constructionTiers.explodeM}
              onChange={(e) => onChangeExplodeM(parseFloat(e.target.value))}
              className="forge-slider w-24"
            />
            <span className="font-mono-tabular text-[11px] text-[#e59a38] w-11 text-right">
              {recipe.constructionTiers.explodeM.toFixed(2)}m
            </span>
          </div>
        </div>

        {/* Tab Body */}
        <div className="px-3.5 py-2.5 max-h-[280px] overflow-y-auto forge-scroll">
          {activeTab === 'generator' && (
            <div className="space-y-2">
              {/* Row 1: Custom Parametric Forge + 6 Core Procedural Generator Families */}
              <div className="flex items-center gap-1.5 overflow-x-auto forge-scroll pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isCustomAsset) onOpenLibrary();
                    else onSelectFamily('custom_asset');
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    isCustomAsset
                      ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                      : 'bg-[#171b24] text-[#e5c28d] border-[#3d3324] hover:border-[#e59a38] hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Studio Objects ({mainCustomAssets.length})</span>
                </button>
                {FAMILY_DEFINITIONS.map((fam) => {
                  const selected = fam.id === recipe.family;
                  return (
                    <button
                      key={fam.id}
                      type="button"
                      onClick={() => onSelectFamily(fam.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                          : 'bg-[#171b24] text-[#b4bccb] border-[#282e3b] hover:border-[#3e485c] hover:text-white'
                      }`}
                    >
                      {fam.shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Hierarchical Main Object + Part Selector + Starter Presets + Seed Control */}
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {isCustomAsset && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onOpenLibrary}
                        data-testid="browse-catalog-button"
                        title="Open searchable procedural catalog (Shortcut: K)"
                        className="flex items-center gap-1.5 bg-[#181c26] hover:bg-[#222836] border border-[#e59a38]/70 hover:border-[#e59a38] rounded px-2.5 py-0.5 text-[11px] font-semibold text-[#f6d9a2] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Grid2x2 className="w-3 h-3 text-[#e59a38]" />
                        <span>{customAssetDef?.shortLabel ?? 'Browse'}</span>
                        <span className="text-[10px] font-normal text-[#9aa4b8]">· Browse (K)</span>
                      </button>

                      {activeMainSubParts.length > 0 && (
                        <>
                          <label htmlFor="custom-part-select" className="text-[11px] text-[#8fd3f4] font-medium ml-0.5">
                            Part:
                          </label>
                          <select
                            id="custom-part-select"
                            aria-label="Custom Forge Part"
                            value={customAssetDef?.id ?? activeMainAssetId}
                            onChange={(e) => onSelectCustomAsset(e.target.value)}
                            className="bg-[#151a24] border border-[#35435b] rounded px-2 py-0.5 text-[11px] font-medium text-[#dce4f2] outline-none focus:border-[#e59a38] cursor-pointer max-w-[178px]"
                          >
                            <option value={activeMainAssetId} className="bg-[#12151b] text-[#f6d9a2]">
                              Complete Assembled Rig
                            </option>
                            {Array.from(new Set(activeMainSubParts.map((sp) => sp.category))).map((cat) => (
                              <optgroup key={cat} label={cat} className="bg-[#12151b] text-[#98a2b3]">
                                {activeMainSubParts
                                  .filter((sp) => sp.category === cat)
                                  .map((sp) => (
                                    <option key={sp.id} value={sp.id} className="bg-[#12151b] text-[#f2f4f8]">
                                      {sp.shortLabel}
                                    </option>
                                  ))}
                              </optgroup>
                            ))}
                          </select>
                        </>
                      )}
                      <span className="text-[#394152] mx-0.5">|</span>
                    </div>
                  )}
                  <span className="text-[11px] text-[#7f8899]">Presets:</span>
                  {activePresets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPreset(p.id)}
                      className={`px-2 py-0.5 text-[11px] rounded border transition-colors whitespace-nowrap ${
                        recipe.presetId === p.id
                          ? 'bg-[#252c3b] text-[#f2f4f8] border-[#e59a38]/70'
                          : 'bg-[#151820] text-[#98a2b3] border-[#252b36] hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <label htmlFor="recipe-seed" className="text-[11px] text-[#8d96a8]">
                    Seed
                  </label>
                  <input
                    id="recipe-seed"
                    type="number"
                    value={recipe.seed}
                    onChange={(e) => onChangeSeed(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-16 bg-[#0d0f14] border border-[#272d3a] rounded px-1.5 py-0.5 text-[11px] font-mono-tabular text-[#eceef2] outline-none focus:border-[#e59a38]"
                  />
                  <button
                    type="button"
                    onClick={onRandomizeSeed}
                    aria-label="Randomize deterministic seed"
                    className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1a1f29] border border-[#2a3140] hover:border-[#e59a38] text-[#dce1ea] rounded transition-colors whitespace-nowrap"
                  >
                    <Shuffle className="w-3 h-3 text-[#e59a38]" />
                    <span>Reseed</span>
                  </button>
                </div>
              </div>

              {/* Row 3: Dynamic Object-Specific or Family Geometry Parameters (Segmented Toggles + Precision Sliders) */}
              <div
                className={`grid gap-y-2 pt-0.5 ${
                  activeSliders.length > 6 ? 'grid-cols-2 sm:grid-cols-4 gap-x-3.5' : 'grid-cols-2 sm:grid-cols-3 gap-x-5'
                }`}
              >
                {activeSliders.map((s) => {
                  const val = recipe.geometryParams[s.key] ?? s.min;
                  if (s.options && s.options.length > 0) {
                    return (
                      <div key={s.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#a5aec0] truncate">{s.label}</span>
                        </div>
                        <div
                          role="group"
                          aria-label={s.label}
                          className="grid gap-1"
                          style={{ gridTemplateColumns: `repeat(${s.options.length}, minmax(0, 1fr))` }}
                        >
                          {s.options.map((opt) => {
                            const active = Math.round(val) === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                title={opt.label}
                                aria-pressed={active}
                                onClick={() => onChangeGeometryParam(s.key, opt.value)}
                                className={`px-1 py-1 text-[10px] font-medium rounded border transition-colors truncate ${
                                  active
                                    ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                                    : 'bg-[#171b24] text-[#b4bccb] border-[#282e3b] hover:border-[#4b566c] hover:text-white'
                                }`}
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
                        <label htmlFor={`slider-${s.key}`} className="text-[#a5aec0] truncate">
                          {s.label}
                        </label>
                        <span className="font-mono-tabular text-[#eceef2]">
                          {s.step >= 1 ? Math.round(val) : val.toFixed(s.step < 0.01 ? 3 : 2)}
                          {s.unit ?? ''}
                        </span>
                      </div>
                      <input
                        id={`slider-${s.key}`}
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
            </div>
          )}

          {activeTab === 'material' && (
            <div className="grid grid-cols-1 md:grid-cols-[1fr_260px] gap-4">
              <div className="space-y-3">
                {/* 6 Procedural PBR Shader Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(Object.keys(MATERIAL_PRESET_META) as MaterialPresetId[]).map((presetKey) => {
                    const meta = MATERIAL_PRESET_META[presetKey];
                    const active = recipe.materialParams.preset === presetKey;
                    return (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() => onChangeMaterialPreset(presetKey)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-md border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#242a38] text-white border-[#e59a38]'
                            : 'bg-[#161a22] text-[#a6afbf] border-[#262c38] hover:text-white'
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
                </div>

                {/* Color Pickers + Material Sliders */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                  <div className="flex items-center justify-between gap-2 bg-[#161a22] border border-[#252b36] rounded px-2.5 py-1.5">
                    <label htmlFor="mat-base-color" className="text-[11px] text-[#a5aec0]">
                      Base Albedo
                    </label>
                    <input
                      id="mat-base-color"
                      type="color"
                      value={recipe.materialParams.baseColor}
                      onChange={(e) => onChangeMaterialField('baseColor', e.target.value)}
                      className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-[#161a22] border border-[#252b36] rounded px-2.5 py-1.5">
                    <label htmlFor="mat-accent-color" className="text-[11px] text-[#a5aec0]">
                      Accent / Vein
                    </label>
                    <input
                      id="mat-accent-color"
                      type="color"
                      value={recipe.materialParams.accentColor}
                      onChange={(e) => onChangeMaterialField('accentColor', e.target.value)}
                      className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                  {(
                    [
                      { key: 'roughness', label: 'Roughness', min: 0.04, max: 0.96, step: 0.02 },
                      { key: 'metalness', label: 'Metalness', min: 0.0, max: 1.0, step: 0.02 },
                      { key: 'normalStrength', label: 'Sobel Normal', min: 0.1, max: 1.5, step: 0.05 },
                      { key: 'wear', label: 'Wear / Kintsugi', min: 0.0, max: 1.0, step: 0.02 },
                      { key: 'emissiveIntensity', label: 'Emissive Glow', min: 0.0, max: 2.0, step: 0.05 },
                    ] as const
                  ).map((item) => (
                    <div key={item.key} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <label htmlFor={`mat-${item.key}`} className="text-[#a5aec0]">
                          {item.label}
                        </label>
                        <span className="font-mono-tabular text-[#eceef2]">
                          {recipe.materialParams[item.key].toFixed(2)}
                        </span>
                      </div>
                      <input
                        id={`mat-${item.key}`}
                        type="range"
                        min={item.min}
                        max={item.max}
                        step={item.step}
                        value={recipe.materialParams[item.key]}
                        onChange={(e) => onChangeMaterialField(item.key, parseFloat(e.target.value))}
                        className="forge-slider"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 4-Panel Offscreen 512x512 Procedural PBR Preview Strip */}
              <div className="bg-[#0e1015] border border-[#232833] rounded-md p-2 flex flex-col justify-between">
                <div className="text-[11px] font-medium text-[#98a2b3] mb-1.5">
                  Live Procedural PBR Maps (3×3 Sobel)
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['Albedo', pbrPreviews?.albedo],
                      ['Normal', pbrPreviews?.normal],
                      ['Rough', pbrPreviews?.roughness],
                      ['AO', pbrPreviews?.ao],
                    ] as const
                  ).map(([lbl, src]) => (
                    <div key={lbl} className="space-y-1">
                      <div className="aspect-square rounded border border-[#272d3a] bg-[#181c24] overflow-hidden">
                        {src ? (
                          <img src={src} alt={`${lbl} procedural map`} className="w-full h-full object-cover" />
                        ) : null}
                      </div>
                      <div className="text-[10px] text-center text-[#848e9f]">{lbl}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'lookdev' && (
            <div className="space-y-2">
              {/* Row 1: Studio Lighting Rig Preset Switcher */}
              <div className="space-y-1" data-testid="lighting-preset-switcher">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-medium text-[#8d96a8]">Studio Lighting Rig</div>
                  <div className="hidden sm:block text-[11px] text-[#788296] truncate">
                    {getStudioLightingPreset(lookDev.lightingPreset).description}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Studio Lighting Presets">
                  {STUDIO_LIGHTING_PRESETS.map((preset) => {
                    const active = (lookDev.lightingPreset ?? 'cinematic_3point') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`lighting-preset-${preset.id}`}
                        aria-pressed={active}
                        title={preset.description}
                        onClick={() => onChangeLookDev({ lightingPreset: preset.id, lightingOverrides: undefined })}
                        className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                            : 'bg-[#171b24] text-[#b4bccb] border-[#282e3b] hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 1.5: Advanced Stage Lighting & Shadow Softness Controls */}
              {(() => {
                const base = getPresetLightingDefaults(lookDev.lightingPreset ?? 'cinematic_3point');
                const ov = lookDev.lightingOverrides ?? {};
                const cur: StageLightingOverrides = {
                  keyElevationDeg: ov.keyElevationDeg ?? base.keyElevationDeg,
                  keyAzimuthDeg: ov.keyAzimuthDeg ?? base.keyAzimuthDeg,
                  keyIntensity: ov.keyIntensity ?? base.keyIntensity,
                  keyWarmthK: ov.keyWarmthK ?? base.keyWarmthK,
                  fillIntensity: ov.fillIntensity ?? base.fillIntensity,
                  rimIntensity: ov.rimIntensity ?? base.rimIntensity,
                  envIntensity: ov.envIntensity ?? base.envIntensity,
                  shadowSoftness: ov.shadowSoftness ?? base.shadowSoftness,
                  shadowIntensity: ov.shadowIntensity ?? base.shadowIntensity,
                  shadowMapSize: ov.shadowMapSize ?? base.shadowMapSize,
                  shadowBias: ov.shadowBias ?? base.shadowBias,
                  contactShadowOpacity: ov.contactShadowOpacity ?? base.contactShadowOpacity,
                };
                const hasOverrides = Object.keys(ov).length > 0;
                const setOv = (patch: Partial<StageLightingOverrides>) =>
                  onChangeLookDev({ lightingOverrides: { ...cur, ...patch } });
                const sliders: Array<{
                  key: keyof StageLightingOverrides;
                  label: string;
                  min: number;
                  max: number;
                  step: number;
                  testId: string;
                  format: (v: number) => string;
                }> = [
                  { key: 'keyElevationDeg', label: 'Key Elevation', min: 10, max: 85, step: 1, testId: 'lighting-key-elevation', format: (v) => `${Math.round(v)}°` },
                  { key: 'keyAzimuthDeg', label: 'Key Azimuth', min: 0, max: 360, step: 1, testId: 'lighting-key-azimuth', format: (v) => `${Math.round(v)}°` },
                  { key: 'keyIntensity', label: 'Key Intensity', min: 0, max: 4.5, step: 0.05, testId: 'lighting-key-intensity', format: (v) => v.toFixed(2) },
                  { key: 'keyWarmthK', label: 'Color Temp', min: 2700, max: 8500, step: 50, testId: 'lighting-key-warmth', format: (v) => `${Math.round(v)}K` },
                  { key: 'fillIntensity', label: 'Fill Intensity', min: 0, max: 2.5, step: 0.05, testId: 'lighting-fill-intensity', format: (v) => v.toFixed(2) },
                  { key: 'rimIntensity', label: 'Rim Intensity', min: 0, max: 4.5, step: 0.05, testId: 'lighting-rim-intensity', format: (v) => v.toFixed(2) },
                  { key: 'envIntensity', label: 'Env Reflections', min: 0, max: 2.2, step: 0.05, testId: 'lighting-env-intensity', format: (v) => v.toFixed(2) },
                  { key: 'shadowSoftness', label: 'Shadow Softness', min: 0.5, max: 12.0, step: 0.1, testId: 'lighting-shadow-softness', format: (v) => `${v.toFixed(1)}px` },
                  { key: 'shadowIntensity', label: 'Shadow Darkness', min: 0.1, max: 1.25, step: 0.02, testId: 'lighting-shadow-intensity', format: (v) => `${Math.round(v * 100)}%` },
                  { key: 'contactShadowOpacity', label: 'Contact Shadow', min: 0, max: 1.0, step: 0.02, testId: 'lighting-contact-shadow', format: (v) => `${Math.round(v * 100)}%` },
                  { key: 'shadowBias', label: 'Shadow Bias', min: -0.004, max: 0.0005, step: 0.0001, testId: 'lighting-shadow-bias', format: (v) => v.toFixed(4) },
                ];
                return (
                  <div
                    data-testid="stage-lighting-controls"
                    className="pt-2 border-t border-[#222732] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-medium text-[#d2d7e0] flex items-center gap-1.5">
                        <Lightbulb className="w-3.5 h-3.5 text-[#e59a38]" />
                        <span>Stage Lighting &amp; Shadow Softness</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1" role="group" aria-label="Shadow Map Resolution">
                          {([1024, 2048, 4096] as const).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              data-testid={`lighting-shadow-res-${sz}`}
                              onClick={() => setOv({ shadowMapSize: sz })}
                              className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded border transition-colors ${
                                cur.shadowMapSize === sz
                                  ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                                  : 'bg-[#171b24] text-[#98a2b3] border-[#282e3b] hover:text-white'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          data-testid="lighting-reset-overrides"
                          disabled={!hasOverrides}
                          onClick={() => onChangeLookDev({ lightingOverrides: undefined })}
                          className={`px-2 py-0.5 text-[10px] rounded border transition-colors ${
                            hasOverrides
                              ? 'bg-[#202633] text-[#f5b459] border-[#e59a38]/60 hover:bg-[#2a3242] cursor-pointer'
                              : 'bg-[#141820] text-[#5c6577] border-[#222732] cursor-not-allowed'
                          }`}
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-1.5">
                      {sliders.map((s) => {
                        const val = Number(cur[s.key] ?? 0);
                        return (
                          <label key={s.key} className="block space-y-0.5">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-[#98a2b3] truncate">{s.label}</span>
                              <span className="font-mono tabular-nums text-[#e6eaf0]">{s.format(val)}</span>
                            </div>
                            <input
                              type="range"
                              data-testid={s.testId}
                              min={s.min}
                              max={s.max}
                              step={s.step}
                              value={val}
                              onChange={(e) => setOv({ [s.key]: Number(e.target.value) })}
                              className="w-full h-1 bg-[#252c3a] rounded-lg appearance-none cursor-pointer accent-[#e59a38]"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Row 2: Cyclorama + Color Grade */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1.5 border-t border-[#222732]">
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-[#8d96a8]">Infinite Cyclorama Stage</div>
                  <div className="flex flex-wrap gap-1.5">
                    {CYCLORAMA_OPTIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onChangeLookDev({ cyclorama: c.id })}
                        className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
                          lookDev.cyclorama === c.id
                            ? 'bg-[#242b3a] text-white border-[#e59a38]'
                            : 'bg-[#171b24] text-[#b4bccb] border-[#282e3b] hover:text-white'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-[#8d96a8]">Photographic Color Grade</div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_GRADE_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onChangeLookDev({ colorGrade: g.id })}
                        className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
                          lookDev.colorGrade === g.id
                            ? 'bg-[#242b3a] text-white border-[#e59a38]'
                            : 'bg-[#171b24] text-[#b4bccb] border-[#282e3b] hover:text-white'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Row 3: 1-Click AOV Debug Strip */}
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-[#8d96a8]">AOV Debug Inspector Strip</div>
                <div className="flex flex-wrap gap-1.5">
                  {AOV_OPTIONS.map((aov) => (
                    <button
                      key={aov.id}
                      type="button"
                      onClick={() => onChangeLookDev({ aovMode: aov.id })}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
                        lookDev.aovMode === aov.id
                          ? 'bg-[#262d3d] text-[#f5b459] border-[#e59a38]'
                          : 'bg-[#161a22] text-[#aeb6c6] border-[#252b36] hover:text-white'
                      }`}
                    >
                      {aov.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 4: ContextRoot Inspection Overlays (Never Exported to GLB) */}
              <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-[#222732]">
                <button
                  type="button"
                  onClick={() => onChangeLookDev({ showColliders: !lookDev.showColliders })}
                  className={`px-2.5 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                    lookDev.showColliders
                      ? 'bg-[#152921] text-[#3dd68c] border-[#275c45]'
                      : 'bg-[#161a22] text-[#9ea7b8] border-[#262c38] hover:text-white'
                  }`}
                >
                  Collider Wireframe: {lookDev.showColliders ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLookDev({ showVrmAvatar: !lookDev.showVrmAvatar })}
                  className={`px-2.5 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                    lookDev.showVrmAvatar
                      ? 'bg-[#272013] text-[#f0b44c] border-[#59441e]'
                      : 'bg-[#161a22] text-[#9ea7b8] border-[#262c38] hover:text-white'
                  }`}
                >
                  1.70m .VRM Avatar: {lookDev.showVrmAvatar ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLookDev({ showVrmAnchors: !lookDev.showVrmAnchors })}
                  className={`px-2.5 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                    lookDev.showVrmAnchors
                      ? 'bg-[#272013] text-[#f0b44c] border-[#59441e]'
                      : 'bg-[#161a22] text-[#9ea7b8] border-[#262c38] hover:text-white'
                  }`}
                >
                  .VRM IK Anchors: {lookDev.showVrmAnchors ? 'On' : 'Off'}
                </button>

                <div className="flex items-center gap-1.5 ml-auto">
                  <label htmlFor="collider-strategy" className="text-[11px] text-[#8d96a8]">
                    Collider:
                  </label>
                  <select
                    id="collider-strategy"
                    value={recipe.colliderParams.strategy}
                    onChange={(e) => onChangeColliderStrategy(e.target.value as ColliderPrimitiveType)}
                    className="bg-[#0e1015] border border-[#282e3b] rounded px-2 py-1 text-xs text-[#eceef2] outline-none focus:border-[#e59a38]"
                  >
                    {COLLIDER_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 4: Universal Section Cutaway Plane (Works on Every Asset) */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#222732]">
                <button
                  type="button"
                  data-testid="global-cutaway-toggle"
                  onClick={() => onChangeLookDev({ cutawayEnabled: !lookDev.cutawayEnabled })}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    lookDev.cutawayEnabled
                      ? 'bg-[#7f1d1d]/80 text-[#fecaca] border-[#ef4444]'
                      : 'bg-[#161a22] text-[#9ea7b8] border-[#262c38] hover:text-white'
                  }`}
                >
                  <Scissors className="w-3 h-3" />
                  <span>Section Cutaway: {lookDev.cutawayEnabled ? 'On' : 'Off'}</span>
                </button>

                <div className="flex items-center gap-1" role="group" aria-label="Cutaway Axis">
                  {(['x', 'y', 'z'] as const).map((axis) => (
                    <button
                      key={axis}
                      type="button"
                      onClick={() => onChangeLookDev({ cutawayAxis: axis })}
                      className={`px-2 py-1 text-[11px] font-mono uppercase rounded border transition-colors ${
                        (lookDev.cutawayAxis ?? 'x') === axis
                          ? 'bg-[#2a2f3d] text-[#f5b459] border-[#e59a38]'
                          : 'bg-[#141820] text-[#8d96a8] border-[#252b36] hover:text-white'
                      }`}
                    >
                      {axis}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 flex-1 min-w-[160px] max-w-[280px]">
                  <label htmlFor="global-cutaway-offset" className="text-[11px] text-[#8d96a8] whitespace-nowrap">
                    Slice
                  </label>
                  <input
                    id="global-cutaway-offset"
                    type="range"
                    min={-0.95}
                    max={0.95}
                    step={0.01}
                    value={lookDev.cutawayOffset ?? 0}
                    onChange={(e) => onChangeLookDev({ cutawayOffset: parseFloat(e.target.value) })}
                    className="w-full accent-[#ef4444]"
                  />
                  <span className="text-[11px] font-mono text-[#aeb6c6] w-10 text-right tabular-nums">
                    {Math.round((lookDev.cutawayOffset ?? 0) * 100)}%
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'realities' && (() => {
            const activeReality = lookDev.spatialReality ?? 'studio';
            const activeEnclosure: SpatialEnclosureMode = lookDev.spatialEnclosure ?? 'none';
            const activeSpec = getSpatialRealitySpec(activeReality);
            const compatProfile = evaluateSpatialRealityProfile(recipe, sanityReport);
            const activeReadiness = activeSpec
              ? compatProfile.realities.find((r) => r.id === activeSpec.id) ?? compatProfile.realities[0]
              : null;
            const watchItems = compatProfile.realities.filter((r) => r.status === 'watch');

            return (
              <div className="space-y-2.5" data-testid="spatial-realities-panel">
                {/* Row 1: 9 Spatial Reality Styles Switcher (IDs 0–8 + Studio Baseline) */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-medium text-[#8d96a8]">
                      Elysium Spatial Realities (0–8)
                    </div>
                    <div className="text-[11px] text-[#8d96a8] tabular-nums">
                      <span className="text-[#3dd68c] font-medium">{compatProfile.optimalCount}/9 Optimal</span>
                      {watchItems.length > 0 && (
                        <>
                          <span className="mx-1.5 text-[#495264]" aria-hidden="true">·</span>
                          <span className="text-[#f0b44c]">{watchItems.length} Watch</span>
                        </>
                      )}
                      <span className="hidden md:inline mx-1.5 text-[#495264]" aria-hidden="true">·</span>
                      <span className="hidden md:inline text-[#788296]">
                        Visor Override → Smallest Nested Dome/Hex → Classic Elysium
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex flex-wrap gap-1.5"
                    role="group"
                    aria-label="Elysium Spatial Reality Styles"
                    data-testid="spatial-reality-switcher"
                  >
                    <button
                      type="button"
                      data-testid="spatial-reality-studio"
                      aria-pressed={activeReality === 'studio'}
                      onClick={() => onChangeLookDev({ spatialReality: 'studio', spatialEnclosure: 'none' })}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
                        activeReality === 'studio'
                          ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                          : 'bg-[#171b24] text-[#b4bccb] border-[#282e3b] hover:text-white'
                      }`}
                    >
                      Studio
                    </button>
                    {SPATIAL_REALITY_STYLES.map((style) => {
                      const active = activeReality === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          data-testid={`spatial-reality-${style.id}`}
                          aria-pressed={active}
                          title={`${style.name}: ${style.signatureLook}`}
                          onClick={() => onChangeLookDev({ spatialReality: style.id })}
                          className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap tabular-nums ${
                            active
                              ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                              : 'bg-[#171b24] text-[#b4bccb] border-[#282e3b] hover:text-white'
                          }`}
                        >
                          {style.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Row 2: Dome / WandaVision Hex Prism Enclosure Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#222732]">
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Spatial Boundary Enclosure">
                    <span className="text-[11px] font-medium text-[#8d96a8] mr-1">Enclosure:</span>
                    {(
                      [
                        { id: 'none', label: 'Open Stage' },
                        { id: 'sphere', label: 'SPHERE Dome' },
                        { id: 'hex_prism', label: 'HEX_PRISM Wall' },
                      ] as const
                    ).map((enc) => {
                      const active = activeEnclosure === enc.id;
                      return (
                        <button
                          key={enc.id}
                          type="button"
                          data-testid={`spatial-enclosure-${enc.id}`}
                          aria-pressed={active}
                          onClick={() => onChangeLookDev({ spatialEnclosure: enc.id })}
                          className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#242b3a] text-white border-[#e59a38]'
                              : 'bg-[#161a22] text-[#9ea7b8] border-[#262c38] hover:text-white'
                          }`}
                        >
                          {enc.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-[11px] text-[#788296] tabular-nums">
                    Up to 16 nested domes/hexes · ≤ 260m radius (1600m world)
                  </div>
                </div>

                {/* Row 3: Active Reality Signature Look & Live Asset Readiness Audit */}
                <div className="pt-1.5 border-t border-[#222732] space-y-1 text-xs">
                  {activeSpec && activeReadiness ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[#eceef2] font-medium">
                          ID {activeSpec.id} · {activeSpec.name}
                          <span className="mx-1.5 text-[#495264]" aria-hidden="true">/</span>
                          <span
                            className={
                              activeReadiness.status === 'optimal' ? 'text-[#3dd68c]' : 'text-[#f0b44c]'
                            }
                          >
                            {activeReadiness.status === 'optimal' ? 'Ready' : 'Watch'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-[#8d96a8] tabular-nums">
                          BrickColor: {compatProfile.recommendedBrickColor.name} · Outline:{' '}
                          {(compatProfile.shaderHints.toonOutlineThicknessM * 1000).toFixed(1)}mm · CRT Floor:{' '}
                          {Math.round(compatProfile.shaderHints.crtMinLuminanceFloor * 100)}%
                        </div>
                      </div>
                      <p className="text-[11px] text-[#aeb6c6] leading-snug">
                        {activeSpec.signatureLook}. {activeReadiness.note}
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[#eceef2] font-medium">
                          Studio Reference Baseline · Select Reality 0–8 to preview shaders, outlines &amp; stage
                        </div>
                        <div className="text-[11px] font-mono text-[#8d96a8] tabular-nums">
                          Roblox ABS: {compatProfile.recommendedBrickColor.name} ({compatProfile.recommendedBrickColor.hex})
                        </div>
                      </div>
                      <p className="text-[11px] text-[#98a2b3] leading-snug">
                        {watchItems.length === 0
                          ? 'This asset passes tonal, silhouette, and material contrast checks across all 9 Elysium Spatial Realities and embeds runtime shader hints into .GLB / .elysium.json exports.'
                          : `Watch notes (${watchItems.map((w) => w.name).join(', ')}): ${watchItems[0].note}`}
                      </p>
                    </>
                  )}
                </div>
              </div>
            );
          })()}

          {activeTab === 'physics' && (
            <div className="space-y-3">
              {/* Row 1: Live Physics Playground Testbed Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onDropTest}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#e59a38] text-[#111317] hover:bg-[#efaa4d] transition-colors whitespace-nowrap"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>Drop Test (1.8m)</span>
                </button>
                <button
                  type="button"
                  onClick={onTogglePokeMode}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    pokeMode
                      ? 'bg-[#262d3d] text-[#f5b459] border-[#e59a38]'
                      : 'bg-[#171b24] text-[#d5dce8] border-[#2a3140] hover:text-white'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>Raycast Poke: {pokeMode ? 'Active' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={onWindBlast}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#171b24] text-[#d5dce8] border border-[#2a3140] hover:border-[#3e4960] transition-colors whitespace-nowrap"
                >
                  <Wind className="w-3.5 h-3.5 text-[#7cc4e8]" />
                  <span>Wind Blast</span>
                </button>
                <button
                  type="button"
                  onClick={onResetPhysics}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#171b24] text-[#a5aec0] border border-[#282e3b] hover:text-white transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset Pose</span>
                </button>

                <div className="flex items-center gap-1.5 ml-auto">
                  {onCopyRobotSpec && (
                    <button
                      type="button"
                      data-testid="copy-robot-spec"
                      onClick={onCopyRobotSpec}
                      title="Copy deterministic MERAKI_ROBOT_ASSEMBLY_v1.0 JSON graph (sockets, VRM limits, simulation & patents)"
                      className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#132234] border border-[#284b70] text-[#7dd3fc] hover:border-[#38bdf8] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Robot JSON</span>
                    </button>
                  )}
                  {onDownloadRobotSpec && (
                    <button
                      type="button"
                      data-testid="download-robot-spec"
                      onClick={onDownloadRobotSpec}
                      title="Download MERAKI_ROBOT_ASSEMBLY_v1.0 JSON file"
                      className="p-1.5 rounded-md bg-[#132234] border border-[#284b70] text-[#7dd3fc] hover:border-[#38bdf8] hover:text-white transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {onExportFmu && (
                    <button
                      type="button"
                      data-testid="dock-export-fmu-button"
                      disabled={isExportingFmu}
                      onClick={onExportFmu}
                      title="Export active asset as FMI 3.0 + FMI-LS-WASM NeuralFMU (.fmu)"
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[#0b0d19] border border-[#d4af37]/70 text-[#f5e7ba] hover:border-[#0095ff] hover:text-white disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Cpu className="w-3.5 h-3.5 text-[#d4af37]" />
                      <span>Export .FMU (Neural Co-Sim)</span>
                    </button>
                  )}
                  {onOpenFmuInspector && (
                    <button
                      type="button"
                      data-testid="dock-open-fmu-inspector-button"
                      aria-pressed={fmuInspectorOpen}
                      onClick={onOpenFmuInspector}
                      title="Open Drop .FMU / Co-Sim Inspector (144 Hz live Gemmai ∞ NeuralFMU)"
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        fmuInspectorOpen
                          ? 'bg-[#0095ff] text-[#0b0d19] border-[#0095ff]'
                          : 'bg-[#0b0d19] border-[#0095ff]/60 text-[#66c2ff] hover:border-[#d4af37] hover:text-white'
                      }`}
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Drop .FMU / Co-Sim</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onAuditionFoley}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#1b202b] border border-[#2d3544] text-[#eceef2] hover:border-[#e59a38] transition-colors whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#e59a38]" />
                    <span>Audition Foley</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={muted ? 'Unmute foley audio' : 'Mute foley audio'}
                    className="p-1.5 rounded-md bg-[#171b24] border border-[#282e3b] text-[#aeb6c6] hover:text-white"
                  >
                    {muted ? <VolumeX className="w-3.5 h-3.5 text-[#f46b6b]" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Row 2: Foley Material Profile + Physics Sliders */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="space-y-1.5">
                  <div className="text-[11px] text-[#8d96a8]">Procedural Web Audio Foley Profile</div>
                  <div className="flex flex-wrap gap-1.5">
                    {FOLEY_OPTIONS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onChangeFoleyProfile(f.id)}
                        className={`px-2.5 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                          recipe.audioParams.profile === f.id
                            ? 'bg-[#242b3a] text-white border-[#e59a38]'
                            : 'bg-[#161a22] text-[#9ea7b8] border-[#262c38] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      { key: 'massKg', label: 'Mass', min: 0.5, max: 120, step: 0.5, unit: 'kg' },
                      { key: 'restitution', label: 'Bounce', min: 0.05, max: 0.8, step: 0.05, unit: '' },
                      { key: 'friction', label: 'Friction', min: 0.1, max: 0.95, step: 0.05, unit: '' },
                    ] as const
                  ).map((p) => (
                    <div key={p.key} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <label htmlFor={`phys-${p.key}`} className="text-[#a5aec0]">
                          {p.label}
                        </label>
                        <span className="font-mono-tabular text-[#eceef2]">
                          {recipe.physicsParams[p.key].toFixed(p.key === 'massKg' ? 1 : 2)}
                          {p.unit}
                        </span>
                      </div>
                      <input
                        id={`phys-${p.key}`}
                        type="range"
                        min={p.min}
                        max={p.max}
                        step={p.step}
                        value={recipe.physicsParams[p.key]}
                        onChange={(e) => onChangePhysicsField(p.key, parseFloat(e.target.value))}
                        className="forge-slider"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
