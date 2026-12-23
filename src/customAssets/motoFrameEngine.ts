import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeCustomRecipe } from './recipeHelper';
import { makeChamferedBoxGeo, makeHydraulicHoseGeo, makeSquareStrutGeo } from './heavyEquipmentMath';
import { MotoHardpoints, solveMotoHardpoints } from './motoHardpoints';

export interface MotoPowertrainParts {
  frameChassisGeo: THREE.BufferGeometry;
  engineBlockGeo: THREE.BufferGeometry;
  exhaustTitaniumGeo: THREE.BufferGeometry;
  shockSpringAccentGeo: THREE.BufferGeometry;
  radiatorChainDarkGeo: THREE.BufferGeometry;
}

/**
 * Reusable Motorcycle Trellis/Twin-Spar Frame, Engine / 800V Stressed HV Battery Pack,
 * Sculpted Rear Swingarm, TTX Monoshock Coilover, Titanium Exhaust & Chain/Belt Final Drive.
 */
export function buildMotoChassisPowertrainParts(hp: MotoHardpoints): MotoPowertrainParts {
  const frameParts: THREE.BufferGeometry[] = [];
  const engineParts: THREE.BufferGeometry[] = [];
  const exhaustParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];
  const darkParts: THREE.BufferGeometry[] = [];

  const sh = hp.steerHeadPos;
  const sw = hp.swingarmPivotPos;
  const ra = hp.rearAxlePos;
  const eng = hp.engineCenterPos;

  // 1. Steering Head Tube + Twin-Spar / Trellis Perimeter Chassis + Rear Subframe
  const headTube = new THREE.CylinderGeometry(0.032, 0.034, 0.19, 14);
  headTube.rotateX(-hp.rakeRad);
  headTube.translate(sh.x, sh.y - 0.08, sh.z);
  frameParts.push(headTube);

  const subTailRear = new THREE.Vector3(0, hp.seatHeightM + 0.02, ra.z - 0.10);
  const subMid = new THREE.Vector3(0, sw.y + 0.26, sw.z - 0.04);

  for (const sgn of [-1, 1]) {
    // Upper & lower perimeter trellis frame rails bridging steering head to swingarm pivot
    const pHeadTop = new THREE.Vector3(sgn * 0.045, sh.y - 0.02, sh.z - 0.02);
    const pHeadBot = new THREE.Vector3(sgn * 0.055, sh.y - 0.15, sh.z - 0.04);
    const pMidUpper = new THREE.Vector3(sgn * 0.145, sw.y + 0.25, (sh.z + sw.z) * 0.5);
    const pPivot = new THREE.Vector3(sgn * 0.13, sw.y, sw.z);
    const pEngBot = new THREE.Vector3(sgn * 0.11, hp.groundClearM + 0.04, eng.z);

    frameParts.push(
      makeSquareStrutGeo(pHeadTop, pMidUpper, 0.017),
      makeSquareStrutGeo(pMidUpper, pPivot, 0.018),
      makeSquareStrutGeo(pHeadBot, pPivot, 0.014),
      makeSquareStrutGeo(pHeadBot, pEngBot, 0.013),
      makeSquareStrutGeo(pEngBot, pPivot, 0.013),
    );

    // Rear passenger / tail subframe lattice
    const pSubEnd = new THREE.Vector3(sgn * 0.085, subTailRear.y, subTailRear.z);
    const pSubTop = new THREE.Vector3(sgn * 0.11, subMid.y, subMid.z);
    frameParts.push(
      makeSquareStrutGeo(pSubTop, pSubEnd, 0.012),
      makeSquareStrutGeo(pPivot, pSubEnd, 0.011),
    );

    // Sculpted Twin-Sided / Box-Section Swingarm bridging pivot to rear axle
    const armStart = new THREE.Vector3(sgn * 0.125, sw.y, sw.z);
    const armEnd = new THREE.Vector3(sgn * (hp.rearTireW * 0.5 + 0.045), ra.y, ra.z);
    frameParts.push(makeSquareStrutGeo(armStart, armEnd, 0.024));

    // Rider Footpegs & Rearsets
    const peg = new THREE.CylinderGeometry(0.011, 0.011, 0.09, 8);
    peg.rotateZ(Math.PI / 2);
    const pegZ = hp.bikeClass === 1 ? eng.z + 0.22 : sw.z - 0.04;
    const pegY = hp.groundClearM + (hp.bikeClass === 3 ? 0.06 : 0.16);
    peg.translate(sgn * 0.19, pegY, pegZ);
    darkParts.push(peg);

    // Pillion Passenger Footpegs (when pillion enabled)
    if (hp.hasPillion) {
      const pPeg = new THREE.CylinderGeometry(0.010, 0.010, 0.085, 8);
      pPeg.rotateZ(Math.PI / 2);
      pPeg.translate(sgn * 0.21, pegY + 0.12, sw.z - 0.34);
      darkParts.push(pPeg);
    }
  }

  // Foldable Sidestand on port (+X) side
  const standTop = new THREE.Vector3(0.12, hp.groundClearM + 0.05, sw.z + 0.04);
  const standBot = new THREE.Vector3(0.24, 0.02, sw.z - 0.04);
  darkParts.push(makeSquareStrutGeo(standTop, standBot, 0.009));

  // 2. Central TTX Monoshock Coilover (damper + helical coil spring + piggyback reservoir)
  const shockDir = new THREE.Vector3().subVectors(hp.shockTopPos, hp.shockBotPos);
  const shockLen = Math.max(0.18, shockDir.length());
  const shockMid = new THREE.Vector3().addVectors(hp.shockTopPos, hp.shockBotPos).multiplyScalar(0.5);
  const shockQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), shockDir.clone().normalize());

  const damper = new THREE.CylinderGeometry(0.018, 0.016, shockLen, 10);
  damper.applyMatrix4(new THREE.Matrix4().compose(shockMid, shockQ, new THREE.Vector3(1, 1, 1)));
  darkParts.push(damper);

  // Coilover Spring rings along shock axis
  const coilCount = 7;
  for (let c = 0; c < coilCount; c++) {
    const f = (c + 1) / (coilCount + 1);
    const pt = new THREE.Vector3().lerpVectors(hp.shockBotPos, hp.shockTopPos, f);
    const coil = new THREE.TorusGeometry(0.032, 0.0065, 6, 14);
    coil.rotateX(Math.PI / 2);
    coil.applyMatrix4(new THREE.Matrix4().compose(pt, shockQ, new THREE.Vector3(1, 1, 1)));
    accentParts.push(coil);
  }

  // 3. Class-Specific Powertrain (V4 / V-Twin / Boxer-Single / 800V Stressed HV Battery Pack)
  if (hp.bikeClass === 4) {
    // Electric Street: Finned 800V Stressed Structural Battery Pack + Coaxial PMAC Motor + Orange HV Conduits
    const hvPack = makeChamferedBoxGeo(0.26, 0.34, 0.44, 0.022, 2);
    hvPack.translate(eng.x, eng.y + 0.06, eng.z + 0.04);
    engineParts.push(hvPack);

    // Cooling heat-sink ribs along HV pack flanks
    for (let r = 0; r < 6; r++) {
      const rib = makeChamferedBoxGeo(0.285, 0.014, 0.38, 0.003, 1);
      rib.translate(eng.x, eng.y - 0.06 + r * 0.048, eng.z + 0.04);
      darkParts.push(rib);
    }

    // Coaxial PMAC Traction Motor Drum
    const pmac = new THREE.CylinderGeometry(0.11, 0.11, 0.24, 16);
    pmac.rotateZ(Math.PI / 2);
    pmac.translate(0, sw.y, sw.z + 0.10);
    engineParts.push(pmac);

    // High-Voltage Orange Busbar Conduits
    for (const sgn of [-1, 1]) {
      const hvPts = [
        new THREE.Vector3(sgn * 0.145, eng.y + 0.14, eng.z + 0.12),
        new THREE.Vector3(sgn * 0.155, eng.y + 0.06, eng.z - 0.06),
        new THREE.Vector3(sgn * 0.135, sw.y + 0.05, sw.z + 0.10),
      ];
      accentParts.push(makeHydraulicHoseGeo(hvPts, 0.011, 10));
    }
  } else {
    // Sculpted Aluminum Crankcase + Clutch Cover + Cylinders
    const crankcase = makeChamferedBoxGeo(0.24, 0.22, 0.34, 0.026, 2);
    crankcase.translate(eng.x, eng.y, eng.z);
    engineParts.push(crankcase);

    const clutchCover = new THREE.CylinderGeometry(0.088, 0.092, 0.06, 16);
    clutchCover.rotateZ(Math.PI / 2);
    clutchCover.translate(-0.135, eng.y - 0.01, eng.z - 0.04);
    darkParts.push(clutchCover);

    if (hp.bikeClass === 1) {
      // 45° Air-Cooled V-Twin Cylinders + Chrome Valve Covers
      for (const tilt of [-0.42, 0.42]) {
        const cyl = makeChamferedBoxGeo(0.17, 0.22, 0.14, 0.018, 1);
        cyl.rotateX(tilt);
        cyl.translate(0, eng.y + 0.18, eng.z + Math.sin(tilt) * 0.12);
        engineParts.push(cyl);
      }
    } else if (hp.bikeClass === 2) {
      // ADV Horizontally-Opposed Boxer Cylinder Heads sticking proudly out both sides!
      for (const sgn of [-1, 1]) {
        const head = makeChamferedBoxGeo(0.20, 0.14, 0.18, 0.022, 2);
        head.translate(sgn * 0.22, eng.y + 0.04, eng.z + 0.05);
        engineParts.push(head);

        const valveGuard = makeChamferedBoxGeo(0.03, 0.12, 0.16, 0.008, 1);
        valveGuard.translate(sgn * 0.325, eng.y + 0.04, eng.z + 0.05);
        darkParts.push(valveGuard);
      }
    } else {
      // Compact V4 / Tall Single Cylinder Block
      const block = makeChamferedBoxGeo(hp.bikeClass === 3 ? 0.15 : 0.24, 0.22, 0.20, 0.018, 1);
      block.rotateX(0.32);
      block.translate(0, eng.y + 0.17, eng.z + 0.06);
      engineParts.push(block);
    }

    // Curved Finned Radiator Core + Shroud behind front wheel
    const rad = makeChamferedBoxGeo(0.28, 0.24, 0.042, 0.008, 1);
    rad.rotateX(0.28);
    rad.translate(0, eng.y + 0.20, eng.z + 0.24);
    darkParts.push(rad);

    // Titanium / Chrome Swept Exhaust Header + Muffler Canister
    const headerPts = [
      new THREE.Vector3(-0.08, eng.y + 0.16, eng.z + 0.16),
      new THREE.Vector3(-0.11, hp.groundClearM + 0.03, eng.z + 0.12),
      new THREE.Vector3(-0.14, hp.groundClearM + 0.04, sw.z - 0.04),
      new THREE.Vector3(-0.18, hp.bikeClass === 1 ? ra.y - 0.02 : ra.y + 0.18, ra.z + 0.12),
    ];
    exhaustParts.push(makeHydraulicHoseGeo(headerPts, 0.022, 18));

    const muffler = new THREE.CylinderGeometry(0.044, 0.036, 0.38, 14);
    muffler.rotateX(Math.PI / 2 - (hp.bikeClass === 1 ? 0.04 : 0.38));
    muffler.translate(-0.182, hp.bikeClass === 1 ? ra.y : ra.y + 0.25, ra.z - 0.05);
    exhaustParts.push(muffler);

    if (hp.bikeClass === 0) {
      // Secondary high-mount V4 undertail titanium slash tip on Superbike
      const upTip = new THREE.CylinderGeometry(0.026, 0.030, 0.22, 12);
      upTip.rotateX(Math.PI / 2 - 0.46);
      upTip.translate(0.145, ra.y + 0.28, ra.z - 0.04);
      exhaustParts.push(upTip);
    }
  }

  // 4. Final Drive Sprocket, Tensioned Drive Chain & Swingarm Carbon Rear Tire Hugger
  const sprocketR = 0.095;
  const sprocket = new THREE.CylinderGeometry(sprocketR, sprocketR, 0.014, 18);
  sprocket.rotateZ(Math.PI / 2);
  sprocket.translate(hp.rearTireW * 0.5 + 0.022, ra.y, ra.z);
  darkParts.push(sprocket);

  const chainX = hp.rearTireW * 0.5 + 0.022;
  const topChain = makeSquareStrutGeo(
    new THREE.Vector3(chainX, sw.y + 0.055, sw.z + 0.02),
    new THREE.Vector3(chainX, ra.y + sprocketR * 0.88, ra.z),
    0.008,
  );
  const botChain = makeSquareStrutGeo(
    new THREE.Vector3(chainX, sw.y - 0.055, sw.z + 0.02),
    new THREE.Vector3(chainX, ra.y - sprocketR * 0.88, ra.z),
    0.008,
  );
  darkParts.push(topChain, botChain);

  if (hp.bikeClass !== 3) {
    // Sculpted Carbon Rear Wheel Hugger arching cleanly over forward-upper quadrant of rear tire
    const huggerR = hp.rearTireR + 0.024;
    const hugger = new THREE.CylinderGeometry(
      huggerR,
      huggerR,
      hp.rearTireW + 0.024,
      16,
      1,
      true,
      Math.PI * 0.5 - 0.15,
      1.08,
    );
    hugger.rotateZ(Math.PI / 2);
    hugger.translate(0, ra.y, ra.z);
    darkParts.push(hugger);
  }

  return {
    frameChassisGeo: mergeStaticGeometries(frameParts),
    engineBlockGeo: mergeStaticGeometries(engineParts),
    exhaustTitaniumGeo: exhaustParts.length > 0 ? mergeStaticGeometries(exhaustParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    shockSpringAccentGeo: mergeStaticGeometries(accentParts),
    radiatorChainDarkGeo: mergeStaticGeometries(darkParts),
  };
}

export interface MotoFairingErgoParts {
  tankFairingBodyGeo: THREE.BufferGeometry;
  aeroCarbonTrimGeo: THREE.BufferGeometry;
  saddleLeatherGeo: THREE.BufferGeometry;
  windscreenGlassGeo: THREE.BufferGeometry;
  taillightEmissiveGeo: THREE.BufferGeometry;
  frontHeadlightEmissiveGeo: THREE.BufferGeometry;
  utilityPanniersGeo: THREE.BufferGeometry;
}

/**
 * Reusable Motorcycle Fuel Tank, Class-Specific Fairings / Aero Winglets / ADV Crash Bars & Panniers, Rider + Pillion Saddle & Nose LED Headlights.
 */
export function buildMotoFairingErgoParts(hp: MotoHardpoints): MotoFairingErgoParts {
  const bodyParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const saddleParts: THREE.BufferGeometry[] = [];
  const glassParts: THREE.BufferGeometry[] = [];
  const tailLightParts: THREE.BufferGeometry[] = [];
  const headLightParts: THREE.BufferGeometry[] = [];
  const pannierParts: THREE.BufferGeometry[] = [];

  const sh = hp.steerHeadPos;
  const sw = hp.swingarmPivotPos;
  const ra = hp.rearAxlePos;
  const tk = hp.tankCenterPos;

  // Helper: positive-determinant side-profile extrusion (x_2d = +Z, y_2d = +Y, centered width along X)
  const extrudeSideProfile = (pts: Array<[number, number]>, width: number, bevel = 0.018): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.012, width - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 8,
    });
    g.translate(0, 0, -(Math.max(0.012, width - bevel * 2)) * 0.5);
    g.rotateY(-Math.PI / 2);
    return g;
  };

  // 1. Sculpted Aerodynamic Teardrop Fuel Tank with ergonomic chest hump & knee-tuck slope
  const tankW = hp.bikeClass === 3 ? 0.21 : hp.bikeClass === 1 ? 0.34 : 0.30;
  const tankH = hp.bikeClass === 3 ? 0.16 : 0.21;
  const tankProfile: Array<[number, number]> =
    hp.bikeClass === 1
      ? [
          [tk.z - 0.26, tk.y - 0.05],
          [tk.z - 0.02, tk.y + 0.06],
          [tk.z + 0.24, tk.y + 0.14],
          [tk.z + 0.30, tk.y + 0.04],
          [tk.z + 0.20, tk.y - 0.04],
          [tk.z - 0.18, tk.y - 0.08],
        ]
      : [
          [tk.z - 0.24, tk.y - 0.04],
          [tk.z - 0.08, tk.y + 0.04],
          [tk.z + 0.08, tk.y + tankH * 0.68],
          [tk.z + 0.22, tk.y + tankH * 0.56],
          [tk.z + 0.27, tk.y + 0.01],
          [tk.z + 0.16, tk.y - 0.07],
          [tk.z - 0.14, tk.y - 0.07],
        ];
  bodyParts.push(extrudeSideProfile(tankProfile, tankW, 0.032));

  // Billet machined fuel filler cap
  const fuelCap = new THREE.CylinderGeometry(0.036, 0.038, 0.016, 12);
  fuelCap.translate(0, tk.y + tankH * 0.68 + 0.022, tk.z + 0.10);
  trimParts.push(fuelCap);

  // 2. Rider Saddle + Pillion Passenger Pad / Sculpted Tail Section + Tail-Tidy License Bracket
  const seatZ = sw.z - 0.10;
  const riderSeat = makeChamferedBoxGeo(hp.bikeClass === 3 ? 0.19 : 0.25, 0.064, 0.35, 0.024, 2);
  riderSeat.rotateX(-0.08);
  riderSeat.translate(0, hp.seatHeightM - 0.02, seatZ);
  saddleParts.push(riderSeat);

  // Tapered aerodynamic tail duckbill section
  const tailProfile: Array<[number, number]> = [
    [ra.z - 0.19, hp.seatHeightM + 0.09],
    [ra.z + 0.04, hp.seatHeightM + 0.06],
    [ra.z + 0.28, hp.seatHeightM - 0.02],
    [ra.z + 0.22, hp.seatHeightM - 0.08],
    [ra.z - 0.14, hp.seatHeightM + 0.02],
  ];
  bodyParts.push(extrudeSideProfile(tailProfile, hp.bikeClass === 3 ? 0.15 : 0.22, 0.018));

  if (hp.hasPillion) {
    const pillionY = hp.seatHeightM + (hp.bikeClass === 0 ? 0.082 : 0.062);
    const pillionPad = makeChamferedBoxGeo(0.20, 0.052, 0.24, 0.02, 2);
    pillionPad.rotateX(0.10);
    pillionPad.translate(0, pillionY, seatZ - 0.33);
    saddleParts.push(pillionPad);

    if (hp.bikeClass === 1) {
      const sissy = makeChamferedBoxGeo(0.18, 0.22, 0.055, 0.016, 1);
      sissy.rotateX(-0.18);
      sissy.translate(0, pillionY + 0.14, seatZ - 0.48);
      saddleParts.push(sissy);
    } else {
      for (const sgn of [-1, 1]) {
        const grab = makeChamferedBoxGeo(0.020, 0.020, 0.21, 0.005, 1);
        grab.translate(sgn * 0.132, pillionY - 0.012, seatZ - 0.35);
        trimParts.push(grab);
      }
    }
  }

  // LED Tail Light Bar + CNC Tail-Tidy License Plate Hanger (Street/Sport/ADV/Cruiser)
  const tailLed = makeChamferedBoxGeo(0.14, 0.024, 0.030, 0.005, 1);
  tailLed.translate(0, hp.seatHeightM + 0.05, ra.z - 0.185);
  tailLightParts.push(tailLed);

  if (hp.bikeClass !== 3) {
    const tidyStalk = makeChamferedBoxGeo(0.032, 0.12, 0.018, 0.003, 1);
    tidyStalk.rotateX(0.45);
    tidyStalk.translate(0, hp.seatHeightM - 0.03, ra.z - 0.16);
    trimParts.push(tidyStalk);

    const plate = makeChamferedBoxGeo(0.14, 0.095, 0.008, 0.002, 1);
    plate.rotateX(0.48);
    plate.translate(0, hp.seatHeightM - 0.085, ra.z - 0.20);
    trimParts.push(plate);
  }

  // 3. Class-Specific Fairings, Integrated Nose LED Headlights, Aero Mirrors, Winglets & ADV Utility Kit
  if (hp.bikeClass === 0) {
    // SPORT SUPERBIKE: Pointed Shark-Nose Cowl, Dual Aggressive LED DRL Brow Headlights, Ram-Air Duct, Aero Wing Mirrors, Side Fairings & Biplane Winglets!
    const noseProfile: Array<[number, number]> = [
      [sh.z + 0.34, sh.y - 0.13],
      [sh.z + 0.22, sh.y + 0.04],
      [sh.z + 0.02, sh.y + 0.08],
      [sh.z - 0.06, sh.y - 0.06],
      [sh.z + 0.08, sh.y - 0.18],
      [sh.z + 0.26, sh.y - 0.18],
    ];
    bodyParts.push(extrudeSideProfile(noseProfile, 0.28, 0.022));

    // Recessed dark ram-air intake nose mouth projecting cleanly past nose bevel
    const ramAir = makeChamferedBoxGeo(0.11, 0.044, 0.06, 0.006, 1);
    ramAir.translate(0, sh.y - 0.142, sh.z + 0.344);
    trimParts.push(ramAir);

    // Swept Double-Bubble Windscreen flowing seamlessly off nose upper ridge
    const screenProfile: Array<[number, number]> = [
      [sh.z + 0.24, sh.y + 0.03],
      [sh.z + 0.08, sh.y + 0.20],
      [sh.z - 0.06, sh.y + 0.22],
      [sh.z - 0.04, sh.y + 0.17],
      [sh.z + 0.16, sh.y + 0.02],
    ];
    glassParts.push(extrudeSideProfile(screenProfile, 0.23, 0.008));

    // Sculpted swept left/right Superbike side fairings + Dual LED DRL Eyes + Aero Stalk Mirrors + Biplane Carbon Winglets
    const sideProfile: Array<[number, number]> = [
      [sh.z + 0.16, sh.y - 0.10],
      [sh.z - 0.06, sh.y - 0.02],
      [tk.z + 0.02, hp.engineCenterPos.y + 0.14],
      [hp.engineCenterPos.z - 0.18, hp.groundClearM + 0.09],
      [hp.engineCenterPos.z + 0.22, hp.groundClearM + 0.05],
      [sh.z + 0.10, hp.engineCenterPos.y - 0.02],
    ];
    for (const sgn of [-1, 1]) {
      const sidePanel = extrudeSideProfile(sideProfile, 0.046, 0.012);
      sidePanel.translate(sgn * 0.158, 0, 0);
      bodyParts.push(sidePanel);

      // Aggressive slanted LED DRL Brow Headlight & Dark Projector Bezel proud of sloped Shark Nose!
      const hlBezel = makeChamferedBoxGeo(0.088, 0.040, 0.064, 0.006, 1);
      hlBezel.rotateX(0.54);
      hlBezel.rotateZ(sgn * 0.28);
      hlBezel.rotateY(sgn * 0.22);
      hlBezel.translate(sgn * 0.094, sh.y - 0.092, sh.z + 0.324);
      trimParts.push(hlBezel);

      const drlEye = makeChamferedBoxGeo(0.080, 0.022, 0.048, 0.004, 1);
      drlEye.rotateX(0.54);
      drlEye.rotateZ(sgn * 0.28);
      drlEye.rotateY(sgn * 0.22);
      drlEye.translate(sgn * 0.096, sh.y - 0.088, sh.z + 0.338);
      headLightParts.push(drlEye);

      // Fairing-mounted Aero Wing Mirror + LED Stalk
      const mirrorStalk = makeChamferedBoxGeo(0.13, 0.014, 0.026, 0.003, 1);
      mirrorStalk.rotateZ(sgn * 0.32);
      mirrorStalk.rotateY(-sgn * 0.18);
      mirrorStalk.translate(sgn * 0.18, sh.y + 0.075, sh.z + 0.16);
      trimParts.push(mirrorStalk);

      const mirrorHead = makeChamferedBoxGeo(0.088, 0.038, 0.024, 0.005, 1);
      mirrorHead.rotateY(-sgn * 0.22);
      mirrorHead.translate(sgn * 0.255, sh.y + 0.102, sh.z + 0.145);
      trimParts.push(mirrorHead);

      // Dark carbon heat-extractor gill vent
      const gill = makeChamferedBoxGeo(0.016, 0.14, 0.16, 0.004, 1);
      gill.rotateX(0.32);
      gill.translate(sgn * 0.182, hp.engineCenterPos.y + 0.06, hp.engineCenterPos.z + 0.06);
      trimParts.push(gill);

      // MotoGP Biplane Carbon Aero Downforce Winglets (upper & lower elements + vertical endplate)
      for (const wy of [0, -0.042]) {
        const wingElem = makeChamferedBoxGeo(0.14, 0.012, 0.096, 0.003, 1);
        wingElem.rotateZ(-sgn * 0.14);
        wingElem.rotateX(0.20);
        wingElem.translate(sgn * 0.215, sh.y - 0.125 + wy, sh.z + 0.14 + wy * 0.3);
        trimParts.push(wingElem);
      }

      const wingEndplate = makeChamferedBoxGeo(0.012, 0.072, 0.10, 0.002, 1);
      wingEndplate.translate(sgn * 0.28, sh.y - 0.15, sh.z + 0.135);
      trimParts.push(wingEndplate);
    }

    // Lower aerodynamic keel bellypan bridging left & right side fairings under engine
    const belly = makeChamferedBoxGeo(0.27, 0.065, 0.48, 0.018, 1);
    belly.translate(0, hp.groundClearM + 0.05, hp.engineCenterPos.z + 0.04);
    trimParts.push(belly);
  } else if (hp.bikeClass === 2) {
    // ADV RALLY: Sculpted Duckbill Beak, Twin Rally LED Projectors, Crash-Bar Fog Lamps, Tall Windscreen, Luggage Rack & Aluminum Panniers!
    const beakProfile: Array<[number, number]> = [
      [sh.z + 0.40, sh.y - 0.16],
      [sh.z + 0.12, sh.y - 0.08],
      [sh.z - 0.02, sh.y - 0.14],
      [sh.z + 0.14, sh.y - 0.18],
    ];
    bodyParts.push(extrudeSideProfile(beakProfile, 0.17, 0.012));

    // Twin Rally LED Headlight Binnacle above ADV Beak
    const rallyCowl = makeChamferedBoxGeo(0.21, 0.11, 0.12, 0.016, 1);
    rallyCowl.translate(0, sh.y - 0.035, sh.z + 0.17);
    trimParts.push(rallyCowl);

    for (const sgn of [-1, 1]) {
      const proj = new THREE.CylinderGeometry(sgn > 0 ? 0.038 : 0.030, sgn > 0 ? 0.040 : 0.032, 0.026, 14);
      proj.rotateX(Math.PI / 2);
      proj.translate(sgn * 0.052, sh.y - 0.035, sh.z + 0.232);
      headLightParts.push(proj);

      const advShroud = extrudeSideProfile(
        [
          [tk.z + 0.30, tk.y - 0.02],
          [tk.z + 0.12, tk.y + 0.08],
          [tk.z - 0.10, tk.y - 0.06],
          [tk.z + 0.14, tk.y - 0.20],
        ],
        0.042,
        0.01,
      );
      advShroud.translate(sgn * 0.155, 0, 0);
      bodyParts.push(advShroud);
    }

    const tallScreen = makeChamferedBoxGeo(0.28, 0.30, 0.022, 0.008, 1);
    tallScreen.rotateX(-0.38);
    tallScreen.translate(0, sh.y + 0.15, sh.z + 0.14);
    glassParts.push(tallScreen);

    // Bash Skid Plate, Rear Billet Luggage Rack, Tubular Engine Crash Bars + Auxiliary Fog Lamps & Aluminum Touring Panniers
    const bashPlate = makeChamferedBoxGeo(0.24, 0.025, 0.42, 0.006, 1);
    bashPlate.translate(0, hp.groundClearM + 0.01, hp.engineCenterPos.z + 0.04);
    pannierParts.push(bashPlate);

    const luggageRack = makeChamferedBoxGeo(0.24, 0.020, 0.24, 0.005, 1);
    luggageRack.translate(0, hp.seatHeightM + 0.11, ra.z - 0.16);
    pannierParts.push(luggageRack);

    for (const sgn of [-1, 1]) {
      const crashPts = [
        new THREE.Vector3(sgn * 0.14, hp.engineCenterPos.y + 0.18, hp.engineCenterPos.z + 0.18),
        new THREE.Vector3(sgn * 0.34, hp.engineCenterPos.y + 0.12, hp.engineCenterPos.z + 0.12),
        new THREE.Vector3(sgn * 0.34, hp.engineCenterPos.y - 0.05, hp.engineCenterPos.z - 0.04),
        new THREE.Vector3(sgn * 0.14, hp.engineCenterPos.y - 0.08, hp.engineCenterPos.z - 0.06),
      ];
      trimParts.push(makeHydraulicHoseGeo(crashPts, 0.014, 14));

      // Crash-bar Auxiliary LED Fog Lamp Pod + Lens
      const fogPod = new THREE.CylinderGeometry(0.026, 0.024, 0.065, 10);
      fogPod.rotateX(Math.PI / 2);
      fogPod.translate(sgn * 0.31, hp.engineCenterPos.y + 0.135, hp.engineCenterPos.z + 0.145);
      trimParts.push(fogPod);

      const fogLens = new THREE.CylinderGeometry(0.022, 0.022, 0.014, 10);
      fogLens.rotateX(Math.PI / 2);
      fogLens.translate(sgn * 0.31, hp.engineCenterPos.y + 0.135, hp.engineCenterPos.z + 0.18);
      headLightParts.push(fogLens);

      const pannier = makeChamferedBoxGeo(0.19, 0.30, 0.38, 0.016, 1);
      pannier.translate(sgn * 0.27, ra.y + 0.34, ra.z + 0.02);
      pannierParts.push(pannier);
    }
  } else if (hp.bikeClass === 1) {
    // CRUISER: Swept Rear Bobbed Fender & Batwing Quarter Fairing
    const cowl = makeChamferedBoxGeo(0.32, 0.20, 0.16, 0.036, 2);
    cowl.translate(0, sh.y + 0.04, sh.z + 0.12);
    bodyParts.push(cowl);

    const lowScreen = makeChamferedBoxGeo(0.28, 0.18, 0.022, 0.008, 1);
    lowScreen.rotateX(-0.45);
    lowScreen.translate(0, sh.y + 0.16, sh.z + 0.10);
    glassParts.push(lowScreen);
  } else if (hp.bikeClass === 4) {
    // ELECTRIC STREET NAKED: Forward-Slashed Aero Battery Shrouds & Flyscreen
    const flyScreen = makeChamferedBoxGeo(0.20, 0.14, 0.024, 0.008, 1);
    flyScreen.rotateX(-0.52);
    flyScreen.translate(0, sh.y + 0.08, sh.z + 0.11);
    glassParts.push(flyScreen);

    for (const sgn of [-1, 1]) {
      const shroud = extrudeSideProfile(
        [
          [tk.z + 0.32, tk.y - 0.04],
          [tk.z + 0.10, tk.y + 0.06],
          [tk.z - 0.08, tk.y - 0.16],
          [tk.z + 0.16, tk.y - 0.24],
        ],
        0.042,
        0.01,
      );
      shroud.translate(sgn * 0.165, 0, 0);
      bodyParts.push(shroud);
    }
  } else {
    // DIRT / MX: Slim Radiator Shrouds & Side Number Plates
    for (const sgn of [-1, 1]) {
      const shroud = extrudeSideProfile(
        [
          [tk.z + 0.28, tk.y - 0.04],
          [tk.z + 0.06, tk.y + 0.06],
          [tk.z - 0.12, tk.y - 0.14],
          [tk.z + 0.14, tk.y - 0.20],
        ],
        0.030,
        0.007,
      );
      shroud.translate(sgn * 0.14, 0, 0);
      bodyParts.push(shroud);
    }
  }

  return {
    tankFairingBodyGeo: mergeStaticGeometries(bodyParts),
    aeroCarbonTrimGeo: mergeStaticGeometries(trimParts),
    saddleLeatherGeo: mergeStaticGeometries(saddleParts),
    windscreenGlassGeo: glassParts.length > 0 ? mergeStaticGeometries(glassParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    taillightEmissiveGeo: mergeStaticGeometries(tailLightParts),
    frontHeadlightEmissiveGeo: headLightParts.length > 0 ? mergeStaticGeometries(headLightParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    utilityPanniersGeo: pannierParts.length > 0 ? mergeStaticGeometries(pannierParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
  };
}

/**
 * Standalone Motorcycle Sub-Part 3: Trellis Frame, Engine / 800V HV Pack, Swingarm & Monoshock
 */
export const MOTO_CHASSIS_POWERTRAIN_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'moto_chassis_powertrain',
  shortLabel: 'Moto Frame & Powertrain',
  name: 'Motorcycle Chassis Frame, Engine / 800V HV Pack & Swingarm',
  category: 'Motorcycles & Two-Wheelers',
  description:
    'Trellis/perimeter aluminum motorcycle frame, rear swingarm, TTX monoshock coilover, chain/belt final drive, titanium exhaust, and swappable V4, V-Twin, ADV Boxer, or 800V stressed HV battery powertrain.',
  sliders: [
    { key: 'bikeClass', label: 'Powertrain (0=V4 1=VTwin 2=Boxer 3=MX 4=800V)', min: 0, max: 4, step: 1, unit: '' },
    { key: 'wheelbaseM', label: 'Wheelbase', min: 1.38, max: 1.72, step: 0.02, unit: 'm' },
    { key: 'rakeDeg', label: 'Steering Head Rake', min: 22, max: 33, step: 0.5, unit: '°' },
    { key: 'frameTone', label: 'Frame (0=Slate 1=Red 2=Silver)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'springTone', label: 'Shock (0=Yellow 1=Red 2=Orange)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'hasPillion', label: 'Pillion Pegs (0=Solo 1=2-Up)', min: 0, max: 1, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'moto_chassis_v4_superbike',
      label: 'Superbike V4 + Titanium Exhaust',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_chassis_powertrain',
        presetId: 'moto_chassis_v4_superbike',
        name: 'Superbike V4 Chassis, Monoshock & Titanium Exhaust',
        seed: 9321,
        geometryParams: { bikeClass: 0, wheelbaseM: 1.475, rakeDeg: 24, frameTone: 0, springTone: 0, hasPillion: 1 },
        baseColor: '#2c3340',
        accentColor: '#eab308',
        massKg: 94,
      }),
    },
    {
      id: 'moto_chassis_adv_boxer',
      label: 'ADV Boxer Twin Chassis',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_chassis_powertrain',
        presetId: 'moto_chassis_adv_boxer',
        name: 'ADV Horizontally-Opposed Boxer Chassis',
        seed: 9322,
        geometryParams: { bikeClass: 2, wheelbaseM: 1.525, rakeDeg: 26.2, frameTone: 2, springTone: 1, hasPillion: 1 },
        baseColor: '#94a3b8',
        accentColor: '#dc2626',
        massKg: 112,
      }),
    },
    {
      id: 'moto_chassis_electric_800v',
      label: 'Electric 800V Stressed HV Pack',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_chassis_powertrain',
        presetId: 'moto_chassis_electric_800v',
        name: 'Electric 800V Stressed Battery & PMAC Chassis',
        seed: 9323,
        geometryParams: { bikeClass: 4, wheelbaseM: 1.435, rakeDeg: 24.8, frameTone: 0, springTone: 2, hasPillion: 1 },
        baseColor: '#1e242e',
        accentColor: '#f97316',
        massKg: 124,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const hp = solveMotoHardpoints({
      bikeClass: Math.round(gp.bikeClass ?? 0),
      wheelbaseM: gp.wheelbaseM,
      rakeDeg: gp.rakeDeg,
      includePillion: Math.round(gp.hasPillion ?? 1) === 1,
    });
    const parts = buildMotoChassisPowertrainParts(hp);

    const frameColors = [0x2c3340, 0xc81e1e, 0xa8b3c2];
    const springColors = [0xeab308, 0xdc2626, 0xf97316];
    const frameMat = new THREE.MeshStandardMaterial({ color: frameColors[Math.round(gp.frameTone ?? 0)] ?? 0x2c3340, roughness: 0.30, metalness: 0.84 });
    const engMat = new THREE.MeshStandardMaterial({ color: 0x525c6b, roughness: 0.38, metalness: 0.78 });
    const exhMat = new THREE.MeshPhysicalMaterial({ color: 0x8e7c72, roughness: 0.22, metalness: 0.94, clearcoat: 0.3 });
    const accMat = new THREE.MeshStandardMaterial({ color: springColors[Math.round(gp.springTone ?? 0)] ?? 0xeab308, roughness: 0.28, metalness: 0.32 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.46, metalness: 0.70 });

    const disposables: Array<{ dispose: () => void }> = [
      parts.frameChassisGeo, parts.engineBlockGeo, parts.exhaustTitaniumGeo, parts.shockSpringAccentGeo, parts.radiatorChainDarkGeo,
      frameMat, engMat, exhMat, accMat, darkMat,
    ];

    const root = new THREE.Group();
    root.name = 'moto_chassis_powertrain_root';

    const frameGroup = new THREE.Group();
    frameGroup.name = 'moto_trellis_frame';
    frameGroup.add(new THREE.Mesh(parts.frameChassisGeo, frameMat), new THREE.Mesh(parts.shockSpringAccentGeo, accMat));

    const powerGroup = new THREE.Group();
    powerGroup.name = 'moto_engine_exhaust';
    powerGroup.add(
      new THREE.Mesh(parts.engineBlockGeo, engMat),
      new THREE.Mesh(parts.exhaustTitaniumGeo, exhMat),
      new THREE.Mesh(parts.radiatorChainDarkGeo, darkMat),
    );

    root.add(frameGroup, powerGroup);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        frameGroup.position.y = explodeM * 0.28;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody() {
    return `
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.42), primaryMat);
  engine.position.y = 0.36;
  root.add(engine);`;
  },
};

/**
 * Standalone Motorcycle Sub-Part 4: Fuel Tank, Fairings, Aero Winglets, Panniers & Saddle
 */
export const MOTO_FAIRING_ERGO_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'moto_fairing_ergo',
  shortLabel: 'Tank, Fairings & Saddle',
  name: 'Motorcycle Fuel Tank, Aero Fairings, Winglets & Saddle',
  category: 'Motorcycles & Two-Wheelers',
  description:
    'Sculpted fuel tank with knee cutouts, contoured rider & pillion saddles, LED taillight, and swappable Superbike aero winglets, ADV rally beak + crash bars + aluminum panniers, Cruiser batwing, or MX shrouds.',
  sliders: [
    { key: 'bikeClass', label: 'Body (0=Sport 1=Cruiser 2=ADV 3=MX 4=Street)', min: 0, max: 4, step: 1, unit: '' },
    { key: 'hasPillion', label: 'Seat (0=Solo Tail 1=Pillion Passenger)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'liveryTone', label: 'Paint (0=Corsa 1=White 2=Orange 3=Matte)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'xray', label: 'Fairing X-Ray Cutaway', min: 0, max: 1, step: 0.1, unit: 'x' },
    { key: 'wheelbaseM', label: 'Chassis Stretch', min: 1.4, max: 1.68, step: 0.02, unit: 'm' },
    { key: 'rakeDeg', label: 'Nose Rake Match', min: 23, max: 32, step: 0.5, unit: '°' },
  ],
  presets: [
    {
      id: 'moto_fairing_corsa_winglets',
      label: 'Superbike Aero + Winglets',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_fairing_ergo',
        presetId: 'moto_fairing_corsa_winglets',
        name: 'Superbike Full Fairing, Tank & Carbon Winglets',
        seed: 9331,
        geometryParams: { bikeClass: 0, hasPillion: 1, liveryTone: 0, xray: 0, wheelbaseM: 1.475, rakeDeg: 24 },
        baseColor: '#dc2626',
        accentColor: '#1e242e',
        colliderStrategy: 'convex_hull',
        massKg: 24,
      }),
    },
    {
      id: 'moto_fairing_adv_panniers',
      label: 'ADV Rally Beak + Panniers',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_fairing_ergo',
        presetId: 'moto_fairing_adv_panniers',
        name: 'ADV Rally Bodywork, Crash Bars & Aluminum Panniers',
        seed: 9332,
        geometryParams: { bikeClass: 2, hasPillion: 1, liveryTone: 1, xray: 0, wheelbaseM: 1.525, rakeDeg: 26.2 },
        baseColor: '#edf2f8',
        accentColor: '#2563eb',
        colliderStrategy: 'convex_hull',
        massKg: 36,
      }),
    },
    {
      id: 'moto_fairing_mx_shrouds',
      label: 'Dirt MX Slim Shrouds',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_fairing_ergo',
        presetId: 'moto_fairing_mx_shrouds',
        name: 'Dirt MX Tank, Shrouds & High Saddle',
        seed: 9333,
        geometryParams: { bikeClass: 3, hasPillion: 0, liveryTone: 2, xray: 0, wheelbaseM: 1.49, rakeDeg: 26.5 },
        baseColor: '#f97316',
        accentColor: '#1e242e',
        colliderStrategy: 'convex_hull',
        massKg: 11,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const hp = solveMotoHardpoints({
      bikeClass: Math.round(gp.bikeClass ?? 0),
      wheelbaseM: gp.wheelbaseM,
      rakeDeg: gp.rakeDeg,
      includePillion: Math.round(gp.hasPillion ?? 1) === 1,
    });
    const parts = buildMotoFairingErgoParts(hp);
    const tone = Math.round(gp.liveryTone ?? 0);
    const xray = THREE.MathUtils.clamp(gp.xray ?? 0, 0, 1);

    const bodyColors = [0xdc2626, 0xedf2f8, 0xf97316, 0x222730];
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyColors[tone] ?? 0xdc2626,
      roughness: tone === 3 ? 0.44 : 0.18,
      metalness: tone === 3 ? 0.42 : 0.22,
      clearcoat: tone === 3 ? 0.2 : 0.92,
      transparent: xray > 0.04,
      opacity: 1 - xray * 0.68,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.36, metalness: 0.56 });
    const saddleMat = new THREE.MeshStandardMaterial({ color: 0x191c22, roughness: 0.84, metalness: 0.06 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f1d2e, roughness: 0.08, metalness: 0.12, clearcoat: 1.0, transparent: true, opacity: 0.48 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 2.2 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf0f9ff, emissive: 0xbae6fd, emissiveIntensity: 1.9 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd8, roughness: 0.28, metalness: 0.88 });

    const disposables: Array<{ dispose: () => void }> = [
      parts.tankFairingBodyGeo, parts.aeroCarbonTrimGeo, parts.saddleLeatherGeo,
      parts.windscreenGlassGeo, parts.taillightEmissiveGeo, parts.frontHeadlightEmissiveGeo, parts.utilityPanniersGeo,
      bodyMat, trimMat, saddleMat, glassMat, tailMat, headMat, aluMat,
    ];

    const root = new THREE.Group();
    root.name = 'moto_fairing_ergo_root';

    const fairingGroup = new THREE.Group();
    fairingGroup.name = 'moto_body_fairings';
    fairingGroup.add(
      new THREE.Mesh(parts.tankFairingBodyGeo, bodyMat),
      new THREE.Mesh(parts.aeroCarbonTrimGeo, trimMat),
      new THREE.Mesh(parts.windscreenGlassGeo, glassMat),
      new THREE.Mesh(parts.taillightEmissiveGeo, tailMat),
      new THREE.Mesh(parts.frontHeadlightEmissiveGeo, headMat),
      new THREE.Mesh(parts.utilityPanniersGeo, aluMat),
    );

    const saddleGroup = new THREE.Group();
    saddleGroup.name = 'moto_rider_pillion_saddle';
    saddleGroup.add(new THREE.Mesh(parts.saddleLeatherGeo, saddleMat));

    root.add(fairingGroup, saddleGroup);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        saddleGroup.position.y = explodeM * 0.28;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody() {
    return `
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.22, 0.48), primaryMat);
  tank.position.y = 0.78;
  root.add(tank);`;
  },
};
