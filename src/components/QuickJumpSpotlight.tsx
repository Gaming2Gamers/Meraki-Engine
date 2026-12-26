import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  CornerDownLeft,
  Grid2x2,
  Pin,
  Search,
  Star,
  X,
} from 'lucide-react';
import {
  buildProceduralCatalog,
  isCatalogEntryActive,
  ProceduralCatalogEntry,
} from '../customAssets/catalog';
import {
  getDepartmentForEntry,
  LIBRARY_DEPARTMENTS,
  LibraryDepartmentId,
  LibraryPrefsState,
  searchQuickJumpEntries,
} from '../config/libraryPrefs';
import {
  HomeDepotSkuRecord,
  searchHomeDepotSkus,
  synthesizeRecipeForHomeDepotSku,
  TOTAL_HOME_DEPOT_SKU_COUNT,
} from '../config/homeDepotSkuCatalog';
import { SavedKitBlueprint } from '../export/threeCodegen';
import { ProceduralRecipe } from '../types/recipe';
import { DepartmentIcon } from './ProceduralLibraryDrawer';

interface QuickJumpSpotlightProps {
  open: boolean;
  activeRecipe: ProceduralRecipe;
  savedBlueprints: SavedKitBlueprint[];
  prefs: LibraryPrefsState;
  onClose: () => void;
  onOpenSideShelf: (departmentId?: LibraryDepartmentId | null) => void;
  onSelectRecipe: (recipe: ProceduralRecipe, entryId?: string) => void;
  onToggleFavorite: (entryId: string) => void;
  onTogglePinAsset: (assetId: string, label: string) => void;
}

export function QuickJumpSpotlight({
  open,
  activeRecipe,
  savedBlueprints,
  prefs,
  onClose,
  onOpenSideShelf,
  onSelectRecipe,
  onToggleFavorite,
  onTogglePinAsset,
}: QuickJumpSpotlightProps) {
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setHighlightedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 25);
    }
  }, [open]);

  const allEntries = useMemo(() => buildProceduralCatalog(savedBlueprints), [savedBlueprints]);
  const entryById = useMemo(() => {
    const map = new Map<string, ProceduralCatalogEntry>();
    for (const e of allEntries) map.set(e.id, e);
    return map;
  }, [allEntries]);

  const results = useMemo(
    () => searchQuickJumpEntries(allEntries, query, 9),
    [allEntries, query],
  );

  const skuMatches = useMemo(
    () => (query.trim().length >= 2 ? searchHomeDepotSkus({ query, limit: 6, offset: 0 }) : null),
    [query],
  );

  const recentEntries = useMemo(
    () =>
      prefs.recentIds
        .map((id) => entryById.get(id))
        .filter((e): e is ProceduralCatalogEntry => Boolean(e))
        .slice(0, 5),
    [prefs.recentIds, entryById],
  );

  const favoriteEntries = useMemo(
    () =>
      prefs.favoriteIds
        .map((id) => entryById.get(id))
        .filter((e): e is ProceduralCatalogEntry => Boolean(e))
        .slice(0, 5),
    [prefs.favoriteIds, entryById],
  );

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query]);

  if (!open) return null;

  const isTyping = query.trim().length > 0;

  const selectAndClose = (entry: ProceduralCatalogEntry) => {
    onSelectRecipe(entry.defaultRecipe, entry.id);
    onClose();
  };

  const selectSkuAndClose = (sku: HomeDepotSkuRecord) => {
    onSelectRecipe(synthesizeRecipeForHomeDepotSku(sku.index), `custom:${sku.targetAssetId}`);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick-Jump Asset Spotlight"
      data-testid="quick-jump-spotlight"
      className="fixed inset-0 z-40 flex items-start justify-center pt-[74px] px-3 bg-[#090c12]/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] bg-[#12161f] border border-[#313c52] rounded-xl shadow-2xl overflow-hidden">
        {/* Top Instant Input */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#222a3a] bg-[#161b26]">
          <Search className="w-4 h-4 text-[#e59a38] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && results.length > 0) {
                e.preventDefault();
                setHighlightedIdx((idx) => (idx + 1) % results.length);
              } else if (e.key === 'ArrowUp' && results.length > 0) {
                e.preventDefault();
                setHighlightedIdx((idx) => (idx - 1 + results.length) % results.length);
              } else if (e.key === 'Enter') {
                if (results.length > 0) {
                  e.preventDefault();
                  selectAndClose(results[Math.min(highlightedIdx, results.length - 1)]);
                } else if (skuMatches && skuMatches.items.length > 0) {
                  e.preventDefault();
                  selectSkuAndClose(skuMatches.items[0]);
                }
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            data-testid="quick-jump-input"
            placeholder="Quick jump — house, solar, H2.5AZ, 24kW, HD-14-, 747..."
            aria-label="Quick jump search"
            className="flex-1 bg-transparent text-sm text-[#f4f6fa] placeholder-[#727f95] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear quick jump search"
              className="p-1 text-[#8592a8] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenSideShelf(null)}
            data-testid="quick-jump-open-shelf"
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#1e2535] border border-[#323e56] text-[#dce2ee] hover:text-white hover:border-[#536589] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Grid2x2 className="w-3 h-3 text-[#e59a38]" />
            <span>Side Shelf</span>
          </button>
        </div>

        {/* Body: Empty State (Recent + Favorites + Departments) OR Ranked Instant Results */}
        <div className="max-h-[380px] overflow-y-auto forge-scroll p-3">
          {!isTyping ? (
            <div className="space-y-3.5">
              {favoriteEntries.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9aa6bc] mb-1.5 px-1">
                    <Star className="w-3 h-3 text-[#f59e0b]" />
                    <span>Favorites</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {favoriteEntries.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => selectAndClose(entry)}
                        className="px-2.5 py-1 text-xs font-medium rounded-md bg-[#19202e] border border-[#2c374d] text-[#e5ebf5] hover:border-[#f59e0b] hover:text-white transition-colors cursor-pointer"
                      >
                        {entry.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {recentEntries.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9aa6bc] mb-1.5 px-1">
                    <Clock className="w-3 h-3 text-[#7da4e0]" />
                    <span>Recent</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentEntries.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => selectAndClose(entry)}
                        className="px-2.5 py-1 text-xs font-medium rounded-md bg-[#171d29] border border-[#293245] text-[#d5deed] hover:border-[#526587] hover:text-white transition-colors cursor-pointer"
                      >
                        {entry.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="text-[11px] font-semibold text-[#9aa6bc] mb-1.5 px-1">
                  Browse a Department
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {LIBRARY_DEPARTMENTS.map((dept) => (
                    <button
                      key={dept.id}
                      type="button"
                      data-testid={`quick-dept-${dept.id}`}
                      onClick={() => onOpenSideShelf(dept.id)}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-md bg-[#161c27] border border-[#273145] hover:border-[#4b5d80] hover:bg-[#1c2332] text-left transition-colors cursor-pointer"
                    >
                      <DepartmentIcon
                        deptId={dept.id}
                        className="w-3.5 h-3.5 shrink-0"
                        color={dept.accentHex}
                      />
                      <span className="text-[11px] font-medium text-[#e4eaf4] truncate">
                        {dept.shortLabel}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : results.length === 0 && (!skuMatches || skuMatches.items.length === 0) ? (
            <div className="py-8 text-center text-xs text-[#8b96ab]">
              No matching assets or Home Depot SKUs for "{query}". Try house, H2.5AZ, 24kW, solar, or 747.
            </div>
          ) : (
            <div className="space-y-1" data-testid="quick-jump-results">
              {results.map((entry, idx) => {
                const isHighlighted = idx === highlightedIdx;
                const active = isCatalogEntryActive(entry, activeRecipe);
                const isFav = prefs.favoriteIds.includes(entry.id);
                const customAssetId =
                  entry.kind === 'custom_forge' ? entry.defaultRecipe.customAssetId : undefined;
                const isPinned = Boolean(
                  customAssetId && prefs.pinnedAssetIds.includes(customAssetId),
                );
                const dept = getDepartmentForEntry(entry);

                return (
                  <div
                    key={entry.id}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-md border transition-colors ${
                      isHighlighted
                        ? 'bg-[#1e2636] border-[#e59a38]/75'
                        : 'bg-[#151a24] border-transparent hover:bg-[#19202d]'
                    }`}
                  >
                    <DepartmentIcon
                      deptId={dept.id}
                      className="w-4 h-4 shrink-0"
                      color={dept.accentHex}
                    />
                    <button
                      type="button"
                      data-testid={`quick-result-${entry.id}`}
                      onClick={() => selectAndClose(entry)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#f3f6fb] truncate">
                          {entry.shortLabel}
                        </span>
                        {active && (
                          <span className="text-[10px] text-[#e59a38] font-medium shrink-0">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8390a6] truncate">
                        {entry.name} · {entry.category}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(entry.id)}
                        aria-label={isFav ? `Unstar ${entry.shortLabel}` : `Star ${entry.shortLabel}`}
                        className={`p-1 rounded cursor-pointer ${
                          isFav ? 'text-[#f59e0b]' : 'text-[#6a768c] hover:text-[#f59e0b]'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                      {customAssetId && !entry.isSubPart && (
                        <button
                          type="button"
                          onClick={() => onTogglePinAsset(customAssetId, entry.shortLabel)}
                          aria-label={
                            isPinned ? `Unpin ${entry.shortLabel}` : `Pin ${entry.shortLabel}`
                          }
                          className={`p-1 rounded cursor-pointer ${
                            isPinned ? 'text-[#38bdf8]' : 'text-[#6a768c] hover:text-[#38bdf8]'
                          }`}
                        >
                          <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
                        </button>
                      )}
                      {isHighlighted && (
                        <span className="ml-1 text-[10px] text-[#98a4b8] flex items-center gap-0.5">
                          <CornerDownLeft className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {skuMatches && skuMatches.items.length > 0 && (
                <div className="pt-2 mt-1.5 border-t border-[#232c3d] space-y-1" data-testid="quick-jump-sku-results">
                  <div className="flex items-center justify-between px-1 text-[10.5px] text-[#9aa6bc]">
                    <span>
                      Home Depot 26-Aisle SKUs ({skuMatches.totalMatches.toLocaleString()} matches)
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenSideShelf('construction_hardware')}
                      className="text-[#fb923c] hover:text-orange-200 font-medium cursor-pointer"
                    >
                      Open 35,100-SKU Shelf →
                    </button>
                  </div>
                  {skuMatches.items.map((sku) => (
                    <button
                      key={sku.skuNumber}
                      type="button"
                      data-testid={`quick-sku-result-${sku.skuNumber}`}
                      onClick={() => selectSkuAndClose(sku)}
                      className="w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md bg-[#151a24] hover:bg-[#1b2230] border border-[#232c3d] text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#f3f6fb] truncate">
                          {sku.title}
                        </div>
                        <div className="text-[10.5px] font-mono tabular-nums text-[#8390a6] truncate">
                          {sku.skuNumber} · {sku.locationTag}
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-semibold text-emerald-300 shrink-0">
                        ${sku.priceUsd.toLocaleString()}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clean Footer */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-[#222a3a] bg-[#141923] text-[11px] text-[#7e8a9f]">
          <span>↑↓ Select · Enter Load · Esc Close</span>
          <span className="font-mono tabular-nums">
            {allEntries.length} builders · {TOTAL_HOME_DEPOT_SKU_COUNT.toLocaleString()} SKUs
          </span>
        </div>
      </div>
    </div>
  );
}
