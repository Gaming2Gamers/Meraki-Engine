import * as THREE from 'three';
import { mergeGeometries as rawMergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeneratedAssetHandle, VehicleControlOverlaySnapshot } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { computeSolidAssetBox } from '../../physics/colliders';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { bevelRawPrimitiveGeometry } from '../../utils/universalCadBeveler';
import { makeChamferedBoxGeo } from '../heavyEquipmentMath';
import {
  createInitialDiceTowerState,
  createInitialEspressoState,
  createInitialWasherState,
  sampleD20Trajectory,
  stepDiceTowerSim,
  stepEspressoSim,
  stepWasherDryerSim,
  triggerD20Roll,
} from './expansionMath';

function mergeGeometries(geos: THREE.BufferGeometry[], useGroups = false): THREE.BufferGeometry {
  let addedTris = 0;
  const maxAddedTris = 5000;
  const normalized = geos.map((g) => {
    let source = g;
    if (addedTris < maxAddedTris && (g.type === 'BoxGeometry' || g.type === 'CylinderGeometry')) {
      const beveled = bevelRawPrimitiveGeometry(g, 'roundover', { boxSegments: 2 });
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

function setMounted(parent: THREE.Object3D, child: THREE.Object3D, active: boolean): void {
  if (active) {
    if (child.parent !== parent) parent.add(child);
  } else if (child.parent === parent) {
    parent.remove(child);
  }
}

/** CCW outer rectangle in 2D */
function makeCcwRectShape(halfW: number, halfH: number, radius = 0.008): THREE.Shape {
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

/** CW inner rectangular hole */
function addCwRectHole(shape: THREE.Shape, cx: number, cy: number, halfW: number, halfH: number): void {
  const p = new THREE.Path();
  p.moveTo(cx - halfW, cy - halfH);
  p.lineTo(cx - halfW, cy + halfH);
  p.lineTo(cx + halfW, cy + halfH);
  p.lineTo(cx + halfW, cy - halfH);
  p.closePath();
  shape.holes.push(p);
}

/** CW inner circular hole */
function addCwCircleHole(shape: THREE.Shape, cx: number, cy: number, radius: number, segs = 32): void {
  const p = new THREE.Path();
  p.absarc(cx, cy, radius, 0, Math.PI * 2, true);
  p.getPoints(segs);
  shape.holes.push(p);
}

/** CW inner gothic/rounded arch hole (`y` from `yBottom` up to `yTop`) */
function addCwArchHole(
  shape: THREE.Shape,
  cx: number,
  yBottom: number,
  halfW: number,
  archSpringY: number,
): void {
  const p = new THREE.Path();
  p.moveTo(cx - halfW, yBottom);
  p.lineTo(cx - halfW, archSpringY);
  p.absarc(cx, archSpringY, halfW, Math.PI, 0, true);
  p.lineTo(cx + halfW, yBottom);
  p.closePath();
  shape.holes.push(p);
}

function makeGaugeDialTexture(title: string, maxLabel: string, accentHex: string): THREE.Texture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([248, 250, 252, 255]), 1, 1);
    tex.needsUpdate = true;
    return tex;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Optimal green/accent extraction arc
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(64, 64, 46, Math.PI * 1.15, Math.PI * 1.65);
    ctx.stroke();

    // Ticks
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 42, 64 + Math.sin(a) * 42);
      ctx.lineTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
      ctx.stroke();
    }
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, 64, 88);
    ctx.font = '11px monospace';
    ctx.fillText(maxLabel, 64, 104);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// 1. BARISTA 9-BAR DUAL-BOILER ESPRESSO MACHINE (`appliance_espresso_machine_v1`)
// ============================================================================
export function buildEspressoMachineAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2)) as 0 | 1 | 2;
  const simInitBrew = (g.brewing ?? 1) >= 0.5;
  let state = createInitialEspressoState(archetype, simInitBrew);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const isObsidian = archetype === 1;
  const isCopper = archetype === 2;

  const shellMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(
        recipe.materialParams.baseColor || (isObsidian ? '#181c24' : isCopper ? '#b86236' : '#d6dde6'),
      ),
      roughness: isObsidian ? 0.42 : 0.2,
      metalness: isObsidian ? 0.35 : 0.88,
      clearcoat: isObsidian ? 0.25 : 0.4,
      clearcoatRoughness: 0.18,
    }),
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isCopper ? '#e5c17b' : '#e2e8f0',
      roughness: 0.14,
      metalness: 0.94,
    }),
  );
  const walnutMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#5c3a24'),
      roughness: 0.56,
      metalness: 0.04,
    }),
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1e2430',
      roughness: 0.62,
      metalness: 0.48,
    }),
  );
  const copperBoilerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c96f3b',
      roughness: 0.28,
      metalness: 0.88,
    }),
  );
  const ceramicCupMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      roughness: 0.16,
      metalness: 0.02,
      clearcoat: 0.8,
    }),
  );
  const cremaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9c5a25',
      roughness: 0.32,
      metalness: 0.04,
    }),
  );
  const steamPlumeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.9,
      transparent: true,
      opacity: isSoftwareGl ? 0.38 : 0.32,
      depthWrite: false,
    }),
  );

  const brewDialTex = makeGaugeDialTexture('9 BAR', 'BREW', '#10b981');
  disposables.push(brewDialTex);
  const brewDialMat = trackMat(
    new THREE.MeshBasicMaterial({ map: brewDialTex }),
  );

  const root = new THREE.Group();
  root.name = 'appliance_espresso_machine_root';

  // Tier 1: Base Chassis, Feet & Pierced Stainless Drip Tray (`shape.holes`)
  const baseGroup = new THREE.Group();
  root.add(baseGroup);

  const footPieces: THREE.BufferGeometry[] = [];
  for (const fx of [-0.135, 0.135]) {
    for (const fz of [-0.145, 0.145]) {
      const f = new THREE.CylinderGeometry(0.018, 0.015, 0.022, 16);
      f.translate(fx, 0.011, fz);
      footPieces.push(f);
    }
  }
  const lowerPlinth = makeChamferedBoxGeo(0.31, 0.04, 0.34, 0.008);
  lowerPlinth.translate(0, 0.042, -0.005);
  footPieces.push(lowerPlinth);
  const mergedFeetGeo = trackGeo(mergeGeometries(footPieces, false)!);
  footPieces.forEach((p) => p.dispose());
  baseGroup.add(new THREE.Mesh(mergedFeetGeo, darkMetalMat));

  // Drip tray box + true pierced drainage grate (`CCW` outer, `CW` slot holes)
  const dripTrayGroup = new THREE.Group();
  root.add(dripTrayGroup);

  const trayBasinShape = makeCcwRectShape(0.148, 0.068, 0.01);
  addCwRectHole(trayBasinShape, 0, 0, 0.134, 0.054);
  const trayBasinGeo = trackGeo(
    new THREE.ExtrudeGeometry(trayBasinShape, { depth: 0.042, bevelEnabled: false }),
  );
  trayBasinGeo.rotateX(-Math.PI / 2);
  trayBasinGeo.translate(0, 0.055, 0.105);
  const trayFloorGeo = makeChamferedBoxGeo(0.292, 0.008, 0.132, 0.002);
  trayFloorGeo.translate(0, 0.055, 0.105);
  const mergedTrayBasin = trackGeo(mergeGeometries([trayBasinGeo, trayFloorGeo], false));
  trayFloorGeo.dispose();
  dripTrayGroup.add(new THREE.Mesh(mergedTrayBasin, darkMetalMat));

  const grateShape = makeCcwRectShape(0.136, 0.055, 0.006);
  for (let row = -1; row <= 1; row++) {
    for (let col = -4; col <= 4; col++) {
      addCwRectHole(grateShape, col * 0.026, row * 0.015, 0.008, 0.0035);
    }
  }
  const grateGeo = trackGeo(
    new THREE.ExtrudeGeometry(grateShape, { depth: 0.004, bevelEnabled: false }),
  );
  grateGeo.rotateX(-Math.PI / 2);
  grateGeo.translate(0, 0.096, 0.105);
  dripTrayGroup.add(new THREE.Mesh(grateGeo, chromeMat));

  // Tier 2: Internal Dual Copper Boilers & Vibratory Pump (revealed on `explodeM`)
  const internalGroup = new THREE.Group();
  root.add(internalGroup);
  const steamBoiler = new THREE.CylinderGeometry(0.058, 0.058, 0.16, 20);
  steamBoiler.rotateZ(Math.PI / 2);
  steamBoiler.translate(-0.02, 0.22, -0.06);
  const brewBoiler = new THREE.CylinderGeometry(0.042, 0.042, 0.11, 18);
  brewBoiler.translate(0.075, 0.21, -0.02);
  const mergedBoilers = trackGeo(mergeGeometries([steamBoiler, brewBoiler], false)!);
  steamBoiler.dispose();
  brewBoiler.dispose();
  internalGroup.add(new THREE.Mesh(mergedBoilers, copperBoilerMat));

  // Tier 3: Outer Tower Housing, Cup Warmer Rail & E61 Grouphead
  const housingGroup = new THREE.Group();
  root.add(housingGroup);

  const rearTower = makeChamferedBoxGeo(0.308, 0.315, 0.215, 0.012);
  rearTower.translate(0, 0.218, -0.065);
  const upperHood = makeChamferedBoxGeo(0.308, 0.095, 0.295, 0.01);
  upperHood.translate(0, 0.328, -0.025);
  const mergedShell = trackGeo(mergeGeometries([rearTower, upperHood], false)!);
  rearTower.dispose();
  upperHood.dispose();
  housingGroup.add(new THREE.Mesh(mergedShell, shellMat));

  // Chrome E61 Brew Grouphead, Cup-Warmer Guard Rails & Steam/Water Turrets (batched!)
  const chromeParts: THREE.BufferGeometry[] = [];
  const e61Upper = new THREE.CylinderGeometry(0.042, 0.044, 0.062, 24);
  e61Upper.translate(0, 0.258, 0.078);
  chromeParts.push(e61Upper);
  const e61Collar = new THREE.CylinderGeometry(0.046, 0.046, 0.024, 24);
  e61Collar.translate(0, 0.218, 0.078);
  chromeParts.push(e61Collar);
  // Gauge bezel
  const gaugeBezel = new THREE.CylinderGeometry(0.027, 0.027, 0.012, 24);
  gaugeBezel.rotateX(Math.PI / 2);
  gaugeBezel.translate(-0.095, 0.325, 0.124);
  chromeParts.push(gaugeBezel);
  // Top cup-warmer perimeter rail
  const railCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.135, 0.392, 0.08),
    new THREE.Vector3(-0.135, 0.392, -0.145),
    new THREE.Vector3(0.135, 0.392, -0.145),
    new THREE.Vector3(0.135, 0.392, 0.08),
  ]);
  chromeParts.push(new THREE.TubeGeometry(railCurve, 28, 0.0045, 8, false));
  // Articulated steam wand (left) & hot water spout (right)
  const steamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.105, 0.28, 0.065),
    new THREE.Vector3(-0.122, 0.22, 0.095),
    new THREE.Vector3(-0.112, 0.145, 0.118),
  ]);
  chromeParts.push(new THREE.TubeGeometry(steamCurve, 20, 0.0055, 10, false));
  const waterCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.105, 0.28, 0.065),
    new THREE.Vector3(0.115, 0.225, 0.088),
    new THREE.Vector3(0.112, 0.185, 0.095),
  ]);
  chromeParts.push(new THREE.TubeGeometry(waterCurve, 16, 0.005, 10, false));

  if (isCopper) {
    // Heritage vertical spring lever column
    const leverCol = new THREE.CylinderGeometry(0.022, 0.024, 0.09, 18);
    leverCol.translate(0, 0.34, 0.078);
    chromeParts.push(leverCol);
  }

  const mergedChrome = trackGeo(mergeGeometries(chromeParts, false));
  chromeParts.forEach((p) => p.dispose());
  housingGroup.add(new THREE.Mesh(mergedChrome, chromeMat));

  // Gauge face + animated pressure needle
  const gaugeFace = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.023, 24)),
    brewDialMat,
  );
  gaugeFace.position.set(-0.095, 0.325, 0.131);
  housingGroup.add(gaugeFace);

  const needlePivot = new THREE.Group();
  needlePivot.position.set(-0.095, 0.325, 0.1325);
  housingGroup.add(needlePivot);
  const needleGeo = trackGeo(new THREE.BoxGeometry(0.0024, 0.018, 0.0015));
  needleGeo.translate(0, 0.007, 0);
  const needleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.3 }));
  needlePivot.add(new THREE.Mesh(needleGeo, needleMat));

  // Steam & Water Rotary Knobs + Brew Lever Paddle
  const knobParts: THREE.BufferGeometry[] = [];
  for (const kx of [-0.105, 0.105]) {
    const k = new THREE.CylinderGeometry(0.017, 0.019, 0.022, 16);
    k.rotateX(Math.PI / 2);
    k.translate(kx, 0.325, 0.132);
    knobParts.push(k);
  }
  const mergedKnobs = trackGeo(mergeGeometries(knobParts, false)!);
  knobParts.forEach((p) => p.dispose());
  housingGroup.add(new THREE.Mesh(mergedKnobs, walnutMat));

  const brewPaddlePivot = new THREE.Group();
  brewPaddlePivot.position.set(0, isCopper ? 0.38 : 0.285, 0.078);
  housingGroup.add(brewPaddlePivot);
  const paddleStem = new THREE.CylinderGeometry(0.004, 0.004, isCopper ? 0.14 : 0.055, 10);
  paddleStem.rotateX(Math.PI / 2.6);
  paddleStem.translate(0, isCopper ? 0.04 : 0, isCopper ? 0.05 : 0.032);
  brewPaddlePivot.add(new THREE.Mesh(trackGeo(paddleStem), chromeMat));
  const paddleBall = new THREE.SphereGeometry(0.014, 14, 12);
  paddleBall.translate(0, isCopper ? 0.075 : -0.01, isCopper ? 0.095 : 0.058);
  brewPaddlePivot.add(new THREE.Mesh(trackGeo(paddleBall), walnutMat));

  // Tier 4: Removable 58mm Portafilter with Hollow Filter Basket & Dual Spouts
  const portafilterGroup = new THREE.Group();
  portafilterGroup.position.set(0, 0.204, 0.078);
  root.add(portafilterGroup);

  // Hollow filter basket via LatheGeometry
  const basketPts = [
    new THREE.Vector2(0.0, -0.018),
    new THREE.Vector2(0.028, -0.018),
    new THREE.Vector2(0.032, 0.006),
    new THREE.Vector2(0.036, 0.008),
    new THREE.Vector2(0.036, 0.011),
    new THREE.Vector2(0.029, 0.011),
    new THREE.Vector2(0.026, -0.014),
    new THREE.Vector2(0.0, -0.014),
  ];
  const basketGeo = trackGeo(new THREE.LatheGeometry(basketPts, 24));
  const spoutL = new THREE.CylinderGeometry(0.0045, 0.0038, 0.022, 10);
  spoutL.rotateZ(0.32);
  spoutL.translate(-0.014, -0.026, 0);
  const spoutR = new THREE.CylinderGeometry(0.0045, 0.0038, 0.022, 10);
  spoutR.rotateZ(-0.32);
  spoutR.translate(0.014, -0.026, 0);
  const pfNeck = new THREE.CylinderGeometry(0.008, 0.008, 0.035, 12);
  pfNeck.rotateX(Math.PI / 2);
  pfNeck.translate(0, -0.003, 0.048);
  const mergedPfMetal = trackGeo(
    mergeGeometries([basketGeo, spoutL, spoutR, pfNeck], false),
  );
  spoutL.dispose();
  spoutR.dispose();
  pfNeck.dispose();
  portafilterGroup.add(new THREE.Mesh(mergedPfMetal, chromeMat));

  const pfHandleGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.014, 0.115, 16));
  pfHandleGeo.rotateX(Math.PI / 2);
  pfHandleGeo.translate(0, -0.003, 0.12);
  portafilterGroup.add(new THREE.Mesh(pfHandleGeo, walnutMat));

  // Espresso coffee puck inside basket (visible when unlocked!)
  const puckGeo = trackGeo(new THREE.CylinderGeometry(0.027, 0.025, 0.008, 20));
  puckGeo.translate(0, 0.002, 0);
  portafilterGroup.add(new THREE.Mesh(puckGeo, cremaMat));

  // Ceramic Espresso Demitasse Cup on Drip Tray + Crema Fill Disc
  const cupPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.022, 0),
    new THREE.Vector2(0.032, 0.052),
    new THREE.Vector2(0.028, 0.052),
    new THREE.Vector2(0.019, 0.005),
    new THREE.Vector2(0, 0.005),
  ];
  const cupGeo = trackGeo(new THREE.LatheGeometry(cupPts, 24));
  const cupMesh = new THREE.Mesh(cupGeo, ceramicCupMat);
  cupMesh.position.set(0, 0.098, 0.078);
  dripTrayGroup.add(cupMesh);

  const cremaFillMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.025, 0.02, 0.006, 20)),
    cremaMat,
  );
  cremaFillMesh.position.set(0, 0.118, 0.078);
  dripTrayGroup.add(cremaFillMesh);

  // Dual Golden Espresso Extraction Streams (mounted only while actively brewing)
  const streamL = new THREE.CylinderGeometry(0.0022, 0.0018, 0.052, 8);
  streamL.translate(-0.016, 0.15, 0.078);
  const streamR = new THREE.CylinderGeometry(0.0022, 0.0018, 0.052, 8);
  streamR.translate(0.016, 0.15, 0.078);
  const mergedStreams = trackGeo(mergeGeometries([streamL, streamR], false)!);
  streamL.dispose();
  streamR.dispose();
  const espressoStreamsMesh = new THREE.Mesh(mergedStreams, cremaMat);

  // Steam Microfoam Plume Cone (mounted only while steaming)
  const steamConeGeo = trackGeo(new THREE.ConeGeometry(0.026, 0.085, 14));
  steamConeGeo.rotateX(Math.PI);
  steamConeGeo.translate(-0.112, 0.105, 0.122);
  const steamPlumeMesh = new THREE.Mesh(steamConeGeo, steamPlumeMat);

  const syncVisuals = (explodeM: number, elapsed: number) => {
    const activeBrew = state.brewing && state.portafilterLocked;
    setMounted(root, espressoStreamsMesh, activeBrew);
    setMounted(root, steamPlumeMesh, state.steaming);

    // Gauge needle: 0 bar = +125 deg, 12 bar = -125 deg (Z rotation)
    const barFrac = THREE.MathUtils.clamp(state.brewBar / 12, 0, 1);
    needlePivot.rotation.z = THREE.MathUtils.degToRad(125 - barFrac * 250);

    // Brew paddle angle
    brewPaddlePivot.rotation.y = activeBrew ? 0.42 : -0.35;

    // Portafilter lock / unlock drop
    if (state.portafilterLocked) {
      portafilterGroup.rotation.y = 0;
      portafilterGroup.position.set(0, 0.204 - explodeM * 0.15, 0.078 + explodeM * 0.28);
    } else {
      portafilterGroup.rotation.y = -0.65;
      portafilterGroup.position.set(-0.025, 0.172 - explodeM * 0.15, 0.105 + explodeM * 0.28);
    }

    // Cup crema fill height
    cremaFillMesh.position.y = 0.106 + state.cupFill01 * 0.036;
    const fillScale = 0.76 + state.cupFill01 * 0.28;
    cremaFillMesh.scale.set(fillScale, 1, fillScale);

    if (state.steaming) {
      const pulse = 1 + Math.sin(elapsed * 18) * 0.1;
      steamPlumeMesh.scale.set(pulse, 1, pulse);
    }

    // Explode internal boilers & drip tray
    housingGroup.position.set(0, explodeM * 0.35, 0);
    internalGroup.position.set(0, explodeM * 0.14, -explodeM * 0.08);
    dripTrayGroup.position.set(0, 0, explodeM * 0.22);
  };

  syncVisuals(0, 0);
  groundGroupToZero(root);

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'portafilter_handle_grip',
      role: 'hand_grip_r',
      label: '58mm Walnut Portafilter Handle',
      position: [0, 0.2, 0.2],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'steam_valve_knob',
      role: 'hand_grip_l',
      label: 'Rotary Microfoam Steam Knob',
      position: [-0.105, 0.325, 0.14],
      rotationEuler: [0, 0, 0],
    },
  ];

  const partSockets: PartSocket[] = [
    {
      id: 'espresso_counter_base',
      socketId: 'countertop_pad',
      role: 'plug',
      label: 'Espresso Vibration-Damped Rubber Feet',
      protocol: 'Kitchen Countertop Pad',
      position: [0, 0, 0],
      axis: [0, -1, 0],
      rotationEuler: [Math.PI / 2, 0, 0],
    },
  ];

  const getOverlayState = (): VehicleControlOverlaySnapshot => {
    const activeBrew = state.brewing && state.portafilterLocked;
    return {
      kind: 'vehicle_control',
      panelTitle: 'Barista Espresso Lab',
      controlName:
        archetype === 2
          ? 'Copper Spring-Lever Group'
          : archetype === 1
            ? 'Obsidian Dual-Boiler PID'
            : 'E61 Dual-Boiler 9-Bar',
      controlCategory: `${state.boilerTempC.toFixed(1)}°C PID`,
      activeReadout: !state.portafilterLocked
        ? 'PORTAFILTER UNLOCKED'
        : activeBrew
          ? `${state.brewBar.toFixed(1)} BAR · ${state.shotTimerSec.toFixed(1)}s`
          : state.steaming
            ? `STEAM ${state.steamBar.toFixed(2)} BAR`
            : `READY · ${state.steamBar.toFixed(2)} BAR`,
      statusLine: `Cup ${Math.round(state.cupFill01 * 36)} ml · Shots pulled: ${state.shotsPulled}`,
      ledActive: activeBrew || state.steaming,
      ledColorHex: activeBrew ? '#10b981' : state.steaming ? '#38bdf8' : '#f59e0b',
      actions: [
        {
          id: 'pull_shot',
          label: activeBrew && !state.preInfuse ? 'Stop Shot' : 'Pull 9-Bar Shot',
          active: activeBrew && !state.preInfuse,
          accent: 'emerald',
        },
        {
          id: 'pre_infuse',
          label: '3-Bar Bloom',
          active: activeBrew && state.preInfuse,
          accent: 'amber',
        },
        {
          id: 'steam_purge',
          label: state.steaming ? 'Steam ON' : 'Purge Steam',
          active: state.steaming,
          accent: 'sky',
        },
        {
          id: 'toggle_pf',
          label: state.portafilterLocked ? 'Unlock 58mm' : 'Lock 58mm',
          active: !state.portafilterLocked,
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
        if (action === 'ctrl_pull_shot') {
          state = {
            ...state,
            portafilterLocked: true,
            brewing: !(state.brewing && !state.preInfuse),
            preInfuse: false,
          };
          syncVisuals(0, 0);
          return { toast: state.brewing ? '9.2-bar rotary/Ulka extraction active' : 'Brew valve closed (3-way solenoid vented)' };
        }
        if (action === 'ctrl_pre_infuse') {
          state = {
            ...state,
            portafilterLocked: true,
            brewing: true,
            preInfuse: !state.preInfuse,
          };
          syncVisuals(0, 0);
          return { toast: state.preInfuse ? '3.2-bar gentle puck pre-infusion bloom' : 'Full 9.2-bar extraction pressure' };
        }
        if (action === 'ctrl_steam_purge') {
          state = { ...state, steaming: !state.steaming };
          syncVisuals(0, 0);
          return { toast: state.steaming ? 'Dry microfoam steam wand purging (1.3 bar)' : 'Steam needle valve closed' };
        }
        if (action === 'ctrl_toggle_pf') {
          const nextLocked = !state.portafilterLocked;
          state = {
            ...state,
            portafilterLocked: nextLocked,
            brewing: nextLocked ? state.brewing : false,
          };
          syncVisuals(0, 0);
          return { toast: nextLocked ? '58mm portafilter locked to E61 group gasket' : '58mm portafilter unlocked for puck knock-out' };
        }
      },
    },
    update: (dt: number, elapsed: number, explodeM: number) => {
      state = stepEspressoSim(state, dt);
      syncVisuals(explodeM, elapsed);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ============================================================================
// 2. SMART FRONT-LOAD WASHER-DRYER (`hk_washer_dryer_v1`)
// ============================================================================
export function buildWasherDryerAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2)) as 0 | 1 | 2;
  const spinInit = Math.round(THREE.MathUtils.clamp(g.spinMode ?? 1, 0, 2));
  let state = createInitialWasherState(archetype, spinInit);

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const isGraphite = archetype === 1;
  const isClinic = archetype === 2;

  const cabinetMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(
        recipe.materialParams.baseColor ||
          (isGraphite ? '#323946' : isClinic ? '#cbd5e1' : '#f1f5f9'),
      ),
      roughness: isClinic ? 0.24 : 0.28,
      metalness: isClinic ? 0.82 : isGraphite ? 0.55 : 0.12,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
    }),
  );
  const stainlessDrumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cfd8e3',
      roughness: 0.2,
      metalness: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#181e29',
      roughness: 0.48,
      metalness: 0.28,
    }),
  );
  const gasketRubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#3f4856',
      roughness: 0.85,
      metalness: 0.04,
    }),
  );
  const glassBowlMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.06,
      metalness: 0.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.32 : 0.36,
      transmission: isSoftwareGl ? 0 : 0.78,
      ior: 1.5,
      thickness: 0.015,
      depthWrite: false,
    }),
  );
  const fabricLoadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#0ea5e9'),
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  const copperMotorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b86236',
      roughness: 0.32,
      metalness: 0.84,
    }),
  );

  const root = new THREE.Group();
  root.name = 'hk_washer_dryer_root';

  // Standard 600mm × 850mm × 620mm cabinet
  const W = 0.6;
  const H = 0.85;
  const D = 0.62;
  const drumCenterY = 0.415;
  const portholeR = 0.175;

  // Tier 1: Base Frame, Leveling Feet, Side/Rear Walls & Top Worktop
  const shellGroup = new THREE.Group();
  root.add(shellGroup);

  const cabinetShellParts: THREE.BufferGeometry[] = [];
  const leftWall = new THREE.BoxGeometry(0.026, H - 0.04, D - 0.03);
  leftWall.translate(-W / 2 + 0.013, H / 2, -0.01);
  cabinetShellParts.push(leftWall);
  const rightWall = new THREE.BoxGeometry(0.026, H - 0.04, D - 0.03);
  rightWall.translate(W / 2 - 0.013, H / 2, -0.01);
  cabinetShellParts.push(rightWall);
  const rearWall = new THREE.BoxGeometry(W - 0.052, H - 0.04, 0.024);
  rearWall.translate(0, H / 2, -D / 2 + 0.012);
  cabinetShellParts.push(rearWall);
  const bottomFloor = new THREE.BoxGeometry(W - 0.02, 0.028, D - 0.02);
  bottomFloor.translate(0, 0.028, 0);
  cabinetShellParts.push(bottomFloor);

  // TRUE APERTURE Front Faceplate: CCW outer rectangle with CW circular porthole, CW drawer bay & CW filter hatch!
  const frontShape = makeCcwRectShape(W / 2, (H - 0.06) / 2, 0.012);
  const frontMidY = 0.02 + (H - 0.06) / 2;
  addCwCircleHole(frontShape, 0, drumCenterY - frontMidY, portholeR, 36);
  // Top-left detergent drawer cutout
  addCwRectHole(frontShape, -0.185, 0.755 - frontMidY, 0.088, 0.036);
  // Bottom-right coin/lint pump filter cutout
  addCwRectHole(frontShape, 0.205, 0.095 - frontMidY, 0.055, 0.042);

  const frontFaceGeo = new THREE.ExtrudeGeometry(frontShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 2,
  });
  frontFaceGeo.translate(0, frontMidY, D / 2 - 0.026);
  cabinetShellParts.push(frontFaceGeo);

  const mergedCabinet = trackGeo(
    mergeGeometries(cabinetShellParts, false),
  );
  cabinetShellParts.forEach((p) => p.dispose());
  shellGroup.add(new THREE.Mesh(mergedCabinet, cabinetMat));

  // Top removable worktop lid (lifts on `explodeM`)
  const topLidGroup = new THREE.Group();
  root.add(topLidGroup);
  const topLidGeo = trackGeo(makeChamferedBoxGeo(W + 0.006, 0.034, D + 0.008, 0.008));
  topLidGeo.translate(0, H - 0.015, 0);
  topLidGroup.add(new THREE.Mesh(topLidGeo, cabinetMat));

  // Feet, Rubber Bellows Door Gasket, Rotary Program Jog-Dial & OLED Console Panel
  const darkParts: THREE.BufferGeometry[] = [];
  for (const fx of [-0.25, 0.25]) {
    for (const fz of [-0.25, 0.25]) {
      const ft = new THREE.CylinderGeometry(0.022, 0.024, 0.016, 14);
      ft.translate(fx, 0.008, fz);
      darkParts.push(ft);
    }
  }
  const oledPanel = makeChamferedBoxGeo(0.22, 0.068, 0.012, 0.004);
  oledPanel.translate(0.155, 0.755, D / 2 + 0.002);
  darkParts.push(oledPanel);
  const jogDial = new THREE.CylinderGeometry(0.026, 0.028, 0.018, 24);
  jogDial.rotateX(Math.PI / 2);
  jogDial.translate(0, 0.755, D / 2 + 0.008);
  darkParts.push(jogDial);
  const mergedDark = trackGeo(mergeGeometries(darkParts, false));
  darkParts.forEach((p) => p.dispose());
  shellGroup.add(new THREE.Mesh(mergedDark, darkTrimMat));

  // Rubber door seal bellows collar
  const gasketGeo = trackGeo(new THREE.TorusGeometry(portholeR - 0.006, 0.016, 14, 36));
  const gasketMesh = new THREE.Mesh(gasketGeo, gasketRubberMat);
  gasketMesh.position.set(0, drumCenterY, D / 2 - 0.022);
  shellGroup.add(gasketMesh);

  // Tier 2: Internal Outer Tub, Direct-Drive BLDC Pancake Stator & Suspension Dampers (revealed on `explodeM`)
  const internalTubGroup = new THREE.Group();
  root.add(internalTubGroup);

  const outerTubGeo = trackGeo(new THREE.CylinderGeometry(0.235, 0.235, 0.36, 28, 1, true));
  outerTubGeo.rotateX(Math.PI / 2);
  outerTubGeo.translate(0, drumCenterY, -0.02);
  internalTubGroup.add(new THREE.Mesh(outerTubGeo, gasketRubberMat));

  const statorGeo = trackGeo(new THREE.CylinderGeometry(0.135, 0.135, 0.036, 24));
  statorGeo.rotateX(Math.PI / 2);
  statorGeo.translate(0, drumCenterY, -0.225);
  internalTubGroup.add(new THREE.Mesh(statorGeo, copperMotorMat));

  // Tier 3: Rotating Hollow Stainless Honeycomb Wash Drum + 3 Asymmetric Lifter Paddles + Fabric Load
  const drumPivot = new THREE.Group();
  drumPivot.position.set(0, drumCenterY, -0.015);
  root.add(drumPivot);

  const drumR = 0.205;
  const drumDepth = 0.33;
  const drumParts: THREE.BufferGeometry[] = [];
  const drumWall = new THREE.CylinderGeometry(drumR, drumR, drumDepth, 32, 1, true);
  drumWall.rotateX(Math.PI / 2);
  drumParts.push(drumWall);
  const drumBack = new THREE.CircleGeometry(drumR, 32);
  drumBack.translate(0, 0, -drumDepth / 2);
  drumParts.push(drumBack);
  // 3 asymmetric tumble lifter paddles spaced 120° apart inside drum
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const paddle = new THREE.BoxGeometry(0.032, 0.044, drumDepth * 0.84);
    paddle.translate(0, -drumR + 0.022, 0);
    paddle.rotateZ(a);
    drumParts.push(paddle);
  }
  const mergedDrum = trackGeo(mergeGeometries(drumParts, false));
  drumParts.forEach((p) => p.dispose());
  drumPivot.add(new THREE.Mesh(mergedDrum, stainlessDrumMat));

  // Folded laundry load tumbling inside the drum!
  const laundryParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const blob = new THREE.DodecahedronGeometry(0.068 - i * 0.008, 1);
    blob.scale(1.25, 0.65, 1.15);
    blob.translate((i - 1) * 0.065, -0.105 + (i % 2) * 0.024, (i - 1) * 0.035);
    laundryParts.push(blob);
  }
  const mergedLaundry = trackGeo(mergeGeometries(laundryParts, false));
  laundryParts.forEach((p) => p.dispose());
  drumPivot.add(new THREE.Mesh(mergedLaundry, fabricLoadMat));

  // Tier 4: Pull-Out 3-Compartment Detergent Drawer (`shape.holes`) & Bottom Pump Lint Trap Door
  const drawerGroup = new THREE.Group();
  drawerGroup.position.set(-0.185, 0.755, D / 2 - 0.06);
  root.add(drawerGroup);

  const drawerFace = makeChamferedBoxGeo(0.182, 0.076, 0.018, 0.004);
  drawerFace.translate(0, 0, 0.066);
  const trayShape = makeCcwRectShape(0.082, 0.065, 0.005);
  addCwRectHole(trayShape, -0.048, 0, 0.024, 0.052);
  addCwRectHole(trayShape, 0.004, 0, 0.02, 0.052);
  addCwRectHole(trayShape, 0.052, 0, 0.022, 0.052);
  const drawerTray = new THREE.ExtrudeGeometry(trayShape, { depth: 0.048, bevelEnabled: false });
  drawerTray.rotateX(-Math.PI / 2);
  drawerTray.translate(0, -0.026, 0);
  const mergedDrawer = trackGeo(
    mergeGeometries([drawerFace, drawerTray], false),
  );
  drawerFace.dispose();
  drawerTray.dispose();
  drawerGroup.add(new THREE.Mesh(mergedDrawer, cabinetMat));

  // Bottom-right emergency pump & coin/lint filter hatch + removable filter plug
  const filterGroup = new THREE.Group();
  filterGroup.position.set(0.205, 0.053, D / 2 + 0.002);
  root.add(filterGroup);
  const hatchGeo = trackGeo(makeChamferedBoxGeo(0.114, 0.086, 0.012, 0.003));
  hatchGeo.translate(0, 0.042, 0);
  filterGroup.add(new THREE.Mesh(hatchGeo, cabinetMat));
  const plugKnobGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.045, 16));
  plugKnobGeo.rotateX(Math.PI / 2);
  plugKnobGeo.translate(0.205, 0.095, D / 2 - 0.025);
  shellGroup.add(new THREE.Mesh(plugKnobGeo, darkTrimMat));

  // Tier 5: Hinged Tempered Glass Porthole Door (pivots at left hinge `x = -0.195`)
  const doorHingePivot = new THREE.Group();
  doorHingePivot.position.set(-0.195, drumCenterY, D / 2 + 0.004);
  root.add(doorHingePivot);

  const doorBezelShape = new THREE.Shape();
  doorBezelShape.absarc(0.195, 0, 0.215, 0, Math.PI * 2, false);
  addCwCircleHole(doorBezelShape, 0.195, 0, 0.162, 36);
  const doorBezelGeo = trackGeo(
    new THREE.ExtrudeGeometry(doorBezelShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelSize: 0.004,
      bevelThickness: 0.004,
      bevelSegments: 2,
    }),
  );
  doorHingePivot.add(new THREE.Mesh(doorBezelGeo, darkTrimMat));

  // Inward-projecting convex glass porthole bowl (`LatheGeometry`)
  const bowlPts = [
    new THREE.Vector2(0, -0.055),
    new THREE.Vector2(0.09, -0.052),
    new THREE.Vector2(0.145, -0.022),
    new THREE.Vector2(0.166, 0.008),
  ];
  const bowlGeo = trackGeo(new THREE.LatheGeometry(bowlPts, 28));
  bowlGeo.rotateX(Math.PI / 2);
  bowlGeo.translate(0.195, 0, 0.004);
  const bowlMesh = new THREE.Mesh(bowlGeo, glassBowlMat);
  bowlMesh.renderOrder = 2;
  doorHingePivot.add(bowlMesh);

  const syncVisuals = (explodeM: number) => {
    drumPivot.rotation.z = state.drumAngleRad;
    doorHingePivot.rotation.y = -state.doorOpen01 * 2.05;
    drawerGroup.position.z = D / 2 - 0.06 + state.drawerOut01 * 0.13 + explodeM * 0.22;
    filterGroup.rotation.x = state.filterOpen01 * 1.45;

    topLidGroup.position.y = explodeM * 0.34;
    internalTubGroup.position.z = -explodeM * 0.3;
    drumPivot.position.z = -0.015 - explodeM * 0.14;
    doorHingePivot.position.z = D / 2 + 0.004 + explodeM * 0.26;
  };

  syncVisuals(0);
  groundGroupToZero(root);

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'porthole_door_latch',
      role: 'hand_grip_r',
      label: 'Porthole Door Handle Latch',
      position: [0.195, drumCenterY, D / 2 + 0.03],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'detergent_drawer_pull',
      role: 'hand_grip_l',
      label: '3-Compartment Detergent Dispenser',
      position: [-0.185, 0.755, D / 2 + 0.02],
      rotationEuler: [0, 0, 0],
    },
  ];

  const partSockets: PartSocket[] = [
    {
      id: 'washer_top_folding_pad',
      socketId: 'laundry_top_worktop',
      role: 'receptacle',
      label: '600mm Laundry Folding & Basket Worktop',
      protocol: 'Standard 600mm Laundry Appliance Stack / Top Pad',
      position: [0, H, 0],
      axis: [0, 1, 0],
      rotationEuler: [-Math.PI / 2, 0, 0],
    },
  ];

  const getOverlayState = (): VehicleControlOverlaySnapshot => ({
    kind: 'vehicle_control',
    panelTitle: 'Smart Laundry Drum',
    controlName:
      archetype === 2
        ? 'Clinic 75°C Ozone Washer'
        : archetype === 1
          ? 'Heat-Pump Washer-Dryer'
          : '60°C Sanitize Front-Loader',
    controlCategory: `${state.waterTempC}°C · BLDC`,
    activeReadout: state.doorOpen
      ? 'DOOR OPEN · DRUM SAFE'
      : state.mode === 'high_spin'
        ? `HIGH SPIN · ${state.drumRpm} RPM`
        : state.mode === 'tumble_wash'
          ? `TUMBLE WASH · ${state.drumRpm} RPM`
          : 'CYCLE PAUSED · UNLOCKED',
    statusLine: `Door ${state.mode !== 'stopped' ? 'Interlocked' : state.doorOpen ? 'Open 118°' : 'Unlocked'} · Drawer ${state.drawerOpen ? 'Out' : 'In'} · Lint Trap ${state.filterOpen ? 'Open' : 'Sealed'}`,
    ledActive: state.mode !== 'stopped',
    ledColorHex: state.mode === 'high_spin' ? '#38bdf8' : state.mode === 'tumble_wash' ? '#10b981' : '#f59e0b',
    actions: [
      {
        id: 'tumble_wash',
        label: state.mode === 'tumble_wash' ? 'Stop Wash' : 'Tumble 48 RPM',
        active: state.mode === 'tumble_wash',
        accent: 'emerald',
      },
      {
        id: 'high_spin',
        label: state.mode === 'high_spin' ? 'Stop Spin' : 'Spin 1200 RPM',
        active: state.mode === 'high_spin',
        accent: 'sky',
      },
      {
        id: 'toggle_door',
        label: state.doorOpen ? 'Close Door' : 'Open Porthole',
        active: state.doorOpen,
        accent: 'amber',
      },
      {
        id: 'service_access',
        label: state.drawerOpen ? 'Close Drawer' : 'Soap & Filter',
        active: state.drawerOpen || state.filterOpen,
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
        if (action === 'ctrl_tumble_wash') {
          const nextMode = state.mode === 'tumble_wash' ? 'stopped' : 'tumble_wash';
          state = { ...state, mode: nextMode, doorOpen: false };
          syncVisuals(0);
          return { toast: nextMode === 'tumble_wash' ? 'Bidirectional 48 RPM wash tumble engaged (door locked)' : 'Drum stopped & PTC door lock released' };
        }
        if (action === 'ctrl_high_spin') {
          const nextMode = state.mode === 'high_spin' ? 'stopped' : 'high_spin';
          state = { ...state, mode: nextMode, doorOpen: false };
          syncVisuals(0);
          return { toast: nextMode === 'high_spin' ? '1,200 RPM centrifugal extraction active (door locked)' : 'High-speed spin decelerated & unlocked' };
        }
        if (action === 'ctrl_toggle_door') {
          if (state.mode !== 'stopped') {
            state = { ...state, mode: 'stopped', doorOpen: true };
            syncVisuals(0);
            return { toast: 'Safety interlock: stopped drum first, then opened tempered glass porthole' };
          }
          state = { ...state, doorOpen: !state.doorOpen };
          syncVisuals(0);
          return { toast: state.doorOpen ? 'Porthole door swung open to air-dry rubber gasket' : 'Porthole door latched' };
        }
        if (action === 'ctrl_service_access') {
          const nextOpen = !state.drawerOpen;
          state = { ...state, drawerOpen: nextOpen, filterOpen: nextOpen };
          syncVisuals(0);
          return { toast: nextOpen ? 'Opened 3-compartment detergent drawer & bottom coin/lint trap' : 'Closed detergent drawer & pump filter hatch' };
        }
      },
    },
    update: (dt: number, elapsed: number, explodeM: number) => {
      state = stepWasherDryerSim(state, dt, elapsed);
      syncVisuals(explodeM);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ============================================================================
// 3. TABLETOP BATTLEMENT DICE TOWER & D20 VAULT (`arch_dice_tower_vault_v1`)
// ============================================================================
export function buildDiceTowerVaultAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const g = recipe.geometryParams;
  const archetype = Math.round(THREE.MathUtils.clamp(g.archetype ?? 0, 0, 2)) as 0 | 1 | 2;
  const seed = recipe.seed || 9601;
  let state = createInitialDiceTowerState(archetype, seed);
  if ((g.baffleCutaway ?? 0) >= 0.5) {
    state = { ...state, baffleCutaway: true };
  }

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    disposables.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    disposables.push(mat);
    return mat;
  };

  const isBasalt = archetype === 1;
  const isCrystal = archetype === 2;

  const towerMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(
        recipe.materialParams.baseColor ||
          (isBasalt ? '#1f2430' : isCrystal ? '#7dd3fc' : '#5e3a22'),
      ),
      roughness: isBasalt ? 0.72 : isCrystal ? 0.14 : 0.46,
      metalness: isBasalt ? 0.12 : 0.04,
      clearcoat: isCrystal ? 0.85 : 0.25,
      transparent: isCrystal,
      opacity: isCrystal ? (isSoftwareGl ? 0.52 : 0.62) : 1,
    }),
  );
  const velvetMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(
        recipe.materialParams.accentColor ||
          (isBasalt ? '#065f46' : isCrystal ? '#1e3a8a' : '#881337'),
      ),
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.9,
      sheenRoughness: 0.65,
    }),
  );
  const brassInlayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d9a441',
      roughness: 0.24,
      metalness: 0.9,
      emissive: new THREE.Color('#d9a441'),
      emissiveIntensity: 0.08,
    }),
  );
  const dieBodyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isBasalt ? '#fbbf24' : '#e11d48',
      roughness: 0.18,
      metalness: 0.28,
      clearcoat: 0.85,
      emissive: new THREE.Color('#f59e0b'),
      emissiveIntensity: 0.12,
    }),
  );

  const root = new THREE.Group();
  root.name = 'arch_dice_tower_vault_root';

  // Tower sits at z = -0.065 (width 0.116m, depth 0.096m, height 0.255m)
  // Rolling tray extends forward to z = +0.145 (pivoting at z = -0.015 so it can fold upright!)
  const towerZ = -0.065;
  const towerHalfW = 0.058;
  const towerHalfD = 0.048;
  const towerH = 0.238;

  const towerBodyGroup = new THREE.Group();
  root.add(towerBodyGroup);

  // Rear wall + Left/Right pierced lancet-window side walls + Crown Battlements
  const towerParts: THREE.BufferGeometry[] = [];
  const rearWall = new THREE.BoxGeometry(towerHalfW * 2, towerH, 0.012);
  rearWall.translate(0, towerH / 2 + 0.008, towerZ - towerHalfD + 0.006);
  towerParts.push(rearWall);

  // Side walls with true gothic lancet inspection windows (`shape.holes`)
  for (const sx of [-1, 1]) {
    const sideShape = makeCcwRectShape(towerHalfD, towerH / 2, 0.002);
    addCwArchHole(sideShape, 0, -0.015, 0.012, 0.032);
    addCwArchHole(sideShape, 0, 0.052, 0.012, 0.088);
    const sideGeo = new THREE.ExtrudeGeometry(sideShape, { depth: 0.012, bevelEnabled: false });
    sideGeo.rotateY(-Math.PI / 2);
    sideGeo.translate(
      sx * (towerHalfW - 0.006) + 0.006,
      towerH / 2 + 0.008,
      towerZ,
    );
    towerParts.push(sideGeo);
  }

  // Crown crenelated battlements around top funnel throat (`CCW` outer, `CW` funnel hole!)
  const crownShape = makeCcwRectShape(towerHalfW + 0.008, towerHalfD + 0.008, 0.004);
  addCwRectHole(crownShape, 0, 0, towerHalfW - 0.014, towerHalfD - 0.014);
  const crownRim = new THREE.ExtrudeGeometry(crownShape, { depth: 0.018, bevelEnabled: false });
  crownRim.rotateX(-Math.PI / 2);
  crownRim.translate(0, towerH + 0.008, towerZ);
  towerParts.push(crownRim);

  // Merlons (crenelations) around crown
  for (const mx of [-0.048, 0, 0.048]) {
    for (const mz of [-0.042, 0.042]) {
      const merlon = new THREE.BoxGeometry(0.022, 0.016, 0.014);
      merlon.translate(mx, towerH + 0.032, towerZ + mz);
      towerParts.push(merlon);
    }
  }

  const mergedTower = trackGeo(mergeGeometries(towerParts, false));
  towerParts.forEach((p) => p.dispose());
  towerBodyGroup.add(new THREE.Mesh(mergedTower, towerMat));

  // Removable Front Archway Wall (`CCW` outer wall + `CW` gothic exit archway!)
  // Slides forward on `explodeM` or detaches when `baffleCutaway` is toggled!
  const frontWallGroup = new THREE.Group();
  root.add(frontWallGroup);
  const frontArchShape = makeCcwRectShape(towerHalfW, towerH / 2, 0.002);
  addCwArchHole(frontArchShape, 0, -towerH / 2, 0.032, -towerH / 2 + 0.042);
  const frontArchGeo = trackGeo(
    new THREE.ExtrudeGeometry(frontArchShape, { depth: 0.012, bevelEnabled: false }),
  );
  frontArchGeo.translate(0, towerH / 2 + 0.008, towerZ + towerHalfD - 0.012);
  frontWallGroup.add(new THREE.Mesh(frontArchGeo, towerMat));

  // 3 Internal Alternating 32° Randomization Baffles + Exit Ramp (Brass-edged!)
  const bafflesGroup = new THREE.Group();
  root.add(bafflesGroup);
  const baffleParts: THREE.BufferGeometry[] = [];
  const b1 = new THREE.BoxGeometry(0.072, 0.007, 0.068);
  b1.rotateZ(-0.54);
  b1.translate(-0.014, 0.19, towerZ);
  baffleParts.push(b1);

  const b2 = new THREE.BoxGeometry(0.072, 0.007, 0.068);
  b2.rotateZ(0.54);
  b2.translate(0.014, 0.132, towerZ);
  baffleParts.push(b2);

  const b3Exit = new THREE.BoxGeometry(0.088, 0.008, 0.088);
  b3Exit.rotateX(0.52);
  b3Exit.translate(0, 0.048, towerZ + 0.008);
  baffleParts.push(b3Exit);

  const mergedBaffles = trackGeo(mergeGeometries(baffleParts, false));
  baffleParts.forEach((p) => p.dispose());
  bafflesGroup.add(new THREE.Mesh(mergedBaffles, brassInlayMat));

  // Fixed Tower Plinth Base + Side Polyhedral Dice Vault Ledge
  const plinthGeo = trackGeo(makeChamferedBoxGeo(0.168, 0.016, 0.112, 0.004));
  plinthGeo.translate(0, 0.008, towerZ);
  towerBodyGroup.add(new THREE.Mesh(plinthGeo, towerMat));

  // Companion polyhedral dice (`d4, d6, d8, d12`) parked along the side brass vault rail
  const vaultDiceParts: THREE.BufferGeometry[] = [];
  const d4 = new THREE.TetrahedronGeometry(0.011, 0);
  d4.translate(0.072, 0.024, towerZ - 0.03);
  vaultDiceParts.push(d4);
  const d6 = new THREE.BoxGeometry(0.015, 0.015, 0.015);
  d6.translate(0.072, 0.024, towerZ - 0.008);
  vaultDiceParts.push(d6);
  const d8 = new THREE.OctahedronGeometry(0.011, 0);
  d8.translate(0.072, 0.025, towerZ + 0.014);
  vaultDiceParts.push(d8);
  const d12 = new THREE.DodecahedronGeometry(0.011, 0);
  d12.translate(0.072, 0.026, towerZ + 0.036);
  vaultDiceParts.push(d12);
  const mergedVaultDice = trackGeo(
    mergeGeometries(vaultDiceParts, false),
  );
  vaultDiceParts.forEach((p) => p.dispose());
  towerBodyGroup.add(new THREE.Mesh(mergedVaultDice, brassInlayMat));

  // Hinged Velvet Rolling Tray (`CCW` outer wall frame + `CW` recessed tray well via `shape.holes`)
  const trayPivot = new THREE.Group();
  trayPivot.position.set(0, 0.016, towerZ + towerHalfD + 0.002);
  root.add(trayPivot);

  const trayLen = 0.165;
  const trayW = 0.168;
  const trayWallShape = makeCcwRectShape(trayW / 2, trayLen / 2, 0.008);
  addCwRectHole(trayWallShape, 0, 0, trayW / 2 - 0.014, trayLen / 2 - 0.014);
  const trayRimGeo = new THREE.ExtrudeGeometry(trayWallShape, { depth: 0.026, bevelEnabled: false });
  trayRimGeo.rotateX(-Math.PI / 2);
  trayRimGeo.translate(0, -0.016, trayLen / 2);
  const trayBottomGeo = makeChamferedBoxGeo(trayW, 0.008, trayLen, 0.003);
  trayBottomGeo.translate(0, -0.012, trayLen / 2);
  const mergedTrayWood = trackGeo(
    mergeGeometries([trayRimGeo, trayBottomGeo], false),
  );
  trayRimGeo.dispose();
  trayBottomGeo.dispose();
  trayPivot.add(new THREE.Mesh(mergedTrayWood, towerMat));

  const velvetPadGeo = trackGeo(new THREE.BoxGeometry(trayW - 0.029, 0.005, trayLen - 0.029));
  velvetPadGeo.translate(0, -0.006, trayLen / 2);
  trayPivot.add(new THREE.Mesh(velvetPadGeo, velvetMat));

  // True 20-Sided Icosahedral Hero D20 Die!
  const d20Mesh = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.016, 0)),
    dieBodyMat,
  );
  root.add(d20Mesh);

  const syncVisuals = (explodeM: number) => {
    const showFrontWall = !state.baffleCutaway;
    setMounted(root, frontWallGroup, showFrontWall);
    frontWallGroup.position.set(0, 0, explodeM * 0.24);
    bafflesGroup.position.set(0, explodeM * 0.28, 0);

    // Fold tray upright (90°) when stowed for travel
    trayPivot.rotation.x = -state.trayFold01 * (Math.PI / 2);
    trayPivot.position.z = towerZ + towerHalfD + 0.002 + explodeM * 0.16;

    const traj = sampleD20Trajectory(state.rollingProgress01, state.rollCount);
    if (state.trayFold01 > 0.2) {
      // Park D20 inside top battlements throat when tray is folded
      d20Mesh.position.set(0, towerH + 0.018, towerZ);
    } else {
      d20Mesh.position.set(traj.x, traj.y, traj.z + explodeM * 0.1);
      d20Mesh.rotation.set(traj.rx, traj.ry, traj.rz);
    }

    dieBodyMat.emissiveIntensity = state.isCrit20 && state.rollingProgress01 >= 0.95 ? 0.72 : 0.1;
    brassInlayMat.emissiveIntensity = state.isCrit20 && state.rollingProgress01 >= 0.95 ? 0.45 : 0.06;
  };

  syncVisuals(0);
  groundGroupToZero(root);

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'dice_tower_carry',
      role: 'hand_grip_r',
      label: 'Battlement Tower Grasp',
      position: [0.06, 0.14, towerZ],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'd20_drop_funnel',
      role: 'hand_grip_l',
      label: 'Crown Funnel Drop Point',
      position: [0, towerH + 0.03, towerZ],
      rotationEuler: [0, 0, 0],
    },
  ];

  const partSockets: PartSocket[] = [
    {
      id: 'dice_tower_table_base',
      socketId: 'tabletop_surface',
      role: 'plug',
      label: 'Felt-Lined Tabletop Plinth',
      protocol: 'Tabletop Campaign Map Surface',
      position: [0, 0, 0],
      axis: [0, -1, 0],
      rotationEuler: [Math.PI / 2, 0, 0],
    },
  ];

  const getOverlayState = (): VehicleControlOverlaySnapshot => {
    const isRolling = state.rollingProgress01 < 0.99;
    return {
      kind: 'vehicle_control',
      panelTitle: 'Tabletop Dice Vault',
      controlName:
        archetype === 2
          ? 'Crystal Printed Tower'
          : archetype === 1
            ? 'Obsidian Arcane Reliquary'
            : 'Walnut & Brass Battlement',
      controlCategory: `Roll #${state.rollCount}`,
      activeReadout: isRolling
        ? 'TUMBLING 3 BAFFLES...'
        : state.isCrit20
          ? 'NATURAL 20 · CRITICAL!'
          : state.lastRollValue === 1
            ? 'NATURAL 1 · FUMBLE!'
            : `D20 RESULT: ${state.lastRollValue}`,
      statusLine: `3×32° Baffles ${state.baffleCutaway ? '(Cutaway)' : '(Sealed)'} · Tray ${state.trayFolded ? 'Folded Up' : 'Deployed'}`,
      ledActive: state.isCrit20 || isRolling,
      ledColorHex: state.isCrit20 ? '#fbbf24' : isRolling ? '#38bdf8' : '#10b981',
      actions: [
        {
          id: 'roll_d20',
          label: 'Roll D20!',
          active: isRolling,
          accent: 'emerald',
        },
        {
          id: 'roll_crit20',
          label: 'Roll Nat 20!',
          active: !isRolling && state.isCrit20,
          accent: 'amber',
        },
        {
          id: 'toggle_cutaway',
          label: state.baffleCutaway ? 'Seal Wall' : 'Peek Baffles',
          active: state.baffleCutaway,
          accent: 'sky',
        },
        {
          id: 'fold_tray',
          label: state.trayFolded ? 'Unfold Tray' : 'Fold Travel',
          active: state.trayFolded,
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
        if (action === 'ctrl_roll_d20') {
          state = triggerD20Roll(state, false);
          syncVisuals(0);
          return { toast: `Dropped icosahedral D20 through 3×32° baffles (Roll #${state.rollCount})` };
        }
        if (action === 'ctrl_roll_crit20') {
          state = triggerD20Roll(state, true);
          syncVisuals(0);
          return { toast: 'Natural 20! Golden critical tumble down the brass baffles!' };
        }
        if (action === 'ctrl_toggle_cutaway') {
          state = { ...state, baffleCutaway: !state.baffleCutaway };
          syncVisuals(0);
          return { toast: state.baffleCutaway ? 'Front masonry opened to inspect 3 alternating 32° baffles' : 'Front gothic archway wall restored' };
        }
        if (action === 'ctrl_fold_tray') {
          state = { ...state, trayFolded: !state.trayFolded, rollingProgress01: 1 };
          syncVisuals(0);
          return { toast: state.trayFolded ? 'Velvet tray folded upright against tower archway for travel' : 'Velvet rolling tray unfolded flat' };
        }
      },
    },
    update: (dt: number, _elapsed: number, explodeM: number) => {
      state = stepDiceTowerSim(state, dt);
      syncVisuals(explodeM);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
