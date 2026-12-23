import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Eraser,
  GitBranch,
  Plus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  getScratchPartSpec,
  PCB_SCRATCH_PALETTE,
  PcbScratchLayout,
  PcbScratchPartKind,
  PcbScratchTemplateId,
  snapNormToGrid,
} from '../customAssets/electronics/pcbScratch';
import { PcbBoardOverlaySnapshot } from '../families/types';

type DesignerTool = 'place' | 'trace_top' | 'trace_bottom' | 'rotate' | 'erase';

interface ScratchPcbDesignerProps {
  state: PcbBoardOverlaySnapshot;
  onDispatch: (action: string, payload?: string) => void;
}

function parseDimsMm(label: string): [number, number] {
  const m = label.match(/([\d.]+)\s*[×x]\s*([\d.]+)/);
  if (!m) return [80, 60];
  return [Math.max(42, Number(m[1]) || 80), Math.max(20, Number(m[2]) || 60)];
}

export function ScratchPcbDesigner({ state, onDispatch }: ScratchPcbDesignerProps) {
  const [tool, setTool] = useState<DesignerTool>('place');
  const [selectedKind, setSelectedKind] = useState<PcbScratchPartKind>('mcu_qfp');
  const [traceFromId, setTraceFromId] = useState<string | null>(null);

  const layout: PcbScratchLayout = state.scratchLayout ?? {
    version: 1,
    components: [],
    traces: [],
    nextSerial: 1,
  };
  const [widthMm, lengthMm] = parseDimsMm(state.dimensionsMmLabel);
  const svgW = 316;
  const svgH = Math.max(118, Math.min(220, Math.round((lengthMm / Math.max(1, widthMm)) * svgW)));

  const toSvgX = (xNorm: number) => (xNorm + 0.5) * svgW;
  const toSvgY = (zNorm: number) => (zNorm + 0.5) * svgH;

  const byId = new Map(layout.components.map((c) => [c.id, c]));
  const drcIssues = state.scratchDrcIssues ?? [];
  const drcOk = state.drcErrors === 0;

  const handleBoardClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool !== 'place') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rawX = (e.clientX - rect.left) / rect.width - 0.5;
    const rawZ = (e.clientY - rect.top) / rect.height - 0.5;
    const [xNorm, zNorm] = snapNormToGrid(rawX, rawZ, widthMm, lengthMm, widthMm > 140 ? 5.08 : 2.54);
    onDispatch(
      'pcb_scratch_add_part',
      JSON.stringify({ kind: selectedKind, xNorm, zNorm, rotDeg: 0 }),
    );
  };

  const handleComponentClick = (e: React.MouseEvent, compId: string) => {
    e.stopPropagation();
    if (tool === 'erase') {
      if (traceFromId === compId) setTraceFromId(null);
      onDispatch('pcb_scratch_remove_part', compId);
      return;
    }
    if (tool === 'rotate') {
      onDispatch('pcb_scratch_rotate_part', compId);
      return;
    }
    if (tool === 'trace_top' || tool === 'trace_bottom') {
      if (!traceFromId) {
        setTraceFromId(compId);
      } else if (traceFromId === compId) {
        setTraceFromId(null);
      } else {
        onDispatch(
          'pcb_scratch_add_trace',
          JSON.stringify({
            fromId: traceFromId,
            toId: compId,
            layer: tool === 'trace_top' ? 'top' : 'bottom',
          }),
        );
        setTraceFromId(null);
      }
      return;
    }
    // In place mode, clicking an existing part starts routing from it or rotates it cleanly
    onDispatch('pcb_scratch_rotate_part', compId);
  };

  const handleTraceClick = (e: React.MouseEvent, traceId: string) => {
    if (tool !== 'erase') return;
    e.stopPropagation();
    onDispatch('pcb_scratch_remove_trace', traceId);
  };

  const loadTemplate = (id: PcbScratchTemplateId) => {
    setTraceFromId(null);
    onDispatch('pcb_scratch_load_template', id);
  };

  const gridStepX = Math.max(4, Math.min(20, (2.54 / widthMm) * svgW * (widthMm > 130 ? 2 : 1)));
  const gridStepY = Math.max(4, Math.min(20, (2.54 / lengthMm) * svgH * (widthMm > 130 ? 2 : 1)));
  const gridDots: Array<[number, number]> = [];
  for (let gx = gridStepX; gx < svgW - 6; gx += gridStepX) {
    for (let gy = gridStepY; gy < svgH - 6; gy += gridStepY) {
      gridDots.push([gx, gy]);
    }
  }

  return (
    <aside
      aria-label="Scratch PCB Designer"
      data-testid="pcb-scratch-designer"
      className="fixed top-[132px] sm:top-[62px] left-2.5 sm:left-4 z-20 w-[300px] sm:w-[348px] max-h-[calc(100vh-384px)] overflow-y-auto bg-[#131720] border border-[#2a3242] rounded-lg shadow-2xl p-2.5 sm:p-3 text-[#eceef2] select-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#232b3a]">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f3f6fb]">
          <Cpu className="w-3.5 h-3.5 text-[#22d3ee]" />
          <span>Scratch PCB Designer</span>
        </div>
        <button
          type="button"
          onClick={() => onDispatch('pcb_toggle_scratch')}
          aria-label="Close Scratch PCB Designer"
          className="p-1 rounded text-[#8e99ad] hover:text-white hover:bg-[#212938] transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Starters / Templates */}
      <div className="flex items-center gap-1 mb-2">
        <span className="text-[10px] text-[#8b96ab] mr-0.5 shrink-0">Start:</span>
        {(
          [
            { id: 'blank', label: 'Blank' },
            { id: 'led_blinker', label: 'LED Blink' },
            { id: 'sensor_node', label: 'Sensor' },
          ] as const
        ).map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            data-testid={`pcb-scratch-tpl-${tpl.id}`}
            onClick={() => loadTemplate(tpl.id)}
            className="flex-1 py-1 text-[10px] font-medium rounded border bg-[#19202e] border-[#2e384b] text-[#dce3f0] hover:border-[#22d3ee] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {tpl.label}
          </button>
        ))}
        <button
          type="button"
          title="Clear board"
          data-testid="pcb-scratch-clear"
          onClick={() => {
            setTraceFromId(null);
            onDispatch('pcb_scratch_clear');
          }}
          className="px-1.5 py-1 rounded border bg-[#26181a] border-[#522b30] text-[#fca5a5] hover:bg-[#361e21] transition-colors cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      {/* Active Tool Strip */}
      <div className="grid grid-cols-5 gap-1 mb-2">
        {(
          [
            { id: 'place', label: 'Place', icon: Plus },
            { id: 'trace_top', label: 'Top', icon: GitBranch },
            { id: 'trace_bottom', label: 'Bot', icon: GitBranch },
            { id: 'rotate', label: 'Rot', icon: RotateCw },
            { id: 'erase', label: 'Del', icon: Eraser },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`pcb-scratch-tool-${item.id}`}
              onClick={() => {
                setTool(item.id);
                setTraceFromId(null);
              }}
              className={`flex items-center justify-center gap-0.5 py-1 text-[10px] font-semibold rounded border transition-colors cursor-pointer ${
                active
                  ? item.id === 'trace_bottom'
                    ? 'bg-[#342514] text-[#fbbf24] border-[#f59e0b]'
                    : item.id === 'erase'
                      ? 'bg-[#361b1e] text-[#fca5a5] border-[#ef4444]'
                      : 'bg-[#163140] text-[#7dd3fc] border-[#22d3ee]'
                  : 'bg-[#111722] text-[#9aa5ba] border-[#232c3d] hover:text-white'
              }`}
            >
              <Icon className="w-2.5 h-2.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Top-Down Interactive PCB Layout Canvas */}
      <div className="p-1.5 rounded bg-[#0a0e14] border border-[#1f2937] mb-2">
        <div className="flex items-center justify-between text-[9.5px] font-mono text-[#8e99ad] mb-1 px-0.5">
          <span>
            {tool === 'place'
              ? `Click board to drop ${getScratchPartSpec(selectedKind).shortLabel}`
              : tool === 'trace_top' || tool === 'trace_bottom'
                ? traceFromId
                  ? `Select target part (${byId.get(traceFromId)?.ref ?? '?'})`
                  : `Click start part (${tool === 'trace_top' ? 'Top' : 'Bottom'} Cu)`
                : tool === 'rotate'
                  ? 'Click any part to rotate 90°'
                  : 'Click a part or trace to delete'}
          </span>
          <span className="tabular-nums text-[#7dd3fc]">
            {widthMm.toFixed(0)}×{lengthMm.toFixed(0)}mm
          </span>
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          onClick={handleBoardClick}
          data-testid="pcb-scratch-svg"
          className={`w-full block rounded border border-[#2c3a4f] ${
            tool === 'place' ? 'cursor-crosshair' : 'cursor-pointer'
          }`}
          style={{ backgroundColor: state.solderMaskHex }}
        >
          {/* Snap Grid */}
          {gridDots.map(([gx, gy], idx) => (
            <circle key={idx} cx={gx} cy={gy} r="0.85" fill="rgba(255,255,255,0.22)" />
          ))}

          {/* Copper Traces (45° Manhattan routing) */}
          {layout.traces.map((tr) => {
            const a = byId.get(tr.fromId);
            const b = byId.get(tr.toId);
            if (!a || !b) return null;
            const x1 = toSvgX(a.xNorm);
            const y1 = toSvgY(a.zNorm);
            const x2 = toSvgX(b.xNorm);
            const y2 = toSvgY(b.zNorm);
            const dx = x2 - x1;
            const dy = y2 - y1;
            const diag = Math.min(Math.abs(dx), Math.abs(dy));
            const midX = x1 + Math.sign(dx || 1) * diag;
            const midY = y1 + Math.sign(dy || 1) * diag;
            const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${midX.toFixed(1)} ${midY.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
            return (
              <path
                key={tr.id}
                d={d}
                fill="none"
                stroke={tr.layer === 'top' ? '#fde047' : '#fb923c'}
                strokeWidth={Math.max(2.4, tr.widthMm * 4.2)}
                strokeDasharray={tr.layer === 'bottom' ? '4 2.5' : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.92}
                onClick={(e) => handleTraceClick(e, tr.id)}
              />
            );
          })}

          {/* Placed Components */}
          {layout.components.map((comp) => {
            const spec = getScratchPartSpec(comp.kind);
            const rotated = comp.rotDeg === 90 || comp.rotDeg === 270;
            const rw = Math.max(12, ((rotated ? spec.lengthMm : spec.widthMm) / widthMm) * svgW);
            const rh = Math.max(10, ((rotated ? spec.widthMm : spec.lengthMm) / lengthMm) * svgH);
            const cx = toSvgX(comp.xNorm);
            const cy = toSvgY(comp.zNorm);
            const isSelected = traceFromId === comp.id;
            return (
              <g
                key={comp.id}
                onClick={(e) => handleComponentClick(e, comp.id)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - rw * 0.5}
                  y={cy - rh * 0.5}
                  width={rw}
                  height={rh}
                  rx="2"
                  fill={spec.fillHex}
                  stroke={isSelected ? '#22d3ee' : spec.strokeHex}
                  strokeWidth={isSelected ? 2.4 : 1.2}
                />
                <text
                  x={cx}
                  y={cy + 3}
                  textAnchor="middle"
                  fontSize="7.5"
                  fontWeight="700"
                  fill="#f8fafc"
                  style={{ fontFamily: 'ui-monospace, monospace', pointerEvents: 'none' }}
                >
                  {comp.ref}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 10-Part Component Palette */}
      <div className="grid grid-cols-5 gap-1 mb-2">
        {PCB_SCRATCH_PALETTE.map((part) => {
          const active = selectedKind === part.kind && tool === 'place';
          return (
            <button
              key={part.kind}
              type="button"
              title={`${part.label} (${part.widthMm}×${part.lengthMm}mm · $${part.costUsd.toFixed(2)})`}
              data-testid={`pcb-scratch-part-${part.kind}`}
              onClick={() => {
                setSelectedKind(part.kind);
                setTool('place');
                setTraceFromId(null);
              }}
              className={`py-1 px-0.5 text-[9.5px] font-medium rounded border transition-colors cursor-pointer truncate ${
                active
                  ? 'bg-[#163140] text-[#7dd3fc] border-[#22d3ee] font-semibold'
                  : 'bg-[#101520] text-[#b4bfd2] border-[#242d3e] hover:border-[#3c4a66] hover:text-white'
              }`}
            >
              {part.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Live DRC & Routing Summary */}
      <div
        className={`rounded border px-2 py-1.5 text-[10px] ${
          drcOk
            ? 'bg-[#0f211b] border-[#1f4d3b] text-[#6ee7b7]'
            : 'bg-[#2a1919] border-[#5e2f2f] text-[#fca5a5]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
          <span className="flex items-center gap-1 font-semibold">
            {drcOk ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
            <span>{drcOk ? 'DRC PASS' : `${state.drcErrors} DRC issue${state.drcErrors > 1 ? 's' : ''}`}</span>
          </span>
          <span>
            {(state.scratchTraceLengthMm ?? 0).toFixed(1)}mm Cu · {layout.components.length}p / {layout.traces.length}t
          </span>
        </div>
        {!drcOk && drcIssues.length > 0 && (
          <div className="mt-1 space-y-0.5 text-[9.5px] text-[#fecaca]">
            {drcIssues.slice(0, 3).map((issue, idx) => (
              <div key={idx} className="truncate">• {issue}</div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
