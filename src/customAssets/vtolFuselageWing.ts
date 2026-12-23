import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { makeCustomRecipe } from './recipeHelper';
import {
  buildLoftedChineHullGeo,
  buildSweptAirfoilSurfaceGeo,
  FuselageStation,
  getVtolHullEnvelopeStations,
} from './vtolHardpoints';

export function createVtolAvionicsTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#07111a';
  ctx.fillRect(0, 0, 512, 192);

  // 3 Glass-Cockpit Primary Flight / Tilt-Vector MFD panels
  const panels = [
    { x: 14, w: 152, title: 'PFD · HORIZON', accent: '#22d3ee' },
    { x: 180, w: 152, title: 'VTOL · VECTOR', accent: '#f59e0b' },
    { x: 346, w: 152, title: 'NAV · FLIR', accent: '#34d399' },
  ];
  for (const p of panels) {
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(p.x, 12, p.w, 168);

    ctx.fillStyle = '#0c1f2e';
    ctx.fillRect(p.x + 3, 15, p.w - 6, 26);

    ctx.fillStyle = p.accent;
    ctx.font = 'bold 15px monospace';
    ctx.fillText(p.title, p.x + 12, 33);
  }

  // Artificial horizon pitch ladder (left MFD)
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(30, 108);
  ctx.lineTo(150, 108);
  ctx.stroke();
  ctx.strokeStyle = '#22d3ee';
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    ctx.beginPath();
    ctx.moveTo(64, 108 + i * 18);
    ctx.lineTo(116, 108 + i * 18);
    ctx.stroke();
  }

  // Center VTOL nacelle tilt arc & dual torque bars
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 122, 42, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('TILT 90°', 210, 154);

  // Right tactical radar rings
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2;
  for (const r of [18, 34, 50]) {
    ctx.beginPath();
    ctx.arc(422, 114, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(422, 114);
  ctx.lineTo(458, 84);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  return tex;
}

export interface VtolFuselageParts {
  hullGeo: THREE.BufferGeometry;
  trimDarkGeo: THREE.BufferGeometry;
  canopyGlassGeo: THREE.BufferGeometry;
  cockpitInteriorGeo: THREE.BufferGeometry;
  avionicsScreenGeo: THREE.BufferGeometry;
  rampGeo: THREE.BufferGeometry;
  rampHullGeo: THREE.BufferGeometry;
  rampPivot: THREE.Vector3;
  rampClosedAngleRad: number;
  rampOpenAngleRad: number;
  accentStripeGeo: THREE.BufferGeometry;
  beaconGeo: THREE.BufferGeometry;
}

/**
 * Builds the multi-station stealth-chine composite VTOL fuselage, framed cockpit canopy,
 * dual armored seats + HOTAS + glowing glass-cockpit MFD, side turbine intakes, dorsal spine,
 * sculpted main-gear sponsons, and a TRUE OPEN WALK-IN REAR CARGO HOLD + upswept beaver-tail
 * with hydraulic cargo ramp (seals flush when rampOpen = 0, opens wide when rampOpen > 0!).
 * Centered at X = 0, Z = 0, with belly resting at local Y = 0.
 */
export function buildVtolFuselageParts(
  fuselageLen: number,
  fuselageWidth: number,
  fuselageHeight: number,
  noseStyle: number, // 0 = Stealth Faceted, 1 = Sleek eVTOL Pod, 2 = Heavy Gunship Chin, 3 = Closed STOVL Jet
): VtolFuselageParts {
  const hullParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const glassParts: THREE.BufferGeometry[] = [];
  const interiorParts: THREE.BufferGeometry[] = [];
  const stripeParts: THREE.BufferGeometry[] = [];
  const beaconParts: THREE.BufferGeometry[] = [];

  const L = fuselageLen;
  const W = fuselageWidth * 0.5;
  const H = fuselageHeight * 0.5;
  const chine = noseStyle === 1 ? 0.04 : noseStyle === 2 ? -0.14 : -0.06;

  const cargoFrontZ = L * 0.08;
  const cargoRearZ = -L * 0.26;
  const cargoLen = cargoFrontZ - cargoRearZ; // 0.34 * L

  if (noseStyle === 3) {
    // Closed STOVL 3BSM Fighter Jet Fuselage
    const stovlStations = getVtolHullEnvelopeStations(L, fuselageWidth, fuselageHeight, 3);
    hullParts.push(buildLoftedChineHullGeo(stovlStations));
  } else {
    // 1A. Forward Lofted Stealth-Chine Nose & Cockpit Section (+0.50*L -> +0.08*L, forming forward cabin bulkhead!)
    const fwdStations: FuselageStation[] = [
      { z: L * 0.50, yCenter: H * 0.72, halfW: W * 0.10, halfH: H * 0.16, chineBias: chine },
      { z: L * 0.42, yCenter: H * 0.80, halfW: W * 0.54, halfH: H * 0.48, chineBias: chine },
      { z: L * 0.28, yCenter: H * 0.96, halfW: W * 0.88, halfH: H * 0.78, chineBias: chine },
      { z: cargoFrontZ, yCenter: H * 1.04, halfW: W * 1.00, halfH: H * 0.98, chineBias: chine },
    ];
    hullParts.push(buildLoftedChineHullGeo(fwdStations));

    // 1B. True Hollow Walk-In Cargo Bay Shell (+0.08*L -> -0.26*L) via det=+1 CCW Chine Contour + CW Cargo Aperture Hole!
    const cy = H * 1.04;
    const hh = H * 0.98;
    const chineY = cy + hh * chine;
    const outerShape = new THREE.Shape();
    // CCW loop in (X, Y) plane looking from +Z toward -Z: Top(0,+Y) -> Stbd(-X) -> Belly(0,-Y) -> Port(+X) -> Top
    outerShape.moveTo(0, cy + hh);
    outerShape.lineTo(-W * 0.68, cy + hh * 0.82);
    outerShape.lineTo(-W, chineY);
    outerShape.lineTo(-W * 0.78, cy - hh * 0.86);
    outerShape.lineTo(0, cy - hh);
    outerShape.lineTo(W * 0.78, cy - hh * 0.86);
    outerShape.lineTo(W, chineY);
    outerShape.lineTo(W * 0.68, cy + hh * 0.82);
    outerShape.closePath();

    // CW interior walk-in cargo hold cutout (real floor, double-wall chines & ceiling thickness!)
    const bayHalfW = W * 0.70;
    const bayFloorY = H * 0.24;
    const bayCeilY = H * 1.64;
    const bayChamfer = 0.035;
    const cargoHole = new THREE.Path();
    cargoHole.moveTo(-bayHalfW + bayChamfer, bayFloorY);
    cargoHole.lineTo(-bayHalfW, bayFloorY + bayChamfer);
    cargoHole.lineTo(-bayHalfW, bayCeilY - bayChamfer);
    cargoHole.lineTo(-bayHalfW + bayChamfer, bayCeilY);
    cargoHole.lineTo(bayHalfW - bayChamfer, bayCeilY);
    cargoHole.lineTo(bayHalfW, bayCeilY - bayChamfer);
    cargoHole.lineTo(bayHalfW, bayFloorY + bayChamfer);
    cargoHole.lineTo(bayHalfW - bayChamfer, bayFloorY);
    cargoHole.closePath();
    outerShape.holes.push(cargoHole);

    const cargoShellGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: cargoLen,
      bevelEnabled: false,
    });
    cargoShellGeo.translate(0, 0, cargoRearZ);
    hullParts.push(cargoShellGeo);

    // 1C. Upswept Overhead Beaver-Tail Boom (-0.255*L -> -0.54*L): carries tail empennage while leaving lower ramp portal OPEN!
    const upperBoomStations: FuselageStation[] = [
      { z: cargoRearZ + 0.01, yCenter: H * 1.83, halfW: W * 0.90, halfH: H * 0.19, chineBias: -0.05 },
      { z: -L * 0.34, yCenter: H * 1.72, halfW: W * 0.76, halfH: H * 0.24, chineBias: 0.05 },
      { z: -L * 0.44, yCenter: H * 1.58, halfW: W * 0.56, halfH: H * 0.22, chineBias: 0.08 },
      { z: -L * 0.54, yCenter: H * 1.56, halfW: W * 0.22, halfH: H * 0.22, chineBias: 0.08 },
    ];
    hullParts.push(buildLoftedChineHullGeo(upperBoomStations));

    // Tapered Port & Starboard Lofted Beaver-Tail Side-Cheek Walls:
    // Smoothly connect the rear cargo cabin chines (-0.26*L) up to the overhead tailboom (-0.44*L) with zero side gap,
    // while leaving the center cargo doorway [-bayHalfW..+bayHalfW] 100% open when the ramp lowers!
    const zCheek0 = cargoRearZ + 0.008;
    const zCheek1 = -L * 0.44;
    const yRampSeal1 = H * 1.38;
    for (const sgn of [1, -1] as const) {
      const ring0: Array<[number, number, number]> = [
        [sgn * bayHalfW, bayFloorY, zCheek0],
        [sgn * W * 0.78, cy - hh * 0.86, zCheek0],
        [sgn * W, chineY, zCheek0],
        [sgn * W * 0.74, H * 1.74, zCheek0],
        [sgn * bayHalfW, H * 1.74, zCheek0],
      ];
      const ring1: Array<[number, number, number]> = [
        [sgn * bayHalfW * 0.80, yRampSeal1, zCheek1],
        [sgn * W * 0.54, yRampSeal1, zCheek1],
        [sgn * W * 0.60, H * 1.50, zCheek1],
        [sgn * W * 0.52, H * 1.66, zCheek1],
        [sgn * bayHalfW * 0.80, H * 1.66, zCheek1],
      ];
      const M = ring0.length;
      const cPos: number[] = [];
      const cIdx: number[] = [];
      for (let i = 0; i < M; i++) cPos.push(ring0[i][0], ring0[i][1], ring0[i][2]);
      for (let i = 0; i < M; i++) cPos.push(ring1[i][0], ring1[i][1], ring1[i][2]);
      for (let i = 0; i < M; i++) {
        const nxt = (i + 1) % M;
        if (sgn > 0) {
          cIdx.push(i, M + i, M + nxt, i, M + nxt, nxt);
        } else {
          cIdx.push(i, M + nxt, M + i, i, nxt, M + nxt);
        }
      }
      // Front & aft end caps
      const c0 = cPos.length / 3;
      cPos.push(sgn * W * 0.82, H * 0.96, zCheek0);
      const c1 = cPos.length / 3;
      cPos.push(sgn * W * 0.54, H * 1.52, zCheek1);
      for (let i = 0; i < M; i++) {
        const nxt = (i + 1) % M;
        if (sgn > 0) {
          cIdx.push(c0, i, nxt, c1, M + nxt, M + i);
        } else {
          cIdx.push(c0, nxt, i, c1, M + i, M + nxt);
        }
      }
      const cheekGeo = new THREE.BufferGeometry();
      cheekGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
      cheekGeo.setIndex(cIdx);
      cheekGeo.computeVertexNormals();
      hullParts.push(cheekGeo);
    }

    // 1D. Walk-In Cargo Hold Interior Details: Cargo Roller Tracks, Folding Troop Jump-Seats, Harnesses, Portal Ribs & Cockpit Door!
    for (const rx of [-bayHalfW * 0.52, 0, bayHalfW * 0.52]) {
      const track = makeChamferedBoxGeo(0.036, 0.014, cargoLen * 0.94, 0.003, 1);
      track.translate(rx, bayFloorY + 0.008, (cargoFrontZ + cargoRearZ) * 0.5);
      trimParts.push(track);
    }
    for (let r = 0; r < 5; r++) {
      const rz = cargoRearZ + 0.08 + r * ((cargoLen - 0.16) / 4);
      const tieBar = makeChamferedBoxGeo(bayHalfW * 1.65, 0.010, 0.020, 0.002, 1);
      tieBar.translate(0, bayFloorY + 0.006, rz);
      trimParts.push(tieBar);
    }

    // Port & Starboard Folding Troop Bench / Jump-Seats + Safety Harnesses inside Cargo Hold (aligned 1:1 with VRM passenger anchors!)
    for (const sgn of [-1, 1]) {
      const benchPan = makeChamferedBoxGeo(0.14, 0.032, cargoLen * 0.56, 0.006, 1);
      benchPan.translate(sgn * (bayHalfW - 0.08), H * 0.52, -L * 0.08);
      interiorParts.push(benchPan);

      const benchBack = makeChamferedBoxGeo(0.028, H * 0.44, cargoLen * 0.56, 0.006, 1);
      benchBack.translate(sgn * (bayHalfW - 0.018), H * 0.78, -L * 0.08);
      interiorParts.push(benchBack);

      // Troop seat support legs down to cargo floor
      for (const lz of [-L * 0.18, 0.0]) {
        const leg = makeChamferedBoxGeo(0.022, H * 0.28, 0.022, 0.003, 1);
        leg.translate(sgn * (bayHalfW - 0.12), H * 0.38, lz);
        trimParts.push(leg);
      }

      // Safety harness straps on troop seats
      for (const hz of [-L * 0.14, -L * 0.02]) {
        const strap = makeChamferedBoxGeo(0.016, H * 0.38, 0.024, 0.003, 1);
        strap.translate(sgn * (bayHalfW - 0.032), H * 0.78, hz);
        stripeParts.push(strap);
      }
    }

    // Internal structural portal ceiling & wall ring frames
    for (const fz of [-L * 0.03, -L * 0.14, -L * 0.245]) {
      const ceilBeam = makeChamferedBoxGeo(bayHalfW * 1.96, 0.032, 0.034, 0.004, 1);
      ceilBeam.translate(0, bayCeilY - 0.016, fz);
      trimParts.push(ceilBeam);
      for (const sgn of [-1, 1]) {
        const wallRib = makeChamferedBoxGeo(0.028, bayCeilY - bayFloorY, 0.034, 0.004, 1);
        wallRib.translate(sgn * (bayHalfW - 0.014), (bayFloorY + bayCeilY) * 0.5, fz);
        trimParts.push(wallRib);
      }
    }

    // Forward Cockpit Bulkhead Armored Access Hatch Door inside the Cargo Hold (+0.08*L)
    const bulkheadDoor = makeChamferedBoxGeo(bayHalfW * 0.76, H * 1.08, 0.028, 0.006, 1);
    bulkheadDoor.translate(0, H * 0.80, cargoFrontZ - 0.012);
    trimParts.push(bulkheadDoor);
  }

  // Dorsal spine avionics & gearbox fairing ridge along upper fuselage
  const spine = makeChamferedBoxGeo(W * 0.84, H * 0.34, L * 0.48, 0.032, 2);
  spine.translate(0, H * 1.91, -L * 0.04);
  hullParts.push(spine);

  // Twin side air-intake nacelles, Sculpted Main-Gear Wheel-Well Sponsons & Flush Cabin Livery Stripes
  for (const sgn of [-1, 1]) {
    const intakeHousing = makeChamferedBoxGeo(W * 0.34, H * 0.44, L * 0.28, 0.024, 1);
    intakeHousing.translate(sgn * (W * 0.96), H * 1.38, L * 0.02);
    hullParts.push(intakeHousing);

    const intakeMouth = makeChamferedBoxGeo(W * 0.24, H * 0.32, 0.04, 0.008, 1);
    intakeMouth.translate(sgn * (W * 0.96), H * 1.38, L * 0.155);
    trimParts.push(intakeMouth);

    // Wide sculpted main-gear wheel-well sponson fairing (encloses both oleo trunnion & outer bay-door hinges!)
    const sponson = makeChamferedBoxGeo(W * 0.74, H * 0.44, L * 0.36, 0.032, 2);
    sponson.translate(sgn * (W * 0.96), H * 0.36, -L * 0.10);
    hullParts.push(sponson);

    // High-visibility fuselage livery stripe strictly within the parallel cabin zone (never pokes out past aft taper!)
    const stripe = makeChamferedBoxGeo(0.020, H * 0.15, L * 0.30, 0.004, 1);
    stripe.translate(sgn * (W * 0.99), H * 0.96, L * 0.01);
    stripeParts.push(stripe);

    // Pitot airspeed probes embedded cleanly into nose cheeks
    const pitot = new THREE.CylinderGeometry(0.005, 0.007, 0.15, 6);
    pitot.rotateX(Math.PI / 2);
    pitot.translate(sgn * (W * 0.34), H * 0.76, L * 0.44);
    trimParts.push(pitot);
  }

  // 2. Sculpted Multi-Pane Glass Cockpit Canopy + Flush Structural Titanium Canopy Bows
  const canopyCenterZ = L * 0.24;
  const canopyBaseY = H * 1.56;
  const canopyLen = L * 0.36;
  const canopyW = W * 1.34;
  const canopyH = H * 0.92;

  const canopyShell = new THREE.SphereGeometry(0.5, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.54);
  canopyShell.scale(canopyW, canopyH * 1.18, canopyLen * 1.16);
  canopyShell.translate(0, canopyBaseY - 0.02, canopyCenterZ);
  glassParts.push(canopyShell);

  for (const zOff of [-canopyLen * 0.14, canopyLen * 0.10]) {
    const rFactor = zOff > 0 ? 0.44 : 0.48;
    const arch = new THREE.TorusGeometry(canopyW * rFactor, 0.013, 8, 18, Math.PI);
    arch.scale(1, (canopyH * 0.56) / (canopyW * rFactor), 1);
    arch.translate(0, canopyBaseY + 0.01, canopyCenterZ + zOff);
    trimParts.push(arch);
  }

  // 3. Detailed Cockpit Interior
  const cockpitTub = makeChamferedBoxGeo(canopyW * 0.74, 0.036, canopyLen * 0.68, 0.008, 1);
  cockpitTub.translate(0, canopyBaseY - 0.12, canopyCenterZ - 0.02);
  interiorParts.push(cockpitTub);

  const glareShield = makeChamferedBoxGeo(canopyW * 0.56, 0.072, 0.10, 0.012, 1);
  glareShield.translate(0, canopyBaseY - 0.01, canopyCenterZ + canopyLen * 0.16);
  interiorParts.push(glareShield);

  const seatPositions: Array<[number, number]> =
    noseStyle === 3
      ? [[0, canopyCenterZ + 0.02]]
      : noseStyle === 2
        ? [[0, canopyCenterZ + 0.06], [0, canopyCenterZ - 0.16]]
        : [[-W * 0.26, canopyCenterZ - 0.04], [W * 0.26, canopyCenterZ - 0.04]];
  for (const [sx, sz] of seatPositions) {
    const pan = makeChamferedBoxGeo(0.14, 0.038, 0.14, 0.008, 1);
    pan.translate(sx, canopyBaseY - 0.08, sz);
    interiorParts.push(pan);

    const back = makeChamferedBoxGeo(0.13, 0.18, 0.036, 0.010, 1);
    back.rotateX(-0.16);
    back.translate(sx, canopyBaseY + 0.01, sz - 0.065);
    interiorParts.push(back);

    const stick = new THREE.CylinderGeometry(0.007, 0.009, 0.10, 8);
    stick.rotateX(0.14);
    stick.translate(sx, canopyBaseY - 0.02, sz + 0.085);
    trimParts.push(stick);
  }

  const avionicsScreenGeo = new THREE.PlaneGeometry(canopyW * 0.50, 0.075);
  avionicsScreenGeo.rotateY(Math.PI);
  avionicsScreenGeo.rotateX(0.22);
  avionicsScreenGeo.translate(0, canopyBaseY - 0.01, canopyCenterZ + canopyLen * 0.10);

  // 4. Articulated Rear Hydraulic Cargo Ramp (centered around cargo floor sill at z = -0.26*L, y = H*0.24!)
  // Two-tone construction: hull-painted outer belly skin (seals flush between beaver-tail cheeks when rampOpen = 0!)
  // paired with dark non-slip upper cargo tread deck & cleats (walk-on boarding ramp when rampOpen > 0!).
  const rampPivot = new THREE.Vector3(0, H * 0.24, cargoRearZ);
  const rampParts: THREE.BufferGeometry[] = [];
  const rampHullParts: THREE.BufferGeometry[] = [];
  const rampW0 = W * 1.38;
  const rampW1 = W * 1.12;
  const rampSpanZ = L * 0.18;
  const rampRiseY = H * 1.14; // H*0.24 -> H*1.38 at z = -0.44*L
  const rampL = Math.hypot(rampSpanZ, rampRiseY);
  const rampClosedAngleRad = Math.atan2(rampRiseY, rampSpanZ);
  const rampOpenAngleRad = -0.64;

  // Tapered hull-colored outer belly skin (-Y face of ramp, extruding planar trapezoid in X vs -Z)
  const rampSkinShape = new THREE.Shape();
  rampSkinShape.moveTo(-rampW0 * 0.5, 0);
  rampSkinShape.lineTo(rampW0 * 0.5, 0);
  rampSkinShape.lineTo(rampW1 * 0.5, rampL);
  rampSkinShape.lineTo(-rampW1 * 0.5, rampL);
  rampSkinShape.closePath();
  const rampOuterSkin = new THREE.ExtrudeGeometry(rampSkinShape, { depth: 0.022, bevelEnabled: false });
  rampOuterSkin.rotateX(-Math.PI / 2);
  rampOuterSkin.translate(0, -0.024, 0);
  rampHullParts.push(rampOuterSkin);

  // Dark non-slip inner walk-on deck & traction cleats (+Y face of ramp)
  const rampInnerDeck = new THREE.ExtrudeGeometry(rampSkinShape, { depth: 0.016, bevelEnabled: false });
  rampInnerDeck.rotateX(-Math.PI / 2);
  rampInnerDeck.translate(0, -0.004, 0);
  rampParts.push(rampInnerDeck);

  for (let r = 0; r < 6; r++) {
    const tFrac = (0.06 + r * (rampL * 0.15)) / rampL;
    const wAtR = THREE.MathUtils.lerp(rampW0, rampW1, tFrac) * 0.86;
    const rib = makeChamferedBoxGeo(wAtR, 0.014, 0.018, 0.003, 1);
    rib.translate(0, 0.018, -0.06 - r * (rampL * 0.15));
    rampParts.push(rib);
  }
  for (const sgn of [-1, 1]) {
    const guard = makeChamferedBoxGeo(0.024, 0.046, rampL * 0.92, 0.005, 1);
    guard.rotateY(sgn * Math.atan2((rampW0 - rampW1) * 0.5, rampL));
    guard.translate(sgn * ((rampW0 + rampW1) * 0.24), 0.022, -rampL * 0.48);
    rampParts.push(guard);
  }

  // Dorsal red anti-collision strobe dome + flush mounting collar seated into dorsal spine
  const strobeBase = new THREE.CylinderGeometry(0.028, 0.034, 0.03, 12);
  strobeBase.translate(0, H * 2.07, -L * 0.24);
  trimParts.push(strobeBase);

  const strobe = new THREE.SphereGeometry(0.024, 10, 8);
  strobe.translate(0, H * 2.09, -L * 0.24);
  beaconParts.push(strobe);

  return {
    hullGeo: mergeStaticGeometries(hullParts),
    trimDarkGeo: mergeStaticGeometries(trimParts),
    canopyGlassGeo: mergeStaticGeometries(glassParts),
    cockpitInteriorGeo: mergeStaticGeometries(interiorParts),
    avionicsScreenGeo,
    rampGeo: mergeStaticGeometries(rampParts),
    rampHullGeo: mergeStaticGeometries(rampHullParts),
    rampPivot,
    rampClosedAngleRad,
    rampOpenAngleRad,
    accentStripeGeo: mergeStaticGeometries(stripeParts),
    beaconGeo: mergeStaticGeometries(beaconParts),
  };
}

export interface VtolWingEmpennageParts {
  wingSkinGeo: THREE.BufferGeometry;
  controlSurfaceGeo: THREE.BufferGeometry;
  structuralGeo: THREE.BufferGeometry;
  portStrobeGeo: THREE.BufferGeometry;
  stbdStrobeGeo: THREE.BufferGeometry;
}

/**
 * Builds the NACA-2412 swept main wing box, wingtip fairings/winglets, articulated flaperons,
 * optional forward canards with tip trunnions, and 3 empennage tail architectures (0=V-Tail, 1=T-Tail, 2=Twin-Boom H-Tail).
 */
export function buildVtolWingEmpennageParts(opts: {
  halfSpan: number;
  wingRootY: number;
  wingRootZ: number;
  rootChord: number;
  tipChord: number;
  sweepZ: number;
  dihedralDeg: number;
  tailConfig: number; // 0 = V-Tail, 1 = T-Tail, 2 = Twin-Boom H-Tail
  tailRootZ: number;
  tailRootY: number;
  includeCanards: boolean;
  canardSpan?: number;
  canardY?: number;
  canardZ?: number;
  tipCutbackM?: number;
  canardTipCutbackM?: number;
}): VtolWingEmpennageParts {
  const skinParts: THREE.BufferGeometry[] = [];
  const ctrlParts: THREE.BufferGeometry[] = [];
  const structParts: THREE.BufferGeometry[] = [];
  const portLightParts: THREE.BufferGeometry[] = [];
  const stbdLightParts: THREE.BufferGeometry[] = [];

  const dihedralY = Math.tan(THREE.MathUtils.degToRad(opts.dihedralDeg)) * opts.halfSpan;
  const cutback = Math.max(0, opts.tipCutbackM ?? 0);
  const actualWingSpan = Math.max(0.45, opts.halfSpan - cutback);
  const spanRatio = actualWingSpan / opts.halfSpan;
  const actualDihedralY = dihedralY * spanRatio;
  const actualSweepZ = opts.sweepZ * spanRatio;
  const actualTipChord = THREE.MathUtils.lerp(opts.rootChord, opts.tipChord, spanRatio);

  // 1. Wide Sculpted Center Carry-Through Wingbox Fairing blending high wing seamlessly into upper fuselage spine!
  const centerBox = makeChamferedBoxGeo(0.68, 0.14, opts.rootChord * 0.84, 0.028, 2);
  centerBox.translate(0, opts.wingRootY - 0.02, opts.wingRootZ - 0.02);
  skinParts.push(centerBox);

  // 2. Port (+X) & Starboard (-X) Swept NACA-2412 Main Wings + Trailing-Edge Flaperons + Wingtip Trunnions
  for (const side of [1, -1] as const) {
    const wing = buildSweptAirfoilSurfaceGeo({
      span: actualWingSpan,
      rootChord: opts.rootChord,
      tipChord: actualTipChord,
      thicknessRatio: 0.135,
      sweepZ: actualSweepZ,
      dihedralY: actualDihedralY,
      side,
    });
    wing.translate(0, opts.wingRootY, opts.wingRootZ);
    skinParts.push(wing);

    // Articulated trailing-edge flaperon strip
    const flapSpan = actualWingSpan * 0.58;
    const flapX = side * (actualWingSpan * 0.52);
    const flapY = opts.wingRootY + actualDihedralY * 0.52 - 0.012;
    const flapZ = opts.wingRootZ + actualSweepZ * 0.52 - opts.rootChord * 0.42;
    const flap = makeChamferedBoxGeo(flapSpan, 0.024, 0.10, 0.005, 1);
    flap.rotateY(side * Math.atan2(-actualSweepZ, actualWingSpan));
    flap.translate(flapX, flapY, flapZ);
    ctrlParts.push(flap);

    // Wingtip nacelle pivot trunnion collar bridging from wingtip spar straight into nacelle inboard trunnion pod!
    const trunLen = cutback > 0 ? cutback * 0.68 + 0.08 : 0.12;
    const trunX = cutback > 0 ? actualWingSpan + trunLen * 0.30 : actualWingSpan;
    const trunnion = new THREE.CylinderGeometry(0.044, 0.052, trunLen, 12);
    trunnion.rotateZ(Math.PI / 2);
    trunnion.translate(side * trunX, opts.wingRootY + actualDihedralY, opts.wingRootZ + actualSweepZ);
    structParts.push(trunnion);

    const nav = new THREE.SphereGeometry(0.022, 10, 8);
    nav.translate(
      side * (actualWingSpan - (cutback > 0 ? 0.02 : -0.02)),
      opts.wingRootY + actualDihedralY + 0.022,
      opts.wingRootZ + actualSweepZ + actualTipChord * 0.38,
    );
    if (side > 0) portLightParts.push(nav);
    else stbdLightParts.push(nav);
  }

  // 3. Optional Forward Canard Lifting Surfaces + Canard-Tip Nacelle Pivot Trunnions (for Quad-Tilt eVTOL!)
  if (opts.includeCanards) {
    const cSpanFull = opts.canardSpan ?? opts.halfSpan * 0.68;
    const cCut = Math.max(0, opts.canardTipCutbackM ?? 0);
    const cSpan = Math.max(0.35, cSpanFull - cCut);
    const cRatio = cSpan / cSpanFull;
    const cZ = opts.canardZ ?? opts.wingRootZ + 0.48;
    const cY = opts.canardY ?? opts.wingRootY - 0.07;
    const cSweep = -0.06 * cRatio;
    const cDihedral = -0.02 * cRatio;
    for (const side of [1, -1] as const) {
      const canard = buildSweptAirfoilSurfaceGeo({
        span: cSpan,
        rootChord: 0.26,
        tipChord: THREE.MathUtils.lerp(0.26, 0.16, cRatio),
        thicknessRatio: 0.13,
        sweepZ: cSweep,
        dihedralY: cDihedral,
        side,
        profileSegs: 10,
      });
      canard.translate(0, cY, cZ);
      skinParts.push(canard);

      // Canard-tip trunnion collar bolting straight into the front Quad-eVTOL tilt-nacelle inboard pod!
      const cTrunLen = cCut > 0 ? cCut * 0.68 + 0.08 : 0.12;
      const cTrunX = cCut > 0 ? cSpan + cTrunLen * 0.30 : cSpan;
      const cTrunnion = new THREE.CylinderGeometry(0.038, 0.046, cTrunLen, 12);
      cTrunnion.rotateZ(Math.PI / 2);
      cTrunnion.translate(side * cTrunX, cY + cDihedral, cZ + cSweep);
      structParts.push(cTrunnion);
    }
  }

  // 4. Empennage Tail Architecture (0 = V-Tail, 1 = High T-Tail, 2 = Twin-Boom H-Tail)
  const tz = opts.tailRootZ;
  const ty = opts.tailRootY;

  if (opts.tailConfig === 0) {
    // Stealth Canted Butterfly V-Tail (roots embedded deep inside tailcone spine!)
    const finSpan = 0.58;
    const finDihedral = 0.42;
    for (const side of [1, -1] as const) {
      const vFin = buildSweptAirfoilSurfaceGeo({
        span: finSpan,
        rootChord: 0.36,
        tipChord: 0.18,
        thicknessRatio: 0.10,
        sweepZ: -0.22,
        dihedralY: finDihedral,
        side,
        profileSegs: 10,
      });
      vFin.translate(side * 0.04, ty - 0.02, tz);
      skinParts.push(vFin);

      const rv = makeChamferedBoxGeo(finSpan * 0.72, 0.018, 0.068, 0.004, 1);
      rv.rotateZ(side * Math.atan2(finDihedral, finSpan));
      rv.translate(side * (0.04 + finSpan * 0.48), ty - 0.02 + finDihedral * 0.48, tz - 0.20);
      ctrlParts.push(rv);
    }
  } else if (opts.tailConfig === 1) {
    // High-Aspect Swept T-Tail + Top Bullet Junction Fairing
    const vStab = buildSweptAirfoilSurfaceGeo({
      span: 0.54,
      rootChord: 0.38,
      tipChord: 0.22,
      thicknessRatio: 0.10,
      sweepZ: -0.20,
      dihedralY: 0,
      side: 1,
      profileSegs: 10,
    });
    vStab.rotateZ(Math.PI / 2);
    vStab.translate(0, ty - 0.03, tz);
    skinParts.push(vStab);

    const tBullet = new THREE.CylinderGeometry(0.034, 0.038, 0.34, 12);
    tBullet.rotateX(Math.PI / 2);
    tBullet.translate(0, ty + 0.50, tz - 0.18);
    skinParts.push(tBullet);

    for (const side of [1, -1] as const) {
      const hStab = buildSweptAirfoilSurfaceGeo({
        span: 0.56,
        rootChord: 0.24,
        tipChord: 0.14,
        thicknessRatio: 0.10,
        sweepZ: -0.09,
        dihedralY: -0.02,
        side,
        profileSegs: 10,
      });
      hStab.translate(0, ty + 0.50, tz - 0.18);
      skinParts.push(hStab);
    }
  } else {
    // Heavy Twin-Boom H-Tail with Endplate Vertical Fins & Boom Bullet Fairings
    const hSpan = 0.64;
    for (const side of [1, -1] as const) {
      const hStab = buildSweptAirfoilSurfaceGeo({
        span: hSpan,
        rootChord: 0.30,
        tipChord: 0.24,
        thicknessRatio: 0.11,
        sweepZ: -0.05,
        dihedralY: 0.02,
        side,
        profileSegs: 10,
      });
      hStab.translate(0, ty + 0.02, tz - 0.04);
      skinParts.push(hStab);

      // Aerodynamic endplate junction bullet pod
      const hBullet = new THREE.CylinderGeometry(0.036, 0.040, 0.34, 12);
      hBullet.rotateX(Math.PI / 2);
      hBullet.translate(side * hSpan, ty + 0.04, tz - 0.09);
      skinParts.push(hBullet);

      // Endplate twin vertical stabilizer fins straddling the horizontal stabilizer tip
      const fin = buildSweptAirfoilSurfaceGeo({
        span: 0.52,
        rootChord: 0.32,
        tipChord: 0.18,
        thicknessRatio: 0.10,
        sweepZ: -0.14,
        dihedralY: 0,
        side: 1,
        profileSegs: 10,
      });
      fin.rotateZ(Math.PI / 2);
      fin.translate(side * hSpan, ty - 0.12, tz - 0.06);
      skinParts.push(fin);

      const rud = makeChamferedBoxGeo(0.022, 0.32, 0.075, 0.004, 1);
      rud.translate(side * hSpan, ty + 0.16, tz - 0.24);
      ctrlParts.push(rud);
    }
  }

  return {
    wingSkinGeo: mergeStaticGeometries(skinParts),
    controlSurfaceGeo: ctrlParts.length > 0 ? mergeStaticGeometries(ctrlParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004),
    structuralGeo: mergeStaticGeometries(structParts),
    portStrobeGeo: mergeStaticGeometries(portLightParts),
    stbdStrobeGeo: mergeStaticGeometries(stbdLightParts),
  };
}

export const VTOL_FUSELAGE_COCKPIT_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'vtol_fuselage_cockpit',
  shortLabel: 'Fuselage, Cockpit & Ramp',
  name: 'VTOL Stealth Composite Fuselage, Glass Cockpit & Cargo Ramp',
  category: 'Aerospace & VTOL',
  description:
    'Multi-station stealth-chine composite VTOL fuselage with panoramic framed cockpit canopy, dual armored pilot seats, glowing MFD avionics dash, side turbine intakes, and articulated rear hydraulic cargo ramp.',
  sliders: [
    { key: 'fuselageLen', label: 'Fuselage Length', min: 2.2, max: 3.4, step: 0.1, unit: 'm' },
    { key: 'fuselageWidth', label: 'Cabin Width', min: 0.56, max: 0.84, step: 0.02, unit: 'm' },
    { key: 'noseStyle', label: 'Profile (0=Stealth 1=eVTOL 2=Gunship)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'rampOpen', label: 'Cargo Ramp Open', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'xrayHull', label: 'Hull X-Ray Cutaway', min: 0, max: 1, step: 0.1, unit: 'x' },
    { key: 'liveryTone', label: 'Finish (0=Slate 1=White 2=Olive)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'vtol_hull_stealth',
      label: 'Stealth Dropship Hull',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_fuselage_cockpit',
        presetId: 'vtol_hull_stealth',
        name: 'Stealth VTOL Dropship Fuselage',
        seed: 9101,
        geometryParams: { fuselageLen: 2.8, fuselageWidth: 0.68, noseStyle: 0, rampOpen: 0.65, xrayHull: 0, liveryTone: 0 },
        baseColor: '#3a4250',
        accentColor: '#f59e0b',
        colliderStrategy: 'convex_hull',
        massKg: 1420,
        paddingM: 0.012,
      }),
    },
    {
      id: 'vtol_hull_evtol',
      label: 'Ceramic Urban eVTOL Pod',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_fuselage_cockpit',
        presetId: 'vtol_hull_evtol',
        name: 'Ceramic Urban eVTOL Fuselage Pod',
        seed: 9102,
        geometryParams: { fuselageLen: 2.6, fuselageWidth: 0.64, noseStyle: 1, rampOpen: 0.2, xrayHull: 0, liveryTone: 1 },
        baseColor: '#edf1f7',
        accentColor: '#2563eb',
        colliderStrategy: 'convex_hull',
        massKg: 980,
        paddingM: 0.012,
      }),
    },
    {
      id: 'vtol_hull_gunship_xray',
      label: 'Gunship X-Ray Cockpit',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_fuselage_cockpit',
        presetId: 'vtol_hull_gunship_xray',
        name: 'Tandem Gunship X-Ray Fuselage',
        seed: 9103,
        geometryParams: { fuselageLen: 3.0, fuselageWidth: 0.70, noseStyle: 2, rampOpen: 0.85, xrayHull: 0.55, liveryTone: 2 },
        baseColor: '#485241',
        accentColor: '#eab308',
        colliderStrategy: 'convex_hull',
        massKg: 1680,
        paddingM: 0.012,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const fuselageLen = gp.fuselageLen ?? 2.8;
    const fuselageWidth = gp.fuselageWidth ?? 0.68;
    const noseStyle = Math.round(gp.noseStyle ?? 0);
    const rampOpen = THREE.MathUtils.clamp(gp.rampOpen ?? 0.65, 0, 1);
    const xrayHull = THREE.MathUtils.clamp(gp.xrayHull ?? 0, 0, 1);
    const liveryTone = Math.round(gp.liveryTone ?? 0);

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildVtolFuselageParts(fuselageLen, fuselageWidth, 0.60, noseStyle);
    const mfdTex = createVtolAvionicsTexture(disposables);

    const hullColors = [0x3c4554, 0xedf2f8, 0x4b5643];
    const accentColors = [0xf59e0b, 0x2563eb, 0xd97706];
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: hullColors[liveryTone] ?? 0x3c4554,
      roughness: liveryTone === 1 ? 0.24 : 0.44,
      metalness: liveryTone === 1 ? 0.22 : 0.56,
      clearcoat: liveryTone === 1 ? 0.72 : 0.25,
      transparent: xrayHull > 0.05,
      opacity: 1 - xrayHull * 0.68,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.36, metalness: 0.78 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1a29, roughness: 0.08, metalness: 0.15, clearcoat: 1.0, transparent: true, opacity: 0.54 });
    const interiorMat = new THREE.MeshStandardMaterial({ color: 0x28303b, roughness: 0.68, metalness: 0.32 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: mfdTex ?? null, emissive: 0x18a0c8, emissiveMap: mfdTex ?? null, emissiveIntensity: 1.4, roughness: 0.15 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: accentColors[liveryTone] ?? 0xf59e0b, roughness: 0.32, metalness: 0.3 });
    const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff2818, emissive: 0xff2200, emissiveIntensity: 2.0 });

    disposables.push(
      built.hullGeo, built.trimDarkGeo, built.canopyGlassGeo, built.cockpitInteriorGeo,
      built.avionicsScreenGeo, built.rampGeo, built.rampHullGeo, built.accentStripeGeo, built.beaconGeo,
      hullMat, trimMat, glassMat, interiorMat, screenMat, stripeMat, beaconMat,
    );

    const root = new THREE.Group();
    root.name = 'vtol_fuselage_cockpit_root';

    const hullTier = new THREE.Group();
    hullTier.name = 'vtol_composite_hull';
    const hm = new THREE.Mesh(built.hullGeo, hullMat);
    hm.castShadow = true;
    hm.receiveShadow = true;
    hullTier.add(hm, new THREE.Mesh(built.trimDarkGeo, trimMat), new THREE.Mesh(built.accentStripeGeo, stripeMat), new THREE.Mesh(built.beaconGeo, beaconMat));

    const canopyTier = new THREE.Group();
    canopyTier.name = 'vtol_canopy_glass';
    canopyTier.add(new THREE.Mesh(built.canopyGlassGeo, glassMat));

    const cockpitTier = new THREE.Group();
    cockpitTier.name = 'vtol_cockpit_avionics';
    cockpitTier.add(new THREE.Mesh(built.cockpitInteriorGeo, interiorMat), new THREE.Mesh(built.avionicsScreenGeo, screenMat));

    const rampGroup = new THREE.Group();
    rampGroup.name = 'vtol_cargo_ramp';
    rampGroup.position.copy(built.rampPivot);
    const rampOuterMesh = new THREE.Mesh(built.rampHullGeo, hullMat);
    const rampMesh = new THREE.Mesh(built.rampGeo, trimMat);
    rampOuterMesh.castShadow = true;
    rampMesh.castShadow = true;
    rampGroup.add(rampOuterMesh, rampMesh);
    const rampAngle = THREE.MathUtils.lerp(built.rampClosedAngleRad, built.rampOpenAngleRad, rampOpen);
    rampGroup.rotation.x = rampAngle;

    root.add(hullTier, canopyTier, cockpitTier, rampGroup);

    return {
      root,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        canopyTier.position.y = explodeM * 0.72;
        cockpitTier.position.y = explodeM * 0.25;
        rampGroup.position.set(built.rampPivot.x, built.rampPivot.y, built.rampPivot.z - explodeM * 0.65);
        rampGroup.rotation.x = THREE.MathUtils.lerp(built.rampClosedAngleRad, built.rampOpenAngleRad, rampOpen);
        beaconMat.emissiveIntensity = 0.4 + Math.pow(Math.max(0, Math.sin(elapsed * 4.5)), 6) * 3.2;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const L = recipe.geometryParams.fuselageLen ?? 2.8;
    const W = recipe.geometryParams.fuselageWidth ?? 0.68;
    return `
  const hull = new THREE.Mesh(new THREE.BoxGeometry(${W.toFixed(2)}, 0.58, ${L.toFixed(2)}), primaryMat);
  hull.position.y = 0.29;
  root.add(hull);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(${(W * 0.42).toFixed(2)}, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), accentMat);
  canopy.position.set(0, 0.52, ${(L * 0.24).toFixed(2)});
  root.add(canopy);`;
  },
};

export const VTOL_WING_EMPENNAGE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'vtol_wing_empennage',
  shortLabel: 'Wing Box, Ailerons & Tail',
  name: 'VTOL NACA-2412 Swept Wing Box, Flaperons & Empennage Tail',
  category: 'Aerospace & VTOL',
  description:
    'Parametric NACA-2412 cambered swept wing assembly with titanium carry-through wingbox, trailing-edge flaperons, nacelle tip trunnions, red/green navigation strobes, optional forward canards, and V-Tail / T-Tail / Twin H-Tail.',
  sliders: [
    { key: 'wingspanM', label: 'Wingspan', min: 2.1, max: 3.6, step: 0.1, unit: 'm' },
    { key: 'wingSweepM', label: 'Wing Sweep', min: -0.36, max: 0.08, step: 0.02, unit: 'm' },
    { key: 'dihedralDeg', label: 'Wing Dihedral', min: -6, max: 8, step: 1, unit: '°' },
    { key: 'tailConfig', label: 'Tail (0=V-Tail 1=T-Tail 2=H-Tail)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'includeCanards', label: 'Forward Canards', min: 0, max: 1, step: 1, unit: '' },
    { key: 'liveryTone', label: 'Finish (0=Slate 1=White 2=Olive)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'vtol_wing_vtail',
      label: 'Swept Wing + V-Tail',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_wing_empennage',
        presetId: 'vtol_wing_vtail',
        name: 'Swept NACA Wing & Butterfly V-Tail',
        seed: 9151,
        geometryParams: { wingspanM: 2.9, wingSweepM: -0.20, dihedralDeg: 2, tailConfig: 0, includeCanards: 0, liveryTone: 0 },
        baseColor: '#424b5a',
        accentColor: '#f59e0b',
        colliderStrategy: 'convex_hull',
        massKg: 620,
        paddingM: 0.012,
      }),
    },
    {
      id: 'vtol_wing_canard_ttail',
      label: 'Canard eVTOL + T-Tail',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_wing_empennage',
        presetId: 'vtol_wing_canard_ttail',
        name: 'Canard eVTOL High-Wing & T-Tail',
        seed: 9152,
        geometryParams: { wingspanM: 3.1, wingSweepM: -0.10, dihedralDeg: 4, tailConfig: 1, includeCanards: 1, liveryTone: 1 },
        baseColor: '#edf1f7',
        accentColor: '#2563eb',
        colliderStrategy: 'convex_hull',
        massKg: 490,
        paddingM: 0.012,
      }),
    },
    {
      id: 'vtol_wing_htail_gunship',
      label: 'Heavy Twin-Fin H-Tail',
      recipe: makeCustomRecipe({
        customAssetId: 'vtol_wing_empennage',
        presetId: 'vtol_wing_htail_gunship',
        name: 'Heavy Assault Wing & Twin-Fin H-Tail',
        seed: 9153,
        geometryParams: { wingspanM: 3.2, wingSweepM: -0.14, dihedralDeg: -2, tailConfig: 2, includeCanards: 0, liveryTone: 2 },
        baseColor: '#4b5643',
        accentColor: '#eab308',
        colliderStrategy: 'convex_hull',
        massKg: 780,
        paddingM: 0.012,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const wingspanM = gp.wingspanM ?? 2.9;
    const wingSweepM = gp.wingSweepM ?? -0.20;
    const dihedralDeg = gp.dihedralDeg ?? 2;
    const tailConfig = Math.round(gp.tailConfig ?? 0);
    const includeCanards = (gp.includeCanards ?? 0) >= 0.5;
    const liveryTone = Math.round(gp.liveryTone ?? 0);

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildVtolWingEmpennageParts({
      halfSpan: wingspanM * 0.5,
      wingRootY: 0.32,
      wingRootZ: 0.35,
      rootChord: 0.52,
      tipChord: 0.28,
      sweepZ: wingSweepM,
      dihedralDeg,
      tailConfig,
      tailRootZ: -0.95,
      tailRootY: 0.24,
      includeCanards,
    });

    // Connecting central titanium tail boom spine so standalone wing + tail is physically joined!
    const boomGeo = makeChamferedBoxGeo(0.18, 0.14, 1.48, 0.024, 1);
    boomGeo.translate(0, 0.28, -0.32);

    const skinColors = [0x424b5a, 0xedf2f8, 0x4b5643];
    const ctrlColors = [0x262d38, 0x2563eb, 0x2f382b];
    const skinMat = new THREE.MeshPhysicalMaterial({ color: skinColors[liveryTone] ?? 0x424b5a, roughness: liveryTone === 1 ? 0.24 : 0.42, metalness: liveryTone === 1 ? 0.22 : 0.54, clearcoat: 0.35 });
    const ctrlMat = new THREE.MeshStandardMaterial({ color: ctrlColors[liveryTone] ?? 0x262d38, roughness: 0.36, metalness: 0.62 });
    const structMat = new THREE.MeshStandardMaterial({ color: 0x6b7485, roughness: 0.30, metalness: 0.84 });
    const portMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1e1e, emissiveIntensity: 2.2 });
    const stbdMat = new THREE.MeshStandardMaterial({ color: 0x22e568, emissive: 0x10d85a, emissiveIntensity: 2.2 });

    disposables.push(
      built.wingSkinGeo, built.controlSurfaceGeo, built.structuralGeo, built.portStrobeGeo, built.stbdStrobeGeo, boomGeo,
      skinMat, ctrlMat, structMat, portMat, stbdMat,
    );

    const root = new THREE.Group();
    root.name = 'vtol_wing_empennage_root';

    const skinTier = new THREE.Group();
    skinTier.name = 'vtol_airfoil_skin';
    const sm = new THREE.Mesh(built.wingSkinGeo, skinMat);
    sm.castShadow = true;
    sm.receiveShadow = true;
    skinTier.add(sm, new THREE.Mesh(built.portStrobeGeo, portMat), new THREE.Mesh(built.stbdStrobeGeo, stbdMat));

    const ctrlTier = new THREE.Group();
    ctrlTier.name = 'vtol_flaperons_controls';
    ctrlTier.add(new THREE.Mesh(built.controlSurfaceGeo, ctrlMat));

    const sparTier = new THREE.Group();
    sparTier.name = 'vtol_titanium_wingbox';
    const bm = new THREE.Mesh(boomGeo, structMat);
    bm.castShadow = true;
    sparTier.add(new THREE.Mesh(built.structuralGeo, structMat), bm);

    root.add(skinTier, ctrlTier, sparTier);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        ctrlTier.position.z = -explodeM * 0.55;
        sparTier.position.y = -explodeM * 0.45;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const span = recipe.geometryParams.wingspanM ?? 2.9;
    return `
  const wing = new THREE.Mesh(new THREE.BoxGeometry(${span.toFixed(2)}, 0.07, 0.46), primaryMat);
  wing.position.set(0, 0.30, 0.32);
  root.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.26), secondaryMat);
  tail.position.set(0, 0.32, -0.95);
  root.add(tail);`;
  },
};
