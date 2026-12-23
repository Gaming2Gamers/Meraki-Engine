import * as THREE from 'three';
import { foleySynth } from '../../audio/foleySynth';
import { tagInteractivePart } from '../../export/elysiumSchema';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  PcbBoardOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import { hash01 } from '../../utils/hash';
import {
  computePcbLiveTelemetry,
  computePcbSpecs,
  PCB_PROBE_CHANNELS,
  PCB_SOLDER_MASKS,
  PcbComputedSpecs,
  PcbLiveState,
  PcbProbeChannelId,
} from './pcbMath';
import {
  computeScratchMetricsAndDrc,
  createBlankScratchLayout,
  getScratchPartSpec,
  PcbScratchLayout,
} from './pcbScratch';

/**
 * Builds a CCW rounded-rectangle `THREE.Shape` centered at (0, 0) in 2D `(x = +X, y = -Z)`.
 * Optionally cuts true M.2 rear semi-circular notch or PCIe edge-finger step, plus true `CW`
 * `THREE.Path` corner mounting holes!
 */
function buildPcbBoardShape(specs: PcbComputedSpecs): THREE.Shape {
  const hw = specs.widthM * 0.5;
  const hl = specs.lengthM * 0.5;
  const r = Math.min(specs.form.cornerRadiusMm / 1000, hw * 0.25, hl * 0.25);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hl);
  shape.lineTo(hw - r, -hl);
  shape.quadraticCurveTo(hw, -hl, hw, -hl + r);
  shape.lineTo(hw, hl - r);
  shape.quadraticCurveTo(hw, hl, hw - r, hl);
  shape.lineTo(-hw + r, hl);
  shape.quadraticCurveTo(-hw, hl, -hw, hl - r);
  shape.lineTo(-hw, -hl + r);
  shape.quadraticCurveTo(-hw, -hl, -hw + r, -hl);
  shape.closePath();

  // Cut true CW circular mounting holes through the board laminate
  for (const [hx, hz] of specs.mountingHolesM) {
    const hole = new THREE.Path();
    // Note: rotateX(-PI/2) maps 2D (x, y) -> 3D (x, 0, -y), so 2D y = -hz
    hole.absarc(hx, -hz, specs.holeRadiusM, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  return shape;
}

/**
 * Procedurally paints a crisp 1024x1024 Canvas2D PCB top/bottom solder-mask texture
 * with 45° Manhattan copper traces, differential serpentine pairs, ground plane hatching,
 * gold/silver pad footprints, pin-1 indicators, and white silkscreen labels.
 * Safely returns `null` when running in headless Node.js (`typeof document === 'undefined'`).
 */
function createPcbSurfaceTexture(
  specs: PcbComputedSpecs,
  seed: number,
  side: 'top' | 'bottom',
  scratchLayout: PcbScratchLayout | null = null,
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null {
  if (typeof document === 'undefined') return null;

  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');

  if (!ctx || !rctx) return null;

  // 1. Base Solder Mask fill + subtle fiberglass FR-4 weave grain
  ctx.fillStyle = specs.mask.hex;
  ctx.fillRect(0, 0, size, size);

  const baseRoughVal = Math.round(specs.mask.roughness * 255);
  rctx.fillStyle = `rgb(${baseRoughVal},${baseRoughVal},${baseRoughVal})`;
  rctx.fillRect(0, 0, size, size);

  // Fine woven fiberglass micro-grid (adds authentic studio specular sparkle)
  ctx.strokeStyle = 'rgba(255,255,255,0.032)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 12) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  if (scratchLayout) {
    // --- SCRATCH BUILDER MODE: Clean grid + exact user-routed 45° Manhattan traces + silkscreen ---
    const mapX = (xNorm: number) => (side === 'top' ? xNorm + 0.5 : 0.5 - xNorm) * size;
    const mapY = (zNorm: number) => (0.5 + zNorm) * size;

    // 2.54mm engineering pitch snap dots on top surface
    const stepMm = Math.max(2.54, Math.min(10, specs.widthMm > 140 ? 5.08 : 2.54));
    ctx.fillStyle = specs.mask.silkscreenHex;
    ctx.globalAlpha = 0.22;
    for (let xmm = -specs.widthMm * 0.45; xmm <= specs.widthMm * 0.45; xmm += stepMm) {
      for (let zmm = -specs.lengthMm * 0.45; zmm <= specs.lengthMm * 0.45; zmm += stepMm) {
        const px = mapX(xmm / specs.widthMm);
        const py = mapY(zmm / specs.lengthMm);
        ctx.fillRect(px - 1.2, py - 1.2, 2.4, 2.4);
      }
    }
    ctx.globalAlpha = 1.0;

    // User-routed copper traces on this layer
    const byId = new Map(scratchLayout.components.map((c) => [c.id, c]));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const tr of scratchLayout.traces) {
      if (tr.layer !== side) continue;
      const a = byId.get(tr.fromId);
      const b = byId.get(tr.toId);
      if (!a || !b) continue;
      const x1 = mapX(a.xNorm);
      const y1 = mapY(a.zNorm);
      const x2 = mapX(b.xNorm);
      const y2 = mapY(b.zNorm);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const diag = Math.min(Math.abs(dx), Math.abs(dy));
      const midX = x1 + Math.sign(dx || 1) * diag;
      const midY = y1 + Math.sign(dy || 1) * diag;
      const lw = Math.max(4, Math.min(18, (tr.widthMm / Math.max(20, specs.widthMm)) * size * 1.45));

      ctx.strokeStyle = specs.mask.traceTintHex;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(midX, midY);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      rctx.strokeStyle = `rgb(${Math.max(24, baseRoughVal - 55)},${Math.max(24, baseRoughVal - 55)},${Math.max(24, baseRoughVal - 55)})`;
      rctx.lineWidth = lw + 2;
      rctx.beginPath();
      rctx.moveTo(x1, y1);
      rctx.lineTo(midX, midY);
      rctx.lineTo(x2, y2);
      rctx.stroke();

      // Gold / silver plated pads at trace endpoints
      for (const [px, py] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.fillStyle = specs.finish.hex;
        ctx.beginPath();
        ctx.arc(px, py, lw * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090b0f';
        ctx.beginPath();
        ctx.arc(px, py, lw * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Plated via pads for traces on the opposite layer so through-holes match cleanly
    for (const tr of scratchLayout.traces) {
      if (tr.layer === side) continue;
      for (const cid of [tr.fromId, tr.toId]) {
        const comp = byId.get(cid);
        if (!comp) continue;
        const px = mapX(comp.xNorm);
        const py = mapY(comp.zNorm);
        ctx.fillStyle = specs.finish.hex;
        ctx.beginPath();
        ctx.arc(px, py, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090b0f';
        ctx.beginPath();
        ctx.arc(px, py, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Silkscreen perimeter, fiducials & component courtyards
    ctx.strokeStyle = specs.mask.silkscreenHex;
    ctx.fillStyle = specs.mask.silkscreenHex;
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(22, 22, size - 44, size - 44);
    ctx.font = 'bold 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      side === 'top' ? `MERAKI-EDA · SCRATCH PCB (${specs.copperLayers}L)` : `BOTTOM COPPER · ${specs.copperLayers}L FR-4`,
      44,
      62,
    );
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `${specs.widthMm.toFixed(0)}x${specs.lengthMm.toFixed(0)}mm · ${scratchLayout.components.length} PARTS · ${scratchLayout.traces.length} TRACES`,
      44,
      size - 40,
    );

    for (const comp of scratchLayout.components) {
      const pSpec = getScratchPartSpec(comp.kind);
      const rotated = comp.rotDeg === 90 || comp.rotDeg === 270;
      const bw = ((rotated ? pSpec.lengthMm : pSpec.widthMm) / specs.widthMm) * size;
      const bh = ((rotated ? pSpec.widthMm : pSpec.lengthMm) / specs.lengthMm) * size;
      const cx = mapX(comp.xNorm);
      const cy = mapY(comp.zNorm);

      ctx.strokeStyle = specs.mask.silkscreenHex;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(cx - bw * 0.54, cy - bh * 0.54, bw * 1.08, bh * 1.08);
      if (side === 'top') {
        ctx.fillStyle = specs.mask.silkscreenHex;
        ctx.font = 'bold 18px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(comp.ref, cx - bw * 0.52, Math.max(82, cy - bh * 0.58 - 4));
      }
    }
    ctx.globalAlpha = 1.0;
  } else {
    // 2. Ground pour copper regions underneath solder mask (brighter tinted relief)
    ctx.fillStyle = specs.mask.traceTintHex;
    ctx.globalAlpha = 0.24;
    ctx.fillRect(28, 28, size - 56, size - 56);
    ctx.globalAlpha = 1.0;

    // 3. Deterministic 45-degree Manhattan bus traces radiating from SoC center
    const busCount = Math.round(34 + specs.traceDensity01 * 56);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < busCount; i++) {
      const sx = 120 + hash01(`tr_sx_${side}_${i}`, seed) * (size - 240);
      const sy = 120 + hash01(`tr_sy_${side}_${i}`, seed) * (size - 240);
      const dx = (hash01(`tr_dx_${side}_${i}`, seed) - 0.5) * 420;
      const dy = (hash01(`tr_dy_${side}_${i}`, seed) - 0.5) * 420;
      const bend = Math.min(Math.abs(dx), Math.abs(dy)) * 0.45;
      const midX = sx + Math.sign(dx || 1) * bend;
      const midY = sy + Math.sign(dy || 1) * bend;
      const ex = Math.max(48, Math.min(size - 48, sx + dx));
      const ey = Math.max(48, Math.min(size - 48, sy + dy));
      const w = hash01(`tr_w_${side}_${i}`, seed) > 0.78 ? 5.2 : 2.6;

      ctx.strokeStyle = specs.mask.traceTintHex;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(midX, midY);
      ctx.lineTo(ex, midY);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Slightly smoother specular ridge over buried copper trace
      rctx.strokeStyle = `rgb(${Math.max(30, baseRoughVal - 38)},${Math.max(30, baseRoughVal - 38)},${Math.max(30, baseRoughVal - 38)})`;
      rctx.lineWidth = w + 1;
      rctx.beginPath();
      rctx.moveTo(sx, sy);
      rctx.lineTo(midX, midY);
      rctx.lineTo(ex, midY);
      rctx.lineTo(ex, ey);
      rctx.stroke();

      // Terminal metallic via pad at ends
      ctx.fillStyle = specs.finish.hex;
      ctx.beginPath();
      ctx.arc(sx, sy, w * 1.15, 0, Math.PI * 2);
      ctx.arc(ex, ey, w * 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090b0f';
      ctx.beginPath();
      ctx.arc(sx, sy, w * 0.48, 0, Math.PI * 2);
      ctx.arc(ex, ey, w * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Matched-length 90-ohm serpentine differential pairs (signature Computer Engineering detail!)
    const serpCount = Math.round(3 + specs.traceDensity01 * 4);
    for (let s = 0; s < serpCount; s++) {
      const startX = 110 + hash01(`serp_x_${side}_${s}`, seed) * (size - 340);
      const startY = 140 + hash01(`serp_y_${side}_${s}`, seed) * (size - 280);
      const waves = 6 + Math.floor(hash01(`serp_w_${side}_${s}`, seed) * 5);

      for (const pairOffset of [-4.5, 4.5]) {
        ctx.strokeStyle = specs.mask.traceTintHex;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(startX, startY + pairOffset);
        let cx = startX;
        for (let w = 0; w < waves; w++) {
          const amp = w % 2 === 0 ? -18 : 18;
          ctx.lineTo(cx + 8, startY + pairOffset);
          ctx.lineTo(cx + 14, startY + pairOffset + amp);
          ctx.lineTo(cx + 22, startY + pairOffset + amp);
          ctx.lineTo(cx + 28, startY + pairOffset);
          cx += 28;
        }
        ctx.stroke();
      }
    }

    // 5. Crisp Silkscreen outline, reference designators, fiducials & revision block
    ctx.strokeStyle = specs.mask.silkscreenHex;
    ctx.fillStyle = specs.mask.silkscreenHex;
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(22, 22, size - 44, size - 44);

    // Corner optical fiducial targets (metallic pad + silkscreen ring)
    const fids: Array<[number, number]> = [
      [62, 62],
      [size - 62, 62],
      [size - 62, size - 62],
      [62, size - 62],
    ];
    for (const [fx, fy] of fids) {
      ctx.fillStyle = specs.finish.hex;
      ctx.beginPath();
      ctx.arc(fx, fy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = specs.mask.silkscreenHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fx, fy, 17, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Silkscreen title & electrical specs legend
    ctx.fillStyle = specs.mask.silkscreenHex;
    ctx.font = 'bold 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      side === 'top' ? `MERAKI-EDA · ${specs.form.shortLabel.toUpperCase()} REV 4.2` : `BOTTOM LAYER · ${specs.copperLayers}L FR-4`,
      92,
      68,
    );
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `${specs.widthMm.toFixed(0)}x${specs.lengthMm.toFixed(0)}mm · ${specs.copperLayers}L ${specs.finish.shortLabel.toUpperCase()} · ${specs.impedanceLabel}`,
      92,
      size - 44,
    );

    // Component courtyard boxes & reference designators (U1, J1, Y1, VR1, C1..C8, R1..R8)
    const labels =
      side === 'top'
        ? ['U1 SOC', 'VR1 3V3', 'Y1 24MHz', 'J1 IO', 'SW1 RST', 'BT1 3V', 'C1', 'C2', 'C3', 'R1', 'R2', 'R3', 'L1', 'D1 PWR']
        : ['TP1 VIN', 'TP2 GND', 'TP3 CLK', 'TP4 SWD', 'JTAG-10', 'C101', 'C102', 'R101', 'U2 PMIC'];

    ctx.font = 'bold 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (let i = 0; i < labels.length; i++) {
      const lx = 96 + hash01(`slk_x_${side}_${i}`, seed) * (size - 240);
      const ly = 110 + hash01(`slk_y_${side}_${i}`, seed) * (size - 210);
      ctx.fillText(labels[i], lx, ly);
      ctx.lineWidth = 1.4;
      ctx.strokeRect(lx - 4, ly + 4, 34, 18);
    }
    ctx.globalAlpha = 1.0;
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

/**
 * Normalizes planar UVs of an X-rotated ExtrudeGeometry (`rotateX(-PI/2)`) cleanly to `[0, 1]`
 * across `[-widthM/2, +widthM/2] x [-lengthM/2, +lengthM/2]` so our procedural trace & silkscreen
 * CanvasTexture maps edge-to-edge with zero stretching!
 */
function remapBoardTopUvs(geo: THREE.BufferGeometry, widthM: number, lengthM: number): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / widthM + 0.5, 0.5 - z / lengthM);
  }
  uv.needsUpdate = true;
}

function remapBoardBottomUvs(geo: THREE.BufferGeometry, widthM: number, lengthM: number): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, 0.5 - x / widthM, 0.5 - z / lengthM);
  }
  uv.needsUpdate = true;
}

let persistedActiveProbe: PcbProbeChannelId = 'sys_clock';

export function buildPcbBoardMakerAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'PCB_Board_Maker_Root';

  const specs = computePcbSpecs(recipe.geometryParams, recipe.seed);
  const trackedGeos: THREE.BufferGeometry[] = [];
  const trackedMats: THREE.Material[] = [];
  const trackedTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMats.push(m);
    return m;
  };

  const scratchMode = (recipe.geometryParams.scratchMode ?? 0) >= 0.5;
  const activeScratch: PcbScratchLayout | null = scratchMode
    ? recipe.pcbScratch ?? createBlankScratchLayout()
    : null;
  const scratchMetrics = activeScratch
    ? computeScratchMetricsAndDrc(
        activeScratch,
        specs.widthMm,
        specs.lengthMm,
        specs.mountingHolesM,
        specs.holeRadiusM,
      )
    : null;

  // --- Shared PBR Materials ---
  const topTex = createPcbSurfaceTexture(specs, recipe.seed, 'top', activeScratch);
  const botTex = createPcbSurfaceTexture(specs, recipe.seed, 'bottom', activeScratch);
  if (topTex) trackedTex.push(topTex.map, topTex.roughnessMap);
  if (botTex) trackedTex.push(botTex.map, botTex.roughnessMap);

  const pcbMaskMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: topTex ? 0xffffff : new THREE.Color(specs.mask.hex),
      map: topTex?.map ?? null,
      roughnessMap: topTex?.roughnessMap ?? null,
      roughness: Math.min(0.68, specs.mask.roughness + 0.1),
      metalness: 0.05,
      clearcoat: specs.mask.clearcoat * 0.42,
      clearcoatRoughness: 0.34,
    }),
  );

  const pcbBottomMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: botTex ? 0xffffff : new THREE.Color(specs.mask.hex),
      map: botTex?.map ?? null,
      roughness: specs.mask.roughness + 0.05,
      metalness: 0.08,
      clearcoat: specs.mask.clearcoat * 0.7,
    }),
  );

  const fr4EdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2b678,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );

  const fr4CoreMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xc8be84,
      roughness: 0.48,
      metalness: 0.02,
      transmission: isSoftwareGl ? 0 : 0.28,
      opacity: 0.84,
      transparent: true,
    }),
  );

  const copperPlaneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcf7b45,
      roughness: 0.26,
      metalness: 0.92,
    }),
  );

  const padFinishMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(specs.finish.hex),
      roughness: specs.finish.roughness,
      metalness: specs.finish.metalness,
    }),
  );

  const icEpoxyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1e24,
      roughness: 0.46,
      metalness: 0.08,
    }),
  );

  const siliconDieMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x263244,
      roughness: 0.08,
      metalness: 0.86,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
      iridescence: isSoftwareGl ? 0 : 0.65,
      iridescenceIOR: 1.45,
    }),
  );

  const anodizedHeatsinkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: specs.form.id === 'pcie_gpu' ? 0x2a2f38 : 0x353b46,
      roughness: 0.28,
      metalness: 0.86,
    }),
  );

  const brushedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcfd4dc,
      roughness: 0.24,
      metalness: 0.92,
    }),
  );

  const darkPolymerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x15181e,
      roughness: 0.58,
      metalness: 0.04,
    }),
  );

  const smdCeramicMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9c7a4c,
      roughness: 0.36,
      metalness: 0.14,
    }),
  );

  const brassStandoffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a43f,
      roughness: 0.26,
      metalness: 0.9,
    }),
  );

  const capCanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x243b68,
      roughness: 0.26,
      metalness: 0.72,
    }),
  );

  const ferriteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x343840,
      roughness: 0.64,
      metalness: 0.25,
    }),
  );

  const ledPwrMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const led3v3Mat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const ledActMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const ledThermMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.1,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  // --- Elevation coordinates (Bottom-center grounded at y = 0!) ---
  const boardBottomY = specs.standoffHeightM;
  const boardTopY = boardBottomY + specs.thicknessM;

  // =========================================================================
  // 1. MULTI-LAYER EXPLODABLE PCB SUBSTRATE & INTERNAL COPPER STACKUP
  // =========================================================================
  const boardGroup = new THREE.Group();
  boardGroup.name = 'PCB_Substrate_Assembly';
  root.add(boardGroup);

  const boardShape = buildPcbBoardShape(specs);

  // Outer visible top & bottom laminate shell + internal layers that reveal on explodeM > 0
  const mainBoardGeo = trackGeo(
    new THREE.ExtrudeGeometry(boardShape, {
      depth: specs.thicknessM,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: Math.min(0.0004, specs.thicknessM * 0.22),
      bevelThickness: Math.min(0.00025, specs.thicknessM * 0.14),
      curveSegments: 16,
    }),
  );
  // Positive-determinant planar extrusion: 2D (x, -z) -> 3D (x, y, z)
  mainBoardGeo.rotateX(-Math.PI / 2);
  remapBoardTopUvs(mainBoardGeo, specs.widthM, specs.lengthM);

  const mainBoardMesh = new THREE.Mesh(mainBoardGeo, [pcbMaskMat, fr4EdgeMat]);
  mainBoardMesh.position.y = boardBottomY;
  mainBoardMesh.castShadow = true;
  mainBoardMesh.receiveShadow = true;
  boardGroup.add(mainBoardMesh);

  // Bottom silkscreen copper skin (just beneath mainBoardMesh so underside inspection shines!)
  const botPlateGeo = trackGeo(new THREE.ShapeGeometry(boardShape, 12));
  botPlateGeo.rotateX(Math.PI / 2);
  remapBoardBottomUvs(botPlateGeo, specs.widthM, specs.lengthM);
  const botPlateMesh = new THREE.Mesh(botPlateGeo, pcbBottomMat);
  botPlateMesh.position.y = boardBottomY - 0.00018;
  boardGroup.add(botPlateMesh);

  tagInteractivePart(boardGroup, {
    partId: 'pcb_fr4_substrate',
    label: `${specs.copperLayers}-Layer FR-4 Substrate (${specs.mask.shortLabel})`,
    roleSummary: `${specs.widthMm.toFixed(1)}×${specs.lengthMm.toFixed(1)}×${specs.thicknessMm.toFixed(1)}mm ${specs.finish.label} circuit board.`,
    materialSpec: `TG-170 Woven Glass-Epoxy FR-4 · ${specs.copperLayers}× 1oz Copper Planes · ${specs.mask.label}`,
    loadOrRatingSpec: `${specs.impedanceLabel} · ${specs.traceCount} traces · ${specs.viaCount} plated vias`,
    proceduralGeometryNote: 'CCW rounded board perimeter with CW mounting-hole paths + procedural 45° Manhattan trace & silkscreen map.',
    realWorldMechanismNote: 'Pull Explode Stackup to separate internal GND, Power, and Signal copper planes and inspect copper via barrels.',
  });

  // Internal Stackup Planes (nested inside main board at rest, expand dramatically on explodeM > 0!)
  const internalStackGroup = new THREE.Group();
  internalStackGroup.name = 'PCB_Internal_Stackup_Layers';
  root.add(internalStackGroup);

  const stackPlaneMeshes: Array<{ mesh: THREE.Mesh; baseY: number; layerIdx: number; total: number }> = [];
  const innerPlateGeo = trackGeo(
    new THREE.ExtrudeGeometry(boardShape, {
      depth: 0.00035,
      bevelEnabled: false,
      curveSegments: 10,
    }),
  );
  innerPlateGeo.rotateX(-Math.PI / 2);

  const totalInternalLayers = specs.stackupLayers.length;
  for (let i = 0; i < totalInternalLayers; i++) {
    const lDef = specs.stackupLayers[i];
    const t01 = totalInternalLayers > 1 ? 1 - i / (totalInternalLayers - 1) : 0.5;
    const baseY = boardBottomY + 0.0002 + t01 * (specs.thicknessM - 0.0004);
    const mat = lDef.kind === 'fr4_core' ? fr4CoreMat : copperPlaneMat;
    const m = new THREE.Mesh(innerPlateGeo, mat);
    m.position.y = baseY;
    m.scale.set(lDef.kind === 'fr4_core' ? 0.992 : 0.982, 1, lDef.kind === 'fr4_core' ? 0.992 : 0.982);
    m.visible = false; // Revealed cleanly when explodeM > 0.004
    tagInteractivePart(m, {
      partId: `pcb_stack_layer_${i}`,
      label: lDef.name,
      roleSummary:
        lDef.kind === 'fr4_core'
          ? `${lDef.thicknessMm.toFixed(2)}mm woven fiberglass-epoxy dielectric barrier isolating adjacent copper planes.`
          : `${(lDef.thicknessMm * 1000).toFixed(0)}µm (1 oz/ft²) electrodeposited copper foil (${lDef.kind.replace('copper_', '').toUpperCase()}).`,
      materialSpec:
        lDef.kind === 'fr4_core'
          ? 'TG-170 Flame-Retardant FR-4 Prepreg · εr = 4.35 @ 1 GHz'
          : '99.9% High-Conductivity Electrodeposited Copper Foil (1 oz)',
      loadOrRatingSpec:
        lDef.kind === 'fr4_core'
          ? 'Dielectric Breakdown > 45 kV/mm · Controlled Z0 Spacing'
          : `${specs.impedanceLabel} · Low-Inductance Return Path`,
      proceduralGeometryNote: 'True multi-layer internal stackup sheet separated dynamically along +Y.',
      realWorldMechanismNote:
        lDef.kind === 'copper_gnd'
          ? 'Continuous solid ground reference plane shields high-speed striplines and minimizes EMI loop area.'
          : lDef.kind === 'copper_pwr'
            ? 'Low-impedance split power distribution plane feeding clean VCORE, 3.3V, and VIN rails across the board.'
            : lDef.kind === 'fr4_core'
              ? 'Sets exact dielectric height between signal traces and reference ground for 50Ω/90Ω impedance matching.'
              : 'Carries impedance-matched 45° Manhattan signal traces and BGA escape fanout.',
    });
    internalStackGroup.add(m);
    stackPlaneMeshes.push({ mesh: m, baseY, layerIdx: i, total: totalInternalLayers });
  }

  // Dedicated Top Solder Mask cap sheet shown at top of exploded stackup so mask finish & silkscreen stay visible!
  const topMaskSkinGeo = trackGeo(
    new THREE.ExtrudeGeometry(boardShape, {
      depth: 0.00026,
      bevelEnabled: false,
      curveSegments: 12,
    }),
  );
  topMaskSkinGeo.rotateX(-Math.PI / 2);
  remapBoardTopUvs(topMaskSkinGeo, specs.widthM, specs.lengthM);
  const topMaskExplodeMesh = new THREE.Mesh(topMaskSkinGeo, [pcbMaskMat, fr4EdgeMat]);
  topMaskExplodeMesh.position.y = boardTopY;
  topMaskExplodeMesh.visible = false;
  internalStackGroup.add(topMaskExplodeMesh);

  // Brass M3 Standoffs + Mounting Hole Gold Annular Rings (grounds board cleanly to y = 0!)
  const standoffsGroup = new THREE.Group();
  standoffsGroup.name = 'PCB_Brass_Standoffs';
  root.add(standoffsGroup);

  if (specs.mountingHolesM.length > 0) {
    const ringGeo = trackGeo(
      new THREE.CylinderGeometry(specs.holeRadiusM * 1.85, specs.holeRadiusM * 1.85, specs.thicknessM + 0.0005, 16),
    );
    const hexGeo = trackGeo(
      new THREE.CylinderGeometry(specs.holeRadiusM * 1.75, specs.holeRadiusM * 1.75, Math.max(0.0018, specs.standoffHeightM), 6),
    );

    const ringInst = new THREE.InstancedMesh(ringGeo, padFinishMat, specs.mountingHolesM.length);
    const standoffInst = new THREE.InstancedMesh(hexGeo, brassStandoffMat, specs.mountingHolesM.length);
    const dummy = new THREE.Object3D();

    specs.mountingHolesM.forEach(([hx, hz], idx) => {
      dummy.position.set(hx, boardBottomY + specs.thicknessM * 0.5, hz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ringInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(hx, specs.standoffHeightM * 0.5, hz);
      dummy.updateMatrix();
      standoffInst.setMatrixAt(idx, dummy.matrix);
    });
    ringInst.instanceMatrix.needsUpdate = true;
    standoffInst.instanceMatrix.needsUpdate = true;
    standoffInst.castShadow = true;
    standoffsGroup.add(ringInst, standoffInst);
  } else {
    // Low-profile ESD rubber feet for stand-off-free boards (M.2) so bbox.min.y === 0 cleanly
    const footGeo = trackGeo(new THREE.BoxGeometry(specs.widthM * 0.06, specs.standoffHeightM, specs.lengthM * 0.72));
    const f1 = new THREE.Mesh(footGeo, darkPolymerMat);
    f1.position.set(-specs.widthM * 0.36, specs.standoffHeightM * 0.5, 0);
    const f2 = new THREE.Mesh(footGeo, darkPolymerMat);
    f2.position.set(specs.widthM * 0.36, specs.standoffHeightM * 0.5, 0);
    standoffsGroup.add(f1, f2);
  }

  // =========================================================================
  // 2. TOP COMPONENTS ASSEMBLY (Explodes cleanly above board surface!)
  // =========================================================================
  const componentsGroup = new THREE.Group();
  componentsGroup.name = 'PCB_Surface_Components';
  root.add(componentsGroup);

  const W = specs.widthM;
  const L = specs.lengthM;
  let socHeightM = 0.0024;
  const heatsinkGroup = new THREE.Group();
  heatsinkGroup.name = 'PCB_Heatsink_Assembly';
  const scratchPlungers: THREE.Mesh[] = [];
  let btnPlunger: THREE.Mesh | null = null;

  if (activeScratch) {
    // --- SCRATCH BUILDER MODE: Render ONLY user-placed custom components & real bottom-trace vias ---
    componentsGroup.add(heatsinkGroup);
    heatsinkGroup.visible = false;

    const placedById = new Map(activeScratch.components.map((c) => [c.id, c]));
    const viaPts: Array<[number, number]> = [];
    for (const tr of activeScratch.traces) {
      if (tr.layer === 'bottom') {
        const a = placedById.get(tr.fromId);
        const b = placedById.get(tr.toId);
        if (a) viaPts.push([a.xNorm * W, a.zNorm * L]);
        if (b) viaPts.push([b.xNorm * W, b.zNorm * L]);
      }
    }
    if (viaPts.length > 0) {
      const sViaGeo = trackGeo(new THREE.CylinderGeometry(0.0008, 0.0008, specs.thicknessM + 0.0004, 10));
      const sViaInst = new THREE.InstancedMesh(sViaGeo, padFinishMat, viaPts.length);
      const vd = new THREE.Object3D();
      viaPts.forEach(([vx, vz], idx) => {
        vd.position.set(vx, boardBottomY + specs.thicknessM * 0.5, vz);
        vd.rotation.set(0, 0, 0);
        vd.scale.set(1, 1, 1);
        vd.updateMatrix();
        sViaInst.setMatrixAt(idx, vd.matrix);
      });
      sViaInst.instanceMatrix.needsUpdate = true;
      boardGroup.add(sViaInst);
    }

    const btnPlungerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.08 }));
    const ledPalette = [ledPwrMat, led3v3Mat, ledActMat];
    let ledIdx = 0;

    for (const comp of activeScratch.components) {
      const pSpec = getScratchPartSpec(comp.kind);
      const pw = pSpec.widthMm / 1000;
      const pd = pSpec.lengthMm / 1000;
      const ph = pSpec.heightMm / 1000;
      const partGrp = new THREE.Group();
      partGrp.name = `Scratch_${comp.ref}_${comp.kind}`;
      partGrp.position.set(comp.xNorm * W, boardTopY, comp.zNorm * L);
      partGrp.rotation.y = (comp.rotDeg * Math.PI) / 180;

      if (comp.kind === 'mcu_qfp') {
        const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw * 0.82, ph, pd * 0.82)), icEpoxyMat);
        body.position.y = ph * 0.5;
        body.castShadow = true;
        const leadStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph * 0.25, pd * 0.72)), brushedSteelMat);
        leadStrip.position.y = ph * 0.14;
        const leadStrip2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw * 0.72, ph * 0.25, pd)), brushedSteelMat);
        leadStrip2.position.y = ph * 0.14;
        partGrp.add(body, leadStrip, leadStrip2);
      } else if (comp.kind === 'bga_soc') {
        const sub = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph * 0.52, pd)), icEpoxyMat);
        sub.position.y = ph * 0.26;
        sub.castShadow = true;
        const die = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw * 0.66, ph * 0.52, pd * 0.66)), siliconDieMat);
        die.position.y = ph * 0.76;
        die.castShadow = true;
        partGrp.add(sub, die);
      } else if (comp.kind === 'usb_c') {
        const shell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph, pd)), brushedSteelMat);
        shell.position.y = ph * 0.5;
        shell.castShadow = true;
        const mouth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw * 0.78, ph * 0.45, pd * 0.25)), darkPolymerMat);
        mouth.position.set(0, ph * 0.5, -pd * 0.39);
        partGrp.add(shell, mouth);
      } else if (comp.kind === 'pin_header') {
        const shroud = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph * 0.3, pd)), darkPolymerMat);
        shroud.position.y = ph * 0.15;
        const hPinGeo = trackGeo(new THREE.BoxGeometry(0.00065, ph, 0.00065));
        const hPinInst = new THREE.InstancedMesh(hPinGeo, padFinishMat, 8);
        const hd = new THREE.Object3D();
        for (let col = 0; col < 4; col++) {
          for (let row = 0; row < 2; row++) {
            hd.position.set((col - 1.5) * 0.00254, ph * 0.5, (row - 0.5) * 0.00254);
            hd.updateMatrix();
            hPinInst.setMatrixAt(col * 2 + row, hd.matrix);
          }
        }
        hPinInst.instanceMatrix.needsUpdate = true;
        partGrp.add(shroud, hPinInst);
      } else if (comp.kind === 'cap_elec') {
        const can = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(pw * 0.46, pw * 0.46, ph, 16)), capCanMat);
        can.position.y = ph * 0.5;
        can.castShadow = true;
        const capTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(pw * 0.38, pw * 0.38, 0.00035, 16)), brushedSteelMat);
        capTop.position.y = ph + 0.0001;
        partGrp.add(can, capTop);
      } else if (comp.kind === 'inductor') {
        const choke = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph, pd)), ferriteMat);
        choke.position.y = ph * 0.5;
        choke.castShadow = true;
        partGrp.add(choke);
      } else if (comp.kind === 'xtal') {
        const can = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph, pd)), brushedSteelMat);
        can.position.y = ph * 0.5;
        can.castShadow = true;
        partGrp.add(can);
      } else if (comp.kind === 'tact_btn') {
        const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph * 0.65, pd)), brushedSteelMat);
        housing.position.y = ph * 0.325;
        housing.userData.pcbAction = 'pcb_press_reset';
        const plunger = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(pw * 0.28, pw * 0.28, ph * 0.55, 14)), btnPlungerMat);
        plunger.position.y = ph * 0.8;
        plunger.userData.pcbAction = 'pcb_press_reset';
        const hit = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(Math.max(0.012, pw * 2.0), 0.012, Math.max(0.012, pd * 2.0))),
          trackMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
        );
        hit.position.y = 0.005;
        hit.userData.pcbAction = 'pcb_press_reset';
        scratchPlungers.push(plunger);
        partGrp.add(housing, plunger, hit);
      } else if (comp.kind === 'led_smd') {
        const lMat = ledPalette[ledIdx++ % ledPalette.length];
        const lamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph, pd)), lMat);
        lamp.position.y = ph * 0.5;
        partGrp.add(lamp);
      } else {
        // 0603 SMD resistor with silver end-caps
        const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, ph, pd)), smdCeramicMat);
        body.position.y = ph * 0.5;
        const capGeo = trackGeo(new THREE.BoxGeometry(pw * 0.22, ph * 1.05, pd * 1.04));
        const c1 = new THREE.Mesh(capGeo, brushedSteelMat);
        c1.position.set(-pw * 0.4, ph * 0.5, 0);
        const c2 = new THREE.Mesh(capGeo, brushedSteelMat);
        c2.position.set(pw * 0.4, ph * 0.5, 0);
        partGrp.add(body, c1, c2);
      }

      tagInteractivePart(partGrp, {
        partId: `scratch_${comp.id}`,
        label: `${comp.ref} · ${pSpec.label}`,
        roleSummary: pSpec.description,
        materialSpec: `${specs.finish.label} Land Pattern · ${comp.rotDeg}° Orientation`,
        loadOrRatingSpec: `Est. $${pSpec.costUsd.toFixed(2)} · ${pSpec.powerW.toFixed(2)}W`,
        proceduralGeometryNote: 'User-placed custom scratch PCB component synced to recipe.pcbScratch.',
        realWorldMechanismNote: 'Edit, rotate, route 45° traces, or remove directly inside the Scratch PCB Designer panel.',
      });
      componentsGroup.add(partGrp);
    }
  } else {
  // --- A. HERO PROCESSOR / SoC / GPU / CONTROLLER + REMOVABLE HEATSINK ---
  const socGroup = new THREE.Group();
  socGroup.name = 'PCB_Main_Processor_U1';
  const socX =
    specs.form.id === 'mini_itx'
      ? -W * 0.04
      : specs.form.id === 'pcie_gpu'
        ? -W * 0.06
        : specs.form.id === 'm2_nvme'
          ? -W * 0.16
          : 0.0;
  const socZ =
    specs.form.id === 'mini_itx'
      ? -L * 0.06
      : specs.form.id === 'pcie_gpu'
        ? 0.0
        : specs.form.id === 'm2_nvme'
          ? 0.0
          : -L * 0.04;
  socGroup.position.set(socX, boardTopY, socZ);
  componentsGroup.add(socGroup);

  const socSizeM =
    specs.form.id === 'mini_itx'
      ? 0.038
      : specs.form.id === 'pcie_gpu'
        ? 0.036
        : specs.form.id === 'arm_sbc'
          ? 0.017
          : specs.form.id === 'm2_nvme'
            ? 0.013
            : specs.form.id === 'custom_fpga'
              ? 0.024
              : 0.014;
  socHeightM = specs.form.id === 'mini_itx' ? 0.0055 : 0.0024;

  // Interposer / BGA substrate
  const interposerGeo = trackGeo(new THREE.BoxGeometry(socSizeM, socHeightM * 0.55, socSizeM));
  const interposerMesh = new THREE.Mesh(interposerGeo, icEpoxyMat);
  interposerMesh.position.y = socHeightM * 0.275;
  interposerMesh.castShadow = true;
  socGroup.add(interposerMesh);

  // Polished Silicon Die / Nickel IHS Lid
  const dieGeo = trackGeo(new THREE.BoxGeometry(socSizeM * 0.72, socHeightM * 0.55, socSizeM * 0.72));
  const dieMesh = new THREE.Mesh(
    dieGeo,
    specs.form.id === 'mini_itx' ? brushedSteelMat : siliconDieMat,
  );
  dieMesh.position.y = socHeightM * 0.82;
  dieMesh.castShadow = true;
  socGroup.add(dieMesh);

  // Socket retention frame for Mini-ITX or gull-wing leads for MCU Dev Board
  if (specs.form.id === 'mini_itx') {
    const frameGeo = trackGeo(new THREE.BoxGeometry(socSizeM * 1.18, 0.0028, socSizeM * 1.18));
    const frameMesh = new THREE.Mesh(frameGeo, brushedSteelMat);
    frameMesh.position.y = 0.0014;
    socGroup.add(frameMesh);
  } else if (specs.form.id === 'mcu_dev') {
    const pinGeo = trackGeo(new THREE.BoxGeometry(0.00055, 0.0006, 0.0024));
    const pinsPerSide = 12;
    const pinInst = new THREE.InstancedMesh(pinGeo, brushedSteelMat, pinsPerSide * 4);
    const d = new THREE.Object3D();
    let pIdx = 0;
    for (let s = 0; s < 4; s++) {
      for (let k = 0; k < pinsPerSide; k++) {
        const frac = (k / (pinsPerSide - 1) - 0.5) * socSizeM * 0.86;
        const edge = socSizeM * 0.5 + 0.0011;
        if (s === 0) {
          d.position.set(frac, 0.00035, edge);
          d.rotation.set(0, 0, 0);
        } else if (s === 1) {
          d.position.set(frac, 0.00035, -edge);
          d.rotation.set(0, 0, 0);
        } else if (s === 2) {
          d.position.set(edge, 0.00035, frac);
          d.rotation.set(0, Math.PI / 2, 0);
        } else {
          d.position.set(-edge, 0.00035, frac);
          d.rotation.set(0, Math.PI / 2, 0);
        }
        d.updateMatrix();
        pinInst.setMatrixAt(pIdx++, d.matrix);
      }
    }
    pinInst.instanceMatrix.needsUpdate = true;
    socGroup.add(pinInst);
  }

  tagInteractivePart(socGroup, {
    partId: 'pcb_soc_u1',
    label: `U1 · ${specs.form.socLabel}`,
    roleSummary: `Primary compute silicon running up to ${specs.form.clockMhz} MHz at ${specs.form.vcoreV.toFixed(2)}V VCORE.`,
    materialSpec: 'Monocrystalline Silicon Die · Organic BGA Interposer · Nickel-Plated Copper IHS',
    loadOrRatingSpec: `TDP ${specs.form.peakWatts}W Peak · TjMax 95°C Thermal Throttle`,
    proceduralGeometryNote: 'Centered BGA/QFP package seated directly atop top copper pad plane.',
    realWorldMechanismNote: 'Removing the heatsink under Stress Load drives die junction temperature into realistic thermal throttling.',
  });

  // --- B. REMOVABLE ANODIZED FINNED HEATSINK + COPPER HEATPIPES ---
  heatsinkGroup.position.set(socX, boardTopY + socHeightM + 0.0004, socZ);
  componentsGroup.add(heatsinkGroup);

  const hsW =
    specs.form.id === 'pcie_gpu'
      ? W * 0.52
      : specs.form.id === 'mini_itx'
        ? 0.056
        : specs.form.id === 'm2_nvme'
          ? W * 0.66
          : socSizeM * 1.15;
  const hsD =
    specs.form.id === 'pcie_gpu'
      ? L * 0.58
      : specs.form.id === 'mini_itx'
        ? 0.056
        : specs.form.id === 'm2_nvme'
          ? L * 0.78
          : socSizeM * 1.15;
  const hsH =
    specs.form.id === 'pcie_gpu'
      ? 0.022
      : specs.form.id === 'mini_itx'
        ? 0.026
        : specs.form.id === 'm2_nvme'
          ? 0.0042
          : 0.0095;

  const hsBaseH = Math.max(0.0014, hsH * 0.22);
  const hsBaseGeo = trackGeo(new THREE.BoxGeometry(hsW, hsBaseH, hsD));
  const hsBaseMesh = new THREE.Mesh(hsBaseGeo, anodizedHeatsinkMat);
  hsBaseMesh.position.y = hsBaseH * 0.5;
  hsBaseMesh.castShadow = true;
  heatsinkGroup.add(hsBaseMesh);

  const finCount = specs.form.id === 'pcie_gpu' ? 18 : specs.form.id === 'mini_itx' ? 12 : 7;
  const finThick = Math.max(0.0008, (hsW / finCount) * 0.36);
  const finH = hsH - hsBaseH;
  const finGeo = trackGeo(new THREE.BoxGeometry(finThick, finH, hsD * 0.96));
  const finInst = new THREE.InstancedMesh(finGeo, anodizedHeatsinkMat, finCount);
  const finDummy = new THREE.Object3D();
  for (let i = 0; i < finCount; i++) {
    const fx = ((i / Math.max(1, finCount - 1)) - 0.5) * (hsW - finThick * 1.4);
    finDummy.position.set(fx, hsBaseH + finH * 0.5, 0);
    finDummy.rotation.set(0, 0, 0);
    finDummy.scale.set(1, 1, 1);
    finDummy.updateMatrix();
    finInst.setMatrixAt(i, finDummy.matrix);
  }
  finInst.instanceMatrix.needsUpdate = true;
  finInst.castShadow = true;
  heatsinkGroup.add(finInst);

  // Dual parallel-transport copper heatpipes on Mini-ITX & GPU cards
  if (specs.form.id === 'mini_itx' || specs.form.id === 'pcie_gpu') {
    for (const sign of [-1, 1]) {
      const pts = [
        new THREE.Vector3(-hsW * 0.44, hsBaseH * 0.7, sign * hsD * 0.18),
        new THREE.Vector3(-hsW * 0.16, hsBaseH * 0.7, sign * hsD * 0.18),
        new THREE.Vector3(hsW * 0.16, hsH * 0.62, sign * hsD * 0.24),
        new THREE.Vector3(hsW * 0.44, hsH * 0.62, sign * hsD * 0.24),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const pipeGeo = trackGeo(buildBishopTubeGeometry(curve, 18, 10, () => 0.0024));
      const pipeMesh = new THREE.Mesh(pipeGeo, copperPlaneMat);
      heatsinkGroup.add(pipeMesh);
    }
  }

  tagInteractivePart(heatsinkGroup, {
    partId: 'pcb_heatsink',
    label: 'Anodized Finned Heatsink & Thermal Interface',
    roleSummary: 'Extruded 6063 aluminum cooling fins dissipating SoC heat via convection.',
    materialSpec: 'Black Anodized 6063-T5 Aluminum · Sintered Copper Heatpipes · 8.5 W/m·K TIM Paste',
    loadOrRatingSpec: `Thermal Resistance ~${specs.form.id === 'pcie_gpu' || specs.form.id === 'mini_itx' ? '0.24' : '2.1'} °C/W`,
    proceduralGeometryNote: 'Instanced high-surface-area fin array + twist-free Bishop-frame copper heatpipes.',
    realWorldMechanismNote: 'Click heatsink in 3D or in the PCB Lab HUD to detach it and watch live silicon die thermals climb!',
    joint: {
      jointId: 'heatsink_latch',
      kind: 'latch',
      axis: [0, 1, 0],
      pivotLocal: [0, 0, 0],
      minLimit: 0,
      maxLimit: 0.04,
      currentValue: specs.heatsinkInstalled ? 0 : 0.04,
      dispatchActionId: 'pcb_toggle_heatsink',
      actionLabel: 'Install / Remove Heatsink',
    },
  });

  // --- C. FORM-SPECIFIC HARDWARE: MEMORY, SLOTS, I/O PORTS, EDGE FINGERS, HEADERS ---
  const ioGroup = new THREE.Group();
  ioGroup.name = 'PCB_IO_And_Connectors';
  componentsGroup.add(ioGroup);

  // 1. Gold Edge Fingers (PCIe x16 or M.2 M-Key)
  if (specs.form.hasEdgeFingers === 'pcie_x16') {
    const fingerCount = 34;
    const fingerGeo = trackGeo(new THREE.BoxGeometry(0.0012, specs.thicknessM + 0.00035, 0.0085));
    const fingerInst = new THREE.InstancedMesh(fingerGeo, padFinishMat, fingerCount);
    const d = new THREE.Object3D();
    for (let i = 0; i < fingerCount; i++) {
      const fx = -W * 0.24 + (i / (fingerCount - 1)) * (W * 0.44);
      d.position.set(fx, boardBottomY + specs.thicknessM * 0.5, L * 0.5 - 0.0044);
      d.updateMatrix();
      fingerInst.setMatrixAt(i, d.matrix);
    }
    fingerInst.instanceMatrix.needsUpdate = true;
    root.add(fingerInst);

    // Stainless Steel PCIe Rear I/O Bracket with DisplayPort & HDMI cutouts
    const bracketGroup = new THREE.Group();
    const plateGeo = trackGeo(new THREE.BoxGeometry(0.0016, 0.036, L * 1.06));
    const plateMesh = new THREE.Mesh(plateGeo, brushedSteelMat);
    plateMesh.position.set(-W * 0.5 - 0.0012, boardTopY + 0.012, 0);
    plateMesh.castShadow = true;
    bracketGroup.add(plateMesh);

    const dpGeo = trackGeo(new THREE.BoxGeometry(0.011, 0.0062, 0.016));
    for (let p = 0; p < 3; p++) {
      const dp = new THREE.Mesh(dpGeo, brushedSteelMat);
      dp.position.set(-W * 0.5 + 0.006, boardTopY + 0.0038, -L * 0.28 + p * 0.024);
      bracketGroup.add(dp);
    }
    // 8× GDDR6 memory packages surrounding GPU die
    const gddrGeo = trackGeo(new THREE.BoxGeometry(0.011, 0.0016, 0.013));
    const gddrInst = new THREE.InstancedMesh(gddrGeo, icEpoxyMat, 8);
    const gPositions: Array<[number, number]> = [
      [socX - 0.031, socZ - 0.014],
      [socX - 0.031, socZ + 0.014],
      [socX + 0.031, socZ - 0.014],
      [socX + 0.031, socZ + 0.014],
      [socX - 0.014, socZ - 0.030],
      [socX + 0.014, socZ - 0.030],
      [socX - 0.014, socZ + 0.030],
      [socX + 0.014, socZ + 0.030],
    ];
    gPositions.forEach(([gx, gz], idx) => {
      d.position.set(gx, boardTopY + 0.0008, gz);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      gddrInst.setMatrixAt(idx, d.matrix);
    });
    gddrInst.instanceMatrix.needsUpdate = true;
    ioGroup.add(bracketGroup, gddrInst);
  } else if (specs.form.hasEdgeFingers === 'm2_mkey') {
    const fingerCount = 16;
    const fingerGeo = trackGeo(new THREE.BoxGeometry(0.0055, specs.thicknessM + 0.0003, 0.00075));
    const fingerInst = new THREE.InstancedMesh(fingerGeo, padFinishMat, fingerCount);
    const d = new THREE.Object3D();
    for (let i = 0; i < fingerCount; i++) {
      const fz = -L * 0.41 + (i / (fingerCount - 1)) * (L * 0.82);
      d.position.set(-W * 0.5 + 0.0029, boardBottomY + specs.thicknessM * 0.5, fz);
      d.updateMatrix();
      fingerInst.setMatrixAt(i, d.matrix);
    }
    fingerInst.instanceMatrix.needsUpdate = true;
    root.add(fingerInst);

    // Dual 3D NAND Flash packages + DRAM cache
    const nandGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.0018, 0.014));
    for (const nx of [0.006, 0.025]) {
      const nand = new THREE.Mesh(nandGeo, icEpoxyMat);
      nand.position.set(nx, boardTopY + 0.0009, 0);
      nand.castShadow = true;
      ioGroup.add(nand);
    }
  } else if (specs.form.id === 'mini_itx') {
    // Dual DDR5 DIMM slots on right side
    const dimmGeo = trackGeo(new THREE.BoxGeometry(0.0065, 0.013, 0.118));
    for (const dx of [W * 0.27, W * 0.34]) {
      const dimm = new THREE.Mesh(dimmGeo, darkPolymerMat);
      dimm.position.set(dx, boardTopY + 0.0065, -L * 0.02);
      dimm.castShadow = true;
      ioGroup.add(dimm);
    }
    // Metal-reinforced PCIe x16 Slot along front edge
    const pcieGeo = trackGeo(new THREE.BoxGeometry(0.089, 0.010, 0.009));
    const pcieSlot = new THREE.Mesh(pcieGeo, brushedSteelMat);
    pcieSlot.position.set(-W * 0.04, boardTopY + 0.005, L * 0.38);
    pcieSlot.castShadow = true;
    ioGroup.add(pcieSlot);

    // Rear I/O Shield Stack (USB / RJ45 / Audio jacks) on left edge
    const rearIoGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.024, 0.112));
    const rearIo = new THREE.Mesh(rearIoGeo, brushedSteelMat);
    rearIo.position.set(-W * 0.5 + 0.010, boardTopY + 0.012, -L * 0.06);
    rearIo.castShadow = true;
    ioGroup.add(rearIo);

    // 24-Pin ATX Power Header on right edge
    const atxGeo = trackGeo(new THREE.BoxGeometry(0.010, 0.012, 0.052));
    const atx = new THREE.Mesh(atxGeo, darkPolymerMat);
    atx.position.set(W * 0.43, boardTopY + 0.006, L * 0.04);
    ioGroup.add(atx);

    // CR2032 Lithium Coin Cell CMOS Battery
    const batGroup = new THREE.Group();
    const batHolder = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0115, 0.0115, 0.0032, 24)), darkPolymerMat);
    batHolder.position.y = 0.0016;
    const batCell = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0098, 0.0098, 0.0036, 24)), brushedSteelMat);
    batCell.position.y = 0.0022;
    batGroup.add(batHolder, batCell);
    batGroup.position.set(-W * 0.28, boardTopY, L * 0.24);
    ioGroup.add(batGroup);
  } else if (specs.form.id === 'arm_sbc') {
    // 2x20 40-Pin Gold GPIO Header along back edge
    const headerBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.051, 0.0026, 0.0052)),
      darkPolymerMat,
    );
    headerBase.position.set(-W * 0.06, boardTopY + 0.0013, -L * 0.39);
    ioGroup.add(headerBase);

    const gPinGeo = trackGeo(new THREE.BoxGeometry(0.00065, 0.0085, 0.00065));
    const gPinInst = new THREE.InstancedMesh(gPinGeo, padFinishMat, 40);
    const d = new THREE.Object3D();
    for (let col = 0; col < 20; col++) {
      for (let row = 0; row < 2; row++) {
        const px = -W * 0.06 + (col - 9.5) * 0.00254;
        const pz = -L * 0.39 + (row - 0.5) * 0.00254;
        d.position.set(px, boardTopY + 0.0044, pz);
        d.updateMatrix();
        gPinInst.setMatrixAt(col * 2 + row, d.matrix);
      }
    }
    gPinInst.instanceMatrix.needsUpdate = true;
    ioGroup.add(gPinInst);

    // RJ45 Gigabit Ethernet + Dual Stacked USB-A ports along right edge
    const rj45 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.021, 0.0135, 0.016)), brushedSteelMat);
    rj45.position.set(W * 0.5 - 0.0095, boardTopY + 0.00675, -L * 0.22);
    rj45.castShadow = true;
    const usbA1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.017, 0.015, 0.0135)), brushedSteelMat);
    usbA1.position.set(W * 0.5 - 0.0075, boardTopY + 0.0075, L * 0.06);
    usbA1.castShadow = true;
    const usbA2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.017, 0.015, 0.0135)), brushedSteelMat);
    usbA2.position.set(W * 0.5 - 0.0075, boardTopY + 0.0075, L * 0.30);
    usbA2.castShadow = true;
    // USB-C Power + Micro-HDMI along front edge
    const usbC = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.009, 0.0034, 0.0075)), brushedSteelMat);
    usbC.position.set(-W * 0.34, boardTopY + 0.0017, L * 0.5 - 0.0035);
    const hdmi = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0075, 0.0032, 0.007)), brushedSteelMat);
    hdmi.position.set(-W * 0.14, boardTopY + 0.0016, L * 0.5 - 0.0035);
    ioGroup.add(rj45, usbA1, usbA2, usbC, hdmi);
  } else {
    // MCU Dev Board & Custom FPGA: Dual female/male GPIO header rails + USB-C + Barrel Jack
    const railLen = W * 0.62;
    const railGeo = trackGeo(new THREE.BoxGeometry(railLen, 0.0068, 0.0032));
    const topRail = new THREE.Mesh(railGeo, darkPolymerMat);
    topRail.position.set(W * 0.06, boardTopY + 0.0034, -L * 0.41);
    const botRail = new THREE.Mesh(railGeo, darkPolymerMat);
    botRail.position.set(W * 0.06, boardTopY + 0.0034, L * 0.41);
    ioGroup.add(topRail, botRail);

    const pinCount = 16;
    const pinGeo = trackGeo(new THREE.BoxGeometry(0.00065, 0.0092, 0.00065));
    const pinInst = new THREE.InstancedMesh(pinGeo, padFinishMat, pinCount * 2);
    const d = new THREE.Object3D();
    for (let i = 0; i < pinCount; i++) {
      const px = W * 0.06 + (i / (pinCount - 1) - 0.5) * (railLen * 0.9);
      d.position.set(px, boardTopY + 0.0046, -L * 0.41);
      d.updateMatrix();
      pinInst.setMatrixAt(i, d.matrix);
      d.position.set(px, boardTopY + 0.0046, L * 0.41);
      d.updateMatrix();
      pinInst.setMatrixAt(pinCount + i, d.matrix);
    }
    pinInst.instanceMatrix.needsUpdate = true;
    ioGroup.add(pinInst);

    const usbC = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0092, 0.0038, 0.0095)), brushedSteelMat);
    usbC.position.set(-W * 0.5 + 0.0042, boardTopY + 0.0019, -L * 0.18);
    usbC.castShadow = true;
    const barrelJack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0135, 0.0105, 0.009)), darkPolymerMat);
    barrelJack.position.set(-W * 0.5 + 0.0065, boardTopY + 0.00525, L * 0.22);
    barrelJack.castShadow = true;
    ioGroup.add(usbC, barrelJack);
  }

  tagInteractivePart(ioGroup, {
    partId: 'pcb_io_connectors',
    label: 'I/O Ports, Expansion Slots & Gold Headers',
    roleSummary: 'High-speed shielded connectors, bus expansion slots, and 2.54mm GPIO headers.',
    materialSpec: '30µ" Gold-Plated Phosphor Bronze Contacts · Nickel-Plated Brass EMI Shells',
    loadOrRatingSpec: 'Rated 10,000+ Mating Cycles (USB-C) · 90Ω Impedance-Matched Pins',
    proceduralGeometryNote: 'Instanced gold header pin arrays + form-factor-accurate slot & I/O shield blocks.',
    realWorldMechanismNote: 'Provides power delivery, JTAG/SWD debugging, and peripheral interconnects.',
  });

  // --- D. VRM POWER STAGE (FERRITE CHOKES + ELECTROLYTIC CAPACITORS) ---
  const vrmGroup = new THREE.Group();
  vrmGroup.name = 'PCB_VRM_Power_Stage';
  componentsGroup.add(vrmGroup);

  const phaseCount =
    specs.form.id === 'mini_itx' || specs.form.id === 'pcie_gpu'
      ? 6
      : specs.form.id === 'm2_nvme'
        ? 2
        : 3;

  const chokeSize = specs.form.id === 'm2_nvme' ? 0.0034 : 0.0068;
  const chokeGeo = trackGeo(new THREE.BoxGeometry(chokeSize, chokeSize * 0.62, chokeSize));
  const chokeInst = new THREE.InstancedMesh(chokeGeo, ferriteMat, phaseCount);

  const capR = specs.form.id === 'm2_nvme' ? 0.0015 : 0.0031;
  const capH = specs.form.id === 'm2_nvme' ? 0.0022 : 0.0072;
  const capGeo = trackGeo(new THREE.CylinderGeometry(capR, capR, capH, 16));
  const capInst = new THREE.InstancedMesh(capGeo, capCanMat, phaseCount);

  const vrmDummy = new THREE.Object3D();
  const vrmSpan = Math.min(L * 0.56, phaseCount * (chokeSize * 1.45));
  const vrmBaseX =
    specs.form.id === 'pcie_gpu'
      ? W * 0.25
      : specs.form.id === 'mini_itx'
        ? -W * 0.26
        : -W * 0.26;

  for (let i = 0; i < phaseCount; i++) {
    const fz = phaseCount > 1 ? (i / (phaseCount - 1) - 0.5) * vrmSpan : 0;
    vrmDummy.position.set(vrmBaseX, boardTopY + chokeSize * 0.31, fz);
    vrmDummy.rotation.set(0, 0, 0);
    vrmDummy.scale.set(1, 1, 1);
    vrmDummy.updateMatrix();
    chokeInst.setMatrixAt(i, vrmDummy.matrix);

    vrmDummy.position.set(vrmBaseX - chokeSize * 1.4, boardTopY + capH * 0.5, fz);
    vrmDummy.updateMatrix();
    capInst.setMatrixAt(i, vrmDummy.matrix);
  }
  chokeInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  chokeInst.castShadow = true;
  capInst.castShadow = true;
  vrmGroup.add(chokeInst, capInst);

  tagInteractivePart(vrmGroup, {
    partId: 'pcb_vrm_stage',
    label: `${phaseCount}-Phase Buck VRM & Polymer Capacitors`,
    roleSummary: `Steps ${specs.form.nominalVinV.toFixed(1)}V input rail down to ultra-clean ${specs.form.vcoreV.toFixed(2)}V VCORE.`,
    materialSpec: 'Shielded Ferrite Power Inductors · 105°C Solid Polymer Aluminum Capacitors',
    loadOrRatingSpec: `Up to ${(specs.form.peakWatts / Math.max(0.8, specs.form.vcoreV)).toFixed(0)}A Multi-Phase Output · <25mV Ripple`,
    proceduralGeometryNote: 'Instanced ferrite chokes and cylindrical solid-polymer capacitors aligned beside SoC power planes.',
    realWorldMechanismNote: 'High-ripple stress heats solid polymer capacitors—check Consumable Lifespans for 105°C cap endurance hours.',
  });

  // --- E. INTERACTIVE TACTILE RESET BUTTON (CLICKABLE IN 3D!) ---
  const resetBtnGroup = new THREE.Group();
  resetBtnGroup.name = 'PCB_Tactile_Reset_Switch';
  const btnX = specs.form.id === 'm2_nvme' ? W * 0.38 : W * 0.36;
  const btnZ = specs.form.id === 'm2_nvme' ? -L * 0.25 : L * 0.32;
  resetBtnGroup.position.set(btnX, boardTopY, btnZ);
  componentsGroup.add(resetBtnGroup);

  const btnHousing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0056, 0.0022, 0.0056)), brushedSteelMat);
  btnHousing.position.y = 0.0011;
  btnHousing.userData.pcbAction = 'pcb_press_reset';
  const btnPlungerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.08 }));
  btnPlunger = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0017, 0.0017, 0.0022, 16)), btnPlungerMat);
  btnPlunger.position.y = 0.0027;
  btnPlunger.userData.pcbAction = 'pcb_press_reset';
  // Invisible ergonomic hit box so clicking the tiny SMD tactile button in 3D is effortless!
  const btnHitMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.016, 0.012, 0.016)),
    trackMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
  );
  btnHitMesh.position.y = 0.005;
  btnHitMesh.userData.pcbAction = 'pcb_press_reset';
  resetBtnGroup.add(btnHousing, btnPlunger, btnHitMesh);

  tagInteractivePart(resetBtnGroup, {
    partId: 'pcb_reset_switch',
    label: 'SW1 · Tactile Hardware Reset Switch',
    roleSummary: 'Momentary SPST micro-switch pulling MCU/SoC nRESET low.',
    materialSpec: 'Stainless Dome Contact · High-Temp LCP Polymer Actuator',
    loadOrRatingSpec: '100,000 Actuation Cycles · 160gf Tactile Snap',
    proceduralGeometryNote: 'SMD tactile micro-switch wrapped in an enlarged invisible pointer hit collider.',
    realWorldMechanismNote: 'Click directly in 3D or press Reset in the HUD to reboot rails and trigger a power-on reset pulse.',
    joint: {
      jointId: 'reset_plunger',
      kind: 'spring',
      axis: [0, -1, 0],
      pivotLocal: [0, 0.0027, 0],
      minLimit: 0,
      maxLimit: 0.0009,
      currentValue: 0,
      dispatchActionId: 'pcb_press_reset',
      actionLabel: 'Press Hardware Reset',
    },
  });

  // --- F. LIVE GLOWING SMD STATUS LEDs (PWR, 3V3, ACT, THERM) ---
  const ledGeo = trackGeo(new THREE.BoxGeometry(0.0024, 0.0011, 0.0015));
  const ledDefs: Array<{ mat: THREE.MeshStandardMaterial; offset: number }> = [
    { mat: ledPwrMat, offset: -0.0075 },
    { mat: led3v3Mat, offset: -0.0025 },
    { mat: ledActMat, offset: 0.0025 },
    { mat: ledThermMat, offset: 0.0075 },
  ];
  const ledBaseX = Math.max(-W * 0.36, btnX - 0.018);
  const ledBaseZ = specs.form.id === 'm2_nvme' ? L * 0.30 : btnZ;
  for (const ld of ledDefs) {
    const ledMesh = new THREE.Mesh(ledGeo, ld.mat);
    ledMesh.position.set(ledBaseX + ld.offset, boardTopY + 0.00055, ledBaseZ);
    componentsGroup.add(ledMesh);
  }

  // --- G. CRYSTAL OSCILLATOR METAL CAN + INSTANCED 0603 SMD PASSIVES & PLATED VIAS ---
  const xtalMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0052, 0.0014, 0.0034)), brushedSteelMat);
  xtalMesh.position.set(socX + socSizeM * 0.72, boardTopY + 0.0007, socZ + socSizeM * 0.28);
  componentsGroup.add(xtalMesh);

  // Instanced 0603 SMD Resistors & MLCC Decoupling Capacitors (zero draw-call bloat!)
  const smdCount = Math.min(140, Math.max(24, Math.round(32 + specs.traceDensity01 * 90)));
  const smdGeo = trackGeo(new THREE.BoxGeometry(0.0019, 0.00075, 0.0010));
  const smdInst = new THREE.InstancedMesh(smdGeo, smdCeramicMat, smdCount);

  const viaCountVis = Math.min(110, Math.max(24, Math.round(28 + specs.traceDensity01 * 72)));
  const viaGeo = trackGeo(new THREE.CylinderGeometry(0.00055, 0.00055, specs.thicknessM + 0.00035, 8));
  const viaInst = new THREE.InstancedMesh(viaGeo, padFinishMat, viaCountVis);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < smdCount; i++) {
    let sx = (hash01(`smd_x_${i}`, recipe.seed) - 0.5) * (W * 0.84);
    let sz = (hash01(`smd_z_${i}`, recipe.seed) - 0.5) * (L * 0.80);
    // Keep clear of central SoC footprint
    if (Math.abs(sx - socX) < socSizeM * 0.72 && Math.abs(sz - socZ) < socSizeM * 0.72) {
      sx = socX + Math.sign(sx - socX || 1) * (socSizeM * 0.78 + hash01(`smd_push_${i}`, recipe.seed) * 0.008);
    }
    dummy.position.set(sx, boardTopY + 0.00038, sz);
    dummy.rotation.set(0, hash01(`smd_r_${i}`, recipe.seed) > 0.5 ? Math.PI / 2 : 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    smdInst.setMatrixAt(i, dummy.matrix);
  }
  smdInst.instanceMatrix.needsUpdate = true;
  componentsGroup.add(smdInst);

  for (let i = 0; i < viaCountVis; i++) {
    const vx = (hash01(`via_x_${i}`, recipe.seed) - 0.5) * (W * 0.86);
    const vz = (hash01(`via_z_${i}`, recipe.seed) - 0.5) * (L * 0.82);
    dummy.position.set(vx, boardBottomY + specs.thicknessM * 0.5, vz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    viaInst.setMatrixAt(i, dummy.matrix);
  }
  viaInst.instanceMatrix.needsUpdate = true;
  boardGroup.add(viaInst);
  }

  // =========================================================================
  // 3. LIVE INTERACTIVE STATE & BRIDGE (OSCILLOSCOPE, THERMALS, RESET, LAYERS)
  // =========================================================================
  const liveState: PcbLiveState = {
    powerOn: (recipe.geometryParams.powerOn ?? 1) >= 0.5,
    stressLoad01: Math.max(0, Math.min(1, recipe.geometryParams.stressLoad ?? 0.25)),
    heatsinkInstalled: scratchMode ? false : specs.heatsinkInstalled,
    activeProbe: persistedActiveProbe,
    resetFlash01: 0,
    elapsedSec: 0,
    explodeLayersActive: (recipe.constructionTiers.explodeM ?? 0) > 0.01,
    lastEvent: scratchMode && scratchMetrics
      ? `Scratch PCB active · ${scratchMetrics.componentCount} parts · ${scratchMetrics.traceCount} traces · ${
          scratchMetrics.drcErrors === 0 ? 'DRC PASS' : `${scratchMetrics.drcErrors} DRC issue(s)`
        }`
      : `${specs.form.shortLabel} ready · ${specs.copperLayers}-Layer ${specs.mask.shortLabel} (${specs.finish.shortLabel}) · 0 DRC errors`,
  };

  heatsinkGroup.visible = scratchMode ? false : liveState.heatsinkInstalled;

  const getOverlaySnapshot = (): PcbBoardOverlaySnapshot => {
    const telemetry = computePcbLiveTelemetry(specs, liveState, recipe.seed);
    const probeDef = PCB_PROBE_CHANNELS.find((c) => c.id === liveState.activeProbe) ?? PCB_PROBE_CHANNELS[0];
    return {
      kind: 'pcb_board',
      boardName: scratchMode ? `Custom Scratch PCB (${specs.copperLayers}L)` : specs.form.label,
      formFactorId: specs.form.id,
      formShortLabel: scratchMode ? 'Scratch PCB' : specs.form.shortLabel,
      dimensionsMmLabel: `${specs.widthMm.toFixed(1)}×${specs.lengthMm.toFixed(1)}×${specs.thicknessMm.toFixed(1)} mm`,
      copperLayers: specs.copperLayers,
      solderMaskIndex: specs.mask.index,
      solderMaskLabel: specs.mask.label,
      solderMaskHex: specs.mask.hex,
      surfaceFinishLabel: specs.finish.shortLabel,
      impedanceLabel: specs.impedanceLabel,
      traceCount: scratchMetrics ? scratchMetrics.traceCount : specs.traceCount,
      viaCount: scratchMetrics
        ? (activeScratch?.traces.filter((t) => t.layer === 'bottom').length ?? 0) * 2
        : specs.viaCount,
      componentCount: scratchMetrics ? scratchMetrics.componentCount : specs.componentCount,
      drcErrors: scratchMetrics ? scratchMetrics.drcErrors : specs.drcErrors,
      bomCostUsd: scratchMetrics
        ? Math.round(scratchMetrics.bomCostUsd + 6 + (specs.copperLayers - 2) * 5)
        : specs.bomCostUsd,
      powerOn: liveState.powerOn,
      stressLoad01: liveState.stressLoad01,
      heatsinkInstalled: liveState.heatsinkInstalled,
      explodeLayersActive: liveState.explodeLayersActive,
      vinVolts: telemetry.vinVolts,
      vcoreVolts: telemetry.vcoreVolts,
      rail3v3Volts: telemetry.rail3v3Volts,
      powerWatts: scratchMetrics ? (liveState.powerOn ? Number((scratchMetrics.estPowerW * (0.4 + 0.6 * liveState.stressLoad01)).toFixed(2)) : 0) : telemetry.powerWatts,
      currentAmps: telemetry.currentAmps,
      junctionTempC: scratchMetrics && scratchMetrics.estPowerW < 3 ? (liveState.powerOn ? 24 + scratchMetrics.estPowerW * 6.5 : 24) : telemetry.junctionTempC,
      thermalThrottle: scratchMetrics && scratchMetrics.estPowerW < 3 ? false : telemetry.thermalThrottle,
      thermalStatusLabel: scratchMetrics && scratchMetrics.estPowerW < 3 ? (liveState.powerOn ? 'NOMINAL' : 'COLD') : telemetry.thermalStatusLabel,
      clockMhz: telemetry.clockMhz,
      activeProbeId: probeDef.id,
      activeProbeLabel: probeDef.shortLabel,
      activeProbeColorHex: probeDef.colorHex,
      probeReadout: telemetry.probeReadout,
      probeSamples: telemetry.probeSamples,
      maskPalette: PCB_SOLDER_MASKS.map((m) => ({
        index: m.index,
        shortLabel: m.shortLabel,
        hex: m.hex,
      })),
      scratchMode,
      scratchLayout: activeScratch,
      scratchTraceLengthMm: scratchMetrics?.traceLengthMm ?? 0,
      scratchDrcIssues: scratchMetrics?.drcIssues ?? [],
      lastEvent: liveState.lastEvent,
    };
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlaySnapshot,
    dispatchAction: (action: string, payload?: string) => {
      if (action === 'pcb_toggle_power') {
        liveState.powerOn = !liveState.powerOn;
        foleySynth.playUiTone(liveState.powerOn ? 920 : 540, 0.06, 'triangle', 0.12);
        liveState.lastEvent = liveState.powerOn
          ? `Bench PSU energized (${specs.form.nominalVinV.toFixed(1)}V rail UP · Power-On Self-Test PASS)`
          : 'Bench PSU cut OFF · Rails discharged to 0.00V';
        return { toast: liveState.lastEvent };
      }
      if (action === 'pcb_toggle_load') {
        liveState.powerOn = true;
        liveState.stressLoad01 = liveState.stressLoad01 >= 0.7 ? 0.22 : 0.96;
        foleySynth.playUiTone(liveState.stressLoad01 > 0.7 ? 1080 : 680, 0.06, 'triangle', 0.12);
        liveState.lastEvent =
          liveState.stressLoad01 > 0.7
            ? `Stress Benchmark ON (96% load · Peak ${specs.form.peakWatts}W TDP)`
            : 'Returned to Idle compute load (22%)';
        return { toast: liveState.lastEvent };
      }
      if (action === 'pcb_toggle_heatsink') {
        liveState.heatsinkInstalled = !liveState.heatsinkInstalled;
        heatsinkGroup.visible = liveState.heatsinkInstalled;
        foleySynth.playUiTone(liveState.heatsinkInstalled ? 760 : 480, 0.06, 'triangle', 0.12);
        liveState.lastEvent = liveState.heatsinkInstalled
          ? 'Anodized finned heatsink seated on silicon die'
          : 'Heatsink detached — bare silicon die exposed (watch live Tj temp!)';
        return { toast: liveState.lastEvent };
      }
      if (action === 'pcb_cycle_probe') {
        const curIdx = PCB_PROBE_CHANNELS.findIndex((c) => c.id === liveState.activeProbe);
        const nextIdx = payload
          ? Math.max(0, PCB_PROBE_CHANNELS.findIndex((c) => c.id === (payload as PcbProbeChannelId)))
          : (curIdx + 1) % PCB_PROBE_CHANNELS.length;
        liveState.activeProbe = PCB_PROBE_CHANNELS[nextIdx].id;
        persistedActiveProbe = liveState.activeProbe;
        foleySynth.playUiTone(840, 0.05, 'sine', 0.11);
        liveState.lastEvent = `Oscilloscope probe clipped to ${PCB_PROBE_CHANNELS[nextIdx].label}`;
        return { toast: liveState.lastEvent };
      }
      if (action === 'pcb_press_reset') {
        liveState.powerOn = true;
        liveState.resetFlash01 = 1.0;
        foleySynth.playUiTone(1240, 0.05, 'square', 0.09);
        liveState.lastEvent = 'SW1 Hardware Reset pulsed — nRESET low 120ms · MCU rebooted';
        return { toast: liveState.lastEvent };
      }
      if (action === 'pcb_toggle_explode_layers') {
        liveState.explodeLayersActive = !liveState.explodeLayersActive;
        foleySynth.playUiTone(640, 0.06, 'triangle', 0.11);
        liveState.lastEvent = liveState.explodeLayersActive
          ? `Exploded ${specs.copperLayers}-Layer copper & FR-4 prepreg stackup`
          : 'Reassembled PCB laminate stackup';
        return { toast: liveState.lastEvent };
      }
    },
    handlePointerHit: (hit: THREE.Intersection) => {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (typeof cur.userData?.pcbAction === 'string') {
          const res = interactiveBridge.dispatchAction(cur.userData.pcbAction);
          return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
        }
        cur = cur.parent;
      }
      return { handled: false };
    },
  };

  // VRM Hand-Grip Anchors along opposite ESD-safe board edges
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'pcb_grip_left',
      role: 'hand_grip_l',
      position: [-W * 0.5, boardBottomY + specs.thicknessM * 0.5, 0],
      rotationEuler: [0, Math.PI / 2, 0],
    },
    {
      id: 'pcb_grip_right',
      role: 'hand_grip_r',
      position: [W * 0.5, boardBottomY + specs.thicknessM * 0.5, 0],
      rotationEuler: [0, -Math.PI / 2, 0],
    },
  ];

  // =========================================================================
  // 4. CONTINUOUS UPDATE LOOP (LIVE LEDs, RESET PLUNGER, MULTI-LAYER EXPLODE)
  // =========================================================================
  const update = (dt: number, elapsed: number, explodeM: number) => {
    liveState.elapsedSec = elapsed;
    liveState.explodeLayersActive = explodeM > 0.008;

    if (liveState.resetFlash01 > 0) {
      liveState.resetFlash01 = Math.max(0, liveState.resetFlash01 - dt * 2.8);
    }

    // Tactile Reset button spring plunge
    if (btnPlunger) {
      btnPlunger.position.y = 0.0027 - liveState.resetFlash01 * 0.0008;
    }
    for (const sp of scratchPlungers) {
      sp.position.y = 0.00256 - liveState.resetFlash01 * 0.00075;
    }

    // Live LEDs reflect real electrical & thermal state
    const tel = computePcbLiveTelemetry(specs, liveState, recipe.seed);
    if (!liveState.powerOn) {
      ledPwrMat.emissiveIntensity = 0.02;
      led3v3Mat.emissiveIntensity = 0.02;
      ledActMat.emissiveIntensity = 0.02;
      ledThermMat.emissiveIntensity = 0.02;
    } else {
      const resetBlink = liveState.resetFlash01 > 0.2 ? 0.15 : 1.0;
      ledPwrMat.emissiveIntensity = 2.4 * resetBlink;
      led3v3Mat.emissiveIntensity = 2.0 * resetBlink;
      const actRate = 3.5 + liveState.stressLoad01 * 14.0;
      ledActMat.emissiveIntensity = (0.35 + 1.9 * Math.max(0, Math.sin(elapsed * actRate))) * resetBlink;
      ledThermMat.emissiveIntensity = tel.thermalThrottle
        ? 0.5 + 2.8 * Math.abs(Math.sin(elapsed * 9.0))
        : tel.junctionTempC >= 68
          ? 1.1
          : 0.05;
    }

    // Multi-Layer Stackup Explode Animation!
    // Separates brass standoffs downward, reveals & spreads all internal copper/FR-4 planes,
    // lifts surface components cleanly above top layer, and lifts removable heatsink highest!
    const clampedExp = Math.max(0, Math.min(0.35, explodeM));
    const nominalSpreadM = THREE.MathUtils.clamp(Math.min(W, L) * 0.88, 0.068, 0.145);
    const stackLiftM = nominalSpreadM * (clampedExp / 0.28);
    const showInternal = clampedExp > 0.004;

    mainBoardMesh.visible = !showInternal;
    botPlateMesh.visible = true;
    botPlateMesh.position.y = showInternal ? boardBottomY + stackLiftM * 0.04 : boardBottomY - 0.00018;
    standoffsGroup.position.y = 0;

    for (const layer of stackPlaneMeshes) {
      layer.mesh.visible = showInternal;
      if (showInternal) {
        const frac = layer.total > 1 ? 1 - layer.layerIdx / (layer.total - 1) : 0;
        layer.mesh.position.y = boardBottomY + stackLiftM * (0.14 + frac * 0.82);
      } else {
        layer.mesh.position.y = layer.baseY;
      }
    }
    topMaskExplodeMesh.visible = showInternal;
    topMaskExplodeMesh.position.y = boardBottomY + stackLiftM * 1.06;

    componentsGroup.position.y = showInternal ? stackLiftM * 1.16 : 0;
    heatsinkGroup.position.y =
      boardTopY + socHeightM + 0.0004 + (showInternal ? stackLiftM * 0.32 : 0);
  };

  const dispose = () => {
    for (const g of trackedGeos) g.dispose();
    for (const m of trackedMats) m.dispose();
    for (const t of trackedTex) t.dispose();
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: !isSoftwareGl,
    update,
    dispose,
  };
}
