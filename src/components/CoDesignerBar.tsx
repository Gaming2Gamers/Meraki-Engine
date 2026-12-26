import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Cpu,
  Download,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  X,
  XCircle,
} from 'lucide-react';
import {
  PROFESSION_PROFILES,
  ProfessionId,
  ProfessionProfile,
  StudioUiMode,
} from '../config/professions';
import { SanityGateReport } from '../types/recipe';

export type SyncTargetId = 'elysium' | 'prism';

export interface SyncTargetUrls {
  elysium: string;
  prism: string;
}

export interface SyncTargetStatus {
  state: 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
  commitSha?: string | null;
  shortSha?: string | null;
  assetCount?: number;
  changedCount?: number;
  webGpuHazardCount?: number;
  forbiddenImportCount?: number;
  pullStatus?: string;
  syncedAt?: string | null;
  error?: string | null;
}

export type SyncGamesState = Record<SyncTargetId, SyncTargetStatus>;

export const DEFAULT_SYNC_GAME_URLS: SyncTargetUrls = {
  elysium: 'http://127.0.0.1:5199/api/meraki-forge/sync',
  prism: 'http://127.0.0.1:3000/api/meraki-forge/sync',
};

interface CoDesignerBarProps {
  assetName: string;
  profession: ProfessionProfile;
  uiMode: StudioUiMode;
  sanityReport: SanityGateReport | null;
  libraryCount: number;
  libraryOpen: boolean;
  kitCount: number;
  isSynthesizing: boolean;
  coDesignError: string | null;
  syncGamesState: SyncGamesState;
  syncGameUrls: SyncTargetUrls;
  isSyncingGames: boolean;
  onSelectProfession: (professionId: ProfessionId) => void;
  onToggleUiMode: () => void;
  onCoDesignSubmit: (prompt: string, imageFile: File | null) => void;
  onClearError: () => void;
  onOpenLibrary: () => void;
  onOpenQuickJump: () => void;
  onOpenEnginePort: () => void;
  onSyncGames: () => void;
  onProbeSyncStatus: () => void;
  onSaveSyncGameUrls: (urls: SyncTargetUrls) => void;
  onResetSyncGameUrls: () => void;
  onExportElysium: () => void;
  onExportGlb: () => void;
  onExportAtlas: () => void;
  onExportPdf?: () => void;
  onExportFmu?: () => void;
  onOpenFmuInspector?: () => void;
  fmuInspectorOpen?: boolean;
  isExportingFmu?: boolean;
}

interface CodesignNotice {
  title: string;
  body: string;
  tone: 'amber' | 'rose';
  retryable: boolean;
}

function parseCodesignNotice(raw: string): CodesignNotice {
  const lower = raw.toLowerCase();
  if (lower.includes('gemini_api_key') || lower.includes('settings > secrets')) {
    return {
      title: 'Co-Designer needs an API key',
      body: 'Add GEMINI_API_KEY in Settings > Secrets to enable AI synthesis.',
      tone: 'amber',
      retryable: false,
    };
  }
  if (
    lower.includes('503') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable')
  ) {
    return {
      title: 'Co-Designer is busy',
      body: 'High demand right now — usually clears in a few seconds.',
      tone: 'amber',
      retryable: true,
    };
  }
  if (lower.includes('429') || lower.includes('too many requests') || lower.includes('rate limit') || lower.includes('quota')) {
    return {
      title: 'Rate limit reached',
      body: 'Wait a few seconds before trying again.',
      tone: 'amber',
      retryable: true,
    };
  }
  const cleaned = raw
    .replace(/^co-designer request failed:\s*/i, '')
    .replace(/\b\d{3}\s+/g, '')
    .replace(/\bgemini-[a-z0-9.-]+\b/gi, 'the model')
    .trim();
  return {
    title: "Couldn't synthesize",
    body: cleaned.length > 0 && cleaned.length <= 120 ? cleaned : 'Please try again in a moment.',
    tone: 'rose',
    retryable: true,
  };
}

export function CoDesignerBar({
  assetName,
  profession,
  uiMode,
  sanityReport,
  libraryCount,
  libraryOpen,
  kitCount,
  isSynthesizing,
  coDesignError,
  syncGamesState,
  syncGameUrls,
  isSyncingGames,
  onSelectProfession,
  onToggleUiMode,
  onCoDesignSubmit,
  onClearError,
  onOpenLibrary,
  onOpenQuickJump,
  onOpenEnginePort,
  onSyncGames,
  onProbeSyncStatus,
  onSaveSyncGameUrls,
  onResetSyncGameUrls,
  onExportElysium,
  onExportGlb,
  onExportAtlas,
  onExportPdf,
  onExportFmu,
  onOpenFmuInspector,
  fmuInspectorOpen = false,
  isExportingFmu = false,
}: CoDesignerBarProps) {
  const [prompt, setPrompt] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [studioMenuOpen, setStudioMenuOpen] = useState(false);
  const [mobilePromptOpen, setMobilePromptOpen] = useState(false);
  const [syncConfigOpen, setSyncConfigOpen] = useState(false);
  const [elysiumUrlDraft, setElysiumUrlDraft] = useState(syncGameUrls.elysium);
  const [prismUrlDraft, setPrismUrlDraft] = useState(syncGameUrls.prism);
  const [syncUrlError, setSyncUrlError] = useState<string | null>(null);
  const [professionMenuOpen, setProfessionMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const closeAllMenus = () => {
    setAuditOpen(false);
    setExportOpen(false);
    setSyncOpen(false);
    setStudioMenuOpen(false);
    setProfessionMenuOpen(false);
  };

  useEffect(() => {
    setElysiumUrlDraft(syncGameUrls.elysium);
    setPrismUrlDraft(syncGameUrls.prism);
  }, [syncGameUrls.elysium, syncGameUrls.prism]);

  const handleSaveUrls = (e: React.FormEvent) => {
    e.preventDefault();
    const nextElysium = elysiumUrlDraft.trim();
    const nextPrism = prismUrlDraft.trim();
    for (const [label, candidate] of [
      ['ELYSIUM', nextElysium],
      ['PRISM', nextPrism],
    ] as const) {
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setSyncUrlError(`${label} URL must start with http:// or https://`);
          return;
        }
      } catch {
        setSyncUrlError(`${label} URL is not a valid URL`);
        return;
      }
    }
    setSyncUrlError(null);
    onSaveSyncGameUrls({ elysium: nextElysium, prism: nextPrism });
    setSyncConfigOpen(false);
  };

  const renderTargetBadge = (id: SyncTargetId, label: string) => {
    const st = syncGamesState[id];
    const hasHazards = (st.webGpuHazardCount ?? 0) > 0 || (st.forbiddenImportCount ?? 0) > 0;
    if (st.state === 'syncing') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#241d11] border border-[#4f3d1c] text-[#f0b44c]">
          <Loader2 className="w-2.5 h-2.5 animate-spin" />
          <span>{label}</span>
        </span>
      );
    }
    if (st.state === 'synced' && !hasHazards) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#13221c] border border-[#264b3b] text-[#3dd68c]">
          <span>{label} ✓</span>
        </span>
      );
    }
    if (st.state === 'synced' && hasHazards) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#241d11] border border-[#5a4320] text-[#f0b44c]">
          <span>{label} ⚠</span>
        </span>
      );
    }
    if (st.state === 'offline') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#1d212b] border border-[#32394a] text-[#98a2b3]">
          <span>{label} Offline</span>
        </span>
      );
    }
    if (st.state === 'error') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#261314] border border-[#522426] text-[#f46b6b]">
          <span>{label} Error</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#181d27] border border-[#2a3140] text-[#8d96a8]">
        <span>{label}</span>
      </span>
    );
  };

  const getTargetDotColor = (st: SyncTargetStatus) => {
    if (st.state === 'syncing') return 'bg-[#f0b44c] animate-pulse';
    if (st.state === 'synced') {
      return (st.webGpuHazardCount ?? 0) > 0 || (st.forbiddenImportCount ?? 0) > 0
        ? 'bg-[#f0b44c]'
        : 'bg-[#3dd68c]';
    }
    if (st.state === 'error') return 'bg-[#f46b6b]';
    if (st.state === 'offline') return 'bg-[#667085]';
    return 'bg-[#3b4559]';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() && !photoFile) return;
    onCoDesignSubmit(prompt, photoFile);
  };

  const overall = sanityReport?.overall ?? 'PASS';
  const statusColor =
    overall === 'PASS'
      ? 'text-[#3dd68c] border-[#264b3b] bg-[#13221c] hover:bg-[#172b23]'
      : overall === 'WARN'
        ? 'text-[#f0b44c] border-[#4f3d1c] bg-[#241d11] hover:bg-[#2e2516]'
        : 'text-[#f46b6b] border-[#522426] bg-[#261314] hover:bg-[#31191b]';

  const isSimple = uiMode === 'simple';

  const renderPromptForm = (extraClassName: string) => (
    <form onSubmit={handleSubmit} className={extraClassName}>
      <div className="flex-1 min-w-0 flex items-center bg-[#0c0e12] border border-[#282e3a] rounded-lg pl-3 pr-1 py-1 focus-within:border-[#e59a38] transition-colors">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={profession.promptPlaceholder}
          aria-label="Co-Designer Asset Prompt"
          title={`Active asset: ${assetName}`}
          className="min-w-0 flex-1 bg-transparent text-xs text-[#eceef2] placeholder-[#6c7587] py-1 outline-none"
        />
        {photoFile && (
          <div className="flex items-center gap-1 pr-1.5 text-[11px] text-[#e59a38] shrink-0">
            <span className="max-w-[84px] truncate">{photoFile.name}</span>
            <button
              type="button"
              onClick={() => setPhotoFile(null)}
              aria-label="Remove reference photo"
              className="p-0.5 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            setPhotoFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach reference photo"
          title="Attach reference photo"
          className="p-1.5 text-[#8d96a8] hover:text-[#f2f4f8] transition-colors shrink-0 cursor-pointer"
        >
          <ImageIcon className="w-3.5 h-3.5" />
        </button>
        <button
          type="submit"
          disabled={isSynthesizing || (!prompt.trim() && !photoFile)}
          className="flex items-center gap-1.5 px-2.5 py-1 ml-0.5 text-[11px] font-semibold rounded-md bg-[#1e2430] text-[#eceef2] hover:bg-[#2a3242] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isSynthesizing ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Send className="w-3 h-3" style={{ color: profession.accentHex }} />
          )}
          <span>{isSimple ? 'Create' : 'Synthesize'}</span>
        </button>
      </div>
    </form>
  );

  return (
    <header className="fixed top-0 left-0 right-0 z-30 px-2 sm:px-4 pt-2 sm:pt-2.5 pointer-events-none">
      <div className="max-w-[1408px] mx-auto flex items-center justify-between gap-1.5 sm:gap-3 bg-[#12151b] border border-[#262b36] rounded-xl px-2 sm:px-3.5 py-1.5 pointer-events-auto shadow-lg">
        {/* Zone 1: Brand Wordmark + Compact Workspace Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
          <span className="text-[12.5px] sm:text-sm font-bold tracking-tight text-[#f2f4f8] whitespace-nowrap">
            MERAKI <span className="hidden md:inline">FORGE </span>
            <span style={{ color: profession.accentHex }}>∞</span>
          </span>

          <div className="relative">
            <button
              type="button"
              data-testid="profession-switcher-button"
              aria-expanded={professionMenuOpen}
              aria-label={`Active workspace: ${profession.label}. Click to switch profession studio`}
              onClick={() => {
                const willOpen = !professionMenuOpen;
                closeAllMenus();
                setProfessionMenuOpen(willOpen);
              }}
              className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg bg-[#191e29] border border-[#2e374a] hover:border-[#4c5b7a] text-[#eef1f7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5 shrink-0" style={{ color: profession.accentHex }} />
              <span className="hidden sm:inline">{profession.shortLabel}</span>
              <ChevronDown className="w-3 h-3 opacity-75" />
            </button>

            {professionMenuOpen && (
              <div
                data-testid="profession-switcher-menu"
                className="absolute left-0 top-full mt-2 w-[min(352px,calc(100vw-24px))] bg-[#141820] border border-[#2a3140] rounded-lg p-2 shadow-2xl z-40"
              >
                <div className="flex items-center justify-between px-2 pb-1.5 mb-1.5 border-b border-[#232a38]">
                  <span className="text-[11px] font-semibold text-[#eef1f7]">
                    Choose Studio Workspace
                  </span>
                  <span className="text-[10.5px] text-[#8893a6]">Tailored bench &amp; lighting</span>
                </div>
                <div className="grid grid-cols-1 gap-1 max-h-[70vh] overflow-y-auto forge-scroll pr-0.5">
                  {PROFESSION_PROFILES.map((prof) => {
                    const active = prof.id === profession.id;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        data-testid={`profession-opt-${prof.id}`}
                        onClick={() => {
                          setProfessionMenuOpen(false);
                          onSelectProfession(prof.id);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1e2534] border-[#4b5b7a] text-white'
                            : 'bg-transparent border-transparent hover:bg-[#1a202c] text-[#d5dce8]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-sm shrink-0"
                              style={{ backgroundColor: prof.accentHex }}
                            />
                            <span>{prof.label}</span>
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-[#8e99ad]">
                            {prof.defaultUiMode === 'simple' ? 'Easy Studio' : 'Full Pro'}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-[#8d97ab] mt-0.5 pl-4 leading-snug">
                          {prof.roleSubtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Zone 2: Integrated Co-Designer Prompt Capsule (Desktop/Tablet inline, Mobile collapsible) */}
        {renderPromptForm('hidden sm:flex flex-1 min-w-[200px] max-w-[460px] items-center')}

        {/* Zone 3: Streamlined Primary Studio Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 relative">
          {/* Mobile-only Prompt Toggle to keep mobile top bar single-row */}
          <button
            type="button"
            onClick={() => {
              closeAllMenus();
              setMobilePromptOpen((v) => !v);
            }}
            aria-expanded={mobilePromptOpen}
            aria-label="Toggle Co-Designer Prompt"
            className={`sm:hidden p-1.5 rounded-lg border transition-colors cursor-pointer ${
              mobilePromptOpen
                ? 'bg-[#222938] border-[#e59a38] text-white'
                : 'bg-[#191e29] border-[#2e374a] text-[#cfd6e4]'
            }`}
          >
            <Send className="w-3.5 h-3.5" style={{ color: profession.accentHex }} />
          </button>

          {/* Library + Quick Jump Segmented Control */}
          <div className="flex items-center rounded-lg border border-[#2e374a] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onOpenLibrary();
              }}
              aria-pressed={libraryOpen}
              data-testid="open-library-button"
              aria-label="Toggle Library Shelf"
              title="Toggle Library Shelf"
              className={`flex items-center gap-1.5 px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                libraryOpen
                  ? 'bg-[#263044] text-white'
                  : 'bg-[#191e29] text-[#eceef2] hover:bg-[#222938]'
              }`}
            >
              <Grid2x2 className="w-3.5 h-3.5" style={{ color: profession.accentHex }} />
              <span className="hidden md:inline">Library</span>
              <span className="hidden sm:inline font-mono-tabular text-[10px] text-[#aeb9cc]">
                {libraryCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onOpenQuickJump();
              }}
              data-testid="open-quick-jump-button"
              aria-label="Quick Jump Asset Search"
              title="Quick Jump Spotlight (/ or K)"
              className="px-1.5 sm:px-2 py-1.5 bg-[#151a24] border-l border-[#2a3345] text-[#a7b3c7] hover:text-white hover:bg-[#222938] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Compact Pre-Export Sanity Gate Pill */}
          {!isSimple && (
            <button
              type="button"
              onClick={() => {
                const willOpen = !auditOpen;
                closeAllMenus();
                setAuditOpen(willOpen);
              }}
              aria-expanded={auditOpen}
              aria-label={`Pre-Export Sanity Gate Audit: ${overall}`}
              title={`Pre-Export Sanity Gate: ${overall}`}
              data-testid="sanity-gate-button"
              className={`hidden md:flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${statusColor}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="font-mono-tabular">{overall}</span>
              <ChevronDown className="w-3 h-3 opacity-75" />
            </button>
          )}

          {/* Preserved One-Click Sync Games Split Button (ELYSIUM :5199 + PRISM :3000) */}
          <div className="relative">
            <div className="flex items-center rounded-lg border border-[#2b4c42] bg-[#13221d] overflow-hidden shrink-0">
              <button
                type="button"
                data-testid="sync-games-button"
                aria-label="Sync Games"
                disabled={isSyncingGames}
                onClick={() => {
                  closeAllMenus();
                  setSyncOpen(true);
                  onSyncGames();
                }}
                title="Pull latest Meraki-Engine main into local ELYSIUM (:5199) and PRISM (:3000)"
                className="flex items-center gap-1.5 px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-[#d8f8e9] hover:bg-[#193028] disabled:opacity-65 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSyncingGames ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#3dd68c] animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-[#3dd68c]" />
                )}
                <span className="hidden lg:inline">Sync Games</span>
                <span className="hidden sm:flex items-center gap-1" aria-hidden="true">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${getTargetDotColor(syncGamesState.elysium)}`}
                    title={`ELYSIUM: ${syncGamesState.elysium.state}`}
                  />
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${getTargetDotColor(syncGamesState.prism)}`}
                    title={`PRISM: ${syncGamesState.prism.state}`}
                  />
                </span>
              </button>
              <button
                type="button"
                data-testid="sync-games-popover-toggle"
                aria-expanded={syncOpen}
                aria-label="Sync Games Status and Endpoint Settings"
                title="View ELYSIUM & PRISM sync status and configure local URLs"
                onClick={() => {
                  const willOpen = !syncOpen;
                  closeAllMenus();
                  setSyncOpen(willOpen);
                  if (
                    willOpen &&
                    syncGamesState.elysium.state === 'idle' &&
                    syncGamesState.prism.state === 'idle'
                  ) {
                    onProbeSyncStatus();
                  }
                }}
                className="px-1.5 py-1.5 bg-[#101c18] border-l border-[#26463b] text-[#9ad9bc] hover:text-white hover:bg-[#193028] transition-colors cursor-pointer"
              >
                <ChevronDown className="w-3 h-3" />
              </button>
            </div>

            {syncOpen && (
              <div
                data-testid="sync-games-popover"
                className="absolute right-0 top-full mt-2 w-[min(372px,calc(100vw-24px))] bg-[#141820] border border-[#2a303d] rounded-lg p-3.5 shadow-2xl z-30"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#242a36]">
                  <div>
                    <div className="text-xs font-semibold text-[#f2f4f8]">
                      Sync Games Bridge
                    </div>
                    <div className="text-[10.5px] text-[#8d96a8]">
                      Parallel pull to local ELYSIUM &amp; PRISM dev servers
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="sync-games-config-toggle"
                      onClick={() => {
                        setSyncConfigOpen((v) => !v);
                        setSyncUrlError(null);
                      }}
                      title="Configure custom local sync URLs"
                      className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                        syncConfigOpen
                          ? 'bg-[#222a3a] border-[#4b5b7a] text-white'
                          : 'bg-[#1a1f2b] border-[#2d3546] text-[#98a2b3] hover:text-white'
                      }`}
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isSyncingGames}
                      onClick={onSyncGames}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#1d3b30] border border-[#2f6652] text-[#d8f8e9] hover:bg-[#244a3c] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isSyncingGames ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      <span>{isSyncingGames ? 'Syncing…' : 'Sync Now'}</span>
                    </button>
                  </div>
                </div>

                {/* Per-Target Status Cards */}
                <div className="space-y-2">
                  {(
                    [
                      { id: 'elysium' as const, label: 'ELYSIUM', sub: 'CrysisAI WebGPU (:5199)' },
                      { id: 'prism' as const, label: 'PRISM', sub: 'Gemmai Companion (:3000)' },
                    ]
                  ).map((target) => {
                    const st = syncGamesState[target.id];
                    const hazards = (st.webGpuHazardCount ?? 0) + (st.forbiddenImportCount ?? 0);
                    return (
                      <div
                        key={target.id}
                        data-testid={`sync-status-${target.id}`}
                        className="rounded-md bg-[#0f131a] border border-[#232a36] px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-semibold text-[#eef1f7] leading-tight">
                              {target.label}{' '}
                              <span className="font-normal text-[10.5px] text-[#7c869a]">
                                · {target.sub}
                              </span>
                            </div>
                          </div>
                          {renderTargetBadge(target.id, target.label)}
                        </div>

                        {st.state === 'synced' && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-tabular text-[10.5px] text-[#9aa5b8]">
                            <span>SHA {st.shortSha || (st.commitSha ? st.commitSha.slice(0, 8) : '—')}</span>
                            <span>{st.assetCount ?? 0} assets</span>
                            <span>{st.changedCount ?? 0} changed</span>
                            <span className={hazards > 0 ? 'text-[#f0b44c]' : 'text-[#3dd68c]'}>
                              {hazards} hazards
                            </span>
                          </div>
                        )}

                        {st.state === 'offline' && (
                          <div className="mt-1 text-[10.5px] text-[#8d96a8] leading-snug">
                            Offline — start local dev server at{' '}
                            <span className="font-mono text-[#b7c0d1] break-all">
                              {syncGameUrls[target.id]}
                            </span>
                          </div>
                        )}

                        {st.state === 'error' && (
                          <div className="mt-1 text-[10.5px] text-[#f47b7f] leading-snug">
                            {st.error || 'Sync endpoint returned an error'}
                          </div>
                        )}

                        {st.state === 'idle' && (
                          <div className="mt-1 text-[10.5px] text-[#7c869a]">
                            Ready · click Sync Games to pull latest GitHub commit
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-2.5 rounded-md bg-[#1c1811] border border-[#45361c] px-2.5 py-2 text-[10.5px] text-[#e6c98e] leading-snug">
                  <span className="font-semibold text-[#f0b44c]">Sync tip:</span> Push changes to{' '}
                  <span className="font-mono">origin/main</span> first, then click{' '}
                  <span className="font-semibold">Sync Games</span> to pull locally.
                </div>

                {syncConfigOpen && (
                  <form
                    onSubmit={handleSaveUrls}
                    data-testid="sync-games-url-form"
                    className="mt-2.5 pt-2.5 border-t border-[#242a36] space-y-2"
                  >
                    <div>
                      <label className="block text-[10.5px] font-medium text-[#b5bfd1] mb-1">
                        ELYSIUM Sync URL
                      </label>
                      <input
                        type="url"
                        value={elysiumUrlDraft}
                        onChange={(e) => setElysiumUrlDraft(e.target.value)}
                        placeholder={DEFAULT_SYNC_GAME_URLS.elysium}
                        className="w-full bg-[#0c0e12] border border-[#2a3140] focus:border-[#3dd68c] rounded px-2 py-1.5 text-[11px] font-mono text-[#eceef2] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-medium text-[#b5bfd1] mb-1">
                        PRISM Sync URL
                      </label>
                      <input
                        type="url"
                        value={prismUrlDraft}
                        onChange={(e) => setPrismUrlDraft(e.target.value)}
                        placeholder={DEFAULT_SYNC_GAME_URLS.prism}
                        className="w-full bg-[#0c0e12] border border-[#2a3140] focus:border-[#3dd68c] rounded px-2 py-1.5 text-[11px] font-mono text-[#eceef2] outline-none"
                      />
                    </div>
                    {syncUrlError && (
                      <div className="text-[10.5px] text-[#f47b7f]">{syncUrlError}</div>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSyncUrlError(null);
                          onResetSyncGameUrls();
                        }}
                        className="px-2 py-1 text-[10.5px] font-medium rounded bg-[#1a1f2b] border border-[#2d3546] text-[#9aa5b8] hover:text-white cursor-pointer"
                      >
                        Reset Defaults
                      </button>
                      <button
                        type="submit"
                        className="px-2.5 py-1 text-[10.5px] font-semibold rounded bg-[#224538] border border-[#35735d] text-[#d8f8e9] hover:bg-[#2a5545] cursor-pointer"
                      >
                        Save URLs
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Consolidated Studio View & Code Menu (houses UI Density Switch + Three.js Port) */}
          <div className="relative">
            <button
              type="button"
              data-testid="studio-options-button"
              aria-expanded={studioMenuOpen}
              aria-label="Studio View and Developer Tools"
              title="Switch Easy / Pro view or open Three.js code port"
              onClick={() => {
                const willOpen = !studioMenuOpen;
                closeAllMenus();
                setStudioMenuOpen(willOpen);
              }}
              className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                studioMenuOpen
                  ? 'bg-[#222938] border-[#4c5b78] text-white'
                  : 'bg-[#191e29] border-[#2e374a] text-[#cfd6e4] hover:text-white hover:border-[#4c5b78]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{isSimple ? 'Easy View' : 'Studio'}</span>
              <ChevronDown className="w-3 h-3 opacity-75" />
            </button>

            {studioMenuOpen && (
              <div
                data-testid="studio-options-popover"
                className="absolute right-0 top-full mt-2 w-64 bg-[#141820] border border-[#2a303d] rounded-lg p-1.5 shadow-2xl z-30 space-y-1"
              >
                <div className="px-2.5 py-1 text-[10.5px] font-medium text-[#8d96a8] border-b border-[#232936]">
                  Workspace &amp; Developer Tools
                </div>
                <button
                  type="button"
                  data-testid="ui-mode-toggle"
                  onClick={() => {
                    setStudioMenuOpen(false);
                    onToggleUiMode();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left text-xs text-[#eceef2] hover:bg-[#1f2532] rounded-md transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Sliders className="w-3.5 h-3.5 text-[#e59a38]" />
                    <span>{isSimple ? 'Switch to Pro Forge' : 'Switch to Easy View'}</span>
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-[#8d96a8]">
                    {isSimple ? 'Full' : 'Clean'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="open-engine-port-button"
                  onClick={() => {
                    setStudioMenuOpen(false);
                    onOpenEnginePort();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left text-xs text-[#eceef2] hover:bg-[#1f2532] rounded-md transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Code2 className="w-3.5 h-3.5 text-[#e59a38]" />
                    <span>Three.js Port &amp; Kit</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[#8d96a8]">
                    {kitCount > 0 ? `${kitCount} saved` : '.TS'}
                  </span>
                </button>

                {!isSimple && sanityReport && (
                  <button
                    type="button"
                    onClick={() => {
                      setStudioMenuOpen(false);
                      setAuditOpen(true);
                    }}
                    className="md:hidden w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left text-xs text-[#eceef2] hover:bg-[#1f2532] rounded-md transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#3dd68c]" />
                      <span>Sanity Gate Audit</span>
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#3dd68c]">{overall}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Gemmai ∞ FMI 3.0 NeuralFMU Compact Split Action Pill (Obsidian #0b0d19 · Cyan #0095ff · Gold #d4af37) */}
          {(onExportFmu || onOpenFmuInspector) && (
            <div className="flex items-center rounded-lg border border-[#d4af37]/65 bg-[#0b0d19] overflow-hidden shrink-0 shadow-[0_0_12px_rgba(0,149,255,0.14)]">
              {onExportFmu && (
                <button
                  type="button"
                  data-testid="export-fmu-topbar-button"
                  disabled={isExportingFmu}
                  onClick={() => {
                    closeAllMenus();
                    onExportFmu();
                  }}
                  title="Export .FMU (Neural Co-Sim) — Gemmai ∞ FMI 3.0 + FMI-LS-WASM package"
                  className="flex items-center gap-1 px-1.5 sm:px-2 py-1.5 text-[11px] sm:text-xs font-semibold text-[#f3e5ab] hover:bg-[#13182e] hover:text-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isExportingFmu ? (
                    <Loader2 className="w-3.5 h-3.5 text-[#0095ff] animate-spin" />
                  ) : (
                    <Cpu className="w-3.5 h-3.5 text-[#d4af37]" />
                  )}
                  <span className="hidden md:inline">.FMU</span>
                </button>
              )}
              {onOpenFmuInspector && (
                <button
                  type="button"
                  data-testid="open-fmu-inspector-topbar-button"
                  aria-pressed={fmuInspectorOpen}
                  onClick={() => {
                    closeAllMenus();
                    onOpenFmuInspector();
                  }}
                  title="Open Drop .FMU / Live 144 Hz Co-Sim Inspector (Gemmai ∞)"
                  className={`flex items-center gap-1 px-1.5 sm:px-2 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    onExportFmu ? 'border-l border-[#d4af37]/40 ' : ''
                  }${
                    fmuInspectorOpen
                      ? 'bg-[#0095ff] text-[#0b0d19]'
                      : 'bg-[#0e1224] text-[#5cc2ff] hover:bg-[#14203d] hover:text-white'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Co-Sim</span>
                </button>
              )}
            </div>
          )}

          {/* Primary Export CTA */}
          <div className="relative">
            <button
              type="button"
              data-testid="export-menu-button"
              onClick={() => {
                const willOpen = !exportOpen;
                closeAllMenus();
                setExportOpen(willOpen);
              }}
              aria-expanded={exportOpen}
              aria-label="Export 3D Asset"
              className="flex items-center gap-1 px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg text-[#111317] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: profession.accentHex }}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {exportOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-[#141820] border border-[#2a303d] rounded-lg p-1.5 shadow-xl z-30">
                <button
                  type="button"
                  data-testid="export-elysium-lods"
                  onClick={() => {
                    setExportOpen(false);
                    onExportElysium();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#f4f6fa] hover:bg-[#1f2532] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span className="font-semibold flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5 text-[#e59a38]" />
                    <span>ELYSIUM Multi-LOD (.glb)</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[#3dd68c]">LOD0–2</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onOpenEnginePort();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#eceef2] hover:bg-[#1f2532] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span className="font-medium flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-[#e59a38]" />
                    <span>Three.js .TS Module &amp; Kit</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[#8d96a8]">Pure Three</span>
                </button>
                <button
                  type="button"
                  data-testid="export-glb-json-button"
                  onClick={() => {
                    setExportOpen(false);
                    onExportGlb();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#eceef2] hover:bg-[#1f2532] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span className="font-medium">Export .GLB + .JSON</span>
                  <span className="font-mono-tabular text-[10px] text-[#8d96a8]">Mesh + Sidecar</span>
                </button>
                {(onExportFmu || onOpenFmuInspector) && (
                  <div className="my-1 border-t border-[#d4af37]/35 pt-1 space-y-1">
                    {onExportFmu && (
                      <button
                        type="button"
                        data-testid="export-fmu-menu-button"
                        disabled={isExportingFmu}
                        onClick={() => {
                          setExportOpen(false);
                          onExportFmu();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs bg-[#0b0d19] border border-[#d4af37]/50 hover:border-[#0095ff] text-[#f5ecd0] hover:text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span className="font-semibold flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-[#d4af37]" />
                          <span>Export .FMU (Neural Co-Sim)</span>
                        </span>
                        <span className="font-mono-tabular text-[10px] text-[#0095ff]">FMI 3.0 · WASM</span>
                      </button>
                    )}
                    {onOpenFmuInspector && (
                      <button
                        type="button"
                        data-testid="open-fmu-inspector-menu-button"
                        onClick={() => {
                          setExportOpen(false);
                          onOpenFmuInspector();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs bg-[#0b0d19] border border-[#0095ff]/45 hover:border-[#d4af37] text-[#bfe5ff] hover:text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span className="font-medium flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-[#0095ff]" />
                          <span>Drop .FMU / Co-Sim Inspector</span>
                        </span>
                        <span className="font-mono-tabular text-[10px] text-[#d4af37]">144 Hz</span>
                      </button>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExportAtlas();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#eceef2] hover:bg-[#1f2532] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span className="font-medium flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#e59a38]" />
                    <span>4-Panel PBR Atlas</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[#8d96a8]">1024px PNG</span>
                </button>
                {onExportPdf && (
                  <button
                    type="button"
                    data-testid="export-engineering-pdf"
                    onClick={() => {
                      setExportOpen(false);
                      onExportPdf();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#f4f6fa] hover:bg-[#1f2532] rounded-md transition-colors whitespace-nowrap cursor-pointer border-t border-[#222938] mt-1 pt-2"
                  >
                    <span className="font-semibold flex items-center gap-1.5">
                      <Download className="w-3.5 h-3.5 text-[#3dd68c]" />
                      <span>Engineering Report (.pdf)</span>
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#3dd68c]">BOM + Spec</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Expandable Sanity Gate 5-Point Checklist Popover */}
          {auditOpen && sanityReport && (
            <div
              data-testid="sanity-gate-popover"
              className="absolute right-0 top-full mt-2 w-[min(350px,calc(100vw-24px))] bg-[#141820] border border-[#2a303d] rounded-lg p-3.5 shadow-xl z-30"
            >
              <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[#242a36]">
                <span className="text-xs font-semibold text-[#f2f4f8]">Pre-Export Sanity Gate</span>
                <span className="font-mono-tabular text-[11px] text-[#98a2b3]">
                  {sanityReport.triangles.toLocaleString()} tris · {sanityReport.drawCalls} calls
                </span>
              </div>
              <ul className="space-y-2">
                {sanityReport.checks.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-2 text-xs">
                    <div className="flex items-start gap-2 min-w-0">
                      {item.status === 'PASS' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#3dd68c] shrink-0 mt-0.5" />
                      ) : item.status === 'WARN' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-[#f0b44c] shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-[#f46b6b] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[#e6eaf0] font-medium leading-tight">{item.label}</div>
                        <div className="font-mono-tabular text-[11px] text-[#8993a4] mt-0.5">{item.detail}</div>
                      </div>
                    </div>
                    <span
                      className={`font-mono-tabular text-[10px] font-semibold shrink-0 ${
                        item.status === 'PASS'
                          ? 'text-[#3dd68c]'
                          : item.status === 'WARN'
                            ? 'text-[#f0b44c]'
                            : 'text-[#f46b6b]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Co-Designer Prompt Drawer (opens only on tap so mobile header stays compact) */}
      {mobilePromptOpen && (
        <div className="sm:hidden mt-1.5 bg-[#12151b] border border-[#262b36] rounded-xl p-2 shadow-xl pointer-events-auto">
          {renderPromptForm('flex w-full items-center')}
        </div>
      )}

      {coDesignError && (() => {
        const notice = parseCodesignNotice(coDesignError);
        const isAmber = notice.tone === 'amber';
        const canRetry = notice.retryable && !isSynthesizing && (prompt.trim().length > 0 || Boolean(photoFile));
        return (
          <div
            role="alert"
            className={`max-w-[500px] mx-auto mt-2.5 flex items-center gap-3 bg-[#151820] border ${
              isAmber ? 'border-[#5a4320]' : 'border-[#5a292d]'
            } rounded-lg pl-3 pr-2 py-2 shadow-2xl pointer-events-auto`}
          >
            <div
              className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${
                isAmber
                  ? 'bg-[#2a2011] border-[#664b21] text-[#f0b44c]'
                  : 'bg-[#281517] border-[#632c30] text-[#f47b7f]'
              }`}
            >
              {isAmber ? <Clock className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[12px] font-semibold text-[#f2f4f8] leading-tight">
                {notice.title}
              </div>
              <div className="text-[11px] text-[#a3acbe] leading-snug mt-0.5 truncate sm:whitespace-normal">
                {notice.body}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {canRetry && (
                <button
                  type="button"
                  onClick={() => onCoDesignSubmit(prompt, photoFile)}
                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#232938] border border-[#3a455e] text-[#eef2f8] hover:bg-[#2d3548] hover:border-[#4f5d7e] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClearError}
                aria-label="Dismiss error"
                className="p-1.5 rounded-md text-[#8590a6] hover:text-white hover:bg-[#222836] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })()}
    </header>
  );
}
