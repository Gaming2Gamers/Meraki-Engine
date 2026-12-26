import * as THREE from 'three';
import { getDefaultKinematicConstraint } from '../../config/vrmKinematics';
import { GeneratedAssetHandle } from '../../families/types';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  ConstructionBatcher,
  createConstructionMaterials,
  finalizeConstructionAsset,
  makeSocket,
} from './constructionCommon';

/**
 * True-aperture rectangular frame (`CCW` outer contour + `CW` inner cutout(s))
 * so windows, patio doors, dormer fronts, and foundation wells have real wall thickness.
 */
function makeRectApertureShape(
  outerW: number,
  outerH: number,
  openings: Array<{ cx: number; cy: number; w: number; h: number }>,
): THREE.Shape {
  const hw = outerW * 0.5;
  const hh = outerH * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  for (const op of openings) {
    const ow = Math.min(op.w * 0.5, hw - 0.008);
    const oh = Math.min(op.h * 0.5, hh - 0.008);
    if (ow <= 0.004 || oh <= 0.004) continue;
    const hole = new THREE.Path();
    // Clockwise winding for true interior cutout
    hole.moveTo(op.cx - ow, op.cy - oh);
    hole.lineTo(op.cx - ow, op.cy + oh);
    hole.lineTo(op.cx + ow, op.cy + oh);
    hole.lineTo(op.cx + ow, op.cy - oh);
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

/**
 * True-aperture rectangular panel with circular utility/knockout holes (`CCW` outer + `CW` circular holes).
 */
function makePanelCircularHolesShape(
  outerW: number,
  outerH: number,
  holes: Array<{ cx: number; cy: number; r: number }>,
): THREE.Shape {
  const hw = outerW * 0.5;
  const hh = outerH * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  for (const c of holes) {
    const hole = new THREE.Path();
    hole.absarc(c.cx, c.cy, c.r, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
}

/**
 * True hollow cylindrical sleeve (`CCW` outer circle + `CW` inner bore) extruded along +Z (rotateX(-PI/2) for vertical).
 */
function makeHollowCylinderShape(rOuter: number, rInner: number): THREE.Shape {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOuter, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, Math.min(rOuter - 0.004, rInner), 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

/**
 * Structural wide-flange steel I-Beam (`W8x18` / `W10`) cross-section (`CCW` 12-vertex contour).
 */
function makeWideFlangeIBeamShape(w: number, h: number, flangeT: number, webT: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hWeb = webT * 0.5;
  const yInner = hh - flangeT;
  const s = new THREE.Shape();
  s.moveTo(-hw, -hh);
  s.lineTo(hw, -hh);
  s.lineTo(hw, -yInner);
  s.lineTo(hWeb, -yInner);
  s.lineTo(hWeb, yInner);
  s.lineTo(hw, yInner);
  s.lineTo(hw, hh);
  s.lineTo(-hw, hh);
  s.lineTo(-hw, yInner);
  s.lineTo(-hWeb, yInner);
  s.lineTo(-hWeb, -yInner);
  s.lineTo(-hw, -yInner);
  s.closePath();
  return s;
}

/**
 * Open-top K-Style residential 5" aluminum gutter trough cross-section (`CCW` contour).
 */
function makeKStyleGutterShape(width: number, height: number, wallT: number): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const s = new THREE.Shape();
  // Back vertical fascia wall -> flat bottom -> stepped ogee front profile -> rolled top lip -> inner trough
  s.moveTo(-hw, hh);
  s.lineTo(-hw, -hh);
  s.lineTo(hw * 0.62, -hh);
  s.lineTo(hw * 0.72, -hh * 0.25);
  s.quadraticCurveTo(hw * 1.04, hh * 0.15, hw, hh * 0.85);
  s.lineTo(hw - wallT * 1.8, hh * 0.85);
  s.lineTo(hw - wallT * 1.8, hh * 0.68);
  s.lineTo(hw - wallT, hh * 0.68);
  s.quadraticCurveTo(hw * 0.92, hh * 0.12, hw * 0.62, -hh * 0.22);
  s.lineTo(hw * 0.54, -hh + wallT);
  s.lineTo(-hw + wallT, -hh + wallT);
  s.lineTo(-hw + wallT, hh);
  s.closePath();
  return s;
}

/**
 * Architectural ogee crown molding cross-section (`CCW` contour, back/top seats against wall/ceiling).
 */
function makeOgeeCrownProfileShape(proj: number, drop: number, thick: number): THREE.Shape {
  const s = new THREE.Shape();
  // Wall seat at x = 0, ceiling seat at y = 0; projects into +X and drops toward -Y
  s.moveTo(0, -drop);
  s.lineTo(thick, -drop);
  s.lineTo(thick, -drop * 0.78);
  s.bezierCurveTo(proj * 0.28, -drop * 0.72, proj * 0.42, -drop * 0.32, proj * 0.78, -drop * 0.24);
  s.lineTo(proj, -thick);
  s.lineTo(proj, 0);
  s.lineTo(proj - thick * 1.4, 0);
  s.lineTo(0, -drop + thick * 1.4);
  s.closePath();
  return s;
}

// ============================================================================
// 1. MODULAR HOUSE SUB-PART: Engineered I-Joist, Rim-Board & Subfloor Deck
//    (`const_house_floor_joist_v1`, parent: `const_house_kit_v1`)
// ============================================================================
export function buildHouseFloorJoistSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_floor_joist_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const bayW = 2.04; // 5 joists @ 0.406m (16" OC) + outer margins
  const spanD = 1.96;
  const sillH = 0.042;
  const joistH = 0.241; // 9-1/2" TJI / 2x10 nominal depth

  // Treated 2x6 green-borate mudsills at front and back bearing walls + anchor washers
  for (const sz of [-spanD * 0.5 + 0.07, spanD * 0.5 - 0.07]) {
    b.addBox('wood', '#86946b', bayW, sillH, 0.14, 0, sillH * 0.5, sz);
    for (const ax of [-0.72, 0, 0.72]) {
      b.addBox('metal', '#bcc5cf', 0.064, 0.008, 0.064, ax, sillH + 0.004, sz);
      b.addCylinder('metal', '#d8e0e8', 0.014, 0.014, 0.022, 6, ax, sillH + 0.016, sz);
    }
  }

  // Front & rear 1-1/8" LVL / 2x10 perimeter rim boards
  const rimT = 0.036;
  const jCenterY = sillH + joistH * 0.5;
  b.addBox('wood', '#c89b62', bayW, joistH, rimT, 0, jCenterY, -spanD * 0.5 + rimT * 0.5);
  b.addBox('wood', '#c89b62', bayW, joistH, rimT, 0, jCenterY, spanD * 0.5 - rimT * 0.5);

  const innerSpan = spanD - rimT * 2;
  const joistXs = [-0.812, -0.406, 0, 0.406, 0.812];

  if (kind === 0) {
    // TJI Engineered Wood-Flange + OSB-Web I-Joists w/ circular MEP utility knockouts & Simpson IUS hangers
    const flangeH = 0.038;
    const flangeW = 0.058;
    const webH = joistH - flangeH * 2 + 0.008;
    const webShape = makePanelCircularHolesShape(innerSpan, webH, [
      { cx: -0.44, cy: 0, r: 0.058 },
      { cx: 0.44, cy: 0, r: 0.058 },
    ]);

    for (let i = 0; i < joistXs.length; i++) {
      const jx = joistXs[i];
      const tint = hash01(i, recipe.seed) > 0.5 ? '#d9b17b' : '#cfa66f';
      // Top & bottom LVL flanges
      b.addBox('wood', tint, flangeW, flangeH, innerSpan, jx, sillH + flangeH * 0.5, 0);
      b.addBox('wood', tint, flangeW, flangeH, innerSpan, jx, sillH + joistH - flangeH * 0.5, 0);
      // Routed OSB structural web with true circular MEP knockouts (rotated to YZ plane, det = +1)
      b.addExtrude('wood', '#b68952', webShape, 0.012, jx, jCenterY, 0, 0, -Math.PI * 0.5, 0);

      // Galvanized Simpson IUS face-mount joist hangers at both rim boards
      for (const hz of [-innerSpan * 0.5 + 0.032, innerSpan * 0.5 - 0.032]) {
        b.addBox('metal', '#c3ccd5', flangeW + 0.016, 0.01, 0.06, jx, sillH + 0.005, hz);
        b.addBox('metal', '#b7c1cb', 0.006, joistH * 0.82, 0.048, jx - flangeW * 0.5 - 0.004, jCenterY - 0.01, hz);
        b.addBox('metal', '#b7c1cb', 0.006, joistH * 0.82, 0.048, jx + flangeW * 0.5 + 0.004, jCenterY - 0.01, hz);
      }
    }
    // 4" Galvanized round HVAC duct passing cleanly through the true circular OSB web knockouts!
    b.addCylinder('metal', '#cfd7e0', 0.05, 0.05, bayW - 0.14, 16, 0, jCenterY, -0.44, 0, 0, Math.PI * 0.5);
  } else if (kind === 1) {
    // 2x10 Solid Dimensional Floor Joists @ 16" OC + Galvanized Herringbone X-Bridging
    for (let i = 0; i < joistXs.length; i++) {
      const jx = joistXs[i];
      const tint = i % 2 === 0 ? '#d4a971' : '#ca9e66';
      b.addBox('wood', tint, 0.038, joistH, innerSpan, jx, jCenterY, 0);
      // Galvanized LUS210 double-shear joist hangers
      for (const hz of [-innerSpan * 0.5 + 0.03, innerSpan * 0.5 - 0.03]) {
        b.addBox('metal', '#c2cbd4', 0.054, 0.01, 0.056, jx, sillH + 0.005, hz);
        b.addBox('metal', '#b5bfc9', 0.006, joistH * 0.84, 0.045, jx - 0.023, jCenterY - 0.01, hz);
        b.addBox('metal', '#b5bfc9', 0.006, joistH * 0.84, 0.045, jx + 0.023, jCenterY - 0.01, hz);
      }
    }
    // Herringbone galvanized steel cross-bridging struts in all 4 bays along mid-span
    for (let bay = 0; bay < 4; bay++) {
      const cx = (joistXs[bay] + joistXs[bay + 1]) * 0.5;
      b.addBox('metal', '#cad3dc', 0.42, 0.018, 0.012, cx, jCenterY, -0.012, 0, 0, 0.48);
      b.addBox('metal', '#bcc6d0', 0.42, 0.018, 0.012, cx, jCenterY, 0.012, 0, 0, -0.48);
    }
  } else {
    // Open-Web Posi-Strut Floor Trusses + Threaded HVAC Trunk & Red/Blue PEX-A Plumbing Lines
    const chordH = 0.038;
    const chordW = 0.086;
    for (let i = 0; i < joistXs.length; i++) {
      const jx = joistXs[i];
      b.addBox('wood', '#d7ae78', chordW, chordH, innerSpan, jx, sillH + chordH * 0.5, 0);
      b.addBox('wood', '#d7ae78', chordW, chordH, innerSpan, jx, sillH + joistH - chordH * 0.5, 0);
      // End bearing vertical blocks
      b.addBox('wood', '#c69a63', chordW, joistH - chordH * 2, 0.08, jx, jCenterY, -innerSpan * 0.5 + 0.04);
      b.addBox('wood', '#c69a63', chordW, joistH - chordH * 2, 0.08, jx, jCenterY, innerSpan * 0.5 - 0.04);
      // Stamped galvanized V-web diagonals across 5 truss panels
      const segs = 6;
      const segL = (innerSpan - 0.24) / segs;
      for (let s = 0; s < segs; s++) {
        const sz = -innerSpan * 0.5 + 0.12 + segL * (s + 0.5);
        const tilt = s % 2 === 0 ? 0.62 : -0.62;
        b.addBox('metal', '#c7d0d9', 0.026, 0.24, 0.012, jx, jCenterY, sz, tilt, 0, 0);
        // Stamped tooth gusset plates at panel nodes
        b.addBox('metal', '#b8c2cc', chordW + 0.006, 0.042, 0.068, jx, sillH + chordH, sz);
      }
    }
    // Galvanized rectangular HVAC supply duct & red/blue PEX-A water lines through open web chase
    b.addBox('metal', '#cbd4dd', bayW - 0.12, 0.11, 0.22, 0, jCenterY, 0.02);
    b.addCylinder('matte', '#dc2626', 0.011, 0.011, bayW - 0.1, 10, 0, jCenterY + 0.03, -0.32, 0, 0, Math.PI * 0.5);
    b.addCylinder('matte', '#2563eb', 0.011, 0.011, bayW - 0.1, 10, 0, jCenterY - 0.03, -0.32, 0, 0, Math.PI * 0.5);
  }

  // Cutaway 23/32" Tongue-and-Groove Subfloor Sheathing Deck covering rear 58% so joists stay visible in front!
  const deckY = sillH + joistH + 0.01;
  const deckD = spanD * 0.56;
  const deckZ = -spanD * 0.5 + deckD * 0.5;
  b.addBox('wood', '#bfa06e', bayW, 0.02, deckD, 0, deckY, deckZ);
  // Blue/teal moisture-resistant T&G edge seal stripe + construction subfloor adhesive beads on exposed joists
  b.addBox('matte', '#1e6b7b', bayW, 0.018, 0.012, 0, deckY, deckZ + deckD * 0.5 + 0.005);
  for (const jx of joistXs) {
    b.addCylinder(
      'matte',
      '#e2c98a',
      0.006,
      0.006,
      spanD * 0.36,
      8,
      jx,
      sillH + joistH + 0.004,
      spanD * 0.26,
      Math.PI * 0.5,
      0,
      0,
    );
  }

  b.flush(body, mats, dGeo, 'house_floor_joist');

  const sockets: PartSocket[] = [
    makeSocket(
      'joist_foundation_plug',
      'foundation_slab_anchor',
      'plug',
      'Treated Mudsill Foundation Bearing',
      'ASTM C33 Slab & J-Bolt Grid',
      [0, 0, 0],
      [0, -1, 0],
      'const_house_kit_v1',
    ),
    makeSocket(
      'joist_subfloor_flange',
      'subfloor_joist_bay',
      'flange',
      '23/32" T&G Subfloor Nailing Deck',
      '3/4" Tongue-and-Groove Deck',
      [0, deckY + 0.01, deckZ],
      [0, 1, 0],
      'const_flooring_tile_v1',
    ),
    makeSocket(
      'joist_wall_plate_flange',
      'wall_framing_plate',
      'flange',
      'Perimeter Rim-Joist Wall Plate Line',
      'IRC 2x4 @ 16" OC Stud Plate',
      [0, deckY + 0.01, -spanD * 0.5 + 0.07],
      [0, 1, 0],
      'const_house_wall_panel_v1',
    ),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'floor_joist_inspect',
      role: 'interact_point',
      label: 'Inspect Engineered Floor Joist & Subfloor Bay',
      position: [0, 0.28, spanD * 0.5 + 0.45],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

// ============================================================================
// 2. MODULAR HOUSE SUB-PART: Framed Gable Roof Dormer & Skylight Module
//    (`const_house_gable_dormer_v1`, parent: `const_house_kit_v1`)
// ============================================================================
export function buildHouseGableDormerSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_gable_dormer_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const sockets: PartSocket[] = [];

  if (kind === 2) {
    // Twin Curb-Mounted Double-Glazed Roof Skylight w/ Copper Counter-Flashing & Interior Light Well
    const curbW = 1.46;
    const curbD = 1.18;
    const curbH = 0.22;
    // Roof sheathing apron deck around skylight opening (true twin cutout!)
    const deckShape = makeRectApertureShape(curbW + 0.44, curbD + 0.44, [
      { cx: -0.34, cy: 0, w: 0.56, h: 0.96 },
      { cx: 0.34, cy: 0, w: 0.56, h: 0.96 },
    ]);
    b.addExtrude('wood', '#cfa46c', deckShape, 0.024, 0, 0.09, 0, -Math.PI * 0.5, 0, 0);
    // Double 2x6 header/trimmer roof rafters below deck
    for (const rx of [-curbW * 0.5 - 0.06, curbW * 0.5 + 0.06]) {
      b.addBox('wood', '#c4965d', 0.076, 0.14, curbD + 0.42, rx, 0.07, 0);
    }
    // Twin insulated wood curbs + white interior splayed light-well drywall liner
    const curbShape = makeRectApertureShape(curbW, curbD, [
      { cx: -0.35, cy: 0, w: 0.56, h: 0.98 },
      { cx: 0.35, cy: 0, w: 0.56, h: 0.98 },
    ]);
    b.addExtrude('matte', '#f3f5f8', curbShape, curbH, 0, 0.1 + curbH * 0.5, 0, -Math.PI * 0.5, 0, 0);
    // Brushed copper step/apron counter-flashing wrapping curb exterior
    const copperFlashing = makeRectApertureShape(curbW + 0.12, curbD + 0.12, [
      { cx: -0.35, cy: 0, w: 0.58, h: 1.0 },
      { cx: 0.35, cy: 0, w: 0.58, h: 1.0 },
    ]);
    b.addExtrude('metal', '#b8734b', copperFlashing, 0.016, 0, 0.11, 0, -Math.PI * 0.5, 0, 0);
    // Dark-bronze thermally broken aluminum skylight sash cap frame (true twin glass apertures)
    const sashShape = makeRectApertureShape(curbW + 0.05, curbD + 0.05, [
      { cx: -0.35, cy: 0, w: 0.52, h: 0.94 },
      { cx: 0.35, cy: 0, w: 0.52, h: 0.94 },
    ]);
    b.addExtrude('metal', '#2d333b', sashShape, 0.048, 0, 0.1 + curbH + 0.022, 0, -Math.PI * 0.5, 0, 0);
    // Laminated Low-E tempered double-pane skylight glass
    for (const gx of [-0.35, 0.35]) {
      b.addBox('glass', '#cde8f6', 0.53, 0.016, 0.95, gx, 0.1 + curbH + 0.026, 0);
    }

    sockets.push(
      makeSocket(
        'skylight_roof_plug',
        'roof_shingle_deck',
        'plug',
        'Curb-Mounted Skylight Flashing Flange',
        '6:12 Pitch Roofing Deck',
        [0, 0.08, 0],
        [0, -1, 0],
        'const_house_kit_v1',
      ),
    );
  } else {
    // Gable Roof Dormer (`kind = 0`: Finished Sided & Shingled w/ Copper Flashing; `kind = 1`: Open 2x6 Rafter & Stud Framing)
    const dormW = 1.56;
    const dormD = 1.54;
    const wallH = 1.18;
    const peakRise = 0.52;
    const basePlinthH = 0.08;

    // Sloped roof valley tie-in base rails
    b.addBox('wood', '#9c784c', dormW + 0.24, basePlinthH, dormD + 0.14, 0, basePlinthH * 0.5, 0);

    if (kind === 0) {
      // Finished Front Dormer Wall with True-Aperture Casement Window Cutout!
      const winW = 0.72;
      const winH = 0.76;
      const frontShape = makeRectApertureShape(dormW, wallH, [{ cx: 0, cy: 0.04, w: winW, h: winH }]);
      const frontZ = dormD * 0.5 - 0.06;
      b.addExtrude('matte', '#e4e8ee', frontShape, 0.11, 0, basePlinthH + wallH * 0.5, frontZ);

      // Stepped horizontal fiber-cement lap siding courses across front & cheek walls
      const courses = 6;
      for (let c = 0; c < courses; c++) {
        const cy = basePlinthH + 0.11 + c * 0.18;
        // Cheek wall lap siding strips
        b.addBox('matte', '#cfd7e2', 0.024, 0.19, dormD - 0.08, -dormW * 0.5 - 0.01, cy, -0.02, 0.06, 0, 0);
        b.addBox('matte', '#cfd7e2', 0.024, 0.19, dormD - 0.08, dormW * 0.5 + 0.01, cy, -0.02, 0.06, 0, 0);
      }
      // Solid cheek wall structural backing + white 5/4 corner boards
      b.addBox('wood', '#c69d67', 0.09, wallH, dormD - 0.12, -dormW * 0.5 + 0.045, basePlinthH + wallH * 0.5, -0.04);
      b.addBox('wood', '#c69d67', 0.09, wallH, dormD - 0.12, dormW * 0.5 - 0.045, basePlinthH + wallH * 0.5, -0.04);
      for (const cx of [-dormW * 0.5 - 0.005, dormW * 0.5 + 0.005]) {
        b.addBox('matte', '#f8fafc', 0.065, wallH + 0.02, 0.065, cx, basePlinthH + wallH * 0.5, frontZ + 0.035);
      }

      // Gable triangular tympanum pediment above front wall
      const gableTri = new THREE.Shape();
      gableTri.moveTo(-dormW * 0.5, 0);
      gableTri.lineTo(dormW * 0.5, 0);
      gableTri.lineTo(0, peakRise);
      gableTri.closePath();
      b.addExtrude('matte', '#dce2eb', gableTri, 0.11, 0, basePlinthH + wallH, frontZ);

      // True-Aperture White Casement Window Sash, Sill Apron, Divided-Lite Muntins & Tempered Glass
      const winY = basePlinthH + wallH * 0.5 + 0.04;
      const sashShape = makeRectApertureShape(winW + 0.09, winH + 0.09, [{ cx: 0, cy: 0, w: winW - 0.08, h: winH - 0.08 }]);
      b.addExtrude('matte', '#ffffff', sashShape, 0.065, 0, winY, frontZ + 0.035);
      b.addBox('matte', '#f8fafc', winW + 0.16, 0.038, 0.11, 0, winY - winH * 0.5 - 0.045, frontZ + 0.05);
      b.addBox('matte', '#ffffff', 0.022, winH - 0.07, 0.028, 0, winY, frontZ + 0.04);
      b.addBox('matte', '#ffffff', winW - 0.07, 0.022, 0.028, 0, winY, frontZ + 0.04);
      b.addBox('glass', '#d4edf9', winW - 0.08, winH - 0.08, 0.014, 0, winY, frontZ + 0.035);

      // Copper valley & apron step-flashing skirt around base perimeter
      b.addBox('metal', '#b8734b', dormW + 0.18, 0.09, 0.02, 0, basePlinthH + 0.05, frontZ + 0.065, -0.35, 0, 0);
      b.addBox('metal', '#b8734b', 0.02, 0.11, dormD, -dormW * 0.5 - 0.025, basePlinthH + 0.05, 0);
      b.addBox('metal', '#b8734b', 0.02, 0.11, dormD, dormW * 0.5 + 0.025, basePlinthH + 0.05, 0);

      // Pitched 6:12 Dormer Roof Deck, Fascia/Rake Trim & Architectural Asphalt Shingle Courses
      const slopeLen = Math.hypot(dormW * 0.5 + 0.18, peakRise + 0.1);
      const pitchAng = Math.atan2(peakRise, dormW * 0.5);
      for (const side of [-1, 1]) {
        const midX = side * (dormW * 0.25 + 0.06);
        const midY = basePlinthH + wallH + peakRise * 0.5 - 0.01;
        b.addBox('wood', '#cfa56e', slopeLen, 0.028, dormD + 0.24, midX, midY, 0.03, 0, 0, -side * pitchAng);
        b.addBox('masonry', '#3b424c', slopeLen + 0.02, 0.022, dormD + 0.26, midX, midY + 0.024, 0.03, 0, 0, -side * pitchAng);
        // White rake fascia trim along front gable overhang
        b.addBox('matte', '#f8fafc', slopeLen + 0.02, 0.075, 0.028, midX, midY - 0.02, dormD * 0.5 + 0.14, 0, 0, -side * pitchAng);
      }
      // Architectural ridge cap shingles
      b.addBox('masonry', '#2f353d', 0.18, 0.045, dormD + 0.27, 0, basePlinthH + wallH + peakRise + 0.04, 0.03);
    } else {
      // Open Carpenter Stick-Framed 2x6 Dormer Rafters, Ridge Board, King/Jack Studs & Header (`kind = 1`)
      const frontZ = dormD * 0.5 - 0.05;
      // Bottom & double top plates
      b.addBox('wood', '#d4a870', dormW, 0.038, 0.09, 0, basePlinthH + 0.019, frontZ);
      b.addBox('wood', '#c89b63', dormW, 0.038, 0.09, 0, basePlinthH + wallH - 0.057, frontZ);
      b.addBox('wood', '#d4a870', dormW, 0.038, 0.09, 0, basePlinthH + wallH - 0.019, frontZ);
      // Corner posts + king/jack studs framing rough window opening
      const studH = wallH - 0.114;
      for (const sx of [-dormW * 0.5 + 0.019, -0.44, -0.402, 0.402, 0.44, dormW * 0.5 - 0.019]) {
        const isJack = Math.abs(Math.abs(sx) - 0.402) < 0.01;
        const h = isJack ? studH - 0.14 : studH;
        b.addBox('wood', '#d8ae78', 0.038, h, 0.089, sx, basePlinthH + 0.038 + h * 0.5, frontZ);
      }
      // Doubled 2x8 rough window header + double rough sill + cripple studs
      b.addBox('wood', '#c4965c', 0.84, 0.14, 0.089, 0, basePlinthH + wallH - 0.146, frontZ);
      b.addBox('wood', '#cfa36b', 0.766, 0.076, 0.089, 0, basePlinthH + 0.28, frontZ);
      for (const cx of [-0.2, 0, 0.2]) {
        b.addBox('wood', '#d8ae78', 0.038, 0.2, 0.089, cx, basePlinthH + 0.14, frontZ);
      }
      // Cheek wall top plates & 4 studs per side + galvanized hurricane ties
      for (const side of [-1, 1]) {
        const wx = side * (dormW * 0.5 - 0.045);
        b.addBox('wood', '#c89b63', 0.089, 0.076, dormD - 0.1, wx, basePlinthH + wallH - 0.038, -0.04);
        for (let s = 0; s < 4; s++) {
          const sz = -dormD * 0.5 + 0.16 + s * 0.36;
          b.addBox('wood', '#d4a870', 0.089, studH, 0.038, wx, basePlinthH + 0.038 + studH * 0.5, sz);
        }
      }
      // 2x8 Ridge board + 5 pairs of 2x6 pitched dormer rafters + H2.5AZ galvanized rafter ties
      const ridgeY = basePlinthH + wallH + peakRise;
      b.addBox('wood', '#c1935a', 0.038, 0.16, dormD + 0.22, 0, ridgeY - 0.04, 0.02);
      const slopeLen = Math.hypot(dormW * 0.5 + 0.14, peakRise + 0.06);
      const pitchAng = Math.atan2(peakRise, dormW * 0.5);
      for (let r = 0; r < 5; r++) {
        const rz = -dormD * 0.5 + 0.08 + r * 0.35;
        for (const side of [-1, 1]) {
          const midX = side * (dormW * 0.25 + 0.04);
          const midY = basePlinthH + wallH + peakRise * 0.5 - 0.02;
          b.addBox('wood', '#d6ac75', slopeLen, 0.11, 0.038, midX, midY, rz, 0, 0, -side * pitchAng);
          b.addBox('metal', '#c4cdd6', 0.036, 0.11, 0.038, side * (dormW * 0.5 - 0.03), basePlinthH + wallH - 0.02, rz);
        }
      }
    }

    sockets.push(
      makeSocket(
        'dormer_roof_plug',
        'roof_shingle_deck',
        'plug',
        'Dormer Valley Roof Tie-In',
        '6:12 Pitch Roofing Deck',
        [0, 0.04, 0],
        [0, -1, 0],
        'const_house_kit_v1',
      ),
      makeSocket(
        'dormer_truss_plug',
        'roof_truss_bearing',
        'plug',
        'Doubled Trimmer Rafter Header Seat',
        'Hurricane-Tie Timber Truss Rail',
        [0, 0.08, -dormD * 0.45],
        [0, -1, 0],
        'const_house_roof_truss_v1',
      ),
    );
  }

  b.flush(body, mats, dGeo, 'house_gable_dormer');

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'dormer_inspect',
      role: 'interact_point',
      label: 'Inspect Gable Dormer & Roof Flashing',
      position: [0, 0.72, 1.15],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

// ============================================================================
// 3. MODULAR HOUSE SUB-PART: Exterior Wall Envelope, Siding & Stone Veneer
//    (`const_house_exterior_siding_v1`, parent: `const_house_kit_v1`)
// ============================================================================
export function buildHouseExteriorSidingSubpart(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_exterior_siding_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const wallW = 1.64;
  const wallH = 1.98;
  const footingH = 0.14;

  // Poured concrete foundation stem-wall ledge at bottom
  b.addBox('masonry', '#8d939b', wallW + 0.06, footingH, 0.28, 0, footingH * 0.5, 0.02);

  // Rear 2x4 @ 16" OC stud framing & plates (exposed in stepped cutaway on upper-right!)
  b.addBox('wood', '#8c986e', wallW, 0.038, 0.09, 0, footingH + 0.019, -0.06);
  b.addBox('wood', '#cfa36b', wallW, 0.038, 0.09, 0, footingH + wallH - 0.057, -0.06);
  b.addBox('wood', '#d7ad76', wallW, 0.038, 0.09, 0, footingH + wallH - 0.019, -0.06);
  const studH = wallH - 0.114;
  for (const sx of [-0.8, -0.4, 0, 0.4, 0.8]) {
    b.addBox('wood', '#d8ae78', 0.038, studH, 0.089, sx, footingH + 0.038 + studH * 0.5, -0.06);
  }
  // Pink/gold fiberglass cavity insulation batts visible between open upper-right studs
  b.addBox('matte', '#e5989b', 0.35, studH * 0.96, 0.082, 0.2, footingH + 0.038 + studH * 0.5, -0.062);
  b.addBox('matte', '#e5989b', 0.35, studH * 0.96, 0.082, 0.6, footingH + 0.038 + studH * 0.5, -0.062);

  // Stepped OSB structural sheathing + white housewrap WRB + black flashing tape seam
  b.addBox('wood', '#c49558', wallW * 0.84, wallH * 0.92, 0.015, -wallW * 0.08, footingH + wallH * 0.46, -0.008);
  b.addBox('matte', '#f4f6f9', wallW * 0.72, wallH * 0.84, 0.006, -wallW * 0.14, footingH + wallH * 0.42, 0.003);
  b.addBox('matte', '#1c222a', 0.048, wallH * 0.84, 0.008, -wallW * 0.14 + wallW * 0.18, footingH + wallH * 0.42, 0.005);

  if (kind === 0) {
    // Fiber-Cement Lap Siding + Stacked Ledger-Stone Wainscot Base & Sloped Limestone Water-Table Sill
    const wainscotH = 0.68;
    const stoneW = wallW * 0.76;
    const stoneLeft = -wallW * 0.5 + stoneW * 0.5;
    // Scratch-coat mortar lath backing
    b.addBox('masonry', '#777d84', stoneW, wainscotH, 0.025, stoneLeft, footingH + wainscotH * 0.5, 0.02);
    // Individual deterministic staggered stacked ledger stones with natural stone tints
    const stoneRows = 6;
    const rowH = wainscotH / stoneRows;
    const palette = ['#8f887d', '#75706a', '#a39581', '#696763', '#968c7e'];
    for (let r = 0; r < stoneRows; r++) {
      let curX = -wallW * 0.5;
      const maxRight = -wallW * 0.5 + stoneW - (r > 3 ? r * 0.06 : 0);
      let idx = 0;
      while (curX < maxRight - 0.06) {
        const sw = Math.min(maxRight - curX, 0.16 + hash01(r * 19 + idx, recipe.seed) * 0.18);
        const depth = 0.036 + hash01(r * 31 + idx, recipe.seed + 5) * 0.016;
        const col = palette[(r * 3 + idx) % palette.length];
        b.addBevelBox(
          'masonry',
          col,
          sw - 0.006,
          rowH - 0.006,
          depth,
          0.006,
          curX + sw * 0.5,
          footingH + rowH * (r + 0.5),
          0.034 + depth * 0.2,
        );
        curX += sw;
        idx++;
      }
    }
    // Sloped cast-limestone wainscot water-table sill + galvanized Z-flashing drip cap
    b.addBox('masonry', '#cbbfa9', stoneW + 0.03, 0.052, 0.085, stoneLeft, footingH + wainscotH + 0.026, 0.042, 0.08, 0, 0);
    b.addBox('metal', '#c7d0d9', stoneW + 0.02, 0.028, 0.045, stoneLeft, footingH + wainscotH + 0.058, 0.024);

    // Stepped Painted Coastal-Blue Fiber-Cement Lap Siding Courses + White 5/4 Corner Trim Board
    const lapCourses = 7;
    for (let c = 0; c < lapCourses; c++) {
      const lapW = wallW * (0.68 - c * 0.045);
      const lx = -wallW * 0.5 + lapW * 0.5;
      const ly = footingH + wainscotH + 0.14 + c * 0.155;
      b.addBox('matte', '#4c6782', lapW, 0.175, 0.018, lx, ly, 0.022, 0.065, 0, 0);
    }
    b.addBox('matte', '#f8fafc', 0.088, wallH, 0.045, -wallW * 0.5 + 0.044, footingH + wallH * 0.5, 0.032);
  } else if (kind === 1) {
    // Craftsman Board-and-Batten Siding + Horizontal Belly Band & Staggered Cedar Shake Upper Gable
    const lowerH = 1.18;
    const panelW = wallW * 0.72;
    const px = -wallW * 0.5 + panelW * 0.5;
    b.addBox('matte', '#dfe5dc', panelW, lowerH, 0.018, px, footingH + lowerH * 0.5, 0.018);
    // Vertical 1x3 batten strips @ 12" OC
    for (let bt = 0; bt < 5; bt++) {
      const bx = -wallW * 0.5 + 0.06 + bt * 0.28;
      if (bx < -wallW * 0.5 + panelW) {
        b.addBox('matte', '#e8ede5', 0.058, lowerH, 0.02, bx, footingH + lowerH * 0.5, 0.032);
      }
    }
    // Craftsman 1x8 horizontal belly-band trim + galvanized Z-flashing drip edge
    b.addBox('matte', '#f8fafc', panelW + 0.02, 0.14, 0.034, px, footingH + lowerH + 0.07, 0.026);
    b.addBox('metal', '#cbd4dd', panelW + 0.02, 0.012, 0.044, px, footingH + lowerH + 0.144, 0.028);

    // Upper Western Red Cedar staggered split-shake shingle courses
    for (let r = 0; r < 4; r++) {
      let curX = -wallW * 0.5 + 0.07;
      const maxX = -wallW * 0.5 + panelW - r * 0.08;
      let k = 0;
      while (curX < maxX - 0.06) {
        const sw = 0.09 + hash01(r * 17 + k, recipe.seed) * 0.07;
        const shakeCol = k % 2 === 0 ? '#b77746' : '#a36538';
        b.addBox(
          'wood',
          shakeCol,
          sw - 0.004,
          0.16,
          0.018,
          curX + sw * 0.5,
          footingH + lowerH + 0.22 + r * 0.135,
          0.022,
          0.06,
          0,
          0,
        );
        curX += sw;
        k++;
      }
    }
    b.addBox('matte', '#f8fafc', 0.088, wallH, 0.045, -wallW * 0.5 + 0.044, footingH + wallH * 0.5, 0.032);
  } else {
    // Brick Veneer Cavity Wall w/ Rigid Foam Continuous Insulation, 1" Air Gap, Corrugated Ties & Thru-Wall Flashing
    // Green/blue XPS rigid foam board over sheathing
    b.addBox('matte', '#5ca4a9', wallW * 0.68, wallH * 0.82, 0.025, -wallW * 0.16, footingH + wallH * 0.41, 0.018);
    // Stainless thru-wall base flashing membrane + weep ports
    b.addBox('metal', '#c8d1da', wallW * 0.68, 0.09, 0.085, -wallW * 0.16, footingH + 0.045, 0.062);

    // Corrugated galvanized 22-ga brick veneer ties bridging 1" air cavity from studs to mortar bed joints!
    for (const tx of [-0.68, -0.36, -0.04]) {
      for (const ty of [0.46, 0.84, 1.22]) {
        b.addBox('metal', '#cbd3dc', 0.032, 0.008, 0.095, tx, footingH + ty, 0.065);
      }
    }

    // Stepped running-bond red clay brick veneer courses with recessed gray mortar bed
    const brickCourses = 16;
    const cH = 0.068;
    const mortarW = wallW * 0.62;
    b.addBox('masonry', '#b5b9be', mortarW - 0.08, brickCourses * cH * 0.85, 0.078, -wallW * 0.5 + mortarW * 0.46, footingH + 0.48, 0.095);
    const brickTints = ['#9e4332', '#8c392a', '#ad4d3a', '#7e3326'];
    for (let r = 0; r < brickCourses; r++) {
      const rowRight = -wallW * 0.5 + wallW * (0.68 - Math.max(0, r - 4) * 0.032);
      const stagger = (r % 2) * 0.1;
      let bx = -wallW * 0.5 + stagger;
      let bi = 0;
      while (bx < rowRight - 0.12) {
        const bw = Math.min(0.2, rowRight - bx);
        const col = brickTints[(r * 5 + bi) % brickTints.length];
        b.addBox('masonry', col, bw - 0.01, cH - 0.01, 0.09, bx + bw * 0.5, footingH + 0.02 + cH * (r + 0.5), 0.098);
        bx += 0.204;
        bi++;
      }
    }
  }

  b.flush(body, mats, dGeo, 'house_exterior_siding');

  const sockets: PartSocket[] = [
    makeSocket(
      'siding_wall_plug',
      'wall_framing_plate',
      'plug',
      '2x4 Exterior Envelope Bottom Plate',
      'IRC 2x4 @ 16" OC Stud Plate',
      [0, footingH, -0.06],
      [0, -1, 0],
      'const_house_kit_v1',
    ),
    makeSocket(
      'siding_foundation_flange',
      'foundation_slab_anchor',
      'flange',
      'Foundation Stem-Wall Brick/Stone Ledge',
      'ASTM C33 Slab & J-Bolt Grid',
      [0, 0, 0.02],
      [0, -1, 0],
      'const_house_foundation_v1',
    ),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'exterior_siding_inspect',
      role: 'interact_point',
      label: 'Inspect Exterior Wall Envelope & Flashing Cutaway',
      position: [0, 0.96, 0.58],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

// ============================================================================
// 4. MAIN ASSET: Structural Steel W-Beam, LVL Glulam Header & Lally Jack Posts
//    (`const_lvl_steel_beam_v1`)
// ============================================================================
export function buildLvlSteelBeamAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_lvl_steel_beam_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const beamSpan = 2.18;
  const colH = 1.46;
  const postXs = [-0.74, 0.74];
  const beamH = kind === 0 ? 0.21 : 0.28;
  const beamCenterY = colH + beamH * 0.5;

  // Poured concrete basement pier footings under both columns
  for (const px of postXs) {
    b.addBox('masonry', '#92989f', 0.34, 0.08, 0.34, px, 0.04, 0);
    // Steel 4-bolt floor anchor base plate + anchor hex nuts
    b.addBox('metal', '#434a54', 0.2, 0.014, 0.2, px, 0.087, 0);
    for (const bx of [-0.072, 0.072]) {
      for (const bz of [-0.072, 0.072]) {
        b.addCylinder('metal', '#cbd4dd', 0.011, 0.011, 0.02, 6, px + bx, 0.1, bz);
      }
    }
  }

  if (kind === 0) {
    // Red-Oxide Wide-Flange Steel I-Beam (W8x18) + Dual Telescoping Screw-Jack Steel Lally Columns
    for (const px of postXs) {
      // 3.5" heavy schedule-40 red-oxide steel column tube
      b.addCylinder('metal', '#8b3a2e', 0.046, 0.046, colH - 0.24, 18, px, 0.094 + (colH - 0.24) * 0.5, 0);
      // Heavy Acme threaded jack screw + collar nut + horizontal tommy-bar adjustment rod!
      b.addCylinder('metal', '#bfc8d2', 0.024, 0.024, 0.22, 14, px, colH - 0.11, 0);
      for (let th = 0; th < 6; th++) {
        b.addTorus('metal', '#9aa4ae', 0.025, 0.0035, 8, 16, px, colH - 0.17 + th * 0.018, 0, Math.PI * 0.5, 0, 0);
      }
      b.addCylinder('metal', '#4c545e', 0.044, 0.044, 0.036, 8, px, colH - 0.14, 0);
      b.addCylinder('metal', '#d4dce4', 0.008, 0.008, 0.24, 10, px, colH - 0.14, 0, Math.PI * 0.5, 0.35, 0);
      // Top steel beam saddle U-plate + clamping flange bolts
      b.addBox('metal', '#3a414a', 0.18, 0.014, 0.2, px, colH - 0.007, 0);
      b.addBox('metal', '#3a414a', 0.18, 0.048, 0.012, px, colH + 0.02, -0.092);
      b.addBox('metal', '#3a414a', 0.18, 0.048, 0.012, px, colH + 0.02, 0.092);
    }

    // Extruded W8x18 Wide-Flange Steel I-Beam along X axis (rotateY(-PI/2) keeps det = +1!)
    const iBeamShape = makeWideFlangeIBeamShape(0.165, beamH, 0.016, 0.011);
    b.addExtrude('metal', '#963b2d', iBeamShape, beamSpan, 0, beamCenterY, 0, 0, -Math.PI * 0.5, 0);

    // Welded mid-span web stiffener gusset plates & 6-bolt galvanized splice plate
    for (const sx of [-0.74, 0, 0.74]) {
      b.addBox('metal', '#7e3125', 0.012, beamH - 0.034, 0.15, sx, beamCenterY, 0);
    }
    b.addBox('metal', '#b9c2cc', 0.26, beamH * 0.62, 0.024, 0, beamCenterY, 0);
    for (const bx of [-0.09, -0.03, 0.03, 0.09]) {
      for (const by of [-0.04, 0.04]) {
        b.addCylinder('metal', '#e2e8f0', 0.01, 0.01, 0.036, 6, bx, beamCenterY + by, 0, Math.PI * 0.5, 0, 0);
      }
    }
  } else if (kind === 1) {
    // Doubled 1-3/4" x 11-7/8" Engineered LVL Glulam Header + Simpson ECCQ Steel Post Caps on 6x6 Posts
    for (const px of postXs) {
      // Galvanized Simpson ABA66Z standoff post base
      b.addBox('metal', '#c2cbd4', 0.155, 0.09, 0.155, px, 0.135, 0);
      // 6x6 select Douglas Fir timber support column
      b.addBox('wood', '#ca9b61', 0.14, colH - 0.15, 0.14, px, 0.14 + (colH - 0.15) * 0.5, 0);
      // Heavy powder-coated black/galvanized Simpson CCQ64 column-to-beam steel saddle cap + 8 thru-bolts
      b.addBox('metal', '#292f36', 0.22, 0.12, 0.115, px, colH + 0.04, 0);
      b.addBox('metal', '#292f36', 0.15, 0.13, 0.15, px, colH - 0.06, 0);
      for (const by of [-0.07, -0.03, 0.04, 0.08]) {
        b.addCylinder('metal', '#d8e0e8', 0.009, 0.009, 0.165, 6, px, colH + by, 0, Math.PI * 0.5, 0, 0);
      }
    }
    // 3-ply laminated veneer lumber (LVL) beam showing individual plies + wax end-seal & staggered SDS screws
    for (const pz of [-0.032, 0, 0.032]) {
      b.addBox('wood', pz === 0 ? '#d8ae74' : '#cfa268', beamSpan, beamH, 0.03, 0, beamCenterY, pz);
    }
    // Red/brown factory wax moisture end-seal on LVL beam ends
    b.addBox('matte', '#7a3429', 0.008, beamH - 0.004, 0.092, -beamSpan * 0.5 - 0.002, beamCenterY, 0);
    b.addBox('matte', '#7a3429', 0.008, beamH - 0.004, 0.092, beamSpan * 0.5 + 0.002, beamCenterY, 0);
    // Staggered structural SDS fastener heads along beam span
    for (let s = 0; s < 9; s++) {
      const sx = -0.84 + s * 0.21;
      const sy = beamCenterY + (s % 2 === 0 ? 0.07 : -0.07);
      b.addCylinder('metal', '#d4a84f', 0.008, 0.008, 0.102, 6, sx, sy, 0, Math.PI * 0.5, 0, 0);
    }
  } else {
    // Flitch-Plate Steel/Timber Hybrid Girder Beam (1/2" Steel Core Plate Bolted Between Twin 2x12 Timbers)
    for (const px of postXs) {
      b.addCylinder('metal', '#545d68', 0.05, 0.05, colH - 0.09, 18, px, 0.09 + (colH - 0.09) * 0.5, 0);
      b.addBox('metal', '#343b44', 0.2, 0.08, 0.135, px, colH + 0.02, 0);
    }
    // Center 1/2" structural steel flitch plate projecting slightly for clear visual read
    b.addBox('metal', '#48525e', beamSpan + 0.02, beamH + 0.008, 0.016, 0, beamCenterY, 0);
    // Twin 2x12 timber cheeks sandwiching steel flitch plate
    b.addBox('wood', '#d3a66c', beamSpan, beamH, 0.038, 0, beamCenterY, -0.028);
    b.addBox('wood', '#d3a66c', beamSpan, beamH, 0.038, 0, beamCenterY, 0.028);
    // Staggered W-pattern 5/8" galvanized hex through-bolts & square washers
    for (let i = 0; i < 11; i++) {
      const bx = -0.95 + i * 0.19;
      const by = beamCenterY + (i % 2 === 0 ? 0.078 : -0.078);
      b.addBox('metal', '#c4cdd6', 0.038, 0.038, 0.104, bx, by, 0);
      b.addCylinder('metal', '#e2e8f0', 0.012, 0.012, 0.118, 6, bx, by, 0, Math.PI * 0.5, 0, 0);
    }
  }

  // Treated 2x6 top sill/nailer plate bolted atop the structural beam for floor joist bearing
  b.addBox('wood', '#c49760', beamSpan, 0.038, 0.15, 0, colH + beamH + 0.019, 0);

  b.flush(body, mats, dGeo, 'lvl_steel_beam');

  const sockets: PartSocket[] = [
    makeSocket(
      'beam_footing_plug',
      'foundation_slab_anchor',
      'plug',
      'Lally Column Concrete Pier Anchor',
      'ASTM C33 Slab & J-Bolt Grid',
      [0, 0, 0],
      [0, -1, 0],
      'const_house_kit_v1',
    ),
    makeSocket(
      'beam_joist_bearing_flange',
      'subfloor_joist_bay',
      'flange',
      'Top Wood Nailer Joist Bearing Rail',
      '3/4" Tongue-and-Groove Deck',
      [0, colH + beamH + 0.038, 0],
      [0, 1, 0],
      'const_house_floor_joist_v1',
    ),
    makeSocket(
      'beam_wall_header_plug',
      'wall_framing_plate',
      'plug',
      'Load-Bearing Span Header Tie',
      'IRC 2x4 @ 16" OC Stud Plate',
      [0, colH + beamH + 0.038, 0],
      [0, 1, 0],
      'const_house_wall_panel_v1',
    ),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'beam_jack_adjust',
      role: 'interact_point',
      label: 'Adjust Telescoping Lally Column Jack',
      position: [-0.74, 1.15, 0.52],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

// ============================================================================
// 5. MAIN ASSET: 72"x80" Sliding Glass Patio Door & Hinged French Door Unit
//    (`const_sliding_patio_door_v1`)
// ============================================================================
export function buildSlidingPatioDoorAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_sliding_patio_door_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const unitW = 1.84; // 72" nominal 6-0 patio door
  const doorH = 2.04; // 80" nominal 6-8 door height
  const transomH = kind === 1 ? 0.34 : 0;
  const totalH = doorH + transomH;
  const jambD = 0.125;

  // Extruded Anodized Aluminum Threshold Sill + Sloped Exterior Drip Ramp & Dual Roller Tracks
  b.addBox('metal', '#b9c2cc', unitW + 0.08, 0.042, jambD + 0.055, 0, 0.021, 0.012);
  b.addBox('metal', '#9aa4ae', unitW + 0.04, 0.014, 0.02, 0, 0.048, -0.022);
  b.addBox('metal', '#9aa4ae', unitW + 0.04, 0.014, 0.02, 0, 0.048, 0.022);

  const frameColor = kind === 0 ? '#f4f6f9' : kind === 1 ? '#ebe6dc' : '#1f242c';
  const frameMat = kind === 2 ? 'metal' : 'matte';

  // True-Aperture Outer Pre-Hung Jamb & Nail-Fin Flange Frame!
  const openings: Array<{ cx: number; cy: number; w: number; h: number }> =
    kind === 1
      ? [
          { cx: 0, cy: -transomH * 0.5, w: unitW - 0.12, h: doorH - 0.1 },
          { cx: 0, cy: doorH * 0.5 - 0.02, w: unitW - 0.12, h: transomH - 0.09 },
        ]
      : [{ cx: 0, cy: 0, w: unitW - 0.12, h: doorH - 0.1 }];

  const jambShape = makeRectApertureShape(unitW, totalH, openings);
  b.addExtrude(frameMat, frameColor, jambShape, jambD, 0, 0.042 + totalH * 0.5, 0);

  // Exterior perimeter 1.5" mounting nail-fin flange
  const nailFinShape = makeRectApertureShape(unitW + 0.075, totalH + 0.05, [
    { cx: 0, cy: 0, w: unitW - 0.01, h: totalH - 0.01 },
  ]);
  b.addExtrude('metal', kind === 2 ? '#29303a' : '#dce2e9', nailFinShape, 0.005, 0, 0.042 + totalH * 0.5, 0.032);

  const leafH = doorH - 0.105;
  const leafY = 0.042 + doorH * 0.5;

  if (kind === 0) {
    // 2-Panel Sliding Glass Patio Door (Fixed Left Panel + Partially Open Active Right Panel Offset on Track!)
    const leafW = (unitW - 0.08) * 0.52;
    const stileW = 0.078;
    const leafShape = makeRectApertureShape(leafW, leafH, [
      { cx: 0, cy: 0, w: leafW - stileW * 2, h: leafH - stileW * 2.2 },
    ]);

    // Stationary exterior panel (left, z = +0.022)
    const leftX = -unitW * 0.235;
    b.addExtrude('matte', '#f8fafc', leafShape, 0.044, leftX, leafY, 0.022);
    b.addBox('glass', '#d2ecf9', leafW - stileW * 1.9, leafH - stileW * 2.1, 0.018, leftX, leafY, 0.022);

    // Active sliding interior panel (right, slid 0.22m open toward center on z = -0.022 track!)
    const rightX = unitW * 0.235 - 0.22;
    b.addExtrude('matte', '#ffffff', leafShape, 0.044, rightX, leafY, -0.022);
    b.addBox('glass', '#d2ecf9', leafW - stileW * 1.9, leafH - stileW * 2.1, 0.018, rightX, leafY, -0.022);

    // Brushed satin-nickel D-pull mortise patio handle + escutcheon plate & thumb latch
    const hx = rightX + leafW * 0.5 - stileW * 0.5;
    b.addBox('metal', '#cfd6df', 0.032, 0.22, 0.062, hx, 1.02, -0.022);
    b.addTube(
      'metal',
      '#e2e8f0',
      [
        [hx, 1.1, -0.05],
        [hx, 1.06, -0.095],
        [hx, 0.98, -0.095],
        [hx, 0.94, -0.05],
      ],
      0.01,
      14,
      8,
    );
    b.addTube(
      'metal',
      '#e2e8f0',
      [
        [hx, 1.1, 0.008],
        [hx, 1.06, 0.052],
        [hx, 0.98, 0.052],
        [hx, 0.94, 0.008],
      ],
      0.01,
      14,
      8,
    );
  } else if (kind === 1) {
    // Craftsman Double Hinged French Doors + 10-Lite Colonial Grids + Upper 4-Lite Transom + Brass Hardware
    const leafW = (unitW - 0.13) * 0.5;
    const stileW = 0.092;
    const bottomRailExtra = 0.09;
    const leafShape = makeRectApertureShape(leafW, leafH, [
      { cx: 0, cy: bottomRailExtra * 0.5, w: leafW - stileW * 2, h: leafH - stileW * 2 - bottomRailExtra },
    ]);

    for (const side of [-1, 1]) {
      // Right active French leaf cracked open 16 degrees inward for architectural realism!
      const isRight = side === 1;
      const hingeX = side * (unitW * 0.5 - 0.062);
      const openYaw = isRight ? -0.26 : 0;
      const lx = isRight ? hingeX - Math.cos(openYaw) * (leafW * 0.5) : side * (leafW * 0.5 + 0.003);
      const lz = isRight ? -Math.sin(-openYaw) * (leafW * 0.5) : 0;

      b.addExtrude('matte', '#f3efe6', leafShape, 0.046, lx, leafY, lz, 0, openYaw, 0);
      const gW = leafW - stileW * 1.95;
      const gH = leafH - stileW * 1.95 - bottomRailExtra;
      const gY = leafY + bottomRailExtra * 0.5;
      b.addBox('glass', '#d5edf9', gW, gH, 0.016, lx, gY, lz, 0, openYaw, 0);

      // 10-lite colonial muntin grid bars (1 vertical + 4 horizontal)
      b.addBox('matte', '#f6f3ec', 0.018, gH, 0.024, lx, gY, lz, 0, openYaw, 0);
      for (let r = 1; r <= 4; r++) {
        const my = gY - gH * 0.5 + (gH / 5) * r;
        b.addBox('matte', '#f6f3ec', gW, 0.018, 0.024, lx, my, lz, 0, openYaw, 0);
      }

      // 3 Solid brass butt hinges along outer jamb
      for (const hy of [0.34, 1.04, 1.74]) {
        b.addCylinder('metal', '#c89b3c', 0.01, 0.01, 0.088, 10, hingeX, hy, 0.024);
      }
      // Brass mortise escutcheon plate & curved French lever handles
      const handleLocalX = -side * (leafW * 0.5 - stileW * 0.48);
      const hx = lx + Math.cos(openYaw) * handleLocalX;
      const hz = lz - Math.sin(openYaw) * handleLocalX;
      b.addBox('metal', '#c89b3c', 0.036, 0.24, 0.064, hx, 1.02, hz, 0, openYaw, 0);
      b.addBox('metal', '#d8ad4c', 0.11, 0.018, 0.095, hx - side * 0.04, 1.0, hz, 0, openYaw, 0);
    }

    // Center T-astragal strip on stationary left door
    b.addBox('matte', '#eae5da', 0.032, leafH, 0.056, 0, leafY, 0);

    // Upper 4-Lite Transom Glass & Muntin Bars
    const trY = 0.042 + doorH + transomH * 0.5 - 0.02;
    const trW = unitW - 0.13;
    const trH = transomH - 0.095;
    b.addBox('glass', '#d5edf9', trW, trH, 0.016, 0, trY, 0);
    for (const mx of [-trW * 0.25, 0, trW * 0.25]) {
      b.addBox('matte', '#f6f3ec', 0.02, trH, 0.028, mx, trY, 0);
    }
  } else {
    // Modern Matte-Black 3-Panel Bi-Fold Accordion Glass Patio Wall (2 panels folded in V-accordion + 1 swing leaf!)
    const panelW = (unitW - 0.13) / 3;
    const stileW = 0.054;
    const leafShape = makeRectApertureShape(panelW, leafH, [
      { cx: 0, cy: 0, w: panelW - stileW * 2, h: leafH - stileW * 2 },
    ]);

    // Panel 1 & Panel 2 folded at +/- 34 deg accordion V-angle on left side
    const foldAng = 0.58;
    const p1X = -unitW * 0.5 + 0.065 + Math.cos(foldAng) * panelW * 0.5;
    const p1Z = Math.sin(foldAng) * panelW * 0.5;
    b.addExtrude('metal', '#222831', leafShape, 0.044, p1X, leafY, p1Z, 0, -foldAng, 0);
    b.addBox('glass', '#cde8f6', panelW - stileW * 1.9, leafH - stileW * 1.9, 0.016, p1X, leafY, p1Z, 0, -foldAng, 0);

    const hingeMidX = -unitW * 0.5 + 0.065 + Math.cos(foldAng) * panelW;
    const p2X = hingeMidX + Math.cos(foldAng) * panelW * 0.5;
    const p2Z = Math.sin(foldAng) * panelW * 0.5;
    b.addExtrude('metal', '#222831', leafShape, 0.044, p2X, leafY, p2Z, 0, foldAng, 0);
    b.addBox('glass', '#cde8f6', panelW - stileW * 1.9, leafH - stileW * 1.9, 0.016, p2X, leafY, p2Z, 0, foldAng, 0);

    // Panel 3 (right traffic pass-door leaf closed flush in frame)
    const p3X = unitW * 0.5 - 0.065 - panelW * 0.5;
    b.addExtrude('metal', '#222831', leafShape, 0.044, p3X, leafY, 0);
    b.addBox('glass', '#cde8f6', panelW - stileW * 1.9, leafH - stileW * 1.9, 0.016, p3X, leafY, 0);

    // Matte-black minimalist architectural pull bar + stainless accordion roller carriage
    b.addCylinder('metal', '#161a20', 0.012, 0.012, 0.42, 12, p3X - panelW * 0.5 + stileW * 0.5, 1.04, 0.048);
    b.addCylinder('metal', '#161a20', 0.012, 0.012, 0.42, 12, p3X - panelW * 0.5 + stileW * 0.5, 1.04, -0.048);
    b.addCylinder('metal', '#cbd4dd', 0.014, 0.014, 0.09, 10, hingeMidX, 1.04, Math.sin(foldAng) * panelW);
  }

  b.flush(body, mats, dGeo, 'sliding_patio_door');

  const sockets: PartSocket[] = [
    makeSocket(
      'patio_door_plug',
      'door_rough_opening',
      'plug',
      '72"x80" Flanged Patio Door Jamb',
      '36"×80" Pre-Hung Jamb Rough-In',
      [0, totalH * 0.5, -0.04],
      [0, 0, -1],
      'const_house_kit_v1',
    ),
    makeSocket(
      'patio_deck_flange',
      'deck_ledger_board',
      'flange',
      'Exterior Threshold Patio Deck Step-Out',
      'Simpson 2x8 Exterior Ledger',
      [0, 0.02, 0.06],
      [0, 0, 1],
      'const_house_porch_deck_v1',
    ),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'patio_door_grip',
      role: 'hand_grip_r',
      label: 'Operate Patio Door Handle',
      position: [0.18, 1.02, 0.08],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('hand_grip_r'),
    },
  ];

  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

// ============================================================================
// 6. MAIN ASSET: Seamless K-Style Gutter, Downspout & Ventilated Soffit Eave
//    (`const_gutter_soffit_v1`)
// ============================================================================
export function buildGutterSoffitAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_gutter_soffit_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const eaveW = 1.68;
  const eaveY = 1.56;

  // Exterior corner wall stud column supporting the eave & downspout leader straps
  const wallX = 0.54;
  const wallZ = -0.22;
  b.addBox('matte', '#cfd7e0', 0.48, eaveY - 0.06, 0.14, wallX, (eaveY - 0.06) * 0.5, wallZ);
  // Horizontal siding courses on downspout wall column
  for (let c = 0; c < 8; c++) {
    b.addBox('matte', '#dce3ec', 0.5, 0.17, 0.02, wallX, 0.14 + c * 0.175, wallZ + 0.075, 0.06, 0, 0);
  }

  // Pitched 6:12 Roof Eave Cutaway: 4 2x6 Rafter Tails + Roof Sheathing + Shingles + Fascia + Ventilated Soffit
  for (let r = 0; r < 4; r++) {
    const rx = -0.68 + r * 0.45;
    b.addBox('wood', '#d5aa73', 0.038, 0.13, 0.62, rx, eaveY + 0.12, -0.02, 0.44, 0, 0);
    if (kind === 2) {
      // Pink foam/corrugated attic rafter ventilation chute baffles between rafters!
      if (r < 3) {
        b.addBox('matte', '#e86f8c', 0.4, 0.028, 0.52, rx + 0.225, eaveY + 0.155, -0.03, 0.44, 0, 0);
      }
    }
  }
  // Roof OSB deck + asphalt starter/first shingle courses + metal T-drip edge flashing
  b.addBox('wood', '#c4965d', eaveW, 0.022, 0.64, 0, eaveY + 0.195, -0.02, 0.44, 0, 0);
  b.addBox('masonry', '#373e47', eaveW + 0.02, 0.02, 0.65, 0, eaveY + 0.214, -0.015, 0.44, 0, 0);
  b.addBox('metal', kind === 1 ? '#b8734b' : '#e2e8f0', eaveW + 0.02, 0.045, 0.035, 0, eaveY + 0.07, 0.265);

  // 1x6 Aluminum-wrapped Fascia Board & Perforated Soffit Underside Panel
  b.addBox('matte', '#f8fafc', eaveW, 0.15, 0.028, 0, eaveY - 0.01, 0.255);
  b.addBox('matte', '#eef2f6', eaveW, 0.018, 0.48, 0, eaveY - 0.076, 0.015);
  // Perforated soffit ventilation louver grooves
  for (let v = 0; v < 12; v++) {
    b.addBox('metal', '#8e98a4', 0.08, 0.004, 0.28, -0.72 + v * 0.13, eaveY - 0.087, 0.02);
  }

  if (kind === 0 || kind === 2) {
    // 5" Seamless K-Style Aluminum Gutter (True Open-Top Extruded Ogee Trough along X!)
    const gutterCol = '#f1f5f9';
    const kShape = makeKStyleGutterShape(0.135, 0.115, 0.008);
    b.addExtrude('metal', gutterCol, kShape, eaveW + 0.04, 0, eaveY - 0.015, 0.335, 0, Math.PI * 0.5, 0);
    // End caps
    b.addBox('metal', gutterCol, 0.008, 0.115, 0.135, -eaveW * 0.5 - 0.02, eaveY - 0.015, 0.335);
    b.addBox('metal', gutterCol, 0.008, 0.115, 0.135, eaveW * 0.5 + 0.02, eaveY - 0.015, 0.335);

    // Internal hidden screw hangers @ 24" OC + cutaway stainless micro-mesh leaf guard on left half
    for (const hx of [-0.6, 0, 0.6]) {
      b.addBox('metal', '#9aa4b0', 0.024, 0.012, 0.122, hx, eaveY + 0.025, 0.335);
    }
    b.addBox('metal', '#949fab', eaveW * 0.48, 0.008, 0.128, -eaveW * 0.25, eaveY + 0.036, 0.335, 0.08, 0, 0);

    // 2x3 Rectangular Corrugated Aluminum Downspout S-Gooseneck + Vertical Leader + Wall Straps + Concrete Splash Block
    const dx = wallX + 0.06;
    b.addTube(
      'metal',
      gutterCol,
      [
        [dx, eaveY - 0.08, 0.335],
        [dx, eaveY - 0.18, 0.31],
        [dx, eaveY - 0.28, 0.06],
        [dx, eaveY - 0.38, wallZ + 0.13],
        [dx, 0.2, wallZ + 0.13],
        [dx, 0.11, wallZ + 0.22],
        [dx, 0.08, wallZ + 0.36],
      ],
      0.038,
      28,
      8,
    );
    // Downspout riveted wall straps
    for (const sy of [0.42, 1.04]) {
      b.addBox('metal', '#dbe2ea', 0.11, 0.026, 0.085, dx, sy, wallZ + 0.115);
    }
    // Molded trapezoidal concrete rainwater splash block on ground at downspout discharge shoe!
    b.addBox('masonry', '#9ca2aa', 0.28, 0.055, 0.56, dx, 0.028, wallZ + 0.54);
    b.addBox('masonry', '#7e848c', 0.18, 0.025, 0.46, dx, 0.05, wallZ + 0.55, 0.03, 0, 0);
  } else {
    // 6" Half-Round Architectural Brushed Copper Gutter, Cast-Bronze Brackets, Star Collector Box & Round Leader (`kind = 1`)
    const copper = '#b8734b';
    const patina = '#5f8d7e';
    // Half-round copper trough via open semicircle shape
    const hr = new THREE.Shape();
    hr.absarc(0, 0, 0.075, Math.PI, Math.PI * 2, false);
    hr.absarc(0, 0, 0.067, Math.PI * 2, Math.PI, true);
    hr.closePath();
    b.addExtrude('metal', copper, hr, eaveW + 0.04, 0, eaveY + 0.015, 0.34, 0, Math.PI * 0.5, 0);
    // Rolled front bead lip along copper gutter
    b.addCylinder('metal', copper, 0.009, 0.009, eaveW + 0.04, 12, 0, eaveY + 0.015, 0.415, 0, 0, Math.PI * 0.5);
    // Curved bronze fascia cradle brackets
    for (const bx of [-0.66, -0.22, 0.22, 0.66]) {
      b.addTorus('metal', '#7a5236', 0.079, 0.007, 8, 16, bx, eaveY + 0.01, 0.34, 0, Math.PI * 0.5, 0);
    }
    // Decorative copper collector leader head box with verdigris patina star medallion
    const dx = wallX + 0.06;
    b.addBox('metal', copper, 0.22, 0.2, 0.16, dx, eaveY - 0.22, wallZ + 0.15);
    b.addBox('metal', copper, 0.25, 0.03, 0.19, dx, eaveY - 0.11, wallZ + 0.15);
    b.addCylinder('metal', patina, 0.035, 0.035, 0.015, 6, dx, eaveY - 0.22, wallZ + 0.235, Math.PI * 0.5, 0, 0);
    // Round 3" copper downspout leader + copper pipe rings + slate splash stone
    b.addTube(
      'metal',
      copper,
      [
        [dx, eaveY - 0.06, 0.34],
        [dx, eaveY - 0.15, 0.24],
        [dx, eaveY - 0.2, wallZ + 0.15],
        [dx, 0.18, wallZ + 0.15],
        [dx, 0.09, wallZ + 0.32],
      ],
      0.038,
      26,
      14,
    );
    for (const sy of [0.44, 0.98]) {
      b.addTorus('metal', '#7a5236', 0.044, 0.007, 8, 16, dx, sy, wallZ + 0.15, Math.PI * 0.5, 0, 0);
    }
    b.addBox('masonry', '#646970', 0.3, 0.05, 0.52, dx, 0.025, wallZ + 0.52);
  }

  b.flush(body, mats, dGeo, 'gutter_soffit');

  const sockets: PartSocket[] = [
    makeSocket(
      'gutter_fascia_plug',
      'gutter_fascia_edge',
      'plug',
      'Fascia Gutter Hanger & Drip-Edge Clip',
      '5" K-Style Aluminum Fascia Rail',
      [0, eaveY, 0.25],
      [0, 0, -1],
      'const_house_kit_v1',
    ),
    makeSocket(
      'gutter_roof_flange',
      'roof_shingle_deck',
      'flange',
      'Eave Starter Shingle & Ice-Barrier Edge',
      '6:12 Pitch Roofing Deck',
      [0, eaveY + 0.18, -0.02],
      [0, 1, 0],
      'const_roof_shingles_v1',
    ),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'gutter_inspect',
      role: 'interact_point',
      label: 'Inspect Gutter, Downspout & Soffit Eave',
      position: [0, 0.98, 0.72],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

// ============================================================================
// 7. MAIN ASSET: Architectural Roof Cupola, Whirlybird Turbine & Ridge Vent
//    (`const_attic_vent_cupola_v1`)
// ============================================================================
export function buildAtticVentCupolaAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_attic_vent_cupola_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();
  const rotorBatcher = new ConstructionBatcher();

  // Shared 6:12 Pitched Shingled Roof Ridge Base Saddle (1.28m wide x 1.04m deep)
  const roofSpanX = 1.24;
  const roofD = 1.02;
  const ridgePeakY = 0.34;
  const pitchAng = Math.atan2(ridgePeakY - 0.06, roofSpanX * 0.5);
  const slopeL = Math.hypot(roofSpanX * 0.5, ridgePeakY - 0.06);

  // Gable collar rafters supporting the shingled ridge test deck
  for (const rz of [-roofD * 0.44, 0, roofD * 0.44]) {
    b.addBox('wood', '#c89b62', roofSpanX - 0.08, 0.045, 0.042, 0, 0.04, rz);
  }
  for (const side of [-1, 1]) {
    // If ridge vent (`kind = 2`), leave an authentic 2" air-exhaust slot open at the ridge peak!
    const slotGap = kind === 2 ? 0.045 : 0;
    const effL = slopeL - slotGap;
    const midX = side * (roofSpanX * 0.25 + slotGap * 0.4);
    const midY = 0.06 + (ridgePeakY - 0.06) * 0.5 - slotGap * 0.2;
    b.addBox('wood', '#d3a76f', effL, 0.024, roofD, midX, midY, 0, 0, 0, -side * pitchAng);
    b.addBox('masonry', '#3a414b', effL + 0.01, 0.02, roofD + 0.02, midX, midY + 0.022, 0, 0, 0, -side * pitchAng);
  }

  let rotorPivotY = 0;

  if (kind === 0) {
    // Architectural Louvered Roof Cupola + Standing-Seam Copper Bell Roof + Live Wind Weathervane!
    const baseW = 0.62;
    const baseH = 0.34;
    // Saddle-notched white PVC/cedar cupola skirt straddling the 6:12 roof ridge
    b.addBox('matte', '#f4f6f9', baseW, baseH, baseW, 0, ridgePeakY + 0.06, 0);
    b.addBox('metal', '#b8734b', baseW + 0.05, 0.026, baseW + 0.05, 0, ridgePeakY + baseH * 0.5 + 0.06, 0);

    // Louvered central vent tower (4 corner posts + angled rain-baffle louver slats on all 4 faces!)
    const towerW = 0.54;
    const towerH = 0.46;
    const towerBaseY = ridgePeakY + baseH * 0.5 + 0.072;
    b.addBox('matte', '#222830', towerW - 0.1, towerH - 0.04, towerW - 0.1, 0, towerBaseY + towerH * 0.5, 0); // interior bug-screen shadow core
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        b.addBox('matte', '#f8fafc', 0.062, towerH, 0.062, cx * (towerW * 0.5 - 0.031), towerBaseY + towerH * 0.5, cz * (towerW * 0.5 - 0.031));
      }
    }
    const slats = 6;
    for (let s = 0; s < slats; s++) {
      const sy = towerBaseY + 0.06 + s * 0.064;
      const slatLen = towerW - 0.12;
      b.addBox('matte', '#eef2f6', slatLen, 0.014, 0.048, 0, sy, towerW * 0.5 - 0.028, 0.48, 0, 0);
      b.addBox('matte', '#eef2f6', slatLen, 0.014, 0.048, 0, sy, -towerW * 0.5 + 0.028, -0.48, 0, 0);
      b.addBox('matte', '#eef2f6', 0.048, 0.014, slatLen, towerW * 0.5 - 0.028, sy, 0, 0, 0, -0.48);
      b.addBox('matte', '#eef2f6', 0.048, 0.014, slatLen, -towerW * 0.5 + 0.028, sy, 0, 0, 0, 0.48);
    }

    // Crown cornice + 4-sided Pagoda/Pyramidal Brushed Copper Cupola Roof
    const roofBaseY = towerBaseY + towerH;
    b.addBox('matte', '#ffffff', towerW + 0.08, 0.048, towerW + 0.08, 0, roofBaseY + 0.024, 0);
    b.addCone('metal', '#b8734b', 0.48, 0.36, 4, 0, roofBaseY + 0.225, 0, 0, Math.PI * 0.25, 0);

    // Turned copper spire mast + stationary N/E/S/W compass crossbars
    const spireBaseY = roofBaseY + 0.405;
    b.addLathe(
      'metal',
      '#b8734b',
      [
        [0.055, 0],
        [0.028, 0.05],
        [0.044, 0.1],
        [0.016, 0.15],
        [0.012, 0.42],
      ],
      14,
      0,
      spireBaseY,
      0,
    );
    b.addCylinder('metal', '#8d5636', 0.006, 0.006, 0.34, 8, 0, spireBaseY + 0.22, 0, 0, 0, Math.PI * 0.5);
    b.addCylinder('metal', '#8d5636', 0.006, 0.006, 0.34, 8, 0, spireBaseY + 0.22, 0, Math.PI * 0.5, 0, 0);

    // Pivoting Copper Arrow & Tailfin Weathervane (centered at local origin of rotorGroup)
    rotorPivotY = spireBaseY + 0.36;
    rotorBatcher.addCylinder('metal', '#d0885c', 0.008, 0.008, 0.42, 10, 0, 0, 0, Math.PI * 0.5, 0, 0);
    rotorBatcher.addCone('metal', '#e09b6c', 0.032, 0.09, 8, 0, 0, 0.23, Math.PI * 0.5, 0, 0);
    rotorBatcher.addBox('metal', '#c57c50', 0.008, 0.095, 0.12, 0, 0.028, -0.17);
    rotorBatcher.addLathe(
      'metal',
      '#d0885c',
      [
        [0.008, -0.03],
        [0.028, 0],
        [0.008, 0.03],
      ],
      12,
      0,
      0,
      0,
    );
  } else if (kind === 1) {
    // 14" Galvalume Spinning Whirlybird Attic Turbine Ventilator (`needsContinuousLoop = true`)
    const baseY = ridgePeakY - 0.03;
    // Square galvanized roof flashing plate + adjustable pitched throat elbow
    b.addBox('metal', '#bfc8d2', 0.56, 0.014, 0.56, 0, baseY, 0);
    const collarShape = makeHollowCylinderShape(0.18, 0.162);
    b.addExtrude('metal', '#c7d0da', collarShape, 0.24, 0, baseY + 0.12, 0, -Math.PI * 0.5, 0, 0);
    // Internal bearing support spider cross-struts + central steel spindle shaft
    b.addBox('metal', '#8e98a4', 0.33, 0.018, 0.022, 0, baseY + 0.22, 0);
    b.addBox('metal', '#8e98a4', 0.022, 0.018, 0.33, 0, baseY + 0.22, 0);
    b.addCylinder('metal', '#6e7782', 0.014, 0.014, 0.32, 10, 0, baseY + 0.36, 0);

    // 18-Vane Curved Whirlybird Turbine Rotor Globe (spins continuously around Y!)
    rotorPivotY = baseY + 0.38;
    const vanes = 18;
    const rGlobe = 0.225;
    rotorBatcher.addCylinder('metal', '#dce3ec', 0.175, 0.18, 0.026, 20, 0, -0.13, 0);
    rotorBatcher.addLathe(
      'metal',
      '#e2e8f0',
      [
        [0.005, 0.17],
        [0.09, 0.16],
        [0.18, 0.125],
        [0.185, 0.105],
      ],
      20,
      0,
      0,
      0,
    );
    for (let v = 0; v < vanes; v++) {
      const ang = (v / vanes) * Math.PI * 2;
      const vx = Math.cos(ang) * rGlobe * 0.88;
      const vz = Math.sin(ang) * rGlobe * 0.88;
      rotorBatcher.addBox('metal', '#cfd7e0', 0.008, 0.23, 0.056, vx, -0.01, vz, 0.16, -ang + 0.48, 0);
    }
  } else {
    // Shingle-Over Baffled Ridge Vent + Companion Triangular Gable-End Louver Vent (`kind = 2`)
    // Molded black HDPE external wind-baffle ridge matrix straddling the 2" open ridge slot
    b.addBox('matte', '#1e232b', 0.28, 0.036, roofD - 0.08, 0, ridgePeakY + 0.03, -0.04);
    // Exterior aerodynamic louver ribs along both sides of ridge vent
    for (let i = 0; i < 16; i++) {
      const lz = -roofD * 0.44 + i * 0.056;
      b.addBox('matte', '#14181f', 0.31, 0.024, 0.01, 0, ridgePeakY + 0.028, lz);
    }
    // Cutaway shingle-over ridge cap covering rear 68% so baffled vent core is clearly exposed in front!
    b.addBox('masonry', '#2e343d', 0.26, 0.026, roofD * 0.64, 0, ridgePeakY + 0.058, -roofD * 0.16);

    // Triangular 6:12 Pitched Gable-End Louver Vent mounted upright at front gable edge
    const gY = 0.04;
    const gZ = roofD * 0.5 - 0.03;
    for (const side of [-1, 1]) {
      b.addBox('matte', '#f8fafc', 0.46, 0.048, 0.048, side * 0.2, gY + 0.16, gZ, 0, 0, -side * pitchAng);
    }
    b.addBox('matte', '#f8fafc', 0.84, 0.048, 0.052, 0, gY + 0.045, gZ);
    for (let sl = 0; sl < 4; sl++) {
      const sw = 0.66 - sl * 0.14;
      b.addBox('matte', '#e8edf3', sw, 0.014, 0.042, 0, gY + 0.09 + sl * 0.05, gZ, 0.45, 0, 0);
    }
  }

  b.flush(body, mats, dGeo, 'attic_vent_cupola');

  let rotorGroup: THREE.Group | null = null;
  if (kind === 0 || kind === 1) {
    rotorGroup = new THREE.Group();
    rotorGroup.name = kind === 1 ? 'attic_whirlybird_rotor' : 'cupola_weathervane_rotor';
    rotorGroup.position.set(0, rotorPivotY, 0);
    rotorBatcher.flush(rotorGroup, mats, dGeo, rotorGroup.name);
    body.add(rotorGroup);
  }

  const sockets: PartSocket[] = [
    makeSocket(
      'attic_vent_roof_plug',
      'roof_shingle_deck',
      'plug',
      '6:12 Roof Ridge / Deck Flashing Seat',
      '6:12 Pitch Roofing Deck',
      [0, 0.04, 0],
      [0, -1, 0],
      'const_house_kit_v1',
    ),
    makeSocket(
      'attic_vent_truss_flange',
      'roof_truss_bearing',
      'flange',
      'Attic Exhaust Ridge Slot',
      'Hurricane-Tie Timber Truss Rail',
      [0, 0.18, 0],
      [0, -1, 0],
      'const_house_roof_truss_v1',
    ),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'attic_vent_inspect',
      role: 'interact_point',
      label: 'Inspect Attic Ventilation & Roof Cupola',
      position: [0, 0.55, 0.85],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (dt, elapsed) => {
      if (!rotorGroup) return;
      if (kind === 1) {
        rotorGroup.rotation.y += dt * 3.2;
      } else {
        rotorGroup.rotation.y = Math.sin(elapsed * 0.85) * 0.42;
      }
    },
    kind === 1,
  );
}

// ============================================================================
// 8. MAIN ASSET: Basement Sump Pit, French Drain, Radon & Egress Window Well
//    (`const_crawlspace_sump_v1`)
// ============================================================================
export function buildCrawlspaceSumpAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_crawlspace_sump_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  const sockets: PartSocket[] = [];

  if (kind === 0) {
    // Recessed Sump Liner Basin + Cast-Iron Submersible Pump + Check Valve + Perforated French Drain in Gravel Trench
    const trenchW = 1.24;
    const trenchD = 0.86;
    const trenchH = 0.38;

    // Cutaway basement concrete slab & washed drainage stone bed surrounding true circular sump pit!
    const slabShape = makePanelCircularHolesShape(trenchW, trenchD, [{ cx: 0.16, cy: 0, r: 0.245 }]);
    b.addExtrude('masonry', '#9ca2aa', slabShape, 0.075, 0, trenchH + 0.038, 0, -Math.PI * 0.5, 0, 0);

    // Washed drainage gravel bed box in cutaway front-left corner + scattered aggregate pebbles
    b.addBox('masonry', '#777c82', trenchW - 0.04, trenchH, trenchD - 0.04, 0, trenchH * 0.5, 0);
    for (let p = 0; p < 22; p++) {
      const px = -0.52 + hash01(p * 3, recipe.seed) * 0.42;
      const pz = -0.32 + hash01(p * 3 + 1, recipe.seed + 7) * 0.64;
      const pr = 0.02 + hash01(p, recipe.seed + 13) * 0.015;
      b.addBevelBox('masonry', p % 2 === 0 ? '#8c9096' : '#686d73', pr * 2, pr * 1.3, pr * 1.8, 0.005, px, trenchH - 0.02, pz);
    }

    // Perforated 4" Corrugated Black HDPE French Drain Pipe feeding into sump basin wall
    const pipeX = -0.32;
    b.addCylinder('matte', '#1d222a', 0.052, 0.052, 0.56, 16, pipeX, 0.22, 0, 0, 0, Math.PI * 0.5);
    for (let r = 0; r < 11; r++) {
      b.addTorus('matte', '#14181e', 0.055, 0.007, 8, 16, -0.56 + r * 0.048, 0.22, 0, 0, Math.PI * 0.5, 0);
    }

    // True Hollow HDPE Structural Sump Liner Basin (extruded hollow sleeve + solid floor)
    const pitX = 0.16;
    const basinSleeve = makeHollowCylinderShape(0.24, 0.218);
    b.addExtrude('matte', '#1f252e', basinSleeve, trenchH + 0.08, pitX, (trenchH + 0.08) * 0.5, 0, -Math.PI * 0.5, 0, 0);
    b.addCylinder('matte', '#191e26', 0.24, 0.24, 0.024, 22, pitX, 0.012, 0);

    // 1/2-HP Cast-Iron Submersible Sump Pump + Tethered Float Switch inside Pit
    b.addCylinder('metal', '#2f3e38', 0.095, 0.105, 0.24, 16, pitX - 0.02, 0.15, 0);
    b.addCylinder('metal', '#43544d', 0.072, 0.09, 0.06, 16, pitX - 0.02, 0.29, 0);
    // Floating vertical switch bulb on guide rod
    b.addCylinder('matte', '#2563eb', 0.032, 0.032, 0.085, 12, pitX - 0.12, 0.23, 0.06);

    // Split Clear/Black Radon-Ready Sump Cover Flange + 1-1/2" Schedule-40 White PVC Discharge Riser + Check Valve!
    const lidShape = makePanelCircularHolesShape(0.5, 0.5, [{ cx: 0.05, cy: 0, r: 0.032 }]);
    b.addExtrude('glass', '#cde7f5', lidShape, 0.016, pitX, trenchH + 0.088, 0, -Math.PI * 0.5, 0, 0);
    b.addTorus('matte', '#1c2128', 0.245, 0.016, 10, 24, pitX, trenchH + 0.085, 0, Math.PI * 0.5, 0, 0);

    const riserX = pitX + 0.05;
    b.addCylinder('matte', '#f8fafc', 0.026, 0.026, 0.96, 14, riserX, 0.28 + 0.48, 0);
    // Black EPDM rubber Fernco check-valve couplings + clear check-valve body + red quarter-turn shutoff handle
    b.addCylinder('matte', '#181c22', 0.036, 0.036, 0.16, 14, riserX, 0.68, 0);
    b.addCylinder('metal', '#cbd4dd', 0.038, 0.038, 0.018, 14, riserX, 0.62, 0);
    b.addCylinder('metal', '#cbd4dd', 0.038, 0.038, 0.018, 14, riserX, 0.74, 0);
    b.addBox('matte', '#dc2626', 0.11, 0.022, 0.026, riserX + 0.045, 0.94, 0);
    // Upper 90-degree discharge elbow exiting rim joist
    b.addTube(
      'matte',
      '#f8fafc',
      [
        [riserX, 1.22, 0],
        [riserX, 1.31, -0.04],
        [riserX, 1.33, -0.28],
      ],
      0.026,
      16,
      12,
    );

    sockets.push(
      makeSocket('sump_slab_plug', 'foundation_slab_anchor', 'plug', 'Recessed Sump Basin & Drain Trench', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
      makeSocket('sump_discharge_plug', 'plumbing_wet_wall', 'plug', '1-1/2" PVC Check-Valve Discharge', '3" PVC DWV + PEX-A Manifold Bay', [riserX, 1.33, -0.28], [0, 0, -1], 'const_plumbing_pipes_v1'),
    );
  } else if (kind === 1) {
    // Active Sub-Slab Radon Mitigation System: Concrete Slab Suction Boot, 3" PVC Riser, Inline Radon Fan & U-Tube Manometer
    b.addBox('masonry', '#989ea6', 0.86, 0.1, 0.68, 0, 0.05, 0);
    // Rear CMU foundation wall backing section
    b.addBox('masonry', '#828890', 0.84, 1.48, 0.12, 0, 0.1 + 0.74, -0.26);

    // Sealed sub-slab rubber radon suction flange + warning label collar
    const pipeX = -0.06;
    const pipeZ = -0.08;
    b.addCylinder('matte', '#1c2128', 0.095, 0.115, 0.05, 18, pipeX, 0.125, pipeZ);
    // 3" Schedule-40 white PVC vertical extraction stack
    b.addCylinder('matte', '#f8fafc', 0.044, 0.044, 1.44, 16, pipeX, 0.84, pipeZ);
    // Galvanized Unistrut wall clamps
    for (const cy of [0.44, 1.38]) {
      b.addBox('metal', '#bfc8d2', 0.18, 0.032, 0.14, pipeX, cy, -0.15);
    }

    // Inline Centrifugal Radon Mitigation Fan (`GP501` flared disc housing) + Twin Black Rubber Fernco Couplings
    b.addCylinder('matte', '#181c22', 0.054, 0.054, 0.09, 16, pipeX, 0.88, pipeZ);
    b.addCylinder('matte', '#181c22', 0.054, 0.054, 0.09, 16, pipeX, 1.18, pipeZ);
    b.addLathe(
      'matte',
      '#f1f5f9',
      [
        [0.052, 0],
        [0.145, 0.06],
        [0.155, 0.11],
        [0.145, 0.16],
        [0.052, 0.22],
      ],
      22,
      pipeX,
      0.92,
      pipeZ,
    );
    // NEMA-3R Weatherproof Electrical Disconnect Box + Liquid-Tight Whip
    b.addBox('metal', '#6e7782', 0.14, 0.2, 0.095, 0.24, 1.04, -0.16);
    b.addTube(
      'matte',
      '#39414a',
      [
        [0.24, 0.93, -0.15],
        [0.18, 0.86, -0.12],
        [pipeX + 0.11, 1.02, pipeZ],
      ],
      0.011,
      14,
      8,
    );

    // U-Tube Blue-Fluid Vacuum Manometer Gauge Mounted on Lower PVC Stack!
    b.addBox('matte', '#ffffff', 0.068, 0.22, 0.018, pipeX, 0.56, pipeZ + 0.05);
    b.addTube(
      'matte',
      '#0284c7',
      [
        [pipeX - 0.018, 0.61, pipeZ + 0.062],
        [pipeX - 0.018, 0.49, pipeZ + 0.062],
        [pipeX + 0.018, 0.49, pipeZ + 0.062],
        [pipeX + 0.018, 0.65, pipeZ + 0.062],
      ],
      0.0045,
      16,
      6,
    );

    sockets.push(
      makeSocket('radon_slab_plug', 'foundation_slab_anchor', 'plug', 'Sub-Slab Radon Suction Penetration', 'ASTM C33 Slab & J-Bolt Grid', [pipeX, 0, pipeZ], [0, -1, 0], 'const_house_kit_v1'),
      makeSocket('radon_elec_plug', 'electrical_service_wall', 'plug', '120V Radon Fan Disconnect Feed', 'NEC 200A Load Center & Romex Bay', [0.24, 1.04, -0.2], [0, 0, -1], 'const_house_kit_v1'),
    );
  } else {
    // Galvanized Corrugated Steel Basement Egress Window Well, Foundation Window & Escape Ladder (`kind = 2`)
    const wallW = 1.46;
    const wellH = 1.14;
    // Cutaway Poured Concrete Foundation Wall with True-Aperture Basement Egress Casement Window!
    const fWallShape = makeRectApertureShape(wallW, wellH + 0.14, [{ cx: 0, cy: 0.06, w: 0.86, h: 0.82 }]);
    b.addExtrude('masonry', '#8d939b', fWallShape, 0.18, 0, (wellH + 0.14) * 0.5, -0.34);

    // White Vinyl Basement Egress Window Frame + Tempered Glass Pane inside Concrete Buck
    const winY = (wellH + 0.14) * 0.5 + 0.06;
    const winSash = makeRectApertureShape(0.86, 0.82, [{ cx: 0, cy: 0, w: 0.72, h: 0.68 }]);
    b.addExtrude('matte', '#f8fafc', winSash, 0.08, 0, winY, -0.33);
    b.addBox('glass', '#d2ecf9', 0.73, 0.69, 0.016, 0, winY, -0.33);
    b.addBox('matte', '#ffffff', 0.024, 0.69, 0.03, 0, winY, -0.33);

    // Pea-gravel drainage floor inside egress well
    b.addCylinder('masonry', '#8a857b', 0.54, 0.54, 0.09, 20, 0, 0.045, -0.14);

    // Semicircular Galvanized Corrugated Steel Retaining Window Well Culvert + Rolled Safety Top Rim!
    const wellRadius = 0.56;
    const arcShape = new THREE.Shape();
    arcShape.absarc(0, 0, wellRadius, 0, Math.PI, false);
    arcShape.absarc(0, 0, wellRadius - 0.024, Math.PI, 0, true);
    arcShape.closePath();
    b.addExtrude('metal', '#bfc8d2', arcShape, wellH, 0, wellH * 0.5, -0.25, Math.PI * 0.5, 0, 0);
    // Horizontal structural corrugation ribs around exterior culvert
    for (let c = 0; c < 8; c++) {
      b.addTorus(
        'metal',
        '#aeb8c3',
        wellRadius + 0.005,
        0.014,
        8,
        22,
        0,
        0.12 + c * 0.135,
        -0.25,
        Math.PI * 0.5,
        0,
        0,
      );
    }
    // Vertical bolting flanges anchored to concrete foundation wall
    for (const side of [-1, 1]) {
      b.addBox('metal', '#c7d0da', 0.08, wellH, 0.016, side * (wellRadius + 0.03), wellH * 0.5, -0.245);
    }

    // Code-Compliant 4-Rung Galvanized Steel Escape Ladder Hooked Inside Front Well Wall
    for (const lx of [-0.15, 0.15]) {
      b.addCylinder('metal', '#6e7782', 0.012, 0.012, wellH - 0.12, 10, lx, wellH * 0.5, 0.24);
    }
    for (let rg = 0; rg < 4; rg++) {
      b.addCylinder('metal', '#848e9a', 0.011, 0.011, 0.31, 10, 0, 0.24 + rg * 0.24, 0.24, 0, 0, Math.PI * 0.5);
    }

    sockets.push(
      makeSocket('well_foundation_plug', 'foundation_slab_anchor', 'plug', 'Foundation Egress Well Anchor Flange', 'ASTM C33 Slab & J-Bolt Grid', [0, 0.5, -0.43], [0, 0, -1], 'const_house_kit_v1'),
      makeSocket('well_window_plug', 'window_rough_opening', 'plug', 'IRC Basement Egress Window Buck', '48"×48" Flanged Window Sill', [0, winY, -0.38], [0, 0, -1], 'const_window_unit_v1'),
    );
  }

  b.flush(body, mats, dGeo, 'crawlspace_sump');

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'sump_inspect',
      role: 'interact_point',
      label: 'Inspect Sump Pump, French Drain & Foundation System',
      position: [0, 0.65, 0.78],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

// ============================================================================
// 9. MAIN ASSET: Architectural Finish Millwork, Crown Molding & Wainscoting
//    (`const_trim_millwork_pack_v1`)
// ============================================================================
export function buildTrimMillworkPackAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_trim_millwork_pack_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  if (kind === 0) {
    // Architectural Corner Millwork Showcase: Extruded Ogee Crown Molding, Fluted Casing w/ Rosette & Plinth, 5-1/4" Baseboard
    const wallW = 1.38;
    const wallH = 1.78;
    // Hardwood oak floor strip + painted interior drywall backdrop with cased doorway corner cutout
    b.addBox('wood', '#b8834d', wallW + 0.08, 0.036, 0.38, 0, 0.018, 0.11);
    const wallShape = makeRectApertureShape(wallW, wallH, [{ cx: 0.32, cy: -0.22, w: 0.56, h: 1.34 }]);
    b.addExtrude('matte', '#cdd6e0', wallShape, 0.095, 0, 0.036 + wallH * 0.5, -0.02);

    // True Extruded Ogee 5-1/2" Crown Molding running full width along ceiling line!
    const crownProfile = makeOgeeCrownProfileShape(0.11, 0.125, 0.02);
    b.addExtrude('matte', '#f8fafc', crownProfile, wallW + 0.04, 0, 0.036 + wallH, 0.028, 0, Math.PI * 0.5, 0);
    // Ceiling soffit cap lip above crown molding
    b.addBox('matte', '#eef2f6', wallW + 0.08, 0.03, 0.24, 0, 0.036 + wallH + 0.015, 0.04);

    // 5-1/4" Routed Ogee Colonial Baseboard + Quarter-Round Oak Shoe Molding on left wall run
    const baseRunW = 0.68;
    const baseRunX = -wallW * 0.5 + baseRunW * 0.5;
    b.addRoutedCrownMolding('matte', '#f8fafc', baseRunW, 0.14, 0.026, baseRunX, 0.036 + 0.07, 0.040, 0, true);
    b.addCylinder('wood', '#a5723e', 0.011, 0.011, baseRunW, 10, baseRunX, 0.044, 0.054, 0, 0, Math.PI * 0.5);

    // Fluted Door Casing Leg + 45-Deg Chamfered Base Plinth Block + Bullseye Corner Rosette Block + Routed Header Architrave!
    const jambLeftX = 0.01;
    const jambTopY = 1.41;
    b.addChamferBox('matte', '#ffffff', 0.105, 0.19, 0.034, 0.006, jambLeftX, 0.036 + 0.095, 0.042);
    // Vertical fluted door casing + 3 shadow flutes
    b.addBox('matte', '#f8fafc', 0.092, 1.06, 0.024, jambLeftX, 0.036 + 0.19 + 0.53, 0.038);
    for (const fx of [-0.024, 0, 0.024]) {
      b.addBox('matte', '#e2e8f0', 0.01, 0.98, 0.006, jambLeftX + fx, 0.036 + 0.19 + 0.53, 0.052);
    }
    // Chamfered Bullseye corner rosette block with lathe-turned concentric rings!
    b.addChamferBox('matte', '#ffffff', 0.108, 0.108, 0.036, 0.006, jambLeftX, jambTopY, 0.043);
    b.addLathe(
      'matte',
      '#f1f5f9',
      [
        [0.002, 0.012],
        [0.016, 0.004],
        [0.028, 0.012],
        [0.038, 0.003],
        [0.042, 0],
      ],
      20,
      jambLeftX,
      jambTopY,
      0.062,
      Math.PI * 0.5,
      0,
      0,
    );
    // Horizontal fluted header casing + CNC-routed ogee craftsman pediment cap shelf
    b.addBox('matte', '#f8fafc', 0.62, 0.092, 0.024, 0.37, jambTopY, 0.038);
    b.addRoutedCrownMolding('matte', '#ffffff', 0.72, 0.044, 0.058, 0.34, jambTopY + 0.068, 0.050);
  } else if (kind === 1) {
    // 3-Bay CNC-Routed Raised-Panel Formal Wainscoting, Sculpted Ogee Chair Rail & Routed Baseboard Wall Assembly
    const wW = 1.56;
    const wH = 1.38;
    const wainscotH = 0.96;
    b.addBox('wood', '#b5804b', wW + 0.06, 0.034, 0.28, 0, 0.017, 0.08);
    // Upper painted slate-green designer wall above chair rail
    b.addBox('matte', '#586e66', wW, wH, 0.085, 0, 0.034 + wH * 0.5, -0.02);

    // Crisp white wainscoting flat backing + routed ogee baseboard + top rail + 4 vertical stiles + 3 CNC-routed raised panels!
    b.addBox('matte', '#f4f6f9', wW, wainscotH, 0.016, 0, 0.034 + wainscotH * 0.5, 0.03);
    b.addRoutedCrownMolding('matte', '#ffffff', wW, 0.14, 0.028, 0, 0.034 + 0.07, 0.042, 0, true);
    b.addBox('matte', '#ffffff', wW, 0.095, 0.024, 0, 0.034 + wainscotH - 0.048, 0.038);
    for (let s = 0; s < 4; s++) {
      const sx = -wW * 0.5 + 0.05 + s * ((wW - 0.1) / 3);
      b.addBox('matte', '#ffffff', 0.095, wainscotH - 0.23, 0.024, sx, 0.034 + 0.14 + (wainscotH - 0.23) * 0.5, 0.038);
    }
    // 3 CNC-Routed Raised-Panel colonial bays with true CW aperture frames & stepped inner chamfer collars
    const baySpan = (wW - 0.1) / 3;
    for (let p = 0; p < 3; p++) {
      const px = -wW * 0.5 + 0.05 + baySpan * (p + 0.5);
      const py = 0.034 + 0.14 + (wainscotH - 0.23) * 0.5;
      b.addRoutedShakerDoor('matte', '#ffffff', '#e6ecf2', baySpan - 0.10, wainscotH - 0.25, 0.028, 0.046, px, py, 0.043, 0, 0, 0, true);
    }

    // Sculpted overhanging routed ogee chair-rail cap molding
    b.addRoutedCrownMolding('matte', '#ffffff', wW + 0.03, 0.054, 0.060, 0, 0.034 + wainscotH + 0.026, 0.050);
  } else {
    // Craftsman Coffered Ceiling Box-Beam Cross Intersection & Classical Turned Ceiling Medallion (`kind = 2`)
    const span = 1.48;
    // Display pedestal stand holding coffered ceiling module tilted slightly or flat architectural slab
    b.addBox('matte', '#e8edf3', span, 0.045, span, 0, 0.24, 0);
    // Intersecting Coffered Ceiling Box Beams (+X and +Z) below ceiling plane (inverted on display plinth so relief faces UP/clear!)
    // Better yet: orient upright as an architectural ceiling-beam & medallion showcase wall/pedestal or horizontal coffer deck with deep upward/downward beams!
    // Let's build an authentic 4-quadrant coffered ceiling module supported at its 4 outer corners by short pilaster capitals so the coffer beams, crown moldings & center brass-hook medallion read unmistakably from any orbit angle!
    const deckY = 0.42;
    for (const cx of [-span * 0.45, span * 0.45]) {
      for (const cz of [-span * 0.45, span * 0.45]) {
        b.addBox('matte', '#f1f5f9', 0.13, deckY, 0.13, cx, deckY * 0.5, cz);
        b.addBox('matte', '#ffffff', 0.17, 0.04, 0.17, cx, 0.02, cz);
      }
    }
    // Ceiling structural deck + 4 recessed warm-oak beadboard coffer bays
    b.addBox('matte', '#f8fafc', span, 0.048, span, 0, deckY + 0.16, 0);
    for (const qx of [-0.36, 0.36]) {
      for (const qz of [-0.36, 0.36]) {
        b.addBox('wood', '#c48f58', 0.52, 0.016, 0.52, qx, deckY + 0.132, qz);
      }
    }
    // Intersecting Box Beams + Perimeter Beams + Stepped Coffer Crown Moldings
    b.addBox('matte', '#ffffff', span, 0.15, 0.16, 0, deckY + 0.065, 0);
    b.addBox('matte', '#ffffff', 0.16, 0.15, span, 0, deckY + 0.065, 0);
    b.addBox('matte', '#f4f6f9', span, 0.15, 0.09, 0, deckY + 0.065, -span * 0.5 + 0.045);
    b.addBox('matte', '#f4f6f9', span, 0.15, 0.09, 0, deckY + 0.065, span * 0.5 - 0.045);
    b.addBox('matte', '#f4f6f9', 0.09, 0.15, span, -span * 0.5 + 0.045, deckY + 0.065, 0);
    b.addBox('matte', '#f4f6f9', 0.09, 0.15, span, span * 0.5 - 0.045, deckY + 0.065, 0);

    // Classical Lathe-Turned Ceiling Luminaire Medallion + Brushed-Brass Chandelier Canopy Ring at Center!
    b.addLathe(
      'matte',
      '#ffffff',
      [
        [0.03, 0],
        [0.09, 0.025],
        [0.14, 0.01],
        [0.19, 0.03],
        [0.24, 0.008],
        [0.26, 0],
      ],
      28,
      0,
      deckY + 0.184,
      0,
    );
    b.addCylinder('metal', '#c89b3c', 0.045, 0.055, 0.045, 18, 0, deckY + 0.21, 0);
    b.addTorus('metal', '#d4a84f', 0.026, 0.007, 10, 18, 0, deckY + 0.245, 0);
  }

  b.flush(body, mats, dGeo, 'trim_millwork_pack');

  const sockets: PartSocket[] = [
    makeSocket(
      'millwork_wall_plug',
      'wall_framing_plate',
      'plug',
      'Interior Drywall & Trim Nailing Backing',
      'IRC 2x4 @ 16" OC Stud Plate',
      [0, 0, -0.04],
      [0, 0, -1],
      'const_house_kit_v1',
    ),
    makeSocket(
      'millwork_door_flange',
      'door_rough_opening',
      'flange',
      'Cased Doorway Architrave & Plinth Trim',
      '36"×80" Pre-Hung Jamb Rough-In',
      [0.28, 0.72, 0.02],
      [0, 0, 1],
      'const_entry_door_v1',
    ),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'millwork_inspect',
      role: 'interact_point',
      label: 'Inspect Crown Molding, Baseboard & Wainscot Profiles',
      position: [0, 0.78, 0.65],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}

// ============================================================================
// 10. MAIN ASSET: Roof Chimney Stack, Cricket Flashing & Spark Arrestor Cap
//     (`const_chimney_chase_cap_v1`)
// ============================================================================
export function buildChimneyChaseCapAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_chimney_chase_cap_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  // Sloped 6:12 Roof Penetration Base Deck (1.26m x 1.18m)
  const deckW = 1.24;
  const deckD = 1.16;
  const slopeAng = 0.34;
  b.addBox('wood', '#c69961', deckW - 0.08, 0.05, deckD - 0.08, 0, 0.025, 0);
  b.addBox('wood', '#d3a76f', deckW, 0.026, deckD, 0, 0.22, 0, slopeAng, 0, 0);
  b.addBox('masonry', '#39404a', deckW + 0.02, 0.022, deckD + 0.02, 0, 0.244, 0, slopeAng, 0, 0);

  if (kind === 0) {
    // Running-Bond Red Brick Chimney Stack + Sheet-Metal Rain Cricket Saddle + Copper Step Flashing + Terracotta Flue + Spark Cap!
    const chimW = 0.68;
    const chimD = 0.52;
    const chimH = 1.18;
    const chimCenterY = 0.16 + chimH * 0.5;

    // Mortar core shaft
    b.addBox('masonry', '#b5b9bf', chimW - 0.02, chimH, chimD - 0.02, 0, chimCenterY, 0.04);
    // Individual running-bond red clay brick courses wrapping all 4 faces!
    const courses = 15;
    const cH = chimH / courses;
    const brickPalette = ['#9e4332', '#893829', '#ad4c39', '#7f3326'];
    for (let r = 0; r < courses; r++) {
      const cy = 0.16 + cH * (r + 0.5);
      const colA = brickPalette[r % brickPalette.length];
      const colB = brickPalette[(r + 2) % brickPalette.length];
      const off = (r % 2) * 0.055;
      // Front & back brick wythes
      for (const bz of [-chimD * 0.5 + 0.04, chimD * 0.5 + 0.04]) {
        for (let i = 0; i < 3; i++) {
          const bx = -chimW * 0.5 + 0.11 + i * 0.22 + (i === 1 ? off * 0.4 : 0);
          b.addBox('masonry', i % 2 === 0 ? colA : colB, 0.205, cH - 0.01, 0.032, bx, cy, bz);
        }
      }
      // Left & right brick wythes
      for (const bx of [-chimW * 0.5, chimW * 0.5]) {
        for (let j = 0; j < 2; j++) {
          const bz = -0.13 + j * 0.26 + 0.04;
          b.addBox('masonry', j % 2 === 0 ? colB : colA, 0.032, cH - 0.01, 0.24, bx, cy, bz);
        }
      }
    }

    // Copper step & counter-flashing apron + upslope sheet-metal triangular cricket saddle behind chimney!
    b.addBox('metal', '#b8734b', chimW + 0.09, 0.13, chimD + 0.09, 0, 0.28, 0.04, slopeAng, 0, 0);
    b.addCone('metal', '#a86742', 0.34, 0.26, 4, 0, 0.36, -0.32, 0.2, Math.PI * 0.25, 0);

    // Overhanging Sloped Precast Concrete Chimney Crown Wash
    const crownY = 0.16 + chimH + 0.038;
    b.addBevelBox('masonry', '#c6cbd1', chimW + 0.12, 0.076, chimD + 0.12, 0.012, 0, crownY, 0.04);

    // True Hollow Terracotta Clay Flue Liner Tile projecting above concrete crown!
    const flueOuter = makeRectApertureShape(0.32, 0.24, [{ cx: 0, cy: 0, w: 0.25, h: 0.17 }]);
    b.addExtrude('masonry', '#c4633e', flueOuter, 0.18, 0, crownY + 0.11, 0.04, -Math.PI * 0.5, 0, 0);

    // Stainless Steel Spark-Arrestor Cage + Overhanging Hipped Rain Hood Cap
    for (const cx of [-0.15, 0.15]) {
      for (const cz of [-0.1, 0.18]) {
        b.addCylinder('metal', '#cfd7e0', 0.008, 0.008, 0.2, 8, cx, crownY + 0.25, cz);
      }
    }
    // Expanded-metal mesh screen bands
    for (let m = 0; m < 4; m++) {
      const meshRing = makeRectApertureShape(0.33, 0.25, [{ cx: 0, cy: 0, w: 0.31, h: 0.23 }]);
      b.addExtrude('metal', '#96a0ac', meshRing, 0.012, 0, crownY + 0.18 + m * 0.045, 0.04, -Math.PI * 0.5, 0, 0);
    }
    b.addBox('metal', '#dce3ec', 0.48, 0.022, 0.38, 0, crownY + 0.35, 0.04);
    b.addCone('metal', '#e2e8f0', 0.31, 0.09, 4, 0, crownY + 0.4, 0.04, 0, Math.PI * 0.25, 0);
  } else if (kind === 1) {
    // Double-Wall Class-A Mirrored Stainless Insulated Metal Flue Pipe, EPDM Roof Boot, Guy Legs & Rain Cap
    // Galvanized pitched roof jack flashing plate + conical storm boot + storm collar
    b.addBox('metal', '#b9c2cc', 0.64, 0.016, 0.64, 0, 0.255, 0, slopeAng, 0, 0);
    b.addCylinder('matte', '#20252d', 0.125, 0.19, 0.22, 20, 0, 0.33, 0);
    b.addCylinder('metal', '#cfd7e0', 0.112, 0.155, 0.075, 20, 0, 0.45, 0);

    // True Double-Wall Hollow Class-A Stainless Chimney Stack + Twist-Lock Joint Bands
    const pipeH = 1.08;
    const pipeSleeve = makeHollowCylinderShape(0.105, 0.076);
    b.addExtrude('metal', '#e2e8f0', pipeSleeve, pipeH, 0, 0.36 + pipeH * 0.5, 0, -Math.PI * 0.5, 0, 0);
    for (const jy of [0.68, 1.08]) {
      b.addTorus('metal', '#bfc8d2', 0.108, 0.009, 8, 22, 0, jy, 0, Math.PI * 0.5, 0, 0);
    }

    // Telescoping Roof Stabilizer Guy-Bracket Band & Dual Angled Brace Struts bolted to roof!
    b.addTorus('metal', '#9aa4b0', 0.11, 0.012, 8, 22, 0, 0.96, 0, Math.PI * 0.5, 0, 0);
    for (const side of [-1, 1]) {
      b.addTube(
        'metal',
        '#c2cbd4',
        [
          [side * 0.11, 0.96, 0],
          [side * 0.44, 0.34, -0.26],
        ],
        0.011,
        8,
        8,
      );
      b.addBox('metal', '#9aa4b0', 0.07, 0.02, 0.07, side * 0.44, 0.33, -0.26, slopeAng, 0, 0);
    }

    // Round Wind-Band Stainless Rain & Spark Termination Cap
    const topY = 0.36 + pipeH;
    b.addCylinder('metal', '#cfd7e0', 0.165, 0.165, 0.095, 22, 0, topY + 0.05, 0);
    b.addCone('metal', '#e8eef5', 0.19, 0.08, 22, 0, topY + 0.13, 0);
  } else {
    // Framed Sided Chimney Chase + Cross-Broken Stainless Chase Pan + Matte-Black Architectural Termination Shroud (`kind = 2`)
    const chaseW = 0.76;
    const chaseD = 0.62;
    const chaseH = 1.04;
    const cy = 0.18 + chaseH * 0.5;
    b.addBox('matte', '#dfe5ec', chaseW, chaseH, chaseD, 0, cy, 0.02);
    // Lap siding courses & crisp white 5/4 corner trim boards on chase
    for (let c = 0; c < 6; c++) {
      const ly = 0.28 + c * 0.155;
      b.addBox('matte', '#cfd7e2', chaseW + 0.02, 0.14, chaseD + 0.02, 0, ly, 0.02);
    }
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        b.addBox('matte', '#f8fafc', 0.068, chaseH + 0.02, 0.068, cx * (chaseW * 0.5 - 0.02), cy, 0.02 + cz * (chaseD * 0.5 - 0.02));
      }
    }
    // Galvanized roof saddle flashing skirt
    b.addBox('metal', '#c4cdd6', chaseW + 0.1, 0.12, chaseD + 0.1, 0, 0.26, 0.02, slopeAng, 0, 0);
    // Stainless steel overhanging chase cover pan with drip hem
    const panY = 0.18 + chaseH + 0.02;
    b.addBox('metal', '#dce3ec', chaseW + 0.09, 0.036, chaseD + 0.09, 0, panY, 0.02);

    // Powder-Coated Matte-Black Architectural Arched Chimney Termination Shroud!
    const shroudShape = makeRectApertureShape(0.52, 0.34, [
      { cx: -0.11, cy: -0.02, w: 0.16, h: 0.2 },
      { cx: 0.11, cy: -0.02, w: 0.16, h: 0.2 },
    ]);
    b.addExtrude('metal', '#1f242c', shroudShape, 0.42, 0, panY + 0.19, 0.02);
    b.addCylinder('metal', '#262c36', 0.22, 0.27, 0.11, 4, 0, panY + 0.41, 0.02, 0, Math.PI * 0.25, 0);
  }

  b.flush(body, mats, dGeo, 'chimney_chase_cap');

  const sockets: PartSocket[] = [
    makeSocket(
      'chimney_roof_plug',
      'roof_shingle_deck',
      'plug',
      'Flashed Roof Penetration & Cricket Saddle',
      '6:12 Pitch Roofing Deck',
      [0, 0.06, 0],
      [0, -1, 0],
      'const_house_kit_v1',
    ),
    makeSocket(
      'chimney_hearth_flange',
      'foundation_slab_anchor',
      'flange',
      'Lower Masonry Flue Hearth Stack Connection',
      'ASTM C33 Slab & J-Bolt Grid',
      [0, 0, 0],
      [0, -1, 0],
      'const_house_fireplace_v1',
    ),
  ];

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'chimney_cap_inspect',
      role: 'interact_point',
      label: 'Inspect Chimney Flashing, Cricket & Spark Arrestor Cap',
      position: [0, 0.78, 0.92],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];

  return finalizeConstructionAsset(root, body, mats, dGeo, sockets, vrmAnchors);
}
