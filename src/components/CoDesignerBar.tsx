import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Download,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Send,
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
  onSelectProfession: (professionId: ProfessionId) => void;
  onToggleUiMode: () => void;
  onCoDesignSubmit: (prompt: string, imageFile: File | null) => void;
  onClearError: () => void;
  onOpenLibrary: () => void;
  onOpenQuickJump: () => void;
  onOpenEnginePort: () => void;
  onExportElysium: () => void;
  onExportGlb: () => void;
  onExportAtlas: () => void;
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
  onSelectProfession,
  onToggleUiMode,
  onCoDesignSubmit,
  onClearError,
  onOpenLibrary,
  onOpenQuickJump,
  onOpenEnginePort,
  onExportElysium,
  onExportGlb,
  onExportAtlas,
}: CoDesignerBarProps) {
  const [prompt, setPrompt] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [professionMenuOpen, setProfessionMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() && !photoFile) return;
    onCoDesignSubmit(prompt, photoFile);
  };

  const overall = sanityReport?.overall ?? 'PASS';
  const statusColor =
    overall === 'PASS'
      ? 'text-[#3dd68c] border-[#264b3b] bg-[#13221c]'
      : overall === 'WARN'
        ? 'text-[#f0b44c] border-[#4f3d1c] bg-[#241d11]'
        : 'text-[#f46b6b] border-[#522426] bg-[#261314]';

  const isSimple = uiMode === 'simple';

  return (
    <header className="fixed top-0 left-0 right-0 z-20 px-2.5 sm:px-4 pt-2.5 sm:pt-3 pointer-events-none">
      <div className="max-w-[1380px] mx-auto flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3 lg:gap-4 bg-[#12151b] border border-[#262b36] rounded-lg px-3 sm:px-4 py-2 pointer-events-auto shadow-lg">
        {/* Zone 1: Brand Wordmark + Profession Workspace Switcher */}
        <div className="flex items-center gap-2.5 shrink-0 relative">
          <span className="text-[13px] sm:text-[15px] font-bold tracking-tight text-[#f2f4f8] whitespace-nowrap">
            MERAKI GENESIS FORGE <span style={{ color: profession.accentHex }}>∞</span>
          </span>

          <div className="relative">
            <button
              type="button"
              data-testid="profession-switcher-button"
              aria-expanded={professionMenuOpen}
              aria-label={`Active workspace: ${profession.label}. Click to switch profession studio`}
              onClick={() => {
                setProfessionMenuOpen((v) => !v);
                setAuditOpen(false);
                setExportOpen(false);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-md bg-[#1a1f2b] border border-[#313b4f] hover:border-[#536486] text-[#eef1f7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5 shrink-0" style={{ color: profession.accentHex }} />
              <span>{profession.shortLabel}</span>
              <ChevronDown className="w-3 h-3 opacity-75" />
            </button>

            {professionMenuOpen && (
              <div
                data-testid="profession-switcher-menu"
                className="absolute left-0 top-full mt-2 w-[360px] bg-[#141820] border border-[#2a3140] rounded-lg p-2 shadow-2xl z-40"
              >
                <div className="flex items-center justify-between px-2 pb-1.5 mb-1.5 border-b border-[#232a38]">
                  <span className="text-[11px] font-semibold text-[#eef1f7]">
                    Choose Your Studio Workspace
                  </span>
                  <span className="text-[10.5px] text-[#8893a6]">Tailored bench &amp; lighting</span>
                </div>
                <div className="grid grid-cols-1 gap-1 max-h-[75vh] overflow-y-auto forge-scroll pr-0.5">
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
                          <span className="text-[10px] font-mono text-[#8e99ad]">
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

          <span className="hidden 2xl:inline text-xs text-[#7c8596] whitespace-nowrap max-w-[160px] truncate">
            {assetName}
          </span>
        </div>

        {/* Zone 2: Prompt / Photo Co-Designer Bar */}
        <form onSubmit={handleSubmit} className="order-3 lg:order-2 w-full lg:w-auto lg:flex-1 lg:max-w-[500px] flex items-center gap-2">
          <div className="relative flex-1 flex items-center bg-[#0c0e12] border border-[#282e3a] rounded-md focus-within:border-[#e59a38] transition-colors">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={profession.promptPlaceholder}
              aria-label="Co-Designer Asset Prompt"
              className="w-full bg-transparent text-xs text-[#eceef2] placeholder-[#687182] px-3 py-2 outline-none"
            />
            {photoFile && (
              <div className="flex items-center gap-1 pr-2 text-[11px] text-[#e59a38] shrink-0">
                <span className="max-w-[88px] truncate">{photoFile.name}</span>
                <button
                  type="button"
                  onClick={() => setPhotoFile(null)}
                  aria-label="Remove reference photo"
                  className="p-0.5 hover:text-white"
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
              className="px-2.5 py-2 text-[#8d96a8] hover:text-[#f2f4f8] border-l border-[#222732] transition-colors shrink-0"
            >
              <ImageIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="submit"
            disabled={isSynthesizing || (!prompt.trim() && !photoFile)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#202530] text-[#eceef2] hover:bg-[#2a3140] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {isSynthesizing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" style={{ color: profession.accentHex }} />
            )}
            <span>{isSimple ? 'Create' : 'Synthesize'}</span>
          </button>
        </form>

        {/* Zone 3: Mode-Aware Actions (Simple Studio vs. Full Pro Forge) */}
        <div className="order-2 lg:order-3 flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
          {!isSimple && (
            <button
              type="button"
              onClick={() => {
                setAuditOpen((v) => !v);
                setExportOpen(false);
                setProfessionMenuOpen(false);
              }}
              aria-expanded={auditOpen}
              aria-label="Pre-Export Sanity Gate Audit"
              data-testid="sanity-gate-button"
              className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold border rounded-md transition-colors whitespace-nowrap shrink-0 ${statusColor}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sanity Gate:</span>
              <span>{overall}</span>
              <ChevronDown className="w-3 h-3 opacity-75" />
            </button>
          )}

          <div className="flex items-center rounded-md border border-[#2f3749] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => {
                setAuditOpen(false);
                setExportOpen(false);
                setProfessionMenuOpen(false);
                onOpenLibrary();
              }}
              aria-pressed={libraryOpen}
              data-testid="open-library-button"
              title="Toggle Keep-Open Live Library Shelf"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                libraryOpen
                  ? 'bg-[#263044] text-white'
                  : 'bg-[#1a1f2b] text-[#eceef2] hover:bg-[#232a3a]'
              }`}
            >
              <Grid2x2 className="w-3.5 h-3.5" style={{ color: profession.accentHex }} />
              <span>Library</span>
              <span className="font-mono-tabular text-[10px] text-[#aeb9cc]">
                {libraryCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuditOpen(false);
                setExportOpen(false);
                setProfessionMenuOpen(false);
                onOpenQuickJump();
              }}
              data-testid="open-quick-jump-button"
              aria-label="Quick Jump Asset Search"
              title="Quick Jump Spotlight (/ or K)"
              className="px-2 py-1.5 sm:py-2 bg-[#161b26] border-l border-[#2a3345] text-[#a7b3c7] hover:text-white hover:bg-[#232a3a] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>

          {!isSimple && (
            <button
              type="button"
              onClick={() => {
                setAuditOpen(false);
                setExportOpen(false);
                setProfessionMenuOpen(false);
                onOpenEnginePort();
              }}
              data-testid="open-engine-port-button"
              className="flex items-center gap-1.5 px-2.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold rounded-md bg-[#1a1f2b] border border-[#2f3749] text-[#eceef2] hover:bg-[#232a3a] hover:border-[#434e66] transition-colors whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5 text-[#e59a38]" />
              <span>Three.js Port</span>
              {kitCount > 0 && (
                <span className="font-mono-tabular text-[10px] px-1 rounded bg-[#2a3245] text-[#e59a38]">
                  {kitCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            data-testid="ui-mode-toggle"
            onClick={() => {
              setAuditOpen(false);
              setExportOpen(false);
              setProfessionMenuOpen(false);
              onToggleUiMode();
            }}
            title={isSimple ? 'Switch to full Pro Forge engineering controls' : 'Switch to streamlined Easy Studio controls'}
            className="flex items-center gap-1 px-2.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium rounded-md bg-[#171c26] border border-[#2d3546] text-[#cfd6e4] hover:text-white hover:border-[#4c5b78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{isSimple ? 'Pro Tools' : 'Easy View'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setExportOpen((v) => !v);
                setAuditOpen(false);
                setProfessionMenuOpen(false);
              }}
              aria-expanded={exportOpen}
              className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold rounded-md text-[#111317] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: profession.accentHex }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {exportOpen && (
              <div className="absolute right-0 mt-2 w-76 bg-[#141820] border border-[#2a303d] rounded-lg p-1.5 shadow-xl z-30">
                <button
                  type="button"
                  data-testid="export-elysium-lods"
                  onClick={() => {
                    setExportOpen(false);
                    onExportElysium();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#f4f6fa] hover:bg-[#1f2532] rounded-md transition-colors whitespace-nowrap"
                >
                  <span className="font-semibold flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5 text-[#e59a38]" />
                    <span>ELYSIUM Multi-LOD (.glb)</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[#3dd68c]">LOD0–2 + Rapier</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onOpenEnginePort();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#eceef2] hover:bg-[#1f2532] rounded-md transition-colors whitespace-nowrap"
                >
                  <span className="font-medium flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-[#e59a38]" />
                    <span>Three.js .TS Module &amp; Kit</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[#8d96a8]">Pure Three</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExportGlb();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#eceef2] hover:bg-[#1f2532] rounded-md transition-colors whitespace-nowrap"
                >
                  <span className="font-medium">Export .GLB + .JSON</span>
                  <span className="font-mono-tabular text-[10px] text-[#8d96a8]">Mesh + Sidecar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExportAtlas();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#eceef2] hover:bg-[#1f2532] rounded-md transition-colors whitespace-nowrap"
                >
                  <span className="font-medium flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#e59a38]" />
                    <span>4-Panel PBR Atlas</span>
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[#8d96a8]">1024px PNG</span>
                </button>
              </div>
            )}
          </div>

          {/* Expandable Sanity Gate 5-Point Checklist Popover */}
          {auditOpen && sanityReport && (
            <div
              data-testid="sanity-gate-popover"
              className="absolute right-0 top-full mt-2 w-[350px] bg-[#141820] border border-[#2a303d] rounded-lg p-3.5 shadow-xl z-30"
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
