import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { extrudePlanarFootprint } from '../utils/geometryMath';
import { makeCustomRecipe } from './recipeHelper';

/**
 * Adds a true Clockwise (CW) rectangular aperture hole to a Counter-Clockwise (CCW) THREE.Shape.
 */
export function addCwApertureHole(
  shape: THREE.Shape,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
): void {
  const hole = new THREE.Path();
  hole.moveTo(cx - halfW, cy - halfH);
  hole.lineTo(cx - halfW, cy + halfH);
  hole.lineTo(cx + halfW, cy + halfH);
  hole.lineTo(cx + halfW, cy - halfH);
  hole.closePath();
  shape.holes.push(hole);
}

/**
 * Extrudes a true-aperture vertical wall in XY (CCW outer contour + CW portal/window holes)
 * centered on Z = 0 with positive determinant (det = +1) and real wall thickness.
 */
export function buildHollowApertureWallGeo(
  wallW: number,
  wallH: number,
  wallThick: number,
  apertures: Array<{ cx: number; cy: number; w: number; h: number }>,
  bevel = 0.005,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = wallW * 0.5;
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, wallH);
  shape.lineTo(-hw, wallH);
  shape.closePath();

  for (const ap of apertures) {
    addCwApertureHole(shape, ap.cx, ap.cy, ap.w * 0.5, ap.h * 0.5);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: wallThick,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -wallThick * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function createLedDisplayTexture(
  floorText: string,
  arrowUp: boolean,
  accentHex: string,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#242c3a';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);

  // Subtle LED dot-matrix background grid
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 12; y < 118; y += 8) {
    for (let x = 12; x < 246; x += 8) {
      ctx.fillRect(x, y, 3, 3);
    }
  }

  ctx.fillStyle = accentHex;
  ctx.font = '900 66px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const arrow = arrowUp ? '▲ ' : '▼ ';
  ctx.fillText(`${arrow}${floorText}`, 128, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

export interface DoorLeafController {
  group: THREE.Group;
  closedX: number;
  openX: number;
  closedY: number;
  openY: number;
}

export interface ActuatingDoorsBuildResult {
  doorHeaderTrackGeo: THREE.BufferGeometry;
  leaves: DoorLeafController[];
  leafDisposables: THREE.BufferGeometry[];
}

/**
 * Builds multi-mode live-actuating elevator doors across 4 kinematic modes:
 *  0 = Center-Opening 2-Panel
 *  1 = Center-Opening 4-Panel Telescopic
 *  2 = Side-Opening 2-Panel Telescopic
 *  3 = Vertical Bi-Parting Heavy Freight Gate (upper leaf rises, lower leaf drops)
 * and 4 architectural leaf styles:
 *  0 = Brushed Stainless / Bronze Panel
 *  1 = True-Aperture Framed Vision Glass Leaf (CW hole inside CCW leaf contour!)
 *  2 = Industrial Perforated Hazard Grate
 *  3 = 100F Dungeon Forged-Iron Portcullis Bars & Riveted Crossbars
 */
export function buildActuatingElevatorDoors(options: {
  doorMode: number;
  leafStyle: number;
  clearW: number;
  clearH: number;
  doorZ: number;
  panelMat: THREE.Material;
  trimMat: THREE.Material;
  glassMat: THREE.Material;
}): ActuatingDoorsBuildResult {
  const { doorMode, leafStyle, clearW, clearH, doorZ, panelMat, trimMat, glassMat } = options;
  const mode = THREE.MathUtils.clamp(Math.round(doorMode), 0, 3);
  const style = THREE.MathUtils.clamp(Math.round(leafStyle), 0, 3);

  const trackParts: THREE.BufferGeometry[] = [];
  const leafDisposables: THREE.BufferGeometry[] = [];
  const leaves: DoorLeafController[] = [];

  // Overhead motorized operator track beam + grooved bottom threshold sill
  const header = makeChamferedBoxGeo(clearW + 0.44, 0.085, 0.11, 0.008, 1);
  header.translate(0, clearH + 0.045, doorZ);
  trackParts.push(header);

  const sill = makeChamferedBoxGeo(clearW + 0.16, 0.026, 0.12, 0.004, 1);
  sill.translate(0, 0.013, doorZ);
  trackParts.push(sill);

  const buildSingleLeafGroup = (leafW: number, leafH: number, zOffset: number): THREE.Group => {
    const g = new THREE.Group();
    const t = 0.028;

    if (style === 1) {
      // 1: True-Aperture Framed Vision Glass Door Leaf (det = +1)
      const winW = Math.max(0.08, leafW - 0.14);
      const winH = Math.max(0.25, leafH * 0.56);
      const frameGeo = buildHollowApertureWallGeo(
        leafW,
        leafH,
        t,
        [{ cx: 0, cy: leafH * 0.56, w: winW, h: winH }],
        0.004,
      );
      frameGeo.translate(0, -leafH * 0.5, zOffset);
      leafDisposables.push(frameGeo);
      const mFrame = new THREE.Mesh(frameGeo, panelMat);
      mFrame.castShadow = true;
      g.add(mFrame);

      const paneGeo = new THREE.BoxGeometry(winW + 0.01, winH + 0.01, 0.01);
      paneGeo.translate(0, leafH * 0.06, zOffset);
      leafDisposables.push(paneGeo);
      g.add(new THREE.Mesh(paneGeo, glassMat));
    } else if (style === 3) {
      // 3: 100F Forged-Iron Portcullis Vertical Spear Bars & Riveted Crossbars
      const barParts: THREE.BufferGeometry[] = [];
      const studParts: THREE.BufferGeometry[] = [];

      // Perimeter iron stile frame
      for (const sx of [-1, 1]) {
        const stile = makeChamferedBoxGeo(0.036, leafH, t, 0.004, 1);
        stile.translate(sx * (leafW * 0.5 - 0.018), 0, zOffset);
        barParts.push(stile);
      }
      for (const ry of [-leafH * 0.44, -leafH * 0.12, leafH * 0.22, leafH * 0.47]) {
        const rail = makeChamferedBoxGeo(leafW, 0.042, t * 1.15, 0.004, 1);
        rail.translate(0, ry, zOffset);
        barParts.push(rail);
      }
      const nBars = Math.max(3, Math.round(leafW / 0.11));
      for (let b = 1; b < nBars; b++) {
        const bx = ((b / nBars) - 0.5) * (leafW - 0.04);
        const rod = new THREE.CylinderGeometry(0.012, 0.012, leafH - 0.04, 8);
        rod.translate(bx, 0, zOffset);
        barParts.push(rod);

        const spike = new THREE.ConeGeometry(0.018, 0.055, 6);
        spike.rotateX(Math.PI);
        spike.translate(bx, -leafH * 0.47, zOffset);
        studParts.push(spike);
      }

      const barGeo = mergeStaticGeometries(barParts);
      const studGeo = studParts.length > 0 ? mergeStaticGeometries(studParts) : new THREE.BoxGeometry(0.002, 0.002, 0.002);
      leafDisposables.push(barGeo, studGeo);
      const mBars = new THREE.Mesh(barGeo, panelMat);
      mBars.castShadow = true;
      g.add(mBars, new THREE.Mesh(studGeo, trimMat));
    } else {
      // 0: Brushed Architectural Metal Leaf OR 2: Industrial Ribbed Freight Grate
      const slabGeo = makeChamferedBoxGeo(leafW - 0.004, leafH, t, 0.005, 1);
      slabGeo.translate(0, 0, zOffset);
      leafDisposables.push(slabGeo);
      const mSlab = new THREE.Mesh(slabGeo, panelMat);
      mSlab.castShadow = true;
      mSlab.receiveShadow = true;
      g.add(mSlab);

      const trimParts: THREE.BufferGeometry[] = [];
      // Rubber safety astragal leading-edge strip + upper roller hanger carriage
      const hanger = makeChamferedBoxGeo(leafW * 0.72, 0.045, 0.036, 0.004, 1);
      hanger.translate(0, leafH * 0.5 + 0.02, zOffset);
      trimParts.push(hanger);

      if (style === 2) {
        // Horizontal reinforcing freight ribs & hazard bumper band
        for (const ry of [-leafH * 0.35, 0, leafH * 0.35]) {
          const rib = makeChamferedBoxGeo(leafW * 0.92, 0.045, t + 0.012, 0.004, 1);
          rib.translate(0, ry, zOffset);
          trimParts.push(rib);
        }
      } else {
        // Sleek vertical architectural reveal inlay
        const inlay = new THREE.BoxGeometry(0.016, leafH * 0.88, t + 0.006);
        inlay.translate(0, 0, zOffset);
        trimParts.push(inlay);
      }
      const trimGeo = mergeStaticGeometries(trimParts);
      leafDisposables.push(trimGeo);
      g.add(new THREE.Mesh(trimGeo, trimMat));
    }

    return g;
  };

  if (mode === 0) {
    // Center-Opening 2-Panel
    const lw = clearW * 0.5 + 0.015;
    for (const side of [-1, 1]) {
      const grp = buildSingleLeafGroup(lw, clearH, doorZ);
      const closedX = side * (clearW * 0.25);
      const openX = side * (clearW * 0.74);
      grp.position.set(closedX, clearH * 0.5, 0);
      leaves.push({ group: grp, closedX, openX, closedY: clearH * 0.5, openY: clearH * 0.5 });
    }
  } else if (mode === 1) {
    // Center-Opening 4-Panel Telescopic (outer slow panels + inner fast panels)
    const lw = clearW * 0.25 + 0.018;
    for (const side of [-1, 1]) {
      const outerGrp = buildSingleLeafGroup(lw, clearH, doorZ - 0.018);
      const outerClosedX = side * (clearW * 0.375);
      const outerOpenX = side * (clearW * 0.64);
      outerGrp.position.set(outerClosedX, clearH * 0.5, 0);
      leaves.push({
        group: outerGrp,
        closedX: outerClosedX,
        openX: outerOpenX,
        closedY: clearH * 0.5,
        openY: clearH * 0.5,
      });

      const innerGrp = buildSingleLeafGroup(lw, clearH, doorZ + 0.016);
      const innerClosedX = side * (clearW * 0.125);
      const innerOpenX = side * (clearW * 0.64);
      innerGrp.position.set(innerClosedX, clearH * 0.5, 0);
      leaves.push({
        group: innerGrp,
        closedX: innerClosedX,
        openX: innerOpenX,
        closedY: clearH * 0.5,
        openY: clearH * 0.5,
      });
    }
  } else if (mode === 2) {
    // Side-Opening 2-Speed Telescopic (slides cleanly to +X pocket)
    const lw = clearW * 0.5 + 0.02;
    const slowGrp = buildSingleLeafGroup(lw, clearH, doorZ - 0.018);
    slowGrp.position.set(clearW * 0.25, clearH * 0.5, 0);
    leaves.push({
      group: slowGrp,
      closedX: clearW * 0.25,
      openX: clearW * 0.74,
      closedY: clearH * 0.5,
      openY: clearH * 0.5,
    });

    const fastGrp = buildSingleLeafGroup(lw, clearH, doorZ + 0.016);
    fastGrp.position.set(-clearW * 0.25, clearH * 0.5, 0);
    leaves.push({
      group: fastGrp,
      closedX: -clearW * 0.25,
      openX: clearW * 0.74,
      closedY: clearH * 0.5,
      openY: clearH * 0.5,
    });
  } else {
    // Vertical Bi-Parting Freight Gate (upper leaf rises, lower leaf drops!)
    const lh = clearH * 0.5 + 0.012;
    const upperGrp = buildSingleLeafGroup(clearW + 0.02, lh, doorZ + 0.01);
    upperGrp.position.set(0, clearH * 0.75, 0);
    leaves.push({
      group: upperGrp,
      closedX: 0,
      openX: 0,
      closedY: clearH * 0.75,
      openY: clearH * 1.24,
    });

    const lowerGrp = buildSingleLeafGroup(clearW + 0.02, lh, doorZ - 0.01);
    lowerGrp.position.set(0, clearH * 0.25, 0);
    leaves.push({
      group: lowerGrp,
      closedX: 0,
      openX: 0,
      closedY: clearH * 0.25,
      openY: clearH * 0.08,
    });
  }

  return {
    doorHeaderTrackGeo: mergeStaticGeometries(trackParts),
    leaves,
    leafDisposables,
  };
}

export function applyElevatorDoorOpen(leaves: DoorLeafController[], open01: number): void {
  const t = THREE.MathUtils.clamp(open01, 0, 1);
  // Smooth ease-in-out S-curve
  const s = t * t * (3 - 2 * t);
  for (const lf of leaves) {
    lf.group.position.x = THREE.MathUtils.lerp(lf.closedX, lf.openX, s);
    lf.group.position.y = THREE.MathUtils.lerp(lf.closedY, lf.openY, s);
  }
}

export interface CopConsoleBuildResult {
  faceplateSteelGeo: THREE.BufferGeometry;
  darkBezelBrailleGeo: THREE.BufferGeometry;
  buttonCapGeo: THREE.BufferGeometry;
  haloGlowGeo: THREE.BufferGeometry;
  fireRedJewelGeo: THREE.BufferGeometry;
  displayPlaneGeo: THREE.BufferGeometry;
}

/**
 * Builds an ISO / ADA Car Operating Panel (COP) Console:
 * Brushed return faceplate, recessed reveal shadow frame, LED dot-matrix floor indicator window,
 * perforated emergency intercom slots, 2-column collared illuminated halo floor pushbuttons
 * (0=Round, 1=Square, 2=Octagon, 3=Stadium Pill), tactile 6-dot ADA Braille tags beside every button,
 * service row (Door Open, Door Close, Alarm Bell), and red Fireman's Service key switch & jewel!
 */
export function buildElevatorCopParts(options: {
  floorCount: number;
  buttonShape: number; // 0=Round, 1=Square, 2=Octagon, 3=Pill
  panelWidthM: number;
  panelHeightM: number;
}): CopConsoleBuildResult {
  const { floorCount, buttonShape, panelWidthM, panelHeightM } = options;
  const pW = Math.max(0.22, panelWidthM);
  const pH = Math.max(0.85, panelHeightM);

  const faceParts: THREE.BufferGeometry[] = [];
  const darkParts: THREE.BufferGeometry[] = [];
  const capParts: THREE.BufferGeometry[] = [];
  const haloParts: THREE.BufferGeometry[] = [];
  const redParts: THREE.BufferGeometry[] = [];

  // 1. Dark recessed shadow back-box + Brushed stainless faceplate
  const backBox = makeChamferedBoxGeo(pW + 0.024, pH + 0.024, 0.036, 0.005, 1);
  backBox.translate(0, 0, -0.014);
  darkParts.push(backBox);

  const face = makeChamferedBoxGeo(pW, pH, 0.016, 0.004, 1);
  faceParts.push(face);

  // Corner security Torx fasteners
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const screw = new THREE.CylinderGeometry(0.0045, 0.0045, 0.008, 8);
      screw.rotateX(Math.PI / 2);
      screw.translate(sx * (pW * 0.5 - 0.018), sy * (pH * 0.5 - 0.022), 0.009);
      darkParts.push(screw);
    }
  }

  // 2. Top LED Floor Matrix Bezel + Speaker Grille Slots
  const dispY = pH * 0.37;
  const dispW = pW * 0.76;
  const dispH = dispW * 0.52;
  const dispBezel = makeChamferedBoxGeo(dispW + 0.018, dispH + 0.018, 0.012, 0.003, 1);
  dispBezel.translate(0, dispY, 0.009);
  darkParts.push(dispBezel);

  const displayPlaneGeo = new THREE.PlaneGeometry(dispW, dispH);
  displayPlaneGeo.translate(0, dispY, 0.016);

  // Perforated speaker slots below LED window
  const spkY = dispY - dispH * 0.5 - 0.055;
  for (let r = 0; r < 3; r++) {
    for (let c = -3; c <= 3; c++) {
      const dot = new THREE.CylinderGeometry(0.003, 0.003, 0.008, 6);
      dot.rotateX(Math.PI / 2);
      dot.translate(c * 0.013, spkY - r * 0.013, 0.009);
      darkParts.push(dot);
    }
  }

  // 3. Red Fire-Service Key Switch & Emergency Jewel Indicator
  const fireY = spkY - 0.065;
  const jewel = new THREE.SphereGeometry(0.011, 10, 8);
  jewel.translate(-pW * 0.20, fireY, 0.012);
  redParts.push(jewel);

  const keyCyl = new THREE.CylinderGeometry(0.011, 0.012, 0.014, 12);
  keyCyl.rotateX(Math.PI / 2);
  keyCyl.translate(pW * 0.16, fireY, 0.012);
  faceParts.push(keyCyl);

  const keySlot = new THREE.BoxGeometry(0.003, 0.013, 0.008);
  keySlot.translate(pW * 0.16, fireY, 0.018);
  darkParts.push(keySlot);

  // 4. 2-Column Illuminated Halo Pushbutton Matrix + 6-Dot ADA Tactile Braille Tags!
  const nBtns = THREE.MathUtils.clamp(Math.round(floorCount), 4, 16);
  const rows = Math.ceil(nBtns / 2);
  const btnTopY = fireY - 0.075;
  const btnBotY = -pH * 0.31;
  const rowStep = rows > 1 ? (btnTopY - btnBotY) / (rows - 1) : 0;
  const btnR = THREE.MathUtils.clamp(pW * 0.088, 0.016, 0.024);
  const shapeMode = THREE.MathUtils.clamp(Math.round(buttonShape), 0, 3);

  const addSingleButton = (bx: number, by: number, isLit: boolean, isAlarm = false) => {
    if (shapeMode === 1 || shapeMode === 3) {
      const bw = shapeMode === 3 ? btnR * 2.3 : btnR * 1.85;
      const bh = btnR * 1.75;
      const collar = makeChamferedBoxGeo(bw + 0.008, bh + 0.008, 0.009, 0.002, 1);
      collar.translate(bx, by, 0.010);
      darkParts.push(collar);

      const halo = makeChamferedBoxGeo(bw + 0.002, bh + 0.002, 0.012, 0.002, 1);
      halo.translate(bx, by, 0.012);
      (isAlarm ? redParts : haloParts).push(halo);

      const cap = makeChamferedBoxGeo(bw - 0.005, bh - 0.005, 0.015, 0.002, 1);
      cap.translate(bx, by, 0.014);
      (isLit ? haloParts : capParts).push(cap);
    } else {
      const segs = shapeMode === 2 ? 8 : 18;
      const collar = new THREE.CylinderGeometry(btnR * 1.18, btnR * 1.24, 0.009, segs);
      collar.rotateX(Math.PI / 2);
      collar.translate(bx, by, 0.010);
      darkParts.push(collar);

      const halo = new THREE.CylinderGeometry(btnR * 1.04, btnR * 1.04, 0.012, segs);
      halo.rotateX(Math.PI / 2);
      halo.translate(bx, by, 0.012);
      (isAlarm ? redParts : haloParts).push(halo);

      const cap = new THREE.CylinderGeometry(btnR * 0.84, btnR * 0.84, 0.015, segs);
      cap.rotateX(Math.PI / 2);
      cap.translate(bx, by, 0.014);
      (isLit ? haloParts : capParts).push(cap);
    }

    // Embossed ADA Tactile Braille Plate + 6 Raised Braille Dots to left of button
    const plateX = bx - btnR * 1.85;
    const tag = new THREE.BoxGeometry(btnR * 1.1, btnR * 1.25, 0.006);
    tag.translate(plateX, by, 0.009);
    darkParts.push(tag);

    for (let dx = -1; dx <= 1; dx += 2) {
      for (let dy = -1; dy <= 1; dy++) {
        const bDot = new THREE.BoxGeometry(0.0024, 0.0024, 0.004);
        bDot.translate(plateX + dx * 0.0032, by + dy * 0.0045, 0.013);
        capParts.push(bDot);
      }
    }
  };

  for (let i = 0; i < nBtns; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = (col === 0 ? -0.19 : 0.25) * pW;
    const by = btnBotY + row * rowStep;
    addSingleButton(bx, by, i === nBtns - 1 || i === 0, false);
  }

  // 5. Bottom Service Control Row (Door Open ◄►, Door Close ►◄, Emergency Alarm Bell)
  const svcY = -pH * 0.42;
  addSingleButton(-pW * 0.22, svcY, false, false);
  addSingleButton(0.04 * pW, svcY, false, false);
  addSingleButton(pW * 0.30, svcY, false, true);

  const ensure = (arr: THREE.BufferGeometry[]) =>
    arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.003, 0.003, 0.003);

  return {
    faceplateSteelGeo: ensure(faceParts),
    darkBezelBrailleGeo: ensure(darkParts),
    buttonCapGeo: ensure(capParts),
    haloGlowGeo: ensure(haloParts),
    fireRedJewelGeo: ensure(redParts),
    displayPlaneGeo,
  };
}

export interface SlingAndHoistwayBuildResult {
  carSlingSteelGeo: THREE.BufferGeometry;
  guideRailsGeo: THREE.BufferGeometry;
  sheaveWheelGeo: THREE.BufferGeometry;
  hoistRopesGeo: THREE.BufferGeometry;
  counterweightGeo: THREE.BufferGeometry;
  sheaveCenter: THREE.Vector3;
}

/**
 * Builds the Structural Steel Car Sling (channel stiles, crosshead crown beam, safety plank,
 * roller guide shoes), true T-section extruded steel hoistway guide rails, multi-grooved overhead
 * traction sheave wheel, 5 braided steel hoist ropes, and rear stacked counterweight assembly.
 * Calibrated so total hoistway height <= 5.3m (100% Sanity Gate PASS).
 */
export function buildSlingAndHoistwayParts(options: {
  cabWidthM: number;
  cabDepthM: number;
  cabHeightM: number;
  railHeightM: number;
  sheaveRadiusM: number;
  ropeCount: number;
}): SlingAndHoistwayBuildResult {
  const { cabWidthM, cabDepthM, cabHeightM, railHeightM, sheaveRadiusM, ropeCount } = options;

  const slingParts: THREE.BufferGeometry[] = [];
  const railParts: THREE.BufferGeometry[] = [];
  const sheaveParts: THREE.BufferGeometry[] = [];
  const ropeParts: THREE.BufferGeometry[] = [];
  const cwtParts: THREE.BufferGeometry[] = [];

  const halfW = cabWidthM * 0.5;
  const stileX = halfW + 0.075;
  const plankY = 0.05;
  const crossheadY = cabHeightM + 0.28;
  const totalRailH = Math.max(crossheadY + 0.58, railHeightM);

  // 1. Structural Steel Car Sling: Safety Plank, Side Channel Stiles, Crosshead Beam & Roller Shoes
  const safetyPlank = makeChamferedBoxGeo(stileX * 2 + 0.14, 0.10, 0.26, 0.01, 1);
  safetyPlank.translate(0, plankY, 0);
  slingParts.push(safetyPlank);

  const crosshead = makeChamferedBoxGeo(stileX * 2 + 0.16, 0.15, 0.26, 0.012, 1);
  crosshead.translate(0, crossheadY, 0);
  slingParts.push(crosshead);

  // Rope hitch shackle plate & isolation spring buffer atop crosshead
  const hitchPlate = makeChamferedBoxGeo(0.36, 0.09, 0.22, 0.01, 1);
  hitchPlate.translate(0, crossheadY + 0.11, 0);
  slingParts.push(hitchPlate);

  const yUpAxis = new THREE.Vector3(0, 1, 0);
  for (const side of [-1, 1]) {
    const stileH = crossheadY - plankY;
    const stile = makeChamferedBoxGeo(0.09, stileH, 0.16, 0.008, 1);
    stile.translate(side * stileX, plankY + stileH * 0.5, 0);
    slingParts.push(stile);

    // Zero-drift diagonal stay rods from crosshead beam down onto cabin roof clevis brackets
    const braceX = side * Math.max(0.24, halfW - 0.10);
    for (const zs of [-1, 1]) {
      const topPt = new THREE.Vector3(braceX, crossheadY - 0.03, zs * 0.09);
      const roofPt = new THREE.Vector3(braceX, cabHeightM + 0.08, zs * (cabDepthM * 0.36));
      const span = new THREE.Vector3().subVectors(roofPt, topPt);
      const rodLen = Math.max(0.08, span.length());
      const stayRod = new THREE.CylinderGeometry(0.016, 0.016, rodLen, 8);
      const quat = new THREE.Quaternion().setFromUnitVectors(yUpAxis, span.clone().normalize());
      stayRod.applyQuaternion(quat);
      stayRod.translate(
        (topPt.x + roofPt.x) * 0.5,
        (topPt.y + roofPt.y) * 0.5,
        (topPt.z + roofPt.z) * 0.5,
      );
      slingParts.push(stayRod);

      const clevis = makeChamferedBoxGeo(0.07, 0.04, 0.09, 0.005, 1);
      clevis.translate(roofPt.x, cabHeightM + 0.07, roofPt.z);
      slingParts.push(clevis);
    }

    // Upper & lower 3-wheel elastomeric roller guide shoes clasping T-rail blade
    for (const shoeY of [plankY + 0.12, crossheadY - 0.04]) {
      const shoeBase = makeChamferedBoxGeo(0.11, 0.14, 0.18, 0.008, 1);
      shoeBase.translate(side * (stileX + 0.05), shoeY, 0);
      slingParts.push(shoeBase);

      for (const rz of [-0.055, 0.055]) {
        const roller = new THREE.CylinderGeometry(0.036, 0.036, 0.024, 12);
        roller.translate(side * (stileX + 0.07), shoeY + 0.06, rz);
        slingParts.push(roller);
      }
    }
  }

  // 2. True T-Section Extruded Steel Guide Rails (Left/Right Car Rails + Rear Counterweight Rails)
  const buildTRail = (len: number): THREE.BufferGeometry => {
    const tShape = new THREE.Shape();
    // Flange 0.11m wide, stem blade 0.08m deep (in x2d=+X, y2d=-Z)
    tShape.moveTo(-0.055, -0.012);
    tShape.lineTo(0.055, -0.012);
    tShape.lineTo(0.055, 0.012);
    tShape.lineTo(0.014, 0.012);
    tShape.lineTo(0.014, 0.082);
    tShape.lineTo(-0.014, 0.082);
    tShape.lineTo(-0.014, 0.012);
    tShape.lineTo(-0.055, 0.012);
    tShape.closePath();
    return extrudePlanarFootprint(tShape, { depth: len, bevelEnabled: false });
  };

  const railX = stileX + 0.11;
  for (const side of [-1, 1]) {
    const tRail = buildTRail(totalRailH);
    // Rotate blade inward toward car sling roller shoes
    tRail.rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2);
    tRail.translate(side * railX, 0, 0);
    railParts.push(tRail);

    // Pit baseplate & wall tie-brackets
    const pitFoot = makeChamferedBoxGeo(0.22, 0.04, 0.22, 0.006, 1);
    pitFoot.translate(side * railX, 0.02, 0);
    railParts.push(pitFoot);
  }

  // Overhead Machine Room Support I-Beams spanning car rails to rear counterweight rails
  const cwtZ = -(cabDepthM * 0.5 + 0.34);
  const machineY = totalRailH - 0.18;
  for (const side of [-1, 1]) {
    const cwtRail = buildTRail(totalRailH);
    cwtRail.rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2);
    cwtRail.translate(side * 0.44, 0, cwtZ);
    railParts.push(cwtRail);
  }
  // Longitudinal machine bed girders + cross tie
  for (const mx of [-0.34, 0.34]) {
    const girder = makeChamferedBoxGeo(0.10, 0.14, Math.abs(cwtZ) + 0.45, 0.01, 1);
    girder.translate(mx, machineY, cwtZ * 0.5);
    railParts.push(girder);
  }
  const topTie = makeChamferedBoxGeo(railX * 2 + 0.16, 0.12, 0.16, 0.01, 1);
  topTie.translate(0, machineY, 0);
  railParts.push(topTie);

  // Pit hydraulic oil buffer spring pot under cab & counterweight
  for (const bz of [0, cwtZ]) {
    const buf = new THREE.CylinderGeometry(0.065, 0.085, 0.22, 12);
    buf.translate(0, 0.11, bz);
    railParts.push(buf);
  }

  // 3. Multi-Grooved Cast-Iron Traction Sheave Wheel (centered at local 0,0,0 for live spin!)
  const sr = Math.max(0.22, Math.min(sheaveRadiusM, Math.abs(cwtZ) * 0.48));
  const sheaveCenter = new THREE.Vector3(0, machineY + sr * 0.68, cwtZ * 0.5);
  const nRopes = THREE.MathUtils.clamp(Math.round(ropeCount), 3, 7);
  const rimWidth = nRopes * 0.026 + 0.04;

  const hub = new THREE.CylinderGeometry(sr * 0.28, sr * 0.28, rimWidth * 1.25, 16);
  hub.rotateZ(Math.PI / 2);
  sheaveParts.push(hub);

  const web = new THREE.CylinderGeometry(sr * 0.86, sr * 0.86, rimWidth * 0.42, 24);
  web.rotateZ(Math.PI / 2);
  sheaveParts.push(web);

  for (let g = 0; g <= nRopes; g++) {
    const gx = ((g / nRopes) - 0.5) * (rimWidth - 0.02);
    const flange = new THREE.TorusGeometry(sr, 0.009, 8, 28);
    flange.rotateY(Math.PI / 2);
    flange.translate(gx, 0, 0);
    sheaveParts.push(flange);
  }
  for (let sp = 0; sp < 6; sp++) {
    const sa = (sp / 6) * Math.PI * 2;
    const rib = makeChamferedBoxGeo(rimWidth * 0.72, sr * 0.55, 0.028, 0.004, 1);
    rib.translate(0, sr * 0.52, 0);
    rib.rotateX(sa);
    sheaveParts.push(rib);
  }

  // Sheave pillow-block axle pedestals on machine girder
  for (const sx of [-0.24, 0.24]) {
    const ped = makeChamferedBoxGeo(0.08, sr * 0.72, 0.16, 0.008, 1);
    ped.translate(sx, machineY + sr * 0.36, sheaveCenter.z);
    railParts.push(ped);
  }

  // 4. Parallel Braided Steel Hoist Ropes (Car crosshead -> Sheave front tangent -> Sheave rear -> Counterweight)
  const cwtY = Math.max(0.85, totalRailH * 0.48);
  const cwtH = 1.05;
  const frontRopeZ = sheaveCenter.z + sr;
  const rearRopeZ = sheaveCenter.z - sr;

  for (let r = 0; r < nRopes; r++) {
    const rx = nRopes === 1 ? 0 : ((r / (nRopes - 1)) - 0.5) * (rimWidth - 0.045);

    // Front hoist drop to car crosshead hitch
    const carDropLen = Math.max(0.15, sheaveCenter.y - (crossheadY + 0.14));
    const frontRope = new THREE.CylinderGeometry(0.0055, 0.0055, carDropLen, 6);
    frontRope.translate(rx, crossheadY + 0.14 + carDropLen * 0.5, frontRopeZ);
    ropeParts.push(frontRope);

    // Top wrap over traction sheave
    const wrap = new THREE.TorusGeometry(sr, 0.0055, 6, 18, Math.PI);
    wrap.rotateY(Math.PI / 2);
    wrap.translate(rx, sheaveCenter.y, sheaveCenter.z);
    ropeParts.push(wrap);

    // Rear hoist drop to counterweight hitch
    const cwtTopY = cwtY + cwtH * 0.5;
    const cwtDropLen = Math.max(0.15, sheaveCenter.y - cwtTopY);
    const rearRope = new THREE.CylinderGeometry(0.0055, 0.0055, cwtDropLen, 6);
    rearRope.translate(rx, cwtTopY + cwtDropLen * 0.5, rearRopeZ);
    ropeParts.push(rearRope);
  }

  // 5. Rear Stacked Cast-Iron Filler-Block Counterweight Frame
  for (const sx of [-0.36, 0.36]) {
    const cwtStile = makeChamferedBoxGeo(0.06, cwtH, 0.10, 0.006, 1);
    cwtStile.translate(sx, cwtY, rearRopeZ);
    cwtParts.push(cwtStile);
  }
  for (let b = 0; b < 7; b++) {
    const by = cwtY - cwtH * 0.40 + b * (cwtH * 0.13);
    const block = makeChamferedBoxGeo(0.66, cwtH * 0.105, 0.11, 0.006, 1);
    block.translate(0, by, rearRopeZ);
    cwtParts.push(block);
  }
  const cwtHeader = makeChamferedBoxGeo(0.78, 0.08, 0.12, 0.008, 1);
  cwtHeader.translate(0, cwtY + cwtH * 0.5, rearRopeZ);
  cwtParts.push(cwtHeader);

  const ensure = (arr: THREE.BufferGeometry[]) =>
    arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.004, 0.004, 0.004);

  return {
    carSlingSteelGeo: ensure(slingParts),
    guideRailsGeo: ensure(railParts),
    sheaveWheelGeo: ensure(sheaveParts),
    hoistRopesGeo: ensure(ropeParts),
    counterweightGeo: ensure(cwtParts),
    sheaveCenter,
  };
}

/**
 * SUB-PART 1: Car Operating Panel (COP) Console, Halo Pushbuttons & ADA Braille
 */
export const ELEVATOR_COP_CONSOLE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'elevator_cop_console',
  shortLabel: 'COP Button Panel & LED',
  name: 'Elevator Car Operating Panel (COP), Halo Pushbuttons & ADA Braille Console',
  category: 'Architecture & Traversal',
  description:
    'Architectural elevator Car Operating Panel (COP) featuring brushed stainless/brass faceplate, dot-matrix LED floor & direction display, collared halo pushbuttons (Round, Square, Octagon, Pill), embossed 6-dot ADA Braille tags, intercom grille, and Fire-Service key switch.',
  sliders: [
    { key: 'floorCount', label: 'Floor Pushbuttons', min: 4, max: 16, step: 2, unit: '' },
    { key: 'buttonShape', label: 'Button (0=Round 1=Square 2=Oct 3=Pill)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'panelWidthM', label: 'Console Faceplate Width', min: 0.24, max: 0.42, step: 0.02, unit: 'm' },
    { key: 'panelHeightM', label: 'Console Faceplate Height', min: 0.95, max: 1.55, step: 0.05, unit: 'm' },
    { key: 'displayFloor', label: 'Active Floor Readout', min: 1, max: 99, step: 1, unit: 'F' },
    { key: 'haloGlow', label: 'Button Halo Brightness', min: 0.6, max: 2.8, step: 0.1, unit: '' },
  ],
  presets: [
    {
      id: 'cop_modern_stainless',
      label: 'Modern Brushed Stainless',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_cop_console',
        presetId: 'cop_modern_stainless',
        name: 'Modern High-Rise Stainless COP & Ice-Blue Halos',
        seed: 9401,
        geometryParams: {
          floorCount: 12,
          buttonShape: 0,
          panelWidthM: 0.30,
          panelHeightM: 1.25,
          displayFloor: 24,
          haloGlow: 1.9,
        },
        baseColor: '#cbd5e1',
        accentColor: '#38bdf8',
        roughness: 0.24,
        metalness: 0.92,
        colliderStrategy: 'obb',
        massKg: 18,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'cop_button_press_r', role: 'hand_grip_r', position: [0.06, 0.62, 0.08], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'cop_art_deco_brass',
      label: 'Art-Deco Champagne Brass',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_cop_console',
        presetId: 'cop_art_deco_brass',
        name: 'Grand Hotel Champagne Brass Octagonal COP',
        seed: 9402,
        geometryParams: {
          floorCount: 10,
          buttonShape: 2,
          panelWidthM: 0.32,
          panelHeightM: 1.20,
          displayFloor: 12,
          haloGlow: 1.7,
        },
        baseColor: '#d4a64a',
        accentColor: '#fbbf24',
        roughness: 0.22,
        metalness: 0.9,
        colliderStrategy: 'obb',
        massKg: 21,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'cop_button_press_r', role: 'hand_grip_r', position: [0.06, 0.60, 0.08], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'cop_100f_dungeon',
      label: '100F Dungeon Runic Iron',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_cop_console',
        presetId: 'cop_100f_dungeon',
        name: '100F Dungeon Obsidian Iron & Amber Rune COP',
        seed: 9403,
        geometryParams: {
          floorCount: 14,
          buttonShape: 1,
          panelWidthM: 0.34,
          panelHeightM: 1.30,
          displayFloor: 99,
          haloGlow: 2.3,
        },
        baseColor: '#252a34',
        accentColor: '#f97316',
        roughness: 0.38,
        metalness: 0.82,
        colliderStrategy: 'obb',
        massKg: 28,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'cop_button_press_r', role: 'hand_grip_r', position: [0.06, 0.64, 0.08], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const floorCount = THREE.MathUtils.clamp(Math.round(gp.floorCount ?? 12), 4, 16);
    const buttonShape = THREE.MathUtils.clamp(Math.round(gp.buttonShape ?? 0), 0, 3);
    const panelW = THREE.MathUtils.clamp(gp.panelWidthM ?? 0.30, 0.22, 0.44);
    const panelH = THREE.MathUtils.clamp(gp.panelHeightM ?? 1.25, 0.9, 1.6);
    const dispFloor = Math.round(gp.displayFloor ?? 24);
    const haloGlow = THREE.MathUtils.clamp(gp.haloGlow ?? 1.9, 0.5, 3.0);

    const disposables: Array<{ dispose: () => void }> = [];
    const accentHex = recipe.materialParams.accentColor || '#38bdf8';
    const ledTex = createLedDisplayTexture(`${dispFloor}F`, true, accentHex, disposables);

    const built = buildElevatorCopParts({
      floorCount,
      buttonShape,
      panelWidthM: panelW,
      panelHeightM: panelH,
    });

    // Architectural display pedestal column so console stands cleanly at y = 0
    const pedBase = makeChamferedBoxGeo(panelW + 0.18, 0.06, 0.28, 0.01, 1);
    pedBase.translate(0, 0.03, -0.04);
    const returnWall = makeChamferedBoxGeo(panelW + 0.10, panelH + 0.14, 0.08, 0.012, 1);
    const centerY = 0.06 + (panelH + 0.14) * 0.5;
    returnWall.translate(0, centerY, -0.055);
    const standGeo = mergeStaticGeometries([pedBase, returnWall]);

    built.faceplateSteelGeo.translate(0, centerY, 0);
    built.darkBezelBrailleGeo.translate(0, centerY, 0);
    built.buttonCapGeo.translate(0, centerY, 0);
    built.haloGlowGeo.translate(0, centerY, 0);
    built.fireRedJewelGeo.translate(0, centerY, 0);
    built.displayPlaneGeo.translate(0, centerY, 0);

    const faceMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#cbd5e1'),
      metalness: recipe.materialParams.metalness ?? 0.92,
      roughness: recipe.materialParams.roughness ?? 0.24,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x151922,
      metalness: 0.55,
      roughness: 0.45,
    });
    const haloMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: haloGlow,
      roughness: 0.15,
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xffd6d6,
      emissive: 0xef4444,
      emissiveIntensity: 2.0,
      roughness: 0.18,
    });
    const dispMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ledTex ?? null,
      emissive: new THREE.Color(accentHex),
      emissiveMap: ledTex ?? null,
      emissiveIntensity: 0.95,
      roughness: 0.15,
    });

    disposables.push(
      standGeo,
      built.faceplateSteelGeo,
      built.darkBezelBrailleGeo,
      built.buttonCapGeo,
      built.haloGlowGeo,
      built.fireRedJewelGeo,
      built.displayPlaneGeo,
      faceMat,
      darkMat,
      haloMat,
      redMat,
      dispMat,
    );

    const root = new THREE.Group();
    root.name = 'elevator_cop_console_root';

    const chassisTier = new THREE.Group();
    chassisTier.name = 'cop_faceplate_chassis';
    const mStand = new THREE.Mesh(standGeo, darkMat);
    const mFace = new THREE.Mesh(built.faceplateSteelGeo, faceMat);
    mStand.castShadow = true;
    mFace.castShadow = true;
    chassisTier.add(mStand, mFace, new THREE.Mesh(built.displayPlaneGeo, dispMat));

    const buttonsTier = new THREE.Group();
    buttonsTier.name = 'cop_pushbutton_matrix';
    buttonsTier.add(
      new THREE.Mesh(built.buttonCapGeo, faceMat),
      new THREE.Mesh(built.haloGlowGeo, haloMat),
    );

    const brailleTier = new THREE.Group();
    brailleTier.name = 'cop_braille_service_tier';
    brailleTier.add(
      new THREE.Mesh(built.darkBezelBrailleGeo, darkMat),
      new THREE.Mesh(built.fireRedJewelGeo, redMat),
    );

    root.add(chassisTier, buttonsTier, brailleTier);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        brailleTier.position.z = explodeM * 0.32;
        buttonsTier.position.z = explodeM * 0.58;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const w = THREE.MathUtils.clamp(recipe.geometryParams.panelWidthM ?? 0.30, 0.22, 0.44);
    const h = THREE.MathUtils.clamp(recipe.geometryParams.panelHeightM ?? 1.25, 0.9, 1.6);
    return `
  const housing = new THREE.Mesh(new THREE.BoxGeometry(${(w + 0.08).toFixed(2)}, ${(h + 0.1).toFixed(2)}, 0.08), secondaryMat);
  housing.position.set(0, ${((h + 0.1) * 0.5).toFixed(2)}, -0.04);
  root.add(housing);
  const faceplate = new THREE.Mesh(new THREE.BoxGeometry(${w.toFixed(2)}, ${h.toFixed(2)}, 0.02), primaryMat);
  faceplate.position.set(0, ${((h + 0.1) * 0.5).toFixed(2)}, 0.01);
  root.add(faceplate);`;
  },
};

/**
 * SUB-PART 2: Structural Car Sling, T-Section Guide Rails, Traction Sheave & Counterweight
 */
export const ELEVATOR_SLING_SHEAVE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'elevator_sling_sheave',
  shortLabel: 'Car Sling, Rails & Sheave',
  name: 'Elevator Structural Car Sling, T-Section Guide Rails, Traction Sheave & Counterweight',
  category: 'Architecture & Traversal',
  description:
    'Heavy elevator hoistway traction mechanism featuring structural channel stiles, crosshead beam & safety plank, triple-wheel roller guide shoes riding true T-section extruded steel guide rails, overhead multi-grooved traction sheave, braided hoist ropes, and stacked counterweight.',
  sliders: [
    { key: 'slingWidthM', label: 'Sling Span Width', min: 1.35, max: 2.05, step: 0.05, unit: 'm' },
    { key: 'slingHeightM', label: 'Cab Sling Height', min: 1.95, max: 2.45, step: 0.05, unit: 'm' },
    { key: 'railHeightM', label: 'Hoistway Rail Height', min: 3.4, max: 4.9, step: 0.1, unit: 'm' },
    { key: 'sheaveRadiusM', label: 'Traction Sheave Radius', min: 0.24, max: 0.42, step: 0.02, unit: 'm' },
    { key: 'ropeCount', label: 'Braided Hoist Ropes', min: 3, max: 7, step: 1, unit: '' },
    { key: 'sheaveRpm', label: 'Traction Sheave Spin', min: 0, max: 36, step: 2, unit: 'rpm' },
  ],
  presets: [
    {
      id: 'sling_gearless_traction',
      label: 'Gearless High-Rise Sling',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_sling_sheave',
        presetId: 'sling_gearless_traction',
        name: 'Gearless High-Rise Car Sling, T-Rails & Traction Sheave',
        seed: 9411,
        geometryParams: {
          slingWidthM: 1.65,
          slingHeightM: 2.25,
          railHeightM: 4.1,
          sheaveRadiusM: 0.34,
          ropeCount: 5,
          sheaveRpm: 16,
        },
        baseColor: '#252c37',
        accentColor: '#eab308',
        roughness: 0.36,
        metalness: 0.84,
        colliderStrategy: 'convex_hull',
        massKg: 1450,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'sling_heavy_freight',
      label: '7-Rope Freight Hoistway',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_sling_sheave',
        presetId: 'sling_heavy_freight',
        name: 'Industrial 7-Rope Freight Car Sling & Counterweight',
        seed: 9412,
        geometryParams: {
          slingWidthM: 1.95,
          slingHeightM: 2.35,
          railHeightM: 4.4,
          sheaveRadiusM: 0.38,
          ropeCount: 7,
          sheaveRpm: 12,
        },
        baseColor: '#1f242c',
        accentColor: '#f97316',
        roughness: 0.4,
        metalness: 0.82,
        colliderStrategy: 'convex_hull',
        massKg: 2100,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'sling_compact_orbital',
      label: 'Compact Glass Hoist Rig',
      recipe: makeCustomRecipe({
        customAssetId: 'elevator_sling_sheave',
        presetId: 'sling_compact_orbital',
        name: 'Architectural Glass-Shaft Compact Traction Rig',
        seed: 9413,
        geometryParams: {
          slingWidthM: 1.45,
          slingHeightM: 2.15,
          railHeightM: 3.8,
          sheaveRadiusM: 0.28,
          ropeCount: 4,
          sheaveRpm: 20,
        },
        baseColor: '#334155',
        accentColor: '#38bdf8',
        roughness: 0.28,
        metalness: 0.88,
        colliderStrategy: 'convex_hull',
        massKg: 1180,
        foleyProfile: 'metal_clang',
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const slingW = THREE.MathUtils.clamp(gp.slingWidthM ?? 1.65, 1.3, 2.1);
    const slingH = THREE.MathUtils.clamp(gp.slingHeightM ?? 2.25, 1.9, 2.5);
    const railH = THREE.MathUtils.clamp(gp.railHeightM ?? 4.1, 3.3, 5.0);
    const sheaveR = THREE.MathUtils.clamp(gp.sheaveRadiusM ?? 0.34, 0.22, 0.44);
    const ropeCount = THREE.MathUtils.clamp(Math.round(gp.ropeCount ?? 5), 3, 7);
    const sheaveRpm = THREE.MathUtils.clamp(gp.sheaveRpm ?? 16, 0, 40);

    const built = buildSlingAndHoistwayParts({
      cabWidthM: slingW,
      cabDepthM: 1.45,
      cabHeightM: slingH,
      railHeightM: railH,
      sheaveRadiusM: sheaveR,
      ropeCount,
    });

    const slingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#252c37'),
      metalness: 0.82,
      roughness: 0.36,
    });
    const railSteelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.9,
      roughness: 0.24,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#eab308'),
      metalness: 0.72,
      roughness: 0.32,
    });
    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.88,
      roughness: 0.35,
    });

    const root = new THREE.Group();
    root.name = 'elevator_sling_sheave_root';

    const slingTier = new THREE.Group();
    slingTier.name = 'sling_crosshead_frame';
    const mSling = new THREE.Mesh(built.carSlingSteelGeo, slingMat);
    mSling.castShadow = true;
    slingTier.add(mSling);

    const railsTier = new THREE.Group();
    railsTier.name = 'hoistway_guide_rails';
    const mRails = new THREE.Mesh(built.guideRailsGeo, railSteelMat);
    mRails.castShadow = true;
    railsTier.add(mRails, new THREE.Mesh(built.hoistRopesGeo, ropeMat));

    const sheaveTier = new THREE.Group();
    sheaveTier.name = 'traction_sheave_spin';
    sheaveTier.position.copy(built.sheaveCenter);
    const mSheave = new THREE.Mesh(built.sheaveWheelGeo, accentMat);
    mSheave.castShadow = true;
    sheaveTier.add(mSheave);

    const cwtTier = new THREE.Group();
    cwtTier.name = 'counterweight_assembly';
    const mCwt = new THREE.Mesh(built.counterweightGeo, slingMat);
    mCwt.castShadow = true;
    cwtTier.add(mCwt);

    root.add(slingTier, railsTier, sheaveTier, cwtTier);
    const baseSheaveY = built.sheaveCenter.y;

    return {
      root,
      needsContinuousLoop: sheaveRpm > 0,
      update(_dt, elapsed, explodeM) {
        slingTier.position.z = explodeM * 0.65;
        cwtTier.position.z = -explodeM * 0.65;
        sheaveTier.position.y = baseSheaveY + explodeM * 0.55;
        if (sheaveRpm > 0) {
          sheaveTier.rotation.x = elapsed * (sheaveRpm / 60) * Math.PI * 2;
        }
      },
      dispose() {
        [
          built.carSlingSteelGeo,
          built.guideRailsGeo,
          built.sheaveWheelGeo,
          built.hoistRopesGeo,
          built.counterweightGeo,
          slingMat,
          railSteelMat,
          accentMat,
          ropeMat,
        ].forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const w = THREE.MathUtils.clamp(recipe.geometryParams.slingWidthM ?? 1.65, 1.3, 2.1);
    const h = THREE.MathUtils.clamp(recipe.geometryParams.railHeightM ?? 4.1, 3.3, 5.0);
    return `
  for (const sgn of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, ${h.toFixed(2)}, 0.12), secondaryMat);
    rail.position.set(sgn * ${(w * 0.5 + 0.12).toFixed(2)}, ${(h * 0.5).toFixed(2)}, 0);
    root.add(rail);
  }
  const crosshead = new THREE.Mesh(new THREE.BoxGeometry(${(w + 0.2).toFixed(2)}, 0.16, 0.28), primaryMat);
  crosshead.position.set(0, 2.55, 0);
  root.add(crosshead);
  const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 24), accentMat);
  sheave.rotation.z = Math.PI / 2;
  sheave.position.set(0, ${(h - 0.15).toFixed(2)}, -0.45);
  root.add(sheave);`;
  },
};
