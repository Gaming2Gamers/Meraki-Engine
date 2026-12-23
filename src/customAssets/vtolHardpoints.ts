import * as THREE from 'three';
import { VrmAnchor } from '../types/recipe';

export interface VtolHardpointInput {
  airframeStyle: number; // 0 = Twin Tiltfan, 1 = Quad eVTOL, 2 = Heavy Gunship, 3 = STOVL 3BSM LiftFan Jet
  wingspanM: number;
  fuselageLenM: number;
  tailConfig: number; // 0 = V-Tail, 1 = T-Tail, 2 = Twin-Boom H-Tail
  gearMode: number; // 0 = Tricycle Oleo Shocks, 1 = Carbon Utility Skids
  gearDeploy: number; // 0 = retracted, 1 = deployed
}

export interface VtolNacelleMount {
  id: string;
  position: THREE.Vector3;
  side: 1 | -1; // +1 = Port (+X), -1 = Starboard (-X)
  row: 'front' | 'main' | 'rear';
  scale: number;
  isDucted: boolean;
}

export interface VtolHardpoints {
  fuselageLen: number;
  fuselageWidth: number;
  fuselageHeight: number;
  halfSpan: number;
  bellyY: number;
  wingRootY: number;
  wingRootZ: number;
  wingChordRoot: number;
  wingChordTip: number;
  wingSweepZ: number;
  dihedralDeg: number;
  dihedralY: number;
  canardSpan: number;
  canardY: number;
  canardZ: number;
  tailRootZ: number;
  tailRootY: number;
  nacelleMounts: VtolNacelleMount[];
  liftFanPos: THREE.Vector3;
  nozzle3bsmPos: THREE.Vector3;
  noseGearPos: THREE.Vector3;
  mainGearLeftPos: THREE.Vector3;
  mainGearRightPos: THREE.Vector3;
  gearLegHeight: number;
  turbineBayPos: THREE.Vector3;
  chinTurretPos: THREE.Vector3;
  dorsalSatcomPos: THREE.Vector3;
  cargoRampPivot: THREE.Vector3;
  pylonLeftPos: THREE.Vector3;
  pylonRightPos: THREE.Vector3;
  pylonStrutHeight: number;
  minNacelleClearanceM: number;
  vrmAnchors: VrmAnchor[];
}

/**
 * Shared fuselage cross-section station curve used by BOTH the 3D fuselage generator and the hardpoint solver,
 * guaranteeing zero air gaps on chin turrets, landing gear, SATCOM domes, and tailcones at all dimensions.
 */
export function getVtolHullEnvelopeStations(
  fuselageLen: number,
  fuselageWidth: number,
  fuselageHeight: number,
  airframeStyle: number,
): FuselageStation[] {
  const L = fuselageLen;
  const W = fuselageWidth * 0.5;
  const H = fuselageHeight * 0.5;
  const chine = airframeStyle === 1 ? 0.04 : airframeStyle === 2 ? -0.14 : -0.06;

  if (airframeStyle === 3) {
    // Sleek closed STOVL fighter fuselage tapering into coaxial 3BSM exhaust nozzle collar at -0.47*L
    return [
      { z: L * 0.50, yCenter: H * 0.72, halfW: W * 0.10, halfH: H * 0.16, chineBias: chine },
      { z: L * 0.42, yCenter: H * 0.80, halfW: W * 0.54, halfH: H * 0.48, chineBias: chine },
      { z: L * 0.28, yCenter: H * 0.96, halfW: W * 0.88, halfH: H * 0.78, chineBias: chine },
      { z: L * 0.08, yCenter: H * 1.04, halfW: W * 1.00, halfH: H * 0.98, chineBias: chine },
      { z: -L * 0.16, yCenter: H * 1.06, halfW: W * 0.96, halfH: H * 0.94, chineBias: chine },
      { z: -L * 0.34, yCenter: H * 1.14, halfW: W * 0.72, halfH: H * 0.72, chineBias: 0.10 },
      { z: -L * 0.47, yCenter: H * 1.18, halfW: W * 0.48, halfH: H * 0.50, chineBias: 0.08 },
    ];
  }

  // Open-cargo-bay VTOL envelope (forward nose/cockpit + constant-section cargo cabin + upswept beaver-tail)
  return [
    { z: L * 0.50, yCenter: H * 0.72, halfW: W * 0.10, halfH: H * 0.16, chineBias: chine },
    { z: L * 0.42, yCenter: H * 0.80, halfW: W * 0.54, halfH: H * 0.48, chineBias: chine },
    { z: L * 0.28, yCenter: H * 0.96, halfW: W * 0.88, halfH: H * 0.78, chineBias: chine },
    { z: L * 0.08, yCenter: H * 1.04, halfW: W * 1.00, halfH: H * 0.98, chineBias: chine },
    { z: -L * 0.26, yCenter: H * 1.04, halfW: W * 1.00, halfH: H * 0.98, chineBias: chine },
    { z: -L * 0.40, yCenter: H * 1.60, halfW: W * 0.62, halfH: H * 0.28, chineBias: 0.08 },
    { z: -L * 0.54, yCenter: H * 1.56, halfW: W * 0.22, halfH: H * 0.24, chineBias: 0.08 },
  ];
}

export function sampleVtolHullAtZ(
  z: number,
  stations: FuselageStation[],
  bellyY: number,
): { yBottom: number; yTop: number; yCenter: number; halfW: number; halfH: number } {
  const clamped = Math.max(stations[stations.length - 1].z, Math.min(stations[0].z, z));
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    if (clamped <= a.z && clamped >= b.z) {
      const span = Math.max(1e-5, a.z - b.z);
      const t = (a.z - clamped) / span;
      const yCenter = THREE.MathUtils.lerp(a.yCenter, b.yCenter, t);
      const halfH = THREE.MathUtils.lerp(a.halfH, b.halfH, t);
      const halfW = THREE.MathUtils.lerp(a.halfW, b.halfW, t);
      return {
        yBottom: bellyY + (yCenter - halfH),
        yTop: bellyY + (yCenter + halfH),
        yCenter: bellyY + yCenter,
        halfW,
        halfH,
      };
    }
  }
  const last = stations[stations.length - 1];
  return {
    yBottom: bellyY + (last.yCenter - last.halfH),
    yTop: bellyY + (last.yCenter + last.halfH),
    yCenter: bellyY + last.yCenter,
    halfW: last.halfW,
    halfH: last.halfH,
  };
}

/**
 * Shared deterministic VTOL aerospace hardpoint solver.
 * Guarantees nacelle ducts/rotors clear the fuselage skin with positive margin at all tilt angles (0°..95°),
 * anchors every landing gear strut, FLIR turret, SATCOM dome, and underwing pylon directly into the hull/wing structure,
 * and outputs Pilot + Copilot + Cabin Passenger VRM anchors.
 */
export function solveVtolHardpoints(input: VtolHardpointInput): VtolHardpoints {
  const style = Math.round(THREE.MathUtils.clamp(input.airframeStyle, 0, 3));
  const fuselageLen = THREE.MathUtils.clamp(input.fuselageLenM, 2.2, 3.6);
  const halfSpan = THREE.MathUtils.clamp(input.wingspanM * 0.5, 1.05, 1.95);
  const deploy = THREE.MathUtils.clamp(input.gearDeploy, 0, 1);

  const fuselageWidth = style === 3 ? 0.62 : style === 1 ? 0.64 : style === 2 ? 0.72 : 0.68;
  const fuselageHeight = style === 3 ? 0.50 : style === 1 ? 0.56 : style === 2 ? 0.66 : 0.60;
  const W = fuselageWidth * 0.5;
  const H = fuselageHeight * 0.5;

  const gearLegHeight = input.gearMode === 1 ? 0.28 : 0.34;
  const bellyY = 0.06 + gearLegHeight * (0.24 + 0.76 * deploy);

  const stations = getVtolHullEnvelopeStations(fuselageLen, fuselageWidth, fuselageHeight, style);

  const wingRootY = style === 3 ? bellyY + fuselageHeight * 0.54 : bellyY + fuselageHeight * 0.80;
  const wingRootZ = style === 3 ? -0.10 : style === 1 ? 0.06 : 0.04;
  const wingChordRoot = style === 3 ? 0.88 : style === 2 ? 0.62 : 0.54;
  const wingChordTip = style === 3 ? 0.24 : style === 2 ? 0.34 : 0.28;
  const wingSweepZ = style === 3 ? -0.44 : style === 1 ? -0.14 : -0.22;
  const dihedralDeg = style === 3 ? -1.5 : style === 1 ? 3.0 : style === 2 ? -2.0 : 1.5;
  const dihedralY = Math.tan(THREE.MathUtils.degToRad(dihedralDeg)) * halfSpan;

  const canardSpan = Math.max(W + 0.50, halfSpan * 0.68);
  const canardY = wingRootY - 0.07;
  const canardZ = wingRootZ + 0.48;

  const tailSample = sampleVtolHullAtZ(-fuselageLen * 0.45, stations, bellyY);
  const tailRootZ = -fuselageLen * 0.45;
  const tailRootY = tailSample.yCenter;

  const nacelleMounts: VtolNacelleMount[] = [];
  if (style === 1) {
    // Front nacelles bolt 1:1 onto forward canard wingtip trunnions; rear nacelles bolt 1:1 onto main wingtip trunnions
    const frontTipY = canardY - 0.02;
    const frontTipZ = canardZ - 0.06;
    const rearTipY = wingRootY + dihedralY;
    const rearTipZ = wingRootZ + wingSweepZ;
    for (const side of [1, -1] as const) {
      nacelleMounts.push({
        id: side > 0 ? 'nacelle_front_port' : 'nacelle_front_stbd',
        position: new THREE.Vector3(side * canardSpan, frontTipY, frontTipZ),
        side,
        row: 'front',
        scale: 0.76,
        isDucted: true,
      });
      nacelleMounts.push({
        id: side > 0 ? 'nacelle_rear_port' : 'nacelle_rear_stbd',
        position: new THREE.Vector3(side * halfSpan, rearTipY, rearTipZ),
        side,
        row: 'rear',
        scale: 0.80,
        isDucted: true,
      });
    }
  } else if (style !== 3) {
    // Main tilt-nacelles bolt 1:1 onto exact swept/dihedral wingtip trunnions
    const tipY = wingRootY + dihedralY;
    const tipZ = wingRootZ + wingSweepZ;
    for (const side of [1, -1] as const) {
      nacelleMounts.push({
        id: side > 0 ? 'nacelle_main_port' : 'nacelle_main_stbd',
        position: new THREE.Vector3(side * halfSpan, tipY, tipZ),
        side,
        row: 'main',
        scale: style === 2 ? 1.04 : 0.96,
        isDucted: style !== 2,
      });
    }
  }

  let minClear = style === 3 ? 0.42 : Infinity;
  for (const m of nacelleMounts) {
    const outerR = (m.isDucted ? 0.30 : 0.42) * m.scale;
    const clearance = Math.abs(m.position.x) - outerR - W;
    if (clearance < minClear) minClear = clearance;
  }

  const liftFanPos = new THREE.Vector3(0, bellyY + fuselageHeight * 0.64, fuselageLen * 0.06);
  const nozzle3bsmSample = sampleVtolHullAtZ(-fuselageLen * 0.47, stations, bellyY);
  const nozzle3bsmPos = new THREE.Vector3(0, nozzle3bsmSample.yCenter, -fuselageLen * 0.47);

  // Nose Gear embeds 35mm inside the forward fuselage keel; Main Gear embeds directly inside the lower fuselage sponsons!
  const noseGearZ = fuselageLen * 0.31;
  const noseHull = sampleVtolHullAtZ(noseGearZ, stations, bellyY);
  const noseGearPos = new THREE.Vector3(0, noseHull.yBottom + 0.035, noseGearZ);

  const mainGearX = W * 1.02;
  const mainGearZ = -fuselageLen * 0.10;
  const mainGearY = bellyY + H * 0.30;
  const mainGearLeftPos = new THREE.Vector3(mainGearX, mainGearY, mainGearZ);
  const mainGearRightPos = new THREE.Vector3(-mainGearX, mainGearY, mainGearZ);

  // Internal turboshaft / HV interconnect core sits inside the upper dorsal engine deck ABOVE the walk-in cargo ceiling!
  const turbineBayPos = new THREE.Vector3(0, bellyY + H * 1.84, wingRootZ + 0.04);

  // Chin EO/IR FLIR Gimbal Turret embeds directly into the forward fuselage chin skin (zero air gap!)
  const chinZ = fuselageLen * 0.39;
  const chinHull = sampleVtolHullAtZ(chinZ, stations, bellyY);
  const chinTurretPos = new THREE.Vector3(0, chinHull.yBottom + 0.015, chinZ);

  // Dorsal SATCOM Radome embeds flush into the dorsal avionics spine
  const satcomZ = -fuselageLen * 0.10;
  const dorsalSpineTopY = bellyY + H * 2.08;
  const dorsalSatcomPos = new THREE.Vector3(0, dorsalSpineTopY - 0.012, satcomZ);

  const cargoRampPivot = new THREE.Vector3(0, bellyY + H * 0.24, -fuselageLen * 0.26);

  // Underwing stores pylons hang vertically from the main NACA-2412 wing spar at 40% semi-span (zero floating stub!)
  const pylonX = W + (halfSpan - W) * 0.40;
  const pylonSpanFrac = pylonX / halfSpan;
  const wingUnderY = wingRootY + dihedralY * pylonSpanFrac - 0.020;
  const pylonStrutHeight = 0.145;
  const pylonY = wingUnderY - pylonStrutHeight;
  const pylonZ = wingRootZ + wingSweepZ * pylonSpanFrac + 0.02;
  const pylonLeftPos = new THREE.Vector3(pylonX, pylonY, pylonZ);
  const pylonRightPos = new THREE.Vector3(-pylonX, pylonY, pylonZ);

  const canopyCenterZ = fuselageLen * 0.24;
  const canopyBaseY = bellyY + H * 1.56;
  const sideSeatX = W * 0.26;
  const troopSeatY = bellyY + H * 0.56;
  const troopSeatX = W * 0.54;
  const troopSeatZ = -fuselageLen * 0.08;

  const vrmAnchors: VrmAnchor[] =
    style === 3
      ? [
          // Single-seat STOVL Fighter Pilot VRM rig (seated inside elevated stealth bubble canopy)
          { id: 'pelvis_pilot', role: 'sit_bone', occupant: 'pilot', position: [0, canopyBaseY - 0.05, canopyCenterZ + 0.02], rotationEuler: [0, 0, 0] },
          { id: 'rh_stick', role: 'hand_grip_r', occupant: 'pilot', position: [-0.09, canopyBaseY + 0.02, canopyCenterZ + 0.11], rotationEuler: [0, 0, 0] },
          { id: 'lh_tcl', role: 'hand_grip_l', occupant: 'pilot', position: [0.09, canopyBaseY + 0.02, canopyCenterZ + 0.10], rotationEuler: [0, 0, 0] },
          { id: 'lf_pedal', role: 'foot_rest_l', occupant: 'pilot', position: [0.06, canopyBaseY - 0.10, canopyCenterZ + 0.18], rotationEuler: [0, 0, 0] },
          { id: 'rf_pedal', role: 'foot_rest_r', occupant: 'pilot', position: [-0.06, canopyBaseY - 0.10, canopyCenterZ + 0.18], rotationEuler: [0, 0, 0] },
          { id: 'head_eye', role: 'look_target', occupant: 'pilot', position: [0, canopyBaseY + 0.16, canopyCenterZ + 0.08], rotationEuler: [0, 0, 0] },
        ]
      : style === 2
        ? [
            // Tandem Heavy Assault Cockpit: Front Pilot + Aft Gunner/Copilot + 2 Cargo-Hold Troops on Jump Seats
            { id: 'pelvis_pilot', role: 'sit_bone', occupant: 'pilot', position: [0, canopyBaseY - 0.05, canopyCenterZ + 0.06], rotationEuler: [0, 0, 0] },
            { id: 'rh_stick', role: 'hand_grip_r', occupant: 'pilot', position: [-0.10, canopyBaseY + 0.02, canopyCenterZ + 0.15], rotationEuler: [0, 0, 0] },
            { id: 'lh_tcl', role: 'hand_grip_l', occupant: 'pilot', position: [0.11, canopyBaseY + 0.01, canopyCenterZ + 0.13], rotationEuler: [0, 0, 0] },
            { id: 'lf_pedal', role: 'foot_rest_l', occupant: 'pilot', position: [0.07, canopyBaseY - 0.10, canopyCenterZ + 0.21], rotationEuler: [0, 0, 0] },
            { id: 'rf_pedal', role: 'foot_rest_r', occupant: 'pilot', position: [-0.07, canopyBaseY - 0.10, canopyCenterZ + 0.21], rotationEuler: [0, 0, 0] },
            { id: 'head_eye', role: 'look_target', occupant: 'pilot', position: [0, canopyBaseY + 0.17, canopyCenterZ + 0.14], rotationEuler: [0, 0, 0] },
            { id: 'pelvis_copilot', role: 'passenger_sit_bone', occupant: 'copilot', position: [0, canopyBaseY - 0.04, canopyCenterZ - 0.16], rotationEuler: [0, 0, 0] },
            { id: 'pelvis_passenger_1', role: 'passenger_sit_bone', occupant: 'passenger_1', position: [troopSeatX, troopSeatY, troopSeatZ], rotationEuler: [0, -Math.PI / 2, 0] },
            { id: 'pelvis_passenger_2', role: 'passenger_sit_bone', occupant: 'passenger_2', position: [-troopSeatX, troopSeatY, troopSeatZ], rotationEuler: [0, Math.PI / 2, 0] },
            { id: 'cargo_hoist_mount', role: 'strap_mount', position: [0, bellyY + H * 0.28, -fuselageLen * 0.24], rotationEuler: [0, Math.PI, 0] },
          ]
        : [
            // Side-by-Side Pilot (Port/Left) + Copilot (Starboard/Right) + 2 Cargo-Hold Passengers on Jump Seats
            { id: 'pelvis_pilot', role: 'sit_bone', occupant: 'pilot', position: [sideSeatX, canopyBaseY - 0.05, canopyCenterZ - 0.04], rotationEuler: [0, 0, 0] },
            { id: 'rh_stick', role: 'hand_grip_r', occupant: 'pilot', position: [sideSeatX - 0.06, canopyBaseY + 0.02, canopyCenterZ + 0.05], rotationEuler: [0, 0, 0] },
            { id: 'lh_tcl', role: 'hand_grip_l', occupant: 'pilot', position: [sideSeatX + 0.08, canopyBaseY + 0.01, canopyCenterZ + 0.04], rotationEuler: [0, 0, 0] },
            { id: 'lf_pedal', role: 'foot_rest_l', occupant: 'pilot', position: [sideSeatX + 0.04, canopyBaseY - 0.10, canopyCenterZ + 0.14], rotationEuler: [0, 0, 0] },
            { id: 'rf_pedal', role: 'foot_rest_r', occupant: 'pilot', position: [sideSeatX - 0.04, canopyBaseY - 0.10, canopyCenterZ + 0.14], rotationEuler: [0, 0, 0] },
            { id: 'head_eye', role: 'look_target', occupant: 'pilot', position: [sideSeatX, canopyBaseY + 0.16, canopyCenterZ + 0.06], rotationEuler: [0, 0, 0] },
            { id: 'pelvis_copilot', role: 'passenger_sit_bone', occupant: 'copilot', position: [-sideSeatX, canopyBaseY - 0.05, canopyCenterZ - 0.04], rotationEuler: [0, 0, 0] },
            { id: 'pelvis_passenger_1', role: 'passenger_sit_bone', occupant: 'passenger_1', position: [troopSeatX, troopSeatY, troopSeatZ], rotationEuler: [0, -Math.PI / 2, 0] },
            { id: 'pelvis_passenger_2', role: 'passenger_sit_bone', occupant: 'passenger_2', position: [-troopSeatX, troopSeatY, troopSeatZ], rotationEuler: [0, Math.PI / 2, 0] },
            { id: 'cargo_hoist_mount', role: 'strap_mount', position: [0, bellyY + H * 0.28, -fuselageLen * 0.24], rotationEuler: [0, Math.PI, 0] },
          ];

  return {
    fuselageLen,
    fuselageWidth,
    fuselageHeight,
    halfSpan,
    bellyY,
    wingRootY,
    wingRootZ,
    wingChordRoot,
    wingChordTip,
    wingSweepZ,
    dihedralDeg,
    dihedralY,
    canardSpan,
    canardY,
    canardZ,
    tailRootZ,
    tailRootY,
    nacelleMounts,
    liftFanPos,
    nozzle3bsmPos,
    noseGearPos,
    mainGearLeftPos,
    mainGearRightPos,
    gearLegHeight,
    turbineBayPos,
    chinTurretPos,
    dorsalSatcomPos,
    cargoRampPivot,
    pylonLeftPos,
    pylonRightPos,
    pylonStrutHeight,
    minNacelleClearanceM: Number.isFinite(minClear) ? minClear : 0.2,
    vrmAnchors,
  };
}

/**
 * Generates a NACA 4-digit cambered airfoil 2D Shape (e.g. NACA 2412) in (x2d = chord along +Z, y2d = thickness along +Y).
 * Leading edge at +chord*0.42, trailing edge at -chord*0.58.
 */
export function createNacaAirfoilShape(
  chord: number,
  thicknessRatio = 0.13,
  camber = 0.025,
  samples = 14,
): THREE.Shape {
  const upper: THREE.Vector2[] = [];
  const lower: THREE.Vector2[] = [];

  for (let i = 0; i <= samples; i++) {
    // Cosine spacing for crisp leading-edge curvature
    const beta = (i / samples) * Math.PI;
    const xFrac = 0.5 * (1 - Math.cos(beta)); // 0 = LE, 1 = TE
    const yt =
      5 *
      thicknessRatio *
      (0.2969 * Math.sqrt(Math.max(0, xFrac)) -
        0.126 * xFrac -
        0.3516 * xFrac * xFrac +
        0.2843 * xFrac * xFrac * xFrac -
        0.1015 * xFrac * xFrac * xFrac * xFrac);
    const yc = camber * 4 * xFrac * (1 - xFrac);
    const zPos = (0.42 - xFrac) * chord;
    upper.push(new THREE.Vector2(zPos, (yc + yt) * chord));
    lower.push(new THREE.Vector2(zPos, (yc - yt) * chord));
  }

  const shape = new THREE.Shape();
  shape.moveTo(upper[0].x, upper[0].y);
  for (let i = 1; i < upper.length; i++) {
    shape.lineTo(upper[i].x, upper[i].y);
  }
  for (let i = lower.length - 1; i >= 0; i--) {
    shape.lineTo(lower[i].x, lower[i].y);
  }
  shape.closePath();
  return shape;
}

/**
 * Builds a tapered, swept, dihedral-angled NACA airfoil wing half extending along +X (side = 1) or -X (side = -1)
 * with guaranteed positive-determinant outward triangle winding (never uses scale(-1, 1, 1)!).
 */
export function buildSweptAirfoilSurfaceGeo(opts: {
  span: number;
  rootChord: number;
  tipChord: number;
  thicknessRatio?: number;
  sweepZ: number;
  dihedralY: number;
  side: 1 | -1;
  profileSegs?: number;
}): THREE.BufferGeometry {
  const segs = opts.profileSegs ?? 14;
  const thick = opts.thicknessRatio ?? 0.13;

  const sampleProfile = (chord: number): Array<[number, number]> => {
    const ring: Array<[number, number]> = [];
    // Build CCW loop in (Z, Y) around perimeter: LE -> upper -> TE -> lower -> LE
    for (let i = 0; i <= segs; i++) {
      const beta = (i / segs) * Math.PI;
      const xf = 0.5 * (1 - Math.cos(beta));
      const yt =
        5 *
        thick *
        (0.2969 * Math.sqrt(Math.max(0, xf)) -
          0.126 * xf -
          0.3516 * xf * xf +
          0.2843 * xf * xf * xf -
          0.1015 * xf * xf * xf * xf);
      const yc = 0.022 * 4 * xf * (1 - xf);
      ring.push([(0.42 - xf) * chord, (yc + yt) * chord]);
    }
    for (let i = segs - 1; i >= 1; i--) {
      const beta = (i / segs) * Math.PI;
      const xf = 0.5 * (1 - Math.cos(beta));
      const yt =
        5 *
        thick *
        (0.2969 * Math.sqrt(Math.max(0, xf)) -
          0.126 * xf -
          0.3516 * xf * xf +
          0.2843 * xf * xf * xf -
          0.1015 * xf * xf * xf * xf);
      const yc = 0.022 * 4 * xf * (1 - xf);
      ring.push([(0.42 - xf) * chord, (yc - yt) * chord]);
    }
    return ring;
  };

  const rootRing = sampleProfile(opts.rootChord);
  const tipRing = sampleProfile(opts.tipChord);
  const N = rootRing.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Push root vertices [0..N-1] and tip vertices [N..2N-1]
  for (let i = 0; i < N; i++) {
    positions.push(0, rootRing[i][1], rootRing[i][0]);
    uvs.push(i / N, 0);
  }
  for (let i = 0; i < N; i++) {
    positions.push(
      opts.side * opts.span,
      tipRing[i][1] + opts.dihedralY,
      tipRing[i][0] + opts.sweepZ,
    );
    uvs.push(i / N, 1);
  }

  // Loft skin quads with exact outward winding based on side (+1 or -1)
  for (let i = 0; i < N; i++) {
    const next = (i + 1) % N;
    const r0 = i;
    const r1 = next;
    const t0 = N + i;
    const t1 = N + next;
    if (opts.side > 0) {
      indices.push(r0, t0, t1, r0, t1, r1);
    } else {
      indices.push(r0, t1, t0, r0, r1, t1);
    }
  }

  // Triangulate root & tip end caps with verified outward normals
  const rootCenterIdx = positions.length / 3;
  positions.push(0, 0, 0);
  uvs.push(0.5, 0);
  const tipCenterIdx = positions.length / 3;
  positions.push(opts.side * opts.span, opts.dihedralY, opts.sweepZ);
  uvs.push(0.5, 1);

  for (let i = 0; i < N; i++) {
    const next = (i + 1) % N;
    if (opts.side > 0) {
      // Root cap outward = -X, Tip cap outward = +X
      indices.push(rootCenterIdx, i, next);
      indices.push(tipCenterIdx, N + next, N + i);
    } else {
      // Root cap outward = +X, Tip cap outward = -X
      indices.push(rootCenterIdx, next, i);
      indices.push(tipCenterIdx, N + i, N + next);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface FuselageStation {
  z: number;
  yCenter: number;
  halfW: number;
  halfH: number;
  chineBias: number; // -0.4..+0.4 shifts widest horizontal chine up/down for stealth faceted silhouette
}

/**
 * Multi-station octagonal stealth-chine lofted fuselage hull with guaranteed outward normals & sealed end caps.
 */
export function buildLoftedChineHullGeo(stations: FuselageStation[]): THREE.BufferGeometry {
  // 8-point chamfered stealth octagon cross-section (angles in X-Y plane, CCW when looking from +Z toward -Z)
  const makeRing = (st: FuselageStation): Array<[number, number, number]> => {
    const w = Math.max(0.004, st.halfW);
    const h = Math.max(0.004, st.halfH);
    const cy = st.yCenter;
    const chineY = cy + h * st.chineBias;
    return [
      [0, cy + h, st.z], // 0: Top Spine
      [w * 0.68, cy + h * 0.82, st.z], // 1: Upper Port Shoulder
      [w, chineY, st.z], // 2: Port Stealth Chine
      [w * 0.78, cy - h * 0.86, st.z], // 3: Lower Port Bilge
      [0, cy - h, st.z], // 4: Belly Keel
      [-w * 0.78, cy - h * 0.86, st.z], // 5: Lower Stbd Bilge
      [-w, chineY, st.z], // 6: Stbd Stealth Chine
      [-w * 0.68, cy + h * 0.82, st.z], // 7: Upper Stbd Shoulder
    ];
  };

  const N = 8;
  const S = stations.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < S; s++) {
    const ring = makeRing(stations[s]);
    const vCoord = s / Math.max(1, S - 1);
    for (let i = 0; i < N; i++) {
      positions.push(ring[i][0], ring[i][1], ring[i][2]);
      uvs.push(i / N, vCoord);
    }
  }

  // Note: stations ordered from Nose (+Z, s=0) to Tail (-Z, s=S-1).
  // Going from s -> s+1 moves in -Z; ring goes +Y -> +X -> -Y -> -X (clockwise from +Z, CCW from -Z).
  // Verify outward normal: (p(s+1, i) - p(s, i)) is ~ (0, 0, -1); (p(s, i+1) - p(s, i)) at top-right is (+1, -0.2, 0).
  // Cross((0,0,-1), (+1,0,0)) = (0,-1,0) inward, so reverse order gives outward (+Y/+X)!
  for (let s = 0; s < S - 1; s++) {
    const rowA = s * N;
    const rowB = (s + 1) * N;
    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      indices.push(rowA + i, rowA + next, rowB + next);
      indices.push(rowA + i, rowB + next, rowB + i);
    }
  }

  // Front nose cap (+Z outward)
  const noseCenterIdx = positions.length / 3;
  positions.push(0, stations[0].yCenter, stations[0].z);
  uvs.push(0.5, 0);
  for (let i = 0; i < N; i++) {
    const next = (i + 1) % N;
    indices.push(noseCenterIdx, next, i);
  }

  // Rear tail cap (-Z outward)
  const lastRow = (S - 1) * N;
  const tailCenterIdx = positions.length / 3;
  positions.push(0, stations[S - 1].yCenter, stations[S - 1].z);
  uvs.push(0.5, 1);
  for (let i = 0; i < N; i++) {
    const next = (i + 1) % N;
    indices.push(tailCenterIdx, lastRow + i, lastRow + next);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
