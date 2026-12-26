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
  Download,
  Droplets,
  Gauge,
  Grid2x2,
  Hammer,
  HeartPulse,
  MapPin,
  Minus,
  Music,
  Pin,
  Plane,
  Plus,
  Search,
  Shield,
  ShoppingCart,
  Sparkles,
  Sprout,
  Star,
  Stethoscope,
  Trash2,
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
import {
  HOME_DEPOT_AISLES,
  HOME_DEPOT_SKUS_PER_AISLE,
  HomeDepotSkuRecord,
  searchHomeDepotSkus,
  synthesizeRecipeForHomeDepotSku,
  TOTAL_HOME_DEPOT_SKU_COUNT,
} from '../config/homeDepotSkuCatalog';
import {
  computeProjectCartTotals,
  ProjectCartLineItem,
  resolveRecipeForCartItem,
} from '../config/projectCart';
import { SavedKitBlueprint } from '../export/threeCodegen';
import { ProceduralRecipe } from '../types/recipe';
import { AssetProceduralThumb } from './AssetProceduralThumb';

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
    case 'construction_hardware':
      return <Hammer className={className} style={style} />;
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
  projectCart?: ProjectCartLineItem[];
  onClose: () => void;
  onOpenQuickJump: () => void;
  onSelectRecipe: (recipe: ProceduralRecipe, entryId?: string) => void;
  onOpenThreePortForRecipe: (recipe: ProceduralRecipe) => void;
  onToggleFavorite: (entryId: string) => void;
  onTogglePinAsset: (assetId: string, label: string) => void;
  onToggleKeepOpen: () => void;
  onAddSkuToCart?: (sku: HomeDepotSkuRecord) => void;
  onAddRecipeToCart?: (recipe: ProceduralRecipe) => void;
  onUpdateCartQty?: (itemId: string, nextQty: number) => void;
  onRemoveCartItem?: (itemId: string) => void;
  onClearCart?: () => void;
  onDownloadCartCsv?: () => void;
  onArmLotPlacement?: (candidate: {
    label: string;
    assetId: string;
    customRecipe?: ProceduralRecipe;
    skuNumber?: string;
    priceUsd?: number;
  }) => void;
}

type ShelfTabId = 'departments' | 'favorites' | 'recent' | 'all' | 'cart';

const PAGE_SIZE = 60;

export function ProceduralLibraryDrawer({
  open,
  initialDepartment = null,
  bottomClearanceClass = 'bottom-[228px]',
  activeRecipe,
  savedBlueprints,
  prefs,
  projectCart = [],
  onClose,
  onOpenQuickJump,
  onSelectRecipe,
  onOpenThreePortForRecipe,
  onToggleFavorite,
  onTogglePinAsset,
  onToggleKeepOpen,
  onAddSkuToCart,
  onAddRecipeToCart,
  onUpdateCartQty,
  onRemoveCartItem,
  onClearCart,
  onDownloadCartCsv,
  onArmLotPlacement,
}: ProceduralLibraryDrawerProps) {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<ShelfTabId>('departments');
  const [selectedDeptId, setSelectedDeptId] = useState<LibraryDepartmentId | null>(initialDepartment);
  const [subCategory, setSubCategory] = useState<string>('all');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [hdCatalogMode, setHdCatalogMode] = useState<'builders' | 'skus'>('builders');
  const [hdAisleFilter, setHdAisleFilter] = useState<number>(0);
  const [hdSkuOffset, setHdSkuOffset] = useState<number>(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedDeptId(initialDepartment ?? null);
      setSubCategory('all');
      setActiveTab('departments');
      setQuery('');
      setHdCatalogMode('builders');
      setHdAisleFilter(0);
      setHdSkuOffset(0);
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [open, initialDepartment]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [query, activeTab, selectedDeptId, subCategory]);

  useEffect(() => {
    setHdSkuOffset(0);
  }, [query, hdAisleFilter, hdCatalogMode]);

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

  const isHdSkuBrowser =
    activeTab === 'departments' &&
    selectedDeptId === 'construction_hardware' &&
    hdCatalogMode === 'skus';

  const SKU_PAGE_SIZE = 30;
  const hdSkuPage = useMemo(
    () =>
      isHdSkuBrowser
        ? searchHomeDepotSkus({
            query,
            aisleNumber: hdAisleFilter > 0 ? hdAisleFilter : null,
            limit: SKU_PAGE_SIZE,
            offset: hdSkuOffset,
          })
        : null,
    [isHdSkuBrowser, query, hdAisleFilter, hdSkuOffset],
  );

  const globalSkuMatches = useMemo(
    () =>
      isSearching && !isHdSkuBrowser
        ? searchHomeDepotSkus({ query, limit: 8, offset: 0 })
        : null,
    [isSearching, isHdSkuBrowser, query],
  );

  const cartSummary = useMemo(() => computeProjectCartTotals(projectCart), [projectCart]);

  if (!open) return null;

  const handleLoad = (entry: ProceduralCatalogEntry, recipeOverride?: ProceduralRecipe) => {
    onSelectRecipe(recipeOverride ?? entry.defaultRecipe, entry.id);
    if (!prefs.keepOpen) {
      onClose();
    }
  };

  const handleLoadSku = (sku: HomeDepotSkuRecord) => {
    const recipe = synthesizeRecipeForHomeDepotSku(sku.index);
    onSelectRecipe(recipe, `custom:${sku.targetAssetId}`);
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
      <div className="flex items-center justify-between gap-1.5 px-3 py-2.5 border-b border-[#222a38] bg-[#151a24]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Grid2x2 className="w-3.5 h-3.5 text-[#e59a38] shrink-0" />
          <h2 className="text-xs font-bold text-[#f2f4f8] tracking-tight whitespace-nowrap shrink-0">
            Library
          </h2>
          <span
            data-testid="library-total-count"
            className="text-[10.5px] text-[#8390a6] font-mono tabular-nums whitespace-nowrap truncate"
            title={`${allEntries.filter((e) => !e.isSubPart).length} main 3D builders + ${allEntries.filter((e) => e.isSubPart).length} sub-parts + ${TOTAL_HOME_DEPOT_SKU_COUNT.toLocaleString()} Home Depot store SKUs`}
          >
            {allEntries.length} · 35.1k SKUs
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
              if (e.key === 'Enter') {
                if (isHdSkuBrowser && hdSkuPage && hdSkuPage.items.length > 0) {
                  e.preventDefault();
                  handleLoadSku(hdSkuPage.items[0]);
                } else if (displayedList.length > 0) {
                  e.preventDefault();
                  handleLoad(displayedList[0]);
                }
              } else if (e.key === 'ArrowDown' && !isHdSkuBrowser && displayedList.length > 0) {
                e.preventDefault();
                handleStep(1);
              } else if (e.key === 'ArrowUp' && !isHdSkuBrowser && displayedList.length > 0) {
                e.preventDefault();
                handleStep(-1);
              }
            }}
            data-testid="library-search-input"
            placeholder={
              isHdSkuBrowser
                ? 'Search 35,100 SKUs (H2.5AZ, 24kW, 420W, HD-14-)...'
                : 'Find house, solar, H2.5AZ, 24kW, 747, cow...'
            }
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

        {/* Clean 5-Tab Bar including Project Cart & Pick-List */}
        <div className="grid grid-cols-5 gap-1 mt-2 p-0.5 bg-[#0d1118] border border-[#222a38] rounded-md">
          <button
            type="button"
            data-testid="lib-tab-departments"
            onClick={() => {
              setQuery('');
              setActiveTab('departments');
              setSelectedDeptId(null);
              setSubCategory('all');
            }}
            className={`px-1 py-1 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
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
            className={`flex items-center justify-center gap-0.5 px-1 py-1 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              !isSearching && activeTab === 'favorites'
                ? 'bg-[#222a3a] text-white'
                : 'text-[#8e9ab0] hover:text-white'
            }`}
          >
            <Star className="w-2.5 h-2.5 text-[#f59e0b]" />
            <span>{favoriteEntries.length > 0 ? favoriteEntries.length : 'Saved'}</span>
          </button>
          <button
            type="button"
            data-testid="lib-tab-recent"
            onClick={() => {
              setQuery('');
              setActiveTab('recent');
            }}
            className={`flex items-center justify-center gap-0.5 px-1 py-1 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              !isSearching && activeTab === 'recent'
                ? 'bg-[#222a3a] text-white'
                : 'text-[#8e9ab0] hover:text-white'
            }`}
          >
            <Clock className="w-2.5 h-2.5 text-[#7da4e0]" />
            <span>Recent</span>
          </button>
          <button
            type="button"
            data-testid="lib-tab-all"
            onClick={() => {
              setQuery('');
              setActiveTab('all');
            }}
            className={`px-1 py-1 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              !isSearching && activeTab === 'all'
                ? 'bg-[#222a3a] text-white'
                : 'text-[#8e9ab0] hover:text-white'
            }`}
          >
            All
          </button>
          <button
            type="button"
            data-testid="lib-tab-cart"
            onClick={() => {
              setQuery('');
              setActiveTab('cart');
            }}
            className={`flex items-center justify-center gap-0.5 px-1 py-1 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              !isSearching && activeTab === 'cart'
                ? 'bg-[#f96515]/25 border border-[#f96515]/65 text-white font-semibold'
                : 'text-[#8e9ab0] hover:text-white'
            }`}
          >
            <ShoppingCart className="w-2.5 h-2.5 text-[#fb923c]" />
            <span>{cartSummary.totalPackages > 0 ? cartSummary.totalPackages : 'Cart'}</span>
          </button>
        </div>
      </div>

      {/* Department Sub-Header when drilled into a specific department */}
      {(!isSearching || isHdSkuBrowser) && activeTab === 'departments' && activeDeptSummary && (
        <div className="px-3 py-2 border-b border-[#202736] bg-[#141924] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="lib-back-departments"
              onClick={() => {
                setSelectedDeptId(null);
                setSubCategory('all');
                setHdCatalogMode('builders');
                setQuery('');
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
              <span className="text-[11px] text-[#7f8ba1] font-mono tabular-nums whitespace-nowrap">
                {isHdSkuBrowser
                  ? `${TOTAL_HOME_DEPOT_SKU_COUNT.toLocaleString()} SKUs`
                  : activeDeptSummary.count}
              </span>
            </div>
          </div>

          {/* Construction & Home Depot 2-Way Mode Switcher: 3D Parametric Builders vs All 35,100 Store SKUs! */}
          {activeDeptSummary.department.id === 'construction_hardware' && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#0d1118] border border-[#232c3d] rounded-md">
                <button
                  type="button"
                  data-testid="lib-hd-mode-builders"
                  onClick={() => setHdCatalogMode('builders')}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    hdCatalogMode === 'builders'
                      ? 'bg-[#242e40] text-white font-semibold'
                      : 'text-[#8e9ab0] hover:text-white'
                  }`}
                >
                  3D Builders ({activeDeptSummary.count})
                </button>
                <button
                  type="button"
                  data-testid="lib-hd-mode-skus"
                  onClick={() => setHdCatalogMode('skus')}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    hdCatalogMode === 'skus'
                      ? 'bg-[#f96515]/25 border border-[#f96515]/60 text-white font-semibold'
                      : 'text-[#8e9ab0] hover:text-white'
                  }`}
                >
                  35,100 Store SKUs
                </button>
              </div>

              {hdCatalogMode === 'skus' && (
                <select
                  aria-label="Filter Home Depot Store Aisle"
                  data-testid="lib-hd-aisle-select"
                  value={hdAisleFilter}
                  onChange={(e) => setHdAisleFilter(Number(e.target.value))}
                  className="w-full px-2 py-1.5 text-[11px] bg-[#0d1118] border border-[#283142] rounded text-[#f2f4f8] focus:outline-none focus:border-[#f96515] cursor-pointer"
                >
                  <option value={0}>
                    All 26 Store Aisles · {TOTAL_HOME_DEPOT_SKU_COUNT.toLocaleString()} SKUs
                  </option>
                  {HOME_DEPOT_AISLES.map((aisle) => (
                    <option key={aisle.aisleNumber} value={aisle.aisleNumber}>
                      {aisle.shortLabel} ({HOME_DEPOT_SKUS_PER_AISLE.toLocaleString()} SKUs)
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {!isHdSkuBrowser && deptSubCategories.length > 1 && (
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
        {!isSearching && activeTab === 'cart' ? (
          <div className="space-y-2.5" data-testid="library-project-cart-panel">
            {/* Cart Totals & Contractor Pick-List Header */}
            <div className="rounded-lg bg-[#161c28] border border-[#2a354b] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#f1f4f9]">
                    Project Cart &amp; Pick-List
                  </div>
                  <div className="text-[10.5px] font-mono tabular-nums text-[#8d9ab0]">
                    {cartSummary.distinctLines} lines · {cartSummary.totalPackages} pkgs ({cartSummary.totalIndividualUnits} pcs) · {cartSummary.totalMassLbs.toLocaleString()} lbs
                  </div>
                </div>
                <div className="text-right">
                  <div
                    data-testid="cart-grand-total"
                    className="text-sm font-bold font-mono tabular-nums text-emerald-300"
                  >
                    ${cartSummary.grandTotalUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-[9.5px] font-mono tabular-nums text-[#8391a8]">
                    incl. ${cartSummary.estimatedTaxUsd.toFixed(2)} tax
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#232d40]">
                {onAddRecipeToCart && (
                  <button
                    type="button"
                    data-testid="cart-add-active-stage-btn"
                    onClick={() => onAddRecipeToCart(activeRecipe)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded bg-[#1f293c] hover:bg-[#28354d] border border-[#3a4a68] text-[#e2e8f0] cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-[#fb923c]" />
                    <span>Add Stage Item</span>
                  </button>
                )}
                {projectCart.length > 0 && onDownloadCartCsv && (
                  <button
                    type="button"
                    data-testid="cart-download-csv-btn"
                    onClick={onDownloadCartCsv}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/45 text-emerald-200 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>CSV Receipt</span>
                  </button>
                )}
                {projectCart.length > 0 && onClearCart && (
                  <button
                    type="button"
                    data-testid="cart-clear-btn"
                    onClick={onClearCart}
                    className="ml-auto inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded bg-[#1c1922] hover:bg-rose-950/60 border border-[#3a2a35] text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {projectCart.length === 0 ? (
              <div className="py-8 px-3 text-center space-y-2 rounded-lg border border-dashed border-[#273144] bg-[#131823]">
                <ShoppingCart className="w-5 h-5 text-[#6d7b94] mx-auto" />
                <div className="text-xs font-semibold text-[#d2dae8]">
                  Your Project Cart is empty
                </div>
                <p className="text-[11px] text-[#7f8ba1]">
                  Tap + Cart on any of the 35,100 Home Depot SKUs, add the active 3D stage item, or send the full Modular House BOM here.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('departments');
                    setSelectedDeptId('construction_hardware');
                    setHdCatalogMode('skus');
                  }}
                  className="mt-1 px-3 py-1.5 text-xs font-medium rounded-md bg-[#f96515]/25 border border-[#f96515]/65 text-white hover:bg-[#f96515]/35 cursor-pointer"
                >
                  Browse 35,100 Store SKUs
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {cartSummary.aisleGroups.map((group) => (
                  <div
                    key={group.aisleNumber}
                    className="rounded-md border border-[#242d3f] bg-[#131823] overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#181f2d] border-b border-[#242d3f] text-[10.5px]">
                      <span className="font-semibold text-[#fb923c] font-mono">
                        {group.aisleLabel} Pick-List ({group.items.length})
                      </span>
                      <span className="font-mono tabular-nums text-[#cbd5e1]">
                        ${group.subtotalUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="divide-y divide-[#1e2636]">
                      {group.items.map((it) => {
                        const itemRecipe = resolveRecipeForCartItem(it);
                        return (
                          <div key={it.id} className="p-2 space-y-1.5">
                            <div className="flex items-start gap-2">
                              <AssetProceduralThumb
                                assetId={it.targetAssetId}
                                category={it.specSummary}
                                baseColor={it.baseColor}
                                accentColor={it.accentColor}
                                size={34}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (itemRecipe) {
                                    onSelectRecipe(itemRecipe, `custom:${it.targetAssetId}`);
                                  }
                                }}
                                className="flex-1 min-w-0 text-left cursor-pointer"
                              >
                                <div className="flex items-center justify-between gap-1.5 text-[9.5px] font-mono tabular-nums text-[#8e9ab0]">
                                  <span className="truncate">{it.skuNumber} · {it.locationTag}</span>
                                  <span className="text-emerald-300 font-semibold shrink-0">
                                    ${(it.unitPriceUsd * it.quantity).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </span>
                                </div>
                                <div className="text-[11.5px] font-semibold text-[#f1f4f9] truncate">
                                  {it.title}
                                </div>
                                <div className="text-[10px] text-[#94a3b8] truncate">
                                  {it.realDimsLabel} · ${it.unitPriceUsd.toFixed(2)}/{it.unitLabel}
                                </div>
                              </button>
                            </div>

                            <div className="flex items-center justify-between gap-1.5 pt-0.5">
                              <div className="inline-flex items-center rounded border border-[#2b354a] bg-[#0e121a]">
                                <button
                                  type="button"
                                  aria-label={`Decrease quantity of ${it.title}`}
                                  onClick={() => onUpdateCartQty?.(it.id, it.quantity - 1)}
                                  className="px-1.5 py-0.5 text-[#9fb0c8] hover:text-white cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="px-2 text-[10.5px] font-mono tabular-nums text-white">
                                  {it.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Increase quantity of ${it.title}`}
                                  onClick={() => onUpdateCartQty?.(it.id, it.quantity + 1)}
                                  className="px-1.5 py-0.5 text-[#9fb0c8] hover:text-white cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="flex items-center gap-1">
                                {onArmLotPlacement && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onArmLotPlacement({
                                        label: it.title,
                                        assetId: it.targetAssetId,
                                        customRecipe: itemRecipe ?? undefined,
                                        skuNumber: it.skuNumber,
                                        priceUsd: it.unitPriceUsd,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded bg-[#152822] hover:bg-[#1c382f] border border-emerald-500/45 text-emerald-200 cursor-pointer"
                                  >
                                    <MapPin className="w-2.5 h-2.5" />
                                    <span>+ Lot</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Remove ${it.title} from cart`}
                                  onClick={() => onRemoveCartItem?.(it.id)}
                                  className="p-1 rounded text-[#7f8ba1] hover:text-rose-300 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : showDeptGrid ? (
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
        ) : isHdSkuBrowser && hdSkuPage ? (
          hdSkuPage.items.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2">
              <div className="text-xs font-semibold text-[#d2dae8]">
                No Home Depot SKUs match "{query}"
              </div>
              <p className="text-[11px] text-[#7e8a9f]">
                Try an aisle keyword or code like H2.5AZ, HD3B, 24kW, 420W, 2x6, Romex, PEX, or HD-14-.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setHdAisleFilter(0);
                }}
                className="mt-2 px-3 py-1.5 text-xs font-medium rounded-md bg-[#1d2433] border border-[#344059] text-[#eceef2] hover:bg-[#262f42] cursor-pointer"
              >
                Reset Aisle &amp; Search
              </button>
            </div>
          ) : (
            <div className="space-y-1.5" data-testid="library-hd-sku-list">
              <div className="flex items-center justify-between text-[10.5px] text-[#94a3b8] px-0.5 pb-0.5 font-mono tabular-nums">
                <span>
                  SKUs {hdSkuOffset + 1}–{Math.min(hdSkuOffset + hdSkuPage.items.length, hdSkuPage.totalMatches)} of{' '}
                  {hdSkuPage.totalMatches.toLocaleString()}
                </span>
                <span>Tap to Load 3D</span>
              </div>
              {hdSkuPage.items.map((sku) => {
                const isSkuOnStage = activeRecipe.name === `${sku.skuNumber} · ${sku.title}`;
                return (
                  <div
                    key={sku.skuNumber}
                    data-testid={`lib-sku-card-${sku.skuNumber}`}
                    className={`rounded-md border p-2 transition-colors ${
                      isSkuOnStage
                        ? 'bg-[#1e2536] border-[#f96515]/80'
                        : 'bg-[#151a24] border-[#242c3c] hover:border-[#4b5c7d]'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadSku(sku)}
                        aria-label={`Load 3D SKU ${sku.skuNumber} ${sku.title}`}
                        className="shrink-0 cursor-pointer"
                      >
                        <AssetProceduralThumb
                          assetId={sku.targetAssetId}
                          category={sku.departmentName}
                          baseColor={sku.baseColor}
                          accentColor={sku.accentColor}
                          metalness={sku.metalness}
                          dimsScale={sku.dimsScaleXYZ}
                          size={38}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadSku(sku)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-1.5 text-[9.5px] font-mono tabular-nums text-[#94a3b8]">
                          <span className="truncate">
                            {sku.skuNumber} · {sku.locationTag}
                          </span>
                          <span className="text-emerald-300 font-semibold shrink-0">
                            ${sku.priceUsd.toLocaleString()}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[#f1f4f9] leading-snug mt-0.5 line-clamp-1">
                          {sku.title}
                        </div>
                        <div className="text-[10px] text-[#fb923c] font-mono truncate mt-0.5">
                          {sku.realDimsLabel}
                        </div>
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 mt-1.5 pt-1 border-t border-[#1e2636]">
                      <span className="text-[10px] text-[#7f8ba1] truncate">
                        {sku.specSummary}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {onArmLotPlacement && (
                          <button
                            type="button"
                            data-testid={`sku-place-lot-${sku.skuNumber}`}
                            onClick={() =>
                              onArmLotPlacement({
                                label: `${sku.skuNumber} · ${sku.title}`,
                                assetId: sku.targetAssetId,
                                customRecipe: synthesizeRecipeForHomeDepotSku(sku.index),
                                skuNumber: sku.skuNumber,
                                priceUsd: sku.priceUsd,
                              })
                            }
                            className="px-1.5 py-0.5 text-[9.5px] font-medium rounded bg-[#142620] hover:bg-[#1b362d] border border-emerald-500/45 text-emerald-200 cursor-pointer"
                          >
                            + Lot
                          </button>
                        )}
                        {onAddSkuToCart && (
                          <button
                            type="button"
                            data-testid={`sku-add-cart-${sku.skuNumber}`}
                            onClick={() => onAddSkuToCart(sku)}
                            className="px-1.5 py-0.5 text-[9.5px] font-medium rounded bg-[#2a1d15] hover:bg-[#3b271a] border border-[#f96515]/55 text-[#fdba74] cursor-pointer"
                          >
                            + Cart
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : visibleList.length === 0 && (!globalSkuMatches || globalSkuMatches.items.length === 0) ? (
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
                  : 'Try words like house, solar, H2.5AZ, 24kW, cow, 747, or engine.'}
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
                  <div className="flex items-center gap-2 px-2 py-2">
                    <button
                      type="button"
                      onClick={() => handleLoad(entry)}
                      aria-label={`Preview ${entry.shortLabel}`}
                      className="shrink-0 cursor-pointer"
                    >
                      <AssetProceduralThumb
                        assetId={customAssetId ?? entry.defaultRecipe.family}
                        category={entry.category}
                        baseColor={entry.defaultRecipe.materialParams.baseColor}
                        accentColor={entry.defaultRecipe.materialParams.accentColor}
                        metalness={entry.defaultRecipe.materialParams.metalness}
                        size={36}
                      />
                    </button>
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
                      {customAssetId && !entry.isSubPart && onArmLotPlacement && (
                        <button
                          type="button"
                          data-testid={`lib-lot-${customAssetId}`}
                          onClick={() =>
                            onArmLotPlacement({
                              label: entry.shortLabel,
                              assetId: customAssetId,
                              customRecipe: entry.defaultRecipe,
                            })
                          }
                          title={`Stamp ${entry.shortLabel} onto 0.50m Lot Grid`}
                          aria-label={`Place ${entry.shortLabel} on Lot Grid`}
                          className="px-1.5 py-0.5 text-[9.5px] font-medium rounded bg-[#142620] hover:bg-[#1c382f] border border-emerald-500/40 text-emerald-200 cursor-pointer"
                        >
                          +Lot
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid={`lib-star-${entry.id}`}
                        onClick={() => onToggleFavorite(entry.id)}
                        aria-label={isFav ? `Unstar ${entry.shortLabel}` : `Star ${entry.shortLabel}`}
                        aria-pressed={isFav}
                        title={isFav ? 'Remove from Favorites' : 'Star as Favorite'}
                        className={`p-1 rounded transition-colors cursor-pointer ${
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
                          className={`p-1 rounded transition-colors cursor-pointer ${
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

            {/* Global Search Bridge into the 35,100 Home Depot Store SKUs */}
            {isSearching && globalSkuMatches && globalSkuMatches.items.length > 0 && (
              <div className="pt-2.5 mt-2 border-t border-[#232c3d] space-y-1.5" data-testid="library-global-sku-hits">
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="font-semibold text-[#dce4f2]">
                    Home Depot Store SKUs ({globalSkuMatches.totalMatches.toLocaleString()} of 35,100)
                  </span>
                  <button
                    type="button"
                    data-testid="lib-open-full-sku-directory"
                    onClick={() => {
                      setActiveTab('departments');
                      setSelectedDeptId('construction_hardware');
                      setHdCatalogMode('skus');
                    }}
                    className="text-[10.5px] font-medium text-[#fb923c] hover:text-orange-200 whitespace-nowrap cursor-pointer"
                  >
                    Browse All →
                  </button>
                </div>
                {globalSkuMatches.items.map((sku) => (
                  <div
                    key={sku.skuNumber}
                    data-testid={`lib-global-sku-${sku.skuNumber}`}
                    className="flex items-center gap-2 rounded-md border border-[#242c3c] bg-[#141923] hover:border-[#4b5c7d] p-2 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSku(sku)}
                      className="shrink-0 cursor-pointer"
                    >
                      <AssetProceduralThumb
                        assetId={sku.targetAssetId}
                        category={sku.departmentName}
                        baseColor={sku.baseColor}
                        accentColor={sku.accentColor}
                        metalness={sku.metalness}
                        dimsScale={sku.dimsScaleXYZ}
                        size={32}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadSku(sku)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-[9.5px] font-mono tabular-nums text-[#8e9ab0]">
                        <span className="truncate">
                          {sku.skuNumber} · {sku.realDimsLabel}
                        </span>
                        <span className="text-emerald-300 shrink-0">${sku.priceUsd.toLocaleString()}</span>
                      </div>
                      <div className="text-[11.5px] font-semibold text-[#f1f4f9] truncate mt-0.5">
                        {sku.title}
                      </div>
                    </button>
                    {onAddSkuToCart && (
                      <button
                        type="button"
                        onClick={() => onAddSkuToCart(sku)}
                        className="px-1.5 py-0.5 text-[9.5px] font-medium rounded bg-[#2a1d15] hover:bg-[#3b271a] border border-[#f96515]/55 text-[#fdba74] shrink-0 cursor-pointer"
                      >
                        +Cart
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer: Live Prev / Next Flipper or 35,100-SKU Page Controls */}
      <div className="px-3 py-2 border-t border-[#222a38] bg-[#141923] flex items-center justify-between gap-2 text-[11px] text-[#8a96ac]">
        {isHdSkuBrowser && hdSkuPage ? (
          <>
            <span className="font-mono tabular-nums truncate">
              {hdSkuPage.totalMatches.toLocaleString()} / {TOTAL_HOME_DEPOT_SKU_COUNT.toLocaleString()} SKUs
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="lib-sku-prev"
                disabled={hdSkuOffset === 0}
                onClick={() => setHdSkuOffset((o) => Math.max(0, o - SKU_PAGE_SIZE))}
                className="flex items-center gap-0.5 px-2 py-1 rounded bg-[#1a2130] border border-[#2c364b] text-[#d2dae8] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                data-testid="lib-sku-next"
                disabled={hdSkuOffset + SKU_PAGE_SIZE >= hdSkuPage.totalMatches}
                onClick={() => setHdSkuOffset((o) => o + SKU_PAGE_SIZE)}
                className="flex items-center gap-0.5 px-2 py-1 rounded bg-[#1a2130] border border-[#2c364b] text-[#d2dae8] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </>
        ) : !showDeptGrid && displayedList.length > 1 ? (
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
            <span className="font-mono tabular-nums text-[10px] text-[#6d7990]">
              {LIBRARY_DEPARTMENTS.length} depts · 35.1k SKUs
            </span>
          </>
        )}
      </div>
    </aside>
  );
}
