import * as THREE from 'three';
import { foleySynth } from '../../audio/foleySynth';
import { CalculatorOverlaySnapshot, GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { makeChamferedBoxGeo } from '../heavyEquipmentMath';
import {
  CalcKeyId,
  CalculatorState,
  createInitialCalculatorState,
  mapKeyboardKeyToCalcKey,
  stepCalculatorState,
} from './calculatorMath';

function groundGroupToZero(group: THREE.Group): THREE.Box3 {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 1e-5) {
    group.position.y -= box.min.y;
    group.updateMatrixWorld(true);
    box.setFromObject(group);
  }
  return box;
}

interface KeyDef {
  id: CalcKeyId;
  label: string;
  col: number;
  row: number;
  colSpan?: number;
  rowSpan?: number;
  tone: 'digit' | 'op' | 'clear' | 'eq' | 'fn';
}

const DESKTOP_KEYS: KeyDef[] = [
  // Row 0 (top function row)
  { id: 'MC', label: 'MC', col: 0, row: 0, tone: 'fn' },
  { id: 'MR', label: 'MR', col: 1, row: 0, tone: 'fn' },
  { id: 'M-', label: 'M-', col: 2, row: 0, tone: 'fn' },
  { id: 'M+', label: 'M+', col: 3, row: 0, tone: 'fn' },
  { id: '÷', label: '÷', col: 4, row: 0, tone: 'op' },
  // Row 1
  { id: '±', label: '±', col: 0, row: 1, tone: 'fn' },
  { id: '7', label: '7', col: 1, row: 1, tone: 'digit' },
  { id: '8', label: '8', col: 2, row: 1, tone: 'digit' },
  { id: '9', label: '9', col: 3, row: 1, tone: 'digit' },
  { id: '×', label: '×', col: 4, row: 1, tone: 'op' },
  // Row 2
  { id: '√', label: '√', col: 0, row: 2, tone: 'fn' },
  { id: '4', label: '4', col: 1, row: 2, tone: 'digit' },
  { id: '5', label: '5', col: 2, row: 2, tone: 'digit' },
  { id: '6', label: '6', col: 3, row: 2, tone: 'digit' },
  { id: '-', label: '-', col: 4, row: 2, tone: 'op' },
  // Row 3
  { id: '%', label: '%', col: 0, row: 3, tone: 'fn' },
  { id: '1', label: '1', col: 1, row: 3, tone: 'digit' },
  { id: '2', label: '2', col: 2, row: 3, tone: 'digit' },
  { id: '3', label: '3', col: 3, row: 3, tone: 'digit' },
  { id: '+', label: '+', col: 4, row: 3, tone: 'op' },
  // Row 4 (bottom row)
  { id: 'AC', label: 'AC', col: 0, row: 4, tone: 'clear' },
  { id: '0', label: '0', col: 1, row: 4, tone: 'digit' },
  { id: '00', label: '00', col: 2, row: 4, tone: 'digit' },
  { id: '.', label: '.', col: 3, row: 4, tone: 'digit' },
  { id: '=', label: '=', col: 4, row: 4, tone: 'eq' },
];

const SCIENTIFIC_KEYS: KeyDef[] = [
  // Row 0: Scientific Trig & Log
  { id: 'sin', label: 'sin', col: 0, row: 0, tone: 'fn' },
  { id: 'cos', label: 'cos', col: 1, row: 0, tone: 'fn' },
  { id: 'tan', label: 'tan', col: 2, row: 0, tone: 'fn' },
  { id: 'log', label: 'log', col: 3, row: 0, tone: 'fn' },
  { id: 'π', label: 'π', col: 4, row: 0, tone: 'fn' },
  // Row 1: Powers & Memory
  { id: 'x²', label: 'x²', col: 0, row: 1, tone: 'fn' },
  { id: '√', label: '√', col: 1, row: 1, tone: 'fn' },
  { id: '1/x', label: '1/x', col: 2, row: 1, tone: 'fn' },
  { id: 'CE', label: 'CE', col: 3, row: 1, tone: 'clear' },
  { id: 'AC', label: 'AC', col: 4, row: 1, tone: 'clear' },
  // Row 2
  { id: '7', label: '7', col: 0, row: 2, tone: 'digit' },
  { id: '8', label: '8', col: 1, row: 2, tone: 'digit' },
  { id: '9', label: '9', col: 2, row: 2, tone: 'digit' },
  { id: 'BKSP', label: '⌫', col: 3, row: 2, tone: 'fn' },
  { id: '÷', label: '÷', col: 4, row: 2, tone: 'op' },
  // Row 3
  { id: '4', label: '4', col: 0, row: 3, tone: 'digit' },
  { id: '5', label: '5', col: 1, row: 3, tone: 'digit' },
  { id: '6', label: '6', col: 2, row: 3, tone: 'digit' },
  { id: '×', label: '×', col: 3, row: 3, tone: 'op' },
  { id: '-', label: '-', col: 4, row: 3, tone: 'op' },
  // Row 4
  { id: '1', label: '1', col: 0, row: 4, tone: 'digit' },
  { id: '2', label: '2', col: 1, row: 4, tone: 'digit' },
  { id: '3', label: '3', col: 2, row: 4, tone: 'digit' },
  { id: '+', label: '+', col: 3, row: 4, tone: 'op' },
  { id: '%', label: '%', col: 4, row: 4, tone: 'op' },
  // Row 5
  { id: '0', label: '0', col: 0, row: 5, tone: 'digit' },
  { id: '.', label: '.', col: 1, row: 5, tone: 'digit' },
  { id: '±', label: '±', col: 2, row: 5, tone: 'digit' },
  { id: 'MR', label: 'MR', col: 3, row: 5, tone: 'fn' },
  { id: '=', label: '=', col: 4, row: 5, tone: 'eq' },
];

function createKeycapLabelTexture(
  label: string,
  bgHex: string,
  fgHex: string,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 96, 96);

  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 84, 84);

  ctx.fillStyle = fgHex;
  const fontSize = label.length >= 3 ? 30 : label.length === 2 ? 38 : 48;
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 48, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

function createLiveLcdCanvas(
  archetype: number,
  disposables: Array<{ dispose: () => void }>,
) {
  if (typeof document === 'undefined') {
    return {
      texture: null as THREE.CanvasTexture | null,
      redraw: (_state: CalculatorState) => {},
    };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  disposables.push(texture);

  const redraw = (state: CalculatorState) => {
    if (!ctx) return;
    const isVfd = archetype === 2; // Glowing cyan-green vacuum fluorescent display for Vintage Printing Machine
    const isSci = archetype === 1;
    const bg = isVfd ? '#081b18' : isSci ? '#9db09a' : '#a7b69b';
    const fg = isVfd ? '#45f7cf' : '#141d15';
    const ghost = isVfd ? 'rgba(69, 247, 207, 0.08)' : 'rgba(20, 29, 21, 0.08)';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 176);

    // Subtle LCD bezel inner shadow frame
    ctx.strokeStyle = isVfd ? 'rgba(69,247,207,0.22)' : 'rgba(15,24,18,0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 160);

    // Status tags (M, DEG, SOLAR / VFD)
    ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = state.memory !== 0 ? fg : ghost;
    ctx.fillText('M', 24, 18);

    ctx.fillStyle = isSci ? fg : ghost;
    ctx.fillText('DEG', 56, 18);

    ctx.fillStyle = state.error ? '#ef4444' : fg;
    ctx.globalAlpha = 0.72;
    ctx.textAlign = 'right';
    ctx.fillText(
      state.expressionLine || (isVfd ? 'PRINT READY' : isSci ? 'SCIENTIFIC' : '12-DIGIT SOLAR'),
      488,
      18,
    );
    ctx.globalAlpha = 1.0;

    // Ghost 888888888888 unlit segments behind live digits for authentic LCD feel
    ctx.font = '700 84px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = ghost;
    ctx.fillText('8888888888', 488, 154);

    // Crisp live numeric readout
    ctx.fillStyle = state.error ? '#dc2626' : fg;
    if (isVfd) {
      ctx.shadowColor = '#2dd4bf';
      ctx.shadowBlur = 10;
    }
    const text = state.display.slice(0, 12);
    const digitFontSize = text.length > 9 ? 62 : text.length > 7 ? 72 : 84;
    ctx.font = `700 ${digitFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(text, 488, 152);
    ctx.shadowBlur = 0;

    texture.needsUpdate = true;
  };

  return { texture, redraw };
}

function createReceiptTapeCanvas(disposables: Array<{ dispose: () => void }>) {
  if (typeof document === 'undefined') {
    return {
      texture: null as THREE.CanvasTexture | null,
      redraw: (_lines: string[]) => {},
    };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  disposables.push(texture);

  const redraw = (lines: string[]) => {
    if (!ctx) return;
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 0, 256, 512);

    // Subtle paper grain & side margin perforation lines
    ctx.strokeStyle = 'rgba(180, 165, 140, 0.35)';
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(14, 512);
    ctx.moveTo(242, 0);
    ctx.lineTo(242, 512);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#252936';
    ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MERAKI ADDING TAPE', 128, 36);

    ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    const visible = lines.slice(-11);
    visible.forEach((line, idx) => {
      const y = 78 + idx * 36;
      const isNegative = line.includes('ERR') || line.includes('-');
      ctx.fillStyle = isNegative && line.includes('ERR') ? '#b91c1c' : '#1e2430';
      ctx.fillText(line.slice(0, 21), 234, y);
    });
    texture.needsUpdate = true;
  };

  return { texture, redraw };
}

/**
 * INTERACTIVE 3D DESK, SCIENTIFIC & PRINTING CALCULATOR (elec_calculator_v1)
 * Archetype 0: 12-Digit Desktop Solar Calculator
 * Archetype 1: Scientific Engineering Calculator (trig, log, π, x², 1/x)
 * Archetype 2: Vintage Printing Adding Machine (green VFD + live curling receipt paper roll)
 */
export function buildCalculatorAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2));
  const tiltDeg = THREE.MathUtils.clamp(g.tiltAngle ?? (archetype === 1 ? 8 : 16), 0, 32);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const isSci = archetype === 1;
  const isVintage = archetype === 2;

  const bodyW = isSci ? 0.088 : isVintage ? 0.165 : 0.132;
  const bodyD = isSci ? 0.166 : isVintage ? 0.225 : 0.178;
  const bodyH = isSci ? 0.015 : isVintage ? 0.044 : 0.022;

  const shellMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(
        recipe.materialParams.baseColor || (isSci ? '#1e293b' : isVintage ? '#e8e0cf' : '#262d38'),
      ),
      roughness: isVintage ? 0.42 : 0.34,
      metalness: isSci ? 0.18 : 0.08,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    }),
  );
  const bezelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isVintage ? '#2d2926' : '#11161f',
      roughness: 0.26,
      metalness: 0.25,
    }),
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isSci ? '#94a3b8' : '#cbd5e1',
      roughness: 0.22,
      metalness: 0.88,
    }),
  );
  const accentHex = recipe.materialParams.accentColor || (isVintage ? '#c2410c' : isSci ? '#38bdf8' : '#14b8a6');
  const solarMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#1b1126',
      roughness: 0.14,
      metalness: 0.38,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
  );
  const pcbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#13533a',
      roughness: 0.46,
      metalness: 0.18,
    }),
  );
  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#151921',
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      roughness: 0.05,
      metalness: 0.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.18 : 0.22,
      clearcoat: 1.0,
      depthWrite: false,
    }),
  );

  // Live Calculator Logic State
  let calcState: CalculatorState = createInitialCalculatorState(isSci ? '3.14159265' : '1234.50');
  calcState.expressionLine = isSci ? 'π ≈' : 'READY';
  const lcd = createLiveLcdCanvas(archetype, disposables);
  lcd.redraw(calcState);

  const receipt = isVintage ? createReceiptTapeCanvas(disposables) : null;
  receipt?.redraw(calcState.tapeLines);

  const lcdMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: lcd.texture ?? undefined,
      emissive: isVintage ? new THREE.Color('#2dd4bf') : new THREE.Color('#000000'),
      ...(isVintage && lcd.texture ? { emissiveMap: lcd.texture } : {}),
      emissiveIntensity: isVintage ? 0.65 : 0.0,
      roughness: 0.28,
      metalness: 0.04,
    }),
  );

  const root = new THREE.Group();
  root.name = 'elec_calculator_root';

  // Tilted Chassis Assembly
  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'calculator_chassis_assembly';
  chassisGroup.rotation.x = THREE.MathUtils.degToRad(tiltDeg);
  root.add(chassisGroup);

  // Lower base housing + 4 rubber desk feet
  const lowerShell = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(bodyW, bodyH * 0.56, bodyD, 0.004)), shellMat);
  lowerShell.name = 'calc_lower_housing';
  lowerShell.position.y = bodyH * 0.28;
  lowerShell.castShadow = true;
  lowerShell.receiveShadow = true;
  chassisGroup.add(lowerShell);

  for (const fx of [-bodyW * 0.4, bodyW * 0.4]) {
    for (const fz of [-bodyD * 0.4, bodyD * 0.4]) {
      const foot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.003, 12)), rubberMat);
      foot.position.set(fx, 0.001, fz);
      chassisGroup.add(foot);
    }
  }

  // Internal Logic PCB + Epoxy COB Chip + CR2032 Coin Battery (revealed cleanly on explode!)
  const pcbGroup = new THREE.Group();
  pcbGroup.name = 'calc_internal_logic_pcb';
  pcbGroup.position.y = bodyH * 0.52;
  const pcbPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bodyW * 0.86, 0.0022, bodyD * 0.84)), pcbMat);
  pcbGroup.add(pcbPlate);
  const cobBlob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.013, 0.004, 16)), rubberMat);
  cobBlob.position.set(0, 0.003, -bodyD * 0.14);
  pcbGroup.add(cobBlob);
  const coinBattery = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.0032, 20)), trimMat);
  coinBattery.name = 'cr2032_coin_battery';
  coinBattery.position.set(bodyW * 0.24, 0.003, -bodyD * 0.25);
  pcbGroup.add(coinBattery);
  chassisGroup.add(pcbGroup);

  // Upper Faceplate Group (explodes upward to expose internal PCB!)
  const upperGroup = new THREE.Group();
  upperGroup.name = 'calc_upper_faceplate';
  chassisGroup.add(upperGroup);

  const upperDeck = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(bodyW, bodyH * 0.48, bodyD, 0.004)), shellMat);
  upperDeck.position.y = bodyH * 0.78;
  upperDeck.castShadow = true;
  upperDeck.receiveShadow = true;
  upperGroup.add(upperDeck);

  // Brushed aluminum faceplate trim around keypad
  const faceTrim = new THREE.Mesh(
    trackGeo(makeChamferedBoxGeo(bodyW * 0.92, 0.0024, bodyD * 0.92, 0.002)),
    isVintage ? bezelMat : trimMat,
  );
  faceTrim.position.y = bodyH + 0.0008;
  upperGroup.add(faceTrim);

  // Raised Tilted Display Hood (authentic angled LCD readout!)
  const displayHood = new THREE.Group();
  displayHood.name = 'calc_lcd_display_hood';
  const hoodW = bodyW * 0.88;
  const hoodD = bodyD * 0.24;
  const hoodH = isSci ? 0.009 : isVintage ? 0.022 : 0.015;
  displayHood.position.set(0, bodyH + hoodH * 0.45, -bodyD * 0.34);
  displayHood.rotation.x = isSci ? 0.04 : 0.16;

  const hoodBezel = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(hoodW, hoodH, hoodD, 0.003)), bezelMat);
  hoodBezel.castShadow = true;
  displayHood.add(hoodBezel);

  // Live CanvasTexture LCD screen surface
  const screenW = hoodW * 0.88;
  const screenD = hoodD * 0.68;
  const screenPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(screenW, screenD)), lcdMat);
  screenPlane.name = 'calc_live_lcd_screen';
  screenPlane.rotation.x = -Math.PI / 2;
  screenPlane.position.set(0, hoodH * 0.5 + 0.0008, isVintage ? 0 : hoodD * 0.06);
  displayHood.add(screenPlane);

  // Protective clear acrylic lens over display
  const lcdLens = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(screenW * 1.02, screenD * 1.04)), glassMat);
  lcdLens.rotation.x = -Math.PI / 2;
  lcdLens.position.set(0, hoodH * 0.5 + 0.002, isVintage ? 0 : hoodD * 0.06);
  displayHood.add(lcdLens);

  // 4-Cell Amorphous Silicon Solar Strip (Desktop & Scientific)
  if (!isVintage) {
    const solarW = hoodW * 0.36;
    const solarD = hoodD * 0.18;
    const solarCell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(solarW, 0.002, solarD)), solarMat);
    solarCell.name = 'calc_solar_strip';
    solarCell.position.set(hoodW * 0.25, hoodH * 0.5 + 0.0006, -hoodD * 0.36);
    displayHood.add(solarCell);
    for (let s = 1; s <= 3; s++) {
      const div = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0008, 0.0024, solarD * 0.92)), trimMat);
      div.position.set(hoodW * 0.25 - solarW * 0.5 + (solarW * s) / 4, hoodH * 0.5 + 0.0008, -hoodD * 0.36);
      displayHood.add(div);
    }
  }
  upperGroup.add(displayHood);

  // Vintage Printing Adding Machine Rear Paper Roll Spindle + Live Printed Receipt Tape!
  let paperRollGroup: THREE.Group | null = null;
  if (isVintage && receipt) {
    paperRollGroup = new THREE.Group();
    paperRollGroup.name = 'calc_paper_tape_roll';
    paperRollGroup.position.set(-bodyW * 0.14, bodyH + 0.022, -bodyD * 0.52);

    const paperMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f8f5ec',
        roughness: 0.88,
        metalness: 0.0,
      }),
    );
    const tapeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: receipt.texture ?? undefined,
        roughness: 0.86,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );

    // Side metal spindle arms
    for (const sx of [-0.032, 0.032]) {
      const arm = new THREE.Mesh(trackGeo(makeChamferedBoxGeo(0.005, 0.042, 0.048, 0.001)), trimMat);
      arm.position.set(sx, 0.012, -0.01);
      paperRollGroup.add(arm);
    }
    const rollCyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.058, 22)), paperMat);
    rollCyl.rotation.z = Math.PI / 2;
    rollCyl.position.set(0, 0.022, -0.02);
    rollCyl.castShadow = true;
    paperRollGroup.add(rollCyl);

    // Serrated chrome tear bar
    const tearBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.064, 0.004, 0.006)), trimMat);
    tearBar.position.set(0, 0.006, 0.035);
    paperRollGroup.add(tearBar);

    // Gently curving printed paper tape ribbon rising above the slot
    const tapeGeo = trackGeo(new THREE.PlaneGeometry(0.056, 0.105, 1, 14));
    const pos = tapeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i); // -0.0525 to +0.0525
      const t = (y + 0.0525) / 0.105;
      const curveZ = -Math.sin(t * Math.PI * 0.55) * 0.022;
      const curveY = t * 0.095;
      pos.setY(i, curveY);
      pos.setZ(i, curveZ);
    }
    tapeGeo.computeVertexNormals();
    const tapeRibbon = new THREE.Mesh(tapeGeo, tapeMat);
    tapeRibbon.name = 'calc_live_receipt_tape';
    tapeRibbon.position.set(0, 0.004, 0.024);
    tapeRibbon.rotation.x = -0.26;
    tapeRibbon.castShadow = true;
    paperRollGroup.add(tapeRibbon);

    upperGroup.add(paperRollGroup);
  }

  // Sculpted Clickable 3D Keycap Matrix!
  const keys = isSci ? SCIENTIFIC_KEYS : DESKTOP_KEYS;
  const cols = 5;
  const rows = isSci ? 6 : 5;
  const padW = bodyW * 0.84;
  const padD = bodyD * 0.58;
  const cellW = padW / cols;
  const cellD = padD / rows;
  const keyW = cellW * 0.82;
  const keyD = cellD * 0.78;
  const keyH = isVintage ? 0.011 : isSci ? 0.0048 : 0.0068;
  const padStartZ = -bodyD * 0.12;

  const keyEntries: Array<{
    id: CalcKeyId;
    mesh: THREE.Mesh;
    baseY: number;
    press01: number;
  }> = [];
  const keyMeshMap = new Map<THREE.Object3D, CalcKeyId>();

  const toneStyle = (tone: KeyDef['tone']) => {
    if (tone === 'clear') return { bg: isVintage ? '#b91c1c' : '#ea580c', fg: '#ffffff' };
    if (tone === 'eq') return { bg: accentHex, fg: '#ffffff' };
    if (tone === 'op') return { bg: isVintage ? '#475569' : '#334155', fg: '#f8fafc' };
    if (tone === 'fn') return { bg: isVintage ? '#d6cdbc' : '#1e2633', fg: isVintage ? '#1f242c' : '#cbd5e1' };
    return { bg: isVintage ? '#f5f0e4' : '#394352', fg: isVintage ? '#1e2430' : '#f8fafc' };
  };

  for (const k of keys) {
    const style = toneStyle(k.tone);
    const labelTex = createKeycapLabelTexture(k.label, style.bg, style.fg, disposables);
    const sideMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: style.bg,
        roughness: 0.42,
        metalness: 0.08,
      }),
    );
    const topMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: labelTex ?? undefined,
        roughness: 0.36,
        metalness: 0.05,
      }),
    );
    const boxGeo = trackGeo(new THREE.BoxGeometry(keyW, keyH, keyD));
    // BoxGeometry face order: +X, -X, +Y (top), -Y, +Z, -Z
    const keyMesh = new THREE.Mesh(boxGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    keyMesh.name = `calc_key_${k.id}`;
    const kx = -padW * 0.5 + (k.col + 0.5) * cellW;
    const kz = padStartZ + (k.row + 0.5) * cellD;
    const baseY = bodyH + keyH * 0.5 + 0.0018;
    keyMesh.position.set(kx, baseY, kz);
    keyMesh.castShadow = true;
    keyMesh.receiveShadow = true;
    upperGroup.add(keyMesh);

    keyEntries.push({ id: k.id, mesh: keyMesh, baseY, press01: 0 });
    keyMeshMap.set(keyMesh, k.id);
  }

  groundGroupToZero(root);

  const pressKey = (keyId: CalcKeyId) => {
    calcState = stepCalculatorState(calcState, keyId);
    lcd.redraw(calcState);
    receipt?.redraw(calcState.tapeLines);
    const entry = keyEntries.find((e) => e.id === keyId);
    if (entry) entry.press01 = 1.0;
    if (typeof window !== 'undefined') {
      foleySynth.playUiTone(
        keyId === '=' ? 980 : keyId === 'AC' ? 620 : 820,
        0.055,
        'triangle',
        0.11,
      );
    }
  };

  const getOverlaySnapshot = (): CalculatorOverlaySnapshot => ({
    kind: 'calculator',
    modelName: isVintage
      ? 'Vintage Printing Adding Machine'
      : isSci
        ? 'Scientific Engineering Calculator'
        : '12-Digit Solar Desk Calculator',
    archetype: isVintage ? 'printing' : isSci ? 'scientific' : 'desktop',
    display: calcState.display,
    expressionLine: calcState.expressionLine,
    memory: calcState.memory,
    error: calcState.error,
    degMode: calcState.degMode,
    lastKey: calcState.lastKey,
    tapeLines: calcState.tapeLines,
  });

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'calc_hold_left',
      role: 'hand_grip_l',
      label: 'Calculator Palm Cradle',
      position: [-bodyW * 0.45, bodyH * 0.6, 0.02],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'calc_key_poke_r',
      role: 'hand_grip_r',
      label: 'Keypad Index Finger Zone',
      position: [bodyW * 0.15, bodyH + 0.03, bodyD * 0.14],
      rotationEuler: [0, 0, 0],
    },
  ];

  const partSockets: PartSocket[] = [
    {
      id: 'calc_desk_footprint',
      socketId: 'calc_desk_footprint',
      label: 'Rubberized Desk Footplane',
      role: 'flange',
      protocol: 'Desktop Workstation Placement',
      position: [0, 0, 0],
      axis: [0, -1, 0],
      rotationEuler: [Math.PI / 2, 0, 0],
      interfaceSpec: { widthM: bodyW, thicknessM: 0.003 },
      connectsToId: 'table_desk_standing',
    },
    {
      id: 'calc_coin_cell_bay',
      socketId: 'calc_coin_cell_bay',
      label: 'CR2032 Dual-Power Cell Bay',
      role: 'receptacle',
      protocol: '3V Lithium Coin Cell Bay',
      position: [bodyW * 0.24, bodyH * 0.52, -bodyD * 0.25],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
      interfaceSpec: { boreDiameterM: 0.02, thicknessM: 0.0032 },
      connectsToId: 'pcb_board_maker_v1',
    },
  ];

  const basePcbY = pcbGroup.position.y;
  const baseUpperY = upperGroup.position.y;

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    interactiveBridge: {
      getState: getOverlaySnapshot,
      dispatchAction: (action, payload) => {
        if (action === 'press_key' && payload) {
          pressKey(payload as CalcKeyId);
          return;
        }
        if (action === 'toggle_deg') {
          calcState = { ...calcState, degMode: !calcState.degMode };
          lcd.redraw(calcState);
          return { toast: calcState.degMode ? 'Angle mode: Degrees' : 'Angle mode: Radians' };
        }
        if (action === 'demo_pi') {
          pressKey('AC');
          pressKey('π');
          pressKey('×');
          pressKey('2');
          pressKey('=');
          return { toast: 'Computed 2π on 3D LCD' };
        }
      },
      handlePointerHit: (hit) => {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          const kId = keyMeshMap.get(obj);
          if (kId) {
            pressKey(kId);
            return { handled: true, toast: `Key ${kId} → ${calcState.display}` };
          }
          obj = obj.parent;
        }
        return { handled: false };
      },
      handleKeyDown: (rawKey) => {
        const mapped = mapKeyboardKeyToCalcKey(rawKey);
        if (!mapped) return { handled: false };
        pressKey(mapped);
        return { handled: true };
      },
    },
    update: (dt, _elapsed, explodeM) => {
      // Smooth spring return of depressed 3D keys
      for (const entry of keyEntries) {
        if (entry.press01 > 0.001) {
          entry.press01 = Math.max(0, entry.press01 - dt * 7.5);
        }
        entry.mesh.position.y = entry.baseY - entry.press01 * keyH * 0.55;
      }
      pcbGroup.position.y = basePcbY + explodeM * 0.14;
      upperGroup.position.y = baseUpperY + explodeM * 0.28;
      if (paperRollGroup) {
        paperRollGroup.position.z = -bodyD * 0.52 - explodeM * 0.12;
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
