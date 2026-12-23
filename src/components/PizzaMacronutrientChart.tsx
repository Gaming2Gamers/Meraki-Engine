import { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  computePizzaMacronutrientBreakdown,
  PizzaIngredientFocusId,
  PizzaInteractiveSimState,
  PizzaMacroNutrientKey,
  PizzaMacroScope,
  PizzaNutrientBreakdownDatum,
} from '../customAssets/food/pizzaMath';

export interface PizzaMacronutrientChartProps {
  simState: PizzaInteractiveSimState;
  scope: PizzaMacroScope;
  focusId: PizzaIngredientFocusId;
  onChangeScope?: (nextScope: PizzaMacroScope) => void;
  onChangeFocus?: (nextFocus: PizzaIngredientFocusId) => void;
  variant?: 'hud' | 'inspector';
}

interface CaloricArcDatum {
  key: PizzaMacroNutrientKey;
  label: string;
  kcal: number;
  pct: number;
  colorHex: string;
}

const INGREDIENT_FILTER_TABS: ReadonlyArray<{
  id: PizzaIngredientFocusId;
  label: string;
}> = [
  { id: 'all', label: 'All Zaa' },
  { id: 'dough', label: 'Dough' },
  { id: 'sauce', label: 'Sauce' },
  { id: 'cheese', label: 'Cheese' },
  { id: 'toppings', label: 'Top' },
  { id: 'single_tomato', label: '1 Tom' },
  { id: 'raw_milk', label: 'Milk' },
];

const SCOPE_TABS: ReadonlyArray<{
  id: PizzaMacroScope;
  label: string;
}> = [
  { id: 'per_slice', label: '1 Slice' },
  { id: 'whole_pie', label: 'Whole Zaa' },
  { id: 'remaining_pie', label: 'Left' },
];

function formatAmount(amount: number, unit: 'g' | 'mg'): string {
  if (unit === 'mg') {
    return `${d3.format(',.0f')(amount)}mg`;
  }
  return amount >= 100 ? `${d3.format('.0f')(amount)}g` : `${d3.format('.1f')(amount)}g`;
}

/**
 * Dynamic D3 Macronutrient & Sodium Breakdown Chart (`Protein`, `Carbohydrates`, `Fats`, `Sodium`)
 * for the Farm-to-Zaa manufacturing HUD and 3D sub-part ingredient inspection workflow.
 *
 * Uses `d3.pie` + `d3.arc` for the dual-ring Caloric Energy + Sodium %DV radial gauge,
 * and `d3.scaleLinear` + stacked cumulative segments for per-ingredient nutrient bars.
 */
export function PizzaMacronutrientChart({
  simState,
  scope,
  focusId,
  onChangeScope,
  onChangeFocus,
  variant = 'hud',
}: PizzaMacronutrientChartProps) {
  const [hoveredNutrient, setHoveredNutrient] = useState<PizzaMacroNutrientKey | null>(null);

  const breakdown = useMemo(
    () => computePizzaMacronutrientBreakdown(simState, scope, focusId),
    [simState, scope, focusId],
  );

  // 1. D3 Radial Donut (outer ring = caloric share of Protein / Carbs / Fats; inner ring = Sodium % FDA DV)
  const radialGeometry = useMemo(() => {
    const [protein, carbs, fat, sodium] = breakdown.nutrients;
    const caloricSlices: CaloricArcDatum[] = [
      {
        key: 'protein',
        label: protein.shortLabel,
        kcal: Math.max(0.1, protein.kcalContribution),
        pct: protein.caloricSharePct,
        colorHex: protein.colorHex,
      },
      {
        key: 'carbs',
        label: carbs.shortLabel,
        kcal: Math.max(0.1, carbs.kcalContribution),
        pct: carbs.caloricSharePct,
        colorHex: carbs.colorHex,
      },
      {
        key: 'fat',
        label: fat.shortLabel,
        kcal: Math.max(0.1, fat.kcalContribution),
        pct: fat.caloricSharePct,
        colorHex: fat.colorHex,
      },
    ];

    const pieGen = d3
      .pie<CaloricArcDatum>()
      .sort(null)
      .padAngle(0.045)
      .value((d) => d.kcal);

    const outerArcGen = d3
      .arc<d3.PieArcDatum<CaloricArcDatum>>()
      .innerRadius(25)
      .outerRadius(36)
      .cornerRadius(2);

    const hoveredOuterArcGen = d3
      .arc<d3.PieArcDatum<CaloricArcDatum>>()
      .innerRadius(24)
      .outerRadius(38)
      .cornerRadius(2);

    const arcs = pieGen(caloricSlices).map((arcDatum) => ({
      datum: arcDatum.data,
      path: outerArcGen(arcDatum) ?? '',
      hoverPath: hoveredOuterArcGen(arcDatum) ?? '',
    }));

    // Inner concentric D3 arc for Sodium (% of 2,300 mg FDA Daily Value, capped cleanly at 100% ring sweep)
    const sodiumTrackGen = d3
      .arc<{ startAngle: number; endAngle: number }>()
      .innerRadius(18)
      .outerRadius(22)
      .cornerRadius(2);

    const sodiumClamped01 = Math.min(1, Math.max(0.03, sodium.dailyValuePct / 100));
    const sodiumTrackPath =
      sodiumTrackGen({ startAngle: 0, endAngle: Math.PI * 2 }) ?? '';
    const sodiumFillPath =
      sodiumTrackGen({ startAngle: 0, endAngle: sodiumClamped01 * Math.PI * 2 }) ?? '';

    return {
      arcs,
      sodium,
      sodiumTrackPath,
      sodiumFillPath,
    };
  }, [breakdown]);

  // 2. D3 Horizontal Stacked Bar Scale (% FDA Daily Value domain, stacked by ingredient contribution)
  const barLayout = useMemo(() => {
    const trackWidth = 114;
    const maxDvPct = Math.max(
      40,
      d3.max(breakdown.nutrients, (n) => n.dailyValuePct) ?? 100,
    );
    const domainMax = Math.min(260, Math.max(50, Math.ceil(maxDvPct / 10) * 10));
    const xScale = d3.scaleLinear().domain([0, domainMax]).range([0, trackWidth]).clamp(true);
    const dv100X = domainMax >= 100 ? xScale(100) : null;

    const rows = breakdown.nutrients.map((nut: PizzaNutrientBreakdownDatum) => {
      const totalBarPx = Math.max(3, xScale(nut.dailyValuePct));
      let cursorPx = 0;
      const stackedRects = nut.segments
        .filter((seg) => seg.amount > 0)
        .map((seg) => {
          const w = Math.max(1.5, seg.share01 * totalBarPx);
          const x = cursorPx;
          cursorPx += w;
          return {
            ...seg,
            x,
            width: Math.max(1, Math.min(w, trackWidth - x)),
          };
        });

      return {
        nutrient: nut,
        totalBarPx,
        stackedRects,
      };
    });

    return {
      trackWidth,
      domainMax,
      dv100X,
      rows,
    };
  }, [breakdown]);

  const activeHoverDatum = hoveredNutrient
    ? breakdown.nutrients.find((n) => n.key === hoveredNutrient) ?? null
    : null;

  return (
    <section
      aria-label="D3 Macronutrient and Sodium Breakdown"
      data-testid={
        variant === 'inspector' ? 'pizza-d3-macro-inspector' : 'pizza-d3-macro-chart'
      }
      className="bg-[#0b0e14] border border-[#222a3a] rounded p-2 text-[#eceef2]"
    >
      {/* Top Row: Title + Scope Switcher */}
      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <span className="text-[10px] font-semibold text-[#f8fafc] truncate">
          Macronutrients &amp; Sodium
        </span>
        {onChangeScope ? (
          <div
            role="group"
            aria-label="Nutrition serving scope"
            className="flex items-center gap-0.5 bg-[#141923] border border-[#232b3a] rounded p-0.5 shrink-0"
          >
            {SCOPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`pizza-macro-scope-${tab.id}`}
                aria-pressed={scope === tab.id}
                onClick={() => onChangeScope(tab.id)}
                className={`text-[8.5px] font-medium px-1.5 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                  scope === tab.id
                    ? 'bg-[#263147] text-white font-semibold'
                    : 'text-[#8e9db5] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-[9px] font-mono tabular-nums text-[#94a3b8] whitespace-nowrap">
            {breakdown.scopeLabel}
          </span>
        )}
      </div>

      {/* Ingredient Filter Tabs (Manufacturing & Ingredient Inspection Selector) */}
      {onChangeFocus && (
        <div
          role="group"
          aria-label="Inspect ingredient macronutrients"
          className="grid grid-cols-7 gap-0.5 mb-1.5"
        >
          {INGREDIENT_FILTER_TABS.map((ing) => (
            <button
              key={ing.id}
              type="button"
              data-testid={`pizza-macro-focus-${ing.id}`}
              aria-pressed={focusId === ing.id}
              onClick={() => onChangeFocus(ing.id)}
              className={`text-[8.5px] font-medium py-0.5 px-0.5 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                focusId === ing.id
                  ? 'bg-amber-500/25 border-amber-400/75 text-amber-100 font-semibold'
                  : 'bg-[#141923] border-[#222a3a] text-[#94a3b8] hover:text-white'
              }`}
            >
              {ing.label}
            </button>
          ))}
        </div>
      )}

      {/* Main D3 Dual-Lens SVG Canvas: Radial Donut + 4 Stacked Horizontal Bars */}
      <div className="flex items-center gap-2">
        {/* Left D3 SVG: Caloric Energy Donut + Concentric Sodium %DV Gauge */}
        <svg
          width={80}
          height={80}
          viewBox="-40 -40 80 80"
          role="img"
          aria-label={`Caloric split and sodium gauge for ${breakdown.focusLabel}: ${breakdown.totalKcal} kilocalories, ${breakdown.sodiumMg} milligrams sodium`}
          data-testid="pizza-d3-radial-svg"
          className="shrink-0 overflow-visible"
        >
          {/* Outer Caloric Slices (Protein, Carbs, Fats) */}
          {radialGeometry.arcs.map((arc) => {
            const isHovered = hoveredNutrient === arc.datum.key;
            return (
              <path
                key={arc.datum.key}
                d={isHovered ? arc.hoverPath : arc.path}
                fill={arc.datum.colorHex}
                fillOpacity={hoveredNutrient && !isHovered ? 0.45 : 0.94}
                data-testid={`pizza-d3-arc-${arc.datum.key}`}
                onMouseEnter={() => setHoveredNutrient(arc.datum.key)}
                onMouseLeave={() => setHoveredNutrient(null)}
                className="transition-opacity duration-150 cursor-pointer"
              >
                <title>
                  {`${arc.datum.label}: ${arc.datum.pct}% of calories (${arc.datum.kcal} kcal)`}
                </title>
              </path>
            );
          })}

          {/* Inner Sodium %DV Track & Active Arc */}
          <path d={radialGeometry.sodiumTrackPath} fill="#182030" />
          <path
            d={radialGeometry.sodiumFillPath}
            fill={radialGeometry.sodium.colorHex}
            fillOpacity={
              hoveredNutrient && hoveredNutrient !== 'sodium' ? 0.5 : 0.95
            }
            data-testid="pizza-d3-arc-sodium"
            onMouseEnter={() => setHoveredNutrient('sodium')}
            onMouseLeave={() => setHoveredNutrient(null)}
            className="transition-opacity duration-150 cursor-pointer"
          >
            <title>
              {`Sodium: ${radialGeometry.sodium.amount} mg (${radialGeometry.sodium.dailyValuePct}% FDA DV)`}
            </title>
          </path>

          {/* Center Tabular Metric Readout */}
          <text
            x={0}
            y={-2}
            textAnchor="middle"
            className="fill-[#f8fafc] font-mono text-[10px] font-semibold"
          >
            {activeHoverDatum
              ? `${activeHoverDatum.dailyValuePct}%`
              : `${breakdown.totalKcal}`}
          </text>
          <text
            x={0}
            y={8}
            textAnchor="middle"
            className="fill-[#94a3b8] font-mono text-[7.5px]"
          >
            {activeHoverDatum ? `${activeHoverDatum.shortLabel} DV` : 'kcal'}
          </text>
        </svg>

        {/* Right D3 SVG: 4 Stacked Ingredient-Contribution Bars (Protein, Carbs, Fats, Sodium) */}
        <svg
          width={204}
          height={80}
          viewBox="0 0 204 80"
          role="img"
          aria-label={`Protein ${breakdown.proteinG}g, Carbohydrates ${breakdown.carbsG}g, Fats ${breakdown.fatG}g, Sodium ${breakdown.sodiumMg}mg`}
          data-testid="pizza-d3-bars-svg"
          className="w-full h-[80px] overflow-visible"
        >
          {/* Optional 100% FDA Daily Value Reference Line */}
          {barLayout.dv100X !== null && (
            <line
              x1={42 + barLayout.dv100X}
              y1={3}
              x2={42 + barLayout.dv100X}
              y2={77}
              stroke="#334155"
              strokeWidth={1}
              strokeDasharray="2 2"
            />
          )}

          {barLayout.rows.map((row, idx) => {
            const y = 5 + idx * 19;
            const nut = row.nutrient;
            const isHovered = hoveredNutrient === nut.key;
            return (
              <g
                key={nut.key}
                data-testid={`pizza-d3-row-${nut.key}`}
                onMouseEnter={() => setHoveredNutrient(nut.key)}
                onMouseLeave={() => setHoveredNutrient(null)}
                className="cursor-pointer"
              >
                {/* Nutrient Label */}
                <text
                  x={0}
                  y={y + 8.5}
                  className={`font-sans text-[9px] ${
                    isHovered ? 'fill-white font-semibold' : 'fill-[#cbd5e1] font-medium'
                  }`}
                >
                  {nut.shortLabel}
                </text>

                {/* Bar Background Track */}
                <rect
                  x={42}
                  y={y + 1.5}
                  width={barLayout.trackWidth}
                  height={8.5}
                  rx={2}
                  fill="#151b26"
                />

                {/* Stacked Per-Ingredient Segments (or Nutrient Color when 1 Ingredient Focused) */}
                {focusId === 'all'
                  ? row.stackedRects.map((seg) => (
                      <rect
                        key={seg.ingredientId}
                        x={42 + seg.x}
                        y={y + 1.5}
                        width={seg.width}
                        height={8.5}
                        rx={1.2}
                        fill={seg.colorHex}
                        fillOpacity={hoveredNutrient && !isHovered ? 0.55 : 0.92}
                      >
                        <title>
                          {`${seg.shortLabel}: ${formatAmount(seg.amount, nut.unit)} ${nut.label} (${Math.round(seg.share01 * 100)}%)`}
                        </title>
                      </rect>
                    ))
                  : row.totalBarPx > 0 && (
                      <rect
                        x={42}
                        y={y + 1.5}
                        width={row.totalBarPx}
                        height={8.5}
                        rx={2}
                        fill={nut.colorHex}
                        fillOpacity={0.92}
                      />
                    )}

                {/* Right-Aligned Tabular Value (g or mg) */}
                <text
                  x={203}
                  y={y + 8.5}
                  textAnchor="end"
                  data-testid={`pizza-d3-val-${nut.key}`}
                  className="fill-[#f8fafc] font-mono text-[8.8px] font-semibold"
                >
                  {formatAmount(nut.amount, nut.unit)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Unboxed Metadata Legend & Active Ingredient Attribution Line (Zero-Pill Discipline) */}
      <div className="mt-1.5 pt-1 border-t border-[#1d2433] flex items-center justify-between gap-1.5 text-[8.5px] text-[#94a3b8]">
        {focusId === 'all' ? (
          <div className="flex items-center gap-1.5 truncate">
            {breakdown.pieLayers.map((layer, idx) => (
              <span key={layer.id} className="inline-flex items-center gap-1 shrink-0">
                {idx > 0 && <span aria-hidden="true">·</span>}
                <svg
                  width={6}
                  height={6}
                  viewBox="0 0 6 6"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <rect width={6} height={6} rx={1.2} fill={layer.colorHex} />
                </svg>
                <span>{layer.shortLabel}</span>
              </span>
            ))}
          </div>
        ) : (
          <span data-testid="pizza-d3-focus-label" className="text-[#cbd5e1] truncate">
            {breakdown.focusLabel} · {breakdown.totalMassG}g
          </span>
        )}
        <span className="font-mono tabular-nums text-[#cbd5e1] whitespace-nowrap shrink-0">
          {activeHoverDatum
            ? `${activeHoverDatum.caloricSharePct > 0 ? `${activeHoverDatum.caloricSharePct}% kcal · ` : ''}${activeHoverDatum.dailyValuePct}% DV`
            : `${breakdown.nutrients[3].dailyValuePct}% Na DV`}
        </span>
      </div>

      {variant === 'inspector' && (
        <p className="mt-1 text-[9.5px] leading-snug text-[#9fb0c8]">
          {breakdown.focusNote}
        </p>
      )}
    </section>
  );
}
