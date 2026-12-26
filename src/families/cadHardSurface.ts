import * as THREE from 'three';
import { MaterialBundle } from '../materials/pbrForge';
import { ProceduralRecipe } from '../types/recipe';
import { extrudePlanarFootprint, extrudeSideProfile } from '../utils/geometryMath';
import { hash01 } from '../utils/hash';
import { FamilyGeneratorFn } from './types';

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

/**
 * Adds a true Clockwise (CW) hole path inside a Counter-Clockwise (CCW) outer shape.
 */
function createCwRectHole(cx: number, cy: number, w: number, h: number, r: number): THREE.Path {
  const p = new THREE.Path();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.4, hh * 0.4);
  // Clockwise winding so ExtrudeGeometry cuts a true recessed aperture with inner walls
  p.moveTo(cx - hw + cr, cy - hh);
  p.quadraticCurveTo(cx - hw, cy - hh, cx - hw, cy - hh + cr);
  p.lineTo(cx - hw, cy + hh - cr);
  p.quadraticCurveTo(cx - hw, cy + hh, cx - hw + cr, cy + hh);
  p.lineTo(cx + hw - cr, cy + hh);
  p.quadraticCurveTo(cx + hw, cy + hh, cx + hw, cy + hh - cr);
  p.lineTo(cx + hw, cy - hh + cr);
  p.quadraticCurveTo(cx + hw, cy - hh, cx + hw - cr, cy - hh);
  p.closePath();
  return p;
}

function createCwCircleHole(cx: number, cy: number, radius: number): THREE.Path {
  const p = new THREE.Path();
  p.absarc(cx, cy, radius, 0, Math.PI * 2, true); // clockwise = true
  return p;
}

function createGearShape(teeth: number, outerR: number, rootR: number, boreR: number): THREE.Shape {
  const shape = new THREE.Shape();
  const count = Math.max(8, Math.round(teeth));
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.66;
    const a4 = a0 + step * 0.78;
    const p0x = Math.cos(a0) * rootR;
    const p0y = Math.sin(a0) * rootR;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);
    shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();
  if (boreR > 0.005) {
    shape.holes.push(createCwCircleHole(0, 0, boreR));
  }
  return shape;
}

function createHallmarkTexture(seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181c23';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d49a3a';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.fillStyle = '#e8edf5';
  ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('∞ MERAKI FORGE', 256, 52);

  ctx.fillStyle = '#d49a3a';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(`SER. ${String(seed).padStart(5, '0')} · DET +1 CAD SPEC`, 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Family 1: Hard-Surface & Multi-Tier Construction CAD
 * - Beveled det=+1 extrusions with true CW shape.holes apertures
 * - Lathe optical lens / manifold collar
 * - Mechanical involute gear & 270° viewport drag-dial valve
 * - Internal construction sub-frame, PCB board, capacitor bank & instanced hex fasteners
 * - Debossed ∞ MERAKI hallmark plate & multi-tier explodeM (0.00m - 0.30m)
 */
export const generateCadHardSurface: FamilyGeneratorFn = (recipe, materials) => {
  const root = new THREE.Group();
  root.name = 'CAD_HardSurface_Asset';

  const g = recipe.geometryParams;
  const width = g.width ?? 0.74;
  const height = g.height ?? 0.56;
  const depth = g.depth ?? 0.44;
  const bevel = g.bevel ?? 0.022;
  const gearTeeth = Math.round(g.gearTeeth ?? 16);
  let dialAngleDeg = THREE.MathUtils.clamp(g.dialAngle ?? -25, -135, 135);
  const wallT = Math.max(0.015, recipe.constructionTiers.wallThicknessM);

  const disposables: Array<{ dispose: () => void }> = [];
  const tierRefs: Array<{ obj: THREE.Object3D; restPos: THREE.Vector3; explodeDir: THREE.Vector3 }> = [];

  const registerTier = (obj: THREE.Object3D, explodeDir: THREE.Vector3) => {
    tierRefs.push({ obj, restPos: obj.position.clone(), explodeDir });
  };

  // --- TIER 0: Base Stanchion Plinth (Planar det=+1 extrusion with mounting slots) ---
  const baseShape = createRoundedRectShape(width * 0.96, depth * 0.94, 0.045);
  const baseGeo = extrudePlanarFootprint(baseShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 3,
  });
  disposables.push(baseGeo);
  const baseMesh = new THREE.Mesh(baseGeo, materials.secondary);
  baseMesh.name = 'CAD_BasePlinth';
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  baseMesh.position.y = 0.008;
  root.add(baseMesh);
  registerTier(baseMesh, new THREE.Vector3(0, -0.55, 0));

  // Four machined rubberized corner feet
  const footGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.022, 18);
  disposables.push(footGeo);
  const footOffsets: Array<[number, number]> = [
    [-width * 0.4, -depth * 0.36],
    [width * 0.4, -depth * 0.36],
    [-width * 0.4, depth * 0.36],
    [width * 0.4, depth * 0.36],
  ];
  footOffsets.forEach(([fx, fz], idx) => {
    const foot = new THREE.Mesh(footGeo, materials.secondary);
    foot.name = `CAD_CornerFoot_${idx}`;
    foot.position.set(fx, 0.011, fz);
    foot.castShadow = true;
    root.add(foot);
    registerTier(foot, new THREE.Vector3(Math.sign(fx) * 0.2, -0.75, Math.sign(fz) * 0.2));
  });

  // --- TIER 1: Internal Construction Sub-Frame, Structural Ribs & Logic PCB ---
  const coreGroup = new THREE.Group();
  coreGroup.name = 'CAD_InternalSubFrame';
  const coreY = 0.056 + height * 0.5;
  coreGroup.position.set(0, coreY, 0);
  root.add(coreGroup);

  const ribShape = createRoundedRectShape(depth * 0.72, height * 0.76, 0.025);
  ribShape.holes.push(createCwCircleHole(0, 0, Math.min(depth, height) * 0.16));
  const ribGeo = extrudeSideProfile(ribShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  disposables.push(ribGeo);

  const ribCount = 3;
  for (let i = 0; i < ribCount; i++) {
    const frac = i / (ribCount - 1) - 0.5;
    const rib = new THREE.Mesh(ribGeo, materials.secondary);
    rib.position.set(frac * (width * 0.56), 0, 0);
    rib.castShadow = true;
    coreGroup.add(rib);
  }

  // Internal PCB & Capacitor Bank (visible through front aperture & during Explode Tiers)
  const pcbMat = new THREE.MeshStandardMaterial({
    color: 0x164438,
    roughness: 0.42,
    metalness: 0.25,
  });
  disposables.push(pcbMat);
  const pcbGeo = new THREE.BoxGeometry(width * 0.7, height * 0.64, 0.014);
  disposables.push(pcbGeo);
  const pcbMesh = new THREE.Mesh(pcbGeo, pcbMat);
  pcbMesh.name = 'CAD_InternalPCB';
  pcbMesh.position.set(0, 0, -depth * 0.04);
  coreGroup.add(pcbMesh);

  // Instanced Gold Capacitors on PCB (strictly det > 0)
  const capGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.052, 16);
  capGeo.rotateX(Math.PI / 2);
  disposables.push(capGeo);
  const capCount = 8;
  const capInst = new THREE.InstancedMesh(capGeo, materials.accent, capCount);
  disposables.push(capInst);
  capInst.name = 'CAD_CapacitorBank';
  const dummy = new THREE.Object3D();
  for (let i = 0; i < capCount; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const jx = (hash01(i * 11, recipe.seed) - 0.5) * 0.01;
    dummy.position.set(
      (col - 1.5) * (width * 0.14) + jx,
      (row - 0.5) * (height * 0.26),
      0.012,
    );
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    capInst.setMatrixAt(i, dummy.matrix);
  }
  capInst.instanceMatrix.needsUpdate = true;
  capInst.computeBoundingSphere();
  coreGroup.add(capInst);

  // Glowing internal telemetry bar behind upper recessed aperture
  const ledStripGeo = new THREE.BoxGeometry(width * 0.44, height * 0.09, 0.018);
  disposables.push(ledStripGeo);
  const ledStrip = new THREE.Mesh(ledStripGeo, materials.emissive);
  ledStrip.position.set(-width * 0.12, height * 0.2, depth * 0.06);
  coreGroup.add(ledStrip);

  // --- TIER 2: Main Outer Shell Housing (Hollow Frame with TRUE CW shape.holes) ---
  const shellShape = createRoundedRectShape(width, height, 0.048);
  shellShape.holes.push(createCwRectHole(0, 0, width - wallT * 2.2, height - wallT * 2.2, 0.028));
  const shellGeo = new THREE.ExtrudeGeometry(shellShape, {
    depth: depth - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 4,
  });
  shellGeo.translate(0, 0, -(depth - bevel * 2) * 0.5);
  shellGeo.computeVertexNormals();
  disposables.push(shellGeo);

  const shellMesh = new THREE.Mesh(shellGeo, materials.primary);
  shellMesh.name = 'CAD_MainHollowHousing';
  shellMesh.position.set(0, coreY, 0);
  shellMesh.castShadow = true;
  shellMesh.receiveShadow = true;
  root.add(shellMesh);
  registerTier(shellMesh, new THREE.Vector3(0, 0.42, 0));

  // --- TIER 3: Front Faceplate with TRUE Recessed Instrument Well & Circular Valve Bore ---
  const frontDepth = wallT * 1.1;
  const frontBevel = bevel * 0.55;
  const frontShape = createRoundedRectShape(width * 0.94, height * 0.92, 0.036);
  // True CW rectangular display bay hole on top-left
  frontShape.holes.push(createCwRectHole(-width * 0.14, height * 0.18, width * 0.44, height * 0.24, 0.018));
  // True CW circular bore for the Lathe Valve Collar on right
  const valveX = width * 0.24;
  const valveY = -height * 0.05;
  const valveRadius = Math.min(width, height) * 0.185;
  frontShape.holes.push(createCwCircleHole(valveX, valveY, valveRadius * 0.92));
  // True CW ventilation louver slots on lower-left
  for (let s = 0; s < 3; s++) {
    frontShape.holes.push(
      createCwRectHole(-width * 0.14, -height * 0.12 - s * (height * 0.095), width * 0.4, height * 0.042, 0.008),
    );
  }

  const frontGeo = new THREE.ExtrudeGeometry(frontShape, {
    depth: frontDepth,
    bevelEnabled: true,
    bevelThickness: frontBevel,
    bevelSize: frontBevel * 0.8,
    bevelSegments: 3,
  });
  frontGeo.computeVertexNormals();
  disposables.push(frontGeo);

  const frontGroup = new THREE.Group();
  frontGroup.name = 'CAD_FrontFaceplateAssembly';
  const frontZ = depth * 0.5 - frontDepth * 0.35;
  frontGroup.position.set(0, coreY, frontZ);
  root.add(frontGroup);
  registerTier(frontGroup, new THREE.Vector3(0, 0, 1.0));

  const frontMesh = new THREE.Mesh(frontGeo, materials.primary);
  frontMesh.castShadow = true;
  frontMesh.receiveShadow = true;
  frontGroup.add(frontMesh);

  // Offset surface hardware by depth + bevelThickness so bevel never buries collars or decals!
  const frontSurfaceZ = frontDepth + frontBevel;

  // Optical glass window seated inside the true rectangular aperture
  const winGeo = new THREE.BoxGeometry(width * 0.43, height * 0.23, 0.008);
  disposables.push(winGeo);
  const winMesh = new THREE.Mesh(winGeo, materials.glass);
  winMesh.name = 'CAD_ApertureOpticalGlass';
  winMesh.position.set(-width * 0.14, height * 0.18, frontDepth * 0.65);
  winMesh.renderOrder = 3;
  frontGroup.add(winMesh);

  // Lathe-turned Valve Bezel Collar mounted at frontSurfaceZ
  const lathePts = [
    new THREE.Vector2(valveRadius * 0.85, 0.0),
    new THREE.Vector2(valveRadius * 1.16, 0.0),
    new THREE.Vector2(valveRadius * 1.18, 0.018),
    new THREE.Vector2(valveRadius * 1.04, 0.036),
    new THREE.Vector2(valveRadius * 0.88, 0.036),
    new THREE.Vector2(valveRadius * 0.85, 0.01),
  ];
  const collarGeo = new THREE.LatheGeometry(lathePts, 32);
  collarGeo.rotateX(Math.PI / 2);
  collarGeo.computeVertexNormals();
  disposables.push(collarGeo);
  const collarMesh = new THREE.Mesh(collarGeo, materials.secondary);
  collarMesh.name = 'CAD_LatheValveCollar';
  collarMesh.position.set(valveX, valveY, frontSurfaceZ);
  collarMesh.castShadow = true;
  frontGroup.add(collarMesh);

  // --- INTERACTIVE 270° MECHANICAL GEAR / VALVE DIAL ---
  const dialGroup = new THREE.Group();
  dialGroup.name = 'CAD_InteractiveValveDial';
  dialGroup.position.set(valveX, valveY, frontSurfaceZ + 0.022);
  frontGroup.add(dialGroup);

  const gearShape = createGearShape(gearTeeth, valveRadius * 0.94, valveRadius * 0.78, valveRadius * 0.22);
  const gearGeo = new THREE.ExtrudeGeometry(gearShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  gearGeo.computeVertexNormals();
  disposables.push(gearGeo);
  const gearMesh = new THREE.Mesh(gearGeo, materials.accent);
  gearMesh.name = 'CAD_ValveGearWheel';
  gearMesh.castShadow = true;
  dialGroup.add(gearMesh);

  // Machined dial pointer indicator bar
  const pointerGeo = new THREE.BoxGeometry(0.014, valveRadius * 0.62, 0.016);
  disposables.push(pointerGeo);
  const pointerMesh = new THREE.Mesh(pointerGeo, materials.emissive);
  pointerMesh.position.set(0, valveRadius * 0.34, 0.034);
  dialGroup.add(pointerMesh);

  const hubGeo = new THREE.CylinderGeometry(valveRadius * 0.24, valveRadius * 0.28, 0.04, 20);
  hubGeo.rotateX(Math.PI / 2);
  disposables.push(hubGeo);
  const hubMesh = new THREE.Mesh(hubGeo, materials.secondary);
  hubMesh.position.set(0, 0, 0.022);
  dialGroup.add(hubMesh);

  dialGroup.rotation.z = -THREE.MathUtils.degToRad(dialAngleDeg);

  // Enlarged invisible hit-collider for effortless 270° viewport drag-dialing & scroll fine-tuning
  const hitGeo = new THREE.CylinderGeometry(valveRadius * 1.45, valveRadius * 1.45, 0.09, 16);
  hitGeo.rotateX(Math.PI / 2);
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  disposables.push(hitGeo, hitMat);
  const hitCollider = new THREE.Mesh(hitGeo, hitMat);
  hitCollider.name = 'CAD_ValveHitProxy';
  hitCollider.position.set(0, 0, 0.03);
  hitCollider.userData.ignoreCollider = true;
  hitCollider.userData.isDialProxy = true;
  dialGroup.add(hitCollider);

  // --- TIER 4: Rear Cooling Shroud & Top Carry Arch + Debossed ∞ MERAKI Hallmark ---
  const backShape = createRoundedRectShape(width * 0.94, height * 0.92, 0.036);
  backShape.holes.push(createCwCircleHole(0, 0, Math.min(width, height) * 0.2));
  const backGeo = new THREE.ExtrudeGeometry(backShape, {
    depth: wallT,
    bevelEnabled: true,
    bevelThickness: frontBevel,
    bevelSize: frontBevel * 0.8,
    bevelSegments: 3,
  });
  backGeo.computeVertexNormals();
  disposables.push(backGeo);

  const backGroup = new THREE.Group();
  backGroup.name = 'CAD_RearShroud';
  backGroup.position.set(0, coreY, -depth * 0.5 - wallT * 0.65);
  root.add(backGroup);
  registerTier(backGroup, new THREE.Vector3(0, 0, -1.0));

  const backMesh = new THREE.Mesh(backGeo, materials.secondary);
  backMesh.castShadow = true;
  backGroup.add(backMesh);

  // Top precision carry handle & ∞ MERAKI debossed hallmark nameplate
  const topGroup = new THREE.Group();
  topGroup.name = 'CAD_TopHandleAndHallmark';
  topGroup.position.set(0, coreY + height * 0.5 + bevel, 0);
  root.add(topGroup);
  registerTier(topGroup, new THREE.Vector3(0, 0.95, 0));

  const postGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.068, 16);
  const barGeo = new THREE.CylinderGeometry(0.016, 0.016, width * 0.58, 16);
  barGeo.rotateZ(Math.PI / 2);
  disposables.push(postGeo, barGeo);

  const postL = new THREE.Mesh(postGeo, materials.secondary);
  postL.position.set(-width * 0.28, 0.034, 0);
  const postR = new THREE.Mesh(postGeo, materials.secondary);
  postR.position.set(width * 0.28, 0.034, 0);
  const bar = new THREE.Mesh(barGeo, materials.accent);
  bar.position.set(0, 0.068, 0);
  bar.castShadow = true;
  topGroup.add(postL, postR, bar);

  if (recipe.constructionTiers.hallmarkDeboss) {
    const hallmarkTex = createHallmarkTexture(recipe.seed);
    const plateMat = new THREE.MeshStandardMaterial({
      map: hallmarkTex,
      roughness: 0.32,
      metalness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const plateGeo = new THREE.BoxGeometry(width * 0.42, 0.008, 0.085);
    disposables.push(hallmarkTex, plateMat, plateGeo);
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.name = 'CAD_MerakiHallmarkPlate';
    plate.position.set(0, 0.005, depth * 0.24);
    topGroup.add(plate);
  }

  // Instanced Hex Fasteners around front faceplate perimeter (offset cleanly past bevelThickness)
  const boltGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.014, 6);
  boltGeo.rotateX(Math.PI / 2);
  disposables.push(boltGeo);
  const boltPositions: Array<[number, number]> = [
    [-width * 0.4, height * 0.38],
    [width * 0.4, height * 0.38],
    [-width * 0.4, -height * 0.38],
    [width * 0.4, -height * 0.38],
    [0, height * 0.38],
    [0, -height * 0.38],
  ];
  const boltInst = new THREE.InstancedMesh(boltGeo, materials.accent, boltPositions.length);
  disposables.push(boltInst);
  boltInst.name = 'CAD_HexFasteners';
  boltPositions.forEach(([bx, by], idx) => {
    dummy.position.set(bx, by, frontSurfaceZ + 0.005);
    dummy.rotation.set(0, 0, Math.PI / 6);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    boltInst.setMatrixAt(idx, dummy.matrix);
  });
  boltInst.instanceMatrix.needsUpdate = true;
  boltInst.computeBoundingSphere();
  frontGroup.add(boltInst);

  let currentExplode = recipe.constructionTiers.explodeM;
  const applyExplodeImmediate = (val: number) => {
    for (const t of tierRefs) {
      t.obj.position.copy(t.restPos).addScaledVector(t.explodeDir, val);
    }
  };
  applyExplodeImmediate(currentExplode);

  return {
    root,
    needsContinuousLoop: false,
    interactiveDial: {
      hitCollider,
      visualGroup: dialGroup,
      getAngleDeg: () => dialAngleDeg,
      setAngleDeg: (deg: number) => {
        dialAngleDeg = THREE.MathUtils.clamp(deg, -135, 135);
        dialGroup.rotation.z = -THREE.MathUtils.degToRad(dialAngleDeg);
        // Modulate LED emissive brightness gently with dial angle
        const norm = (dialAngleDeg + 135) / 270;
        materials.emissive.emissiveIntensity = 0.45 + norm * 1.9;
      },
    },
    update: (dt, _elapsed, targetExplodeM) => {
      if (Math.abs(currentExplode - targetExplodeM) > 1e-4) {
        currentExplode = THREE.MathUtils.damp(currentExplode, targetExplodeM, 10, Math.min(dt, 0.05));
        applyExplodeImmediate(currentExplode);
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
};
