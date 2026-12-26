import { ProceduralRecipe } from '../types/recipe';
import {
  getHomeDepotSkuByIndex,
  HomeDepotSkuRecord,
  synthesizeRecipeForHomeDepotSku,
} from './homeDepotSkuCatalog';

/**
 * Pure Deterministic Project Cart, Contractor Pick-List & Receipt BOM Engine.
 * Lives strictly inside `src/config/` with zero React/DOM dependencies so unit tests,
 * ELYSIUM, and PRISM can share exact cart & BOM schemas.
 */

export const PROJECT_CART_STORAGE_KEY = 'meraki_project_cart_v1';

export interface ProjectCartLineItem {
  id: string;
  kind: 'sku' | 'builder' | 'house_bom';
  skuNumber: string;
  aisleNumber: number;
  aisleCode: string;
  locationTag: string;
  title: string;
  specSummary: string;
  realDimsLabel: string;
  packCount: number;
  unitLabel: string;
  unitPriceUsd: number;
  unitMassKg: number;
  quantity: number;
  targetAssetId: string;
  skuIndex?: number;
  baseColor?: string;
  accentColor?: string;
  customRecipe?: ProceduralRecipe;
}

export interface ProjectCartAisleGroup {
  aisleNumber: number;
  aisleLabel: string;
  items: ProjectCartLineItem[];
  subtotalUsd: number;
}

export interface ProjectCartSummary {
  distinctLines: number;
  totalPackages: number;
  totalIndividualUnits: number;
  subtotalUsd: number;
  estimatedTaxUsd: number;
  grandTotalUsd: number;
  totalMassKg: number;
  totalMassLbs: number;
  aisleGroups: ProjectCartAisleGroup[];
}

export function addSkuToCart(
  cart: ProjectCartLineItem[],
  skuOrIndex: HomeDepotSkuRecord | number,
  addQty = 1,
): ProjectCartLineItem[] {
  const sku = typeof skuOrIndex === 'number' ? getHomeDepotSkuByIndex(skuOrIndex) : skuOrIndex;
  const qty = Math.max(1, Math.round(addQty));
  const id = `sku:${sku.skuNumber}`;
  const existing = cart.find((item) => item.id === id);
  if (existing) {
    return cart.map((item) =>
      item.id === id ? { ...item, quantity: Math.min(9999, item.quantity + qty) } : item,
    );
  }
  const next: ProjectCartLineItem = {
    id,
    kind: 'sku',
    skuNumber: sku.skuNumber,
    aisleNumber: sku.aisleNumber,
    aisleCode: sku.aisleCode,
    locationTag: sku.locationTag,
    title: sku.title,
    specSummary: sku.specSummary,
    realDimsLabel: sku.realDimsLabel,
    packCount: sku.packCount,
    unitLabel: sku.packCount > 1 ? `pack (${sku.packCount})` : 'ea',
    unitPriceUsd: sku.priceUsd,
    unitMassKg: sku.massKg,
    quantity: qty,
    targetAssetId: sku.targetAssetId,
    skuIndex: sku.index,
    baseColor: sku.baseColor,
    accentColor: sku.accentColor,
  };
  return [...cart, next];
}

export function addBuilderRecipeToCart(
  cart: ProjectCartLineItem[],
  recipe: ProceduralRecipe,
  options?: {
    unitPriceUsd?: number;
    aisleNumber?: number;
    locationTag?: string;
    realDimsLabel?: string;
  },
  addQty = 1,
): ProjectCartLineItem[] {
  const qty = Math.max(1, Math.round(addQty));
  const assetId = recipe.customAssetId ?? recipe.family;
  const id = `builder:${assetId}:${recipe.presetId}`;
  const existing = cart.find((item) => item.id === id);
  if (existing) {
    return cart.map((item) =>
      item.id === id ? { ...item, quantity: Math.min(9999, item.quantity + qty) } : item,
    );
  }
  const aisleNum = options?.aisleNumber ?? (assetId.startsWith('const_') ? 1 : 24);
  const aisleCode = `A${String(aisleNum).padStart(2, '0')}`;
  const estPrice =
    options?.unitPriceUsd ??
    Number(Math.max(14.5, (recipe.physicsParams.massKg || 8) * 6.5).toFixed(2));
  const next: ProjectCartLineItem = {
    id,
    kind: 'builder',
    skuNumber: `BLD-${assetId.slice(0, 12).toUpperCase()}`,
    aisleNumber: aisleNum,
    aisleCode,
    locationTag: options?.locationTag ?? `Aisle ${String(aisleNum).padStart(2, '0')} · Custom 3D Forge`,
    title: recipe.name,
    specSummary: `Seed #${recipe.seed} · ${recipe.materialParams.preset.replace(/_/g, ' ')}`,
    realDimsLabel: options?.realDimsLabel ?? '1:1 Meter-Scale 3D Assembly',
    packCount: 1,
    unitLabel: 'ea',
    unitPriceUsd: estPrice,
    unitMassKg: Number((recipe.physicsParams.massKg || 5).toFixed(2)),
    quantity: qty,
    targetAssetId: assetId,
    baseColor: recipe.materialParams.baseColor,
    accentColor: recipe.materialParams.accentColor,
    customRecipe: recipe,
  };
  return [...cart, next];
}

const BOM_CATEGORY_TO_AISLE: Record<string, { aisle: number; assetId: string; massPerUnitKg: number }> = {
  Masonry: { aisle: 3, assetId: 'const_concrete_block_v1', massPerUnitKg: 36.2 },
  Lumber: { aisle: 1, assetId: 'const_lumber_rack_v1', massPerUnitKg: 5.8 },
  'Trusses & Deck': { aisle: 1, assetId: 'const_house_roof_truss_v1', massPerUnitKg: 48.0 },
  Envelope: { aisle: 2, assetId: 'const_plywood_sheet_v1', massPerUnitKg: 21.5 },
  Roofing: { aisle: 8, assetId: 'const_roof_shingles_v1', massPerUnitKg: 31.8 },
  'MEP Rough-In': { aisle: 13, assetId: 'const_elec_roughin_v1', massPerUnitKg: 0.35 },
  HVAC: { aisle: 17, assetId: 'const_hvac_unit_v1', massPerUnitKg: 82.0 },
  Millwork: { aisle: 6, assetId: 'const_entry_door_v1', massPerUnitKg: 19.0 },
  'Doors & Locks': { aisle: 6, assetId: 'const_entry_door_v1', massPerUnitKg: 41.0 },
  'Vinyl Windows': { aisle: 7, assetId: 'const_window_unit_v1', massPerUnitKg: 26.0 },
  'Kitchen/Bath/Hearth': { aisle: 19, assetId: 'const_kitchen_cabinet_v1', massPerUnitKg: 210.0 },
  'Seismic & Storm Kit': { aisle: 14, assetId: 'const_storm_seismic_retro_v1', massPerUnitKg: 195.0 },
  'Solar & Battery': { aisle: 15, assetId: 'const_solar_ev_station_v1', massPerUnitKg: 168.0 },
};

export function importHouseBomToCart(
  cart: ProjectCartLineItem[],
  bomItems: ReadonlyArray<{
    skuCategory: string;
    itemLabel: string;
    quantity: number;
    unit: string;
    lineTotalUsd: number;
  }>,
): ProjectCartLineItem[] {
  let next = [...cart];
  for (let i = 0; i < bomItems.length; i++) {
    const row = bomItems[i]!;
    const meta = BOM_CATEGORY_TO_AISLE[row.skuCategory] ?? {
      aisle: 1,
      assetId: 'const_lumber_rack_v1',
      massPerUnitKg: 12.0,
    };
    const qty = Math.max(1, Math.round(row.quantity));
    const unitPrice = Number((row.lineTotalUsd / qty).toFixed(2));
    const id = `house_bom:${row.skuCategory}:${row.itemLabel}`;
    const aisleCode = `A${String(meta.aisle).padStart(2, '0')}`;
    const skuNumber = `HD-${String(meta.aisle).padStart(2, '0')}-BOM${String(i + 1).padStart(2, '0')}`;
    const existingIdx = next.findIndex((c) => c.id === id);
    const entry: ProjectCartLineItem = {
      id,
      kind: 'house_bom',
      skuNumber,
      aisleNumber: meta.aisle,
      aisleCode,
      locationTag: `Aisle ${String(meta.aisle).padStart(2, '0')} · House Take-Off`,
      title: row.itemLabel,
      specSummary: `${row.skuCategory} · Modular House Take-Off`,
      realDimsLabel: `${qty} ${row.unit}`,
      packCount: 1,
      unitLabel: row.unit,
      unitPriceUsd: unitPrice,
      unitMassKg: meta.massPerUnitKg,
      quantity: qty,
      targetAssetId: meta.assetId,
    };
    if (existingIdx >= 0) {
      next[existingIdx] = entry;
    } else {
      next.push(entry);
    }
  }
  return next;
}

export function updateCartItemQty(
  cart: ProjectCartLineItem[],
  itemId: string,
  nextQty: number,
): ProjectCartLineItem[] {
  const q = Math.round(nextQty);
  if (q <= 0) {
    return cart.filter((item) => item.id !== itemId);
  }
  return cart.map((item) =>
    item.id === itemId ? { ...item, quantity: Math.min(9999, q) } : item,
  );
}

export function removeCartItem(
  cart: ProjectCartLineItem[],
  itemId: string,
): ProjectCartLineItem[] {
  return cart.filter((item) => item.id !== itemId);
}

export function resolveRecipeForCartItem(item: ProjectCartLineItem): ProceduralRecipe | null {
  if (item.customRecipe) return item.customRecipe;
  if (typeof item.skuIndex === 'number') {
    return synthesizeRecipeForHomeDepotSku(item.skuIndex);
  }
  return null;
}

export function computeProjectCartTotals(
  cart: ReadonlyArray<ProjectCartLineItem>,
  taxRate = 0.0825,
): ProjectCartSummary {
  let totalPackages = 0;
  let totalIndividualUnits = 0;
  let subtotalUsd = 0;
  let totalMassKg = 0;
  const byAisle = new Map<number, ProjectCartLineItem[]>();

  for (const item of cart) {
    totalPackages += item.quantity;
    totalIndividualUnits += item.quantity * Math.max(1, item.packCount);
    subtotalUsd += item.unitPriceUsd * item.quantity;
    totalMassKg += item.unitMassKg * item.quantity;
    const list = byAisle.get(item.aisleNumber) ?? [];
    list.push(item);
    byAisle.set(item.aisleNumber, list);
  }

  subtotalUsd = Number(subtotalUsd.toFixed(2));
  const estimatedTaxUsd = Number((subtotalUsd * taxRate).toFixed(2));
  const grandTotalUsd = Number((subtotalUsd + estimatedTaxUsd).toFixed(2));
  totalMassKg = Number(totalMassKg.toFixed(1));
  const totalMassLbs = Math.round(totalMassKg * 2.20462);

  const aisleGroups: ProjectCartAisleGroup[] = Array.from(byAisle.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([aisleNumber, items]) => ({
      aisleNumber,
      aisleLabel: `Aisle ${String(aisleNumber).padStart(2, '0')}`,
      items,
      subtotalUsd: Number(
        items.reduce((acc, row) => acc + row.unitPriceUsd * row.quantity, 0).toFixed(2),
      ),
    }));

  return {
    distinctLines: cart.length,
    totalPackages,
    totalIndividualUnits,
    subtotalUsd,
    estimatedTaxUsd,
    grandTotalUsd,
    totalMassKg,
    totalMassLbs,
    aisleGroups,
  };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function formatProjectCartCsv(cart: ReadonlyArray<ProjectCartLineItem>): string {
  const summary = computeProjectCartTotals(cart);
  const header = [
    'SKU_Number',
    'Aisle_Location',
    'Item_Title',
    'Dimensions_Pack',
    'Qty',
    'Pack_Count',
    'Total_Units',
    'Unit_Price_USD',
    'Line_Total_USD',
    'Line_Weight_kg',
  ].join(',');
  const rows = summary.aisleGroups.flatMap((g) =>
    g.items.map((it) =>
      [
        escapeCsvCell(it.skuNumber),
        escapeCsvCell(it.locationTag),
        escapeCsvCell(it.title),
        escapeCsvCell(it.realDimsLabel),
        it.quantity,
        it.packCount,
        it.quantity * Math.max(1, it.packCount),
        it.unitPriceUsd.toFixed(2),
        (it.unitPriceUsd * it.quantity).toFixed(2),
        (it.unitMassKg * it.quantity).toFixed(1),
      ].join(','),
    ),
  );
  rows.push(
    [
      'SUBTOTAL',
      '',
      `${summary.distinctLines} lines / ${summary.totalPackages} pkgs`,
      '',
      summary.totalPackages,
      '',
      summary.totalIndividualUnits,
      '',
      summary.subtotalUsd.toFixed(2),
      summary.totalMassKg.toFixed(1),
    ].join(','),
  );
  rows.push(
    ['EST_TAX_8.25%', '', '', '', '', '', '', '', summary.estimatedTaxUsd.toFixed(2), ''].join(','),
  );
  rows.push(
    ['GRAND_TOTAL', '', '', '', '', '', '', '', summary.grandTotalUsd.toFixed(2), `${summary.totalMassLbs} lbs`].join(','),
  );
  return [header, ...rows].join('\n');
}

export function loadProjectCartFromStorage(): ProjectCartLineItem[] {
  if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) return [];
  try {
    const raw = globalThis.localStorage.getItem(PROJECT_CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ProjectCartLineItem[]) : [];
  } catch {
    return [];
  }
}

export function saveProjectCartToStorage(cart: ReadonlyArray<ProjectCartLineItem>): void {
  if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) return;
  try {
    globalThis.localStorage.setItem(PROJECT_CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // Ignore storage quota limits
  }
}
