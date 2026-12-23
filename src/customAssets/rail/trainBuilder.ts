import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { foleySynth } from '../../audio/foleySynth';
import { getDefaultKinematicConstraint } from '../../config/vrmKinematics';
import { tagInteractivePart } from '../../export/elysiumSchema';
import {
  GeneratedAssetHandle,
  TrainOpsOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  computeWalschaertsLinkage,
  createInitialTrainState,
  dispatchTrainAction,
  resolveTrainArchetype,
  stepTrainSim,
  TRAIN_COUPLER_HEIGHT_ABOVE_RAIL_M,
  TRAIN_RAIL_TOP_Y_M,
  TRAIN_SPECS,
  TRAIN_STANDARD_GAUGE_M,
  TrainArchetypeId,
} from './trainMath';

/** Normalizes any BufferGeometry so mergeGeometries always succeeds with clean unit normals & UVs. */
function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const pos = g.getAttribute('position');
  if (!g.getAttribute('uv')) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  // Strip any extra attributes like color/tangent that could conflict across primitives
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

class GeoBatcher {
  private buckets = new Map<string, THREE.BufferGeometry[]>();

  add(bucket: string, raw: THREE.BufferGeometry, matrix?: THREE.Matrix4): void {
    const g = normalizeGeo(raw);
    if (matrix) g.applyMatrix4(matrix);
    raw.dispose();
    const list = this.buckets.get(bucket);
    if (list) list.push(g);
    else this.buckets.set(bucket, [g]);
  }

  addBox(
    bucket: string,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const geo = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    this.add(bucket, geo, m);
  }

  addCylinder(
    bucket: string,
    rt: number,
    rb: number,
    h: number,
    radialSegments: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const geo = new THREE.CylinderGeometry(rt, rb, h, radialSegments);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    this.add(bucket, geo, m);
  }

  flush(
    parent: THREE.Group,
    materials: Record<string, THREE.Material>,
    disposables: THREE.BufferGeometry[],
    castShadow = true,
  ): void {
    for (const [key, geos] of this.buckets.entries()) {
      const mat = materials[key];
      if (!mat || geos.length === 0) {
        geos.forEach((g) => g.dispose());
        continue;
      }
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      disposables.push(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = `train_batch_${key}`;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.buckets.clear();
  }
}

/** Procedural CanvasTexture for crushed granite ballast bed (zero Math.random). */
function createBallastTexture(seed: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#4f5156';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const px = hash01(`bx_${i}`, seed) * 256;
    const py = hash01(`by_${i}`, seed) * 256;
    const sz = 2 + hash01(`bs_${i}`, seed) * 5;
    const lum = Math.round(58 + hash01(`bl_${i}`, seed) * 76);
    ctx.fillStyle = `rgb(${lum},${lum - 2},${lum - 5})`;
    ctx.fillRect(px, py, sz, sz * 0.85);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural CanvasTexture for locomotive livery stripe, radiator louvers & cab numbering. */
function createLiveryTexture(archetype: TrainArchetypeId, accentHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (archetype === 'steam_pacific') {
    ctx.fillStyle = '#242a34';
    ctx.fillRect(0, 0, 512, 256);
    // Subtle riveted steel panel lines & rivet dots
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 2;
    for (let x = 32; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    // Gold leaf pinstripe & heritage road number
    ctx.fillStyle = '#f2c15a';
    ctx.fillRect(0, 186, 512, 10);
    ctx.fillRect(0, 204, 512, 4);
    ctx.font = 'bold 58px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('MERAKI 4014', 256, 134);
  } else if (archetype === 'bullet_shinkansen') {
    ctx.fillStyle = '#f4f7fb';
    ctx.fillRect(0, 0, 512, 256);
    // E5 Hayabusa emerald-teal aero upper deck + crimson-magenta speed stripe
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 512, 92);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(0, 92, 512, 18);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 224, 512, 32);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('E5 HAYABUSA · MERAKI RAIL', 256, 168);
  } else {
    // High-contrast industrial heavy-freight livery (Steel Navy + Armour Safety Yellow + Crimson border)
    ctx.fillStyle = '#2b3a4f';
    ctx.fillRect(0, 0, 512, 256);
    // Upper radiator grille louvers
    ctx.fillStyle = '#16202e';
    for (let x = 24; x < 488; x += 14) {
      ctx.fillRect(x, 22, 8, 66);
    }
    // High-visibility Armour Yellow lower hood flank + crimson pin stripe
    ctx.fillStyle = '#d93829';
    ctx.fillRect(0, 152, 512, 10);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 162, 512, 74);
    ctx.fillStyle = '#18202c';
    ctx.fillRect(0, 236, 512, 20);
    // Crisp reflective roadname & number lettering
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MERAKI 4400', 256, 134);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText('SD70-ACe · 4400 HP', 256, 208);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds a realistic flanged standard-gauge rail wheelset (2 flanged wheels + solid steel axle + spokes/hubs). */
function buildWheelsetGeometry(
  wheelRadiusM: number,
  isSpokedSteam: boolean,
  isSoftwareGl: boolean,
): THREE.BufferGeometry {
  const halfGauge = TRAIN_STANDARD_GAUGE_M * 0.5;
  const parts: THREE.BufferGeometry[] = [];
  const segs = isSoftwareGl ? 18 : 28;

  // Axle shaft connecting left & right wheels along X axis
  const axle = new THREE.CylinderGeometry(0.085, 0.085, TRAIN_STANDARD_GAUGE_M + 0.34, 12);
  axle.rotateZ(Math.PI / 2);
  parts.push(normalizeGeo(axle));
  axle.dispose();

  for (const side of [-1, 1]) {
    const wx = side * (halfGauge + 0.035);
    if (isSpokedSteam) {
      // TRUE HOLLOW SPOKED STEAM DRIVER TIRE RIM (CCW outer ring + CW inner aperture!)
      const rimThickness = Math.max(0.085, wheelRadiusM * 0.13);
      const rimShape = new THREE.Shape();
      rimShape.absarc(0, 0, wheelRadiusM, 0, Math.PI * 2, false);
      const rimHole = new THREE.Path();
      rimHole.absarc(0, 0, wheelRadiusM - rimThickness, 0, Math.PI * 2, true);
      rimShape.holes.push(rimHole);
      const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
        depth: 0.125,
        bevelEnabled: false,
        curveSegments: segs,
      });
      rimGeo.translate(0, 0, -0.0625);
      rimGeo.rotateY(Math.PI / 2);
      rimGeo.translate(wx, 0, 0);
      parts.push(normalizeGeo(rimGeo));
      rimGeo.dispose();

      // Hollow inner flange ring (+32mm radius, sits inside gauge railhead)
      const flangeShape = new THREE.Shape();
      flangeShape.absarc(0, 0, wheelRadiusM + 0.032, 0, Math.PI * 2, false);
      const flangeHole = new THREE.Path();
      flangeHole.absarc(0, 0, wheelRadiusM - rimThickness * 0.7, 0, Math.PI * 2, true);
      flangeShape.holes.push(flangeHole);
      const flangeGeo = new THREE.ExtrudeGeometry(flangeShape, {
        depth: 0.028,
        bevelEnabled: false,
        curveSegments: segs,
      });
      flangeGeo.translate(0, 0, -0.014);
      flangeGeo.rotateY(Math.PI / 2);
      flangeGeo.translate(side * (halfGauge - 0.032), 0, 0);
      parts.push(normalizeGeo(flangeGeo));
      flangeGeo.dispose();

      // Axle hub boss + crankpin boss
      const hub = new THREE.CylinderGeometry(wheelRadiusM * 0.22, wheelRadiusM * 0.24, 0.16, 14);
      hub.rotateZ(Math.PI / 2);
      hub.translate(wx + side * 0.015, 0, 0);
      parts.push(normalizeGeo(hub));
      hub.dispose();

      const crankBoss = new THREE.CylinderGeometry(wheelRadiusM * 0.12, wheelRadiusM * 0.12, 0.18, 12);
      crankBoss.rotateZ(Math.PI / 2);
      crankBoss.translate(wx + side * 0.045, wheelRadiusM * 0.36, 0);
      parts.push(normalizeGeo(crankBoss));
      crankBoss.dispose();

      // 12 radial cast-steel spokes clearly visible through the hollow tire rim!
      const spokeCount = 12;
      const spokeLen = wheelRadiusM - rimThickness * 0.7;
      for (let s = 0; s < spokeCount; s++) {
        const ang = (s / spokeCount) * Math.PI * 2;
        const spoke = new THREE.BoxGeometry(0.055, spokeLen, 0.038);
        spoke.translate(0, spokeLen * 0.5, 0);
        spoke.rotateX(ang);
        spoke.translate(wx, 0, 0);
        parts.push(normalizeGeo(spoke));
        spoke.dispose();
      }
      // Sculpted counterweight crescent block opposite crankpin
      const cw = new THREE.BoxGeometry(0.085, wheelRadiusM * 0.32, wheelRadiusM * 0.78);
      cw.translate(wx + side * 0.01, -wheelRadiusM * 0.58, 0);
      parts.push(normalizeGeo(cw));
      cw.dispose();
    } else {
      // Solid forged steel bogie wheel tread rim + inner rail-guiding flange
      const tread = new THREE.CylinderGeometry(wheelRadiusM, wheelRadiusM, 0.125, segs);
      tread.rotateZ(Math.PI / 2);
      tread.translate(wx, 0, 0);
      parts.push(normalizeGeo(tread));
      tread.dispose();

      const flange = new THREE.CylinderGeometry(wheelRadiusM + 0.032, wheelRadiusM + 0.032, 0.028, segs);
      flange.rotateZ(Math.PI / 2);
      flange.translate(side * (halfGauge - 0.032), 0, 0);
      parts.push(normalizeGeo(flange));
      flange.dispose();

      const hub = new THREE.CylinderGeometry(wheelRadiusM * 0.30, wheelRadiusM * 0.32, 0.16, 12);
      hub.rotateZ(Math.PI / 2);
      hub.translate(wx + side * 0.02, 0, 0);
      parts.push(normalizeGeo(hub));
      hub.dispose();
    }
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) {
    return new THREE.CylinderGeometry(wheelRadiusM, wheelRadiusM, 0.12, 16);
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** Builds a swept extruded Shinkansen aerodynamic duckbill nosecone (positive determinant). */
function buildBulletNoseGeometry(widthM: number, heightM: number, noseLenM: number): THREE.BufferGeometry {
  // Side profile sketched in (x_2d = +Z, y_2d = +Y) and rotated -PI/2 around Y -> det = +1
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(noseLenM, 0);
  // Duckbill chin & sweeping nose crest
  shape.bezierCurveTo(
    noseLenM + 0.18,
    0.22,
    noseLenM * 0.88,
    heightM * 0.36,
    noseLenM * 0.56,
    heightM * 0.52,
  );
  // Raked cockpit canopy sweep into full roof crown
  shape.bezierCurveTo(
    noseLenM * 0.34,
    heightM * 0.68,
    noseLenM * 0.2,
    heightM * 0.98,
    0,
    heightM,
  );
  shape.lineTo(0, 0);

  const extrudeDepth = widthM * 0.78;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: widthM * 0.11,
    bevelSize: 0.14,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.translate(0, 0, -extrudeDepth * 0.5);
  geo.rotateY(-Math.PI / 2);

  // Gently taper the horizontal width toward the nose tip (+Z) for authentic Shinkansen duckbill curvature
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, z / Math.max(0.1, noseLenM)));
    const widthScale = 1.0 - 0.52 * Math.pow(t, 1.55);
    pos.setX(i, pos.getX(i) * widthScale);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Adds an AAR Type-E knuckle coupler & draft gear box at zPos facing dirZ (+1 or -1). */
function addKnuckleCoupler(batch: GeoBatcher, zPos: number, dirZ: 1 | -1): void {
  const cy = TRAIN_RAIL_TOP_Y_M + TRAIN_COUPLER_HEIGHT_ABOVE_RAIL_M;
  // Draft pocket & shank
  batch.addBox('darkIron', 0.28, 0.24, 0.42, 0, cy, zPos + dirZ * 0.16);
  // Coupler head & curved knuckle jaw
  batch.addBox('darkIron', 0.36, 0.30, 0.26, 0.04, cy, zPos + dirZ * 0.42);
  batch.addCylinder('steel', 0.05, 0.05, 0.32, 8, -0.1, cy, zPos + dirZ * 0.48);
  // Dual pneumatic air-brake gladhand hoses draped below coupler
  batch.addCylinder('rubber', 0.028, 0.028, 0.36, 8, -0.24, cy - 0.24, zPos + dirZ * 0.28, 0.35 * dirZ, 0, 0.18);
  batch.addCylinder('rubber', 0.028, 0.028, 0.36, 8, 0.24, cy - 0.24, zPos + dirZ * 0.28, 0.35 * dirZ, 0, -0.18);
}

/** Adds a standard-gauge 2-axle or 3-axle rail bogie truck frame + suspension springs + returns wheel axle Z positions. */
function addBogieTruck(
  batch: GeoBatcher,
  centerZ: number,
  axleCount: 2 | 3,
  wheelRadiusM: number,
  wheelPositionsOut: number[],
): void {
  const halfGauge = TRAIN_STANDARD_GAUGE_M * 0.5;
  const spacing = axleCount === 3 ? 1.58 : 2.15;
  const frameLen = spacing * (axleCount - 1) + wheelRadiusM * 2.1;
  const hubY = TRAIN_RAIL_TOP_Y_M + wheelRadiusM;

  // Heavy cast-steel sideframes outside the wheels
  for (const side of [-1, 1]) {
    batch.addBox('darkIron', 0.16, 0.34, frameLen, side * (halfGauge + 0.24), hubY + 0.04, centerZ);
    // Secondary coil springs (2 per side)
    for (const sz of [-0.42, 0.42]) {
      batch.addCylinder('brass', 0.11, 0.11, 0.32, 10, side * (halfGauge + 0.24), hubY + 0.24, centerZ + sz);
    }
  }
  // Center bolster transom beam
  batch.addBox('darkIron', TRAIN_STANDARD_GAUGE_M + 0.55, 0.28, 0.62, 0, hubY + 0.22, centerZ);

  for (let i = 0; i < axleCount; i++) {
    const az = centerZ + (i - (axleCount - 1) * 0.5) * spacing;
    wheelPositionsOut.push(az);
  }
}

/** Builds a complete ballasted 1.435 m standard-gauge track section of totalLenM centered at Z = centerZ. */
function addStandardGaugeTrack(
  parent: THREE.Group,
  batch: GeoBatcher,
  centerZ: number,
  totalLenM: number,
  isConcreteSleepers: boolean,
  materials: Record<string, THREE.Material>,
  disposables: THREE.BufferGeometry[],
): void {
  const halfGauge = TRAIN_STANDARD_GAUGE_M * 0.5;

  // Trapezoidal crushed-granite ballast prism (height 0.13 m from y = 0)
  const ballastShape = new THREE.Shape();
  ballastShape.moveTo(-1.82, 0);
  ballastShape.lineTo(1.82, 0);
  ballastShape.lineTo(1.38, 0.13);
  ballastShape.lineTo(-1.38, 0.13);
  ballastShape.closePath();

  const ballastGeo = new THREE.ExtrudeGeometry(ballastShape, {
    depth: totalLenM,
    bevelEnabled: false,
  });
  ballastGeo.translate(0, 0, -totalLenM * 0.5 + centerZ);
  batch.add('ballast', ballastGeo);

  // Brushed steel running rails (I-profile foot + web + railhead reaching exactly TRAIN_RAIL_TOP_Y_M = 0.24 m)
  for (const side of [-1, 1]) {
    const rx = side * halfGauge;
    // Rail foot flange (y = 0.15..0.17)
    batch.addBox('railSteel', 0.13, 0.02, totalLenM, rx, 0.16, centerZ);
    // Rail vertical web (y = 0.17..0.215)
    batch.addBox('darkIron', 0.032, 0.045, totalLenM, rx, 0.1925, centerZ);
    // Polished steel railhead (y = 0.215..0.24)
    batch.addBox('railSteel', 0.072, 0.025, totalLenM, rx, 0.2275, centerZ);
  }

  // Instanced sleepers / ties spaced at 0.62 m along the track (1 single draw call!)
  const sleeperSpacing = 0.62;
  const sleeperCount = Math.max(4, Math.floor((totalLenM - 0.4) / sleeperSpacing) + 1);
  const sleeperGeo = new THREE.BoxGeometry(2.42, 0.09, 0.22);
  disposables.push(sleeperGeo);
  const sleeperMat = isConcreteSleepers ? materials.concreteSleeper : materials.woodSleeper;
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
  sleeperInst.name = 'train_track_sleepers';
  sleeperInst.castShadow = true;
  sleeperInst.receiveShadow = true;
  const mat4 = new THREE.Matrix4();
  const startZ = centerZ - ((sleeperCount - 1) * sleeperSpacing) * 0.5;
  for (let i = 0; i < sleeperCount; i++) {
    mat4.makeTranslation(0, 0.125, startZ + i * sleeperSpacing);
    sleeperInst.setMatrixAt(i, mat4);
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingBox();
  sleeperInst.computeBoundingSphere();
  parent.add(sleeperInst);
}

/** Builds a detailed coupled passenger coach or freight container car centered at coachCenterZ. */
function addCoupledCar(
  batch: GeoBatcher,
  cutawayBatch: GeoBatcher,
  archetype: TrainArchetypeId,
  coachCenterZ: number,
  coachLenM: number,
  carWidthM: number,
  wheelPositionsOut: number[],
  seatMatricesOut: THREE.Matrix4[],
  slidingDoorDefs: Array<{ x: number; y: number; z: number; openDirZ: number; side: number; width: number; height: number }>,
): void {
  const floorY = TRAIN_RAIL_TOP_Y_M + 1.06;
  const halfLen = coachLenM * 0.5;

  // Two standard-gauge bogies per coach
  const bogieWheelR = archetype === 'bullet_shinkansen' ? 0.43 : 0.48;
  addBogieTruck(batch, coachCenterZ + halfLen - 2.25, 2, bogieWheelR, wheelPositionsOut);
  addBogieTruck(batch, coachCenterZ - halfLen + 2.25, 2, bogieWheelR, wheelPositionsOut);

  // Couplers front & rear
  addKnuckleCoupler(batch, coachCenterZ + halfLen, 1);
  addKnuckleCoupler(batch, coachCenterZ - halfLen, -1);

  if (archetype === 'diesel_freight') {
    // Intermodal Double-Stack Well Car with two 40ft corrugated steel shipping containers!
    batch.addBox('darkIron', carWidthM * 0.94, 0.28, coachLenM, 0, floorY - 0.1, coachCenterZ);
    // Side sill guardrails
    for (const side of [-1, 1]) {
      batch.addBox('accent', 0.12, 0.65, coachLenM * 0.78, side * (carWidthM * 0.46), floorY + 0.24, coachCenterZ);
    }
    // Lower container (crimson / oxide)
    const cW = 2.44;
    const cH = 1.48;
    const cL = coachLenM * 0.82;
    batch.addBox('containerLower', cW, cH, cL, 0, floorY + cH * 0.5 + 0.04, coachCenterZ);
    // Upper stacked container (marine teal / steel blue) — hides in cutaway to reveal well deck
    cutawayBatch.addBox('containerUpper', cW, cH, cL, 0, floorY + cH * 1.5 + 0.08, coachCenterZ);
    // Corrugation ribs on lower container
    for (let rz = -cL * 0.44; rz <= cL * 0.44; rz += 0.75) {
      batch.addBox('darkIron', cW + 0.06, cH * 0.88, 0.08, 0, floorY + cH * 0.5 + 0.04, coachCenterZ + rz);
    }
    return;
  }

  // Passenger Parlor Coach (Steam Heritage) or High-Speed Shinkansen Saloon Coach
  const bodyH = archetype === 'bullet_shinkansen' ? 2.42 : 2.66;
  const bodyBucket = archetype === 'bullet_shinkansen' ? 'bulletShell' : 'coachBody';
  const interiorFloorY = floorY + 0.08;

  // Underframe chassis sill & battery/HVAC equipment boxes
  batch.addBox('darkIron', carWidthM * 0.94, 0.24, coachLenM, 0, floorY - 0.08, coachCenterZ);
  batch.addBox('darkIron', carWidthM * 0.72, 0.46, coachLenM * 0.42, 0, floorY - 0.42, coachCenterZ);

  // Walk-in interior wooden/carpeted floor deck
  batch.addBox('interiorFloor', carWidthM - 0.26, 0.08, coachLenM - 0.5, 0, interiorFloorY, coachCenterZ);

  // End bulkheads with vestibule gangway diaphragm bellows
  for (const endDir of [-1, 1]) {
    const ez = coachCenterZ + endDir * (halfLen - 0.14);
    batch.addBox(bodyBucket, carWidthM, bodyH, 0.22, 0, floorY + bodyH * 0.5, ez);
    batch.addBox('rubber', 1.24, 2.08, 0.34, 0, floorY + 1.08, coachCenterZ + endDir * (halfLen + 0.12));
  }

  // Left & Right sidewalls with TRUE recessed window apertures and sliding door cutouts
  const lowerWallH = 0.96;
  const windowBandH = 0.96;
  const upperHeaderH = bodyH - lowerWallH - windowBandH;
  const doorOffsetZ = halfLen - 1.35;

  for (const side of [-1, 1]) {
    const sx = side * (carWidthM * 0.5 - 0.09);
    const targetWallBatch = side === 1 ? cutawayBatch : batch;

    // Lower skirt below windows (split cleanly around the sliding door cutout at +doorOffsetZ)
    targetWallBatch.addBox(bodyBucket, 0.16, lowerWallH, coachLenM - 2.3, sx, floorY + lowerWallH * 0.5, coachCenterZ - 0.65);
    // Upper lintel above windows (emerald accent on Shinkansen)
    targetWallBatch.addBox(archetype === 'bullet_shinkansen' ? 'accent' : bodyBucket, 0.16, upperHeaderH, coachLenM, sx, floorY + bodyH - upperHeaderH * 0.5, coachCenterZ);
    // Exterior accent livery stripe along lower beltline
    targetWallBatch.addBox(archetype === 'bullet_shinkansen' ? 'crimsonStripe' : 'accent', 0.05, 0.16, coachLenM - 2.4, side * (carWidthM * 0.5 + 0.01), floorY + lowerWallH - 0.08, coachCenterZ - 0.65);

    // Window mullions separating 6 panoramic passenger windows
    const winCount = 6;
    const winSectionLen = coachLenM - 3.2;
    const startWZ = coachCenterZ - halfLen + 0.9;
    const pillarStep = winSectionLen / winCount;
    for (let w = 0; w <= winCount; w++) {
      const pz = startWZ + w * pillarStep;
      targetWallBatch.addBox(bodyBucket, 0.16, windowBandH + 0.04, 0.24, sx, floorY + lowerWallH + windowBandH * 0.5, pz);
    }

    // Continuous glazed window pane set cleanly inside the mullions
    targetWallBatch.addBox(
      'glass',
      0.04,
      windowBandH - 0.06,
      winSectionLen - 0.12,
      side * (carWidthM * 0.5 - 0.10),
      floorY + lowerWallH + windowBandH * 0.5,
      startWZ + winSectionLen * 0.5,
    );

    // Recessed boarding steps below doorway
    batch.addBox('darkIron', 0.34, 0.16, 1.02, side * (carWidthM * 0.5 - 0.18), floorY - 0.24, coachCenterZ + doorOffsetZ);

    // Register animated sliding door leaf
    slidingDoorDefs.push({
      x: side * (carWidthM * 0.5 - 0.04),
      y: floorY + 1.04,
      z: coachCenterZ + doorOffsetZ,
      openDirZ: -1,
      side,
      width: 0.96,
      height: 2.02,
    });
  }

  // Roof assembly (placed in cutawayBatch so Cutaway reveals the full walkable passenger cabin!)
  if (archetype === 'steam_pacific') {
    // Classic heritage arched roof + raised clerestory monitor with brass trim
    cutawayBatch.addBox('roofDark', carWidthM + 0.12, 0.22, coachLenM + 0.28, 0, floorY + bodyH + 0.11, coachCenterZ);
    cutawayBatch.addBox('coachBody', carWidthM * 0.56, 0.34, coachLenM - 0.6, 0, floorY + bodyH + 0.36, coachCenterZ);
    cutawayBatch.addBox('roofDark', carWidthM * 0.64, 0.12, coachLenM - 0.4, 0, floorY + bodyH + 0.56, coachCenterZ);
  } else {
    // Sleek Shinkansen aerodynamic roof fairing + rooftop HVAC pod
    cutawayBatch.addBox('accent', carWidthM * 0.92, 0.24, coachLenM, 0, floorY + bodyH + 0.10, coachCenterZ);
    cutawayBatch.addBox('bulletShell', carWidthM * 0.52, 0.14, coachLenM * 0.92, 0, floorY + bodyH + 0.24, coachCenterZ);
  }

  // Interior warm ceiling light strip
  cutawayBatch.addBox('cabinLight', 0.34, 0.06, coachLenM - 1.4, 0, floorY + bodyH - 0.08, coachCenterZ);

  // Populate 2x2 rows of passenger seats along the walk-in center aisle
  const seatRowCount = Math.max(4, Math.floor((coachLenM - 3.6) / 1.15));
  const firstSeatZ = coachCenterZ - halfLen + 1.45;
  for (let r = 0; r < seatRowCount; r++) {
    const sz = firstSeatZ + r * 1.12;
    for (const sx of [-0.94, 0.94]) {
      const m = new THREE.Matrix4().makeTranslation(sx, interiorFloorY + 0.44, sz);
      seatMatricesOut.push(m);
    }
  }
}

export function generateProceduralTrain(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const gp = recipe.geometryParams;
  const archetype = resolveTrainArchetype(gp.archetype);
  const spec = TRAIN_SPECS[archetype];
  const coupledCars = Math.max(0, Math.min(2, Math.round(gp.coupledCars ?? 1)));
  const trackVisible = (gp.trackVisible ?? 1) >= 0.5;
  const initialCutaway = (gp.cutaway ?? 0) >= 0.5;
  const headlightScale = Math.max(0.2, Math.min(2.0, gp.headlightIntensity ?? 1.2));

  const root = new THREE.Group();
  root.name = `train_${archetype}_root`;
  const consistGroup = new THREE.Group();
  consistGroup.name = 'train_consist_group';
  root.add(consistGroup);
  const cutawayGroup = new THREE.Group();
  cutawayGroup.name = 'train_cutaway_shell';
  consistGroup.add(cutawayGroup);

  const disposablesGeo: THREE.BufferGeometry[] = [];
  const disposablesMat: THREE.Material[] = [];
  const disposablesTex: THREE.Texture[] = [];

  const ballastTex = createBallastTexture(recipe.seed);
  if (ballastTex) disposablesTex.push(ballastTex);
  const liveryTex = createLiveryTexture(archetype, spec.accentHex);
  if (liveryTex) disposablesTex.push(liveryTex);

  // Curated studio PBR material palette (neutral white tint when liveryTex is active so graphics never double-darken!)
  const mats: Record<string, THREE.MeshStandardMaterial> = {
    bodyMain: new THREE.MeshStandardMaterial({
      color: new THREE.Color(liveryTex ? '#ffffff' : spec.bodyHex),
      metalness: archetype === 'bullet_shinkansen' ? 0.35 : 0.48,
      roughness: archetype === 'bullet_shinkansen' ? 0.22 : 0.38,
      map: liveryTex ?? undefined,
    }),
    boilerSteel: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#272e3a'),
      metalness: 0.72,
      roughness: 0.34,
    }),
    bulletShell: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f4f7fb'),
      metalness: 0.34,
      roughness: 0.18,
    }),
    coachBody: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1f4d3f'),
      metalness: 0.38,
      roughness: 0.34,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.accentHex),
      metalness: archetype === 'steam_pacific' ? 0.85 : 0.38,
      roughness: archetype === 'steam_pacific' ? 0.24 : 0.28,
    }),
    crimsonStripe: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e11d48'),
      metalness: 0.32,
      roughness: 0.26,
    }),
    safetyYellow: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#eab308'),
      metalness: 0.32,
      roughness: 0.30,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e0ae48'),
      metalness: 0.88,
      roughness: 0.22,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ced7e2'),
      metalness: 0.92,
      roughness: 0.18,
    }),
    railSteel: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#a6b0bd'),
      metalness: 0.92,
      roughness: 0.24,
    }),
    darkIron: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#272d38'),
      metalness: 0.68,
      roughness: 0.46,
    }),
    roofDark: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2b313c'),
      metalness: 0.45,
      roughness: 0.56,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#16191f'),
      metalness: 0.08,
      roughness: 0.85,
    }),
    coal: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#17191d'),
      metalness: 0.28,
      roughness: 0.62,
    }),
    woodSleeper: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4a3728'),
      metalness: 0.05,
      roughness: 0.88,
    }),
    concreteSleeper: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9499a0'),
      metalness: 0.06,
      roughness: 0.86,
    }),
    ballast: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#707378'),
      metalness: 0.05,
      roughness: 0.94,
      map: ballastTex ?? undefined,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1a2d3d'),
      metalness: 0.15,
      roughness: 0.1,
      transparent: true,
      opacity: 0.62,
    }),
    interiorFloor: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6b4f39'),
      metalness: 0.08,
      roughness: 0.72,
    }),
    seatFabric: new THREE.MeshStandardMaterial({
      color: new THREE.Color(archetype === 'bullet_shinkansen' ? '#2563eb' : '#7f1d1d'),
      metalness: 0.08,
      roughness: 0.78,
    }),
    containerLower: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#992d24'),
      metalness: 0.48,
      roughness: 0.52,
    }),
    containerUpper: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1b5878'),
      metalness: 0.48,
      roughness: 0.5,
    }),
    headlamp: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fffbeb'),
      emissive: new THREE.Color('#fde68a'),
      emissiveIntensity: 2.2 * headlightScale,
      roughness: 0.12,
    }),
    ditchLightL: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff7ed'),
      emissive: new THREE.Color('#fbbf24'),
      emissiveIntensity: 1.5 * headlightScale,
      roughness: 0.18,
    }),
    ditchLightR: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff7ed'),
      emissive: new THREE.Color('#fbbf24'),
      emissiveIntensity: 1.5 * headlightScale,
      roughness: 0.18,
    }),
    fireboxGlow: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff6a00'),
      emissive: new THREE.Color('#ff4d00'),
      emissiveIntensity: 2.8,
      roughness: 0.35,
    }),
    cabinLight: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fef3c7'),
      emissive: new THREE.Color('#fde68a'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  };
  Object.values(mats).forEach((m) => disposablesMat.push(m));

  const mainBatch = new GeoBatcher();
  const cutawayBatch = new GeoBatcher();
  const seatMatrices: THREE.Matrix4[] = [];
  const slidingDoorDefs: Array<{
    x: number;
    y: number;
    z: number;
    openDirZ: number;
    side: number;
    width: number;
    height: number;
  }> = [];

  const locoLen = spec.locoLengthM;
  const locoHalf = locoLen * 0.5;
  const tenderLen = archetype === 'steam_pacific' ? 5.8 : 0;
  const coachLen = 11.4;
  const couplerGap = 0.55;

  // Track Z extent of entire consist (+Z = front of locomotive, -Z = trailing cars)
  const frontZ = locoHalf + 0.65;
  let tailZ = -locoHalf;
  const steamDriverZs: number[] = [];
  const bogieWheelZs: number[] = [];
  const tenderWheelZs: number[] = [];

  // Shared engineer anchor variables (computed per archetype, then shifted with consist centering)
  let cabSeatPos: [number, number, number] = [0.68, 2.08, -locoHalf + 1.55];
  let handLPos: [number, number, number] = [0.46, 2.52, -locoHalf + 2.02];
  let handRPos: [number, number, number] = [0.88, 2.52, -locoHalf + 2.02];
  let footLPos: [number, number, number] = [0.54, 1.56, -locoHalf + 1.98];
  let footRPos: [number, number, number] = [0.82, 1.56, -locoHalf + 1.98];
  let lookTargetPos: [number, number, number] = [0.55, 2.75, locoHalf + 4.0];
  let passengerSeatPos: [number, number, number] | null = null;
  let cabFloorY = TRAIN_RAIL_TOP_Y_M + 1.24;

  // Dynamic rig references populated per archetype
  let steamLinkageRefs: {
    leftSideRod: THREE.Mesh;
    rightSideRod: THREE.Mesh;
    leftMainRod: THREE.Mesh;
    rightMainRod: THREE.Mesh;
    leftCrosshead: THREE.Mesh;
    rightCrosshead: THREE.Mesh;
    driverHubY: number;
    mainDriverZ: number;
    cylinderX: number;
  } | null = null;

  let pantographRefs: {
    lowerArm: THREE.Group;
    upperArm: THREE.Group;
    head: THREE.Group;
    baseY: number;
  } | null = null;

  let steamPlumeInst: THREE.InstancedMesh | null = null;
  const stackTopPos = new THREE.Vector3(0, 4.35, locoHalf - 2.3);

  // ============================================================================
  // BUILD PRIMARY LOCOMOTIVE BY ARCHETYPE
  // ============================================================================
  if (archetype === 'steam_pacific') {
    const deckY = TRAIN_RAIL_TOP_Y_M + 1.22;
    cabFloorY = deckY + 0.08;
    const boilerCenterY = TRAIN_RAIL_TOP_Y_M + 2.72;
    const boilerR = 0.94;
    const boilerLen = 7.45;
    const boilerCenterZ = 0.95;
    const driverR = spec.wheelRadiusM;
    const driverHubY = TRAIN_RAIL_TOP_Y_M + driverR;

    // Heavy cast-steel main bar frame & running boards
    mainBatch.addBox('darkIron', 1.28, 0.42, locoLen - 0.6, 0, deckY - 0.24, 0.15);
    mainBatch.addBox('darkIron', 2.86, 0.12, locoLen - 1.2, 0, deckY, 0.0);
    // Front buffer beam & red/brass trimmed cowcatcher V-pilot
    mainBatch.addBox('darkIron', 2.94, 0.42, 0.34, 0, TRAIN_RAIL_TOP_Y_M + 0.72, locoHalf - 0.12);
    for (let i = -4; i <= 4; i++) {
      const ang = i * 0.11;
      mainBatch.addBox(
        'darkIron',
        0.075,
        0.74,
        0.08,
        i * 0.26,
        TRAIN_RAIL_TOP_Y_M + 0.38,
        locoHalf + 0.36 - Math.abs(i) * 0.11,
        0.52,
        ang,
        0,
      );
    }
    // Diagonal pilot bottom rail
    mainBatch.addBox('darkIron', 2.42, 0.10, 0.14, 0, TRAIN_RAIL_TOP_Y_M + 0.09, locoHalf + 0.28);

    // Cylindrical riveted boiler barrel + smokebox front
    mainBatch.addCylinder('boilerSteel', boilerR, boilerR * 1.03, boilerLen, isSoftwareGl ? 20 : 30, 0, boilerCenterY, boilerCenterZ, Math.PI / 2, 0, 0);
    // Smokebox nose cone & bolted door
    const smokeboxFrontZ = boilerCenterZ + boilerLen * 0.5;
    mainBatch.addCylinder('darkIron', boilerR * 0.88, boilerR, 0.34, 24, 0, boilerCenterY, smokeboxFrontZ + 0.14, Math.PI / 2, 0, 0);
    mainBatch.addCylinder('brass', 0.26, 0.26, 0.08, 16, 0, boilerCenterY, smokeboxFrontZ + 0.33, Math.PI / 2, 0, 0);

    // Polished brass boiler bands (5 rings)
    for (let b = 0; b < 5; b++) {
      const bz = boilerCenterZ - boilerLen * 0.4 + b * (boilerLen * 0.2);
      mainBatch.addCylinder('brass', boilerR + 0.025, boilerR + 0.025, 0.09, 24, 0, boilerCenterY, bz, Math.PI / 2, 0, 0);
    }

    // Flared smokestack, brass steam dome, sand dome, and bronze bell
    const stackZ = smokeboxFrontZ - 0.82;
    stackTopPos.set(0, boilerCenterY + boilerR + 0.82, stackZ);
    mainBatch.addCylinder('darkIron', 0.34, 0.24, 0.82, 18, 0, boilerCenterY + boilerR + 0.34, stackZ);
    mainBatch.addCylinder('brass', 0.38, 0.34, 0.14, 18, 0, boilerCenterY + boilerR + 0.74, stackZ);
    // Brass steam dome
    mainBatch.addCylinder('brass', 0.44, 0.48, 0.64, 18, 0, boilerCenterY + boilerR + 0.24, boilerCenterZ + 0.55);
    mainBatch.addCylinder('brass', 0.28, 0.44, 0.22, 18, 0, boilerCenterY + boilerR + 0.64, boilerCenterZ + 0.55);
    // Sand dome
    mainBatch.addCylinder('boilerSteel', 0.42, 0.46, 0.54, 18, 0, boilerCenterY + boilerR + 0.20, boilerCenterZ - 1.25);
    // Brass bell in yoke
    mainBatch.addCylinder('brass', 0.10, 0.21, 0.26, 14, 0, boilerCenterY + boilerR + 0.32, stackZ - 1.05);
    // Twin brass whistle chimes
    mainBatch.addCylinder('brass', 0.055, 0.055, 0.42, 10, 0.26, boilerCenterY + boilerR + 0.42, boilerCenterZ - 2.35);

    // Glowing Mars Headlamp mounted atop smokebox front
    mainBatch.addCylinder('darkIron', 0.24, 0.26, 0.36, 16, 0, boilerCenterY + 0.58, smokeboxFrontZ + 0.22, Math.PI / 2, 0, 0);
    mainBatch.addCylinder('brass', 0.26, 0.26, 0.06, 16, 0, boilerCenterY + 0.58, smokeboxFrontZ + 0.41, Math.PI / 2, 0, 0);
    mainBatch.addCylinder('headlamp', 0.21, 0.21, 0.04, 16, 0, boilerCenterY + 0.58, smokeboxFrontZ + 0.43, Math.PI / 2, 0, 0);

    // Side walkways, brass boiler handrails & twin steam cylinders at front
    for (const side of [-1, 1]) {
      mainBatch.addBox('darkIron', 0.42, 0.08, boilerLen + 0.4, side * 1.18, boilerCenterY - 0.58, boilerCenterZ - 0.1);
      mainBatch.addCylinder('brass', 0.025, 0.025, boilerLen, 8, side * (boilerR + 0.16), boilerCenterY + 0.26, boilerCenterZ, Math.PI / 2, 0, 0);
      // Heavy horizontal steam piston cylinder casting (front of driving wheels)
      mainBatch.addCylinder('boilerSteel', 0.38, 0.38, 1.24, 16, side * 1.16, driverHubY, 3.65, Math.PI / 2, 0, 0);
      mainBatch.addCylinder('brass', 0.40, 0.40, 0.08, 16, side * 1.16, driverHubY, 4.28, Math.PI / 2, 0, 0);
      // Slidebar guides for reciprocating crosshead
      mainBatch.addBox('steel', 0.07, 0.07, 1.48, side * 1.16, driverHubY + 0.16, 2.35);
      mainBatch.addBox('steel', 0.07, 0.07, 1.48, side * 1.16, driverHubY - 0.16, 2.35);
    }

    // Walk-in Heritage Engineer Cab at rear of boiler (-locoHalf to boiler rear)
    const cabZ = -locoHalf + 1.55;
    const cabLen = 2.95;
    const cabW = spec.carWidthM;
    const cabH = 2.62;
    mainBatch.addBox('interiorFloor', cabW - 0.18, 0.10, cabLen, 0, cabFloorY, cabZ);
    // Cab front bulkhead + boiler firebox backhead with glowing ember grate!
    mainBatch.addBox('bodyMain', cabW, cabH, 0.22, 0, deckY + cabH * 0.5, cabZ + cabLen * 0.5);
    mainBatch.addBox('darkIron', 1.48, 1.72, 0.52, 0, deckY + 0.94, cabZ + cabLen * 0.5 - 0.32);
    mainBatch.addBox('fireboxGlow', 0.64, 0.48, 0.10, 0, deckY + 0.56, cabZ + cabLen * 0.5 - 0.59);
    // Brass pressure gauge cluster & throttle quadrant inside cab
    mainBatch.addCylinder('brass', 0.14, 0.14, 0.08, 12, 0.48, deckY + 1.54, cabZ + cabLen * 0.5 - 0.58, Math.PI / 2, 0, 0);
    mainBatch.addBox('brass', 0.08, 0.42, 0.08, 0.72, deckY + 1.24, cabZ + cabLen * 0.5 - 0.65, -0.35, 0, 0);
    // Engineer & Fireman wooden cab seats
    mainBatch.addBox('seatFabric', 0.56, 0.44, 0.52, 0.96, cabFloorY + 0.34, cabZ - 0.22);
    mainBatch.addBox('seatFabric', 0.56, 0.44, 0.52, -0.96, cabFloorY + 0.34, cabZ - 0.22);

    // Cab side walls (right wall in cutawayBatch so Cutaway reveals engineer & glowing firebox!)
    for (const side of [-1, 1]) {
      const target = side === 1 ? cutawayBatch : mainBatch;
      const sx = side * (cabW * 0.5 - 0.08);
      target.addBox('bodyMain', 0.16, 1.05, cabLen, sx, deckY + 0.52, cabZ);
      target.addBox('bodyMain', 0.16, 0.55, cabLen, sx, deckY + cabH - 0.28, cabZ);
      target.addBox('bodyMain', 0.16, 1.04, 0.32, sx, deckY + 1.54, cabZ + cabLen * 0.5 - 0.18);
      target.addBox('bodyMain', 0.16, 1.04, 0.32, sx, deckY + 1.54, cabZ - cabLen * 0.5 + 0.18);
      target.addBox('glass', 0.04, 0.96, cabLen - 0.68, sx, deckY + 1.54, cabZ);
    }
    // Arched cab roof (in cutawayBatch!)
    cutawayBatch.addBox('roofDark', cabW + 0.24, 0.20, cabLen + 0.62, 0, deckY + cabH + 0.10, cabZ - 0.12);
    cutawayBatch.addBox('cabinLight', 0.36, 0.06, 0.82, 0, deckY + cabH - 0.06, cabZ);

    // 4-6-2 Pacific wheel arrangement: 2 leading bogie axles + 3 large driving axles + 1 trailing truck axle
    bogieWheelZs.push(4.55, 3.25, -4.55);
    steamDriverZs.push(1.52, -0.45, -2.42);

    // Build animated Walschaerts linkage meshes (left & right sides, 90° quartered)
    const rodMat = mats.steel;
    const sideRodLen = steamDriverZs[0] - steamDriverZs[2] + 0.26;
    const sideRodGeo = new THREE.BoxGeometry(0.06, 0.12, sideRodLen);
    const mainRodGeo = new THREE.BoxGeometry(0.065, 0.11, spec.mainRodLenM);
    const crossheadGeo = new THREE.BoxGeometry(0.18, 0.28, 0.36);
    disposablesGeo.push(sideRodGeo, mainRodGeo, crossheadGeo);

    const leftSideRod = new THREE.Mesh(sideRodGeo, rodMat);
    const rightSideRod = new THREE.Mesh(sideRodGeo, rodMat);
    const leftMainRod = new THREE.Mesh(mainRodGeo, rodMat);
    const rightMainRod = new THREE.Mesh(mainRodGeo, rodMat);
    const leftCrosshead = new THREE.Mesh(crossheadGeo, mats.brass);
    const rightCrosshead = new THREE.Mesh(crossheadGeo, mats.brass);
    [leftSideRod, rightSideRod, leftMainRod, rightMainRod, leftCrosshead, rightCrosshead].forEach((m) => {
      m.castShadow = true;
      m.receiveShadow = true;
      consistGroup.add(m);
    });
    steamLinkageRefs = {
      leftSideRod,
      rightSideRod,
      leftMainRod,
      rightMainRod,
      leftCrosshead,
      rightCrosshead,
      driverHubY,
      mainDriverZ: -0.45,
      cylinderX: TRAIN_STANDARD_GAUGE_M * 0.5 + 0.22,
    };

    // Coal Tender permanently coupled behind Pacific Steam Locomotive
    const tenderCenterZ = -locoHalf - couplerGap * 0.6 - tenderLen * 0.5;
    mainBatch.addBox('darkIron', 2.84, 0.32, tenderLen, 0, deckY - 0.12, tenderCenterZ);
    mainBatch.addBox('bodyMain', 2.80, 1.88, tenderLen - 0.24, 0, deckY + 0.96, tenderCenterZ);
    mainBatch.addBox('accent', 2.86, 0.10, tenderLen - 0.2, 0, deckY + 1.92, tenderCenterZ);
    // Faceted anthracite coal mound sitting inside tender bunker
    const coalGeo = new THREE.CylinderGeometry(0.95, 1.24, 0.68, 8);
    coalGeo.scale(1.0, 1.0, 1.85);
    coalGeo.translate(0, deckY + 2.12, tenderCenterZ + 0.25);
    mainBatch.add('coal', coalGeo);
    addBogieTruck(mainBatch, tenderCenterZ + 1.65, 2, 0.46, tenderWheelZs);
    addBogieTruck(mainBatch, tenderCenterZ - 1.65, 2, 0.46, tenderWheelZs);
    addKnuckleCoupler(mainBatch, tenderCenterZ - tenderLen * 0.5, -1);
    tailZ = tenderCenterZ - tenderLen * 0.5;

    // Live steam plume InstancedMesh (16 soft billowing puffs, excluded from solid collider bounds!)
    const puffGeo = new THREE.IcosahedronGeometry(0.32, 2);
    disposablesGeo.push(puffGeo);
    const puffMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f8fafc'),
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    disposablesMat.push(puffMat);
    steamPlumeInst = new THREE.InstancedMesh(puffGeo, puffMat, 16);
    steamPlumeInst.name = 'train_steam_plume';
    steamPlumeInst.userData.ignoreCollider = true;
    consistGroup.add(steamPlumeInst);

    // Engineer VRM seated anchors inside cab
    cabSeatPos = [0.92, cabFloorY + 0.60, cabZ - 0.20];
    handLPos = [0.68, cabFloorY + 1.05, cabZ + 0.34];
    handRPos = [0.96, cabFloorY + 1.02, cabZ + 0.36];
    footLPos = [0.78, cabFloorY + 0.08, cabZ + 0.26];
    footRPos = [1.04, cabFloorY + 0.08, cabZ + 0.26];
    lookTargetPos = [0.85, cabFloorY + 1.32, locoHalf + 4.5];
  } else if (archetype === 'bullet_shinkansen') {
    const floorY = TRAIN_RAIL_TOP_Y_M + 1.06;
    cabFloorY = floorY + 0.08;
    const carW = spec.carWidthM;
    const bodyH = 2.42;
    const noseLen = 4.65;
    const mainBodyLen = locoLen - noseLen;
    const mainBodyCenterZ = -noseLen * 0.5;

    // Underbody aerodynamic fairing skirts & twin high-speed bogies
    mainBatch.addBox('darkIron', carW * 0.94, 0.24, locoLen - 1.2, 0, floorY - 0.08, -0.4);
    addBogieTruck(mainBatch, mainBodyCenterZ + mainBodyLen * 0.34, 2, spec.wheelRadiusM, bogieWheelZs);
    addBogieTruck(mainBatch, mainBodyCenterZ - mainBodyLen * 0.34, 2, spec.wheelRadiusM, bogieWheelZs);

    // Sculpted aerodynamic Shinkansen duckbill nosecone at +Z
    const noseBaseZ = mainBodyCenterZ + mainBodyLen * 0.5 - 0.05;
    const noseGeo = buildBulletNoseGeometry(carW, bodyH + 0.22, noseLen);
    noseGeo.translate(0, floorY, noseBaseZ);
    mainBatch.add('bulletShell', noseGeo);

    // Signature E5 Hayabusa emerald-teal upper nose crest + wraparound dark cockpit visor + crimson speed ribbon
    mainBatch.addBox('accent', carW * 0.72, 0.22, noseLen * 0.56, 0, floorY + bodyH - 0.16, noseBaseZ + noseLen * 0.25, 0.30, 0, 0);
    mainBatch.addBox('glass', carW * 0.76, 0.52, 1.38, 0, floorY + 1.88, noseBaseZ + 1.05, 0.44, 0, 0);
    // Flush crimson-magenta E5 waist ribbon proud of nose flanks
    for (const side of [-1, 1]) {
      mainBatch.addBox('crimsonStripe', 0.06, 0.15, noseLen * 0.72, side * (carW * 0.46), floorY + 0.92, noseBaseZ + noseLen * 0.34, 0.08, -side * 0.14, 0);
      mainBatch.addBox('headlamp', 0.34, 0.16, 0.22, side * 0.68, floorY + 1.04, noseBaseZ + 2.55, 0.24, side * 0.22, 0);
    }

    // Main streamlined passenger & cab fuselage behind nosecone
    mainBatch.addBox('interiorFloor', carW - 0.26, 0.08, mainBodyLen - 0.2, 0, cabFloorY, mainBodyCenterZ);
    mainBatch.addBox('bulletShell', carW, bodyH, 0.22, 0, floorY + bodyH * 0.5, -locoHalf + 0.12);
    mainBatch.addBox('rubber', 1.24, 2.08, 0.34, 0, floorY + 1.08, -locoHalf - 0.12);

    // Side walls with recessed panoramic windows & sliding door cutouts
    const lowerH = 0.94;
    const winH = 0.86;
    const topH = bodyH - lowerH - winH;
    const doorZ = -locoHalf + 1.45;
    for (const side of [-1, 1]) {
      const target = side === 1 ? cutawayBatch : mainBatch;
      const sx = side * (carW * 0.5 - 0.09);
      target.addBox('bulletShell', 0.16, lowerH, mainBodyLen - 1.9, sx, floorY + lowerH * 0.5, mainBodyCenterZ + 0.95);
      target.addBox('accent', 0.17, topH, mainBodyLen, sx, floorY + bodyH - topH * 0.5, mainBodyCenterZ);
      target.addBox('crimsonStripe', 0.05, 0.15, mainBodyLen - 1.9, side * (carW * 0.5 + 0.01), floorY + lowerH - 0.06, mainBodyCenterZ + 0.95);

      const winSpan = mainBodyLen - 2.6;
      const startWZ = -locoHalf + 2.2;
      for (let w = 0; w <= 5; w++) {
        target.addBox('bulletShell', 0.16, winH + 0.04, 0.24, sx, floorY + lowerH + winH * 0.5, startWZ + (w / 5) * winSpan);
      }
      target.addBox('glass', 0.04, winH - 0.06, winSpan - 0.1, side * (carW * 0.5 - 0.10), floorY + lowerH + winH * 0.5, startWZ + winSpan * 0.5);

      slidingDoorDefs.push({
        x: side * (carW * 0.5 - 0.04),
        y: floorY + 1.04,
        z: doorZ,
        openDirZ: 1,
        side,
        width: 0.96,
        height: 2.0,
      });
    }

    // Streamlined roof crown (in cutawayBatch)
    cutawayBatch.addBox('accent', carW * 0.92, 0.24, mainBodyLen, 0, floorY + bodyH + 0.10, mainBodyCenterZ);
    cutawayBatch.addBox('bulletShell', carW * 0.52, 0.14, mainBodyLen * 0.92, 0, floorY + bodyH + 0.24, mainBodyCenterZ);
    cutawayBatch.addBox('cabinLight', 0.34, 0.06, mainBodyLen - 1.2, 0, floorY + bodyH - 0.06, mainBodyCenterZ);

    // Engineer cockpit console & driver seat inside forward cab
    const cockpitZ = mainBodyCenterZ + mainBodyLen * 0.5 - 0.35;
    mainBatch.addBox('darkIron', 1.62, 0.86, 0.64, 0, cabFloorY + 0.44, cockpitZ + 0.65);
    mainBatch.addBox('cabinLight', 0.72, 0.24, 0.08, 0, cabFloorY + 0.88, cockpitZ + 0.38, -0.35, 0, 0);
    mainBatch.addBox('seatFabric', 0.58, 0.44, 0.54, 0, cabFloorY + 0.36, cockpitZ - 0.18);

    // Interior passenger rows behind cab bulkhead
    for (let r = 0; r < 5; r++) {
      const sz = -locoHalf + 2.55 + r * 1.15;
      for (const sx of [-0.94, 0.94]) {
        seatMatrices.push(new THREE.Matrix4().makeTranslation(sx, cabFloorY + 0.44, sz));
      }
    }

    // Articulated Scissor Roof Pantograph mounted on cutawayGroup so it never floats when roof opens!
    const pantoBaseY = floorY + bodyH + 0.34;
    const pantoZ = -locoHalf + 3.4;
    const pantoRoot = new THREE.Group();
    pantoRoot.name = 'train_roof_pantograph';
    pantoRoot.position.set(0, pantoBaseY, pantoZ);
    cutawayGroup.add(pantoRoot);

    const insGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.18, 10);
    const armGeo = new THREE.BoxGeometry(0.08, 0.07, 1.38);
    const headGeo = new THREE.BoxGeometry(1.48, 0.06, 0.22);
    disposablesGeo.push(insGeo, armGeo, headGeo);

    for (const ix of [-0.36, 0.36]) {
      const ins = new THREE.Mesh(insGeo, mats.bulletShell);
      ins.position.set(ix, 0.05, 0);
      pantoRoot.add(ins);
    }

    const lowerArm = new THREE.Group();
    lowerArm.position.set(0, 0.14, 0.24);
    const lowerMesh = new THREE.Mesh(armGeo, mats.steel);
    lowerMesh.position.set(0, 0, -0.68);
    lowerArm.add(lowerMesh);
    pantoRoot.add(lowerArm);

    const upperArm = new THREE.Group();
    upperArm.position.set(0, 0, -1.36);
    const upperMesh = new THREE.Mesh(armGeo, mats.accent);
    upperMesh.position.set(0, 0, 0.68);
    upperArm.add(upperMesh);
    lowerArm.add(upperArm);

    const head = new THREE.Group();
    head.position.set(0, 0, 1.36);
    const headMesh = new THREE.Mesh(headGeo, mats.darkIron);
    head.add(headMesh);
    upperArm.add(head);

    pantographRefs = { lowerArm, upperArm, head, baseY: pantoBaseY };
    addKnuckleCoupler(mainBatch, -locoHalf, -1);

    cabSeatPos = [0.0, cabFloorY + 0.62, cockpitZ - 0.16];
    handLPos = [-0.32, cabFloorY + 0.94, cockpitZ + 0.34];
    handRPos = [0.32, cabFloorY + 0.94, cockpitZ + 0.34];
    footLPos = [-0.22, cabFloorY + 0.08, cockpitZ + 0.32];
    footRPos = [0.22, cabFloorY + 0.08, cockpitZ + 0.32];
    lookTargetPos = [0.0, cabFloorY + 1.32, locoHalf + 4.5];
  } else {
    // ============================================================================
    // ARCHETYPE 2: SD70-ACe HEAVY DIESEL-ELECTRIC FREIGHT LOCOMOTIVE (Co-Co)
    // ============================================================================
    const deckY = TRAIN_RAIL_TOP_Y_M + 1.32;
    cabFloorY = deckY + 0.10;
    const carW = spec.carWidthM;

    // Heavy welded steel underframe sill, 5,000-gal belly fuel tank & twin Co-Co triple-axle bogies!
    mainBatch.addBox('darkIron', carW, 0.34, locoLen, 0, deckY - 0.14, 0);
    mainBatch.addBox('darkIron', 2.24, 0.78, 4.6, 0, deckY - 0.66, -0.35);
    // Snowplow pilot & front/rear AAR Type-E knuckle couplers
    mainBatch.addBox('darkIron', 2.74, 0.66, 0.36, 0, TRAIN_RAIL_TOP_Y_M + 0.56, locoHalf + 0.05, 0.25, 0, 0);
    addKnuckleCoupler(mainBatch, locoHalf, 1);
    addKnuckleCoupler(mainBatch, -locoHalf, -1);

    addBogieTruck(mainBatch, 4.35, 3, spec.wheelRadiusM, bogieWheelZs);
    addBogieTruck(mainBatch, -4.35, 3, spec.wheelRadiusM, bogieWheelZs);

    // Wide-Nose Safety Cab at front (+Z) — High-Contrast Armour Safety Yellow & Crimson Heritage Livery
    const cabZ = 4.15;
    const cabLen = 2.65;
    const cabH = 2.72;
    mainBatch.addBox('interiorFloor', carW - 0.24, 0.08, cabLen, 0, cabFloorY, cabZ);
    // Short angled nose hood ahead of windshield (Armour Yellow + Crimson hazard band + glowing nose headlamp)
    mainBatch.addBox('safetyYellow', carW * 0.94, 1.48, 1.72, 0, deckY + 0.74, cabZ + cabLen * 0.5 + 0.84);
    mainBatch.addBox('crimsonStripe', carW * 0.97, 0.22, 1.78, 0, deckY + 0.42, cabZ + cabLen * 0.5 + 0.84);
    // Front angled windshields + upper headlight visor & numberboards
    mainBatch.addBox('glass', carW * 0.84, 0.88, 0.16, 0, deckY + 1.94, cabZ + cabLen * 0.5 + 0.06, -0.22, 0, 0);
    mainBatch.addBox('safetyYellow', carW, 0.42, 0.48, 0, deckY + cabH - 0.18, cabZ + cabLen * 0.5 + 0.05);
    mainBatch.addBox('headlamp', 0.48, 0.20, 0.10, 0, deckY + cabH - 0.18, cabZ + cabLen * 0.5 + 0.31);
    mainBatch.addBox('cabinLight', 0.52, 0.16, 0.08, -0.88, deckY + cabH - 0.18, cabZ + cabLen * 0.5 + 0.30);
    mainBatch.addBox('cabinLight', 0.52, 0.16, 0.08, 0.88, deckY + cabH - 0.18, cabZ + cabLen * 0.5 + 0.30);

    // Twin front Ditch Lights (flash alternatingly when K5LA airhorn sounds!)
    mainBatch.addBox('ditchLightL', 0.24, 0.24, 0.16, -0.96, deckY + 0.28, locoHalf - 0.10);
    mainBatch.addBox('ditchLightR', 0.24, 0.24, 0.16, 0.96, deckY + 0.28, locoHalf - 0.10);

    // Cab side walls & roof (right side + roof in cutawayBatch)
    for (const side of [-1, 1]) {
      const target = side === 1 ? cutawayBatch : mainBatch;
      const sx = side * (carW * 0.5 - 0.09);
      target.addBox('safetyYellow', 0.16, 1.38, cabLen, sx, deckY + 0.69, cabZ);
      target.addBox('crimsonStripe', 0.18, 0.18, cabLen + 0.02, sx, deckY + 0.42, cabZ);
      target.addBox('safetyYellow', 0.16, 0.46, cabLen, sx, deckY + cabH - 0.23, cabZ);
      target.addBox('glass', 0.04, 0.88, cabLen - 0.54, sx, deckY + 1.82, cabZ);
    }
    cutawayBatch.addBox('roofDark', carW + 0.10, 0.18, cabLen + 0.2, 0, deckY + cabH + 0.09, cabZ);
    // Nathan K5LA 5-chime roof airhorn cluster + amber beacon
    for (let h = -2; h <= 2; h++) {
      cutawayBatch.addCylinder('brass', 0.045, 0.025, 0.34 + Math.abs(h) * 0.06, 8, h * 0.11, deckY + cabH + 0.28, cabZ - 0.15, Math.PI / 2, 0, 0);
    }
    // Cab interior engineer stand & seat
    mainBatch.addBox('darkIron', 1.48, 0.92, 0.56, 0.42, cabFloorY + 0.46, cabZ + 0.65);
    mainBatch.addBox('seatFabric', 0.56, 0.44, 0.52, 0.82, cabFloorY + 0.36, cabZ - 0.15);

    // Long Hood Prime Mover Engine Carbody (narrower than deck so side safety walkways exist!)
    const hoodLen = 9.45;
    const hoodZ = -2.05;
    const hoodW = 2.08;
    const hoodH = 2.64;
    // Internal V16 710G3C Diesel Prime Mover engine block (revealed when Cutaway opens!)
    mainBatch.addBox('darkIron', 1.34, 1.56, 5.4, 0, deckY + 0.86, hoodZ + 0.4);
    for (let cyl = 0; cyl < 8; cyl++) {
      const cz = hoodZ - 1.6 + cyl * 0.58;
      mainBatch.addCylinder('steel', 0.14, 0.14, 0.58, 8, -0.38, deckY + 1.82, cz, 0, 0, 0.36);
      mainBatch.addCylinder('steel', 0.14, 0.14, 0.58, 8, 0.38, deckY + 1.82, cz, 0, 0, -0.36);
    }
    // Outer carbody long hood shell (top & right panels in cutawayBatch!)
    mainBatch.addBox('bodyMain', 0.14, hoodH, hoodLen, -hoodW * 0.5, deckY + hoodH * 0.5, hoodZ);
    cutawayBatch.addBox('bodyMain', 0.14, hoodH, hoodLen, hoodW * 0.5, deckY + hoodH * 0.5, hoodZ);
    cutawayBatch.addBox('roofDark', hoodW + 0.08, 0.18, hoodLen, 0, deckY + hoodH + 0.08, hoodZ);
    mainBatch.addBox('bodyMain', hoodW, hoodH, 0.18, 0, deckY + hoodH * 0.5, hoodZ - hoodLen * 0.5);
    // Flared rear radiator wings & exhaust stack
    cutawayBatch.addBox('bodyMain', carW * 0.88, 0.92, 3.35, 0, deckY + hoodH - 0.42, hoodZ - hoodLen * 0.5 + 1.75);
    cutawayBatch.addBox('darkIron', 0.56, 0.28, 0.95, 0, deckY + hoodH + 0.24, hoodZ + 1.15);

    // Side safety walkway handrails (amber safety steel stanchions + top rail)
    for (const side of [-1, 1]) {
      const rx = side * (carW * 0.5 - 0.08);
      mainBatch.addCylinder('accent', 0.028, 0.028, hoodLen + 0.6, 8, rx, deckY + 1.06, hoodZ - 0.1, Math.PI / 2, 0, 0);
      for (let st = 0; st <= 6; st++) {
        const stz = hoodZ - hoodLen * 0.5 + st * (hoodLen / 6);
        mainBatch.addCylinder('accent', 0.024, 0.024, 1.06, 6, rx, deckY + 0.53, stz);
      }
    }

    cabSeatPos = [0.82, cabFloorY + 0.62, cabZ - 0.14];
    handLPos = [0.56, cabFloorY + 0.98, cabZ + 0.34];
    handRPos = [0.92, cabFloorY + 0.98, cabZ + 0.34];
    footLPos = [0.68, cabFloorY + 0.08, cabZ + 0.32];
    footRPos = [0.96, cabFloorY + 0.08, cabZ + 0.32];
    lookTargetPos = [0.78, cabFloorY + 1.38, locoHalf + 4.5];
  }

  // ============================================================================
  // ADD COUPLED COACHES / INTERMODAL CARS (0, 1, or 2 cars)
  // ============================================================================
  let cursorTailZ = tailZ;
  for (let c = 0; c < coupledCars; c++) {
    const coachCenterZ = cursorTailZ - couplerGap - coachLen * 0.5;
    addCoupledCar(
      mainBatch,
      cutawayBatch,
      archetype,
      coachCenterZ,
      coachLen,
      spec.carWidthM,
      bogieWheelZs,
      seatMatrices,
      slidingDoorDefs,
    );
    if (c === 0 && archetype !== 'diesel_freight') {
      passengerSeatPos = [-0.94, TRAIN_RAIL_TOP_Y_M + 1.62, coachCenterZ];
    }
    cursorTailZ = coachCenterZ - coachLen * 0.5;
  }

  // ============================================================================
  // STANDARD-GAUGE BALLASTED TRACK BED (1.435 m)
  // ============================================================================
  const consistStartZ = frontZ + 0.9;
  const consistEndZ = cursorTailZ - 1.4;
  const trackLenM = consistStartZ - consistEndZ;
  const trackCenterZ = (consistStartZ + consistEndZ) * 0.5;
  if (trackVisible) {
    addStandardGaugeTrack(
      consistGroup,
      mainBatch,
      trackCenterZ,
      trackLenM,
      archetype === 'bullet_shinkansen',
      mats,
      disposablesGeo,
    );
  }

  // Flush batched static & cutaway geometry (huge detail in tiny draw-call count!)
  mainBatch.flush(consistGroup, mats, disposablesGeo, true);
  cutawayBatch.flush(cutawayGroup, mats, disposablesGeo, true);

  // ============================================================================
  // INSTANCED PASSENGER SEATS (1 single draw call for all coaches!)
  // ============================================================================
  if (seatMatrices.length > 0) {
    const cushion = new THREE.BoxGeometry(0.68, 0.14, 0.52);
    cushion.translate(0, -0.14, 0);
    const backrest = new THREE.BoxGeometry(0.68, 0.68, 0.12);
    backrest.translate(0, 0.24, -0.20);
    const seatMerged = mergeGeometries([normalizeGeo(cushion), normalizeGeo(backrest)], false);
    cushion.dispose();
    backrest.dispose();
    if (seatMerged) {
      disposablesGeo.push(seatMerged);
      const seatInst = new THREE.InstancedMesh(seatMerged, mats.seatFabric, seatMatrices.length);
      seatInst.name = 'train_passenger_seats';
      seatInst.castShadow = true;
      seatInst.receiveShadow = true;
      seatMatrices.forEach((m, idx) => seatInst.setMatrixAt(idx, m));
      seatInst.instanceMatrix.needsUpdate = true;
      seatInst.computeBoundingBox();
      seatInst.computeBoundingSphere();
      consistGroup.add(seatInst);
    }
  }

  // ============================================================================
  // SPINNING FLANGED WHEELSETS (Instanced per wheel size -> ~3 draw calls total!)
  // ============================================================================
  interface WheelInstancePool {
    inst: THREE.InstancedMesh;
    radius: number;
    zs: number[];
    y: number;
  }
  const wheelPools: WheelInstancePool[] = [];
  const initWheelMat = new THREE.Matrix4();

  const registerWheelPool = (name: string, zs: number[], radius: number, spoked: boolean): void => {
    if (zs.length === 0) return;
    const geo = buildWheelsetGeometry(radius, spoked, isSoftwareGl);
    disposablesGeo.push(geo);
    const inst = new THREE.InstancedMesh(geo, mats.steel, zs.length);
    inst.name = name;
    inst.castShadow = true;
    inst.receiveShadow = true;
    const wy = TRAIN_RAIL_TOP_Y_M + radius;
    zs.forEach((wz, idx) => {
      initWheelMat.makeTranslation(0, wy, wz);
      inst.setMatrixAt(idx, initWheelMat);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingBox();
    inst.computeBoundingSphere();
    consistGroup.add(inst);
    wheelPools.push({ inst, radius, zs, y: wy });
  };

  registerWheelPool('train_steam_drivers', steamDriverZs, spec.wheelRadiusM, true);
  registerWheelPool('train_tender_wheelsets', tenderWheelZs, 0.46, false);
  const bogieRad = archetype === 'bullet_shinkansen' ? 0.43 : archetype === 'diesel_freight' ? spec.wheelRadiusM : 0.48;
  registerWheelPool('train_bogie_wheelsets', bogieWheelZs, bogieRad, false);

  // ============================================================================
  // ANIMATED SLIDING PASSENGER DOORS
  // ============================================================================
  const slidingDoors: Array<{ mesh: THREE.Mesh; baseZ: number; openDirZ: number; side: number; baseX: number }> = [];
  if (slidingDoorDefs.length > 0) {
    const doorGeo = new THREE.BoxGeometry(0.08, 2.0, 0.94);
    disposablesGeo.push(doorGeo);
    const doorMat = archetype === 'bullet_shinkansen' ? mats.accent : mats.brass;
    slidingDoorDefs.forEach((def, idx) => {
      const mesh = new THREE.Mesh(doorGeo, doorMat);
      mesh.name = `train_sliding_door_${idx}`;
      mesh.position.set(def.x, def.y, def.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      tagInteractivePart(mesh, {
        partId: `train_door_${idx}`,
        label: 'Sliding Passenger Door',
        roleSummary: 'Pneumatic pocket-sliding vestibule entry leaf with traction interlock.',
        materialSpec: 'Powder-coated aluminum-steel composite leaf with tempered glass core.',
        loadOrRatingSpec: 'EN 14752 Rail Boarding Door · 0.86 m clear slide stroke',
        proceduralGeometryNote: 'Beveled vestibule leaf animated smoothly along ±Z rail axis.',
        realWorldMechanismNote: 'Opening passenger doors automatically engages service braking and traction cutoff.',
        joint: {
          jointId: `train_door_slide_${idx}`,
          kind: 'slide',
          axis: [0, 0, def.openDirZ],
          pivotLocal: [def.x, def.y, def.z],
          minLimit: 0,
          maxLimit: 0.86,
          currentValue: 0,
          dispatchActionId: 'toggle_doors',
          actionLabel: 'Open / Close Doors',
        },
      });
      consistGroup.add(mesh);
      slidingDoors.push({
        mesh,
        baseZ: def.z,
        openDirZ: def.openDirZ,
        side: def.side,
        baseX: def.x,
      });
    });
  }

  // Position steam Walschaerts linkage & pantograph BEFORE grounding so solidBox.min.y reflects exact assembled bounds!
  if (steamLinkageRefs) {
    const { leftSideRod, rightSideRod, leftMainRod, rightMainRod, leftCrosshead, rightCrosshead, driverHubY, mainDriverZ, cylinderX } = steamLinkageRefs;
    const poseR = computeWalschaertsLinkage(0, spec.crankRadiusM, spec.mainRodLenM);
    const poseL = computeWalschaertsLinkage(Math.PI * 0.5, spec.crankRadiusM, spec.mainRodLenM);
    rightSideRod.position.set(cylinderX, driverHubY + poseR.crankPinY, mainDriverZ + poseR.crankPinZ);
    leftSideRod.position.set(-cylinderX, driverHubY + poseL.crankPinY, mainDriverZ + poseL.crankPinZ);
    rightMainRod.position.set(cylinderX + 0.06, driverHubY + poseR.mainRodMidY, mainDriverZ + poseR.mainRodMidZ);
    rightMainRod.rotation.x = -poseR.mainRodPitchRad;
    leftMainRod.position.set(-cylinderX - 0.06, driverHubY + poseL.mainRodMidY, mainDriverZ + poseL.mainRodMidZ);
    leftMainRod.rotation.x = -poseL.mainRodPitchRad;
    rightCrosshead.position.set(cylinderX + 0.06, driverHubY, mainDriverZ + poseR.crossheadZ);
    leftCrosshead.position.set(-cylinderX - 0.06, driverHubY, mainDriverZ + poseL.crossheadZ);
  }
  if (pantographRefs) {
    const lowerPitch = 0.86;
    pantographRefs.lowerArm.rotation.x = -lowerPitch;
    pantographRefs.upperArm.rotation.x = lowerPitch * 2.0;
    pantographRefs.head.rotation.x = -lowerPitch;
  }

  // ============================================================================
  // CENTER & GROUND CONSIST PRECISELY AT y = 0, x = 0, z = 0
  // ============================================================================
  root.updateMatrixWorld(true);
  const solidBox = new THREE.Box3();
  consistGroup.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.userData.ignoreCollider) {
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        const im = obj as THREE.InstancedMesh;
        im.computeBoundingBox();
        if (im.boundingBox) solidBox.union(im.boundingBox.clone().applyMatrix4(im.matrixWorld));
      } else {
        const m = obj as THREE.Mesh;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) solidBox.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
      }
    }
  });
  const boxCenter = new THREE.Vector3();
  solidBox.getCenter(boxCenter);
  const shiftX = -boxCenter.x;
  const shiftY = -solidBox.min.y;
  const shiftZ = -boxCenter.z;
  consistGroup.position.set(shiftX, shiftY, shiftZ);
  root.updateMatrixWorld(true);

  const shiftPt = (p: [number, number, number]): [number, number, number] => [
    Number((p[0] + shiftX).toFixed(4)),
    Number((p[1] + shiftY).toFixed(4)),
    Number((p[2] + shiftZ).toFixed(4)),
  ];

  // ============================================================================
  // VRM 1.0 ENGINEER & PASSENGER ANCHORS + PART SOCKETS
  // ============================================================================
  const rawVrmAnchors: VrmAnchor[] = [
    {
      id: 'train_engineer_sit',
      role: 'sit_bone',
      label: 'Locomotive Engineer Seat',
      position: shiftPt(cabSeatPos),
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'train_throttle_hand_l',
      role: 'hand_grip_l',
      label: 'Air Brake / Reverser Lever (Left)',
      position: shiftPt(handLPos),
      rotationEuler: [0, 0, 0],
      gripPose: 'power_grip',
    },
    {
      id: 'train_throttle_hand_r',
      role: 'hand_grip_r',
      label: 'Notch Throttle Regulator (Right)',
      position: shiftPt(handRPos),
      rotationEuler: [0, 0, 0],
      gripPose: 'power_grip',
    },
    {
      id: 'train_cab_foot_l',
      role: 'foot_rest_l',
      label: 'Cab Deck Left Footrest',
      position: shiftPt(footLPos),
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'train_cab_foot_r',
      role: 'foot_rest_r',
      label: 'Cab Deck Right Footrest',
      position: shiftPt(footRPos),
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'train_track_look_ahead',
      role: 'look_target',
      label: 'Forward Signal Gaze Target',
      position: shiftPt(lookTargetPos),
      rotationEuler: [0, 0, 0],
    },
  ];
  if (passengerSeatPos) {
    rawVrmAnchors.push({
      id: 'train_passenger_sit',
      role: 'passenger_sit_bone',
      label: 'Coach Parlor Passenger Seat',
      position: shiftPt(passengerSeatPos),
      rotationEuler: [0, 0, 0],
    });
  }
  const vrmAnchors: VrmAnchor[] = rawVrmAnchors.map((a) => ({
    ...a,
    kinematicConstraint: a.kinematicConstraint ?? getDefaultKinematicConstraint(a.role, a.gripPose),
  }));

  const couplerY = TRAIN_RAIL_TOP_Y_M + TRAIN_COUPLER_HEIGHT_ABOVE_RAIL_M;
  const partSockets: PartSocket[] = [
    {
      id: 'train_loco_coupler_rear',
      socketId: 'aar_knuckle_coupler',
      role: 'receptacle',
      label: 'Rear AAR Type-E Knuckle Coupler',
      protocol: 'AAR Type-E Automatic Rail Coupler (1.435 m Gauge)',
      position: shiftPt([0, couplerY, cursorTailZ - 0.35]),
      axis: [0, 0, -1],
      rotationEuler: [0, Math.PI, 0],
      connectsToId: 'train_passenger_coach_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
    {
      id: 'train_loco_coupler_front',
      socketId: 'aar_knuckle_coupler',
      role: 'plug',
      label: 'Front Pilot Knuckle Coupler',
      protocol: 'AAR Type-E Automatic Rail Coupler (1.435 m Gauge)',
      position: shiftPt([0, couplerY, locoHalf + 0.35]),
      axis: [0, 0, 1],
      rotationEuler: [0, 0, 0],
      connectsToId: 'train_passenger_coach_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
  ];

  // ============================================================================
  // LIVE SIMULATION STATE & INTERACTIVE BRIDGE
  // ============================================================================
  let simState = createInitialTrainState(archetype, initialCutaway);
  const tempMat = new THREE.Matrix4();
  const tempPos = new THREE.Vector3();
  const tempScale = new THREE.Vector3(1, 1, 1);
  const tempQuat = new THREE.Quaternion();
  const wheelAxisX = new THREE.Vector3(1, 0, 0);

  const applyVisualState = (elapsed: number, explodeM: number): void => {
    // 1. Spin all flanged instanced wheelsets at exact wheel circumference ratio
    for (const pool of wheelPools) {
      const ratio = spec.wheelRadiusM / Math.max(0.2, pool.radius);
      tempQuat.setFromAxisAngle(wheelAxisX, simState.wheelPhaseRad * ratio);
      tempScale.set(1, 1, 1);
      for (let i = 0; i < pool.zs.length; i++) {
        tempPos.set(0, pool.y, pool.zs[i]);
        tempMat.compose(tempPos, tempQuat, tempScale);
        pool.inst.setMatrixAt(i, tempMat);
      }
      pool.inst.instanceMatrix.needsUpdate = true;
    }
    tempQuat.identity();

    // 2. Steam Walschaerts linkage (exact analytical slider-crank, 90° left/right quartering)
    if (steamLinkageRefs) {
      const { leftSideRod, rightSideRod, leftMainRod, rightMainRod, leftCrosshead, rightCrosshead, driverHubY, mainDriverZ, cylinderX } = steamLinkageRefs;
      const poseR = computeWalschaertsLinkage(simState.wheelPhaseRad, spec.crankRadiusM, spec.mainRodLenM);
      const poseL = computeWalschaertsLinkage(simState.wheelPhaseRad + Math.PI * 0.5, spec.crankRadiusM, spec.mainRodLenM);

      rightSideRod.position.set(cylinderX, driverHubY + poseR.crankPinY, mainDriverZ + poseR.crankPinZ);
      leftSideRod.position.set(-cylinderX, driverHubY + poseL.crankPinY, mainDriverZ + poseL.crankPinZ);

      rightMainRod.position.set(cylinderX + 0.06, driverHubY + poseR.mainRodMidY, mainDriverZ + poseR.mainRodMidZ);
      rightMainRod.rotation.x = -poseR.mainRodPitchRad;
      leftMainRod.position.set(-cylinderX - 0.06, driverHubY + poseL.mainRodMidY, mainDriverZ + poseL.mainRodMidZ);
      leftMainRod.rotation.x = -poseL.mainRodPitchRad;

      rightCrosshead.position.set(cylinderX + 0.06, driverHubY, mainDriverZ + poseR.crossheadZ);
      leftCrosshead.position.set(-cylinderX - 0.06, driverHubY, mainDriverZ + poseL.crossheadZ);
    }

    // 3. Steam locomotive billowing volumetric exhaust plume (parabolic arc + organic curl + smooth dissipation)
    if (steamPlumeInst) {
      const steamVigour = 0.48 + (simState.throttleNotch / 8) * 0.85 + (simState.hornActiveSec > 0 ? 0.65 : 0);
      const windTrail = 0.95 + Math.abs(simState.speedKmh) * 0.048;
      for (let i = 0; i < steamPlumeInst.count; i++) {
        const phase = (elapsed * (0.36 + steamVigour * 0.28) + i / steamPlumeInst.count) % 1;
        const swirl = Math.sin(elapsed * 2.2 + i * 1.35) * 0.28 * phase;
        const jitterX = (hash01(`spx_${i}`, recipe.seed) - 0.5) * 0.55 * phase + swirl;
        const jitterY = (hash01(`spy_${i}`, recipe.seed) - 0.5) * 0.26 * phase;
        // Parabolic rise that arcs gently backwards over the boiler and tender
        const py = stackTopPos.y + 0.12 + Math.pow(phase, 0.68) * (1.55 + steamVigour * 0.95) + jitterY;
        const pz = stackTopPos.z - Math.pow(phase, 1.15) * windTrail * 3.1;
        // Billows up smoothly, then fades/dissipates cleanly near phase = 1.0
        const envelope = Math.sin(Math.min(1, phase) * Math.PI * 0.88) * (1.0 - Math.pow(phase, 3.2) * 0.72);
        const sc = Math.max(0.18, (0.38 + envelope * 1.55) * (0.72 + steamVigour * 0.36));
        tempPos.set(stackTopPos.x + jitterX, py, pz);
        tempScale.set(sc * 1.12, sc * 0.82, sc * 1.32);
        tempMat.compose(tempPos, tempQuat, tempScale);
        steamPlumeInst.setMatrixAt(i, tempMat);
      }
      steamPlumeInst.instanceMatrix.needsUpdate = true;
    }

    // 4. Shinkansen articulated scissor pantograph raise/lower
    if (pantographRefs) {
      const p = simState.pantographDeploy01;
      const lowerPitch = 0.14 + p * 0.72;
      pantographRefs.lowerArm.rotation.x = -lowerPitch;
      pantographRefs.upperArm.rotation.x = lowerPitch * 2.0;
      pantographRefs.head.rotation.x = -lowerPitch;
    }

    // 5. Sliding passenger doors smooth open/close (hide cutaway-side doors when cutaway sidewall is removed)
    const cutawayHidden = simState.cutawayOpen && explodeM <= 0.02;
    for (const d of slidingDoors) {
      const slide = simState.doorOpen01 * 0.86;
      const popOut = Math.sin(Math.min(1, simState.doorOpen01 * 3.0) * Math.PI * 0.5) * 0.05;
      d.mesh.position.set(d.baseX + d.side * popOut, d.mesh.position.y, d.baseZ + d.openDirZ * slide);
      d.mesh.visible = !(d.side === 1 && cutawayHidden);
    }

    // 6. Cutaway roof/sidewall reveal + explodeM anatomy lift
    const liftY = (simState.cutawayOpen ? 2.4 : 0) + explodeM * 2.6;
    cutawayGroup.position.y = liftY;
    cutawayGroup.visible = !cutawayHidden;

    // 7. Dynamic headlamps, alternating freight ditch lights on horn blast & roaring coal firebox
    mats.headlamp.emissiveIntensity = simState.headlightOn ? 2.4 * headlightScale : 0.05;
    if (archetype === 'diesel_freight') {
      const flash = simState.hornActiveSec > 0 ? Math.sin(elapsed * 14.0) : 0;
      mats.ditchLightL.emissiveIntensity = simState.headlightOn
        ? (simState.hornActiveSec > 0 ? (flash > 0 ? 3.2 : 0.25) : 1.5) * headlightScale
        : 0.05;
      mats.ditchLightR.emissiveIntensity = simState.headlightOn
        ? (simState.hornActiveSec > 0 ? (flash <= 0 ? 3.2 : 0.25) : 1.5) * headlightScale
        : 0.05;
    }
    if (archetype === 'steam_pacific') {
      const stokePulse = simState.fireboxStokeSec > 0 ? 1.8 : 0;
      mats.fireboxGlow.emissiveIntensity = 2.4 + stokePulse + Math.sin(elapsed * 7.5) * 0.35;
    }
  };

  // Run one initial pose pass so initial render has exact linkage, pantograph, and plume positions
  applyVisualState(0, 0);

  const getOverlaySnapshot = (): TrainOpsOverlaySnapshot => ({
    kind: 'train_ops',
    archetype: simState.archetype,
    archetypeLabel: spec.label,
    designation: spec.designation,
    propulsionLabel: spec.propulsionLabel,
    speedKmh: simState.speedKmh,
    maxSpeedKmh: spec.maxSpeedKmh,
    throttleNotch: simState.throttleNotch,
    reverser: simState.reverser,
    brakeMode: simState.brakeMode,
    tractiveEffortKn: simState.tractiveEffortKn,
    brakePipePsi: Math.round(simState.brakePipePsi),
    boilerPsi: Math.round(simState.boilerPsi),
    boilerWaterPct: Math.round(simState.boilerWaterPct),
    catenaryKv: Number(simState.catenaryKv.toFixed(1)),
    dieselRpm: Math.round(simState.dieselRpm),
    pantographRaised: simState.pantographRaised,
    doorsOpen: simState.doorsOpen,
    headlightOn: simState.headlightOn,
    cutawayOpen: simState.cutawayOpen,
    coupledCars,
    hornActive: simState.hornActiveSec > 0,
    odometerKm: simState.odometerKm,
    trackGaugeMm: Math.round(TRAIN_STANDARD_GAUGE_M * 1000),
    lastEvent: simState.lastEvent,
  });

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: true,
    interactiveBridge: {
      getState: getOverlaySnapshot,
      dispatchAction: (action: string) => {
        const res = dispatchTrainAction(simState, action);
        simState = res.next;
        if (res.triggerHorn) {
          foleySynth.playTrainHorn(simState.archetype);
        }
        if (res.triggerBell) {
          foleySynth.playTrainBell();
        }
        applyVisualState(0.5, 0);
        return res.toast ? { toast: res.toast } : undefined;
      },
      handlePointerHit: (hit: THREE.Intersection) => {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          const action = obj.userData?.interactivePart?.joint?.dispatchActionId as string | undefined;
          if (action) {
            const res = dispatchTrainAction(simState, action);
            simState = res.next;
            return { handled: true, toast: res.toast };
          }
          obj = obj.parent;
        }
        return { handled: false };
      },
      handleKeyDown: (key: string) => {
        if (key === 'h' || key === 'H') {
          const res = dispatchTrainAction(simState, 'blow_horn');
          simState = res.next;
          foleySynth.playTrainHorn(simState.archetype);
          return { handled: true, toast: res.toast };
        }
        return { handled: false };
      },
    },
    update: (dt: number, elapsed: number, explodeM: number) => {
      stepTrainSim(simState, dt, coupledCars);
      applyVisualState(elapsed, explodeM);
    },
    dispose: () => {
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
      disposablesTex.forEach((t) => t.dispose());
    },
  };
}

/**
 * Standalone Modular Express Passenger Coach Sub-Part (`train_passenger_coach_v1`)
 * with dual AAR Type-E knuckle coupler PartSockets, walkable interior saloon & sliding doors.
 */
export function generatePassengerCoachSubpart(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const gp = recipe.geometryParams;
  const archetype = resolveTrainArchetype(gp.archetype ?? 0);
  const spec = TRAIN_SPECS[archetype === 'diesel_freight' ? 'steam_pacific' : archetype];
  const coachLen = Math.max(9.0, Math.min(15.0, gp.coachLengthM ?? 11.4));
  const initialCutaway = (gp.cutaway ?? 0) >= 0.5;

  const root = new THREE.Group();
  root.name = 'train_passenger_coach_root';
  const carGroup = new THREE.Group();
  carGroup.name = 'train_coach_group';
  root.add(carGroup);

  const disposablesGeo: THREE.BufferGeometry[] = [];
  const disposablesMat: THREE.Material[] = [];

  const mats: Record<string, THREE.MeshStandardMaterial> = {
    bulletShell: new THREE.MeshStandardMaterial({ color: '#f1f5f9', metalness: 0.36, roughness: 0.2 }),
    coachBody: new THREE.MeshStandardMaterial({ color: '#1f4338', metalness: 0.42, roughness: 0.34 }),
    accent: new THREE.MeshStandardMaterial({ color: spec.accentHex, metalness: 0.5, roughness: 0.26 }),
    crimsonStripe: new THREE.MeshStandardMaterial({ color: '#e11d48', metalness: 0.32, roughness: 0.26 }),
    brass: new THREE.MeshStandardMaterial({ color: '#d8a644', metalness: 0.88, roughness: 0.22 }),
    steel: new THREE.MeshStandardMaterial({ color: '#b6c0cc', metalness: 0.9, roughness: 0.22 }),
    darkIron: new THREE.MeshStandardMaterial({ color: '#222730', metalness: 0.72, roughness: 0.48 }),
    roofDark: new THREE.MeshStandardMaterial({ color: '#2b313c', metalness: 0.45, roughness: 0.56 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#16191f', metalness: 0.08, roughness: 0.85 }),
    glass: new THREE.MeshStandardMaterial({ color: '#1a2d3d', metalness: 0.15, roughness: 0.1, transparent: true, opacity: 0.62 }),
    interiorFloor: new THREE.MeshStandardMaterial({ color: '#6b4f39', metalness: 0.08, roughness: 0.72 }),
    seatFabric: new THREE.MeshStandardMaterial({ color: archetype === 'bullet_shinkansen' ? '#2563eb' : '#7f1d1d', metalness: 0.08, roughness: 0.78 }),
    cabinLight: new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fde68a', emissiveIntensity: 1.4, roughness: 0.2 }),
  };
  Object.values(mats).forEach((m) => disposablesMat.push(m));

  const mainBatch = new GeoBatcher();
  const cutawayBatch = new GeoBatcher();
  const wheelZs: number[] = [];
  const seatMatrices: THREE.Matrix4[] = [];
  const doorDefs: Array<{ x: number; y: number; z: number; openDirZ: number; side: number; width: number; height: number }> = [];

  addCoupledCar(
    mainBatch,
    cutawayBatch,
    archetype === 'diesel_freight' ? 'steam_pacific' : archetype,
    0,
    coachLen,
    spec.carWidthM,
    wheelZs,
    seatMatrices,
    doorDefs,
  );

  const cutawayGroup = new THREE.Group();
  carGroup.add(cutawayGroup);
  mainBatch.flush(carGroup, mats, disposablesGeo, true);
  cutawayBatch.flush(cutawayGroup, mats, disposablesGeo, true);

  // Instanced passenger seats
  if (seatMatrices.length > 0) {
    const cGeo = new THREE.BoxGeometry(0.68, 0.14, 0.52);
    cGeo.translate(0, -0.14, 0);
    const bGeo = new THREE.BoxGeometry(0.68, 0.68, 0.12);
    bGeo.translate(0, 0.24, -0.2);
    const merged = mergeGeometries([normalizeGeo(cGeo), normalizeGeo(bGeo)], false);
    cGeo.dispose();
    bGeo.dispose();
    if (merged) {
      disposablesGeo.push(merged);
      const seatInst = new THREE.InstancedMesh(merged, mats.seatFabric, seatMatrices.length);
      seatMatrices.forEach((m, i) => seatInst.setMatrixAt(i, m));
      seatInst.instanceMatrix.needsUpdate = true;
      seatInst.computeBoundingBox();
      seatInst.computeBoundingSphere();
      carGroup.add(seatInst);
    }
  }

  const wheelR = archetype === 'bullet_shinkansen' ? 0.43 : 0.48;
  const wGeo = buildWheelsetGeometry(wheelR, false, isSoftwareGl);
  disposablesGeo.push(wGeo);
  const wheelGroups: THREE.Group[] = [];
  for (const wz of wheelZs) {
    const wg = new THREE.Group();
    wg.position.set(0, TRAIN_RAIL_TOP_Y_M + wheelR, wz);
    const wm = new THREE.Mesh(wGeo, mats.steel);
    wm.castShadow = true;
    wg.add(wm);
    carGroup.add(wg);
    wheelGroups.push(wg);
  }

  // Doors
  const doorGeo = new THREE.BoxGeometry(0.08, 2.0, 0.94);
  disposablesGeo.push(doorGeo);
  doorDefs.forEach((def) => {
    const dm = new THREE.Mesh(doorGeo, mats.brass);
    dm.position.set(def.x, def.y, def.z);
    carGroup.add(dm);
  });

  // Ground cleanly at y = 0, centered on XZ
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  box.getCenter(center);
  const sx = -center.x;
  const sy = -box.min.y;
  const sz = -center.z;
  carGroup.position.set(sx, sy, sz);
  root.updateMatrixWorld(true);

  const couplerY = Number((TRAIN_RAIL_TOP_Y_M + TRAIN_COUPLER_HEIGHT_ABOVE_RAIL_M + sy).toFixed(4));
  const halfLen = coachLen * 0.5;
  const partSockets: PartSocket[] = [
    {
      id: 'coach_coupler_front',
      socketId: 'aar_knuckle_coupler',
      role: 'plug',
      label: 'Front AAR Type-E Knuckle Coupler',
      protocol: 'AAR Type-E Automatic Rail Coupler (1.435 m Gauge)',
      position: [Number(sx.toFixed(4)), couplerY, Number((halfLen + 0.35 + sz).toFixed(4))],
      axis: [0, 0, 1],
      rotationEuler: [0, 0, 0],
      connectsToId: 'train_locomotive_express_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
    {
      id: 'coach_coupler_rear',
      socketId: 'aar_knuckle_coupler',
      role: 'receptacle',
      label: 'Rear AAR Type-E Knuckle Coupler',
      protocol: 'AAR Type-E Automatic Rail Coupler (1.435 m Gauge)',
      position: [Number(sx.toFixed(4)), couplerY, Number((-halfLen - 0.35 + sz).toFixed(4))],
      axis: [0, 0, -1],
      rotationEuler: [0, Math.PI, 0],
      connectsToId: 'train_locomotive_express_v1',
      interfaceSpec: { clearanceM: 0.01 },
    },
  ];

  const rawCoachAnchors: VrmAnchor[] = [
    {
      id: 'coach_passenger_seat_1',
      role: 'passenger_sit_bone',
      label: 'Window Parlor Seat (Left)',
      position: [Number((-0.94 + sx).toFixed(4)), Number((TRAIN_RAIL_TOP_Y_M + 1.62 + sy).toFixed(4)), Number(sz.toFixed(4))],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'coach_passenger_seat_2',
      role: 'passenger_sit_bone',
      label: 'Window Parlor Seat (Right)',
      position: [Number((0.94 + sx).toFixed(4)), Number((TRAIN_RAIL_TOP_Y_M + 1.62 + sy).toFixed(4)), Number(sz.toFixed(4))],
      rotationEuler: [0, 0, 0],
    },
  ];
  const vrmAnchors: VrmAnchor[] = rawCoachAnchors.map((a) => ({
    ...a,
    kinematicConstraint: getDefaultKinematicConstraint(a.role),
  }));

  cutawayGroup.visible = !initialCutaway;

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      cutawayGroup.position.y = explodeM * 2.4;
      cutawayGroup.visible = !initialCutaway || explodeM > 0.02;
    },
    dispose: () => {
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
    },
  };
}
