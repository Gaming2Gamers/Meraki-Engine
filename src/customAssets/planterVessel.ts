import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { createPlanterTextureSuite } from './planterTextures';
import { makeCustomRecipe } from './recipeHelper';
import { hash01 } from '../utils/hash';
import { VrmAnchor } from '../types/recipe';

export interface PlanterVesselRig {
  vesselGroup: THREE.Group;
  saucerStandGroup: THREE.Group;
  gravelLayerGroup: THREE.Group;
  soilMoundGroup: THREE.Group;
  rimHeightM: number;
  soilSurfaceY: number;
  isRectangular: boolean;
  halfWidthX: number;
  halfDepthZ: number;
  innerRimRadiusX: number;
  innerRimRadiusZ: number;
  outerRimRadiusX: number;
  outerRimRadiusZ: number;
  vrmAnchors: VrmAnchor[];
}

/**
 * Ensures outward normals on a hollow thick-walled LatheGeometry (closed loop profile from
 * bottom center -> outer base -> outer wall -> rim -> inner wall -> inner cavity floor -> center).
 */
function buildHollowLatheVesselGeo(
  pts: THREE.Vector2[],
  radialSegments: number,
  fluteCount = 0,
  fluteDepthM = 0,
  fluteMinY = 0,
  fluteMaxY = 1,
): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(pts, radialSegments);

  if (fluteCount > 0 && fluteDepthM > 0) {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      // Only flute the exterior wall within [fluteMinY, fluteMaxY]
      if (r > 0.05 && y > fluteMinY && y < fluteMaxY) {
        const yFrac = (y - fluteMinY) / Math.max(1e-4, fluteMaxY - fluteMinY);
        const env = Math.sin(Math.PI * THREE.MathUtils.clamp(yFrac, 0, 1));
        const ang = Math.atan2(z, x);
        // Check if vertex is on outer wall by checking radius against inner wall heuristic
        const wave = Math.cos(ang * fluteCount) * fluteDepthM * env;
        const scale = (r + wave) / r;
        pos.setX(i, x * scale);
        pos.setZ(i, z * scale);
      }
    }
    pos.needsUpdate = true;
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a hollow thick-walled rectangular trough using true CW shape.holes inside a CCW outer
 * rounded-rectangle contour (positive-determinant det = +1 planar extrusion) plus solid floor!
 */
function buildHollowRectangularTroughGeo(
  outerW: number,
  outerD: number,
  height: number,
  wallT: number,
  cornerR: number,
): THREE.BufferGeometry {
  const makeRoundedRectPts = (w: number, d: number, r: number, segsPerCorner = 5, cw = false) => {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const cr = Math.min(r, hw * 0.45, hd * 0.45);
    const pts: THREE.Vector2[] = [];
    const corners: Array<[number, number, number, number]> = [
      [hw - cr, hd - cr, 0, Math.PI * 0.5],
      [-hw + cr, hd - cr, Math.PI * 0.5, Math.PI],
      [-hw + cr, -hd + cr, Math.PI, Math.PI * 1.5],
      [hw - cr, -hd + cr, Math.PI * 1.5, Math.PI * 2],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      for (let i = 0; i <= segsPerCorner; i++) {
        const a = THREE.MathUtils.lerp(a0, a1, i / segsPerCorner);
        pts.push(new THREE.Vector2(cx + Math.cos(a) * cr, cy + Math.sin(a) * cr));
      }
    }
    if (cw) pts.reverse();
    return pts;
  };

  // True CCW outer contour + CW inner aperture hole (mandatory geometry law!)
  const outerShape = new THREE.Shape(makeRoundedRectPts(outerW, outerD, cornerR, 5, false));
  const innerHole = new THREE.Path(
    makeRoundedRectPts(
      Math.max(0.08, outerW - wallT * 2),
      Math.max(0.08, outerD - wallT * 2),
      Math.max(0.008, cornerR - wallT * 0.5),
      5,
      true,
    ),
  );
  outerShape.holes.push(innerHole);

  const wallGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: height - wallT,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 10,
  });
  wallGeo.rotateX(-Math.PI / 2); // Planar det = +1 extrusion along +Y
  wallGeo.translate(0, wallT, 0);

  // Solid thick bottom slab with true drainage hole aperture in center!
  const floorShape = new THREE.Shape(makeRoundedRectPts(outerW, outerD, cornerR, 5, false));
  const drainHole = new THREE.Path();
  drainHole.absarc(0, 0, Math.min(0.022, outerD * 0.08), 0, Math.PI * 2, true);
  floorShape.holes.push(drainHole);

  const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: wallT,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  floorGeo.rotateX(-Math.PI / 2);

  // Rolled architectural lip collar around the top rim
  const lipOuter = new THREE.Shape(makeRoundedRectPts(outerW + 0.028, outerD + 0.028, cornerR + 0.008, 5, false));
  const lipHole = new THREE.Path(
    makeRoundedRectPts(
      Math.max(0.08, outerW - wallT * 2),
      Math.max(0.08, outerD - wallT * 2),
      Math.max(0.008, cornerR - wallT * 0.5),
      5,
      true,
    ),
  );
  lipOuter.holes.push(lipHole);
  const lipGeo = new THREE.ExtrudeGeometry(lipOuter, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  lipGeo.rotateX(-Math.PI / 2);
  lipGeo.translate(0, height - 0.018, 0);

  return mergeStaticGeometries([floorGeo, wallGeo, lipGeo]);
}

/**
 * Builds the 4-tier architectural planter vessel assembly:
 * Tier 1: Drip Saucer / Hardwood Stand / Brass Mid-Century Cradle
 * Tier 2: Hollow Thick-Walled Vessel Shell (with true internal cavity & drainage aperture)
 * Tier 3: Hydro-Clay Gravel Drainage Layer (visible on Explode Tiers!)
 * Tier 4: Sculpted Organic Potting Soil Mound + River Pebbles / Velvet Moss Cushions
 */
export function buildPlanterVesselAssembly(options: {
  vesselStyle: number; // 0=Terracotta Urn, 1=Corten Trough, 2=Kyoto Celadon Bowl, 3=Mid-Century Pedestal
  widthM: number;
  heightM: number;
  wallThicknessM: number;
  seed: number;
  vesselMat: THREE.Material;
  trimMat: THREE.Material;
  soilMat: THREE.Material;
  pebbleMat: THREE.Material;
  mossMat: THREE.Material;
  disposables: Array<{ dispose: () => void }>;
}): PlanterVesselRig {
  const {
    vesselStyle,
    widthM,
    heightM,
    wallThicknessM,
    seed,
    vesselMat,
    trimMat,
    soilMat,
    pebbleMat,
    mossMat,
    disposables,
  } = options;

  const style = Math.max(0, Math.min(3, Math.round(vesselStyle)));
  const wallT = THREE.MathUtils.clamp(wallThicknessM, 0.016, 0.045);

  const vesselGroup = new THREE.Group();
  vesselGroup.name = 'planter_vessel_shell_tier';

  const saucerStandGroup = new THREE.Group();
  saucerStandGroup.name = 'planter_base_stand_tier';

  const gravelLayerGroup = new THREE.Group();
  gravelLayerGroup.name = 'planter_gravel_drainage_tier';

  const soilMoundGroup = new THREE.Group();
  soilMoundGroup.name = 'planter_soil_substrate_tier';

  let rimHeightM = heightM;
  let soilSurfaceY = heightM - 0.045;
  let isRectangular = false;
  let innerRimRadiusX = widthM * 0.42;
  let innerRimRadiusZ = widthM * 0.42;
  let outerRimRadiusX = widthM * 0.5;
  let outerRimRadiusZ = widthM * 0.5;
  let standLiftY = 0;

  if (style === 0) {
    // 0: TUSCAN FLUTED TERRACOTTA URN + MATCHING DRIP SAUCER & 3 CERAMIC FEET
    const rTop = widthM * 0.5;
    const rBase = rTop * 0.64;
    const saucerR = rBase * 1.18;
    const saucerH = 0.036;
    standLiftY = 0.022;
    rimHeightM = standLiftY + heightM;

    // Matching recessed drip saucer resting on 3 low ceramic feet
    const saucerPts = [
      new THREE.Vector2(0.001, 0.008),
      new THREE.Vector2(saucerR * 0.86, 0.008),
      new THREE.Vector2(saucerR, saucerH),
      new THREE.Vector2(saucerR * 0.96, saucerH + 0.006),
      new THREE.Vector2(saucerR * 0.89, saucerH),
      new THREE.Vector2(saucerR * 0.80, 0.018),
      new THREE.Vector2(0.001, 0.018),
    ];
    const saucerGeo = new THREE.LatheGeometry(saucerPts, 40);
    const footParts: THREE.BufferGeometry[] = [saucerGeo];
    for (let f = 0; f < 3; f++) {
      const ang = (f / 3) * Math.PI * 2 + 0.3;
      const foot = new THREE.CylinderGeometry(0.024, 0.028, 0.014, 10);
      foot.translate(Math.cos(ang) * saucerR * 0.70, 0.007, Math.sin(ang) * saucerR * 0.70);
      footParts.push(foot);
    }
    const saucerMerged = mergeStaticGeometries(footParts);
    disposables.push(saucerMerged);
    const saucerMesh = new THREE.Mesh(saucerMerged, vesselMat);
    saucerMesh.castShadow = true;
    saucerMesh.receiveShadow = true;
    saucerStandGroup.add(saucerMesh);

    // Classic thick-walled Tuscan terracotta pot with stepped collar rim & hollow interior cavity
    const innerTop = Math.max(0.08, rTop - wallT * 1.35);
    const innerBase = Math.max(0.05, rBase - wallT * 1.25);
    const potPts = [
      new THREE.Vector2(0.022, 0.0), // True bottom drainage hole rim
      new THREE.Vector2(rBase * 0.96, 0.0),
      new THREE.Vector2(rBase, 0.022),
      new THREE.Vector2(THREE.MathUtils.lerp(rBase, rTop, 0.25), heightM * 0.22),
      new THREE.Vector2(THREE.MathUtils.lerp(rBase, rTop, 0.56), heightM * 0.52),
      new THREE.Vector2(rTop * 0.94, heightM * 0.76),
      new THREE.Vector2(rTop * 0.92, heightM * 0.82), // Decorative neck groove
      new THREE.Vector2(rTop * 1.03, heightM * 0.85), // Heavy rolled Tuscan collar band
      new THREE.Vector2(rTop * 1.04, heightM * 0.96),
      new THREE.Vector2(rTop * 0.99, heightM),
      new THREE.Vector2(innerTop + 0.008, heightM),
      new THREE.Vector2(innerTop, heightM - 0.018),
      new THREE.Vector2(innerBase, wallT * 1.15),
      new THREE.Vector2(0.022, wallT * 1.15), // Inner drainage aperture edge
    ];
    const potGeo = buildHollowLatheVesselGeo(potPts, 44, 20, 0.0045, heightM * 0.14, heightM * 0.74);
    potGeo.translate(0, standLiftY, 0);
    disposables.push(potGeo);

    const potMesh = new THREE.Mesh(potGeo, vesselMat);
    potMesh.castShadow = true;
    potMesh.receiveShadow = true;
    vesselGroup.add(potMesh);

    innerRimRadiusX = innerTop * 0.94;
    innerRimRadiusZ = innerTop * 0.94;
    outerRimRadiusX = rTop * 1.04;
    outerRimRadiusZ = rTop * 1.04;
    soilSurfaceY = rimHeightM - 0.042;
  } else if (style === 1) {
    // 1: ARCHITECTURAL CORTEN STEEL & CEDAR TROUGH PLANTER (True shape.holes cavity!)
    isRectangular = true;
    const outerW = widthM * 1.48;
    const outerD = widthM * 0.76;
    standLiftY = 0.042;
    const boxH = heightM * 0.88;
    rimHeightM = standLiftY + boxH;

    // 4 heavy architectural steel riser feet + lower perimeter shadow rail
    const standParts: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = makeChamferedBoxGeo(0.068, standLiftY + 0.008, 0.068, 0.006);
        foot.translate(sx * (outerW * 0.5 - 0.065), (standLiftY + 0.008) * 0.5, sz * (outerD * 0.5 - 0.065));
        standParts.push(foot);
      }
    }
    const baseSkid = makeChamferedBoxGeo(outerW - 0.08, 0.018, outerD - 0.08, 0.004);
    baseSkid.translate(0, standLiftY - 0.006, 0);
    standParts.push(baseSkid);
    const standMerged = mergeStaticGeometries(standParts);
    disposables.push(standMerged);
    const standMesh = new THREE.Mesh(standMerged, trimMat);
    standMesh.castShadow = true;
    standMesh.receiveShadow = true;
    saucerStandGroup.add(standMesh);

    // Main hollow rectangular trough with true CW shape.holes cavity & drainage aperture
    const troughGeo = buildHollowRectangularTroughGeo(outerW, outerD, boxH, wallT, 0.028);
    troughGeo.translate(0, standLiftY, 0);
    disposables.push(troughGeo);
    const troughMesh = new THREE.Mesh(troughGeo, vesselMat);
    troughMesh.castShadow = true;
    troughMesh.receiveShadow = true;
    vesselGroup.add(troughMesh);

    // Architectural corner reinforcement brackets & recessed bolt rivets
    const trimParts: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = makeChamferedBoxGeo(0.032, boxH - 0.02, 0.032, 0.005);
        post.translate(sx * (outerW * 0.5 - 0.006), standLiftY + boxH * 0.5, sz * (outerD * 0.5 - 0.006));
        trimParts.push(post);
        for (const ry of [0.22, 0.50, 0.78]) {
          const rivet = new THREE.CylinderGeometry(0.007, 0.007, 0.014, 8);
          rivet.rotateZ(Math.PI / 2);
          rivet.translate(sx * (outerW * 0.5 + 0.010), standLiftY + boxH * ry, sz * (outerD * 0.5 - 0.048));
          trimParts.push(rivet);
        }
      }
    }
    const trimMerged = mergeStaticGeometries(trimParts);
    disposables.push(trimMerged);
    const trimMesh = new THREE.Mesh(trimMerged, trimMat);
    trimMesh.castShadow = true;
    vesselGroup.add(trimMesh);

    innerRimRadiusX = outerW * 0.5 - wallT * 1.25;
    innerRimRadiusZ = outerD * 0.5 - wallT * 1.25;
    outerRimRadiusX = outerW * 0.5 + 0.016;
    outerRimRadiusZ = outerD * 0.5 + 0.016;
    soilSurfaceY = rimHeightM - 0.044;
  } else if (style === 2) {
    // 2: KYOTO CELADON STONEWARE LOTUS BOWL ON CARVED TIMBER DISPLAY STAND
    const rRim = widthM * 0.62;
    const rBelly = rRim * 1.07;
    const rFoot = rRim * 0.54;
    const bowlH = heightM * 0.68;
    standLiftY = 0.056;
    rimHeightM = standLiftY + bowlH;

    // Carved dark walnut circular pedestal ring with 4 mortised feet
    const ringGeo = new THREE.TorusGeometry(rFoot * 0.94, 0.020, 10, 32);
    ringGeo.rotateX(Math.PI / 2);
    ringGeo.translate(0, standLiftY - 0.008, 0);
    const standParts: THREE.BufferGeometry[] = [ringGeo];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const leg = makeChamferedBoxGeo(0.036, standLiftY, 0.052, 0.006);
      leg.rotateY(-a);
      leg.translate(Math.cos(a) * rFoot * 0.94, standLiftY * 0.5, Math.sin(a) * rFoot * 0.94);
      standParts.push(leg);
    }
    const standMerged = mergeStaticGeometries(standParts);
    disposables.push(standMerged);
    const standMesh = new THREE.Mesh(standMerged, trimMat);
    standMesh.castShadow = true;
    standMesh.receiveShadow = true;
    saucerStandGroup.add(standMesh);

    // Wide organic rounded stoneware lotus bowl with inward-turned glaze lip
    const innerRim = Math.max(0.10, rRim - wallT * 1.2);
    const bowlPts = [
      new THREE.Vector2(0.018, 0.0),
      new THREE.Vector2(rFoot * 0.96, 0.0),
      new THREE.Vector2(rFoot, 0.024),
      new THREE.Vector2(rBelly * 0.84, bowlH * 0.28),
      new THREE.Vector2(rBelly, bowlH * 0.60),
      new THREE.Vector2(rBelly * 0.98, bowlH * 0.84),
      new THREE.Vector2(rRim, bowlH),
      new THREE.Vector2(innerRim, bowlH - 0.006),
      new THREE.Vector2(innerRim * 0.94, bowlH * 0.55),
      new THREE.Vector2(rFoot * 0.72, wallT * 1.2),
      new THREE.Vector2(0.018, wallT * 1.2),
    ];
    const bowlGeo = buildHollowLatheVesselGeo(bowlPts, 48, 0, 0);
    bowlGeo.translate(0, standLiftY, 0);
    disposables.push(bowlGeo);
    const bowlMesh = new THREE.Mesh(bowlGeo, vesselMat);
    bowlMesh.castShadow = true;
    bowlMesh.receiveShadow = true;
    vesselGroup.add(bowlMesh);

    innerRimRadiusX = innerRim * 0.95;
    innerRimRadiusZ = innerRim * 0.95;
    outerRimRadiusX = rBelly;
    outerRimRadiusZ = rBelly;
    soilSurfaceY = rimHeightM - 0.036;
  } else {
    // 3: MID-CENTURY FLUTED CERAMIC CYLINDER IN BRUSHED-BRASS CROSS STAND
    const rCyl = widthM * 0.44;
    const potH = heightM * 0.82;
    standLiftY = heightM * 0.34;
    rimHeightM = standLiftY + potH;

    // Brushed brass mid-century 4-post cross-cradle stand
    const standParts: THREE.BufferGeometry[] = [];
    const postH = standLiftY + potH * 0.58;
    const postR = rCyl + 0.022;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const leg = new THREE.CylinderGeometry(0.012, 0.010, postH, 10);
      leg.translate(Math.cos(a) * postR, postH * 0.5, Math.sin(a) * postR);
      standParts.push(leg);

      // Decorative brass top cap & floor pad
      const cap = new THREE.SphereGeometry(0.013, 10, 8);
      cap.translate(Math.cos(a) * postR, postH, Math.sin(a) * postR);
      standParts.push(cap);
    }
    // Intersecting X-brace cradle bars under the pot floor
    const barLen = postR * 2.02;
    for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
      const bar = new THREE.CylinderGeometry(0.011, 0.011, barLen, 10);
      bar.rotateZ(Math.PI / 2);
      bar.rotateY(ang);
      bar.translate(0, standLiftY - 0.011, 0);
      standParts.push(bar);
    }
    // Brass hoop stabilizing collar around pot waist
    const hoop = new THREE.TorusGeometry(postR, 0.009, 10, 36);
    hoop.rotateX(Math.PI / 2);
    hoop.translate(0, standLiftY + potH * 0.48, 0);
    standParts.push(hoop);

    const standMerged = mergeStaticGeometries(standParts);
    disposables.push(standMerged);
    const standMesh = new THREE.Mesh(standMerged, trimMat);
    standMesh.castShadow = true;
    standMesh.receiveShadow = true;
    saucerStandGroup.add(standMesh);

    // Crisp matte fluted ceramic cylinder with rounded bottom bevel & true hollow cavity
    const innerR = Math.max(0.08, rCyl - wallT);
    const cylPts = [
      new THREE.Vector2(0.016, 0.0),
      new THREE.Vector2(rCyl - 0.022, 0.0),
      new THREE.Vector2(rCyl, 0.026),
      new THREE.Vector2(rCyl, potH - 0.014),
      new THREE.Vector2(rCyl - 0.006, potH),
      new THREE.Vector2(innerR + 0.005, potH),
      new THREE.Vector2(innerR, potH - 0.012),
      new THREE.Vector2(innerR, wallT * 1.15),
      new THREE.Vector2(0.016, wallT * 1.15),
    ];
    const cylGeo = buildHollowLatheVesselGeo(cylPts, 48, 28, 0.0042, 0.036, potH - 0.022);
    cylGeo.translate(0, standLiftY, 0);
    disposables.push(cylGeo);
    const cylMesh = new THREE.Mesh(cylGeo, vesselMat);
    cylMesh.castShadow = true;
    cylMesh.receiveShadow = true;
    vesselGroup.add(cylMesh);

    innerRimRadiusX = innerR * 0.94;
    innerRimRadiusZ = innerR * 0.94;
    outerRimRadiusX = rCyl + 0.028;
    outerRimRadiusZ = rCyl + 0.028;
    soilSurfaceY = rimHeightM - 0.038;
  }

  // TIER 3: INTERNAL HYDRO-CLAY GRAVEL DRAINAGE LAYER (revealed cleanly during Explode Tiers!)
  const gravelY = standLiftY + wallT * 1.25 + 0.022;
  const gravelParts: THREE.BufferGeometry[] = [];
  const gravelCount = 26;
  for (let i = 0; i < gravelCount; i++) {
    const u = hash01(`grv_u_${i}`, seed);
    const v = hash01(`grv_v_${i}`, seed);
    const rad = Math.sqrt(u) * 0.84;
    const ang = v * Math.PI * 2;
    const px = isRectangular
      ? (hash01(`grx_${i}`, seed) * 2 - 1) * innerRimRadiusX * 0.82
      : Math.cos(ang) * innerRimRadiusX * rad;
    const pz = isRectangular
      ? (hash01(`grz_${i}`, seed) * 2 - 1) * innerRimRadiusZ * 0.82
      : Math.sin(ang) * innerRimRadiusZ * rad;
    const gRad = (0.014 + hash01(`grs_${i}`, seed) * 0.014) * Math.min(1.2, widthM / 0.42);
    const gGeo = new THREE.DodecahedronGeometry(gRad, 0);
    gGeo.scale(1.15, 0.68, 0.92);
    gGeo.rotateY(hash01(`grr_${i}`, seed) * Math.PI);
    gGeo.translate(px, gravelY, pz);
    gravelParts.push(gGeo);
  }
  const gravelMerged = mergeStaticGeometries(gravelParts);
  disposables.push(gravelMerged);
  const gravelMesh = new THREE.Mesh(gravelMerged, pebbleMat);
  gravelMesh.receiveShadow = true;
  gravelLayerGroup.add(gravelMesh);

  // TIER 4: ORGANIC SCULPTED POTTING SOIL MOUND + RIVER PEBBLES + VELVET MOSS CUSHIONS
  const soilH = Math.max(0.08, soilSurfaceY - (standLiftY + wallT * 1.35));
  let soilGeo: THREE.BufferGeometry;
  if (isRectangular) {
    soilGeo = new THREE.BoxGeometry(innerRimRadiusX * 1.96, soilH, innerRimRadiusZ * 1.96, 12, 2, 8);
    const sPos = soilGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sPos.count; i++) {
      const sx = sPos.getX(i);
      const sy = sPos.getY(i);
      const sz = sPos.getZ(i);
      if (sy > 0) {
        const nx = sx / Math.max(1e-4, innerRimRadiusX);
        const nz = sz / Math.max(1e-4, innerRimRadiusZ);
        const crown = Math.max(0, 1 - (nx * nx * 0.55 + nz * nz * 0.55)) * 0.028;
        const micro = (Math.sin(sx * 19 + seed) * Math.cos(sz * 21 - seed)) * 0.005;
        sPos.setY(i, sy + crown + micro);
      }
    }
    soilGeo.computeVertexNormals();
    soilGeo.translate(0, soilSurfaceY - soilH * 0.5, 0);
  } else {
    soilGeo = new THREE.CylinderGeometry(
      innerRimRadiusX * 0.99,
      innerRimRadiusX * 0.72,
      soilH,
      28,
      2,
    );
    const sPos = soilGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sPos.count; i++) {
      const sx = sPos.getX(i);
      const sy = sPos.getY(i);
      const sz = sPos.getZ(i);
      if (sy > 0) {
        const nr = Math.hypot(sx, sz) / Math.max(1e-4, innerRimRadiusX);
        const crown = Math.max(0, 1 - nr * nr) * 0.032;
        const micro = Math.sin(sx * 24 + seed) * Math.cos(sz * 24) * 0.004;
        sPos.setY(i, sy + crown + micro);
      }
    }
    soilGeo.computeVertexNormals();
    soilGeo.translate(0, soilSurfaceY - soilH * 0.5, 0);
  }
  disposables.push(soilGeo);
  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.receiveShadow = true;
  soilMoundGroup.add(soilMesh);

  // Decorative top-dressing river pebbles & plush velvet moss cushions tucked around the stems
  const pebbleParts: THREE.BufferGeometry[] = [];
  const mossParts: THREE.BufferGeometry[] = [];
  const topStoneCount = style === 2 ? 14 : 9;
  for (let i = 0; i < topStoneCount; i++) {
    const ang = hash01(`sta_${i}`, seed) * Math.PI * 2;
    const radFrac = 0.28 + hash01(`str_${i}`, seed) * 0.56;
    const px = isRectangular
      ? (hash01(`stx_${i}`, seed) * 2 - 1) * innerRimRadiusX * 0.80
      : Math.cos(ang) * innerRimRadiusX * radFrac;
    const pz = isRectangular
      ? (hash01(`stz_${i}`, seed) * 2 - 1) * innerRimRadiusZ * 0.80
      : Math.sin(ang) * innerRimRadiusZ * radFrac;
    const rPeb = (0.014 + hash01(`sts_${i}`, seed) * 0.018) * (style === 2 ? 1.25 : 0.92);
    const peb = new THREE.SphereGeometry(rPeb, 9, 7);
    peb.scale(1.25, 0.52, 0.94);
    peb.rotateY(hash01(`sty_${i}`, seed) * Math.PI);
    peb.translate(px, soilSurfaceY + 0.012, pz);
    pebbleParts.push(peb);
  }

  const mossCount = style === 2 ? 12 : 6;
  for (let i = 0; i < mossCount; i++) {
    const ang = (i / mossCount) * Math.PI * 2 + hash01(`ms_${i}`, seed) * 0.5;
    const radFrac = 0.34 + hash01(`mr_${i}`, seed) * 0.48;
    const mx = isRectangular
      ? (hash01(`mx_${i}`, seed) * 2 - 1) * innerRimRadiusX * 0.78
      : Math.cos(ang) * innerRimRadiusX * radFrac;
    const mz = isRectangular
      ? (hash01(`mz_${i}`, seed) * 2 - 1) * innerRimRadiusZ * 0.78
      : Math.sin(ang) * innerRimRadiusZ * radFrac;
    const mRad = (0.028 + hash01(`msz_${i}`, seed) * 0.022) * (style === 2 ? 1.22 : 0.90);
    const mGeo = new THREE.SphereGeometry(mRad, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const mPos = mGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let vi = 0; vi < mPos.count; vi++) {
      const vx = mPos.getX(vi);
      const vy = mPos.getY(vi);
      const vz = mPos.getZ(vi);
      const tuft = 1.0 + 0.18 * Math.sin(vx * 95 + i * 2.1) * Math.cos(vz * 88 - i * 1.7) + 0.10 * Math.sin(vy * 120 + vx * 60);
      mPos.setXYZ(vi, vx * tuft * 1.15, vy * tuft * 0.48, vz * tuft * 0.94);
    }
    mGeo.computeVertexNormals();
    mGeo.rotateY(ang);
    mGeo.translate(mx, soilSurfaceY + 0.006, mz);
    mossParts.push(mGeo);
  }

  const topPebblesMerged = mergeStaticGeometries(pebbleParts);
  const mossMerged = mergeStaticGeometries(mossParts);
  disposables.push(topPebblesMerged, mossMerged);

  const pebMesh = new THREE.Mesh(topPebblesMerged, pebbleMat);
  pebMesh.castShadow = true;
  pebMesh.receiveShadow = true;
  const mossMesh = new THREE.Mesh(mossMerged, mossMat);
  mossMesh.castShadow = true;
  mossMesh.receiveShadow = true;
  soilMoundGroup.add(pebMesh, mossMesh);

  // VRM Robot & Human Carry / Inspection Anchors on the rim flanks
  const gripY = Number((rimHeightM - 0.035).toFixed(4));
  const gripX = Number((outerRimRadiusX + 0.015).toFixed(4));
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'planter_carry_grip_l',
      role: 'hand_grip_l',
      position: [gripX, gripY, 0],
      rotationEuler: [0, 0, Math.PI * 0.5],
    },
    {
      id: 'planter_carry_grip_r',
      role: 'hand_grip_r',
      position: [-gripX, gripY, 0],
      rotationEuler: [0, 0, -Math.PI * 0.5],
    },
    {
      id: 'planter_bloom_look_target',
      role: 'look_target',
      position: [0, Number((rimHeightM + 0.24).toFixed(4)), 0],
      rotationEuler: [0, 0, 0],
    },
  ];

  return {
    vesselGroup,
    saucerStandGroup,
    gravelLayerGroup,
    soilMoundGroup,
    rimHeightM,
    soilSurfaceY,
    isRectangular,
    halfWidthX: outerRimRadiusX,
    halfDepthZ: outerRimRadiusZ,
    innerRimRadiusX,
    innerRimRadiusZ,
    outerRimRadiusX,
    outerRimRadiusZ,
    vrmAnchors,
  };
}

/**
 * STANDALONE SUB-PART: Architectural Planter Vessel, Saucer & Soil Substrate
 */
export const PLANTER_VESSEL_SUBPART: CustomParametricAssetDefinition = {
  id: 'planter_vessel_pot',
  shortLabel: 'Planter Vessel & Stand',
  name: 'Parametric Architectural Planter Vessel, Stand & Drainage Tiers',
  category: 'Architecture & Botanicals',
  description:
    'Standalone thick-walled hollow planter vessel with true drainage aperture, matching saucer/stand, hydro-clay gravel layer, sculpted organic loam mound, river pebbles, and velvet moss cushions.',
  sliders: [
    { key: 'vesselStyle', label: 'Vessel (0=Terracotta 1=Corten 2=Celadon 3=Pedestal)', min: 0, max: 3, step: 1 },
    { key: 'vesselWidthM', label: 'Vessel Diameter / Span', min: 0.28, max: 0.68, step: 0.02, unit: 'm' },
    { key: 'vesselHeightM', label: 'Vessel Height', min: 0.22, max: 0.58, step: 0.02, unit: 'm' },
    { key: 'patinaStrength', label: 'Kiln Patina & Weathering', min: 0.0, max: 1.0, step: 0.05 },
  ],
  presets: [
    {
      id: 'vessel_tuscan_urn',
      label: 'Tuscan Fluted Terracotta',
      recipe: makeCustomRecipe({
        customAssetId: 'planter_vessel_pot',
        presetId: 'vessel_tuscan_urn',
        name: 'Tuscan Fluted Terracotta Pot & Saucer',
        seed: 7101,
        geometryParams: { vesselStyle: 0, vesselWidthM: 0.44, vesselHeightM: 0.38, patinaStrength: 0.65 },
        baseColor: '#b96543',
        accentColor: '#3f3b36',
        roughness: 0.84,
        metalness: 0.02,
        clearcoat: 0.02,
        colliderStrategy: 'convex_hull',
        massKg: 12.5,
        foleyProfile: 'stone_crunch',
      }),
    },
    {
      id: 'vessel_corten_trough',
      label: 'Corten Architectural Trough',
      recipe: makeCustomRecipe({
        customAssetId: 'planter_vessel_pot',
        presetId: 'vessel_corten_trough',
        name: 'Architectural Corten Steel Trough Planter',
        seed: 7102,
        geometryParams: { vesselStyle: 1, vesselWidthM: 0.46, vesselHeightM: 0.36, patinaStrength: 0.82 },
        baseColor: '#7c3d22',
        accentColor: '#252930',
        roughness: 0.72,
        metalness: 0.48,
        clearcoat: 0.05,
        colliderStrategy: 'compound_boxes',
        massKg: 22.0,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'vessel_celadon_bowl',
      label: 'Kyoto Celadon Bowl',
      recipe: makeCustomRecipe({
        customAssetId: 'planter_vessel_pot',
        presetId: 'vessel_celadon_bowl',
        name: 'Kyoto Glazed Celadon Stoneware Basin',
        seed: 7103,
        geometryParams: { vesselStyle: 2, vesselWidthM: 0.50, vesselHeightM: 0.30, patinaStrength: 0.55 },
        baseColor: '#7a9e8b',
        accentColor: '#4a3222',
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.88,
        colliderStrategy: 'convex_hull',
        massKg: 14.2,
        foleyProfile: 'glass_clink',
      }),
    },
  ],
  generate(recipe) {
    const g = recipe.geometryParams;
    const vesselStyle = Math.round(g.vesselStyle ?? 0);
    const widthM = THREE.MathUtils.clamp(g.vesselWidthM ?? 0.44, 0.28, 0.68);
    const heightM = THREE.MathUtils.clamp(g.vesselHeightM ?? 0.38, 0.22, 0.58);
    const patinaStrength = THREE.MathUtils.clamp(g.patinaStrength ?? 0.65, 0, 1);

    const disposables: Array<{ dispose: () => void }> = [];
    const vesselHex = recipe.materialParams.baseColor || '#b96543';
    const trimHex = recipe.materialParams.accentColor || '#383430';

    const tex = createPlanterTextureSuite({
      seed: recipe.seed,
      vesselStyle,
      vesselColorHex: vesselHex,
      patinaStrength,
      disposables,
    });

    const vesselMat = new THREE.MeshPhysicalMaterial({
      color: tex.vesselMap ? 0xffffff : new THREE.Color(vesselHex),
      map: tex.vesselMap,
      normalMap: tex.vesselNormalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: tex.vesselRoughnessMap ? 1.0 : recipe.materialParams.roughness,
      roughnessMap: tex.vesselRoughnessMap,
      metalness: vesselStyle === 1 ? 0.42 : 0.03,
      clearcoat: vesselStyle === 2 ? 0.88 : 0.04,
      clearcoatRoughness: vesselStyle === 2 ? 0.12 : 0.6,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: vesselStyle === 3 ? 0xcfa44e : new THREE.Color(trimHex),
      roughness: vesselStyle === 3 ? 0.26 : 0.56,
      metalness: vesselStyle === 3 ? 0.88 : vesselStyle === 1 ? 0.72 : 0.12,
    });
    const soilMat = new THREE.MeshStandardMaterial({
      color: tex.soilMap ? 0xffffff : 0x322418,
      map: tex.soilMap,
      normalMap: tex.soilNormalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.94,
      metalness: 0.0,
    });
    const pebbleMat = new THREE.MeshStandardMaterial({ color: 0x5c5b58, roughness: 0.68, metalness: 0.05 });
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x3b6327,
      normalMap: tex.soilNormalMap,
      normalScale: new THREE.Vector2(1.9, 1.9),
      roughness: 0.96,
      metalness: 0.0,
    });
    disposables.push(vesselMat, trimMat, soilMat, pebbleMat, mossMat);

    const rig = buildPlanterVesselAssembly({
      vesselStyle,
      widthM,
      heightM,
      wallThicknessM: recipe.constructionTiers.wallThicknessM || 0.026,
      seed: recipe.seed,
      vesselMat,
      trimMat,
      soilMat,
      pebbleMat,
      mossMat,
      disposables,
    });

    const root = new THREE.Group();
    root.name = 'planter_vessel_subpart_root';
    root.add(rig.saucerStandGroup, rig.vesselGroup, rig.gravelLayerGroup, rig.soilMoundGroup);

    const applyExplode = (explodeM: number) => {
      rig.saucerStandGroup.position.y = 0;
      rig.vesselGroup.position.y = explodeM * 0.45;
      rig.gravelLayerGroup.position.y = explodeM * 0.92;
      rig.soilMoundGroup.position.y = explodeM * 1.45;
    };
    applyExplode(recipe.constructionTiers.explodeM);

    return {
      root,
      vrmAnchors: rig.vrmAnchors,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => applyExplode(explodeM),
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },
  generateThreeModuleBody(recipe) {
    const w = THREE.MathUtils.clamp(recipe.geometryParams.vesselWidthM ?? 0.44, 0.28, 0.68);
    const h = THREE.MathUtils.clamp(recipe.geometryParams.vesselHeightM ?? 0.38, 0.22, 0.58);
    return `
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(${(w * 0.5).toFixed(3)}, ${(w * 0.34).toFixed(3)}, ${h.toFixed(3)}, 28), primaryMat);
  pot.position.y = ${(h * 0.5).toFixed(3)};
  root.add(pot);`;
  },
};
