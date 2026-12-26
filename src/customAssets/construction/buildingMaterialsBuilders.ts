import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { ProceduralRecipe } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  ConstructionBatcher,
  createConstructionMaterials,
  finalizeConstructionAsset,
  HOUSE_DIMS,
  makeSocket,
} from './constructionCommon';

/** 1. Dimensional Lumber & Stud Bundle (2x4 SPF, 2x6 Framing, 4x4 Pressure-Treated) */
export function buildLumberRackAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_lumber_rack_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const w = kind === 2 ? 0.089 : 0.089;
  const h = kind === 2 ? 0.089 : kind === 1 ? 0.038 : 0.038;
  const len = kind === 1 ? 3.05 : 2.44;
  const cols = kind === 2 ? 4 : kind === 1 ? 5 : 6;
  const rows = kind === 2 ? 3 : 6;
  const woodBase = kind === 2 ? '#8f8c68' : kind === 1 ? '#d4ad75' : '#dfc092';

  // Dunnage stickers under bundle
  for (const sz of [-len * 0.34, 0, len * 0.34]) {
    b.addBox('wood', '#a17c50', cols * (w + 0.014), 0.045, 0.08, 0, 0.0225, sz);
  }
  const bundleW = cols * (w + 0.014);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tint = hash01(r * 13 + c, recipe.seed) > 0.5 ? woodBase : (kind === 2 ? '#7c7b59' : '#cfa66c');
      const x = -bundleW * 0.5 + (c + 0.5) * (w + 0.014);
      const y = 0.045 + (r + 0.5) * (h + 0.004);
      b.addBox('wood', tint, w, h, len, x, y, 0);
    }
  }
  // Galvanized steel strapping bands + Home Depot style orange UPC tag
  const bundleH = rows * (h + 0.004);
  for (const sz of [-len * 0.28, len * 0.28]) {
    b.addBox('metal', '#384049', bundleW + 0.03, bundleH + 0.016, 0.022, 0, 0.045 + bundleH * 0.5, sz);
  }
  b.addBox('matte', '#f97316', 0.14, 0.09, 0.008, bundleW * 0.25, 0.045 + bundleH * 0.65, len * 0.5 + 0.006);

  b.flush(body, mats, dGeo, 'lumber_bundle');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('lumber_plug', 'wall_framing_plate', 'plug', 'Nominal Stud Bundle End', 'IRC 2x4 @ 16" OC Stud Plate', [0, 0.045, 0], [0, -1, 0], 'const_house_kit_v1'),
  ]);
}

/**
 * Procedural 512×1024 face albedo + 256×512 micro-relief bump map for 4×8 Plywood, ZIP-System OSB & Gypsum Drywall.
 * Guarded for headless Node/Vitest execution (`typeof document !== 'undefined'`).
 */
function makeSheetFaceTextures(
  kind: number,
  subGrade: number,
  edgeProfile: number,
  seed: number,
): { map: THREE.CanvasTexture | null; bumpMap: THREE.CanvasTexture | null } {
  if (typeof document === 'undefined') return { map: null, bumpMap: null };

  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d');
  if (!ctx || !bCtx) return { map: null, bumpMap: null };

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 512);

  if (kind === 0 && subGrade === 3) {
    // Foil Radiant-Barrier Roof Sheathing face (diamond embossed silver-aluminum vapor-perforated foil)
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#d8dee6');
    grad.addColorStop(0.5, '#eef2f7');
    grad.addColorStop(1, '#c5cdd8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(110,122,138,0.28)';
    ctx.lineWidth = 1;
    for (let d = -h; d < w + h; d += 22) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h * 0.5, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d - h * 0.5, h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(42,50,62,0.55)';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SOLAR RADIANT BARRIER · APA 24/16 ROOF DECK', w * 0.5, h * 0.52);
  } else if (kind === 0) {
    // Rotary-peeled Plywood Veneer (0=CDX Douglas Fir/SYP, 1=Sanded Birch Cabinet, 2=Pressure-Treated Marine)
    const palette =
      subGrade === 1
        ? { baseR: 236, baseG: 211, baseB: 174, ringR: 196, ringG: 160, ringB: 114, contrast: 0.55 }
        : subGrade === 2
          ? { baseR: 174, baseG: 168, baseB: 118, ringR: 122, ringG: 118, ringB: 76, contrast: 0.92 }
          : { baseR: 220, baseG: 176, baseB: 120, ringR: 166, ringG: 114, ringB: 63, contrast: 1.0 };

    // Knot / cathedral centers for realistic rotary-peeled veneer figure
    const knotCount = subGrade === 1 ? 1 : 4;
    const knots: Array<{ x: number; y: number; r: number }> = [];
    for (let k = 0; k < knotCount; k++) {
      knots.push({
        x: (0.16 + hash01(k * 7 + 1, seed) * 0.68) * w,
        y: (0.12 + hash01(k * 7 + 3, seed) * 0.76) * h,
        r: subGrade === 1 ? 8 : 11 + hash01(k * 7 + 5, seed) * 14,
      });
    }

    const img = ctx.createImageData(w, h);
    const data = img.data;
    const c1x = (0.28 + hash01(41, seed) * 0.44) * w;
    const c1y = (0.24 + hash01(43, seed) * 0.52) * h;
    const c2x = (0.22 + hash01(47, seed) * 0.56) * w;
    const c2y = (0.58 + hash01(53, seed) * 0.34) * h;

    for (let y = 0; y < h; y++) {
      const ny = y / h;
      const sway = Math.sin(ny * 7.2 + seed * 0.13) * 28 + Math.sin(ny * 17.5) * 9;
      for (let x = 0; x < w; x++) {
        let wx = x + sway;
        // Deflect grain fibers smoothly around knots
        for (let k = 0; k < knots.length; k++) {
          const kn = knots[k]!;
          const dx = x - kn.x;
          const dy = (y - kn.y) * 0.38;
          const d2 = dx * dx + dy * dy;
          const rad2 = (kn.r * 3.4) * (kn.r * 3.4);
          if (d2 < rad2) {
            const pull = (1 - d2 / rad2) * kn.r * 1.65;
            wx += dx >= 0 ? pull : -pull;
          }
        }

        // Dual rotary cathedral flame lobes stretched along the 8-ft (Y) axis
        const d1 = Math.hypot((wx - c1x) * 1.85, (y - c1y) * 0.24);
        const d2 = Math.hypot((wx - c2x) * 1.65, (y - c2y) * 0.21);
        const cathedral = Math.sin(d1 * 0.085) * 0.55 + Math.sin(d2 * 0.072 + 1.4) * 0.45;
        const fineFiber = Math.sin(wx * 0.42 + Math.sin(y * 0.03) * 2.2) * 0.18;
        const ring01 = Math.pow(Math.max(0, Math.min(1, 0.5 + (cathedral + fineFiber) * 0.46 * palette.contrast)), 1.35);

        const idx = (y * w + x) * 4;
        data[idx] = Math.round(palette.baseR + (palette.ringR - palette.baseR) * ring01);
        data[idx + 1] = Math.round(palette.baseG + (palette.ringG - palette.baseG) * ring01);
        data[idx + 2] = Math.round(palette.baseB + (palette.ringB - palette.baseB) * ring01);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Draw natural pine knots (CDX & Marine) + iconic boat-shaped ("football") rotary veneer repair patches
    if (subGrade !== 1) {
      for (let k = 0; k < knots.length; k++) {
        const kn = knots[k]!;
        const kg = ctx.createRadialGradient(kn.x, kn.y, 1, kn.x, kn.y, kn.r * 1.25);
        kg.addColorStop(0, '#3a2212');
        kg.addColorStop(0.55, '#5c381e');
        kg.addColorStop(1, 'rgba(130,86,46,0)');
        ctx.fillStyle = kg;
        ctx.beginPath();
        ctx.ellipse(kn.x, kn.y, kn.r * 0.85, kn.r * 1.35, 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      // 2 boat-shaped football veneer repair plugs
      for (let p = 0; p < 2; p++) {
        const px = (0.24 + hash01(p * 11 + 71, seed) * 0.52) * w;
        const py = (0.22 + hash01(p * 11 + 73, seed) * 0.58) * h;
        ctx.save();
        ctx.translate(px, py);
        ctx.beginPath();
        ctx.moveTo(0, -26);
        ctx.quadraticCurveTo(13, 0, 0, 26);
        ctx.quadraticCurveTo(-13, 0, 0, -26);
        ctx.fillStyle = subGrade === 2 ? '#989468' : '#cfa068';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(88,54,26,0.55)';
        ctx.stroke();
        ctx.restore();
      }
    }

    //Pressure-treated incising marks for UC4A / treated ply
    if (subGrade === 2) {
      ctx.fillStyle = 'rgba(54,52,32,0.42)';
      for (let iy = 24; iy < h - 24; iy += 36) {
        for (let ix = 22; ix < w - 22; ix += 28) {
          ctx.fillRect(ix + (iy % 72 === 0 ? 10 : 0), iy, 2, 10);
        }
      }
    }

    // Framer's 16" & 24" OC stud/joist layout reference marks across 8-ft length (96 in)
    if (subGrade !== 1) {
      ctx.strokeStyle = 'rgba(38,28,20,0.24)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 1.3;
      for (const inchMark of [16, 24, 32, 48, 64, 72, 80]) {
        const yy = (inchMark / 96) * h;
        ctx.beginPath();
        ctx.moveTo(10, yy);
        ctx.lineTo(w - 10, yy);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Authentic black-ink APA Rated Sheathing / Hardwood Mill Grade Stamp
    const stampX = w * 0.5;
    const stampY = h * 0.68;
    ctx.save();
    ctx.translate(stampX, stampY);
    ctx.strokeStyle = 'rgba(28,24,20,0.74)';
    ctx.fillStyle = 'rgba(28,24,20,0.74)';
    if (subGrade === 1) {
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-115, -24, 230, 48);
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('B-2 ROTARY BIRCH CABINET PLY', 0, -4);
      ctx.font = '11px monospace';
      ctx.fillText('CARB PHASE 2 · INTERIOR HARDWOOD', 0, 14);
    } else {
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-126, -46, 252, 92);
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-120, -40, 240, 80);
      ctx.font = 'bold 21px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('APA', -108, -15);
      ctx.font = 'bold 13px monospace';
      ctx.fillText(edgeProfile === 1 ? 'RATED STURD-I-FLOOR' : 'RATED SHEATHING', -54, -22);
      ctx.font = 'bold 14px monospace';
      ctx.fillText(edgeProfile === 1 ? '24 oc · T&G SUBFLOOR' : '24/16 · SIZED FOR SPACING', -54, -5);
      ctx.font = '12px monospace';
      ctx.fillText(
        subGrade === 2
          ? 'MARINE / UC4A TREATED · EXT · PS 1-19'
          : 'EXPOSURE 1 · 23/32 CAT · PS 1-19 · MILL 412',
        -108,
        16,
      );
      ctx.font = 'bold 11px monospace';
      ctx.fillText(edgeProfile === 1 ? 'STRENGTH AXIS ↑↑ · THIS SIDE UP' : 'PRP-108 · C-D PLUGGED · USA', -108, 33);
    }
    ctx.restore();

    // Subtle wood grain micro-relief on bumpMap
    for (let by = 0; by < 512; by++) {
      const v = Math.floor(128 + Math.sin(by * 0.28) * 18 + (hash01(by, seed + 91) - 0.5) * 22);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(0, by, 256, 1);
    }
  } else if (kind === 1) {
    // Huber ZIP System® Structural OSB Sheathing (subGrade 0 = 7/16" Forest-Green Wall, 1 = 1/2" Terra-Cotta Roof)
    const isRoofRed = subGrade === 1;
    ctx.fillStyle = isRoofRed ? '#964232' : '#3c6e49';
    ctx.fillRect(0, 0, w, h);

    // Subtle underlying OSB wood-flake emboss texture bleeding faintly through resin weather overlay
    for (let i = 0; i < 1800; i++) {
      const fx = hash01(i * 3, seed + 17) * w;
      const fy = hash01(i * 3 + 1, seed + 19) * h;
      const fw = 8 + hash01(i, seed + 23) * 18;
      const fh = 3 + hash01(i, seed + 29) * 6;
      const ang = hash01(i, seed + 31) * Math.PI;
      const delta = hash01(i, seed + 37) > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(ang);
      ctx.fillStyle = delta;
      ctx.fillRect(-fw * 0.5, -fh * 0.5, fw, fh);
      ctx.restore();

      bCtx.save();
      bCtx.translate(fx * 0.5, fy * 0.5);
      bCtx.rotate(ang);
      bCtx.fillStyle = hash01(i, seed + 41) > 0.5 ? '#969696' : '#6c6c6c';
      bCtx.fillRect(-fw * 0.25, -fh * 0.25, fw * 0.5, fh * 0.5);
      bCtx.restore();
    }

    // Factory black 16" & 24" OC stud/rafter nailing lines + fastener bullseye marks
    ctx.strokeStyle = 'rgba(18,22,20,0.62)';
    ctx.fillStyle = 'rgba(18,22,20,0.68)';
    ctx.lineWidth = 1.6;
    for (const colIn of [16, 24, 32]) {
      const xx = (colIn / 48) * w;
      ctx.setLineDash(colIn === 24 ? [12, 8] : []);
      ctx.beginPath();
      ctx.moveTo(xx, 0);
      ctx.lineTo(xx, h);
      ctx.stroke();
    }
    for (const rowIn of [16, 24, 32, 48, 64, 72, 80]) {
      const yy = (rowIn / 96) * h;
      ctx.setLineDash(rowIn % 24 === 0 ? [12, 8] : []);
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(w, yy);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Perimeter & field nail target crosses every 12 in
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    for (let ry = 32; ry < h; ry += 128) {
      for (const cx of [18, (16 / 48) * w, (32 / 48) * w, w - 18]) {
        ctx.fillText('+', cx, ry + 4);
      }
    }

    // Stenciled ZIP SYSTEM® branding & APA code stamp
    for (const sy of [h * 0.28, h * 0.72]) {
      ctx.save();
      ctx.translate(w * 0.5, sy);
      ctx.strokeStyle = 'rgba(16,20,18,0.78)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(-124, -34, 248, 68);
      ctx.font = 'bold 22px monospace';
      ctx.fillText('ZIP SYSTEM®', 0, -6);
      ctx.font = 'bold 12px monospace';
      ctx.fillText(
        isRoofRed ? '1/2" ROOF & WALL SHEATHING · APA 32/16' : '7/16" STRUCTURAL SHEATHING · APA 24/16',
        0,
        14,
      );
      ctx.font = '11px monospace';
      ctx.fillText('INTEGRATED WRB & AIR BARRIER · EXP 1', 0, 28);
      ctx.restore();
    }

    // Optional factory demo black ZIP acrylic seam flashing tape along one edge when edgeProfile === 1
    if (edgeProfile === 1) {
      ctx.fillStyle = '#14181f';
      ctx.fillRect(0, 0, 42, h);
      ctx.save();
      ctx.translate(22, h * 0.5);
      ctx.rotate(-Math.PI * 0.5);
      ctx.fillStyle = 'rgba(220,228,238,0.75)';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ZIP SYSTEM™ FLASHING TAPE · ROLL FIRMLY ·   ZIP SYSTEM™ FLASHING TAPE', 0, 4);
      ctx.restore();
    }
  } else {
    // Gypsum Drywall & Cement Backer Board (0=Ivory 1/2", 1=Type-X 5/8" Firecode, 2=Mold-Tough Purple, 3=Gray Cement Backer)
    const paperCol =
      subGrade === 2
        ? '#8b689c'
        : subGrade === 3
          ? '#969ca3'
          : subGrade === 1
            ? '#e7e1d5'
            : '#eaecf0';
    ctx.fillStyle = paperCol;
    ctx.fillRect(0, 0, w, h);

    if (subGrade === 3) {
      // Alkaline-resistant fiberglass mesh grid on Cement Tile Backer Board
      ctx.strokeStyle = 'rgba(62,68,76,0.28)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 10) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 10) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }
    } else {
      // Subtle tapered long-edge recess shading along left & right 8-ft edges
      const leftTaper = ctx.createLinearGradient(0, 0, 34, 0);
      leftTaper.addColorStop(0, 'rgba(30,36,46,0.16)');
      leftTaper.addColorStop(1, 'rgba(30,36,46,0)');
      ctx.fillStyle = leftTaper;
      ctx.fillRect(0, 0, 34, h);

      const rightTaper = ctx.createLinearGradient(w - 34, 0, w, 0);
      rightTaper.addColorStop(0, 'rgba(30,36,46,0)');
      rightTaper.addColorStop(1, 'rgba(30,36,46,0.16)');
      ctx.fillStyle = rightTaper;
      ctx.fillRect(w - 34, 0, 34, h);
    }

    // Printed stud screw guide marks at 16" & 32" across width
    ctx.fillStyle = 'rgba(30,41,59,0.52)';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    for (let sy = 48; sy < h - 32; sy += 96) {
      ctx.fillText('×', (16 / 48) * w, sy);
      ctx.fillText('×', (24 / 48) * w, sy);
      ctx.fillText('×', (32 / 48) * w, sy);
    }

    // End-binding blue/purple tape strips visible along top & bottom 4-ft ends
    const tapeHex = subGrade === 1 ? '#b91c1c' : subGrade === 2 ? '#581c87' : '#1d4ed8';
    ctx.fillStyle = tapeHex;
    ctx.fillRect(0, 0, w, 18);
    ctx.fillRect(0, h - 18, w, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(
      subGrade === 1
        ? '5/8" TYPE-X UL FIRECODE GYPSUM · ASTM C1396'
        : subGrade === 2
          ? '1/2" MOLD-TOUGH MOISTURE & MILDEW BATH PANEL'
          : subGrade === 3
            ? '1/2" CEMENT TILE BACKER BOARD · ANSI A118.9'
            : '1/2" ULTRALIGHT TAPERED-EDGE GYPSUM DRYWALL',
      w * 0.5,
      13,
    );
    ctx.fillText('4 FT × 8 FT · SCORE & SNAP · TAPERED LONG EDGES', w * 0.5, h - 5);

    ctx.fillStyle = 'rgba(30,41,59,0.48)';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(
      subGrade === 1
        ? 'FIRECODE® TYPE-X 1-HR RATED · UL CLASSIFIED'
        : subGrade === 2
          ? 'MOLD-TOUGH® MOISTURE RESISTANT · ASTM D3273'
          : subGrade === 3
            ? 'HARDIE / DUROCK® CEMENT BACKER · WET AREA'
            : 'SHEETROCK® ULTRALIGHT · GREENGUARD GOLD',
      w * 0.5,
      h * 0.5,
    );
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;

  return { map, bumpMap };
}

/**
 * Procedural 512×64 perimeter edge texture showing true multi-ply cross-laminated veneer layers (5/7/9-ply),
 * compressed OSB oriented wood strands + green weather skin, or chalk-white gypsum core.
 */
function makeSheetEdgeTexture(
  kind: number,
  subGrade: number,
  plyCount: number,
  seed: number,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (kind === 0) {
    // True Multi-Ply Cross-Laminated Veneer Edge (alternating long-grain & darker end-grain plies + dark resorcinol glue lines!)
    const plies = Math.max(3, plyCount);
    const plyH = h / plies;
    const lightHex = subGrade === 1 ? '#ebd3ae' : subGrade === 2 ? '#b4ad7c' : '#e2be89';
    const darkHex = subGrade === 1 ? '#b98f5e' : subGrade === 2 ? '#756f48' : '#9c6c3e';

    for (let p = 0; p < plies; p++) {
      const y0 = p * plyH;
      const isCrossBand = p % 2 === 1;
      ctx.fillStyle = isCrossBand ? darkHex : lightHex;
      ctx.fillRect(0, y0, w, Math.ceil(plyH));

      // End-grain pore vertical micro-ticks on cross-band plies, horizontal fiber streaks on long-grain plies
      if (isCrossBand) {
        ctx.fillStyle = 'rgba(54,32,14,0.28)';
        for (let x = 0; x < w; x += 3) {
          if (hash01(p * 197 + x, seed) > 0.35) {
            ctx.fillRect(x, y0 + 1, 1.5, Math.max(1, plyH - 2));
          }
        }
        // Occasional small core void in CDX structural grade (never in Birch/Marine!)
        if (subGrade === 0 && hash01(p * 31, seed + 7) > 0.72) {
          const vx = 40 + hash01(p * 43, seed + 9) * (w - 90);
          ctx.fillStyle = '#2a180c';
          ctx.fillRect(vx, y0 + 1.5, 10, Math.max(2, plyH - 3));
        }
      } else {
        ctx.fillStyle = 'rgba(145,98,52,0.22)';
        for (let s = 0; s < 16; s++) {
          const sx = hash01(p * 89 + s, seed) * w;
          ctx.fillRect(sx, y0 + plyH * 0.4, 28, 1.2);
        }
      }

      // Dark phenolic resorcinol glue line between plies
      if (p > 0) {
        ctx.fillStyle = '#4a2e18';
        ctx.fillRect(0, Math.round(y0) - 1, w, 1.8);
      }
    }
  } else if (kind === 1) {
    // Compressed OSB Wood-Strand Flake Edge + top Forest-Green / Red phenolic weather skin
    ctx.fillStyle = '#a87d48';
    ctx.fillRect(0, 0, w, h);
    const flakeColors = ['#d2a76f', '#b88b52', '#8f6535', '#6f4b24', '#dfc090'];
    for (let i = 0; i < 620; i++) {
      const fx = hash01(i * 2, seed + 101) * w;
      const fy = 6 + hash01(i * 2 + 1, seed + 103) * (h - 6);
      const fw = 10 + hash01(i, seed + 107) * 28;
      const fh = 2.5 + hash01(i, seed + 109) * 5.5;
      ctx.fillStyle = flakeColors[i % flakeColors.length]!;
      ctx.fillRect(fx - fw * 0.5, fy - fh * 0.5, fw, fh);
    }
    // Top weather-resistant overlay skin (y = 0..6 on canvas -> v near 1.0 = top of sheet!)
    ctx.fillStyle = subGrade === 1 ? '#964232' : '#3c6e49';
    ctx.fillRect(0, 0, w, 6);
  } else {
    // Chalk-white crystalline gypsum core (or gray Portland cement core) wrapped in face/back paper
    ctx.fillStyle = subGrade === 3 ? '#868c94' : '#f4f6f8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const gx = hash01(i * 2, seed + 131) * w;
      const gy = hash01(i * 2 + 1, seed + 137) * h;
      ctx.fillStyle = subGrade === 3 ? 'rgba(45,50,58,0.25)' : 'rgba(180,188,198,0.35)';
      ctx.fillRect(gx, gy, 3, 2);
    }
    const wrapHex = subGrade === 2 ? '#7c588e' : '#d8dce2';
    ctx.fillStyle = wrapHex;
    ctx.fillRect(0, 0, w, 4);
    ctx.fillRect(0, h - 4, w, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function pushSheetQuad(
  pos: number[],
  norm: number[],
  uv: number[],
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  n: [number, number, number],
  uv0: [number, number],
  uv1: [number, number],
  uv2: [number, number],
  uv3: [number, number],
): void {
  // Triangle 1: (p0, p1, p2), Triangle 2: (p0, p2, p3) — strictly CCW with outward unit normal n
  pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
  norm.push(...n, ...n, ...n, ...n, ...n, ...n);
  uv.push(...uv0, ...uv1, ...uv2, ...uv0, ...uv2, ...uv3);
}

/**
 * Builds watertight, positive-determinant (`det = +1`) Face & Multi-Ply Edge `BufferGeometry` pairs
 * for a single sheet centered at `(cx, yMid, cz)`, including optional 3D Tongue-and-Groove machined edges.
 */
function buildSingleSheetGeometries(
  w: number,
  h: number,
  l: number,
  edgeProfile: number,
  cx: number,
  yBot: number,
  cz: number,
  includeTongueGroove3D: boolean,
): { faceGeo: THREE.BufferGeometry; edgeGeo: THREE.BufferGeometry } {
  const fPos: number[] = [];
  const fNorm: number[] = [];
  const fUv: number[] = [];

  const ePos: number[] = [];
  const eNorm: number[] = [];
  const eUv: number[] = [];

  const x0 = cx - w * 0.5;
  const x1 = cx + w * 0.5;
  const z0 = cz - l * 0.5;
  const z1 = cz + l * 0.5;
  const y0 = yBot;
  const y1 = yBot + h;

  // Top (+Y) & Bottom (-Y) faces mapped 1:1 to the 4×8 rotary veneer / ZIP / drywall face texture
  pushSheetQuad(
    fPos, fNorm, fUv,
    [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0],
    [0, 1, 0],
    [0, 0], [1, 0], [1, 1], [0, 1],
  );
  pushSheetQuad(
    fPos, fNorm, fUv,
    [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
    [0, -1, 0],
    [0, 1], [1, 1], [1, 0], [0, 0],
  );

  const uRepW = Math.max(1, Number((w / 0.30).toFixed(2)));
  const uRepL = Math.max(1, Number((l / 0.30).toFixed(2)));

  // Front (+Z) & Back (-Z) 4-ft edges (`v: 0..1` maps exact multi-ply thickness bottom-to-top)
  pushSheetQuad(
    ePos, eNorm, eUv,
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
    [0, 0, 1],
    [0, 0], [uRepW, 0], [uRepW, 1], [0, 1],
  );
  pushSheetQuad(
    ePos, eNorm, eUv,
    [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0],
    [0, 0, -1],
    [0, 0], [uRepW, 0], [uRepW, 1], [0, 1],
  );

  if (includeTongueGroove3D && edgeProfile === 1 && h >= 0.012) {
    // True 3D Machined Subfloor Tongue (-X 8-ft edge) & Recessed Groove (+X 8-ft edge)!
    const tOut = 0.008;
    const yt0 = y0 + h * 0.32;
    const yt1 = y0 + h * 0.68;
    const xt = x0 - tOut;

    // Left (-X) Tongue: lower shoulder, tongue underside, tongue outer face, tongue top, upper shoulder + ±Z end caps
    pushSheetQuad(ePos, eNorm, eUv, [x0, y0, z0], [x0, y0, z1], [x0, yt0, z1], [x0, yt0, z0], [-1, 0, 0], [0, 0], [uRepL, 0], [uRepL, 0.32], [0, 0.32]);
    pushSheetQuad(ePos, eNorm, eUv, [xt, yt0, z0], [xt, yt0, z1], [x0, yt0, z1], [x0, yt0, z0], [0, -1, 0], [0, 0.30], [uRepL, 0.30], [uRepL, 0.34], [0, 0.34]);
    pushSheetQuad(ePos, eNorm, eUv, [xt, yt0, z0], [xt, yt0, z1], [xt, yt1, z1], [xt, yt1, z0], [-1, 0, 0], [0, 0.32], [uRepL, 0.32], [uRepL, 0.68], [0, 0.68]);
    pushSheetQuad(ePos, eNorm, eUv, [x0, yt1, z0], [x0, yt1, z1], [xt, yt1, z1], [xt, yt1, z0], [0, 1, 0], [0, 0.66], [uRepL, 0.66], [uRepL, 0.70], [0, 0.70]);
    pushSheetQuad(ePos, eNorm, eUv, [x0, yt1, z0], [x0, yt1, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [0, 0.68], [uRepL, 0.68], [uRepL, 1], [0, 1]);
    pushSheetQuad(ePos, eNorm, eUv, [xt, yt0, z1], [x0, yt0, z1], [x0, yt1, z1], [xt, yt1, z1], [0, 0, 1], [0, 0.32], [0.04, 0.32], [0.04, 0.68], [0, 0.68]);
    pushSheetQuad(ePos, eNorm, eUv, [x0, yt0, z0], [xt, yt0, z0], [xt, yt1, z0], [x0, yt1, z0], [0, 0, -1], [0, 0.32], [0.04, 0.32], [0.04, 0.68], [0, 0.68]);

    // Right (+X) Recessed Groove: lower cheek, groove floor, recessed inner wall, groove ceiling, upper cheek
    const gIn = 0.0085;
    const yg0 = y0 + h * 0.30;
    const yg1 = y0 + h * 0.70;
    const xg = x1 - gIn;
    pushSheetQuad(ePos, eNorm, eUv, [x1, y0, z1], [x1, y0, z0], [x1, yg0, z0], [x1, yg0, z1], [1, 0, 0], [0, 0], [uRepL, 0], [uRepL, 0.30], [0, 0.30]);
    pushSheetQuad(ePos, eNorm, eUv, [xg, yg0, z1], [x1, yg0, z1], [x1, yg0, z0], [xg, yg0, z0], [0, 1, 0], [0, 0.28], [0.04, 0.28], [0.04, 0.32], [0, 0.32]);
    pushSheetQuad(ePos, eNorm, eUv, [xg, yg0, z1], [xg, yg0, z0], [xg, yg1, z0], [xg, yg1, z1], [1, 0, 0], [0, 0.30], [uRepL, 0.30], [uRepL, 0.70], [0, 0.70]);
    pushSheetQuad(ePos, eNorm, eUv, [x1, yg1, z1], [xg, yg1, z1], [xg, yg1, z0], [x1, yg1, z0], [0, -1, 0], [0, 0.68], [0.04, 0.68], [0.04, 0.72], [0, 0.72]);
    pushSheetQuad(ePos, eNorm, eUv, [x1, yg1, z1], [x1, yg1, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [0, 0.70], [uRepL, 0.70], [uRepL, 1], [0, 1]);
  } else {
    // Clean square-cut 8-ft edges
    pushSheetQuad(
      ePos, eNorm, eUv,
      [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1],
      [1, 0, 0],
      [0, 0], [uRepL, 0], [uRepL, 1], [0, 1],
    );
    pushSheetQuad(
      ePos, eNorm, eUv,
      [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0],
      [-1, 0, 0],
      [0, 0], [uRepL, 0], [uRepL, 1], [0, 1],
    );
  }

  const faceGeo = new THREE.BufferGeometry();
  faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  faceGeo.setAttribute('normal', new THREE.Float32BufferAttribute(fNorm, 3));
  faceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ePos, 3));
  edgeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(eNorm, 3));
  edgeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(eUv, 2));

  return { faceGeo, edgeGeo };
}

/** 2. 4×8 Plywood Sheet, T&G Subfloor, Sanded Birch, ZIP-System OSB & Gypsum Drywall (Single Sheet or Contractor Bunk) */
export function buildPlywoodSheetAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Plywood, 1=ZIP-System OSB, 2=Gypsum Drywall / Cement Backer
  const subGrade = Math.round(recipe.geometryParams.subGrade ?? 0);
  const edgeProfile = Math.round(recipe.geometryParams.edgeProfile ?? 0); // 0=Square Edge, 1=Tongue & Groove (or Taped Seam)
  const rawSheets = recipe.geometryParams.sheets;
  const packHint = recipe.geometryParams.skuPackCount ?? 1;
  const sheets = Math.max(
    1,
    Math.min(
      16,
      Math.round(
        typeof rawSheets === 'number' && Number.isFinite(rawSheets)
          ? rawSheets
          : packHint > 1
            ? Math.min(12, packHint)
            : 1,
      ),
    ),
  );

  const defaultThickM = kind === 1 ? 0.0119 : kind === 2 ? (subGrade === 1 ? 0.0159 : 0.0127) : 0.0191;
  const sheetW = Math.max(0.6, Math.min(1.6, recipe.geometryParams.sheetWidthM ?? 1.219)); // 4 ft (48 in)
  const sheetL = Math.max(1.2, Math.min(3.8, recipe.geometryParams.sheetLengthM ?? 2.438)); // 8 ft (96 in)
  const sheetH = Math.max(0.006, Math.min(0.036, recipe.geometryParams.sheetThicknessM ?? defaultThickM));

  // Realistic ply count proportional to plywood thickness (3-ply 1/4", 5-ply 1/2", 7-ply 3/4", 9-ply Birch/1-1/8")
  const plyCount =
    subGrade === 1
      ? 9
      : sheetH <= 0.008
        ? 3
        : sheetH <= 0.014
          ? 5
          : sheetH <= 0.022
            ? 7
            : 9;

  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_plywood_sheet_root';
  const body = new THREE.Group();
  root.add(body);

  const { map: faceTex, bumpMap: faceBump } = makeSheetFaceTextures(kind, subGrade, edgeProfile, recipe.seed);
  const edgeTex = makeSheetEdgeTexture(kind, subGrade, plyCount, recipe.seed);
  if (faceTex) mats.textures.push(faceTex);
  if (faceBump) mats.textures.push(faceBump);
  if (edgeTex) mats.textures.push(edgeTex);

  // Fallback base colors when running headless without document/<canvas>
  const fallbackFaceHex =
    kind === 1
      ? subGrade === 1
        ? '#964232'
        : '#3c6e49'
      : kind === 2
        ? subGrade === 2
          ? '#8b689c'
          : subGrade === 3
            ? '#969ca3'
            : '#eaecf0'
        : subGrade === 1
          ? '#ebd3ae'
          : subGrade === 2
            ? '#a8a374'
            : subGrade === 3
              ? '#dce2ea'
              : '#d8aa72';
  const fallbackEdgeHex = kind === 1 ? '#b2854d' : kind === 2 ? '#f1f5f9' : '#b5844e';

  const sheetFaceMat = new THREE.MeshStandardMaterial({
    color: faceTex ? '#ffffff' : fallbackFaceHex,
    ...(faceTex ? { map: faceTex } : {}),
    ...(faceBump ? { bumpMap: faceBump, bumpScale: kind === 1 ? 0.006 : 0.004 } : {}),
    roughness: kind === 0 && subGrade === 3 ? 0.28 : kind === 0 && subGrade === 1 ? 0.52 : kind === 1 ? 0.68 : 0.78,
    metalness: kind === 0 && subGrade === 3 ? 0.72 : 0.03,
  });
  const sheetEdgeMat = new THREE.MeshStandardMaterial({
    color: edgeTex ? '#ffffff' : fallbackEdgeHex,
    ...(edgeTex ? { map: edgeTex } : {}),
    roughness: 0.82,
    metalness: 0.02,
  });

  // Only add 2×4 lumberyard dunnage stickers + steel banding on multi-sheet contractor bunks (>= 4 sheets)
  const useDunnage = sheets >= 4;
  const stickerH = useDunnage ? 0.038 : 0;
  const b = new ConstructionBatcher();

  if (useDunnage) {
    for (const sz of [-sheetL * 0.36, 0, sheetL * 0.36]) {
      b.addBox('wood', '#9c774c', sheetW - 0.06, stickerH, 0.089, 0, stickerH * 0.5, sz);
    }
  }

  const allFPos: number[] = [];
  const allFNorm: number[] = [];
  const allFUv: number[] = [];
  const fSheetIdx: number[] = [];

  const allEPos: number[] = [];
  const allENorm: number[] = [];
  const allEUv: number[] = [];
  const eSheetIdx: number[] = [];

  const sheetStepY = sheetH + (sheets > 1 ? 0.0004 : 0);

  for (let i = 0; i < sheets; i++) {
    // Micro-organic lumberyard stacking jitter (0mm on single sheet, ±1.8mm on multi-sheet stack so every sheet edge reads crisply!)
    const jx = sheets > 1 ? (hash01(i * 11 + 3, recipe.seed) - 0.5) * 0.0036 : 0;
    const jz = sheets > 1 ? (hash01(i * 11 + 7, recipe.seed) - 0.5) * 0.0036 : 0;
    const yBot = stickerH + i * sheetStepY;

    const { faceGeo, edgeGeo } = buildSingleSheetGeometries(
      sheetW,
      sheetH,
      sheetL,
      edgeProfile,
      jx,
      yBot,
      jz,
      kind === 0,
    );

    const fp = faceGeo.getAttribute('position') as THREE.BufferAttribute;
    const fn = faceGeo.getAttribute('normal') as THREE.BufferAttribute;
    const fu = faceGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let v = 0; v < fp.count; v++) {
      allFPos.push(fp.getX(v), fp.getY(v), fp.getZ(v));
      allFNorm.push(fn.getX(v), fn.getY(v), fn.getZ(v));
      allFUv.push(fu.getX(v), fu.getY(v));
      fSheetIdx.push(i);
    }

    const ep = edgeGeo.getAttribute('position') as THREE.BufferAttribute;
    const en = edgeGeo.getAttribute('normal') as THREE.BufferAttribute;
    const eu = edgeGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let v = 0; v < ep.count; v++) {
      allEPos.push(ep.getX(v), ep.getY(v), ep.getZ(v));
      allENorm.push(en.getX(v), en.getY(v), en.getZ(v));
      allEUv.push(eu.getX(v), eu.getY(v));
      eSheetIdx.push(i);
    }

    faceGeo.dispose();
    edgeGeo.dispose();
  }

  const mergedFaceGeo = new THREE.BufferGeometry();
  mergedFaceGeo.setAttribute('position', new THREE.Float32BufferAttribute(allFPos, 3));
  mergedFaceGeo.setAttribute('normal', new THREE.Float32BufferAttribute(allFNorm, 3));
  mergedFaceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(allFUv, 2));

  const mergedEdgeGeo = new THREE.BufferGeometry();
  mergedEdgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(allEPos, 3));
  mergedEdgeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(allENorm, 3));
  mergedEdgeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(allEUv, 2));

  dGeo.push(mergedFaceGeo, mergedEdgeGeo);

  const fm = new THREE.Mesh(mergedFaceGeo, sheetFaceMat);
  fm.name = 'sheet_faces_merged';
  fm.castShadow = true;
  fm.receiveShadow = true;
  const em = new THREE.Mesh(mergedEdgeGeo, sheetEdgeMat);
  em.name = 'sheet_ply_edges_merged';
  em.castShadow = true;
  em.receiveShadow = true;
  body.add(fm, em);

  const baseFY = new Float32Array(fSheetIdx.length);
  for (let v = 0; v < fSheetIdx.length; v++) baseFY[v] = allFPos[v * 3 + 1]!;
  const baseEY = new Float32Array(eSheetIdx.length);
  for (let v = 0; v < eSheetIdx.length; v++) baseEY[v] = allEPos[v * 3 + 1]!;
  let lastExplodeM = 0;

  const stackHeight = sheets * sheetStepY;
  const topY = stickerH + stackHeight;

  if (useDunnage) {
    // Galvanized steel strapping bands + plastic edge protectors + Home Depot orange unit tag on contractor bunks
    for (const sz of [-sheetL * 0.30, sheetL * 0.30]) {
      b.addBox('metal', '#333b44', sheetW + 0.008, stackHeight + 0.006, 0.016, 0, stickerH + stackHeight * 0.5, sz);
      for (const sx of [-sheetW * 0.5, sheetW * 0.5]) {
        b.addBox('matte', '#1e242c', 0.022, 0.022, 0.036, sx, topY - 0.004, sz);
      }
    }
    b.addBox('matte', '#f97316', 0.13, 0.075, 0.004, sheetW * 0.24, stickerH + stackHeight * 0.55, sheetL * 0.5 + 0.003);
  } else {
    // Crisp white/orange UPC end-tag stapled cleanly to the +Z 4-ft front edge on single sheets / twin-packs
    const tagH = Math.min(0.014, sheetH * 0.78);
    if (tagH >= 0.0045) {
      b.addBox('matte', '#f97316', 0.075, tagH, 0.0015, sheetW * 0.32, topY - sheetH * 0.5, sheetL * 0.5 + 0.0008);
      b.addBox('matte', '#f8fafc', 0.048, tagH * 0.72, 0.0018, sheetW * 0.32 + 0.008, topY - sheetH * 0.5, sheetL * 0.5 + 0.001);
    }
  }

  // Drywall twin-pack end-binding tape caps across both 4-ft ends (`±Z`)
  if (kind === 2 && subGrade !== 3 && sheets >= 2 && !useDunnage) {
    const tapeCol = subGrade === 1 ? '#b91c1c' : subGrade === 2 ? '#581c87' : '#1d4ed8';
    for (const ez of [-sheetL * 0.5 - 0.0008, sheetL * 0.5 + 0.0008]) {
      b.addBox('matte', tapeCol, sheetW + 0.002, stackHeight, 0.002, 0, stickerH + stackHeight * 0.5, ez);
    }
  }

  b.flush(body, mats, dGeo, 'sheet_hardware');

  const handle = finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeSocket(
        'sheet_subfloor_plug',
        'subfloor_joist_bay',
        'plug',
        '4x8 Structural Subfloor Panel',
        '3/4" Tongue-and-Groove Deck',
        [0, stickerH, 0],
        [0, -1, 0],
        'const_house_kit_v1',
      ),
      makeSocket(
        'sheet_wall_plug',
        'wall_framing_plate',
        'flange',
        'Sheathing Nailing Surface',
        'IRC 2x4 @ 16" OC Stud Plate',
        [0, topY, 0],
        [0, 1, 0],
        'const_house_wall_panel_v1',
      ),
    ],
    [],
    (_dt, _elapsed, explodeM) => {
      if (sheets <= 1 || Math.abs(explodeM - lastExplodeM) < 1e-4) return;
      lastExplodeM = explodeM;
      const fpAttr = mergedFaceGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let v = 0; v < fSheetIdx.length; v++) {
        fpAttr.setY(v, baseFY[v]! + fSheetIdx[v]! * explodeM * 0.16);
      }
      fpAttr.needsUpdate = true;

      const epAttr = mergedEdgeGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let v = 0; v < eSheetIdx.length; v++) {
        epAttr.setY(v, baseEY[v]! + eSheetIdx[v]! * explodeM * 0.16);
      }
      epAttr.needsUpdate = true;
    },
  );

  const baseDispose = handle.dispose;
  handle.dispose = () => {
    sheetFaceMat.dispose();
    sheetEdgeMat.dispose();
    baseDispose();
  };
  return handle;
}

/** 3. CMU Cinder Block, Red Clay Brick & Quikrete 80 lb Concrete Pallet */
export function buildConcreteBlockAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=CMU, 1=Brick, 2=Quikrete bags
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_concrete_block_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  // Standard wooden shipping pallet (1.22 x 1.02m)
  for (const sx of [-0.52, 0, 0.52]) {
    b.addBox('wood', '#a58052', 0.09, 0.09, 1.02, sx, 0.045, 0);
  }
  for (let i = 0; i < 6; i++) {
    b.addBox('wood', '#be9767', 1.22, 0.022, 0.12, 0, 0.101, -0.44 + i * 0.176);
  }

  if (kind === 0) {
    // Hollow-core 8x8x16 CMU cinder blocks using true shape.holes!
    const cmuShape = new THREE.Shape();
    cmuShape.moveTo(-0.2, -0.1);
    cmuShape.lineTo(0.2, -0.1);
    cmuShape.lineTo(0.2, 0.1);
    cmuShape.lineTo(-0.2, 0.1);
    cmuShape.closePath();
    for (const hx of [-0.095, 0.095]) {
      const hole = new THREE.Path();
      hole.moveTo(hx - 0.065, -0.06);
      hole.lineTo(hx - 0.065, 0.06);
      hole.lineTo(hx + 0.065, 0.06);
      hole.lineTo(hx + 0.065, -0.06);
      hole.closePath();
      cmuShape.holes.push(hole);
    }
    const baseGeo = new THREE.ExtrudeGeometry(cmuShape, { depth: 0.19, bevelEnabled: false });
    baseGeo.rotateX(-Math.PI * 0.5);
    for (let layer = 0; layer < 3; layer++) {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 2; c++) {
          const m = new THREE.Matrix4().makeTranslation(-0.26 + c * 0.44 + (layer % 2) * 0.04, 0.112 + layer * 0.194, -0.26 + r * 0.24);
          b.addGeo('masonry', baseGeo.clone(), layer % 2 === 0 ? '#9ea4a9' : '#90969c', m);
        }
      }
    }
    baseGeo.dispose();
  } else if (kind === 1) {
    // Red clay modular brick stack
    for (let layer = 0; layer < 6; layer++) {
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const col = hash01(layer * 31 + r * 7 + c, recipe.seed) > 0.4 ? '#9e4738' : '#8a3d30';
          b.addBox('masonry', col, 0.20, 0.062, 0.10, -0.34 + c * 0.22, 0.145 + layer * 0.066, -0.3 + r * 0.19);
        }
      }
    }
  } else {
    // Iconic yellow 80 lb concrete mix bags — plump beveled multi-wall kraft sacks with sewn seams
    for (let layer = 0; layer < 4; layer++) {
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 2; j++) {
          const bx = -0.28 + i * 0.56 + ((layer % 2) * 0.016 - 0.008);
          const by = 0.172 + layer * 0.118;
          const bz = -0.21 + j * 0.42;
          b.addBevelBox('matte', layer % 2 === 0 ? '#facc15' : '#eab308', 0.52, 0.116, 0.38, 0.022, bx, by, bz);
          b.addBox('matte', '#b91c1c', 0.34, 0.036, 0.012, bx, by, bz + 0.19);
          b.addBox('matte', '#fef08a', 0.02, 0.016, 0.34, bx - 0.258, by, bz); // stitched end flap
          b.addBox('matte', '#fef08a', 0.02, 0.016, 0.34, bx + 0.258, by, bz);
        }
      }
    }
  }

  b.flush(body, mats, dGeo, 'masonry_pallet');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('masonry_plug', 'foundation_slab_anchor', 'plug', 'Masonry Foundation Material', 'ASTM C33 Slab & J-Bolt Grid', [0, 0.0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ]);
}

/** 4. #4 Steel Rebar Grid, Welded Mesh & Sonotube Concrete Pier Form */
export function buildRebarFormAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_rebar_form_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  if (kind === 1) {
    // 12" Sonotube cardboard pier form + spiral kraft seam rings + 2x4 wooden collar brace & galvanized post base
    b.addCylinder('matte', '#c9a678', 0.17, 0.17, 1.22, 22, 0, 0.61, 0);
    for (let sr = 0; sr < 5; sr++) {
      b.addTorus('matte', '#b38f5e', 0.171, 0.004, 6, 22, 0, 0.22 + sr * 0.22, 0, Math.PI * 0.5 + 0.08, 0, 0);
    }
    // 2x4 wooden footing collar frame & ground stakes bracing the Sonotube base
    b.addBox('wood', '#cfa872', 0.48, 0.038, 0.088, 0, 0.055, 0.214);
    b.addBox('wood', '#cfa872', 0.48, 0.038, 0.088, 0, 0.055, -0.214);
    b.addBox('wood', '#c49b63', 0.088, 0.038, 0.52, -0.214, 0.055, 0);
    b.addBox('wood', '#c49b63', 0.088, 0.038, 0.52, 0.214, 0.055, 0);
    for (const [sx, sz] of [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]]) {
      b.addBox('wood', '#b58b56', 0.038, 0.24, 0.038, sx, 0.12, sz);
    }
    // Poured concrete crown + Simpson galvanized post base & threaded J-bolt nut
    b.addCylinder('masonry', '#989ea4', 0.156, 0.156, 0.045, 20, 0, 1.21, 0);
    b.addBox('metal', '#b0b8c0', 0.145, 0.014, 0.145, 0, 1.238, 0);
    b.addBox('metal', '#c0c8d0', 0.095, 0.115, 0.012, -0.046, 1.295, 0);
    b.addBox('metal', '#c0c8d0', 0.095, 0.115, 0.012, 0.046, 1.295, 0);
    b.addCylinder('metal', '#94a0ac', 0.011, 0.011, 0.055, 8, 0, 1.26, 0);
    b.addCylinder('metal', '#cbd2d9', 0.020, 0.020, 0.016, 6, 0, 1.252, 0);
  } else {
    // #4 epoxy/rust deformed steel rebar mat on plastic dobies + tie-wire twists & 4 corner 90° L-dowels
    const col = kind === 2 ? '#16a34a' : '#8b4a33';
    for (let i = -3; i <= 3; i++) {
      b.addCylinder('metal', col, 0.012, 0.012, 1.82, 8, i * 0.28, 0.09, 0, Math.PI * 0.5, 0, 0);
      b.addCylinder('metal', col, 0.012, 0.012, 1.82, 8, 0, 0.114, i * 0.28, 0, 0, Math.PI * 0.5);
    }
    // Galvanized tie-wire saddles at rebar grid intersections
    for (let ix = -2; ix <= 2; ix += 2) {
      for (let iz = -2; iz <= 2; iz += 2) {
        b.addTorus('metal', '#cbd2d9', 0.019, 0.0035, 6, 10, ix * 0.28, 0.102, iz * 0.28, 0.78, 0.45, 0);
      }
    }
    // 9 plastic rebar chair dobies + 4 vertical 90° bent L-dowel starter bars at corners
    for (const cx of [-0.7, 0, 0.7]) {
      for (const cz of [-0.7, 0, 0.7]) {
        b.addBox('matte', '#374151', 0.068, 0.08, 0.068, cx, 0.04, cz);
      }
    }
    for (const [lx, lz] of [[-0.56, -0.56], [0.56, -0.56], [-0.56, 0.56], [0.56, 0.56]]) {
      const signX = lx > 0 ? -1 : 1;
      b.addTube(
        'metal',
        col,
        [
          [lx + signX * 0.22, 0.115, lz],
          [lx + signX * 0.04, 0.115, lz],
          [lx, 0.155, lz],
          [lx, 0.46, lz],
        ],
        0.012,
        12,
        8,
      );
      b.addBox('matte', '#f97316', 0.044, 0.052, 0.044, lx, 0.47, lz); // OSHA orange rebar impalement safety cap!
    }
  }
  b.flush(body, mats, dGeo, 'rebar_form');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('rebar_plug', 'foundation_slab_anchor', 'plug', 'Slab Steel Reinforcement Cage', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    {
      ...makeSocket(
        'rebar_dowel_rec',
        'rebar_dowel_splice',
        'receptacle',
        '#4 Vertical L-Dowel Starter Rebar Splice',
        'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid',
        [0, 0.115, 0.56],
        [0, 1, 0],
        'const_house_cmu_wall_v1',
      ),
      interfaceSpec: { shaftDiameterM: 0.0127, boreDiameterM: 0.016, clearanceM: 0.004 },
    },
  ]);
}

/** 5. R-19 Fiberglass Insulation Batts & 2" Rigid XPS Foam Board */
export function buildInsulationPackAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Pink R-19, 1=Pink XPS Foam, 2=Rockwool
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_insulation_pack_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  if (kind === 1) {
    // 2" Rigid XPS Foamular R-10 insulation boards with shiplap tongue-and-groove edge lips & nylon strapping
    for (let i = 0; i < 6; i++) {
      const y = 0.026 + i * 0.054;
      const shade = i % 2 === 0 ? '#f472b6' : '#ec4899';
      b.addBevelBox('matte', shade, 1.20, 0.05, 1.82, 0.004, 0, y, 0);
      // Shiplap rabbeted edge lip on left/right
      b.addBox('matte', shade, 0.032, 0.024, 1.82, -0.612, y - 0.012, 0);
      b.addBox('matte', shade, 0.032, 0.024, 1.82, 0.612, y + 0.012, 0);
    }
    // Printed black R-10 spec band & twin bundle straps on top board
    b.addBox('matte', '#be185d', 0.42, 0.004, 1.56, 0, 0.326, 0);
    b.addBox('matte', '#1e242c', 1.26, 0.332, 0.022, 0, 0.166, -0.52);
    b.addBox('matte', '#1e242c', 1.26, 0.332, 0.022, 0, 0.166, 0.52);
  } else {
    const col = kind === 2 ? '#8f886b' : '#f9a8d4';
    const colDark = kind === 2 ? '#787158' : '#f472b6';
    const wrap = kind === 2 ? '#dc2626' : '#db2777';
    // Plump compressed poly-wrapped bag of 8 R-19 batts + visible batt layer ends
    b.addBevelBox('matte', col, 0.60, 0.48, 1.16, 0.028, -0.24, 0.24, 0);
    for (let layer = 0; layer < 4; layer++) {
      b.addBox('matte', colDark, 0.56, 0.012, 1.17, -0.24, 0.09 + layer * 0.10, 0);
    }
    b.addBevelBox('matte', wrap, 0.625, 0.495, 0.64, 0.012, -0.24, 0.248, 0);
    b.addBox('matte', '#f8fafc', 0.38, 0.006, 0.44, -0.24, 0.498, 0); // spec label panel
    // Unrolled 15"×48" R-19 batt lying beside it with kraft-paper vapor retarder & 1.5" stapling flanges!
    b.addBevelBox('matte', col, 0.38, 0.145, 1.22, 0.016, 0.45, 0.073, 0);
    b.addBox('matte', '#cfa676', 0.38, 0.008, 1.22, 0.45, 0.148, 0); // asphalt-backed kraft vapor facing
    b.addBox('matte', '#d6b48a', 0.036, 0.006, 1.22, 0.244, 0.146, 0); // left 1.5" stud stapling flange
    b.addBox('matte', '#d6b48a', 0.036, 0.006, 1.22, 0.656, 0.146, 0); // right 1.5" stud stapling flange
  }
  b.flush(body, mats, dGeo, 'insulation');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('insul_plug', 'wall_framing_plate', 'plug', '16" OC Stud Cavity Batt', 'IRC 2x4 @ 16" OC Stud Plate', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ]);
}

/** 6. Pre-Hung Entry & Interior Door Unit (True Jamb, Hinges, Glass Lites & Lever Handle) */
export function buildEntryDoorAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Craftsman 6-lite, 1=Steel Security, 2=6-Panel Interior
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_entry_door_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const dw = HOUSE_DIMS.doorWidthM;
  const dh = HOUSE_DIMS.doorHeightM;
  const slabCol = kind === 1 ? '#364152' : kind === 2 ? '#f3f2ee' : '#7c4427';

  // Outer pre-hung frame jambs & aluminum sill threshold
  b.addBox('matte', '#f8f7f4', 0.06, dh + 0.04, 0.15, -dw * 0.5 - 0.03, dh * 0.5 + 0.02, 0);
  b.addBox('matte', '#f8f7f4', 0.06, dh + 0.04, 0.15, dw * 0.5 + 0.03, dh * 0.5 + 0.02, 0);
  b.addBox('matte', '#f8f7f4', dw + 0.12, 0.06, 0.15, 0, dh + 0.03, 0);
  b.addBox('metal', '#b0b8c0', dw + 0.08, 0.03, 0.16, 0, 0.015, 0);

  // Door slab — true transparent cutout aperture on Craftsman 6-lite door!
  const slabMat = kind === 1 ? 'metal' : 'wood';
  if (kind === 0) {
    const slabGeo = makeWallWithHolesGeo(dw - 0.01, dh - 0.02, 0.048, [
      { cx: 0, cy: 1.49, w: 0.58, h: 0.54 },
    ]);
    b.addGeo('wood', slabGeo, slabCol, new THREE.Matrix4().makeTranslation(0, 0.02, 0));
    // Craftsman dentil shelf under glazing + true see-through glass pane + 6-lite divided mullions
    b.addBox('wood', '#68371e', 0.68, 0.042, 0.088, 0, 1.19, 0.02);
    b.addBox('glass', '#cde7f4', 0.56, 0.52, 0.016, 0, 1.50, 0);
    for (const mx of [-0.10, 0.10]) {
      b.addBox('wood', slabCol, 0.024, 0.54, 0.048, mx, 1.50, 0);
    }
    b.addBox('wood', slabCol, 0.58, 0.024, 0.048, 0, 1.50, 0);
  } else {
    b.addBox(slabMat, slabCol, dw - 0.01, dh - 0.02, 0.048, 0, dh * 0.5 + 0.01, 0);
  }
  // Raised lower panels & brushed brass kickplate
  const panelCol = kind === 1 ? '#2c3645' : kind === 2 ? '#e6e4de' : '#6b391f';
  for (const px of [-0.21, 0.21]) {
    b.addBevelBox(slabMat, panelCol, 0.26, 0.56, 0.062, 0.008, px, 0.54, 0);
    if (kind === 2) {
      b.addBevelBox('wood', '#e8e6e0', 0.26, 0.54, 0.062, 0.008, px, 1.48, 0);
    }
  }
  if (kind !== 2) {
    b.addBox('metal', '#d4a64a', dw - 0.06, 0.16, 0.008, 0, 0.11, 0.028); // brass kickplate
  }
  // 3 butt hinges, deadbolt rosette & lever handle
  for (const hy of [0.34, 1.02, 1.72]) {
    b.addCylinder('metal', '#d4a64a', 0.014, 0.014, 0.09, 8, -dw * 0.5 + 0.005, hy, 0.03);
  }
  b.addCylinder('metal', '#d4a64a', 0.034, 0.034, 0.07, 12, dw * 0.5 - 0.09, 1.12, 0.0, Math.PI * 0.5, 0, 0);
  b.addCylinder('metal', '#d4a64a', 0.032, 0.032, 0.07, 12, dw * 0.5 - 0.09, 0.94, 0.0, Math.PI * 0.5, 0, 0);
  b.addBox('metal', '#d4a64a', 0.11, 0.024, 0.022, dw * 0.5 - 0.13, 0.94, 0.052);

  b.flush(body, mats, dGeo, 'entry_door');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('door_plug', 'door_rough_opening', 'plug', 'Pre-Hung Door Jamb Fit', '36"×80" Pre-Hung Jamb Rough-In', [0, dh * 0.5, -0.06], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('door_lock_receptacle', 'door_deadbolt_bore', 'receptacle', '2-1/8" Deadbolt Bore', 'ANSI/BHMA Grade-1 Deadbolt', [dw * 0.5 - 0.09, 1.12, 0.035], [0, 0, 1], 'keypad_lock_v2'),
  ]);
}

/** 7. Double-Hung, Casement & Picture Vinyl Window Unit */
export function buildWindowUnitAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Double-hung white, 1=Casement black, 2=Picture 3-bay
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_window_unit_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const w = kind === 2 ? 1.84 : HOUSE_DIMS.windowWidthM;
  const h = HOUSE_DIMS.windowHeightM;
  const frameCol = kind === 1 ? '#1e242c' : '#f4f6f8';

  const outerGeo = makeWallWithHolesGeo(w, h, 0.11, [{ cx: 0, cy: h * 0.5, w: w - 0.14, h: h - 0.14 }]);
  b.addGeo('matte', outerGeo, frameCol, new THREE.Matrix4());
  // Exterior sill nose & glass pane
  b.addBox('matte', frameCol, w + 0.08, 0.045, 0.16, 0, 0.022, 0.025);
  b.addBox('glass', '#cdeaf8', w - 0.16, h - 0.16, 0.022, 0, h * 0.5, 0);
  // Meeting rails & colonial grids
  if (kind === 0) {
    b.addBox('matte', frameCol, w - 0.14, 0.042, 0.055, 0, h * 0.5, 0.01);
    b.addBox('matte', frameCol, 0.025, h - 0.14, 0.04, 0, h * 0.5, 0.008);
  } else if (kind === 2) {
    for (const mx of [-w * 0.24, w * 0.24]) {
      b.addBox('matte', frameCol, 0.055, h - 0.14, 0.075, mx, h * 0.5, 0);
    }
  } else {
    b.addBox('matte', frameCol, 0.04, h - 0.14, 0.055, 0, h * 0.5, 0.01);
  }
  b.flush(body, mats, dGeo, 'window_unit');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('window_plug', 'window_rough_opening', 'plug', 'Vinyl Nail-Fin Window Flange', '48"×48" Flanged Window Sill', [0, h * 0.5, -0.055], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

function makeWallWithHolesGeo(
  width: number,
  height: number,
  thickness: number,
  openings: Array<{ cx: number; cy: number; w: number; h: number }>,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, 0);
  shape.lineTo(width * 0.5, 0);
  shape.lineTo(width * 0.5, height);
  shape.lineTo(-width * 0.5, height);
  shape.closePath();
  for (const op of openings) {
    const hole = new THREE.Path();
    hole.moveTo(op.cx - op.w * 0.5, op.cy - op.h * 0.5);
    hole.lineTo(op.cx - op.w * 0.5, op.cy + op.h * 0.5);
    hole.lineTo(op.cx + op.w * 0.5, op.cy + op.h * 0.5);
    hole.lineTo(op.cx + op.w * 0.5, op.cy - op.h * 0.5);
    hole.closePath();
    shape.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

/** 8. Architectural Shingles, Standing-Seam Metal Roofing & K-Style Gutter Kit */
export function buildRoofShinglesAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_roof_shingles_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  if (kind === 1) {
    // Standing-seam galvalume metal roofing panels
    b.addBox('metal', '#64707c', 1.24, 0.018, 2.44, 0, 0.03, 0);
    for (let sx = -0.58; sx <= 0.6; sx += 0.39) {
      b.addBox('metal', '#4e5964', 0.022, 0.045, 2.44, sx, 0.055, 0);
    }
  } else if (kind === 2) {
    // 5" K-style aluminum gutter run & downspout elbow
    b.addBox('metal', '#e2e6ec', 2.44, 0.012, 0.12, 0, 0.006, 0);
    b.addBox('metal', '#e2e6ec', 2.44, 0.11, 0.012, 0, 0.06, -0.055);
    b.addBox('metal', '#e2e6ec', 2.44, 0.12, 0.012, 0, 0.065, 0.055);
    b.addBox('metal', '#d4dbe2', 0.08, 0.65, 0.06, 1.05, 0.32, 0.12);
  } else {
    // Stacked Charcoal Architectural Asphalt Shingle Bundles
    for (let i = 0; i < 4; i++) {
      b.addBox('masonry', i % 2 === 0 ? '#3a3e44' : '#2f3339', 0.98, 0.085, 0.36, 0, 0.045 + i * 0.088, 0);
      b.addBox('matte', '#f97316', 0.42, 0.04, 0.008, 0, 0.045 + i * 0.088, 0.184);
    }
  }
  b.flush(body, mats, dGeo, 'roof_shingles');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('shingle_plug', 'roof_shingle_deck', 'plug', 'Roof Deck Nailing Surface', '6:12 Pitch Roofing Deck', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('gutter_plug', 'gutter_fascia_edge', 'flange', 'Fascia Hanger Clip Rail', '5" K-Style Aluminum Fascia Rail', [0, 0.06, -0.06], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

/** 9. Sectional Overhead Garage Door & Torsion Track System */
export function buildGarageDoorAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Raised white, 1=Frosted glass black, 2=Carriage cedar
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_garage_door_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const w = HOUSE_DIMS.garageW;
  const h = HOUSE_DIMS.garageH;
  const panels = 4;
  const ph = h / panels;
  const col = kind === 1 ? '#1c2128' : kind === 2 ? '#8f5b34' : '#f1f3f5';

  const panelMat = kind === 2 ? 'wood' : 'matte';
  const winXs = [-0.825, -0.275, 0.275, 0.825];
  for (let p = 0; p < panels; p++) {
    const py = (p + 0.5) * ph;
    const isGlazed = p === 3 || kind === 1;
    if (isGlazed) {
      // True extruded aperture cutouts for see-through garage lites!
      const pGeo = makeWallWithHolesGeo(
        w,
        ph - 0.014,
        0.055,
        winXs.map((wx) => ({ cx: wx, cy: (ph - 0.014) * 0.5, w: 0.44, h: ph * 0.56 })),
      );
      b.addGeo(panelMat, pGeo, col, new THREE.Matrix4().makeTranslation(0, p * ph + 0.007, 0));
      for (const wx of winXs) {
        b.addBox('glass', '#cde8f6', 0.43, ph * 0.55, 0.016, wx, py, 0);
      }
    } else {
      b.addBox(panelMat, col, w, ph - 0.014, 0.055, 0, py, 0);
      for (const rx of winXs) {
        b.addBevelBox(panelMat, kind === 2 ? '#7b4d2b' : '#e4e7eb', 0.44, ph * 0.62, 0.068, 0.008, rx, py, 0);
      }
    }
    // Galvanized section hinges on rear face
    if (p < panels - 1) {
      for (const hx of [-w * 0.44, 0, w * 0.44]) {
        b.addBox('metal', '#94a0ac', 0.055, 0.085, 0.018, hx, (p + 1) * ph, -0.038);
      }
    }
  }
  // Vertical tracks, horizontal ceiling track rails & overhead torsion spring shaft
  for (const sx of [-w * 0.5 - 0.04, w * 0.5 + 0.04]) {
    b.addBox('metal', '#b0b8c0', 0.04, h + 0.14, 0.06, sx, h * 0.5 + 0.07, -0.06);
    b.addBox('metal', '#a4aeb8', 0.04, 0.055, 0.85, sx, h + 0.14, -0.48); // horizontal overhead return track
  }
  b.addCylinder('metal', '#6e7680', 0.022, 0.022, w + 0.24, 10, 0, h + 0.14, -0.08, 0, 0, Math.PI * 0.5);
  b.addCylinder('metal', '#2a2f38', 0.042, 0.042, 0.46, 10, 0, h + 0.14, -0.08, 0, 0, Math.PI * 0.5);

  b.flush(body, mats, dGeo, 'garage_door');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('garage_plug', 'door_rough_opening', 'plug', 'Overhead Garage Track Jamb', '36"×80" Pre-Hung Jamb Rough-In', [0, h * 0.5, -0.06], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}
