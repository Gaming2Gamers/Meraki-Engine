export type PcbScratchPartKind =
  | 'mcu_qfp'
  | 'bga_soc'
  | 'usb_c'
  | 'pin_header'
  | 'cap_elec'
  | 'inductor'
  | 'xtal'
  | 'tact_btn'
  | 'led_smd'
  | 'res_smd';

export interface PcbScratchPartSpec {
  kind: PcbScratchPartKind;
  label: string;
  shortLabel: string;
  refPrefix: string;
  widthMm: number;
  lengthMm: number;
  heightMm: number;
  costUsd: number;
  powerW: number;
  fillHex: string;
  strokeHex: string;
  description: string;
}

export const PCB_SCRATCH_PALETTE: PcbScratchPartSpec[] = [
  {
    kind: 'mcu_qfp',
    label: 'MCU / IC (QFP-64)',
    shortLabel: 'MCU',
    refPrefix: 'U',
    widthMm: 12,
    lengthMm: 12,
    heightMm: 2.2,
    costUsd: 3.2,
    powerW: 0.35,
    fillHex: '#272c38',
    strokeHex: '#94a3b8',
    description: 'Quad-flat-pack microcontroller with gull-wing leads.',
  },
  {
    kind: 'bga_soc',
    label: 'SoC / FPGA (BGA)',
    shortLabel: 'SoC',
    refPrefix: 'U',
    widthMm: 18,
    lengthMm: 18,
    heightMm: 2.8,
    costUsd: 12.5,
    powerW: 2.8,
    fillHex: '#1f2937',
    strokeHex: '#38bdf8',
    description: 'High-density processor package with iridescent silicon die.',
  },
  {
    kind: 'usb_c',
    label: 'USB-C Receptacle',
    shortLabel: 'USB-C',
    refPrefix: 'J',
    widthMm: 9,
    lengthMm: 8,
    heightMm: 3.4,
    costUsd: 0.9,
    powerW: 0.05,
    fillHex: '#64748b',
    strokeHex: '#e2e8f0',
    description: 'Shielded USB-C power & data connector.',
  },
  {
    kind: 'pin_header',
    label: '2×4 Pin Header',
    shortLabel: 'Header',
    refPrefix: 'J',
    widthMm: 10.2,
    lengthMm: 5.1,
    heightMm: 8.5,
    costUsd: 0.65,
    powerW: 0.0,
    fillHex: '#18181b',
    strokeHex: '#eab308',
    description: '2.54mm pitch gold-plated GPIO / debug header.',
  },
  {
    kind: 'cap_elec',
    label: 'Electrolytic Cap',
    shortLabel: 'Cap',
    refPrefix: 'C',
    widthMm: 6.5,
    lengthMm: 6.5,
    heightMm: 7.2,
    costUsd: 0.4,
    powerW: 0.02,
    fillHex: '#1d4ed8',
    strokeHex: '#93c5fd',
    description: 'Radial solid-polymer bulk decoupling capacitor.',
  },
  {
    kind: 'inductor',
    label: 'Power Inductor',
    shortLabel: 'Choke',
    refPrefix: 'L',
    widthMm: 7,
    lengthMm: 7,
    heightMm: 4.2,
    costUsd: 0.55,
    powerW: 0.05,
    fillHex: '#3f3f46',
    strokeHex: '#a1a1aa',
    description: 'Shielded ferrite buck/boost power choke.',
  },
  {
    kind: 'xtal',
    label: 'Crystal Oscillator',
    shortLabel: 'XTAL',
    refPrefix: 'Y',
    widthMm: 5,
    lengthMm: 3.5,
    heightMm: 1.5,
    costUsd: 0.35,
    powerW: 0.01,
    fillHex: '#94a3b8',
    strokeHex: '#f1f5f9',
    description: 'Hermetic metal-can quartz clock crystal.',
  },
  {
    kind: 'tact_btn',
    label: 'Tactile Switch',
    shortLabel: 'Switch',
    refPrefix: 'SW',
    widthMm: 6,
    lengthMm: 6,
    heightMm: 3.2,
    costUsd: 0.3,
    powerW: 0.0,
    fillHex: '#475569',
    strokeHex: '#f87171',
    description: 'Clickable SPST momentary hardware reset button.',
  },
  {
    kind: 'led_smd',
    label: 'Status LED (SMD)',
    shortLabel: 'LED',
    refPrefix: 'D',
    widthMm: 3.5,
    lengthMm: 2.5,
    heightMm: 1.3,
    costUsd: 0.15,
    powerW: 0.04,
    fillHex: '#059669',
    strokeHex: '#6ee7b7',
    description: 'Live-lit surface-mount indicator LED.',
  },
  {
    kind: 'res_smd',
    label: '0603 Resistor',
    shortLabel: 'Res',
    refPrefix: 'R',
    widthMm: 3.2,
    lengthMm: 2.0,
    heightMm: 1.0,
    costUsd: 0.05,
    powerW: 0.01,
    fillHex: '#92400e',
    strokeHex: '#fcd34d',
    description: 'Thick-film surface-mount resistor / passive.',
  },
];

export interface PcbScratchComponent {
  id: string;
  ref: string;
  kind: PcbScratchPartKind;
  /** Normalized board X coordinate in [-0.45, +0.45] */
  xNorm: number;
  /** Normalized board Z coordinate in [-0.45, +0.45] */
  zNorm: number;
  rotDeg: 0 | 90 | 180 | 270;
}

export interface PcbScratchTrace {
  id: string;
  fromId: string;
  toId: string;
  layer: 'top' | 'bottom';
  widthMm: number;
}

export type PcbScratchTemplateId = 'blank' | 'led_blinker' | 'sensor_node';

export interface PcbScratchLayout {
  version: 1;
  components: PcbScratchComponent[];
  traces: PcbScratchTrace[];
  nextSerial: number;
}

export interface PcbScratchMetrics {
  componentCount: number;
  traceCount: number;
  traceLengthMm: number;
  bomCostUsd: number;
  estPowerW: number;
  drcErrors: number;
  drcIssues: string[];
}

export function getScratchPartSpec(kind: PcbScratchPartKind): PcbScratchPartSpec {
  return PCB_SCRATCH_PALETTE.find((p) => p.kind === kind) ?? PCB_SCRATCH_PALETTE[0];
}

export function createBlankScratchLayout(): PcbScratchLayout {
  return {
    version: 1,
    components: [],
    traces: [],
    nextSerial: 1,
  };
}

export function createScratchTemplate(id: PcbScratchTemplateId): PcbScratchLayout {
  if (id === 'blank') return createBlankScratchLayout();

  if (id === 'led_blinker') {
    const comps: PcbScratchComponent[] = [
      { id: 'c_1', ref: 'J1', kind: 'usb_c', xNorm: -0.36, zNorm: 0.0, rotDeg: 0 },
      { id: 'c_2', ref: 'C1', kind: 'cap_elec', xNorm: -0.2, zNorm: -0.2, rotDeg: 0 },
      { id: 'c_3', ref: 'U1', kind: 'mcu_qfp', xNorm: 0.0, zNorm: 0.0, rotDeg: 0 },
      { id: 'c_4', ref: 'Y1', kind: 'xtal', xNorm: 0.0, zNorm: 0.24, rotDeg: 0 },
      { id: 'c_5', ref: 'R1', kind: 'res_smd', xNorm: 0.22, zNorm: -0.14, rotDeg: 0 },
      { id: 'c_6', ref: 'D1', kind: 'led_smd', xNorm: 0.34, zNorm: -0.14, rotDeg: 0 },
      { id: 'c_7', ref: 'D2', kind: 'led_smd', xNorm: 0.34, zNorm: 0.14, rotDeg: 0 },
      { id: 'c_8', ref: 'SW1', kind: 'tact_btn', xNorm: -0.2, zNorm: 0.24, rotDeg: 0 },
    ];
    const traces: PcbScratchTrace[] = [
      { id: 't_1', fromId: 'c_1', toId: 'c_2', layer: 'top', widthMm: 0.6 },
      { id: 't_2', fromId: 'c_2', toId: 'c_3', layer: 'top', widthMm: 0.5 },
      { id: 't_3', fromId: 'c_3', toId: 'c_4', layer: 'top', widthMm: 0.3 },
      { id: 't_4', fromId: 'c_3', toId: 'c_5', layer: 'top', widthMm: 0.35 },
      { id: 't_5', fromId: 'c_5', toId: 'c_6', layer: 'top', widthMm: 0.35 },
      { id: 't_6', fromId: 'c_3', toId: 'c_7', layer: 'bottom', widthMm: 0.35 },
      { id: 't_7', fromId: 'c_8', toId: 'c_3', layer: 'bottom', widthMm: 0.3 },
    ];
    return { version: 1, components: comps, traces, nextSerial: 9 };
  }

  // sensor_node
  const comps: PcbScratchComponent[] = [
    { id: 'c_1', ref: 'J1', kind: 'usb_c', xNorm: -0.36, zNorm: -0.16, rotDeg: 0 },
    { id: 'c_2', ref: 'L1', kind: 'inductor', xNorm: -0.2, zNorm: -0.16, rotDeg: 0 },
    { id: 'c_3', ref: 'C1', kind: 'cap_elec', xNorm: -0.2, zNorm: 0.14, rotDeg: 0 },
    { id: 'c_4', ref: 'U1', kind: 'bga_soc', xNorm: 0.04, zNorm: 0.0, rotDeg: 0 },
    { id: 'c_5', ref: 'J2', kind: 'pin_header', xNorm: 0.04, zNorm: -0.34, rotDeg: 0 },
    { id: 'c_6', ref: 'Y1', kind: 'xtal', xNorm: 0.04, zNorm: 0.28, rotDeg: 0 },
    { id: 'c_7', ref: 'D1', kind: 'led_smd', xNorm: 0.33, zNorm: -0.18, rotDeg: 0 },
    { id: 'c_8', ref: 'R1', kind: 'res_smd', xNorm: 0.26, zNorm: 0.0, rotDeg: 90 },
    { id: 'c_9', ref: 'SW1', kind: 'tact_btn', xNorm: 0.32, zNorm: 0.24, rotDeg: 0 },
  ];
  const traces: PcbScratchTrace[] = [
    { id: 't_1', fromId: 'c_1', toId: 'c_2', layer: 'top', widthMm: 0.8 },
    { id: 't_2', fromId: 'c_2', toId: 'c_3', layer: 'top', widthMm: 0.7 },
    { id: 't_3', fromId: 'c_2', toId: 'c_4', layer: 'top', widthMm: 0.6 },
    { id: 't_4', fromId: 'c_4', toId: 'c_5', layer: 'top', widthMm: 0.3 },
    { id: 't_5', fromId: 'c_4', toId: 'c_6', layer: 'top', widthMm: 0.25 },
    { id: 't_6', fromId: 'c_4', toId: 'c_7', layer: 'bottom', widthMm: 0.3 },
    { id: 't_7', fromId: 'c_4', toId: 'c_8', layer: 'top', widthMm: 0.25 },
    { id: 't_8', fromId: 'c_9', toId: 'c_4', layer: 'bottom', widthMm: 0.3 },
  ];
  return { version: 1, components: comps, traces, nextSerial: 10 };
}

export function snapNormToGrid(
  xNorm: number,
  zNorm: number,
  widthMm: number,
  lengthMm: number,
  gridMm = 2.54,
): [number, number] {
  const xMm = xNorm * widthMm;
  const zMm = zNorm * lengthMm;
  const sx = Math.round(xMm / gridMm) * gridMm;
  const sz = Math.round(zMm / gridMm) * gridMm;
  const nx = Math.max(-0.44, Math.min(0.44, sx / Math.max(1, widthMm)));
  const nz = Math.max(-0.44, Math.min(0.44, sz / Math.max(1, lengthMm)));
  return [Number(nx.toFixed(4)), Number(nz.toFixed(4))];
}

function nextRefDesignator(layout: PcbScratchLayout, prefix: string): string {
  const used = new Set(layout.components.map((c) => c.ref));
  let idx = 1;
  while (used.has(`${prefix}${idx}`)) idx++;
  return `${prefix}${idx}`;
}

export function addScratchComponent(
  layout: PcbScratchLayout,
  kind: PcbScratchPartKind,
  xNorm: number,
  zNorm: number,
  rotDeg: 0 | 90 | 180 | 270 = 0,
): PcbScratchLayout {
  const spec = getScratchPartSpec(kind);
  const serial = Math.max(1, layout.nextSerial || layout.components.length + 1);
  const comp: PcbScratchComponent = {
    id: `c_${serial}`,
    ref: nextRefDesignator(layout, spec.refPrefix),
    kind,
    xNorm: Math.max(-0.44, Math.min(0.44, Number(xNorm.toFixed(4)))),
    zNorm: Math.max(-0.44, Math.min(0.44, Number(zNorm.toFixed(4)))),
    rotDeg,
  };
  return {
    version: 1,
    components: [...layout.components, comp],
    traces: layout.traces,
    nextSerial: serial + 1,
  };
}

export function removeScratchComponent(layout: PcbScratchLayout, componentId: string): PcbScratchLayout {
  return {
    ...layout,
    components: layout.components.filter((c) => c.id !== componentId),
    traces: layout.traces.filter((t) => t.fromId !== componentId && t.toId !== componentId),
  };
}

export function rotateScratchComponent(layout: PcbScratchLayout, componentId: string): PcbScratchLayout {
  return {
    ...layout,
    components: layout.components.map((c) =>
      c.id === componentId
        ? { ...c, rotDeg: (((c.rotDeg + 90) % 360) as 0 | 90 | 180 | 270) }
        : c,
    ),
  };
}

export function addScratchTrace(
  layout: PcbScratchLayout,
  fromId: string,
  toId: string,
  layer: 'top' | 'bottom' = 'top',
  widthMm = 0.4,
): PcbScratchLayout {
  if (!fromId || !toId || fromId === toId) return layout;
  const hasFrom = layout.components.some((c) => c.id === fromId);
  const hasTo = layout.components.some((c) => c.id === toId);
  if (!hasFrom || !hasTo) return layout;

  const duplicate = layout.traces.some(
    (t) =>
      t.layer === layer &&
      ((t.fromId === fromId && t.toId === toId) || (t.fromId === toId && t.toId === fromId)),
  );
  if (duplicate) return layout;

  const serial = Math.max(1, layout.nextSerial || layout.components.length + layout.traces.length + 1);
  return {
    ...layout,
    traces: [
      ...layout.traces,
      {
        id: `t_${serial}`,
        fromId,
        toId,
        layer,
        widthMm: Math.max(0.2, Math.min(2.0, widthMm)),
      },
    ],
    nextSerial: serial + 1,
  };
}

export function removeScratchTrace(layout: PcbScratchLayout, traceId: string): PcbScratchLayout {
  return {
    ...layout,
    traces: layout.traces.filter((t) => t.id !== traceId),
  };
}

function getEffectiveHalfExtentsMm(comp: PcbScratchComponent): [number, number] {
  const spec = getScratchPartSpec(comp.kind);
  const rotated = comp.rotDeg === 90 || comp.rotDeg === 270;
  return [
    (rotated ? spec.lengthMm : spec.widthMm) * 0.5,
    (rotated ? spec.widthMm : spec.lengthMm) * 0.5,
  ];
}

/**
 * Computes live 45-degree Manhattan trace length, BOM cost, estimated power draw,
 * and genuine Design Rule Check (DRC) violations (board edge overhang & part overlaps).
 */
export function computeScratchMetricsAndDrc(
  layout: PcbScratchLayout,
  widthMm: number,
  lengthMm: number,
  mountingHolesM: Array<[number, number]>,
  holeRadiusM: number,
): PcbScratchMetrics {
  const hw = widthMm * 0.5;
  const hl = lengthMm * 0.5;
  const issues: string[] = [];

  let bomCostUsd = 0;
  let estPowerW = 0;
  const byId = new Map<string, PcbScratchComponent>();

  for (const comp of layout.components) {
    byId.set(comp.id, comp);
    const spec = getScratchPartSpec(comp.kind);
    bomCostUsd += spec.costUsd;
    estPowerW += spec.powerW;

    const cx = comp.xNorm * widthMm;
    const cz = comp.zNorm * lengthMm;
    const [ehx, ehz] = getEffectiveHalfExtentsMm(comp);

    if (Math.abs(cx) + ehx > hw - 0.6 || Math.abs(cz) + ehz > hl - 0.6) {
      issues.push(`${comp.ref} too close to board edge`);
    }

    for (const [hxM, hzM] of mountingHolesM) {
      const hx = hxM * 1000;
      const hz = hzM * 1000;
      const hr = holeRadiusM * 1000 + 1.0;
      const closestX = Math.max(cx - ehx, Math.min(hx, cx + ehx));
      const closestZ = Math.max(cz - ehz, Math.min(hz, cz + ehz));
      const dist = Math.hypot(hx - closestX, hz - closestZ);
      if (dist < hr) {
        issues.push(`${comp.ref} encroaches on mounting hole`);
        break;
      }
    }
  }

  for (let i = 0; i < layout.components.length; i++) {
    const a = layout.components[i];
    const ax = a.xNorm * widthMm;
    const az = a.zNorm * lengthMm;
    const [ahx, ahz] = getEffectiveHalfExtentsMm(a);
    for (let j = i + 1; j < layout.components.length; j++) {
      const b = layout.components[j];
      const bx = b.xNorm * widthMm;
      const bz = b.zNorm * lengthMm;
      const [bhx, bhz] = getEffectiveHalfExtentsMm(b);
      if (Math.abs(ax - bx) < ahx + bhx - 0.25 && Math.abs(az - bz) < ahz + bhz - 0.25) {
        issues.push(`Overlap: ${a.ref} ↔ ${b.ref}`);
      }
    }
  }

  let traceLengthMm = 0;
  let validTraceCount = 0;
  for (const tr of layout.traces) {
    const a = byId.get(tr.fromId);
    const b = byId.get(tr.toId);
    if (!a || !b) continue;
    validTraceCount++;
    const dx = Math.abs((b.xNorm - a.xNorm) * widthMm);
    const dz = Math.abs((b.zNorm - a.zNorm) * lengthMm);
    const diag = Math.min(dx, dz);
    const straight = Math.max(dx, dz) - diag;
    traceLengthMm += diag * Math.SQRT2 + straight;
  }

  return {
    componentCount: layout.components.length,
    traceCount: validTraceCount,
    traceLengthMm: Number(traceLengthMm.toFixed(1)),
    bomCostUsd: Number(bomCostUsd.toFixed(2)),
    estPowerW: Number(estPowerW.toFixed(2)),
    drcErrors: issues.length,
    drcIssues: issues.slice(0, 6),
  };
}
