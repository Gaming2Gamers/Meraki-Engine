import * as THREE from 'three';
import { B747LiverySpec } from './b747Math';

export interface B747LiveryTextureBundle {
  fuselageMap: THREE.CanvasTexture | null;
  fuselageRoughMap: THREE.CanvasTexture | null;
  wingMap: THREE.CanvasTexture | null;
  tailMap: THREE.CanvasTexture | null;
  spinnerMap: THREE.CanvasTexture | null;
  cockpitPfdMap: THREE.CanvasTexture | null;
  carpetMap: THREE.CanvasTexture | null;
  dispose: () => void;
}

/**
 * Generates high-resolution deterministic CanvasTextures for the Boeing 747-400
 * livery (2048x1024 for crisp 1:1 door/window/panel detail), wing panels,
 * vertical tail branding, spiral fan spinner, glass-cockpit PFD/ND/EICAS screens,
 * and cabin aisle carpet pattern.
 *
 * Strictly SSR-safe: returns null textures under Node.js unit tests.
 */
export function createB747Textures(livery: B747LiverySpec): B747LiveryTextureBundle {
  if (typeof document === 'undefined') {
    return {
      fuselageMap: null,
      fuselageRoughMap: null,
      wingMap: null,
      tailMap: null,
      spinnerMap: null,
      cockpitPfdMap: null,
      carpetMap: null,
      dispose: () => {},
    };
  }

  // ---------------------------------------------------------------------------
  // 1) FUSELAGE UV (2048 x 1024): u = tail(0)->nose(1), v = belly(0)->crown(0.5)->belly(1)
  // ---------------------------------------------------------------------------
  const fW = 2048;
  const fH = 1024;
  const fCanvas = document.createElement('canvas');
  fCanvas.width = fW;
  fCanvas.height = fH;
  const ctx = fCanvas.getContext('2d')!;

  ctx.fillStyle = livery.upperHex;
  ctx.fillRect(0, 0, fW, fH);

  // Subtle metallic shading gradient along fuselage sides for studio depth
  const sideShade = ctx.createLinearGradient(0, 0, 0, fH);
  sideShade.addColorStop(0.0, 'rgba(0,0,0,0.16)');
  sideShade.addColorStop(0.16, 'rgba(0,0,0,0.03)');
  sideShade.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  sideShade.addColorStop(0.84, 'rgba(0,0,0,0.03)');
  sideShade.addColorStop(1.0, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = sideShade;
  ctx.fillRect(0, 0, fW, fH);

  // Belly polished aluminum / split lower fuselage paint
  const bellyBand = Math.round(fH * 0.165);
  ctx.fillStyle = livery.bellyHex;
  ctx.fillRect(0, 0, fW, bellyBand);
  ctx.fillRect(0, fH - bellyBand, fW, bellyBand);

  // Subtle circumferential fuselage frame stations & rivet dots
  ctx.strokeStyle = livery.isCargo ? 'rgba(255,255,255,0.07)' : 'rgba(18,28,44,0.08)';
  ctx.lineWidth = 1.5;
  for (let x = 64; x < fW; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, fH);
    ctx.stroke();
  }
  ctx.strokeStyle = livery.isCargo ? 'rgba(255,255,255,0.05)' : 'rgba(18,28,44,0.06)';
  for (const frac of [0.12, 0.24, 0.36, 0.44, 0.56, 0.64, 0.76, 0.88]) {
    ctx.beginPath();
    ctx.moveTo(0, frac * fH);
    ctx.lineTo(fW, frac * fH);
    ctx.stroke();
  }

  // Dual symmetric cheatline stripes
  const drawSideCheatline = (centerY: number, dir: 1 | -1) => {
    ctx.fillStyle = livery.stripePrimaryHex;
    ctx.fillRect(fW * 0.04, centerY - 22, fW * 0.895, 34);
    ctx.fillStyle = livery.stripeAccentHex;
    ctx.fillRect(fW * 0.04, centerY + dir * 20 - 5, fW * 0.88, 9);
    // Secondary crisp hairline
    ctx.fillStyle = livery.isCargo ? '#e59a38' : '#ffffff';
    ctx.globalAlpha = 0.55;
    ctx.fillRect(fW * 0.05, centerY - dir * 18, fW * 0.86, 3);
    ctx.globalAlpha = 1;
    // Nose radome cheatline spear taper
    ctx.fillStyle = livery.stripePrimaryHex;
    ctx.beginPath();
    ctx.moveTo(fW * 0.935, centerY - 22);
    ctx.lineTo(fW * 0.968, centerY + dir * 4);
    ctx.lineTo(fW * 0.935, centerY + 12);
    ctx.closePath();
    ctx.fill();
  };
  drawSideCheatline(fH * 0.225, -1);
  drawSideCheatline(fH * 0.775, 1);

  // Weather-radar nose radome cone seam + anti-glare charcoal nose tip
  ctx.fillStyle = livery.isCargo ? '#181c22' : '#d8dfe8';
  ctx.fillRect(fW * 0.960, 0, fW * 0.040, fH);
  ctx.strokeStyle = 'rgba(20,28,38,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(fW * 0.958, 0);
  ctx.lineTo(fW * 0.958, fH);
  ctx.stroke();

  // Static ports & nose pitot stencil plates
  const drawSideDetails = (sideSign: -1 | 1) => {
    const midY = fH * 0.5;
    const mainWinY = midY + sideSign * (fH * 0.255);
    const upperWinY = midY + sideSign * (fH * 0.145);
    const doorY = midY + sideSign * (fH * 0.242);

    if (!livery.isCargo) {
      const doorZones = [0.295, 0.455, 0.59, 0.725, 0.850];
      for (let t = 0.21; t < 0.875; t += 0.011) {
        if (doorZones.some((dz) => Math.abs(t - dz) < 0.017)) continue;
        const wx = t * fW;
        // Metallic outer window bezel
        ctx.fillStyle = '#5c687a';
        ctx.beginPath();
        ctx.roundRect(wx - 6.4, mainWinY - 10.2, 12.8, 20.4, 5);
        ctx.fill();
        // Dark double-pane cabin glass
        ctx.fillStyle = '#0b1526';
        ctx.beginPath();
        ctx.roundRect(wx - 4.8, mainWinY - 8.4, 9.6, 16.8, 3.8);
        ctx.fill();
        // Warm recessed cabin window glow hint
        const glow = ctx.createLinearGradient(wx, mainWinY - 7, wx, mainWinY + 7);
        glow.addColorStop(0, 'rgba(255, 226, 168, 0.62)');
        glow.addColorStop(0.55, 'rgba(255, 198, 120, 0.22)');
        glow.addColorStop(1, 'rgba(18, 32, 54, 0.0)');
        ctx.fillStyle = glow;
        ctx.fillRect(wx - 3.6, mainWinY - 6.8, 7.2, 13.6);
      }

      // Upper-deck iconic 747 hump windows
      for (let t = 0.648; t < 0.840; t += 0.0142) {
        const wx = t * fW;
        ctx.fillStyle = '#5c687a';
        ctx.beginPath();
        ctx.roundRect(wx - 7.8, upperWinY - 11.4, 15.6, 22.8, 5.5);
        ctx.fill();
        ctx.fillStyle = '#0b1526';
        ctx.beginPath();
        ctx.roundRect(wx - 6.0, upperWinY - 9.4, 12.0, 18.8, 4.2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 226, 168, 0.52)';
        ctx.fillRect(wx - 4.0, upperWinY - 7.2, 8.0, 8.4);
      }

      // Emergency wing-exit outline arrows & 5 Passenger Door markings
      for (const dz of doorZones) {
        const dx = dz * fW;
        ctx.strokeStyle = 'rgba(20, 32, 50, 0.68)';
        ctx.lineWidth = 3;
        ctx.strokeRect(dx - 13, doorY - 28, 26, 54);
        ctx.strokeStyle = 'rgba(210, 50, 40, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(dx - 16, doorY - 31, 32, 60);
        // Door porthole & handle bar
        ctx.fillStyle = '#0b1424';
        ctx.beginPath();
        ctx.roundRect(dx - 4.5, doorY - 18, 9, 13, 3);
        ctx.fill();
        ctx.fillStyle = '#9aa4b4';
        ctx.fillRect(dx - 4, doorY + 2, 8, 3);
      }

      // Upper-deck crew/business door mark
      const udx = 0.722 * fW;
      ctx.strokeStyle = 'rgba(20, 32, 50, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(udx - 11, upperWinY - 24, 22, 46);
    } else {
      // Freighter port-side main-deck cargo door outline + nose cargo visor seam
      ctx.strokeStyle = livery.stripePrimaryHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(fW * 0.25, mainWinY - 44, fW * 0.09, 68);
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(fW * 0.895, midY - fH * 0.25);
      ctx.lineTo(fW * 0.895, midY + fH * 0.25);
      ctx.stroke();
    }

    // Crisp upright left-to-right Airline / Model Badge + Registration on BOTH sides
    ctx.save();
    const badgeX = fW * 0.77;
    const badgeY = midY + sideSign * (fH * 0.205);
    ctx.translate(badgeX, badgeY);
    if (sideSign > 0) ctx.scale(-1, 1);
    else ctx.scale(1, -1);
    ctx.fillStyle = livery.isCargo ? '#f4f6f9' : livery.stripePrimaryHex;
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(livery.badgeText, 0, 11);
    ctx.restore();

    ctx.save();
    const regX = fW * 0.238;
    const regY = midY + sideSign * (fH * 0.288);
    ctx.translate(regX, regY);
    if (sideSign > 0) ctx.scale(-1, 1);
    else ctx.scale(1, -1);
    ctx.fillStyle = livery.isCargo ? '#e59a38' : '#1e2a3a';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(livery.registration, 0, 8);
    ctx.restore();
  };
  drawSideDetails(-1);
  drawSideDetails(1);

  const fuselageMap = new THREE.CanvasTexture(fCanvas);
  fuselageMap.colorSpace = THREE.SRGBColorSpace;
  fuselageMap.anisotropy = 8;

  // Roughness map (glossy upper lacquer vs shinier metallic belly)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 256;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = '#4e4e4e';
  rctx.fillRect(0, 0, 512, 256);
  rctx.fillStyle = '#282828';
  rctx.fillRect(0, 0, 512, 42);
  rctx.fillRect(0, 214, 512, 42);
  const fuselageRoughMap = new THREE.CanvasTexture(rCanvas);
  fuselageRoughMap.colorSpace = THREE.NoColorSpace;

  // ---------------------------------------------------------------------------
  // 2) WING TEXTURE (1024 x 512)
  // ---------------------------------------------------------------------------
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 1024;
  wCanvas.height = 512;
  const wctx = wCanvas.getContext('2d')!;
  wctx.fillStyle = livery.wingHex;
  wctx.fillRect(0, 0, 1024, 512);
  // Corogard erosion-resistant center wing box strip
  wctx.fillStyle = livery.isCargo ? '#363e4a' : '#8f9aa8';
  wctx.fillRect(0, 142, 1024, 212);
  // Wing rib & spar panel grid
  wctx.strokeStyle = 'rgba(20, 26, 36, 0.24)';
  wctx.lineWidth = 2;
  for (let x = 48; x < 1024; x += 64) {
    wctx.beginPath();
    wctx.moveTo(x, 0);
    wctx.lineTo(x, 512);
    wctx.stroke();
  }
  // Over-wing escape walkway markings
  wctx.strokeStyle = 'rgba(220, 55, 45, 0.65)';
  wctx.lineWidth = 4;
  wctx.strokeRect(42, 340, 260, 72);
  // Bright chrome/titanium anti-ice leading-edge slat band
  wctx.fillStyle = '#e0e7f0';
  wctx.fillRect(0, 0, 1024, 54);
  // Trailing-edge flap/aileron hinge seam
  wctx.strokeStyle = 'rgba(15, 22, 32, 0.45)';
  wctx.lineWidth = 4;
  wctx.beginPath();
  wctx.moveTo(0, 412);
  wctx.lineTo(1024, 412);
  wctx.stroke();
  const wingMap = new THREE.CanvasTexture(wCanvas);
  wingMap.colorSpace = THREE.SRGBColorSpace;
  wingMap.anisotropy = 8;

  // ---------------------------------------------------------------------------
  // 3) TAIL FIN TEXTURE (512 x 512)
  // ---------------------------------------------------------------------------
  const tCanvas = document.createElement('canvas');
  tCanvas.width = 512;
  tCanvas.height = 512;
  const tctx = tCanvas.getContext('2d')!;
  tctx.fillStyle = livery.tailHex;
  tctx.fillRect(0, 0, 512, 512);
  tctx.fillStyle = livery.stripePrimaryHex;
  tctx.beginPath();
  tctx.moveTo(0, 350);
  tctx.lineTo(512, 170);
  tctx.lineTo(512, 260);
  tctx.lineTo(0, 440);
  tctx.closePath();
  tctx.fill();
  tctx.fillStyle = livery.stripeAccentHex;
  tctx.beginPath();
  tctx.moveTo(0, 296);
  tctx.lineTo(512, 116);
  tctx.lineTo(512, 152);
  tctx.lineTo(0, 332);
  tctx.closePath();
  tctx.fill();
  tctx.strokeStyle = '#ffffff';
  tctx.globalAlpha = 0.9;
  tctx.lineWidth = 9;
  tctx.beginPath();
  tctx.arc(292, 236, 72, 0, Math.PI * 2);
  tctx.stroke();
  tctx.beginPath();
  tctx.ellipse(292, 236, 34, 72, 0.25, 0, Math.PI * 2);
  tctx.stroke();
  tctx.globalAlpha = 1;
  const tailMap = new THREE.CanvasTexture(tCanvas);
  tailMap.colorSpace = THREE.SRGBColorSpace;
  tailMap.anisotropy = 8;

  // ---------------------------------------------------------------------------
  // 4) FAN SPINNER SPIRAL TEXTURE
  // ---------------------------------------------------------------------------
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 256;
  sCanvas.height = 128;
  const sctx = sCanvas.getContext('2d')!;
  sctx.fillStyle = '#14181f';
  sctx.fillRect(0, 0, 256, 128);
  sctx.strokeStyle = '#eef2f7';
  sctx.lineWidth = 14;
  sctx.beginPath();
  sctx.moveTo(0, 112);
  sctx.bezierCurveTo(85, 92, 165, 50, 256, 18);
  sctx.stroke();
  const spinnerMap = new THREE.CanvasTexture(sCanvas);
  spinnerMap.colorSpace = THREE.SRGBColorSpace;

  // ---------------------------------------------------------------------------
  // 5) BOEING 747-400 GLASS COCKPIT PFD / ND / EICAS INSTRUMENT TEXTURE
  // ---------------------------------------------------------------------------
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 512;
  pCanvas.height = 128;
  const pctx = pCanvas.getContext('2d')!;
  pctx.fillStyle = '#11151d';
  pctx.fillRect(0, 0, 512, 128);
  const drawPfd = (x: number, y: number, w: number, h: number) => {
    pctx.fillStyle = '#07111e';
    pctx.fillRect(x, y, w, h);
    // Artificial horizon sky/ground
    pctx.fillStyle = '#1f78c1';
    pctx.fillRect(x + 12, y + 12, w - 24, h * 0.40);
    pctx.fillStyle = '#7c4d20';
    pctx.fillRect(x + 12, y + 12 + h * 0.40, w - 24, h * 0.36);
    pctx.strokeStyle = '#ffffff';
    pctx.lineWidth = 2;
    pctx.beginPath();
    pctx.moveTo(x + 16, y + 12 + h * 0.40);
    pctx.lineTo(x + w - 16, y + 12 + h * 0.40);
    pctx.stroke();
    // Speed / Altitude tapes
    pctx.fillStyle = '#25f092';
    pctx.fillRect(x + 4, y + 20, 6, h - 40);
    pctx.fillRect(x + w - 10, y + 20, 6, h - 40);
    pctx.strokeStyle = '#2c3544';
    pctx.lineWidth = 3;
    pctx.strokeRect(x, y, w, h);
  };
  const drawNd = (x: number, y: number, w: number, h: number) => {
    pctx.fillStyle = '#050b14';
    pctx.fillRect(x, y, w, h);
    pctx.strokeStyle = '#22e58b';
    pctx.lineWidth = 1.5;
    pctx.beginPath();
    pctx.arc(x + w * 0.5, y + h * 0.85, h * 0.65, Math.PI * 1.15, Math.PI * 1.85);
    pctx.stroke();
    pctx.strokeStyle = '#d948d9';
    pctx.lineWidth = 2.5;
    pctx.beginPath();
    pctx.moveTo(x + w * 0.5, y + h * 0.85);
    pctx.lineTo(x + w * 0.52, y + h * 0.25);
    pctx.stroke();
    pctx.strokeStyle = '#2c3544';
    pctx.lineWidth = 3;
    pctx.strokeRect(x, y, w, h);
  };
  const drawEicas = (x: number, y: number, w: number, h: number) => {
    pctx.fillStyle = '#050a12';
    pctx.fillRect(x, y, w, h);
    for (let i = 0; i < 4; i++) {
      const cx = x + 16 + i * 20;
      pctx.strokeStyle = '#1fe086';
      pctx.lineWidth = 2.5;
      pctx.beginPath();
      pctx.arc(cx, y + 36, 7, 0.7 * Math.PI, 2.1 * Math.PI);
      pctx.stroke();
      pctx.beginPath();
      pctx.arc(cx, y + 72, 7, 0.7 * Math.PI, 1.9 * Math.PI);
      pctx.stroke();
    }
    pctx.fillStyle = '#38d39f';
    pctx.font = 'bold 10px monospace';
    pctx.fillText('N1 4-ENG', x + 12, y + 18);
    pctx.fillText('EGT NORM', x + 12, y + 96);
    pctx.strokeStyle = '#2c3544';
    pctx.lineWidth = 3;
    pctx.strokeRect(x, y, w, h);
  };
  const drawLowerEicas = (x: number, y: number, w: number, h: number) => {
    pctx.fillStyle = '#050a12';
    pctx.fillRect(x, y, w, h);
    pctx.fillStyle = '#4ad2ff';
    pctx.font = 'bold 8px monospace';
    pctx.fillText('HYD/FUEL', x + 5, y + 14);
    for (let i = 0; i < 4; i++) {
      const bx = x + 8 + i * 10;
      const barH = 44 + (i % 2 === 0 ? 8 : -4);
      pctx.fillStyle = '#1b2638';
      pctx.fillRect(bx, y + 24, 6, 56);
      pctx.fillStyle = i === 3 ? '#f5b041' : '#1fe086';
      pctx.fillRect(bx, y + 80 - barH, 6, barH);
    }
    pctx.fillStyle = '#9ee8ff';
    pctx.font = 'bold 7px monospace';
    pctx.fillText('3000 PSI', x + 6, y + 92);
    pctx.strokeStyle = '#2c3544';
    pctx.lineWidth = 3;
    pctx.strokeRect(x, y, w, h);
  };
  drawPfd(14, 14, 76, 100);
  drawNd(96, 14, 76, 100);
  drawEicas(182, 14, 92, 100);
  drawLowerEicas(278, 14, 52, 100);
  drawNd(340, 14, 76, 100);
  drawPfd(422, 14, 76, 100);
  const cockpitPfdMap = new THREE.CanvasTexture(pCanvas);
  cockpitPfdMap.colorSpace = THREE.SRGBColorSpace;

  // ---------------------------------------------------------------------------
  // 6) CABIN FLOOR CARPET TEXTURE (Twin-aisle woven navy slate with warm runner)
  // ---------------------------------------------------------------------------
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 512;
  const cctx = cCanvas.getContext('2d')!;
  cctx.fillStyle = '#2a354a';
  cctx.fillRect(0, 0, 256, 512);
  // Subtle woven carpet stripes
  for (let y = 0; y < 512; y += 8) {
    cctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
    cctx.fillRect(0, y, 256, 4);
  }
  // Twin aisle glow strips & runner accents
  cctx.fillStyle = '#40506e';
  cctx.fillRect(72, 0, 26, 512);
  cctx.fillRect(158, 0, 26, 512);
  cctx.fillStyle = '#d4a054';
  cctx.fillRect(72, 0, 2, 512);
  cctx.fillRect(96, 0, 2, 512);
  cctx.fillRect(158, 0, 2, 512);
  cctx.fillRect(182, 0, 2, 512);
  const carpetMap = new THREE.CanvasTexture(cCanvas);
  carpetMap.colorSpace = THREE.SRGBColorSpace;
  carpetMap.wrapS = THREE.RepeatWrapping;
  carpetMap.wrapT = THREE.RepeatWrapping;
  carpetMap.repeat.set(1, 3);

  return {
    fuselageMap,
    fuselageRoughMap,
    wingMap,
    tailMap,
    spinnerMap,
    cockpitPfdMap,
    carpetMap,
    dispose: () => {
      fuselageMap.dispose();
      fuselageRoughMap.dispose();
      wingMap.dispose();
      tailMap.dispose();
      spinnerMap.dispose();
      cockpitPfdMap.dispose();
      carpetMap.dispose();
    },
  };
}
