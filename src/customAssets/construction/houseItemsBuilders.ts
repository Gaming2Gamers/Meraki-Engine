import * as THREE from 'three';
import { getDefaultKinematicConstraint } from '../../config/vrmKinematics';
import { GeneratedAssetHandle } from '../../families/types';
import { PartSocket, ProceduralRecipe, VrmAnchor, VrmAnchorRole, VrmHumanoidBoneName } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  ConstructionBatcher,
  createConstructionMaterials,
  finalizeConstructionAsset,
  makeSocket,
} from './constructionCommon';

function makeVrmAnchor(
  role: VrmAnchorRole,
  vrmBone: VrmHumanoidBoneName,
  label: string,
  position: [number, number, number],
  rotationEuler: [number, number, number] = [0, 0, 0],
): VrmAnchor {
  return {
    id: role,
    role,
    vrmBone,
    label,
    position,
    rotationEuler,
    kinematicConstraint: getDefaultKinematicConstraint(role),
  };
}

/**
 * Planar rectangle (`CCW` outer in `x_2d = +X, y_2d = -Z`) with one or two `CW` rectangular interior holes.
 * Extrude with `rx = -Math.PI * 0.5` (`det = +1`) for true undermount sink cutouts, recessed wall niches,
 * or firepit bowls with real wall/rim thickness.
 */
function makePlanarCutoutSlabShape(
  outerW: number,
  outerD: number,
  holes: Array<{ cx: number; cz: number; w: number; d: number; r?: number }>,
): THREE.Shape {
  const hw = outerW * 0.5;
  const hd = outerD * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  for (const h of holes) {
    const x0 = h.cx - h.w * 0.5;
    const x1 = h.cx + h.w * 0.5;
    // Note: in `(x_2d = +X, y_2d = -Z)` rotated by `rx = -PI/2`, `y_2d = -cz`
    const y0 = -h.cz - h.d * 0.5;
    const y1 = -h.cz + h.d * 0.5;
    const hole = new THREE.Path();
    // CW winding for interior aperture
    hole.moveTo(x0, y0);
    hole.lineTo(x0, y1);
    hole.lineTo(x1, y1);
    hole.lineTo(x1, y0);
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

/**
 * Vertical front panel (`CCW` outer in XY) with a `CW` rectangular or circular aperture
 * for true oven viewing windows, recessed wall shampoo niches, and front-load laundry portholes.
 */
function makeFrontAperturePanelShape(
  outerW: number,
  outerH: number,
  holeSpec:
    | { kind: 'rect'; cx: number; cy: number; w: number; h: number }
    | { kind: 'circle'; cx: number; cy: number; radius: number; segs?: number },
): THREE.Shape {
  const hw = outerW * 0.5;
  const hh = outerH * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const hole = new THREE.Path();
  if (holeSpec.kind === 'rect') {
    const x0 = holeSpec.cx - holeSpec.w * 0.5;
    const x1 = holeSpec.cx + holeSpec.w * 0.5;
    const y0 = holeSpec.cy - holeSpec.h * 0.5;
    const y1 = holeSpec.cy + holeSpec.h * 0.5;
    // CW winding
    hole.moveTo(x0, y0);
    hole.lineTo(x0, y1);
    hole.lineTo(x1, y1);
    hole.lineTo(x1, y0);
    hole.closePath();
  } else {
    const segs = holeSpec.segs ?? 28;
    for (let i = 0; i < segs; i++) {
      // CW angle progression (decreasing theta)
      const th = -((i / segs) * Math.PI * 2);
      const px = holeSpec.cx + Math.cos(th) * holeSpec.radius;
      const py = holeSpec.cy + Math.sin(th) * holeSpec.radius;
      if (i === 0) hole.moveTo(px, py);
      else hole.lineTo(px, py);
    }
    hole.closePath();
  }
  shape.holes.push(hole);
  return shape;
}

/**
 * Rounded-stadium / capsule planar contour (`CCW`) with optional `CW` inner stadium cutout
 * for double-walled freestanding acrylic soaking tubs and circular stone firepit rings.
 */
function makeStadiumRingShape(
  outerW: number,
  outerD: number,
  wallThickM: number,
  segsPerArc = 16,
): THREE.Shape {
  const buildContour = (w: number, d: number, cw: boolean): THREE.Vector2[] => {
    const r = Math.min(w, d) * 0.5;
    const straightHalfX = Math.max(0, w * 0.5 - r);
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= segsPerArc; i++) {
      const a = -Math.PI * 0.5 + (i / segsPerArc) * Math.PI;
      pts.push(new THREE.Vector2(straightHalfX + Math.cos(a) * r, Math.sin(a) * r));
    }
    for (let i = 0; i <= segsPerArc; i++) {
      const a = Math.PI * 0.5 + (i / segsPerArc) * Math.PI;
      pts.push(new THREE.Vector2(-straightHalfX + Math.cos(a) * r, Math.sin(a) * r));
    }
    if (cw) pts.reverse();
    return pts;
  };

  const outerPts = buildContour(outerW, outerD, false);
  const shape = new THREE.Shape(outerPts);
  const innerW = outerW - wallThickM * 2;
  const innerD = outerD - wallThickM * 2;
  if (innerW > 0.08 && innerD > 0.08) {
    const hole = new THREE.Path(buildContour(innerW, innerD, true));
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

function applyOptionalSkuScale(
  recipe: ProceduralRecipe,
  body: THREE.Group,
  anchors: VrmAnchor[],
  sockets: PartSocket[],
  clampSeatY = false,
): void {
  const rawSx = Number(recipe.geometryParams.skuScaleX ?? 1);
  const rawSy = Number(recipe.geometryParams.skuScaleY ?? 1);
  const rawSz = Number(recipe.geometryParams.skuScaleZ ?? 1);
  const sx = Number.isFinite(rawSx) ? THREE.MathUtils.clamp(rawSx, 0.72, 1.48) : 1;
  const sy = Number.isFinite(rawSy)
    ? THREE.MathUtils.clamp(rawSy, clampSeatY ? 0.95 : 0.72, clampSeatY ? 1.12 : 1.48)
    : 1;
  const sz = Number.isFinite(rawSz) ? THREE.MathUtils.clamp(rawSz, 0.72, 1.48) : 1;
  if (Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4 && Math.abs(sz - 1) < 1e-4) {
    return;
  }
  body.scale.set(sx, sy, sz);
  for (const a of anchors) {
    a.position = [a.position[0] * sx, a.position[1] * sy, a.position[2] * sz];
  }
  for (const s of sockets) {
    s.position = [s.position[0] * sx, s.position[1] * sy, s.position[2] * sz];
  }
}

/**
 * 1. `const_house_appliance_suite_v1` — Chef Kitchen Wet-Wall, Waterfall Prep Island & Butler's Pantry/Laundry Suite
 * - kind = 0: Chef Kitchen Wet-Wall & Calacatta Waterfall Island Suite (36" French-Door Smart Fridge + 30" Convection Range w/ Oven Aperture + 600-CFM Canopy Hood + Navy Shaker Island)
 * - kind = 1: 72" Calacatta Waterfall Quartz Kitchen Island w/ Undermount Stainless Prep Sink, Pull-Down Gooseneck Faucet & Counter Stools
 * - kind = 2: Walk-In Butler's Pantry & Stacked Steam Laundry Tower w/ True Circular Porthole Apertures & Oak Shelving
 */
export function buildHouseApplianceSuiteAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 7901;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_appliance_suite_v1';
  const body = new THREE.Group();
  const baseGroup = new THREE.Group();
  baseGroup.name = 'appliance_cabinetry_stone_tier';
  const upperGroup = new THREE.Group();
  upperGroup.name = 'appliance_hardware_metal_tier';
  body.add(baseGroup, upperGroup);
  root.add(body);

  // Partition PBR buckets cleanly across the 2 construction tiers (<= 6 draw calls total!)
  const bBase = new ConstructionBatcher('roundover'); // uses 'matte', 'wood', 'masonry'
  const bTop = new ConstructionBatcher('roundover'); // uses 'metal', 'glass', 'emissive'

  const navyHex = recipe.materialParams.baseColor || '#26384f';
  const brassHex = recipe.materialParams.accentColor || '#c9a15b';
  const quartzHex = '#f2efe9';
  const stainlessHex = '#cfd6de';
  const darkMetalHex = '#222831';
  const oakHex = '#b98956';

  const sockets: PartSocket[] = [];
  const vrmAnchors: VrmAnchor[] = [];

  if (kind === 0) {
    // --- Rear Wet-Wall: 36" French-Door Refrigerator (left, x = -0.58) + 30" Convection Range & Canopy Hood (right, x = +0.44) ---
    const rearZ = -0.58;
    // Fridge cabinet carcass & recessed ice/water dispenser cavity
    bBase.addBevelBox('matte', '#2a303a', 0.90, 1.78, 0.74, 0.014, -0.56, 0.89, rearZ);
    // Twin French upper doors + lower freezer drawer in 45-deg chamfered brushed stainless
    bTop.addChamferBox('metal', stainlessHex, 0.435, 1.06, 0.048, 0.008, -0.782, 1.23, rearZ + 0.39);
    bTop.addChamferBox('metal', stainlessHex, 0.435, 1.06, 0.048, 0.008, -0.338, 1.23, rearZ + 0.39);
    bTop.addChamferBox('metal', stainlessHex, 0.88, 0.62, 0.052, 0.008, -0.56, 0.35, rearZ + 0.39);
    // Dispenser alcove + glowing ice/water touch bar + rear braided stainless water supply hookup
    bBase.addBox('matte', '#151922', 0.19, 0.27, 0.036, -0.78, 1.18, rearZ + 0.402);
    bTop.addBox('emissive', '#cceeff', 0.13, 0.022, 0.012, -0.78, 1.28, rearZ + 0.415);
    bTop.addRoutedHookupLine(
      'metal',
      '#cbd5e1',
      brassHex,
      [
        [-0.72, 0.20, rearZ - 0.35],
        [-0.64, 0.48, rearZ - 0.34],
        [-0.50, 0.82, rearZ - 0.35],
      ],
      0.007,
      14,
    );
    // Vertical pro tubular handles + freezer bar handle
    bTop.addCylinder('metal', brassHex, 0.013, 0.013, 0.72, 12, -0.595, 1.23, rearZ + 0.445);
    bTop.addCylinder('metal', brassHex, 0.013, 0.013, 0.72, 12, -0.525, 1.23, rearZ + 0.445);
    bTop.addCylinder('metal', brassHex, 0.013, 0.013, 0.74, 12, -0.56, 0.56, rearZ + 0.445, 0, 0, Math.PI * 0.5);

    // 30" Slide-In Convection Range (x = +0.38) with TRUE `shape.holes` oven viewing window
    const rx = 0.38;
    bBase.addBox('matte', '#1c212a', 0.76, 0.88, 0.66, rx, 0.44, rearZ);
    // Interior porcelain oven cavity & glowing dual-convection fan bake element visible through door aperture!
    bBase.addBox('matte', '#12161d', 0.62, 0.44, 0.50, rx, 0.43, rearZ + 0.04);
    bTop.addCylinder('metal', '#9aa3ae', 0.075, 0.075, 0.02, 16, rx, 0.44, rearZ - 0.18, Math.PI * 0.5, 0, 0);
    for (const rackY of [0.34, 0.48]) {
      bTop.addBox('metal', '#d4dbe3', 0.58, 0.008, 0.42, rx, rackY, rearZ + 0.06);
    }
    const ovenDoorShape = makeFrontAperturePanelShape(0.74, 0.56, {
      kind: 'rect',
      cx: 0,
      cy: 0.02,
      w: 0.52,
      h: 0.32,
    });
    bTop.addExtrude('metal', stainlessHex, ovenDoorShape, 0.042, rx, 0.45, rearZ + 0.352, 0, 0, 0, 0.005);
    bTop.addBox('glass', '#d8eef8', 0.53, 0.33, 0.012, rx, 0.47, rearZ + 0.352);
    bTop.addCylinder('metal', brassHex, 0.013, 0.013, 0.66, 12, rx, 0.67, rearZ + 0.405, 0, 0, Math.PI * 0.5);
    // Cast-iron 5-burner grates & brass burner caps + front bullnose control knobs
    bTop.addBox('metal', darkMetalHex, 0.75, 0.075, 0.06, rx, 0.86, rearZ + 0.33);
    for (let k = 0; k < 5; k++) {
      const kx = rx - 0.26 + k * 0.13;
      bTop.addCylinder('metal', brassHex, 0.019, 0.019, 0.024, 12, kx, 0.86, rearZ + 0.365, Math.PI * 0.5, 0, 0);
    }
    for (const [bx, bz, br] of [
      [rx - 0.21, rearZ - 0.12, 0.085],
      [rx + 0.21, rearZ - 0.12, 0.085],
      [rx - 0.21, rearZ + 0.14, 0.095],
      [rx + 0.21, rearZ + 0.14, 0.095],
      [rx, rearZ + 0.01, 0.11],
    ] as const) {
      bTop.addCylinder('metal', brassHex, br, br * 1.04, 0.018, 18, bx, 0.90, bz);
      bTop.addBox('metal', darkMetalHex, br * 2.15, 0.014, 0.022, bx, 0.912, bz);
      bTop.addBox('metal', darkMetalHex, 0.022, 0.014, br * 2.15, bx, 0.912, bz);
    }
    // Enameled cast-iron Dutch oven w/ lid & brushed-brass knob resting on front-right grate
    bBase.addCylinder('matte', '#b83b2a', 0.115, 0.102, 0.115, 18, rx + 0.21, 0.976, rearZ + 0.14);
    bBase.addCylinder('matte', '#9e2f20', 0.118, 0.112, 0.022, 18, rx + 0.21, 1.042, rearZ + 0.14);
    bTop.addCylinder('metal', brassHex, 0.018, 0.014, 0.022, 12, rx + 0.21, 1.062, rearZ + 0.14);
    // 18" Flanking Navy Shaker Spice Cabinet (`x = +0.97`) with routed Shaker door, ogee Calacatta quartz top & subway-tile backsplash
    bBase.addBox('wood', navyHex, 0.42, 0.86, 0.64, 0.97, 0.43, rearZ);
    bBase.addRoutedShakerDoor('wood', navyHex, '#1b2a3b', 0.38, 0.70, 0.024, 0.052, 0.97, 0.45, rearZ + 0.332);
    bTop.addCylinder('metal', brassHex, 0.008, 0.008, 0.14, 10, 0.83, 0.66, rearZ + 0.356);
    bBase.addRoutedOgeeSlab('masonry', quartzHex, 0.45, 0.042, 0.67, 0.011, 0.97, 0.881, rearZ);
    // Yellow CSST corrugated gas flex line routed behind convection range
    bTop.addRoutedHookupLine(
      'metal',
      '#eab308',
      brassHex,
      [
        [rx - 0.14, 0.18, rearZ - 0.34],
        [rx + 0.04, 0.38, rearZ - 0.33],
        [rx + 0.18, 0.62, rearZ - 0.34],
      ],
      0.011,
      14,
    );
    bBase.addBox('masonry', '#e6e3dc', 1.24, 0.68, 0.028, 0.58, 1.24, rearZ - 0.32);
    for (let tr = 0; tr < 5; tr++) {
      bBase.addBox('masonry', '#cfcac0', 1.23, 0.008, 0.031, 0.58, 0.98 + tr * 0.125, rearZ - 0.32);
    }
    // 600-CFM Brushed-Stainless Pyramid Canopy Range Hood & Flue Stack (`y = 1.54..2.08m`)
    bTop.addChamferBox('metal', stainlessHex, 0.78, 0.08, 0.52, 0.008, rx, 1.56, rearZ - 0.05);
    bTop.addCylinder('metal', stainlessHex, 0.22, 0.44, 0.24, 4, rx, 1.72, rearZ - 0.06, 0, Math.PI * 0.25, 0);
    bTop.addChamferBox('metal', stainlessHex, 0.28, 0.32, 0.26, 0.006, rx, 1.98, rearZ - 0.16);
    bTop.addBox('emissive', '#fff3d1', 0.56, 0.014, 0.08, rx, 1.518, rearZ + 0.10);

    // --- Foreground Prep Island (`z = +0.44`): Navy Shaker Base + Routed Ogee Calacatta Waterfall Quartz + True Sink Hole ---
    const iz = 0.44;
    const islandW = 1.56;
    const islandD = 0.76;
    const islandCarcassShape = makePlanarCutoutSlabShape(islandW - 0.10, islandD - 0.08, [
      { cx: -0.26, cz: 0, w: 0.584, d: 0.424 },
    ]);
    bBase.addExtrude('wood', navyHex, islandCarcassShape, 0.86, 0.12, 0.43, iz, -Math.PI * 0.5, 0, 0);
    // CNC-Routed Shaker recessed door panels & brass pulls
    for (let p = 0; p < 3; p++) {
      const px = -0.36 + p * 0.48;
      bBase.addRoutedShakerDoor('wood', navyHex, '#1b2a3b', 0.42, 0.66, 0.024, 0.056, px, 0.46, iz - islandD * 0.5 + 0.03);
      bTop.addCylinder('metal', brassHex, 0.009, 0.009, 0.16, 10, px, 0.72, iz - islandD * 0.5 + 0.005, 0, 0, Math.PI * 0.5);
    }
    bBase.addRoutedOgeeSlab('masonry', quartzHex, islandW, 0.044, islandD, 0.012, 0.12, 0.882, iz, 0, [
      { cx: -0.26, cz: 0, w: 0.54, d: 0.38 },
    ]);
    // Mitered chamfered waterfall quartz end slabs
    bBase.addChamferBox('masonry', quartzHex, 0.042, 0.90, islandD, 0.005, 0.12 - islandW * 0.5 + 0.021, 0.45, iz);
    bBase.addChamferBox('masonry', quartzHex, 0.042, 0.90, islandD, 0.005, 0.12 + islandW * 0.5 - 0.021, 0.45, iz);
    // True recessed stainless undermount sink basin walls & floor below `y = 0.86` + under-sink P-trap routing
    const sinkWallShape = makePlanarCutoutSlabShape(0.58, 0.42, [{ cx: 0, cz: 0, w: 0.52, d: 0.36 }]);
    bTop.addExtrude('metal', stainlessHex, sinkWallShape, 0.22, -0.14, 0.75, iz, -Math.PI * 0.5, 0, 0);
    bTop.addBox('metal', '#b8c1cb', 0.56, 0.016, 0.40, -0.14, 0.64, iz);
    bTop.addCylinder('metal', '#646e78', 0.044, 0.044, 0.02, 16, -0.14, 0.652, iz);
    bTop.addRoutedHookupLine(
      'metal',
      stainlessHex,
      brassHex,
      [
        [-0.14, 0.63, iz],
        [-0.14, 0.47, iz + 0.02],
        [-0.14, 0.53, iz - 0.12],
        [-0.14, 0.46, iz - 0.24],
      ],
      0.016,
      16,
    );
    // High-arc pull-down brass gooseneck faucet
    bTop.addTube(
      'metal',
      brassHex,
      [
        [-0.14, 0.90, iz - 0.23],
        [-0.14, 1.16, iz - 0.22],
        [-0.14, 1.24, iz - 0.10],
        [-0.14, 1.12, iz - 0.01],
      ],
      0.015,
      20,
      10,
    );
    // Walnut end-grain butcher-block cutting board & angled oak chef knife block on prep island
    bBase.addBevelBox('wood', '#6e462a', 0.38, 0.028, 0.28, 0.004, 0.46, 0.916, iz + 0.02);
    bBase.addBevelBox('wood', oakHex, 0.11, 0.19, 0.16, 0.005, 0.70, 0.985, iz - 0.16, -0.22, 0, 0);
    for (let kb = -1; kb <= 1; kb++) {
      bTop.addBox('metal', darkMetalHex, 0.016, 0.075, 0.024, 0.70 + kb * 0.026, 1.09, iz - 0.18, -0.22, 0, 0);
    }

    sockets.push(
      makeSocket('app_wet_wall_plug', 'plumbing_wet_wall', 'plug', 'Kitchen Sink & Ice-Line PEX Manifold', 'PEX-A 1/2" Supply & 1-1/2" PVC Drain', [-0.14, 0.52, rearZ - 0.36], [0, 0, -1]),
      makeSocket('app_elec_240v_plug', 'electrical_service_wall', 'plug', '50A Range & 20A GFCI Kitchen Circuits', 'NEMA 14-50R + Dual 20A Small-Appliance Branch', [0.38, 0.35, rearZ - 0.36], [0, 0, -1]),
      makeSocket('app_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Kitchen Island Floor Bearing Footprint', 'Advantech 3/4" Subfloor Anchor', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('interact_point', 'hips', 'Chef Prep Island & Undermount Sink Station', [-0.14, 0.0, iz + 0.64], [0, Math.PI, 0]),
      makeVrmAnchor('look_target', 'head', 'Waterfall Island Prep Counter & Range', [0.08, 0.96, 0.0]),
    );
  } else if (kind === 1) {
    // --- 72" (1.83m) Calacatta Waterfall Quartz Kitchen Island w/ Undermount Prep Sink, Induction Zone & 2 Oak Bar Stools ---
    const iw = 1.84;
    const id = 0.92;
    const island72CarcassShape = makePlanarCutoutSlabShape(iw - 0.12, id - 0.24, [
      { cx: -0.44, cz: 0.04, w: 0.624, d: 0.444 },
    ]);
    bBase.addExtrude('wood', navyHex, island72CarcassShape, 0.86, 0, 0.43, -0.10, -Math.PI * 0.5, 0, 0);
    for (let c = 0; c < 3; c++) {
      const cx = -0.54 + c * 0.54;
      bBase.addRoutedShakerDoor('wood', navyHex, '#182637', 0.48, 0.34, 0.024, 0.052, cx, 0.65, -0.45);
      bBase.addRoutedShakerDoor('wood', navyHex, '#182637', 0.48, 0.34, 0.024, 0.052, cx, 0.26, -0.45);
      bTop.addCylinder('metal', brassHex, 0.009, 0.009, 0.18, 10, cx, 0.75, -0.475, 0, 0, Math.PI * 0.5);
      bTop.addCylinder('metal', brassHex, 0.009, 0.009, 0.18, 10, cx, 0.36, -0.475, 0, 0, Math.PI * 0.5);
    }
    bBase.addRoutedOgeeSlab('masonry', quartzHex, iw, 0.048, id, 0.014, 0, 0.884, 0, 0, [
      { cx: -0.44, cz: -0.06, w: 0.58, d: 0.40 },
    ]);
    bBase.addChamferBox('masonry', quartzHex, 0.046, 0.905, id, 0.006, -iw * 0.5 + 0.023, 0.452, 0);
    bBase.addChamferBox('masonry', quartzHex, 0.046, 0.905, id, 0.006, iw * 0.5 - 0.023, 0.452, 0);

    // True stainless undermount sink basin + under-sink brass P-trap routing + culinary spring faucet + soap dispenser
    const sinkShape = makePlanarCutoutSlabShape(0.62, 0.44, [{ cx: 0, cz: 0, w: 0.56, d: 0.38 }]);
    bTop.addExtrude('metal', stainlessHex, sinkShape, 0.23, -0.44, 0.75, -0.06, -Math.PI * 0.5, 0, 0);
    bTop.addBox('metal', '#b6c0ca', 0.60, 0.016, 0.42, -0.44, 0.635, -0.06);
    bTop.addCylinder('metal', '#5d6772', 0.046, 0.046, 0.02, 16, -0.44, 0.648, -0.06);
    bTop.addRoutedHookupLine(
      'metal',
      brassHex,
      brassHex,
      [
        [-0.44, 0.625, -0.06],
        [-0.44, 0.46, -0.05],
        [-0.44, 0.52, -0.18],
        [-0.44, 0.20, -0.22],
      ],
      0.017,
      16,
    );
    bTop.addTube(
      'metal',
      brassHex,
      [
        [-0.44, 0.905, -0.31],
        [-0.44, 1.22, -0.30],
        [-0.44, 1.31, -0.15],
        [-0.44, 1.15, -0.04],
      ],
      0.016,
      22,
      10,
    );
    bTop.addCylinder('metal', brassHex, 0.02, 0.024, 0.09, 12, -0.22, 0.945, -0.31);

    // Flush 4-zone ceramic-glass induction cooktop (`x = +0.42`), glowing induction rings, copper kettle & oak fruit bowl
    bTop.addBox('glass', '#151920', 0.68, 0.012, 0.48, 0.42, 0.912, -0.06);
    bTop.addBox('emissive', '#ff6b3d', 0.16, 0.008, 0.018, 0.42, 0.915, 0.14);
    for (const [zx, zz, zr] of [
      [0.25, -0.15, 0.078],
      [0.58, -0.15, 0.088],
      [0.25, 0.03, 0.088],
      [0.58, 0.03, 0.072],
    ] as const) {
      bTop.addTorus('emissive', '#fb923c', zr, 0.003, 8, 22, zx, 0.919, zz, Math.PI * 0.5, 0, 0);
    }
    bTop.addCylinder('metal', '#c87d4b', 0.062, 0.084, 0.13, 18, 0.58, 0.982, -0.15);
    bTop.addTorus('metal', darkMetalHex, 0.058, 0.009, 8, 16, 0.58, 1.07, -0.15);
    bBase.addBevelBox('matte', '#e8e2d5', 0.18, 0.022, 0.24, 0.005, -0.08, 0.917, -0.18);
    bBase.addLathe(
      'wood',
      oakHex,
      [
        [0.001, 0],
        [0.08, 0.006],
        [0.14, 0.055],
        [0.15, 0.085],
        [0.135, 0.085],
        [0.07, 0.018],
        [0.001, 0.016],
      ],
      20,
      0.02,
      0.906,
      0.16,
    );

    // Twin Upholstered Saddle Counter Stools tucked under the `+Z` breakfast overhang
    for (const sx of [-0.46, 0.46]) {
      bBase.addBevelBox('matte', '#d9d2c5', 0.40, 0.075, 0.34, 0.018, sx, 0.63, 0.46);
      for (const [lx, lz] of [
        [-0.16, -0.13],
        [0.16, -0.13],
        [-0.16, 0.13],
        [0.16, 0.13],
      ] as const) {
        bBase.addCylinder('wood', oakHex, 0.02, 0.015, 0.60, 10, sx + lx, 0.30, 0.46 + lz);
      }
      bTop.addBox('metal', brassHex, 0.30, 0.016, 0.016, sx, 0.22, 0.59);
    }

    sockets.push(
      makeSocket('island_wet_plug', 'plumbing_wet_wall', 'plug', 'Island Floor Sink & Dishwasher Loop Vent', 'PEX-A 1/2" + 2" Island Loop DWV', [-0.44, 0.05, -0.06], [0, -1, 0]),
      makeSocket('island_subfloor_plug', 'subfloor_joist_bay', 'plug', '72" Waterfall Island Subfloor Footprint', 'Advantech 3/4" Subfloor Anchor', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('interact_point', 'hips', 'Waterfall Kitchen Island Prep & Induction Zone', [0, 0.0, -0.78]),
      makeVrmAnchor('look_target', 'head', 'Calacatta Waterfall Quartz Countertop', [0, 0.94, 0]),
    );
  } else {
    // --- kind = 2: Walk-In Butler's Pantry & Stacked Steam Laundry Tower w/ True Circular Porthole Apertures ---
    // Left (`x = -0.52`): Full-height Stacked Front-Load Washer & Steam Dryer Tower (`w = 0.72, h = 1.94, d = 0.74`)
    const lx = -0.52;
    bBase.addBox('matte', '#eceff3', 0.72, 1.92, 0.68, lx, 0.96, -0.02);
    bTop.addBox('metal', stainlessHex, 0.725, 0.032, 0.70, lx, 0.96, -0.01); // center stacking collar
    for (const [cy, drumHex] of [
      [0.48, '#a8b3bf'],
      [1.44, '#b5bfca'],
    ] as const) {
      // Interior perforated stainless wash/dry drum + 3 tumbling lifter baffles behind true circular porthole hole!
      bTop.addCylinder('metal', drumHex, 0.23, 0.23, 0.46, 22, lx, cy - 0.03, -0.02, Math.PI * 0.5, 0, 0);
      for (let bf = 0; bf < 3; bf++) {
        const ba = (bf / 3) * Math.PI * 2 + 0.4;
        bTop.addBox(
          'metal',
          stainlessHex,
          0.032,
          0.038,
          0.38,
          lx + Math.cos(ba) * 0.195,
          cy - 0.03 + Math.sin(ba) * 0.195,
          -0.01,
          0,
          0,
          ba,
        );
      }
      const frontPanel = makeFrontAperturePanelShape(0.70, 0.90, {
        kind: 'circle',
        cx: 0,
        cy: -0.03,
        radius: 0.20,
        segs: 28,
      });
      bBase.addExtrude('matte', '#f4f6f9', frontPanel, 0.036, lx, cy, 0.338, 0, 0, 0, 0.004);
      // Chrome porthole bezel ring + convex tempered glass bowl + digital cycle dial
      bTop.addTorus('metal', stainlessHex, 0.21, 0.022, 12, 28, lx, cy - 0.03, 0.362);
      bTop.addCylinder('glass', '#d8eef8', 0.19, 0.14, 0.06, 24, lx, cy - 0.03, 0.34, Math.PI * 0.5, 0, 0);
      bTop.addCylinder('metal', brassHex, 0.026, 0.026, 0.022, 16, lx, cy + 0.34, 0.364, Math.PI * 0.5, 0, 0);
      bTop.addBox('emissive', '#38bdf8', 0.15, 0.028, 0.01, lx + 0.17, cy + 0.34, 0.364);
    }

    // Right (`x = +0.36`): Routed Shaker Laundry Folding Counter, Ogee Quartz Top, Undermount Utility Sink & White-Oak Butler's Pantry Shelving
    const px = 0.36;
    const foldCarcassShape = makePlanarCutoutSlabShape(0.98, 0.64, [
      { cx: -0.20, cz: 0, w: 0.464, d: 0.404 },
    ]);
    bBase.addExtrude('wood', navyHex, foldCarcassShape, 0.86, px, 0.43, -0.04, -Math.PI * 0.5, 0, 0);
    bBase.addRoutedShakerDoor('wood', navyHex, '#182637', 0.44, 0.68, 0.024, 0.054, px + 0.24, 0.45, 0.292);
    bTop.addCylinder('metal', brassHex, 0.008, 0.008, 0.16, 10, px + 0.07, 0.66, 0.316);
    bBase.addRoutedOgeeSlab('masonry', quartzHex, 1.02, 0.042, 0.68, 0.012, px, 0.881, -0.04, 0, [
      { cx: -0.20, cz: 0, w: 0.42, d: 0.36 },
    ]);
    const utilSink = makePlanarCutoutSlabShape(0.46, 0.40, [{ cx: 0, cz: 0, w: 0.40, d: 0.34 }]);
    bTop.addExtrude('metal', stainlessHex, utilSink, 0.26, px - 0.20, 0.74, -0.04, -Math.PI * 0.5, 0, 0);
    bTop.addBox('metal', '#b6c0ca', 0.44, 0.016, 0.38, px - 0.20, 0.61, -0.04);
    // Compact rear 4" rigid aluminum steam-dryer exhaust duct & hot/cold braided washer hoses
    bTop.addRoutedHookupLine(
      'metal',
      '#cbd5e1',
      brassHex,
      [
        [lx - 0.14, 1.18, -0.35],
        [lx - 0.10, 1.48, -0.34],
        [lx - 0.04, 1.78, -0.35],
      ],
      0.044,
      14,
    );
    bTop.addRoutedHookupLine(
      'metal',
      '#ef4444',
      brassHex,
      [
        [lx + 0.12, 0.62, -0.35],
        [lx + 0.16, 0.82, -0.33],
        [lx + 0.10, 0.98, -0.35],
      ],
      0.009,
      14,
    );
    bTop.addTube(
      'metal',
      stainlessHex,
      [
        [px - 0.20, 0.898, -0.25],
        [px - 0.20, 1.14, -0.24],
        [px - 0.20, 1.20, -0.11],
        [px - 0.20, 1.08, -0.03],
      ],
      0.014,
      18,
      10,
    );
    // Folded linen laundry towel stack & glass detergent jar on quartz folding counter
    for (const [ti, tCol] of [
      [0, '#cbd5e1'],
      [1, '#e2e8f0'],
      [2, '#f8fafc'],
    ] as const) {
      bBase.addBevelBox('matte', tCol, 0.26, 0.042, 0.32, 0.01, px + 0.25, 0.92 + ti * 0.044, 0.02);
    }
    bTop.addCylinder('glass', '#d8eef8', 0.055, 0.055, 0.15, 14, px + 0.26, 0.975, -0.20);
    bTop.addCylinder('metal', brassHex, 0.057, 0.057, 0.018, 14, px + 0.26, 1.058, -0.20);

    // Tall pantry back panel + 3 white-oak shelves stocked with glass dry-goods canisters & woven baskets
    bBase.addBox('wood', '#e9e4da', 1.00, 1.04, 0.028, px, 1.42, -0.35);
    for (let s = 0; s < 3; s++) {
      const sy = 1.20 + s * 0.32;
      bBase.addBevelBox('wood', oakHex, 0.98, 0.032, 0.32, 0.004, px, sy, -0.20);
      bTop.addBox('emissive', '#fff2cc', 0.86, 0.008, 0.02, px, sy - 0.018, -0.12);
      for (let j = 0; j < 4; j++) {
        const jx = px - 0.34 + j * 0.22;
        const jh = 0.14 + hash01(s * 7 + j, seed) * 0.07;
        if (s === 0 && j >= 2) {
          bBase.addBevelBox('wood', '#9c7144', 0.19, 0.15, 0.22, 0.008, jx, sy + 0.09, -0.20);
        } else {
          bTop.addCylinder('glass', '#d8eef8', 0.056, 0.056, jh, 14, jx, sy + 0.016 + jh * 0.5, -0.20);
          bBase.addCylinder('wood', oakHex, 0.058, 0.058, 0.02, 14, jx, sy + 0.024 + jh, -0.20);
        }
      }
    }

    sockets.push(
      makeSocket('pantry_wet_plug', 'plumbing_wet_wall', 'plug', 'Washer Box & Utility Sink Standpipe', 'PEX-A Hot/Cold + 2" P-Trap Standpipe', [lx, 0.95, -0.38], [0, 0, -1]),
      makeSocket('pantry_elec_plug', 'electrical_service_wall', 'plug', '30A 240V Dryer & 20A Laundry Circuit', 'NEMA 14-30R + 20A AFCI/GFCI', [lx + 0.3, 0.55, -0.38], [0, 0, -1]),
      makeSocket('pantry_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Laundry & Pantry Subfloor Anchor', 'Advantech 3/4" Subfloor Anchor', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('interact_point', 'hips', 'Laundry Folding Counter & Steam Tower Controls', [0.0, 0.0, 0.72], [0, Math.PI, 0]),
      makeVrmAnchor('look_target', 'head', 'Stacked Laundry Porthole & Butler Pantry', [-0.08, 1.24, 0.0]),
    );
  }

  bBase.flush(baseGroup, mats, dGeo, 'house_appliance_base');
  bTop.flush(upperGroup, mats, dGeo, 'house_appliance_top');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      upperGroup.position.y = explodeM * 0.62;
      upperGroup.position.z = explodeM * 0.18;
    },
    false,
  );
}

/**
 * 2. `const_house_bath_shower_suite_v1` — Frameless Glass Walk-In Rain Shower, 60" Double Quartz Vanity & Freestanding Soaking Tub
 * - kind = 0: Frameless Glass Walk-In Rain Shower w/ Recessed Shampoo Niche + 48" Walnut Quartz Vanity & Backlit Mirror
 * - kind = 1: 60" Calacatta Quartz Double-Bowl Walnut Shaker Vanity, Twin Widespread Brass Faucets & Anti-Fog Halo Mirror
 * - kind = 2: 67" Sculpted Double-Wall Freestanding Acrylic Soaking Tub, Floor-Mount Brass Telephone Filler & Teak Caddy
 */
export function buildHouseBathShowerSuiteAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 7911;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_bath_shower_suite_v1';
  const body = new THREE.Group();
  const baseGroup = new THREE.Group();
  baseGroup.name = 'bath_stone_millwork_tier';
  const upperGroup = new THREE.Group();
  upperGroup.name = 'bath_brass_glass_tier';
  body.add(baseGroup, upperGroup);
  root.add(body);

  const bBase = new ConstructionBatcher('roundover'); // uses 'masonry', 'wood', 'matte'
  const bTop = new ConstructionBatcher('roundover'); // uses 'metal', 'glass', 'emissive'

  const marbleHex = recipe.materialParams.baseColor || '#ebe8e1';
  const brassHex = recipe.materialParams.accentColor || '#c9a15b';
  const walnutHex = '#6c492f';
  const porcelainHex = '#f8f9fb';

  const sockets: PartSocket[] = [];
  const vrmAnchors: VrmAnchor[] = [];

  if (kind === 0) {
    // --- Left (`x = -0.50`): Walk-In Curbed Marble Rain Shower Enclosure (`1.12m × 0.96m × 2.12m`) ---
    const sx = -0.50;
    // Curbed shower threshold pan with recessed basin (`shape.holes`) + stainless linear trench drain
    const panShape = makePlanarCutoutSlabShape(1.12, 0.96, [{ cx: 0.02, cz: 0, w: 0.96, d: 0.80 }]);
    bBase.addExtrude('masonry', '#dcd8cf', panShape, 0.11, sx, 0.055, 0, -Math.PI * 0.5, 0, 0, 0.004);
    bBase.addBox('masonry', '#e6e3db', 1.04, 0.045, 0.88, sx, 0.0225, 0);
    bTop.addBox('metal', '#b9c2cc', 0.76, 0.012, 0.065, sx, 0.05, -0.30);

    // Rear marble wet-wall (`z = -0.44`) with TRUE `shape.holes` recessed shampoo niche (`14" × 18"`)
    const rearWallShape = makeFrontAperturePanelShape(1.12, 2.02, {
      kind: 'rect',
      cx: 0.08,
      cy: 0.22,
      w: 0.42,
      h: 0.36,
    });
    bBase.addExtrude('masonry', marbleHex, rearWallShape, 0.08, sx, 1.12, -0.44);
    // Niche recessed back wall & brass shelf divider + 2 amber apothecary pump bottles
    bBase.addBox('masonry', '#cfc9bc', 0.46, 0.40, 0.028, sx + 0.08, 1.34, -0.49);
    bTop.addBox('metal', brassHex, 0.41, 0.014, 0.075, sx + 0.08, 1.33, -0.44);
    bBase.addCylinder('matte', '#7a4b2a', 0.028, 0.028, 0.12, 12, sx + 0.0, 1.40, -0.44);
    bBase.addCylinder('matte', '#375142', 0.028, 0.028, 0.11, 12, sx + 0.15, 1.395, -0.44);
    // Left marble wing wall (`x = sx - 0.52`) + floating teak corner shower bench
    bBase.addBox('masonry', marbleHex, 0.08, 2.02, 0.96, sx - 0.52, 1.12, 0);
    bBase.addBevelBox('wood', '#a57242', 0.38, 0.045, 0.34, 0.006, sx - 0.28, 0.46, -0.22);

    // Overhead 10" Rain Showerhead + Riser Arm + Thermostatic Brass Valve + Handheld Slide Wand
    bTop.addTube(
      'metal',
      brassHex,
      [
        [sx - 0.48, 1.15, -0.05],
        [sx - 0.48, 1.98, -0.05],
        [sx - 0.12, 2.02, -0.05],
        [sx - 0.12, 1.94, -0.05],
      ],
      0.014,
      20,
      10,
    );
    bTop.addCylinder('metal', brassHex, 0.13, 0.135, 0.022, 24, sx - 0.12, 1.925, -0.05);
    bTop.addCylinder('metal', brassHex, 0.055, 0.055, 0.028, 18, sx - 0.47, 1.15, -0.05, 0, 0, Math.PI * 0.5);
    bTop.addTube(
      'metal',
      brassHex,
      [
        [sx - 0.46, 1.10, 0.10],
        [sx - 0.44, 0.78, 0.14],
        [sx - 0.45, 1.05, 0.20],
        [sx - 0.45, 1.28, 0.20],
      ],
      0.009,
      18,
      8,
    );

    // Frameless 3/8" Tempered Glass Front Screen, Hinged Door, Brass U-Clamps, Wall Hinges & Ladder Pull Handle
    bTop.addBox('glass', '#d8eef8', 0.54, 1.94, 0.014, sx - 0.26, 1.08, 0.44);
    bTop.addBox('glass', '#d8eef8', 0.52, 1.92, 0.014, sx + 0.28, 1.08, 0.44);
    bTop.addBox('glass', '#d8eef8', 0.014, 1.94, 0.88, sx + 0.54, 1.08, 0.0);
    bTop.addCylinder('metal', brassHex, 0.011, 0.011, 0.46, 10, sx + 0.08, 1.05, 0.465);
    bTop.addBox('metal', brassHex, 1.08, 0.022, 0.024, sx, 2.04, 0.44);
    for (const hy of [0.42, 1.72]) {
      bTop.addBox('metal', brassHex, 0.052, 0.068, 0.026, sx - 0.50, hy, 0.44);
      bTop.addBox('metal', brassHex, 0.052, 0.068, 0.026, sx + 0.52, hy, 0.44);
    }
    for (let mc = 0; mc < 4; mc++) {
      bBase.addBox('masonry', '#d5d0c5', 1.10, 0.008, 0.084, sx, 0.48 + mc * 0.42, -0.44);
    }

    // --- Right (`x = +0.58`): Companion 42" Walnut Shaker Quartz Vanity & Backlit Anti-Fog Mirror ---
    const vx = 0.58;
    bBase.addBox('masonry', marbleHex, 1.06, 2.02, 0.08, vx, 1.12, -0.44);
    const vanCarcassShape = makePlanarCutoutSlabShape(0.96, 0.54, [
      { cx: 0, cz: 0.02, w: 0.504, d: 0.364 },
    ]);
    bBase.addExtrude('wood', walnutHex, vanCarcassShape, 0.82, vx, 0.43, -0.12, -Math.PI * 0.5, 0, 0);
    for (const dx of [-0.23, 0.23]) {
      bBase.addRoutedShakerDoor('wood', walnutHex, '#523520', 0.43, 0.64, 0.022, 0.054, vx + dx, 0.45, 0.16);
      bTop.addCylinder('metal', brassHex, 0.008, 0.008, 0.15, 10, vx + dx, 0.68, 0.184);
    }
    bBase.addRoutedOgeeSlab('masonry', porcelainHex, 1.00, 0.04, 0.58, 0.012, vx, 0.86, -0.12, 0, [
      { cx: 0, cz: 0.02, w: 0.46, d: 0.32 },
    ]);
    const basinWalls = makePlanarCutoutSlabShape(0.50, 0.36, [{ cx: 0, cz: 0, w: 0.44, d: 0.30 }]);
    bBase.addExtrude('matte', porcelainHex, basinWalls, 0.16, vx, 0.76, -0.10, -Math.PI * 0.5, 0, 0);
    bBase.addBox('matte', '#eef1f5', 0.48, 0.016, 0.34, vx, 0.68, -0.10);
    bTop.addCylinder('metal', brassHex, 0.028, 0.028, 0.016, 16, vx, 0.692, -0.10);
    bTop.addRoutedHookupLine(
      'metal',
      brassHex,
      brassHex,
      [
        [vx, 0.67, -0.10],
        [vx, 0.52, -0.09],
        [vx, 0.57, -0.22],
        [vx, 0.56, -0.38],
      ],
      0.015,
      16,
    );
    bTop.addTube(
      'metal',
      brassHex,
      [
        [vx, 0.876, -0.30],
        [vx, 1.03, -0.29],
        [vx, 1.07, -0.19],
        [vx, 0.99, -0.15],
      ],
      0.012,
      16,
      10,
    );
    // Ceramic soap dispenser & rolled white spa hand towel on vanity deck
    bBase.addCylinder('matte', '#f4f6f9', 0.032, 0.034, 0.11, 14, vx - 0.34, 0.93, -0.24);
    bTop.addCylinder('metal', brassHex, 0.01, 0.01, 0.035, 10, vx - 0.34, 0.995, -0.24);
    bBase.addCylinder('matte', '#f8fafc', 0.042, 0.042, 0.22, 14, vx + 0.36, 0.916, -0.08, Math.PI * 0.5, 0, 0);
    // Backlit LED Halo Anti-Fog Mirror
    bTop.addBevelBox('emissive', '#fff3d4', 0.82, 0.88, 0.016, 0.008, vx, 1.48, -0.39);
    bTop.addBevelBox('metal', '#d8e3ec', 0.77, 0.83, 0.018, 0.006, vx, 1.48, -0.376);

    sockets.push(
      makeSocket('bath_shower_wet_plug', 'plumbing_wet_wall', 'plug', 'Shower Mixing Valve & Vanity P-Trap Rough-In', 'PEX-A 1/2" Hot/Cold + 2" Shower & 1-1/2" Lav Drain', [0, 0.55, -0.48], [0, 0, -1]),
      makeSocket('bath_shower_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Shower Pan & Vanity Subfloor Footprint', 'Cement Backer & Waterproof Membrane', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('interact_point', 'hips', 'Bathroom Vanity & Walk-In Rain Shower Entry', [vx, 0.0, 0.62], [0, Math.PI, 0]),
      makeVrmAnchor('look_target', 'head', 'Backlit Vanity Mirror & Rain Shower', [0.08, 1.42, -0.20]),
    );
  } else if (kind === 1) {
    // --- 60" (1.52m) Calacatta Quartz Double-Bowl Walnut Shaker Vanity, Twin Widespread Faucets & Backlit Mirror ---
    const vw = 1.54;
    const vd = 0.58;
    // Recessed toe-kick + walnut Shaker cabinet carcass (left/right double doors + center 3-drawer stack)
    bBase.addBox('matte', '#221811', vw - 0.08, 0.09, vd - 0.10, 0, 0.045, 0);
    const vanity60CarcassShape = makePlanarCutoutSlabShape(vw - 0.04, vd - 0.03, [
      { cx: -0.46, cz: 0.02, w: 0.484, d: 0.354 },
      { cx: 0.46, cz: 0.02, w: 0.484, d: 0.354 },
    ]);
    bBase.addExtrude('wood', walnutHex, vanity60CarcassShape, 0.77, 0, 0.475, 0, -Math.PI * 0.5, 0, 0);
    for (const bx of [-0.48, 0.48]) {
      for (const dx of [-0.12, 0.12]) {
        bBase.addRoutedShakerDoor('wood', walnutHex, '#523520', 0.22, 0.68, 0.022, 0.038, bx + dx, 0.48, vd * 0.5);
        bTop.addCylinder('metal', brassHex, 0.008, 0.008, 0.13, 10, bx + dx * 0.45, 0.68, vd * 0.5 + 0.022);
      }
    }
    for (let d = 0; d < 3; d++) {
      const dy = 0.24 + d * 0.235;
      bBase.addRoutedShakerDoor('wood', walnutHex, '#523520', 0.44, 0.21, 0.022, 0.042, 0, dy, vd * 0.5);
      bTop.addCylinder('metal', brassHex, 0.008, 0.008, 0.16, 10, 0, dy, vd * 0.5 + 0.022, 0, 0, Math.PI * 0.5);
    }

    // Routed Ogee Calacatta quartz countertop + 4" chamfered backsplash + TRUE dual `shape.holes` undermount ceramic basins
    bBase.addRoutedOgeeSlab('masonry', marbleHex, vw, 0.042, vd, 0.013, 0, 0.881, 0, 0, [
      { cx: -0.46, cz: 0.02, w: 0.44, d: 0.31 },
      { cx: 0.46, cz: 0.02, w: 0.44, d: 0.31 },
    ]);
    bBase.addChamferBox('masonry', marbleHex, vw, 0.11, 0.028, 0.005, 0, 0.952, -vd * 0.5 + 0.014);

    for (const sx of [-0.46, 0.46]) {
      const bowlWall = makePlanarCutoutSlabShape(0.48, 0.35, [{ cx: 0, cz: 0, w: 0.42, d: 0.29 }]);
      bBase.addExtrude('matte', porcelainHex, bowlWall, 0.17, sx, 0.775, 0.02, -Math.PI * 0.5, 0, 0);
      bBase.addBox('matte', '#eceff4', 0.46, 0.016, 0.33, sx, 0.69, 0.02);
      bTop.addCylinder('metal', brassHex, 0.028, 0.028, 0.016, 16, sx, 0.702, 0.02);
      // Under-basin tubular brass P-trap routing inside open carcass bay
      bTop.addRoutedHookupLine(
        'metal',
        brassHex,
        brassHex,
        [
          [sx, 0.68, 0.02],
          [sx, 0.52, 0.03],
          [sx, 0.57, -0.11],
          [sx, 0.56, -0.25],
        ],
        0.015,
        16,
      );
      // Widespread 8" brass gooseneck faucet + hot/cold cross-lever valves
      bTop.addTube(
        'metal',
        brassHex,
        [
          [sx, 0.898, -0.18],
          [sx, 1.05, -0.17],
          [sx, 1.09, -0.07],
          [sx, 1.00, -0.03],
        ],
        0.012,
        18,
        10,
      );
      bTop.addCylinder('metal', brassHex, 0.018, 0.022, 0.055, 12, sx - 0.10, 0.925, -0.18);
      bTop.addCylinder('metal', brassHex, 0.018, 0.022, 0.055, 12, sx + 0.10, 0.925, -0.18);
    }

    // Center travertine grooming tray, amber glass apothecary dispenser & folded spa hand towel between basins
    bBase.addBevelBox('masonry', '#dcd5c9', 0.28, 0.016, 0.18, 0.004, 0, 0.906, -0.06);
    bTop.addCylinder('glass', '#784421', 0.032, 0.034, 0.11, 14, -0.06, 0.968, -0.08);
    bTop.addCylinder('metal', brassHex, 0.009, 0.009, 0.034, 10, -0.06, 1.036, -0.08);
    bBase.addBevelBox('matte', '#f8fafc', 0.11, 0.028, 0.14, 0.006, 0.06, 0.926, -0.05);

    // Architectural backboard panel supporting 54" Backlit LED Anti-Fog Mirror & Twin Milk-Glass Sconces
    bBase.addBox('matte', '#e4e0d8', vw, 1.05, 0.035, 0, 1.48, -vd * 0.5 - 0.018);
    bTop.addBevelBox('emissive', '#fff4d6', 1.18, 0.78, 0.014, 0.008, 0, 1.50, -vd * 0.5 + 0.008);
    bTop.addBevelBox('metal', '#dbe6f0', 1.13, 0.73, 0.016, 0.006, 0, 1.50, -vd * 0.5 + 0.02);
    for (const lx of [-0.67, 0.67]) {
      bTop.addCylinder('metal', brassHex, 0.032, 0.032, 0.022, 14, lx, 1.52, -vd * 0.5 + 0.015, Math.PI * 0.5, 0, 0);
      bTop.addCylinder('emissive', '#fff3cf', 0.034, 0.028, 0.22, 14, lx, 1.58, -vd * 0.5 + 0.06);
    }

    sockets.push(
      makeSocket('vanity60_wet_plug', 'plumbing_wet_wall', 'plug', '60" Double-Lav Supply & Twin P-Trap Manifold', 'Dual 1/2" PEX-A Stops + 1-1/2" Sanitary Tee', [0, 0.56, -vd * 0.5 - 0.035], [0, 0, -1]),
      makeSocket('vanity60_elec_plug', 'electrical_service_wall', 'plug', '20A Bathroom GFCI & Backlit Mirror Whip', '120V 20A GFCI Branch', [0, 1.25, -vd * 0.5 - 0.035], [0, 0, -1]),
      makeSocket('vanity60_subfloor_plug', 'subfloor_joist_bay', 'plug', '60" Double Vanity Floor Footprint', 'Tile/Subfloor Base', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('interact_point', 'hips', '60" Double Quartz Vanity Grooming Station', [-0.46, 0.0, 0.68], [0, Math.PI, 0]),
      makeVrmAnchor('look_target', 'head', 'Illuminated Anti-Fog Vanity Mirror', [0, 1.50, -0.25]),
    );
  } else {
    // --- kind = 2: 67" (1.70m) Sculpted Double-Wall Freestanding Acrylic Soaking Tub, Floor-Mount Brass Filler & Teak Caddy ---
    // Travertine wet-zone bath platform (`1.92m × 1.06m × 0.04m`)
    bBase.addBevelBox('masonry', '#dfd9ce', 1.92, 0.04, 1.06, 0.008, 0, 0.02, 0.04);

    // True double-wall hollow stadium soaking tub (`outer 1.70m × 0.80m`, `wall 0.055m`, true `CW` interior bathing well!)
    const tubRingShape = makeStadiumRingShape(1.70, 0.80, 0.058, 18);
    bBase.addExtrude('matte', porcelainHex, tubRingShape, 0.54, 0, 0.34, 0.06, -Math.PI * 0.5, 0, 0, 0.014);
    // Solid molded tub bottom pan (`y = 0.04..0.13m`) + center pop-up brass drain & slotted overflow plate
    const tubFloorShape = makeStadiumRingShape(1.62, 0.72, 0.40, 16);
    bBase.addExtrude('matte', porcelainHex, tubFloorShape, 0.09, 0, 0.085, 0.06, -Math.PI * 0.5, 0, 0);
    bBase.addBox('matte', '#f3f5f8', 1.02, 0.09, 0.44, 0, 0.085, 0.06);
    bTop.addCylinder('metal', brassHex, 0.042, 0.042, 0.018, 18, 0, 0.135, 0.06);
    bTop.addBox('metal', brassHex, 0.085, 0.016, 0.014, 0, 0.50, -0.275);
    // Translucent warm bathwater sheet settled inside the hollow tub well
    bTop.addBox('glass', '#cbeaf6', 1.48, 0.018, 0.62, 0, 0.44, 0.06);

    // Slatted Burma-Teak Bath Bridge Caddy across the tub rim with candle, stemmed crystal glass, open book & folded spa towel
    bBase.addBevelBox('wood', '#a87442', 0.24, 0.024, 0.84, 0.004, 0.24, 0.632, 0.06);
    bBase.addBevelBox('matte', '#e8e3d9', 0.16, 0.045, 0.22, 0.01, 0.24, 0.666, 0.26);
    bBase.addBevelBox('matte', '#f5f0e6', 0.16, 0.016, 0.20, 0.003, 0.24, 0.652, 0.02);
    bTop.addCylinder('emissive', '#ffdf9e', 0.028, 0.028, 0.055, 14, 0.24, 0.67, -0.15);
    bTop.addCylinder('glass', '#e0f2fe', 0.028, 0.006, 0.065, 12, 0.24, 0.705, -0.26);
    bTop.addCylinder('glass', '#e0f2fe', 0.026, 0.026, 0.006, 12, 0.24, 0.647, -0.26);

    // Floor-Mounted Brushed-Brass Telephone Tub Filler Standpipe, Cross-Handle Valves, Spout & Flexible Hand-Shower Wand (`z = -0.39`)
    const fx = -0.16;
    const fz = -0.39;
    bTop.addCylinder('metal', brassHex, 0.075, 0.085, 0.026, 18, fx, 0.053, fz);
    bTop.addTube(
      'metal',
      brassHex,
      [
        [fx, 0.06, fz],
        [fx, 0.78, fz],
        [fx, 0.86, fz + 0.08],
        [fx, 0.74, fz + 0.22],
      ],
      0.018,
      22,
      12,
    );
    bTop.addCylinder('metal', brassHex, 0.014, 0.014, 0.18, 12, fx, 0.68, fz, 0, 0, Math.PI * 0.5);
    for (const vxOff of [-0.09, 0.09]) {
      bTop.addCylinder('metal', brassHex, 0.026, 0.026, 0.014, 12, fx + vxOff, 0.71, fz);
    }
    bTop.addTube(
      'metal',
      brassHex,
      [
        [fx + 0.08, 0.66, fz],
        [fx + 0.14, 0.42, fz + 0.04],
        [fx + 0.11, 0.64, fz + 0.07],
        [fx + 0.11, 0.77, fz + 0.07],
      ],
      0.008,
      18,
      8,
    );

    sockets.push(
      makeSocket('tub_floor_wet_plug', 'plumbing_wet_wall', 'plug', 'Freestanding Tub Island Drain & Rough-In Valve', '1/2" PEX-A Floor Manifold + 1-1/2" Drop-In Tailpiece', [0, 0.0, -0.16], [0, -1, 0]),
      makeSocket('tub_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Soaking Tub Reinforced Joist Bay Footprint', 'Double-Joist Bath Subfloor Bearing', [0, 0.0, 0.04], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('interact_point', 'hips', 'Freestanding Soaking Tub Side & Brass Filler Valve', [0, 0.0, 0.72], [0, Math.PI, 0]),
      makeVrmAnchor('look_target', 'head', 'Sculpted Acrylic Soaking Tub & Teak Caddy', [0, 0.56, 0.06]),
    );
  }

  bBase.flush(baseGroup, mats, dGeo, 'house_bath_base');
  bTop.flush(upperGroup, mats, dGeo, 'house_bath_top');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      upperGroup.position.y = explodeM * 0.58;
      upperGroup.position.z = explodeM * 0.22;
    },
    false,
  );
}

/**
 * 3. `const_house_media_hearth_set_v1` — Living Room L-Sectional Sofa, Fluted Walnut 75" OLED Media Wall & Home Theater Recliner Row
 * Every preset exposes ergonomic VRM 1.0 `sit_bone` anchors at `0.45–0.46m` (`0.42–0.54m` law) facing `+Z` with unobstructed legroom.
 * - kind = 0: Oatmeal Bouclé L-Sectional Sofa w/ Chaise (`+Z` facing) & Architectural Walnut Slat 75" OLED Credenza Suite
 * - kind = 1: Fluted Walnut Slat 75" OLED Media Wall, Dolby Atmos Tower Speakers & Tufted Leather Gallery Bench
 * - kind = 2: 3-Seat Tiered Top-Grain Leather Home Theater Recliner Row w/ Brass LED Cupholders
 */
export function buildHouseMediaHearthSetAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 7921;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_media_hearth_set_v1';
  const body = new THREE.Group();
  const baseGroup = new THREE.Group();
  baseGroup.name = 'media_seating_upholstery_tier';
  const upperGroup = new THREE.Group();
  upperGroup.name = 'media_walnut_oled_audio_tier';
  body.add(baseGroup, upperGroup);
  root.add(body);

  const bBase = new ConstructionBatcher(); // uses 'matte', 'masonry'
  const bTop = new ConstructionBatcher(); // uses 'wood', 'metal', 'emissive', 'glass'

  const upholsteryHex = recipe.materialParams.baseColor || (kind === 2 ? '#23262d' : '#ded7ca');
  const brassHex = recipe.materialParams.accentColor || '#c9a15b';
  const walnutHex = '#67432a';
  const darkSlateHex = '#141820';

  const sockets: PartSocket[] = [];
  const vrmAnchors: VrmAnchor[] = [];

  if (kind === 0) {
    // Grounded woven wool area rug (`2.48m × 1.88m × 0.016m`) so `min.y === 0` exactly!
    bBase.addBox('masonry', '#cfc7b8', 2.48, 0.016, 1.88, 0, 0.008, 0.06);

    // --- Rear Architectural Walnut Slat Media Backdrop & 75" OLED Console (`z = -0.66`, behind sofa) ---
    const mz = -0.66;
    bTop.addBox('wood', '#4a2f1d', 2.16, 1.66, 0.04, 0, 0.85, mz - 0.16);
    for (let s = 0; s < 22; s++) {
      const sx = -1.02 + s * 0.097;
      bTop.addBox('wood', walnutHex, 0.048, 1.62, 0.026, sx, 0.85, mz - 0.125);
    }
    bTop.addBevelBox('wood', walnutHex, 1.96, 0.36, 0.38, 0.008, 0, 0.24, mz);
    // Warm rear bias-light LED halo + 75" OLED panel w/ cinema letterbox sheen
    bTop.addBox('emissive', '#ffdfa8', 1.72, 0.98, 0.008, 0, 1.18, mz - 0.105);
    bTop.addBox('metal', darkSlateHex, 1.66, 0.94, 0.036, 0, 1.18, mz - 0.07);
    bTop.addBox('emissive', '#1e3a5f', 1.60, 0.88, 0.012, 0, 1.18, mz - 0.046);
    bTop.addBox('emissive', '#38bdf8', 1.48, 0.58, 0.008, 0, 1.18, mz - 0.038);
    // Soundbar on credenza w/ spun-brass center tweeter waveguide
    bTop.addBevelBox('metal', '#1f2530', 1.12, 0.062, 0.095, 0.008, 0, 0.455, mz + 0.06);
    bTop.addCylinder('metal', brassHex, 0.022, 0.022, 0.012, 14, 0, 0.455, mz + 0.106, Math.PI * 0.5, 0, 0);

    // --- Foreground Oatmeal Bouclé L-Sectional Sofa (`z = +0.26`, seat top at exact `y = 0.45m` facing `+Z` open floor!) ---
    const sz = 0.26;
    // Walnut tapered sofa plinth & legs (`y = 0.016..0.14m`)
    bTop.addBox('wood', walnutHex, 2.08, 0.055, 0.84, -0.06, 0.11, sz);
    bTop.addBox('wood', walnutHex, 0.72, 0.055, 0.56, 0.62, 0.11, sz + 0.68);
    // Plush seat deck & 3 bouclé cushions (`top at y = 0.45m`) + right-hand chaise (`x = +0.62`)
    bBase.addBevelBox('matte', '#c9c1b2', 2.06, 0.16, 0.82, 0.02, -0.06, 0.215, sz);
    for (let c = 0; c < 2; c++) {
      const cx = -0.72 + c * 0.66;
      bBase.addBevelBox('matte', upholsteryHex, 0.64, 0.155, 0.76, 0.028, cx, 0.372, sz + 0.02);
    }
    // Extended chaise lounge cushion (`x = +0.62`, `z = sz .. sz + 0.94`, top `y = 0.45m`) + draped throw blanket at chaise foot
    bBase.addBevelBox('matte', upholsteryHex, 0.68, 0.155, 1.32, 0.028, 0.62, 0.372, sz + 0.28);
    bBase.addBevelBox('matte', '#b3a99a', 0.70, 0.032, 0.32, 0.012, 0.62, 0.462, sz + 0.72);
    // Supportive sofa backrest (`y = 0.45..0.82m` at `z = sz - 0.33`) + left/right track armrests (`y = 0.14..0.60m`)
    bBase.addBevelBox('matte', '#d3cbbd', 2.12, 0.46, 0.18, 0.026, -0.06, 0.58, sz - 0.33);
    for (let b = 0; b < 3; b++) {
      bBase.addBevelBox('matte', upholsteryHex, 0.62, 0.32, 0.14, 0.028, -0.70 + b * 0.64, 0.60, sz - 0.21);
    }
    // Corner accent throw pillows (tucked against outer armrests, keeping sit_bone seats at -0.06 and -0.72 100% clear)
    bBase.addBevelBox('matte', '#b86245', 0.28, 0.26, 0.11, 0.024, 0.80, 0.57, sz - 0.08, -0.18, -0.35, 0);
    bBase.addBevelBox('matte', '#4d6b5d', 0.26, 0.25, 0.10, 0.024, -0.92, 0.57, sz - 0.06, -0.15, 0.38, 0);
    bBase.addBevelBox('matte', '#cfc7b8', 0.15, 0.46, 0.84, 0.022, -1.06, 0.37, sz);
    bBase.addBevelBox('matte', '#cfc7b8', 0.15, 0.46, 0.94, 0.022, 1.00, 0.37, sz + 0.05);

    // Side Walnut End Table (`x = -1.24, z = sz + 0.14` — outside legroom envelope so `+Z` in front of seats is 100% clear!)
    bTop.addCylinder('wood', walnutHex, 0.21, 0.16, 0.48, 18, -1.20, 0.256, sz + 0.18);
    bTop.addCylinder('glass', '#d8eef8', 0.23, 0.23, 0.018, 20, -1.20, 0.505, sz + 0.18);

    sockets.push(
      makeSocket('media_elec_plug', 'electrical_service_wall', 'plug', '75" OLED & Dolby Soundbar Surge Branch', '120V 15A Recessed Media Box', [0, 0.65, mz - 0.19], [0, 0, -1]),
      makeSocket('media_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Living Room Media & Sectional Floor Footprint', 'Hardwood / Subfloor Base', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('sit_bone', 'hips', 'L-Sectional Center Bouclé Seat', [-0.06, 0.45, sz + 0.06]),
      makeVrmAnchor('passenger_sit_bone', 'hips', 'L-Sectional West Seat', [-0.72, 0.45, sz + 0.06]),
      makeVrmAnchor('foot_rest_l', 'leftFoot', 'Living Room Wool Rug Left Foot', [0.12, 0.02, sz + 0.58]),
      makeVrmAnchor('foot_rest_r', 'rightFoot', 'Living Room Wool Rug Right Foot', [-0.24, 0.02, sz + 0.58]),
    );
  } else if (kind === 1) {
    // --- Fluted Walnut Acoustic Slat 75" OLED Media Wall, Dolby Atmos Tower Speakers & Tufted Gallery Bench ---
    bBase.addBox('masonry', '#c9c2b5', 2.46, 0.014, 1.38, 0, 0.007, 0.08);
    const wz = -0.34;
    bTop.addBox('wood', '#3d2617', 2.34, 1.78, 0.042, 0, 0.90, wz - 0.14);
    for (let s = 0; s < 25; s++) {
      const sx = -1.11 + s * 0.0925;
      bTop.addBox('wood', walnutHex, 0.046, 1.74, 0.03, sx, 0.90, wz - 0.10);
    }
    // Floating fluted walnut credenza (`w = 1.88m`) w/ routed Shaker doors, HDMI raceway conduit, warm LED cove wash & 75" OLED panel
    bTop.addChamferBox('wood', walnutHex, 1.84, 0.36, 0.42, 0.008, 0, 0.34, wz + 0.10);
    for (let d = 0; d < 4; d++) {
      const dx = -0.68 + d * 0.453;
      bTop.addRoutedShakerDoor('wood', walnutHex, '#4d301c', 0.43, 0.31, 0.022, 0.044, dx, 0.34, wz + 0.315);
      bTop.addCylinder('metal', brassHex, 0.007, 0.007, 0.12, 10, dx, 0.44, wz + 0.335, 0, 0, Math.PI * 0.5);
    }
    bTop.addRoutedHookupLine(
      'metal',
      '#334155',
      brassHex,
      [
        [0, 0.84, wz - 0.06],
        [0, 0.66, wz - 0.06],
        [0, 0.52, wz + 0.02],
      ],
      0.011,
      12,
    );
    bTop.addBox('emissive', '#ffe9ba', 1.72, 0.012, 0.03, 0, 0.15, wz + 0.05);
    bTop.addBox('emissive', '#ffdfa8', 1.74, 1.00, 0.008, 0, 1.18, wz - 0.085);
    bTop.addChamferBox('metal', darkSlateHex, 1.68, 0.96, 0.034, 0.006, 0, 1.18, wz - 0.05);
    bTop.addBox('emissive', '#1e3a5f', 1.62, 0.90, 0.012, 0, 1.18, wz - 0.028);
    bTop.addBox('emissive', '#38bdf8', 1.50, 0.60, 0.008, 0, 1.18, wz - 0.020);
    bTop.addChamferBox('metal', '#1d222b', 1.16, 0.065, 0.10, 0.008, 0, 0.56, wz + 0.14);

    // Twin Floorstanding Reference Dolby Tower Speakers (`x = ±1.06`) with spun-copper/brass woofer cones & phase plugs
    for (const tx of [-1.06, 1.06]) {
      bTop.addBevelBox('metal', '#1c2028', 0.24, 1.08, 0.30, 0.008, tx, 0.554, wz + 0.12);
      for (const wy of [0.34, 0.58, 0.82]) {
        bTop.addCylinder('metal', brassHex, 0.072, 0.045, 0.024, 18, tx, wy, wz + 0.275, Math.PI * 0.5, 0, 0);
        bTop.addCylinder('metal', darkSlateHex, 0.018, 0.014, 0.03, 12, tx, wy, wz + 0.28, Math.PI * 0.5, 0, 0);
      }
      bTop.addCylinder('metal', '#cbd5e1', 0.028, 0.028, 0.018, 14, tx, 0.98, wz + 0.275, Math.PI * 0.5, 0, 0);
    }

    // Foreground Tufted Camel-Leather Gallery Bench (`z = +0.44`, seat top at `y = 0.45m` facing `+Z` open floor)
    const bz = 0.44;
    bTop.addBox('wood', walnutHex, 1.32, 0.05, 0.46, 0, 0.27, bz);
    for (const [lx, lz] of [
      [-0.58, -0.18],
      [0.58, -0.18],
      [-0.58, 0.18],
      [0.58, 0.18],
    ] as const) {
      bTop.addCylinder('metal', brassHex, 0.018, 0.013, 0.26, 12, lx, 0.14, bz + lz);
    }
    bBase.addBevelBox('matte', '#8e5b38', 1.36, 0.155, 0.50, 0.026, 0, 0.372, bz);
    for (let tc = -2; tc <= 2; tc++) {
      bBase.addBox('matte', '#6e4326', 0.016, 0.012, 0.46, tc * 0.24, 0.444, bz);
    }

    sockets.push(
      makeSocket('mediawall_elec_plug', 'electrical_service_wall', 'plug', 'Recessed OLED & Tower Audio Wall Conduit', '120V 20A Surge + In-Wall HDMI Smurf Tube', [0, 0.82, wz - 0.16], [0, 0, -1]),
      makeSocket('mediawall_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Media Wall & Gallery Bench Floor Footprint', 'Hardwood / Subfloor Base', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('sit_bone', 'hips', 'Tufted Leather Media Gallery Bench', [0, 0.45, bz]),
      makeVrmAnchor('passenger_sit_bone', 'hips', 'Gallery Bench West Seat', [-0.42, 0.45, bz]),
      makeVrmAnchor('foot_rest_l', 'leftFoot', 'Gallery Bench Left Foot', [0.16, 0.02, bz + 0.46]),
      makeVrmAnchor('foot_rest_r', 'rightFoot', 'Gallery Bench Right Foot', [-0.16, 0.02, bz + 0.46]),
    );
  } else {
    // --- kind = 2: 3-Seat Tiered Top-Grain Leather Home Theater Recliner Row w/ Brass LED Cupholders ---
    // Acoustic theater riser pad (`2.46m × 1.18m × 0.04m`) with subtle aisle step LED strip
    bBase.addBevelBox('masonry', '#1b2029', 2.46, 0.04, 1.18, 0.008, 0, 0.02, 0.02);
    bTop.addBox('emissive', '#fbbf24', 2.32, 0.008, 0.016, 0, 0.038, 0.605);

    const seatXs = [-0.74, 0.0, 0.74] as const;
    for (const sx of seatXs) {
      // Steel recliner mechanism base + leather seat cushion (`top at y = 0.46m`) + reclined bolster back (`y = 0.46..1.04m`)
      bTop.addBox('metal', '#2a313c', 0.58, 0.14, 0.62, sx, 0.11, -0.02);
      bBase.addBevelBox('matte', upholsteryHex, 0.60, 0.14, 0.64, 0.025, sx, 0.25, 0.01);
      bBase.addBevelBox('matte', '#2c3039', 0.58, 0.14, 0.62, 0.026, sx, 0.39, 0.03); // top = 0.46m!
      bBase.addBevelBox('matte', upholsteryHex, 0.58, 0.44, 0.18, 0.028, sx, 0.66, -0.26, -0.11, 0, 0);
      bBase.addBevelBox('matte', '#2a2f3a', 0.48, 0.16, 0.06, 0.02, sx, 0.58, -0.16, -0.11, 0, 0);
      bBase.addBevelBox('matte', '#323742', 0.52, 0.22, 0.16, 0.026, sx, 0.96, -0.31, -0.06, 0, 0);
    }
    // 4 Contoured Armrest Consoles (`x = -1.11, -0.37, +0.37, +1.11`) with recessed brushed-brass LED cupholders, power buttons & walnut trays
    for (const ax of [-1.11, -0.37, 0.37, 1.11]) {
      bBase.addBevelBox('matte', '#1e222a', 0.15, 0.56, 0.72, 0.02, ax, 0.32, 0.0);
      bTop.addBevelBox('wood', walnutHex, 0.14, 0.022, 0.34, 0.004, ax, 0.61, 0.12);
      bTop.addCylinder('metal', brassHex, 0.044, 0.04, 0.05, 16, ax, 0.602, 0.22);
      bTop.addTorus('emissive', '#38bdf8', 0.043, 0.004, 8, 18, ax, 0.626, 0.22, Math.PI * 0.5, 0, 0);
      bTop.addCylinder('metal', brassHex, 0.011, 0.011, 0.008, 10, ax, 0.624, -0.01);
    }

    sockets.push(
      makeSocket('theater_elec_plug', 'electrical_service_wall', 'plug', 'Power-Recliner & Aisle LED Floor Outlet', '120V 15A Floor Receptacle', [0, 0.04, -0.52], [0, 0, -1]),
      makeSocket('theater_subfloor_plug', 'subfloor_joist_bay', 'plug', '3-Seat Cinema Riser Floor Footprint', 'Acoustic Riser Subfloor Anchor', [0, 0.0, 0.02], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('sit_bone', 'hips', 'Center Home Theater Leather Recliner', [0, 0.46, 0.05]),
      makeVrmAnchor('passenger_sit_bone', 'hips', 'West Home Theater Leather Recliner', [-0.74, 0.46, 0.05]),
      makeVrmAnchor('foot_rest_l', 'leftFoot', 'Theater Riser Left Foot', [0.16, 0.04, 0.52]),
      makeVrmAnchor('foot_rest_r', 'rightFoot', 'Theater Riser Right Foot', [-0.16, 0.04, 0.52]),
    );
  }

  bBase.flush(baseGroup, mats, dGeo, 'house_media_base');
  bTop.flush(upperGroup, mats, dGeo, 'house_media_top');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, true);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      upperGroup.position.y = explodeM * 0.55;
      upperGroup.position.z = -explodeM * 0.22;
    },
    false,
  );
}

/**
 * Helper to add a grounded Teak Outdoor Lounge Chair with plush Sunbrella cushion top at exact `y = seatTopY` (`0.45m`).
 */
function addTeakPatioLoungeChair(
  bBase: ConstructionBatcher,
  bTop: ConstructionBatcher,
  teakHex: string,
  cushionHex: string,
  cx: number,
  cz: number,
  yawRad: number,
  padTopY: number,
  seatTopY: number,
): void {
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const rotPt = (lx: number, lz: number): [number, number] => [
    cx + lx * cosY + lz * sinY,
    cz - lx * sinY + lz * cosY,
  ];

  // 4 teak legs (`padTopY .. seatTopY - 0.10`) + side stretchers + armrests
  const legH = Math.max(0.18, seatTopY - 0.10 - padTopY);
  for (const [lx, lz] of [
    [-0.27, -0.25],
    [0.27, -0.25],
    [-0.27, 0.25],
    [0.27, 0.25],
  ] as const) {
    const [wx, wz] = rotPt(lx, lz);
    bTop.addBox('wood', teakHex, 0.05, legH, 0.05, wx, padTopY + legH * 0.5, wz, 0, yawRad, 0);
  }
  const [sx, sz] = rotPt(0, 0);
  bTop.addBox('wood', teakHex, 0.60, 0.045, 0.56, sx, seatTopY - 0.10, sz, 0, yawRad, 0);
  for (const side of [-0.28, 0.28] as const) {
    const [ax, az] = rotPt(side, 0);
    bTop.addBevelBox('wood', teakHex, 0.055, 0.032, 0.58, 0.004, ax, seatTopY + 0.14, az, 0, yawRad, 0);
    const [px, pz] = rotPt(side, 0.24);
    bTop.addBox('wood', teakHex, 0.045, 0.24, 0.045, px, seatTopY + 0.02, pz, 0, yawRad, 0);
  }
  // Slatted teak backrest + Sunbrella seat & back cushions (`seat top === seatTopY`)
  const [bx, bz] = rotPt(0, -0.25);
  bTop.addBox('wood', teakHex, 0.58, 0.42, 0.042, bx, seatTopY + 0.19, bz, 0, yawRad, 0);
  bBase.addBevelBox('matte', cushionHex, 0.52, 0.10, 0.52, 0.02, sx, seatTopY - 0.05, sz, 0, yawRad, 0);
  const [cbx, cbz] = rotPt(0, -0.18);
  bBase.addBevelBox('matte', cushionHex, 0.50, 0.34, 0.10, 0.02, cbx, seatTopY + 0.19, cbz, 0, yawRad, 0);
}

/**
 * 4. `const_house_patio_pergola_v1` — Western Red Cedar Backyard Pergola, Stacked-Stone 4-Burner BBQ Island & Circular Gas Firepit Lounge
 * - kind = 0: Western Red Cedar Backyard Pergola (`2.8m × 2.4m`), Stacked-Stone 4-Burner BBQ Grill Island & Teak Lounge Chairs
 * - kind = 1: Stacked-Stone 4-Burner Stainless Outdoor BBQ Kitchen Island w/ Beverage Fridge & Patio Lounge Seating
 * - kind = 2: Circular Stacked-Stone Gas Firepit Ring (True Recessed Fire Bowl & Glowing Embers) + 4 Teak Patio Lounge Chairs
 */
export function buildHousePatioPergolaAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 7931;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_patio_pergola_v1';
  const body = new THREE.Group();
  const baseGroup = new THREE.Group();
  baseGroup.name = 'patio_paver_masonry_tier';
  const upperGroup = new THREE.Group();
  upperGroup.name = 'patio_cedar_stainless_tier';
  body.add(baseGroup, upperGroup);
  root.add(body);

  const bBase = new ConstructionBatcher(); // uses 'masonry', 'matte'
  const bTop = new ConstructionBatcher(); // uses 'wood', 'metal', 'emissive', 'glass'

  const cedarHex = recipe.materialParams.baseColor || '#9e5e36';
  const stoneHex = '#8d857b';
  const graniteHex = '#3c4047';
  const stainlessHex = '#cfd6de';
  const blackSteelHex = recipe.materialParams.accentColor || '#232830';
  const cushionHex = '#e9e3d5';

  const sockets: PartSocket[] = [];
  const vrmAnchors: VrmAnchor[] = [];

  if (kind === 0) {
    // --- Travertine Paver Patio Pad (`2.84m × 2.44m × 0.06m`) w/ Ashlar Joint Courses ---
    const padH = 0.06;
    bBase.addBevelBox('masonry', '#c4bcb0', 2.84, padH, 2.44, 0.01, 0, padH * 0.5, 0);
    for (let gx = -2; gx <= 2; gx++) {
      bBase.addBox('masonry', '#9e968b', 0.012, 0.005, 2.38, gx * 0.54, padH + 0.001, 0);
    }
    for (let gzLine = -2; gzLine <= 2; gzLine++) {
      bBase.addBox('masonry', '#9e968b', 2.78, 0.005, 0.012, 0, padH + 0.001, gzLine * 0.46);
    }

    // 4× `6×6` (`0.14m`) Western Red Cedar Posts with Simpson Black Powder-Coated Post Bases & Diagonal Knee Braces
    const postH = 2.26;
    const pxSpan = 1.18;
    const pzSpan = 0.98;
    for (const px of [-pxSpan, pxSpan]) {
      for (const pz of [-pzSpan, pzSpan]) {
        bTop.addChamferBox('metal', blackSteelHex, 0.18, 0.14, 0.18, 0.006, px, padH + 0.07, pz);
        bTop.addChamferBox('wood', cedarHex, 0.14, postH, 0.14, 0.010, px, padH + postH * 0.5, pz);
        // Diagonal 45° chamfered cedar knee braces along X and Z
        const sx = px < 0 ? 1 : -1;
        const sz = pz < 0 ? 1 : -1;
        bTop.addChamferBox('wood', '#8c512d', 0.44, 0.075, 0.075, 0.006, px + sx * 0.20, padH + postH - 0.30, pz, 0, 0, sx * (Math.PI * 0.25));
        bTop.addChamferBox('wood', '#8c512d', 0.075, 0.075, 0.44, 0.006, px, padH + postH - 0.30, pz + sz * 0.20, -sz * (Math.PI * 0.25), 0, 0);
      }
    }
    // Double `2×10` Cedar Support Headers (`y = 2.28m`) + 9 Notched Chamfered Rafters + Top Shade Purlins + Warm Festoon String Bulbs
    const beamY = padH + postH - 0.04;
    for (const pz of [-pzSpan, pzSpan]) {
      bTop.addChamferBox('wood', '#8a4f2b', 2.92, 0.18, 0.048, 0.006, 0, beamY, pz - 0.095);
      bTop.addChamferBox('wood', '#8a4f2b', 2.92, 0.18, 0.048, 0.006, 0, beamY, pz + 0.095);
    }
    for (let r = 0; r < 9; r++) {
      const rx = -1.24 + r * 0.31;
      bTop.addChamferBox('wood', cedarHex, 0.048, 0.15, 2.58, 0.006, rx, beamY + 0.14, 0);
    }
    for (let p = 0; p < 7; p++) {
      const pz = -1.05 + p * 0.35;
      bTop.addBox('wood', '#ad6a40', 2.86, 0.042, 0.048, 0, beamY + 0.235, pz);
    }
    // Weatherproof festoon string-light cord anchored under the rafters + drop sockets for each warm Edison bulb
    bTop.addCylinder('metal', blackSteelHex, 0.006, 0.006, 2.52, 8, 0, beamY + 0.058, 0, 0, 0, Math.PI * 0.5);
    for (let b = 0; b < 6; b++) {
      const bx = -1.0 + b * 0.40;
      bTop.addCylinder('metal', blackSteelHex, 0.005, 0.005, 0.082, 8, bx, beamY + 0.018, 0);
      bTop.addCylinder('metal', '#5a4328', 0.015, 0.017, 0.024, 10, bx, beamY - 0.016, 0);
      bTop.addCylinder('emissive', '#ffe4a3', 0.022, 0.016, 0.046, 10, bx, beamY - 0.04, 0);
    }

    // Rear Stacked-Stone 4-Burner Stainless BBQ Grill Island (`z = -0.64`) w/ Routed Ogee Granite Top, Hood Thermometer & Corner Topiary Planter
    const gz = -0.64;
    bBase.addBox('masonry', stoneHex, 1.56, 0.84, 0.64, 0, padH + 0.42, gz);
    bBase.addRoutedOgeeSlab('masonry', graniteHex, 1.64, 0.046, 0.70, 0.013, 0, padH + 0.863, gz);
    bTop.addChamferBox('metal', stainlessHex, 0.82, 0.24, 0.54, 0.012, -0.22, padH + 1.00, gz);
    bTop.addCylinder('metal', blackSteelHex, 0.032, 0.032, 0.016, 14, -0.22, padH + 1.05, gz + 0.275, Math.PI * 0.5, 0, 0);
    bTop.addCylinder('metal', blackSteelHex, 0.012, 0.012, 0.66, 10, -0.22, padH + 1.02, gz + 0.29, 0, 0, Math.PI * 0.5);
    for (let gr = 0; gr < 7; gr++) {
      bTop.addBox('metal', blackSteelHex, 0.01, 0.01, 0.48, -0.52 + gr * 0.10, padH + 0.888, gz);
    }
    for (let k = 0; k < 4; k++) {
      bTop.addCylinder('metal', stainlessHex, 0.018, 0.018, 0.024, 12, -0.46 + k * 0.16, padH + 0.80, gz + 0.33, Math.PI * 0.5, 0, 0);
    }
    bTop.addBox('metal', stainlessHex, 0.68, 0.52, 0.024, -0.22, padH + 0.42, gz + 0.33);
    bTop.addBox('glass', '#d8eef8', 0.44, 0.56, 0.024, 0.46, padH + 0.42, gz + 0.33);
    // Charcoal patio planter & boxwood sphere beside rear-right pergola post (outside +Z seating zone)
    bBase.addCylinder('masonry', '#2e343d', 0.17, 0.13, 0.34, 16, 1.02, padH + 0.17, -0.70);
    bBase.addSphere('matte', '#3d6e38', 0.19, 14, 10, 1.02, padH + 0.44, -0.70);

    // Foreground Twin Teak Outdoor Lounge Chairs (`z = +0.46`, seat top at `y = 0.45m` facing `+Z` open yard!)
    addTeakPatioLoungeChair(bBase, bTop, cedarHex, cushionHex, -0.46, 0.46, 0, padH, 0.45);
    addTeakPatioLoungeChair(bBase, bTop, cedarHex, cushionHex, 0.46, 0.46, 0, padH, 0.45);

    sockets.push(
      makeSocket('pergola_ledger_plug', 'deck_ledger_board', 'plug', 'Pergola & Patio Ledger Tie-In', '2×10 Ledger & Simpson DTT2Z Tension Tie', [0, beamY, -1.22], [0, 0, -1]),
      makeSocket('pergola_slab_plug', 'foundation_slab_anchor', 'plug', 'Patio Slab & Post Base Anchor Bolts', '1/2"×6" Wedge Anchors in Concrete Pad', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('sit_bone', 'hips', 'West Teak Pergola Lounge Chair', [-0.46, 0.45, 0.48]),
      makeVrmAnchor('passenger_sit_bone', 'hips', 'East Teak Pergola Lounge Chair', [0.46, 0.45, 0.48]),
      makeVrmAnchor('interact_point', 'hips', '4-Burner Stainless BBQ Grill Station', [-0.22, padH, gz + 0.72], [0, Math.PI, 0]),
      makeVrmAnchor('foot_rest_l', 'leftFoot', 'Travertine Patio Left Foot', [-0.30, padH, 0.94]),
      makeVrmAnchor('foot_rest_r', 'rightFoot', 'Travertine Patio Right Foot', [-0.62, padH, 0.94]),
    );
  } else if (kind === 1) {
    // --- Stacked-Stone L-Shaped 4-Burner Stainless Outdoor BBQ Kitchen Island & Patio Lounge Chair ---
    const padH = 0.05;
    bBase.addBevelBox('masonry', '#bfb7ab', 2.46, padH, 1.88, 0.008, 0, padH * 0.5, 0);
    for (let gx = -2; gx <= 2; gx++) {
      bBase.addBox('masonry', '#9b9387', 0.012, 0.005, 1.82, gx * 0.46, padH + 0.001, 0);
    }
    for (let gzLine = -1; gzLine <= 1; gzLine++) {
      bBase.addBox('masonry', '#9b9387', 2.40, 0.005, 0.012, 0, padH + 0.001, gzLine * 0.54);
    }

    const gz = -0.36;
    const bbqCarcassShape = makePlanarCutoutSlabShape(1.96, 0.68, [
      { cx: 0.62, cz: 0, w: 0.424, d: 0.364 },
    ]);
    bBase.addExtrude('masonry', stoneHex, bbqCarcassShape, 0.86, 0, padH + 0.43, gz, -Math.PI * 0.5, 0, 0);
    // Split-face ledger stone relief courses (with sink-well cutout on upper courses)
    for (let c = 0; c < 5; c++) {
      const cy = padH + 0.12 + c * 0.16;
      const courseHex = c % 2 === 0 ? '#7d756b' : '#9b9287';
      if (c >= 3) {
        const courseShape = makePlanarCutoutSlabShape(1.99, 0.70, [
          { cx: 0.62, cz: 0, w: 0.43, d: 0.37 },
        ]);
        bBase.addExtrude('masonry', courseHex, courseShape, 0.07, 0, cy, gz, -Math.PI * 0.5, 0, 0);
      } else {
        bBase.addBox('masonry', courseHex, 1.99, 0.07, 0.70, 0, cy, gz);
      }
    }
    bBase.addRoutedOgeeSlab('masonry', graniteHex, 2.06, 0.048, 0.76, 0.014, 0, padH + 0.884, gz, 0, [
      { cx: 0.62, cz: 0, w: 0.38, d: 0.32 },
    ]);

    // 4-Burner Roll-Hood Chamfered Stainless Gas Grill (`x = -0.36`) + CSST Gas Flex Line + Side Prep Sink (`x = +0.62`) + Beverage Cooler
    bTop.addChamferBox('metal', stainlessHex, 0.92, 0.28, 0.56, 0.014, -0.36, padH + 1.04, gz);
    bTop.addCylinder('metal', blackSteelHex, 0.034, 0.034, 0.016, 14, -0.36, padH + 1.09, gz + 0.285, Math.PI * 0.5, 0, 0);
    bTop.addCylinder('metal', blackSteelHex, 0.013, 0.013, 0.76, 12, -0.36, padH + 1.06, gz + 0.30, 0, 0, Math.PI * 0.5);
    for (let k = 0; k < 5; k++) {
      bTop.addCylinder('metal', stainlessHex, 0.019, 0.019, 0.025, 12, -0.68 + k * 0.16, padH + 0.81, gz + 0.36, Math.PI * 0.5, 0, 0);
      bTop.addTorus('emissive', '#fb923c', 0.021, 0.003, 8, 16, -0.68 + k * 0.16, padH + 0.81, gz + 0.35);
    }
    bTop.addChamferBox('metal', stainlessHex, 0.86, 0.54, 0.024, 0.005, -0.36, padH + 0.43, gz + 0.355);
    bTop.addRoutedHookupLine(
      'metal',
      '#eab308',
      '#c9a15b',
      [
        [0.42, padH + 0.26, gz - 0.36],
        [0.08, padH + 0.38, gz - 0.36],
        [-0.28, padH + 0.46, gz - 0.36],
      ],
      0.011,
      14,
    );
    // Undermount outdoor bar sink & gooseneck faucet + illuminated glass-door outdoor beverage refrigerator
    const barSink = makePlanarCutoutSlabShape(0.42, 0.36, [{ cx: 0, cz: 0, w: 0.36, d: 0.30 }]);
    bTop.addExtrude('metal', stainlessHex, barSink, 0.20, 0.62, padH + 0.76, gz, -Math.PI * 0.5, 0, 0);
    bTop.addBox('metal', '#b6c0ca', 0.40, 0.016, 0.34, 0.62, padH + 0.66, gz);
    bTop.addTube(
      'metal',
      stainlessHex,
      [
        [0.62, padH + 0.905, gz - 0.20],
        [0.62, padH + 1.12, gz - 0.19],
        [0.62, padH + 1.17, gz - 0.08],
        [0.62, padH + 1.07, gz - 0.02],
      ],
      0.013,
      18,
      10,
    );
    bTop.addBox('emissive', '#38bdf8', 0.42, 0.014, 0.03, 0.60, padH + 0.66, gz + 0.26);
    bTop.addBox('glass', '#d8eef8', 0.50, 0.58, 0.022, 0.60, padH + 0.43, gz + 0.355);

    // Foreground Teak Lounge Chair (`x = 0.0, z = +0.44`, seat top `y = 0.45m` facing `+Z`)
    addTeakPatioLoungeChair(bBase, bTop, cedarHex, cushionHex, 0.0, 0.44, 0, padH, 0.45);

    sockets.push(
      makeSocket('bbq_gas_wet_plug', 'plumbing_wet_wall', 'plug', 'Outdoor Kitchen Natural Gas & Bar Sink Stub-Out', '1/2" CSST Gas Quick-Connect + Cold Supply', [0.62, padH + 0.35, gz - 0.36], [0, 0, -1]),
      makeSocket('bbq_slab_plug', 'foundation_slab_anchor', 'plug', 'Outdoor BBQ Island Patio Slab Footprint', 'Concrete Patio Pad Bearing', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('sit_bone', 'hips', 'Outdoor Kitchen Patio Lounge Chair', [0.0, 0.45, 0.46]),
      makeVrmAnchor('interact_point', 'hips', '4-Burner Stainless BBQ Grill Controls', [-0.36, padH, gz + 0.78], [0, Math.PI, 0]),
      makeVrmAnchor('foot_rest_l', 'leftFoot', 'BBQ Patio Left Foot', [0.16, padH, 0.90]),
      makeVrmAnchor('foot_rest_r', 'rightFoot', 'BBQ Patio Right Foot', [-0.16, padH, 0.90]),
    );
  } else {
    // --- kind = 2: Circular Stacked-Stone Gas Firepit Ring (True Recessed Fire Bowl) & 3 Teak Patio Lounge Chairs ---
    const padH = 0.05;
    bBase.addCylinder('masonry', '#bdb5a8', 1.38, 1.40, padH, 32, 0, padH * 0.5, 0);
    for (let rad = 0; rad < 8; rad++) {
      const ra = (rad / 8) * Math.PI;
      bBase.addBox('masonry', '#9c9488', 2.72, 0.005, 0.012, 0, padH + 0.001, 0, 0, ra, 0);
    }

    // Circular stacked-stone firepit (`z = -0.22`) with TRUE `CW` `shape.holes` interior fire bowl, brass gas key valve & tempered wind-guard glass
    const fz = -0.22;
    const pitRingShape = makeStadiumRingShape(1.04, 1.04, 0.18, 20);
    bBase.addExtrude('masonry', stoneHex, pitRingShape, 0.38, 0, padH + 0.19, fz, -Math.PI * 0.5, 0, 0, 0.008);
    const capRingShape = makeStadiumRingShape(1.12, 1.12, 0.19, 20);
    bBase.addExtrude('masonry', graniteHex, capRingShape, 0.048, 0, padH + 0.404, fz, -Math.PI * 0.5, 0, 0, 0.006);
    bTop.addCylinder('metal', '#c9a15b', 0.032, 0.032, 0.016, 14, 0, padH + 0.22, fz + 0.525, Math.PI * 0.5, 0, 0);
    // Recessed steel burner pan, volcanic lava rock bed, glowing ember chunks, stainless star burner & glowing amber gas flames
    bTop.addCylinder('metal', blackSteelHex, 0.35, 0.35, 0.04, 24, 0, padH + 0.24, fz);
    bBase.addCylinder('masonry', '#332d2a', 0.34, 0.34, 0.04, 24, 0, padH + 0.27, fz);
    bTop.addTorus('metal', stainlessHex, 0.18, 0.012, 8, 20, 0, padH + 0.295, fz, Math.PI * 0.5, 0, 0);
    for (let e = 0; e < 10; e++) {
      const ea = (e / 10) * Math.PI * 2 + 0.25;
      const er = 0.09 + hash01(e + 41, seed) * 0.19;
      bTop.addSphere('emissive', e % 2 === 0 ? '#ff4d1a' : '#ff9e2c', 0.022, 8, 6, Math.cos(ea) * er, padH + 0.298, fz + Math.sin(ea) * er);
    }
    for (let f = 0; f < 7; f++) {
      const ang = (f / 7) * Math.PI * 2;
      const fr = f === 0 ? 0 : 0.14;
      const fh = 0.13 + hash01(f, seed) * 0.08;
      bTop.addCone('emissive', '#ff8c2b', 0.048, fh, 10, Math.cos(ang) * fr, padH + 0.30 + fh * 0.5, fz + Math.sin(ang) * fr);
    }
    bTop.addCylinder('glass', '#d8eef8', 0.38, 0.38, 0.16, 24, 0, padH + 0.508, fz);

    // Primary Teak Lounge Chair at `z = +0.66` facing `+Z` open yard (`sit_bone` at `y = 0.45m` with 100% clear `+Z` legroom)
    // plus East & West companion Teak Lounge Chairs flanking the firepit
    addTeakPatioLoungeChair(bBase, bTop, cedarHex, cushionHex, 0.0, 0.66, 0, padH, 0.45);
    addTeakPatioLoungeChair(bBase, bTop, cedarHex, cushionHex, -0.88, -0.22, -Math.PI * 0.5, padH, 0.45);
    addTeakPatioLoungeChair(bBase, bTop, cedarHex, cushionHex, 0.88, -0.22, Math.PI * 0.5, padH, 0.45);

    sockets.push(
      makeSocket('firepit_slab_plug', 'foundation_slab_anchor', 'plug', 'Circular Firepit Patio Pad & Gas Line Stub', 'Concrete Flagstone Base + 1/2" NG Key Valve', [0, 0.0, 0], [0, -1, 0]),
    );
    vrmAnchors.push(
      makeVrmAnchor('sit_bone', 'hips', 'South Teak Firepit Lounge Chair', [0.0, 0.45, 0.68]),
      makeVrmAnchor('passenger_sit_bone', 'hips', 'East Teak Firepit Lounge Chair', [0.90, 0.45, -0.22], [0, Math.PI * 0.5, 0]),
      makeVrmAnchor('foot_rest_l', 'leftFoot', 'Firepit Flagstone Left Foot', [0.16, padH, 1.12]),
      makeVrmAnchor('foot_rest_r', 'rightFoot', 'Firepit Flagstone Right Foot', [-0.16, padH, 1.12]),
    );
  }

  bBase.flush(baseGroup, mats, dGeo, 'house_patio_base');
  bTop.flush(upperGroup, mats, dGeo, 'house_patio_top');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, true);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      upperGroup.position.y = explodeM * 0.65;
    },
    false,
  );
}
