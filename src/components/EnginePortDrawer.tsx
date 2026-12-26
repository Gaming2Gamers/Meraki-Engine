import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  Check,
  Code2,
  Copy,
  Cpu,
  Download,
  FileCode2,
  FileJson,
  FolderArchive,
  Package,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  generateCorePrimitivesModule,
  generateEngineKitBundle,
  generateStandaloneThreeModule,
  parseImportedRecipeJson,
  SavedKitBlueprint,
  slugifyFilename,
  toPascalIdentifier,
  triggerTextDownload,
} from '../export/threeCodegen';
import { ProceduralRecipe, SanityGateReport, SynthesizedColliderSet } from '../types/recipe';

type PortTab = 'three_module' | 'recipe_json' | 'kit_shelf';

interface EnginePortDrawerProps {
  open: boolean;
  recipe: ProceduralRecipe;
  colliders: SynthesizedColliderSet | null;
  sanityReport: SanityGateReport | null;
  kitBlueprints: SavedKitBlueprint[];
  onClose: () => void;
  onImportRecipe: (recipe: ProceduralRecipe) => void;
  onSaveToKit: (customName?: string) => void;
  onLoadFromKit: (blueprint: SavedKitBlueprint) => void;
  onDeleteFromKit: (id: string) => void;
  onToast: (msg: string) => void;
  onExportFmu?: () => void;
  onOpenFmuInspector?: () => void;
  isExportingFmu?: boolean;
}

export function EnginePortDrawer({
  open,
  recipe,
  colliders,
  sanityReport,
  kitBlueprints,
  onClose,
  onImportRecipe,
  onSaveToKit,
  onLoadFromKit,
  onDeleteFromKit,
  onToast,
  onExportFmu,
  onOpenFmuInspector,
  isExportingFmu = false,
}: EnginePortDrawerProps) {
  const [activeTab, setActiveTab] = useState<PortTab>('three_module');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [importDraft, setImportDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [kitNameInput, setKitNameInput] = useState('');
  const jsonFileRef = useRef<HTMLInputElement | null>(null);

  const standaloneTs = useMemo(
    () => generateStandaloneThreeModule(recipe, colliders),
    [recipe, colliders],
  );

  const liveRecipeJson = useMemo(() => JSON.stringify(recipe, null, 2), [recipe]);

  if (!open) return null;

  const fnName = `create${toPascalIdentifier(recipe.name)}`;
  const fileSlug = slugifyFilename(recipe.name);

  const copyText = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast(`Copied ${label} to clipboard`);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      onToast('Clipboard unavailable — use Download instead');
    }
  };

  const handleDownloadStandalone = () => {
    const filename = `${fileSlug}.ts`;
    triggerTextDownload(standaloneTs, filename, 'text/typescript;charset=utf-8');
    onToast(`Downloaded standalone Three.js module: ${filename}`);
  };

  const handleDownloadPrimitives = () => {
    const code = generateCorePrimitivesModule();
    triggerTextDownload(code, 'merakiPrimitives.ts', 'text/typescript;charset=utf-8');
    onToast('Downloaded reusable core toolbox: merakiPrimitives.ts');
  };

  const handleDownloadRecipeJson = () => {
    const filename = `${fileSlug}_seed${recipe.seed}.recipe.json`;
    triggerTextDownload(liveRecipeJson, filename, 'application/json;charset=utf-8');
    onToast(`Downloaded recipe JSON: ${filename}`);
  };

  const handleApplyImport = () => {
    const raw = importDraft.trim();
    if (!raw) {
      setImportError('Paste a ProceduralRecipe JSON or .meraki.json sidecar first.');
      return;
    }
    const res = parseImportedRecipeJson(raw);
    if (res.error || !res.recipe) {
      setImportError(res.error ?? 'Could not parse recipe JSON.');
      return;
    }
    setImportError(null);
    onImportRecipe(res.recipe);
    onToast(`Loaded parametric recipe: ${res.recipe.name}`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      setImportDraft(text);
      const res = parseImportedRecipeJson(text);
      if (res.error || !res.recipe) {
        setImportError(res.error ?? 'Invalid recipe file');
      } else {
        setImportError(null);
        onImportRecipe(res.recipe);
        onToast(`Imported ${res.recipe.name} from ${file.name}`);
      }
    };
    reader.readAsText(file);
  };

  const handleExportKitBundle = () => {
    if (kitBlueprints.length === 0) {
      onToast('Save at least one asset to the Kit Shelf first');
      return;
    }
    const bundle = generateEngineKitBundle(kitBlueprints);
    triggerTextDownload(bundle.tsCode, 'merakiAssetKit.ts', 'text/typescript;charset=utf-8');
    window.setTimeout(() => {
      triggerTextDownload(bundle.jsonManifest, 'merakiAssetKit.manifest.json', 'application/json;charset=utf-8');
    }, 180);
    onToast(`Exported Engine Kit (${kitBlueprints.length} assets): merakiAssetKit.ts + manifest`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Three.js Engine Port & Parametric Toolbox"
      data-testid="engine-port-drawer"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-[#090b0f]/80"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[960px] max-h-[86vh] flex flex-col bg-[#12151b] border border-[#2c3342] rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#222733] bg-[#151922]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Code2 className="w-4 h-4 text-[#e59a38] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#f2f4f8] tracking-tight truncate">
                Three.js Engine Port &amp; Parametric Toolbox
              </h2>
              <p className="text-[11px] text-[#8a94a6] truncate">
                Zero-dependency pure <code className="font-mono-tabular text-[#d4dce8]">three</code> TypeScript factories, JSON recipes &amp; reusable asset kits
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Engine Port Toolbox"
            className="p-1.5 rounded-md text-[#8e97a8] hover:text-white hover:bg-[#232936] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs + Quick Save */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-[#222733] bg-[#101319]">
          <div role="tablist" aria-label="Engine Port Tabs" className="flex items-center gap-1.5">
            {(
              [
                { id: 'three_module', label: 'Three.js Module (.ts)', icon: FileCode2 },
                { id: 'recipe_json', label: 'Recipe JSON / Import', icon: FileJson },
                { id: 'kit_shelf', label: `Engine Kit (${kitBlueprints.length})`, icon: FolderArchive },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#202633] text-[#f2f4f8] border border-[#343e52]'
                      : 'text-[#8e97a8] hover:text-[#e2e6ef] border border-transparent'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#e59a38]' : ''}`} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {onExportFmu && (
              <button
                type="button"
                data-testid="port-export-fmu-button"
                disabled={isExportingFmu}
                onClick={onExportFmu}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#0b0d19] border border-[#d4af37]/70 text-[#f3e4b2] hover:border-[#0095ff] hover:text-white disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Export .FMU (Neural Co-Sim)</span>
              </button>
            )}
            {onOpenFmuInspector && (
              <button
                type="button"
                data-testid="port-open-fmu-inspector-button"
                onClick={() => {
                  onClose();
                  onOpenFmuInspector();
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#0b0d19] border border-[#0095ff]/60 text-[#66c2ff] hover:border-[#d4af37] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-[#0095ff]" />
                <span>Drop .FMU / Co-Sim Inspector</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadPrimitives}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md bg-[#181d27] border border-[#2b3242] text-[#cfd6e3] hover:text-white hover:border-[#414c63] transition-colors whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5 text-[#e59a38]" />
              <span>Download merakiPrimitives.ts</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* TAB 1: Standalone Three.js TypeScript Module */}
          {activeTab === 'three_module' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#161b24] border border-[#252c3b] rounded-lg px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#eceef2]">
                    {fileSlug}.ts <span className="text-[#7e8799] font-normal">→ exports</span>{' '}
                    <code className="font-mono-tabular text-[#e59a38]">{fnName}(overrides?)</code>
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[#8d96a8] mt-0.5 truncate">
                    const asset = {fnName}({'{'} seed: {recipe.seed} {'}'}); scene.add(asset.root);
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText(standaloneTs, 'ts', `${fileSlug}.ts`)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#222836] text-[#eceef2] hover:bg-[#2c3445] transition-colors"
                  >
                    {copiedKey === 'ts' ? (
                      <Check className="w-3.5 h-3.5 text-[#3dd68c]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#e59a38]" />
                    )}
                    <span>{copiedKey === 'ts' ? 'Copied' : 'Copy .ts Module'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadStandalone}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#e59a38] text-[#111317] hover:bg-[#efaa4d] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .ts</span>
                  </button>
                </div>
              </div>

              <div className="relative bg-[#0c0e13] border border-[#232936] rounded-lg overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#1d222d] text-[11px] text-[#7f8899]">
                  <span className="font-mono-tabular">
                    ELYSIUM Ready · Pure Three.js · {standaloneTs.split('\n').length} lines · Rapier Colliders + VRM Sockets + Kinematic Joints
                  </span>
                  <span className="font-mono-tabular text-[#3dd68c]">
                    Sanity: {sanityReport?.overall ?? 'PASS'}
                  </span>
                </div>
                <pre
                  data-testid="standalone-ts-preview"
                  className="p-3.5 text-[11px] leading-relaxed font-mono-tabular text-[#d5dce8] overflow-auto max-h-[46vh] select-all"
                >
                  {standaloneTs}
                </pre>
              </div>
            </>
          )}

          {/* TAB 2: Live Recipe JSON + Paste/Import */}
          {activeTab === 'recipe_json' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left: Current Live Recipe JSON */}
              <div className="flex flex-col bg-[#0c0e13] border border-[#232936] rounded-lg overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#1d222d] bg-[#141821]">
                  <span className="text-xs font-semibold text-[#eceef2]">Active ProceduralRecipe JSON</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyText(liveRecipeJson, 'json', 'Recipe JSON')}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-[#222836] text-[#eceef2] hover:bg-[#2c3445]"
                    >
                      {copiedKey === 'json' ? (
                        <Check className="w-3 h-3 text-[#3dd68c]" />
                      ) : (
                        <Copy className="w-3 h-3 text-[#e59a38]" />
                      )}
                      <span>{copiedKey === 'json' ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadRecipeJson}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-[#e59a38] text-[#111317] hover:bg-[#efaa4d]"
                    >
                      <Download className="w-3 h-3" />
                      <span>.json</span>
                    </button>
                  </div>
                </div>
                <pre className="p-3.5 text-[11px] leading-relaxed font-mono-tabular text-[#cbd4e2] overflow-auto max-h-[44vh] select-all">
                  {liveRecipeJson}
                </pre>
              </div>

              {/* Right: Paste or Load JSON into Viewport */}
              <div className="flex flex-col bg-[#0c0e13] border border-[#232936] rounded-lg overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#1d222d] bg-[#141821]">
                  <span className="text-xs font-semibold text-[#eceef2]">Load / Paste Recipe JSON</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={jsonFileRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    <button
                      type="button"
                      onClick={() => jsonFileRef.current?.click()}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded bg-[#222836] text-[#eceef2] hover:bg-[#2c3445]"
                    >
                      <Upload className="w-3 h-3 text-[#e59a38]" />
                      <span>Upload .json</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportDraft(liveRecipeJson)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#1b202b] text-[#9fa8b8] hover:text-white"
                    >
                      Edit Active
                    </button>
                  </div>
                </div>

                <textarea
                  value={importDraft}
                  onChange={(e) => {
                    setImportDraft(e.target.value);
                    setImportError(null);
                  }}
                  placeholder='Paste any ProceduralRecipe JSON or .meraki.json sidecar here to live-preview & port...'
                  aria-label="Paste Recipe JSON"
                  className="flex-1 min-h-[260px] p-3.5 bg-transparent text-[11px] font-mono-tabular text-[#e2e7f0] placeholder-[#5e6778] outline-none resize-none"
                />

                {importError && (
                  <div className="px-3.5 py-2 text-[11px] text-[#f7a8ab] bg-[#261416] border-t border-[#522426]">
                    {importError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 border-t border-[#1d222d] bg-[#141821]">
                  <button
                    type="button"
                    onClick={handleApplyImport}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#e59a38] text-[#111317] hover:bg-[#efaa4d] transition-colors"
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Load into Viewport</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Local Engine Kit Shelf */}
          {activeTab === 'kit_shelf' && (
            <div className="space-y-4">
              {/* Save current asset bar */}
              <div className="flex flex-wrap items-center gap-2.5 bg-[#161b24] border border-[#252c3b] rounded-lg p-3">
                <input
                  type="text"
                  value={kitNameInput}
                  onChange={(e) => setKitNameInput(e.target.value)}
                  placeholder={`Asset name (default: ${recipe.name})`}
                  aria-label="Blueprint name for Kit Shelf"
                  className="flex-1 min-w-[200px] bg-[#0c0e13] border border-[#282f3d] rounded-md px-3 py-1.5 text-xs text-[#eceef2] placeholder-[#687182] outline-none focus:border-[#e59a38]"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSaveToKit(kitNameInput.trim() || undefined);
                    setKitNameInput('');
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#e59a38] text-[#111317] hover:bg-[#efaa4d] transition-colors whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save Current to Kit</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportKitBundle}
                  disabled={kitBlueprints.length === 0}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#222836] text-[#eceef2] hover:bg-[#2c3445] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#e59a38]" />
                  <span>Export Full Kit ({kitBlueprints.length})</span>
                </button>
              </div>

              {/* Saved Blueprints List */}
              {kitBlueprints.length === 0 ? (
                <div className="text-center py-10 px-4 bg-[#0f1218] border border-dashed border-[#283040] rounded-lg">
                  <FolderArchive className="w-6 h-6 text-[#687285] mx-auto mb-2" />
                  <div className="text-xs font-medium text-[#cfd6e3]">Your Three.js Engine Kit Shelf is empty</div>
                  <p className="text-[11px] text-[#7c8698] mt-1 max-w-md mx-auto">
                    Tune any asset in the studio, click <strong className="text-[#eceef2]">Save Current to Kit</strong>, and batch-export all your parametric prefabs as a single TypeScript registry + JSON manifest.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {kitBlueprints.map((bp) => {
                    const slug = slugifyFilename(bp.recipe.name);
                    return (
                      <div
                        key={bp.id}
                        className="flex flex-col justify-between gap-2.5 bg-[#151922] border border-[#262d3c] rounded-lg p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#f2f4f8] truncate">{bp.recipe.name}</div>
                            <div className="font-mono-tabular text-[11px] text-[#8690a2] mt-0.5">
                              {bp.recipe.family} · Seed {bp.recipe.seed} · {bp.boundsLabel}
                            </div>
                          </div>
                          <span
                            className={`font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                              bp.sanityOverall === 'PASS'
                                ? 'text-[#3dd68c] border-[#264b3b] bg-[#13221c]'
                                : 'text-[#f0b44c] border-[#4f3d1c] bg-[#241d11]'
                            }`}
                          >
                            {bp.sanityOverall}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#222836]">
                          <span className="font-mono-tabular text-[10px] text-[#757f91]">
                            {bp.triangles.toLocaleString()} tris
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onLoadFromKit(bp);
                                onClose();
                              }}
                              className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#222836] text-[#eceef2] hover:bg-[#2c3445]"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const code = generateStandaloneThreeModule(bp.recipe, bp.colliders);
                                triggerTextDownload(code, `${slug}.ts`, 'text/typescript;charset=utf-8');
                                onToast(`Downloaded ${slug}.ts`);
                              }}
                              className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#1b212d] border border-[#2d3546] text-[#e59a38] hover:text-[#f2b35d]"
                            >
                              .ts
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFromKit(bp.id)}
                              aria-label={`Remove ${bp.recipe.name} from kit`}
                              className="p-1 rounded text-[#8a93a6] hover:text-[#f46b6b] hover:bg-[#261618]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
