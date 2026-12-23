import { useRef, useState } from 'react';
import {
  Activity,
  Apple,
  Armchair,
  ArrowUpDown,
  Calculator,
  Camera,
  Check,
  Cpu,
  Crosshair,
  DoorOpen,
  Flame,
  Frame,
  Gauge,
  ImagePlus,
  KeyRound,
  Layers,
  Lightbulb,
  Lock,
  LockOpen,
  Palette,
  Pause,
  Plane,
  Play,
  Power,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Sparkles,
  Sprout,
  Thermometer,
  TrainFront,
  Trash2,
  Utensils,
  Volume2,
  Wrench,
  Zap,
} from 'lucide-react';
import { B747_CAMERA_VIEWS } from '../customAssets/aircraft/b747Math';
import { AssetInteractiveOverlayState } from '../families/types';
import { PizzaMacronutrientChart } from './PizzaMacronutrientChart';
import { ScratchPcbDesigner } from './ScratchPcbDesigner';
import {
  MUNITION_SPECS,
  MUZZLE_SPECS,
  OPTIC_SPECS,
  SANCTUARY_ATTACHMENT_SPECS,
  UNDERBARREL_SPECS,
} from '../customAssets/weapons/weaponMath';
import { WEAPON_SKIN_SPECS } from '../customAssets/weapons/weaponSkins';
import {
  GOLDEN_COMFORT_ADJUSTMENTS,
  GOLDEN_MAINTENANCE_CHECKLIST,
  NVR2_BATTERY_LED_HEX,
  NVR2_FAULT_CODES,
} from '../customAssets/robotics/goldenGp162Math';

interface InteractiveAssetHudProps {
  state: AssetInteractiveOverlayState | null;
  onDispatch: (action: string, payload?: string) => void;
  onUploadFramePhoto?: (file: File, slotIndex: number) => void;
  isGrowTimelapseRunning?: boolean;
  showAedPadsOnVrm?: boolean;
}

/**
 * Compact, unobtrusive studio HUD anchored at the top-right beneath the Co-Designer Bar.
 * Appears only for live interactive game-logic assets (Keypad Lock & Apple Tree Harvest).
 */
export function InteractiveAssetHud({
  state,
  onDispatch,
  onUploadFramePhoto,
  isGrowTimelapseRunning = false,
  showAedPadsOnVrm = false,
}: InteractiveAssetHudProps) {
  const [customPinInput, setCustomPinInput] = useState('');
  const [showPinHint, setShowPinHint] = useState(true);
  const [isDragOverPhoto, setIsDragOverPhoto] = useState(false);
  const [showAnatomy, setShowAnatomy] = useState(false);
  const [showSkins, setShowSkins] = useState(false);
  const [gpTab, setGpTab] = useState<'drive' | 'diag' | 'specs'>('drive');
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const skinsSectionRef = useRef<HTMLDivElement | null>(null);
  const anatomySectionRef = useRef<HTMLDivElement | null>(null);

  if (!state) return null;

  if (state.kind === 'pizza_process') {
    const stages: Array<{ id: typeof state.stageId; short: string }> = [
      { id: 'cow_to_cheese', short: '1. Cow→Cheese' },
      { id: 'tomato_to_sauce', short: '2. Tom→Sauce' },
      { id: 'dough_stretch', short: '3. Dough' },
      { id: 'sauce_and_cheese', short: '4. Assemble' },
      { id: 'baked_zaa', short: '5. Hot Zaa' },
      { id: 'full_farm_to_zaa', short: '6. Full Bench' },
    ];
    const chartSimState = {
      stage: state.stageId,
      tomatoCultivarId: state.tomatoCultivarId,
      saucePrepId: state.saucePrepId,
      cowBreedId: state.cowBreedId,
      mozzarellaStyle: state.mozzarellaStyle,
      toppingStyleId: state.toppingStyleId,
      sizeInches: state.sizeInches,
      bakeProgress01: state.bakeProgress01,
      showOneTomatoCoverage: state.showOneTomatoCoverage,
      pulledSliceIndex: state.pulledSliceIndex,
      slicePull01: state.pulledSliceIndex >= 0 ? 1 : 0,
      eatenSlices: state.eatenSlices,
    };
    return (
      <aside
        aria-label={`${state.itemName} Farm-to-Zaa Controls`}
        data-testid="pizza-process-hud"
        className="fixed top-[132px] sm:top-[56px] right-2.5 sm:right-4 z-20 w-[294px] sm:w-[336px] max-h-[300px] sm:max-h-[calc(100vh-112px)] overflow-y-auto bg-[#12161f] border border-[#2c3446] rounded-lg shadow-2xl p-2 text-[#eceef2] select-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-1 mb-1.5 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f8fafc] truncate">
            <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{state.itemName}</span>
          </div>
          <span
            data-testid="pizza-stage-badge"
            className="text-[9.5px] font-mono tabular-nums font-semibold text-amber-300 whitespace-nowrap shrink-0"
          >
            Step {state.stageStepNumber}/6 · {state.deckTempC}°C
          </span>
        </div>

        {/* 6-Stage Farm-to-Zaa Stepper */}
        <div className="mb-1.5">
          <div className="flex items-center justify-between text-[9.5px] text-[#9fb0c8] mb-1">
            <span>Farm-to-Zaa Pipeline</span>
            <button
              type="button"
              data-testid="pizza-btn-advance-stage"
              onClick={() => onDispatch('advance_stage')}
              className="text-[9.5px] font-semibold text-amber-300 hover:text-amber-200 underline cursor-pointer whitespace-nowrap"
            >
              Next Stage →
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {stages.map((st) => (
              <button
                key={st.id}
                type="button"
                data-testid={`pizza-stage-${st.id}`}
                onClick={() => onDispatch('set_stage', st.id)}
                className={`text-[9.5px] font-medium py-0.5 px-1.5 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                  state.stageId === st.id
                    ? 'bg-amber-500/25 border-amber-400/75 text-white font-semibold'
                    : 'bg-[#151a24] border-[#262f40] text-[#aab5c8] hover:text-white'
                }`}
              >
                {st.short}
              </button>
            ))}
          </div>
          <div className="mt-1 text-[9.5px] leading-snug text-[#cbd5e1] bg-[#0b0e14] border border-[#222a3a] rounded px-2 py-1">
            <div className="font-semibold text-[#f8fafc] truncate">{state.stageTitle}</div>
            <div className="text-[9px] text-[#94a3b8] truncate">{state.stageSummary}</div>
          </div>
        </div>

        {/* Tomato Option for Sauce & Exact "1 Tomato Makes..." Calculator */}
        <div
          data-testid="pizza-tomato-yield-card"
          className="bg-[#0b0e14] border border-[#222a3a] rounded p-1.5 mb-1.5"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-rose-300 mb-1">
            <span>Tomato Sauce Option (1-Tomato Yield)</span>
            <span className="font-mono tabular-nums text-[9.5px] text-[#94a3b8]">
              Target {state.sauceTargetG}g
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1 mb-1.5">
            {(
              [
                { id: 'san_marzano', label: 'Marzano' },
                { id: 'roma_paste', label: 'Roma' },
                { id: 'heirloom_beefsteak', label: 'Beefstk' },
                { id: 'sweet_cherry', label: 'Cherry' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`pizza-tomato-${t.id}`}
                onClick={() => onDispatch('set_tomato_cultivar', t.id)}
                className={`text-[9.5px] font-medium py-1 px-1 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                  state.tomatoCultivarId === t.id
                    ? 'bg-rose-500/25 border-rose-400/70 text-rose-100 font-semibold'
                    : 'bg-[#151a24] border-[#262f40] text-[#9fb0c8] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1 mb-1.5">
            {(
              [
                { id: 'raw_neapolitan', label: 'Raw Crush' },
                { id: 'simmered_marinara', label: 'Simmered' },
                { id: 'thick_ny_reduction', label: 'NY Thick' },
              ] as const
            ).map((sp) => (
              <button
                key={sp.id}
                type="button"
                data-testid={`pizza-prep-${sp.id}`}
                onClick={() => onDispatch('set_sauce_prep', sp.id)}
                className={`text-[9px] font-medium py-0.5 px-1 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  state.saucePrepId === sp.id
                    ? 'bg-[#222b3d] border-rose-400/55 text-white font-semibold'
                    : 'bg-[#141923] border-[#232b3a] text-[#8d9cb3] hover:text-white'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1 font-mono tabular-nums text-[9.5px] mb-1.5">
            <div className="bg-[#151a24] border border-[#242d3d] rounded px-1.5 py-1">
              <div className="text-[8.5px] text-[#94a3b8]">1 Tomato Sauce</div>
              <div data-testid="pizza-one-tomato-grams" className="font-semibold text-rose-200">
                {state.saucePerSingleTomatoG}g ({state.saucePerSingleTomatoMl}mL)
              </div>
            </div>
            <div className="bg-[#151a24] border border-[#242d3d] rounded px-1.5 py-1">
              <div className="text-[8.5px] text-[#94a3b8]">1 Tomato Covers</div>
              <div data-testid="pizza-one-tomato-slices" className="font-semibold text-amber-200">
                {state.pizzaPctFromOneTomato}% ({state.slicesCoveredByOneTomato} sl)
              </div>
            </div>
            <div className="bg-[#151a24] border border-[#242d3d] rounded px-1.5 py-1">
              <div className="text-[8.5px] text-[#94a3b8]">Per {state.sizeInches}&quot; Zaa</div>
              <div data-testid="pizza-tomatoes-needed" className="font-semibold text-[#f8fafc]">
                {state.tomatoesNeededForOnePizza} tom
              </div>
            </div>
          </div>
          <button
            type="button"
            data-testid="pizza-btn-one-tomato-arc"
            onClick={() => onDispatch('toggle_one_tomato_coverage')}
            className={`w-full text-[10px] font-semibold py-1 px-2 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
              state.showOneTomatoCoverage
                ? 'bg-amber-500/25 border-amber-400/75 text-amber-100'
                : 'bg-[#161b26] hover:bg-rose-500/20 border-[#2a3345] text-[#dce4f2]'
            }`}
          >
            {state.showOneTomatoCoverage
              ? `1-Tomato Sauce Arc ON (${state.pizzaPctFromOneTomato}% of ${state.sizeInches}" Zaa)`
              : `Show 1-Tomato Coverage on 3D Dough (${state.singleTomatoRawG}g Raw)`}
          </button>
        </div>

        {/* Cow -> Milk -> Curd -> Mozzarella Cheese Supply Chain */}
        <div
          data-testid="pizza-cow-cheese-card"
          className="bg-[#0b0e14] border border-[#222a3a] rounded p-1.5 mb-1.5"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-sky-300 mb-1">
            <span>Cow → Milk → Curd → Mozzarella</span>
            <button
              type="button"
              data-testid="pizza-btn-mozz-style"
              onClick={() => onDispatch('toggle_mozzarella_style')}
              className="text-[9px] font-mono text-sky-200 hover:text-white underline cursor-pointer whitespace-nowrap"
            >
              {state.mozzarellaStyleLabel}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1 mb-1.5">
            {(
              [
                { id: 'holstein', label: 'Holstein' },
                { id: 'jersey', label: 'Jersey' },
                { id: 'highland', label: 'Highland' },
                { id: 'hereford', label: 'Hereford' },
              ] as const
            ).map((b) => (
              <button
                key={b.id}
                type="button"
                data-testid={`pizza-cow-${b.id}`}
                onClick={() => onDispatch('set_cow_breed', b.id)}
                className={`text-[9.5px] font-medium py-1 px-1 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                  state.cowBreedId === b.id
                    ? 'bg-sky-500/25 border-sky-400/70 text-sky-100 font-semibold'
                    : 'bg-[#151a24] border-[#262f40] text-[#9fb0c8] hover:text-white'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1 font-mono tabular-nums text-[9.5px]">
            <div className="bg-[#151a24] border border-[#242d3d] rounded px-1.5 py-1">
              <div className="text-[8.5px] text-[#94a3b8]">Milk / 1 Zaa</div>
              <div data-testid="pizza-milk-per-zaa" className="font-semibold text-sky-200">
                {state.milkLitersForOnePizza} L → {state.mozzarellaTargetG}g
              </div>
            </div>
            <div className="bg-[#151a24] border border-[#242d3d] rounded px-1.5 py-1">
              <div className="text-[8.5px] text-[#94a3b8]">Curd Yield</div>
              <div className="font-semibold text-[#f8fafc]">
                {state.cheeseGramsPerLiterMilk}g/L ({state.cowButterfatPct}%)
              </div>
            </div>
            <div className="bg-[#151a24] border border-[#242d3d] rounded px-1.5 py-1">
              <div className="text-[8.5px] text-[#94a3b8]">1 Cow / Day</div>
              <div data-testid="pizza-per-cow-day" className="font-semibold text-emerald-300">
                {state.pizzasPerCowPerDay} zaas
              </div>
            </div>
          </div>
        </div>

        {/* Zaa Topping Style & Size Selector */}
        <div className="grid grid-cols-4 gap-1 mb-1.5">
          {(
            [
              { id: 'margherita_dop', label: 'Margh.' },
              { id: 'cup_char_pepperoni', label: 'Pepperoni' },
              { id: 'garden_harvest', label: 'Veggie' },
              { id: 'quattro_formaggi', label: '4-Cheese' },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              data-testid={`pizza-style-${st.id}`}
              onClick={() => onDispatch('set_topping_style', st.id)}
              className={`text-[9.5px] font-medium py-1 px-1 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                state.toppingStyleId === st.id
                  ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-100 font-semibold'
                  : 'bg-[#151a24] border-[#262f40] text-[#9fb0c8] hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1 mb-1.5 font-mono tabular-nums">
          {([10, 12, 16] as const).map((sz) => (
            <button
              key={sz}
              type="button"
              data-testid={`pizza-size-${sz}`}
              onClick={() => onDispatch('set_pizza_size', String(sz))}
              className={`text-[9.5px] py-0.5 px-1.5 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                state.sizeInches === sz
                  ? 'bg-[#252f44] border-[#52658c] text-white font-semibold'
                  : 'bg-[#151a24] border-[#262f40] text-[#94a3b8] hover:text-white'
              }`}
            >
              {sz}&quot; ({sz === 10 ? '200g' : sz === 12 ? '265g' : '460g'})
            </button>
          ))}
        </div>

        {/* Dynamic D3 Macronutrient & Sodium Breakdown Chart (Protein, Carbs, Fats, Sodium) */}
        <div className="mb-1.5">
          <PizzaMacronutrientChart
            simState={chartSimState}
            scope={state.macroScope}
            focusId={state.macroFocusId}
            onChangeScope={(nextScope) => onDispatch('set_macro_scope', nextScope)}
            onChangeFocus={(nextFocus) => onDispatch('set_macro_focus', nextFocus)}
            variant="hud"
          />
        </div>

        {/* Bake 450°C, Pull/Eat Hot Slice & Reset Actions */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            data-testid="pizza-btn-bake"
            onClick={() => onDispatch('bake_450c')}
            className="text-[10px] font-semibold py-1 px-2 rounded border bg-amber-500/20 hover:bg-amber-500/35 border-amber-400/60 text-amber-100 transition-colors cursor-pointer whitespace-nowrap truncate"
          >
            Bake 450°C
          </button>
          <button
            type="button"
            data-testid="pizza-btn-slice"
            onClick={() => onDispatch('pull_or_eat_slice')}
            className="text-[10px] font-semibold py-1 px-2 rounded border bg-rose-500/20 hover:bg-rose-500/35 border-rose-400/60 text-rose-100 transition-colors cursor-pointer whitespace-nowrap truncate"
          >
            {state.pulledSliceIndex >= 0
              ? `Eat Slice #${state.pulledSliceIndex + 1}`
              : `Pull Slice (${state.slicesRemaining}/${state.sliceCount})`}
          </button>
          <button
            type="button"
            data-testid="pizza-btn-reset"
            onClick={() => onDispatch('reset_zaa')}
            className="text-[10px] font-medium py-1 px-2 rounded border bg-[#161b26] hover:bg-[#222a3b] border-[#2a3345] text-[#dce4f2] transition-colors cursor-pointer whitespace-nowrap"
          >
            Reset Zaa
          </button>
        </div>
      </aside>
    );
  }

  if (state.kind === 'prusa_mk4s') {
    const isPrinting = state.mode === 'printing';
    const isProbing = state.mode === 'probing_loadcell';
    const isComplete = state.mode === 'sheet_flex_complete';
    return (
      <aside
        aria-label={`${state.printerName} Controls`}
        data-testid="prusa-mk4s-hud"
        className="fixed top-[132px] sm:top-[62px] right-2.5 sm:right-4 z-20 w-[282px] sm:w-[318px] max-h-[280px] sm:max-h-[calc(100vh-330px)] overflow-y-auto bg-[#12161f] border border-[#2c3446] rounded-lg shadow-2xl p-2.5 sm:p-3 text-[#eceef2] select-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f8fafc] truncate">
            <Cpu className="w-3.5 h-3.5 text-[#f96515] shrink-0" />
            <span className="truncate">{state.printerName}</span>
          </div>
          <span
            data-testid="prusa-mk4s-status"
            className="text-[9.5px] font-mono tabular-nums font-semibold text-[#f96515] whitespace-nowrap shrink-0"
          >
            {isProbing ? `MBL ${state.probePointDisplay}` : isComplete ? 'DONE · FLEX' : isPrinting ? 'HF0.4 · IS' : 'PAUSED'}
          </span>
        </div>

        {/* File, Progress & Layer Readout */}
        <div className="bg-[#0b0e14] border border-[#222a3a] rounded p-2 mb-2">
          <div className="flex items-center justify-between gap-2 text-[10px] text-[#9fb0c8] mb-1">
            <span className="font-mono truncate">{state.gcodeFile}</span>
            <span className="font-mono tabular-nums text-[#f8fafc] font-semibold shrink-0">
              {state.printProgressPct}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-[#1b2230] rounded overflow-hidden mb-1.5">
            <div
              className={`h-full transition-transform duration-150 origin-left ${
                isComplete ? 'bg-emerald-500' : isProbing ? 'bg-amber-500' : 'bg-[#f96515]'
              }`}
              style={{ transform: `scaleX(${Math.max(0.02, state.printProgressPct / 100)})` }}
            />
          </div>
          <div className="flex items-center justify-between text-[9.5px] text-[#94a3b8] font-mono tabular-nums">
            <span>
              Layer {state.currentLayer}/{state.totalLayers} · {state.estMinutesMk4s}m
            </span>
            <span>CHT {state.chtFlowMm3s.toFixed(1)} mm³/s</span>
          </div>
        </div>

        {/* Nozzle / MK52 Heatbed / 360° Blower / Loadcell Telemetry */}
        <div className="grid grid-cols-3 gap-1.5 mb-2 font-mono tabular-nums">
          <div className="bg-[#161b26] border border-[#262f40] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#94a3b8]">Nozzle CHT</div>
            <div className="text-[11px] font-semibold text-[#fb923c]">
              {state.nozzleTempC}/{state.nozzleTargetC}°C
            </div>
          </div>
          <div className="bg-[#161b26] border border-[#262f40] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#94a3b8]">MK52 Bed</div>
            <div className="text-[11px] font-semibold text-sky-300">
              {state.bedTempC}/{state.bedTargetC}°C
            </div>
          </div>
          <div className="bg-[#161b26] border border-[#262f40] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#94a3b8]">360° Fan</div>
            <div className="text-[11px] font-semibold text-emerald-300">
              {state.fan360Pct}% · {state.loadcellForceGrams}g
            </div>
          </div>
        </div>

        {/* Primary Transport & 25-Pt Loadcell Probe */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            data-testid="prusa-btn-pause"
            onClick={() => onDispatch('toggle_pause')}
            className={`text-[10.5px] font-semibold px-2 py-1.5 rounded border transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
              isPrinting
                ? 'bg-[#1b2230] hover:bg-[#253046] border-[#334059] text-[#f1f5f9]'
                : 'bg-[#f96515]/20 hover:bg-[#f96515]/35 border-[#f96515]/60 text-orange-100'
            }`}
          >
            {isPrinting ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isPrinting ? 'Pause Print' : 'Resume Print'}</span>
          </button>
          <button
            type="button"
            data-testid="prusa-btn-loadcell"
            onClick={() => onDispatch('run_loadcell_probe')}
            className={`text-[10.5px] font-semibold px-2 py-1.5 rounded border transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
              isProbing
                ? 'bg-amber-500/25 border-amber-400/70 text-amber-100'
                : 'bg-[#1b2230] hover:bg-[#f96515]/20 border-[#334059] hover:border-[#f96515]/55 text-[#f1f5f9]'
            }`}
          >
            <Crosshair className="w-3 h-3 text-[#f96515]" />
            <span>25-Pt Loadcell</span>
          </button>
        </div>

        {/* 3D Print Model Selector */}
        <div className="grid grid-cols-3 gap-1 mb-2">
          {(
            [
              { id: 'benchy', label: '3DBenchy' },
              { id: 'hex_gear', label: 'Hex Gear' },
              { id: 'cali_tower', label: '75° Arch' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={`prusa-model-${m.id}`}
              onClick={() => onDispatch('set_model', m.id)}
              className={`text-[10px] font-medium py-1 px-1.5 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                state.modelId === m.id
                  ? 'bg-[#f96515]/25 border-[#f96515]/70 text-white font-semibold'
                  : 'bg-[#151a24] border-[#262f40] text-[#aab5c8] hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Prusament Material Profile Selector */}
        <div className="grid grid-cols-3 gap-1 mb-2">
          {(
            [
              { id: 'pla', label: 'PLA 215°' },
              { id: 'petg', label: 'PETG 240°' },
              { id: 'pccf', label: 'PCCF 275°' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              data-testid={`prusa-fil-${f.id}`}
              onClick={() => onDispatch('set_filament', f.id)}
              className={`text-[10px] font-mono tabular-nums py-1 px-1 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                state.filamentId === f.id
                  ? 'bg-sky-500/20 border-sky-400/65 text-sky-100 font-semibold'
                  : 'bg-[#151a24] border-[#262f40] text-[#9fb0c8] hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Magnetic PEI Sheet & Speed Controls */}
        <div className="grid grid-cols-2 gap-1.5 mb-1.5">
          <button
            type="button"
            data-testid="prusa-btn-sheet-type"
            onClick={() => onDispatch('cycle_pei_sheet')}
            className="text-[10px] font-medium py-1 px-2 rounded border bg-[#161b26] hover:bg-[#222a3b] border-[#2a3345] text-[#dce4f2] cursor-pointer whitespace-nowrap truncate"
          >
            Sheet: {state.peiSheetLabel}
          </button>
          <button
            type="button"
            data-testid="prusa-btn-flex-pop"
            onClick={() => onDispatch('flex_pop_sheet')}
            className={`text-[10px] font-semibold py-1 px-2 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
              isComplete
                ? 'bg-emerald-500/25 border-emerald-400/65 text-emerald-100'
                : 'bg-[#161b26] hover:bg-emerald-500/20 border-[#2a3345] text-[#dce4f2]'
            }`}
          >
            {isComplete ? 'Start New Print' : 'Flex Pop PEI Sheet'}
          </button>
        </div>

        {/* Speed Multiplier + Live Event Line */}
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#222a3a]">
          <span className="text-[9.5px] text-[#94a3b8] truncate">
            Spool {state.spoolRemainingPct}% · Click 3D xLCD knob
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {([1, 2, 5] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                data-testid={`prusa-speed-${sp}`}
                onClick={() => onDispatch('set_speed', String(sp))}
                className={`px-1.5 py-0.5 text-[9.5px] font-mono tabular-nums rounded border cursor-pointer ${
                  state.speedMultiplier === sp
                    ? 'bg-[#f96515]/25 border-[#f96515]/70 text-white font-semibold'
                    : 'bg-[#141923] border-[#253044] text-[#9ba6bc] hover:text-white'
                }`}
              >
                {sp}×
              </button>
            ))}
          </div>
        </div>
      </aside>
    );
  }

  if (state.kind === 'golden_gp162') {
    const activeFault = state.activeFaultCode ? NVR2_FAULT_CODES[state.activeFaultCode] : null;
    const statusLabel = !state.powerOn
      ? state.deactivateBlocksInstalled
        ? 'SHIPPING BLOCKS'
        : state.circuitBreakerTripped
          ? 'BREAKER TRIP'
          : 'OFF · BRAKE LOCK'
      : state.activeFaultCode
        ? `TRIP ${state.activeFaultCode}-LED`
        : state.electronicLocked
          ? 'LOCKED'
          : state.oonapuActive
            ? 'OONAPU RIPPLE'
            : state.chargerConnected
              ? 'CHARGING XLR'
              : state.thermalRollbackActive
                ? 'THERMAL DERATE'
                : state.demoCruiseActive
                  ? `${state.linearSpeedMph.toFixed(1)} MPH`
                  : 'READY · 24V';

    return (
      <aside
        aria-label={`${state.displayName} Controls`}
        data-testid="golden-gp162-hud"
        className="fixed top-[132px] sm:top-[62px] right-2.5 sm:right-4 z-20 w-[294px] sm:w-[336px] max-h-[300px] sm:max-h-[calc(100vh-310px)] overflow-y-auto bg-[#12161f] border border-[#2c3446] rounded-lg shadow-2xl p-2.5 sm:p-3 text-[#eceef2] select-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f8fafc] truncate">
            <Gauge className="w-3.5 h-3.5 text-[#ef4444] shrink-0" />
            <span className="truncate">{state.displayName}</span>
          </div>
          <span
            data-testid="golden-gp162-status"
            className={`text-[9.5px] font-mono tabular-nums font-semibold whitespace-nowrap shrink-0 ${
              state.activeFaultCode || state.circuitBreakerTripped || state.deactivateBlocksInstalled
                ? 'text-rose-300'
                : state.chargerConnected || state.electronicLocked || state.oonapuActive || state.thermalRollbackActive
                  ? 'text-amber-300'
                  : state.powerOn
                    ? 'text-emerald-300'
                    : 'text-[#94a3b8]'
            }`}
          >
            {statusLabel}
          </span>
        </div>

        {/* 3-Way Model Variant Switcher: GP162 Rover / GP162 Envy / GP161 Envy Lite */}
        <div className="grid grid-cols-3 gap-1 mb-2">
          {(
            [
              { id: 'gp162_rover', label: 'GP162 Rover' },
              { id: 'gp162_envy', label: 'GP162 Envy' },
              { id: 'gp161_envy_lite', label: 'GP161 Lite' },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              data-testid={`gp162-variant-${v.id}`}
              onClick={() => onDispatch('set_variant', v.id)}
              className={`text-[10px] font-medium py-1 px-1.5 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                state.variantId === v.id
                  ? 'bg-[#b91c1c]/30 border-[#ef4444]/75 text-white font-semibold'
                  : 'bg-[#151a24] border-[#262f40] text-[#aab5c8] hover:text-white'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        {/* Live PG Drives nVR2 50A 10-LED Battery/Fault Array + 5-LED Speed Bar */}
        <div className="bg-[#0b0e14] border border-[#222a3a] rounded p-2 mb-2">
          <div className="flex items-center justify-between gap-2 text-[9.5px] text-[#9fb0c8] font-mono tabular-nums mb-1">
            <span>nVR2 10-LED ({state.batterySocPct}%)</span>
            <span>
              {state.motorCurrentAmps.toFixed(1)}A · {state.controllerTempC}°C
            </span>
          </div>
          <div
            data-testid="gp162-nvr2-10led-bar"
            className="grid grid-cols-10 gap-1 mb-1.5"
            aria-label={`nVR2 10-LED Battery and Diagnostic Gauge (${state.gaugeAnimation})`}
          >
            {state.batteryLeds.map((lit, idx) => (
              <div
                key={idx}
                className="h-2 rounded-xs border border-black/50"
                style={{
                  backgroundColor: lit ? NVR2_BATTERY_LED_HEX[idx] : '#1c222e',
                  opacity: lit ? 1 : 0.42,
                }}
                title={`LED ${idx + 1} (${idx < 3 ? 'Red' : idx < 7 ? 'Amber' : 'Green'}): ${lit ? 'ON' : 'OFF'}`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[9.5px] text-[#94a3b8] font-mono tabular-nums whitespace-nowrap">
              Speed {state.speedSetting}/5 ({state.speedAnimation})
            </span>
            <div className="flex items-center gap-1" data-testid="gp162-nvr2-5led-speed">
              {state.speedLeds.map((lit, idx) => (
                <div
                  key={idx}
                  className="w-3.5 h-1.5 rounded-xs border border-black/40"
                  style={{
                    backgroundColor: lit ? '#f59e0b' : '#1c222e',
                    opacity: lit ? 1 : 0.42,
                  }}
                />
              ))}
            </div>
          </div>

          {state.inhibitReason && (
            <div className="mt-1.5 pt-1 border-t border-[#1d2433] text-[9.5px] text-amber-200 leading-snug">
              {state.inhibitReason}
            </div>
          )}
        </div>

        {/* 3-Tab Switcher: nVR2 Drive | Diagnostics | Specs & Maint */}
        <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#0d1118] border border-[#232b3b] rounded mb-2">
          {(
            [
              { id: 'drive', label: 'nVR2 Drive' },
              { id: 'diag', label: 'Diagnostics' },
              { id: 'specs', label: 'Specs & Maint' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`gp162-tab-${t.id}`}
              onClick={() => setGpTab(t.id)}
              className={`text-[10px] font-medium py-1 px-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                gpTab === t.id
                  ? 'bg-[#1e2636] text-white font-semibold'
                  : 'text-[#94a3b8] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {gpTab === 'drive' && (
          <div className="space-y-1.5">
            {/* Power, Electronic Key-Sequence Lock & Horn */}
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                data-testid="gp162-btn-power"
                onClick={() => onDispatch('toggle_power')}
                className={`text-[10px] font-semibold py-1.5 px-1.5 rounded border transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                  state.powerOn
                    ? 'bg-emerald-600/25 border-emerald-400/70 text-emerald-100'
                    : 'bg-[#171d29] border-[#2c364b] text-[#cbd5e1] hover:text-white'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>{state.powerOn ? 'Power ON' : 'Power OFF'}</span>
              </button>
              <button
                type="button"
                data-testid="gp162-btn-lock"
                onClick={() => onDispatch('toggle_electronic_lock')}
                className={`text-[10px] font-medium py-1.5 px-1.5 rounded border transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
                  state.electronicLocked
                    ? 'bg-amber-500/25 border-amber-400/70 text-amber-100 font-semibold'
                    : 'bg-[#171d29] border-[#2c364b] text-[#cbd5e1] hover:text-white'
                }`}
              >
                {state.electronicLocked ? <Lock className="w-3 h-3" /> : <LockOpen className="w-3 h-3" />}
                <span>{state.electronicLocked ? 'Unlock' : 'nVR2 Lock'}</span>
              </button>
              <button
                type="button"
                data-testid="gp162-btn-horn"
                onClick={() => onDispatch('sound_horn')}
                className={`text-[10px] font-medium py-1.5 px-1.5 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  state.hornActive
                    ? 'bg-amber-500/30 border-amber-300 text-white font-semibold'
                    : 'bg-[#171d29] border-[#2c364b] text-[#cbd5e1] hover:text-white'
                }`}
              >
                Horn Beep
              </button>
            </div>

            {/* Speed 1..5 Controls + Differential Drive / Steer / Reverse / Stop */}
            <div className="grid grid-cols-5 gap-1">
              <button
                type="button"
                data-testid="gp162-btn-slower"
                onClick={() => onDispatch('speed_slower')}
                className="text-[10px] font-mono tabular-nums py-1 px-1 rounded border bg-[#151a24] hover:bg-[#1f2736] border-[#283246] text-[#dce4f2] cursor-pointer whitespace-nowrap"
              >
                Slow -
              </button>
              <button
                type="button"
                data-testid="gp162-btn-cruise"
                onClick={() => onDispatch('toggle_cruise')}
                className={`col-span-2 text-[10px] font-semibold py-1 px-1.5 rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  state.demoCruiseActive
                    ? 'bg-sky-500/25 border-sky-400/70 text-sky-100'
                    : 'bg-[#182030] hover:bg-sky-500/20 border-[#2e3b52] text-[#f1f5f9]'
                }`}
              >
                {state.demoCruiseActive ? 'Release Stick' : 'Drive Fwd'}
              </button>
              <button
                type="button"
                onClick={() => onDispatch('steer_pulse', 'reverse')}
                className="text-[10px] font-medium py-1 px-1 rounded border bg-[#151a24] hover:bg-[#1f2736] border-[#283246] text-[#dce4f2] cursor-pointer whitespace-nowrap"
              >
                Rev
              </button>
              <button
                type="button"
                data-testid="gp162-btn-faster"
                onClick={() => onDispatch('speed_faster')}
                className="text-[10px] font-mono tabular-nums py-1 px-1 rounded border bg-[#151a24] hover:bg-[#1f2736] border-[#283246] text-[#dce4f2] cursor-pointer whitespace-nowrap"
              >
                Fast +
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => onDispatch('steer_pulse', 'left')}
                className="text-[10px] font-medium py-1 px-1.5 rounded border bg-[#151a24] hover:bg-[#1f2736] border-[#283246] text-[#cbd5e1] cursor-pointer whitespace-nowrap"
              >
                Turn Left
              </button>
              <button
                type="button"
                onClick={() => onDispatch('steer_pulse', 'stop')}
                className="text-[10px] font-medium py-1 px-1.5 rounded border bg-[#151a24] hover:bg-[#1f2736] border-[#283246] text-[#cbd5e1] cursor-pointer whitespace-nowrap"
              >
                Center Brake
              </button>
              <button
                type="button"
                onClick={() => onDispatch('steer_pulse', 'right')}
                className="text-[10px] font-medium py-1 px-1.5 rounded border bg-[#151a24] hover:bg-[#1f2736] border-[#283246] text-[#cbd5e1] cursor-pointer whitespace-nowrap"
              >
                Turn Right
              </button>
            </div>

            {/* Freewheel Levers (Fig. 15) & Off-Board 3-Pin XLR Charger (Fig. 17/18) */}
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                data-testid="gp162-btn-freewheel"
                onClick={() => onDispatch('toggle_freewheel')}
                className={`text-[10px] font-medium py-1 px-1.5 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                  state.freewheelDisengaged
                    ? 'bg-amber-500/25 border-amber-400/70 text-amber-100 font-semibold'
                    : 'bg-[#151a24] border-[#283246] text-[#cbd5e1] hover:text-white'
                }`}
              >
                {state.freewheelDisengaged ? 'Freewheel: DOWN' : 'Brakes: DRIVE UP'}
              </button>
              <button
                type="button"
                data-testid="gp162-btn-charger"
                onClick={() => onDispatch('toggle_charger')}
                className={`text-[10px] font-medium py-1 px-1.5 rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                  state.chargerConnected
                    ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-100 font-semibold'
                    : 'bg-[#151a24] border-[#283246] text-[#cbd5e1] hover:text-white'
                }`}
              >
                {state.chargerConnected ? 'Unplug XLR' : 'Plug XLR Charger'}
              </button>
            </div>

            {/* Manual Comfort & Transfer Pose Toggles (Pages 7, 18–21) */}
            <div className="grid grid-cols-2 gap-1 pt-1 border-t border-[#202838]">
              <button
                type="button"
                data-testid="gp162-btn-seat-height"
                onClick={() => onDispatch('toggle_seat_height')}
                className="text-[9.5px] font-mono tabular-nums py-1 px-1.5 rounded border bg-[#151a24] hover:bg-[#1f2736] border-[#263042] text-[#dce4f2] cursor-pointer whitespace-nowrap truncate"
              >
                Post: {state.seatHeightInches.toFixed(1)}" (17/8mm)
              </button>
              <button
                type="button"
                data-testid="gp162-btn-joy-side"
                onClick={() => onDispatch('toggle_joystick_side')}
                className="text-[9.5px] font-medium py-1 px-1.5 rounded border bg-[#151a24] hover:bg-[#1f2736] border-[#263042] text-[#dce4f2] cursor-pointer whitespace-nowrap truncate"
              >
                Stick: {state.joystickLeftHanded ? 'Left Arm' : 'Right Arm'} (5mm)
              </button>
              <button
                type="button"
                data-testid="gp162-btn-arms-flip"
                onClick={() => onDispatch('toggle_armrests_flip')}
                className={`text-[9.5px] font-medium py-1 px-1.5 rounded border cursor-pointer whitespace-nowrap truncate ${
                  state.variantId === 'gp162_rover'
                    ? 'bg-[#131720] border-[#222a38] text-[#8d9bb0]'
                    : state.armrestsFlippedUp
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-100'
                      : 'bg-[#151a24] hover:bg-[#1f2736] border-[#263042] text-[#dce4f2]'
                }`}
              >
                {state.variantId === 'gp162_rover'
                  ? 'Deck: T-Slot Rails'
                  : `Arms: ${state.armrestsFlippedUp ? 'Flipped UP' : 'Down'}`}
              </button>
              <button
                type="button"
                data-testid="gp162-btn-footplate-fold"
                onClick={() => onDispatch('toggle_footplate_fold')}
                className={`text-[9.5px] font-medium py-1 px-1.5 rounded border cursor-pointer whitespace-nowrap truncate ${
                  state.footplateFoldedUp
                    ? 'bg-sky-500/20 border-sky-400/60 text-sky-100'
                    : 'bg-[#151a24] hover:bg-[#1f2736] border-[#263042] text-[#dce4f2]'
                }`}
              >
                Footplate: {state.footplateFoldedUp ? 'Folded UP' : 'Down'}
              </button>
            </div>
          </div>
        )}

        {gpTab === 'diag' && (
          <div className="space-y-1.5">
            {/* Hardware Safety Interlocks: 2 Deactivate Blocks, Breaker, Thermal Rollback, OONAPU */}
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                data-testid="gp162-btn-blocks"
                onClick={() => onDispatch('toggle_deactivate_blocks')}
                className={`text-[9.5px] font-medium py-1 px-1.5 rounded border cursor-pointer whitespace-nowrap truncate ${
                  state.deactivateBlocksInstalled
                    ? 'bg-rose-500/25 border-rose-400/75 text-rose-100 font-semibold'
                    : 'bg-[#151a24] border-[#263042] text-[#cbd5e1] hover:text-white'
                }`}
              >
                {state.deactivateBlocksInstalled ? 'Remove 2 Blocks' : '2 Shipping Blocks'}
              </button>
              <button
                type="button"
                data-testid="gp162-btn-breaker"
                onClick={() => onDispatch('trip_or_reset_breaker')}
                className={`text-[9.5px] font-medium py-1 px-1.5 rounded border cursor-pointer whitespace-nowrap truncate ${
                  state.circuitBreakerTripped
                    ? 'bg-rose-500/25 border-rose-400/75 text-rose-100 font-semibold'
                    : 'bg-[#151a24] border-[#263042] text-[#cbd5e1] hover:text-white'
                }`}
              >
                {state.circuitBreakerTripped ? 'Reset Breaker' : 'Trip Main Breaker'}
              </button>
              <button
                type="button"
                data-testid="gp162-btn-oonapu"
                onClick={() => onDispatch('trigger_oonapu')}
                className={`text-[9.5px] font-medium py-1 px-1.5 rounded border cursor-pointer whitespace-nowrap truncate ${
                  state.oonapuActive
                    ? 'bg-amber-500/25 border-amber-400/75 text-amber-100 font-semibold'
                    : 'bg-[#151a24] border-[#263042] text-[#cbd5e1] hover:text-white'
                }`}
              >
                OONAPU Ripple
              </button>
              <button
                type="button"
                data-testid="gp162-btn-thermal"
                onClick={() => onDispatch('toggle_thermal_rollback')}
                className={`text-[9.5px] font-medium py-1 px-1.5 rounded border cursor-pointer whitespace-nowrap truncate ${
                  state.thermalRollbackActive
                    ? 'bg-amber-500/25 border-amber-400/75 text-amber-100 font-semibold'
                    : 'bg-[#151a24] border-[#263042] text-[#cbd5e1] hover:text-white'
                }`}
              >
                Thermal Rollback
              </button>
            </div>

            {/* 1–10 Flashing LED Self-Help Fault Simulator (Manual Page 26) */}
            <div className="bg-[#0d1118] border border-[#222a3a] rounded p-1.5">
              <div className="flex items-center justify-between text-[9.5px] text-[#9fb0c8] mb-1">
                <span>Self-Help Fault Codes (Page 26)</span>
                <button
                  type="button"
                  data-testid="gp162-fault-clear"
                  onClick={() => onDispatch('set_fault_code', '0')}
                  className="text-[9.5px] font-semibold text-emerald-300 hover:text-emerald-200 cursor-pointer whitespace-nowrap"
                >
                  Clear (Steady)
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1 mb-1.5">
                {([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    data-testid={`gp162-fault-${code}`}
                    onClick={() => onDispatch('set_fault_code', String(code))}
                    className={`text-[10px] font-mono tabular-nums py-1 rounded border cursor-pointer whitespace-nowrap ${
                      state.activeFaultCode === code
                        ? 'bg-rose-500/30 border-rose-400 text-white font-semibold'
                        : 'bg-[#151b26] border-[#273144] text-[#aab5c8] hover:text-white'
                    }`}
                  >
                    {code} LED
                  </button>
                ))}
              </div>
              {activeFault ? (
                <div className="text-[9.5px] leading-snug space-y-0.5 border-t border-[#1e2636] pt-1">
                  <div className="font-semibold text-rose-200">{activeFault.shortTitle}</div>
                  <div className="text-[#cbd5e1]">{activeFault.manualMeaning}</div>
                  <div className="text-emerald-300">Fix: {activeFault.selfHelpAction}</div>
                </div>
              ) : (
                <div className="text-[9.5px] text-[#94a3b8]">
                  Tap 1–10 LEDs to inspect PG Drives nVR2 self-help diagnostics.
                </div>
              )}
            </div>
          </div>
        )}

        {gpTab === 'specs' && (
          <div className="space-y-2 text-[9.5px]">
            {/* Technical Specifications Grid (Manual Pages 35–36 + GP162 Transfer) */}
            <div className="bg-[#0d1118] border border-[#222a3a] rounded p-2 font-mono tabular-nums space-y-1">
              <div className="text-[10px] font-sans font-semibold text-[#f8fafc] mb-0.5">
                {state.modelCode} Technical Specifications
              </div>
              <div className="flex justify-between gap-2 text-[#cbd5e1]">
                <span className="text-[#94a3b8]">Capacity / Speed</span>
                <span>{state.specsSummary.weightCapacityLbs} lbs · 3.5 mph</span>
              </div>
              <div className="flex justify-between gap-2 text-[#cbd5e1]">
                <span className="text-[#94a3b8]">Range / Battery</span>
                <span>
                  {state.specsSummary.operatingRangeMiles} mi ·{' '}
                  {state.variantId === 'gp161_envy_lite' ? '2×12V 18Ah (432Wh)' : '2×12V 22Ah (528Wh)'}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-[#cbd5e1]">
                <span className="text-[#94a3b8]">Turn / Clearance</span>
                <span>
                  {state.specsSummary.turningRadiusInches}" R · {state.specsSummary.groundClearanceInches}" Clr
                </span>
              </div>
              <div className="flex justify-between gap-2 text-[#cbd5e1]">
                <span className="text-[#94a3b8]">Incline / Curb / EMI</span>
                <span>
                  {state.specsSummary.maxInclineDeg}° · {state.specsSummary.maxCurbInches}" · {state.specsSummary.emiImmunityVm} V/m
                </span>
              </div>
              <div className="flex justify-between gap-2 text-[#cbd5e1]">
                <span className="text-[#94a3b8]">Dimensions</span>
                <span>{state.specsSummary.dimensionsInchesLabel}</span>
              </div>
              <div className="flex justify-between gap-2 text-[#cbd5e1]">
                <span className="text-[#94a3b8]">Unit Weight</span>
                <span>{state.specsSummary.assembledWeightLbs} lbs total</span>
              </div>
              <div className="text-[#9fb0c8] pt-0.5 border-t border-[#1c2332]">
                {state.specsSummary.partWeightsLabel}
              </div>
              <div className="text-[#9fb0c8]">{state.specsSummary.tiresLabel}</div>
            </div>

            {/* 7 Comfort Fastener Tool Sizes (Page 3, Figs. 4–13) */}
            <div className="bg-[#0d1118] border border-[#222a3a] rounded p-2 space-y-1">
              <div className="text-[10px] font-semibold text-[#f8fafc]">
                Comfort Tools: 17/14/10/8mm Wrench · 8/5/4mm Allen
              </div>
              {GOLDEN_COMFORT_ADJUSTMENTS.map((adj) => (
                <div key={adj.index} className="border-t border-[#1b2230] pt-1 leading-snug">
                  <div className="flex justify-between gap-1 font-medium text-[#e2e8f0]">
                    <span>
                      {adj.index}. {adj.settingName}
                    </span>
                    <span className="text-[#94a3b8] font-mono tabular-nums shrink-0">{adj.manualFigure}</span>
                  </div>
                  <div className="text-sky-300">{adj.toolsRequired}</div>
                </div>
              ))}
            </div>

            {/* 6 Routine Maintenance & 5yr/13mo/12mo Warranty Rules (Pages 30–32, 37–38) */}
            <div className="bg-[#0d1118] border border-[#222a3a] rounded p-2 space-y-1">
              <div className="text-[10px] font-semibold text-[#f8fafc]">
                Routine Care & 5yr / 13mo / 12mo Warranty
              </div>
              {GOLDEN_MAINTENANCE_CHECKLIST.map((m) => (
                <div key={m.id} className="border-t border-[#1b2230] pt-1 leading-snug">
                  <div className="font-medium text-amber-200">
                    {m.interval} · {m.title}
                  </div>
                  <div className="text-[#cbd5e1]">{m.detail}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer Last Event */}
        <div className="mt-2 pt-1.5 border-t border-[#222a3a] text-[9.5px] text-[#94a3b8] truncate" title={state.lastEvent}>
          {state.lastEvent}
        </div>
      </aside>
    );
  }

  if (state.kind === 'instrument') {
    return (
      <aside
        aria-label={`${state.title} Controls`}
        data-testid="instrument-hud"
        className="fixed top-[132px] sm:top-[62px] right-2.5 sm:right-4 z-20 w-[274px] sm:w-[310px] max-h-[260px] sm:max-h-[calc(100vh-340px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-2.5 sm:p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] truncate">
            <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span className="truncate">{state.title}</span>
          </div>
          <span
            data-testid="instrument-mode-badge"
            className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border whitespace-nowrap ${
              state.autoPlaying
                ? 'bg-purple-500/20 text-purple-200 border-purple-400/50'
                : 'bg-[#171c26] text-[#cbd5e1] border-[#2a3345]'
            }`}
          >
            {state.primaryMode}
          </span>
        </div>

        <div className="text-[10px] text-[#9fb0c8] mb-1 leading-tight">{state.subtitle}</div>
        <div className="text-[9.5px] font-mono text-cyan-300 bg-[#0b0e14] border border-[#232b3a] rounded px-2 py-1 mb-2 truncate">
          {state.lastEvent}
        </div>

        <div className="grid grid-cols-4 gap-1 mb-2">
          {state.quickButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => onDispatch(btn.action, btn.payload)}
              className="text-[10px] font-semibold py-1.5 px-1 rounded border bg-[#1b2230] hover:bg-purple-500/25 border-[#2c3548] hover:border-purple-400/50 text-[#f1f5f9] transition-colors cursor-pointer truncate"
            >
              {btn.label}
            </button>
          ))}
        </div>

        {state.secondaryButtons.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 mb-2">
            {state.secondaryButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => onDispatch(btn.action, btn.payload)}
                className="text-[10px] font-medium py-1 px-2 rounded border bg-[#171c26] hover:bg-[#242c3e] border-[#2a3345] text-[#cbd5e1] cursor-pointer truncate"
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}

        <div className="pt-2 border-t border-[#222938] text-[9.5px] text-[#7b879d]">
          {state.hintText}
        </div>
      </aside>
    );
  }

  if (state.kind === 'desktop_pc') {
    const modeClass =
      state.powerMode === 'off'
        ? 'bg-slate-600/20 text-slate-300 border-slate-500/40'
        : state.powerMode === 'sleep'
          ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
          : state.powerMode === 'booting'
            ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
            : state.powerMode === 'rendering'
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/45'
              : state.powerMode === 'gaming'
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/45'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
    return (
      <aside
        aria-label="Desktop PC Controls"
        data-testid="desktop-pc-hud"
        className="fixed top-[132px] sm:top-[62px] right-2.5 sm:right-4 z-20 w-[274px] sm:w-[310px] max-h-[260px] sm:max-h-[calc(100vh-340px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-2.5 sm:p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] truncate">
            <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">{state.shortLabel} · {state.moboStandard}</span>
          </div>
          <span
            data-testid="pc-status-badge"
            className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border whitespace-nowrap uppercase ${modeClass}`}
          >
            {state.powerMode} · {state.postCode}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 mb-2 text-center">
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#7b879d] uppercase">CPU / GPU</div>
            <div className={`text-xs font-mono font-bold ${state.cpuTempC >= 80 ? 'text-rose-300' : state.cpuTempC >= 62 ? 'text-amber-300' : 'text-cyan-300'}`}>
              {Math.round(state.cpuTempC)}°/{Math.round(state.gpuTempC)}°
            </div>
            <div className="text-[9px] font-mono text-[#7b879d]">{state.volumeLiters}L case</div>
          </div>
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#7b879d] uppercase">Power</div>
            <div className="text-xs font-mono font-bold text-[#f3f6fb]">{state.wattageW}W</div>
            <div className="text-[9px] font-mono text-[#7b879d]">{state.psuLoadPct}% of {state.psuRatedWatts}W</div>
          </div>
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#7b879d] uppercase">Cooling</div>
            <div className="text-xs font-mono font-bold text-emerald-300">{state.fanRpm}</div>
            <div className="text-[9px] font-mono text-[#7b879d]">{state.airflowCfm} CFM · {state.noiseDbA}dB</div>
          </div>
        </div>

        <div className="mb-2">
          <div className="flex items-center justify-between text-[9px] font-mono text-[#7b879d] mb-1">
            <span>{state.dimensionsMm}</span>
            <span>{state.rgbLabel}</span>
          </div>
          <div className="w-full h-1.5 bg-[#0b0e14] rounded-full overflow-hidden border border-[#242c3c]">
            <div
              className={`h-full transition-all duration-150 ${
                state.psuLoadPct >= 80 ? 'bg-rose-500' : state.psuLoadPct >= 45 ? 'bg-amber-400' : 'bg-cyan-400'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, state.psuLoadPct))}%` }}
            />
          </div>
          <div className="text-[9.5px] text-[#8b98b0] mt-1 leading-tight">{state.lastEvent}</div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            data-testid="pc-btn-power"
            onClick={() => onDispatch('pc_power')}
            className="inline-flex items-center justify-center gap-1 text-[10.5px] font-semibold px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] cursor-pointer"
          >
            <Power className="w-3 h-3" />
            {state.powerMode === 'off' || state.powerMode === 'sleep' ? 'Power ON' : 'Shut Down'}
          </button>
          <button
            type="button"
            data-testid="pc-btn-panel"
            onClick={() => onDispatch('pc_toggle_panel')}
            className="inline-flex items-center justify-center gap-1 text-[10.5px] font-semibold px-2 py-1.5 rounded bg-[#171c26] hover:bg-[#222938] border border-[#2a3345] text-[#cbd5e1] cursor-pointer"
          >
            <DoorOpen className="w-3 h-3" />
            {state.sidePanelOpen ? 'Close Side' : 'Open Side'}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1 mb-2">
          {(['idle', 'gaming', 'rendering', 'sleep'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onDispatch('pc_set_mode', m)}
              className={`text-[9.5px] font-semibold py-1 rounded border capitalize cursor-pointer ${
                state.powerMode === m
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50'
                  : 'bg-[#171c26] hover:bg-[#222938] border-[#2a3345] text-[#9fb0c8]'
              }`}
            >
              {m === 'rendering' ? 'Render' : m}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1 mb-2">
          {(['silent', 'balanced', 'turbo'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onDispatch('pc_set_fan_curve', c)}
              className={`text-[9.5px] font-medium py-1 rounded border capitalize cursor-pointer ${
                state.fanCurve === c
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                  : 'bg-[#171c26] hover:bg-[#222938] border-[#2a3345] text-[#9fb0c8]'
              }`}
            >
              {c}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onDispatch('pc_cycle_rgb')}
            className="text-[9.5px] font-medium py-1 rounded border bg-[#171c26] hover:bg-[#222938] border-[#2a3345] text-[#dce2ee] cursor-pointer"
          >
            RGB
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#222938] text-[9.5px] text-[#7b879d]">
          <span>Click glass/power button or Explode</span>
          <button
            type="button"
            onClick={() => onDispatch('pc_reset')}
            className="inline-flex items-center gap-0.5 text-cyan-300 hover:text-cyan-200 shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-2.5 h-2.5" /> Reset
          </button>
        </div>
      </aside>
    );
  }

  if (state.kind === 'circuit_breaker') {
    const statusClass =
      state.mechState === 'tripped'
        ? 'bg-orange-500/20 text-orange-300 border-orange-500/50'
        : state.mechState === 'off'
          ? 'bg-slate-600/20 text-slate-300 border-slate-500/40'
          : state.heatPct >= 55
            ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
    return (
      <aside
        aria-label="Circuit Breaker Controls"
        data-testid="circuit-breaker-hud"
        className="fixed top-[132px] sm:top-[62px] right-2.5 sm:right-4 z-20 w-[274px] sm:w-[310px] max-h-[260px] sm:max-h-[calc(100vh-340px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-2.5 sm:p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] truncate">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{state.shortLabel} Breaker</span>
          </div>
          <span
            data-testid="cb-status-badge"
            className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border whitespace-nowrap ${statusClass}`}
          >
            {state.statusLabel}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 mb-2 text-center">
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#7b879d] uppercase">Load</div>
            <div className="text-xs font-mono font-bold text-[#f3f6fb]">{state.loadAmps.toFixed(0)}A</div>
            <div className="text-[9px] font-mono text-[#7b879d]">/{state.ratedAmps}A</div>
          </div>
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#7b879d] uppercase">Bimetal</div>
            <div className={`text-xs font-mono font-bold ${state.heatPct >= 65 ? 'text-orange-300' : 'text-amber-300'}`}>
              {state.bimetallicTempC}°C
            </div>
            <div className="text-[9px] font-mono text-[#7b879d]">{state.heatPct}% I²t</div>
          </div>
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#7b879d] uppercase">Trips</div>
            <div className="text-xs font-mono font-bold text-rose-300">{state.tripCount}</div>
            <div className="text-[9px] font-mono text-[#7b879d]">{state.arcIntensity01 > 0.05 ? 'ARC!' : 'Arc OK'}</div>
          </div>
        </div>

        {/* Thermal Bimetallic Heat Bar */}
        <div className="mb-2">
          <div className="w-full h-1.5 bg-[#0b0e14] rounded-full overflow-hidden border border-[#242c3c]">
            <div
              className={`h-full transition-all duration-150 ${
                state.heatPct >= 80 ? 'bg-orange-500' : state.heatPct >= 45 ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, state.heatPct))}%` }}
            />
          </div>
          <div className="text-[9.5px] text-[#8b98b0] mt-1 leading-tight">{state.lastEvent}</div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            data-testid="cb-btn-toggle"
            onClick={() => onDispatch('cb_toggle_handle')}
            className="inline-flex items-center justify-center gap-1 text-[10.5px] font-semibold px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] cursor-pointer"
          >
            <Power className="w-3 h-3" />
            {state.mechState === 'tripped' ? 'Reset → OFF' : state.mechState === 'on' ? 'Flip OFF' : 'Flip ON'}
          </button>
          <button
            type="button"
            data-testid="cb-btn-short"
            onClick={() => onDispatch('cb_short_circuit')}
            className="inline-flex items-center justify-center gap-1 text-[10.5px] font-semibold px-2 py-1.5 rounded bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/50 text-rose-200 cursor-pointer"
          >
            <Zap className="w-3 h-3" />
            Short! ({state.ratedAmps * 10}A)
          </button>
          <button
            type="button"
            onClick={() => onDispatch('cb_set_load', String(state.ratedAmps * 0.65))}
            className="text-[10px] font-medium px-2 py-1 rounded bg-[#171c26] hover:bg-[#222938] border border-[#2a3345] text-[#cbd5e1] cursor-pointer"
          >
            Normal ({Math.round(state.ratedAmps * 0.65)}A)
          </button>
          <button
            type="button"
            onClick={() => onDispatch('cb_set_load', String(state.ratedAmps * 2.6))}
            className="text-[10px] font-medium px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-200 cursor-pointer"
          >
            Overload ({Math.round(state.ratedAmps * 2.6)}A)
          </button>
          {state.hasElectronicsPcb && (
            <button
              type="button"
              data-testid="cb-btn-gfci"
              onClick={() => onDispatch('cb_gfci_test')}
              className="col-span-2 text-[10.5px] font-semibold px-2 py-1.5 rounded bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/50 text-purple-200 cursor-pointer"
            >
              Press AFCI / GFCI TEST Button
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#222938] text-[9.5px] text-[#7b879d]">
          <span>Use Cutaway (Z) or Explode to view innards</span>
          <button
            type="button"
            onClick={() => onDispatch('cb_reset')}
            className="inline-flex items-center gap-0.5 text-amber-300 hover:text-amber-200 shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-2.5 h-2.5" /> Reset
          </button>
        </div>
      </aside>
    );
  }

  if (state.kind === 'service_panel') {
    const statusBadgeClass =
      state.status === 'NOMINAL'
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
        : state.status === 'MAIN_OFF'
          ? 'bg-slate-600/20 text-slate-300 border-slate-500/40'
          : state.status === 'HIGH_LOAD' || state.status === 'UNBALANCED'
            ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
            : 'bg-rose-500/20 text-rose-300 border-rose-500/50';
    const isSub = state.archetypeId === 'subpanel_100a';
    const scenarios: Array<{ id: typeof state.scenario; label: string }> = [
      { id: 'normal', label: 'Normal' },
      { id: 'overload_trip', label: 'Overload' },
      { id: 'gfci_fault', label: 'GFCI Leak' },
      { id: 'phase_imbalance', label: 'Imbalance' },
      { id: 'bond_fault', label: 'Bond Fault' },
    ];
    return (
      <aside
        aria-label="Electrician 200A Service Panel Controls"
        data-testid="service-panel-hud"
        className="fixed top-[132px] sm:top-[62px] right-2.5 sm:right-4 z-20 w-[280px] sm:w-[324px] max-h-[260px] sm:max-h-[calc(100vh-340px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-2.5 sm:p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] truncate">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{state.archetypeShortLabel} · {state.mainAmps}A</span>
          </div>
          <span
            data-testid="panel-status-badge"
            className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border whitespace-nowrap ${statusBadgeClass}`}
          >
            {state.status}
          </span>
        </div>

        {/* Live Split-Phase 120/240V Telemetry Grid */}
        <div className="grid grid-cols-3 gap-1.5 mb-2 text-center">
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#7b879d] uppercase">L1 (Blk)</div>
            <div data-testid="panel-l1-amps" className="text-xs font-mono font-bold text-[#f3f6fb]">
              {state.l1Amps.toFixed(1)}A
            </div>
            <div className="text-[9px] font-mono text-[#7b879d]">{state.l1Volts.toFixed(1)}V</div>
          </div>
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#7b879d] uppercase">L2 (Red)</div>
            <div data-testid="panel-l2-amps" className="text-xs font-mono font-bold text-rose-300">
              {state.l2Amps.toFixed(1)}A
            </div>
            <div className="text-[9px] font-mono text-[#7b879d]">{state.l2Volts.toFixed(1)}V</div>
          </div>
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-1.5 py-1">
            <div className="text-[9px] text-[#7b879d] uppercase">Neutral</div>
            <div
              className={`text-xs font-mono font-bold ${
                state.neutralAmps >= 22 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {state.neutralAmps.toFixed(1)}A
            </div>
            <div className="text-[9px] font-mono text-[#7b879d]">{state.lineVolts240.toFixed(0)}V 2P</div>
          </div>
        </div>

        {/* Service Load Bar */}
        <div className="mb-2">
          <div className="flex items-center justify-between text-[10px] text-[#9ba6bc] mb-1">
            <span>{state.totalKw.toFixed(2)} kW · {state.loadPct.toFixed(0)}% of {state.mainAmps}A</span>
            <span>Balance {state.balancePct}%</span>
          </div>
          <div className="w-full h-1.5 bg-[#0b0e14] rounded-full overflow-hidden border border-[#242c3c]">
            <div
              className={`h-full transition-all duration-200 ${
                state.loadPct >= 95
                  ? 'bg-rose-500'
                  : state.loadPct >= 75
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, state.loadPct))}%` }}
            />
          </div>
          <div className="text-[9.5px] text-[#8b98b0] mt-1 leading-tight">{state.statusMessage}</div>
        </div>

        {/* Enclosure & Main Disconnect Controls */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            data-testid="panel-btn-main"
            onClick={() => onDispatch('panel_toggle_main')}
            className={`inline-flex items-center justify-center gap-1 text-[10.5px] font-semibold px-2 py-1.5 rounded border transition-colors cursor-pointer ${
              state.mainOn
                ? 'bg-emerald-600/20 border-emerald-500/45 text-emerald-300 hover:bg-emerald-600/35'
                : 'bg-rose-600/20 border-rose-500/45 text-rose-300 hover:bg-rose-600/35'
            }`}
          >
            <Power className="w-3 h-3" />
            Main {state.mainOn ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            data-testid="panel-btn-door"
            onClick={() => onDispatch('panel_toggle_door')}
            className="inline-flex items-center justify-center gap-1 text-[10.5px] font-medium px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] cursor-pointer"
          >
            <DoorOpen className="w-3 h-3" />
            Door {state.doorOpen ? 'Open' : 'Closed'}
          </button>
          <button
            type="button"
            data-testid="panel-btn-deadfront"
            onClick={() => onDispatch('panel_toggle_deadfront')}
            className={`inline-flex items-center justify-center gap-1 text-[10.5px] font-medium px-2 py-1.5 rounded border cursor-pointer ${
              state.deadfrontRemoved
                ? 'bg-amber-500/20 border-amber-400/45 text-amber-300'
                : 'bg-[#1d2330] border-[#313b50] text-[#dce2ee] hover:bg-[#262e3f]'
            }`}
          >
            <Layers className="w-3 h-3" />
            {state.deadfrontRemoved ? 'Bus Exposed' : 'Deadfront On'}
          </button>
          <button
            type="button"
            data-testid="panel-btn-bond"
            onClick={() => onDispatch('panel_toggle_bond')}
            className={`inline-flex items-center justify-center gap-1 text-[10.5px] font-medium px-2 py-1.5 rounded border cursor-pointer ${
              state.bondFault
                ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                : state.bondingScrewInstalled
                  ? 'bg-emerald-600/20 border-emerald-500/45 text-emerald-300'
                  : 'bg-[#1d2330] border-[#313b50] text-[#b4bfd2]'
            }`}
            title={isSub ? 'NEC 250.24: keep sub-panel neutral ISOLATED' : 'NEC 250.24: keep main service neutral BONDED'}
          >
            <Wrench className="w-3 h-3" />
            Bond: {state.bondingScrewInstalled ? 'IN' : 'OUT'}
          </button>
        </div>

        {/* Electrician Fault Scenarios */}
        <div className="mb-2 pt-2 border-t border-[#222938]">
          <div className="flex items-center justify-between text-[9.5px] text-[#7b879d] uppercase tracking-wider mb-1">
            <span>Troubleshooting</span>
            <button
              type="button"
              onClick={() => onDispatch('panel_reset_all')}
              className="text-amber-300 hover:text-amber-200 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5" /> Reset
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {scenarios.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => onDispatch('panel_set_scenario', sc.id)}
                className={`text-[10px] font-medium px-1.5 py-0.5 rounded border cursor-pointer transition-colors ${
                  state.scenario === sc.id
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                    : 'bg-[#171c26] border-[#2a3345] text-[#9ba6bc] hover:text-white'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Branch Breaker Schedule */}
        <div className="pt-2 border-t border-[#222938]">
          <div className="flex items-center justify-between text-[9.5px] text-[#7b879d] uppercase tracking-wider mb-1">
            <span>Breakers ({state.onCount} ON · {state.trippedCount} TRIP)</span>
            <span>Click 3D or row</span>
          </div>
          <div className="space-y-1">
            {state.breakers.map((b) => {
              const rowStyle =
                b.state === 'tripped'
                  ? 'border-orange-500/60 bg-orange-500/15'
                  : b.state === 'off'
                    ? 'border-[#252d3c] bg-[#0f131b] opacity-65'
                    : 'border-[#232c3d] bg-[#161b25] hover:border-[#3b4760]';
              return (
                <div
                  key={b.id}
                  className={`flex items-center justify-between gap-1.5 px-1.5 py-1 rounded border text-[10px] ${rowStyle}`}
                >
                  <button
                    type="button"
                    onClick={() => onDispatch('panel_toggle_breaker', b.id)}
                    className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0 border border-black/30"
                      style={{ backgroundColor: b.romexHex }}
                      title={`Romex NM-B ${b.romexGauge}`}
                    />
                    <span className="font-mono text-[#8b98b0] w-8 shrink-0">{b.slotLabel}</span>
                    <span className="truncate text-[#e6e9f0]">{b.shortLabel}</span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0 font-mono">
                    <span className="text-[#8b98b0] text-[9.5px]">
                      {b.liveAmps.toFixed(1)}/{b.ratedAmps}A
                    </span>
                    {b.protection !== 'standard' && (
                      <button
                        type="button"
                        onClick={() => onDispatch('panel_gfci_test', b.id)}
                        className="px-1 py-0.5 text-[8.5px] font-bold rounded bg-[#222a3a] hover:bg-amber-500/30 text-amber-300 border border-[#323d52] cursor-pointer"
                        title={`Press ${b.protection.toUpperCase()} TEST button`}
                      >
                        T
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDispatch('panel_toggle_breaker', b.id)}
                      className={`px-1 py-0.5 text-[9px] font-bold rounded cursor-pointer ${
                        b.state === 'tripped'
                          ? 'bg-orange-500 text-black'
                          : b.state === 'on'
                            ? 'bg-emerald-600/30 text-emerald-300'
                            : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {b.state === 'tripped' ? 'TRIP' : b.state.toUpperCase()}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    );
  }

  if (state.kind === 'bbq_grill') {
    const bandColor =
      state.heatBandLabel === 'SEAR'
        ? 'text-rose-300'
        : state.heatBandLabel === 'ROAST'
          ? 'text-orange-300'
          : state.heatBandLabel === 'SMOKE'
            ? 'text-amber-300'
            : 'text-[#8b98b0]';
    const searPct = Math.round(Math.max(0, Math.min(1, state.foodSear01)) * 100);
    const heatLabels: Array<{ level: 0 | 1 | 2 | 3; label: string }> = [
      { level: 0, label: 'Off' },
      { level: 1, label: 'Low' },
      { level: 2, label: 'Med' },
      { level: 3, label: 'Sear' },
    ];
    return (
      <aside
        aria-label="Pitmaster BBQ Grill Controls"
        data-testid="bbq-grill-hud"
        className="fixed top-[132px] sm:top-[62px] right-2.5 sm:right-4 z-20 w-[264px] sm:w-[312px] max-h-[220px] sm:max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-2.5 sm:p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] whitespace-nowrap shrink-0">
            <Flame className="w-3.5 h-3.5 text-orange-400" />
            <span>Pitmaster Controls</span>
          </div>
          <span
            data-testid="bbq-band-status"
            className={`text-[10.5px] font-mono font-semibold whitespace-nowrap ${bandColor}`}
          >
            {state.heatBandLabel} · {state.chamberTempF}°F
          </span>
        </div>

        {/* Live Pit Temperature & Fuel Telemetry */}
        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2.5 py-2 mb-2">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11.5px] font-semibold text-[#f3f6fb] truncate">{state.grillName}</span>
            <span
              data-testid="bbq-temp-readout"
              className="text-xs font-mono font-bold text-amber-300 shrink-0"
            >
              {state.chamberTempF}°F / {state.chamberTempC}°C
            </span>
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-[#8d99b0] mb-1.5">
            <span>{state.btuPerHr.toLocaleString()} BTU/hr</span>
            <span>{state.grateAreaSqIn} sq in grate</span>
          </div>

          {/* Grate Food Internal Temp & Maillard Sear Bar */}
          <div className="border-t border-[#1e2534] pt-1.5">
            <div className="flex items-center justify-between text-[10px] mb-1">
              <span className="text-[#a7b2c6] flex items-center gap-1">
                <Thermometer className="w-3 h-3 text-amber-400" />
                <span>Food Core</span>
              </span>
              <span data-testid="bbq-food-doneness" className="font-mono font-semibold text-[#f3f6fb]">
                {state.foodLoaded ? `${state.foodInternalTempF}°F · ${state.foodDoneness}` : 'Empty Grate'}
              </span>
            </div>
            <div className="w-full h-1.5 bg-[#19202e] rounded overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-rose-500 via-amber-500 to-orange-700 transition-all duration-200"
                style={{ width: `${state.foodLoaded ? Math.max(4, searPct) : 0}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[9.5px] text-[#7c88a1] mt-1">
              <span>Sear Crust {state.foodLoaded ? `${searPct}%` : '—'} · Flips {state.flipCount}</span>
              <span>Served {state.servedPlates}</span>
            </div>
          </div>
        </div>

        {/* Heat Setting 4-Way Selector */}
        <div className="grid grid-cols-4 gap-1 mb-2">
          {heatLabels.map(({ level, label }) => {
            const active = state.heatSetting === level;
            return (
              <button
                key={level}
                type="button"
                data-testid={`bbq-heat-${level}`}
                onClick={() => onDispatch('bbq_set_heat', String(level))}
                className={`py-1 text-[10.5px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? level === 0
                      ? 'bg-[#232b3b] border-[#4b5873] text-white'
                      : 'bg-orange-500/25 border-orange-400/70 text-orange-100 font-semibold'
                    : 'bg-[#151a24] border-[#252f42] text-[#9ba6bc] hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Primary Pitmaster Action Grid */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            data-testid="bbq-btn-ignite"
            onClick={() => onDispatch('bbq_toggle_ignite')}
            className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap cursor-pointer ${
              state.ignited
                ? 'bg-orange-500/25 hover:bg-orange-500/35 border-orange-400/65 text-orange-100'
                : 'bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-500/50 text-emerald-200'
            }`}
          >
            <Power className="w-3 h-3" />
            <span>{state.ignited ? 'Extinguish' : 'Ignite Pit'}</span>
          </button>
          <button
            type="button"
            data-testid="bbq-btn-lid"
            onClick={() => onDispatch('bbq_toggle_lid')}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 text-[11px] font-medium rounded border bg-[#1b2230] hover:bg-[#253046] border-[#334059] text-[#dce4f2] transition-colors whitespace-nowrap cursor-pointer"
          >
            <DoorOpen className="w-3 h-3" />
            <span>{state.lidOpen ? 'Close Lid' : 'Open Lid'}</span>
          </button>
          <button
            type="button"
            data-testid="bbq-btn-flip"
            onClick={() => onDispatch('bbq_flip_food')}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 text-[11px] font-medium rounded border bg-amber-500/20 hover:bg-amber-500/35 border-amber-400/50 text-amber-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCw className="w-3 h-3" />
            <span>{state.foodLoaded ? 'Flip Food' : 'Load Rack'}</span>
          </button>
          <button
            type="button"
            data-testid="bbq-btn-chips"
            onClick={() => onDispatch('bbq_add_wood_chips')}
            className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
              state.woodChipsActive
                ? 'bg-sky-500/20 hover:bg-sky-500/35 border-sky-400/55 text-sky-100'
                : 'bg-[#1b2230] hover:bg-[#253046] border-[#334059] text-[#c7d1e3]'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>{state.woodChipsActive ? 'Smoke: ON' : 'Wood Chips'}</span>
          </button>
        </div>

        {/* Bottom Utility Row: Damper Airflow (Kettle/Smoker) + Serve Plate / Reload */}
        <div className={`grid gap-1.5 ${state.archetypeIndex === 0 ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {state.archetypeIndex !== 0 && (
            <button
              type="button"
              data-testid="bbq-btn-damper"
              onClick={() => onDispatch('bbq_cycle_damper')}
              className="py-1 px-2 text-[10.5px] font-mono rounded border bg-[#151a24] hover:bg-[#1e2636] border-[#2c374c] text-[#cbd5e8] transition-colors whitespace-nowrap cursor-pointer"
            >
              Damper {Math.round(state.damperOpen01 * 100)}%
            </button>
          )}
          <button
            type="button"
            data-testid="bbq-btn-serve"
            onClick={() => onDispatch('bbq_load_or_serve_food')}
            className="inline-flex items-center justify-center gap-1 py-1 px-2 text-[10.5px] font-medium rounded border bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-500/45 text-emerald-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Utensils className="w-3 h-3" />
            <span>{state.foodLoaded ? 'Serve Plate' : 'Load Fresh Rack'}</span>
          </button>
        </div>

        <div className="text-[9.5px] text-[#8390a8] mt-2 leading-snug line-clamp-2" title={state.lastEvent}>
          {state.lastEvent}
        </div>
      </aside>
    );
  }

  if (state.kind === 'pcb_board') {
    const samples = state.probeSamples.length > 1 ? state.probeSamples : [0.5, 0.5];
    const svgW = 264;
    const svgH = 54;
    const pathD = samples
      .map((v, idx) => {
        const x = (idx / Math.max(1, samples.length - 1)) * svgW;
        const y = svgH - Math.max(0.06, Math.min(0.94, v)) * svgH;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

    const tempColor = state.thermalThrottle
      ? 'text-[#f87171]'
      : state.junctionTempC >= 68
        ? 'text-[#fbbf24]'
        : 'text-[#34d399]';

    return (
      <>
        {state.scratchMode && (
          <ScratchPcbDesigner state={state} onDispatch={onDispatch} />
        )}
        <aside
          aria-label="PCB Engineering Lab and Oscilloscope Panel"
          data-testid="pcb-board-hud"
          className="fixed top-[132px] sm:top-[62px] right-2.5 sm:right-4 z-20 w-[258px] sm:w-[316px] max-h-[212px] sm:max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-2.5 sm:p-3 text-[#eceef2] select-none"
        >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] whitespace-nowrap shrink-0">
            <Cpu className="w-3.5 h-3.5 text-[#22d3ee]" />
            <span>PCB Bench Lab</span>
          </div>
          <span
            data-testid="pcb-status-badge"
            className={`text-[10.5px] font-mono tabular-nums whitespace-nowrap ${
              !state.powerOn
                ? 'text-[#8e98ab]'
                : state.thermalThrottle
                  ? 'text-[#f87171] font-semibold'
                  : 'text-[#34d399]'
            }`}
          >
            {!state.powerOn
              ? 'PSU OFF'
              : state.thermalThrottle
                ? `THROTTLE ${state.junctionTempC.toFixed(0)}°C`
                : `DRC PASS · ${state.copperLayers}L`}
          </span>
        </div>

        {/* Board Specs Summary */}
        <div className="pb-2 mb-2 border-b border-[#232b3a]">
          <div className="text-[11.5px] font-semibold text-[#f3f6fb] leading-snug truncate">
            {state.boardName}
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-[#9aa5ba]">
            <span>{state.dimensionsMmLabel}</span>
            <span className="text-[#22d3ee]">{state.surfaceFinishLabel}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between text-[10px] font-mono tabular-nums text-[#7e8ba3]">
            <span>{state.traceCount} traces · {state.viaCount} vias · {state.componentCount} parts</span>
            <span>~${state.bomCostUsd} BOM</span>
          </div>
        </div>

        {/* Live Oscilloscope Trace Screen */}
        <div className="mb-2.5 p-2 rounded bg-[#0a0e14] border border-[#1f2937]">
          <div className="flex items-center justify-between text-[10px] font-mono mb-1">
            <span className="flex items-center gap-1 text-[#cbd5e1]">
              <Activity className="w-3 h-3" style={{ color: state.activeProbeColorHex }} />
              <span>{state.activeProbeLabel}</span>
            </span>
            <span data-testid="pcb-probe-readout" className="text-[#94a3b8] tabular-nums">
              {state.probeReadout}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-[54px] block rounded bg-[#070a0f]"
            aria-label="Live oscilloscope signal trace"
          >
            {/* Oscilloscope graticule grid */}
            {[1, 2, 3].map((row) => (
              <line
                key={`h-${row}`}
                x1={0}
                y1={(svgH / 4) * row}
                x2={svgW}
                y2={(svgH / 4) * row}
                stroke="#182230"
                strokeWidth="0.75"
              />
            ))}
            {[1, 2, 3, 4, 5].map((col) => (
              <line
                key={`v-${col}`}
                x1={(svgW / 6) * col}
                y1={0}
                x2={(svgW / 6) * col}
                y2={svgH}
                stroke="#182230"
                strokeWidth="0.75"
              />
            ))}
            <path
              d={pathD}
              fill="none"
              stroke={state.powerOn ? state.activeProbeColorHex : '#475569'}
              strokeWidth="1.9"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
          <div className="mt-1.5 grid grid-cols-5 gap-1">
            {(
              [
                { id: 'vin_rail', label: 'VIN' },
                { id: 'rail_3v3', label: '3V3' },
                { id: 'sys_clock', label: 'CLK' },
                { id: 'spi_bus', label: 'SPI' },
                { id: 'usb_diff', label: 'DIFF' },
              ] as const
            ).map((ch) => (
              <button
                key={ch.id}
                type="button"
                data-testid={`pcb-probe-${ch.id}`}
                onClick={() => onDispatch('pcb_cycle_probe', ch.id)}
                className={`py-1 text-[9.5px] font-mono rounded border transition-colors cursor-pointer ${
                  state.activeProbeId === ch.id
                    ? 'bg-[#163140] text-[#7dd3fc] border-[#22d3ee] font-semibold'
                    : 'bg-[#111722] text-[#94a3b8] border-[#1f2937] hover:text-white'
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Electrical & Thermal Readouts */}
        <div className="grid grid-cols-3 gap-1.5 mb-2.5 text-center">
          <div className="p-1.5 rounded bg-[#0d1118] border border-[#222a38]">
            <div className="text-[9.5px] text-[#8492a9]">Power</div>
            <div data-testid="pcb-power-readout" className="text-[11px] font-mono font-semibold text-[#f3f6fb] tabular-nums">
              {state.powerWatts.toFixed(1)}W
            </div>
          </div>
          <div className="p-1.5 rounded bg-[#0d1118] border border-[#222a38]">
            <div className="text-[9.5px] text-[#8492a9]">Clock</div>
            <div className="text-[11px] font-mono font-semibold text-[#22d3ee] tabular-nums">
              {state.clockMhz}MHz
            </div>
          </div>
          <div className="p-1.5 rounded bg-[#0d1118] border border-[#222a38]">
            <div className="flex items-center justify-center gap-0.5 text-[9.5px] text-[#8492a9]">
              <Thermometer className="w-2.5 h-2.5" />
              <span>Die Tj</span>
            </div>
            <div data-testid="pcb-temp-readout" className={`text-[11px] font-mono font-semibold tabular-nums ${tempColor}`}>
              {state.junctionTempC.toFixed(0)}°C
            </div>
          </div>
        </div>

        {/* Bench Action Buttons */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            data-testid="pcb-btn-power"
            onClick={() => onDispatch('pcb_toggle_power')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.powerOn
                ? 'bg-[#123325] text-[#4ade80] border-[#22c55e]/60'
                : 'bg-[#171c26] text-[#cbd5e1] border-[#2b3447] hover:text-white'
            }`}
          >
            <Power className="w-3 h-3" />
            <span>{state.powerOn ? 'PSU: ON' : 'PSU: OFF'}</span>
          </button>
          <button
            type="button"
            data-testid="pcb-btn-stress"
            onClick={() => onDispatch('pcb_toggle_load')}
            className={`py-1.5 px-2 text-[11px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.stressLoad01 >= 0.7
                ? 'bg-[#3b2113] text-[#fb923c] border-[#f97316]'
                : 'bg-[#171c26] text-[#dce2ee] border-[#2b3447] hover:text-white'
            }`}
          >
            {state.stressLoad01 >= 0.7 ? 'Stress: 96%' : 'Run Stress'}
          </button>
          <button
            type="button"
            data-testid="pcb-btn-heatsink"
            onClick={() => onDispatch('pcb_toggle_heatsink')}
            className={`py-1.5 px-2 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.heatsinkInstalled
                ? 'bg-[#171c26] text-[#dce2ee] border-[#2b3447] hover:text-white'
                : 'bg-[#361b1e] text-[#fca5a5] border-[#ef4444]/70 font-semibold'
            }`}
          >
            {state.heatsinkInstalled ? 'Detach Heatsink' : 'Mount Heatsink'}
          </button>
          <button
            type="button"
            data-testid="pcb-btn-explode"
            onClick={() => onDispatch('pcb_toggle_explode_layers')}
            className={`flex items-center justify-center gap-1 py-1.5 px-2 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.explodeLayersActive
                ? 'bg-[#163140] text-[#7dd3fc] border-[#22d3ee] font-semibold'
                : 'bg-[#171c26] text-[#dce2ee] border-[#2b3447] hover:text-white'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>{state.explodeLayersActive ? 'Collapse PCB' : 'Explode Layers'}</span>
          </button>
        </div>

        {/* Solder Mask Finish Swatches + Hardware Reset */}
        <div className="flex items-center justify-between gap-2 mb-2 pt-1.5 border-t border-[#232b3a]">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[#9aa5ba]">Mask</span>
            {state.maskPalette.map((m) => (
              <button
                key={m.index}
                type="button"
                title={m.shortLabel}
                data-testid={`pcb-mask-${m.index}`}
                onClick={() => onDispatch('pcb_set_mask', String(m.index))}
                className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                  state.solderMaskIndex === m.index
                    ? 'border-white scale-110 ring-1 ring-[#22d3ee]'
                    : 'border-[#475569] hover:scale-105'
                }`}
                style={{ backgroundColor: m.hex }}
                aria-label={`Set solder mask to ${m.shortLabel}`}
              />
            ))}
          </div>
          <button
            type="button"
            data-testid="pcb-btn-reset"
            onClick={() => onDispatch('pcb_press_reset')}
            className="flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded border bg-[#1b2230] hover:bg-[#252e40] border-[#334155] text-[#e2e8f0] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>

        <button
          type="button"
          data-testid="pcb-btn-scratch"
          onClick={() => onDispatch('pcb_toggle_scratch')}
          className={`w-full mb-2 py-1.5 px-2.5 text-[11px] font-semibold rounded border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            state.scratchMode
              ? 'bg-[#163140] text-[#7dd3fc] border-[#22d3ee]'
              : 'bg-[#182130] text-[#e2e8f0] border-[#334155] hover:border-[#22d3ee]'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          <span>{state.scratchMode ? 'Scratch Designer: OPEN' : 'Build PCB From Scratch'}</span>
        </button>

        <div
          data-testid="pcb-last-event"
          className="text-[10.5px] leading-relaxed text-[#a8b3c7]"
        >
          {state.lastEvent}
        </div>
      </aside>
      </>
    );
  }

  if (state.kind === 'toaster_appliance') {
    const progressPct = Math.round(state.toastProgress01 * 100);
    const statusText = state.isToasting
      ? `TOASTING ${progressPct}%`
      : state.highLiftActive
        ? 'HIGH-LIFT'
        : 'READY';
    const firstSocket = state.foodSocketIds[0] ?? 'FOOD_SOCKET_BREAD_SLOT_1';
    const lastSocket = state.foodSocketIds[state.foodSocketIds.length - 1] ?? firstSocket;
    const socketRangeLabel =
      state.foodSocketIds.length > 1
        ? `${firstSocket} .. #${state.foodSocketIds.length}`
        : firstSocket;

    return (
      <aside
        aria-label="Countertop Toaster Control Panel"
        data-testid="toaster-appliance-hud"
        className="fixed top-[62px] right-4 z-20 w-[312px] max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] whitespace-nowrap shrink-0">
            <Utensils className="w-3.5 h-3.5 text-[#e59a38]" />
            <span>Countertop Toaster</span>
          </div>
          <span
            data-testid="toaster-status-label"
            className={`text-[11px] font-mono tabular-nums whitespace-nowrap ${
              state.isToasting ? 'text-[#ff7832]' : 'text-[#3dd68c]'
            }`}
          >
            {statusText}
          </span>
        </div>

        {/* Live Power, Cycle & Bread-Socket Compatibility Readout */}
        <div className="pb-2.5 mb-2.5 border-b border-[#232b3a]">
          <div className="text-xs font-semibold text-[#f3f6fb] leading-snug">
            {state.toasterName}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#e59a38]">
            <span>{state.powerWatts} W</span>
            <span>
              Shade {state.shadeLevel}/6 · ~{state.realWorldDurationSec}s
            </span>
          </div>
          <div
            className="mt-1.5 h-1.5 w-full rounded bg-[#0c1017] border border-[#232b3a] overflow-hidden"
            aria-label="Toasting progress"
          >
            <div
              className="h-full bg-[#ff6a1f] transition-all duration-100"
              style={{ width: `${Math.max(0, Math.min(100, progressPct))}%` }}
            />
          </div>
          <div
            data-testid="toaster-bread-sockets-readout"
            className="mt-2 text-[10.5px] font-mono tabular-nums text-[#8fe3ff] leading-snug"
          >
            {state.slotCount} Bread Sockets Ready ({state.slotClearanceLabel})
          </div>
          <div className="mt-0.5 text-[10px] font-mono text-[#8d96a8] truncate" title={`${firstSocket} to ${lastSocket}`}>
            {socketRangeLabel} · Cycles: {state.completedCycles}
          </div>
        </div>

        {/* Primary Lever & High-Lift Controls */}
        <div className="grid grid-cols-[1.45fr_1fr] gap-1.5 mb-2">
          <button
            type="button"
            data-testid="toaster-btn-toast"
            onClick={() => onDispatch(state.isToasting ? 'toaster_cancel' : 'toaster_start_toast')}
            className={`px-2.5 py-2 text-[11px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.isToasting
                ? 'bg-[#c73e2c] hover:bg-[#dc4c38] text-white border-[#e05b49]'
                : 'bg-[#e59a38] hover:bg-[#f0aa4b] text-[#111317] border-[#e59a38]'
            }`}
          >
            {state.isToasting ? 'Cancel & Pop Up' : 'Push Lever (Toast)'}
          </button>
          <button
            type="button"
            data-testid="toaster-btn-highlift"
            onClick={() => onDispatch('toaster_toggle_high_lift')}
            className={`px-2 py-2 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.highLiftActive
                ? 'bg-[#1f2c3f] text-[#8fe3ff] border-[#3a6b8c] font-semibold'
                : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
            }`}
          >
            High-Lift
          </button>
        </div>

        {/* 6-Level Browning Shade Dial Selector */}
        <div className="mb-2.5">
          <div className="flex items-center justify-between text-[10.5px] text-[#9aa5ba] mb-1">
            <span>Browning Shade</span>
            <span className="font-mono tabular-nums text-[#dce2ee]">Level {state.shadeLevel}</span>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {[1, 2, 3, 4, 5, 6].map((level) => (
              <button
                key={level}
                type="button"
                data-testid={`toaster-shade-${level}`}
                onClick={() => onDispatch('toaster_set_shade', String(level))}
                className={`py-1.5 text-[11px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                  state.shadeLevel === level
                    ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                    : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#cfd6e4] hover:text-white'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        {/* Mode, Crumb Tray & Cutaway Toggles */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            data-testid="toaster-btn-bagel"
            onClick={() => onDispatch('toaster_toggle_bagel')}
            className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.bagelMode
                ? 'bg-[#2a2216] text-[#f5b44b] border-[#8c6222] font-semibold'
                : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
            }`}
          >
            Bagel: {state.bagelMode ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            data-testid="toaster-btn-defrost"
            onClick={() => onDispatch('toaster_toggle_defrost')}
            className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.defrostMode
                ? 'bg-[#162736] text-[#7cc4ff] border-[#2b638f] font-semibold'
                : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
            }`}
          >
            Defrost: {state.defrostMode ? '+25%' : 'OFF'}
          </button>
          <button
            type="button"
            data-testid="toaster-btn-crumb-tray"
            onClick={() => onDispatch('toaster_toggle_crumb_tray')}
            className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.crumbTrayOut
                ? 'bg-[#152921] text-[#3dd68c] border-[#275c45] font-semibold'
                : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
            }`}
          >
            Crumb Tray: {state.crumbTrayOut ? 'OUT' : 'IN'}
          </button>
          <button
            type="button"
            data-testid="toaster-btn-cutaway"
            onClick={() => onDispatch('toaster_toggle_cutaway')}
            className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              state.cutawayOpen
                ? 'bg-[#152921] text-[#3dd68c] border-[#275c45] font-semibold'
                : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
            }`}
          >
            X-Ray Cutaway: {state.cutawayOpen ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Load Real Procedural Bread into FOOD_SOCKET_BREAD_SLOT_1..N */}
        <div className="mb-2.5">
          <div className="flex items-center justify-between text-[10.5px] text-[#9aa5ba] mb-1">
            <span>Load Bread into Slots</span>
            <span
              data-testid="toaster-bread-toast-readout"
              className="font-mono tabular-nums text-[#dce2ee]"
            >
              {state.loadedBreadMode === 'empty'
                ? 'Empty'
                : `Toast ${Math.round(state.loadedBreadToast01 * 100)}%`}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'empty', label: 'Empty' },
                { id: 'pullman_white', label: 'White' },
                { id: 'country_sourdough', label: 'Sourdough' },
                { id: 'bagel_half', label: 'Bagel' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`toaster-bread-${opt.id}`}
                onClick={() => onDispatch('toaster_set_bread', opt.id)}
                className={`py-1.5 px-1 text-[10.5px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                  state.loadedBreadMode === opt.id
                    ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                    : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#cfd6e4] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bread Fit Clearance Guide Toggle */}
        <button
          type="button"
          data-testid="toaster-btn-bread-guide"
          onClick={() => onDispatch('toaster_toggle_bread_guide')}
          className={`w-full mb-2 px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
            state.showBreadGuide
              ? 'bg-[#132934] text-[#8fe3ff] border-[#2e7c9e] font-semibold'
              : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#cfd6e4] hover:text-white'
          }`}
        >
          Bread Fit Clearance Guide: {state.showBreadGuide ? 'ON (11.6×11.8×1.8cm)' : 'OFF'}
        </button>

        <div
          data-testid="toaster-last-event"
          className="text-[10.5px] leading-relaxed text-[#a8b3c7]"
        >
          {state.lastEvent}
        </div>
      </aside>
    );
  }

  if (state.kind === 'food_bakery') {
    const toastPct = Math.round(state.toastLevel01 * 100);
    const statusText =
      state.foodKind === 'artisan_loaf'
        ? `${state.slicesCut}/${state.maxSlices} SLICED`
        : state.foodKind === 'culinary_dish'
          ? state.toastLevel01 > 0
            ? `${state.maillardStage.toUpperCase()} · ${toastPct}%`
            : state.styleLabel
          : `${state.maillardStage.toUpperCase()} · ${toastPct}%`;

    return (
      <aside
        aria-label="Food and Bakery Control Panel"
        data-testid="food-bakery-hud"
        className="fixed top-[62px] right-4 z-20 w-[312px] max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] whitespace-nowrap shrink-0">
            <Utensils className="w-3.5 h-3.5 text-[#e59a38]" />
            <span>Food &amp; Bakery</span>
          </div>
          <span
            data-testid="food-status-label"
            className={`text-[10.5px] font-mono tabular-nums whitespace-nowrap truncate max-w-[165px] ${
              state.toastLevel01 >= 0.85 ? 'text-[#f07152]' : 'text-[#e59a38]'
            }`}
          >
            {statusText}
          </span>
        </div>

        {/* Item Info, Ingredients / Toaster Fit & Live Nutrition */}
        <div className="pb-2.5 mb-2.5 border-b border-[#232b3a]">
          <div className="text-xs font-semibold text-[#f3f6fb] leading-snug">
            {state.itemName}
          </div>
          {state.ingredientsSummary ? (
            <div
              data-testid="food-ingredients-summary"
              className="mt-1 text-[10.5px] leading-snug text-[#8fe3ff]"
            >
              {state.ingredientsSummary}
            </div>
          ) : (
            <div
              data-testid="food-toaster-compat"
              className={`mt-1 text-[10.5px] font-mono tabular-nums leading-snug ${
                state.fitsToasterSlot ? 'text-[#8fe3ff]' : 'text-[#f5b44b]'
              }`}
            >
              {state.toasterCompatLabel}
            </div>
          )}
          <div className="mt-1 text-[10.5px] font-mono tabular-nums text-[#a8b3c7]">
            {state.remainingKcal} / {state.totalKcal} kcal · {state.macroLine}
          </div>

          {state.foodKind !== 'artisan_loaf' && (state.foodKind !== 'culinary_dish' || state.toastLevel01 > 0) && (
            <div
              className="mt-2 h-1.5 w-full rounded bg-[#0c1017] border border-[#232b3a] overflow-hidden"
              aria-label="Cooking and browning level"
            >
              <div
                className="h-full bg-[#d9842c] transition-all duration-150"
                style={{ width: `${Math.max(0, Math.min(100, toastPct))}%` }}
              />
            </div>
          )}
        </div>

        {/* Interactive Controls */}
        {state.foodKind === 'culinary_dish' ? (
          <div className="space-y-1.5 mb-2">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="food-dish-primary"
                onClick={() => onDispatch('food_dish_primary')}
                className="px-2.5 py-2 text-[11px] font-semibold rounded border bg-[#e59a38] hover:bg-[#f0aa4b] text-[#111317] border-[#e59a38] transition-colors cursor-pointer whitespace-nowrap truncate"
              >
                {state.dishPrimaryActionLabel ?? 'Garnish / Cook'}
              </button>
              <button
                type="button"
                data-testid="food-dish-secondary"
                onClick={() => onDispatch('food_dish_secondary')}
                className="px-2.5 py-2 text-[11px] font-medium rounded border bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap truncate"
              >
                {state.dishSecondaryActionLabel ?? 'Take Bite'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="food-btn-bite"
                onClick={() => onDispatch('food_take_bite')}
                className="px-2 py-1.5 text-[11px] font-medium rounded border bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {state.bitesTaken >= state.maxBites
                  ? 'Refill Plate'
                  : `Portions (${state.maxBites - state.bitesTaken}/${state.maxBites})`}
              </button>
              <button
                type="button"
                data-testid="food-btn-reset"
                onClick={() => onDispatch('food_reset_fresh')}
                className="px-2 py-1.5 text-[11px] font-medium rounded border bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Fresh Reset
              </button>
            </div>
          </div>
        ) : state.foodKind === 'artisan_loaf' ? (
          <div className="grid grid-cols-[1.45fr_1fr] gap-1.5 mb-2.5">
            <button
              type="button"
              data-testid="food-btn-slice"
              onClick={() => onDispatch('food_slice_loaf')}
              className="px-2.5 py-2 text-[11px] font-semibold rounded border bg-[#e59a38] hover:bg-[#f0aa4b] text-[#111317] border-[#e59a38] transition-colors cursor-pointer whitespace-nowrap"
            >
              Slice Loaf +1 (18mm)
            </button>
            <button
              type="button"
              data-testid="food-btn-reset"
              onClick={() => onDispatch('food_reset_fresh')}
              className="px-2 py-2 text-[11px] font-medium rounded border bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Reassemble
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[1.35fr_1fr] gap-1.5 mb-2">
              <button
                type="button"
                data-testid="food-btn-toast"
                onClick={() => onDispatch('food_toast_step')}
                className="px-2.5 py-2 text-[11px] font-semibold rounded border bg-[#e59a38] hover:bg-[#f0aa4b] text-[#111317] border-[#e59a38] transition-colors cursor-pointer whitespace-nowrap"
              >
                Toast +22% ({toastPct}%)
              </button>
              <button
                type="button"
                data-testid="food-btn-bite"
                onClick={() => onDispatch('food_take_bite')}
                className="px-2 py-2 text-[11px] font-medium rounded border bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {state.bitesTaken >= state.maxBites
                  ? 'Fresh Slice'
                  : `Take Bite (${state.bitesTaken}/${state.maxBites})`}
              </button>
            </div>

            {/* Spread / Topping Selector */}
            <div className="mb-2.5">
              <div className="flex items-center justify-between text-[10.5px] text-[#9aa5ba] mb-1">
                <span>Spread &amp; Topping</span>
                <span className="font-mono text-[#dce2ee]">{state.spreadLabel}</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'none', label: 'Plain' },
                    { id: 'butter', label: 'Butter' },
                    { id: 'strawberry_jam', label: 'Jam' },
                    { id: 'cream_cheese', label: 'Schmear' },
                  ] as const
                ).map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    data-testid={`food-spread-${sp.id}`}
                    onClick={() => onDispatch('food_set_spread', sp.id)}
                    className={`py-1.5 px-1 text-[10.5px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                      state.spreadId === sp.id
                        ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                        : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#cfd6e4] hover:text-white'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Orientation / Halving & Fresh Reset */}
            <div className="grid grid-cols-[1.35fr_1fr] gap-1.5 mb-2">
              {state.foodKind === 'bread_slice' ? (
                <button
                  type="button"
                  data-testid="food-btn-plate"
                  onClick={() => onDispatch('food_toggle_plate')}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    state.platedFlat
                      ? 'bg-[#1f2c3f] text-[#8fe3ff] border-[#3a6b8c] font-semibold'
                      : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
                  }`}
                >
                  {state.platedFlat ? 'Plated Flat' : 'Upright (Slot Pose)'}
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="food-btn-halve"
                  onClick={() => onDispatch('food_toggle_bagel_half')}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    state.bagelHalved
                      ? 'bg-[#1f2c3f] text-[#8fe3ff] border-[#3a6b8c] font-semibold'
                      : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
                  }`}
                >
                  {state.bagelHalved ? 'Toaster-Halved' : 'Whole Bagel'}
                </button>
              )}
              <button
                type="button"
                data-testid="food-btn-reset"
                onClick={() => onDispatch('food_reset_fresh')}
                className="px-2 py-1.5 text-[11px] font-medium rounded border bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Fresh Reset
              </button>
            </div>
          </>
        )}

        <div
          data-testid="food-last-event"
          className="text-[10.5px] leading-relaxed text-[#a8b3c7]"
        >
          {state.lastEvent}
        </div>
      </aside>
    );
  }

  if (state.kind === 'livestock_cow') {
    const happyPct = Math.round(state.happiness01 * 100);
    const udderPct = Math.round(state.udderFullness01 * 100);
    const pailPct = Math.min(100, Math.round((state.milkPailLiters / Math.max(1, state.pailCapacityLiters)) * 100));
    return (
      <aside
        aria-label="Pasture Cow Pet Mount, Dairy Milking Sockets and Primal Cuts Panel"
        data-testid="livestock-cow-hud"
        className="fixed top-[62px] right-4 z-20 w-[336px] max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] whitespace-nowrap shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#84cc16]" />
            <span>Pasture Cow &amp; Dairy</span>
          </div>
          <span
            data-testid="cow-weight-label"
            className="text-[10.5px] font-mono tabular-nums text-[#8fe3ff] whitespace-nowrap"
          >
            {state.weightKg} kg · {happyPct}% Happy
          </span>
        </div>

        {/* Breed & Pet Mount Quick Controls */}
        <div className="pb-2.5 mb-2.5 border-b border-[#232b3a]">
          <div className="text-xs font-semibold text-[#f3f6fb] leading-snug">
            {state.cowName}
          </div>
          <div className="mt-0.5 text-[10.5px] text-[#9aa5ba] leading-snug">
            {state.breedNote}
          </div>

          <div className="grid grid-cols-2 gap-1.5 mt-2">
            <button
              type="button"
              data-testid="cow-btn-saddle"
              onClick={() => onDispatch('cow_toggle_saddle')}
              className={`px-2 py-1.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
                state.saddleMounted
                  ? 'bg-[#e59a38] text-[#111317] border-[#e59a38]'
                  : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
              }`}
            >
              Ranch Saddle: {state.saddleMounted ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              data-testid="cow-btn-primal-chart"
              onClick={() => onDispatch('cow_toggle_primal_chart')}
              className={`px-2 py-1.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
                state.primalChartVisible
                  ? 'bg-[#1f3b2e] text-[#6ee7b7] border-[#34d399]'
                  : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
              }`}
            >
              Primal Cuts: {state.primalChartVisible ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              data-testid="cow-btn-pet"
              onClick={() => onDispatch('cow_pet')}
              className="px-2 py-1.5 text-[11px] font-medium rounded border bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Pet Cow ({state.petsGiven})
            </button>
            <button
              type="button"
              data-testid="cow-btn-feed"
              onClick={() => onDispatch('cow_feed_treat')}
              className="px-2 py-1.5 text-[11px] font-medium rounded border bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Feed Apple ({state.treatsFed})
            </button>
          </div>
        </div>

        {/* Dairy & Milking Sockets Section */}
        <div className="pb-2.5 mb-2.5 border-b border-[#232b3a]" data-testid="cow-milking-panel">
          <div className="flex items-center justify-between text-[10.5px] mb-1.5">
            <span className="text-[#dce2ee] font-semibold">Dairy Milking Sockets (4 Teats)</span>
            <span className="font-mono tabular-nums text-[#8fe3ff]">
              {state.dailyYieldLiters} L/d · {state.butterfatPct.toFixed(1)}% fat
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-2 text-[10px]">
            <div className="bg-[#0d1118] border border-[#232b3a] rounded px-2 py-1.5">
              <div className="flex items-center justify-between text-[#9aa5ba] mb-1">
                <span>Udder</span>
                <span data-testid="cow-udder-pct" className="font-mono tabular-nums text-[#f3f6fb]">
                  {udderPct}%
                </span>
              </div>
              <div className="h-1.5 rounded-xs bg-[#1f2634] overflow-hidden">
                <div
                  className="h-full bg-[#f4b6c2] transition-all duration-200"
                  style={{ width: `${udderPct}%` }}
                />
              </div>
            </div>
            <div className="bg-[#0d1118] border border-[#232b3a] rounded px-2 py-1.5">
              <div className="flex items-center justify-between text-[#9aa5ba] mb-1">
                <span>Milk Pail</span>
                <span data-testid="cow-pail-liters" className="font-mono tabular-nums text-[#fff8dc]">
                  {state.milkPailLiters.toFixed(1)}/{state.pailCapacityLiters.toFixed(0)} L
                </span>
              </div>
              <div className="h-1.5 rounded-xs bg-[#1f2634] overflow-hidden">
                <div
                  className="h-full bg-[#fef3c7] transition-all duration-200"
                  style={{ width: `${pailPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="cow-btn-milk"
              onClick={() => onDispatch('cow_milk')}
              className={`px-2 py-1.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
                state.milkingActive
                  ? 'bg-[#fef3c7] text-[#111317] border-[#fde68a]'
                  : 'bg-[#1d2e3d] hover:bg-[#253c50] border-[#38bdf8] text-[#e0f2fe]'
              }`}
            >
              Milk Cow
            </button>
            <button
              type="button"
              data-testid="cow-btn-milking-station"
              onClick={() => onDispatch('cow_toggle_milking_station')}
              className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                state.milkingStationVisible
                  ? 'bg-[#263142] text-[#f3f6fb] border-[#64748b]'
                  : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee]'
              }`}
            >
              Pail: {state.milkingStationVisible ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              data-testid="cow-btn-empty-pail"
              onClick={() => onDispatch('cow_empty_pail')}
              className="px-2 py-1.5 text-[11px] font-medium rounded border bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Empty Pail
            </button>
          </div>
        </div>

        {/* 8-Zone Primal Cuts Breakdown Selector ("What part of the cow = what") */}
        <div className="mb-2.5">
          <div className="flex items-center justify-between text-[10.5px] text-[#9aa5ba] mb-1.5">
            <span>Beef Primal Cuts Breakdown (8)</span>
            <span className="font-mono text-[#dce2ee]">{state.activeCut.tenderness}</span>
          </div>
          <div className="grid grid-cols-4 gap-1 mb-2">
            {state.cuts.map((cut) => {
              const active = state.selectedCutId === cut.id;
              return (
                <button
                  key={cut.id}
                  type="button"
                  data-testid={`cow-cut-${cut.id}`}
                  onClick={() => onDispatch('cow_select_cut', cut.id)}
                  className={`py-1.5 px-1 text-[10px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap truncate flex items-center justify-center gap-1 ${
                    active
                      ? 'bg-[#232c3d] text-white border-[#8fe3ff] font-semibold'
                      : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#cfd6e4] hover:text-white'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: cut.colorHex }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{cut.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Active Primal Cut Culinary & Anatomical Guide */}
          <div
            data-testid="cow-active-cut-card"
            className="bg-[#0d1118] border border-[#252e3f] rounded p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[#f3f6fb]">
                {state.activeCut.label}
              </span>
              <span
                className="text-[10px] font-mono"
                style={{ color: state.activeCut.colorHex }}
              >
                {state.activeCut.tenderness}
              </span>
            </div>
            <div className="text-[10.5px] text-[#8fe3ff] leading-snug">
              <span className="text-[#8e99ad]">Cuts: </span>
              {state.activeCut.retailCuts}
            </div>
            <div className="text-[10.5px] text-[#dce2ee] leading-snug">
              <span className="text-[#8e99ad]">Best Method: </span>
              {state.activeCut.bestCookingMethod}
            </div>
            <div className="text-[10px] text-[#9aa5ba] leading-snug">
              {state.activeCut.anatomicalRegion} — {state.activeCut.culinaryNote}
            </div>
          </div>
        </div>

        <div
          data-testid="cow-last-event"
          className="text-[10.5px] leading-relaxed text-[#a8b3c7]"
        >
          {state.lastEvent}
        </div>
      </aside>
    );
  }

  if (state.kind === 'emergency_kit') {
    return (
      <aside
        aria-label="Life-Saving & Emergency Response Trainer Panel"
        data-testid="emergency-trainer-hud"
        className="fixed top-[62px] right-4 z-20 w-[314px] max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb] whitespace-nowrap shrink-0">
            <ShieldAlert className="w-3.5 h-3.5 text-[#e59a38]" />
            <span>Emergency Trainer</span>
          </div>
          <span
            data-testid="emg-status-label"
            className="text-[11px] font-mono tabular-nums text-[#3dd68c] truncate"
          >
            {state.statusLabel}
          </span>
        </div>

        {/* Live Telemetry & Active State Readout */}
        <div className="pb-2 mb-2 border-b border-[#232b3a]">
          <div className="text-xs font-semibold text-[#f3f6fb] leading-snug">{state.title}</div>
          <div className="mt-1 text-[11px] font-mono tabular-nums text-[#e59a38] leading-snug">
            {state.readoutPrimary}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#98a2b3] leading-snug">
            {state.readoutSecondary}
          </div>
          <div
            data-testid="emg-last-event"
            className="mt-1 text-[11px] text-[#cfd7e6] leading-snug"
          >
            {state.lastEvent}
          </div>
        </div>

        {/* Step-by-Step Mechanism & Familiarity Checklist */}
        <div className="space-y-1.5 pb-2.5 mb-2.5 border-b border-[#232b3a]">
          {state.steps.map((step, idx) => (
            <div
              key={step.id}
              data-testid={`emg-step-${step.id}`}
              className="flex items-start gap-2 text-[11px] leading-snug"
            >
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border font-mono text-[10px] tabular-nums ${
                  step.completed
                    ? 'border-[#275c45] bg-[#152921] text-[#3dd68c]'
                    : 'border-[#2c3446] bg-[#0e1219] text-[#8d96a8]'
                }`}
              >
                {step.completed ? <Check className="w-2.5 h-2.5" /> : String(idx + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0">
                <div className={`font-semibold ${step.completed ? 'text-[#f3f6fb]' : 'text-[#cfd6e4]'}`}>
                  {step.label}
                </div>
                <div className="text-[10.5px] text-[#8d96a8]">{step.detail}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Interactive Mechanism Controls (Synced with 3D Clicks & Sliders) */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          {state.actions.map((act) => (
            <button
              key={act.id}
              type="button"
              data-testid={`emg-action-${act.id}`}
              onClick={() => onDispatch(act.id)}
              className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer truncate whitespace-nowrap ${
                act.active
                  ? 'bg-[#e59a38] text-[#111317] border-[#e59a38] font-semibold'
                  : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#dce2ee] hover:text-white'
              }`}
            >
              {act.label}
            </button>
          ))}
        </div>

        {state.toolKind === 'aed' && (
          <button
            type="button"
            data-testid="emg-btn-vrm-pads"
            onClick={() => onDispatch('emg_aed_toggle_vrm_pads')}
            className={`w-full mb-2 px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              showAedPadsOnVrm
                ? 'bg-[#152921] text-[#3dd68c] border-[#275c45] font-semibold'
                : 'bg-[#171c26] hover:bg-[#1f2634] border-[#2b3447] text-[#cfd6e4] hover:text-white'
            }`}
          >
            1.70m VRM Pad Placement: {showAedPadsOnVrm ? 'ON (Sternum + Apex)' : 'OFF'}
          </button>
        )}

        {/* Explicit Certified Training Educational Note */}
        <p
          data-testid="emg-training-disclaimer"
          className="text-[10.5px] leading-relaxed text-[#949fb4]"
        >
          {state.trainingDisclaimer}
        </p>
      </aside>
    );
  }

  if (state.kind === 'aircraft_ops') {
    const anyDoorOpen = state.doorL1Open || state.doorL2Open || state.doorUpperOpen || state.cargoOpen;
    return (
      <aside
        aria-label="Boeing 747 Flight Deck & Cabin Ops Panel"
        className="fixed top-[62px] right-4 z-20 w-[308px] max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-2 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#9ba6bc] whitespace-nowrap shrink-0">
            <Plane className="w-3.5 h-3.5 text-sky-400" />
            <span>Flight Deck Ops</span>
          </div>
          <span
            data-testid="b747-reg-badge"
            className="text-[9.5px] font-mono font-semibold text-sky-300 bg-sky-500/10 border border-sky-400/30 px-1.5 py-0.5 rounded whitespace-nowrap"
          >
            {state.registration} · {state.variantLabel}
          </span>
        </div>

        {/* Live 4-Engine Telemetry & Aircraft Spec Box */}
        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2 py-1.5 mb-1.5">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-[11px] font-semibold text-[#f3f6fb] truncate">{state.aircraftName}</span>
            <span className="text-[9px] font-mono text-emerald-300 shrink-0">
              {state.isCargo ? 'FREIGHTER' : `${state.seatCount} SEATS`}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1 text-[9.5px] font-mono text-center mb-0.5">
            <div className="bg-[#141923] rounded py-0.5 text-amber-200">N1 {state.n1Pct}%</div>
            <div className="bg-[#141923] rounded py-0.5 text-sky-200">
              {state.reversersDeployed ? 'REV ' : ''}{state.thrustKn} kN
            </div>
            <div className="bg-[#141923] rounded py-0.5 text-rose-200">EGT {state.egtC}°C</div>
          </div>
          <div className="flex items-center justify-between text-[9px] font-mono text-[#8b98b0]">
            <span>M{state.cruiseMach} · {state.maxRangeKm.toLocaleString()} km</span>
            <span className="truncate ml-2">{state.liveryLabel}</span>
          </div>
          <div
            data-testid="b747-last-event"
            className="text-[9px] text-amber-300/90 mt-0.5 truncate"
            title={state.lastEvent}
          >
            {state.lastEvent}
          </div>
        </div>

        {/* 1-Click Camera Jumps right near top so ALWAYS visible */}
        <div className="mb-1.5">
          <div className="flex items-center gap-1 text-[9.5px] uppercase tracking-wider text-[#b5c0d4] font-semibold mb-1">
            <Camera className="w-3 h-3 text-amber-400" />
            <span>Step Inside / Cameras</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {B747_CAMERA_VIEWS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                data-testid={`b747-cam-${cam.id}`}
                onClick={() => onDispatch(`b747_view_${cam.id}`)}
                className={`py-0.5 px-1 text-[10px] font-medium rounded border transition-colors cursor-pointer truncate ${
                  state.activeView === cam.id
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold'
                    : 'bg-[#0f131c] border-[#222a3a] text-[#a7b2c6] hover:border-[#37445d] hover:text-white'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>

        {/* Cabin & Cargo Doors */}
        <div className="mb-1.5">
          <div className="flex items-center justify-between text-[9.5px] uppercase tracking-wider text-[#9ba6bc] mb-1">
            <span className="flex items-center gap-1 font-semibold">
              <DoorOpen className="w-3 h-3 text-amber-400" />
              <span>Doors & Cargo Bay</span>
            </span>
            <button
              type="button"
              data-testid="b747-btn-all-doors"
              onClick={() => onDispatch('b747_toggle_all_doors')}
              className="text-[8.5px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#1b2230] hover:bg-[#273248] border border-[#313e56] text-amber-200 cursor-pointer"
            >
              {anyDoorOpen ? 'Close All' : 'Open All'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                ['b747_toggle_door_l1', 'Door L1', state.doorL1Open, 'b747-btn-door-l1'],
                ['b747_toggle_door_l2', 'Door L2', state.doorL2Open, 'b747-btn-door-l2'],
                ['b747_toggle_door_upper', 'Upper Deck', state.doorUpperOpen, 'b747-btn-door-upper'],
                ['b747_toggle_cargo', 'Cargo Bay', state.cargoOpen, 'b747-btn-door-cargo'],
              ] as const
            ).map(([act, lbl, open, testId]) => (
              <button
                key={act}
                type="button"
                data-testid={testId}
                onClick={() => onDispatch(act)}
                className={`py-0.5 px-2 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                  open
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 font-semibold'
                    : 'bg-[#171c26] border-[#283142] text-[#b4bccb] hover:text-white'
                }`}
              >
                {lbl}: {open ? 'OPEN' : 'SHUT'}
              </button>
            ))}
          </div>
        </div>

        {/* Fuselage Shell / Interior Visibility Mode */}
        <div className="mb-1.5">
          <div className="flex items-center gap-1 text-[9.5px] uppercase tracking-wider text-[#9ba6bc] font-semibold mb-1">
            <Layers className="w-3 h-3 text-sky-400" />
            <span>Interior & Shell View</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['solid', 'Solid Skin'],
                ['xray', 'X-Ray Shell'],
                ['cutaway', 'Full Interior'],
              ] as const
            ).map(([mode, lbl]) => (
              <button
                key={mode}
                type="button"
                data-testid={`b747-shell-${mode}`}
                onClick={() => onDispatch('b747_set_shell', mode)}
                className={`py-0.5 px-1.5 text-[9.5px] font-medium rounded border transition-colors cursor-pointer truncate ${
                  state.shellMode === mode
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-semibold'
                    : 'bg-[#171c26] border-[#283142] text-[#a7b2c6] hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Flight Surfaces, Landing Gear, Thrust Reversers & Throttle */}
        <div className="bg-[#0b0e14] border border-[#222a3a] rounded px-2 py-1.5 space-y-1">
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              data-testid="b747-btn-gear"
              onClick={() => onDispatch('b747_toggle_gear')}
              className={`py-0.5 px-1 text-[9.5px] font-medium rounded border transition-colors cursor-pointer ${
                state.gearDown
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100'
                  : 'bg-[#171c26] border-[#283142] text-[#a7b2c6]'
              }`}
            >
              Gear {state.gearDown ? 'DN' : 'UP'}
            </button>
            <button
              type="button"
              data-testid="b747-btn-spoilers"
              onClick={() => onDispatch('b747_toggle_spoilers')}
              className={`py-0.5 px-1 text-[9.5px] font-medium rounded border transition-colors cursor-pointer ${
                state.spoilersDeployed
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold'
                  : 'bg-[#171c26] border-[#283142] text-[#a7b2c6]'
              }`}
            >
              Spoilers
            </button>
            <button
              type="button"
              data-testid="b747-btn-reversers"
              onClick={() => onDispatch('b747_toggle_reversers')}
              className={`py-0.5 px-1 text-[9.5px] font-medium rounded border transition-colors cursor-pointer ${
                state.reversersDeployed
                  ? 'bg-rose-500/25 border-rose-400 text-rose-100 font-semibold'
                  : 'bg-[#171c26] border-[#283142] text-[#a7b2c6]'
              }`}
            >
              Reversers
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {[0, 10, 20, 30].map((deg) => (
              <button
                key={deg}
                type="button"
                data-testid={`b747-flaps-${deg}`}
                onClick={() => onDispatch('b747_set_flaps', String(deg))}
                className={`py-0.5 text-[9px] font-mono rounded border transition-colors cursor-pointer ${
                  state.flapsDeg === deg
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-semibold'
                    : 'bg-[#141923] border-[#253044] text-[#9ba6bc] hover:text-white'
                }`}
              >
                FL {deg}°
              </button>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between text-[9.5px] mb-0.5">
              <span className="uppercase tracking-wider text-[#9ba6bc]">4× Thrust Levers</span>
              <span className="font-mono text-amber-300 font-semibold">{state.throttlePct}%</span>
            </div>
            <input
              type="range"
              data-testid="b747-throttle-slider"
              min={0}
              max={100}
              step={1}
              value={state.throttlePct}
              onChange={(e) => onDispatch('b747_set_throttle', e.target.value)}
              className="w-full h-1.5 accent-amber-400 cursor-pointer"
              aria-label="747 Engine Thrust Levers"
            />
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              data-testid="b747-btn-cabin-lights"
              onClick={() => onDispatch('b747_toggle_cabin_lights')}
              className={`flex items-center justify-center gap-1 py-0.5 text-[9.5px] font-medium rounded border transition-colors cursor-pointer ${
                state.cabinLightsOn
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-100'
                  : 'bg-[#171c26] border-[#283142] text-[#a7b2c6]'
              }`}
            >
              <Lightbulb className="w-3 h-3" />
              <span>Cabin {state.cabinLightsOn ? 'ON' : 'OFF'}</span>
            </button>
            <button
              type="button"
              data-testid="b747-btn-nav-lights"
              onClick={() => onDispatch('b747_toggle_nav_lights')}
              className={`flex items-center justify-center gap-1 py-0.5 text-[9.5px] font-medium rounded border transition-colors cursor-pointer ${
                state.navLightsOn
                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-100'
                  : 'bg-[#171c26] border-[#283142] text-[#a7b2c6]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Strobes {state.navLightsOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>
      </aside>
    );
  }

  if (state.kind === 'engine_cutaway') {
    const isTurbine = state.architecture === 'turbine';
    const tachPct = Math.round(state.redlineRatio * 100);
    const phaseColor =
      state.cyl1Phase === 'POWER'
        ? 'bg-orange-500/25 border-orange-400/60 text-orange-200'
        : state.cyl1Phase === 'COMPRESSION'
          ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
          : state.cyl1Phase === 'EXHAUST'
            ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
            : 'bg-sky-500/20 border-sky-400/50 text-sky-200';
    return (
      <aside
        aria-label="Cutaway Engine Dyno & Anatomy Panel"
        className="fixed top-[62px] right-4 z-20 w-[308px] max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-2.5 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc] whitespace-nowrap shrink-0">
            <Gauge className="w-3.5 h-3.5 text-amber-400" />
            <span>Engine Dyno</span>
          </div>
          <span
            data-testid="eng-class-badge"
            className="text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-400/30 px-2 py-0.5 rounded whitespace-nowrap"
          >
            {state.classTag}
          </span>
        </div>

        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2.5 py-2 mb-2">
          <div className="flex items-center justify-between gap-1.5 mb-1">
            <span className="text-xs font-semibold text-[#f3f6fb] truncate">{state.engineName}</span>
            {state.cyl1Phase && (
              <span
                data-testid="eng-phase-badge"
                className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0 ${phaseColor}`}
              >
                C1 {state.cyl1Phase}
              </span>
            )}
          </div>
          {/* Live RPM Tachometer Bar */}
          <div className="flex items-center justify-between text-[10px] font-mono mb-0.5">
            <span data-testid="eng-rpm-readout" className="text-sm font-bold text-[#f3f6fb]">
              {state.rpm.toLocaleString()} <span className="text-[10px] text-[#8d99b0] font-normal">RPM</span>
            </span>
            <span className="text-[9.5px] text-[#8d99b0]">
              RED {state.redlineRpm.toLocaleString()} · {state.primaryCycleLabel}
            </span>
          </div>
          <div className="w-full h-1.5 bg-[#1b2230] rounded overflow-hidden mb-1.5">
            <div
              className={`h-full transition-all duration-150 ${
                tachPct > 84 ? 'bg-rose-500' : tachPct > 60 ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, tachPct))}%` }}
            />
          </div>
          {isTurbine ? (
            <div className="grid grid-cols-3 gap-1 text-[10px] font-mono text-center mb-1">
              <div className="bg-[#141923] rounded py-0.5 text-amber-200">THR {state.thrustKn} kN</div>
              <div className="bg-[#141923] rounded py-0.5 text-sky-200">N2 {Math.round(state.n2Rpm / 100) / 10}k</div>
              <div className="bg-[#141923] rounded py-0.5 text-rose-200">EGT {state.egtC}°C</div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 text-[10px] font-mono text-center mb-1">
              <div className="bg-[#141923] rounded py-0.5 text-amber-200">{state.horsepower} HP</div>
              <div className="bg-[#141923] rounded py-0.5 text-sky-200">{state.torqueNm} Nm</div>
              <div className="bg-[#141923] rounded py-0.5 text-rose-200">{state.pistonSpeedMs} m/s</div>
            </div>
          )}
          <div className="text-[9.5px] font-mono text-[#8b98b0] leading-tight">
            <div>ORDER {state.firingOrder}</div>
            <div>
              {isTurbine
                ? `BPR ${state.bypassRatio}:1 · FUEL ${state.fuelFlowLh} L/h`
                : `${state.valvetrainLabel} · ${state.firingHz} Hz · ${state.fuelFlowLh} L/h`}
            </div>
          </div>
        </div>

        {/* Ignition & Cutaway Shell Controls */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            data-testid="eng-btn-ignition"
            onClick={() => onDispatch('eng_toggle_ignition')}
            className={`text-[11px] font-semibold px-2 py-1.5 rounded border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
              state.ignitionOn
                ? 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/55 text-emerald-100'
                : 'bg-rose-500/20 hover:bg-rose-500/35 border-rose-400/55 text-rose-100'
            }`}
          >
            {state.ignitionOn ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            <span>{state.ignitionOn ? 'RUNNING' : 'IGN OFF'}</span>
          </button>
          <button
            type="button"
            data-testid="eng-btn-cutaway"
            onClick={() => onDispatch('eng_toggle_cutaway')}
            className={`text-[11px] font-medium px-2 py-1.5 rounded border transition-colors cursor-pointer ${
              state.cutawayOpen
                ? 'bg-amber-500/20 hover:bg-amber-500/35 border-amber-400/55 text-amber-100'
                : 'bg-[#1b2230] hover:bg-[#253046] border-[#334059] text-[#dce4f2]'
            }`}
          >
            {state.cutawayOpen ? 'Cutaway: OPEN' : 'Cutaway: SHUT'}
          </button>
        </div>

        {/* Throttle & Slow-Mo Speed Controls */}
        <div className="bg-[#0b0e14] border border-[#222a3a] rounded px-2 py-1.5 mb-2">
          <div className="flex items-center justify-between text-[10px] mb-1">
            <span className="uppercase tracking-wider text-[#9ba6bc]">Throttle</span>
            <span className="font-mono text-amber-300 font-semibold">{Math.round(state.throttle01 * 100)}%</span>
          </div>
          <input
            type="range"
            data-testid="eng-throttle-slider"
            min={0}
            max={1}
            step={0.01}
            value={state.throttle01}
            onChange={(e) => onDispatch('eng_set_throttle', e.target.value)}
            className="w-full h-1.5 accent-amber-400 cursor-pointer mb-1.5"
            aria-label="Engine Throttle"
          />
          <div className="grid grid-cols-3 gap-1">
            {([0.08, 0.25, 1.0] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                data-testid={`eng-speed-${sc}`}
                onClick={() => onDispatch('eng_set_slowmo', String(sc))}
                className={`py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                  Math.abs(state.slowMoScale - sc) < 0.02
                    ? 'bg-sky-500/25 border-sky-400/65 text-sky-100 font-semibold'
                    : 'bg-[#141923] border-[#253044] text-[#9ba6bc] hover:text-white'
                }`}
              >
                {sc}×
              </button>
            ))}
          </div>
        </div>

        {/* Clickable Engine Anatomy & X-ray Highlight */}
        <div className="border-t border-[#232b3a] pt-2">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#b5c0d4] font-semibold mb-1">
            <Layers className="w-3 h-3 text-amber-400" />
            <span>Cutaway Anatomy ({state.parts.length})</span>
          </div>
          <div className="space-y-1">
            {state.parts.map((part) => {
              const active = state.highlightedTier === part.tierName;
              return (
                <button
                  key={part.tierName}
                  type="button"
                  data-testid={`eng-part-${part.tierName}`}
                  onClick={() => onDispatch('eng_highlight_tier', part.tierName)}
                  className={`w-full text-left px-2 py-1 rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 border-amber-400/70 text-amber-100'
                      : 'bg-[#0f131c] border-[#222a3a] text-[#a7b2c6] hover:border-[#37445d] hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10.5px] font-medium">
                    <span className="truncate">{part.label}</span>
                    {active && <span className="text-[8.5px] uppercase text-amber-300 font-bold shrink-0">ACTIVE</span>}
                  </div>
                  {active && (
                    <div className="text-[9.5px] text-amber-200/85 mt-0.5 leading-snug">
                      {part.engineeringNote}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    );
  }

  if (state.kind === 'weapon_armory') {
    return (
      <aside
        aria-label="Armory Loadout & Modular Attachments Panel"
        className="fixed top-[62px] right-4 z-20 w-[308px] max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-2.5 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#c4b5fd] whitespace-nowrap shrink-0">
            <Crosshair className="w-3.5 h-3.5 text-amber-400" />
            <span>{state.domain === 'sanctuary' ? 'G2G Force · Sanctuary' : 'G2G Force · Armory'}</span>
          </div>
          <span
            data-testid="wpn-class-badge"
            className="text-[11px] font-medium text-amber-300 whitespace-nowrap"
          >
            {state.classTag}
          </span>
        </div>

        {/* Live Weapon Telemetry Readout */}
        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2.5 py-2 mb-2">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-xs font-semibold text-[#f3f6fb] truncate">{state.weaponName}</span>
            <div className="flex items-center gap-1 shrink-0">
              {state.domain === 'firearm' && state.safetyOn && (
                <span
                  data-testid="wpn-safety-badge"
                  className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200"
                >
                  SAFE
                </span>
              )}
              {state.domain === 'firearm' && state.chambered === false && (
                <span
                  data-testid="wpn-chamber-badge"
                  className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-200"
                >
                  CLR
                </span>
              )}
              {state.domain === 'firearm' && state.magInserted === false && (
                <span
                  data-testid="wpn-mag-status"
                  className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/50 text-rose-200"
                >
                  OUT
                </span>
              )}
              <span
                data-testid="wpn-ammo-readout"
                className={`text-xs font-bold font-mono ${
                  state.magInserted === false
                    ? 'text-rose-300'
                    : state.ammo === 0
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }`}
              >
                {state.ammo}/{state.maxAmmo}
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px] text-[#8d99b0] mb-1">
            <span>{state.caliber}</span>
            <span>{state.rpm} RPM · {state.zoomX}x</span>
          </div>
          <div className="grid grid-cols-3 gap-1 text-[10px] font-mono text-center mb-1">
            <div className="bg-[#141923] rounded py-0.5 text-amber-200">DMG {state.damage}</div>
            <div className="bg-[#141923] rounded py-0.5 text-sky-200">PEN {state.armorPen}x</div>
            <div className="bg-[#141923] rounded py-0.5 text-rose-200">RCL {state.recoil}</div>
          </div>
          {state.domain === 'firearm' && state.muzzleVelocityMs !== undefined && (
            <div
              data-testid="wpn-ballistics-spec"
              className="bg-[#111622] border border-[#1f2737] rounded px-1.5 py-1 mb-1 text-[9.5px] font-mono text-[#aeb9cf] leading-tight"
            >
              <div className="flex items-center justify-between gap-1">
                <span>
                  VEL <strong className="text-[#e7ecf5]">{state.muzzleVelocityMs}</strong> m/s ({state.muzzleVelocityFps} fps)
                </span>
                <span>
                  ENG <strong className="text-amber-200">{state.muzzleEnergyJ?.toLocaleString()}</strong> J
                </span>
              </div>
              <div className="mt-0.5 text-[#8f9cb5]">
                RNG {state.effectiveRangeM}m · TWIST {state.barrelTwist}
              </div>
              {state.actionSystem && (
                <div className="mt-0.5 text-[#7e8ca6] truncate" title={state.actionSystem}>
                  ACT {state.actionSystem}
                </div>
              )}
            </div>
          )}
          <div
            data-testid="wpn-mod-summary"
            className="text-[10px] text-amber-300/90 truncate"
            title={state.modSummary}
          >
            {state.modSummary}
          </div>
          <div
            data-testid="wpn-last-event"
            className="text-[10px] text-[#8d99b0] mt-0.5 truncate"
            title={state.lastEvent}
          >
            {state.lastEvent}
          </div>
        </div>

        {/* Primary Trigger / Reload / Mode Controls */}
        <div className={`grid gap-1.5 mb-2 ${state.featureToggleLabel ? 'grid-cols-2' : 'grid-cols-3'}`}>
          <button
            type="button"
            data-testid="wpn-btn-fire"
            onClick={() => onDispatch('wpn_fire')}
            className="text-[11px] font-semibold px-2 py-1.5 rounded bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/60 text-amber-100 transition-colors cursor-pointer"
          >
            Fire
          </button>
          <button
            type="button"
            data-testid="wpn-btn-reload"
            onClick={() => onDispatch('wpn_reload')}
            className="text-[11px] font-medium px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] transition-colors cursor-pointer"
          >
            Reload
          </button>
          <button
            type="button"
            data-testid="wpn-btn-mode"
            onClick={() => onDispatch('wpn_cycle_mode')}
            className="text-[11px] font-medium px-2 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 text-sky-100 transition-colors cursor-pointer truncate"
          >
            {state.activeMode}
          </button>
          {state.featureToggleLabel && (
            <button
              type="button"
              data-testid="wpn-btn-feature"
              onClick={() => onDispatch('wpn_toggle_feature')}
              className="text-[11px] font-medium px-2 py-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-100 transition-colors cursor-pointer truncate"
            >
              {state.featureToggleLabel}
            </button>
          )}
        </div>

        {/* Modular Magazine / Clip Eject & Individual Round Loading */}
        {state.domain === 'firearm' && (
          <>
            <div className="grid grid-cols-2 gap-1.5 mb-1.5">
              <button
                type="button"
                data-testid="wpn-btn-mag-toggle"
                onClick={() => onDispatch(state.magInserted === false ? 'wpn_insert_mag' : 'wpn_eject_mag')}
                className={`text-[11px] font-medium px-2 py-1.5 rounded border transition-colors cursor-pointer truncate ${
                  state.magInserted === false
                    ? 'bg-emerald-500/25 hover:bg-emerald-500/40 border-emerald-400/60 text-emerald-100'
                    : 'bg-rose-500/15 hover:bg-rose-500/30 border-rose-400/40 text-rose-100'
                }`}
              >
                {state.magInserted === false
                  ? `Insert ${state.magNoun ?? 'Mag'}`
                  : `Eject ${state.magNoun ?? 'Mag'}`}
              </button>
              <button
                type="button"
                data-testid="wpn-btn-load-round"
                disabled={state.ammo >= state.maxAmmo}
                onClick={() => onDispatch('wpn_load_round')}
                className="text-[11px] font-medium px-2 py-1.5 rounded bg-[#1a2232] hover:bg-[#243047] disabled:opacity-40 disabled:cursor-not-allowed border border-[#32405a] text-sky-100 transition-colors cursor-pointer truncate"
              >
                +1 Round
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 mb-2">
              <button
                type="button"
                data-testid="wpn-btn-rack"
                onClick={() => onDispatch('wpn_rack_bolt')}
                className="text-[11px] font-medium px-2 py-1.5 rounded bg-[#1b2230] hover:bg-[#253046] border border-[#334059] text-[#dce4f2] transition-colors cursor-pointer truncate"
                title="Cycle bolt / charging handle (ejects chambered round when mag is out)"
              >
                {state.isCasedFirearm === false ? 'Cycle Action' : 'Rack Bolt'}
              </button>
              <button
                type="button"
                data-testid="wpn-btn-safety"
                onClick={() => onDispatch('wpn_toggle_safety')}
                className={`text-[11px] font-semibold px-2 py-1.5 rounded border transition-colors cursor-pointer truncate flex items-center justify-center gap-1 ${
                  state.safetyOn
                    ? 'bg-amber-500/25 hover:bg-amber-500/40 border-amber-400/65 text-amber-100'
                    : 'bg-emerald-500/15 hover:bg-emerald-500/30 border-emerald-400/45 text-emerald-100'
                }`}
              >
                {state.safetyOn ? (
                  <>
                    <Lock className="w-3 h-3" />
                    <span>SAFE</span>
                  </>
                ) : (
                  <>
                    <LockOpen className="w-3 h-3" />
                    <span>HOT</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {/* Modular Firearm Attachments (4 Slots) */}
        {state.supportsFirearmAttachments && (
          <div className="space-y-2 border-t border-[#232b3a] pt-2">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#7b879d] mb-1">Optic (4)</div>
              <div className="grid grid-cols-2 gap-1">
                {OPTIC_SPECS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`wpn-optic-${opt.id}`}
                    onClick={() => onDispatch('wpn_set_optic', opt.id)}
                    className={`py-1 px-1.5 text-[10px] font-medium rounded border transition-colors cursor-pointer truncate ${
                      state.opticId === opt.id
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 font-semibold'
                        : 'bg-[#171c26] border-[#283142] text-[#a7b2c6] hover:text-white'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#7b879d] mb-1">Barrel / Muzzle (2)</div>
              <div className="grid grid-cols-2 gap-1">
                {MUZZLE_SPECS.map((mz) => (
                  <button
                    key={mz.id}
                    type="button"
                    data-testid={`wpn-muzzle-${mz.id}`}
                    onClick={() => onDispatch('wpn_set_muzzle', mz.id)}
                    className={`py-1 px-1.5 text-[10px] font-medium rounded border transition-colors cursor-pointer truncate ${
                      state.muzzleId === mz.id
                        ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold'
                        : 'bg-[#171c26] border-[#283142] text-[#a7b2c6] hover:text-white'
                    }`}
                  >
                    {mz.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#7b879d] mb-1">Underbarrel (4)</div>
              <div className="grid grid-cols-2 gap-1">
                {UNDERBARREL_SPECS.map((ub) => (
                  <button
                    key={ub.id}
                    type="button"
                    data-testid={`wpn-under-${ub.id}`}
                    onClick={() => onDispatch('wpn_set_underbarrel', ub.id)}
                    className={`py-1 px-1.5 text-[10px] font-medium rounded border transition-colors cursor-pointer truncate ${
                      state.underbarrelId === ub.id
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-semibold'
                        : 'bg-[#171c26] border-[#283142] text-[#a7b2c6] hover:text-white'
                    }`}
                  >
                    {ub.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="wpn-munition-select" className="block text-[10px] uppercase tracking-wider text-[#7b879d] mb-1">
                Ammo / Munitions (11)
              </label>
              <select
                id="wpn-munition-select"
                data-testid="wpn-munition-select"
                value={state.munitionId}
                onChange={(e) => onDispatch('wpn_set_munition', e.target.value)}
                className="w-full text-[11px] bg-[#0b0e14] border border-[#2a3242] rounded px-2 py-1.5 text-[#eceef2] focus:outline-none focus:border-amber-400"
              >
                {MUNITION_SPECS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Collapsible Custom Skins & Wear Studio (All 14 Weapons) */}
        <div ref={skinsSectionRef} className="border-t border-[#232b3a] pt-2 mt-2">
          <button
            type="button"
            data-testid="wpn-btn-skins"
            onClick={() =>
              setShowSkins((prev) => {
                const next = !prev;
                if (next) {
                  window.setTimeout(() => skinsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
                }
                return next;
              })
            }
            className="w-full flex items-center justify-between text-[10px] uppercase tracking-wider text-[#b5c0d4] hover:text-amber-200 bg-[#171c26] hover:bg-[#1e2533] border border-[#283142] rounded px-2 py-1.5 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5 font-semibold">
              <Palette className="w-3 h-3 text-amber-400" />
              <span>Skins &amp; Wear ({WEAPON_SKIN_SPECS.length})</span>
            </span>
            <span className="text-[9px] text-[#7b879d]">{showSkins ? 'HIDE' : 'OPEN'}</span>
          </button>
          {showSkins && (
            <div className="mt-1.5 space-y-1.5">
              <div className="grid grid-cols-3 gap-1">
                {WEAPON_SKIN_SPECS.map((sk) => {
                  const active = (state.skinId ?? 'factory_default') === sk.id;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      data-testid={`wpn-skin-${sk.id}`}
                      onClick={() => onDispatch('wpn_set_skin', sk.id)}
                      className={`flex items-center gap-1 px-1.5 py-1 rounded border text-[9.5px] font-medium transition-colors cursor-pointer truncate ${
                        active
                          ? 'bg-amber-500/20 border-amber-400/75 text-amber-100 font-semibold'
                          : 'bg-[#0f131c] border-[#222a3a] text-[#a7b2c6] hover:border-[#37445d] hover:text-white'
                      }`}
                      title={sk.label}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                        style={{
                          background: `linear-gradient(135deg, ${sk.swatchHex} 50%, ${sk.accentHex} 50%)`,
                        }}
                      />
                      <span className="truncate">{sk.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
              <div className="bg-[#0b0e14] border border-[#222a3a] rounded px-2 py-1.5">
                <div className="flex items-center justify-between gap-1 text-[9.5px] mb-1">
                  <span className="text-[#9ba6bc] font-mono">
                    {state.skinConditionCode ?? 'FN'} {(state.skinWear ?? 0.04).toFixed(2)}{' '}
                    <span className="text-[#6f7b92]">({state.skinConditionLabel ?? 'Factory New'})</span>
                  </span>
                  <button
                    type="button"
                    data-testid="wpn-btn-roll-skin"
                    onClick={() => onDispatch('wpn_roll_skin_seed')}
                    className="flex items-center gap-0.5 text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#1b2230] hover:bg-[#273248] border border-[#313e56] text-sky-200 cursor-pointer"
                    title="Generate a new deterministic camo/temper pattern seed"
                  >
                    <RefreshCw className="w-2.5 h-2.5" />
                    <span>Roll</span>
                  </button>
                </div>
                <input
                  type="range"
                  data-testid="wpn-skin-wear-slider"
                  min={0}
                  max={0.95}
                  step={0.01}
                  value={state.skinWear ?? 0.04}
                  onChange={(e) => onDispatch('wpn_set_wear', e.target.value)}
                  className="w-full h-1.5 accent-amber-400 cursor-pointer"
                  aria-label="Weapon Skin Wear Condition"
                />
                {state.skinCoatingNote && (
                  <div className="text-[9px] text-[#8592aa] mt-1 leading-snug">
                    {state.skinCoatingNote}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Field-Strip Anatomy Inspector (Firearms) */}
        {state.domain === 'firearm' && state.fieldStripParts && state.fieldStripParts.length > 0 && (
          <div ref={anatomySectionRef} className="border-t border-[#232b3a] pt-2 mt-2">
            <button
              type="button"
              data-testid="wpn-btn-anatomy"
              onClick={() =>
                setShowAnatomy((prev) => {
                  const next = !prev;
                  if (next) {
                    window.setTimeout(() => anatomySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
                  }
                  return next;
                })
              }
              className="w-full flex items-center justify-between text-[10px] uppercase tracking-wider text-[#b5c0d4] hover:text-amber-200 bg-[#171c26] hover:bg-[#1e2533] border border-[#283142] rounded px-2 py-1.5 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <Layers className="w-3 h-3 text-amber-400" />
                <span>Field-Strip Anatomy ({state.fieldStripParts.length})</span>
              </span>
              <span className="text-[9px] text-[#7b879d]">{showAnatomy ? 'HIDE' : 'OPEN'}</span>
            </button>
            {showAnatomy && (
              <div className="mt-1.5 space-y-1">
                {state.fieldStripParts.map((part) => {
                  const isActive = state.highlightedTier === part.tierName;
                  return (
                    <button
                      key={part.tierName}
                      type="button"
                      data-testid={`wpn-part-${part.tierName}`}
                      onClick={() => onDispatch('wpn_highlight_tier', part.tierName)}
                      className={`w-full text-left px-2 py-1 rounded border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-amber-500/20 border-amber-400/70 text-amber-100'
                          : 'bg-[#0f131c] border-[#222a3a] text-[#a7b2c6] hover:border-[#37445d] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10.5px] font-medium">
                        <span className="truncate">{part.label}</span>
                        {isActive && (
                          <span className="text-[8.5px] uppercase tracking-wider text-amber-300 font-bold shrink-0">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      {isActive && (
                        <div className="text-[9.5px] text-amber-200/85 mt-0.5 leading-snug">
                          {part.engineeringNote}
                        </div>
                      )}
                    </button>
                  );
                })}
                {state.highlightedTier && (
                  <button
                    type="button"
                    data-testid="wpn-part-clear"
                    onClick={() => onDispatch('wpn_highlight_tier', '')}
                    className="w-full text-center text-[9.5px] uppercase tracking-wider py-1 rounded border border-[#283142] text-[#8d99b0] hover:text-white hover:bg-[#171c26] cursor-pointer"
                  >
                    Clear Part Highlight
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Sanctuary Arcane Modular Attachments Kit (4) */}
        {state.domain === 'sanctuary' && (
          <div className="border-t border-[#232b3a] pt-2">
            <div className="text-[10px] uppercase tracking-wider text-[#7b879d] mb-1">
              Sanctuary Attachments (4)
            </div>
            <div className="grid grid-cols-2 gap-1">
              {SANCTUARY_ATTACHMENT_SPECS.map((att) => {
                const active = state.sanctuaryEquipped.includes(att.id);
                return (
                  <button
                    key={att.id}
                    type="button"
                    data-testid={`wpn-sanc-${att.id}`}
                    onClick={() => onDispatch('wpn_toggle_sanctuary_att', att.id)}
                    className={`py-1.5 px-1.5 text-[10px] font-medium rounded border transition-colors cursor-pointer truncate ${
                      active
                        ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold'
                        : 'bg-[#171c26] border-[#283142] text-[#a7b2c6] hover:text-white'
                    }`}
                    title={att.effectNote}
                  >
                    {att.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </aside>
    );
  }

  if (state.kind === 'photo_frame') {
    const handleFileChosen = (file: File | undefined | null) => {
      if (!file || !onUploadFramePhoto) return;
      onUploadFramePhoto(file, state.activeSlot);
    };

    const fitOptions: Array<{ id: 'auto_frame' | 'cover' | 'border_fit'; label: string }> = [
      { id: 'auto_frame', label: 'Auto-Size' },
      { id: 'cover', label: 'Fill Crop' },
      { id: 'border_fit', label: 'Print Border' },
    ];

    const lookOptions: Array<{ id: 'home_print' | 'original' | 'vintage_film' | 'heirloom_bw'; label: string }> = [
      { id: 'home_print', label: 'Home Print' },
      { id: 'original', label: 'Original' },
      { id: 'vintage_film', label: 'Vintage' },
      { id: 'heirloom_bw', label: 'B&W' },
    ];

    return (
      <aside
        aria-label="Photo Frame Studio Panel"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOverPhoto(true);
        }}
        onDragLeave={() => setIsDragOverPhoto(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOverPhoto(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped && dropped.type.startsWith('image/')) {
            handleFileChosen(dropped);
          }
        }}
        className={`fixed top-[68px] right-4 z-20 w-[286px] bg-[#131720]/95 border rounded-lg shadow-2xl p-3 text-[#eceef2] select-none transition-colors ${
          isDragOverPhoto ? 'border-amber-400 ring-1 ring-amber-400/40' : 'border-[#2a3242]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc] whitespace-nowrap shrink-0">
            <Frame className="w-3.5 h-3.5 text-amber-400" />
            <span>Photo Frame Studio</span>
          </div>
          <span
            data-testid="frame-style-badge"
            className="text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-400/30 px-2 py-0.5 rounded whitespace-nowrap"
          >
            {state.styleTag}
          </span>
        </div>

        {/* Multi-Slot Selector (for 3-Photo Collage Frame) */}
        {state.slotCount > 1 && (
          <div className="grid grid-cols-3 gap-1 mb-2">
            {Array.from({ length: state.slotCount }, (_, idx) => {
              const active = state.activeSlot === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onDispatch('frame_select_slot', String(idx))}
                  className={`py-1 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold'
                      : 'bg-[#171c26] border-[#283142] text-[#a7b2c6] hover:text-white'
                  }`}
                >
                  Photo {idx + 1}
                </button>
              );
            })}
          </div>
        )}

        {/* Active Photo Metadata Readout */}
        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2.5 py-2 mb-2">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span
              data-testid="frame-photo-title"
              className="text-xs font-semibold text-[#f3f6fb] truncate"
              title={state.fileName ?? state.sampleName}
            >
              {state.hasUploadedPhoto ? state.fileName : `Sample: ${state.sampleName}`}
            </span>
            <span className="text-[10px] font-mono text-emerald-300 shrink-0">
              {state.photoDimensionsLabel}
            </span>
          </div>
          <div className="flex items-center justify-between text-[10px] text-[#8d99b0]">
            <span data-testid="frame-print-size">{state.printSizeLabel}</span>
            <span>{state.hasUploadedPhoto ? 'Uploaded Photo' : 'Built-in Print'}</span>
          </div>
        </div>

        {/* Hidden native image file input + prominent Upload Photo CTA */}
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          data-testid="frame-photo-file-input"
          aria-label="Upload household photo"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            handleFileChosen(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => photoInputRef.current?.click()}
          className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 mb-2 rounded bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/60 text-amber-100 transition-colors cursor-pointer"
        >
          <ImagePlus className="w-4 h-4 text-amber-300" />
          <span>{state.hasUploadedPhoto ? 'Replace Photo (Auto-Size)' : 'Upload Photo (or Drop Here)'}</span>
        </button>

        {/* Auto-Size & Crop Mode */}
        <div className="mb-2">
          <div className="text-[10px] uppercase tracking-wider text-[#7b879d] mb-1">Sizing & Crop</div>
          <div className="grid grid-cols-3 gap-1">
            {fitOptions.map((opt) => {
              const active = state.fitMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onDispatch('frame_set_fit', opt.id)}
                  className={`py-1 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                      : 'bg-[#171c26] border-[#283142] text-[#a7b2c6] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Household Photo Paper Look */}
        <div className="mb-2.5">
          <div className="text-[10px] uppercase tracking-wider text-[#7b879d] mb-1">Household Print Finish</div>
          <div className="grid grid-cols-4 gap-1">
            {lookOptions.map((opt) => {
              const active = state.paperLook === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onDispatch('frame_set_look', opt.id)}
                  className={`py-1 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-semibold'
                      : 'bg-[#171c26] border-[#283142] text-[#a7b2c6] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Actions: Rotate 90°, Next Sample, Reset */}
        <div className={`grid gap-1.5 ${state.hasUploadedPhoto ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <button
            type="button"
            onClick={() => onDispatch('frame_rotate_90')}
            className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] transition-colors cursor-pointer"
          >
            <RotateCw className="w-3 h-3" />
            <span>Rotate</span>
          </button>
          <button
            type="button"
            onClick={() => onDispatch('frame_cycle_sample')}
            className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span>Sample</span>
          </button>
          {state.hasUploadedPhoto && (
            <button
              type="button"
              onClick={() => onDispatch('frame_clear_photo')}
              className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </aside>
    );
  }

  if (state.kind === 'vehicle_control') {
    const colClass =
      state.actions.length >= 6
        ? 'grid-cols-4'
        : state.actions.length === 3
          ? 'grid-cols-3'
          : 'grid-cols-2';

    const buttonStyleFor = (active?: boolean, accent?: string) => {
      if (active) {
        if (accent === 'rose') return 'bg-rose-500/30 border-rose-400 text-rose-100 font-semibold';
        if (accent === 'emerald') return 'bg-emerald-500/30 border-emerald-400 text-emerald-100 font-semibold';
        if (accent === 'sky') return 'bg-sky-500/30 border-sky-400 text-sky-100 font-semibold';
        return 'bg-amber-500/30 border-amber-400 text-amber-100 font-semibold';
      }
      if (accent === 'rose') return 'bg-rose-500/10 hover:bg-rose-500/25 border-rose-500/35 text-rose-200';
      if (accent === 'emerald') return 'bg-emerald-500/10 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-200';
      if (accent === 'sky') return 'bg-sky-500/10 hover:bg-sky-500/25 border-sky-500/35 text-sky-200';
      return 'bg-[#171c26] hover:bg-[#222a3a] border-[#2b3447] text-[#dce2ee]';
    };

    return (
      <aside
        aria-label={state.panelTitle ? `${state.panelTitle} Control Panel` : 'Vehicle Cockpit Control Panel'}
        className="fixed top-[68px] right-4 z-20 w-[276px] bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc] whitespace-nowrap shrink-0">
            <Gauge className="w-3.5 h-3.5 text-amber-400" />
            <span>{state.panelTitle ?? 'Cockpit Control'}</span>
          </div>
          <span
            data-testid="ctrl-category-badge"
            className="text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-400/30 px-2 py-0.5 rounded whitespace-nowrap"
          >
            {state.controlCategory}
          </span>
        </div>

        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2.5 py-2 mb-2">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-[10px] text-[#7b879d] uppercase tracking-wider truncate">
              {state.controlName}
            </span>
            <span
              className="w-2 h-2 rounded-full shrink-0 border border-white/20"
              style={{
                backgroundColor: state.ledActive ? state.ledColorHex : '#2a3242',
                boxShadow: state.ledActive ? `0 0 8px ${state.ledColorHex}` : 'none',
              }}
              aria-hidden="true"
            />
          </div>
          <div
            data-testid="ctrl-active-readout"
            className="text-sm font-bold font-mono tracking-wide text-[#f3f6fb] truncate"
          >
            {state.activeReadout}
          </div>
          <div
            data-testid="ctrl-status-line"
            className="text-[10px] text-[#8d99b0] mt-0.5 truncate"
            title={state.statusLine}
          >
            {state.statusLine}
          </div>
        </div>

        <div className={`grid ${colClass} gap-1.5`}>
          {state.actions.map((act) => (
            <button
              key={act.id}
              type="button"
              data-testid={`ctrl-act-${act.id}`}
              onClick={() => onDispatch(`ctrl_${act.id}`)}
              className={`text-[11px] font-medium px-2 py-1.5 rounded border transition-colors cursor-pointer truncate ${buttonStyleFor(act.active, act.accent)}`}
            >
              {act.label}
            </button>
          ))}
        </div>
      </aside>
    );
  }

  if (state.kind === 'seating_pose') {
    return (
      <aside
        aria-label="Seating & Ergonomics Panel"
        className="fixed top-[68px] right-4 z-20 w-[268px] bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc] whitespace-nowrap shrink-0">
            <Armchair className="w-3.5 h-3.5 text-amber-400" />
            <span>Seating Rig</span>
          </div>
          <span
            data-testid="seat-capacity-badge"
            className="text-[10px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded whitespace-nowrap"
          >
            {state.seatCount} VRM {state.seatCount === 1 ? 'Seat' : 'Seats'}
          </span>
        </div>

        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2.5 py-2 mb-2">
          <div className="text-[10px] text-[#7b879d] uppercase tracking-wider mb-0.5">{state.seatName}</div>
          <div data-testid="seat-pose-summary" className="text-xs font-semibold text-[#f1f5fb]">
            {state.poseSummary}
          </div>
        </div>

        {state.articulation !== 'static' && (
          <div className="grid grid-cols-2 gap-1.5">
            {state.articulation === 'recliner' && (
              <button
                type="button"
                onClick={() => onDispatch('seat_toggle_recline')}
                className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-200 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>{state.recline01 > 0.5 ? 'Return Upright' : 'Recline Zero-G'}</span>
              </button>
            )}

            {state.articulation === 'office_ergo' && (
              <>
                <button
                  type="button"
                  onClick={() => onDispatch('seat_toggle_recline')}
                  className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-200 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{state.recline01 > 0.5 ? 'Upright' : 'Recline'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDispatch('seat_toggle_height')}
                  className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 text-sky-200 transition-colors cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>{state.height01 > 0.5 ? 'Lower Seat' : 'Raise Seat'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDispatch('seat_spin_swivel')}
                  className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 transition-colors cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Spin 45°</span>
                </button>
              </>
            )}

            {state.articulation === 'futon' && (
              <button
                type="button"
                onClick={() => onDispatch('seat_toggle_bed_mode')}
                className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-200 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>{state.bedMode01 > 0.5 ? 'Raise Sofa' : 'Fold Flat Bed'}</span>
              </button>
            )}

            {state.articulation === 'swivel_stool' && (
              <>
                <button
                  type="button"
                  onClick={() => onDispatch('seat_spin_swivel')}
                  className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 transition-colors cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Spin 45°</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDispatch('seat_toggle_height')}
                  className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 text-sky-200 transition-colors cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>Height</span>
                </button>
              </>
            )}

            {state.articulation === 'rocker' && (
              <button
                type="button"
                onClick={() => onDispatch('seat_toggle_rock')}
                className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-200 transition-colors cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                <span>Rock Chair</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onDispatch('seat_reset_pose')}
              className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </aside>
    );
  }

  if (state.kind === 'table_rig') {
    const actionLabel =
      state.articulation === 'standing_desk'
        ? state.action01 >= 0.5
          ? 'Lower to Sit (74cm)'
          : 'Raise to Stand (118cm)'
        : state.articulation === 'patio_umbrella'
          ? state.action01 >= 0.5
            ? 'Close Canopy'
            : 'Open Umbrella'
          : state.articulation === 'extend_leaf'
            ? state.action01 >= 0.45
              ? 'Stow Extension Leaf'
              : 'Insert Dining Leaf'
            : state.articulation === 'nesting_spread'
              ? state.action01 >= 0.45
                ? 'Nest Together'
                : 'Spread Duo Apart'
              : state.articulation === 'folding_legs'
                ? state.action01 >= 0.5
                  ? 'Deploy Table'
                  : 'Fold Legs Flat'
                : null;

    return (
      <aside
        aria-label="Table Surface & Articulation Panel"
        className="fixed top-[68px] right-4 z-20 w-[268px] bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc] whitespace-nowrap shrink-0">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>Table Rig</span>
          </div>
          <span
            data-testid="table-env-badge"
            className={`text-[10px] font-semibold px-2 py-0.5 rounded whitespace-nowrap border ${
              state.environment === 'Outdoor'
                ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                : 'text-sky-300 bg-sky-500/10 border-sky-500/30'
            }`}
          >
            {state.seatCount > 0 ? `${state.environment} · ${state.seatCount} Seats` : state.environment}
          </span>
        </div>

        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2.5 py-2 mb-2">
          <div className="text-[10px] text-[#7b879d] uppercase tracking-wider mb-0.5">{state.tableName}</div>
          <div data-testid="table-pose-summary" className="text-xs font-semibold text-[#f1f5fb]">
            {state.poseSummary}
          </div>
        </div>

        {actionLabel && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onDispatch('table_toggle_action')}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium px-2.5 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-200 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>{actionLabel}</span>
            </button>
          </div>
        )}
      </aside>
    );
  }

  if (state.kind === 'vegetable_growth') {
    const pct = Math.round(state.growthStage01 * 100);
    const stages = [
      { label: state.isFungi ? 'Pins' : 'Seedling', value: '0.08' },
      { label: state.isFungi ? 'Buttons' : 'Sprout', value: '0.38' },
      { label: state.isFungi ? 'Flush' : 'Bloom', value: '0.68' },
      { label: 'Harvest', value: '1.00' },
    ];
    const cutawayOn = state.soilCutaway >= 0.35;

    return (
      <aside
        aria-label="Living Crop Growth Panel"
        className="fixed top-[68px] right-4 z-20 w-[280px] bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc] whitespace-nowrap shrink-0">
            <Sprout className="w-3.5 h-3.5 text-emerald-400" />
            <span>Lifecycle</span>
          </div>
          <span className="text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-400/30 px-2 py-0.5 rounded truncate max-w-[160px]">
            {state.habitatLabel}
          </span>
        </div>

        {/* Stage & Days-to-Harvest Progress */}
        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2.5 py-2 mb-2">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span data-testid="veg-stage-label" className="font-semibold text-emerald-300">
              {state.stageName}
            </span>
            <span className="font-mono text-[10px] text-[#9aa4b8]">
              Day {state.estimatedDay}/{state.daysToHarvest} · {pct}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-[#181e29] rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-lime-400 via-emerald-400 to-amber-400 transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* 4 Instant Stage Jump Buttons */}
        <div className="grid grid-cols-4 gap-1 mb-2">
          {stages.map((st) => {
            const target = Number(st.value);
            const active = Math.abs(state.growthStage01 - target) < 0.14;
            return (
              <button
                key={st.label}
                type="button"
                onClick={() => onDispatch('set_growth_stage', st.value)}
                className={`py-1 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                    : 'bg-[#171c26] border-[#283142] text-[#a7b2c6] hover:text-white hover:border-[#414f69]'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        {/* Time-Lapse Grow & Underground Soil Cutaway Toggle */}
        <div className={`grid gap-1.5 mb-2.5 ${state.isUnderground ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <button
            type="button"
            onClick={() => onDispatch('toggle_grow_timelapse')}
            className={`inline-flex items-center justify-center gap-1.5 text-[11px] font-medium px-2 py-1.5 rounded border transition-colors cursor-pointer ${
              isGrowTimelapseRunning
                ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                : 'bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-500/40 text-emerald-300'
            }`}
          >
            {isGrowTimelapseRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isGrowTimelapseRunning ? 'Pause Grow' : 'Grow 0→100%'}</span>
          </button>

          {state.isUnderground && (
            <button
              type="button"
              onClick={() => onDispatch('toggle_soil_cutaway')}
              className={`inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded border transition-colors cursor-pointer ${
                cutawayOn
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-[#1a202c] hover:bg-[#232b3b] border-[#313b50] text-[#d5dce8]'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>{cutawayOn ? 'Full Mound' : 'Cutaway'}</span>
            </button>
          )}
        </div>

        {/* Gatherable Harvest & Food Basket Controls */}
        <div className="pt-2 border-t border-[#232b3a]">
          <div className="grid grid-cols-3 gap-1.5 mb-2 text-center">
            <div className="bg-[#0b0e14] border border-[#232b3a] rounded py-1 px-1">
              <div className="text-[10px] text-[#7b879d]">Ready</div>
              <div data-testid="veg-ready-count" className="text-sm font-bold font-mono text-amber-300">
                {state.readyCount}
              </div>
            </div>
            <div className="bg-[#0b0e14] border border-emerald-500/30 rounded py-1 px-1">
              <div className="text-[10px] text-emerald-300/80">Food Bag</div>
              <div data-testid="veg-gathered-count" className="text-sm font-bold font-mono text-emerald-400">
                {state.gatheredCount}
              </div>
            </div>
            <div className="bg-[#0b0e14] border border-[#232b3a] rounded py-1 px-1">
              <div className="text-[10px] text-[#7b879d]">Eaten</div>
              <div data-testid="veg-eaten-count" className="text-sm font-bold font-mono text-[#eceef2]">
                {state.eatenCount}
              </div>
            </div>
          </div>

          <div className="mb-1.5">
            <div className="flex items-center justify-between text-[10px] text-[#9ba6bc] mb-1">
              <span data-testid="veg-kcal-label">Food Energy ({state.totalKcal} kcal)</span>
              <span>+{state.kcalPerUnit} kcal/ea</span>
            </div>
            <div className="w-full h-1.5 bg-[#0b0e14] rounded-full overflow-hidden border border-[#242c3c]">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all duration-300"
                style={{ width: `${Math.round(Math.min(1, Math.max(0, state.hungerMeter01)) * 100)}%` }}
              />
            </div>
          </div>

          <div className="text-[10px] text-[#8d99b0] mb-2 truncate" title={state.lastEvent}>
            {state.lastEvent}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={!state.canHarvest}
              onClick={() => onDispatch('harvest_crop')}
              className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-1.5 py-1.5 rounded bg-emerald-600/25 hover:bg-emerald-600/40 disabled:opacity-40 border border-emerald-500/50 text-emerald-200 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Gather</span>
            </button>
            <button
              type="button"
              disabled={state.gatheredCount === 0}
              onClick={() => onDispatch('eat_veg')}
              className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-1.5 py-1.5 rounded bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-40 border border-rose-400/45 text-rose-200 transition-colors cursor-pointer"
            >
              <Utensils className="w-3 h-3" />
              <span>Eat</span>
            </button>
            <button
              type="button"
              onClick={() => onDispatch('regrow_crop')}
              className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-1.5 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Regrow</span>
            </button>
          </div>
        </div>
      </aside>
    );
  }

  if (state.kind === 'calculator') {
    const isSci = state.archetype === 'scientific';
    const isPrint = state.archetype === 'printing';
    const press = (key: string) => onDispatch('press_key', key);

    const sciRow = ['sin', 'cos', 'tan', 'log', 'π'];
    const sciRow2 = ['x²', '√', '1/x', 'M+', 'MR'];
    const mainRows: string[][] = [
      ['AC', 'CE', 'BKSP', '%', '÷'],
      ['7', '8', '9', '±', '×'],
      ['4', '5', '6', '√', '-'],
      ['1', '2', '3', 'M+', '+'],
      ['0', '00', '.', 'MR', '='],
    ];

    const keyLabel = (k: string) => (k === 'BKSP' ? '⌫' : k);
    const keyStyle = (k: string) => {
      if (k === '=') return 'bg-teal-600/35 hover:bg-teal-500/50 border-teal-400/50 text-teal-100 font-bold';
      if (k === 'AC' || k === 'CE') return 'bg-orange-500/25 hover:bg-orange-500/40 border-orange-400/40 text-orange-200 font-semibold';
      if (k === '+' || k === '-' || k === '×' || k === '÷') return 'bg-[#253044] hover:bg-[#31405a] border-[#3a4a66] text-sky-200 font-semibold';
      if (/^[0-9]$/.test(k) || k === '00' || k === '.') return 'bg-[#1b2230] hover:bg-[#263042] border-[#2e394e] text-[#f3f6fb] font-semibold';
      return 'bg-[#151b26] hover:bg-[#20293a] border-[#263145] text-[#9fb0c8] text-[10px]';
    };

    return (
      <aside
        aria-label="Interactive Calculator Keypad HUD"
        data-testid="calculator-hud-panel"
        className="fixed top-[68px] right-4 z-20 w-[274px] bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc]">
            <Calculator className="w-3.5 h-3.5 text-teal-400" />
            <span>Live Calculator</span>
          </div>
          <div className="flex items-center gap-1">
            {state.memory !== 0 && (
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300">
                M
              </span>
            )}
            <button
              type="button"
              onClick={() => onDispatch('toggle_deg')}
              className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 cursor-pointer"
              title="Toggle Degrees / Radians"
            >
              {state.degMode ? 'DEG' : 'RAD'}
            </button>
          </div>
        </div>

        {/* Live LCD / VFD Display Mirror */}
        <div
          className={`rounded border px-2.5 py-2 mb-2 font-mono ${
            isPrint
              ? 'bg-[#071815] border-teal-500/40 text-[#45f7cf]'
              : 'bg-[#0b0e14] border-[#232b3a] text-[#e2f5ea]'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] opacity-70 mb-0.5 min-h-[14px]">
            <span className="truncate">{state.expressionLine || state.modelName}</span>
          </div>
          <div
            data-testid="calculator-display-value"
            className={`text-xl font-bold tracking-wider text-right truncate ${
              state.error ? 'text-rose-400' : ''
            }`}
          >
            {state.display}
          </div>
        </div>

        {/* Scientific Row (always available on Scientific, compact bonus row on others) */}
        {isSci && (
          <div className="space-y-1 mb-1.5">
            <div className="grid grid-cols-5 gap-1">
              {sciRow.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => press(k)}
                  className={`py-1 rounded border text-[10px] font-mono transition-colors cursor-pointer ${keyStyle(k)}`}
                >
                  {k}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-1">
              {sciRow2.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => press(k)}
                  className={`py-1 rounded border text-[10px] font-mono transition-colors cursor-pointer ${keyStyle(k)}`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Primary 5×5 Tactile Keypad */}
        <div className="space-y-1 mb-2">
          {mainRows.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-5 gap-1">
              {row.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => press(k)}
                  className={`py-1.5 rounded border text-[11px] font-mono transition-colors cursor-pointer ${keyStyle(k)}`}
                >
                  {keyLabel(k)}
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* Live Calculation Tape (last 3 entries) */}
        <div className="bg-[#0b0e14] border border-[#222a39] rounded px-2 py-1.5 font-mono text-[10px] text-[#98a6bd]">
          <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-[#6e7b93] mb-0.5">
            <span>{isPrint ? 'Paper Tape Roll' : 'History Tape'}</span>
            <button
              type="button"
              onClick={() => press('MC')}
              className="hover:text-white cursor-pointer"
            >
              MC
            </button>
          </div>
          {state.tapeLines.slice(-3).map((line, i) => (
            <div key={i} className="text-right truncate text-[#cbd5e1]">
              {line}
            </div>
          ))}
        </div>

        <div className="mt-1.5 text-[10px] text-[#737f96] text-center">
          Click 3D keys directly or type 0-9 + - * / Enter
        </div>
      </aside>
    );
  }

  if (state.kind === 'keypad_lock') {
    const statusColor =
      state.status === 'UNLOCKED'
        ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10'
        : state.status === 'LOCKOUT'
          ? 'text-rose-400 border-rose-500/40 bg-rose-500/10'
          : state.status === 'PROGRAMMING'
            ? 'text-sky-300 border-sky-400/40 bg-sky-500/10'
            : 'text-amber-300 border-amber-400/40 bg-amber-500/10';

    const StatusIcon =
      state.status === 'UNLOCKED' ? LockOpen : state.status === 'LOCKOUT' ? ShieldAlert : state.status === 'PROGRAMMING' ? KeyRound : Lock;

    const handleSavePin = () => {
      const cleaned = customPinInput.replace(/\D/g, '').slice(0, 8);
      if (cleaned.length < 4) return;
      onDispatch('set_pin', cleaned);
      setCustomPinInput('');
    };

    return (
      <aside
        aria-label="Keypad Lock Logic Panel"
        className="fixed top-[68px] right-4 z-20 w-[264px] bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc]">
            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
            <span>Lock Logic</span>
          </div>
          <span
            data-testid="keypad-status-badge"
            className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${statusColor}`}
          >
            <StatusIcon className="w-3 h-3" />
            {state.status === 'LOCKOUT'
              ? `LOCKOUT ${Math.ceil(state.lockoutRemainingSec)}s`
              : state.status === 'UNLOCKED' && state.autoRelockRemainingSec > 0
                ? `OPEN ${Math.ceil(state.autoRelockRemainingSec)}s`
                : state.status}
          </span>
        </div>

        {/* Live LCD / OLED Readout Mirror */}
        <div className="bg-[#0b0e14] border border-[#232b3a] rounded px-2.5 py-2 mb-2 font-mono">
          <div className="flex items-center justify-between text-[10px] text-[#7b879d] mb-0.5">
            <span>{state.message}</span>
            <span>
              {state.attemptsRemaining}/{state.maxAttempts} tries
            </span>
          </div>
          <div
            data-testid="keypad-entered-display"
            className="text-base tracking-[0.28em] font-bold text-[#f3f6fb] text-center py-0.5"
          >
            {state.enteredDisplay || '— — — —'}
          </div>
        </div>

        {/* Active PIN hint + quick keypad actions */}
        <div className="flex items-center justify-between text-[11px] text-[#9ba6bc] mb-2">
          <button
            type="button"
            onClick={() => setShowPinHint((v) => !v)}
            className="hover:text-white transition-colors cursor-pointer"
          >
            PIN: <span className="font-mono font-semibold text-amber-300">{showPinHint ? state.targetPin : '••••'}</span>
          </button>
          <span className="text-[10px] text-[#737f96]">Click 3D keys or type 0-9</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            onClick={() => onDispatch('demo_unlock')}
            className="text-[11px] font-medium px-2 py-1.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 transition-colors cursor-pointer"
          >
            Enter PIN ({state.targetPin})
          </button>
          <button
            type="button"
            onClick={() => onDispatch(state.status === 'UNLOCKED' ? 'lock_now' : 'press_key', state.status === 'UNLOCKED' ? undefined : '*')}
            className="text-[11px] font-medium px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] transition-colors cursor-pointer"
          >
            {state.status === 'UNLOCKED' ? 'Lock Bolt (#)' : 'Clear (*)'}
          </button>
        </div>

        {/* Custom PIN setter */}
        <div className="flex items-center gap-1.5 pt-2 border-t border-[#222938]">
          <input
            type="text"
            inputMode="numeric"
            maxLength={8}
            value={customPinInput}
            onChange={(e) => setCustomPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSavePin();
            }}
            placeholder="New 4-8 digit PIN"
            aria-label="Custom Lock PIN"
            className="flex-1 min-w-0 bg-[#0d1017] border border-[#2a3345] rounded px-2 py-1 text-[11px] font-mono text-white placeholder-[#636f85] focus:outline-none focus:border-amber-400"
          />
          <button
            type="button"
            disabled={customPinInput.length < 4}
            onClick={handleSavePin}
            className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 disabled:opacity-40 border border-amber-400/40 text-amber-300 transition-colors cursor-pointer"
          >
            <Check className="w-3 h-3" />
            Set
          </button>
        </div>
      </aside>
    );
  }

  // EXPRESS TRAIN & LOCOMOTIVE ENGINEER CAB HUD
  if (state.kind === 'train_ops') {
    const mph = Math.round(Math.abs(state.speedKmh) * 0.621371);
    const speedAbs = Math.abs(state.speedKmh);
    const modeColor =
      state.archetype === 'bullet_shinkansen'
        ? 'text-teal-300 border-teal-500/35 bg-teal-500/10'
        : state.archetype === 'diesel_freight'
          ? 'text-amber-300 border-amber-500/35 bg-amber-500/10'
          : 'text-orange-300 border-orange-500/35 bg-orange-500/10';
    const hornLabel =
      state.archetype === 'steam_pacific'
        ? 'Whistle'
        : state.archetype === 'bullet_shinkansen'
          ? 'Aero Horn'
          : 'K5LA Horn';

    return (
      <aside
        aria-label="Train Engineer Cab Controls"
        data-testid="train-engineer-hud"
        className="fixed top-[68px] right-4 z-20 w-[296px] bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc]">
            <TrainFront className="w-3.5 h-3.5 text-amber-400" />
            <span>Train Cab</span>
          </div>
          <span className={`text-[10px] font-semibold border px-1.5 py-0.5 rounded font-mono ${modeColor}`}>
            {state.designation}
          </span>
        </div>

        {/* Speedometer, Traction & Westinghouse Brake Pipe */}
        <div className="grid grid-cols-3 gap-1.5 mb-2 text-center">
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded py-1.5 px-1">
            <div className="text-[9px] uppercase tracking-wider text-[#7b879d]">Speed</div>
            <div data-testid="train-speed-kmh" className="text-sm font-bold font-mono tabular-nums text-[#eceef2]">
              {speedAbs.toFixed(0)} <span className="text-[9px] font-normal text-[#7b879d]">km/h</span>
            </div>
            <div className="text-[9px] font-mono tabular-nums text-[#6d7a92]">{mph} mph</div>
          </div>
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded py-1.5 px-1">
            <div className="text-[9px] uppercase tracking-wider text-[#7b879d]">Traction</div>
            <div className="text-sm font-bold font-mono tabular-nums text-amber-300">
              {state.tractiveEffortKn.toFixed(0)} <span className="text-[9px] font-normal text-[#7b879d]">kN</span>
            </div>
            <div className="text-[9px] font-mono tabular-nums text-[#6d7a92]">Notch {state.throttleNotch}/8</div>
          </div>
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded py-1.5 px-1">
            <div className="text-[9px] uppercase tracking-wider text-[#7b879d]">Brake Pipe</div>
            <div
              className={`text-sm font-bold font-mono tabular-nums ${
                state.brakeMode === 'emergency'
                  ? 'text-rose-400'
                  : state.brakeMode === 'service'
                    ? 'text-amber-300'
                    : 'text-emerald-400'
              }`}
            >
              {state.brakePipePsi} <span className="text-[9px] font-normal text-[#7b879d]">PSI</span>
            </div>
            <div className="text-[9px] font-mono uppercase text-[#6d7a92]">{state.brakeMode}</div>
          </div>
        </div>

        {/* Mode-Specific Propulsion Telemetry Strip */}
        <div className="flex items-center justify-between text-[10px] bg-[#0b0e14] border border-[#232b3a] rounded px-2 py-1.5 mb-2 font-mono tabular-nums">
          <span className="text-[#8d99b0] truncate">{state.propulsionLabel}</span>
          {state.archetype === 'steam_pacific' ? (
            <span className="text-orange-300 shrink-0">{state.boilerPsi} PSI · H2O {state.boilerWaterPct}%</span>
          ) : state.archetype === 'bullet_shinkansen' ? (
            <span className={state.catenaryKv > 0 ? 'text-teal-300 shrink-0' : 'text-rose-400 shrink-0'}>
              {state.catenaryKv.toFixed(1)} kV AC
            </span>
          ) : (
            <span className="text-amber-300 shrink-0">{state.dieselRpm} RPM</span>
          )}
        </div>

        {/* Throttle Notch & Reverser Row */}
        <div className="grid grid-cols-5 gap-1 mb-1.5">
          <button
            type="button"
            onClick={() => onDispatch('throttle_down')}
            className="text-[11px] font-semibold py-1.5 rounded bg-[#1d2330] hover:bg-[#273044] border border-[#313b50] text-[#dce2ee] cursor-pointer"
          >
            Notch -
          </button>
          <button
            type="button"
            onClick={() => onDispatch('throttle_up')}
            className="text-[11px] font-semibold py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-200 cursor-pointer"
          >
            Notch +
          </button>
          {(['FWD', 'NEU', 'REV'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => onDispatch(`reverser_${dir.toLowerCase()}`)}
              className={`text-[10px] font-mono font-semibold py-1.5 rounded border cursor-pointer ${
                state.reverser === dir
                  ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                  : 'bg-[#171c27] hover:bg-[#222938] border-[#2a3345] text-[#8d99b0]'
              }`}
            >
              {dir}
            </button>
          ))}
        </div>

        {/* Westinghouse Air Brake Controls */}
        <div className="grid grid-cols-3 gap-1 mb-2">
          <button
            type="button"
            onClick={() => onDispatch('brake_release')}
            className={`text-[10px] font-semibold py-1 rounded border cursor-pointer ${
              state.brakeMode === 'release'
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-[#171c27] hover:bg-[#222938] border-[#2a3345] text-[#9ba6bc]'
            }`}
          >
            Release
          </button>
          <button
            type="button"
            onClick={() => onDispatch('brake_service')}
            className={`text-[10px] font-semibold py-1 rounded border cursor-pointer ${
              state.brakeMode === 'service'
                ? 'bg-amber-500/25 border-amber-400/55 text-amber-200'
                : 'bg-[#171c27] hover:bg-[#222938] border-[#2a3345] text-[#9ba6bc]'
            }`}
          >
            Service
          </button>
          <button
            type="button"
            onClick={() => onDispatch('brake_emergency')}
            className={`text-[10px] font-semibold py-1 rounded border cursor-pointer ${
              state.brakeMode === 'emergency'
                ? 'bg-rose-600/35 border-rose-400/70 text-rose-200'
                : 'bg-rose-950/35 hover:bg-rose-900/45 border-rose-500/35 text-rose-300'
            }`}
          >
            EMERG
          </button>
        </div>

        {/* Horn, Doors, Mode Action, Cutaway & Lights */}
        <div className="grid grid-cols-2 gap-1.5 mb-2">
          <button
            type="button"
            onClick={() => onDispatch('blow_horn')}
            className={`inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded border transition-colors cursor-pointer ${
              state.hornActive
                ? 'bg-amber-500/35 border-amber-300 text-amber-100'
                : 'bg-amber-500/15 hover:bg-amber-500/30 border-amber-400/40 text-amber-200'
            }`}
          >
            <Volume2 className="w-3 h-3" />
            {hornLabel}
          </button>
          <button
            type="button"
            onClick={() => onDispatch('toggle_doors')}
            className={`inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded border transition-colors cursor-pointer ${
              state.doorsOpen
                ? 'bg-teal-500/25 border-teal-400/55 text-teal-200'
                : 'bg-[#1d2330] hover:bg-[#273044] border-[#313b50] text-[#dce2ee]'
            }`}
          >
            <DoorOpen className="w-3 h-3" />
            {state.doorsOpen ? 'Close Doors' : 'Open Doors'}
          </button>
          {state.archetype === 'steam_pacific' ? (
            <button
              type="button"
              onClick={() => onDispatch('stoke_firebox')}
              className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-orange-500/20 hover:bg-orange-500/35 border border-orange-400/45 text-orange-200 transition-colors cursor-pointer"
            >
              <Flame className="w-3 h-3" />
              Stoke Firebox
            </button>
          ) : state.archetype === 'bullet_shinkansen' ? (
            <button
              type="button"
              onClick={() => onDispatch('toggle_pantograph')}
              className={`inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded border transition-colors cursor-pointer ${
                state.pantographRaised
                  ? 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                  : 'bg-[#1d2330] hover:bg-[#273044] border-[#313b50] text-[#dce2ee]'
              }`}
            >
              <Zap className="w-3 h-3" />
              {state.pantographRaised ? 'Lower Panto' : 'Raise Panto'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onDispatch('ring_bell')}
              className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#273044] border border-[#313b50] text-[#dce2ee] transition-colors cursor-pointer"
            >
              <Gauge className="w-3 h-3" />
              Crossing Bell
            </button>
          )}
          <button
            type="button"
            onClick={() => onDispatch('toggle_cutaway')}
            className={`inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded border transition-colors cursor-pointer ${
              state.cutawayOpen
                ? 'bg-sky-500/25 border-sky-400/55 text-sky-200'
                : 'bg-[#1d2330] hover:bg-[#273044] border-[#313b50] text-[#dce2ee]'
            }`}
          >
            <Layers className="w-3 h-3" />
            {state.cutawayOpen ? 'Close Roof' : 'Cutaway'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] text-[#8d99b0] pt-1 border-t border-[#232b3a]">
          <span className="truncate">{state.lastEvent}</span>
          <span className="font-mono tabular-nums text-[#6d7a92] shrink-0">{state.trackGaugeMm}mm</span>
        </div>
      </aside>
    );
  }

  // APPLE TREE HARVEST & FOOD BASKET HUD
  return (
    <aside
      aria-label="Orchard Apple Harvest Panel"
      className="fixed top-[68px] right-4 z-20 w-[264px] bg-[#131720]/95 border border-[#2a3242] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9ba6bc]">
          <Apple className="w-3.5 h-3.5 text-rose-400" />
          <span>Orchard Harvest</span>
        </div>
        <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded">
          {state.varietyLabel}
        </span>
      </div>

      {/* Live Fruit & Food Inventory Counters */}
      <div className="grid grid-cols-3 gap-1.5 mb-2 text-center">
        <div className="bg-[#0b0e14] border border-[#232b3a] rounded py-1.5 px-1">
          <div className="text-[10px] text-[#7b879d]">On Tree</div>
          <div data-testid="apple-attached-count" className="text-sm font-bold font-mono text-[#eceef2]">
            {state.attachedCount}
          </div>
        </div>
        <div className="bg-[#0b0e14] border border-[#232b3a] rounded py-1.5 px-1">
          <div className="text-[10px] text-[#7b879d]">Fallen</div>
          <div data-testid="apple-grounded-count" className="text-sm font-bold font-mono text-amber-300">
            {state.groundedCount + state.fallingCount}
          </div>
        </div>
        <div className="bg-[#0b0e14] border border-emerald-500/30 rounded py-1.5 px-1">
          <div className="text-[10px] text-emerald-300/80">Food Bag</div>
          <div data-testid="apple-collected-count" className="text-sm font-bold font-mono text-emerald-400">
            {state.collectedCount}
          </div>
        </div>
      </div>

      {/* Food Energy / Stamina Bar */}
      <div className="mb-2">
        <div className="flex items-center justify-between text-[10px] text-[#9ba6bc] mb-1">
          <span>Food Energy ({state.totalKcal} kcal)</span>
          <span>Eaten: {state.eatenCount}</span>
        </div>
        <div className="w-full h-1.5 bg-[#0b0e14] rounded-full overflow-hidden border border-[#242c3c]">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all duration-300"
            style={{ width: `${Math.round(Math.min(1, Math.max(0, state.hungerMeter01)) * 100)}%` }}
          />
        </div>
      </div>

      <div className="text-[10px] text-[#8d99b0] mb-2 truncate">{state.lastEvent}</div>

      {/* Interactive Harvest & Eat Actions */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onDispatch('shake_tree')}
          className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-300 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3 h-3" />
          Shake Tree
        </button>
        <button
          type="button"
          disabled={state.groundedCount + state.fallingCount === 0}
          onClick={() => onDispatch('collect_all')}
          className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 disabled:opacity-40 border border-emerald-500/40 text-emerald-300 transition-colors cursor-pointer"
        >
          <Apple className="w-3 h-3" />
          Collect ({state.groundedCount + state.fallingCount})
        </button>
        <button
          type="button"
          disabled={state.collectedCount === 0}
          onClick={() => onDispatch('eat_apple')}
          className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-40 border border-rose-400/40 text-rose-300 transition-colors cursor-pointer"
        >
          <Utensils className="w-3 h-3" />
          Eat Food
        </button>
        <button
          type="button"
          onClick={() => onDispatch('regrow_apples')}
          className="inline-flex items-center justify-center gap-1 text-[11px] font-medium px-2 py-1.5 rounded bg-[#1d2330] hover:bg-[#262e3f] border border-[#313b50] text-[#dce2ee] transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          Regrow
        </button>
      </div>
    </aside>
  );
}
