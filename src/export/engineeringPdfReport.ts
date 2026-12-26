import type { AttachedAssemblyChild } from '../config/assemblyEngine';
import type { HouseBuilderOverlaySnapshot } from '../families/types';
import {
  PartSocket,
  ProceduralRecipe,
  SanityGateReport,
  SynthesizedColliderSet,
  VrmAnchor,
} from '../types/recipe';

export interface EngineeringPdfReportInput {
  recipe: ProceduralRecipe;
  colliders: SynthesizedColliderSet;
  sanityGate: SanityGateReport;
  vrmAnchors?: VrmAnchor[];
  partSockets?: PartSocket[];
  attachedAssemblies?: AttachedAssemblyChild[];
  houseSnapshot?: HouseBuilderOverlaySnapshot | null;
  exportedAtIso?: string;
}

export interface GeneratedPdfReport {
  filename: string;
  bytes: Uint8Array;
  pageCount: number;
  byteLength: number;
}

// US Letter in PDF points (72 pt/in)
const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN_X = 36;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_LIMIT = PAGE_H - 64;
const BOTTOM_LIMIT = 46;

type PdfFontKey = 'F1' | 'F2' | 'F3' | 'F4';

function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'meraki_asset'
  );
}

/**
 * Sanitizes strings for WinAnsi / standard PDF Type1 Helvetica & Courier streams
 * so symbols like ×, ·, —, °, ², µ, ∞ never corrupt PDF string rendering.
 */
function sanitizePdfText(raw: string): string {
  return String(raw ?? '')
    .replace(/×/g, 'x')
    .replace(/·/g, '|')
    .replace(/[—–]/g, '-')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/°/g, ' deg')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/½/g, '1/2')
    .replace(/¼/g, '1/4')
    .replace(/¾/g, '3/4')
    .replace(/∞/g, 'INF')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/±/g, '+/-')
    .replace(/µ/g, 'u')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function truncateText(str: string, maxChars: number): string {
  const clean = sanitizePdfText(str);
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(0, maxChars - 3))}...`;
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = sanitizePdfText(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur = `${cur} ${w}`;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

class PdfCanvasBuilder {
  private pages: string[][] = [];
  private cur: string[] = [];
  public y = TOP_LIMIT;

  constructor(
    private docTitle: string,
    private docId: string,
    private exportedDate: string,
  ) {
    this.newPage();
  }

  public newPage(): void {
    if (this.cur.length > 0) {
      this.pages.push(this.cur);
    }
    this.cur = [];
    this.y = TOP_LIMIT;
    this.drawRunningHeader();
  }

  public ensureSpace(heightNeeded: number): void {
    if (this.y - heightNeeded < BOTTOM_LIMIT) {
      this.newPage();
    }
  }

  private drawRunningHeader(): void {
    // Dark obsidian slate header bar
    this.rectFill(0, PAGE_H - 42, PAGE_W, 42, 0.07, 0.09, 0.13);
    // Amber accent stripe
    this.rectFill(0, PAGE_H - 45, PAGE_W, 3, 0.97, 0.4, 0.08);
    this.text(MARGIN_X, PAGE_H - 25, 'MERAKI FORGE | STRUCTURAL & BOM ENGINEERING REPORT', 9.5, 'F2', 0.98, 0.98, 0.99);
    this.textRight(PAGE_W - MARGIN_X, PAGE_H - 25, `DOC ${this.docId} | ${this.exportedDate}`, 8, 'F3', 0.72, 0.77, 0.85);
    this.text(MARGIN_X, PAGE_H - 36, truncateText(this.docTitle, 78), 7.5, 'F1', 0.65, 0.71, 0.8);
  }

  public rectFill(x: number, y: number, w: number, h: number, r: number, g: number, b: number): void {
    this.cur.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  public rectStroke(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number,
    lineW = 0.6,
  ): void {
    this.cur.push(
      `${lineW.toFixed(2)} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`,
    );
  }

  public line(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    r: number,
    g: number,
    b: number,
    lineW = 0.5,
  ): void {
    this.cur.push(
      `${lineW.toFixed(2)} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
    );
  }

  public text(
    x: number,
    y: number,
    str: string,
    size: number,
    font: PdfFontKey,
    r = 0.1,
    g = 0.13,
    b = 0.18,
  ): void {
    const safe = sanitizePdfText(str);
    this.cur.push(
      `BT /${font} ${size.toFixed(2)} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${safe}) Tj ET`,
    );
  }

  public textRight(
    xRight: number,
    y: number,
    str: string,
    size: number,
    font: PdfFontKey,
    r = 0.1,
    g = 0.13,
    b = 0.18,
  ): void {
    const safe = sanitizePdfText(str);
    const charWidth = font === 'F3' || font === 'F4' ? 0.6 * size : 0.52 * size;
    const estW = safe.length * charWidth;
    this.text(Math.max(MARGIN_X, xRight - estW), y, safe, size, font, r, g, b);
  }

  public sectionHeading(title: string, subtitle?: string): void {
    this.ensureSpace(34);
    this.y -= 8;
    this.rectFill(MARGIN_X, this.y - 4, 3.5, 13, 0.97, 0.4, 0.08);
    this.text(MARGIN_X + 9, this.y - 1, title, 11, 'F2', 0.08, 0.11, 0.16);
    if (subtitle) {
      this.textRight(PAGE_W - MARGIN_X, this.y, subtitle, 7.5, 'F3', 0.38, 0.44, 0.54);
    }
    this.y -= 8;
    this.line(MARGIN_X, this.y, PAGE_W - MARGIN_X, this.y, 0.82, 0.85, 0.9, 0.7);
    this.y -= 10;
  }

  public kpiRow(
    cards: Array<{ label: string; value: string; note?: string; accent?: [number, number, number] }>,
  ): void {
    const gap = 8;
    const w = (CONTENT_W - gap * (cards.length - 1)) / cards.length;
    const h = 44;
    this.ensureSpace(h + 10);
    const y0 = this.y - h;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i]!;
      const x0 = MARGIN_X + i * (w + gap);
      this.rectFill(x0, y0, w, h, 0.96, 0.97, 0.985);
      this.rectStroke(x0, y0, w, h, 0.84, 0.87, 0.91, 0.55);
      const [ar, ag, ab] = c.accent ?? [0.1, 0.14, 0.22];
      this.rectFill(x0, y0 + h - 2.5, w, 2.5, ar, ag, ab);
      this.text(x0 + 7, y0 + h - 13, truncateText(c.label, 24), 7, 'F2', 0.4, 0.46, 0.56);
      this.text(x0 + 7, y0 + 16, truncateText(c.value, 22), 11, 'F2', 0.08, 0.11, 0.16);
      if (c.note) {
        this.text(x0 + 7, y0 + 6, truncateText(c.note, 28), 6.5, 'F3', 0.43, 0.49, 0.58);
      }
    }
    this.y = y0 - 10;
  }

  public table(
    headers: string[],
    colRatios: number[],
    rows: string[][],
    opts?: { rightAlignCols?: number[]; maxRows?: number; rowHeight?: number },
  ): void {
    const rowH = opts?.rowHeight ?? 14.5;
    const headerH = 16;
    const rightSet = new Set(opts?.rightAlignCols ?? []);
    const colXs: number[] = [];
    const colWs: number[] = [];
    let accX = MARGIN_X;
    for (let i = 0; i < colRatios.length; i++) {
      const cw = CONTENT_W * colRatios[i]!;
      colXs.push(accX);
      colWs.push(cw);
      accX += cw;
    }

    const drawHeader = () => {
      this.ensureSpace(headerH + rowH);
      const yh = this.y - headerH;
      this.rectFill(MARGIN_X, yh, CONTENT_W, headerH, 0.12, 0.16, 0.22);
      for (let i = 0; i < headers.length; i++) {
        if (rightSet.has(i)) {
          this.textRight(colXs[i]! + colWs[i]! - 5, yh + 5, headers[i]!, 7.2, 'F2', 0.94, 0.96, 0.98);
        } else {
          this.text(colXs[i]! + 5, yh + 5, headers[i]!, 7.2, 'F2', 0.94, 0.96, 0.98);
        }
      }
      this.y = yh;
    };

    drawHeader();
    const limit = opts?.maxRows ? Math.min(rows.length, opts.maxRows) : rows.length;
    for (let rIdx = 0; rIdx < limit; rIdx++) {
      if (this.y - rowH < BOTTOM_LIMIT) {
        this.newPage();
        drawHeader();
      }
      const row = rows[rIdx]!;
      const yr = this.y - rowH;
      if (rIdx % 2 === 1) {
        this.rectFill(MARGIN_X, yr, CONTENT_W, rowH, 0.965, 0.972, 0.985);
      }
      this.line(MARGIN_X, yr, PAGE_W - MARGIN_X, yr, 0.88, 0.9, 0.94, 0.35);
      for (let cIdx = 0; cIdx < headers.length; cIdx++) {
        const val = row[cIdx] ?? '';
        const maxCh = Math.max(8, Math.floor((colWs[cIdx]! - 8) / 4.2));
        const clipped = truncateText(val, maxCh);
        const upper = val.trim().toUpperCase();
        let tr = 0.14;
        let tg = 0.18;
        let tb = 0.24;
        let font: PdfFontKey = rightSet.has(cIdx) ? 'F3' : 'F1';
        if (upper === 'PASS' || upper === 'NOMINAL') {
          tr = 0.08;
          tg = 0.52;
          tb = 0.28;
          font = 'F2';
        } else if (upper === 'WARN' || upper === 'WARNING_DRIFT' || upper === 'ELASTIC_LOAD') {
          tr = 0.72;
          tg = 0.42;
          tb = 0.05;
          font = 'F2';
        } else if (upper === 'FAIL' || upper === 'CRITICAL_OVERSTRESS') {
          tr = 0.74;
          tg = 0.16;
          tb = 0.16;
          font = 'F2';
        }
        if (rightSet.has(cIdx)) {
          this.textRight(colXs[cIdx]! + colWs[cIdx]! - 5, yr + 4.4, clipped, 7.2, font, tr, tg, tb);
        } else {
          this.text(colXs[cIdx]! + 5, yr + 4.4, clipped, 7.2, font, tr, tg, tb);
        }
      }
      this.y = yr;
    }

    if (rows.length > limit) {
      this.ensureSpace(14);
      this.text(
        MARGIN_X + 5,
        this.y - 10,
        `... ${rows.length - limit} additional rows omitted from printable summary.`,
        7,
        'F1',
        0.45,
        0.5,
        0.58,
      );
      this.y -= 13;
    }
    this.y -= 8;
  }

  public callout(label: string, body: string, bg: [number, number, number] = [0.95, 0.97, 1.0]): void {
    const lines = wrapLines(body, 96);
    const boxH = 18 + lines.length * 10.5;
    this.ensureSpace(boxH + 8);
    const y0 = this.y - boxH;
    this.rectFill(MARGIN_X, y0, CONTENT_W, boxH, bg[0], bg[1], bg[2]);
    this.rectStroke(MARGIN_X, y0, CONTENT_W, boxH, 0.78, 0.83, 0.9, 0.6);
    this.text(MARGIN_X + 9, y0 + boxH - 12, label, 7.8, 'F2', 0.12, 0.18, 0.28);
    lines.forEach((ln, i) => {
      this.text(MARGIN_X + 9, y0 + boxH - 23 - i * 10.5, ln, 7.6, 'F1', 0.2, 0.25, 0.33);
    });
    this.y = y0 - 8;
  }

  public finalize(): { bytes: Uint8Array; pageCount: number } {
    if (this.cur.length > 0) {
      this.pages.push(this.cur);
      this.cur = [];
    }
    const pageCount = this.pages.length;
    // Stamp running footers with accurate Page X of Y
    for (let i = 0; i < pageCount; i++) {
      const p = this.pages[i]!;
      p.push(
        `0.50 w 0.820 0.850 0.900 RG ${MARGIN_X} 32 m ${PAGE_W - MARGIN_X} 32 l S`,
      );
      p.push(
        `BT /F1 7.00 Tf 0.450 0.500 0.580 rg 1 0 0 1 ${MARGIN_X} 21 Tm (Generated deterministically in meters Y-up | Meraki Forge Parametric Engineering Suite) Tj ET`,
      );
      const pgTxt = `Page ${i + 1} of ${pageCount}`;
      const px = PAGE_W - MARGIN_X - pgTxt.length * 4.1;
      p.push(
        `BT /F3 7.20 Tf 0.350 0.410 0.500 rg 1 0 0 1 ${px.toFixed(2)} 21 Tm (${pgTxt}) Tj ET`,
      );
    }

    // Assemble standard PDF 1.4 binary with exact byte offsets in xref
    const objects: string[] = [];
    const addObj = (body: string): number => {
      objects.push(body);
      return objects.length;
    };

    const catalogId = addObj(''); // placeholder 1
    const pagesId = addObj(''); // placeholder 2
    const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const f3Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
    const f4Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');

    const pageIds: number[] = [];
    for (let i = 0; i < pageCount; i++) {
      const streamData = this.pages[i]!.join('\n');
      const contentId = addObj(`<< /Length ${streamData.length} >>\nstream\n${streamData}\nendstream`);
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R /F3 ${f3Id} 0 R /F4 ${f4Id} 0 R >> >> /Contents ${contentId} 0 R >>`,
      );
      pageIds.push(pageId);
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>`;

    const chunks: string[] = ['%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'];
    const offsets: number[] = [0];
    let byteCursor = chunks[0]!.length;

    for (let i = 0; i < objects.length; i++) {
      offsets.push(byteCursor);
      const entry = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
      chunks.push(entry);
      byteCursor += entry.length;
    }

    const xrefOffset = byteCursor;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xref += `${String(offsets[i]!).padStart(10, '0')} 00000 n \n`;
    }
    const trailer = `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(xref, trailer);

    const fullStr = chunks.join('');
    const bytes = new Uint8Array(fullStr.length);
    for (let i = 0; i < fullStr.length; i++) {
      bytes[i] = fullStr.charCodeAt(i) & 0xff;
    }
    return { bytes, pageCount };
  }
}

function statusAccent(status: string): [number, number, number] {
  if (status === 'PASS' || status === 'NOMINAL') return [0.1, 0.65, 0.36];
  if (status === 'WARN' || status === 'WARNING_DRIFT' || status === 'ELASTIC_LOAD') {
    return [0.88, 0.56, 0.1];
  }
  return [0.82, 0.2, 0.2];
}

function formatUsd(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/**
 * Generates a deterministic, standards-compliant PDF 1.4 structural engineering
 * & bill-of-materials summary report directly in memory (zero external runtime deps).
 */
export function buildEngineeringPdfReport(input: EngineeringPdfReportInput): GeneratedPdfReport {
  const {
    recipe,
    colliders,
    sanityGate,
    vrmAnchors = recipe.vrmAnchors ?? [],
    partSockets = recipe.partSockets ?? [],
    attachedAssemblies = [],
    houseSnapshot = null,
  } = input;

  const exportedDate = (input.exportedAtIso ?? new Date().toISOString()).slice(0, 10);
  const docId = `MF-${Math.abs(Math.floor(recipe.seed)).toString(36).toUpperCase().padStart(5, '0')}`;
  const doc = new PdfCanvasBuilder(
    `${recipe.name} (${recipe.customAssetId ?? recipe.family})`,
    docId,
    exportedDate,
  );

  // Executive Title Block
  doc.y -= 10;
  doc.text(MARGIN_X, doc.y, truncateText(recipe.name, 56), 15.5, 'F2', 0.06, 0.09, 0.14);
  doc.textRight(PAGE_W - MARGIN_X, doc.y + 1, `SANITY GATE: ${sanityGate.overall}`, 9.5, 'F2', ...statusAccent(sanityGate.overall));
  doc.y -= 13;
  doc.text(
    MARGIN_X,
    doc.y,
    `Asset ID: ${recipe.customAssetId ?? recipe.family} | Family: ${recipe.family} | Preset: ${recipe.presetId} | Seed: ${recipe.seed} | Units: Meters Y-Up`,
    7.6,
    'F3',
    0.38,
    0.44,
    0.53,
  );
  doc.y -= 12;

  const b = sanityGate.boundsM;
  doc.kpiRow([
    {
      label: 'BOUNDING ENVELOPE',
      value: `${b.w.toFixed(2)} x ${b.h.toFixed(2)} x ${b.d.toFixed(2)} m`,
      note: `minY ${(b.minY * 1000).toFixed(2)} mm`,
      accent: [0.22, 0.48, 0.85],
    },
    {
      label: 'COMPLEXITY BUDGET',
      value: `${sanityGate.triangles.toLocaleString('en-US')} tris`,
      note: `${sanityGate.drawCalls} draw calls`,
      accent: [0.97, 0.4, 0.08],
    },
    {
      label: 'MASS & COLLIDER FIT',
      value: `${recipe.physicsParams.massKg.toFixed(1)} kg`,
      note: `${sanityGate.tightnessRatioPct.toFixed(0)}% tight | ${colliders.primitives.length} prims`,
      accent: [0.16, 0.62, 0.42],
    },
    {
      label: houseSnapshot ? 'ESTIMATED BUILD BOM' : 'SOCKET COVERAGE',
      value: houseSnapshot
        ? formatUsd(houseSnapshot.totalEstimatedUsd)
        : `${vrmAnchors.length} VRM / ${partSockets.length} Mech`,
      note: houseSnapshot
        ? `${houseSnapshot.storyCount}F | ${houseSnapshot.roomCount} Rms | ${houseSnapshot.floorAreaSqFt.toLocaleString('en-US')} sq ft`
        : `${attachedAssemblies.length} snapped children`,
      accent: houseSnapshot ? [0.1, 0.62, 0.36] : [0.46, 0.38, 0.82],
    },
  ]);

  // 1. Pre-Export Sanity Gate 7-Check Audit
  doc.sectionHeading('1. Pre-Export Sanity Gate Audit', `${sanityGate.checks.length} Engineering Checks`);
  doc.table(
    ['Check', 'Status', 'Diagnostic Detail'],
    [0.29, 0.11, 0.6],
    sanityGate.checks.map((c) => [c.label, c.status, c.detail]),
    { rowHeight: 14 },
  );

  // 2. House Structural Engineering Telemetry (when House Builder is active)
  if (houseSnapshot) {
    doc.sectionHeading(
      '2. Structural Engineering & Disaster Load Telemetry',
      `ASCE 7 / IRC / ASCE 24 | ${houseSnapshot.stageLabel}`,
    );
    doc.kpiRow([
      {
        label: 'STRUCTURAL STATUS',
        value: houseSnapshot.structuralStatus.replace('_', ' '),
        note: `Utilization ${houseSnapshot.safetyUtilizationPct}%`,
        accent: statusAccent(houseSnapshot.structuralStatus),
      },
      {
        label: 'SEISMIC DEMAND',
        value: `${houseSnapshot.baseShearKn.toFixed(1)} kN`,
        note: `Cap ${houseSnapshot.shearCapacityKn.toFixed(1)} kN | M ${houseSnapshot.quakeMagnitude.toFixed(1)}`,
        accent: [0.85, 0.38, 0.12],
      },
      {
        label: 'WIND UPLIFT',
        value: `${houseSnapshot.roofUpliftLbs.toLocaleString('en-US')} lbs`,
        note: `Cap ${houseSnapshot.trussTieCapacityLbs.toLocaleString('en-US')} lbs | Cat ${houseSnapshot.stormCategory}`,
        accent: [0.18, 0.5, 0.82],
      },
      {
        label: 'UTILITY MICROGRID',
        value: `${houseSnapshot.houseLoadKw.toFixed(2)} kW Load`,
        note: `PV ${houseSnapshot.solarKw.toFixed(1)} kW | Batt ${houseSnapshot.batterySocPct}%`,
        accent: [0.1, 0.62, 0.45],
      },
    ]);

    doc.table(
      ['Load Case / System', 'Current Reading', 'Design Capacity / Spec', 'Status'],
      [0.28, 0.25, 0.32, 0.15],
      [
        [
          'Peak Ground Accel (PGA)',
          `${houseSnapshot.pgaG.toFixed(2)} g`,
          `Inter-Story Drift: ${houseSnapshot.interStoryDriftPct.toFixed(2)}% (<= 2.00% limit)`,
          houseSnapshot.interStoryDriftPct > 2 ? 'WARN' : 'PASS',
        ],
        [
          'Hurricane Wind Load',
          `${houseSnapshot.windSpeedMph} mph (${houseSnapshot.windPressurePsf.toFixed(1)} psf)`,
          houseSnapshot.seismicStormRetrofit ? 'Simpson HD3B + H2.5AZ Straps' : 'Standard Toe-Nailed Plate',
          houseSnapshot.roofUpliftLbs > houseSnapshot.trussTieCapacityLbs ? 'FAIL' : 'PASS',
        ],
        [
          'Hydrostatic Flood',
          `${houseSnapshot.floodDepthM.toFixed(2)} m standing depth`,
          houseSnapshot.waterMainStatus,
          houseSnapshot.floodDepthM >= 0.9 ? 'WARN' : 'PASS',
        ],
        [
          'Fire / Thermal State',
          houseSnapshot.fireMode.toUpperCase(),
          houseSnapshot.fireAlarmStatus,
          houseSnapshot.fireMode === 'none' ? 'PASS' : 'WARN',
        ],
        [
          'Power & Backup Circuit',
          houseSnapshot.gridOnline ? '200A Grid Online' : 'Grid Offline',
          houseSnapshot.powerStatusLabel,
          houseSnapshot.gridOnline || houseSnapshot.solarBatteryInstalled ? 'PASS' : 'WARN',
        ],
        [
          'Architectural Envelope',
          houseSnapshot.windowStyleLabel,
          `${houseSnapshot.doorStyleLabel} | ${houseSnapshot.lockStyleLabel}`,
          'PASS',
        ],
      ],
    );

    doc.callout('ENGINEERING ADVISORY & RETROFIT ASSESSMENT', houseSnapshot.engineeringAdvisory);

    // 3. Itemized Home Depot Bill of Materials
    doc.sectionHeading(
      '3. Itemized Bill of Materials (BOM) & Takeoff Summary',
      `Total Estimated: ${formatUsd(houseSnapshot.totalEstimatedUsd)} USD`,
    );
    const bomRows = houseSnapshot.bomItems.map((it) => [
      it.skuCategory,
      it.itemLabel,
      `${it.quantity.toLocaleString('en-US')} ${it.unit}`,
      formatUsd(it.quantity > 0 ? it.lineTotalUsd / it.quantity : 0),
      formatUsd(it.lineTotalUsd),
    ]);
    bomRows.push([
      'TOTAL',
      `${houseSnapshot.storyCount}F ${houseSnapshot.wingModeLabel} | ${houseSnapshot.studCount2x4} studs | ${houseSnapshot.concreteBags80Lb} bags concrete | ${houseSnapshot.romexAndPexFeet} ft MEP`,
      `${houseSnapshot.roomCount} rooms`,
      '-',
      formatUsd(houseSnapshot.totalEstimatedUsd),
    ]);
    doc.table(
      ['Category', 'Line Item Specification', 'Qty / Unit', 'Unit $', 'Total $'],
      [0.19, 0.43, 0.16, 0.1, 0.12],
      bomRows,
      { rightAlignCols: [2, 3, 4], rowHeight: 14 },
    );

    // 4. Multi-Floor Architectural Room Schedule
    doc.sectionHeading(
      '4. Multi-Floor Architectural Room Schedule',
      `${houseSnapshot.roomSchedule.length} Programmed Zones | ${houseSnapshot.floorAreaSqFt.toLocaleString('en-US')} sq ft`,
    );
    doc.table(
      ['Floor', 'Slot ID', 'Architectural Zone', 'Programmed Room', 'Size (m)', 'Area'],
      [0.08, 0.19, 0.2, 0.27, 0.14, 0.12],
      houseSnapshot.roomSchedule.map((r) => [
        `F${r.floor}`,
        r.slotId,
        r.zoneLabel,
        r.hasStairCore ? `${r.roomLabel} [Stair]` : r.roomLabel,
        `${r.widthM.toFixed(1)} x ${r.depthM.toFixed(1)}`,
        `${r.areaSqFt} sf`,
      ]),
      { rightAlignCols: [5], rowHeight: 13.5 },
    );
  } else {
    // Generic Asset Engineering Spec, PBR Material Schedule & Physics Colliders
    doc.sectionHeading('2. Material, Physics & Audio Specification', `Preset: ${recipe.materialParams.preset}`);
    doc.table(
      ['Subsystem', 'Parameter', 'Value', 'Notes'],
      [0.2, 0.28, 0.22, 0.3],
      [
        ['Material PBR', 'Base / Accent Albedo', `${recipe.materialParams.baseColor} / ${recipe.materialParams.accentColor}`, `Preset: ${recipe.materialParams.preset}`],
        ['Surface Optics', 'Roughness / Metalness', `${recipe.materialParams.roughness.toFixed(2)} / ${recipe.materialParams.metalness.toFixed(2)}`, `Clearcoat ${recipe.materialParams.clearcoat.toFixed(2)} | Wear ${recipe.materialParams.wear.toFixed(2)}`],
        ['Tier Construction', 'Wall / Explode Offset', `${(recipe.constructionTiers.wallThicknessM * 1000).toFixed(1)} mm / ${(recipe.constructionTiers.explodeM * 100).toFixed(1)} cm`, recipe.constructionTiers.showInternalFrame ? 'Internal Frame Visible' : 'Shell Only'],
        ['Rigid Physics', 'Mass / Friction / Bounce', `${recipe.physicsParams.massKg.toFixed(1)} kg | u=${recipe.physicsParams.friction.toFixed(2)}`, `Restitution ${recipe.physicsParams.restitution.toFixed(2)} | Damping ${recipe.physicsParams.damping.toFixed(2)}`],
        ['Collider Volume', 'Strategy / Tightness', `${colliders.strategy} | ${colliders.tightnessRatioPct.toFixed(1)}%`, `${colliders.totalColliderVolumeM3.toFixed(3)} m^3 vs ${colliders.meshBboxVolumeM3.toFixed(3)} m^3 bbox`],
        ['Procedural Foley', 'Profile / Pitch', `${recipe.audioParams.profile} | ${recipe.audioParams.baseFreqHz.toFixed(0)} Hz`, `Resonance ${recipe.audioParams.resonance.toFixed(2)} | Decay ${recipe.audioParams.decaySec.toFixed(2)} s`],
      ],
    );

    const paramRows = Object.entries(recipe.geometryParams).map(([k, v]) => [
      k,
      Number.isFinite(v) ? (Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(3)) : String(v),
    ]);
    if (paramRows.length > 0) {
      doc.sectionHeading('3. Parametric Recipe Geometry Parameters', `${paramRows.length} Deterministic Inputs`);
      doc.table(
        ['Parameter Key', 'Value'],
        [0.62, 0.38],
        paramRows,
        { rightAlignCols: [1], maxRows: 24, rowHeight: 13 },
      );
    }

    // Bill-of-Materials / Collider Primitive Manifest
    doc.sectionHeading('4. Collider Primitive Schedule', `${colliders.primitives.length} Auto-Synthesized Shapes`);
    doc.table(
      ['#', 'Primitive Type', 'Local Center (m)', 'Dimensions / Extents'],
      [0.07, 0.18, 0.33, 0.42],
      colliders.primitives.map((p, idx) => {
        if (p.type === 'box') {
          return [
            String(idx + 1),
            'OBB Box',
            `${p.center[0].toFixed(2)}, ${p.center[1].toFixed(2)}, ${p.center[2].toFixed(2)}`,
            `${(p.halfExtents[0] * 2).toFixed(2)} x ${(p.halfExtents[1] * 2).toFixed(2)} x ${(p.halfExtents[2] * 2).toFixed(2)} m`,
          ];
        }
        if (p.type === 'capsule') {
          return [
            String(idx + 1),
            'Capsule',
            `${p.center[0].toFixed(2)}, ${p.center[1].toFixed(2)}, ${p.center[2].toFixed(2)}`,
            `r=${p.radius.toFixed(2)} m, h=${(p.halfHeight * 2).toFixed(2)} m`,
          ];
        }
        if (p.type === 'sphere') {
          return [
            String(idx + 1),
            'Sphere',
            `${p.center[0].toFixed(2)}, ${p.center[1].toFixed(2)}, ${p.center[2].toFixed(2)}`,
            `r=${p.radius.toFixed(2)} m`,
          ];
        }
        if (p.type === 'heightfield') {
          return [
            String(idx + 1),
            'Heightfield',
            '0.00, 0.00, 0.00',
            `${p.cols}x${p.rows} grid (${p.widthM.toFixed(1)} x ${p.depthM.toFixed(1)} m)`,
          ];
        }
        return [
          String(idx + 1),
          'Convex Hull',
          'Centroid',
          `${p.vertices.length} hull vertices`,
        ];
      }),
      { maxRows: 24, rowHeight: 13 },
    );
  }

  // VRM 1.0 Interaction Sockets
  if (vrmAnchors.length > 0) {
    doc.sectionHeading('5. VRM 1.0 Humanoid Interaction Sockets', `${vrmAnchors.length} Grounded Anchors (1.70m ref)`);
    doc.table(
      ['Anchor ID', 'Role', 'VRM Bone', 'Grip Pose', 'Position (X, Y, Z m)'],
      [0.26, 0.2, 0.16, 0.14, 0.24],
      vrmAnchors.map((a) => [
        a.id,
        a.role,
        a.vrmBone ?? '-',
        a.gripPose ?? '-',
        `${a.position[0].toFixed(2)}, ${a.position[1].toFixed(2)}, ${a.position[2].toFixed(2)}`,
      ]),
      { rightAlignCols: [4], maxRows: 28, rowHeight: 13 },
    );
  }

  // Mechanical / Electrical Part Mating Sockets
  if (partSockets.length > 0) {
    doc.sectionHeading('6. Mechanical & Utility Part-Mating Sockets', `${partSockets.length} Sockets`);
    doc.table(
      ['Socket ID', 'Role', 'Position (m)', 'Axis Normal', 'Connects To'],
      [0.25, 0.13, 0.21, 0.19, 0.22],
      partSockets.map((s) => [
        s.socketId,
        s.role,
        `${s.position[0].toFixed(2)}, ${s.position[1].toFixed(2)}, ${s.position[2].toFixed(2)}`,
        `${s.axis[0].toFixed(2)}, ${s.axis[1].toFixed(2)}, ${s.axis[2].toFixed(2)}`,
        s.connectsToId ?? s.protocol ?? 'Universal',
      ]),
      { rightAlignCols: [2, 3], maxRows: 28, rowHeight: 13 },
    );
  }

  // Attached Multi-Asset Assembly Manifest
  if (attachedAssemblies.length > 0) {
    doc.sectionHeading('7. Snapped Sub-Assembly Manifest', `${attachedAssemblies.length} Attached Parts`);
    doc.table(
      ['Child Asset ID', 'Display Label', 'Socket ID', 'Parent Socket'],
      [0.26, 0.34, 0.2, 0.2],
      attachedAssemblies.map((ch) => [
        ch.childAssetId,
        ch.childLabel,
        ch.childSocketId,
        ch.hostSocketId,
      ]),
      { rowHeight: 13 },
    );
  }

  const { bytes, pageCount } = doc.finalize();
  const filename = `${slugifyName(recipe.name)}_seed${recipe.seed}_engineering_report.pdf`;
  return {
    filename,
    bytes,
    pageCount,
    byteLength: bytes.byteLength,
  };
}

export function triggerEngineeringPdfDownload(input: EngineeringPdfReportInput): GeneratedPdfReport {
  const report = buildEngineeringPdfReport(input);
  if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
    const ab = new ArrayBuffer(report.bytes.byteLength);
    new Uint8Array(ab).set(report.bytes);
    const blob = new Blob([ab], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = report.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  return report;
}
