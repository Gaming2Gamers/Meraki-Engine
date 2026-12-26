import * as THREE from 'three';
import { mergeGeometries as rawMergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeneratedAssetHandle, VehicleControlOverlaySnapshot } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { computeSolidAssetBox } from '../../physics/colliders';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { bevelRawPrimitiveGeometry } from '../../utils/universalCadBeveler';
import { makeChamferedBoxGeo } from '../heavyEquipmentMath';
import {
  createInitialDrillState,
  createInitialQuadcopterState,
  createInitialSolarStationState,
  stepCordlessDrillSim,
  stepQuadcopterSim,
  stepSolarStationSim,
} from './expansionMath';

function mergeGeometries(geos: THREE.BufferGeometry[], useGroups = false): THREE.BufferGeometry {
  let addedTris = 0;
  const maxAddedTris = 4500;
  const normalized = geos.map((g) => {
    let source = g;
    if (addedTris < maxAddedTris && (g.type === 'BoxGeometry' || g.type === 'CylinderGeometry')) {
      const beveled = bevelRawPrimitiveGeometry(g, 'chamfer', { boxSegments: 1 });
      if (beveled) {
        const oldTris = g.index ? g.index.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3;
        const newTris = beveled.index
          ? beveled.index.count / 3
          : (beveled.getAttribute('position')?.count ?? 0) / 3;
        if (addedTris + Math.max(0, newTris - oldTris) <= maxAddedTris) {
          addedTris += Math.max(0, newTris - oldTris);
          source = beveled;
        } else {
          beveled.dispose();
        }
      }
    }
    const ng = source.index ? source.toNonIndexed() : source.clone();
    if (source !== g) source.dispose();
    if (!ng.getAttribute('normal')) ng.computeVertexNormals();
    const count = ng.getAttribute('position')?.count ?? 0;
    if (!ng.getAttribute('uv')) {
      ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(ng.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        ng.deleteAttribute(key);
      }
    }
    return ng;
  });
  const merged = rawMergeGeometries(normalized, useGroups);
  for (const ng of normalized) ng.dispose();
  return merged ?? new THREE.BufferGeometry();
}

function groundGroupToZero(group: THREE.Group): THREE.Box3 {
  group.updateMatrixWorld(true);
  const box = computeSolidAssetBox(group);
  if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 1e-5) {
    group.position.y -= box.min.y;
    group.updateMatrixWorld(true);
    return computeSolidAssetBox(group);
  }
  return box;
}

function makeCcwRectShape(halfW: number, halfH: number, radius = 0.006): THREE.Shape {
  const r = Math.min(radius, halfW * 0.45, halfH * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-halfW + r, -halfH);
  s.lineTo(halfW - r, -halfH);
  if (r > 0) s.absarc(halfW - r, -halfH + r, r, -Math.PI / 2, 0, false);
  s.lineTo(halfW, halfH - r);
  if (r > 0) s.absarc(halfW - r, halfH - r, r, 0, Math.PI / 2, false);
  s.lineTo(-halfW + r, halfH);
  if (r > 0) s.absarc(-halfW + r, halfH - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-halfW, -halfH + r);
  if (r > 0) s.absarc(-halfW + r, -halfH + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function addCwRectHole(shape: THREE.Shape, cx: number, cy: number, halfW: number, halfH: number): void {
  const p = new THREE.Path();
  p.moveTo(cx - halfW, cy - halfH);
  p.lineTo(cx - halfW, cy + halfH);
  p.lineTo(cx + halfW, cy + halfH);
  p.lineTo(cx + halfW, cy - halfH);
  p.closePath();
  shape.holes.push(p);
}

function makeSolarLcdTexture(socPct: number, inW: number, outW: number, capWh: number): THREE.Texture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([7, 17, 30, 255]), 1, 1);
    tex.needsUpdate = true;
    return tex;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#07111e';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);

    // SoC circle
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(62, 64, 38, -Math.PI / 2, -Math.PI / 2 + (socPct / 100) * Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${socPct}%`, 62, 72);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`IN  ${inW}W MPPT`, 118, 44);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`OUT ${outW}W AC/DC`, 118, 72);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px monospace';
    ctx.fillText(`LiFePO4 ${capWh}Wh`, 118, 100);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// 1. FOLDABLE 4K CINEMA & SAR THERMAL QUADCOPTER (`aircraft_quadcopter_drone_v1`)
// ============================================================================
export function buildQuadcopterDroneAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2)) as 0 | 1 | 2;
  const armedInit = (g.motorsArmed ?? 1) >= 0.5;
  const foldedInit = (g.armsFolded ?? 0) >= 0.5;
  let state = createInitialQuadcopterState(archetype, armedInit, foldedInit);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const isSar = archetype === 0;
  const isFpv = archetype === 2;

  const hullMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(
        recipe.materialParams.baseColor ||
          (isSar ? '#ea580c' : isFpv ? '#1f2633' : '#475569'),
      ),
      roughness: isFpv ? 0.36 : 0.32,
      metalness: isFpv ? 0.45 : 0.25,
      clearcoat: 0.4,
    }),
  );
  const carbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#161b24',
      roughness: 0.42,
      metalness: 0.38,
    }),
  );
  const motorCopperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.26,
      metalness: 0.88,
    }),
  );
  const propMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || (isSar ? '#fb923c' : '#cbd5e1')),
      roughness: 0.35,
      metalness: 0.18,
    }),
  );
  const lensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isSar ? '#38bdf8' : '#0f172a',
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      emissive: new THREE.Color(isSar ? '#0284c7' : '#000000'),
      emissiveIntensity: isSar ? 0.4 : 0,
    }),
  );
  const strobeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: state.strobeActive ? 1.8 : 0.1,
      roughness: 0.2,
    }),
  );
  const pcbEscMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#047857',
      roughness: 0.4,
      metalness: 0.35,
    }),
  );

  const root = new THREE.Group();
  root.name = 'aircraft_quadcopter_drone_root';

  const airframeHoverGroup = new THREE.Group();
  root.add(airframeHoverGroup);

  const bodyY = 0.078;

  // Tier 1: Pierced Carbon-Fiber Central Chassis Plate (`CCW` outer + `CW` weight-relief slots) & Landing Skids
  const baseFrameGroup = new THREE.Group();
  airframeHoverGroup.add(baseFrameGroup);

  const plateShape = makeCcwRectShape(0.056, 0.105, 0.014);
  for (let i = -2; i <= 2; i++) {
    addCwRectHole(plateShape, 0, i * 0.032, 0.028, 0.007);
  }
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: 0.005, bevelEnabled: false });
  plateGeo.rotateX(-Math.PI / 2);
  plateGeo.translate(0, bodyY - 0.018, 0);

  const skidParts: THREE.BufferGeometry[] = [plateGeo];
  for (const sx of [-0.052, 0.052]) {
    const legF = new THREE.CylinderGeometry(0.0045, 0.004, 0.062, 10);
    legF.translate(sx, 0.031, 0.072);
    skidParts.push(legF);
    const legR = new THREE.CylinderGeometry(0.0045, 0.004, 0.062, 10);
    legR.translate(sx, 0.031, -0.072);
    skidParts.push(legR);
    const runner = new THREE.CylinderGeometry(0.0045, 0.0045, 0.18, 10);
    runner.rotateX(Math.PI / 2);
    runner.translate(sx, 0.005, 0);
    skidParts.push(runner);
  }
  const mergedBaseCarbon = trackGeo(mergeGeometries(skidParts, false));
  skidParts.forEach((p) => p.dispose());
  baseFrameGroup.add(new THREE.Mesh(mergedBaseCarbon, carbonMat));

  // Internal 4-in-1 ESC + Flight Controller Stack (revealed on `explodeM`)
  const fcStackGroup = new THREE.Group();
  airframeHoverGroup.add(fcStackGroup);
  const escBoard = makeChamferedBoxGeo(0.048, 0.006, 0.048, 0.002);
  escBoard.translate(0, bodyY - 0.005, 0);
  const fcBoard = makeChamferedBoxGeo(0.042, 0.006, 0.042, 0.002);
  fcBoard.translate(0, bodyY + 0.007, 0);
  const mergedFc = trackGeo(mergeGeometries([escBoard, fcBoard], false)!);
  escBoard.dispose();
  fcBoard.dispose();
  fcStackGroup.add(new THREE.Mesh(mergedFc, pcbEscMat));

  // Tier 2: Sculpted Aerodynamic Fuselage Canopy + Top SAR Strobe Beacon
  const canopyGroup = new THREE.Group();
  airframeHoverGroup.add(canopyGroup);

  const canopyGeo = trackGeo(makeChamferedBoxGeo(0.098, 0.042, 0.215, 0.014));
  canopyGeo.translate(0, bodyY + 0.006, -0.005);
  canopyGroup.add(new THREE.Mesh(canopyGeo, hullMat));

  const strobeGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.016, 0.014, 16));
  strobeGeo.translate(0, bodyY + 0.033, -0.02);
  canopyGroup.add(new THREE.Mesh(strobeGeo, strobeMat));

  // Tier 3: Slide-In 4S/6S Smart LiPo Battery Pack (lifts/slides out on `explodeM`)
  const batteryGroup = new THREE.Group();
  airframeHoverGroup.add(batteryGroup);
  const battGeo = trackGeo(makeChamferedBoxGeo(0.074, 0.034, 0.115, 0.006));
  battGeo.translate(0, bodyY + 0.014, -0.042);
  batteryGroup.add(new THREE.Mesh(battGeo, carbonMat));

  // Tier 4: 3-Axis Motorized Camera & SAR Thermal Gimbal (under nose)
  const gimbalYawGroup = new THREE.Group();
  gimbalYawGroup.position.set(0, bodyY - 0.022, 0.098);
  airframeHoverGroup.add(gimbalYawGroup);

  const yokeGeo = trackGeo(makeChamferedBoxGeo(0.046, 0.028, 0.022, 0.004));
  yokeGeo.translate(0, -0.012, -0.006);
  gimbalYawGroup.add(new THREE.Mesh(yokeGeo, carbonMat));

  const gimbalPitchPivot = new THREE.Group();
  gimbalPitchPivot.position.set(0, -0.018, 0.006);
  gimbalYawGroup.add(gimbalPitchPivot);

  const camHousing = makeChamferedBoxGeo(isSar ? 0.048 : 0.036, 0.03, 0.036, 0.005);
  gimbalPitchPivot.add(new THREE.Mesh(trackGeo(camHousing), hullMat));

  const lensParts: THREE.BufferGeometry[] = [];
  if (isSar) {
    // Dual EO 4K + FLIR Radiometric Thermal Lenses
    const eoLens = new THREE.CylinderGeometry(0.009, 0.009, 0.008, 16);
    eoLens.rotateX(Math.PI / 2);
    eoLens.translate(-0.011, 0, 0.02);
    lensParts.push(eoLens);
    const irLens = new THREE.CylinderGeometry(0.009, 0.009, 0.008, 16);
    irLens.rotateX(Math.PI / 2);
    irLens.translate(0.011, 0, 0.02);
    lensParts.push(irLens);
  } else {
    const cineLens = new THREE.CylinderGeometry(0.012, 0.012, 0.009, 18);
    cineLens.rotateX(Math.PI / 2);
    cineLens.translate(0, 0, 0.02);
    lensParts.push(cineLens);
  }
  const mergedLenses = trackGeo(mergeGeometries(lensParts, false)!);
  lensParts.forEach((p) => p.dispose());
  gimbalPitchPivot.add(new THREE.Mesh(mergedLenses, lensMat));

  // Tier 5: 4 Articulated Folding Carbon Arms + Brushless Outrunner Stators + Counter-Rotating Twin-Blade Props
  const sharedArmBoomGeo = trackGeo(makeChamferedBoxGeo(0.016, 0.014, 0.145, 0.004));
  sharedArmBoomGeo.translate(0, 0, 0.072);
  const sharedMotorBellGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.016, 18));
  const sharedStatorGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.012, 16));

  const blade1 = new THREE.BoxGeometry(0.165, 0.0025, 0.018);
  blade1.rotateX(0.16);
  const hubCap = new THREE.CylinderGeometry(0.007, 0.008, 0.01, 12);
  const sharedPropGeo = trackGeo(
    mergeGeometries([blade1, hubCap], false),
  );
  blade1.dispose();
  hubCap.dispose();

  interface ArmRig {
    hinge: THREE.Group;
    deployedYaw: number;
    foldedYaw: number;
    propSpinSign: 1 | -1;
    propPivot: THREE.Group;
    sideSign: -1 | 1;
  }

  const armSpecs: Array<{
    hx: number;
    hz: number;
    deployedYaw: number;
    foldedYaw: number;
    spin: 1 | -1;
    side: -1 | 1;
  }> = [
    // Front-Left (CW)
    { hx: -0.046, hz: 0.068, deployedYaw: -Math.PI * 0.28, foldedYaw: -Math.PI * 0.96, spin: 1, side: -1 },
    // Front-Right (CCW)
    { hx: 0.046, hz: 0.068, deployedYaw: Math.PI * 0.28, foldedYaw: Math.PI * 0.96, spin: -1, side: 1 },
    // Rear-Left (CCW)
    { hx: -0.046, hz: -0.068, deployedYaw: -Math.PI * 0.72, foldedYaw: -Math.PI * 0.04, spin: -1, side: -1 },
    // Rear-Right (CW)
    { hx: 0.046, hz: -0.068, deployedYaw: Math.PI * 0.72, foldedYaw: Math.PI * 0.04, spin: 1, side: 1 },
  ];

  const armRigs: ArmRig[] = armSpecs.map((spec) => {
    const hinge = new THREE.Group();
    hinge.position.set(spec.hx, bodyY + 0.004, spec.hz);
    airframeHoverGroup.add(hinge);

    hinge.add(new THREE.Mesh(sharedArmBoomGeo, carbonMat));

    const motorMount = new THREE.Mesh(sharedMotorBellGeo, carbonMat);
    motorMount.position.set(0, 0.011, 0.142);
    hinge.add(motorMount);

    const statorMesh = new THREE.Mesh(sharedStatorGeo, motorCopperMat);
    statorMesh.position.set(0, 0.011, 0.142);
    hinge.add(statorMesh);

    const propPivot = new THREE.Group();
    propPivot.position.set(0, 0.022, 0.142);
    hinge.add(propPivot);
    propPivot.add(new THREE.Mesh(sharedPropGeo, propMat));

    return {
      hinge,
      deployedYaw: spec.deployedYaw,
      foldedYaw: spec.foldedYaw,
      propSpinSign: spec.spin,
      propPivot,
      sideSign: spec.side,
    };
  });

  const syncVisuals = (explodeM: number, elapsed: number) => {
    airframeHoverGroup.position.y = state.hoverOffsetM;
    gimbalPitchPivot.rotation.x = THREE.MathUtils.degToRad(-state.gimbalPitchDeg);

    for (let i = 0; i < armRigs.length; i++) {
      const rig = armRigs[i];
      rig.hinge.rotation.y = THREE.MathUtils.lerp(
        rig.deployedYaw,
        rig.foldedYaw,
        state.armFold01,
      );
      rig.propPivot.rotation.y =
        i * 0.7 + state.propPhaseRad * rig.propSpinSign;
      rig.hinge.position.x = armSpecs[i].hx + rig.sideSign * explodeM * 0.18;
    }

    if (state.strobeActive) {
      const flash = Math.sin(elapsed * 10) > 0.55 ? 2.4 : 0.25;
      strobeMat.emissiveIntensity = flash;
    } else {
      strobeMat.emissiveIntensity = 0.05;
    }

    canopyGroup.position.y = explodeM * 0.26;
    batteryGroup.position.set(0, explodeM * 0.36, -explodeM * 0.18);
    fcStackGroup.position.y = explodeM * 0.12;
    gimbalYawGroup.position.set(0, bodyY - 0.022 - explodeM * 0.14, 0.098 + explodeM * 0.18);
  };

  syncVisuals(0, 0);
  groundGroupToZero(root);

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'drone_fuselage_carry',
      role: 'hand_grip_r',
      label: 'Folded Airframe Spine Carry Grip',
      position: [0, bodyY + 0.02, 0],
      rotationEuler: [0, 0, 0],
    },
  ];

  const partSockets: PartSocket[] = [
    {
      id: 'drone_rover_landing_skids',
      socketId: 'rover_drone_pad',
      role: 'plug',
      label: 'Skid Landing Gear Pad',
      protocol: 'Autonomous Rover / Helipad Landing Zone',
      position: [0, 0, 0],
      axis: [0, -1, 0],
      rotationEuler: [Math.PI / 2, 0, 0],
    },
  ];

  const getOverlayState = (): VehicleControlOverlaySnapshot => ({
    kind: 'vehicle_control',
    panelTitle: 'Flight & Gimbal Ops',
    controlName:
      archetype === 0
        ? 'SAR FLIR + 4K Rescue Quad'
        : archetype === 2
          ? 'Carbon 5" 6S FPV Quad'
          : 'Foldable 4K Cinema Pro',
    controlCategory: `${state.batteryPct}% 4S/6S`,
    activeReadout: state.armsFolded
      ? 'ARMS FOLDED · SAFE'
      : state.motorsArmed
        ? `HOVER · ${state.motorRpm} RPM`
        : 'DISARMED · ON SKIDS',
    statusLine: `Gimbal ${state.gimbalPitchDeg.toFixed(0)}° ${state.gimbalNadir ? '(Nadir Scan)' : '(Cruise)'} · Strobe ${state.strobeActive ? 'ON' : 'OFF'}`,
    ledActive: state.motorsArmed || state.strobeActive,
    ledColorHex: state.motorsArmed ? '#10b981' : state.strobeActive ? '#38bdf8' : '#f59e0b',
    actions: [
      {
        id: 'arm_motors',
        label: state.motorsArmed ? 'Disarm Props' : 'Arm & Hover',
        active: state.motorsArmed,
        accent: 'emerald',
      },
      {
        id: 'fold_arms',
        label: archetype === 2 ? 'Rigid X-Frame' : state.armsFolded ? 'Deploy Arms' : 'Fold Arms',
        active: state.armsFolded,
        accent: 'amber',
      },
      {
        id: 'pitch_gimbal',
        label: state.gimbalNadir ? 'Gimbal -12°' : 'Nadir -88°',
        active: state.gimbalNadir,
        accent: 'sky',
      },
      {
        id: 'toggle_strobe',
        label: state.strobeActive ? 'Strobe ON' : 'SAR Strobe',
        active: state.strobeActive,
        accent: 'rose',
      },
    ],
  });

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    interactiveBridge: {
      getState: getOverlayState,
      dispatchAction: (action: string) => {
        if (action === 'ctrl_arm_motors') {
          const nextArmed = !state.motorsArmed;
          state = {
            ...state,
            armsFolded: nextArmed ? false : state.armsFolded,
            motorsArmed: nextArmed,
          };
          syncVisuals(0, 0);
          return { toast: nextArmed ? '4 brushless outrunners armed & counter-rotating' : 'ESC motors disarmed' };
        }
        if (action === 'ctrl_fold_arms') {
          if (archetype === 2) {
            return { toast: '5" FPV carbon X-frame uses solid monocoque arms for crash rigidity' };
          }
          const nextFold = !state.armsFolded;
          state = {
            ...state,
            armsFolded: nextFold,
            motorsArmed: nextFold ? false : state.motorsArmed,
          };
          syncVisuals(0, 0);
          return { toast: nextFold ? 'Disarmed motors & folded all 4 swing arms inward' : 'Deployed all 4 quadcopter arms to flight detents' };
        }
        if (action === 'ctrl_pitch_gimbal') {
          state = { ...state, gimbalNadir: !state.gimbalNadir };
          syncVisuals(0, 0);
          return { toast: state.gimbalNadir ? '3-axis gimbal pitched to -88° nadir mapping/thermal view' : '3-axis gimbal pitched to -12° forward horizon' };
        }
        if (action === 'ctrl_toggle_strobe') {
          state = { ...state, strobeActive: !state.strobeActive };
          syncVisuals(0, 0);
          return { toast: state.strobeActive ? 'Anti-collision 3-statute-mile strobe beacon ON' : 'Strobe beacon OFF' };
        }
      },
    },
    update: (dt: number, elapsed: number, explodeM: number) => {
      state = stepQuadcopterSim(state, dt, elapsed);
      syncVisuals(explodeM, elapsed);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ============================================================================
// 2. 20V BRUSHLESS HAMMER DRILL & PLANETARY DRIVER (`tool_cordless_drill_v1`)
// ============================================================================
export function buildCordlessDrillAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2)) as 0 | 1 | 2;
  const spinInit = (g.triggerPulled ?? 1) >= 0.5;
  const clutchInit = Math.round(THREE.MathUtils.clamp(g.clutchSetting ?? 14, 1, 21));
  let state = createInitialDrillState(archetype, spinInit, clutchInit);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const isFuelRed = archetype === 1;
  const isMakerTeal = archetype === 2;

  const bodyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(
        recipe.materialParams.baseColor ||
          (isFuelRed ? '#dc2626' : isMakerTeal ? '#0d9488' : '#eab308'),
      ),
      roughness: 0.36,
      metalness: 0.12,
      clearcoat: 0.35,
    }),
  );
  const rubberGripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#171b24',
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.92,
    }),
  );
  const copperStatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c26a32',
      roughness: 0.28,
      metalness: 0.88,
    }),
  );
  const worklightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: new THREE.Color('#fef08a'),
      emissiveIntensity: state.triggerPulled ? 2.0 : 0.05,
      roughness: 0.2,
    }),
  );

  const root = new THREE.Group();
  root.name = 'tool_cordless_drill_root';

  // Side-profile positive-determinant extrusion (`x_2d = +Z, y_2d = +Y`, centered depth, `rotateY(-Math.PI/2)`)
  // with TRUE APERTURE trigger-guard loop (`shape.holes`)!
  const shellGroup = new THREE.Group();
  root.add(shellGroup);

  const gripShape = new THREE.Shape();
  // CCW contour in (z, y) from base foot up pistol grip & upper barrel saddle
  gripShape.moveTo(-0.042, 0.048);
  gripShape.lineTo(0.036, 0.048);
  gripShape.lineTo(0.028, 0.145);
  gripShape.lineTo(0.048, 0.155);
  gripShape.lineTo(0.048, 0.215);
  gripShape.lineTo(-0.072, 0.215);
  gripShape.lineTo(-0.072, 0.155);
  gripShape.lineTo(-0.032, 0.15);
  gripShape.lineTo(-0.042, 0.048);

  // CW trigger-guard window hole under front of barrel
  addCwRectHole(gripShape, 0.015, 0.132, 0.012, 0.016);

  const gripDepth = 0.038;
  const gripGeo = new THREE.ExtrudeGeometry(gripShape, {
    depth: gripDepth,
    bevelEnabled: true,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    bevelSegments: 2,
  });
  gripGeo.translate(0, 0, -gripDepth / 2);
  gripGeo.rotateY(-Math.PI / 2);

  const motorCowl = new THREE.CylinderGeometry(0.032, 0.032, 0.128, 22);
  motorCowl.rotateX(Math.PI / 2);
  motorCowl.translate(0, 0.192, -0.012);

  const mergedShell = trackGeo(
    mergeGeometries([gripGeo, motorCowl], false),
  );
  gripGeo.dispose();
  motorCowl.dispose();
  shellGroup.add(new THREE.Mesh(mergedShell, bodyMat));

  // TPE Rubber Overmold Straps, Trigger, Top 1/2 Gear Selector & Torque Clutch Ring (1–21)
  const overmoldParts: THREE.BufferGeometry[] = [];
  const backCap = new THREE.CylinderGeometry(0.03, 0.032, 0.018, 20);
  backCap.rotateX(Math.PI / 2);
  backCap.translate(0, 0.192, -0.082);
  overmoldParts.push(backCap);

  const clutchRing = new THREE.CylinderGeometry(0.028, 0.031, 0.032, 22);
  clutchRing.rotateX(Math.PI / 2);
  clutchRing.translate(0, 0.192, 0.068);
  overmoldParts.push(clutchRing);

  const triggerShoe = makeChamferedBoxGeo(0.016, 0.026, 0.018, 0.003);
  triggerShoe.translate(0, 0.138, 0.016);
  overmoldParts.push(triggerShoe);

  const gearSlider = makeChamferedBoxGeo(0.022, 0.008, 0.028, 0.002);
  gearSlider.translate(0, 0.226, -0.005);
  overmoldParts.push(gearSlider);

  if (isFuelRed) {
    // Heavy torque auxiliary side handle
    const auxGrip = new THREE.CylinderGeometry(0.014, 0.016, 0.105, 14);
    auxGrip.rotateZ(Math.PI / 2);
    auxGrip.translate(-0.075, 0.192, 0.052);
    overmoldParts.push(auxGrip);
  }

  const mergedOvermold = trackGeo(
    mergeGeometries(overmoldParts, false),
  );
  overmoldParts.forEach((p) => p.dispose());
  shellGroup.add(new THREE.Mesh(mergedOvermold, rubberGripMat));

  // Forward / Reverse Cross-Bolt Shuttle Pin
  const shuttleMesh = new THREE.Mesh(
    trackGeo(makeChamferedBoxGeo(0.052, 0.009, 0.012, 0.002)),
    bodyMat,
  );
  shuttleMesh.position.set(0.006, 0.156, 0.012);
  shellGroup.add(shuttleMesh);

  // Internal Brushless Copper Stator & 3-Stage Steel Planetary Gear Train (revealed on `explodeM`!)
  const internalDriveGroup = new THREE.Group();
  root.add(internalDriveGroup);

  const statorCore = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.044, 18));
  statorCore.rotateX(Math.PI / 2);
  statorCore.translate(0, 0.192, -0.042);
  internalDriveGroup.add(new THREE.Mesh(statorCore, copperStatorMat));

  const planetParts: THREE.BufferGeometry[] = [];
  const sunShaft = new THREE.CylinderGeometry(0.006, 0.006, 0.055, 12);
  sunShaft.rotateX(Math.PI / 2);
  sunShaft.translate(0, 0.192, 0.015);
  planetParts.push(sunShaft);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const pGear = new THREE.CylinderGeometry(0.008, 0.008, 0.026, 10);
    pGear.rotateX(Math.PI / 2);
    pGear.translate(Math.cos(a) * 0.013, 0.192 + Math.sin(a) * 0.013, 0.018);
    planetParts.push(pGear);
  }
  const mergedPlanets = trackGeo(mergeGeometries(planetParts, false)!);
  planetParts.forEach((p) => p.dispose());
  internalDriveGroup.add(new THREE.Mesh(mergedPlanets, steelMat));

  // Rotating 13mm Keyless Ratcheting Chuck + 3 Clamping Jaws + Interchangeable Twist Drill / Hex Driver Bit
  const chuckGroup = new THREE.Group();
  chuckGroup.position.set(0, 0.192, 0.088);
  root.add(chuckGroup);

  const chuckBody = new THREE.CylinderGeometry(0.019, 0.024, 0.042, 20);
  chuckBody.rotateX(Math.PI / 2);
  chuckBody.translate(0, 0, 0.018);
  const chuckNose = new THREE.CylinderGeometry(0.011, 0.019, 0.016, 20);
  chuckNose.rotateX(Math.PI / 2);
  chuckNose.translate(0, 0, 0.046);
  const jawParts: THREE.BufferGeometry[] = [chuckBody, chuckNose];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const jaw = new THREE.BoxGeometry(0.004, 0.004, 0.018);
    jaw.translate(Math.cos(a) * 0.0045, Math.sin(a) * 0.0045, 0.054);
    jawParts.push(jaw);
  }
  const mergedChuck = trackGeo(mergeGeometries(jawParts, false));
  jawParts.forEach((p) => p.dispose());
  chuckGroup.add(new THREE.Mesh(mergedChuck, steelMat));

  // Twist Drill Bit vs Hex Phillips Driver Bit
  const twistBitParts: THREE.BufferGeometry[] = [];
  const shank = new THREE.CylinderGeometry(0.004, 0.004, 0.078, 12);
  shank.rotateX(Math.PI / 2);
  shank.translate(0, 0, 0.088);
  twistBitParts.push(shank);
  // Helical flute ridge wrap
  const flutePts: THREE.Vector3[] = [];
  for (let s = 0; s <= 18; s++) {
    const t = s / 18;
    const ang = t * Math.PI * 5;
    flutePts.push(new THREE.Vector3(Math.cos(ang) * 0.0042, Math.sin(ang) * 0.0042, 0.062 + t * 0.062));
  }
  twistBitParts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(flutePts), 24, 0.0012, 6, false));
  const mergedTwistBit = trackGeo(
    mergeGeometries(twistBitParts, false),
  );
  twistBitParts.forEach((p) => p.dispose());
  const twistBitMesh = new THREE.Mesh(mergedTwistBit, steelMat);
  chuckGroup.add(twistBitMesh);

  const driverBitGeo = trackGeo(new THREE.CylinderGeometry(0.0035, 0.0045, 0.055, 6));
  driverBitGeo.rotateX(Math.PI / 2);
  driverBitGeo.translate(0, 0, 0.076);
  const driverBitMesh = new THREE.Mesh(driverBitGeo, copperStatorMat);
  chuckGroup.add(driverBitMesh);

  // Slide-On 20V 5.0Ah Li-Ion Battery Pack + Aimed Base LED Worklight
  const batteryGroup = new THREE.Group();
  root.add(batteryGroup);

  const battCasing = makeChamferedBoxGeo(0.074, 0.046, 0.112, 0.008);
  battCasing.translate(0, 0.023, 0.004);
  batteryGroup.add(new THREE.Mesh(trackGeo(battCasing), rubberGripMat));

  const battStripe = makeChamferedBoxGeo(0.076, 0.012, 0.088, 0.003);
  battStripe.translate(0, 0.032, 0.004);
  batteryGroup.add(new THREE.Mesh(trackGeo(battStripe), bodyMat));

  const ledLensGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.008, 0.008));
  ledLensGeo.translate(0, 0.052, 0.042);
  shellGroup.add(new THREE.Mesh(ledLensGeo, worklightMat));

  const syncVisuals = (explodeM: number) => {
    chuckGroup.rotation.z = state.chuckAngleRad;
    twistBitMesh.visible = !state.driverBitMode;
    driverBitMesh.visible = state.driverBitMode;

    shuttleMesh.position.x = state.reverseDir ? -0.006 : 0.006;
    const energized = state.triggerPulled && !state.batteryDetached;
    worklightMat.emissiveIntensity = energized ? 2.2 : 0.05;

    // Slide battery forward off rail when detached or exploded
    batteryGroup.position.set(
      0,
      -explodeM * 0.12,
      state.batterySlide01 * 0.078 + explodeM * 0.18,
    );
    shellGroup.position.y = explodeM * 0.14;
    internalDriveGroup.position.set(0, explodeM * 0.28, 0);
    chuckGroup.position.set(0, 0.192 + explodeM * 0.14, 0.088 + explodeM * 0.22);
  };

  syncVisuals(0);
  groundGroupToZero(root);

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'drill_pistol_grip',
      role: 'hand_grip_r',
      label: 'TPE Ergonomic Pistol Grip & Trigger',
      position: [0, 0.115, -0.005],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'drill_chuck_collar',
      role: 'hand_grip_l',
      label: '13mm Ratcheting Chuck & 21-Step Clutch',
      position: [0, 0.192, 0.095],
      rotationEuler: [0, 0, 0],
    },
  ];

  const partSockets: PartSocket[] = [
    {
      id: 'drill_battery_foot_pad',
      socketId: 'workbench_esd_mat',
      role: 'plug',
      label: '20V Battery Base Foot',
      protocol: 'Workshop Benchtop / Tool Holster',
      position: [0, 0, 0],
      axis: [0, -1, 0],
      rotationEuler: [Math.PI / 2, 0, 0],
    },
  ];

  const getOverlayState = (): VehicleControlOverlaySnapshot => {
    const running = state.triggerPulled && !state.batteryDetached;
    return {
      kind: 'vehicle_control',
      panelTitle: '20V Brushless Drive',
      controlName:
        archetype === 1
          ? '18V Fuel Heavy Hammer Drill'
          : archetype === 2
            ? '12V Precision Maker Driver'
            : '20V Max Brushless Drill',
      controlCategory: `Clutch ${state.clutchSetting}/21`,
      activeReadout: state.batteryDetached
        ? '20V PACK DETACHED'
        : running
          ? `${state.reverseDir ? 'REV' : 'FWD'} · ${state.spindleRpm} RPM`
          : `STANDBY · ${state.torqueNm} N·m`,
      statusLine: `Gear ${state.highGear ? '2 (High Speed)' : '1 (High Torque 550)'} · Bit: ${state.driverBitMode ? 'PH2 Hex Driver' : 'HSS Twist Drill'}`,
      ledActive: running,
      ledColorHex: running ? (state.reverseDir ? '#f59e0b' : '#10b981') : '#64748b',
      actions: [
        {
          id: 'pull_trigger',
          label: running ? 'Release Trigger' : 'Pull Trigger',
          active: running,
          accent: 'emerald',
        },
        {
          id: 'toggle_dir',
          label: state.reverseDir ? 'Dir: REVERSE' : 'Dir: FORWARD',
          active: state.reverseDir,
          accent: 'amber',
        },
        {
          id: 'shift_gear',
          label: state.highGear ? 'Gear 2 (2000)' : 'Gear 1 (550)',
          active: !state.highGear,
          accent: 'sky',
        },
        {
          id: 'swap_bit_batt',
          label: state.driverBitMode ? 'Bit: PH2 Hex' : 'Bit: Twist HSS',
          active: state.driverBitMode,
          accent: 'rose',
        },
      ],
    };
  };

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    interactiveBridge: {
      getState: getOverlayState,
      dispatchAction: (action: string) => {
        if (action === 'ctrl_pull_trigger') {
          state = {
            ...state,
            batteryDetached: false,
            triggerPulled: !state.triggerPulled,
          };
          syncVisuals(0);
          return { toast: state.triggerPulled ? 'Brushless outrunner & base LED worklight active' : 'Spindle electric brake stopped chuck' };
        }
        if (action === 'ctrl_toggle_dir') {
          state = { ...state, reverseDir: !state.reverseDir };
          syncVisuals(0);
          return { toast: state.reverseDir ? 'Cross-bolt shuttle shifted to REVERSE' : 'Cross-bolt shuttle shifted to FORWARD' };
        }
        if (action === 'ctrl_shift_gear') {
          state = { ...state, highGear: !state.highGear };
          syncVisuals(0);
          return { toast: state.highGear ? 'Planetary Gear 2 engaged (0–2,000 RPM drilling)' : 'Planetary Gear 1 engaged (0–550 RPM high torque)' };
        }
        if (action === 'ctrl_swap_bit_batt') {
          state = { ...state, driverBitMode: !state.driverBitMode };
          syncVisuals(0);
          return { toast: state.driverBitMode ? 'Clamped 1/4" PH2 impact driver bit in 3-jaw chuck' : 'Clamped HSS helical twist drill bit in 3-jaw chuck' };
        }
      },
    },
    update: (dt: number, _elapsed: number, explodeM: number) => {
      state = stepCordlessDrillSim(state, dt);
      syncVisuals(explodeM);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ============================================================================
// 3. 1536Wh LiFePO4 PORTABLE POWER STATION & MPPT SOLAR (`elec_solar_power_station_v1`)
// ============================================================================
export function buildSolarPowerStationAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2)) as 0 | 1 | 2;
  const solarInit = (g.solarDeployed ?? 1) >= 0.5;
  let state = createInitialSolarStationState(archetype, solarInit);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const isResponder = archetype === 1;
  const isMarine = archetype === 2;

  const chassisMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(
        recipe.materialParams.baseColor ||
          (isResponder ? '#b91c1c' : isMarine ? '#1e3a4c' : '#222834'),
      ),
      roughness: 0.48,
      metalness: 0.22,
      clearcoat: 0.2,
    }),
  );
  const handleAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(
        recipe.materialParams.accentColor ||
          (isResponder ? '#f8fafc' : isMarine ? '#14b8a6' : '#f59e0b'),
      ),
      roughness: 0.36,
      metalness: 0.25,
    }),
  );
  const darkPortMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#11151d',
      roughness: 0.65,
      metalness: 0.2,
    }),
  );
  const solarCellMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#0f2847',
      roughness: 0.16,
      metalness: 0.55,
      clearcoat: 0.85,
    }),
  );
  const lifepoCellMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.32,
      metalness: 0.42,
    }),
  );
  const floodBarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: new THREE.Color(state.floodlightMode === 2 ? '#f59e0b' : '#fef08a'),
      emissiveIntensity: state.floodlightMode > 0 ? 1.8 : 0.04,
      roughness: 0.2,
    }),
  );

  const lcdTex = makeSolarLcdTexture(
    state.socPct,
    state.solarInputWatts,
    state.loadOutputWatts,
    state.capacityWh,
  );
  disposables.push(lcdTex);
  const lcdMat = trackMat(new THREE.MeshBasicMaterial({ map: lcdTex }));

  const root = new THREE.Group();
  root.name = 'elec_solar_power_station_root';

  const stationW = isMarine ? 0.3 : 0.36;
  const stationH = 0.24;
  const stationD = 0.24;

  // Tier 1: Main Rugged Enclosure + Front Pierced AC/DC Faceplate (`shape.holes`)
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const coreBox = makeChamferedBoxGeo(stationW, stationH - 0.03, stationD - 0.018, 0.012);
  coreBox.translate(0, (stationH - 0.03) / 2 + 0.014, -0.008);
  bodyGroup.add(new THREE.Mesh(trackGeo(coreBox), chassisMat));

  // Front Faceplate with TRUE APERTURES for 3 Pure-Sine NEMA AC Outlets & Anderson DC Well!
  const faceShape = makeCcwRectShape(stationW / 2 - 0.012, (stationH - 0.05) / 2, 0.008);
  for (let i = -1; i <= 1; i++) {
    addCwRectHole(faceShape, -0.08 + i * 0.046, -0.042, 0.016, 0.016);
  }
  // USB-C PD + 24V Anderson port bay
  addCwRectHole(faceShape, 0.095, -0.042, 0.038, 0.018);

  const faceGeo = trackGeo(
    new THREE.ExtrudeGeometry(faceShape, { depth: 0.012, bevelEnabled: false }),
  );
  faceGeo.translate(0, (stationH - 0.03) / 2 + 0.014, stationD / 2 - 0.016);
  bodyGroup.add(new THREE.Mesh(faceGeo, darkPortMat));

  // Backplate behind socket holes so socket cavities have real recessed depth
  const backSocketPlate = trackGeo(
    new THREE.BoxGeometry(stationW - 0.04, stationH - 0.07, 0.006),
  );
  backSocketPlate.translate(0, (stationH - 0.03) / 2 + 0.014, stationD / 2 - 0.022);
  bodyGroup.add(new THREE.Mesh(backSocketPlate, handleAccentMat));

  // Color Telemetry LCD Display + Warm/SOS Emergency LED Floodbar
  const lcdMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.118, 0.058)),
    lcdMat,
  );
  lcdMesh.position.set(-0.045, 0.165, stationD / 2 - 0.003);
  bodyGroup.add(lcdMesh);

  const floodMesh = new THREE.Mesh(
    trackGeo(makeChamferedBoxGeo(0.088, 0.02, 0.008, 0.003)),
    floodBarMat,
  );
  floodMesh.position.set(0.095, 0.165, stationD / 2 - 0.003);
  bodyGroup.add(floodMesh);

  // Tier 2: Dual Pierced Ergonomic Top Carry Handles (`CCW` bridge + `CW` hand-grip hole!)
  const handleGroup = new THREE.Group();
  root.add(handleGroup);

  const handleParts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const hShape = makeCcwRectShape(stationD / 2 - 0.012, 0.028, 0.008);
    addCwRectHole(hShape, 0, -0.004, stationD / 2 - 0.042, 0.013);
    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      bevelSegments: 2,
    });
    hGeo.translate(0, 0, -0.011);
    hGeo.rotateY(-Math.PI / 2);
    hGeo.translate(sx * (stationW / 2 - 0.014), stationH + 0.01, -0.008);
    handleParts.push(hGeo);
  }
  // Rubber feet
  for (const fx of [-stationW / 2 + 0.03, stationW / 2 - 0.03]) {
    for (const fz of [-stationD / 2 + 0.03, stationD / 2 - 0.03]) {
      const ft = makeChamferedBoxGeo(0.04, 0.014, 0.04, 0.003);
      ft.translate(fx, 0.007, fz - 0.008);
      handleParts.push(ft);
    }
  }
  const mergedHandles = trackGeo(
    mergeGeometries(handleParts, false),
  );
  handleParts.forEach((p) => p.dispose());
  handleGroup.add(new THREE.Mesh(mergedHandles, handleAccentMat));

  // Tier 3: Internal 16-Cell Prismatic LiFePO4 Battery Rack + Pure-Sine Inverter Fans (revealed on `explodeM`!)
  const internalCellsGroup = new THREE.Group();
  root.add(internalCellsGroup);

  const cellParts: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const cell = makeChamferedBoxGeo(0.052, 0.115, 0.068, 0.003);
      cell.translate(-0.09 + col * 0.06, 0.095, -0.048 + row * 0.078);
      cellParts.push(cell);
    }
  }
  const mergedCells = trackGeo(mergeGeometries(cellParts, false)!);
  cellParts.forEach((p) => p.dispose());
  internalCellsGroup.add(new THREE.Mesh(mergedCells, lifepoCellMat));

  // Side Inverter Cooling Fan Impeller
  const fanPivot = new THREE.Group();
  fanPivot.position.set(stationW / 2 + 0.001, 0.135, -0.01);
  bodyGroup.add(fanPivot);
  const fanGeo = trackGeo(new THREE.BoxGeometry(0.004, 0.064, 0.014));
  fanPivot.add(new THREE.Mesh(fanGeo, handleAccentMat));

  // Tier 4: Hinged Bi-Fold Monocrystalline MPPT Solar Array Wings (unfold alongside / behind station!)
  const solarArrayRoot = new THREE.Group();
  solarArrayRoot.position.set(0, 0.014, -stationD / 2 - 0.025);
  root.add(solarArrayRoot);

  const wingW = 0.235;
  const wingH = 0.265;
  const makeSolarWing = (sideSign: -1 | 1): THREE.Group => {
    const wing = new THREE.Group();
    const frame = makeChamferedBoxGeo(wingW, wingH, 0.01, 0.004);
    frame.translate(sideSign * (wingW / 2 + 0.004), wingH / 2, 0);
    wing.add(new THREE.Mesh(trackGeo(frame), darkPortMat));

    const cells = new THREE.BoxGeometry(wingW - 0.022, wingH - 0.024, 0.004);
    cells.translate(sideSign * (wingW / 2 + 0.004), wingH / 2, 0.005);
    wing.add(new THREE.Mesh(trackGeo(cells), solarCellMat));
    return wing;
  };

  const leftSolarWing = makeSolarWing(-1);
  const rightSolarWing = makeSolarWing(1);
  solarArrayRoot.add(leftSolarWing, rightSolarWing);

  // Orange XT60 MPPT Solar Umbilical Cable linking Solar Array to Rear DC Input
  const mpptCableGeo = trackGeo(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.05, -stationD / 2 - 0.022),
        new THREE.Vector3(0.06, 0.025, -stationD / 2 - 0.012),
        new THREE.Vector3(0.09, 0.09, -stationD / 2 + 0.005),
      ]),
      18,
      0.004,
      8,
      false,
    ),
  );
  root.add(new THREE.Mesh(mpptCableGeo, handleAccentMat));

  const syncVisuals = (explodeM: number, elapsed: number) => {
    fanPivot.rotation.x = state.fanAngleRad;

    // Unfold solar array from compact stowed book behind unit (`0`) out into tilted 28° sun-catching array (`1`)
    const d = state.solarDeploy01;
    solarArrayRoot.rotation.x = -0.46 * d;
    solarArrayRoot.position.z = -stationD / 2 - 0.025 - d * 0.045 - explodeM * 0.24;
    leftSolarWing.rotation.y = (1 - d) * 1.48;
    rightSolarWing.rotation.y = -(1 - d) * 1.48;

    if (state.floodlightMode === 0) {
      floodBarMat.emissiveIntensity = 0.04;
    } else if (state.floodlightMode === 1) {
      floodBarMat.emissive.set('#fef08a');
      floodBarMat.emissiveIntensity = 1.9;
    } else {
      floodBarMat.emissive.set('#f59e0b');
      floodBarMat.emissiveIntensity = Math.sin(elapsed * 9) > 0 ? 2.4 : 0.2;
    }

    handleGroup.position.y = explodeM * 0.3;
    internalCellsGroup.position.y = explodeM * 0.18;
  };

  syncVisuals(0, 0);
  groundGroupToZero(root);

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'power_station_handle_r',
      role: 'hand_grip_r',
      label: 'Right Top Carry Handle',
      position: [stationW / 2 - 0.014, stationH + 0.02, 0],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'power_station_handle_l',
      role: 'hand_grip_l',
      label: 'Left Top Carry Handle',
      position: [-stationW / 2 + 0.014, stationH + 0.02, 0],
      rotationEuler: [0, 0, 0],
    },
  ];

  const partSockets: PartSocket[] = [
    {
      id: 'power_station_ac_bus',
      socketId: 'portable_ac_24v_bus',
      role: 'receptacle',
      label: '1800W Pure-Sine AC & 24V Anderson Output',
      protocol: 'Field Pure-Sine 120V AC & Regulated 24V DC Bus',
      position: [0, 0.11, stationD / 2],
      axis: [0, 0, 1],
      rotationEuler: [0, 0, 0],
    },
  ];

  const getOverlayState = (): VehicleControlOverlaySnapshot => {
    const netWatts = state.solarInputWatts - state.loadOutputWatts;
    return {
      kind: 'vehicle_control',
      panelTitle: 'LiFePO4 MPPT Station',
      controlName:
        archetype === 1
          ? 'Emergency Triage 1536Wh UPS'
          : archetype === 2
            ? 'Marine 768Wh LiFePO4 Cube'
            : '1536Wh Field + 200W Solar',
      controlCategory: `${state.socPct}% · ${state.capacityWh}Wh`,
      activeReadout: `IN ${state.solarInputWatts}W · OUT ${state.loadOutputWatts}W`,
      statusLine: `Net ${netWatts >= 0 ? `+${netWatts}W Charging` : `${netWatts}W Draw`} · AC ${state.acInverterOn ? '120V Pure-Sine' : 'OFF'} · DC ${state.dcBusOn ? '24V/PD ON' : 'OFF'}`,
      ledActive: state.acInverterOn || state.solarInputWatts > 0,
      ledColorHex: netWatts >= 0 ? '#10b981' : '#38bdf8',
      actions: [
        {
          id: 'toggle_solar',
          label: state.solarDeployed ? 'Stow Solar' : 'Unfold 200W',
          active: state.solarDeployed,
          accent: 'emerald',
        },
        {
          id: 'toggle_ac',
          label: state.acInverterOn ? 'AC 1800W ON' : 'AC Inverter',
          active: state.acInverterOn,
          accent: 'sky',
        },
        {
          id: 'toggle_dc',
          label: state.dcBusOn ? '24V / PD ON' : '24V / USB-C',
          active: state.dcBusOn,
          accent: 'amber',
        },
        {
          id: 'cycle_flood',
          label:
            state.floodlightMode === 0
              ? 'Flood: OFF'
              : state.floodlightMode === 1
                ? 'Flood: Camp'
                : 'Flood: SOS',
          active: state.floodlightMode > 0,
          accent: 'rose',
        },
      ],
    };
  };

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    interactiveBridge: {
      getState: getOverlayState,
      dispatchAction: (action: string) => {
        if (action === 'ctrl_toggle_solar') {
          state = { ...state, solarDeployed: !state.solarDeployed };
          syncVisuals(0, 0);
          return { toast: state.solarDeployed ? 'Unfolded monocrystalline MPPT solar wings (45° sun tilt)' : 'Folded solar wings into travel folio' };
        }
        if (action === 'ctrl_toggle_ac') {
          state = { ...state, acInverterOn: !state.acInverterOn };
          syncVisuals(0, 0);
          return { toast: state.acInverterOn ? '1,800W pure-sine AC inverter energized (<3% THD)' : 'AC inverter placed in zero-draw standby' };
        }
        if (action === 'ctrl_toggle_dc') {
          state = { ...state, dcBusOn: !state.dcBusOn };
          syncVisuals(0, 0);
          return { toast: state.dcBusOn ? '100W USB-C PD & 24V Anderson Powerpole bus active' : 'DC output rails off' };
        }
        if (action === 'ctrl_cycle_flood') {
          const nextMode = ((state.floodlightMode + 1) % 3) as 0 | 1 | 2;
          state = { ...state, floodlightMode: nextMode };
          syncVisuals(0, 0);
          return {
            toast:
              nextMode === 0
                ? 'Emergency LED bar OFF'
                : nextMode === 1
                  ? 'Warm 3000K camp/work floodlight ON'
                  : 'Amber emergency SOS strobe active',
          };
        }
      },
    },
    update: (dt: number, elapsed: number, explodeM: number) => {
      state = stepSolarStationSim(state, dt);
      syncVisuals(explodeM, elapsed);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
