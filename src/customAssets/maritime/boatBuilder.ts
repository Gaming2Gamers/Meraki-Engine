import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe } from '../../types/recipe';
import { createChamferedBoxGeometry } from '../../utils/chamferGeometry';
import {
  clamp,
  createPlankWoodTexture,
  ensureOutwardWinding,
  groundGroupToZero,
  lerp,
  safeMergeGeos,
} from './maritimeShared';

interface HullCurveModel {
  length: number;
  beam: number;
  depth: number;
  wallThick: number;
  bowSharpness: number;
  sternWidthFactor: number;
  deadrise: number;
  zAt: (s: number) => number;
  halfWidthAt: (s: number) => number;
  sheerYAt: (s: number) => number;
  keelYAt: (s: number) => number;
  /** Exact inner half-width at longitudinal station s and height y (returns <= 0 if below inner bilge). */
  innerHalfWidthAtY: (s: number, y: number) => number;
  /** Exact outer half-width at longitudinal station s and height y. */
  outerHalfWidthAtY: (s: number, y: number) => number;
}

function makeHullCurves(
  length: number,
  beam: number,
  depth: number,
  wallThick: number,
  bowSharpness: number,
  sternWidthFactor: number,
  deadrise: number,
): HullCurveModel {
  const halfWidthAt = (s: number): number => {
    const sc = clamp(s, 0, 1);
    if (sc < 0.45) {
      const t = sc / 0.45;
      return beam * 0.5 * lerp(sternWidthFactor, 1.0, Math.sin(t * Math.PI * 0.5));
    }
    const t = (sc - 0.45) / 0.55;
    return beam * 0.5 * Math.pow(Math.max(0, 1 - Math.pow(t, bowSharpness)), 0.78);
  };

  const sheerYAt = (s: number): number => {
    const sc = clamp(s, 0, 1);
    const sternLift = Math.pow(Math.max(0, 1 - sc * 2.2), 2) * depth * 0.14;
    const bowLift = Math.pow(Math.max(0, (sc - 0.45) / 0.55), 1.8) * depth * 0.28;
    return depth + sternLift + bowLift;
  };

  const keelYAt = (s: number): number => {
    const sc = clamp(s, 0, 1);
    const bowRocker = Math.pow(Math.max(0, (sc - 0.7) / 0.3), 2.1) * depth * 0.35;
    const sternRocker = Math.pow(Math.max(0, (0.22 - sc) / 0.22), 2.0) * depth * 0.08;
    return bowRocker + sternRocker;
  };

  const innerHalfWidthAtY = (s: number, y: number): number => {
    const hw = Math.max(0.015, halfWidthAt(s));
    const innerHw = Math.max(0.008, hw - wallThick);
    const sheerY = sheerYAt(s);
    const innerKeel = keelYAt(s) + wallThick * 1.15;
    if (y <= innerKeel) return 0;
    const innerSpan = Math.max(0.04, sheerY - innerKeel);
    const frac = clamp((y - innerKeel) / innerSpan, 0, 1);
    const exp = deadrise * 1.05;
    const au = Math.pow(frac, 1 / exp);
    return au * innerHw * Math.pow(Math.max(0.001, au), 0.06);
  };

  const outerHalfWidthAtY = (s: number, y: number): number => {
    const hw = Math.max(0.015, halfWidthAt(s));
    const sheerY = sheerYAt(s);
    const keelY = keelYAt(s);
    if (y <= keelY) return 0;
    const span = Math.max(0.08, sheerY - keelY);
    const frac = clamp((y - keelY) / span, 0, 1);
    const au = Math.pow(frac, 1 / deadrise);
    return au * hw * Math.pow(Math.max(0.001, au), 0.06);
  };

  return {
    length,
    beam,
    depth,
    wallThick,
    bowSharpness,
    sternWidthFactor,
    deadrise,
    zAt: (s: number) => (clamp(s, 0, 1) - 0.5) * length,
    halfWidthAt,
    sheerYAt,
    keelYAt,
    innerHalfWidthAtY,
    outerHalfWidthAtY,
  };
}

/**
 * Generates a closed, thick-walled boat hull mesh via longitudinal stations
 * from stern (s = 0) to bow (s = 1). Guaranteed outward winding.
 */
function buildThickHullGeometry(h: HullCurveModel): THREE.BufferGeometry {
  const stations = 26;
  const profPts = 15; // odd so center keel sits cleanly at index 7
  const ringPts = profPts * 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= stations; i++) {
    const s = i / stations;
    const z = h.zAt(s);
    const hw = Math.max(0.015, h.halfWidthAt(s));
    const sheerY = h.sheerYAt(s);
    const keelY = h.keelYAt(s);
    const spanY = Math.max(0.08, sheerY - keelY);

    // Outer profile (port gunwale -> keel -> starboard gunwale)
    for (let j = 0; j < profPts; j++) {
      const u = (j / (profPts - 1)) * 2 - 1;
      const au = Math.abs(u);
      const x = u * hw * Math.pow(Math.max(0.0001, au), 0.06);
      const y = keelY + spanY * Math.pow(au, h.deadrise);
      positions.push(x, y, z);
      uvs.push(s * 2.5, (u + 1) * 0.5);
    }

    // Inner profile (starboard gunwale -> inner bilge -> port gunwale)
    const innerHw = Math.max(0.008, hw - h.wallThick);
    const innerKeel = keelY + h.wallThick * 1.15;
    const innerSpan = Math.max(0.04, sheerY - innerKeel);
    for (let j = profPts - 1; j >= 0; j--) {
      const u = (j / (profPts - 1)) * 2 - 1;
      const au = Math.abs(u);
      const x = u * innerHw * Math.pow(Math.max(0.0001, au), 0.06);
      const y = innerKeel + innerSpan * Math.pow(au, h.deadrise * 1.05);
      positions.push(x, y, z);
      uvs.push(s * 2.5, (u + 1) * 0.5);
    }
  }

  for (let i = 0; i < stations; i++) {
    const r0 = i * ringPts;
    const r1 = (i + 1) * ringPts;
    for (let j = 0; j < ringPts; j++) {
      const jn = (j + 1) % ringPts;
      const a = r0 + j;
      const b = r0 + jn;
      const c = r1 + j;
      const d = r1 + jn;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Cap stern wall thickness edge and bow edge
  for (let j = 0; j < profPts - 1; j++) {
    const o0 = j;
    const o1 = j + 1;
    const i0 = ringPts - 1 - j;
    const i1 = ringPts - 2 - j;
    indices.push(o0, o1, i0, o1, i1, i0);
  }
  const bowOff = stations * ringPts;
  for (let j = 0; j < profPts - 1; j++) {
    const o0 = bowOff + j;
    const o1 = bowOff + j + 1;
    const i0 = bowOff + ringPts - 1 - j;
    const i1 = bowOff + ringPts - 2 - j;
    indices.push(o0, i0, o1, o1, i0, i1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return ensureOutwardWinding(geo);
}

/**
 * Builds the SOLID watertight stern transom board matching the EXACT hull profile at s = 0
 * so the back end of the boat is completely sealed and buoyant!
 */
function buildSolidTransomGeometry(h: HullCurveModel, thickness: number): THREE.BufferGeometry {
  const s = 0.008;
  const hw = h.halfWidthAt(s);
  const sheerY = h.sheerYAt(s);
  const keelY = h.keelYAt(s);
  const spanY = sheerY - keelY;
  const shape = new THREE.Shape();
  const segs = 22;
  for (let j = 0; j <= segs; j++) {
    const u = (j / segs) * 2 - 1;
    const au = Math.abs(u);
    const x = u * (hw - 0.004) * Math.pow(Math.max(0.0001, au), 0.06);
    const y = keelY + 0.004 + spanY * Math.pow(au, h.deadrise);
    if (j === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 10,
  });
  // Extrusion goes along +Z from 0..thickness, positioned flush at stern z = -length/2
  geo.translate(0, 0, -h.length * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a fitted deck/thwart plank spanning [s0, s1] at height y whose port/starboard
 * edges conform EXACTLY to the curved inner hull wall (zero poke-through!).
 */
function buildFittedHullDeckGeometry(
  h: HullCurveModel,
  s0: number,
  s1: number,
  yTop: number,
  thickness: number,
  inset = 0.012,
): THREE.BufferGeometry | null {
  const segs = 8;
  const shape = new THREE.Shape();
  const leftPts: Array<[number, number]> = [];
  const rightPts: Array<[number, number]> = [];

  for (let i = 0; i <= segs; i++) {
    const s = lerp(s0, s1, i / segs);
    const hw = Math.max(0.02, h.innerHalfWidthAtY(s, yTop) + inset);
    const z = h.zAt(s);
    // Planar footprint: x_2d = +X, y_2d = -Z then rotateX(-PI/2)
    rightPts.push([hw, -z]);
    leftPts.push([-hw, -z]);
  }
  if (rightPts.length < 2) return null;

  shape.moveTo(leftPts[0][0], leftPts[0][1]);
  for (let i = 1; i < leftPts.length; i++) shape.lineTo(leftPts[i][0], leftPts[i][1]);
  for (let i = rightPts.length - 1; i >= 0; i--) shape.lineTo(rightPts[i][0], rightPts[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
  });
  // Positive-determinant planar extrusion: rotateX(-PI/2) maps (x_2d, y_2d, z_ext) -> (x, +y, -y_2d)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yTop - thickness, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a contoured external keel spine hugging the exact hull keel rocker curve.
 */
function buildContouredKeelGeometry(
  h: HullCurveModel,
  s0: number,
  s1: number,
  keelHeight: number,
  keelWidth: number,
): THREE.BufferGeometry {
  const segs = 16;
  const shape = new THREE.Shape();
  // Side profile sketch: (x_2d = +Z, y_2d = +Y) then rotateY(-PI/2) -> wait, rotateY(-PI/2) maps +X->+Z!
  // Check: rotateY(-PI/2): x' = -z, z' = x. So x_2d = +Z, y_2d = +Y works perfectly!
  for (let i = 0; i <= segs; i++) {
    const s = lerp(s0, s1, i / segs);
    const z = h.zAt(s);
    const y = h.keelYAt(s) + 0.025; // embed slightly into hull bottom for zero gap!
    if (i === 0) shape.moveTo(z, y);
    else shape.lineTo(z, y);
  }
  for (let i = segs; i >= 0; i--) {
    const s = lerp(s0, s1, i / segs);
    const z = h.zAt(s);
    const t = (s - s0) / (s1 - s0);
    // Taper gently at stern & bow ends for authentic skeg profile
    const endTaper = Math.min(1, Math.min(t * 7, (1 - t) * 5));
    const y = h.keelYAt(s) - keelHeight * Math.max(0.25, endTaper);
    shape.lineTo(z, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: keelWidth,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -keelWidth * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildFishingBoatAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'FishingBoatSkiff';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const gp = recipe.geometryParams;
  const archetype = Math.round(clamp(gp.archetype ?? 0, 0, 2));
  const lengthM = clamp(gp.lengthM ?? (archetype === 0 ? 3.8 : archetype === 1 ? 5.1 : 5.6), 2.8, 7.2);
  const beamM = clamp(gp.beamM ?? (archetype === 0 ? 1.48 : archetype === 1 ? 2.05 : 2.1), 1.15, 2.6);
  const depthM = archetype === 0 ? 0.54 : archetype === 1 ? 0.66 : 0.78;
  const hullWall = 0.045;
  const gentleBob = (gp.waterBob ?? 1) > 0.5;

  const hullCurves = makeHullCurves(
    lengthM,
    beamM,
    depthM,
    hullWall,
    archetype === 0 ? 1.85 : archetype === 1 ? 2.15 : 1.72,
    archetype === 0 ? 0.62 : archetype === 1 ? 0.86 : 0.48,
    archetype === 0 ? 1.9 : archetype === 1 ? 2.6 : 1.5,
  );

  const hullColor = recipe.materialParams.baseColor;
  const accentColor = recipe.materialParams.accentColor;

  const plankTex =
    archetype === 0 ? createPlankWoodTexture(hullColor, '#3a2210', recipe.seed, 10) : null;
  if (plankTex) track(plankTex);

  const teakTex = createPlankWoodTexture('#a67545', '#4a3118', recipe.seed + 77, 14);
  if (teakTex) track(teakTex);

  const hullMat = track(
    new THREE.MeshPhysicalMaterial({
      color: archetype === 0 && plankTex ? '#ffffff' : hullColor,
      ...(plankTex ? { map: plankTex } : {}),
      roughness: archetype === 0 ? 0.42 : 0.18,
      metalness: archetype === 1 ? 0.25 : 0.05,
      clearcoat: archetype === 0 ? 0.5 : 0.92,
      clearcoatRoughness: 0.14,
    }),
  );

  const trimWoodMat = track(
    new THREE.MeshPhysicalMaterial({
      color: teakTex ? '#ffffff' : '#9c6b3b',
      ...(teakTex ? { map: teakTex } : {}),
      roughness: 0.44,
      clearcoat: 0.35,
    }),
  );

  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.28,
      metalness: 0.35,
    }),
  );

  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({ color: '#1f252e', roughness: 0.42, metalness: 0.82 }),
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({ color: '#d9e2ec', roughness: 0.16, metalness: 0.96 }),
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: '#c89e47', roughness: 0.28, metalness: 0.88 }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#a8d5f0',
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.55,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const seatVinylMat = track(
    new THREE.MeshStandardMaterial({ color: '#d8dadf', roughness: 0.58, metalness: 0.04 }),
  );
  const carpetMat = track(
    new THREE.MeshStandardMaterial({ color: '#2b3340', roughness: 0.92, metalness: 0.02 }),
  );
  const sailMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#f7f4ec',
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
      sheen: 0.35,
    }),
  );

  const boatRig = new THREE.Group();
  boatRig.name = 'BoatHullRig';
  root.add(boatRig);

  // ── 1. Watertight Thick-Walled Hull + Solid Transom + Bow Stempost ───────
  const hullGroup = new THREE.Group();
  hullGroup.name = 'HullShell';
  const hullGeo = track(buildThickHullGeometry(hullCurves));
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  hullGroup.add(hullMesh);

  // Solid Watertight Stern Transom Board (seals the entire back of the boat!)
  const transomGeo = track(buildSolidTransomGeometry(hullCurves, hullWall * 1.45));
  const transomMesh = new THREE.Mesh(transomGeo, hullMat);
  transomMesh.castShadow = true;
  transomMesh.receiveShadow = true;
  hullGroup.add(transomMesh);

  // Stern Transom Cap Strip + Drain Plug (brass)
  const transomCapW = hullCurves.halfWidthAt(0.01) * 1.98;
  const transomCap = new THREE.Mesh(
    track(new THREE.BoxGeometry(transomCapW, 0.036, hullWall * 1.9)),
    trimWoodMat,
  );
  transomCap.position.set(0, hullCurves.sheerYAt(0.01) + 0.008, hullCurves.zAt(0.012));
  hullGroup.add(transomCap);

  const drainPlug = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.018, 0.018, 0.025, 10)),
    brassMat,
  );
  drainPlug.rotation.x = Math.PI * 0.5;
  drainPlug.position.set(0, hullCurves.keelYAt(0.01) + 0.075, -lengthM * 0.5 - 0.008);
  hullGroup.add(drainPlug);

  // Solid Bow Stempost closing the nose cleanly
  const bowTopY = hullCurves.sheerYAt(1.0);
  const bowBotY = hullCurves.keelYAt(0.96);
  const stemH = bowTopY - bowBotY + 0.04;
  const stemMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(hullWall * 1.4, stemH, 0.075)),
    trimWoodMat,
  );
  stemMesh.position.set(0, bowBotY + stemH * 0.5 - 0.02, lengthM * 0.492);
  stemMesh.rotation.x = 0.22;
  hullGroup.add(stemMesh);

  // Contoured External Keel hugging the actual hull bottom rocker (zero gap!)
  const keelGeo = track(
    archetype === 2
      ? buildContouredKeelGeometry(hullCurves, 0.34, 0.68, 0.42, 0.09)
      : buildContouredKeelGeometry(hullCurves, 0.03, 0.9, 0.065, 0.055),
  );
  const keelMesh = new THREE.Mesh(keelGeo, archetype === 2 ? darkMetalMat : trimWoodMat);
  keelMesh.castShadow = true;
  hullGroup.add(keelMesh);

  // Continuous Gunwale Rub Rail capping port & starboard top lip + Waterline Accent Stripe
  const rubRailGeos: THREE.BufferGeometry[] = [];
  const stripeGeos: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const railPts: THREE.Vector3[] = [];
    const stripePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const s = i / 20;
      const z = hullCurves.zAt(s);
      const sheerY = hullCurves.sheerYAt(s);
      const hw = hullCurves.halfWidthAt(s);
      railPts.push(new THREE.Vector3(sx * Math.max(0.015, hw - hullWall * 0.45), sheerY + 0.008, z));
      const stripeY = lerp(hullCurves.keelYAt(s), sheerY, 0.84);
      const stripeHw = hullCurves.outerHalfWidthAtY(s, stripeY);
      stripePts.push(new THREE.Vector3(sx * (stripeHw + 0.008), stripeY, z));
    }
    rubRailGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 28, 0.024, 8, false));
    stripeGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stripePts), 28, 0.016, 6, false));
  }
  const railMerged = safeMergeGeos(rubRailGeos);
  if (railMerged) hullGroup.add(new THREE.Mesh(track(railMerged), trimWoodMat));
  const stripeMerged = safeMergeGeos(stripeGeos);
  if (stripeMerged) hullGroup.add(new THREE.Mesh(track(stripeMerged), accentMat));

  // Brass bow mooring ring & stern cleats mounted EXACTLY on the gunwale rail
  const hardwareGeos: THREE.BufferGeometry[] = [];
  const bowRing = new THREE.TorusGeometry(0.045, 0.01, 8, 18);
  bowRing.translate(0, bowTopY - 0.04, lengthM * 0.515);
  hardwareGeos.push(bowRing);

  const cleatS = 0.09;
  const cleatZ = hullCurves.zAt(cleatS);
  const cleatY = hullCurves.sheerYAt(cleatS) + 0.026;
  const cleatX = hullCurves.halfWidthAt(cleatS) - hullWall * 0.45;
  for (const sx of [-1, 1]) {
    const cleatBase = createChamferedBoxGeometry(0.036, 0.02, 0.14, 0.004, 1);
    cleatBase.translate(sx * cleatX, cleatY, cleatZ);
    hardwareGeos.push(cleatBase);
    const cleatHorn = new THREE.CylinderGeometry(0.01, 0.01, 0.2, 8);
    cleatHorn.rotateX(Math.PI / 2);
    cleatHorn.translate(sx * cleatX, cleatY + 0.024, cleatZ);
    hardwareGeos.push(cleatHorn);
  }
  const hwMerged = safeMergeGeos(hardwareGeos);
  if (hwMerged) hullGroup.add(new THREE.Mesh(track(hwMerged), archetype === 0 ? brassMat : chromeMat));

  boatRig.add(hullGroup);

  // ── 2. Interior Floor & Fitted Deck / Thwarts (explode tier 1) ───────────
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'InteriorDeck';

  // Bilge floorboards shaped EXACTLY to inner hull width at y = 0.13 (zero poke-through!)
  const floorY = 0.14;
  const floorS0 = 0.06;
  const floorS1 = 0.72;
  const floorGeo = buildFittedHullDeckGeometry(hullCurves, floorS0, floorS1, floorY, 0.022, -0.008);
  if (floorGeo) {
    const fm = new THREE.Mesh(track(floorGeo), archetype === 1 ? carpetMat : trimWoodMat);
    fm.receiveShadow = true;
    interiorGroup.add(fm);
  }

  // Twin rod holders bolted directly to inner stern gunwale wall (angled aft-outboard over wake!)
  const holderS = 0.18;
  const holderZ = hullCurves.zAt(holderS);
  const holderY = hullCurves.sheerYAt(holderS) - 0.09;
  const holderInnerX = hullCurves.innerHalfWidthAtY(holderS, holderY) - 0.032;
  const stbdHolderAxis = new THREE.Vector3(0.38, 0.84, -0.38).normalize();
  const portHolderAxis = new THREE.Vector3(-0.38, 0.84, -0.38).normalize();
  const holderGeos: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const axis = sx > 0 ? stbdHolderAxis : portHolderAxis;
    // Chamfered mounting bracket flush against inner hull wall
    const bracket = createChamferedBoxGeometry(0.045, 0.055, 0.065, 0.006, 1);
    bracket.translate(sx * (holderInnerX + 0.024), holderY + 0.03, holderZ);
    holderGeos.push(bracket);

    const tube = new THREE.CylinderGeometry(0.026, 0.024, 0.24, 14, 1, false);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    tube.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
    tube.translate(sx * holderInnerX, holderY + 0.02, holderZ);
    holderGeos.push(tube);
  }
  const holderMerged = safeMergeGeos(holderGeos);
  if (holderMerged) interiorGroup.add(new THREE.Mesh(track(holderMerged), darkMetalMat));

  if (archetype === 0) {
    // Wooden Rowboat: 3 hull-fitted bench thwarts (EXACTLY trimmed to inner hull width!)
    const thwartY = depthM * 0.64;
    const thwartSpans: Array<[number, number]> = [
      [0.05, 0.16], // stern bench
      [0.44, 0.54], // center rowing bench
      [0.74, 0.85], // bow bench
    ];
    for (const [s0, s1] of thwartSpans) {
      const thGeo = buildFittedHullDeckGeometry(hullCurves, s0, s1, thwartY, 0.036, 0.01);
      if (thGeo) {
        const tm = new THREE.Mesh(track(thGeo), trimWoodMat);
        tm.castShadow = true;
        tm.receiveShadow = true;
        interiorGroup.add(tm);
      }
    }

    // Internal curved hull ribs along stations for craftsmanship
    const ribGeos: THREE.BufferGeometry[] = [];
    for (let r = 0; r < 6; r++) {
      const s = lerp(0.14, 0.78, r / 5);
      const rz = hullCurves.zAt(s);
      const rSheer = hullCurves.sheerYAt(s) - 0.03;
      const rKeel = hullCurves.keelYAt(s) + hullWall * 1.2;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        const u = t * 2 - 1;
        const y = lerp(rKeel, rSheer, Math.pow(Math.abs(u), hullCurves.deadrise * 1.05));
        const hw = hullCurves.innerHalfWidthAtY(s, y) - 0.012;
        pts.push(new THREE.Vector3(Math.sign(u) * hw, y, rz));
      }
      ribGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 6, false));
    }
    const ribMerged = safeMergeGeos(ribGeos);
    if (ribMerged) interiorGroup.add(new THREE.Mesh(track(ribMerged), trimWoodMat));

    // Brass oarlocks seated squarely ON the gunwale rub rail at s = 0.505
    const lockS = 0.505;
    const lockZ = hullCurves.zAt(lockS);
    const lockY = hullCurves.sheerYAt(lockS) + 0.022;
    const lockX = hullCurves.halfWidthAt(lockS) - hullWall * 0.45;
    const lockGeos: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const pin = new THREE.CylinderGeometry(0.012, 0.014, 0.075, 8);
      pin.translate(sx * lockX, lockY + 0.025, lockZ);
      lockGeos.push(pin);
      const uFork = new THREE.TorusGeometry(0.032, 0.008, 8, 12, Math.PI);
      uFork.rotateZ(Math.PI);
      uFork.translate(sx * lockX, lockY + 0.088, lockZ);
      lockGeos.push(uFork);
    }
    const lockMerged = safeMergeGeos(lockGeos);
    if (lockMerged) interiorGroup.add(new THREE.Mesh(track(lockMerged), brassMat));
  } else if (archetype === 1) {
    // Angler Bass Boat: hull-fitted carpeted casting decks + twin swivel pedestal seats
    const bowDeck = buildFittedHullDeckGeometry(hullCurves, 0.62, 0.96, depthM * 0.84, 0.05, 0.012);
    if (bowDeck) {
      const bm = new THREE.Mesh(track(bowDeck), carpetMat);
      bm.receiveShadow = true;
      interiorGroup.add(bm);
    }
    const sternDeck = buildFittedHullDeckGeometry(hullCurves, 0.03, 0.3, depthM * 0.82, 0.05, 0.012);
    if (sternDeck) {
      const sm = new THREE.Mesh(track(sternDeck), carpetMat);
      sm.receiveShadow = true;
      interiorGroup.add(sm);
    }

    const pedPositions: Array<[number, number, number]> = [
      [0, depthM * 0.84, hullCurves.zAt(0.75)],
      [0, depthM * 0.82, hullCurves.zAt(0.18)],
    ];
    for (const [px, py, pz] of pedPositions) {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.038, 0.4, 12)), chromeMat);
      post.position.set(px, py + 0.2, pz);
      interiorGroup.add(post);

      const seatBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.08, 0.4)), seatVinylMat);
      seatBase.position.set(px, py + 0.42, pz);
      seatBase.castShadow = true;
      interiorGroup.add(seatBase);

      const seatBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.4, 0.38, 0.08)), seatVinylMat);
      seatBack.position.set(px, py + 0.62, pz - 0.16);
      seatBack.rotation.x = -0.18;
      seatBack.castShadow = true;
      interiorGroup.add(seatBack);
    }
  } else {
    // Coastal Sloop: hull-fitted foredeck, cockpit benches & cuddy hatch
    const sloopDeck = buildFittedHullDeckGeometry(hullCurves, 0.56, 0.96, depthM * 0.96, 0.05, 0.014);
    if (sloopDeck) {
      const sd = new THREE.Mesh(track(sloopDeck), trimWoodMat);
      sd.castShadow = true;
      interiorGroup.add(sd);
    }

    const benchY = depthM * 0.66;
    const benchS0 = 0.08;
    const benchS1 = 0.52;
    const benchGeos: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 2; k++) {
      const sx = k === 0 ? -1 : 1;
      const bw = 0.26;
      const b = new THREE.BoxGeometry(bw, 0.038, hullCurves.zAt(benchS1) - hullCurves.zAt(benchS0));
      const midHW = hullCurves.innerHalfWidthAtY((benchS0 + benchS1) * 0.5, benchY);
      b.translate(sx * (midHW - bw * 0.55), benchY, hullCurves.zAt((benchS0 + benchS1) * 0.5));
      benchGeos.push(b);
    }
    const bm = safeMergeGeos(benchGeos);
    if (bm) interiorGroup.add(new THREE.Mesh(track(bm), trimWoodMat));

    const hatch = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.1, 0.56)), accentMat);
    hatch.position.set(0, depthM * 1.01, hullCurves.zAt(0.72));
    interiorGroup.add(hatch);
  }
  boatRig.add(interiorGroup);

  // ── 3. Propulsion & Rigging Tier (explode tier 2) ────────────────────────
  const propGroup = new THREE.Group();
  propGroup.name = 'RiggingAndPropulsion';
  const animatedOars: THREE.Group[] = [];
  let propHub: THREE.Group | null = null;
  let sailMeshMain: THREE.Mesh | null = null;
  let sailMeshJib: THREE.Mesh | null = null;

  if (archetype === 0) {
    // Articulated Wooden Oars resting cleanly INSIDE the gunwale oarlocks
    const lockS = 0.505;
    const lockZ = hullCurves.zAt(lockS);
    const lockY = hullCurves.sheerYAt(lockS) + 0.088;
    const lockX = hullCurves.halfWidthAt(lockS) - hullWall * 0.45;
    for (const sx of [-1, 1]) {
      const oarPivot = new THREE.Group();
      oarPivot.position.set(sx * lockX, lockY, lockZ);
      const shaft = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.018, 0.022, 2.25, 10)),
        trimWoodMat,
      );
      shaft.rotation.z = Math.PI * 0.5;
      shaft.position.x = sx * 0.68;
      shaft.castShadow = true;
      oarPivot.add(shaft);

      // Leather wear collar resting right inside the brass oarlock
      const collar = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 10)),
        darkMetalMat,
      );
      collar.rotation.z = Math.PI * 0.5;
      oarPivot.add(collar);

      const blade = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.58, 0.018, 0.145)),
        trimWoodMat,
      );
      blade.position.x = sx * 1.62;
      blade.castShadow = true;
      oarPivot.add(blade);

      const grip = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.023, 0.023, 0.18, 10)),
        darkMetalMat,
      );
      grip.rotation.z = Math.PI * 0.5;
      grip.position.x = -sx * 0.36;
      oarPivot.add(grip);

      oarPivot.rotation.z = sx * -0.18;
      oarPivot.rotation.y = sx * 0.22;
      propGroup.add(oarPivot);
      animatedOars.push(oarPivot);
    }
  } else if (archetype === 1) {
    // Center Console + Windshield + Steering Wheel + Outboard Motor + Spinning Propeller
    const consoleBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.86, 0.62)), hullMat);
    consoleBody.position.set(0, depthM * 0.82, -0.05);
    consoleBody.castShadow = true;
    propGroup.add(consoleBody);

    const windshield = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.36, 0.028)), glassMat);
    windshield.position.set(0, depthM * 1.38, 0.18);
    windshield.rotation.x = -0.34;
    propGroup.add(windshield);

    const grabRail = new THREE.Mesh(track(new THREE.TorusGeometry(0.16, 0.016, 8, 20)), chromeMat);
    grabRail.position.set(0, depthM * 0.96, -0.38);
    grabRail.rotation.x = -0.45;
    propGroup.add(grabRail);

    // Outboard motor mounted squarely on solid stern transom
    const cowling = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.42, 0.54)), darkMetalMat);
    cowling.position.set(0, depthM * 1.06, -lengthM * 0.54);
    cowling.castShadow = true;
    propGroup.add(cowling);

    const cowlCap = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.06, 0.46)), accentMat);
    cowlCap.position.set(0, depthM * 1.29, -lengthM * 0.54);
    propGroup.add(cowlCap);

    const lowerUnit = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.68, 0.24)), darkMetalMat);
    lowerUnit.position.set(0, depthM * 0.54, -lengthM * 0.56);
    propGroup.add(lowerUnit);

    const skeg = new THREE.Mesh(track(new THREE.BoxGeometry(0.022, 0.24, 0.22)), darkMetalMat);
    skeg.position.set(0, depthM * 0.14, -lengthM * 0.56);
    propGroup.add(skeg);

    propHub = new THREE.Group();
    propHub.position.set(0, depthM * 0.28, -lengthM * 0.7);
    const hubCyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.032, 0.1, 12)), chromeMat);
    hubCyl.rotation.x = Math.PI * 0.5;
    propHub.add(hubCyl);
    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.17, 0.014)), chromeMat);
      blade.position.set(Math.sin(ang) * 0.095, Math.cos(ang) * 0.095, 0);
      blade.rotation.z = -ang;
      blade.rotation.y = 0.42;
      propHub.add(blade);
    }
    propGroup.add(propHub);
  } else {
    // Sailboat Rig: mast, boom, billowing mainsail + jib, rudder & tiller
    const mastH = lengthM * 0.92;
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.042, 0.056, mastH, 12)), chromeMat);
    mast.position.set(0, depthM + mastH * 0.48, lengthM * 0.1);
    mast.castShadow = true;
    propGroup.add(mast);

    const boomLen = lengthM * 0.48;
    const boom = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.034, boomLen, 10)), chromeMat);
    boom.rotation.x = Math.PI * 0.5;
    boom.position.set(0, depthM + 0.86, lengthM * 0.1 - boomLen * 0.5);
    propGroup.add(boom);

    const mainShape = new THREE.Shape();
    mainShape.moveTo(0, 0);
    mainShape.lineTo(boomLen * 0.96, 0);
    mainShape.quadraticCurveTo(boomLen * 0.56, mastH * 0.42, 0, mastH * 0.8);
    mainShape.closePath();
    const mainGeo = track(new THREE.ShapeGeometry(mainShape, 12));
    const mp = mainGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < mp.count; i++) {
      const lx = mp.getX(i);
      const ly = mp.getY(i);
      const u = clamp(lx / (boomLen * 0.96), 0, 1);
      const v = clamp(ly / (mastH * 0.8), 0, 1);
      mp.setZ(i, Math.sin(u * Math.PI) * Math.sin((1 - v * 0.75) * Math.PI * 0.5) * 0.24);
    }
    mainGeo.computeVertexNormals();
    sailMeshMain = new THREE.Mesh(mainGeo, sailMat);
    sailMeshMain.rotation.y = Math.PI * 0.5;
    sailMeshMain.position.set(0.02, depthM + 0.88, lengthM * 0.1);
    sailMeshMain.castShadow = true;
    propGroup.add(sailMeshMain);

    const jibShape = new THREE.Shape();
    jibShape.moveTo(0, 0);
    jibShape.lineTo(lengthM * 0.36, 0);
    jibShape.lineTo(0, mastH * 0.68);
    jibShape.closePath();
    const jibGeo = track(new THREE.ShapeGeometry(jibShape, 8));
    const jp = jibGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < jp.count; i++) {
      jp.setZ(i, Math.sin(clamp(jp.getX(i) / (lengthM * 0.36), 0, 1) * Math.PI) * 0.14);
    }
    jibGeo.computeVertexNormals();
    sailMeshJib = new THREE.Mesh(jibGeo, sailMat);
    sailMeshJib.rotation.y = -Math.PI * 0.5;
    sailMeshJib.position.set(0.02, depthM + 0.82, lengthM * 0.13);
    sailMeshJib.castShadow = true;
    propGroup.add(sailMeshJib);

    const rudder = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.72, 0.34)), trimWoodMat);
    rudder.position.set(0, depthM * 0.22, -lengthM * 0.52);
    propGroup.add(rudder);
    const tiller = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.022, 0.78, 8)), trimWoodMat);
    tiller.rotation.x = Math.PI * 0.5;
    tiller.position.set(0, depthM * 1.05, -lengthM * 0.34);
    propGroup.add(tiller);
  }

  boatRig.add(propGroup);

  // Final grounding at y = 0, centered on XZ
  groundGroupToZero(root, true);
  const boatBaseY = boatRig.position.y;

  const vrmAnchors = [
    {
      id: 'anchor_boat_helm_seat',
      role: 'sit_bone' as const,
      position: [0, depthM * 0.75 + (archetype === 1 ? 0.5 : 0), archetype === 1 ? -lengthM * 0.32 : 0] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      occupant: 'driver' as const,
      label: archetype === 1 ? 'Angler Captain Seat' : 'Rower / Helmsman Seat',
    },
    {
      id: 'anchor_boat_bow_seat',
      role: 'passenger_sit_bone' as const,
      position: [0, depthM * 0.75 + (archetype === 1 ? 0.5 : 0), lengthM * 0.28] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      occupant: 'passenger_1' as const,
      label: 'Bow Passenger Seat',
    },
    {
      id: 'anchor_boat_rod_holder',
      role: 'strap_mount' as const,
      position: [holderInnerX, holderY + 0.14, holderZ] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: 'Gunwale Rod Holder',
    },
  ];

  const r4 = (v: number): number => Number(v.toFixed(4));
  const stbdMouth = new THREE.Vector3(holderInnerX, boatBaseY + holderY + 0.02, holderZ).addScaledVector(
    stbdHolderAxis,
    0.12,
  );
  const portMouth = new THREE.Vector3(-holderInnerX, boatBaseY + holderY + 0.02, holderZ).addScaledVector(
    portHolderAxis,
    0.12,
  );

  const partSockets = [
    {
      id: 'skiff_rod_holder_stbd',
      socketId: 'boat_rod_holder',
      role: 'receptacle' as const,
      label: 'Starboard Gunwale Rod Holder',
      protocol: 'Twin Gunwale Rod Holder Tube',
      position: [r4(stbdMouth.x), r4(stbdMouth.y), r4(stbdMouth.z)] as [number, number, number],
      axis: [r4(stbdHolderAxis.x), r4(stbdHolderAxis.y), r4(stbdHolderAxis.z)] as [
        number,
        number,
        number,
      ],
      rotationEuler: [0, 0, 0] as [number, number, number],
      connectsToId: 'fish_rod_pole_v1',
      interfaceSpec: { boreDiameterM: 0.046, clearanceM: 0.004 },
    },
    {
      id: 'skiff_rod_holder_port',
      socketId: 'boat_rod_holder',
      role: 'receptacle' as const,
      label: 'Port Gunwale Rod Holder',
      protocol: 'Twin Gunwale Rod Holder Tube',
      position: [r4(portMouth.x), r4(portMouth.y), r4(portMouth.z)] as [number, number, number],
      axis: [r4(portHolderAxis.x), r4(portHolderAxis.y), r4(portHolderAxis.z)] as [
        number,
        number,
        number,
      ],
      rotationEuler: [0, 0, 0] as [number, number, number],
      connectsToId: 'fish_rod_pole_v1',
      interfaceSpec: { boreDiameterM: 0.046, clearanceM: 0.004 },
    },
    {
      id: 'skiff_oarlock_port',
      socketId: 'oarlock_pin_mount',
      role: 'receptacle' as const,
      label: 'Port Oarlock Socket',
      protocol: '12mm Brass Pin U-Oarlock',
      position: [r4(beamM * 0.46), r4(boatBaseY + depthM + 0.02), r4(lengthM * 0.02)] as [
        number,
        number,
        number,
      ],
      axis: [0, 1, 0] as [number, number, number],
      rotationEuler: [-Math.PI / 2, 0, 0] as [number, number, number],
      connectsToId: 'boat_oar_paddle_v1',
      interfaceSpec: { boreDiameterM: 0.014, clearanceM: 0.002 },
    },
    {
      id: 'skiff_oarlock_stbd',
      socketId: 'oarlock_pin_mount',
      role: 'receptacle' as const,
      label: 'Starboard Oarlock Socket',
      protocol: '12mm Brass Pin U-Oarlock',
      position: [r4(-beamM * 0.46), r4(boatBaseY + depthM + 0.02), r4(lengthM * 0.02)] as [
        number,
        number,
        number,
      ],
      axis: [0, 1, 0] as [number, number, number],
      rotationEuler: [-Math.PI / 2, 0, 0] as [number, number, number],
      connectsToId: 'boat_oar_paddle_v1',
      interfaceSpec: { boreDiameterM: 0.014, clearanceM: 0.002 },
    },
    {
      id: 'skiff_safety_rail_mount',
      socketId: 'boat_safety_locker',
      role: 'receptacle' as const,
      label: 'Stern Transom Safety Mount',
      protocol: 'USCG Quick-Release Cockpit Rail Safety Mount',
      position: [r4(-beamM * 0.24), r4(boatBaseY + depthM + 0.04), r4(-lengthM * 0.49)] as [
        number,
        number,
        number,
      ],
      axis: [0, 0, -1] as [number, number, number],
      rotationEuler: [0, Math.PI, 0] as [number, number, number],
      connectsToId: 'safety_life_vest_v1',
      interfaceSpec: { clearanceM: 0.004 },
    },
  ];

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: gentleBob,
    update: (_dt, elapsed, explodeM) => {
      const ex = clamp(explodeM, 0, 0.45);
      interiorGroup.position.y = ex * 0.65;
      propGroup.position.y = ex * 1.35;

      if (gentleBob) {
        boatRig.position.y = boatBaseY + Math.sin(elapsed * 1.35) * 0.018;
        boatRig.rotation.z = Math.sin(elapsed * 0.92) * 0.022;
        boatRig.rotation.x = Math.sin(elapsed * 0.72) * 0.012;
      } else {
        boatRig.position.y = boatBaseY;
        boatRig.rotation.set(0, 0, 0);
      }

      if (animatedOars.length > 0 && gentleBob) {
        animatedOars.forEach((oar, idx) => {
          const sx = idx === 0 ? -1 : 1;
          oar.rotation.y = sx * (0.22 + Math.sin(elapsed * 1.8) * 0.24);
          oar.rotation.z = sx * (-0.18 + Math.sin(elapsed * 1.8) * 0.09);
        });
      }
      if (propHub) {
        propHub.rotation.z = elapsed * 14.0;
      }
      if (sailMeshMain) {
        sailMeshMain.rotation.y = Math.PI * 0.5 + Math.sin(elapsed * 1.1) * 0.05;
      }
      if (sailMeshJib) {
        sailMeshJib.rotation.y = -Math.PI * 0.5 + Math.sin(elapsed * 1.15 + 0.4) * 0.06;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
