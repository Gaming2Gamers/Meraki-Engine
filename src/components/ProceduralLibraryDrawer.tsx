import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Armchair,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  CornerDownRight,
  Cpu,
  Droplets,
  Gauge,
  Grid2x2,
  HeartPulse,
  Music,
  Pin,
  Plane,
  Search,
  Shield,
  Sparkles,
  Sprout,
  Star,
  Stethoscope,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  buildProceduralCatalog,
  isCatalogEntryActive,
  ProceduralCatalogEntry,
} from '../customAssets/catalog';
import {
  getDepartmentForEntry,
  groupMainEntriesByDepartment,
  LIBRARY_DEPARTMENTS,
  LibraryDepartmentId,
  LibraryPrefsState,
  searchQuickJumpEntries,
} from '../config/libraryPrefs';
import { getAssetLifespanProfile } from '../config/consumableLifespans';
import { SavedKitBlueprint } from '../export/threeCodegen';
import { ProceduralRecipe } from '../types/recipe';

export function DepartmentIcon({
  deptId,
  className = 'w-4 h-4',
  color,
}: {
  deptId: LibraryDepartmentId;
  className?: string;
  color?: string;
}) {
  const style = color ? { color } : undefined;
  switch (deptId) {
    case 'electronics_computing':
      return <Cpu className={className} style={style} />;
    case 'kitchen_food':
      return <UtensilsCrossed className={className} style={style} />;
    case 'produce_ranch':
      return <Sprout className={className} style={style} />;
    case 'furniture_home':
      return <Armchair className={className} style={style} />;
    case 'music_instruments':
      return <Music className={className} style={style} />;
    case 'aviation_vehicles':
      return <Plane className={className} style={style} />;
    case 'engines_controls':
      return <Gauge className={className} style={style} />;
    case 'emergency_rescue':
      return <HeartPulse className={className} style={style} />;
    case 'medical_healthcare':
      return <Stethoscope className={className} style={style} />;
    case 'armory_tactical':
      return <Shield className={className} style={style} />;
    case 'boats_fishing':
      return <Anchor className={className} style={style} />;
    case 'housekeeping_cleaning':
      return <Droplets className={className} style={style} />;
    default:
      return <Sparkles className={className} style={style} />;
  }
}

interface ProceduralLibraryDrawerProps {
  open: boolean;
  initialDepartment?: LibraryDepartmentId | null;
  bottomClearanceClass?: string;
  activeRecipe: ProceduralRecipe;
  savedBlueprints: SavedKitBlueprint[];
  prefs: LibraryPrefsState;
  onClose: () => void;
  onOpenQuickJump: () => void;
  onSelectRecipe: (recipe: ProceduralRecipe, entryId?: string) => void;
  onOpenThreePortForRecipe: (recipe: ProceduralRecipe) => void;
  onToggleFavorite: (entryId: string) => void;
  onTogglePinAsset: (assetId: string, label: string) => void;
  onToggleKeepOpen: () => void;
}

type ShelfTabId = 'departments' | 'favorites' | 'recent' | 'all';

const PAGE_SIZE = 60;

export function ProceduralLibraryDrawer({
  open,
  initialDepartment = null,
  bottomClearanceClass = 'bottom-[228px]',
  activeRecipe,
  savedBlueprints,
  prefs,
  onClose,
  onOpenQuickJump,
  onSelectRecipe,
  onOpenThreePortForRecipe,
  onToggleFavorite,
  onTogglePinAsset,
  onToggleKeepOpen,
}: ProceduralLibraryDrawerProps) {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<ShelfTabId>('departments');
  const [selectedDeptId, setSelectedDeptId] = useState<LibraryDepartmentId | null>(initialDepartment);
  const [subCategory, setSubCategory] = useState<string>('all');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedDeptId(initialDepartment ?? null);
      setSubCategory('all');
      setActiveTab('departments');
      setQuery('');
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [open, initialDepartment]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [query, activeTab, selectedDeptId, subCategory]);

  const allEntries = useMemo(() => buildProceduralCatalog(savedBlueprints), [savedBlueprints]);
  const entryById = useMemo(() => {
    const map = new Map<string, ProceduralCatalogEntry>();
    for (const e of allEntries) map.set(e.id, e);
    return map;
  }, [allEntries]);

  const departmentSummaries = useMemo(
    () => groupMainEntriesByDepartment(allEntries),
    [allEntries],
  );

  const favoriteEntries = useMemo(
    () =>
      prefs.favoriteIds
        .map((id) => entryById.get(id))
        .filter((e): e is ProceduralCatalogEntry => Boolean(e)),
    [prefs.favoriteIds, entryById],
  );

  const recentEntries = useMemo(
    () =>
      prefs.recentIds
        .map((id) => entryById.get(id))
        .filter((e): e is ProceduralCatalogEntry => Boolean(e)),
    [prefs.recentIds, entryById],
  );

  const isSearching = query.trim().length > 0;
  const activeDeptSummary = selectedDeptId
    ? departmentSummaries.find((d) => d.department.id === selectedDeptId) ?? null
    : null;

  const deptSubCategories = useMemo(() => {
    if (!activeDeptSummary) return [];
    const counts = new Map<string, number>();
    for (const e of activeDeptSummary.entries) {
      counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [activeDeptSummary]);

  const displayedList = useMemo<ProceduralCatalogEntry[]>(() => {
    if (isSearching) {
      return searchQuickJumpEntries(allEntries, query, 80);
    }
    if (activeTab === 'favorites') return favoriteEntries;
    if (activeTab === 'recent') return recentEntries;
    if (activeTab === 'all') return allEntries.filter((e) => !e.isSubPart);
    if (activeDeptSummary) {
      if (subCategory === 'all') return activeDeptSummary.entries;
      return activeDeptSummary.entries.filter((e) => e.category === subCategory);
    }
    return [];
  }, [
    isSearching,
    allEntries,
    query,
    activeTab,
    favoriteEntries,
    recentEntries,
    activeDeptSummary,
    subCategory,
  ]);

  const visibleList = useMemo(
    () => displayedList.slice(0, visibleLimit),
    [displayedList, visibleLimit],
  );

  const activeIndexInList = useMemo(
    () => displayedList.findIndex((e) => isCatalogEntryActive(e, activeRecipe)),
    [displayedList, activeRecipe],
  );

  if (!open) return null;

  const handleLoad = (entry: ProceduralCatalogEntry, recipeOverride?: ProceduralRecipe) => {
    onSelectRecipe(recipeOverride ?? entry.defaultRecipe, entry.id);
    if (!prefs.keepOpen) {
      onClose();
    }
  };

  const handleStep = (delta: number) => {
    if (displayedList.length === 0) return;
    const baseIdx = activeIndexInList >= 0 ? activeIndexInList : delta > 0 ? -1 : 0;
    const nextIdx = (baseIdx + delta + displayedList.length) % displayedList.length;
    const nextEntry = displayedList[nextIdx];
    if (nextEntry) {
      onSelectRecipe(nextEntry.defaultRecipe, nextEntry.id);
    }
  };

  const showDeptGrid = !isSearching && activeTab === 'departments' && !selectedDeptId;

  return (
    <aside
      aria-label="Live Procedural Library Shelf"
      data-testid="procedural-library-drawer"
      className={`fixed top-[62px] left-3 ${bottomClearanceClass} w-[348px] max-w-[calc(100vw-24px)] z-30 flex flex-col bg-[#11151d] border border-[#2a3345] rounded-lg shadow-2xl overflow-hidden`}
    >
      {/* Header: Clean title, Keep-Open toggle, Quick-Jump button, Close */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#222a38] bg-[#151a24]">
        <div className="flex items-center gap-2 min-w-0">
          <Grid2x2 className="w-4 h-4 text-[#e59a38] shrink-0" />
          <h2 className="text-xs font-bold text-[#f2f4f8] tracking-tight truncate">
            Library
          </h2>
          <span
            className="text-[11px] text-[#8390a6] font-mono tabular-nums whitespace-nowrap"
            title={`${allEntries.filter((e) => !e.isSubPart).length} main objects + ${allEntries.filter((e) => e.isSubPart).length} sub-parts`}
          >
            {allEntries.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleKeepOpen}
            aria-pressed={prefs.keepOpen}
            data-testid="library-keep-open-toggle"
            title={
              prefs.keepOpen
                ? 'Side shelf stays open while you browse items live on stage'
                : 'Side shelf auto-closes when you pick an item'
            }
            className={`px-2 py-1 text-[10px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
              prefs.keepOpen
                ? 'bg-[#232b3b] border-[#42506d] text-[#f2f4f8]'
                : 'bg-[#12161f] border-[#262f40] text-[#8b96ab] hover:text-white'
            }`}
          >
            {prefs.keepOpen ? 'Stay Open' : 'Auto-Close'}
          </button>

          <button
            type="button"
            onClick={onOpenQuickJump}
            data-testid="library-switch-quick-jump"
            title="Open floating Quick-Jump Spotlight (/)"
            className="p-1.5 rounded border border-[#262f40] bg-[#12161f] text-[#98a4b8] hover:text-white hover:border-[#42506d] transition-colors cursor-pointer"
            aria-label="Open Quick-Jump Spotlight"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            data-testid="library-close-button"
            aria-label="Close Library Shelf"
            className="p-1.5 rounded text-[#8b96ab] hover:text-white hover:bg-[#222a38] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Instant Live Search Bar (Enter loads top hit; Up/Down cycles live on stage!) */}
      <div className="px-3 pt-2.5 pb-2 border-b border-[#202736] bg-[#131822]">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#7d899e] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && displayedList.length > 0) {
                e.preventDefault();
                handleLoad(displayedList[0]);
              } else if (e.key === 'ArrowDown' && displayedList.length > 0) {
                e.preventDefault();
                handleStep(1);
              } else if (e.key === 'ArrowUp' && displayedList.length > 0) {
                e.preventDefault();
                handleStep(-1);
              }
            }}
            data-testid="library-search-input"
            placeholder="Find cow, toast, 747, sofa, v8..."
            aria-label="Search procedural library"
            className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#0d1118] border border-[#283142] rounded-md text-[#f2f4f8] placeholder-[#687387] focus:outline-none focus:border-[#e59a38]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7d899e] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Clean 4-Tab Bar (Plain everyday labels, zero technical jargon) */}
        <div className="grid grid-cols-4 gap-1 mt-2 p-0.5 bg-[#0d1118] border border-[#222a38] rounded-md">
          <button
            type="button"
            data-testid="lib-tab-departments"
            onClick={() => {
              setQuery('');
              setActiveTab('departments');
              setSelectedDeptId(null);
              setSubCategory('all');
            }}
            className={`px-1.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              !isSearching && activeTab === 'departments'
                ? 'bg-[#222a3a] text-white'
                : 'text-[#8e9ab0] hover:text-white'
            }`}
          >
            Browse
          </button>
          <button
            type="button"
            data-testid="lib-tab-favorites"
            onClick={() => {
              setQuery('');
              setActiveTab('favorites');
            }}
            className={`flex items-center justify-center gap-1 px-1.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              !isSearching && activeTab === 'favorites'
                ? 'bg-[#222a3a] text-white'
                : 'text-[#8e9ab0] hover:text-white'
            }`}
          >
            <Star className="w-3 h-3 text-[#f59e0b]" />
            <span>{favoriteEntries.length > 0 ? favoriteEntries.length : 'Saved'}</span>
          </button>
          <button
            type="button"
            data-testid="lib-tab-recent"
            onClick={() => {
              setQuery('');
              setActiveTab('recent');
            }}
            className={`flex items-center justify-center gap-1 px-1.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              !isSearching && activeTab === 'recent'
                ? 'bg-[#222a3a] text-white'
                : 'text-[#8e9ab0] hover:text-white'
            }`}
          >
            <Clock className="w-3 h-3 text-[#7da4e0]" />
            <span>Recent</span>
          </button>
          <button
            type="button"
            data-testid="lib-tab-all"
            onClick={() => {
              setQuery('');
              setActiveTab('all');
            }}
            className={`px-1.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              !isSearching && activeTab === 'all'
                ? 'bg-[#222a3a] text-white'
                : 'text-[#8e9ab0] hover:text-white'
            }`}
          >
            All
          </button>
        </div>
      </div>

      {/* Department Sub-Header when drilled into a specific department */}
      {!isSearching && activeTab === 'departments' && activeDeptSummary && (
        <div className="px-3 py-2 border-b border-[#202736] bg-[#141924] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="lib-back-departments"
              onClick={() => {
                setSelectedDeptId(null);
                setSubCategory('all');
              }}
              className="flex items-center gap-1.5 text-xs font-medium text-[#c8d1e1] hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Departments</span>
            </button>

            <div className="flex items-center gap-1.5 min-w-0">
              <DepartmentIcon
                deptId={activeDeptSummary.department.id}
                className="w-3.5 h-3.5 shrink-0"
                color={activeDeptSummary.department.accentHex}
              />
              <span className="text-xs font-semibold text-[#f2f4f8] truncate">
                {activeDeptSummary.department.shortLabel}
              </span>
              <span className="text-[11px] text-[#7f8ba1] font-mono tabular-nums">
                {activeDeptSummary.count}
              </span>
            </div>
          </div>

          {deptSubCategories.length > 1 && (
            <div className="flex items-center gap-1 overflow-x-auto forge-scroll pb-0.5">
              <button
                type="button"
                onClick={() => setSubCategory('all')}
                className={`px-2 py-0.5 text-[11px] rounded border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  subCategory === 'all'
                    ? 'bg-[#252e40] border-[#4b5b7a] text-white font-medium'
                    : 'bg-[#10141c] border-[#252d3d] text-[#8b96ab] hover:text-white'
                }`}
              >
                All ({activeDeptSummary.count})
              </button>
              {deptSubCategories.map((sc) => (
                <button
                  key={sc.name}
                  type="button"
                  onClick={() => setSubCategory(sc.name)}
                  className={`px-2 py-0.5 text-[11px] rounded border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    subCategory === sc.name
                      ? 'bg-[#252e40] border-[#4b5b7a] text-white font-medium'
                      : 'bg-[#10141c] border-[#252d3d] text-[#8b96ab] hover:text-white'
                  }`}
                >
                  {sc.name} ({sc.count})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Scrollable Content Area */}
      <div className="flex-1 overflow-y-auto forge-scroll p-3">
        {showDeptGrid ? (
          <div className="space-y-3">
            {/* Quick Recent strip if user has opened items */}
            {recentEntries.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold text-[#9aa5b8]">Jump Back In</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('recent')}
                    className="text-[11px] text-[#7d899e] hover:text-white cursor-pointer"
                  >
                    See all
                  </button>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto forge-scroll pb-1">
                  {recentEntries.slice(0, 5).map((entry) => {
                    const active = isCatalogEntryActive(entry, activeRecipe);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => handleLoad(entry)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#e59a38] text-[#111317] border-transparent font-semibold'
                            : 'bg-[#171c26] border-[#293245] text-[#d4dce9] hover:border-[#4b5b7a] hover:text-white'
                        }`}
                      >
                        {entry.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 8 Visual Department Tiles */}
            <div className="grid grid-cols-2 gap-2" data-testid="library-departments-grid">
              {departmentSummaries.map(({ department, count }) => (
                <button
                  key={department.id}
                  type="button"
                  data-testid={`dept-tile-${department.id}`}
                  onClick={() => {
                    setSelectedDeptId(department.id);
                    setSubCategory('all');
                  }}
                  className="group flex flex-col items-start text-left p-3 rounded-lg bg-[#161b26] border border-[#263042] hover:border-[#4c5d7e] hover:bg-[#1a2130] transition-colors cursor-pointer"
                >
                  <div className="w-full flex items-center justify-between gap-2 mb-2">
                    <span
                      className="w-7 h-7 rounded-md flex items-center justify-center bg-[#0f131b] border border-[#263042]"
                    >
                      <DepartmentIcon
                        deptId={department.id}
                        className="w-4 h-4"
                        color={department.accentHex}
                      />
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#8a96ac]">
                      {count}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#f1f4f9] leading-snug">
                    {department.label}
                  </div>
                  <div className="text-[11px] text-[#7f8ba1] leading-snug mt-1 line-clamp-2">
                    {department.subtitle}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : visibleList.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <div className="text-xs font-semibold text-[#d2dae8]">
              {activeTab === 'favorites'
                ? 'No starred favorites yet'
                : activeTab === 'recent'
                  ? 'No recent items yet'
                  : `No matches for "${query}"`}
            </div>
            <p className="text-[11px] text-[#7e8a9f]">
              {activeTab === 'favorites'
                ? 'Tap the star icon on any item to save your go-to objects here.'
                : activeTab === 'recent'
                  ? 'Items you open will automatically appear here for fast switching.'
                  : 'Try simpler words like cow, bread, sofa, 747, engine, or apple.'}
            </p>
            {(isSearching || activeTab !== 'departments') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveTab('departments');
                  setSelectedDeptId(null);
                }}
                className="mt-2 px-3 py-1.5 text-xs font-medium rounded-md bg-[#1d2433] border border-[#344059] text-[#eceef2] hover:bg-[#262f42] cursor-pointer"
              >
                Back to Departments
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-1.5" data-testid="library-items-list">
            {visibleList.map((entry) => {
              const active = isCatalogEntryActive(entry, activeRecipe);
              const isFav = prefs.favoriteIds.includes(entry.id);
              const customAssetId =
                entry.kind === 'custom_forge' ? entry.defaultRecipe.customAssetId : undefined;
              const isPinned = Boolean(customAssetId && prefs.pinnedAssetIds.includes(customAssetId));
              const hasExtras = entry.presets.length > 1 || entry.subParts.length > 0;
              const expanded = Boolean(expandedItems[entry.id]);
              const dept = getDepartmentForEntry(entry);

              return (
                <div
                  key={entry.id}
                  data-testid={`library-item-${entry.id}`}
                  className={`rounded-md border transition-colors ${
                    active
                      ? 'bg-[#1c2332] border-[#e59a38]/80'
                      : 'bg-[#151a24] border-[#242c3c] hover:border-[#3c4a66]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => handleLoad(entry)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#f1f4f9] truncate">
                          {entry.shortLabel}
                        </span>
                        {active && (
                          <span className="text-[10px] font-semibold text-[#e59a38] shrink-0">
                            On Stage
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#7f8ba1] truncate mt-0.5">
                        {entry.isSubPart && entry.parentShortLabel
                          ? `${entry.parentShortLabel} · ${entry.category}`
                          : `${entry.category} · ${entry.presets.length} ${entry.presets.length === 1 ? 'style' : 'styles'}`}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        data-testid={`lib-star-${entry.id}`}
                        onClick={() => onToggleFavorite(entry.id)}
                        aria-label={isFav ? `Unstar ${entry.shortLabel}` : `Star ${entry.shortLabel}`}
                        aria-pressed={isFav}
                        title={isFav ? 'Remove from Favorites' : 'Star as Favorite'}
                        className={`p-1.5 rounded transition-colors cursor-pointer ${
                          isFav
                            ? 'text-[#f59e0b] hover:bg-[#232b3c]'
                            : 'text-[#6c788e] hover:text-[#f59e0b] hover:bg-[#232b3c]'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>

                      {customAssetId && !entry.isSubPart && (
                        <button
                          type="button"
                          data-testid={`lib-pin-${customAssetId}`}
                          onClick={() => onTogglePinAsset(customAssetId, entry.shortLabel)}
                          aria-label={
                            isPinned
                              ? `Unpin ${entry.shortLabel} from bench`
                              : `Pin ${entry.shortLabel} to bench`
                          }
                          aria-pressed={isPinned}
                          title={isPinned ? 'Pinned to bottom bench (click to unpin)' : 'Pin to bottom bench'}
                          className={`p-1.5 rounded transition-colors cursor-pointer ${
                            isPinned
                              ? 'text-[#38bdf8] hover:bg-[#232b3c]'
                              : 'text-[#6c788e] hover:text-[#38bdf8] hover:bg-[#232b3c]'
                          }`}
                        >
                          <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
                        </button>
                      )}

                      {hasExtras && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedItems((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                          }
                          aria-label={`Show styles for ${entry.shortLabel}`}
                          aria-expanded={expanded}
                          className="p-1.5 rounded text-[#7f8ba1] hover:text-white hover:bg-[#232b3c] transition-colors cursor-pointer"
                        >
                          {expanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Style Presets, Lifespan & Sub-Parts Drawer */}
                  {expanded && (
                    <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#222a3a] space-y-2 bg-[#11151e]">
                      <div className="flex items-center gap-1.5 text-[10.5px] text-[#b9c5d8]">
                        <Clock className="w-3 h-3 text-[#84cc16] shrink-0" />
                        <span className="truncate">
                          {getAssetLifespanProfile(entry.defaultRecipe, entry.category).shortShelfTag}
                        </span>
                      </div>
                      {entry.presets.length > 1 && (
                        <div className="flex flex-wrap gap-1">
                          {entry.presets.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => handleLoad(entry, preset.recipe)}
                              className="px-2 py-0.5 text-[11px] rounded bg-[#1a2130] border border-[#2c364b] text-[#cfd7e6] hover:text-white hover:border-[#53658a] transition-colors cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {entry.subParts.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-medium text-[#7e8a9f]">
                            Individual Sub-Parts ({entry.subParts.length})
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {entry.subParts.map((sp) => (
                              <button
                                key={sp.id}
                                type="button"
                                onClick={() => handleLoad(sp)}
                                className="flex items-center gap-1 px-2 py-0.5 text-[11px] rounded bg-[#161c28] border border-[#283246] text-[#bfc8d9] hover:text-white hover:border-[#4c5e80] cursor-pointer"
                              >
                                <CornerDownRight className="w-2.5 h-2.5 text-[#7f8ba1]" />
                                <span>{sp.shortLabel}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] text-[#758298]" style={{ color: dept.accentHex }}>
                          {dept.shortLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenThreePortForRecipe(entry.defaultRecipe)}
                          className="flex items-center gap-1 text-[10px] font-medium text-[#9aa6bc] hover:text-[#e59a38] cursor-pointer"
                        >
                          <Code2 className="w-3 h-3" />
                          <span>Three.js Code</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {displayedList.length > visibleLimit && (
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                className="w-full py-2 text-xs font-medium rounded-md bg-[#171d29] border border-[#2a3448] text-[#cfd7e6] hover:text-white hover:border-[#4b5b7a] transition-colors cursor-pointer"
              >
                Show More ({displayedList.length - visibleLimit} remaining)
              </button>
            )}
          </div>
        )}
      </div>

      {/* Footer: Live Prev / Next Flipper when viewing an item list */}
      <div className="px-3 py-2 border-t border-[#222a38] bg-[#141923] flex items-center justify-between gap-2 text-[11px] text-[#8a96ac]">
        {!showDeptGrid && displayedList.length > 1 ? (
          <>
            <span className="truncate">
              {activeIndexInList >= 0
                ? `${activeIndexInList + 1} of ${displayedList.length}`
                : `${displayedList.length} items`}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="lib-step-prev"
                onClick={() => handleStep(-1)}
                aria-label="Previous item"
                className="flex items-center gap-0.5 px-2 py-1 rounded bg-[#1a2130] border border-[#2c364b] text-[#d2dae8] hover:text-white cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                data-testid="lib-step-next"
                onClick={() => handleStep(1)}
                aria-label="Next item"
                className="flex items-center gap-0.5 px-2 py-1 rounded bg-[#1a2130] border border-[#2c364b] text-[#d2dae8] hover:text-white cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </>
        ) : (
          <>
            <span>Tap any department to browse live</span>
            <span className="font-mono text-[10px] text-[#6d7990]">
              {LIBRARY_DEPARTMENTS.length} groups
            </span>
          </>
        )}
      </div>
    </aside>
  );
}
