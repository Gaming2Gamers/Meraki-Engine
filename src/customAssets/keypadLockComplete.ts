import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { createKeypadLockController, KEYPAD_KEYS, KeypadKey } from './keypadLogic';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { makeCustomRecipe } from './recipeHelper';
import { foleySynth } from '../audio/foleySynth';
import { KeypadOverlaySnapshot } from '../families/types';
import { VrmAnchor } from '../types/recipe';

/**
 * Generates a crisp high-contrast backlit keycap face texture (128x128) for each 3D key (1-9, *, 0, #).
 */
function createKeycapTexture(
  label: string,
  bgHex: string,
  fgHex: string,
  subText: string,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 128);

  // Crisp backlit perimeter ring
  ctx.strokeStyle = fgHex;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 108, 108);
  ctx.globalAlpha = 1.0;

  ctx.fillStyle = fgHex;
  ctx.font = '700 58px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, subText ? 54 : 66);

  if (subText) {
    ctx.globalAlpha = 0.65;
    ctx.font = '600 18px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(subText, 64, 98);
    ctx.globalAlpha = 1.0;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * Creates a live dynamically-updating OLED/LCD status display CanvasTexture (256x112)
 * mounted inside the recessed keypad bezel aperture!
 */
function createLiveOledDisplay(disposables: Array<{ dispose: () => void }>) {
  if (typeof document === 'undefined') {
    return {
      texture: null as THREE.CanvasTexture | null,
      redraw: (_snap: KeypadOverlaySnapshot) => {},
    };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  disposables.push(texture);

  const redraw = (snap: KeypadOverlaySnapshot) => {
    if (!ctx) return;
    ctx.fillStyle = '#070c14';
    ctx.fillRect(0, 0, 256, 112);

    const accent =
      snap.status === 'UNLOCKED'
        ? '#34d399'
        : snap.status === 'LOCKOUT'
          ? '#fb7185'
          : snap.status === 'PROGRAMMING'
            ? '#38bdf8'
            : '#f59e0b';

    // Top status header bar (generous safe-zone padding so bezel chamfer never clips text)
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.20;
    ctx.fillRect(14, 14, 228, 22);
    ctx.globalAlpha = 1.0;

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, 232, 88);

    ctx.fillStyle = accent;
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const badge =
      snap.status === 'LOCKOUT'
        ? `LOCKOUT ${Math.ceil(snap.lockoutRemainingSec)}s`
        : snap.status === 'UNLOCKED'
          ? 'UNLOCKED'
          : 'LOCKED';
    ctx.fillText(badge, 20, 25);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`${snap.attemptsRemaining}/${snap.maxAttempts} TRY`, 236, 25);

    // Main masked PIN / OPEN / DENIED readout
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(snap.enteredDisplay || '○○○○', 128, 59);

    // Bottom status message
    ctx.fillStyle = accent;
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText(snap.message.slice(0, 24), 128, 86);

    texture.needsUpdate = true;
  };

  return { texture, redraw };
}

/**
 * Builds a chamfered outer housing faceplate with TRUE CW shape.holes apertures for the OLED
 * display window and the 3x4 tactile keycap matrix pocket (mandatory aperture law!).
 */
function buildHollowKeypadBezelGeo(
  widthM: number,
  heightM: number,
  depthM: number,
  cornerR: number,
  oledRect: { yCenter: number; w: number; h: number },
  padRect: { yCenter: number; w: number; h: number },
): THREE.BufferGeometry {
  const makeRoundedRectPts = (cx: number, cy: number, w: number, h: number, r: number, cw: boolean) => {
    const hw = w * 0.5;
    const hh = h * 0.5;
    const cr = Math.min(r, hw * 0.42, hh * 0.42);
    const pts: THREE.Vector2[] = [];
    const corners: Array<[number, number, number, number]> = [
      [cx + hw - cr, cy + hh - cr, 0, Math.PI * 0.5],
      [cx - hw + cr, cy + hh - cr, Math.PI * 0.5, Math.PI],
      [cx - hw + cr, cy - hh + cr, Math.PI, Math.PI * 1.5],
      [cx + hw - cr, cy - hh + cr, Math.PI * 1.5, Math.PI * 2],
    ];
    for (const [ax, ay, a0, a1] of corners) {
      for (let i = 0; i <= 4; i++) {
        const a = THREE.MathUtils.lerp(a0, a1, i / 4);
        pts.push(new THREE.Vector2(ax + Math.cos(a) * cr, ay + Math.sin(a) * cr));
      }
    }
    if (cw) pts.reverse();
    return pts;
  };

  const outerShape = new THREE.Shape(makeRoundedRectPts(0, 0, widthM, heightM, cornerR, false));
  outerShape.holes.push(new THREE.Path(makeRoundedRectPts(0, oledRect.yCenter, oledRect.w, oledRect.h, 0.006, true)));
  outerShape.holes.push(new THREE.Path(makeRoundedRectPts(0, padRect.yCenter, padRect.w, padRect.h, 0.008, true)));

  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth: depthM,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depthM * 0.5);
  geo.computeVertexNormals();
  return geo;
}

const KEY_SUBTEXTS: Record<KeypadKey, string> = {
  '1': '',
  '2': 'ABC',
  '3': 'DEF',
  '4': 'GHI',
  '5': 'JKL',
  '6': 'MNO',
  '7': 'PQRS',
  '8': 'TUV',
  '9': 'WXYZ',
  '*': 'CLR',
  '0': 'OPER',
  '#': 'LOCK',
};

/**
 * COMPLETE HERO ASSET (#18): Customizable Smart Keypad Security Lock
 * Live working PIN logic + individually clickable 3D keys + keyboard typing + animated solenoid deadbolt
 * + dynamic OLED screen + multi-tier explodeM internal PCB/battery/solenoid anatomy + 4 styles.
 */
export const KEYPAD_LOCK_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'keypad_lock_v2',
  shortLabel: 'Smart Keypad Lock',
  name: 'Parametric Interactive Keypad Lock & Motorized Deadbolt',
  category: 'Security & Mechatronics',
  description:
    'Fully functional customizable PIN keypad lock with live finite-state lock logic, 12 individually clickable backlit 3D keys, dynamic OLED status screen, security lockout timer, retracting armored deadbolt, ergonomic lever latch, and multi-tier Explode anatomy.',
  sliders: [
    { key: 'chassisStyle', label: 'Style (0=Vault 1=Bunker 2=Brass 3=Glass)', min: 0, max: 3, step: 1 },
    { key: 'pinPresetCode', label: 'Default 4-Digit PIN', min: 1000, max: 9999, step: 1 },
    { key: 'maxAttempts', label: 'Max Attempts Before Lockout', min: 2, max: 6, step: 1 },
    { key: 'autoRelockSec', label: 'Auto-Relock Timer (0=Manual)', min: 0, max: 30, step: 5, unit: 's' },
    { key: 'scaleFactor', label: 'Enclosure Scale', min: 0.85, max: 1.45, step: 0.05, unit: '×' },
    { key: 'boltThrowM', label: 'Deadbolt Throw Stroke', min: 0.032, max: 0.072, step: 0.004, unit: 'm' },
  ],
  presets: [
    {
      id: 'keypad_vault_steel',
      label: 'Vault Brushed Steel',
      recipe: makeCustomRecipe({
        customAssetId: 'keypad_lock_v2',
        presetId: 'keypad_vault_steel',
        name: 'Vault Brushed Steel Keypad Deadbolt',
        seed: 8101,
        geometryParams: {
          chassisStyle: 0,
          pinPresetCode: 4289,
          maxAttempts: 3,
          autoRelockSec: 0,
          scaleFactor: 1.0,
          boltThrowM: 0.052,
        },
        baseColor: '#b7c0cc',
        accentColor: '#38bdf8',
        roughness: 0.28,
        metalness: 0.88,
        clearcoat: 0.22,
        colliderStrategy: 'compound_boxes',
        massKg: 4.2,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'keypad_cyber_bunker',
      label: 'Cyber-Bunker Tactical',
      recipe: makeCustomRecipe({
        customAssetId: 'keypad_lock_v2',
        presetId: 'keypad_cyber_bunker',
        name: 'Cyber-Bunker Weather-Shrouded Security Keypad',
        seed: 8102,
        geometryParams: {
          chassisStyle: 1,
          pinPresetCode: 7355,
          maxAttempts: 3,
          autoRelockSec: 15,
          scaleFactor: 1.08,
          boltThrowM: 0.062,
        },
        baseColor: '#252b34',
        accentColor: '#f59e0b',
        roughness: 0.48,
        metalness: 0.72,
        clearcoat: 0.12,
        colliderStrategy: 'compound_boxes',
        massKg: 5.8,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'keypad_heritage_brass',
      label: 'Heritage Brass Boutique',
      recipe: makeCustomRecipe({
        customAssetId: 'keypad_lock_v2',
        presetId: 'keypad_heritage_brass',
        name: 'Heritage Satin Brass Architectural Keypad Lock',
        seed: 8103,
        geometryParams: {
          chassisStyle: 2,
          pinPresetCode: 1924,
          maxAttempts: 4,
          autoRelockSec: 0,
          scaleFactor: 1.0,
          boltThrowM: 0.048,
        },
        baseColor: '#c9a152',
        accentColor: '#fef3c7',
        roughness: 0.30,
        metalness: 0.90,
        clearcoat: 0.32,
        colliderStrategy: 'compound_boxes',
        massKg: 4.8,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'keypad_smarthome_glass',
      label: 'Smart-Home Glass Minimal',
      recipe: makeCustomRecipe({
        customAssetId: 'keypad_lock_v2',
        presetId: 'keypad_smarthome_glass',
        name: 'Smart-Home Tempered Glass Minimalist Deadbolt',
        seed: 8104,
        geometryParams: {
          chassisStyle: 3,
          pinPresetCode: 2580,
          maxAttempts: 3,
          autoRelockSec: 10,
          scaleFactor: 0.98,
          boltThrowM: 0.046,
        },
        baseColor: '#161b24',
        accentColor: '#60a5fa',
        roughness: 0.12,
        metalness: 0.35,
        clearcoat: 0.96,
        colliderStrategy: 'compound_boxes',
        massKg: 3.4,
        foleyProfile: 'glass_clink',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const style = Math.max(0, Math.min(3, Math.round(g.chassisStyle ?? 0)));
    const pinStr = String(Math.max(1000, Math.min(9999, Math.round(g.pinPresetCode ?? 4289))));
    const maxAttempts = Math.max(2, Math.min(6, Math.round(g.maxAttempts ?? 3)));
    const autoRelockSec = Math.max(0, Math.min(30, Math.round(g.autoRelockSec ?? 0)));
    const S = THREE.MathUtils.clamp(g.scaleFactor ?? 1.0, 0.85, 1.45);
    const boltThrowM = THREE.MathUtils.clamp(g.boltThrowM ?? 0.052, 0.032, 0.072) * S;

    const disposables: Array<{ dispose: () => void }> = [];

    // Dimensions in meters (tabletop/wall-mount hero scale ~0.18m x 0.31m)
    const W = 0.185 * S;
    const H = 0.315 * S;
    const D = 0.046 * S;
    const baseLiftY = 0.028 * S; // Pedestal display stand base so grounded keypad stands upright cleanly!
    const centerY = baseLiftY + H * 0.5;

    // Materials tailored to style
    const bodyHex = recipe.materialParams.baseColor || (style === 1 ? '#252b34' : style === 2 ? '#c9a152' : style === 3 ? '#161b24' : '#b7c0cc');
    const accentHex = recipe.materialParams.accentColor || (style === 1 ? '#f59e0b' : style === 2 ? '#fef3c7' : '#38bdf8');

    const chassisMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(bodyHex),
      roughness: style === 3 ? 0.10 : style === 1 ? 0.50 : 0.28,
      metalness: style === 3 ? 0.32 : style === 1 ? 0.72 : 0.88,
      clearcoat: style === 3 ? 0.95 : style === 2 ? 0.32 : 0.18,
      clearcoatRoughness: style === 3 ? 0.06 : 0.25,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: style === 2 ? 0x3b2c1a : 0x1a1f28,
      roughness: 0.54,
      metalness: 0.62,
    });
    const boltMat = new THREE.MeshPhysicalMaterial({
      color: style === 1 ? 0xb8352a : style === 2 ? 0xd9b15f : 0xd4dbe4,
      roughness: style === 1 ? 0.36 : 0.18,
      metalness: 0.92,
      clearcoat: 0.22,
    });
    const pcbMat = new THREE.MeshStandardMaterial({ color: 0x164a32, roughness: 0.45, metalness: 0.15 });
    const copperCoilMat = new THREE.MeshStandardMaterial({ color: 0xc26e37, roughness: 0.32, metalness: 0.85 });
    const statusLedMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 1.65,
      roughness: 0.22,
      metalness: 0.08,
    });
    disposables.push(chassisMat, darkTrimMat, boltMat, pcbMat, copperCoilMat, statusLedMat);

    // 1. Live Lock State Machine + OLED Texture
    const controller = createKeypadLockController({
      targetPin: pinStr,
      maxAttempts,
      lockoutSec: 12,
      autoRelockSec,
    });
    const oled = createLiveOledDisplay(disposables);
    oled.redraw(controller.getSnapshot());
    const oledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: oled.texture,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: oled.texture,
      emissiveIntensity: 0.95,
      roughness: 0.12,
      metalness: 0.05,
    });
    disposables.push(oledMat);

    // TIER 1: Heavy Architectural Desk/Wall Display Stand + Security Backplate + Tamper Bolts
    const backplateGroup = new THREE.Group();
    backplateGroup.name = 'keypad_backplate_tier';

    const standParts: THREE.BufferGeometry[] = [];
    // Weighted security pedestal foot (so the standalone keypad stands proudly upright at y = 0!)
    const footBase = makeChamferedBoxGeo(W * 1.18, 0.022 * S, 0.145 * S, 0.005 * S);
    footBase.translate(0, 0.011 * S, -0.015 * S);
    standParts.push(footBase);

    const cradleSpine = makeChamferedBoxGeo(W * 0.94, H * 0.96, 0.012 * S, 0.003 * S);
    cradleSpine.translate(0, centerY, -D * 0.58);
    standParts.push(cradleSpine);

    // Rear angled gusset ribs joining pedestal foot to backplate
    for (const sx of [-1, 1]) {
      const rib = makeChamferedBoxGeo(0.014 * S, 0.085 * S, 0.068 * S, 0.003 * S);
      rib.translate(sx * W * 0.34, baseLiftY + 0.036 * S, -D * 0.95);
      standParts.push(rib);
    }
    // 4 Corner security hex-bolts
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const bolt = new THREE.CylinderGeometry(0.005 * S, 0.005 * S, 0.014 * S, 6);
        bolt.rotateX(Math.PI / 2);
        bolt.translate(sx * (W * 0.41), centerY + sy * (H * 0.42), -D * 0.62);
        standParts.push(bolt);
      }
    }
    const backplateMerged = mergeStaticGeometries(standParts);
    disposables.push(backplateMerged);
    const backplateMesh = new THREE.Mesh(backplateMerged, darkTrimMat);
    backplateMesh.castShadow = true;
    backplateMesh.receiveShadow = true;
    backplateGroup.add(backplateMesh);

    // TIER 2: Internal Logic PCB, Microcontroller IC, Battery Bay & Copper Solenoid Coil (visible on Explode!)
    const electronicsGroup = new THREE.Group();
    electronicsGroup.name = 'keypad_electronics_pcb_tier';

    const pcbParts: THREE.BufferGeometry[] = [];
    const pcbBoard = makeChamferedBoxGeo(W * 0.80, H * 0.82, 0.006 * S, 0.002 * S);
    pcbBoard.translate(0, centerY, -D * 0.20);
    pcbParts.push(pcbBoard);
    const pcbMerged = mergeStaticGeometries(pcbParts);
    disposables.push(pcbMerged);
    const pcbMesh = new THREE.Mesh(pcbMerged, pcbMat);
    electronicsGroup.add(pcbMesh);

    // Copper solenoid electromagnet bobbin + 4 AA battery cells + MCU chip
    const coilParts: THREE.BufferGeometry[] = [];
    const coil = new THREE.CylinderGeometry(0.019 * S, 0.019 * S, 0.056 * S, 16);
    coil.rotateZ(Math.PI / 2);
    coil.translate(W * 0.08, centerY - H * 0.28, -D * 0.14);
    coilParts.push(coil);
    for (let b = 0; b < 3; b++) {
      const cell = new THREE.CylinderGeometry(0.0085 * S, 0.0085 * S, 0.052 * S, 10);
      cell.translate((-0.024 + b * 0.024) * S, centerY + H * 0.24, -D * 0.14);
      coilParts.push(cell);
    }
    const coilMerged = mergeStaticGeometries(coilParts);
    disposables.push(coilMerged);
    const coilMesh = new THREE.Mesh(coilMerged, copperCoilMat);
    electronicsGroup.add(coilMesh);

    // TIER 3: Motorized Armored Deadbolt Shaft & Ergonomic Lever Handle (animates live on Unlock/Lock!)
    const deadboltGroup = new THREE.Group();
    deadboltGroup.name = 'keypad_deadbolt_actuator_tier';

    const boltPivot = new THREE.Group();
    boltPivot.name = 'keypad_deadbolt_slide';
    const boltY = centerY - H * 0.28;
    const boltParts: THREE.BufferGeometry[] = [];
    const boltShaft = makeChamferedBoxGeo(boltThrowM + 0.048 * S, 0.026 * S, 0.022 * S, 0.004 * S);
    boltShaft.translate(W * 0.44 + boltThrowM * 0.42, boltY, -D * 0.12);
    boltParts.push(boltShaft);
    // Hardened anti-saw drill pin core protruding subtly from bolt nose
    const boltTipPin = new THREE.CylinderGeometry(0.006 * S, 0.006 * S, 0.012 * S, 10);
    boltTipPin.rotateZ(Math.PI / 2);
    boltTipPin.translate(W * 0.44 + boltThrowM + 0.022 * S, boltY, -D * 0.12);
    boltParts.push(boltTipPin);
    const boltMerged = mergeStaticGeometries(boltParts);
    disposables.push(boltMerged);
    const boltMesh = new THREE.Mesh(boltMerged, boltMat);
    boltMesh.castShadow = true;
    boltMesh.receiveShadow = true;
    boltPivot.add(boltMesh);

    // Side armored strike collar bezel housing the deadbolt aperture
    const strikeCollar = makeChamferedBoxGeo(0.014 * S, 0.048 * S, 0.036 * S, 0.003 * S);
    strikeCollar.translate(W * 0.505, boltY, -D * 0.12);
    disposables.push(strikeCollar);
    const strikeMesh = new THREE.Mesh(strikeCollar, darkTrimMat);
    strikeMesh.castShadow = true;

    // Mechanical emergency thumb-turn / release lever on left flank (rotates smoothly when unlocked!)
    const leverPivot = new THREE.Group();
    leverPivot.name = 'keypad_latch_lever';
    leverPivot.position.set(-W * 0.50, boltY, -D * 0.06);
    const leverHub = new THREE.CylinderGeometry(0.014 * S, 0.016 * S, 0.024 * S, 14);
    leverHub.rotateZ(Math.PI / 2);
    const leverArm = makeChamferedBoxGeo(0.016 * S, 0.014 * S, 0.064 * S, 0.004 * S);
    leverArm.translate(-0.016 * S, 0, 0.024 * S);
    const leverMerged = mergeStaticGeometries([leverHub, leverArm]);
    disposables.push(leverMerged);
    const leverMesh = new THREE.Mesh(leverMerged, boltMat);
    leverMesh.castShadow = true;
    leverPivot.add(leverMesh);

    deadboltGroup.add(boltPivot, strikeMesh, leverPivot);

    // TIER 4: Hollow Chamfered Outer Housing Bezel (true shape.holes pockets!) + Optional Weather Hood + Status LED Bar
    const housingBezelGroup = new THREE.Group();
    housingBezelGroup.name = 'keypad_housing_bezel_tier';

    const oledRect = { yCenter: H * 0.28, w: W * 0.72, h: H * 0.19 };
    const padRect = { yCenter: -H * 0.13, w: W * 0.74, h: H * 0.54 };

    const bezelGeo = buildHollowKeypadBezelGeo(W, H, D, 0.016 * S, oledRect, padRect);
    bezelGeo.translate(0, centerY, 0);
    disposables.push(bezelGeo);
    const bezelMesh = new THREE.Mesh(bezelGeo, chassisMat);
    bezelMesh.castShadow = true;
    bezelMesh.receiveShadow = true;
    housingBezelGroup.add(bezelMesh);

    // Inner dark recessed pocket backing plate behind the OLED & keys (depth recess!)
    const pocketBackGeo = makeChamferedBoxGeo(W * 0.86, H * 0.88, 0.010 * S, 0.004 * S);
    pocketBackGeo.translate(0, centerY, -0.006 * S);
    disposables.push(pocketBackGeo);
    const pocketBackMesh = new THREE.Mesh(pocketBackGeo, darkTrimMat);
    pocketBackMesh.receiveShadow = true;
    housingBezelGroup.add(pocketBackMesh);

    // Weather-resistant tactical rain shroud hood for Cyber-Bunker style (style === 1)
    if (style === 1) {
      const shroudParts: THREE.BufferGeometry[] = [];
      const topVisor = makeChamferedBoxGeo(W + 0.018 * S, 0.012 * S, 0.048 * S, 0.003 * S);
      topVisor.translate(0, centerY + H * 0.5 + 0.004 * S, D * 0.45);
      shroudParts.push(topVisor);
      for (const sx of [-1, 1]) {
        const wing = makeChamferedBoxGeo(0.010 * S, H * 0.55, 0.036 * S, 0.003 * S);
        wing.translate(sx * (W * 0.5 + 0.005 * S), centerY + H * 0.22, D * 0.32);
        shroudParts.push(wing);
      }
      const shroudMerged = mergeStaticGeometries(shroudParts);
      disposables.push(shroudMerged);
      const shroudMesh = new THREE.Mesh(shroudMerged, darkTrimMat);
      shroudMesh.castShadow = true;
      housingBezelGroup.add(shroudMesh);
    }

    // Glowing tri-color status LED lightbar perched cleanly above the OLED screen
    const ledGeo = makeChamferedBoxGeo(W * 0.46, 0.008 * S, 0.010 * S, 0.003 * S);
    ledGeo.translate(0, centerY + H * 0.435, D * 0.5 + 0.004 * S);
    disposables.push(ledGeo);
    const ledMesh = new THREE.Mesh(ledGeo, statusLedMat);
    housingBezelGroup.add(ledMesh);

    // TIER 5: Recessed Live OLED Screen + 12 Individually Clickable Tactile Backlit 3D Keys!
    const keysMatrixGroup = new THREE.Group();
    keysMatrixGroup.name = 'keypad_tactile_matrix_tier';

    // Recessed OLED Display Panel seated crisply inside the top shape.holes window (visible from 3/4 angles!)
    const oledGeo = new THREE.PlaneGeometry(oledRect.w * 0.96, oledRect.h * 0.94);
    disposables.push(oledGeo);
    const oledMesh = new THREE.Mesh(oledGeo, oledMat);
    oledMesh.position.set(0, centerY + oledRect.yCenter, D * 0.34);
    keysMatrixGroup.add(oledMesh);

    // 3x4 Grid of individually raycastable tactile keys
    const keyBgHex = style === 2 ? '#292118' : style === 3 ? '#0e131c' : '#181e28';
    const keyW = (padRect.w - 0.020 * S) / 3;
    const keyH = (padRect.h - 0.026 * S) / 4;
    const keyDepth = 0.022 * S;
    const keyBaseZ = 0.016 * S;
    const sharedKeyGeo = new THREE.BoxGeometry(keyW * 0.86, keyH * 0.84, keyDepth);
    disposables.push(sharedKeyGeo);

    const keyMeshes: THREE.Mesh[] = [];
    const keySideMat = new THREE.MeshStandardMaterial({
      color: style === 2 ? 0x6b5328 : 0x262e3d,
      roughness: 0.42,
      metalness: 0.55,
    });
    disposables.push(keySideMat);

    KEYPAD_KEYS.forEach((keyLabel, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const kx = (col - 1) * (keyW + 0.002 * S);
      const ky = centerY + padRect.yCenter + (1.5 - row) * (keyH + 0.002 * S);

      const fgColor = keyLabel === '*' ? '#fb7185' : keyLabel === '#' ? '#34d399' : accentHex;
      const faceTex = createKeycapTexture(keyLabel, keyBgHex, fgColor, KEY_SUBTEXTS[keyLabel], disposables);
      const faceMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(faceTex ? { map: faceTex, emissiveMap: faceTex } : {}),
        emissive: new THREE.Color(fgColor),
        emissiveIntensity: 0.55,
        roughness: 0.28,
        metalness: 0.15,
      });
      disposables.push(faceMat);

      // Material array: +X, -X, +Y, -Y, +Z (front engraved digit face), -Z
      const keyMesh = new THREE.Mesh(sharedKeyGeo, [
        keySideMat,
        keySideMat,
        keySideMat,
        keySideMat,
        faceMat,
        keySideMat,
      ]);
      keyMesh.name = `keypad_key_${keyLabel === '*' ? 'star' : keyLabel === '#' ? 'hash' : keyLabel}`;
      keyMesh.position.set(kx, ky, keyBaseZ);
      keyMesh.castShadow = true;
      keyMesh.receiveShadow = true;
      keyMesh.userData.keypadKey = keyLabel;
      keyMesh.userData.keypadKeyIndex = idx;
      keysMatrixGroup.add(keyMesh);
      keyMeshes.push(keyMesh);
    });

    const root = new THREE.Group();
    root.name = 'keypad_lock_complete_root';
    root.add(backplateGroup, electronicsGroup, deadboltGroup, housingBezelGroup, keysMatrixGroup);

    const refreshVisuals = (elapsedSec = 0) => {
      const snap = controller.getSnapshot();
      const boltExt = controller.getBoltExtended01();
      // Slide deadbolt smoothly IN as boltExt goes 1 -> 0
      boltPivot.position.x = -(1 - boltExt) * boltThrowM;
      // Rotate mechanical lever 32° when unlocked
      leverPivot.rotation.x = (1 - boltExt) * 0.56;

      // Update physical key spring depression travel
      for (let i = 0; i < keyMeshes.length; i++) {
        const travel = controller.getKeyTravel(i);
        keyMeshes[i].position.z = keyBaseZ - travel * 0.0085 * S;
      }

      // Tri-color glowing status LED bar
      if (snap.status === 'UNLOCKED') {
        statusLedMat.color.setHex(0x34d399);
        statusLedMat.emissive.setHex(0x34d399);
        statusLedMat.emissiveIntensity = 1.9;
      } else if (snap.status === 'LOCKOUT') {
        const flash = Math.sin(elapsedSec * 14) > 0 ? 2.4 : 0.25;
        statusLedMat.color.setHex(0xf43f5e);
        statusLedMat.emissive.setHex(0xf43f5e);
        statusLedMat.emissiveIntensity = flash;
      } else {
        statusLedMat.color.setHex(0xf59e0b);
        statusLedMat.emissive.setHex(0xf59e0b);
        statusLedMat.emissiveIntensity = 1.4;
      }
    };

    const triggerKey = (key: KeypadKey) => {
      const res = controller.pressKey(key);
      if (res.event === 'unlocked') foleySynth.playKeypadFeedback('unlock');
      else if (res.event === 'denied' || res.event === 'lockout') foleySynth.playKeypadFeedback('error');
      else if (res.event === 'relocked') foleySynth.playKeypadFeedback('lock');
      else if (res.event === 'pin_saved') foleySynth.playKeypadFeedback('program');
      else foleySynth.playKeypadFeedback('key', res.keyIndex);

      oled.redraw(controller.getSnapshot());
      refreshVisuals();
      root.userData.isAnimating = true;
      return res;
    };

    const applyExplode = (explodeM: number) => {
      backplateGroup.position.z = -explodeM * 0.65;
      electronicsGroup.position.z = -explodeM * 0.25;
      deadboltGroup.position.x = explodeM * 0.45;
      housingBezelGroup.position.z = explodeM * 0.28;
      keysMatrixGroup.position.z = explodeM * 0.72;
    };
    applyExplode(recipe.constructionTiers.explodeM);
    refreshVisuals(0);

    // VRM human & robot interaction anchors (finger entry at center key '5', left hand at latch, eye at OLED)
    const vrmAnchors: VrmAnchor[] = [
      {
        id: 'keypad_entry_finger_r',
        role: 'hand_grip_r',
        position: [0, Number((centerY + padRect.yCenter).toFixed(4)), Number((keyBaseZ + 0.025 * S).toFixed(4))],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'keypad_latch_grip_l',
        role: 'hand_grip_l',
        position: [Number((-W * 0.56).toFixed(4)), Number(boltY.toFixed(4)), Number((0.02 * S).toFixed(4))],
        rotationEuler: [0, 0, Math.PI * 0.5],
      },
      {
        id: 'keypad_oled_look_target',
        role: 'look_target',
        position: [0, Number((centerY + oledRect.yCenter).toFixed(4)), Number((0.02 * S).toFixed(4))],
        rotationEuler: [0, 0, 0],
      },
    ];

    let lastOledSig = '';

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: true,
      interactiveBridge: {
        getState: () => controller.getSnapshot(),
        dispatchAction: (action, payload) => {
          if (action === 'press_key' && payload && KEYPAD_KEYS.includes(payload as KeypadKey)) {
            const res = triggerKey(payload as KeypadKey);
            return { toast: res.toast };
          }
          if (action === 'demo_unlock') {
            const res = controller.demoUnlock();
            foleySynth.playKeypadFeedback('unlock');
            oled.redraw(controller.getSnapshot());
            refreshVisuals();
            root.userData.isAnimating = true;
            return { toast: res.toast };
          }
          if (action === 'lock_now') {
            const res = controller.lockNow();
            foleySynth.playKeypadFeedback('lock');
            oled.redraw(controller.getSnapshot());
            refreshVisuals();
            root.userData.isAnimating = true;
            return { toast: res.toast };
          }
          if (action === 'set_pin' && payload) {
            const res = controller.setTargetPin(payload);
            foleySynth.playKeypadFeedback(res.ok ? 'program' : 'error');
            oled.redraw(controller.getSnapshot());
            refreshVisuals();
            root.userData.isAnimating = true;
            return { toast: res.toast };
          }
          return undefined;
        },
        handlePointerHit: (hit) => {
          const key = hit.object?.userData?.keypadKey as KeypadKey | undefined;
          if (!key) return { handled: false };
          const res = triggerKey(key);
          return { handled: true, toast: res.toast };
        },
        handleKeyDown: (rawKey) => {
          if (/^[0-9]$/.test(rawKey)) {
            const res = triggerKey(rawKey as KeypadKey);
            return { handled: true, toast: res.toast };
          }
          if (rawKey === 'Enter' || rawKey === '#') {
            const res = triggerKey('#');
            return { handled: true, toast: res.toast };
          }
          if (rawKey === 'Escape' || rawKey === 'Backspace' || rawKey === '*') {
            const res = triggerKey('*');
            return { handled: true, toast: res.toast };
          }
          return { handled: false };
        },
      },
      update: (dt, elapsed, explodeM) => {
        applyExplode(explodeM);
        const stillAnimating = controller.step(dt);
        const snap = controller.getSnapshot();
        const sig = `${snap.status}|${snap.enteredDisplay}|${snap.message}|${Math.ceil(snap.lockoutRemainingSec)}|${Math.ceil(snap.autoRelockRemainingSec)}`;
        if (sig !== lastOledSig) {
          lastOledSig = sig;
          oled.redraw(snap);
        }
        refreshVisuals(elapsed);
        root.userData.isAnimating = stillAnimating;
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },
  generateThreeModuleBody(recipe) {
    const s = THREE.MathUtils.clamp(recipe.geometryParams.scaleFactor ?? 1.0, 0.85, 1.45);
    return `
  const housing = new THREE.Mesh(new THREE.BoxGeometry(${(0.185 * s).toFixed(3)}, ${(0.315 * s).toFixed(3)}, ${(0.046 * s).toFixed(3)}), primaryMat);
  housing.position.y = ${(0.185 * s).toFixed(3)};
  const bolt = new THREE.Mesh(new THREE.BoxGeometry(${(0.08 * s).toFixed(3)}, ${(0.026 * s).toFixed(3)}, ${(0.022 * s).toFixed(3)}), accentMat);
  bolt.position.set(${(0.11 * s).toFixed(3)}, ${(0.10 * s).toFixed(3)}, 0);
  root.add(housing, bolt);`;
  },
};

/**
 * STANDALONE SUB-PART 1: Motorized Solenoid Deadbolt & Logic PCB Core
 */
export const KEYPAD_SOLENOID_SUBPART: CustomParametricAssetDefinition = {
  id: 'keypad_deadbolt_solenoid',
  shortLabel: 'Solenoid Deadbolt Core',
  name: 'Parametric Motorized Solenoid Deadbolt & Logic PCB Module',
  category: 'Security & Mechatronics',
  description:
    'Standalone internal electromechanical deadbolt core with hardened anti-saw steel bolt shaft, copper-wound solenoid electromagnet coil, logic PCB, and battery rack.',
  sliders: [
    { key: 'boltThrowM', label: 'Deadbolt Throw Stroke', min: 0.032, max: 0.072, step: 0.004, unit: 'm' },
    { key: 'boltExtended', label: 'Deadbolt Actuation (0=Open 1=Locked)', min: 0, max: 1, step: 0.05 },
    { key: 'scaleFactor', label: 'Module Scale', min: 0.85, max: 1.5, step: 0.05, unit: '×' },
  ],
  presets: [
    {
      id: 'solenoid_hardened_steel',
      label: 'Hardened Steel Solenoid',
      recipe: makeCustomRecipe({
        customAssetId: 'keypad_deadbolt_solenoid',
        presetId: 'solenoid_hardened_steel',
        name: 'Hardened Steel Solenoid Deadbolt Core',
        seed: 8111,
        geometryParams: { boltThrowM: 0.052, boltExtended: 1.0, scaleFactor: 1.15 },
        baseColor: '#cfd7e0',
        accentColor: '#c26e37',
        roughness: 0.22,
        metalness: 0.92,
        clearcoat: 0.25,
        colliderStrategy: 'compound_boxes',
        massKg: 2.1,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'solenoid_brass_mortise',
      label: 'Antique Brass Mortise',
      recipe: makeCustomRecipe({
        customAssetId: 'keypad_deadbolt_solenoid',
        presetId: 'solenoid_brass_mortise',
        name: 'Satin Brass Mortise Solenoid Core',
        seed: 8112,
        geometryParams: { boltThrowM: 0.048, boltExtended: 0.2, scaleFactor: 1.15 },
        baseColor: '#d1a752',
        accentColor: '#9e5026',
        roughness: 0.28,
        metalness: 0.90,
        clearcoat: 0.28,
        colliderStrategy: 'compound_boxes',
        massKg: 2.3,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'solenoid_tactical_red',
      label: 'Tactical Red Armored Bolt',
      recipe: makeCustomRecipe({
        customAssetId: 'keypad_deadbolt_solenoid',
        presetId: 'solenoid_tactical_red',
        name: 'Tactical Crimson Armored Deadbolt Actuator',
        seed: 8113,
        geometryParams: { boltThrowM: 0.064, boltExtended: 1.0, scaleFactor: 1.25 },
        baseColor: '#b8352a',
        accentColor: '#c26e37',
        roughness: 0.36,
        metalness: 0.82,
        clearcoat: 0.16,
        colliderStrategy: 'compound_boxes',
        massKg: 2.8,
        foleyProfile: 'metal_clang',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const S = THREE.MathUtils.clamp(g.scaleFactor ?? 1.15, 0.85, 1.5);
    const throwM = THREE.MathUtils.clamp(g.boltThrowM ?? 0.052, 0.032, 0.072) * S;
    const ext = THREE.MathUtils.clamp(g.boltExtended ?? 1.0, 0, 1);

    const disposables: Array<{ dispose: () => void }> = [];
    const boltMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#cfd7e0'),
      roughness: 0.22,
      metalness: 0.90,
      clearcoat: 0.22,
    });
    const coilMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#c26e37'),
      roughness: 0.32,
      metalness: 0.85,
    });
    const pcbMat = new THREE.MeshStandardMaterial({ color: 0x164a32, roughness: 0.48, metalness: 0.15 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x242a34, roughness: 0.50, metalness: 0.72 });
    disposables.push(boltMat, coilMat, pcbMat, frameMat);

    const root = new THREE.Group();
    root.name = 'keypad_solenoid_subpart_root';

    const frame = makeChamferedBoxGeo(0.14 * S, 0.12 * S, 0.052 * S, 0.004 * S);
    frame.translate(0, 0.06 * S, 0);
    disposables.push(frame);
    const frameMesh = new THREE.Mesh(frame, frameMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;

    const coil = new THREE.CylinderGeometry(0.024 * S, 0.024 * S, 0.068 * S, 18);
    coil.rotateZ(Math.PI / 2);
    coil.translate(-0.015 * S, 0.06 * S, 0);
    disposables.push(coil);
    const coilMesh = new THREE.Mesh(coil, coilMat);
    coilMesh.castShadow = true;

    const pcb = makeChamferedBoxGeo(0.12 * S, 0.095 * S, 0.008 * S, 0.002 * S);
    pcb.translate(0, 0.065 * S, -0.032 * S);
    disposables.push(pcb);
    const pcbMesh = new THREE.Mesh(pcb, pcbMat);

    const bolt = makeChamferedBoxGeo(throwM + 0.06 * S, 0.030 * S, 0.026 * S, 0.004 * S);
    disposables.push(bolt);
    const boltMesh = new THREE.Mesh(bolt, boltMat);
    boltMesh.name = 'solenoid_bolt_shaft';
    boltMesh.position.set(0.04 * S + ext * throwM * 0.75, 0.06 * S, 0);
    boltMesh.castShadow = true;

    root.add(frameMesh, coilMesh, pcbMesh, boltMesh);

    return {
      root,
      vrmAnchors: [
        { id: 'solenoid_grip', role: 'hand_grip_r', position: [0, 0.06 * S, 0.03 * S], rotationEuler: [0, 0, 0] },
      ],
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        pcbMesh.position.z = -explodeM * 0.45;
        boltMesh.position.x = 0.04 * S + ext * throwM * 0.75 + explodeM * 0.4;
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },
  generateThreeModuleBody() {
    return `
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), primaryMat);
  body.position.y = 0.07;
  root.add(body);`;
  },
};
