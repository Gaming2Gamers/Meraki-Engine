import { Clock, Crosshair, RotateCw, X } from 'lucide-react';
import {
  AssetLifespanProfile,
  matchSubPartLifespan,
} from '../config/consumableLifespans';
import {
  formatKinematicConstraintSummary,
  formatPartSocketSpecSummary,
  matchSocketsForSubPart,
} from '../config/inspectorTidbits';
import {
  PizzaIngredientFocusId,
  resolvePizzaIngredientFromPartId,
} from '../customAssets/food/pizzaMath';
import { InteractivePartMetadata } from '../export/elysiumSchema';
import type { PizzaProcessOverlaySnapshot } from '../families/types';
import type { PartSocket, VrmAnchor } from '../types/recipe';
import { PizzaMacronutrientChart } from './PizzaMacronutrientChart';

interface PartTeachingCalloutProps {
  part: InteractivePartMetadata | null;
  lifespanProfile?: AssetLifespanProfile;
  partSockets?: PartSocket[];
  vrmAnchors?: VrmAnchor[];
  pizzaState?: PizzaProcessOverlaySnapshot | null;
  dockCollapsed?: boolean;
  shiftRightForLibrary?: boolean;
  onClose: () => void;
  onActuateJoint?: (actionId: string) => void;
  onDispatchInteractive?: (action: string, payload?: string) => void;
}

function formatJointRange(part: InteractivePartMetadata): string | null {
  const j = part.joint;
  if (!j || j.kind === 'static') return null;
  if (j.kind === 'hinge' || j.kind === 'twist' || j.kind === 'latch') {
    const minDeg = Math.round((j.minLimit * 180) / Math.PI);
    const maxDeg = Math.round((j.maxLimit * 180) / Math.PI);
    return `${j.kind} ${minDeg}° to ${maxDeg}°`;
  }
  const minCm = (j.minLimit * 100).toFixed(1);
  const maxCm = (j.maxLimit * 100).toFixed(1);
  return `${j.kind} ${minCm} to ${maxCm} cm`;
}

/**
 * Compact floating Engineering & Procedural Teaching Callout card.
 * Opens when clicking any 3D sub-part in the viewport (Cutaway, Explode, or Beauty mode),
 * keeping the central 3D model unobstructed and avoiding backdrop-filter over WebGL.
 */
export function PartTeachingCallout({
  part,
  lifespanProfile,
  partSockets = [],
  vrmAnchors = [],
  pizzaState = null,
  dockCollapsed = false,
  shiftRightForLibrary = false,
  onClose,
  onActuateJoint,
  onDispatchInteractive,
}: PartTeachingCalloutProps) {
  if (!part) return null;

  const dims = part.dimensionsCm ?? [4.0, 4.0, 4.0];
  const dimsIn = dims.map((cm) => (cm / 2.54).toFixed(1));
  const estVolCm3 = Math.max(1, Math.round(dims[0] * dims[1] * dims[2] * 0.62));
  const jointRange = formatJointRange(part);
  const matchedLifespan = lifespanProfile
    ? matchSubPartLifespan(lifespanProfile, part.label, part.partId)
    : null;
  const { matchedPartSockets, matchedVrmAnchors } = matchSocketsForSubPart(
    part.label,
    part.partId,
    partSockets,
    vrmAnchors,
  );
  const inspectedPizzaFocus: PizzaIngredientFocusId | null = pizzaState
    ? resolvePizzaIngredientFromPartId(part.partId) ?? pizzaState.macroFocusId
    : null;

  return (
    <aside
      aria-label="3D Sub-Part Engineering & Procedural Teaching Callout"
      data-testid="part-teaching-callout"
      className={`fixed top-[62px] ${
        shiftRightForLibrary ? 'left-[370px]' : 'left-4'
      } z-20 w-[332px] ${
        dockCollapsed ? 'max-h-[calc(100vh-124px)]' : 'max-h-[calc(100vh-368px)]'
      } overflow-y-auto forge-scroll bg-[#12161f]/95 border border-[#2a3345] rounded-lg shadow-2xl p-3 text-[#eceef2] select-none`}
    >
      {/* Header: Clean Title + Unboxed Metadata + Dismiss */}
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#222a3a]">
        <div className="min-w-0">
          <div className="text-[11px] text-[#94a0b8] flex flex-wrap items-center gap-1.5">
            <span>Sub-Part Inspector</span>
            {part.triangleCount !== undefined && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#c4cee0]">
                  {part.triangleCount.toLocaleString()} tris
                </span>
              </>
            )}
            {jointRange && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#e59a38]">{jointRange}</span>
              </>
            )}
          </div>
          <h3
            data-testid="part-callout-title"
            className="text-xs font-semibold text-[#f5f7fb] leading-snug mt-0.5"
          >
            {part.label}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss part callout"
          data-testid="part-callout-close"
          className="p-1 rounded text-[#8d97aa] hover:text-white hover:bg-[#1e2534] transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Role & Real-World Dimensions / Material Specs */}
      <div className="py-2 space-y-1.5 border-b border-[#222a3a]">
        <p className="text-[11px] text-[#c7d0e0] leading-snug">{part.roleSummary}</p>
        <div className="text-[11px] text-[#9aa5ba] space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span>Dimensions</span>
            <span
              data-testid="part-callout-dimensions"
              className="font-mono tabular-nums text-[#edf1f8]"
            >
              {dims[0].toFixed(1)} × {dims[1].toFixed(1)} × {dims[2].toFixed(1)} cm
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[#8390a6]">
            <span>
              {dimsIn[0]}″ × {dimsIn[1]}″ × {dimsIn[2]}″
            </span>
            <span>~{estVolCm3.toLocaleString()} cm³ vol</span>
          </div>
          <div className="text-[10.5px] text-[#aeb8cc] leading-snug pt-0.5">
            {part.materialSpec} <span aria-hidden="true">·</span> {part.loadOrRatingSpec}
          </div>
        </div>
      </div>

      {/* Dynamic D3 Ingredient Macronutrient & Sodium Breakdown (when inspecting Farm-to-Zaa ingredients) */}
      {pizzaState && inspectedPizzaFocus && (
        <div className="py-2 border-b border-[#222a3a]">
          <PizzaMacronutrientChart
            simState={{
              stage: pizzaState.stageId,
              tomatoCultivarId: pizzaState.tomatoCultivarId,
              saucePrepId: pizzaState.saucePrepId,
              cowBreedId: pizzaState.cowBreedId,
              mozzarellaStyle: pizzaState.mozzarellaStyle,
              toppingStyleId: pizzaState.toppingStyleId,
              sizeInches: pizzaState.sizeInches,
              bakeProgress01: pizzaState.bakeProgress01,
              showOneTomatoCoverage: pizzaState.showOneTomatoCoverage,
              pulledSliceIndex: pizzaState.pulledSliceIndex,
              slicePull01: pizzaState.pulledSliceIndex >= 0 ? 1 : 0,
              eatenSlices: pizzaState.eatenSlices,
            }}
            scope={pizzaState.macroScope}
            focusId={inspectedPizzaFocus}
            onChangeScope={
              onDispatchInteractive
                ? (nextScope) => onDispatchInteractive('set_macro_scope', nextScope)
                : undefined
            }
            onChangeFocus={
              onDispatchInteractive
                ? (nextFocus) => onDispatchInteractive('set_macro_focus', nextFocus)
                : undefined
            }
            variant="inspector"
          />
        </div>
      )}

      {/* Matched Part Snap Sockets & VRM Kinematic Constraints */}
      {(matchedPartSockets.length > 0 || matchedVrmAnchors.length > 0) && (
        <div
          data-testid="part-callout-sockets"
          className="py-2 space-y-1.5 border-b border-[#222a3a] text-[10.5px] leading-snug"
        >
          <div className="flex items-center gap-1 font-semibold text-[#34d399]">
            <Crosshair className="w-3 h-3" />
            <span>Mating Sockets &amp; Joint Limits</span>
          </div>
          {matchedPartSockets.map((s) => (
            <div key={s.id} className="font-mono tabular-nums text-[#b9c4d6]">
              <span className="text-[#34d399] uppercase">{s.role}</span> · {s.label ?? s.socketId}:{' '}
              <span className="text-[#7dd3fc]">{formatPartSocketSpecSummary(s)}</span>
            </div>
          ))}
          {matchedVrmAnchors.map((a) => (
            <div key={a.id} className="font-mono tabular-nums text-[#b9c4d6]">
              <span className="text-[#f0c06d]">{a.vrmBone ?? a.role}</span> ·{' '}
              {formatKinematicConstraintSummary(a.kinematicConstraint)}
            </div>
          ))}
        </div>
      )}

      {/* Matched Consumable / Wear Lifespan */}
      {matchedLifespan && (
        <div
          data-testid="part-callout-lifespan"
          className="py-2 space-y-1 border-b border-[#222a3a] text-[11px] leading-snug"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 font-semibold text-[#84cc16]">
              <Clock className="w-3 h-3" />
              <span>Avg Lifespan</span>
            </span>
            <span className="font-mono tabular-nums text-[#f0c06d] font-medium">
              {matchedLifespan.averageLifespan}
            </span>
          </div>
          <p className="text-[#c0cadc]">
            <span className="text-[#8894aa]">{matchedLifespan.partName}: </span>
            {matchedLifespan.storageOrCareTip}
          </p>
        </div>
      )}

      {/* Teaching Notes: Procedural Geometry + Real-World Mechanism */}
      <div className="py-2 space-y-2 text-[11px] leading-snug">
        <div>
          <div className="font-semibold text-[#e59a38] mb-0.5">How the Procedural Geometry Works</div>
          <p className="text-[#cbd3e3]">{part.proceduralGeometryNote}</p>
        </div>
        <div>
          <div className="font-semibold text-[#7cc4e8] mb-0.5">Real-World Mechanism &amp; Function</div>
          <p className="text-[#cbd3e3]">{part.realWorldMechanismNote}</p>
        </div>
        {part.trainingReminder && (
          <p className="text-[10px] text-[#9aa5ba] pt-1 border-t border-[#202736]">
            {part.trainingReminder}
          </p>
        )}
      </div>

      {/* Direct Kinematic Joint Actuation Button (Synced with 3D Rig, HUD & Bottom Sliders) */}
      {part.joint?.dispatchActionId && onActuateJoint && (
        <div className="pt-1.5 border-t border-[#222a3a]">
          <button
            type="button"
            data-testid="part-callout-actuate"
            onClick={() => onActuateJoint(part.joint!.dispatchActionId!)}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#e59a38] text-[#111317] hover:bg-[#efaa4d] transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>{part.joint.actionLabel ?? 'Actuate Mechanism'}</span>
          </button>
        </div>
      )}
    </aside>
  );
}
