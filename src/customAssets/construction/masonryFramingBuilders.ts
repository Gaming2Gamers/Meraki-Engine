import * as THREE from 'three';
import { getDefaultKinematicConstraint } from '../../config/vrmKinematics';
import { GeneratedAssetHandle } from '../../families/types';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  ConstructionBatcher,
  createConstructionMaterials,
  finalizeConstructionAsset,
  makeDefaultEulerForAxis,
  makeSocket,
} from './constructionCommon';

/**
 * Standard 8"×8"×16" (0.194m × 0.194m × 0.396m actual, 10mm mortar joint -> 0.203m × 0.406m module)
 * twin-core hollow Concrete Masonry Unit (CMU) planar footprint in `(x_2d = +X, y_2d = -Z)`.
 * Extruded with `rx = -Math.PI * 0.5` (`det = +1`) for true interior hollow cores & real face-shell thickness.
 */
function makeTwinCoreCmuShape(
  lenM: number,
  depthM: number,
  faceShellM = 0.032,
  centerWebM = 0.026,
): THREE.Shape {
  const hw = lenM * 0.5;
  const hd = depthM * 0.5;
  const shape = new THREE.Shape();
  // CCW outer contour
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  const innerHalfZ = Math.max(0.014, hd - faceShellM);
  const availCoreSpan = hw - faceShellM - centerWebM * 0.5;
  if (availCoreSpan > 0.024) {
    for (const sign of [-1, 1] as const) {
      const xMin = sign < 0 ? -hw + faceShellM : centerWebM * 0.5;
      const xMax = sign < 0 ? -centerWebM * 0.5 : hw - faceShellM;
      if (xMax - xMin < 0.018) continue;
      const hole = new THREE.Path();
      // CW winding for true interior core cutout
      hole.moveTo(xMin, -innerHalfZ);
      hole.lineTo(xMin, innerHalfZ);
      hole.lineTo(xMax, innerHalfZ);
      hole.lineTo(xMax, -innerHalfZ);
      hole.closePath();
      shape.holes.push(hole);
    }
  }
  return shape;
}

/**
 * Single-core half-block (8"×8"×8", `0.194m × 0.194m × 0.194m`) planar footprint (`CCW` outer + `CW` core hole).
 */
function makeSingleCoreHalfCmuShape(
  lenM: number,
  depthM: number,
  faceShellM = 0.032,
): THREE.Shape {
  const hw = lenM * 0.5;
  const hd = depthM * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  const ix = Math.max(0.015, hw - faceShellM);
  const iz = Math.max(0.015, hd - faceShellM);
  const hole = new THREE.Path();
  hole.moveTo(-ix, -iz);
  hole.lineTo(-ix, iz);
  hole.lineTo(ix, iz);
  hole.lineTo(ix, -iz);
  hole.closePath();
  shape.holes.push(hole);
  return shape;
}

/**
 * Open-top U-Block bond-beam / lintel cross-section (`CCW` 8-vertex U-channel in XY).
 * Extrude with `ry = Math.PI * 0.5` (`det = +1`) so U-trough runs horizontally along `X`.
 */
function makeUBlockProfileShape(depthM: number, heightM: number, wallT = 0.034, floorT = 0.038): THREE.Shape {
  const hw = depthM * 0.5;
  const hh = heightM * 0.5;
  const iw = Math.max(0.02, hw - wallT);
  const iy = -hh + floorT;
  const s = new THREE.Shape();
  s.moveTo(-hw, -hh);
  s.lineTo(hw, -hh);
  s.lineTo(hw, hh);
  s.lineTo(iw, hh);
  s.lineTo(iw, iy);
  s.lineTo(-iw, iy);
  s.lineTo(-iw, hh);
  s.lineTo(-hw, hh);
  s.closePath();
  return s;
}

/**
 * Hot-rolled structural steel lintel angle (`L 4"×3.5"×3/8"`, `CCW` 6-vertex L-profile).
 * Extrude with `ry = Math.PI * 0.5` (`det = +1`) so horizontal leg supports masonry soffit.
 */
function makeSteelLintelAngleShape(horizLegM: number, vertLegM: number, thickM: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(horizLegM, 0);
  s.lineTo(horizLegM, thickM);
  s.lineTo(thickM, thickM);
  s.lineTo(thickM, vertLegM);
  s.lineTo(0, vertLegM);
  s.closePath();
  return s;
}

function tintCmuHex(baseHex: string, seed: number, id: number, spread = 0.045): string {
  const c = new THREE.Color(baseHex);
  const delta = (hash01(id, seed) - 0.5) * spread;
  c.offsetHSL(0, 0, delta);
  return `#${c.getHexString()}`;
}

function makeRebarSocket(
  id: string,
  role: PartSocket['role'],
  label: string,
  pos: [number, number, number],
  axis: [number, number, number],
  connectsToId: string,
  barDiameterM = 0.0127,
): PartSocket {
  return {
    id,
    socketId: 'rebar_dowel_splice',
    role,
    label,
    protocol: 'ASTM A615 #4/#5 Deformed Steel Rebar Lap-Splice & Coupler Grid',
    position: [Number(pos[0].toFixed(4)), Number(pos[1].toFixed(4)), Number(pos[2].toFixed(4))],
    axis,
    rotationEuler: makeDefaultEulerForAxis(axis),
    connectsToId,
    interfaceSpec: {
      shaftDiameterM: barDiameterM,
      boreDiameterM: Number((barDiameterM + 0.0033).toFixed(4)),
      clearanceM: 0.004,
    },
  };
}

/**
 * Adds a deformed ASTM A615 billet or epoxy-coated vertical steel rebar dowel with ribbed deformations.
 */
function addVerticalDeformedRebar(
  b: ConstructionBatcher,
  rebarColor: string,
  x: number,
  yBottom: number,
  yTop: number,
  z: number,
  radiusM = 0.0078,
): void {
  const len = Math.max(0.04, yTop - yBottom);
  const cy = (yBottom + yTop) * 0.5;
  b.addCylinder('metal', rebarColor, radiusM, radiusM, len, 10, x, cy, z);
  const ribPitch = 0.055;
  const ribCount = Math.min(26, Math.max(2, Math.floor(len / ribPitch)));
  for (let i = 1; i < ribCount; i++) {
    const ry = yBottom + (i / ribCount) * len;
    b.addTorus('metal', rebarColor, radiusM * 1.08, radiusM * 0.24, 5, 10, x, ry, z, Math.PI * 0.5, 0, 0);
  }
}

/**
 * Adds a deformed horizontal bond-beam steel rebar bar along `X` or `Z` with periodic ribs.
 */
function addHorizontalDeformedRebar(
  b: ConstructionBatcher,
  rebarColor: string,
  axis: 'x' | 'z',
  spanStart: number,
  spanEnd: number,
  y: number,
  orthoCoord: number,
  radiusM = 0.0078,
): void {
  const len = Math.max(0.04, Math.abs(spanEnd - spanStart));
  const mid = (spanStart + spanEnd) * 0.5;
  if (axis === 'x') {
    b.addCylinder('metal', rebarColor, radiusM, radiusM, len, 10, mid, y, orthoCoord, 0, 0, Math.PI * 0.5);
    const ribs = Math.min(24, Math.max(2, Math.floor(len / 0.065)));
    for (let i = 1; i < ribs; i++) {
      const rx = spanStart + (i / ribs) * (spanEnd - spanStart);
      b.addTorus('metal', rebarColor, radiusM * 1.08, radiusM * 0.24, 5, 10, rx, y, orthoCoord, 0, Math.PI * 0.5, 0);
    }
  } else {
    b.addCylinder('metal', rebarColor, radiusM, radiusM, len, 10, orthoCoord, y, mid, Math.PI * 0.5, 0, 0);
    const ribs = Math.min(24, Math.max(2, Math.floor(len / 0.065)));
    for (let i = 1; i < ribs; i++) {
      const rz = spanStart + (i / ribs) * (spanEnd - spanStart);
      b.addTorus('metal', rebarColor, radiusM * 1.08, radiusM * 0.24, 5, 10, orthoCoord, y, rz, 0, 0, 0);
    }
  }
}

/**
 * Adds galvanized 9-gauge ladder-style horizontal mortar-joint wire reinforcement across a CMU bed joint.
 */
function addGalvanizedLadderJointWire(
  b: ConstructionBatcher,
  x0: number,
  x1: number,
  y: number,
  zCenter: number,
  railHalfSpanZ = 0.072,
): void {
  const span = Math.max(0.1, x1 - x0);
  const midX = (x0 + x1) * 0.5;
  const wireColor = '#cfd6df';
  for (const sz of [-1, 1] as const) {
    b.addCylinder('metal', wireColor, 0.0024, 0.0024, span, 6, midX, y, zCenter + sz * railHalfSpanZ, 0, 0, Math.PI * 0.5);
  }
  const rungs = Math.max(3, Math.floor(span / 0.203));
  for (let i = 0; i <= rungs; i++) {
    const rx = x0 + (i / rungs) * span;
    b.addCylinder('metal', wireColor, 0.0021, 0.0021, railHalfSpanZ * 2, 6, rx, y, zCenter, Math.PI * 0.5, 0, 0);
  }
}

/**
 * 1. HOUSE SUB-PART (`const_house_cmu_wall_v1`):
 * 8"×8"×16" Running-Bond CMU Cinder Block Structural Wall & Steel Rebar Assembly
 * - kind = 0: Running-Bond Hollow & Grouted CMU Wall w/ #4 Vertical Rebar Dowels & Tie-Wire
 * - kind = 1: CMU Window/Door Rough-Opening Frame w/ U-Block Bond-Beam Lintel & Stirrup Rebar Cage
 * - kind = 2: Split-Face Fluted Architectural CMU Shear Wall w/ Galvanized Ladder Joint Wire & Rebar Dowels
 */
export function buildHouseCmuWallSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 7811;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_cmu_wall_v1';
  const body = new THREE.Group();
  const masonryGroup = new THREE.Group();
  masonryGroup.name = 'cmu_wall_courses';
  const rebarGroup = new THREE.Group();
  rebarGroup.name = 'cmu_wall_rebar_cage';
  body.add(masonryGroup, rebarGroup);
  root.add(body);

  const bm = new ConstructionBatcher();
  const br = new ConstructionBatcher();

  const baseCmuHex = recipe.materialParams.baseColor || (kind === 2 ? '#b7aba0' : '#9ca3ab');
  const mortarHex = '#7c828a';
  const groutHex = '#858c93';
  const rebarHex = recipe.materialParams.accentColor || '#8b4a33';

  const moduleX = 0.406; // 16 in nominal CMU pitch
  const courseY = 0.203; // 8 in nominal course pitch
  const blockLen = 0.396;
  const halfLen = 0.193;
  const blockH = 0.194;
  const blockD = 0.194; // 8 in nominal (7-5/8 in actual)

  const fullCmuShape = makeTwinCoreCmuShape(blockLen, blockD, 0.032, 0.026);
  const halfCmuShape = makeSingleCoreHalfCmuShape(halfLen, blockD, 0.032);
  const uBlockShape = makeUBlockProfileShape(blockD, blockH, 0.032, 0.036);

  const cols = 4; // 4 × 0.406m = 1.624m modular wall width
  const courses = 6; // 6 × 0.203m = 1.218m wall height (+ protruding vertical rebar dowels)
  const wallSpanX = cols * moduleX;
  const xLeft = -wallSpanX * 0.5;
  const footingH = 0.075;

  // Concrete mudsill / starter footing Curb with mortar leveling bed
  bm.addBevelBox('masonry', '#7d838b', wallSpanX + 0.14, footingH, blockD + 0.12, 0.008, 0, footingH * 0.5, 0);

  let blockCounter = 1;
  for (let c = 0; c < courses; c++) {
    const yBase = footingH + c * courseY + 0.009;
    const isOdd = c % 2 === 1;
    const isTopBondCourse = kind === 1 && c === courses - 1;

    // Recessed horizontal Type-S mortar bed joint
    if (kind === 1 && c >= 2 && c <= 4) {
      // Split mortar bed left & right of central rough opening (`[-0.406, +0.406]`)
      bm.addBox('matte', mortarHex, moduleX - 0.016, 0.011, blockD - 0.016, xLeft + moduleX * 0.5, yBase - 0.0045, 0);
      bm.addBox('matte', mortarHex, moduleX - 0.016, 0.011, blockD - 0.016, -xLeft - moduleX * 0.5, yBase - 0.0045, 0);
    } else {
      bm.addBox('matte', mortarHex, wallSpanX - 0.018, 0.011, blockD - 0.016, 0, yBase - 0.0045, 0);
    }

    // Galvanized ladder horizontal mortar-joint wire on every 2nd course (prominent in kind === 2 & structural courses)
    if (c === 1 || c === 3 || (kind === 2 && c === 5)) {
      if (kind === 1 && c === 3) {
        addGalvanizedLadderJointWire(br, xLeft + 0.03, xLeft + moduleX - 0.03, yBase - 0.003, 0, 0.068);
        addGalvanizedLadderJointWire(br, -xLeft - moduleX + 0.03, -xLeft - 0.03, yBase - 0.003, 0, 0.068);
      } else {
        addGalvanizedLadderJointWire(br, xLeft + 0.035, -xLeft - 0.035, yBase - 0.003, 0, 0.068);
      }
    }

    if (isTopBondCourse) {
      // Continuous open-top U-block bond-beam lintel course spanning the rough opening
      for (let i = 0; i < cols; i++) {
        const cx = xLeft + (i + 0.5) * moduleX;
        const tint = tintCmuHex(baseCmuHex, seed, blockCounter++);
        bm.addExtrude('masonry', tint, uBlockShape, blockLen, cx, yBase + blockH * 0.5, 0, 0, Math.PI * 0.5, 0);
      }
      // Fresh pea-gravel lintel grout bed inside U-trough (recessed 22mm below rim so twin #5 lintel rebar & stirrups remain visible!)
      bm.addBox('masonry', groutHex, wallSpanX - 0.05, blockH - 0.062, blockD - 0.072, 0, yBase + 0.038 + (blockH - 0.062) * 0.5, 0);
      continue;
    }

    const inOpeningBand = kind === 1 && c >= 2 && c <= 4;

    if (!isOdd) {
      // Even course: 4 full 16" hollow CMU units
      for (let i = 0; i < cols; i++) {
        if (inOpeningBand && (i === 1 || i === 2)) continue;
        const cx = xLeft + (i + 0.5) * moduleX;
        const tint = tintCmuHex(baseCmuHex, seed, blockCounter++);
        bm.addExtrude('masonry', tint, fullCmuShape, blockH, cx, yBase + blockH * 0.5, 0, -Math.PI * 0.5, 0, 0);

        if (kind === 2) {
          // Split-face architectural fluted ribs on front (+Z) face shell
          for (let r = -2; r <= 2; r++) {
            bm.addBox(
              'masonry',
              tintCmuHex(baseCmuHex, seed + 17, blockCounter * 7 + r, 0.06),
              0.036,
              blockH - 0.008,
              0.014,
              cx + r * 0.076,
              yBase + blockH * 0.5,
              blockD * 0.5 + 0.006,
            );
          }
        }
      }
    } else {
      // Odd course: Running-bond half-block ends + 3 interior full blocks (or jamb half-blocks around rough opening)
      if (inOpeningBand) {
        // Left jamb: half-block at outer edge + half-block at opening jamb = 1 moduleX
        for (const [hx] of [[xLeft + moduleX * 0.25], [xLeft + moduleX * 0.75], [-xLeft - moduleX * 0.75], [-xLeft - moduleX * 0.25]]) {
          const tint = tintCmuHex(baseCmuHex, seed, blockCounter++);
          bm.addExtrude('masonry', tint, halfCmuShape, blockH, hx, yBase + blockH * 0.5, 0, -Math.PI * 0.5, 0, 0);
        }
      } else {
        const leftHalfX = xLeft + moduleX * 0.25;
        const rightHalfX = -xLeft - moduleX * 0.25;
        bm.addExtrude('masonry', tintCmuHex(baseCmuHex, seed, blockCounter++), halfCmuShape, blockH, leftHalfX, yBase + blockH * 0.5, 0, -Math.PI * 0.5, 0, 0);
        bm.addExtrude('masonry', tintCmuHex(baseCmuHex, seed, blockCounter++), halfCmuShape, blockH, rightHalfX, yBase + blockH * 0.5, 0, -Math.PI * 0.5, 0, 0);
        for (let i = 0; i < cols - 1; i++) {
          const cx = xLeft + (i + 1) * moduleX;
          const tint = tintCmuHex(baseCmuHex, seed, blockCounter++);
          bm.addExtrude('masonry', tint, fullCmuShape, blockH, cx, yBase + blockH * 0.5, 0, -Math.PI * 0.5, 0, 0);
          if (kind === 2) {
            for (let r = -2; r <= 2; r++) {
              bm.addBox(
                'masonry',
                tintCmuHex(baseCmuHex, seed + 23, blockCounter * 9 + r, 0.06),
                0.036,
                blockH - 0.008,
                0.014,
                cx + r * 0.076,
                yBase + blockH * 0.5,
                blockD * 0.5 + 0.006,
              );
            }
          }
        }
      }
    }
  }

  // Precast sloped concrete window sill under the rough opening (`kind === 1`)
  if (kind === 1) {
    const sillY = footingH + 2 * courseY + 0.016;
    bm.addBevelBox('masonry', '#bfc5cc', moduleX * 2 + 0.06, 0.036, blockD + 0.042, 0.005, 0, sillY, 0.012);
  }

  const wallTopY = footingH + courses * courseY;
  const rebarTopY = wallTopY + 0.235;

  // Vertical grouted rebar cells & deformed #4 vertical steel rebar dowels protruding above top course for next-lift lap-splicing!
  const verticalBarXs =
    kind === 1
      ? [xLeft + moduleX * 0.25, xLeft + moduleX * 0.75, -xLeft - moduleX * 0.75, -xLeft - moduleX * 0.25]
      : [xLeft + moduleX * 0.25, xLeft + moduleX * 1.25, xLeft + moduleX * 2.75, -xLeft - moduleX * 0.25];

  for (let bi = 0; bi < verticalBarXs.length; bi++) {
    const bx = verticalBarXs[bi]!;
    // Grout plug visible inside outer/end cells up to top course
    if (bi === 0 || bi === verticalBarXs.length - 1) {
      bm.addBox('masonry', groutHex, 0.118, courses * courseY - 0.03, 0.118, bx, footingH + (courses * courseY) * 0.5, 0);
    }
    addVerticalDeformedRebar(br, rebarHex, bx, 0.025, rebarTopY, 0, 0.0078);
    // Threaded / sleeve rebar splice collar at top dowel lap zone
    br.addCylinder('metal', '#64748b', 0.0135, 0.0135, 0.056, 10, bx, wallTopY + 0.032, 0);
  }

  // Horizontal bond-beam steel rebar & closed shear stirrups
  if (kind === 1) {
    const lintelBarY1 = wallTopY - 0.125;
    const lintelBarY2 = wallTopY - 0.048;
    for (const zOff of [-0.038, 0.038]) {
      addHorizontalDeformedRebar(br, rebarHex, 'x', xLeft + 0.04, -xLeft - 0.04, lintelBarY1, zOff, 0.0082);
      addHorizontalDeformedRebar(br, rebarHex, 'x', xLeft + 0.04, -xLeft - 0.04, lintelBarY2, zOff, 0.0082);
    }
    // Rectangular steel shear stirrup hoops across lintel span
    for (let sx = -0.56; sx <= 0.5601; sx += 0.16) {
      br.addBox('metal', '#cbd2d9', 0.005, 0.092, 0.088, sx, (lintelBarY1 + lintelBarY2) * 0.5, 0);
    }
  } else {
    // Top knockout bond-beam horizontal #4 tie bar wired to vertical dowels with galvanized tie-wire saddles
    const horizY = wallTopY - 0.052;
    addHorizontalDeformedRebar(br, rebarHex, 'x', xLeft + 0.05, -xLeft - 0.05, horizY, 0.026, 0.0076);
    for (const bx of verticalBarXs) {
      br.addTorus('metal', '#d1d8e0', 0.014, 0.0028, 6, 10, bx, horizY, 0.013, 0.72, 0.4, 0);
    }
  }

  bm.flush(masonryGroup, mats, dGeo, 'cmu_wall_masonry');
  br.flush(rebarGroup, mats, dGeo, 'cmu_wall_rebar');

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'cmu_wall_rebar_interact',
      role: 'interact_point',
      vrmBone: 'rightHand',
      gripPose: 'power_grip',
      label: 'Vertical Rebar Dowel Lap-Splice Point',
      position: [verticalBarXs[0]!, wallTopY + 0.12, 0.08],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point', 'power_grip'),
    },
    {
      id: 'cmu_wall_look',
      role: 'look_target',
      vrmBone: 'head',
      gripPose: 'sightline',
      label: 'CMU Twin-Core & Mortar Bed Inspection Target',
      position: [0, footingH + courses * courseY * 0.55, 0],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('look_target', 'sightline'),
    },
  ];

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeRebarSocket('cmu_wall_rebar_base_plug', 'plug', '#4 Vertical Starter Rebar Base Splice', [0, 0, 0], [0, -1, 0], 'const_house_foundation_v1'),
      makeRebarSocket('cmu_wall_rebar_top_rec', 'receptacle', '#4 Protruding Vertical Rebar Dowel Coupler', [0, rebarTopY, 0], [0, 1, 0], 'const_cmu_pilaster_corner_v1'),
      makeSocket('cmu_wall_course_flange', 'cmu_course_bed_joint', 'flange', 'Top CMU Mortar Bed & Bond-Beam Course', 'ASTM C90 8"×16" Running-Bond CMU Bed Joint', [0, wallTopY, 0], [0, 1, 0], 'const_cmu_pilaster_corner_v1'),
      makeSocket('cmu_wall_slab_plug', 'foundation_slab_anchor', 'plug', 'CMU Starter Footing Mudsill Seat', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
      makeSocket('cmu_wall_truss_flange', 'roof_truss_bearing', 'flange', 'Grouted CMU Top-Plate Bearing Sill', 'Hurricane-Tie Timber Truss Rail', [0, wallTopY, 0], [0, 1, 0], 'const_house_roof_truss_v1'),
    ],
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      rebarGroup.position.y = explodeM * 0.55;
    },
  );
}

/**
 * 2. MAIN ASSET (`const_cmu_pilaster_corner_v1`):
 * Modular CMU Corner Pilaster, Knockout Bond-Beam & Deformed Steel Rebar Cage
 * - kind = 0: 90° Interlocking CMU Corner Return & 16"×16" Grouted 4-Bar Rebar Pilaster Column
 * - kind = 1: Knockout Bond-Beam Course w/ Twin #5 Continuous Horizontal Rebar & 90° Corner Stirrups
 * - kind = 2: Perlite-Insulated Thermal CMU Stem Wall w/ Green Epoxy #4 Rebar Starter Dowels
 */
export function buildCmuPilasterCornerAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 7821;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_cmu_pilaster_corner_v1';
  const body = new THREE.Group();
  const masonryGroup = new THREE.Group();
  masonryGroup.name = 'cmu_pilaster_masonry';
  const rebarGroup = new THREE.Group();
  rebarGroup.name = 'cmu_pilaster_rebar';
  body.add(masonryGroup, rebarGroup);
  root.add(body);

  const bm = new ConstructionBatcher();
  const br = new ConstructionBatcher();

  const baseHex = recipe.materialParams.baseColor || '#9da4ac';
  const rebarHex = kind === 2 ? '#16a34a' : recipe.materialParams.accentColor || '#8b4a33';
  const mortarHex = '#787f88';
  const groutHex = '#838a92';

  const blockLen = 0.396;
  const blockH = 0.194;
  const blockD = 0.194;
  const courseY = 0.203;
  const moduleX = 0.406;

  const fullCmu = makeTwinCoreCmuShape(blockLen, blockD, 0.032, 0.026);
  const pilasterOuter = 0.396; // 16" × 16" structural pilaster column
  const pilasterShellShape = makeSingleCoreHalfCmuShape(pilasterOuter, pilasterOuter, 0.044);
  const uBlockShape = makeUBlockProfileShape(blockD, blockH, 0.032, 0.036);

  const footingH = 0.085;
  let topCourseY = footingH + 5 * courseY;
  let rebarTopY = topCourseY + 0.25;
  let socketCenterX = 0;
  let socketCenterZ = 0;

  if (kind === 0) {
    // 16"×16" Hollow CMU Pilaster Pier at (-0.28, -0.28) + 90° Interlocking Wing Returns along +X and +Z
    const px = -0.26;
    const pz = -0.26;
    socketCenterX = px;
    socketCenterZ = pz;
    const courses = 5;
    topCourseY = footingH + courses * courseY;
    rebarTopY = topCourseY + 0.26;

    // Stepped concrete pier footing pad
    bm.addBevelBox('masonry', '#777e86', 1.18, footingH, 1.18, 0.01, 0.04, footingH * 0.5, 0.04);

    let idx = 1;
    for (let c = 0; c < courses; c++) {
      const yBase = footingH + c * courseY + 0.009;
      // 16"×16" pilaster block shell
      bm.addBox('matte', mortarHex, pilasterOuter - 0.016, 0.011, pilasterOuter - 0.016, px, yBase - 0.0045, pz);
      bm.addExtrude('masonry', tintCmuHex(baseHex, seed, idx++), pilasterShellShape, blockH, px, yBase + blockH * 0.5, pz, -Math.PI * 0.5, 0, 0);

      // +X interlocking wing return
      const wx = px + pilasterOuter * 0.5 + blockLen * 0.5 + 0.01;
      bm.addBox('matte', mortarHex, blockLen - 0.014, 0.011, blockD - 0.014, wx, yBase - 0.0045, pz - (c % 2 === 0 ? 0.095 : -0.095));
      bm.addExtrude(
        'masonry',
        tintCmuHex(baseHex, seed, idx++),
        fullCmu,
        blockH,
        wx,
        yBase + blockH * 0.5,
        pz,
        -Math.PI * 0.5,
        0,
        0,
      );

      // +Z interlocking wing return (rotated 90° around Y)
      const wz = pz + pilasterOuter * 0.5 + blockLen * 0.5 + 0.01;
      bm.addBox('matte', mortarHex, blockD - 0.014, 0.011, blockLen - 0.014, px, yBase - 0.0045, wz);
      bm.addExtrude(
        'masonry',
        tintCmuHex(baseHex, seed, idx++),
        fullCmu,
        blockH,
        px,
        yBase + blockH * 0.5,
        wz,
        -Math.PI * 0.5,
        Math.PI * 0.5,
        0,
      );
    }

    // Grouted core inside lower 4 courses of 16"×16" pilaster (leaving top course partially open to inspect 4-bar rebar cage & seismic tie!)
    bm.addBox('masonry', groutHex, 0.295, 4.15 * courseY, 0.295, px, footingH + 2.075 * courseY, pz);

    // 4-Bar #5 Vertical Pilaster Steel Rebar Cage + Seismic Closed Hoop Ties + Wing Starter Dowels
    const cageHalf = 0.098;
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const bx = px + sx * cageHalf;
        const bz = pz + sz * cageHalf;
        addVerticalDeformedRebar(br, rebarHex, bx, 0.025, rebarTopY, bz, 0.0092);
        br.addCylinder('metal', '#64748b', 0.015, 0.015, 0.06, 10, bx, topCourseY + 0.034, bz);
      }
    }
    // Closed seismic hoop ties every course
    for (let c = 0; c <= courses; c++) {
      const hy = footingH + c * courseY - 0.04;
      if (hy < footingH + 0.05) continue;
      for (const s of [-1, 1] as const) {
        br.addCylinder('metal', '#cbd2d9', 0.0042, 0.0042, cageHalf * 2 + 0.02, 6, px, hy, pz + s * cageHalf, 0, 0, Math.PI * 0.5);
        br.addCylinder('metal', '#cbd2d9', 0.0042, 0.0042, cageHalf * 2 + 0.02, 6, px + s * cageHalf, hy, pz, Math.PI * 0.5, 0, 0);
      }
    }
    // Wing vertical starter dowels
    addVerticalDeformedRebar(br, rebarHex, px + pilasterOuter * 0.5 + 0.31, 0.025, rebarTopY - 0.04, pz, 0.0078);
    addVerticalDeformedRebar(br, rebarHex, px, 0.025, rebarTopY - 0.04, pz + pilasterOuter * 0.5 + 0.31, 0.0078);
  } else if (kind === 1) {
    // 90° L-Shaped Knockout Bond-Beam Course Assembly w/ Twin #5 Continuous Bent Horizontal Rebar & Vertical Dowels
    const courses = 4;
    topCourseY = footingH + courses * courseY;
    rebarTopY = topCourseY + 0.22;
    const cornerX = -0.32;
    const cornerZ = -0.32;
    socketCenterX = cornerX;
    socketCenterZ = cornerZ;

    bm.addBevelBox('masonry', '#777e86', 1.16, footingH, 1.16, 0.008, 0.06, footingH * 0.5, 0.06);

    let idx = 1;
    for (let c = 0; c < courses; c++) {
      const yBase = footingH + c * courseY + 0.009;
      const isTopBond = c >= courses - 2;
      for (let arm = 0; arm < 2; arm++) {
        const cx = cornerX + (arm + 0.5) * moduleX;
        if (isTopBond) {
          bm.addExtrude('masonry', tintCmuHex(baseHex, seed, idx++), uBlockShape, blockLen, cx, yBase + blockH * 0.5, cornerZ, 0, Math.PI * 0.5, 0);
        } else {
          bm.addExtrude('masonry', tintCmuHex(baseHex, seed, idx++), fullCmu, blockH, cx, yBase + blockH * 0.5, cornerZ, -Math.PI * 0.5, 0, 0);
        }
      }
      // Perpendicular +Z leg
      const cz = cornerZ + blockD * 0.5 + blockLen * 0.5 + 0.012;
      if (isTopBond) {
        bm.addExtrude('masonry', tintCmuHex(baseHex, seed, idx++), uBlockShape, blockLen, cornerX + blockD * 0.5, yBase + blockH * 0.5, cz, 0, 0, 0);
      } else {
        bm.addExtrude('masonry', tintCmuHex(baseHex, seed, idx++), fullCmu, blockH, cornerX + blockD * 0.5, yBase + blockH * 0.5, cz, -Math.PI * 0.5, Math.PI * 0.5, 0);
      }
    }

    // Twin #5 90-degree bent horizontal corner bond-beam bars (`addTube`) + vertical #4 dowels
    for (const [zOff, xOff, barY] of [
      [-0.036, -0.036, topCourseY - 0.055],
      [0.036, 0.036, topCourseY - 0.055],
      [0, 0, topCourseY - 0.258],
    ] as const) {
      br.addTube(
        'metal',
        rebarHex,
        [
          [cornerX + 2 * moduleX - 0.04, barY, cornerZ + zOff],
          [cornerX + blockD * 0.5 + 0.08, barY, cornerZ + zOff],
          [cornerX + blockD * 0.5 + xOff, barY, cornerZ + 0.08],
          [cornerX + blockD * 0.5 + xOff, barY, cornerZ + blockD + blockLen - 0.03],
        ],
        0.0086,
        18,
        8,
      );
    }
    for (const [vx, vz] of [
      [cornerX + blockD * 0.5, cornerZ],
      [cornerX + 1.5 * moduleX, cornerZ],
      [cornerX + blockD * 0.5, cornerZ + blockD + blockLen * 0.65],
    ] as const) {
      addVerticalDeformedRebar(br, rebarHex, vx, 0.025, rebarTopY, vz, 0.008);
    }
  } else {
    // Perlite-Insulated Thermal CMU Stem Wall w/ Rigid Foam Cell Inserts, Damp-Proof Coating & Green Epoxy #4 Rebar Dowels
    const courses = 4;
    const cols = 3;
    const spanX = cols * moduleX;
    const xLeft = -spanX * 0.5;
    topCourseY = footingH + courses * courseY;
    rebarTopY = topCourseY + 0.24;

    // Wide reinforced concrete spread footing with keyway
    bm.addBevelBox('masonry', '#767d85', spanX + 0.16, footingH, 0.36, 0.008, 0, footingH * 0.5, 0);

    let idx = 1;
    for (let c = 0; c < courses; c++) {
      const yBase = footingH + c * courseY + 0.009;
      bm.addBox('matte', mortarHex, spanX - 0.016, 0.011, blockD - 0.016, 0, yBase - 0.0045, 0);
      for (let i = 0; i < cols; i++) {
        const cx = xLeft + (i + 0.5) * moduleX;
        bm.addExtrude('masonry', tintCmuHex(baseHex, seed, idx++), fullCmu, blockH, cx, yBase + blockH * 0.5, 0, -Math.PI * 0.5, 0, 0);
        // Expanded perlite / EPS thermal foam insert in front cell + grouted epoxy-rebar cell in alternating cores
        const leftIsFoam = (i + c) % 2 === 0;
        bm.addBox(
          'matte',
          leftIsFoam ? '#67b7d1' : groutHex,
          0.118,
          blockH + 0.004,
          0.118,
          cx - 0.095,
          yBase + blockH * 0.5,
          0,
        );
        bm.addBox(
          'matte',
          leftIsFoam ? groutHex : '#67b7d1',
          0.118,
          blockH + 0.004,
          0.118,
          cx + 0.095,
          yBase + blockH * 0.5,
          0,
        );
      }
    }
    // Exterior below-grade elastomeric asphalt damp-proof membrane band along lower 2.5 courses (+Z face)
    bm.addBox('matte', '#1e232a', spanX - 0.006, courseY * 2.4, 0.007, 0, footingH + courseY * 1.2, blockD * 0.5 + 0.004);

    // Green ASTM A775 epoxy-coated #4 vertical starter dowels + anchor J-bolts
    for (const bx of [xLeft + moduleX * 0.5 - 0.095, 0.095, -xLeft - moduleX * 0.5 + 0.095]) {
      addVerticalDeformedRebar(br, '#16a34a', bx, 0.02, rebarTopY, 0, 0.008);
      br.addCylinder('metal', '#cbd2d9', 0.013, 0.013, 0.052, 10, bx, topCourseY + 0.03, 0);
    }
    addHorizontalDeformedRebar(br, '#16a34a', 'x', xLeft + 0.04, -xLeft - 0.04, topCourseY - 0.05, 0.022, 0.0076);
  }

  bm.flush(masonryGroup, mats, dGeo, 'cmu_pilaster_masonry');
  br.flush(rebarGroup, mats, dGeo, 'cmu_pilaster_rebar');

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'cmu_pilaster_rebar_interact',
      role: 'interact_point',
      vrmBone: 'rightHand',
      gripPose: 'power_grip',
      label: 'Pilaster Rebar Cage Lap-Splice Dowel',
      position: [socketCenterX, topCourseY + 0.14, socketCenterZ + 0.08],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point', 'power_grip'),
    },
    {
      id: 'cmu_pilaster_look',
      role: 'look_target',
      vrmBone: 'head',
      gripPose: 'sightline',
      label: 'CMU Corner Return & Rebar Pilaster Core',
      position: [socketCenterX, topCourseY * 0.55, socketCenterZ],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('look_target', 'sightline'),
    },
  ];

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeRebarSocket('pilaster_rebar_base_plug', 'plug', 'Footing Rebar Starter Lap-Splice Base', [socketCenterX, 0, socketCenterZ], [0, -1, 0], 'const_rebar_form_v1', 0.0159),
      makeRebarSocket('pilaster_rebar_top_rec', 'receptacle', 'Upper Lift #5 Pilaster Rebar Splice Coupler', [socketCenterX, rebarTopY, socketCenterZ], [0, 1, 0], 'const_house_cmu_wall_v1', 0.0159),
      makeSocket('pilaster_course_flange', 'cmu_course_bed_joint', 'flange', 'Interlocking CMU Course Bed Joint', 'ASTM C90 8"×16" Running-Bond CMU Bed Joint', [socketCenterX, topCourseY, socketCenterZ], [0, 1, 0], 'const_house_cmu_wall_v1'),
      makeSocket('pilaster_slab_plug', 'foundation_slab_anchor', 'plug', 'Concrete Pier & Stem-Wall Footing Seat', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    ],
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      rebarGroup.position.y = explodeM * 0.58;
    },
  );
}

/**
 * 3. MAIN ASSET (`const_masonry_arch_frame_v1`):
 * Modular Masonry Framing Portal: Brick-Veneer CMU Cavity Wall, Steel Angle Lintel Arch & Seismic Rebar Couplers
 * - kind = 0: CMU Backup + Red-Brick Veneer Cavity Wall w/ Rigid XPS Board, Corrugated Galvanized Ties, Weep Vents & #4 Rebar Dowels
 * - kind = 1: Hot-Rolled Steel Angle Lintel & Precast Keystone Masonry Arch Framing Portal w/ Rebar Bond-Beam Over-Arch
 * - kind = 2: Seismic Masonry Shear Pier w/ Threaded Steel Rebar Splice Couplers, Closed Hoop Stirrups & Orange OSHA Rebar Caps
 */
export function buildMasonryArchFrameAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 7831;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_masonry_arch_frame_v1';
  const body = new THREE.Group();
  const masonryGroup = new THREE.Group();
  masonryGroup.name = 'masonry_frame_shell';
  const rebarGroup = new THREE.Group();
  rebarGroup.name = 'masonry_frame_rebar_steel';
  body.add(masonryGroup, rebarGroup);
  root.add(body);

  const bm = new ConstructionBatcher();
  const br = new ConstructionBatcher();

  const cmuHex = '#9ca3ab';
  const brickHex = recipe.materialParams.baseColor || '#9e4332';
  const rebarHex = '#8b4a33';
  const mortarHex = '#828890';
  const groutHex = '#848b92';

  const blockLen = 0.396;
  const blockH = 0.194;
  const blockD = 0.194;
  const courseY = 0.203;
  const moduleX = 0.406;
  const fullCmu = makeTwinCoreCmuShape(blockLen, blockD, 0.032, 0.026);
  const uBlockShape = makeUBlockProfileShape(blockD, blockH, 0.032, 0.036);

  const footingH = 0.08;
  let topY = 1.18;
  let rebarTopY = 1.42;

  if (kind === 0) {
    // Stepped Building-Science Cutaway: Hollow CMU Backup Wall + XPS Cavity Board + Corrugated Galvanized Brick Ties + Running-Bond Red Clay Brick Veneer & Weep Flashing
    const cols = 3;
    const courses = 5;
    const spanX = cols * moduleX;
    const xLeft = -spanX * 0.5;
    const cmuZ = -0.11;
    topY = footingH + courses * courseY;
    rebarTopY = topY + 0.23;

    // Concrete brick-ledge foundation curb + stainless through-wall drip flashing
    bm.addBevelBox('masonry', '#777e86', spanX + 0.12, footingH, 0.46, 0.008, 0, footingH * 0.5, 0.02);
    br.addBox('metal', '#cbd5e1', spanX + 0.02, 0.006, 0.28, 0, footingH + 0.004, 0.11);

    let idx = 1;
    for (let c = 0; c < courses; c++) {
      const yBase = footingH + c * courseY + 0.009;
      bm.addBox('matte', mortarHex, spanX - 0.016, 0.011, blockD - 0.016, 0, yBase - 0.0045, cmuZ);
      for (let i = 0; i < cols; i++) {
        const cx = xLeft + (i + 0.5) * moduleX;
        bm.addExtrude('masonry', tintCmuHex(cmuHex, seed, idx++), fullCmu, blockH, cx, yBase + blockH * 0.5, cmuZ, -Math.PI * 0.5, 0, 0);
      }
      if (c === 1 || c === 3) {
        addGalvanizedLadderJointWire(br, xLeft + 0.04, -xLeft - 0.04, yBase - 0.003, cmuZ, 0.068);
      }
    }

    // Rigid 1.5" extruded XPS continuous cavity insulation board (stepped back on right to expose CMU backup & ties)
    const xpsZ = cmuZ + blockD * 0.5 + 0.019;
    bm.addBox('matte', '#ec6aa0', spanX * 0.78, courses * courseY * 0.84, 0.036, xLeft + spanX * 0.39, footingH + courses * courseY * 0.42, xpsZ);

    // 25mm clear drainage air cavity + 22-gauge corrugated galvanized steel brick veneer ties anchored across cavity
    const brickZ = xpsZ + 0.018 + 0.025 + 0.045;
    for (let ty = 1; ty <= 4; ty++) {
      const tieY = footingH + ty * courseY;
      for (const tx of [xLeft + 0.24, 0, -xLeft - 0.24]) {
        br.addBox('metal', '#d2d8e0', 0.032, 0.004, brickZ - (cmuZ + blockD * 0.5) + 0.04, tx, tieY, (cmuZ + blockD * 0.5 + brickZ) * 0.5);
      }
    }

    // Stepped Running-Bond Red Clay Brick Veneer (stepped diagonally so upper-right exposes cavity ties, XPS, and CMU backup!)
    const brickLen = 0.194;
    const brickH = 0.057;
    const brickD = 0.09;
    const brickPitchY = 0.0677; // 3 brick courses = 1 CMU course (0.203m)
    const brickCols = 6;
    const brickRows = 13;
    for (let r = 0; r < brickRows; r++) {
      const by = footingH + 0.012 + r * brickPitchY + brickH * 0.5;
      const maxColsForStep = Math.max(2, brickCols - Math.floor(r / 3));
      const rowOffset = (r % 2) * (moduleX * 0.25);
      for (let bc = 0; bc < maxColsForStep; bc++) {
        const bx = xLeft + 0.1 + bc * 0.203 + rowOffset;
        if (bx > -xLeft - 0.08) continue;
        bm.addBevelBox(
          'masonry',
          tintCmuHex(brickHex, seed + 41, r * 17 + bc, 0.055),
          brickLen,
          brickH,
          brickD,
          0.003,
          bx,
          by,
          brickZ,
        );
      }
    }
    // Cell-vent weep screens along bottom brick mortar course
    for (const wx of [xLeft + 0.21, xLeft + 0.62, xLeft + 1.03]) {
      bm.addBox('matte', '#e2e8f0', 0.009, 0.054, 0.084, wx, footingH + 0.04, brickZ + 0.003);
    }

    // Vertical #4 steel rebar dowels protruding from CMU backup cores
    for (const rx of [xLeft + moduleX * 0.5 - 0.095, 0.095, -xLeft - moduleX * 0.5 + 0.095]) {
      addVerticalDeformedRebar(br, rebarHex, rx, 0.025, rebarTopY, cmuZ, 0.0078);
    }
  } else if (kind === 1) {
    // Hot-Rolled Steel Angle Lintel & Precast Keystone Masonry Arch Framing Portal w/ Rebar Bond-Beam Over-Arch
    const spanX = 4 * moduleX; // 1.624m portal width
    const xLeft = -spanX * 0.5;
    const courses = 7;
    topY = footingH + courses * courseY;
    rebarTopY = topY + 0.22;

    // Two foundation pier pads left & right (true walk-through portal opening in center!)
    bm.addBevelBox('masonry', '#777e86', moduleX + 0.12, footingH, blockD + 0.12, 0.008, xLeft + moduleX * 0.5, footingH * 0.5, 0);
    bm.addBevelBox('masonry', '#777e86', moduleX + 0.12, footingH, blockD + 0.12, 0.008, -xLeft - moduleX * 0.5, footingH * 0.5, 0);

    let idx = 1;
    // Left & right CMU piers (courses 0..4) + continuous top U-block bond-beam courses (5..6)
    for (let c = 0; c < courses; c++) {
      const yBase = footingH + c * courseY + 0.009;
      if (c < 5) {
        for (const pierX of [xLeft + moduleX * 0.5, -xLeft - moduleX * 0.5]) {
          bm.addBox('matte', mortarHex, blockLen - 0.014, 0.011, blockD - 0.014, pierX, yBase - 0.0045, 0);
          bm.addExtrude('masonry', tintCmuHex(cmuHex, seed, idx++), fullCmu, blockH, pierX, yBase + blockH * 0.5, 0, -Math.PI * 0.5, 0, 0);
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const cx = xLeft + (i + 0.5) * moduleX;
          const shape = c === courses - 1 ? uBlockShape : fullCmu;
          if (c === courses - 1) {
            bm.addExtrude('masonry', tintCmuHex(cmuHex, seed, idx++), shape, blockLen, cx, yBase + blockH * 0.5, 0, 0, Math.PI * 0.5, 0);
          } else {
            bm.addExtrude('masonry', tintCmuHex(cmuHex, seed, idx++), shape, blockH, cx, yBase + blockH * 0.5, 0, -Math.PI * 0.5, 0, 0);
          }
        }
      }
    }

    // Back-to-back hot-rolled red-oxide steel lintel angles (`L 4"×3.5"×3/8"`) bearing 150mm onto left & right CMU piers!
    const lintelY = footingH + 5 * courseY - 0.006;
    const lintelSpan = moduleX * 2 + 0.32;
    const angleShape = makeSteelLintelAngleShape(0.088, 0.102, 0.01);
    br.addExtrude('metal', '#963b2d', angleShape, lintelSpan, 0, lintelY, 0.006, 0, Math.PI * 0.5, 0);
    br.addExtrude('metal', '#963b2d', angleShape, lintelSpan, 0, lintelY, -0.006, 0, -Math.PI * 0.5, 0);

    // Architectural Segmental Voussoir Arch + Projected Precast Limestone Keystone on Front Face
    const archCenterY = footingH + 3.85 * courseY;
    const archRadius = 0.48;
    const voussoirs = 9;
    for (let v = 0; v < voussoirs; v++) {
      const t = (v / (voussoirs - 1) - 0.5) * 1.36; // radians across segmental arch
      const vx = Math.sin(t) * archRadius;
      const vy = archCenterY + Math.cos(t) * archRadius * 0.52;
      const isKeystone = v === Math.floor(voussoirs / 2);
      bm.addBevelBox(
        'masonry',
        isKeystone ? '#d6cfc2' : tintCmuHex(brickHex, seed + 59, v, 0.05),
        isKeystone ? 0.108 : 0.086,
        isKeystone ? 0.165 : 0.132,
        isKeystone ? blockD + 0.036 : blockD + 0.018,
        0.004,
        vx,
        vy,
        0,
        0,
        0,
        -t * 0.62,
      );
    }

    // Pier vertical #5 rebar dowels & continuous horizontal bond-beam bars over steel lintel
    for (const px of [xLeft + moduleX * 0.28, xLeft + moduleX * 0.72, -xLeft - moduleX * 0.72, -xLeft - moduleX * 0.28]) {
      addVerticalDeformedRebar(br, rebarHex, px, 0.02, rebarTopY, 0, 0.0085);
    }
    for (const zOff of [-0.038, 0.038]) {
      addHorizontalDeformedRebar(br, rebarHex, 'x', xLeft + 0.04, -xLeft - 0.04, topY - 0.055, zOff, 0.0085);
    }
  } else {
    // Seismic Masonry Shear Pier w/ Threaded Mechanical Steel Rebar Splice Couplers, Closed Hoop Ties & Orange OSHA Impalement Caps
    const cols = 2;
    const courses = 5;
    const spanX = cols * moduleX;
    const xLeft = -spanX * 0.5;
    topY = footingH + courses * courseY;
    rebarTopY = topY + 0.31;

    bm.addBevelBox('masonry', '#757c84', spanX + 0.18, footingH, blockD + 0.16, 0.008, 0, footingH * 0.5, 0);

    let idx = 1;
    for (let c = 0; c < courses; c++) {
      const yBase = footingH + c * courseY + 0.009;
      bm.addBox('matte', mortarHex, spanX - 0.014, 0.011, blockD - 0.014, 0, yBase - 0.0045, 0);
      for (let i = 0; i < cols; i++) {
        const cx = xLeft + (i + 0.5) * moduleX;
        bm.addExtrude('masonry', tintCmuHex(cmuHex, seed, idx++), fullCmu, blockH, cx, yBase + blockH * 0.5, 0, -Math.PI * 0.5, 0, 0);
      }
      // Cleanout / grout inspection port window at base course
      if (c === 0) {
        bm.addBox('masonry', groutHex, spanX - 0.12, blockH - 0.03, blockD - 0.07, 0, yBase + blockH * 0.5, 0);
      }
    }

    // 4 heavy #6 deformed seismic vertical rebar bars + hex-machined mechanical threaded rebar couplers + OSHA orange safety caps!
    const barXs = [xLeft + 0.105, xLeft + 0.301, -xLeft - 0.301, -xLeft - 0.105];
    for (const bx of barXs) {
      addVerticalDeformedRebar(br, rebarHex, bx, 0.02, rebarTopY, 0, 0.0096);
      // Machined hex mechanical threaded rebar splice coupler sleeve + locknuts
      br.addCylinder('metal', '#cbd5e1', 0.017, 0.017, 0.078, 6, bx, topY + 0.055, 0);
      br.addCylinder('metal', '#94a3b8', 0.019, 0.019, 0.014, 6, bx, topY + 0.012, 0);
      br.addCylinder('metal', '#94a3b8', 0.019, 0.019, 0.014, 6, bx, topY + 0.098, 0);
      // High-visibility orange OSHA mushroom rebar impalement safety cap at top tip
      bm.addBox('matte', '#f97316', 0.044, 0.048, 0.044, bx, rebarTopY + 0.012, 0);
    }
    // Seismic boundary-element confinement ties & Simpson-style hold-down anchor bracket at base
    for (let hy = footingH + 0.18; hy <= topY + 0.04; hy += 0.203) {
      addHorizontalDeformedRebar(br, '#cbd2d9', 'x', barXs[0]! - 0.015, barXs[3]! + 0.015, hy, 0.026, 0.0046);
      addHorizontalDeformedRebar(br, '#cbd2d9', 'x', barXs[0]! - 0.015, barXs[3]! + 0.015, hy, -0.026, 0.0046);
    }
    for (const sx of [-1, 1] as const) {
      br.addBox('metal', '#94a3b8', 0.054, 0.22, 0.045, sx * (spanX * 0.5 + 0.024), footingH + 0.11, 0);
    }
  }

  bm.flush(masonryGroup, mats, dGeo, 'masonry_frame_shell');
  br.flush(rebarGroup, mats, dGeo, 'masonry_frame_steel');

  const sockets: PartSocket[] = [
    makeRebarSocket('masonry_frame_rebar_base_plug', 'plug', 'Starter Footing Rebar Lap-Splice Base', [0, 0, 0], [0, -1, 0], 'const_rebar_form_v1'),
    makeRebarSocket('masonry_frame_rebar_top_rec', 'receptacle', 'Mechanical Threaded Rebar Splice Coupler', [0, rebarTopY, 0], [0, 1, 0], 'const_house_cmu_wall_v1'),
    makeSocket('masonry_frame_course_flange', 'cmu_course_bed_joint', 'flange', 'Top Masonry Bond-Beam Bed Joint', 'ASTM C90 8"×16" Running-Bond CMU Bed Joint', [0, topY, 0], [0, 1, 0], 'const_house_cmu_wall_v1'),
    makeSocket('masonry_frame_wall_plate', 'wall_framing_plate', 'flange', 'Masonry Top Sill-Plate Framing Bearing', 'IRC 2x4 @ 16" OC Stud Plate', [0, topY, 0], [0, 1, 0], 'const_house_kit_v1'),
    makeSocket('masonry_frame_slab_plug', 'foundation_slab_anchor', 'plug', 'Masonry Portal Concrete Footing Anchor', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'masonry_frame_rebar_interact',
      role: 'interact_point',
      vrmBone: 'rightHand',
      gripPose: 'power_grip',
      label: 'Threaded Rebar Coupler & Lintel Inspection Point',
      position: [0, topY + 0.12, 0.12],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point', 'power_grip'),
    },
    {
      id: 'masonry_frame_look',
      role: 'look_target',
      vrmBone: 'head',
      gripPose: 'sightline',
      label: 'Masonry Framing Portal & Cavity Tie Target',
      position: [0, topY * 0.54, 0],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('look_target', 'sightline'),
    },
  ];

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      rebarGroup.position.y = explodeM * 0.58;
    },
  );
}
