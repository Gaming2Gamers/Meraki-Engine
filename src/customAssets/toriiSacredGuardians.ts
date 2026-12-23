import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import {
  buildBishopTubeGeometry,
  buildHardCreaseSweepGeometry,
} from '../utils/geometryMath';
import { hash01 } from '../utils/hash';
import { makeCustomRecipe } from './recipeHelper';

function addCwRectHole(
  shape: THREE.Shape,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
): void {
  const hole = new THREE.Path();
  hole.moveTo(cx - halfW, cy - halfH);
  hole.lineTo(cx - halfW, cy + halfH);
  hole.lineTo(cx + halfW, cy + halfH);
  hole.lineTo(cx + halfW, cy - halfH);
  hole.closePath();
  shape.holes.push(hole);
}

/**
 * Builds a traditional Shinto Torii lintel (Kasagi / Shimaki) swept along a Sorimashi upward curve
 * using twist-free Parallel-Transport Bishop frames and crisp unshared facets.
 * Note: for a curve running along +X in XY, computeBishopFrames maps profile2D.x -> local +Y (up)
 * and profile2D.y -> local +Z (depth). Centering the profile around (0, 0) ensures outward normals.
 */
export function buildToriiLintelSweepGeo(
  totalLengthM: number,
  heightM: number,
  depthM: number,
  soriLiftM: number,
  profileMode: 'pentagon' | 'rect' | 'round',
  endTiltFactor = 0.24,
): THREE.BufferGeometry {
  const segs = 22;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const u = (t - 0.5) * 2; // -1 .. +1
    const x = u * (totalLengthM * 0.5) + Math.sign(u) * Math.pow(Math.abs(u), 2.2) * heightM * endTiltFactor;
    const y = Math.pow(Math.abs(u), 2.35) * soriLiftM;
    pts.push(new THREE.Vector3(x, y, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);

  if (profileMode === 'round') {
    const r = Math.max(heightM, depthM) * 0.48;
    return buildBishopTubeGeometry(curve, 24, 14, (u) => {
      const edgeFlare = 1 + Math.pow(Math.abs((u - 0.5) * 2), 2.2) * 0.06;
      return r * edgeFlare;
    });
  }

  const hH = heightM * 0.5;
  const hD = depthM * 0.5;
  // Remember: Vector2(localUpY, localDepthZ) centered around (0, 0)
  const profile: THREE.Vector2[] =
    profileMode === 'pentagon'
      ? [
          new THREE.Vector2(-hH, -hD * 0.86),
          new THREE.Vector2(hH * 0.34, -hD * 1.04),
          new THREE.Vector2(hH, 0),
          new THREE.Vector2(hH * 0.34, hD * 1.04),
          new THREE.Vector2(-hH, hD * 0.86),
        ]
      : [
          new THREE.Vector2(-hH, -hD * 0.94),
          new THREE.Vector2(hH, -hD),
          new THREE.Vector2(hH, hD),
          new THREE.Vector2(-hH, hD * 0.94),
        ];

  return buildHardCreaseSweepGeometry(curve, profile, 22, (u) => {
    const uCentered = (u - 0.5) * 2;
    return 1 + Math.pow(Math.abs(uCentered), 2.4) * 0.08;
  });
}

export interface ShimenawaAndSuzuBuildResult {
  strawRopeGeo: THREE.BufferGeometry;
  brassCollarGeo: THREE.BufferGeometry;
  shideGroups: THREE.Group[];
  suzuBellPivot: THREE.Group;
  shideGeo: THREE.BufferGeometry;
  tasselGeo: THREE.BufferGeometry;
  suzuBrassGeo: THREE.BufferGeometry;
  suzuCordGeo: THREE.BufferGeometry;
  suzuWhiteCordGeo: THREE.BufferGeometry;
}

/**
 * Builds a twist-free 3-strand Bishop-frame Shimenawa sacred rice-straw rope with pillar tie-knots,
 * wind-swaying 4-fold Washi Shide zigzag paper streamers + Noko straw tassels,
 * and an articulated slotted brass Suzu bell + braided tri-color Suzu-o pull-rope.
 */
export function buildShimenawaAndSuzuParts(options: {
  spanM: number;
  ropeSagM: number;
  ropeThickM: number;
  shideCount: number;
  includeSuzu: boolean;
  bellRadiusM: number;
  pullRopeLenM: number;
  seed: number;
  washiMat: THREE.Material;
  strawMat: THREE.Material;
  brassMat: THREE.Material;
  redCordMat: THREE.Material;
  whiteCordMat: THREE.Material;
}): ShimenawaAndSuzuBuildResult {
  const {
    spanM,
    ropeSagM,
    ropeThickM,
    shideCount,
    includeSuzu,
    bellRadiusM,
    pullRopeLenM,
    seed,
    washiMat,
    strawMat,
    brassMat,
    redCordMat,
    whiteCordMat,
  } = options;

  const strawParts: THREE.BufferGeometry[] = [];
  const collarParts: THREE.BufferGeometry[] = [];

  // 1. 3-Strand Helical Braided Shimenawa along Bishop-framed parabolic catenary
  const sampleSteps = 32;
  const centerPts: THREE.Vector3[] = [];
  for (let i = 0; i <= sampleSteps; i++) {
    const t = i / sampleSteps;
    const u = (t - 0.5) * 2;
    const x = u * (spanM * 0.5);
    const y = -(1 - u * u) * ropeSagM;
    const z = (1 - u * u) * 0.025;
    centerPts.push(new THREE.Vector3(x, y, z));
  }
  const centerCurve = new THREE.CatmullRomCurve3(centerPts);
  const centerFrames = [];
  for (let i = 0; i <= sampleSteps; i++) {
    const u = i / sampleSteps;
    centerFrames.push({
      pos: centerCurve.getPointAt(u),
      tan: centerCurve.getTangentAt(u).normalize(),
    });
  }

  const strandCount = 3;
  const twistTurns = 6.5;
  for (let s = 0; s < strandCount; s++) {
    const phase = (s / strandCount) * Math.PI * 2;
    const sPts: THREE.Vector3[] = [];
    for (let i = 0; i <= sampleSteps; i++) {
      const t = i / sampleSteps;
      const env = Math.pow(Math.sin(Math.PI * THREE.MathUtils.clamp(t, 0.04, 0.96)), 0.62);
      const offsetR = ropeThickM * 0.44 * env;
      const ang = t * Math.PI * 2 * twistTurns + phase;
      const c = centerFrames[i].pos;
      sPts.push(
        new THREE.Vector3(
          c.x,
          c.y + Math.cos(ang) * offsetR,
          c.z + Math.sin(ang) * offsetR,
        ),
      );
    }
    const strandCurve = new THREE.CatmullRomCurve3(sPts);
    const strandGeo = buildBishopTubeGeometry(strandCurve, 28, 8, (u) => {
      const env = Math.pow(Math.sin(Math.PI * THREE.MathUtils.clamp(u, 0.04, 0.96)), 0.62);
      return Math.max(0.008, ropeThickM * 0.54 * env);
    });
    strawParts.push(strandGeo);
  }

  // Pillar wrap tie-collars & bound straw knots at both ends
  for (const sgn of [-1, 1]) {
    const endX = sgn * (spanM * 0.47);
    const knot = new THREE.TorusGeometry(ropeThickM * 0.85, ropeThickM * 0.28, 8, 16);
    knot.rotateY(Math.PI / 2);
    knot.translate(endX, -ropeSagM * 0.12, 0.005);
    strawParts.push(knot);

    const brassBand = new THREE.CylinderGeometry(ropeThickM * 0.72, ropeThickM * 0.72, 0.032, 12);
    brassBand.rotateZ(Math.PI / 2);
    brassBand.translate(endX - sgn * 0.06, -ropeSagM * 0.22, 0.008);
    collarParts.push(brassBand);
  }

  // 2. Shared 4-Fold Lightning-Zigzag Washi Shide Geometry (det = +1)
  const shideShape = new THREE.Shape();
  const sw = 0.046;
  const sh = 0.072;
  shideShape.moveTo(-sw * 0.35, 0);
  shideShape.lineTo(sw * 0.35, 0);
  shideShape.lineTo(sw * 0.75, -sh);
  shideShape.lineTo(sw * 0.08, -sh);
  shideShape.lineTo(sw * 0.95, -sh * 2.0);
  shideShape.lineTo(sw * 0.22, -sh * 2.0);
  shideShape.lineTo(sw * 1.12, -sh * 3.05);
  shideShape.lineTo(-sw * 0.18, -sh * 3.25);
  shideShape.lineTo(sw * 0.24, -sh * 2.25);
  shideShape.lineTo(-sw * 0.44, -sh * 2.25);
  shideShape.lineTo(sw * 0.12, -sh * 1.2);
  shideShape.lineTo(-sw * 0.56, -sh * 1.2);
  shideShape.closePath();

  const shideGeo = new THREE.ExtrudeGeometry(shideShape, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0012,
    bevelSegments: 1,
  });
  shideGeo.translate(0, 0, -0.0025);
  shideGeo.computeVertexNormals();

  const tasselParts: THREE.BufferGeometry[] = [];
  const tCap = new THREE.CylinderGeometry(ropeThickM * 0.24, ropeThickM * 0.32, 0.04, 8);
  tCap.translate(0, -0.02, 0);
  tasselParts.push(tCap);
  const tCone = new THREE.CylinderGeometry(ropeThickM * 0.26, 0.008, 0.21, 8);
  tCone.translate(0, -0.14, 0);
  tasselParts.push(tCone);
  const tasselGeo = mergeStaticGeometries(tasselParts);

  const shideGroups: THREE.Group[] = [];
  const count = Math.max(2, Math.round(shideCount));
  for (let i = 0; i < count; i++) {
    const frac = (i + 1) / (count + 1);
    const u = (frac - 0.5) * 2;
    const px = u * (spanM * 0.42);
    const env = Math.pow(Math.sin(Math.PI * frac), 0.62);
    const py = -(1 - u * u) * ropeSagM - ropeThickM * 0.55 * env;
    const pz = (1 - u * u) * 0.025 + 0.018;

    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    pivot.userData.phase = i * 1.15 + hash01(`shide_${i}`, seed) * 1.4;
    const sc = 1.0 - Math.abs(u) * 0.22;
    const paperMesh = new THREE.Mesh(shideGeo, washiMat);
    paperMesh.scale.setScalar(sc);
    paperMesh.castShadow = true;
    pivot.add(paperMesh);

    if (i % 2 === 1 || count <= 3) {
      const tasselMesh = new THREE.Mesh(tasselGeo, strawMat);
      tasselMesh.position.set(0, 0.01, -0.024);
      tasselMesh.scale.setScalar(sc * 0.95);
      pivot.add(tasselMesh);
    }
    shideGroups.push(pivot);
  }

  // 3. Articulated Brass Suzu Sanctuary Bell & Braided Suzu-o Pull-Rope
  const suzuBellPivot = new THREE.Group();
  suzuBellPivot.name = 'suzu_bell_pendulum';
  suzuBellPivot.position.set(0, -ropeSagM - ropeThickM * 0.32, 0.055);

  const suzuBrassParts: THREE.BufferGeometry[] = [];
  const suzuRedParts: THREE.BufferGeometry[] = [];
  const suzuWhiteParts: THREE.BufferGeometry[] = [];

  if (includeSuzu) {
    const br = bellRadiusM;
    // Upper & lower brass hemispheres leaving resonant equatorial acoustic slot
    const upperDome = new THREE.SphereGeometry(br, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    upperDome.translate(0, -br * 1.05, 0);
    suzuBrassParts.push(upperDome);

    const lowerBowl = new THREE.SphereGeometry(br * 0.98, 20, 10, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.38);
    lowerBowl.translate(0, -br * 1.05, 0);
    suzuBrassParts.push(lowerBowl);

    // Flared equatorial acoustic band + inner clapper pellet
    const eqRing = new THREE.TorusGeometry(br * 1.06, br * 0.11, 8, 22);
    eqRing.rotateX(Math.PI / 2);
    eqRing.translate(0, -br * 1.05, 0);
    suzuBrassParts.push(eqRing);

    const pellet = new THREE.SphereGeometry(br * 0.28, 10, 8);
    pellet.translate(0, -br * 1.12, 0);
    suzuBrassParts.push(pellet);

    // Kiku-za chrysanthemum top cap & suspension shackle loop
    const cap = new THREE.CylinderGeometry(br * 0.34, br * 0.58, br * 0.22, 12);
    cap.translate(0, -br * 0.08, 0);
    suzuBrassParts.push(cap);

    const loop = new THREE.TorusGeometry(br * 0.22, br * 0.06, 8, 14);
    loop.translate(0, br * 0.08, 0);
    suzuBrassParts.push(loop);

    // Upper crimson decorative silk knot (Agemaki)
    const knot = new THREE.TorusKnotGeometry(br * 0.25, br * 0.075, 36, 7, 2, 3);
    knot.translate(0, -br * 2.15, 0);
    suzuRedParts.push(knot);

    // 3-Strand braided red & white Suzu-o pull-rope using Bishop frames
    const ropeStartY = -br * 2.28;
    const rLen = Math.max(0.45, pullRopeLenM);
    for (let b = 0; b < 3; b++) {
      const bPhase = (b / 3) * Math.PI * 2;
      const bPts: THREE.Vector3[] = [];
      const segs = 22;
      for (let k = 0; k <= segs; k++) {
        const u = k / segs;
        const ang = u * Math.PI * 2 * 5.0 + bPhase;
        const rad = 0.015 * (1 - u * 0.22);
        const swayZ = Math.sin(u * Math.PI) * 0.018;
        bPts.push(
          new THREE.Vector3(
            Math.cos(ang) * rad,
            ropeStartY - u * rLen,
            Math.sin(ang) * rad + swayZ,
          ),
        );
      }
      const bCurve = new THREE.CatmullRomCurve3(bPts);
      const bGeo = buildBishopTubeGeometry(bCurve, 22, 7, (u) => 0.015 * (1 - u * 0.2));
      if (b === 0) {
        suzuRedParts.push(bGeo);
      } else if (b === 1) {
        suzuWhiteParts.push(bGeo);
      } else {
        suzuBrassParts.push(bGeo);
      }
    }

    // Brass binding ferrules & flared bottom grip tassel
    for (const frac of [0.06, 0.48, 0.88]) {
      const fy = ropeStartY - frac * rLen;
      const fz = Math.sin(frac * Math.PI) * 0.018;
      const ferrule = new THREE.CylinderGeometry(0.031, 0.031, 0.036, 12);
      ferrule.translate(0, fy, fz);
      suzuBrassParts.push(ferrule);
    }
    const endTassel = new THREE.CylinderGeometry(0.026, 0.052, 0.14, 12);
    endTassel.translate(0, ropeStartY - rLen - 0.06, 0);
    suzuRedParts.push(endTassel);
  } else {
    suzuBrassParts.push(new THREE.BoxGeometry(0.004, 0.004, 0.004));
    suzuRedParts.push(new THREE.BoxGeometry(0.004, 0.004, 0.004));
    suzuWhiteParts.push(new THREE.BoxGeometry(0.004, 0.004, 0.004));
  }

  const suzuBrassGeo = mergeStaticGeometries(suzuBrassParts);
  const suzuCordGeo = mergeStaticGeometries(suzuRedParts);
  const suzuWhiteCordGeo = mergeStaticGeometries(suzuWhiteParts);

  if (includeSuzu) {
    const mBrass = new THREE.Mesh(suzuBrassGeo, brassMat);
    const mRed = new THREE.Mesh(suzuCordGeo, redCordMat);
    const mWhite = new THREE.Mesh(suzuWhiteCordGeo, whiteCordMat);
    mBrass.castShadow = true;
    mRed.castShadow = true;
    mWhite.castShadow = true;
    suzuBellPivot.add(mBrass, mRed, mWhite);
  }

  const strawRopeGeo = mergeStaticGeometries(strawParts);
  const brassCollarGeo =
    collarParts.length > 0 ? mergeStaticGeometries(collarParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004);

  return {
    strawRopeGeo,
    brassCollarGeo,
    shideGroups,
    suzuBellPivot,
    shideGeo,
    tasselGeo,
    suzuBrassGeo,
    suzuCordGeo,
    suzuWhiteCordGeo,
  };
}

export interface GuardiansAndLanternBuildResult {
  pedestalStoneGeo: THREE.BufferGeometry;
  statueStoneGeo: THREE.BufferGeometry;
  bibRedGeo: THREE.BufferGeometry;
  brassAccentGeo: THREE.BufferGeometry;
  glowCoreGeo: THREE.BufferGeometry;
  lanternStoneGeo: THREE.BufferGeometry;
}

/**
 * Builds chamfered Dai-ishi stone pedestals with sculpted Inari Kitsune fox guardians
 * (granary key on left, glowing Hōju wish-jewel on right, red Yodarekake bibs) OR Komainu lion-dogs,
 * paired with a true-aperture hollowed Ishi-Dōrō hexagonal stone lantern (CW holes inside Hibukuro walls)
 * or Arcane Levitating Crystal Brazier.
 */
export function buildGuardiansAndLanternParts(options: {
  guardianMode: number; // 0 = Inari Kitsune Pair, 1 = Komainu Lion-Dog Pair
  lanternMode: number; // 0 = Hex Ishi-Dōrō Stone Lantern, 1 = Arcane Floating Crystal Brazier
  spacingX: number;
  guardianZ: number;
  lanternZ: number;
  statueScale: number;
}): GuardiansAndLanternBuildResult {
  const { guardianMode, lanternMode, spacingX, guardianZ, lanternZ, statueScale } = options;

  const pedParts: THREE.BufferGeometry[] = [];
  const statueParts: THREE.BufferGeometry[] = [];
  const bibParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];
  const lanternParts: THREE.BufferGeometry[] = [];

  const sc = THREE.MathUtils.clamp(statueScale, 0.65, 1.35);

  for (const side of [-1, 1]) {
    const gx = side * spacingX;
    const gz = guardianZ;
    const yaw = -side * 0.24; // Subtle inward gaze toward Sando approach

    const pushLocal = (
      arr: THREE.BufferGeometry[],
      geo: THREE.BufferGeometry,
      lx: number,
      ly: number,
      lz: number,
    ) => {
      geo.translate(lx, ly, lz);
      geo.rotateY(yaw);
      geo.translate(gx, 0, gz);
      arr.push(geo);
    };

    // Stepped Dai-ishi chamfered granite pedestal
    const pBase = makeChamferedBoxGeo(0.46 * sc, 0.12 * sc, 0.56 * sc, 0.016, 1);
    pushLocal(pedParts, pBase, 0, 0.06 * sc, 0);
    const pMid = makeChamferedBoxGeo(0.38 * sc, 0.20 * sc, 0.48 * sc, 0.014, 1);
    pushLocal(pedParts, pMid, 0, 0.22 * sc, 0);
    const pCap = makeChamferedBoxGeo(0.42 * sc, 0.06 * sc, 0.52 * sc, 0.012, 1);
    pushLocal(pedParts, pCap, 0, 0.35 * sc, 0);

    const topY = 0.38 * sc;

    if (guardianMode === 0) {
      // Seated Inari Kitsune Fox Guardian
      const plinth = makeChamferedBoxGeo(0.30 * sc, 0.04 * sc, 0.40 * sc, 0.008, 1);
      pushLocal(statueParts, plinth, 0, topY + 0.02 * sc, 0);

      // Haunches & seated thighs
      const haunch = new THREE.SphereGeometry(0.125 * sc, 14, 12);
      haunch.scale(0.92, 1.15, 1.18);
      pushLocal(statueParts, haunch, 0, topY + 0.14 * sc, -0.05 * sc);

      for (const ls of [-1, 1]) {
        const thigh = new THREE.SphereGeometry(0.072 * sc, 10, 10);
        thigh.scale(0.68, 1.15, 1.25);
        pushLocal(statueParts, thigh, ls * 0.088 * sc, topY + 0.11 * sc, -0.03 * sc);

        // Straight forelegs & paws
        const fore = new THREE.CylinderGeometry(0.024 * sc, 0.020 * sc, 0.24 * sc, 10);
        fore.rotateX(-0.06);
        pushLocal(statueParts, fore, ls * 0.062 * sc, topY + 0.15 * sc, 0.10 * sc);

        const paw = new THREE.SphereGeometry(0.028 * sc, 8, 8);
        paw.scale(0.9, 0.6, 1.3);
        pushLocal(statueParts, paw, ls * 0.062 * sc, topY + 0.045 * sc, 0.115 * sc);
      }

      // Proud angled chest & neck
      const chest = new THREE.CylinderGeometry(0.072 * sc, 0.105 * sc, 0.26 * sc, 14);
      chest.rotateX(0.24);
      pushLocal(statueParts, chest, 0, topY + 0.27 * sc, 0.03 * sc);

      // Red Yodarekake votive cloth apron bib + gold neck cord
      const bib = makeChamferedBoxGeo(0.145 * sc, 0.15 * sc, 0.024 * sc, 0.006, 1);
      bib.rotateX(-0.18);
      pushLocal(bibParts, bib, 0, topY + 0.31 * sc, 0.105 * sc);

      const collar = new THREE.TorusGeometry(0.076 * sc, 0.012 * sc, 8, 16);
      collar.rotateX(Math.PI / 2 + 0.2);
      pushLocal(brassParts, collar, 0, topY + 0.39 * sc, 0.065 * sc);

      // Cranium, tapered pointed fox muzzle & pricked triangular ears
      const skull = new THREE.SphereGeometry(0.082 * sc, 14, 12);
      skull.scale(0.92, 0.96, 1.08);
      pushLocal(statueParts, skull, 0, topY + 0.45 * sc, 0.08 * sc);

      const snout = new THREE.ConeGeometry(0.044 * sc, 0.15 * sc, 12);
      snout.rotateX(Math.PI * 0.54);
      pushLocal(statueParts, snout, 0, topY + 0.435 * sc, 0.175 * sc);

      for (const es of [-1, 1]) {
        const ear = new THREE.ConeGeometry(0.032 * sc, 0.115 * sc, 6);
        ear.rotateZ(-es * 0.18);
        ear.rotateX(0.12);
        pushLocal(statueParts, ear, es * 0.052 * sc, topY + 0.555 * sc, 0.065 * sc);

        const eye = new THREE.SphereGeometry(0.012 * sc, 8, 6);
        pushLocal(glowParts, eye, es * 0.042 * sc, topY + 0.465 * sc, 0.145 * sc);
      }

      // Sweeping upright flame-shaped Kitsune tail
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, topY + 0.09 * sc, -0.14 * sc),
        new THREE.Vector3(0, topY + 0.24 * sc, -0.22 * sc),
        new THREE.Vector3(0, topY + 0.44 * sc, -0.18 * sc),
        new THREE.Vector3(0, topY + 0.58 * sc, -0.12 * sc),
      ]);
      const tailGeo = buildBishopTubeGeometry(tailCurve, 16, 10, (u) => {
        const swell = Math.sin(Math.pow(u, 0.72) * Math.PI * 0.94);
        return Math.max(0.012 * sc, 0.075 * sc * swell + 0.014 * sc * (1 - u));
      });
      tailGeo.rotateY(yaw);
      tailGeo.translate(gx, 0, gz);
      statueParts.push(tailGeo);

      // Left Kitsune holds Brass Granary Key; Right Kitsune holds Glowing Hōju Jewel
      if (side < 0) {
        const keyBar = makeChamferedBoxGeo(0.14 * sc, 0.018 * sc, 0.018 * sc, 0.004, 1);
        pushLocal(brassParts, keyBar, 0, topY + 0.405 * sc, 0.23 * sc);
      } else {
        const jewel = new THREE.OctahedronGeometry(0.036 * sc, 1);
        pushLocal(glowParts, jewel, 0.062 * sc, topY + 0.09 * sc, 0.14 * sc);
      }
    } else {
      // Muscular Komainu Temple Lion-Dog Guardians (Agyō right, Ungyō horned left)
      const body = makeChamferedBoxGeo(0.24 * sc, 0.26 * sc, 0.28 * sc, 0.045 * sc, 2);
      body.rotateX(0.2);
      pushLocal(statueParts, body, 0, topY + 0.17 * sc, -0.01 * sc);

      const mane = new THREE.TorusGeometry(0.115 * sc, 0.042 * sc, 10, 16);
      mane.rotateX(Math.PI * 0.45);
      pushLocal(statueParts, mane, 0, topY + 0.31 * sc, 0.05 * sc);

      const head = makeChamferedBoxGeo(0.18 * sc, 0.16 * sc, 0.19 * sc, 0.035 * sc, 2);
      pushLocal(statueParts, head, 0, topY + 0.39 * sc, 0.07 * sc);

      const jaw = makeChamferedBoxGeo(0.14 * sc, 0.055 * sc, 0.12 * sc, 0.012 * sc, 1);
      pushLocal(statueParts, jaw, 0, topY + (side > 0 ? 0.31 : 0.33) * sc, 0.12 * sc);

      for (const ls of [-1, 1]) {
        const leg = new THREE.CylinderGeometry(0.036 * sc, 0.032 * sc, 0.24 * sc, 10);
        pushLocal(statueParts, leg, ls * 0.08 * sc, topY + 0.13 * sc, 0.10 * sc);

        const curl = new THREE.SphereGeometry(0.042 * sc, 8, 8);
        pushLocal(statueParts, curl, ls * 0.095 * sc, topY + 0.38 * sc, -0.01 * sc);

        const eye = new THREE.SphereGeometry(0.015 * sc, 8, 6);
        pushLocal(glowParts, eye, ls * 0.052 * sc, topY + 0.41 * sc, 0.165 * sc);
      }

      if (side < 0) {
        // Ungyō central horn
        const horn = new THREE.ConeGeometry(0.022 * sc, 0.09 * sc, 8);
        pushLocal(brassParts, horn, 0, topY + 0.51 * sc, 0.08 * sc);
      } else {
        // Agyō brocade Temari sphere under paw
        const ball = new THREE.SphereGeometry(0.055 * sc, 12, 10);
        pushLocal(brassParts, ball, 0.08 * sc, topY + 0.06 * sc, 0.15 * sc);
      }
    }

    // Flanking Ishi-Dōrō Stone Lanterns OR Arcane Levitating Crystal Braziers
    const lx = side * (spacingX + 0.42 * sc);
    const lz = lanternZ;

    if (lanternMode === 0) {
      // Hexagonal Ishi-Dōrō Stone Lantern with TRUE CW aperture holes in Hibukuro firebox!
      const kiso = new THREE.CylinderGeometry(0.18 * sc, 0.23 * sc, 0.12 * sc, 6);
      kiso.translate(lx, 0.06 * sc, lz);
      lanternParts.push(kiso);

      const sao = new THREE.CylinderGeometry(0.082 * sc, 0.096 * sc, 0.48 * sc, 12);
      sao.translate(lx, 0.36 * sc, lz);
      lanternParts.push(sao);

      const chudai = new THREE.CylinderGeometry(0.20 * sc, 0.12 * sc, 0.09 * sc, 6);
      chudai.translate(lx, 0.64 * sc, lz);
      lanternParts.push(chudai);

      // True-aperture hollowed 6-panel Hibukuro firebox!
      const fbY = 0.685 * sc;
      const fbH = 0.21 * sc;
      const fbRadius = 0.135 * sc;
      const panelW = fbRadius * 1.12;
      for (let f = 0; f < 6; f++) {
        const ang = (f / 6) * Math.PI * 2;
        const wallShape = new THREE.Shape();
        wallShape.moveTo(-panelW * 0.5, 0);
        wallShape.lineTo(panelW * 0.5, 0);
        wallShape.lineTo(panelW * 0.5, fbH);
        wallShape.lineTo(-panelW * 0.5, fbH);
        wallShape.closePath();

        // Cut true CW lattice window aperture through every alternate face, moon crescent slot on others
        if (f % 2 === 0) {
          addCwRectHole(wallShape, -panelW * 0.15, fbH * 0.52, panelW * 0.10, fbH * 0.26);
          addCwRectHole(wallShape, panelW * 0.15, fbH * 0.52, panelW * 0.10, fbH * 0.26);
        } else {
          addCwRectHole(wallShape, 0, fbH * 0.52, panelW * 0.16, fbH * 0.22);
        }

        const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
          depth: 0.024 * sc,
          bevelEnabled: false,
        });
        wallGeo.translate(0, 0, -0.012 * sc);
        wallGeo.rotateY(-ang + Math.PI / 2);
        wallGeo.translate(
          lx + Math.cos(ang) * fbRadius,
          fbY,
          lz + Math.sin(ang) * fbRadius,
        );
        lanternParts.push(wallGeo);
      }

      // Warm glowing oil wick core inside hollowed firebox
      const flame = new THREE.OctahedronGeometry(0.055 * sc, 1);
      flame.scale(0.85, 1.35, 0.85);
      flame.translate(lx, fbY + fbH * 0.48, lz);
      glowParts.push(flame);

      // Kasa hexagonal umbrella roof & Hōju onion-bud finial
      const kasa = new THREE.ConeGeometry(0.28 * sc, 0.16 * sc, 6);
      kasa.translate(lx, fbY + fbH + 0.075 * sc, lz);
      lanternParts.push(kasa);

      const ukebana = new THREE.CylinderGeometry(0.065 * sc, 0.045 * sc, 0.04 * sc, 8);
      ukebana.translate(lx, fbY + fbH + 0.17 * sc, lz);
      lanternParts.push(ukebana);

      const hoju = new THREE.ConeGeometry(0.05 * sc, 0.09 * sc, 10);
      hoju.translate(lx, fbY + fbH + 0.23 * sc, lz);
      lanternParts.push(hoju);
    } else {
      // Arcane Obsidian Runic Obelisk & Floating Mana Crystal Brazier
      const obBase = new THREE.CylinderGeometry(0.16 * sc, 0.22 * sc, 0.14 * sc, 8);
      obBase.translate(lx, 0.07 * sc, lz);
      lanternParts.push(obBase);

      const obPillar = new THREE.CylinderGeometry(0.09 * sc, 0.14 * sc, 0.56 * sc, 6);
      obPillar.translate(lx, 0.42 * sc, lz);
      lanternParts.push(obPillar);

      const cradleRing = new THREE.TorusGeometry(0.14 * sc, 0.018 * sc, 8, 18);
      cradleRing.rotateX(Math.PI / 2);
      cradleRing.translate(lx, 0.74 * sc, lz);
      brassParts.push(cradleRing);

      const shard = new THREE.OctahedronGeometry(0.11 * sc, 0);
      shard.scale(0.75, 1.55, 0.75);
      shard.translate(lx, 0.92 * sc, lz);
      glowParts.push(shard);
    }
  }

  const ensure = (arr: THREE.BufferGeometry[]) =>
    arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.004, 0.004, 0.004);

  return {
    pedestalStoneGeo: ensure(pedParts),
    statueStoneGeo: ensure(statueParts),
    bibRedGeo: ensure(bibParts),
    brassAccentGeo: ensure(brassParts),
    glowCoreGeo: ensure(glowParts),
    lanternStoneGeo: ensure(lanternParts),
  };
}

/**
 * SUB-PART 1: Shimenawa Sacred Rope, Washi Shide & Brass Suzu Bell
 */
export const TORII_SHIMENAWA_SUZU_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'torii_shimenawa_suzu',
  shortLabel: 'Shimenawa & Suzu Bell',
  name: 'Sacred Shimenawa Braided Straw Rope, Washi Shide & Brass Suzu Bell',
  category: 'Architecture & Shrines',
  description:
    'Twist-free 3-strand Bishop-frame Shimenawa rice-straw sacred rope with pillar tie-collars, wind-reactive 4-fold zigzag Washi Shide streamers, and swinging slotted brass Suzu bell with braided tri-color pull-rope.',
  sliders: [
    { key: 'spanM', label: 'Rope Span Width', min: 1.4, max: 3.2, step: 0.1, unit: 'm' },
    { key: 'ropeThickM', label: 'Straw Braid Thickness', min: 0.055, max: 0.15, step: 0.005, unit: 'm' },
    { key: 'ropeSagM', label: 'Catenary Sag', min: 0.06, max: 0.28, step: 0.01, unit: 'm' },
    { key: 'shideCount', label: 'Washi Shide Streamers', min: 2, max: 8, step: 1, unit: '' },
    { key: 'bellRadiusM', label: 'Brass Suzu Bell Radius', min: 0.08, max: 0.19, step: 0.01, unit: 'm' },
    { key: 'pullRopeLenM', label: 'Suzu-o Pull-Rope Drop', min: 0.65, max: 1.55, step: 0.05, unit: 'm' },
    { key: 'breezeStrength', label: 'Wind Sway Speed', min: 0, max: 1.0, step: 0.05, unit: '' },
  ],
  presets: [
    {
      id: 'shimenawa_grand_izumo',
      label: 'Grand Izumo Shimenawa',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_shimenawa_suzu',
        presetId: 'shimenawa_grand_izumo',
        name: 'Grand Izumo Shimenawa & Suzu Bell',
        seed: 9101,
        geometryParams: {
          spanM: 2.3,
          ropeThickM: 0.115,
          ropeSagM: 0.16,
          shideCount: 5,
          bellRadiusM: 0.13,
          pullRopeLenM: 1.15,
          breezeStrength: 0.45,
        },
        baseColor: '#cbb279',
        accentColor: '#d4a23a',
        roughness: 0.82,
        metalness: 0.18,
        colliderStrategy: 'obb',
        massKg: 42,
        foleyProfile: 'soft_cloth',
        vrmAnchors: [
          { id: 'suzu_rope_grip', role: 'hand_grip_r', position: [0, 0.55, 0.12], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'shimenawa_shrine_haiden',
      label: 'Haiden Sanctuary Bell',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_shimenawa_suzu',
        presetId: 'shimenawa_shrine_haiden',
        name: 'Haiden Sanctuary Brass Suzu & Rope',
        seed: 9102,
        geometryParams: {
          spanM: 1.9,
          ropeThickM: 0.085,
          ropeSagM: 0.12,
          shideCount: 4,
          bellRadiusM: 0.16,
          pullRopeLenM: 1.35,
          breezeStrength: 0.55,
        },
        baseColor: '#d2bc88',
        accentColor: '#c83228',
        roughness: 0.72,
        metalness: 0.28,
        colliderStrategy: 'obb',
        massKg: 34,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'suzu_rope_grip', role: 'hand_grip_r', position: [0, 0.52, 0.12], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'shimenawa_mountain_torii',
      label: 'Slender Torii Tie-Rope',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_shimenawa_suzu',
        presetId: 'shimenawa_mountain_torii',
        name: 'Mountain Torii Shimenawa & 6 Shide',
        seed: 9103,
        geometryParams: {
          spanM: 2.6,
          ropeThickM: 0.075,
          ropeSagM: 0.18,
          shideCount: 6,
          bellRadiusM: 0.10,
          pullRopeLenM: 0.85,
          breezeStrength: 0.65,
        },
        baseColor: '#bfa66d',
        accentColor: '#e0b34c',
        roughness: 0.86,
        metalness: 0.12,
        colliderStrategy: 'obb',
        massKg: 26,
        foleyProfile: 'soft_cloth',
        vrmAnchors: [
          { id: 'suzu_rope_grip', role: 'hand_grip_r', position: [0, 0.48, 0.10], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const spanM = THREE.MathUtils.clamp(gp.spanM ?? 2.3, 1.3, 3.3);
    const ropeThickM = THREE.MathUtils.clamp(gp.ropeThickM ?? 0.11, 0.05, 0.16);
    const ropeSagM = THREE.MathUtils.clamp(gp.ropeSagM ?? 0.16, 0.05, 0.30);
    const shideCount = THREE.MathUtils.clamp(Math.round(gp.shideCount ?? 5), 2, 8);
    const bellRadiusM = THREE.MathUtils.clamp(gp.bellRadiusM ?? 0.13, 0.07, 0.20);
    const pullRopeLenM = THREE.MathUtils.clamp(gp.pullRopeLenM ?? 1.15, 0.6, 1.6);
    const breeze = THREE.MathUtils.clamp(gp.breezeStrength ?? 0.45, 0, 1);

    const strawMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#cbb279'),
      roughness: 0.88,
      metalness: 0.04,
    });
    const washiMat = new THREE.MeshStandardMaterial({
      color: 0xf9f7f0,
      roughness: 0.58,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd8a63c,
      metalness: 0.88,
      roughness: 0.22,
    });
    const redCordMat = new THREE.MeshStandardMaterial({
      color: 0xc82b22,
      roughness: 0.68,
      metalness: 0.06,
    });
    const whiteCordMat = new THREE.MeshStandardMaterial({
      color: 0xf2efe6,
      roughness: 0.72,
      metalness: 0.04,
    });
    const woodMountMat = new THREE.MeshStandardMaterial({
      color: 0xb8291e,
      roughness: 0.42,
      metalness: 0.08,
    });

    const mountHeight = ropeSagM + bellRadiusM * 2.35 + pullRopeLenM + 0.18;
    const postParts: THREE.BufferGeometry[] = [];
    for (const sgn of [-1, 1]) {
      const post = new THREE.CylinderGeometry(0.065, 0.072, mountHeight + 0.14, 14);
      post.translate(sgn * (spanM * 0.49), (mountHeight + 0.14) * 0.5, 0);
      postParts.push(post);
      const base = makeChamferedBoxGeo(0.24, 0.06, 0.24, 0.01, 1);
      base.translate(sgn * (spanM * 0.49), 0.03, 0);
      postParts.push(base);
    }
    const lintelBar = makeChamferedBoxGeo(spanM + 0.22, 0.09, 0.11, 0.014, 1);
    lintelBar.translate(0, mountHeight + 0.08, 0);
    postParts.push(lintelBar);
    const mountFrameGeo = mergeStaticGeometries(postParts);

    const built = buildShimenawaAndSuzuParts({
      spanM,
      ropeSagM,
      ropeThickM,
      shideCount,
      includeSuzu: true,
      bellRadiusM,
      pullRopeLenM,
      seed: recipe.seed,
      washiMat,
      strawMat,
      brassMat,
      redCordMat,
      whiteCordMat,
    });

    const root = new THREE.Group();
    root.name = 'torii_shimenawa_suzu_root';

    const ropeTier = new THREE.Group();
    ropeTier.name = 'shimenawa_rope_tier';
    const frameMesh = new THREE.Mesh(mountFrameGeo, woodMountMat);
    frameMesh.castShadow = true;
    const ropeMesh = new THREE.Mesh(built.strawRopeGeo, strawMat);
    ropeMesh.position.y = mountHeight;
    ropeMesh.castShadow = true;
    const collarMesh = new THREE.Mesh(built.brassCollarGeo, brassMat);
    collarMesh.position.y = mountHeight;
    ropeTier.add(frameMesh, ropeMesh, collarMesh);

    const shideTier = new THREE.Group();
    shideTier.name = 'shide_streamers_sway';
    shideTier.position.y = mountHeight;
    built.shideGroups.forEach((g) => shideTier.add(g));

    built.suzuBellPivot.position.y += mountHeight;
    const baseBellY = built.suzuBellPivot.position.y;

    root.add(ropeTier, shideTier, built.suzuBellPivot);

    return {
      root,
      needsContinuousLoop: breeze > 0.01,
      update(_dt, elapsed, explodeM) {
        shideTier.position.z = explodeM * 0.55;
        built.suzuBellPivot.position.y = baseBellY - explodeM * 0.45;
        built.suzuBellPivot.position.z = 0.055 + explodeM * 0.85;
        if (breeze > 0.01) {
          for (const g of built.shideGroups) {
            const ph = (g.userData.phase as number) ?? 0;
            g.rotation.z = Math.sin(elapsed * 2.1 + ph) * 0.14 * breeze;
            g.rotation.x = Math.cos(elapsed * 1.6 + ph * 0.7) * 0.08 * breeze;
          }
          built.suzuBellPivot.rotation.z = Math.sin(elapsed * 1.45) * 0.065 * breeze;
          built.suzuBellPivot.rotation.x = Math.cos(elapsed * 1.1) * 0.04 * breeze;
        }
      },
      dispose() {
        [
          mountFrameGeo,
          built.strawRopeGeo,
          built.brassCollarGeo,
          built.shideGeo,
          built.tasselGeo,
          built.suzuBrassGeo,
          built.suzuCordGeo,
          built.suzuWhiteCordGeo,
          strawMat,
          washiMat,
          brassMat,
          redCordMat,
          whiteCordMat,
          woodMountMat,
        ].forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const span = THREE.MathUtils.clamp(recipe.geometryParams.spanM ?? 2.3, 1.3, 3.3);
    const bellR = THREE.MathUtils.clamp(recipe.geometryParams.bellRadiusM ?? 0.13, 0.07, 0.2);
    return `
  const ropeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(${(-span * 0.5).toFixed(2)}, 1.65, 0),
    new THREE.Vector3(0, 1.48, 0.03),
    new THREE.Vector3(${(span * 0.5).toFixed(2)}, 1.65, 0),
  ]);
  const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 28, 0.065, 12, false), primaryMat);
  root.add(rope);
  const suzu = new THREE.Mesh(new THREE.SphereGeometry(${bellR.toFixed(3)}, 18, 14), accentMat);
  suzu.position.set(0, 1.32, 0.05);
  root.add(suzu);`;
  },
};

/**
 * SUB-PART 2: Inari Kitsune / Komainu Guardians & Hollowed Ishi-Dōrō Lanterns
 */
export const TORII_GUARDIANS_LANTERN_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'torii_guardians_lantern',
  shortLabel: 'Kitsune, Komainu & Tōrō',
  name: 'Shrine Guardians (Inari Kitsune / Komainu) & Hollowed Ishi-Dōrō Lanterns',
  category: 'Architecture & Shrines',
  description:
    'Paired chamfered Dai-ishi stone pedestals with Inari Kitsune fox guardians (votive red bibs, brass granary key, glowing Hōju jewel) or Komainu lion-dogs, flanked by true-aperture hollowed hexagonal Ishi-Dōrō stone lanterns.',
  sliders: [
    { key: 'guardianMode', label: 'Guardian (0=Kitsune 1=Komainu)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'lanternMode', label: 'Lantern (0=Ishi-Dōrō 1=Arcane)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'spacingX', label: 'Approach Pair Spacing', min: 0.55, max: 1.35, step: 0.05, unit: 'm' },
    { key: 'statueScale', label: 'Statue & Lantern Scale', min: 0.75, max: 1.30, step: 0.05, unit: '×' },
    { key: 'lanternOffsetZ', label: 'Lantern Depth Offset', min: -0.65, max: 0.65, step: 0.05, unit: 'm' },
    { key: 'flameGlow', label: 'Lantern Flame Intensity', min: 0.4, max: 2.8, step: 0.1, unit: '' },
  ],
  presets: [
    {
      id: 'guard_inari_kitsune_pair',
      label: 'Inari Kitsune & Ishi-Dōrō',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_guardians_lantern',
        presetId: 'guard_inari_kitsune_pair',
        name: 'Inari Kitsune Fox Guardians & Stone Lanterns',
        seed: 9111,
        geometryParams: {
          guardianMode: 0,
          lanternMode: 0,
          spacingX: 0.82,
          statueScale: 1.05,
          lanternOffsetZ: -0.28,
          flameGlow: 1.8,
        },
        baseColor: '#9ca0a4',
        accentColor: '#c92a22',
        roughness: 0.78,
        metalness: 0.08,
        colliderStrategy: 'compound_boxes',
        massKg: 640,
        foleyProfile: 'stone_crunch',
        vrmAnchors: [
          { id: 'look_kitsune', role: 'look_target', position: [0, 0.82, 0], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'guard_komainu_temple',
      label: 'Komainu Temple Lion-Dogs',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_guardians_lantern',
        presetId: 'guard_komainu_temple',
        name: 'Agyō & Ungyō Komainu Lion-Dog Pair',
        seed: 9112,
        geometryParams: {
          guardianMode: 1,
          lanternMode: 0,
          spacingX: 0.88,
          statueScale: 1.1,
          lanternOffsetZ: 0.25,
          flameGlow: 1.6,
        },
        baseColor: '#85898e',
        accentColor: '#d4a442',
        roughness: 0.82,
        metalness: 0.1,
        colliderStrategy: 'compound_boxes',
        massKg: 780,
        foleyProfile: 'stone_crunch',
        vrmAnchors: [
          { id: 'look_komainu', role: 'look_target', position: [0, 0.85, 0], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'guard_astral_fox_braziers',
      label: 'Astral Kitsune & Runic Braziers',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_guardians_lantern',
        presetId: 'guard_astral_fox_braziers',
        name: 'Obsidian Kitsune & Levitating Mana Braziers',
        seed: 9113,
        geometryParams: {
          guardianMode: 0,
          lanternMode: 1,
          spacingX: 0.85,
          statueScale: 1.05,
          lanternOffsetZ: -0.22,
          flameGlow: 2.4,
        },
        baseColor: '#252934',
        accentColor: '#38bdf8',
        roughness: 0.42,
        metalness: 0.35,
        colliderStrategy: 'compound_boxes',
        massKg: 620,
        foleyProfile: 'stone_crunch',
        vrmAnchors: [
          { id: 'look_astral', role: 'look_target', position: [0, 0.88, 0], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const guardianMode = Math.round(gp.guardianMode ?? 0);
    const lanternMode = Math.round(gp.lanternMode ?? 0);
    const spacingX = THREE.MathUtils.clamp(gp.spacingX ?? 0.82, 0.5, 1.4);
    const statueScale = THREE.MathUtils.clamp(gp.statueScale ?? 1.05, 0.7, 1.35);
    const lanternOffsetZ = THREE.MathUtils.clamp(gp.lanternOffsetZ ?? -0.28, -0.7, 0.7);
    const flameGlow = THREE.MathUtils.clamp(gp.flameGlow ?? 1.8, 0.2, 3.0);

    // Grounded flagstone sando base pad unifying the left & right guardian pair cleanly
    const sandoSlab = makeChamferedBoxGeo((spacingX + 0.72 * statueScale) * 2, 0.06, 1.45, 0.014, 1);
    sandoSlab.translate(0, 0.03, lanternOffsetZ * 0.5);

    const built = buildGuardiansAndLanternParts({
      guardianMode,
      lanternMode,
      spacingX,
      guardianZ: 0.14,
      lanternZ: lanternOffsetZ - 0.14,
      statueScale,
    });

    const pedGeo = mergeStaticGeometries([sandoSlab, built.pedestalStoneGeo]);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#9ca0a4'),
      roughness: recipe.materialParams.roughness ?? 0.78,
      metalness: recipe.materialParams.metalness ?? 0.08,
    });
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x6f747c,
      roughness: 0.86,
      metalness: 0.06,
    });
    const bibMat = new THREE.MeshStandardMaterial({
      color: 0xc9261e,
      roughness: 0.65,
      metalness: 0.04,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd8a63c,
      metalness: 0.88,
      roughness: 0.22,
    });
    const glowColor = lanternMode === 1 ? 0x38bdf8 : 0xffaa33;
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: glowColor,
      emissiveIntensity: flameGlow,
      roughness: 0.15,
    });

    const root = new THREE.Group();
    root.name = 'torii_guardians_lantern_root';

    const pedTier = new THREE.Group();
    pedTier.name = 'guardian_pedestal_tier';
    const mPed = new THREE.Mesh(pedGeo, pedMat);
    mPed.castShadow = true;
    mPed.receiveShadow = true;
    pedTier.add(mPed);

    const statueTier = new THREE.Group();
    statueTier.name = 'guardian_statues_tier';
    const mStat = new THREE.Mesh(built.statueStoneGeo, stoneMat);
    mStat.castShadow = true;
    statueTier.add(
      mStat,
      new THREE.Mesh(built.bibRedGeo, bibMat),
      new THREE.Mesh(built.brassAccentGeo, brassMat),
    );

    const lanternTier = new THREE.Group();
    lanternTier.name = 'shrine_lantern_tier';
    const mLantern = new THREE.Mesh(built.lanternStoneGeo, stoneMat);
    mLantern.castShadow = true;
    const mGlow = new THREE.Mesh(built.glowCoreGeo, glowMat);
    lanternTier.add(mLantern, mGlow);

    root.add(pedTier, statueTier, lanternTier);

    return {
      root,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        statueTier.position.y = explodeM * 0.65;
        lanternTier.position.z = -explodeM * 0.75;
        glowMat.emissiveIntensity = flameGlow * (0.9 + Math.sin(elapsed * 4.2) * 0.12);
      },
      dispose() {
        [
          pedGeo,
          built.statueStoneGeo,
          built.bibRedGeo,
          built.brassAccentGeo,
          built.glowCoreGeo,
          built.lanternStoneGeo,
          stoneMat,
          pedMat,
          bibMat,
          brassMat,
          glowMat,
        ].forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const sx = THREE.MathUtils.clamp(recipe.geometryParams.spacingX ?? 0.82, 0.5, 1.4);
    return `
  for (const sgn of [-1, 1]) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.36, 0.54), secondaryMat);
    ped.position.set(sgn * ${sx.toFixed(2)}, 0.18, 0);
    root.add(ped);
    const guardian = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.48, 12), primaryMat);
    guardian.position.set(sgn * ${sx.toFixed(2)}, 0.60, 0);
    root.add(guardian);
  }`;
  },
};
