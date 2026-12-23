import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeCustomRecipe } from './recipeHelper';
import { makeChamferedBoxGeo, makeHydraulicHoseGeo } from './heavyEquipmentMath';
import { buildLoftedChineHullGeo, FuselageStation } from './vtolHardpoints';
import { createVtolAvionicsTexture } from './vtolFuselageWing';

export interface HeliArticulatedDoorParts {
  isGunshipGullwing: boolean;
  // Civil / SAR / Utility / NOTAR: Aft sliding passenger doors (local origin at closed flank x=0, y=0, z=0; shifted to ±(hw + step))
  slidingDoorFrameGeo: THREE.BufferGeometry;
  slidingDoorGlassGeo: THREE.BufferGeometry;
  slidingDoorTrimGeo: THREE.BufferGeometry;
  slidingBaseX: number;
  slidingMaxTravelZ: number;
  // Civil / SAR / Utility / NOTAR: Forward-hinged front cockpit doors (local origin at A-pillar hinge line!)
  frontDoorFrameGeo: THREE.BufferGeometry;
  frontDoorGlassGeo: THREE.BufferGeometry;
  frontDoorHingeX: number;
  frontDoorHingeZ: number;
  // Gunship Coaxial (Ka-52 style): Upward-opening armored Gullwing canopy doors (local origin at roof spine hinge!)
  gullwingPortFrameGeo: THREE.BufferGeometry;
  gullwingPortGlassGeo: THREE.BufferGeometry;
  gullwingStbdFrameGeo: THREE.BufferGeometry;
  gullwingStbdGlassGeo: THREE.BufferGeometry;
  gullwingHingeX: number;
  gullwingHingeY: number;
  gullwingHingeZ: number;
}

export interface HeliCabinParts {
  hullGeo: THREE.BufferGeometry;
  canopyGlassGeo: THREE.BufferGeometry;
  trimDarkGeo: THREE.BufferGeometry;
  interiorSeatsGeo: THREE.BufferGeometry;
  mfdScreenGeo: THREE.BufferGeometry;
  exhaustInconelGeo: THREE.BufferGeometry;
  accentStripeGeo: THREE.BufferGeometry;
  turbineBayCoreGeo: THREE.BufferGeometry;
  doors: HeliArticulatedDoorParts;
}

/**
 * Positive-determinant (det = +1) framed helicopter door panel with a true CW THREE.Path window cutout!
 * Sketch in (x_2d = +Z, y_2d = +Y), center thickness, and rotateY(-Math.PI / 2).
 */
function buildFramedWindowDoorPanel(opts: {
  zMin: number;
  zMax: number;
  yMin: number;
  yMax: number;
  winZMin: number;
  winZMax: number;
  winYMin: number;
  winYMax: number;
  thickness: number;
}): { frameGeo: THREE.BufferGeometry; glassGeo: THREE.BufferGeometry } {
  const outer = new THREE.Shape();
  outer.moveTo(opts.zMin, opts.yMin);
  outer.lineTo(opts.zMax, opts.yMin);
  outer.lineTo(opts.zMax, opts.yMax);
  outer.lineTo(opts.zMin, opts.yMax);
  outer.closePath();

  // CW interior window aperture hole
  const hole = new THREE.Path();
  hole.moveTo(opts.winZMin, opts.winYMin);
  hole.lineTo(opts.winZMin, opts.winYMax);
  hole.lineTo(opts.winZMax, opts.winYMax);
  hole.lineTo(opts.winZMax, opts.winYMin);
  hole.closePath();
  outer.holes.push(hole);

  const bev = 0.0045;
  const depth = Math.max(0.008, opts.thickness - bev * 2);
  const frameGeo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 1,
    curveSegments: 4,
  });
  frameGeo.translate(0, 0, -depth * 0.5);
  frameGeo.rotateY(-Math.PI / 2);

  const winW = Math.max(0.02, opts.winZMax - opts.winZMin + 0.006);
  const winH = Math.max(0.02, opts.winYMax - opts.winYMin + 0.006);
  const glassGeo = new THREE.BoxGeometry(0.009, winH, winW);
  glassGeo.translate(
    0,
    (opts.winYMin + opts.winYMax) * 0.5,
    (opts.winZMin + opts.winZMax) * 0.5,
  );

  return { frameGeo, glassGeo };
}

/**
 * Reusable Open-Aperture Aerodynamic Helicopter Cabin Fuselage, Chin-Glass Cockpit,
 * Overhead Twin-Turboshaft Cowling, Hinged Cockpit Doors + Cantilevered Track Sliding Passenger Doors
 * (or Armored Upward-Opening Gullwing Canopy Doors on Coaxial Gunship).
 */
export function buildHeliCabinFuselageParts(
  cabinLen: number,
  cabinWidth: number,
  cabinHeight: number,
  isGunship: boolean,
): HeliCabinParts {
  const hw = cabinWidth * 0.5;
  const hh = cabinHeight * 0.5;

  const hullParts: THREE.BufferGeometry[] = [];
  const glassParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const interiorParts: THREE.BufferGeometry[] = [];
  const exhaustParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];
  const coreParts: THREE.BufferGeometry[] = [];

  // 1. Forward Aerodynamic Lower Nose Cowl (+0.54*L back to +0.25*L, rising only to glare-shield height so windshield is truly open!)
  const noseStations: FuselageStation[] = [
    { z: cabinLen * 0.54, yCenter: cabinHeight * 0.22, halfW: hw * 0.24, halfH: cabinHeight * 0.12, chineBias: -0.22 },
    { z: cabinLen * 0.43, yCenter: cabinHeight * 0.25, halfW: hw * 0.72, halfH: cabinHeight * 0.22, chineBias: -0.14 },
    { z: cabinLen * 0.25, yCenter: cabinHeight * 0.25, halfW: hw * 0.96, halfH: cabinHeight * 0.24, chineBias: -0.06 },
  ];
  hullParts.push(buildLoftedChineHullGeo(noseStations));

  // 2. Open-Aperture Mid-Cabin Structural Floor Tub, Rocker Sills, Roof Deck & B-Pillar Door Jambs (+0.26*L back to -0.24*L)
  const floorTub = makeChamferedBoxGeo(cabinWidth * 0.96, 0.105, cabinLen * 0.52, 0.024, 2);
  floorTub.translate(0, 0.052, cabinLen * 0.01);
  hullParts.push(floorTub);

  const roofDeck = makeChamferedBoxGeo(cabinWidth * 0.92, 0.072, cabinLen * 0.51, 0.020, 2);
  roofDeck.translate(0, cabinHeight - 0.036, cabinLen * 0.005);
  hullParts.push(roofDeck);

  // Rear cabin bulkhead wall separating passenger bay from tailboom transmission bay
  const aftBulkhead = makeChamferedBoxGeo(cabinWidth * 0.90, cabinHeight * 0.84, 0.045, 0.012, 1);
  aftBulkhead.translate(0, cabinHeight * 0.50, -cabinLen * 0.235);
  interiorParts.push(aftBulkhead);

  // 3. Aft Tapered Clamshell Tailcone Fairing (-0.23*L back to -0.56*L)
  const aftStations: FuselageStation[] = [
    { z: -cabinLen * 0.23, yCenter: cabinHeight * 0.50, halfW: hw * 0.96, halfH: hh * 0.96, chineBias: 0.02 },
    { z: -cabinLen * 0.34, yCenter: cabinHeight * 0.53, halfW: hw * 0.78, halfH: hh * 0.84, chineBias: 0.06 },
    { z: -cabinLen * 0.46, yCenter: cabinHeight * 0.59, halfW: hw * 0.54, halfH: hh * 0.62, chineBias: 0.12 },
    { z: -cabinLen * 0.56, yCenter: cabinHeight * 0.63, halfW: hw * 0.28, halfH: hh * 0.34, chineBias: 0.15 },
  ];
  hullParts.push(buildLoftedChineHullGeo(aftStations));

  for (const sgn of [-1, 1]) {
    // Lower rocker door sill along open doorway threshold
    const sill = makeChamferedBoxGeo(0.050, 0.082, cabinLen * 0.50, 0.010, 1);
    sill.translate(sgn * (hw - 0.024), 0.105, cabinLen * 0.01);
    hullParts.push(sill);

    // Slanted structural A-pillar framing the panoramic windshield & front door hinge
    const aPillar = makeChamferedBoxGeo(0.036, cabinHeight * 0.56, 0.042, 0.006, 1);
    aPillar.rotateX(-0.24);
    aPillar.translate(sgn * (hw - 0.022), cabinHeight * 0.70, cabinLen * 0.245);
    trimParts.push(aPillar);

    if (isGunship) {
      // Armored ballistic lower cheek tubs up to waist sill (gullwing canopy doors seal upper half!)
      const armorCheek = makeChamferedBoxGeo(0.044, cabinHeight * 0.36, cabinLen * 0.48, 0.010, 1);
      armorCheek.translate(sgn * (hw - 0.022), cabinHeight * 0.28, cabinLen * 0.01);
      hullParts.push(armorCheek);

      // Livery accent stripe along armored cheek chine
      const stripe = makeChamferedBoxGeo(0.016, 0.052, cabinLen * 0.46, 0.004, 1);
      stripe.translate(sgn * (hw + 0.002), cabinHeight * 0.30, cabinLen * 0.01);
      accentParts.push(stripe);
    } else {
      // Vertical B-Pillar separating Front Cockpit Doorway [+0.05*L..+0.24*L] from Aft Sliding Passenger Doorway [-0.23*L..+0.02*L]
      const bPillar = makeChamferedBoxGeo(0.040, cabinHeight - 0.15, 0.046, 0.007, 1);
      bPillar.translate(sgn * (hw - 0.020), cabinHeight * 0.515, cabinLen * 0.035);
      hullParts.push(bPillar);

      // Upper & lower horizontal anodized sliding-door guide tracks (cantilevered back along aft clamshell with standoff brackets!)
      for (const railY of [0.132, cabinHeight - 0.055]) {
        const rail = new THREE.CylinderGeometry(0.0085, 0.0085, cabinLen * 0.50, 8);
        rail.rotateX(Math.PI / 2);
        rail.translate(sgn * (hw + 0.022), railY, -cabinLen * 0.22);
        trimParts.push(rail);

        // Standoff outrigger brackets anchoring rear portion of straight guide track to the tapered tailcone!
        for (const bz of [-cabinLen * 0.25, -cabinLen * 0.35, -cabinLen * 0.45]) {
          const brkW = bz < -cabinLen * 0.40 ? 0.14 : bz < -cabinLen * 0.30 ? 0.08 : 0.035;
          const brk = makeChamferedBoxGeo(brkW, 0.016, 0.024, 0.003, 1);
          brk.translate(sgn * (hw + 0.022 - brkW * 0.5), railY, bz);
          trimParts.push(brk);
        }
      }

      // Livery accent chevrons on nose & aft tailcone flanks (clear of open doorways!)
      const noseStripe = makeChamferedBoxGeo(0.016, 0.050, cabinLen * 0.18, 0.004, 1);
      noseStripe.translate(sgn * (hw * 0.88), cabinHeight * 0.24, cabinLen * 0.34);
      accentParts.push(noseStripe);

      const aftStripe = makeChamferedBoxGeo(0.016, 0.056, cabinLen * 0.22, 0.004, 1);
      aftStripe.rotateY(-sgn * 0.22);
      aftStripe.translate(sgn * (hw * 0.78), cabinHeight * 0.48, -cabinLen * 0.34);
      accentParts.push(aftStripe);
    }
  }

  // 4. Overhead Twin-Turboshaft Transmission Doghouse Cowling, Intakes & Inconel Exhausts
  const cowl = makeChamferedBoxGeo(cabinWidth * 0.58, 0.20, cabinLen * 0.56, 0.045, 2);
  cowl.translate(0, cabinHeight + 0.06, -cabinLen * 0.05);
  hullParts.push(cowl);

  for (const sgn of [-1, 1]) {
    const intake = new THREE.CylinderGeometry(0.062, 0.072, 0.24, 12);
    intake.rotateX(Math.PI / 2);
    intake.translate(sgn * (cabinWidth * 0.21), cabinHeight + 0.08, cabinLen * 0.19);
    trimParts.push(intake);

    const exhaust = new THREE.CylinderGeometry(0.050, 0.066, 0.26, 12);
    exhaust.rotateX(Math.PI / 2);
    exhaust.rotateY(sgn * 0.22);
    exhaust.translate(sgn * (cabinWidth * 0.20), cabinHeight + 0.07, -cabinLen * 0.32);
    exhaustParts.push(exhaust);
  }

  // 5. Panoramic Curved Windshield + Center Mullion + Lower Chin Observation Windows
  // Open cylindrical-dome canopy windshield arching smoothly from glare shield (+0.44*L, y=0.45*H) up to roof brow (+0.23*L, y=0.96*H)
  const windshield = new THREE.SphereGeometry(hw * 0.95, 20, 12, 0, Math.PI, 0.08, Math.PI * 0.46);
  windshield.rotateX(-Math.PI * 0.5);
  windshield.scale(1.0, 0.88, 0.86);
  windshield.rotateX(0.38);
  windshield.translate(0, cabinHeight * 0.50, cabinLen * 0.24);
  glassParts.push(windshield);

  const mullion = makeChamferedBoxGeo(0.024, cabinHeight * 0.56, 0.032, 0.004, 1);
  mullion.rotateX(-0.62);
  mullion.translate(0, cabinHeight * 0.72, cabinLen * 0.34);
  trimParts.push(mullion);

  for (const sgn of [-1, 1]) {
    const chinWin = makeChamferedBoxGeo(hw * 0.42, cabinHeight * 0.15, 0.20, 0.010, 1);
    chinWin.rotateX(-0.28);
    chinWin.translate(sgn * hw * 0.42, cabinHeight * 0.22, cabinLen * 0.44);
    glassParts.push(chinWin);
  }

  // 6. Articulated Doors (True CW Window Hole Cutouts + Integrated Moving Window Glass!)
  // A. Civil / SAR / Utility / NOTAR: Aft Sliding Passenger Doors + Front Hinged Cockpit Doors
  const slideZMin = -cabinLen * 0.232;
  const slideZMax = cabinLen * 0.014;
  const doorYMin = 0.138;
  const doorYMax = cabinHeight - 0.062;

  const slidingBuilt = buildFramedWindowDoorPanel({
    zMin: slideZMin,
    zMax: slideZMax,
    yMin: doorYMin,
    yMax: doorYMax,
    winZMin: slideZMin + 0.042,
    winZMax: slideZMax - 0.042,
    winYMin: cabinHeight * 0.46,
    winYMax: doorYMax - 0.042,
    thickness: 0.028,
  });

  const slideTrimList: THREE.BufferGeometry[] = [];
  // Exterior D-handle + upper/lower roller track carriages attached to the sliding door
  const dHandle = makeChamferedBoxGeo(0.028, 0.085, 0.022, 0.004, 1);
  dHandle.translate(0, cabinHeight * 0.42, slideZMax - 0.032);
  slideTrimList.push(dHandle);
  for (const rz of [slideZMin + 0.03, slideZMax - 0.03]) {
    for (const ry of [doorYMin - 0.006, doorYMax + 0.006]) {
      const roller = makeChamferedBoxGeo(0.034, 0.020, 0.036, 0.003, 1);
      roller.translate(0, ry, rz);
      slideTrimList.push(roller);
    }
  }
  const slidingDoorTrimGeo = mergeStaticGeometries(slideTrimList);

  // Front Hinged Cockpit Door authored around its forward A-pillar hinge line (z_hinge = +0.238 * cabinLen)
  const frontHingeZ = cabinLen * 0.238;
  const frontDoorLen = cabinLen * 0.184; // spans [0 .. -0.184*L] relative to hinge -> [+0.054*L .. +0.238*L] in cabin!
  const frontBuilt = buildFramedWindowDoorPanel({
    zMin: -frontDoorLen,
    zMax: 0,
    yMin: doorYMin,
    yMax: doorYMax,
    winZMin: -frontDoorLen + 0.035,
    winZMax: -0.032,
    winYMin: cabinHeight * 0.42,
    winYMax: doorYMax - 0.040,
    thickness: 0.026,
  });

  // B. Coaxial Gunship (Ka-52 style): Upward-Hinged Armored Gullwing Canopy Doors
  const gullHingeX = hw * 0.56;
  const gullHingeY = cabinHeight - 0.036;
  const gullHingeZ = cabinLen * 0.02;
  const gullLen = cabinLen * 0.44;
  const gullSpan = cabinHeight * 0.52;
  const gullBaseBuilt = buildFramedWindowDoorPanel({
    zMin: -gullLen * 0.5,
    zMax: gullLen * 0.5,
    yMin: -gullSpan,
    yMax: 0,
    winZMin: -gullLen * 0.42,
    winZMax: gullLen * 0.42,
    winYMin: -gullSpan * 0.84,
    winYMax: -0.042,
    thickness: 0.028,
  });
  // Tilt port (+X) and starboard (-X) gullwing leaves outward from roof spine hinge down to armored waist cheek
  const gullTiltAngle = Math.atan2(hw * 0.42, gullSpan);
  const gullwingPortFrameGeo = gullBaseBuilt.frameGeo.clone();
  gullwingPortFrameGeo.rotateZ(gullTiltAngle);
  const gullwingPortGlassGeo = gullBaseBuilt.glassGeo.clone();
  gullwingPortGlassGeo.rotateZ(gullTiltAngle);

  const gullwingStbdFrameGeo = gullBaseBuilt.frameGeo;
  gullwingStbdFrameGeo.rotateZ(-gullTiltAngle);
  const gullwingStbdGlassGeo = gullBaseBuilt.glassGeo;
  gullwingStbdGlassGeo.rotateZ(-gullTiltAngle);

  // 7. Open-Cabin Interior: 4 Crashworthy Seats w/ Harnesses, Pedals, Dual Cyclics, Collective & Glowing MFD Console!
  const consolePedestal = makeChamferedBoxGeo(cabinWidth * 0.58, 0.20, 0.16, 0.016, 1);
  consolePedestal.translate(0, 0.22, cabinLen * 0.30);
  interiorParts.push(consolePedestal);

  const centerTunnel = makeChamferedBoxGeo(0.11, 0.09, cabinLen * 0.26, 0.012, 1);
  centerTunnel.translate(0, 0.14, cabinLen * 0.18);
  interiorParts.push(centerTunnel);

  const mfdScreenGeo = new THREE.PlaneGeometry(cabinWidth * 0.48, 0.105);
  mfdScreenGeo.rotateY(Math.PI);
  mfdScreenGeo.rotateX(0.32);
  mfdScreenGeo.translate(0, 0.26, cabinLen * 0.218);

  const pilotZ = cabinLen * 0.14;
  const paxZ = -cabinLen * 0.12;
  const seatPositions: Array<[number, number]> = [
    [-0.165, pilotZ],
    [0.165, pilotZ],
    [-0.17, paxZ],
    [0.17, paxZ],
  ];
  for (const [sx, sz] of seatPositions) {
    // Energy-attenuating seat base frame + contoured seat cushion (top at y = 0.18 matching VRM sit_bone!)
    const legFrame = makeChamferedBoxGeo(0.16, 0.075, 0.16, 0.008, 1);
    legFrame.translate(sx, 0.11, sz);
    trimParts.push(legFrame);

    const pan = makeChamferedBoxGeo(0.195, 0.042, 0.195, 0.010, 1);
    pan.translate(sx, 0.16, sz);
    interiorParts.push(pan);

    const back = makeChamferedBoxGeo(0.185, 0.27, 0.042, 0.010, 1);
    back.rotateX(-0.14);
    back.translate(sx, 0.31, sz - 0.088);
    interiorParts.push(back);

    const headrest = makeChamferedBoxGeo(0.12, 0.075, 0.038, 0.010, 1);
    headrest.translate(sx, 0.47, sz - 0.108);
    interiorParts.push(headrest);

    // 4-point tactical harness shoulder straps
    for (const hs of [-0.045, 0.045]) {
      const strap = makeChamferedBoxGeo(0.022, 0.24, 0.012, 0.002, 1);
      strap.rotateX(-0.14);
      strap.translate(sx + hs, 0.31, sz - 0.064);
      accentParts.push(strap);
    }
  }

  // Dual Pilot & Copilot Cyclic Sticks, Pilot Collective Lever & Anti-Torque Pedals
  for (const cx of [-0.165, 0.165]) {
    const cyclic = new THREE.CylinderGeometry(0.008, 0.010, 0.20, 8);
    cyclic.rotateX(-0.14);
    cyclic.translate(cx, 0.24, pilotZ + 0.14);
    trimParts.push(cyclic);

    for (const px of [-0.055, 0.055]) {
      const pedal = makeChamferedBoxGeo(0.052, 0.038, 0.018, 0.003, 1);
      pedal.rotateX(-0.35);
      pedal.translate(cx + px, 0.13, pilotZ + 0.27);
      trimParts.push(pedal);
    }
  }

  const collective = new THREE.CylinderGeometry(0.009, 0.011, 0.21, 8);
  collective.rotateX(0.66);
  collective.translate(-0.045, 0.21, pilotZ + 0.08);
  trimParts.push(collective);

  // 8. Wire-Strike Protection System (WSPS) Top & Bottom Cable Cutters
  const wspsTop = makeChamferedBoxGeo(0.016, 0.12, 0.14, 0.003, 1);
  wspsTop.rotateX(-0.45);
  wspsTop.translate(0, cabinHeight + 0.06, cabinLen * 0.29);
  trimParts.push(wspsTop);

  const wspsBot = makeChamferedBoxGeo(0.016, 0.10, 0.12, 0.003, 1);
  wspsBot.rotateX(0.42);
  wspsBot.translate(0, 0.03, cabinLen * 0.36);
  trimParts.push(wspsBot);

  // 9. Internal Twin Turboshaft Gearbox & Belly Fuel Cell (revealed in Hull X-Ray Cutaway!)
  const mainGbox = makeChamferedBoxGeo(0.24, 0.18, 0.26, 0.02, 1);
  mainGbox.translate(0, cabinHeight + 0.02, 0.08);
  coreParts.push(mainGbox);

  for (const sgn of [-1, 1]) {
    const turb = new THREE.CylinderGeometry(0.056, 0.066, 0.42, 12);
    turb.rotateX(Math.PI / 2);
    turb.translate(sgn * 0.13, cabinHeight + 0.04, -0.14);
    coreParts.push(turb);
  }
  const fuelCell = makeChamferedBoxGeo(cabinWidth * 0.68, 0.075, cabinLen * 0.42, 0.014, 1);
  fuelCell.translate(0, 0.052, -0.02);
  coreParts.push(fuelCell);

  if (isGunship) {
    // Chin-mounted 30mm Shipunov-class autocannon turret barrel on starboard side
    const gunBarrel = new THREE.CylinderGeometry(0.016, 0.020, 0.48, 10);
    gunBarrel.rotateX(Math.PI / 2);
    gunBarrel.translate(-0.22, 0.08, cabinLen * 0.42);
    trimParts.push(gunBarrel);
  }

  return {
    hullGeo: mergeStaticGeometries(hullParts),
    canopyGlassGeo: mergeStaticGeometries(glassParts),
    trimDarkGeo: mergeStaticGeometries(trimParts),
    interiorSeatsGeo: mergeStaticGeometries(interiorParts),
    mfdScreenGeo,
    exhaustInconelGeo: mergeStaticGeometries(exhaustParts),
    accentStripeGeo: mergeStaticGeometries(accentParts),
    turbineBayCoreGeo: mergeStaticGeometries(coreParts),
    doors: {
      isGunshipGullwing: isGunship,
      slidingDoorFrameGeo: slidingBuilt.frameGeo,
      slidingDoorGlassGeo: slidingBuilt.glassGeo,
      slidingDoorTrimGeo,
      slidingBaseX: hw - 0.008,
      slidingMaxTravelZ: cabinLen * 0.245,
      frontDoorFrameGeo: frontBuilt.frameGeo,
      frontDoorGlassGeo: frontBuilt.glassGeo,
      frontDoorHingeX: hw - 0.010,
      frontDoorHingeZ: frontHingeZ,
      gullwingPortFrameGeo,
      gullwingPortGlassGeo,
      gullwingStbdFrameGeo,
      gullwingStbdGlassGeo,
      gullwingHingeX: gullHingeX,
      gullwingHingeY: gullHingeY,
      gullwingHingeZ: gullHingeZ,
    },
  };
}

export interface HeliSkidsMissionParts {
  skidStructureGeo: THREE.BufferGeometry;
  rubberTiresGeo: THREE.BufferGeometry;
  missionPodsGeo: THREE.BufferGeometry;
  accentTrimGeo: THREE.BufferGeometry;
  lensGeo: THREE.BufferGeometry;
}

/**
 * Reusable Helicopter Landing Skids / Wheeled Oleo Sponsons + SAR Hoist & Tactical Stub Wings.
 */
export function buildHeliSkidsMissionParts(opts: {
  gearMode: number; // 0 = Tubular Skids w/ Bear-Paws, 1 = Wheeled Oleo Sponsons
  missionKit: number; // 0 = SAR Hoist & Searchlight, 1 = Tactical Stub Wings & Pods, 2 = Clean Executive
  skidWidth: number;
  skidLength: number;
  bellyY: number;
  roofHoistPos: THREE.Vector3;
  chinSensorPos: THREE.Vector3;
  stubWingRootPos: THREE.Vector3;
}): HeliSkidsMissionParts {
  const structParts: THREE.BufferGeometry[] = [];
  const rubberParts: THREE.BufferGeometry[] = [];
  const podParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];
  const lensParts: THREE.BufferGeometry[] = [];

  const halfW = opts.skidWidth * 0.5;
  const halfL = opts.skidLength * 0.5;

  if (opts.gearMode === 0) {
    // Swept Tubular Landing Skids with curved ski tips, twin arched cross-tubes & bear-paw snow pads
    for (const sgn of [-1, 1]) {
      const skidPts = [
        new THREE.Vector3(sgn * halfW, 0.09, halfL + 0.12),
        new THREE.Vector3(sgn * halfW, 0.025, halfL - 0.04),
        new THREE.Vector3(sgn * halfW, 0.025, 0),
        new THREE.Vector3(sgn * halfW, 0.025, -halfL),
      ];
      structParts.push(makeHydraulicHoseGeo(skidPts, 0.022, 18));

      // Step board
      const step = makeChamferedBoxGeo(0.06, 0.012, halfL * 0.85, 0.003, 1);
      step.translate(sgn * (halfW - 0.03), 0.14, 0.05);
      structParts.push(step);

      // Bear-paw aft tundra pads
      const paw = makeChamferedBoxGeo(0.14, 0.014, 0.18, 0.004, 1);
      paw.translate(sgn * halfW, 0.008, -halfL * 0.72);
      rubberParts.push(paw);
    }

    // Twin arched cross-tubes bridging belly to left/right skids
    for (const cz of [halfL * 0.44, -halfL * 0.42]) {
      const archPts = [
        new THREE.Vector3(-halfW, 0.026, cz),
        new THREE.Vector3(-halfW * 0.74, opts.bellyY * 0.76, cz),
        new THREE.Vector3(-halfW * 0.38, opts.bellyY + 0.03, cz),
        new THREE.Vector3(halfW * 0.38, opts.bellyY + 0.03, cz),
        new THREE.Vector3(halfW * 0.74, opts.bellyY * 0.76, cz),
        new THREE.Vector3(halfW, 0.026, cz),
      ];
      structParts.push(makeHydraulicHoseGeo(archPts, 0.020, 16));
    }
  } else {
    // Wheeled Oleo Sponsons + Tricycle Main & Nose Landing Gear (Gunship / Heavy SAR)
    for (const sgn of [-1, 1]) {
      const sponson = makeChamferedBoxGeo(0.18, 0.15, 0.56, 0.024, 2);
      sponson.translate(sgn * (halfW * 0.76), opts.bellyY + 0.08, -0.10);
      podParts.push(sponson);

      const leg = new THREE.CylinderGeometry(0.022, 0.018, opts.bellyY, 10);
      leg.translate(sgn * (halfW * 0.82), opts.bellyY * 0.5 + 0.06, -0.16);
      structParts.push(leg);

      const tire = new THREE.TorusGeometry(0.095, 0.036, 10, 18);
      tire.rotateY(Math.PI / 2);
      tire.translate(sgn * (halfW * 0.82), 0.125, -0.16);
      rubberParts.push(tire);
    }
    // Nose oleo strut + twin nose wheels
    const noseLeg = new THREE.CylinderGeometry(0.018, 0.016, opts.bellyY * 0.92, 10);
    noseLeg.translate(0, opts.bellyY * 0.48 + 0.05, halfL * 0.82);
    structParts.push(noseLeg);
    for (const ws of [-0.042, 0.042]) {
      const nt = new THREE.TorusGeometry(0.072, 0.028, 8, 16);
      nt.rotateY(Math.PI / 2);
      nt.translate(ws, 0.098, halfL * 0.82);
      rubberParts.push(nt);
    }
  }

  // Mission Kit Attachments
  if (opts.missionKit === 0) {
    // SAR Roof Rescue Hoist Crane + Chin Nightsun Searchlight / FLIR
    const arm = makeChamferedBoxGeo(0.22, 0.045, 0.065, 0.008, 1);
    arm.translate(opts.roofHoistPos.x - 0.06, opts.roofHoistPos.y, opts.roofHoistPos.z);
    podParts.push(arm);

    const winchDrum = new THREE.CylinderGeometry(0.055, 0.055, 0.14, 14);
    winchDrum.rotateX(Math.PI / 2);
    winchDrum.translate(opts.roofHoistPos.x + 0.03, opts.roofHoistPos.y - 0.02, opts.roofHoistPos.z);
    accentParts.push(winchDrum);

    const lightPod = new THREE.SphereGeometry(0.072, 14, 10);
    lightPod.translate(opts.chinSensorPos.x, opts.chinSensorPos.y, opts.chinSensorPos.z);
    podParts.push(lightPod);

    const lens = new THREE.CylinderGeometry(0.046, 0.046, 0.025, 14);
    lens.rotateX(Math.PI / 2);
    lens.translate(opts.chinSensorPos.x, opts.chinSensorPos.y - 0.01, opts.chinSensorPos.z + 0.068);
    lensParts.push(lens);
  } else if (opts.missionKit === 1) {
    // Tactical Stub Wings + 4-Pylon Rocket / Sensor Pods + Chin EO/IR FLIR Ball
    const wing = makeChamferedBoxGeo(1.48, 0.062, 0.28, 0.014, 1);
    wing.translate(opts.stubWingRootPos.x, opts.stubWingRootPos.y, opts.stubWingRootPos.z);
    podParts.push(wing);

    for (const px of [-0.62, -0.44, 0.44, 0.62]) {
      const pylon = makeChamferedBoxGeo(0.036, 0.09, 0.18, 0.006, 1);
      pylon.translate(px, opts.stubWingRootPos.y - 0.06, opts.stubWingRootPos.z);
      structParts.push(pylon);

      const pod = new THREE.CylinderGeometry(0.056, 0.056, 0.42, 12);
      pod.rotateX(Math.PI / 2);
      pod.translate(px, opts.stubWingRootPos.y - 0.13, opts.stubWingRootPos.z + 0.02);
      podParts.push(pod);

      const cap = new THREE.CylinderGeometry(0.058, 0.058, 0.032, 12);
      cap.rotateX(Math.PI / 2);
      cap.translate(px, opts.stubWingRootPos.y - 0.13, opts.stubWingRootPos.z + 0.22);
      accentParts.push(cap);
    }

    const flirBall = new THREE.SphereGeometry(0.088, 14, 10);
    flirBall.translate(opts.chinSensorPos.x, opts.chinSensorPos.y, opts.chinSensorPos.z);
    podParts.push(flirBall);

    const lens = new THREE.CylinderGeometry(0.036, 0.036, 0.025, 12);
    lens.rotateX(Math.PI / 2);
    lens.translate(opts.chinSensorPos.x, opts.chinSensorPos.y - 0.01, opts.chinSensorPos.z + 0.082);
    lensParts.push(lens);
  }

  return {
    skidStructureGeo: mergeStaticGeometries(structParts),
    rubberTiresGeo: rubberParts.length > 0 ? mergeStaticGeometries(rubberParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    missionPodsGeo: podParts.length > 0 ? mergeStaticGeometries(podParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    accentTrimGeo: accentParts.length > 0 ? mergeStaticGeometries(accentParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    lensGeo: lensParts.length > 0 ? mergeStaticGeometries(lensParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
  };
}

/**
 * Standalone Helicopter Sub-Part 3: Cabin Fuselage & Glass Cockpit
 */
export const HELI_CABIN_FUSELAGE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'heli_cabin_fuselage',
  shortLabel: 'Cabin Fuselage & Cockpit',
  name: 'Helicopter Aerodynamic Cabin & Glass Cockpit',
  category: 'Rotorcraft & Helicopter',
  description:
    'Multi-station teardrop helicopter fuselage with chin observation glass, overhead twin-turboshaft cowling, sliding cabin doors, glowing MFD cockpit, 4-seat pilot/copilot/passenger interior, wire cutters, and Hull X-Ray cutaway.',
  sliders: [
    { key: 'cabinLen', label: 'Cabin Length', min: 1.5, max: 2.1, step: 0.05, unit: 'm' },
    { key: 'cabinWidth', label: 'Cabin Width', min: 0.62, max: 0.84, step: 0.02, unit: 'm' },
    { key: 'doorOpen', label: 'Cabin Doors Open', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'xray', label: 'Hull X-Ray Cutaway', min: 0, max: 1, step: 0.1, unit: 'x' },
    {
      key: 'gunshipTrim',
      label: 'Door / Hull Variant',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'SAR Sliding + Hinged' },
        { value: 1, label: 'Gunship Gullwing' },
      ],
    },
    {
      key: 'liveryTone',
      label: 'Livery',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'SAR Red' },
        { value: 1, label: 'Marine Slate' },
        { value: 2, label: 'CARC Olive' },
      ],
    },
  ],
  presets: [
    {
      id: 'heli_cabin_sar',
      label: 'SAR Medevac Cabin',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_cabin_fuselage',
        presetId: 'heli_cabin_sar',
        name: 'SAR Medevac Cabin Fuselage',
        seed: 9121,
        geometryParams: { cabinLen: 1.76, cabinWidth: 0.72, doorOpen: 0.65, xray: 0, gunshipTrim: 0, liveryTone: 0 },
        baseColor: '#dc2626',
        accentColor: '#facc15',
        massKg: 480,
      }),
    },
    {
      id: 'heli_cabin_xray',
      label: 'X-Ray Turboshaft Deck',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_cabin_fuselage',
        presetId: 'heli_cabin_xray',
        name: 'X-Ray Helicopter Cabin & Gearbox Bay',
        seed: 9122,
        geometryParams: { cabinLen: 1.80, cabinWidth: 0.74, doorOpen: 0.85, xray: 0.65, gunshipTrim: 0, liveryTone: 1 },
        baseColor: '#3b4454',
        accentColor: '#f59e0b',
        massKg: 495,
      }),
    },
    {
      id: 'heli_cabin_gunship',
      label: 'Armored Assault Cabin',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_cabin_fuselage',
        presetId: 'heli_cabin_gunship',
        name: 'Armored Assault Gullwing Helicopter Cabin',
        seed: 9123,
        geometryParams: { cabinLen: 1.88, cabinWidth: 0.68, doorOpen: 0.6, xray: 0, gunshipTrim: 1, liveryTone: 2 },
        baseColor: '#4b5643',
        accentColor: '#eab308',
        massKg: 620,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const len = gp.cabinLen ?? 1.76;
    const width = gp.cabinWidth ?? 0.72;
    const doorOpen = THREE.MathUtils.clamp(gp.doorOpen ?? 0.65, 0, 1);
    const xray = THREE.MathUtils.clamp(gp.xray ?? 0, 0, 1);
    const isGunship = Math.round(gp.gunshipTrim ?? 0) === 1;
    const tone = Math.round(gp.liveryTone ?? 0);

    const disposables: Array<{ dispose: () => void }> = [];
    const mfdTex = createVtolAvionicsTexture(disposables);
    const parts = buildHeliCabinFuselageParts(len, width, 0.68, isGunship);
    const d = parts.doors;

    const palette = [0xdc2626, 0x3b4454, 0x4b5643];
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: palette[tone] ?? 0xdc2626,
      roughness: tone === 0 ? 0.24 : 0.44,
      metalness: tone === 0 ? 0.22 : 0.52,
      clearcoat: tone === 0 ? 0.75 : 0.25,
      transparent: xray > 0.05,
      opacity: 1 - xray * 0.68,
    });
    const solidDoorMat = new THREE.MeshPhysicalMaterial({
      color: palette[tone] ?? 0xdc2626,
      roughness: tone === 0 ? 0.24 : 0.44,
      metalness: tone === 0 ? 0.22 : 0.52,
      clearcoat: tone === 0 ? 0.75 : 0.25,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1c2d, roughness: 0.08, metalness: 0.14, clearcoat: 1.0, transparent: true, opacity: 0.46 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.42, metalness: 0.72 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x2d3542, roughness: 0.72, metalness: 0.18 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: mfdTex ?? null, emissive: 0x18a0c8, emissiveMap: mfdTex ?? null, emissiveIntensity: 1.35 });
    const inconelMat = new THREE.MeshStandardMaterial({ color: 0x7c6c60, roughness: 0.28, metalness: 0.90 });
    const accentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(recipe.materialParams.accentColor || '#facc15'), roughness: 0.30, metalness: 0.32 });

    disposables.push(
      parts.hullGeo, parts.canopyGlassGeo, parts.trimDarkGeo, parts.interiorSeatsGeo,
      parts.mfdScreenGeo, parts.exhaustInconelGeo, parts.accentStripeGeo, parts.turbineBayCoreGeo,
      d.slidingDoorFrameGeo, d.slidingDoorGlassGeo, d.slidingDoorTrimGeo,
      d.frontDoorFrameGeo, d.frontDoorGlassGeo,
      d.gullwingPortFrameGeo, d.gullwingPortGlassGeo, d.gullwingStbdFrameGeo, d.gullwingStbdGlassGeo,
      hullMat, solidDoorMat, glassMat, trimMat, seatMat, screenMat, inconelMat, accentMat,
    );

    const root = new THREE.Group();
    root.name = 'heli_cabin_fuselage_root';

    const hullGroup = new THREE.Group();
    hullGroup.name = 'heli_cabin_shell';
    hullGroup.add(
      new THREE.Mesh(parts.hullGeo, hullMat),
      new THREE.Mesh(parts.trimDarkGeo, trimMat),
      new THREE.Mesh(parts.exhaustInconelGeo, inconelMat),
      new THREE.Mesh(parts.accentStripeGeo, accentMat),
    );

    const cockpitGroup = new THREE.Group();
    cockpitGroup.name = 'heli_cockpit_interior';
    cockpitGroup.add(
      new THREE.Mesh(parts.interiorSeatsGeo, seatMat),
      new THREE.Mesh(parts.mfdScreenGeo, screenMat),
      new THREE.Mesh(parts.turbineBayCoreGeo, inconelMat),
      new THREE.Mesh(parts.canopyGlassGeo, glassMat),
    );

    const doorsGroup = new THREE.Group();
    doorsGroup.name = 'heli_sliding_doors';
    const portSlide = new THREE.Group();
    const stbdSlide = new THREE.Group();
    const portFront = new THREE.Group();
    const stbdFront = new THREE.Group();
    const portGull = new THREE.Group();
    const stbdGull = new THREE.Group();

    const syncDoors = (explodeM: number) => {
      if (d.isGunshipGullwing) {
        const gullAng = doorOpen * 0.92;
        portGull.position.set(d.gullwingHingeX + explodeM * 0.22, d.gullwingHingeY + explodeM * 0.18, d.gullwingHingeZ);
        portGull.rotation.z = gullAng;
        stbdGull.position.set(-d.gullwingHingeX - explodeM * 0.22, d.gullwingHingeY + explodeM * 0.18, d.gullwingHingeZ);
        stbdGull.rotation.z = -gullAng;
      } else {
        const outStep = THREE.MathUtils.smoothstep(doorOpen, 0, 0.14) * 0.028 + explodeM * 0.26;
        const aftSlide = -doorOpen * d.slidingMaxTravelZ;
        portSlide.position.set(d.slidingBaseX + outStep, 0, aftSlide);
        stbdSlide.position.set(-(d.slidingBaseX + outStep), 0, aftSlide);

        const swing = doorOpen * 0.56;
        portFront.position.set(d.frontDoorHingeX + explodeM * 0.22, 0, d.frontDoorHingeZ);
        portFront.rotation.y = -swing;
        stbdFront.position.set(-d.frontDoorHingeX - explodeM * 0.22, 0, d.frontDoorHingeZ);
        stbdFront.rotation.y = swing;
      }
    };

    if (d.isGunshipGullwing) {
      portGull.add(new THREE.Mesh(d.gullwingPortFrameGeo, solidDoorMat), new THREE.Mesh(d.gullwingPortGlassGeo, glassMat));
      stbdGull.add(new THREE.Mesh(d.gullwingStbdFrameGeo, solidDoorMat), new THREE.Mesh(d.gullwingStbdGlassGeo, glassMat));
      doorsGroup.add(portGull, stbdGull);
    } else {
      portSlide.add(
        new THREE.Mesh(d.slidingDoorFrameGeo, solidDoorMat),
        new THREE.Mesh(d.slidingDoorGlassGeo, glassMat),
        new THREE.Mesh(d.slidingDoorTrimGeo, trimMat),
      );
      stbdSlide.add(
        new THREE.Mesh(d.slidingDoorFrameGeo, solidDoorMat),
        new THREE.Mesh(d.slidingDoorGlassGeo, glassMat),
        new THREE.Mesh(d.slidingDoorTrimGeo, trimMat),
      );
      portFront.add(new THREE.Mesh(d.frontDoorFrameGeo, solidDoorMat), new THREE.Mesh(d.frontDoorGlassGeo, glassMat));
      stbdFront.add(new THREE.Mesh(d.frontDoorFrameGeo, solidDoorMat), new THREE.Mesh(d.frontDoorGlassGeo, glassMat));
      doorsGroup.add(portSlide, stbdSlide, portFront, stbdFront);
    }
    syncDoors(0);

    root.add(hullGroup, cockpitGroup, doorsGroup);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        syncDoors(explodeM);
        cockpitGroup.position.y = explodeM * 0.35;
      },
      dispose() {
        disposables.forEach((dItem) => dItem.dispose());
      },
    };
  },
  generateThreeModuleBody() {
    return `
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 1.76), primaryMat);
  hull.position.y = 0.34;
  root.add(hull);`;
  },
};

/**
 * Standalone Helicopter Sub-Part 4: Landing Skids, Oleo Sponsons & Mission Gear
 */
export const HELI_SKIDS_MISSION_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'heli_skids_mission',
  shortLabel: 'Skids, Sponsons & SAR Kit',
  name: 'Helicopter Skids, Oleo Sponsons & Mission Hardpoints',
  category: 'Rotorcraft & Helicopter',
  description:
    'Tubular helicopter skids with arched cross-tubes and bear-paw snow pads or wheeled oleo sponsons, paired with roof SAR rescue hoist, chin EO/IR searchlight, or 4-pylon tactical stub wings.',
  sliders: [
    { key: 'gearMode', label: 'Gear (0=Skids 1=Wheeled Sponsons)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'missionKit', label: 'Kit (0=SAR Hoist 1=Stub Wings 2=Clean)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'skidWidth', label: 'Skid Stance Width', min: 0.84, max: 1.24, step: 0.04, unit: 'm' },
    { key: 'skidLength', label: 'Skid Length', min: 1.35, max: 1.95, step: 0.05, unit: 'm' },
    { key: 'bellyY', label: 'Ground Clearance', min: 0.26, max: 0.46, step: 0.02, unit: 'm' },
    { key: 'tone', label: 'Finish (0=Dark 1=Olive 2=SAR)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'heli_skids_sar_hoist',
      label: 'SAR High Skids + Hoist',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_skids_mission',
        presetId: 'heli_skids_sar_hoist',
        name: 'SAR High Utility Skids & Rescue Hoist',
        seed: 9131,
        geometryParams: { gearMode: 0, missionKit: 0, skidWidth: 1.04, skidLength: 1.62, bellyY: 0.36, tone: 2 },
        baseColor: '#262d38',
        accentColor: '#facc15',
        massKg: 185,
      }),
    },
    {
      id: 'heli_sponsons_gunship',
      label: 'Wheeled Sponsons + Stub Wings',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_skids_mission',
        presetId: 'heli_sponsons_gunship',
        name: 'Wheeled Oleo Sponsons & 4-Pylon Stub Wings',
        seed: 9132,
        geometryParams: { gearMode: 1, missionKit: 1, skidWidth: 1.08, skidLength: 1.68, bellyY: 0.32, tone: 1 },
        baseColor: '#4b5643',
        accentColor: '#eab308',
        massKg: 340,
      }),
    },
    {
      id: 'heli_skids_executive',
      label: 'Low Executive Skids',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_skids_mission',
        presetId: 'heli_skids_executive',
        name: 'Low-Drag Executive Tubular Skids',
        seed: 9133,
        geometryParams: { gearMode: 0, missionKit: 2, skidWidth: 0.96, skidLength: 1.56, bellyY: 0.28, tone: 0 },
        baseColor: '#1e242e',
        accentColor: '#94a3b8',
        massKg: 115,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const gearMode = Math.round(gp.gearMode ?? 0);
    const missionKit = Math.round(gp.missionKit ?? 0);
    const skidWidth = gp.skidWidth ?? 1.04;
    const skidLength = gp.skidLength ?? 1.62;
    const bellyY = gp.bellyY ?? 0.36;
    const tone = Math.round(gp.tone ?? 0);

    const parts = buildHeliSkidsMissionParts({
      gearMode,
      missionKit,
      skidWidth,
      skidLength,
      bellyY,
      roofHoistPos: new THREE.Vector3(0.46, bellyY + 0.62, 0.04),
      chinSensorPos: new THREE.Vector3(0, bellyY + 0.06, skidLength * 0.56),
      stubWingRootPos: new THREE.Vector3(0, bellyY + 0.36, -0.04),
    });

    const podPalette = [0x2c3340, 0x4b5643, 0xdc2626];
    const structMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.34, metalness: 0.84 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.88, metalness: 0.05 });
    const podMat = new THREE.MeshPhysicalMaterial({ color: podPalette[tone] ?? 0x2c3340, roughness: 0.36, metalness: 0.44, clearcoat: 0.35 });
    const accentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(recipe.materialParams.accentColor || '#facc15'), roughness: 0.3, metalness: 0.3 });
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x0b3a5c, emissive: 0x38bdf8, emissiveIntensity: 0.65, roughness: 0.06, clearcoat: 1.0 });

    const disposables: Array<{ dispose: () => void }> = [
      parts.skidStructureGeo, parts.rubberTiresGeo, parts.missionPodsGeo, parts.accentTrimGeo, parts.lensGeo,
      structMat, rubberMat, podMat, accentMat, lensMat,
    ];

    const root = new THREE.Group();
    root.name = 'heli_skids_mission_root';

    const gearGroup = new THREE.Group();
    gearGroup.name = 'heli_landing_skids';
    gearGroup.add(new THREE.Mesh(parts.skidStructureGeo, structMat), new THREE.Mesh(parts.rubberTiresGeo, rubberMat));

    const missionGroup = new THREE.Group();
    missionGroup.name = 'heli_mission_hardpoints';
    missionGroup.add(
      new THREE.Mesh(parts.missionPodsGeo, podMat),
      new THREE.Mesh(parts.accentTrimGeo, accentMat),
      new THREE.Mesh(parts.lensGeo, lensMat),
    );

    root.add(gearGroup, missionGroup);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        missionGroup.position.y = explodeM * 0.38;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody() {
    return `
  for (const sx of [-0.52, 0.52]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.62, 10), primaryMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.022, 0);
    root.add(skid);
  }`;
  },
};
