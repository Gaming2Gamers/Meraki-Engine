import * as THREE from 'three';
import { VrmAnchor } from '../../types/recipe';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import {
  buildControlVrmAnchors,
  DRIVE_MODES,
  HEADLIGHT_MODES,
  solveGuardedTogglePose,
  solveHPatternGearPose,
  solveRotaryDetentAngleRad,
  TRANSFER_4WD_MODES,
  VehicleControlArchetypeId,
  VehicleControlSim,
} from './controlLogic';
import {
  ControlSurfacePattern,
  createCockpitLegendTexture,
  createControlSurfaceTextures,
} from './controlTextures';

export interface VehicleControlBuildSpec {
  archetype: VehicleControlArchetypeId;
  seed: number;
  bezelPattern: ControlSurfacePattern;
  bezelHex: string;
  metalHex: string;
  accentHex: string;
  gripHex: string;
  ledHex: string;
  sizeScale: number;
}

export interface VehicleControlBuildOutput {
  root: THREE.Group;
  housingTier: THREE.Group;
  actuatorTier: THREE.Group;
  trimTier: THREE.Group;
  vrmAnchors: VrmAnchor[];
  syncPose: (sim: VehicleControlSim, dt: number, elapsed: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

/** Creates a chamfered automotive mounting bezel plate via ExtrudeGeometry (det=+1, grounded at y=0). */
function buildBezelPlateGeo(
  w: number,
  d: number,
  h: number,
  cornerR: number,
  holes?: Array<{ x: number; z: number; w: number; d: number }>,
): THREE.BufferGeometry {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const r = Math.min(cornerR, hw * 0.45, hd * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  if (holes) {
    for (const hl of holes) {
      // CW hole path in (x_2d = +X, y_2d = -Z) plane
      const p = new THREE.Path();
      const x0 = hl.x - hl.w * 0.5;
      const x1 = hl.x + hl.w * 0.5;
      const y0 = -hl.z - hl.d * 0.5;
      const y1 = -hl.z + hl.d * 0.5;
      p.moveTo(x0, y0);
      p.lineTo(x0, y1);
      p.lineTo(x1, y1);
      p.lineTo(x1, y0);
      p.closePath();
      shape.holes.push(p);
    }
  }

  const bevel = Math.min(0.004, h * 0.22);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  g.computeVertexNormals();
  return g;
}

function addHexBolts(
  parent: THREE.Group,
  positions: Array<[number, number, number]>,
  radius: number,
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
) {
  const boltGeo = new THREE.CylinderGeometry(radius, radius * 1.05, radius * 0.9, 6);
  disposables.push(boltGeo);
  for (const [x, y, z] of positions) {
    const m = new THREE.Mesh(boltGeo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
  }
}

function tagInteractive(obj: THREE.Object3D, action: string, payload?: string) {
  obj.traverse((child) => {
    child.userData.controlAction = action;
    if (payload !== undefined) child.userData.controlPayload = payload;
  });
}

/**
 * Builds high-precision automotive/motorsport cockpit controls (shifters, switches, rotary dials,
 * tactile buttons) with real moving 3D pivot groups, live LEDs, and clickable 3D hit regions!
 */
export function buildProceduralVehicleControl(spec: VehicleControlBuildSpec): VehicleControlBuildOutput {
  const disposables: Array<{ dispose: () => void }> = [];
  const S = THREE.MathUtils.clamp(spec.sizeScale, 0.7, 1.45);

  const root = new THREE.Group();
  root.name = `vehicle_control_${spec.archetype}`;
  const housingTier = new THREE.Group();
  housingTier.name = 'tier_bezel_housing';
  const actuatorTier = new THREE.Group();
  actuatorTier.name = 'tier_moving_actuator';
  const trimTier = new THREE.Group();
  trimTier.name = 'tier_hardware_trim';
  root.add(housingTier, actuatorTier, trimTier);

  const bezelTex = createControlSurfaceTextures({
    pattern: spec.bezelPattern,
    primaryHex: spec.bezelHex,
    secondaryHex: '#181c24',
    seed: spec.seed + 3,
    disposables,
  });
  const metalTex = createControlSurfaceTextures({
    pattern: 'brushed_billet',
    primaryHex: spec.metalHex,
    secondaryHex: '#7d8694',
    seed: spec.seed + 9,
    disposables,
  });
  const knurlTex = createControlSurfaceTextures({
    pattern: 'knurled_diamond',
    primaryHex: spec.metalHex,
    secondaryHex: '#353c48',
    seed: spec.seed + 15,
    disposables,
  });
  const leatherTex = createControlSurfaceTextures({
    pattern: 'sport_leather',
    primaryHex: spec.gripHex,
    secondaryHex: '#14171d',
    seed: spec.seed + 23,
    disposables,
  });

  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: bezelTex.albedoMap,
    normalMap: bezelTex.normalMap,
    normalScale: new THREE.Vector2(0.20, 0.20),
    roughness: spec.bezelPattern === 'carbon_twill' ? 0.26 : 0.44,
    metalness: spec.bezelPattern === 'brushed_billet' ? 0.80 : 0.16,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: metalTex.albedoMap,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.22,
    metalness: 0.90,
  });
  const knurlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: knurlTex.albedoMap,
    normalMap: knurlTex.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.32,
    metalness: 0.86,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leatherTex.albedoMap,
    normalMap: leatherTex.normalMap,
    normalScale: new THREE.Vector2(0.30, 0.30),
    roughness: 0.66,
    metalness: 0.04,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.accentHex),
    roughness: 0.26,
    metalness: 0.25,
    clearcoat: 0.72,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x161a21,
    roughness: 0.62,
    metalness: 0.2,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.ledHex),
    emissive: new THREE.Color(spec.ledHex),
    emissiveIntensity: 1.8,
    roughness: 0.25,
    metalness: 0.05,
  });
  disposables.push(bezelMat, metalMat, knurlMat, gripMat, accentMat, darkMat, ledMat);

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const makeMesh = (g: THREE.BufferGeometry, m: THREE.Material, name?: string) => {
    const mesh = new THREE.Mesh(track(g), m);
    if (name) mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  let vrmAnchors: VrmAnchor[] = buildControlVrmAnchors([0, 0.24 * S, 0]);
  let syncPose: (sim: VehicleControlSim, dt: number, elapsed: number) => void = () => {};

  const setLed = (mat: THREE.MeshStandardMaterial, on: boolean, hex?: string, intensity = 2.0) => {
    if (hex) {
      mat.color.set(hex);
      mat.emissive.set(hex);
    }
    mat.emissiveIntensity = on ? intensity : 0.08;
  };

  // =========================================================================
  // 1. 6-SPEED GATED H-PATTERN MANUAL SHIFTER (`shifter_hpattern`)
  // =========================================================================
  if (spec.archetype === 'shifter_hpattern') {
    const baseW = 0.24 * S;
    const baseD = 0.26 * S;
    const baseH = 0.052 * S;

    // Lower aluminum console mounting pedestal + pleated leather shift skirt + CNC gated chrome top plate!
    const ped = makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.022 * S), bezelMat, 'shifter_base');
    housingTier.add(ped);

    // True CNC H-pattern gate plate with real CW gate channel slots!
    const gateSlots = [
      { x: -0.060 * S, z: -0.044 * S, w: 0.014 * S, d: 0.054 * S }, // R
      { x: -0.030 * S, z: 0, w: 0.014 * S, d: 0.118 * S }, // 1-2
      { x: 0.0, z: 0, w: 0.014 * S, d: 0.118 * S }, // 3-4
      { x: 0.030 * S, z: 0, w: 0.014 * S, d: 0.118 * S }, // 5-6
      { x: -0.015 * S, z: 0, w: 0.098 * S, d: 0.016 * S }, // Neutral crossbar
    ];
    const gatePlate = makeMesh(buildBezelPlateGeo(0.18 * S, 0.185 * S, 0.012 * S, 0.018 * S, gateSlots), metalMat, 'h_gate_plate');
    gatePlate.position.y = baseH;
    trimTier.add(gatePlate);

    // Dark recessed mechanism well beneath the gate slots
    const well = makeMesh(new THREE.BoxGeometry(0.15 * S, 0.014 * S, 0.15 * S), darkMat);
    well.position.y = baseH - 0.004 * S;
    housingTier.add(well);

    // 4 Corner socket-head bolts
    addHexBolts(
      trimTier,
      [
        [-0.072 * S, baseH + 0.014 * S, -0.074 * S],
        [0.072 * S, baseH + 0.014 * S, -0.074 * S],
        [-0.072 * S, baseH + 0.014 * S, 0.074 * S],
        [0.072 * S, baseH + 0.014 * S, 0.074 * S],
      ],
      0.007 * S,
      knurlMat,
      disposables,
    );

    // Articulated spherical gimbal pivot + chrome lever rod + CNC knurled billet shift knob!
    const pivot = new THREE.Group();
    pivot.position.set(0, baseH - 0.01 * S, 0);
    actuatorTier.add(pivot);

    const ball = makeMesh(new THREE.SphereGeometry(0.022 * S, 14, 12), darkMat);
    const shaft = makeMesh(new THREE.CylinderGeometry(0.0075 * S, 0.009 * S, 0.21 * S, 14), metalMat);
    shaft.position.y = 0.105 * S;
    const collar = makeMesh(new THREE.CylinderGeometry(0.016 * S, 0.012 * S, 0.026 * S, 16), accentMat);
    collar.position.y = 0.185 * S;
    const knob = makeMesh(new THREE.SphereGeometry(0.034 * S, 22, 18), gripMat, 'shift_knob');
    knob.scale.set(1, 1.08, 1);
    knob.position.y = 0.228 * S;
    // Top inlaid shift-pattern cap medallion
    const capTex = createCockpitLegendTexture({
      title: '1 3 5',
      subtitle: 'R 2 4 6',
      bgHex: '#181c24',
      fgHex: '#f1f5f9',
      accentHex: spec.accentHex,
      shape: 'circle',
      disposables,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: capTex, roughness: 0.25, metalness: 0.4 });
    disposables.push(capMat);
    const cap = makeMesh(new THREE.CylinderGeometry(0.020 * S, 0.020 * S, 0.004 * S, 20), capMat);
    cap.position.y = 0.264 * S;
    pivot.add(ball, shaft, collar, knob, cap);
    tagInteractive(pivot, 'primary_click');

    // Status LED strip on front edge of bezel
    const ledBar = makeMesh(new THREE.BoxGeometry(0.065 * S, 0.006 * S, 0.008 * S), ledMat);
    ledBar.position.set(0, baseH + 0.002 * S, baseD * 0.44);
    trimTier.add(ledBar);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.22 * S, 0]);
    syncPose = (sim, dt) => {
      const target = solveHPatternGearPose(sim.primaryIdx);
      const alpha = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
      pivot.rotation.x = THREE.MathUtils.lerp(pivot.rotation.x, target.pitchXRad, alpha);
      pivot.rotation.z = THREE.MathUtils.lerp(pivot.rotation.z, target.rollZRad, alpha);
      setLed(ledMat, target.gear !== 'N', target.gear === 'R' ? '#ef4444' : '#f59e0b');
    };
  }

  // =========================================================================
  // 2. RALLY SEQUENTIAL PULL-SHIFTER (`shifter_sequential`)
  // =========================================================================
  else if (spec.archetype === 'shifter_sequential') {
    const baseW = 0.19 * S;
    const baseD = 0.26 * S;
    const baseH = 0.065 * S;

    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.018 * S), bezelMat));
    // Twin CNC billet aluminum structural side tower cheeks
    for (const sx of [-1, 1]) {
      const cheek = makeMesh(new THREE.BoxGeometry(0.016 * S, 0.135 * S, 0.145 * S), metalMat);
      cheek.position.set(sx * 0.044 * S, baseH + 0.065 * S, 0);
      housingTier.add(cheek);
    }
    // Exposed hydraulic return damper cylinder + clevis crossbar & piston rod into lever
    const damper = makeMesh(new THREE.CylinderGeometry(0.016 * S, 0.016 * S, 0.095 * S, 14), accentMat);
    damper.rotation.x = Math.PI * 0.5;
    damper.position.set(0, baseH + 0.08 * S, -0.078 * S);
    const damperClevisPin = makeMesh(new THREE.CylinderGeometry(0.006 * S, 0.006 * S, 0.104 * S, 12), knurlMat);
    damperClevisPin.rotation.z = Math.PI * 0.5;
    damperClevisPin.position.set(0, baseH + 0.08 * S, -0.056 * S);
    const damperRod = makeMesh(new THREE.CylinderGeometry(0.005 * S, 0.005 * S, 0.045 * S, 10), metalMat);
    damperRod.rotation.x = Math.PI * 0.5;
    damperRod.position.set(0, baseH + 0.08 * S, -0.018 * S);
    trimTier.add(damper, damperClevisPin, damperRod);

    addHexBolts(
      trimTier,
      [
        [-0.072 * S, baseH + 0.004 * S, -0.10 * S],
        [0.072 * S, baseH + 0.004 * S, -0.10 * S],
        [-0.072 * S, baseH + 0.004 * S, 0.10 * S],
        [0.072 * S, baseH + 0.004 * S, 0.10 * S],
      ],
      0.007 * S,
      knurlMat,
      disposables,
    );

    // Transverse main pivot axle bolt bridging both CNC side tower cheeks through lever pivot
    const pivotAxle = makeMesh(new THREE.CylinderGeometry(0.008 * S, 0.008 * S, 0.108 * S, 14), knurlMat);
    pivotAxle.rotation.z = Math.PI * 0.5;
    pivotAxle.position.set(0, baseH + 0.055 * S, 0);
    housingTier.add(pivotAxle);

    // Tall rally billet lever + knurled carbon/alloy grip handle + red reverse lockout collar
    const pivot = new THREE.Group();
    pivot.position.set(0, baseH + 0.055 * S, 0);
    actuatorTier.add(pivot);

    const rod = makeMesh(new THREE.CylinderGeometry(0.009 * S, 0.012 * S, 0.24 * S, 14), metalMat);
    rod.position.y = 0.105 * S;
    const revCollar = makeMesh(new THREE.CylinderGeometry(0.018 * S, 0.018 * S, 0.022 * S, 16), accentMat);
    revCollar.position.y = 0.21 * S;
    const handle = makeMesh(new THREE.CylinderGeometry(0.020 * S, 0.018 * S, 0.135 * S, 18), knurlMat);
    handle.position.y = 0.295 * S;
    const cap = makeMesh(new THREE.SphereGeometry(0.020 * S, 14, 10), accentMat);
    cap.position.y = 0.362 * S;
    pivot.add(rod, revCollar, handle, cap);
    tagInteractive(pivot, 'upshift');

    const ledBar = makeMesh(new THREE.BoxGeometry(0.07 * S, 0.008 * S, 0.012 * S), ledMat);
    ledBar.position.set(0, baseH + 0.004 * S, 0.105 * S);
    trimTier.add(ledBar);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.34 * S, 0]);
    syncPose = (sim, dt) => {
      const targetPitch = sim.pulseTimer > 0 ? sim.pulseDir * 0.24 : 0;
      const alpha = dt > 0 ? 1 - Math.exp(-18 * dt) : 1;
      pivot.rotation.x = THREE.MathUtils.lerp(pivot.rotation.x, targetPitch, alpha);
      setLed(ledMat, sim.primaryIdx !== 1, sim.primaryIdx === 0 ? '#ef4444' : '#38bdf8');
    };
  }

  // =========================================================================
  // 3. AUTOMATIC T-HANDLE CONSOLE SHIFTER (`shifter_auto_tbar`)
  // =========================================================================
  else if (spec.archetype === 'shifter_auto_tbar') {
    const baseW = 0.20 * S;
    const baseD = 0.30 * S;
    const baseH = 0.058 * S;

    const slot = [{ x: -0.02 * S, z: 0, w: 0.024 * S, d: 0.18 * S }];
    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.024 * S, slot), bezelMat));

    // Brushed PRNDS backlit bezel strip along right side of shift slot
    const prndsTex = createCockpitLegendTexture({
      title: 'P R N',
      subtitle: 'D  S',
      bgHex: '#10141c',
      fgHex: '#f8fafc',
      accentHex: spec.ledHex,
      disposables,
    });
    const prndsMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: prndsTex, roughness: 0.28, metalness: 0.2 });
    disposables.push(prndsMat);
    const strip = makeMesh(new THREE.BoxGeometry(0.058 * S, 0.005 * S, 0.18 * S), prndsMat);
    strip.position.set(0.044 * S, baseH + 0.002 * S, 0);
    trimTier.add(strip);

    // Sculpted chrome/leather T-Handle lever with thumb detent button
    const pivot = new THREE.Group();
    pivot.position.set(-0.02 * S, baseH - 0.01 * S, 0);
    actuatorTier.add(pivot);

    const stem = makeMesh(new THREE.CylinderGeometry(0.011 * S, 0.014 * S, 0.175 * S, 16), metalMat);
    stem.position.y = 0.09 * S;
    const tBar = makeMesh(new THREE.CylinderGeometry(0.021 * S, 0.021 * S, 0.125 * S, 18), gripMat);
    tBar.rotation.z = Math.PI * 0.5;
    tBar.position.y = 0.185 * S;
    // Brushed metallic end caps & left thumb release trigger
    for (const sx of [-1, 1]) {
      const end = makeMesh(new THREE.SphereGeometry(0.021 * S, 12, 10), metalMat);
      end.scale.set(0.55, 1, 1);
      end.position.set(sx * 0.062 * S, 0.185 * S, 0);
      pivot.add(end);
    }
    const thumbBtn = makeMesh(new THREE.BoxGeometry(0.022 * S, 0.016 * S, 0.014 * S), accentMat);
    thumbBtn.position.set(-0.048 * S, 0.185 * S, 0.020 * S);
    pivot.add(stem, tBar, thumbBtn);
    tagInteractive(pivot, 'primary_click');

    const ledDot = makeMesh(new THREE.CylinderGeometry(0.008 * S, 0.008 * S, 0.006 * S, 12), ledMat);
    ledDot.position.set(0.044 * S, baseH + 0.004 * S, -0.11 * S);
    trimTier.add(ledDot);

    vrmAnchors = buildControlVrmAnchors([-0.02 * S, baseH + 0.185 * S, 0]);
    syncPose = (sim, dt) => {
      const targetPitch = THREE.MathUtils.lerp(-0.34, 0.30, sim.primaryIdx / 4);
      const alpha = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
      pivot.rotation.x = THREE.MathUtils.lerp(pivot.rotation.x, targetPitch, alpha);
      setLed(ledMat, sim.primaryIdx > 0, sim.primaryIdx === 1 ? '#ef4444' : sim.primaryIdx === 4 ? '#f59e0b' : '#10b981');
    };
  }

  // =========================================================================
  // 4. STEERING COLUMN SHIFT PADDLES & TURN STALK (`shifter_paddle_stalk`)
  // =========================================================================
  else if (spec.archetype === 'shifter_paddle_stalk') {
    // Grounded mounting column pedestal + central steering hub housing
    const stand = makeMesh(new THREE.CylinderGeometry(0.078 * S, 0.095 * S, 0.042 * S, 24), bezelMat);
    stand.position.y = 0.021 * S;
    const colPost = makeMesh(new THREE.CylinderGeometry(0.044 * S, 0.052 * S, 0.18 * S, 20), darkMat);
    colPost.position.y = 0.12 * S;
    const hub = makeMesh(new THREE.CylinderGeometry(0.068 * S, 0.068 * S, 0.09 * S, 24), bezelMat);
    hub.rotation.x = Math.PI * 0.5;
    hub.position.set(0, 0.22 * S, 0);
    housingTier.add(stand, colPost, hub);

    // Sculpted Left (-) and Right (+) F1 Carbon/Aluminum Shift Paddles!
    const buildPaddle = (sx: number, action: string) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(sx * 0.062 * S, 0.22 * S, -0.015 * S);
      const arm = makeMesh(new THREE.BoxGeometry(0.062 * S, 0.022 * S, 0.012 * S), metalMat);
      arm.position.set(sx * 0.028 * S, 0, 0);
      const blade = makeMesh(new THREE.BoxGeometry(0.052 * S, 0.145 * S, 0.008 * S), bezelMat);
      blade.position.set(sx * 0.072 * S, 0.012 * S, 0.006 * S);
      const stripe = makeMesh(new THREE.BoxGeometry(0.016 * S, 0.042 * S, 0.010 * S), accentMat);
      stripe.position.set(sx * 0.074 * S, 0.048 * S, 0.008 * S);
      pGrp.add(arm, blade, stripe);
      tagInteractive(pGrp, action);
      actuatorTier.add(pGrp);
      return pGrp;
    };
    const leftPaddle = buildPaddle(-1, 'paddle_down');
    const rightPaddle = buildPaddle(1, 'paddle_up');

    // Left Turn-Signal / High-Beam Column Stalk
    const stalkGrp = new THREE.Group();
    stalkGrp.position.set(-0.058 * S, 0.215 * S, -0.032 * S);
    const stalkRod = makeMesh(
      buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(-0.075 * S, 0.008 * S, 0.012 * S),
          new THREE.Vector3(-0.145 * S, 0.018 * S, 0.022 * S),
        ]),
        8,
        8,
        (u) => THREE.MathUtils.lerp(0.007 * S, 0.012 * S, u),
      ),
      darkMat,
    );
    const stalkTip = makeMesh(new THREE.CylinderGeometry(0.014 * S, 0.012 * S, 0.042 * S, 14), knurlMat);
    stalkTip.rotation.z = Math.PI * 0.5;
    stalkTip.position.set(-0.155 * S, 0.019 * S, 0.022 * S);
    stalkGrp.add(stalkRod, stalkTip);
    tagInteractive(stalkGrp, 'stalk_left');
    actuatorTier.add(stalkGrp);

    const ledRing = makeMesh(new THREE.TorusGeometry(0.052 * S, 0.004 * S, 8, 24), ledMat);
    ledRing.position.set(0, 0.22 * S, 0.046 * S);
    trimTier.add(ledRing);

    vrmAnchors = buildControlVrmAnchors([0.13 * S, 0.23 * S, 0]);
    syncPose = (sim, dt, elapsed) => {
      const alpha = dt > 0 ? 1 - Math.exp(-18 * dt) : 1;
      const rPull = sim.pulseTimer > 0 && sim.pulseDir > 0 ? -0.28 : 0;
      const lPull = sim.pulseTimer > 0 && sim.pulseDir < 0 ? 0.28 : 0;
      rightPaddle.rotation.y = THREE.MathUtils.lerp(rightPaddle.rotation.y, rPull, alpha);
      leftPaddle.rotation.y = THREE.MathUtils.lerp(leftPaddle.rotation.y, lPull, alpha);
      const stalkTarget = sim.secondaryIdx === 1 ? -0.22 : sim.secondaryIdx === 3 ? 0.22 : 0;
      stalkGrp.rotation.z = THREE.MathUtils.lerp(stalkGrp.rotation.z, stalkTarget, alpha);
      const blink = sim.secondaryIdx !== 2 && Math.sin(elapsed * 8) > 0;
      setLed(ledMat, blink, '#10b981');
    };
  }

  // =========================================================================
  // 5. FIGHTER-JET GUARDED TOGGLE SWITCH (`switch_toggle_guarded`)
  // =========================================================================
  else if (spec.archetype === 'switch_toggle_guarded') {
    const baseW = 0.16 * S;
    const baseD = 0.24 * S;
    const baseH = 0.042 * S;

    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.016 * S), bezelMat));
    // Threaded hex bushing + knurled locknut
    const bushing = makeMesh(new THREE.CylinderGeometry(0.022 * S, 0.022 * S, 0.022 * S, 16), metalMat);
    bushing.position.set(0, baseH + 0.011 * S, 0.015 * S);
    const hexNut = makeMesh(new THREE.CylinderGeometry(0.030 * S, 0.030 * S, 0.012 * S, 6), metalMat);
    hexNut.position.set(0, baseH + 0.006 * S, 0.015 * S);
    trimTier.add(bushing, hexNut);

    addHexBolts(
      trimTier,
      [
        [-0.056 * S, baseH + 0.004 * S, -0.092 * S],
        [0.056 * S, baseH + 0.004 * S, -0.092 * S],
        [-0.056 * S, baseH + 0.004 * S, 0.092 * S],
        [0.056 * S, baseH + 0.004 * S, 0.092 * S],
      ],
      0.0065 * S,
      knurlMat,
      disposables,
    );

    // Chrome aircraft bat-handle toggle lever
    const togglePivot = new THREE.Group();
    togglePivot.position.set(0, baseH + 0.020 * S, 0.015 * S);
    const bat = makeMesh(new THREE.CylinderGeometry(0.012 * S, 0.006 * S, 0.088 * S, 16), metalMat);
    bat.position.y = 0.044 * S;
    const batTip = makeMesh(new THREE.SphereGeometry(0.012 * S, 12, 10), metalMat);
    batTip.position.y = 0.088 * S;
    togglePivot.add(bat, batTip);
    tagInteractive(togglePivot, 'primary_click');
    actuatorTier.add(togglePivot);

    // Iconic flip-up red/carbon missile safety cover hinged at rear (-Z)
    const coverPivot = new THREE.Group();
    coverPivot.position.set(0, baseH + 0.010 * S, -0.068 * S);
    const hingePin = makeMesh(new THREE.CylinderGeometry(0.007 * S, 0.007 * S, 0.082 * S, 10), metalMat);
    hingePin.rotation.z = Math.PI * 0.5;
    // Hollow U-channel safety shroud so toggle sits cleanly inside!
    const topLid = makeMesh(new THREE.BoxGeometry(0.076 * S, 0.010 * S, 0.148 * S), accentMat);
    topLid.position.set(0, 0.105 * S, 0.072 * S);
    const frontFace = makeMesh(new THREE.BoxGeometry(0.076 * S, 0.105 * S, 0.010 * S), accentMat);
    frontFace.position.set(0, 0.052 * S, 0.142 * S);
    for (const sx of [-1, 1]) {
      const side = makeMesh(new THREE.BoxGeometry(0.008 * S, 0.105 * S, 0.148 * S), accentMat);
      side.position.set(sx * 0.034 * S, 0.052 * S, 0.072 * S);
      coverPivot.add(side);
    }
    coverPivot.add(hingePin, topLid, frontFace);
    tagInteractive(coverPivot, 'primary_click');
    actuatorTier.add(coverPivot);

    // Armed LED indicator jewel at front of bezel
    const ledJewel = makeMesh(new THREE.SphereGeometry(0.012 * S, 14, 10), ledMat);
    ledJewel.scale.set(1, 0.55, 1);
    ledJewel.position.set(0, baseH + 0.004 * S, 0.095 * S);
    trimTier.add(ledJewel);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.11 * S, 0.02 * S]);
    syncPose = (sim, dt) => {
      const pose = solveGuardedTogglePose(sim.primaryIdx);
      const alpha = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
      coverPivot.rotation.x = THREE.MathUtils.lerp(coverPivot.rotation.x, -pose.coverAngleRad, alpha);
      togglePivot.rotation.x = THREE.MathUtils.lerp(togglePivot.rotation.x, pose.toggleAngleRad, alpha);
      setLed(ledMat, pose.ledOn, '#ef4444', 2.4);
    };
  }

  // =========================================================================
  // 6. 4-GANG ILLUMINATED OFF-ROAD ROCKER BANK (`switch_rocker_bank`)
  // =========================================================================
  else if (spec.archetype === 'switch_rocker_bank') {
    const baseW = 0.34 * S;
    const baseD = 0.19 * S;
    const baseH = 0.048 * S;

    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.016 * S), bezelMat));
    addHexBolts(
      trimTier,
      [
        [-0.148 * S, baseH + 0.003 * S, -0.072 * S],
        [0.148 * S, baseH + 0.003 * S, -0.072 * S],
        [-0.148 * S, baseH + 0.003 * S, 0.072 * S],
        [0.148 * S, baseH + 0.003 * S, 0.072 * S],
      ],
      0.006 * S,
      metalMat,
      disposables,
    );

    const rockerPivots: THREE.Group[] = [];
    const chLedMats: THREE.MeshStandardMaterial[] = [];

    for (let i = 0; i < 4; i++) {
      const rx = (-1.5 + i) * 0.074 * S;
      // Recessed bezel pocket around each rocker
      const pocket = makeMesh(new THREE.BoxGeometry(0.062 * S, 0.016 * S, 0.118 * S), darkMat);
      pocket.position.set(rx, baseH + 0.005 * S, 0);
      housingTier.add(pocket);

      const chLedMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(spec.ledHex),
        emissive: new THREE.Color(spec.ledHex),
        emissiveIntensity: 0.1,
        roughness: 0.25,
      });
      disposables.push(chLedMat);
      chLedMats.push(chLedMat);

      const rPivot = new THREE.Group();
      rPivot.position.set(rx, baseH + 0.012 * S, 0);
      const paddle = makeMesh(new THREE.BoxGeometry(0.050 * S, 0.022 * S, 0.102 * S), gripMat);
      paddle.position.y = 0.012 * S;
      // Sculpted tactile upper & lower concave finger ledges + illuminated status bar
      const lipTop = makeMesh(new THREE.BoxGeometry(0.050 * S, 0.010 * S, 0.016 * S), accentMat);
      lipTop.position.set(0, 0.024 * S, -0.042 * S);
      const ledStrip = makeMesh(new THREE.BoxGeometry(0.036 * S, 0.005 * S, 0.014 * S), chLedMat);
      ledStrip.position.set(0, 0.024 * S, 0.034 * S);
      rPivot.add(paddle, lipTop, ledStrip);
      tagInteractive(rPivot, 'toggle_ch', String(i));
      actuatorTier.add(rPivot);
      rockerPivots.push(rPivot);
    }

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.05 * S, 0]);
    syncPose = (sim, dt) => {
      const alpha = dt > 0 ? 1 - Math.exp(-16 * dt) : 1;
      for (let i = 0; i < 4; i++) {
        const on = sim.bankFlags[i];
        rockerPivots[i].rotation.x = THREE.MathUtils.lerp(rockerPivots[i].rotation.x, on ? 0.22 : -0.22, alpha);
        setLed(chLedMats[i], on, spec.ledHex, 2.2);
      }
    };
  }

  // =========================================================================
  // 7. CHROME IGNITION KEY BARREL SWITCH (`switch_ignition_key`)
  // =========================================================================
  else if (spec.archetype === 'switch_ignition_key') {
    const baseR = 0.105 * S;
    const baseH = 0.044 * S;

    const plate = makeMesh(new THREE.CylinderGeometry(baseR, baseR * 1.06, baseH, 32), bezelMat);
    plate.position.y = baseH * 0.5;
    const collar = makeMesh(new THREE.CylinderGeometry(0.068 * S, 0.074 * S, 0.028 * S, 28), metalMat);
    collar.position.y = baseH + 0.014 * S;
    housingTier.add(plate, collar);

    const ringTex = createCockpitLegendTexture({
      title: '',
      bgHex: '#151922',
      fgHex: '#f1f5f9',
      accentHex: spec.metalHex,
      shape: 'circle',
      ringLabels: ['OFF', 'ACC', 'ON', 'START'],
      disposables,
    });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: ringTex, roughness: 0.32, metalness: 0.35 });
    disposables.push(ringMat);
    const dialFace = makeMesh(new THREE.CylinderGeometry(0.095 * S, 0.095 * S, 0.004 * S, 32), ringMat);
    dialFace.position.y = baseH + 0.001 * S;
    trimTier.add(dialFace);

    // Rotating lock cylinder + physical machined automotive ignition key!
    const keyPivot = new THREE.Group();
    keyPivot.position.set(0, baseH + 0.028 * S, 0);
    const cyl = makeMesh(new THREE.CylinderGeometry(0.044 * S, 0.044 * S, 0.016 * S, 24), knurlMat);
    const blade = makeMesh(new THREE.BoxGeometry(0.008 * S, 0.036 * S, 0.024 * S), metalMat);
    blade.position.y = 0.022 * S;
    const keyFob = makeMesh(new THREE.BoxGeometry(0.024 * S, 0.078 * S, 0.072 * S), gripMat);
    keyFob.position.y = 0.072 * S;
    const keyCrest = makeMesh(new THREE.BoxGeometry(0.027 * S, 0.024 * S, 0.024 * S), accentMat);
    keyCrest.position.y = 0.082 * S;
    keyPivot.add(cyl, blade, keyFob, keyCrest);
    tagInteractive(keyPivot, 'primary_click');
    actuatorTier.add(keyPivot);

    const ledRing = makeMesh(new THREE.TorusGeometry(0.052 * S, 0.0045 * S, 8, 28), ledMat);
    ledRing.rotation.x = Math.PI * 0.5;
    ledRing.position.y = baseH + 0.029 * S;
    trimTier.add(ledRing);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.11 * S, 0]);
    syncPose = (sim, dt) => {
      const targetAngle = THREE.MathUtils.degToRad(-sim.primaryIdx * 38);
      const alpha = dt > 0 ? 1 - Math.exp(-15 * dt) : 1;
      keyPivot.rotation.y = THREE.MathUtils.lerp(keyPivot.rotation.y, targetAngle, alpha);
      setLed(ledMat, sim.primaryIdx >= 1, sim.primaryIdx === 3 ? '#f59e0b' : '#10b981', 2.0);
    };
  }

  // =========================================================================
  // 8. FIA BATTERY MASTER KILL SWITCH (`switch_kill_master`)
  // =========================================================================
  else if (spec.archetype === 'switch_kill_master') {
    const baseW = 0.18 * S;
    const baseD = 0.18 * S;
    const baseH = 0.044 * S;

    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.018 * S), bezelMat));
    const barrel = makeMesh(new THREE.CylinderGeometry(0.048 * S, 0.056 * S, 0.054 * S, 24), metalMat);
    barrel.position.y = baseH + 0.027 * S;
    housingTier.add(barrel);

    // Classic FIA racing T-handle red battery isolator key
    const keyPivot = new THREE.Group();
    keyPivot.position.set(0, baseH + 0.054 * S, 0);
    const stem = makeMesh(new THREE.CylinderGeometry(0.018 * S, 0.018 * S, 0.068 * S, 16), accentMat);
    stem.position.y = 0.034 * S;
    const tGrip = makeMesh(new THREE.BoxGeometry(0.145 * S, 0.028 * S, 0.026 * S), accentMat);
    tGrip.position.y = 0.072 * S;
    const pin = makeMesh(new THREE.CylinderGeometry(0.006 * S, 0.006 * S, 0.032 * S, 10), metalMat);
    pin.rotation.x = Math.PI * 0.5;
    pin.position.y = 0.072 * S;
    keyPivot.add(stem, tGrip, pin);
    tagInteractive(keyPivot, 'primary_click');
    actuatorTier.add(keyPivot);

    addHexBolts(
      trimTier,
      [
        [-0.068 * S, baseH + 0.004 * S, -0.068 * S],
        [0.068 * S, baseH + 0.004 * S, -0.068 * S],
        [-0.068 * S, baseH + 0.004 * S, 0.068 * S],
        [0.068 * S, baseH + 0.004 * S, 0.068 * S],
      ],
      0.007 * S,
      knurlMat,
      disposables,
    );
    const ledRing = makeMesh(new THREE.TorusGeometry(0.054 * S, 0.005 * S, 8, 28), ledMat);
    ledRing.rotation.x = Math.PI * 0.5;
    ledRing.position.y = baseH + 0.004 * S;
    trimTier.add(ledRing);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.13 * S, 0]);
    syncPose = (sim, dt) => {
      const targetAngle = sim.primaryIdx === 1 ? 0 : Math.PI * 0.5;
      const alpha = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
      keyPivot.rotation.y = THREE.MathUtils.lerp(keyPivot.rotation.y, targetAngle, alpha);
      setLed(ledMat, true, sim.primaryIdx === 1 ? '#10b981' : '#ef4444', 2.0);
    };
  }

  // =========================================================================
  // 9. KNURLED BILLET DRIVE-MODE SELECTOR DIAL (`knob_drive_mode`)
  // =========================================================================
  else if (spec.archetype === 'knob_drive_mode') {
    const baseR = 0.125 * S;
    const baseH = 0.042 * S;

    const plate = makeMesh(new THREE.CylinderGeometry(baseR, baseR * 1.06, baseH, 36), bezelMat);
    plate.position.y = baseH * 0.5;
    housingTier.add(plate);

    const legendTex = createCockpitLegendTexture({
      title: '',
      bgHex: '#141821',
      fgHex: '#f1f5f9',
      accentHex: spec.accentHex,
      shape: 'circle',
      ringLabels: [...DRIVE_MODES],
      disposables,
    });
    const legendMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: legendTex, roughness: 0.34, metalness: 0.25 });
    disposables.push(legendMat);
    const dialPlate = makeMesh(new THREE.CylinderGeometry(baseR * 0.94, baseR * 0.94, 0.004 * S, 36), legendMat);
    dialPlate.position.y = baseH + 0.001 * S;
    trimTier.add(dialPlate);

    // Precision CNC diamond-knurled rotating drum + illuminated mode indicator pointer
    const dialPivot = new THREE.Group();
    dialPivot.position.set(0, baseH + 0.005 * S, 0);
    const drum = makeMesh(new THREE.CylinderGeometry(0.064 * S, 0.068 * S, 0.056 * S, 32), knurlMat);
    drum.position.y = 0.028 * S;
    const topCap = makeMesh(new THREE.CylinderGeometry(0.058 * S, 0.062 * S, 0.010 * S, 28), bezelMat);
    topCap.position.y = 0.058 * S;
    const pointer = makeMesh(new THREE.BoxGeometry(0.008 * S, 0.008 * S, 0.036 * S), ledMat);
    pointer.position.set(0, 0.064 * S, -0.032 * S);
    dialPivot.add(drum, topCap, pointer);
    tagInteractive(dialPivot, 'primary_click');
    actuatorTier.add(dialPivot);

    const halo = makeMesh(new THREE.TorusGeometry(0.072 * S, 0.0045 * S, 8, 36), ledMat);
    halo.rotation.x = Math.PI * 0.5;
    halo.position.y = baseH + 0.005 * S;
    trimTier.add(halo);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.07 * S, 0]);
    syncPose = (sim, dt) => {
      const targetAngle = solveRotaryDetentAngleRad(sim.primaryIdx, DRIVE_MODES.length);
      const alpha = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
      dialPivot.rotation.y = THREE.MathUtils.lerp(dialPivot.rotation.y, targetAngle, alpha);
      const modeColors = ['#10b981', '#38bdf8', '#f59e0b', '#ef4444', '#f43f5e'];
      setLed(ledMat, true, modeColors[sim.primaryIdx] ?? '#f59e0b', 2.2);
    };
  }

  // =========================================================================
  // 10. DUAL-ZONE HVAC CLIMATE ROTARY CLUSTER (`knob_hvac_climate`)
  // =========================================================================
  else if (spec.archetype === 'knob_hvac_climate') {
    const baseW = 0.34 * S;
    const baseD = 0.16 * S;
    const baseH = 0.044 * S;

    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.022 * S), bezelMat));

    // Center OLED climate readout glass pod
    const screenTex = createCockpitLegendTexture({
      title: '21°C',
      subtitle: 'AUTO A/C',
      bgHex: '#0b1018',
      fgHex: '#38bdf8',
      accentHex: '#f59e0b',
      disposables,
    });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: screenTex, roughness: 0.16, metalness: 0.1 });
    disposables.push(screenMat);
    const screen = makeMesh(new THREE.BoxGeometry(0.092 * S, 0.008 * S, 0.078 * S), screenMat);
    screen.position.set(0, baseH + 0.003 * S, 0);
    trimTier.add(screen);

    const buildClimateKnob = (cx: number, action: string, ringColor: string) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(cx, baseH + 0.004 * S, 0);
      const knurl = makeMesh(new THREE.CylinderGeometry(0.046 * S, 0.050 * S, 0.044 * S, 28), knurlMat);
      knurl.position.y = 0.022 * S;
      const cap = makeMesh(new THREE.CylinderGeometry(0.040 * S, 0.040 * S, 0.008 * S, 24), gripMat);
      cap.position.y = 0.045 * S;
      const tick = makeMesh(new THREE.BoxGeometry(0.006 * S, 0.006 * S, 0.022 * S), accentMat);
      tick.position.set(0, 0.050 * S, -0.022 * S);
      pGrp.add(knurl, cap, tick);
      tagInteractive(pGrp, action);
      actuatorTier.add(pGrp);

      const rMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(ringColor),
        emissive: new THREE.Color(ringColor),
        emissiveIntensity: 1.5,
        roughness: 0.25,
      });
      disposables.push(rMat);
      const ring = makeMesh(new THREE.TorusGeometry(0.054 * S, 0.0035 * S, 8, 28), rMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, baseH + 0.004 * S, 0);
      trimTier.add(ring);
      return pGrp;
    };

    const tempDial = buildClimateKnob(-0.105 * S, 'temp_up', '#38bdf8');
    const fanDial = buildClimateKnob(0.105 * S, 'fan_up', '#f59e0b');

    vrmAnchors = buildControlVrmAnchors([-0.105 * S, baseH + 0.06 * S, 0]);
    syncPose = (sim, dt) => {
      const alpha = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
      const tempAngle = solveRotaryDetentAngleRad(sim.primaryIdx - 16, 13);
      const fanAngle = solveRotaryDetentAngleRad(sim.secondaryIdx - 1, 5);
      tempDial.rotation.y = THREE.MathUtils.lerp(tempDial.rotation.y, tempAngle, alpha);
      fanDial.rotation.y = THREE.MathUtils.lerp(fanDial.rotation.y, fanAngle, alpha);
    };
  }

  // =========================================================================
  // 11. 4x4 OFF-ROAD TRANSFER CASE & DIFF DIAL (`knob_4wd_transfer`)
  // =========================================================================
  else if (spec.archetype === 'knob_4wd_transfer') {
    const baseW = 0.21 * S;
    const baseD = 0.21 * S;
    const baseH = 0.048 * S;

    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.022 * S), bezelMat));
    addHexBolts(
      trimTier,
      [
        [-0.08 * S, baseH + 0.004 * S, -0.08 * S],
        [0.08 * S, baseH + 0.004 * S, -0.08 * S],
        [-0.08 * S, baseH + 0.004 * S, 0.08 * S],
        [0.08 * S, baseH + 0.004 * S, 0.08 * S],
      ],
      0.007 * S,
      metalMat,
      disposables,
    );

    const legendTex = createCockpitLegendTexture({
      title: '',
      bgHex: '#181c22',
      fgHex: '#f8fafc',
      accentHex: spec.accentHex,
      shape: 'circle',
      ringLabels: [...TRANSFER_4WD_MODES],
      disposables,
    });
    const legendMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: legendTex, roughness: 0.4 });
    disposables.push(legendMat);
    const dialRing = makeMesh(new THREE.CylinderGeometry(0.088 * S, 0.088 * S, 0.004 * S, 32), legendMat);
    dialRing.position.y = baseH + 0.001 * S;
    trimTier.add(dialRing);

    // Heavy rugged rubberized 8-lobe off-road selector knob seated flush onto legend dial ring
    const dialPivot = new THREE.Group();
    dialPivot.position.set(0, baseH + 0.001 * S, 0);
    const body = makeMesh(new THREE.CylinderGeometry(0.056 * S, 0.062 * S, 0.058 * S, 16), gripMat);
    body.position.y = 0.029 * S;
    const ridge = makeMesh(new THREE.BoxGeometry(0.024 * S, 0.032 * S, 0.118 * S), knurlMat);
    ridge.position.y = 0.052 * S;
    const pointer = makeMesh(new THREE.BoxGeometry(0.010 * S, 0.008 * S, 0.036 * S), ledMat);
    pointer.position.set(0, 0.069 * S, -0.038 * S);
    dialPivot.add(body, ridge, pointer);
    tagInteractive(dialPivot, 'primary_click');
    actuatorTier.add(dialPivot);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.08 * S, 0]);
    syncPose = (sim, dt) => {
      const targetAngle = solveRotaryDetentAngleRad(sim.primaryIdx, TRANSFER_4WD_MODES.length);
      const alpha = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
      dialPivot.rotation.y = THREE.MathUtils.lerp(dialPivot.rotation.y, targetAngle, alpha);
      setLed(ledMat, sim.primaryIdx > 0, sim.primaryIdx === 3 ? '#ef4444' : '#f59e0b', 2.2);
    };
  }

  // =========================================================================
  // 12. PRECISION ROTARY HEADLIGHT & DIMMER (`knob_headlight_dimmer`)
  // =========================================================================
  else if (spec.archetype === 'knob_headlight_dimmer') {
    const baseW = 0.24 * S;
    const baseD = 0.18 * S;
    const baseH = 0.044 * S;

    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.022 * S), bezelMat));

    const legendTex = createCockpitLegendTexture({
      title: '',
      bgHex: '#131720',
      fgHex: '#f1f5f9',
      accentHex: '#10b981',
      shape: 'circle',
      ringLabels: [...HEADLIGHT_MODES],
      disposables,
    });
    const legendMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: legendTex, roughness: 0.34 });
    disposables.push(legendMat);
    const dialPlate = makeMesh(new THREE.CylinderGeometry(0.072 * S, 0.072 * S, 0.004 * S, 32), legendMat);
    dialPlate.position.set(-0.025 * S, baseH + 0.001 * S, 0);
    trimTier.add(dialPlate);

    // Sculpted European-style blade rotary headlight switch
    const dialPivot = new THREE.Group();
    dialPivot.position.set(-0.025 * S, baseH + 0.005 * S, 0);
    const hub = makeMesh(new THREE.CylinderGeometry(0.044 * S, 0.048 * S, 0.032 * S, 24), metalMat);
    hub.position.y = 0.016 * S;
    const fin = makeMesh(new THREE.BoxGeometry(0.018 * S, 0.046 * S, 0.088 * S), gripMat);
    fin.position.y = 0.036 * S;
    const ledTip = makeMesh(new THREE.BoxGeometry(0.008 * S, 0.008 * S, 0.028 * S), ledMat);
    ledTip.position.set(0, 0.060 * S, -0.026 * S);
    dialPivot.add(hub, fin, ledTip);
    tagInteractive(dialPivot, 'primary_click');
    actuatorTier.add(dialPivot);

    // Side vertical thumbwheel dash-brightness dimmer roller
    const roller = makeMesh(new THREE.CylinderGeometry(0.024 * S, 0.024 * S, 0.022 * S, 20), knurlMat);
    roller.rotation.z = Math.PI * 0.5;
    roller.position.set(0.078 * S, baseH + 0.012 * S, 0);
    trimTier.add(roller);

    vrmAnchors = buildControlVrmAnchors([-0.025 * S, baseH + 0.065 * S, 0]);
    syncPose = (sim, dt) => {
      const targetAngle = solveRotaryDetentAngleRad(sim.primaryIdx, HEADLIGHT_MODES.length);
      const alpha = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
      dialPivot.rotation.y = THREE.MathUtils.lerp(dialPivot.rotation.y, targetAngle, alpha);
      setLed(ledMat, sim.primaryIdx > 0, sim.primaryIdx === 4 ? '#f59e0b' : '#10b981', 2.2);
    };
  }

  // =========================================================================
  // 13. ILLUMINATED PUSH-TO-START ENGINE BUTTON (`btn_engine_start`)
  // =========================================================================
  else if (spec.archetype === 'btn_engine_start') {
    const baseR = 0.115 * S;
    const baseH = 0.042 * S;

    const base = makeMesh(new THREE.CylinderGeometry(baseR, baseR * 1.08, baseH, 36), bezelMat);
    base.position.y = baseH * 0.5;
    const outerCollar = makeMesh(new THREE.TorusGeometry(0.084 * S, 0.014 * S, 12, 36), metalMat);
    outerCollar.rotation.x = Math.PI * 0.5;
    outerCollar.position.y = baseH + 0.008 * S;
    housingTier.add(base, outerCollar);

    // Illuminated static halo ring inside bezel
    const halo = makeMesh(new THREE.TorusGeometry(0.072 * S, 0.006 * S, 10, 36), ledMat);
    halo.rotation.x = Math.PI * 0.5;
    halo.position.y = baseH + 0.016 * S;
    trimTier.add(halo);

    // Recessed clickable engine start plunger cap with laser-etched "START / ENGINE" face!
    const btnTex = createCockpitLegendTexture({
      title: 'ENGINE',
      subtitle: 'START · STOP',
      bgHex: spec.accentHex,
      fgHex: '#ffffff',
      accentHex: '#fde68a',
      shape: 'circle',
      disposables,
    });
    const btnFaceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: btnTex, roughness: 0.24, metalness: 0.18 });
    disposables.push(btnFaceMat);

    const plunger = new THREE.Group();
    plunger.name = 'ctrl_engine_plunger';
    plunger.position.set(0, baseH + 0.018 * S, 0);
    const capBody = makeMesh(new THREE.CylinderGeometry(0.064 * S, 0.066 * S, 0.022 * S, 32), accentMat);
    const face = makeMesh(new THREE.CylinderGeometry(0.061 * S, 0.061 * S, 0.003 * S, 32), btnFaceMat);
    face.position.y = 0.0115 * S;
    plunger.add(capBody, face);
    tagInteractive(plunger, 'primary_click');
    actuatorTier.add(plunger);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.04 * S, 0]);
    syncPose = (sim, dt) => {
      // Smooth sine-bell downward travel (-16mm) during press pulse + subtle running detent
      const pulseFrac = sim.pulseTimer > 0 ? Math.sin(Math.min(1, sim.pulseTimer / 0.42) * Math.PI) : 0;
      const depress = -0.017 * S * pulseFrac;
      const alpha = dt > 0 ? 1 - Math.exp(-26 * dt) : 1;
      plunger.position.y = THREE.MathUtils.lerp(plunger.position.y, baseH + 0.018 * S + depress, alpha);
      setLed(ledMat, sim.primaryIdx > 0, sim.primaryIdx === 2 ? '#10b981' : '#f59e0b', 2.4);
    };
  }

  // =========================================================================
  // 14. TRIANGULAR DASHBOARD HAZARD WARNING BUTTON (`btn_hazard_flasher`)
  // =========================================================================
  else if (spec.archetype === 'btn_hazard_flasher') {
    const baseW = 0.21 * S;
    const baseD = 0.18 * S;
    const baseH = 0.044 * S;

    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.020 * S), bezelMat));

    // Recessed glossy crimson push-button plunger with raised glowing white warning triangle!
    const plunger = new THREE.Group();
    plunger.name = 'ctrl_hazard_plunger';
    plunger.position.set(0, baseH + 0.016 * S, 0);
    const btnBody = makeMesh(buildBezelPlateGeo(0.135 * S, 0.105 * S, 0.032 * S, 0.014 * S), accentMat);
    btnBody.position.y = -0.014 * S;
    // Sculpted 3-sided equilateral warning triangle emblem on top
    const tri = makeMesh(new THREE.TorusGeometry(0.028 * S, 0.0045 * S, 8, 3), ledMat);
    tri.rotation.x = Math.PI * 0.5;
    tri.rotation.z = Math.PI / 6;
    tri.position.y = 0.020 * S;
    plunger.add(btnBody, tri);
    tagInteractive(plunger, 'primary_click');
    actuatorTier.add(plunger);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.04 * S, 0]);
    syncPose = (sim, dt, elapsed) => {
      const pulseFrac = sim.pulseTimer > 0 ? Math.sin(Math.min(1, sim.pulseTimer / 0.28) * Math.PI) : 0;
      const latchedY = (sim.primaryIdx === 1 ? -0.014 * S : 0) - 0.006 * S * pulseFrac;
      const alpha = dt > 0 ? 1 - Math.exp(-22 * dt) : 1;
      plunger.position.y = THREE.MathUtils.lerp(plunger.position.y, baseH + 0.016 * S + latchedY, alpha);
      const flashOn = sim.primaryIdx === 1 && Math.sin(elapsed * 8.5) > -0.1;
      setLed(ledMat, flashOn, '#ff3b30', 2.8);
    };
  }

  // =========================================================================
  // 15. INDUSTRIAL / HEAVY-RIG MUSHROOM E-STOP (`btn_estop_mushroom`)
  // =========================================================================
  else if (spec.archetype === 'btn_estop_mushroom') {
    const baseW = 0.22 * S;
    const baseD = 0.22 * S;
    const baseH = 0.068 * S;

    // High-visibility safety-yellow beveled enclosure + black rubber skirt shroud
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.36, metalness: 0.08 });
    disposables.push(yellowMat);
    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.022 * S), yellowMat));
    const collar = makeMesh(new THREE.CylinderGeometry(0.062 * S, 0.072 * S, 0.024 * S, 24), darkMat);
    collar.position.y = baseH + 0.012 * S;
    housingTier.add(collar);

    addHexBolts(
      trimTier,
      [
        [-0.086 * S, baseH + 0.004 * S, -0.086 * S],
        [0.086 * S, baseH + 0.004 * S, -0.086 * S],
        [-0.086 * S, baseH + 0.004 * S, 0.086 * S],
        [0.086 * S, baseH + 0.004 * S, 0.086 * S],
      ],
      0.007 * S,
      metalMat,
      disposables,
    );

    // Oversized glossy crimson mushroom dome plunger that latches depressed & twists to reset!
    const domePivot = new THREE.Group();
    domePivot.name = 'ctrl_estop_head';
    domePivot.position.set(0, baseH + 0.054 * S, 0);
    const stem = makeMesh(new THREE.CylinderGeometry(0.026 * S, 0.026 * S, 0.052 * S, 18), metalMat);
    stem.position.y = -0.018 * S;
    const cap = makeMesh(new THREE.SphereGeometry(0.074 * S, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), accentMat);
    cap.scale.set(1, 0.68, 1);
    const rim = makeMesh(new THREE.CylinderGeometry(0.072 * S, 0.066 * S, 0.018 * S, 24), accentMat);
    rim.position.y = -0.008 * S;
    const estopTex = createCockpitLegendTexture({
      title: 'E-STOP',
      subtitle: '↺ TWIST',
      bgHex: '#b91c1c',
      fgHex: '#ffffff',
      accentHex: '#fef08a',
      shape: 'circle',
      disposables,
    });
    const estopMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: estopTex, roughness: 0.25 });
    disposables.push(estopMat);
    const topDisc = makeMesh(new THREE.CylinderGeometry(0.044 * S, 0.044 * S, 0.004 * S, 24), estopMat);
    topDisc.position.y = 0.049 * S;
    domePivot.add(stem, cap, rim, topDisc);
    tagInteractive(domePivot, 'primary_click');
    actuatorTier.add(domePivot);

    const statusHalo = makeMesh(new THREE.TorusGeometry(0.074 * S, 0.005 * S, 8, 28), ledMat);
    statusHalo.rotation.x = Math.PI * 0.5;
    statusHalo.position.y = baseH + 0.004 * S;
    trimTier.add(statusHalo);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.11 * S, 0]);
    syncPose = (sim, dt) => {
      const latched = sim.primaryIdx === 1;
      const alpha = dt > 0 ? 1 - Math.exp(-18 * dt) : 1;
      domePivot.position.y = THREE.MathUtils.lerp(domePivot.position.y, baseH + (latched ? 0.024 * S : 0.058 * S), alpha);
      domePivot.rotation.y = THREE.MathUtils.lerp(domePivot.rotation.y, latched ? 0.48 : 0, alpha);
      setLed(ledMat, latched, '#ef4444', 2.4);
    };
  }

  // =========================================================================
  // 16. GT3 MOTORSPORT STEERING BUTTON POD (`btn_steering_pod`)
  // =========================================================================
  else {
    const baseW = 0.26 * S;
    const baseD = 0.22 * S;
    const baseH = 0.044 * S;

    housingTier.add(makeMesh(buildBezelPlateGeo(baseW, baseD, baseH, 0.026 * S), bezelMat));

    const podColors = ['#f59e0b', '#10b981', '#38bdf8', '#ef4444'];
    const podCoords: Array<[number, number]> = [
      [-0.056 * S, -0.045 * S],
      [0.056 * S, -0.045 * S],
      [-0.056 * S, 0.045 * S],
      [0.056 * S, 0.045 * S],
    ];
    const btnGroups: THREE.Group[] = [];
    const btnLedMats: THREE.MeshStandardMaterial[] = [];

    for (let i = 0; i < 4; i++) {
      const [bx, bz] = podCoords[i];
      // Machined aluminum protective button shroud collar
      const guard = makeMesh(new THREE.TorusGeometry(0.032 * S, 0.006 * S, 10, 24), metalMat);
      guard.rotation.x = Math.PI * 0.5;
      guard.position.set(bx, baseH + 0.010 * S, bz);
      housingTier.add(guard);

      const bLedMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(podColors[i]),
        emissive: new THREE.Color(podColors[i]),
        emissiveIntensity: 0.2,
        roughness: 0.26,
      });
      disposables.push(bLedMat);
      btnLedMats.push(bLedMat);

      const bGrp = new THREE.Group();
      bGrp.position.set(bx, baseH + 0.015 * S, bz);
      const plunger = makeMesh(new THREE.CylinderGeometry(0.024 * S, 0.025 * S, 0.022 * S, 20), bLedMat);
      bGrp.add(plunger);
      tagInteractive(bGrp, 'toggle_pod', String(i));
      actuatorTier.add(bGrp);
      btnGroups.push(bGrp);
    }

    // Center anodized aluminum thumb encoder wheel
    const thumbWheel = makeMesh(new THREE.CylinderGeometry(0.020 * S, 0.020 * S, 0.026 * S, 20), knurlMat);
    thumbWheel.rotation.z = Math.PI * 0.5;
    thumbWheel.position.set(0, baseH + 0.012 * S, 0);
    trimTier.add(thumbWheel);

    vrmAnchors = buildControlVrmAnchors([0, baseH + 0.04 * S, 0]);
    syncPose = (sim, dt) => {
      const alpha = dt > 0 ? 1 - Math.exp(-22 * dt) : 1;
      for (let i = 0; i < 4; i++) {
        const on = sim.bankFlags[i];
        btnGroups[i].position.y = THREE.MathUtils.lerp(btnGroups[i].position.y, baseH + (on ? 0.006 * S : 0.018 * S), alpha);
        setLed(btnLedMats[i], on, podColors[i], 2.0);
      }
    };
  }

  return {
    root,
    housingTier,
    actuatorTier,
    trimTier,
    vrmAnchors,
    syncPose,
    disposables,
  };
}
