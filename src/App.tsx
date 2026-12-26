import { lazy, Suspense, type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { foleySynth } from './audio/foleySynth';
import {
  CaliperPoint3D,
  computeCaliperMeasurement,
} from './calibration/isoCalibration';
import {
  CoDesignerBar,
  DEFAULT_SYNC_GAME_URLS,
  SyncGamesState,
  SyncTargetId,
  SyncTargetStatus,
  SyncTargetUrls,
} from './components/CoDesignerBar';
import { ControlDock } from './components/ControlDock';
import {
  FmuCoSimInspectorDrawer,
  IncomingFmuPayload,
} from './components/FmuCoSimInspectorDrawer';
import { InteractiveAssetHud } from './components/InteractiveAssetHud';
import { IsoCalibrationPanel } from './components/IsoCalibrationPanel';
import {
  InspectorPanelTabId,
  LifespanGuidePanel,
} from './components/LifespanGuidePanel';
import { PartTeachingCallout } from './components/PartTeachingCallout';
import {
  EasyConditionPresetId,
  ProfessionStudioDock,
} from './components/ProfessionStudioDock';
import {
  PbrPreviewDataUrls,
  SpatialBubbleStatus,
  ViewportApi,
  ViewportCanvas,
} from './components/ViewportCanvas';
import {
  AttachedAssemblyChild,
  buildMachineAssemblyManifest,
  CompatibleMateCandidate,
  computeAttachedChildTransform,
  computeSimVisualEffects,
  findCompatibleMatesForAsset,
  SimVisualEffectsState,
} from './config/assemblyEngine';
import { getAssetLifespanProfile } from './config/consumableLifespans';
import {
  buildSpatialHandoffPayload,
  dispatchSpatialHandoffEvent,
  ElysiumInteractionContract,
  getElysiumInteractionContract,
  SpatialPlacementPose,
} from './config/elysiumInteraction';
import { getAssetRelationships } from './config/objectRelationships';
import { resolvePartSockets } from './config/partSockets';
import { getAssetPatentReference } from './config/patentReferences';
import { getAssetQuickTricks } from './config/quickTricks';
import { getPlantHorticultureProfile } from './config/plantGrowSim';
import {
  getAssetSimulationProfile,
  simulateAssetConditions,
} from './config/simulationData';
import { getProfessionProfile, ProfessionId, StudioUiMode } from './config/professions';
import {
  getDepartmentForProfession,
  LibraryDepartmentId,
  LibraryPrefsState,
  loadLibraryPrefs,
  recordRecentId,
  saveLibraryPrefs,
  toggleFavoriteId,
  togglePinnedAssetId,
} from './config/libraryPrefs';
import { InteractivePartMetadata } from './export/elysiumSchema';
import {
  createSyntheticFrictionResidualSafetensors,
  derivePhysicsParamsFromRecipe,
  packageGlbAndRecipeAsFmu,
  type FmuPhysicsPresetId,
} from './fmu';
import { AssetInteractiveOverlayState, HouseBuilderOverlaySnapshot } from './families/types';
import { HomeDepotSkuRecord } from './config/homeDepotSkuCatalog';
import {
  addBuilderRecipeToCart,
  addSkuToCart,
  formatProjectCartCsv,
  importHouseBomToCart,
  loadProjectCartFromStorage,
  ProjectCartLineItem,
  removeCartItem,
  saveProjectCartToStorage,
  updateCartItemQty,
} from './config/projectCart';
import { CUSTOM_PARAMETRIC_ASSETS, getCustomParametricAsset, getDefaultCustomAssetRecipe } from './customAssets';
import { B747_CAMERA_VIEWS } from './customAssets/aircraft/b747Math';
import {
  computePcbSpecs,
  PCB_FORM_FACTORS,
  PCB_SOLDER_MASKS,
} from './customAssets/electronics/pcbMath';
import {
  addScratchComponent,
  addScratchTrace,
  createBlankScratchLayout,
  createScratchTemplate,
  PcbScratchPartKind,
  PcbScratchTemplateId,
  removeScratchComponent,
  removeScratchTrace,
  rotateScratchComponent,
} from './customAssets/electronics/pcbScratch';

const ProceduralLibraryDrawer = lazy(() =>
  import('./components/ProceduralLibraryDrawer').then((m) => ({ default: m.ProceduralLibraryDrawer })),
);
const QuickJumpSpotlight = lazy(() =>
  import('./components/QuickJumpSpotlight').then((m) => ({ default: m.QuickJumpSpotlight })),
);
const EnginePortDrawer = lazy(() =>
  import('./components/EnginePortDrawer').then((m) => ({ default: m.EnginePortDrawer })),
);
import { clampFrameAspect } from './customAssets/photoFrames/framePhotoMath';
import { photoFrameStore } from './customAssets/photoFrames/photoFrameStore';
import { SavedKitBlueprint } from './export/threeCodegen';
import {
  AssetFamilyId,
  cloneRecipe,
  ColliderPrimitiveType,
  FAMILY_DEFINITIONS,
  FoleyProfileId,
  getDefaultRecipe,
  getFamilyDefinition,
  LookDevState,
  MATERIAL_PRESET_META,
  MaterialPresetId,
  PartSocket,
  ProceduralRecipe,
  SanityGateReport,
  SynthesizedColliderSet,
  VrmAnchor,
} from './types/recipe';
import { RendererCapabilityReport } from './xr/passiveXr';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function clampParam(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

const SYNC_GAME_URLS_STORAGE_KEY = 'meraki_sync_game_urls_v1';

function loadSyncGameUrls(): SyncTargetUrls {
  if (typeof window === 'undefined') return { ...DEFAULT_SYNC_GAME_URLS };
  try {
    const raw = window.localStorage.getItem(SYNC_GAME_URLS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SYNC_GAME_URLS };
    const parsed = JSON.parse(raw) as Partial<SyncTargetUrls>;
    const validHttp = (val: unknown, fallback: string) => {
      if (typeof val !== 'string' || !val.trim()) return fallback;
      try {
        const u = new URL(val.trim());
        return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : fallback;
      } catch {
        return fallback;
      }
    };
    return {
      elysium: validHttp(parsed.elysium, DEFAULT_SYNC_GAME_URLS.elysium),
      prism: validHttp(parsed.prism, DEFAULT_SYNC_GAME_URLS.prism),
    };
  } catch {
    return { ...DEFAULT_SYNC_GAME_URLS };
  }
}

function deriveStatusUrl(syncUrl: string): string {
  try {
    const u = new URL(syncUrl);
    if (u.pathname.endsWith('/sync')) {
      u.pathname = `${u.pathname.slice(0, -'/sync'.length)}/status`;
    }
    return u.toString();
  } catch {
    return syncUrl.replace(/\/sync(?:\?.*)?$/, '/status');
  }
}

function parseSyncPayloadToStatus(payload: Record<string, unknown>): SyncTargetStatus {
  const commitSha = typeof payload.commitSha === 'string' ? payload.commitSha : null;
  const shortSha =
    typeof payload.shortSha === 'string' && payload.shortSha
      ? payload.shortSha
      : commitSha
        ? commitSha.slice(0, 8)
        : null;
  const changedCount = Array.isArray(payload.changedFiles)
    ? payload.changedFiles.length
    : typeof payload.changedFiles === 'number'
      ? payload.changedFiles
      : 0;
  const webGpuHazardCount = Array.isArray(payload.webGpuHazards)
    ? payload.webGpuHazards.length
    : typeof payload.webGpuHazards === 'number'
      ? payload.webGpuHazards
      : 0;
  const forbiddenImportCount = Array.isArray(payload.forbiddenImports)
    ? payload.forbiddenImports.length
    : typeof payload.forbiddenImports === 'number'
      ? payload.forbiddenImports
      : 0;
  return {
    state: 'synced',
    commitSha,
    shortSha,
    assetCount: typeof payload.assetCount === 'number' ? payload.assetCount : 0,
    changedCount,
    webGpuHazardCount,
    forbiddenImportCount,
    pullStatus: typeof payload.pullStatus === 'string' ? payload.pullStatus : undefined,
    syncedAt: typeof payload.syncedAt === 'string' ? payload.syncedAt : new Date().toISOString(),
    error: null,
  };
}

export default function App() {
  const [recipe, setRecipe] = useState<ProceduralRecipe>(() => getDefaultCustomAssetRecipe('maker_prusa_mk4s_v1'));
  const [lookDev, setLookDev] = useState<LookDevState>({
    cyclorama: 'dark_broadcast',
    lightingPreset: 'cinematic_3point',
    spatialReality: 'studio',
    spatialEnclosure: 'none',
    colorGrade: 'agx',
    aovMode: 'beauty',
    showColliders: false,
    showVrmAvatar: false,
    showVrmAnchors: false,
    showPartSockets: false,
    cutawayEnabled: false,
    cutawayAxis: 'x',
    cutawayOffset: 0,
    vrmWalkMode: false,
    firstPersonWalkMode: false,
    showAedPadsOnVrm: false,
    showIsoCalibration: false,
    showIsoClearanceGate: false,
    calibrationUnit: 'mm',
    vrmStatureM: 1.7,
  });

  const [professionId, setProfessionId] = useState<ProfessionId>('pro_forge');
  const [uiMode, setUiMode] = useState<StudioUiMode>('pro');
  const [dockCollapsed, setDockCollapsed] = useState(true);
  const [benchTest, setBenchTest] = useState(false);
  const [libraryDrawerOpen, setLibraryDrawerOpen] = useState(false);
  const [libraryOpenDepartment, setLibraryOpenDepartment] = useState<LibraryDepartmentId | null>(null);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [libraryPrefs, setLibraryPrefs] = useState<LibraryPrefsState>(() => loadLibraryPrefs());
  const [portDrawerOpen, setPortDrawerOpen] = useState(false);
  const [fmuInspectorOpen, setFmuInspectorOpen] = useState(false);
  const [isExportingFmu, setIsExportingFmu] = useState(false);
  const [incomingFmuPayload, setIncomingFmuPayload] = useState<IncomingFmuPayload | null>(null);
  const [lastExportedFmu, setLastExportedFmu] = useState<{
    bytes: Uint8Array;
    filename: string;
    packagingMs: number;
    dof: number;
  } | null>(null);
  const [windowFmuDragOver, setWindowFmuDragOver] = useState(false);
  const fmuSeqRef = useRef<number>(1);
  const fmuBannerTimerRef = useRef<number>(0);
  const activeProfession = getProfessionProfile(professionId);
  const [pokeMode, setPokeMode] = useState(true);
  const [muted, setMuted] = useState(false);
  const [vrActive, setVrActive] = useState(false);
  const [capabilities, setCapabilities] = useState<RendererCapabilityReport | null>(null);
  const [sanityReport, setSanityReport] = useState<SanityGateReport | null>(null);
  const [activeColliders, setActiveColliders] = useState<SynthesizedColliderSet | null>(null);
  const [activeVrmAnchors, setActiveVrmAnchors] = useState<VrmAnchor[]>([]);
  const [activePartSockets, setActivePartSockets] = useState<PartSocket[]>([]);
  const [pbrPreviews, setPbrPreviews] = useState<PbrPreviewDataUrls | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [coDesignError, setCoDesignError] = useState<string | null>(null);
  const [syncGameUrls, setSyncGameUrls] = useState<SyncTargetUrls>(() => loadSyncGameUrls());
  const [isSyncingGames, setIsSyncingGames] = useState(false);
  const [syncGamesState, setSyncGamesState] = useState<SyncGamesState>({
    elysium: { state: 'idle' },
    prism: { state: 'idle' },
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [interactiveState, setInteractiveState] = useState<AssetInteractiveOverlayState | null>(null);
  const [inspectedPart, setInspectedPart] = useState<InteractivePartMetadata | null>(null);
  const [lifespanGuideOpen, setLifespanGuideOpen] = useState(false);
  const [isoCalibrationOpen, setIsoCalibrationOpen] = useState(false);
  const [caliperArmed, setCaliperArmed] = useState(false);
  const [caliperPointA, setCaliperPointA] = useState<CaliperPoint3D | null>(null);
  const [caliperPointB, setCaliperPointB] = useState<CaliperPoint3D | null>(null);
  const [inspectorRequestedTab, setInspectorRequestedTab] = useState<{
    tab: InspectorPanelTabId;
    seq: number;
  } | null>(null);
  const [attachedChildren, setAttachedChildren] = useState<AttachedAssemblyChild[]>([]);
  const [projectCart, setProjectCart] = useState<ProjectCartLineItem[]>(() =>
    loadProjectCartFromStorage(),
  );
  const [lotPlaceCandidate, setLotPlaceCandidate] = useState<{
    label: string;
    assetId: string;
    customRecipe?: ProceduralRecipe;
    skuNumber?: string;
    priceUsd?: number;
    lotYawDeg: number;
  } | null>(null);
  const [simFxEnabled, setSimFxEnabled] = useState(true);
  const [simVisualFx, setSimVisualFx] = useState<SimVisualEffectsState | null>(null);
  const [easyConditionPreset, setEasyConditionPreset] = useState<EasyConditionPresetId>('fresh');
  const [isGrowTimelapseRunning, setIsGrowTimelapseRunning] = useState(false);
  const growTimelapseTimerRef = useRef<number | null>(null);
  const [isEmbeddedHost] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return new URLSearchParams(window.location.search).get('embed') === 'elysium';
    } catch {
      return false;
    }
  });
  const [spatialPlaceArmed, setSpatialPlaceArmed] = useState(false);
  const [spatialStatus, setSpatialStatus] = useState<SpatialBubbleStatus>({
    phase: 'idle',
    positionM: [0, 0, 0],
    yawDeg: 0,
    surfaceLabel: 'Spatial Bubble Floor',
    placedCount: 0,
  });
  const [kitBlueprints, setKitBlueprints] = useState<SavedKitBlueprint[]>(() => {
    try {
      const raw = window.localStorage.getItem('meraki_engine_kit_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return (parsed as SavedKitBlueprint[]).filter(
        (bp) =>
          bp &&
          typeof bp === 'object' &&
          bp.recipe &&
          typeof bp.recipe.name === 'string' &&
          bp.recipe.geometryParams &&
          bp.recipe.colliderParams &&
          bp.recipe.materialParams &&
          bp.recipe.constructionTiers,
      );
    } catch {
      return [];
    }
  });

  const viewportApiRef = useRef<ViewportApi | null>(null);
  const toastTimerRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('meraki_engine_kit_v1', JSON.stringify(kitBlueprints));
    } catch {
      // Ignore storage quota restrictions
    }
  }, [kitBlueprints]);

  useEffect(() => {
    saveLibraryPrefs(libraryPrefs);
  }, [libraryPrefs]);

  useEffect(() => {
    saveProjectCartToStorage(projectCart);
  }, [projectCart]);

  const handleToggleFavorite = useCallback((entryId: string) => {
    setLibraryPrefs((prev) => ({
      ...prev,
      favoriteIds: toggleFavoriteId(prev.favoriteIds, entryId),
    }));
  }, []);

  const handleTogglePinAsset = useCallback(
    (assetId: string, label: string) => {
      setLibraryPrefs((prev) => {
        const wasPinned = prev.pinnedAssetIds.includes(assetId);
        showToast(wasPinned ? `Unpinned "${label}" from bench` : `Pinned "${label}" to bottom bench`);
        return {
          ...prev,
          pinnedAssetIds: togglePinnedAssetId(prev.pinnedAssetIds, assetId),
        };
      });
    },
    [showToast],
  );

  const handleRecordRecent = useCallback((entryId: string) => {
    setLibraryPrefs((prev) => ({
      ...prev,
      recentIds: recordRecentId(prev.recentIds, entryId),
    }));
  }, []);

  // Keyboard shortcuts: 'H' toggles Cinema / Zen Mode; '/' or 'K' opens Quick-Jump Spotlight; 'Escape' closes open drawers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPortDrawerOpen(false);
        setFmuInspectorOpen(false);
        setQuickJumpOpen(false);
        setLibraryDrawerOpen(false);
        setInspectedPart(null);
        setLifespanGuideOpen(false);
        setIsoCalibrationOpen(false);
        setCaliperArmed(false);
        setSpatialPlaceArmed(false);
        viewportApiRef.current?.exitSpatialBubble();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((v) => !v);
      } else if (e.key === 'k' || e.key === 'K' || e.key === '/') {
        e.preventDefault();
        setPortDrawerOpen(false);
        setQuickJumpOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleAuditUpdate = useCallback(
    (
      report: SanityGateReport,
      colliders: SynthesizedColliderSet,
      previews: PbrPreviewDataUrls,
      groundedVrmAnchors?: VrmAnchor[],
      groundedPartSockets?: PartSocket[],
    ) => {
      setSanityReport(report);
      setActiveColliders(colliders);
      setPbrPreviews(previews);
      if (groundedVrmAnchors) setActiveVrmAnchors(groundedVrmAnchors);
      if (groundedPartSockets) setActivePartSockets(groundedPartSockets);
    },
    [],
  );

  const handleSaveToKit = useCallback(
    (customName?: string) => {
      const cloned = cloneRecipe(recipe);
      if (customName) cloned.name = customName;
      const boundsLabel = sanityReport
        ? `${sanityReport.boundsM.w.toFixed(2)}×${sanityReport.boundsM.h.toFixed(2)}×${sanityReport.boundsM.d.toFixed(2)}m`
        : '—';
      const entry: SavedKitBlueprint = {
        id: `bp_${Date.now()}_${cloned.seed}`,
        savedAtIso: new Date().toISOString(),
        recipe: cloned,
        colliders: activeColliders,
        boundsLabel,
        triangles: sanityReport?.triangles ?? 0,
        sanityOverall: sanityReport?.overall ?? 'PASS',
      };
      setKitBlueprints((prev) => [entry, ...prev]);
      showToast(`Saved "${cloned.name}" to Three.js Engine Kit`);
    },
    [recipe, sanityReport, activeColliders, showToast],
  );

  const handleLoadFromKit = useCallback(
    (bp: SavedKitBlueprint) => {
      setRecipe(cloneRecipe(bp.recipe));
      showToast(`Loaded "${bp.recipe.name}" from Engine Kit`);
    },
    [showToast],
  );

  const handleDeleteFromKit = useCallback((id: string) => {
    setKitBlueprints((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const handleViewportApiReady = useCallback((api: ViewportApi) => {
    viewportApiRef.current = api;
  }, []);

  const handleSelectFamily = useCallback((familyId: AssetFamilyId) => {
    if (familyId === 'custom_asset') {
      setRecipe(getDefaultCustomAssetRecipe());
      return;
    }
    setRecipe(getDefaultRecipe(familyId));
  }, []);

  const applyUploadedFrameAspect = useCallback((next: ProceduralRecipe): ProceduralRecipe => {
    if (
      next.family === 'custom_asset' &&
      next.customAssetId?.startsWith('frame_') &&
      next.customAssetId !== 'frame_collage_triptych'
    ) {
      const st = photoFrameStore.getState();
      const slot0 = photoFrameStore.getSlot(0);
      if (slot0.fileName && st.fitMode === 'auto_frame') {
        const eff = photoFrameStore.getEffectiveDimensions(0);
        const autoAspect = Number(clampFrameAspect(eff.effectiveW / eff.effectiveH).toFixed(2));
        return {
          ...next,
          geometryParams: { ...next.geometryParams, photoAspect: autoAspect },
        };
      }
    }
    return next;
  }, []);

  const handleSelectCustomAsset = useCallback(
    (assetId: string) => {
      setRecipe(applyUploadedFrameAspect(getDefaultCustomAssetRecipe(assetId)));
      handleRecordRecent(`custom:${assetId}`);
    },
    [applyUploadedFrameAspect, handleRecordRecent],
  );

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      setRecipe((prev) => {
        if (prev.family === 'custom_asset') {
          const customDef = getCustomParametricAsset(prev.customAssetId);
          const found = customDef.presets.find((p) => p.id === presetId);
          return found ? applyUploadedFrameAspect(cloneRecipe(found.recipe)) : prev;
        }
        const def = getFamilyDefinition(prev.family);
        const found = def.presets.find((p) => p.id === presetId);
        return found ? cloneRecipe(found.recipe) : prev;
      });
    },
    [applyUploadedFrameAspect],
  );

  const handleChangeSeed = useCallback((seed: number) => {
    setRecipe((prev) => ({ ...prev, seed }));
  }, []);

  const handleRandomizeSeed = useCallback(() => {
    setRecipe((prev) => {
      // Deterministic avalanche step from current seed so reseeding is repeatable
      const next = ((Math.imul(prev.seed ^ 0x9e3779b9, 1664525) + 1013904223) >>> 0) % 89999 + 1000;
      return { ...prev, seed: next };
    });
  }, []);

  const stopGrowTimelapse = useCallback(() => {
    if (growTimelapseTimerRef.current !== null) {
      window.clearInterval(growTimelapseTimerRef.current);
      growTimelapseTimerRef.current = null;
    }
    setIsGrowTimelapseRunning(false);
  }, []);

  useEffect(() => {
    return () => {
      if (growTimelapseTimerRef.current !== null) {
        window.clearInterval(growTimelapseTimerRef.current);
      }
      window.clearTimeout(fmuBannerTimerRef.current);
    };
  }, []);

  useEffect(() => {
    stopGrowTimelapse();
    setInspectedPart(null);
  }, [recipe.customAssetId, recipe.family, stopGrowTimelapse]);

  const handleInteractiveDispatch = useCallback(
    (action: string, payload?: string) => {
      if (action === 'set_growth_stage') {
        stopGrowTimelapse();
        const nextStage = Math.max(0, Math.min(1, Number(payload ?? 1)));
        setRecipe((prev) => ({
          ...prev,
          geometryParams: { ...prev.geometryParams, growthStage: Number(nextStage.toFixed(2)) },
        }));
        return;
      }
      if (action === 'toggle_soil_cutaway') {
        setRecipe((prev) => {
          const curr = prev.geometryParams.soilCutaway ?? 0.75;
          const next = curr >= 0.35 ? 0 : 0.75;
          return {
            ...prev,
            geometryParams: { ...prev.geometryParams, soilCutaway: next },
          };
        });
        return;
      }
      if (action === 'toggle_grow_timelapse') {
        if (growTimelapseTimerRef.current !== null) {
          stopGrowTimelapse();
          return;
        }
        setIsGrowTimelapseRunning(true);
        setRecipe((prev) => ({
          ...prev,
          geometryParams: { ...prev.geometryParams, growthStage: 0.05 },
        }));
        growTimelapseTimerRef.current = window.setInterval(() => {
          setRecipe((prev) => {
            const curr = prev.geometryParams.growthStage ?? 0;
            const next = Math.min(1, Number((curr + 0.08).toFixed(2)));
            if (next >= 1) {
              if (growTimelapseTimerRef.current !== null) {
                window.clearInterval(growTimelapseTimerRef.current);
                growTimelapseTimerRef.current = null;
              }
              setIsGrowTimelapseRunning(false);
            }
            return {
              ...prev,
              geometryParams: { ...prev.geometryParams, growthStage: next },
            };
          });
        }, 320);
        return;
      }
      if (action === 'seat_toggle_recline') {
        setRecipe((prev) => {
          const next = (prev.geometryParams.recline01 ?? 0) < 0.5 ? 1.0 : 0.0;
          return { ...prev, geometryParams: { ...prev.geometryParams, recline01: next } };
        });
        return;
      }
      if (action === 'seat_spin_swivel') {
        setRecipe((prev) => {
          const next = ((prev.geometryParams.swivelDeg ?? 0) + 45) % 360;
          return { ...prev, geometryParams: { ...prev.geometryParams, swivelDeg: next } };
        });
        return;
      }
      if (action === 'seat_toggle_height') {
        setRecipe((prev) => {
          const next = (prev.geometryParams.height01 ?? 0.45) < 0.5 ? 1.0 : 0.1;
          return { ...prev, geometryParams: { ...prev.geometryParams, height01: next } };
        });
        return;
      }
      if (action === 'seat_toggle_bed_mode') {
        setRecipe((prev) => {
          const next = (prev.geometryParams.bedMode01 ?? 0) < 0.5 ? 1.0 : 0.0;
          return { ...prev, geometryParams: { ...prev.geometryParams, bedMode01: next } };
        });
        return;
      }
      if (action === 'seat_toggle_rock') {
        setRecipe((prev) => {
          const next = (prev.geometryParams.rockDeg ?? 0) <= 0 ? 11 : -10;
          return { ...prev, geometryParams: { ...prev.geometryParams, rockDeg: next } };
        });
        return;
      }
      if (action === 'seat_reset_pose') {
        setRecipe((prev) => ({
          ...prev,
          geometryParams: {
            ...prev.geometryParams,
            recline01: 0,
            height01: 0.45,
            swivelDeg: 0,
            bedMode01: 0,
            rockDeg: 0,
          },
        }));
        return;
      }
      if (action === 'table_toggle_action') {
        setRecipe((prev) => {
          const curr = prev.geometryParams.action01 ?? 0;
          const next = curr >= 0.45 ? 0.04 : 0.96;
          return { ...prev, geometryParams: { ...prev.geometryParams, action01: next } };
        });
        return;
      }
      if (action === 'frame_rotate_90') {
        viewportApiRef.current?.dispatchInteractiveAction(action, payload);
        const st = photoFrameStore.getState();
        if (st.fitMode === 'auto_frame' && recipe.customAssetId !== 'frame_collage_triptych') {
          const eff = photoFrameStore.getEffectiveDimensions(st.activeSlot);
          const nextAspect = Number(clampFrameAspect(eff.effectiveW / eff.effectiveH).toFixed(2));
          setRecipe((prev) => ({
            ...prev,
            geometryParams: { ...prev.geometryParams, photoAspect: nextAspect },
          }));
        }
        return;
      }
      if (action === 'frame_set_fit' && payload === 'auto_frame') {
        viewportApiRef.current?.dispatchInteractiveAction(action, payload);
        if (recipe.customAssetId !== 'frame_collage_triptych') {
          const eff = photoFrameStore.getEffectiveDimensions(photoFrameStore.getState().activeSlot);
          const nextAspect = Number(clampFrameAspect(eff.effectiveW / eff.effectiveH).toFixed(2));
          setRecipe((prev) => ({
            ...prev,
            geometryParams: { ...prev.geometryParams, photoAspect: nextAspect },
          }));
        }
        return;
      }
      if (action.startsWith('b747_view_')) {
        const viewId = action.replace('b747_view_', '');
        const camView = B747_CAMERA_VIEWS.find((v) => v.id === viewId);
        if (camView) {
          viewportApiRef.current?.focusCamera(camView.pos, camView.target);
        }
        viewportApiRef.current?.dispatchInteractiveAction(action, payload);
        return;
      }

      // Life-Saving & Emergency Response Kit actions — keep 3D hinges, HUD checklist, and bottom-dock sliders in 100% lockstep
      if (action === 'emg_aed_toggle_vrm_pads') {
        setLookDev((prev) => {
          const nextPads = !prev.showAedPadsOnVrm;
          showToast(
            nextPads
              ? '1.70m VRM AED Pad Placement ON — click Upper-Right Sternum or Lower-Left Apex pads in 3D'
              : '1.70m VRM AED Pad Placement hidden',
          );
          return nextPads
            ? { ...prev, showVrmAvatar: true, showAedPadsOnVrm: true }
            : { ...prev, showAedPadsOnVrm: false };
        });
        return;
      }
      if (action === 'emg_aed_toggle_cabinet') {
        setRecipe((prev) => {
          const nextOpen = (prev.geometryParams.cabinetOpen01 ?? 0) > 0.5 ? 0 : 1;
          showToast(nextOpen > 0.5 ? 'Cabinet door swung open — strobe triggered' : 'Cabinet door closed');
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              cabinetOpen01: nextOpen,
              ...(nextOpen === 0 ? { lidOpen01: 0, padsDeployed01: 0, rhythmStage: 0 } : {}),
            },
          };
        });
        return;
      }
      if (action === 'emg_aed_toggle_lid') {
        setRecipe((prev) => {
          const nextLid = (prev.geometryParams.lidOpen01 ?? 0) > 0.5 ? 0 : 1;
          showToast(nextLid > 0.5 ? 'AED lid opened — self-test & voice prompts active' : 'AED lid closed');
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              cabinetOpen01: nextLid > 0.5 ? 1 : prev.geometryParams.cabinetOpen01 ?? 0,
              lidOpen01: nextLid,
              ...(nextLid === 0 ? { padsDeployed01: 0, rhythmStage: 0 } : {}),
            },
          };
        });
        return;
      }
      if (action === 'emg_aed_toggle_pads') {
        setRecipe((prev) => {
          const nextPads = (prev.geometryParams.padsDeployed01 ?? 0) > 0.4 ? 0 : 1;
          const curStage = Math.round(prev.geometryParams.rhythmStage ?? 0);
          if (nextPads > 0.5) {
            setLookDev((ld) => ({ ...ld, showVrmAvatar: true, showAedPadsOnVrm: true }));
            showToast('Sternum & Apex electrode pads deployed onto 1.70m VRM torso — analyzing ECG');
          } else {
            showToast('Electrode pads stowed in pre-connected pouch');
          }
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              cabinetOpen01: 1,
              lidOpen01: 1,
              padsDeployed01: nextPads,
              rhythmStage: nextPads > 0.5 ? Math.max(1, curStage) : 0,
            },
          };
        });
        return;
      }
      if (action === 'emg_aed_advance_stage') {
        setRecipe((prev) => {
          const curStage = Math.round(prev.geometryParams.rhythmStage ?? 0);
          const nextStage = (curStage + 1) % 4;
          const stageMsg =
            nextStage === 1
              ? 'ANALYZING HEART RHYTHM — Do not touch patient'
              : nextStage === 2
                ? 'SHOCK ADVISED — Charging capacitor to 200J · Stand clear!'
                : nextStage === 3
                  ? 'Biphasic shock delivered — Resume 30:2 CPR compressions (100–120/min)'
                  : 'AED returned to standby readiness';
          showToast(stageMsg);
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              cabinetOpen01: 1,
              lidOpen01: 1,
              padsDeployed01: nextStage >= 1 ? 1 : prev.geometryParams.padsDeployed01 ?? 0,
              rhythmStage: nextStage,
            },
          };
        });
        return;
      }
      if (action === 'emg_pass_pull_pin') {
        setRecipe((prev) => {
          const nextPin = (prev.geometryParams.pinPulled01 ?? 0) > 0.6 ? 0 : 1;
          showToast(
            nextPin > 0.5
              ? 'P — Safety pin pulled & tamper seal broken (valve unlocked)'
              : 'Safety pin reinserted — valve lever locked',
          );
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              pinPulled01: nextPin,
              ...(nextPin === 0 ? { leverSqueeze01: 0, sweepAngleDeg: 0 } : {}),
            },
          };
        });
        return;
      }
      if (action === 'emg_pass_aim_hose') {
        setRecipe((prev) => {
          const nextAim = (prev.geometryParams.hoseAim01 ?? 0.35) > 0.5 ? 0.15 : 0.92;
          showToast(
            nextAim > 0.5
              ? 'A — EPDM hose & horn aimed low at base of fuel source'
              : 'Hose returned to retention clip',
          );
          return {
            ...prev,
            geometryParams: { ...prev.geometryParams, hoseAim01: nextAim },
          };
        });
        return;
      }
      if (action === 'emg_pass_squeeze_lever') {
        if ((recipe.geometryParams.pinPulled01 ?? 0) <= 0.6) {
          viewportApiRef.current?.dispatchInteractiveAction(action, payload);
          return;
        }
        setRecipe((prev) => {
          const nextSq = (prev.geometryParams.leverSqueeze01 ?? 0) > 0.35 ? 0 : 1;
          showToast(
            nextSq > 0.35
              ? 'S — Upper discharge lever depressed · monoammonium phosphate flowing up siphon tube'
              : 'Valve lever released — discharge stopped',
          );
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              hoseAim01: nextSq > 0.35 ? Math.max(0.88, prev.geometryParams.hoseAim01 ?? 0.35) : prev.geometryParams.hoseAim01 ?? 0.35,
              leverSqueeze01: nextSq,
            },
          };
        });
        return;
      }
      if (action === 'emg_pass_toggle_sweep') {
        const ready = (recipe.geometryParams.pinPulled01 ?? 0) > 0.6 && (recipe.geometryParams.leverSqueeze01 ?? 0) > 0.35;
        if (!ready) {
          setRecipe((prev) => ({
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              pinPulled01: 1,
              hoseAim01: Math.max(0.92, prev.geometryParams.hoseAim01 ?? 0.35),
              leverSqueeze01: 1,
              sweepAngleDeg: 18,
            },
          }));
          window.setTimeout(() => {
            viewportApiRef.current?.dispatchInteractiveAction('emg_pass_toggle_sweep');
          }, 35);
          return;
        }
        viewportApiRef.current?.dispatchInteractiveAction(action, payload);
        return;
      }
      if (action === 'emg_trauma_cinch_strap') {
        setRecipe((prev) => {
          const nextCinch = (prev.geometryParams.strapCinch01 ?? 0.55) > 0.7 ? 0.25 : 1;
          showToast(
            nextCinch > 0.7
              ? '1 — Tourniquet strap routed through friction buckle & pulled snug'
              : 'Tourniquet strap slackened for repositioning',
          );
          return {
            ...prev,
            geometryParams: { ...prev.geometryParams, strapCinch01: nextCinch },
          };
        });
        return;
      }
      if (action === 'emg_trauma_twist_windlass') {
        setRecipe((prev) => {
          const nextWind = (prev.geometryParams.windlassTurns01 ?? 0) > 0.6 ? 0 : 1;
          showToast(
            nextWind > 0.6
              ? '2 — Aluminum windlass twisted 540° tightening internal circumferential tether'
              : 'Windlass rod untwisted',
          );
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              strapCinch01: 1,
              windlassTurns01: nextWind,
              ...(nextWind === 0 ? { clipLocked01: 0 } : {}),
            },
          };
        });
        return;
      }
      if (action === 'emg_trauma_lock_clip') {
        setRecipe((prev) => {
          const nextLock = (prev.geometryParams.clipLocked01 ?? 0) > 0.6 ? 0 : 1;
          showToast(
            nextLock > 0.6
              ? '3 — Windlass captured in C-clips & TIME strap secured across horns'
              : 'TIME strap opened for windlass check',
          );
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              strapCinch01: 1,
              windlassTurns01: 1,
              clipLocked01: nextLock,
            },
          };
        });
        return;
      }
      if (action === 'emg_trauma_pull_cap') {
        setRecipe((prev) => {
          const nextCap = (prev.geometryParams.safetyCapOff01 ?? 0) > 0.6 ? 0 : 1;
          showToast(
            nextCap > 0.6
              ? 'A — Blue safety release cap pulled straight off (collet unlocked)'
              : 'Trainer reset: blue safety cap seated & spring re-cocked',
          );
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              safetyCapOff01: nextCap,
              ...(nextCap === 0 ? { tipPressed01: 0 } : {}),
            },
          };
        });
        return;
      }
      if (action === 'emg_trauma_press_thigh') {
        if ((recipe.geometryParams.safetyCapOff01 ?? 0) <= 0.6) {
          viewportApiRef.current?.dispatchInteractiveAction(action, payload);
          return;
        }
        setRecipe((prev) => {
          const nextPress = (prev.geometryParams.tipPressed01 ?? 0) > 0.6 ? 0 : 1;
          showToast(
            nextPress > 0.6
              ? 'B — Orange shroud pressed 90° to outer thigh · drive spring clicked (hold 3–10 s)'
              : 'Trainer shroud extended & spring re-engaged',
          );
          return {
            ...prev,
            geometryParams: { ...prev.geometryParams, tipPressed01: nextPress },
          };
        });
        return;
      }
      if (action === 'emg_escape_slice_belt') {
        setRecipe((prev) => {
          const nextCut = (prev.geometryParams.beltCut01 ?? 0) > 0.5 ? 0 : 1;
          showToast(
            nextCut > 0.5
              ? '1 — Seatbelt webbing pulled diagonally through 45° recessed 440C cutter throat'
              : 'Seatbelt webbing test strip reset under tension',
          );
          return {
            ...prev,
            geometryParams: { ...prev.geometryParams, beltCut01: nextCut },
          };
        });
        return;
      }
      if (action === 'emg_escape_fire_punch') {
        setRecipe((prev) => {
          const nextPunch = (prev.geometryParams.punchCycle01 ?? 0) > 0.5 ? 0 : 1;
          showToast(
            nextPunch > 0.5
              ? '2 — Spring punch tripped at corner of tempered side window · tensile core diced'
              : 'Tempered side-glass test coupon reset',
          );
          return {
            ...prev,
            geometryParams: { ...prev.geometryParams, punchCycle01: nextPunch },
          };
        });
        return;
      }

      if (action === 'pcb_toggle_power') {
        setRecipe((prev) => {
          const nextPower = (prev.geometryParams.powerOn ?? 1) >= 0.5 ? 0 : 1;
          const specs = computePcbSpecs(prev.geometryParams, prev.seed);
          foleySynth.playUiTone(nextPower ? 920 : 540, 0.06, 'triangle', 0.12);
          showToast(
            nextPower
              ? `Bench PSU energized (${specs.form.nominalVinV.toFixed(1)}V rail UP · Power-On Self-Test PASS)`
              : 'Bench PSU cut OFF · Rails discharged to 0.00V',
          );
          return {
            ...prev,
            geometryParams: { ...prev.geometryParams, powerOn: nextPower },
          };
        });
        return;
      }
      if (action === 'pcb_toggle_load') {
        setRecipe((prev) => {
          const curLoad = prev.geometryParams.stressLoad ?? 0.25;
          const nextLoad = curLoad >= 0.7 ? 0.22 : 0.96;
          const specs = computePcbSpecs(prev.geometryParams, prev.seed);
          foleySynth.playUiTone(nextLoad > 0.7 ? 1080 : 680, 0.06, 'triangle', 0.12);
          showToast(
            nextLoad > 0.7
              ? `Stress Benchmark ON (96% load · Peak ${specs.form.peakWatts}W TDP)`
              : 'Returned to Idle compute load (22%)',
          );
          return {
            ...prev,
            geometryParams: {
              ...prev.geometryParams,
              powerOn: 1,
              stressLoad: nextLoad,
            },
          };
        });
        return;
      }
      if (action === 'pcb_toggle_heatsink') {
        setRecipe((prev) => {
          const nextHs = (prev.geometryParams.heatsinkEnabled ?? 1) >= 0.5 ? 0 : 1;
          const nextGeom = { ...prev.geometryParams, heatsinkEnabled: nextHs };
          const specs = computePcbSpecs(nextGeom, prev.seed);
          foleySynth.playUiTone(nextHs ? 760 : 480, 0.06, 'triangle', 0.12);
          showToast(
            nextHs
              ? 'Anodized finned heatsink seated on silicon die'
              : 'Heatsink detached — bare silicon die exposed (watch live Tj temp!)',
          );
          return {
            ...prev,
            geometryParams: nextGeom,
            physicsParams: { ...prev.physicsParams, massKg: specs.massKg },
          };
        });
        return;
      }
      if (action === 'pcb_toggle_explode_layers') {
        setRecipe((prev) => {
          const isOpen = (prev.constructionTiers.explodeM ?? 0) > 0.01;
          const nextExplode = isOpen ? 0 : 0.28;
          foleySynth.playUiTone(640, 0.06, 'triangle', 0.11);
          showToast(
            isOpen
              ? 'PCB multi-layer copper stackup reassembled'
              : 'Exploded internal copper GND, Power & Signal planes + FR-4 prepreg cores',
          );
          return {
            ...prev,
            constructionTiers: {
              ...prev.constructionTiers,
              explodeM: nextExplode,
            },
          };
        });
        return;
      }
      if (action === 'pcb_set_mask' && payload !== undefined) {
        const maskIdx = Math.max(0, Math.min(5, Math.round(Number(payload) || 0)));
        const maskSpec = PCB_SOLDER_MASKS[maskIdx] ?? PCB_SOLDER_MASKS[0];
        setRecipe((prev) => ({
          ...prev,
          geometryParams: {
            ...prev.geometryParams,
            solderMask: maskIdx,
          },
          materialParams: {
            ...prev.materialParams,
            baseColor: maskSpec.hex,
            roughness: maskSpec.roughness,
            clearcoat: maskSpec.clearcoat,
          },
        }));
        return;
      }
      if (action === 'pcb_toggle_scratch') {
        setRecipe((prev) => {
          const nextOn = (prev.geometryParams.scratchMode ?? 0) < 0.5 ? 1 : 0;
          foleySynth.playUiTone(nextOn ? 880 : 560, 0.06, 'triangle', 0.11);
          showToast(
            nextOn
              ? 'Scratch PCB Designer open — drop parts & route copper traces from scratch!'
              : 'Returned to parametric reference PCB board',
          );
          return {
            ...prev,
            presetId: nextOn ? 'scratch_custom' : prev.presetId,
            name: nextOn ? 'Custom Scratch PCB' : prev.name,
            geometryParams: {
              ...prev.geometryParams,
              scratchMode: nextOn,
            },
            pcbScratch: prev.pcbScratch ?? createBlankScratchLayout(),
          };
        });
        return;
      }
      if (action === 'pcb_scratch_load_template' && payload) {
        const tplId = payload as PcbScratchTemplateId;
        setRecipe((prev) => ({
          ...prev,
          presetId: `scratch_${tplId}`,
          geometryParams: { ...prev.geometryParams, scratchMode: 1 },
          pcbScratch: createScratchTemplate(tplId),
        }));
        foleySynth.playUiTone(760, 0.06, 'triangle', 0.11);
        showToast(
          tplId === 'blank'
            ? 'Loaded blank FR-4 board — ready to build from scratch'
            : tplId === 'led_blinker'
              ? 'Loaded LED Blinker scratch starter'
              : 'Loaded Sensor Node scratch starter',
        );
        return;
      }
      if (action === 'pcb_scratch_clear') {
        setRecipe((prev) => ({
          ...prev,
          geometryParams: { ...prev.geometryParams, scratchMode: 1 },
          pcbScratch: createBlankScratchLayout(),
        }));
        foleySynth.playUiTone(480, 0.06, 'triangle', 0.1);
        showToast('Cleared scratch board to bare FR-4');
        return;
      }
      if (action === 'pcb_scratch_add_part' && payload) {
        try {
          const parsed = JSON.parse(payload) as {
            kind: PcbScratchPartKind;
            xNorm: number;
            zNorm: number;
            rotDeg?: 0 | 90 | 180 | 270;
          };
          setRecipe((prev) => ({
            ...prev,
            geometryParams: { ...prev.geometryParams, scratchMode: 1 },
            pcbScratch: addScratchComponent(
              prev.pcbScratch ?? createBlankScratchLayout(),
              parsed.kind,
              parsed.xNorm,
              parsed.zNorm,
              parsed.rotDeg ?? 0,
            ),
          }));
          foleySynth.playUiTone(960, 0.04, 'sine', 0.1);
        } catch {
          // ignore malformed payload
        }
        return;
      }
      if (action === 'pcb_scratch_remove_part' && payload) {
        setRecipe((prev) => ({
          ...prev,
          pcbScratch: removeScratchComponent(prev.pcbScratch ?? createBlankScratchLayout(), payload),
        }));
        foleySynth.playUiTone(460, 0.04, 'triangle', 0.09);
        return;
      }
      if (action === 'pcb_scratch_rotate_part' && payload) {
        setRecipe((prev) => ({
          ...prev,
          pcbScratch: rotateScratchComponent(prev.pcbScratch ?? createBlankScratchLayout(), payload),
        }));
        foleySynth.playUiTone(720, 0.04, 'sine', 0.09);
        return;
      }
      if (action === 'pcb_scratch_add_trace' && payload) {
        try {
          const parsed = JSON.parse(payload) as {
            fromId: string;
            toId: string;
            layer?: 'top' | 'bottom';
          };
          setRecipe((prev) => ({
            ...prev,
            pcbScratch: addScratchTrace(
              prev.pcbScratch ?? createBlankScratchLayout(),
              parsed.fromId,
              parsed.toId,
              parsed.layer ?? 'top',
            ),
          }));
          foleySynth.playUiTone(1040, 0.04, 'sine', 0.09);
        } catch {
          // ignore malformed payload
        }
        return;
      }
      if (action === 'pcb_scratch_remove_trace' && payload) {
        setRecipe((prev) => ({
          ...prev,
          pcbScratch: removeScratchTrace(prev.pcbScratch ?? createBlankScratchLayout(), payload),
        }));
        foleySynth.playUiTone(440, 0.04, 'triangle', 0.09);
        return;
      }

      viewportApiRef.current?.dispatchInteractiveAction(action, payload);
    },
    [stopGrowTimelapse, recipe.customAssetId, recipe.geometryParams, showToast],
  );

  const handleUploadFramePhoto = useCallback(
    async (file: File, slotIndex: number) => {
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.onerror = () => reject(new Error('Failed to read uploaded image'));
          reader.readAsDataURL(file);
        });
        const decoded = await photoFrameStore.loadUploadedDataUrl(dataUrl, file.name, slotIndex);
        const st = photoFrameStore.getState();
        const isSingleFrame = recipe.customAssetId !== 'frame_collage_triptych';
        const autoAspect = Number(clampFrameAspect(decoded.width / decoded.height).toFixed(2));
        if (st.fitMode === 'auto_frame' && isSingleFrame) {
          setRecipe((prev) => {
            const currentAspect = prev.geometryParams.photoAspect ?? 0.8;
            if (Math.abs(currentAspect - autoAspect) < 0.005) {
              viewportApiRef.current?.dispatchInteractiveAction('frame_refresh_texture');
              return prev;
            }
            return {
              ...prev,
              geometryParams: { ...prev.geometryParams, photoAspect: autoAspect },
            };
          });
        } else {
          viewportApiRef.current?.dispatchInteractiveAction('frame_refresh_texture');
        }
        const orient =
          decoded.width > decoded.height * 1.07
            ? 'Landscape'
            : decoded.height > decoded.width * 1.07
              ? 'Portrait'
              : 'Square';
        showToast(
          `Framed "${file.name}" (${decoded.width}×${decoded.height} · Auto-sized ${orient})`,
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not load image file');
      }
    },
    [recipe.customAssetId, showToast],
  );

  const handleChangeGeometryParam = useCallback((key: string, value: number) => {
    if (key === 'growthStage') stopGrowTimelapse();
    setRecipe((prev) => {
      if (prev.customAssetId === 'pcb_board_maker_v1') {
        let nextGeom: Record<string, number> = { ...prev.geometryParams, [key]: value };
        if (key === 'formFactor') {
          const formIdx = Math.max(0, Math.min(PCB_FORM_FACTORS.length - 1, Math.round(value)));
          const formSpec = PCB_FORM_FACTORS[formIdx];
          nextGeom = {
            ...nextGeom,
            formFactor: formIdx,
            boardWidthMm: formSpec.widthMm,
            boardLengthMm: formSpec.lengthMm,
            boardThicknessMm: formSpec.defaultThicknessMm,
            layerCount: formSpec.defaultLayers,
            heatsinkEnabled: formSpec.id === 'mcu_dev' || formSpec.id === 'm2_nvme' ? 0 : 1,
          };
        }
        const specs = computePcbSpecs(nextGeom, prev.seed);
        const clearPreset = key === 'formFactor' || key === 'solderMask';
        return {
          ...prev,
          presetId: clearPreset ? 'custom' : prev.presetId,
          name:
            key === 'formFactor' || key === 'solderMask' || key === 'layerCount'
              ? `${specs.form.shortLabel} · ${specs.copperLayers}L ${specs.mask.shortLabel}`
              : prev.name,
          geometryParams: nextGeom,
          constructionTiers: {
            ...prev.constructionTiers,
            wallThicknessM: specs.thicknessM,
          },
          materialParams:
            key === 'solderMask'
              ? {
                  ...prev.materialParams,
                  baseColor: specs.mask.hex,
                  roughness: specs.mask.roughness,
                  clearcoat: specs.mask.clearcoat,
                }
              : prev.materialParams,
          physicsParams: {
            ...prev.physicsParams,
            massKg: specs.massKg,
          },
        };
      }
      return {
        ...prev,
        geometryParams: { ...prev.geometryParams, [key]: value },
      };
    });
  }, [stopGrowTimelapse]);

  const handleDialAngleChange = useCallback((deg: number) => {
    setRecipe((prev) => {
      if (prev.family !== 'cad_hard_surface') return prev;
      return {
        ...prev,
        geometryParams: { ...prev.geometryParams, dialAngle: deg },
      };
    });
  }, []);

  const handleChangeExplodeM = useCallback((explodeM: number) => {
    setRecipe((prev) => ({
      ...prev,
      constructionTiers: { ...prev.constructionTiers, explodeM },
    }));
  }, []);

  const handleChangeMaterialPreset = useCallback((preset: MaterialPresetId) => {
    const meta = MATERIAL_PRESET_META[preset];
    setRecipe((prev) => ({
      ...prev,
      materialParams: {
        ...prev.materialParams,
        ...meta.defaults,
        preset,
      },
      audioParams: {
        ...prev.audioParams,
        profile: meta.defaultFoley,
      },
    }));
  }, []);

  const handleChangeMaterialField = useCallback(
    <K extends keyof ProceduralRecipe['materialParams']>(
      field: K,
      value: ProceduralRecipe['materialParams'][K],
    ) => {
      setRecipe((prev) => ({
        ...prev,
        materialParams: { ...prev.materialParams, [field]: value },
      }));
    },
    [],
  );

  const handleChangeColliderStrategy = useCallback((strategy: ColliderPrimitiveType) => {
    setRecipe((prev) => ({
      ...prev,
      colliderParams: { ...prev.colliderParams, strategy },
    }));
  }, []);

  const handleChangeLookDev = useCallback((patch: Partial<LookDevState>) => {
    setLookDev((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangePhysicsField = useCallback(
    <K extends keyof ProceduralRecipe['physicsParams']>(
      field: K,
      value: ProceduralRecipe['physicsParams'][K],
    ) => {
      setRecipe((prev) => ({
        ...prev,
        physicsParams: { ...prev.physicsParams, [field]: value },
      }));
    },
    [],
  );

  const handleChangeFoleyProfile = useCallback((profile: FoleyProfileId) => {
    setRecipe((prev) => ({
      ...prev,
      audioParams: { ...prev.audioParams, profile },
    }));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      foleySynth.muted = next;
      return next;
    });
  }, []);

  const handleCoDesignSubmit = useCallback(
    async (prompt: string, imageFile: File | null) => {
      setIsSynthesizing(true);
      setCoDesignError(null);
      try {
        let imageBase64: string | undefined;
        let imageMimeType: string | undefined;
        if (imageFile) {
          imageBase64 = await fileToBase64(imageFile);
          imageMimeType = imageFile.type || 'image/jpeg';
        }

        const resp = await fetch('/api/codesign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            imageBase64,
            imageMimeType,
            currentFamily: recipe.family,
          }),
        });

        const payload = (await resp.json()) as { error?: string; mutation?: Record<string, unknown> };
        if (!resp.ok || !payload.mutation) {
          throw new Error(payload.error || 'Co-Designer synthesis failed.');
        }

        const mut = payload.mutation;
        const targetFamily = (mut.family as AssetFamilyId) || recipe.family;
        const base = getDefaultRecipe(targetFamily);
        const famDef = getFamilyDefinition(targetFamily);

        const nextGeom = { ...base.geometryParams };
        const overrides = (mut.geometryOverrides as Record<string, number> | undefined) ?? {};
        for (const slider of famDef.sliders) {
          if (typeof overrides[slider.key] === 'number' && Number.isFinite(overrides[slider.key])) {
            nextGeom[slider.key] = clampParam(overrides[slider.key], slider.min, slider.max);
          }
        }

        const matPreset = (mut.materialPreset as MaterialPresetId) || base.materialParams.preset;
        const nextRecipe: ProceduralRecipe = {
          ...base,
          name: typeof mut.name === 'string' && mut.name.trim() ? mut.name.trim() : base.name,
          seed: typeof mut.seed === 'number' && mut.seed > 0 ? Math.round(mut.seed) : base.seed,
          geometryParams: nextGeom,
          constructionTiers: {
            ...base.constructionTiers,
            explodeM:
              typeof mut.explodeM === 'number' ? clampParam(mut.explodeM, 0, 0.3) : base.constructionTiers.explodeM,
          },
          materialParams: {
            ...base.materialParams,
            ...(MATERIAL_PRESET_META[matPreset]?.defaults ?? {}),
            preset: matPreset,
            baseColor: typeof mut.baseColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(mut.baseColor)
              ? mut.baseColor
              : base.materialParams.baseColor,
            accentColor: typeof mut.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(mut.accentColor)
              ? mut.accentColor
              : base.materialParams.accentColor,
            roughness:
              typeof mut.roughness === 'number' ? clampParam(mut.roughness, 0.04, 0.96) : base.materialParams.roughness,
            metalness:
              typeof mut.metalness === 'number' ? clampParam(mut.metalness, 0, 1) : base.materialParams.metalness,
            wear: typeof mut.wear === 'number' ? clampParam(mut.wear, 0, 1) : base.materialParams.wear,
            emissiveIntensity:
              typeof mut.emissiveIntensity === 'number'
                ? clampParam(mut.emissiveIntensity, 0, 2)
                : base.materialParams.emissiveIntensity,
          },
          physicsParams: {
            ...base.physicsParams,
            massKg: typeof mut.massKg === 'number' ? clampParam(mut.massKg, 0.5, 200) : base.physicsParams.massKg,
            restitution:
              typeof mut.restitution === 'number'
                ? clampParam(mut.restitution, 0.05, 0.8)
                : base.physicsParams.restitution,
          },
          audioParams: {
            ...base.audioParams,
            profile: (mut.foleyProfile as FoleyProfileId) || base.audioParams.profile,
          },
        };

        setRecipe(nextRecipe);
        showToast(typeof mut.designNote === 'string' ? mut.designNote : `Synthesized ${nextRecipe.name}`);
      } catch (err) {
        setCoDesignError(err instanceof Error ? err.message : 'Unable to reach Co-Designer API.');
      } finally {
        setIsSynthesizing(false);
      }
    },
    [recipe.family, showToast],
  );

  const handleExportElysium = useCallback(async () => {
    if (!viewportApiRef.current) return;
    try {
      const res = await viewportApiRef.current.exportElysiumBundle();
      showToast(
        `Exported ELYSIUM Multi-LOD ${res.baseFilename}_elysium_lods.glb (${res.lodSummary}) + .elysium.json`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ELYSIUM Multi-LOD export failed');
    }
  }, [showToast]);

  const handleExportGlb = useCallback(async () => {
    if (!viewportApiRef.current) return;
    try {
      const res = await viewportApiRef.current.exportGlbBundle();
      showToast(
        `Exported ${res.baseFilename}.glb (${(res.glbBytes / 1024).toFixed(1)} KB) + .meraki.json sidecar`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'GLB export failed');
    }
  }, [showToast]);

  const handleExportAtlas = useCallback(async () => {
    if (!viewportApiRef.current) return;
    try {
      const filename = await viewportApiRef.current.exportPbrAtlas();
      showToast(`Exported 4-Panel ∞ PBR Atlas: ${filename}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PBR Atlas export failed');
    }
  }, [showToast]);

  const handleExportPdf = useCallback(async () => {
    if (!viewportApiRef.current) return;
    try {
      const res = await viewportApiRef.current.exportEngineeringPdf();
      showToast(
        `Exported ${res.filename} (${res.pageCount} pages, ${(res.byteLength / 1024).toFixed(1)} KB)`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Engineering PDF export failed');
    }
  }, [showToast]);

  const handleBuildCurrentAssetFmu = useCallback(
    async (options: {
      preset?: FmuPhysicsPresetId;
      useSyntheticResidual?: boolean;
      download?: boolean;
    }) => {
      if (!viewportApiRef.current) {
        throw new Error('3D Studio Viewport not ready for FMU export');
      }
      const glbBytes = await viewportApiRef.current.captureCleanGlbBytes();
      const derived = derivePhysicsParamsFromRecipe(recipe, options.preset);
      const neuralResidualBytes = options.useSyntheticResidual
        ? createSyntheticFrictionResidualSafetensors(derived.dof, 1.15, 0.55)
        : undefined;
      const summary = packageGlbAndRecipeAsFmu(glbBytes, recipe, {
        preset: options.preset,
        neuralResidualBytes,
        download: options.download ?? false,
      });
      return {
        bytes: summary.result.fmuBytes,
        filename: summary.result.filename,
        packagingMs: summary.result.packagingMs,
        dof: summary.dof,
      };
    },
    [recipe],
  );

  const handleExportFmu = useCallback(async () => {
    if (isExportingFmu) return;
    setIsExportingFmu(true);
    try {
      const built = await handleBuildCurrentAssetFmu({ download: true });
      setLastExportedFmu(built);
      window.clearTimeout(fmuBannerTimerRef.current);
      fmuBannerTimerRef.current = window.setTimeout(() => setLastExportedFmu(null), 10_000);
      showToast(
        `Exported ${built.filename} (${(built.bytes.byteLength / 1024).toFixed(1)} KB · ${built.dof}-DOF · ${built.packagingMs.toFixed(1)} ms)`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'FMU export failed');
    } finally {
      setIsExportingFmu(false);
    }
  }, [handleBuildCurrentAssetFmu, isExportingFmu, showToast]);

  const handleOpenFmuInspector = useCallback(() => {
    setPortDrawerOpen(false);
    setQuickJumpOpen(false);
    setFmuInspectorOpen((v) => !v);
  }, []);

  const handleInspectLastExportedFmu = useCallback(() => {
    if (!lastExportedFmu) return;
    setPortDrawerOpen(false);
    setQuickJumpOpen(false);
    fmuSeqRef.current += 1;
    setIncomingFmuPayload({
      bytes: lastExportedFmu.bytes,
      filename: lastExportedFmu.filename,
      seq: fmuSeqRef.current,
    });
    setFmuInspectorOpen(true);
    setLastExportedFmu(null);
  }, [lastExportedFmu]);

  const handleWindowDragOver = useCallback(
    (e: DragEvent<HTMLElement>) => {
      const items = e.dataTransfer?.items;
      const files = e.dataTransfer?.files;
      let mayBeFile = false;
      if (files && files.length > 0) {
        mayBeFile = Array.from(files).some((f) => f.name.toLowerCase().endsWith('.fmu'));
      } else if (items && items.length > 0) {
        mayBeFile = Array.from(items).some((it) => it.kind === 'file');
      }
      if (mayBeFile) {
        e.preventDefault();
        if (!fmuInspectorOpen) {
          setWindowFmuDragOver(true);
        }
      }
    },
    [fmuInspectorOpen],
  );

  const handleWindowDragLeave = useCallback((e: DragEvent<HTMLElement>) => {
    if (e.currentTarget === e.target) {
      setWindowFmuDragOver(false);
    }
  }, []);

  const handleWindowDrop = useCallback(
    async (e: DragEvent<HTMLElement>) => {
      setWindowFmuDragOver(false);
      const file = e.dataTransfer?.files?.[0];
      if (!file || !file.name.toLowerCase().endsWith('.fmu')) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        const buf = await file.arrayBuffer();
        fmuSeqRef.current += 1;
        setPortDrawerOpen(false);
        setQuickJumpOpen(false);
        setIncomingFmuPayload({
          bytes: new Uint8Array(buf),
          filename: file.name,
          seq: fmuSeqRef.current,
        });
        setFmuInspectorOpen(true);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not read dropped .fmu archive');
      }
    },
    [showToast],
  );

  const handleSaveSyncGameUrls = useCallback(
    (nextUrls: SyncTargetUrls) => {
      setSyncGameUrls(nextUrls);
      try {
        window.localStorage.setItem(SYNC_GAME_URLS_STORAGE_KEY, JSON.stringify(nextUrls));
      } catch {
        // Ignore storage quota restrictions
      }
      showToast('Saved custom ELYSIUM & PRISM sync URLs');
    },
    [showToast],
  );

  const handleResetSyncGameUrls = useCallback(() => {
    const defaults = { ...DEFAULT_SYNC_GAME_URLS };
    setSyncGameUrls(defaults);
    try {
      window.localStorage.removeItem(SYNC_GAME_URLS_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions
    }
    showToast('Restored default local sync URLs (:5199 & :3000)');
  }, [showToast]);

  const handleProbeSyncStatus = useCallback(async () => {
    const probeOne = async (id: SyncTargetId, syncUrl: string) => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      try {
        const resp = await fetch(deriveStatusUrl(syncUrl), {
          method: 'GET',
          mode: 'cors',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!resp.ok) {
          setSyncGamesState((prev) =>
            prev[id].state === 'syncing'
              ? prev
              : { ...prev, [id]: { state: 'error', error: `HTTP ${resp.status}` } },
          );
          return;
        }
        const payload = (await resp.json()) as Record<string, unknown>;
        if (payload.synced === true) {
          const parsed = parseSyncPayloadToStatus(payload);
          setSyncGamesState((prev) =>
            prev[id].state === 'syncing' ? prev : { ...prev, [id]: parsed },
          );
        } else {
          setSyncGamesState((prev) =>
            prev[id].state === 'syncing' ? prev : { ...prev, [id]: { state: 'idle' } },
          );
        }
      } catch {
        setSyncGamesState((prev) =>
          prev[id].state === 'syncing' ? prev : { ...prev, [id]: { state: 'offline' } },
        );
      } finally {
        window.clearTimeout(timer);
      }
    };

    await Promise.all([
      probeOne('elysium', syncGameUrls.elysium),
      probeOne('prism', syncGameUrls.prism),
    ]);
  }, [syncGameUrls.elysium, syncGameUrls.prism]);

  const handleSyncGames = useCallback(async () => {
    if (isSyncingGames) return;
    setIsSyncingGames(true);
    setSyncGamesState((prev) => ({
      elysium: { ...prev.elysium, state: 'syncing', error: null },
      prism: { ...prev.prism, state: 'syncing', error: null },
    }));

    const syncOne = async (id: SyncTargetId, url: string): Promise<SyncTargetStatus> => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 35_000);
      try {
        const resp = await fetch(url, {
          method: 'POST',
          mode: 'cors',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        let payload: Record<string, unknown> = {};
        try {
          payload = (await resp.json()) as Record<string, unknown>;
        } catch {
          payload = {};
        }
        if (!resp.ok || payload.ok !== true) {
          const errStatus: SyncTargetStatus = {
            state: 'error',
            error:
              typeof payload.error === 'string' && payload.error
                ? payload.error
                : `Sync failed (HTTP ${resp.status})`,
          };
          setSyncGamesState((prev) => ({ ...prev, [id]: errStatus }));
          return errStatus;
        }
        const okStatus = parseSyncPayloadToStatus(payload);
        setSyncGamesState((prev) => ({ ...prev, [id]: okStatus }));
        return okStatus;
      } catch (err) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const offlineStatus: SyncTargetStatus = {
          state: isAbort ? 'error' : 'offline',
          error: isAbort ? 'Sync request timed out' : null,
        };
        setSyncGamesState((prev) => ({ ...prev, [id]: offlineStatus }));
        return offlineStatus;
      } finally {
        window.clearTimeout(timer);
      }
    };

    try {
      const [elysiumRes, prismRes] = await Promise.all([
        syncOne('elysium', syncGameUrls.elysium),
        syncOne('prism', syncGameUrls.prism),
      ]);
      const fmt = (label: string, st: SyncTargetStatus) =>
        st.state === 'synced'
          ? `${label} ✓ (${st.shortSha ?? 'ok'})`
          : st.state === 'offline'
            ? `${label} Offline`
            : `${label} Error`;
      showToast(`Sync Games: ${fmt('ELYSIUM', elysiumRes)} · ${fmt('PRISM', prismRes)}`);
    } finally {
      setIsSyncingGames(false);
    }
  }, [isSyncingGames, syncGameUrls.elysium, syncGameUrls.prism, showToast]);

  const handleToggleVr = useCallback(async () => {
    if (!viewportApiRef.current) return;
    const res = await viewportApiRef.current.toggleVr();
    setVrActive((prev) => (res.mode === 'immersive-vr' ? true : !prev));
    showToast(res.message);
  }, [showToast]);

  const handleSelectProfession = useCallback(
    (nextId: ProfessionId) => {
      const profile = getProfessionProfile(nextId);
      setProfessionId(nextId);
      setUiMode(profile.defaultUiMode);
      setInspectedPart(null);
      setLookDev((prev) => ({
        ...prev,
        cyclorama: profile.defaultCyclorama,
        colorGrade: profile.defaultColorGrade,
        showVrmAvatar: profile.defaultShowVrmAvatar,
        vrmWalkMode: false,
        cutawayEnabled: false,
      }));
      setBenchTest(profile.defaultShowBenchSpin);
      if (nextId !== 'pro_forge' && profile.featuredAssets.length > 0) {
        const firstId = profile.featuredAssets[0].assetId;
        if (getCustomParametricAsset(firstId)) {
          setRecipe(applyUploadedFrameAspect(getDefaultCustomAssetRecipe(firstId)));
        }
      }
      showToast(`Switched to ${profile.label} workspace`);
    },
    [applyUploadedFrameAspect, showToast],
  );

  const activeCustomCategory =
    recipe.family === 'custom_asset' && recipe.customAssetId
      ? getCustomParametricAsset(recipe.customAssetId)?.category
      : undefined;
  const activeLifespanProfile = getAssetLifespanProfile(recipe, activeCustomCategory);
  const activeSimProfile = getAssetSimulationProfile(recipe, activeCustomCategory);
  const activePlantProfile = getPlantHorticultureProfile(recipe, activeCustomCategory);
  const activeInteractionContract = getElysiumInteractionContract(
    recipe,
    activeSimProfile,
    activeCustomCategory,
  );
  const hasGrowthStageParam = typeof recipe.geometryParams.growthStage === 'number';
  const activeAssetKey =
    recipe.family === 'custom_asset'
      ? `custom:${recipe.customAssetId ?? 'default'}`
      : `family:${recipe.family}`;

  // Clear snapped child attachments, caliper points, and live condition overrides cleanly whenever switching host asset
  useEffect(() => {
    setAttachedChildren([]);
    setSimVisualFx(null);
    setEasyConditionPreset('fresh');
    setCaliperPointA(null);
    setCaliperPointB(null);
    setCaliperArmed(false);
  }, [activeAssetKey]);

  const handleToggleIsoCalibration = useCallback(() => {
    setIsoCalibrationOpen((prev) => {
      const next = !prev;
      if (next) {
        setInspectedPart(null);
        setLifespanGuideOpen(false);
        setLookDev((ld) => ({ ...ld, showIsoCalibration: true }));
      } else {
        setCaliperArmed(false);
      }
      return next;
    });
  }, []);

  const handleCaliperPointPick = useCallback(
    (pt: CaliperPoint3D) => {
      if (!caliperPointA || (caliperPointA && caliperPointB)) {
        setCaliperPointA(pt);
        setCaliperPointB(null);
        showToast(`Caliper Point A locked (${pt.label}) — click Point B`);
      } else {
        setCaliperPointB(pt);
        const meas = computeCaliperMeasurement(caliperPointA, pt);
        showToast(`Measured ${meas.distanceMm.toFixed(1)} mm (±${meas.iso2768ToleranceMm} mm ISO 2768-m)`);
      }
    },
    [caliperPointA, caliperPointB, showToast],
  );

  const handleApplyCaliperSpan = useCallback(
    (pointA: CaliperPoint3D, pointB: CaliperPoint3D) => {
      setCaliperPointA(pointA);
      setCaliperPointB(pointB);
      setCaliperArmed(false);
      setLookDev((ld) => ({ ...ld, showIsoCalibration: true }));
    },
    [],
  );

  const handleClearCaliper = useCallback(() => {
    setCaliperPointA(null);
    setCaliperPointB(null);
    setCaliperArmed(false);
  }, []);

  const compatibleMates = useMemo(
    () => findCompatibleMatesForAsset(recipe, activePartSockets, attachedChildren),
    [recipe, activePartSockets, attachedChildren],
  );

  const handleSnapMate = useCallback(
    (candidate: CompatibleMateCandidate) => {
      const hostSocket =
        activePartSockets.find((s) => s.id === candidate.hostSocketId) ?? activePartSockets[0];
      if (!hostSocket) {
        showToast('Host asset has no active snap socket');
        return;
      }
      const childRecipe = getDefaultCustomAssetRecipe(candidate.targetId);
      const childSockets = resolvePartSockets(childRecipe);
      const childSocket =
        childSockets.find((s) => s.id === candidate.childSocketId) ?? childSockets[0];
      if (!childSocket) {
        showToast(`Could not resolve mating socket on ${candidate.targetLabel}`);
        return;
      }

      const xform = computeAttachedChildTransform(
        hostSocket,
        childSocket,
        recipe.constructionTiers.explodeM ?? 0,
      );
      const attachmentId = `${candidate.hostSocketId}__${candidate.targetId}`;
      const nextChild: AttachedAssemblyChild = {
        attachmentId,
        childAssetId: candidate.targetId,
        childLabel: candidate.targetLabel,
        hostSocketId: hostSocket.id,
        hostSocketName: candidate.hostSocketName,
        childSocketId: childSocket.id,
        childSocketName: candidate.childSocketName,
        socketTypeId: candidate.socketTypeId,
        protocol: candidate.protocol,
        seed: childRecipe.seed,
        positionM: xform.position,
        quaternion: xform.quaternion,
        axis: xform.axis,
        distanceErrorM: xform.distanceErrorM,
        compatible: xform.compatible,
        summary: candidate.summary,
      };

      setAttachedChildren((prev) => {
        const filtered = prev.filter((item) => item.attachmentId !== attachmentId);
        return [...filtered, nextChild];
      });
      showToast(`Snapped "${candidate.targetLabel}" → ${candidate.hostSocketName}`);
    },
    [activePartSockets, recipe.constructionTiers.explodeM, showToast],
  );

  const handleDetachMate = useCallback(
    (attachmentId: string) => {
      setAttachedChildren((prev) => {
        const target = prev.find((item) => item.attachmentId === attachmentId);
        if (target) {
          showToast(`Detached "${target.childLabel}"`);
        }
        return prev.filter((item) => item.attachmentId !== attachmentId);
      });
    },
    [showToast],
  );

  const handleClearAttachedMates = useCallback(() => {
    setAttachedChildren([]);
    showToast('Cleared snapped 3D attachments');
  }, [showToast]);

  const handlePartSocketClick = useCallback(
    (socket: PartSocket) => {
      const exactForSocket = compatibleMates.filter((c) => c.hostSocketId === socket.id);
      let pick: CompatibleMateCandidate | undefined =
        exactForSocket.find((c) => c.alreadyAttachedCount === 0) ?? exactForSocket[0];

      if (!pick && socket.connectsToId) {
        const def = CUSTOM_PARAMETRIC_ASSETS.find((a) => a.id === socket.connectsToId);
        if (def) {
          const childRecipe = getDefaultCustomAssetRecipe(def.id);
          const childSockets = resolvePartSockets(childRecipe);
          const cs =
            childSockets.find((s) => s.socketId === socket.socketId) ?? childSockets[0];
          if (cs) {
            pick = {
              targetId: def.id,
              targetLabel: def.shortLabel ?? def.name,
              hostSocketId: socket.id,
              hostSocketName: socket.label ?? socket.id,
              childSocketId: cs.id,
              childSocketName: cs.label ?? cs.id,
              socketTypeId: socket.socketId,
              protocol: socket.protocol ?? socket.socketId,
              summary: `Mates directly to ${socket.label ?? socket.id}`,
              relation: 'accepts_part',
              exactSocketMatch: true,
              alreadyAttachedCount: 0,
            };
          }
        }
      }

      if (!pick && compatibleMates.length > 0) {
        const sameType = compatibleMates.find((c) => c.socketTypeId === socket.socketId);
        if (sameType) {
          pick = {
            ...sameType,
            hostSocketId: socket.id,
            hostSocketName: socket.label ?? socket.id,
          };
        }
      }

      if (pick) {
        handleSnapMate(pick);
      } else {
        showToast(`Socket "${socket.label ?? socket.id}" ready — open Assembly Bay to pick a mate`);
      }
    },
    [compatibleMates, handleSnapMate, showToast],
  );

  const handleArmLotPlacement = useCallback(
    (candidate: {
      label: string;
      assetId: string;
      customRecipe?: ProceduralRecipe;
      skuNumber?: string;
      priceUsd?: number;
    }) => {
      setSpatialPlaceArmed(false);
      setCaliperArmed(false);
      setLotPlaceCandidate({
        ...candidate,
        lotYawDeg: 0,
      });
      showToast(`Lot Grid armed for "${candidate.label}" — click anywhere on the 0.50m floor grid`);
    },
    [showToast],
  );

  const handleLotGridPlace = useCallback(
    (posM: [number, number, number]) => {
      if (!lotPlaceCandidate) return;
      const baseRecipe =
        lotPlaceCandidate.customRecipe ?? getDefaultCustomAssetRecipe(lotPlaceCandidate.assetId);
      const yawRad = (lotPlaceCandidate.lotYawDeg * Math.PI) / 180;
      const qy = Number(Math.sin(yawRad * 0.5).toFixed(4));
      const qw = Number(Math.cos(yawRad * 0.5).toFixed(4));
      const attachmentId = `lot_${posM[0].toFixed(2)}_${posM[2].toFixed(2)}_${lotPlaceCandidate.assetId}`;
      const nextItem: AttachedAssemblyChild = {
        attachmentId,
        childAssetId: lotPlaceCandidate.assetId,
        childLabel: lotPlaceCandidate.label,
        hostSocketId: 'lot_grid_050m',
        hostSocketName: `Lot Grid (${posM[0].toFixed(1)}m, ${posM[2].toFixed(1)}m)`,
        childSocketId: 'ground_footprint',
        childSocketName: 'Bottom-Center Datum (y=0)',
        socketTypeId: 'lot_grid_050m',
        protocol: '0.50m Lot Snap',
        seed: baseRecipe.seed,
        positionM: posM,
        quaternion: [0, qy, 0, qw],
        axis: [0, 1, 0],
        distanceErrorM: 0,
        compatible: true,
        summary: `Placed on 0.50m lot grid at (${posM[0].toFixed(2)}m, ${posM[2].toFixed(2)}m)`,
        placementMode: 'lot_grid',
        lotPositionM: posM,
        lotYawDeg: lotPlaceCandidate.lotYawDeg,
        customRecipe: lotPlaceCandidate.customRecipe,
        skuNumber: lotPlaceCandidate.skuNumber,
        priceUsd: lotPlaceCandidate.priceUsd,
      };
      setAttachedChildren((prev) => {
        const filtered = prev.filter((c) => c.attachmentId !== attachmentId);
        return [...filtered, nextItem];
      });
      showToast(
        `Placed "${lotPlaceCandidate.label}" at (${posM[0].toFixed(1)}m, ${posM[2].toFixed(1)}m)`,
      );
    },
    [lotPlaceCandidate, showToast],
  );

  const handleClearLotItems = useCallback(() => {
    setAttachedChildren((prev) => prev.filter((c) => c.placementMode !== 'lot_grid'));
    setLotPlaceCandidate(null);
    showToast('Cleared lot-grid placed items');
  }, [showToast]);

  const handleAddSkuToCart = useCallback(
    (sku: HomeDepotSkuRecord) => {
      setProjectCart((prev) => addSkuToCart(prev, sku, 1));
      showToast(`Added ${sku.skuNumber} (${sku.realDimsLabel}) to Project Cart`);
    },
    [showToast],
  );

  const handleAddRecipeToCart = useCallback(
    (targetRecipe: ProceduralRecipe) => {
      setProjectCart((prev) => addBuilderRecipeToCart(prev, cloneRecipe(targetRecipe), undefined, 1));
      showToast(`Added "${targetRecipe.name}" to Project Cart`);
    },
    [showToast],
  );

  const handleSendHouseBomToCart = useCallback(
    (bomItems: HouseBuilderOverlaySnapshot['bomItems']) => {
      setProjectCart((prev) => importHouseBomToCart(prev, bomItems));
      showToast(`Imported ${bomItems.length} Modular House BOM line items to Project Cart`);
    },
    [showToast],
  );

  const handleUpdateCartQty = useCallback((itemId: string, nextQty: number) => {
    setProjectCart((prev) => updateCartItemQty(prev, itemId, nextQty));
  }, []);

  const handleRemoveCartItem = useCallback((itemId: string) => {
    setProjectCart((prev) => removeCartItem(prev, itemId));
  }, []);

  const handleClearCart = useCallback(() => {
    setProjectCart([]);
    showToast('Cleared Project Cart');
  }, [showToast]);

  const handleDownloadCartCsv = useCallback(() => {
    const csv = formatProjectCartCsv(projectCart);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meraki_project_cart_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Downloaded Project Cart CSV receipt');
  }, [projectCart, showToast]);

  const handleOpenAssemblyBay = useCallback(() => {
    setInspectedPart(null);
    setIsoCalibrationOpen(false);
    setCaliperArmed(false);
    setLifespanGuideOpen(true);
    setInspectorRequestedTab((prev) => ({ tab: 'sockets', seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleSelectEasyConditionPreset = useCallback(
    (preset: EasyConditionPresetId) => {
      setEasyConditionPreset(preset);
      const inputs =
        preset === 'aged'
          ? { ageProgress01: 0.75, ambientTempC: 24, usage: 'normal' as const }
          : preset === 'hot'
            ? { ageProgress01: 0.35, ambientTempC: 48, usage: 'heavy' as const }
            : preset === 'frost'
              ? { ageProgress01: 0.15, ambientTempC: -15, usage: 'idle' as const }
              : { ageProgress01: 0, ambientTempC: 22, usage: 'normal' as const };
      const readout = simulateAssetConditions(activeSimProfile, activeLifespanProfile, inputs);
      const fx = computeSimVisualEffects(activeSimProfile, readout, inputs, true);
      setSimFxEnabled(true);
      setSimVisualFx(fx);
      showToast(`Surface condition: ${fx.badgeLabel}`);
    },
    [activeSimProfile, activeLifespanProfile, showToast],
  );

  const activeQuickTricks = useMemo(
    () => getAssetQuickTricks(recipe, activeCustomCategory),
    [recipe, activeCustomCategory],
  );

  const handleOpenQuickTricks = useCallback(() => {
    setInspectedPart(null);
    setIsoCalibrationOpen(false);
    setCaliperArmed(false);
    setLifespanGuideOpen(true);
    setInspectorRequestedTab((prev) => ({ tab: 'tricks', seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const buildCurrentRobotManifest = useCallback(() => {
    const patentRef = getAssetPatentReference(recipe, activeSimProfile, activeCustomCategory);
    return buildMachineAssemblyManifest(
      recipe,
      activePartSockets,
      activeVrmAnchors,
      attachedChildren,
      activeSimProfile,
      patentRef,
      activeCustomCategory,
    );
  }, [
    recipe,
    activePartSockets,
    activeVrmAnchors,
    attachedChildren,
    activeSimProfile,
    activeCustomCategory,
  ]);

  const handleCopyRobotSpec = useCallback(async () => {
    const manifest = buildCurrentRobotManifest();
    const jsonText = JSON.stringify(manifest, null, 2);
    try {
      await navigator.clipboard.writeText(jsonText);
      showToast(
        `Copied Robot Assembly JSON (${manifest.host.partSockets.length} sockets, ${manifest.attachments.length} snapped)`,
      );
    } catch {
      showToast('Robot Assembly JSON built (clipboard unavailable in this context)');
    }
  }, [buildCurrentRobotManifest, showToast]);

  const handleDownloadRobotSpec = useCallback(() => {
    const manifest = buildCurrentRobotManifest();
    const jsonText = JSON.stringify(manifest, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (recipe.customAssetId ?? recipe.family).toLowerCase().replace(/[^a-z0-9]+/g, '_');
    a.href = url;
    a.download = `${slug}_seed${recipe.seed}.robot_assembly.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(`Downloaded ${a.download}`);
  }, [buildCurrentRobotManifest, recipe.customAssetId, recipe.family, recipe.seed, showToast]);

  const handleSpatialPlaceCommit = useCallback(
    (placement: SpatialPlacementPose, contract: ElysiumInteractionContract) => {
      const payload = buildSpatialHandoffPayload({
        recipe: cloneRecipe(recipe),
        placement,
        interactionContract: contract,
        consumableLifespans: activeLifespanProfile,
        simulationData: activeSimProfile,
        horticultureData: activePlantProfile,
      });
      dispatchSpatialHandoffEvent(payload);
    },
    [recipe, activeLifespanProfile, activeSimProfile, activePlantProfile],
  );

  const handleToggleSpatialPlace = useCallback(() => {
    setSpatialPlaceArmed((prev) => {
      const next = !prev;
      if (next) {
        setInspectedPart(null);
        setLifespanGuideOpen(false);
        setIsoCalibrationOpen(false);
        setCaliperArmed(false);
        setLibraryDrawerOpen(false);
        setPortDrawerOpen(false);
        setFmuInspectorOpen(false);
        setQuickJumpOpen(false);
      } else {
        viewportApiRef.current?.exitSpatialBubble();
      }
      return next;
    });
  }, []);

  const handleExitSpatialBubble = useCallback(() => {
    setSpatialPlaceArmed(false);
    viewportApiRef.current?.exitSpatialBubble();
  }, []);

  const handlePlaceAnotherInBubble = useCallback(() => {
    setSpatialPlaceArmed(true);
    viewportApiRef.current?.armPlaceAnother();
  }, []);

  const handleClearSpatialBubble = useCallback(() => {
    viewportApiRef.current?.clearSpatialBubble();
    showToast('Cleared placed objects from Spatial Bubble');
  }, [showToast]);

  const forgeUiDissolved =
    spatialStatus.phase === 'dragging' ||
    spatialStatus.phase === 'placed' ||
    spatialStatus.phase === 'ready_in_bubble';
  const mainBgClass = forgeUiDissolved
    ? isEmbeddedHost
      ? 'bg-transparent'
      : 'bg-[radial-gradient(circle_at_50%_42%,#101c2d_0%,#060a12_78%)]'
    : 'bg-[#0d0f13]';

  return (
    <main
      onDragOver={handleWindowDragOver}
      onDragLeave={handleWindowDragLeave}
      onDrop={(e) => void handleWindowDrop(e)}
      className={`relative w-screen h-screen overflow-hidden transition-colors duration-200 ${mainBgClass}`}
      data-family={recipe.family}
      data-profession={professionId}
      data-ui-mode={uiMode}
      data-sanity={sanityReport?.overall ?? 'PENDING'}
      data-lighting-preset={lookDev.lightingPreset ?? 'cinematic_3point'}
      data-spatial-reality={String(lookDev.spatialReality ?? 'studio')}
      data-spatial-enclosure={lookDev.spatialEnclosure ?? 'none'}
      data-spatial-phase={spatialStatus.phase}
      data-spatial-placed-count={spatialStatus.placedCount}
      data-attached-count={attachedChildren.length}
      data-sim-fx-badge={simVisualFx?.badgeLabel ?? 'Factory Fresh'}
    >
      {/* 100% Unobstructed Central 3D Studio Viewport */}
      <ViewportCanvas
        recipe={recipe}
        lookDev={lookDev}
        benchTest={benchTest}
        pokeMode={pokeMode}
        spatialPlaceArmed={spatialPlaceArmed}
        lotPlaceArmed={Boolean(lotPlaceCandidate)}
        isEmbeddedHost={isEmbeddedHost}
        attachedChildren={attachedChildren}
        simVisualFx={simVisualFx}
        caliperArmed={caliperArmed}
        caliperPointA={caliperPointA}
        caliperPointB={caliperPointB}
        onCaliperPointPick={handleCaliperPointPick}
        onLotGridPlace={handleLotGridPlace}
        onPartSocketClick={handlePartSocketClick}
        onDialAngleChange={handleDialAngleChange}
        onAuditUpdate={handleAuditUpdate}
        onCapabilitiesReady={setCapabilities}
        onViewportApiReady={handleViewportApiReady}
        onStatusToast={showToast}
        onInteractiveStateChange={setInteractiveState}
        onInspectPart={setInspectedPart}
        onTriggerInteractiveAction={handleInteractiveDispatch}
        onSpatialStatusChange={setSpatialStatus}
        onSpatialPlaceCommit={handleSpatialPlaceCommit}
      />

      {/* Armed 0.50m Lot-Grid Placement Banner (Stamp multiple items, rotate 90°, or exit) */}
      {lotPlaceCandidate && (
        <div
          role="region"
          aria-label="Lot Grid Placement Controls"
          data-testid="lot-place-armed-bar"
          className="fixed top-[64px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 bg-[#0e1a16] border border-emerald-500/65 text-[#e6fff5] text-xs px-3.5 py-1.5 rounded-md shadow-xl"
        >
          <span className="font-semibold text-emerald-300 truncate max-w-[220px]">
            0.50m Lot Stamp: {lotPlaceCandidate.label}
          </span>
          <span className="font-mono text-[11px] text-emerald-200/80">
            {lotPlaceCandidate.lotYawDeg}°
          </span>
          <button
            type="button"
            data-testid="lot-place-rotate-btn"
            onClick={() =>
              setLotPlaceCandidate((prev) =>
                prev ? { ...prev, lotYawDeg: (prev.lotYawDeg + 90) % 360 } : null,
              )
            }
            className="px-2 py-0.5 text-[11px] font-medium rounded border border-emerald-500/45 bg-[#152b23] hover:bg-[#1c3b30] text-emerald-100 cursor-pointer whitespace-nowrap"
          >
            Rotate 90°
          </button>
          <button
            type="button"
            data-testid="lot-place-done-btn"
            onClick={() => setLotPlaceCandidate(null)}
            className="px-2.5 py-0.5 text-[11px] font-semibold rounded bg-emerald-400 text-[#07130e] hover:bg-emerald-300 cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      )}

      {/* Armed-but-not-yet-dragging Spatial Bubble Guidance Whisper */}
      {spatialPlaceArmed && (spatialStatus.phase === 'idle' || spatialStatus.phase === 'ready_in_bubble') && (
        <div
          role="status"
          data-testid="spatial-armed-hint"
          className="fixed top-[64px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 bg-[#0e1622]/95 border border-[#38bdf8]/60 text-[#e6f4ff] text-xs px-3.5 py-1.5 rounded-md shadow-xl"
        >
          <span className="font-medium text-[#7dd3fc]">
            {spatialStatus.phase === 'ready_in_bubble'
              ? `Place Another (${spatialStatus.placedCount} in Bubble)`
              : 'Spatial Bubble Ready'}
          </span>
          <span className="text-[#c5d6e8]">
            {spatialStatus.phase === 'ready_in_bubble'
              ? 'Grab & drag the object to place another instance in your Spatial Bubble'
              : `Grab & drag the object — everything else dissolves so you can place it (${activeInteractionContract.summaryLabel.split('·')[0].trim()})`}
          </span>
          <button
            type="button"
            onClick={handleExitSpatialBubble}
            className="text-[11px] font-medium text-[#9cb4cc] hover:text-white border border-[#2b425c] px-2 py-0.5 rounded cursor-pointer"
          >
            {spatialStatus.phase === 'ready_in_bubble' ? 'Back to Forge' : 'Cancel'}
          </button>
        </div>
      )}

      {/* Whisper-Quiet Mid-Drag Hint (ONLY minimal text — zero boxes cluttering the floating 3D object) */}
      {spatialStatus.phase === 'dragging' && (
        <div
          role="status"
          data-testid="spatial-dragging-hud"
          className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 text-[11.5px] font-medium text-[#dceeff] bg-[#09111c]/90 border border-[#38bdf8]/35 px-3.5 py-1.5 rounded-md whitespace-nowrap"
        >
          <span className="text-[#38bdf8] font-semibold">{spatialStatus.surfaceLabel}</span>
          <span className="font-mono-tabular text-[#b8cde0]">
            {spatialStatus.positionM[0].toFixed(2)}m, {spatialStatus.positionM[2].toFixed(2)}m · {spatialStatus.yawDeg}°
          </span>
          <span className="text-[#8ba5be]">Scroll or R to rotate · Release to place · Esc to cancel</span>
        </div>
      )}

      {/* Clean Placed-in-Bubble Floating Bar (Forge UI remains dissolved while inspecting placed objects) */}
      {spatialStatus.phase === 'placed' && (
        <div
          role="region"
          aria-label="Spatial Bubble Placement Controls"
          data-testid="spatial-placed-bar"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 bg-[#0e1521]/96 border border-[#2d445f] text-[#e8f1fa] px-3.5 py-2 rounded-md shadow-2xl"
        >
          <div className="flex flex-col pr-2 border-r border-[#24364c]">
            <span className="text-xs font-semibold text-[#7dd3fc]">
              Placed in Spatial Bubble ({spatialStatus.placedCount})
            </span>
            <span className="text-[10.5px] text-[#9ab0c7]">
              {recipe.name} · {spatialStatus.surfaceLabel} · {activeInteractionContract.grabMode.replace(/_/g, ' ')}
            </span>
          </div>
          <button
            type="button"
            data-testid="spatial-place-another"
            onClick={handlePlaceAnotherInBubble}
            className="px-2.5 py-1 text-xs font-medium rounded border border-[#38bdf8]/60 bg-[#122436] text-[#d6f0ff] hover:bg-[#18334d] transition-colors cursor-pointer whitespace-nowrap"
          >
            Place Another
          </button>
          {spatialStatus.placedCount > 0 && (
            <button
              type="button"
              data-testid="spatial-clear-bubble"
              onClick={handleClearSpatialBubble}
              className="px-2.5 py-1 text-xs font-medium rounded border border-[#2a384c] bg-[#141c28] text-[#aebed0] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Clear Bubble
            </button>
          )}
          <button
            type="button"
            data-testid="spatial-back-to-forge"
            onClick={handleExitSpatialBubble}
            className="px-3 py-1 text-xs font-semibold rounded bg-[#e59a38] text-[#111317] hover:bg-[#f0aa4d] transition-colors cursor-pointer whitespace-nowrap"
          >
            Back to Forge
          </button>
        </div>
      )}

      {/* All Forge Editor UI Overlays — Dissolve Cleanly to 0 Opacity the Moment Spatial Drag Begins */}
      <div
        data-testid="forge-ui-shell"
        aria-hidden={forgeUiDissolved}
        className={`transition-opacity duration-200 ${
          forgeUiDissolved ? 'opacity-0 pointer-events-none select-none' : 'opacity-100'
        }`}
      >

      {/* Floating 3D Sub-Part Engineering & Procedural Teaching Callout (Top-Left, non-occluding) */}
      <PartTeachingCallout
        part={inspectedPart}
        lifespanProfile={activeLifespanProfile}
        partSockets={activePartSockets}
        vrmAnchors={activeVrmAnchors}
        pizzaState={interactiveState?.kind === 'pizza_process' ? interactiveState : null}
        dockCollapsed={dockCollapsed}
        shiftRightForLibrary={libraryDrawerOpen}
        onClose={() => setInspectedPart(null)}
        onActuateJoint={(act) => handleInteractiveDispatch(act)}
        onDispatchInteractive={handleInteractiveDispatch}
      />

      {/* Floating Living Plant Grow Lab, Lifespan & Simulation Data Inspector (shares top-left slot cleanly with Callout & shifts beside Library) */}
      <LifespanGuidePanel
        open={lifespanGuideOpen && !inspectedPart}
        assetKey={activeAssetKey}
        assetName={recipe.name}
        profile={activeLifespanProfile}
        simProfile={activeSimProfile}
        categoryHint={activeCustomCategory}
        plantProfile={activePlantProfile}
        relationships={getAssetRelationships(recipe.customAssetId)}
        recipe={recipe}
        sanityReport={sanityReport}
        colliders={activeColliders}
        partSockets={activePartSockets}
        vrmAnchors={activeVrmAnchors}
        compatibleMates={compatibleMates}
        attachedChildren={attachedChildren}
        requestedTab={inspectorRequestedTab}
        simFxEnabled={simFxEnabled}
        onToggleSimFx={() => setSimFxEnabled((v) => !v)}
        onSimVisualFxChange={setSimVisualFx}
        onSnapMate={handleSnapMate}
        onDetachMate={handleDetachMate}
        onClearAttachedMates={handleClearAttachedMates}
        onCopyRobotSpec={handleCopyRobotSpec}
        showPartSockets={Boolean(lookDev.showPartSockets)}
        showVrmAnchors={lookDev.showVrmAnchors}
        onTogglePartSockets={() =>
          handleChangeLookDev({ showPartSockets: !lookDev.showPartSockets })
        }
        onToggleVrmAnchors={() =>
          handleChangeLookDev({ showVrmAnchors: !lookDev.showVrmAnchors })
        }
        currentGrowthStage={hasGrowthStageParam ? recipe.geometryParams.growthStage : undefined}
        hasGrowthStageParam={hasGrowthStageParam}
        shiftRightForLibrary={libraryDrawerOpen}
        pizzaState={interactiveState?.kind === 'pizza_process' ? interactiveState : null}
        onDispatchInteractive={handleInteractiveDispatch}
        onSyncPlantGrowthStage={(nextStage) => handleChangeGeometryParam('growthStage', nextStage)}
        onSelectCustomAsset={handleSelectCustomAsset}
        onClose={() => setLifespanGuideOpen(false)}
      />

      {/* ISO Dimensional Calibration, Multi-Percentile VRM Anthropometrics & 3D Two-Point Laser Caliper */}
      <IsoCalibrationPanel
        open={isoCalibrationOpen && !inspectedPart && !lifespanGuideOpen}
        recipe={recipe}
        lookDev={lookDev}
        sanityReport={sanityReport}
        vrmAnchors={activeVrmAnchors}
        partSockets={activePartSockets}
        categoryHint={activeCustomCategory}
        caliperArmed={caliperArmed}
        caliperPointA={caliperPointA}
        caliperPointB={caliperPointB}
        shiftRightForLibrary={libraryDrawerOpen}
        dockCollapsed={dockCollapsed}
        onChangeLookDev={handleChangeLookDev}
        onToggleCaliperArmed={() => setCaliperArmed((v) => !v)}
        onApplyCaliperSpan={handleApplyCaliperSpan}
        onClearCaliper={handleClearCaliper}
        onClose={() => {
          setIsoCalibrationOpen(false);
          setCaliperArmed(false);
        }}
      />

      {/* Live Interactive Asset HUD (Emergency Trainers / Photo Frame / Keypad Lock / Harvest / House & Lot Controls) */}
      <InteractiveAssetHud
        state={fmuInspectorOpen ? null : interactiveState}
        onDispatch={handleInteractiveDispatch}
        onUploadFramePhoto={handleUploadFramePhoto}
        isGrowTimelapseRunning={isGrowTimelapseRunning}
        showAedPadsOnVrm={Boolean(lookDev.showAedPadsOnVrm)}
        onSendHouseBomToCart={handleSendHouseBomToCart}
        onExportEngineeringPdf={handleExportPdf}
        fpWalkActive={Boolean(lookDev.firstPersonWalkMode)}
        onToggleFpWalk={() =>
          handleChangeLookDev(
            lookDev.firstPersonWalkMode
              ? { firstPersonWalkMode: false }
              : { firstPersonWalkMode: true, vrmWalkMode: false },
          )
        }
        partSocketsVisible={Boolean(lookDev.showPartSockets)}
        onTogglePartSockets={() =>
          handleChangeLookDev({ showPartSockets: !lookDev.showPartSockets })
        }
        lotPlacedCount={attachedChildren.filter((c) => c.placementMode === 'lot_grid').length}
        onQuickPlaceOnLot={(assetId, label) => handleArmLotPlacement({ assetId, label })}
        onClearLotItems={handleClearLotItems}
      />

      {/* Top Co-Designer Bar + Profession Switcher + Mode-Aware Studio Actions */}
      <CoDesignerBar
        assetName={recipe.name}
        profession={activeProfession}
        uiMode={uiMode}
        sanityReport={sanityReport}
        libraryCount={
          CUSTOM_PARAMETRIC_ASSETS.length +
          FAMILY_DEFINITIONS.length +
          kitBlueprints.length
        }
        libraryOpen={libraryDrawerOpen}
        kitCount={kitBlueprints.length}
        isSynthesizing={isSynthesizing}
        coDesignError={coDesignError}
        syncGamesState={syncGamesState}
        syncGameUrls={syncGameUrls}
        isSyncingGames={isSyncingGames}
        onSelectProfession={handleSelectProfession}
        onToggleUiMode={() => setUiMode((m) => (m === 'simple' ? 'pro' : 'simple'))}
        onCoDesignSubmit={handleCoDesignSubmit}
        onClearError={() => setCoDesignError(null)}
        onOpenLibrary={() => {
          setPortDrawerOpen(false);
          setQuickJumpOpen(false);
          setLibraryOpenDepartment(null);
          setLibraryDrawerOpen((v) => !v);
        }}
        onOpenQuickJump={() => {
          setPortDrawerOpen(false);
          setQuickJumpOpen((v) => !v);
        }}
        onOpenEnginePort={() => {
          setLibraryDrawerOpen(false);
          setQuickJumpOpen(false);
          setPortDrawerOpen(true);
        }}
        onSyncGames={handleSyncGames}
        onProbeSyncStatus={handleProbeSyncStatus}
        onSaveSyncGameUrls={handleSaveSyncGameUrls}
        onResetSyncGameUrls={handleResetSyncGameUrls}
        onExportElysium={handleExportElysium}
        onExportGlb={handleExportGlb}
        onExportAtlas={handleExportAtlas}
        onExportPdf={handleExportPdf}
        onExportFmu={() => void handleExportFmu()}
        onOpenFmuInspector={handleOpenFmuInspector}
        fmuInspectorOpen={fmuInspectorOpen}
        isExportingFmu={isExportingFmu}
      />

      {/* Keep-Open Live Left Side Shelf Library (non-dimming so 3D viewport stays interactive!) */}
      {libraryDrawerOpen && (
        <Suspense fallback={null}>
          <ProceduralLibraryDrawer
            open={libraryDrawerOpen}
            initialDepartment={libraryOpenDepartment}
            bottomClearanceClass={
              dockCollapsed
                ? 'bottom-[58px]'
                : uiMode === 'simple'
                  ? 'bottom-[232px]'
                  : 'bottom-[276px]'
            }
            activeRecipe={recipe}
            savedBlueprints={kitBlueprints}
            prefs={libraryPrefs}
            projectCart={projectCart}
            onClose={() => setLibraryDrawerOpen(false)}
            onOpenQuickJump={() => {
              setLibraryDrawerOpen(false);
              setQuickJumpOpen(true);
            }}
            onSelectRecipe={(next, entryId) => {
              setRecipe(applyUploadedFrameAspect(cloneRecipe(next)));
              if (entryId) handleRecordRecent(entryId);
              showToast(`Loaded "${next.name}"`);
            }}
            onOpenThreePortForRecipe={(next) => {
              setRecipe(cloneRecipe(next));
              setPortDrawerOpen(true);
            }}
            onToggleFavorite={handleToggleFavorite}
            onTogglePinAsset={handleTogglePinAsset}
            onToggleKeepOpen={() =>
              setLibraryPrefs((prev) => ({ ...prev, keepOpen: !prev.keepOpen }))
            }
            onAddSkuToCart={handleAddSkuToCart}
            onAddRecipeToCart={handleAddRecipeToCart}
            onUpdateCartQty={handleUpdateCartQty}
            onRemoveCartItem={handleRemoveCartItem}
            onClearCart={handleClearCart}
            onDownloadCartCsv={handleDownloadCartCsv}
            onArmLotPlacement={handleArmLotPlacement}
          />
        </Suspense>
      )}

      {/* Floating Quick-Jump Spotlight (/ or K or top-bar Search icon) */}
      {quickJumpOpen && (
        <Suspense fallback={null}>
          <QuickJumpSpotlight
            open={quickJumpOpen}
            activeRecipe={recipe}
            savedBlueprints={kitBlueprints}
            prefs={libraryPrefs}
            onClose={() => setQuickJumpOpen(false)}
            onOpenSideShelf={(deptId) => {
              setQuickJumpOpen(false);
              setLibraryOpenDepartment(deptId ?? null);
              setLibraryDrawerOpen(true);
            }}
            onSelectRecipe={(next, entryId) => {
              setRecipe(applyUploadedFrameAspect(cloneRecipe(next)));
              if (entryId) handleRecordRecent(entryId);
              showToast(`Loaded "${next.name}"`);
            }}
            onToggleFavorite={handleToggleFavorite}
            onTogglePinAsset={handleTogglePinAsset}
          />
        </Suspense>
      )}

      {/* Three.js Engine Port & Parametric Blueprint Toolbox (mounted on demand) */}
      {portDrawerOpen && (
        <Suspense fallback={null}>
          <EnginePortDrawer
            open={portDrawerOpen}
            recipe={recipe}
            colliders={activeColliders}
            sanityReport={sanityReport}
            kitBlueprints={kitBlueprints}
            onClose={() => setPortDrawerOpen(false)}
            onImportRecipe={(next) => setRecipe(next)}
            onSaveToKit={handleSaveToKit}
            onLoadFromKit={handleLoadFromKit}
            onDeleteFromKit={handleDeleteFromKit}
            onToast={showToast}
            onExportFmu={() => void handleExportFmu()}
            onOpenFmuInspector={handleOpenFmuInspector}
            isExportingFmu={isExportingFmu}
          />
        </Suspense>
      )}

      {/* Gemmai ∞ FMI 3.0 + FMI-LS-WASM Live Co-Sim Inspector Drawer */}
      <FmuCoSimInspectorDrawer
        open={fmuInspectorOpen}
        recipe={recipe}
        muted={muted}
        incomingPayload={incomingFmuPayload}
        onClose={() => setFmuInspectorOpen(false)}
        onBuildCurrentAssetFmu={handleBuildCurrentAssetFmu}
        onMountExternalGlb={async (glbBytes, label, fmuHint) => {
          if (!viewportApiRef.current) {
            throw new Error('3D Studio Viewport not initialized');
          }
          return viewportApiRef.current.loadExternalGlbBytes(glbBytes, label, fmuHint);
        }}
        onUnloadExternalGlb={() => {
          viewportApiRef.current?.unloadExternalGlb();
        }}
        onApplyLivePose={(qPos, qVel, impulse) => {
          viewportApiRef.current?.applyFmuLivePose(qPos, qVel, impulse);
        }}
        onToggleMute={handleToggleMute}
        onToast={showToast}
      />

      {/* Window-Level .FMU Drop Overlay */}
      {windowFmuDragOver && !fmuInspectorOpen && (
        <div
          data-testid="fmu-window-drop-overlay"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d19]/82"
        >
          <div className="rounded-xl bg-[#0b0d19] border-2 border-dashed border-[#0095ff] px-8 py-6 text-center shadow-[0_0_40px_rgba(0,149,255,0.28)]">
            <div className="text-sm font-bold text-[#f7f2df]">
              Drop <span className="text-[#d4af37]">.FMU</span> Archive for Gemmai ∞ Live Co-Sim
            </div>
            <div className="text-xs text-[#72c8ff] mt-1 font-mono-tabular">
              Unpacks FMI 3.0 + FMI-LS-WASM + GLB at 144 Hz in memory
            </div>
          </div>
        </div>
      )}

      {/* 1-Click "Inspect in Live Co-Sim" Action Banner After .FMU Export */}
      {lastExportedFmu && !fmuInspectorOpen && (
        <div
          role="status"
          data-testid="fmu-export-inspect-banner"
          className="fixed top-[104px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 bg-[#0b0d19] border border-[#d4af37]/70 text-[#f5ecd0] text-xs px-3.5 py-2 rounded-lg shadow-[0_10px_34px_rgba(0,0,0,0.65),0_0_18px_rgba(0,149,255,0.2)]"
        >
          <span className="font-mono-tabular text-[11px] text-[#72c8ff]">
            {lastExportedFmu.filename} ({lastExportedFmu.packagingMs.toFixed(1)} ms)
          </span>
          <button
            type="button"
            data-testid="fmu-inspect-exported-btn"
            onClick={handleInspectLastExportedFmu}
            className="px-2.5 py-1 text-[11px] font-semibold rounded bg-[#0095ff] text-[#0b0d19] hover:bg-[#33abff] transition-colors whitespace-nowrap cursor-pointer"
          >
            Inspect in Live Co-Sim
          </button>
          <button
            type="button"
            onClick={() => setLastExportedFmu(null)}
            aria-label="Dismiss FMU inspect prompt"
            className="text-[#8a9ab8] hover:text-white text-xs px-1 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Quiet Transient Feedback Toast (Bottom-Top edge, never blocks subject) */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-[66px] left-1/2 -translate-x-1/2 z-30 bg-[#171c26] border border-[#343e52] text-[#eceef2] text-xs px-3.5 py-1.5 rounded-md shadow-lg pointer-events-none"
        >
          {toastMsg}
        </div>
      )}

      {/* Bottom Workspace Dock: Simplified Immersive Profession Studio vs. Full Pro Forge */}
      {uiMode === 'simple' ? (
        <ProfessionStudioDock
          profession={activeProfession}
          recipe={recipe}
          lookDev={lookDev}
          collapsed={dockCollapsed}
          benchTest={benchTest}
          lifespanGuideOpen={lifespanGuideOpen}
          isoCalibrationOpen={isoCalibrationOpen}
          isLivingPlant={Boolean(activePlantProfile)}
          spatialPlaceArmed={spatialPlaceArmed}
          pinnedAssetIds={libraryPrefs.pinnedAssetIds}
          compatibleMates={compatibleMates}
          attachedChildren={attachedChildren}
          activeConditionPreset={easyConditionPreset}
          topQuickTrick={activeQuickTricks[0] ?? null}
          quickTrickCount={activeQuickTricks.length}
          onOpenQuickTricks={handleOpenQuickTricks}
          onSelectConditionPreset={handleSelectEasyConditionPreset}
          onSnapMate={handleSnapMate}
          onDetachMate={handleDetachMate}
          onToggleCollapse={() => setDockCollapsed((v) => !v)}
          onToggleBenchTest={() => setBenchTest((v) => !v)}
          onToggleLifespanGuide={() => {
            setInspectedPart(null);
            setIsoCalibrationOpen(false);
            setCaliperArmed(false);
            setLifespanGuideOpen((v) => !v);
          }}
          onToggleIsoCalibration={handleToggleIsoCalibration}
          onToggleSpatialPlace={handleToggleSpatialPlace}
          onSelectCustomAsset={handleSelectCustomAsset}
          onOpenLibrary={() => {
            setPortDrawerOpen(false);
            setQuickJumpOpen(false);
            setLibraryOpenDepartment(getDepartmentForProfession(professionId));
            setLibraryDrawerOpen(true);
          }}
          onSelectPreset={handleSelectPreset}
          onChangeGeometryParam={handleChangeGeometryParam}
          onChangeExplodeM={handleChangeExplodeM}
          onChangeMaterialPreset={handleChangeMaterialPreset}
          onChangeMaterialField={handleChangeMaterialField}
          onChangeLookDev={handleChangeLookDev}
          onResetCamera={() => viewportApiRef.current?.resetCamera()}
          onSwitchToProMode={() => setUiMode('pro')}
        />
      ) : (
        <ControlDock
          recipe={recipe}
          lookDev={lookDev}
          collapsed={dockCollapsed}
          benchTest={benchTest}
          lifespanGuideOpen={lifespanGuideOpen}
          isoCalibrationOpen={isoCalibrationOpen}
          isLivingPlant={Boolean(activePlantProfile)}
          spatialPlaceArmed={spatialPlaceArmed}
          attachedCount={attachedChildren.length}
          compatibleMateCount={compatibleMates.length}
          simFxBadge={simVisualFx?.badgeLabel ?? null}
          pokeMode={pokeMode}
          muted={muted}
          vrActive={vrActive}
          capabilities={capabilities}
          sanityReport={sanityReport}
          pbrPreviews={pbrPreviews}
          onToggleCollapse={() => setDockCollapsed((v) => !v)}
          onToggleBenchTest={() => setBenchTest((v) => !v)}
          onToggleLifespanGuide={() => {
            setInspectedPart(null);
            setIsoCalibrationOpen(false);
            setCaliperArmed(false);
            setLifespanGuideOpen((v) => !v);
          }}
          onToggleIsoCalibration={handleToggleIsoCalibration}
          onOpenQuickTricks={handleOpenQuickTricks}
          onToggleSpatialPlace={handleToggleSpatialPlace}
          onOpenAssemblyBay={handleOpenAssemblyBay}
          onCopyRobotSpec={handleCopyRobotSpec}
          onDownloadRobotSpec={handleDownloadRobotSpec}
          onExportFmu={() => void handleExportFmu()}
          onOpenFmuInspector={handleOpenFmuInspector}
          fmuInspectorOpen={fmuInspectorOpen}
          isExportingFmu={isExportingFmu}
          onSelectFamily={handleSelectFamily}
          onSelectCustomAsset={handleSelectCustomAsset}
          onOpenLibrary={() => {
            setPortDrawerOpen(false);
            setLibraryDrawerOpen(true);
          }}
          onSelectPreset={handleSelectPreset}
          onChangeSeed={handleChangeSeed}
          onRandomizeSeed={handleRandomizeSeed}
          onChangeGeometryParam={handleChangeGeometryParam}
          onChangeExplodeM={handleChangeExplodeM}
          onChangeMaterialPreset={handleChangeMaterialPreset}
          onChangeMaterialField={handleChangeMaterialField}
          onChangeColliderStrategy={handleChangeColliderStrategy}
          onChangeLookDev={handleChangeLookDev}
          onChangePhysicsField={handleChangePhysicsField}
          onChangeFoleyProfile={handleChangeFoleyProfile}
          onTogglePokeMode={() => setPokeMode((v) => !v)}
          onToggleMute={handleToggleMute}
          onDropTest={() => viewportApiRef.current?.triggerDropTest()}
          onWindBlast={() => viewportApiRef.current?.triggerWindBlast()}
          onResetPhysics={() => viewportApiRef.current?.resetPhysics()}
          onResetCamera={() => viewportApiRef.current?.resetCamera()}
          onAuditionFoley={() => viewportApiRef.current?.auditionFoley()}
          onToggleVr={handleToggleVr}
        />
      )}
      </div>
    </main>
  );
}
