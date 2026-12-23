import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { extrudeSideProfileYZ, makeChamferedBoxGeo } from './heavyEquipmentMath';
import { hash01 } from '../utils/hash';
import { makeCustomRecipe } from './recipeHelper';

export interface KeytarTexturePack {
  pcbMap: THREE.CanvasTexture | null;
  oledMap: THREE.CanvasTexture | null;
  carbonBump: THREE.CanvasTexture | null;
}

export function createKeytarTextures(
  seed: number,
  accentHex: number,
  keyCount: number,
  disposables: Array<{ dispose: () => void }>,
): KeytarTexturePack {
  if (typeof document === 'undefined') {
    return { pcbMap: null, oledMap: null, carbonBump: null };
  }

  const accentCss = '#' + accentHex.toString(16).padStart(6, '0');

  // 1. Emerald & ENIG Gold DSP PCB Texture
  const pcbCanvas = document.createElement('canvas');
  pcbCanvas.width = 512;
  pcbCanvas.height = 256;
  const pCtx = pcbCanvas.getContext('2d');
  if (pCtx) {
    pCtx.fillStyle = '#073b27';
    pCtx.fillRect(0, 0, 512, 256);
    pCtx.strokeStyle = '#126e49';
    pCtx.lineWidth = 1.5;
    for (let i = 0; i < 42; i++) {
      const y = 10 + i * 5.8;
      pCtx.beginPath();
      pCtx.moveTo(8, y);
      pCtx.lineTo(140 + (i % 7) * 28, y);
      pCtx.lineTo(164 + (i % 7) * 28, y + (i % 2 === 0 ? 12 : -12));
      pCtx.lineTo(504, y + (i % 2 === 0 ? 12 : -12));
      pCtx.stroke();
    }
    pCtx.fillStyle = '#d4af37';
    for (let x = 24; x < 490; x += 26) {
      for (let y = 22; y < 240; y += 34) {
        if (hash01(`pcb_${x}_${y}`, seed) > 0.35) {
          pCtx.beginPath();
          pCtx.arc(x, y, 2.8, 0, Math.PI * 2);
          pCtx.fill();
        }
      }
    }
    pCtx.fillStyle = '#10141c';
    pCtx.fillRect(204, 86, 86, 86);
    pCtx.strokeStyle = '#d4af37';
    pCtx.lineWidth = 2;
    pCtx.strokeRect(204, 86, 86, 86);
    pCtx.fillStyle = '#d4af37';
    pCtx.font = 'bold 12px monospace';
    pCtx.fillText('MERAKI DSP', 210, 128);
    pCtx.font = '9px monospace';
    pCtx.fillText('32-BIT FM', 218, 146);
  }
  const pcbMap = new THREE.CanvasTexture(pcbCanvas);
  pcbMap.colorSpace = THREE.SRGBColorSpace;
  disposables.push(pcbMap);

  // 2. Crisp OLED Oscilloscope Readout
  const oledCanvas = document.createElement('canvas');
  oledCanvas.width = 256;
  oledCanvas.height = 128;
  const oCtx = oledCanvas.getContext('2d');
  if (oCtx) {
    oCtx.fillStyle = '#040812';
    oCtx.fillRect(0, 0, 256, 128);
    oCtx.strokeStyle = '#142642';
    oCtx.lineWidth = 1;
    for (let x = 0; x < 256; x += 32) {
      oCtx.beginPath();
      oCtx.moveTo(x, 0);
      oCtx.lineTo(x, 128);
      oCtx.stroke();
    }
    for (let y = 0; y < 128; y += 32) {
      oCtx.beginPath();
      oCtx.moveTo(0, y);
      oCtx.lineTo(256, y);
      oCtx.stroke();
    }
    oCtx.fillStyle = accentCss;
    oCtx.font = 'bold 15px monospace';
    oCtx.fillText(`MERAKI ${keyCount}K`, 12, 24);
    oCtx.fillStyle = '#38f2ff';
    oCtx.font = '11px monospace';
    oCtx.fillText('CUT 78%  RES 42%', 12, 114);
    oCtx.strokeStyle = '#38f2ff';
    oCtx.lineWidth = 2.6;
    oCtx.beginPath();
    for (let x = 10; x < 246; x += 3) {
      const t = (x - 10) / 236;
      const y = 66 + Math.sin(t * Math.PI * 6) * 20 * Math.sin(t * Math.PI) + Math.sin(t * Math.PI * 14) * 6;
      if (x === 10) oCtx.moveTo(x, y);
      else oCtx.lineTo(x, y);
    }
    oCtx.stroke();
  }
  const oledMap = new THREE.CanvasTexture(oledCanvas);
  oledMap.colorSpace = THREE.SRGBColorSpace;
  disposables.push(oledMap);

  // 3. Twill Carbon Weave Micro-Bump
  const carbCanvas = document.createElement('canvas');
  carbCanvas.width = 128;
  carbCanvas.height = 128;
  const cCtx = carbCanvas.getContext('2d');
  if (cCtx) {
    cCtx.fillStyle = '#606060';
    cCtx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        const phase = ((x / 8) + (y / 8)) % 4;
        cCtx.fillStyle = phase < 2 ? '#9c9c9c' : '#404040';
        cCtx.fillRect(x, y, 7, 7);
      }
    }
  }
  const carbonBump = new THREE.CanvasTexture(carbCanvas);
  carbonBump.wrapS = THREE.RepeatWrapping;
  carbonBump.wrapT = THREE.RepeatWrapping;
  carbonBump.repeat.set(8, 3);
  disposables.push(carbonBump);

  return { pcbMap, oledMap, carbonBump };
}

export interface KeybedBuildResult {
  keybedWidth: number;
  frameGeo: THREE.BufferGeometry;
  whiteKeysGeo: THREE.BufferGeometry;
  blackKeysGeo: THREE.BufferGeometry;
  siliconeGeo: THREE.BufferGeometry;
  pcbGeo: THREE.BufferGeometry;
  batteryGeo: THREE.BufferGeometry;
  knobBodyGeo: THREE.BufferGeometry;
  knobRingGeo: THREE.BufferGeometry;
  padGeo: THREE.BufferGeometry;
  oledFrameGeo: THREE.BufferGeometry;
  oledScreenGeo: THREE.BufferGeometry;
  animatedKeyPositions: Array<{ x: number; y: number; z: number; w: number; l: number }>;
}

const BLACK_KEY_OFFSETS = [0, 1, 3, 4, 5]; // C#, D#, F#, G#, A# within 7 white keys

export function buildKeytarKeybedParts(
  keyCount: number,
  padCount: number,
  knobSpread: number,
): KeybedBuildResult {
  // Approximate white key count for 25/32/37/49 keys
  const whiteCount = Math.max(15, Math.min(29, Math.round(keyCount * 0.595)));
  const keyPitch = 0.0225;
  const keybedWidth = whiteCount * keyPitch;
  const keyLen = 0.132;
  const keyH = 0.017;

  const frameParts: THREE.BufferGeometry[] = [];
  const whiteParts: THREE.BufferGeometry[] = [];
  const blackParts: THREE.BufferGeometry[] = [];
  const siliconeParts: THREE.BufferGeometry[] = [];
  const batteryParts: THREE.BufferGeometry[] = [];
  const knobBodyParts: THREE.BufferGeometry[] = [];
  const knobRingParts: THREE.BufferGeometry[] = [];
  const padParts: THREE.BufferGeometry[] = [];
  const animatedKeyPositions: Array<{ x: number; y: number; z: number; w: number; l: number }> = [];

  // 1. Extruded Aluminum Fulcrum Sub-Frame & Front Key-Stop Lip
  const bedBase = makeChamferedBoxGeo(keybedWidth + 0.024, 0.014, keyLen + 0.036, 0.003, 1);
  bedBase.translate(0, 0.007, 0);
  frameParts.push(bedBase);

  const rearRail = makeChamferedBoxGeo(keybedWidth + 0.024, 0.028, 0.018, 0.003, 1);
  rearRail.translate(0, 0.018, -keyLen * 0.5 - 0.008);
  frameParts.push(rearRail);

  const frontLip = makeChamferedBoxGeo(keybedWidth + 0.024, 0.012, 0.010, 0.002, 1);
  frontLip.translate(0, 0.008, keyLen * 0.5 + 0.012);
  frameParts.push(frontLip);

  for (const sgn of [-1, 1]) {
    const endCheek = makeChamferedBoxGeo(0.012, 0.026, keyLen + 0.032, 0.0025, 1);
    endCheek.translate(sgn * (keybedWidth * 0.5 + 0.006), 0.016, 0);
    frameParts.push(endCheek);
  }

  // 2. Articulated White & Tapered Black Keys (with 4 selected keys animated separately!)
  const animIndices = new Set([
    Math.floor(whiteCount * 0.25),
    Math.floor(whiteCount * 0.42),
    Math.floor(whiteCount * 0.58),
    Math.floor(whiteCount * 0.74),
  ]);

  const startX = -keybedWidth * 0.5 + keyPitch * 0.5;
  for (let i = 0; i < whiteCount; i++) {
    const kx = startX + i * keyPitch;
    if (animIndices.has(i)) {
      animatedKeyPositions.push({ x: kx, y: 0.024, z: 0.004, w: keyPitch - 0.0018, l: keyLen });
    } else {
      const wk = makeChamferedBoxGeo(keyPitch - 0.0018, keyH, keyLen, 0.0022, 1);
      wk.translate(kx, 0.024, 0.004);
      whiteParts.push(wk);
    }

    // Velocity silicone dome beneath each key
    const dome = new THREE.CylinderGeometry(0.0045, 0.0068, 0.007, 8);
    dome.translate(kx, 0.0155, -0.014);
    siliconeParts.push(dome);

    // Black sharp/flat key
    if (i < whiteCount - 1 && BLACK_KEY_OFFSETS.includes(i % 7)) {
      const bk = makeChamferedBoxGeo(keyPitch * 0.58, keyH * 0.86, keyLen * 0.62, 0.0022, 1);
      bk.translate(kx + keyPitch * 0.5, 0.036, -keyLen * 0.19);
      blackParts.push(bk);
    }
  }

  // 3. Internal DSP PCB & Twin 18650 Lithium Battery Cells
  const pcbGeo = makeChamferedBoxGeo(keybedWidth * 0.84, 0.004, 0.095, 0.001, 1);
  pcbGeo.translate(0, 0.004, -keyLen * 0.5 - 0.056);

  for (let b = 0; b < 3; b++) {
    const cell = new THREE.CylinderGeometry(0.0095, 0.0095, 0.066, 12);
    cell.rotateZ(Math.PI / 2);
    cell.translate(-keybedWidth * 0.28 + b * 0.072, 0.014, -keyLen * 0.5 - 0.058);
    batteryParts.push(cell);
  }
  const sled = makeChamferedBoxGeo(0.228, 0.012, 0.026, 0.002, 1);
  sled.translate(-keybedWidth * 0.28 + 0.072, 0.008, -keyLen * 0.5 - 0.058);
  frameParts.push(sled);

  // 4. Control Deck: OLED Oscilloscope + 4 Knurled 270° Rotary Encoders + RGB Velocity Chord Pads
  const ctrlZ = -keyLen * 0.5 - 0.056;
  const ctrlY = 0.034;

  const oledFrameGeo = makeChamferedBoxGeo(0.098, 0.012, 0.054, 0.0025, 1);
  oledFrameGeo.translate(-keybedWidth * 0.28, ctrlY, ctrlZ);
  const oledScreenGeo = new THREE.PlaneGeometry(0.086, 0.042);
  oledScreenGeo.rotateX(-Math.PI / 2);
  oledScreenGeo.translate(-keybedWidth * 0.28, ctrlY + 0.0066, ctrlZ);

  const knobSpacing = Math.min(0.052, (keybedWidth * 0.34 * knobSpread) / 3);
  const knobStartX = -0.025;
  for (let k = 0; k < 4; k++) {
    const kx = knobStartX + k * knobSpacing;
    // Glowing 270-degree LED collar
    const collar = new THREE.TorusGeometry(0.0155, 0.0022, 8, 20, Math.PI * 1.5);
    collar.rotateX(-Math.PI / 2);
    collar.rotateY(Math.PI * 0.75);
    collar.translate(kx, ctrlY + 0.005, ctrlZ);
    knobRingParts.push(collar);

    // Knurled anodized aluminum rotary cap
    const baseCap = new THREE.CylinderGeometry(0.0115, 0.013, 0.018, 16);
    baseCap.translate(kx, ctrlY + 0.014, ctrlZ);
    knobBodyParts.push(baseCap);

    // Indicator pointer notch
    const notch = new THREE.BoxGeometry(0.0025, 0.004, 0.009);
    notch.translate(kx, ctrlY + 0.023, ctrlZ - 0.004);
    knobRingParts.push(notch);
  }

  // RGB Velocity Chord Pads
  const pads = Math.max(4, Math.min(8, Math.round(padCount)));
  const cols = pads > 4 ? 4 : pads;
  const rows = pads > 4 ? 2 : 1;
  const padW = 0.028;
  const padD = rows > 1 ? 0.022 : 0.036;
  const padStartX = keybedWidth * 0.24;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (idx >= pads) break;
      const px = padStartX + c * (padW + 0.006);
      const pz = ctrlZ + (rows === 1 ? 0 : (r === 0 ? -0.014 : 0.014));
      const pad = makeChamferedBoxGeo(padW, 0.009, padD, 0.002, 1);
      pad.translate(px, ctrlY + 0.005, pz);
      padParts.push(pad);
    }
  }

  return {
    keybedWidth,
    frameGeo: mergeStaticGeometries(frameParts),
    whiteKeysGeo: mergeStaticGeometries(whiteParts),
    blackKeysGeo: mergeStaticGeometries(blackParts),
    siliconeGeo: mergeStaticGeometries(siliconeParts),
    pcbGeo,
    batteryGeo: mergeStaticGeometries(batteryParts),
    knobBodyGeo: mergeStaticGeometries(knobBodyParts),
    knobRingGeo: mergeStaticGeometries(knobRingParts),
    padGeo: mergeStaticGeometries(padParts),
    oledFrameGeo,
    oledScreenGeo,
    animatedKeyPositions,
  };
}

export interface NeckRibbonParts {
  shellGeo: THREE.BufferGeometry;
  trimGeo: THREE.BufferGeometry;
  ribbonGlowGeo: THREE.BufferGeometry;
  modWheelGeo: THREE.BufferGeometry;
  cursorBasePos: THREE.Vector3;
}

export function buildKeytarNeckRibbonParts(
  neckLength: number,
  neckCantDeg: number,
): NeckRibbonParts {
  const shellParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  // 1. Sculpted Tapered Left-Hand Grip Neck (extruded side profile with smooth chamfer)
  const neckShape = new THREE.Shape();
  neckShape.moveTo(0, -0.022);
  neckShape.lineTo(neckLength * 0.72, -0.024);
  neckShape.lineTo(neckLength, -0.012);
  neckShape.lineTo(neckLength + 0.065, 0.014);
  neckShape.lineTo(neckLength + 0.022, 0.028);
  neckShape.lineTo(neckLength * 0.84, 0.022);
  neckShape.lineTo(0, 0.024);
  neckShape.closePath();

  const neckGeo = extrudeSideProfileYZ(neckShape, 0.072, 0.006, 12);
  // Rotate so neck extends along -X (left hand)
  neckGeo.rotateY(-Math.PI / 2);
  shellParts.push(neckGeo);

  // Rear ergonomic palm bolster spine
  const palmSpine = makeChamferedBoxGeo(neckLength * 0.78, 0.018, 0.048, 0.005, 1);
  palmSpine.translate(-neckLength * 0.42, -0.022, 0);
  trimParts.push(palmSpine);

  // Cyber Headstock Blade Fin & Schaller Strap Pin
  const headFin = makeChamferedBoxGeo(0.095, 0.010, 0.088, 0.003, 1);
  headFin.rotateZ(-0.26);
  headFin.translate(-neckLength - 0.028, 0.016, -0.008);
  trimParts.push(headFin);

  const strapPin = new THREE.CylinderGeometry(0.007, 0.009, 0.022, 12);
  strapPin.rotateZ(Math.PI / 2);
  strapPin.translate(-neckLength - 0.055, 0.006, 0.0);
  trimParts.push(strapPin);

  // Capacitive Pitch-Bend Touch Ribbon (glowing recessed groove)
  const ribbonLen = neckLength * 0.56;
  const ribbonBezel = makeChamferedBoxGeo(ribbonLen + 0.014, 0.008, 0.024, 0.002, 1);
  ribbonBezel.translate(-neckLength * 0.44, 0.025, 0.010);
  trimParts.push(ribbonBezel);

  const ribbonGlow = makeChamferedBoxGeo(ribbonLen, 0.005, 0.014, 0.0015, 1);
  ribbonGlow.translate(-neckLength * 0.44, 0.029, 0.010);
  glowParts.push(ribbonGlow);

  // 4 Neck Performance Micro-Switches (OCT-, OCT+, SUSTAIN, PORTA)
  for (let s = 0; s < 4; s++) {
    const sw = makeChamferedBoxGeo(0.018, 0.009, 0.014, 0.002, 1);
    sw.translate(-neckLength * 0.22 - s * 0.028, 0.027, -0.019);
    glowParts.push(sw);
  }

  // Knurled Thumb Modulation Wheel (separate geometry for subtle modulation roll)
  const modWheelGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.014, 18);
  modWheelGeo.rotateX(Math.PI / 2);

  // Apply neck cant rotation around Y if specified (keeps neck nicely angled)
  const cantRad = THREE.MathUtils.degToRad(neckCantDeg);
  const cantMat = new THREE.Matrix4().makeRotationY(cantRad);
  const shellGeo = mergeStaticGeometries(shellParts);
  const trimGeo = mergeStaticGeometries(trimParts);
  const ribbonGlowGeo = mergeStaticGeometries(glowParts);
  if (Math.abs(cantRad) > 1e-4) {
    shellGeo.applyMatrix4(cantMat);
    trimGeo.applyMatrix4(cantMat);
    ribbonGlowGeo.applyMatrix4(cantMat);
  }

  const cursorBasePos = new THREE.Vector3(-neckLength * 0.44, 0.034, 0.010).applyMatrix4(cantMat);

  return {
    shellGeo,
    trimGeo,
    ribbonGlowGeo,
    modWheelGeo,
    cursorBasePos,
  };
}

export const KEYTAR_KEYBED_DECK_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'keytar_keybed_deck',
  shortLabel: 'Fulcrum Keybed & DSP',
  name: 'Keytar Fulcrum Keybed, DSP PCB & Control Deck',
  category: 'Instruments & Synth',
  description:
    'Standalone synth core featuring extruded aluminum key-frame, articulated white/black keys, silicone velocity domes, ENIG gold DSP PCB + 18650 battery pack, OLED scope, 4 rotary encoders, and RGB pads.',
  sliders: [
    { key: 'keyCount', label: 'Key Count', min: 25, max: 49, step: 1, unit: 'keys' },
    { key: 'padCount', label: 'RGB Chord Pads', min: 4, max: 8, step: 2, unit: 'pads' },
    { key: 'knobSpread', label: 'Encoder Spacing', min: 0.75, max: 1.25, step: 0.05, unit: 'x' },
    { key: 'accentHue', label: 'LED Accent Hue', min: 0, max: 360, step: 5, unit: '°' },
    { key: 'riffSpeed', label: 'Demo Riff Speed', min: 0, max: 3, step: 0.25, unit: 'x' },
    { key: 'pcbLift', label: 'Service PCB Lift', min: 0, max: 0.14, step: 0.01, unit: 'm' },
  ],
  presets: [
    {
      id: 'keybed_37_cyber',
      label: '37-Key Cyber DSP Core',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_keybed_deck',
        presetId: 'keybed_37_cyber',
        name: '37-Key Cyber DSP Core',
        seed: 8081,
        geometryParams: { keyCount: 37, padCount: 8, knobSpread: 1.0, accentHue: 192, riffSpeed: 1.5, pcbLift: 0 },
        materialPreset: 'carbon_kintsugi',
        baseColor: '#1a202c',
        accentColor: '#38f2ff',
        massKg: 2.4,
      }),
    },
    {
      id: 'keybed_49_stage',
      label: '49-Key Stage Pro Deck',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_keybed_deck',
        presetId: 'keybed_49_stage',
        name: '49-Key Stage Pro Deck',
        seed: 8082,
        geometryParams: { keyCount: 49, padCount: 8, knobSpread: 1.15, accentHue: 36, riffSpeed: 1.25, pcbLift: 0.04 },
        materialPreset: 'brushed_metal',
        baseColor: '#2a303c',
        accentColor: '#f59e0b',
        massKg: 3.1,
      }),
    },
    {
      id: 'keybed_25_compact',
      label: '25-Key Compact Synth Core',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_keybed_deck',
        presetId: 'keybed_25_compact',
        name: '25-Key Compact Synth Core',
        seed: 8083,
        geometryParams: { keyCount: 25, padCount: 4, knobSpread: 0.9, accentHue: 340, riffSpeed: 2.0, pcbLift: 0 },
        materialPreset: 'emissive_oled',
        baseColor: '#1e1b2e',
        accentColor: '#ff3b7f',
        massKg: 1.7,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const keyCount = Math.round(gp.keyCount ?? 37);
    const padCount = Math.round(gp.padCount ?? 8);
    const knobSpread = gp.knobSpread ?? 1.0;
    const accentHue = gp.accentHue ?? 192;
    const riffSpeed = gp.riffSpeed ?? 1.5;
    const pcbLift = gp.pcbLift ?? 0;

    const disposables: Array<{ dispose: () => void }> = [];
    const accentColor = new THREE.Color().setHSL((accentHue % 360) / 360, 0.92, 0.56);
    const tex = createKeytarTextures(recipe.seed, accentColor.getHex(), keyCount, disposables);
    const built = buildKeytarKeybedParts(keyCount, padCount, knobSpread);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, metalness: 0.85, roughness: 0.28 });
    const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f5f0, roughness: 0.14, metalness: 0.02, clearcoat: 0.7 });
    const blackMat = new THREE.MeshPhysicalMaterial({ color: 0x16181e, roughness: 0.22, metalness: 0.08, clearcoat: 0.4 });
    const siliconeMat = new THREE.MeshStandardMaterial({ color: 0x9bd7d4, roughness: 0.55, metalness: 0.05 });
    const pcbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.pcbMap ?? null, roughness: 0.36, metalness: 0.35 });
    const batteryMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.3, metalness: 0.4 });
    const knobMat = new THREE.MeshStandardMaterial({ color: 0x1f242e, metalness: 0.86, roughness: 0.22 });
    const ledMat = new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.3, roughness: 0.2 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x262b38, emissive: accentColor, emissiveIntensity: 0.55, roughness: 0.35 });
    const oledMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.oledMap ?? null, emissive: 0x38f2ff, emissiveMap: tex.oledMap ?? null, emissiveIntensity: 0.75, roughness: 0.15 });
    disposables.push(frameMat, whiteMat, blackMat, siliconeMat, pcbMat, batteryMat, knobMat, ledMat, padMat, oledMat);
    disposables.push(
      built.frameGeo, built.whiteKeysGeo, built.blackKeysGeo, built.siliconeGeo,
      built.pcbGeo, built.batteryGeo, built.knobBodyGeo, built.knobRingGeo,
      built.padGeo, built.oledFrameGeo, built.oledScreenGeo,
    );

    const root = new THREE.Group();
    root.name = 'keytar_keybed_deck_root';

    const frameTier = new THREE.Group();
    frameTier.name = 'keybed_aluminum_frame';
    const frameMesh = new THREE.Mesh(built.frameGeo, frameMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    frameTier.add(frameMesh);

    const pcbTier = new THREE.Group();
    pcbTier.name = 'keybed_dsp_pcb_tier';
    pcbTier.add(new THREE.Mesh(built.pcbGeo, pcbMat), new THREE.Mesh(built.batteryGeo, batteryMat));
    pcbTier.position.y = pcbLift;

    const keysTier = new THREE.Group();
    keysTier.name = 'keybed_keys_tier';
    const whiteMesh = new THREE.Mesh(built.whiteKeysGeo, whiteMat);
    const blackMesh = new THREE.Mesh(built.blackKeysGeo, blackMat);
    whiteMesh.castShadow = true;
    blackMesh.castShadow = true;
    keysTier.add(whiteMesh, blackMesh, new THREE.Mesh(built.siliconeGeo, siliconeMat));

    const animKeys: THREE.Mesh[] = [];
    for (const kp of built.animatedKeyPositions) {
      const kGeo = makeChamferedBoxGeo(kp.w, 0.017, kp.l, 0.0022, 1);
      disposables.push(kGeo);
      const km = new THREE.Mesh(kGeo, whiteMat);
      km.position.set(kp.x, kp.y, kp.z);
      km.castShadow = true;
      keysTier.add(km);
      animKeys.push(km);
    }

    const deckTier = new THREE.Group();
    deckTier.name = 'keybed_control_deck';
    deckTier.add(
      new THREE.Mesh(built.knobBodyGeo, knobMat),
      new THREE.Mesh(built.knobRingGeo, ledMat),
      new THREE.Mesh(built.padGeo, padMat),
      new THREE.Mesh(built.oledFrameGeo, knobMat),
      new THREE.Mesh(built.oledScreenGeo, oledMat),
    );

    root.add(frameTier, pcbTier, keysTier, deckTier);

    return {
      root,
      needsContinuousLoop: riffSpeed > 0,
      update(_dt, elapsed, explodeM) {
        pcbTier.position.y = pcbLift + explodeM * 0.45;
        keysTier.position.y = explodeM * 0.95;
        deckTier.position.y = explodeM * 1.45;
        if (riffSpeed > 0) {
          animKeys.forEach((km, idx) => {
            const phase = Math.sin(elapsed * 4.2 * riffSpeed - idx * 1.45);
            const press = phase > 0.55 ? (phase - 0.55) / 0.45 : 0;
            km.rotation.x = press * 0.095;
            km.position.y = built.animatedKeyPositions[idx].y - press * 0.004;
          });
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const gp = recipe.geometryParams;
    return `
  const whiteCount = ${Math.max(15, Math.min(29, Math.round((gp.keyCount ?? 37) * 0.595)))};
  const pitch = 0.0225;
  const width = whiteCount * pitch;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.024, 0.016, 0.168), secondaryMat);
  frame.position.y = 0.008;
  root.add(frame);
  const startX = -width * 0.5 + pitch * 0.5;
  for (let i = 0; i < whiteCount; i++) {
    const wk = new THREE.Mesh(new THREE.BoxGeometry(pitch - 0.002, 0.017, 0.132), primaryMat);
    wk.position.set(startX + i * pitch, 0.024, 0.004);
    root.add(wk);
  }
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.005, 0.095), accentMat);
  pcb.position.set(0, 0.01, -0.11);
  root.add(pcb);`;
  },
};

export const KEYTAR_NECK_RIBBON_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'keytar_neck_ribbon',
  shortLabel: 'Performance Neck & Ribbon',
  name: 'Keytar Left-Hand Performance Neck, Pitch Ribbon & Mod Wheel',
  category: 'Instruments & Synth',
  description:
    'Sculpted left-hand cyber headstock neck featuring ergonomic rear palm bolster, illuminated capacitive pitch-bend ribbon with sliding cursor, knurled thumb modulation wheel, and 4 tactile micro-switches.',
  sliders: [
    { key: 'neckLength', label: 'Neck Reach', min: 0.24, max: 0.44, step: 0.01, unit: 'm' },
    { key: 'neckCantDeg', label: 'Neck Cant Angle', min: -12, max: 18, step: 1, unit: '°' },
    { key: 'accentHue', label: 'Ribbon Glow Hue', min: 0, max: 360, step: 5, unit: '°' },
    { key: 'modSweep', label: 'Modulation Sweep', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'bladeScale', label: 'Headstock Fin Scale', min: 0.8, max: 1.35, step: 0.05, unit: 'x' },
    { key: 'gripThickness', label: 'Palm Spine Depth', min: 0.8, max: 1.3, step: 0.05, unit: 'x' },
  ],
  presets: [
    {
      id: 'neck_cyber_blade',
      label: 'Cyber-Blade Pitch Ribbon',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_neck_ribbon',
        presetId: 'neck_cyber_blade',
        name: 'Cyber-Blade Pitch Ribbon',
        seed: 8101,
        geometryParams: { neckLength: 0.34, neckCantDeg: 6, accentHue: 192, modSweep: 0.7, bladeScale: 1.0, gripThickness: 1.0 },
        materialPreset: 'carbon_kintsugi',
        baseColor: '#1b2230',
        accentColor: '#38f2ff',
        massKg: 0.85,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'neck_stage_extended',
      label: 'Extended Stage Shredder',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_neck_ribbon',
        presetId: 'neck_stage_extended',
        name: 'Extended Stage Shredder',
        seed: 8102,
        geometryParams: { neckLength: 0.42, neckCantDeg: 12, accentHue: 350, modSweep: 0.9, bladeScale: 1.25, gripThickness: 1.1 },
        materialPreset: 'thin_film_chrome',
        baseColor: '#8b1024',
        accentColor: '#ff4268',
        massKg: 0.95,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'neck_compact_retro',
      label: 'Compact 1987 Retro Neck',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_neck_ribbon',
        presetId: 'neck_compact_retro',
        name: 'Compact 1987 Retro Neck',
        seed: 8103,
        geometryParams: { neckLength: 0.26, neckCantDeg: 0, accentHue: 40, modSweep: 0.45, bladeScale: 0.85, gripThickness: 0.9 },
        materialPreset: 'brushed_metal',
        baseColor: '#0f766e',
        accentColor: '#fbbf24',
        massKg: 0.72,
        foleyProfile: 'hollow_wood',
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const neckLength = gp.neckLength ?? 0.34;
    const neckCantDeg = gp.neckCantDeg ?? 6;
    const accentHue = gp.accentHue ?? 192;
    const modSweep = gp.modSweep ?? 0.7;

    const disposables: Array<{ dispose: () => void }> = [];
    const accentColor = new THREE.Color().setHSL((accentHue % 360) / 360, 0.92, 0.56);
    const built = buildKeytarNeckRibbonParts(neckLength, neckCantDeg);

    const shellMat = new THREE.MeshPhysicalMaterial({ color: recipe.materialParams.baseColor, roughness: 0.24, metalness: 0.55, clearcoat: 0.65 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x222936, roughness: 0.32, metalness: 0.82 });
    const glowMat = new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.4, roughness: 0.18 });
    const cursorGeo = makeChamferedBoxGeo(0.014, 0.008, 0.018, 0.002, 1);
    disposables.push(shellMat, trimMat, glowMat, cursorGeo, built.shellGeo, built.trimGeo, built.ribbonGlowGeo, built.modWheelGeo);

    const root = new THREE.Group();
    root.name = 'keytar_neck_ribbon_root';

    const shellTier = new THREE.Group();
    shellTier.name = 'neck_shell_tier';
    const shellMesh = new THREE.Mesh(built.shellGeo, shellMat);
    shellMesh.castShadow = true;
    shellTier.add(shellMesh);

    const hardwareTier = new THREE.Group();
    hardwareTier.name = 'neck_ribbon_hardware';
    hardwareTier.add(new THREE.Mesh(built.trimGeo, trimMat), new THREE.Mesh(built.ribbonGlowGeo, glowMat));

    const cursorMesh = new THREE.Mesh(cursorGeo, glowMat);
    cursorMesh.position.copy(built.cursorBasePos);
    hardwareTier.add(cursorMesh);

    const modWheelGroup = new THREE.Group();
    modWheelGroup.name = 'neck_mod_wheel_spin';
    const cantRad = THREE.MathUtils.degToRad(neckCantDeg);
    modWheelGroup.position.set(-neckLength * 0.14, 0.018, 0.022).applyAxisAngle(new THREE.Vector3(0, 1, 0), cantRad);
    modWheelGroup.add(new THREE.Mesh(built.modWheelGeo, trimMat));
    hardwareTier.add(modWheelGroup);

    root.add(shellTier, hardwareTier);

    return {
      root,
      needsContinuousLoop: modSweep > 0,
      update(_dt, elapsed, explodeM) {
        hardwareTier.position.y = explodeM * 0.7;
        if (modSweep > 0) {
          const slide = Math.sin(elapsed * 2.4) * neckLength * 0.22 * modSweep;
          cursorMesh.position.set(
            built.cursorBasePos.x + Math.cos(cantRad) * slide,
            built.cursorBasePos.y,
            built.cursorBasePos.z - Math.sin(cantRad) * slide,
          );
          modWheelGroup.rotation.z = Math.sin(elapsed * 1.9) * 0.65 * modSweep;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const len = recipe.geometryParams.neckLength ?? 0.34;
    return `
  const neck = new THREE.Mesh(new THREE.BoxGeometry(${len.toFixed(3)}, 0.046, 0.072), primaryMat);
  neck.position.set(${(-len * 0.5).toFixed(3)}, 0.024, 0);
  root.add(neck);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(${(len * 0.56).toFixed(3)}, 0.008, 0.018), accentMat);
  ribbon.position.set(${(-len * 0.44).toFixed(3)}, 0.051, 0.01);
  root.add(ribbon);`;
  },
};
