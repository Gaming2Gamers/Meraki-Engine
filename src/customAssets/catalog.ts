import { CUSTOM_PARAMETRIC_ASSETS } from './index';
import { SavedKitBlueprint } from '../export/threeCodegen';
import {
  cloneRecipe,
  FAMILY_DEFINITIONS,
  ProceduralRecipe,
} from '../types/recipe';

export type CatalogItemKind = 'custom_forge' | 'core_family' | 'saved_variant';

export interface ProceduralCatalogPresetPill {
  id: string;
  label: string;
  recipe: ProceduralRecipe;
}

export interface ProceduralCatalogEntry {
  id: string;
  kind: CatalogItemKind;
  name: string;
  shortLabel: string;
  category: string;
  description: string;
  sliderCount: number;
  sliderLabels: string[];
  colliderStrategy: string;
  defaultRecipe: ProceduralRecipe;
  presets: ProceduralCatalogPresetPill[];
  savedBlueprintId?: string;
  isSubPart: boolean;
  parentId?: string;
  parentShortLabel?: string;
  subParts: ProceduralCatalogEntry[];
}

/**
 * Builds the complete in-engine procedural catalog directly from code-defined
 * Custom Forge assets (grouped into Main Objects -> Sub-Parts), the 6 core parametric families,
 * and any locally saved kit variants.
 */
export function buildProceduralCatalog(
  savedBlueprints: SavedKitBlueprint[] = [],
): ProceduralCatalogEntry[] {
  const entries: ProceduralCatalogEntry[] = [];
  const customById = new Map<string, ProceduralCatalogEntry>();

  // 1. Bespoke Custom Forge Assets (Main Objects first, followed by their Sub-Parts)
  for (const ca of CUSTOM_PARAMETRIC_ASSETS) {
    const entry: ProceduralCatalogEntry = {
      id: `custom:${ca.id}`,
      kind: 'custom_forge',
      name: ca.name,
      shortLabel: ca.shortLabel,
      category: ca.category,
      description: ca.description,
      sliderCount: ca.sliders.length,
      sliderLabels: ca.sliders.map((s) => s.label),
      colliderStrategy: ca.presets[0].recipe.colliderParams.strategy,
      defaultRecipe: cloneRecipe(ca.presets[0].recipe),
      presets: ca.presets.map((p) => ({
        id: p.id,
        label: p.label,
        recipe: cloneRecipe(p.recipe),
      })),
      isSubPart: Boolean(ca.parentAssetId),
      parentId: ca.parentAssetId ? `custom:${ca.parentAssetId}` : undefined,
      subParts: [],
    };
    entries.push(entry);
    customById.set(ca.id, entry);
  }

  // Wire nested subParts arrays onto their parent Main Object cards
  for (const ca of CUSTOM_PARAMETRIC_ASSETS) {
    if (!ca.parentAssetId) continue;
    const child = customById.get(ca.id);
    const parent = customById.get(ca.parentAssetId);
    if (child && parent) {
      child.parentShortLabel = parent.shortLabel;
      parent.subParts.push(child);
    }
  }

  // 2. Built-in 6 Core Procedural Engine Families
  for (const fam of FAMILY_DEFINITIONS) {
    entries.push({
      id: `family:${fam.id}`,
      kind: 'core_family',
      name: fam.title,
      shortLabel: fam.shortLabel,
      category: fam.shortLabel,
      description: fam.description,
      sliderCount: fam.sliders.length,
      sliderLabels: fam.sliders.map((s) => s.label),
      colliderStrategy: fam.presets[0].recipe.colliderParams.strategy,
      defaultRecipe: cloneRecipe(fam.presets[0].recipe),
      presets: fam.presets.map((p) => ({
        id: p.id,
        label: p.label,
        recipe: cloneRecipe(p.recipe),
      })),
      isSubPart: false,
      subParts: [],
    });
  }

  // 3. Locally saved parametric variations in the Engine Kit Shelf
  for (const bp of savedBlueprints) {
    entries.push({
      id: `saved:${bp.id}`,
      kind: 'saved_variant',
      name: bp.recipe.name,
      shortLabel: bp.recipe.customAssetId || bp.recipe.family,
      category: 'Saved Variants',
      description: `Saved tuning (${bp.boundsLabel}, ${bp.triangles.toLocaleString()} tris, Seed ${bp.recipe.seed}).`,
      sliderCount: Object.keys(bp.recipe.geometryParams).length,
      sliderLabels: Object.keys(bp.recipe.geometryParams),
      colliderStrategy: bp.recipe.colliderParams.strategy,
      defaultRecipe: cloneRecipe(bp.recipe),
      presets: [
        {
          id: bp.id,
          label: `Seed ${bp.recipe.seed}`,
          recipe: cloneRecipe(bp.recipe),
        },
      ],
      savedBlueprintId: bp.id,
      isSubPart: false,
      subParts: [],
    });
  }

  return entries;
}

export interface CatalogCategorySummary {
  name: string;
  count: number;
}

/**
 * Returns sorted top-level categories with live item counts for scalable 1,000+ library filtering.
 */
export function getCatalogCategories(entries: ProceduralCatalogEntry[]): CatalogCategorySummary[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (e.isSubPart) continue;
    counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * Filters the procedural catalog with hierarchical awareness and multi-token search:
 * - Scales cleanly to 1,000+ procedurals via category slicing and space-separated token matching.
 * - When browsing (`query === ''`) under `'main_objects'` or `'all'`, returns top-level Main Objects
 *   (each carrying its nested `subParts` for clean inline drill-down without visual clutter).
 * - When searching (`query.length > 0`), searches across BOTH Main Objects and Sub-Parts so
 *   matching sub-objects immediately pop up with their parent breadcrumb!
 */
export function filterProceduralCatalog(
  entries: ProceduralCatalogEntry[],
  query: string,
  filterCategory: string,
  exactCategory?: string,
): ProceduralCatalogEntry[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const hasQuery = tokens.length > 0;

  const matches = entries.filter((item) => {
    if (filterCategory === 'custom_forge' && item.kind !== 'custom_forge') return false;
    if (filterCategory === 'core_family' && item.kind !== 'core_family') return false;
    if (filterCategory === 'saved_variant' && item.kind !== 'saved_variant') return false;
    if (filterCategory === 'sub_parts' && !item.isSubPart) return false;

    if (!hasQuery && (filterCategory === 'all' || filterCategory === 'main_objects') && item.isSubPart) {
      return false;
    }

    if (exactCategory && exactCategory !== 'all' && item.category !== exactCategory) {
      return false;
    }

    if (
      filterCategory !== 'all' &&
      filterCategory !== 'main_objects' &&
      filterCategory !== 'sub_parts' &&
      filterCategory !== 'custom_forge' &&
      filterCategory !== 'core_family' &&
      filterCategory !== 'saved_variant' &&
      item.category !== filterCategory
    ) {
      return false;
    }

    if (!hasQuery) return true;
    const haystack = [
      item.name,
      item.shortLabel,
      item.category,
      item.description,
      item.parentShortLabel ?? '',
      ...item.sliderLabels,
      ...item.presets.map((p) => p.label),
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });

  if (hasQuery) {
    // Surface Main Objects ahead of Sub-Parts when both match a search query
    matches.sort((a, b) => Number(a.isSubPart) - Number(b.isSubPart));
  }

  return matches;
}

export function isCatalogEntryActive(
  entry: ProceduralCatalogEntry,
  activeRecipe: ProceduralRecipe,
): boolean {
  if (entry.kind === 'custom_forge') {
    return (
      activeRecipe.family === 'custom_asset' &&
      activeRecipe.customAssetId === entry.defaultRecipe.customAssetId
    );
  }
  if (entry.kind === 'core_family') {
    return activeRecipe.family === entry.defaultRecipe.family;
  }
  return (
    activeRecipe.name === entry.defaultRecipe.name &&
    activeRecipe.seed === entry.defaultRecipe.seed &&
    activeRecipe.family === entry.defaultRecipe.family
  );
}
