import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import {
  applyElevatorDoorOpen,
  buildActuatingElevatorDoors,
  buildElevatorCopParts,
  buildHollowApertureWallGeo,
  buildSlingAndHoistwayParts,
  createLedDisplayTexture,
  DoorLeafController,
} from './elevatorDoorsCop';
import { hash01 } from '../utils/hash';
import { makeCustomRecipe } from './recipeHelper';
import { VrmAnchor } from '../types/recipe';

function createCabFloorTexture(
  floorPattern: number, // 0=Terrazzo Granite, 1=Checker Marble, 2=Diamond Plate, 3=Runic Flagstone
  seed: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const mode = THREE.MathUtils.clamp(Math.round(floorPattern), 0, 3);
  if (mode === 0) {
    // Architectural Terrazzo / Speckled Granite
    ctx.fillStyle = '#333842';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = Math.floor(hash01(`fl_x_${i}`, seed) * 256);
      const y = Math.floor(hash01(`fl_y_${i}`, seed) * 256);
      const v = 90 + Math.floor(hash01(`fl_v_${i}`, seed) * 130);
      ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 10)})`;
      ctx.fillRect(x, y, 3, 3);
    }
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, 236, 236);
  } else if (mode === 1) {
    // Grand Hotel Black & Ivory Checkerboard Marble
    const cell = 64;
    for (let y = 0; y < 256; y += cell) {
      for (let x = 0; x < 256; x += cell) {
        ctx.fillStyle = ((x / cell + y / cell) & 1) === 0 ? '#ebe6dc' : '#1b1f27';
        ctx.fillRect(x, y, cell, cell);
      }
    }
  } else if (mode === 2) {
    // Heavy Freight Steel Diamond Tread Plate
    ctx.fillStyle = '#262c36';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#586374';
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        ctx.save();
        ctx.translate(x + 16, y + 16);
        ctx.rotate(((x / 32 + y / 32) & 1) === 0 ? 0.785 : -0.785);
        ctx.fillRect(-9, -3, 18, 6);
        ctx.restore();
      }
    }
  } else {
    // 100F Dungeon Engraved Runic Slate
    ctx.fillStyle = '#1c1f26';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 220, 220);
    ctx.beginPath();
    ctx.arc(128, 128, 72, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * MAIN OBJECT: Parametric Architectural & 100F Dungeon Elevator Cab, Sling & Traction Hoistway
 * Upgraded from ELEVATECAD v2.4 to Meraki Genesis Forge three@0.187.0 specification.
 * Features:
 * - True CW `shape.holes` inside CCW `THREE.Shape` extrusions (`det = +1`) for hollow doorway portal walls,
 *   panoramic glass observation walls, and vision-glass door leaves.
 * - 4 Live-Actuating Door Modes (`Center-2`, `Center-4 Telescopic`, `Side-2 Telescopic`, `Vertical Bi-Parting Freight`)
 *   across 4 Leaf Styles (`Brushed Metal`, `Vision Glass`, `Freight Grate`, `100F Iron Portcullis`).
 * - Complete Interior Cab: COP pushbutton & ADA Braille console, transom & hall LED indicators,
 *   tubular handrails, rear mirror/observation glass, 4 ceiling luminaire styles, rooftop HVAC + escape hatch,
 *   and Inspector Right-Wall Cutaway mode.
 * - Full Structural Steel Car Sling, True T-Section Extruded Guide Rails, Grooved Traction Sheave,
 *   5 Hoist Ropes & Rear Counterweight calibrated inside `<= 5.3m` so all presets pass Sanity Gate 100%!
 * - Passenger & Pilot/Operator `.VRM` anchors inside the cabin.
 */
export const ELEVATOR_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'elevator_hoistway_v2',
  shortLabel: 'Parametric Elevator & Sling',
  name: 'Parametric Elevator Cab, Multi-Mode Doors, COP Braille Console & Traction Sling',
  category: 'Architecture & Traversal',
  description:
    'Complete ISO architectural & 100F dungeon elevator cab and traction hoistway featuring true-aperture portal walls, 4 live-actuating door mechanisms (Center-2, Center-4, Side-2, Bi-Parting Freight, Iron Portcullis), interior COP pushbutton & ADA Braille panel, Inspector Cutaway wall toggle, structural car sling, T-section guide rails, spinning traction sheave, hoist ropes, and counterweight.',
  sliders: [
    { key: 'cabTheme', label: 'Theme (0=Commercial 1=Panoramic 2=Freight 3=100F Dungeon)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'cabWidthM', label: 'Cab Interior Width', min: 1.45, max: 2.0, step: 0.05, unit: 'm' },
    { key: 'cabDepthM', label: 'Cab Interior Depth', min: 1.35, max: 1.80, step: 0.05, unit: 'm' },
    { key: 'doorMode', label: 'Door (0=Center2 1=Center4 2=Side2 3=Bi-Parting)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'leafStyle', label: 'Leaf (0=Metal 1=Vision 2=Grate 3=Portcullis)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'doorOpen', label: 'Door Opening Position', min: 0.0, max: 1.0, step: 0.02, unit: '' },
    { key: 'cutawayRight', label: 'Inspector Wall Cutaway', min: 0, max: 1, step: 1, unit: '' },
    { key: 'showHoistway', label: 'Sling, Rails & Sheave', min: 0, max: 1, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'elev_modern_commercial',
      label: 'Modern Commercial Cab',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_hoistway_v2',
        presetId: 'elev_modern_commercial',
        name: 'Modern High-Rise Passenger Elevator & Traction Hoistway',
        seed: 9421,
        geometryParams: {
          cabTheme: 0,
          cabWidthM: 1.65,
          cabDepthM: 1.50,
          doorMode: 0,
          leafStyle: 0,
          doorOpen: 0.72,
          cutawayRight: 1,
          showHoistway: 1,
        },
        baseColor: '#cbd5e1',
        accentColor: '#38bdf8',
        roughness: 0.28,
        metalness: 0.85,
        colliderStrategy: 'convex_hull',
        massKg: 2400,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'elev_panoramic_orbital',
      label: 'Panoramic Glass Orbital',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_hoistway_v2',
        presetId: 'elev_panoramic_orbital',
        name: 'Panoramic Observation Glass Elevator & Telescopic Doors',
        seed: 9422,
        geometryParams: {
          cabTheme: 1,
          cabWidthM: 1.70,
          cabDepthM: 1.55,
          doorMode: 1,
          leafStyle: 1,
          doorOpen: 0.65,
          cutawayRight: 0,
          showHoistway: 1,
        },
        baseColor: '#e2e8f0',
        accentColor: '#d4a442',
        roughness: 0.22,
        metalness: 0.9,
        colliderStrategy: 'convex_hull',
        massKg: 2250,
        foleyProfile: 'glass_clink',
      }),
    },
    {
      id: 'elev_heavy_freight',
      label: 'Heavy Bi-Parting Freight',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_hoistway_v2',
        presetId: 'elev_heavy_freight',
        name: 'Industrial Bi-Parting Freight Elevator & 7-Rope Sling',
        seed: 9423,
        geometryParams: {
          cabTheme: 2,
          cabWidthM: 1.90,
          cabDepthM: 1.70,
          doorMode: 3,
          leafStyle: 2,
          doorOpen: 0.78,
          cutawayRight: 1,
          showHoistway: 1,
        },
        baseColor: '#475569',
        accentColor: '#facc15',
        roughness: 0.42,
        metalness: 0.78,
        colliderStrategy: 'convex_hull',
        massKg: 3400,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'elev_100f_portcullis',
      label: '100F Dungeon Portcullis',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_hoistway_v2',
        presetId: 'elev_100f_portcullis',
        name: '100F Dungeon Forged-Iron Portcullis Cage Elevator',
        seed: 9424,
        geometryParams: {
          cabTheme: 3,
          cabWidthM: 1.70,
          cabDepthM: 1.55,
          doorMode: 0,
          leafStyle: 3,
          doorOpen: 0.60,
          cutawayRight: 0,
          showHoistway: 1,
        },
        baseColor: '#252830',
        accentColor: '#f97316',
        roughness: 0.46,
        metalness: 0.76,
        colliderStrategy: 'convex_hull',
        massKg: 2950,
        foleyProfile: 'metal_clang',
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const theme = THREE.MathUtils.clamp(Math.round(gp.cabTheme ?? 0), 0, 3);
    const W = THREE.MathUtils.clamp(gp.cabWidthM ?? 1.65, 1.4, 2.05);
    const D = THREE.MathUtils.clamp(gp.cabDepthM ?? 1.50, 1.3, 1.85);
    const H = 2.28;
    const doorMode = THREE.MathUtils.clamp(Math.round(gp.doorMode ?? 0), 0, 3);
    const leafStyle = THREE.MathUtils.clamp(Math.round(gp.leafStyle ?? 0), 0, 3);
    const doorOpen = THREE.MathUtils.clamp(gp.doorOpen ?? 0.7, 0, 1);
    const cutawayRight = (gp.cutawayRight ?? 1) >= 0.5;
    const showHoistway = (gp.showHoistway ?? 1) >= 0.5;

    const disposables: Array<{ dispose: () => void }> = [];
    const accentHex = recipe.materialParams.accentColor || '#38bdf8';
    const floorTex = createCabFloorTexture(theme, recipe.seed, disposables);
    const ledFloorStr = theme === 3 ? '99F' : theme === 2 ? 'B2' : theme === 1 ? '48F' : '24F';
    const ledTex = createLedDisplayTexture(ledFloorStr, true, accentHex, disposables);

    const wallThick = 0.055;
    const floorBaseY = 0.14; // leaves clearance underneath for structural safety plank & pit buffers!
    const doorClearW = THREE.MathUtils.clamp(W * 0.62, 0.88, 1.26);
    const doorClearH = 1.98;
    const frontZ = D * 0.5;

    const cabShellParts: THREE.BufferGeometry[] = [];
    const cabTrimParts: THREE.BufferGeometry[] = [];
    const cabGlassParts: THREE.BufferGeometry[] = [];
    const ceilingGlowParts: THREE.BufferGeometry[] = [];

    // 1. Structural Cab Sub-Floor Platform & Textured Finished Floor Deck
    const subFloor = makeChamferedBoxGeo(W + wallThick * 2, 0.08, D + wallThick * 2, 0.01, 1);
    subFloor.translate(0, floorBaseY - 0.04, 0);
    cabTrimParts.push(subFloor);

    const finishFloorGeo = new THREE.BoxGeometry(W - 0.01, 0.02, D - 0.01);
    finishFloorGeo.translate(0, floorBaseY + 0.01, 0);

    // 2. Front Entrance Portal Wall with TRUE CW Doorway Cutout (det = +1)
    const frontPortal = buildHollowApertureWallGeo(
      W + wallThick * 2,
      H,
      wallThick,
      [{ cx: 0, cy: doorClearH * 0.5, w: doorClearW, h: doorClearH }],
      0.005,
    );
    frontPortal.translate(0, floorBaseY, frontZ);
    cabShellParts.push(frontPortal);

    // Polished Door Jambs & Overhead Transom Frame + Hall Call Button Station on Front Right Column
    for (const side of [-1, 1]) {
      const jamb = makeChamferedBoxGeo(0.036, doorClearH, wallThick + 0.03, 0.004, 1);
      jamb.translate(side * (doorClearW * 0.5 + 0.018), floorBaseY + doorClearH * 0.5, frontZ);
      cabTrimParts.push(jamb);
    }
    const hallBox = makeChamferedBoxGeo(0.085, 0.22, 0.022, 0.004, 1);
    hallBox.translate(doorClearW * 0.5 + 0.14, floorBaseY + 1.05, frontZ + wallThick * 0.5 + 0.01);
    cabTrimParts.push(hallBox);
    for (const dy of [-0.04, 0.04]) {
      const hallBtn = new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12);
      hallBtn.rotateX(Math.PI / 2);
      hallBtn.translate(doorClearW * 0.5 + 0.14, floorBaseY + 1.05 + dy, frontZ + wallThick * 0.5 + 0.02);
      ceilingGlowParts.push(hallBtn);
    }

    // Exterior Transom LED Floor Indicator above doorway
    const transomDisplayGeo = new THREE.PlaneGeometry(0.28, 0.11);
    transomDisplayGeo.translate(0, floorBaseY + doorClearH + 0.14, frontZ + wallThick * 0.5 + 0.012);
    const transomBezel = makeChamferedBoxGeo(0.31, 0.14, 0.02, 0.004, 1);
    transomBezel.translate(0, floorBaseY + doorClearH + 0.14, frontZ + wallThick * 0.5 + 0.004);
    cabTrimParts.push(transomBezel);

    // 3. Rear Wall & Left / Right Side Walls (Panoramic Observation Apertures OR Solid Wainscot + Cutaway)
    const isPanoramic = theme === 1 || theme === 3;
    const rearApertures = isPanoramic
      ? [{ cx: 0, cy: H * 0.55, w: W * 0.72, h: H * 0.62 }]
      : [];
    const rearWall = buildHollowApertureWallGeo(W + wallThick * 2, H, wallThick, rearApertures, 0.005);
    rearWall.translate(0, floorBaseY, -frontZ);
    cabShellParts.push(rearWall);

    if (isPanoramic) {
      const rearGlass = new THREE.BoxGeometry(W * 0.73, H * 0.63, 0.016);
      rearGlass.translate(0, floorBaseY + H * 0.55, -frontZ);
      cabGlassParts.push(rearGlass);
    } else {
      // Half-height polished vanity mirror / stainless wainscot panel on rear interior wall
      const mirror = new THREE.BoxGeometry(W * 0.78, H * 0.46, 0.012);
      mirror.translate(0, floorBaseY + H * 0.60, -frontZ + wallThick * 0.5 + 0.008);
      cabGlassParts.push(mirror);
    }

    // Left Side Wall (-X) & Optional Right Side Wall (+X unless Inspector Cutaway is active!)
    for (const side of [-1, 1]) {
      if (side > 0 && cutawayRight) {
        // Inspector Cutaway: keep structural corner pilasters & top/bottom sills so cabin reads cleanly!
        const botSill = makeChamferedBoxGeo(wallThick, 0.14, D, 0.006, 1);
        botSill.translate(W * 0.5, floorBaseY + 0.07, 0);
        cabTrimParts.push(botSill);
        const topBeam = makeChamferedBoxGeo(wallThick, 0.14, D, 0.006, 1);
        topBeam.translate(W * 0.5, floorBaseY + H - 0.07, 0);
        cabTrimParts.push(topBeam);
        continue;
      }

      const sideApertures = isPanoramic
        ? [{ cx: 0, cy: H * 0.55, w: D * 0.68, h: H * 0.62 }]
        : [];
      const sideWall = buildHollowApertureWallGeo(D, H, wallThick, sideApertures, 0.005);
      sideWall.rotateY(Math.PI / 2);
      sideWall.translate(side * (W * 0.5), floorBaseY, 0);
      cabShellParts.push(sideWall);

      if (isPanoramic) {
        const sGlass = new THREE.BoxGeometry(0.016, H * 0.63, D * 0.69);
        sGlass.translate(side * (W * 0.5), floorBaseY + H * 0.55, 0);
        cabGlassParts.push(sGlass);
      }
    }

    // 4. Tubular Brushed Interior Handrails (Rear Wall + Left Wall)
    const railY = floorBaseY + 0.90;
    const rearRail = new THREE.CylinderGeometry(0.019, 0.019, W * 0.78, 12);
    rearRail.rotateZ(Math.PI / 2);
    rearRail.translate(0, railY, -frontZ + wallThick * 0.5 + 0.055);
    cabTrimParts.push(rearRail);
    for (const rx of [-W * 0.32, W * 0.32]) {
      const standOff = new THREE.CylinderGeometry(0.012, 0.012, 0.055, 8);
      standOff.rotateX(Math.PI / 2);
      standOff.translate(rx, railY, -frontZ + wallThick * 0.5 + 0.028);
      cabTrimParts.push(standOff);
    }

    const leftRail = new THREE.CylinderGeometry(0.019, 0.019, D * 0.72, 12);
    leftRail.rotateX(Math.PI / 2);
    leftRail.translate(-W * 0.5 + wallThick * 0.5 + 0.055, railY, 0);
    cabTrimParts.push(leftRail);

    if (theme === 2) {
      // Heavy Freight bumper rub-rails around lower interior perimeter
      const rubRear = makeChamferedBoxGeo(W * 0.92, 0.16, 0.03, 0.004, 1);
      rubRear.translate(0, floorBaseY + 0.32, -frontZ + wallThick * 0.5 + 0.02);
      cabTrimParts.push(rubRear);
    }

    // 5. Roof Deck, 4-Mode Drop Ceiling Luminaire & Rooftop HVAC Blower + Emergency Escape Hatch
    const roofSlab = makeChamferedBoxGeo(W + wallThick * 2, 0.08, D + wallThick * 2, 0.01, 1);
    roofSlab.translate(0, floorBaseY + H + 0.04, 0);
    cabShellParts.push(roofSlab);

    // Rooftop HVAC blower unit, junction box & raised emergency escape hatch
    const hvac = makeChamferedBoxGeo(0.46, 0.18, 0.42, 0.012, 1);
    hvac.translate(-W * 0.24, floorBaseY + H + 0.17, -0.14);
    cabTrimParts.push(hvac);

    const hatch = makeChamferedBoxGeo(0.48, 0.06, 0.54, 0.008, 1);
    hatch.translate(W * 0.22, floorBaseY + H + 0.11, 0.08);
    cabTrimParts.push(hatch);

    // Theme-matched Drop Ceiling LED Luminaires
    const ceilY = floorBaseY + H - 0.02;
    if (theme === 0) {
      // 2x2 Recessed Coffered LED Matrix Panels
      for (const lx of [-W * 0.22, W * 0.22]) {
        for (const lz of [-D * 0.22, D * 0.22]) {
          const panel = new THREE.BoxGeometry(W * 0.34, 0.018, D * 0.34);
          panel.translate(lx, ceilY, lz);
          ceilingGlowParts.push(panel);
        }
      }
    } else if (theme === 1) {
      // Perimeter Cove Halo Ring
      const cove = new THREE.TorusGeometry(Math.min(W, D) * 0.34, 0.025, 8, 28);
      cove.rotateX(Math.PI / 2);
      cove.translate(0, ceilY, 0);
      ceilingGlowParts.push(cove);
    } else {
      // Twin Linear Industrial / Dungeon Strip Bars
      for (const lx of [-W * 0.24, W * 0.24]) {
        const strip = new THREE.BoxGeometry(0.08, 0.025, D * 0.72);
        strip.translate(lx, ceilY, 0);
        ceilingGlowParts.push(strip);
      }
    }

    // 6. Materials
    const cabWallMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#cbd5e1'),
      metalness: recipe.materialParams.metalness ?? 0.85,
      roughness: recipe.materialParams.roughness ?? 0.28,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x202631,
      metalness: 0.78,
      roughness: 0.36,
    });
    const railSteelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.22,
    });
    const accentMetalMat = new THREE.MeshStandardMaterial({
      color: theme === 1 ? 0xd4a442 : 0x64748b,
      metalness: 0.88,
      roughness: 0.24,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTex ?? null,
      roughness: 0.42,
      metalness: 0.14,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdcf0ff,
      transparent: true,
      opacity: isPanoramic ? 0.32 : 0.65,
      roughness: 0.06,
      metalness: isPanoramic ? 0.08 : 0.85,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 1.85,
      roughness: 0.14,
    });
    const fireRedMat = new THREE.MeshStandardMaterial({
      color: 0xffd6d6,
      emissive: 0xef4444,
      emissiveIntensity: 2.0,
      roughness: 0.18,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ledTex ?? null,
      emissive: new THREE.Color(accentHex),
      emissiveMap: ledTex ?? null,
      emissiveIntensity: 0.95,
      roughness: 0.14,
    });

    // 7. Actuating Front Doors (nested at floorBaseY)
    const doors = buildActuatingElevatorDoors({
      doorMode,
      leafStyle,
      clearW: doorClearW,
      clearH: doorClearH,
      doorZ: frontZ + 0.032,
      panelMat: leafStyle === 3 ? darkSteelMat : cabWallMat,
      trimMat: accentMetalMat,
      glassMat,
    });
    const activeLeaves: DoorLeafController[] = [...doors.leaves];
    applyElevatorDoorOpen(activeLeaves, doorOpen);

    // 8. Interior Car Operating Panel (COP) Console mounted on Front Return Wall (left of portal so visible even with right cutaway!)
    const cop = buildElevatorCopParts({
      floorCount: 10,
      buttonShape: theme === 1 ? 2 : theme === 3 ? 1 : 0,
      panelWidthM: 0.24,
      panelHeightM: 1.02,
    });
    const copX = -(doorClearW * 0.5 + (W * 0.5 - doorClearW * 0.5) * 0.5);
    const copY = floorBaseY + 1.18;
    const copZ = frontZ - wallThick * 0.5 - 0.012;
    // Rotate 180° around Y so COP buttons face inward toward cabin passengers (-Z)!
    for (const cg of [
      cop.faceplateSteelGeo,
      cop.darkBezelBrailleGeo,
      cop.buttonCapGeo,
      cop.haloGlowGeo,
      cop.fireRedJewelGeo,
      cop.displayPlaneGeo,
    ]) {
      cg.rotateY(Math.PI);
      cg.translate(copX, copY, copZ);
    }

    // 9. Optional Structural Steel Car Sling, T-Rails, Traction Sheave & Counterweight
    const hoist = showHoistway
      ? buildSlingAndHoistwayParts({
          cabWidthM: W + wallThick * 2,
          cabDepthM: D + wallThick * 2,
          cabHeightM: floorBaseY + H,
          railHeightM: floorBaseY + H + 0.92, // ~3.34m total height so entire sheave & sling frame inside viewport!
          sheaveRadiusM: 0.26,
          ropeCount: theme === 2 ? 7 : 5,
        })
      : null;

    const ensure = (arr: THREE.BufferGeometry[]) =>
      arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.004, 0.004, 0.004);

    const cabShellGeo = ensure(cabShellParts);
    const cabTrimGeo = ensure(cabTrimParts);
    const cabGlassGeo = cabGlassParts.length > 0 ? mergeStaticGeometries(cabGlassParts) : null;
    const ceilingGlowGeo = ensure(ceilingGlowParts);

    disposables.push(
      finishFloorGeo,
      transomDisplayGeo,
      cabShellGeo,
      cabTrimGeo,
      ceilingGlowGeo,
      doors.doorHeaderTrackGeo,
      ...doors.leafDisposables,
      cop.faceplateSteelGeo,
      cop.darkBezelBrailleGeo,
      cop.buttonCapGeo,
      cop.haloGlowGeo,
      cop.fireRedJewelGeo,
      cop.displayPlaneGeo,
      cabWallMat,
      darkSteelMat,
      railSteelMat,
      accentMetalMat,
      floorMat,
      glassMat,
      glowMat,
      fireRedMat,
      ledMat,
    );
    if (cabGlassGeo) disposables.push(cabGlassGeo);
    if (hoist) {
      disposables.push(
        hoist.carSlingSteelGeo,
        hoist.guideRailsGeo,
        hoist.sheaveWheelGeo,
        hoist.hoistRopesGeo,
        hoist.counterweightGeo,
      );
    }

    const root = new THREE.Group();
    root.name = 'elevator_hoistway_v2_root';

    const cabTier = new THREE.Group();
    cabTier.name = 'elevator_cab_enclosure';
    const mShell = new THREE.Mesh(cabShellGeo, cabWallMat);
    const mTrim = new THREE.Mesh(cabTrimGeo, darkSteelMat);
    const mFloor = new THREE.Mesh(finishFloorGeo, floorMat);
    mShell.castShadow = true;
    mShell.receiveShadow = true;
    mTrim.castShadow = true;
    mFloor.receiveShadow = true;
    cabTier.add(
      mShell,
      mTrim,
      mFloor,
      new THREE.Mesh(ceilingGlowGeo, glowMat),
      new THREE.Mesh(transomDisplayGeo, ledMat),
    );
    if (cabGlassGeo) {
      cabTier.add(new THREE.Mesh(cabGlassGeo, glassMat));
    }

    const doorsTier = new THREE.Group();
    doorsTier.name = 'elevator_actuating_doors';
    doorsTier.position.y = floorBaseY;
    doorsTier.add(new THREE.Mesh(doors.doorHeaderTrackGeo, darkSteelMat));
    activeLeaves.forEach((lf) => doorsTier.add(lf.group));

    const copTier = new THREE.Group();
    copTier.name = 'elevator_cop_interior';
    copTier.add(
      new THREE.Mesh(cop.faceplateSteelGeo, accentMetalMat),
      new THREE.Mesh(cop.darkBezelBrailleGeo, darkSteelMat),
      new THREE.Mesh(cop.buttonCapGeo, cabWallMat),
      new THREE.Mesh(cop.haloGlowGeo, glowMat),
      new THREE.Mesh(cop.fireRedJewelGeo, fireRedMat),
      new THREE.Mesh(cop.displayPlaneGeo, ledMat),
    );

    const slingTier = new THREE.Group();
    slingTier.name = 'elevator_sling_hoistway';
    const sheaveSpinTier = new THREE.Group();
    sheaveSpinTier.name = 'elevator_traction_sheave_spin';

    let baseSheaveY = 3.5;
    if (hoist) {
      const mSling = new THREE.Mesh(hoist.carSlingSteelGeo, darkSteelMat);
      const mRails = new THREE.Mesh(hoist.guideRailsGeo, railSteelMat);
      const mCwt = new THREE.Mesh(hoist.counterweightGeo, darkSteelMat);
      mSling.castShadow = true;
      mRails.castShadow = true;
      mCwt.castShadow = true;
      slingTier.add(
        mSling,
        mRails,
        new THREE.Mesh(hoist.hoistRopesGeo, railSteelMat),
        mCwt,
      );

      sheaveSpinTier.position.copy(hoist.sheaveCenter);
      baseSheaveY = hoist.sheaveCenter.y;
      const mSheave = new THREE.Mesh(hoist.sheaveWheelGeo, accentMetalMat);
      mSheave.castShadow = true;
      sheaveSpinTier.add(mSheave);
    }

    root.add(cabTier, doorsTier, copTier, slingTier, sheaveSpinTier);

    const vrmAnchors: VrmAnchor[] = [
      {
        id: 'cab_operator_sit_bone',
        role: 'sit_bone',
        occupant: 'pilot',
        position: [-0.28, floorBaseY + 0.88, -0.10],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'cab_passenger_1',
        role: 'passenger_sit_bone',
        occupant: 'passenger_1',
        position: [0.32, floorBaseY + 0.88, -0.22],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'cop_pushbutton_grip_r',
        role: 'hand_grip_r',
        occupant: 'pilot',
        position: [copX + 0.04, floorBaseY + 1.12, copZ - 0.06],
        rotationEuler: [0, Math.PI, 0],
      },
      {
        id: 'transom_display_look',
        role: 'look_target',
        position: [0, floorBaseY + doorClearH + 0.14, frontZ],
        rotationEuler: [0, 0, 0],
      },
    ];

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: showHoistway,
      update(_dt, elapsed, explodeM) {
        applyElevatorDoorOpen(activeLeaves, doorOpen);
        doorsTier.position.z = explodeM * 0.65;
        copTier.position.z = -explodeM * 0.35;
        slingTier.position.z = -explodeM * 0.72;
        if (hoist) {
          sheaveSpinTier.position.y = baseSheaveY + explodeM * 0.55;
          sheaveSpinTier.position.z = hoist.sheaveCenter.z - explodeM * 0.72;
          sheaveSpinTier.rotation.x = Math.sin(elapsed * 0.8) * 1.4;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const w = THREE.MathUtils.clamp(recipe.geometryParams.cabWidthM ?? 1.65, 1.4, 2.05);
    const d = THREE.MathUtils.clamp(recipe.geometryParams.cabDepthM ?? 1.50, 1.3, 1.85);
    return `
  const floor = new THREE.Mesh(new THREE.BoxGeometry(${w.toFixed(2)}, 0.1, ${d.toFixed(2)}), secondaryMat);
  floor.position.y = 0.15;
  root.add(floor);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(${w.toFixed(2)}, 2.25, 0.06), primaryMat);
  cab.position.set(0, 1.32, ${(-d * 0.5).toFixed(2)});
  root.add(cab);
  for (const sgn of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.8, 0.1), accentMat);
    rail.position.set(sgn * ${(w * 0.5 + 0.14).toFixed(2)}, 1.9, 0);
    root.add(rail);
  }`;
  },
};
